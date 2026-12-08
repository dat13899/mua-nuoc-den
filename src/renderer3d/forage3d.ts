import { registerInteract } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import type { InteractCtx } from './interact3d';

// Hái lượm + bẫy thú cho bản 3D (loop4-forage) — pure module, no
// DOM, no three.js, so node checks can bundle it directly (same
// pattern as farming3d.ts / cooking3d.ts / generator3d.ts).
//
// Số liệu theo Zomboid vanilla (B41/B42) + mirror 2D, ghi rõ chỗ
// nào khác:
// - Hái lượm (bản 2D cũ, forageRoll): 40% quả dại 1-2, 25% nấm
//   1-2, 10% thảo mộc 1, 5% sả chanh 1 — giữ nguyên 4 band ăn được
//   này; thêm 10% cành cây 1-2, 5% đá 1, 5% giun 1-2 (đồ hái lượm
//   không ăn được nhưng làm bẫy/mồi câu — 3D mới, không có trong
//   2D). 2D cho tỉ lệ thành công 80% phẳng trên 1 điểm cỏ (8 giây);
//   3D đổi thành roll theo cấp Sinh tồn + giờ + xói mòn (xem dưới)
//   vì 3D hái tốn 30 phút game, không phải 8 giây thật.
// - Tỉ lệ tìm thấy 3D: cơ bản 40% +4%/cấp Sinh tồn trên Lv.1
//   +10% ban ngày (06-18h) / -10% ban đêm +4%/stage xói mòn (cap
//   +16%, y hệt forageBonus() bản 2D cũ) — cap 85%
//   (cùng cap với câu cá 3D). Lv.1 trưa ngày 1: 50%; Lv.10 trưa
//   stage 4: 40+36+10+16 = 102% -> cap 85%.
// - Xói mòn (bản 2D cũ, EROSION_STAGE_FIRST_DAY): stage 1
//   từ ngày 31, stage 2 từ 61, stage 3 từ 121, stage 4 từ 241 —
//   mirror y hệt ở đây vì 3D không có state xói mòn riêng.
// - Nấm độc (bản 2D cũ, FRESH.mushroomPoisonChance): 15% số
//   nấm hái được là nấm độc — ăn sống ngộ độc (+30 poison thang
//   3D, -5 Máu như 2D), nấu chín (công thức Nấm nướng trong
//   cooking3d.ts) thì an toàn.
// - Sả chanh (2D GĐ61 / foodpoison.ts): thuốc chữa ngộ độc B42 —
//   dùng 1 sả chanh giảm 12 điểm ngộ độc (deep.poison), ăn thêm
//   +5 Đói.
// - Hạn hỏng (2D src/items.ts shelfLifeMin): quả dại/nấm 2 ngày,
//   thảo mộc/sả chanh 5 ngày — ghi vào SPOIL_DAYS_3D của
//   cooking3d.ts (nối với luật spoil sẵn có: tươi -> ôi -> thiu).
// - Bẫy (bản 2D cũ, GĐ15): bẫy dây (dây thừng + cành)
//   bắt thú mặt đất, bẫy lồng bắt cả chim; bẫy không mồi KHÔNG BAO
//   GIỜ dính; kiểm tra 1 lần/ngày game; tỉ lệ dính cơ bản 25%
//   +3%/cấp +15% điểm tốt (trong cỏ/công viên, gần nước) + mồi
//   (giun +15%, quả dại +10%) + mật độ thú gần đó (+5%/con, cap
//   +15%), cap 85%; con bắt được theo cấp (chuột mọi cấp, chim
//   Lv.2+, thỏ Lv.3+, sóc Lv.5+); thỏ cho 2 thịt + 1 da thỏ, chim
//   1 thịt + 2 lông, chuột/sóc 1 thịt; bẫy dính xong 50% hỏng.
//   KHÁC 2D (ghi rõ, có chủ ý):
//   - 2D cho tối đa 10 bẫy, 3D chỉ 5 (bản đồ 3D nhỏ, 4 quận, bẫy
//     là đồ phụ — 5 cái đủ nuôi 1 người, tránh spam bẫy khắp map).
//   - 2D bẫy kiểm tra mỗi 3 giờ game (rút ngắn theo cấp); 3D
//     kiểm tra 1 lần/ngày game (đồng hồ 3D chạy ~1 giờ game /
//     10 giây thật nên check theo giờ sẽ dính liên tục).
//   - 3D KHÔNG có skill Bẫy riêng — dùng chung Sinh tồn (bắt đầu
//     Lv.1 như nông trại/câu cá 3D), nên mọi "+3%/cấp" tính trên
//     Lv.1 (2D tính trên Lv.0).
//   - Bẫy lưu per-zone như máy phát đợt 3 (PlacedTrapSave +
//     snapshot/merge): teleport/đổi quận không làm bẫy biến mất.

export type ForageFindId =
  | 'berries'
  | 'mushroom'
  | 'mushroom_toxic'
  | 'herbs'
  | 'lemongrass'
  | 'branch'
  | 'stone'
  | 'worm';

