// "What changed since your last check": a per-address snapshot of approvals and controlling keys, kept on the device.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Exposure } from '@/core/exposure'

export interface Snapshot {
  approvals: string[]
  keys: string[]
  at: number
}
export interface Changes {
  newApprovals: number
  goneApprovals: number
  newKeys: number
  since: number
}

export function snapshotOf(e: Exposure): Snapshot {
  return {
    approvals: e.approvals.map((a) => `${a.holding.account}:${a.approval?.delegate}`).sort(),
    keys: e.keys
      .filter((k) => !k.revocable)
      .map((k) => `${k.key}:${[...k.kinds].sort().join('+')}`)
      .sort(),
    at: Date.now(),
  }
}

export function diff(prev: Snapshot | null, next: Snapshot): Changes | null {
  if (!prev) return null
  const p = new Set(prev.approvals)
  const n = new Set(next.approvals)
  const pk = new Set(prev.keys)
  const c = {
    newApprovals: next.approvals.filter((x) => !p.has(x)).length,
    goneApprovals: prev.approvals.filter((x) => !n.has(x)).length,
    newKeys: next.keys.filter((x) => !pk.has(x)).length,
    since: prev.at,
  }
  return c.newApprovals || c.goneApprovals || c.newKeys ? c : null
}

const key = (cluster: string, address: string) => `hands-off.snap.v1.${cluster}.${address}`

export async function compareAndStore(cluster: string, address: string, e: Exposure): Promise<Changes | null> {
  const next = snapshotOf(e)
  let prev: Snapshot | null = null
  try {
    const raw = await AsyncStorage.getItem(key(cluster, address))
    prev = raw ? (JSON.parse(raw) as Snapshot) : null
    if (prev && (!Array.isArray(prev.approvals) || !Array.isArray(prev.keys))) prev = null
  } catch {
    prev = null
  }
  await AsyncStorage.setItem(key(cluster, address), JSON.stringify(next)).catch(() => undefined)
  return diff(prev, next)
}
