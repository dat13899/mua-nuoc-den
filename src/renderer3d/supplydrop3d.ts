// Đợt 5 loop5-supplydrop — Thả hàng tiếp tế bằng trực thăng (3D).
// Ý TƯỞNG MỚI, chưa có trong Zomboid vanilla lẫn game 2D: trực thăng
// cứu hộ (đợt 2 loop2-radio: bay 30s, ồn 130m, lịch hash theo ngày)
// có ~50% thả 1 thùng tiếp tế xuống 1 điểm trống trong quận hiện
// tại. Đài Knox cảnh báo trước 1 ngày, thùng rơi gây ồn kéo zombie
// tới điểm thả — lấy hàng phải nhanh.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_supplydrop3d.mjs. Visual (thùng + cột khói) và
// wiring [E]/map/save nằm ở main3d.ts; lịch thả + tin radio nằm ở
// radio3d.ts (supplyDropWillHappen — cùng hash ngày với lịch trực
// thăng nên đài biết trước); nội dung thùng nằm ở loot3d.ts
// (rollSupplyDropLoot — luôn có đạn/thuốc/đồ hộp/pin, huyết thanh 5%).
import { supplyDropWillHappen } from './radio3d';
import { rollSupplyDropLoot, type LootStack } from './loot3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export { supplyDropWillHappen };

export const SUPPLYDROP3D = {
  /** Trong các ngày có trực thăng, tỉ lệ có thả hàng. */
  dropChance: 0.5,
  /** Tầm bấm [E] mở thùng (như tủ trong nhà / hầm trú: 4,5m). */
  interactReach: 4.5,
  /** Tiếng thùng rơi + trực thăng quần thảo kéo zombie về điểm thả. */
  dropNoiseRadius: 90,
  /** Tối đa thùng CHƯA MỞ mỗi quận — tránh rải thùng khắp map khi
   *  người chơi cứ bỏ qua không nhặt (thùng cũ vẫn ở đó chờ). */
  maxUnopenedPerZone: 3,
  /** Số lần thử tìm điểm trống trước khi bỏ đợt thả này. */
  spotTries: 40,
  /** Vòng rơi quanh người chơi: đủ gần để chạy tới lấy, đủ xa để
   *  không rơi trúng đầu (và để zombie có đường kéo tới). */
  spotMinDist: 60,
  spotMaxDist: 160,
  /** Cột khói cao bao nhiêu mét (nhìn được từ xa, cả khi chưa mở map). */
  smokeHeight: 18,
  /** Huyết thanh trong thùng (định nghĩa lại ở rollSupplyDropLoot). */
  serumChance: 0.05,
} as const;

/** Item huyết thanh Knox — main3d.ts merge bằng
 *  `Object.assign(ITEMS, SUPPLYDROP_ITEMS)` ngay sau RADIO_ITEMS
 *  (không sửa literal ITEMS). kind 'med' để useInventoryItem xử lý
 *  như thuốc: tiêm khi đang nhiễm Knox thì khỏi + đếm 1/3 liều
 *  thắng (như hầm trú cho +1), chưa nhiễm thì giữ lại, không tốn. */
export const SUPPLYDROP_ITEMS: Record<string, {
  id: string; name: string; weight: number; kind: 'med'; desc: string;
}> = {
  knox_serum: {
    id: 'knox_serum', name: '💉 Huyết thanh Knox', weight: 0.3, kind: 'med',
    desc: 'Tiêm để chữa nhiễm Knox ngay (mở panel Sức khỏe [H] không dùng được — dùng trong túi [I]). Chữa khỏi + tính 1/3 liều cứu Hà Nội.',
  },
};

/** Một thùng tiếp tế đã thả — plain data, lưu save field
 *  `supplyDrops` (mẫu gen-vanish đợt 3: per-zone, sống qua
 *  teleport/đổi quận; save cũ không có field thì không thùng nào).
 *  `loot` là đồ còn lại trong thùng (mở modal lấy từng món sẽ trừ
 *  dần khỏi mảng này — cùng tham chiếu với containerLootCache nên
 *  đóng modal giữa chừng cũng không hồi đồ); thùng đã mở thì
 *  `opened=true, loot=[]` và KHÔNG BAO GIỜ hồi lại. */
export interface SupplyDropCrate {
  id: number;
  x: number;
  z: number;
  zone: string;
  /** Ngày game thả thùng (để debug / log). */
  day: number;
  /** Tên khu vực hiển thị: "Đường <tên phố>, <tên quận>". */
  area: string;
  loot: LootStack[];
  opened: boolean;
}

export function newSupplyDropCrate(
  id: number, x: number, z: number, zone: string, day: number, area: string,
  rnd: () => number = Math.random,
): SupplyDropCrate {
  return {
    id, x: +x.toFixed(1), z: +z.toFixed(1), zone, day, area,
    loot: rollSupplyDropLoot(rnd), opened: false,
  };
}

