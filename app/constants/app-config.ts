import type { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import type { Cluster } from '@/core/scan'
import { LOCALNET_RPC } from '@/core/scan'

export class AppConfig {
  /**
   * Shown by the wallet on the connect sheet. `uri` must be an absolute https URL that resolves
   * (openguardlabs.com did not, before 0.1.1). `icon` would be a path relative to `uri`; it is left
   * out until the site serves a PNG, since wallets may not render the SVG it has today.
   */
  static identity: DappIdentity = { name: 'Hands Off by OpenGuard', uri: 'https://allibaba.pages.dev' }
  /** Wallet chain ids (Mobile Wallet Adapter / Wallet Standard). */
  static clusters: Record<Cluster, { id: string; url: string }> = {
    mainnet: { id: 'solana:mainnet', url: 'https://api.mainnet-beta.solana.com' },
    devnet: { id: 'solana:devnet', url: 'https://api.devnet.solana.com' },
    localnet: { id: 'solana:localnet', url: LOCALNET_RPC },
  }
  /** Optional OpenGuard market proxy (public URL, not a secret). Empty = keyless public CoinGecko on-chain API. */
  static apiBase: string | null = process.env.EXPO_PUBLIC_HANDS_OFF_API || null
  static repoUrl = 'https://github.com/allibaba112/openguard-hands-off'
}
