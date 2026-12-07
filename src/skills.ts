// GĐ7 — Kỹ năng & tạo nhân vật (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Skills 0-10, XP earned BY DOING (Zomboid: you level by using the
//   skill, not by spending points). XP to go from level n to n+1 is
//   100*(n+1) (Zomboid's curve: 100, 200, 300, ...). Level 10 is the cap.
// - Occupations give starting skill levels (Zomboid: e.g. Carpenter
//   starts at Carpentry 3, Chef at Cooking 3) plus a couple of starting
//   items that fit the job. The ninja's katana stays the universal
//   starting weapon (the character's signature weapon — the scene still
//   hands it out on top of the occupation kit).
// - Traits use Zomboid's point system: positive traits COST points
//   (negative values), negative traits GIVE points (positive values),
//   and the total must be >= 0 to start. Costs are Zomboid's own
//   (Strong 6, Athletic 10, Fast Learner 6, Brave 4, Handy 4,
//   Outdoorsman 2, Weak 6, Unfit 6, Slow Learner 6, Cowardly 4,
//   Hemophobic 4, Clumsy 4).
// - Every trait has a REAL mechanical effect (not a label): Strong/Weak
//   change carry weight and melee damage, Athletic/Unfit change run
//   speed and fatigue, Fast/Slow Learner change ALL XP gain, Brave/
//   Cowardly change the panic system, Handy/Clumsy change timed-action
//   speed, Outdoorsman gives fishing/farming skill and bite chance,
//   Hemophobic spikes panic when blood is involved (getting wounded or
//   treating a wound).
// - Panic (Zomboid): zombies chasing you up close raise panic; panic
//   weakens melee damage. It decays when you are safe. Brave halves
//   both the rise and the damage penalty; Cowardly raises both.
// - Sneaking (Zomboid: hold/toggle to sneak, slower but harder to
//   spot): while sneaking, zombie sight/hearing ranges shrink, and
//   moving while sneaking earns Sneaking XP. Lightfooted (Zomboid:
//   quieter footsteps) shrinks the hearing ranges further and levels
//   up by walking near zombies.
// - Skill effects are Zomboid-plausible and deliberately modest
//   (+5% damage per Strength level, +1 kg carry per level, +2% run
//   speed per Sprinting level, -5% craft time per Carpentry level,
//   +8% healing speed per First Aid level, +7% crop growth per
//   Farming level, +3% catch chance per Fishing level...). All numbers
//   are recorded in SKILL_XP / the effect functions below.

export type SkillId =
  | 'strength'
  | 'fitness'
  | 'sprinting'
  | 'sneaking'
  | 'carpentry'
  | 'cooking'
  | 'firstAid'
  | 'farming'
  | 'fishing'
  | 'lightfooted'
  | 'mechanics'
  | 'aiming'
  | 'reloading'
  | 'electrical' // GĐ14
  | 'metalworking' // GĐ14
  | 'tailoring' // GĐ14
  | 'trapping'; // GĐ15

export const SKILL_IDS: SkillId[] = [
  'strength',
  'fitness',
  'sprinting',
  'sneaking',
  'carpentry',
  'cooking',
  'firstAid',
  'farming',
  'fishing',
  'lightfooted',
  'mechanics',
  'aiming', // GĐ11
  'reloading', // GĐ11
  'electrical', // GĐ14
  'metalworking', // GĐ14
  'tailoring', // GĐ14
  'trapping', // GĐ15
];

export const SKILL_NAME: Record<SkillId, string> = {
  strength: 'Sức mạnh',
  fitness: 'Thể lực',
  sprinting: 'Chạy nhanh',
  sneaking: 'Lén lút',
  carpentry: 'Nghề mộc',
  cooking: 'Nấu ăn',
  firstAid: 'Sơ cứu',
  farming: 'Nông nghiệp',
  fishing: 'Câu cá',
  lightfooted: 'Bước nhẹ',
  mechanics: 'Cơ khí',
  aiming: 'Ngắm bắn',
  reloading: 'Nạp đạn',
  electrical: 'Điện',
  metalworking: 'Kim khí', // GĐ14
  tailoring: 'May vá',
  trapping: 'Bẫy thú', // GĐ15
};

/** One-line effect text shown in the skills panel (per level). */
export const SKILL_EFFECT: Record<SkillId, string> = {
  strength: '+1 kg sức mang, +5% sát thương cận chiến / cấp',
  fitness: 'Chạy ít mệt hơn 5%, hồi mệt nhanh hơn 10% / cấp',
  sprinting: '+2% tốc độ chạy / cấp',
  sneaking: 'Zombie khó phát hiện hơn khi lén lút / cấp',
  carpentry: 'Chế tạo / đóng ván nhanh hơn 5%, ván chắn chắc hơn / cấp',
  cooking: 'Đồ ăn nấu no hơn 5% / cấp',
  firstAid: 'Vết thương hồi nhanh hơn 8% / cấp',
  farming: 'Cây lớn nhanh hơn 7%, thu hoạch nhiều hơn / cấp',
  fishing: '+3% tỉ lệ cắn câu / cấp',
  lightfooted: 'Bước chân êm hơn, zombie khó nghe thấy / cấp',
  mechanics: 'Sửa xe nhiều hơn +2/cấp, câu dây dễ hơn, sửa nhanh hơn / cấp',
  aiming: '+4% tỉ lệ trúng, +2% chí mạng / cấp',
  reloading: 'Nạp đạn / thông nòng nhanh hơn 5% / cấp',
  electrical: 'Câu dây bằng Điện, chế đèn pin/radio/cảm biến, sửa máy phát nhanh hơn / cấp',
  metalworking: 'Hàn tấm thép chắc hơn, sửa thân xe bằng kim loại / cấp', // GĐ14
  tailoring: 'Vá đồ nhanh hơn 5%, vá chắc hơn / cấp',
  trapping: 'Bẫy thú: bắt dễ hơn 3%/cấp, chờ ít hơn, bắt được thú to hơn', // GĐ15
};

