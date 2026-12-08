// Đợt 1 loop1-generator — Máy phát đốt xăng + hút xăng từ xe (3D).
// Pure TypeScript (no three.js) so node can unit-check it from
// scripts/check_generator3d.mjs.
//
// Zomboid spirit: after the Day-14 blackout the grid is gone, so a
// placed generator is the only power — but it burns fuel, it is loud,
// and it stops dead when the tank runs dry. One Can xăng = 55 fuel
// (the same 55 a can adds to a vehicle in main3d.ts), so a freshly
// crafted generator (built with 1 can) starts at 55% and runs
// ~14 game-hours before it needs a refill.

import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import type { Generator3D } from './weather3d';

export const GENERATOR3D = {
  /** tank capacity, 0-100 (same 0-100 scale as vehicle fuel). */
  fuelMax: 100,
  /** fuel burned per game-hour while running: a full tank lasts
   *  25 game-hours (~1 game-day); one can (55) lasts ~14 hours. */
  burnPerHour: 4,
  /** one Can xăng refuels this much (same as the +55 a can adds
   *  to a vehicle). */
  canFuel: 55,
  /** power radius in metres: cooking / heat / HUD "Máy phát"
   *  count a running generator within this range. Matches the
   *  old always-on 22m radius. */
  powerRadius: 22,
  /** interact reach for refuel / status. */
  interactReach: 4.5,
  /** a running generator growls this often (absolute game-minutes)
   *  and pulls zombies within this radius. */
  noiseEveryMin: 30,
  noiseRadius: 40,
  /** warn once when fuel drops to this level while running. */
  lowFuelWarn: 15,
  /** siphoning needs the parked vehicle to hold at least this much
   *  fuel — one full can (55) per siphon, nothing created for free. */
  siphonMinVehicleFuel: 55,
} as const;

/** Fuel / running state of one placed generator. `lastNoiseMin` is
 *  in ABSOLUTE game-minutes (day * 1440 + minutes) so the 30-minute
 *  noise pulse survives the midnight wrap. */
export interface GeneratorFuelState {
  fuel: number;
  running: boolean;
  lastNoiseMin: number;
  lowWarned: boolean;
}

export function clampFuel(f: number): number {
  return Math.max(0, Math.min(GENERATOR3D.fuelMax, f));
}

/** Fresh fuel state: a crafted generator starts on the can that
 *  built it (55); a loaded one restores its saved level. A dry
 *  generator starts switched off. */
export function newGeneratorFuel(fuel: number = GENERATOR3D.canFuel, nowAbsMin = 0): GeneratorFuelState {
  const f = clampFuel(fuel);
  return { fuel: f, running: f > 0, lastNoiseMin: nowAbsMin, lowWarned: false };
}

/** Burn fuel for `gameHours` of runtime. Returns true only on the
 *  tick the tank runs dry (the generator switches off). */
export function burnFuel(g: GeneratorFuelState, gameHours: number): boolean {
  if (!g.running || gameHours <= 0) return false;
  g.fuel = clampFuel(g.fuel - GENERATOR3D.burnPerHour * gameHours);
  if (g.fuel <= 0) {
    g.fuel = 0;
    g.running = false;
    return true;
  }
  return false;
}

/** Refuel with one Can xăng: +55, capped at 100. Returns the fuel
 *  actually added (0 when the tank is already full). Refuelling a
 *  dry generator restarts it. */
export function refuelWithCan(g: GeneratorFuelState): number {
  const added = Math.min(GENERATOR3D.canFuel, GENERATOR3D.fuelMax - g.fuel);
  if (added <= 0) return 0;
  g.fuel += added;
  g.running = true;
  g.lowWarned = false;
  return added;
}

/** Is a noise pulse due? A running generator growls every 30
 *  game-minutes; the caller then alerts zombies in noiseRadius. */
export function noiseDue(g: GeneratorFuelState, nowAbsMin: number): boolean {
  if (!g.running) return false;
  if (nowAbsMin - g.lastNoiseMin >= GENERATOR3D.noiseEveryMin) {
    g.lastNoiseMin = nowAbsMin;
    return true;
  }
  return false;
}

/** Low-fuel warning: true once when fuel drops to <=15 while
 *  running; rearms on the next refuel. */
export function lowFuelDue(g: GeneratorFuelState): boolean {
  if (!g.running || g.fuel > GENERATOR3D.lowFuelWarn || g.lowWarned) return false;
  g.lowWarned = true;
  return true;
}

