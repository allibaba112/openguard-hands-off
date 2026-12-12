# Superteam Earn entry draft: Long Tail, Seeker track (DO NOT SUBMIT without Ayuba's approval)

Listing: https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data
Deadline: 15 Dec 2026 23:59:59 UTC = **16 Dec 2026 01:59:59 SAST**.
Done: the repo is public and the 0.2.1 release with the APK and demo video is published. Still to do: post on X and fill the Tweet Link.

---

**Link to Your Submission** (required)
https://github.com/allibaba112/openguard-hands-off

**Tweet Link** (optional on the form; never left empty)
TO FILL: the X post link for the Hands Off demo (must be filled before submission, never left empty)

**Anything Else?**
Hands Off shows something no Solana revoke tool shows: issuer powers (freeze, seize via permanent delegate, pause, and more), priced in dollars with CoinGecko and grouped by the key that holds them.
Revoking is the second half. Every revoke is checked on the phone, byte by byte, as revoke-only. It is simulated to prove the approval is removed and no balance moves, and it is signed in the user's own wallet through Seeker Connect / MWA.
Read-only mode works on any address. Seeker Genesis Token and SKR are recognised. No API key is in the APK: CoinGecko's keyless on-chain API by default, plus an optional key-holding Worker proxy.

---

**1. Public GitHub repository**
https://github.com/allibaba112/openguard-hands-off

**2. Link to your installable APK**
https://github.com/allibaba112/openguard-hands-off/releases/tag/v0.2.1
Direct download: https://github.com/allibaba112/openguard-hands-off/releases/download/v0.2.1/hands-off-0.2.1.apk
hands-off-0.2.1.apk, 86,168,967 bytes, SHA-256 ae42e3e86702736ccee96c575cee99c6c3f73797ebc3e074faaf6d2cf1bff04f, signing certificate SHA-256 94503b9fd3a0a19136f03509decec3ddc722832ac24b5042f9c00e2475b1a613. It fixes the 0.2.0 launch crash.

**3. Demo video (up to 3 minutes, showing the wallet flow)**
https://github.com/allibaba112/openguard-hands-off/releases/download/v0.2.1/hands-off-demo-0.2.1.mp4
(Release page: https://github.com/allibaba112/openguard-hands-off/releases/tag/v0.2.1. Public, no login needed. If the demo is also posted on X, the X post link can go here instead.)
Final cut from Ayuba's real Galaxy S23 recordings of 0.2.1: hands-off-demo-0.2.1.mp4 (1080×1920, about 65 s, original lo-fi track). It opens on the test alert "Someone new can spend your tokens", then shows the devnet walkthrough, alerts and the test alert, the wallet result, and the share card and share sheet. Private bits are blurred or covered. Rebuild it with docs/demo/build_demo.sh and docs/demo/segments-s23-0.2.1.tsv.

**4. Project name and one-line pitch**
Hands Off: see in dollars who else can freeze, take or spend the tokens in your Solana wallet, and take back what you can in one checked tap.

**5. What role does Coingecko API play in your project?**
(0.2.0 adds: pool liquidity and 24 h volume as "Could you get out?", a CoinGecko vs chain security cross-check via /tokens/{address}/info, and 429 backoff with on-phone caching and "Prices as of" timestamps.)
It is where every dollar figure comes from. Hands Off reads each token's price, name, symbol and logo from CoinGecko's on-chain API (`/networks/solana/tokens/multi`, batched 30 mints a call). That covers long-tail SPL and Token-2022 tokens such as xStocks and new stablecoins.
It turns raw on-chain powers into money: "$X of your wallet can be touched by others", split into can be taken, frozen, paused and approved to spend. The same prices rank every key by the dollars it controls and value every spending approval at min(allowance, balance).
Without CoinGecko the app is a list of hex keys; with it, users see which risk matters. The APK uses the keyless public on-chain endpoint, so no key ships. An optional Cloudflare Worker proxy uses the Pro on-chain API with the key held as a server secret.
CoinGecko is attributed on every priced screen.

**6. How does your app use Solana (Mobile Wallet Adapter or Seeker Connect)?**
Seeker Connect (`@solana-mobile/seeker-connect-react-native`, Mobile Wallet Adapter underneath) is used to connect the user's wallet, restore the session and sign revoke transactions in their own wallet (Seed Vault on Seeker). We never see a key or a seed phrase.
Before the wallet opens, the app:
- re-reads the token accounts;
- builds a v0 transaction of SPL Token Revoke instructions only, with @solana/kit;
- checks the exact bytes (only the selected accounts, the user as sole signer and fee payer, no lookup tables);
- simulates it to prove the delegate is removed and balances are unchanged;
- shows exactly what will be signed.
When the wallet signs without sending, the app decodes what came back and accepts it only if it is the reviewed transaction plus harmless wallet additions (a priority fee capped at 0.001 SOL, Phantom's Lighthouse safety checks), with a valid signature from the user's wallet. It then simulates the exact signed bytes before sending, and tells the user what the wallet added.
On-chain data comes from getTokenAccountsByOwner (Token and Token-2022), jsonParsed mint extensions, simulateTransaction and sendTransaction. Seeker Genesis Token detection and SKR are built in. It works on mainnet, plus devnet for a safe test approval and revoke.

**7. Team members' X handles**
@ayuba_alli

**8. Any feedback on building with Coingecko API?** (optional)
The on-chain `tokens/multi` endpoint is the right tool for wallets full of long-tail tokens: one call prices 30 mints, with logos.
Two things would help mobile builders:
- The keyless `/simple/token_price` endpoint accepts only one contract address per call, which pushes apps toward the on-chain API or a key.
- A documented CORS/keyless policy for the on-chain API on api.coingecko.com (it returns 401 without a key, while GeckoTerminal's public host works) would remove guesswork.
