#!/usr/bin/env python3
"""Xử lý texture billboard / decal phong cách Don't Starve (DS) cho game.

Vấn đề gốc (đợt 37, user báo 2026-12-12): cây phượng cận cảnh có viền trắng
như cắt từ ảnh nền trắng. File là PNG trong suốt THẬT — lỗi ở MÀU MÉP:
lúc tách nền, các pixel ria bán trong suốt (alpha 1-254) còn dính màu trắng
của nền trắng gốc, và các pixel hoàn toàn trong suốt kề mép cũng có thể giữ
RGB trắng. Khi render (alphaTest 0.5 + lọc/mipmap thu nhỏ), màu trắng ở mép
bị kéo vào vùng nhìn thấy -> viền trắng, càng lộ khi dí sát.

Bước sửa — decontaminate / bleed màu mép (`bleed_edge`):
  1. Coi pixel "đặc" (alpha >= 200) là nguồn màu đáng tin.
  2. Solidify: mọi pixel chưa đặc (alpha < 200) nhận màu RGB của pixel
     đặc gần nhất (nearest-neighbour qua distance transform — chuẩn pipeline
     game, nhanh và triệt để hơn dilate lặp từng vòng). Chỉ đổi kênh RGB,
     KHÔNG đổi alpha -> hình dáng, độ trong suốt và đường cắt alphaTest
     giữ nguyên. Pixel trong suốt xa mép cũng được tô màu art gần nhất
     (vô hình ở full-res vì alpha = 0, nhưng mipmap không còn kéo màu
     trắng/nền vào mép).
  3. Pixel ĐẶC (alpha >= 200) giữ nguyên RGB — kể cả vài đốm sáng đơn lẻ
     (gân lá nhạt, men trắng...) là màu art thật, không phải nhiễm nền.

KHÔNG premultiply alpha trong file: Three.js upload PNG dạng straight
alpha (premultiplyAlpha=false mặc định) và vật liệu dùng alphaTest 0.5
không transparent — premultiply sẵn sẽ làm tối các pixel ria (RGB*alpha)
ngay cả khi alpha > 0.5. Giữ straight alpha + bleed là đủ.

Cách dùng:
  # Đo (không sửa): đếm pixel ria trắng trước/sau
  python3 scripts/ds-texture-process.py --measure public/textures/dstree-phuong.png
  # Bleed 1 file (ghi đè tại chỗ)
  python3 scripts/ds-texture-process.py public/textures/dstree-phuong.png
  # Bleed nhiều file, xem trước thay đổi mà không ghi
  python3 scripts/ds-texture-process.py --dry-run public/textures/dstree-*.png

Quy trình cho texture DS mới (bắt buộc, để không tái phát):
  1. Tách nền xong -> chạy script này lên file PNG trước khi commit.
  2. Đo lại bằng --measure: cột white_fringe và white_transp_adj phải ~0
     (chỉ còn vài đốm sáng đơn lẻ alpha >= 200 là màu art thật — xem
     cột white_vis: pixel ria trắng mà alphaTest 0.5 thực sự vẽ ra).
  3. Chỉ commit khi đo sạch; xem lại bằng mắt trong game ở góc cận cảnh.

Lịch sử: đợt 37 việc 5 — bleed toàn bộ texture DS trong repo (trừ
dstree-evergreen.png do worker khác đang thay bằng ảnh mới).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SOLID_ALPHA = 200  # pixel đặc: màu RGB đáng tin, dùng làm nguồn bleed
DEFAULT_RADIUS = 8


def measure(path: Path) -> dict:
    """Đo nhiễm trắng ở mép. Trả về dict các số đếm."""
    im = Image.open(path).convert("RGBA")
    a = np.array(im).astype(int)
    alpha, rgb = a[:, :, 3], a[:, :, :3]
    fringe = (alpha >= 1) & (alpha <= 254)
    white_fringe = fringe & (rgb[:, :, 0] > 200) & (rgb[:, :, 1] > 200) & (rgb[:, :, 2] > 200)
    # Pixel ria trắng mà alphaTest 0.5 thực sự vẽ ra (alpha 128-254):
    # đây mới là viền trắng nhìn thấy được; pixel alpha < 128 bị cắt
    # hẳn, chỉ ảnh hưởng mipmap ở mức không đáng kể.
    white_vis = (alpha >= 128) & (alpha <= 254) & (rgb[:, :, 0] > 200) & (rgb[:, :, 1] > 200) & (rgb[:, :, 2] > 200)
    # pixel hoàn toàn trong suốt kề (8 hướng) pixel có alpha > 0, mà RGB trắng
    has = alpha > 0
    neigh = np.zeros_like(has)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx == 0 and dy == 0:
                continue
            y0s, y1s = max(0, dy), has.shape[0] + min(0, dy)
            x0s, x1s = max(0, dx), has.shape[1] + min(0, dx)
            y0d, y1d = max(0, -dy), has.shape[0] - max(0, dy)
            x0d, x1d = max(0, -dx), has.shape[1] - max(0, dx)
            s = np.zeros_like(has)
            s[y0s:y1s, x0s:x1s] = has[y0d:y1d, x0d:x1d]
            neigh |= s
    transp_adj = (alpha == 0) & neigh
    white_t0 = transp_adj & (rgb[:, :, 0] > 200) & (rgb[:, :, 1] > 200) & (rgb[:, :, 2] > 200)
    return {
        "size": im.size,
        "fringe": int(fringe.sum()),
        "white_fringe": int(white_fringe.sum()),
        "white_vis": int(white_vis.sum()),
        "transp_adj": int(transp_adj.sum()),
        "white_transp_adj": int(white_t0.sum()),
    }


def bleed_edge(path: Path, radius: int = DEFAULT_RADIUS) -> dict:
    """Solidify: pixel chưa đặc nhận RGB của pixel đặc gần nhất.

    Dùng scipy distance_transform_edt (nearest-neighbour chính xác, 1 lần
    cho toàn ảnh); không có scipy thì fallback dilate lặp từng vòng trong
    bán kính `radius`. Chỉ đổi RGB, alpha giữ nguyên.
    """
    im = Image.open(path).convert("RGBA")
    a = np.array(im)
    alpha = a[:, :, 3]
    rgb = a[:, :, :3]
    known = alpha >= SOLID_ALPHA
    if not known.any():
        return measure(path)
    try:
        from scipy.ndimage import distance_transform_edt
        _, inds = distance_transform_edt(~known, return_indices=True)
        filled = rgb[tuple(inds)]
    except ImportError:
        filled = _bleed_iterative(rgb, known, radius)
    out = np.dstack([filled.astype(np.uint8), alpha])
    Image.fromarray(out, "RGBA").save(path, optimize=True)
    return measure(path)


def _bleed_iterative(rgb: np.ndarray, known: np.ndarray, radius: int) -> np.ndarray:
    """Fallback khi thiếu scipy: dilate trung bình 8 hướng, lặp `radius` vòng."""
    rgb = rgb.astype(np.float64)
    known = known.copy()
    for _ in range(radius):
        unknown = ~known
        if not unknown.any():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, dtype=np.float64)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                sk = np.zeros_like(known)
                sr = np.zeros_like(rgb)
                y0s, y1s = max(0, dy), known.shape[0] + min(0, dy)
                x0s, x1s = max(0, dx), known.shape[1] + min(0, dx)
                y0d, y1d = max(0, -dy), known.shape[0] - max(0, dy)
                x0d, x1d = max(0, -dx), known.shape[1] - max(0, dx)
                sk[y0s:y1s, x0s:x1s] = known[y0d:y1d, x0d:x1d]
                sr[y0s:y1s, x0s:x1s] = rgb[y0d:y1d, x0d:x1d]
                acc += np.where(sk[:, :, None], sr, 0.0)
                cnt += sk
        fill = unknown & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        known[fill] = True
    return np.clip(np.rint(rgb), 0, 255)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("files", nargs="+", help="PNG cần xử lý (hoặc đo)")
    p.add_argument("--radius", type=int, default=DEFAULT_RADIUS,
                   help="bán kính lan màu, px (mặc định 8)")
    p.add_argument("--measure", action="store_true", help="chỉ đo, không sửa")
    p.add_argument("--dry-run", action="store_true",
                   help="đo trước/sau trên bản sao trong RAM, không ghi file")
    args = p.parse_args(argv)
    print(f"{'file':42s} {'fringe':>7s} {'whiteF':>7s} {'whiteVis':>8s} {'trAdj':>7s} {'whiteT0':>7s}")
    for f in args.files:
        path = Path(f)
        before = measure(path)
        if args.measure:
            print(f"{path.name:42s} {before['fringe']:7d} {before['white_fringe']:7d} "
                  f"{before['white_vis']:8d} {before['transp_adj']:7d} {before['white_transp_adj']:7d}")
            continue
        if args.dry_run:
            import io
            # bleed trên bản sao: tạm ghi ra buffer rồi đo
            tmp = path.with_suffix(".bleed-tmp.png")
            try:
                Image.open(path).convert("RGBA").save(tmp)
                after = bleed_edge(tmp, args.radius)
                tmp.unlink()
            except Exception:
                if tmp.exists():
                    tmp.unlink()
                raise
            print(f"{path.name:42s} {before['white_fringe']:7d} -> {after['white_fringe']:7d} "
                  f"whiteVis {before['white_vis']:7d} -> {after['white_vis']:7d} "
                  f"whiteT0 {before['white_transp_adj']:7d} -> {after['white_transp_adj']:7d} (dry-run)")
        else:
            after = bleed_edge(path, args.radius)
            print(f"{path.name:42s} {before['white_fringe']:7d} -> {after['white_fringe']:7d} "
                  f"whiteVis {before['white_vis']:7d} -> {after['white_vis']:7d} "
                  f"whiteT0 {before['white_transp_adj']:7d} -> {after['white_transp_adj']:7d}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
