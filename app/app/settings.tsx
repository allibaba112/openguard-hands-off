import Clipboard from '@react-native-clipboard/clipboard'
import Constants from 'expo-constants'
import { useState } from 'react'
import { Linking, Pressable, TextInput } from 'react-native'
import { AppBar } from '@/components/app-bar'
import { Screen } from '@/components/screen'
import { Icon } from '@/components/ui/icon'
import { emulatedFontScale } from '@/components/ui/scale'
import { Button, Card, Divider, Notice, Row, Segmented, T } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { useWallet } from '@/components/wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { color, MIN_TAP, radius, space } from '@/constants/theme'
import { clock, shortAddress } from '@/core/format'
import { safeHttpsUrl, type Cluster } from '@/core/scan'
import { useDebugInfo } from '@/features/debug/use-debug-info'
import { LOCALNET_ENABLED, setSettings, useSettings } from '@/features/settings/settings-store'
import { router } from 'expo-router'
import { alertFor } from '@/core/alerts'
import { setBackgroundChecks } from '@/features/alerts/background'
import { runWatchCheck } from '@/features/alerts/check'
import { notify, requestNotifyPermission } from '@/features/alerts/notify'
import { setWatch, useWatch } from '@/features/alerts/watch-store'

function Link({ label, url }: { label: string; url: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(url)}
      style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
    >
      <Row style={{ gap: 6 }}>
        <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
          {label}
        </T>
        <Icon name="external" size={16} color={color.accent} />
      </Row>
    </Pressable>
  )
}

