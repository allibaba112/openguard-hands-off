# Changelog

## 0.1.1 (versionCode 2), 12 Dec 2026

Fixes "signing doesn't work" on a Galaxy S23 with Phantom or Solflare on devnet, and a native mobile UI pass.

**Signing**
- Wallet authorization is now per network. The Seeker Connect SDK keeps one cached authorization and replays its token
  whatever network the app is set to. Connecting on mainnet (the default) and then switching to devnet sent a
  mainnet token with devnet requests, which wallets refuse ("network mismatch" in Solflare, a decline in Phantom).
  Hands Off now forgets an authorization for another network and asks you to connect again.
- "Create a test approval" checks your SOL balance first and says plainly when you need devnet SOL (with the amount and
  the faucet), instead of a failed simulation and a greyed-out button.
- The transaction is rebuilt with a fresh blockhash (and re-checked and re-simulated) if the review is more than 15 s old
  when you tap Sign (was 40 s), so it doesn't expire while you approve in the wallet.
- Errors show the real message and code, what to do next, and **Copy debug info** (app version, network, wallet app,
  sign route, step, error; never keys or the seed phrase). Also in Settings → Support.
- Network rejections (simulate/send) are no longer retried on other RPCs or cut to 80 characters; program logs are kept.
- "Sent, not confirmed yet" if confirmation takes over 45 s, instead of claiming success.
- The connect sheet's app link now points to a site that resolves (allibaba.pages.dev).
- Pure-JS SHA-256 for account address derivation (no reliance on `crypto.subtle` under Hermes).
- R8 keep rules for the wallet libraries (readable stack traces; no known breakage before).

**Mobile UI**
- Edge-to-edge with real safe areas (status bar, punch-hole, gesture bar); sticky app bar and bottom action bar.
- 48 dp touch targets, font-scale caps per text style (checked at 1.0 and 1.3), no clipped text at 360 and 412 dp.
- Addresses are short with tap-to-expand and copy; vector icons; tabs with counts; skeleton loading;
  pull-to-refresh; haptics; Android back is blocked only while the wallet is signing.

## 0.1.0 (versionCode 1), 12 Dec 2026

First test build.
