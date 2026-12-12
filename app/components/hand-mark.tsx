import Svg, { Rect } from 'react-native-svg'
import { color } from '@/constants/theme'

/** Brand mark: the "hands off" palm with one amber finger (same geometry as the app icon). */
export function HandMark({ size = 56 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="160 120 640 680"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect x={305} y={195} width={96} height={330} rx={48} fill={color.text} />
      <Rect x={432} y={130} width={96} height={395} rx={48} fill={color.accent} />
      <Rect x={559} y={156} width={96} height={370} rx={48} fill={color.text} />
      <Rect x={686} y={233} width={96} height={293} rx={48} fill={color.text} />
      <Rect x={305} y={498} width={477} height={282} rx={100} fill={color.text} />
      <Rect x={165} y={525} width={170} height={96} rx={48} fill={color.text} />
    </Svg>
  )
}
