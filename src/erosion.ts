// GĐ46 — Erosion: thế giới hoang hóa theo ngày đã sống (theo Project
// Zomboid thật). Pure TypeScript (no Phaser) so it can be unit-checked
// from node with esbuild.
//
// Zomboid basis (ghi rõ căn cứ — vanilla PZ không công bố số liệu
// tuyệt đối, tốc độ erosion là tùy chọn sandbox "Erosion Speed", nên
// bảng dưới là xấp xỉ đã hiệu chỉnh theo nhịp vanilla, không phải
// copy một giá trị config):
//   - Erosion bắt đầu sau ~30 ngày tận thế: tháng đầu thành phố vẫn
//     như cũ; từ ngày 31 cỏ dại bắt đầu mọc trên đường/sân, vết nứt
//     lan ra, tường rêu mốc nhiều hơn.
//   - Tiến triển theo từng tháng, càng về sau càng nhanh thấy rõ;
//     tới ~8-12 tháng thì đường phố hoang hóa nặng (cỏ mọc kín kẽ
//     nứt, rêu phủ chân tường). Bảng stage dùng cửa sổ gần như gấp
//     đôi (31 / 61 / 121 / 241) để nhịp tăng dần giống vanilla.
//   - Gameplay theo Zomboid: khu hoang hóa có nhiều thực vật ăn
//     được hơn nên hái lượm tốt hơn (tỉ lệ + theo stage, có cap).
//
// Cách hiện thực (dùng lại lớp đã có, KHÔNG vẽ hệ thống mới):
//   - Vết nứt + rêu/bẩn: KHÔNG scatter lại, KHÔNG đổi seed — chỉ lọc
//     danh sách scatter sẵn có theo stage. Mỗi chi tiết có một số
//     hash ổn định từ vị trí của nó; stage càng cao, tỉ lệ chi tiết
//     được hiện càng lớn (40% ở stage 0 -> 100% ở stage 4) nên tập
//     hiện ra chỉ tăng đơn điệu theo thời gian, không nhấp nháy.
//   - Cỏ dại: mọc tại vị trí vết nứt (trên đường) và rêu (chân
//     tường/sân) sẵn có — cũng hash-gated theo stage, vẽ bằng 2
//     ellipse xanh đậm qua cùng giao diện SurfaceGraphics của
//     surfacedetail.ts. Stage 0 chưa có cỏ dại.
//   - Rác / vũng / cột / dây phơi / máy lạnh / biển hiệu không phải
//     do erosion gây ra nên hiện 100% ở mọi stage.
//   - Xe 2 bánh: KHÔNG đổi tỉ lệ ngã theo erosion — checkTwoWheelFall
//     (twowheel.ts) chỉ roll khi đâm tường (ngã chắc chắn ở >= 8 m/s)
//     hoặc bị zombie kéo (55% ở < 4 m/s); không có roll trượt theo
//     mặt đường hay input mặt đường để scale, bịa thêm một roll
//     per-frame vào đường lái nóng là không kiểm chứng được nên bỏ
//     qua một cách có chủ ý (ghi rõ ở đây, không làm lén).

import { PX_PER_M, worldToScreen } from './iso';
import type { SurfaceDetail, SurfaceGraphics, SurfaceView } from './surfacedetail';

/** Stage hoang hóa, 0 = chưa hoang hóa .. 4 = thiên nhiên lấy lại. */
export const EROSION_MAX_STAGE = 4;

/** Ngày đầu tiên của stage 1..4 (ngày tính từ 1 — ngày sống sót).
 * Stage 0 = ngày 1-30: erosion chưa bắt đầu (vanilla ~30 ngày). */
export const EROSION_STAGE_FIRST_DAY = [31, 61, 121, 241] as const;

/** Tỉ lệ vết nứt / rêu-bẩn được HIỆN ở mỗi stage (còn lại ẩn đi).
 * Tăng đơn điệu 40% -> 100% để tập hiện ra chỉ lớn dần theo ngày. */
export const EROSION_CRACK_FRAC = [0.4, 0.55, 0.7, 0.85, 1.0] as const;
export const EROSION_GRIME_FRAC = [0.4, 0.55, 0.7, 0.85, 1.0] as const;

/** Tỉ lệ vị trí cỏ dại mọc ở mỗi stage (stage 0: chưa có cỏ dại). */
export const EROSION_WEED_FRAC = [0, 0.25, 0.5, 0.75, 1.0] as const;
/** Bán kính bụi cỏ dại (m): lớn dần theo stage. */
export const EROSION_WEED_BASE_R = 0.2;
export const EROSION_WEED_R_PER_STAGE = 0.06;

/** Hái lượm: +4% tỉ lệ thành công mỗi stage, cap +16% ở stage 4. */
export const EROSION_FORAGE_PER_STAGE = 0.04;
export const EROSION_FORAGE_MAX_BONUS = 0.16;

/** Tên hiển thị từng stage (cho HUD/debug sau này; chưa nối HUD). */
export const EROSION_STAGE_NAMES = [
  'Chưa hoang hóa',
  'Cỏ dại đầu tiên',
  'Hoang hóa rõ',
  'Hoang hóa nặng',
  'Thiên nhiên lấy lại',
] as const;

