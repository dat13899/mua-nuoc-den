// Nuôi gà lấy trứng 3D (đợt 5 — farm animals theo chuẩn Project
// Zomboid B42). Pure TypeScript (no three.js, no DOM) so node checks
// can bundle it directly — same pattern as cat3d.ts. The live meshes
// + per-frame step call live in main3d.ts / worldSim3d.ts (chickens
// MUST live in main3d's plain `chickens` array, NOT in worldMgr:
// clearAll() on every loadZone would wipe them, exactly like
// dogs/cats). Coops live in main3d's plain `coops` array the same way.
//
// Số liệu theo B42 farm animals (gà mái đẻ trứng, gà trống + gà mái
// sinh sản, gà cần ăn/uống, chuồng bẩn thì gà bệnh), cân bằng cho
// game này — ghi rõ:
// - 3 gà hoang/quận; thuần bằng Gạo (thóc — nguyên liệu có sẵn),
//   40% lần cho ăn đầu, +20%/lần sau (60/80/100%), tối đa 4 lần cho
//   ăn — cho ăn đủ 4 lần mà vẫn trượt thì đếm lại từ đầu (như mèo).
// - Gà thuần KHÔNG đi theo người chơi qua quận (khác chó/mèo) — gà
//   ở lại chuồng/quận của nó, đúng kiểu gia súc B42: người chơi phải
//   quay lại chuồng để cho ăn / thu trứng.
// - Gà mái CHỈ đẻ khi có chuồng: chuồng chế [C] 6 Ván gỗ + 6 Đinh,
//   cần Chế tạo 2 (rẻ hơn thùng mưa để làm sớm được). Gà mái trưởng
//   thành (20–400 ngày tuổi), đã thuần, ở trong chuồng, Đói > 30,
//   Khát > 30, không bệnh, chuồng chưa đầy trứng (tối đa 6) → 90%
//   đẻ 1 trứng/ngày vào chuồng. Gà không có chuồng KHÔNG đẻ.
// - Sinh sản: chuồng có ≥1 gà trống + ≥1 gà mái trưởng thành đã
//   thuần, còn chỗ (tối đa 6 gà/chuồng) → 15%/ngày nở 1 gà con
//   (giới tính 50/50). Gà con 20 ngày thì trưởng thành.
// - Gà già > 400 ngày thì NGỪNG ĐẺ — thịt lấy 2 Thịt gà (gà con 1).
// - Ăn/uống: gà thuần đói −4/giờ, khát −5/giờ. Gà trong chuồng ăn
//   từ máng (1 Gạo = 1 kg thức ăn, máng tối đa 10 kg; gà ăn 0,05 kg
//   mỗi giờ khi đói < 100, hồi +8 Đói) và uống từ máng nước (1 Chai
//   nước suối = +50 nước, tối đa 100; gà uống 2 nước mỗi giờ khi
//   khát < 100, hồi +15 Khát). Hết thức ăn/nước thì gà đói/khát dần.
//   Gà không có chuồng thì KHÔNG tự kiếm ăn được — người chơi cho ăn
//   Gạo trực tiếp qua modal (+30 Đói/lần, như cho mèo ăn).
// - Chuồng bẩn: mỗi gà trong chuồng làm sạch −1/giờ. Sạch < 30 → mỗi
//   gà 10%/giờ đổ bệnh; gà bệnh không đẻ, đói nhanh ×1,5; khỏi khi
//   chuồng sạch ≥ 60 và gà no > 50 liên tục 12 giờ. Dọn chuồng qua
//   modal (sạch về 100, không tốn đồ — tốn công quay lại).
// - Đói/khát 0 liên tục 24 giờ → gà CHẾT (không bỏ đi như mèo —
//   gà nuôi nhốt không tự kiếm ăn được).
// - Ồn: gà mái cục tác khi zombie trong 20m (25% mỗi lần thử, nghỉ
//   120 giây giữa các lần thử) → tiếng động kéo zombie trong 10m
//   (NHỎ hơn chó sủa 30m — gà ồn ít hơn chó).
// - HP 10 (1 phát cắn zombie 10 dmg là chết); gà hoang bỏ chạy khi
//   người lại gần 3m hoặc zombie lại gần 8m.
// - Vanilla B42 không có gà thuần bằng gạo cho ăn tay (bắt bằng bẫy
//   / mua) nên tỉ lệ thuần + cơ chế máng ăn là của riêng game này,
//   không đối chiếu vanilla được — ghi rõ để đợt sau khỏi nhầm là
//   "sai vanilla".

import type { SpatialIndex } from './spatial3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';

/** One chicken as plain data (the scene's mesh in main3d.ts carries
 *  exactly these fields + THREE bookkeeping). */
export interface ChickenState3D {
  id: number;
  name: string;
  x: number;
  z: number;
  /** 'hen' lays eggs, 'rooster' enables breeding */
  sex: 'hen' | 'rooster';
  /** days since hatching (adult at 20, stops laying past 400) */
  ageDays: number;
  /** absolute day ageDays was last advanced (hourly tick ages) */
  ageLastDay: number;
  /** following the player (true) or a wild stray (false) */
  tamed: boolean;
  /** feeds given in the current taming round (0–4) */
  feeds: number;
  /** 0–100; a tamed chicken loses 4/hour and dies at 0 for 24h */
  hunger: number;
  /** 0–100; a tamed chicken loses 5/hour */
  thirst: number;
  /** sick chickens don't lay and starve 1.5x faster */
  sick: boolean;
  /** consecutive hours clean + fed while sick (12 → cured) */
  sickHours: number;
  /** consecutive hours with hunger 0 or thirst 0 (24 → dies) */
  starveHours: number;
  /** last day this hen laid an egg (1 egg/day max) */
  lastLaidDay: number;
  /** coop this chicken lives in (null = loose, no laying) */
  coopId: number | null;
  alive: boolean;
  /** zone slug the chicken belongs to (tamed chickens do NOT
   *  travel — they stay in their zone/coop, unlike dogs/cats) */
  zone: string;
  /** movement state: follow the player (loose, no coop) / stay
   *  near the coop / wander / flee a zombie or the player */
  state: 'follow' | 'coop' | 'wander' | 'flee';
  /** current movement target (world metres) */
  tx: number;
  tz: number;
  /** seconds until a new wander target is picked */
  retarget: number;
  /** hop phase (drives the draw bob) */
  phase: number;
  seed: number;
  vx: number;
  vz: number;
  /** seconds the tamed chicken has made no progress toward the
   *  player while far away (stuck rescue — see tickChicken3D) */
  stuckT?: number;
  /** distance to the follow slot on the previous tick (stuck rescue) */
  lastD?: number;
  /** seconds until the chicken may cluck again */
  cluckCd: number;
  /** seconds until a zombie may bite the chicken again */
  hurtCd: number;
  /** orbit angle around the player while following (radians) */
  prowlAng: number;
  /** 0–10; a zombie bite deals 10 */
  hp: number;
}

/** One chicken coop as plain data (placed by the player with [E]). */
export interface CoopState3D {
  id: number;
  x: number;
  z: number;
  zone: string;
  /** kg of grain in the feeder (1 rice = 1 kg, cap 10) */
  feedKg: number;
  /** 0–100 water in the trough (1 bottle = +50) */
  water: number;
  /** 0–100 cleanliness (each chicken soils −1/hour) */
  cleanliness: number;
  /** eggs stored in the coop, waiting to be collected (cap 6) */
  eggs: number;
}

