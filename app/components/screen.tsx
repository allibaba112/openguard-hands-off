import { PropsWithChildren, ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native'
import { useInsets } from '@/components/ui/insets'
import { color, space } from '@/constants/theme'

/**
 * Edge-to-edge screen (Android 15+ draws behind the system bars):
 * - `header` is a sticky app bar that starts below the status bar / punch-hole cutout;
 * - content scrolls, with pull-to-refresh when `onRefresh` is given;
 * - `footer` is a sticky bottom action bar padded clear of the gesture or 3-button nav bar;
 * - the keyboard pushes the footer up instead of covering inputs.
 */
export function Screen({
  children,
  header,
  footer,
  refreshing,
  onRefresh,
}: PropsWithChildren<{ header?: ReactNode; footer?: ReactNode; refreshing?: boolean; onRefresh?: () => void }>) {
  const insets = useInsets()
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View
        style={{
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          backgroundColor: header ? color.bar : color.bg,
        }}
      >
        {header}
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: space.gutter + Math.max(insets.left, insets.right),
            paddingTop: header ? space.lg : space.sm,
            paddingBottom: footer ? space.xl : insets.bottom + space.xl,
            alignItems: 'center',
          }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={onRefresh}
                tintColor={color.accent}
                colors={[color.accentInk]}
                progressBackgroundColor={color.accent}
              />
            ) : undefined
          }
        >
          <View style={{ width: '100%', maxWidth: 560, gap: space.lg }}>{children}</View>
        </ScrollView>
        {footer ? (
          <View
            style={{
              paddingHorizontal: space.gutter,
              paddingTop: space.md,
              paddingBottom: insets.bottom + space.md,
              backgroundColor: color.bar,
              borderTopWidth: 1,
              borderTopColor: color.hairline,
              alignItems: 'center',
            }}
          >
            <View style={{ width: '100%', maxWidth: 560, gap: space.sm }}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  )
}
