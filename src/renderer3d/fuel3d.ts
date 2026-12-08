// Hút xăng + trạm xăng — theo chuẩn Project Zomboid B41/B42.
//
// VANILLA:
//  - Trạm xăng có bể chứa HỮU HẠN (vài nghìn lít); bơm xăng chỉ
//    chạy khi CÓ ĐIỆN — sau ngày cắt điện, cây xăng chết trừ khi có
//    máy phát đang chạy gần đó (vanilla: gas pumps need power).
//  - Hút xăng từ xe: vanilla chỉ cần CAN RỖNG, KHÔNG có item ống
//    hút — game này không có can rỗng riêng (item 'fuel' chính là
//    Can xăng), nên KHÔNG thêm item mới; hút xăng đã có sẵn qua
//    menu xe (generator3d.siphonAmount: xe còn ≥55 thì hút 1 can,
//    xe mất 55). Việc mới ở đợt này là trạm xăng + roll xăng xe
//    lúc spawn theo loại xe (vanilla: xe spawn với bình ngẫu nhiên).
//  - Xăng bơm/hút ra là item 'fuel' có sẵn: đổ xe [R] (+55), châm
//    máy phát (+55), châm lửa trại, chế Molotov — không làm lại.
//
// File thuần (không THREE/DOM) để node-check được từ
// scripts/check_fuel3d.mjs; phần lái game (host, visual, dấu map)
// nằm trong main3d.ts. Entry [E] 'fuel-pump' đăng ký ở boot
// (registerFuelInteracts), save field `fuelStations` optional qua
// save registry S8 (registerFuelSave), không bump v5.
//
// Trạm lấy từ map thật: POI kind === 'fuel' trong public/maps
// (Hoàng Cầu 4, Phố Cổ 2, Ga Hà Nội 1, Bạch Mai 2 = 9 trạm; POI
// kind 'gas' ở Phố Cổ là chỗ bơm bật lửa, KHÔNG phải trạm xăng).
// Bể mỗi trạm 20–50 can (roll 1 lần lúc tạo run mới, lưu save;
// save cũ thiếu thì suy từ hash xác định như powerGrid).

import { registerInteract, type InteractCtx } from './interact3d';
import { hash01 } from './pillar2_3d';
import { gridOn, generatorPowerAt, type PowerGrid } from './power3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export const FUEL3D = {
  /** Bán kính bơm xăng (m) — đứng sát cây xăng mới bơm được. */
  pumpRadius: 2.5,
  /** Bể trạm lúc roll mới: 20–50 can (đủ cho cả tuần chạy xe /
   *  máy phát nếu tiết kiệm, vẫn cạn được để phải đi trạm khác). */
  tankMinCans: 20,
  tankMaxCans: 50,
  /** 1 Can xăng = 55 xăng (cùng GENERATOR3D.canFuel). */
  canFuel: 55,
  /** Item Can xăng có sẵn trong catalog (không thêm item mới). */
  fuelItemId: 'fuel',
} as const;

/** Một trạm xăng trong quận: vị trí lấy từ POI kind 'fuel' của
 *  map (map y -> world z); `idx` là thứ tự POI trong quận, dùng
 *  làm khóa bể xăng (ổn định vì thứ tự POI trong map JSON cố định). */
export interface FuelStation {
  idx: number;
  x: number;
  z: number;
  name: string;
}

/** Trạm xăng của 1 quận, từ map đã load (POI kind 'fuel' — loại
 *  trừ kind 'gas' bơm bật lửa). Trả về rỗng khi map không có POI. */
export function fuelStationsForZone(
  map: { pois: { x: number; y: number; kind: string; name: string }[] } | null | undefined,
): FuelStation[] {
  if (!map || !Array.isArray(map.pois)) return [];
  const out: FuelStation[] = [];
  for (const p of map.pois) {
    if (p.kind !== 'fuel') continue;
    out.push({ idx: out.length, x: p.x, z: p.y, name: p.name || 'Trạm xăng' });
  }
  return out;
}

/** Bể mặc định của 1 trạm (save cũ thiếu / quận chưa vào): 20–50
 *  can, xác định từ hash (ổn định giữa các lần load, không roll lại). */
export function defaultTankFor(zone: string, idx: number): number {
  return FUEL3D.tankMinCans
    + Math.floor(hash01(`fuel:${zone}:${idx}`) * (FUEL3D.tankMaxCans - FUEL3D.tankMinCans + 1));
}

/** Bể xăng còn lại (can) của trạm idx ở quận zone: entry đã lưu
 *  thì dùng, chưa có thì bể mặc định theo hash. */
