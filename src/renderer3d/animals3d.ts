// Thú hoang SỐNG trong thế giới 3D (loop6-animals) — thỏ + hươu (+ hươu
// con theo đàn), gặm cỏ, bỏ chạy, ngủ ban đêm, xẻ thịt. Pure
// TypeScript (no three.js, no DOM) so node checks can bundle it
// directly — same pattern as forage3d.ts / generator3d.ts. The live
// meshes + per-frame step live in world3d.ts (LivingWorld3D); the [E]
// butcher action + save wiring live in main3d.ts.
//
// Số liệu theo Zomboid vanilla (B42) + mirror bản 2D cũ
// GĐ74–GĐ81, ghi rõ chỗ nào khác:
// - HP: thỏ 10, hươu 40, hươu con 15 (2D RABBIT_HP / DEER_HP /
//   FAWN_HP — B42 không công bố HP thú; brief loop6 cũng chốt thỏ
//   ~10, hươu ~40).
// - Tốc độ chạy trốn: thỏ 5.5, hươu 7.0, hươu con 4.5 m/s (2D — hươu
//   nhanh hơn người chạy nước rút 6.5 m/s, thỏ chậm hơn, hươu con
//   đuổi kịp được); tốc độ lang thang 0.8 / 1.2 / 1.0 m/s (2D).
// - Gặm cỏ (GĐ80): hươu + hươu con 40% dừng ăn 10–30s khi bình tĩnh
//   trên cỏ, kém cảnh giác 2m trong lúc ăn; thỏ KHÔNG gặm (2D: thỏ
//   ăn kiểu khác, không có tư thế cúi đầu).
// - Ngủ (GĐ81): cả 3 loài 50% nằm ngủ khi bình tĩnh vào ban đêm
//   22:00–05:00, 150–450 giây, kém cảnh giác 4m, tiếng ồn lớn đánh
//   thức; tỉnh lúc trời sáng. Lệch vanilla như 2D (B42.20 không có
//   khung giờ ngủ cố định — xem ghi chú trong 2D animals.ts).
// - Đàn hươu (GĐ79): 1 đàn/quận — đúng 1 hươu đực + 2–3 hươu cái +
//   1–2 hươu con, bám quanh 1 bãi cỏ (bán kính 15m), báo động đàn
//   trong 25m; hươu con bám theo hươu mẹ trong 8m (GĐ78).
// - Xẻ thịt (GĐ74/75/77/78): thỏ 2 thịt + 1 da thỏ + 1 gân; hươu
//   6 thịt + 1 da hươu + 2 gân + 5 xương; hươu con 2 thịt + 1 da thỏ
//   (da nhỏ) + 1 gân, không xương. Thịt là `raw_meat` sẵn có — hạn
//   hỏng 2 ngày theo SPOIL_DAYS_3D của cooking3d.ts, nấu được bằng
//   công thức thịt nướng / thịt hầm sẵn có (kể cả luật món ôi đợt 4).
// - Zombie KHÔNG săn thú (B42: thú không thành zombie; zombie chỉ
//   nhắm người chơi) — thú chỉ bỏ chạy khi zombie lại gần.
// - Bẫy (đợt 4): tỉ lệ dính đã có +5%/con thú sống trong 25m
//   (TRAPS3D.perAnimal) — nối với thú sống THẬT qua
//   countAnimalsNear3D (trước đây đếm trên worldMgr.animals vốn đã
//   là thú sống, giờ spawn theo cỏ + lưu per-zone nên số đếm là
//   thật, không còn trừu tượng).
//
// KHÁC 2D (ghi rõ, có chủ ý):
// - Bán kính bỏ chạy: 2D thỏ 12m / hươu 18m / hươu con 12m. 3D
//   dùng thỏ 8m / hươu 12m / hươu con 8m (brief loop6 chốt "~8m") —
//   các quận 3D là đô thị dày đặc, bãi cỏ nhỏ; 18m trong công viên
//   Hoàng Cầu sẽ làm hươu chạy suốt không bao giờ thấy được gần.
//   Ngủ -4m / gặm cỏ -2m giữ nguyên như 2D.
// - 3D KHÔNG có lén lút (không phím sneak) nên không có bán kính
//   riêng cho sneaking — 2D halved radius khi lén không áp dụng.
// - Số lượng: 2D thỏ 5/quận cố định + 1 đàn hươu/quận. 3D thỏ
//   5 + 1 mỗi stage xói mòn (5–9/quận, stage theo
//   erosionStageForDay3D — xói mòn càng cao thú càng nhiều, như
//   forage) + 1 đàn hươu/quận. Tổng 9–15 con/quận, thay cho con số
//   cố định cũ 18 thỏ + 10 hươu spawn cạnh đường (không theo cỏ).
// - Spawn theo landuse park/grass (điểm trong polygon, không phải
//   cạnh đường): thỏ rải trong cỏ/công viên/ven hồ, đàn hươu trên
//   bãi cỏ rộng (vòng 8m toàn cỏ, như 2D DEER_OPEN_GRASS_RADIUS).
// - Xẻ thịt tốn thời gian game như hái lượm (thỏ/hươu con 10 phút,
//   hươu 20 phút — 2D tính bằng giây thật 8/20/10s; đồng hồ 3D
//   chạy ~1 giờ game / 10 giây thật nên quy ra phút game) + tick
//   y tế như mọi hành động tốn thời gian khác.
// - Dao xẻ thịt: 2D cần dao bếp/dao thép/dao xương (không có trong
//   3D). 3D dùng Katana hoặc Rìu cứu hỏa trong túi — hai lưỡi sắc
//   sẵn có, đúng tinh thần B42 "a sharp knife".
// - Xác thú: 2D không bao giờ thối, cap 20 thỏ / 10 hươu / 10 hươu
//   con. 3D giữ cap đó (tổng tối đa 20 xác/quận trong store — xác
//   cũ nhất bị dọn khi vượt cap).

