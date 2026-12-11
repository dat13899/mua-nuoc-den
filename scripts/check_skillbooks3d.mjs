// Sách kỹ năng 3D check: đọc sách tăng XP kiểu Project Zomboid
// (skillbooks3d.ts) — 17 kỹ năng × 5 cấp sách (Sơ cấp Lv.1–2 →
// Bậc thầy Lv.9–10), mỗi quyển đọc theo buổi 60 phút game (Đọc
// nhanh 90 phút), đọc xong cho XP lớn đúng kỹ năng đó (350/600/
// 850/1100/650 — tổng chi phí lên cấp của 2 cấp trong khoảng, làm
// tròn lên số tròn); sách chỉ có tác dụng trong đúng khoảng cấp
// của nó (thấp hơn chưa đọc được, cao hơn hết tác dụng); đọc dở
// giữ tiến độ, đọc xong giữ sách (đọc lại không cho XP); không
// đọc được khi zombie <15 m. Nguồn: kệ/bàn nhà dân (nhánh sách
// 30%, trong đó 60% sách theo kỹ năng), trường học (nhánh sách
// 55%, luôn sách theo kỹ năng), thương nhân 1–2 quyển/ngày, giá
// theo cấp 20/30/45/65/90. Save field `skillbooks` optional,
// không bump v5. Sách thường `skill_book` cũ giữ nguyên (đọc ngay
// +120 XP ngẫu nhiên, +200 nếu Đọc nhanh).
// Runtime test qua esbuild bundle (pattern check_exercise3d.mjs)
// + static wiring asserts trên main3d.ts / loot3d / trader3d.
// Fail-on-old: FAILS on master 113dd81 (no skillbooks3d.ts).
// Run: node scripts/check_skillbooks3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const out = join(tmpdir(), 'check-skillbooks3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-skillbooks3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const src = readFileSync('src/renderer3d/skillbooks3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

