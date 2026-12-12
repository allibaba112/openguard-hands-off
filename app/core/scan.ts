// Network reads. All third-party I/O for a scan lives here, with an injectable fetch for tests.
// Solana RPC: free public endpoints, no keys. CoinGecko: our proxy if configured, else the keyless public on-chain API.
import { RpcError } from './errors'
import { isSolanaAddress } from './base58'
import { parseTokenAccounts, TOKEN_2022_PROGRAM, TOKEN_PROGRAM, type Holding } from './holdings'
import { WSOL_MINT } from './known'
import { chunk, MAX_MINTS_PER_CALL, parseProxyMarket, parseTokensMulti, type Market, type MarketToken } from './market'
import { parseMint, type MintFacts } from './powers'

/** localnet is for developer testing only (a local validator); release builds do not offer it. */
export type Cluster = 'mainnet' | 'devnet' | 'localnet'
export const LOCALNET_RPC = 'http://127.0.0.1:8899'

/** Owner lookups (getTokenAccountsByOwner) need an RPC that serves indexed calls; most free ones do not. */
export const INDEXED_RPCS: Record<Cluster, string[]> = {
  mainnet: ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'],
  devnet: ['https://api.devnet.solana.com'],
  localnet: [LOCALNET_RPC],
}
/** Plain account reads: same fallback order as the Issuer Powers Registry (Tatum, publicnode, mainnet-beta). */
export const ACCOUNT_RPCS: Record<Cluster, string[]> = {
  mainnet: [
    'https://solana-mainnet.gateway.tatum.io',
    'https://solana-rpc.publicnode.com',
    'https://api.mainnet-beta.solana.com',
  ],
  devnet: ['https://api.devnet.solana.com'],
  localnet: [LOCALNET_RPC],
}
const SMALL_BATCH = ['solana-rpc.publicnode.com'] // max 10 accounts per getMultipleAccounts
export const GECKO_PUBLIC = 'https://api.geckoterminal.com/api/v2'

export interface Net {
  fetch: typeof fetch
  /** Optional user RPC (https only), tried first. Stored on the device, never shipped in the app. */
  customRpc?: string | null
  /** Optional OpenGuard proxy base URL (https). */
  apiBase?: string | null
  timeoutMs?: number
  /** Injectable wait, for backoff (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class NetError extends Error {
  readonly code = 'network'
}
const DEFINITIVE = new Set(['sendTransaction', 'simulateTransaction'])
const RATE_LIMIT_CODES = new Set([429, -32005, -32429])

async function withTimeout(net: Net, url: string, init: RequestInit): Promise<Response> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), net.timeoutMs ?? 15000)
  try {
    return await net.fetch(url, { ...init, signal: ctl.signal, redirect: 'error' })
  } finally {
    clearTimeout(t)
  }
}

export function safeHttpsUrl(u: unknown): string | null {
  if (typeof u !== 'string' || u.length > 300) return null
  try {
    const x = new URL(u.trim())
    return x.protocol === 'https:' && !x.username && !x.password ? x.toString().replace(/\/$/, '') : null
  } catch {
    return null
  }
}

export async function rpcCall<T>(
  net: Net,
  urls: string[],
  method: string,
  params: unknown[],
  accounts = 0,
): Promise<T> {
  const list = [...(safeHttpsUrl(net.customRpc) ? [safeHttpsUrl(net.customRpc) as string] : []), ...urls]
  let last = 'no endpoint'
  for (const url of list) {
    if (accounts > 10 && SMALL_BATCH.some((h) => url.includes(h))) continue
    try {
      const res = await withTimeout(net, url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      })
      if (!res.ok) {
        last = `HTTP ${res.status}`
        continue
      }
      const body = (await res.json()) as {
        result?: T
        error?: { code?: number; message?: string; data?: { logs?: unknown } }
      }
      if (body.error && DEFINITIVE.has(method) && !RATE_LIMIT_CODES.has(body.error.code ?? 0)) {
        // The node answered: the transaction itself was rejected. Another RPC would say the same,
        // and resending a signed transaction elsewhere hides the real reason.
        const logs = Array.isArray(body.error.data?.logs)
          ? body.error.data.logs.filter((l): l is string => typeof l === 'string').slice(-20)
          : []
        throw new RpcError(body.error.code ?? 'error', String(body.error.message ?? 'RPC error').slice(0, 300), logs)
      }
      if (body.error || body.result === undefined) {
        last = String(body.error?.message ?? 'empty result').slice(0, 160)
        continue
      }
      return body.result
    } catch (e) {
      if (e instanceof RpcError) throw e
      last = (e as Error).message?.slice(0, 160) || 'network error'
    }
  }
  throw new NetError(`Solana RPC unavailable (${last})`)
}

export interface DelegateInfo {
  exists: boolean
  /** Program that owns the delegate account (System program = an ordinary wallet). */
  ownerProgram: string | null
  executable: boolean
}

