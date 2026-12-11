#!/usr/bin/env python3
"""Process DS wall idea v3 (user-approved): wall = surface texture +
details = separate sprites (window/door/railing/signboard).
- Wall tile: top 60% of the yellow plaster image (no bottom grime, so
  it can repeat vertically), 512x512, RGB, no alpha.
- Window/door: white-background removal (flood-fill from border,
  same as process-dshouse2.py), trim, <=512px.
- Railing/signboard (from the mockup): alpha = distance from the
  mockup's wall yellow (217,198,119) — iron/wood are far from yellow,
  wall background is near it.
Writes to <worktree>/public/textures/ + checkerboard contact sheet.
"""
import os
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = '/home/hatch/workspace/pilot-previews/dshouse'
OUT = '/home/hatch/workspace/mua-nuoc-den-dshouse/public/textures'
CHECK = '/home/hatch/workspace/pilot-previews/dshouse/crops-check4.png'
THRESH = 28
WALL_YELLOW = np.array([217.0, 198.0, 119.0])
WALL_DIST_THRESH = 55

WALL_SRC = 'media-generation-dswall-vang-0-7d631d9a-2f6c-444a-8114-ef1f2a8c77ff.png'
WIN_SRC = 'media-generation-dswindow-0-3df6845e-f743-4cb1-80ad-acd3af2207e4.png'
DOOR_SRC = 'media-generation-dsdoor-0-6a533ad9-79ea-4a45-8c76-ae96e7611a23.png'
MOCK_SRC = 'media-generation-dswall-mockup-0-e5c60731-5a4c-47ef-a9a2-d1246e2abec5.png'


def remove_bg(im: Image.Image) -> Image.Image:
    """White-background removal via flood-fill from the border (v2)."""
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    h, w, _ = a.shape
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


def remove_bg_white_only(im: Image.Image) -> Image.Image:
    """White-background removal with ONLY pure white as the sample.

    The door crop's top edge is plaster frame/moss (dark) — the v2
    top-edge sampling matches the door's brown wood and the flood fill
    eats the door itself. The door image background is pure white and
    nothing in the door/frame is within 28 of white, so white-only
    sampling is safe here.
    """
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    h, w, _ = a.shape
    white = np.array([255.0, 255.0, 255.0])
    dist = np.sqrt(((a - white) ** 2).sum(axis=2))
    mask = Image.fromarray((dist < THRESH).astype(np.uint8) * 255, 'L')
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


def remove_yellow_bg(im: Image.Image) -> Image.Image:
    """Alpha = distance from the mockup wall yellow (opaque when far)."""
    a = np.asarray(im.convert('RGB')).astype(float)
    dist = np.sqrt(((a - WALL_YELLOW) ** 2).sum(axis=2))
    alpha = np.clip((dist - WALL_DIST_THRESH * 0.6) / (WALL_DIST_THRESH * 0.4), 0, 1) * 255
    out = im.convert('RGBA')
    out.putalpha(Image.fromarray(alpha.astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(1)))
    return out


def trim_resize(rgba: Image.Image, name: str) -> Image.Image:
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
    print(f'  -> {w2}x{h2} aspect={w2 / h2:.3f} opaque={opaque:.2f}')
    return rgba


def frac_crop(im: Image.Image, box) -> Image.Image:
    w, h = im.size
    return im.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    results = []

    # 1) Wall tile: top 60% (cracks + peeling, no bottom grime) -> 512.
    im = Image.open(os.path.join(SRC, WALL_SRC))
    print('wall tile crop', im.size)
    tile = im.crop((320, 0, 1280, 960)).resize((512, 512), Image.LANCZOS).convert('RGB')
    tile.save(os.path.join(OUT, 'dswall-vang-tile.png'))
    print('  -> 512x512')

    # 2) Window: whole image, white bg removal.
    im = Image.open(os.path.join(SRC, WIN_SRC))
    print('window', im.size)
    rgba = trim_resize(remove_bg(im), 'win')
    rgba.save(os.path.join(OUT, 'dswall-win.png'))
    results.append(('dswall-win', rgba))

    # 3) Door: crop door+steps+plaster surround (no tiled awning on top).
    # White-only bg removal (v2 top-edge sampling eats the door wood).
    # Crop WIDE (0.05-0.95) so the white side margins are inside the
    # crop — a tight crop sits inside the frame, so the flood fill has
    # no white border pixel to start from and removes nothing.
    im = Image.open(os.path.join(SRC, DOOR_SRC))
    print('door crop', im.size)
    rgba = trim_resize(remove_bg_white_only(frac_crop(im, (0.05, 0.24, 0.95, 0.95))), 'door')
    rgba.save(os.path.join(OUT, 'dswall-door.png'))
    results.append(('dswall-door', rgba))

    # 4) Railing: middle 2-bay section of the mockup railing band.
    im = Image.open(os.path.join(SRC, MOCK_SRC))
    print('mockup', im.size)
    rgba = trim_resize(remove_yellow_bg(frac_crop(im, (0.30, 0.345, 0.56, 0.475))), 'railing')
    rgba.save(os.path.join(OUT, 'dswall-railing.png'))
    results.append(('dswall-railing', rgba))

    # 5) Signboard: wooden board hanging under the railing.
    rgba = trim_resize(remove_yellow_bg(frac_crop(im, (0.43, 0.46, 0.65, 0.58))), 'sign')
    rgba.save(os.path.join(OUT, 'dswall-sign.png'))
    results.append(('dswall-sign', rgba))

    # Contact sheet on checkerboard.
    cell = 420
    cols = 3
    rows = (len(results) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * (cell + 26)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, (name, im2) in enumerate(results):
        cx, cy = (i % cols) * cell, (i // cols) * (cell + 26)
        bg = Image.new('RGB', (cell, cell), (255, 255, 255))
        bd = ImageDraw.Draw(bg)
        s = 20
        for yy in range(0, cell, s):
            for xx in range(0, cell, s):
                if (xx // s + yy // s) % 2:
                    bd.rectangle([xx, yy, xx + s - 1, yy + s - 1], fill=(200, 200, 200))
        sc = min(cell / im2.width, cell / im2.height)
        thumb = im2.resize((round(im2.width * sc), round(im2.height * sc)), Image.LANCZOS)
        bg.paste(thumb, ((cell - thumb.width) // 2, (cell - thumb.height) // 2), thumb)
        sheet.paste(bg, (cx, cy))
        d.text((cx + 6, cy + cell + 4), name, fill=(0, 0, 0))
    # Wall tile swatch at the end.
    i = len(results)
    cx, cy = (i % cols) * cell, (i // cols) * (cell + 26)
    sheet.paste(tile.resize((cell, cell), Image.LANCZOS), (cx, cy))
    d.text((cx + 6, cy + cell + 4), 'dswall-vang-tile', fill=(0, 0, 0))
    sheet.save(CHECK)
    print('contact sheet:', CHECK)


if __name__ == '__main__':
    main()
