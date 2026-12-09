// Sách kỹ năng 3D (đợt 4 — vòng lặp tính năng)
// — pure module, không THREE/DOM, để node-check được như exercise3d.ts.
//
// Theo LOGIC THẬT của Project Zomboid (B41/B42): mỗi kỹ năng có 5
// quyển sách theo cấp — Sơ cấp (Lv.1–2), Trung cấp (Lv.3–4), Nâng
// cao (Lv.5–6), Chuyên gia (Lv.7–8), Bậc thầy (Lv.9–10). Sách chỉ
// có tác dụng trong đúng khoảng cấp của nó: cấp thấp hơn thì chưa
// đọc được, cấp cao hơn thì sách hết tác dụng (vanilla: đọc sách
// vượt cấp không cho gì). Đọc sách tốn thời gian game, đọc dở thì
// giữ tiến độ (vanilla: sách có số trang, đọc từng buổi).
//
// Khác vanilla ở 1 điểm CÓ CHỦ Ý (theo brief đợt 4): vanilla cho
// hệ số nhân XP (x3/x5...) khi đọc xong, còn game này cho thẳng
// XP lớn khi đọc xong cuốn sách — vì game đã có hệ XP 80+60×cấp
// (survival3d) và không có hệ nhân XP nào để gắn vào. Lượng XP mỗi
// quyển = tổng chi phí lên cấp của đúng 2 cấp trong khoảng của nó,
// LÀM TRÒN LÊN số tròn (350/600/850/1100/650 — vd T2: 260+320 =
// 580 → 600): đọc từ đầu khoảng thì vừa đủ lên hết khoảng, thừa
// một ít. Sách đọc
// xong VẪN GIỮ trong túi (đọc lại không cho XP nữa — vanilla cũng
// vậy: sách đã đọc xong thì hết tác dụng).
//
// Đọc theo buổi: mỗi lần bấm Đọc trong túi [I] là 1 buổi 60 phút
// game (trait Đọc nhanh: 90 phút/buổi — nhanh hơn, không phải
// +XP như sách thường `skill_book` cũ). Buổi đọc cộng giờ game +
// tick y tế như buổi tập / nấu ăn. Không đọc được khi zombie
// trong 15 m (cùng gate tập thể dục — phải ngồi yên an toàn).
//
// Nguồn sách: kệ/bàn làm việc trong nhà (tủ sách), trường học
// (POI: tỉ lệ sách cao hơn, luôn là sách theo kỹ năng), thương
// nhân bán 1–2 quyển/ngày. Sách thường `skill_book` cũ vẫn giữ
// nguyên (đọc ngay +120 XP ngẫu nhiên, +200 nếu Đọc nhanh) —
// không đụng loot/balance cũ.
//
// Save: field optional `skillbooks` qua save registry S8, không
// bump v5; save cũ thiếu field thì bắt đầu từ 0 (chưa đọc gì).

import { registerSaveFragment, type SaveCtx } from './save3d';
import type { SkillKey } from './survival3d';

export const SKILLBOOKS3D = {
  /** zombie trong bán kính này thì không đọc được (m) — cùng gate tập thể dục */
  zombieSafeRadiusM: 15,
  /** phút game mỗi buổi đọc */
  sessionMinutes: 60,
  /** trait Đọc nhanh: mỗi buổi đọc được bấy nhiêu phút */
  fastReaderSessionMinutes: 90,
  /** tỉ lệ tier khi roll sách ngẫu nhiên (loot/thương nhân):
   *  T1 40 / T2 30 / T3 15 / T4 10 / T5 5 — sách cao cấp hiếm dần */
  tierWeights: [0.4, 0.3, 0.15, 0.1, 0.05],
  /** giá thương nhân theo tier (điểm barter — sách thường là 20) */
  traderValueByTier: [20, 30, 45, 65, 90],
} as const;

/** Tên ngắn của kỹ năng để đặt tên sách (survival3d dùng tên dài
 *  có dấu / — tên sách cần gọn để hiện trong túi). */
export const SKILLBOOK_SKILL_NAMES: Record<SkillKey, string> = {
  melee: 'Cận chiến',
  aiming: 'Bắn súng',
  crafting: 'Chế tạo',
  medical: 'Y tế',
  survival: 'Sinh tồn',
  mechanics: 'Cơ khí',
  strength: 'Sức mạnh',
  fitness: 'Thể lực',
  reloading: 'Nạp đạn',
  // Đợt 16 — 8 kỹ năng tách theo vanilla B41 (xem survival3d.ts).
  carpentry: 'Mộc',
  cooking: 'Nấu ăn',
  farming: 'Nông nghiệp',
  fishing: 'Câu cá',
  firstAid: 'Sơ cứu',
  sneaking: 'Lén lút',
  sprinting: 'Chạy nhanh',
  lightfooted: 'Bước nhẹ',
};

export interface SkillBookTier {
  tier: number;
  name: string;
  /** khoảng cấp sách có tác dụng (bao cả hai đầu) */
  minLevel: number;
  maxLevel: number;
  /** phút game cần đọc hết quyển */
  minutes: number;
  /** XP nhận khi đọc xong */
  xp: number;
}

