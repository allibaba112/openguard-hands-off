// Independent parser for Solana wire transactions (legacy and v0). Used to check the exact bytes
// we hand to the wallet, so a bug or tampering anywhere in the build path cannot slip through.
import { base58Encode } from './base58'

export interface ParsedInstruction {
  programId: string
  /** Account addresses in instruction order. */
  accounts: string[]
  /** For each account: is it writable / a signer in the message header? */
  writable: boolean[]
  signer: boolean[]
  data: Uint8Array
}

export interface ParsedTransaction {
  version: 'legacy' | 0
  numSignatures: number
  numRequiredSignatures: number
  accountKeys: string[]
  feePayer: string
  recentBlockhash: string
  instructions: ParsedInstruction[]
  addressTableLookups: number
}

class Reader {
  o = 0
  constructor(private b: Uint8Array) {}
  u8(): number {
    if (this.o >= this.b.length) throw new Error('truncated transaction')
    return this.b[this.o++]
  }
  bytes(n: number): Uint8Array {
    if (n < 0 || this.o + n > this.b.length) throw new Error('truncated transaction')
    const out = this.b.slice(this.o, this.o + n)
    this.o += n
    return out
  }
  compactU16(): number {
    let v = 0
    for (let i = 0; i < 3; i++) {
      const x = this.u8()
      v |= (x & 0x7f) << (7 * i)
      if ((x & 0x80) === 0) return v
    }
    throw new Error('bad compact-u16')
  }
  get done() {
    return this.o === this.b.length
  }
}

export function parseTransaction(bytes: Uint8Array): ParsedTransaction {
  if (!(bytes instanceof Uint8Array) || bytes.length > 1232) throw new Error('not a transaction (size)')
  const r = new Reader(bytes)
  const numSignatures = r.compactU16()
  r.bytes(64 * numSignatures)
  let version: 'legacy' | 0 = 'legacy'
  let first = r.u8()
  if (first & 0x80) {
    const v = first & 0x7f
    if (v !== 0) throw new Error(`unsupported transaction version ${v}`)
    version = 0
    first = r.u8()
  }
  const numRequiredSignatures = first
  const numReadonlySigned = r.u8()
  const numReadonlyUnsigned = r.u8()
  const nKeys = r.compactU16()
  const accountKeys: string[] = []
  for (let i = 0; i < nKeys; i++) accountKeys.push(base58Encode(r.bytes(32)))
  if (numRequiredSignatures > nKeys || numReadonlySigned > numRequiredSignatures || numReadonlyUnsigned > nKeys - numRequiredSignatures)
    throw new Error('bad message header')
  const isSigner = (i: number) => i < numRequiredSignatures
  const isWritable = (i: number) =>
    i < numRequiredSignatures ? i < numRequiredSignatures - numReadonlySigned : i < nKeys - numReadonlyUnsigned
  const recentBlockhash = base58Encode(r.bytes(32))
  const nIx = r.compactU16()
  const instructions: ParsedInstruction[] = []
  for (let i = 0; i < nIx; i++) {
    const p = r.u8()
    if (p >= nKeys) throw new Error('program index out of range')
    const nAcc = r.compactU16()
    const idx: number[] = []
    for (let j = 0; j < nAcc; j++) {
      const a = r.u8()
      if (a >= nKeys) throw new Error('account index out of range (lookup tables are not allowed)')
      idx.push(a)
    }
    const data = r.bytes(r.compactU16())
    instructions.push({
      programId: accountKeys[p],
      accounts: idx.map((a) => accountKeys[a]),
      writable: idx.map(isWritable),
      signer: idx.map(isSigner),
      data,
    })
  }
  let addressTableLookups = 0
  if (version === 0) {
    addressTableLookups = r.compactU16()
    for (let i = 0; i < addressTableLookups; i++) {
      r.bytes(32)
      r.bytes(r.compactU16())
      r.bytes(r.compactU16())
    }
  }
  if (!r.done) throw new Error('trailing bytes after message')
  if (numSignatures !== numRequiredSignatures) throw new Error('signature count does not match header')
  return {
    version,
    numSignatures,
    numRequiredSignatures,
    accountKeys,
    feePayer: accountKeys[0],
    recentBlockhash,
    instructions,
    addressTableLookups,
  }
}

/** The message part of a wire transaction (everything after the signatures). */
export function messageBytes(tx: Uint8Array): Uint8Array {
  let o = 0
  let n = 0
  for (let i = 0; i < 3; i++) {
    const x = tx[o++]
    if (x === undefined) throw new Error('truncated transaction')
    n |= (x & 0x7f) << (7 * i)
    if ((x & 0x80) === 0) break
  }
  const start = o + 64 * n
  if (start > tx.length) throw new Error('truncated transaction')
  return tx.slice(start)
}

/** True if the wallet signed exactly the message we reviewed (and put a non-empty first signature on it). */
export function sameMessageSigned(reviewed: Uint8Array, signed: Uint8Array): boolean {
  try {
    const a = messageBytes(reviewed)
    const b = messageBytes(signed)
    if (a.length !== b.length || !a.every((x, i) => x === b[i])) return false
    const sig = signed.slice(1, 65)
    return sig.length === 64 && sig.some((x) => x !== 0)
  } catch {
    return false
  }
}
