// PILLAR A4 — Nhà nhiều tầng 3D (pure — no DOM, no three.js — để
// node-check được từ scripts/check_multifloor3d.mjs; phần lái game
// nằm trong main3d.ts, mesh cầu thang + sàn tầng trên nằm trong
// interior3d.ts).
//
// Tái dùng TRỰC TIẾP bộ luật 2D ở src/floors.ts (GĐ17 2/2) như
// mapData/iso/interior đã import: FLOOR_HEIGHT_M, computeStairwell,
// canChangeFloor, nextFloorAfterStairs. Chỉ khác 1 điểm, GHI RÕ:
// 2D tối đa MAX_FLOORS = 4 tầng, còn 3D tối đa 3 tầng — khớp cửa sổ
// 3D 3 hàng ở cityMesh.ts:355 (nhà 4 tầng trong 2D chỉ hiện tối đa
// 3 tầng ở 3D; quyết định parent, phase 2).
//
// Quy tắc tầng theo chiều cao thật OSM (b.h):
//   < 7.5m -> 1 tầng, 7.5–12m -> 2 tầng, >= 12m -> 3 tầng, 3.2m/tầng.
// (KHÔNG dùng floor(h / 3.2) của 2D: h = 10m cho floor = 3 trong
// 2D nhưng theo plan A4 chỉ là 2 tầng — ngưỡng 7.5/12m mới đúng.)
//
// Cầu thang: vị trí computeStairwell của 2D (deterministic theo
// bIdx, tránh cửa trước 2.2m, nhà < 3x3m không có). Rẻ vì cầu thang
// chỉ render cho nhà gần người chơi (refreshNearbyStairs trong
// interior3d.ts, cùng nhịp với refreshNearbyDoors), KHÔNG 1 mesh
// riêng mỗi nhà trong 4.679 nhà có cầu thang.
//
// Loot tầng trên: key tủ KHÔNG có chiều tầng nên tủ tầng trên là
// container RIÊNG — key thêm hậu tố `:f<floor>` (xem
// containerKeyForFloor). Tủ tầng trên +20% đồ hiếm/giáp MỖI tầng:
// mỗi tầng trên mặt đất cho 1 lần roll 20% trúng 1 món hiếm
// (leather_vest / đạn 9mm / kháng sinh / sách kỹ năng).
// leather_vest là món bonus-ĐẶC TRƯNG: bảng roll tủ thường
// (loot3d.ts) không bao giờ roll ra nó — chỉ chế da (hidecraft)
// hoặc bonus tầng trên mới có.

import type { MapBuilding } from '../mapData';
import type { DoorInfo } from '../interior';
import {
  FLOOR_HEIGHT_M,
  STAIR_REACH,
  computeStairwell,
  nextFloorAfterStairs,
  type Stairwell,
} from '../floors';
import { registerInteract, type InteractCtx } from './interact3d';

/** Chiều cao 1 tầng 3D (m) — đúng FLOOR_HEIGHT_M của 2D. */
export const FLOOR_HEIGHT_3D = FLOOR_HEIGHT_M;
/** 3D tối đa 3 tầng (khác 2D tối đa 4 — xem header). */
export const MAX_FLOORS_3D = 3;
/** Ngưỡng chiều cao OSM (m) cho 2 / 3 tầng. */
export const FLOOR_2_MIN_H_M = 7.5;
export const FLOOR_3_MIN_H_M = 12;
/** Xác suất trúng 1 món hiếm/giáp cho MỖI tầng trên mặt đất. */
export const UPPER_FLOOR_BONUS_PER_FLOOR = 0.2;
/** Kho đồ hiếm/giáp của bonus tầng trên — món đầu (leather_vest)
// là bonus-đặc trưng (xem header). Thứ tự pool cố định để
// autotest stub Math.random -> 0.01 luôn trúng món đầu. */
export const UPPER_FLOOR_BONUS_POOL = [
  { id: 'leather_vest', qty: 1 },
  { id: 'ammo9', qty: 10 },
  { id: 'antibiotic', qty: 2 },
  { id: 'skill_book', qty: 1 },
] as const;

export type { Stairwell };

/** Số tầng 3D của 1 nhà theo chiều cao thật OSM (1..3). */
export function buildingFloorCount3D(b: MapBuilding): number {
  const h = Number.isFinite(b.h) && b.h > 0 ? b.h : FLOOR_HEIGHT_3D;
  if (h < FLOOR_2_MIN_H_M) return 1;
  if (h < FLOOR_3_MIN_H_M) return 2;
  return 3;
}

/** Cầu thang 3D của 1 nhà (null khi 1 tầng / nhà < 3x3m / không
 *  đặt được) — computeStairwell 2D, kẹp maxFloors về tối đa 3. */
export function stairwellFor3D(b: MapBuilding, bIdx: number, door: DoorInfo): Stairwell | null {
  const floors3d = buildingFloorCount3D(b);
  if (floors3d < 2) return null;
  const s = computeStairwell(b, bIdx, door);
  if (!s) return null;
  // Số tầng của cầu thang PHẢI là số tầng 3D (ngưỡng 7.5/12m),
  // không phải min(2D, 3): nhà h = 10–12m có 2D = 3 tầng nhưng
  // 3D chỉ 2 tầng — min() sẽ cho cầu thang lên tầng 3 không tồn tại.
  return { ...s, maxFloors: floors3d };
}

/** Độ cao y (m) của 1 tầng (tầng 0 = mặt đất). */
export function floorY(floor: number): number {
  return Math.max(0, Math.floor(floor)) * FLOOR_HEIGHT_3D;
}

