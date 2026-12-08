// Power grid 3D — lưới điện theo quận kiểu Project Zomboid.
//
// Thuần (không THREE/DOM) để node-check được từ
// scripts/check_power3d.mjs; phần lái game (đăng ký hourly/save,
// tính nhà có điện lúc đột nhập, vẽ cửa sổ sáng) nằm trong main3d.ts.
//
// VANILLA B41/B42: điện + nước cắt ngẫu nhiên trong 0–30 ngày đầu
// (sandbox "Electricity/Water Shutoff" mặc định 0–30), sau đó chỉ còn
// máy phát cấp điện trong bán kính của nó. Game này trước đây đơn
// giản hóa thành cắt toàn cục ngày 14 (`day < 14` trong survival3d /
// syncHud) — module này nâng lên THÀNH TỪNG QUẬN: mỗi quận roll 1
// ngày cắt riêng (7–21, thu hẹp từ 0–30 của vanilla để người chơi
// luôn có ít nhất 1 tuần lưới điện), lưu save field `powerGrid`
// optional, không bump v5. Save cũ thiếu field thì suy ngày cắt từ
// hash xác định theo quận (ổn định giữa các lần load, không roll lại).
//
// Quy tắc có điện (áp cho cả báo động / bếp điện / HUD / tủ lạnh):
//   - lưới quận còn (ngày hiện tại < ngày cắt của quận), HOẶC
//   - máy phát ĐANG CHẠY trong bán kính GENERATOR3D.powerRadius (22m)
//     của nhà / người chơi. Máy phát hết xăng thì không cấp điện.
// Nước theo cùng ngày cắt của quận (như code cũ gộp điện+nước ngày 14).

import { GENERATOR3D } from './generator3d';
import { hash01 } from './pillar2_3d';
import { onHour, type HourlyCtx } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Lưới điện thế giới: quận (slug) -> ngày đầu tiên mất điện. */
export type PowerGrid = Record<string, number>;

export const POWER3D = {
  /** Ngày cắt điện sớm nhất khi roll thế giới mới. */
  blackoutMinDay: 7,
  /** Ngày cắt điện muộn nhất khi roll thế giới mới. */
  blackoutMaxDay: 21,
} as const;

/** Roll ngày cắt điện cho 1 quận: 7–21 (Zomboid vanilla 0–30 thu hẹp). */
export function rollBlackoutDay(rnd: () => number = Math.random): number {
  return POWER3D.blackoutMinDay
    + Math.floor(rnd() * (POWER3D.blackoutMaxDay - POWER3D.blackoutMinDay + 1));
}

/** Roll lưới điện cho cả thế giới mới: mỗi quận 1 ngày cắt riêng. */
export function rollPowerGrid(zones: string[], rnd: () => number = Math.random): PowerGrid {
  const grid: PowerGrid = {};
  for (const z of zones) grid[z] = rollBlackoutDay(rnd);
  return grid;
}

/** Ngày cắt điện của 1 quận: entry đã roll thì dùng; save cũ thiếu
 *  entry thì suy ra xác định từ hash (ổn định giữa các lần load). */
export function blackoutDayForZone(grid: PowerGrid | null | undefined, zone: string): number {
  const v = grid?.[zone];
  if (typeof v === 'number' && Number.isFinite(v)) return Math.floor(v);
  return POWER3D.blackoutMinDay
    + Math.floor(hash01(`power:${zone}`) * (POWER3D.blackoutMaxDay - POWER3D.blackoutMinDay + 1));
}

/** Lưới điện quận còn không (ngày hiện tại < ngày cắt của quận). */
export function gridOn(grid: PowerGrid | null | undefined, zone: string, day: number): boolean {
  return day < blackoutDayForZone(grid, zone);
}

/** Có máy phát ĐANG CHẠY trong bán kính cấp điện của (x, z) không. */
export function generatorPowerAt(
  generators: { x: number; z: number; running: boolean }[],
  x: number,
  z: number,
): boolean {
  for (const g of generators) {
    if (!g.running) continue;
    if (Math.hypot(g.x - x, g.z - z) < GENERATOR3D.powerRadius) return true;
  }
  return false;
}

/** Nhà có điện không: lưới quận còn, hoặc máy phát đang chạy gần
 *  tâm nhà (cx, cz). Dùng cho báo động (đột nhập) + cửa sổ sáng. */
export function housePowered(
  grid: PowerGrid | null | undefined,
  zone: string,
  day: number,
  cx: number,
  cz: number,
  generators: { x: number; z: number; running: boolean }[],
): boolean {
  return gridOn(grid, zone, day) || generatorPowerAt(generators, cx, cz);
}

