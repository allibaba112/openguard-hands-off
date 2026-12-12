// Wallet connection through Seeker Connect (Mobile Wallet Adapter underneath; Seed Vault on Seeker,
// any MWA wallet such as the Fake Wallet elsewhere). The ONLY signing entry point takes transaction
// bytes that the caller has already checked with our guards. We never see or hold a private key.
import { SeekerConnect, StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react'
import { AppConfig } from '@/constants/app-config'
import { base58Encode } from '@/core/base58'
import { AppError, walletHostOf, walletNameOf } from '@/core/errors'
import type { Cluster } from '@/core/scan'
import { auditSignedTransaction, type SignedAudit } from '@/core/signed-check'
import { setLastAudit } from '@/features/flow/audit-store'

export interface WalletAccount {
  address: string
  label: string
}

/** What we know about the connected wallet, for the debug report. Never includes the auth token. */
export interface WalletInfo {
  chain?: string
  host?: string
  /** Friendly wallet name when the endpoint host is one we know (Phantom, Solflare ...). */
  name?: string
  /** The account label the wallet reported, when it is not just the address. */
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
  /**
   * Sign pre-checked bytes. If the wallet supports sign-only, we decode what it returned and accept it only
   * if it is our transaction plus harmless wallet additions (core/signed-check.ts), then hand it to
   * `submit` (simulate and send). Otherwise the wallet signs and submits.
   */
  signChecked: (
    bytes: Uint8Array,
    submit: (signed: Uint8Array, audit: SignedAudit) => Promise<string>,
  ) => Promise<string>
}

const WalletContext = createContext<WalletContextValue>({} as WalletContextValue)
export const useWallet = () => useContext(WalletContext)

export function chainId(cluster: Cluster): string {
  return AppConfig.clusters[cluster].id
}

export function WalletProvider({ children, cluster }: PropsWithChildren<{ cluster: Cluster }>) {
  const chain = chainId(cluster)
  const identity = AppConfig.identity
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => ['wallet-authorization', chain], [chain])
  const { data: authorization } = useQuery({
    queryKey,
    queryFn: async () => {
      await SeekerConnect.configure({ chain, identity })
      const restored = await SeekerConnect.restore()
      if (restored && restored.chain !== chain) {
        // The SDK keeps one cached authorization and replays its token on every call, whatever
        // chain we configure now. A token issued for another network makes wallets refuse
        // (Solflare "network mismatch", Phantom declines or signs for the wrong cluster), so
        // forget it locally and let the user connect again for this network.
        await SeekerConnect.disconnect().catch(() => undefined)
        return null
      }
      return restored
    },
  })

  const [route, setRoute] = useState<WalletInfo['route']>(undefined)
  const value = useMemo<WalletContextValue>(() => {
    const account = toAccount(authorization)
    const caps = authorization?.capabilities
    const host = walletHostOf(authorization?.walletUriBase)
    const label = account && account.label !== account.address ? account.label.slice(0, 40) : undefined
    const info: WalletInfo = {
      chain: authorization?.chain,
      host,
      name: walletNameOf(host),
      label,
      features: caps?.features,
      signAndSend: caps?.supportsSignAndSendTransactions,
      versions: caps?.supportedTransactionVersions,
      route,
    }
    async function client() {
      await SeekerConnect.configure({ chain, identity })
      return SeekerConnect
    }
    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, next)
    }
    return {
      account,
      chain,
      info,
      async connect() {
        const c = await client()
        let next = await c.connect()
        if (next.chain !== chain) {
          // connect() returns any cached authorization; make sure it is for this network.
          await c.disconnect()
          next = await c.connect()
        }
        if (next.chain !== chain)
          throw new AppError('chain-mismatch', `The wallet authorized ${next.chain}, not ${chain}`, {
            stage: 'connect',
          })
        await setAuthorization(next)
        const acc = toAccount(next)
        if (!acc) throw new AppError('no-account', 'The wallet returned no account', { stage: 'connect' })
        return acc
      },
      async disconnect() {
        await (await client()).disconnect()
        await setAuthorization(null)
      },
      async signChecked(bytes, submit) {
        if (!account || !authorization) throw new AppError('not-connected', 'Connect a wallet first', { stage: 'sign' })
        if (authorization.chain !== chain) {
          await setAuthorization(null)
          throw new AppError(
            'chain-mismatch',
            `Connected for ${authorization.chain}, but Hands Off is on ${chain}. Connect again.`,
            { stage: 'sign' },
          )
        }
        const c = await client()
        // Prefer sign-only: we then check the wallet signed exactly what was reviewed and send it to
        // the network the user picked ourselves, so the wallet's own network setting cannot matter.
        const signOnly =
          !!caps?.features?.includes('solana:signTransactions') || caps?.supportsSignAndSendTransactions === false
        setRoute(signOnly ? 'signTransactions' : 'signAndSendTransactions')
        setLastAudit(null)
        try {
          if (signOnly) {
            const [signed] = await c.signTransactions([bytes])
            if (!signed) throw new AppError('no-signature', 'The wallet returned nothing to send', { stage: 'sign' })
            // Wallets add priority fees and safety checks. Accept only what core/signed-check.ts allows.
            const audit = auditSignedTransaction(bytes, signed, account.address)
            setLastAudit(audit)
            if (!audit.ok) {
              throw new AppError(
                'tx-changed',
                `The wallet changed the transaction in a way Hands Off does not accept: ${audit.problems[0] ?? 'unknown change'}. Nothing was sent.`,
                {
                  stage: 'sign',
                  hint: 'Tap Copy debug info and send it to us: it lists exactly what the wallet changed. Your funds were not touched.',
                },
              )
            }
            return await submit(signed, audit)
          }
          const [signature] = await c.signAndSendTransactions([bytes], { commitment: 'confirmed' })
          if (!signature || signature.length !== 64)
            throw new AppError('no-signature', 'The wallet did not return a signature', { stage: 'sign' })
          return base58Encode(signature)
        } catch (e) {
          // The SDK drops a token the wallet no longer honors; mirror that so the UI asks to connect.
          if ((e as { code?: string }).code === 'authorization-declined') await setAuthorization(null)
          throw e
        }
      },
    }
  }, [authorization, chain, identity, queryClient, queryKey, route])

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

function toAccount(a: StoredAuthorization | null | undefined): WalletAccount | undefined {
  const acc = a?.accounts[0]
  return acc ? { address: acc.address, label: acc.label ?? acc.address } : undefined
}
