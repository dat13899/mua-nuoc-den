// GĐ6 — Y tế & thương tích (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (numbers are Zomboid's where the game
// documents them; the rest are Zomboid-plausible and marked as such):
// - A landed zombie hit rolls a wound: scratch / laceration / bite.
//   The wound can infect the player with the Knox infection: bite =
//   100%, laceration = 25%, scratch = 7% (Zomboid's documented odds).
//   A bite is a death sentence: the infection kills in 2-3 days and
//   CANNOT be cured (antibiotics only treat normal wound infections).
// - Bleeding: scratches bleed slowly, lacerations faster, bites fastest.
//   A bandage stops the bleeding; a stitched wound does not bleed.
//   Bleeding also extends the zombie smell radius (12m, wired in the
//   scene via isBleeding -> zombies.ts canSmell).
// - Bandages get dirty over time: a dirty bandage heals half as fast
//   and lets the wound get infected; it can be removed and replaced.
// - Wound infection (NOT the Knox infection): a wound left open or
//   under a dirty bandage slowly gets infected; an infected wound does
//   not heal and drains HP. Disinfectant (alcohol wipes) clears it and
//   prevents it; antibiotics clear it over the course of treatment.
// - Fractures: a heavy hit (runners especially) can break a leg. A
//   fractured leg slows movement a lot and NEVER heals without a splint
//   (plank + ripped sheets, Zomboid's splint recipe); splinted, it
//   heals over ~3 days.
// - Pain: wounds hurt; pain slows movement and weakens attacks.
//   Painkillers clear pain for ~6 game-hours.
// - Food poisoning (GĐ5, nâng lên thang đo ở GĐ61): đồ thối / nấm
//   độc / thịt sống / nước mưa chưa đun cộng điểm vào thang đo ngộ
//   độc 0..100 (xem foodpoison.ts — nấc B42 Queasy > 25, Nauseous >
//   50, Sick > 75, Fever > 90). Chỉ nấc Fever mới rút máu; nấc Sick
//   trở lên có thể nôn (mất nước/đói). Thang đo hồi dần theo giờ,
//   ăn no hồi nhanh gấp đôi; sả chanh trừ 12 điểm/lần (chờ 6 giờ).
//   Kháng sinh KHÔNG chữa ngộ độc (B42) — chỉ chữa nhiễm trùng vết
//   thương. Ngủ không nhân thêm tốc độ hồi ở đây vì lúc ngủ đồng hồ
//   game đã chạy nhanh gấp 10 lần.
// - HP regeneration: with no bleeding wounds and hunger/thirst above
//   50, health slowly comes back (+1 HP / game-hour, Zomboid-like).
// All time is in GAME minutes (1 game day = 1440); the scene converts
// real seconds to game minutes, so sleeping (10x clock) accelerates
// bleeding / healing / infection exactly like Zomboid fast-forward.

import type { ZombieType } from './zombies';
import { firstAidHealMult } from './skills';
// GĐ61: food-poisoning meter (B42 Sick ladder) — the math lives in
// foodpoison.ts; medical.ts owns the state + the per-tick drain.
import { FP, addSickness, decaySickness, sicknessLabel, sicknessStage, vomitChance } from './foodpoison';

export type BodyPart = 'torso' | 'armL' | 'armR' | 'legL' | 'legR';

export const BODY_PART_NAME: Record<BodyPart, string> = {
  torso: 'Ngực',
  armL: 'Tay trái',
  armR: 'Tay phải',
  legL: 'Chân trái',
  legR: 'Chân phải',
};

export type WoundType = 'scratch' | 'laceration' | 'bite' | 'fracture' | 'burn';

export const WOUND_NAME: Record<WoundType, string> = {
  scratch: 'Trầy xước',
  laceration: 'Rách sâu',
  bite: 'Bị cắn',
  fracture: 'Gãy xương',
  burn: 'Bỏng',
};

/** A wound on one body part. `heal` 0..100; 100 = healed (removed). */
export interface Wound {
  id: number;
  part: BodyPart;
  type: WoundType;
  /** absolute in-game minutes when inflicted */
  startMin: number;
  /** 0..100 healing progress */
  heal: number;
  bandaged: boolean;
  /** 0..100 dirt on the bandage (100 = filthy); only while bandaged */
  dirt: number;
  disinfected: boolean;
  stitched: boolean;
  splinted: boolean; // fractures only
  /** 0..100 normal wound infection severity (>= 50 = infected) */
  infection: number;
  /** GĐ68: burn severity 0..100 (the B42 healing timer 50–100) —
   * burns only; other wounds leave it undefined. */
  severity?: number;
}

export interface KnoxState {
  /** absolute in-game minutes of the infecting wound */
  startMin: number;
  /** absolute in-game minutes when the infection kills */
  deathMin: number;
}

export interface MedicalState {
  wounds: Wound[];
  nextWoundId: number;
  /** 0..100 current pain (derived from wounds, suppressed by painkillers) */
  pain: number;
  /** game-minutes until painkillers wear off (0 = none active) */
  painkillerUntilMin: number;
  /** game-minutes until the antibiotic course ends (0 = none active) */
  antibioticsUntilMin: number;
  /** the Knox (zombie) infection — null = not infected */
  knox: KnoxState | null;
  /** GĐ61: food-poisoning meter 0..100 (B42 Sick ladder — see
   * foodpoison.ts). Replaces the old binary foodPoisonUntilMin
   * (a save that still has that field migrates at load — see
   * foodSicknessFromLegacy + applySaveData in MapScene). */
  foodSickness: number;
  /** GĐ61: game-minutes until lemongrass works again (0 = ready). */
  lemongrassUntilMin: number;
  /** GĐ58: sore neck from a rough night — pain + until-min (0 = none).
   * Not a wound: it never bleeds or infects, it just hurts until it
   * wears off (B42: poor sleep surfaces can leave you sore in the neck). */
  sorePain: number;
  /** game-minutes until the soreness wears off (0 = none) */
  soreUntilMin: number;
}

