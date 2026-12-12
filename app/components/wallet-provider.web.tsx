// WEB TEST HARNESS ONLY. Never bundled into the Android app (Metro picks wallet-provider.tsx there).
// Mobile Wallet Adapter is Android-only, so for headless screenshots and the localnet end-to-end run a
// test script injects a throwaway local keypair as window.__HANDS_OFF_HARNESS__. Every other part of the app
// (scan, exposure, guard, simulation, submit) is the same code the APK runs.
import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react'
import { AppConfig } from '@/constants/app-config'
import type { Cluster } from '@/core/scan'
import { auditSignedTransaction, type SignedAudit } from '@/core/signed-check'
import { compileUnsigned, type PlainInstruction } from '@/core/compile'
import { COMPUTE_BUDGET_PROGRAM } from '@/core/signed-check'
import { messageBytes, parseTransaction } from '@/core/txparse'

export interface WalletAccount {
  address: string
  label: string
}
export interface WalletInfo {
  chain?: string
  host?: string
  name?: string
  label?: string
  features?: string[]
  signAndSend?: boolean
  versions?: (string | number)[]
  route?: 'signTransactions' | 'signAndSendTransactions'
}
export interface WalletContextValue {
  account?: WalletAccount
  chain: string
  info: WalletInfo
  connect: () => Promise<WalletAccount>
  disconnect: () => Promise<void>
  signChecked: (
    bytes: Uint8Array,
    submit: (signed: Uint8Array, audit: SignedAudit) => Promise<string>,
  ) => Promise<string>
}
interface Harness {
  address: string
  connected?: boolean
  /** 64-byte Solana secret key (seed + public key). Devnet/localnet throwaway only. */
  secretKey?: number[]
  /** Test only: behave like Phantom/Solflare and add a ComputeBudget limit and price before signing. */
  walletAdds?: 'compute-budget'
}

/** Re-compile the reviewed transaction with ComputeBudget instructions in front, like a real wallet does. */
function withComputeBudget(bytes: Uint8Array): Uint8Array {
  const t = parseTransaction(bytes)
  const le = (n: number, len: number) => Array.from({ length: len }, (_, i) => Math.floor(n / 2 ** (8 * i)) % 256)
  const roleOf = (signer: boolean, writable: boolean) => (signer ? (writable ? 3 : 2) : writable ? 1 : 0) as 0 | 1 | 2 | 3
  const own: PlainInstruction[] = t.instructions.map((ix) => ({
    programAddress: ix.programId,
    accounts: ix.accounts.map((address, i) => ({ address, role: roleOf(ix.signer[i], ix.writable[i]) })),
    data: ix.data,
  }))
  const budget: PlainInstruction[] = [
    { programAddress: COMPUTE_BUDGET_PROGRAM, accounts: [], data: new Uint8Array([2, ...le(300_000, 4)]) },
    { programAddress: COMPUTE_BUDGET_PROGRAM, accounts: [], data: new Uint8Array([3, ...le(1_000, 8)]) },
  ]
  return compileUnsigned(t.feePayer, { blockhash: t.recentBlockhash, lastValidBlockHeight: 0n }, [...budget, ...own]).bytes
}
const h = (globalThis as unknown as { __HANDS_OFF_HARNESS__?: Harness }).__HANDS_OFF_HARNESS__

const WalletContext = createContext<WalletContextValue>({} as WalletContextValue)
export const useWallet = () => useContext(WalletContext)
export const chainId = (cluster: Cluster) => AppConfig.clusters[cluster].id

async function sign(secret: number[], message: Uint8Array): Promise<Uint8Array> {
  const seed = new Uint8Array(secret.slice(0, 32))
  // PKCS#8 wrapper for a raw Ed25519 seed.
  const pkcs8 = new Uint8Array([
    0x30,
    0x2e,
    0x02,
    0x01,
    0x00,
    0x30,
    0x05,
    0x06,
    0x03,
    0x2b,
    0x65,
    0x70,
    0x04,
    0x22,
    0x04,
    0x20,
    ...seed,
  ])
  const key = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, message as BufferSource))
}

export function WalletProvider({ children, cluster }: PropsWithChildren<{ cluster: Cluster }>) {
  const [connected, setConnected] = useState(!!h?.connected)
  const value = useMemo<WalletContextValue>(() => {
    const account = h && connected ? { address: h.address, label: 'Test wallet (harness)' } : undefined
    return {
      account,
      chain: chainId(cluster),
      info: account
        ? {
            chain: chainId(cluster),
            host: 'test-harness',
            features: ['solana:signTransactions'],
            signAndSend: false,
            versions: ['legacy', 0],
            route: 'signTransactions',
          }
        : {},
      async connect() {
        if (!h) throw new Error('Mobile Wallet Adapter is only available in the Android app')
        setConnected(true)
        return { address: h.address, label: 'Test wallet (harness)' }
      },
      async disconnect() {
        setConnected(false)
      },
      async signChecked(bytes, submit) {
        if (!h?.secretKey) throw new Error('No test signer in this harness')
        await new Promise((r) => setTimeout(r, 400))
        const toSign = h.walletAdds === 'compute-budget' ? withComputeBudget(bytes) : bytes
        const sig = await sign(h.secretKey, messageBytes(toSign))
        const signed = toSign.slice()
        signed.set(sig, 1)
        const audit = auditSignedTransaction(bytes, signed, h.address)
        if (!audit.ok) throw new Error('harness signing mismatch: ' + audit.problems.join('; '))
        return submit(signed, audit)
      },
    }
  }, [connected, cluster])
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}
