#!/usr/bin/env python3
"""POI dot 3: A9 sluice, A10 lantern, A11 med cabinet, A12 lift net.
Ref: ref-poi-sluice-a (khung go + cua van chan muong), den long: cot tre +
long do treo (trong code delta_render), tu thuoc: tu go + chu thap do,
vo be: 2 cot tre + luoi vong (trong code drawLiftNet).
Silhouette chon: cong = khung chu nhat dung + cua van giua; den long = cot
dung + tay ngang + long tron treo; tu thuoc = hop dung + chu thap do;
vo = 2 cot cheo + luoi vong giua.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from poi_lib import C, P, save_sheet, preview_frames, ellipse, shade_box, sel_out


# ---------------------------------------------------------------- A9 sluice
def sluice_frame(state):
    cv = C(56, 72)
    # 2 cot dung + khop
    for px in (8, 44):
        cv.rect(px, 6, px + 4, 66, P['wood'])
        cv.vline(px, 6, 66, P['woodLL'])
        for y in (18, 30, 42, 54):
            cv.hline(px, px + 4, y, P['woodD'])
    # dam ngang tren
    shade_box(cv, 6, 4, 50, 8, P['woodL'], light=P['woodHi'], dark=P['woodD'])
    # tay quay do o dau phai dam (diem nhan am)
    for (x, y) in [(50, 2), (51, 2), (49, 3), (52, 3), (48, 4), (53, 4), (48, 5),
                   (53, 5), (48, 6), (53, 6), (49, 7), (52, 7), (50, 8), (51, 8)]:
        cv.set(x, y, P['red'])
    cv.set(50, 5, P['goldD']); cv.set(51, 5, P['goldD'])
    cv.vline(50, 2, 8, P['redD']); cv.hline(48, 53, 5, P['redD'])
    # cua van go: 5 tam dung
    gy0, gy1 = (8, 28) if state == 'open' else (20, 60)
    for k in range(5):
        x0 = 14 + k * 6
        cv.rect(x0, gy0, x0 + 5, gy1, P['woodL'] if k % 2 else P['wood'])
        cv.set(x0, gy0, P['woodHi'])
    cv.hline(14, 42, gy0 + 8, P['metalD']); cv.hline(14, 42, gy0 + 9, P['metalD'])
    cv.hline(14, 42, gy1 - 8, P['metalD']); cv.hline(14, 42, gy1 - 7, P['metalD'])
    for x in (16, 28, 40):
        cv.set(x, gy0 + 8, P['goldD'])
    if state == 'open':
        # nuoc chay duoi cua mo: hep hon cua, mep tren gon song, ve doc chay
        for x in range(16, 41):
            top = 32 + (1 if x % 5 < 2 else 0)
            for y in range(top, 61):
                cv.set(x, y, P['water'])
        for x in (20, 26, 32, 38):
            for y in range(36, 58, 2):
                cv.set(x, y, P['waterHi'])
        cv.hline(16, 40, 32, P['waterHi']); cv.hline(16, 40, 33, P['waterHi2'])
        for x in range(17, 40, 5):
            cv.set(x, 59, P['waterHi2']); cv.set(x + 1, 60, P['waterHi'])
    else:
        # nuoc dong nho truoc cua dong
        cv.rect(14, 62, 42, 66, P['waterD'])
        cv.set(20, 63, P['waterHi']); cv.set(34, 64, P['waterHi'])
    # go bun 2 ben chan
    ellipse(cv, 10, 66, 6, 2, P['mud']); ellipse(cv, 46, 66, 6, 2, P['mud'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A10 lantern
def lantern_frame(state):
    cv = C(48, 96)
    lit = state == 'lit'
    # go dat chan cot
    ellipse(cv, 14, 92, 8, 2, P['mudD'])
    # cot tre + khop
    cv.rect(12, 8, 16, 92, P['woodD'])
    cv.vline(12, 8, 92, P['woodHi'])
    for y in (26, 44, 62, 80):
        cv.hline(12, 16, y, P['woodDD'])
    # tay ngang + day treo
    cv.rect(14, 10, 36, 13, P['wood'])
    cv.hline(14, 36, 10, P['woodLL'])
    cv.vline(34, 13, 18, P['dark2']); cv.vline(35, 13, 18, P['dark2'])
    # long: cac hang tron dan
    silk = P['redL'] if lit else P['brickD']
    silkD = P['brick'] if lit else P['brickDD']
    cap = P['gold'] if lit else P['goldD']
    rows = [10, 14, 16, 18, 18, 18, 18, 16, 14, 10]
    top = 18
    cv.rect(31, top, 41, top + 1, cap)
    for i, w in enumerate(rows):
        yy = top + 2 + i * 2
        cv.hline(36 - w // 2, 36 + w // 2, yy, silk)
        cv.hline(36 - w // 2, 36 + w // 2, yy + 1, silk)
        cv.set(36 - w // 2, yy, silkD); cv.set(36 + w // 2, yy, silkD)
        cv.set(36 - w // 2, yy + 1, silkD); cv.set(36 + w // 2, yy + 1, silkD)
        if w >= 14:
            cv.set(33, yy, silkD); cv.set(39, yy, silkD)
    if lit:
        # nen tho xuyen qua lua: vang sang giua long
        cv.vline(35, 24, 36, P['fireL']); cv.vline(36, 24, 36, P['fireL'])
        cv.vline(37, 24, 36, P['fireL'])
        cv.set(36, 26, P['cream']); cv.set(36, 30, P['cream'])
        cv.set(31, 28, P['fireM']); cv.set(41, 28, P['fireM'])
    cv.rect(31, 40, 41, 41, cap)
    # tua rua do duoi long
    cv.vline(36, 42, 46, P['red'])
    cv.rect(35, 46, 37, 49, P['redL'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A11 med cabinet
def medcab_frame():
    cv = C(32, 40)
    # 3 lo thuoc tren noc
    for (x, c) in ((8, P['leaf']), (14, P['gold']), (20, P['cream'])):
        cv.rect(x, 2, x + 3, 7, c)
        cv.rect(x, 2, x + 3, 3, P['dark2'])
        cv.set(x, 4, P['cream'] if c != P['cream'] else P['paperD'])
    # than tu go
    shade_box(cv, 6, 8, 26, 34, P['wood'], light=P['woodLL'], dark=P['woodDD'])
    cv.vline(16, 8, 34, P['woodD'])
    cv.hline(6, 26, 8, P['woodHi'])
    # chu thap do tren cua (diem nhan am)
    cv.rect(14, 14, 17, 20, P['red'])
    cv.rect(11, 16, 20, 18, P['red'])
    # num dong + ban le
    cv.set(19, 26, P['gold']); cv.set(19, 25, P['goldD'])
    cv.set(7, 10, P['goldD']); cv.set(25, 10, P['goldD'])
    # chan tu
    cv.rect(7, 35, 9, 38, P['woodD']); cv.rect(22, 35, 24, 38, P['woodD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A12 lift net
def liftnet_frame(state):
    cv = C(120, 80)
    down = state == 'down'
    # 2 cot tre cheo: gap nhau o dinh tren, xoe xuong 2 chan (ve TRUOC luoi)
    for s in range(66):
        lx = round(60 - 38 * s / 65); ly = round(8 + 64 * s / 65)
        cv.set(lx, ly, P['wood']); cv.set(lx, ly + 1, P['woodD'])
        rx = round(60 + 38 * s / 65)
        cv.set(rx, ly, P['wood']); cv.set(rx, ly + 1, P['woodD'])
    # luoi: mep tren ngang y=26, vong xuong giua (sau khi ha) / nong hon (khi nhac)
    top_y = 26
    sag = 32 if down else 18
    bot_at = {}
    for x in range(30, 91):
        t = (x - 30) / 60
        bot_at[x] = top_y + round(sag * (1 - (2 * t - 1) ** 2))
    for y in range(top_y, top_y + sag + 1, 6):
        xs = [x for x in range(30, 91) if bot_at[x] >= y]
        if xs:
            cv.hline(min(xs), max(xs), y, P['bambooD'])
    for x in range(30, 91, 6):
        cv.vline(x, top_y, bot_at[x], P['bambooD'])
    for x in range(30, 91):
        cv.set(x, bot_at[x], P['bambooDDD'])
        if x % 12 == 0:
            cv.set(x, bot_at[x], P['red']); cv.set(x, bot_at[x] - 1, P['redL'])
    # xa ngang giu mep tren luoi
    cv.hline(30, 90, top_y, P['wood'])
    cv.hline(30, 90, top_y - 1, P['woodLL'])
    if not down:
        # ca trong luoi khi nhac len
        for (x, y) in [(50, 40), (66, 42)]:
            ellipse(cv, x, y, 4, 2, P['fish'])
            cv.set(x - 3, y, P['fishD']); cv.set(x + 4, y, P['fishD'])
            cv.set(x, y - 1, P['waterHi'])
    sel_out(cv, dark=P['dark'])
    return cv


if __name__ == '__main__':
    sframes = [sluice_frame(s) for s in ('closed', 'open')]
    save_sheet('prop_sluice', sframes, 56, 72, (28, 68),
               {'closed': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'open': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('sluice', sframes, 56, 72)

    lframes = [lantern_frame(s) for s in ('unlit', 'lit')]
    save_sheet('prop_lantern', lframes, 48, 96, (14, 94),
               {'unlit': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'lit': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('lantern', lframes, 48, 96)

    mframes = [medcab_frame()]
    save_sheet('prop_medcabinet', mframes, 32, 40, (16, 38),
               {'idle': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('medcabinet', mframes, 32, 40)

    nframes = [liftnet_frame(s) for s in ('down', 'up')]
    save_sheet('prop_liftnet', nframes, 120, 80, (60, 73),
               {'down': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'up': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('liftnet', nframes, 120, 80)
    print('done dot 3')