export interface Scan {
  owner: string
  cluster: Cluster
  holdings: Holding[]
  mints: Map<string, MintFacts | null>
  lamports: bigint
  delegates: Map<string, DelegateInfo>
  slot: number | null
}

type AccountsResult = { context?: { slot?: number }; value: unknown[] }

async function multipleAccounts(net: Net, cluster: Cluster, keys: string[], opts: object): Promise<unknown[]> {
  const out: unknown[] = []
  for (const batch of chunk(keys, 100)) {
    try {
      const r = await rpcCall<AccountsResult>(
        net,
        ACCOUNT_RPCS[cluster],
        'getMultipleAccounts',
        [batch, opts],
        batch.length,
      )
      if (!Array.isArray(r.value) || r.value.length !== batch.length) throw new NetError('incomplete answer')
      out.push(...r.value)
    } catch {
      for (const small of chunk(batch, 10)) {
        const r = await rpcCall<AccountsResult>(
          net,
          ACCOUNT_RPCS[cluster],
          'getMultipleAccounts',
          [small, opts],
          small.length,
        )
        if (!Array.isArray(r.value) || r.value.length !== small.length)
          throw new NetError('Solana RPC returned an incomplete answer')
        out.push(...r.value)
      }
    }
  }
  return out
}

export async function scanWallet(owner: string, cluster: Cluster, net: Net): Promise<Scan> {
  if (!isSolanaAddress(owner)) throw new NetError('That is not a valid Solana address')
  const cfg = { encoding: 'jsonParsed', commitment: 'confirmed' }
  const [classic, t22, bal] = await Promise.all([
    rpcCall<AccountsResult>(net, INDEXED_RPCS[cluster], 'getTokenAccountsByOwner', [
      owner,
      { programId: TOKEN_PROGRAM },
      cfg,
    ]),
    rpcCall<AccountsResult>(net, INDEXED_RPCS[cluster], 'getTokenAccountsByOwner', [
      owner,
      { programId: TOKEN_2022_PROGRAM },
      cfg,
    ]),
    rpcCall<{ value: number }>(net, INDEXED_RPCS[cluster], 'getBalance', [owner, { commitment: 'confirmed' }]),
  ])
  const holdings = [...parseTokenAccounts(classic.value, owner), ...parseTokenAccounts(t22.value, owner)]
  const mintKeys = [...new Set(holdings.filter((h) => h.amountRaw > 0n || h.delegate).map((h) => h.mint))]
  const mintAccs = mintKeys.length
    ? await multipleAccounts(net, cluster, mintKeys, { encoding: 'jsonParsed', commitment: 'confirmed' })
    : []
  const mints = new Map<string, MintFacts | null>()
  mintKeys.forEach((m, i) => mints.set(m, mintAccs[i] ? parseMint(mintAccs[i]) : null))
  const delegateKeys = [...new Set(holdings.map((h) => h.delegate).filter((d): d is string => d !== null))]
  const delegates = new Map<string, DelegateInfo>()
  if (delegateKeys.length) {
    const accs = await multipleAccounts(net, cluster, delegateKeys, {
      encoding: 'base64',
      dataSlice: { offset: 0, length: 0 },
    }).catch(() => null)
    delegateKeys.forEach((d, i) => {
      const a = accs?.[i] as { owner?: unknown; executable?: unknown } | null | undefined
      delegates.set(d, {
        exists: !!a,
        ownerProgram: a && isSolanaAddress(a.owner) ? a.owner : null,
        executable: a?.executable === true,
      })
    })
  }
  const lamports = Number.isSafeInteger(bal.value) && bal.value >= 0 ? BigInt(bal.value) : 0n
  return { owner, cluster, holdings, mints, lamports, delegates, slot: classic.context?.slot ?? null }
}

export interface MarketResult {
  market: Market
  source: 'proxy' | 'public' | 'cache' | 'none'
  /** When these prices were fetched from CoinGecko (ms). For cached prices, the oldest entry used. */
  asOf: number | null
  /** Set when live prices could not be fetched (rate limit, network); prices may be cached or missing. */
  problem?: string
}

