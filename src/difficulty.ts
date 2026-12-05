// GĐ10 — Difficulty presets (Project Zomboid-style).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid has three difficulty presets (Builder / Survivor /
// Apocalypse) that differ mainly in zombie population, zombie
// toughness, loot rarity and how fast needs drain. Ours maps to
// Easy / Normal / Hard with the same levers, as multipliers applied
// at the few places the numbers are used (see MapScene):
//   - zombieCountMult: initial + horde + respawn counts
//   - zombieDamageMult: bite damage
//   - zombieHpMult: zombie max HP (through the type stats)
//   - lootMult: items rolled per container (and road pickups)
//   - drainMult: hunger / thirst drain per game-minute
//   - knoxMult: Knox (zombie infection) time-to-death (easy = slower,
//     hard = faster — Zomboid's infection is always fatal, the preset
//     only changes how long you have)

export type DifficultyId = 'easy' | 'normal' | 'hard';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  desc: string;
  zombieCountMult: number;
  zombieDamageMult: number;
  zombieHpMult: number;
  lootMult: number;
  drainMult: number;
  knoxMult: number;
}

export const DIFFICULTY: Record<DifficultyId, DifficultyDef> = {
  easy: {
    id: 'easy',
    name: 'Dễ',
    desc: 'Zombie ít hơn, cắn nhẹ hơn, đồ nhiều hơn — để làm quen.',
    zombieCountMult: 0.6,
    zombieDamageMult: 0.75,
    zombieHpMult: 0.9,
    lootMult: 1.5,
    drainMult: 0.8,
    knoxMult: 1.25,
  },
  normal: {
    id: 'normal',
    name: 'Thường',
    desc: 'Chuẩn Project Zomboid — như game đã cân bằng tới giờ.',
    zombieCountMult: 1,
    zombieDamageMult: 1,
    zombieHpMult: 1,
    lootMult: 1,
    drainMult: 1,
    knoxMult: 1,
  },
  hard: {
    id: 'hard',
    name: 'Khó',
    desc: 'Zombie đông hơn, cắn đau hơn, đồ hiếm hơn — chết là hết.',
    zombieCountMult: 1.5,
    zombieDamageMult: 1.25,
    zombieHpMult: 1.1,
    lootMult: 0.7,
    drainMult: 1.2,
    knoxMult: 0.75,
  },
};

export const DIFFICULTY_IDS: DifficultyId[] = ['easy', 'normal', 'hard'];

export function difficultyById(id: string | undefined | null): DifficultyDef {
  if (id === 'easy' || id === 'normal' || id === 'hard') return DIFFICULTY[id];
  return DIFFICULTY.normal;
}

/** Items rolled per container, scaled by the loot multiplier
 * (rounded, minimum 1 when the base roll is >= 1). */
export function lootCountScaled(base: number, lootMult: number): number {
  return Math.max(base >= 1 ? 1 : 0, Math.round(base * lootMult));
}

/** Zombie count scaled by the population multiplier (minimum 1). */
export function zombieCountScaled(base: number, countMult: number): number {
  return Math.max(1, Math.round(base * countMult));
}
