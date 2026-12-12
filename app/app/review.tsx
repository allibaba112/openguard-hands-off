// Review before you sign. Shows exactly what will be signed, the guard results and the simulation,
// and only then hands the checked bytes to the wallet.
import * as Haptics from 'expo-haptics'
import { router, useNavigation } from 'expo-router'
import { useEffect, useState } from 'react'
import { BackHandler, Linking, Pressable, View } from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AppBar } from '@/components/app-bar'
import { ErrorPanel } from '@/components/error-panel'
import { Screen } from '@/components/screen'
import { Icon } from '@/components/ui/icon'
import { Address, Button, Card, Chip, Divider, Mono, Notice, Row, Skeleton, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, space } from '@/constants/theme'
import { describeError, type AppErrorInfo } from '@/core/errors'
import { amount, shortAddress, usd } from '@/core/format'
import { toUiString } from '@/core/holdings'
import { walletChangeNote } from '@/core/signed-check'
import { netFor } from '@/features/data/use-exposure'
import { getPlan } from '@/features/flow/plan-store'
import {
  isStale,
  prepareDemoApproval,
  prepareRevoke,
  simulateThenSend,
  STALE_MS,
  waitForConfirmation,
  type Prepared,
} from '@/features/flow/prepare'
import { setGuide } from '@/features/guide/guide-store'
import { useSettings } from '@/features/settings/settings-store'

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
const sol = (lamports: number, dp = 4) => (lamports / 1e9).toFixed(dp)
type Phase = 'ready' | 'refreshing' | 'signing' | 'confirming' | 'done' | 'unconfirmed'

