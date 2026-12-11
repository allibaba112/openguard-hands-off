// Hands Off market proxy: a tiny Cloudflare Worker (free plan) so the app never ships a CoinGecko key.
// GET /v1/market?mints=<comma-separated Solana mints, max 30>  -> { source, tokens: { [mint]: { symbol, name, priceUsd, imageUrl } } }
// GET /v1/health
// With CG_API_KEY (Worker secret) it calls the CoinGecko API on-chain endpoint; without it, the keyless public one.
import { isSolanaAddress } from '../../app/core/base58'
import { MAX_MINTS_PER_CALL, parseTokensMulti } from '../../app/core/market'
import { fetchWithTimeout, HttpError, json, RateLimiter, withApiHeaders } from './http'

export interface Env {
  /** Worker secret. Never in wrangler.toml, the repo or the app. */
  CG_API_KEY?: string
  /** "pro" (Analyst/paid key, pro-api.coingecko.com) or "demo" (api.coingecko.com). Default "pro". */
  CG_KEY_TYPE?: string
}

const limiter = new RateLimiter(60, 60_000)
const UA = 'OpenGuard-HandsOff/0.1'

export function upstream(env: Env, mints: string[]): { url: string; headers: Record<string, string>; source: string } {
  const path = `/onchain/networks/solana/tokens/multi/${mints.join(',')}`
  if (env.CG_API_KEY) {
    const demo = env.CG_KEY_TYPE === 'demo'
    return {
      url: `${demo ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3'}${path}`,
      headers: { accept: 'application/json', 'user-agent': UA, [demo ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key']: env.CG_API_KEY },
      source: demo ? 'coingecko-demo' : 'coingecko-pro',
    }
  }
  return {
    url: `https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${mints.join(',')}`,
    headers: { accept: 'application/json', 'user-agent': UA },
    source: 'coingecko-public',
  }
}

export function parseMints(q: string | null): string[] {
  if (!q || q.length > 50 * MAX_MINTS_PER_CALL) throw new HttpError(400, 'mints is required')
  const list = [...new Set(q.split(',').map((s) => s.trim()).filter(Boolean))]
  if (list.length === 0 || list.length > MAX_MINTS_PER_CALL) throw new HttpError(400, `1 to ${MAX_MINTS_PER_CALL} mints`)
  if (!list.every((m) => isSolanaAddress(m))) throw new HttpError(400, 'every mint must be a Solana address')
  return list.sort()
}

export async function handle(req: Request, env: Env, f: typeof fetch = fetch, cache: Cache | null = null): Promise<Response> {
  const url = new URL(req.url)
  if (req.method === 'OPTIONS') return withApiHeaders(new Response(null, { status: 204 }))
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method not allowed' }, 405)
  if (url.pathname === '/v1/health') return json({ ok: true, keyed: !!env.CG_API_KEY })
  if (url.pathname !== '/v1/market') return json({ error: 'not found' }, 404)
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
  const rl = limiter.take(ip)
  if (!rl.ok) return json({ error: 'rate limited' }, 429, { 'retry-after': String(rl.retryAfter) })
  try {
    const mints = parseMints(url.searchParams.get('mints'))
    const cacheKey = new Request(`https://hands-off.cache/v1/market?mints=${mints.join(',')}`)
    const hit = cache ? await cache.match(cacheKey) : undefined
    if (hit) return withApiHeaders(new Response(hit.body, hit))
    const up = upstream(env, mints)
    const res = await fetchWithTimeout(f, up.url, { headers: up.headers, redirect: 'error' }, 10_000)
    if (!res.ok) throw new HttpError(502, `CoinGecko HTTP ${res.status}`)
    const market = parseTokensMulti(await res.json())
    const body = { source: up.source, attribution: 'Data by CoinGecko API', tokens: Object.fromEntries(market) }
    const out = json(body, 200, { 'cache-control': 'public, max-age=60' })
    if (cache) await cache.put(cacheKey, out.clone())
    return out
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 502
    return json({ error: e instanceof HttpError ? e.message : 'upstream error' }, status)
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, env, fetch, (caches as unknown as { default: Cache }).default)
  },
}
