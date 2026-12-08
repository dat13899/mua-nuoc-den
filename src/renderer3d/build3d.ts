// loop7-build — Xây dựng bền vững: tường gỗ per-zone + chắn cửa/cửa sổ sâu.
// Pure TypeScript (no three.js, no DOM) so node can unit-check it from
// scripts/check_build3d.mjs, like generator3d.ts / newgame3d.ts.
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { NOISE_RADIUS_3D } from './zombieAi3d';
import { WINDOWCLIMB3D, closestBoundaryPoint, windowClimbCut } from './pillar2_3d';
import { DOOR_REACH } from '../interior';
//
// PHẦN 1 — TƯỜNG GỖ PER-ZONE (fix bug thật, mẫu loop3-gen-vanish):
// tường đặt (fxMgr.walls) là live THREE object, bị clearAll() wipe
// mỗi loadZone — y hệt máy phát trước đợt 3. Save cũ lưu phẳng
// `walls: fxMgr.walls.map(...)` (không zone), restore cũng không lọc
// zone: đặt tường ở Hoàng Cầu, teleport sang Phố Cổ rồi quay lại thì
// tường biến mất, autosave 20s sau đó ghi đè save bằng danh sách
// trống (mất vĩnh viễn). Store plain-data này là source of truth:
// snapshot tường quận đang rời TRƯỚC clearAll(), đặt lại tường quận
// mới trên cả hai đường (portal/teleport + restore), save lưu mọi
// quận kèm `zone`; save cũ không `zone` thì thuộc quận của save.
// Chơi mới thì KHÔNG snapshot (xem prepareWallStoreForLoad trong
// newgame3d.ts) — dọn sạch như máy phát đợt 6.
//
// PHẦN 2 — CHẮN CỬA/CỬA SỔ SÂU (vanilla B41, thu gọn cho nhịp 3D):
// vanilla: mỗi ván chắn cần 1 Ván gỗ + 2 Đinh, phải có Búa trong
// túi (không cần Rìu — B41 dùng búa đóng ván), đóng ván là hành
// động Mộc (Carpentry) nên cho XP Mộc; tối đa 4 ván/cửa và 4 ván/
// cửa sổ trong vanilla — 3D thu gọn: cửa giữ 3 ván như cũ, cửa sổ
// 2 ván/nhà (3D không có vị trí cửa sổ riêng — zombie đập kính vốn
// đã trừu tượng theo tường nhà, xem zombieWallTarget — nên ván cửa
// sổ key theo nhà bIdx, không theo từng ô cửa sổ). Gỡ ván thu lại
// được ván, KHÔNG thu lại đinh (đã đóng gãy — vanilla cũng mất
// đinh khi gỡ ván). Đóng đinh vẫn gây tiếng động kéo zombie 20m
// (NOISE_RADIUS_3D.dismantle, như cũ).
// HP ván: 30 HP/ván, giữ nguyên số đợt 1 đã đặt cho ván chắn cửa
// trong zombieAi3d (ZAI.plankHp = 30, walker 10 dmg/cú → 3 cú vỡ
// 1 ván; cửa 100 HP). Ván cửa sổ dùng chung 30 HP đó.
// XP: +10 XP Chế tạo / Mộc mỗi ván — cùng thang XP sẵn có
// (xpForNextLevel(1) = 140; chế giáo +40, đuốc +30, băng gạc +25):
// vanilla cho XP Carpentry mỗi ván đóng, 3D lấy +10 cho vừa nhịp.

/** Số liệu chắn cửa/cửa sổ — vanilla B41, thu gọn cho 3D (xem trên). */
export const BARRICADE3D = {
  /** Tối đa ván trên 1 cửa (giữ như cũ; vanilla 4). */
  doorMaxPlanks: 3,
  /** Tối đa ván trên bộ cửa sổ 1 nhà (vanilla 4/cửa sổ; 3D trừu
   *  tượng theo nhà nên thu gọn còn 2). */
  windowMaxPlanks: 2,
  /** Đinh mỗi ván (vanilla B41: 2 đinh/ván). */
  nailsPerPlank: 2,
  /** XP Chế tạo / Mộc (Carpentry) mỗi ván đóng. */
  xpPerPlank: 10,
  /** HP mỗi ván — PHẢI bằng ZAI.plankHp trong zombieAi3d.ts (30). */
  plankHp: 30,
  /** Tầm đứng để đóng ván cửa sổ: đứng sát tường nhà (không phải
   *  cửa) trong tầm này thì [B] đóng ván cửa sổ. */
  windowReach: 2.5,
} as const;

/** Kết quả kiểm điều kiện đóng 1 ván: đủ thì ok, thiếu thì nêu
 *  đúng thứ thiếu (để prompt/HUD báo đúng, không báo chung chung). */
export type BarricadeMissing = 'plank' | 'nails' | 'hammer' | 'max';
export type BarricadeCheck =
  | { ok: true }
  | { ok: false; missing: BarricadeMissing };

/** Đủ điều kiện đóng thêm 1 ván không? Thứ tự kiểm: đủ ván rồi →
 *  hết ván → hết đinh → không có búa (báo đúng thứ thiếu đầu tiên). */