export default function Settings() {
  const s = useSettings()
  const { account, disconnect, info } = useWallet()
  const debug = useDebugInfo()
  const toast = useToast()
  const [rpc, setRpc] = useState(s.customRpc ?? '')
  const [focused, setFocused] = useState(false)
  const watch = useWatch()
  const [checking, setChecking] = useState(false)
  async function setAlerts(on: boolean) {
    if (on) {
      const ok = await requestNotifyPermission().catch(() => false)
      if (!ok) {
        toast('Allow notifications for Hands Off in Android settings')
        return
      }
    }
    const bg = await setBackgroundChecks(on).catch(() => false)
    await setWatch({ enabled: on })
    if (on && !bg) toast('Background checks are limited on this phone; use Check now')
  }
  const rpcOk = rpc.trim() === '' || !!safeHttpsUrl(rpc)
  const options: { key: Cluster; label: string }[] = [
    { key: 'mainnet', label: 'Mainnet' },
    { key: 'devnet', label: 'Devnet' },
    ...(LOCALNET_ENABLED ? [{ key: 'localnet' as Cluster, label: 'Local' }] : []),
  ]
  return (
    <Screen header={<AppBar title="Settings" />}>
      <Card style={{ gap: space.md }}>
        <T variant="strong">Network</T>
        <Segmented<Cluster> value={s.cluster} options={options} onChange={(c) => setSettings({ cluster: c })} />
        <T variant="small">
          Devnet lets you create a test approval and revoke it, with no real money. Each network needs its own wallet
          connection, so you connect again after switching.
        </T>
        {s.cluster === 'devnet' ? (
          <Notice icon="info">
            <T variant="small">
              Your wallet must be on devnet too. Phantom: Settings, Developer settings, turn on Testnet mode, pick
              Solana Devnet. Solflare: Settings, Network, Devnet.
            </T>
          </Notice>
        ) : null}
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Try the signing flow</T>
        <T variant="small">A guided devnet walkthrough: connect, get test SOL, create a test approval, revoke it.</T>
        <Button
          kind="secondary"
          icon="play"
          title="Open the walkthrough"
          testID="settings-guide"
          onPress={() => router.push('/try')}
        />
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Alerts on this phone</T>
        <T variant="small">
          Hands Off can check the wallets you watch (bell icon on a wallet, up to 3) about once an hour and notify you
          when someone new can spend your tokens or an issuer gains a power. It runs on this phone; no server, no
          account.
        </T>
        <Segmented<'on' | 'off'>
          value={watch.enabled ? 'on' : 'off'}
          options={[
            { key: 'off', label: 'Off' },
            { key: 'on', label: 'On' },
          ]}
          onChange={(k) => void setAlerts(k === 'on')}
        />
        <T variant="small">
          Watching{' '}
          {watch.wallets.length
            ? watch.wallets.map((w) => `${shortAddress(w.address)} (${w.cluster})`).join(', ')
            : 'no wallets yet'}
          {watch.lastRun ? ` · last check ${clock(watch.lastRun)}` : ''}
        </T>
        <Button
          kind="secondary"
          icon="refresh"
          title="Check now"
          loading={checking}
          disabled={!watch.enabled || watch.wallets.length === 0}
          onPress={async () => {
            setChecking(true)
            try {
              const r = await runWatchCheck(notify)
              toast(r.alerts ? `${r.alerts} alert(s) sent` : `No new approvals or powers (${r.checked} checked)`)
            } finally {
              setChecking(false)
            }
          }}
        />
        <Button
          kind="quiet"
          title="Send a test alert"
          disabled={!watch.enabled}
          onPress={() => {
            const a = alertFor(
              { newApprovals: 1, goneApprovals: 0, newKeys: 0 },
              account?.address ?? '11111111111111111111111111111111',
              s.cluster,
            )
            if (a)
              void notify({ ...a, title: `Test: ${a.title}` }, { address: account?.address ?? '', cluster: s.cluster })
          }}
        />
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Wallet</T>
        {account ? (
          <>
            <T variant="muted">
              Connected {shortAddress(account.address, 4)}
              {info.name ? ` · ${info.name}` : info.host ? ` · ${info.host}` : ''}
            </T>
            <T variant="small">Authorized for {info.chain ?? 'unknown network'}.</T>
            <Button kind="secondary" title="Disconnect" onPress={() => void disconnect()} />
          </>
        ) : (
          <T variant="muted">Not connected on {s.cluster}.</T>
        )}
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Your own RPC (optional)</T>
        <T variant="small">
          Public Solana RPCs can rate-limit. Paste an https RPC URL to use first. It stays on this phone.
        </T>
        <TextInput
          value={rpc}
          onChangeText={setRpc}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="https://…"
          placeholderTextColor={color.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Custom RPC URL"
          maxFontSizeMultiplier={1.3}
          style={{
            minHeight: 56,
            borderWidth: focused ? 2 : 1.5,
            borderColor: focused ? color.accent : color.control,
            borderRadius: radius.md,
            color: color.text,
            paddingHorizontal: space.md,
            fontSize: 16 * Math.min(emulatedFontScale, 1.3),
            backgroundColor: color.bg,
          }}
        />
        {!rpcOk ? (
          <T variant="small" style={{ color: color.accent }}>
            Use an https:// URL.
          </T>
        ) : null}
        <Button
          kind="secondary"
          title="Save RPC"
          disabled={!rpcOk}
          onPress={() => {
            setSettings({ customRpc: rpc.trim() || null })
            toast(rpc.trim() ? 'RPC saved' : 'Using public RPCs')
          }}
        />
      </Card>

      <Card style={{ gap: space.sm }}>
        <T variant="strong">Privacy and safety</T>
        <T variant="small">
          Hands Off has no account and no server-side database. It reads public chain data and CoinGecko prices. It
          never holds keys and never asks for a seed phrase. Every transaction is checked and simulated on your phone
          before your wallet sees it.
        </T>
        <T variant="small">
          Prices and token data: CoinGecko API
          {AppConfig.apiBase ? ' via OpenGuard proxy' : ' (keyless public on-chain endpoint)'}. Not financial or legal
          advice.
        </T>
        <Link label="Data by CoinGecko API" url="https://www.coingecko.com/en/api" />
        <Divider />
        <T variant="strong">Support</T>
        <T variant="small">
          Something not working? Copy debug info and send it to us. It has the app version, network, wallet app and last
          step. Never keys or your seed phrase.
        </T>
        <Button
          kind="secondary"
          icon="copy"
          title="Copy debug info"
          onPress={() => {
            Clipboard.setString(debug())
            toast('Debug info copied')
          }}
        />
      </Card>
      <T variant="small" style={{ textAlign: 'center' }}>
        Hands Off {Constants.expoConfig?.version ?? ''} · OpenGuard Labs
      </T>
    </Screen>
  )
}
