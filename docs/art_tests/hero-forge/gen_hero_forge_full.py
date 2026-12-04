#!/usr/bin/env python3
"""Generate hero PixelSpec FULL (10 anims x S/E/N = 114 frames) — forge exploration.
Draws the hero with the v12 identity/palette (khăn rằn, áo bà ba chàm/kem,
túi da hông phải, sẹo má trái, chân trần), exports PixelSpec JSON.
NO manual outlines — render_pixelspec.py adds selout.
Layers: legs (z0), body (z1), head (z2). Canvas 64x64, anchor (32,61).
Extends gen_hero_forge.py (idle+walk) with shoot/hurt/die/dash/melee/wade/
throw/interact. Die f2-4 use draw_lying (translated from build_hero_v12.py).
Boxes widened vs v1 to fit die/dash/melee reach: HEAD (6,8,42,38),
BODY (4,34,61,61), LEGS (18,48,45,61). Idle/walk pixels unchanged.
"""
import sys, json, os
sys.path.insert(0, "/home/hatch/workspace/mua-nuoc-den-redraw/docs/art_tests/hero-v12")
from charlib import C, hx, arm

OUT_DIR = "/home/hatch/workspace/mua-nuoc-den-redraw/docs/art_tests/hero-forge"

# --- Palette: char -> hex (hero v12 palette) ---
PAL_HEX = {
    "s": "#c98e5c", "S": "#e8bd8a", "d": "#a06a3e", "D": "#7c4a28",  # skin
    "b": "#c96a4a",  # blush
    "h": "#1c1612", "H": "#2c241e", "m": "#4a3826", "k": "#120e0b",  # hair
    "i": "#46587e", "I": "#5a6f9a", "L": "#7d92b8", "j": "#33405e", "J": "#232c44",  # indigo
    "c": "#e6d6b0", "C": "#f2e8cc", "e": "#c9b183", "E": "#a08c5e",  # cream
    "r": "#8a3a26", "R": "#b05a3c", "t": "#6b2c1c", "T": "#4a1e12",  # brick
    "p": "#3a322a", "q": "#2a2420", "Q": "#1e1a16",  # pants
    "g": "#7a4a26", "G": "#96603a", "u": "#5a3418",  # bag
    "l": "#1c1612", "y": "#4a2c14", "w": "#f2e8cc", "v": "#e8dcc0",  # eyes
    "n": "#7c3a30",  # mouth
    "K": "#ece4d2",  # khanCream
    "W": "#ffd27a", "U": "#8fbcae",  # rim warm / cool
}
P = {ch: hx(v) for ch, v in PAL_HEX.items()}
# reverse map: RGB -> char (for export)
RGB2CH = {}
for ch, v in PAL_HEX.items():
    rgb = (int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16))
    RGB2CH[rgb] = ch

EYE = [".###.", "#####", "#HII#", "#III#", "#IIh#", ".###."]
EYE_CLOSED = [".....", ".....", ".###.", ".....", ".....", "....."]
EYE_MAP = {"#": P["l"], "I": P["y"], "H": P["w"], "h": P["v"]}