export interface ForageResult {
  id: ForageFindId;
  count: number;
}

export const FORAGE3D = {
  /** game-minutes one forage attempt takes (player clock advances) */
  minutes: 30,
  /** base find chance */
  baseChance: 0.4,
  /** extra find chance per Survival level above Lv.1 */
  perLevel: 0.04,
  /** daytime bonus (06-18h) */
  dayBonus: 0.1,
  /** night penalty (outside 06-18h) */
  nightPenalty: -0.1,
  /** erosion bonus per stage (mirrors erosion.ts forageBonus) */
  erosionPerStage: 0.04,
  /** erosion bonus cap (mirrors EROSION_FORAGE_MAX_BONUS) */
  erosionMaxBonus: 0.16,
  /** hard cap, same as fishing 3D */
  cap: 0.85,
  /** XP per forage attempt (found or not — the skill is the search) */
  xpPerAttempt: 10,
  /** XP bonus when something is actually found */
  xpPerFind: 5,
  /** chance a found mushroom is the poisonous kind (2D: 0.15) */
  toxicChance: 0.15,
  /** daytime hours for foraging (06:00-18:00) */
  dayStart: 6,
  dayEnd: 18,
} as const;

/** Erosion stage for a game day (mirrors 2D EROSION_STAGE_FIRST_DAY:
 *  stage 1 from day 31, 2 from 61, 3 from 121, 4 from 241). */
export function erosionStageForDay3D(day: number): number {
  const firstDay = [31, 61, 121, 241];
  let stage = 0;
  for (let i = 0; i < firstDay.length; i++) if (day >= firstDay[i]) stage = i + 1;
  return stage;
}

/** Forage find bonus from the erosion stage (+4%/stage, cap +16% —
 *  same numbers as the old 2D forageBonus()). */
export function forageBonus3D(stage: number): number {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  return Math.min(FORAGE3D.erosionPerStage * s, FORAGE3D.erosionMaxBonus);
}

export function isDayForageHour3D(hour: number): boolean {
  return hour >= FORAGE3D.dayStart && hour < FORAGE3D.dayEnd;
}

/** Find chance for one attempt: base 40% +4%/Survival level above
 *  Lv.1 +10% day / -10% night + erosion bonus, capped at 85%. */
export function forageFindChance3D(hour: number, survivalLevel = 1, erosionStage = 0): number {
  const lv = Math.max(0, Math.floor(survivalLevel) - 1);
  return Math.min(
    FORAGE3D.cap,
    FORAGE3D.baseChance +
      FORAGE3D.perLevel * lv +
      (isDayForageHour3D(hour) ? FORAGE3D.dayBonus : FORAGE3D.nightPenalty) +
      forageBonus3D(erosionStage),
  );
}

/**
 * One forage attempt. First roll: found anything (forageFindChance);
 * then the 2D table (berries 40% 1-2, mushroom 25% 1-2, herbs 10%
 * 1, lemongrass 5% 1, branch 10% 1-2, stone 5% 1, worm 5% 1-2);
 * a mushroom is poisonous 15% of the time (separate item id, so
 * the player can see the risk before eating it).
 */
export function rollForageFind(
  rng: () => number,
  hour: number,
  survivalLevel = 1,
  erosionStage = 0,
): ForageResult | null {
  if (rng() >= forageFindChance3D(hour, survivalLevel, erosionStage)) return null;
  const r = rng();
  let id: ForageFindId;
  let count: number;
  if (r < 0.4) { id = 'berries'; count = 1 + Math.floor(rng() * 2); }
  else if (r < 0.65) {
    count = 1 + Math.floor(rng() * 2);
    id = rng() < FORAGE3D.toxicChance ? 'mushroom_toxic' : 'mushroom';
  } else if (r < 0.75) { id = 'herbs'; count = 1; }
  else if (r < 0.8) { id = 'lemongrass'; count = 1; }
  else if (r < 0.9) { id = 'branch'; count = 1 + Math.floor(rng() * 2); }
  else if (r < 0.95) { id = 'stone'; count = 1; }
  else { id = 'worm'; count = 1 + Math.floor(rng() * 2); }
  return { id, count };
}

/** Eating a poisonous mushroom raw: always sickens (B42 — a
 *  poisonous mushroom is never a gamble, unlike raw meat's 60%).
 *  Poison on the 3D deep.poison scale (raw meat is +45); stale
 *  hurts more, rotten most of all. Cooking removes it entirely
 *  (the grilled-mushroom recipe in cooking3d.ts). */
export function toxicMushroomEat3D(stage: 'fresh' | 'stale' | 'rotten'): { food: number; hp: number; poison: number } {
  if (stage === 'fresh') return { food: 15, hp: -5, poison: 30 };
  if (stage === 'stale') return { food: 8, hp: -5, poison: 40 };
  return { food: 5, hp: -5, poison: 50 };
}

// --- Traps ------------------------------------------------------------------

