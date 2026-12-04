// Huong C phase 2 — GAP HIEU UNG NHANH vao so chien dau thuc.
//
// computeFrameStats(frameId, picks) gap cac pick da chon cua 1 khung thanh
// 1 object so da phan giai (resolved), theo dung ngu nghia header
// weapon_frames.ts:
// - mult* : nhan don theo thu tu pick.
// - set*  : ghi de gia tri tich luy truoc do (vd setMagazine 24 thay 6x1.5).
// - dot cung element: lay dps MANH NHAT, khong cong don.
// - bonusDmgBelowHp: lay nguong hpBelow RONG NHAT.
// - groundFire / wallFire / oilPool: field bo trong = giu gia tri truoc.
// - wetMult: HE SO TONG (thay he so goc x1,5): Lv2 x1,75 - Lv3 x2,0 -
//   Lv5 x2,5 (quyet phase 2 §1b; null = chua pick -> dung goc x1,5).
// - execute: lay nguong RONG NHAT (Luc A: 15% -> 25%).
// - extraShots / burst / sideBeam / secondaryExplosion / stun /
//   everyNthShot / chargedShot / noAmmoChance / armorPierce /
//   moveSpeedWhileFiring: pick sau GHI DE pick truoc (last wins).
//
// Cac pick khong co con so trong spec da duoc chot so o phase 2 §1:
// - Truong A Lv5: xuyen 5 con + khong giam dmg (pierce +1 + pierceNoFalloff).
// - Tia A Lv4 "1 vien ha Walker yeu" = ha quai thuong con duoi 200 HP
//   (khong boss/tinh anh) — oneShotWeak.hpBelow = 200.
// - No B Lv5 "doc + lam cham" = doc 25/s + lam cham 30% trong 4s
//   (dotSlow.value = 0.3).
// - Tuong lua: dps co so 20/s (dpsMult nhan len); vung dau: 12/s, R=60.
import { WEAPON_DEFINITIONS } from './weapons';
import { FRAME_TO_WEAPON, WEAPON_FRAMES, xpForLevel } from './weapon_frames';
import type { FrameEffect } from './weapon_frames';
import { WeaponType } from './types';
import type { WeaponFrameBranch, WeaponFrameId } from './types';

/** Thu tu sung trong Player.weapons (player.ts constructor) — dung de map
 *  khung -> chi so vu khi de doi sung/hien HUD. */
export const WEAPON_ORDER: readonly WeaponType[] = [
  WeaponType.PISTOL,
  WeaponType.SHOTGUN,
  WeaponType.RIFLE,
  WeaponType.GRENADE_LAUNCHER,
  WeaponType.FLAMETHROWER,
  WeaponType.TESLA_CANNON,
  WeaponType.RAILGUN,
  WeaponType.MINIGUN,
  WeaponType.ROGUE_SHOTGUN,
  WeaponType.ROGUE_RIFLE,
  WeaponType.ROGUE_DUAL,
  WeaponType.ROGUE_CROSSBOW,
  /** Y tuong 3: them CUOI mang de NO giu index 11 (nhieu check + save
   *  phu thuoc thu tu nay — xem check_weapon_c_p2.ts). */
  WeaponType.ROGUE_MORTAR,
  WeaponType.ROGUE_WATER_CANNON,
  /** Y tuong 7: LUOI o vi tri 14 (them cuoi mang, khong doi index cu). */
  WeaponType.ROGUE_NET_GUN,
];

/** Sung cu -> khung moi (dao cua FRAME_TO_WEAPON). */
export const WEAPON_TO_FRAME: Record<WeaponType, WeaponFrameId> = (() => {
  const out = {} as Record<WeaponType, WeaponFrameId>;
  for (const [frameId, weaponType] of Object.entries(FRAME_TO_WEAPON) as [WeaponFrameId, WeaponType][]) {
    out[weaponType] = frameId;
  }
  return out;
})();

/** Chi so vu khi (index trong Player.weapons) cua 1 khung. */
export function weaponIndexForFrame(frameId: WeaponFrameId): number {
  return WEAPON_ORDER.indexOf(FRAME_TO_WEAPON[frameId]);
}