export function barricadeCheck(inv: { planks: number; nails: number; hammer: boolean }, cur: number, max: number): BarricadeCheck {
  if (cur >= max) return { ok: false, missing: 'max' };
  if (inv.planks < 1) return { ok: false, missing: 'plank' };
  if (inv.nails < BARRICADE3D.nailsPerPlank) return { ok: false, missing: 'nails' };
  if (!inv.hammer) return { ok: false, missing: 'hammer' };
  return { ok: true };
}

/** Vật nào thắng khi người chơi đứng gần cả cửa lẫn tủ: vật GẦN
 *  NHẤT thắng (cửa thắng khi ngang khoảng cách — cửa là lối thoát,
 *  ưu tiên hơn tủ khi đứng giữa hai vật). Dùng chung cho prompt
 *  lẫn handler [E] để hai bên không bao giờ lệch nhau (bẫy quen
 *  thuộc: đợt 6 prompt xẻ thịt đứng trước bẫy/thùng trong khi
 *  handler làm bẫy/thùng trước). */
export function nearestWins(doorDist: number, containerDist: number): 'door' | 'container' {
  return doorDist <= containerDist ? 'door' : 'container';
}

// --- Door / window [E] entries (S6a) ------------------------------------------
// S6a: entry 'door' + 'window-unboard' sống ở đây, đăng ký ở boot
// trong main3d.ts (registerDoorInteracts / registerWindowInteracts)
// — thay cho 2 entry inline trong registerAllInteracts() +
// tryDoorInteract() / tryWindowInteract() / tryClimbWindow() /
// barricadeHint() cũ ở main3d.ts. Logic giữ nguyên từng nhánh:
// gỡ ván (thu lại ván, mất đinh) / đóng-mở cửa / đập kính / leo
// qua kính vỡ / dọn mảnh kính (Shift+[E]) / nhường [E] cho cầu
// thang khi đứng ở cầu thang. Mọi thứ main3d sở hữu (interior,
// zombie AI, người chơi, túi đồ, toast, save...) đi qua
// HouseInteractHost gắn trên InteractCtx — module này vẫn thuần,
// không import main3d, không chạm DOM/THREE.

/** Những gì logic cửa/cửa sổ cần từ thế giới game — main3d bind
 *  1 lần ở boot (houseHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy tryDoorInteract3D / tryWindowInteract3D
 *  mà không cần browser. */
export interface HouseInteractHost {
  /** Chưa có map thì [E] cửa/cửa sổ không làm gì được. */
  blocked(): boolean;
  /** Cửa nhà gần nhất trong DOOR_REACH (findNearestDoor ở main3d). */
  nearestDoor(): { bIdx: number; dist: number } | null;
  /** Nhà có tường gần nhất trong BARRICADE3D.windowReach, trừ chỗ
   *  sát cửa (findNearestWindow ở main3d). */
  nearestWindow(): { bIdx: number; dist: number } | null;
  /** Cầu thang gần nhất (findNearestStairwell ở main3d) — cửa sổ
   *  không ván nhường [E] cho cầu thang khi đứng ở đó. */
  nearestStairwell(): { bIdx: number; d: number } | null;
  /** Số ván đang chắn cửa / cửa sổ của nhà bIdx. */
  doorBars(bIdx: number): number;
  windowBars(bIdx: number): number;
  /** Cửa đã bị đập vỡ / đang mở (interiorMgr). */
  doorBroken(bIdx: number): boolean;
  doorOpen(bIdx: number): boolean;
  /** Đặt số ván chắn cửa / cửa sổ (interiorMgr). */
  setDoorBars(bIdx: number, n: number): void;
  setWindowBars(bIdx: number, n: number): void;
  /** Đồng bộ số ván với zombie AI (đập cửa / đập kính). */
  setDoorPlanks(bIdx: number, n: number): void;
  setWindowPlanks(bIdx: number, n: number): void;
  /** Đóng/mở cửa (interiorMgr.openDoors). */
  setDoorOpen(bIdx: number, open: boolean): void;
  /** Vẽ lại cửa gần người chơi sau khi đổi trạng thái. */
  refreshDoors(): void;
  /** Tiếng động kéo zombie (zombieAi.emitNoise). */
  emitNoise(x: number, z: number, r: number): void;
  addItem(id: string, qty: number): boolean;
  toast(msg: string): void;
  /** Cập nhật HUD (không save). */
  syncHud(): void;
  /** Cập nhật HUD + autosave (sau hành động đổi state lâu dài). */
  persist(): void;
  /** Tên hiển thị của nhà (buildingDisplayName). */
  buildingName(bIdx: number): string;
  /** Đánh dấu tutorial đã qua bước n. */
  completeTut(n: number): void;
  /** Tiếng vung tay / mở cửa. */
  playSwing(): void;
  /** Tiếng đau khi bị kính cứa. */
  playHurt(): void;
  /** Kính cửa sổ nhà bIdx đã vỡ chưa (zombieAi). */
  windowSmashed(bIdx: number): boolean;
  /** Đánh dấu kính đã vỡ (zombieAi.applySmashedWindow). */
  smashWindow(bIdx: number): void;
  /** Người chơi đang đứng trong nhà bIdx (state.currentBuilding). */
  isInsideBuilding(bIdx: number): boolean;
  /** Đập kính làm hú báo động nhà nếu có (maybeTriggerHouseAlarm). */
  triggerAlarm(bIdx: number, x: number, z: number, why: string): void;
  /** Cộng phút game (advanceGameClock — dọn mảnh kính 5 phút). */
  advanceClock(minutes: number): void;
  /** Mảnh kính nhà bIdx đã dọn chưa / đánh dấu đã dọn. */
  shardsCleared(bIdx: number): boolean;
  clearShards(bIdx: number): void;
  /** Polygon nhà bIdx ([x, z][]) để tìm điểm leo qua cửa sổ. */
  buildingPoly(bIdx: number): [number, number][] | null;
  /** Điểm (x, z) có bị chặn với người chơi không (isPlayerBlocked). */
  isBlocked(x: number, z: number): boolean;
  /** Dịch người chơi (+ cập nhật rig) tới (x, z). */
  setPlayerPos(x: number, z: number): void;
  /** Vết xước khi leo kính vỡ cứa tay (addWound3d 'scratch'). */
  addScratchWound(part: 'armL' | 'armR'): void;
}