/** Thùng chưa mở trong 1 quận (chỉ những thùng này mới hiện dấu map
 *  + cột khói + prompt [E]). */
export function cratesForZone(store: SupplyDropCrate[], zone: string): SupplyDropCrate[] {
  return store.filter((c) => c.zone === zone && !c.opened);
}

/** Số thùng chưa mở trong 1 quận (để chặn thả thêm khi đã đủ 3). */
export function unopenedCountForZone(store: SupplyDropCrate[], zone: string): number {
  return cratesForZone(store, zone).length;
}

/** Thùng chưa mở gần nhất trong tầm `maxD` (mặc định tầm [E]). */
export function nearestUnopenedCrate(
  store: SupplyDropCrate[], zone: string,
  x: number, z: number, maxD: number = SUPPLYDROP3D.interactReach,
): SupplyDropCrate | null {
  let best: SupplyDropCrate | null = null, bd = maxD;
  for (const c of store) {
    if (c.zone !== zone || c.opened) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Mở thùng: trả đồ còn lại, đánh dấu đã mở, xóa sạch loot — mở
 *  lần 2 trả [] (không hồi đồ). Loot trả về là BẢN SAO để caller
 *  không sửa được kho thùng. */
export function openSupplyDrop(crate: SupplyDropCrate): LootStack[] {
  if (crate.opened) return [];
  const loot = crate.loot.map((s) => ({ ...s }));
  crate.opened = true;
  crate.loot = [];
  return loot;
}

/** Tên khu vực hiển thị cho toast/radio: phố gần nhất + tên quận. */
export function dropAreaName(street: string, zoneName: string): string {
  const s = (street || '').trim();
  if (!s || s === 'Phố nội đô Hà Nội') return zoneName;
  return `${s}, ${zoneName}`;
}

// --- Chọn điểm thả ---------------------------------------------------------
/** World adapter tối thiểu để chọn điểm trống (main3d truyền map thật:
 *  roads = map.roads, isWater = insideAnyWater, isInsideBuilding =
 *  hitBuildingFast). */
export interface DropSpotWorld {
  roads: { pts: [number, number][] }[];
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
}

/** Một điểm có thả được không: không trong nhà, không dưới nước. */
export function isValidDropSpot(world: DropSpotWorld, x: number, z: number): boolean {
  return !world.isWater(x, z) && !world.isInsideBuilding(x, z);
}

/** Chọn điểm thả: lấy 1 điểm ngẫu nhiên trên 1 đường ngẫu nhiên
 *  (đường/công viên là đất trống đi được — nhà và nước đã loại bằng
 *  isValidDropSpot), jitter ±6m, ưu tiên vòng 60–160m quanh người
 *  chơi (25 lần thử đầu bắt buộc trong vòng), sau đó nới ra 20–250m.
 *  Trả null khi hết 40 lần thử không có điểm trống (map toàn
 *  nhà/nước) — đợt thả đó bỏ, không rơi thùng vào trong nhà. */
export function pickSupplyDropSpot(
  rnd: () => number,
  world: DropSpotWorld,
  playerX: number, playerZ: number,
): { x: number; z: number } | null {
  if (world.roads.length === 0) return null;
  for (let t = 0; t < SUPPLYDROP3D.spotTries; t++) {
    const road = world.roads[Math.floor(rnd() * world.roads.length)];
    if (!road || road.pts.length === 0) continue;
    const pt = road.pts[Math.floor(rnd() * road.pts.length)];
    const x = pt[0] + (rnd() * 2 - 1) * 6;
    const z = pt[1] + (rnd() * 2 - 1) * 6;
    const d = Math.hypot(x - playerX, z - playerZ);
    const strict = t < 25;
    if (strict && (d < SUPPLYDROP3D.spotMinDist || d > SUPPLYDROP3D.spotMaxDist)) continue;
    if (!strict && (d < 20 || d > 250)) continue;
    if (!isValidDropSpot(world, x, z)) continue;
    return { x: +x.toFixed(1), z: +z.toFixed(1) };
  }
  return null;
}

// --- Save / load (mẫu mergeGeneratorSave) ----------------------------------
/** Merge danh sách thùng từ save vào store. Thùng đã có (cùng zone,
 *  < 0,6m) giữ nguyên bản store — save không bao giờ "hồi" thùng đã
 *  mở: entry đã mở trong store giữ opened=true, loot=[]; entry đã
 *  mở trong save cũng được giữ nguyên như vậy. Save cũ không có
 *  field `supplyDrops` -> store không đổi (không thùng nào). */
export function mergeSupplyDropSave(
  store: SupplyDropCrate[],
  list: unknown,
  fallbackZone: string,
): SupplyDropCrate[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<SupplyDropCrate>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((c) => c.zone === zone && Math.hypot(c.x - (e.x as number), c.z - (e.z as number)) < 0.6)) continue;
    const loot = Array.isArray(e.loot)
      ? (e.loot as Partial<LootStack>[]).filter((s): s is LootStack =>
          !!s && typeof s.id === 'string' && typeof s.qty === 'number' && Number.isFinite(s.qty) && s.qty > 0)
          .map((s) => ({ id: s.id, qty: Math.floor(s.qty) }))
      : [];
    out.push({
      id: typeof e.id === 'number' && Number.isFinite(e.id) ? Math.floor(e.id) : 0,
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      zone,
      day: typeof e.day === 'number' && Number.isFinite(e.day) ? Math.floor(e.day) : 1,
      area: typeof e.area === 'string' ? e.area : zone,
      loot,
      opened: e.opened === true,
    });
  }
  return out;
}