export const MAX_SKILL_LEVEL = 10;

export interface SkillProgress {
  level: number;
  /** XP toward the next level (0 at a fresh level) */
  xp: number;
}

export type SkillsState = Record<SkillId, SkillProgress>;

export function freshSkills(): SkillsState {
  const s = {} as SkillsState;
  for (const id of SKILL_IDS) s[id] = { level: 0, xp: 0 };
  return s;
}

/** XP needed to go from `level` to `level + 1` (100, 200, 300, ...). */
export function xpForNext(level: number): number {
  if (level >= MAX_SKILL_LEVEL) return Infinity;
  return 100 * (level + 1);
}

export function skillLevel(s: SkillsState, id: SkillId): number {
  return s[id]?.level ?? 0;
}

/**
 * Add XP to a skill (amount is multiplied by `xpMult` — Fast/Slow
 * Learner). Returns how many levels were gained (0 when none). Levels
 * cap at 10; leftover XP past the cap is discarded.
 */
export function gainXp(
  s: SkillsState,
  id: SkillId,
  amount: number,
  xpMult = 1,
): number {
  const sk = s[id];
  if (!sk || sk.level >= MAX_SKILL_LEVEL || amount <= 0) return 0;
  let gained = 0;
  sk.xp += amount * xpMult;
  while (sk.level < MAX_SKILL_LEVEL && sk.xp >= xpForNext(sk.level)) {
    sk.xp -= xpForNext(sk.level);
    sk.level++;
    gained++;
  }
  if (sk.level >= MAX_SKILL_LEVEL) sk.xp = 0;
  return gained;
}

// --- XP earned by doing ------------------------------------------------------
// (Zomboid-plausible pacing: ~6 zombie kills for Strength 1, ~10
// crafted walls for Carpentry 1, ~9 cooked dishes for Cooking 1.)
export const SKILL_XP = {
  strengthPerHit: 4, // XP per landed melee hit
  strengthPerKill: 8, // XP bonus per zombie killed
  fitnessPerSec: 0.15, // XP per real second of running
  sprintingPerSec: 0.25, // XP per real second of running
  sneakingPerSec: 0.3, // XP per real second of moving while sneaking
  lightfootedPerSec: 0.25, // XP per real second of walking near zombies
  lightfootedRange: 30, // m: a zombie within this counts for Lightfooted
  carpentryCraft: 5, // XP per wooden craft (spear / torch)
  carpentryBuild: 10, // XP per built wall / floor / crate
  carpentryBarricade: 8, // XP per plank hammered on
  carpentryUnbarricade: 6, // XP per plank pried off
  carpentryDismantle: 6, // XP per dismantled furniture
  cookingPerDish: 12, // XP per cooked recipe
  firstAidPerTreat: 10, // XP per wound treatment / medicine taken
  firstAidPerSplintCraft: 5, // XP for crafting a splint
  farmingDig: 6, // XP per dug plot
  farmingCompost: 6, // GĐ71: XP per quick-compost batch (magazine recipe)
  farmingBoneMeal: 3, // GĐ77: XP per bone-meal batch (ground like watering a plot)
  farmingPlant: 8, // XP per planted seed
  farmingWater: 3, // XP per watering
  farmingHarvest: 10, // XP per harvest
  fishingCatch: 12, // XP per caught fish
  fishingCraft: 5, // GĐ71: XP per crafted / repaired rod (magazine recipe)
  fishingCast: 2, // XP per empty cast (practice)
  mechanicsRepair: 10, // GĐ9: XP per engine / body repair
  mechanicsCraft: 5, // GĐ71: XP per crafted fire extinguisher (magazine recipe)
  mechanicsTire: 6, // GĐ9: XP per tire change
  mechanicsHotwire: 8, // GĐ9: XP per successful hotwire
  mechanicsWindow: 8, // GĐ73: XP per window removed / installed (a job like hotwiring)
  mechanicsSiphon: 2, // GĐ9: XP per siphon
  aimingPerShot: 2, // GĐ11: XP per trigger pull (practice)
  aimingCraft: 5, // GĐ71: XP per crafted zip gun (magazine recipe)
  aimingRepair: 5, // GĐ82: XP per successful donor-gun repair (self-chosen — vanilla publishes no XP figure for gun repair; same as crafting a zip gun, same shape as the other repair jobs)
  aimingPerHit: 4, // GĐ11: XP per landed shot / pellet
  aimingPerKill: 8, // GĐ11: XP bonus per zombie killed with a gun
  reloadingPerReload: 5, // GĐ11: XP per completed reload
  reloadingCraft: 5, // GĐ71: XP per sawn-off shotgun (magazine recipe)
  reloadingPerClear: 5, // GĐ11: XP per cleared jam
  electricalCraft: 5, // GĐ14: XP per electrical craft (flashlight / radio / sensor)
  electricalHotwire: 8, // GĐ14: XP per successful hotwire via Electrical
  electricalRepair: 10, // GĐ14: XP per generator repair
  electricalSensor: 5, // GĐ14: XP per placed motion sensor
  metalworkingBarricade: 10, // GĐ14: XP per steel plate welded on
  metalworkingUnbarricade: 6, // GĐ14: XP per steel plate cut off
  metalworkingWeldRepair: 12, // GĐ14: XP per welded body repair
  metalworkingCraft: 8, // GĐ14: XP per forged metal weapon
  tailoringPerRip: 5, // GĐ14: XP per ripped fabric (sheet / t-shirt / ripped fabric)
  tailoringPerSinew: 5, // GĐ77: XP per sinew-thread batch (hammered like ripping fabric)
  tailoringPerMend: 10, // GĐ14: XP per mended garment
  tailoringPerLine: 15, // GĐ14: XP per lined garment
  tailoringPerBag: 15, // GĐ14: XP per sewn cloth bag
  trappingPlace: 5, // GĐ15: XP per placed trap
  trappingCatch: 10, // GĐ15: XP per collected animal (the scene adds +1 per level on top)
} as const;

