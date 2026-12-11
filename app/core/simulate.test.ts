import { describe, expect, it } from 'vitest'
import { TOKEN_PROGRAM } from './holdings'
import type { RevokeTarget } from './revoke'
import { checkSimulation } from './simulate'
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
