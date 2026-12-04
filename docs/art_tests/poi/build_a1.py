#!/usr/bin/env python3
"""POI dot 1: A1 campfire, A2 well, A3 rain jar, A4 whetstone.
Chay: python3 build_a1.py  (tu docs/art_tests/poi/)
Ref: ref-poi-fire-a (vong da + cui + lua), ref-poi-well-a/b (vanh da + gach do + reu),
     ref-poi-jar-a/b (men nau + dai rong + nap), da mai: da xam mon long + de go.
Silhouette chon: campfire = vong tron thap + lua nhon giua; gieng = khoi chu nhat
thap + cot dung phai + can vot cheo (doc ngay nho cot + can); lu = bau tron co
mieng hep; da mai = de go thap + da xam nam ngang tren.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from poi_lib import C, P, hx, save_sheet, preview_frames, ellipse, shade_box, sel_out
from charlib import build_sheet

# ---------------------------------------------------------------- A1 campfire
# CHI dung mau trong FIRE ramp cua check_assetsweep_g3 (A301):
# #262422 #8a3a26 #a8261a #d94a38 #ee6420 #ff7a33 #ffb84d #ffd27a #fffbe0 #6a6a62
# (da vang/gach do/reu cua cac sheet khac KHONG duoc dung o day — G3 fail).
# Da: chi 1 xam #6a6a62 + vien #262422; cui: go chay #8a3a26/#a8261a, dau cat
# hong than #ee6420; reu bo (khong co xanh la trong ramp).
CF = {'out': hx('#262422'), 'stone': hx('#6a6a62'), 'log': hx('#8a3a26'), 'logD': hx('#a8261a'),
      'cut': hx('#ee6420'), 'fL': hx('#ffd27a'), 'f': hx('#ffb84d'), 'fM': hx('#ff7a33'),
      'fD': hx('#d94a38'), 'ember': hx('#ee6420')}


def flame(cv, cx, base_y, h, lean, phase):
    """Lua: nhon dinh, rong nhat o 2/3 chieu cao, hep dan ve day."""
    for i, y in enumerate(range(base_y - h, base_y + 1)):
        t = (y - (base_y - h)) / max(h, 1)  # 0 dinh -> 1 day
        hw = max(1, round(6.5 * (t ** 0.6) * (1 - 0.18 * max(0.0, t - 0.8) / 0.2)))
        if i < 2:
            hw = 1
        # meo lua: dinh lech theo lean, day dung yen
        x0 = cx + round(lean * (1 - t)) + (1 if (phase + y) % 6 == 0 else 0)
        for dx in range(-hw, hw + 1):
            ad = abs(dx)
            if ad <= 1:
                c = CF['fL']
            elif ad <= hw * 0.55:
                c = CF['f']
            elif ad <= hw * 0.85:
                c = CF['fM']
            else:
                c = CF['fD']
            cv.set(x0 + dx, y, c)


def campfire_frame(phase):
    cv = C(64, 64)
    # vong da: ellip truoc, da xam xen ke khoang toi, lo lua hep hon, thay da
    ellipse(cv, 32, 55, 20, 4, CF['out'])
    ellipse(cv, 32, 54, 14, 2, CF['out'])
    stones = [(13, 55), (18, 57), (23, 58), (28, 58), (33, 58), (38, 58), (43, 57), (48, 55)]
    for i, (x, y) in enumerate(stones):
        cv.rect(x, y, x + 3, y + 2, CF['stone'])
    # cui cheo: 2 thanh go chay + dau cat hong than, cho ra ngoai vong da
    for (x0, y0, x1, y1) in [(16, 52, 46, 47), (47, 52, 17, 47)]:
        steps = max(abs(x1 - x0), abs(y1 - y0))
        for s in range(steps + 1):
            x = round(x0 + (x1 - x0) * s / steps); y = round(y0 + (y1 - y0) * s / steps)
            cv.rect(x, y, x + 1, y + 1, CF['log'])
            cv.set(x, y + 1, CF['logD'])
    cv.rect(16, 50, 17, 51, CF['cut']); cv.rect(46, 50, 47, 51, CF['cut'])
    # than hong giua cui
    cv.set(30, 51, CF['ember']); cv.set(33, 51, CF['fD']); cv.set(36, 50, CF['ember'])
    # lua: 4 do cao + lech, lap 8 khung
    heights = [26, 22, 18, 14, 20, 26, 22, 16]
    leans = [1, 0, -1, 0, 1, -1, 0, 1]
    h = heights[phase % 8]; lean = leans[phase % 8]
    flame(cv, 32, 50, h, lean, phase)
    # luoi lua phu ben phai (nho, dinh sat lua chinh)
    flame(cv, 38, 50, max(8, h - 12), 1, phase + 2)
    sel_out(cv, dark=CF['out'])
    return cv


# ---------------------------------------------------------------- A2 well
def well_frame(state):
    """state: open | covered | dipping. Khung 80x80, neo (40,75)."""
    cv = C(80, 80)
    # cot dung (sau vong gieng): go + khop
    cv.rect(60, 8, 63, 52, P['wood'])
    cv.vline(60, 8, 52, P['woodLL'])
    for y in (16, 28, 40):
        cv.hline(60, 63, y, P['woodD'])
    cv.rect(59, 6, 64, 8, P['woodD'])
    # day do quan dau cot (diem nhan am)
    cv.rect(60, 10, 63, 11, P['red'])
    # can vot: tu dau cot xuong mieng gieng; dipping thi ha thap hon
    tip = 4 if state == 'dipping' else 0
    by = 20 + tip
    for s in range(40):
        x = round(61 - (61 - 24) * s / 39); y = round(10 + (by - 10) * s / 39)
        cv.set(x, y, P['woodHi']); cv.set(x, y + 1, P['woodD'])
    # doi trong da o dau cot: khoi vuong + diem sang
    cv.rect(64, 8, 68, 12, P['stoneD']); cv.set(64, 8, P['stoneL']); cv.set(65, 8, P['stoneL'])
    # vong gieng: nen vua toi truoc, roi xep gach da len (khong de lo trong suot)
    cv.rect(14, 52, 66, 74, P['stoneD'])
    for row, (y0, y1, base) in enumerate(((52, 59, P['stoneL']), (60, 66, P['stone']), (67, 74, P['stoneDD']))):
        off = 2 if row % 2 else 0
        for k in range(6):
            x0 = 14 + off + k * 9
            if x0 > 64:
                break
            cv.rect(x0, y0, min(x0 + 7, 66), y1, base if k % 2 == 0 else P['stone'])
            cv.set(x0, y0, P['stoneL'])
        cv.hline(14, 66, y1, P['stoneD'])
    cv.hline(14, 66, 51, P['stoneL'])
    # mieng gieng: toi + nuoc long lanh; 2 vien gach do lo ra o mep trong
    ellipse(cv, 40, 52, 12, 4, P['waterDD'])
    cv.set(29, 50, P['brickL']); cv.set(30, 51, P['brickD'])
    cv.set(50, 50, P['brickL']); cv.set(49, 51, P['brickD'])
    if state == 'covered':
        for k in range(4):
            cv.rect(27 + k * 7, 48, 27 + k * 7 + 5, 54, P['woodL'] if k % 2 else P['wood'])
        cv.rect(38, 47, 42, 48, P['goldD'])
    else:
        cv.hline(34, 44, 51, P['water'])
        cv.set(37, 51, P['waterHi']); cv.set(45, 52, P['waterHi'])
        # day thung + gau go
        gy = 54 + tip * 2 if state == 'dipping' else 40
        cv.vline(24, by, gy, P['woodD'])
        shade_box(cv, 20, gy, 28, gy + 7, P['wood'], light=P['woodLL'], dark=P['woodDD'])
        cv.hline(20, 28, gy + 2, P['woodD'])
        cv.set(21, gy, P['red']); cv.set(27, gy, P['red'])  # day do buoc quai gau
    # reu bam chan vong + vet bun
    for (x, y, c) in [(16, 71, P['moss']), (17, 72, P['mossD']), (58, 72, P['moss']),
                      (60, 71, P['mossD']), (20, 53, P['mossD']), (62, 54, P['moss']),
                      (30, 73, P['mudD']), (48, 73, P['mudD'])]:
        cv.set(x, y, c)
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A3 rain jar
def jar_frame(state):
    """state: empty | half | full | fish. Khung 24x28, neo (12,26)."""
    cv = C(24, 28)
    cx = 12
    # than lu: bau tron, mieng hep
    prof = {3: 4, 4: 5, 5: 5, 6: 6, 7: 7, 8: 8, 9: 8, 10: 8, 11: 8, 12: 8, 13: 8,
            14: 8, 15: 8, 16: 8, 17: 8, 18: 8, 19: 8, 20: 7, 21: 7, 22: 6, 23: 6, 24: 5, 25: 5, 26: 4}
    for y, hw in prof.items():
        cv.hline(cx - hw, cx + hw, y, P['glaze'])
        cv.set(cx - hw, y, P['glazeL'])
        cv.set(cx + hw, y, P['glazeD'])
        if y >= 22:
            cv.hline(cx - hw, cx + hw, y, P['glazeD'] if y >= 25 else P['glaze'])
    # mieng lu + nuoc theo muc (full dom len tren mieng)
    cv.hline(8, 16, 3, P['glazeDD'])
    if state == 'empty':
        cv.hline(9, 15, 4, P['dark2'])
    elif state == 'half':
        cv.hline(9, 15, 4, P['waterD']); cv.set(10, 4, P['waterHi'])
    elif state == 'full':
        cv.hline(9, 15, 3, P['water']); cv.hline(9, 15, 4, P['water'])
        cv.set(10, 3, P['waterHi2']); cv.set(14, 3, P['waterHi'])
    else:
        cv.hline(9, 15, 3, P['water']); cv.hline(9, 15, 4, P['water'])
        cv.set(10, 3, P['waterHi2'])
    # gao muc dua nam ngang mieng lu (can ngan, gáo o mep phai trong khung)
    cv.hline(7, 16, 2, P['bambooD'])
    cv.rect(17, 1, 19, 3, P['glazeD']); cv.set(17, 1, P['glazeL'])
    if state == 'fish':
        # duoi ca loc vuot len khoi mat nuoc, ro hinh
        cv.set(12, 1, P['fish']); cv.set(13, 2, P['fish']); cv.set(14, 2, P['fish'])
        cv.set(13, 3, P['fishD']); cv.set(15, 3, P['fish']); cv.set(14, 1, P['fishD'])
        cv.set(12, 2, P['waterHi2'])
    # dai rong men vang quanh vai lu
    for x in (5, 8, 11, 14, 17):
        cv.set(x, 11, P['gold']); cv.set(x + 1, 12, P['goldD'])
    cv.hline(4, 20, 10, P['glazeDD']); cv.hline(4, 20, 13, P['glazeDD'])
    # vet nut men + men chay
    cv.set(6, 16, P['glazeDD']); cv.set(18, 18, P['glazeDD']); cv.set(9, 20, P['goldD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A4 whetstone
def whet_frame(state):
    """state: dull | sharp. Khung 32x24, neo (16,21)."""
    cv = C(32, 24)
    # chen nuoc ben trai
    cv.rect(2, 15, 4, 19, P['metalL']); cv.set(3, 15, P['water']); cv.set(2, 15, P['metal'])
    # de go
    shade_box(cv, 5, 13, 27, 21, P['wood'], light=P['woodLL'], dark=P['woodDD'])
    cv.vline(9, 14, 20, P['woodD']); cv.vline(17, 14, 20, P['woodD']); cv.vline(24, 14, 20, P['woodD'])
    # da mai xam, mon long giua
    shade_box(cv, 8, 8, 24, 12, P['metal'], light=P['metalL'], dark=P['metalD'])
    cv.rect(12, 9, 20, 10, P['metalD'])
    cv.set(9, 8, P['metalL']); cv.set(10, 8, P['metalL'])
    if state == 'dull':
        # luoi dao xi xam nam TREN mat da (chong len da, khong noi)
        cv.rect(9, 8, 22, 9, P['metalD']); cv.set(9, 8, P['metal'])
        cv.rect(23, 8, 26, 9, P['woodD'])
    else:
        # luoi dao ben: sang, chi luoi sac la duong trang nga + chuoi quan do
        cv.rect(9, 8, 22, 9, P['metalL']); cv.hline(10, 22, 9, P['cream'])
        cv.set(11, 8, P['cream']); cv.set(18, 8, P['cream'])
        cv.rect(23, 8, 26, 9, P['redD']); cv.set(24, 8, P['red'])
    sel_out(cv, dark=P['dark'])
    return cv


if __name__ == '__main__':
    # A1 campfire: 8 khung 1 hang (ghi de sheet cu, da backup truoc)
    frames = [campfire_frame(p) for p in range(8)]
    sheet = build_sheet(frames, cols=8, frame_w=64, frame_h=64)
    from poi_lib import SHEETS
    sheet.save(os.path.join(SHEETS, 'fx_campfire_sheet.png'))
    print('campfire: 512x64 frames=8 colors=',
          len({p[:3] for p in sheet.getdata() if p[3] > 0}))
    preview_frames('campfire', frames, 64, 64)

    # A2 well: 3 hang x 1 cot
    wframes = [well_frame(s) for s in ('open', 'covered', 'dipping')]
    save_sheet('prop_well', wframes, 80, 80, (40, 75),
               {'open': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'covered': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False},
                'dipping': {'row': 2, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('well', wframes, 80, 80)

    # A3 rain jar: 4 hang
    jframes = [jar_frame(s) for s in ('empty', 'half', 'full', 'fish')]
    save_sheet('prop_rainjar', jframes, 24, 28, (12, 26),
               {'empty': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'half': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False},
                'full': {'row': 2, 'frames': 1, 'ms': 200, 'loop': False},
                'fish': {'row': 3, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('rainjar', jframes, 24, 28)

    # A4 whetstone: 2 hang
    wframes2 = [whet_frame(s) for s in ('dull', 'sharp')]
    save_sheet('prop_whetstone', wframes2, 32, 24, (16, 21),
               {'dull': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'sharp': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('whetstone', wframes2, 32, 24)
    print('done dot 1')