import { erosionStageForDay3D } from './forage3d';
import type { SpatialIndex } from './spatial3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export type AnimalKind3D = 'rabbit' | 'deer' | 'fawn';

/** Live-animal behaviour state (B42: walk, eat, sleep — 2D GĐ80/81). */
export type AnimalState3D = 'wander' | 'flee' | 'graze' | 'sleep';

/** One live wild animal as plain data (the scene's Animal3D in
 *  world3d.ts carries exactly these fields + mesh bookkeeping). */
export interface Animal3DState {
  id: number;
  kind: AnimalKind3D;
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  alive: boolean;
  state: AnimalState3D;
  /** current wander / flee target (world metres) */
  tx: number;
  tz: number;
  /** seconds until a new wander target is picked */
  retarget: number;
  /** hop phase (drives the draw bob) */
  phase: number;
  seed: number;
  /** seconds spent fleeing */
  fleeT: number;
  /** seconds the nearest threat has stayed beyond the calm radius */
  calmT: number;
  /** seconds left grazing (0 when not grazing) */
  grazeT: number;
  /** graze decisions made so far (drives the deterministic roll) */
  grazeRolls: number;
  /** seconds left sleeping (0 when not sleeping) */
  sleepT: number;
  /** sleep decisions made so far (drives the deterministic roll) */
  sleepRolls: number;
  /** deer sex — bucks are drawn with antlers in 2D; 3D boxes have
   *  no antlers, but the sex still decides the herd (1 buck). */
  sex?: 'buck' | 'doe';
  /** a fawn's mother doe (stable id into the zone's animal list) */
  motherId?: number;
  /** where the animal is fleeing from (the threat that scared it —
   *  shared with herd-mates as the alarm, GĐ79) */
  fleeThreat?: { x: number; z: number };
  /** zone slug (save store only — live animals belong to the
   *  current zone; old saves omit it) */
  zone?: string;
}

/** A dead animal waiting to be butchered (NOT a zombie corpse: no
 *  loot roll, no rot — the meat rots only once it is in the bag,
 *  on the raw_meat 2-day spoil clock). */
export interface AnimalCarcass3D {
  id: number;
  kind: AnimalKind3D;
  x: number;
  z: number;
  /** in-game day the animal died (bookkeeping only) */
  bornDay: number;
  zone?: string;
}

/** The numbers that make one animal differ from another in the
 *  shared flee/wander step (2D AnimalSpec, x/z instead of x/y). */
export interface AnimalSpec3D {
  /** flee radius vs the player on foot (metres) */
  fleeRadius: number;
  /** flee radius vs a zombie that wanders close (metres) */
  zombieFleeRadius: number;
  /** flee speed (m/s) */
  fleeSpeed: number;
  /** wander speed (m/s) */
  wanderSpeed: number;
  /** beyond this distance a fleeing animal starts calming down */
  calmRadius: number;
  /** seconds the threat must stay beyond the calm radius before
   *  the animal goes back to wandering */
  calmTimeSec: number;
  /** chance a calm animal stops to graze instead of picking a new
   *  wander target (only on grass). Undefined/0 = never grazes. */
  grazeChance?: number;
  /** chance a calm animal lies down to sleep instead of picking a
   *  new wander target (only at night). Undefined/0 = never. */
  sleepChance?: number;
}

export const ANIMALS3D = {
  /** [E] reach for butchering a carcass (same as traps / plots) */
  butcherReach: 2.8,
  /** game-minutes a butcher job advances the clock (2D real seconds
   *  8/20/10s, see header — the 3D clock runs ~1h/10s real) */
  butcherMinutes: { rabbit: 10, deer: 20, fawn: 10 } as Record<AnimalKind3D, number>,
  /** XP for butchering a carcass (same as the old melee-hunt XP) */
  xpPerButcher: 25,
  /** night window for the sleep roll (2D SLEEP_START/END_HOUR) */
  sleepStartHour: 22,
  sleepEndHour: 5,
  /** chance a calm animal lies down at night (2D SLEEP_CHANCE) */
  sleepChance: 0.5,
  /** sleep duration, real seconds (2D SLEEP_MIN/MAX_SEC) */
  sleepMinSec: 150,
  sleepMaxSec: 450,
  /** alert penalty while sleeping (2D SLEEP_ALERT_PENALTY_M) */
  sleepAlertPenaltyM: 4,
  /** chance a calm deer/fawn stops to graze (2D GRAZE_CHANCE) */
  grazeChance: 0.4,
  /** graze duration, real seconds (2D GRAZE_MIN/MAX_SEC) */
  grazeMinSec: 10,
  grazeMaxSec: 30,
  /** alert penalty while grazing (2D GRAZE_ALERT_PENALTY_M) */
  grazeAlertPenaltyM: 2,
  /** rabbits per zone: base + 1 per erosion stage (5–9) */
  rabbitsBase: 5,
  rabbitsPerErosionStage: 1,
  /** spawn tries to keep animals this far from the player */
  rabbitSpawnMinPlayerDist: 40,
  deerSpawnMinPlayerDist: 60,
  /** respawn trickle only places animals at least this far away */
  respawnMinPlayerDist: 60,
  /** seconds between respawn-trickle attempts */
  respawnIntervalSec: 30,
  /** herd radius: a calm adult wanders within this of the herd
   *  centre (2D HERD_RADIUS) */
  herdRadius: 15,
  /** alarm radius: a fleeing herd member alarms mates this close
   *  (2D HERD_ALARM_RADIUS) */
  herdAlarmRadius: 25,
  /** open-grass ring radius for the herd centre (2D
   *  DEER_OPEN_GRASS_RADIUS) */
  openGrassRadius: 8,
  /** follow radius: a calm fawn wanders within this of its mother
   *  (2D FAWN_FOLLOW_RADIUS) */
  fawnFollowRadius: 8,
  /** carcass caps per kind (2D RABBIT/DEER/FAWN_CARCASS_CAP) */
  carcassCap: { rabbit: 20, deer: 10, fawn: 10 } as Record<AnimalKind3D, number>,
} as const;

