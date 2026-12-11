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
export function checkSimulation(value: unknown, owner: string, targets: RevokeTarget[], before: Map<string, bigint>): SimulationCheck {
  const v = obj(value)
  const problems: string[] = []
  if (v.err !== null && v.err !== undefined) problems.push(`Simulation failed: ${JSON.stringify(v.err).slice(0, 120)}`)
  const logs = Array.isArray(v.logs) ? v.logs.filter((l): l is string => typeof l === 'string') : []
  // Top-level program invocations. The classic token program logs "Instruction: Revoke"; the newer
  // p-token build of the same program does not log names, so we count successful top-level token
  // program calls and require that nothing else ran. The account-state checks below are the real proof.
  const topLevel = logs.map((l) => /^Program (\w{32,44}) invoke \[1\]$/.exec(l)?.[1]).filter((x): x is string => !!x)
  const others = topLevel.filter((p) => p !== TOKEN_PROGRAM && p !== TOKEN_2022_PROGRAM)
  if (others.length) problems.push(`Simulation ran other programs: ${others.slice(0, 3).join(', ')}`)
  const revokesLogged = topLevel.length - others.length
  if (revokesLogged !== targets.length) problems.push(`Expected ${targets.length} revoke(s) in the simulation, saw ${revokesLogged}`)
  const named = logs.filter((l) => /^Program log: Instruction: /.test(l))
  if (named.some((l) => l !== 'Program log: Instruction: Revoke')) problems.push('Simulation logged an instruction other than Revoke')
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