export function freshMedical(): MedicalState {
  return {
    wounds: [],
    nextWoundId: 1,
    pain: 0,
    painkillerUntilMin: 0,
    antibioticsUntilMin: 0,
    knox: null,
    foodSickness: 0,
    lemongrassUntilMin: 0,
    sorePain: 0,
    soreUntilMin: 0,
  };
}

// --- tuning --------------------------------------------------------------------
export const MED = {
  // --- wound roll on a landed zombie hit (Zomboid-plausible) ---
  /** chance a landed hit causes no wound at all (just damage / a shove) */
  noWoundChance: { shambler: 0.25, runner: 0.15, crawler: 0.35 } as Record<ZombieType, number>,
  /** wound-type distribution GIVEN a wound occurs */
  woundType: {
    shambler: { scratch: 0.6, laceration: 0.25, bite: 0.15 },
    runner: { scratch: 0.45, laceration: 0.3, bite: 0.25 },
    crawler: { scratch: 0.7, laceration: 0.2, bite: 0.1 },
  } as Record<ZombieType, { scratch: number; laceration: number; bite: number }>,
  /** chance the hit ALSO fractures a leg (runners hit hard — Zomboid knockdowns) */
  fractureChance: { shambler: 0.08, runner: 0.15, crawler: 0.05 } as Record<ZombieType, number>,
  /** body-part weights for a wound (head is never wounded by a bite) */
  partWeight: { torso: 0.3, armL: 0.2, armR: 0.2, legL: 0.15, legR: 0.15 } as Record<BodyPart, number>,
  // --- Knox infection odds GIVEN the wound type (Zomboid's documented odds) ---
  knoxChance: { scratch: 0.07, laceration: 0.25, bite: 1.0 } as Record<
    'scratch' | 'laceration' | 'bite',
    number
  >,
  /** Knox kills 48-72 game-hours after infection (Zomboid: death in 2-3 days) */
  knoxDeathHoursMin: 48,
  knoxDeathHoursMax: 72,
  /** Knox HP drain per game-hour by stage (hours since infection) */
  knoxDrainPerHour: [
    { untilHour: 12, hp: 0 }, // incubation: no symptoms
    { untilHour: 24, hp: 0.5 }, // fever starts
    { untilHour: 36, hp: 1.5 }, // worsening
    { untilHour: Infinity, hp: 3 }, // terminal
  ] as { untilHour: number; hp: number }[],
  // --- bleeding: HP lost per game-hour while the wound is open ---
  // GĐ68: burns do NOT bleed (Zomboid: bleeding is a separate state)
  // — an open burn drains HP through burnDrainPerHour below instead.
  bleedPerHour: { scratch: 1, laceration: 3, bite: 5, fracture: 0, burn: 0 } as Record<WoundType, number>,
  // --- healing: game-hours for a bandaged/stitched wound to fully heal ---
  // GĐ68: a burn's heal time IS its severity (B42 timer 50–100 —
  // bandaged 1.9–3.9 days); healHours.burn is only the fallback when
  // a burn has no severity stored (e.g. a hand-made save).
  healHours: { scratch: 12, laceration: 24, bite: 36, fracture: 72, burn: 72 } as Record<WoundType, number>,
  // --- GĐ68: burns — HP drained per game-hour while the burn is OPEN
  // (bandaging stops it, like bleeding — Steam guide: "Bandaging the
  // wound will stop the health loss"). Tiers by severity; the numbers
  // are self-chosen (B42 only says "severe health loss"): a mild
  // burn drains like a scratch (1/h), a severe one almost like a
  // bite (4/h vs 5/h).
  burnDrainPerHour: { mild: 1, moderate: 2, severe: 4 } as const,
  /** burn severity >= this: severe (drains 4 HP/h open) */
  burnSevereAt: 67,
  /** burn severity >= this: moderate (drains 2 HP/h open) */
  burnModerateAt: 34,
  /** disinfected wounds heal this much faster */
  disinfectHealMult: 1.5,
  /** GĐ65: rượu mạnh khử trùng yếu hơn bông cồn y tế — nó vẫn
   * đánh dấu vết thương đã khử trùng (không nhiễm thêm, hồi nhanh
   * hơn) nhưng chỉ sạch 80% nhiễm trùng ĐANG CÓ (bông cồn sạch
   * 100% — xem disinfect). Số 80% là tự chốt theo brief (B42 chỉ
   * nói rượu mạnh "sterilize", không công bố tỉ lệ). */
  alcoholDisinfectEffectiveness: 0.8,
  /** stitched wounds heal this much faster than bandaged ones */
  stitchHealMult: 1.2,
  /** a bandage is "dirty" at this dirt level: healing halved, infection risk up */
  dirtyAt: 70,
  /** dirt gained per game-hour on a bandage (100 = filthy after ~24h) */
  dirtPerHour: 100 / 24,
  /** stitching an undisinfcted wound jumps its infection by this much */
  stitchDirtyInfection: 30,
  // --- normal wound infection: severity gained per game-hour ---
  infectionPerHour: { open: 4, cleanBandage: 0.5, dirtyBandage: 2, stitched: 0.5 } as const,
  /** infection >= this: the wound is infected (no healing, HP drain) */
  infectedAt: 50,
  /** HP drained per game-hour by an infected wound */
  infectedDrainPerHour: 1,
  /** antibiotics clear wound infection this fast (severity / game-hour) */
  antibioticsClearPerHour: 10,
  /** antibiotic course length (game-hours) */
  antibioticsHours: 12,
  /** painkillers suppress pain for this many game-hours */
  painkillerHours: 6,
  // --- pain: contribution of each wound (infected wounds hurt more) ---
  // GĐ68: burn pain is severity-scaled (see woundPain) — 30 here is
  // the base; a 100-severity burn hurts for 50 total (worse than a
  // bite at 35, on par with a fracture at 40 + infection).
  painOf: { scratch: 10, laceration: 25, bite: 35, fracture: 40, burn: 30 } as Record<WoundType, number>,
  infectedPainBonus: 15,
  /** pain >= these levels slows movement / weakens attacks */
  painSlowAt: 50,
  painHeavyAt: 75,
  painSpeedMult: 0.9, // pain >= 50
  painHeavySpeedMult: 0.8, // pain >= 75
  painDamageMult: 0.85, // pain >= 50
  painHeavyDamageMult: 0.7, // pain >= 75
  /** a wounded leg slows movement; a fractured leg slows it a lot */
  legWoundSpeedMult: 0.9,
  fractureSpeedMult: 0.5,
  /** overall speed multiplier never goes below this.
   * fix-balance (B7): was 0.3 — a fractured leg (x0.5) + heavy pain
   * (x0.8) + a leg wound (x0.9) stacked to 0.36, and with the old
   * fatigue x0.6 that was 4.2 * 0.6 * 0.36 = 0.9 m/s: slower than a
   * walking shambler, so one bad hit ended the run. 0.65 keeps the
   * worst injured walk at 4.2 * 0.65 = 2.73 m/s — still faster than
   * a shambler chasing at night (2.2 * 1.18 = 2.6 m/s), so a hurt
   * player can always walk away from a shambler. Trade-off, stated
   * plainly: the floor now absorbs most of a fracture's own speed
   * penalty (0.5 < 0.65) — a fracture still hurts (pain 40),
   * still needs a splint and still slows attacks via pain, but it
   * no longer roots you in place. */
  minSpeedMult: 0.65,
  // --- food poisoning (GĐ61): the meter lives in foodpoison.ts
  // (B42 Sick ladder) — the old binary hours / flat drain are gone.
  // --- HP regen: +HP / game-hour when fed + hydrated and not bleeding ---
  regenPerHour: 1,
  regenHungerAbove: 50,
  regenThirstAbove: 50,
} as const;

