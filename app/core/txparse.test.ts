import { describe, expect, it } from 'vitest'
import { compileUnsigned } from './compile'
import { buildRevokeInstructions } from './revoke'
import { TOKEN_PROGRAM } from './holdings'
import { addr, BLOCKHASH, OWNER } from './test-helpers'
import { parseTransaction, sameMessageSigned } from './txparse'

const target = { account: addr(2), program: TOKEN_PROGRAM, mint: addr(3), delegate: addr(4) } as const

describe('wire transaction parser', () => {
  it('reads back what Solana Kit compiled', () => {
    const { bytes } = compileUnsigned(OWNER, BLOCKHASH, buildRevokeInstructions(OWNER, [target]))
    const t = parseTransaction(bytes)
    expect(t.version).toBe(0)
    expect(t.feePayer).toBe(OWNER)
    expect(t.recentBlockhash).toBe(BLOCKHASH.blockhash)
    expect(t.instructions).toHaveLength(1)
    expect(t.instructions[0].programId).toBe(TOKEN_PROGRAM)
    expect(t.instructions[0].accounts).toEqual([addr(2), OWNER])
    expect([...t.instructions[0].data]).toEqual([5])
    expect(t.instructions[0].writable).toEqual([true, true])
    expect(t.instructions[0].signer).toEqual([false, true])
  })
  it('throws on truncated or padded bytes', () => {
    const { bytes } = compileUnsigned(OWNER, BLOCKHASH, buildRevokeInstructions(OWNER, [target]))
    expect(() => parseTransaction(bytes.slice(0, bytes.length - 1))).toThrow()
    expect(() => parseTransaction(new Uint8Array([...bytes, 0]))).toThrow()
    expect(() => parseTransaction(new Uint8Array(2000))).toThrow()
  })
})

describe('signed-message check', () => {
  const { bytes } = compileUnsigned(OWNER, BLOCKHASH, buildRevokeInstructions(OWNER, [target]))
  it('accepts the same message with a signature', () => {
    const signed = bytes.slice()
    signed.fill(7, 1, 65)
    expect(sameMessageSigned(bytes, signed)).toBe(true)
  })
  it('rejects an unsigned or altered message', () => {
    expect(sameMessageSigned(bytes, bytes)).toBe(false)
    const altered = bytes.slice()
    altered.fill(7, 1, 65)
    altered[altered.length - 1] ^= 1
    expect(sameMessageSigned(bytes, altered)).toBe(false)
  })
})