/** HP (2D RABBIT_HP / DEER_HP / FAWN_HP; brief: rabbit ~10, deer ~40). */
export const ANIMAL_HP_3D: Record<AnimalKind3D, number> = { rabbit: 10, deer: 40, fawn: 15 };

export const ANIMAL_SPEC_3D: Record<AnimalKind3D, AnimalSpec3D> = {
  // Flee radii are the 3D adjustment (brief "~8m"): 2D uses
  // rabbit 12 / deer 18 / fawn 12 — see the module header.
  rabbit: {
    fleeRadius: 8, zombieFleeRadius: 8, fleeSpeed: 5.5, wanderSpeed: 0.8,
    calmRadius: 20, calmTimeSec: 3, sleepChance: ANIMALS3D.sleepChance,
  },
  deer: {
    fleeRadius: 12, zombieFleeRadius: 10, fleeSpeed: 7.0, wanderSpeed: 1.2,
    calmRadius: 25, calmTimeSec: 3, grazeChance: ANIMALS3D.grazeChance, sleepChance: ANIMALS3D.sleepChance,
  },
  fawn: {
    fleeRadius: 8, zombieFleeRadius: 8, fleeSpeed: 4.5, wanderSpeed: 1.0,
    calmRadius: 20, calmTimeSec: 3, grazeChance: ANIMALS3D.grazeChance, sleepChance: ANIMALS3D.sleepChance,
  },
};

export function animalSpec3D(kind: AnimalKind3D): AnimalSpec3D {
  return ANIMAL_SPEC_3D[kind];
}

export const ANIMAL_NAME_3D: Record<AnimalKind3D, string> = {
  rabbit: 'Thỏ',
  deer: 'Hươu',
  fawn: 'Hươu con',
};

/** Rabbits in a zone on a given game day: 5 + 1 per erosion stage
 *  (5–9 — more wildlife as the city rewilds, like forage). */
export function rabbitCountForDay3D(day: number): number {
  return ANIMALS3D.rabbitsBase + ANIMALS3D.rabbitsPerErosionStage * erosionStageForDay3D(day);
}

/** True when the game hour is inside the animals' night window
 *  (2D isAnimalNightHour: 22:00–05:00). */
export function isAnimalNightHour3D(hour: number): boolean {
  return hour >= ANIMALS3D.sleepStartHour || hour < ANIMALS3D.sleepEndHour;
}

/** Deterministic roll in [0, 1) from (seed, decision count, salt)
 *  — same sin-hash shape as 2D grazeHash/sleepHash, separate
 *  constants per stream so graze and sleep rolls are independent.
 *  Pure, so a test can count grazes/sleeps over many seeds. */
export function animalHash3D(seed: number, n: number, salt: number): number {
  const s = Math.sin(seed * 12.9898 + n * 78.233 + salt * 39.346) * 43758.5453;
  return s - Math.floor(s);
}

/** Fresh live animal (spawn). `sex` only for deer; `motherId` only
 *  for fawns. */
export function newAnimal3D(
  id: number,
  kind: AnimalKind3D,
  x: number,
  z: number,
  rng: () => number,
  opts?: { sex?: 'buck' | 'doe'; motherId?: number; zone?: string },
): Animal3DState {
  return {
    id, kind, x, z,
    vx: (rng() - 0.5) * 2, vz: (rng() - 0.5) * 2,
    hp: ANIMAL_HP_3D[kind], alive: true, state: 'wander',
    tx: x, tz: z, retarget: 2 + rng() * 4, phase: rng() * 6.28, seed: rng() * 100,
    fleeT: 0, calmT: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0,
    sex: opts?.sex, motherId: opts?.motherId, zone: opts?.zone,
  };
}

// --- herd ---------------------------------------------------------------

/** One herd's composition — always exactly 1 buck (2D:
 *  "at most 1 buck"), 2-3 does, 1-2 fawns (4-6 animals). */
export interface HerdComposition3D {
  bucks: number;
  does: number;
  fawns: number;
}

export function pickHerdComposition3D(rand: () => number): HerdComposition3D {
  return {
    bucks: 1,
    does: 2 + Math.floor(rand() * 2),
    fawns: 1 + Math.floor(rand() * 2),
  };
}

export function herdSize3D(c: HerdComposition3D): number {
  return c.bucks + c.does + c.fawns;
}

// --- threat / alarm -----------------------------------------------------

/** One alarmed herd-mate: its position + the threat that alarmed
 *  it (2D HerdAlarm, x/z instead of x/y). */
export interface HerdAlarm3D {
  x: number;
  z: number;
  tx: number;
  tz: number;
}

/** Nearest threat to an animal: the player (flee radius, shrunk
 *  while grazing/sleeping — head down / drowsy) or the nearest
 *  zombie. Zombies never CHASE animals (B42) — the animal only
 *  flees a zombie that wanders into range. Returns null when
 *  nothing is close enough to scare it. */

