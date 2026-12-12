#!/usr/bin/env python3
"""Title cards, captions and footer for the Hands Off demo video (1080x1920), drawn with the app's colours.
Usage: python3 cards.py <out-dir> <captions.tsv>   (captions.tsv: id<TAB>caption text, one per line)"""
import os, sys, textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
CAPS = Path(sys.argv[2])
BG, SURFACE, HAIR, TEXT, MUTED, FAINT, ACCENT = "#0B1020", "#131A33", "#27315A", "#F3EBDD", "#AEB5CC", "#8A93B2", "#E8B86D"
INTER = "/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf"
W, H = 1080, 1920

def font(size, weight="Bold"):
    f = ImageFont.truetype(INTER, size)
    try: f.set_variation_by_name(weight)
    except Exception: pass
    return f

def hand(d, x0, y0, s):
    def rr(x, y, w, h, r, fill):
        d.rounded_rectangle([x0 + (x - 160) * s, y0 + (y - 120) * s, x0 + (x - 160 + w) * s, y0 + (y - 120 + h) * s], radius=r * s, fill=fill)
    rr(305, 195, 96, 330, 48, TEXT); rr(432, 130, 96, 395, 48, ACCENT); rr(559, 156, 96, 370, 48, TEXT)
    rr(686, 233, 96, 293, 48, TEXT); rr(305, 498, 477, 282, 100, TEXT); rr(165, 525, 170, 96, 48, TEXT)

def centered(d, y, text, f, fill, width=26):
    for line in textwrap.wrap(text, width):
        w = d.textlength(line, font=f)
        d.text(((W - w) / 2, y), line, font=f, fill=fill)
        y += int(f.size * 1.3)
    return y

# Hook card
im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im)
hand(d, 340, 330, 0.62)
y = centered(d, 860, "Who can still touch what you already own?", font(76), TEXT, 20)
y = centered(d, y + 50, "Other Seeker apps check a token before you buy it. Hands Off checks who can still touch what you already own.", font(40, "Medium"), MUTED, 34)
centered(d, 1700, "Real Galaxy S23 recording · Solana devnet · not real money", font(30, "Medium"), FAINT, 60)
im.save(OUT / "hook.png")

# End card
im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im)
hand(d, 390, 300, 0.47)
y = centered(d, 760, "Hands Off", font(110), TEXT, 20)
y = centered(d, y + 30, "See who can freeze, take or spend your tokens, in dollars. Take back what you can in one checked tap.", font(42, "Medium"), MUTED, 32)
d.rounded_rectangle([140, y + 70, W - 140, y + 250], radius=28, fill=SURFACE, outline=HAIR, width=2)
centered(d, y + 100, "Prices: Data by CoinGecko API", font(38, "SemiBold"), ACCENT, 40)
centered(d, y + 165, "Signing: Seeker Connect · Mobile Wallet Adapter", font(32, "Medium"), TEXT, 50)
centered(d, 1660, "OpenGuard Labs · built for Solana Seeker", font(34, "SemiBold"), TEXT, 50)
centered(d, 1720, "Never asks for your seed phrase. Never holds your keys.", font(28, "Medium"), FAINT, 60)
im.save(OUT / "end.png")

# Captions: a band under the phone (1080x250, transparent)
for line in CAPS.read_text().splitlines():
    if not line.strip(): continue
    cid, text = line.split("\t", 1)
    im = Image.new("RGBA", (W, 250), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font(40, "SemiBold")
    lines = textwrap.wrap(text, 42)[:3]
    y = (250 - len(lines) * 52) // 2
    for l in lines:
        w = d.textlength(l, font=f); d.text(((W - w) / 2, y), l, font=f, fill=TEXT); y += 52
    im.save(OUT / f"cap-{cid}.png")

# Footer strip, always on: credit and devnet note
im = Image.new("RGBA", (W, 60), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
t = os.environ.get("FOOTER") or "Hands Off 0.1.2 · devnet, not real money · prices: Data by CoinGecko API"
f = font(24, "Medium"); w = d.textlength(t, font=f); d.text(((W - w) / 2, 16), t, font=f, fill=FAINT)
im.save(OUT / "footer.png")
# 0.2.1 cards (CARDS=v2): big-caption overlays for the 2 s hook clip, and an end card that names 0.2.1.
if os.environ.get("CARDS") == "v2":
    for line in CAPS.read_text().splitlines():
        if not line.strip(): continue
        cid, text = line.split("\t", 1)
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        # dark gradient panel behind the caption, fading in from y=900
        panel = Image.new("RGBA", (W, H), (0, 0, 0, 0)); pd = ImageDraw.Draw(panel)
        for yy in range(860, H):
            a = min(255, int((yy - 860) / 260 * 255))
            pd.line([(0, yy), (W, yy)], fill=(11, 16, 32, a))
        im.alpha_composite(panel)
        parts = text.split("|")
        f = font(92)
        y = 1180
        for j, part in enumerate(parts):
            for l in textwrap.wrap(part.strip(), 18):
                w = d.textlength(l, font=f); d.text(((W - w) / 2, y), l, font=f, fill=ACCENT if j else TEXT); y += 112
        f2 = font(36, "Medium"); t = "Hands Off · real Galaxy S23 recording · Solana devnet"
        w = d.textlength(t, font=f2); d.text(((W - w) / 2, y + 40), t, font=f2, fill=MUTED)
        im.save(OUT / f"hookclip-{cid}.png")
    im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im)
    hand(d, 390, 300, 0.47)
    y = centered(d, 760, "Hands Off", font(110), TEXT, 20)
    y = centered(d, y + 30, "See who can freeze, take or spend your tokens, in dollars. Take back what you can in one checked tap.", font(42, "Medium"), MUTED, 32)
    d.rounded_rectangle([140, y + 70, W - 140, y + 250], radius=28, fill=SURFACE, outline=HAIR, width=2)
    centered(d, y + 100, "Prices: Data by CoinGecko API", font(38, "SemiBold"), ACCENT, 40)
    centered(d, y + 165, "Signing: Seeker Connect · Mobile Wallet Adapter", font(32, "Medium"), TEXT, 50)
    centered(d, 1600, "OpenGuard Labs · built for Solana Seeker", font(34, "SemiBold"), TEXT, 50)
    centered(d, 1660, "Recorded on a Galaxy S23 · Solana devnet, no real money", font(30, "Medium"), FAINT, 60)
    centered(d, 1720, "Never asks for your seed phrase. Never holds your keys.", font(28, "Medium"), FAINT, 60)
    im.save(OUT / "end.png")
print("cards ok")
