// On-device cache for CoinGecko answers (AsyncStorage). Public market data only; nothing secret.
// Lets the app show the last known prices, with their age, when the keyless endpoint rate-limits.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Market, MarketToken } from '@/core/market'
import type { MarketCache } from '@/core/scan'
import type { TokenInfo } from '@/core/token-info'

const MARKET_KEY = 'hands-off.cg.market.v1'
const INFO_KEY = 'hands-off.cg.info.v1'
const MAX_ENTRIES = 400
/** Token info changes slowly; reuse it for 6 hours. */
export const INFO_TTL_MS = 6 * 60 * 60 * 1000

type Entry<T> = Record<string, { t: T; at: number }>

async function readMap<T>(key: string): Promise<Entry<T>> {
  try {
    const raw = await AsyncStorage.getItem(key)
    const j = raw ? (JSON.parse(raw) as unknown) : null
    return j && typeof j === 'object' && !Array.isArray(j) ? (j as Entry<T>) : {}
  } catch {
    return {}
  }
}

/** Keep only the newest entries so the cache cannot grow without bound. */
export function trimEntries<T>(m: Entry<T>, max = MAX_ENTRIES): Entry<T> {
  const items = Object.entries(m).filter(([, v]) => v && typeof v.at === 'number')
  if (items.length <= max) return Object.fromEntries(items)
  return Object.fromEntries(items.sort((a, b) => b[1].at - a[1].at).slice(0, max))
}

export const marketCache: MarketCache = {
  async get(mints) {
    const m = await readMap<MarketToken>(MARKET_KEY)
    const out = new Map<string, { t: MarketToken; at: number }>()
    for (const k of mints) if (m[k]?.t) out.set(k, m[k])
    return out
  },
  async put(market: Market, at: number) {
    const m = await readMap<MarketToken>(MARKET_KEY)
    for (const [k, t] of market) m[k] = { t, at }
    await AsyncStorage.setItem(MARKET_KEY, JSON.stringify(trimEntries(m)))
  },
}

export async function getCachedInfo(mint: string, now = Date.now()): Promise<{ info: TokenInfo; at: number } | null> {
  const m = await readMap<TokenInfo>(INFO_KEY)
  const e = m[mint]
  return e && now - e.at < INFO_TTL_MS ? { info: e.t, at: e.at } : null
}

export async function putCachedInfo(info: TokenInfo, at = Date.now()): Promise<void> {
  const m = await readMap<TokenInfo>(INFO_KEY)
  m[info.mint] = { t: info, at }
  await AsyncStorage.setItem(INFO_KEY, JSON.stringify(trimEntries(m, 100))).catch(() => undefined)
}
