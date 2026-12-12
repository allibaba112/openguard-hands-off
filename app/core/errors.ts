// One error shape for the whole app, so the user always sees the real reason (and a code) instead
// of "something went wrong", and so "Copy debug info" has something precise to copy.
// Nothing here ever reads or prints keys, seeds, auth tokens or signed bytes.
import { cleanText } from './format'

export type Stage = 'prepare' | 'connect' | 'sign' | 'submit' | 'confirm' | 'load'

export interface AppErrorInfo {
  /** Short, stable code: a Seeker Connect / MWA code, an RPC code, or one of ours. */
  code: string
  name: string
  /** The real message from the wallet, RPC or our checks (cleaned, capped). */
  message: string
  /** What the user can do about it, in plain words. */
  hint?: string
  stage?: Stage
}

export class AppError extends Error {
  readonly code: string
  readonly hint?: string
  readonly stage?: Stage
  constructor(code: string, message: string, opts: { hint?: string; stage?: Stage; cause?: unknown } = {}) {
    super(message, { cause: opts.cause })
    this.name = 'AppError'
    this.code = code
    this.hint = opts.hint
    this.stage = opts.stage
  }
}

/** JSON-RPC error from a Solana node, with the program logs when the node sent them. */
export class RpcError extends Error {
  readonly code: number | string
  readonly logs: string[]
  constructor(code: number | string, message: string, logs: string[] = []) {
    super(message)
    this.name = 'RpcError'
    this.code = code
    this.logs = logs
  }
}

const WALLET_HINTS: Record<string, string> = {
  'no-wallet-found':
    'No Solana wallet app was found on this phone. Install Phantom, Solflare or another Mobile Wallet Adapter wallet, then try again.',
  'association-failed':
    'The wallet app did not open or did not answer. Open your wallet app once, unlock it, then try again.',
  'authorization-declined':
    'The wallet refused this app for the selected network. Hands Off has forgotten the old connection: connect again. If you use Phantom on devnet, turn on Settings → Developer settings → Testnet mode and choose Solana Devnet first.',
  'request-declined': 'The wallet declined to sign. Nothing was sent.',
  'session-closed':
    'The wallet closed the session before answering. If you approved it, check Approvals in a moment before trying again.',
  cancelled: 'You closed the wallet prompt. Nothing was sent.',
  'wallet-error': 'The wallet reported an error.',
  'not-configured': 'The wallet module did not start. Reinstall the app.',
  'no-activity': 'Hands Off was in the background when the wallet was needed. Try again with the app open.',
  'invalid-argument': 'The wallet rejected the request format.',
}

export function walletHint(code: string): string | undefined {
  return WALLET_HINTS[code]
}

/** Turn anything thrown into a displayable, copyable shape. */
export function describeError(e: unknown, stage?: Stage): AppErrorInfo {
  if (e instanceof AppError)
    return { code: e.code, name: e.name, message: cleanText(e.message, 300), hint: e.hint, stage: e.stage ?? stage }
  if (e instanceof RpcError) {
    return {
      code: `rpc:${e.code}`,
      name: e.name,
      message: cleanText(e.message, 300),
      hint: rpcHint(e.message, e.logs),
      stage,
    }
  }
  if (e instanceof Error) {
    const raw = (e as unknown as { code?: unknown }).code
    const code = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : 'error'
    return {
      code,
      name: cleanText(e.name, 40) || 'Error',
      message: cleanText(e.message, 300) || 'No message',
      hint: walletHint(code),
      stage,
    }
  }
  return { code: 'unknown', name: 'Unknown', message: cleanText(String(e), 300), stage }
}

export function rpcHint(message: string, logs: string[] = []): string | undefined {
  const all = `${message}\n${logs.join('\n')}`
  if (/AccountNotFound|Attempt to debit an account but found no record of a prior credit/i.test(all))
    return 'Your wallet has no SOL on this network yet. Get some test SOL, then try again.'
  if (/insufficient (funds|lamports)|InsufficientFundsForRent|insufficient funds for rent/i.test(all))
    return 'Not enough SOL in your wallet on this network for this step and its fee.'
  if (/Blockhash not found|BlockhashNotFound|block height exceeded/i.test(all))
    return 'The transaction expired before it was sent. Try again: Hands Off fetches a fresh one.'
  if (/already been processed/i.test(all)) return 'This transaction was already sent. Refresh to see it.'
  return undefined
}

