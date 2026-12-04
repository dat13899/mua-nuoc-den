#!/usr/bin/env python3
"""POI dot 2: A5 stall, A6 fishtrap, A7 cache, A8 grave.
Ref: ref-poi-stall-a (quay go + hang rau + mai soc), ref-poi-trap-a/b
(lo tre non + mat dan + dai buoc), cache: ruong go dai dong trong code
+ khoa dong; grave: mo dat + bia go + vai do (phong tuc tho cung VN).
Silhouette chon: sap = mai soc rong + quay chu nhat; lo = non nhon dung;
ruong = hop chu nhat thap + nap; mo = go dat thap + bia dung.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from poi_lib import C, P, save_sheet, preview_frames, ellipse, shade_box, sel_out


# ---------------------------------------------------------------- A5 stall
def stall_frame(state):
    cv = C(64, 40)
    # mai soc do-trang, 4 soc
    cols = [P['brickLL'], P['cream'], P['brickLL'], P['cream']]
    for i in range(4):
        x0 = 2 + i * 15
        cv.rect(x0, 6, x0 + 14, 15, cols[i])
        cv.set(x0, 6, P['cream'] if i % 2 == 0 else P['brickL'])
    cv.hline(2, 61, 16, P['blue'])  # vien xanh duoi mai
    # cot chong 2 ben
    cv.rect(4, 17, 6, 26, P['wood']); cv.rect(57, 17, 59, 26, P['wood'])
    # quay: mat tren + mat truoc van go
    cv.rect(4, 26, 60, 27, P['bambooDD'])
    shade_box(cv, 4, 28, 60, 34, P['wood'], light=P['woodLL'], dark=P['woodDD'])
    for x in (14, 24, 34, 44, 54):
        cv.vline(x, 28, 34, P['woodD'])
    # chan quay
    cv.rect(6, 35, 9, 38, P['woodD']); cv.rect(54, 35, 57, 38, P['woodD'])
    if state == 'stocked':
        # rau xanh (2 bui la), cam (2 cum), chuoi vang (2 nan)
        for (x, y) in [(12, 22), (16, 21), (14, 23)]:
            ellipse(cv, x, y, 3, 2, P['leaf']); cv.set(x, y, P['leafD'])
        for (x, y) in [(22, 22), (25, 21)]:
            ellipse(cv, x, y, 2, 2, P['leaf']); cv.set(x, y, P['leafD'])
        ellipse(cv, 32, 22, 3, 3, P['orange']); cv.set(31, 21, P['goldL'])
        ellipse(cv, 38, 22, 3, 3, P['orange']); cv.set(37, 21, P['goldL'])
        cv.set(35, 23, P['orange'])
        cv.hline(46, 54, 23, P['gold']); cv.hline(47, 54, 24, P['goldD'])
        cv.hline(47, 53, 25, P['gold'])
        cv.set(46, 22, P['goldL'])
    else:
        # het hang: chi con 1 gio tre trong
        ellipse(cv, 12, 24, 4, 2, P['bambooD'])
        cv.rect(9, 22, 15, 23, P['bamboo'])
        cv.set(12, 21, P['bambooD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A6 fishtrap
def fishtrap_frame(state):
    cv = C(40, 40)
    dy = -4 if state == 'up' else 0
    # than lo: non tre dan mat cao
    for y in range(6 + dy, 35 + dy):
        t = (y - 6 - dy) / 28
        hw = max(1, round(1 + t * 14))
        cv.hline(20 - hw, 20 + hw, y, P['bamboo'])
    # mat dan cheo 2 huong
    for k in range(-8, 9):
        for s in range(28):
            y = 7 + dy + s
            x = 20 + k * 4 + s // 2
            if 20 - (1 + (y - 6 - dy) / 2) <= x <= 20 + (1 + (y - 6 - dy) / 2):
                cv.set(x, y, P['bambooD'])
            x2 = 20 + k * 4 - s // 2
            if 20 - (1 + (y - 6 - dy) / 2) <= x2 <= 20 + (1 + (y - 6 - dy) / 2):
                cv.set(x2, y, P['bambooD'])
    # vien ben trai/phai dam hon
    for y in range(6 + dy, 35 + dy):
        t = (y - 6 - dy) / 28
        hw = max(1, round(1 + t * 14))
        cv.set(20 - hw, y, P['woodD']); cv.set(20 + hw, y, P['woodD'])
    # 2 dai buoc ngang
    for y in (14 + dy, 26 + dy):
        t = (y - 6 - dy) / 28
        hw = max(1, round(1 + t * 14))
        cv.hline(20 - hw, 20 + hw, y, P['bambooDDD'])
    # mieng lo tren dinh + day do buoc (diem nhan am)
    cv.set(19, 6 + dy, P['dark2']); cv.set(20, 6 + dy, P['dark2'])
    cv.rect(18, 5 + dy, 22, 6 + dy, P['red'])
    if state == 'fish':
        # ca nam ngang, nua than tho ra duoi mep phai cua lo (doc ngay la co ca)
        cv.rect(28, 34, 36, 36, P['fish'])
        cv.set(29, 34, P['waterHi']); cv.set(30, 34, P['waterHi'])
        cv.set(29, 35, P['fishD'])  # mat ca
        cv.set(37, 33, P['fish']); cv.set(38, 34, P['fish']); cv.set(38, 35, P['fish'])
        cv.set(37, 36, P['fish']); cv.set(36, 33, P['fishD'])
    if state == 'up':
        # gay chong khi nhac len: dung cheo NGOAI lo (ben phai), thang
        for s in range(15):
            x = 38 - s // 5
            cv.set(x, 37 - s, P['woodD']); cv.set(x - 1, 37 - s, P['wood'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A7 cache
def cache_frame(state):
    cv = C(36, 20)
    # bun duoi day ruong
    ellipse(cv, 18, 16, 12, 2, P['mudD'])
    # than ruong go
    shade_box(cv, 6, 6, 30, 16, P['woodL'], light=P['woodHi'], dark=P['woodD'])
    cv.hline(6, 30, 9, P['woodD'])
    # dai dong dung 2 ben
    cv.vline(10, 4, 16, P['goldD']); cv.vline(11, 4, 16, P['goldD'])
    cv.vline(24, 4, 16, P['goldD']); cv.vline(25, 4, 16, P['goldD'])
    cv.set(10, 5, P['gold']); cv.set(24, 5, P['gold'])
    if state == 'closed':
        cv.rect(6, 4, 30, 6, P['wood'])
        cv.hline(6, 30, 4, P['woodHi'])
        # khoa dong giua
        cv.rect(16, 8, 19, 11, P['gold']); cv.set(17, 9, P['dark2']); cv.set(18, 9, P['dark2'])
    else:
        # nap mo dung sau lung ruong (mo ban le len tren) + trong toi
        cv.rect(8, 6, 28, 9, P['dark2'])
        cv.rect(8, 1, 16, 6, P['woodL']); cv.hline(8, 16, 1, P['woodHi'])
        cv.vline(11, 1, 6, P['goldD']); cv.vline(12, 1, 6, P['goldD'])
        if state == 'open':
            # con do trong ruong: 3 dong xu vang + khoa mo treo
            cv.set(14, 7, P['gold']); cv.set(18, 8, P['gold']); cv.set(22, 7, P['goldL'])
            cv.rect(16, 10, 19, 12, P['gold'])
        else:
            # trong: day ruong nau sang hon thay vi den kit (het do)
            cv.rect(8, 6, 28, 9, P['mudD'])
            cv.set(12, 7, P['woodD']); cv.set(24, 8, P['woodD'])
    sel_out(cv, dark=P['dark'])
    return cv


# ---------------------------------------------------------------- A8 grave
def grave_frame(state):
    cv = C(28, 36)
    # go dat moi
    ellipse(cv, 14, 29, 10, 4, P['woodL'])
    ellipse(cv, 14, 28, 8, 3, P['wood'])
    for (x, y) in [(8, 30), (12, 31), (18, 30), (20, 28), (10, 27)]:
        cv.set(x, y, P['mudD'])
    # bia go + thanh ngang
    cv.rect(13, 4, 15, 26, P['wood'])
    cv.vline(13, 4, 26, P['woodLL'])
    cv.rect(9, 8, 19, 10, P['wood'])
    cv.hline(9, 19, 8, P['woodLL'])
    # to giay ten trang + 2 dong chu ngang (khong phai 2 cham mat)
    cv.rect(11, 12, 17, 15, P['cream'])
    cv.hline(12, 15, 13, P['ink']); cv.hline(12, 14, 14, P['ink'])
    # dai vai do buoc bia (diem nhan am)
    cv.rect(11, 17, 17, 18, P['red']); cv.set(18, 17, P['redL'])
    # chen cung + hoa heo
    ellipse(cv, 21, 28, 3, 1, P['creamD'])
    cv.set(6, 28, P['leafD']); cv.set(6, 26, P['leafD']); cv.set(6, 25, P['leafD'])
    cv.set(6, 24, P['gold'])
    if state == 'lit':
        # 3 que nhang do cam truoc mo + than do + khoi
        for x in (9, 12, 15):
            cv.vline(x, 21, 27, P['red'])
            cv.set(x, 21, P['fire'])
        cv.set(10, 19, P['smoke']); cv.set(11, 17, P['smoke']); cv.set(10, 15, P['smoke'])
        cv.set(13, 18, P['smoke']); cv.set(14, 16, P['smoke'])
    sel_out(cv, dark=P['dark'])
    return cv


if __name__ == '__main__':
    sframes = [stall_frame(s) for s in ('stocked', 'empty')]
    save_sheet('prop_stall', sframes, 64, 40, (32, 38),
               {'stocked': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'empty': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('stall', sframes, 64, 40)

    fframes = [fishtrap_frame(s) for s in ('down', 'fish', 'up')]
    save_sheet('prop_fishtrap', fframes, 40, 40, (20, 36),
               {'down': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'fish': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False},
                'up': {'row': 2, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('fishtrap', fframes, 40, 40)

    cframes = [cache_frame(s) for s in ('closed', 'open', 'empty')]
    save_sheet('prop_cache', cframes, 36, 20, (18, 18),
               {'closed': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'open': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False},
                'empty': {'row': 2, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('cache', cframes, 36, 20)

    gframes = [grave_frame(s) for s in ('plain', 'lit')]
    save_sheet('prop_grave', gframes, 28, 36, (14, 33),
               {'plain': {'row': 0, 'frames': 1, 'ms': 200, 'loop': False},
                'lit': {'row': 1, 'frames': 1, 'ms': 200, 'loop': False}})
    preview_frames('grave', gframes, 28, 36)
    print('done dot 2')
