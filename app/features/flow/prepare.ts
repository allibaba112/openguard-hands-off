// Prepare a transaction for review: re-read chain state, build, run the guard on the exact bytes,
// simulate, and only then allow signing. Pure orchestration over core/; network via Net.
import { fromUint8Array } from 'js-base64'
import { base58Encode } from '@/core/base58'
import { compileUnsigned } from '@/core/compile'
import { buildDemoApprovalInstructions, checkDemoApprovalTransaction, DEMO_LAMPORTS, DEVNET_GENESIS } from '@/core/demo'
import { AppError, rpcHint } from '@/core/errors'
import { associatedTokenAddress } from '@/core/pda'
import { parseTokenAccount, TOKEN_PROGRAM } from '@/core/holdings'
import { WSOL_MINT } from '@/core/known'
import { buildRevokeInstructions, checkRevokeTransaction, type RevokeTarget } from '@/core/revoke'
import { ACCOUNT_RPCS, INDEXED_RPCS, rpcCall, type Cluster, type Net } from '@/core/scan'
import { checkOwnerDebit, checkSimulation, lamportsOf } from '@/core/simulate'
import { ALLOWED_EXTRA_PROGRAMS, type SignedAudit } from '@/core/signed-check'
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
  /** Raw token balances at prepare time, for the post-sign simulation (revoke only). */
  beforeBalances?: Map<string, bigint>
  /** SOL the wallet may lose besides the network fee (demo: wrapped amount + account rent; revoke: none). */
  maxOwnerDebitLamports?: number
  /** Set when the wallet cannot pay for this on the selected network. */
  needsSol?: { haveLamports: number; needLamports: number }
}

/** Rent-exempt minimum for a 165-byte token account. */
export const TOKEN_ACCOUNT_RENT = 2_039_280

function simDetail(v: unknown): string {
  const o = (v ?? {}) as { err?: unknown; logs?: unknown }
  const logs = Array.isArray(o.logs) ? o.logs.filter((l): l is string => typeof l === 'string') : []
  const err = typeof o.err === 'string' ? o.err : JSON.stringify(o.err ?? null)
  const tail = logs
    .filter((l) => /error|failed|insufficient/i.test(l))
    .slice(-2)
    .join(' · ')
  const hint = rpcHint(err, logs)
  return [`Simulation failed: ${String(err).slice(0, 140)}`, tail && tail.slice(0, 200), hint]
    .filter(Boolean)
    .join('. ')
}

const BASE_FEE = 5000

async function latestBlockhash(net: Net, cluster: Cluster) {
  const r = await rpcCall<{ value: { blockhash: string; lastValidBlockHeight: number } }>(
    net,
    INDEXED_RPCS[cluster],
    'getLatestBlockhash',
    [{ commitment: 'confirmed' }],
  )
  return { blockhash: r.value.blockhash, lastValidBlockHeight: BigInt(r.value.lastValidBlockHeight) }
}

async function simulate(net: Net, cluster: Cluster, base64: string, accounts: string[], sigVerify = false) {
  const r = await rpcCall<{ value: unknown }>(net, INDEXED_RPCS[cluster], 'simulateTransaction', [
    base64,
    {
      encoding: 'base64',
      sigVerify,
      replaceRecentBlockhash: false,
      commitment: 'confirmed',
      ...(accounts.length ? { accounts: { encoding: 'jsonParsed', addresses: accounts } } : {}),
    },
  ])
  return r.value
}

export async function prepareRevoke(
  owner: string,
  cluster: Cluster,
  wanted: RevokeTarget[],
  net: Net,
): Promise<Prepared> {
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
    {
      label: `Only SPL Token "Revoke" instructions (${targets.length})`,
      ok: guard.ok,
      detail: guard.problems.join('; ') || undefined,
    },
    { label: 'Only the accounts you selected, all owned by this wallet', ok: guard.ok },
    { label: 'Your wallet is the only signer and pays the fee', ok: guard.ok },
  ]
  // 4. Simulate on the network before asking for a signature.
  if (guard.ok) {
    const simValue = await simulate(
      net,
      cluster,
      base64,
      targets.map((t) => t.account),
    )
    const sim = checkSimulation(simValue, owner, targets, before)
    const simErr = (simValue as { err?: unknown } | null)?.err
    checks.push({
      label: 'Simulation: approvals removed, balances unchanged',
      ok: sim.ok,
      detail: sim.ok
        ? `${sim.revokesLogged} revoke(s) ran${sim.unitsConsumed ? `, ${sim.unitsConsumed} compute units` : ''}`
        : simErr !== null && simErr !== undefined
          ? simDetail(simValue)
          : sim.problems.join('; '),
    })
  } else {
    checks.push({ label: 'Simulation skipped: the guard refused this transaction', ok: false })
  }
  return {
    bytes,
    base64,
    parsed: guard.parsed,
    checks,
    ok: checks.every((c) => c.ok),
    preparedAt: Date.now(),
    feeLamports: BASE_FEE,
    targets,
    beforeBalances: before,
    maxOwnerDebitLamports: 0,
  }
}

