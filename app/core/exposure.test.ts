import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildExposure, valueOf } from './exposure'
import { loadFixture } from './fixture-load'
import { parseTokenAccount, type Holding } from './holdings'
import { WSOL_MINT } from './known'
import type { Market } from './market'
import { parseMint, type MintFacts } from './powers'
import { addr, mintAccount, OWNER, tokenAccount } from './test-helpers'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const FREEZE_KEY = addr(40)
const MEME = addr(41)
const STABLE2 = addr(42)
const SPENDER = addr(43)

function h(p: Parameters<typeof tokenAccount>[0]): Holding {
  return parseTokenAccount(tokenAccount(p))!
}
const mk = (o: Record<string, MintFacts | null>) => new Map(Object.entries(o))
const price = (o: Record<string, number | null>): Market =>
  new Map(Object.entries(o).map(([k, v]) => [k, { symbol: k.slice(0, 3), name: k, priceUsd: v, imageUrl: null }]))

describe('dollar exposure', () => {
  it('a freezable token makes its whole value touchable', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: USDC, amount: '100000000', decimals: 6 })],
      mints: mk({ [USDC]: parseMint(mintAccount({ freeze: FREEZE_KEY })) }),
      market: price({ [USDC]: 1 }),
      lamports: 0n,
    })
    expect(e.touchableUsd).toBeCloseTo(100)
    expect(e.byPower.freeze).toBeCloseTo(100)
    expect(e.keys[0]).toMatchObject({ key: FREEZE_KEY, kinds: ['freeze'], revocable: false, label: 'Circle' })
  })

  it('an approval only puts the approved amount at risk, capped at the balance', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [
        h({ pubkey: addr(2), mint: MEME, amount: '200', decimals: 0, delegate: SPENDER, delegated: '50' }),
        h({
          pubkey: addr(3),
          mint: STABLE2,
          amount: '10',
          decimals: 0,
          delegate: SPENDER,
          delegated: '18446744073709551615',
        }),
      ],
      mints: mk({ [MEME]: parseMint(mintAccount({})), [STABLE2]: parseMint(mintAccount({})) }),
      market: price({ [MEME]: 2, [STABLE2]: 1 }),
      lamports: 0n,
    })
    expect(e.byPower.approval).toBeCloseTo(50 * 2 + 10)
    expect(e.touchableUsd).toBeCloseTo(110)
    expect(e.totalUsd).toBeCloseTo(410)
    expect(e.approvals).toHaveLength(2)
    expect(e.approvals.find((a) => a.holding.mint === STABLE2)!.approval!.unlimited).toBe(true)
    // One spender over two tokens shows as one key in the key map.
    expect(e.keys).toHaveLength(1)
    expect(e.keys[0]).toMatchObject({ key: SPENDER, revocable: true })
    expect(e.keys[0].accounts).toHaveLength(2)
    expect(e.keys[0].usd).toBeCloseTo(110)
  })

  it('does not double count a token that is both freezable and approved', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: USDC, amount: '100', decimals: 0, delegate: SPENDER, delegated: '30' })],
      mints: mk({ [USDC]: parseMint(mintAccount({ freeze: FREEZE_KEY, decimals: 0 })) }),
      market: price({ [USDC]: 1 }),
      lamports: 0n,
    })
    expect(e.touchableUsd).toBeCloseTo(100)
    expect(e.byPower.approval).toBeCloseTo(30)
    expect(e.byPower.freeze).toBeCloseTo(100)
  })

  it('counts unpriced tokens separately and leaves them out of the dollar total', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: MEME, amount: '5', decimals: 0 })],
      mints: mk({ [MEME]: parseMint(mintAccount({ freeze: FREEZE_KEY, decimals: 0 })) }),
      market: price({ [MEME]: null }),
      lamports: 0n,
    })
    expect(e.unpricedCount).toBe(1)
    expect(e.touchableUsd).toBe(0)
    expect(e.holdings[0].valueUsd).toBeNull()
  })

  it('adds native SOL to the total; nobody can freeze SOL', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [],
      mints: new Map(),
      market: price({ [WSOL_MINT]: 150 }),
      lamports: 2_000_000_000n,
    })
    expect(e.totalUsd).toBeCloseTo(300)
    expect(e.touchableUsd).toBe(0)
    expect(e.sol).toBe('2')
  })

  it('skips empty accounts with no approval', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: MEME, amount: '0', decimals: 0 })],
      mints: mk({}),
      market: price({}),
      lamports: 0n,
    })
    expect(e.holdings).toHaveLength(0)
  })

  it('valueOf is exact for large balances', () => {
    expect(valueOf(5406880406000n, 6, 1)).toBeCloseTo(5406880.406, 3)
    expect(valueOf(1n, 6, null)).toBeNull()
  })

  it('real public mainnet wallet: totals are consistent and one Paxos key spans PYUSD and USDG', () => {
    const f = loadFixture(JSON.parse(readFileSync(new URL('./fixtures/demo-wallet.json', import.meta.url), 'utf8')))
    const e = buildExposure(f)
    expect(e.touchableUsd).toBeGreaterThan(0)
    expect(e.touchableUsd).toBeLessThanOrEqual(e.totalUsd + 1e-6)
    const paxos = e.keys.find((k) => k.key === '2apBGMsS6ti9RyF5TwQTDswXBWskiJP2LD4cUEDqYJjk')!
    expect(paxos.symbols).toEqual(expect.arrayContaining(['PYUSD', 'USDG']))
    const sumHoldings = e.holdings.reduce((s, v) => s + (v.touchableUsd ?? 0), 0)
    expect(sumHoldings).toBeCloseTo(e.touchableUsd, 6)
  })
  it('values the SOL balance and a wSOL holding at the same price, and labels wSOL', () => {
    const e = buildExposure({
      owner: OWNER,
      holdings: [h({ pubkey: addr(2), mint: WSOL_MINT, amount: '1000000', decimals: 9 })], // 0.001 wSOL
      mints: mk({ [WSOL_MINT]: parseMint(mintAccount({ decimals: 9 })) }),
      market: new Map([[WSOL_MINT, { symbol: 'SOL', name: 'Wrapped SOL', priceUsd: 57.25, imageUrl: null }]]),
      lamports: 5_000_000_000n, // 5 SOL
    })
    const w = e.holdings.find((x) => x.holding.mint === WSOL_MINT)!
    expect(w.symbol).toBe('wSOL')
    expect(w.valueUsd).toBeCloseTo(0.05725, 6)
    expect(e.totalUsd).toBeCloseTo(5 * 57.25 + 0.001 * 57.25, 6)
  })
})
