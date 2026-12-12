#!/usr/bin/env bash
# Localnet end-to-end run of the real app code (scan -> exposure -> build -> guard -> simulate -> sign -> send)
# against a local Agave validator. Signing uses the web test harness (a throwaway local key), NOT Mobile Wallet
# Adapter, which only exists on Android. See docs/E2E.md.
# Needs: Agave CLI on PATH (solana-test-validator, solana, spl-token), Chrome, node.
# Env: HARNESS_KEYS=dir with tester.json/tester.pub (throwaway; keep outside the repo).
#      HARNESS_WALLET_ADDS=compute-budget makes the harness wallet add ComputeBudget instructions before signing,
#      like Phantom/Solflare do, to exercise the signed-transaction check and the post-sign simulation.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEYS="${HARNESS_KEYS:?set HARNESS_KEYS to a folder outside the repo}"
WORK="${WORK:-$ROOT/scratch/localnet}"
OWNER="$(cat "$KEYS/tester.pub")"
mkdir -p "$WORK"
(cd "$ROOT/app" && npx tsx scripts/localnet-seed.mts "$OWNER" "$WORK")
# shellcheck disable=SC2046
solana-test-validator --reset --quiet --ledger "$WORK/ledger" --url https://api.mainnet-beta.solana.com $(cat "$WORK/args.txt") > "$WORK/validator.log" 2>&1 &
VPID=$!
trap 'kill $VPID 2>/dev/null || true; kill ${SPID:-0} 2>/dev/null || true' EXIT
for _ in $(seq 60); do solana -u localhost cluster-version >/dev/null 2>&1 && break; sleep 1; done
solana -u localhost airdrop 5 "$OWNER" >/dev/null
node -e "const f=require('fs');f.writeFileSync('$WORK/harness.json',JSON.stringify({address:'$OWNER',connected:true,cluster:'localnet',secretKey:JSON.parse(f.readFileSync('$KEYS/tester.json','utf8')),walletAdds:process.env.HARNESS_WALLET_ADDS||undefined}),{mode:0o600})"
(cd "$ROOT/app" && EXPO_PUBLIC_ENABLE_LOCALNET=1 npx expo export -p web --output-dir "$ROOT/scratch/web-local" >/dev/null)
node "$ROOT/tools/serve.mjs" "$ROOT/scratch/web-local" 8098 >/dev/null 2>&1 & SPID=$!
sleep 1
export BASE=http://127.0.0.1:8098
SIGN=1 node "$ROOT/tools/shots.mjs" own "$WORK/shots-revoke" "$WORK/harness.json"
node "$ROOT/tools/shots.mjs" demo "$WORK/shots-demo" "$WORK/harness.json"
SIGN=1 node "$ROOT/tools/shots.mjs" own "$WORK/shots-revoke-demo" "$WORK/harness.json"
echo "--- token accounts after the run (Delegated column must be empty) ---"
spl-token -u localhost accounts --owner "$OWNER" -v
if spl-token -u localhost accounts --owner "$OWNER" --output json | node -e "const j=JSON.parse(require('fs').readFileSync(0,'utf8'));process.exit(j.accounts.some(a=>a.delegatedAmount)?1:0)"; then
  echo "E2E PASS: every approval was revoked on the local validator"
else
  echo "E2E FAIL: an approval is still set"; exit 1
fi
solana -u localhost transaction-history "$OWNER"
