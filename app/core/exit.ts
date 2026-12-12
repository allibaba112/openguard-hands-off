// "Could you get out?" Exit liquidity from CoinGecko's on-chain pool data, next to the exposure figure.
// A token issuer's controls matter more when there is little liquidity to sell into. Pure functions.

export type ExitKind = 'deep' | 'thin' | 'none' | 'unknown'

/** Below this much USD across all DEX pools, there is effectively no on-chain exit. */
export const NO_EXIT_USD = 1_000
/** Below this, or when your holding is a big share of the pools, selling would move the price a lot. */
export const THIN_EXIT_USD = 50_000
export const THIN_SHARE = 0.1

export function exitOf(
  valueUsd: number | null,
  liquidityUsd: number | null | undefined,
): { kind: ExitKind; share: number | null } {
  if (valueUsd === null || liquidityUsd === null || liquidityUsd === undefined) return { kind: 'unknown', share: null }
  if (liquidityUsd < NO_EXIT_USD) return { kind: 'none', share: null }
  const share = liquidityUsd > 0 ? valueUsd / liquidityUsd : null
  if (liquidityUsd < THIN_EXIT_USD || (share !== null && share > THIN_SHARE)) return { kind: 'thin', share }
  return { kind: 'deep', share }
}

export function exitLine(kind: ExitKind, share: number | null): string {
  switch (kind) {
    case 'deep':
      return 'Deep on-chain liquidity: you could sell this on Solana DEXs.'
    case 'thin':
      return share !== null && share > THIN_SHARE
        ? `Thin exit: your holding is ${Math.round(share * 100)}% of all pooled liquidity, so selling would move the price.`
        : 'Thin exit: little pooled liquidity, so selling would move the price.'
    case 'none':
      return 'No real on-chain exit: almost nothing in DEX pools.'
    default:
      return 'No pool data from CoinGecko for this token.'
  }
}
