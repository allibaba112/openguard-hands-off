// 0.2.1: alerts are optional; nothing in them may stop the app from opening.
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.resetModules()
  vi.doUnmock('expo-task-manager')
  vi.doUnmock('expo-background-task')
  vi.doUnmock('expo-notifications')
})

const addr = 'So11111111111111111111111111111111111111112'

describe('background task definition', () => {
  it('does not throw at import when the native task module fails', async () => {
    vi.doMock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 1, Failed: 2 } }))
    vi.doMock('expo-task-manager', () => ({
      isTaskDefined: () => {
        throw new Error('native module missing')
      },
      defineTask: vi.fn(),
    }))
    vi.doMock('expo-notifications', () => ({}))
    const m = await import('./background')
    expect(m.defineWatchTask()).toBe(false)
  })

  it('defines the task once when the module works', async () => {
    const defined = new Set<string>()
    const defineTask = vi.fn((n: string) => defined.add(n))
    vi.doMock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 1, Failed: 2 } }))
    vi.doMock('expo-task-manager', () => ({ isTaskDefined: (n: string) => defined.has(n), defineTask }))
    vi.doMock('expo-notifications', () => ({}))
    const m = await import('./background')
    expect(m.defineWatchTask()).toBe(true)
    expect(defineTask).toHaveBeenCalledTimes(1)
  })
})

describe('foreground notifications', () => {
  it('initForeground swallows a native failure', async () => {
    vi.doMock('expo-notifications', () => ({
      setNotificationHandler: () => {
        throw new Error('boom')
      },
    }))
    const { initForeground } = await import('./notify')
    expect(() => initForeground()).not.toThrow()
  })
})

describe('notification taps', () => {
  it('opens only our own well-formed taps', async () => {
    vi.doMock('expo-notifications', () => ({}))
    const { tapTarget } = await import('./taps')
    expect(tapTarget({ address: addr, cluster: 'devnet' })).toEqual({ address: addr, cluster: 'devnet' })
    expect(tapTarget({ address: addr, cluster: 'localnet' })).toBeNull()
    expect(tapTarget({ address: 'nope', cluster: 'mainnet' })).toBeNull()
    expect(tapTarget(null)).toBeNull()
    expect(tapTarget('x')).toBeNull()
  })
})
