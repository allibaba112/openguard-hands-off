# Hands Off

**Who else can touch the tokens in your Solana wallet, in dollars, with one tap to take back what you can.**

Hands Off is a native Android app for Solana Seeker (and any Android phone with a Solana wallet) by
[OpenGuard Labs](https://allibaba.pages.dev). It shows a single number: how much of your wallet other
people can freeze, take, pause or spend. Then it shows who: every key, what it controls, and what that is
worth at CoinGecko prices. Spending approvals you gave apps can be revoked in one signed transaction from your own wallet.

> Status: hackathon build (Superteam × CoinGecko "Long Tail", Seeker track). Built in December 2026, inside the hackathon window (from 1 Dec 2026). Some detection code is reused from earlier OpenGuard Labs work done in the same window (issuer-powers registry, seizable-supply scanner).

| Headline | Issuer powers | Revoke, checked first |
|---|---|---|
| <img src="docs/screens/0.1.1/2-headline.png" width="240" alt="Headline exposure screen"> | <img src="docs/screens/0.1.1/3-approvals.png" width="240" alt="Approvals with two selected"> | <img src="docs/screens/0.1.1/4-review.png" width="240" alt="Review before signing"> |

More screens: [docs/screens](docs/screens). The screenshots are the app's own React Native screens, rendered through
react-native-web in headless Chrome at phone size (412 dp wide, with simulated status bar, punch-hole and gesture bar insets; `tools/ui-shots.mjs` also checks 360 dp and font scale 1.3). We had no Android emulator on the build machine; see [Testing](#testing).
Read-only screens use a real public mainnet wallet (`9x6Z…g3j`), picked only because it holds many issuer-controlled tokens. We don't know or imply who owns it.

## What it shows

1. **The headline.** "$X can be touched by others, of $Y in this wallet", split into *can be taken* (permanent delegate),
   *can be frozen* (freeze authority, or a default-frozen account), *can be paused* (Token-2022 pausable) and *approved to spend* (SPL delegates).
   Each holding counts once per category, so nothing is double counted.
2. **Issuers.** Every token with what its issuer can do (seize, freeze, pause, transfer hook, transfer fee, mint, metadata, close and so on) and the key that holds each power.
3. **Keys.** Every key that can touch your tokens, ranked by dollars. One key often controls several tokens. For example, in the example wallet a single Paxos key can seize and freeze both PYUSD and USDG.
4. **Approvals.** Every SPL delegate on your token accounts: who the spender is (wallet, program, or no account on chain), how much they can spend, and what it's worth. Select approvals and revoke them in one transaction.
5. **Seeker-aware.** It recognises your Seeker Genesis Token (Token-2022 group member of `GT22s8…99Te`) and explains that its issuer controls are by design. SKR is priced and labelled.
6. **Changed since last check.** It snapshots the exposure on the phone and tells you when a new power or approval appears.
7. **Read-only mode.** Paste any address, no wallet needed.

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
- **Dollar exposure** = balance × CoinGecko price, summed per power category, per key and per approval (the approval is capped at min(allowance, balance)).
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
     If the wallet supports sign-only, check that it signed the same message before sending.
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
- Android: `allowBackup=false`, only `INTERNET` and `VIBRATE` permissions.
- Worker: key only as a secret and only in a request header; strict security headers; input validation; per-IP rate limit; 60 s cache.
- CI: SHA-pinned actions, read-only token, `npm ci`, typecheck, lint, tests, `npm audit --audit-level=high`, secret scan. Dependabot is on.
- Standards: [docs/ENGINEERING-STANDARDS.md](docs/ENGINEERING-STANDARDS.md).

## dApp Store readiness

The app has a release-signed APK (its own keystore, not the debug key), a unique package id (`com.openguardlabs.handsoff`), an icon,
no unnecessary permissions and no backup. Publishing to the Solana dApp Store needs a publisher keypair and about 0.2 SOL for fees and storage,
so it hasn't been done yet.

## Rollback

Every release is a git tag (`v0.1.0`, …) with its APK attached to the GitHub release. To roll back, point the README's APK link at the previous
release and revert the merge commit on `main`. Nothing is deployed server-side; the optional Worker has `wrangler rollback`.

## Licence

Template-derived files remain under the Apache 2.0 licence of the Solana Mobile template (`app/LICENSE`).

---
Built by Ayuba Alli · OpenGuard Labs · Johannesburg. Data by [CoinGecko API](https://www.coingecko.com/en/api).
