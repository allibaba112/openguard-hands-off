// Revoke = SPL Token instruction 5. It removes a delegate from one token account. It moves no tokens.
// Build revoke instructions, then validate the compiled transaction bytes before the wallet ever sees them.
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM, type Holding, type TokenProgram } from './holdings'
import { parseTransaction, type ParsedTransaction } from './txparse'

export const REVOKE_IX = 5
/** Keep transactions small and reviewable. */
export const MAX_REVOKES_PER_TX = 8

/** Matches @solana/kit's AccountRole numbers so these objects are Kit Instructions. */
export const ROLE = { READONLY: 0, WRITABLE: 1, READONLY_SIGNER: 2, WRITABLE_SIGNER: 3 } as const

export interface IxAccount {
  address: string
  role: (typeof ROLE)[keyof typeof ROLE]
}
export interface RevokeInstruction {
  programAddress: TokenProgram
  accounts: [IxAccount, IxAccount]
  data: Uint8Array
}

export interface RevokeTarget {
  account: string
  program: TokenProgram
  mint: string
  delegate: string
}

/** Pick which holdings may be revoked: owned by `owner`, has a delegate, valid program. */
export function revokeTargets(owner: string, holdings: Holding[]): RevokeTarget[] {
  return holdings
    .filter((h) => h.owner === owner && h.delegate !== null && (h.program === TOKEN_PROGRAM || h.program === TOKEN_2022_PROGRAM))
    .map((h) => ({ account: h.account, program: h.program, mint: h.mint, delegate: h.delegate as string }))
}

export function buildRevokeInstructions(owner: string, targets: RevokeTarget[]): RevokeInstruction[] {
  if (targets.length === 0) throw new Error('Nothing to revoke')
  if (targets.length > MAX_REVOKES_PER_TX) throw new Error(`At most ${MAX_REVOKES_PER_TX} revokes per transaction`)
  const seen = new Set<string>()
  return targets.map((t) => {
    if (seen.has(t.account)) throw new Error('Duplicate token account')
    seen.add(t.account)
    if (t.account === owner) throw new Error('Token account cannot be the wallet')
    return {
      programAddress: t.program,
      accounts: [
        { address: t.account, role: ROLE.WRITABLE },
        { address: owner, role: ROLE.READONLY_SIGNER },
      ],
      data: new Uint8Array([REVOKE_IX]),
    }
  })
}

export interface CheckResult {
  ok: boolean
  problems: string[]
  parsed: ParsedTransaction | null
}

/**
 * The guard in front of the wallet. The transaction must contain ONLY revoke instructions, for
 * exactly the token accounts the user selected, signed by the user's own wallet alone, paying its own fee,
 * with no lookup tables. Anything else is refused.
 */
export function checkRevokeTransaction(bytes: Uint8Array, owner: string, targets: RevokeTarget[]): CheckResult {
  const problems: string[] = []
  let parsed: ParsedTransaction
  try {
    parsed = parseTransaction(bytes)
  } catch (e) {
    return { ok: false, problems: [`Could not read transaction: ${(e as Error).message}`], parsed: null }
  }
  if (parsed.addressTableLookups !== 0) problems.push('Uses address lookup tables')
  if (parsed.numRequiredSignatures !== 1) problems.push('Needs more than one signer')
  if (parsed.feePayer !== owner) problems.push('Fee payer is not your wallet')
  if (parsed.instructions.length === 0) problems.push('No instructions')
  if (parsed.instructions.length !== targets.length) problems.push('Instruction count does not match your selection')
  if (parsed.instructions.length > MAX_REVOKES_PER_TX) problems.push('Too many instructions')
  const want = new Map(targets.map((t) => [t.account, t]))
  const used = new Set<string>()
  parsed.instructions.forEach((ix, i) => {
    const n = i + 1
    if (ix.programId !== TOKEN_PROGRAM && ix.programId !== TOKEN_2022_PROGRAM) {
      problems.push(`Instruction ${n} calls a program that is not the SPL Token program`)
      return
    }
    if (ix.data.length !== 1 || ix.data[0] !== REVOKE_IX) problems.push(`Instruction ${n} is not a revoke`)
    if (ix.accounts.length !== 2) {
      problems.push(`Instruction ${n} has unexpected accounts`)
      return
    }
    const [acct, auth] = ix.accounts
    const t = want.get(acct)
    if (!t) problems.push(`Instruction ${n} touches an account you did not select`)
    else if (t.program !== ix.programId) problems.push(`Instruction ${n} uses the wrong token program for that account`)
    if (used.has(acct)) problems.push(`Instruction ${n} repeats an account`)
    used.add(acct)
    if (auth !== owner || !ix.signer[1]) problems.push(`Instruction ${n} is not authorised by your wallet`)
    if (!ix.writable[0]) problems.push(`Instruction ${n} token account is not writable`)
  })
  // Only the owner may sign; no other account may be a signer.
  const signers = parsed.accountKeys.slice(0, parsed.numRequiredSignatures)
  if (signers.some((s) => s !== owner)) problems.push('An account other than your wallet must sign')
  return { ok: problems.length === 0, problems, parsed }
}
