// Hands the wallet screen's exposure to the share screen (in memory only, never stored).
import type { Exposure } from '@/core/exposure'
import type { Split } from '@/core/verdict'

export interface ShareInput {
  exposure: Exposure
  split: Split
  cluster: string
  pricedAt: number | null
}
let current: ShareInput | null = null
export const setShare = (s: ShareInput | null) => {
  current = s
}
export const getShare = () => current
