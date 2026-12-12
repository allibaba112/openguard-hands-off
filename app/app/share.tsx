// Share an exposure card image through the Android share sheet. Address hidden unless the user turns it on.
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { type ComponentRef, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { AppBar } from '@/components/app-bar'
import { Screen } from '@/components/screen'
import { CARD_W, ShareCard } from '@/components/share-card'
import { Button, Checkbox, Row, T } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { MIN_TAP, space } from '@/constants/theme'
import { shareViewAsImage } from '@/features/share/capture'
import { getShare } from '@/features/share/share-store'

export default function Share() {
  const s = getShare()
  const ref = useRef<ComponentRef<typeof View>>(null)
  const [showAddress, setShowAddress] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  if (!s) {
    return (
      <Screen header={<AppBar title="Share" close />}>
        <T variant="h2">Open a wallet first.</T>
        <Button title="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </Screen>
    )
  }
  async function onShare() {
    setBusy(true)
    try {
      const ok = await shareViewAsImage(ref)
      if (ok) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      else toast('Sharing is not available on this device')
    } catch (e) {
      toast(`Could not share: ${(e as Error).message?.slice(0, 60) ?? 'error'}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Screen
      header={<AppBar title="Share your check" subtitle="An image, no links back to you" close />}
      footer={
        <Button icon="share" title="Share image" testID="share-image" loading={busy} onPress={() => void onShare()} />
      }
    >
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: CARD_W, alignItems: 'center' }}>
          <View ref={ref} collapsable={false} style={{ transform: [{ scale: 1 }] }}>
            <ShareCard s={s} showAddress={showAddress} />
          </View>
        </View>
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: showAddress }}
        onPress={() => setShowAddress(!showAddress)}
        style={{ minHeight: MIN_TAP }}
      >
        <Row style={{ gap: space.xs }}>
          <Checkbox
            checked={showAddress}
            onToggle={() => setShowAddress(!showAddress)}
            label="Include wallet address"
          />
          <View style={{ flex: 1 }}>
            <T variant="body">Include the wallet address</T>
            <T variant="small">Off by default. Anyone with the address can see the wallet&apos;s balances.</T>
          </View>
        </Row>
      </Pressable>
      <T variant="small">
        The image shows dollar totals and issuer names only. It is made on this phone; nothing is uploaded.
      </T>
    </Screen>
  )
}
