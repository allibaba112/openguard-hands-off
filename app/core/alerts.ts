// Which on-device notification (if any) a change between two checks deserves. Pure, tested.
// Only things that newly let someone else touch your tokens are worth interrupting you for:
// a new spending approval, or a new issuer power / key over something you hold. Gone approvals are good news
// and are shown in the app, not pushed.
import { shortAddress } from './format'

export interface ChangeCounts {
  newApprovals: number
  goneApprovals: number
  newKeys: number
}

export interface AlertText {
  title: string
  body: string
}

export function alertFor(c: ChangeCounts | null, address: string, cluster: string): AlertText | null {
  if (!c || (c.newApprovals <= 0 && c.newKeys <= 0)) return null
  const where = shortAddress(address) + (cluster === 'mainnet' ? '' : ' (' + cluster + ')')
  const parts: string[] = []
  if (c.newApprovals > 0) parts.push(c.newApprovals + ' new spending approval' + (c.newApprovals === 1 ? '' : 's'))
  if (c.newKeys > 0) parts.push(c.newKeys + ' new issuer power' + (c.newKeys === 1 ? '' : 's'))
  const title = c.newApprovals > 0 ? 'Someone new can spend your tokens' : 'An issuer gained a new power'
  return { title, body: parts.join(' and ') + ' on ' + where + '. Open Hands Off to review.' }
}

/** Minimum minutes between background checks (Android WorkManager floor is 15). */
export const CHECK_INTERVAL_MIN = 60
export const MAX_WATCHED = 3
