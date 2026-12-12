// Release-build guard: the R8 rules that keep 0.2.0's launch crash from coming back (see CHANGELOG 0.2.1).
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { RULES } = require('./with-proguard-keeps.js') as { RULES: string }

describe('with-proguard-keeps', () => {
  it("keeps Room database constructors (WorkManager's database is created by reflection at app start)", () => {
    expect(RULES).toContain('-keep class * extends androidx.room.RoomDatabase { <init>(); }')
    expect(RULES).toContain('-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }')
  })
  it('keeps WorkManager worker and input-merger constructors', () => {
    expect(RULES).toMatch(/extends androidx\.work\.ListenableWorker \{ public <init>\(android\.content\.Context, androidx\.work\.WorkerParameters\); \}/)
    expect(RULES).toContain('extends androidx.work.InputMerger { public <init>(); }')
  })
  it('still keeps the wallet adapter classes', () => {
    expect(RULES).toContain('-keep class com.solana.mobilewalletadapter.** { *; }')
  })
})