/** Random 32 bytes as a delegate: no private key exists for it, so nobody can ever use the demo approval. */
export function throwawayDelegate(): string {
  const b = new Uint8Array(32)
  if (typeof globalThis.crypto?.getRandomValues !== 'function')
    throw new AppError('no-random', 'Secure random numbers are not available on this device', { stage: 'prepare' })
  globalThis.crypto.getRandomValues(b)
  return base58Encode(b)
}

export async function prepareDemoApproval(
  owner: string,
  cluster: Cluster,
  net: Net,
): Promise<Prepared & { ata: string; delegate: string }> {
  if (cluster === 'mainnet') throw new Error('Test approvals are only available on devnet')
  if (cluster === 'devnet') {
    const genesis = await rpcCall<string>(net, INDEXED_RPCS[cluster], 'getGenesisHash', [])
    if (genesis !== DEVNET_GENESIS) throw new Error('This RPC is not Solana devnet. Refusing to continue.')
  }
  const ata = associatedTokenAddress(owner, WSOL_MINT, TOKEN_PROGRAM)
  // Can this wallet pay? 0.002 wrapped + the wSOL account's rent if it doesn't exist yet + the fee.
  const [bal, ataInfo] = await Promise.all([
    rpcCall<{ value: number }>(net, INDEXED_RPCS[cluster], 'getBalance', [owner, { commitment: 'confirmed' }]),
    rpcCall<{ value: unknown }>(net, ACCOUNT_RPCS[cluster], 'getAccountInfo', [
      ata,
      { encoding: 'base64', commitment: 'confirmed' },
    ]),
  ])
  const haveLamports = Number(bal?.value ?? 0)
  const needLamports = Number(DEMO_LAMPORTS) + BASE_FEE + (ataInfo?.value ? 0 : TOKEN_ACCOUNT_RENT)
  const delegate = throwawayDelegate()
  const p = { owner, ata, delegate }
  const lifetime = await latestBlockhash(net, cluster)
  const { bytes, base64 } = compileUnsigned(owner, lifetime, buildDemoApprovalInstructions(p))
  const guard = checkDemoApprovalTransaction(bytes, p)
  if (haveLamports < needLamports) {
    return {
      bytes,
      base64,
      parsed: null,
      ok: false,
      preparedAt: Date.now(),
      feeLamports: BASE_FEE,
      targets: [],
      ...p,
      needsSol: { haveLamports, needLamports },
      checks: [
        {
          label: `Your wallet has enough ${cluster} SOL`,
          ok: false,
          detail: `Has ${(haveLamports / 1e9).toFixed(6)} SOL, needs about ${(needLamports / 1e9).toFixed(4)} SOL (0.002 to wrap, account rent, fee).`,
        },
      ],
    }
  }
  const checks: Prepared['checks'] = [
    {
      label: `Your wallet has enough ${cluster} SOL`,
      ok: true,
      detail: `${(haveLamports / 1e9).toFixed(4)} SOL available`,
    },
    {
      label: `Only the four demo steps (wrap 0.002 ${cluster} SOL, approve 0.001)`,
      ok: guard.ok,
      detail: guard.problems.join('; ') || undefined,
    },
    { label: 'Delegate is a throwaway key with no private key', ok: true },
  ]
  if (guard.ok) {
    const v = (await simulate(net, cluster, base64, [])) as { err?: unknown; unitsConsumed?: number }
    const ok = !!v && (v.err === null || v.err === undefined)
    checks.push({
      label: 'Simulation passed',
      ok,
      detail: ok ? (v.unitsConsumed ? `${v.unitsConsumed} compute units` : undefined) : simDetail(v),
    })
  }
  return {
    bytes,
    base64,
    parsed: null,
    checks,
    ok: checks.every((c) => c.ok),
    preparedAt: Date.now(),
    feeLamports: BASE_FEE,
    targets: [],
    maxOwnerDebitLamports: Number(DEMO_LAMPORTS) + TOKEN_ACCOUNT_RENT,
    ...p,
  }
}