export const CHICKEN3D = {
  /** wild strays per zone */
  perZone: 3,
  /** tame chance on the 1st rice feed */
  tameBase: 0.4,
  /** extra tame chance per feed after the 1st */
  tameBonusPerFeed: 0.2,
  /** feeds in one taming round (40/60/80/100%) */
  maxFeeds: 4,
  /** hard cap on the tame roll (the 4th feed is 100%) */
  tameChanceCap: 1.0,
  /** the grain chickens eat (rice = thóc/gạo, already in ITEMS) */
  feedItemId: 'rice',
  /** a tamed chicken clucks when a zombie comes this close (metres) */
  cluckRadius: 20,
  /** chance one cluck check (every 120 s) actually clucks */
  cluckChance: 0.25,
  /** seconds between cluck checks */
  cluckCooldownSec: 120,
  /** how far a cluck pulls zombies (metres — much less than a dog bark's 30) */
  cluckPullRadius: 10,
  /** chicken HP (1 zombie bite of 10 dmg kills it) */
  hpMax: 10,
  /** hunger scale */
  hungerMax: 100,
  /** thirst scale */
  thirstMax: 100,
  /** hunger lost per game hour (tamed chickens only) */
  hungerPerHour: 4,
  /** thirst lost per game hour (tamed chickens only) */
  thirstPerHour: 5,
  /** hunger restored by one rice feed (taming + modal) */
  hungerFeedRestore: 30,
  /** hunger a chicken that was released keeps */
  hungerAfterRelease: 50,
  /** [E] reach for feeding / opening the chicken modal (metres) */
  interactReach: 2.8,
  /** loose follow orbit radius around the player (metres, no coop) */
  prowlRadius: 4,
  /** wander radius around the coop (metres) */
  coopRadius: 6,
  /** follow speed (m/s) */
  followSpeed: 3.0,
  /** wander speed (m/s) */
  wanderSpeed: 1.0,
  /** flee speed (m/s) */
  fleeSpeed: 4.0,
  /** a wild chicken flees the player this close (metres) */
  fleePlayerRadius: 3,
  /** a chicken flees a zombie this close (metres) */
  fleeRadius: 8,
  /** damage one zombie bite deals to a chicken */
  zombieBiteDmg: 10,
  /** seconds between zombie bites on the same chicken */
  zombieBiteCd: 1.1,
  /** wild chickens spawn at least this far from the player (metres) */
  spawnMinPlayerDist: 30,
  /** a tamed chicken farther than this from the player counts as
   *  possibly stuck (rescue check below) */
  stuckRescueDist: 12,
  /** seconds with no progress toward the player before the
   *  stuck rescue teleports the chicken to a walkable spot nearby */
  stuckRescueSec: 5,
  /** age (days) when a chick becomes an adult hen/rooster */
  adultAgeDays: 20,
  /** age (days) when a hen stops laying (butcher her then) */
  oldAgeDays: 400,
  /** daily lay chance for an eligible hen in a coop */
  layChance: 0.9,
  /** max eggs stored in one coop */
  coopEggCap: 6,
  /** max chickens in one coop */
  coopCapacity: 6,
  /** daily hatch chance per coop with rooster + hen */
  hatchChance: 0.15,
  /** feeder capacity (kg of grain) */
  feederCapKg: 10,
  /** grain (kg) one rice adds to the feeder */
  feedKgPerRice: 1,
  /** grain (kg) a chicken eats per hour while hungry */
  feedKgPerHour: 0.05,
  /** hunger restored per hour of eating from the feeder */
  hungerPerFeedHour: 8,
  /** trough capacity (water units) */
  troughCap: 100,
  /** water one bottle adds to the trough */
  waterPerBottle: 50,
  /** water a chicken drinks per hour while thirsty */
  waterPerHour: 2,
  /** thirst restored per hour of drinking from the trough */
  thirstPerDrinkHour: 15,
  /** cleanliness lost per chicken in the coop, per hour */
  dirtPerChickenHour: 1,
  /** cleanliness below this makes chickens sick (10%/hour each) */
  sickCleanliness: 30,
  /** hourly sickness chance per chicken in a dirty coop */
  sickChancePerHour: 0.1,
  /** cleanliness needed for a sick chicken to start recovering */
  recoverCleanliness: 60,
  /** hunger needed for a sick chicken to start recovering */
  recoverHunger: 50,
  /** consecutive clean + fed hours to cure sickness */
  cureHours: 12,
  /** hunger drain multiplier while sick */
  sickHungerMult: 1.5,
  /** consecutive hours at hunger 0 or thirst 0 before the
   *  chicken dies of neglect */
  starveDeathHours: 24,
  /** hunger a hen needs to lay (above this) */
  layMinHunger: 30,
  /** thirst a hen needs to lay (above this) */
  layMinThirst: 30,
  /** raw meat from butchering an adult chicken (chick: 1) */
  butcherMeatAdult: 2,
  butcherMeatChick: 1,
  /** Survival XP for butchering a chicken */
  butcherXp: 10,
  /** Survival XP for taming a chicken */
  tameXp: 25,
  /** craft cost of a coop (see canCraftChickenCoop) */
  craftPlanks: 6,
  craftNails: 6,
  /** minimum Carpentry (Mộc) level to build a coop */
  minCrafting: 2,
  /** Carpentry XP for building a coop */
  craftXp: 40,
  /** minimum spacing between two coops, metres */
  coopSpacing: 3,
  /** a chicken auto-joins a coop this close (metres) */
  coopJoinRadius: 8,
} as const;

/** Chicken names — a chicken keeps its name for life (tamed or wild). */
export const CHICKEN_NAMES_3D = ['Mơ', 'Bông', 'Vàng', 'Cục Tác', 'Ri', 'Choai', 'Đen', 'Trắng'] as const;

/** Name for a chicken id (stable across loads — derived from the id). */
export function chickenNameForId3D(id: number): string {
  return CHICKEN_NAMES_3D[((id % CHICKEN_NAMES_3D.length) + CHICKEN_NAMES_3D.length) % CHICKEN_NAMES_3D.length];
}

/** Tame chance for the feed that just happened: `feeds` is the
 *  count AFTER this feed (1 → 40%, 2 → 60%, 3 → 80%, 4 → 100%). */
export function tameChance3D(feeds: number): number {
  if (feeds < 1) return CHICKEN3D.tameBase;
  return Math.min(CHICKEN3D.tameChanceCap, CHICKEN3D.tameBase + CHICKEN3D.tameBonusPerFeed * (feeds - 1));
}

/** Fresh chicken (spawn). Wild chickens spawn as adults (60–260
 *  days old) so a tamed hen can start laying right away; chicks
 *  only come from breeding (ageDays 0). Sex is 50/50. */
export function newChicken3D(id: number, x: number, z: number, zone: string, rng: () => number): ChickenState3D {
  return {
    id, name: chickenNameForId3D(id), x, z,
    sex: rng() < 0.5 ? 'hen' : 'rooster',
    ageDays: 60 + Math.floor(rng() * 200), ageLastDay: 0,
    tamed: false, feeds: 0, hunger: CHICKEN3D.hungerMax, thirst: CHICKEN3D.thirstMax,
    sick: false, sickHours: 0, starveHours: 0, lastLaidDay: -1, coopId: null,
    hp: CHICKEN3D.hpMax, alive: true,
    zone,
    state: 'wander', tx: x, tz: z, retarget: 2 + rng() * 4,
    phase: rng() * 6.28, seed: rng() * 100, vx: 0, vz: 0,
    cluckCd: 0, hurtCd: 0, prowlAng: rng() * Math.PI * 2,
  };
}

