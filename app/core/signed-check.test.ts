import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { base58Encode } from './base58'
import { compileUnsigned, type PlainInstruction } from './compile'
import { buildDemoApprovalInstructions } from './demo'
import { TOKEN_PROGRAM } from './holdings'
import { associatedTokenAddress } from './pda'
import { WSOL_MINT } from './known'
import { buildRevokeInstructions } from './revoke'
import {
  auditDebugLines,
  auditSignedTransaction,
  COMPUTE_BUDGET_PROGRAM,
  LIGHTHOUSE_PROGRAM,
  MAX_PRIORITY_FEE_LAMPORTS,
  walletChangeNote,
} from './signed-check'
import { addr, BLOCKHASH } from './test-helpers'
import { messageBytes } from './txparse'

interface Keys {
  address: string
  priv: KeyObject
}
function newKeys(): Keys {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const spki = publicKey.export({ format: 'der', type: 'spki' })
  return { address: base58Encode(new Uint8Array(spki.subarray(spki.length - 32))), priv: privateKey }
}
const me = newKeys()
const mallory = newKeys()

const le = (n: number | bigint, bytes: number) =>
  Array.from({ length: bytes }, (_, i) => Number((BigInt(n) >> BigInt(8 * i)) & 0xffn))
const setLimit = (units: number): PlainInstruction => ({
  programAddress: COMPUTE_BUDGET_PROGRAM,
  accounts: [],
  data: new Uint8Array([2, ...le(units, 4)]),
})
const setPrice = (microLamports: number): PlainInstruction => ({
  programAddress: COMPUTE_BUDGET_PROGRAM,
  accounts: [],
  data: new Uint8Array([3, ...le(microLamports, 8)]),
})
const lighthouse = (): PlainInstruction => ({
  programAddress: LIGHTHOUSE_PROGRAM,
  accounts: [
    { address: addr(70), role: 0 },
    { address: addr(71), role: 1 }, // memory account the guard writes to
  ],
  data: new Uint8Array([5, 1, 2, 3]),
})
const stranger = (): PlainInstruction => ({
  programAddress: addr(80),
  accounts: [{ address: me.address, role: 1 }],
  data: new Uint8Array([9]),
})

const ata = associatedTokenAddress(me.address, WSOL_MINT, TOKEN_PROGRAM)
const delegate = addr(5)
const demo = () => buildDemoApprovalInstructions({ owner: me.address, ata, delegate })
const target = { account: addr(2), program: TOKEN_PROGRAM, mint: addr(3), delegate: addr(4) } as const
const revoke = () => buildRevokeInstructions(me.address, [target])

const build = (ixs: PlainInstruction[], o: { payer?: string; blockhash?: string } = {}) =>
  compileUnsigned(o.payer ?? me.address, { ...BLOCKHASH, blockhash: o.blockhash ?? BLOCKHASH.blockhash }, ixs).bytes
function signWith(bytes: Uint8Array, key: KeyObject): Uint8Array {
  const out = bytes.slice()
  out.set(new Uint8Array(sign(null, messageBytes(bytes), key)), 1)
  return out
}
const reviewed = build(demo())
const audit = (signed: Uint8Array, rev = reviewed, opts = {}) => auditSignedTransaction(rev, signed, me.address, opts)

