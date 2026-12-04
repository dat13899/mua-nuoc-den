// Huong C phase 1 — MO HINH DU LIEU khung sung roguelite (CHI data + luat
// thuan, KHONG doi logic ban/shop/draft — phase 2/3 moi noi vao game).
// Nguon so: src/weapons.ts (chi so Lv.1 lay TRUC TIEP tu WEAPON_DEFINITIONS,
// khong hardcode lai) + spec chot o ~/workspace/weapon-roguelite-sim0.md
// (nguong XP, bang nhanh A/B/C x tier Lv2-Lv5 — 168 pick).
//
// QUY UOC ID: frame id la id MOI ngan gon (giong sim phase 0: LUC, HOA_CAI,
// ... SAN, TIA, LUC_DOI, NO, COI, VOI), map 1:1 voi id sung cu qua FRAME_TO_WEAPON
// (8 sung $: WeaponType) va ROGUE_GUN_TO_FRAME (6 sung Hon: RogueGunId).
// Luu save chi luu id khung (unlockedFrames) + id pick (picks) — khong luu so.
//
// NGU NGHIA EFFECT (phase 2 implement theo dung luat nay):
// - mult* : nhan don, cong don theo thu tu pick (vd 2x multDmg 1.1 = x1.21).
// - set*  : ghi de gia tri tich luy truoc do (vd setMagazine 24 thay 6x1.5).
// - dot (cung element) : lay dps MANH NHAT, khong cong don (Hoa Cai B:
//   8/s -> 16/s -> 24/s la set lan luot, khong phai 8+16+24).
// - bonusDmgBelowHp : lay nguong hpBelow RONG NHAT (Tia A: 30% -> 40% ->
//   50% la mo rong, khong phai x2 x2 x2); gia tri value giu nguyen.
// - groundFire / wallFire / oilPool : cac field bo trong = giu gia tri truoc
//   (pick sau chi sua field no neu — vd lua nen 12/s -> 5s -> 20/s -> 30/s).
// - Cac pick khong co con so trong spec (vd "hat vang khi choang") duoc ma
//   hoa thanh co (flag) khong gia tri — phase 2 phai chot so truoc khi code.
import { WEAPON_DEFINITIONS } from './weapons';
import { ROGUE_GUN_COSTS } from './bigupdate';
import { WeaponType } from './types';
import type { AdaptKind, RogueGunId, WeaponFrameBranch, WeaponFrameId } from './types';

/** Dan thuong duy nhat (phase 3 moi dung): $40 / 100 vien, khong leo theo dem. */
export const AMMO_COMMON_PRICE = 40;
/** So vien trong 1 goi dan thuong. */
export const AMMO_COMMON_PACK = 100;
/** Dan roi moi lan (da tang tu 65 — sim0 §4). */
export const AMMO_DROP_COUNT = 100;
/** Lo ren duc 1 me = +150 dan chung (phase 3: thay "moi sung them nua
 *  bang" — tong nua bang 12 sung ~157 vien, lam tron 150). */
export const FORGE_AMMO_BATCH = 150;
/** Qua roi sung da co khung: +50 XP khung do (khong nhan catch-up x2). */
export const FRAME_DROP_XP = 50;
/** Da du 6 sung ma van nhat duoc sung roi: doi thanh +100 dan chung. */
export const FRAME_DROP_FULL_AMMO = 100;

/** Loai sat thuong "co huu" cua 1 khung — dung cho goi y draft phase 3
 *  (bam theo cach game.ts tinh hitKind khi chua co infusion: lua = sung
 *  phun lua, set = sung set, no = sung no, con lai = dan chi). Hoa Cai
 *  chi co lua o nhanh B (pick sau), ban than no ban dan chi. */
export const FRAME_DAMAGE_KIND: Record<WeaponFrameId, Exclude<AdaptKind, 'NONE'>> = {
  LUC: 'LEAD',
  HOA_CAI: 'LEAD',
  TRUONG: 'LEAD',
  M79: 'BLAST',
  PHUN_DAU: 'FIRE',
  SET: 'SHOCK',
  BAN_CA: 'LEAD',
  SUNG_MAY: 'LEAD',
  SAN: 'LEAD',
  TIA: 'LEAD',
  LUC_DOI: 'LEAD',
  NO: 'LEAD',
  COI: 'BLAST',
  VOI: 'LEAD',
  LUOI: 'LEAD',
};
export function frameDamageKind(id: WeaponFrameId): Exclude<AdaptKind, 'NONE'> {
  return FRAME_DAMAGE_KIND[id];
}
/** Nhan tieng Viet cho loai thich nghi (dung o draft + kho dan). */
export const ADAPT_KIND_LABEL: Record<Exclude<AdaptKind, 'NONE'>, string> = {
  FIRE: 'LỬA',
  SHOCK: 'SÉT',
  BLAST: 'NỔ',
  LEAD: 'ĐẠN CHÌ',
};

/** Ngưỡng XP (kill tich luy voi sung do) de len Lv2..Lv5 — sim0 §3 chot. */
export const FRAME_XP_THRESHOLDS: readonly [number, number, number, number] = [20, 50, 100, 180];
/** Kill XP x2 cho sung duoi Lv.3 (tuc xpKills < 50 — trung nguong len Lv.3). */
export const CATCH_UP_BELOW_LEVEL = 3;
export const CATCH_UP_MULT = 2;
/** Spec sim0: "toi da mang ~6 sung" — dau ~ vi chua chot cung/mem; phase 2 quyet. */
export const MAX_FRAMES_CARRIED = 6;

/** Kill tich luy can de DAT cap level (Lv.1 = 0). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level >= 6) return Infinity;
  return FRAME_XP_THRESHOLDS[level - 2];
}

/** Cap cao nhat ma so kill tich luy da du (khong tu dong len cap — cap chi
 *  len khi nguoi choi chon pick qua applyBranchPick). */
export function levelForXpKills(xpKills: number): number {
  let lv = 1;
  for (let i = 0; i < FRAME_XP_THRESHOLDS.length; i++) {
    if (xpKills >= FRAME_XP_THRESHOLDS[i]) lv = i + 2;
    else break;
  }
  return lv;
}

