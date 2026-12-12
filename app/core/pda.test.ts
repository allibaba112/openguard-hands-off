import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { getAddressEncoder, getProgramDerivedAddress, address } from '@solana/kit'
import { associatedTokenAddress, ATA_PROGRAM_ID } from './pda'
import { sha256 } from './sha256'
import { ATA_PROGRAM } from './demo'
import { TOKEN_PROGRAM, TOKEN_2022_PROGRAM } from './holdings'
import { WSOL_MINT } from './known'

describe('sha256', () => {
  it('matches node for edge lengths', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 200]) {
      const b = new Uint8Array(n).map((_, i) => (i * 31 + 7) & 0xff)
      expect(Buffer.from(sha256(b)).toString('hex')).toBe(createHash('sha256').update(b).digest('hex'))
    }
  })
})

describe('associated token address', () => {
  it('uses the real ATA program id', () => expect(ATA_PROGRAM_ID).toBe(ATA_PROGRAM))
  it('matches a wSOL account created on chain by the ATA program (localnet run)', () => {
    expect(associatedTokenAddress('2UfuhzXzo5hihg1ky222M4yrrsGpbLBGGVVUMwL4vjGm', WSOL_MINT, TOKEN_PROGRAM)).toBe(
      'ByC3h1DxnMnWVFkEVZJTZ5JGbXjh89Wv6dTc7i6qZ4N6',
    )
  })
  it('matches @solana/kit for both token programs', async () => {
    const enc = getAddressEncoder()
    const owner = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'
    for (const [mint, prog] of [
      ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', TOKEN_PROGRAM],
      ['2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', TOKEN_2022_PROGRAM],
    ]) {
      const [pda] = await getProgramDerivedAddress({
        programAddress: address(ATA_PROGRAM),
        seeds: [enc.encode(address(owner)), enc.encode(address(prog)), enc.encode(address(mint))],
      })
      expect(associatedTokenAddress(owner, mint, prog)).toBe(pda)
    }
  })
})
