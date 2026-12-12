// Expo config plugin: extra R8 keep rules for release builds (minify is on).
// The Seeker Connect / Mobile Wallet Adapter Android libraries ship no consumer ProGuard rules.
// They use no reflection today (checked in 0.1.1), so obfuscation is not known to break them, but
// keeping their names costs ~100 KB and makes wallet stack traces in debug reports readable.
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
`

module.exports = function withProguardKeeps(config) {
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
