// Dây thừng ga trải giường (sheet rope) + leo cửa sổ tầng trên —
// theo chuẩn Project Zomboid B42 (nguồn: pzfans.com B42.19/B42.20
// "How To Attach Sheet Rope" + projectzom.com "Climbing Guide" B42):
//  - Chế: 1 Sheet -> 1 Sheet Rope, không cần dụng cụ. Ripped sheets
//    là băng gạc, KHÔNG làm được dây. Dây thừng thường (Rope) cũng
//    dùng được thay thế (chưa làm ở đây — chỉ sheet_rope, xem cuối file).
//  - Gắn: đứng ở tầng trên, cửa sổ không chắn ván, cần Búa + 1 Đinh
//    (đường Nail cho cửa sổ thường; đường Tie cho lan can/hàng rào
//    không cần đinh — game này chỉ có cửa sổ nên chỉ làm đường Nail).
//  - Dài: 1 dây cho mỗi tầng cần tụt (tooltip vanilla: "one sheet
//    rope per level"). Nhà 2 tầng (tầng 2, floor=1) cần 1 dây, nhà
//    3 tầng (tầng 3, floor=2) cần 2 dây.
//  - Leo bằng [E] tại chỗ dây; zombie KHÔNG leo dây được (nhưng
//    vanilla cho zombie phá dây trong tầm với — chưa làm, follow-up).
//  - Vanilla B42 có rủi ro trượt ngã khi leo (ai cũng có thể ngã
//    sau grace period). Brief đợt này chốt leo xuống ĐẤT AN TOÀN,
//    không rơi — nên KHÔNG làm trượt ngã.
//  - Thích ứng cho game này (ghi rõ): game không có item Sheet,
//    Vải (cloth) là vải dự trữ duy nhất nên 1 Vải -> 1 Dây thừng
//    ga (brief chốt "1 dây cần vải"); cửa sổ cần ĐẬP VỠ kính trước
//    mới gắn/leo được (game này không có khái niệm "mở cửa sổ", đập
//    kính là cách mở duy nhất — khớp luật leo tầng trệt pillar2).
//
// File thuần (không THREE/DOM) để node-check được từ
// scripts/check_sheetrope3d.mjs; phần lái game (host, visual)
// nằm trong main3d.ts. Entry [E] 'sheet-rope' đăng ký ở boot
// (registerSheetRopeInteracts), save field `sheetRopes` optional
// qua save registry S8 (registerSheetRopeSave), không bump v5.

import { BARRICADE3D } from './build3d';
import type { HouseInteractHost } from './build3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { MAX_FLOORS_3D } from './multifloor3d';
import { WINDOWCLIMB3D, closestBoundaryPoint, windowClimbCut } from './pillar2_3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export const SHEETROPE3D = {
  /** Item dây thừng ga (chế từ Vải, xem hidecraft3d.ts). */
  ropeItemId: 'sheet_rope',
  /** Gắn dây lên cửa sổ cần Búa (đường Nail vanilla) + 1 Đinh. */
  hammerItemId: 'hammer',
  nailItemId: 'nails',
  /** Leo dây gây ồn nhỏ — bằng leo cửa sổ tầng trệt (pillar2). */
  climbNoise: 6,
} as const;

/** Một chỗ gắn dây: cửa sổ nhà bIdx ở tầng `floor` (1..2), `count`
 *  dây đã gắn. Dây treo ngoài tường, nối tầng đó xuống đất (đủ
 *  dài khi count >= floor). Lưu save field `sheetRopes`, per-zone
 *  như xác/bẫy (sống qua đổi quận). */
export interface SheetRopeAttachment {
  zone: string;
  bIdx: number;
  /** Tầng gắn dây (1 = tầng 2, 2 = tầng 3). */
  floor: number;
  count: number;
}

/** Số dây cần để leo từ tầng `floor` xuống đất (1 dây/tầng —
 *  tooltip vanilla "one sheet rope per level"; brief chốt tầng 2
 *  cần 1, tầng 3 cần 2). */
export function ropesNeededForFloor(floor: number): number {
  return Math.max(1, Math.floor(floor));
}

/** Dây đã gắn ở cửa sổ (zone, bIdx, floor) — undefined khi chưa gắn. */
export function ropeAt(ropes: SheetRopeAttachment[], zone: string, bIdx: number, floor: number): SheetRopeAttachment | undefined {
  return ropes.find((r) => r.zone === zone && r.bIdx === bIdx && r.floor === floor);
}

