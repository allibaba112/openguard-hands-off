// CoinGecko on-chain "token info" (security and holder data) for one token, cross-checked against what the
// chain says. The chain is the source of truth for keys; CoinGecko adds context (GT score, holders, verified)
// and is checked for disagreement, which is itself worth showing. Pure parsing, no I/O.
import { isSolanaAddress } from './base58'
import { cleanText } from './format'
import type { MintFacts } from './powers'

export interface TokenInfo {
  mint: string
  /** "yes" / "no" as CoinGecko reports it, or null when CoinGecko has no data. */
  mintAuthority: 'yes' | 'no' | null
  freezeAuthority: 'yes' | 'no' | null
  gtScore: number | null
  verified: boolean | null
  holders: number | null
  /** Share of supply held by the 10 largest holders, in percent. */
  top10Pct: number | null
  honeypot: 'yes' | 'no' | null
  coingeckoId: string | null
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const yn = (v: unknown): 'yes' | 'no' | null => {
  if (v === true || v === 'yes') return 'yes'
  if (v === false || v === 'no') return 'no'
  // Some responses carry the authority address itself.
  if (isSolanaAddress(v)) return 'yes'
  return null
}
const num = (v: unknown, max: number): number | null => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null
}

export function parseTokenInfo(body: unknown, mint: string): TokenInfo | null {
  const a = obj(obj(obj(body).data).attributes)
  if (a.address !== mint || !isSolanaAddress(mint)) return null
  const holders = obj(a.holders)
  const id =
    typeof a.coingecko_coin_id === 'string' && /^[a-z0-9-]{1,80}$/.test(a.coingecko_coin_id)
      ? a.coingecko_coin_id
      : null
  return {
    mint,
    mintAuthority: yn(a.mint_authority),
    freezeAuthority: yn(a.freeze_authority),
    gtScore: num(a.gt_score, 100),
    verified: typeof a.gt_verified === 'boolean' ? a.gt_verified : null,
    holders: num(holders.count, 1e10),
    top10Pct: num(obj(holders.distribution_percentage).top_10, 100),
    honeypot: yn(a.is_honeypot),
    coingeckoId: id ? cleanText(id, 80) : null,
  }
}

export type CheckState = 'match' | 'mismatch' | 'no-data'
export interface CrossCheckRow {
  field: 'freeze' | 'mint'
  label: string
  chain: 'yes' | 'no'
  coingecko: 'yes' | 'no' | null
  state: CheckState
  /** One plain sentence for the user. */
  line: string
}

/**
 * Compare CoinGecko's mint/freeze authority flags with the mint account we read from Solana.
 * A mismatch is not proof of anything bad: it usually means CoinGecko's data is stale or simplified. We say
 * which side we trust (the chain) and show both.
 */
export function crossCheck(info: TokenInfo, facts: MintFacts | null): CrossCheckRow[] {
  if (!facts) return []
  const has = (k: 'freeze' | 'mint') => facts.powers.some((p) => p.kind === k && !!p.key)
  const rows: CrossCheckRow[] = []
  for (const [field, label, cg] of [
    ['freeze', 'Freeze authority', info.freezeAuthority],
    ['mint', 'Mint authority', info.mintAuthority],
  ] as const) {
    const chain = has(field) ? 'yes' : 'no'
    const state: CheckState = cg === null ? 'no-data' : cg === chain ? 'match' : 'mismatch'
    const line =
      state === 'match'
        ? `CoinGecko and Solana agree: ${chain === 'yes' ? 'set' : 'none'}.`
        : state === 'no-data'
          ? `CoinGecko has no data. Solana says ${chain === 'yes' ? 'it is set' : 'there is none'}.`
          : `CoinGecko says ${cg === 'yes' ? 'set' : 'none'}, but Solana says ${chain === 'yes' ? 'it is set' : 'there is none'}. Hands Off trusts the chain.`
    rows.push({ field, label, chain, coingecko: cg, state, line })
  }
  return rows
}

/** The chip on the cross-check card: never "agrees" when CoinGecko had nothing to compare. */
export function crossCheckSummary(rows: CrossCheckRow[]): { label: string; alert: boolean } {
  const mismatches = rows.filter((r) => r.state === 'mismatch').length
  if (mismatches) return { label: mismatches + ' mismatch' + (mismatches === 1 ? '' : 'es'), alert: true }
  const missing = rows.filter((r) => r.state === 'no-data').length
  if (rows.length === 0 || missing === rows.length) return { label: 'No CoinGecko data', alert: false }
  if (missing) return { label: 'Partly checked', alert: false }
  return { label: 'Agrees', alert: false }
}