// --- wound rolls ---------------------------------------------------------------
export interface HitWound {
  /** null = the hit caused no wound (just damage) */
  wound: 'scratch' | 'laceration' | 'bite' | null;
  part: BodyPart;
  /** the hit also fractured a leg (separate from the wound) */
  fracture: boolean;
  fracturePart: BodyPart | null;
  /** fix-balance (B3): clothing downgraded/blocked the wound this hit */
  blockedByClothing: boolean;
}

/** Clothing bite/scratch defence (0..1) for one wound roll — the
 * effective values of the worn outer layer (see clothing.ts
 * clothingDefence: condition-scaled, like warmth). Undefined / 0 =
 * no clothing protection. */
export interface ClothingDefence {
  /** chance a bite is downgraded one step (bite -> laceration) */
  bite: number;
  /** chance a scratch is blocked outright (scratch -> no wound) */
  scratch: number;
}

/**
 * Roll what a landed zombie hit does (wound type + part + fracture).
 * GĐ15 `skin`: Thick Skinned (Zomboid: less likely to be scratched or
 * cut) — the hit is 15% more likely to leave no wound at all, and a
 * wound that does land is downgraded one step half the time
 * (bite -> laceration, laceration -> scratch). Thin Skinned is the
 * mirror: 15% less likely to walk away clean, and a wound upgrades
 * one step half the time (scratch -> laceration, laceration -> bite).
 * Fractures are bone, not skin — untouched by either trait.
 * fix-balance (B3): `defence` is the worn clothing's bite/scratch
 * defence (Zomboid B42: every garment has Scratch Defense and Bite
 * Defense — a thick jacket can stop a bite becoming a bite). After
 * the skin shift, the wound is downgraded ONE step with probability
 * bite (for a bite), the mean of bite/scratch (for a laceration) or
 * scratch (for a scratch, which then leaves no wound at all). The
 * Knox odds per wound type (7%/25%/100%) and the wound-type roll
 * itself are UNCHANGED — clothing only ever makes a wound milder,
 * never changes what the zombie rolled. A blocked wound still deals
 * its damage (the hit landed); only the wound is milder.
 */
