import { describe, expect, it } from 'vitest'
import mints from './fixtures/mints.json'
import sgt from './fixtures/sgt-mint.json'
import { level, parseMint } from './powers'
import { mintAccount, addr } from './test-helpers'
import { TOKEN_2022_PROGRAM } from './holdings'

const acc = (mint: string) => (mints.accounts as Record<string, unknown>)[mint]
const kinds = (m: string) => parseMint(acc(m))!.powers.map((p) => p.kind)

describe('issuer power detection (real mainnet mint accounts)', () => {
  it('USDC: freeze and mint, no seize', () => {
    expect(kinds('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')).toEqual(['freeze', 'mint'])
    expect(level(parseMint(acc('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')))).toBe('freezable')
  })
  it('PYUSD: permanent delegate (seize) held by the Paxos key', () => {
    const f = parseMint(acc('2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'))!
    const seize = f.powers.find((p) => p.kind === 'seize')!
    expect(seize.key).toBe('2apBGMsS6ti9RyF5TwQTDswXBWskiJP2LD4cUEDqYJjk')
    expect(f.program).toBe('token-2022')
    expect(level(f)).toBe('seizable')
  })
  it('xStocks NVDAx: seize, freeze and pause', () => {
    const k = kinds('Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh')
    expect(k).toEqual(expect.arrayContaining(['seize', 'freeze', 'pause']))
  })
  it('detects a real Seeker Genesis Token mint', () => {
    const f = parseMint(sgt.result.value)!
    expect(f.seekerGenesis).toBe(true)
    expect(f.powers.map((p) => p.kind)).toContain('seize')
  })
  it('does not flag look-alikes as SGT (pointer only, or group only, or classic program)', () => {
    const G = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'
    const pointerOnly = mintAccount({ program: TOKEN_2022_PROGRAM, extensions: [{ extension: 'metadataPointer', state: { metadataAddress: G } }] })
    const groupOnly = mintAccount({ program: TOKEN_2022_PROGRAM, extensions: [{ extension: 'tokenGroupMember', state: { group: G } }] })
    const both = [{ extension: 'metadataPointer', state: { metadataAddress: G } }, { extension: 'tokenGroupMember', state: { group: G } }]
    expect(parseMint(pointerOnly)!.seekerGenesis).toBe(false)
    expect(parseMint(groupOnly)!.seekerGenesis).toBe(false)
    expect(parseMint(mintAccount({ extensions: both }))!.seekerGenesis).toBe(false)
    expect(parseMint(mintAccount({ program: TOKEN_2022_PROGRAM, extensions: both }))!.seekerGenesis).toBe(true)
  })
  it('rejects non-mints and malformed data', () => {
    expect(parseMint(null)).toBeNull()
    expect(parseMint({ data: { parsed: { type: 'account', info: {} } } })).toBeNull()
    expect(parseMint(mintAccount({ decimals: 99 }))).toBeNull()
  })
  it('ignores keys that are not base58 addresses', () => {
    const f = parseMint(mintAccount({ freeze: 'not-a-key<script>' }))!
    expect(f.powers).toEqual([])
    expect(parseMint(mintAccount({ freeze: addr(5) }))!.powers[0].kind).toBe('freeze')
  })
})
