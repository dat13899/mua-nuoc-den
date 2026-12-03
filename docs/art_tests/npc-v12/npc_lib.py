#!/usr/bin/env python3
"""Thu vien ve NPC v12 (README muc 13/14). Khong dung sheet cu lam doi chieu.
Canvas 64x64, neo (32,61), nguoi lon cao ~51px (dau y11..chan y61).
Dung charlib.C + rect/mask + ban do ASCII cho mat.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hero-v12'))
from charlib import C, hx, build_sheet, write_json, preview_strip, preview_on_bg

# --- Bang mau chung: 4 tong/vat lieu, hue-shift (sang am, toi lanh) ---
PAL = {
    "skinL": hx("#e8bd8a"), "skin": hx("#c98e5c"), "skinD": hx("#a06a3e"), "skinDD": hx("#7c4a28"),
    "blush": hx("#c96a4a"),
    "hairL": hx("#4a3826"), "hair": hx("#2c241e"), "hairD": hx("#1c1612"), "hairDD": hx("#120e0b"),
    "greyL": hx("#d8d2c4"), "grey": hx("#b0aa9c"), "greyD": hx("#8a8478"), "greyDD": hx("#5e5a50"),
    "strawL": hx("#efe0a8"), "straw": hx("#d9c078"), "strawD": hx("#a88a52"), "strawDD": hx("#6a5230"),
    "pants": hx("#3a322a"), "pantsD": hx("#2a2420"), "pantsDD": hx("#1e1a16"),
    "shoe": hx("#241a12"), "shoeD": hx("#14100c"),
    "lash": hx("#1c1612"), "iris": hx("#4a2c14"), "eyeHi": hx("#f2e8cc"), "eyeLo": hx("#e8dcc0"),
    "mouth": hx("#7c3a30"), "mouthD": hx("#5a2a20"),
    "rimWarm": hx("#ffd27a"), "rimCool": hx("#8fbcae"),
    "wood": hx("#8a6a34"), "woodD": hx("#5a4226"),
    "steel": hx("#8a94a0"), "steelD": hx("#5a626e"),
    "glass": hx("#d8d2c4"),
    "red": hx("#c83a2a"), "redD": hx("#8a2a1c"),
    "lantern": hx("#ffb84d"), "lanternL": hx("#ffd27a"), "lanternD": hx("#c8822a"),
    "leaf": hx("#5a8a44"), "leafL": hx("#7aa85e"),
    "white": hx("#ece4d2"),
}

EYE = [".###.", "#####", "#HII#", "#III#", "#IIh#", ".###."]
EYE_CLOSED = [".....", ".....", ".###.", ".....", ".....", "....."]
EYE_MAP = {"#": PAL["lash"], "I": PAL["iris"], "H": PAL["eyeHi"], "h": PAL["eyeLo"]}
assert all(len(r) == 5 for r in EYE) and all(len(r) == 5 for r in EYE_CLOSED)

def shirt(spec):
    """4 tong ao theo spec: (L, M, D, DD)."""
    return spec["shirt"]

def _selout(cv, mask, dark, light=None):
    cv.outline_mask(mask, dark, top=light)

def head_S(cv, spec, dy=0, blink=False, mouth="flat", brow="normal"):
    """Dau huong S. Dau: x22..41, y11+dy..32+dy."""
    P = PAL; S = shirt(spec)
    y0 = 11 + dy
    # toc sau (neu toc dai/bui): ve truoc mat
    if spec.get("hair") in ("long", "braid"):
        m = set()
        m |= cv.mask_rect(21, y0 + 2, 23, y0 + 16)
        m |= cv.mask_rect(40, y0 + 2, 42, y0 + 16)
        cv.fill_mask(m, P["hairD"])
    # mat
    fm = set()
    fm |= cv.mask_rect(22, y0, 41, y0 + 17)
    fm |= cv.mask_rect(24, y0 + 18, 39, y0 + 20)
    cv.fill_mask(fm, P["skin"])
    for y in range(y0, y0 + 18):
        cv.set(22, y, P["skinL"])
    for y in range(y0, y0 + 18):
        cv.set(41, y, P["skinD"])
    cv.hline(24, 39, y0 + 20, P["skinD"])
    _selout(cv, fm, P["skinDD"])
    # toc mai / toc truoc theo kieu
    ht = spec.get("hair", "short")
    if ht == "short":
        cv.rect(23, y0, 40, y0 + 2, P["hair"])
        cv.rect(22, y0, 23, y0 + 7, P["hair"]); cv.rect(40, y0, 41, y0 + 7, P["hair"])
        cv.set(24, y0, P["hairL"]); cv.set(39, y0, P["hairL"])
    elif ht == "long":
        cv.rect(23, y0, 40, y0 + 2, P["hair"])
        cv.rect(22, y0, 23, y0 + 9, P["hair"]); cv.rect(40, y0, 41, y0 + 9, P["hair"])
        cv.set(24, y0, P["hairL"]); cv.set(39, y0, P["hairL"])
    elif ht == "braid":
        cv.rect(23, y0, 40, y0 + 2, P["hair"])
        cv.rect(22, y0, 23, y0 + 8, P["hair"])
        # bim tet ben phai: xuong toi vai
        cv.rect(40, y0 + 3, 43, y0 + 22, P["hair"])
        for yy in range(y0 + 5, y0 + 21, 4):
            cv.set(41, yy, P["hairL"]); cv.set(42, yy + 2, P["hairL"])
        cv.rect(40, y0 + 22, 43, y0 + 23, P["red"])
        cv.set(24, y0, P["hairL"])
    elif ht == "bun":
        cv.rect(23, y0, 40, y0 + 2, P["greyD"])
        cv.rect(22, y0, 23, y0 + 6, P["greyD"]); cv.rect(40, y0, 41, y0 + 6, P["greyD"])
        cv.set(24, y0, P["greyL"]); cv.set(39, y0, P["greyL"])
        # bui toc lo tren dinh dau (doc duoc tu S)
        bm = cv.mask_rect(28, y0 - 3, 35, y0 - 1)
        cv.fill_mask(bm, P["grey"]); cv.set(30, y0 - 2, P["greyL"])
        _selout(cv, bm, P["greyDD"])
    elif ht == "grey_short":
        cv.rect(23, y0, 40, y0 + 2, P["grey"])
        cv.rect(22, y0, 23, y0 + 6, P["grey"]); cv.rect(40, y0, 41, y0 + 6, P["grey"])
        cv.set(24, y0, P["greyL"]); cv.set(39, y0, P["greyL"])
    elif ht == "bald":
        cv.rect(22, y0 + 2, 23, y0 + 6, P["grey"])
        cv.rect(40, y0 + 2, 41, y0 + 6, P["grey"])
        cv.set(24, y0, P["skinL"]); cv.set(39, y0, P["skinL"])
    # mat 5x6, hai diem sang
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(25, y0 + 10, emap, EYE_MAP)
    cv.ascii(34, y0 + 10, emap, EYE_MAP)
    # long may
    by = y0 + 8
    if brow == "angry":
        cv.hline(25, 28, by, P["lash"]); cv.set(28, by + 1, P["lash"])
        cv.hline(35, 38, by, P["lash"]); cv.set(35, by + 1, P["lash"])
    else:
        cv.hline(25, 28, by, P["lash"]); cv.hline(35, 38, by, P["lash"])
    # kinh tron (chi vien, khong to dac)
    if spec.get("glasses"):
        for (ex, ey) in ((25, y0 + 10), (34, y0 + 10)):
            cv.rect(ex - 1, ey - 1, ex + 5, ey - 1, P["glass"])
            cv.rect(ex - 1, ey + 6, ex + 5, ey + 6, P["glass"])
            cv.vline(ex - 1, ey, ey + 5, P["glass"])
            cv.vline(ex + 5, ey, ey + 5, P["glass"])
        cv.hline(30, 33, y0 + 13, P["glass"])
        cv.set(24, y0 + 13, P["glass"]); cv.set(39, y0 + 13, P["glass"])
    # mui 2px
    cv.set(31, y0 + 16, P["skinD"]); cv.set(32, y0 + 16, P["skinD"])
    cv.set(31, y0 + 17, P["skinL"])
    # mieng
    my = y0 + 19
    if mouth == "smile":
        cv.set(29, my, P["mouth"]); cv.set(34, my, P["mouth"]); cv.hline(30, 33, my + 1, P["mouth"])
    elif mouth == "open":
        cv.rect(30, my, 33, my + 1, P["mouthD"])
    else:
        cv.hline(30, 33, my, P["mouth"])
    # nep nhan tuoi gia + ma hong tre
    if spec.get("old"):
        cv.hline(26, 29, y0 + 17, P["skinD"]); cv.hline(34, 37, y0 + 17, P["skinD"])
        cv.hline(26, 37, y0 + 4, P["skinD"])
        cv.set(24, y0 + 18, P["blush"]); cv.set(39, y0 + 18, P["blush"])
    elif spec.get("young"):
        cv.set(24, y0 + 17, P["blush"]); cv.set(39, y0 + 17, P["blush"])
    # rau
    if spec.get("beard") == "white_long":
        bm = set()
        bm |= cv.mask_rect(26, y0 + 19, 37, y0 + 27)
        bm |= cv.mask_rect(28, y0 + 28, 35, y0 + 29)
        cv.fill_mask(bm, P["white"])
        for xx in (28, 32, 35):
            cv.vline(xx, y0 + 20, y0 + 27, P["grey"])
        cv.hline(28, 35, y0 + 29, P["greyD"])
    elif spec.get("beard") == "short":
        cv.rect(27, y0 + 19, 36, y0 + 21, P["hairD"])
        cv.set(29, y0 + 20, P["hairL"]); cv.set(33, y0 + 20, P["hairL"])
    # co
    cv.rect(29, y0 + 21, 34, y0 + 22, P["skinD"])
    cv.set(29, y0 + 21, P["skin"]); cv.set(30, y0 + 21, P["skin"])
    # rim sang tren-trai
    cv.set(23, y0 + 1, P["rimWarm"]); cv.set(24, y0, P["rimWarm"])

def head_E(cv, spec, dy=0, blink=False, mouth="flat"):
    """Dau huong E (nhin phai). Dau x24..44, y11+dy..32+dy."""
    P = PAL
    y0 = 11 + dy
    ht = spec.get("hair", "short")
    hair_c = P["grey"] if ht in ("bun", "grey_short") else P["hair"]
    hair_d = P["greyD"] if ht in ("bun", "grey_short") else P["hairD"]
    hair_l = P["greyL"] if ht in ("bun", "grey_short") else P["hairL"]
    if ht in ("long", "braid"):
        m = cv.mask_rect(23, y0 + 2, 26, y0 + 18)
        cv.fill_mask(m, hair_d)
    fm = set()
    fm |= cv.mask_rect(24, y0, 42, y0 + 17)
    fm |= cv.mask_rect(26, y0 + 18, 39, y0 + 20)
    fm |= cv.mask_rect(43, y0 + 14, 44, y0 + 16)  # mui nho ra
    cv.fill_mask(fm, P["skin"])
    for y in range(y0, y0 + 18):
        cv.set(24, y, P["skinL"])
    cv.hline(26, 39, y0 + 20, P["skinD"])
    _selout(cv, fm, P["skinDD"])
    if ht == "braid":
        cv.rect(40, y0 + 3, 43, y0 + 22, P["hair"])
        for yy in range(y0 + 5, y0 + 21, 4):
            cv.set(41, yy, P["hairL"])
        cv.rect(40, y0 + 22, 43, y0 + 23, P["red"])
    elif ht == "bun":
        bm = cv.mask_rect(22, y0 + 2, 26, y0 + 6)
        cv.fill_mask(bm, P["grey"]); cv.set(23, y0 + 2, P["greyL"])
    elif ht in ("short", "long", "grey_short"):
        cv.rect(24, y0, 27, y0 + 2, hair_c)
        cv.rect(23, y0, 24, y0 + 12, hair_c)
        cv.set(23, y0 + 3, hair_l)
    elif ht == "bald":
        cv.rect(23, y0 + 2, 24, y0 + 6, P["grey"])
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(35, y0 + 10, emap, EYE_MAP)
    cv.hline(35, 38, y0 + 8, P["lash"])
    if spec.get("glasses"):
        cv.rect(34, y0 + 9, 40, y0 + 9, P["glass"])
        cv.rect(34, y0 + 16, 40, y0 + 16, P["glass"])
        cv.vline(34, y0 + 10, y0 + 15, P["glass"])
        cv.vline(40, y0 + 10, y0 + 15, P["glass"])
        cv.set(34, y0 + 13, P["glass"])
    cv.set(43, y0 + 15, P["skinD"]); cv.set(44, y0 + 15, P["skinD"])
    my = y0 + 19
    if mouth == "smile":
        cv.set(40, my, P["mouth"]); cv.hline(41, 42, my + 1, P["mouth"])
    elif mouth == "open":
        cv.rect(40, my, 42, my + 1, P["mouthD"])
    else:
        cv.hline(40, 42, my, P["mouth"])
    if spec.get("old"):
        cv.hline(36, 39, y0 + 17, P["skinD"])
        cv.hline(26, 39, y0 + 4, P["skinD"])
    elif spec.get("young"):
        cv.set(26, y0 + 17, P["blush"])
    if spec.get("beard") == "white_long":
        bm = set()
        bm |= cv.mask_rect(30, y0 + 19, 41, y0 + 27)
        bm |= cv.mask_rect(32, y0 + 28, 39, y0 + 29)
        cv.fill_mask(bm, P["white"])
        for xx in (32, 36, 39):
            cv.vline(xx, y0 + 20, y0 + 27, P["grey"])
    elif spec.get("beard") == "short":
        cv.rect(31, y0 + 19, 41, y0 + 21, P["hairD"])
    cv.rect(29, y0 + 21, 34, y0 + 22, P["skinD"])
    cv.set(25, y0 + 1, P["rimWarm"])

def head_N(cv, spec, dy=0):
    """Huong N: gay/toc/lung ao. Dau x22..41, y11+dy..32+dy."""
    P = PAL
    y0 = 11 + dy
    ht = spec.get("hair", "short")
    if ht in ("bun", "grey_short"):
        c, cd, cl = P["grey"], P["greyD"], P["greyL"]
    elif ht == "bald":
        c, cd, cl = P["grey"], P["greyD"], P["greyL"]
    else:
        c, cd, cl = P["hair"], P["hairD"], P["hairL"]
    hm = set()
    hm |= cv.mask_rect(22, y0, 41, y0 + 17)
    hm |= cv.mask_rect(24, y0 + 18, 39, y0 + 20)
    cv.fill_mask(hm, c)
    for x in (25, 29, 33, 37):
        cv.vline(x, y0 + 2, y0 + 12, cl)
    cv.vline(31, y0 + 2, y0 + 10, cd)
    _selout(cv, hm, cd)
    if ht == "braid":
        cv.rect(29, y0 + 14, 34, y0 + 26, P["hair"])
        for yy in range(y0 + 16, y0 + 25, 4):
            cv.set(30, yy, P["hairL"]); cv.set(32, yy + 2, P["hairL"])
        cv.rect(29, y0 + 26, 34, y0 + 27, P["red"])
    elif ht == "bun":
        bm = cv.mask_rect(28, y0 - 2, 35, y0 + 3)
        cv.fill_mask(bm, P["grey"]); cv.set(30, y0 - 1, P["greyL"])
        _selout(cv, bm, P["greyDD"])
    elif ht == "long":
        cv.rect(22, y0 + 10, 41, y0 + 22, P["hairD"])
        for x in (25, 31, 37):
            cv.vline(x, y0 + 11, y0 + 20, P["hairL"])
    cv.rect(29, y0 + 21, 34, y0 + 22, cd)
    cv.set(23, y0 + 1, P["rimWarm"])

def hat_layer(cv, spec, direction, dy=0):
    """Mu/khan doi dau — ve SAU dau (che dinh dau)."""
    P = PAL; y0 = 11 + dy
    hat = spec.get("hat")
    if hat == "nonla":
        # non la: vanh rong, chop thap (khong doi tong chieu cao nhan vat
        # qua 4px so voi 51 — check_sheet do ca mu)
        x0 = 16 if direction == "E" else 14
        x1 = 50
        m = set()
        m |= cv.mask_rect(x0 + 8, y0 - 3, x1 - 8, y0 - 3)
        m |= cv.mask_rect(x0 + 4, y0 - 2, x1 - 4, y0 - 2)
        m |= cv.mask_rect(x0 + 1, y0 - 1, x1 - 1, y0 - 1)
        m |= cv.mask_rect(x0, y0, x1, y0)
        for (x, y) in list(m):
            cv.set(x, y, P["straw"] if (x + y) % 3 else P["strawL"])
        cv.hline(x0 + 1, x1 - 1, y0 - 1, P["strawD"])
        cv.hline(x0 + 8, x1 - 8, y0 - 3, P["strawD"])
        _selout(cv, m, P["strawDD"])
        cv.set(x0 + 10, y0 - 3, P["rimWarm"])
        # day deo non xuong cam
        if direction == "S":
            cv.vline(43, y0 + 8, y0 + 18, P["strawD"])
            cv.set(43, y0 + 19, P["red"])
        elif direction == "E":
            cv.vline(44, y0 + 8, y0 + 18, P["strawD"])
    elif hat == "khan_ran_xanh":
        # khan ran xanh quan dau: mu tron + nut ben
        m = set()
        m |= cv.mask_rect(23, y0 - 1, 40, y0 + 3)
        m |= cv.mask_rect(21, y0 + 2, 42, y0 + 5)
        for (x, y) in list(m):
            cv.set(x, y, hx("#2a6a8a") if ((x - 21) // 2 + (y - y0) // 2) % 2 == 0 else hx("#4a9aba"))
        _selout(cv, m, hx("#1e4a62"))
        if direction == "S":
            cv.rect(40, y0 + 4, 44, y0 + 9, hx("#2a6a8a"))
            cv.set(41, y0 + 5, hx("#4a9aba"))
        cv.set(24, y0, P["rimWarm"])
    elif hat == "cap":
        # mu coi xanh la (linh gac)
        m = set()
        m |= cv.mask_rect(23, y0 - 1, 40, y0 + 3)
        m |= cv.mask_rect(21, y0 + 2, 42, y0 + 4)
        cv.fill_mask(m, hx("#4a6a3c"))
        cv.hline(23, 40, y0 - 1, hx("#6a8a54"))
        _selout(cv, m, hx("#2e4426"))
        if direction == "E":
            cv.rect(40, y0 + 3, 46, y0 + 5, hx("#4a6a3c"))
    elif hat == "headband":
        # bang do do ngang tran (tho)
        cv.rect(22, y0 + 3, 41, y0 + 5, P["red"])
        cv.set(23, y0 + 3, hx("#e86a5a"))
        if direction == "S":
            cv.rect(40, y0 + 5, 43, y0 + 8, P["red"])
    elif hat == "khan_trang":
        m = set()
        m |= cv.mask_rect(23, y0 - 1, 40, y0 + 3)
        m |= cv.mask_rect(21, y0 + 2, 42, y0 + 5)
        cv.fill_mask(m, P["white"])
        cv.hline(23, 40, y0 + 5, P["grey"])
        _selout(cv, m, P["greyD"])
    elif hat == "khan_nau":
        m = set()
        m |= cv.mask_rect(23, y0 - 1, 40, y0 + 3)
        m |= cv.mask_rect(21, y0 + 2, 42, y0 + 5)
        cv.fill_mask(m, hx("#6a4a2e"))
        cv.hline(23, 40, y0 + 1, hx("#8a6a44"))
        _selout(cv, m, hx("#4a3018"))

def body_S(cv, spec, dy=0, legL=0, legR=0, liftL=False, liftR=False,
           armL="down", armR="down", talk=False):
    """Than huong S. Than y33+dy..47+dy; chan y48..61."""
    P = PAL; L, M, D, DD = shirt(spec)
    yT = 33 + dy
    old = spec.get("old", False)
    belly = spec.get("belly", False)
    w0 = 20 if not belly else 18
    w1 = 43 if not belly else 45
    # chan truoc (ve truoc than)
    for (lx, off, lift) in ((24, legL, liftL), (34, legR, liftR)):
        yB = 61 if not lift else 59
        lm = set()
        lm |= cv.mask_rect(lx + off, 48, lx + 5 + off, yB - 2)
        lm |= cv.mask_rect(lx + off, yB - 1, lx + 5 + off, yB)
        cv.fill_mask(lm, P["pants"])
        cv.set(lx + 1 + off, 49, P["pantsD"])
        cv.rect(lx + off, yB - 1, lx + 5 + off, yB, P["shoe"])
        _selout(cv, lm, P["pantsDD"])
    # than ao
    bm = set()
    bm |= cv.mask_rect(w0, yT + 1, w1, yT + 13)
    bm |= cv.mask_rect(w0 + 2, yT, w1 - 2, yT)
    bm |= cv.mask_rect(w0 + 1, yT + 13, w1 - 1, yT + 14)
    if belly:
        bm |= cv.mask_rect(w0 - 1, yT + 8, w1 + 1, yT + 12)
    cv.fill_mask(bm, M)
    # sang trai, toi phai
    for y in range(yT + 1, yT + 14):
        cv.set(w0, y, L)
    for y in range(yT + 1, yT + 14):
        cv.set(w1, y, D)
    cv.hline(w0 + 2, w1 - 2, yT, L)
    cv.hline(w0 + 1, w1 - 1, yT + 14, D)
    # co ao + cuc + tui
    cv.rect(29, yT + 1, 34, yT + 3, D)
    cv.set(31, yT + 5, P["white"]); cv.set(31, yT + 9, P["white"])
    cv.rect(24, yT + 8, 27, yT + 11, D)
    cv.hline(24, 27, yT + 8, L)
    # nep gap ao
    cv.vline(26, yT + 4, yT + 12, D); cv.vline(37, yT + 4, yT + 12, D)
    _selout(cv, bm, DD)
    # khan choang (Ba Hai) / ao dai (Ong Ba): phu vai
    if spec.get("shawl"):
        sm = cv.mask_rect(w0 - 1, yT, w1 + 1, yT + 6)
        cv.fill_mask(sm, spec["shawl"])
        cv.hline(w0, w1, yT + 6, spec["shawl_dark"])
        _selout(cv, sm, spec["shawl_dark"])
    # tay
    _arm_S(cv, spec, "L", armL, dy, talk)
    _arm_S(cv, spec, "R", armR, dy, talk)
    # rim
    cv.set(w0, yT + 1, P["rimWarm"])
    return yT

def _arm_S(cv, spec, side, pose, dy=0, talk=False):
    P = PAL; L, M, D, DD = shirt(spec)
    yT = 33 + dy
    x0 = 17 if side == "L" else 42
    if pose == "down":
        am = cv.mask_rect(x0, yT + 2, x0 + 3, yT + 13)
        cv.fill_mask(am, M)
        cv.set(x0, yT + 3, L)
        cv.rect(x0, yT + 13, x0 + 3, yT + 15, P["skin"])
        _selout(cv, am, DD)
    elif pose == "swing_f":
        am = cv.mask_rect(x0 - 1, yT + 2, x0 + 2, yT + 12)
        cv.fill_mask(am, M)
        cv.rect(x0 - 1, yT + 12, x0 + 2, yT + 14, P["skin"])
        _selout(cv, am, DD)
    elif pose == "swing_b":
        am = cv.mask_rect(x0 + 1, yT + 2, x0 + 4, yT + 12)
        cv.fill_mask(am, M)
        cv.rect(x0 + 1, yT + 12, x0 + 4, yT + 14, P["skin"])
        _selout(cv, am, DD)
    elif pose == "wave":
        # tay giơ cao
        am = set()
        am |= cv.mask_rect(x0, yT - 8, x0 + 3, yT + 2)
        cv.fill_mask(am, M)
        cv.rect(x0, yT - 11, x0 + 3, yT - 8, P["skin"])
        cv.set(x0 + 1, yT - 11, P["skinL"])
        _selout(cv, am, DD)
    elif pose == "talk":
        am = cv.mask_rect(x0, yT + 2, x0 + 3, yT + 8)
        cv.fill_mask(am, M)
        cv.rect(x0, yT + 8, x0 + 3, yT + 10, P["skin"])
        _selout(cv, am, DD)

def body_E(cv, spec, dy=0, legL=0, legR=0, liftL=False, liftR=False,
           arm="down", talk=False):
    """Than huong E. Than x26..40, y33+dy..47+dy."""
    P = PAL; L, M, D, DD = shirt(spec)
    yT = 33 + dy
    belly = spec.get("belly", False)
    x0, x1 = (25, 41) if belly else (26, 40)
    # tay xa (toi hon) ve truoc
    am = cv.mask_rect(27, yT + 2, 30, yT + 12)
    cv.fill_mask(am, D)
    cv.rect(27, yT + 12, 30, yT + 14, P["skinD"])
    # chan nhin ngang: 2 chan chong nhau (chan sau toi hon, lech 3px),
    # di thi chan truoc buoc toi, chan sau buoc lui.
    for (lx, off, lift, col) in ((29, legL, liftL, P["pantsD"]), (32, legR, liftR, P["pants"])):
        yB = 61 if not lift else 59
        lm = cv.mask_rect(lx + off, 48, lx + 4 + off, yB)
        cv.fill_mask(lm, col)
        cv.rect(lx + off, yB - 1, lx + 4 + off, yB, P["shoe"])
        _selout(cv, lm, P["pantsDD"])
    bm = set()
    bm |= cv.mask_rect(x0, yT + 1, x1, yT + 13)
    bm |= cv.mask_rect(x0 + 2, yT, x1 - 2, yT)
    bm |= cv.mask_rect(x0 + 1, yT + 13, x1 - 1, yT + 14)
    if belly:
        bm |= cv.mask_rect(x0 - 1, yT + 8, x1 + 1, yT + 12)
    cv.fill_mask(bm, M)
    for y in range(yT + 1, yT + 14):
        cv.set(x0, y, L)
    cv.hline(x0 + 2, x1 - 2, yT, L)
    cv.hline(x0 + 1, x1 - 1, yT + 14, D)
    cv.rect(31, yT + 1, 33, yT + 3, D)
    cv.set(32, yT + 5, P["white"])
    cv.vline(29, yT + 4, yT + 12, D)
    _selout(cv, bm, DD)
    if spec.get("shawl"):
        sm = cv.mask_rect(x0 - 1, yT, x1 + 1, yT + 6)
        cv.fill_mask(sm, spec["shawl"])
        cv.hline(x0, x1, yT + 6, spec["shawl_dark"])
        _selout(cv, sm, spec["shawl_dark"])
    # tay gan
    if arm == "down":
        am = cv.mask_rect(36, yT + 2, 39, yT + 13)
        cv.fill_mask(am, M)
        cv.set(36, yT + 3, L)
        cv.rect(36, yT + 13, 39, yT + 15, P["skin"])
        _selout(cv, am, DD)
    elif arm == "swing_f":
        am = cv.mask_rect(38, yT + 2, 41, yT + 12)
        cv.fill_mask(am, M)
        cv.rect(38, yT + 12, 41, yT + 14, P["skin"])
        _selout(cv, am, DD)
    elif arm == "swing_b":
        am = cv.mask_rect(34, yT + 2, 37, yT + 12)
        cv.fill_mask(am, M)
        cv.rect(34, yT + 12, 37, yT + 14, P["skin"])
        _selout(cv, am, DD)
    elif arm == "wave":
        am = cv.mask_rect(36, yT - 8, 39, yT + 2)
        cv.fill_mask(am, M)
        cv.rect(36, yT - 11, 39, yT - 8, P["skin"])
        cv.set(37, yT - 11, P["skinL"])
        _selout(cv, am, DD)
    elif arm == "talk":
        am = cv.mask_rect(36, yT + 2, 39, yT + 8)
        cv.fill_mask(am, M)
        cv.rect(36, yT + 8, 39, yT + 10, P["skin"])
        _selout(cv, am, DD)
    cv.set(x0, yT + 1, P["rimWarm"])
    return yT

def body_N(cv, spec, dy=0, legL=0, legR=0, liftL=False, liftR=False):
    """Than huong N: lung ao, khong mat."""
    P = PAL; L, M, D, DD = shirt(spec)
    yT = 33 + dy
    belly = spec.get("belly", False)
    w0 = 20 if not belly else 18
    w1 = 43 if not belly else 45
    for (lx, off, lift) in ((24, legL, liftL), (34, legR, liftR)):
        yB = 61 if not lift else 59
        lm = cv.mask_rect(lx + off, 48, lx + 5 + off, yB)
        cv.fill_mask(lm, P["pants"])
        cv.rect(lx + off, yB - 1, lx + 5 + off, yB, P["shoe"])
        _selout(cv, lm, P["pantsDD"])
    bm = set()
    bm |= cv.mask_rect(w0, yT + 1, w1, yT + 13)
    bm |= cv.mask_rect(w0 + 2, yT, w1 - 2, yT)
    bm |= cv.mask_rect(w0 + 1, yT + 13, w1 - 1, yT + 14)
    if belly:
        bm |= cv.mask_rect(w0 - 1, yT + 8, w1 + 1, yT + 12)
    cv.fill_mask(bm, M)
    for y in range(yT + 1, yT + 14):
        cv.set(w0, y, L)
    cv.hline(w0 + 2, w1 - 2, yT, L)
    cv.hline(w0 + 1, w1 - 1, yT + 14, D)
    # nut ao sau gay + nep doc lung
    cv.set(31, yT + 2, D); cv.set(31, yT + 5, D)
    cv.vline(31, yT + 6, yT + 12, D)
    _selout(cv, bm, DD)
    if spec.get("shawl"):
        sm = cv.mask_rect(w0 - 1, yT, w1 + 1, yT + 6)
        cv.fill_mask(sm, spec["shawl"])
        _selout(cv, sm, spec["shawl_dark"])
    for x0 in (17, 42):
        am = cv.mask_rect(x0, yT + 2, x0 + 3, yT + 13)
        cv.fill_mask(am, D if x0 == 17 else M)
        _selout(cv, am, DD)
    cv.set(w0, yT + 1, P["rimWarm"])
    return yT

# --- Vat cam / phu kien (ve sau than+ dau, tru sung cheo lung) ---
def prop_back(cv, spec, direction, dy=0):
    """Vat sau lung: sung cheo (Anh Sau), don ganh (Di Ut)."""
    P = PAL
    yT = 33 + dy
    if spec.get("prop") == "rifle":
        if direction == "N":
            # sung ngang lung
            cv.rect(16, yT + 5, 47, yT + 6, P["wood"])
            cv.rect(44, yT + 4, 50, yT + 7, P["steel"])
            cv.set(16, yT + 5, P["woodD"])
        elif direction == "S":
            # day deo cheo truoc nguc + bang sung lo ra sau vai phai
            for i in range(12):
                cv.set(22 + i, yT + 2 + i, P["woodD"])
            cv.rect(43, yT + 1, 46, yT + 6, P["wood"])
            cv.rect(44, yT - 1, 45, yT + 1, P["steel"])
        else:  # E: bang sung sau lung
            cv.rect(24, yT + 4, 27, yT + 10, P["wood"])
            cv.rect(25, yT + 2, 26, yT + 4, P["steel"])
    if spec.get("prop") == "pole":
        # don ganh ngang vai (sau co)
        if direction in ("S", "N"):
            cv.rect(8, yT - 1, 56, yT + 1, P["wood"])
            cv.set(8, yT, P["woodD"])
            for bx in (10, 46):
                cv.rect(bx, yT + 2, bx + 7, yT + 10, hx("#c8a050"))
                cv.hline(bx, bx + 7, yT + 4, hx("#a8884a"))
                cv.hline(bx, bx + 7, yT + 7, hx("#a8884a"))
                cv.vline(bx + 3, yT + 2, yT + 3, P["woodD"])
        else:
            cv.rect(30, yT - 1, 52, yT + 1, P["wood"])
            cv.rect(46, yT + 2, 53, yT + 10, hx("#c8a050"))
            cv.hline(46, 53, yT + 4, hx("#a8884a"))

def prop_hand(cv, spec, direction, dy=0, hand_y=None):
    """Vat cam tay: gay, den long, gio, tui thuoc."""
    P = PAL
    yT = 33 + dy
    prop = spec.get("prop")
    if prop == "cane":
        # gay tre tay phai, cham dat y61
        if direction == "S":
            cv.vline(47, yT + 12, 61, P["wood"])
            cv.set(47, yT + 12, P["woodD"])
            cv.rect(46, yT + 11, 48, yT + 13, P["skin"])
        elif direction == "E":
            cv.vline(42, yT + 12, 61, P["wood"])
            cv.rect(41, yT + 11, 43, yT + 13, P["skin"])
        else:
            cv.vline(47, yT + 12, 61, P["wood"])
    elif prop == "lantern":
        # den long tay phai, vang sang
        if direction == "S":
            cv.rect(44, yT + 10, 49, yT + 17, P["lantern"])
            cv.rect(45, yT + 11, 48, yT + 16, P["lanternL"])
            cv.hline(44, 49, yT + 10, P["lanternD"])
            cv.hline(44, 49, yT + 17, P["lanternD"])
            cv.set(46, yT + 9, P["lanternD"])
            cv.set(46, yT + 13, P["white"])
        elif direction == "E":
            cv.rect(40, yT + 10, 45, yT + 17, P["lantern"])
            cv.rect(41, yT + 11, 44, yT + 16, P["lanternL"])
            cv.set(42, yT + 13, P["white"])
        else:
            cv.rect(44, yT + 10, 49, yT + 17, P["lantern"])
            cv.rect(45, yT + 11, 48, yT + 16, P["lanternL"])
    elif prop == "basket":
        # gio tre tay trai — mau rom sang, khac ao (keo trung mau ao nghe)
        if direction == "S":
            cv.rect(11, yT + 12, 18, yT + 20, P["straw"])
            cv.hline(11, 18, yT + 14, P["strawD"])
            cv.hline(11, 18, yT + 17, P["strawD"])
            cv.set(11, yT + 12, P["strawL"])
            cv.set(13, yT + 12, P["leafL"]); cv.set(15, yT + 12, P["leaf"])
        elif direction == "E":
            cv.rect(20, yT + 12, 27, yT + 20, P["straw"])
            cv.hline(20, 27, yT + 14, P["strawD"])
            cv.hline(20, 27, yT + 17, P["strawD"])
            cv.set(20, yT + 12, P["strawL"])
            cv.set(22, yT + 12, P["leafL"]); cv.set(24, yT + 12, P["leaf"])
        else:
            cv.rect(11, yT + 12, 18, yT + 20, P["straw"])
            cv.hline(11, 18, yT + 14, P["strawD"])
    if spec.get("medbag"):
        # tui thuoc deo cheo: day + tui o hong trai
        if direction == "S":
            for i in range(10):
                cv.set(23 + i, yT + 2 + i, P["woodD"])
            cv.rect(19, yT + 9, 26, yT + 15, P["leaf"])
            cv.hline(19, 26, yT + 9, P["leafL"])
            cv.set(21, yT + 11, P["white"]); cv.set(23, yT + 12, P["leafL"])
        elif direction == "E":
            cv.rect(24, yT + 9, 30, yT + 15, P["leaf"])
            cv.hline(24, 30, yT + 9, P["leafL"])
        else:
            for i in range(10):
                cv.set(40 - i, yT + 2 + i, P["woodD"])
            cv.rect(37, yT + 9, 44, yT + 15, P["leaf"])
