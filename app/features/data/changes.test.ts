import { describe, expect, it } from 'vitest'
import { diff, type Snapshot } from './changes'

const s = (approvals: string[], keys: string[] = []): Snapshot => ({ approvals, keys, at: 1 })
describe('changes since last check', () => {
  it('first check has nothing to compare', () => expect(diff(null, s(['a']))).toBeNull())
  it('no change returns null', () => expect(diff(s(['a'], ['k:freeze']), s(['a'], ['k:freeze']))).toBeNull())
  it('counts new and removed approvals and new issuer keys', () => {
    expect(diff(s(['a', 'b'], ['k:freeze']), s(['b', 'c'], ['k:freeze', 'k2:seize']))).toEqual({
      newApprovals: 1,
      goneApprovals: 1,
      newKeys: 1,
      since: 1,
    })
  })
})
