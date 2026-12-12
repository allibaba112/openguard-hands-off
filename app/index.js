import './polyfill'
import 'expo-router/entry'

// Background wallet check (opt-in alerts). Defined at startup so the headless JS runtime can find the task, but it
// must never stop the app from opening: if the native task modules fail to load, alerts are off and the app runs.
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('./features/alerts/background')
} catch (e) {
  console.warn('Hands Off: background alerts unavailable', e)
}
