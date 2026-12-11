import { describe, expect, it } from 'vitest'
import { compileUnsigned } from './compile'
import { buildDemoApprovalInstructions, checkDemoApprovalTransaction } from './demo'
import { addr, BLOCKHASH, OWNER } from './test-helpers'

const p = { owner: OWNER, ata: addr(20), delegate: addr(21) }

describe('devnet demo approval', () => {
  it('builds and passes its own guard', () => {
    const { bytes } = compileUnsigned(OWNER, BLOCKHASH, buildDemoApprovalInstructions(p))
    expect(checkDemoApprovalTransaction(bytes, p)).toEqual({ ok: true, problems: [] })
  })
  it('rejects a different delegate or amount', () => {
    const { bytes } = compileUnsigned(OWNER, BLOCKHASH, buildDemoApprovalInstructions({ ...p, delegate: addr(22) }))
    expect(checkDemoApprovalTransaction(bytes, p).ok).toBe(false)
    const ixs = buildDemoApprovalInstructions(p)
    ixs[1].data = new Uint8Array([2, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0])
    expect(checkDemoApprovalTransaction(compileUnsigned(OWNER, BLOCKHASH, ixs).bytes, p).ok).toBe(false)
  })
})
