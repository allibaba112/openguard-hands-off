// Hands Off icon set: 24dp grid, 2dp rounded strokes, drawn for this app (no icon font, no emoji glyphs,
// which render differently per Android vendor font).
import Svg, { Circle, Path } from 'react-native-svg'
import { color as C } from '@/constants/theme'

export type IconName =
  | 'back'
  | 'close'
  | 'settings'
  | 'copy'
  | 'check'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-right'
  | 'external'
  | 'alert'
  | 'info'
  | 'wallet'
  | 'eye'
  | 'paste'
  | 'shield'
  | 'refresh'
  | 'share'
  | 'bell'
  | 'bell-on'
  | 'play'

const P: Record<IconName, string> = {
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  check: 'M5 12.5l4.5 4.5L19 7',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-up': 'M6 15l6-6 6 6',
  'chevron-right': 'M9 6l6 6-6 6',
  external: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  alert: 'M12 4l9 16H3zM12 10v4M12 17.5v.01',
  info: 'M12 11v6M12 7.5v.01',
  wallet: 'M4 7h14a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13h1',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z',
  paste: 'M9 4h6v3H9zM7 5.5H5V20h14V5.5h-2',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  refresh: 'M19 8a7.5 7.5 0 10.5 6M19 3.5V8h-4.5',
  share: 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7',
  bell: 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4',
  'bell-on': 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4M3 9a9 9 0 012.5-5M21 9a9 9 0 00-2.5-5',
  play: 'M8 5.5v13l10.5-6.5z',
}

export function Icon({ name, size = 24, color = C.text }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={P[name]} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {name === 'info' ? <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} /> : null}
      {name === 'eye' ? <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={2} /> : null}
    </Svg>
  )
}