export type TrapKind3D = 'snare' | 'bird';
export type TrapAnimalId3D = 'mouse' | 'bird' | 'rabbit' | 'squirrel';
/** Bait item ids a trap accepts (worms dug/foraged, or berries). */
export type TrapBait3D = 'worm' | 'berries';

export interface TrapAnimal3D {
  id: TrapAnimalId3D;
  name: string;
  /** Survival level needed before this animal can be caught */
  minLevel: number;
  /** raw-meat portions the animal gives when collected */
  meat: number;
  /** relative weight in the catch roll, per trap kind (mirrors 2D) */
  w: Record<TrapKind3D, number>;
}

export const TRAP_ANIMALS_3D: TrapAnimal3D[] = [
  { id: 'mouse', name: 'Chuột', minLevel: 1, meat: 1, w: { snare: 0.55, bird: 0.3 } },
  { id: 'bird', name: 'Chim', minLevel: 2, meat: 1, w: { snare: 0, bird: 0.35 } },
  { id: 'rabbit', name: 'Thỏ', minLevel: 3, meat: 2, w: { snare: 0.3, bird: 0.1 } },
  { id: 'squirrel', name: 'Sóc', minLevel: 5, meat: 1, w: { snare: 0.15, bird: 0.25 } },
];

export function trapAnimalById3D(id: TrapAnimalId3D): TrapAnimal3D {
  return TRAP_ANIMALS_3D.find((a) => a.id === id) ?? TRAP_ANIMALS_3D[0];
}

export const TRAP_KIND_NAME_3D: Record<TrapKind3D, string> = {
  snare: 'Bẫy thỏ',
  bird: 'Bẫy chim',
};

export const TRAP_KIND_ITEM_3D: Record<TrapKind3D, string> = {
  snare: 'trap_snare',
  bird: 'trap_bird',
};

/** Craft cost of each trap (paid in the [C] craft modal). */
export const TRAP_CRAFT_3D: Record<TrapKind3D, { branch: number; rope: number; thread: number; minSurvival: number }> = {
  // Bẫy thỏ (2D snare: twine + stick — 3D: 2 cành + 1 dây thừng).
  snare: { branch: 2, rope: 1, thread: 0, minSurvival: 1 },
  // Bẫy chim (2D cage, rẻ hơn: 1 cành + 1 chỉ thay vì dây thừng).
  bird: { branch: 1, rope: 0, thread: 1, minSurvival: 1 },
};

export const TRAPS3D = {
  /** max traps placed at once (2D allows 10; 3D caps at 5 — see header) */
  maxTraps: 5,
  /** [E] reach for a placed trap, metres (same as farm plots) */
  reach: 2.8,
  /** base catch chance per daily check (mirrors 2D TRAP_BASE_CHANCE) */
  baseChance: 0.25,
  /** extra catch chance per Survival level above Lv.1 */
  perLevel: 0.03,
  /** site bonus: trap sits in grass/park landuse */
  grassBonus: 0.15,
  /** site bonus: water within 8 m (mirrors 2D TRAP_SITE_BONUS) */
  waterBonus: 0.15,
  /** bait bonus: a worm (mirrors 2D — worms are the best bait) */
  wormBonus: 0.15,
  /** bait bonus: berries */
  berriesBonus: 0.1,
  /** catch bonus per live animal within 25 m, capped */
  perAnimal: 0.05,
  animalBonusCap: 0.15,
  /** radius (m) that counts animals toward the density bonus */
  animalRadius: 25,
  /** hard cap, same as foraging/fishing */
  cap: 0.85,
  /** chance a trap breaks after a catch (else it stays, unbaited) */
  breakChance: 0.5,
  /** XP for collecting a catch */
  xpPerCatch: 25,
  /** XP for placing a trap */
  xpPerPlace: 10,
} as const;

export interface Trap3D {
  /** stable id (survives array filters — the scene references it by id) */
  id: number;
  x: number;
  z: number;
  kind: TrapKind3D;
  /** bait item id or null = unbaited (an unbaited trap never catches) */
  bait: TrapBait3D | null;
  /** in-game day the trap was placed */
  placedDay: number;
  /** last in-game day this trap rolled a catch check */
  lastCheckDay: number;
  /** the animal waiting in the trap (null = nothing caught yet) */
  caught: TrapAnimalId3D | null;
  /** zone slug the trap was placed in (old saves omit it: treated as
   *  the current zone, like farm plots / campfires / generators) */
  zone?: string;
  /** site bonus locked in at placement (grass +15% / water +15% —
   *  stored, not recomputed: a trap in another zone cannot be
   *  re-checked against the current zone's map on day ticks) */
  siteBonus?: number;
}

export function newTrap3D(id: number, x: number, z: number, kind: TrapKind3D, day: number, zone?: string, siteBonus = 0): Trap3D {
  return { id, x, z, kind, bait: null, placedDay: day, lastCheckDay: day, caught: null, zone, siteBonus };
}

/** Catch chance for one daily check: base 25% +3%/Survival level
 *  above Lv.1 + site bonus (grass/water) + bait bonus + animal
 *  density bonus, capped at 85%. */
