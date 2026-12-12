// Opt-in wallet watching for on-device alerts. Stored on the phone only; no server, no push service.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import { isSolanaAddress } from '@/core/base58'
import { MAX_WATCHED } from '@/core/alerts'
import type { Cluster } from '@/core/scan'

export interface Watched {
  address: string
  cluster: Cluster
}
export interface WatchState {
  /** Master switch: background checks and notifications. Off until the user turns it on. */
  enabled: boolean
  wallets: Watched[]
  lastRun: number | null
}
const KEY = 'hands-off.watch.v1'
let state: WatchState = { enabled: false, wallets: [], lastRun: null }
const subs = new Set<() => void>()
let loaded: Promise<void> | null = null

export function sanitizeWatch(j: unknown): WatchState {
  const o = (j && typeof j === 'object' ? j : {}) as Partial<WatchState>
  const wallets = Array.isArray(o.wallets)
    ? o.wallets
        .filter(
          (w): w is Watched => !!w && isSolanaAddress(w.address) && (w.cluster === 'mainnet' || w.cluster === 'devnet'),
        )
        .slice(0, MAX_WATCHED)
    : []
  return { enabled: o.enabled === true, wallets, lastRun: typeof o.lastRun === 'number' ? o.lastRun : null }
}

export function loadWatch(): Promise<void> {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) {
        state = sanitizeWatch(JSON.parse(raw))
        subs.forEach((f) => f())
      }
    })
    .catch(() => undefined)
  return loaded
}

export async function setWatch(patch: Partial<WatchState>): Promise<void> {
  await loadWatch()
  state = sanitizeWatch({ ...state, ...patch })
  subs.forEach((f) => f())
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined)
}

export function getWatch(): WatchState {
  return state
}

export function isWatched(s: WatchState, address: string, cluster: string): boolean {
  return s.wallets.some((w) => w.address === address && w.cluster === cluster)
}

/** Add or remove a wallet. Returns false when the list is full. */
export function toggleWatched(s: WatchState, w: Watched): Watched[] | null {
  if (isWatched(s, w.address, w.cluster))
    return s.wallets.filter((x) => !(x.address === w.address && x.cluster === w.cluster))
  if (s.wallets.length >= MAX_WATCHED) return null
  return [...s.wallets, w]
}

export function useWatch(): WatchState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      void loadWatch()
      return () => subs.delete(f)
    },
    () => state,
    () => state,
  )
}