// ------------------------------------------------------------------ Effect
// Moi pick = 1..n effect. Union nay phai bieu dien du 168 pick trong spec;
// them kind moi o day (kem label tieng Viet) thay vi nhet so vao label.
export type FrameEffect =
  | { kind: 'multDmg'; value: number; stealthOnly?: boolean }
  | { kind: 'setBossDmg'; value: number }
  | { kind: 'bossDmg'; value: number }
  | { kind: 'multFireRate'; value: number }
  | { kind: 'multMagazine'; value: number }
  | { kind: 'setMagazine'; value: number }
  | { kind: 'addMagazine'; value: number }
  | { kind: 'multReload'; value: number }
  | { kind: 'setReload'; seconds: number }
  | { kind: 'multRange'; value: number }
  | { kind: 'setRange'; value: number }
  | { kind: 'addCritChance'; value: number }
  | { kind: 'setCritMult'; value: number }
  | { kind: 'critSplash'; value: number }
  | { kind: 'pierce'; value: number }
  | { kind: 'pierceNoFalloff' }
  | { kind: 'pierceAll' }
  | { kind: 'pierceCrit' }
  | { kind: 'execute'; hpBelow: number; target?: 'walker' }
  | { kind: 'bonusDmgBelowHp'; hpBelow: number; value: number }
  | { kind: 'extraShots'; chance: number; count: number }
  | { kind: 'burst'; count: number }
  | { kind: 'dot'; dps: number; durationSec: number; element: 'fire' | 'poison' }
  | { kind: 'dotSpread'; element: 'fire' | 'poison' }
  | { kind: 'dotSlow'; element: 'fire' | 'poison'; value?: number }
  | { kind: 'groundFire'; dps?: number; durationSec?: number; radiusMult?: number; spread?: boolean }
  | { kind: 'wallFire'; durationSec?: number; dpsMult?: number; heightMult?: number; blocksTank?: boolean }
  | { kind: 'oilPool'; durationSec?: number; radiusMult?: number; slow?: number; autoIgnite?: boolean }
  | { kind: 'multAoeRadius'; value: number }
  | { kind: 'secondaryExplosion'; dmgMult: number; delaySec: number; count: number }
  | { kind: 'chain'; targets: number }
  | { kind: 'chainVortex' }
  | { kind: 'wetMult'; value: number }
  | { kind: 'wetChain' }
  /** Y tuong 3: Voi Rong — dan nuoc lam uot lau hon (giay, last-wins;
   *  mac dinh 6s khi khong co pick nay). */
  | { kind: 'wetDuration'; seconds: number }
  | { kind: 'everyNthShot'; every?: number; value?: number }
  | { kind: 'chargedSplash' }
  | { kind: 'chargedShot'; chargeSec?: number; value?: number }
  | { kind: 'sideBeam'; count: number; dmgMult: number }
  | { kind: 'explosiveRounds'; radius: number; whenHot?: boolean; fire?: boolean }
  | { kind: 'knockback'; value: number; vs?: 'normal' }
  | { kind: 'knockbackAppliesTo'; target: 'runner' | 'tank' }
  | { kind: 'knockbackOnStun' }
  | { kind: 'stun'; durationSec: number; condition?: 'closeRange' }
  | { kind: 'stunSpread' }
  | { kind: 'silent'; level: number }
  | { kind: 'accurateWhileMoving' }
  | { kind: 'moveSpeedWhileFiring'; value: number }
  | { kind: 'dashKeepsBurst' }
  | { kind: 'fullMoveFire' }
  | { kind: 'noAmmoChance'; chance: number }
  | { kind: 'noJam' }
  | { kind: 'armorPierce'; value: number }
  | { kind: 'noReloadBetweenShots'; shots: number }
  | { kind: 'dualBarrel' }
  | { kind: 'oneShotWeak'; target: 'walker'; hpBelow?: number };

export interface FramePick {
  /** Vd 'LUC-A2', 'TRUONG-B5'. Tier 5 = Thuc tinh cua nhanh do. */
  id: string;
  branch: WeaponFrameBranch;
  /** 2..5 (Lv.2..Lv.5). */
  tier: 2 | 3 | 4 | 5;
  /** Mo ta tieng Viet y nhu spec sim0 (hien o UI len cap, phase 2). */
  label: string;
  effects: FrameEffect[];
  awakened: boolean;
}

export interface WeaponFrameDef {
  id: WeaponFrameId;
  /** Sung goc — chi so Lv.1 lay tu WEAPON_DEFINITIONS[weaponType]. */
  weaponType: WeaponType;
  /** Chi co o 4 khung Hon (map nguoc sang RogueGunId). */
  rogueGunId?: RogueGunId;
  /** Ten hien thi (lay tu dinh nghia goc). */
  name: string;
  shortName: string;
  /** Gia Hon mo khung (sung $ = 0, luon co trong pool). */
  honCost: number;
  /** Luc Cu + No: khong ton dan thuong. */
  infiniteAmmo: boolean;
  /** Nhanh A/B/C — moi nhanh 4 pick (Lv2..Lv5 theo thu tu). */
  branches: Record<WeaponFrameBranch, FramePick[]>;
}

// ------------------------------------------------------------------ Map id
/** Sung $: frame id -> WeaponType (goc). */
export const FRAME_TO_WEAPON: Record<WeaponFrameId, WeaponType> = {
  LUC: WeaponType.PISTOL,
  HOA_CAI: WeaponType.SHOTGUN,
  TRUONG: WeaponType.RIFLE,
  M79: WeaponType.GRENADE_LAUNCHER,
  PHUN_DAU: WeaponType.FLAMETHROWER,
  SET: WeaponType.TESLA_CANNON,
  BAN_CA: WeaponType.RAILGUN,
  SUNG_MAY: WeaponType.MINIGUN,
  SAN: WeaponType.ROGUE_SHOTGUN,
  TIA: WeaponType.ROGUE_RIFLE,
  LUC_DOI: WeaponType.ROGUE_DUAL,
  NO: WeaponType.ROGUE_CROSSBOW,
  COI: WeaponType.ROGUE_MORTAR,
  VOI: WeaponType.ROGUE_WATER_CANNON,
  LUOI: WeaponType.ROGUE_NET_GUN,
};

/** Sung Hon cu -> khung moi (migration v3->v4). Nguoc lai: FRAME_TO_ROGUE_GUN. */
export const ROGUE_GUN_TO_FRAME: Record<RogueGunId, WeaponFrameId> = {
  SUNG_SAN: 'SAN',
  SUNG_TRUONG: 'TIA',
  LUC_DOI: 'LUC_DOI',
  NO_LIEN_THANH: 'NO',
  SUNG_COI: 'COI',
  VOI_RONG: 'VOI',
  SUNG_LUOI: 'LUOI',
};
export const FRAME_TO_ROGUE_GUN: Partial<Record<WeaponFrameId, RogueGunId>> = {
  SAN: 'SUNG_SAN',
  TIA: 'SUNG_TRUONG',
  LUC_DOI: 'LUC_DOI',
  NO: 'NO_LIEN_THANH',
  COI: 'SUNG_COI',
  VOI: 'VOI_RONG',
  LUOI: 'SUNG_LUOI',
};