// --- skill effects -------------------------------------------------------------
// (All take the skill level; trait bonuses are applied by the scene on
// top via the TraitEffects helpers below.)

export const BASE_CARRY_KG = 12; // Zomboid default, no bag

/** Carry capacity in kg (Strength +1 kg/level, Strong +4, Weak -4). */
export function carryCapacity(strengthLevel: number, strong: boolean, weak: boolean): number {
  return BASE_CARRY_KG + strengthLevel + (strong ? 4 : 0) - (weak ? 4 : 0);
}

/** Melee damage multiplier from Strength (+5% / level). */
export function strengthDamageMult(strengthLevel: number): number {
  return 1 + 0.05 * strengthLevel;
}

/** Run-speed multiplier from Sprinting (+2% / level). */
export function sprintSpeedMult(sprintingLevel: number): number {
  return 1 + 0.02 * sprintingLevel;
}

/** Fatigue drained while running: -5% / Fitness level (floor x0.5). */
export function fitnessFatigueMult(fitnessLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * fitnessLevel);
}

/** Fatigue recovered while standing still: +10% / Fitness level. */
export function fitnessRegenMult(fitnessLevel: number): number {
  return 1 + 0.1 * fitnessLevel;
}

/**
 * Zombie detection multiplier while sneaking: level 0 sneaking already
 * hides you a lot (x0.6), each level shaves 0.02 more (floor x0.4).
 * Not sneaking = 1 (no effect).
 */
export function sneakDetectionMult(sneaking: boolean, sneakingLevel: number): number {
  if (!sneaking) return 1;
  return Math.max(0.4, 0.6 - 0.02 * sneakingLevel);
}

/** Hearing-range multiplier from Lightfooted (-4% / level, floor x0.6). */
export function lightfootedHearMult(lightfootedLevel: number): number {
  return Math.max(0.6, 1 - 0.04 * lightfootedLevel);
}

/** Timed-action speed for carpentry work: -5% / level (floor x0.5). */
export function carpentryTimeMult(carpentryLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * carpentryLevel);
}

/** HP of one barricade plank: 30 base + 3 per Carpentry level. */
export function plankHpForLevel(carpentryLevel: number): number {
  return 30 + 3 * carpentryLevel;
}

/** Hunger restored by cooked food: +5% / Cooking level. */
export function cookingHungerMult(cookingLevel: number): number {
  return 1 + 0.05 * cookingLevel;
}

/** Wound healing speed: +8% / First Aid level. */
export function firstAidHealMult(firstAidLevel: number): number {
  return 1 + 0.08 * firstAidLevel;
}

/** Crop growth speed: +7% / Farming level. */
export function farmingGrowthMult(farmingLevel: number): number {
  return 1 + 0.07 * farmingLevel;
}

/** Extra crop yield: +1 per 3 Farming levels. */
export function farmingYieldBonus(farmingLevel: number): number {
  return Math.floor(farmingLevel / 3);
}

/** Catch chance from Fishing level: +3% / level (before the 0.85 cap). */
export function fishingLevelBonus(fishingLevel: number): number {
  return 0.03 * fishingLevel;
}

// --- GĐ11: aiming / reloading -------------------------------------------
// (Zomboid: Aiming is the whole game for a shooter — +4% hit chance
// per level on top of the gun's base accuracy; a headshot crit is 2x
// damage. Reloading makes reloads and jam-clears faster.)
/** Hit-chance bonus from Aiming (+4% / level). */
export function aimingHitBonus(aimingLevel: number): number {
  return 0.04 * aimingLevel;
}

/** Headshot crit chance: 5% at Aiming 0, +2% / level, cap 25%. */
export function aimingCritChance(aimingLevel: number): number {
  return Math.min(0.25, 0.05 + 0.02 * aimingLevel);
}

/** Reload / jam-clear time multiplier: -5% / Reloading level (floor x0.5). */
export function reloadTimeMult(reloadingLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * reloadingLevel);
}

// --- GĐ14: tailoring -----------------------------------------------------------
// (Zomboid: Tailoring is learned by doing — ripping clothes for cloth
// and thread, patching torn garments, adding lining, sewing bags.
// Higher levels mend faster and restore more condition.)
/** Timed-action speed for tailoring work: -5% / level (floor x0.5). */
export function tailoringTimeMult(tailoringLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * tailoringLevel);
}

/** Condition restored by one mend: 30 base + 5 per Tailoring level. */
export function mendRestore(tailoringLevel: number): number {
  return 30 + 5 * tailoringLevel;
}

// --- GĐ9: mechanics -----------------------------------------------------------
// (Zomboid: hotwiring needs Electrical 1 + Mechanics 2 — this game
// lets either skill open the car (GĐ14 adds the Electrical path);
// the chance rises with the higher level. Repairs restore more and
// take less time as you level.)
// GĐ9: the Mechanics math lives in vehicles.ts (single source of truth);
// re-exported here so skill consumers have one import site.
export {
  canHotwire,
  hotwireChance,
  mechanicsTimeMult,
  engineRepairAmount,
  bodyRepairAmount,
} from './vehicles';

