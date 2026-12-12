// Builds the "Copy debug info" text. Public facts only: versions, network, which wallet and route,
// and the error. Never keys, seed phrases, auth tokens or transaction bytes (see core/errors.debugText).
import Constants from 'expo-constants'
import { PixelRatio, Platform } from 'react-native'
import { useWallet } from '@/components/wallet-provider'
import { debugText, type AppErrorInfo } from '@/core/errors'
import { useSettings } from '@/features/settings/settings-store'

export function useDebugInfo() {
  const { info, account } = useWallet()
  const { cluster } = useSettings()
  return (error?: AppErrorInfo) =>
    debugText({
      appVersion: Constants.expoConfig?.version ?? '?',
      build: String(Constants.expoConfig?.android?.versionCode ?? ''),
      platform: Platform.OS,
      osVersion: Platform.Version,
      fontScale: Math.round(PixelRatio.getFontScale() * 100) / 100,
      cluster,
      walletChain: info.chain,
      walletHost: info.host,
      walletFeatures: info.features,
      walletSignAndSend: info.signAndSend,
      walletVersions: info.versions,
      signRoute: info.route,
      owner: account?.address,
      error,
      at: new Date().toISOString(),
    })
}
