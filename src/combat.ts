// GĐ29 — Chiến đấu cận chiến chuẩn Project Zomboid:
// Xô ngã (Shove), Giẫm kết liễu (Ground Stomp), Đánh lan (Multi-hit),
// Đâm lén sau lưng (Stealth Backstab) & Zombie đập/trèo cửa sổ.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { ZombieType } from './zombies';
import type { WindowState } from './windows';

export interface ShoveOutcome {
  knockedDown: boolean;
  knockdownSec: number;
  pushDistM: number;
}

export interface WeaponCombatProfile {
  /** How many zombies one melee swing can hit simultaneously. */
  maxTargets: number;
  /** Extra damage multiplier when sneaking behind a zombie's back. */
  stealthBackstabMult: number;
  /** Extra reach (m) for thrusting weapons like spears. */
  rangeBonusM: number;
}

export function shoveOutcome(
  strengthLv: number,
  zombieType: ZombieType,
  rng: () => number = Math.random,
): ShoveOutcome {
  const baseChance = zombieType === 'crawler' ? 0.95 : zombieType === 'runner' ? 0.52 : 0.68;
  const chance = Math.min(0.95, baseChance + strengthLv * 0.035);
  const knockedDown = rng() < chance;
  return {
    knockedDown,
    knockdownSec: knockedDown ? 2.6 + Math.min(1.6, strengthLv * 0.16) : 0,
    pushDistM: 1.2 + Math.min(0.8, strengthLv * 0.08),
  };
}

/** Heavy ground-stomp damage on a knocked-down zombie (zero weapon durability cost!). */
export function stompDamage(strengthLv: number): number {
  return Math.round(38 + strengthLv * 6);
}

/** Per-weapon combat identity (multi-hit cleave, spear reach, knife stealth backstab). */
export function weaponCombatProfile(defId: string | null): WeaponCombatProfile {
  if (!defId) return { maxTargets: 1, stealthBackstabMult: 1.0, rangeBonusM: 0 };
  if (defId === 'axe' || defId === 'bat' || defId === 'pipe' || defId === 'katana') {
    return { maxTargets: 2, stealthBackstabMult: 1.2, rangeBonusM: 0 };
  }
  if (defId === 'spear' || defId === 'metal_spear') {
    return { maxTargets: 1, stealthBackstabMult: 1.3, rangeBonusM: 0.4 };
  }
  if (defId === 'knife') {
    return { maxTargets: 1, stealthBackstabMult: 2.5, rangeBonusM: 0 };
  }
  return { maxTargets: 1, stealthBackstabMult: 1.0, rangeBonusM: 0 };
}

/** True when player is sneaking behind the zombie's facing direction. */
export function isBehindZombie(
  px: number,
  py: number,
  zx: number,
  zy: number,
  zFaceX: number,
  zFaceY: number,
): boolean {
  const dx = px - zx;
  const dy = py - zy;
  const len = Math.hypot(dx, dy) || 1;
  // Dot < -0.25 means player is behind the zombie's back
  return (dx / len) * zFaceX + (dy / len) * zFaceY < -0.25;
}

export interface ZombieWindowResult {
  action: 'none' | 'damaged_plank' | 'smashed_glass' | 'climbed';
  noiseM: number;
}

/**
 * Zombie interaction with a building window: bangs barricaded planks, smashes
 * closed glass, or climbs straight through an open/smashed window.
 */
export function zombieAttackWindow(st: WindowState, dmg = 12): ZombieWindowResult {
  if (st.planks > 0) {
    st.plankHp -= dmg;
    if (st.plankHp <= 0) {
      st.planks = Math.max(0, st.planks - 1);
      st.plankHp = st.planks > 0 ? 50 : 0;
    }
    return { action: 'damaged_plank', noiseM: 12 };
  }
  if (st.glass === 'closed') {
    st.glass = 'smashed';
    st.locked = false;
    return { action: 'smashed_glass', noiseM: 28 };
  }
  return { action: 'climbed', noiseM: 6 };
}
