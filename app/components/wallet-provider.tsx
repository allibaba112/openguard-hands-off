// Wallet connection through Seeker Connect (Mobile Wallet Adapter underneath; Seed Vault on Seeker,
// any MWA wallet such as the Fake Wallet elsewhere). The ONLY signing entry point takes transaction
// bytes that the caller has already checked with our guards. We never see or hold a private key.
import { SeekerConnect, StoredAuthorization } from '@solana-mobile/seeker-connect-react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'
import { AppConfig } from '@/constants/app-config'
import { base58Encode } from '@/core/base58'
import type { Cluster } from '@/core/scan'
import { sameMessageSigned } from '@/core/txparse'

export interface WalletAccount {
  address: string
  label: string
}

export interface WalletContextValue {
  account?: WalletAccount
  chain: string
  connect: () => Promise<WalletAccount>
  disconnect: () => Promise<void>
  /**
   * Sign pre-checked bytes. If the wallet supports sign-only, we verify it signed exactly the reviewed
   * message and submit it ourselves; otherwise the wallet signs and submits.
   */
  signChecked: (bytes: Uint8Array, submit: (signed: Uint8Array) => Promise<string>) => Promise<string>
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
      return restored?.chain === chain ? restored : null
    },
  })

  const value = useMemo<WalletContextValue>(() => {
    const account = toAccount(authorization)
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
      async connect() {
        const next = await (await client()).connect()
        await setAuthorization(next)
        return toAccount(next)!
      },
      async disconnect() {
        await (await client()).disconnect()
        await setAuthorization(null)
      },
      async signChecked(bytes, submit) {
        if (!account) throw new Error('Connect a wallet first')
        const c = await client()
        const features = authorization?.capabilities?.features ?? []
        if (features.includes('solana:signTransactions')) {
          const [signed] = await c.signTransactions([bytes])
          if (!signed || !sameMessageSigned(bytes, signed)) {
            throw new Error('The wallet returned a different transaction from the one you reviewed. Nothing was sent.')
          }
          return submit(signed)
        }
        const [signature] = await c.signAndSendTransactions([bytes])
        if (!signature || signature.length !== 64) throw new Error('The wallet did not return a signature')
        return base58Encode(signature)
      },
    }
  }, [authorization, chain, identity, queryClient, queryKey])

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

function toAccount(a: StoredAuthorization | null | undefined): WalletAccount | undefined {
  const acc = a?.accounts[0]
  return acc ? { address: acc.address, label: acc.label ?? acc.address } : undefined
}