export function rollHitWound(
  ztype: ZombieType,
  rng: () => number,
  skin: 'thick' | 'thin' | 'normal' = 'normal',
  defence: ClothingDefence = { bite: 0, scratch: 0 },
): HitWound {
  const part = rollPart(rng);
  const fracture = rng() < MED.fractureChance[ztype];
  const fracturePart: BodyPart | null = fracture ? (rng() < 0.5 ? 'legL' : 'legR') : null;
  const noWound = Math.max(
    0,
    Math.min(0.9, MED.noWoundChance[ztype] + (skin === 'thick' ? 0.15 : skin === 'thin' ? -0.15 : 0)),
  );
  if (rng() < noWound) {
    return { wound: null, part, fracture, fracturePart, blockedByClothing: false };
  }
  const t = MED.woundType[ztype];
  const r = rng();
  let wound: 'scratch' | 'laceration' | 'bite' =
    r < t.scratch ? 'scratch' : r < t.scratch + t.laceration ? 'laceration' : 'bite';
  // GĐ15: skin shifts the wound one step (50% of the time)
  if (skin !== 'normal' && rng() < 0.5) {
    if (skin === 'thick') {
      wound = wound === 'bite' ? 'laceration' : wound === 'laceration' ? 'scratch' : 'scratch';
    } else {
      wound = wound === 'scratch' ? 'laceration' : wound === 'laceration' ? 'bite' : 'bite';
    }
  }
  // fix-balance (B3): clothing downgrades the wound ONE step —
  // bite -> laceration, laceration -> scratch, scratch -> no wound
  // (the garment took it). The downgrade chance is the garment's
  // defence for that wound type: bite defence for a bite, scratch
  // defence for a scratch, the mean of the two for a laceration
  // (a deep cut is stopped by the same thick cloth either way).
  let blockedByClothing = false;
  const defChance =
    wound === 'bite' ? defence.bite : wound === 'laceration' ? (defence.bite + defence.scratch) / 2 : defence.scratch;
  if (defChance > 0 && rng() < defChance) {
    blockedByClothing = true;
    if (wound === 'bite') wound = 'laceration';
    else if (wound === 'laceration') wound = 'scratch';
    else return { wound: null, part, fracture, fracturePart, blockedByClothing };
  }
  return { wound, part, fracture, fracturePart, blockedByClothing };
}

function rollPart(rng: () => number): BodyPart {
  const parts: BodyPart[] = ['torso', 'armL', 'armR', 'legL', 'legR'];
  const total = parts.reduce((s, p) => s + MED.partWeight[p], 0);
  let r = rng() * total;
  for (const p of parts) {
    r -= MED.partWeight[p];
    if (r <= 0) return p;
  }
  return 'torso';
}

// --- wounds ----------------------------------------------------------------------
/**
 * Add a wound to the state. Bites / lacerations / scratches can start the
 * Knox infection (bite 100%, laceration 25%, scratch 7% — Zomboid).
 * Returns the created wound (or null when `type` is 'none').
 * `rng` decides the Knox roll and (for bites) the exact death time.
 */
export function addWound(
  s: MedicalState,
  type: WoundType,
  part: BodyPart,
  nowMin: number,
  rng: () => number,
  /** GĐ10: difficulty — Knox time-to-death multiplier (Easy 1.25x
   * slower, Hard 0.75x faster). Default 1 = Normal. */
  knoxMult = 1,
): Wound {
  const w: Wound = {
    id: s.nextWoundId++,
    part,
    type,
    startMin: nowMin,
    heal: 0,
    bandaged: false,
    dirt: 0,
    disinfected: false,
    stitched: false,
    splinted: false,
    infection: 0,
  };
  s.wounds.push(w);
  // GĐ68: burns never roll Knox (they are not zombie wounds — B42:
  // "No Knox risk" on the burn card).
  if (type !== 'fracture' && type !== 'burn' && !s.knox && rng() < MED.knoxChance[type]) {
    const deathHours = MED.knoxDeathHoursMin + rng() * (MED.knoxDeathHoursMax - MED.knoxDeathHoursMin);
    s.knox = { startMin: nowMin, deathMin: nowMin + deathHours * 60 * knoxMult };
  }
  recomputePain(s, nowMin);
  return w;
}

/** HP lost per game-hour while this wound is open (bandaged/stitched = 0). */
export function bleedRatePerHour(w: Wound): number {
  if (w.type === 'fracture') return 0;
  if (w.bandaged || w.stitched) return 0;
  return MED.bleedPerHour[w.type];
}

/** Fallback severity for a burn with no severity stored (a hand-made
 * save) — the bottom of the B42 timer range. */
export const BURN_MIN_SEVERITY_FALLBACK = 50;

/**
 * GĐ68: HP drained per game-hour by an OPEN burn (bandaged = 0 —
 * "Bandaging the wound will stop the health loss"). Burns do not
 * bleed, so this is separate from bleedRatePerHour: an open burn
 * drains health without attracting zombies by smell. Severity tiers
 * (mild < 34, moderate 34–66, severe >= 67) share the cut points in
 * burns.ts burnTier().
 */
export function burnDrainPerHour(w: Wound): number {
  if (w.type !== 'burn' || w.bandaged || w.stitched) return 0;
  const sev = Math.max(0, Math.min(100, w.severity ?? BURN_MIN_SEVERITY_FALLBACK));
  if (sev >= MED.burnSevereAt) return MED.burnDrainPerHour.severe;
  if (sev >= MED.burnModerateAt) return MED.burnDrainPerHour.moderate;
  return MED.burnDrainPerHour.mild;
}

/**
 * GĐ68: open a burn wound from fire (or worsen the burn already on
 * that part — `severity` here is points to ADD to an existing burn,
 * or the starting severity of a new one). The severity IS the healing
 * timer (B42: 50–100, regardless of traits); a burn never rolls Knox
 * and never bleeds. Returns the wound. (Fire exposure normally calls
 * this through burns.ts applyBurnExposure, which worsens the worst
 * burn instead of opening one per body part.)
 */
export function addBurnWound(
  s: MedicalState,
  part: BodyPart,
  nowMin: number,
  severity: number,
): Wound {
  const sev = Math.max(0, Math.min(100, severity));
  const existing = s.wounds.find((w) => w.type === 'burn' && w.part === part && w.heal < 100);
  if (existing) {
    existing.severity = Math.min(100, (existing.severity ?? 0) + sev);
    recomputePain(s, nowMin);
    return existing;
  }
  const w: Wound = {
    id: s.nextWoundId++,
    part,
    type: 'burn',
    startMin: nowMin,
    heal: 0,
    bandaged: false,
    dirt: 0,
    disinfected: false,
    stitched: false,
    splinted: false,
    infection: 0,
    severity: sev,
  };
  s.wounds.push(w);
  recomputePain(s, nowMin);
  return w;
}

