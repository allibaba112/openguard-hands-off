import { describe, expect, it } from 'vitest'
import { compileUnsigned, type PlainInstruction } from './compile'
import { parseTokenAccount, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './holdings'
import { buildRevokeInstructions, checkRevokeTransaction, MAX_REVOKES_PER_TX, revokeTargets, type RevokeTarget } from './revoke'
import { addr, BLOCKHASH, OWNER, tokenAccount } from './test-helpers'

const ATTACKER = addr(66)
const t1: RevokeTarget = { account: addr(2), program: TOKEN_PROGRAM, mint: addr(3), delegate: addr(4) }
const t2: RevokeTarget = { account: addr(5), program: TOKEN_2022_PROGRAM, mint: addr(6), delegate: addr(4) }
const compile = (ixs: PlainInstruction[], payer = OWNER) => compileUnsigned(payer, BLOCKHASH, ixs).bytes

describe('revoke transaction building', () => {
  it('builds one revoke per selected account with the right program', () => {
    const ixs = buildRevokeInstructions(OWNER, [t1, t2])
    expect(ixs.map((i) => i.programAddress)).toEqual([TOKEN_PROGRAM, TOKEN_2022_PROGRAM])
    expect(ixs.every((i) => i.data.length === 1 && i.data[0] === 5)).toBe(true)
    expect(ixs[0].accounts).toEqual([
      { address: t1.account, role: 1 },
      { address: OWNER, role: 2 },
    ])
  })
  it('refuses empty, duplicate and oversized selections', () => {
    expect(() => buildRevokeInstructions(OWNER, [])).toThrow()
    expect(() => buildRevokeInstructions(OWNER, [t1, t1])).toThrow()
    const many = Array.from({ length: MAX_REVOKES_PER_TX + 1 }, (_, i) => ({ ...t1, account: addr(100 + i) }))
    expect(() => buildRevokeInstructions(OWNER, many)).toThrow()
  })
  it('only targets delegated accounts that the wallet owns', () => {
    const hs = [
      tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '1', decimals: 0, delegate: addr(4), delegated: '1' }),
      tokenAccount({ pubkey: addr(7), mint: addr(3), amount: '1', decimals: 0 }),
      tokenAccount({ pubkey: addr(8), mint: addr(3), amount: '1', decimals: 0, delegate: addr(4), delegated: '1', owner: ATTACKER }),
    ].map((x) => parseTokenAccount(x)!)
    expect(revokeTargets(OWNER, hs).map((t) => t.account)).toEqual([addr(2)])
  })
})

describe('pre-sign guard', () => {
  it('passes a genuine revoke transaction', () => {
    const r = checkRevokeTransaction(compile(buildRevokeInstructions(OWNER, [t1, t2])), OWNER, [t1, t2])
    expect(r.problems).toEqual([])
    expect(r.ok).toBe(true)
  })
  it('blocks an extra token transfer smuggled in', () => {
    const transfer: PlainInstruction = {
      programAddress: TOKEN_PROGRAM,
      accounts: [
        { address: t1.account, role: 1 },
        { address: ATTACKER, role: 1 },
        { address: OWNER, role: 2 },
      ],
      data: new Uint8Array([3, 1, 0, 0, 0, 0, 0, 0, 0]),
    }
    const r = checkRevokeTransaction(compile([...buildRevokeInstructions(OWNER, [t1]), transfer]), OWNER, [t1])
    expect(r.ok).toBe(false)
  })
  it('blocks an approve disguised in place of a revoke', () => {
    const ix = buildRevokeInstructions(OWNER, [t1])
    ix[0].data = new Uint8Array([4, 255, 255, 255, 255, 255, 255, 255, 255])
    expect(checkRevokeTransaction(compile(ix), OWNER, [t1]).ok).toBe(false)
  })
  it('blocks a System program transfer', () => {
    const sys: PlainInstruction = {
      programAddress: '11111111111111111111111111111111',
      accounts: [
        { address: OWNER, role: 3 },
        { address: ATTACKER, role: 1 },
      ],
      data: new Uint8Array([2, 0, 0, 0, 0, 202, 154, 59, 0, 0, 0, 0]),
    }
    expect(checkRevokeTransaction(compile([sys]), OWNER, [t1]).ok).toBe(false)
  })
  it('blocks a revoke on an account the user did not select', () => {
    const other = { ...t1, account: addr(77) }
    expect(checkRevokeTransaction(compile(buildRevokeInstructions(OWNER, [other])), OWNER, [t1]).ok).toBe(false)
  })
  it('blocks the wrong token program for an account', () => {
    const wrong = { ...t1, program: TOKEN_2022_PROGRAM } as RevokeTarget
    expect(checkRevokeTransaction(compile(buildRevokeInstructions(OWNER, [wrong])), OWNER, [t1]).ok).toBe(false)
  })
  it('blocks a different fee payer or a second signer', () => {
    const r1 = checkRevokeTransaction(compile(buildRevokeInstructions(OWNER, [t1]), ATTACKER), OWNER, [t1])
    expect(r1.ok).toBe(false)
    expect(r1.problems.join(' ')).toMatch(/Fee payer/)
  })
  it('blocks garbage bytes', () => {
    expect(checkRevokeTransaction(new Uint8Array([1, 2, 3]), OWNER, [t1]).ok).toBe(false)
  })
})