export const WEAPON_FRAME_IDS: readonly WeaponFrameId[] = [
  'LUC', 'HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY',
  'SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI', 'LUOI',
];
/** 8 khung $ luon co trong pool draft; 7 khung Hon chi khi da mo. */
export const SOUL_FRAME_IDS: readonly WeaponFrameId[] = ['SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI', 'LUOI'];
export function isSoulFrame(id: WeaponFrameId): boolean {
  return (SOUL_FRAME_IDS as readonly string[]).includes(id);
}
/** Gia Hon mo khung — lay tu ROGUE_GUN_COSTS (bigupdate.ts), sung $ = 0. */
export function frameHonCost(id: WeaponFrameId): number {
  const rogue = FRAME_TO_ROGUE_GUN[id];
  return rogue ? ROGUE_GUN_COSTS[rogue] : 0;
}

type RawPick = [label: string, effects: FrameEffect[]];
function makeBranch(frameId: WeaponFrameId, branch: WeaponFrameBranch, raws: [RawPick, RawPick, RawPick, RawPick]): FramePick[] {
  return raws.map(([label, effects], i) => ({
    id: `${frameId}-${branch}${i + 2}`,
    branch,
    tier: (i + 2) as 2 | 3 | 4 | 5,
    label,
    effects,
    awakened: i === 3,
  }));
}

function makeFrame(
  id: WeaponFrameId,
  branches: Record<WeaponFrameBranch, [RawPick, RawPick, RawPick, RawPick]>,
  opts: { infiniteAmmo?: boolean } = {},
): WeaponFrameDef {
  const weaponType = FRAME_TO_WEAPON[id];
  const base = WEAPON_DEFINITIONS[weaponType];
  const rogueGunId = FRAME_TO_ROGUE_GUN[id];
  return {
    id,
    weaponType,
    rogueGunId,
    name: base.name,
    shortName: base.shortName,
    honCost: frameHonCost(id),
    infiniteAmmo: opts.infiniteAmmo ?? false,
    branches: {
      A: makeBranch(id, 'A', branches.A),
      B: makeBranch(id, 'B', branches.B),
      C: makeBranch(id, 'C', branches.C),
    },
  };
}