describe('signed transaction check (wallet may add, never change)', () => {
  it('passes the identical transaction once signed, with no wallet note', () => {
    const a = audit(signWith(reviewed, me.priv))
    expect(a).toMatchObject({ ok: true, problems: [], added: [], priorityFeeLamports: 0, signatureValid: true })
    expect(walletChangeNote(a)).toBeNull()
  })
  it('passes when the wallet adds ComputeBudget limit and price, and shows the fee', () => {
    const a = audit(signWith(build([setLimit(300_000), setPrice(50_000), ...demo()]), me.priv))
    expect(a.ok).toBe(true)
    expect(a.added.map((x) => x.kind)).toEqual(['compute-limit', 'priority-price'])
    expect(a.priorityFeeLamports).toBe(15_000) // 300000 units * 50000 micro-lamports
    expect(a.feeLamports).toBe(20_000)
    expect(walletChangeNote(a)).toMatch(/Your wallet added: a priority fee of 0\.000015 SOL/)
  })
  it('passes when the wallet adds Lighthouse assertions (one with a writable memory account)', () => {
    const a = audit(signWith(build([lighthouse(), ...demo(), lighthouse()]), me.priv))
    expect(a.ok).toBe(true)
    expect(a.added.map((x) => x.kind)).toEqual(['safety-check', 'safety-check'])
    expect(walletChangeNote(a)).toMatch(/safety check \(Lighthouse\)/)
  })
  it('passes ComputeBudget + Lighthouse + a fresh blockhash together', () => {
    const fresh = addr(98)
    const a = audit(
      signWith(build([setLimit(200_000), setPrice(1), ...demo(), lighthouse()], { blockhash: fresh }), me.priv),
    )
    expect(a.ok).toBe(true)
    expect(a.blockhashChanged).toBe(true)
    expect(walletChangeNote(a)).toMatch(/fresh blockhash/)
  })
  it('passes the revoke flow with wallet additions, and the same blockhash change', () => {
    const rev = build(revoke())
    expect(audit(signWith(build([setPrice(10_000), ...revoke(), lighthouse()]), me.priv), rev).ok).toBe(true)
    expect(audit(signWith(build(revoke(), { blockhash: addr(97) }), me.priv), rev).ok).toBe(true)
    expect(audit(signWith(rev, me.priv), rev).ok).toBe(true)
  })
  it('fails when the wallet adds an instruction from an unknown program', () => {
    const a = audit(signWith(build([...demo(), stranger()]), me.priv))
    expect(a.ok).toBe(false)
    expect(a.problems.join(' ')).toMatch(/unknown program/)
    expect(auditDebugLines(a).join('\n')).toContain(addr(80)) // so a real failure names the program
  })
  it('fails when the approve amount is altered', () => {
    const ixs = demo()
    ixs[3] = { ...ixs[3], data: new Uint8Array([4, ...le(9_000_000_000, 8)]) }
    expect(audit(signWith(build(ixs), me.priv)).ok).toBe(false)
  })
  it('fails when the delegate is swapped', () => {
    const ixs = buildDemoApprovalInstructions({ owner: me.address, ata, delegate: addr(6) })
    expect(audit(signWith(build(ixs), me.priv)).ok).toBe(false)
  })
  it('fails when the revoke is turned into something else or a target is changed', () => {
    const rev = build(revoke())
    const other = buildRevokeInstructions(me.address, [{ ...target, account: addr(9) }])
    expect(audit(signWith(build(other), me.priv), rev).ok).toBe(false)
    const transfer: PlainInstruction = { ...revoke()[0], data: new Uint8Array([3, ...le(1, 8)]) }
    expect(audit(signWith(build([transfer]), me.priv), rev).ok).toBe(false)
  })
  it('fails when one of our instructions is missing or the order is changed', () => {
    expect(audit(signWith(build(demo().slice(0, 3)), me.priv)).ok).toBe(false)
    const d = demo()
    expect(audit(signWith(build([d[0], d[2], d[1], d[3]]), me.priv)).ok).toBe(false)
  })
  it('fails when the fee payer is swapped', () => {
    const swapped = build(demo(), { payer: mallory.address })
    const a = audit(signWith(swapped, mallory.priv))
    expect(a.ok).toBe(false)
    expect(a.problems.join(' ')).toMatch(/paid by/)
  })
  it('fails when an extra signer is added', () => {
    const withSigner = [
      ...demo(),
      {
        programAddress: LIGHTHOUSE_PROGRAM,
        accounts: [{ address: mallory.address, role: 2 as const }],
        data: new Uint8Array([1]),
      },
    ]
    const a = audit(signWith(build(withSigner), me.priv))
    expect(a.ok).toBe(false)
    expect(a.problems.join(' ')).toMatch(/signers/)
  })
  it('fails when the priority fee is above the cap, and passes right at it', () => {
    const over = audit(signWith(build([setLimit(1_400_000), setPrice(1_000_000), ...demo()]), me.priv))
    expect(over.ok).toBe(false)
    expect(over.priorityFeeLamports).toBeGreaterThan(MAX_PRIORITY_FEE_LAMPORTS)
    expect(over.problems.join(' ')).toMatch(/priority fee of 1\.400000 SOL|priority fee of 0\.001400 SOL/)
    const at = audit(signWith(build([setLimit(1_000_000), setPrice(1_000_000), ...demo()]), me.priv))
    expect(at.ok).toBe(true)
    expect(at.priorityFeeLamports).toBe(MAX_PRIORITY_FEE_LAMPORTS)
  })
  it('counts a price with no explicit limit at 200k units per instruction', () => {
    const a = audit(signWith(build([setPrice(1_000_000), ...demo()]), me.priv)) // 4 ix * 200k = 800k units
    expect(a.priorityFeeLamports).toBe(800_000)
    expect(a.ok).toBe(true)
  })
  it('fails on a deprecated, malformed or duplicated compute-budget instruction', () => {
    const deprecated: PlainInstruction = {
      programAddress: COMPUTE_BUDGET_PROGRAM,
      accounts: [],
      data: new Uint8Array([0, 1, 0, 0, 0, 255, 255, 255, 127]),
    }
    expect(audit(signWith(build([deprecated, ...demo()]), me.priv)).ok).toBe(false)
    const short: PlainInstruction = {
      programAddress: COMPUTE_BUDGET_PROGRAM,
      accounts: [],
      data: new Uint8Array([3, 1]),
    }
    expect(audit(signWith(build([short, ...demo()]), me.priv)).ok).toBe(false)
    expect(audit(signWith(build([setPrice(1), setPrice(2), ...demo()]), me.priv)).ok).toBe(false)
    const withAccount: PlainInstruction = { ...setPrice(1), accounts: [{ address: addr(50), role: 1 }] }
    expect(audit(signWith(build([withAccount, ...demo()]), me.priv)).ok).toBe(false)
  })
  it('fails when the signature is missing, forged, or by another key', () => {
    expect(audit(reviewed).signatureValid).toBe(false)
    expect(audit(reviewed).ok).toBe(false)
    const forged = signWith(reviewed, mallory.priv)
    expect(audit(forged)).toMatchObject({ ok: false, signatureValid: false })
    const tampered = signWith(reviewed, me.priv)
    tampered[tampered.length - 1] ^= 1
    expect(audit(tampered).ok).toBe(false)
  })
  it('fails on garbage and never throws', () => {
    expect(audit(new Uint8Array([1, 2, 3])).ok).toBe(false)
    expect(auditSignedTransaction(new Uint8Array(), reviewed, me.address).ok).toBe(false)
  })
  it('writes debug lines that list what the wallet added, with no secrets', () => {
    const a = audit(signWith(build([setLimit(300_000), setPrice(50_000), ...demo(), lighthouse()]), me.priv))
    const text = auditDebugLines(a).join('\n')
    expect(text).toMatch(/Signed tx check: passed · signature valid/)
    expect(text).toMatch(
      /compute limit 300000 units \| priority price 50000 micro-lamports per unit \| Lighthouse check/,
    )
    expect(auditDebugLines(null)).toEqual([])
  })
})