// GĐ59: the default starting weight (80 kg) lives in weight.ts; the
// weight traits override it via startingWeightKg below.
import { WEIGHT } from './weight';

// --- GĐ14: electrical -----------------------------------------------------------
// (Zomboid: Electrical is the wiring skill — hotwire by either skill,
// build radios, repair generators. The math lives in electrical.ts;
// re-exported here so skill consumers have one import site.)
export {
  canHotwireEither,
  hotwireEffectiveLevel,
  electricalTimeMult,
  genRepairAmount,
} from './electrical';

// --- panic (Zomboid) -------------------------------------------------------------
export const PANIC = {
  /** panic gained per real second with a chasing zombie within range */
  risePerSec: 8,
  /** panic lost per real second when safe */
  decayPerSec: 15,
  /** zombies this close (and chasing) raise panic */
  range: 10,
  /** melee damage penalty at 100 panic (Brave 0.10, Cowardly 0.30) */
  damagePenalty: 0.2,
  braveDamagePenalty: 0.1,
  cowardlyDamagePenalty: 0.3,
  /** panic shown in the HUD from this level up */
  showAt: 25,
} as const;

/** Melee damage multiplier at the current panic level. */
export function panicDamageMult(panic: number, brave: boolean, cowardly: boolean): number {
  const penalty = brave ? PANIC.braveDamagePenalty : cowardly ? PANIC.cowardlyDamagePenalty : PANIC.damagePenalty;
  return 1 - penalty * Math.max(0, Math.min(1, panic / 100));
}

// --- occupations ---------------------------------------------------------------
export interface Occupation {
  id: string;
  name: string;
  desc: string;
  /** starting skill levels (Zomboid: e.g. Carpenter starts Carpentry 3) */
  skills: Partial<Record<SkillId, number>>;
  /** starting items: [item id, count] (on top of the katana) */
  items: [string, number][];
}

export const OCCUPATIONS: Occupation[] = [
  {
    id: 'firefighter',
    name: 'Lính cứu hỏa',
    desc: 'Khỏe, bền bỉ. Bắt đầu với rìu cứu hỏa.',
    skills: { strength: 2, fitness: 1 },
    items: [['axe', 1]],
  },
  {
    id: 'police',
    name: 'Cảnh sát',
    desc: 'Nhanh nhẹn, quen đánh nhau và dùng súng. Bắt đầu với gậy.',
    // GĐ11: a police officer starts with Aiming 1 + Reloading 1
    // (Zomboid: Police Officer starts with Aiming 1, Reloading 1)
    skills: { strength: 1, fitness: 1, sprinting: 1, aiming: 1, reloading: 1 },
    items: [['bat', 1]],
  },
  {
    id: 'carpenter',
    name: 'Thợ mộc',
    desc: 'Đóng ván, xây nhà nhanh. Bắt đầu với búa + cưa.',
    skills: { carpentry: 3 },
    items: [
      ['hammer', 1],
      ['saw', 1],
    ],
  },
  {
    id: 'chef',
    name: 'Đầu bếp',
    desc: 'Nấu ăn ngon, đồ ăn no hơn. Bắt đầu với dao bếp + đồ hộp.',
    skills: { cooking: 3 },
    items: [
      ['knife', 1],
      ['canned_food', 2],
    ],
  },
  {
    id: 'nurse',
    name: 'Y tá',
    desc: 'Băng bó, chữa thương giỏi. Bắt đầu với băng + bông cồn.',
    skills: { firstAid: 3 },
    items: [
      ['bandage', 3],
      ['alcohol', 1],
    ],
  },
  {
    id: 'farmer',
    name: 'Nông dân',
    desc: 'Trồng trọt, thu hoạch nhiều. Bắt đầu với cuốc + hạt giống.',
    skills: { farming: 3 },
    items: [
      ['hoe', 1],
      ['seeds_cabbage', 1],
      ['seeds_carrot', 1],
    ],
  },
  {
    id: 'fisherman',
    name: 'Ngư dân',
    desc: 'Câu cá giỏi. Bắt đầu với cần câu + giun.',
    skills: { fishing: 3 },
    items: [
      ['fishing_rod', 1],
      ['worm', 2],
    ],
  },
  {
    id: 'mechanic',
    name: 'Thợ sửa xe',
    desc: 'Sửa xe, câu dây giỏi. Bắt đầu với phụ tùng + tua vít.',
    // GĐ15: Zomboid Mechanic starts Mechanics 3 + Electrical 1
    // (the old kit had Mechanics 3 only — the Electrical 1 was missing)
    skills: { mechanics: 3, electrical: 1 },
    items: [
      ['car_parts', 2],
      ['screwdriver', 1],
    ],
  },
  {
    id: 'electrician',
    name: 'Thợ điện',
    desc: 'Đấu dây điện, sửa máy phát giỏi. Bắt đầu với dây điện + bóng đèn.',
    // GĐ15: Zomboid Electrician starts Electrical 3
    skills: { electrical: 3 },
    items: [
      ['wire', 2],
      ['bulb', 1],
    ],
  },
  {
    id: 'metalworker',
    name: 'Thợ hàn',
    desc: 'Hàn thép, rèn vũ khí kim loại. Bắt đầu với mỏ hàn + tấm kim loại.',
    // GĐ15: Zomboid Metalworker starts Metalworking 3
    skills: { metalworking: 3 },
    items: [
      ['welding_torch', 1],
      ['metal_sheet', 1],
    ],
  },
  {
    id: 'tailor',
    name: 'Thợ may',
    desc: 'Vá đồ, lót ấm, may túi vải. Bắt đầu với kim + chỉ.',
    // GĐ15: Zomboid Tailor starts Tailoring 3
    skills: { tailoring: 3 },
    items: [
      ['needle', 1],
      ['thread', 2],
    ],
  },
];

