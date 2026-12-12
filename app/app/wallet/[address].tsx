import Clipboard from '@react-native-clipboard/clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { AppBar } from '@/components/app-bar'
import { Attribution } from '@/components/attribution'
import { ErrorPanel } from '@/components/error-panel'
import { ApprovalRow, Breakdown, KeyRow, SplitHeadline, TokenRow } from '@/components/exposure-parts'
import { Screen } from '@/components/screen'
import { Icon } from '@/components/ui/icon'
import { Button, Card, IconButton, Notice, Row, Skeleton, T, Tabs } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, space } from '@/constants/theme'
import { isSolanaAddress } from '@/core/base58'
import { describeError } from '@/core/errors'
import { shortAddress } from '@/core/format'
import { MAX_REVOKES_PER_TX } from '@/core/revoke'
import { approvalVerdict, splitExposure } from '@/core/verdict'
import { MAX_WATCHED } from '@/core/alerts'
import { setBackgroundChecks } from '@/features/alerts/background'
import { requestNotifyPermission } from '@/features/alerts/notify'
import { isWatched, setWatch, toggleWatched, useWatch } from '@/features/alerts/watch-store'
import { setShare } from '@/features/share/share-store'
import { compareAndStore, type Changes } from '@/features/data/changes'
import { useExposure } from '@/features/data/use-exposure'
import { setPlan } from '@/features/flow/plan-store'
import { setSettings, useSettings } from '@/features/settings/settings-store'

type Tab = 'issuers' | 'approvals' | 'keys'

