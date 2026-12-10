// 3D parked-car trunk loot (pure — no DOM, no three.js — so node
// checks can bundle it through scripts/check-entry.ts).
//
// Đợt 22 — loot cốp xe đỗ (TB-1): bảng loot cốp đã có sẵn từ
// feat-carparts (loot3d.ts rollContainerLoot 'trunk': lốp dự phòng
// 15%, ắc-quy 10%, bugi 12%, má phanh 8%, bóng đèn 10%; cap 30kg
// containercap3d.ts), modal loot (modal-loot) đã có — nhưng xe đỗ
// vẫn chỉ trang trí (streetprops3d.ts:100-102). Việc này nối xe đỗ
// vào luật loot chung: key container theo xe + entry [E] mới +
// tái dùng openContainerLoot với lootKind 'trunk' (refill 7 ngày
// như tủ thường — cùng sổ lootedContainers/containerLoot, cùng
// save fragment 'loot', cùng modal loot + đường lấy đồ).
//
// Xe đỗ nằm trong batched mesh b2-streetprops nên không click từng
// xe qua mesh được — entry [E] tìm xe đỗ gần nhất theo khoảng cách
// (như interior props), không thêm mesh (+0 draw call).
// Chỉ loot cốp — KHÔNG lái xe đỗ (việc lớn riêng).
import { type ContainerLootState } from './loot3d';
import { registerInteract, type InteractCtx } from './interact3d';

/** Priority [E] của cốp xe đỗ: ngay sau xe lái được (vehicle 70),
 *  trước trap 80 — cùng họ xe. 71 trống (kiểm bằng grep priority:
 *  70 vehicle, 80 trap, không có entry nào ở 71-79). */
export const TRUNKLOOT_PRIORITY = 71;
/** Tầm lục cốp (m, tính từ tâm xe — xe dài 4,1m nên đứng ở đuôi xe
 *  vẫn trong tầm; xe không va chạm nên người chơi đứng sát được). */
export const TRUNKLOOT_REACH_M = 3.0;

/** Key loot của 1 cốp xe: zone + index xe trong plan xe đỗ của quận
 *  (planStreetDetails deterministic — cùng quận, cùng index là cùng
 *  xe; key tag zone nên 2 quận không đụng nhau, như key tủ). */
export function trunkKeyForCar(zone: string, index: number): string {
  return `${zone}:trunk:${index}`;
}

/** FNV-1a 32-bit hash của chuỗi (seed cho RNG cốp xe). */
export function hashString32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** RNG gieo theo (key cốp, ngày game) — mulberry32. Cùng xe + cùng
 *  ngày thì cùng dãy roll (mỗi xe roll riêng — key khác nhau nên
 *  dãy khác nhau, không xe nào giống xe nào do cấu trúc); khác ngày
 *  thì dãy khác (refill roll khác lần đầu, như luật mùa của tủ).
 *  Mở lại cùng ngày thì cache loot chặn trước (openContainerLoot
 *  trả leftovers/waiting, không gọi rnd) nên seed không làm lộ roll. */
export function trunkRngForKey(key: string, day: number): () => number {
  let s = hashString32(`${key}:${Math.floor(day)}`);
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Những gì logic cốp xe cần từ thế giới game — main3d bind 1 lần ở
 *  boot (trunkHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryTrunkInteract3D mà không cần browser. */
export interface TrunkInteractHost {
  /** Xe đỗ gần nhất trong tầm (findNearestParkedCar ở main3d),
   *  null nếu không có (không xe nào trong 3m, hoặc đang lái xe). */
  nearestParkedCar(): { index: number; x: number; z: number; d: number; color: number } | null;
  /** Key loot của cốp xe (trunkKeyForCar: zone + index trong plan). */
  trunkKey(index: number): string;
  /** Số món còn thừa trong cache loot của cốp (chưa lấy hết). */
  trunkLeftovers(key: string): number;
  /** Trạng thái hồi loot của cốp (fresh/waiting/due + số ngày còn). */
  trunkLootState(key: string, day: number): { state: ContainerLootState; daysLeft: number };
  /** Mở modal loot cốp (openLootModal ở main3d, lootKind 'trunk',
   *  rng gieo theo xe+ngày). */
  openTrunk(key: string, label: string): void;
}

/** Hành động [E] của cốp xe — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã mở modal loot cốp;
 *  false khi không có xe đỗ ở đây. */
export function tryTrunkInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.trunk;
  if (!host) return false;
  const car = host.nearestParkedCar();
  if (!car) return false;
  host.openTrunk(host.trunkKey(car.index), '🚗 Cốp xe đỗ');
  return true;
}

/** Đăng ký entry 'trunkloot' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, ngay sau registerVehicleInteracts). Priority 71,
 *  radius 3.0, group 'placed' (cùng họ xe lái được) — KHÔNG vào band
 *  container/door (pickBandWinner chỉ biết door/container/crate; một
 *  entry tieBreak lạ trong band sẽ thua luôn). Prompt hiện countdown
 *  hồi loot 7 ngày khi cốp trống (trừ khi còn đồ thừa), như prompt tủ. */
export function registerTrunkInteracts(): void {
  registerInteract({
    id: 'trunkloot', priority: TRUNKLOOT_PRIORITY, group: 'placed', radius: TRUNKLOOT_REACH_M,
    find: (ctx) => {
      const c = ctx.trunk?.nearestParkedCar();
      if (!c) return null;
      return { id: `trunkloot:${c.index}`, dist: c.d, data: c };
    },
    prompt: (_t, ctx) => {
      const host = ctx.trunk;
      if (!host) return null;
      const car = host.nearestParkedCar();
      if (!car) return null;
      const key = host.trunkKey(car.index);
      const hasLeftovers = host.trunkLeftovers(key) > 0;
      const st = host.trunkLootState(key, ctx.day);
      return !hasLeftovers && st.state === 'waiting'
        ? `🚗 Cốp xe đỗ (trống — loot hồi sau ${st.daysLeft} ngày)`
        : '🚗 [E] Lục cốp xe đỗ';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryTrunkInteract3D(ctx); },
  });
}