// Scratch tái dùng cho queryRadius trong animalThreat3D — queryRadius
// tự reset `out.length = 0`, dùng chung 1 mảng cho mọi thú trong frame
// để không alloc mỗi lần gọi (JS đơn luồng, dùng xong ngay trong call).
const threatScratch: number[] = [];

export function animalThreat3D(
  a: Animal3DState,
  px: number,
  pz: number,
  zombies: { x: number; z: number; alive?: boolean }[],
  spec: AnimalSpec3D,
  // O1a: zombie index (S3, id = slot trong `zombies[]`) — có thì tra
  // theo ô thay vì quét toàn mảng; không có thì quét cũ (fallback,
  // như emitNoise). Query trả `<= zr` nên vẫn lọc lại `< zr` bên
  // dưới: zombie đúng biên bán kính vẫn không dọa, như cũ.
  zombieIndex?: SpatialIndex | null,
): { x: number; z: number } | null {
  const pen =
    a.state === 'graze' ? ANIMALS3D.grazeAlertPenaltyM
    : a.state === 'sleep' ? ANIMALS3D.sleepAlertPenaltyM : 0;
  const pr = Math.max(1, spec.fleeRadius - pen);
  const zr = Math.max(1, spec.zombieFleeRadius - pen);
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  const pd = Math.hypot(px - a.x, pz - a.z);
  if (pd < pr) {
    best = { x: px, z: pz };
    bestD = pd;
  }
  if (zombieIndex) {
    for (const id of zombieIndex.queryRadius(a.x, a.z, zr, threatScratch)) {
      const z = zombies[id];
      if (!z || z.alive === false) continue;
      const zd = Math.hypot(z.x - a.x, z.z - a.z);
      if (zd < zr && zd < bestD) {
        best = { x: z.x, z: z.z };
        bestD = zd;
      }
    }
  } else {
    for (const z of zombies) {
      if (z.alive === false) continue;
      const zd = Math.hypot(z.x - a.x, z.z - a.z);
      if (zd < zr && zd < bestD) {
        best = { x: z.x, z: z.z };
        bestD = zd;
      }
    }
  }
  return best;
}

/** The threat an animal should flee from because an alarmed
 *  herd-mate shared it (2D herdAlarmThreat). */
export function herdAlarmThreat3D(
  alarms: HerdAlarm3D[],
  ax: number,
  az: number,
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const al of alarms) {
    const d = Math.hypot(al.x - ax, al.z - az);
    if (d < ANIMALS3D.herdAlarmRadius && d < bestD) {
      best = { x: al.tx, z: al.tz };
      bestD = d;
    }
  }
  return best;
}

/** The loud-noise startle (2D noiseStartleThreat, GĐ81): the
 *  nearest noise event whose radius reaches the animal, else null.
 *  Only sleeping animals consult it — vanilla B42 animals have no
 *  noise sense at all, so this path is sleeping-only by design (a
 *  gunshot next to a sleeping deer that keeps sleeping would read
 *  as broken). */
export function noiseStartleThreat3D(
  noises: { x: number; z: number; radius: number }[],
  ax: number,
  az: number,
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const n of noises) {
    const d = Math.hypot(n.x - ax, n.z - az);
    if (d < n.radius && d < bestD) {
      best = { x: n.x, z: n.z };
      bestD = d;
    }
  }
  return best;
}

// --- the step -----------------------------------------------------------

export interface TickAnimalCtx3D {
  px: number;
  pz: number;
  zombies: { x: number; z: number; alive?: boolean }[];
  /** O1a: zombie index (S3, id = slot trong `zombies[]`) — có thì
   *  animalThreat3D tra theo ô, không có thì quét cũ. */
  zombieIndex?: SpatialIndex | null;
  isBlocked: (x: number, z: number) => boolean;
  /** the scene's grass test (park/grass landuse) */
  isGrass: (x: number, z: number) => boolean;
  /** true inside the night window (22:00–05:00) */
  isNight: boolean;
  /** live loud noises this frame ({x, z, radius} — gunshots etc.) */
  noises: { x: number; z: number; radius: number }[];
  /** alarmed herd-mates (deer/fawns only — rabbits are solitary) */
  alarms?: HerdAlarm3D[];
  /** anchor for a calm animal: the herd centre (adults, radius 15)
   *  or the mother doe's position (fawns, radius 8) */
  anchor?: { x: number; z: number; radius: number };
}

/**
 * One animal step (pure apart from mutating `a` in place, like the
 * zombie step). Movement is axis-separated so a fleeing animal
 * slides along walls instead of teleporting through them.
 *
 * Sleeping animals wake at daybreak even if their timer has not
 * run out (the player may have fast-forwarded the night at 10x);
 * grazing is a DAYTIME action (the graze roll never fires at
 * night, the sleep roll never fires by day).
 *
 * Returns `'fled'` exactly on the wander/graze/sleep -> flee
 * transition (the scene shows the "Có thỏ!" / "Có hươu!" notice
 * once per run on it), else null.
 */