/** RNG xác định cho test tỉ lệ (mulberry32 — cùng seed với iso.ts). */
const seeded = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('skillbooks3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('skillbooks3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('skillbooks3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('skillbooks3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('skillbooks3d: exports defs + roll + gate + session + save',
  src.includes('export function skillBookDef') && src.includes('export function rollSkillBookId')
  && src.includes('export function readingBlocker') && src.includes('export function applyReadingSession')
  && src.includes('export function registerSkillBooksSave') && src.includes('export function skillBookTraderValue')
  && src.includes('export function skillBookProgressLabel'), '');

// --- 1. Định nghĩa: 17 kỹ năng × 5 cấp = 85 sách --------------------------
{
  check('defs: 85 sách (17 kỹ năng × 5 cấp)', m.SKILLBOOKS.length === 85, String(m.SKILLBOOKS.length));
  const ids = new Set(m.SKILLBOOKS.map((b) => b.id));
  check('defs: id duy nhất, dạng book_<skill>_<tier>', ids.size === 85
    && m.SKILLBOOKS.every((b) => /^book_(melee|aiming|crafting|medical|survival|mechanics|strength|fitness|reloading|carpentry|cooking|farming|fishing|firstAid|sneaking|sprinting|lightfooted)_[1-5]$/.test(b.id)), '');
  const skills = new Set(m.SKILLBOOKS.map((b) => b.skill));
  check('defs: đủ 17 kỹ năng, mỗi kỹ năng 5 cấp', skills.size === 17
    && [...skills].every((s) => m.SKILLBOOKS.filter((b) => b.skill === s).length === 5), [...skills].join());
  check('defs: tên sách có cấp vanilla (Sơ cấp → Bậc thầy)',
    m.skillBookDef('book_crafting_1').name.includes('Sơ cấp') && m.skillBookDef('book_crafting_5').name.includes('Bậc thầy'), '');
  check('defs: skillBookDef id lạ -> null, isSkillBookId phân biệt sách thường',
    m.skillBookDef('skill_book') === null && m.skillBookDef('nope') === null
    && m.isSkillBookId('book_melee_1') && !m.isSkillBookId('skill_book'), '');
  // XP mỗi cấp = tổng chi phí lên cấp của 2 cấp trong khoảng, làm
  // tròn lên số tròn — đọc từ đầu khoảng luôn đủ lên hết khoảng.
  const expected = [350, 600, 850, 1100, 650];
  check('tiers: 5 cấp, phút 120→360, XP 350/600/850/1100/650',
    m.SKILLBOOK_TIERS.length === 5
    && m.SKILLBOOK_TIERS.every((t, i) => t.minutes === 120 + i * 60 && t.xp === expected[i]
      && t.minLevel === 1 + i * 2 && t.maxLevel === 2 + i * 2), JSON.stringify(m.SKILLBOOK_TIERS)),
  check('tiers: XP mỗi cấp >= tổng chi phí 2 cấp trong khoảng',
    m.SKILLBOOK_TIERS.every((t) => {
      const cost = m.xpForNextLevel(t.minLevel) + (t.tier < 5 ? m.xpForNextLevel(t.minLevel + 1) : 0);
      return t.xp >= cost;
    }), '');
  check('tiers: T1 350 XP đúng = 140 + 200 + 10 thừa (autotest Lv.1→Lv.3 thừa 10)',
    m.xpForNextLevel(1) === 140 && m.xpForNextLevel(2) === 200
    && m.SKILLBOOK_TIERS[0].xp - (140 + 200) === 10, '');
  check('tiers: skillBookTier(3) = Nâng cao Lv.5–6, 240 phút, 850 XP',
    m.skillBookTier(3).name === 'Nâng cao' && m.skillBookTier(3).minLevel === 5
    && m.skillBookTier(3).maxLevel === 6 && m.skillBookTier(3).minutes === 240 && m.skillBookTier(3).xp === 850, '');
}

// --- 2. Roll sách ngẫu nhiên: kỹ năng đều, cấp hiếm dần ------------------
{
  const rnd = seeded(12345);
  const n = 20000;
  const tierCount = [0, 0, 0, 0, 0];
  const skillCount = {};
  for (let i = 0; i < n; i++) {
    const id = m.rollSkillBookId(rnd);
    const def = m.skillBookDef(id);
    tierCount[def.tier - 1]++;
    skillCount[def.skill] = (skillCount[def.skill] ?? 0) + 1;
  }
  const pct = tierCount.map((c) => c / n);
  check('roll: tier T1~40 / T2~30 / T3~15 / T4~10 / T5~5%',
    Math.abs(pct[0] - 0.4) < 0.02 && Math.abs(pct[1] - 0.3) < 0.02 && Math.abs(pct[2] - 0.15) < 0.015
    && Math.abs(pct[3] - 0.1) < 0.015 && Math.abs(pct[4] - 0.05) < 0.01, pct.map((p) => p.toFixed(3)).join('/'));
  check('roll: 17 kỹ năng đều nhau ~5,9% mỗi kỹ năng',
    Object.values(skillCount).every((c) => Math.abs(c / n - 1 / 17) < 0.015),
    Object.values(skillCount).map((c) => (c / n).toFixed(3)).join('/'));
  check('roll: giá thương nhân theo cấp 20/30/45/65/90',
    m.skillBookTraderValue('book_melee_1') === 20 && m.skillBookTraderValue('book_melee_2') === 30
    && m.skillBookTraderValue('book_melee_3') === 45 && m.skillBookTraderValue('book_melee_4') === 65
    && m.skillBookTraderValue('book_melee_5') === 90 && m.skillBookTraderValue('skill_book') === 20, '');
}

// --- 3. Gate đọc: zombie → đã đọc → cấp ----------------------------------
{
  const def = m.skillBookDef('book_crafting_3'); // Nâng cao, Lv.5–6
  const save = m.freshSkillBooks3d();
  const p = (nearestZombieDistM) => ({ nearestZombieDistM });
  check('gate: khỏe + đủ cấp thì đọc được', m.readingBlocker(def, 5, save, p(Infinity)) === null, '');
  check('gate: zombie 14m chặn, 15m đúng biên thì được',
    m.readingBlocker(def, 5, save, p(14)) !== null && m.readingBlocker(def, 5, save, p(15)) === null, '');
  check('gate: zombie được kiểm trước cấp (zombie 5m + Lv.1 vẫn báo zombie)',
    (m.readingBlocker(def, 1, save, p(5)) ?? '').includes('zombie'), '');
  check('gate: Lv.4 chưa đủ (cần Lv.5), Lv.5 đúng biên dưới được',
    (m.readingBlocker(def, 4, save, p(Infinity)) ?? '').includes('Lv.5')
    && m.readingBlocker(def, 5, save, p(Infinity)) === null, '');
  check('gate: Lv.6 đúng biên trên được, Lv.7 quá cấp chặn',
    m.readingBlocker(def, 6, save, p(Infinity)) === null
    && (m.readingBlocker(def, 7, save, p(Infinity)) ?? '').includes('quá cấp'), '');
  const readSave = { progress: {}, read: ['book_crafting_3'] };
  check('gate: đã đọc xong thì chặn (đọc lại không cho XP)',
    (m.readingBlocker(def, 5, readSave, p(Infinity)) ?? '').includes('Đã đọc xong'), '');
}

// --- 4. Buổi đọc: tiến độ, xong, XP, giữ sách -----------------------------
{
  const def = m.skillBookDef('book_melee_1'); // Sơ cấp, 120 phút, 350 XP
  const save = m.freshSkillBooks3d();
  const r1 = m.applyReadingSession(save, def, false);
  check('session: buổi thường 60 phút, tiến độ 0→60, chưa xong, chưa XP',
    r1.minutes === 60 && r1.progressBefore === 0 && r1.progressAfter === 60 && !r1.completed && r1.xp === 0, JSON.stringify(r1));
  check('session: tiến độ dở lưu lại trong save', save.progress.book_melee_1 === 60 && !m.isBookRead(save, 'book_melee_1'), JSON.stringify(save));
  check('label: đang đọc dở hiện 60/120 phút',
    m.skillBookProgressLabel(save, 'book_melee_1') === 'Đã đọc 60/120 phút', m.skillBookProgressLabel(save, 'book_melee_1'));
  const r2 = m.applyReadingSession(save, def, false);
  check('session: buổi 2 xong (60→120), +350 XP, xóa tiến độ dở, ghi đã đọc',
    r2.completed && r2.xp === 350 && r2.progressAfter === 120
    && save.progress.book_melee_1 === undefined && m.isBookRead(save, 'book_melee_1'), JSON.stringify(save));
  check('label: đọc xong hiện Đã đọc xong', m.skillBookProgressLabel(save, 'book_melee_1') === 'Đã đọc xong', '');
  // Đọc nhanh: 90 phút/buổi — sách T1 xong trong 2 buổi (90+30 kẹp).
  const save2 = m.freshSkillBooks3d();
  const f1 = m.applyReadingSession(save2, def, true);
  const f2 = m.applyReadingSession(save2, def, true);
  check('session: Đọc nhanh 90 phút/buổi, buổi 2 kẹp 120 phút rồi xong',
    f1.minutes === 90 && f1.progressAfter === 90 && !f1.completed
    && f2.progressBefore === 90 && f2.progressAfter === 120 && f2.completed && f2.xp === 350, JSON.stringify([f1, f2]));
  // XP thật qua hệ có sẵn: 350 XP từ Lv.1 0 XP → Lv.3 còn 10 XP.
  const ds = m.createDeepSurvival();
  m.grantSkillXp(ds, 'melee', 350);
  check('session: +350 XP Cận chiến Lv.1 → Lv.3 còn 10 XP (140+200)',
    ds.skills.melee.level === 3 && ds.skills.melee.xp === 10, `${ds.skills.melee.level}/${ds.skills.melee.xp}`);
  // Sách T5: 360 phút = 6 buổi thường (60×6), 4 buổi Đọc nhanh.
  const def5 = m.skillBookDef('book_mechanics_5');
  const save3 = m.freshSkillBooks3d();
  let done = false;
  for (let i = 0; i < 5; i++) done = m.applyReadingSession(save3, def5, false).completed;
  check('session: sách Bậc thầy 360 phút — 5 buổi chưa xong', !done && save3.progress.book_mechanics_5 === 300, JSON.stringify(save3));
  const last = m.applyReadingSession(save3, def5, false);
  check('session: buổi 6 xong, +650 XP', last.completed && last.xp === 650, JSON.stringify(last));
}

// --- 5. Save round-trip -----------------------------------------------------
{
  const s = { progress: { book_melee_1: 60, book_crafting_3: 240 }, read: ['book_aiming_2'] };
  const back = m.parseSkillBooksSave(m.serializeSkillBooksSave(s));
  check('save: round-trip giữ nguyên', JSON.stringify(back) === JSON.stringify(s), JSON.stringify(back));
  check('save: thiếu field -> bắt đầu từ 0', JSON.stringify(m.parseSkillBooksSave(undefined)) === JSON.stringify(m.freshSkillBooks3d()), '');
  check('save: null -> bắt đầu từ 0', JSON.stringify(m.parseSkillBooksSave(null)) === JSON.stringify(m.freshSkillBooks3d()), '');
  const clamped = m.parseSkillBooksSave({
    progress: { book_melee_1: 999, book_nope: 50, book_aiming_1: -5 },
    read: ['book_melee_1', 'book_melee_1', 'book_nope', 42],
  });
  check('save: kẹp tiến độ quá 120, bỏ id lạ, bỏ tiến độ âm, dedupe đã đọc',
    clamped.progress.book_melee_1 === 120 && clamped.progress.book_nope === undefined
    && clamped.progress.book_aiming_1 === undefined
    && clamped.read.length === 1 && clamped.read[0] === 'book_melee_1', JSON.stringify(clamped));
  m.registerSkillBooksSave();
  const s2 = { progress: {}, read: ['book_melee_1'] };
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 15000,
    skillbooks: { skillbooks: () => s2, setSkillBooks: () => {} },
  });
  check('save: assemble có key skillbooks', assembled.skillbooks !== undefined
    && assembled.skillbooks.read[0] === 'book_melee_1', JSON.stringify(assembled.skillbooks));
  let restored = null;
  m.restoreSave({ skillbooks: { progress: { book_crafting_2: 90 }, read: ['book_melee_1'] } }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 15000,
    skillbooks: { skillbooks: () => s2, setSkillBooks: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại tiến độ + đã đọc', restored !== null
    && restored.progress.book_crafting_2 === 90 && restored.read[0] === 'book_melee_1', JSON.stringify(restored));
  check('save: fragment skillbooks đăng ký (id + key)',
    m.saveFragmentIds().includes('skillbooks') && m.saveFragmentKeys().includes('skillbooks'), '');
}

// --- 6. Loot: kệ/bàn nhà dân + trường học ----------------------------------
{
  // Kệ/bàn: nhánh sách 30% (cloth 40 / plank 30 / sách 30), trong
  // đó 60% là sách theo kỹ năng → sách theo kỹ năng ≈ 18% số tủ.
  // Sách thường còn ra thêm từ roll chung hit(0.25) của mọi tủ
  // (loot3d:233, có sẵn từ trước) nên chỉ đo sách THEO KỸ NĂNG
  // để pin đúng nhánh kệ (roll chung không bao giờ ra book_*).
  const rnd = seeded(777);
  const n = 20000;
  let tiered = 0;
  for (let i = 0; i < n; i++) {
    const stacks = m.rollContainerLoot('shelf', false, rnd, 1, 1, true, '');
    if (stacks.some((s) => s.id.startsWith('book_'))) tiered++;
  }
  check('loot: kệ nhà dân — sách theo kỹ năng ~18% số tủ (nhánh sách 30% × 60%)',
    Math.abs(tiered / n - 0.18) < 0.015, `theo kỹ năng ${tiered}/${n}`);
  // Trường học: nhánh sách 55%, LUÔN là sách theo kỹ năng → sách
  // theo kỹ năng ≈ 55% số tủ. Sách thường ở trường chỉ ra từ roll
  // chung hit(0.25) của mọi tủ (loot3d:233) → ≈ 25% số tủ.
  const rnd2 = seeded(777);
  let tiered2 = 0, generic2 = 0;
  for (let i = 0; i < n; i++) {
    const stacks = m.rollContainerLoot('shelf', false, rnd2, 1, 1, true, 'school');
    if (stacks.some((s) => s.id.startsWith('book_'))) tiered2++;
    if (stacks.some((s) => s.id === 'skill_book')) generic2++;
  }
  check('loot: kệ trường học — sách theo kỹ năng ~55% số tủ, sách thường ~25% (roll chung, không đổi)',
    Math.abs(tiered2 / n - 0.55) < 0.02 && Math.abs(generic2 / n - 0.25) < 0.02,
    `theo kỹ năng ${tiered2}/${n}, thường ${generic2}/${n}`);
  check('loot: tủ quần áo / tủ lạnh không ra sách kỹ năng',
    !m.rollContainerLoot('wardrobe', false, seeded(1), 1, 1, true, '').some((s) => s.id.startsWith('book_'))
    && !m.rollContainerLoot('fridge', false, seeded(1), 1, 1, true, '').some((s) => s.id.startsWith('book_')), '');
  check('wiring: loot3d có tham số buildingCat + nhánh trường học',
    lootSrc.includes('buildingCat') && lootSrc.includes("buildingCat === 'school'") && lootSrc.includes('rollSkillBookId'), '');
  check('wiring: main3d truyền cat tòa nhà vào openContainerLoot',
    main3d.includes('currentMap.buildings[bIdx].cat'), '');
}

// --- 7. Thương nhân: 1–2 quyển/ngày, giá theo cấp -------------------------
{
  const b1 = m.rollTraderBooks(5, 0);
  const b2 = m.rollTraderBooks(5, 0);
  check('trader: roll sách xác định theo ngày + điểm (cùng ngày = cùng sách)',
    JSON.stringify(b1) === JSON.stringify(b2), JSON.stringify(b1));
  check('trader: mỗi ngày 1–2 quyển, mỗi quyển 1 cái, id sách theo kỹ năng',
    b1.length >= 1 && b1.length <= 2 && b1.every((e) => e.qty === 1 && m.isSkillBookId(e.id)), JSON.stringify(b1));
  let allOk = true;
  for (let d = 1; d <= 30; d++) for (let s = 0; s < 4; s++) {
    const bs = m.rollTraderBooks(d, s);
    if (bs.length < 1 || bs.length > 2 || bs.some((e) => e.qty !== 1 || !m.isSkillBookId(e.id))) allOk = false;
  }
  check('trader: 30 ngày × 4 điểm đều 1–2 quyển hợp lệ', allOk, '');
  const stock = m.rollTraderStock(5, 0);
  const books = stock.filter((e) => e.id.startsWith('book_'));
  check('trader: stock ngày có sách kỹ năng (1–2 quyển)', books.length >= 1 && books.length <= 2, JSON.stringify(books));
  check('trader: giá sách theo cấp qua traderValue (20/45/90), sách thường giữ giá cũ 5 (barterValue fallback — 2D ITEM_DEFS không có skill_book)',
    m.traderValue('book_melee_1') === 20 && m.traderValue('book_crafting_3') === 45
    && m.traderValue('book_fitness_5') === 90 && m.traderValue('skill_book') === 5, '');
  check('wiring: trader3d roll sách riêng (không phình TRADER_STOCK_RULES)',
    traderSrc.includes('rollTraderBooks') && traderSrc.includes('out.push(...rollTraderBooks(day, spotIdx))')
    && !traderSrc.includes('book_melee_1'), '');
}

// --- 8. Wiring tĩnh: main3d + save + check_all + README --------------------
check('wiring: main3d import skillbooks3d', main3d.includes("from './skillbooks3d'"), '');
check('wiring: skillBooksState khởi tạo freshSkillBooks3d', main3d.includes('let skillBooksState: SkillBooksSave = freshSkillBooks3d()'), '');
check('wiring: skillBooksSaveHost tồn tại', main3d.includes('const skillBooksSaveHost: SkillBooksSaveHost'), '');
check('wiring: buildSaveCtx gắn skillbooks host', main3d.includes('skillbooks: skillBooksSaveHost'), '');
check('wiring: registerSkillBooksSave trong registerAllSaveFragments (sau Fire)',
  (() => {
    const i = main3d.indexOf('function registerAllSaveFragments(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerAllSaveFragments();', i));
    return block.indexOf('registerFireSave();') < block.indexOf('registerSkillBooksSave();');
  })(), '');
