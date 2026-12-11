# Long Tail: Seeker Mobile Apps with CoinGecko Data — track rules

Source: Superteam Earn listing https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data
(read from the listing's public API on 12 Dec 2026 at about 00:45 SAST; raw copy in `docs/raw/api.json`, which is gitignored).
Sponsor: CoinGecko (Gecko Labs Pte. Ltd.). Prizes paid by Solana Mobile. Hackathon: "Long Tail" (Superteam × CoinGecko), started 1 Dec 2026.

## Deadline
- **15 Dec 2026 23:59:59 UTC = 16 Dec 2026 01:59:59 SAST (Johannesburg).**
- Winners announced 22 Dec 2026 12:00 UTC = 14:00 SAST.
- At read time: status OPEN.

## Prize (each place's total value; USDC to 1st–3rd only)
| Place | USDC | Seekers | CoinGecko plan | Total value |
|---|---|---|---|---|
| 1st | $3,000 | 3 | 1-yr Analyst | $6,048 |
| 2nd | $2,000 | 2 | 1-yr Analyst | $4,548 |
| 3rd | $1,250 | 1 | 1-yr Analyst | $3,298 |
| 4th | – | 1 | 6-month Analyst | $1,274 (no cash) |
| 5th | – | 1 | 6-month Analyst | $1,274 (no cash) |
Winners complete KYC with Solana Mobile before payout. Plans are not cash.

## Hard requirements (follow exactly)
1. **Start from an official template**: scaffold with `npx solana-mobile@latest create` (template from templates.solanamobile.com). Starting is required; a re-skin is not enough. → We used `expo-kit-minimal`.
2. **Native Android app** (Expo, React Native or Kotlin). Web apps, PWAs, Bubblewrap and the Solana Mobile webshell are rejected.
3. **Working wallet flow**: connect **and sign** through Mobile Wallet Adapter or Seeker Connect. Judges install the APK and run connect + sign themselves.
4. **CoinGecko API at the core**, and **attributed wherever it is shown** (attribution guide: https://brand.coingecko.com/resources/attribution-guide).
5. **No API key in the APK, none in the repo.** Call CoinGecko through a proxy/backend we control (or keyless).
6. **Deployed**: the app works against devnet or mainnet.
7. Built during the hackathon (from 1 Dec). Existing projects only with a new, separate feature described in the README.
8. One project, one track (a mobile app enters Seeker *or* Consumer Apps, not both).

## What to submit
- Public GitHub repo.
- Installable APK linked from the README (a GitHub release works).
- Demo video ≤ 3 minutes (YouTube, Loom or X), viewable by anyone with the link, **showing the wallet flow** (Seeker, Android device, or emulator with the Fake Wallet).
- README with setup steps and `.env.example` (no real keys), a "How Coingecko API is used" section, a "How Solana Mobile is used" section, 2–4 screenshots or GIFs.

## Submission form fields (from the listing)
Standard Earn fields: Link to Your Submission (required), Tweet Link (optional), Anything Else? (optional). Listing questions:
1. Public GitHub repository (link, required)
2. Link to your installable APK (link, required)
3. Demo video, up to 3 minutes, showing the wallet flow (link, required)
4. Project name and one-line pitch (required)
5. What role does Coingecko API play in your project? (required)
6. How does your app use Solana (Mobile Wallet Adapter or Seeker Connect)? (required)
7. Team members' X handles (required)
8. Any feedback on building with Coingecko API? (optional)

## Judging criteria
- **Usefulness**: a real problem for a specific user; would someone use it next week?
- **CoinGecko data at work**: the data drives the product and is used well.
- **Execution**: works end to end; judges install the APK and run connect and sign.
- **Solana integration**: meaningful use via MWA or Seeker Connect (wallets, payments, programs or onchain data).
- **Design and demo**: clear mobile UX and a clear 3-minute story.
- Track lens: *does it only make sense on a phone, and does the wallet flow work when a judge installs the APK?*
- **Bonus**: Seeker-specific features (SKR, Seeker Genesis Token) and being ready to submit to the dApp Store.

## Not considered for prizes
Web apps/PWAs/wrapped web apps; a wallet flow that fails on the judge's install; claimed but absent integrations; a template with a new skin; slides/mock-ups/concept videos; leaked API keys, fabricated results, or one project in several tracks.

## Where the rules change our plan
- **Public repo**: required at submission. The repo stays private until Ayuba approves, then must be made public before submitting.
- **Deployed**: a judge's phone cannot reach `wrangler dev` on our box. The APK therefore works on its own (Solana public RPC + CoinGecko's keyless public on-chain API, no key shipped). The optional price proxy Worker needs Ayuba's OK to deploy (free tier) before the APK can point at it.
- **dApp Store** is bonus only, not required. We prepare for it but do not publish (see README).
- **Demo video is required**, but per Ayuba it is made after he has seen the app.
- **Tweet Link**: optional on the form; per Ayuba's rule it is never left empty.
