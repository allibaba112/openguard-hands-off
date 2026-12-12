// The last signed-transaction check, kept in memory for "Copy debug info" (never persisted, no secrets).
import type { SignedAudit } from '@/core/signed-check'

let last: SignedAudit | null = null
export const setLastAudit = (a: SignedAudit | null) => {
  last = a
}
export const getLastAudit = () => last
