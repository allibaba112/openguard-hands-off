import { Linking, Pressable, View } from 'react-native'
import { T } from '@/components/ui/primitives'
import { space } from '@/constants/theme'
import { clock } from '@/core/format'
import type { MarketResult } from '@/core/scan'

/** CoinGecko attribution, shown wherever prices or token data appear (per the CoinGecko attribution guide). */
export function Attribution({
  source,
  cluster,
  pricedAt,
}: {
  source?: MarketResult['source']
  cluster: string
  pricedAt?: number | null
}) {
  const how =
    source === 'public'
      ? ' · keyless public on-chain endpoint'
      : source === 'proxy'
        ? ' · via OpenGuard proxy'
        : source === 'cache'
          ? ' · saved on this phone'
          : ''
  return (
    <View style={{ gap: space.xs, alignItems: 'center', paddingTop: space.sm }}>
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}
        hitSlop={8}
      >
        <T variant="small" style={{ textAlign: 'center' }}>
          Data by{' '}
          <T variant="small" style={{ textDecorationLine: 'underline' }}>
            CoinGecko API
          </T>
          {how}
        </T>
      </Pressable>
      {pricedAt ? (
        <T variant="small" style={{ textAlign: 'center' }} testID="priced-at">
          Prices as of {clock(pricedAt)}
        </T>
      ) : null}
      <T variant="small" style={{ textAlign: 'center' }}>
        Balances, approvals and issuer powers read live from Solana {cluster}.
      </T>
    </View>
  )
}
