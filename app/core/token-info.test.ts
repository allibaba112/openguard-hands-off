import { describe, expect, it } from 'vitest'
import { exitLine, exitOf } from './exit'
import { parseMint } from './powers'
import { addr, mintAccount } from './test-helpers'
import { crossCheck, crossCheckSummary, parseTokenInfo } from './token-info'

const M = addr(50)
const body = (a: Record<string, unknown>) => ({ data: { attributes: { address: M, ...a } } })

describe('CoinGecko token info', () => {
  it('parses the security and holder fields', () => {
    const i = parseTokenInfo(
      body({
        mint_authority: 'yes',
        freeze_authority: 'no',
        gt_score: 87.15,
        gt_verified: true,
        is_honeypot: 'no',
        coingecko_coin_id: 'paypal-usd',
        holders: { count: 15234, distribution_percentage: { top_10: '62.5' } },
      }),
      M,
    )!
    expect(i).toEqual({
      mint: M,
      mintAuthority: 'yes',
      freezeAuthority: 'no',
      gtScore: 87.15,
      verified: true,
      holders: 15234,
      top10Pct: 62.5,
      honeypot: 'no',
      coingeckoId: 'paypal-usd',
    })
  })
  it('treats missing or odd values as no data', () => {
    const i = parseTokenInfo(
      body({
        mint_authority: null,
        freeze_authority: 'maybe',
        gt_score: 900,
        holders: 'x',
        coingecko_coin_id: '<script>',
      }),
      M,
    )!
    expect(i.mintAuthority).toBeNull()
    expect(i.freezeAuthority).toBeNull()
    expect(i.gtScore).toBeNull()
    expect(i.holders).toBeNull()
    expect(i.coingeckoId).toBeNull()
  })
  it('rejects an answer for a different mint or garbage', () => {
    expect(parseTokenInfo(body({}), addr(51))).toBeNull()
    expect(parseTokenInfo('garbage', M)).toBeNull()
  })
})

describe('cross-check against the chain', () => {
  const freezable = parseMint(mintAccount({ freeze: addr(40) }))
  it('flags a mismatch and trusts the chain', () => {
    const rows = crossCheck(parseTokenInfo(body({ freeze_authority: 'no', mint_authority: 'yes' }), M)!, freezable)
    const f = rows.find((r) => r.field === 'freeze')!
    expect(f).toMatchObject({ chain: 'yes', coingecko: 'no', state: 'mismatch' })
    expect(f.line).toMatch(/Hands Off trusts the chain/)
  })
  it('reports matches and no-data', () => {
    const rows = crossCheck(parseTokenInfo(body({ freeze_authority: 'yes' }), M)!, freezable)
    expect(rows.find((r) => r.field === 'freeze')!.state).toBe('match')
    expect(rows.find((r) => r.field === 'mint')!.state).toBe('no-data')
  })
  it('summarises without claiming agreement on missing data', () => {
    const both = crossCheck(parseTokenInfo(body({}), M)!, freezable)
    expect(crossCheckSummary(both)).toEqual({ label: 'No CoinGecko data', alert: false })
    const part = crossCheck(parseTokenInfo(body({ freeze_authority: 'yes' }), M)!, freezable)
    expect(crossCheckSummary(part).label).toBe('Partly checked')
    const all = crossCheck(parseTokenInfo(body({ freeze_authority: 'yes', mint_authority: 'no' }), M)!, freezable)
    expect(crossCheckSummary(all).label).toBe('Agrees')
    const bad = crossCheck(parseTokenInfo(body({ freeze_authority: 'no', mint_authority: 'no' }), M)!, freezable)
    expect(crossCheckSummary(bad)).toEqual({ label: '1 mismatch', alert: true })
  })
  it('returns nothing without on-chain facts', () => {
    expect(crossCheck(parseTokenInfo(body({}), M)!, null)).toEqual([])
  })
})

describe('exit liquidity', () => {
  it('grades deep, thin, none and unknown', () => {
    expect(exitOf(100, 5_000_000).kind).toBe('deep')
    expect(exitOf(100, 20_000).kind).toBe('thin')
    expect(exitOf(200_000, 1_000_000)).toEqual({ kind: 'thin', share: 0.2 })
    expect(exitOf(100, 500).kind).toBe('none')
    expect(exitOf(null, 5_000_000).kind).toBe('unknown')
    expect(exitOf(100, undefined).kind).toBe('unknown')
  })
  it('explains each grade', () => {
    expect(exitLine('thin', 0.2)).toMatch(/20% of all pooled liquidity/)
    expect(exitLine('none', null)).toMatch(/No real on-chain exit/)
    expect(exitLine('unknown', null)).toMatch(/No pool data/)
  })
})
