// Hands Off design tokens. Neutrals (navy ink + cream) plus ONE accent (OpenGuard amber).
// Two font weights only: 400 and 700. Control borders meet 3:1 against their surface (WCAG 2.2 1.4.11).
// Sizes are in dp. Android scales text by the user's font size setting (Samsung ships above 1.0 on
// some models), so every text style carries a cap on how far it may grow (`maxScale`).
import { Platform } from 'react-native'

export const color = {
  bg: '#0B1020',
  bar: '#0E1428', // app bar and bottom action bar: one step above the page
  surface: '#131A33',
  surface2: '#1B2445',
  pressed: '#222C52',
  hairline: '#27315A', // decorative separators only
  control: '#6B78A8', // control borders: 3.9:1 on surface
  text: '#F3EBDD',
  muted: '#AEB5CC',
  faint: '#8A93B2',
  accent: '#E8B86D',
  accentInk: '#1A1206',
  accentSoft: 'rgba(232,184,109,0.14)',
  scrim: 'rgba(5,8,18,0.72)',
} as const

/** 4dp grid. `gutter` is the screen edge margin on compact phones (Material 3: 16dp). */
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, gutter: 16 } as const
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const
export const weight = { regular: '400', bold: '700' } as const
export const mono = Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' })
export const MIN_TAP = 48
export const APP_BAR = 56
