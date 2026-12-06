// GĐ40 — Đêm Công Thành (Ngày 7, 14, 21...) & 3 Biến Thể Zombie Đặc Biệt Hà Nội 1993.
// Pure TypeScript (no Phaser) so it can be unit-checked from Node.

export type SpecialInfectedKind = 'riot_armored' | 'screamer' | 'hazmat_bloater';

export interface SpecialInfectedDef {
  kind: SpecialInfectedKind;
  name: string;
  hpMult: number;
  frontDamageMult: number;
  backDamageMult: number;
  tint: number;
  screamRadiusM: number;
  toxicRadiusM: number;
}

export const SPECIAL_INFECTED_DEFS: Record<SpecialInfectedKind, SpecialInfectedDef> = {
  riot_armored: {
    kind: 'riot_armored',
    name: 'Cơ động Giáp Chống Bạo Động',
    hpMult: 2.2,
    frontDamageMult: 0.25,
    backDamageMult: 1.8,
    tint: 0x3b5072,
    screamRadiusM: 0,
    toxicRadiusM: 0,
  },
  screamer: {
    kind: 'screamer',
    name: 'Zombie Gào Thét (Loa Đêm)',
    hpMult: 0.9,
    frontDamageMult: 1.0,
    backDamageMult: 1.3,
    tint: 0xe0a238,
    screamRadiusM: 80,
    toxicRadiusM: 0,
  },
  hazmat_bloater: {
    kind: 'hazmat_bloater',
    name: 'Xác Phòng Dịch Bạch Mai',
    hpMult: 1.7,
    frontDamageMult: 1.0,
    backDamageMult: 1.2,
    tint: 0xb6cc30,
    screamRadiusM: 0,
    toxicRadiusM: 4.5,
  },
};

export interface ToxicCloud {
  x: number;
  y: number;
  r: number;
  leftSec: number;
}

export interface SiegeState {
  active: boolean;
  siegeNumber: number;
  wavesRemaining: number;
  nextWaveSec: number;
  survivedCount: number;
  lastSiegeDayStarted: number;
  coughTimerSec: number;
  gasClouds: ToxicCloud[];
}

export function freshSiegeState(): SiegeState {
  return {
    active: false,
    siegeNumber: 0,
    wavesRemaining: 0,
    nextWaveSec: 0,
    survivedCount: 0,
    lastSiegeDayStarted: 0,
    coughTimerSec: 0,
    gasClouds: [],
  };
}

/**
 * Red Alert Siege Night runs every 7th night from 21:00 (Day 7, 14, 21...)
 * until 05:00 dawn the next morning (Day 8, 15, 22...).
 */
export function isSiegeNight(day: number, hour: number): boolean {
  if (day >= 7 && day % 7 === 0 && hour >= 21) return true;
  if (day > 7 && (day - 1) % 7 === 0 && hour < 5) return true;
  return false;
}

export function siegeNumberForDay(day: number, hour: number): number {
  const anchorDay = hour < 5 ? day - 1 : day;
  return Math.max(1, Math.floor(anchorDay / 7));
}

export function siegeWaveBudget(siegeNumber: number): { count: number; specials: SpecialInfectedKind[] } {
  const n = Math.max(1, siegeNumber);
  const count = Math.min(28, 8 + n * 4);
  const specials: SpecialInfectedKind[] = ['screamer', 'riot_armored'];
  if (n >= 2) specials.push('hazmat_bloater');
  return { count, specials };
}

/**
 * Deterministic special-infected spawn roll. Rare in early days, rises near police/hospitals
 * and after Day 5.
 */
export function rollSpecialInfected(
  day: number,
  nearHospital: boolean,
  nearPolice: boolean,
  rngVal: number,
): SpecialInfectedKind | null {
  if (nearHospital && rngVal < 0.14) return 'hazmat_bloater';
  if (nearPolice && rngVal < 0.14) return 'riot_armored';
  const baseChance = day >= 7 ? 0.11 : day >= 3 ? 0.05 : 0.025;
  if (rngVal >= baseChance) return null;
  const sub = (rngVal / baseChance) * 3;
  if (sub < 1) return 'riot_armored';
  if (sub < 2) return 'screamer';
  return 'hazmat_bloater';
}

/**
 * Computes actual damage against a special infected:
 * - Riot Armored blocks 75% of frontal blows/bullets unless flanked from behind or stomped!
 */
export function damageAgainstSpecial(
  kind: SpecialInfectedKind | undefined,
  baseDmg: number,
  fromBehind: boolean,
  isStomp: boolean,
): { dmg: number; armoredBlock: boolean } {
  if (!kind) return { dmg: baseDmg, armoredBlock: false };
  const def = SPECIAL_INFECTED_DEFS[kind];
  if (kind === 'riot_armored') {
    if (fromBehind || isStomp) {
      return { dmg: Math.round(baseDmg * def.backDamageMult), armoredBlock: false };
    }
    return { dmg: Math.max(3, Math.round(baseDmg * def.frontDamageMult)), armoredBlock: true };
  }
  const mult = fromBehind ? def.backDamageMult : def.frontDamageMult;
  return { dmg: Math.round(baseDmg * mult), armoredBlock: false };
}

export function spawnToxicCloud(clouds: ToxicCloud[], x: number, y: number): void {
  clouds.push({
    x,
    y,
    r: SPECIAL_INFECTED_DEFS.hazmat_bloater.toxicRadiusM,
    leftSec: 12,
  });
  if (clouds.length > 10) clouds.shift();
}

export function tickGasClouds(clouds: ToxicCloud[], px: number, py: number, dt: number): { inhaled: boolean } {
  let inhaled = false;
  for (let i = clouds.length - 1; i >= 0; i--) {
    const c = clouds[i];
    c.leftSec -= dt;
    if (c.leftSec <= 0) {
      clouds.splice(i, 1);
      continue;
    }
    if (Math.hypot(px - c.x, py - c.y) <= c.r) {
      inhaled = true;
    }
  }
  return { inhaled };
}
