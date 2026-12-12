// "Try the signing flow": a 60-second guided path through connect, test SOL, create a devnet approval and
// revoke it. Built for judges and first-time users; reachable from the first screen and from Settings.
import Clipboard from '@react-native-clipboard/clipboard'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { AppBar } from '@/components/app-bar'
import { ErrorPanel } from '@/components/error-panel'
import { Screen } from '@/components/screen'
import { Icon } from '@/components/ui/icon'
import { Button, Card, Notice, Row, T } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { useWallet } from '@/components/wallet-provider'
import { color, space } from '@/constants/theme'
import { describeError, type AppErrorInfo } from '@/core/errors'
import { shortAddress } from '@/core/format'
import { INDEXED_RPCS, rpcCall } from '@/core/scan'
import { netFor } from '@/features/data/use-exposure'
import { setPlan } from '@/features/flow/plan-store'
import { setGuide, useGuide } from '@/features/guide/guide-store'
import { setSettings, useSettings } from '@/features/settings/settings-store'

/** Enough devnet SOL for the test: 0.002 to wrap + about 0.00204 account rent + fees. */
export const NEED_LAMPORTS = 5_000_000

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children?: React.ReactNode }) {
  return (
    <Card style={{ gap: space.sm, borderWidth: done ? 0 : 1, borderColor: color.hairline }}>
      <Row style={{ gap: space.md }}>
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: done ? color.accent : color.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {done ? (
            <Icon name="check" size={18} color={color.accentInk} />
          ) : (
            <T variant="accent" style={{ fontSize: 14, lineHeight: 18 }}>
              {n}
            </T>
          )}
        </View>
        <T variant="strong" style={{ flex: 1 }}>
          {title}
        </T>
        {done ? <T variant="small">Done</T> : null}
      </Row>
      {children ? <View style={{ gap: space.sm, paddingLeft: 44 }}>{children}</View> : null}
    </Card>
  )
}

export default function TryFlow() {
  const { cluster, customRpc } = useSettings()
  const { account, connect, chain } = useWallet()
  const guide = useGuide()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<AppErrorInfo | null>(null)
  const onDevnet = cluster === 'devnet'
  const connected = onDevnet && !!account && chain === 'solana:devnet'
  const bal = useQuery({
    queryKey: ['guide-balance', account?.address, cluster],
    enabled: connected,
    refetchInterval: 8000,
    queryFn: async () =>
      (
        await rpcCall<{ value: number }>(netFor(customRpc), INDEXED_RPCS.devnet, 'getBalance', [
          account!.address,
          { commitment: 'confirmed' },
        ])
      ).value,
  })
  const funded = connected && (bal.data ?? 0) >= NEED_LAMPORTS

  async function onConnect() {
    setBusy(true)
    setErr(null)
    try {
      await connect()
    } catch (e) {
      const d = describeError(e, 'connect')
      if (d.code !== 'cancelled') setErr(d)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen header={<AppBar title="Try the signing flow" subtitle="About 60 seconds · devnet · no real money" close />}>
      <T variant="muted">
        Create a real spending approval on Solana devnet, then take it back with Hands Off. You will see exactly what
        you sign, and your wallet signs it, not us.
      </T>

      <Step n={1} title="Switch Hands Off to Devnet" done={onDevnet}>
        {!onDevnet ? (
          <Button
            kind="secondary"
            title="Use Devnet"
            testID="guide-devnet"
            onPress={() => setSettings({ cluster: 'devnet' })}
          />
        ) : null}
      </Step>

      <Step n={2} title="Put your wallet on devnet" done={connected}>
        <T variant="small">
          Phantom: Settings, Developer settings, turn on Testnet mode, pick Solana Devnet. Solflare: Settings, Network,
          Devnet. Seed Vault follows the app.
        </T>
      </Step>

      <Step n={3} title="Connect your wallet" done={connected}>
        {connected ? (
          <T variant="small">Connected {shortAddress(account!.address)} on devnet.</T>
        ) : (
          <Button
            icon="wallet"
            title="Connect wallet"
            disabled={!onDevnet}
            loading={busy}
            onPress={() => void onConnect()}
          />
        )}
        {err ? <ErrorPanel title="Could not connect" error={err} onRetry={() => void onConnect()} /> : null}
      </Step>

      <Step n={4} title="Get free devnet SOL" done={funded}>
        <T variant="small">
          {connected
            ? `Balance ${((bal.data ?? 0) / 1e9).toFixed(4)} devnet SOL. You need about 0.005.`
            : 'You need about 0.005 devnet SOL. It has no value.'}
        </T>
        {connected && !funded ? (
          <>
            <Button
              kind="secondary"
              icon="copy"
              title="Copy my address"
              onPress={() => {
                Clipboard.setString(account!.address)
                toast('Address copied')
              }}
            />
            <Button
              kind="secondary"
              icon="external"
              title="Open faucet.solana.com"
              onPress={() => void Linking.openURL('https://faucet.solana.com')}
            />
          </>
        ) : null}
      </Step>

      <Step n={5} title="Create a test approval" done={guide.created}>
        <T variant="small">Wraps 0.002 devnet SOL and lets a throwaway address (no private key exists) spend 0.001.</T>
        {!guide.created ? (
          <Button
            icon="play"
            title="Create test approval"
            testID="guide-create"
            disabled={!funded}
            onPress={() => {
              setPlan({ kind: 'demo', owner: account!.address, cluster: 'devnet' })
              router.push('/review')
            }}
          />
        ) : null}
      </Step>

      <Step n={6} title="Revoke it" done={guide.revoked}>
        <T variant="small">Open Approvals, select it, review exactly what you sign, and sign in your wallet.</T>
        {!guide.revoked ? (
          <Button
            icon="shield"
            title="Open my approvals"
            disabled={!connected}
            onPress={() =>
              router.push({ pathname: '/wallet/[address]', params: { address: account!.address, tab: 'approvals' } })
            }
          />
        ) : null}
      </Step>

      {guide.created && guide.revoked ? (
        <Notice icon="check" tone="accent">
          <T variant="strong">That is the whole loop.</T>
          <T variant="small">Switch back to Mainnet in Settings to check a real wallet.</T>
        </Notice>
      ) : null}
      {guide.created || guide.revoked ? (
        <Button
          kind="quiet"
          title="Reset this walkthrough"
          onPress={() => void setGuide({ created: false, revoked: false })}
        />
      ) : null}
    </Screen>
  )
}
