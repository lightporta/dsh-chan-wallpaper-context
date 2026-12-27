#!/usr/bin/env python3
"""Build a natural 4-frame side-view walk cycle from the hand-drawn side sprite.

Preserves 100% of the scalloped white lace skirt hem on the foreground layer,
extracts the original hand-painted leg, ruffled white ankle sock, and dark navy
Mary-Jane shoe (with gold heart buckle), shades the rear leg for foreground/
background depth, and composites a 4-phase alternating heel-strike / toe-push /
knee-lift chibi walk cycle.
"""
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'desktop-pet' / 'assets' / 'states'
OUT.mkdir(parents=True, exist_ok=True)

side_orig = Image.open(ROOT / 'desktop-pet' / 'assets' / 'side.png').convert('RGBA')
PW, PH = 512, 760
OX, OY = 16, 4
side_im = Image.new('RGBA', (PW, PH), (0, 0, 0, 0))
side_im.paste(side_orig, (OX, OY))
arr = np.array(side_im)

CUT_Y = 689 + OY
upper = arr.copy()
leg_raw = np.zeros_like(arr)

leg_x0, leg_x1 = 125 + OX, 214 + OX
leg_raw[CUT_Y + 1:, leg_x0:leg_x1] = arr[CUT_Y + 1:, leg_x0:leg_x1]
upper[CUT_Y + 1:, leg_x0:leg_x1] = 0

shaft_x0, shaft_x1 = 146 + OX, 210 + OX
ref_shaft = arr[CUT_Y + 3, shaft_x0:shaft_x1].copy()
for y in range(CUT_Y - 38, CUT_Y + 3):
    leg_raw[y, shaft_x0:shaft_x1] = ref_shaft

leg_front_im = Image.fromarray(leg_raw, 'RGBA')
back_arr = leg_raw.astype(np.float32)
back_arr[:, :, 0] *= 0.76
back_arr[:, :, 1] *= 0.78
back_arr[:, :, 2] *= 0.86
leg_back_im = Image.fromarray(np.clip(back_arr, 0, 255).astype(np.uint8), 'RGBA')

upper_im = Image.fromarray(upper, 'RGBA')
PIVOT = (178 + OX, 666 + OY)

WALK_SPECS = [
    (-22.0, -14,  0,  +24.0, +16, -2),
    (  0.0,  -3, +2,   +8.0,  +6, -15),
    (+24.0, +16, -2,  -22.0, -14,  0),
    ( +8.0,  +6, -15,   0.0,  -3, +2),
]

def transform_leg(leg_im, angle_deg, shift_x, shift_y):
    rotated = leg_im.rotate(angle_deg, resample=Image.Resampling.BICUBIC, center=PIVOT)
    canvas = Image.new('RGBA', (PW, PH), (0, 0, 0, 0))
    canvas.paste(rotated, (int(round(shift_x)), int(round(shift_y))))
    return canvas

for idx, (na, ndx, ndy, fa, fdx, fdy) in enumerate(WALK_SPECS, start=1):
    far_layer = transform_leg(leg_back_im, fa, fdx, fdy)
    near_layer = transform_leg(leg_front_im, na, ndx, ndy)
    comp = Image.new('RGBA', (PW, PH), (0, 0, 0, 0))
    comp = Image.alpha_composite(comp, far_layer)
    comp = Image.alpha_composite(comp, near_layer)
    comp = Image.alpha_composite(comp, upper_im)
    comp.save(OUT / f'walk_{idx:02d}.png', optimize=True)
    print('walk frame', idx, comp.size)