/** Hậu tố prompt [B] cho 1 chỗ chắn (cửa/cửa sổ): hiện rõ số ván +
 *  cần gì để đóng thêm — thiếu đinh/búa/ván thì báo ĐÚNG thứ thiếu,
 *  không báo chung chung (loop7-build). Pure: nhận countItem qua
 *  tham số để check node gọi được mà không cần túi đồ thật. */
export function barricadeHint3D(countItem: (id: string) => number, cur: number, max: number): string {
  if (cur >= max) return ` · Đủ ${max} ván`;
  const chk = barricadeCheck({ planks: countItem('plank'), nails: countItem('nails'), hammer: countItem('hammer') > 0 }, cur, max);
  if (chk.ok) return ` · [B] Đóng ván (1 Ván gỗ + 2 Đinh)`;
  if (chk.missing === 'plank') return ' · [B] Cần Ván gỗ';
  if (chk.missing === 'nails') return ` · [B] Cần ${BARRICADE3D.nailsPerPlank} Đinh`;
  return ' · [B] Cần Búa trong túi';
}

/** Hành động [E] trên cửa nhà gần nhất: gỡ 1 ván (thu lại ván,
 *  mất đinh) / đóng-mở cửa. Trả về true khi đã xử lý phím (kể cả
 *  chỉ báo cửa vỡ). Dùng chung cho entry registry và autotest. */
export function tryDoorInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.house;
  if (!host || host.blocked()) return false;
  const nearDoor = host.nearestDoor();
  if (!nearDoor) return false;
  if (host.doorBroken(nearDoor.bIdx)) {
    host.toast('🚪 Cửa đã bị đập vỡ nát, không đóng được!');
    return true;
  }
  const bars = host.doorBars(nearDoor.bIdx);
  if (bars > 0) {
    host.setDoorBars(nearDoor.bIdx, bars - 1);
    host.addItem('plank', 1);
    host.setDoorPlanks(nearDoor.bIdx, bars - 1);
    host.refreshDoors();
    host.emitNoise(ctx.px, ctx.pz, NOISE_RADIUS_3D.door);
    host.toast(`🪵 Gỡ 1 ván cửa (còn ${bars - 1}/${BARRICADE3D.doorMaxPlanks})`);
    host.syncHud();
    return true;
  }
  if (host.doorOpen(nearDoor.bIdx)) {
    host.setDoorOpen(nearDoor.bIdx, false);
    host.toast('🚪 Đã đóng cửa');
  } else {
    host.setDoorOpen(nearDoor.bIdx, true);
    host.completeTut(0);
    host.toast(`🚪 Đã mở cửa ${host.buildingName(nearDoor.bIdx)}`);
  }
  host.playSwing();
  // Sập cửa vang 15m (2D door) — zombie gần đó nghe thấy.
  host.emitNoise(ctx.px, ctx.pz, NOISE_RADIUS_3D.door);
  host.refreshDoors();
  return true;
}

/** Leo qua cửa sổ đã vỡ kính: dịch người chơi sang phía bên kia
 *  tường (trong ↔ ngoài), theo pháp tuyến biên nhà gần nhất. Chỉ
 *  leo ở tầng trệt. Trả về true khi đã leo (kể cả khi bị cứa tay). */
export function tryClimbWindow3D(host: HouseInteractHost, ctx: InteractCtx, bIdx: number, inside: boolean, shardsCleared: boolean): boolean {
  if (host.blocked() || ctx.floor !== 0) return false;
  const poly = host.buildingPoly(bIdx);
  if (!poly) return false;
  const pt = closestBoundaryPoint(poly, ctx.px, ctx.pz);
  const dir = inside ? 1 : -1;
  let spot: { x: number; z: number } | null = null;
  for (const depth of [1.2, 1.6, 2.0] as const) {
    const tx = pt.x + pt.nx * dir * depth, tz = pt.z + pt.nz * dir * depth;
    if (!host.isBlocked(tx, tz)) { spot = { x: tx, z: tz }; break; }
  }
  if (!spot) { host.toast('🪟 Bên kia cửa sổ bị chặn — không leo qua được!'); return true; }
  host.setPlayerPos(spot.x, spot.z);
  host.emitNoise(spot.x, spot.z, WINDOWCLIMB3D.climbNoise);
  if (!shardsCleared && windowClimbCut(Math.random, ctx.countItem(WINDOWCLIMB3D.glovesId) > 0)) {
    const part = Math.random() < 0.5 ? 'armL' : 'armR';
    host.addScratchWound(part);
    host.playHurt();
    host.toast('🩸 Kính vỡ cứa tay khi leo qua! (Vết xước — băng bó trong [H])');
  } else {
    host.toast(inside ? '🪟 Leo qua cửa sổ ra ngoài.' : '🪟 Leo qua cửa sổ vào nhà.');
  }
  host.persist();
  return true;
}

