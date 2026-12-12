// Program-derived addresses, synchronously and without WebCrypto (see sha256.ts).
import { isOffCurveAddress, type Address } from '@solana/kit'
import { base58Decode, base58Encode } from './base58'
import { sha256 } from './sha256'

const PDA_MARKER = new TextEncoder().encode('ProgramDerivedAddress')

export function findProgramAddress(seeds: Uint8Array[], programId: string): { address: string; bump: number } {
  const program = base58Decode(programId)
  if (!program || program.length !== 32) throw new Error('bad program id')
  if (seeds.length > 15 || seeds.some((s) => s.length > 32)) throw new Error('bad seeds')
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, new Uint8Array([bump]), program, PDA_MARKER]
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let o = 0
    for (const p of parts) {
      buf.set(p, o)
      o += p.length
    }
    const candidate = base58Encode(sha256(buf))
    if (isOffCurveAddress(candidate as Address)) return { address: candidate, bump }
  }
  throw new Error('no viable bump')
}

export const ATA_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'

export function associatedTokenAddress(owner: string, mint: string, tokenProgram: string): string {
  const k = (a: string) => {
    const b = base58Decode(a)
    if (!b || b.length !== 32) throw new Error('bad address')
    return b
  }
  return findProgramAddress([k(owner), k(tokenProgram), k(mint)], ATA_PROGRAM_ID).address
}
