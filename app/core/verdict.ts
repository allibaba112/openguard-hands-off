// "By design" vs "needs a look": the judgement layer on top of the dollar exposure.
// Issuer controls on a regulated stablecoin, a tokenized stock or the Seeker token are part of the product:
// you accepted them when you bought it. The same controls held by an unknown key are worth a look. Spending
// approvals are the only thing the holder can act on (revoke). One plain verdict line per item. Pure functions.
import type { Exposure, HoldingView } from './exposure'
import { usd } from './format'
import { KNOWN_TOKENS } from './known'
import type { DelegateInfo } from './scan'

export type IssuerBucket = 'by-design' | 'look' | 'none'

export interface IssuerVerdict {
  bucket: IssuerBucket
  /** Short issuer name when known ("Paxos", "xStocks (Backed)", "Solana Mobile"). */
  who: string | null
  line: string
}

export type ApprovalLevel = 'revoke' | 'check'
export interface ApprovalVerdict {
  level: ApprovalLevel
  line: string
}

const SYSTEM = '11111111111111111111111111111111'

/** "Backed Assets (JE) Limited (xStocks)" -> "xStocks (Backed)"; "Paxos (issued for PayPal)" -> "Paxos". */
export function shortIssuer(s: string | null): string | null {
  if (!s) return null
  if (/xStocks/i.test(s)) return 'xStocks (Backed)'
  const t = s.replace(/\s*\(.*\)\s*$/, '').trim()
  return t || s
}

const KIND_WHY: Record<string, string> = {
  stablecoin: 'Normal for a regulated stablecoin: issuers must be able to freeze or recover funds by law.',
  stock: 'Normal for a tokenized stock: the issuer must be able to enforce securities rules.',
  rwa: 'Normal for a real-world asset token: the issuer must be able to enforce its rules.',
  seeker: 'Part of the Seeker design.',
}

/** What the issuer can do, in a few words, from the touching controls. */
function powerPhrase(v: HoldingView): string {
  const kinds = new Set(v.controls.filter((c) => c.touches && c.kind !== 'approval').map((c) => c.kind))
  const parts: string[] = []
  if (kinds.has('seize')) parts.push('take')
  if (kinds.has('freeze') || kinds.has('default-state')) parts.push('freeze')
  if (kinds.has('pause')) parts.push('pause')
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return parts.slice(0, -1).join(', ') + ' or ' + parts[parts.length - 1]
}

export function issuerVerdict(v: HoldingView, knownKind?: string): IssuerVerdict {
  const phrase = powerPhrase(v)
  const who = v.seekerGenesis ? 'Solana Mobile' : shortIssuer(v.issuer)
  if (!phrase) return { bucket: 'none', who, line: 'No issuer can freeze, take or pause this token.' }
  if (v.seekerGenesis)
    return {
      bucket: 'by-design',
      who,
      line: 'Solana Mobile can ' + phrase + ' your Seeker Genesis Token. By design: it is tied to your device.',
    }
  if (who) {
    const why = KIND_WHY[knownKind ?? ''] ?? 'A known issuer that keeps these controls by design.'
    return { bucket: 'by-design', who, line: who + ' can ' + phrase + ' this. ' + why }
  }
  const verb = phrase.includes('take') ? 'take this token out of your wallet' : phrase + ' this token in your wallet'
  return {
    bucket: 'look',
    who: null,
    line: 'An unknown key can ' + verb + '. Check who issues it before holding more.',
  }
}

export function approvalVerdict(v: HoldingView, info?: DelegateInfo): ApprovalVerdict {
  const a = v.approval
  if (!a) return { level: 'check', line: '' }
  if (info && !info.exists)
    return { level: 'revoke', line: 'The spender has no account on chain. Likely a leftover: revoke it.' }
  if (a.unlimited)
    return {
      level: 'revoke',
      line: 'Unlimited: it can spend all of this token, now and later. Revoke unless you use that app daily.',
    }
  if (info && info.ownerProgram === SYSTEM && !info.executable)
    return {
      level: 'revoke',
      line: 'Approved to an ordinary wallet, so a person can spend it. Revoke unless you know them.',
    }
  if (info?.executable)
    return { level: 'check', line: 'Approved to a program (an app). Revoke if you no longer use it.' }
  return { level: 'check', line: 'Approved to another account. Revoke if you no longer need it.' }
}

export interface Split {
  /** USD controlled by known issuers by design. */
  byDesignUsd: number
  /** USD controlled by unknown issuers (needs a look). */
  lookUsd: number
  /** USD at risk only through approvals (not already counted under an issuer power). */
  approvalOnlyUsd: number
  /** lookUsd + approvalOnlyUsd: the part that is not "by design". */
  attentionUsd: number
  /** Everything approvals could spend (may overlap issuer-controlled tokens). */
  approvalsUsd: number
  approvals: number
  revokeNow: number
  byDesign: { v: HoldingView; verdict: IssuerVerdict }[]
  look: { v: HoldingView; verdict: IssuerVerdict }[]
  clear: HoldingView[]
  /** Unique short issuer names behind the by-design part, biggest first. */
  issuers: string[]
  /** Of the attention USD, how much sits in tokens with a thin or no on-chain exit. */
  thinExitUsd: number
  /** One sentence for the top of the wallet screen. */
  headline: string
}

