#!/usr/bin/env python3
"""NPC v12 — ve 11 sheet ten rieng (12 hang x 8 cot) theo BRIEF.md.
Chay: python3 build_npc_v12.py [ten...]  -> public/assets/pixel/npc_*_v12.png/.json
       + preview vao ~/workspace/pilot-previews/redraw-chars/npc-v12/
Khong dung sheet cu lam doi chieu.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from npc_lib import (C, PAL, hx, head_S, head_E, head_N, hat_layer,
                     body_S, body_E, body_N, prop_back, prop_hand,
                     build_sheet, write_json, preview_strip, preview_on_bg)
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PREV = os.path.expanduser("~/workspace/pilot-previews/redraw-chars/npc-v12")
os.makedirs(PREV, exist_ok=True)

def S4(a, b, c, d):
    return (hx(a), hx(b), hx(c), hx(d))

SPECS = {
    "anh_sau": dict(name="Anh Sáu", shirt=S4("#e08850", "#c96a34", "#9a4a22", "#6a3016"),
                    hair="short", prop="rifle"),
    "co_ba": dict(name="Cô Ba", shirt=S4("#b08ac8", "#8a5ea8", "#6a4488", "#4a2e60"),
                   hair="braid", young=True),
    "bac_tam": dict(name="Bác Tám", shirt=S4("#a8885e", "#8a6a44", "#6a4a2c", "#4a3018"),
                    hair="short", beard="short", hat="nonla"),
    "chi_tu": dict(name="Chị Tư", shirt=S4("#7aa85e", "#5a8a44", "#42682f", "#2e4a20"),
                   hair="long", hat="khan_ran_xanh", prop="basket"),
    "ong_ba": dict(name="Ông Ba", shirt=S4("#9a7a54", "#7a5c38", "#5a4226", "#3c2a16"),
                   hair="grey_short", beard="white_long", old=True, prop="cane"),
    "ba_hai": dict(name="Bà Hai", shirt=S4("#7a6a9a", "#5a4a7a", "#42365e", "#2c2440"),
                   hair="bun", old=True, shawl=hx("#c9b183"), shawl_dark=hx("#a08c5e")),
    "chu_bay": dict(name="Chú Bảy", shirt=S4("#7a9ab8", "#5a7a9a", "#42607e", "#2e4460"),
                    hair="short", glasses=True, belly=True),
    "di_ut": dict(name="Dì Út", shirt=S4("#e8a0a8", "#c87888", "#a05868", "#743e4a"),
                  hair="long", young=True, prop="pole"),
    "ba_ngoai": dict(name="Bà Ngoại", shirt=S4("#6a9a5a", "#4a7a3c", "#36582c", "#243e1c"),
                     hair="bun", old=True, glasses=True, hat="khan_nau"),
    "ba_tu": dict(name="Bà Tư", shirt=S4("#a87858", "#8a5c3c", "#6a4228", "#4a2c18"),
                  hair="bun", old=True, hat="khan_trang", medbag=True),
    "chu_sau": dict(name="Chú Sáu", shirt=S4("#9a9a92", "#7a7a72", "#5a5a54", "#3c3c38"),
                    hair="short", prop="lantern"),
}

# hang: 0 idle_S, 1 walk_S, 2 talk_S, 3 wave_S, 4 idle_E, 5 walk_E, 6 talk_E,
#       7 wave_E, 8 idle_N, 9 walk_N, 10 talk_N, 11 wave_N
ANIMS = [
    ("idle_S", 0, 2, 200), ("walk_S", 1, 4, 160), ("talk_S", 2, 2, 300), ("wave_S", 3, 2, 250),
    ("idle_E", 4, 2, 200), ("walk_E", 5, 4, 160), ("talk_E", 6, 2, 300), ("wave_E", 7, 2, 250),
    ("idle_N", 8, 2, 200), ("walk_N", 9, 4, 160), ("talk_N", 10, 2, 300), ("wave_N", 11, 2, 250),
]

def draw_frame(spec, direction, anim, fi):
    cv = C()
    old = spec.get("old", False)
    head_dy = 2 if old else 0
    dy = 0
    legL = legR = 0
    liftL = liftR = False
    armL = armR = "down"
    arm = "down"
    mouth = "flat"
    blink = False
    if anim == "idle":
        if fi == 1:
            dy = -1; head_dy -= 1
    elif anim == "walk":
        sw = 4 if direction == "E" else 3  # nhin ngang can sai lon hon
        if fi == 1:
            legL, legR, liftL = -sw, sw, True
            armL, armR, arm = "swing_b", "swing_f", "swing_b"
            dy = -1; head_dy -= 1
        elif fi == 2:
            pass
        elif fi == 3:
            legL, legR, liftR = sw, -sw, True
            armL, armR, arm = "swing_f", "swing_b", "swing_f"
            dy = -1; head_dy -= 1
    elif anim == "talk":
        if fi == 1:
            mouth = "open"
            armR, arm = "talk", "talk"
    elif anim == "wave":
        armR, arm = "wave", "wave"
        if fi == 1:
            mouth = "smile"; head_dy -= 1
    # than (chan luon o y48..61, khong nhan dy — chan dung yen tren neo)
    if direction == "S":
        body_S(cv, spec, dy=dy, legL=legL, legR=legR, liftL=liftL, liftR=liftR,
               armL=armL, armR=armR)
    elif direction == "E":
        body_E(cv, spec, dy=dy, legL=legL, legR=legR, liftL=liftL, liftR=liftR, arm=arm)
    else:
        body_N(cv, spec, dy=dy, legL=legL, legR=legR, liftL=liftL, liftR=liftR)
    # vat sau lung / deo cheo (sau than, truoc dau)
    prop_back(cv, spec, direction, dy=dy)
    # dau
    if direction == "S":
        head_S(cv, spec, dy=head_dy, blink=blink, mouth=mouth)
    elif direction == "E":
        head_E(cv, spec, dy=head_dy, blink=blink, mouth=mouth)
    else:
        head_N(cv, spec, dy=head_dy)
    # mu / khan
    hat_layer(cv, spec, direction, dy=head_dy)
    # vat cam tay
    prop_hand(cv, spec, direction, dy=dy)
    return cv

def portrait_bust(spec):
    """Chan dung bust cho o (col 2, row 0) cua ba_ngoai: dau to + vai.
    game.ts ve chan dung tu drawImage(gImg, 128, 0, 64, 64, ...) nen o nay
    phai la chan dung hoan chinh, khong phai khung idle."""
    cv = C()
    L, M, D, DD = spec["shirt"]
    # co noi dau voi vai (khong de khoang trong)
    cv.rect(28, 30, 35, 37, PAL["skinD"])
    cv.set(28, 30, PAL["skin"]); cv.set(29, 30, PAL["skin"])
    # vai rong
    vm = set()
    vm |= cv.mask_rect(10, 40, 53, 63)
    vm |= cv.mask_rect(14, 34, 49, 39)
    cv.fill_mask(vm, M)
    for y in range(40, 63):
        cv.set(10, y, L)
    cv.hline(14, 49, 34, L)
    cv.outline_mask(vm, DD)
    cv.rect(28, 34, 35, 38, D)
    head_S(cv, spec, dy=-3, mouth="smile")
    hat_layer(cv, spec, "S", dy=-3)
    return cv

def build_one(key, spec):
    frames = []
    for (name, row, n, ms) in ANIMS:
        direction = name[-1]
        anim = name[:-2]
        for fi in range(n):
            frames.append((row * 8 + fi, draw_frame(spec, direction, anim, fi)))
    # o trong con lai: None
    grid = [None] * (12 * 8)
    for (idx, fr) in frames:
        grid[idx] = fr
    if key == "ba_ngoai":
        grid[2] = portrait_bust(spec)
    sheet = build_sheet(grid, cols=8)
    png = os.path.join(ROOT, "public/assets/pixel", f"npc_{key}_v12.png")
    js = os.path.join(ROOT, "public/assets/pixel", f"npc_{key}_v12.json")
    sheet.save(png)
    anims = {name: {"row": row, "frames": n, "ms": ms, "loop": True}
             for (name, row, n, ms) in ANIMS}
    write_json(js, f"npc_{key}_v12.png", 64, 64, (32, 61), anims,
               {"hand": {"S": {"x": 28, "y": 47}, "E": {"x": 44, "y": 40}, "N": {"x": 44, "y": 40}},
                "head": {"S": {"x": 32, "y": 22}, "E": {"x": 32, "y": 22}, "N": {"x": 32, "y": 22}},
                "eyes": {"S": [{"x": 27, "y": 24}, {"x": 36, "y": 24}], "E": [{"x": 36, "y": 23}], "N": []}},
               (15, 8, 34, 55), hurtbox=(17, 10, 30, 51))
    # preview: strip 12 hang + 1 khung tren nen that
    fr_list = [f for f in grid if f is not None]
    preview_strip([g for g in grid], os.path.join(PREV, f"{key}-strip.png"), scale=4)
    idle0 = grid[0]
    preview_on_bg(idle0, os.path.join(PREV, f"{key}-onbg.png"), scale=6)
    # mau
    colors = set()
    for fr in grid:
        if fr is None:
            continue
        colors |= {p[:3] for p in fr.im.getdata() if p[3] > 0}
    print(f"{key}: {png} {sheet.size} mau={len(colors)}")
    return png, js

if __name__ == "__main__":
    keys = sys.argv[1:] or list(SPECS.keys())
    for k in keys:
        build_one(k, SPECS[k])
