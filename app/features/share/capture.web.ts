// Web test harness: no share sheet.
import type { ComponentRef, RefObject } from 'react'
import type { View } from 'react-native'
export async function shareViewAsImage(_ref: RefObject<ComponentRef<typeof View> | null>): Promise<boolean> {
  return false
}
