// 3D street trash-bin loot (pure — no DOM, no three.js — so node
// checks can bundle it through scripts/check-entry.ts).
//
// Đợt 25 — thùng rác đường phố loot được (modal TB-1): vị trí thùng
// đã có sẵn từ đợt 21 shopsigns (planShopFrontProps: bins, cap 60/
// quận) nhưng thùng vẫn chỉ trang trí (grep 'trash' trong loot3d /
// interact3d = 0). Việc này nối thùng rác vào luật loot chung: key
// container theo thùng + entry [E] mới + tái dùng openContainerLoot
// với lootKind 'trash' (refill 7 ngày như tủ/cốp — cùng sổ
// lootedContainers/containerLoot, cùng save fragment 'loot', cùng
// modal loot + đường lấy đồ).
//
// Bảng loot rác sống trong loot3d.ts rollContainerLoot 'trash':
// đồ bỏ đi kiểu Zomboid (vải vụn, báo/tạp chí, đồ hộp, đinh/băng
// keo, giun/hạt giống...) — KHÔNG súng/katana/phụ tùng xe, KHÔNG
// đồ Tết. Cap riêng 10kg (containercap3d.ts — thùng nhỏ, chỉ
// chặn CẤT thêm, loot roll ra vẫn đọc được).
//
// Thùng rác nằm trong batched mesh b2-streetprops nên không click
// từng thùng qua mesh được — entry [E] tìm thùng gần nhất theo
// khoảng cách (như cốp xe), không thêm mesh (+0 draw call).
// Thùng ở vỉa hè, ngoài nhà nên không tranh band container/door
// (priority 72, sau cốp 71 — cùng họ đồ ngoài phố).
import { type ContainerLootState } from './loot3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { hashString32 } from './trunkloot3d';

/** Priority [E] của thùng rác: ngay sau cốp xe đỗ (trunkloot 71),
 *  trước trap 80 — cùng họ đồ ngoài phố. 72 trống (kiểm bằng grep
 *  priority: 70 vehicle, 71 trunkloot, 80 trap, không có entry nào
 *  ở 72-79). */
export const TRASHLOOT_PRIORITY = 72;
/** Tầm lục thùng rác (m, tính từ tâm thùng — thùng nhỏ ~0,6m nên
 *  đứng sát vỉa hè là trong tầm; thùng không va chạm nên người
 *  chơi đứng sát được). */
export const TRASHLOOT_REACH_M = 2.5;

/** Key loot của 1 thùng rác: zone + index thùng trong plan props
 *  mặt phố của quận (planShopFrontProps deterministic — cùng quận,
 *  cùng index là cùng thùng; key tag zone nên 2 quận không đụng
 *  nhau, như key tủ/cốp). */
export function trashKeyForBin(zone: string, index: number): string {
  return `${zone}:trash:${index}`;
}

/** RNG gieo theo (key thùng, ngày game) — mulberry32, cùng mẫu
 *  trunkRngForKey (đợt 22): cùng thùng + cùng ngày thì cùng dãy
 *  roll (mỗi thùng roll riêng); khác ngày thì dãy khác (refill
 *  roll khác lần đầu, như luật mùa của tủ). Mở lại cùng ngày thì
 *  cache loot chặn trước (openContainerLoot trả leftovers/waiting,
 *  không gọi rnd) nên seed không làm lộ roll. */
export function trashRngForKey(key: string, day: number): () => number {
  let s = hashString32(`${key}:${Math.floor(day)}`);
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Những gì logic thùng rác cần từ thế giới game — main3d bind 1
 *  lần ở boot (trashHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryTrashInteract3D mà không cần browser. */
export interface TrashInteractHost {
  /** Thùng rác gần nhất trong tầm (findNearestTrashBin ở main3d),
   *  null nếu không có (không thùng nào trong 2,5m). */
  nearestTrashBin(): { index: number; x: number; z: number; d: number } | null;
  /** Key loot của thùng rác (trashKeyForBin: zone + index trong plan). */
  trashKey(index: number): string;
  /** Số món còn thừa trong cache loot của thùng (chưa lấy hết). */
  trashLeftovers(key: string): number;
  /** Trạng thái hồi loot của thùng (fresh/waiting/due + số ngày còn). */
  trashLootState(key: string, day: number): { state: ContainerLootState; daysLeft: number };
  /** Mở modal loot thùng rác (openLootModal ở main3d, lootKind
   *  'trash', rng gieo theo thùng+ngày). */
  openTrash(key: string, label: string): void;
}

/** Hành động [E] của thùng rác — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã mở modal loot thùng
 *  rác; false khi không có thùng rác ở đây. */
export function tryTrashInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.trash;
  if (!host) return false;
  const bin = host.nearestTrashBin();
  if (!bin) return false;
  host.openTrash(host.trashKey(bin.index), '🗑️ Thùng rác');
  return true;
}

/** Đăng ký entry 'trashloot' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, ngay sau registerTrunkInteracts). Priority 72,
 *  radius 2.5, group 'placed' (cùng họ cốp xe đỗ) — KHÔNG vào band
 *  container/door (pickBandWinner chỉ biết door/container/crate/
 *  prop; một entry tieBreak lạ trong band sẽ thua luôn). Prompt hiện
 *  countdown hồi loot 7 ngày khi thùng trống (trừ khi còn đồ thừa),
 *  như prompt tủ/cốp. */
export function registerTrashInteracts(): void {
  registerInteract({
    id: 'trashloot', priority: TRASHLOOT_PRIORITY, group: 'placed', radius: TRASHLOOT_REACH_M,
    find: (ctx) => {
      const b = ctx.trash?.nearestTrashBin();
      if (!b) return null;
      return { id: `trashloot:${b.index}`, dist: b.d, data: b };
    },
    prompt: (_t, ctx) => {
      const host = ctx.trash;
      if (!host) return null;
      const bin = host.nearestTrashBin();
      if (!bin) return null;
      const key = host.trashKey(bin.index);
      const hasLeftovers = host.trashLeftovers(key) > 0;
      const st = host.trashLootState(key, ctx.day);
      return !hasLeftovers && st.state === 'waiting'
        ? `🗑️ Thùng rác (trống — loot hồi sau ${st.daysLeft} ngày)`
        : '🗑️ [E] Lục thùng rác';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryTrashInteract3D(ctx); },
  });
}
