# Solana dApp Store listing kit (not published)

Everything the [Publisher Portal](https://publish.solanamobile.com) asks for, prepared in the repo. **Nothing here has been submitted.**
Publishing needs Ayuba's approval, a publisher account with KYC, public terms and privacy pages, and a little SOL to mint the app NFT.

| Asset | File | Requirement (Solana Mobile docs) | Status |
|---|---|---|---|
| App name | listing.json | ≤ 25 characters | "Hands Off" (9) |
| Short description | listing.json | ≤ 50 characters | 42 characters |
| Long description | long-description.md | overview of features | done |
| What's new | whats-new-0.2.0.md | per release | done |
| Icon | icon-512.png | 512×512, no transparency | done (RGB) |
| Banner | banner-1200x600.png | 1200×600 | done |
| Screenshots | screenshots/*.png | 4–8, same 9:16 size, ≥ 1080 px | 6 at 1080×1920, rendered screens; TO FILL: S23 captures |
| Video | — | 1080p mp4 ≤ 30 MB | TO FILL (docs/DEMO.md) |
| APK | GitHub release | release-signed, arm64-v8a | hands-off-0.2.0.apk |
| Website, support email, terms, privacy | listing.json, TERMS.md, PRIVACY.md | public https pages | drafts; TO FILL |

Regenerate the icon and banner with `python3 make_assets.py`; the screenshots with `tools/shots-020.mjs` (see its header).
