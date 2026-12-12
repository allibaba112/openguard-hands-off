// Open the wallet when the user taps one of our notifications.
import * as Notifications from 'expo-notifications'
import { useEffect } from 'react'
import { isSolanaAddress } from '@/core/base58'

export function useNotificationTaps(open: (address: string, cluster: string) => void) {
  const last = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const d = last?.notification.request.content.data as { address?: unknown; cluster?: unknown } | undefined
    if (d && isSolanaAddress(d.address) && (d.cluster === 'mainnet' || d.cluster === 'devnet'))
      open(d.address, d.cluster)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last])
}
