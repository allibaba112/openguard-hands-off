// After the wallet signs, check that what it returned is still the transaction the user reviewed.
// Wallets (Phantom, Solflare, Seed Vault ...) routinely rewrite a transaction before signing: they add
// ComputeBudget instructions (priority fee, compute limit), add Lighthouse assertion instructions (runtime
// safety checks), swap the recent blockhash, re-serialise the message or change its version. Byte equality
// therefore fails on perfectly honest wallets. Instead we decode the signed transaction and require:
//   * the fee payer is the connected wallet, which is also the only signer, and its signature is valid
//   * every instruction we built is still there, in the same order, with identical program, accounts
//     (signer flags too) and data
//   * anything extra comes only from an allowlist (ComputeBudget, Lighthouse) and is well-formed
//   * any priority fee the wallet added is capped and shown to the user
//   * no lookup tables, no unreferenced accounts, nothing writable that no instruction uses
import { base58Decode } from './base58'
import { ed25519Verify } from './ed25519'
import { messageBytes, parseTransaction, type ParsedInstruction, type ParsedTransaction } from './txparse'

export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'
/** Lighthouse assertion program (Phantom's runtime guard). Same address on mainnet and devnet. */
export const LIGHTHOUSE_PROGRAM = 'L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95'
export const ALLOWED_EXTRA_PROGRAMS: ReadonlySet<string> = new Set([COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM])
/** Highest priority fee we accept a wallet adding (0.001 SOL). */
export const MAX_PRIORITY_FEE_LAMPORTS = 1_000_000
export const BASE_FEE_LAMPORTS = 5_000
const DEFAULT_CU_PER_INSTRUCTION = 200_000
const MAX_CU = 1_400_000

export interface AddedInstruction {
  programId: string
  kind: 'compute-limit' | 'priority-price' | 'compute-other' | 'safety-check' | 'unknown'
  /** Short, public description. Never contains keys or signed bytes. */
  label: string
}

