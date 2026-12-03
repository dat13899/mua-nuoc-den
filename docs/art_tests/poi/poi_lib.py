#!/usr/bin/env python3
"""POI redraw — thu vien chung (nhom 3). Python + PIL, 1px = 1 don vi.
Khong dung ban cu lam doi chieu. Dung charlib.C lam canvas.
Chay tung file build_*.py trong docs/art_tests/poi/ de ve tung nhom.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hero-v12'))
from charlib import C, hx, build_sheet, write_json  # noqa
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PIX = os.path.join(ROOT, 'public/assets/pixel')
SHEETS = os.path.join(ROOT, 'public/assets/sheets')
PREV = os.path.expanduser('~/workspace/pilot-previews/redraw-chars/poi')
os.makedirs(PREV, exist_ok=True)

# --- Bang mau chung POI: tai dung hex da co trong code + palette hero v12 ---
P = {
    'wood': hx('#5a3f28'), 'woodL': hx('#6a4a2a'), 'woodLL': hx('#7a5a3a'),
    'woodHi': hx('#8a6a44'), 'woodD': hx('#3a2410'), 'woodDD': hx('#241a12'),
    'bamboo': hx('#c8a860'), 'bambooD': hx('#a8884a'), 'bambooDD': hx('#8a6a34'),
    'bambooDDD': hx('#6a4a24'),
    'stoneL': hx('#a8a898'), 'stone': hx('#8a8a80'), 'stoneD': hx('#5c5a52'),
    'stoneDD': hx('#7a7064'), 'stoneDDD': hx('#5a5248'),
    'brick': hx('#8a3a26'), 'brickL': hx('#a8322a'), 'brickLL': hx('#c84a3a'),
    'brickD': hx('#6b2a24'), 'brickDD': hx('#4a1a16'),
    'red': hx('#c8281e'), 'redL': hx('#d84030'), 'redD': hx('#a8322a'),
    'gold': hx('#d9a441'), 'goldL': hx('#e8c040'), 'goldD': hx('#c9a24a'),
    'cream': hx('#ece4d2'), 'creamD': hx('#e8dcc0'), 'creamDD': hx('#b9ad8c'),
    'paperD': hx('#8a7a5a'), 'paperL': hx('#d8c8a0'),
    'water': hx('#3a6a78'), 'waterD': hx('#2a5a7a'), 'waterDD': hx('#141c2e'),
    'waterHi': hx('#8ac0d0'), 'waterHi2': hx('#c8e8f0'),
    'fire': hx('#ffb84d'), 'fireL': hx('#ffd27a'), 'fireM': hx('#ff9a4a'),
    'fireD': hx('#d94a38'), 'ember': hx('#c8281e'),
    'glaze': hx('#6a3a1e'), 'glazeL': hx('#8a5a32'), 'glazeD': hx('#4a2a14'),
    'glazeDD': hx('#5a3018'),
    'moss': hx('#5a7a4a'), 'mossD': hx('#3a5a2a'), 'leaf': hx('#5f8e40'),
    'leafD': hx('#3f6a34'), 'mud': hx('#9a7550'), 'mudD': hx('#4d3a29'),
    'metal': hx('#6a7074'), 'metalL': hx('#8a9094'), 'metalD': hx('#4a5054'),
    'dark': hx('#262422'), 'dark2': hx('#1c1612'), 'ink': hx('#34281a'),
    'fish': hx('#6a7a8a'), 'fishD': hx('#2a3a4a'),
    'orange': hx('#c86a1a'), 'green': hx('#4a8a3a'), 'blue': hx('#3d6a8a'),
    'smoke': hx('#b9b0a0'),
}


def shade_box(cv, x0, y0, x1, y1, mid, light=None, dark=None):
    """Khoi co shading sang tren-trai (R5)."""
    cv.rect(x0, y0, x1, y1, mid)
    if light is not None:
        cv.hline(x0, x1, y0, light)
        cv.vline(x0, y0, y1, light)
    if dark is not None:
        cv.hline(x0, x1, y1, dark)
        cv.vline(x1, y0, y1, dark)


def ellipse(cv, cx, cy, rx, ry, c):
    """Ellip dac (toa do tam + ban kinh)."""
    for y in range(cy - ry, cy + ry + 1):
        for x in range(cx - rx, cx + rx + 1):
            dx = (x - cx) / max(rx, 1)
            dy = (y - cy) / max(ry, 1)
            if dx * dx + dy * dy <= 1.0:
                cv.set(x, y, c)


def ellipse_outline(cv, cx, cy, rx, ry, c, thick=1):
    for y in range(cy - ry - thick, cy + ry + thick + 1):
        for x in range(cx - rx - thick, cx + rx + thick + 1):
            dx = (x - cx) / max(rx, 1)
            dy = (y - cy) / max(ry, 1)
            d = dx * dx + dy * dy
            if 1.0 - 0.45 <= d <= 1.0 + 0.45:
                cv.set(x, y, c)


def sel_out(cv, dark=None, light=None):
    """Vien sel-out (R6): pixel co ke trong suot -> vien = dark, tru mep tren
    dung light neu cho. CHI vien khi vat day >= 2px theo huong do (vat mong
    1px nhu day thung, luoi, gay giu nguyen mau, khong bi nhuom den)."""
    dark = dark or P['dark']
    w, h = cv.w, cv.h
    src = [[cv.get(x, y) for x in range(w)] for y in range(h)]

    def opaque(x, y):
        return 0 <= x < w and 0 <= y < h and src[y][x][3] > 0

    for y in range(h):
        for x in range(w):
            if src[y][x][3] == 0:
                continue
            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                nx, ny = x + dx, y + dy
                if opaque(nx, ny):
                    continue
                # ke trong o huong (dx,dy): chi vien neu vat day >= 2px
                # ve huong nguoc lai
                if opaque(x - dx, y - dy) and opaque(x - 2 * dx, y - 2 * dy):
                    if light is not None and dy == -1:
                        cv.set(x, y, light)
                    else:
                        cv.set(x, y, dark)
                    break


def save_sheet(name, frames, fw, fh, anchor, anims, outdir=PIX, hitbox=None):
    """frames: list C theo thu tu hang (1 khung/hang, hoac nhieu cot cho fire).
    Ghi PNG + JSON, tra ve (png_path, json_path)."""
    cols = max(1, len(frames) // len(anims)) if anims else len(frames)
    # build_sheet xep theo cols; voi 1 khung/hang thi cols=1
    sheet = build_sheet(frames, cols=cols, frame_w=fw, frame_h=fh)
    png = os.path.join(outdir, name + '.png')
    sheet.save(png)
    jpath = os.path.join(outdir, name + '.json')
    hb = hitbox or (2, 2, fw - 4, fh - 4)
    write_json(jpath, name + '.png', fw, fh, anchor, anims,
               {'hand': {}, 'head': {}, 'eyes': {}}, hb)
    ncolors = len({p[:3] for p in sheet.getdata() if p[3] > 0})
    print(f'{name}: {sheet.size[0]}x{sheet.size[1]} frames={len(frames)} colors={ncolors}')
    return png, jpath


def preview_frames(name, frames, fw, fh, scale=6):
    """Anh tong hop: cac khung phong to tren nen co/bun/nuoc/dem + hang xam,
    + hang silhouette 24x24. Luu vao PREV/<name>/."""
    d = os.path.join(PREV, name)
    os.makedirs(d, exist_ok=True)
    bgs = [('co', (0x5f, 0x8e, 0x40)), ('bun', (0x9a, 0x75, 0x50)),
           ('nuoc', (0x3a, 0x6a, 0x78)), ('dem', (0x24, 0x2e, 0x2a)),
           ('sang', (0xec, 0xe4, 0xd2))]
    cell_w, cell_h = fw * scale, fh * scale
    n = len(frames)
    W = cell_w * len(bgs)
    H = cell_h * (n + 1)
    im = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    dr = ImageDraw.Draw(im)
    for r, fr in enumerate(frames):
        for i, (bn, rgb) in enumerate(bgs):
            dr.rectangle([i * cell_w, r * cell_h, (i + 1) * cell_w - 1, (r + 1) * cell_h - 1],
                         fill=rgb + (255,))
            big = fr.im.resize((cell_w, cell_h), Image.NEAREST)
            im.paste(big, (i * cell_w, r * cell_h), big)
    # hang xam: toan bo anh tren chuyen xam
    gray = im.crop((0, 0, W, cell_h * n)).convert('L').convert('RGBA')
    im.paste(gray, (0, cell_h * n))
    out = os.path.join(d, name + '-preview.png')
    im.save(out)
    # silhouette 24x24: alpha -> den dac, thu nho
    sil = Image.new('RGBA', (24 * n, 24), (255, 255, 255, 255))
    for i, fr in enumerate(frames):
        a = fr.im.split()[3].point(lambda v: 255 if v else 0)
        mask = Image.new('RGBA', (fw, fh), (0, 0, 0, 0))
        mask.putalpha(a)
        blk = Image.new('RGBA', (fw, fh), (0x26, 0x24, 0x22, 255))
        blk.putalpha(a)
        small = blk.resize((24, 24), Image.NEAREST)
        sil.paste(small, (i * 24, 0), small)
    sil_big = sil.resize((24 * n * 8, 24 * 8), Image.NEAREST)
    sil_big.save(os.path.join(d, name + '-silhouette24.png'))
    print('preview:', out)
    return out