/** Nhanh crowd — manh vs bay, yeu vs boss (sim0 §2, bang TTK boss dem 10:
 *  Truong A 52,9s vs C 22,7s; Set A 65,1s vs C 33,7s; No C 37,9s vs B
 *  23,3s). UI len cap ghi ro canh bao tren 3 la nay. */
export const CROWD_BRANCHES: ReadonlySet<string> = new Set(['TRUONG-A', 'SET-A', 'NO-C', 'COI-A', 'COI-B', 'LUOI-A', 'LUOI-B']);

/** Ten nhanh ngan (theo spec sim0) de hien tom tat tren la draft. */
export const BRANCH_THEMES: Record<WeaponFrameId, Record<WeaponFrameBranch, string>> = {
  LUC: { A: 'Kết liễu', B: 'Bắn đôi', C: 'Tốc bắn' },
  HOA_CAI: { A: 'Hất văng', B: 'Đạn lửa', C: 'Băng 12' },
  TRUONG: { A: 'Xuyên', B: 'Chí mạng', C: 'Bắn loạt 3' },
  M79: { A: 'Chùm nổ', B: 'Lửa nền', C: 'Nạp nhanh' },
  PHUN_DAU: { A: 'Tường lửa', B: 'Dầu loang', C: 'Tầm xa' },
  SET: { A: 'Nhảy 6', B: 'Sét ướt', C: 'Tụ điện' },
  BAN_CA: { A: 'Xuyên boss', B: 'Tia phụ', C: 'Tụ lực' },
  SUNG_MAY: { A: 'Đạn nổ', B: 'Băng 240', C: 'Không nóng nòng' },
  SAN: { A: '2 nòng', B: 'Choáng', C: 'Đạn bạc' },
  TIA: { A: 'Hành quyết', B: 'Xuyên 2', C: 'Ngắm xa' },
  LUC_DOI: { A: 'Chạy bắn', B: 'Bắn đôi', C: 'Đạn nối' },
  NO: { A: 'Im lặng', B: 'Độc', C: 'Tên xuyên' },
  COI: { A: 'Nổ Lớn', B: 'Đạn Chùm', C: 'Nạp Nhanh' },
  VOI: { A: 'Xối Mạnh', B: 'Dòng Xoáy', C: 'Bơm Mạnh' },
  LUOI: { A: 'Lưới Rộng', B: 'Lưới Chặt', C: 'Bắn Nhanh' },
};

export type DotElement = 'fire' | 'poison';

export interface FrameCombatStats {
  /** Cap khung (1 + so pick da chon; 5 = Thuc tinh). Dung cho isAwakened
   *  cua WeaponInstance (thay upgradeLevel cua he nang cap 6 chi so cu,
   *  da bo o Huong C phase 4). */
  level: number;
  dmgMult: number;
  fireRateMult: number;
  magMult: number;
  magAdd: number;
  magSet: number | null;
  reloadMult: number;
  reloadSet: number | null;
  rangeMult: number;
  rangeSet: number | null;
  critChanceAdd: number;
  /** null = dung chi mang goc (modifiers.critMult, mac dinh 1,85). */
  critMult: number | null;
  critSplash: number;
  pierce: number;
  pierceNoFalloff: boolean;
  pierceAll: boolean;
  pierceCrit: boolean;
  /** Nhan dmg vs boss (setBossDmg ghi de tich luy). */
  bossDmgMult: number;
  /** Nguong HP (ti le 0..1) de hanh quyet — lay rong nhat. null = khong co. */
  executeHpBelow: number | null;
  bonusDmgBelowHp: { hpBelow: number; value: number } | null;
  extraShots: { chance: number; count: number } | null;
  /** So vien moi lan bop co (Truong C: 3). 1 = khong loat. */
  burstCount: number;
  dot: Partial<Record<DotElement, { dps: number; durationSec: number }>>;
  dotSpread: Partial<Record<DotElement, boolean>>;
  /** Ti le lam cham (0,3 = cham 30%) khi dot dang tac dung. */
  dotSlow: Partial<Record<DotElement, number>>;
  groundFire: { dps: number; durationSec: number; radiusMult: number; spread: boolean } | null;
  wallFire: { durationSec: number; dpsMult: number; heightMult: number; blocksTank: boolean } | null;
  oilPool: { durationSec: number; radiusMult: number; slow: number; autoIgnite: boolean } | null;
  aoeRadiusMult: number;
  secondaryExplosion: { dmgMult: number; delaySec: number; count: number } | null;
  /** null = dung so nhay mac dinh cua sung (Set: 3). */
  chainTargets: number | null;
  chainVortex: boolean;
  /** He so uot TONG (thay x1,5 goc). null = chua pick -> x1,5. */
  wetMult: number | null;
  wetChain: boolean;
  /** Thoi gian uot (giay) khi dan nuoc trung dich — Voi Rong A.
   *  null = mac dinh 6s. Last-wins nhu extraShots. */
  wetDurationSec: number | null;
  everyNthShot: { every: number; value: number } | null;
  chargedSplash: boolean;
  chargedShot: { chargeSec: number; value: number } | null;
  sideBeam: { count: number; dmgMult: number } | null;
  explosiveRounds: { radius: number; whenHot: boolean; fire: boolean } | null;
  knockbackMult: number;
  knockbackVsNormalMult: number;
  knockbackAppliesTo: Set<'runner' | 'tank'>;
  knockbackOnStun: boolean;
  stun: { durationSec: number; closeRange: boolean } | null;
  stunSpread: boolean;
  /** 0 = khong im lang; 1-4 theo tier No A. */
  silentLevel: number;
  accurateWhileMoving: boolean;
  moveSpeedWhileFiring: number | null;
  dashKeepsBurst: boolean;
  fullMoveFire: boolean;
  noAmmoChance: number | null;
  noJam: boolean;
  armorPierce: number | null;
  /** So phat lien tiep khong can nap (San A3: 2). null = khong co. */
  noReloadBetweenShots: number | null;
  dualBarrel: boolean;
  /** Ha quai thuong con duoi hpBelow HP trong 1 vien (Tia A4: 200). */
  oneShotWeak: { hpBelow: number } | null;
  /** Dmg len chi khi ban len tu xa (>500, No A5 "dmg +20% len"). */
  stealthDmgMult: number | null;
}