export function trapCatchChance3D(
  survivalLevel = 1,
  siteBonus = 0,
  baitBonus = 0,
  animalBonus = 0,
): number {
  const lv = Math.max(0, Math.floor(survivalLevel) - 1);
  return Math.min(
    TRAPS3D.cap,
    TRAPS3D.baseChance + TRAPS3D.perLevel * lv + siteBonus + baitBonus + animalBonus,
  );
}

/** Bait bonus for the bait currently in the trap (0 when unbaited). */
export function trapBaitBonus3D(bait: TrapBait3D | null): number {
  if (bait === 'worm') return TRAPS3D.wormBonus;
  if (bait === 'berries') return TRAPS3D.berriesBonus;
  return 0;
}

/** Animal-density bonus: +5% per live animal nearby, capped +15%. */
export function trapAnimalBonus3D(animalCount: number): number {
  return Math.min(TRAPS3D.animalBonusCap, TRAPS3D.perAnimal * Math.max(0, Math.floor(animalCount)));
}

/** Pick which animal a successful catch is: level-gated, weighted
 *  by trap kind (mirrors the 2D table). Returns null when no animal
 *  is eligible at this level for this kind (cannot happen for the
 *  shipped kinds — mouse is always eligible — but kept total). */
export function pickTrapAnimal3D(rng: () => number, survivalLevel: number, kind: TrapKind3D): TrapAnimalId3D | null {
  const level = Math.max(1, Math.floor(survivalLevel));
  const pool = TRAP_ANIMALS_3D.filter((a) => level >= a.minLevel && a.w[kind] > 0);
  let total = 0;
  for (const a of pool) total += a.w[kind];
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const a of pool) {
    roll -= a.w[kind];
    if (roll <= 0) return a.id;
  }
  return pool[pool.length - 1].id;
}

/** Does the trap break after this catch? 50% (vanilla wear). */
export function trapBreaksAfterCatch3D(rng: () => number): boolean {
  return rng() < TRAPS3D.breakChance;
}

export interface TrapWorld3D {
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
  /** metres from the road surface edge (negative = on the road) */
  roadEdgeDist(x: number, z: number): number;
  builtNear(x: number, z: number, r: number): boolean;
  trapNear(x: number, z: number, r: number): boolean;
  inBounds(x: number, z: number): boolean;
}

/** Is this spot a legal place to set a trap? Pure, so the check
 *  script can test it (mirrors canDigAt3D: no water / indoors /
 *  road / built-on / on top of another trap; plus the 5-trap cap). */
export function canPlaceTrapAt3D(
  x: number,
  z: number,
  world: TrapWorld3D,
  trapCount: number,
): { ok: boolean; reason: string } {
  if (trapCount >= TRAPS3D.maxTraps) return { ok: false, reason: `Đã đặt tối đa ${TRAPS3D.maxTraps} bẫy!` };
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đặt bẫy được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Không đặt bẫy được trong nhà' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đặt bẫy được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.trapNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có bẫy rồi' };
  return { ok: true, reason: '' };
}

/** One-line state for the interact prompt / trap list. */
export function trapLabel3D(t: Trap3D): string {
  const kind = TRAP_KIND_NAME_3D[t.kind];
  if (t.caught) return `${kind}: đã dính ${trapAnimalById3D(t.caught).name}! [E] thu hoạch`;
  if (!t.bait) return `${kind}: chưa có mồi [E] đặt mồi / nhặt lại`;
  const baitName = t.bait === 'worm' ? 'Giun' : 'Quả dại';
  return `${kind}: có mồi (${baitName}) — kiểm tra mỗi ngày`;
}

/**
 * Roll the daily catch check for every baited, empty trap whose
 * last check was before `today`. `site` supplies the per-trap
 * bonuses (grass/water/animal density) — the caller owns the map
 * lookups, this function owns the roll. Unbaited traps and traps
 * that already hold a catch are left alone (an unbaited trap's
 * check stays pending until it is baited). Returns the traps that
 * caught something today. `rng` is injected so checks stay
 * deterministic.
 */
export function tickTrapDay(
  traps: Trap3D[],
  today: number,
  survivalLevel: number,
  site: (t: Trap3D) => { siteBonus: number; animalBonus: number },
  rng: () => number,
): Trap3D[] {
  const caught: Trap3D[] = [];
  for (const t of traps) {
    if (t.caught || !t.bait || t.lastCheckDay >= today) continue;
    t.lastCheckDay = today;
    const s = site(t);
    const chance = trapCatchChance3D(survivalLevel, s.siteBonus, trapBaitBonus3D(t.bait), s.animalBonus);
    if (rng() >= chance) continue;
    const animal = pickTrapAnimal3D(rng, survivalLevel, t.kind);
    if (!animal) continue;
    t.caught = animal;
    t.bait = null;
    caught.push(t);
  }
  return caught;
}

/** Advance every trap by whole in-game days (same funnel as
 *  advancePlots: day jumps from debug set-day / sleep / natural
 *  rollover all come through here, one daily roll per trap). */
