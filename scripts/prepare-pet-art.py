#!/usr/bin/env python3
"""Cut the three-view DeepSeek whale-maid sheet into transparent desktop-pet sprites.
Source art: PC2005-cloud/dsh-pet assets/main-character.png (CC BY-NC-SA 4.0 character license).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sheet = Image.open(ROOT / 'assets' / 'deepseek-chan-sheet.png').convert('RGB')
boxes = {
    'front': (118, 148, 687, 908),
    'side': (739, 171, 1219, 909),
    'back': (1251, 185, 1788, 909),
}
out = ROOT / 'desktop-pet' / 'assets'
out.mkdir(parents=True, exist_ok=True)
for name, box in boxes.items():
    im = sheet.crop(box).convert('RGBA')
    w, h = im.size
    marker = Image.new('RGB', (w + 2, h + 2), (254, 254, 254))
    marker.paste(im.convert('RGB'), (1, 1))
    ImageDraw.floodfill(marker, (0, 0), (255, 0, 255), thresh=10)
    rgb = np.array(marker)[1:-1, 1:-1]
    background = (rgb[:, :, 0] > 250) & (rgb[:, :, 1] < 5) & (rgb[:, :, 2] > 250)
    alpha = np.where(background, 0, 255).astype('uint8')
    mask = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.35))
    im.putalpha(mask)
    im = im.crop(im.getbbox())
    im.save(out / f'{name}.png', optimize=True)
    print(name, im.size)

front = Image.open(out / 'front.png')
w, h = front.size
head = front.crop((int(w * 0.08), 0, int(w * 0.92), int(h * 0.60)))
tile = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
pixels = tile.load()
for y in range(512):
    for x in range(512):
        t = y / 511
        pixels[x, y] = (int(218 - 30 * t), int(240 - 30 * t), int(255 - 18 * t), 255)
round_mask = Image.new('L', (512, 512), 0)
ImageDraw.Draw(round_mask).ellipse((8, 8, 504, 504), fill=255)
tile.putalpha(round_mask)
head.thumbnail((462, 462), Image.Resampling.LANCZOS)
tile.alpha_composite(head, ((512 - head.width) // 2, 512 - head.height + 30))
tile.save(ROOT / 'icon.png', optimize=True)
print('icon.png', tile.size)
