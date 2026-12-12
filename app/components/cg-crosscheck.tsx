// "Cross-check with CoinGecko": token security + holder data, compared with what Solana says about the mint.
import { View } from 'react-native'
import { Button, Chip, Row, T } from '@/components/ui/primitives'
import { color, space } from '@/constants/theme'
import { clock } from '@/core/format'
import type { MintFacts } from '@/core/powers'
import { crossCheck, crossCheckSummary } from '@/core/token-info'
import { useTokenInfo } from '@/features/data/use-token-info'

export function CgCrossCheck({ mint, facts }: { mint: string; facts: MintFacts | null }) {
  const { data, loading, error, load } = useTokenInfo(mint)
  if (!data) {
    return (
      <View style={{ gap: space.xs }}>
        <Button kind="secondary" icon="shield" title="Cross-check with CoinGecko" loading={loading} onPress={load} />
        {error ? (
          <T variant="small" style={{ color: color.accent }}>
            {error}
          </T>
        ) : (
          <T variant="small">
            Compares CoinGecko&apos;s token security data with the chain. One request, saved for 6 hours.
          </T>
        )}
      </View>
    )
  }
  const { info, at } = data
  const rows = crossCheck(info, facts)
  const summary = crossCheckSummary(rows)
  return (
    <View style={{ gap: space.sm }} testID="cg-crosscheck">
      <Row style={{ justifyContent: 'space-between', gap: space.sm }}>
        <T variant="strong" style={{ flex: 1 }}>
          CoinGecko vs Solana
        </T>
        <Chip label={summary.label} strong={summary.alert} />
      </Row>
      {rows.map((r) => (
        <View key={r.field} style={{ gap: 2 }}>
          <T variant="body">{r.label}</T>
          <T variant="small" style={{ color: r.state === 'mismatch' ? color.accent : color.muted }}>
            {r.line}
          </T>
        </View>
      ))}
      <Row style={{ flexWrap: 'wrap' }}>
        {info.gtScore !== null ? <Chip label={`GT score ${Math.round(info.gtScore)}/100`} /> : null}
        {info.verified ? <Chip label="CoinGecko verified" icon="check" /> : null}
        {info.holders !== null ? <Chip label={`${info.holders.toLocaleString('en-US')} holders`} /> : null}
        {info.top10Pct !== null ? <Chip label={`Top 10 hold ${Math.round(info.top10Pct)}%`} /> : null}
      </Row>
      <T variant="small">From CoinGecko token info at {clock(at)}. Keys come from Solana; CoinGecko adds context.</T>
    </View>
  )
}
