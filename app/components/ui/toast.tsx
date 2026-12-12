// Snackbar for short confirmations ("Copied"). Sits above the bottom action bar and gesture bar.
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Animated, Text, View } from 'react-native'
import { useInsets } from '@/components/ui/insets'
import { color, radius, space, weight } from '@/constants/theme'

const Ctx = createContext<(msg: string) => void>(() => undefined)
export const useToast = () => useContext(Ctx)

export function ToastProvider({ children }: PropsWithChildren) {
  const [msg, setMsg] = useState<string | null>(null)
  const [a] = useState(() => new Animated.Value(0))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const insets = useInsets()
  const show = useCallback(
    (m: string) => {
      setMsg(m)
      if (timer.current) clearTimeout(timer.current)
      Animated.timing(a, { toValue: 1, duration: 160, useNativeDriver: true }).start()
      timer.current = setTimeout(
        () => Animated.timing(a, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setMsg(null)),
        1800,
      )
    },
    [a],
  )
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 96, alignItems: 'center' }}
        >
          <Animated.View
            accessibilityLiveRegion="polite"
            style={{
              opacity: a,
              backgroundColor: color.text,
              borderRadius: radius.md,
              paddingHorizontal: space.lg,
              paddingVertical: space.md,
            }}
          >
            <Text style={{ color: color.bg, fontWeight: weight.bold, fontSize: 15 }} maxFontSizeMultiplier={1.3}>
              {msg}
            </Text>
          </Animated.View>
        </View>
      ) : null}
    </Ctx.Provider>
  )
}
