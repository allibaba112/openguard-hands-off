// Small, dependency-free UI kit for Hands Off. All third-party strings are rendered as <Text> children.
// Every text style has a font-scale cap so Android's (and Samsung's) larger default font sizes grow text
// without breaking layouts. Touch targets are at least 48dp.
import Clipboard from '@react-native-clipboard/clipboard'
import { Image } from 'expo-image'
import * as Haptics from 'expo-haptics'
import { PropsWithChildren, ReactNode, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native'
import { Icon, type IconName } from '@/components/ui/icon'
import { emulatedFontScale } from '@/components/ui/scale'
import { useToast } from '@/components/ui/toast'
import { color, MIN_TAP, mono, radius, space, weight } from '@/constants/theme'
import { shortAddress } from '@/core/format'

type Variant = keyof typeof text
/** How far each style may grow with the system font size. Big numbers grow least. */
const MAX_SCALE: Record<Variant, number> = {
  eyebrow: 1.3,
  display: 1.15,
  title: 1.2,
  h2: 1.3,
  body: 1.35,
  muted: 1.35,
  small: 1.35,
  strong: 1.35,
  num: 1.3,
  accent: 1.3,
  label: 1.3,
  mono: 1.3,
}

function scaled(v: Variant, style?: StyleProp<TextStyle>): StyleProp<TextStyle> {
  if (emulatedFontScale === 1) return [text[v], style]
  const k = Math.min(emulatedFontScale, MAX_SCALE[v])
  const flat = StyleSheet.flatten([text[v], style]) ?? {}
  return { ...flat, fontSize: (flat.fontSize ?? 16) * k, lineHeight: flat.lineHeight ? flat.lineHeight * k : undefined }
}

export function T({
  children,
  style,
  variant = 'body',
  numberOfLines,
  selectable,
  testID,
  accessibilityLiveRegion,
}: PropsWithChildren<{
  style?: StyleProp<TextStyle>
  variant?: Variant
  numberOfLines?: number
  selectable?: boolean
  testID?: string
  accessibilityLiveRegion?: 'none' | 'polite' | 'assertive'
}>) {
  return (
    <Text
      style={scaled(variant, style)}
      numberOfLines={numberOfLines}
      selectable={selectable}
      testID={testID}
      accessibilityLiveRegion={accessibilityLiveRegion}
      maxFontSizeMultiplier={MAX_SCALE[variant]}
      ellipsizeMode="tail"
    >
      {children}
    </Text>
  )
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  icon,
  accessibilityHint,
  testID,
}: {
  title: string
  onPress: () => void
  kind?: 'primary' | 'secondary' | 'quiet'
  disabled?: boolean
  loading?: boolean
  icon?: IconName
  accessibilityHint?: string
  testID?: string
}) {
  const off = disabled || loading
  const ink = kind === 'primary' ? color.accentInk : color.text
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      onPress={off ? undefined : onPress}
      android_ripple={
        off
          ? undefined
          : { color: kind === 'primary' ? 'rgba(26,18,6,0.18)' : 'rgba(243,235,221,0.12)', borderless: false }
      }
      style={({ pressed }) => [btn.base, btn[kind], off && btn.off, pressed && !off && btn.pressed]}
    >
      {loading ? (
        <Row style={{ gap: space.sm }}>
          <ActivityIndicator color={ink} />
          <T variant="label" style={{ color: ink }} numberOfLines={1}>
            {title}
          </T>
        </Row>
      ) : (
        <Row style={{ gap: space.sm, alignSelf: 'stretch', justifyContent: 'center' }}>
          {icon ? <Icon name={icon} size={20} color={ink} /> : null}
          <T variant="label" style={{ color: ink, textAlign: 'center', flexShrink: 1, flexGrow: 0 }} numberOfLines={2}>
            {title}
          </T>
        </Row>
      )}
    </Pressable>
  )
}

/** 48dp round icon button (app bars, inline copy). */
export function IconButton({
  name,
  label,
  onPress,
  tint = color.text,
  testID,
}: {
  name: IconName
  label: string
  onPress: () => void
  tint?: string
  testID?: string
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      android_ripple={{ color: 'rgba(243,235,221,0.14)', borderless: true, radius: 24 }}
      style={({ pressed }) => [
        { width: MIN_TAP, height: MIN_TAP, borderRadius: MIN_TAP / 2, alignItems: 'center', justifyContent: 'center' },
        pressed && { backgroundColor: color.pressed },
      ]}
    >
      <Icon name={name} color={tint} />
    </Pressable>
  )
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[ui.card, style]}>{children}</View>
}

