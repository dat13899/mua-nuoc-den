#!/usr/bin/env python3
"""Thu vien ve pixel chung cho hero v12 + NPC v12 (README muc 13/14).
Canvas 64x64, 1px = 1 don vi. Khong mo/xem/copy bat ky sheet cu nao.
Chi dung PIL + rect/mask + ban do ASCII.
"""
from PIL import Image, ImageDraw
import json, os

def hx(s):
    s = s.lstrip('#')
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), 255)

class C:
    """Mot khung 64x64."""
    def __init__(self, w=64, h=64):
        self.w, self.h = w, h
        self.im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.im.load()
    def set(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = c if len(c) == 4 else (c[0], c[1], c[2], 255)
    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return (0, 0, 0, 0)
    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)
    def hline(self, x0, x1, y, c):
        for x in range(x0, x1 + 1):
            self.set(x, y, c)
    def vline(self, x, y0, y1, c):
        for y in range(y0, y1 + 1):
            self.set(x, y, c)
    def mask_rect(self, x0, y0, x1, y1):
        return {(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)}
    def fill_mask(self, mask, c):
        for (x, y) in mask:
            self.set(x, y, c)
    def outline_mask(self, mask, dark, top=None, left=None):
        """Sel-out: vien ngoai = dark; mep tren dung `top`, mep trai dung `left`
        (neu cho). Vien chi to len pixel thuoc mask co ke trong suot."""
        for (x, y) in mask:
            nb = [(x, y - 1), (x, y + 1), (x - 1, y), (x + 1, y)]
            outside = [p for p in nb if p not in mask]
            if not outside:
                continue
            if top is not None and (x, y - 1) in outside and (x, y - 1) not in mask:
                # chi doi mau neu phia tren that su trong (khong phai phan khac cua mask)
                if self.get(x, y - 1)[3] == 0:
                    self.set(x, y, top); continue
            if left is not None and (x - 1, y) in outside:
                if self.get(x - 1, y)[3] == 0:
                    self.set(x, y, left); continue
            # neu co ke trong bat ky huong nao thi vien dark
            if any(self.get(px, py)[3] == 0 for (px, py) in outside):
                self.set(x, y, dark)
    def ascii(self, x0, y0, rows, cmap):
        """Ve ban do ASCII: moi ky tu 1px; '.'/' ' = trong suot."""
        for dy, row in enumerate(rows):
            for dx, ch in enumerate(row):
                if ch in ('.', ' '):
                    continue
                self.set(x0 + dx, y0 + dy, cmap[ch])
    def bbox(self):
        b = self.im.getbbox()
        return b  # (minX,minY,maxX,maxY) max exclusive
    def count_colors(self):
        return len({p for p in self.im.getdata() if p[3] > 0 for p in [p[:3]]})

def shade_block(cv, x0, y0, x1, y1, mid, light=None, dark=None, hi=None):
    """Khoi chu nhat co shading: tren sang, duoi toi, goc tren-trai diem sang."""
    cv.rect(x0, y0, x1, y1, mid)
    if light is not None:
        cv.hline(x0, x1, y0, light)
        cv.vline(x0, y0, y1, light)
    if dark is not None:
        cv.hline(x0, x1, y1, dark)
        cv.vline(x1, y0, y1, dark)
    if hi is not None:
        cv.set(x0, y0, hi)
        cv.set(x0 + 1, y0, hi)

def checker(cv, x0, y0, x1, y1, c1, c2, cell=2):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            cv.set(x, y, c1 if ((x - x0) // cell + (y - y0) // cell) % 2 == 0 else c2)

def arm(cv, x0, y0, x1, y1, w, c, c_dark, hand_c=None):
    """Tay: duong day 3-4px tu (x0,y0) den (x1,y1), dau tay = ban tay (neu cho)."""
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(steps + 1):
        t = i / steps
        cx = round(x0 + (x1 - x0) * t)
        cy = round(y0 + (y1 - y0) * t)
        for dy in range(-(w // 2), w // 2 + 1):
            for dx in range(-(w // 2), w // 2 + 1):
                if abs(dx) + abs(dy) <= w // 2 + 1:
                    cv.set(cx + dx, cy + dy, c)
    # vien toi o mep duoi-phai cua tay
    for i in range(steps + 1):
        t = i / steps
        cx = round(x0 + (x1 - x0) * t)
        cy = round(y0 + (y1 - y0) * t)
        cv.set(cx + w // 2, cy + w // 2, c_dark)
    if hand_c is not None:
        cv.rect(x1 - 1, y1 - 1, x1 + 1, y1 + 1, hand_c)

def build_sheet(frames, cols=8, frame_w=64, frame_h=64):
    """frames: list C (hoac None = o trong). Tra ve Image sheet."""
    rows = (len(frames) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * frame_w, rows * frame_h), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        if fr is None:
            continue
        sheet.paste(fr.im, ((i % cols) * frame_w, (i // cols) * frame_h), fr.im)
    return sheet

def write_json(path, image, frame_w, frame_h, anchor, anims, points, hitbox, hurtbox=None, directions=None):
    meta = {
        "image": image, "frameW": frame_w, "frameH": frame_h,
        "anchor": {"x": anchor[0], "y": anchor[1]},
        "directions": directions or ["S", "E", "N"],
        "flipForWest": True,
        "anims": anims,
        "points": points,
        "hitbox": {"x": hitbox[0], "y": hitbox[1], "w": hitbox[2], "h": hitbox[3]},
    }
    if hurtbox:
        meta["hurtbox"] = {"x": hurtbox[0], "y": hurtbox[1], "w": hurtbox[2], "h": hurtbox[3]}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta

def preview_strip(frames, out, scale=6, cols=8, labels=None, bg=(255, 255, 255, 255)):
    """Anh xem nhanh: cac khung phong to, nen cho san."""
    rows = (len(frames) + cols - 1) // cols
    W = cols * 64 * scale
    H = rows * 64 * scale
    im = Image.new("RGBA", (W, H), bg)
    for i, fr in enumerate(frames):
        if fr is None:
            continue
        big = fr.im.resize((64 * scale, 64 * scale), Image.NEAREST)
        im.paste(big, ((i % cols) * 64 * scale, (i // cols) * 64 * scale), big)
    im.save(out)
    return im

def preview_on_bg(frame, out, scale=8, bgs=None):
    """1 khung tren cac nen that (co, bun, nuoc, dem) + ban xam."""
    if bgs is None:
        bgs = [("co", (0x5f, 0x8e, 0x40)), ("bun", (0x9a, 0x75, 0x50)),
               ("nuoc", (0x3a, 0x6a, 0x78)), ("dem", (0x1a, 0x22, 0x20)),
               ("sang", (0xec, 0xe4, 0xd2))]
    n = len(bgs)
    cell = 64 * scale
    im = Image.new("RGBA", (cell * n, cell), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, (name, rgb) in enumerate(bgs):
        d.rectangle([i * cell, 0, (i + 1) * cell - 1, cell - 1], fill=rgb + (255,))
        big = frame.im.resize((cell, cell), Image.NEAREST)
        im.paste(big, (i * cell, 0), big)
    # hang xam o duoi: chuyen ca anh sang xam de kiem tuong phan
    gray = im.convert("L").convert("RGBA")
    out_im = Image.new("RGBA", (cell * n, cell * 2), (255, 255, 255, 255))
    out_im.paste(im, (0, 0))
    out_im.paste(gray, (0, cell))
    out_im.save(out)
    return out_im
