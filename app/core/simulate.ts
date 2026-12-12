// Read a simulateTransaction result and prove the revoke does what we say before the user signs.
import { parseTokenAccount, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './holdings'
import type { RevokeTarget } from './revoke'

export interface SimulationCheck {
  ok: boolean
  problems: string[]
  unitsConsumed: number | null
  revokesLogged: number
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})

/**
 * `value` is the RPC simulateTransaction result value, requested with
 * accounts: { addresses: targets.map(t => t.account), encoding: 'jsonParsed' }.
 * `before` holds each target's raw balance so we can prove no tokens move.
 */
export function checkSimulation(
  value: unknown,
  owner: string,
  targets: RevokeTarget[],
  before: Map<string, bigint>,
  /** Programs a wallet may legitimately add (ComputeBudget, Lighthouse). Only used for the post-sign simulation. */
  allowedExtra: ReadonlySet<string> = new Set(),
): SimulationCheck {
  const v = obj(value)
  const problems: string[] = []
  if (v.err !== null && v.err !== undefined) problems.push(`Simulation failed: ${JSON.stringify(v.err).slice(0, 120)}`)
  const logs = Array.isArray(v.logs) ? v.logs.filter((l): l is string => typeof l === 'string') : []
  // Top-level program invocations. The classic token program logs "Instruction: Revoke"; the newer
  // p-token build of the same program does not log names, so we count successful top-level token
  // program calls and require that nothing else ran. The account-state checks below are the real proof.
  // Log lines are attributed to the program on top of the call stack, so that a program the wallet was
  // allowed to add (Lighthouse) can log whatever it likes without being mistaken for the token program.
  const stack: string[] = []
  const topLevel: string[] = []
  const tokenNames: string[] = []
  for (const l of logs) {
    const inv = /^Program (\w{32,44}) invoke \[(\d+)\]$/.exec(l)
    if (inv) {
      stack.push(inv[1])
      if (inv[2] === '1') topLevel.push(inv[1])
      continue
    }
    if (/^Program (\w{32,44}) (success|failed)/.test(l)) {
      stack.pop()
      continue
    }
    const named = /^Program log: Instruction: (.+)$/.exec(l)
    const top = stack[stack.length - 1]
    if (named && (top === TOKEN_PROGRAM || top === TOKEN_2022_PROGRAM)) tokenNames.push(named[1])
  }
  const others = topLevel.filter((p) => p !== TOKEN_PROGRAM && p !== TOKEN_2022_PROGRAM && !allowedExtra.has(p))
  if (others.length) problems.push(`Simulation ran other programs: ${others.slice(0, 3).join(', ')}`)
  const revokesLogged = topLevel.filter((p) => p === TOKEN_PROGRAM || p === TOKEN_2022_PROGRAM).length
  if (revokesLogged !== targets.length) problems.push(`Expected ${targets.length} revoke(s) in the simulation, saw ${revokesLogged}`)
  if (tokenNames.some((n) => n !== 'Revoke')) problems.push('Simulation logged an instruction other than Revoke')
  const accounts = Array.isArray(v.accounts) ? v.accounts : []
  if (accounts.length !== targets.length) problems.push('Simulation did not return the token accounts')
  targets.forEach((t, i) => {
    const after = parseTokenAccount({ pubkey: t.account, account: accounts[i] })
    if (!after) {
      problems.push(`Could not read ${t.account} after simulation`)
      return
    }
    if (after.owner !== owner) problems.push('Owner would change')
    if (after.delegate !== null) problems.push('Delegate would still be set after the revoke')
    const b = before.get(t.account)
    if (b === undefined || after.amountRaw !== b) problems.push('Token balance would change')
  })
  const units = typeof v.unitsConsumed === 'number' ? v.unitsConsumed : null
  return { ok: problems.length === 0, problems, unitsConsumed: units, revokesLogged }
}

/**
 * Money check for the post-sign simulation: the wallet's SOL may go down by what the user agreed to
 * (wrapping, account rent) plus the network fee (with any priority fee), and nothing more. This catches a
 * wallet-added instruction that would take SOL even though it comes from an allowlisted program.
 */
export function checkOwnerDebit(
  beforeLamports: number,
  afterLamports: number | null,
  allowedLamports: number,
  slackLamports = 10_000,
): { ok: boolean; problems: string[]; debit: number } {
  if (afterLamports === null || !Number.isFinite(afterLamports))
    return { ok: false, problems: ['Simulation did not return your wallet balance'], debit: 0 }
  const debit = beforeLamports - afterLamports
  const limit = allowedLamports + slackLamports
  return debit > limit
    ? { ok: false, problems: [`Your wallet would lose ${(debit / 1e9).toFixed(6)} SOL, more than the ${(limit / 1e9).toFixed(6)} SOL this step needs`], debit }
    : { ok: true, problems: [], debit }
}

/** Lamports from a simulateTransaction account entry, or null. */
export function lamportsOf(entry: unknown): number | null {
  const l = obj(entry).lamports
  return typeof l === 'number' && Number.isFinite(l) ? l : null
}
