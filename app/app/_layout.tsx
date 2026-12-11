import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { color } from '@/constants/theme'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg }, animation: 'fade_from_bottom' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="wallet/[address]" />
        <Stack.Screen name="review" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