export default function Review() {
  const plan = getPlan()
  const { account, signChecked } = useWallet()
  const { customRpc } = useSettings()
  const qc = useQueryClient()
  const nav = useNavigation()
  const [err, setErr] = useState<AppErrorInfo | null>(null)
  const [phase, setPhase] = useState<Phase>('ready')
  const [sig, setSig] = useState<string | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  /** "Your wallet added: priority fee ..." when the wallet changed the transaction (and we accepted it). */
  const [walletNote, setWalletNote] = useState<string | null>(null)
  const net = netFor(customRpc)
  const busy = phase === 'refreshing' || phase === 'signing' || phase === 'confirming'

  const prepQ = useQuery({
    queryKey: ['prepare', plan?.id ?? 0, customRpc],
    enabled: !!plan,
    retry: false,
    gcTime: 0,
    staleTime: STALE_MS,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<Prepared> => {
      if (!plan) throw new Error('Nothing to review')
      return plan.kind === 'revoke'
        ? prepareRevoke(
            plan.owner,
            plan.cluster,
            plan.items.map((v) => ({
              account: v.holding.account,
              program: v.holding.program,
              mint: v.holding.mint,
              delegate: v.approval!.delegate,
            })),
            net,
          )
        : prepareDemoApproval(plan.owner, plan.cluster, net)
    },
  })
  const prep = prepQ.data ?? null
  const demo = prep && plan?.kind === 'demo' ? (prep as Prepared & { ata?: string; delegate?: string }) : null
  const preparing = prepQ.isFetching
  const prepErr = prepQ.error ? describeError(prepQ.error, 'prepare') : null

  // Android back / swipe: never leave mid-signature (the wallet may still be open with our request).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => busy)
    return () => sub.remove()
  }, [busy])
  useEffect(() => nav.setOptions({ gestureEnabled: !busy }), [nav, busy])

  if (!plan) {
    return (
      <Screen header={<AppBar title="Review" close />}>
        <T variant="h2">Nothing to review.</T>
        <Button title="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </Screen>
    )
  }

  const wrongWallet = !account || account.address !== plan.owner
  const backToWallet = () =>
    router.replace({ pathname: '/wallet/[address]', params: { address: plan.owner, tab: 'approvals' } })

  async function sign() {
    if (!plan) return
    setErr(null)
    setWalletNote(null)
    let stage: AppErrorInfo['stage'] = 'prepare'
    try {
      // Fresh blockhash right before the wallet sees it: rebuild, re-check and re-simulate if older than 15 s.
      let p = prep
      if (isStale(p)) {
        setPhase('refreshing')
        p = (await prepQ.refetch({ throwOnError: true })).data ?? null
      }
      if (!p || !p.ok) {
        setPhase('ready')
        return
      }
      stage = 'sign'
      setPhase('signing')
      const ready = p
      const signature = await signChecked(ready.bytes, (signed, audit) => {
        stage = 'submit'
        setWalletNote(walletChangeNote(audit))
        // Simulate the exact signed bytes (the wallet may have changed the blockhash or added checks), then send.
        return simulateThenSend(net, plan.cluster, plan.owner, ready, signed, audit)
      })
      setSig(signature)
      stage = 'confirm'
      setPhase('confirming')
      const confirmed = await waitForConfirmation(net, plan.cluster, signature)
      await qc.invalidateQueries({ queryKey: ['exposure'] })
      if (!confirmed) {
        setPhase('unconfirmed')
        return
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      if (plan.cluster !== 'mainnet') void setGuide(plan.kind === 'demo' ? { created: true } : { revoked: true })
      setPhase('done')
    } catch (e) {
      const d = describeError(e, stage)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined)
      setErr(d.code === 'cancelled' ? { ...d, message: 'You closed the wallet before signing. Nothing was sent.' } : d)
      setPhase(sig ? 'unconfirmed' : 'ready')
    }
  }

  const explorer = sig
    ? `https://explorer.solana.com/tx/${sig}${plan.cluster === 'devnet' ? '?cluster=devnet' : plan.cluster === 'localnet' ? '?cluster=custom' : ''}`
    : null

  if (sig && (phase === 'done' || phase === 'confirming' || phase === 'unconfirmed')) {
    const done = phase === 'done'
    const title =
      plan.kind === 'revoke'
        ? done
          ? 'Approvals removed.'
          : phase === 'confirming'
            ? 'Removing approvals…'
            : 'Sent. Not confirmed yet.'
        : done
          ? 'Test approval created.'
          : phase === 'confirming'
            ? 'Creating test approval…'
            : 'Sent. Not confirmed yet.'
    return (
      <Screen
        header={<AppBar title={done ? 'Done' : 'Sent'} close onBack={busy ? () => undefined : backToWallet} />}
        footer={
          <>
            {explorer ? (
              <Button
                kind="secondary"
                icon="external"
                title="Open in Explorer"
                accessibilityHint="Opens this transaction on explorer.solana.com"
                onPress={() => void Linking.openURL(explorer)}
              />
            ) : null}
            <Button title="Back to wallet" disabled={phase === 'confirming'} onPress={backToWallet} />
          </>
        }
      >
        <View style={{ gap: space.md, marginTop: space.lg }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: color.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={done ? 'check' : phase === 'confirming' ? 'refresh' : 'info'} size={28} color={color.accent} />
          </View>
          <T variant="title" accessibilityLiveRegion="polite">
            {title}
          </T>
          <T variant="muted">
            {phase === 'unconfirmed'
              ? 'The network has not confirmed it within 45 seconds. It may still land. Check the explorer before trying again, so you do not do it twice.'
              : plan.kind === 'revoke'
                ? 'Those addresses can no longer spend from these token accounts.'
                : 'Go to Approvals to see it, then revoke it.'}
          </T>
          <Card style={{ gap: space.xs }}>
            <Address value={sig} label="Signature" chars={8} />
          </Card>
          {walletNote ? (
            <Notice icon="info">
              <T variant="small" testID="wallet-note">
                {walletNote}
              </T>
            </Notice>
          ) : null}
          {err ? <ErrorPanel title="While confirming" error={err} /> : null}
        </View>
      </Screen>
    )
  }

  const needsSol = demo?.needsSol
  const signLabel =
    phase === 'refreshing' ? 'Refreshing…' : phase === 'signing' ? 'Approve in your wallet…' : 'Sign in wallet'
  const footer = (
    <>
      {wrongWallet ? (
        <T variant="small" style={{ color: color.accent }}>
          Connect {shortAddress(plan.owner)} on {plan.cluster} to sign.
        </T>
      ) : null}
      <Button
        testID="sign"
        icon="wallet"
        title={signLabel}
        onPress={() => void sign()}
        disabled={!prep?.ok || wrongWallet || phase !== 'ready'}
        loading={(preparing && !prep) || busy}
      />
      <Button kind="quiet" title="Cancel" disabled={busy} onPress={() => router.back()} />
    </>
  )

  return (
    <Screen
      header={
        <AppBar
          title="Review and sign"
          subtitle={`${plan.cluster} · checked on this phone`}
          close
          onBack={busy ? () => undefined : undefined}
        />
      }
      footer={footer}
    >
      <View style={{ gap: space.sm }}>
        <T variant="title">
          {plan.kind === 'revoke'
            ? `Revoke ${plan.items.length} approval${plan.items.length === 1 ? '' : 's'}`
            : 'Create a test approval'}
        </T>
        <T variant="muted">
          {plan.kind === 'revoke'
            ? 'This transaction only removes spending approvals. It moves no tokens.'
            : `Wraps 0.002 ${plan.cluster} SOL into your own wSOL account and lets a throwaway address (no private key exists) spend 0.001 of it. Your wallet may warn that you are approving a spender. That is expected here.`}
        </T>
      </View>

      {plan.kind === 'revoke' ? (
        <Card style={{ gap: space.md }}>
          {plan.items.map((v, i) => (
            <View key={v.holding.account} style={{ gap: space.xs }}>
              {i ? <Divider /> : null}
              <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
                <T variant="strong" style={{ flexShrink: 1 }} numberOfLines={1}>
                  {v.symbol}
                </T>
                <T variant="accent">{usd(v.approval?.atRiskUsd ?? null)}</T>
              </Row>
              <T variant="small">
                Allowance removed:{' '}
                {v.approval!.unlimited
                  ? 'unlimited'
                  : `${amount(toUiString(v.holding.delegatedRaw, v.holding.decimals))} ${v.symbol}`}
              </T>
              <Address value={v.approval!.delegate} label="Spender" />
            </View>
          ))}
        </Card>
      ) : null}

      {needsSol ? (
        <Card style={{ gap: space.md, borderWidth: 1, borderColor: color.accent }}>
          <Row style={{ gap: space.sm }}>
            <Icon name="wallet" color={color.accent} />
            <T variant="strong" style={{ flex: 1 }}>
              You need {plan.cluster} SOL first
            </T>
          </Row>
          <T variant="body">
            This wallet has {sol(needsSol.haveLamports, 6)} SOL on {plan.cluster}. The test needs about{' '}
            {sol(needsSol.needLamports)} SOL: 0.002 to wrap, a one-time account deposit and the fee.
          </T>
          {plan.cluster === 'devnet' ? (
            <>
              <T variant="small">
                Get free devnet SOL for {shortAddress(plan.owner)} from the faucet, wait a few seconds, then check
                again. Devnet SOL has no value.
              </T>
              <Button
                kind="secondary"
                icon="external"
                title="Open faucet.solana.com"
                onPress={() => void Linking.openURL('https://faucet.solana.com')}
              />
            </>
          ) : (
            <T variant="small">
              Airdrop to {shortAddress(plan.owner)} on your local validator (solana airdrop), then check again.
            </T>
          )}
          <Button
            kind="quiet"
            icon="refresh"
            title="Check balance again"
            loading={preparing}
            onPress={() => void prepQ.refetch()}
          />
        </Card>
      ) : null}

      {prepErr ? (
        <ErrorPanel title="Could not prepare this transaction" error={prepErr} onRetry={() => void prepQ.refetch()} />
      ) : null}
      {err && walletNote ? (
        <Notice icon="info">
          <T variant="small">{walletNote}</T>
        </Notice>
      ) : null}
      {err ? (
        <ErrorPanel
          title={
            err.stage === 'submit'
              ? 'The network rejected it'
              : err.stage === 'prepare'
                ? 'Could not refresh the transaction'
                : 'Signing did not finish'
          }
          error={err}
          onRetry={() => void sign()}
        />
      ) : null}

      {!needsSol && !prepErr ? (
        <Card style={{ gap: space.md }}>
          <T variant="strong">Checks done on this phone</T>
          {preparing && !prep ? (
            <View style={{ gap: space.sm }} accessibilityLabel="Building, checking and simulating">
              {[0, 1, 2].map((i) => (
                <Row key={i} style={{ gap: space.md }}>
                  <Skeleton width={20} height={20} r={10} />
                  <Skeleton width={'75%'} height={14} />
                </Row>
              ))}
            </View>
          ) : null}
          {prep?.checks.map((c) => (
            <Row key={c.label} style={{ gap: space.md, alignItems: 'flex-start' }}>
              <View style={{ paddingTop: 2 }}>
                <Icon name={c.ok ? 'check' : 'close'} size={20} color={c.ok ? color.accent : color.text} />
              </View>
              <View style={{ flex: 1, gap: space.xxs }}>
                <T variant="body">{c.label}</T>
                {c.detail ? (
                  <T variant="small" selectable>
                    {c.detail}
                  </T>
                ) : null}
              </View>
            </Row>
          ))}
          {prep ? (
            <Row style={{ gap: space.md, alignItems: 'flex-start' }}>
              <View style={{ paddingTop: 2 }}>
                <Icon name="info" size={20} color={color.muted} />
              </View>
              <T variant="body" style={{ flex: 1 }}>
                Network fee {sol(prep.feeLamports, 6)} SOL, paid by your wallet
              </T>
            </Row>
          ) : null}
          {prep && !prep.ok ? (
            <Notice icon="alert" tone="accent">
              <T variant="strong">Refused: Hands Off will not send this to your wallet.</T>
              <T variant="small">Tap retry to rebuild it, or copy debug info from Settings.</T>
            </Notice>
          ) : null}
          {prep && !prep.ok ? (
            <Button
              kind="secondary"
              icon="refresh"
              title="Rebuild and check again"
              loading={preparing}
              onPress={() => void prepQ.refetch()}
            />
          ) : null}
        </Card>
      ) : null}

      {prep && !needsSol ? (
        <Card style={{ gap: space.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showRaw }}
            onPress={() => setShowRaw(!showRaw)}
            android_ripple={{ color: 'rgba(243,235,221,0.08)' }}
            style={{ minHeight: MIN_TAP, justifyContent: 'center' }}
          >
            <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
              <T variant="strong" style={{ flex: 1 }}>
                Exactly what you will sign
              </T>
              <Icon name={showRaw ? 'chevron-up' : 'chevron-down'} size={20} color={color.muted} />
            </Row>
          </Pressable>
          {showRaw ? (
            <View style={{ gap: space.sm }}>
              <Address value={plan.owner} label="Fee payer and only signer (you)" />
              {demo ? (
                <>
                  {[
                    ['1', 'Create your wSOL account if missing', demo.ata],
                    ['2', `Move 0.002 ${plan.cluster} SOL into it`, demo.ata],
                    ['3', 'Sync it so it shows as wSOL', demo.ata],
                    ['4', 'Let the throwaway address spend 0.001', demo.delegate],
                  ].map(([n, what, addr]) => (
                    <View key={n} style={{ gap: space.xxs }}>
                      <Divider />
                      <Row style={{ gap: space.sm, paddingTop: space.xs }}>
                        <Chip label={n!} />
                        <T variant="body" style={{ flex: 1 }}>
                          {what}
                        </T>
                      </Row>
                      {addr ? (
                        <Address value={addr} label={n === '4' ? 'Throwaway spender' : 'Your wSOL account'} />
                      ) : null}
                    </View>
                  ))}
                </>
              ) : (
                prep.parsed?.instructions.map((ix, i) => (
                  <View key={i} style={{ gap: space.xxs }}>
                    <Divider />
                    <T variant="small" style={{ paddingTop: space.xs }}>
                      Step {i + 1}: Revoke · token program {shortAddress(ix.programId)} · data 0x{hex(ix.data)}
                    </T>
                    {ix.accounts.map((a, j) => (
                      <Address key={j} value={a} label={j === 0 ? 'Token account' : 'Owner (signs)'} />
                    ))}
                  </View>
                ))
              )}
              <Divider />
              <T variant="small">Transaction bytes (base64, {prep.bytes.length} bytes)</T>
              <Mono numberOfLines={4} selectable>
                {prep.base64}
              </Mono>
            </View>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  )
}