// ------------------------------------------------------------------ 14 khung
// Label tieng Viet sao y spec sim0. Chi so Lv.1 KHONG ghi o day — lay tu
// WEAPON_DEFINITIONS qua makeFrame (doi so goc o weapons.ts tu dong doi Lv.1).
export const WEAPON_FRAMES: Record<WeaponFrameId, WeaponFrameDef> = {
  LUC: makeFrame('LUC', {
    A: [
      ['Kết liễu: +50% dmg quái <50% HP', [{ kind: 'bonusDmgBelowHp', hpBelow: 0.5, value: 1.5 }]],
      ['Kết liễu <15% HP chết ngay', [{ kind: 'execute', hpBelow: 0.15 }]],
      ['Kết liễu: +50% dmg quái <50% HP (cộng dồn)', [{ kind: 'bonusDmgBelowHp', hpBelow: 0.5, value: 1.5 }]],
      ['THỨC TỈNH Hành quyết: quái <25% HP chết ngay', [{ kind: 'execute', hpBelow: 0.25 }]],
    ],
    B: [
      ['Bắn đôi: 25% phát bắn ra 2 viên', [{ kind: 'extraShots', chance: 0.25, count: 1 }]],
      ['Bắn đôi: 50% phát bắn ra 2 viên', [{ kind: 'extraShots', chance: 0.5, count: 1 }]],
      ['Bắn đôi luôn, tốc bắn −15%', [{ kind: 'extraShots', chance: 1, count: 1 }, { kind: 'multFireRate', value: 0.85 }]],
      ['THỨC TỈNH 3 viên/phát', [{ kind: 'extraShots', chance: 1, count: 2 }]],
    ],
    C: [
      ['Tốc bắn +25%', [{ kind: 'multFireRate', value: 1.25 }]],
      ['Tốc bắn +25%, băng +4', [{ kind: 'multFireRate', value: 1.25 }, { kind: 'addMagazine', value: 4 }]],
      ['Tốc bắn +20%, thay đạn nhanh 15%', [{ kind: 'multFireRate', value: 1.2 }, { kind: 'multReload', value: 0.85 }]],
      ['THỨC TỈNH Tốc bắn +30%, dmg +10%, không kẹt nòng', [{ kind: 'multFireRate', value: 1.3 }, { kind: 'multDmg', value: 1.1 }, { kind: 'noJam' }]],
    ],
  }, { infiniteAmmo: true }),
  HOA_CAI: makeFrame('HOA_CAI', {
    A: [
      ['Hất văng +60%, quái thường bay xa gấp đôi', [{ kind: 'knockback', value: 1.6 }, { kind: 'knockback', value: 2, vs: 'normal' }]],
      ['Hất văng cả quái đang chạy', [{ kind: 'knockbackAppliesTo', target: 'runner' }]],
      ['Hất văng +40% nữa, đạn xuyên 1 con', [{ kind: 'knockback', value: 1.4 }, { kind: 'pierce', value: 1 }]],
      ['THỨC TỈNH Hất văng cả Tank', [{ kind: 'knockbackAppliesTo', target: 'tank' }]],
    ],
    B: [
      ['Đạn lửa: đốt 8/s trong 3s', [{ kind: 'dot', dps: 8, durationSec: 3, element: 'fire' }]],
      ['Đạn lửa lan sang con kề bên', [{ kind: 'dotSpread', element: 'fire' }]],
      ['Đốt mạnh gấp đôi (16/s)', [{ kind: 'dot', dps: 16, durationSec: 3, element: 'fire' }]],
      ['THỨC TỈNH Lửa xanh: đốt 24/s + lan', [{ kind: 'dot', dps: 24, durationSec: 3, element: 'fire' }, { kind: 'dotSpread', element: 'fire' }]],
    ],
    C: [
      ['Băng 6→12 viên', [{ kind: 'setMagazine', value: 12 }]],
      ['Băng +50%, nạp nhanh 25%', [{ kind: 'multMagazine', value: 1.5 }, { kind: 'multReload', value: 0.75 }]],
      ['Đạn nặng hơn +15% dmg', [{ kind: 'multDmg', value: 1.15 }]],
      ['THỨC TỈNH Băng 24 + dmg +20% + tốc bắn +15%', [{ kind: 'setMagazine', value: 24 }, { kind: 'multDmg', value: 1.2 }, { kind: 'multFireRate', value: 1.15 }]],
    ],
  }),
  TRUONG: makeFrame('TRUONG', {
    A: [
      ['Xuyên +1 con (2 con)', [{ kind: 'pierce', value: 1 }]],
      ['Xuyên +1 con (3 con)', [{ kind: 'pierce', value: 1 }]],
      ['Xuyên +1 con (4 con)', [{ kind: 'pierce', value: 1 }]],
      // Phase 2 §1a chot: Lv4 xuyen 4 con; Lv5 Thuc tinh = xuyen 5 con
      // (them +1) + khong giam dmg khi xuyen.
      ['THỨC TỈNH Xuyên 5 con, không giảm sát thương', [{ kind: 'pierce', value: 1 }, { kind: 'pierceNoFalloff' }]],
    ],
    B: [
      ['Chí mạng +10% (8%→18%) + dmg +10%', [{ kind: 'addCritChance', value: 0.1 }, { kind: 'multDmg', value: 1.1 }]],
      ['Chí mạng ×2,2 (thay 1,85) + dmg +10%', [{ kind: 'setCritMult', value: 2.2 }, { kind: 'multDmg', value: 1.1 }]],
      ['Chí mạng +12% (18%→30%) + dmg +15%', [{ kind: 'addCritChance', value: 0.12 }, { kind: 'multDmg', value: 1.15 }]],
      ['THỨC TỈNH Chí mạng ×2,5 + lan 40% dmg + dmg +15%', [{ kind: 'setCritMult', value: 2.5 }, { kind: 'critSplash', value: 0.4 }, { kind: 'multDmg', value: 1.15 }]],
    ],
    C: [
      ['Bắn loạt 3 viên, tốc bắn −10%', [{ kind: 'burst', count: 3 }, { kind: 'multFireRate', value: 0.9 }]],
      ['Loạt 3 + tốc bắn +20%', [{ kind: 'multFireRate', value: 1.2 }]],
      ['Loạt 3 + tốc bắn +20%', [{ kind: 'multFireRate', value: 1.2 }]],
      ['THỨC TỈNH Loạt 3 viên xuyên 1 con', [{ kind: 'pierce', value: 1 }]],
    ],
  }),
  M79: makeFrame('M79', {
    A: [
      ['Chùm nổ: AoE +30% (220→286)', [{ kind: 'multAoeRadius', value: 1.3 }]],
      ['Chùm nổ: AoE +30% nữa', [{ kind: 'multAoeRadius', value: 1.3 }]],
      ['Nổ phụ 50% dmg sau 0,5s', [{ kind: 'secondaryExplosion', dmgMult: 0.5, delaySec: 0.5, count: 1 }]],
      ['THỨC TỈNH Chùm 3 nổ phụ', [{ kind: 'secondaryExplosion', dmgMult: 0.5, delaySec: 0.5, count: 3 }]],
    ],
    B: [
      ['Lửa nền: đất cháy 3s, 12/s', [{ kind: 'groundFire', dps: 12, durationSec: 3 }]],
      ['Lửa nền 5s + rộng hơn', [{ kind: 'groundFire', durationSec: 5, radiusMult: 1.5 }]],
      ['Lửa nền 20/s', [{ kind: 'groundFire', dps: 20 }]],
      ['THỨC TỈNH Lửa nền 30/s + lan', [{ kind: 'groundFire', dps: 30, spread: true }]],
    ],
    C: [
      ['Nạp nhanh 25% (2,0s→1,5s)', [{ kind: 'multReload', value: 0.75 }]],
      ['Nạp nhanh 25% nữa (→1,1s)', [{ kind: 'multReload', value: 0.75 }]],
      ['Băng 3→4 + dmg +15%', [{ kind: 'setMagazine', value: 4 }, { kind: 'multDmg', value: 1.15 }]],
      ['THỨC TỈNH Băng 5 + dmg +20%, nạp 0,5s', [{ kind: 'setMagazine', value: 5 }, { kind: 'multDmg', value: 1.2 }, { kind: 'setReload', seconds: 0.5 }]],
    ],
  }),
  PHUN_DAU: makeFrame('PHUN_DAU', {
    A: [
      ['Tường lửa đứng 4s sau khi phun', [{ kind: 'wallFire', durationSec: 4 }]],
      ['Tường lửa 6s + cao hơn', [{ kind: 'wallFire', durationSec: 6, heightMult: 1.5 }]],
      ['Tường lửa đốt 2×', [{ kind: 'wallFire', dpsMult: 2 }]],
      ['THỨC TỈNH Tường lửa xanh chặn cả Tank', [{ kind: 'wallFire', blocksTank: true }]],
    ],
    B: [
      ['Dầu loang: vũng dầu cháy 3s', [{ kind: 'oilPool', durationSec: 3 }]],
      ['Vũng dầu rộng gấp đôi', [{ kind: 'oilPool', radiusMult: 2 }]],
      ['Dầu dính: quái trong vũng chậm 40%', [{ kind: 'oilPool', slow: 0.4 }]],
      ['THỨC TỈNH Dầu loang tự châm lửa', [{ kind: 'oilPool', autoIgnite: true }]],
    ],
    C: [
      ['Tầm xa +40% (340→476)', [{ kind: 'multRange', value: 1.4 }]],
      ['Tầm xa +40% nữa', [{ kind: 'multRange', value: 1.4 }]],
      ['Phun xa 700 + dmg +10%', [{ kind: 'setRange', value: 700 }, { kind: 'multDmg', value: 1.1 }]],
      ['THỨC TỈNH Tầm 800 + dmg +15%', [{ kind: 'setRange', value: 800 }, { kind: 'multDmg', value: 1.15 }]],
    ],
  }),
  SET: makeFrame('SET', {
    A: [
      ['Sét nhảy 4 con (thay 3)', [{ kind: 'chain', targets: 4 }]],
      ['Sét nhảy 5 con', [{ kind: 'chain', targets: 5 }]],
      ['Sét nhảy 6 con', [{ kind: 'chain', targets: 6 }]],
      ['THỨC TỈNH Nhảy 6 + vòng xoáy sét', [{ kind: 'chain', targets: 6 }, { kind: 'chainVortex' }]],
    ],
    B: [
      // Phase 2 §1b chot: cac tier la HE SO UOT TONG (thay he so goc x1,5):
      // Lv2 x1,75 - Lv3 x2,0 - Lv5 x2,5 — moi tier deu manh hon goc.
      ['Sét ướt ×1,75', [{ kind: 'wetMult', value: 1.75 }]],
      ['Sét ướt ×2', [{ kind: 'wetMult', value: 2 }]],
      ['Sét lan khi đánh con ướt', [{ kind: 'wetChain' }]],
      ['THỨC TỈNH Ướt ×2,5 + giật lan', [{ kind: 'wetMult', value: 2.5 }, { kind: 'wetChain' }]],
    ],
    C: [
      ['Tụ điện: mỗi 5 phát, 1 phát ×3 dmg', [{ kind: 'everyNthShot', every: 5, value: 3 }]],
      ['Tụ điện: mỗi 4 phát ×3', [{ kind: 'everyNthShot', every: 4, value: 3 }]],
      ['Tụ điện: phát tụ ×4', [{ kind: 'everyNthShot', value: 4 }]],
      ['THỨC TỈNH Tụ điện: phát tụ ×5 + lan', [{ kind: 'everyNthShot', value: 5 }, { kind: 'chargedSplash' }]],
    ],
  }),
  BAN_CA: makeFrame('BAN_CA', {
    A: [
      ['Xuyên boss: dmg vs boss ×1,25', [{ kind: 'bossDmg', value: 1.25 }]],
      ['Xuyên boss ×1,2 nữa', [{ kind: 'bossDmg', value: 1.2 }]],
      ['Xuyên boss ×1,15 nữa', [{ kind: 'bossDmg', value: 1.15 }]],
      // 1,25 x 1,2 x 1,15 = 1,725 — Thuc tinh dua TONG ve x2.
      ['THỨC TỈNH Dmg vs boss ×2 tổng + xuyên cả đường', [{ kind: 'setBossDmg', value: 2 }, { kind: 'pierceAll' }]],
    ],
    B: [
      ['Tia phụ: 1 tia 40% dmg', [{ kind: 'sideBeam', count: 1, dmgMult: 0.4 }]],
      ['Tia phụ: 2 tia 40% dmg', [{ kind: 'sideBeam', count: 2, dmgMult: 0.4 }]],
      ['Tia phụ 55% dmg (như Void Prism cũ)', [{ kind: 'sideBeam', count: 2, dmgMult: 0.55 }]],
      ['THỨC TỈNH 3 tia phụ 55%', [{ kind: 'sideBeam', count: 3, dmgMult: 0.55 }]],
    ],
    C: [
      ['Tụ lực: ngắm 0,5s, phát ×2 dmg', [{ kind: 'chargedShot', chargeSec: 0.5, value: 2 }]],
      ['Tụ lực ×2,5', [{ kind: 'chargedShot', value: 2.5 }]],
      ['Tụ lực nhanh hơn (0,3s)', [{ kind: 'chargedShot', chargeSec: 0.3 }]],
      ['THỨC TỈNH Tụ lực ×3', [{ kind: 'chargedShot', value: 3 }]],
    ],
  }),
  SUNG_MAY: makeFrame('SUNG_MAY', {
    A: [
      ['Đạn nổ R=58 khi nòng nóng', [{ kind: 'explosiveRounds', radius: 58, whenHot: true }]],
      ['Đạn nổ luôn (không cần nóng)', [{ kind: 'explosiveRounds', radius: 58 }]],
      ['Đạn nổ R=80', [{ kind: 'explosiveRounds', radius: 80 }]],
      ['THỨC TỈNH Đạn nổ R=100 + lửa', [{ kind: 'explosiveRounds', radius: 100, fire: true }]],
    ],
    B: [
      ['Băng 120→240 viên', [{ kind: 'setMagazine', value: 240 }]],
      ['Băng +50% (→360), nạp nhanh 20%, dmg +15%', [{ kind: 'multMagazine', value: 1.5 }, { kind: 'multReload', value: 0.8 }, { kind: 'multDmg', value: 1.15 }]],
      ['Đạn nặng +15% dmg', [{ kind: 'multDmg', value: 1.15 }]],
      ['THỨC TỈNH Băng 480 + tốc bắn +15% + dmg +10%', [{ kind: 'setMagazine', value: 480 }, { kind: 'multFireRate', value: 1.15 }, { kind: 'multDmg', value: 1.1 }]],
    ],
    C: [
      ['Không nóng nòng: tốc bắn +15%, thay đạn nhanh 15%', [{ kind: 'multFireRate', value: 1.15 }, { kind: 'multReload', value: 0.85 }]],
      ['Tốc bắn +15% nữa, thay đạn nhanh 15%', [{ kind: 'multFireRate', value: 1.15 }, { kind: 'multReload', value: 0.85 }]],
      ['Tốc bắn +15% nữa, thay đạn nhanh 20%', [{ kind: 'multFireRate', value: 1.15 }, { kind: 'multReload', value: 0.8 }]],
      ['THỨC TỈNH Tốc bắn +25%, dmg +15%, không kẹt nòng', [{ kind: 'multFireRate', value: 1.25 }, { kind: 'multDmg', value: 1.15 }, { kind: 'noJam' }]],
    ],
  }),
  SAN: makeFrame('SAN', {
    A: [
      ['2 nòng xen kẽ: nạp nhanh 40%', [{ kind: 'multReload', value: 0.6 }]],
      ['2 nòng: tốc bắn +20%', [{ kind: 'multFireRate', value: 1.2 }]],
      ['2 nòng: không cần nạp giữa 2 phát', [{ kind: 'noReloadBetweenShots', shots: 2 }]],
      ['THỨC TỈNH 2 nòng bắn cùng lúc', [{ kind: 'dualBarrel' }]],
    ],
    B: [
      ['Choáng 0,3s khi áp sát', [{ kind: 'stun', durationSec: 0.3, condition: 'closeRange' }]],
      ['Choáng 0,5s', [{ kind: 'stun', durationSec: 0.5, condition: 'closeRange' }]],
      ['Choáng lan sang con kề', [{ kind: 'stunSpread' }]],
      ['THỨC TỈNH Choáng 1s + hất văng', [{ kind: 'stun', durationSec: 1, condition: 'closeRange' }, { kind: 'knockbackOnStun' }]],
    ],
    C: [
      ['Đạn bạc: dmg vs boss ×1,25', [{ kind: 'bossDmg', value: 1.25 }]],
      ['Đạn bạc: vs boss ×1,2 nữa', [{ kind: 'bossDmg', value: 1.2 }]],
      ['Đạn bạc xuyên giáp (dmg +15% quái giáp)', [{ kind: 'armorPierce', value: 1.15 }]],
      // 1,25 x 1,2 = 1,5 — Thuc tinh dua TONG ve x2.
      ['THỨC TỈNH Đạn bạc vs boss ×2 tổng', [{ kind: 'setBossDmg', value: 2 }]],
    ],
  }),
  TIA: makeFrame('TIA', {
    A: [
      ['Hành quyết: ×2 dmg quái <30% HP', [{ kind: 'bonusDmgBelowHp', hpBelow: 0.3, value: 2 }]],
      ['Hành quyết <40% HP', [{ kind: 'bonusDmgBelowHp', hpBelow: 0.4, value: 2 }]],
      // Phase 2 §1c chot: "Walker yeu" = quai thuong (khong boss/tinh anh)
      // con duoi 200 HP — 1 vien ha.
      ['Hành quyết: 1 viên hạ quái thường còn dưới 200 HP', [{ kind: 'oneShotWeak', target: 'walker', hpBelow: 200 }]],
      ['THỨC TỈNH Hành quyết <50% HP', [{ kind: 'bonusDmgBelowHp', hpBelow: 0.5, value: 2 }]],
    ],
    B: [
      ['Xuyên +1 con', [{ kind: 'pierce', value: 1 }]],
      ['Xuyên +1 con nữa', [{ kind: 'pierce', value: 1 }]],
      ['Đạn xuyên không giảm dmg', [{ kind: 'pierceNoFalloff' }]],
      ['THỨC TỈNH Xuyên 2 + chí mạng xuyên', [{ kind: 'pierceCrit' }]],
    ],
    C: [
      ['Ngắm xa: dmg +20%', [{ kind: 'multDmg', value: 1.2 }]],
      ['Ngắm xa: dmg +15% nữa', [{ kind: 'multDmg', value: 1.15 }]],
      ['Ngắm xa: chí mạng ×2,2', [{ kind: 'setCritMult', value: 2.2 }]],
      ['THỨC TỈNH Ngắm xa: dmg +25% + tầm +30%', [{ kind: 'multDmg', value: 1.25 }, { kind: 'multRange', value: 1.3 }]],
    ],
  }),
  LUC_DOI: makeFrame('LUC_DOI', {
    A: [
      ['Chạy bắn: không mất chính xác khi chạy', [{ kind: 'accurateWhileMoving' }]],
      ['Chạy bắn + tốc chạy +10% khi bắn', [{ kind: 'moveSpeedWhileFiring', value: 1.1 }]],
      ['Chạy bắn: lướt không ngắt loạt bắn', [{ kind: 'dashKeepsBurst' }]],
      ['THỨC TỈNH Vừa chạy vừa bắn như đứng yên', [{ kind: 'fullMoveFire' }]],
    ],
    B: [
      ['Bắn đôi: 25% phát bắn ra 2 viên', [{ kind: 'extraShots', chance: 0.25, count: 1 }]],
      ['Bắn đôi: 50% phát bắn ra 2 viên', [{ kind: 'extraShots', chance: 0.5, count: 1 }]],
      ['Bắn đôi luôn, tốc bắn −10%', [{ kind: 'extraShots', chance: 1, count: 1 }, { kind: 'multFireRate', value: 0.9 }]],
      ['THỨC TỈNH Mỗi tay bắn đôi (3 viên/phát)', [{ kind: 'extraShots', chance: 1, count: 2 }]],
    ],
    C: [
      ['Đạn nối: 15% phát không tốn đạn', [{ kind: 'noAmmoChance', chance: 0.15 }]],
      ['Đạn nối: 25% phát không tốn đạn', [{ kind: 'noAmmoChance', chance: 0.25 }]],
      ['Đạn nối: 35% + tốc bắn +10%', [{ kind: 'noAmmoChance', chance: 0.35 }, { kind: 'multFireRate', value: 1.1 }]],
      ['THỨC TỈNH Đạn nối 50% + tốc bắn +10%', [{ kind: 'noAmmoChance', chance: 0.5 }, { kind: 'multFireRate', value: 1.1 }]],
    ],
  }),
  NO: makeFrame('NO', {
    A: [
      ['Im lặng: không đánh thức tổ quái', [{ kind: 'silent', level: 1 }]],
      ['Im lặng: quái không kéo về phía tiếng bắn', [{ kind: 'silent', level: 2 }]],
      ['Im lặng: bắn từ xa không lộ vị trí', [{ kind: 'silent', level: 3 }]],
      ['THỨC TỈNH Vô thanh tuyệt đối + dmg +20% lén', [{ kind: 'silent', level: 4 }, { kind: 'multDmg', value: 1.2, stealthOnly: true }]],
    ],
    B: [
      ['Độc: 10/s trong 4s', [{ kind: 'dot', dps: 10, durationSec: 4, element: 'poison' }]],
      ['Độc 15/s', [{ kind: 'dot', dps: 15, durationSec: 4, element: 'poison' }]],
      ['Độc lan sang con kề', [{ kind: 'dotSpread', element: 'poison' }]],
      // Phase 2 §1c chot: "lam cham" = lam cham 30% trong 4s (theo dot).
      ['THỨC TỈNH Độc 25/s + làm chậm 30%', [{ kind: 'dot', dps: 25, durationSec: 4, element: 'poison' }, { kind: 'dotSlow', element: 'poison', value: 0.3 }]],
    ],
    C: [
      ['Tên xuyên +1 con', [{ kind: 'pierce', value: 1 }]],
      ['Tên xuyên +1 con nữa', [{ kind: 'pierce', value: 1 }]],
      ['Tên xuyên không giảm dmg', [{ kind: 'pierceNoFalloff' }]],
      ['THỨC TỈNH Tên xuyên 3 + tên phụ', [{ kind: 'pierce', value: 1 }, { kind: 'extraShots', chance: 1, count: 1 }]],
    ],
  }, { infiniteAmmo: true }),
  /** Y tuong 3 (2026-12-05): 2 khung Hon moi. COI — Sung Coi Dong: dan no
   *  vong cung, cham nhung no to (R320). Ti le DPS Lv5/Lv1 (p5 §3):
   *  A 1,50 / B 1,88 / C 1,97 — deu trong [0,9; 2,91]. VOI — Voi Rong:
   *  phun nuoc lam uot, dmg thap co y (150 DPS don): A 1,00 / B 1,20 /
   *  C 2,45. Gia tri cua Voi la uot + hat vang (mo combo Set x1,5-2,5),
   *  khong phai DPS truc tiep. */
  COI: makeFrame('COI', {
    A: [
      ['Nổ rộng +25%', [{ kind: 'multAoeRadius', value: 1.25 }]],
      ['Dmg nổ +20%', [{ kind: 'multDmg', value: 1.2 }]],
      ['Nổ rộng +25% nữa', [{ kind: 'multAoeRadius', value: 1.25 }]],
      ['THỨC TỈNH Nổ rộng +30% + dmg +25%', [{ kind: 'multAoeRadius', value: 1.3 }, { kind: 'multDmg', value: 1.25 }]],
    ],
    B: [
      ['25% phát bắn thêm 1 quả đạn', [{ kind: 'extraShots', chance: 0.25, count: 1 }]],
      ['50% phát bắn thêm 1 quả đạn', [{ kind: 'extraShots', chance: 0.5, count: 1 }]],
      ['Luôn 2 quả, tốc bắn −10%', [{ kind: 'extraShots', chance: 1, count: 1 }, { kind: 'multFireRate', value: 0.9 }]],
      ['THỨC TỈNH Luôn 2 quả + nổ rộng +20%', [{ kind: 'extraShots', chance: 1, count: 1 }, { kind: 'multAoeRadius', value: 1.2 }]],
    ],
    C: [
      ['Thay đạn nhanh 25%', [{ kind: 'multReload', value: 0.75 }]],
      ['Băng đạn 2→3', [{ kind: 'addMagazine', value: 1 }]],
      ['Tốc bắn +20%', [{ kind: 'multFireRate', value: 1.2 }]],
      ['THỨC TỈNH Băng 4 + thay đạn nhanh + dmg +15%', [{ kind: 'setMagazine', value: 4 }, { kind: 'multReload', value: 0.85 }, { kind: 'multDmg', value: 1.15 }]],
    ],
  }),
  VOI: makeFrame('VOI', {
    A: [
      ['Ướt lâu hơn: 10s', [{ kind: 'wetDuration', seconds: 10 }]],
      ['Hất văng +50%', [{ kind: 'knockback', value: 1.5 }]],
      ['Ướt 12s + hất văng cả quái đang chạy', [{ kind: 'wetDuration', seconds: 12 }, { kind: 'knockbackAppliesTo', target: 'runner' }]],
      ['THỨC TỈNH Ướt 15s + hất văng cả Tank', [{ kind: 'wetDuration', seconds: 15 }, { kind: 'knockbackAppliesTo', target: 'tank' }]],
    ],
    B: [
      ['Tia nước xuyên +1 con', [{ kind: 'pierce', value: 1 }]],
      ['Tia nước xuyên +1 con nữa', [{ kind: 'pierce', value: 1 }]],
      ['Tia nước xuyên +1 con nữa', [{ kind: 'pierce', value: 1 }]],
      ['THỨC TỈNH Xuyên +2 + dmg +20%', [{ kind: 'pierce', value: 2 }, { kind: 'multDmg', value: 1.2 }]],
    ],
    C: [
      ['Tốc bắn +25%', [{ kind: 'multFireRate', value: 1.25 }]],
      ['Dmg +25%', [{ kind: 'multDmg', value: 1.25 }]],
      ['Băng đạn 60→100', [{ kind: 'setMagazine', value: 100 }]],
      ['THỨC TỈNH Tốc bắn +30% + dmg +20% + không kẹt nòng', [{ kind: 'multFireRate', value: 1.3 }, { kind: 'multDmg', value: 1.2 }, { kind: 'noJam' }]],
    ],
  }, { infiniteAmmo: true }),
  /** Y tuong 7 (2026-12-05): khung HIEM thu 13 — LUOI (Sung Luoi).
   *  Vai tro: KHONG CHE BAY (giua bay tai cho) — khong khung nao lam
   *  viec nay: COI/M79 no AoE (dmg, khong giu), SAN B choang 1 con ap
   *  sat, TRAPPER la co che cua quai. Dmg truc tiep thap co y (60x1,2
   *  = 72 DPS dot pha, ~53 DPS ben) — gia tri la mo cua cho sung khac
   *  don dmg (nhu Voi mo combo Set). Ti le DPS Lv5/Lv1 (check p5 §3,
   *  cong thuc code): A 1,50 / B 1,20 / C 2,32 — deu trong [0,9; 2,91].
   *  Nhanh A dung multAoeRadius (ban kinh luoi, ap that qua applyStats
   *  o weapons.ts); nhanh B dung stun (thoi gian giu, last-wins: 3 /
   *  3,5 / 4 / 5s — goc 2,5s khi chua pick); nhanh C toc ban/bang/nap.
   *  Luoi giu ca boss/trum mini (thong nhat voi cho Muc Can Giu) —
   *  dmg luoi qua thap nen van phai doi sung khac don boss trong luc giu. */
  LUOI: makeFrame('LUOI', {
    A: [
      ['Lưới rộng +25%', [{ kind: 'multAoeRadius', value: 1.25 }]],
      ['Dmg lưới +20%', [{ kind: 'multDmg', value: 1.2 }]],
      ['Lưới rộng +25% nữa', [{ kind: 'multAoeRadius', value: 1.25 }]],
      ['THỨC TỈNH Lưới rộng +30% + dmg +25%', [{ kind: 'multAoeRadius', value: 1.3 }, { kind: 'multDmg', value: 1.25 }]],
    ],
    B: [
      ['Lưới giữ 3s', [{ kind: 'stun', durationSec: 3 }]],
      ['Lưới giữ 3,5s', [{ kind: 'stun', durationSec: 3.5 }]],
      ['Lưới giữ 4s', [{ kind: 'stun', durationSec: 4 }]],
      ['THỨC TỈNH Lưới giữ 5s + dmg +20%', [{ kind: 'stun', durationSec: 5 }, { kind: 'multDmg', value: 1.2 }]],
    ],
    C: [
      ['Tốc bắn +25%', [{ kind: 'multFireRate', value: 1.25 }]],
      ['Băng đạn 6→10', [{ kind: 'setMagazine', value: 10 }]],
      ['Thay đạn nhanh 25% + tốc bắn +20%', [{ kind: 'multReload', value: 0.75 }, { kind: 'multFireRate', value: 1.2 }]],
      ['THỨC TỈNH Tốc bắn +30% + dmg +15% + không kẹt nòng', [{ kind: 'multFireRate', value: 1.3 }, { kind: 'multDmg', value: 1.15 }, { kind: 'noJam' }]],
    ],
  }),
};

