// CoinGecko on-chain market data: parse "Tokens Data by Token Addresses" (tokens/multi) responses.
// Same JSON shape from CoinGecko's API (pro-api / api.coingecko.com /onchain/...) and its keyless
// GeckoTerminal public endpoint. Everything is validated; nothing third-party is trusted as-is.
import { isSolanaAddress } from './base58'
import { cleanText } from './format'

export interface MarketToken {
  symbol: string
  name: string
  /** USD price, or null if CoinGecko has no price for it. */
  priceUsd: number | null
  /** Only CoinGecko image hosts are kept. */
  imageUrl: string | null
  /** Total USD in DEX pools for this token (CoinGecko on-chain total_reserve_in_usd). Null if unknown. */
  liquidityUsd?: number | null
  /** 24h DEX volume in USD (CoinGecko on-chain volume_usd.h24). Null if unknown. */
  volume24hUsd?: number | null
}
export type Market = Map<string, MarketToken>

export const MAX_MINTS_PER_CALL = 30
const IMAGE_HOSTS = ['coin-images.coingecko.com', 'assets.coingecko.com', 'assets.geckoterminal.com']
type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})

export function safeImageUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 500) return null
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && IMAGE_HOSTS.includes(u.hostname) ? u.toString() : null
  } catch {
    return null
  }
}

export function safePrice(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 0 && n < 1e12 ? n : null
}

/** Parse a CoinGecko/GeckoTerminal tokens/multi body into a Market keyed by mint. */
export function parseTokensMulti(body: unknown): Market {
  const out: Market = new Map()
  const data = obj(body).data
  if (!Array.isArray(data)) return out
  for (const item of data.slice(0, 100)) {
    const a = obj(obj(item).attributes)
    const mint = a.address
    if (!isSolanaAddress(mint)) continue
    out.set(mint, {
      symbol: cleanText(a.symbol, 16) || '?',
      name: cleanText(a.name, 40) || 'Unknown token',
      priceUsd: safePrice(a.price_usd),
      imageUrl: safeImageUrl(a.image_url),
      liquidityUsd: safeUsd(a.total_reserve_in_usd),
      volume24hUsd: safeUsd(obj(a.volume_usd).h24),
    })
  }
  return out
}

/** A USD amount from CoinGecko (often a long decimal string). Null unless finite, >= 0 and < 1e13. */
export function safeUsd(v: unknown): number | null {
  if (typeof v === 'string' && v.length > 400) v = v.slice(0, 40)
  const n = typeof v === 'string' ? Number.parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 0 && n < 1e13 ? n : null
}

/** Our proxy Worker's compact response: { source, tokens: { [mint]: MarketToken } }. */
export function parseProxyMarket(body: unknown): Market {
  const out: Market = new Map()
  const tokens = obj(obj(body).tokens)
  for (const [mint, v] of Object.entries(tokens).slice(0, 100)) {
    if (!isSolanaAddress(mint)) continue
    const t = obj(v)
    out.set(mint, {
      symbol: cleanText(t.symbol, 16) || '?',
      name: cleanText(t.name, 40) || 'Unknown token',
      priceUsd: safePrice(t.priceUsd),
      imageUrl: safeImageUrl(t.imageUrl),
      liquidityUsd: safeUsd(t.liquidityUsd),
      volume24hUsd: safeUsd(t.volume24hUsd),
    })
  }
  return out
}

export function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}