/** Fresh coop (placed by the player). Starts clean, empty feeder /
 *  trough, no eggs. */
export function newCoop3D(id: number, x: number, z: number, zone: string): CoopState3D {
  return { id, x, z, zone, feedKg: 0, water: 0, cleanliness: 100, eggs: 0 };
}

// --- feeding / taming -----------------------------------------------------

export interface FeedChickenResult3D {
  /** true when this feed tamed the chicken */
  tamed: boolean;
  /** the chance this feed rolled against (40/60/80/100%) */
  chance: number;
  /** true when the round is spent (4 failed feeds): the counter
   *  reset to 0 and the player must start a new round */
  reset: boolean;
}

/** Feed one rice to a wild chicken: feeds++, hunger +30, roll
 *  against tameChance3D(feeds). A tamed chicken is fed through the
 *  modal instead (feedTamedChicken3D) — this function refuses a
 *  chicken that is already tamed. Mutates `chicken` in place. */
export function feedChicken3D(chicken: ChickenState3D, roll: number): FeedChickenResult3D {
  if (chicken.tamed) return { tamed: true, chance: 1, reset: false };
  chicken.feeds = Math.min(CHICKEN3D.maxFeeds, chicken.feeds + 1);
  chicken.hunger = Math.min(CHICKEN3D.hungerMax, chicken.hunger + CHICKEN3D.hungerFeedRestore);
  const chance = tameChance3D(chicken.feeds);
  if (roll < chance) {
    chicken.tamed = true;
    chicken.feeds = 0;
    chicken.state = 'follow';
    return { tamed: true, chance, reset: false };
  }
  if (chicken.feeds >= CHICKEN3D.maxFeeds) {
    chicken.feeds = 0;
    return { tamed: false, chance, reset: true };
  }
  return { tamed: false, chance, reset: false };
}

/** Feed one rice to an ALREADY tamed chicken (modal button):
 *  hunger +30, no tame roll. Returns false when the chicken is not
 *  tamed (wild chickens go through feedChicken3D). */
export function feedTamedChicken3D(chicken: ChickenState3D): boolean {
  if (!chicken.tamed) return false;
  chicken.hunger = Math.min(CHICKEN3D.hungerMax, chicken.hunger + CHICKEN3D.hungerFeedRestore);
  return true;
}

/** Release a tamed chicken back to the wild (modal button): it stays
 *  in the current zone as a stray. Returns false when not tamed. */
export function releaseChicken3D(chicken: ChickenState3D): boolean {
  if (!chicken.tamed) return false;
  chicken.tamed = false;
  chicken.feeds = 0;
  chicken.hunger = CHICKEN3D.hungerAfterRelease;
  chicken.thirst = CHICKEN3D.thirstMax;
  chicken.coopId = null;
  chicken.state = 'wander';
  return true;
}

/** Butcher a tamed chicken (modal button): adult → 2 raw_meat,
 *  chick → 1. Returns 0 when the chicken is not tamed (wild
 *  chickens are caught/tamed first, not butchered on the spot). */
export function butcherChicken3D(chicken: ChickenState3D): number {
  if (!chicken.tamed || !chicken.alive) return 0;
  return chicken.ageDays >= CHICKEN3D.adultAgeDays
    ? CHICKEN3D.butcherMeatAdult
    : CHICKEN3D.butcherMeatChick;
}

// --- coop helpers -----------------------------------------------------------

/** Chickens currently assigned to one coop (alive, tamed). */
export function coopChickenCount(chickens: ChickenState3D[], coopId: number): number {
  let n = 0;
  for (const c of chickens) {
    if (c.alive && c.tamed && c.coopId === coopId) n++;
  }
  return n;
}

/** A tamed chicken with no coop auto-joins the nearest coop in the
 *  same zone within CHICKEN3D.coopJoinRadius that still has room.
 *  Returns the coop joined, or null. */
export function assignChickenToCoop3D(
  chicken: ChickenState3D,
  coops: CoopState3D[],
  chickens: ChickenState3D[],
): CoopState3D | null {
  if (!chicken.tamed || !chicken.alive || chicken.coopId != null) return null;
  let best: CoopState3D | null = null;
  let bestD = Infinity;
  for (const coop of coops) {
    if (coop.zone !== chicken.zone) continue;
    if (coopChickenCount(chickens, coop.id) >= CHICKEN3D.coopCapacity) continue;
    const d = Math.hypot(coop.x - chicken.x, coop.z - chicken.z);
    if (d > CHICKEN3D.coopJoinRadius || d >= bestD) continue;
    best = coop;
    bestD = d;
  }
  if (!best) return null;
  chicken.coopId = best.id;
  chicken.state = 'coop';
  return best;
}

/** Collect all eggs stored in a coop (modal button / [E]). Returns
 *  the number of eggs taken (0 when empty). */
export function collectEggs3D(coop: CoopState3D): number {
  const n = coop.eggs;
  coop.eggs = 0;
  return n;
}

/** Add grain to the feeder: 1 rice = 1 kg, cap 10 kg. Returns the
 *  kg actually added. */
export function feedCoop3D(coop: CoopState3D, kg: number): number {
  const add = Math.max(0, Math.min(kg, CHICKEN3D.feederCapKg - coop.feedKg));
  coop.feedKg += add;
  return add;
}

/** Add water to the trough: 1 bottle = +50, cap 100. Returns the
 *  units actually added. */
export function waterCoop3D(coop: CoopState3D, amount: number): number {
  const add = Math.max(0, Math.min(amount, CHICKEN3D.troughCap - coop.water));
  coop.water += add;
  return add;
}

/** Clean a coop (modal button): cleanliness back to 100, no item
 *  cost — the cost is walking back to the coop. */
export function cleanCoop3D(coop: CoopState3D): void {
  coop.cleanliness = 100;
}

/** Craft check for a coop (mirrors canCraftRainBarrel): 6 planks +
 *  6 nails, Crafting 2. */
export function canCraftChickenCoop(
  planks: number,
  nails: number,
  carpentryLevel: number,
): { ok: boolean; reason: string } {
  if (Math.floor(carpentryLevel) < CHICKEN3D.minCrafting) {
    return { ok: false, reason: `Cần Mộc ${CHICKEN3D.minCrafting}` };
  }
  if (planks < CHICKEN3D.craftPlanks) return { ok: false, reason: 'Cần 6 Ván gỗ' };
  if (nails < CHICKEN3D.craftNails) return { ok: false, reason: 'Cần 6 Đinh' };
  return { ok: true, reason: '' };
}

/** Blocker line for the [C] craft modal (same shape as
 *  rainBarrelBlocker): '' when craftable, else what is missing. */
export function chickenCoopBlocker(planks: number, nails: number, carpentryLevel: number): string {
  return canCraftChickenCoop(planks, nails, carpentryLevel).reason;
}

// --- hourly: hunger / thirst / laying / sickness / ageing ------------------

export interface TickChickenHourlyEvents3D {
  /** the chicken died of neglect (24h at hunger 0 or thirst 0) */
  died: boolean;
  /** the hen laid 1 egg into her coop */
  laid: boolean;
  /** the chicken just got sick (dirty coop) */
  gotSick: boolean;
  /** the chicken just recovered (12h clean + fed) */
  cured: boolean;
}

