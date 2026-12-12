// WEB TEST HARNESS ONLY: the harness can inject phone-like insets (status bar + gesture bar).
import { useSafeAreaInsets } from 'react-native-safe-area-context'
const h = (
  globalThis as unknown as {
    __HANDS_OFF_HARNESS__?: { insets?: { top: number; bottom: number; left: number; right: number } }
  }
).__HANDS_OFF_HARNESS__
export function useInsets() {
  const real = useSafeAreaInsets()
  return h?.insets ?? real
}