/** Tầng cao nhất leo lên được từ ngoài trời qua dây ở nhà bIdx
 *  (dây đủ dài: count >= floor). 0 = không có dây nào leo được. */
export function highestReachableFloor(ropes: SheetRopeAttachment[], zone: string, bIdx: number): number {
  let best = 0;
  for (const r of ropes) {
    if (r.zone !== zone || r.bIdx !== bIdx) continue;
    if (r.count >= ropesNeededForFloor(r.floor) && r.floor > best) best = r.floor;
  }
  return best;
}

/** Merge save field `sheetRopes` (save cũ thiếu -> giữ store; entry
 *  xấu / trùng (zone,bIdx,floor) / tầng ngoài 1..2 / count < 1 thì bỏ). */
export function mergeRopeSave(store: SheetRopeAttachment[], list: unknown, fallbackZone: string): SheetRopeAttachment[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  const seen = new Set(out.map((r) => `${r.zone}:${r.bIdx}:f${r.floor}`));
  for (const e of list as { zone?: unknown; bIdx?: unknown; floor?: unknown; count?: unknown }[]) {
    if (!e || !Number.isFinite(e.bIdx) || !Number.isFinite(e.floor) || !Number.isFinite(e.count)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    const floor = Math.floor(e.floor as number);
    if (floor < 1 || floor > MAX_FLOORS_3D - 1) continue;
    const count = Math.floor(e.count as number);
    if (count < 1) continue;
    const bIdx = Math.floor(e.bIdx as number);
    const key = `${zone}:${bIdx}:f${floor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ zone, bIdx, floor, count });
  }
  return out;
}

// --- [E] entry ---------------------------------------------------------------
// Entry 'sheet-rope' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerSheetRopeInteracts) — theo mẫu S6 (mỗi entry 1 module).
// Priority 54: TRƯỚC cửa sổ (55) để leo lên qua dây thắng leo qua
// cửa sổ ở tầng trệt khi đứng ngoài trời (cùng 1 cửa sổ, 2 hành
// động — leo lên là hành động chính của dây); SAU cửa (50, band).
// find() mã hóa đúng cây quyết định của trySheetRopeInteract3D:
//  - cửa sổ có ván / kính chưa vỡ / đứng ở cầu thang -> null (nhường
//    cho entry cửa sổ / cầu thang như cũ);
//  - trong nhà tầng trệt -> null (leo tầng trệt thuộc về entry cửa sổ);
//  - trong nhà tầng trên: gắn / leo xuống / thu dây;
//  - ngoài trời tầng trệt: leo lên tầng có dây đủ dài; Shift+[E]
//    thì null để nhường [E] cho entry cửa sổ (leo qua ở tầng trệt).

/** Những gì logic dây thừng cần từ thế giới game — main3d bind 1
 *  lần ở boot (sheetRopeHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy trySheetRopeInteract3D mà không cần
 *  browser. Cửa sổ/kính/vết cứa đi qua ctx.house (host có sẵn);
 *  host này chỉ giữ store dây + đổi tầng + túi đồ. */
export interface SheetRopeInteractHost {
  /** Slug quận hiện tại (store dây là per-zone). */
  zoneSlug(): string;
  /** Dây đã gắn (mảng sống — mutate tại chỗ như corpses/traps). */
  ropes(): SheetRopeAttachment[];
  /** Thay cả store (chỉ save restore dùng). */
  setRopes(r: SheetRopeAttachment[]): void;
  /** Đổi tầng, IM LẶNG (không toast/save — dây tự toast + persist). */
  applyFloor(f: number): void;
  /** Vào nhà bIdx ở tầng trên qua dây: đặt vị trí + currentBuilding
   *  + interior/cutaway/HUD + tầng — animate() reset tầng về 0 mỗi
   *  khi sang nhà khác nên KHÔNG được chỉ setPlayerPos rồi đợi
   *  frame sau (sẽ bị reset); host này làm trọn 1 lần đồng bộ. */
  enterBuildingFloor(bIdx: number, floor: number, x: number, z: number): void;
  addItem(id: string, qty: number): boolean;
  removeItem(id: string, qty: number): boolean;
}

/** Một hành động dây thừng đã resolve (dùng chung cho find/prompt/act
 *  để 3 chỗ không lệch nhau). */
export type SheetRopeAction =
  | { kind: 'climb-down'; floor: number; count: number }
  | { kind: 'climb-up'; floor: number; count: number }
  | { kind: 'attach'; floor: number; count: number; missing?: string }
  | { kind: 'take'; floor: number; count: number };

/** Quyết định hành động dây thừng ở cửa sổ `near` — thuần, không
 *  side effect (resolve chạy mỗi frame cho prompt). */
export function resolveSheetRopeAction(ctx: InteractCtx, near: { bIdx: number; dist: number }): SheetRopeAction | null {
  const host = ctx.sheetRope;
  const house = ctx.house;
  if (!host || !house || house.blocked()) return null;
  // Vanilla: rope options ẩn trên cửa sổ đã chắn ván; game này cần
  // đập vỡ kính trước (không có khái niệm "mở cửa sổ").
  if (house.windowBars(near.bIdx) > 0) return null;
  if (!house.windowSmashed(near.bIdx)) return null;
  // Đứng ở cầu thang thì [E] thuộc về cầu thang (như entry cửa sổ).
  if (house.nearestStairwell()) return null;
  const zone = host.zoneSlug();
  if (house.isInsideBuilding(near.bIdx)) {
    const f = Math.floor(ctx.floor);
    if (f < 1) return null; // tầng trệt: leo qua cửa sổ thuộc về entry cửa sổ.
    const att = ropeAt(host.ropes(), zone, near.bIdx, f);
    if (ctx.shiftHeld) {
      // Shift+[E] trong nhà: thu dây (không có dây thì null để nhường
      // cho entry cửa sổ dọn mảnh kính).
      return att ? { kind: 'take', floor: f, count: att.count } : null;
    }
    if (att && att.count >= ropesNeededForFloor(f)) return { kind: 'climb-down', floor: f, count: att.count };
    if (ctx.countItem(SHEETROPE3D.ropeItemId) > 0) {
      const missing = ctx.countItem(SHEETROPE3D.hammerItemId) < 1
        ? 'Cần Búa trong túi'
        : ctx.countItem(SHEETROPE3D.nailItemId) < 1 ? 'Cần 1 Đinh trong túi' : undefined;
      return { kind: 'attach', floor: f, count: att?.count ?? 0, missing };
    }
    if (att) return { kind: 'take', floor: f, count: att.count };
    return null;
  }
  // Ngoài trời: chỉ leo lên khi đứng ở tầng trệt và có dây đủ dài.
  if (Math.floor(ctx.floor) !== 0) return null;
  // Shift+[E] ngoài trời: nhường [E] cho entry cửa sổ (leo qua ở tầng trệt).
  if (ctx.shiftHeld) return null;
  const up = highestReachableFloor(host.ropes(), zone, near.bIdx);
  if (up < 1) return null;
  const att = ropeAt(host.ropes(), zone, near.bIdx, up)!;
  return { kind: 'climb-up', floor: up, count: att.count };
}

/** Text prompt cho 1 hành động dây thừng đã resolve. */
export function sheetRopePrompt(a: SheetRopeAction): string {
  switch (a.kind) {
    case 'climb-down':
      return `🧶 [E] Leo dây thừng xuống đất (an toàn — zombie không leo dây được) · [Shift+E] Thu dây (${a.count} dây)`;
    case 'climb-up':
      return `🧶 [E] Leo dây thừng lên tầng ${a.floor + 1} (đã gắn đủ ${a.count} dây)`;
    case 'attach':
      return a.missing
        ? `🧶 Gắn dây thừng ga — ${a.missing} (đang có ${a.count}/${a.floor} dây ở cửa sổ này)`
        : `🧶 [E] Gắn dây thừng ga lên cửa sổ tầng ${a.floor + 1} (cần 1 Dây thừng ga + 1 Đinh + Búa · đã có ${a.count}/${a.floor} dây)`;
    case 'take':
      return `🧶 [E] Thu dây thừng ga (${a.count} dây) về túi`;
  }
}

/** Điểm leo qua cửa sổ: biên nhà gần nhất + pháp tuyến (giống hệt
 *  tryClimbWindow3D trong build3d.ts — trong -> ngoài (dir +1),
 *  ngoài -> trong (dir -1), thử sâu 1.2/1.6/2.0m tới khi hết chặn). */
function climbSpot(house: HouseInteractHost, ctx: InteractCtx, bIdx: number, inside: boolean): { x: number; z: number } | null {
  const poly = house.buildingPoly(bIdx);
  if (!poly) return null;
  const pt = closestBoundaryPoint(poly, ctx.px, ctx.pz);
  const dir = inside ? 1 : -1;
  for (const depth of [1.2, 1.6, 2.0] as const) {
    const tx = pt.x + pt.nx * dir * depth, tz = pt.z + pt.nz * dir * depth;
    if (!house.isBlocked(tx, tz)) return { x: tx, z: tz };
  }
  return null;
}

/** Leo qua kính vỡ chưa dọn có cứa tay không — cùng luật leo tầng
 *  trệt (35%, có Găng tay thì không; xem WINDOWCLIMB3D). */
function maybeCutOnClimb(house: HouseInteractHost, ctx: InteractCtx, bIdx: number): void {
  if (!house.shardsCleared(bIdx) && windowClimbCut(Math.random, ctx.countItem(WINDOWCLIMB3D.glovesId) > 0)) {
    const part = Math.random() < 0.5 ? 'armL' : 'armR';
    house.addScratchWound(part);
    house.playHurt();
    house.toast('🩸 Kính vỡ cứa tay khi leo qua! (Vết xước — băng bó trong [H])');
  }
}

/** Leo dây xuống đất (trong nhà tầng F -> ngoài trời tầng trệt).
 *  Trả true khi đã xử lý phím (kể cả khi bên kia bị chặn). */
function doClimbDownRope(host: SheetRopeInteractHost, ctx: InteractCtx, bIdx: number): boolean {
  const house = ctx.house!;
  const spot = climbSpot(house, ctx, bIdx, true);
  if (!spot) { house.toast('🧶 Bên kia cửa sổ bị chặn — không leo xuống được!'); return true; }
  host.applyFloor(0);
  house.setPlayerPos(spot.x, spot.z);
  house.emitNoise(spot.x, spot.z, SHEETROPE3D.climbNoise);
  maybeCutOnClimb(house, ctx, bIdx);
  house.toast('🧶 Leo dây thừng xuống đất an toàn.');
  house.persist();
  return true;
}

/** Leo dây lên tầng trên (ngoài trời tầng trệt -> trong nhà tầng F). */
function doClimbUpRope(host: SheetRopeInteractHost, ctx: InteractCtx, bIdx: number, floor: number): boolean {
  const house = ctx.house!;
  const spot = climbSpot(house, ctx, bIdx, false);
  if (!spot) { house.toast('🧶 Trong nhà bị chặn — không leo lên được!'); return true; }
  host.enterBuildingFloor(bIdx, floor, spot.x, spot.z);
  house.emitNoise(spot.x, spot.z, SHEETROPE3D.climbNoise);
  maybeCutOnClimb(house, ctx, bIdx);
  house.toast(`🧶 Leo dây thừng lên tầng ${floor + 1}.`);
  house.persist();
  return true;
}

/** Gắn 1 dây lên cửa sổ tầng trên: tốn 1 Dây thừng ga + 1 Đinh,
 *  cần Búa trong túi (đường Nail vanilla). */
function doAttachRope(host: SheetRopeInteractHost, ctx: InteractCtx, bIdx: number, floor: number): boolean {
  const house = ctx.house!;
  if (ctx.countItem(SHEETROPE3D.ropeItemId) < 1) { house.toast('🧶 Cần 1 Dây thừng ga trong túi để gắn! (Chế [C] từ 1 Vải)'); return true; }
  if (ctx.countItem(SHEETROPE3D.hammerItemId) < 1) { house.toast('🧶 Cần Búa trong túi để đóng đinh gắn dây!'); return true; }
  if (ctx.countItem(SHEETROPE3D.nailItemId) < 1) { house.toast('🧶 Cần 1 Đinh trong túi để gắn dây!'); return true; }
  if (!host.removeItem(SHEETROPE3D.ropeItemId, 1) || !host.removeItem(SHEETROPE3D.nailItemId, 1)) {
    house.toast('🧶 Không đủ đồ để gắn dây!');
    return true;
  }
  const ropes = host.ropes();
  const zone = host.zoneSlug();
  const att = ropeAt(ropes, zone, bIdx, floor);
  if (att) att.count += 1;
  else ropes.push({ zone, bIdx, floor, count: 1 });
  const now = ropeAt(ropes, zone, bIdx, floor)!;
  const need = ropesNeededForFloor(floor);
  house.toast(now.count >= need
    ? `🧶 Đã gắn dây thừng ga (đủ ${now.count}/${need} dây — bấm [E] để leo xuống đất).`
    : `🧶 Đã gắn dây thừng ga (${now.count}/${need} dây — cần thêm ${need - now.count} dây nữa mới leo xuống được).`);
  house.persist();
  return true;
}

/** Thu toàn bộ dây ở cửa sổ này về túi. */
function doTakeRopes(host: SheetRopeInteractHost, ctx: InteractCtx, bIdx: number, floor: number): boolean {
  const house = ctx.house!;
  const ropes = host.ropes();
  const idx = ropes.findIndex((r) => r.zone === host.zoneSlug() && r.bIdx === bIdx && r.floor === floor);
  if (idx < 0) return false;
  const count = ropes[idx].count;
  ropes.splice(idx, 1);
  host.addItem(SHEETROPE3D.ropeItemId, count);
  house.toast(`🧶 Đã thu ${count} dây thừng ga về túi.`);
  house.persist();
  return true;
}

/** Hành động [E] dây thừng — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã xử lý phím. */
export function trySheetRopeInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.sheetRope;
  const house = ctx.house;
  if (!host || !house || house.blocked()) return false;
  const near = house.nearestWindow();
  if (!near) return false;
  const action = resolveSheetRopeAction(ctx, near);
  if (!action) return false;
  switch (action.kind) {
    case 'climb-down': return doClimbDownRope(host, ctx, near.bIdx);
    case 'climb-up': return doClimbUpRope(host, ctx, near.bIdx, action.floor);
    case 'attach': return doAttachRope(host, ctx, near.bIdx, action.floor);
    case 'take': return doTakeRopes(host, ctx, near.bIdx, action.floor);
  }
}

/** Đăng ký entry 'sheet-rope' vào registry [E]. Priority 54, group
 *  'door', radius = tầm cửa sổ (2.5m) — ngay trước cửa sổ (55),
 *  sau cửa (50, band). */
export function registerSheetRopeInteracts(): void {
  registerInteract({
    id: 'sheet-rope', priority: 54, group: 'door', radius: BARRICADE3D.windowReach,
    find: (ctx) => {
      const host = ctx.sheetRope;
      const house = ctx.house;
      if (!host || !house || house.blocked()) return null;
      const near = house.nearestWindow();
      if (!near) return null;
      const action = resolveSheetRopeAction(ctx, near);
      if (!action) return null;
      return { id: `sheet-rope:${near.bIdx}:f${action.floor}:${action.kind}`, dist: near.dist, data: action };
    },
    prompt: (_t, ctx) => {
      const host = ctx.sheetRope;
      const house = ctx.house;
      if (!host || !house) return null;
      const near = house.nearestWindow();
      if (!near) return null;
      const action = resolveSheetRopeAction(ctx, near);
      return action ? sheetRopePrompt(action) : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { trySheetRopeInteract3D(ctx); },
  });
}

// --- Save fragment (S8) ------------------------------------------------------
// S8: field `sheetRopes` (dây đã gắn per-zone) sống ở đây, đăng ký ở
// boot trong main3d.ts (registerSheetRopeSave) — save cũ thiếu thì
// không có dây nào; dây gắn rồi sống qua đổi quận như xác/bẫy.
export interface SheetRopeSaveHost {
  ropes(): SheetRopeAttachment[];
  setRopes(r: SheetRopeAttachment[]): void;
}
export function registerSheetRopeSave(): void {
  registerSaveFragment({
    id: 'sheetRopes', keys: ['sheetRopes'], phase: 'main',
    save: (ctx: SaveCtx) => ({ sheetRopes: ctx.sheetRopes!.ropes() }),
    restore: (data, ctx) => {
      const h = ctx.sheetRopes!;
      if (Array.isArray(data.sheetRopes)) h.setRopes(mergeRopeSave([], data.sheetRopes, ctx.saveZone));
    },
  });
}