/** True if any wound is actively bleeding (drives the smell radius). */
export function isBleeding(s: MedicalState): boolean {
  return s.wounds.some((w) => bleedRatePerHour(w) > 0);
}

/** True if the wound's normal infection has taken hold. */
export function isWoundInfected(w: Wound): boolean {
  return w.infection >= MED.infectedAt;
}

/** True if the bandage on this wound is dirty. */
export function isBandageDirty(w: Wound): boolean {
  return w.bandaged && w.dirt >= MED.dirtyAt;
}

/** Healing rate (% per game-hour) for a wound in its current state.
 * GĐ7: First Aid speeds it up (+8% per level).
 * GĐ15: `healMult` (Fast Healer 1.3) multiplies the final rate. */
export function healRatePerHour(w: Wound, firstAidLevel = 0, healMult = 1): number {
  if (w.type === 'fracture') {
    // GĐ15: Fast Healer speeds fracture healing too (a splint is still required)
    return w.splinted ? (100 / MED.healHours.fracture) * healMult : 0; // never heals without a splint
  }
  if (!w.bandaged && !w.stitched) return 0; // open wounds do not heal
  if (isWoundInfected(w)) return 0; // an infected wound does not heal
  if (w.type === 'burn') {
    // GĐ68: a burn's heal time IS its severity (B42 timer 50–100:
    // severity 50 heals in 50 game-hours bandaged, 100 in 100) and
    // the timer is REGARDLESS of traits — the B42 burn card lists no
    // Fast / Slow Healer variants, unlike every other wound — so
    // neither First Aid nor the healer multiplier applies here.
    // (Deviation, documented: Zomboid open burns heal ~20x slower
    // instead of not at all; this game models every open wound as
    // non-healing, and burns follow that rule.)
    const hours = Math.max(1, Math.min(100, w.severity ?? MED.healHours.burn));
    return 100 / hours;
  }
  let rate = 100 / MED.healHours[w.type];
  if (w.stitched) rate *= MED.stitchHealMult;
  if (w.disinfected) rate *= MED.disinfectHealMult;
  if (isBandageDirty(w)) rate *= 0.5;
  return rate * firstAidHealMult(firstAidLevel) * healMult;
}

/** Bandage a wound: stops the bleeding, healing starts. False if it cannot be bandaged. */
export function applyBandage(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.type === 'fracture' || w.bandaged || w.stitched) return false;
  w.bandaged = true;
  w.dirt = 0;
  return true;
}

/**
 * GĐ71 — apply a herbal poultice (vanilla Wilderness Survival:
 * grind plantain / comfrey / wild garlic into a poultice). One step
 * does what bandage + disinfect do together: the wound is bandaged
 * (bleeding stops, healing starts) AND disinfected (existing
 * infection cleared, no new infection, heal ×1.5 via the
 * disinfected flag — see healRate). Same guard as applyBandage: no
 * fractures, no already-bandaged / already-stitched wounds. Burns
 * can be bandaged (applyBandage allows them), so a poultice works
 * on them too. The poultice item itself is consumed by the scene.
 */
export function applyPoultice(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.type === 'fracture' || w.bandaged || w.stitched) return false;
  w.bandaged = true;
  w.dirt = 0;
  w.disinfected = true;
  w.infection = 0;
  return true;
}

/** Remove a bandage (dirty, to replace it): the wound bleeds again. */
export function removeBandage(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || !w.bandaged) return false;
  w.bandaged = false;
  w.dirt = 0;
  return true;
}

/** Disinfect a wound: clears normal infection and prevents new infection. */
export function disinfect(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.type === 'fracture' || w.disinfected) return false;
  w.disinfected = true;
  w.infection = 0;
  return true;
}

/**
 * GĐ65: disinfect a wound with a strong spirit (rượu nếp / rượu
 * thuốc) instead of a medical alcohol wipe. Zomboid B42: "Strong
 * spirits such as whiskey and vodka also sterilize bandages and
 * rags" (projectzom medicines B42.22). A spirit is weaker than a
 * wipe: it still marks the wound disinfected (no new infection,
 * faster healing — same flag) but only clears 80% of the infection
 * already present (MED.alcoholDisinfectEffectiveness — a wipe
 * clears 100%, see disinfect above). Beer cannot disinfect (it is
 * not a spirit — the scene only offers this when the player
 * carries liquor / ruou_thuoc).
 */
export function disinfectWithAlcohol(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.type === 'fracture' || w.disinfected) return false;
  w.disinfected = true;
  w.infection = Math.round(w.infection * (1 - MED.alcoholDisinfectEffectiveness));
  return true;
}

/**
 * Stitch a laceration / bite: bleeding stops at once, no bandage needed.
 * Stitching an undisinfcted wound is risky (+30 infection — Zomboid).
 * Scratches and fractures cannot be stitched.
 */
export function stitch(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || (w.type !== 'laceration' && w.type !== 'bite') || w.stitched) return false;
  w.stitched = true;
  w.bandaged = false;
  w.dirt = 0;
  if (!w.disinfected) w.infection = Math.min(100, w.infection + MED.stitchDirtyInfection);
  return true;
}

/** Splint a fractured leg: it starts healing (over ~3 days). */
export function splint(s: MedicalState, woundId: number): boolean {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.type !== 'fracture' || w.splinted) return false;
  w.splinted = true;
  return true;
}

/** Painkillers: pain drops to 0 for ~6 game-hours. */
export function takePainkillers(s: MedicalState, nowMin: number): void {
  s.painkillerUntilMin = nowMin + MED.painkillerHours * 60;
  s.pain = 0;
}

