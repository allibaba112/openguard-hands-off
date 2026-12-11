import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, TextInput, View } from 'react-native'
import { Screen } from '@/components/screen'
import { Button, Card, Row, Segmented, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { color, MIN_TAP, radius, space } from '@/constants/theme'
import { shortAddress } from '@/core/format'
import { safeHttpsUrl, type Cluster } from '@/core/scan'
import { LOCALNET_ENABLED, setSettings, useSettings } from '@/features/settings/settings-store'
import Constants from 'expo-constants'

export default function Settings() {
  const s = useSettings()
  const { account, disconnect } = useWallet()
  const [rpc, setRpc] = useState(s.customRpc ?? '')
  const rpcOk = rpc.trim() === '' || !!safeHttpsUrl(rpc)
  const options: { key: Cluster; label: string }[] = [
    { key: 'mainnet', label: 'Mainnet' },
    { key: 'devnet', label: 'Devnet' },
    ...(LOCALNET_ENABLED ? [{ key: 'localnet' as Cluster, label: 'Local' }] : []),
  ]
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ minHeight: MIN_TAP, minWidth: MIN_TAP, justifyContent: 'center' }}>
          <T variant="h2">‹</T>
        </Pressable>
        <T variant="eyebrow">Settings</T>
        <View style={{ width: MIN_TAP }} />
      </Row>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Network</T>
        <Segmented<Cluster> value={s.cluster} options={options} onChange={(c) => setSettings({ cluster: c })} />
        <T variant="small">Devnet lets you create a test approval and revoke it, with no real money.</T>
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Wallet</T>
        <T variant="muted">{account ? `Connected: ${shortAddress(account.address, 6)}` : 'Not connected'}</T>
        {account ? <Button kind="secondary" title="Disconnect" onPress={() => void disconnect()} /> : null}
      </Card>

      <Card style={{ gap: space.md }}>
        <T variant="strong">Your own RPC (optional)</T>
        <T variant="small">Public Solana RPCs can rate-limit. Paste an https RPC URL to use first. It stays on this phone.</T>
        <TextInput
          value={rpc}
          onChangeText={setRpc}
          placeholder="https://…"
          placeholderTextColor={color.faint}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Custom RPC URL"
          style={{ minHeight: MIN_TAP, borderWidth: 1.5, borderColor: color.control, borderRadius: radius.md, color: color.text, paddingHorizontal: space.md, fontSize: 16 }}
        />
        {!rpcOk ? <T variant="small" style={{ color: color.accent }}>Use an https:// URL.</T> : null}
        <Button kind="secondary" title="Save RPC" disabled={!rpcOk} onPress={() => setSettings({ customRpc: rpc.trim() || null })} />
      </Card>

      <Card style={{ gap: space.sm }}>
        <T variant="strong">Privacy and safety</T>
        <T variant="small">Hands Off has no account and no server-side database. It reads public chain data and CoinGecko prices. It never holds keys and never asks for a seed phrase. Every transaction is checked and simulated on your phone before your wallet sees it.</T>
        <T variant="small">Prices and token data: CoinGecko API{AppConfig.apiBase ? ' via OpenGuard proxy' : ' (keyless public on-chain endpoint)'}.</T>
        <T variant="small">Not financial or legal advice.</T>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')} style={{ minHeight: MIN_TAP, justifyContent: 'center' }}>
          <T variant="small" style={{ textDecorationLine: 'underline' }}>Data by CoinGecko API</T>
        </Pressable>
      </Card>
      <T variant="small" style={{ textAlign: 'center' }}>Hands Off {Constants.expoConfig?.version ?? ''} · OpenGuard Labs</T>
    </Screen>
  )
}