/** Hành động [E] trên cửa sổ nhà gần nhất: gỡ 1 ván cửa sổ (thu
 *  lại ván, mất đinh) / đập vỡ kính để leo vào / leo qua kính vỡ /
 *  dọn mảnh kính (Shift+[E]). Trả về true khi đã xử lý phím. Đứng
 *  sau cửa trong tryInteractE — prompt cũng xếp cửa sổ sau cửa,
 *  hai bên khớp nhau. */
export function tryWindowInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.house;
  if (!host || host.blocked()) return false;
  const near = host.nearestWindow();
  if (!near) return false;
  const bars = host.windowBars(near.bIdx);
  if (bars > 0) {
    host.setWindowBars(near.bIdx, bars - 1);
    host.addItem('plank', 1);
    host.setWindowPlanks(near.bIdx, bars - 1);
    host.emitNoise(ctx.px, ctx.pz, NOISE_RADIUS_3D.door);
    host.toast(`🪵 Gỡ 1 ván cửa sổ (còn ${bars - 1}/${BARRICADE3D.windowMaxPlanks})`);
    host.syncHud();
    return true;
  }
  const smashed = host.windowSmashed(near.bIdx);
  const inside = host.isInsideBuilding(near.bIdx);
  // loop12-pillar2: đứng ở cầu thang thì [E] thuộc về cầu thang (5c),
  // không đập kính / leo cửa sổ — prompt cũng xếp cầu thang trước cửa
  // sổ không ván nên hai bên khớp (bẫy multifloor: [E] ở cầu thang
  // trong nhà đập kính thay vì lên tầng). Gỡ ván (bars > 0) thì vẫn
  // thắng cầu thang như prompt (cửa sổ có ván xếp trước cầu thang).
  if (host.nearestStairwell()) return false;
  if (!smashed) {
    // Đập vỡ kính để leo vào/ra — chỉ khi đang trong nhà đó hoặc
    // đứng sát tường (<= 1,2m): đi dọc phố cách tường thì [E] không
    // được đập kính bừa (prompt cũng chỉ hiện trong 2 trường hợp này).
    if (!inside && near.dist >= WINDOWCLIMB3D.smashReach) return false;
    host.smashWindow(near.bIdx);
    host.emitNoise(ctx.px, ctx.pz, WINDOWCLIMB3D.smashNoise);
    host.toast('🪟 Đập vỡ kính cửa sổ! (tiếng vỡ vang 28m)');
    // Đột nhập bằng cách đập kính làm hú báo động nhà (nếu nhà có).
    host.triggerAlarm(near.bIdx, ctx.px, ctx.pz, 'đập vỡ kính');
    host.persist();
    return true;
  }
  // Kính đã vỡ: Shift+[E] = dọn mảnh kính (5 phút game, yên lặng),
  // [E] thường = leo qua (kính chưa dọn thì 35% cứa tay, trừ khi có
  // găng tay trong túi — item 'gloves' của A3, chưa có thì count = 0).
  const shardsCleared = host.shardsCleared(near.bIdx);
  if (ctx.shiftHeld && !shardsCleared) {
    host.advanceClock(WINDOWCLIMB3D.clearMinutes);
    host.clearShards(near.bIdx);
    host.toast('🧹 Đã dọn mảnh kính vỡ (5 phút) — giờ leo qua an toàn.');
    host.persist();
    return true;
  }
  return tryClimbWindow3D(host, ctx, near.bIdx, inside, shardsCleared);
}

/** Đăng ký entry 'door' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 50, radius DOOR_REACH, group 'door', tieBreak
 *  'nearest' — giữ nguyên band container/door (pickBandWinner
 *  trong interact3d.ts không đổi). */
