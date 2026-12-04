#!/usr/bin/env python3
"""Build hero_forge sheet PNG (512x1920, 30 rows x 8 cols) + JSON metadata
from rendered PixelSpec frames (hero-forge-v2). Layout mirrors hero_v12.json.
Die f4 reuses f3 PNG (render dedup: f3/f4 identical, settle=True).
Output: docs/art_tests/hero-forge/hero_forge.png + hero_forge.json
"""
import json, os
from PIL import Image

BASE = "/home/hatch/workspace/mua-nuoc-den-redraw/docs/art_tests/hero-forge"
FRAMES_DIR = os.path.join(BASE, "out/hero-forge-v2/base/frames")

ANIMS = ["idle", "walk", "shoot", "hurt", "die", "melee", "dash", "wade", "throw", "interact"]
FRAMES = {"idle": 4, "walk": 8, "shoot": 2, "hurt": 1, "die": 5,
          "melee": 4, "dash": 3, "wade": 6, "throw": 3, "interact": 2}
MS = {"idle": 180, "walk": 90, "shoot": 60, "hurt": 120, "die": 120,
      "melee": 70, "dash": 60, "wade": 120, "throw": 80, "interact": 200}
ROW_BASE = {"idle": 0, "walk": 1, "shoot": 2, "hurt": 3, "die": 4,
            "melee": 15, "dash": 16, "wade": 17, "throw": 18, "interact": 19}
DIR_OFF = {"S": 0, "E": 5, "N": 10}
LOOP = {"idle", "walk", "wade", "interact"}

def frame_png(anim, dirn, f):
    p = os.path.join(FRAMES_DIR, f"{anim}_{dirn}_{f}.png")
    if not os.path.exists(p):
        # dedup: die f4 == f3 (settle), reuse f3
        if anim == "die" and f == 4:
            p = os.path.join(FRAMES_DIR, f"{anim}_{dirn}_3.png")
    if not os.path.exists(p):
        raise FileNotFoundError(p)
    return Image.open(p).convert("RGBA")

def main():
    sheet = Image.new("RGBA", (8 * 64, 30 * 64), (0, 0, 0, 0))
    anims = {}
    count = 0
    for dirn in ("S", "E", "N"):
        for a in ANIMS:
            row = ROW_BASE[a] + DIR_OFF[dirn]
            entry = {"row": row, "frames": FRAMES[a], "ms": MS[a],
                     "loop": a in LOOP}
            if a == "die":
                entry["holdLast"] = True
            if a == "melee":
                entry["hitFrame"] = 2
            anims[f"{a}_{dirn}"] = entry
            for f in range(FRAMES[a]):
                im = frame_png(a, dirn, f)
                sheet.paste(im, (f * 64, row * 64))
                count += 1
    out_png = os.path.join(BASE, "hero_forge.png")
    sheet.save(out_png)
    print("wrote", out_png, sheet.size, "frames:", count)

    meta = {
        "image": "hero_forge.png",
        "frameW": 64,
        "frameH": 64,
        "anchor": {"x": 32, "y": 61},
        "directions": ["S", "E", "N"],
        "flipForWest": True,
        "anims": anims,
        "points": {
            "hand": {"S": {"x": 32, "y": 48}, "E": {"x": 45, "y": 41}, "N": {"x": 38, "y": 40}},
            "head": {"S": {"x": 32, "y": 22}, "E": {"x": 32, "y": 22}, "N": {"x": 32, "y": 22}},
            "eyes": {"S": [{"x": 27, "y": 24}, {"x": 36, "y": 24}], "E": [{"x": 37, "y": 24}], "N": []},
        },
        "hitbox": {"x": 15, "y": 8, "w": 34, "h": 55},
        "hurtbox": {"x": 17, "y": 10, "w": 30, "h": 51},
    }
    out_json = os.path.join(BASE, "hero_forge.json")
    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2, ensure_ascii=False)
    print("wrote", out_json, "anims:", len(anims))

if __name__ == "__main__":
    main()