export function Chip({ label, strong, icon }: { label: string; strong?: boolean; icon?: IconName }) {
  return (
    <View style={[ui.chip, strong && ui.chipStrong]}>
      {icon ? <Icon name={icon} size={14} color={strong ? color.accent : color.muted} /> : null}
      <T variant="small" style={[ui.chipText, strong && ui.chipTextStrong]} numberOfLines={1}>
        {label}
      </T>
    </View>
  )
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>
}

export function Mono({
  children,
  style,
  numberOfLines,
}: PropsWithChildren<{ style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean }>) {
  return (
    <Text style={scaled('mono', style)} selectable numberOfLines={numberOfLines} maxFontSizeMultiplier={MAX_SCALE.mono}>
      {children}
    </Text>
  )
}

/**
 * A Solana address: short by default ("2Ufu…vjGm"), tap to show it in full, copy button beside it.
 * Full base58 strings are heavy on a phone; this keeps them available without dominating the screen.
 */
export function Address({ value, label, chars = 4 }: { value: string; label?: string; chars?: number }) {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  return (
    <View style={{ gap: space.xxs }}>
      <Row style={{ gap: space.xs }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label ?? 'Address'} ${shortAddress(value, chars)}. ${open ? 'Hide full address' : 'Show full address'}`}
          onPress={() => setOpen(!open)}
          style={{ flex: 1, minHeight: MIN_TAP, justifyContent: 'center' }}
        >
          {label ? <T variant="small">{label}</T> : null}
          <Mono style={{ color: color.text }}>{open ? value : shortAddress(value, chars)}</Mono>
        </Pressable>
        <IconButton
          name="copy"
          label={`Copy ${label ?? 'address'}`}
          tint={color.muted}
          onPress={() => {
            Clipboard.setString(value)
            void Haptics.selectionAsync().catch(() => undefined)
            toast('Copied')
          }}
        />
      </Row>
    </View>
  )
}

/** Lettered disc fallback; logos only from CoinGecko's image hosts (host-checked in core/market). */
export function TokenLogo({ uri, symbol, size = 40 }: { uri: string | null; symbol: string; size?: number }) {
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.surface2 }}
        accessibilityIgnoresInvertColors
      />
    )
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color.surface2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: color.muted, fontWeight: weight.bold, fontSize: size * 0.34 }} maxFontSizeMultiplier={1}>
        {(symbol || '?').slice(0, 2).toUpperCase()}
      </Text>
    </View>
  )
}

/** Segmented control for a small set of options (network). */
export function Segmented<K extends string>({
  value,
  options,
  onChange,
}: {
  value: K
  options: { key: K; label: string }[]
  onChange: (k: K) => void
}) {
  return (
    <View style={ui.seg} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.key === value
        return (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (!on) void Haptics.selectionAsync().catch(() => undefined)
              onChange(o.key)
            }}
            style={[ui.segItem, on && ui.segOn]}
          >
            {on ? <Icon name="check" size={16} color={color.accentInk} /> : null}
            <T variant="label" style={{ color: on ? color.accentInk : color.muted }} numberOfLines={1}>
              {o.label}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Material-style tab bar: equal-width tabs, count badge, amber indicator. */
export function Tabs<K extends string>({
  value,
  options,
  onChange,
}: {
  value: K
  options: { key: K; label: string; count?: number }[]
  onChange: (k: K) => void
}) {
  return (
    <View style={ui.tabs} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${o.label}${o.count !== undefined ? `, ${o.count}` : ''}`}
            onPress={() => {
              if (!on) void Haptics.selectionAsync().catch(() => undefined)
              onChange(o.key)
            }}
            android_ripple={{ color: 'rgba(243,235,221,0.10)' }}
            style={ui.tab}
          >
            <Row style={{ gap: 6 }}>
              <T variant="label" style={{ color: on ? color.text : color.muted }} numberOfLines={1}>
                {o.label}
              </T>
              {o.count !== undefined ? (
                <View style={[ui.badge, on && ui.badgeOn]}>
                  <T
                    variant="small"
                    style={{
                      color: on ? color.accentInk : color.muted,
                      fontWeight: weight.bold,
                      fontSize: 12,
                      lineHeight: 16,
                    }}
                    numberOfLines={1}
                  >
                    {String(o.count)}
                  </T>
                </View>
              ) : null}
            </Row>
            <View style={[ui.indicator, on && ui.indicatorOn]} />
          </Pressable>
        )
      })}
    </View>
  )
}

