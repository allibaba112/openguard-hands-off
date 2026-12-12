// The shareable exposure card. Fixed 360 x 450 dp so the image looks the same on every phone.
// No wallet address unless the user turns it on. Brand: navy + cream + one amber finger.
import { View } from 'react-native'
import { HandMark } from '@/components/hand-mark'
import { Row, T } from '@/components/ui/primitives'
import { color, radius, space } from '@/constants/theme'
import { clock, shortAddress, usd } from '@/core/format'
import { attentionLabel, lookValue } from '@/core/verdict'
import type { ShareInput } from '@/features/share/share-store'

export const CARD_W = 360
export const CARD_H = 450

export function ShareCard({ s, showAddress }: { s: ShareInput; showAddress: boolean }) {
  const { exposure: e, split } = s
  const topKey = e.keys.find((k) => !k.revocable && k.accounts.length > 1) ?? e.keys.find((k) => !k.revocable)
  const rows: [string, string, boolean][] = [
    ['Unknown keys', lookValue(split), split.look.length > 0],
    [`Approvals you can revoke · ${split.approvals}`, usd(split.approvalsUsd, { compact: true }), split.approvals > 0],
    [`Known issuers, by design`, usd(split.byDesignUsd, { compact: true }), false],
  ]
  return (
    <View
      collapsable={false}
      style={{
        width: CARD_W,
        height: CARD_H,
        backgroundColor: color.bg,
        borderRadius: radius.lg,
        padding: space.xl,
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: color.hairline,
        overflow: 'hidden',
      }}
    >
      <View style={{ position: 'absolute', right: -60, bottom: -40, opacity: 0.07 }}>
        <HandMark size={260} />
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ gap: space.sm }}>
          <HandMark size={24} />
          <T variant="label">Hands Off</T>
        </Row>
        <T variant="small">{s.cluster === 'mainnet' ? 'Solana' : `${s.cluster} · not real money`}</T>
      </Row>
      <View style={{ gap: space.xs }}>
        <T variant="eyebrow">Needs a look</T>
        <T variant="display" style={{ color: split.attentionUsd > 0 ? color.accent : color.text }}>
          {attentionLabel(split)}
        </T>
        <T variant="muted">
          of {usd(e.totalUsd, { compact: e.totalUsd >= 1e6 })} in this wallet
          {showAddress ? ` · ${shortAddress(e.owner)}` : ''}
        </T>
      </View>
      <View style={{ gap: space.sm }}>
        {rows.map(([label, value, hot]) => (
          <Row key={label} style={{ justifyContent: 'space-between', gap: space.md }}>
            <T variant="muted" style={{ flex: 1 }} numberOfLines={1}>
              {label}
            </T>
            <T variant={hot ? 'accent' : 'num'}>{value}</T>
          </Row>
        ))}
        {topKey ? (
          <T variant="small" numberOfLines={2}>
            Biggest key: {topKey.label ?? 'an unnamed issuer key'} controls {topKey.symbols.slice(0, 3).join(', ')}
            {topKey.symbols.length > 3 ? ` +${topKey.symbols.length - 3}` : ''} ({usd(topKey.usd, { compact: true })})
          </T>
        ) : null}
      </View>
      <View style={{ gap: 2 }}>
        <T variant="small">Who else can touch what you hold. Checked on a phone.</T>
        <T variant="small">
          Data by CoinGecko API{s.pricedAt ? ` · prices ${clock(s.pricedAt)}` : ''} · OpenGuard Labs
        </T>
      </View>
    </View>
  )
}