export interface DebugContext {
  appVersion: string
  build?: string
  platform: string
  osVersion?: string | number
  fontScale?: number
  cluster: string
  walletChain?: string
  walletHost?: string
  walletName?: string
  walletLabel?: string
  walletFeatures?: string[]
  walletSignAndSend?: boolean
  walletVersions?: (string | number)[]
  signRoute?: string
  owner?: string
  error?: AppErrorInfo
  /** Lines from the signed-transaction check (core/signed-check.auditDebugLines). Public facts only. */
  signedCheck?: string[]
  at: string
}

function walletDisplay(c: DebugContext): string {
  const who = c.walletName ?? c.walletHost
  if (!who) return c.walletLabel ? `not reported (account label "${c.walletLabel}")` : 'not reported by the wallet'
  const extra = c.walletName && c.walletHost ? ` (${c.walletHost})` : ''
  return `${who}${extra}`
}

/** Plain-text debug block. Addresses are shortened; tokens, keys and signed bytes are never included. */
export function debugText(c: DebugContext): string {
  const short = (a?: string) => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : (a ?? '-'))
  const lines = [
    `Hands Off ${c.appVersion}${c.build ? ` (${c.build})` : ''}`,
    `Device: ${c.platform}${c.osVersion !== undefined ? ` ${c.osVersion}` : ''}${c.fontScale ? ` · font scale ${c.fontScale}` : ''}`,
    `Network: ${c.cluster}`,
    `Wallet: ${walletDisplay(c)} · chain ${c.walletChain ?? '-'} · route ${c.signRoute ?? '-'}`,
    `Wallet features: ${(c.walletFeatures ?? []).join(', ') || '-'} · signAndSend ${c.walletSignAndSend === undefined ? '-' : c.walletSignAndSend ? 'yes' : 'no'} · tx versions ${(c.walletVersions ?? []).join('/') || '-'}`,
    `Account: ${short(c.owner)}`,
  ]
  if (c.error) {
    lines.push(
      `Stage: ${c.error.stage ?? '-'}`,
      `Error: ${c.error.name} [${c.error.code}]`,
      `Message: ${c.error.message}`,
    )
    if (c.error.hint) lines.push(`Hint: ${c.error.hint}`)
  }
  if (c.signedCheck?.length) lines.push(...c.signedCheck)
  lines.push(`Time: ${c.at}`)
  return lines.join('\n').replace(/[1-9A-HJ-NP-Za-km-z]{60,}/g, '[redacted]')
}

/** Host of the wallet's endpoint URI (tells us which wallet answered), or undefined. */
export function walletHostOf(uri?: string): string | undefined {
  if (!uri) return undefined
  const m = /^https:\/\/([^/?#]+)/i.exec(uri)
  return m ? cleanText(m[1], 60) : undefined
}

const WALLET_NAMES: [RegExp, string][] = [
  [/(^|\.)phantom\.(app|com)$/i, 'Phantom'],
  [/(^|\.)solflare\.com$/i, 'Solflare'],
  [/(^|\.)backpack\.app$/i, 'Backpack'],
  [/(^|\.)glow\.app$/i, 'Glow'],
  [/(^|\.)jup\.ag$/i, 'Jupiter'],
  [/(^|\.)trustwallet\.com$/i, 'Trust Wallet'],
  [/(^|\.)solanamobile\.com$/i, 'Seed Vault (Seeker Connect)'],
]

/** Friendly wallet name from its endpoint host, when we recognise it. The wallet itself does not send a name. */
export function walletNameOf(host?: string): string | undefined {
  if (!host) return undefined
  return WALLET_NAMES.find(([re]) => re.test(host.split(':')[0]))?.[1]
}
