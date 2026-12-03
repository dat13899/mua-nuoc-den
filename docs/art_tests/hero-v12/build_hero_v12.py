#!/usr/bin/env python3
"""Hero v12 — ve theo README muc 13, BRIEF.md, thumbnail 02+08 da chon.
02: nut khan trai + duoi khan dai bay trai. 08: tui to hong phai + tay chong hong.
Gop: duoi khan bay trai + tui to phai + khuyu tay phai nho ra -> silhouette 2 ben.
Khong dung ban cu lam doi chieu. Python + PIL.
Chay: python3 build_hero_v12.py  -> public/assets/pixel/hero_v12.png/.json
       + preview vao ~/workspace/pilot-previews/redraw-chars/hero-v12/
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import C, hx, arm, build_sheet, write_json, preview_strip, preview_on_bg
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
OUT_PNG = os.path.join(ROOT, "public/assets/pixel/hero_v12.png")
OUT_JSON = os.path.join(ROOT, "public/assets/pixel/hero_v12.json")
PREV = os.path.expanduser("~/workspace/pilot-previews/redraw-chars/hero-v12")
os.makedirs(PREV, exist_ok=True)

# --- Bang mau hero v12: 4 tong/vat lieu, hue-shift (sang am, toi lanh) ---
P = {
    "skinL": hx("#e8bd8a"), "skin": hx("#c98e5c"), "skinD": hx("#a06a3e"), "skinDD": hx("#7c4a28"),
    "blush": hx("#c96a4a"),
    "hairL": hx("#2c241e"), "hair": hx("#1c1612"), "hairD": hx("#120e0b"), "hairM": hx("#4a3826"),
    "indL": hx("#7d92b8"), "ind": hx("#5a6f9a"), "indM": hx("#46587e"), "indD": hx("#33405e"), "indDD": hx("#232c44"),
    "creamL": hx("#f2e8cc"), "cream": hx("#e6d6b0"), "creamD": hx("#c9b183"), "creamDD": hx("#a08c5e"),
    "brickL": hx("#b05a3c"), "brick": hx("#8a3a26"), "brickD": hx("#6b2c1c"), "brickDD": hx("#4a1e12"),
    "pants": hx("#3a322a"), "pantsD": hx("#2a2420"), "pantsDD": hx("#1e1a16"),
    "bagL": hx("#96603a"), "bag": hx("#7a4a26"), "bagD": hx("#5a3418"),
    "lash": hx("#1c1612"), "iris": hx("#4a2c14"), "eyeHi": hx("#f2e8cc"), "eyeLo": hx("#e8dcc0"),
    "mouth": hx("#7c3a30"),
    "khanCream": hx("#ece4d2"),
    "rimWarm": hx("#ffd27a"), "rimCool": hx("#8fbcae"),
}
print("palette colors:", len(P))

# --- Mat S: 5x6, hai diem sang (README 13.2) ---
EYE = [
    ".###.",
    "#####",
    "#HII#",
    "#III#",
    "#IIh#",
    ".###.",
]
EYE_CLOSED = [
    ".....",
    ".....",
    ".###.",
    ".....",
    ".....",
    ".....",
]
EYE_MAP = {"#": P["lash"], "I": P["iris"], "H": P["eyeHi"], "h": P["eyeLo"]}
BROW = [(0, 0), (1, 0), (2, 0), (3, 0)]  # 4px ngang, dat o y=19
# Kiem tra doi xung + do dai hang (README 13.5 buoc 3)
assert all(len(r) == 5 for r in EYE), "eye rows must be 5 wide"
assert all(len(r) == 5 for r in EYE_CLOSED)

def scarf_checker(cv, x0, y0, x1, y1):
    """Khan ran do-trang, o caro 2x2."""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            cv.set(x, y, P["brick"] if ((x - x0) // 2 + (y - y0) // 2) % 2 == 0 else P["khanCream"])

def scarf_tail(cv, phase, mirror=False):
    """Duoi khan bay sang trai (chon tu thumb 02), tre 1 nhip theo phase 0..3.
    mirror=True: bay sang phai (dung cho huong N khi can)."""
    waves = [
        [(6, 18, 10, 19), (9, 17, 14, 20), (13, 16, 18, 20)],
        [(6, 17, 10, 18), (9, 16, 14, 19), (13, 16, 18, 20)],
        [(6, 19, 10, 20), (9, 18, 14, 21), (13, 16, 18, 20)],
        [(6, 18, 10, 19), (9, 17, 14, 20), (13, 15, 18, 19)],
    ]
    # goc noi vao nut khan / mep dau (khong de khoang trong)
    scarf_checker(cv, 15, 16, 21, 20)
    # vien toi duoi duoi khan
    tip = waves[phase % 4][0]
    if mirror:
        cv.vline(63 - tip[0], tip[1], tip[3], P["brickD"])
    else:
        cv.vline(tip[0], tip[1], tip[3], P["brickD"])

def knot_left(cv):
    """Nut khan ben trai dau (thumb 02)."""
    m = cv.mask_rect(16, 14, 22, 19)
    m |= cv.mask_rect(18, 12, 21, 13)
    cv.fill_mask(m, P["brick"])
    cv.set(19, 15, P["brickL"]); cv.set(20, 16, P["brickL"])
    cv.set(17, 17, P["khanCream"]); cv.set(21, 14, P["khanCream"])
    cv.outline_mask(m, P["brickDD"], top=P["brickL"])

def head_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0); blink = pose.get("blink", False)
    brow = pose.get("brow", "normal"); mouth = pose.get("mouth", "smile")
    # --- khan quan dau: y9..16 ---
    sm = set()
    sm |= cv.mask_rect(25 + dx, 9 + dy, 38 + dx, 9 + dy)
    sm |= cv.mask_rect(22 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(21 + dx, 11 + dy, 42 + dx, 16 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["brick"] if ((x - 21) // 2 + (y - 11) // 2) % 2 == 0 else P["khanCream"])
    cv.outline_mask(sm, P["brickDD"], top=P["brickL"])
    # --- mat: y17..31 ---
    fm = set()
    fm |= cv.mask_rect(22 + dx, 17 + dy, 41 + dx, 28 + dy)
    fm |= cv.mask_rect(24 + dx, 29 + dy, 39 + dx, 31 + dy)
    cv.fill_mask(fm, P["skin"])
    # shading: cam trai sang, phai toi nhe; duoi cam toi lanh
    for y in range(17 + dy, 29 + dy):
        cv.set(22 + dx, y, P["skinL"])
    for y in range(17 + dy, 29 + dy):
        cv.set(41 + dx, y, P["skinD"])
    cv.hline(24 + dx, 39 + dx, 31 + dy, P["skinD"])
    cv.outline_mask(fm, P["skinDD"])
    # --- toc: fringe + 2 loc mai ---
    cv.rect(24 + dx, 17 + dy, 39 + dx, 18 + dy, P["hair"])
    cv.set(31 + dx, 17 + dy, P["hairL"]); cv.set(32 + dx, 17 + dy, P["hairL"])
    cv.rect(22 + dx, 17 + dy, 23 + dx, 25 + dy, P["hair"])
    cv.rect(40 + dx, 17 + dy, 41 + dx, 25 + dy, P["hair"])
    cv.set(22 + dx, 19 + dy, P["hairL"]); cv.set(40 + dx, 19 + dy, P["hairL"])
    # --- mat ---
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(25 + dx, 21 + dy, emap, EYE_MAP)
    cv.ascii(34 + dx, 21 + dy, emap, EYE_MAP)
    # long may
    by = 19 + dy
    if brow == "angry":
        cv.hline(25 + dx, 28 + dx, by, P["lash"]); cv.set(28 + dx, by + 1, P["lash"])
        cv.hline(35 + dx, 38 + dx, by, P["lash"]); cv.set(35 + dx, by + 1, P["lash"])
    else:
        cv.hline(25 + dx, 28 + dx, by, P["lash"])
        cv.hline(35 + dx, 38 + dx, by, P["lash"])
    # mui 2px
    cv.set(32 + dx, 27 + dy, P["skinD"]); cv.set(32 + dx, 28 + dy, P["skinD"])
    cv.set(31 + dx, 28 + dy, P["skinL"])
    # mieng
    if mouth == "smile":
        cv.set(29 + dx, 30 + dy, P["mouth"]); cv.set(34 + dx, 30 + dy, P["mouth"])
        cv.hline(30 + dx, 33 + dx, 31 + dy, P["mouth"])
    elif mouth == "open":
        cv.rect(30 + dx, 30 + dy, 33 + dx, 31 + dy, P["mouth"])
    elif mouth == "grim":
        cv.hline(29 + dx, 34 + dx, 31 + dy, P["mouth"])
    else:  # flat
        cv.hline(30 + dx, 33 + dx, 30 + dy, P["mouth"])
    # seo ma trai + highlight ma
    cv.set(24 + dx, 28 + dy, P["brickD"]); cv.set(25 + dx, 29 + dy, P["brickD"])
    cv.set(39 + dx, 28 + dy, P["skinL"])
    # co (y32-33) noi dau voi than — khong de khoang trong
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["skinD"])
    cv.set(29 + dx, 32 + dy, P["skin"]); cv.set(30 + dx, 32 + dy, P["skin"])
    # rim sang tren-trai (anh sang moi truong, README 13.3)
    cv.set(23 + dx, 11 + dy, P["rimWarm"]); cv.set(24 + dx, 10 + dy, P["rimWarm"])

def head_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0); blink = pose.get("blink", False)
    brow = pose.get("brow", "normal"); mouth = pose.get("mouth", "smile")
    sm = set()
    sm |= cv.mask_rect(26 + dx, 9 + dy, 39 + dx, 9 + dy)
    sm |= cv.mask_rect(24 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(23 + dx, 11 + dy, 42 + dx, 16 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["brick"] if ((x - 23) // 2 + (y - 11) // 2) % 2 == 0 else P["khanCream"])
    cv.outline_mask(sm, P["brickDD"], top=P["brickL"])
    fm = set()
    fm |= cv.mask_rect(24 + dx, 17 + dy, 42 + dx, 28 + dy)
    fm |= cv.mask_rect(26 + dx, 29 + dy, 39 + dx, 31 + dy)
    fm |= cv.mask_rect(43 + dx, 25 + dy, 44 + dx, 27 + dy)  # mui nho ra phai
    cv.fill_mask(fm, P["skin"])
    for y in range(17 + dy, 29 + dy):
        cv.set(24 + dx, y, P["skinL"])
    cv.hline(26 + dx, 39 + dx, 31 + dy, P["skinD"])
    cv.outline_mask(fm, P["skinDD"])
    cv.rect(24 + dx, 17 + dy, 27 + dx, 18 + dy, P["hair"])  # toc sau
    cv.rect(23 + dx, 17 + dy, 24 + dx, 26 + dy, P["hair"])
    cv.set(23 + dx, 19 + dy, P["hairL"])
    cv.vline(26 + dx, 19 + dy, 25 + dy, P["hairL"])
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(35 + dx, 21 + dy, emap, EYE_MAP)
    if brow == "angry":
        cv.hline(35 + dx, 38 + dx, 19 + dy, P["lash"]); cv.set(35 + dx, 20 + dy, P["lash"])
    else:
        cv.hline(35 + dx, 38 + dx, 19 + dy, P["lash"])
    cv.set(43 + dx, 26 + dy, P["skinD"]); cv.set(44 + dx, 26 + dy, P["skinD"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["skinD"])
    cv.set(29 + dx, 32 + dy, P["skin"])
    if mouth == "smile":
        cv.set(40 + dx, 29 + dy, P["mouth"]); cv.hline(41 + dx, 42 + dx, 30 + dy, P["mouth"])
    elif mouth == "open":
        cv.rect(40 + dx, 29 + dy, 42 + dx, 30 + dy, P["mouth"])
    else:
        cv.hline(40 + dx, 42 + dx, 30 + dy, P["mouth"])
    cv.set(25 + dx, 11 + dy, P["rimWarm"])

def head_N(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    sm = set()
    sm |= cv.mask_rect(25 + dx, 9 + dy, 38 + dx, 9 + dy)
    sm |= cv.mask_rect(22 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(21 + dx, 11 + dy, 42 + dx, 17 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["brick"] if ((x - 21) // 2 + (y - 11) // 2) % 2 == 0 else P["khanCream"])
    cv.outline_mask(sm, P["brickDD"], top=P["brickL"])
    # toc sau kin dau
    hm = set()
    hm |= cv.mask_rect(22 + dx, 18 + dy, 41 + dx, 28 + dy)
    hm |= cv.mask_rect(24 + dx, 29 + dy, 39 + dx, 31 + dy)
    cv.fill_mask(hm, P["hairL"])
    for x in (25 + dx, 29 + dx, 33 + dx, 37 + dx):
        cv.vline(x, 19 + dy, 27 + dy, P["hairM"])
    cv.vline(31 + dx, 19 + dy, 28 + dy, P["hair"])
    cv.outline_mask(hm, P["hair"])
    cv.outline_mask(hm, P["hairD"])
    # nut khan sau gay
    km = cv.mask_rect(29 + dx, 15 + dy, 35 + dx, 19 + dy)
    cv.fill_mask(km, P["brick"])
    cv.set(31 + dx, 16 + dy, P["brickL"]); cv.set(33 + dx, 18 + dy, P["khanCream"])
    cv.outline_mask(km, P["brickDD"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["hairD"])
    cv.set(23 + dx, 11 + dy, P["rimWarm"])

# ---------------- THAN ----------------
def draw_leg(cv, hip_x, foot_x, foot_y, dark=False, short=False):
    """Chan quan toi + ban chan tran. foot_y = y ban chan (59..61)."""
    c = P["pantsD"] if dark else P["pants"]
    cd = P["pantsDD"]
    top_y = 50
    bot_y = foot_y - 3
    if short:  # quy / gap: chan ngan, ban chan tut sau
        cv.rect(hip_x - 3, top_y, hip_x + 2, bot_y + 2, c)
        cv.rect(foot_x - 3, bot_y, foot_x + 3, foot_y, P["skinD"])
        return
    # dui -> co chan: duong day 5px tu hong den co chan
    steps = max(abs(foot_x - hip_x), abs(bot_y - top_y), 1)
    for i in range(steps + 1):
        t = i / steps
        cx = round(hip_x + (foot_x - hip_x) * t)
        cy = round(top_y + (bot_y - top_y) * t)
        cv.rect(cx - 2, cy, cx + 2, cy, c)
    cv.set(foot_x - 2, bot_y, cd)
    # ban chan tran: 7x3, ngon chan sang hon
    cv.rect(foot_x - 3, foot_y - 2, foot_x + 3, foot_y, P["skin"] if not dark else P["skinD"])
    cv.hline(foot_x - 3, foot_x + 3, foot_y, P["skinL"] if not dark else P["skin"])

def torso_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    m = set()
    m |= cv.mask_rect(21 + dx, 34 + dy, 42 + dx, 36 + dy)
    m |= cv.mask_rect(23 + dx, 37 + dy, 40 + dx, 46 + dy)
    m |= cv.mask_rect(22 + dx, 47 + dy, 41 + dx, 47 + dy)
    m |= cv.mask_rect(21 + dx, 48 + dy, 42 + dx, 50 + dy)
    cv.fill_mask(m, P["indM"])
    cv.hline(21 + dx, 42 + dx, 34 + dy, P["ind"])
    cv.set(21 + dx, 34 + dy, P["indL"]); cv.set(22 + dx, 34 + dy, P["indL"])
    cv.vline(21 + dx, 35 + dy, 47 + dy, P["ind"])
    cv.vline(42 + dx, 35 + dy, 47 + dy, P["indD"])
    cv.hline(21 + dx, 42 + dx, 50 + dy, P["indD"])
    cv.outline_mask(m, P["indDD"], top=P["indL"])
    # co ao kem + chu V nho truoc nguc (y34-37)
    cv.hline(29 + dx, 34 + dx, 34 + dy, P["cream"])
    cv.rect(30 + dx, 35 + dy, 33 + dx, 37 + dy, P["cream"])
    cv.set(31 + dx, 38 + dy, P["cream"]); cv.set(32 + dx, 38 + dy, P["cream"])
    # nut ao do gach (diem nhan)
    for by in (42, 45):
        cv.set(32 + dx, by + dy, P["brick"])
    # nep gap 2 ben suon
    cv.vline(26 + dx, 40 + dy, 46 + dy, P["indD"])
    cv.vline(37 + dx, 40 + dy, 46 + dy, P["indD"])
    # dai lung toi
    cv.hline(22 + dx, 41 + dx, 47 + dy, P["indDD"])
    # rim phan chieu nuoc lanh mep duoi-phai
    cv.set(42 + dx, 49 + dy, P["rimCool"])

def strap_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    arm(cv, 23 + dx, 35 + dy, 46 + dx, 43 + dy, 2, P["bagD"], P["bagD"])

def bag_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    sway = pose.get("bag", 0)
    x0, x1 = 42 + dx + sway, 52 + dx + sway
    m = cv.mask_rect(x0, 43 + dy, x1, 54 + dy)
    cv.fill_mask(m, P["bag"])
    cv.rect(x0, 43 + dy, x1, 47 + dy, P["bagD"])
    cv.hline(x0, x1, 43 + dy, P["bagL"])
    cv.set(47 + dx + sway, 45 + dy, P["creamL"])
    cv.set(47 + dx + sway, 46 + dy, P["creamD"])
    cv.hline(x0, x1, 54 + dy, P["bagD"])
    for yy in (49, 51, 53):
        cv.set(x0 + 2, yy + dy, P["bagL"])
    cv.outline_mask(m, P["bagD"], top=P["bagL"])

def back_arm_S(cv, pose, dark=True):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    hx, hy = pose.get("armL", (18, 49))
    c = P["indD"] if dark else P["indM"]
    arm(cv, 20 + dx, 36 + dy, hx + dx, hy + dy, 4, c, P["indDD"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skinD"])

def front_arm_S(cv, pose):
    """Tay phai (truoc): mac dinh chong hong (thumb 08)."""
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    mode = pose.get("armR", "hip")
    if mode == "hip":
        arm(cv, 43 + dx, 36 + dy, 47 + dx, 42 + dy, 4, P["indM"], P["indDD"])
        arm(cv, 47 + dx, 42 + dy, 42 + dx, 48 + dy, 4, P["indM"], P["indDD"])
        cv.set(48 + dx, 42 + dy, P["indM"])  # khuyu nho ra
        cv.rect(41 + dx, 47 + dy, 44 + dx, 50 + dy, P["skin"])
        cv.set(41 + dx, 50 + dy, P["skinL"])
    else:
        hx, hy = mode
        arm(cv, 43 + dx, 36 + dy, hx + dx, hy + dy, 4, P["indM"], P["indDD"])
        cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skin"])

def body_S(cv, pose):
    # tay sau -> chan -> than -> day deo -> tui -> (dau ve sau) -> tay truoc
    back_arm_S(cv, pose)
    ll = pose.get("legL", (0, 0)); lr = pose.get("legR", (0, 0))
    dy = pose.get("dy", 0)
    if pose.get("kneel"):
        draw_leg(cv, 27, 24, 60, short=True)
        draw_leg(cv, 36, 39, 60, short=True)
    else:
        draw_leg(cv, 27, 27 + ll[0], 61 - ll[1])
        draw_leg(cv, 36, 36 + lr[0], 61 - lr[1])
    torso_S(cv, pose)
    strap_S(cv, pose)
    bag_S(cv, pose)

def body_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    # tay sau (toi)
    hx, hy = pose.get("armL", (25, 49))
    arm(cv, 27 + dx, 36 + dy, hx + dx, hy + dy, 4, P["indD"], P["indDD"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skinD"])
    # chan: sau toi, truoc sang
    ll = pose.get("legL", (0, 0)); lr = pose.get("legR", (0, 0))
    draw_leg(cv, 28, 28 + ll[0], 61 - ll[1], dark=True)
    draw_leg(cv, 35, 35 + lr[0], 61 - lr[1])
    # than (hep hon S)
    m = set()
    m |= cv.mask_rect(25 + dx, 34 + dy, 41 + dx, 36 + dy)
    m |= cv.mask_rect(26 + dx, 37 + dy, 40 + dx, 47 + dy)
    m |= cv.mask_rect(25 + dx, 48 + dy, 41 + dx, 50 + dy)
    cv.fill_mask(m, P["indM"])
    cv.hline(25 + dx, 41 + dx, 34 + dy, P["ind"])
    cv.vline(41 + dx, 35 + dy, 47 + dy, P["indD"])
    cv.hline(25 + dx, 41 + dx, 50 + dy, P["indD"])
    cv.outline_mask(m, P["indDD"], top=P["indL"])
    cv.set(32 + dx, 42 + dy, P["brick"]); cv.set(32 + dx, 45 + dy, P["brick"])
    cv.hline(26 + dx, 40 + dx, 47 + dy, P["indDD"])
    # day deo tu vai phai xuong tui sau (trai)
    arm(cv, 40 + dx, 35 + dy, 24 + dx, 44 + dy, 2, P["bagD"], P["bagD"])
    # tui sau hong trai
    sway = pose.get("bag", 0)
    bm = cv.mask_rect(18 + dx + sway, 43 + dy, 27 + dx + sway, 54 + dy)
    cv.fill_mask(bm, P["bag"])
    cv.rect(18 + dx + sway, 43 + dy, 27 + dx + sway, 47 + dy, P["bagD"])
    cv.hline(18 + dx + sway, 27 + dx + sway, 54 + dy, P["bagD"])
    cv.outline_mask(bm, P["bagD"], top=P["bagL"])
    # tay truoc
    mode = pose.get("armR", "hang")
    if mode == "hang":
        arm(cv, 39 + dx, 36 + dy, 42 + dx, 48 + dy, 4, P["indM"], P["indDD"])
        cv.rect(41 + dx, 47 + dy, 44 + dx, 50 + dy, P["skin"])
    else:
        hx, hy = mode
        arm(cv, 39 + dx, 36 + dy, hx + dx, hy + dy, 4, P["indM"], P["indDD"])
        cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skin"])

def body_N(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    hx, hy = pose.get("armL", (18, 49))
    arm(cv, 20 + dx, 36 + dy, hx + dx, hy + dy, 4, P["indD"], P["indDD"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skinD"])
    ll = pose.get("legL", (0, 0)); lr = pose.get("legR", (0, 0))
    if pose.get("kneel"):
        draw_leg(cv, 27, 24, 60, short=True)
        draw_leg(cv, 36, 39, 60, short=True)
    else:
        draw_leg(cv, 27, 27 + ll[0], 61 - ll[1])
        draw_leg(cv, 36, 36 + lr[0], 61 - lr[1])
    m = set()
    m |= cv.mask_rect(21 + dx, 34 + dy, 42 + dx, 36 + dy)
    m |= cv.mask_rect(23 + dx, 37 + dy, 40 + dx, 46 + dy)
    m |= cv.mask_rect(22 + dx, 47 + dy, 41 + dx, 47 + dy)
    m |= cv.mask_rect(21 + dx, 48 + dy, 42 + dx, 50 + dy)
    cv.fill_mask(m, P["indM"])
    cv.hline(21 + dx, 42 + dx, 34 + dy, P["ind"])
    cv.vline(42 + dx, 35 + dy, 47 + dy, P["indD"])
    cv.hline(21 + dx, 42 + dx, 50 + dy, P["indD"])
    cv.outline_mask(m, P["indDD"], top=P["indL"])
    # duong song lung + nep vai
    cv.vline(31 + dx, 35 + dy, 49 + dy, P["indD"])
    cv.vline(32 + dx, 35 + dy, 49 + dy, P["indD"])
    cv.hline(22 + dx, 41 + dx, 47 + dy, P["indDD"])
    arm(cv, 40 + dx, 35 + dy, 18 + dx, 44 + dy, 2, P["bagD"], P["bagD"])
    sway = pose.get("bag", 0)
    bm = cv.mask_rect(11 + dx + sway, 43 + dy, 21 + dx + sway, 54 + dy)
    cv.fill_mask(bm, P["bag"])
    cv.rect(11 + dx + sway, 43 + dy, 21 + dx + sway, 47 + dy, P["bagD"])
    cv.hline(11 + dx + sway, 21 + dx + sway, 54 + dy, P["bagD"])
    cv.outline_mask(bm, P["bagD"], top=P["bagL"])
    mode = pose.get("armR", "hang")
    if mode == "hang":
        arm(cv, 43 + dx, 36 + dy, 45 + dx, 49 + dy, 4, P["indM"], P["indDD"])
        cv.rect(44 + dx, 48 + dy, 47 + dx, 51 + dy, P["skin"])
    else:
        hx, hy = mode
        arm(cv, 43 + dx, 36 + dy, hx + dx, hy + dy, 4, P["indM"], P["indDD"])
        cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["skin"])

def draw_lying(cv, dirn, settle=False):
    """Die khung 2-4: nam ngang, dau trai (S/N) / dau phai (E)."""
    y0 = 50 if not settle else 51
    if dirn == "E":
        # dau phai
        hm = cv.mask_rect(36, y0 - 2, 54, y0 + 8)
        cv.fill_mask(hm, P["skin"])
        cv.rect(50, y0 - 2, 54, y0 + 8, P["hair"])
        cv.hline(40, 44, y0 + 3, P["lash"]); cv.hline(40, 44, y0 + 3, P["lash"])
        tm = cv.mask_rect(18, y0 + 2, 36, y0 + 9)
        cv.fill_mask(tm, P["indM"])
        cv.hline(18, 36, y0 + 2, P["ind"])
        lm = cv.mask_rect(6, y0 + 4, 18, y0 + 9)
        cv.fill_mask(lm, P["pants"])
        cv.rect(4, y0 + 5, 7, y0 + 8, P["skin"])
        scarf_checker(cv, 56, y0 - 1, 60, y0 + 2)
        cv.rect(30, y0 + 2, 38, y0 + 5, P["bag"])
    else:
        hm = set()
        hm |= cv.mask_rect(12, y0 - 2, 24, y0 - 1)
        hm |= cv.mask_rect(9, y0, 27, y0 + 7)
        hm |= cv.mask_rect(12, y0 + 8, 24, y0 + 8)
        cv.fill_mask(hm, P["skin"])
        if dirn == "N":
            cv.fill_mask(hm, P["hair"])
            scarf_checker(cv, 10, y0 - 2, 26, y0)
        else:
            cv.rect(9, y0, 12, y0 + 7, P["hair"])
            scarf_checker(cv, 10, y0 - 2, 26, y0 - 1)
            cv.hline(15, 19, y0 + 4, P["lash"])
            cv.hline(22, 26, y0 + 4, P["lash"])
            cv.set(17, y0 + 7, P["mouth"])
        cv.outline_mask(hm, P["skinDD"])
        tm = cv.mask_rect(28, y0 + 2, 46, y0 + 9)
        cv.fill_mask(tm, P["indM"])
        cv.hline(28, 46, y0 + 2, P["ind"])
        cv.set(36, y0 + 5, P["brick"])
        lm = cv.mask_rect(46, y0 + 4, 58, y0 + 9)
        cv.fill_mask(lm, P["pants"])
        cv.rect(58, y0 + 5, 61, y0 + 8, P["skin"])
        cv.outline_mask(tm, P["indDD"])
        cv.outline_mask(lm, P["pantsDD"])
        cv.rect(38, y0 + 2, 46, y0 + 5, P["bag"])
        # tay vat ngang nguc
        arm(cv, 30, y0 + 4, 40, y0 + 7, 3, P["indM"], P["indDD"])

# ---------------- POSE ----------------
WALK_LDX = [3, 2, 0, -2, -3, -2, 0, 2]
WALK_RDX = [-3, -2, 0, 2, 3, 2, 0, -2]
WALK_LLIFT = [0, 0, 0, 0, 0, 1, 2, 1]
WALK_RLIFT = [0, 1, 2, 1, 0, 0, 0, 0]
WALK_DY = [0, -1, -1, 0, 0, -1, -1, 0]
WALK_ARML = [(-2, 0), (-1, 0), (0, -1), (1, -1), (2, 0), (1, 0), (0, -1), (-1, -1)]
WALK_ARMR = [(2, 0), (1, 0), (0, -1), (-1, -1), (-2, 0), (-1, 0), (0, -1), (1, -1)]

def pose_for(anim, f, dirn):
    p = {"dy": 0, "dx": 0, "bag": 0, "scarf": 0}
    if anim == "idle":
        p["dy"] = [0, -1, 0, 0][f]
        p["scarf"] = [0, 1, 2, 1][f]
        p["bag"] = [0, 0, 1, 0][f]
        p["blink"] = (f == 3)
        if dirn == "S":
            p["armL"] = (18, 49)
        elif dirn == "E":
            p["armL"] = (25, 49)
        else:
            p["armL"] = (18, 49)
    elif anim == "walk":
        p["dy"] = WALK_DY[f]
        p["legL"] = (WALK_LDX[f], WALK_LLIFT[f])
        p["legR"] = (WALK_RDX[f], WALK_RLIFT[f])
        p["scarf"] = (f - 1) % 4  # tre 1 nhip
        p["bag"] = [0, 1, 0, -1, 0, 1, 0, -1][f]
        dl = WALK_ARML[f]; dr = WALK_ARMR[f]
        if dirn == "S":
            p["armL"] = (18 + dl[0], 49 + dl[1])
            p["armR"] = (42 + dr[0], 48 + dr[1]) if f in (1, 2, 5, 6) else "hip"
            if f in (1, 2, 5, 6):
                p["armR"] = (44 + dr[0], 48 + dr[1])
        elif dirn == "E":
            p["armL"] = (25 + dl[0], 49 + dl[1])
            p["armR"] = (42 + dr[0], 48 + dr[1])
        else:
            p["armL"] = (18 + dl[0], 49 + dl[1])
            p["armR"] = (45 + dr[0], 49 + dr[1])
    elif anim == "shoot":
        p["dy"] = 0 if f == 0 else 1
        p["scarf"] = f
        if dirn == "S":
            p["armL"] = (29, 47); p["armR"] = (36, 47)
            if f == 1:
                p["armL"] = (30, 48); p["armR"] = (35, 48)
        elif dirn == "E":
            p["armL"] = (42, 43); p["armR"] = (45, 41)
            if f == 1:
                p["armL"] = (41, 44); p["armR"] = (44, 42)
        else:
            p["armL"] = (28, 40); p["armR"] = (38, 40)
            if f == 1:
                p["armL"] = (29, 41); p["armR"] = (37, 41)
    elif anim == "hurt":
        p["dy"] = -1; p["dx"] = -1
        p["brow"] = "angry"; p["mouth"] = "open"
        p["scarf"] = 1
        if dirn == "S":
            p["armL"] = (15, 42); p["armR"] = (48, 42)
        elif dirn == "E":
            p["armL"] = (23, 42); p["armR"] = (46, 40)
        else:
            p["armL"] = (15, 42); p["armR"] = (48, 42)
    elif anim == "melee":
        p["scarf"] = [0, 1, 3, 1][f]
        if dirn == "S":
            if f == 0:   # lay da: tay phai ve sau trai
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (28, 46)
            elif f == 1:
                p["dx"] = 0; p["armL"] = (18, 49); p["armR"] = (44, 45)
            elif f == 2:  # HIT: tay duoi thang sang phai
                p["dx"] = 2; p["armL"] = (18, 49); p["armR"] = (55, 43)
            else:
                p["dx"] = 0; p["armL"] = (18, 49); p["armR"] = (44, 47)
        elif dirn == "E":
            if f == 0:
                p["dx"] = -2; p["armL"] = (23, 47); p["armR"] = (36, 44)
            elif f == 1:
                p["armL"] = (25, 49); p["armR"] = (46, 42)
            elif f == 2:
                p["dx"] = 2; p["armL"] = (25, 49); p["armR"] = (55, 40)
            else:
                p["armL"] = (25, 49); p["armR"] = (44, 44)
        else:
            if f == 0:
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (28, 46)
            elif f == 1:
                p["armL"] = (18, 49); p["armR"] = (44, 45)
            elif f == 2:
                p["dx"] = 2; p["armL"] = (18, 49); p["armR"] = (52, 43)
            else:
                p["armL"] = (18, 49); p["armR"] = (44, 47)
    elif anim == "dash":
        p["dy"] = [2, 1, 1][f]
        p["scarf"] = [3, 2, 1][f]
        if dirn == "S":
            p["legL"] = ([-4, -5, -2][f], 1); p["legR"] = ([4, 5, 2][f], 1)
            p["armL"] = (14, 46); p["armR"] = (50, 46)
        elif dirn == "E":
            p["legL"] = ([-4, -5, -2][f], 1); p["legR"] = ([4, 5, 2][f], 1)
            p["armL"] = (21, 46); p["armR"] = (50, 44)
        else:
            p["legL"] = ([-4, -5, -2][f], 1); p["legR"] = ([4, 5, 2][f], 1)
            p["armL"] = (14, 46); p["armR"] = (50, 46)
    elif anim == "wade":
        g = f % 8
        p["dy"] = WALK_DY[g] + 2
        p["legL"] = (max(-2, min(2, WALK_LDX[g])), WALK_LLIFT[g])
        p["legR"] = (max(-2, min(2, WALK_RDX[g])), WALK_RLIFT[g])
        p["scarf"] = (f - 1) % 4
        if dirn == "S":
            p["armL"] = (17, 47); p["armR"] = (45, 47)
        elif dirn == "E":
            p["armL"] = (24, 47); p["armR"] = (43, 46)
        else:
            p["armL"] = (17, 47); p["armR"] = (45, 47)
    elif anim == "throw":
        p["scarf"] = [0, 2, 1][f]
        if dirn == "S":
            if f == 0:
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (50, 36)
            elif f == 1:
                p["dx"] = 2; p["armL"] = (18, 49); p["armR"] = (46, 44)
            else:
                p["dx"] = 1; p["armL"] = (18, 49); p["armR"] = (42, 50)
        elif dirn == "E":
            if f == 0:
                p["dx"] = -2; p["armL"] = (25, 49); p["armR"] = (46, 36)
            elif f == 1:
                p["dx"] = 2; p["armL"] = (25, 49); p["armR"] = (52, 40)
            else:
                p["armL"] = (25, 49); p["armR"] = (44, 48)
        else:
            if f == 0:
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (50, 36)
            elif f == 1:
                p["dx"] = 2; p["armL"] = (18, 49); p["armR"] = (46, 44)
            else:
                p["armL"] = (18, 49); p["armR"] = (42, 50)
    elif anim == "interact":
        p["dy"] = 1 if f == 1 else 0
        p["scarf"] = f
        if dirn == "S":
            p["armL"] = (18, 49); p["armR"] = (44, 52)
        elif dirn == "E":
            p["armL"] = (25, 49); p["armR"] = (45, 50)
        else:
            p["armL"] = (18, 49); p["armR"] = (44, 52)
    return p

def draw_frame(dirn, anim, f):
    cv = C()
    if anim == "die":
        if f == 0:
            p = {"dy": -1, "dx": -1, "brow": "angry", "mouth": "open", "scarf": 0,
                 "armL": (15, 40), "armR": (49, 40)}
            scarf_tail(cv, p["scarf"])
            if dirn == "S":
                body_S(cv, p); head_S(cv, p); knot_left(cv); front_arm_S(cv, p)
            elif dirn == "E":
                body_E(cv, p); head_E(cv, p); knot_left(cv)
            else:
                body_N(cv, p); head_N(cv, p)
            return cv
        if f == 1:
            p = {"dy": 5, "dx": 0, "kneel": True, "brow": "angry", "mouth": "grim",
                 "scarf": 1, "armL": (16, 54), "armR": (46, 54)}
            scarf_tail(cv, 1)
            if dirn == "S":
                body_S(cv, p); head_S(cv, p); knot_left(cv); front_arm_S(cv, p)
            elif dirn == "E":
                body_E(cv, p); head_E(cv, p); knot_left(cv)
            else:
                body_N(cv, p); head_N(cv, p)
            return cv
        draw_lying(cv, dirn, settle=(f >= 3))
        return cv
    p = pose_for(anim, f, dirn)
    scarf_tail(cv, p.get("scarf", 0))
    if dirn == "S":
        body_S(cv, p)
        head_S(cv, p)
        knot_left(cv)
        front_arm_S(cv, p)
    elif dirn == "E":
        body_E(cv, p)
        head_E(cv, p)
        knot_left(cv)
    else:
        body_N(cv, p)
        head_N(cv, p)
    return cv

# ---------------- SHEET + JSON (giong cau truc hero_v11.json) ----------------
ANIMS = ["idle", "walk", "shoot", "hurt", "die", "melee", "dash", "wade", "throw", "interact"]
FRAMES = {"idle": 4, "walk": 8, "shoot": 2, "hurt": 1, "die": 5,
          "melee": 4, "dash": 3, "wade": 6, "throw": 3, "interact": 2}
MS = {"idle": 180, "walk": 90, "shoot": 60, "hurt": 120, "die": 120,
      "melee": 70, "dash": 60, "wade": 120, "throw": 80, "interact": 200}
# Hang: S 0..4 co ban + 15..19 mo rong; E +5; N +10 (giong v11)
ROW_BASE = {"idle": 0, "walk": 1, "shoot": 2, "hurt": 3, "die": 4,
            "melee": 15, "dash": 16, "wade": 17, "throw": 18, "interact": 19}
DIR_OFF = {"S": 0, "E": 5, "N": 10}

def main():
    frames = [None] * (30 * 8)
    anims = {}
    for dirn in ("S", "E", "N"):
        for a in ANIMS:
            row = ROW_BASE[a] + DIR_OFF[dirn]
            anims[f"{a}_{dirn}"] = {"row": row, "frames": FRAMES[a], "ms": MS[a], "loop": a in ("idle", "walk", "wade", "interact")}
            if a == "die":
                anims[f"{a}_{dirn}"]["holdLast"] = True
            if a == "melee":
                anims[f"{a}_{dirn}"]["hitFrame"] = 2
            for f in range(FRAMES[a]):
                frames[row * 8 + f] = draw_frame(dirn, a, f)
    sheet = build_sheet(frames, cols=8)
    sheet.save(OUT_PNG)
    points = {
        "hand": {"S": {"x": 32, "y": 48}, "E": {"x": 45, "y": 41}, "N": {"x": 38, "y": 40}},
        "head": {"S": {"x": 32, "y": 22}, "E": {"x": 32, "y": 22}, "N": {"x": 32, "y": 22}},
        "eyes": {"S": [{"x": 27, "y": 24}, {"x": 36, "y": 24}], "E": [{"x": 37, "y": 24}], "N": []},
    }
    write_json(OUT_JSON, "hero_v12.png", 64, 64, (32, 61), anims, points,
               (15, 8, 34, 55), hurtbox=(17, 10, 30, 51))
    # preview: key poses + strip toan sheet
    keys = [draw_frame("S", "idle", 0), draw_frame("E", "idle", 0), draw_frame("N", "idle", 0),
            draw_frame("S", "walk", 0), draw_frame("S", "walk", 4),
            draw_frame("S", "shoot", 0), draw_frame("S", "melee", 2), draw_frame("S", "die", 3)]
    preview_strip(keys, os.path.join(PREV, "key-poses-6x.png"), scale=6, cols=4)
    for k, fr in zip(["idle-S", "idle-E", "idle-N", "walk-S0", "shoot-S0", "melee-S2", "die-S3"], keys):
        preview_on_bg(fr, os.path.join(PREV, f"{k}-on-bg.png"), scale=8)
    preview_strip([fr for fr in frames if fr is not None], os.path.join(PREV, "sheet-4x.png"), scale=4, cols=8)
    # thong ke mau
    colors = set()
    for fr in frames:
        if fr is None:
            continue
        for px in fr.im.getdata():
            if px[3] > 0:
                colors.add(px[:3])
    print("sheet:", sheet.size, "colors:", len(colors))
    print("wrote", OUT_PNG, OUT_JSON)
    # bbox key pose
    for name, fr in zip(["idle-S", "idle-E", "idle-N"], keys[:3]):
        print(name, "bbox:", fr.bbox())

if __name__ == "__main__":
    main()