export function emptyFrameStats(): FrameCombatStats {
  return {
    level: 1,
    dmgMult: 1,
    fireRateMult: 1,
    magMult: 1,
    magAdd: 0,
    magSet: null,
    reloadMult: 1,
    reloadSet: null,
    rangeMult: 1,
    rangeSet: null,
    critChanceAdd: 0,
    critMult: null,
    critSplash: 0,
    pierce: 0,
    pierceNoFalloff: false,
    pierceAll: false,
    pierceCrit: false,
    bossDmgMult: 1,
    executeHpBelow: null,
    bonusDmgBelowHp: null,
    extraShots: null,
    burstCount: 1,
    dot: {},
    dotSpread: {},
    dotSlow: {},
    groundFire: null,
    wallFire: null,
    oilPool: null,
    aoeRadiusMult: 1,
    secondaryExplosion: null,
    chainTargets: null,
    chainVortex: false,
    wetMult: null,
    wetChain: false,
    wetDurationSec: null,
    everyNthShot: null,
    chargedSplash: false,
    chargedShot: null,
    sideBeam: null,
    explosiveRounds: null,
    knockbackMult: 1,
    knockbackVsNormalMult: 1,
    knockbackAppliesTo: new Set(),
    knockbackOnStun: false,
    stun: null,
    stunSpread: false,
    silentLevel: 0,
    accurateWhileMoving: false,
    moveSpeedWhileFiring: null,
    dashKeepsBurst: false,
    fullMoveFire: false,
    noAmmoChance: null,
    noJam: false,
    armorPierce: null,
    noReloadBetweenShots: null,
    dualBarrel: false,
    oneShotWeak: null,
    stealthDmgMult: null,
  };
}

