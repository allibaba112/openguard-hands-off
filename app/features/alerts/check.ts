// One pass over the watched wallets: scan, compare with the last snapshot on this phone, notify if someone new
// can touch your tokens. Runs in the background (WorkManager via expo-background-task) and from "Check now".
import { alertFor, type AlertText } from '@/core/alerts'
import { compareAndStore } from '@/features/data/changes'
import { loadExposure, netFor } from '@/features/data/use-exposure'
import { getSettings, loadSettings } from '@/features/settings/settings-store'
import { getWatch, loadWatch, setWatch } from './watch-store'

export async function runWatchCheck(
  send: (a: AlertText, data: { address: string; cluster: string }) => Promise<void>,
): Promise<{ checked: number; alerts: number; failed: number }> {
  await Promise.all([loadSettings(), loadWatch()])
  const w = getWatch()
  if (!w.enabled) return { checked: 0, alerts: 0, failed: 0 }
  const net = netFor(getSettings().customRpc)
  let checked = 0
  let alerts = 0
  let failed = 0
  for (const x of w.wallets) {
    try {
      const d = await loadExposure(x.address, x.cluster, net)
      const changes = await compareAndStore(x.cluster, x.address, d.exposure)
      checked++
      const a = alertFor(changes, x.address, x.cluster)
      if (a) {
        await send(a, { address: x.address, cluster: x.cluster })
        alerts++
      }
    } catch {
      failed++
    }
  }
  await setWatch({ lastRun: Date.now() })
  return { checked, alerts, failed }
}
