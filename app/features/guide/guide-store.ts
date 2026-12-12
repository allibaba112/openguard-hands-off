// Progress through the "Try the signing flow" walkthrough (judges and first-time users). On the phone only.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

export interface GuideState {
  /** The first-launch card was dismissed. */
  dismissed: boolean
  /** A devnet test approval was created and confirmed. */
  created: boolean
  /** A devnet approval was revoked and confirmed. */
  revoked: boolean
}
const KEY = 'hands-off.guide.v1'
let state: GuideState = { dismissed: false, created: false, revoked: false }
const subs = new Set<() => void>()
let loaded: Promise<void> | null = null

function load(): Promise<void> {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (!raw) return
      const j = JSON.parse(raw) as Partial<GuideState>
      state = { dismissed: j.dismissed === true, created: j.created === true, revoked: j.revoked === true }
      subs.forEach((f) => f())
    })
    .catch(() => undefined)
  return loaded
}

export async function setGuide(patch: Partial<GuideState>): Promise<void> {
  await load()
  state = { ...state, ...patch }
  subs.forEach((f) => f())
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined)
}

export function useGuide(): GuideState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      void load()
      return () => subs.delete(f)
    },
    () => state,
    () => state,
  )
}
