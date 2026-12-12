// CoinGecko token info for one mint, fetched only when the user asks (one call per token; the keyless
// endpoint allows about 30 calls a minute shared by everyone on the same network). Cached for 6 hours.
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { RateLimitError, fetchTokenInfoRaw } from '@/core/scan'
import { parseTokenInfo, type TokenInfo } from '@/core/token-info'
import { getCachedInfo, putCachedInfo } from '@/features/data/cg-cache'
import { netFor } from '@/features/data/use-exposure'
import { useSettings } from '@/features/settings/settings-store'

export function useTokenInfo(mint: string) {
  const { customRpc } = useSettings()
  const [data, setData] = useState<{ info: TokenInfo; at: number } | null>(null)
  const m = useMutation({
    mutationFn: async () => {
      const cached = await getCachedInfo(mint)
      if (cached) return cached
      const info = parseTokenInfo(await fetchTokenInfoRaw(mint, netFor(customRpc)), mint)
      if (!info) throw new Error('CoinGecko has no on-chain info for this token.')
      const at = Date.now()
      await putCachedInfo(info, at)
      return { info, at }
    },
    onSuccess: setData,
  })
  const error = m.error
    ? m.error instanceof RateLimitError
      ? 'CoinGecko is busy (rate limit). Try again in a minute.'
      : (m.error as Error).message || 'Could not reach CoinGecko.'
    : null
  return { data, loading: m.isPending, error, load: () => m.mutate() }
}