export function advanceTraps(
  traps: Trap3D[],
  days: number,
  today: number,
  survivalLevel: number,
  site: (t: Trap3D) => { siteBonus: number; animalBonus: number },
  rng: () => number,
): Trap3D[] {
  const caught: Trap3D[] = [];
  const n = Math.max(0, Math.floor(days));
  for (let d = 0; d < n; d++) {
    // Each day rolls with that day's date: day (today - n + 1 + d).
    caught.push(...tickTrapDay(traps, today - n + 1 + d, survivalLevel, site, rng));
  }
  return caught;
}

// --- Per-zone save store (loop3-gen-vanish pattern) -------------------------
// The live trap meshes are wiped by clearAll() on every loadZone, so
// this plain-data store — one entry per placed trap, tagged with its
// zone — is what survives zone changes and what saveGame serialises.

export type PlacedTrapSave = Trap3D;

/** Snapshot the live traps of one zone into the store, replacing
 *  that zone's stored entries. Returns the new store (the input
 *  array is not mutated). */
export function snapshotTrapStore(
  store: PlacedTrapSave[],
  zone: string,
  live: Trap3D[],
): PlacedTrapSave[] {
  const kept = store.filter((t) => (t.zone ?? zone) !== zone);
  for (const t of live) {
    kept.push({ ...t, x: +t.x.toFixed(1), z: +t.z.toFixed(1), zone });
  }
  return kept;
}

/** Traps stored for one zone — what loadZone re-places there. */
export function trapsForZone(store: PlacedTrapSave[], zone: string): PlacedTrapSave[] {
  return store.filter((t) => (t.zone ?? zone) === zone);
}

/** Merge a save's trap list into the store (same dedup rule as
 *  mergeGeneratorSave: same zone, < 0.6 m away keeps the store
 *  entry). Old saves' zone-less entries belong to the save's zone. */
export function mergeTrapSave(
  store: PlacedTrapSave[],
  list: unknown,
  fallbackZone: string,
): PlacedTrapSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<Trap3D>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.kind !== 'snare' && e.kind !== 'bird') continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((t) => (t.zone ?? fallbackZone) === zone && Math.hypot(t.x - (e.x as number), t.z - (e.z as number)) < 0.6)) continue;
    out.push({
      id: typeof e.id === 'number' ? e.id : Date.now() + out.length,
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      kind: e.kind,
      bait: e.bait === 'worm' || e.bait === 'berries' ? e.bait : null,
      placedDay: typeof e.placedDay === 'number' ? e.placedDay : 1,
      lastCheckDay: typeof e.lastCheckDay === 'number' ? e.lastCheckDay : 1,
      caught: e.caught === 'mouse' || e.caught === 'bird' || e.caught === 'rabbit' || e.caught === 'squirrel' ? e.caught : null,
      zone,
      siteBonus: typeof e.siteBonus === 'number' && Number.isFinite(e.siteBonus) ? Math.max(0, Math.min(0.3, e.siteBonus)) : 0,
    });
  }
  return out;
}

// --- Trap [E] entry (S5) ------------------------------------------------------
// S5: entry 'trap' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerTrapInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryTrapInteract() cũ ở main3d.ts.
// Logic giữ nguyên từng nhánh: thu hoạch / đặt mồi / nhặt lại /
// báo tỉ lệ dính / đặt bẫy đang cầm. Mọi thứ main3d sở hữu
// (bẫy đã đặt, túi đồ, state, toast, visual, save) đi qua
// TrapInteractHost gắn trên InteractCtx — module này vẫn thuần,
// không import main3d, không chạm DOM/THREE.

/** Những gì logic bẫy cần từ thế giới game — main3d bind 1 lần ở
 *  boot (trapHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryTrapInteract3D mà không cần browser. */
