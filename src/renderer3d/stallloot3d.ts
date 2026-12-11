// 3D street food-stall loot (pure — no DOM, no three.js — so node
// checks can bundle it through scripts/check-entry.ts).
//
// Đợt 27 — sạp hàng rong loot được (modal TB-1): vị trí sạp đã có
// sẵn từ đợt 21 shopsigns (planShopFrontProps: stalls, cap 120/
// quận — chỉ trước quán ăn/tạp hóa PHỞ/BÁNH MÌ/TẠP HÓA/CƠM) nhưng
// sạp vẫn chỉ trang trí (grep 'stall' trong loot3d / interact3d /
// trashloot3d = 0). Việc này nối sạp vào luật loot chung: key
// container theo sạp + entry [E] mới + tái dùng openContainerLoot
// với lootKind 'stall' (refill 7 ngày như tủ/cốp/thùng — cùng sổ
// lootedContainers/containerLoot, cùng save fragment 'loot', cùng
// modal loot + đường lấy đồ).
//
// Bảng loot sạp sống trong loot3d.ts rollContainerLoot 'stall':
// đồ ăn thừa kiểu Zomboid (bánh mì, đồ hộp, phở khô, nước, gạo/mì,
// cà-phê, bia...) — toàn item có sẵn trong catalog, KHÔNG súng/
// katana/phụ tùng xe, KHÔNG đồ Tết, KHÔNG hạt giống/giun (nhánh
// early return trước khối seed). Cap riêng 15kg (containercap3d.ts
// — sạp to hơn thùng rác 10kg, nhỏ hơn cốp 30kg; chỉ chặn CẤT
// thêm, loot roll ra vẫn đọc được).
//
// Sạp nằm trong batched mesh b2-streetprops nên không click từng
// sạp qua mesh được — entry [E] tìm sạp gần nhất theo khoảng cách
// (như thùng rác), không thêm mesh (+0 draw call).
// Sạp ở vỉa hè, ngoài nhà nên không tranh band container/door
// (priority 73, sau thùng rác 72 — cùng họ đồ ngoài phố).
import { type ContainerLootState } from './loot3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { hashString32 } from './trunkloot3d';

/** Priority [E] của sạp hàng rong: ngay sau thùng rác (trashloot
 *  72), trước trap 80 — cùng họ đồ ngoài phố. 73 trống (kiểm bằng
 *  grep priority: 70 vehicle, 71 trunkloot, 72 trashloot, 80 trap,
 *  không có entry nào ở 73-79). */
export const STALLLOOT_PRIORITY = 73;
/** Tầm lục sạp (m, tính từ tâm sạp — sạp rộng ~2m nên đứng sát
 *  vỉa hè là trong tầm; sạp không va chạm nên người chơi đứng sát
 *  được). */
export const STALLLOOT_REACH_M = 2.5;

/** Key loot của 1 sạp hàng rong: zone + index sạp trong plan props
 *  mặt phố của quận (planShopFrontProps deterministic — cùng quận,
 *  cùng index là cùng sạp; key tag zone nên 2 quận không đụng
 *  nhau, như key tủ/cốp/thùng). */
export function stallKeyForStall(zone: string, index: number): string {
  return `${zone}:stall:${index}`;
}

/** RNG gieo theo (key sạp, ngày game) — mulberry32, cùng mẫu
 *  trashRngForKey (đợt 25): cùng sạp + cùng ngày thì cùng dãy
 *  roll (mỗi sạp roll riêng); khác ngày thì dãy khác (refill roll
 *  khác lần đầu, như luật mùa của tủ). Mở lại cùng ngày thì cache
 *  loot chặn trước (openContainerLoot trả leftovers/waiting, không
 *  gọi rnd) nên seed không làm lộ roll. */
export function stallRngForKey(key: string, day: number): () => number {
  let s = hashString32(`${key}:${Math.floor(day)}`);
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Những gì logic sạp cần từ thế giới game — main3d bind 1 lần ở
 *  boot (stallHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryStallInteract3D mà không cần browser. */
export interface StallInteractHost {
  /** Sạp hàng rong gần nhất trong tầm (findNearestStall ở main3d),
   *  null nếu không có (không sạp nào trong 2,5m). */
  nearestStall(): { index: number; x: number; z: number; d: number } | null;
  /** Key loot của sạp (stallKeyForStall: zone + index trong plan). */
  stallKey(index: number): string;
  /** Số món còn thừa trong cache loot của sạp (chưa lấy hết). */
  stallLeftovers(key: string): number;
  /** Trạng thái hồi loot của sạp (fresh/waiting/due + số ngày còn). */
  stallLootState(key: string, day: number): { state: ContainerLootState; daysLeft: number };
  /** Mở modal loot sạp (openLootModal ở main3d, lootKind 'stall',
   *  rng gieo theo sạp+ngày). */
  openStall(key: string, label: string): void;
}

/** Hành động [E] của sạp — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã mở modal loot sạp;
 *  false khi không có sạp ở đây. */
export function tryStallInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.stall;
  if (!host) return false;
  const stall = host.nearestStall();
  if (!stall) return false;
  host.openStall(host.stallKey(stall.index), '🛒 Sạp hàng rong');
  return true;
}

/** Đăng ký entry 'stallloot' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, ngay sau registerTrashInteracts). Priority 73,
 *  radius 2.5, group 'placed' (cùng họ thùng rác) — KHÔNG vào band
 *  container/door (pickBandWinner chỉ biết door/container/crate/
 *  prop; một entry tieBreak lạ trong band sẽ thua luôn). Prompt hiện
 *  countdown hồi loot 7 ngày khi sạp trống (trừ khi còn đồ thừa),
 *  như prompt tủ/cốp/thùng. */
export function registerStallInteracts(): void {
  registerInteract({
    id: 'stallloot', priority: STALLLOOT_PRIORITY, group: 'placed', radius: STALLLOOT_REACH_M,
    find: (ctx) => {
      const s = ctx.stall?.nearestStall();
      if (!s) return null;
      return { id: `stallloot:${s.index}`, dist: s.d, data: s };
    },
    prompt: (_t, ctx) => {
      const host = ctx.stall;
      if (!host) return null;
      const stall = host.nearestStall();
      if (!stall) return null;
      const key = host.stallKey(stall.index);
      const hasLeftovers = host.stallLeftovers(key) > 0;
      const st = host.stallLootState(key, ctx.day);
      return !hasLeftovers && st.state === 'waiting'
        ? `🛒 Sạp hàng rong (trống — loot hồi sau ${st.daysLeft} ngày)`
        : '🛒 [E] Lục sạp hàng rong';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryStallInteract3D(ctx); },
  });
}
