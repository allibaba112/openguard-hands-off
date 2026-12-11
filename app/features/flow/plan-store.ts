// Hands the user's selection from the wallet screen to the review screen (in memory only).
import type { HoldingView } from '@/core/exposure'
import type { Cluster } from '@/core/scan'

export type Plan =
  | { kind: 'revoke'; owner: string; cluster: Cluster; items: HoldingView[] }
  | { kind: 'demo'; owner: string; cluster: Cluster }

let current: (Plan & { id: number }) | null = null
let seq = 0
export const setPlan = (p: Plan | null) => {
  current = p ? { ...p, id: ++seq } : null
}
export const getPlan = () => current