/** Tâm nhà (trung bình các đỉnh poly) — dùng chung cho kiểm tra
 *  máy phát gần nhà + cửa sổ sáng (cùng cách tính ở cả 2 chỗ). */
export function houseCenter(poly: [number, number][]): { x: number; z: number } {
  let cx = 0, cz = 0;
  for (const [x, z] of poly) { cx += x; cz += z; }
  const n = poly.length || 1;
  return { x: cx / n, z: cz / n };
}

/** Nhà nào trong quận được máy phát đang chạy cấp điện — để build
 *  city chỉ sáng cửa sổ các nhà đó khi lưới đã cắt. `generators`
 *  là store đã lưu của quận (fuel > 0 = đang chạy, như
 *  newGeneratorFuel: running = fuel > 0). Trả về tập bIdx. */
export function poweredBuildingIds(
  buildings: { poly: [number, number][] }[],
  generators: { x: number; z: number; fuel: number }[],
): Set<number> {
  const out = new Set<number>();
  const live = generators.filter((g) => g.fuel > 0);
  if (live.length === 0) return out;
  for (let i = 0; i < buildings.length; i++) {
    const c = houseCenter(buildings[i].poly);
    for (const g of live) {
      if (Math.hypot(g.x - c.x, g.z - c.z) < GENERATOR3D.powerRadius) { out.add(i); break; }
    }
  }
  return out;
}

/** Merge save field `powerGrid`: entry hợp lệ (số, kẹp 7..21) thì
 *  nhận; rác thì bỏ; save cũ thiếu thì giữ grid hiện tại. */
export function mergePowerGridSave(grid: PowerGrid, data: unknown): PowerGrid {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return grid;
  const out = { ...grid };
  for (const [zone, v] of Object.entries(data as Record<string, unknown>)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    out[zone] = Math.max(POWER3D.blackoutMinDay, Math.min(POWER3D.blackoutMaxDay, Math.floor(v)));
  }
  return out;
}

// --- Hourly: báo mất điện 1 lần khi quận của người chơi cắt ----------
// S7: block giờ sống trong module của nó, đăng ký ở boot trong
// main3d.ts (registerPowerHourly) — sau Radio, trước ZombiePop
// (zombiePop vẫn cuối cùng). Toast 1 lần/quận nhờ host (cả khi cắt
// lúc đang chơi lẫn khi vào quận đã cắt — loadZone cũng gọi chung
// hàm này qua cùng host nên không toast trùng).

/** Những gì block giờ mất điện cần từ thế giới game. */
export interface PowerHourlyHost {
  grid(): PowerGrid;
  zoneName(zone: string): string;
  isBlackoutNotified(zone: string): boolean;
  markBlackoutNotified(zone: string): void;
}

/** Toast mất điện cho 1 quận (dùng chung cho hourly tick + vào quận):
 *  trả true khi vừa toast (quận đã cắt + chưa báo), false khi chưa
 *  tới lúc hoặc đã báo rồi. */
export function maybeNotifyBlackout(
  host: PowerHourlyHost,
  zone: string,
  day: number,
): boolean {
  if (gridOn(host.grid(), zone, day) || host.isBlackoutNotified(zone)) return false;
  host.markBlackoutNotified(zone);
  return true;
}

/** Text toast mất điện (tách riêng để check pin wording). */
export function blackoutToastText(zoneName: string, blackoutDay: number): string {
  return `⚡ Mất điện ở ${zoneName} — lưới điện đã sập (ngày ${blackoutDay})! Đèn tắt, báo động chết, tủ lạnh ngừng chạy. Đặt máy phát để có điện lại.`;
}

export function registerPowerHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const host = ctx.power;
    if (!host) return;
    if (!maybeNotifyBlackout(host, ctx.zoneSlug, ctx.day)) return;
    ctx.toast(blackoutToastText(host.zoneName(ctx.zoneSlug), blackoutDayForZone(host.grid(), ctx.zoneSlug)));
  }, { id: 'power' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `powerGrid` sống ở đây, đăng ký ở boot trong main3d.ts
// (registerPowerSave) — sau registerGeneratorSave. Save cũ thiếu
// thì grid rỗng, ngày cắt suy từ hash (blackoutDayForZone).

/** Những gì fragment save lưới điện cần từ thế giới game. */
export interface PowerSaveHost {
  grid(): PowerGrid;
  setGrid(g: PowerGrid): void;
}

export function registerPowerSave(): void {
  registerSaveFragment({
    id: 'powerGrid', keys: ['powerGrid'], phase: 'main',
    save: (ctx: SaveCtx) => ({ powerGrid: { ...ctx.power!.grid() } }),
    restore: (data, ctx) => {
      const h = ctx.power!;
      h.setGrid(mergePowerGridSave(h.grid(), data.powerGrid));
    },
  });
}