/** Siphon one can (55) from a parked vehicle. Returns the fuel
 *  taken, or 0 when the vehicle holds less than one can's worth —
 *  the vehicle never goes below 0 and no fuel is created. */
export function siphonAmount(vehicleFuel: number): number {
  return vehicleFuel >= GENERATOR3D.siphonMinVehicleFuel ? GENERATOR3D.canFuel : 0;
}

/** Whole game-hours of runtime left at the current fuel level. */
export function hoursLeft(g: GeneratorFuelState): number {
  return g.fuel / GENERATOR3D.burnPerHour;
}

// --- Per-zone placed-generator store (loop3-gen-vanish) -----------------
// A placed generator is a live THREE object in WorldEffects3D
// (weather3d.ts), wiped by clearAll() on every loadZone — unlike
// campfires / farm plots, which are plain data with a `zone` field
// and survive zone changes. This plain-data store is the source of
// truth across zones: snapshot the live generators before leaving a
// zone, re-place the stored ones on entering it. Fuel is the live
// tank level at snapshot time; a dry generator (fuel 0) restores
// switched off, exactly like the old single-zone restore via
// newGeneratorFuel. Zomboid logic: a generator is a physical object
// bolted to the ground where it was placed — leaving the area never
// despawns it, it keeps its fuel (it only burns while the player is
// there to run the tick; the stored level is the level it had when
// the player left).

/** One placed generator as plain save data. `zone` is the zone slug
 *  it was placed in; old saves omit it and the loader treats it as
 *  the save's zone (same convention as campfires / farm plots). */
export interface PlacedGeneratorSave {
  x: number;
  z: number;
  fuel: number;
  zone: string;
}

/** Snapshot the live generators of one zone into the store,
 *  replacing that zone's stored entries. Returns the new store
 *  (the input array is not mutated). */
export function snapshotGeneratorStore(
  store: PlacedGeneratorSave[],
  zone: string,
  live: { x: number; z: number; fuel: number }[],
): PlacedGeneratorSave[] {
  const kept = store.filter((g) => g.zone !== zone);
  for (const g of live) {
    kept.push({ x: +g.x.toFixed(1), z: +g.z.toFixed(1), fuel: g.fuel, zone });
  }
  return kept;
}

/** Generators stored for one zone — what loadZone re-places there. */
export function generatorsForZone(store: PlacedGeneratorSave[], zone: string): PlacedGeneratorSave[] {
  return store.filter((g) => g.zone === zone);
}

/** Merge a save's generator list into the store. An entry already
 *  present (same zone, < 0.6 m away) keeps the store fuel — a save
 *  is never fresher than the live snapshot taken when the player
 *  left the zone; missing entries are added, with old saves'
 *  zone-less entries belonging to the save's zone. Returns the new
 *  store (the input array is not mutated). */
export function mergeGeneratorSave(
  store: PlacedGeneratorSave[],
  list: unknown,
  fallbackZone: string,
): PlacedGeneratorSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { x?: unknown; z?: unknown; fuel?: unknown; zone?: unknown }[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    const fuel = clampFuel(typeof e.fuel === 'number' && Number.isFinite(e.fuel) ? e.fuel : GENERATOR3D.canFuel);
    if (out.some((g) => g.zone === zone && Math.hypot(g.x - (e.x as number), g.z - (e.z as number)) < 0.6)) continue;
    out.push({ x: +(e.x as number).toFixed(1), z: +(e.z as number).toFixed(1), fuel, zone });
  }
  return out;
}

// --- Generator [E] entry (S6c1) ----------------------------------------------
// S6c1: entry 'generator' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerGeneratorInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryGeneratorInteract() cũ ở main3d.ts.
// Logic giữ nguyên: máy phát gần nhất — có Can xăng + chưa đầy thì
// châm xăng; không thì báo mức xăng / thời gian chạy còn lại. Danh
// sách máy phát sống trong fxMgr (weather3d.ts); việc vẽ lại visual
// + túi đồ đi qua GeneratorInteractHost gắn trên InteractCtx —
// module này vẫn thuần, không import main3d, không chạm DOM/THREE.
// (import type Generator3D từ weather3d.ts là type-only, bị xóa lúc
// biên dịch nên không tạo vòng import runtime với weather3d.)

/** Những gì logic máy phát cần từ thế giới game — main3d bind 1
 *  lần ở boot (generatorHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy tryGeneratorInteract3D mà không cần
 *  browser. */