/** Antibiotics: a 12-hour course that clears NORMAL wound infection.
 * It does NOT touch the Knox infection (nothing does). */
export function takeAntibiotics(s: MedicalState, nowMin: number): void {
  s.antibioticsUntilMin = nowMin + MED.antibioticsHours * 60;
}

/** GĐ61: food poisoning adds points to the 0..100 meter (B42 Sick
 * ladder — see foodpoison.ts). Eating more bad food while sick only
 * pushes the meter higher (clamped at 100); it never resets a clock
 * the way the old binary status did. */
export function addFoodPoisoning(s: MedicalState, kind: 'rotten' | 'mushroom' | 'rawmeat' | 'rainwater'): void {
  s.foodSickness = addSickness(s.foodSickness ?? 0, FP.points[kind]);
}

/** Add raw sickness points (e.g. a non-smoker's cigarette: +14, B42). */
export function addFoodSickness(s: MedicalState, points: number): void {
  s.foodSickness = addSickness(s.foodSickness ?? 0, points);
}

/** True while the food-poisoning meter is above zero. */
export function isFoodPoisoned(s: MedicalState): boolean {
  return (s.foodSickness ?? 0) > 0;
}

/** Current Sick-ladder stage (0 = healthy .. 4 = Fever). */
export function foodPoisonStage(s: MedicalState): 0 | 1 | 2 | 3 | 4 {
  return sicknessStage(s.foodSickness ?? 0);
}

/**
 * GĐ61: eat lemongrass to cut food sickness by 12 (B42 — see
 * foodpoison.ts), then a 6-game-hour cooldown. Returns whether it
 * worked and why not: 'ok' | 'not-sick' | 'cooldown'.
 */
export function takeLemongrass(
  s: MedicalState,
  nowMin: number,
): { ok: boolean; reason: 'ok' | 'not-sick' | 'cooldown' } {
  if ((s.foodSickness ?? 0) <= 0) return { ok: false, reason: 'not-sick' };
  if ((s.lemongrassUntilMin ?? 0) > nowMin) return { ok: false, reason: 'cooldown' };
  s.foodSickness = Math.max(0, (s.foodSickness ?? 0) - FP.lemongrassRelief);
  s.lemongrassUntilMin = nowMin + FP.lemongrassCooldownHours * 60;
  return { ok: true, reason: 'ok' };
}

/**
 * GĐ61: sanitize a loaded medical state (old saves may carry the
 * removed foodPoisonUntilMin field, or a bad foodSickness value) —
 * clamp the meter to 0..100 and the cooldown to a finite number.
 */
export function sanitizeMedical(s: MedicalState): MedicalState {
  const v = (s as unknown as { foodSickness?: unknown }).foodSickness;
  s.foodSickness = typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
  const cd = (s as unknown as { lemongrassUntilMin?: unknown }).lemongrassUntilMin;
  s.lemongrassUntilMin = typeof cd === 'number' && Number.isFinite(cd) ? Math.max(0, cd) : 0;
  return s;
}

// --- pain / speed / damage ---------------------------------------------------------
/** Pain contribution of one wound. */
export function woundPain(w: Wound): number {
  // GĐ68: burn pain scales with severity — "severe pain" in Zomboid:
  // base 30 + severity/5, so a 50-severity burn hurts for 40 (a
  // bite is 35, a fracture 40) and a 100-severity burn for 50 (the
  // pain-slow threshold).
  if (w.type === 'burn') {
    return MED.painOf.burn + Math.round((w.severity ?? BURN_MIN_SEVERITY_FALLBACK) / 5) +
      (isWoundInfected(w) ? MED.infectedPainBonus : 0);
  }
  return MED.painOf[w.type] + (isWoundInfected(w) ? MED.infectedPainBonus : 0);
}

/** Recompute pain from the wounds (0 while painkillers are active). */
export function recomputePain(s: MedicalState, nowMin: number): void {
  if (s.painkillerUntilMin > nowMin) {
    s.pain = 0;
    return;
  }
  let p = 0;
  for (const w of s.wounds) p += woundPain(w);
  // GĐ58: a sore neck from sleeping on a hard surface hurts too
  // (painkillers suppress it like any other pain, above).
  if (s.soreUntilMin > nowMin) p += s.sorePain;
  s.pain = Math.min(100, p);
}

/**
 * GĐ58: wake up with a sore neck after a rough night (B42: poor surfaces
 * can leave you sore in the neck). The pain lasts `hours` game-hours.
 */
export function addSoreness(s: MedicalState, nowMin: number, pain: number, hours: number): void {
  s.sorePain = pain;
  s.soreUntilMin = nowMin + hours * 60;
}

/** Movement speed multiplier from wounds + pain (1 = unhurt). */
export function speedMult(s: MedicalState): number {
  let m = 1;
  for (const w of s.wounds) {
    if (w.type === 'fracture') m *= MED.fractureSpeedMult;
    else if (w.part === 'legL' || w.part === 'legR') m *= MED.legWoundSpeedMult;
  }
  if (s.pain >= MED.painHeavyAt) m *= MED.painHeavySpeedMult;
  else if (s.pain >= MED.painSlowAt) m *= MED.painSpeedMult;
  return Math.max(MED.minSpeedMult, m);
}

/** Attack damage multiplier from pain (1 = no pain). */
export function damageMult(s: MedicalState): number {
  if (s.pain >= MED.painHeavyAt) return MED.painHeavyDamageMult;
  if (s.pain >= MED.painSlowAt) return MED.painDamageMult;
  return 1;
}