export function Checkbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined)
        onToggle()
      }}
      android_ripple={{ color: 'rgba(232,184,109,0.2)', borderless: true, radius: 24 }}
      style={ui.checkWrap}
    >
      <View style={[ui.check, checked && ui.checkOn]}>
        {checked ? <Icon name="check" size={18} color={color.accentInk} /> : null}
      </View>
    </Pressable>
  )
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: color.hairline, marginLeft: inset }} />
}

export function Notice({
  children,
  icon = 'info',
  tone = 'neutral',
}: PropsWithChildren<{ icon?: IconName; tone?: 'neutral' | 'accent' }>) {
  return (
    <View style={[ui.notice, tone === 'accent' && { backgroundColor: color.accentSoft }]}>
      <Icon name={icon} size={20} color={tone === 'accent' ? color.accent : color.muted} />
      <View style={{ flex: 1, gap: space.xxs }}>{children}</View>
    </View>
  )
}

/** Loading placeholder that pulses (opacity only; cheap on low-end phones). */
export function Skeleton({
  width = '100%',
  height = 16,
  r = radius.sm,
  style,
}: {
  width?: number | `${number}%`
  height?: number
  r?: number
  style?: StyleProp<ViewStyle>
}) {
  const [a] = useState(() => new Animated.Value(0.45))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [a])
  return (
    <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: color.surface2, opacity: a }, style]} />
  )
}

export function Section({ title, action, children }: PropsWithChildren<{ title: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', minHeight: 32 }}>
        <T variant="eyebrow">{title}</T>
        {action}
      </Row>
      {children}
    </View>
  )
}

export const text = StyleSheet.create({
  eyebrow: {
    color: color.muted,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.2,
    fontWeight: weight.bold,
    textTransform: 'uppercase',
  },
  display: {
    color: color.text,
    fontSize: 44,
    lineHeight: 52,
    fontWeight: weight.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  title: { color: color.text, fontSize: 28, lineHeight: 34, fontWeight: weight.bold, letterSpacing: -0.2 },
  h2: { color: color.text, fontSize: 20, lineHeight: 26, fontWeight: weight.bold },
  body: { color: color.text, fontSize: 16, lineHeight: 24, fontWeight: weight.regular },
  muted: { color: color.muted, fontSize: 15, lineHeight: 22, fontWeight: weight.regular },
  small: { color: color.muted, fontSize: 13, lineHeight: 19, fontWeight: weight.regular },
  strong: { color: color.text, fontSize: 16, lineHeight: 22, fontWeight: weight.bold },
  num: { color: color.text, fontSize: 16, lineHeight: 22, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  accent: { color: color.accent, fontSize: 16, lineHeight: 22, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  label: { color: color.text, fontSize: 16, lineHeight: 22, fontWeight: weight.bold },
  mono: { color: color.muted, fontSize: 13, lineHeight: 19, fontFamily: mono },
})

const btn = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
    overflow: 'hidden',
  },
  primary: { backgroundColor: color.accent },
  secondary: { borderWidth: 1.5, borderColor: color.control, backgroundColor: 'transparent' },
  quiet: { minHeight: MIN_TAP, backgroundColor: 'transparent' },
  off: { opacity: 0.42 },
  pressed: { opacity: 0.9 },
})

const ui = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: color.control,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    minHeight: 28,
    marginRight: 6,
    marginTop: 6,
  },
  chipStrong: { backgroundColor: color.accentSoft, borderColor: color.accent },
  chipText: { color: color.muted, fontSize: 12, lineHeight: 16, fontWeight: weight.bold },
  chipTextStrong: { color: color.accent },
  seg: {
    flexDirection: 'row',
    gap: space.xs,
    backgroundColor: color.bg,
    borderRadius: radius.pill,
    padding: space.xs,
    borderWidth: 1,
    borderColor: color.control,
  },
  segItem: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: MIN_TAP - 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
  },
  segOn: { backgroundColor: color.accent },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: color.hairline },
  tab: { flex: 1, minHeight: MIN_TAP + 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    backgroundColor: color.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOn: { backgroundColor: color.accent },
  indicator: {
    position: 'absolute',
    bottom: -1,
    height: 3,
    left: '22%',
    right: '22%',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: 'transparent',
  },
  indicatorOn: { backgroundColor: color.accent },
  checkWrap: { width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: color.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: color.accent, borderColor: color.accent },
  notice: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: color.surface2,
    borderRadius: radius.md,
    padding: space.md,
    alignItems: 'flex-start',
  },
})