/** One game-hour tick for a tamed chicken: age, eat/drink from the
 *  coop feeder/trough, hunger/thirst decay, sickness, laying.
 *  Wild chickens never starve (they forage). Returns what happened
 *  this hour so the caller can toast/save. */
export function tickChickenHourly3D(
  c: ChickenState3D,
  coops: CoopState3D[],
  day: number,
  rand: () => number,
): TickChickenHourlyEvents3D {
  const ev: TickChickenHourlyEvents3D = { died: false, laid: false, gotSick: false, cured: false };
  if (!c.tamed || !c.alive) return ev;
  // Age: a day boundary may have passed since the last tick.
  if (day > c.ageLastDay) {
    c.ageDays += day - c.ageLastDay;
    c.ageLastDay = day;
  }
  const coop = c.coopId == null ? null : coops.find((k) => k.id === c.coopId) ?? null;
  if (coop && coop.zone !== c.zone) {
    // Coop is in another zone (should not happen — tamed chickens
    // don't travel — but never eat from a far-away coop).
    c.coopId = null;
  }
  const inCoop = coop && coop.zone === c.zone ? coop : null;
  // Eat from the feeder / drink from the trough (coop only).
  if (inCoop) {
    if (c.hunger < CHICKEN3D.hungerMax && inCoop.feedKg >= CHICKEN3D.feedKgPerHour) {
      inCoop.feedKg -= CHICKEN3D.feedKgPerHour;
      c.hunger = Math.min(CHICKEN3D.hungerMax, c.hunger + CHICKEN3D.hungerPerFeedHour);
    }
    if (c.thirst < CHICKEN3D.thirstMax && inCoop.water >= CHICKEN3D.waterPerHour) {
      inCoop.water -= CHICKEN3D.waterPerHour;
      c.thirst = Math.min(CHICKEN3D.thirstMax, c.thirst + CHICKEN3D.thirstPerDrinkHour);
    }
  }
  // Decay (sick chickens starve 1.5x faster).
  const hungerLoss = CHICKEN3D.hungerPerHour * (c.sick ? CHICKEN3D.sickHungerMult : 1);
  c.hunger = Math.max(0, c.hunger - hungerLoss);
  c.thirst = Math.max(0, c.thirst - CHICKEN3D.thirstPerHour);
  // Neglect: 24h at hunger 0 or thirst 0 → dies.
  if (c.hunger <= 0 || c.thirst <= 0) {
    c.starveHours++;
    if (c.starveHours >= CHICKEN3D.starveDeathHours) {
      c.alive = false;
      ev.died = true;
      return ev;
    }
  } else {
    c.starveHours = 0;
  }
  // Sickness: dirty coop → 10%/hour; recovery needs 12h clean + fed.
  if (inCoop) {
    if (!c.sick && inCoop.cleanliness < CHICKEN3D.sickCleanliness && rand() < CHICKEN3D.sickChancePerHour) {
      c.sick = true;
      c.sickHours = 0;
      ev.gotSick = true;
    } else if (c.sick) {
      if (inCoop.cleanliness >= CHICKEN3D.recoverCleanliness && c.hunger > CHICKEN3D.recoverHunger) {
        c.sickHours++;
        if (c.sickHours >= CHICKEN3D.cureHours) {
          c.sick = false;
          c.sickHours = 0;
          ev.cured = true;
        }
      } else {
        c.sickHours = 0;
      }
    }
  }
  // Laying: adult hen, in a coop, fed + watered, healthy, 1/day,
  // 90% — the egg goes into the coop (collect with [E] / modal).
  if (
    c.sex === 'hen' && inCoop && !c.sick
    && c.ageDays >= CHICKEN3D.adultAgeDays && c.ageDays <= CHICKEN3D.oldAgeDays
    && c.hunger > CHICKEN3D.layMinHunger && c.thirst > CHICKEN3D.layMinThirst
    && c.lastLaidDay < day && inCoop.eggs < CHICKEN3D.coopEggCap
    && rand() < CHICKEN3D.layChance
  ) {
    inCoop.eggs++;
    c.lastLaidDay = day;
    ev.laid = true;
  }
  return ev;
}

/** One game-hour tick for a coop: each chicken inside soils it
 *  −1/hour. Called from the hourly callback (not per chicken, so
 *  dirt is counted once per coop). */
export function tickCoopHourly3D(coop: CoopState3D, chickens: ChickenState3D[]): void {
  const n = coopChickenCount(chickens, coop.id);
  coop.cleanliness = Math.max(0, coop.cleanliness - n * CHICKEN3D.dirtPerChickenHour);
}

/** Breeding roll for one coop (hourly): a coop with ≥1 adult tamed
 *  rooster + ≥1 adult tamed hen, with room, hatches 1 chick/day at
 *  15%. Returns the new chick (caller assigns an id + pushes it),
 *  or null. `nextId` is the id the chick will get. */
export function tryHatchChick3D(
  coop: CoopState3D,
  chickens: ChickenState3D[],
  day: number,
  nextId: number,
  rand: () => number,
): ChickenState3D | null {
  if (coopChickenCount(chickens, coop.id) >= CHICKEN3D.coopCapacity) return null;
  let rooster = false;
  let hen = false;
  for (const c of chickens) {
    if (!c.alive || !c.tamed || c.coopId !== coop.id) continue;
    if (c.ageDays < CHICKEN3D.adultAgeDays) continue;
    if (c.sex === 'rooster') rooster = true;
    if (c.sex === 'hen') hen = true;
  }
  if (!rooster || !hen) return null;
  if (rand() >= CHICKEN3D.hatchChance) return null;
  const chick = newChicken3D(nextId, coop.x + (rand() - 0.5) * 2, coop.z + (rand() - 0.5) * 2, coop.zone, rand);
  chick.ageDays = 0;
  chick.ageLastDay = day;
  chick.tamed = true;
  chick.coopId = coop.id;
  chick.state = 'coop';
  return chick;
}

// --- the step ---------------------------------------------------------------

// Scratch tái dùng cho queryRadius trong tickChicken3D — queryRadius
// tự reset `out.length = 0`, dùng chung 1 mảng cho mọi gà trong frame
// để không alloc mỗi lần gọi (JS đơn luồng, dùng xong ngay trong call).
const nearScratch: number[] = [];

export interface TickChickenCtx3D {
  px: number;
  pz: number;
  zombies: { x: number; z: number; alive?: boolean; scale?: number }[];
  /** O2a: zombie index (S3, id = slot trong `zombies[]`) — có thì
   *  tìm zombie gần nhất qua ô thay vì quét toàn mảng; không có thì
   *  quét cũ (fallback, như emitNoise / O1a). */
  zombieIndex?: SpatialIndex | null;
  isBlocked: (x: number, z: number) => boolean;
  /** Phút game tuyệt đối (nowAbsMin ở main3d) — không dùng trực
   *  tiếp ở đây, giữ cho đồng dạng TickCatCtx3D. */
  nowAbsMin: number;
  /** Nguồn ngẫu nhiên (Math.random trong game, seed trong check). */
  rand: () => number;
  /** Coop the chicken lives in (null = loose) — movement anchor. */
  coopFor(c: ChickenState3D): { x: number; z: number } | null;
  toast(msg: string): void;
}

export interface TickChickenEvents3D {
  /** the chicken clucked (caller plays the cluck + pulls zombies 10m) */
  cluck: boolean;
  /** the chicken died (caller shows the death feedback + removes it) */
  died: boolean;
}

