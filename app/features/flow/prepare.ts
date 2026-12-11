// Prepare a transaction for review: re-read chain state, build, run the guard on the exact bytes,
// simulate, and only then allow signing. Pure orchestration over core/; network via Net.
import { getAddressEncoder, getProgramDerivedAddress, address as toAddress } from '@solana/kit'
import { fromUint8Array } from 'js-base64'
import { base58Encode } from '@/core/base58'
import { compileUnsigned } from '@/core/compile'
import { buildDemoApprovalInstructions, checkDemoApprovalTransaction, ATA_PROGRAM, DEVNET_GENESIS } from '@/core/demo'
import { parseTokenAccount, TOKEN_PROGRAM } from '@/core/holdings'
import { WSOL_MINT } from '@/core/known'
import { buildRevokeInstructions, checkRevokeTransaction, type RevokeTarget } from '@/core/revoke'
import { ACCOUNT_RPCS, INDEXED_RPCS, rpcCall, type Cluster, type Net } from '@/core/scan'
import { checkSimulation } from '@/core/simulate'
import type { ParsedTransaction } from '@/core/txparse'

export interface Prepared {
  bytes: Uint8Array
  base64: string
  parsed: ParsedTransaction | null
  checks: { label: string; ok: boolean; detail?: string }[]
  ok: boolean
  preparedAt: number
  feeLamports: number
  targets: RevokeTarget[]
}

const BASE_FEE = 5000

async function latestBlockhash(net: Net, cluster: Cluster) {
  const r = await rpcCall<{ value: { blockhash: string; lastValidBlockHeight: number } }>(net, INDEXED_RPCS[cluster], 'getLatestBlockhash', [
    { commitment: 'confirmed' },
  ])
  return { blockhash: r.value.blockhash, lastValidBlockHeight: BigInt(r.value.lastValidBlockHeight) }
}

async function simulate(net: Net, cluster: Cluster, base64: string, accounts: string[]) {
  const r = await rpcCall<{ value: unknown }>(net, INDEXED_RPCS[cluster], 'simulateTransaction', [
    base64,
    {
      encoding: 'base64',
      sigVerify: false,
      replaceRecentBlockhash: false,
      commitment: 'confirmed',
      ...(accounts.length ? { accounts: { encoding: 'jsonParsed', addresses: accounts } } : {}),
    },
  ])
  return r.value
}

export async function prepareRevoke(owner: string, cluster: Cluster, wanted: RevokeTarget[], net: Net): Promise<Prepared> {
  // 1. Fresh chain state for exactly the selected accounts. Drop anything that changed under us.
  const fresh = await rpcCall<{ value: unknown[] }>(net, ACCOUNT_RPCS[cluster], 'getMultipleAccounts', [
    wanted.map((t) => t.account),
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ])
  const before = new Map<string, bigint>()
  const targets: RevokeTarget[] = []
  wanted.forEach((t, i) => {
    const h = parseTokenAccount({ pubkey: t.account, account: fresh.value?.[i] })
    if (h && h.owner === owner && h.delegate && h.program === t.program) {
      targets.push({ ...t, delegate: h.delegate })
      before.set(h.account, h.amountRaw)
    }
  })
  if (targets.length === 0) throw new Error('These approvals are already gone. Pull to refresh.')
  // 2. Build and compile.
  const lifetime = await latestBlockhash(net, cluster)
  const { bytes, base64 } = compileUnsigned(owner, lifetime, buildRevokeInstructions(owner, targets))
  // 3. Guard the exact bytes.
  const guard = checkRevokeTransaction(bytes, owner, targets)
  const checks: Prepared['checks'] = [
    { label: `Only SPL Token "Revoke" instructions (${targets.length})`, ok: guard.ok, detail: guard.problems.join('; ') || undefined },
    { label: 'Only the accounts you selected, all owned by this wallet', ok: guard.ok },
    { label: 'Your wallet is the only signer and pays the fee', ok: guard.ok },
  ]
  // 4. Simulate on the network before asking for a signature.
  if (guard.ok) {
    const sim = checkSimulation(await simulate(net, cluster, base64, targets.map((t) => t.account)), owner, targets, before)
    checks.push({
      label: 'Simulation: approvals removed, balances unchanged',
      ok: sim.ok,
      detail: sim.ok ? `${sim.revokesLogged} revoke(s) ran${sim.unitsConsumed ? `, ${sim.unitsConsumed} compute units` : ''}` : sim.problems.join('; '),
    })
  } else {
    checks.push({ label: 'Simulation skipped: the guard refused this transaction', ok: false })
  }
  return { bytes, base64, parsed: guard.parsed, checks, ok: checks.every((c) => c.ok), preparedAt: Date.now(), feeLamports: BASE_FEE, targets }
}