export function occupationById(id: string): Occupation | undefined {
  return OCCUPATIONS.find((o) => o.id === id);
}

// --- traits ----------------------------------------------------------------------
export interface Trait {
  id: string;
  name: string;
  desc: string;
  /** point cost: NEGATIVE = a good trait (it costs points), POSITIVE =
   * a bad trait (it gives points). The total must be >= 0 to start. */
  cost: number;
  kind: 'good' | 'bad';
}

export const TRAITS: Trait[] = [
  // good (Zomboid costs)
  { id: 'strong', name: 'Khỏe mạnh', desc: '+4 kg sức mang, +10% sát thương cận chiến', cost: -6, kind: 'good' },
  { id: 'athletic', name: 'Thể thao', desc: 'Chạy nhanh 5%, mệt chậm 20%, hồi mệt nhanh 20%', cost: -10, kind: 'good' },
  { id: 'fastLearner', name: 'Học nhanh', desc: '+30% kinh nghiệm mọi kỹ năng', cost: -6, kind: 'good' },
  { id: 'brave', name: 'Dũng cảm', desc: 'Hoảng sợ chậm hơn, sát thương ít giảm khi hoảng', cost: -4, kind: 'good' },
  { id: 'handy', name: 'Khéo tay', desc: 'Chế tạo / đóng ván nhanh hơn 15%, +1 Nghề mộc', cost: -4, kind: 'good' },
  { id: 'outdoorsman', name: 'Dân dã', desc: '+1 Câu cá/Nông nghiệp, cắn câu +10%, ít bị lạnh', cost: -2, kind: 'good' },
  // GĐ15 good (Zomboid costs; Thick Skinned is -8 in Zomboid, clamped
  // to the -6 ceiling the other good traits use here)
  { id: 'keenEyesight', name: 'Mắt tinh', desc: 'Tìm đồ khi hái lượm tốt hơn 10%', cost: -2, kind: 'good' },
  { id: 'keenHearing', name: 'Tai thính', desc: 'Nghe tiếng zombie rên xa hơn (35m)', cost: -6, kind: 'good' },
  { id: 'thickSkinned', name: 'Da dày', desc: 'Vết thương nhẹ hơn khi bị cắn/cào', cost: -6, kind: 'good' },
  { id: 'fastHealer', name: 'Hồi phục nhanh', desc: 'Vết thương lành nhanh hơn 30%', cost: -6, kind: 'good' },
  { id: 'graceful', name: 'Nhẹ nhàng', desc: 'Di chuyển êm hơn, zombie khó nghe thấy', cost: -4, kind: 'good' },
  // bad (Zomboid values)
  { id: 'weak', name: 'Yếu ớt', desc: '-4 kg sức mang, -10% sát thương cận chiến', cost: 6, kind: 'bad' },
  { id: 'unfit', name: 'Thể lực kém', desc: 'Chạy chậm hơn 5%, mệt nhanh hơn 25%', cost: 6, kind: 'bad' },
  { id: 'slowLearner', name: 'Học chậm', desc: '-30% kinh nghiệm mọi kỹ năng', cost: 6, kind: 'bad' },
  { id: 'cowardly', name: 'Nhát gan', desc: 'Hoảng sợ nhanh hơn, sát thương giảm nhiều khi hoảng', cost: 4, kind: 'bad' },
  // GĐ60: Hemophobic is +5 in Zomboid B42 (B42.18 + B42.22 game
  // files — the GĐ7 value of +4 had no cited basis and is corrected
  // here). Its panic-on-self-treatment half was already wired in GĐ7
  // (+30 panic at every bandage/clean/suture site); the stress-
  // when-bloody half is wired through blood.ts (GĐ60). B42 also makes
  // it exclusive with Desensitized and forbids treating other
  // players — this game has neither a Desensitized trait nor a
  // treat-another-player action, so there is nothing to exclude.
  { id: 'hemophobic', name: 'Sợ máu', desc: 'Hoảng sợ khi băng bó vết thương; căng thẳng khi dính máu (rửa sạch là hết)', cost: 5, kind: 'bad' },
  { id: 'clumsy', name: 'Vụng về', desc: 'Chế tạo / đóng ván chậm hơn 15%', cost: 4, kind: 'bad' },
  // GĐ15 bad (Thin Skinned is +8 in Zomboid, clamped to the +6 ceiling;
  // Deaf is +12 in Zomboid — a full +12 would buy any two good traits
  // on its own, so it is +6 here like the other big bad traits)
  { id: 'poorEyesight', name: 'Mắt kém', desc: 'Tìm đồ khi hái lượm kém hơn 10%', cost: 2, kind: 'bad' },
  { id: 'deaf', name: 'Tai điếc', desc: 'Không nghe được tiếng zombie rên', cost: 6, kind: 'bad' },
  { id: 'thinSkinned', name: 'Da mỏng', desc: 'Vết thương nặng hơn khi bị cắn/cào', cost: 6, kind: 'bad' },
  { id: 'sickly', name: 'Hay ốm', desc: 'Dễ bị lạnh, thân nhiệt tụt nhanh hơn', cost: 4, kind: 'bad' },
  // GĐ56: Smoker (Zomboid B42: +3 points, mutually exclusive with
  // Athletic — "Unhappiness rises when tobacco is not smoked. Stress
  // and unhappiness decrease after smoking tobacco."). The withdrawal
  // loop lives in smoking.ts; the scene checks has('smoker') directly.
  { id: 'smoker', name: 'Nghiện thuốc', desc: 'Hút thuốc giải stress; lâu không hút thì stress tăng dần. Bắt đầu với thuốc lá + bật lửa', cost: 3, kind: 'bad' },
  // GĐ59: weight traits — the B41 SELECTABLE form. B41: Underweight
  // +6 (start 70 kg, present 65–75), Overweight +6 (start 90 kg,
  // present 85–100), Obese +10 (start 105 kg, present 100+). B42
  // reworked these into DYNAMIC weight states (Low / High / Very
  // High Weight, cost 0 — pzfans B42.19: Low Weight start 70, High
  // Weight start 95 from Slow Metabolism, Very High Weight start
  // 105) with Fast/Slow Metabolism (−2) as the selectable picks —
  // but this game's trait system is point-based, so the B41
  // selectable form is kept and the points are the B41 values.
  // The starting weights below are NOT the literal B41 starts: this
  // game's weight bands (GĐ51) are under <60 kg / normal 60–100 /
  // over >100 kg, so B41's 70/90 kg would sit in the normal band and
  // the traits would be free points. The starts below are the
  // smallest band-correct values inside Zomboid's documented
  // presence ranges: Underweight 55 kg (Very Underweight is present
  // 50–65 kg), Overweight 105 kg and Obese 110 kg (Obese is present
  // 100+ kg; the brief's "~110 kg" example). Each trait therefore
  // starts in its penalised band and the band penalty lifts as
  // weight returns to normal through eating / dieting.
  // Obese keeps the true +10 (not clamped to the +6 ceiling GĐ15
  // used for Deaf/Thin Skinned): the weight-band penalty IS the
  // trait's whole effect here, and Obese starts 5 kg deeper in the
  // over band than Overweight — 5+ more days of dieting to reach
  // normal — so the extra 4 points are paid for in game.
  // Exclusivity: the three are one group (one body, one weight) —
  // see TRAIT_EXCLUSIVE_GROUPS below. Obese does NOT exclude
  // Athletic: the B42.18 exclusion table checked against the game
  // files (zap-hosting trait calculator) lists Athletic as exclusive
  // with Fit, Unfit, Out of Shape and Smoker only; only the extreme
  // Very Low Weight state (start 60, not a trait here) blocks
  // Athletic (pzfans B42.19).
  { id: 'underweight', name: 'Thiếu cân', desc: 'Bắt đầu ở 55 kg — Thiếu cân (Sức mạnh −1, Thể lực −1, hồi máu chậm) cho tới khi ăn lên đủ cân', cost: 6, kind: 'bad' },
  { id: 'overweight', name: 'Thừa cân', desc: 'Bắt đầu ở 105 kg — Thừa cân (Thể lực −1, chạy chậm 10%, mệt nhanh) cho tới khi ăn kiêng về đủ cân', cost: 6, kind: 'bad' },
  { id: 'obese', name: 'Béo phì', desc: 'Bắt đầu ở 110 kg — Thừa cân nặng (Thể lực −1, chạy chậm 10%, mệt nhanh) cho tới khi giảm cân', cost: 10, kind: 'bad' },
];