/**
 * One chicken step (pure apart from mutating `chicken` in place,
 * like the cat step). Tamed chickens with a coop wander around it
 * (6 m); tamed chickens without a coop follow the player loosely
 * (orbit 4 m, stuck rescue like dogs/cats); wild chickens wander
 * and flee the player within 3 m / zombies within 8 m. A tamed
 * chicken clucks once per 120 s check (25%) when a zombie is within
 * 20 m — the cluck PULLS zombies within 10 m (quieter than a dog
 * bark's 30 m). A zombie within bite range deals 10 dmg per 1.1 s
 * — at 0 HP the chicken dies (1 bite).
 *
 * Movement is axis-separated so a chicken slides along walls instead
 * of teleporting through them (same as dogs / cats / animals).
 */
export function tickChicken3D(chicken: ChickenState3D, dt: number, ctx: TickChickenCtx3D): TickChickenEvents3D {
  const ev: TickChickenEvents3D = { cluck: false, died: false };
  if (!chicken.alive) return ev;
  if (chicken.cluckCd > 0) chicken.cluckCd -= dt;
  if (chicken.hurtCd > 0) chicken.hurtCd -= dt;
  if (chicken.retarget === undefined) chicken.retarget = 0;

  // Nearest live zombie (for cluck / flee / bite). Same index-first
  // lookup as dogs/cats.
  let nearZ: { x: number; z: number; scale: number } | null = null;
  let nearZd = Infinity;
  if (ctx.zombieIndex) {
    for (const id of ctx.zombieIndex.queryRadius(chicken.x, chicken.z, CHICKEN3D.cluckRadius, nearScratch)) {
      const z = ctx.zombies[id];
      if (!z || z.alive === false) continue;
      const d = Math.hypot(z.x - chicken.x, z.z - chicken.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  } else {
    for (const z of ctx.zombies) {
      if (z.alive === false) continue;
      const d = Math.hypot(z.x - chicken.x, z.z - chicken.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  }

  // Cluck: tamed chickens only, zombie within 20 m, cooldown
  // elapsed — 25% per check. KHÁC mèo kêu (không kéo zombie): tiếng
  // gà cục tác KÉO zombie trong 10m, nhỏ hơn chó sủa 30m.
  if (chicken.tamed && chicken.cluckCd <= 0 && nearZ && nearZd <= CHICKEN3D.cluckRadius) {
    chicken.cluckCd = CHICKEN3D.cluckCooldownSec;
    if (ctx.rand() < CHICKEN3D.cluckChance) ev.cluck = true;
  }

  // Zombie bite: any live zombie in bite range hits the chicken.
  if (nearZ && nearZd < 1.2 * nearZ.scale && chicken.hurtCd <= 0) {
    chicken.hurtCd = CHICKEN3D.zombieBiteCd;
    chicken.hp -= CHICKEN3D.zombieBiteDmg;
    if (chicken.hp <= 0) {
      chicken.hp = 0;
      chicken.alive = false;
      ev.died = true;
      chicken.vx = 0;
      chicken.vz = 0;
      return ev;
    }
  }

  // Movement.
  if (chicken.tamed) {
    const coop = ctx.coopFor(chicken);
    if (coop) {
      // Stay near the coop: wander inside 6 m of it.
      chicken.state = 'coop';
      chicken.retarget -= dt;
      const dx = chicken.tx - chicken.x;
      const dz = chicken.tz - chicken.z;
      if (Math.hypot(dx, dz) < 0.5 || chicken.retarget <= 0) {
        const ang = ctx.rand() * Math.PI * 2;
        const r = 1 + ctx.rand() * (CHICKEN3D.coopRadius - 1);
        chicken.tx = coop.x + Math.cos(ang) * r;
        chicken.tz = coop.z + Math.sin(ang) * r;
        chicken.retarget = 4 + ctx.rand() * 4;
      }
      const speed = CHICKEN3D.wanderSpeed;
      const mdx = chicken.tx - chicken.x;
      const mdz = chicken.tz - chicken.z;
      const d = Math.hypot(mdx, mdz);
      if (d > 0.05) {
        const stepX = (mdx / d) * speed * dt;
        const stepZ = (mdz / d) * speed * dt;
        const nx = chicken.x + stepX;
        if (!ctx.isBlocked(nx, chicken.z)) chicken.x = nx;
        const nz = chicken.z + stepZ;
        if (!ctx.isBlocked(chicken.x, nz)) chicken.z = nz;
        chicken.vx = (mdx / d) * speed;
        chicken.vz = (mdz / d) * speed;
      } else {
        chicken.vx = 0;
        chicken.vz = 0;
      }
      return ev;
    }
    // No coop: loose follow around the player (orbit 4 m, angle
    // drifts — same loose follow as cats, stuck rescue included).
    const tx = ctx.px + Math.cos(chicken.prowlAng) * CHICKEN3D.prowlRadius;
    const tz = ctx.pz + Math.sin(chicken.prowlAng) * CHICKEN3D.prowlRadius;
    const dx = tx - chicken.x;
    const dz = tz - chicken.z;
    const d = Math.hypot(dx, dz);
    chicken.state = 'follow';
    if (d > CHICKEN3D.stuckRescueDist) {
      if (chicken.lastD === undefined || d > chicken.lastD - 0.05) chicken.stuckT = (chicken.stuckT ?? 0) + dt;
      else chicken.stuckT = 0;
      chicken.lastD = d;
      if ((chicken.stuckT ?? 0) > CHICKEN3D.stuckRescueSec) {
        for (let k = 0; k < 8; k++) {
          const a = chicken.prowlAng + (k * Math.PI) / 4;
          const cx = ctx.px + Math.cos(a) * CHICKEN3D.prowlRadius;
          const cz = ctx.pz + Math.sin(a) * CHICKEN3D.prowlRadius;
          if (!ctx.isBlocked(cx, cz)) { chicken.x = cx; chicken.z = cz; break; }
        }
        chicken.stuckT = 0;
        chicken.lastD = undefined;
        return ev;
      }
    } else {
      chicken.stuckT = 0;
      chicken.lastD = undefined;
    }
    if (d > 0.6) {
      const sp = CHICKEN3D.followSpeed;
      const stepX = (dx / d) * sp * dt;
      const stepZ = (dz / d) * sp * dt;
      const nx = chicken.x + stepX;
      if (!ctx.isBlocked(nx, chicken.z)) chicken.x = nx;
      const nz = chicken.z + stepZ;
      if (!ctx.isBlocked(chicken.x, nz)) chicken.z = nz;
      chicken.vx = (dx / d) * sp;
      chicken.vz = (dz / d) * sp;
    } else {
      chicken.vx = 0;
      chicken.vz = 0;
      chicken.prowlAng += (ctx.rand() - 0.5) * 2.4;
    }
    chicken.tx = tx;
    chicken.tz = tz;
    return ev;
  }

  // Wild: flee a close zombie or the player, else wander.
  const pd = Math.hypot(ctx.px - chicken.x, ctx.pz - chicken.z);
  if (nearZ && nearZd <= CHICKEN3D.fleeRadius) {
    chicken.state = 'flee';
    const dx = chicken.x - nearZ.x;
    const dz = chicken.z - nearZ.z;
    const dd = Math.hypot(dx, dz) || 1;
    chicken.tx = chicken.x + (dx / dd) * 4;
    chicken.tz = chicken.z + (dz / dd) * 4;
    chicken.retarget = 1;
  } else if (pd <= CHICKEN3D.fleePlayerRadius) {
    chicken.state = 'flee';
    const dx = chicken.x - ctx.px;
    const dz = chicken.z - ctx.pz;
    const dd = Math.hypot(dx, dz) || 1;
    chicken.tx = chicken.x + (dx / dd) * 4;
    chicken.tz = chicken.z + (dz / dd) * 4;
    chicken.retarget = 1;
  } else if (chicken.state === 'flee') {
    chicken.state = 'wander';
    chicken.retarget = 0;
  }
  if (chicken.state === 'wander') {
    chicken.retarget -= dt;
    const dx = chicken.tx - chicken.x;
    const dz = chicken.tz - chicken.z;
    if (Math.hypot(dx, dz) < 0.5 || chicken.retarget <= 0) {
      const ang = (chicken.seed + chicken.retarget * 1.7 + chicken.phase) % (Math.PI * 2);
      const r = 3 + ((chicken.seed * 13.7) % 1) * 5;
      chicken.tx = chicken.x + Math.cos(ang) * r;
      chicken.tz = chicken.z + Math.sin(ang) * r;
      chicken.retarget = 3 + ((chicken.seed * 7.3) % 1) * 4;
    }
  }
  const speed = chicken.state === 'flee' ? CHICKEN3D.fleeSpeed : CHICKEN3D.wanderSpeed;
  const dx = chicken.tx - chicken.x;
  const dz = chicken.tz - chicken.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.05) {
    const stepX = (dx / d) * speed * dt;
    const stepZ = (dz / d) * speed * dt;
    const nx = chicken.x + stepX;
    if (!ctx.isBlocked(nx, chicken.z)) chicken.x = nx;
    const nz = chicken.z + stepZ;
    if (!ctx.isBlocked(chicken.x, nz)) chicken.z = nz;
    chicken.vx = (dx / d) * speed;
    chicken.vz = (dz / d) * speed;
  } else {
    chicken.vx = 0;
    chicken.vz = 0;
  }
  return ev;
}

// --- store (main3d's plain `chickens` / `coops` arrays ARE the store) -----
// Chickens + coops live in main3d.ts, not in worldMgr — loadZone's
// clearAll() never touches them, so no per-zone snapshot dance is
// needed (the forageTraps pattern, not the generator pattern).
// These helpers only cover save/load merging, like mergeCatSave.

/** Chickens stored for one zone (tamed chickens stay — they do NOT
 *  travel with the player, unlike dogs/cats). */
export function chickensForZone(chickens: ChickenState3D[], zone: string): ChickenState3D[] {
  return chickens.filter((c) => (c.zone ?? zone) === zone);
}

/** Live wild chickens in one zone (spawn top-up counts these). */
export function wildChickenCountForZone(chickens: ChickenState3D[], zone: string): number {
  let n = 0;
  for (const c of chickens) {
    if (c.alive && !c.tamed && (c.zone ?? zone) === zone) n++;
  }
  return n;
}

/** Merge a save's chicken list into the store (same dedup rule as
 *  mergeCatSave: same zone, < 0.6 m away keeps the store entry).
 *  Old saves have no `chickens` field at all: they load with fresh
 *  spawns (no crash, no version bump), exactly like cats. Dead /
 *  malformed entries are dropped. */
export function mergeChickenSave(
  store: ChickenState3D[],
  list: unknown,
  fallbackZone: string,
): ChickenState3D[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<ChickenState3D>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.alive === false) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((c) => (c.zone ?? fallbackZone) === zone && Math.hypot(c.x - (e.x as number), c.z - (e.z as number)) < 0.6)) continue;
    const id = typeof e.id === 'number' ? e.id : Date.now() + out.length;
    const sex: 'hen' | 'rooster' = e.sex === 'rooster' ? 'rooster' : 'hen';
    out.push({
      id,
      name: typeof e.name === 'string' && e.name ? e.name : chickenNameForId3D(id),
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      sex,
      ageDays: typeof e.ageDays === 'number' && Number.isFinite(e.ageDays) ? Math.max(0, Math.floor(e.ageDays)) : 60,
      ageLastDay: typeof e.ageLastDay === 'number' && Number.isFinite(e.ageLastDay) ? Math.floor(e.ageLastDay) : 0,
      tamed: e.tamed === true,
      feeds: typeof e.feeds === 'number' && Number.isFinite(e.feeds) ? Math.max(0, Math.min(CHICKEN3D.maxFeeds, Math.floor(e.feeds))) : 0,
      hunger: typeof e.hunger === 'number' && Number.isFinite(e.hunger) ? Math.max(0, Math.min(CHICKEN3D.hungerMax, e.hunger)) : CHICKEN3D.hungerMax,
      thirst: typeof e.thirst === 'number' && Number.isFinite(e.thirst) ? Math.max(0, Math.min(CHICKEN3D.thirstMax, e.thirst)) : CHICKEN3D.thirstMax,
      sick: e.sick === true,
      sickHours: typeof e.sickHours === 'number' && Number.isFinite(e.sickHours) ? Math.max(0, Math.floor(e.sickHours)) : 0,
      starveHours: typeof e.starveHours === 'number' && Number.isFinite(e.starveHours) ? Math.max(0, Math.floor(e.starveHours)) : 0,
      lastLaidDay: typeof e.lastLaidDay === 'number' && Number.isFinite(e.lastLaidDay) ? Math.floor(e.lastLaidDay) : -1,
      coopId: typeof e.coopId === 'number' ? e.coopId : null,
      hp: typeof e.hp === 'number' && Number.isFinite(e.hp) ? Math.max(1, Math.min(CHICKEN3D.hpMax, e.hp)) : CHICKEN3D.hpMax,
      alive: true, // dead entries were dropped above (e.alive === false)
      zone,
      state: e.tamed === true ? (typeof e.coopId === 'number' ? 'coop' : 'follow') : 'wander',
      tx: +(e.x as number).toFixed(1),
      tz: +(e.z as number).toFixed(1),
      retarget: 0,
      phase: typeof e.phase === 'number' ? e.phase : 0,
      seed: typeof e.seed === 'number' ? e.seed : Math.random() * 100,
      vx: 0,
      vz: 0,
      cluckCd: 0,
      hurtCd: 0,
      prowlAng: typeof e.prowlAng === 'number' && Number.isFinite(e.prowlAng) ? e.prowlAng : Math.random() * Math.PI * 2,
    });
  }
  return out;
}

