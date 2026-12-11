# End-to-end testing: what was run and what wasn't

## What ran (12 Dec 2026, about 01:30 SAST)

`tools/e2e-localnet.sh` runs the real app code against a local Agave 4.5.0 test validator:

1. `app/scripts/localnet-seed.mts` writes test token accounts for a throwaway wallet (`2Ufu…vjGm`, a localnet-only key kept outside the repo):
   1,250 USDC with an **unlimited** approval, 25,000,000 BONK with a 10,000,000 approval, and 400 JUP with no approval.
   The USDC, BONK and JUP mint accounts are cloned from mainnet, so CoinGecko prices them for real.
   These balances exist only on the local validator.
2. The validator starts with those accounts, and the wallet gets 5 local SOL from the local faucet.
3. The app (web build of the same React Native screens, `EXPO_PUBLIC_ENABLE_LOCALNET=1`) runs in headless Chrome and goes through these steps:
   - scans the wallet and shows $1,265.65 approved to spend;
   - selects both approvals;
   - re-reads them, builds the transaction, guards the bytes and simulates (all four checks ✓);
   - signs and sends;
   - waits for confirmation and re-scans: 0 approvals.
4. "Create a test approval" (wrap 0.002 SOL, approve a random key with no private key for 0.001) is built, guarded, simulated, signed and sent from the app. That new approval is then revoked the same way.
5. The script checks on chain with `spl-token accounts` that no token account still has a delegate. Result: **E2E PASS**.

The run found and fixed one real bug. The token program on current validators (p-token) no longer logs
"Instruction: Revoke", so the simulation check refused a correct revoke. The check now counts top-level token-program calls,
refuses any other program or any other named instruction, and relies on the post-simulation account state
(delegate gone, owner and balance unchanged). Unit tests cover both log styles.

## What it doesn't prove

- **Mobile Wallet Adapter transport.** The web build signs with a throwaway local key injected by the test script
  (`components/wallet-provider.web.tsx`), because MWA exists only on Android. The APK uses `components/wallet-provider.tsx`,
  which calls Seeker Connect (`connect`, `signTransactions` or `signAndSendTransactions`). That path was type-checked and
  built into the APK, but not run on a device. We had no emulator: the build machine has no KVM.
- **Devnet.** The public devnet faucet needs a browser sign-in (faucet.solana.com), so the run used localnet instead.
  With devnet SOL in a wallet, the in-app "Create a test approval" card does the same flow on devnet.
- **Mainnet revokes.** These were not sent. Mainnet read-only mode was run against a live public wallet.

## To finish on a phone (about 10 minutes)

1. Install the APK on a Seeker or any Android phone with a Solana wallet (Phantom, Solflare, Seed Vault on Seeker).
2. Settings → Network: Devnet. Get devnet SOL into the wallet.
3. Connect wallet → Approvals → Create a test approval → sign. Then select it → Review → Sign in wallet.
4. Record it for the demo video.