/** Device cache for CoinGecko answers, so a rate limit never blanks the screen. */
export interface MarketCache {
  get(mints: string[]): Promise<Map<string, { t: MarketToken; at: number }>>
  put(market: Market, at: number): Promise<void>
}

export class RateLimitError extends Error {
  readonly code = 'rate-limit'
  constructor(readonly retryAfterS: number | null) {
    super('CoinGecko rate limit reached')
  }
}

/** Backoff schedule for the keyless endpoint (30 calls/min shared by everyone on the same IP). */
export const BACKOFF_MS = [1500, 4000]

function retryAfter(res: Response): number | null {
  const v = Number(res.headers?.get?.('retry-after'))
  return Number.isFinite(v) && v > 0 && v <= 120 ? v : null
}

/** GET JSON from CoinGecko, retrying on 429 with backoff (honouring Retry-After up to 10 s). */
export async function geckoGet(net: Net, url: string): Promise<unknown> {
  const sleep = net.sleep ?? defaultSleep
  for (let attempt = 0; ; attempt++) {
    const res = await withTimeout(net, url, { headers: { accept: 'application/json' } })
    if (res.status === 429) {
      const ra = retryAfter(res)
      if (attempt >= BACKOFF_MS.length) throw new RateLimitError(ra)
      await sleep(Math.min(10_000, ra ? ra * 1000 : BACKOFF_MS[attempt]))
      continue
    }
    if (!res.ok) throw new NetError(`CoinGecko on-chain API HTTP ${res.status}`)
    return res.json()
  }
}

/** Prices, names and pool liquidity for the given mints (always includes wSOL for the SOL balance). Never throws. */
export async function fetchMarket(
  mints: string[],
  net: Net,
  cache?: MarketCache,
  now = Date.now(),
): Promise<MarketResult> {
  const list = [...new Set([WSOL_MINT, ...mints.filter((m) => isSolanaAddress(m))])].slice(0, 300)
  const base = safeHttpsUrl(net.apiBase)
  const market: Market = new Map()
  if (base) {
    try {
      for (const c of chunk(list, MAX_MINTS_PER_CALL)) {
        const res = await withTimeout(net, `${base}/v1/market?mints=${c.join(',')}`, {
          headers: { accept: 'application/json' },
        })
        if (!res.ok) throw new NetError(`proxy HTTP ${res.status}`)
        for (const [k, v] of parseProxyMarket(await res.json())) market.set(k, v)
      }
      await cache?.put(market, now).catch(() => undefined)
      return { market, source: 'proxy', asOf: now }
    } catch {
      market.clear() // fall through to the public endpoint
    }
  }
  let problem: string | undefined
  try {
    for (const c of chunk(list, MAX_MINTS_PER_CALL)) {
      for (const [k, v] of parseTokensMulti(
        await geckoGet(net, `${GECKO_PUBLIC}/networks/solana/tokens/multi/${c.join(',')}`),
      ))
        market.set(k, v)
    }
    await cache?.put(market, now).catch(() => undefined)
    return { market, source: 'public', asOf: now }
  } catch (e) {
    problem =
      e instanceof RateLimitError
        ? 'CoinGecko is rate-limiting this network right now.'
        : `CoinGecko could not be reached (${(e as Error).message?.slice(0, 80) || 'network error'}).`
  }
  // Live prices failed: use what this phone fetched before, and say how old it is.
  const cached = cache
    ? await cache.get(list).catch(() => new Map<string, { t: MarketToken; at: number }>())
    : new Map()
  for (const [k, v] of market) if (!cached.has(k)) cached.set(k, { t: v, at: now })
  if (cached.size === 0) return { market: new Map(), source: 'none', asOf: null, problem }
  let oldest = now
  for (const [k, v] of cached) {
    market.set(k, v.t)
    oldest = Math.min(oldest, v.at)
  }
  return { market, source: 'cache', asOf: oldest, problem }
}

/** CoinGecko on-chain token info (security + holder data) for one mint. Throws RateLimitError on 429. */
export async function fetchTokenInfoRaw(mint: string, net: Net): Promise<unknown> {
  if (!isSolanaAddress(mint)) throw new NetError('bad mint')
  return geckoGet(net, `${GECKO_PUBLIC}/networks/solana/tokens/${mint}/info`)
}