def scarf_checker(cv, x0, y0, x1, y1):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            cv.set(x, y, P["r"] if ((x - 21) // 2 + (y - 11) // 2) % 2 == 0 else P["K"])

def scarf_checker_E(cv, x0, y0, x1, y1):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            cv.set(x, y, P["r"] if ((x - 23) // 2 + (y - 11) // 2) % 2 == 0 else P["K"])

def scarf_tail(cv, phase):
    waves = [
        [(6, 18, 10, 19), (9, 17, 14, 20), (13, 16, 18, 20)],
        [(6, 17, 10, 18), (9, 16, 14, 19), (13, 16, 18, 20)],
        [(6, 19, 10, 20), (9, 18, 14, 21), (13, 16, 18, 20)],
        [(6, 18, 10, 19), (9, 17, 14, 20), (13, 15, 18, 19)],
    ]
    # draw the wave rects as checker so the tail is one continuous flowing shape
    for (x0, y0, x1, y1) in waves[phase % 4]:
        scarf_checker(cv, x0, y0, x1, y1)
    scarf_checker(cv, 15, 16, 21, 20)
    tip = waves[phase % 4][0]
    cv.vline(tip[0], tip[1], tip[3], P["t"])

def knot_left(cv):
    m = cv.mask_rect(16, 14, 22, 19)
    m |= cv.mask_rect(18, 12, 21, 13)
    cv.fill_mask(m, P["r"])
    cv.set(19, 15, P["R"]); cv.set(20, 16, P["R"])
    cv.set(17, 17, P["K"]); cv.set(21, 14, P["K"])

def head_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0); blink = pose.get("blink", False)
    brow = pose.get("brow", "normal"); mouth = pose.get("mouth", "smile")
    sm = set()
    sm |= cv.mask_rect(25 + dx, 9 + dy, 38 + dx, 9 + dy)
    sm |= cv.mask_rect(22 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(21 + dx, 11 + dy, 42 + dx, 16 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["r"] if ((x - 21) // 2 + (y - 11) // 2) % 2 == 0 else P["K"])
    fm = set()
    fm |= cv.mask_rect(22 + dx, 17 + dy, 41 + dx, 28 + dy)
    fm |= cv.mask_rect(24 + dx, 29 + dy, 39 + dx, 31 + dy)
    cv.fill_mask(fm, P["s"])
    for y in range(17 + dy, 29 + dy):
        cv.set(22 + dx, y, P["S"])
    for y in range(17 + dy, 29 + dy):
        cv.set(41 + dx, y, P["d"])
    cv.hline(24 + dx, 39 + dx, 31 + dy, P["d"])
    cv.rect(24 + dx, 17 + dy, 39 + dx, 18 + dy, P["h"])
    cv.set(31 + dx, 17 + dy, P["H"]); cv.set(32 + dx, 17 + dy, P["H"])
    cv.rect(22 + dx, 17 + dy, 23 + dx, 25 + dy, P["h"])
    cv.rect(40 + dx, 17 + dy, 41 + dx, 25 + dy, P["h"])
    cv.set(22 + dx, 19 + dy, P["H"]); cv.set(40 + dx, 19 + dy, P["H"])
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(25 + dx, 21 + dy, emap, EYE_MAP)
    cv.ascii(34 + dx, 21 + dy, emap, EYE_MAP)
    by = 19 + dy
    if brow == "angry":
        cv.hline(25 + dx, 28 + dx, by, P["l"]); cv.set(28 + dx, by + 1, P["l"])
        cv.hline(35 + dx, 38 + dx, by, P["l"]); cv.set(35 + dx, by + 1, P["l"])
    else:
        cv.hline(25 + dx, 28 + dx, by, P["l"])
        cv.hline(35 + dx, 38 + dx, by, P["l"])
    cv.set(32 + dx, 27 + dy, P["d"]); cv.set(32 + dx, 28 + dy, P["d"])
    cv.set(31 + dx, 28 + dy, P["S"])
    if mouth == "smile":
        cv.set(29 + dx, 30 + dy, P["n"]); cv.set(34 + dx, 30 + dy, P["n"])
        cv.hline(30 + dx, 33 + dx, 31 + dy, P["n"])
    elif mouth == "open":
        cv.rect(30 + dx, 30 + dy, 33 + dx, 31 + dy, P["n"])
    elif mouth == "grim":
        cv.hline(29 + dx, 34 + dx, 31 + dy, P["n"])
    else:  # flat
        cv.hline(30 + dx, 33 + dx, 30 + dy, P["n"])
    cv.set(24 + dx, 28 + dy, P["t"]); cv.set(25 + dx, 29 + dy, P["t"])
    cv.set(39 + dx, 28 + dy, P["S"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["d"])
    cv.set(29 + dx, 32 + dy, P["s"]); cv.set(30 + dx, 32 + dy, P["s"])
    cv.set(23 + dx, 11 + dy, P["W"]); cv.set(24 + dx, 10 + dy, P["W"])

def head_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0); blink = pose.get("blink", False)
    brow = pose.get("brow", "normal"); mouth = pose.get("mouth", "smile")
    sm = set()
    sm |= cv.mask_rect(26 + dx, 9 + dy, 39 + dx, 9 + dy)
    sm |= cv.mask_rect(24 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(23 + dx, 11 + dy, 42 + dx, 16 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["r"] if ((x - 23) // 2 + (y - 11) // 2) % 2 == 0 else P["K"])
    fm = set()
    fm |= cv.mask_rect(24 + dx, 17 + dy, 42 + dx, 28 + dy)
    fm |= cv.mask_rect(26 + dx, 29 + dy, 39 + dx, 31 + dy)
    fm |= cv.mask_rect(43 + dx, 25 + dy, 44 + dx, 27 + dy)
    cv.fill_mask(fm, P["s"])
    for y in range(17 + dy, 29 + dy):
        cv.set(24 + dx, y, P["S"])
    cv.hline(26 + dx, 39 + dx, 31 + dy, P["d"])
    cv.rect(24 + dx, 17 + dy, 27 + dx, 18 + dy, P["h"])
    cv.rect(23 + dx, 17 + dy, 24 + dx, 26 + dy, P["h"])
    cv.set(23 + dx, 19 + dy, P["H"])
    cv.vline(26 + dx, 19 + dy, 25 + dy, P["H"])
    emap = EYE_CLOSED if blink else EYE
    cv.ascii(35 + dx, 21 + dy, emap, EYE_MAP)
    if brow == "angry":
        cv.hline(35 + dx, 38 + dx, 19 + dy, P["l"]); cv.set(35 + dx, 20 + dy, P["l"])
    else:
        cv.hline(35 + dx, 38 + dx, 19 + dy, P["l"])
    cv.set(43 + dx, 26 + dy, P["d"]); cv.set(44 + dx, 26 + dy, P["d"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["d"])
    cv.set(29 + dx, 32 + dy, P["s"])
    if mouth == "smile":
        cv.set(40 + dx, 29 + dy, P["n"]); cv.hline(41 + dx, 42 + dx, 30 + dy, P["n"])
    elif mouth == "open":
        cv.rect(40 + dx, 29 + dy, 42 + dx, 30 + dy, P["n"])
    else:  # grim / flat
        cv.hline(40 + dx, 42 + dx, 30 + dy, P["n"])
    cv.set(25 + dx, 11 + dy, P["W"])

def head_N(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    sm = set()
    sm |= cv.mask_rect(25 + dx, 9 + dy, 38 + dx, 9 + dy)
    sm |= cv.mask_rect(22 + dx, 10 + dy, 41 + dx, 10 + dy)
    sm |= cv.mask_rect(21 + dx, 11 + dy, 42 + dx, 17 + dy)
    for (x, y) in list(sm):
        cv.set(x, y, P["r"] if ((x - 21) // 2 + (y - 11) // 2) % 2 == 0 else P["K"])
    hm = set()
    hm |= cv.mask_rect(22 + dx, 18 + dy, 41 + dx, 28 + dy)
    hm |= cv.mask_rect(24 + dx, 29 + dy, 39 + dx, 31 + dy)
    cv.fill_mask(hm, P["H"])
    for x in (25 + dx, 29 + dx, 33 + dx, 37 + dx):
        cv.vline(x, 19 + dy, 27 + dy, P["m"])
    cv.vline(31 + dx, 19 + dy, 28 + dy, P["h"])
    km = cv.mask_rect(29 + dx, 15 + dy, 35 + dx, 19 + dy)
    cv.fill_mask(km, P["r"])
    cv.set(31 + dx, 16 + dy, P["R"]); cv.set(33 + dx, 18 + dy, P["K"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["k"])
    cv.set(23 + dx, 11 + dy, P["W"])

def draw_leg(cv, hip_x, foot_x, foot_y, dark=False, short=False):
    c = P["q"] if dark else P["p"]
    cd = P["Q"]
    top_y = 50
    bot_y = foot_y - 3
    if short:  # kneel: short vertical leg, foot tucked back
        cv.rect(hip_x - 3, top_y, hip_x + 2, bot_y + 2, c)
        cv.rect(foot_x - 3, bot_y, foot_x + 3, foot_y, P["d"])
        return
    steps = max(abs(foot_x - hip_x), abs(bot_y - top_y), 1)
    for i in range(steps + 1):
        t = i / steps
        cx = round(hip_x + (foot_x - hip_x) * t)
        cy = round(top_y + (bot_y - top_y) * t)
        cv.rect(cx - 2, cy, cx + 2, cy, c)
    cv.set(foot_x - 2, bot_y, cd)
    cv.rect(foot_x - 3, foot_y - 2, foot_x + 3, foot_y, P["s"] if not dark else P["d"])
    cv.hline(foot_x - 3, foot_x + 3, foot_y, P["S"] if not dark else P["s"])

def torso_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    m = set()
    m |= cv.mask_rect(21 + dx, 34 + dy, 42 + dx, 36 + dy)
    m |= cv.mask_rect(23 + dx, 37 + dy, 40 + dx, 46 + dy)
    m |= cv.mask_rect(22 + dx, 47 + dy, 41 + dx, 47 + dy)
    m |= cv.mask_rect(21 + dx, 48 + dy, 42 + dx, 50 + dy)
    cv.fill_mask(m, P["i"])
    cv.hline(21 + dx, 42 + dx, 34 + dy, P["I"])
    cv.set(21 + dx, 34 + dy, P["L"]); cv.set(22 + dx, 34 + dy, P["L"])
    cv.vline(21 + dx, 35 + dy, 47 + dy, P["I"])
    cv.vline(42 + dx, 35 + dy, 47 + dy, P["j"])
    cv.hline(21 + dx, 42 + dx, 50 + dy, P["j"])
    cv.hline(29 + dx, 34 + dx, 34 + dy, P["c"])
    cv.rect(30 + dx, 35 + dy, 33 + dx, 37 + dy, P["c"])
    cv.set(31 + dx, 38 + dy, P["c"]); cv.set(32 + dx, 38 + dy, P["c"])
    for by in (42, 45):
        cv.set(32 + dx, by + dy, P["r"])
    cv.vline(26 + dx, 40 + dy, 46 + dy, P["j"])
    cv.vline(37 + dx, 40 + dy, 46 + dy, P["j"])
    cv.hline(22 + dx, 41 + dx, 47 + dy, P["J"])
    cv.set(42 + dx, 49 + dy, P["U"])

def torso_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    m = set()
    m |= cv.mask_rect(25 + dx, 34 + dy, 41 + dx, 36 + dy)
    m |= cv.mask_rect(26 + dx, 37 + dy, 40 + dx, 47 + dy)
    m |= cv.mask_rect(25 + dx, 48 + dy, 41 + dx, 50 + dy)
    cv.fill_mask(m, P["i"])
    cv.hline(25 + dx, 41 + dx, 34 + dy, P["I"])
    cv.vline(41 + dx, 35 + dy, 47 + dy, P["j"])
    cv.hline(25 + dx, 41 + dx, 50 + dy, P["j"])
    cv.set(32 + dx, 42 + dy, P["r"]); cv.set(32 + dx, 45 + dy, P["r"])
    cv.hline(26 + dx, 40 + dx, 47 + dy, P["J"])

def torso_N(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    m = set()
    m |= cv.mask_rect(21 + dx, 34 + dy, 42 + dx, 36 + dy)
    m |= cv.mask_rect(23 + dx, 37 + dy, 40 + dx, 46 + dy)
    m |= cv.mask_rect(22 + dx, 47 + dy, 41 + dx, 47 + dy)
    m |= cv.mask_rect(21 + dx, 48 + dy, 42 + dx, 50 + dy)
    cv.fill_mask(m, P["i"])
    cv.hline(21 + dx, 42 + dx, 34 + dy, P["I"])
    cv.vline(42 + dx, 35 + dy, 47 + dy, P["j"])
    cv.hline(21 + dx, 42 + dx, 50 + dy, P["j"])
    cv.vline(31 + dx, 35 + dy, 49 + dy, P["j"])
    cv.vline(32 + dx, 35 + dy, 49 + dy, P["j"])
    cv.hline(22 + dx, 41 + dx, 47 + dy, P["J"])

def body_S(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    hx, hy = pose.get("armL", (18, 49))
    arm(cv, 20 + dx, 36 + dy, hx + dx, hy + dy, 4, P["j"], P["J"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["d"])
    torso_S(cv, pose)
    arm(cv, 23 + dx, 35 + dy, 46 + dx, 43 + dy, 2, P["u"], P["u"])
    sway = pose.get("bag", 0)
    x0, x1 = 42 + dx + sway, 52 + dx + sway
    bm = cv.mask_rect(x0, 43 + dy, x1, 54 + dy)
    cv.fill_mask(bm, P["g"])
    cv.rect(x0, 43 + dy, x1, 47 + dy, P["u"])
    cv.hline(x0, x1, 43 + dy, P["G"])
    cv.set(47 + dx + sway, 45 + dy, P["C"])
    cv.set(47 + dx + sway, 46 + dy, P["e"])
    cv.hline(x0, x1, 54 + dy, P["u"])
    for yy in (49, 51, 53):
        cv.set(x0 + 2, yy + dy, P["G"])
    # front arm (right)
    mode = pose.get("armR", "hip")
    if mode == "hip":
        arm(cv, 43 + dx, 36 + dy, 47 + dx, 42 + dy, 4, P["i"], P["J"])
        arm(cv, 47 + dx, 42 + dy, 42 + dx, 48 + dy, 4, P["i"], P["J"])
        cv.set(48 + dx, 42 + dy, P["i"])
        cv.rect(41 + dx, 47 + dy, 44 + dx, 50 + dy, P["s"])
        cv.set(41 + dx, 50 + dy, P["S"])
    else:
        hx2, hy2 = mode
        arm(cv, 43 + dx, 36 + dy, hx2 + dx, hy2 + dy, 4, P["i"], P["J"])
        cv.rect(hx2 + dx - 1, hy2 + dy - 1, hx2 + dx + 1, hy2 + dy + 1, P["s"])

def body_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    hx, hy = pose.get("armL", (25, 49))
    arm(cv, 27 + dx, 36 + dy, hx + dx, hy + dy, 4, P["j"], P["J"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["d"])
    torso_E(cv, pose)
    arm(cv, 40 + dx, 35 + dy, 24 + dx, 44 + dy, 2, P["u"], P["u"])
    sway = pose.get("bag", 0)
    bm = cv.mask_rect(18 + dx + sway, 43 + dy, 27 + dx + sway, 54 + dy)
    cv.fill_mask(bm, P["g"])
    cv.rect(18 + dx + sway, 43 + dy, 27 + dx + sway, 47 + dy, P["u"])
    cv.hline(18 + dx + sway, 27 + dx + sway, 54 + dy, P["u"])
    mode = pose.get("armR", "hang")
    if mode == "hang":
        arm(cv, 39 + dx, 36 + dy, 42 + dx, 48 + dy, 4, P["i"], P["J"])
        cv.rect(41 + dx, 47 + dy, 44 + dx, 50 + dy, P["s"])
    else:
        hx2, hy2 = mode
        arm(cv, 39 + dx, 36 + dy, hx2 + dx, hy2 + dy, 4, P["i"], P["J"])
        cv.rect(hx2 + dx - 1, hy2 + dy - 1, hx2 + dx + 1, hy2 + dy + 1, P["s"])

def body_N(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0)
    hx, hy = pose.get("armL", (18, 49))
    arm(cv, 20 + dx, 36 + dy, hx + dx, hy + dy, 4, P["j"], P["J"])
    cv.rect(hx + dx - 1, hy + dy - 1, hx + dx + 1, hy + dy + 1, P["d"])
    torso_N(cv, pose)
    arm(cv, 40 + dx, 35 + dy, 18 + dx, 44 + dy, 2, P["u"], P["u"])
    sway = pose.get("bag", 0)
    bm = cv.mask_rect(11 + dx + sway, 43 + dy, 21 + dx + sway, 54 + dy)
    cv.fill_mask(bm, P["g"])
    cv.rect(11 + dx + sway, 43 + dy, 21 + dx + sway, 47 + dy, P["u"])
    cv.hline(11 + dx + sway, 21 + dx + sway, 54 + dy, P["u"])
    mode = pose.get("armR", "hang")
    if mode == "hang":
        arm(cv, 43 + dx, 36 + dy, 45 + dx, 49 + dy, 4, P["i"], P["J"])
        cv.rect(44 + dx, 48 + dy, 47 + dx, 51 + dy, P["s"])
    else:
        hx2, hy2 = mode
        arm(cv, 43 + dx, 36 + dy, hx2 + dx, hy2 + dy, 4, P["i"], P["J"])
        cv.rect(hx2 + dx - 1, hy2 + dy - 1, hx2 + dx + 1, hy2 + dy + 1, P["s"])

def legs_for(cv, dirn, pose):
    ll = pose.get("legL", (0, 0)); lr = pose.get("legR", (0, 0))
    short = pose.get("kneel", False)
    if dirn == "E":
        draw_leg(cv, 28, 28 + ll[0], 61 - ll[1], dark=True, short=short)
        draw_leg(cv, 35, 35 + lr[0], 61 - lr[1], short=short)
    else:
        draw_leg(cv, 27, 27 + ll[0], 61 - ll[1], short=short)
        draw_leg(cv, 36, 36 + lr[0], 61 - lr[1], short=short)

def draw_lying(cv, dirn, settle=False):
    """Die f2-4: lying horizontal, head left (S/N) / head right (E).
    Translated from build_hero_v12.py draw_lying (v12 palette keys -> forge)."""
    y0 = 50 if not settle else 51
    if dirn == "E":
        # head right
        hm = cv.mask_rect(36, y0 - 2, 54, y0 + 8)
        cv.fill_mask(hm, P["s"])
        cv.rect(50, y0 - 2, 54, y0 + 8, P["h"])
        cv.hline(40, 44, y0 + 3, P["l"])
        tm = cv.mask_rect(18, y0 + 2, 36, y0 + 9)
        cv.fill_mask(tm, P["i"])
        cv.hline(18, 36, y0 + 2, P["I"])
        lm = cv.mask_rect(6, y0 + 4, 18, y0 + 9)
        cv.fill_mask(lm, P["p"])
        cv.rect(4, y0 + 5, 7, y0 + 8, P["s"])
        scarf_checker(cv, 56, y0 - 1, 60, y0 + 2)
        cv.rect(30, y0 + 2, 38, y0 + 5, P["g"])
    else:
        hm = set()
        hm |= cv.mask_rect(12, y0 - 2, 24, y0 - 1)
        hm |= cv.mask_rect(9, y0, 27, y0 + 7)
        hm |= cv.mask_rect(12, y0 + 8, 24, y0 + 8)
        cv.fill_mask(hm, P["s"])
        if dirn == "N":
            cv.fill_mask(hm, P["h"])
            scarf_checker(cv, 10, y0 - 2, 26, y0)
        else:
            cv.rect(9, y0, 12, y0 + 7, P["h"])
            scarf_checker(cv, 10, y0 - 2, 26, y0 - 1)
            cv.hline(15, 19, y0 + 4, P["l"])
            cv.hline(22, 26, y0 + 4, P["l"])
            cv.set(17, y0 + 7, P["n"])
        cv.outline_mask(hm, P["D"])
        tm = cv.mask_rect(28, y0 + 2, 46, y0 + 9)
        cv.fill_mask(tm, P["i"])
        cv.hline(28, 46, y0 + 2, P["I"])
        cv.set(36, y0 + 5, P["r"])
        lm = cv.mask_rect(46, y0 + 4, 58, y0 + 9)
        cv.fill_mask(lm, P["p"])
        cv.rect(58, y0 + 5, 61, y0 + 8, P["s"])
        cv.outline_mask(tm, P["J"])
        cv.outline_mask(lm, P["Q"])
        cv.rect(38, y0 + 2, 46, y0 + 5, P["g"])
        # arm across chest
        arm(cv, 30, y0 + 4, 40, y0 + 7, 3, P["i"], P["J"])

# --- walk/idle pose tables (from v12) ---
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
        p["scarf"] = (f - 1) % 4
        p["bag"] = [0, 1, 0, -1, 0, 1, 0, -1][f]
        dl = WALK_ARML[f]; dr = WALK_ARMR[f]
        if dirn == "S":
            p["armL"] = (18 + dl[0], 49 + dl[1])
            if f in (1, 2, 5, 6):
                p["armR"] = (44 + dr[0], 48 + dr[1])
            else:
                p["armR"] = "hip"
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
    elif anim == "die":
        if f == 0:  # stumble, upright hurt-like
            p["dy"] = -1; p["dx"] = -1
            p["brow"] = "angry"; p["mouth"] = "open"; p["scarf"] = 0
            p["armL"] = (15, 40); p["armR"] = (49, 40)
        elif f == 1:  # kneel / collapse
            p["dy"] = 5; p["dx"] = 0; p["kneel"] = True
            p["brow"] = "angry"; p["mouth"] = "grim"; p["scarf"] = 1
            p["armL"] = (16, 54); p["armR"] = (46, 54)
        else:  # f2-4: lying (draw_lying), head/legs hidden
            p["lying"] = True; p["settle"] = (f >= 3)
    elif anim == "melee":
        p["scarf"] = [0, 1, 3, 1][f]
        if dirn == "S":
            if f == 0:
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (28, 46)
            elif f == 1:
                p["dx"] = 0; p["armL"] = (18, 49); p["armR"] = (44, 45)
            elif f == 2:  # HIT
                p["dx"] = 2; p["armL"] = (18, 49); p["armR"] = (55, 43)
            else:
                p["dx"] = 0; p["armL"] = (18, 49); p["armR"] = (44, 47)
        elif dirn == "E":
            if f == 0:
                p["dx"] = -2; p["armL"] = (23, 47); p["armR"] = (36, 44)
            elif f == 1:
                p["armL"] = (25, 49); p["armR"] = (46, 42)
            elif f == 2:  # HIT
                p["dx"] = 2; p["armL"] = (25, 49); p["armR"] = (55, 40)
            else:
                p["armL"] = (25, 49); p["armR"] = (44, 44)
        else:
            if f == 0:
                p["dx"] = -2; p["armL"] = (18, 49); p["armR"] = (28, 46)
            elif f == 1:
                p["armL"] = (18, 49); p["armR"] = (44, 45)
            elif f == 2:  # HIT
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

# --- export: canvas region -> PixelSpec rows ---
def export_rows(cv, x0, y0, x1, y1):
    rows = []
    for y in range(y0, y1 + 1):
        row = ""
        for x in range(x0, x1 + 1):
            px = cv.get(x, y)
            if px[3] == 0:
                row += "."
            else:
                rgb = px[:3]
                ch = RGB2CH.get(rgb)
                if ch is None:
                    raise ValueError(f"color {rgb} at ({x},{y}) not in palette")
                row += ch
        rows.append(row)
    # trim trailing all-dot rows/cols is NOT done (keep fixed box)
    return rows

# Layer boxes (fixed): (x0, y0, x1, y1)
# Widened vs v1 to fit die f1 (dy=5, head to y38), melee hit hand (x56),
# and lying figure (die f2-4, x4-61, y48-59) in the body box.
HEAD_BOX = (6, 8, 42, 38)    # scarf tail + head + knot
BODY_BOX = (4, 34, 61, 61)   # arms + torso + strap + bag (+ lying figure)
LEGS_BOX = (18, 48, 45, 61)  # legs + feet

HEAD_FN = {"S": head_S, "E": head_E, "N": head_N}
BODY_FN = {"S": body_S, "E": body_E, "N": body_N}

def draw_pose(dirn, anim, f):
    """Return (head_rows, body_rows, legs_rows) for one pose.
    Die f2-4: lying figure in body layer only (head/legs empty)."""
    p = pose_for(anim, f, dirn)
    if p.get("lying"):
        bc = C()
        draw_lying(bc, dirn, settle=p.get("settle", False))
        body_rows = export_rows(bc, *BODY_BOX)
        hw = HEAD_BOX[2] - HEAD_BOX[0] + 1
        hh = HEAD_BOX[3] - HEAD_BOX[1] + 1
        lw = LEGS_BOX[2] - LEGS_BOX[0] + 1
        lh = LEGS_BOX[3] - LEGS_BOX[1] + 1
        head_rows = ["." * hw] * hh
        legs_rows = ["." * lw] * lh
        return head_rows, body_rows, legs_rows
    # head
    hc = C()
    scarf_tail(hc, p.get("scarf", 0))
    HEAD_FN[dirn](hc, p)
    if dirn in ("S", "E"):
        knot_left(hc)
    head_rows = export_rows(hc, *HEAD_BOX)
    # body
    bc = C()
    BODY_FN[dirn](bc, p)
    body_rows = export_rows(bc, *BODY_BOX)
    # legs
    lc = C()
    legs_for(lc, dirn, p)
    legs_rows = export_rows(lc, *LEGS_BOX)
    return head_rows, body_rows, legs_rows

ANIMS = {"idle": 4, "walk": 8, "shoot": 2, "hurt": 1, "die": 5,
         "melee": 4, "dash": 3, "wade": 6, "throw": 3, "interact": 2}
MS = {"idle": 180, "walk": 90, "shoot": 60, "hurt": 120, "die": 120,
      "melee": 70, "dash": 60, "wade": 120, "throw": 80, "interact": 200}
LOOP = {"idle", "walk", "wade", "interact"}

def build_spec():
    poses = {}
    frames = []
    # all 10 anims, S/E/N = 114 frames
    for dirn in ("S", "E", "N"):
        for anim, n in ANIMS.items():
            for f in range(n):
                key = f"{anim}_{dirn}_{f}"
                hr, br, lr = draw_pose(dirn, anim, f)
                poses[f"head_{key}"] = hr
                poses[f"body_{key}"] = br
                poses[f"legs_{key}"] = lr
                if anim == "die" and f >= 2:
                    # lying: body only, head/legs hidden
                    frames.append({"name": key,
                                   "layers": {"head": {"hidden": True},
                                              "body": {"rows": f"body_{key}"},
                                              "legs": {"hidden": True}}})
                else:
                    frames.append({"name": key,
                                   "layers": {"head": {"rows": f"head_{key}"},
                                              "body": {"rows": f"body_{key}"},
                                              "legs": {"rows": f"legs_{key}"}}})
    clips = {}
    for dirn in ("S", "E", "N"):
        for anim, n in ANIMS.items():
            clips[f"{anim}_{dirn}"] = {"frames": [f"{anim}_{dirn}_{f}" for f in range(n)],
                                        "duration_ms": MS[anim],
                                        "loop": anim in LOOP}
    spec = {
        "schema": "codeart2d.pixelspec.v1",
        "name": "hero_forge",
        "canvas": [64, 64],
        "anchor_px": [32, 61],
        "palette": PAL_HEX,
        "outline": {
            "mode": "selout",
            "color": "k",
            "map": {
                "s": "D", "S": "D", "d": "D", "D": "D", "b": "D",
                "h": "k", "H": "k", "m": "k", "k": "k",
                "i": "J", "I": "J", "L": "J", "j": "J", "J": "J",
                "c": "E", "C": "E", "e": "E", "E": "E",
                "r": "T", "R": "T", "t": "T", "T": "T",
                "p": "Q", "q": "Q", "Q": "Q",
                "g": "u", "G": "u", "u": "u",
                "l": "k", "y": "k", "w": "k", "v": "k",
                "n": "t", "K": "E", "W": "J", "U": "J",
            },
        },
        "layers": [
            {"name": "legs", "z": 0, "origin": [LEGS_BOX[0], LEGS_BOX[1]],
             "rows": f"legs_idle_S_0"},
            {"name": "body", "z": 1, "origin": [BODY_BOX[0], BODY_BOX[1]],
             "rows": f"body_idle_S_0"},
            {"name": "head", "z": 2, "origin": [HEAD_BOX[0], HEAD_BOX[1]],
             "rows": f"head_idle_S_0"},
        ],
        "poses": poses,
        "frames": frames,
        "clips": clips,
    }
    return spec

if __name__ == "__main__":
    spec = build_spec()
    out = os.path.join(OUT_DIR, "hero_forge_full.pixelspec.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=1, ensure_ascii=False)
    print("wrote", out)
    print("poses:", len(spec["poses"]), "frames:", len(spec["frames"]), "clips:", len(spec["clips"]))