export interface GeneratorInteractHost {
  /** Máy phát gần nhất trong GENERATOR3D.interactReach. */
  nearestGenerator(x: number, z: number): Generator3D | null;
  /** Vẽ lại visual máy phát sau khi châm xăng (fxMgr). */
  applyVisual(g: Generator3D): void;
  removeItem(id: string, qty: number): void;
  chime(): void;
  toast(msg: string): void;
  /** Đồng bộ HUD + lưu game sau khi châm xăng. */
  persist(): void;
}

/** Hành động [E] của máy phát — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi châm xăng / báo mức
 *  xăng; false khi không có máy phát ở đây. */
export function tryGeneratorInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.generator;
  if (!host) return false;
  const nearGen = host.nearestGenerator(ctx.px, ctx.pz);
  if (!nearGen) return false;
  const f = nearGen.fuel;
  if (ctx.countItem('fuel') > 0 && f.fuel < GENERATOR3D.fuelMax) {
    host.removeItem('fuel', 1);
    const added = refuelWithCan(f);
    host.applyVisual(nearGen);
    host.chime();
    host.toast(`⛽ Đã châm xăng máy phát (+${added}% → ${Math.round(f.fuel)}%, chạy ~${hoursLeft(f).toFixed(1)} giờ)`);
    host.persist();
    return true;
  }
  if (!f.running) host.toast('⚡ Máy phát đã hết xăng! Cần Can xăng để châm lại.');
  else if (f.fuel >= GENERATOR3D.fuelMax) host.toast('⚡ Máy phát đã đầy xăng (100%) — đang chạy.');
  else host.toast(`⚡ Máy phát đang chạy — Xăng ${Math.round(f.fuel)}% (~${hoursLeft(f).toFixed(1)} giờ nữa)${ctx.countItem('fuel') > 0 ? '' : ' · Cần Can xăng để châm'}`);
  return true;
}

/** Đăng ký entry 'generator' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 35, radius
 *  GENERATOR3D.interactReach, group 'placed' — giữ nguyên thứ tự
 *  thật (sau cổng 30, trước tủ 40). */
export function registerGeneratorInteracts(): void {
  registerInteract({
    id: 'generator', priority: 35, group: 'placed', radius: GENERATOR3D.interactReach,
    find: (ctx) => {
      const host = ctx.generator;
      if (!host) return null;
      const g = host.nearestGenerator(ctx.px, ctx.pz);
      if (!g) return null;
      return { id: `generator:${g.x},${g.z}`, dist: Math.hypot(g.x - ctx.px, g.z - ctx.pz), data: g };
    },
    prompt: (_t, ctx) => {
      const host = ctx.generator;
      if (!host) return null;
      const nearG = host.nearestGenerator(ctx.px, ctx.pz);
      if (!nearG) return null;
      return nearG.fuel.running
        ? `⚡ [E] Máy phát (Xăng ${Math.round(nearG.fuel.fuel)}% · ~${hoursLeft(nearG.fuel).toFixed(1)} giờ)${ctx.countItem('fuel') > 0 ? ' · Châm xăng' : ''}`
        : '⚡ [E] Máy phát hết xăng — châm Can xăng';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryGeneratorInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `generators` sống ở đây, đăng ký ở boot trong main3d.ts
// (registerGeneratorSave) — thay cho payload inline trong saveGame +
// khối restore trong loadZone. Save snapshot live fuel vào store
// trước (mẫu loop3-gen-vanish: autosave không được xóa máy phát các
// quận khác); restore merge vào store (save không bao giờ mới hơn
// snapshot lúc rời quận).
export interface GeneratorSaveHost {
  store(): PlacedGeneratorSave[];
  setStore(s: PlacedGeneratorSave[]): void;
  /** Máy phát đang chạy trong quận hiện tại (fuel sống). */
  live(): { x: number; z: number; fuel: number }[];
}
export function registerGeneratorSave(): void {
  registerSaveFragment({
    id: 'generators', keys: ['generators'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.generators!;
      h.setStore(snapshotGeneratorStore(h.store(), ctx.zoneSlug, h.live()));
      return { generators: h.store().map((g) => ({ x: g.x, z: g.z, fuel: Math.round(g.fuel), zone: g.zone })) };
    },
    restore: (data, ctx) => {
      const h = ctx.generators!;
      h.setStore(mergeGeneratorSave(h.store(), data.generators, ctx.saveZone));
    },
  });
}
