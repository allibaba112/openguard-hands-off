import { describe, expect, it } from 'vitest'
import { TOKEN_PROGRAM } from './holdings'
import { WSOL_MINT } from './known'
import { BACKOFF_MS, fetchMarket, GECKO_PUBLIC, safeHttpsUrl, scanWallet } from './scan'
import { addr, mintAccount, OWNER, tokenAccount } from './test-helpers'

const MINT = addr(30)
const SPENDER = addr(31)
type Call = { url: string; method?: string }

function fakeFetch(opts: { failFirst?: boolean } = {}) {
  const calls: Call[] = []
  const f = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null
    calls.push({ url, method: body?.method })
    if (opts.failFirst && url.includes('mainnet-beta') && body?.method === 'getTokenAccountsByOwner')
      return new Response('', { status: 429 })
    const json = (result: unknown) => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }))
    if (body?.method === 'getTokenAccountsByOwner') {
      const classic = body.params[1].programId === TOKEN_PROGRAM
      return json({
        context: { slot: 7 },
        value: classic
          ? [
              tokenAccount({
                pubkey: addr(2),
                mint: MINT,
                amount: '10',
                decimals: 0,
                delegate: SPENDER,
                delegated: '4',
              }),
            ]
          : [],
      })
    }
    if (body?.method === 'getBalance') return json({ value: 1_500_000_000 })
    if (body?.method === 'getMultipleAccounts') {
      const keys: string[] = body.params[0]
      return json({
        value: keys.map((k) =>
          k === MINT
            ? mintAccount({ freeze: addr(32), decimals: 0 })
            : k === SPENDER
              ? { owner: '11111111111111111111111111111111', executable: false }
              : null,
        ),
      })
    }
    if (url.startsWith(GECKO_PUBLIC)) {
      return new Response(
        JSON.stringify({
          data: [
            { attributes: { address: MINT, symbol: 'TST', name: 'Test', price_usd: '2' } },
            { attributes: { address: WSOL_MINT, symbol: 'SOL', name: 'Wrapped SOL', price_usd: '150' } },
          ],
        }),
      )
    }
    if (url.startsWith('https://proxy.example')) return new Response('down', { status: 503 })
    return new Response('not found', { status: 404 })
  }) as unknown as typeof fetch
  return { f, calls }
}

describe('wallet scan', () => {
  it('reads holdings, mint powers, delegates and SOL balance', async () => {
    const { f } = fakeFetch()
    const s = await scanWallet(OWNER, 'mainnet', { fetch: f })
    expect(s.holdings).toHaveLength(1)
    expect(s.holdings[0].delegate).toBe(SPENDER)
    expect(s.mints.get(MINT)!.powers[0].kind).toBe('freeze')
    expect(s.delegates.get(SPENDER)).toEqual({
      exists: true,
      ownerProgram: '11111111111111111111111111111111',
      executable: false,
    })
    expect(s.lamports).toBe(1_500_000_000n)
  })
  it('falls back to the next RPC when one is rate limited', async () => {
    const { f, calls } = fakeFetch({ failFirst: true })
    const s = await scanWallet(OWNER, 'mainnet', { fetch: f })
    expect(s.holdings).toHaveLength(1)
    expect(calls.some((c) => c.url.includes('publicnode') && c.method === 'getTokenAccountsByOwner')).toBe(true)
  })
  it('tries a user RPC first, but only if it is https', async () => {
    const { f, calls } = fakeFetch()
    await scanWallet(OWNER, 'devnet', { fetch: f, customRpc: 'http://insecure.example' })
    expect(calls.some((c) => c.url.includes('insecure'))).toBe(false)
    await scanWallet(OWNER, 'devnet', { fetch: f, customRpc: 'https://my-rpc.example/?k=1' })
    expect(calls.some((c) => c.url.startsWith('https://my-rpc.example'))).toBe(true)
  })
  it('rejects an invalid address before any network call', async () => {
    const { f, calls } = fakeFetch()
    await expect(scanWallet('not-an-address', 'mainnet', { fetch: f })).rejects.toThrow()
    expect(calls).toHaveLength(0)
  })
})

describe('market fetch', () => {
  it('uses the keyless public CoinGecko on-chain API when no proxy is set', async () => {
    const { f, calls } = fakeFetch()
    const r = await fetchMarket([MINT], { fetch: f })
    expect(r.source).toBe('public')
    expect(r.market.get(MINT)!.priceUsd).toBe(2)
    expect(calls[0].url).toContain('/networks/solana/tokens/multi/')
  })
  it('falls back to the public API when the proxy is down', async () => {
    const { f } = fakeFetch()
    const r = await fetchMarket([MINT], { fetch: f, apiBase: 'https://proxy.example' })
    expect(r.source).toBe('public')
  })
  it('retries a 429 with backoff, honouring Retry-After', async () => {
    const waits: number[] = []
    let n = 0
    const f = (async () => {
      n++
      if (n === 1) return new Response('', { status: 429, headers: { 'retry-after': '2' } })
      if (n === 2) return new Response('', { status: 429 })
      return Response.json({ data: [{ attributes: { address: MINT, symbol: 'M', price_usd: '3' } }] })
    }) as unknown as typeof fetch
    const r = await fetchMarket([MINT], { fetch: f, sleep: async (ms) => void waits.push(ms) })
    expect(waits).toEqual([2000, BACKOFF_MS[1]])
    expect(r.source).toBe('public')
    expect(r.market.get(MINT)!.priceUsd).toBe(3)
  })
  it('falls back to cached prices (with their age) when rate-limited, and never throws', async () => {
    const f = (async () => new Response('', { status: 429 })) as unknown as typeof fetch
    const sleep = async () => undefined
    const cache = {
      get: async () => new Map([[MINT, { t: { symbol: 'M', name: 'M', priceUsd: 5, imageUrl: null }, at: 1000 }]]),
      put: async () => undefined,
    }
    const r = await fetchMarket([MINT], { fetch: f, sleep }, cache, 5000)
    expect(r).toMatchObject({ source: 'cache', asOf: 1000 })
    expect(r.problem).toMatch(/rate-limiting/)
    expect(r.market.get(MINT)!.priceUsd).toBe(5)
    const none = await fetchMarket([MINT], { fetch: f, sleep })
    expect(none).toMatchObject({ source: 'none', asOf: null })
  })
  it('stores fresh prices in the cache', async () => {
    const { f } = fakeFetch()
    const put: number[] = []
    const r = await fetchMarket(
      [MINT],
      { fetch: f },
      { get: async () => new Map(), put: async (_m, at) => void put.push(at) },
      42,
    )
    expect(r.asOf).toBe(42)
    expect(put).toEqual([42])
  })
  it('only accepts https URLs without credentials', () => {
    expect(safeHttpsUrl('https://a.example/')).toBe('https://a.example')
    expect(safeHttpsUrl('http://a.example')).toBeNull()
    expect(safeHttpsUrl('https://u:p@a.example')).toBeNull()
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull()
  })
})
