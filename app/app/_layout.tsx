import { router, Stack } from 'expo-router'
import { useEffect } from 'react'
import { initForeground } from '@/features/alerts/notify'
import { useNotificationTaps } from '@/features/alerts/taps'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { DeviceChrome } from '@/components/ui/device-chrome'
import { color } from '@/constants/theme'

export default function RootLayout() {
  useEffect(() => initForeground(), [])
  useNotificationTaps((address, cluster) =>
    router.push({ pathname: '/wallet/[address]', params: { address, tab: 'approvals', net: cluster } }),
  )
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="wallet/[address]" />
        <Stack.Screen name="review" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="try" />
        <Stack.Screen name="share" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
      <StatusBar style="light" />
      <DeviceChrome />
    </AppProviders>
  )
}