/** 5 cấp sách vanilla — mỗi cấp phủ đúng 2 cấp kỹ năng. XP =
 *  tổng chi phí lên cấp của 2 cấp đó (xem survival3d
 *  xpForNextLevel = 80 + 60×cấp), làm tròn lên số tròn — vd T2:
 *  260 + 320 = 580 → 600. T5 chỉ còn 1 cấp để lên (Lv.9→10 =
 *  620 → 650). Đọc từ đầu khoảng luôn đủ lên hết khoảng. */
export const SKILLBOOK_TIERS: SkillBookTier[] = [
  { tier: 1, name: 'Sơ cấp', minLevel: 1, maxLevel: 2, minutes: 120, xp: 350 },
  { tier: 2, name: 'Trung cấp', minLevel: 3, maxLevel: 4, minutes: 180, xp: 600 },
  { tier: 3, name: 'Nâng cao', minLevel: 5, maxLevel: 6, minutes: 240, xp: 850 },
  { tier: 4, name: 'Chuyên gia', minLevel: 7, maxLevel: 8, minutes: 300, xp: 1100 },
  { tier: 5, name: 'Bậc thầy', minLevel: 9, maxLevel: 10, minutes: 360, xp: 650 },
];

export interface SkillBookDef {
  /** id item trong catalog main3d: book_<skill>_<tier> */
  id: string;
  skill: SkillKey;
  tier: number;
  name: string;
  /** phút game cần đọc hết quyển */
  minutes: number;
  /** XP nhận khi đọc xong */
  xp: number;
}

export const SKILL_ORDER: SkillKey[] = [
  'melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics', 'strength', 'fitness', 'reloading',
  // Đợt 16 — 8 kỹ năng mới thêm vào cuối (giữ nguyên thứ tự 9 cũ
  // để id sách cũ không đổi thứ tự trong SKILLBOOKS).
  'carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted',
];

/** 85 quyển: 17 kỹ năng × 5 cấp. */
export const SKILLBOOKS: SkillBookDef[] = SKILL_ORDER.flatMap((skill) =>
  SKILLBOOK_TIERS.map((t) => ({
    id: `book_${skill}_${t.tier}`,
    skill,
    tier: t.tier,
    name: `📖 Sách ${SKILLBOOK_SKILL_NAMES[skill]} (${t.name})`,
    minutes: t.minutes,
    xp: t.xp,
  })),
);

export function skillBookTier(tier: number): SkillBookTier {
  return SKILLBOOK_TIERS.find((t) => t.tier === tier)!;
}

/** Định nghĩa sách theo id item — null khi không phải sách theo
 *  kỹ năng (sách thường `skill_book` cũ không qua đây). */
export function skillBookDef(id: string): SkillBookDef | null {
  return SKILLBOOKS.find((b) => b.id === id) ?? null;
}

export function isSkillBookId(id: string): boolean {
  return skillBookDef(id) !== null;
}

/** Roll 1 quyển ngẫu nhiên: kỹ năng đều nhau 1/8, tier hiếm dần
 *  theo SKILLBOOKS3D.tierWeights (T1 40% → T5 5%). */
export function rollSkillBookId(rnd: () => number): string {
  const skill = SKILL_ORDER[Math.floor(rnd() * SKILL_ORDER.length)];
  const r = rnd();
  let acc = 0;
  let tier = 5;
  for (let i = 0; i < SKILLBOOKS3D.tierWeights.length; i++) {
    acc += SKILLBOOKS3D.tierWeights[i];
    if (r < acc) { tier = i + 1; break; }
  }
  return `book_${skill}_${tier}`;
}

/** Giá thương nhân của 1 quyển theo tier (sách thường là 20 —
 *  xem barter3d). Id lạ / không phải sách theo kỹ năng → 20. */
export function skillBookTraderValue(id: string): number {
  const def = skillBookDef(id);
  if (!def) return 20;
  return SKILLBOOKS3D.traderValueByTier[def.tier - 1];
}

// --- Trạng thái đọc + save (S8) -------------------------------------------

/** Trạng thái đọc sách (lưu save field `skillbooks`). */
export interface SkillBooksSave {
  /** phút đã đọc cho từng id sách (chỉ sách đang đọc dở — đọc
   *  xong thì xóa khỏi đây, ghi vào `read`) */
  progress: Record<string, number>;
  /** id sách đã đọc xong (đọc lại không cho XP nữa) */
  read: string[];
}

export function freshSkillBooks3d(): SkillBooksSave {
  return { progress: {}, read: [] };
}

/** Sách này đã đọc xong chưa. */
export function isBookRead(save: SkillBooksSave, id: string): boolean {
  return save.read.includes(id);
}

/** Nhãn tiến độ hiện trong túi [I] sau desc món ('' khi chưa đọc
 *  dở / đã đọc xong thì ghi rõ để khỏi bấm Đọc vô ích). */
