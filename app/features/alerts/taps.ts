// Open the wallet when the user taps one of our notifications.
import * as Notifications from 'expo-notifications'
import { useEffect, useRef } from 'react'
import { isSolanaAddress } from '@/core/base58'

/** The wallet a notification tap should open, or null. Pure, tested. */
export function tapTarget(data: unknown): { address: string; cluster: 'mainnet' | 'devnet' } | null {
  const d = (data && typeof data === 'object' ? data : {}) as { address?: unknown; cluster?: unknown }
  if (isSolanaAddress(d.address) && (d.cluster === 'mainnet' || d.cluster === 'devnet'))
    return { address: d.address, cluster: d.cluster }
  return null
}

// Listener + one-time read of the tap that opened the app, each guarded: a notification problem must never stop the
// app from opening (0.2.1).
export function useNotificationTaps(open: (address: string, cluster: string) => void) {
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  })
  useEffect(() => {
    const handle = (r: Notifications.NotificationResponse | null | undefined) => {
      const t = tapTarget(r?.notification.request.content.data)
      if (t) openRef.current(t.address, t.cluster)
    }
    let sub: { remove: () => void } | null = null
    try {
      sub = Notifications.addNotificationResponseReceivedListener(handle)
    } catch {
      sub = null
    }
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        handle(r)
        return Notifications.clearLastNotificationResponseAsync()
      })
      .catch(() => undefined)
    return () => sub?.remove()
  }, [])
}