check('wiring: save3d SaveCtx có skillbooks host', saveSrc.includes('skillbooks?: SkillBooksSaveHost'), '');
check('wiring: catalog có đủ 85 sách theo kỹ năng',
  (main3d.match(/book_(melee|aiming|crafting|medical|survival|mechanics|strength|fitness|reloading|carpentry|cooking|farming|fishing|firstAid|sneaking|sprinting|lightfooted)_[1-5]: \{/g) || []).length === 85, '');
check('wiring: desc sách ghi đúng phút + XP (Sơ cấp 120 phút +350, Bậc thầy 360 phút +650)',
  main3d.includes("desc: 'Đọc 120 phút: +350 XP Cận chiến (Lv.1–2)'")
  && main3d.includes("desc: 'Đọc 360 phút: +650 XP Thể lực (Lv.9–10)'"), '');
check('wiring: sách thường skill_book giữ nguyên desc cũ',
  main3d.includes("skill_book: { id: 'skill_book', name: '📖 Sách kỹ năng', weight: 0.5, kind: 'book', desc: 'Đọc để nhận +120 XP kỹ năng' }"), '');
check('wiring: useInventoryItem tách sách theo kỹ năng sang doReadBook, sách thường giữ nguyên',
  main3d.includes('if (isSkillBookId(id)) {') && main3d.includes('doReadBook(id);')
  && main3d.includes("const amt = state.traits.includes('fast_reader') ? 200 : 120;"), '');
check('wiring: doReadBook tồn tại + gate qua readingBlocker + cộng giờ + advanceMedical + addXp',
  main3d.includes('function doReadBook(id: string): void {')
  && main3d.includes('readingBlocker(def, deep.skills[def.skill].level, skillBooksState')
  && main3d.includes('applyReadingSession(skillBooksState, def, state.traits.includes(\'fast_reader\'))')
  && main3d.includes('addXp(def.skill, r.xp);'), '');
check('wiring: túi hiện nhãn tiến độ đọc (skillBookProgressLabel)',
  main3d.includes('skillBookProgressLabel(skillBooksState, st.id)'), '');
check('wiring: trait Đọc nhanh desc mới (90 phút/buổi sách theo kỹ năng, giữ +200 sách thường)',
  main3d.includes('90 phút mỗi buổi thay vì 60') && main3d.includes('sách thường +200 XP thay vì +120'), '');
check('wiring: check_all đăng ký check_skillbooks3d', checkAll.includes('check_skillbooks3d.mjs'), '');
check('wiring: check_save3d EXPECTED_IDS có skillbooks cuối',
  checkSave.includes("'houseFires', 'treeFires', 'skillbooks'"), '');
check('wiring: check_autotest3d có 26 test + tên skillbooks',
  checkAutotest.includes('26') && checkAutotest.includes("'skillbooks'"), '');
check('wiring: README có mục sách kỹ năng', readme.includes('### Sách kỹ năng 3D'), '');
check('wiring: README đếm 204 món', readme.includes('204 món'), '');
console.log(`\nskillbooks3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