/** Merge a save's coop list into the store (same dedup rule: same
 *  zone, < 0.6 m away keeps the store entry). Old saves have no
 *  `coops` field: they load with no coops. Malformed entries are
 *  dropped. */
export function mergeCoopSave(
  store: CoopState3D[],
  list: unknown,
  fallbackZone: string,
): CoopState3D[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<CoopState3D>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((k) => (k.zone ?? fallbackZone) === zone && Math.hypot(k.x - (e.x as number), k.z - (e.z as number)) < 0.6)) continue;
    const id = typeof e.id === 'number' ? e.id : Date.now() + out.length;
    out.push({
      id,
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      zone,
      feedKg: typeof e.feedKg === 'number' && Number.isFinite(e.feedKg)
        ? Math.max(0, Math.min(CHICKEN3D.feederCapKg, e.feedKg)) : 0,
      water: typeof e.water === 'number' && Number.isFinite(e.water)
        ? Math.max(0, Math.min(CHICKEN3D.troughCap, e.water)) : 0,
      cleanliness: typeof e.cleanliness === 'number' && Number.isFinite(e.cleanliness)
        ? Math.max(0, Math.min(100, e.cleanliness)) : 100,
      eggs: typeof e.eggs === 'number' && Number.isFinite(e.eggs)
        ? Math.max(0, Math.min(CHICKEN3D.coopEggCap, Math.floor(e.eggs))) : 0,
    });
  }
  return out;
}

