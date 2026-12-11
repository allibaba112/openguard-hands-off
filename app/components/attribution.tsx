import { Linking, Pressable, View } from 'react-native'
import { T } from '@/components/ui/primitives'
import { space } from '@/constants/theme'

/** CoinGecko attribution, shown wherever prices or token data appear (per the CoinGecko attribution guide). */
export function Attribution({ source, cluster }: { source?: 'proxy' | 'public'; cluster: string }) {
  return (
    <View style={{ gap: space.xs, alignItems: 'center', paddingTop: space.sm }}>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')} hitSlop={8}>
        <T variant="small" style={{ textAlign: 'center' }}>
          Data by <T variant="small" style={{ textDecorationLine: 'underline' }}>CoinGecko API</T>
          {source === 'public' ? ' · keyless public on-chain endpoint' : source === 'proxy' ? ' · via OpenGuard proxy' : ''}
        </T>
      </Pressable>
      <T variant="small" style={{ textAlign: 'center' }}>
        Balances, approvals and issuer powers read live from Solana {cluster}.
      </T>
    </View>
  )
}
