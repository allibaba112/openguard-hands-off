import Clipboard from '@react-native-clipboard/clipboard'
import * as Haptics from 'expo-haptics'
import { View } from 'react-native'
import { Icon } from '@/components/ui/icon'
import { Button, Card, Chip, Row, T } from '@/components/ui/primitives'
import { useToast } from '@/components/ui/toast'
import { color, space } from '@/constants/theme'
import type { AppErrorInfo } from '@/core/errors'
import { useDebugInfo } from '@/features/debug/use-debug-info'

/** The real error (message + code), what to do about it, and "Copy debug info" for support. */
export function ErrorPanel({
  title,
  error,
  onRetry,
  retryLabel = 'Try again',
}: {
  title: string
  error: AppErrorInfo
  onRetry?: () => void
  retryLabel?: string
}) {
  const debug = useDebugInfo()
  const toast = useToast()
  return (
    <Card style={{ gap: space.md, borderWidth: 1, borderColor: color.accent }}>
      <Row style={{ gap: space.sm, alignItems: 'flex-start' }}>
        <Icon name="alert" color={color.accent} />
        <View style={{ flex: 1, gap: space.xs }}>
          <T variant="strong">{title}</T>
          <T variant="body" selectable testID="error-message">
            {error.message}
          </T>
        </View>
      </Row>
      {error.hint ? <T variant="muted">{error.hint}</T> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label={`Code ${error.code}`} />
        {error.stage ? <Chip label={`Step: ${error.stage}`} /> : null}
      </Row>
      {onRetry ? <Button title={retryLabel} onPress={onRetry} icon="refresh" /> : null}
      <Button
        kind="secondary"
        icon="copy"
        title="Copy debug info"
        testID="copy-debug"
        onPress={() => {
          Clipboard.setString(debug(error))
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
          toast('Debug info copied')
        }}
      />
      <T variant="small">
        Debug info has the app version, network, wallet app and this error. It never includes keys or your seed phrase.
      </T>
    </Card>
  )
}