export interface TrapInteractHost {
  /** Bẫy đã đặt gần (x, z) nhất trong tầm TRAPS3D.reach, null nếu không có. */
  nearestTrap(x: number, z: number): Trap3D | null;
  /** Điểm đặt đồ trước mặt người chơi (chân người chơi). */
  digSpot(): { x: number; z: number };
  /** (x, z) có phải đất hái lượm (cỏ/công viên) không? */
  isForageGround(x: number, z: number): boolean;
  /** Đặt bẫy ở (x, z) có hợp lệ không (số bẫy hiện tại tính trong này). */
  placeCheck(x: number, z: number): { ok: boolean; reason: string };
  /** Số bẫy đã đặt (cho prompt/toast "n/5"). */
  trapCount(): number;
  /** Một tủ/cửa trong tầm đang chiếm [E] trước bẫy đã đặt. */
  blockedByContainerOrDoor(): boolean;
  /** Roll check dính của ngày khi người chơi vừa đi tới bẫy. */
  checkOnApproach(t: Trap3D): void;
  /** Site bonus (+15% cỏ / +15% gần nước) khóa lúc đặt ở (x, z). */
  siteBonusAt(x: number, z: number): number;
  /** Bonus mật độ thú sống quanh bẫy (chỉ có nghĩa ở quận hiện tại). */
  animalBonus(t: Trap3D): number;
  /** Cấp Sinh tồn hiệu dụng (đã tính nghề). */
  survivalLevel(): number;
  /** Cấp id ổn định tiếp theo cho bẫy mới đặt. */
  nextTrapId(): number;
  /** Thêm bẫy mới vào danh sách live. */
  addTrap(t: Trap3D): void;
  /** Gỡ bẫy đã nhặt lại / hỏng khỏi danh sách live. */
  removeTrap(t: Trap3D): void;
  /** Bẫy đổi trạng thái: bump trapVersion + refresh visual. */
  trapChanged(): void;
  /** Túi còn chỗ cho thêm extraWeightKg kg nữa không? */
  fits(extraWeightKg: number): boolean;
  /** Cân nặng / tên hiển thị của 1 item (bảng ITEMS ở main3d). */
  itemWeight(id: string): number;
  itemName(id: string): string;
  addItem(id: string, qty: number): boolean;
  removeItem(id: string, qty: number): boolean;
  toast(msg: string): void;
  chime(): void;
  addSurvivalXp(n: number): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
  /** Slug quận hiện tại (ghi lên bẫy mới đặt). */
  zoneSlug(): string;
}

/** Hành động [E] của bẫy — dùng chung cho entry registry và
 *  autotest (đường chạy thật, không gọi vòng qua tryInteractE để
 *  tránh entry khác tranh [E] trong test). Trả true khi bẫy đã xử
 *  lý [E] (thu hoạch / mồi / nhặt / báo tỉ lệ / đặt); false khi
 *  không có việc bẫy ở đây. */
