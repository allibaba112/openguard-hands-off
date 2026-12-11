// Writes account JSON files for `solana-test-validator --account`, so a local validator starts with a
// throwaway test wallet that holds real mainnet token mints (cloned) and has given two spending approvals.
// Test fixture only: these balances exist on the local validator, nowhere else.
// Usage: npx tsx scripts/localnet-seed.mts <ownerAddress> <outDir>
import { address, getAddressEncoder, getProgramDerivedAddress } from '@solana/kit'
import { writeFileSync, mkdirSync } from 'node:fs'
import { webcrypto } from 'node:crypto'
import { base58Encode } from '../core/base58'

const [owner, out] = process.argv.slice(2)
if (!owner || !out) throw new Error('usage: localnet-seed.mts <owner> <outDir>')
mkdirSync(out, { recursive: true })
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWrfLMVrQ1Edrbc8L'
const enc = getAddressEncoder()
const U64_MAX = (1n << 64n) - 1n

async function ata(mint: string) {
  const [pda] = await getProgramDerivedAddress({ programAddress: address(ATA), seeds: [enc.encode(address(owner)), enc.encode(address(TOKEN)), enc.encode(address(mint))] })
  return pda as string
}
function randomAddress() {
  return base58Encode(webcrypto.getRandomValues(new Uint8Array(32)))
}
function u64(v: bigint) {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, v, true)
  return b
}
function tokenAccount(mint: string, amount: bigint, delegate?: string, delegated = 0n) {
  const d = new Uint8Array(165)
  d.set(enc.encode(address(mint)), 0)
  d.set(enc.encode(address(owner)), 32)
  d.set(u64(amount), 64)
  if (delegate) {
    d.set([1, 0, 0, 0], 72)
    d.set(enc.encode(address(delegate)), 76)
  }
  d[108] = 1 // initialized
  d.set(u64(delegated), 121)
  return d
}
const seeds = [
  { name: 'usdc', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: 1_250_000_000n, delegated: U64_MAX },
  { name: 'bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amount: 2_500_000_000_000n, delegated: 1_000_000_000_000n },
  { name: 'jup', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', amount: 400_000_000n, delegated: 0n },
]
const args: string[] = []
const summary: Record<string, unknown>[] = []
for (const s of seeds) {
  const pubkey = await ata(s.mint)
  const delegate = s.delegated ? randomAddress() : undefined
  const data = tokenAccount(s.mint, s.amount, delegate, s.delegated)
  const file = `${out}/${s.name}.json`
  writeFileSync(file, JSON.stringify({ pubkey, account: { lamports: 2039280, data: [Buffer.from(data).toString('base64'), 'base64'], owner: TOKEN, executable: false, rentEpoch: 0, space: 165 } }))
  args.push('--account', pubkey, file)
  summary.push({ token: s.name, account: pubkey, delegate: delegate ?? null })
}
writeFileSync(`${out}/args.txt`, args.join(' ') + ' ' + seeds.map((s) => `--clone ${s.mint}`).join(' '))
console.log(JSON.stringify(summary, null, 2))
