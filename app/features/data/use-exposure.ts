import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/constants/app-config'
import { buildExposure, type Exposure } from '@/core/exposure'
import { fetchMarket, scanWallet, type Cluster, type MarketResult, type Net, type Scan } from '@/core/scan'
import { marketCache } from '@/features/data/cg-cache'
import { useSettings } from '@/features/settings/settings-store'

export interface ExposureData {
  exposure: Exposure
  scan: Scan
  marketSource: MarketResult['source']
  /** When CoinGecko priced this (ms), or null if no prices. */
  pricedAt: number | null
  /** Why live prices are missing or cached, if they are. */
  marketProblem?: string
  checkedAt: number
}

export function netFor(customRpc: string | null): Net {
  return { fetch: (...a) => fetch(...a), customRpc, apiBase: AppConfig.apiBase, timeoutMs: 20000 }
}

export async function loadExposure(address: string, cluster: Cluster, net: Net): Promise<ExposureData> {
  const scan = await scanWallet(address, cluster, net)
  const m = await fetchMarket([...scan.mints.keys()], net, marketCache)
  const exposure = buildExposure({
    owner: address,
    holdings: scan.holdings,
    mints: scan.mints,
    market: m.market,
    lamports: scan.lamports,
  })
  return { exposure, scan, marketSource: m.source, pricedAt: m.asOf, marketProblem: m.problem, checkedAt: Date.now() }
}

export function useExposure(address: string | undefined) {
  const { cluster, customRpc } = useSettings()
  return useQuery({
    queryKey: ['exposure', cluster, address, customRpc],
    enabled: !!address,
    queryFn: () => loadExposure(address as string, cluster, netFor(customRpc)),
  })
}