export function traitById(id: string): Trait | undefined {
  return TRAITS.find((t) => t.id === id);
}

/** Total points of the chosen traits (must be >= 0 to start). */
export function pointsOf(traitIds: string[]): number {
  let total = 0;
  for (const id of traitIds) total += traitById(id)?.cost ?? 0;
  return total;
}

/** True when the trait set is a legal start (points >= 0, no duplicates, all known). */
export function traitsValid(traitIds: string[]): boolean {
  if (new Set(traitIds).size !== traitIds.length) return false;
  if (traitIds.some((id) => !traitById(id))) return false;
  return pointsOf(traitIds) >= 0;
}

/** Opposites (Zomboid: you cannot be both Strong and Weak, etc.). */
export const TRAIT_OPPOSITES: Record<string, string> = {
  strong: 'weak',
  weak: 'strong',
  athletic: 'unfit',
  unfit: 'athletic',
  fastLearner: 'slowLearner',
  slowLearner: 'fastLearner',
  brave: 'cowardly',
  cowardly: 'brave',
  handy: 'clumsy',
  clumsy: 'handy',
  // GĐ15 pairs
  keenEyesight: 'poorEyesight',
  poorEyesight: 'keenEyesight',
  keenHearing: 'deaf',
  deaf: 'keenHearing',
  thickSkinned: 'thinSkinned',
  thinSkinned: 'thickSkinned',
  outdoorsman: 'sickly',
  sickly: 'outdoorsman',
  // GĐ56: Smoker is mutually exclusive with Athletic (Zomboid B42).
  // Athletic already pairs with Unfit, so this is declared one-way —
  // toggleTrait also drops any trait that lists the new one as ITS
  // opposite, so both directions stay exclusive.
  smoker: 'athletic',
};

/** Mutually-exclusive trait GROUPS (more than a pair — pick at most
 * one per group). Zomboid groups weight the same way: one body, one
 * weight — Underweight / Overweight / Obese cannot combine. A plain
 * TRAIT_OPPOSITES pair cannot express a trio (one key, one value),
 * so groups live here and toggleTrait + randomCharacter honour them. */
export const TRAIT_EXCLUSIVE_GROUPS: string[][] = [
  ['underweight', 'overweight', 'obese'],
];

/** True when two traits cannot be taken together (opposite pair or
 * same exclusive group). */
