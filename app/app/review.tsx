// Review before you sign. Shows exactly what will be signed, the guard results and the simulation,
// and only then hands the checked bytes to the wallet.
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { Screen } from '@/components/screen'
import { Button, Card, Divider, Mono, Row, T } from '@/components/ui/primitives'
import { useWallet } from '@/components/wallet-provider'
import { color, MIN_TAP, space } from '@/constants/theme'
import { amount, shortAddress, usd } from '@/core/format'
import { toUiString } from '@/core/holdings'
import { netFor } from '@/features/data/use-exposure'
import { getPlan } from '@/features/flow/plan-store'
import { isStale, prepareDemoApproval, prepareRevoke, STALE_MS, submitSigned, waitForConfirmation, type Prepared } from '@/features/flow/prepare'
import { useSettings } from '@/features/settings/settings-store'
import { useQuery, useQueryClient } from '@tanstack/react-query'

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

export default function Review() {
  const plan = getPlan()
  const { account, signChecked } = useWallet()
  const { customRpc } = useSettings()
  const qc = useQueryClient()
  const [err, setErr] = useState<string | null>(null)
  const [phase, setPhase] = useState<'ready' | 'signing' | 'confirming' | 'done'>('ready')
  const [sig, setSig] = useState<string | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  const net = netFor(customRpc)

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
        ? prepareRevoke(plan.owner, plan.cluster, plan.items.map((v) => ({ account: v.holding.account, program: v.holding.program, mint: v.holding.mint, delegate: v.approval!.delegate })), net)
        : prepareDemoApproval(plan.owner, plan.cluster, net)
    },
  })
  const prep = prepQ.data ?? null
  const preparing = prepQ.isFetching
  const prepErr = prepQ.error instanceof Error ? prepQ.error.message : null

  if (!plan) {
    return (
      <Screen>
        <T variant="h2">Nothing to review.</T>
        <Button title="Back" onPress={() => router.back()} />
      </Screen>
    )
  }

  const wrongWallet = !account || account.address !== plan.owner

  async function sign() {
    if (!plan) return
    try {
      // Blockhashes expire; re-prepare (and re-check, re-simulate) if the review sat too long.
      setErr(null)
      let p = prep
      if (isStale(p)) p = (await prepQ.refetch()).data ?? null
      if (!p || !p.ok) return
      setPhase('signing')
      const signature = await signChecked(p.bytes, (signed) => submitSigned(net, plan.cluster, signed))
      setSig(signature)
      setPhase('confirming')
      await waitForConfirmation(net, plan.cluster, signature)
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      await qc.invalidateQueries({ queryKey: ['exposure'] })
      setPhase('done')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Signing failed')
      setPhase('ready')
    }
  }

  const explorer = sig ? `https://explorer.solana.com/tx/${sig}${plan.cluster === 'devnet' ? '?cluster=devnet' : plan.cluster === 'localnet' ? '?cluster=custom' : ''}` : null

  if (phase === 'done' || (phase === 'confirming' && sig)) {
    return (
      <Screen>
        <View style={{ gap: space.md, marginTop: space.xl }}>
          <T variant="eyebrow">{phase === 'done' ? 'Done' : 'Sent'}</T>
          <T variant="title">{plan.kind === 'revoke' ? (phase === 'done' ? 'Approvals removed.' : 'Removing approvals…') : phase === 'done' ? 'Test approval created.' : 'Creating test approval…'}</T>
          <T variant="muted">{plan.kind === 'revoke' ? 'Those addresses can no longer spend from these token accounts.' : 'Go to Approvals to see it, then revoke it.'}</T>
          <Card style={{ gap: space.xs }}>
            <T variant="small">Signature</T>
            <Mono>{sig}</Mono>
          </Card>
          {explorer ? <Button kind="secondary" title="View on Solana Explorer" onPress={() => void Linking.openURL(explorer)} /> : null}
          <Button title="Back to wallet" onPress={() => router.replace({ pathname: '/wallet/[address]', params: { address: plan.owner, tab: 'approvals' } })} />
        </View>
      </Screen>
    )
  }

  const footer = (
    <View style={{ gap: space.sm }}>
      {wrongWallet ? <T variant="small" style={{ color: color.accent }}>Connect {shortAddress(plan.owner)} to sign.</T> : null}
      <Button testID="sign" title={phase === 'signing' ? 'Confirm in your wallet…' : 'Sign in wallet'} onPress={() => void sign()} disabled={!prep?.ok || wrongWallet || phase !== 'ready'} loading={preparing || phase === 'signing'} />
      <Button kind="quiet" title="Cancel" onPress={() => router.back()} />
    </View>
  )

  return (
    <Screen footer={footer}>
      <View style={{ gap: space.sm }}>
        <T variant="eyebrow">Review before you sign · {plan.cluster}</T>
        <T variant="title">{plan.kind === 'revoke' ? `Revoke ${plan.items.length} approval${plan.items.length === 1 ? '' : 's'}` : 'Create a test approval'}</T>
        <T variant="muted">
          {plan.kind === 'revoke' ? 'This transaction only removes spending approvals. It moves no tokens.' : `Wraps 0.002 ${plan.cluster} SOL into your own wSOL account and approves a throwaway address (no private key exists) to spend 0.001.`}
        </T>
      </View>

      {plan.kind === 'revoke' ? (
        <Card style={{ gap: space.md }}>
          {plan.items.map((v) => (
            <View key={v.holding.account} style={{ gap: 2 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="strong">{v.symbol}</T>
                <T variant="accent">{usd(v.approval?.atRiskUsd ?? null)}</T>
              </Row>
              <T variant="small">
                Removes spender {shortAddress(v.approval!.delegate)} · allowance {v.approval!.unlimited ? 'unlimited' : `${amount(toUiString(v.holding.delegatedRaw, v.holding.decimals))} ${v.symbol}`}
              </T>
              <T variant="small">Token account {shortAddress(v.holding.account)}</T>
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <T variant="strong">Checks done on this phone</T>
        {preparing && !prep ? <T variant="muted">Building, checking and simulating…</T> : null}
        {err || prepErr ? <T variant="small" style={{ color: color.accent }}>{err ?? prepErr}</T> : null}
        {prep?.checks.map((c) => (
          <Row key={c.label} style={{ gap: space.md, alignItems: 'flex-start' }}>
            <T variant={c.ok ? 'accent' : 'strong'} style={{ width: 18 }}>{c.ok ? '✓' : '✕'}</T>
            <View style={{ flex: 1 }}>
              <T variant="body">{c.label}</T>
              {c.detail ? <T variant="small">{c.detail}</T> : null}
            </View>
          </Row>
        ))}
        {prep ? (
          <Row style={{ gap: space.md }}>
            <T variant="accent" style={{ width: 18 }}>◎</T>
            <T variant="body">Network fee {prep.feeLamports.toLocaleString('en-US')} lamports ({(prep.feeLamports / 1e9).toFixed(6)} SOL), paid by your wallet</T>
          </Row>
        ) : null}
        {prep && !prep.ok ? <T variant="strong" style={{ color: color.accent }}>Refused: Hands Off will not send this to your wallet.</T> : null}
      </Card>

      {prep?.parsed ? (
        <Card style={{ gap: space.sm }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showRaw }} onPress={() => setShowRaw(!showRaw)} style={{ minHeight: MIN_TAP, justifyContent: 'center' }}>
            <T variant="strong">{showRaw ? '▾' : '▸'} Exactly what you will sign</T>
          </Pressable>
          {showRaw ? (
            <View style={{ gap: space.sm }}>
              <T variant="small">Fee payer and only signer: {prep.parsed.feePayer}</T>
              {prep.parsed.instructions.map((ix, i) => (
                <View key={i} style={{ gap: 2 }}>
                  <Divider />
                  <T variant="small">#{i + 1} program {shortAddress(ix.programId, 6)} · data 0x{hex(ix.data)} (Revoke)</T>
                  {ix.accounts.map((a, j) => (
                    <Mono key={j}>{`${j === 0 ? 'token account' : 'owner (signs)'}  ${a}`}</Mono>
                  ))}
                </View>
              ))}
              <Divider />
              <T variant="small">Transaction bytes (base64)</T>
              <Mono>{prep.base64}</Mono>
            </View>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  )
}
