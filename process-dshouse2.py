#!/usr/bin/env python3
"""Process DS house/interior approval images into game textures (v2).
- Facades: full-rectangle images, downscale to 512px wide (no alpha).
- Interior crops: background = wall/floor/white sampled from the crop's
  TOP edge (median + 25th percentile) + pure white; mask = distance to
  any sample < thresh; dilate 5px to bridge tile-grout lines; flood-fill
  from the border within the dilated mask; alpha=0 there; trim; <=512px.
Writes to <worktree>/public/textures/ + checkerboard contact sheet.
"""
import os
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = '/home/hatch/workspace/pilot-previews/dshouse'
OUT = '/home/hatch/workspace/mua-nuoc-den-dshouse/public/textures'
CHECK = '/home/hatch/workspace/pilot-previews/dshouse/crops-check3.png'
THRESH = 28

FACADE = {
    'dshouse-ong': 'media-generation-dshouse-ong-0-0e94c37f-669b-4673-b08d-28d1bdc7911f.png',
    'dshouse-phap': 'media-generation-dshouse-phap-0-6a39dce3-9eb5-49c9-a625-c00c3f030a66.png',
}

# (name, src image, (x0, y0, x1, y1) as fractions)
# NOTE: no coffee-table crop — the sofa directly behind it is the same wood
# colour as the table, so colour-key separation is impossible (v2 ate the
# tabletop). 'table' uses the dining-table sprite only.
CROPS = [
    ('dsfurn-sofa', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.225, 0.55, 0.55, 0.86)),
    ('dsfurn-tv', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.565, 0.42, 0.77, 0.83)),
    ('dsfurn-bonsai', 'media-generation-dsinterior-khach-0-c00d6a5d-da8c-4c17-9cb1-ca1cd216fe4c.png', (0.78, 0.72, 0.865, 0.94)),
    ('dsfurn-stove', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.19, 0.43, 0.45, 0.93)),
    ('dsfurn-shelf', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.11, 0.10, 0.45, 0.38)),
    ('dsfurn-pans', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.61, 0.10, 0.92, 0.48)),
    ('dsfurn-table-dining', 'media-generation-dsinterior-bep-0-003d745b-05a7-4099-bcce-3f19c873f943.png', (0.46, 0.52, 0.88, 0.95)),
]


def remove_bg(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    h, w, _ = a.shape
    # Background samples: top-edge median + 25th percentile (dark tiles) +
    # 75th percentile (light tiles) + pure white (outside-scene background).
    top = a[: max(2, h // 25), :, :].reshape(-1, 3)
    samples = [
        np.median(top, axis=0),
        np.percentile(top, 25, axis=0),
        np.percentile(top, 75, axis=0),
        np.array([255.0, 255.0, 255.0]),
    ]
    print('  samples:', [tuple(np.round(s).astype(int)) for s in samples])
    dist = np.full((h, w), 1e9)
    for s in samples:
        d = np.sqrt(((a - s) ** 2).sum(axis=2))
        dist = np.minimum(dist, d)
    mask = Image.fromarray((dist < THRESH).astype(np.uint8) * 255, 'L')
    # Dilate to bridge thin tile-grout lines (they would otherwise block
    # the flood fill from crossing between tiles).
    mask = mask.filter(ImageFilter.MaxFilter(5))
    m = np.asarray(mask) > 0
    seen = np.zeros((h, w), dtype=bool)
    dq: deque = deque()
    for x in range(w):
        for y in (0, h - 1):
            if m[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if m[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                dq.append((ny, nx))
    alpha = np.where(seen, 0, 255).astype(np.uint8)
    out = im.convert('RGBA')
    out.putalpha(Image.fromarray(alpha, 'L').filter(ImageFilter.GaussianBlur(1)))
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for name, f in FACADE.items():
        im = Image.open(os.path.join(SRC, f))
        w, h = im.size
        nw = 512
        nh = round(h * nw / w)
        im.resize((nw, nh), Image.LANCZOS).convert('RGB').save(os.path.join(OUT, name + '.png'))
        print(f'{name}: {w}x{h} -> {nw}x{nh} aspect={nw / nh:.3f}')
    results = []
    for name, f, box in CROPS:
        im = Image.open(os.path.join(SRC, f))
        w, h = im.size
        x0, y0, x1, y1 = (round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h))
        print(name, 'crop', (x1 - x0, y1 - y0))
        rgba = remove_bg(im.crop((x0, y0, x1, y1)))
        bbox = rgba.getchannel('A').getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        w2, h2 = rgba.size
        alpha = np.asarray(rgba.getchannel('A'))
        opaque = float((alpha > 127).mean())
        if max(w2, h2) > 512:
            s = 512 / max(w2, h2)
            rgba = rgba.resize((round(w2 * s), round(h2 * s)), Image.LANCZOS)
            w2, h2 = rgba.size
        rgba.save(os.path.join(OUT, name + '.png'))
        results.append((name, rgba))
        print(f'  -> {w2}x{h2} aspect={w2 / h2:.3f} opaque={opaque:.2f}')
    cell = 420
    cols = 4
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * (cell + 26)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, (name, im) in enumerate(results):
        cx, cy = (i % cols) * cell, (i // cols) * (cell + 26)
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
