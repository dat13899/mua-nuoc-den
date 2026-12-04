// Audit 10.7: bang so lieu thap duy nhat (kieu registry CROPS) — moi cho
// dung thap (thap trong, thap co dan gac, tam xem truoc khi xay) doc tu day,
// khong ghi literal 430/7.0/24 rieng le nua. KHONG doi so: thap trong
// 430 tam / 7.0 toc / 24 dmg nhu cu; dan gac cong them theo cap o guardStats
// (folk_roles.ts) tren nen nay.
//
// Y tuong 10 — Nang cap thap trong: moi thap co cap rieng 1..3 (luu o
// VillageStructure.level, mac dinh 1). Cap thap doi nen thap truoc khi cong
// cap dan gac: cap 2 xa hon + manh hon, cap 3 xa hon nua + dan xuyen 1 con
// + trong dong cham quai trong tam. Gia nang cap bang $ + go (tien lang),
// khong dung Hon (Hon danh cho sung/mod/cho/meo).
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

/** Cap thap cao nhat — vuot thi khong nang cap duoc nua. */
export const TOWER_MAX_LEVEL = 3;

/** Nen thap theo cap thap (truoc khi cong cap dan gac):
 *  C1: nhu cu (430 tam / 7.0 toc / 24 dmg = 168 DPS).
 *  C2: +60 tam, +25% dmg (490 / 30 = 210 DPS).
 *  C3: +60 tam nua, +50% dmg so voi C1, dan xuyen 1 con + trong dong cham
 *  quai trong tam (550 / 36 = 252 DPS). */
export interface TowerLevelStats extends TowerStats {
  /** So con quai dan xuyen qua them (0 = dung o con dau tien). */
  pierce: number;
  /** Cap 3: trong dong danh cham quai trong tam thap. */
  drum: boolean;
}
export const TOWER_LEVELS: readonly TowerLevelStats[] = [
  { range: 430, fireRate: 7.0, damage: 24, pierce: 0, drum: false },
  { range: 490, fireRate: 7.0, damage: 30, pierce: 0, drum: false },
  { range: 550, fireRate: 7.0, damage: 36, pierce: 1, drum: true },
] as const;

/** Nen thap theo cap (cap ngoai 1..3 thi kep ve bien). */
export function towerLevelStats(level: number): TowerLevelStats {
  const lv = Math.max(1, Math.min(TOWER_MAX_LEVEL, Math.floor(level) || 1));
  return TOWER_LEVELS[lv - 1];
}

/** Gia nang cap thap: $ + go lang (chi phi xay thap goc $150 + 15 go;
 *  tong len cap 3 la $470 + 35 go ~ 3 ngay thu nhap farm, dau-tu giua game). */
export const TOWER_UPGRADE_COSTS: readonly { cash: number; wood: number }[] = [
  { cash: 120, wood: 8 }, // 1 -> 2
  { cash: 200, wood: 12 }, // 2 -> 3
] as const;

/** Gia nang tu cap hien tai len cap ke; null neu da toi da. */
export function towerUpgradeCost(level: number): { cash: number; wood: number } | null {
  const lv = Math.max(1, Math.min(TOWER_MAX_LEVEL, Math.floor(level) || 1));
  return lv >= TOWER_MAX_LEVEL ? null : TOWER_UPGRADE_COSTS[lv - 1];
}

/** Trong dong cap 3: quai trong tam thap cham lai 15%. */
export const TOWER_DRUM_SLOW = 0.85;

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
export function unmannedTowerStats(powerMult: number, towerLevel: number = 1): TowerStats {
  const base = towerLevelStats(towerLevel);
  return {
    range: base.range,
    fireRate: base.fireRate * powerMult,
    damage: Math.round(base.damage * powerMult),
  };
}

/** Gan bo 3 chi so range/fireRate/damage vao 1 thap (damage lam tron so nguyen). */
export function applyTowerStats(t: SentryTurret, s: TowerStats): void {
  t.range = s.range;
  t.fireRate = s.fireRate;
  t.damage = Math.round(s.damage);
}