export function splitExposure(
  e: Exposure,
  opts: { kindOf?: (mint: string) => string | undefined; delegates?: Map<string, DelegateInfo> } = {},
): Split {
  const kindOf =
    opts.kindOf ??
    ((mint: string) =>
      KNOWN_TOKENS[mint]?.kind ??
      (e.holdings.find((h) => h.holding.mint === mint)?.issuer?.includes('xStocks') ? 'stock' : undefined))
  const byDesign: Split['byDesign'] = []
  const look: Split['look'] = []
  const clear: HoldingView[] = []
  const issuerUsd = new Map<string, number>()
  let byDesignUsd = 0
  let lookUsd = 0
  let approvalOnlyUsd = 0
  let thinExitUsd = 0
  for (const v of e.holdings) {
    const verdict = issuerVerdict(v, kindOf(v.holding.mint))
    const full = verdict.bucket !== 'none'
    if (verdict.bucket === 'by-design') {
      byDesign.push({ v, verdict })
      byDesignUsd += v.valueUsd ?? 0
      if (verdict.who) issuerUsd.set(verdict.who, (issuerUsd.get(verdict.who) ?? 0) + (v.valueUsd ?? 0))
    } else if (verdict.bucket === 'look') {
      look.push({ v, verdict })
      lookUsd += v.valueUsd ?? 0
      if (v.exit.kind === 'thin' || v.exit.kind === 'none') thinExitUsd += v.valueUsd ?? 0
    } else {
      clear.push(v)
    }
    if (!full && v.approval) {
      approvalOnlyUsd += v.approval.atRiskUsd ?? 0
      if (v.exit.kind === 'thin' || v.exit.kind === 'none') thinExitUsd += v.approval.atRiskUsd ?? 0
    }
  }
  const approvals = e.approvals.length
  const revokeNow = e.approvals.filter(
    (v) => approvalVerdict(v, opts.delegates?.get(v.approval!.delegate)).level === 'revoke',
  ).length
  const issuers = [...issuerUsd.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
  const attentionUsd = lookUsd + approvalOnlyUsd
  const names = issuers.slice(0, 2).join(', ') + (issuers.length > 2 ? ' and ' + (issuers.length - 2) + ' more' : '')
  const parts: string[] = []
  if (look.length || approvals > 0) {
    const n = look.length + ' token' + (look.length === 1 ? '' : 's')
    parts.push(
      look.length === 0
        ? 'No unknown issuer controls your tokens'
        : lookUsd > 0
          ? usd(lookUsd, { compact: true }) + ' in ' + n + ' is controlled by unknown keys'
          : n + ' with no price ' + (look.length === 1 ? 'is' : 'are') + ' controlled by unknown keys',
    )
    if (approvals) parts.push(approvals + ' approval' + (approvals === 1 ? '' : 's') + ' you can revoke')
  } else {
    parts.push('Nothing unexpected')
  }
  if (byDesignUsd > 0)
    parts.push(usd(byDesignUsd, { compact: true }) + ' is held under known issuers by design (' + names + ')')
  return {
    byDesignUsd,
    lookUsd,
    approvalOnlyUsd,
    attentionUsd,
    approvalsUsd: e.byPower.approval,
    approvals,
    revokeNow,
    byDesign: byDesign.sort((a, b) => (b.v.valueUsd ?? -1) - (a.v.valueUsd ?? -1)),
    look: look.sort((a, b) => (b.v.valueUsd ?? -1) - (a.v.valueUsd ?? -1)),
    clear,
    issuers,
    thinExitUsd,
    headline: parts.join('. ') + '.',
  }
}

/** The big number on the wallet screen and share card. Never a bare "$0" when something unpriced needs a look. */
export function attentionLabel(s: Split): string {
  if (s.attentionUsd > 0) return usd(s.attentionUsd, { compact: s.attentionUsd >= 1e6 })
  if (s.look.length) return s.look.length + ' token' + (s.look.length === 1 ? '' : 's')
  if (s.approvals) return s.approvals + ' approval' + (s.approvals === 1 ? '' : 's')
  return 'None'
}

/** Value cell for the unknown-keys row: "no price" instead of "$0" when the tokens are unpriced. */
export function lookValue(s: Split): string {
  if (s.lookUsd > 0 || s.look.length === 0) return usd(s.lookUsd, { compact: true })
  return 'no price'
}