export function registerDoorInteracts(): void {
  registerInteract({
    id: 'door', priority: 50, group: 'door', radius: DOOR_REACH, tieBreak: 'nearest',
    find: (ctx) => {
      const host = ctx.house;
      if (!host || host.blocked()) return null;
      const nearDoor = host.nearestDoor();
      if (!nearDoor) return null;
      return { id: `door:${nearDoor.bIdx}`, dist: nearDoor.dist, data: nearDoor };
    },
    prompt: (_t, ctx) => {
      const host = ctx.house;
      if (!host || host.blocked()) return null;
      const nearD = host.nearestDoor();
      if (!nearD) return null;
      // loop7-build: prompt cửa hiện số ván + cần gì để đóng thêm
      // (barricadeHint3D: thiếu đinh/búa/ván thì báo đúng thứ thiếu).
      const doorBars = host.doorBars(nearD.bIdx);
      return host.doorBroken(nearD.bIdx)
        ? '🚪 Cửa đã bị đập vỡ (không đóng được)'
        : doorBars > 0
          ? `🪵 [E] Gỡ ván (${doorBars}/${BARRICADE3D.doorMaxPlanks})${barricadeHint3D(ctx.countItem, doorBars, BARRICADE3D.doorMaxPlanks)}`
          : host.doorOpen(nearD.bIdx)
            ? `🚪 [E] Đóng cửa${barricadeHint3D(ctx.countItem, 0, BARRICADE3D.doorMaxPlanks)}`
            : `🚪 [E] Mở cửa vào nhà${barricadeHint3D(ctx.countItem, 0, BARRICADE3D.doorMaxPlanks)}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryDoorInteract3D(ctx); },
  });
}

/** Đăng ký entry 'window-unboard' vào registry [E] (gọi 1 lần ở
 *  boot trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 55, radius
 *  BARRICADE3D.windowReach, group 'door' — ngay sau cửa (cùng họ
 *  cửa), trước thu cần câu / xe. find() mã hóa đúng cây quyết
 *  định của tryWindowInteract3D: có ván thì gỡ (thắng cả cầu
 *  thang); không ván mà có cầu thang gần thì [E] thuộc về cầu
 *  thang; chưa vỡ thì chỉ đập khi đang trong nhà hoặc sát tường;
 *  đã vỡ thì Shift+[E] dọn mảnh, còn leo chỉ ở tầng trệt. */
export function registerWindowInteracts(): void {
  registerInteract({
    id: 'window-unboard', priority: 55, group: 'door', radius: BARRICADE3D.windowReach,
    find: (ctx) => {
      const host = ctx.house;
      if (!host || host.blocked()) return null;
      const near = host.nearestWindow();
      if (!near) return null;
      const bars = host.windowBars(near.bIdx);
      if (bars > 0) return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      // loop12-pillar2: đứng ở cầu thang thì [E] thuộc về cầu thang
      // (5c), không đập kính / leo cửa sổ — prompt cũng xếp cầu
      // thang trước cửa sổ không ván nên hai bên khớp (bẫy
      // multifloor: [E] ở cầu thang trong nhà đập kính thay vì lên
      // tầng). Gỡ ván (bars > 0) thì vẫn thắng cầu thang như prompt.
      if (host.nearestStairwell()) return null;
      const smashed = host.windowSmashed(near.bIdx);
      const inside = host.isInsideBuilding(near.bIdx);
      if (!smashed) {
        // Đập vỡ kính để leo vào/ra — chỉ khi đang trong nhà đó
        // hoặc đứng sát tường (<= 1,2m): đi dọc phố cách tường thì
        // [E] không được đập kính bừa (prompt cũng chỉ hiện trong
        // 2 trường hợp này).
        if (!inside && near.dist >= WINDOWCLIMB3D.smashReach) return null;
        return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      }
      // Kính đã vỡ: Shift+[E] = dọn mảnh kính (5 phút game, yên
      // lặng), [E] thường = leo qua (chỉ tầng trệt).
      if (ctx.shiftHeld && !host.shardsCleared(near.bIdx)) return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
      if (ctx.floor !== 0) return null;
      return { id: `window:${near.bIdx}`, dist: near.dist, data: near };
    },
    prompt: (_t, ctx) => {
      const host = ctx.house;
      if (!host || host.blocked()) return null;
      const nearW = host.nearestWindow();
      if (!nearW) return null;
      const windowBars = host.windowBars(nearW.bIdx);
      // loop12-pillar2: prompt cửa sổ cũng hiện khi kính đã vỡ (để
      // leo / dọn) hoặc khi đứng sát tường ngoài (<= 1,2m, để đập
      // kính leo vào) — không chỉ khi trong nhà / có ván như trước.
      const windowSmashed = host.windowSmashed(nearW.bIdx);
      const showWindowPrompt = host.isInsideBuilding(nearW.bIdx) || windowBars > 0 || windowSmashed || nearW.dist < WINDOWCLIMB3D.smashReach;
      if (!showWindowPrompt) return null;
      return windowBars > 0
        ? `🪟 [E] Gỡ ván cửa sổ (${windowBars}/${BARRICADE3D.windowMaxPlanks})${barricadeHint3D(ctx.countItem, windowBars, BARRICADE3D.windowMaxPlanks)}`
        : windowSmashed
          ? host.shardsCleared(nearW.bIdx)
            ? '🪟 [E] Leo qua cửa sổ (kính vỡ đã dọn — an toàn)'
            : `🪟 [E] Leo qua cửa sổ (kính vỡ — ${Math.round(WINDOWCLIMB3D.cutChance * 100)}% cứa tay, có Găng tay thì không) · [Shift+E] Dọn mảnh kính (${WINDOWCLIMB3D.clearMinutes} phút)`
          : (host.isInsideBuilding(nearW.bIdx) || nearW.dist < WINDOWCLIMB3D.smashReach)
            ? '🪟 [E] Đập vỡ kính để leo qua (tiếng vỡ vang 28m — nhà có báo động sẽ hú còi!)'
            : `🪟 [B] Đóng ván cửa sổ${barricadeHint3D(ctx.countItem, 0, BARRICADE3D.windowMaxPlanks)}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryWindowInteract3D(ctx); },
  });
}

// --- Per-zone placed-wall store (mẫu loop3-gen-vanish) ----------------------

/** One placed wall as plain save data. `zone` is the zone slug it
 *  was placed in; old saves omit it and the loader treats it as
 *  the save's zone (same convention as generators / campfires). */
export interface PlacedWallSave {
  x: number;
  z: number;
  yaw: number;
  zone: string;
}

/** Snapshot the live walls of one zone into the store, replacing
 *  that zone's stored entries. Returns the new store (the input
 *  array is not mutated). */
