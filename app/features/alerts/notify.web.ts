// Web test harness: notifications are not available; calls are no-ops so screens render.
import type { AlertText } from '@/core/alerts'
export const CHANNEL = 'wallet-changes'
export async function ensureChannel(): Promise<void> {}
export async function requestNotifyPermission(): Promise<boolean> {
  return false
}
export async function notify(_a: AlertText, _d: { address: string; cluster: string }): Promise<void> {}
export function initForeground(): void {}
