// Background wallet check: Android WorkManager through expo-background-task. Defined at startup (index.js) so the
// headless JS runtime can find it. Free and on-device: no push service, no server.
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { CHECK_INTERVAL_MIN } from '@/core/alerts'
import { runWatchCheck } from './check'
import { notify } from './notify'

export const WATCH_TASK = 'hands-off-watch'

/** Define the background task once. Never throws: a failure here only turns alerts off, it must not block launch. */
export function defineWatchTask(): boolean {
  try {
    if (!TaskManager.isTaskDefined(WATCH_TASK)) {
      TaskManager.defineTask(WATCH_TASK, async () => {
        try {
          await runWatchCheck(notify)
          return BackgroundTask.BackgroundTaskResult.Success
        } catch {
          return BackgroundTask.BackgroundTaskResult.Failed
        }
      })
    }
    return true
  } catch {
    return false
  }
}

defineWatchTask()

export async function setBackgroundChecks(on: boolean): Promise<boolean> {
  const registered = await TaskManager.isTaskRegisteredAsync(WATCH_TASK)
  if (on && !registered) {
    const status = await BackgroundTask.getStatusAsync()
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false
    await BackgroundTask.registerTaskAsync(WATCH_TASK, { minimumInterval: CHECK_INTERVAL_MIN })
  }
  if (!on && registered) await BackgroundTask.unregisterTaskAsync(WATCH_TASK)
  return true
}