export function traitsConflict(a: string, b: string): boolean {
  if (a === b) return false;
  if (TRAIT_OPPOSITES[a] === b || TRAIT_OPPOSITES[b] === a) return true;
  return TRAIT_EXCLUSIVE_GROUPS.some((g) => g.includes(a) && g.includes(b));
}

/**
 * Starting weight in kg for a trait set (GĐ59 — the grounding is in
 * the trait comments above). No weight trait → the Zomboid default
 * 80 kg. The first weight trait wins (the trio is mutually
 * exclusive, so at most one is ever present).
 */
export const TRAIT_START_WEIGHT_KG: Record<string, number> = {
  underweight: 55,
  overweight: 105,
  obese: 110,
};

export function startingWeightKg(traitIds: string[]): number {
  for (const id of traitIds) {
    const kg = TRAIT_START_WEIGHT_KG[id];
    if (typeof kg === 'number') return kg;
  }
  return WEIGHT.startKg;
}

/**
 * Toggle a trait in the set: turning one on removes its opposite
 * (Zomboid: opposites are mutually exclusive). Returns the new list.
 */
export function toggleTrait(traitIds: string[], id: string): string[] {
  if (traitIds.includes(id)) return traitIds.filter((t) => t !== id);
  const opp = TRAIT_OPPOSITES[id];
  // GĐ56: opposites are declared one-way (Smoker lists Athletic, but
  // Athletic already lists Unfit — and Unfit ALSO lists Athletic, so
  // a single find() would return 'unfit' and miss 'smoker') — drop
  // EVERY trait that lists this one as ITS opposite, so exclusivity
  // works both ways.
  const reverses = Object.keys(TRAIT_OPPOSITES).filter((k) => TRAIT_OPPOSITES[k] === id);
  let out = [...traitIds];
  if (opp) out = out.filter((t) => t !== opp);
  for (const r of reverses) out = out.filter((t) => t !== r);
  // GĐ59: exclusive groups — drop every other member of any group
  // this trait belongs to (the weight trio: one body, one weight).
  for (const group of TRAIT_EXCLUSIVE_GROUPS) {
    if (group.includes(id)) out = out.filter((t) => t === id || !group.includes(t));
  }
  out.push(id);
  return out;
}

// --- character ---------------------------------------------------------------------
export interface CharacterChoice {
  occupationId: string;
  traitIds: string[];
  /** shirt colour (hex, e.g. 0x3a3a44) */
  shirtColor: number;
  /** headband / sash colour (hex) */
  accentColor: number;
}

/** Appearance choices (the code-drawn ninja's palette). */
export const SHIRT_COLORS: { color: number; name: string }[] = [
  { color: 0x3a3a44, name: 'Xám' },
  { color: 0x2a4a6a, name: 'Xanh dương' },
  { color: 0x6a2a2a, name: 'Đỏ đậm' },
  { color: 0x3a5a2a, name: 'Xanh lá' },
];

export const ACCENT_COLORS: { color: number; name: string }[] = [
  { color: 0xc02828, name: 'Đỏ' },
  { color: 0xe0a020, name: 'Vàng' },
  { color: 0x2a8a5a, name: 'Xanh lá' },
];

export function defaultCharacter(): CharacterChoice {
  return {
    occupationId: 'carpenter',
    traitIds: [],
    shirtColor: SHIRT_COLORS[0].color,
    accentColor: ACCENT_COLORS[0].color,
  };
}

/** All the trait-derived multipliers for a run (computed once per run). */
export interface TraitEffects {
  /** XP multiplier (Fast Learner 1.3, Slow Learner 0.7) */
  xpMult: number;
  /** melee damage multiplier (Strong 1.10, Weak 0.90) */
  damageMult: number;
  /** run-speed multiplier (Athletic 1.05, Unfit 0.95) */
  runSpeedMult: number;
  /** fatigue-drain multiplier while running (Athletic 0.8, Unfit 1.25) */
  fatigueDrainMult: number;
  /** fatigue-regen multiplier while resting (Athletic 1.2) */
  fatigueRegenMult: number;
  /** timed-action speed for carpentry work (Handy 0.85, Clumsy 1.15) */
  craftTimeMult: number;
  /** panic rise multiplier (Brave 0.5, Cowardly 1.5) */
  panicRiseMult: number;
  /** extra fishing chance (Outdoorsman +0.10) */
  fishingBonus: number;
  /** movement-noise multiplier for zombie hearing (Graceful 0.75:
   * the scene divides the zombie's hear distance by this) */
  moveNoiseMult: number;
  /** wound-healing rate multiplier (Fast Healer 1.3) */
  healMult: number;
  /** cold-stress offset in bodyTempTarget (Outdoorsman +1.5 ≈ one
   * extra warmth point; Prone to Illness -1.5) */
  coldResist: number;
  /** forage find-chance bonus (Keen Eyesight +0.10, Short Sighted -0.10) */
  forageFindBonus: number;
  /** groan hearing range in metres (Keen Hearing 35, otherwise 25;
   * Deaf silences groans entirely — checked via has('deaf')) */
  groanRange: number;
  /** skin toughness for wound rolls (Thick Skinned 'thick', Thin
   * Skinned 'thin', otherwise 'normal') */
  skin: 'thick' | 'thin' | 'normal';
  has: (id: string) => boolean;
}

