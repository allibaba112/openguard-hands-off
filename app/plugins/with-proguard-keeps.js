// Expo config plugin: extra R8 keep rules for release builds (minify is on, R8 full mode).
// The Seeker Connect / Mobile Wallet Adapter Android libraries ship no consumer ProGuard rules.
// They use no reflection today (checked in 0.1.1), so obfuscation is not known to break them, but
// keeping their names costs ~100 KB and makes wallet stack traces in debug reports readable.
//
// 0.2.1: Room 2.6.x ships "-keep class * extends androidx.room.RoomDatabase" with no member list. Under R8 full mode
// that keeps the class but strips its no-arg constructor, and Room creates WorkManager's database
// (androidx.work.impl.WorkDatabase_Impl) by reflection. WorkManager starts at process launch (androidx.startup), so
// 0.2.0 crashed before the first screen. Keep those constructors explicitly.
const fs = require('fs')
const path = require('path')
const { withDangerousMod } = require('expo/config-plugins')

const MARK = '# --- hands-off keeps (plugins/with-proguard-keeps.js) ---'
const RULES = `
${MARK}
-keep class com.solana.mobilewalletadapter.** { *; }
-keep class com.solanamobile.seekerconnect.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.margelo.nitro.** { *; }
-dontwarn com.solana.mobilewalletadapter.**
-dontwarn com.solanamobile.seekerconnect.**
# Room / WorkManager (expo-background-task): classes created by reflection at app start
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keepclassmembers class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }
-keepclassmembers class * extends androidx.work.InputMerger { public <init>(); }
-keepclassmembers class * extends androidx.startup.Initializer { public <init>(); }
`

function withProguardKeeps(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro')
      const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
      if (!cur.includes(MARK)) fs.writeFileSync(file, cur + RULES)
      return cfg
    },
  ])
}

module.exports = withProguardKeeps
module.exports.RULES = RULES