export interface SignedAudit {
  ok: boolean
  problems: string[]
  added: AddedInstruction[]
  /** Priority fee the wallet added, in lamports (0 if none). */
  priorityFeeLamports: number
  blockhashChanged: boolean
  versionChanged: boolean
  signatureValid: boolean
  /** Total fee we expect the wallet to pay: base + priority. */
  feeLamports: number
  /** Programs (other than ours) that appear in the signed transaction, for the post-sign simulation. */
  extraPrograms: string[]
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
const short = (a: string) => (a.length > 12 ? a.slice(0, 4) + '…' + a.slice(-4) : a)
const u32 = (d: Uint8Array) => (d[1] | (d[2] << 8) | (d[3] << 16) | (d[4] << 24)) >>> 0
function u64(d: Uint8Array): bigint {
  let n = 0n
  for (let i = 8; i >= 1; i--) n = (n << 8n) | BigInt(d[i])
  return n
}

const sameIx = (a: ParsedInstruction, b: ParsedInstruction) =>
  a.programId === b.programId &&
  a.data.length === b.data.length &&
  a.data.every((x, i) => x === b.data[i]) &&
  a.accounts.length === b.accounts.length &&
  a.accounts.every((x, i) => x === b.accounts[i])

/** Describe one allowlisted extra instruction and validate its shape. Pushes problems; returns the summary. */
function describeExtra(ix: ParsedInstruction, problems: string[]): AddedInstruction {
  if (ix.programId === COMPUTE_BUDGET_PROGRAM) {
    const tag = ix.data[0]
    if (ix.accounts.length !== 0) problems.push('A compute-budget instruction has accounts')
    if (tag === 2 && ix.data.length === 5)
      return { programId: ix.programId, kind: 'compute-limit', label: 'compute limit ' + u32(ix.data) + ' units' }
    if (tag === 3 && ix.data.length === 9)
      return {
        programId: ix.programId,
        kind: 'priority-price',
        label: 'priority price ' + u64(ix.data) + ' micro-lamports per unit',
      }
    if (tag === 1 && ix.data.length === 5)
      return { programId: ix.programId, kind: 'compute-other', label: 'heap size ' + u32(ix.data) + ' bytes' }
    if (tag === 4 && ix.data.length === 5)
      return { programId: ix.programId, kind: 'compute-other', label: 'loaded-data limit ' + u32(ix.data) + ' bytes' }
    problems.push('Unsupported compute-budget instruction (tag ' + (tag ?? '?') + ', ' + ix.data.length + ' bytes)')
    return {
      programId: ix.programId,
      kind: 'unknown',
      label: 'compute-budget tag ' + (tag ?? '?') + ', ' + ix.data.length + ' bytes',
    }
  }
  if (ix.programId === LIGHTHOUSE_PROGRAM)
    return {
      programId: ix.programId,
      kind: 'safety-check',
      label:
        'Lighthouse check (tag ' +
        (ix.data[0] ?? '?') +
        ', ' +
        ix.accounts.length +
        ' accounts, ' +
        ix.data.length +
        ' bytes)',
    }
  return {
    programId: ix.programId,
    kind: 'unknown',
    label:
      'program ' +
      ix.programId +
      ', ' +
      ix.accounts.length +
      ' accounts, ' +
      ix.data.length +
      ' bytes, first bytes 0x' +
      hex(ix.data.slice(0, 4)),
  }
}

function priorityFee(extras: ParsedInstruction[], total: number, problems: string[]): number {
  let limit: number | null = null
  let price = 0n
  const seen = new Set<number>()
  for (const ix of extras) {
    if (ix.programId !== COMPUTE_BUDGET_PROGRAM) continue
    const tag = ix.data[0]
    if (seen.has(tag)) problems.push('The wallet added the same compute-budget setting twice')
    seen.add(tag)
    if (tag === 2 && ix.data.length === 5) limit = u32(ix.data)
    if (tag === 3 && ix.data.length === 9) price = u64(ix.data)
  }
  if (price === 0n) return 0
  const nonBudget = total - extras.filter((e) => e.programId === COMPUTE_BUDGET_PROGRAM).length
  const units = BigInt(Math.min(limit ?? nonBudget * DEFAULT_CU_PER_INSTRUCTION, MAX_CU))
  const fee = (units * price + 999_999n) / 1_000_000n
  return fee > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(fee)
}

function failed(problems: string[], extra: Partial<SignedAudit> = {}): SignedAudit {
  return {
    ok: false,
    problems,
    added: [],
    priorityFeeLamports: 0,
    blockhashChanged: false,
    versionChanged: false,
    signatureValid: false,
    feeLamports: BASE_FEE_LAMPORTS,
    extraPrograms: [],
    ...extra,
  }
}

/** Compare the transaction we reviewed with the one the wallet signed. Never throws. */
export function auditSignedTransaction(
  reviewedBytes: Uint8Array,
  signedBytes: Uint8Array,
  owner: string,
  opts: { maxPriorityFeeLamports?: number } = {},
): SignedAudit {
  const cap = opts.maxPriorityFeeLamports ?? MAX_PRIORITY_FEE_LAMPORTS
  let reviewed: ParsedTransaction
  let signed: ParsedTransaction
  try {
    reviewed = parseTransaction(reviewedBytes)
  } catch (e) {
    return failed(['Could not read the reviewed transaction: ' + (e as Error).message])
  }
  try {
    signed = parseTransaction(signedBytes)
  } catch (e) {
    return failed(['Could not read the signed transaction: ' + (e as Error).message])
  }
  const problems: string[] = []

  // Who signs and pays.
  if (signed.feePayer !== owner)
    problems.push('The signed transaction is paid by ' + short(signed.feePayer) + ', not your wallet')
  if (signed.numRequiredSignatures !== 1)
    problems.push('The signed transaction needs ' + signed.numRequiredSignatures + ' signers, not 1')
  if (signed.addressTableLookups !== 0) problems.push('The signed transaction uses address lookup tables')
  if (reviewed.feePayer !== owner) problems.push('The reviewed transaction is not paid by your wallet')

  // Signature: valid over exactly the message the wallet returned, by the fee payer's key.
  let signatureValid = false
  try {
    const pub = base58Decode(owner)
    const sig = signedBytes.slice(1, 65)
    signatureValid =
      signed.numSignatures === 1 &&
      !!pub &&
      pub.length === 32 &&
      sig.length === 64 &&
      ed25519Verify(sig, messageBytes(signedBytes), pub)
  } catch {
    signatureValid = false
  }
  if (!signatureValid) problems.push('The wallet signature is missing or does not match the returned transaction')

  // Our instructions must all be present, unchanged, in order. Everything else must be allowlisted.
  const extras: ParsedInstruction[] = []
  const matched: [ParsedInstruction, ParsedInstruction][] = []
  let next = 0
  for (const ix of signed.instructions) {
    const want = reviewed.instructions[next]
    if (want && sameIx(ix, want)) {
      matched.push([want, ix])
      next++
    } else if (ALLOWED_EXTRA_PROGRAMS.has(ix.programId)) {
      extras.push(ix)
    } else {
      const known = reviewed.instructions.some((r) => r.programId === ix.programId)
      problems.push(
        known
          ? 'An instruction you reviewed was changed or reordered (program ' + short(ix.programId) + ')'
          : 'The wallet added an instruction from an unknown program: ' + ix.programId,
      )
      extras.push(ix)
    }
  }
  if (next !== reviewed.instructions.length)
    problems.push(
      reviewed.instructions.length -
        next +
        ' of the ' +
        reviewed.instructions.length +
        ' reviewed instructions are missing or changed',
    )

  // Account flags of our instructions: signers identical, writable only upgraded by an allowlisted extra.
  const extraAccounts = new Set(
    extras.filter((e) => ALLOWED_EXTRA_PROGRAMS.has(e.programId)).flatMap((e) => e.accounts),
  )
  for (const [want, got] of matched) {
    want.accounts.forEach((a, i) => {
      if (want.signer[i] !== got.signer[i]) problems.push('Signer flag changed on ' + short(a))
      if (want.writable[i] && !got.writable[i]) problems.push('Account ' + short(a) + ' lost its writable flag')
      if (!want.writable[i] && got.writable[i] && !extraAccounts.has(a))
        problems.push('Account ' + short(a) + ' became writable')
    })
  }

  // No account may sit in the message without being used by an instruction.
  const used = new Set<string>([signed.feePayer])
  for (const ix of signed.instructions) {
    used.add(ix.programId)
    ix.accounts.forEach((a) => used.add(a))
  }
  const unused = signed.accountKeys.filter((k) => !used.has(k))
  if (unused.length) problems.push('The signed transaction lists ' + unused.length + ' account(s) no instruction uses')

  // Describe and bound the additions.
  const added = extras.map((ix) => describeExtra(ix, problems))
  const priority = priorityFee(extras, signed.instructions.length, problems)
  if (priority > cap)
    problems.push(
      'The wallet added a priority fee of ' +
        (priority / 1e9).toFixed(6) +
        ' SOL, above the ' +
        (cap / 1e9).toFixed(6) +
        ' SOL limit',
    )
  const extraPrograms = [...new Set(extras.map((e) => e.programId))]

  return {
    ok: problems.length === 0,
    problems: [...new Set(problems)],
    added,
    priorityFeeLamports: priority,
    blockhashChanged: signed.recentBlockhash !== reviewed.recentBlockhash,
    versionChanged: signed.version !== reviewed.version,
    signatureValid,
    feeLamports: BASE_FEE_LAMPORTS + priority,
    extraPrograms,
  }
}

const sol = (l: number) => (l / 1e9).toFixed(9).replace(/0+$/, '').replace(/\.$/, '')

/** The short note shown to the user when the wallet changed the transaction, or null when it did not. */
export function walletChangeNote(a: SignedAudit | null | undefined): string | null {
  if (!a || !a.ok) return null
  const parts: string[] = []
  if (a.priorityFeeLamports > 0) parts.push('a priority fee of ' + sol(a.priorityFeeLamports) + ' SOL')
  if (a.added.some((x) => x.kind === 'safety-check')) parts.push('a runtime safety check (Lighthouse)')
  if (a.added.some((x) => x.kind === 'compute-limit' || x.kind === 'compute-other') && a.priorityFeeLamports === 0)
    parts.push('a compute limit')
  if (a.blockhashChanged) parts.push('a fresh blockhash')
  if (parts.length === 0 && !a.versionChanged) return null
  if (parts.length === 0) parts.push('a different message format')
  return 'Your wallet added: ' + parts.join(', ') + '. Your own steps were not changed.'
}

/** Lines for "Copy debug info": which instructions the wallet added and why a change was refused. No secrets. */
export function auditDebugLines(a: SignedAudit | null | undefined): string[] {
  if (!a) return []
  const lines = [
    'Signed tx check: ' +
      (a.ok ? 'passed' : 'REFUSED') +
      ' · signature ' +
      (a.signatureValid ? 'valid' : 'invalid') +
      ' · blockhash ' +
      (a.blockhashChanged ? 'changed' : 'same') +
      ' · version ' +
      (a.versionChanged ? 'changed' : 'same') +
      ' · priority fee ' +
      a.priorityFeeLamports +
      ' lamports',
    'Wallet added: ' + (a.added.length ? a.added.map((x) => x.label).join(' | ') : 'nothing'),
  ]
  if (a.problems.length) lines.push('Check problems: ' + a.problems.join(' | '))
  return lines
}
