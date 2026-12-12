import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { DeviceChrome } from '@/components/ui/device-chrome'
import { color } from '@/constants/theme'

export default function RootLayout() {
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
      </Stack>
      <StatusBar style="light" />
      <DeviceChrome />
    </AppProviders>
  )
}
