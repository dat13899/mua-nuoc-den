#!/usr/bin/env python3
"""Kiem o crowd khong co chan o neo (toc roi, kid): moi o khong rong,
khong #000, khong alpha ban trong, khong cham mep, so mau hop ly.
Chay: python3 check_crowd_cells.py"""
import sys
from PIL import Image

path = sys.argv[1] if len(sys.argv) > 1 else \
    "/home/hatch/workspace/mua-nuoc-den-redraw/public/assets/pixel/npc_crowd_v12.png"
img = Image.open(path)
W, H = img.size
assert W % 64 == 0 and H % 64 == 0, (W, H)
fails = 0
# (col,row,ten,chan_y_mong_doi|None)
cells = [(4, 1, "toc-bui"), (0, 2, "toc-bac"), (1, 2, "toc-mai-dai"),
         (2, 2, "toc-ngan-nam"), (3, 2, "kid-walk"), (4, 2, "kid-lost")]
for (c, r, name) in cells:
    cell = img.crop((c * 64, r * 64, (c + 1) * 64, (r + 1) * 64))
    px = list(cell.getdata())
    op = [p for p in px if p[3] > 0]
    semi = [p for p in px if 0 < p[3] < 255]
    black = [p for p in op if p[:3] == (0, 0, 0)]
    colors = {p[:3] for p in op}
    ys = [i // 64 for i, p in enumerate(px) if p[3] > 0]
    xs = [i % 64 for i, p in enumerate(px) if p[3] > 0]
    edge = any(x in (0, 63) or y in (0, 63) for x, y in zip(xs, ys))
    print(f"{name}: px={len(op)} mau={len(colors)} y {min(ys)}..{max(ys)}"
          f" edge={'FAIL' if edge else 'ok'} semi={len(semi)} black={len(black)}")
    if not op or semi or black or edge:
        fails += 1
print("RESULT:", "FAIL" if fails else "PASS", f"({fails} o loi)")
sys.exit(1 if fails else 0)