// --- Chicken [E] entry (S6b pattern) ---------------------------------------
// Entry 'chicken' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerChickenInteracts) — theo mẫu entry 'cat' của cat3d.ts.
// Gà hoang + Gạo → cho ăn + roll thuần; gà hoang không có gạo →
// toast gợi ý; gà đã thuần → mở modal gà. Mọi thứ main3d sở hữu
// (gà trong quận, modal, XP) đi qua ChickenInteractHost gắn trên
// InteractCtx — module này vẫn thuần, không import main3d, không
// chạm DOM/THREE.

/** Những gì logic gà cần từ thế giới game — main3d bind 1 lần ở
 *  boot (chickenHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryChickenInteract3D mà không cần browser. */
export interface ChickenInteractHost {
  /** Gà gần (x, z) nhất trong tầm CHICKEN3D.interactReach, cùng quận,
   *  còn sống (nearestChicken ở main3d), null nếu không có. */
  nearestChicken(x: number, z: number): ChickenState3D | null;
  /** Cho gà ăn 1 lần (feedChicken3D + bump chickenVersion). Trả kết
   *  quả roll thuần; `foodId` là món đã trừ khỏi túi ('rice'). */
  feed(c: ChickenState3D, foodId: 'rice'): FeedChickenResult3D;
  /** Mở modal gà (openChickenModal ở main3d). */
  openModal(c: ChickenState3D): void;
  removeItem(id: string, qty: number): boolean;
  addXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
}

/** Món gà ăn lần này: Gạo nếu có; null khi hết (host đã đếm qua
 *  countItem). */
export function chickenFeedFood(countItem: (id: string) => number): 'rice' | null {
  if (countItem(CHICKEN3D.feedItemId) > 0) return 'rice';
  return null;
}

/** Hành động [E] của gà — dùng chung cho entry registry và autotest
 *  (đường chạy thật). Trả true khi đã cho ăn / báo gợi ý / mở modal
 *  gà; false khi không có gà ở đây. */
export function tryChickenInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.chicken;
  if (!host) return false;
  const c = host.nearestChicken(ctx.px, ctx.pz);
  if (!c) return false;
  if (!c.tamed) {
    const food = chickenFeedFood(ctx.countItem);
    if (!food) {
      host.toast(`🐔 ${c.name} là gà hoang — cần Gạo để thuần hóa! Lần đầu 40%, mỗi lần sau +20% (tối đa 4 lần cho ăn). Gà mái đã thuần cần chuồng mới đẻ trứng.`);
      return true;
    }
    host.removeItem(food, 1);
    const r = host.feed(c, food);
    if (r.tamed) {
      host.addXp(CHICKEN3D.tameXp);
      host.chime();
      host.toast(`🐔 Đã thuần hóa ${c.name}! ${c.sex === 'hen' ? 'Gà mái cần chuồng để đẻ trứng — chế chuồng [C] (6 Ván + 6 Đinh, Chế tạo 2) rồi đặt [E] gần đây.' : 'Gà trống đã thuần — nuôi chung chuồng với gà mái để có gà con!'} Gà đói −${CHICKEN3D.hungerPerHour}/giờ, khát −${CHICKEN3D.thirstPerHour}/giờ — nhớ cho ăn Gạo, cho uống nước, dọn chuồng kẻo gà bệnh/chết đói!`);
    } else if (r.reset) {
      host.toast(`🐔 ${c.name} ăn no rồi chạy đi chơi — 4 lần cho ăn mà vẫn chưa theo. Cho ăn lại từ đầu nhé!`);
    } else {
      host.toast(`🐔 ${c.name} ăn Gạo nhưng chưa theo bạn (đã cho ${c.feeds}/${CHICKEN3D.maxFeeds} lần — tỉ lệ lần sau ${Math.round(tameChance3D(c.feeds + 1) * 100)}%). Cho ăn tiếp!`);
    }
    host.persist();
    return true;
  }
  host.openModal(c);
  return true;
}

// --- Coop [E] entry ---------------------------------------------------------
// Entry 'chicken-coop' sống ở đây: gần chuồng có sẵn thì mở modal
// chuồng (thu trứng / cho ăn / cho uống / dọn); đang cầm chuồng
// trong túi thì đặt chuồng ở đây (như entry 'rain-barrel').

/** Những gì logic chuồng cần từ thế giới game — main3d bind 1 lần
 *  ở boot (coopHost) và gắn vào InteractCtx. */
export interface CoopInteractHost {
  /** Chuồng gần (x, z) nhất trong tầm CHICKEN3D.interactReach, cùng
   *  quận (nearestCoop ở main3d), null nếu không có. */
  nearestCoop(x: number, z: number): CoopState3D | null;
  /** Người chơi có đang cầm chuồng chưa đặt trong túi không. */
  hasCoopItem(): boolean;
  /** Đặt chuồng ở (x, z): trừ 1 chuồng khỏi túi, trả chuồng mới
   *  hoặc null khi điểm đặt không hợp lệ (trong nhà / quá gần chuồng
   *  khác / trong nước). */
  placeCoop(x: number, z: number): CoopState3D | null;
  /** Mở modal chuồng (openCoopModal ở main3d). */
  openModal(coop: CoopState3D): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
}

/** Hành động [E] của chuồng — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã đặt chuồng / mở
 *  modal chuồng; false khi không có chuồng ở đây và không cầm chuồng. */
export function tryCoopInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.coop;
  if (!host) return false;
  const coop = host.nearestCoop(ctx.px, ctx.pz);
  if (coop) {
    host.openModal(coop);
    return true;
  }
  if (!host.hasCoopItem()) return false;
  const placed = host.placeCoop(ctx.px, ctx.pz);
  if (placed) {
    host.toast(`🛖 Đã đặt chuồng gà! Gà mái thuần trong ${CHICKEN3D.coopJoinRadius}m sẽ tự vào chuồng. Cho ăn Gạo vào máng, cho uống nước, dọn chuồng thường xuyên để gà đẻ trứng mỗi ngày.`);
  }
  host.persist();
  return true;
}

/** Đăng ký 2 entry gà vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts). 'chicken' priority 17, group 'companion' — NGAY SAU
 *  mèo (cat 16), trước bunker 20. 'chicken-coop' priority 91, group
 *  'placed' — SAU farm (90), trước forage (95): priority 86 đã bị
 *  giá phơi (drying-rack, đợt 5-preserve) chiếm, registry [E] cấm
 *  trùng priority (interact3d.ts throw khi trùng). */
