#!/usr/bin/env python3
"""Solana dApp Store listing graphics for Hands Off: 512x512 icon (opaque) and 1200x600 banner.
Drawn from the app's own brand geometry (components/hand-mark.tsx) and theme colours. Usage: python3 make_assets.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
APP = HERE.parent / "app"
BG, SURFACE, HAIR, TEXT, MUTED, ACCENT = "#0B1020", "#131A33", "#27315A", "#F3EBDD", "#AEB5CC", "#E8B86D"
INTER = "/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf"

def font(size, weight="Bold"):
    f = ImageFont.truetype(INTER, size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f

def hand(draw, x0, y0, scale):
    """The palm with one amber finger; viewBox 160 120 640 680 as in hand-mark.tsx."""
    def rr(x, y, w, h, r, fill):
        draw.rounded_rectangle([x0 + (x - 160) * scale, y0 + (y - 120) * scale, x0 + (x - 160 + w) * scale, y0 + (y - 120 + h) * scale], radius=r * scale, fill=fill)
    rr(305, 195, 96, 330, 48, TEXT)
    rr(432, 130, 96, 395, 48, ACCENT)
    rr(559, 156, 96, 370, 48, TEXT)
    rr(686, 233, 96, 293, 48, TEXT)
    rr(305, 498, 477, 282, 100, TEXT)
    rr(165, 525, 170, 96, 48, TEXT)

# Icon: the shipped launcher icon, flattened onto the brand background (the store wants no transparency).
icon = Image.open(APP / "assets/images/icon.png").convert("RGBA").resize((512, 512), Image.LANCZOS)
flat = Image.new("RGB", (512, 512), BG)
flat.paste(icon, (0, 0), icon)
flat.save(HERE / "icon-512.png", optimize=True)

# Banner 1200x600: the hand on the right over a quiet "needs a look / by design" card, the name and promise on the left.
W, H = 1200, 600
b = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(b)
for i, r in enumerate(range(520, 120, -80)):  # soft concentric halo behind the hand
    c = 16 + i * 3
    d.ellipse([890 - r, 300 - r, 890 + r, 300 + r], fill=(11 + i * 2, c, 32 + i * 5))
hand(d, 700, 110, 0.56)
d.text((72, 150), "Hands Off", font=font(92), fill=TEXT)
d.text((76, 268), "Who else can touch what you own,", font=font(34, "Medium"), fill=MUTED)
d.text((76, 312), "in dollars. Take back what you can.", font=font(34, "Medium"), fill=MUTED)
# mini result strip
d.rounded_rectangle([72, 392, 600, 500], radius=22, fill=SURFACE, outline=HAIR, width=2)
d.text((100, 410), "NEEDS A LOOK", font=font(18, "SemiBold"), fill=MUTED)
d.text((100, 438), "2 approvals", font=font(40), fill=ACCENT)
d.text((372, 410), "BY DESIGN", font=font(18, "SemiBold"), fill=MUTED)
d.text((372, 438), "Paxos, Circle", font=font(34, "SemiBold"), fill=TEXT)
d.text((72, 536), "Solana · Seeker · prices by CoinGecko", font=font(20, "Medium"), fill="#8A93B2")
b.save(HERE / "banner-1200x600.png", optimize=True)
print("wrote icon-512.png and banner-1200x600.png")
