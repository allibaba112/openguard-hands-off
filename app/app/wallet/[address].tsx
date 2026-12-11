import Clipboard from '@react-native-clipboard/clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { ApprovalRow, Breakdown, ExposureBar, KeyRow, TokenRow } from '@/components/exposure-parts'
import { Screen } from '@/components/screen'
import { Button, Card, Notice, Row, Segmented, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, space } from '@/constants/theme'
import { isSolanaAddress } from '@/core/base58'
import { percent, shortAddress, usd } from '@/core/format'
import { MAX_REVOKES_PER_TX } from '@/core/revoke'
import { compareAndStore, type Changes } from '@/features/data/changes'
import { useExposure } from '@/features/data/use-exposure'
import { setPlan } from '@/features/flow/plan-store'
import { useSettings } from '@/features/settings/settings-store'

type Tab = 'issuers' | 'approvals' | 'keys'

export default function WalletScreen() {
  const params = useLocalSearchParams<{ address: string; ro?: string; tab?: Tab }>()
  const address = typeof params.address === 'string' && isSolanaAddress(params.address) ? params.address : undefined
  const { account } = useWallet()
  const { cluster } = useSettings()
  const own = !!account && account.address === address && params.ro !== '1'
  const q = useExposure(address)
  const [tab, setTab] = useState<Tab>(params.tab === 'approvals' || params.tab === 'keys' ? params.tab : 'issuers')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [changes, setChanges] = useState<Changes | null>(null)
  const e = q.data?.exposure

  useEffect(() => {
    if (e && address) void compareAndStore(cluster, address, e).then(setChanges)
  }, [e, address, cluster])

  const issuerRows = useMemo(() => (e ? e.holdings.filter((h) => h.controls.some((c) => c.kind !== 'approval') || h.valueUsd) : []), [e])
  const sgt = e?.holdings.find((h) => h.seekerGenesis)

  if (!address) {
    return (
      <Screen>
        <T variant="h2">That is not a valid Solana address.</T>
        <Button title="Back" onPress={() => router.back()} />
      </Screen>
    )
  }

  const toggle = (acct: string) => {
    const n = new Set(picked)
    if (n.has(acct)) n.delete(acct)
    else if (n.size < MAX_REVOKES_PER_TX) n.add(acct)
    setPicked(n)
  }
  const selected = e ? e.approvals.filter((a) => picked.has(a.holding.account)) : []
  const footer =
    tab === 'approvals' && own && e && e.approvals.length > 0 ? (
      <Button
        testID="revoke-selected"
        title={selected.length ? `Review ${selected.length} revoke${selected.length === 1 ? '' : 's'}` : 'Select approvals to revoke'}
        disabled={selected.length === 0}
        onPress={() => {
          setPlan({ kind: 'revoke', owner: address, cluster, items: selected })
          router.push('/review')
        }}
      />
    ) : undefined

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} footer={footer}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ minHeight: MIN_TAP, minWidth: MIN_TAP, justifyContent: 'center' }}>
          <T variant="h2">‹</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Copy address" onPress={() => Clipboard.setString(address)} style={{ alignItems: 'center', minHeight: MIN_TAP, justifyContent: 'center' }}>
          <T variant="eyebrow">{own ? 'Your wallet' : 'Read-only'} · {cluster}</T>
          <T variant="small">{shortAddress(address, 6)}</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={{ minHeight: MIN_TAP, minWidth: MIN_TAP, alignItems: 'flex-end', justifyContent: 'center' }}>
          <T variant="h2">⚙</T>
        </Pressable>
      </Row>

      {q.isLoading ? (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
          <ActivityIndicator color={color.accent} />
          <T variant="muted">Reading Solana and CoinGecko…</T>
        </Card>
      ) : q.isError || !e ? (
        <Card style={{ gap: space.md }}>
          <T variant="h2">Could not load this wallet</T>
          <T variant="muted">{q.error instanceof Error ? q.error.message : 'Network error'}</T>
          <T variant="small">Public Solana RPCs rate-limit busy phones. Wait a moment, or add your own RPC in Settings.</T>
          <Button title="Try again" onPress={() => void q.refetch()} />
        </Card>
      ) : (
        <>
          <Card style={{ gap: space.md }}>
            <T variant="eyebrow">Can be touched by others</T>
            <T variant="display" testID="headline">{usd(e.touchableUsd, { compact: e.touchableUsd >= 1e6 })}</T>
            <T variant="muted">
              of {usd(e.totalUsd, { compact: e.totalUsd >= 1e6 })} in this wallet · {percent(e.touchableUsd, e.totalUsd)}
            </T>
            <ExposureBar e={e} />
            <Breakdown e={e} />
          </Card>

          {changes ? (
            <Notice icon={<T variant="accent">●</T>}>
              <T variant="strong">Changed since your last check</T>
              <T variant="small">
                {[changes.newApprovals && `${changes.newApprovals} new approval(s)`, changes.goneApprovals && `${changes.goneApprovals} approval(s) gone`, changes.newKeys && `${changes.newKeys} new issuer power(s)`].filter(Boolean).join(' · ')}
              </T>
            </Notice>
          ) : null}
          {sgt ? (
            <Notice icon={<T variant="accent">◆</T>}>
              <T variant="strong">Seeker Genesis Token found</T>
              <T variant="small">Your Seeker&apos;s device token. Its issuer keeps freeze and move powers by design because it is tied to your device. It has no market price, so it adds nothing to the totals.</T>
            </Notice>
          ) : null}
          {e.unpricedCount ? (
            <T variant="small">{e.unpricedCount} token{e.unpricedCount === 1 ? ' has' : 's have'} no CoinGecko price and {e.unpricedCount === 1 ? 'is' : 'are'} not in the dollar totals.</T>
          ) : null}

          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'issuers', label: `Issuers ${issuerRows.length}` },
              { key: 'approvals', label: `Approvals ${e.approvals.length}` },
              { key: 'keys', label: `Keys ${e.keys.length}` },
            ]}
          />

          {tab === 'issuers' ? (
            <View>
              <T variant="small">What token issuers can do to what you hold. You cannot revoke these; you can only choose what to hold.</T>
              {issuerRows.length ? issuerRows.map((v) => <TokenRow key={v.holding.account} v={v} />) : <T variant="muted" style={{ paddingTop: space.md }}>No tokens in this wallet.</T>}
            </View>
          ) : null}

          {tab === 'approvals' ? (
            <View style={{ gap: space.sm }}>
              <T variant="small">Spending approvals this wallet gave to other addresses. They can move up to the approved amount without asking again.</T>
              {e.approvals.length === 0 ? (
                <Card style={{ gap: space.sm, marginTop: space.sm }}>
                  <T variant="strong">No spending approvals. Nice.</T>
                  <T variant="small">Nobody else can spend from this wallet&apos;s token accounts with an approval.</T>
                </Card>
              ) : (
                <View>
                  {own && e.approvals.length > 1 ? (
                    <Pressable accessibilityRole="button" onPress={() => setPicked(new Set(e.approvals.slice(0, MAX_REVOKES_PER_TX).map((a) => a.holding.account)))} style={{ minHeight: MIN_TAP, justifyContent: 'center' }}>
                      <T variant="small" style={{ textDecorationLine: 'underline' }}>Select {Math.min(MAX_REVOKES_PER_TX, e.approvals.length)} {e.approvals.length > MAX_REVOKES_PER_TX ? `(max per transaction)` : 'all'}</T>
                    </Pressable>
                  ) : null}
                  {e.approvals.map((v) => (
                    <ApprovalRow key={v.holding.account} v={v} info={q.data?.scan.delegates.get(v.approval!.delegate)} selectable={own} checked={picked.has(v.holding.account)} onToggle={() => toggle(v.holding.account)} />
                  ))}
                  {!own ? <T variant="small" style={{ paddingTop: space.md }}>Connect this wallet to revoke these approvals.</T> : null}
                </View>
              )}
              {own && cluster !== 'mainnet' ? (
                <Card style={{ gap: space.sm, marginTop: space.md }}>
                  <T variant="strong">Try the full flow on {cluster}</T>
                  <T variant="small">Create a real test approval: wrap 0.002 {cluster} SOL and approve a throwaway address for 0.001. Then revoke it here.</T>
                  <Button kind="secondary" testID="demo-approval" title="Create a test approval" onPress={() => { setPlan({ kind: 'demo', owner: address, cluster }); router.push('/review') }} />
                  {cluster === 'devnet' ? (
                    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://faucet.solana.com')} style={{ minHeight: MIN_TAP, justifyContent: 'center' }}>
                      <T variant="small" style={{ textDecorationLine: 'underline' }}>Need devnet SOL? faucet.solana.com</T>
                    </Pressable>
                  ) : null}
                </Card>
              ) : null}
            </View>
          ) : null}

          {tab === 'keys' ? (
            <View>
              <T variant="small">Every key that can freeze, take, pause or spend your tokens, ranked by dollars. One key often covers several tokens.</T>
              {e.keys.length ? e.keys.map((k, i) => <KeyRow key={k.key} k={k} rank={i} />) : <T variant="muted" style={{ paddingTop: space.md }}>No other key controls these tokens.</T>}
            </View>
          ) : null}

          <Attribution source={q.data?.marketSource} cluster={cluster} />
        </>
      )}
    </Screen>
  )
}