/** Gap cac effect cua 1 pick vao stats tich luy (theo thu tu pick). */
function applyEffect(s: FrameCombatStats, e: FrameEffect): void {
  switch (e.kind) {
    case 'multDmg':
      s.dmgMult *= e.stealthOnly ? 1 : e.value;
      if (e.stealthOnly) s.stealthDmgMult = e.value;
      break;
    case 'setBossDmg':
      s.bossDmgMult = e.value;
      break;
    case 'bossDmg':
      s.bossDmgMult *= e.value;
      break;
    case 'multFireRate':
      s.fireRateMult *= e.value;
      break;
    case 'multMagazine':
      s.magMult *= e.value;
      break;
    case 'setMagazine':
      s.magSet = e.value;
      break;
    case 'addMagazine':
      s.magAdd += e.value;
      break;
    case 'multReload':
      s.reloadMult *= e.value;
      break;
    case 'setReload':
      s.reloadSet = e.seconds;
      break;
    case 'multRange':
      s.rangeMult *= e.value;
      break;
    case 'setRange':
      s.rangeSet = e.value;
      break;
    case 'addCritChance':
      s.critChanceAdd += e.value;
      break;
    case 'setCritMult':
      s.critMult = e.value;
      break;
    case 'critSplash':
      s.critSplash = e.value;
      break;
    case 'pierce':
      s.pierce += e.value;
      break;
    case 'pierceNoFalloff':
      s.pierceNoFalloff = true;
      break;
    case 'pierceAll':
      s.pierceAll = true;
      break;
    case 'pierceCrit':
      s.pierceCrit = true;
      break;
    case 'execute':
      s.executeHpBelow = Math.max(s.executeHpBelow ?? 0, e.hpBelow);
      break;
    case 'bonusDmgBelowHp':
      if (!s.bonusDmgBelowHp || e.hpBelow > s.bonusDmgBelowHp.hpBelow) {
        s.bonusDmgBelowHp = { hpBelow: e.hpBelow, value: e.value };
      }
      break;
    case 'extraShots':
      s.extraShots = { chance: e.chance, count: e.count };
      break;
    case 'burst':
      s.burstCount = e.count;
      break;
    case 'dot': {
      const cur = s.dot[e.element];
      if (!cur || e.dps > cur.dps) s.dot[e.element] = { dps: e.dps, durationSec: e.durationSec };
      break;
    }
    case 'dotSpread':
      s.dotSpread[e.element] = true;
      break;
    case 'dotSlow':
      s.dotSlow[e.element] = e.value ?? 0.3;
      break;
    case 'groundFire':
      s.groundFire = {
        dps: e.dps ?? s.groundFire?.dps ?? 12,
        durationSec: e.durationSec ?? s.groundFire?.durationSec ?? 3,
        radiusMult: e.radiusMult ?? s.groundFire?.radiusMult ?? 1,
        spread: e.spread ?? s.groundFire?.spread ?? false,
      };
      break;
    case 'wallFire':
      s.wallFire = {
        durationSec: e.durationSec ?? s.wallFire?.durationSec ?? 4,
        dpsMult: e.dpsMult ?? s.wallFire?.dpsMult ?? 1,
        heightMult: e.heightMult ?? s.wallFire?.heightMult ?? 1,
        blocksTank: e.blocksTank ?? s.wallFire?.blocksTank ?? false,
      };
      break;
    case 'oilPool':
      s.oilPool = {
        durationSec: e.durationSec ?? s.oilPool?.durationSec ?? 3,
        radiusMult: e.radiusMult ?? s.oilPool?.radiusMult ?? 1,
        slow: e.slow ?? s.oilPool?.slow ?? 0,
        autoIgnite: e.autoIgnite ?? s.oilPool?.autoIgnite ?? false,
      };
      break;
    case 'multAoeRadius':
      s.aoeRadiusMult *= e.value;
      break;
    case 'secondaryExplosion':
      s.secondaryExplosion = { dmgMult: e.dmgMult, delaySec: e.delaySec, count: e.count };
      break;
    case 'chain':
      s.chainTargets = e.targets;
      break;
    case 'chainVortex':
      s.chainVortex = true;
      break;
    case 'wetMult':
      s.wetMult = e.value;
      break;
    case 'wetChain':
      s.wetChain = true;
      break;
    case 'wetDuration':
      s.wetDurationSec = e.seconds;
      break;
    case 'everyNthShot':
      s.everyNthShot = {
        every: e.every ?? s.everyNthShot?.every ?? 5,
        value: e.value ?? s.everyNthShot?.value ?? 3,
      };
      break;
    case 'chargedSplash':
      s.chargedSplash = true;
      break;
    case 'chargedShot':
      s.chargedShot = {
        chargeSec: e.chargeSec ?? s.chargedShot?.chargeSec ?? 0.5,
        value: e.value ?? s.chargedShot?.value ?? 2,
      };
      break;
    case 'sideBeam':
      s.sideBeam = { count: e.count, dmgMult: e.dmgMult };
      break;
    case 'explosiveRounds':
      s.explosiveRounds = {
        radius: e.radius ?? s.explosiveRounds?.radius ?? 58,
        whenHot: e.whenHot ?? s.explosiveRounds?.whenHot ?? false,
        fire: e.fire ?? s.explosiveRounds?.fire ?? false,
      };
      break;
    case 'knockback':
      if (e.vs === 'normal') s.knockbackVsNormalMult *= e.value;
      else s.knockbackMult *= e.value;
      break;
    case 'knockbackAppliesTo':
      s.knockbackAppliesTo.add(e.target);
      break;
    case 'knockbackOnStun':
      s.knockbackOnStun = true;
      break;
    case 'stun':
      s.stun = { durationSec: e.durationSec, closeRange: e.condition === 'closeRange' };
      break;
    case 'stunSpread':
      s.stunSpread = true;
      break;
    case 'silent':
      s.silentLevel = Math.max(s.silentLevel, e.level);
      break;
    case 'accurateWhileMoving':
      s.accurateWhileMoving = true;
      break;
    case 'moveSpeedWhileFiring':
      s.moveSpeedWhileFiring = e.value;
      break;
    case 'dashKeepsBurst':
      s.dashKeepsBurst = true;
      break;
    case 'fullMoveFire':
      s.fullMoveFire = true;
      break;
    case 'noAmmoChance':
      s.noAmmoChance = e.chance;
      break;
    case 'noJam':
      s.noJam = true;
      break;
    case 'armorPierce':
      s.armorPierce = e.value;
      break;
    case 'noReloadBetweenShots':
      s.noReloadBetweenShots = e.shots;
      break;
    case 'dualBarrel':
      s.dualBarrel = true;
      break;
    case 'oneShotWeak':
      s.oneShotWeak = { hpBelow: e.hpBelow ?? 200 };
      break;
  }
}

