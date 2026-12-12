// Web test harness: no background work.
export const WATCH_TASK = 'hands-off-watch'
export async function setBackgroundChecks(_on: boolean): Promise<boolean> {
  return false
}
