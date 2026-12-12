import { describe, expect, it } from 'vitest'
import { AppError, debugText, describeError, RpcError, walletHostOf } from './errors'

describe('describeError', () => {
  it('keeps the wallet code and adds a hint', () => {
    const e = Object.assign(new Error('Wallet said no'), { name: 'SeekerConnectError', code: 'authorization-declined' })
    const d = describeError(e, 'sign')
    expect(d).toMatchObject({
      code: 'authorization-declined',
      name: 'SeekerConnectError',
      message: 'Wallet said no',
      stage: 'sign',
    })
    expect(d.hint).toMatch(/Testnet mode/)
  })
  it('maps a no-SOL simulation to a clear hint', () => {
    const d = describeError(
      new RpcError(
        -32002,
        'Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.',
      ),
    )
    expect(d.code).toBe('rpc:-32002')
    expect(d.hint).toMatch(/no SOL/)
  })
  it('passes AppError through', () => {
    expect(describeError(new AppError('needs-sol', 'You need devnet SOL', { stage: 'prepare' }))).toMatchObject({
      code: 'needs-sol',
      stage: 'prepare',
    })
  })
  it('handles non-errors', () => expect(describeError('boom').code).toBe('unknown'))
})

describe('debugText', () => {
  it('never prints long base58 strings (keys, signatures, tokens)', () => {
    const sig = '5'.repeat(88)
    const t = debugText({
      appVersion: '0.1.1',
      platform: 'android',
      cluster: 'devnet',
      owner: '2UfuhzXzo5hihg1ky222M4yrrsGpbLBGGVVUMwL4vjGm',
      error: { code: 'x', name: 'E', message: `failed ${sig}` },
      at: 'now',
    })
    expect(t).not.toContain(sig)
    expect(t).not.toContain('2UfuhzXzo5hihg1ky222M4yrrsGpbLBGGVVUMwL4vjGm')
    expect(t).toContain('2Ufu…vjGm')
    expect(t).toContain('[x]')
  })
})

it('walletHostOf', () => {
  expect(walletHostOf('https://phantom.app/ul/v1')).toBe('phantom.app')
  expect(walletHostOf('solana-wallet:/v1')).toBeUndefined()
})
