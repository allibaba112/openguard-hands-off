// Local notifications only (expo-notifications, no push token, no FCM, no server). Free.
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import type { AlertText } from '@/core/alerts'

export const CHANNEL = 'wallet-changes'

export async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Wallet changes',
    description: 'New spending approvals or issuer powers on wallets you watch',
    importance: Notifications.AndroidImportance.DEFAULT,
  })
}

/** Ask for notification permission (Android 13+ shows the system prompt). True if granted. */
export async function requestNotifyPermission(): Promise<boolean> {
  await ensureChannel()
  const cur = await Notifications.getPermissionsAsync()
  if (cur.granted) return true
  const next = await Notifications.requestPermissionsAsync()
  return next.granted
}

export async function notify(a: AlertText, data: { address: string; cluster: string }): Promise<void> {
  await ensureChannel()
  await Notifications.scheduleNotificationAsync({
    content: { title: a.title, body: a.body, data },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  })
}

/** Show our notifications while the app is open. Never throws: alerts are optional, opening the app is not. */
export function initForeground(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    })
  } catch {
    // alerts stay quiet in the foreground
  }
}
