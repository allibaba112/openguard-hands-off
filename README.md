# Hands Off

**Who else can touch the tokens in your Solana wallet, in dollars, with one tap to take back what you can.**

Hands Off is a native Android app for Solana Seeker (and any Android phone with a Solana wallet) by
[OpenGuard Labs](https://allibaba.pages.dev). It shows a single number: how much of your wallet other
people can freeze, take, pause or spend. Then it shows who: every key, what it controls, and what that is
worth at CoinGecko prices. Spending approvals you gave apps can be revoked in one signed transaction from your own wallet.

## For judges: try it in 60 seconds

**Install.** Download `hands-off-0.2.1.apk` from the [Hands Off 0.2.1 release](https://github.com/allibaba112/openguard-hands-off/releases/tag/v0.2.1) ([direct download](https://github.com/allibaba112/openguard-hands-off/releases/download/v0.2.1/hands-off-0.2.1.apk)) and open it on an Android phone or a Seeker (allow "install unknown apps" for your browser). If you already have an earlier Hands Off build, install 0.2.1 straight over it; don't uninstall first. 0.2.1 fixes a crash on launch that affected the 0.2.0 release build.
SHA-256: `ae42e3e86702736ccee96c575cee99c6c3f73797ebc3e074faaf6d2cf1bff04f` (check with `sha256sum hands-off-0.2.1.apk`). Signing certificate SHA-256: `94503b9fd3a0a19136f03509decec3ddc722832ac24b5042f9c00e2475b1a613` (same key as every earlier release).

**Devnet and real money.** Checking any wallet is read-only and never asks you to sign. The guided walkthrough and the test approval run on Solana devnet, which uses free test SOL and no real money; devnet values are labelled "devnet · not real money". Revoking a real approval on mainnet only removes that approval and costs just the network fee.

**The 60-second path.**
1. Open Hands Off and tap **Try a public example wallet**. You see **Needs a look** at the top: what unknown keys and spending approvals could touch, separate from what known issuers (Paxos, xStocks, Tether, Circle) control by design. One Paxos key controls both PYUSD and USDG: open the **Keys** tab.
2. Tap any token: one verdict line, CoinGecko pool liquidity ("Could you get out?") and **Cross-check with CoinGecko**, which compares CoinGecko's security data with the chain and flags any disagreement.
3. Back on the first screen, tap **Start the walkthrough** (also in Settings). It switches to devnet, helps you get free devnet SOL, creates a real test approval from your own wallet, then revokes it. You see exactly what you sign, and if your wallet adds a priority fee or a safety check, Hands Off tells you.
4. Optional: the **share** icon makes an image of your result (no address unless you tick the box); the **bell** turns on hourly on-phone alerts for new approvals or issuer powers.

Pitch: *Other Seeker apps check a token before you buy it. Hands Off checks who can still touch what you already own.*

| Test approval created (Galaxy S23, devnet) | Approvals in the wallet | Revoked |
|---|---|---|
| <img src="docs/screens/device-s23/create-done.jpg" width="220" alt="Test approval created on a Galaxy S23"> | <img src="docs/screens/device-s23/wallet-approvals.jpg" width="220" alt="Wallet screen with the approval"> | <img src="docs/screens/device-s23/revoke-done.jpg" width="220" alt="Revoke done on a Galaxy S23"> |

| Needs a look vs by design | Walkthrough | Share card |
|---|---|---|
| <img src="docs/screens/0.2.0/02-split-headline-412x915.png" width="220" alt="Split headline"> | <img src="docs/screens/0.2.0/06-try-walkthrough-412x915.png" width="220" alt="Try the signing flow"> | <img src="docs/screens/0.2.0/05-share-card-412x915.png" width="220" alt="Share card"> |

The three device captures above are from a real Galaxy S23 on devnet. The other 0.2.0 images are the app's own screens rendered at phone size.

Links: [demo script](docs/DEMO.md) · [how it makes money](docs/MONEY.md) · [changelog](CHANGELOG.md) · [end-to-end tests](docs/E2E.md) · [Demo video (65 s, release asset)](https://github.com/allibaba112/openguard-hands-off/releases/download/v0.2.1/hands-off-demo-0.2.1.mp4)

> Status: hackathon build (Superteam × CoinGecko "Long Tail", Seeker track). Built in December 2026, inside the hackathon window (from 1 Dec 2026). Some detection code is reused from earlier OpenGuard Labs work done in the same window (issuer-powers registry, seizable-supply scanner).

| Headline | Issuer powers | Revoke, checked first |
|---|---|---|
| <img src="docs/screens/0.1.1/2-headline.png" width="240" alt="Headline exposure screen"> | <img src="docs/screens/0.1.1/3-approvals.png" width="240" alt="Approvals with two selected"> | <img src="docs/screens/0.1.1/4-review.png" width="240" alt="Review before signing"> |

More screens: [docs/screens](docs/screens). The screenshots are the app's own React Native screens, rendered through
react-native-web in headless Chrome at phone size (412 dp wide, with simulated status bar, punch-hole and gesture bar insets; `tools/ui-shots.mjs` also checks 360 dp and font scale 1.3). Signing with Mobile Wallet Adapter was tested on a Galaxy S23 and on an Android emulator; see [Testing](#testing).
Read-only screens use a real public mainnet wallet (`9x6Z…g3j`), picked only because it holds many issuer-controlled tokens. We don't know or imply who owns it.

## What it shows

1. **The headline: needs a look vs by design.** The big number is what *needs a look*: tokens whose issuer powers sit with keys
   we cannot name, plus spending approvals you can revoke. Controls that known issuers keep by design (regulated stablecoins such as
   USDC, PYUSD, USDG; xStocks; the Seeker Genesis Token) are shown separately and quietly, with the issuer's name, so a wallet full of
   stablecoins no longer reads as "100% exposed". Every token and approval gets a one-line verdict. **Show by power** still splits the
   total into *can be taken* (permanent delegate), *can be frozen*, *can be paused* and *approved to spend*, each holding counted once.
2. **Issuers.** Every token with what its issuer can do (seize, freeze, pause, transfer hook, transfer fee, mint, metadata, close and so on) and the key that holds each power.
3. **Keys.** Every key that can touch your tokens, ranked by dollars. One key often controls several tokens. For example, in the example wallet a single Paxos key can seize and freeze both PYUSD and USDG.
4. **Approvals.** Every SPL delegate on your token accounts: who the spender is (wallet, program, or no account on chain), how much they can spend, and what it's worth. Select approvals and revoke them in one transaction.
5. **Seeker-aware.** It recognises your Seeker Genesis Token (Token-2022 group member of `GT22s8…99Te`) and explains that its issuer controls are by design. SKR is priced and labelled.
6. **Changed since last check.** It snapshots the exposure on the phone and tells you when a new power or approval appears.
7. **Read-only mode.** Paste any address, no wallet needed.
8. **Could you get out?** Each token shows its CoinGecko pool liquidity and 24 h volume next to your exposure, and flags a thin or missing on-chain exit.
9. **Share card.** A clean image of your result for the Android share sheet. The wallet address is left out unless you tick the box.
10. **Alerts on the phone.** Watch up to 3 wallets; about once an hour (Android WorkManager) Hands Off checks them and sends a local notification when someone new can spend your tokens or an issuer gains a power. No server, no account, no paid push.
11. **Try the signing flow.** A guided devnet walkthrough for first-time users and judges: faucet, create a test approval, revoke it.

## How it's different

| | Hands Off | Web revokers (Sol Incinerator, Famous Fox revoker, Revoke.cash where it covers Solana) | Wallet built-ins (Phantom, Solflare) |
|---|---|---|---|
| Spending approvals (SPL delegates) | ✓ | ✓ | ✓ (varies) |
| **Issuer powers** (permanent delegate, freeze, pause, hooks…) | ✓ every holding | ✗ | ✗ |
| **Dollar exposure** at CoinGecko prices | ✓ headline + per key | ✗ | ✗ |
| **Key map** (one key → many tokens) | ✓ | ✗ | ✗ |
| On-phone byte-level check that the transaction is revoke-only | ✓ | relies on the wallet preview | n/a |
| Simulation must prove "delegate removed, balances unchanged" before you can sign | ✓ | relies on the wallet preview | varies |
| Native Seeker app, MWA / Seed Vault signing | ✓ | browser | ✓ |
| Fees on revoke | network fee only | some charge per batch | network fee only |

Revoking only fixes approvals. Issuer powers can't be revoked by a holder, so Hands Off shows them and you decide what to hold.

## How Coingecko API is used

CoinGecko data drives the product: every dollar figure comes from it.

- **Prices, names, symbols and logos** for every token in the wallet come from CoinGecko's **on-chain API**
  (`/networks/solana/tokens/multi/{addresses}`). It's batched up to 30 mints per call, including wrapped SOL for the SOL balance.
  This covers long-tail SPL and Token-2022 tokens (xStocks, stablecoins, memecoins) that have no listed coin id.
- **Dollar exposure** = balance × CoinGecko price, summed per power category, per key and per approval (the approval is capped at min(allowance, balance)). SOL and wrapped SOL use the same CoinGecko price.
- **Exit liquidity** from the same call: `total_reserve_in_usd` (all DEX pools) and `volume_usd.h24`. Your holding is compared with the pools: deep, thin (under $50k or over 10% of the pools) or no exit (under $1k).
- **Token security cross-check** (`/networks/solana/tokens/{address}/info`, on tap, cached 6 h): CoinGecko's mint/freeze authority flags are compared with the mint account read from Solana. Disagreements are flagged and the chain wins. GT score, verified status, holder count and top-10 share are shown as context.
- **Rate limits:** the keyless endpoint allows about 30 calls a minute per IP. Hands Off retries a 429 with backoff (honouring Retry-After), keeps the last prices on the phone, and shows "Prices as of HH:MM" so cached prices are never passed off as live.
- **Devnet:** devnet tokens have no market; values there are labelled "devnet · not real money".
- **Default path (no key anywhere):** the app calls CoinGecko's keyless public on-chain endpoint (GeckoTerminal, `api.geckoterminal.com/api/v2`), so the APK ships no API key.
- **Optional proxy:** `worker/` is a Cloudflare Worker that calls the CoinGecko Pro on-chain API
  (`pro-api.coingecko.com/api/v3/onchain/...`) with the key held only as a Worker secret (`CG_API_KEY`), validates input,
  rate-limits, caches for 60 s and returns only `{symbol, name, priceUsd, imageUrl}`. Point the app at it with `EXPO_PUBLIC_HANDS_OFF_API`. It isn't deployed yet.
- Logos are loaded only from CoinGecko image hosts (an allow-list). Prices are validated (finite, positive). Tokens with no price are listed and counted as "no CoinGecko price", never guessed.
- Attribution ("Data by CoinGecko API", linked) appears on every screen that shows prices, and in Settings.

## How Solana Mobile is used

- **Template:** scaffolded with `npx solana-mobile@latest create` (template `expo-kit-minimal`), then rebuilt.
- **Seeker Connect / Mobile Wallet Adapter** (`@solana-mobile/seeker-connect-react-native`): connect, restore session, disconnect,
  and **sign** the revoke transaction in the user's own wallet (Seed Vault on Seeker). Hands Off never sees a private key or a seed phrase.
- **Signing flow, in order:**
  1. Re-read the selected token accounts from chain and drop any that changed.
  2. Build a v0 transaction of SPL Token `Revoke` instructions only, with `@solana/kit`.
  3. **Guard** the exact bytes: only Token/Token-2022 programs, instruction data `[5]`, only the selected accounts (each owned by you, writable), your wallet the only signer and the fee payer, no address lookup tables, at most 8 per transaction.
  4. **Simulate** and require: no error, one token-program call per revoke and nothing else, delegate removed on every account, owner and balance unchanged.
  5. Show exactly what will be signed (programs, accounts, data in hex, the base64 transaction), then hand it to the wallet.
     When the wallet signs without sending, decode what came back and accept only the reviewed instructions plus harmless wallet additions (ComputeBudget, a priority fee up to 0.001 SOL, Lighthouse checks), with a valid signature; then simulate the exact signed bytes before sending.
- **Seeker features:** Seeker Genesis Token detection, SKR labelled and priced, haptics on success. It's built for the Seeker screen (360–430 px wide, 48 px tap targets).
- **Solana data:** `getTokenAccountsByOwner` (Token and Token-2022), `getMultipleAccounts` (jsonParsed mint extensions), `getBalance`, `simulateTransaction`, `sendTransaction`.
  It uses public RPC by default, and you can set your own https RPC in Settings.

### If signing fails

1. Your wallet must be on the same network as Hands Off. Phantom: Settings → Developer settings → Testnet mode → Solana Devnet.
   Solflare: Settings → Network → Devnet.
2. After switching network in Hands Off, connect again (each network has its own wallet connection).
3. The test approval needs about 0.004 devnet SOL (faucet.solana.com).
4. Still failing? Tap **Copy debug info** on the error and send it to us. It never contains keys or your seed phrase.

## Setup

Needs Node 20+ and, for Android builds, JDK 17 and the Android SDK.

```bash
git clone https://github.com/allibaba112/openguard-hands-off && cd openguard-hands-off/app
cp .env.example .env        # optional; no secrets go here
npm ci
npm run ci                  # typecheck + lint + unit tests
npx expo run:android        # build and run on a device or emulator
```

Release APK (signing keystore stays outside the repo):

```bash
npx expo prebuild -p android --clean
cd android
HANDS_OFF_KEYSTORE_PROPERTIES=/path/outside/repo/keystore.properties \
  ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
```

Without `HANDS_OFF_KEYSTORE_PROPERTIES` the release build falls back to the debug key, for local testing only.

Worker (optional, local only):

```bash
cd worker && npm ci && npm test
cp .dev.vars.example .dev.vars   # put a CoinGecko key here only if you have one; never commit it
npx wrangler dev
```

## Testing

- **Unit tests** (`app`, Vitest): power detection, Seeker Genesis Token detection, token account parsing, approval detection,
  dollar math (no double counting), market data validation, transaction parsing, the revoke-only guard, demo-approval guard, simulation checks,
  scan fallbacks, change tracking. Fixtures include a real mainnet capture and the real SGT mint.
- **Worker tests** (`worker`, node:test): input validation, key only in a header, trimmed output, rate limit, cache, upstream errors.
- **Localnet end-to-end** (`tools/e2e-localnet.sh`): starts an Agave test validator seeded with cloned mainnet mints (USDC, BONK, JUP)
  and a throwaway wallet holding them with two spending approvals. It then drives the real app screens in headless Chrome:
  scan → exposure → select → guard → simulate → sign → send → confirm. It also creates a fresh test approval in-app and revokes that too, then checks on chain that no delegate is left.
  **Honest limits:** signing in this harness uses a throwaway local key injected into the web build (`components/wallet-provider.web.tsx`), not Mobile Wallet Adapter, which exists only on Android.
  The Android build uses `components/wallet-provider.tsx` (Seeker Connect). Details: [docs/E2E.md](docs/E2E.md).

## Security

- No secrets in the app or repo. `EXPO_PUBLIC_*` values are public by design and hold only a URL.
- The app never asks for a seed phrase and never holds keys. It builds revoke transactions only, and checks and simulates them before the wallet sees them.
- All third-party text (token names, symbols) is rendered as React Native text, never HTML, and stripped of control and bidi characters. Image URLs come from an allow-list.
- Network: https only, `redirect: 'error'`, timeouts, strict JSON validation with size caps.
- Android: `allowBackup=false`. Permissions: `INTERNET`, `VIBRATE`, plus for opt-in alerts `POST_NOTIFICATIONS` (asked only when you turn alerts on) and the WorkManager scheduling permissions (`RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`). Notification and badge extras that expo-notifications would add (Firebase push receive, install referrer, launcher badges) are blocked in the manifest.
- Alerts and the share card are on-device only: no push server, no analytics. The share image leaves the address out by default.
- Worker: key only as a secret and only in a request header; strict security headers; input validation; per-IP rate limit; 60 s cache.
- CI: SHA-pinned actions, read-only token, `npm ci`, typecheck, lint, tests, `npm audit --audit-level=high`, secret scan. Dependabot is on.
- Standards: [docs/ENGINEERING-STANDARDS.md](docs/ENGINEERING-STANDARDS.md).

## dApp Store readiness

The app has a release-signed APK (its own keystore, not the debug key), a unique package id (`com.openguardlabs.handsoff`), an icon,
no unnecessary permissions and no backup. Listing assets (512 icon, 1200×600 banner, 9:16 screenshots, descriptions within the
length limits) are in [dapp-store/](dapp-store/). Publishing needs a publisher account with KYC, a public website with terms and
privacy pages, and a little SOL to mint the app NFT, so it hasn't been done yet.

## Rollback

Every release is a git tag (`v0.1.0`, …) with its APK attached to the GitHub release. To roll back, point the README's APK link at the previous
release and revert the merge commit on `main`. Nothing is deployed server-side; the optional Worker has `wrangler rollback`.

## Licence

Template-derived files remain under the Apache 2.0 licence of the Solana Mobile template (`app/LICENSE`).

---
Built by Ayuba Alli · OpenGuard Labs · Johannesburg. Data by [CoinGecko API](https://www.coingecko.com/en/api).
