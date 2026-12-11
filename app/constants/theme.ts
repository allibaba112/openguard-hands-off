// Hands Off design tokens. Neutrals (navy ink + cream) plus ONE accent (OpenGuard amber).
// Two font weights only: 400 and 700. Control borders meet 3:1 against their surface (WCAG 2.2 1.4.11).
import { Platform } from 'react-native'

export const color = {
  bg: '#0B1020',
  surface: '#131A33',
  surface2: '#1B2445',
  hairline: '#27315A', // decorative separators only
  control: '#6B78A8', // control borders: 3.9:1 on surface
  text: '#F3EBDD',
  muted: '#AEB5CC',
  faint: '#7F88A8',
  accent: '#E8B86D',
  accentInk: '#1A1206',
  accentSoft: 'rgba(232,184,109,0.14)',
} as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const
export const weight = { regular: '400', bold: '700' } as const
export const mono = Platform.select({ android: 'monospace', ios: 'Menlo', default: 'monospace' })
export const MIN_TAP = 48
