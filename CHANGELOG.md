# Changelog

## 0.2.1 (versionCode 5), 12 Dec 2026

**Fix: 0.2.0 closed straight away on launch.** The release build's code shrinker (R8, full mode) removed the constructor
of WorkManager's internal database class (`androidx.work.impl.WorkDatabase_Impl`), which Room creates by reflection.
WorkManager came in with 0.2.0's background alerts (expo-background-task) and starts with the app process, so Android
killed the app before the first screen on every launch (`NoSuchMethodException: WorkDatabase_Impl.<init>`). Room 2.6's own
keep rule names the class but not its constructor, which full-mode R8 no longer keeps implicitly.
- `plugins/with-proguard-keeps.js` now keeps Room database constructors and WorkManager worker / input-merger / startup
  initializer constructors; `plugins/with-proguard-keeps.test.ts` guards the rules.
- Alerts can no longer block launch: the background task is defined after the app entry inside a try (`index.js`,
  `defineWatchTask()`), `initForeground()` swallows native errors, and notification taps use a guarded listener instead of
  `useLastNotificationResponse` (`features/alerts/startup-guards.test.ts`).
- Reproduced on an Android 14 emulator (crash on upgrade from 0.1.2); 0.2.1 verified to open there.

## 0.2.0 (versionCode 4), 12 Dec 2026

**Needs a look vs by design.** The wallet headline no longer reads as "100% exposed" for a wallet of regulated stablecoins.
Known issuers (Circle, Paxos, Tether, xStocks, Solana Mobile for the Seeker Genesis Token and other well-known mints) are shown
apart, quietly, as *by design*. The big number is what needs a look: tokens whose powers sit with keys nobody can name, plus
spending approvals you can revoke. When those tokens have no price, the number says so ("1 token") instead of "$0".
Every token and approval has a one-line verdict (`core/verdict.ts`), and the Issuers tab is grouped: Needs a look / By design / No issuer controls.
The old split by power is one tap away ("Show by power").

**Deeper CoinGecko use.**
- Pool liquidity (`total_reserve_in_usd`) and 24 h volume from the same `tokens/multi` call; "Could you get out?" grades each holding deep / thin / no exit (`core/exit.ts`).
- "Cross-check with CoinGecko" fetches `/tokens/{mint}/info` on tap (cached 6 h) and compares CoinGecko's mint/freeze flags with the chain; mismatches are flagged and the chain wins. GT score, verified, holders and top-10 share are shown (`core/token-info.ts`).
- 429s are retried with backoff (Retry-After honoured up to 10 s); the last prices are cached on the phone and shown with "Prices as of HH:MM". Still no API key in the APK.

**Phone-native.**
- Share card: an image of the result through the Android share sheet; the wallet address is left out unless you tick the box.
- Alerts: watch up to 3 wallets (bell icon); an opt-in background check about every hour (expo-background-task / WorkManager) sends a local notification when a new approval or issuer power appears. Tapping it opens the wallet. Settings has the switch, the list, "Check now" and a test alert. No server, no push service.

**Judge path.** A first-launch "Try the signing flow" card (also in Settings) opens a six-step devnet walkthrough: switch to devnet, wallet on devnet, connect, free devnet SOL (live balance), create a test approval, revoke it.

**Fixes from the S23 test of 0.1.2.**
- The result screen's explorer button is now "Open in Explorer" on both create and revoke, and button labels no longer truncate.
- Devnet values are labelled "devnet · not real money" on the wallet screen and the share card.
- Wrapped SOL is labelled "wSOL" (CoinGecko calls it "SOL"); SOL and wSOL use the same price (tested).
- The connected wallet's name (e.g. Solflare) is shown in Settings when the wallet reports it.

**Permissions.** Adds `POST_NOTIFICATIONS` (asked only when you turn alerts on) and WorkManager's `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`,
`ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`. Firebase push, install-referrer and launcher-badge permissions pulled in by expo-notifications are blocked.

**Also.** README "For judges" section, docs/DEMO.md with a ≤3 min script, an original lo-fi track and video build scripts, and a Solana dApp Store listing kit in `dapp-store/` (not published).

## 0.1.2 (versionCode 3), 12 Dec 2026

Fixes "The wallet returned a different transaction from the one you reviewed" (`tx-changed`), seen on a Galaxy S23 on devnet
after the wallet had connected and signed.

**Root cause.** 0.1.1 required the wallet's signed message to be byte-identical to the one we built. Wallets such as Phantom
and Solflare routinely rewrite a transaction before signing: they add ComputeBudget instructions (compute limit, priority
fee), add Lighthouse assertion instructions (Phantom's runtime safety checks), swap the blockhash or re-serialise the
message. An honest wallet therefore always failed our check. (The exact change on the S23 was not captured by 0.1.1; 0.1.2's
"Copy debug info" now lists it.)

**Signing check, now semantic** (`core/signed-check.ts`). The signed transaction is decoded and accepted only if:
- the fee payer is the connected wallet and the only signer, and its Ed25519 signature is valid over the returned message
  (pure-JS verifier, `core/ed25519.ts`, tested against RFC 8032 vectors and Node's crypto);
- every instruction we built is present, in order, with the same program, accounts, signer flags and data;
- anything extra comes only from the ComputeBudget program (limit, price, heap, loaded-data size) or the Lighthouse program
  (`L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95`, same address on mainnet and devnet);
- any priority fee the wallet added is at most 0.001 SOL;
- no lookup tables and no account that no instruction uses.
Anything else (an unknown program, a changed approve amount or delegate, a swapped fee payer, an extra signer, a fee above
the cap) is refused and nothing is sent.

**Final simulation before sending.** The exact signed bytes (the wallet's own blockhash, signature verified by the node)
are simulated; for revokes the approvals must be gone and token balances unchanged, and your SOL may go down only by what
the step needs plus the network fee. Then the raw bytes are sent. A failure shows the real error and nothing is spent.

**You are told.** If the wallet changed the transaction, the result screen says so ("Your wallet added: a priority fee of
… SOL, a runtime safety check (Lighthouse), a fresh blockhash").

**Debug info.** "Copy debug info" now includes the signed-transaction check (which instructions the wallet added, priority
fee, blockhash, signature, and why a change was refused) and a wallet name when the wallet's host is recognised, or "not
reported by the wallet". Never keys, tokens or signed bytes.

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