// --- Knox infection ------------------------------------------------------------------
export type KnoxStage = 'none' | 'incubation' | 'fever' | 'dying';

/** Knox stage by hours since infection (for the UI). */
export function knoxStage(s: MedicalState, nowMin: number): KnoxStage {
  if (!s.knox) return 'none';
  const h = (nowMin - s.knox.startMin) / 60;
  if (h < 12) return 'incubation';
  if (h < 36) return 'fever';
  return 'dying';
}

/** HP drain per game-hour from the Knox infection at this moment. */
export function knoxDrainPerHour(s: MedicalState, nowMin: number): number {
  if (!s.knox) return 0;
  const h = (nowMin - s.knox.startMin) / 60;
  for (const stage of MED.knoxDrainPerHour) {
    if (h < stage.untilHour) return stage.hp;
  }
  return 3;
}

/** True when the Knox infection's time is up — the player dies. */
export function knoxDeathDue(s: MedicalState, nowMin: number): boolean {
  return !!s.knox && nowMin >= s.knox.deathMin;
}

// --- per-tick update -------------------------------------------------------------------
export interface MedicalTick {
  /** HP change this tick: negative = damage, positive = regeneration */
  hpDelta: number;
  /** GĐ61: the player vomited from food poisoning this tick (the
   * scene applies the thirst/hunger loss + notice). */
  vomited: boolean;
}

/**
 * Advance the medical state by `gmin` game-minutes (now = `nowMin`).
 * Bleeding / infected wounds / Knox / food poisoning drain HP; a fed,
 * hydrated, non-bleeding player slowly regenerates. Bandages get dirty,
 * wounds heal (or get infected), fractures only heal with a splint.
 * Healed wounds are removed. The caller applies `hpDelta` to the
 * player's health (negative via damagePlayer, positive as a heal).
 * GĐ7: `firstAidLevel` speeds healing (+8% per level).
 * GĐ15: `healMult` (Fast Healer 1.3) multiplies the healing rate.
 */
export function tickMedical(
  s: MedicalState,
  gmin: number,
  nowMin: number,
  firstAidLevel = 0,
  healMult = 1,
  /** GĐ61: rng for the vomiting roll (default Math.random) */
  rng: () => number = Math.random,
  /** GĐ61: Well Fed (hunger >= 75) doubles sickness recovery (B42:
   * "Staying Well Fed ... speeds things up"). */
  wellFed = false,
): MedicalTick {
  if (gmin <= 0) return { hpDelta: 0, vomited: false };
  const hours = gmin / 60;
  let hpDelta = 0;
  let vomited = false;
  const antibioticsActive = s.antibioticsUntilMin > nowMin;

  for (const w of s.wounds) {
    // bleeding drains HP
    hpDelta -= bleedRatePerHour(w) * hours;
    // GĐ68: an open burn drains HP too (no bleeding — burns do not
    // bleed, and isBleeding stays false so zombies do not smell it);
    // bandaging stops the drain, like bleeding.
    hpDelta -= burnDrainPerHour(w) * hours;
    // an infected wound drains HP
    if (isWoundInfected(w)) hpDelta -= MED.infectedDrainPerHour * hours;
    // bandages get dirty over time
    if (w.bandaged) w.dirt = Math.min(100, w.dirt + MED.dirtPerHour * hours);
    // normal wound infection: grows when the wound is open or dirty,
    // shrinks while antibiotics are running. Fractures are not open
    // wounds — a broken bone cannot get a wound infection.
    if (w.type !== 'fracture' && !w.disinfected) {
      let gain: number;
      if (!w.bandaged && !w.stitched) gain = MED.infectionPerHour.open;
      else if (w.stitched) gain = MED.infectionPerHour.stitched;
      else gain = isBandageDirty(w) ? MED.infectionPerHour.dirtyBandage : MED.infectionPerHour.cleanBandage;
      w.infection = Math.max(0, Math.min(100, w.infection + gain * hours));
    }
    if (w.type !== 'fracture' && antibioticsActive) {
      w.infection = Math.max(0, w.infection - MED.antibioticsClearPerHour * hours);
    }
    // healing (bandaged / stitched / splinted only, never while infected)
    // snap to 100: (100/36) * 12 three times is 99.999... in floating
    // point, and a wound stuck at 99.999% would never heal
    w.heal = Math.min(100, w.heal + healRatePerHour(w, firstAidLevel, healMult) * hours);
    if (w.heal > 100 - 1e-6) w.heal = 100;
  }
  // healed wounds are gone
  s.wounds = s.wounds.filter((w) => w.heal < 100);

  // Knox infection: fever drain, growing with the stage
  hpDelta -= knoxDrainPerHour(s, nowMin) * hours;
  // GĐ61: food poisoning — the meter decays (Well Fed doubles it);
  // only the Fever stage drains HP (B42); Sick+ can vomit.
  const sickStage = sicknessStage(s.foodSickness ?? 0);
  if (sickStage === 4) hpDelta -= FP.feverDrainPerHour * hours;
  if (sickStage >= 3 && rng() < vomitChance(hours, sickStage)) vomited = true;
  s.foodSickness = decaySickness(s.foodSickness ?? 0, hours, wellFed);
  // (HP regeneration lives in regenPerTick — it needs hunger/thirst,
  // which the scene passes in; see below)
  recomputePain(s, nowMin);
  return { hpDelta, vomited };
}

/**
 * HP regeneration for the tick: +1 HP / game-hour when the player is fed
 * and hydrated and has no bleeding wound. The scene adds this on top of
 * tickMedical's hpDelta (it needs hunger/thirst, which live in the scene).
 */
