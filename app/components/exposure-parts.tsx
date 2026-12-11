import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Checkbox, Chip, Mono, Row, T, TokenLogo } from '@/components/ui/primitives'
import { color, radius, space } from '@/constants/theme'
import type { Exposure, HoldingView, KeyView } from '@/core/exposure'
import { amount, percent, shortAddress, usd } from '@/core/format'
import { POWER_INFO } from '@/core/powers'
import type { DelegateInfo } from '@/core/scan'

const SYSTEM = '11111111111111111111111111111111'
const KIND_LABEL: Record<string, string> = { approval: 'Approved spender', ...Object.fromEntries(Object.entries(POWER_INFO).map(([k, v]) => [k, v.label])) }

/** Stacked bar: touchable share in amber, the rest in a neutral track. */
export function ExposureBar({ e }: { e: Exposure }) {
  const share = e.totalUsd > 0 ? Math.min(1, e.touchableUsd / e.totalUsd) : 0
  return (
    <View accessibilityLabel={`${percent(e.touchableUsd, e.totalUsd)} of this wallet can be touched by others`} style={{ height: 12, borderRadius: radius.pill, backgroundColor: color.surface2, overflow: 'hidden', flexDirection: 'row' }}>
      <View style={{ width: `${share * 100}%`, backgroundColor: color.accent }} />
    </View>
  )
}

export function Breakdown({ e }: { e: Exposure }) {
  const count = (k: string) => e.holdings.filter((h) => h.controls.some((c) => c.touches && (k === 'freeze' ? c.kind === 'freeze' || c.kind === 'default-state' : c.kind === k))).length
  const rows = [
    ['Can be taken', 'seize', e.byPower.seize],
    ['Can be frozen', 'freeze', e.byPower.freeze],
    ['Can be paused', 'pause', e.byPower.pause],
    ['Approved to spend', 'approval', e.byPower.approval],
  ] as const
  return (
    <View style={{ gap: space.sm }}>
      {rows.map(([label, k, v]) => (
        <Row key={k} style={{ justifyContent: 'space-between' }}>
          <T variant="muted">
            {label} <T variant="small">· {count(k)} token{count(k) === 1 ? '' : 's'}</T>
          </T>
          <T variant={v > 0 ? 'num' : 'muted'}>{usd(v, { compact: true })}</T>
        </Row>
      ))}
    </View>
  )
}

export function TokenRow({ v }: { v: HoldingView }) {
  const [open, setOpen] = useState(false)
  const touching = v.controls.filter((c) => c.touches)
  const other = v.controls.filter((c) => !c.touches)
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: color.hairline }}>
      <Row style={{ gap: space.md }}>
        <TokenLogo uri={v.imageUrl} symbol={v.symbol} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="strong" numberOfLines={1}>{v.symbol}</T>
          <T variant="small" numberOfLines={1}>{v.issuer ?? v.name}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T variant={v.touchableUsd ? 'num' : 'muted'}>{usd(v.valueUsd)}</T>
          <T variant="small">{amount(v.uiAmount)}</T>
        </View>
      </Row>
      <Row style={{ flexWrap: 'wrap', paddingLeft: 48 }}>
        {v.seekerGenesis ? <Chip label="Seeker Genesis Token" /> : null}
        {touching.map((c) => <Chip key={c.kind + c.key} label={c.kind === 'approval' ? 'Approved spender' : c.label} strong />)}
        {v.holding.frozen ? <Chip label="Frozen now" strong /> : null}
        {other.length ? <Chip label={`+${other.length} other control${other.length === 1 ? '' : 's'}`} /> : null}
        {!v.controls.length ? <Chip label="No issuer controls" /> : null}
      </Row>
      {open ? (
        <View style={{ paddingLeft: 48, paddingTop: space.md, gap: space.sm }}>
          {v.seekerGenesis ? <T variant="small">This is your Seeker Genesis Token. It is tied to your device, so the issuer keeping these powers is by design.</T> : null}
          {v.controls.map((c) => (
            <View key={c.kind + c.key} style={{ gap: 2 }}>
              <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
                <T variant="strong" style={{ flex: 1 }}>{c.kind === 'approval' ? 'Approved spender' : c.label}</T>
                <T variant="small">{c.revocable ? 'You can revoke' : 'Issuer only'}</T>
              </Row>
              <T variant="small">{c.what}</T>
              {c.key !== 'none' ? <Mono>Key {shortAddress(c.key, 6)}</Mono> : null}
            </View>
          ))}
          {v.priceUsd !== null ? <T variant="small">Price {usd(v.priceUsd)} · CoinGecko</T> : <T variant="small">No CoinGecko price, so this token is not in the dollar total.</T>}
        </View>
      ) : null}
    </Pressable>
  )
}

export function KeyRow({ k, rank }: { k: KeyView; rank: number }) {
  return (
    <View style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: color.hairline, gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="strong" numberOfLines={1}>{k.revocable ? 'Spender you approved' : k.label ?? 'Issuer key'}</T>
          <Mono>{shortAddress(k.key, 6)}</Mono>
        </View>
        <T variant={rank === 0 ? 'accent' : 'num'}>{usd(k.usd, { compact: true })}</T>
      </Row>
      <T variant="small">
        {k.kinds.map((x) => KIND_LABEL[x] ?? x).join(' · ')} · {k.accounts.length} of your token{k.accounts.length === 1 ? '' : 's'}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {k.symbols.slice(0, 12).map((s, i) => <Chip key={s + i} label={s} />)}
        {k.symbols.length > 12 ? <Chip label={`+${k.symbols.length - 12}`} /> : null}
      </Row>
    </View>
  )
}

export function delegateKind(d: DelegateInfo | undefined): string {
  if (!d) return 'Unknown account'
  if (!d.exists) return 'No account on chain'
  if (d.executable) return 'A program'
  if (d.ownerProgram === SYSTEM) return 'An ordinary wallet'
  return `Account owned by program ${shortAddress(d.ownerProgram ?? '?')}`
}

export function ApprovalRow({ v, info, selectable, checked, onToggle }: { v: HoldingView; info?: DelegateInfo; selectable: boolean; checked: boolean; onToggle: () => void }) {
  const a = v.approval!
  return (
    <Row style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: color.hairline, gap: space.sm, alignItems: 'flex-start' }}>
      {selectable ? <Checkbox checked={checked} onToggle={onToggle} label={`Select ${v.symbol} approval`} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2, paddingTop: selectable ? 10 : 0 }}>
        <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
          <T variant="strong" numberOfLines={1}>{v.symbol}</T>
          <T variant="accent">{usd(a.atRiskUsd)}</T>
        </Row>
        <T variant="small">Can spend {a.unlimited ? 'everything (unlimited)' : `up to ${amount(a.uiAllowance)} ${v.symbol}`} · you hold {amount(v.uiAmount)}</T>
        <T variant="small">Spender: {delegateKind(info)}</T>
        <Mono>{a.delegate}</Mono>
      </View>
    </Row>
  )
}