export function getFrame(id: WeaponFrameId): WeaponFrameDef {
  return WEAPON_FRAMES[id];
}

/** Id pick cua nhanh/tier — vd pickIdFor('LUC', 'A', 2) = 'LUC-A2'. */
export function pickIdFor(frameId: WeaponFrameId, branch: WeaponFrameBranch, tier: 2 | 3 | 4 | 5): string {
  return `${frameId}-${branch}${tier}`;
}

export function getPick(frameId: WeaponFrameId, branch: WeaponFrameBranch, tier: 2 | 3 | 4 | 5): FramePick {
  return WEAPON_FRAMES[frameId].branches[branch][tier - 2];
}

// ------------------------------------------------------------------ State run
// CHI theo run — khong luu save. Player moi (startNewRun tao new Player)
// co runFrames moi: chi Luc Cu Lv.1. Draft them khung o phase 2.
export interface OwnedFrameState {
  frameId: WeaponFrameId;
  /** 1..5 — chi len khi chon pick (applyBranchPick), khong tu len theo XP. */
  level: number;
  /** Kill tich luy VOI SUNG DO (da nhan catch-up x2 khi duoi Lv.3). */
  xpKills: number;
  /** So quai that su ha bang sung do (khong nhan catch-up — dung de hien
   *  "da ha N con"; xpKills la XP, khong phai so kill). */
  kills: number;
  /** Id pick da chon, theo thu tu (vd ['LUC-A2', 'LUC-B3']). */
  picks: string[];
  /** So pick da chon moi nhanh. */
  branchCount: { A: number; B: number; C: number };
}

