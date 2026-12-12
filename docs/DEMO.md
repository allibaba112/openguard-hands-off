# Hands Off demo video: script and shot list (≤ 3:00)

Format: portrait 1080×1920 screen recordings from the Galaxy S23 (Android screen recorder, no touches overlay), assembled
with [docs/demo/assemble.sh](demo/assemble.sh). Background: an original lo-fi track made for this video
([docs/demo/make_lofi.py](demo/make_lofi.py), synthesised from scratch, so there is no licence to clear), ducked under the voice.
Voice-over: Ayuba, calm and plain. Captions burned in for every VO line (judges often watch muted).

Pitch line (say it at 0:10 and show it at the close):
> **Other Seeker apps check a token before you buy it. Hands Off checks who can still touch what you already own.**

| # | Time | Shot (what is on screen) | Voice-over / caption |
|---|---|---|---|
| 1 | 0:00–0:12 | **Hook.** Example wallet loading, then the headline settles. Slow zoom on "By design $6.96M". | "This wallet holds seven million dollars of stablecoins and stocks. Who else can freeze or take them? … Other Seeker apps check a token before you buy it. Hands Off checks who can still touch what you already own." |
| 2 | 0:12–0:35 | **Split headline.** Scroll the card: *Needs a look*, *Unknown keys*, *You can revoke*, *By design (Paxos, xStocks, Tether)*. Tap the unknown token: its verdict line. | "Most of it is under issuers by design: regulated stablecoins must be freezable. Hands Off says so, then puts what actually needs a look on top: keys nobody can name, and approvals you can take back." |
| 3 | 0:35–0:55 | **The Paxos key.** Keys tab → the Paxos key → PYUSD + USDG, $5.4M, seize + freeze. | "One Paxos key can seize and freeze both PYUSD and USDG. That is five million dollars behind a single key, and no other Solana app shows it." |
| 4 | 0:55–1:15 | **CoinGecko.** Open PYUSD: price, pool liquidity, 24 h volume, "Could you get out?". Tap **Cross-check with CoinGecko**: rows for freeze and mint, chain vs CoinGecko. Show "Prices as of 03:57 · Data by CoinGecko". | "Every dollar comes from CoinGecko's on-chain API: price, pool liquidity, and whether you could even sell. We cross-check CoinGecko's security data against the chain and flag any disagreement." |
| 5 | 1:15–2:15 | **Devnet create + revoke.** Home → *Start the walkthrough* → devnet → connect (Seed Vault / Phantom) → faucet → *Create a test approval* → review screen "exactly what you sign" → wallet sheet → done, with the note "Your wallet added a priority fee of 0.00008 SOL". Then Approvals → select → Revoke → review → sign → "Revoked", **Open in Explorer**. Chip "devnet · not real money" visible. | "Now the part you can act on. On devnet, I create a real spending approval from my own wallet. Hands Off shows exactly what I sign, checks it byte by byte, simulates it, and tells me what my wallet added, here a small priority fee. Then one tap takes it back." |
| 6 | 2:15–2:40 | **Phone-native.** Share icon → share card preview (address off) → Android share sheet. Bell → allow notifications → Settings → *Send a test alert* → the notification drops down; tap it → wallet opens. | "Share the result as an image, without your address. Turn on alerts and Hands Off checks your wallets on the phone every hour. No server, no account." |
| 7 | 2:40–2:55 | **Close.** Hand logo on the dark background, pitch line, "Hands Off · OpenGuard Labs · built for Seeker". | "Hands Off. See who can still touch what you own, and take back what you can." |

Total: about 2:55. Keep every cut under 25 s; speed up wallet-loading waits 2× rather than cutting them (judges should see it is real).

## Version 1 (built 12 Dec 2026 from the real S23 recording of 0.1.2)

`./build_demo.sh <recording.mp4> segments-s23-0.1.2.tsv <out.mp4>` turns a silent portrait screen recording into the demo:
hook card, the phone framed on the app background, one caption per step, a footer with "devnet, not real money · prices: Data by
CoinGecko API", blurred private regions (the full address in the Check address box; the Solflare profile and balance), Solflare
segments sped up 1.5×, an end card with the CoinGecko and Seeker Connect credits, and the lo-fi track.
The segment table (start, end, speed, blur boxes, caption) is `segments-s23-0.1.2.tsv`. For 0.2.0, record the new screens
(split headline, walkthrough, share sheet, alert), write a new table and set `FOOTER`, then run the same script.

## Recording checklist

- Phone: Galaxy S23, dark mode, Do Not Disturb on (except for the Hands Off alert in shot 6), battery > 50%, clean status bar.
- Hands Off 0.2.0 installed from the release APK; Phantom or Solflare on **devnet** with about 0.01 devnet SOL.
- Example wallet: the public read-only example in the app. Say nothing about who owns it.
- For shot 5, record create and revoke in one take if possible; that is the strongest proof.
- Save clips as `docs/demo/clips/01-hook.mp4` … `07-close.mp4` (not committed; see .gitignore) and the voice as `docs/demo/voice.wav`.

## Assemble

```bash
cd docs/demo
python3 make_lofi.py hands-off-lofi.wav 190     # optional: the committed .m4a is the same track
./assemble.sh clips/ hands-off-demo.mp4 [voice.wav]
```

The script scales every clip to 1080×1920 at 30 fps, joins them in name order, lays the lo-fi track under (–20 dB, ducked
further under the voice), fades it out at the end and writes an H.264/AAC MP4 under 30 MB (the dApp Store limit too).

## Music

- `docs/demo/hands-off-lofi.m4a`: 74 BPM, F major ii–V–I–vi (Gm9, C9sus, Fmaj9, Dm9), electric-piano chords, soft swung drums,
  sub bass, vinyl crackle, warm low-pass. 3:10 with fades. Made by `make_lofi.py` with a fixed seed.
- Licence: original work by OpenGuard Labs, generated from code in this repo; no samples or third-party audio.

## Still to do (TO FILL)

- Record the clips on the S23 and the voice-over (Ayuba).
- Upload the final video (YouTube unlisted or X) and put the link in the README, [ENTRY.md](ENTRY.md) and the X post.
