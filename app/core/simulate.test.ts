import { describe, expect, it } from 'vitest'
import { TOKEN_PROGRAM } from './holdings'
import type { RevokeTarget } from './revoke'
import { checkOwnerDebit, checkSimulation, lamportsOf } from './simulate'
import { ALLOWED_EXTRA_PROGRAMS, COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM } from './signed-check'
import { addr, OWNER, tokenAccount } from './test-helpers'

const t: RevokeTarget = { account: addr(2), program: TOKEN_PROGRAM, mint: addr(3), delegate: addr(4) }
const before = new Map([[t.account, 500n]])
const after = (p: Partial<Parameters<typeof tokenAccount>[0]> = {}) =>
  tokenAccount({ pubkey: t.account, mint: t.mint, amount: '500', decimals: 0, ...p }).account
const LOGS = ['Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [1]', 'Program log: Instruction: Revoke', 'Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA success']

describe('simulation check', () => {
  it('passes when the delegate is gone and the balance is unchanged', () => {
    const r = checkSimulation({ err: null, logs: LOGS, accounts: [after()], unitsConsumed: 1500 }, OWNER, [t], before)
    expect(r).toMatchObject({ ok: true, revokesLogged: 1, unitsConsumed: 1500 })
  })
  it('fails when the simulation errors', () => {
    expect(checkSimulation({ err: { InstructionError: [0, 'Custom'] }, logs: LOGS, accounts: [after()] }, OWNER, [t], before).ok).toBe(false)
  })
  it('fails when the delegate would remain', () => {
    expect(checkSimulation({ err: null, logs: LOGS, accounts: [after({ delegate: addr(4), delegated: '1' })] }, OWNER, [t], before).ok).toBe(false)
  })
  it('fails when the balance would change', () => {
    expect(checkSimulation({ err: null, logs: LOGS, accounts: [after({ amount: '1' })] }, OWNER, [t], before).ok).toBe(false)
  })
  it('fails when no revoke ran', () => {
    expect(checkSimulation({ err: null, logs: [], accounts: [after()] }, OWNER, [t], before).ok).toBe(false)
  })
  it('passes for the p-token build, which runs Revoke without naming it in the logs', () => {
    const quiet = [LOGS[0], 'Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA consumed 102 of 200000 compute units', LOGS[2]]
    expect(checkSimulation({ err: null, logs: quiet, accounts: [after()] }, OWNER, [t], before)).toMatchObject({ ok: true, revokesLogged: 1 })
  })
  it('fails when any other program runs at the top level', () => {
    const extra = [...LOGS, 'Program 11111111111111111111111111111111 invoke [1]', 'Program 11111111111111111111111111111111 success']
    expect(checkSimulation({ err: null, logs: extra, accounts: [after()] }, OWNER, [t], before).ok).toBe(false)
  })
  it('fails when the token program logs a different instruction', () => {
    const transfer = [LOGS[0], 'Program log: Instruction: Transfer', LOGS[2]]
    expect(checkSimulation({ err: null, logs: transfer, accounts: [after()] }, OWNER, [t], before).ok).toBe(false)
  })
  it('fails on a missing or garbage result', () => {
    expect(checkSimulation(null, OWNER, [t], before).ok).toBe(false)
  })
})

describe('post-sign simulation (wallet additions)', () => {
  const withAdditions = [
    `Program ${COMPUTE_BUDGET_PROGRAM} invoke [1]`,
    `Program ${COMPUTE_BUDGET_PROGRAM} success`,
    `Program ${LIGHTHOUSE_PROGRAM} invoke [1]`,
    'Program log: Instruction: AssertAccountDelta',
    'Program 11111111111111111111111111111111 invoke [2]',
    'Program 11111111111111111111111111111111 success',
    `Program ${LIGHTHOUSE_PROGRAM} success`,
    ...LOGS,
  ]
  const run = (logs: string[], allowed: ReadonlySet<string> = ALLOWED_EXTRA_PROGRAMS) =>
    checkSimulation({ err: null, logs, accounts: [after()] }, OWNER, [t], before, allowed)
  it('passes with ComputeBudget and Lighthouse around the revoke, even if Lighthouse logs instruction names', () => {
    expect(run(withAdditions)).toMatchObject({ ok: true, revokesLogged: 1 })
  })
  it('still fails if an allowlisted program is not allowed, or an unlisted one runs', () => {
    expect(run(withAdditions, new Set()).ok).toBe(false)
    const rogue = [...withAdditions, 'Program 11111111111111111111111111111111 invoke [1]', 'Program 11111111111111111111111111111111 success']
    expect(run(rogue).ok).toBe(false)
  })
  it('still fails if the token program itself logs a non-revoke instruction', () => {
    const bad = [...withAdditions.slice(0, -3), LOGS[0], 'Program log: Instruction: Approve', LOGS[2]]
    expect(run(bad).ok).toBe(false)
  })
})

describe('owner SOL debit', () => {
  it('allows the fee and what the step needs, and nothing more', () => {
    expect(checkOwnerDebit(1_000_000_000, 999_995_000, 5_000).ok).toBe(true)
    expect(checkOwnerDebit(1_000_000_000, 995_000_000, 5_000).ok).toBe(false)
    expect(checkOwnerDebit(1_000_000_000, 1_000_000_000, 0).ok).toBe(true)
  })
  it('fails when the balance is missing', () => {
    expect(checkOwnerDebit(1, null, 0).ok).toBe(false)
  })
  it('reads lamports from a simulation entry', () => {
    expect(lamportsOf({ lamports: 42 })).toBe(42)
    expect(lamportsOf(null)).toBeNull()
    expect(lamportsOf({ lamports: 'x' })).toBeNull()
  })
})
