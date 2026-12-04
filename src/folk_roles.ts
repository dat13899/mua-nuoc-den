// GĐ3 — Dan lang co vai tro: logic thuan (khong cham DOM/canvas/game) de check
// Node import duoc. Game (game.ts) goi cac ham nay; moi so theo ke hoach muc 2.2,
// tru cho ghi ro la giu thang cu cua game (thap co dan gac).
import type { VillageFolk, VillageStructure, VillagerRole } from './types';
import { TOWER_STATS, towerLevelStats } from './tower_stats';

/** Ten hien thi + mo ta 1 dong cua 5 vai tro (cho bang dan lang phim I). */
export const FOLK_ROLE_NAMES: Record<VillagerRole, string> = {
  CANH_GAC: 'Canh gác',
  NONG_DAN: 'Nông dân',
  THO: 'Thợ',
  BUON_BAN: 'Buôn bán',
  DAN_THUONG: 'Dân thường',
};

export const FOLK_ROLE_DESCS: Record<VillagerRole, string> = {
  CANH_GAC: 'Đứng tháp canh, bắn Người Chìm trong tầm xa',
  NONG_DAN: 'Trồng ở vườn/ruộng, mỗi sáng cho rau củ vào kho làng',
  THO: 'Sửa công trình vĩnh viễn hỏng, càng lên cấp sửa càng nhanh, tốn gỗ',
  BUON_BAN: 'Đứng sạp chợ, mỗi sáng bán đồ cho dân, đem tiền về',
  DAN_THUONG: 'Không giao việc, đi lại tán gẫu như cũ',
};

/** Ten dan lang: dinh danh theo id (on dinh qua cac lan choi). */
const FOLK_NAMES = [
  'Anh Sáu', 'Cô Ba', 'Bác Tám', 'Chị Tư', 'Ông Ba', 'Bà Hai', 'Chú Bảy', 'Dì Út',
  'Anh Hai', 'Cô Năm', 'Bác Chín', 'Chị Sáu', 'Ông Bảy', 'Bà Tư', 'Chú Năm', 'Dì Ba',
  'Anh Tư', 'Cô Tám', 'Bác Hai', 'Chị Bảy',
];
export function folkName(id: number): string {
  const base = FOLK_NAMES[((id - 1) % FOLK_NAMES.length + FOLK_NAMES.length) % FOLK_NAMES.length];
  const round = Math.floor((id - 1) / FOLK_NAMES.length);
  return round > 0 ? `${base} ${round + 1}` : base;
}

/** Dan so toi da = 6 + 2×(cap lang) + 2×(so Nha dan da xay) — ke hoach muc 2.2. */
export function folkCap(villageLevel: number, nhaDanCount: number): number {
  return 6 + 2 * Math.max(1, villageLevel) + 2 * Math.max(0, nhaDanCount);
}

/** Kinh nghiem len cap dan: cap 2 can 6, cap 3 can 18 (tich luy). */
export const FOLK_XP_LEVEL_2 = 6;
export const FOLK_XP_LEVEL_3 = 18;
export const FOLK_MAX_XP = 1000;
export function folkLevelForXp(xp: number): number {
  if (xp >= FOLK_XP_LEVEL_3) return 3;
  if (xp >= FOLK_XP_LEVEL_2) return 2;
  return 1;
}

/** Cong kinh nghiem, tra ve ban sao + co len cap khong (khong doi object goc). */
export function applyFolkXp(folk: VillageFolk, amount: number): { folk: VillageFolk; leveledUp: boolean } {
  const xp = Math.max(0, Math.min(FOLK_MAX_XP, (folk.xp ?? 0) + amount));
  const next = { ...folk, xp, level: folkLevelForXp(xp) };
  return { folk: next, leveledUp: next.level > folk.level };
}