// --- Supply-crate [E] entry (S6c2) -----------------------------------------
// S6c2: entry 'supply-crate' sống ở đây, đăng ký ở boot trong
// main3d.ts (registerSupplyCrateInteracts) — thay cho entry inline
// trong registerAllInteracts(). Logic giữ nguyên: thùng chưa mở
// trong tầm thì [E] mở modal loot (presetLoot = crate.loot, loot
// 1 lần như mở tủ). Mọi thứ main3d sở hữu (thùng gần nhất, modal
// loot) đi qua SupplyCrateInteractHost gắn trên InteractCtx —
// module này vẫn thuần, không import main3d, không chạm DOM/THREE.
//
// Entry này NẰM TRONG BAND container/door (40/45/50) — GIỮ
// tieBreak 'nearest', pickBandWinner trong interact3d.ts không
// đổi (cửa gần nhất thắng, không thì tủ, không thì thùng).

/** Những gì logic thùng tiếp tế cần từ thế giới game — main3d
 *  bind 1 lần ở boot (supplyCrateHost) và gắn vào InteractCtx;
 *  check node dùng mock host để chạy trySupplyCrateInteract3D mà
 *  không cần browser. */
export interface SupplyCrateInteractHost {
  /** Thùng chưa mở gần nhất trong tầm [E], null nếu không có. */
  nearestCrate(): SupplyDropCrate | null;
  /** Mở modal loot của thùng (openLootModal ở main3d). */
  openCrate(c: SupplyDropCrate): void;
}

/** Hành động [E] của thùng tiếp tế — dùng chung cho entry
 *  registry và autotest (đường chạy thật). Trả true khi mở modal
 *  thùng; false khi không có thùng nào trong tầm. */
export function trySupplyCrateInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.supplyCrate;
  if (!host) return false;
  const c = host.nearestCrate();
  if (!c) return false;
  host.openCrate(c);
  return true;
}

/** Đăng ký entry 'supply-crate' vào registry [E] (gọi 1 lần ở
 *  boot trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 45, radius
 *  SUPPLYDROP3D.interactReach, group 'container', tieBreak
 *  'nearest' — NGAY SAU tủ (40), TRƯỚC cửa (50), giữ nguyên
 *  thứ tự thật trong band. */
export function registerSupplyCrateInteracts(): void {
  registerInteract({
    id: 'supply-crate', priority: 45, group: 'container', radius: SUPPLYDROP3D.interactReach, tieBreak: 'nearest',
    find: (ctx) => {
      const host = ctx.supplyCrate;
      if (!host) return null;
      const c = host.nearestCrate();
      if (!c) return null;
      return { id: `crate:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: (_t, ctx) => {
      const host = ctx.supplyCrate;
      if (!host) return null;
      const nearC = host.nearestCrate();
      return nearC ? `📦 [E] Mở thùng tiếp tế trực thăng (${nearC.area})` : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { trySupplyCrateInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `supplyDrops` (thùng tiếp tế per-zone) sống ở đây, đăng
// ký ở boot trong main3d.ts (registerSupplyDropSave) — thay cho
// payload inline trong saveGame + khối restore trong loadZone. Save
// cũ thiếu thì không thùng nào; thùng đã mở giữ opened=true +
// loot=[] nên không bao giờ hồi lại.
export interface SupplyDropSaveHost {
  crates(): SupplyDropCrate[];
  setCrates(c: SupplyDropCrate[]): void;
  setNextSupplyDropId(n: number): void;
}
export function registerSupplyDropSave(): void {
  registerSaveFragment({
    id: 'supplyDrops', keys: ['supplyDrops'], phase: 'main',
    save: (ctx: SaveCtx) => ({ supplyDrops: ctx.supplyDrops!.crates() }),
    restore: (data, ctx) => {
      const h = ctx.supplyDrops!;
      if (Array.isArray(data.supplyDrops)) {
        h.setCrates(mergeSupplyDropSave([], data.supplyDrops, ctx.saveZone));
        h.setNextSupplyDropId(h.crates().reduce((m, c) => Math.max(m, c.id), 0) + 1);
      }
    },
  });
}
