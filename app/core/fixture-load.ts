// Rebuild typed objects from a captured fixture (tests and the screenshot harness).
import type { Holding } from './holdings'
import type { MarketToken } from './market'
import type { MintFacts } from './powers'
import type { DelegateInfo } from './scan'

export interface FixtureJson {
  owner: string
  lamports: string
  holdings: (Omit<Holding, 'amountRaw' | 'delegatedRaw'> & { amountRaw: string; delegatedRaw: string })[]
  mints: Record<string, MintFacts | null>
  delegates: Record<string, DelegateInfo>
  market: Record<string, MarketToken>
}

export function loadFixture(j: FixtureJson) {
  return {
    owner: j.owner,
    lamports: BigInt(j.lamports),
    holdings: j.holdings.map((h) => ({ ...h, amountRaw: BigInt(h.amountRaw), delegatedRaw: BigInt(h.delegatedRaw) })) as Holding[],
    mints: new Map(Object.entries(j.mints)),
    delegates: new Map(Object.entries(j.delegates)),
    market: new Map(Object.entries(j.market)),
  }
}