/**
 * Thap co dan gac — audit 2.2: lay thap trong lam nen, dan gac cong them theo cap
 * (dmg +15%/cap, tam +20/cap), khong thay the bang bo so thap hon nua. Thang cu
 * (330 tam, 2.4/s, 55 dmg = 132 DPS) yeu hon ca thap trong (430 tam, 7.0/s,
 * 24 dmg = 168 DPS) nen giao dan gac len thap lai lam thap yeu di — da bo.
 */
// Audit 10.7: 2 bang nay la 1 — deu tro ve TOWER_STATS (src/tower_stats.ts).
// Giu ten export cu de game.ts/check khong phai doi.
export const GUARD_TOWER_BASE = TOWER_STATS.guardBase;
/** Thap khong co dan gac: tu ban nhu cu (addTurret mac dinh). */
export const TURRET_UNMANNED_BASE = TOWER_STATS.unmanned;
export function guardStats(level: number, towerLevel: number = 1): { range: number; fireRate: number; damage: number } {
  const lv = Math.max(1, Math.min(3, level));
  // Y tuong 10: nen thap lay theo cap thap (cap 1 = nen cu), dan gac cong
  // them tren nen do — giao dan len thap cap cao khong bao gio lam thap yeu di.
  const base = towerLevelStats(towerLevel);
  return {
    range: base.range + 20 * (lv - 1),
    fireRate: base.fireRate,
    damage: base.damage * (1 + 0.15 * (lv - 1)),
  };
}
/**
 * Co vu (don ca tai tu / hat boi / mung lan): dan quan ban manh hon — x1.3 sat
 * thuong, x1.15 toc ban tren nen guardStats(cap). Goi lai nhieu lan trong 1 dem
 * cung khong cong don (tinh lai tu nen moi lan).
 */
export function guardCheerStats(level: number, towerLevel: number = 1): { range: number; fireRate: number; damage: number } {
  const base = guardStats(level, towerLevel);
  return { range: base.range, fireRate: base.fireRate * 1.15, damage: base.damage * 1.3 };
}

/** Nong dan: moi sang cho vao kho lang (RAU/CU tang theo cap). */
export function farmerYield(level: number): { id: string; n: number }[] {
  const lv = Math.max(1, Math.min(3, level));
  return [
    { id: 'RAU', n: 2 + lv },
    { id: 'CU', n: 1 + lv },
  ];
}

/** Tho: toc do sua HP/giay theo cap; 1 go cho moi 25 HP sua. */
export function builderRepairRate(level: number): number {
  return 5 + 2 * (Math.max(1, Math.min(3, level)) - 1);
}
export const BUILDER_WOOD_PER_HP = 25;

/** Buon ban: $ moi sang theo cap. */
export function vendorIncome(level: number): number {
  return 10 * Math.max(1, Math.min(3, level));
}

/** Suc chua kho lang: 20 mac dinh + 50 moi Kho da xay. */
export function storedCapacity(khoCount: number): number {
  return 20 + 50 * Math.max(0, khoCount);
}

/** Gia tri $ cua 1 dan (cong vao tong gia tri tinh cap lang, ke hoach muc 2.1). */
export const FOLK_VALUE = 25;


/** Thap canh con trong (chua co dan gac dung chan), uu tien THAP truoc CHOI. */
export function availableGuardPosts(structures: VillageStructure[], folk: VillageFolk[]): VillageStructure[] {
  const taken = new Set(folk.filter((f) => f.role === 'CANH_GAC' && f.postId != null).map((f) => f.postId));
  const posts = structures.filter((s) => s.kind === 'THAP_CANH' && s.hp > 0 && !taken.has(s.id));
  posts.sort((a, b) => (a.build === 'THAP' ? 0 : 1) - (b.build === 'THAP' ? 0 : 1));
  return posts;
}

/** Vuon lang con trong (chua co nong dan dung chan). */
export function availableGardenPosts(structures: VillageStructure[], folk: VillageFolk[]): VillageStructure[] {
  const taken = new Set(folk.filter((f) => f.role === 'NONG_DAN' && f.postId != null).map((f) => f.postId));
  return structures.filter((s) => s.kind === 'VUON_LANG' && s.hp > 0 && !taken.has(s.id));
}

