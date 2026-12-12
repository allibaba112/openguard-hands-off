import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildExposure } from './exposure'
import { loadFixture } from './fixture-load'
import { parseTokenAccount, type Holding } from './holdings'
import type { Market } from './market'
import { parseMint, type MintFacts } from './powers'
import { addr, mintAccount, OWNER, tokenAccount } from './test-helpers'
import { approvalVerdict, attentionLabel, issuerVerdict, lookValue, shortIssuer, splitExposure } from './verdict'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const MEME = addr(41)
const PLAIN = addr(42)
const SPENDER = addr(43)
const h = (p: Parameters<typeof tokenAccount>[0]): Holding => parseTokenAccount(tokenAccount(p))!
const mk = (o: Record<string, MintFacts | null>) => new Map(Object.entries(o))
const price = (o: Record<string, number | null>): Market =>
  new Map(Object.entries(o).map(([k, v]) => [k, { symbol: k.slice(0, 3), name: k, priceUsd: v, imageUrl: null }]))

function wallet() {
  return buildExposure({
    owner: OWNER,
    holdings: [
      h({ pubkey: addr(2), mint: USDC, amount: '100000000', decimals: 6 }), // $100, Circle can freeze: by design
      h({ pubkey: addr(3), mint: MEME, amount: '50', decimals: 0 }), // $50, unknown freeze key: needs a look
      h({
        pubkey: addr(4),
        mint: PLAIN,
        amount: '10',
        decimals: 0,
        delegate: SPENDER,
        delegated: '18446744073709551615',
      }), // $10 unlimited approval
    ],
    mints: mk({
      [USDC]: parseMint(mintAccount({ freeze: addr(40) })),
      [MEME]: parseMint(mintAccount({ freeze: addr(44) })),
      [PLAIN]: parseMint(mintAccount({})),
    }),
    market: price({ [USDC]: 1, [MEME]: 1, [PLAIN]: 1 }),
    lamports: 0n,
  })
}

describe('by design vs needs a look', () => {
  it('splits known issuers from unknown keys and approvals', () => {
    const s = splitExposure(wallet())
    expect(s.byDesignUsd).toBeCloseTo(100)
    expect(s.lookUsd).toBeCloseTo(50)
    expect(s.approvalOnlyUsd).toBeCloseTo(10)
    expect(s.attentionUsd).toBeCloseTo(60)
    expect(s.approvals).toBe(1)
    expect(s.revokeNow).toBe(1) // unlimited
    expect(s.issuers).toEqual(['Circle'])
    expect(s.byDesign[0].verdict.line).toMatch(/regulated stablecoin/)
    expect(s.look[0].verdict.line).toMatch(/unknown key can freeze/)
    expect(s.headline).toBe(
      '$50.00 in 1 token is controlled by unknown keys. 1 approval you can revoke. $100.00 is held under known issuers by design (Circle).',
    )
    expect(s.headline).not.toMatch(/100%|exposed/)
    expect(attentionLabel(s)).toBe('$60.00')
    expect(lookValue(s)).toBe('$50.00')
  })
  it('says nothing unexpected for a wallet with only by-design controls', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: USDC, amount: '5000000', decimals: 6 })],
      mints: mk({ [USDC]: parseMint(mintAccount({ freeze: addr(40) })) }),
      market: price({ [USDC]: 1 }),
      lamports: 0n,
    })
    const s = splitExposure(e)
    expect(s.attentionUsd).toBe(0)
    expect(s.headline).toMatch(/^Nothing unexpected\. \$5(\.00)? is held under known issuers by design \(Circle\)\.$/)
  })
  it('handles unpriced unknown tokens without claiming $0', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(3), mint: MEME, amount: '50', decimals: 0 })],
      mints: mk({ [MEME]: parseMint(mintAccount({ freeze: addr(44) })) }),
      market: price({ [MEME]: null }),
      lamports: 0n,
    })
    const s = splitExposure(e)
    expect(s.headline).toMatch(/^1 token with no price is controlled by unknown keys\./)
    expect(attentionLabel(s)).toBe('1 token')
    expect(lookValue(s)).toBe('no price')
  })
  it('a known kind passed in moves a token to by design', () => {
    const e = wallet()
    const s = splitExposure(e, { kindOf: (m) => (m === MEME ? 'stablecoin' : undefined) })
    // MEME has no issuer name, so it still needs a look: kind alone never vouches for an unnamed key.
    expect(s.lookUsd).toBeCloseTo(50)
  })
  it('classifies the real captured wallet: Paxos and xStocks are by design', () => {
    const f = loadFixture(JSON.parse(readFileSync(new URL('./fixtures/demo-wallet.json', import.meta.url), 'utf8')))
    const e = buildExposure(f)
    const s = splitExposure(e, { delegates: f.delegates })
    expect(s.issuers).toEqual(expect.arrayContaining(['Paxos']))
    expect(s.issuers.some((i) => /xStocks/.test(i))).toBe(true)
    expect(s.byDesignUsd).toBeGreaterThan(s.lookUsd)
    expect(s.byDesignUsd + s.lookUsd).toBeLessThanOrEqual(e.totalUsd + 1e-6)
    for (const x of [...s.byDesign, ...s.look]) expect(x.verdict.line.length).toBeGreaterThan(10)
  })
})

describe('verdict lines', () => {
  it('shortens issuer names', () => {
    expect(shortIssuer('Backed Assets (JE) Limited (xStocks)')).toBe('xStocks (Backed)')
    expect(shortIssuer('Paxos (issued for PayPal)')).toBe('Paxos')
    expect(shortIssuer(null)).toBeNull()
  })
  it('says no issuer power for a clean token', () => {
    const v = wallet().holdings.find((x) => x.holding.mint === PLAIN)!
    expect(issuerVerdict(v).bucket).toBe('none')
  })
  it('approval verdicts: missing spender, unlimited, person, program', () => {
    const v = wallet().approvals[0]
    expect(approvalVerdict(v, { exists: false, executable: false, ownerProgram: null } as never).line).toMatch(
      /leftover/,
    )
    expect(approvalVerdict(v).level).toBe('revoke')
    const limited = { ...v, approval: { ...v.approval!, unlimited: false } }
    expect(
      approvalVerdict(limited, {
        exists: true,
        executable: false,
        ownerProgram: '11111111111111111111111111111111',
      } as never).line,
    ).toMatch(/person/)
    expect(approvalVerdict(limited, { exists: true, executable: true, ownerProgram: addr(9) } as never).level).toBe(
      'check',
    )
  })
})
