// Captures a real, public mainnet scan (token accounts, mints, prices) to a JSON fixture used by tests and
// the screenshot harness. Usage: npx tsx scripts/capture-fixture.mts <address> <outfile>
import { writeFileSync } from 'node:fs'
import { fetchMarket, scanWallet } from '../core/scan'

const [owner, out] = process.argv.slice(2)
const net = { fetch, timeoutMs: 30000 }
const scan = await scanWallet(owner, 'mainnet', net)
const { market, source } = await fetchMarket([...scan.mints.keys()], net)
const json = JSON.stringify(
  {
    note: 'Real public mainnet data captured for tests/screenshots. Owner identity unknown and not implied.',
    capturedAt: new Date().toISOString(),
    owner,
    slot: scan.slot,
    lamports: scan.lamports.toString(),
    holdings: scan.holdings.map((h) => ({ ...h, amountRaw: h.amountRaw.toString(), delegatedRaw: h.delegatedRaw.toString() })),
    mints: Object.fromEntries(scan.mints),
    delegates: Object.fromEntries(scan.delegates),
    market: Object.fromEntries(market),
    marketSource: source,
  },
  null,
  1,
)
writeFileSync(out, json)
console.log('holdings', scan.holdings.length, 'mints', scan.mints.size, 'priced', [...market.values()].filter((m) => m.priceUsd !== null).length)