export function snapshotWallStore(
  store: PlacedWallSave[],
  zone: string,
  live: { x: number; z: number; yaw: number }[],
): PlacedWallSave[] {
  const kept = store.filter((w) => w.zone !== zone);
  for (const w of live) {
    kept.push({ x: +w.x.toFixed(1), z: +w.z.toFixed(1), yaw: +w.yaw.toFixed(2), zone });
  }
  return kept;
}

/** Walls stored for one zone — what loadZone re-places there. */
export function wallsForZone(store: PlacedWallSave[], zone: string): PlacedWallSave[] {
  return store.filter((w) => w.zone === zone);
}

/** Merge a save's wall list into the store. An entry already
 *  present (same zone, < 0.6 m away) keeps the store entry — a save
 *  is never fresher than the live snapshot taken when the player
 *  left the zone; missing entries are added, with old saves'
 *  zone-less entries belonging to the save's zone. Returns the new
 *  store (the input array is not mutated). */
export function mergeWallSave(
  store: PlacedWallSave[],
  list: unknown,
  fallbackZone: string,
): PlacedWallSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { x?: unknown; z?: unknown; yaw?: unknown; zone?: unknown }[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z) || !Number.isFinite(e.yaw)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((w) => w.zone === zone && Math.hypot(w.x - (e.x as number), w.z - (e.z as number)) < 0.6)) continue;
    out.push({ x: +(e.x as number).toFixed(1), z: +(e.z as number).toFixed(1), yaw: +(e.yaw as number).toFixed(2), zone });
  }
  return out;
}

// --- Per-zone barricade/door store (loop9-barricade-zone) ------------------
// GỐC BUG: ván chắn cửa (`interiorMgr.barricades`) + ván cửa sổ
// (`interiorMgr.windowBarricades`) + tiến độ đập dở/HP cửa
// (`zombieAi` doors/windows) + cửa mở/vỡ (`openDoors`/`brokenDoors`)
// đều key theo `bIdx` TRẦN, mà `bIdx` đổi theo map mỗi quận —
// `interiorMgr.reset(true)` + `zombieAi.resetDoors()` trong loadZone
// xóa sạch mỗi lần đổi quận, đường portal/teleport (restore === null)
// không khôi phục lại, còn autosave 20s sau đó ghi đè save bằng
// danh sách trống (mất vĩnh viễn — y hệt máy phát trước đợt 3).
// Store plain-data này là source of truth, mẫu loop3-gen-vanish như
// tường gỗ: một entry/nhà có BẤT KỲ trạng thái cửa/ván nào, tag zone;
// snapshot quận đang rời TRƯỚC clearAll(), đặt lại quận mới ở cuối
// loadZone trên CẢ hai đường, save lưu mọi quận vào field `barricades`
// (ghi đè 6 field bIdx trần cũ — xem mergeLegacyBarricadeSave để
// đọc save cũ). Chơi mới thì KHÔNG snapshot (prepareBarricadeStore-
// ForLoad trong newgame3d.ts) — dọn sạch như máy phát/tường đợt 6.
// Luật vanilla B41 KHÔNG đổi (xem BARRICADE3D): 1 ván = 1 Ván gỗ +
// 2 Đinh + Búa, +10 XP/ván, ván 30 HP, cửa 3 ván / cửa sổ 2 ván/nhà,
// gỡ ván thu lại ván mất đinh, zombie đập vỡ từng ván rồi mới tới
// kính/cửa (100 HP).
// loop10-smashed-windows: KÍNH VỠ cũng nằm trong entry này
// (`smashed`) — trước đó nó chỉ sống trong `smashedWindows` của
// zombieAi3d (Set bIdx trần, resetDoors() xóa sạch mỗi lần đổi
// quận) nên kính "lành lại" khi quay về, và bIdx trần của quận
// khác là nhà khác. Kính vỡ không sửa được (vanilla B41 không có
// sửa kính — chỉ dọn mảnh vỡ), nên chỉ có 2 chuyển đổi: lành → vỡ
// (zombie đập xong) và vỡ → hết (chơi mới / nhân vật chết).
// `doorHp` 100 = cửa nguyên; 0 = cửa vỡ (không đóng/ván lại được).
// `doorPlankHp` / `windowPlankHp` là HP của ván NGOÀI CÙNG đang bị
// đập dở (30 khi nguyên; 0 khi không còn ván) — zombie bào mòn từng
// ván một nên chỉ cần giữ HP ván hiện tại, không cần mảng HP/ván.

/** One building's barricade/door state as plain save data. `zone`
 *  is the zone slug it was placed in; an entry with no planks, a
 *  full-HP closed door, no window planks and unbroken glass carries
 *  no state and is never stored. `smashed` (loop10) is the window
 *  glass: true once a zombie has smashed through it (after the
 *  planks, vanilla B41 order) — it survives zone changes like the
 *  planks, and an old save without the field loads as unbroken. */
export interface BarricadeSave {
  zone: string;
  bIdx: number;
  doorPlanks: number;
  doorPlankHp: number;
  doorHp: number;
  open: boolean;
  windowPlanks: number;
  windowPlankHp: number;
  smashed: boolean;
  /** loop12-pillar2: mảnh kính đã dọn chưa (chỉ có nghĩa khi smashed).
   *  Optional — save cũ không có thì mặc định chưa dọn. */
  shardsCleared?: boolean;
}

