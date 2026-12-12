import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren, useEffect } from 'react'
import { ToastProvider } from '@/components/ui/toast'
import { WalletProvider } from '@/components/wallet-provider'
import { loadSettings, useSettings } from '@/features/settings/settings-store'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 60_000 } } })

function WithWallet({ children }: PropsWithChildren) {
  const { cluster } = useSettings()
  useEffect(() => {
    void loadSettings()
  }, [])
  return <WalletProvider cluster={cluster}>{children}</WalletProvider>
}

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <WithWallet>
        <ToastProvider>{children}</ToastProvider>
      </WithWallet>
    </QueryClientProvider>
  )
}