export interface RunFrameState {
  ownedFrames: OwnedFrameState[];
}

export function createOwnedFrame(frameId: WeaponFrameId): OwnedFrameState {
  return { frameId, level: 1, xpKills: 0, kills: 0, picks: [], branchCount: { A: 0, B: 0, C: 0 } };
}

/** Run moi: chi co Luc Cu (spec sim0 — draft them khung moi hoang hon). */
export function createInitialRunFrameState(): RunFrameState {
  return { ownedFrames: [createOwnedFrame('LUC')] };
}

export function ownedFrameIds(state: RunFrameState): WeaponFrameId[] {
  return state.ownedFrames.map((f) => f.frameId);
}

export function findOwnedFrame(state: RunFrameState, frameId: WeaponFrameId): OwnedFrameState | undefined {
  return state.ownedFrames.find((f) => f.frameId === frameId);
}

/** Sung co du XP de len cap ke tiep khong (level < 5 va xpKills >= nguong). */
export function canLevelUp(frame: OwnedFrameState): boolean {
  return frame.level < 5 && frame.xpKills >= xpForLevel(frame.level + 1);
}

/**
 * Cong kill XP cho 1 khung (tra ve state MOI, khong sua state cu).
 * Catch-up: sung duoi Lv.3 (xpKills < 50) nhan doi — sung draft muon khong
 * bi bo xo. Level KHONG tu tang o day; len cap chi qua applyBranchPick
 * (nguoi choi chon 1 trong 3 pick o tier do), nen xpKills vuot 2 nguong thi
 * canLevelUp van dung lien tiep cho den khi het luot len cap ton.
 */