export function tankFor(
  tanks: Record<string, number[]> | null | undefined,
  zone: string,
  idx: number,
): number {
  const arr = tanks?.[zone];
  const v = Array.isArray(arr) ? arr[idx] : undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, Math.min(FUEL3D.tankMaxCans, Math.floor(v)));
  return defaultTankFor(zone, idx);
}

/** Ghi bể xăng trạm idx ở quận zone (kẹp 0..50; tạo mảng mặc định
 *  cho quận chưa có entry — mutate tại chỗ như sheetRopes). */
export function setTank(
  tanks: Record<string, number[]>,
  zone: string,
  idx: number,
  v: number,
): void {
  if (!Array.isArray(tanks[zone])) tanks[zone] = [];
  tanks[zone][idx] = Math.max(0, Math.min(FUEL3D.tankMaxCans, Math.floor(v)));
}

/** Merge save field `fuelStations`: entry hợp lệ (mảng số, kẹp
 *  0..50) thì nhận; rác thì bỏ; save cũ thiếu thì giữ store. */
export function mergeFuelSave(
  tanks: Record<string, number[]>,
  data: unknown,
): Record<string, number[]> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return tanks;
  const out: Record<string, number[]> = { ...tanks };
  for (const [zone, arr] of Object.entries(data as Record<string, unknown>)) {
    if (!Array.isArray(arr)) continue;
    const clean: number[] = [];
    for (const v of arr as unknown[]) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      clean.push(Math.max(0, Math.min(FUEL3D.tankMaxCans, Math.floor(v))));
    }
    if (clean.length > 0) out[zone] = clean;
  }
  return out;
}

/** Trạm có điện để bơm không: lưới quận còn, hoặc máy phát ĐANG
 *  CHẠY trong bán kính cấp điện (22m) của trạm — cùng luật với
 *  nhà có điện (power3d.housePowered, chỉ khác tâm điểm). */
export function stationPowered(
  grid: PowerGrid | null | undefined,
  zone: string,
  day: number,
  generators: { x: number; z: number; running: boolean }[],
  x: number,
  z: number,
): boolean {
  return gridOn(grid, zone, day) || generatorPowerAt(generators, x, z);
}

/**
 * Tung xăng lúc xe spawn theo loại xe (vanilla: bình ngẫu nhiên).
 * Xe khởi đầu gần chỗ spawn giữ mức cao như cũ để người chơi làm
 * quen lái xe ngay; xe rải rác tung: ô tô 25–75, xe máy 35–85
 * (xe máy bình nhỏ hơn nhưng thường đầy hơn xe bỏ hoang).
 */
export function rollVehicleFuel(
  kind: 'car' | 'motorbike',
  starter: boolean,
  rand: () => number = Math.random,
): number {
  if (starter) return kind === 'car' ? 70 : 80;
  if (kind === 'car') return 25 + Math.floor(rand() * 51);
  return 35 + Math.floor(rand() * 51);
}

// --- [E] entry ---------------------------------------------------------------
// Entry 'fuel-pump' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerFuelInteracts) — theo mẫu S6 (mỗi entry 1 module).
// Priority 51: SAU band container/thùng/cửa (40–50 — KHÔNG xen
// vào giữa band, resolveInteract đòi band đứng liền nhau) và
// TRƯỚC dây thừng/cửa sổ (54/55); thắng xe (70) khi đứng sát cây
// xăng — xe đậu ở trạm thì đi xa cây xăng 3m là mở được menu xe.

/** Những gì logic trạm xăng cần từ thế giới game — main3d bind 1
 *  lần ở boot (fuelHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryFuelPumpInteract3D mà không cần browser. */