export function registerChickenInteracts(): void {
  registerInteract({
    id: 'chicken', priority: 17, group: 'companion', radius: CHICKEN3D.interactReach,
    find: (ctx) => {
      const host = ctx.chicken;
      if (!host) return null;
      const c = host.nearestChicken(ctx.px, ctx.pz);
      if (!c) return null;
      return { id: `chicken:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: (_t, ctx) => {
      const host = ctx.chicken;
      if (!host) return null;
      const nearChicken = host.nearestChicken(ctx.px, ctx.pz);
      if (!nearChicken) return null;
      if (nearChicken.tamed) {
        const sex = nearChicken.sex === 'hen' ? 'Gà mái' : 'Gà trống';
        const sick = nearChicken.sick ? ' · 🤒 ĐANG BỆNH' : '';
        const coop = nearChicken.coopId != null ? ' · 🛖 trong chuồng' : ' · lang thang (cần chuồng để đẻ)';
        return `🐔 [E] ${nearChicken.name} (${sex} · ${nearChicken.ageDays} ngày tuổi · Đói ${Math.round(nearChicken.hunger)} · Khát ${Math.round(nearChicken.thirst)}${sick}${coop})`;
      }
      return chickenFeedFood(ctx.countItem)
        ? `🐔 [E] Cho ${nearChicken.name} ăn Gạo để thuần hóa (${nearChicken.feeds}/${CHICKEN3D.maxFeeds} lần · tỉ lệ ${Math.round(tameChance3D(nearChicken.feeds + 1) * 100)}%)`
        : `🐔 Gà hoang ${nearChicken.name} — cần Gạo để thuần hóa (40% lần đầu, +20%/lần)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryChickenInteract3D(ctx); },
  });
  registerInteract({
    id: 'chicken-coop', priority: 91, group: 'placed', radius: CHICKEN3D.interactReach,
    find: (ctx) => {
      const host = ctx.coop;
      if (!host) return null;
      const coop = host.nearestCoop(ctx.px, ctx.pz);
      if (coop) return { id: `coop:${coop.id}`, dist: Math.hypot(coop.x - ctx.px, coop.z - ctx.pz), data: coop };
      // Đặt chuồng đang cầm (chỉ ngoài trời — placeCoop ở main3d
      // từ chối điểm trong nhà/nước/quá gần chuồng khác); đặt hỏng
      // thì vẫn chiếm [E] để báo lý do (tryCoopInteract3D toast +
      // return true).
      if (!host.hasCoopItem()) return null;
      return { id: 'coop-place', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.coop;
      if (!host) return null;
      const coop = host.nearestCoop(ctx.px, ctx.pz);
      if (coop) {
        return `🛖 [E] Chuồng gà (${coop.eggs} trứng · Thức ăn ${coop.feedKg.toFixed(1)} kg · Nước ${Math.round(coop.water)} · Sạch ${Math.round(coop.cleanliness)}%${coop.cleanliness < CHICKEN3D.sickCleanliness ? ' · ⚠️ BẨN, gà dễ bệnh!' : ''})`;
      }
      if (!host.hasCoopItem()) return null;
      return '🛖 [E] Đặt chuồng gà ở đây';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryCoopInteract3D(ctx); },
  });
}

// --- Hourly (S7): gà thuần đói/khát/đẻ/bệnh — block sau 'cat' ---------------
// Gà thuần đói −4/giờ, khát −5/giờ; ăn/uống từ máng chuồng; đẻ trứng
// 90%/ngày (gà mái trưởng thành, có chuồng, no, khỏe); chuồng bẩn
// thì gà bệnh; 24h đói/khát 0 thì gà CHẾT; sinh sản 15%/ngày khi có
// trống + mái trong chuồng.
export interface ChickenHourlyHost {
  /** Gà sống trong main3d (getter đọc lúc gọi). */
  chickens(): ChickenState3D[];
  /** Chuồng trong main3d (getter đọc lúc gọi). */
  coops(): CoopState3D[];
  /** Thêm gà con mới nở vào đàn (host bump version + refresh mesh
   *  + tăng nextChickenId sau id gà con). */
  addChicken(c: ChickenState3D): void;
  /** Id tiếp theo cho gà con mới nở (peek — addChicken tự tăng
   *  sau khi thêm, để id không nhảy khi không nở). */
  nextChickenId(): number;
  /** Gà chết vì đói/khát: bump version + refresh mesh (host làm,
   *  callback chỉ toast/save). */
  chickenDied(c: ChickenState3D): void;
}

export function registerChickenHourly(): void {
  onHour((ctx) => {
    const h = ctx.chicken; if (!h) return;
    const day = ctx.day;
    for (const c of h.chickens()) {
      if (!c.alive || !c.tamed) continue;
      // Gà thuần chưa có chuồng thì tự vào chuồng gần nhất còn chỗ.
      if (c.coopId == null) assignChickenToCoop3D(c, h.coops(), h.chickens());
      const ev = tickChickenHourly3D(c, h.coops(), day, Math.random);
      if (ev.died) {
        h.chickenDied(c);
        ctx.toast(`💀 ${c.name} chết vì đói/khát! Gà nuôi cần cho ăn Gạo + nước mỗi ngày — chuồng hết thức ăn/nước thì gà chết sau 24 giờ.`);
        ctx.save();
      } else {
        if (ev.laid) {
          ctx.toast(`🐔 ${c.name} đẻ 1 quả trứng vào chuồng! [E] vào chuồng để thu trứng.`);
          ctx.save();
        }
        if (ev.gotSick) {
          ctx.toast(`🤒 ${c.name} đổ bệnh vì chuồng bẩn! Dọn chuồng [E] (sạch ≥ 60%) và cho gà ăn no để nó khỏi sau 12 giờ.`);
          ctx.save();
        }
        if (ev.cured) {
          ctx.toast(`💚 ${c.name} khỏi bệnh rồi!`);
          ctx.save();
        }
      }
    }
    // Chuồng: bẩn dần theo số gà + sinh sản.
    for (const coop of h.coops()) {
      tickCoopHourly3D(coop, h.chickens());
      const chick = tryHatchChick3D(coop, h.chickens(), day, h.nextChickenId(), Math.random);
      if (chick) {
        h.addChicken(chick);
        ctx.toast(`🐣 Gà con mới nở trong chuồng! (${chick.sex === 'hen' ? 'gà mái' : 'gà trống'} — 20 ngày nữa trưởng thành)`);
        ctx.save();
      }
    }
  }, { id: 'chicken' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `chickens` (đàn gà, mọi quận) + `coops` (chuồng đã đặt)
// sống ở đây, đăng ký ở boot trong main3d.ts (registerChickenSave)
// — thay cho payload inline trong saveGame + khối restore trong
// loadZone. Save cũ thiếu thì không gà/chuồng nào
// (ensureChickensForZone ở cuối loadZone spawn gà hoang mới); gà
// thuần ở lại quận/chuồng của nó nên zone ghi lại ở đó.
export interface ChickenSaveHost {
  chickens(): ChickenState3D[];
  setChickens(c: ChickenState3D[]): void;
  setNextChickenId(n: number): void;
  coops(): CoopState3D[];
  setCoops(c: CoopState3D[]): void;
  setNextCoopId(n: number): void;
}
export function registerChickenSave(): void {
  registerSaveFragment({
    id: 'chickens', keys: ['chickens', 'coops'], phase: 'main',
    save: (ctx: SaveCtx) => ({ chickens: ctx.chickens!.chickens(), coops: ctx.chickens!.coops() }),
    restore: (data, ctx) => {
      const h = ctx.chickens!;
      if (Array.isArray(data.chickens)) {
        h.setChickens(mergeChickenSave(h.chickens(), data.chickens, ctx.saveZone));
        h.setNextChickenId(h.chickens().reduce((m, c) => Math.max(m, c.id), 0) + 1);
      }
      if (Array.isArray(data.coops)) {
        h.setCoops(mergeCoopSave(h.coops(), data.coops, ctx.saveZone));
        h.setNextCoopId(h.coops().reduce((m, c) => Math.max(m, c.id), 0) + 1);
      }
    },
  });
}