/** Stage hoang hóa theo ngày đã sống (ngày 1-based; ngày <= 0 -> 0). */
export function erosionStage(day: number): number {
  if (!Number.isFinite(day) || day < 1) return 0;
  let stage = 0;
  for (let i = 0; i < EROSION_STAGE_FIRST_DAY.length; i++) {
    if (day >= EROSION_STAGE_FIRST_DAY[i]) stage = i + 1;
  }
  return stage;
}

/** Tỉ lệ hiển thị của một loại chi tiết ở stage cho trước (1 = luôn hiện). */
export function erosionDetailFrac(kind: SurfaceDetail['kind'], stage: number): number {
  const s = Math.max(0, Math.min(EROSION_MAX_STAGE, Math.floor(stage)));
  if (kind === 'crack') return EROSION_CRACK_FRAC[s];
  if (kind === 'grime') return EROSION_GRIME_FRAC[s];
  return 1;
}

/** Hash ổn định 0..1 từ vị trí + loại chi tiết (FNV-1a trên tọa độ
 * lượng tử hóa 0,1m + salt). Cùng một chi tiết luôn ra cùng một số
 * nên tập hiện ra chỉ tăng khi stage tăng, không đổi ngẫu nhiên. */
function detailHash(kind: string, x: number, y: number, salt: number): number {
  let h = 0x811c9dc5;
  const s = `${kind}|${Math.round(x * 10)}|${Math.round(y * 10)}|${salt}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 0xffffffff;
}

/** Chi tiết này có được hiện ở stage cho trước không. */
export function erosionDetailVisible(d: SurfaceDetail, stage: number): boolean {
  const frac = erosionDetailFrac(d.kind, stage);
  if (frac >= 1) return true;
  if (frac <= 0) return false;
  return detailHash(d.kind, d.x, d.y, 0) < frac;
}

/** Lọc danh sách scatter sẵn có theo stage — chỉ nứt/rêu bị lọc,
 * các loại khác đi qua nguyên vẹn. Trả về danh sách mới (không sửa
 * danh sách gốc). */
export function visibleSurfaceDetails(details: SurfaceDetail[], stage: number): SurfaceDetail[] {
  return details.filter((d) => erosionDetailVisible(d, stage));
}

/** Một bụi cỏ dại mọc tại vị trí vết nứt / rêu sẵn có. */
export interface WeedTuft {
  x: number;
  y: number;
  /** bán kính bụi cỏ (m) */
  r: number;
}

/** Bụi cỏ dại ở stage cho trước — neo tại vị trí nứt (trên đường) và
 * rêu (chân tường/sân) sẵn có, hash-gated độc lập với việc vết nứt /
 * rêu đó có đang hiện không (salt khác). Stage 0: không có cỏ dại. */
export function erosionWeeds(details: SurfaceDetail[], stage: number): WeedTuft[] {
  const s = Math.max(0, Math.min(EROSION_MAX_STAGE, Math.floor(stage)));
  const frac = EROSION_WEED_FRAC[s];
  if (frac <= 0) return [];
  const r = EROSION_WEED_BASE_R + EROSION_WEED_R_PER_STAGE * s;
  const out: WeedTuft[] = [];
  for (const d of details) {
    if (d.kind !== 'crack' && d.kind !== 'grime') continue;
    if (detailHash(d.kind, d.x, d.y, 1) >= frac) continue;
    out.push({ x: d.x, y: d.y, r });
  }
  return out;
}

/** Bonus tỉ lệ hái lượm thành công theo stage (+4%/stage, cap +16%). */
export function forageBonus(stage: number): number {
  const s = Math.max(0, Math.min(EROSION_MAX_STAGE, Math.floor(stage)));
  return Math.min(EROSION_FORAGE_PER_STAGE * s, EROSION_FORAGE_MAX_BONUS);
}

/** Vẽ các bụi cỏ dại lên cùng Graphics mặt đất (2 ellipse xanh đậm
 * chồng nhau — cùng cách tính bán kính iso như groundEllipseRadii
 * trong surfacedetail.ts: rx = r*PX_PER_M*1.1, ry = rx*0.577).
 * Chỉ vẽ tuft giao với khung nhìn (tọa độ thế giới, mét). */
export function drawErosionWeeds(
  g: SurfaceGraphics,
  weeds: WeedTuft[],
  view: SurfaceView,
): void {
  for (const w of weeds) {
    if (w.x < view.minX - 1 || w.x > view.maxX + 1 || w.y < view.minY - 1 || w.y > view.maxY + 1) continue;
    const rx = w.r * PX_PER_M * 1.1;
    const ry = rx * 0.577;
    const p = worldToScreen(w.x, w.y, 0);
    g.fillStyle(0x3a5a2a, 0.8);
    g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
    g.fillStyle(0x4a6a30, 0.7);
    g.fillEllipse(p.x, p.y, rx * 1.2, ry * 1.2);
  }
}
