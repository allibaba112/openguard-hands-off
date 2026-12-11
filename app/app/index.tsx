import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { Screen } from '@/components/screen'
import { Button, Card, Row, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, radius, space, weight } from '@/constants/theme'
import { isSolanaAddress } from '@/core/base58'
import { shortAddress } from '@/core/format'
import { useSettings } from '@/features/settings/settings-store'

/** A public mainnet wallet with real issuer exposure (PYUSD, USDG, tokenized stocks). Owner unknown; not implied. */
export const EXAMPLE_WALLET = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'

const POINTS = [
  ['In dollars', 'See how much of your wallet an issuer could freeze, take or pause, priced with CoinGecko.'],
  ['By key', 'One key often controls several of your tokens. See every key and what it can do.'],
  ['One tap off', 'Revoke spending approvals you gave apps, signed in your own wallet after a full preview.'],
] as const

export default function Onboarding() {
  const { account, connect } = useWallet()
  const { cluster } = useSettings()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [addr, setAddr] = useState('')
  const valid = isSolanaAddress(addr.trim())

  async function onConnect() {
    setBusy(true)
    setErr(null)
    try {
      const a = account ?? (await connect())
      router.push({ pathname: '/wallet/[address]', params: { address: a.address } })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not connect')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="eyebrow">OpenGuard · Hands Off</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings and network" onPress={() => router.push('/settings')} style={{ minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: space.sm }}>
          <T variant="small" style={{ color: cluster === 'mainnet' ? color.muted : color.accent, fontWeight: weight.bold }}>
            {cluster === 'mainnet' ? 'Mainnet' : cluster === 'devnet' ? 'Devnet' : 'Localnet'} ⚙
          </T>
        </Pressable>
      </Row>

      <View style={{ gap: space.md, marginTop: space.sm }}>
        <HandMark />
        <T variant="title">Who else can touch your tokens?</T>
        <T variant="muted">Issuers that can freeze or take what you hold, and apps you have approved to spend it. In dollars, on your phone.</T>
      </View>

      <View style={{ gap: space.md }}>
        {POINTS.map(([h, b], i) => (
          <Row key={h} style={{ alignItems: 'flex-start', gap: space.md }}>
            <T variant="accent" style={{ width: 22 }}>{`0${i + 1}`}</T>
            <View style={{ flex: 1 }}>
              <T variant="strong">{h}</T>
              <T variant="muted">{b}</T>
            </View>
          </Row>
        ))}
      </View>

      <View style={{ gap: space.md, marginTop: space.sm }}>
        <Button testID="connect" title={account ? `Open ${shortAddress(account.address)}` : 'Connect wallet'} onPress={() => void onConnect()} loading={busy} accessibilityHint="Opens your wallet app through Mobile Wallet Adapter" />
        {err ? <T variant="small" style={{ color: color.accent }}>{err}</T> : null}
      </View>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Check any address, read-only</T>
        <T variant="small">No wallet needed. Paste a Solana address to see its exposure.</T>
        <Row style={{ gap: space.sm }}>
          <TextInput
            value={addr}
            onChangeText={(t) => setAddr(t.replace(/\s/g, '').slice(0, 44))}
            placeholder="Solana address"
            placeholderTextColor={color.faint}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            accessibilityLabel="Solana address"
            style={{ flex: 1, minHeight: MIN_TAP, borderWidth: 1.5, borderColor: color.control, borderRadius: radius.md, color: color.text, paddingHorizontal: space.md, fontSize: 16 }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paste address"
            onPress={() => void Clipboard.getString().then((s) => setAddr((s || '').trim().slice(0, 44)))}
            style={{ minHeight: MIN_TAP, minWidth: MIN_TAP, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: color.control, alignItems: 'center', justifyContent: 'center' }}
          >
            <T variant="strong">Paste</T>
          </Pressable>
        </Row>
        {addr.length > 0 && !valid ? <T variant="small" style={{ color: color.accent }}>That is not a valid Solana address.</T> : null}
        <Button kind="secondary" title="Check address" disabled={!valid} onPress={() => router.push({ pathname: '/wallet/[address]', params: { address: addr.trim(), ro: '1' } })} />
        {cluster === 'mainnet' ? (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/wallet/[address]', params: { address: EXAMPLE_WALLET, ro: '1' } })} style={{ minHeight: MIN_TAP, justifyContent: 'center' }}>
            <T variant="small" style={{ textAlign: 'center', textDecorationLine: 'underline' }}>Try a public example wallet</T>
          </Pressable>
        ) : null}
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>Hands Off never holds your keys and will never ask for your seed phrase.</T>
    </Screen>
  )
}

/** Brand mark: the "hands off" palm, drawn with Views (matches the app icon). */
function HandMark() {
  const fingers = [22, 27, 25, 19]
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 64, height: 60 }}>
      <View style={{ position: 'absolute', left: 14, bottom: 26, flexDirection: 'row', alignItems: 'flex-end', gap: 2.5 }}>
        {fingers.map((h, i) => (
          <View key={i} style={{ width: 7.5, height: h + 4, borderRadius: 4, backgroundColor: i === 1 ? color.accent : color.text }} />
        ))}
      </View>
      <View style={{ position: 'absolute', left: 14, bottom: 6, width: 37.5, height: 22, borderRadius: 8, backgroundColor: color.text }} />
      <View style={{ position: 'absolute', left: 1, bottom: 16, width: 17, height: 8, borderRadius: 4, backgroundColor: color.text }} />
    </View>
  )
}