export function tickAnimal3D(a: Animal3DState, dt: number, ctx: TickAnimalCtx3D): 'fled' | null {
  const spec = animalSpec3D(a.kind);
  // Old literals / old saves lack the graze/sleep fields — normalise
  // so the step never does arithmetic on undefined.
  if (a.grazeT === undefined) a.grazeT = 0;
  if (a.grazeRolls === undefined) a.grazeRolls = 0;
  if (a.sleepT === undefined) a.sleepT = 0;
  if (a.sleepRolls === undefined) a.sleepRolls = 0;
  if (a.fleeT === undefined) a.fleeT = 0;
  if (a.calmT === undefined) a.calmT = 0;
  if (a.retarget === undefined) a.retarget = 0;

  // Sleeping animals consult the noise list first: a loud noise
  // within earshot startles them awake (sleeping-only — wandering
  // / grazing animals never noise-startle, see the header).
  let threat: { x: number; z: number } | null = null;
  if (a.state === 'sleep') {
    threat = noiseStartleThreat3D(ctx.noises, a.x, a.z);
  }
  if (!threat) {
    threat =
      animalThreat3D(a, ctx.px, ctx.pz, ctx.zombies, spec, ctx.zombieIndex ?? null) ??
      (a.kind === 'rabbit' ? null : (ctx.alarms ? herdAlarmThreat3D(ctx.alarms, a.x, a.z) : null));
  }

  let fled: 'fled' | null = null;
  if (threat) {
    if (a.state !== 'flee') {
      a.state = 'flee';
      fled = 'fled';
    }
    a.grazeT = 0;
    a.sleepT = 0;
    a.fleeT += dt;
    a.calmT = 0;
    a.fleeThreat = { x: threat.x, z: threat.z };
    const dx = a.x - threat.x;
    const dz = a.z - threat.z;
    const d = Math.hypot(dx, dz) || 1;
    const jx = Math.sin(a.seed * 7.3) * 0.35;
    const jz = Math.cos(a.seed * 5.1) * 0.35;
    a.tx = a.x + (dx / d + jx) * 4;
    a.tz = a.z + (dz / d + jz) * 4;
  } else if (a.state === 'flee') {
    const pd = Math.hypot(ctx.px - a.x, ctx.pz - a.z);
    const arrived = Math.hypot(a.tx - a.x, a.tz - a.z) < 0.3;
    if (pd > spec.calmRadius || arrived) {
      a.calmT += dt;
      if (a.calmT >= spec.calmTimeSec) {
        a.state = 'wander';
        a.fleeT = 0;
        a.calmT = 0;
        a.retarget = 0;
        a.fleeThreat = undefined;
      }
    }
  } else if (a.state === 'graze') {
    // Standing still, head down, until the timer runs out.
    a.grazeT -= dt;
    if (a.grazeT <= 0) {
      a.grazeT = 0;
      a.state = 'wander';
      a.retarget = 0;
    }
  } else if (a.state === 'sleep') {
    // Lying still until the timer runs out or day breaks.
    a.sleepT -= dt;
    if (a.sleepT <= 0 || !ctx.isNight) {
      a.sleepT = 0;
      a.state = 'wander';
      a.retarget = 0;
    }
  }

  // Calm movement: wander toward the target; on arrival (or when
  // the retarget timer expires) pick a new target — or stop to
  // graze (day, on grass, deer/fawns) / sleep (night).
  if (a.state === 'wander') {
    a.retarget -= dt;
    const dx = a.tx - a.x;
    const dz = a.tz - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.5 || a.retarget <= 0) {
      // Anchored animals (herd adults / fawns) never stray past
      // the anchor radius — past it, they turn back toward it.
      const anchor = ctx.anchor;
      if (anchor && Math.hypot(a.x - anchor.x, a.z - anchor.z) > anchor.radius) {
        a.tx = anchor.x + (Math.sin(a.seed * 3.1) * 2);
        a.tz = anchor.z + (Math.cos(a.seed * 2.7) * 2);
        a.retarget = 3 + animalHash3D(a.seed, a.grazeRolls + a.sleepRolls, 3) * 3;
      } else if (ctx.isNight && spec.sleepChance) {
        // Night: roll to lie down and sleep (all three species).
        a.sleepRolls++;
        if (animalHash3D(a.seed, a.sleepRolls, 0) < (spec.sleepChance ?? 0)) {
          a.state = 'sleep';
          a.sleepT = ANIMALS3D.sleepMinSec + animalHash3D(a.seed, a.sleepRolls, 1) * (ANIMALS3D.sleepMaxSec - ANIMALS3D.sleepMinSec);
          a.vx = 0;
          a.vz = 0;
          return null;
        }
        pickWanderTarget3D(a, spec, anchor);
      } else if (!ctx.isNight && spec.grazeChance && ctx.isGrass(a.x, a.z)) {
        // Day, on grass: roll to stop and graze (deer/fawns only —
        // rabbits carry no grazeChance).
        a.grazeRolls++;
        if (animalHash3D(a.seed, a.grazeRolls, 0) < (spec.grazeChance ?? 0)) {
          a.state = 'graze';
          a.grazeT = ANIMALS3D.grazeMinSec + animalHash3D(a.seed, a.grazeRolls, 1) * (ANIMALS3D.grazeMaxSec - ANIMALS3D.grazeMinSec);
          a.vx = 0;
          a.vz = 0;
          return null;
        }
        pickWanderTarget3D(a, spec, anchor);
      } else {
        pickWanderTarget3D(a, spec, anchor);
      }
    }
  }

  // Move (axis-separated, so walls slide instead of blocking dead).
  const speed = a.state === 'flee' ? spec.fleeSpeed : a.state === 'wander' ? spec.wanderSpeed : 0;
  if (speed > 0) {
    const dx = a.tx - a.x;
    const dz = a.tz - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const stepX = (dx / d) * speed * dt;
    const stepZ = (dz / d) * speed * dt;
    const nx = a.x + stepX;
    if (!ctx.isBlocked(nx, a.z)) a.x = nx;
    const nz = a.z + stepZ;
    if (!ctx.isBlocked(a.x, nz)) a.z = nz;
    a.vx = (dx / d) * speed;
    a.vz = (dz / d) * speed;
  } else {
    a.vx = 0;
    a.vz = 0;
  }
  return fled;
}

/** Pick a new wander target around the anchor (or around self when
 *  unanchored), 4–10 m away. */
