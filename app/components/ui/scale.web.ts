// WEB TEST HARNESS ONLY: emulate Android's font scale so screenshots show what fontScale 1.3 does.
const h = (globalThis as unknown as { __HANDS_OFF_HARNESS__?: { fontScale?: number } }).__HANDS_OFF_HARNESS__
export const emulatedFontScale =
  typeof h?.fontScale === 'number' && h.fontScale > 0 && h.fontScale <= 2 ? h.fontScale : 1
