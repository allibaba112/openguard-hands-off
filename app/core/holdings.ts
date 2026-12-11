// Pure parsing of jsonParsed SPL Token / Token-2022 *token accounts* (what a wallet holds and who it has approved).
import { isSolanaAddress } from './base58'

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
export type TokenProgram = typeof TOKEN_PROGRAM | typeof TOKEN_2022_PROGRAM

export interface Holding {
  /** The token account address. */
  account: string
  program: TokenProgram
  mint: string
  owner: string
  amountRaw: bigint
  decimals: number
  /** Account state: 'frozen' means the issuer's freeze key has frozen it right now. */
  frozen: boolean
  /** SPL Token approve(): a third party allowed to move up to delegatedRaw of this account. */
  delegate: string | null
  delegatedRaw: bigint
  /** Who can close this account (only when empty). null = the owner. */
  closeAuthority: string | null
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const RAW_RE = /^\d{1,20}$/
const U64_MAX = 18446744073709551615n

function raw(v: unknown): bigint | null {
  if (typeof v !== 'string' || !RAW_RE.test(v)) return null
  const n = BigInt(v)
  return n <= U64_MAX ? n : null
}

/** Parse one getTokenAccountsByOwner(jsonParsed) entry ({ pubkey, account }). Returns null if malformed. */
export function parseTokenAccount(entry: unknown): Holding | null {
  const e = obj(entry)
  const pubkey = e.pubkey
  const acc = obj(e.account)
  const program = acc.owner
  if (!isSolanaAddress(pubkey)) return null
  if (program !== TOKEN_PROGRAM && program !== TOKEN_2022_PROGRAM) return null
  const parsed = obj(obj(acc.data).parsed)
  if (parsed.type !== 'account') return null
  const info = obj(parsed.info)
  const ta = obj(info.tokenAmount)
  const amountRaw = raw(ta.amount)
  const decimals = Number(ta.decimals)
  if (!isSolanaAddress(info.mint) || !isSolanaAddress(info.owner)) return null
  if (amountRaw === null || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null
  let delegate: string | null = null
  let delegatedRaw = 0n
  if (info.delegate !== undefined && info.delegate !== null) {
    if (!isSolanaAddress(info.delegate)) return null
    const d = raw(obj(info.delegatedAmount).amount)
    if (d === null) return null
    delegate = info.delegate
    delegatedRaw = d
  }
  const closeAuthority = isSolanaAddress(info.closeAuthority) && info.closeAuthority !== info.owner ? info.closeAuthority : null
  return {
    account: pubkey,
    program,
    mint: info.mint,
    owner: info.owner,
    amountRaw,
    decimals,
    frozen: info.state === 'frozen',
    delegate,
    delegatedRaw,
    closeAuthority,
  }
}

/** Parse a whole getTokenAccountsByOwner result, keeping only accounts that belong to `owner`. */
export function parseTokenAccounts(value: unknown, owner: string): Holding[] {
  if (!Array.isArray(value)) return []
  const out: Holding[] = []
  const seen = new Set<string>()
  for (const entry of value.slice(0, 5000)) {
    const h = parseTokenAccount(entry)
    if (h && h.owner === owner && !seen.has(h.account)) {
      seen.add(h.account)
      out.push(h)
    }
  }
  return out
}

/** Whole-token amount as a decimal string, exact (no float). */
export function toUiString(rawAmount: bigint, decimals: number): string {
  const s = rawAmount.toString().padStart(decimals + 1, '0')
  const whole = s.slice(0, s.length - decimals)
  const frac = decimals ? s.slice(s.length - decimals).replace(/0+$/, '') : ''
  return frac ? `${whole}.${frac}` : whole
}

/** Whole-token amount as a number (for dollar math; display uses toUiString). */
export function toUi(rawAmount: bigint, decimals: number): number {
  return Number(toUiString(rawAmount, decimals))
}