function pickWanderTarget3D(a: Animal3DState, spec: AnimalSpec3D, anchor?: { x: number; z: number; radius: number }): void {
  const cx = anchor ? anchor.x : a.x;
  const cz = anchor ? anchor.z : a.z;
  const ang = animalHash3D(a.seed, a.grazeRolls + a.sleepRolls + 7, 5) * Math.PI * 2;
  const r = 4 + animalHash3D(a.seed, a.grazeRolls + a.sleepRolls + 7, 6) * 6;
  a.tx = cx + Math.cos(ang) * Math.min(r, anchor ? anchor.radius : r);
  a.tz = cz + Math.sin(ang) * Math.min(r, anchor ? anchor.radius : r);
  a.retarget = 3 + animalHash3D(a.seed, a.grazeRolls + a.sleepRolls + 7, 7) * 4;
  void spec;
}

// --- spawn picking ------------------------------------------------------

/** Spawn-point picker (2D pickRabbitSpawn, x/z): `tryPoint` yields
 *  candidate points; `accept` is the scene's grass test (not in
 *  water / a building / on a road). Tries `attempts` candidates,
 *  keeps the first acceptable one at least `minPlayerDist` from the
 *  player; returns null when the map has no acceptable spot (the
 *  zone simply gets fewer animals — never spawn on a road or in a
 *  lake to fill a quota). */
export function pickAnimalSpawn3D(
  tryPoint: () => { x: number; z: number },
  accept: (x: number, z: number) => boolean,
  px: number,
  pz: number,
  minPlayerDist: number = ANIMALS3D.rabbitSpawnMinPlayerDist,
  attempts = 60,
): { x: number; z: number } | null {
  for (let i = 0; i < attempts; i++) {
    const p = tryPoint();
    if (Math.hypot(p.x - px, p.z - pz) < minPlayerDist) continue;
    if (!accept(p.x, p.z)) continue;
    return p;
  }
  return null;
}

/** A fawn spawn point next to its mother doe (2D pickFawnNearDoe):
 *  candidates in the 2–4 m ring around the doe; first acceptable
 *  one wins, else null (the scene falls back to open grass and the
 *  fawn is motherless). */
export function pickFawnNearDoe3D(
  tryPoint: () => { x: number; z: number },
  accept: (x: number, z: number) => boolean,
  attempts = 20,
): { x: number; z: number } | null {
  for (let i = 0; i < attempts; i++) {
    const p = tryPoint();
    if (!accept(p.x, p.z)) continue;
    return p;
  }
  return null;
}

// --- butcher ------------------------------------------------------------

/** Sharp blades that can butcher an animal in 3D (2D needs a knife;
 *  3D has no knife item — Katana / Rìu cứu hỏa are the sharp blades
 *  a starting character can hold). Order matters: the katana is
 *  preferred when both are held. loop9-hidecraft: Dao xương chế
 *  được cũng xẻ thịt được (lưỡi xương sắc, cán quấn vải). */
export const BUTCHER_TOOL_IDS_3D = ['katana', 'axe', 'bone_knife'] as const;

/** First butcher tool id the inventory holds, or null. */
export function findButcherTool3D(has: (id: string) => boolean): string | null {
  for (const id of BUTCHER_TOOL_IDS_3D) if (has(id)) return id;
  return null;
}

export interface ButcherYield3D {
  /** raw-meat portions (`raw_meat` item — 2-day spoil, cooks via
   *  the existing grilled-meat / stew recipes) */
  meat: number;
  /** hide item id: `rabbit_pelt` (small — rabbit + fawn) or
   *  `deer_hide` (large — adult deer) */
  hideId: 'rabbit_pelt' | 'deer_hide';
  hide: number;
  /** sinew (`sinew` item) */
  sinew: number;
  /** bones (`bone` item) */
  bones: number;
}

/** Flat butcher yield (2D butcherRabbitYield / butcherDeerYield /
 *  butcherFawnYield, with 3D item ids). */
export function butcherYield3D(kind: AnimalKind3D): ButcherYield3D {
  if (kind === 'deer') return { meat: 6, hideId: 'deer_hide', hide: 1, sinew: 2, bones: 5 };
  if (kind === 'fawn') return { meat: 2, hideId: 'rabbit_pelt', hide: 1, sinew: 1, bones: 0 };
  return { meat: 2, hideId: 'rabbit_pelt', hide: 1, sinew: 1, bones: 0 };
}

/** One-line butcher summary for the toast. */
export function butcherYieldText3D(kind: AnimalKind3D): string {
  const y = butcherYield3D(kind);
  const parts = [`+${y.meat} Thịt tươi`, `+${y.hide} ${y.hideId === 'deer_hide' ? 'Da hươu' : 'Da thỏ'}`];
  if (y.sinew > 0) parts.push(`+${y.sinew} Gân thú`);
  if (y.bones > 0) parts.push(`+${y.bones} Xương thú`);
  return parts.join(', ');
}

// --- traps: live-animal density ------------------------------------------

/** Live animals within `radius` of a point — the trap density
 *  bonus counts REAL animals now (TRAPS3D.perAnimal +5%/con, cap
 *  +15%), not an abstract number. */
export function countAnimalsNear3D(
  animals: { x: number; z: number; alive: boolean }[],
  x: number,
  z: number,
  radius: number,
): number {
  let n = 0;
  for (const a of animals) {
    if (!a.alive) continue;
    if (Math.hypot(a.x - x, a.z - z) <= radius) n++;
  }
  return n;
}

// --- per-zone save store (loop3-gen-vanish pattern) ----------------------
// Live animals are THREE-driven in world3d (wiped by clearAll() on
// every loadZone), so this plain-data store — one entry per live
// animal + one per carcass, tagged with its zone — is what survives
// zone changes and what saveGame serialises. Old saves have no
// `animals` field at all: they load with a fresh spawn (no crash,
// no version bump), exactly like traps / campfires before them.

