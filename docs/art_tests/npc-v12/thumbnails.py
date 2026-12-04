#!/usr/bin/env python3
"""Thumbnail silhouette 24x24 (README 13.5 buoc 1): 4 dang x 9 phuong an.
To dac den tren nen trang; chon 2/dang (ghi trong BRIEF.md)."""
import os
from PIL import Image, ImageDraw

PREV = os.path.expanduser("~/workspace/pilot-previews/redraw-chars/npc-v12")
os.makedirs(PREV, exist_ok=True)

def sil(variant, body):
    """variant: dict mo ta; body: tre/thanh/trung-nien/gia. Tra Image 24x24."""
    im = Image.new("RGBA", (24, 24), (255, 255, 255, 255))
    d = ImageDraw.Draw(im)
    W = {"tre": 7, "thanh": 8, "trung-nien": 10, "gia": 8}[body]
    H = {"tre": 20, "thanh": 21, "trung-nien": 21, "gia": 19}[body]
    top = 24 - H
    cx = 12
    # dau
    d.ellipse([cx - 4, top, cx + 4, top + 8], fill=(20, 20, 20, 255))
    # than
    d.rectangle([cx - W // 2, top + 8, cx + W // 2, top + 15], fill=(20, 20, 20, 255))
    # chan
    d.rectangle([cx - W // 2 + 1, top + 15, cx - 1, 23], fill=(20, 20, 20, 255))
    d.rectangle([cx + 1, top + 15, cx + W // 2 - 1, 23], fill=(20, 20, 20, 255))
    v = variant
    if v.get("hat") == "nonla":
        d.polygon([(cx - 8, top + 2), (cx + 8, top + 2), (cx, top - 3)], fill=(20, 20, 20, 255))
    if v.get("hat") == "khan":
        d.rectangle([cx - 4, top - 1, cx + 4, top + 2], fill=(20, 20, 20, 255))
    if v.get("braid"):
        d.rectangle([cx + 4, top + 4, cx + 6, top + 14], fill=(20, 20, 20, 255))
    if v.get("belly"):
        d.ellipse([cx - W // 2 - 1, top + 10, cx + W // 2 + 1, top + 16], fill=(20, 20, 20, 255))
    if v.get("cane"):
        d.line([(cx + W // 2 + 2, top + 8), (cx + W // 2 + 2, 23)], fill=(20, 20, 20, 255), width=1)
        d.rectangle([cx + W // 2 + 1, top + 16, cx + W // 2 + 3, top + 18], fill=(20, 20, 20, 255))
    if v.get("rifle"):
        d.line([(cx - W // 2 - 1, top + 9), (cx + W // 2 + 1, top + 14)], fill=(20, 20, 20, 255), width=2)
    if v.get("pole"):
        d.line([(2, top + 8), (22, top + 8)], fill=(20, 20, 20, 255), width=1)
        d.rectangle([2, top + 9, 6, top + 13], fill=(20, 20, 20, 255))
        d.rectangle([18, top + 9, 22, top + 13], fill=(20, 20, 20, 255))
    if v.get("basket"):
        d.rectangle([cx - W // 2 - 4, top + 13, cx - W // 2, top + 17], fill=(20, 20, 20, 255))
    if v.get("arm_hip"):
        d.line([(cx + W // 2, top + 9), (cx + W // 2 + 3, top + 13)], fill=(20, 20, 20, 255), width=2)
    if v.get("shawl"):
        d.polygon([(cx - W // 2 - 1, top + 8), (cx + W // 2 + 1, top + 8),
                   (cx + W // 2, top + 13), (cx - W // 2, top + 13)], fill=(20, 20, 20, 255))
    if v.get("stoop"):
        d.ellipse([cx - 4, top + 1, cx + 4, top + 9], fill=(20, 20, 20, 255))
    return im

VARIANTS = [
    {}, {"hat": "nonla"}, {"braid": 1}, {"belly": 1},
    {"cane": 1}, {"rifle": 1}, {"pole": 1}, {"basket": 1},
    {"arm_hip": 1}, {"shawl": 1},
]
NAMES = ["01 tron", "02 nonla", "03 bim", "04 bung", "05 gay", "06 sung",
         "07 ganh", "08 gio", "09 chong-hong", "10 khan-choang"]
BODIES = ["tre", "thanh", "trung-nien", "gia"]
S = 6  # scale hien thi
sheet = Image.new("RGBA", (10 * 24 * S, 4 * 24 * S), (255, 255, 255, 255))
for r, body in enumerate(BODIES):
    for c, v in enumerate(VARIANTS):
        im = sil(v, body).resize((24 * S, 24 * S), Image.NEAREST)
        sheet.paste(im, (c * 24 * S, r * 24 * S))
sheet.save(os.path.join(PREV, "thumbnails-24.png"))
print("saved thumbnails-24.png; hang: tre/thanh/trung-nien/gia; cot:", NAMES)
