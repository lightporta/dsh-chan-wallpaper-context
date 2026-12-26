#!/usr/bin/env python3
"""Build a 4-frame side-view walk cycle from the transparent side turnaround sprite."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
side = Image.open(ROOT / 'desktop-pet' / 'assets' / 'side.png').convert('RGBA')
W, H = side.size
OUT = ROOT / 'desktop-pet' / 'assets' / 'states'
OUT.mkdir(parents=True, exist_ok=True)

# Remove the single static standing foot; the walk legs are drawn underneath the
# skirt hem, so the original lace ruffles naturally occlude the leg tops.
base = side.copy()
px = base.load()
for y in range(676, H):
    for x in range(118, 238):
        r, g, b, a = px[x, y]
        if a > 0:
            px[x, y] = (0, 0, 0, 0)

OUTLINE = (37, 40, 78, 255)
STOCKING = (255, 226, 219, 255)
STOCKING_SHADE = (232, 190, 188, 255)
SHOE = (27, 42, 82, 255)
SHOE_LIGHT = (49, 72, 128, 255)
SHOE_DARK = (18, 28, 59, 255)
GOLD = (224, 181, 100, 255)

def draw_leg(layer, dx, lift, front):
    hip = (176, 648)
    ankle_x = 176 + dx
    ankle_y = 693 - lift
    outline = ImageDraw.Draw(layer)
    outline.line([hip, (ankle_x, ankle_y)], fill=OUTLINE, width=32)
    draw = ImageDraw.Draw(layer)
    draw.line([hip, (ankle_x, ankle_y)], fill=STOCKING if front else STOCKING_SHADE, width=24)
    # white ankle ruffle / sock edge
    draw.rounded_rectangle([ankle_x - 14, ankle_y - 5, ankle_x + 14, ankle_y + 12], radius=6, fill=(255, 243, 238, 255), outline=OUTLINE, width=2)
    # dark Mary Jane shoe pointing toward the facing side (left)
    cx = ankle_x - 8
    top = 698 - lift
    draw.rounded_rectangle([cx - 52, top, cx + 25, top + 37], radius=17, fill=SHOE if front else SHOE_DARK, outline=OUTLINE, width=3)
    draw.ellipse([cx - 48, top + 18, cx + 21, top + 39], fill=SHOE_LIGHT if front else SHOE_DARK, outline=OUTLINE, width=3)
    draw.arc([cx - 50, top + 12, cx + 22, top + 44], 190, 340, fill=OUTLINE, width=3)
    draw.arc([cx - 49, top + 7, cx + 12, top + 25], 205, 315, fill=(91, 124, 189, 255), width=3)
    draw.rounded_rectangle([cx - 6, top + 7, cx + 8, top + 18], radius=3, fill=GOLD, outline=OUTLINE, width=1)

# (front dx, front lift, back dx, back lift)
POSES = [
    (-25, 0, 14, 10),
    (-5, 5, 5, 16),
    (12, 9, -26, 0),
    (6, 15, -4, 4),
]

for i, (fdx, flift, bdx, blift) in enumerate(POSES, start=1):
    legs = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw_leg(legs, bdx, blift, False)
    draw_leg(legs, fdx, flift, True)
    frame = Image.alpha_composite(legs, base)
    frame.save(OUT / f'walk_{i:02d}.png', optimize=True)
    print('walk frame', i, frame.size)