/** Live barricade/door state of one building (same fields as
 *  BarricadeSave minus the zone — the snapshot stamps the zone of
 *  the zone being left, like snapshotWallStore). */
export type BarricadeLive = Omit<BarricadeSave, 'zone'>;

/** HP cửa nguyên — PHẢI bằng ZAI.doorHp trong zombieAi3d.ts (100);
 *  check_build3d.mjs assert khớp số này. */
export const DOOR_HP_FULL = 100;

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.floor(v)));
}

/** Normalise one entry; returns null when it carries no state (no
 *  planks, full-HP closed door, no window planks, unbroken glass)
 *  or the bIdx is invalid. Out-of-range numbers are clamped to the
 *  vanilla caps instead of dropping the entry. A smashed-only
 *  entry (glass broken, everything else intact) IS state — it must
 *  survive the snapshot, or the glass "heals" on zone change. */
function normalizeBarricadeEntry(
  zone: string,
  bIdx: number,
  p: {
    doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown;
    open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown;
    smashed?: unknown; shardsCleared?: unknown;
  },
): BarricadeSave | null {
  if (!Number.isFinite(bIdx) || (bIdx as number) < 0) return null;
  const doorPlanks = Number.isFinite(p.doorPlanks)
    ? clampInt(p.doorPlanks as number, 0, BARRICADE3D.doorMaxPlanks) : 0;
  const windowPlanks = Number.isFinite(p.windowPlanks)
    ? clampInt(p.windowPlanks as number, 0, BARRICADE3D.windowMaxPlanks) : 0;
  const doorHp = Number.isFinite(p.doorHp)
    ? clampInt(p.doorHp as number, 0, DOOR_HP_FULL) : DOOR_HP_FULL;
  const doorPlankHp = doorPlanks > 0
    ? (Number.isFinite(p.doorPlankHp) ? clampInt(p.doorPlankHp as number, 0, BARRICADE3D.plankHp) : BARRICADE3D.plankHp)
    : 0;
  const windowPlankHp = windowPlanks > 0
    ? (Number.isFinite(p.windowPlankHp) ? clampInt(p.windowPlankHp as number, 0, BARRICADE3D.plankHp) : BARRICADE3D.plankHp)
    : 0;
  const open = p.open === true || doorHp <= 0;
  // loop10: save cũ / entry cũ không có field này → kính lành
  // (mặc định false, không bump version save v5).
  const smashed = p.smashed === true;
  // loop12-pillar2: mảnh kính đã dọn (save cũ thiếu -> chưa dọn);
  // entry chỉ có shardsCleared mà kính lành thì không phải state.
  const shardsCleared = p.shardsCleared === true;
  if (doorPlanks === 0 && windowPlanks === 0 && doorHp >= DOOR_HP_FULL && !open && !smashed) return null;
  return { zone, bIdx: Math.floor(bIdx as number), doorPlanks, doorPlankHp, doorHp, open, windowPlanks, windowPlankHp, smashed, ...(shardsCleared ? { shardsCleared: true } : {}) };
}

/** Snapshot the live barricades of one zone into the store,
 *  replacing that zone's stored entries. Returns the new store (the
 *  input array is not mutated). */
export function snapshotBarricadeStore(
  store: BarricadeSave[],
  zone: string,
  live: BarricadeLive[],
): BarricadeSave[] {
  const kept = store.filter((b) => b.zone !== zone);
  for (const e of live) {
    const n = normalizeBarricadeEntry(zone, e.bIdx, e);
    if (n) kept.push(n);
  }
  return kept;
}

/** Barricade/door entries stored for one zone — what loadZone
 *  re-applies there. */
export function barricadesForZone(store: BarricadeSave[], zone: string): BarricadeSave[] {
  return store.filter((b) => b.zone === zone);
}

/** Merge a save's NEW-format barricade list (BarricadeSave objects
 *  with `zone` + `bIdx`) into the store. An entry already present
 *  (same zone + bIdx) keeps the store entry — a save is never
 *  fresher than the live snapshot taken when the player left the
 *  zone. Old-format `[bIdx, planks]` arrays are skipped here — they
 *  belong to mergeLegacyBarricadeSave. Returns the new store (the
 *  input array is not mutated). */
export function mergeBarricadeSave(
  store: BarricadeSave[],
  list: unknown,
  fallbackZone: string,
): BarricadeSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { bIdx?: unknown; zone?: unknown; doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown; open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown; smashed?: unknown; shardsCleared?: unknown }[]) {
    if (!e || Array.isArray(e) || !Number.isFinite(e.bIdx)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((b) => b.zone === zone && b.bIdx === (e.bIdx as number))) continue;
    const n = normalizeBarricadeEntry(zone, e.bIdx as number, e);
    if (n) out.push(n);
  }
  return out;
}

/** Fold a PRE-loop9 save's six bare-bIdx barricade fields into the
 *  per-zone store for the save's zone (`restore` is the whole save
 *  object): `barricades` [[bIdx, planks]], `windowBarricades`
 *  [[bIdx, planks]], `doorDamage` [[bIdx, planks, plankHp, doorHp]],
 *  `windowDamage` [[bIdx, planks, plankHp]], `openDoors` [bIdx],
 *  `brokenDoors` [bIdx]. `doorDamage` wins over the plain `barricades`
 *  pairs where both exist (it carries the partial-bang HP); a broken
 *  door loads as doorHp 0 + open (a smashed door stands open, as
 *  handleZombieAiEvent records it). New saves write none of these
 *  fields, so this is a no-op for them. Entries already in the store
 *  (same zone + bIdx) are kept — the live snapshot is fresher.
 *  loop10: no legacy field ever recorded smashed glass, so legacy
 *  entries load with `smashed: false` (glass intact by default) —
 *  the same no-bump rule as every other optional field.
 *  Returns the new store (the input array is not mutated). */
