// GĐ34 (1/2) — Visual Paper-Doll (hiển thị áo khoác/áo mưa/ba lô đang mặc lên nhân vật)
// & Zombie phân theo nghề nghiệp Hà Nội 1993 (Công an, Bác sĩ, Công nhân, Học sinh, Dân thường).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';

export type ZombieRole = 'civilian' | 'police' | 'doctor' | 'worker' | 'student';

export interface PaperDollStyle {
  /** Tint applied to the outer clothing visual badge/overlay on the survivor. */
  outerColor: number | null;
  outerLabel: string;
  /** True when wearing a waterproof raincoat/áo mưa cánh dơi (wider cape silhouette). */
  isCape: boolean;
  /** Backpack color rendered on the survivor's back (null if none worn). */
  backpackColor: number | null;
}

export interface ZombieRoleSpec {
  role: ZombieRole;
  name: string;
  shirtColor: number;
  pantsColor: number;
  /** Extra profession-themed loot pool (rolls alongside corpse loot). */
  bonusDropId: string | null;
  bonusDropChance: number;
}

export const ZOMBIE_ROLES: Record<ZombieRole, ZombieRoleSpec> = {
  civilian: {
    role: 'civilian',
    name: 'Xác sống',
    shirtColor: 0x809078,
    pantsColor: 0x3b4048,
    bonusDropId: null,
    bonusDropChance: 0,
  },
  police: {
    role: 'police',
    name: 'Xác sống Công an',
    shirtColor: 0x5c7246,
    pantsColor: 0x425232,
    bonusDropId: 'ammo_9mm',
    bonusDropChance: 0.35,
  },
  doctor: {
    role: 'doctor',
    name: 'Xác sống Bác sĩ',
    shirtColor: 0xd8dcd8,
    pantsColor: 0x4e5c64,
    bonusDropId: 'bandage',
    bonusDropChance: 0.4,
  },
  worker: {
    role: 'worker',
    name: 'Xác sống Công nhân',
    shirtColor: 0x4c6e96,
    pantsColor: 0x364454,
    bonusDropId: 'nails',
    bonusDropChance: 0.35,
  },
  student: {
    role: 'student',
    name: 'Xác sống Học sinh',
    shirtColor: 0xc8d2dc,
    pantsColor: 0x2c3648,
    bonusDropId: 'pen',
    bonusDropChance: 0.3,
  },
};

/** Computes Paper-Doll clothing & backpack visual styling from equipped item IDs. */
export function resolvePaperDoll(
  outerDefId: string | null,
  backpackDefId: string | null,
): PaperDollStyle {
  let outerColor: number | null = null;
  let outerLabel = '';
  let isCape = false;
  if (outerDefId === 'ao_mua') {
    outerColor = 0x3a82c4;
    outerLabel = 'Áo mưa cánh dơi';
    isCape = true;
  } else if (outerDefId === 'raincoat') {
    outerColor = 0xc8a832;
    outerLabel = 'Áo mưa';
    isCape = true;
  } else if (outerDefId === 'jacket') {
    outerColor = 0x4a5242;
    outerLabel = 'Áo khoác';
  } else if (outerDefId === 'sweater') {
    outerColor = 0x8c4a3e;
    outerLabel = 'Áo len';
  } else if (outerDefId === 'tshirt') {
    outerColor = 0x8ea0a8;
    outerLabel = 'Áo thun';
  }

  let backpackColor: number | null = null;
  if (backpackDefId === 'backpack_school') backpackColor = 0x42689c;
  else if (backpackDefId === 'backpack_hiking') backpackColor = 0x527a46;
  else if (backpackDefId === 'duffel') backpackColor = 0x7c5a3c;
  else if (backpackDefId === 'bag_cloth') backpackColor = 0xb0a282;

  return { outerColor, outerLabel, isCape, backpackColor };
}

/**
 * Classifies a zombie's authentic Hanoi 1993 profession from its spawn location
 * relative to real Hoàng Cầu POIs (police stations, hospitals, schools, workshops).
 */
export function pickZombieRoleAt(map: GameMap, x: number, y: number, rngVal: number): ZombieRole {
  for (const poi of map.pois) {
    const d = Math.hypot(poi.x - x, poi.y - y);
    if (d > 55) continue;
    if (poi.kind === 'police' && rngVal < 0.65) return 'police';
    if (poi.kind === 'hospital' && rngVal < 0.65) return 'doctor';
    if ((poi.kind === 'school' || poi.kind === 'university' || poi.kind === 'college') && rngVal < 0.55) return 'student';
    if ((poi.kind === 'motorcycle_repair' || poi.kind === 'car' || poi.kind === 'fuel') && rngVal < 0.55) return 'worker';
  }
  if (rngVal < 0.08) return 'worker';
  if (rngVal < 0.14) return 'student';
  return 'civilian';
}