export type PlacedAnimalSave = Animal3DState;
export type PlacedCarcassSave = AnimalCarcass3D;

/** Snapshot the live animals of one zone into the store, replacing
 *  that zone's stored entries. Returns the new store (the input
 *  array is not mutated). */
export function snapshotAnimalStore(
  store: PlacedAnimalSave[],
  zone: string,
  live: Animal3DState[],
): PlacedAnimalSave[] {
  const kept = store.filter((a) => (a.zone ?? zone) !== zone);
  for (const a of live) {
    if (!a.alive) continue;
    kept.push({ ...a, x: +a.x.toFixed(1), z: +a.z.toFixed(1), tx: +a.tx.toFixed(1), tz: +a.tz.toFixed(1), zone });
  }
  return kept;
}

/** Live animals stored for one zone — what loadZone restores there. */
export function animalsForZone(store: PlacedAnimalSave[], zone: string): PlacedAnimalSave[] {
  return store.filter((a) => (a.zone ?? zone) === zone);
}

/** Merge a save's animal list into the store (same dedup rule as
 *  mergeGeneratorSave: same zone, < 0.6 m away keeps the store
 *  entry). Old saves' zone-less entries belong to the save's zone.
 *  Dead / malformed entries are dropped. */
export function mergeAnimalSave(
  store: PlacedAnimalSave[],
  list: unknown,
  fallbackZone: string,
): PlacedAnimalSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<Animal3DState>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.kind !== 'rabbit' && e.kind !== 'deer' && e.kind !== 'fawn') continue;
    if (e.alive === false) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((a) => (a.zone ?? fallbackZone) === zone && Math.hypot(a.x - (e.x as number), a.z - (e.z as number)) < 0.6)) continue;
    const kind = e.kind as AnimalKind3D;
    out.push({
      id: typeof e.id === 'number' ? e.id : Date.now() + out.length,
      kind,
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      vx: 0, vz: 0,
      hp: typeof e.hp === 'number' && Number.isFinite(e.hp) ? Math.max(1, Math.min(ANIMAL_HP_3D[kind], e.hp)) : ANIMAL_HP_3D[kind],
      alive: true,
      state: 'wander',
      tx: +(e.x as number).toFixed(1),
      tz: +(e.z as number).toFixed(1),
      retarget: 0,
      phase: typeof e.phase === 'number' ? e.phase : 0,
      seed: typeof e.seed === 'number' ? e.seed : Math.random() * 100,
      fleeT: 0, calmT: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0,
      sex: e.sex === 'buck' || e.sex === 'doe' ? e.sex : undefined,
      motherId: typeof e.motherId === 'number' ? e.motherId : undefined,
      zone,
    });
  }
  return out;
}

/** Snapshot the carcasses of one zone into the store, replacing
 *  that zone's stored entries. */
export function snapshotCarcassStore(
  store: PlacedCarcassSave[],
  zone: string,
  live: AnimalCarcass3D[],
): PlacedCarcassSave[] {
  const kept = store.filter((c) => (c.zone ?? zone) !== zone);
  for (const c of live) {
    kept.push({ ...c, x: +c.x.toFixed(1), z: +c.z.toFixed(1), zone });
  }
  return kept;
}

/** Carcasses stored for one zone. */
export function carcassesForZone(store: PlacedCarcassSave[], zone: string): PlacedCarcassSave[] {
  return store.filter((c) => (c.zone ?? zone) === zone);
}

/** Merge a save's carcass list into the store (same dedup rule).
 *  Old saves have no carcasses — they load with none. */
export function mergeCarcassSave(
  store: PlacedCarcassSave[],
  list: unknown,
  fallbackZone: string,
): PlacedCarcassSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<AnimalCarcass3D>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.kind !== 'rabbit' && e.kind !== 'deer' && e.kind !== 'fawn') continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((c) => (c.zone ?? fallbackZone) === zone && Math.hypot(c.x - (e.x as number), c.z - (e.z as number)) < 0.6)) continue;
    out.push({
      id: typeof e.id === 'number' ? e.id : Date.now() + out.length,
      kind: e.kind as AnimalKind3D,
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      bornDay: typeof e.bornDay === 'number' ? e.bornDay : 1,
      zone,
    });
  }
  return out;
}

/** Drop the oldest carcasses past the per-kind cap (2D: carcasses
 *  never rot; the cap only stops the list growing forever). */
export function pruneCarcasses3D(list: AnimalCarcass3D[]): AnimalCarcass3D[] {
  const counts: Record<AnimalKind3D, number> = { rabbit: 0, deer: 0, fawn: 0 };
  const out: AnimalCarcass3D[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    if (counts[c.kind] >= ANIMALS3D.carcassCap[c.kind]) continue;
    counts[c.kind]++;
    out.unshift(c);
  }
  return out;
}

// --- Butcher [E] entry (S6c2) -----------------------------------------------
// S6c2: entry 'butcher' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerButcherInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryButcherInteract() / butcherPromptText()
// cũ ở main3d.ts. Logic giữ nguyên từng nhánh: cần dao sắc (Katana
// / Rìu), xẻ thịt tiến đồng hồ + medical tick, thịt vào túi theo
// hạn hỏng raw_meat 2 ngày. Mọi thứ main3d sở hữu (xác thú gần
// nhất, đồng hồ, túi đồ) đi qua ButcherInteractHost gắn trên
// InteractCtx — module này vẫn thuần, không import main3d, không
// chạm DOM/THREE.

