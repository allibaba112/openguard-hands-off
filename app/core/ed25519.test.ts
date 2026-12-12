import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ed25519Verify, sha512 } from './ed25519'

const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map((x) => parseInt(x, 16)))
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

describe('sha512', () => {
  it('matches the FIPS 180-4 vectors', () => {
    expect(toHex(sha512(new Uint8Array()))).toBe(
      'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
    )
    expect(toHex(sha512(new TextEncoder().encode('abc')))).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    )
  })
  it('matches node for many lengths (block boundaries)', () => {
    for (const n of [1, 55, 111, 112, 113, 127, 128, 129, 255, 256, 1000, 1232]) {
      const m = new Uint8Array(n).map((_, i) => (i * 7 + n) & 0xff)
      expect(toHex(sha512(m))).toBe(createHash('sha512').update(m).digest('hex'))
    }
  })
})

describe('ed25519Verify', () => {
  it('accepts RFC 8032 test vector 1 (empty message) and 2', () => {
    expect(
      ed25519Verify(
        hex(
          'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b',
        ),
        new Uint8Array(),
        hex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a'),
      ),
    ).toBe(true)
    expect(
      ed25519Verify(
        hex(
          '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00',
        ),
        hex('72'),
        hex('3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c'),
      ),
    ).toBe(true)
  })
  it('agrees with node on random keys, and rejects any tampering', () => {
    for (let i = 0; i < 4; i++) {
      const { publicKey, privateKey } = generateKeyPairSync('ed25519')
      const spki = publicKey.export({ format: 'der', type: 'spki' })
      const pub = new Uint8Array(spki.subarray(spki.length - 32))
      const msg = new Uint8Array(100 + i * 300).map((_, j) => (j * 13 + i) & 0xff)
      const sig = new Uint8Array(sign(null, msg, privateKey))
      expect(ed25519Verify(sig, msg, pub)).toBe(true)
      const badMsg = msg.slice()
      badMsg[5] ^= 1
      expect(ed25519Verify(sig, badMsg, pub)).toBe(false)
      const badSig = sig.slice()
      badSig[40] ^= 1
      expect(ed25519Verify(badSig, msg, pub)).toBe(false)
      const other = generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' })
      expect(ed25519Verify(sig, msg, new Uint8Array(other.subarray(other.length - 32)))).toBe(false)
    }
  })
  it('rejects malformed input without throwing', () => {
    expect(ed25519Verify(new Uint8Array(64), new Uint8Array(), new Uint8Array(32))).toBe(false)
    expect(ed25519Verify(new Uint8Array(10), new Uint8Array(), new Uint8Array(32))).toBe(false)
    expect(ed25519Verify(new Uint8Array(64).fill(255), new Uint8Array(), new Uint8Array(32).fill(255))).toBe(false)
  })
})
