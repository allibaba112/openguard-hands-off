import { describe, expect, it } from 'vitest'
import { parseTokenAccount, parseTokenAccounts, toUi, toUiString, TOKEN_2022_PROGRAM } from './holdings'
import { addr, OWNER, tokenAccount } from './test-helpers'

describe('approval (delegate) detection', () => {
  it('reads a delegate and its allowance', () => {
    const h = parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '5000000', decimals: 6, delegate: addr(4), delegated: '2500000' }))!
    expect(h.delegate).toBe(addr(4))
    expect(h.delegatedRaw).toBe(2500000n)
    expect(h.amountRaw).toBe(5000000n)
  })
  it('no delegate means no approval', () => {
    const h = parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '1', decimals: 0 }))!
    expect(h.delegate).toBeNull()
    expect(h.delegatedRaw).toBe(0n)
  })
  it('reads Token-2022 accounts and frozen state', () => {
    const h = parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '1', decimals: 0, program: TOKEN_2022_PROGRAM, state: 'frozen' }))!
    expect(h.program).toBe(TOKEN_2022_PROGRAM)
    expect(h.frozen).toBe(true)
  })
  it('rejects malformed delegate data instead of guessing', () => {
    expect(parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '1', decimals: 0, delegate: 'bad', delegated: '1' }))).toBeNull()
    expect(parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '-1', decimals: 0 }))).toBeNull()
    expect(parseTokenAccount(tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '18446744073709551616', decimals: 0 }))).toBeNull()
    expect(parseTokenAccount({ pubkey: addr(2), account: { owner: addr(9), data: {} } })).toBeNull()
  })
  it('keeps only accounts owned by the wallet and removes duplicates', () => {
    const a = tokenAccount({ pubkey: addr(2), mint: addr(3), amount: '1', decimals: 0 })
    const other = tokenAccount({ pubkey: addr(6), mint: addr(3), amount: '1', decimals: 0, owner: addr(7) })
    expect(parseTokenAccounts([a, a, other, null, 'x'], OWNER).map((h) => h.account)).toEqual([addr(2)])
  })
})

describe('exact amounts', () => {
  it('formats raw amounts without float error', () => {
    expect(toUiString(1n, 6)).toBe('0.000001')
    expect(toUiString(123456789n, 6)).toBe('123.456789')
    expect(toUiString(1000000n, 6)).toBe('1')
    expect(toUiString(18446744073709551615n, 9)).toBe('18446744073.709551615')
    expect(toUi(250000n, 6)).toBe(0.25)
  })
})