export function skillBookProgressLabel(save: SkillBooksSave, id: string): string {
  const def = skillBookDef(id);
  if (!def) return '';
  if (isBookRead(save, id)) return 'Đã đọc xong';
  const p = save.progress[id] ?? 0;
  if (p <= 0) return '';
  return `Đã đọc ${p}/${def.minutes} phút`;
}

export interface SkillBooksPlayer {
  /** khoảng cách tới zombie sống gần nhất (m), Infinity nếu không có */
  nearestZombieDistM: number;
}

/** Lý do không đọc được (null = đọc được). Thứ tự kiểm: zombie
 *  → đã đọc xong → chưa đủ cấp → đã quá cấp (wording pin ở check). */
export function readingBlocker(
  def: SkillBookDef,
  level: number,
  save: SkillBooksSave,
  p: SkillBooksPlayer,
): string | null {
  if (p.nearestZombieDistM < SKILLBOOKS3D.zombieSafeRadiusM) return 'Có zombie gần đây — không đọc được!';
  if (isBookRead(save, def.id)) return 'Đã đọc xong cuốn này rồi — đọc lại không cho XP!';
  const tier = skillBookTier(def.tier);
  if (level < tier.minLevel) return `Cần ${SKILLBOOK_SKILL_NAMES[def.skill]} Lv.${tier.minLevel} mới đọc được cuốn này!`;
  if (level > tier.maxLevel) return `Đã quá cấp của cuốn này rồi — cần sách cấp cao hơn!`;
  return null;
}

export interface ReadingSessionResult {
  /** phút game buổi đọc tốn (60, hoặc 90 nếu Đọc nhanh) */
  minutes: number;
  /** tiến độ trước / sau buổi đọc */
  progressBefore: number;
  progressAfter: number;
  /** true = đọc xong cuốn này trong buổi này */
  completed: boolean;
  /** XP nhận nếu xong, 0 nếu chưa xong */
  xp: number;
}

/** Áp 1 buổi đọc: cộng tiến độ (kẹp đúng số phút cần), xong thì
 *  ghi vào `read` + xóa tiến độ dở. Không kiểm gate ở đây —
 *  main3d gọi readingBlocker trước. Trả kết quả để main3d cộng
 *  giờ + tick y tế + addXp khi xong. */
export function applyReadingSession(
  save: SkillBooksSave,
  def: SkillBookDef,
  fastReader: boolean,
): ReadingSessionResult {
  const minutes = fastReader ? SKILLBOOKS3D.fastReaderSessionMinutes : SKILLBOOKS3D.sessionMinutes;
  const progressBefore = Math.max(0, Math.floor(save.progress[def.id] ?? 0));
  const progressAfter = Math.min(def.minutes, progressBefore + minutes);
  const completed = progressAfter >= def.minutes;
  if (completed) {
    delete save.progress[def.id];
    if (!save.read.includes(def.id)) save.read.push(def.id);
    return { minutes, progressBefore, progressAfter, completed: true, xp: def.xp };
  }
  save.progress[def.id] = progressAfter;
  return { minutes, progressBefore, progressAfter, completed: false, xp: 0 };
}

// --- Save fragment (S8) -----------------------------------------------------

export function serializeSkillBooksSave(save: SkillBooksSave): SkillBooksSave {
  return {
    progress: { ...save.progress },
    read: [...save.read],
  };
}

/** Parse field `skillbooks` của save cũ/mới: số kẹp trong khoảng,
 *  id lạ bỏ qua; save cũ thiếu field thì bắt đầu từ 0 (chưa đọc
 *  quyển nào). */
export function parseSkillBooksSave(value: unknown): SkillBooksSave {
  const fresh = freshSkillBooks3d();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const v = value as Partial<SkillBooksSave>;
  if (v.progress && typeof v.progress === 'object' && !Array.isArray(v.progress)) {
    for (const [id, p] of Object.entries(v.progress)) {
      if (!skillBookDef(id)) continue;
      const n = typeof p === 'number' && Number.isFinite(p) ? Math.floor(p) : 0;
      if (n > 0) fresh.progress[id] = Math.min(n, skillBookDef(id)!.minutes);
    }
  }
  if (Array.isArray(v.read)) {
    for (const id of v.read) {
      if (typeof id === 'string' && skillBookDef(id) && !fresh.read.includes(id)) fresh.read.push(id);
    }
  }
  return fresh;
}

export interface SkillBooksSaveHost {
  skillbooks(): SkillBooksSave;
  setSkillBooks(s: SkillBooksSave): void;
}

export function registerSkillBooksSave(): void {
  registerSaveFragment({
    id: 'skillbooks', keys: ['skillbooks'], phase: 'main',
    save: (ctx: SaveCtx) => ({ skillbooks: serializeSkillBooksSave(ctx.skillbooks!.skillbooks()) }),
    restore: (data, ctx) => {
      const h = ctx.skillbooks!;
      h.setSkillBooks(parseSkillBooksSave(data.skillbooks));
    },
  });
}
