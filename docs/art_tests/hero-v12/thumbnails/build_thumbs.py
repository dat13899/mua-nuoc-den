#!/usr/bin/env python3
"""Hero v12 — 10 thumbnail silhouette 24x24 (buoc 1, README muc 13.5).
Moi thumbnail: 1 mau den dac tren nen trong suot, huong S (nhin thang).
Luoi 24x24 tuong ung khung 64x64: chan y=22 (neo 61/64*24), dinh dau y~3,
cao ~20px (52/64*24), dau ~8px (22/64*24). Chay lai: python3 build_thumbs.py
"""
from PIL import Image, ImageDraw
import os

OUT = os.path.dirname(os.path.abspath(__file__))
W = H = 24
BLACK = (0, 0, 0, 255)


def new():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def rect(d, x0, y0, x1, y1):
    d.rectangle([x0, y0, x1, y1], fill=BLACK)


def ell(d, x0, y0, x1, y1):
    d.ellipse([x0, y0, x1, y1], fill=BLACK)


def base(d, head_w=8, head_x0=8, shoulder_w=10, body_x0=7, legs="together"):
    """Than co ban: dau, than, chan. Tra ve de bien the them chi tiet."""
    ell(d, head_x0, 3, head_x0 + head_w - 1, 10)          # dau
    rect(d, body_x0, 11, body_x0 + shoulder_w - 1, 17)    # than/vai
    if legs == "together":
        rect(d, 9, 18, 10, 22)
        rect(d, 13, 18, 14, 22)
    elif legs == "wide":
        rect(d, 7, 18, 9, 22)
        rect(d, 14, 18, 16, 22)
    elif legs == "stride":  # 1 chan truoc, 1 chan sau
        rect(d, 9, 18, 10, 22)
        rect(d, 14, 18, 15, 21)
    # tay 2 ben
    rect(d, body_x0 - 2, 12, body_x0 - 1, 17)
    rect(d, body_x0 + shoulder_w, 12, body_x0 + shoulder_w + 1, 17)


def t01(d):  # baseline kieu v11: khan nut phai, tui hong phai, chan khep
    base(d)
    ell(d, 15, 5, 18, 8)      # nut khan phai
    rect(d, 16, 8, 18, 11)    # duoi khan ngan phai
    rect(d, 16, 14, 19, 18)   # tui hong phai
    rect(d, 8, 12, 15, 13)    # day deo cheo (duong ngang than)


def t02(d):  # khan duoi dai bay sang trai, tui trai
    base(d)
    ell(d, 5, 5, 8, 8)        # nut khan trai
    rect(d, 2, 7, 6, 9)       # duoi khan dai bay trai
    rect(d, 4, 14, 7, 18)     # tui hong trai


def t03(d):  # toc dai xoa 2 ben, khong nut khan, tui phai
    base(d)
    rect(d, 6, 4, 7, 13)      # toc xoa trai
    rect(d, 16, 4, 17, 13)    # toc xoa phai
    rect(d, 16, 14, 19, 18)   # tui hong phai


def t04(d):  # vai rong + dao rua hong trai cheo, khan nut dinh dau
    base(d, shoulder_w=12, body_x0=6)
    ell(d, 11, 1, 13, 4)      # nut khan dinh dau
    rect(d, 3, 13, 5, 19)     # dao rua cheo hong trai (doc)
    rect(d, 4, 18, 6, 19)     # luoi dao nho ra


def t05(d):  # non la tren dau (vanh rong), tui sau lung
    base(d)
    ell(d, 3, 2, 20, 6)       # vanh non la
    ell(d, 9, 0, 14, 4)       # chop non
    rect(d, 16, 13, 19, 17)   # tui sau lung (nho ra phai)


def t06(d):  # khan quan to (dau rong), tui cheo truoc nguc, chan dang rong
    base(d, head_w=10, head_x0=7, legs="wide")
    rect(d, 6, 11, 9, 13)     # nut khan trai to
    rect(d, 10, 13, 14, 17)   # tui truoc nguc
    rect(d, 8, 11, 15, 12)    # day cheo


def t07(d):  # dang gay cao, vai hep, khan duoi ngan 2 ben, chi day cheo (khong tui)
    base(d, head_w=7, head_x0=8, shoulder_w=8, body_x0=8)
    rect(d, 6, 6, 7, 10)      # duoi khan trai ngan
    rect(d, 16, 6, 17, 10)    # duoi khan phai ngan
    rect(d, 8, 12, 15, 13)    # day cheo (khong tui)


def t08(d):  # tui to hong phai + khan duoi phai dai, tay chong hong (khuyu ra)
    base(d)
    ell(d, 15, 5, 18, 8)      # nut khan phai
    rect(d, 16, 8, 18, 14)    # duoi khan dai phai
    rect(d, 16, 13, 20, 19)   # tui to hong phai
    rect(d, 18, 12, 20, 14)   # khuyu tay phai nho ra (chong hong)


def t09(d):  # toc bui cao + khan nut trai, dao sau lung cheo
    base(d)
    ell(d, 10, 0, 13, 3)      # bui toc cao
    ell(d, 5, 5, 8, 8)        # nut khan trai
    rect(d, 4, 10, 6, 13)     # duoi khan trai
    rect(d, 5, 11, 7, 17)     # dao sau lung cheo (can nho ra trai)
    rect(d, 16, 14, 19, 18)   # tui hong phai


def t10(d):  # vai rong, ao loe (gau xoe), khan quan + duoi ngan, tui trai to
    base(d, shoulder_w=12, body_x0=6)
    rect(d, 5, 16, 18, 18)    # gau ao loe
    ell(d, 15, 5, 18, 8)      # nut khan phai
    rect(d, 16, 8, 17, 11)    # duoi khan ngan
    rect(d, 3, 14, 6, 18)     # tui trai to


VARIANTS = [
    ("01", "baseline v11: nut khan phai, tui phai, chan khep", t01),
    ("02", "khan duoi dai bay trai, tui trai", t02),
    ("03", "toc dai xoa 2 ben, tui phai", t03),
    ("04", "vai rong, dao rua hong trai, nut dinh dau", t04),
    ("05", "non la, tui sau lung", t05),
    ("06", "khan to, tui truoc nguc, chan dang rong", t06),
    ("07", "gay cao vai hep, duoi khan 2 ben, chi day cheo", t07),
    ("08", "tui to phai, duoi khan dai, tay chong hong", t08),
    ("09", "bui toc cao, nut trai, dao sau lung", t09),
    ("10", "vai rong ao loe, tui trai to", t10),
]

thumbs = []
for num, desc, fn in VARIANTS:
    im, d = new()
    fn(d)
    im.save(os.path.join(OUT, f"thumb-{num}.png"))
    # tu kiem: so diem den + bbox
    bbox = im.getbbox()
    n = sum(1 for p in im.getdata() if p[3] > 0)
    print(f"thumb-{num}: {n}px bbox={bbox} | {desc}")
    thumbs.append(im)

# sheet gop 5x2, moi o 24x24 + vien 2px, nen trang
cols, rows = 5, 2
sheet = Image.new("RGBA", (cols * 26 + 2, rows * 26 + 2), (255, 255, 255, 255))
for i, im in enumerate(thumbs):
    x, y = 2 + (i % cols) * 26, 2 + (i // cols) * 26
    sheet.paste(im, (x, y), im)
sheet.save(os.path.join(OUT, "sheet-24x24.png"))
# preview phong 8x de nhin bang mat
prev = sheet.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST)
prev.save(os.path.join(OUT, "sheet-24x24-preview8x.png"))
print("sheet:", sheet.size, "preview:", prev.size)
