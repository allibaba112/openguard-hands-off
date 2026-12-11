// Small, dependency-free UI kit for Hands Off. All third-party strings are rendered as <Text> children.
import { Image } from 'expo-image'
import { PropsWithChildren, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native'
import { color, MIN_TAP, mono, radius, space, weight } from '@/constants/theme'

export function T({
  children,
  style,
  variant = 'body',
  numberOfLines,
  selectable,
  testID,
}: PropsWithChildren<{ style?: StyleProp<TextStyle>; variant?: keyof typeof text; numberOfLines?: number; selectable?: boolean; testID?: string }>) {
  return (
    <Text style={[text[variant], style]} numberOfLines={numberOfLines} selectable={selectable} testID={testID}>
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
  accessibilityHint,
  testID,
}: {
  title: string
  onPress: () => void
  kind?: 'primary' | 'secondary' | 'quiet'
  disabled?: boolean
  loading?: boolean
  accessibilityHint?: string
  testID?: string
}) {
  const off = disabled || loading
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      accessibilityHint={accessibilityHint}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [btn.base, btn[kind], off && btn.off, pressed && !off && btn.pressed]}
    >
      {loading ? (
        <ActivityIndicator color={kind === 'primary' ? color.accentInk : color.text} />
      ) : (
        <Text style={[btn.label, kind === 'primary' ? btn.labelPrimary : btn.labelOther]}>{title}</Text>
      )}
    </Pressable>
  )
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[ui.card, style]}>{children}</View>
}

export function Chip({ label, strong }: { label: string; strong?: boolean }) {
  return (
    <View style={[ui.chip, strong && ui.chipStrong]}>
      <Text style={[ui.chipText, strong && ui.chipTextStrong]}>{label}</Text>
    </View>
  )
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>
}

export function Mono({ children, style }: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  return (
    <Text style={[{ fontFamily: mono, color: color.muted, fontSize: 13 }, style]} selectable>
      {children}
    </Text>
  )
}

/** Token logo from CoinGecko's image CDN (host-checked in core/market), else a lettered disc. */
export function TokenLogo({ uri, symbol, size = 36 }: { uri: string | null; symbol: string; size?: number }) {
  if (uri) {
    return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.surface2 }} accessibilityIgnoresInvertColors />
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: color.muted, fontWeight: weight.bold, fontSize: size * 0.36 }}>{(symbol || '?').slice(0, 2).toUpperCase()}</Text>
    </View>
  )
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return (
    <View style={ui.seg} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)} style={[ui.segItem, on && ui.segOn]}>
            <Text style={[ui.segText, on && ui.segTextOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Checkbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} onPress={onToggle} hitSlop={8} style={ui.checkWrap}>
      <View style={[ui.check, checked && ui.checkOn]}>{checked ? <Text style={ui.checkMark}>✓</Text> : null}</View>
    </Pressable>
  )
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: color.hairline, marginVertical: space.md }} />
}

export function Notice({ children, icon }: PropsWithChildren<{ icon?: ReactNode }>) {
  return (
    <View style={ui.notice}>
      {icon}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

export const text = StyleSheet.create({
  eyebrow: { color: color.muted, fontSize: 12, letterSpacing: 1.6, fontWeight: weight.bold, textTransform: 'uppercase' },
  display: { color: color.text, fontSize: 44, lineHeight: 50, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  title: { color: color.text, fontSize: 30, lineHeight: 36, fontWeight: weight.bold },
  h2: { color: color.text, fontSize: 20, lineHeight: 26, fontWeight: weight.bold },
  body: { color: color.text, fontSize: 16, lineHeight: 23, fontWeight: weight.regular },
  muted: { color: color.muted, fontSize: 15, lineHeight: 21, fontWeight: weight.regular },
  small: { color: color.muted, fontSize: 13, lineHeight: 18, fontWeight: weight.regular },
  strong: { color: color.text, fontSize: 16, lineHeight: 22, fontWeight: weight.bold },
  num: { color: color.text, fontSize: 16, lineHeight: 22, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
  accent: { color: color.accent, fontSize: 16, lineHeight: 22, fontWeight: weight.bold, fontVariant: ['tabular-nums'] },
})

const btn = StyleSheet.create({
  base: { minHeight: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  primary: { backgroundColor: color.accent },
  secondary: { borderWidth: 1.5, borderColor: color.control, backgroundColor: 'transparent' },
  quiet: { minHeight: MIN_TAP, backgroundColor: 'transparent' },
  off: { opacity: 0.45 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  label: { fontSize: 17, fontWeight: weight.bold },
  labelPrimary: { color: color.accentInk },
  labelOther: { color: color.text },
})

const ui = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg },
  chip: { borderWidth: 1, borderColor: color.control, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, marginRight: 6, marginTop: 6 },
  chipStrong: { backgroundColor: color.accentSoft, borderColor: color.accent },
  chipText: { color: color.muted, fontSize: 12, fontWeight: weight.bold },
  chipTextStrong: { color: color.accent },
  seg: { flexDirection: 'row', backgroundColor: color.surface, borderRadius: radius.md, padding: 4, borderWidth: 1, borderColor: color.control },
  segItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segOn: { backgroundColor: color.surface2 },
  segText: { color: color.muted, fontSize: 15, fontWeight: weight.bold },
  segTextOn: { color: color.text },
  checkWrap: { width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: color.control, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: color.accent, borderColor: color.accent },
  checkMark: { color: color.accentInk, fontWeight: weight.bold, fontSize: 15, lineHeight: 18 },
  notice: { flexDirection: 'row', gap: space.md, backgroundColor: color.surface2, borderRadius: radius.md, padding: space.md },
})
