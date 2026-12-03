#!/usr/bin/env python3
"""NPC v12 — roles / girl / crowd (ve moi hoan toan, khong dung sheet cu).
- npc_roles_v12.png: 5 hang vai tro x 9 cot (idle2, walk4, work2, wave1), huong E.
- npc_girl_v12.png: 1 hang x 6 cot (idle2, walk4), huong E.
- npc_crowd_v12.png: luoi 5x4 khung 64x64 nhu code drawCrowdFace/CROWD_* dang
  dung (mat 0-7, toc roi 0-3, kid, militia, stranger), huong E, ve moi.
Chay: python3 build_npc_crowd_v12.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from npc_lib import (C, PAL, hx, head_S, head_E, head_N, hat_layer,
                     body_S, body_E, body_N, prop_back, prop_hand,
                     build_sheet, write_json, preview_strip)
from build_npc_v12 import draw_frame, SPECS
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
PREV = os.path.expanduser("~/workspace/pilot-previews/redraw-chars/npc-v12")

def S4(a, b, c, d):
    return (hx(a), hx(b), hx(c), hx(d))

# --- Roles: moi hang 1 vai tro, 1 mon dac trung ---
ROLE_SPECS = [
    ("CANH_GAC", dict(shirt=S4("#8a9a62", "#6a7a4a", "#4e5c34", "#36401f"),
                      hair="short", hat="cap", prop="rifle")),
    ("NONG_DAN", dict(shirt=S4("#a8885e", "#8a6a44", "#6a4a2c", "#4a3018"),
                      hair="short", hat="nonla")),
    ("THO", dict(shirt=S4("#8a94a0", "#6a7682", "#4e5862", "#363e46"),
                 hair="short", hat="headband")),
    ("BUON_BAN", dict(shirt=S4("#d88a7a", "#b85e4e", "#96443a", "#6e2f26"),
                      hair="long", prop="pole")),
    ("DAN_THUONG", dict(shirt=S4("#6aa89a", "#4e8a7c", "#38685c", "#264840"),
                        hair="short")),
]

def draw_work_E(spec, tool, phase):
    """Khung lam viec huong E: idle + cui nhe + dung cu o tay."""
    cv = draw_frame(spec, "E", "idle", 0)
    P = PAL
    yT = 33
    if tool == "rifle":
        # sung cam ngang truoc nguc
        cv.rect(30, yT + 6, 50, yT + 7, P["wood"])
        cv.rect(48, yT + 5, 54, yT + 8, P["steel"])
        cv.set(30, yT + 6, P["woodD"])
        if phase == 1:
            cv.rect(30, yT + 3, 50, yT + 4, P["wood"])
            cv.rect(48, yT + 2, 54, yT + 5, P["steel"])
    elif tool == "hoe":
        # cuoc: can dai cheo xuong dat truoc mat
        for i in range(14):
            cv.set(38 + i, yT + 8 + i, P["wood"])
        cv.rect(50, yT + 21, 55, yT + 24, P["steelD"])
        if phase == 1:
            for i in range(14):
                cv.set(38 + i, yT + 6 + i, P["wood"])
            cv.rect(50, yT + 19, 55, yT + 22, P["steelD"])
    elif tool == "hammer":
        cv.vline(42, yT + 8, yT + 16, P["wood"])
        cv.rect(39, yT + 6, 45, yT + 8, P["steel"])
        if phase == 1:
            cv.vline(42, yT + 4, yT + 12, P["wood"])
            cv.rect(39, yT + 2, 45, yT + 4, P["steel"])
    elif tool == "pole":
        pass  # don ganh da ve trong prop_back
    elif tool == "broom":
        for i in range(12):
            cv.set(40 + i, yT + 8 + i, P["wood"])
        cv.rect(50, yT + 19, 56, yT + 23, hx("#c8a050"))
        if phase == 1:
            for i in range(12):
                cv.set(40 + i, yT + 6 + i, P["wood"])
            cv.rect(50, yT + 17, 56, yT + 21, hx("#c8a050"))
    return cv

ROLE_TOOLS = ["rifle", "hoe", "hammer", "pole", "broom"]

def build_roles():
    grid = [None] * (5 * 9)
    for r, (role, spec) in enumerate(ROLE_SPECS):
        spec = dict(spec)
        # idle2 / walk4 / wave1 lay tu draw_frame huong E
        grid[r * 9 + 0] = draw_frame(spec, "E", "idle", 0)
        grid[r * 9 + 1] = draw_frame(spec, "E", "idle", 1)
        for fi in range(4):
            grid[r * 9 + 2 + fi] = draw_frame(spec, "E", "walk", fi)
        grid[r * 9 + 6] = draw_work_E(spec, ROLE_TOOLS[r], 0)
        grid[r * 9 + 7] = draw_work_E(spec, ROLE_TOOLS[r], 1)
        grid[r * 9 + 8] = draw_frame(spec, "E", "wave", 0)
    sheet = build_sheet(grid, cols=9)
    png = os.path.join(ROOT, "public/assets/pixel/npc_roles_v12.png")
    sheet.save(png)
    # check_sheet khong biet colOffset nen JSON khai 1 anim/hang phu 9 cot
    # (kiem het o: rong, cham mep, chan o neo); anh xa anim->cot that nam
    # o "cols" + ROLE_COLS trong src/villagers.ts (game khong doc JSON).
    anims = {}
    for r, (role, _s) in enumerate(ROLE_SPECS):
        anims[f"row_{role}"] = {"row": r, "frames": 9, "ms": 200, "loop": True}
    cols = {"idle": [0, 1], "walk": [2, 3, 4, 5], "work": [6, 7], "wave": [8]}
    write_json(os.path.join(ROOT, "public/assets/pixel/npc_roles_v12.json"),
               "npc_roles_v12.png", 64, 64, (32, 61), anims,
               {"hand": {"E": {"x": 44, "y": 40}}, "head": {"E": {"x": 32, "y": 22}},
                "eyes": {"E": [{"x": 36, "y": 23}]}, "cols": cols},
               (15, 8, 34, 55), hurtbox=(17, 10, 30, 51))
    preview_strip(grid, os.path.join(PREV, "roles-strip.png"), scale=4, cols=9)
    print("roles:", sheet.size, "mau=", len({p[:3] for f in grid if f for p in f.im.getdata() if p[3] > 0}))

def build_girl():
    spec = dict(shirt=S4("#e8c878", "#c8a050", "#a8884a", "#7a5c38"),
                hair="long", prop="basket")
    grid = [draw_frame(spec, "E", "idle", 0), draw_frame(spec, "E", "idle", 1)]
    grid += [draw_frame(spec, "E", "walk", fi) for fi in range(4)]
    sheet = build_sheet(grid, cols=6)
    png = os.path.join(ROOT, "public/assets/pixel/npc_girl_v12.png")
    sheet.save(png)
    anims = {"idle_E": {"row": 0, "frames": 2, "ms": 200, "loop": True},
             # walk o cot 2-5; check_sheet khong biet offset nen khai 6 cot
             # (kiem het hang); anh xa that: idle 0-1, walk 2-5.
             "walk_E": {"row": 0, "frames": 6, "ms": 160, "loop": True}}
    write_json(os.path.join(ROOT, "public/assets/pixel/npc_girl_v12.json"),
               "npc_girl_v12.png", 64, 64, (32, 61), anims,
               {"hand": {"E": {"x": 44, "y": 40}}, "head": {"E": {"x": 32, "y": 22}},
                "eyes": {"E": [{"x": 36, "y": 23}]}},
               (15, 8, 34, 55), hurtbox=(17, 10, 30, 51))
    preview_strip(grid, os.path.join(PREV, "girl-strip.png"), scale=6, cols=6)
    print("girl:", sheet.size)

# --- Crowd: luoi 5x4, mat 0-7 + toc roi + kid + militia + stranger ---
CROWD_FACE_SPECS = [
    # (ten, spec) — toc mac dinh trong khung phai khop CROWD_FACE_HAIR
    ("ba-gia", dict(shirt=S4("#9a7a8a", "#7a5c6e", "#5c4452", "#40303a"),
                    hair="bun", old=True)),
    ("nam-tre", dict(shirt=S4("#6aa89a", "#4e8a7c", "#38685c", "#264840"), hair="short")),
    ("nam-tron-rau", dict(shirt=S4("#a8885e", "#8a6a44", "#6a4a2c", "#4a3018"),
                          hair="short", beard="short")),
    ("nam-trung-nien", dict(shirt=S4("#7a9ab8", "#5a7a9a", "#42607e", "#2e4460"),
                            hair="short", belly=True)),
    ("nu-dai", dict(shirt=S4("#6aa89a", "#4e8a7c", "#38685c", "#264840"), hair="long")),
    ("nu-tre", dict(shirt=S4("#d88a7a", "#b85e4e", "#96443a", "#6e2f26"),
                    hair="braid", young=True)),
    ("nu-trung-nien", dict(shirt=S4("#7a9ab8", "#5a7a9a", "#42607e", "#2e4460"),
                           hair="long", hat="khan_ran_xanh")),
    ("ong-gia", dict(shirt=S4("#9a9a92", "#7a7a72", "#5a5a54", "#3c3c38"),
                     hair="grey_short", beard="short", old=True, prop="cane")),
]
# Dam dong dung ao 3 tong (L=M) + gop ramp chung (nu-dai chung teal voi
# nam-tre, nu-trung-nien chung xanh voi nam-trung-nien) de sheet <=64 mau.
def crowd_spec(spec):
    s = dict(spec)
    L, M, D, DD = s["shirt"]
    s["shirt"] = (M, M, D, DD)
    return s
# headTop moi mat theo art moi (toc/bun/khan)
CROWD_HEADTOP = [10, 11, 11, 11, 11, 11, 10, 13]

def draw_hair_cell(kind):
    """O toc roi 64x64: chi toc, toa do nhu trong khung mat (dau y11..32)."""
    cv = C()
    P = PAL
    if kind == 0:  # bui-nu-tram: bui + tram cai
        bm = cv.mask_rect(28, 8, 35, 11)
        cv.fill_mask(bm, P["hair"]); cv.set(30, 9, P["hairL"])
        cv.outline_mask(bm, P["hairDD"])
        cv.rect(23, 11, 40, 13, P["hair"])
        cv.set(31, 12, hx("#e8c820"))
    elif kind == 1:  # toc-bac
        m = set()
        m |= cv.mask_rect(23, 11, 40, 14)
        m |= cv.mask_rect(22, 14, 23, 20)
        m |= cv.mask_rect(40, 14, 41, 20)
        cv.fill_mask(m, P["grey"]); cv.set(24, 11, P["greyL"])
        cv.outline_mask(m, P["greyDD"])
    elif kind == 2:  # toc-mai-dai
        cv.rect(23, 11, 40, 13, P["hair"])
        cv.rect(22, 11, 23, 30, P["hair"]); cv.rect(40, 11, 41, 30, P["hair"])
        cv.set(22, 13, P["hairL"]); cv.set(40, 13, P["hairL"])
    elif kind == 3:  # toc-ngan-nam
        cv.rect(23, 11, 40, 13, P["hair"])
        cv.rect(22, 11, 23, 18, P["hair"]); cv.rect(40, 11, 41, 18, P["hair"])
        cv.set(24, 11, P["hairL"])
    return cv

def draw_kid(lost=False):
    """Tre con ~38px: dau to, chan o y52 (CROWD_KID.feetY=52)."""
    cv = C()
    P = PAL
    # dau: y14..30 (to), than y31..42, chan y43..52
    fm = set()
    fm |= cv.mask_rect(24, 14, 39, 14)
    fm |= cv.mask_rect(22, 15, 41, 27)
    fm |= cv.mask_rect(24, 28, 39, 30)
    cv.fill_mask(fm, P["skin"])
    cv.rect(23, 15, 40, 17, P["hair"])
    cv.rect(22, 15, 23, 22, P["hair"]); cv.rect(40, 15, 41, 22, P["hair"])
    cv.outline_mask(fm, P["skinDD"])
    cv.ascii(26, 20, ["###", "#H#", "###"], {"#": P["lash"], "H": P["eyeHi"]})
    cv.ascii(34, 20, ["###", "#H#", "###"], {"#": P["lash"], "H": P["eyeHi"]})
    cv.hline(30, 33, 27, P["mouth"])
    # than ao do (dung do co san) + quan
    bm = cv.mask_rect(24, 31, 39, 42)
    cv.fill_mask(bm, P["red"])
    cv.outline_mask(bm, P["redD"])
    for (lx, off) in ((26, 0), (33, 0)):
        cv.rect(lx + off, 43, lx + 4 + off, 51, P["pants"])
        cv.rect(lx + off, 51, lx + 4 + off, 52, P["shoe"])
    if lost:
        # mat nhoe + hu dom dom
        cv.rect(26, 21, 28, 22, P["eyeLo"]); cv.rect(34, 21, 36, 22, P["eyeLo"])
        cv.rect(46, 36, 51, 42, P["lantern"])
        cv.rect(47, 37, 50, 41, P["lanternL"])
    return cv

def draw_stranger(walk=0):
    """Nguoi la: ao choang toi + mu trum, chan o y61.
    Dung lai ramp ao tim than co san (khong them mau moi)."""
    cv = C()
    P = PAL
    dy = -1 if walk in (1, 2) else 0
    cloakM, cloakD, cloakDD = hx("#5a4a7a"), hx("#42365e"), hx("#2c2440")
    cloakL = hx("#7a6a9a")
    # ao choang dai toi y59, giay y59..61
    m = set()
    m |= cv.mask_rect(26, 12 + dy, 37, 13 + dy)  # chop mu
    m |= cv.mask_rect(24, 14 + dy, 39, 15 + dy)
    m |= cv.mask_rect(22, 16 + dy, 41, 47 + dy)
    m |= cv.mask_rect(20, 30 + dy, 43, 59 + dy)
    m |= cv.mask_rect(24, 48 + dy, 39, 59 + dy)
    cv.fill_mask(m, cloakM)
    for y in range(16 + dy, 59 + dy):
        cv.set(22, y, cloakL)
    cv.hline(20, 43, 59 + dy, cloakD)
    cv.outline_mask(m, cloakDD)
    # mu trum + mat toi chi thay 2 diem sang
    cv.rect(24, 14 + dy, 39, 16 + dy, cloakD)
    cv.set(28, 22 + dy, P["rimCool"]); cv.set(35, 22 + dy, P["rimCool"])
    cv.set(29, 23 + dy, P["rimCool"]); cv.set(36, 23 + dy, P["rimCool"])
    # mui giay duoi gam ao
    cv.rect(26, 59 + dy, 30, 61 + dy, P["shoe"])
    cv.rect(33, 59 + dy, 37, 61 + dy, P["shoe"])
    if walk:
        cv.rect(24, 52 + dy, 28, 58 + dy, cloakD)
        cv.rect(35, 52 + dy, 39, 58 + dy, cloakD)
    return cv

def build_crowd():
    grid = [None] * 20
    # row0: mat 0-4, row1: mat 5-7 + stranger(idle, tam) + toc0
    # (o (4,1) trong code cu la toc0 bui-nu-tram; stranger idle dung o (3,3))
    for i, (_n, spec) in enumerate(CROWD_FACE_SPECS):
        grid[i] = draw_frame(crowd_spec(spec), "E", "idle", 0)
    grid[9] = draw_hair_cell(0)  # (4,1) toc bui-nu-tram
    grid[10] = draw_hair_cell(1)  # (0,2) toc-bac
    grid[11] = draw_hair_cell(2)  # (1,2) toc-mai-dai
    grid[12] = draw_hair_cell(3)  # (2,2) toc-ngan-nam
    grid[13] = draw_kid(False)    # (3,2) kid-walk
    grid[14] = draw_kid(True)     # (4,2) kid-lost
    # row3: militia stand/fire (E, sung), stranger idle/walk0/walk1
    mil = crowd_spec(dict(shirt=S4("#8a9a62", "#6a7a4a", "#4e5c34", "#36401f"),
               hair="short", hat="cap", prop="rifle"))
    grid[15] = draw_frame(mil, "E", "idle", 0)
    grid[16] = draw_work_E(mil, "rifle", 1)
    grid[17] = draw_stranger(0)
    grid[18] = draw_stranger(1)
    grid[19] = draw_stranger(2)
    sheet = build_sheet(grid, cols=5)
    png = os.path.join(ROOT, "public/assets/pixel/npc_crowd_v12.png")
    sheet.save(png)
    # check_sheet chi kiem o co chan o neo (mat + militia/stranger); o toc
    # roi (chi toc tren dau) + kid (chan y52) kiem bang check_crowd_cells.py.
    anims = {"faces_row0": {"row": 0, "frames": 5, "ms": 200, "loop": True},
             "faces_row1": {"row": 1, "frames": 3, "ms": 200, "loop": True},
             "row3_all": {"row": 3, "frames": 5, "ms": 200, "loop": True}}
    write_json(os.path.join(ROOT, "public/assets/pixel/npc_crowd_v12.json"),
               "npc_crowd_v12.png", 64, 64, (32, 61), anims,
               {"hand": {"E": {"x": 44, "y": 40}}, "head": {"E": {"x": 32, "y": 22}},
                "eyes": {"E": [{"x": 36, "y": 23}]}},
               (15, 8, 34, 55), hurtbox=(17, 10, 30, 51))
    preview_strip(grid, os.path.join(PREV, "crowd-strip.png"), scale=4, cols=5)
    print("crowd:", sheet.size, "mau=", len({p[:3] for f in grid if f for p in f.im.getdata() if p[3] > 0}))

if __name__ == "__main__":
    build_roles()
    build_girl()
    build_crowd()