/** Những gì logic xẻ thịt cần từ thế giới game — main3d bind 1
 *  lần ở boot (butcherHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryButcherInteract3D mà không cần browser. */
export interface ButcherInteractHost {
  /** Xác thú có thể xẻ gần nhất trong tầm, null nếu không có. */
  nearestCarcass(): AnimalCarcass3D | null;
  /** Gỡ xác đã xẻ khỏi thế giới (worldMgr + danh sách live). */
  removeCarcass(id: number): void;
  /** Tiến đồng hồ game thêm minutes (kèm toast sang ngày mới). */
  advanceClock(minutes: number): void;
  /** Medical tick sau khi xẻ (trả true khi nhiễm Knox giết chết). */
  advanceMedical(minutes: number): boolean;
  /** Chết vì nhiễm Knox trong lúc xẻ thịt (game over). */
  gameOver(msg: string): void;
  addItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi lần xẻ. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
}

/** Butcher prompt text (shown when a carcass is in reach and
 *  nothing earlier in the [E] chain claims the key). */
export function butcherPromptText3D(ctx: InteractCtx): string {
  const host = ctx.butcher;
  if (!host) return '';
  const c = host.nearestCarcass();
  if (!c) return '';
  const tool = findButcherTool3D((id) => ctx.countItem(id) > 0);
  const mins = ANIMALS3D.butcherMinutes[c.kind];
  return tool
    ? `🔪 [E] Xẻ thịt ${ANIMAL_NAME_3D[c.kind]} (${mins} phút)`
    : `🔪 Xẻ thịt ${ANIMAL_NAME_3D[c.kind]} — cần Katana/Rìu sắc`;
}

/** Butcher [E] action (loop6-animals, step 8c — after traps + rain
 *  barrel, before farming). Returns true when a carcass was in reach (the action
 *  ran, or the missing-tool toast showed); false when there is no
 *  carcass here (caller falls through to farming). The job advances
 *  the game clock like foraging + the medical tick; the meat lands
 *  in the bag on the raw_meat 2-day spoil clock (addItem records
 *  the day) and cooks through the existing recipes. */
export function tryButcherInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.butcher;
  if (!host || host.blocked()) return false;
  const c = host.nearestCarcass();
  if (!c) return false;
  const tool = findButcherTool3D((id) => ctx.countItem(id) > 0);
  if (!tool) {
    host.toast('🔪 Cần dao sắc để xẻ thịt — mang theo Katana hoặc Rìu cứu hỏa!');
    return true;
  }
  const mins = ANIMALS3D.butcherMinutes[c.kind];
  const y = butcherYield3D(c.kind);
  host.advanceClock(mins);
  if (host.advanceMedical(mins)) { host.gameOver('☣️ Chết vì nhiễm Knox trong lúc xẻ thịt'); host.persist(); return true; }
  host.removeCarcass(c.id);
  host.addItem('raw_meat', y.meat);
  host.addItem(y.hideId, y.hide);
  if (y.sinew > 0) host.addItem('sinew', y.sinew);
  if (y.bones > 0) host.addItem('bone', y.bones);
  host.addSurvivalXp(ANIMALS3D.xpPerButcher);
  host.chime();
  host.toast(`🔪 Xẻ thịt ${ANIMAL_NAME_3D[c.kind]}: ${butcherYieldText3D(c.kind)}`);
  host.persist();
  return true;
}

/** Đăng ký entry 'butcher' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 88, radius
 *  ANIMALS3D.butcherReach, group 'terrain' — sau thùng mưa (85),
 *  trước lửa trại (89). */
export function registerButcherInteracts(): void {
  registerInteract({
    id: 'butcher', priority: 88, group: 'terrain', radius: ANIMALS3D.butcherReach,
    find: (ctx) => {
      const host = ctx.butcher;
      if (!host) return null;
      const c = host.nearestCarcass();
      if (!c) return null;
      return { id: `carcass:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: (_t, ctx) => {
      const cb = butcherPromptText3D(ctx);
      return cb === '' ? null : cb;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryButcherInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `animals` + `animalCarcasses` (thú hoang + xác thú
// per-zone) sống ở đây, đăng ký ở boot trong main3d.ts
// (registerAnimalSave) — thay cho payload inline trong saveGame +
// khối restore trong loadZone. Save snapshot live state vào store
// trước (mẫu loop3-gen-vanish); restore merge vào store hiện tại
// (không merge từ [] — thú spawn mới của quận này vẫn giữ).
export interface AnimalSaveHost {
  animals(): PlacedAnimalSave[];
  setAnimals(s: PlacedAnimalSave[]): void;
  liveAnimals(): Animal3DState[];
  carcasses(): PlacedCarcassSave[];
  setCarcasses(s: PlacedCarcassSave[]): void;
  liveCarcasses(): AnimalCarcass3D[];
}
export function registerAnimalSave(): void {
  registerSaveFragment({
    id: 'animals', keys: ['animals', 'animalCarcasses'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.animals!;
      h.setAnimals(snapshotAnimalStore(h.animals(), ctx.zoneSlug, h.liveAnimals()));
      h.setCarcasses(snapshotCarcassStore(h.carcasses(), ctx.zoneSlug, h.liveCarcasses()));
      return { animals: h.animals(), animalCarcasses: h.carcasses() };
    },
    restore: (data, ctx) => {
      const h = ctx.animals!;
      if (Array.isArray(data.animals)) h.setAnimals(mergeAnimalSave(h.animals(), data.animals, ctx.saveZone));
      if (Array.isArray(data.animalCarcasses)) h.setCarcasses(mergeCarcassSave(h.carcasses(), data.animalCarcasses, ctx.saveZone));
    },
  });
}