/**
 * Gap toan bo pick da chon cua 1 khung thanh so chien dau.
 * picks: id pick theo thu tu chon (vd ['LUC-A2', 'LUC-B3']) — phai la id
 * hop le cua khung (lay tu OwnedFrameState.picks).
 */
export function computeFrameStats(frameId: WeaponFrameId, picks: readonly string[]): FrameCombatStats {
  const s = emptyFrameStats();
  const def = WEAPON_FRAMES[frameId];
  if (!def) return s;
  const byId = new Map<string, FrameEffect[]>();
  for (const b of ['A', 'B', 'C'] as const) {
    for (const p of def.branches[b]) byId.set(p.id, p.effects);
  }
  let validPicks = 0;
  for (const id of picks) {
    const effects = byId.get(id);
    if (!effects) continue;
    validPicks++;
    for (const e of effects) applyEffect(s, e);
  }
  // Cap = 1 + so pick hop le (moi pick = 1 cap; 4 pick = Lv.5 Thuc tinh).
  s.level = Math.min(5, 1 + validPicks);
  return s;
}

/** Dong chi so Lv.1 hien tren la draft: "32 dmg · 5,2/s · băng 14 · tầm 920". */
export function frameBaseLine(frameId: WeaponFrameId): string {
  const b = WEAPON_DEFINITIONS[FRAME_TO_WEAPON[frameId]];
  const rof = b.fireRate % 1 === 0 ? String(b.fireRate) : b.fireRate.toFixed(1).replace('.', ',');
  const pellets = b.bulletsPerShot > 1 ? `×${b.bulletsPerShot}` : '';
  return `${b.damage}${pellets} dmg · ${rof}/s · băng ${b.magazineSize} · tầm ${b.range}`;
}

/** Tien trinh XP cua 1 khung: kill hien tai / nguong cap ke (Lv.5 = toi da). */
export function frameXpProgress(level: number, xpKills: number): { cur: number; need: number; pct: number; maxed: boolean } {
  if (level >= 5) return { cur: xpKills, need: xpKills, pct: 100, maxed: true };
  const need = xpForLevel(level + 1);
  const prev = xpForLevel(level);
  const cur = Math.max(0, xpKills - prev);
  const span = Math.max(1, need - prev);
  return { cur, need: span, pct: Math.max(0, Math.min(100, (cur / span) * 100)), maxed: false };
}
