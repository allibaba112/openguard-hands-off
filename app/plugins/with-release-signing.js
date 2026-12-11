// Expo config plugin: sign release builds with an upload keystore kept OUTSIDE the repo.
// Reads HANDS_OFF_KEYSTORE_PROPERTIES (path to a .properties file with storeFile, storePassword, keyAlias, keyPassword).
// Without it, release builds fall back to the debug key (fine for local testing, NOT for distribution).
const { withAppBuildGradle } = require('expo/config-plugins')

const SNIPPET = `
// --- hands-off release signing (from plugins/with-release-signing.js) ---
def handsOffKeystoreProps = System.getenv("HANDS_OFF_KEYSTORE_PROPERTIES")
def handsOffSigning = null
if (handsOffKeystoreProps != null && new File(handsOffKeystoreProps).exists()) {
    def p = new Properties()
    new File(handsOffKeystoreProps).withInputStream { p.load(it) }
    handsOffSigning = p
}
android {
    signingConfigs {
        if (handsOffSigning != null) {
            handsOffRelease {
                storeFile file(handsOffSigning['storeFile'])
                storePassword handsOffSigning['storePassword']
                keyAlias handsOffSigning['keyAlias']
                keyPassword handsOffSigning['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            if (handsOffSigning != null) {
                signingConfig signingConfigs.handsOffRelease
            }
        }
    }
}
`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes('hands-off release signing')) c.modResults.contents += SNIPPET
    return c
  })
}
