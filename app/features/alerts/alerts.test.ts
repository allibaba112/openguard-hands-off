import { describe, expect, it } from 'vitest'
import { alertFor, MAX_WATCHED } from '@/core/alerts'
import { clock } from '@/core/format'
import { addr } from '@/core/test-helpers'
import { diff } from '@/features/data/changes'
import { trimEntries } from '@/features/data/cg-cache'
import { sanitizeWatch, toggleWatched } from './watch-store'

const A = addr(60)

describe('alerts from snapshot diffs', () => {
  it('alerts on a new approval or a new issuer key only', () => {
    const prev = { approvals: ['acc1:sp1'], keys: ['k1:freeze'], at: 1 }
    const newApproval = diff(prev, { approvals: ['acc1:sp1', 'acc2:sp2'], keys: ['k1:freeze'], at: 2 })
    expect(alertFor(newApproval, A, 'mainnet')!.title).toBe('Someone new can spend your tokens')
    const newKey = diff(prev, { approvals: ['acc1:sp1'], keys: ['k1:freeze', 'k2:seize'], at: 2 })
    expect(alertFor(newKey, A, 'devnet')!.body).toMatch(/1 new issuer power on .+ \(devnet\)/)
    const gone = diff(prev, { approvals: [], keys: ['k1:freeze'], at: 2 })
    expect(gone!.goneApprovals).toBe(1)
    expect(alertFor(gone, A, 'mainnet')).toBeNull() // a revoke is good news; no push
    expect(alertFor(diff(prev, { ...prev, at: 2 }), A, 'mainnet')).toBeNull()
    expect(alertFor(diff(null, prev), A, 'mainnet')).toBeNull() // first check: nothing to compare
  })
  it('never puts the full address in the notification', () => {
    const a = alertFor({ newApprovals: 2, goneApprovals: 0, newKeys: 1 }, A, 'mainnet')!
    expect(a.body).not.toContain(A)
    expect(a.body).toMatch(/2 new spending approvals and 1 new issuer power/)
  })
})

describe('watch list', () => {
  it('sanitizes stored state', () => {
    const s = sanitizeWatch({
      enabled: 'yes',
      wallets: [
        { address: A, cluster: 'mainnet' },
        { address: 'bad', cluster: 'mainnet' },
        { address: A, cluster: 'localnet' },
      ],
      lastRun: 'x',
    })
    expect(s).toEqual({ enabled: false, wallets: [{ address: A, cluster: 'mainnet' }], lastRun: null })
    expect(sanitizeWatch(null).wallets).toEqual([])
  })
  it('toggles and caps the list', () => {
    let s = sanitizeWatch({ enabled: true, wallets: [] })
    for (let i = 0; i < MAX_WATCHED; i++)
      s = { ...s, wallets: toggleWatched(s, { address: addr(70 + i), cluster: 'mainnet' })! }
    expect(s.wallets).toHaveLength(MAX_WATCHED)
    expect(toggleWatched(s, { address: addr(80), cluster: 'mainnet' })).toBeNull()
    expect(toggleWatched(s, { address: addr(70), cluster: 'mainnet' })).toHaveLength(MAX_WATCHED - 1)
    expect(toggleWatched(s, { address: addr(70), cluster: 'devnet' })).toBeNull() // different network counts as new
  })
})

describe('cache and time helpers', () => {
  it('keeps only the newest cache entries', () => {
    const m = { a: { t: 1, at: 1 }, b: { t: 2, at: 3 }, c: { t: 3, at: 2 }, bad: null as never }
    expect(Object.keys(trimEntries(m, 2)).sort()).toEqual(['b', 'c'])
    expect(Object.keys(trimEntries(m, 10)).sort()).toEqual(['a', 'b', 'c'])
  })
  it('formats price times', () => {
    const now = new Date(2026, 11, 12, 9, 30).getTime()
    expect(clock(new Date(2026, 11, 12, 3, 5).getTime(), now)).toBe('03:05')
    expect(clock(new Date(2026, 11, 11, 23, 59).getTime(), now)).toBe('11 Dec 23:59')
    expect(clock(null, now)).toBe('—')
  })
})