export function tryTrapInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.trap;
  if (!host || host.blocked()) return false;
  const t = host.nearestTrap(ctx.px, ctx.pz);
  // A container or door in reach claims [E] first (the prompt chain
  // shows those over the trap prompt, so [E] must agree — a trap
  // next to a house door is collected once you step away from it).
  if (t && host.blockedByContainerOrDoor()) return false;
  if (t) {
    host.checkOnApproach(t);
    if (t.caught) {
      const animal = trapAnimalById3D(t.caught);
      const gives: [string, number][] = [['raw_meat', animal.meat]];
      if (t.caught === 'rabbit') gives.push(['rabbit_pelt', 1]);
      if (t.caught === 'bird') gives.push(['feather', 2]);
      // Check the whole yield fits BEFORE adding anything — a
      // partial add would dupe meat if the player re-presses [E].
      const yieldWeight = gives.reduce((s, [id, qty]) => s + host.itemWeight(id) * qty, 0);
      if (!host.fits(yieldWeight)) {
        host.toast('⚠️ Túi quá nặng — không thu hoạch được, dọn chỗ rồi bấm [E] lại!');
        return true;
      }
      for (const [id, qty] of gives) host.addItem(id, qty);
      t.caught = null;
      host.addSurvivalXp(TRAPS3D.xpPerCatch);
      host.chime();
      const yieldText = gives.map(([id, qty]) => `+${qty} ${host.itemName(id)}`).join(' ');
      if (trapBreaksAfterCatch3D(Math.random)) {
        host.removeTrap(t);
        host.toast(`🪤 Thu hoạch ${yieldText} — bẫy đã hỏng sau khi dính!`);
      } else {
        host.toast(`🪤 Thu hoạch ${yieldText}! Bẫy còn dùng được — đặt mồi [E] để bẫy tiếp.`);
      }
      host.trapChanged();
      host.persist();
      return true;
    }
    if (!t.bait) {
      // Bait it (worm first — best bait), else pick it back up.
      if (ctx.countItem('worm') > 0) {
        host.removeItem('worm', 1);
        t.bait = 'worm';
        host.trapChanged();
        host.toast(`🪤 Đã đặt mồi Giun (+${Math.round(TRAPS3D.wormBonus * 100)}% dính) — kiểm tra lại ngày mai!`);
        host.persist();
        return true;
      }
      if (ctx.countItem('berries') > 0) {
        host.removeItem('berries', 1);
        t.bait = 'berries';
        host.trapChanged();
        host.toast(`🪤 Đã đặt mồi Quả dại (+${Math.round(TRAPS3D.berriesBonus * 100)}% dính) — kiểm tra lại ngày mai!`);
        host.persist();
        return true;
      }
      if (host.addItem(TRAP_KIND_ITEM_3D[t.kind], 1)) {
        host.removeTrap(t);
        host.trapChanged();
        host.toast(`🪤 Đã nhặt lại ${TRAP_KIND_NAME_3D[t.kind]} (chưa có mồi — cần Giun/Quả dại để đặt mồi).`);
        host.persist();
      }
      return true;
    }
    const chance = trapCatchChance3D(host.survivalLevel(), t.siteBonus ?? 0, trapBaitBonus3D(t.bait), host.animalBonus(t));
    host.toast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã có mồi (${t.bait === 'worm' ? 'Giun' : 'Quả dại'}) — tỉ lệ dính ${Math.round(chance * 100)}%/ngày, kiểm tra lại ngày mai.`);
    return true;
  }
  // Place a held trap (snare first) on forage ground only — traps
  // belong in grass/woods, and gating on park/grass keeps a held
  // trap from stealing [E] off doors, containers and portals in town.
  const kind: TrapKind3D | null = ctx.countItem('trap_snare') > 0 ? 'snare' : ctx.countItem('trap_bird') > 0 ? 'bird' : null;
  if (!kind) return false;
  const spot = host.digSpot();
  if (!host.isForageGround(spot.x, spot.z)) return false;
  const chk = host.placeCheck(spot.x, spot.z);
  if (!chk.ok) { host.toast(`🪤 ${chk.reason}`); return true; }
  host.removeItem(TRAP_KIND_ITEM_3D[kind], 1);
  const trap = newTrap3D(host.nextTrapId(), spot.x, spot.z, kind, ctx.day, host.zoneSlug(), host.siteBonusAt(spot.x, spot.z));
  host.addTrap(trap);
  host.trapChanged();
  host.addSurvivalXp(TRAPS3D.xpPerPlace);
  host.chime();
  host.toast(`🪤 Đã đặt ${TRAP_KIND_NAME_3D[kind]} (${host.trapCount()}/${TRAPS3D.maxTraps})! Đặt mồi [E] (Giun/Quả dại) để bắt đầu bẫy.`);
  host.persist();
  return true;
}

/** Đăng ký entry 'trap' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 80, radius TRAPS3D.reach, group 'placed' — giữ nguyên
 *  thứ tự thật (sau vehicle 70, trước rain-barrel 85). */
export function registerTrapInteracts(): void {
  registerInteract({
    id: 'trap', priority: 80, group: 'placed', radius: TRAPS3D.reach,
    find: (ctx) => {
      const host = ctx.trap;
      if (!host) return null;
      const t = host.nearestTrap(ctx.px, ctx.pz);
      if (t) return { id: `trap:${t.x},${t.z}`, dist: Math.hypot(t.x - ctx.px, t.z - ctx.pz), data: t };
      // Đặt bẫy đang cầm: chỉ trên đất hái lượm (tryTrapInteract3D
      // trả false ngoài bãi cỏ — [E] không bị bẫy cầm tay cướp
      // khỏi cửa/tủ/cổng trong phố); đặt hỏng (đủ bẫy / sát nhau)
      // thì vẫn chiếm [E] để báo lý do.
      if (ctx.countItem('trap_snare') <= 0 && ctx.countItem('trap_bird') <= 0) return null;
      const spot = host.digSpot();
      if (!host.isForageGround(spot.x, spot.z)) return null;
      return { id: 'trap-place', dist: 0 };
    },
    prompt: (_t, ctx) => {
      // loop4-forage: a trap in reach claims [E] first (collect /
      // bait / pick up); holding a crafted trap offers to place it.
      const host = ctx.trap;
      if (!host) return null;
      const nt = host.nearestTrap(ctx.px, ctx.pz);
      if (nt) return `🪤 [E] ${trapLabel3D(nt)}`;
      if (ctx.countItem('trap_snare') > 0 || ctx.countItem('trap_bird') > 0) {
        const spot = host.digSpot();
        // Placement is offered on forage ground only (see
        // tryTrapInteract3D).
        const chk = host.isForageGround(spot.x, spot.z)
          ? host.placeCheck(spot.x, spot.z)
          : { ok: false, reason: '' };
        if (chk.ok) return `🪤 [E] Đặt ${ctx.countItem('trap_snare') > 0 ? 'Bẫy thỏ' : 'Bẫy chim'} ở đây (${host.trapCount()}/${TRAPS3D.maxTraps})`;
      }
      return null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryTrapInteract3D(ctx); },
  });
}

// --- Forage [E] entry (S6c2) -----------------------------------------------
// S6c2: entry 'forage' sống ở đây (cùng module với bẫy từ S5), đăng
// ký ở boot trong main3d.ts (registerForageInteracts) — thay cho
// entry inline trong registerAllInteracts() + tryForageInteract()
// cũ ở main3d.ts. Logic giữ nguyên: trên đất hái lượm (cỏ/công
// viên) thì [E] hái 30 phút game (tiến đồng hồ + medical tick +
// roll tỉ lệ theo giờ + cấp Sinh tồn + giai đoạn xói mòn). Mọi thứ
// main3d sở hữu (đất hái lượm, đồng hồ, medical tick, túi đồ) đi
// qua ForageInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic hái lượm cần từ thế giới game — main3d bind 1
 *  lần ở boot (forageHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryForageInteract3D mà không cần browser. */
export interface ForageInteractHost {
  /** (x, z) có phải đất hái lượm (cỏ/công viên) không? */
  isForageGround(x: number, z: number): boolean;
  /** Cấp Sinh tồn hiệu dụng (đã tính nghề). */
  survivalLevel(): number;
  /** Tiến đồng hồ game thêm minutes (kèm toast sang ngày mới). */
  advanceClock(minutes: number): void;
  /** Medical tick sau khi hái (trả true khi nhiễm Knox giết chết). */
  advanceMedical(minutes: number): boolean;
  /** Chết vì nhiễm Knox trong lúc hái lượm (game over). */
  gameOver(msg: string): void;
  addItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi lần hái. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
  /** Đang lái xe (find trả null để resolve đi tiếp xuống dưới). */
  driving(): boolean;
}

/** Foraging [E] action — dùng chung cho entry registry và autotest
 *  (đường chạy thật, không gọi vòng qua tryInteractE để tránh entry
 *  khác tranh [E] trong test). Returns true when the player is on
 *  forage ground (the attempt ran — found or not); false elsewhere
 *  (the caller falls through to fishing). One attempt advances the
 *  game clock 30 minutes (the same wrap + medical tick as
 *  sleep/cooking jumps) and rolls find chance by hour + Survival
 *  level + erosion stage. */
export function tryForageInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.forage;
  if (!host || host.blocked()) return false;
  if (!host.isForageGround(ctx.px, ctx.pz)) return false;
  const hour = Math.floor(ctx.gameMinutes / 60) % 24;
  const chance = forageFindChance3D(hour, host.survivalLevel(), erosionStageForDay3D(ctx.day));
  host.advanceClock(FORAGE3D.minutes);
  if (host.advanceMedical(FORAGE3D.minutes)) { host.gameOver('☣️ Chết vì nhiễm Knox trong lúc hái lượm'); host.persist(); return true; }
  const found = rollForageFind(Math.random, hour, host.survivalLevel(), erosionStageForDay3D(ctx.day));
  host.addSurvivalXp(FORAGE3D.xpPerAttempt);
  if (!found) {
    host.toast(`🌿 Hái lượm 30 phút — không tìm thấy gì (tỉ lệ ${Math.round(chance * 100)}% lúc này)${isDayForageHour3D(hour) ? '' : ' · Ban đêm khó tìm hơn, thử lại ban ngày'}.`);
  } else if (host.addItem(found.id, found.count)) {
    host.addSurvivalXp(FORAGE3D.xpPerFind);
    host.chime();
    const names: Record<string, string> = {
      berries: 'Quả dại', mushroom: 'Nấm', mushroom_toxic: 'Nấm độc ☠️',
      herbs: 'Thảo mộc', lemongrass: 'Sả chanh', branch: 'Cành cây',
      stone: 'Đá', worm: 'Giun',
    };
    host.toast(found.id === 'mushroom_toxic'
      ? `🌿 Hái được +${found.count} Nấm độc! Ăn sống sẽ ngộ độc — nướng [K] cho an toàn.`
      : `🌿 Hái được +${found.count} ${names[found.id]}!`);
  }
  host.persist();
  return true;
}

/** Đăng ký entry 'forage' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 95, radius 0, group 'terrain' — trên đất hái lượm
 *  (cỏ/công viên) thì [E] hái lượm 30 phút. */
export function registerForageInteracts(): void {
  registerInteract({
    id: 'forage', priority: 95, group: 'terrain', radius: 0,
    find: (ctx) => {
      const host = ctx.forage;
      if (!host) return null;
      // tryForageInteract3D trả false khi đang lái xe nên find cũng
      // null để resolve đi tiếp xuống xác/báo động/câu cá.
      if (host.driving()) return null;
      return host.isForageGround(ctx.px, ctx.pz) ? { id: 'forage', dist: 0 } : null;
    },
    prompt: () => '🌿 [E] Hái lượm (30 phút)',
    canAct: () => true,
    act: (_t, ctx) => { tryForageInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `traps` sống ở đây, đăng ký ở boot trong main3d.ts
// (registerTrapSave) — thay cho payload inline trong saveGame +
// khối restore trong loadZone. Mảng bẫy plain, mọi quận (không cần
// snapshot per-zone như máy phát — mảng không bị loadZone wipe);
// restore merge từ [] (save là source duy nhất), nextTrapId chạy
// tiếp sau id lớn nhất để id ổn định qua các lần load.
export interface TrapSaveHost {
  traps(): Trap3D[];
  setTraps(t: Trap3D[]): void;
  setNextTrapId(n: number): void;
  setTrapLastDay(n: number): void;
}
export function registerTrapSave(): void {
  registerSaveFragment({
    id: 'traps', keys: ['traps'], phase: 'main',
    save: (ctx: SaveCtx) => ({ traps: ctx.traps!.traps() }),
    restore: (data, ctx) => {
      const h = ctx.traps!;
      if (Array.isArray(data.traps)) {
        h.setTraps(mergeTrapSave([], data.traps, ctx.saveZone));
        h.setNextTrapId(h.traps().reduce((m, t) => Math.max(m, t.id), 0) + 1);
        h.setTrapLastDay(ctx.day);
      }
    },
  });
}