export interface FuelInteractHost {
  /** Slug quận hiện tại (store bể xăng là per-zone). */
  zoneSlug(): string;
  /** Trạm xăng quận hiện tại (từ map.pois kind 'fuel'). */
  stations(): FuelStation[];
  /** Bể còn lại (can) của trạm idx ở quận hiện tại. */
  tank(idx: number): number;
  /** Ghi bể còn lại của trạm idx ở quận hiện tại. */
  setTank(idx: number, v: number): void;
  /** Trạm (x, z) có điện để bơm không (lưới / máy phát gần đó). */
  powered(x: number, z: number): boolean;
  /** Chặn [E] khi chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
  addItem(id: string, qty: number): boolean;
  toast(msg: string): void;
  persist(): void;
}

/** Trạm gần nhất trong tầm bơm, null khi không có. */
export function nearestFuelStation(
  stations: FuelStation[],
  px: number,
  pz: number,
  maxDist: number = FUEL3D.pumpRadius,
): { station: FuelStation; dist: number } | null {
  let best: FuelStation | null = null;
  let bestD = maxDist;
  for (const s of stations) {
    const d = Math.hypot(s.x - px, s.z - pz);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { station: best, dist: bestD } : null;
}

/** Một hành động bơm xăng đã resolve (dùng chung cho
 *  find/prompt/act để 3 chỗ không lệch nhau). */
export type FuelPumpAction =
  | { kind: 'pump'; idx: number; name: string; tank: number }
  | { kind: 'empty'; idx: number; name: string }
  | { kind: 'no-power'; idx: number; name: string };

/** Quyết định hành động bơm xăng ở trạm gần nhất — thuần, không
 *  side effect (resolve chạy mỗi frame cho prompt). */
export function resolveFuelPumpAction(ctx: InteractCtx): FuelPumpAction | null {
  const host = ctx.fuel;
  if (!host || host.blocked()) return null;
  const near = nearestFuelStation(host.stations(), ctx.px, ctx.pz);
  if (!near) return null;
  const { station } = near;
  if (!host.powered(station.x, station.z)) return { kind: 'no-power', idx: station.idx, name: station.name };
  const tank = host.tank(station.idx);
  if (tank <= 0) return { kind: 'empty', idx: station.idx, name: station.name };
  return { kind: 'pump', idx: station.idx, name: station.name, tank };
}

/** Text prompt cho 1 hành động bơm xăng đã resolve. */
export function fuelPumpPrompt(a: FuelPumpAction): string {
  switch (a.kind) {
    case 'pump':
      return `⛽ [E] Bơm xăng (+1 Can xăng · trạm còn ${a.tank})`;
    case 'empty':
      return `⛽ ${a.name} đã cạn xăng`;
    case 'no-power':
      return `⛽ ${a.name} mất điện — cần điện lưới hoặc máy phát gần đó`;
  }
}

/** Hành động [E] bơm xăng — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã xử lý phím. */
export function tryFuelPumpInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.fuel;
  if (!host || host.blocked()) return false;
  const action = resolveFuelPumpAction(ctx);
  if (!action) return false;
  switch (action.kind) {
    case 'no-power':
      host.toast(`⛽ ${action.name} mất điện — bơm xăng cần điện lưới hoặc máy phát đang chạy gần đó!`);
      return true;
    case 'empty':
      host.toast(`⛽ ${action.name} đã cạn xăng — sang trạm khác thôi!`);
      return true;
    case 'pump': {
      // Túi quá nặng thì KHÔNG trừ bể (đừng để xăng biến mất).
      if (!host.addItem(FUEL3D.fuelItemId, 1)) {
        host.toast('🎒 Túi quá nặng — không mang thêm Can xăng được!');
        return true;
      }
      host.setTank(action.idx, action.tank - 1);
      host.toast(`⛽ Đã bơm 1 Can xăng từ ${action.name} (trạm còn ${action.tank - 1}).`);
      host.persist();
      return true;
    }
  }
}

/** Đăng ký entry 'fuel-pump' vào registry [E]. Priority 51, group
 *  'placed', radius 2.5m — sau band container/thùng/cửa, trước
 *  dây thừng/cửa sổ. */
export function registerFuelInteracts(): void {
  registerInteract({
    id: 'fuel-pump', priority: 51, group: 'placed', radius: FUEL3D.pumpRadius,
    find: (ctx) => {
      const host = ctx.fuel;
      if (!host || host.blocked()) return null;
      const near = nearestFuelStation(host.stations(), ctx.px, ctx.pz);
      if (!near) return null;
      const action = resolveFuelPumpAction(ctx);
      if (!action) return null;
      return { id: `fuel-pump:${near.station.idx}`, dist: near.dist, data: action };
    },
    prompt: (_t, ctx) => {
      const action = resolveFuelPumpAction(ctx);
      return action ? fuelPumpPrompt(action) : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryFuelPumpInteract3D(ctx); },
  });
}

// --- Save fragment (S8) ------------------------------------------------------
// S8: field `fuelStations` (bể còn lại từng trạm, per-zone: quận ->
// [can...] theo idx POI) sống ở đây, đăng ký ở boot trong main3d.ts
// (registerFuelSave) — sau registerSheetRopeSave. Save cũ thiếu thì
// bể mặc định theo hash (defaultTankFor), không roll lại.
export interface FuelSaveHost {
  tanks(): Record<string, number[]>;
  setTanks(t: Record<string, number[]>): void;
}
export function registerFuelSave(): void {
  registerSaveFragment({
    id: 'fuelStations', keys: ['fuelStations'], phase: 'main',
    save: (ctx: SaveCtx) => ({ fuelStations: { ...ctx.fuelStations!.tanks() } }),
    restore: (data, ctx) => {
      const h = ctx.fuelStations!;
      if (data.fuelStations && typeof data.fuelStations === 'object') {
        h.setTanks(mergeFuelSave(h.tanks(), data.fuelStations));
      }
    },
  });
}