export function addFrameKillXp(state: RunFrameState, frameId: WeaponFrameId, kills: number = 1): RunFrameState {
  if (kills <= 0) return state;
  const owned = findOwnedFrame(state, frameId);
  if (!owned) return state;
  const gain = owned.level < CATCH_UP_BELOW_LEVEL ? kills * CATCH_UP_MULT : kills;
  return {
    ownedFrames: state.ownedFrames.map((f) =>
      f.frameId === frameId ? { ...f, xpKills: f.xpKills + gain, kills: f.kills + kills } : f,
    ),
  };
}

/**
 * Chon 1 pick nhanh khi len cap: tra { state, pick } moi, hoac null neu
 * khong hop le (chua co khung / chua du XP / da Lv.5 / nhanh la).
 * Pick duoc ghi vao picks + branchCount; level +1.
 */
export function applyBranchPick(
  state: RunFrameState,
  frameId: WeaponFrameId,
  branch: WeaponFrameBranch,
): { state: RunFrameState; pick: FramePick } | null {
  const owned = findOwnedFrame(state, frameId);
  if (!owned || !canLevelUp(owned)) return null;
  if (branch !== 'A' && branch !== 'B' && branch !== 'C') return null;
  const nextLevel = owned.level + 1;
  const pick = getPick(frameId, branch, nextLevel as 2 | 3 | 4 | 5);
  const next: OwnedFrameState = {
    ...owned,
    level: nextLevel,
    picks: [...owned.picks, pick.id],
    branchCount: { ...owned.branchCount, [branch]: owned.branchCount[branch] + 1 },
  };
  return {
    state: { ownedFrames: state.ownedFrames.map((f) => (f.frameId === frameId ? next : f)) },
    pick,
  };
}

/**
 * Pool draft: CHI khung CHUA CO. Khung Hon chi xuat hien khi da mo bang Hon
 * (unlockedFrames) — khoa luat nay o day, phase 2 chi viec rut 3 la.
 */
export function draftPool(unlockedFrames: readonly WeaponFrameId[], owned: readonly WeaponFrameId[]): WeaponFrameId[] {
  const ownedSet = new Set<string>(owned);
  const unlockedSet = new Set<string>(unlockedFrames);
  return WEAPON_FRAME_IDS.filter((id) => {
    if (ownedSet.has(id)) return false;
    if (isSoulFrame(id) && !unlockedSet.has(id)) return false;
    return true;
  });
}

/** Rut n la khac nhau tu pool (mac dinh 3 la / draft) — tra ve tap con, khong sua pool. */
export function drawDraft(pool: readonly WeaponFrameId[], count: number = 3, rng: () => number = Math.random): WeaponFrameId[] {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.max(0, Math.min(count, shuffled.length)));
}
