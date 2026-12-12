import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { ErrorPanel } from '@/components/error-panel'
import { HandMark } from '@/components/hand-mark'
import { NetworkPill } from '@/components/network-pill'
import { Screen } from '@/components/screen'
import { Icon } from '@/components/ui/icon'
import { emulatedFontScale } from '@/components/ui/scale'
import { Button, Card, Row, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, radius, space } from '@/constants/theme'
import { isSolanaAddress } from '@/core/base58'
import { describeError, type AppErrorInfo } from '@/core/errors'
import { shortAddress } from '@/core/format'
import { setGuide, useGuide } from '@/features/guide/guide-store'
import { useSettings } from '@/features/settings/settings-store'

/** A public mainnet wallet with real issuer exposure (PYUSD, USDG, tokenized stocks). Owner unknown; not implied. */
export const EXAMPLE_WALLET = '9x6ZXkYmrzs36pXPUEtWQfSyvvywLNcgFFGoBySz8g3j'

const POINTS = [
  ['In dollars', 'How much of your wallet an issuer could freeze, take or pause, priced with CoinGecko.'],
  ['By key', 'One key often controls several of your tokens. See every key and what it can do.'],
  ['One tap off', 'Revoke spending approvals you gave apps, signed in your own wallet after a full preview.'],
] as const

export default function Onboarding() {
  const { account, connect } = useWallet()
  const { cluster } = useSettings()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<AppErrorInfo | null>(null)
  const [addr, setAddr] = useState('')
  const [focused, setFocused] = useState(false)
  const valid = isSolanaAddress(addr.trim())
  const guide = useGuide()

  async function onConnect() {
    setBusy(true)
    setErr(null)
    try {
      const a = account ?? (await connect())
      router.push({ pathname: '/wallet/[address]', params: { address: a.address } })
    } catch (e) {
      const d = describeError(e, 'connect')
      if (d.code !== 'cancelled') setErr(d)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', minHeight: 56 }}>
        <Row style={{ gap: space.sm }}>
          <HandMark size={28} />
          <T variant="label">Hands Off</T>
        </Row>
        <NetworkPill />
      </Row>

      <View style={{ gap: space.md, marginTop: space.sm }}>
        <T variant="title">Who else can touch your tokens?</T>
        <T variant="muted">
          Issuers that can freeze or take what you hold, and apps you approved to spend it. In dollars, on your phone.
        </T>
      </View>

      <View style={{ gap: space.lg }}>
        {POINTS.map(([h, b], i) => (
          <Row key={h} style={{ alignItems: 'flex-start', gap: space.md }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: color.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T variant="accent" style={{ fontSize: 14, lineHeight: 18 }}>
                {i + 1}
              </T>
            </View>
            <View style={{ flex: 1, gap: space.xxs }}>
              <T variant="strong">{h}</T>
              <T variant="muted">{b}</T>
            </View>
          </Row>
        ))}
      </View>

      <View style={{ gap: space.sm }}>
        <Button
          testID="connect"
          icon="wallet"
          title={account ? `Open ${shortAddress(account.address)}` : 'Connect wallet'}
          onPress={() => void onConnect()}
          loading={busy}
          accessibilityHint="Opens your wallet app through Mobile Wallet Adapter"
        />
        <T variant="small" style={{ textAlign: 'center' }}>
          {cluster === 'mainnet'
            ? 'Phantom, Solflare, Seed Vault and other Mobile Wallet Adapter wallets.'
            : `Connecting on ${cluster}. In Phantom, turn on Testnet mode and pick Solana Devnet first.`}
        </T>
      </View>
      {err ? <ErrorPanel title="Could not connect" error={err} onRetry={() => void onConnect()} /> : null}

      {!guide.dismissed ? (
        <Card style={{ gap: space.md, borderWidth: 1.5, borderColor: color.accent }}>
          <Row style={{ gap: space.sm }}>
            <Icon name="play" size={20} color={color.accent} />
            <T variant="strong" style={{ flex: 1 }}>
              Try the signing flow
            </T>
            <T variant="small">60 s · devnet</T>
          </Row>
          <T variant="small">
            New here, or judging? Create a real test approval on devnet and revoke it, step by step. No real money.
          </T>
          <Button title="Start the walkthrough" testID="guide-start" onPress={() => router.push('/try')} />
          <Pressable
            accessibilityRole="button"
            onPress={() => void setGuide({ dismissed: true })}
            style={{ minHeight: MIN_TAP, justifyContent: 'center', alignItems: 'center' }}
          >
            <T variant="label" style={{ color: color.muted, fontSize: 15 }}>
              Not now (it stays in Settings)
            </T>
          </Pressable>
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <Row style={{ gap: space.sm }}>
          <Icon name="eye" size={20} color={color.muted} />
          <T variant="strong">Check any address, read-only</T>
        </Row>
        <T variant="small">No wallet needed. Paste a Solana address to see its exposure.</T>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 56,
            borderWidth: focused ? 2 : 1.5,
            borderColor: focused ? color.accent : color.control,
            borderRadius: radius.md,
            paddingLeft: space.md,
            backgroundColor: color.bg,
          }}
        >
          <TextInput
            value={addr}
            onChangeText={(t) => setAddr(t.replace(/\s/g, '').slice(0, 44))}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Solana address"
            placeholderTextColor={color.faint}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            returnKeyType="go"
            onSubmitEditing={() =>
              valid && router.push({ pathname: '/wallet/[address]', params: { address: addr.trim(), ro: '1' } })
            }
            accessibilityLabel="Solana address"
            maxFontSizeMultiplier={1.3}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 52,
              color: color.text,
              fontSize: 16 * Math.min(emulatedFontScale, 1.3),
              paddingVertical: space.sm,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paste address"
            onPress={() => void Clipboard.getString().then((s) => setAddr((s || '').replace(/\s/g, '').slice(0, 44)))}
            android_ripple={{ color: 'rgba(243,235,221,0.12)' }}
            style={{
              minHeight: 52,
              minWidth: MIN_TAP,
              paddingHorizontal: space.md,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 6,
            }}
          >
            <Icon name="paste" size={18} color={color.accent} />
            <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
              Paste
            </T>
          </Pressable>
        </View>
        {addr.length > 0 && !valid ? (
          <T variant="small" style={{ color: color.accent }}>
            That is not a valid Solana address.
          </T>
        ) : null}
        <Button
          kind="secondary"
          title="Check address"
          disabled={!valid}
          onPress={() => router.push({ pathname: '/wallet/[address]', params: { address: addr.trim(), ro: '1' } })}
        />
        {cluster === 'mainnet' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/wallet/[address]', params: { address: EXAMPLE_WALLET, ro: '1' } })}
            style={{ minHeight: MIN_TAP, justifyContent: 'center', alignItems: 'center' }}
          >
            <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
              Try a public example wallet
            </T>
          </Pressable>
        ) : null}
      </Card>

      <Row style={{ gap: space.sm, justifyContent: 'center', paddingHorizontal: space.lg }}>
        <Icon name="shield" size={16} color={color.faint} />
        <T variant="small" style={{ textAlign: 'center', flexShrink: 1 }}>
          Hands Off never holds your keys and will never ask for your seed phrase.
        </T>
      </Row>
    </Screen>
  )
}
