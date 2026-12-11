// Device-local settings (AsyncStorage). Nothing here is secret; a custom RPC URL the user pastes stays on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import type { Cluster } from '@/core/scan'
import { safeHttpsUrl } from '@/core/scan'

export interface Settings {
  cluster: Cluster
  customRpc: string | null
}
const KEY = 'hands-off.settings.v1'
/** Build-time flag for developer builds only; never set for the release APK. */
export const LOCALNET_ENABLED = process.env.EXPO_PUBLIC_ENABLE_LOCALNET === '1'
let state: Settings = { cluster: 'mainnet', customRpc: null }
const subs = new Set<() => void>()
let loaded = false

export async function loadSettings(): Promise<void> {
  if (loaded) return
  loaded = true
  try {
    const raw = await AsyncStorage.getItem(KEY)
    if (raw) {
      const j = JSON.parse(raw) as Partial<Settings>
      state = {
        cluster: j.cluster === 'devnet' || (j.cluster === 'localnet' && LOCALNET_ENABLED) ? j.cluster : 'mainnet',
        customRpc: safeHttpsUrl(j.customRpc),
      }
      subs.forEach((f) => f())
    }
  } catch {
    // keep defaults
  }
}

export function setSettings(patch: Partial<Settings>) {
  state = { ...state, ...patch }
  if (patch.customRpc !== undefined) state.customRpc = safeHttpsUrl(patch.customRpc)
  subs.forEach((f) => f())
  void AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined)
}

export function getSettings(): Settings {
  return state
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
    () => state,
  )
}