/** Random 32 bytes as a delegate: no private key exists for it, so nobody can ever use the demo approval. */
export function throwawayDelegate(): string {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return base58Encode(b)
}

export async function prepareDemoApproval(owner: string, cluster: Cluster, net: Net): Promise<Prepared & { ata: string; delegate: string }> {
  if (cluster === 'mainnet') throw new Error('Test approvals are only available on devnet')
  if (cluster === 'devnet') {
    const genesis = await rpcCall<string>(net, INDEXED_RPCS[cluster], 'getGenesisHash', [])
    if (genesis !== DEVNET_GENESIS) throw new Error('This RPC is not Solana devnet. Refusing to continue.')
  }
  const enc = getAddressEncoder()
  const [ata] = await getProgramDerivedAddress({
    programAddress: toAddress(ATA_PROGRAM),
    seeds: [enc.encode(toAddress(owner)), enc.encode(toAddress(TOKEN_PROGRAM)), enc.encode(toAddress(WSOL_MINT))],
  })
  const delegate = throwawayDelegate()
  const p = { owner, ata: String(ata), delegate }
  const lifetime = await latestBlockhash(net, cluster)
  const { bytes, base64 } = compileUnsigned(owner, lifetime, buildDemoApprovalInstructions(p))
  const guard = checkDemoApprovalTransaction(bytes, p)
  const checks: Prepared['checks'] = [
    { label: `Only the four demo steps (wrap 0.002 ${cluster} SOL, approve 0.001)`, ok: guard.ok, detail: guard.problems.join('; ') || undefined },
    { label: 'Delegate is a throwaway key with no private key', ok: true },
  ]
  if (guard.ok) {
    const v = (await simulate(net, cluster, base64, [])) as { err?: unknown }
    const ok = v && (v.err === null || v.err === undefined)
    checks.push({ label: 'Simulation passed', ok: !!ok, detail: ok ? undefined : `Simulation failed: ${JSON.stringify(v?.err).slice(0, 120)}. Do you have test SOL on this network?` })
  }
  return { bytes, base64, parsed: null, checks, ok: checks.every((c) => c.ok), preparedAt: Date.now(), feeLamports: BASE_FEE, targets: [], ...p }
}

export async function submitSigned(net: Net, cluster: Cluster, signed: Uint8Array): Promise<string> {
  const b64 = fromUint8Array(signed)
  return rpcCall<string>(net, INDEXED_RPCS[cluster], 'sendTransaction', [b64, { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 }])
}

export async function waitForConfirmation(net: Net, cluster: Cluster, signature: string, timeoutMs = 45000): Promise<boolean> {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const r = await rpcCall<{ value: ({ confirmationStatus?: string; err?: unknown } | null)[] }>(net, INDEXED_RPCS[cluster], 'getSignatureStatuses', [
      [signature],
    ]).catch(() => null)
    const s = r?.value?.[0]
    if (s?.err) throw new Error('The transaction failed on chain')
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return true
    await new Promise((res) => setTimeout(res, 1500))
  }
  return false
}

/** Blockhashes expire after about a minute; re-prepare (re-check, re-simulate) after 40 s. */
export const STALE_MS = 40_000
export function isStale(p: Prepared | null): boolean {
  return !p || Date.now() - p.preparedAt > STALE_MS
}