export function mergeLegacyBarricadeSave(
  store: BarricadeSave[],
  legacy: Record<string, unknown>,
  fallbackZone: string,
): BarricadeSave[] {
  const partial = new Map<number, {
    doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown;
    open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown;
  }>();
  const at = (bIdx: unknown): { doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown; open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown } | null => {
    const n = Number(bIdx);
    if (!Number.isFinite(n) || n < 0) return null;
    let p = partial.get(Math.floor(n));
    if (!p) { p = {}; partial.set(Math.floor(n), p); }
    return p;
  };
  if (Array.isArray(legacy.barricades)) {
    for (const e of legacy.barricades as unknown[]) {
      if (!Array.isArray(e) || e.length < 2) continue;
      const p = at(e[0]);
      if (p) p.doorPlanks = Number(e[1]);
    }
  }
  if (Array.isArray(legacy.doorDamage)) {
    for (const e of legacy.doorDamage as unknown[]) {
      if (!Array.isArray(e) || e.length < 4) continue;
      const p = at(e[0]);
      if (!p) continue;
      p.doorPlanks = Number(e[1]);
      p.doorPlankHp = Number(e[2]);
      p.doorHp = Number(e[3]);
    }
  }
  if (Array.isArray(legacy.windowBarricades)) {
    for (const e of legacy.windowBarricades as unknown[]) {
      if (!Array.isArray(e) || e.length < 2) continue;
      const p = at(e[0]);
      if (p) p.windowPlanks = Number(e[1]);
    }
  }
  if (Array.isArray(legacy.windowDamage)) {
    for (const e of legacy.windowDamage as unknown[]) {
      if (!Array.isArray(e) || e.length < 3) continue;
      const p = at(e[0]);
      if (!p) continue;
      p.windowPlanks = Number(e[1]);
      p.windowPlankHp = Number(e[2]);
    }
  }
  if (Array.isArray(legacy.openDoors)) {
    for (const id of legacy.openDoors as unknown[]) {
      const p = at(id);
      if (p) p.open = true;
    }
  }
  if (Array.isArray(legacy.brokenDoors)) {
    for (const id of legacy.brokenDoors as unknown[]) {
      const p = at(id);
      if (p) { p.doorHp = 0; p.open = true; }
    }
  }
  const out = [...store];
  for (const [bIdx, p] of partial) {
    if (out.some((b) => b.zone === fallbackZone && b.bIdx === bIdx)) continue;
    const n = normalizeBarricadeEntry(fallbackZone, bIdx, p);
    if (n) out.push(n);
  }
  return out;
}

// --- Save fragments (S8) ----------------------------------------------------
// S8: field `walls` + `barricades` sống ở đây, đăng ký ở boot trong
// main3d.ts (registerWallSave / registerBarricadeSave) — thay cho payload inline trong
// saveGame + khối restore trong loadZone. Save snapshot live state
// vào store trước (mẫu loop3-gen-vanish); restore merge vào store
// rồi loadZone đặt lại thực sự ở cuối hàm cho quận đang vào (cả hai
// đường restore / null-restore, như máy phát đợt 3).
export interface WallSaveHost {
  store(): PlacedWallSave[];
  setStore(s: PlacedWallSave[]): void;
  /** Tường gỗ đang dựng trong quận hiện tại. */
  live(): { x: number; z: number; yaw: number }[];
}
export interface BarricadeSaveHost {
  store(): BarricadeSave[];
  setStore(s: BarricadeSave[]): void;
  /** Ván chắn/cửa/cửa sổ live trong quận hiện tại. */
  live(): BarricadeLive[];
}
// S8: hai fragment tách riêng để main3d giữ đúng thứ tự restore cũ
// (barricades trước walls — xem loadZone cũ).
export function registerWallSave(): void {
  registerSaveFragment({
    id: 'walls', keys: ['walls'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.walls!;
      h.setStore(snapshotWallStore(h.store(), ctx.zoneSlug, h.live()));
      return { walls: h.store().map((w) => ({ x: w.x, z: w.z, yaw: w.yaw, zone: w.zone })) };
    },
    restore: (data, ctx) => {
      const h = ctx.walls!;
      h.setStore(mergeWallSave(h.store(), data.walls, ctx.saveZone));
    },
  });
}
export function registerBarricadeSave(): void {
  registerSaveFragment({
    id: 'barricades', keys: ['barricades'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.barricades!;
      h.setStore(snapshotBarricadeStore(h.store(), ctx.zoneSlug, h.live()));
      return { barricades: h.store() };
    },
    restore: (data, ctx) => {
      const h = ctx.barricades!;
      let s = mergeBarricadeSave(h.store(), data.barricades, ctx.saveZone);
      // Save cũ giữ 6 field bIdx trần — gộp hết vào cùng store theo
      // quận của save (no-op với save mới, không ghi các field này).
      s = mergeLegacyBarricadeSave(s, data, ctx.saveZone);
      h.setStore(s);
    },
  });
}
