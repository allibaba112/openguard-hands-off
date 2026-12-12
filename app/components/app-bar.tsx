import { router } from 'expo-router'
import { ReactNode } from 'react'
import { View } from 'react-native'
import { IconButton, Row, T } from '@/components/ui/primitives'
import { APP_BAR, space } from '@/constants/theme'

/** Top app bar: back (or close), title + optional subtitle, trailing actions. 56dp, below the status bar. */
export function AppBar({
  title,
  subtitle,
  actions,
  close,
  onBack,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  close?: boolean
  onBack?: () => void
}) {
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))
  return (
    <Row style={{ minHeight: APP_BAR, paddingHorizontal: space.xs, gap: space.xs }}>
      <IconButton
        name={close ? 'close' : 'back'}
        label={close ? 'Close' : 'Back'}
        onPress={back}
        testID="app-bar-back"
      />
      <View style={{ flex: 1, minWidth: 0, paddingVertical: space.xs }}>
        <T variant="h2" numberOfLines={1}>
          {title}
        </T>
        {typeof subtitle === 'string' ? (
          <T variant="small" numberOfLines={1}>
            {subtitle}
          </T>
        ) : (
          subtitle
        )}
      </View>
      {actions ? <Row>{actions}</Row> : null}
    </Row>
  )
}