export async function submitSigned(net: Net, cluster: Cluster, signed: Uint8Array): Promise<string> {
  const b64 = fromUint8Array(signed)
  return rpcCall<string>(net, INDEXED_RPCS[cluster], 'sendTransaction', [
    b64,
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 },
  ])
}

/**
 * Last stop before the network. The wallet has signed; the transaction may differ from the one we built
 * (core/signed-check.ts already proved the difference is harmless). Simulate the exact signed bytes, with
 * signature verification and the wallet's own blockhash, and refuse unless they behave as promised:
 * revokes remove the approvals and move no tokens, your SOL goes down only by what this step needs plus fees.
 * Only then send the raw bytes.
 */
export async function simulateThenSend(
  net: Net,
  cluster: Cluster,
  owner: string,
  p: Pick<Prepared, 'targets' | 'beforeBalances' | 'maxOwnerDebitLamports'>,
  signed: Uint8Array,
  audit: SignedAudit,
): Promise<string> {
  const base64 = fromUint8Array(signed)
  const tokenAccounts = p.targets.map((t) => t.account)
  const balBefore = await rpcCall<{ value: number }>(net, INDEXED_RPCS[cluster], 'getBalance', [
    owner,
    { commitment: 'confirmed' },
  ])
  const value = (await simulate(net, cluster, base64, [...tokenAccounts, owner], true)) as {
    err?: unknown
    accounts?: unknown[]
  } | null
  if (!value || (value.err !== null && value.err !== undefined)) {
    throw new AppError('sim-failed', simDetail(value), {
      stage: 'submit',
      hint: 'The wallet signed it, but it would fail on the network, so it was not sent. Nothing was spent. Try again.',
    })
  }
  const accounts = Array.isArray(value.accounts) ? value.accounts : []
  const problems: string[] = []
  if (p.targets.length) {
    const check = checkSimulation(
      { ...value, accounts: accounts.slice(0, tokenAccounts.length) },
      owner,
      p.targets,
      p.beforeBalances ?? new Map(),
      ALLOWED_EXTRA_PROGRAMS,
    )
    problems.push(...check.problems)
  }
  const debit = checkOwnerDebit(
    Number(balBefore?.value ?? 0),
    lamportsOf(accounts[tokenAccounts.length]),
    (p.maxOwnerDebitLamports ?? 0) + audit.feeLamports,
  )
  problems.push(...debit.problems)
  if (problems.length)
    throw new AppError(
      'sim-mismatch',
      `The signed transaction did not pass the final simulation: ${problems.join('; ')}`,
      {
        stage: 'submit',
        hint: 'Nothing was sent.',
      },
    )
  return rpcCall<string>(net, INDEXED_RPCS[cluster], 'sendTransaction', [
    base64,
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 },
  ])
}

export async function waitForConfirmation(
  net: Net,
  cluster: Cluster,
  signature: string,
  timeoutMs = 45000,
): Promise<boolean> {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const r = await rpcCall<{ value: ({ confirmationStatus?: string; err?: unknown } | null)[] }>(
      net,
      INDEXED_RPCS[cluster],
      'getSignatureStatuses',
      [[signature]],
    ).catch(() => null)
    const s = r?.value?.[0]
    if (s?.err) throw new Error('The transaction failed on chain')
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return true
    await new Promise((res) => setTimeout(res, 1500))
  }
  return false
}

/**
 * A blockhash is valid for ~150 blocks (about 60 s). The user still has to read and approve in the
 * wallet after we hand it over, so anything older than 15 s is rebuilt (fresh blockhash, re-checked,
 * re-simulated) right before signing. Before 0.1.1 this was 40 s, which could leave too little time.
 */
export const STALE_MS = 15_000
export function isStale(p: Prepared | null): boolean {
  return !p || Date.now() - p.preparedAt > STALE_MS
}
