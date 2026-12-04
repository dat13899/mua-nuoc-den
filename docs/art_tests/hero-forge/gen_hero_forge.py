#!/usr/bin/env python3
"""Generate hero PixelSpec (idle + walk, S/E/N) — forge exploration.
Draws the hero with the v12 identity/palette (khăn rằn, áo bà ba chàm/kem,
túi da hông phải, sẹo má trái, chân trần), exports PixelSpec JSON.
NO manual outlines — render_pixelspec.py adds selout.
Layers: legs (z0), body (z1), head (z2). Canvas 64x64, anchor (32,61).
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
    cv.hline(25 + dx, 28 + dx, by, P["l"])
    cv.hline(35 + dx, 38 + dx, by, P["l"])
    cv.set(32 + dx, 27 + dy, P["d"]); cv.set(32 + dx, 28 + dy, P["d"])
    cv.set(31 + dx, 28 + dy, P["S"])
    cv.set(29 + dx, 30 + dy, P["n"]); cv.set(34 + dx, 30 + dy, P["n"])
    cv.hline(30 + dx, 33 + dx, 31 + dy, P["n"])
    cv.set(24 + dx, 28 + dy, P["t"]); cv.set(25 + dx, 29 + dy, P["t"])
    cv.set(39 + dx, 28 + dy, P["S"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["d"])
    cv.set(29 + dx, 32 + dy, P["s"]); cv.set(30 + dx, 32 + dy, P["s"])
    cv.set(23 + dx, 11 + dy, P["W"]); cv.set(24 + dx, 10 + dy, P["W"])

def head_E(cv, pose):
    dy = pose.get("dy", 0); dx = pose.get("dx", 0); blink = pose.get("blink", False)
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
    cv.hline(35 + dx, 38 + dx, 19 + dy, P["l"])
    cv.set(43 + dx, 26 + dy, P["d"]); cv.set(44 + dx, 26 + dy, P["d"])
    cv.rect(29 + dx, 32 + dy, 34 + dx, 33 + dy, P["d"])
    cv.set(29 + dx, 32 + dy, P["s"])
    cv.set(40 + dx, 29 + dy, P["n"]); cv.hline(41 + dx, 42 + dx, 30 + dy, P["n"])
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

def draw_leg(cv, hip_x, foot_x, foot_y, dark=False):
    c = P["q"] if dark else P["p"]
    cd = P["Q"]
    top_y = 50
    bot_y = foot_y - 3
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
    if dirn == "E":
        draw_leg(cv, 28, 28 + ll[0], 61 - ll[1], dark=True)
        draw_leg(cv, 35, 35 + lr[0], 61 - lr[1])
    else:
        draw_leg(cv, 27, 27 + ll[0], 61 - ll[1])
        draw_leg(cv, 36, 36 + lr[0], 61 - lr[1])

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
HEAD_BOX = (6, 9, 42, 33)    # scarf tail + head + knot
BODY_BOX = (11, 34, 55, 54)  # arms + torso + strap + bag
LEGS_BOX = (18, 48, 45, 61)  # legs + feet

HEAD_FN = {"S": head_S, "E": head_E, "N": head_N}
BODY_FN = {"S": body_S, "E": body_E, "N": body_N}

def draw_pose(dirn, anim, f):
    """Return (head_rows, body_rows, legs_rows) for one pose."""
    p = pose_for(anim, f, dirn)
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

def build_spec():
    poses = {}
    frames = []
    # idle 4 + walk 8, S/E/N
    for dirn in ("S", "E", "N"):
        for anim, n in (("idle", 4), ("walk", 8)):
            for f in range(n):
                key = f"{anim}_{dirn}_{f}"
                hr, br, lr = draw_pose(dirn, anim, f)
                poses[f"head_{key}"] = hr
                poses[f"body_{key}"] = br
                poses[f"legs_{key}"] = lr
                frames.append({"name": key,
                               "layers": {"head": {"rows": f"head_{key}"},
                                          "body": {"rows": f"body_{key}"},
                                          "legs": {"rows": f"legs_{key}"}}})
    clips = {}
    for dirn in ("S", "E", "N"):
        clips[f"idle_{dirn}"] = {"frames": [f"idle_{dirn}_{f}" for f in range(4)],
                                  "duration_ms": 180, "loop": True}
        clips[f"walk_{dirn}"] = {"frames": [f"walk_{dirn}_{f}" for f in range(8)],
                                  "duration_ms": 90, "loop": True}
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
    out = os.path.join(OUT_DIR, "hero_forge_idle_walk.pixelspec.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=1, ensure_ascii=False)
    print("wrote", out)
    print("poses:", len(spec["poses"]), "frames:", len(spec["frames"]), "clips:", len(spec["clips"]))
