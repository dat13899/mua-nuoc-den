// Health panel tương tác kiểu Project Zomboid (UI đợt 6) check:
// bấm ô bộ phận trên sơ đồ cơ thể để lọc vết thương ở đó (bấm lại /
// "Tất cả" thì về danh sách đầy đủ); khử trùng vết thương bằng bông
// cồn (bật cờ disinfected đã có trong medical3d, lành nhanh ×1,5).
// Runtime test qua esbuild bundle (pattern check_healthpanel3d.mjs)
// + static wiring asserts trên main3d.ts / index.html / autotest3d.ts.
// Fail-on-old: FAILS on master f22c521 (no healthinteract3d.ts, no
// data-disinfect-wound, no alcohol in 3D ITEMS).
// Run: node scripts/check_healthinteract3d.mjs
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

const out = join(tmpdir(), 'check-healthinteract3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-healthinteract3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const hiSrc = readFileSync('src/renderer3d/healthinteract3d.ts', 'utf8');
const medSrc = readFileSync('src/renderer3d/medical3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const barterSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('healthinteract3d: no three import', !/from\s+['"]three['"]/.test(hiSrc), 'imports three');
check('healthinteract3d: no document usage', !/\bdocument\./.test(hiSrc), 'touches document');
check('healthinteract3d: no window usage', !/\bwindow\./.test(hiSrc), 'touches window');
check('healthinteract3d: no main3d import', !hiSrc.includes("from './main3d'"), 'imports main3d');
check('healthinteract3d: exports đủ hàm (toggle/filter/label/canDisinfect)',
  hiSrc.includes('export function togglePartSelection')
  && hiSrc.includes('export function woundsForSelection')
  && hiSrc.includes('export function selectionLabel')
  && hiSrc.includes('export function canDisinfect'), 'missing export');
check('medical3d: exports disinfectWound + disinfectWorstWound',
  medSrc.includes('export function disinfectWound')
  && medSrc.includes('export function disinfectWorstWound'), 'missing export');

// --- 1. Chọn bộ phận ------------------------------------------------------
const wounds = (() => {
  const s = m.freshMedical3d();
  const a = m.addWound3d(s, 'bite', 'armL', 0, () => 0.99);
  const b = m.addWound3d(s, 'scratch', 'armR', 0, () => 0.99);
  const c = m.addWound3d(s, 'scratch', 'torso', 0, () => 0.99);
  return { s, a: a.wound, b: b.wound, c: c.wound };
})();
check('toggle: bấm ô chưa chọn thì chọn, bấm lại thì về all',
  m.togglePartSelection('all', 'armL') === 'armL'
  && m.togglePartSelection('armL', 'armL') === 'all'
  && m.togglePartSelection('armL', 'torso') === 'torso', '');
check('filter: all giữ đủ 3 vết, armL chỉ còn 1 vết cắn',
  m.woundsForSelection(wounds.s.wounds, 'all').length === 3
  && m.woundsForSelection(wounds.s.wounds, 'armL').length === 1
  && m.woundsForSelection(wounds.s.wounds, 'armL')[0].id === wounds.a.id, '');
check('filter: torso chỉ còn vết thân, head rỗng (game không roll vết ở đầu)',
  m.woundsForSelection(wounds.s.wounds, 'torso').length === 1
  && m.woundsForSelection(wounds.s.wounds, 'torso')[0].id === wounds.c.id
  && m.woundsForSelection(wounds.s.wounds, 'head').length === 0, '');
check('filter: không đổi mảng gốc',
  (() => { const n = wounds.s.wounds.length; m.woundsForSelection(wounds.s.wounds, 'armL'); return wounds.s.wounds.length === n; })(), '');
check('label: all -> Tất cả, armL -> Tay trái, torso -> Thân',
  m.selectionLabel('all') === 'Tất cả' && m.selectionLabel('armL') === 'Tay trái'
  && m.selectionLabel('torso') === 'Thân', '');

// --- 2. Khử trùng ----------------------------------------------------------
check('disinfect: vết chưa khử trùng thì bật cờ, trả lại vết',
  (() => { const s = m.freshMedical3d(); const w = m.addWound3d(s, 'scratch', 'armL', 0, () => 0.99).wound; const r = m.disinfectWound(s, w.id); return r === w && w.disinfected === true; })(), '');
check('disinfect: vết không có -> null, vết đã khử trùng -> null (không tốn cồn vô ích)',
  (() => { const s = m.freshMedical3d(); const w = m.addWound3d(s, 'scratch', 'armL', 0, () => 0.99).wound; return m.disinfectWound(s, 999) === null && m.disinfectWound(s, w.id) !== null && m.disinfectWound(s, w.id) === null; })(), '');
check('disinfect: worst chọn vết nặng nhất chưa khử trùng (cắn > trầy), hết thì null',
  (() => {
    const s = m.freshMedical3d();
    const scr = m.addWound3d(s, 'scratch', 'armR', 0, () => 0.99).wound;
    const bite = m.addWound3d(s, 'bite', 'armL', 0, () => 0.99).wound;
    const first = m.disinfectWorstWound(s);
    const second = m.disinfectWorstWound(s);
    const third = m.disinfectWorstWound(s);
    return first === bite && second === scr && third === null;
  })(), '');
check('canDisinfect: chưa khử + còn cồn -> true; đã khử / hết cồn / không vết -> false',
  m.canDisinfect(wounds.a, 1) === true && m.canDisinfect(wounds.a, 0) === false
  && m.canDisinfect(null, 1) === false
  && (() => { const s = m.freshMedical3d(); const w = m.addWound3d(s, 'scratch', 'armL', 0, () => 0.99).wound; m.disinfectWound(s, w.id); return m.canDisinfect(w, 5) === false; })(), '');
