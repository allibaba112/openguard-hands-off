import { describe, expect, it } from 'vitest'
import { AppError, debugText, describeError, RpcError, walletHostOf, walletNameOf } from './errors'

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

describe('wallet name and debug text', () => {
  it('recognises well-known wallets by host', () => {
    expect(walletNameOf('phantom.app')).toBe('Phantom')
    expect(walletNameOf('wallet.phantom.app')).toBe('Phantom')
    expect(walletNameOf('solflare.com')).toBe('Solflare')
    expect(walletNameOf('connect.solanamobile.com')).toMatch(/Seed Vault/)
    expect(walletNameOf('evil-phantom.app.example.com')).toBeUndefined()
    expect(walletNameOf(undefined)).toBeUndefined()
  })
  const base = { appVersion: '0.1.2', platform: 'android', cluster: 'devnet', at: '2026-12-12T00:00:00Z' }
  it('says plainly when the wallet does not report its name, and shows the label if there is one', () => {
    expect(debugText(base)).toMatch(/Wallet: not reported by the wallet/)
    expect(debugText({ ...base, walletLabel: 'Main' })).toMatch(/not reported \(account label "Main"\)/)
    expect(debugText({ ...base, walletName: 'Phantom', walletHost: 'phantom.app' })).toMatch(/Wallet: Phantom \(phantom.app\)/)
  })
  it('includes the signed-transaction check lines', () => {
    const t = debugText({ ...base, signedCheck: ['Signed tx check: REFUSED', 'Wallet added: nothing'] })
    expect(t).toMatch(/Signed tx check: REFUSED\nWallet added: nothing\nTime:/)
  })
})