export function regenPerTick(s: MedicalState, gmin: number, hunger: number, thirst: number): number {
  if (isBleeding(s)) return 0;
  if (hunger <= MED.regenHungerAbove || thirst <= MED.regenThirstAbove) return 0;
  return (MED.regenPerHour * gmin) / 60;
}

// --- display ---------------------------------------------------------------------------
/** One-line state for a wound row in the health panel. */
export function woundLabel(w: Wound): string {
  const part = BODY_PART_NAME[w.part];
  const name = WOUND_NAME[w.type];
  if (w.type === 'fracture') {
    return `${name} — ${part} (${w.splinted ? 'đã nẹp' : 'CHƯA nẹp'}, hồi ${Math.round(w.heal)}%)`;
  }
  if (w.type === 'burn') {
    // GĐ68: a burn shows its severity tier (nhẹ / vừa / nặng) so the
    // player can tell a mild campfire burn from a molotov one.
    const sev = Math.max(0, Math.min(100, w.severity ?? BURN_MIN_SEVERITY_FALLBACK));
    const tier = sev >= MED.burnSevereAt ? 'nặng' : sev >= MED.burnModerateAt ? 'vừa' : 'nhẹ';
    const bits: string[] = [];
    if (w.stitched) bits.push('đã khâu');
    else if (w.bandaged) bits.push(isBandageDirty(w) ? `băng BẨN (${Math.round(w.dirt)}%)` : 'đang băng');
    else bits.push('ĐANG HỞ — mất máu dần');
    if (w.disinfected) bits.push('đã khử trùng');
    if (isWoundInfected(w)) bits.push('NHIỄM TRÙNG');
    bits.push(`hồi ${Math.round(w.heal)}%`);
    return `${name} ${tier} — ${part} (${bits.join(', ')})`;
  }
  const bits: string[] = [];
  if (w.stitched) bits.push('đã khâu');
  else if (w.bandaged) bits.push(isBandageDirty(w) ? `băng BẨN (${Math.round(w.dirt)}%)` : 'đang băng');
  else bits.push('CHẢY MÁU');
  if (w.disinfected) bits.push('đã khử trùng');
  if (isWoundInfected(w)) bits.push('NHIỄM TRÙNG');
  bits.push(`hồi ${Math.round(w.heal)}%`);
  return `${name} — ${part} (${bits.join(', ')})`;
}

/** Status lines for the HUD / health panel (bleeding, pain, fever...). */
export function statusLines(s: MedicalState, nowMin: number): string[] {
  const out: string[] = [];
  if (s.knox) {
    const stage = knoxStage(s, nowMin);
    const hoursLeft = Math.max(0, (s.knox.deathMin - nowMin) / 60);
    out.push(
      stage === 'incubation'
        ? 'NHIỄM TRÙNG ZOMBIE — ủ bệnh (không chữa được)'
        : stage === 'fever'
          ? `NHIỄM TRÙNG ZOMBIE — đang sốt (không chữa được, còn ~${Math.round(hoursLeft)} giờ)`
          : `NHIỄM TRÙNG ZOMBIE — nguy kịch (không chữa được, còn ~${Math.round(hoursLeft)} giờ)`,
    );
  }
  if (isBleeding(s)) out.push('Đang chảy máu! (zombie ngửi thấy từ xa)');
  // GĐ68: an open burn drains HP without bleeding — tell the player
  // to bandage it (bandaging stops the drain).
  if (s.wounds.some((w) => w.type === 'burn' && !w.bandaged)) {
    out.push('Bỏng đang hở — băng lại để cầm máu (mất máu dần)');
  }
  if (s.pain >= MED.painHeavyAt) out.push(`Đau dữ dội (${Math.round(s.pain)}) — đi chậm, đánh yếu`);
  else if (s.pain >= MED.painSlowAt) out.push(`Đau (${Math.round(s.pain)}) — đi chậm hơn`);
  else if (s.pain > 0) out.push(`Đau nhẹ (${Math.round(s.pain)})`);
  // GĐ58: say WHY the neck hurts, so the player can fix the cause (find a bed)
  if (s.soreUntilMin > nowMin) out.push('Đau cổ (ngủ chỗ cứng — hồi sau vài giờ)');
  if (isFoodPoisoned(s)) out.push(sicknessLabel(s.foodSickness ?? 0));
  const infected = s.wounds.filter((w) => isWoundInfected(w)).length;
  if (infected > 0) out.push(`Vết thương nhiễm trùng x${infected} — cần khử trùng / kháng sinh`);
  return out;
}

/** The worst unbandaged bleeding wound (quick-use bandage target), if any. */
export function worstOpenWound(s: MedicalState): Wound | null {
  let best: Wound | null = null;
  for (const w of s.wounds) {
    if (w.type === 'fracture' || w.bandaged || w.stitched) continue;
    if (!best || MED.bleedPerHour[w.type] > MED.bleedPerHour[best.type]) best = w;
  }
  return best;
}

/** The worst wound that still needs disinfecting, if any. */
export function worstUndisinfectedWound(s: MedicalState): Wound | null {
  for (const w of s.wounds) {
    if (w.type !== 'fracture' && !w.disinfected) return w;
  }
  return null;
}

/** The worst unstitched laceration / bite, if any. */
export function worstStitchableWound(s: MedicalState): Wound | null {
  for (const w of s.wounds) {
    if ((w.type === 'laceration' || w.type === 'bite') && !w.stitched) return w;
  }
  return null;
}

/** The worst unsplinted fracture, if any. */
export function worstUnsplintedFracture(s: MedicalState): Wound | null {
  for (const w of s.wounds) {
    if (w.type === 'fracture' && !w.splinted) return w;
  }
  return null;
}
