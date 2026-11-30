// Audit 10.7: bang so lieu thap duy nhat (kieu registry CROPS) — moi cho
// dung thap (thap trong, thap co dan gac, tam xem truoc khi xay) doc tu day,
// khong ghi literal 430/7.0/24 rieng le nua. KHONG doi so: thap trong
// 430 tam / 7.0 toc / 24 dmg nhu cu; dan gac cong them theo cap o guardStats
// (folk_roles.ts) tren nen nay.
import type { SentryTurret } from './types';

export interface TowerStats {
  range: number;
  fireRate: number;
  damage: number;
}

/** Thap khong co dan gac: tu ban nhu cu. Thap co dan gac lay nen nay + cong theo cap. */
export const TOWER_STATS = {
  unmanned: { range: 430, fireRate: 7.0, damage: 24 },
  guardBase: { range: 430, fireRate: 7.0, damage: 24 },
  /** Thoi gian song (giay) cua thap tam dat bang addTurret o dau truong. */
  lifeSeconds: 45,
} as const;

/** Stats thap tam theo he so suc manh (addTurret): toc ban/dmg/tuoi tho nhan powerMult, tam giu nguyen. */
export function turretStatsForPower(powerMult: number): TowerStats & { lifeSeconds: number } {
  return {
    range: TOWER_STATS.unmanned.range,
    fireRate: TOWER_STATS.unmanned.fireRate * powerMult,
    damage: Math.round(TOWER_STATS.unmanned.damage * powerMult),
    lifeSeconds: Math.round(TOWER_STATS.lifeSeconds * powerMult),
  };
}

/** Stats thap trong khi go dan gac xuong (unmanPersistentTowers): tam/dmg/toc theo he so suc manh cong trinh cua nguoi choi. */
export function unmannedTowerStats(powerMult: number): TowerStats {
  return {
    range: TOWER_STATS.unmanned.range,
    fireRate: TOWER_STATS.unmanned.fireRate * powerMult,
    damage: Math.round(TOWER_STATS.unmanned.damage * powerMult),
  };
}

/** Gan bo 3 chi so range/fireRate/damage vao 1 thap (damage lam tron so nguyen). */
export function applyTowerStats(t: SentryTurret, s: TowerStats): void {
  t.range = s.range;
  t.fireRate = s.fireRate;
  t.damage = Math.round(s.damage);
}
