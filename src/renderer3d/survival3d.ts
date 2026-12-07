// Pack A — Deep Survival Systems for 3D Hanoi Game:
// Skills & XP, Sleep/Fatigue, Cooking/Raw Food, Temperature/Wetness/Seasons,
// Power & Water Grid, Books/VHS, Exercise, and Deep Medical (Bleeding/Poison).

export type SkillKey = 'melee' | 'aiming' | 'crafting' | 'medical' | 'survival' | 'mechanics';

export interface SkillEntry {
  key: SkillKey;
  name: string;
  level: number;
  xp: number;
}

export interface DeepSurvivalState {
  tempC: number;
  wetness: number; // 0..100
  fatigue: number; // 0..100 (100 = exhausted)
  poison: number;  // 0..100
  rawMeat: number;
  cookedFood: number;
  fish: number;
  meds: number;
  books: number;
  serum: number;
  powerOn: boolean;
  waterGridOn: boolean;
  skills: Record<SkillKey, SkillEntry>;
}

export function createDeepSurvival(): DeepSurvivalState {
  return {
    tempC: 37.0,
    wetness: 0,
    fatigue: 0,
    poison: 0,
    rawMeat: 1,
    cookedFood: 1,
    fish: 0,
    meds: 1,
    books: 1,
    serum: 0,
    powerOn: true,
    waterGridOn: true,
    skills: {
      melee: { key: 'melee', name: 'Cận chiến', level: 1, xp: 0 },
      aiming: { key: 'aiming', name: 'Bắn súng', level: 1, xp: 0 },
      crafting: { key: 'crafting', name: 'Chế tạo / Mộc', level: 1, xp: 0 },
      medical: { key: 'medical', name: 'Y tế', level: 1, xp: 0 },
      survival: { key: 'survival', name: 'Sinh tồn / Câu cá', level: 1, xp: 0 },
      mechanics: { key: 'mechanics', name: 'Cơ khí', level: 1, xp: 0 },
    },
  };
}

export function xpForNextLevel(level: number): number {
  return 80 + level * 60;
}

/** Grants XP and returns level-up message if leveled up. */
export function grantSkillXp(ds: DeepSurvivalState, key: SkillKey, amount: number): string | null {
  const s = ds.skills[key];
  s.xp += amount;
  let leveled = false;
  while (s.level < 10 && s.xp >= xpForNextLevel(s.level)) {
    s.xp -= xpForNextLevel(s.level);
    s.level++;
    leveled = true;
  }
  return leveled ? `⭐ Lên cấp ${s.name} Lv.${s.level}!` : null;
}

export function seasonForDay(day: number): { name: string; ambientC: number } {
  const m = ((day - 1) % 28);
  if (m < 7) return { name: 'Xuân', ambientC: 24 };
  if (m < 14) return { name: 'Hè', ambientC: 33 };
  if (m < 21) return { name: 'Thu', ambientC: 25 };
  return { name: 'Đông', ambientC: 14 };
}

export function tickDeepSurvival(
  ds: DeepSurvivalState,
  dt: number,
  day: number,
  raining: boolean,
  indoors: boolean,
  nearHeat: boolean,
  sprinting: boolean,
): { hpDelta: number; statusMsg: string | null } {
  // Power & water shutoff after Day 14 (classic Zomboid tension)
  ds.powerOn = day < 14 || nearHeat;
  ds.waterGridOn = day < 14;

  // Wetness & body temperature
  if (raining && !indoors) {
    ds.wetness = Math.min(100, ds.wetness + dt * 6.5);
  } else {
    ds.wetness = Math.max(0, ds.wetness - dt * (nearHeat ? 14 : indoors ? 6 : 2.5));
  }

  const season = seasonForDay(day);
  const targetTemp = 37.0 + (season.ambientC - 26) * 0.06 - (ds.wetness / 100) * 1.4 + (nearHeat ? 0.6 : 0);
  ds.tempC += (targetTemp - ds.tempC) * Math.min(1, dt * 0.35);

  // Fatigue builds gradually
  ds.fatigue = Math.min(100, ds.fatigue + dt * (sprinting ? 0.7 : 0.22));

  let hpDelta = 0;
  if (ds.poison > 0) {
    ds.poison = Math.max(0, ds.poison - dt * 1.2);
    hpDelta -= dt * 1.8;
  }
  if (ds.tempC < 35.3) {
    hpDelta -= dt * 0.8;
  }
  return { hpDelta, statusMsg: null };
}
