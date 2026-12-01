// Cấp độ & thuộc tính (EXP người chơi, H6 — theo run, mọi chế độ): kills,
// nights and rescues give experience; every level brings 3 points to put into
// one of twelve attributes, each nudging a different part of how you play.
// Game reads the totals through the getters; nothing here touches the world.

export type Attr = 'THE' | 'BEN' | 'NHANH' | 'MANH' | 'NGAM' | 'LANH' | 'HIEM' | 'HUT' | 'GAN' | 'HOI' | 'SONG' | 'LOC';

export const ATTRS: { key: Attr; name: string; per: string; max: number }[] = [
  { key: 'THE', name: 'Thể lực', per: '+12 máu tối đa', max: 20 },
  { key: 'BEN', name: 'Sức bền', per: '+10 áo tơi tối đa, bụng đói chậm 4%', max: 15 },
  { key: 'NHANH', name: 'Nhanh nhẹn', per: '+3% tốc chạy, lướt hồi nhanh 4%', max: 15 },
  { key: 'MANH', name: 'Sức mạnh', per: '+5% sát thương súng, +10% dao rựa', max: 20 },
  { key: 'NGAM', name: 'Tay ngắm', per: '−6% độ tản, nở tâm chậm hơn', max: 10 },
  { key: 'LANH', name: 'Lanh tay', per: '+6% tốc thay đạn, +3% tốc bắn', max: 15 },
  { key: 'HIEM', name: 'Hiểm', per: '+3% chí mạng, +8% sát thương chí mạng', max: 15 },
  { key: 'HUT', name: 'Khát máu', per: 'Hạ một con hồi 1 máu', max: 10 },
  { key: 'GAN', name: 'Gan dạ', per: 'Nỗi sợ lên chậm 7%', max: 10 },
  { key: 'HOI', name: 'Hồi sức', per: 'Tự hồi 0.2 máu mỗi giây', max: 10 },
  { key: 'SONG', name: 'Sông nước', per: '+5% tốc lội nước, ma da nắm ngắn hơn', max: 8 },
  { key: 'LOC', name: 'Lộc', per: '+6% tiền nhặt được', max: 15 },
];

export type SkillId = 'HO_XUNG' | 'LUOT_SONG' | 'MUA_LUA' | 'DAM_DAT' | 'THUOC_NAM' | 'BUA_DINH' | 'DAN_NOI' | 'PHAN_DON' | 'NE_DON';
export interface SkillDef {
  name: string;
  active: boolean;
  /** cooldown at rank 1 (seconds); each rank after cuts 15% */
  cd: number;
  desc: (rank: number) => string;
}
export const SKILL_MAX = 3;
export const SKILLS: Record<SkillId, SkillDef> = {
  HO_XUNG: { name: 'Hô xung trận', active: true, cd: 32, desc: (r) => `Hét một tiếng: ${4 + r * 2} giây súng mạnh hơn ${20 + r * 10}%, bắn nhanh hơn ${10 + r * 5}%, hết sợ.` },
  LUOT_SONG: { name: 'Lướt sóng', active: true, cd: 20, desc: (r) => `Nạp đầy lượt lướt, không ai chạm được mình ${(0.8 + r * 0.4).toFixed(1)} giây.` },
  MUA_LUA: { name: 'Mưa lửa', active: true, cd: 36, desc: (r) => `Rải dầu cháy xuống chỗ con trỏ: ${50 + r * 30} sát thương, đốt cả vùng.` },
  DAM_DAT: { name: 'Dậm đất', active: true, cd: 24, desc: (r) => `Dậm mạnh xuống đất: ${50 + r * 25} sát thương quanh mình, choáng ${1 + r * 0.5} giây.` },
  THUOC_NAM: { name: 'Thuốc nam bí truyền', active: true, cd: 45, desc: (r) => `Hồi ${25 + r * 15}% máu trong 5 giây.` },
  BUA_DINH: { name: 'Bùa định thân', active: true, cd: 42, desc: (r) => `Dán bùa: mọi Người Chìm quanh mình đứng im ${1.5 + r} giây.` },
  DAN_NOI: { name: 'Đạn nối', active: false, cd: 0, desc: (r) => `${r * 10}% phát bắn không tốn đạn.` },
  PHAN_DON: { name: 'Uống máu', active: false, cd: 0, desc: (r) => `Mỗi nhát cận chiến trúng hồi ${r * 8}% sát thương gây ra.` },
  NE_DON: { name: 'Né đòn', active: false, cd: 0, desc: (r) => `${r * 7}% né hẳn một đòn đánh.` },
};
export const SKILL_ORDER = Object.keys(SKILLS) as SkillId[];
export const SKILL_KEYS = ['J', 'K', 'L'];

export class Character {
  level = 1;
  xp = 0;
  points = 0;
  skillPoints = 1;
  skills: Partial<Record<SkillId, number>> = {};
  /** the active skills in the order they were learned: bound to J, K, L */
  slots: SkillId[] = [];
  cds: Partial<Record<SkillId, number>> = {};
  attrs: Record<Attr, number> = { THE: 0, BEN: 0, NHANH: 0, MANH: 0, NGAM: 0, LANH: 0, HIEM: 0, HUT: 0, GAN: 0, HOI: 0, SONG: 0, LOC: 0 };

  /** H6: duong cong EXP moi — need(L) = 150 + 75*(L-1): L1->2: 150, L5->6: 450,
   *  tich luy toi cap 6: 1500 EXP (uoc tinh ~cap 6/run, kiem chung bang sim o H6).
   *  A#3: tu cap 21 tro di cong them bac thang 30*k(k+1)/2 (k = L-20) — kill/dem
   *  o vo tan tang theo cap so nhan trong khi need tuyen tinh thi cap ~55 dem 20
   *  la max het thuoc tinh (163 diem) + ky nang (27 diem). Cap <= 20 giu nguyen
   *  de khong doi can bang run 3 dem (H6/sim_hud_exp). need(30)=3675, need(55)=22050. */
  get need() {
    const base = 150 + (this.level - 1) * 75;
    if (this.level <= 20) return base;
    const k = this.level - 20;
    return base + 30 * (k * (k + 1)) / 2;
  }

  /** Returns how many levels were gained */
  gain(n: number): number {
    this.xp += n;
    let up = 0;
    while (this.xp >= this.need) {
      this.xp -= this.need;
      this.level++;
      this.points += 3;
      if (this.level % 2 === 0) this.skillPoints++;
      up++;
    }
    return up;
  }

  canRaise(k: Attr) {
    return this.points > 0 && this.attrs[k] < ATTRS.find((a) => a.key === k)!.max;
  }

  raise(k: Attr): boolean {
    if (!this.canRaise(k)) return false;
    this.points--;
    this.attrs[k]++;
    return true;
  }

  rank(k: SkillId) {
    return this.skills[k] ?? 0;
  }

  canLearn(k: SkillId) {
    const d = SKILLS[k];
    if (this.skillPoints <= 0 || this.rank(k) >= SKILL_MAX) return false;
    return !(d.active && !this.rank(k) && this.slots.length >= SKILL_KEYS.length);
  }

  learn(k: SkillId): boolean {
    if (!this.canLearn(k)) return false;
    this.skillPoints--;
    if (!this.rank(k) && SKILLS[k].active) this.slots.push(k);
    this.skills[k] = this.rank(k) + 1;
    return true;
  }

  cooldownOf(k: SkillId) {
    return SKILLS[k].cd * Math.pow(0.85, this.rank(k) - 1);
  }
}