/** Kẹp tầng vào [0, maxFloors - 1] (save cũ / nhà đổi tầng). */
export function clampFloor(floor: number, maxFloors: number): number {
  if (!Number.isFinite(floor)) return 0;
  return Math.max(0, Math.min(Math.max(1, maxFloors) - 1, Math.floor(floor)));
}

/** Key loot của 1 tủ ở 1 tầng: tầng trệt giữ key cũ
 *  `${zone}:${bIdx}:${fIdx}` (save cũ đọc được, không đổi luật
 *  hồi 7 ngày); tầng trên thêm hậu tố `:f<floor>` thành container
 *  riêng — tủ tầng 1 và tủ tầng trệt là 2 lần lục khác nhau, mỗi
 *  tủ hồi riêng sau 7 ngày. */
export function containerKeyForFloor(zone: string, bIdx: number, fIdx: number, floor: number): string {
  const base = `${zone}:${bIdx}:${fIdx}`;
  return floor > 0 ? `${base}:f${Math.floor(floor)}` : base;
}

/** Tầng của 1 loot key (0 khi không có hậu tố `:fN`). */
export function floorOfContainerKey(key: string): number {
  const m = /:f(\d+)$/.exec(key);
  return m ? Number(m[1]) : 0;
}

export interface LootStackLike {
  id: string;
  qty: number;
}

/** Bonus đồ hiếm/giáp tầng trên: mỗi tầng trên mặt đất cho 1 lần
 *  roll — trúng (rnd() < 0.2) thì thêm 1 món hiếm rút từ pool
 *  (rnd() thứ hai chọn món). Tầng trệt không có bonus. */
export function rollUpperFloorBonus(
  floor: number,
  rnd: () => number = Math.random,
): LootStackLike[] {
  const out: LootStackLike[] = [];
  const f = Math.floor(floor);
  if (f <= 0) return out;
  for (let lvl = 1; lvl <= f; lvl++) {
    if (rnd() >= UPPER_FLOOR_BONUS_PER_FLOOR) continue;
    const pick = UPPER_FLOOR_BONUS_POOL[Math.floor(rnd() * UPPER_FLOOR_BONUS_POOL.length)];
    const ex = out.find((x) => x.id === pick.id);
    if (ex) ex.qty += pick.qty;
    else out.push({ id: pick.id, qty: pick.qty });
  }
  return out;
}

// --- Stairs [E] entry (S6a) ---------------------------------------------------
// S6a: entry 'stairs' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerStairInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryStairInteract() cũ ở main3d.ts.
// Logic giữ nguyên: [E] lên 1 tầng, tới nóc thì vòng về tầng trệt
// (nextFloorAfterStairs 2D); đang lái xe thì [E] không đổi tầng
// (find cũng null để resolve đi tiếp xuống các bước sau thay vì
// dừng ở cầu thang rồi không làm gì). Mọi thứ main3d sở hữu
// (cầu thang gần nhất, đổi tầng) đi qua StairInteractHost gắn
// trên InteractCtx — module này vẫn thuần, không import main3d,
// không chạm DOM/THREE.

/** Những gì logic cầu thang cần từ thế giới game — main3d bind 1
 *  lần ở boot (stairHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryStairInteract3D mà không cần browser. */
export interface StairInteractHost {
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
  /** Cầu thang gần nhất trong nhà đang đứng (findNearestStairwell
   *  ở main3d), null nếu ngoài trời / nhà 1 tầng / xa cầu thang. */
  nearestStairwell(): { bIdx: number; stair: NonNullable<ReturnType<typeof stairwellFor3D>>; d: number } | null;
  /** Đổi tầng hiện tại (applyFloor ở main3d). */
  applyFloor(f: number): void;
}

/** Hành động [E] trên cầu thang: lên 1 tầng, tới nóc thì vòng về
 *  tầng trệt. Trả về true khi đã đổi tầng. Dùng chung cho entry
 *  registry và autotest (đường chạy thật). */
export function tryStairInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.stairs;
  if (!host || host.blocked()) return false;
  const near = host.nearestStairwell();
  if (!near) return false;
  host.applyFloor(nextFloorAfterStairs(ctx.floor, near.stair.maxFloors));
  return true;
}

/** Đăng ký entry 'stairs' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 58, radius STAIR_REACH, group 'shelter' — ngay sau
 *  cửa/cửa sổ (cùng họ nhà), trước thu cần câu / xe. */
export function registerStairInteracts(): void {
  registerInteract({
    id: 'stairs', priority: 58, group: 'shelter', radius: STAIR_REACH,
    find: (ctx) => {
      const host = ctx.stairs;
      if (!host || host.blocked()) return null;
      const near = host.nearestStairwell();
      if (!near) return null;
      return { id: `stairs:${near.bIdx}`, dist: near.d, data: near };
    },
    prompt: (_t, ctx) => {
      const host = ctx.stairs;
      if (!host) return null;
      const nearStair = host.nearestStairwell();
      if (!nearStair) return null;
      // PILLAR A4 (5c): [E] lên tầng kế (tới nóc thì vòng về trệt);
      // PgUp/PgDn cũng đổi tầng khi đứng ở cầu thang.
      const maxF = nearStair.stair.maxFloors;
      const next = nextFloorAfterStairs(ctx.floor, maxF);
      return next === 0
        ? `🪜 [E] Xuống tầng trệt (đang tầng ${ctx.floor + 1}/${maxF}) · [PgDn]`
        : `🪜 [E] Lên tầng ${next + 1}/${maxF} · [PgUp/PgDn] đổi tầng`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryStairInteract3D(ctx); },
  });
}