export function traitEffects(traitIds: string[]): TraitEffects {
  const has = (id: string): boolean => traitIds.includes(id);
  return {
    xpMult: has('fastLearner') ? 1.3 : has('slowLearner') ? 0.7 : 1,
    damageMult: has('strong') ? 1.1 : has('weak') ? 0.9 : 1,
    runSpeedMult: has('athletic') ? 1.05 : has('unfit') ? 0.95 : 1,
    fatigueDrainMult: has('athletic') ? 0.8 : has('unfit') ? 1.25 : 1,
    fatigueRegenMult: has('athletic') ? 1.2 : 1,
    craftTimeMult: has('handy') ? 0.85 : has('clumsy') ? 1.15 : 1,
    panicRiseMult: has('brave') ? 0.5 : has('cowardly') ? 1.5 : 1,
    fishingBonus: has('outdoorsman') ? 0.1 : 0,
    moveNoiseMult: has('graceful') ? 0.75 : 1,
    healMult: has('fastHealer') ? 1.3 : 1,
    coldResist: has('outdoorsman') ? 1.5 : has('sickly') ? -1.5 : 0,
    forageFindBonus: has('keenEyesight') ? 0.1 : has('poorEyesight') ? -0.1 : 0,
    groanRange: has('keenHearing') ? 35 : 25,
    skin: has('thickSkinned') ? 'thick' : has('thinSkinned') ? 'thin' : 'normal',
    has,
  };
}

export interface CharacterBuild {
  choice: CharacterChoice;
  occupation: Occupation;
  skills: SkillsState;
  effects: TraitEffects;
}

/**
 * Starting skill levels: occupation levels + trait bonuses (Handy +1
 * Carpentry, Outdoorsman +1 Fishing / +1 Farming), taking the max when
 * both give the same skill (a Carpenter with Handy stays at 3).
 */
export function startingSkills(occupationId: string, traitIds: string[]): SkillsState {
  const s = freshSkills();
  const occ = occupationById(occupationId);
  if (occ) {
    for (const [id, lv] of Object.entries(occ.skills)) {
      s[id as SkillId].level = Math.max(s[id as SkillId].level, lv ?? 0);
    }
  }
  if (traitIds.includes('handy')) s.carpentry.level = Math.max(s.carpentry.level, 1);
  if (traitIds.includes('outdoorsman')) {
    s.fishing.level = Math.max(s.fishing.level, 1);
    s.farming.level = Math.max(s.farming.level, 1);
  }
  return s;
}

/** Build the full run character from a creation choice. */
export function buildCharacter(choice: CharacterChoice): CharacterBuild {
  const occupation = occupationById(choice.occupationId) ?? OCCUPATIONS[2]; // carpenter fallback
  return {
    choice: { ...choice, occupationId: occupation.id, traitIds: [...choice.traitIds] },
    occupation,
    skills: startingSkills(occupation.id, choice.traitIds),
    effects: traitEffects(choice.traitIds),
  };
}

/**
 * A random legal character (for the "Ngẫu nhiên" button): a random
 * occupation, then random traits until the points balance out (>= 0).
 * `rng` is injectable so the check script can seed it.
 */
export function randomCharacter(rng: () => number): CharacterChoice {
  const occupationId = OCCUPATIONS[Math.floor(rng() * OCCUPATIONS.length)].id;
  const traitIds: string[] = [];
  // shuffle the traits, then take a random handful, topping up with
  // bad traits until the points are legal (a fresh character must be
  // startable — never negative)
  const shuffled = [...TRAITS].sort(() => rng() - 0.5);
  const want = 1 + Math.floor(rng() * 4); // 1-4 traits
  for (const t of shuffled) {
    if (traitIds.length >= want) break;
    // opposites are mutually exclusive (Zomboid) — skip a trait whose
    // opposite was already picked (GĐ59: same for exclusive groups —
    // the weight trio)
    const opp = TRAIT_OPPOSITES[t.id];
    if (opp && traitIds.includes(opp)) continue;
    if (traitIds.some((x) => traitsConflict(t.id, x))) continue;
    traitIds.push(t.id);
  }
  const bad = shuffled.filter((t) => t.kind === 'bad');
  let guard = 0;
  while (pointsOf(traitIds) < 0 && guard < bad.length) {
    const t = bad[guard++];
    if (traitIds.includes(t.id)) continue;
    const opp = TRAIT_OPPOSITES[t.id];
    if (opp && traitIds.includes(opp)) continue;
    if (traitIds.some((x) => traitsConflict(t.id, x))) continue;
    traitIds.push(t.id);
  }
  // safety net: with opposites blocked, the bad traits left may not
  // cover a very expensive good pick — drop the priciest good trait
  // until the points balance out (a fresh character must be startable)
  while (pointsOf(traitIds) < 0) {
    const good = traitIds.filter((id) => traitById(id)?.kind === 'good');
    if (good.length === 0) break;
    const worst = good.reduce((a, b) =>
      (traitById(a)?.cost ?? 0) < (traitById(b)?.cost ?? 0) ? a : b,
    );
    traitIds.splice(traitIds.indexOf(worst), 1);
  }
  return {
    occupationId,
    traitIds,
    shirtColor: SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)].color,
    accentColor: ACCENT_COLORS[Math.floor(rng() * ACCENT_COLORS.length)].color,
  };
}

/** The highest skill (for the death screen: "Kỹ năng cao nhất"). */
export function bestSkill(s: SkillsState): { id: SkillId; level: number } {
  let best: SkillId = 'strength';
  for (const id of SKILL_IDS) {
    if (s[id].level > s[best].level) best = id;
  }
  return { id: best, level: s[best].level };
}

/** Food ids that count as "cooked" (Cooking bonus applies when eaten). */
export const COOKED_FOOD_IDS = new Set(['cooked_rice', 'soup', 'fish_cooked', 'canned_heated', 'meat_cooked']);

export function isCookedFood(defId: string): boolean {
  return COOKED_FOOD_IDS.has(defId);
}
