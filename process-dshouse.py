#!/usr/bin/env python3
"""Process DS house/interior approval images into game textures.
- Facades: full-rectangle images, just downscale to 512px wide (no alpha).
- Interior crops: crop individual furniture pieces, flood-fill the wall
  background (connected to the border) to alpha, trim, downscale <=512px.
Writes to <worktree>/public/textures/ + a checkerboard contact sheet for
eye-checking the crops.
Usage: python3 process-dshouse.py
"""
import os
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = '/home/hatch/workspace/pilot-previews/dshouse'
OUT = '/home/hatch/workspace/mua-nuoc-den-dshouse/public/textures'
CHECK = '/home/hatch/workspace/pilot-previews/dshouse/crops-check.png'

FACADE = {
    'dshouse-ong': 'media-generation-dshouse-ong-0-0e94c37f-669b-4673-b08d-28d1bdc7911f.png',
    'dshouse-phap': 'media-generation-dshouse-phap-0-6a39dce3-9eb5-49c9-a625-c00c3f030a66.png',
}

# (name, src image, (x0, y0, x1, y1) as fractions, bg threshold)
CROPS = [
    ('dsfurn-sofa', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.225, 0.55, 0.55, 0.86), 32),
    ('dsfurn-tv', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.56, 0.42, 0.80, 0.85), 32),
    ('dsfurn-table-coffee', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.35, 0.64, 0.63, 0.93), 32),
    ('dsfurn-bonsai', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.78, 0.72, 0.88, 0.94), 32),
    ('dsfurn-stove', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.17, 0.43, 0.45, 0.93), 40),
    ('dsfurn-shelf', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.11, 0.10, 0.46, 0.38), 40),
    ('dsfurn-pans', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.61, 0.10, 0.92, 0.48), 40),
    ('dsfurn-table-dining', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.46, 0.52, 0.88, 0.95), 40),
]


def remove_bg(im: Image.Image, thresh: float) -> Image.Image:
    """Set alpha=0 for the background region connected to the image border.
    Background color = median of the 4 corner patches. Pixels whose color
    is within `thresh` of it AND connected to the border are removed; the
    black ink outlines protect enclosed furniture parts."""
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    h, w, _ = a.shape
    cw, ch = max(4, w // 20), max(4, h // 20)
    corners = np.concatenate([
        a[:ch, :cw].reshape(-1, 3), a[:ch, -cw:].reshape(-1, 3),
        a[-ch:, :cw].reshape(-1, 3), a[-ch:, -cw:].reshape(-1, 3),
    ])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    mask = dist < thresh
    seen = np.zeros((h, w), dtype=bool)
    dq: deque = deque()
    for x in range(w):
        for y in (0, h - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if mask[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                dq.append((ny, nx))
    alpha = np.where(seen, 0, 255).astype(np.uint8)
    out = im.convert('RGBA')
    out.putalpha(Image.fromarray(alpha, 'L').filter(ImageFilter.GaussianBlur(1)))
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    # Facades: full rectangle, no alpha, 512px wide.
    for name, f in FACADE.items():
        im = Image.open(os.path.join(SRC, f))
        w, h = im.size
        nw = 512
        nh = round(h * nw / w)
        im.resize((nw, nh), Image.LANCZOS).convert('RGB').save(os.path.join(OUT, name + '.png'))
        print(f'{name}: {w}x{h} -> {nw}x{nh} aspect={nw / nh:.3f}')
    # Interior crops.
    results = []
    for name, f, box, thresh in CROPS:
        im = Image.open(os.path.join(SRC, f))
        w, h = im.size
        x0, y0, x1, y1 = (round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h))
        crop = im.crop((x0, y0, x1, y1))
        rgba = remove_bg(crop, thresh)
        # Trim fully-transparent borders.
        bbox = rgba.getchannel('A').getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        w2, h2 = rgba.size
        # Opaque fraction (how much of the box is furniture).
        alpha = np.asarray(rgba.getchannel('A'))
        opaque = float((alpha > 127).mean())
        if max(w2, h2) > 512:
            s = 512 / max(w2, h2)
            rgba = rgba.resize((round(w2 * s), round(h2 * s)), Image.LANCZOS)
            w2, h2 = rgba.size
        rgba.save(os.path.join(OUT, name + '.png'))
        results.append((name, rgba))
        print(f'{name}: crop {x1 - x0}x{y1 - y0} -> {w2}x{h2} aspect={w2 / h2:.3f} opaque={opaque:.2f}')
    # Contact sheet on checkerboard (to verify transparency).
    cell = 420
    cols = 4
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * (cell + 26)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, (name, im) in enumerate(results):
        cx, cy = (i % cols) * cell, (i // cols) * (cell + 26)
        # Checkerboard.
        bg = Image.new('RGB', (cell, cell), (255, 255, 255))
        bd = ImageDraw.Draw(bg)
        s = 20
        for yy in range(0, cell, s):
            for xx in range(0, cell, s):
                if (xx // s + yy // s) % 2:
                    bd.rectangle([xx, yy, xx + s - 1, yy + s - 1], fill=(200, 200, 200))
        sc = min(cell / im.width, cell / im.height)
        thumb = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
        bg.paste(thumb, ((cell - thumb.width) // 2, (cell - thumb.height) // 2), thumb)
        sheet.paste(bg, (cx, cy))
        d.text((cx + 6, cy + cell + 4), name, fill=(0, 0, 0))
    sheet.save(CHECK)
    print('contact sheet:', CHECK)


if __name__ == '__main__':
    main()