export default function WalletScreen() {
  const params = useLocalSearchParams<{ address: string; ro?: string; tab?: Tab; net?: string }>()
  const address = typeof params.address === 'string' && isSolanaAddress(params.address) ? params.address : undefined
  const { account } = useWallet()
  const { cluster } = useSettings()
  const own = !!account && account.address === address && params.ro !== '1'
  const q = useExposure(address)
  const [tab, setTab] = useState<Tab>(params.tab === 'approvals' || params.tab === 'keys' ? params.tab : 'issuers')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [changes, setChanges] = useState<Changes | null>(null)
  const e = q.data?.exposure
  const toast = useToast()
  const watch = useWatch()
  const [showPowers, setShowPowers] = useState(false)
  const split = useMemo(() => (e ? splitExposure(e, { delegates: q.data?.scan.delegates }) : null), [e, q.data])
  const watching = !!address && isWatched(watch, address, cluster)
  async function onWatch() {
    if (!address || cluster === 'localnet') return
    const next = toggleWatched(watch, { address, cluster })
    if (!next) {
      toast(`You can watch up to ${MAX_WATCHED} wallets`)
      return
    }
    const adding = next.length > watch.wallets.length
    if (adding) {
      const ok = await requestNotifyPermission().catch(() => false)
      if (!ok) {
        toast('Allow notifications in Android settings to get alerts')
        return
      }
      await setBackgroundChecks(true).catch(() => false)
    }
    await setWatch({ wallets: next, enabled: adding ? true : watch.enabled && next.length > 0 })
    if (!adding && next.length === 0) await setBackgroundChecks(false).catch(() => false)
    toast(adding ? 'Watching: you will get an alert if someone new can touch these tokens' : 'Stopped watching')
  }

  // Opened from an alert for a wallet on another network: switch to it.
  useEffect(() => {
    if ((params.net === 'mainnet' || params.net === 'devnet') && params.net !== cluster)
      setSettings({ cluster: params.net })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.net])
  useEffect(() => {
    if (e && address) void compareAndStore(cluster, address, e).then(setChanges)
  }, [e, address, cluster])

  const issuerCount = split ? split.look.length + split.byDesign.length : 0
  const sgt = e?.holdings.find((h) => h.seekerGenesis)

  if (!address) {
    return (
      <Screen header={<AppBar title="Wallet" />}>
        <T variant="h2">That is not a valid Solana address.</T>
        <Button title="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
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
        title={
          selected.length
            ? `Review ${selected.length} revoke${selected.length === 1 ? '' : 's'}`
            : 'Select approvals to revoke'
        }
        disabled={selected.length === 0}
        onPress={() => {
          setPlan({ kind: 'revoke', owner: address, cluster, items: selected })
          router.push('/review')
        }}
      />
    ) : undefined

  return (
    <Screen
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
      footer={footer}
      header={
        <AppBar
          title={own ? 'Your wallet' : 'Read-only'}
          subtitle={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Copy address ${shortAddress(address, 6)}`}
              onPress={() => {
                Clipboard.setString(address)
                toast('Address copied')
              }}
              hitSlop={8}
            >
              <Row style={{ gap: 6 }}>
                <T variant="small" numberOfLines={1}>
                  {shortAddress(address, 4)} · {cluster}
                </T>
                <Icon name="copy" size={14} color={color.faint} />
              </Row>
            </Pressable>
          }
          actions={
            <Row style={{ gap: 0 }}>
              {e && split ? (
                <IconButton
                  name="share"
                  label="Share an exposure card"
                  testID="share"
                  onPress={() => {
                    setShare({ exposure: e, split, cluster, pricedAt: q.data?.pricedAt ?? null })
                    router.push('/share')
                  }}
                />
              ) : null}
              {cluster !== 'localnet' ? (
                <IconButton
                  name={watching ? 'bell-on' : 'bell'}
                  tint={watching ? color.accent : color.text}
                  label={watching ? 'Stop alerts for this wallet' : 'Alert me when this wallet changes'}
                  testID="watch"
                  onPress={() => void onWatch()}
                />
              ) : null}
              <IconButton name="settings" label="Settings" onPress={() => router.push('/settings')} />
            </Row>
          }
        />
      }
    >
      {q.isLoading ? (
        <View style={{ gap: space.lg }} accessibilityLabel="Loading wallet" accessibilityLiveRegion="polite">
          <Card style={{ gap: space.md }}>
            <Skeleton width={150} height={12} />
            <Skeleton width={220} height={40} />
            <Skeleton width={180} height={14} />
            <Skeleton height={12} r={6} />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={16} />
            ))}
          </Card>
          <Skeleton height={48} r={24} />
          {[0, 1, 2].map((i) => (
            <Row key={i} style={{ gap: space.md }}>
              <Skeleton width={40} height={40} r={20} />
              <View style={{ flex: 1, gap: space.xs }}>
                <Skeleton width={'50%'} height={14} />
                <Skeleton width={'70%'} height={12} />
              </View>
            </Row>
          ))}
          <T variant="small" style={{ textAlign: 'center' }}>
            Reading Solana and CoinGecko…
          </T>
        </View>
      ) : q.isError || !e ? (
        <ErrorPanel
          title="Could not load this wallet"
          error={{
            ...describeError(q.error ?? new Error('Network error'), 'load'),
            hint: 'Public Solana RPCs rate-limit busy phones. Wait a moment, or add your own RPC in Settings.',
          }}
          onRetry={() => void q.refetch()}
        />
      ) : (
        <>
          <Card style={{ gap: space.md }}>
            {split ? <SplitHeadline e={e} s={split} cluster={cluster} onApprovals={() => setTab('approvals')} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showPowers }}
              onPress={() => setShowPowers(!showPowers)}
              style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
                  {showPowers ? 'Hide' : 'Show'} by power (take, freeze, pause, spend)
                </T>
                <Icon name={showPowers ? 'chevron-up' : 'chevron-down'} size={18} color={color.accent} />
              </Row>
            </Pressable>
            {showPowers ? <Breakdown e={e} /> : null}
          </Card>
          {q.data?.marketProblem ? (
            <Notice icon="alert">
              <T variant="strong">{q.data.marketSource === 'cache' ? 'Showing saved prices' : 'No prices right now'}</T>
              <T variant="small">
                {q.data.marketProblem}{' '}
                {q.data.marketSource === 'cache'
                  ? 'These are the last prices this phone fetched. Pull down to try again.'
                  : 'Issuer powers and approvals are still read live from Solana. Pull down to try again.'}
              </T>
            </Notice>
          ) : null}

          {changes ? (
            <Notice icon="refresh" tone="accent">
              <T variant="strong">Changed since your last check</T>
              <T variant="small">
                {[
                  changes.newApprovals && `${changes.newApprovals} new approval(s)`,
                  changes.goneApprovals && `${changes.goneApprovals} approval(s) gone`,
                  changes.newKeys && `${changes.newKeys} new issuer power(s)`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
            </Notice>
          ) : null}
          {sgt ? (
            <Notice icon="shield">
              <T variant="strong">Seeker Genesis Token found</T>
              <T variant="small">
                Your Seeker&apos;s device token. Its issuer keeps freeze and move powers by design because it is tied to
                your device. It has no market price, so it adds nothing to the totals.
              </T>
            </Notice>
          ) : null}
          {e.unpricedCount ? (
            <T variant="small">
              {e.unpricedCount} token{e.unpricedCount === 1 ? ' has' : 's have'} no CoinGecko price and{' '}
              {e.unpricedCount === 1 ? 'is' : 'are'} not in the dollar totals.
            </T>
          ) : null}

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'issuers', label: 'Issuers', count: issuerCount },
              { key: 'approvals', label: 'Approvals', count: e.approvals.length },
              { key: 'keys', label: 'Keys', count: e.keys.length },
            ]}
          />

          {tab === 'issuers' ? (
            <View style={{ gap: space.md }}>
              <T variant="small">
                What token issuers can do to what you hold. You cannot revoke these; you can only choose what to hold.
              </T>
              {split && split.look.length ? (
                <View>
                  <T variant="eyebrow" style={{ color: color.accent }}>
                    Needs a look · {split.look.length}
                  </T>
                  {split.look.map(({ v, verdict }) => (
                    <TokenRow
                      key={v.holding.account}
                      v={v}
                      verdict={verdict}
                      facts={q.data?.scan.mints.get(v.holding.mint)}
                    />
                  ))}
                </View>
              ) : null}
              {split && split.byDesign.length ? (
                <View>
                  <T variant="eyebrow">By design · {split.byDesign.length}</T>
                  {split.byDesign.map(({ v, verdict }) => (
                    <TokenRow
                      key={v.holding.account}
                      v={v}
                      verdict={verdict}
                      facts={q.data?.scan.mints.get(v.holding.mint)}
                    />
                  ))}
                </View>
              ) : null}
              {split && split.clear.filter((v) => v.valueUsd).length ? (
                <View>
                  <T variant="eyebrow">No issuer controls · {split.clear.filter((v) => v.valueUsd).length}</T>
                  {split.clear
                    .filter((v) => v.valueUsd)
                    .map((v) => (
                      <TokenRow key={v.holding.account} v={v} facts={q.data?.scan.mints.get(v.holding.mint)} />
                    ))}
                </View>
              ) : null}
              {!issuerCount && !split?.clear.length ? (
                <T variant="muted" style={{ paddingTop: space.md }}>
                  No tokens in this wallet.
                </T>
              ) : null}
            </View>
          ) : null}

          {tab === 'approvals' ? (
            <View style={{ gap: space.sm }}>
              <T variant="small">
                Spending approvals this wallet gave to other addresses. They can move up to the approved amount without
                asking again.
              </T>
              {e.approvals.length === 0 ? (
                <Card style={{ gap: space.sm, marginTop: space.sm }}>
                  <T variant="strong">No spending approvals. Nice.</T>
                  <T variant="small">Nobody else can spend from this wallet&apos;s token accounts with an approval.</T>
                </Card>
              ) : (
                <View>
                  {own && e.approvals.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setPicked(new Set(e.approvals.slice(0, MAX_REVOKES_PER_TX).map((a) => a.holding.account)))
                      }
                      style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
                    >
                      <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
                        {e.approvals.length > MAX_REVOKES_PER_TX
                          ? `Select first ${MAX_REVOKES_PER_TX} (max per transaction)`
                          : `Select all ${e.approvals.length}`}
                      </T>
                    </Pressable>
                  ) : null}
                  {e.approvals.map((v) => (
                    <ApprovalRow
                      key={v.holding.account}
                      v={v}
                      info={q.data?.scan.delegates.get(v.approval!.delegate)}
                      selectable={own}
                      checked={picked.has(v.holding.account)}
                      onToggle={() => toggle(v.holding.account)}
                      verdict={approvalVerdict(v, q.data?.scan.delegates.get(v.approval!.delegate))}
                    />
                  ))}
                  {!own ? (
                    <T variant="small" style={{ paddingTop: space.md }}>
                      Connect this wallet to revoke these approvals.
                    </T>
                  ) : null}
                </View>
              )}
              {own && cluster !== 'mainnet' ? (
                <Card style={{ gap: space.sm, marginTop: space.md }}>
                  <T variant="strong">Try the full flow on {cluster}</T>
                  <T variant="small">
                    Create a real test approval: wrap 0.002 {cluster} SOL and approve a throwaway address for 0.001.
                    Then revoke it here.
                  </T>
                  <Button
                    kind="secondary"
                    icon="wallet"
                    testID="demo-approval"
                    title="Create a test approval"
                    onPress={() => {
                      setPlan({ kind: 'demo', owner: address, cluster })
                      router.push('/review')
                    }}
                  />
                  {cluster === 'devnet' ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => void Linking.openURL('https://faucet.solana.com')}
                      style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
                    >
                      <Row style={{ gap: 6 }}>
                        <T variant="label" style={{ color: color.accent, fontSize: 15 }}>
                          Need devnet SOL? faucet.solana.com
                        </T>
                        <Icon name="external" size={16} color={color.accent} />
                      </Row>
                    </Pressable>
                  ) : null}
                </Card>
              ) : null}
            </View>
          ) : null}

          {tab === 'keys' ? (
            <View>
              <T variant="small">
                Every key that can freeze, take, pause or spend your tokens, ranked by dollars. One key often covers
                several tokens.
              </T>
              {e.keys.length ? (
                e.keys.map((k, i) => <KeyRow key={k.key} k={k} rank={i} />)
              ) : (
                <T variant="muted" style={{ paddingTop: space.md }}>
                  No other key controls these tokens.
                </T>
              )}
            </View>
          ) : null}

          <Attribution source={q.data?.marketSource} cluster={cluster} pricedAt={q.data?.pricedAt} />
        </>
      )}
    </Screen>
  )
}
