import { router } from 'expo-router'
import { Pressable, View } from 'react-native'
import { Icon } from '@/components/ui/icon'
import { Row, T } from '@/components/ui/primitives'
import { color, MIN_TAP, radius, space } from '@/constants/theme'
import { useSettings } from '@/features/settings/settings-store'

/** Network indicator + settings entry. Test networks are amber so nobody mistakes them for mainnet. */
export function NetworkPill() {
  const { cluster } = useSettings()
  const test = cluster !== 'mainnet'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Network ${cluster}. Open settings`}
      onPress={() => router.push('/settings')}
      android_ripple={{ color: 'rgba(243,235,221,0.12)', borderless: false }}
      style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
    >
      <Row
        style={{
          gap: 6,
          paddingHorizontal: space.md,
          minHeight: 36,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: test ? color.accent : color.control,
          backgroundColor: test ? color.accentSoft : 'transparent',
        }}
      >
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: test ? color.accent : color.muted }} />
        <T variant="label" style={{ fontSize: 14, color: test ? color.accent : color.text }}>
          {cluster === 'mainnet' ? 'Mainnet' : cluster === 'devnet' ? 'Devnet' : 'Localnet'}
        </T>
        <Icon name="settings" size={18} color={test ? color.accent : color.muted} />
      </Row>
    </Pressable>
  )
}
