// Render a view to a PNG and open the Android share sheet. The image is written to the app's cache folder.
import * as Sharing from 'expo-sharing'
import type { ComponentRef, RefObject } from 'react'
import type { View } from 'react-native'
import { captureRef } from 'react-native-view-shot'

export async function shareViewAsImage(ref: RefObject<ComponentRef<typeof View> | null>): Promise<boolean> {
  if (!ref.current) return false
  if (!(await Sharing.isAvailableAsync())) return false
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' })
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your Hands Off check', UTI: 'public.png' })
  return true
}