check('heal: vết đã khử trùng lành nhanh ×1,5 (tick 1 giờ, đã băng, cùng điều kiện)',
  (() => {
    const mk = (dis) => {
      const s = m.freshMedical3d();
      const w = m.addWound3d(s, 'laceration', 'armL', 0, () => 0.99).wound;
      m.bandageWound(s, w.id);
      if (dis) m.disinfectWound(s, w.id);
      m.tickMedical3d(s, 60, { nowMin: 0, medicalLevel: 1 });
      return w.heal;
    };
    const plain = mk(false);
    const dis = mk(true);
    return Math.abs(dis / plain - 1.5) < 0.01;
  })(), '');

// --- 3. Catalog + loot: bông cồn ------------------------------------------
check('items: alcohol (Bông cồn) kind med, weight 0.1, desc nhắc lành nhanh ×1,5',
  main3d.includes("alcohol: { id: 'alcohol', name: '🧴 Bông cồn', weight: 0.1, kind: 'med', desc: 'Khử trùng vết thương — lành nhanh ×1,5' }"), '');
check('loot: tủ thuốc nhà dân roll bông cồn (cùng tỉ lệ thuốc tây 0.1 × mMeds)',
  lootSrc.includes("if (hit(0.1 * mMeds)) push('alcohol', 1);"), '');
check('loot: thùng tiếp tế luôn có 1 bông cồn',
  lootSrc.includes("push('alcohol', 1); // UI đợt 6"), '');
check('barter: bông cồn có giá đổi đồ (rẻ hơn băng gạc)',
  barterSrc.includes('alcohol: 8,'), '');

// --- 4. Wiring: main3d render + nút + dùng trong túi -----------------------
check('wiring: main3d import healthinteract3d + disinfect fns từ medical3d',
  main3d.includes("from './healthinteract3d'") && main3d.includes('disinfectWound') && main3d.includes('disinfectWorstWound'), '');
check('wiring: renderHealthModal có state healthSelectedPart + openHealthModal reset về all khi mở',
  main3d.includes('let healthSelectedPart: HealthPartSelection') && main3d.includes('function openHealthModal()')
  && main3d.includes("if (modalHealth.style.display !== 'flex') healthSelectedPart = 'all';"), '');
check('wiring: ô bộ phận sáng hp-selected khi đang chọn',
  main3d.includes("healthSelectedPart === id ? ' hp-selected' : ''"), '');
check('wiring: bấm ô bộ phận đổi lựa chọn + nút Tất cả về all',
  main3d.includes('togglePartSelection(healthSelectedPart,') && main3d.includes('data-hp-clear'), '');
check('wiring: danh sách vết thương lọc theo bộ phận đã chọn (tiêu đề đổi theo bộ phận)',
  main3d.includes('woundsForSelection(med3d.wounds, healthSelectedPart)') && main3d.includes('selectionLabel(healthSelectedPart)'), '');
check('wiring: nút Khử trùng chỉ hiện khi vết chưa khử + còn cồn (data-disinfect-wound)',
  main3d.includes('data-disinfect-wound=') && main3d.includes('canDisinfect(w, countItem(\'alcohol\'))'), '');
check('wiring: bấm Khử trùng tốn 1 cồn + 15 XP Sơ cứu + render lại',
  main3d.includes("removeItem('alcohol', 1);") && main3d.includes("addXp('firstAid', 15);")
  && main3d.includes('disinfectWound(med3d, Number('), '');
check('wiring: dùng bông cồn trong túi khử trùng vết nặng nhất chưa khử (không tốn khi không có vết)',
  main3d.includes("else if (id === 'alcohol')") && main3d.includes('disinfectWorstWound(med3d)'), '');
check('wiring: nút [H] + phím H mở qua openHealthModal (reset lựa chọn)',
  main3d.includes("addEventListener('click', () => openHealthModal())") && main3d.includes("if (e.code === kb().health && !typingInField) { openHealthModal(); return; }"), '');
check('wiring: nút chữa cũ vẫn còn (băng bó/thay băng/kháng sinh/huyết thanh)',
  main3d.includes('data-bandage-wound=') && main3d.includes('data-rebandage-wound=')
  && main3d.includes('id="hl-med"') && main3d.includes('id="hl-serum"'), '');

// --- 5. CSS + HTML ----------------------------------------------------------
check('css: block riêng có marker UI đợt 6 + .hp-selected viền vàng + .hp-part bấm được',
  indexHtml.includes('/* UI đợt 6 — health panel bấm được theo bộ phận: ô bấm được + ô đang chọn sáng viền vàng */')
  && indexHtml.includes('.hp-part.hp-selected') && indexHtml.includes('.hp-part { cursor: pointer; }'), '');
check('html: index.html và 3d.html byte-identical',
  indexHtml === html3d, '3d.html lệch index.html');

// --- 6. Autotest + check_all ------------------------------------------------
check('autotest: có test healthinteract (NAMES + dispatch + method)',
  autoSrc.includes("'healthinteract'") && autoSrc.includes('healthinteract: () => this.autotestHealthinteract()')
  && autoSrc.includes('async autotestHealthinteract()'), '');
check('autotest: test kiểm lọc bộ phận + không cồn thì không nút + khử trùng bật cờ + tốn cồn',
  autoSrc.includes('hp-selected') && autoSrc.includes('data-disinfect-wound')
  && autoSrc.includes('.disinfected') && autoSrc.includes("countItem('alcohol')"), '');
check('wiring: check_autotest3d liệt kê healthinteract (healthinteract là test thứ 53)',
  checkAutotest.includes("'healthinteract'"), '');check('wiring: check_all đăng ký check_healthinteract3d',
  checkAll.includes('check_healthinteract3d.mjs'), 'not registered');

console.log(`\nhealthinteract3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
