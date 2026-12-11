import { PropsWithChildren, ReactNode } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { color, space } from '@/constants/theme'

/** Mobile-first screen: 20px gutters, max 560px content width so tablets/landscape stay readable. */
export function Screen({
  children,
  footer,
  refreshing,
  onRefresh,
}: PropsWithChildren<{ footer?: ReactNode; refreshing?: boolean; onRefresh?: () => void }>) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: space.xl - 4, paddingBottom: space.xxl, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={color.accent} colors={[color.accent]} progressBackgroundColor={color.surface} /> : undefined}
      >
        <View style={{ width: '100%', maxWidth: 560, gap: space.lg }}>{children}</View>
      </ScrollView>
      {footer ? <View style={{ paddingHorizontal: space.xl - 4, paddingBottom: space.md, paddingTop: space.sm, alignItems: 'center', borderTopWidth: 1, borderTopColor: color.hairline, backgroundColor: color.bg }}><View style={{ width: '100%', maxWidth: 560 }}>{footer}</View></View> : null}
    </SafeAreaView>
  )
}
