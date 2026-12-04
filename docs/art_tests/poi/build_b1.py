#!/usr/bin/env python3
"""POI dot 4 (nhom B — POI song): B1 note post, B2 stele, B3 bottle,
B4 sunken boat, B5 skiff, B6 wreck boat, B7 shrine.
Ref: ref-poi-shrine-a/b (mieu do/vang + kham mo + lu huong), ref-poi-boat-a
(xuong ba la thon + van go + mai cheo), ref-poi-well-a (gach do + reu).
Silhouette chon: coc giay = cot dung + to giay trang; bia = phien da dung
tron dinh; chai = nam ngang nho; ghe chim = dai thap + mui do; xuong =
thon nho + mui nhon 2 dau; xac ghe = than vo + xuong suon nho len;
mieu = de da + than do + mai cong.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from poi_lib import C, P, hx, save_sheet, preview_frames, ellipse, shade_box, sel_out

TEAL = hx('#4f9a8c'); TEALL = hx('#8fd0c0'); TEALD = hx('#3e7a6e')
CORK = hx('#a87a4a')


# ---------------------------------------------------------------- B1 note post
def notepost_frame(state):
    cv = C(32, 44)
    if state == 'scarecrow':
        # mu rom tren dinh coc + tay ngang (non: nhon tren, rong dan xuong)
        for i, y in enumerate(range(1, 7)):
            w = 1 + i
            cv.hline(16 - w, 16 + w, y, P['creamD'] if i % 2 else P['paperL'])
        cv.rect(6, 12, 26, 13, P['wood'])
        cv.set(16, 1, P['woodD'])
    # cot go
    cv.rect(14, 6, 18, 42, P['wood'])
    cv.vline(14, 6, 42, P['woodLL'])
    cv.set(14, 6, P['woodD']); cv.set(18, 6, P['woodD'])
    # day do buoc dinh coc (diem nhan am)
    cv.rect(14, 7, 18, 8, P['red'])
    # to giay: trang (chua doc) / o (da doc) + goc gap khi da doc
    paper = P['creamD'] if state == 'unread' else P['creamDD']
    shade_box(cv, 9, 10, 23, 18, paper, light=P['cream'], dark=P['paperD'])
    cv.set(11, 11, P['dark2'])  # dinh ghim
    for k in range(3):
        cv.hline(12, 21 - (k % 2) * 2, 13 + k * 2, P['paperD'])
    cv.set(21, 10, P['paperL'])  # mep giay cuon
    cv.vline(22, 11, 17, P['paperL'])
    if state == 'read':
        cv.set(22, 18, P['paperD']); cv.set(21, 18, P['paperD']); cv.set(22, 17, P['paperD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B2 stele
def stele_frame():
    cv = C(28, 36)
    # de da
    shade_box(cv, 4, 28, 24, 34, P['stoneD'], light=P['stone'], dark=P['stoneDDD'])
    # phien bia: tron dinh
    cv.rect(8, 8, 20, 28, P['stone'])
    cv.hline(9, 19, 7, P['stoneL']); cv.hline(10, 18, 6, P['stoneL'])
    cv.vline(8, 8, 28, P['stoneL'])
    cv.vline(20, 8, 28, P['stoneD'])
    # vet nut cheo
    cv.set(14, 8, P['stoneD']); cv.set(15, 10, P['stoneD']); cv.set(16, 12, P['stoneD'])
    cv.set(17, 14, P['stoneD'])
    # 2 cot chu khac
    for x in (11, 16):
        for k in range(4):
            cv.rect(x, 12 + k * 4, x, 13 + k * 4, P['stoneD'])
    # reu bam
    cv.set(9, 26, P['moss']); cv.set(10, 27, P['mossD']); cv.set(18, 20, P['moss'])
    cv.set(19, 24, P['mossD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B3 bottle
def bottle_frame():
    cv = C(16, 8)
    # than chai nam ngang: xanh luc bao
    cv.rect(2, 2, 10, 6, TEAL)
    cv.set(2, 2, TEALL); cv.set(3, 2, TEALL)
    cv.set(2, 6, TEALD); cv.vline(10, 2, 6, TEALD)
    # co chai + nut lie
    cv.rect(11, 3, 13, 5, TEALD)
    cv.rect(13, 3, 14, 5, CORK)
    # to thu trong chai (nhin xuyen thanh)
    cv.rect(4, 3, 7, 4, P['cream'])
    cv.set(5, 3, P['paperD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B4 sunken boat
def sunkenboat_frame():
    cv = C(92, 24)
    # bong bun duoi than
    ellipse(cv, 46, 19, 40, 3, P['woodDD'])
    # than ghe: van go ngang (sang hon de noi tren nuoc)
    cv.rect(4, 8, 88, 18, P['woodL'])
    cv.hline(4, 88, 8, P['woodHi'])
    cv.hline(4, 88, 18, P['woodD'])
    for x in range(12, 88, 10):
        cv.vline(x, 9, 17, P['woodD'])
    # xuong ngang trong ghe
    for x in range(8, 88, 18):
        cv.hline(x, x + 6, 14, P['woodD'])
    # mui ghe son do + mat ghe hinh hanh nhan
    cv.rect(82, 6, 88, 14, P['brickL'])
    cv.set(82, 6, P['red'])
    cv.hline(84, 86, 9, P['cream']); cv.hline(83, 87, 10, P['cream']); cv.hline(84, 86, 11, P['cream'])
    cv.set(85, 10, P['dark2'])
    # rong reu bam mep nuoc + dinh van
    for (x, y) in [(12, 18), (27, 19), (46, 18), (60, 19), (74, 18)]:
        cv.set(x, y, P['leafD'])
    cv.set(20, 12, P['goldD']); cv.set(55, 12, P['goldD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B5 skiff
def skiff_frame():
    cv = C(56, 16)
    # than xuong: thon, mui nhon 2 dau
    for y in range(4, 13):
        t = abs(y - 8) / 4
        x0 = 4 + round(t * 2) if y < 8 else 4 + round((y - 8) * 0.5)
        x1 = 52 - (round(t * 2) if y < 8 else round((y - 8) * 0.5))
        cv.hline(x0, x1, y, P['wood'])
    cv.hline(6, 50, 4, P['woodHi'])
    cv.hline(6, 50, 12, P['woodD'])
    # long xuong toi
    cv.hline(10, 46, 8, P['woodDD'])
    # thanh ngang + mai cheo dat trong xuong
    cv.vline(18, 5, 7, P['woodD']); cv.vline(38, 5, 7, P['woodD'])
    for s in range(14):
        cv.set(12 + s, 10 - s // 3, P['bambooD'])
    cv.rect(26, 5, 29, 7, P['bambooD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B6 wreck boat
def wreckboat_frame(state):
    cv = C(92, 28)
    # bong bun
    ellipse(cv, 46, 24, 40, 2, P['woodDD'])
    # than ghe dam: vo go, mep tren gay khuc
    cv.rect(6, 12, 86, 24, P['woodD'])
    cv.hline(6, 86, 12, P['wood'])
    for x in range(10, 86, 9):
        cv.vline(x, 13, 23, P['woodDD'])
    # suon ghe nho len (gay)
    for (x, h) in [(14, 5), (26, 7), (38, 4), (52, 6), (64, 4), (76, 6)]:
        cv.vline(x, 12 - h, 12, P['woodLL'])
        cv.set(x, 12 - h, P['woodHi'])
    # mep tren vo khong deu
    for (x, y) in [(20, 11), (34, 10), (48, 11), (60, 10), (72, 11)]:
        cv.set(x, y, P['wood'])
    # hau + rong
    for (x, y) in [(16, 20), (30, 22), (58, 21), (70, 20)]:
        cv.set(x, y, P['creamD'])
    for (x, y) in [(22, 14), (44, 16), (66, 14)]:
        cv.set(x, y, P['leafD'])
    if state == 'chest':
        # ruong con trong xac ghe
        shade_box(cv, 40, 14, 52, 20, P['bambooDD'], light=P['bambooD'], dark=P['woodDD'])
        cv.vline(44, 14, 20, P['goldD']); cv.vline(48, 14, 20, P['goldD'])
        cv.set(46, 16, P['gold'])
    else:
        # da vot: long ghe trong toi
        cv.rect(40, 14, 52, 20, P['dark2'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- B7 shrine
def shrine_frame(state):
    cv = C(64, 56)
    lit = state == 'lit'
    # de da
    shade_box(cv, 10, 44, 54, 52, P['stoneDD'], light=P['stone'], dark=P['stoneDDD'])
    for x in (20, 32, 44):
        cv.vline(x, 45, 51, P['stoneDDD'])
    cv.set(12, 51, P['moss']); cv.set(50, 51, P['mossD'])
    # than mieu son do
    shade_box(cv, 16, 18, 48, 44, P['brickL'], light=P['brickLL'], dark=P['brickD'])
    cv.hline(16, 48, 18, P['gold'])  # vien vang tren than
    cv.set(18, 20, P['goldD']); cv.set(46, 20, P['goldD'])
    # kham tho toi + ban tho vang
    cv.rect(26, 24, 38, 40, P['brickDD'])
    cv.hline(26, 38, 38, P['gold'])
    if lit:
        # nen vang trong kham
        cv.rect(30, 32, 34, 38, P['cream'])
        cv.set(32, 30, P['fireL']); cv.set(32, 29, P['fire'])
        cv.set(31, 31, P['fireM']); cv.set(33, 31, P['fireM'])
        cv.set(28, 26, P['fireL']); cv.set(36, 26, P['fireL'])
    else:
        # nen tat: cay nen cam
        cv.rect(30, 32, 34, 38, P['glazeD'])
        cv.set(32, 31, P['dark2'])
    # mai ngoi cong + vien vang 2 dau + qua cau dinh
    shade_box(cv, 12, 10, 52, 18, P['brickD'], light=P['brick'], dark=P['brickDD'])
    for x in range(16, 52, 4):
        cv.vline(x, 11, 17, P['brickDD'])
    cv.set(12, 10, P['gold']); cv.set(13, 9, P['gold'])
    cv.set(52, 10, P['gold']); cv.set(51, 9, P['gold'])
    cv.rect(30, 5, 34, 9, P['gold']); cv.set(32, 4, P['goldL'])
    sel_out(cv, dark=P['dark'])
    return cv


if __name__ == '__main__':
    nframes = [notepost_frame(s) for s in ('unread', 'read', 'scarecrow')]
    save_sheet('prop_notepost', nframes, 32, 44, (16, 42),
               {'unread': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'read': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False},
                'scarecrow': {'row': 2, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('notepost', nframes, 32, 44)

    stframes = [stele_frame()]
    save_sheet('prop_stele', stframes, 28, 36, (14, 34),
               {'idle': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('stele', stframes, 28, 36)

    bframes = [bottle_frame()]
    save_sheet('prop_bottle', bframes, 16, 8, (8, 6),
               {'idle': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('bottle', bframes, 16, 8)

    sbframes = [sunkenboat_frame()]
    save_sheet('prop_sunkenboat', sbframes, 92, 24, (46, 20),
               {'idle': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('sunkenboat', sbframes, 92, 24)

    skframes = [skiff_frame()]
    save_sheet('prop_skiff', skframes, 56, 16, (28, 12),
               {'idle': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('skiff', skframes, 56, 16)

    wframes = [wreckboat_frame(s) for s in ('chest', 'looted')]
    save_sheet('prop_wreckboat', wframes, 92, 28, (46, 26),
               {'chest': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'looted': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('wreckboat', wframes, 92, 28)

    shframes = [shrine_frame(s) for s in ('unlit', 'lit')]
    save_sheet('prop_shrine', shframes, 64, 56, (32, 54),
               {'unlit': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'lit': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('shrine', shframes, 64, 56)
    print('done dot 4')
