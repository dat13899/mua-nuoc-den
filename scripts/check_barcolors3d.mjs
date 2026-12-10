// Màu thanh Đói/Khát/Mệt đổi theo ngưỡng kiểu Project Zomboid (UI
// đợt 11) — follow-up của cảnh báo HP thấp đợt 8 (lowhp3d.ts): copy
// đúng pattern ngưỡng + class CSS nhấp nháy/đỏ đậm, khớp ngưỡng
// moodle đã có (moodles3d.ts) — Đói/Khát < 30 vàng, < 10 đỏ đậm
// nhấp nháy; Mệt (deep.fatigue) > 70 vàng, >= 90 đỏ đậm nhấp nháy;
// ở mức bình thường giữ màu nền gốc của từng thanh. Không đổi logic
// game, không đổi ngưỡng moodle, không thêm field save, không bump v5.
// Run: node scripts/check_barcolors3d.mjs
import { buildSync } from 'esbuild';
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

const out = join(tmpdir(), 'check-barcolors3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-barcolors3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const barSrc = readFileSync('src/renderer3d/barcolors3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('barcolors3d: no three import', !/from\s+['"]three['"]/.test(barSrc), 'imports three');
check('barcolors3d: no document usage', !/\bdocument\./.test(barSrc), 'touches document');
check('barcolors3d: no window usage', !/\bwindow\./.test(barSrc), 'touches window');
check('barcolors3d: không chạm save (không field mới, không bump v5)',
  !barSrc.includes('saveGame') && !barSrc.includes('save3d') && !barSrc.includes('registerSave'), '');

// --- 1. Ngưỡng khớp moodle (biên) -----------------------------------------
check('foodBarSev: 30 -> null, 29 -> warn, 10 -> warn, 9 -> bad, 0 -> bad, 100 -> null',
  m.foodBarSev(30) === null && m.foodBarSev(29) === 'warn' && m.foodBarSev(10) === 'warn'
  && m.foodBarSev(9) === 'bad' && m.foodBarSev(0) === 'bad' && m.foodBarSev(100) === null, '');
check('waterBarSev: 30 -> null, 29 -> warn, 10 -> warn, 9 -> bad, 0 -> bad, 100 -> null',
  m.waterBarSev(30) === null && m.waterBarSev(29) === 'warn' && m.waterBarSev(10) === 'warn'
  && m.waterBarSev(9) === 'bad' && m.waterBarSev(0) === 'bad' && m.waterBarSev(100) === null, '');
check('fatigueBarSev: 70 -> null, 71 -> warn, 89 -> warn, 90 -> bad, 100 -> bad, 0 -> null',
  m.fatigueBarSev(70) === null && m.fatigueBarSev(71) === 'warn' && m.fatigueBarSev(89) === 'warn'
  && m.fatigueBarSev(90) === 'bad' && m.fatigueBarSev(100) === 'bad' && m.fatigueBarSev(0) === null, '');
check('ngưỡng barcolors = ngưỡng moodle (không hardcode lệch)',
  m.foodBarSev(25) === (m.hungerSev(25) === 'warn' ? 'warn' : m.hungerSev(25) === 'bad' ? 'bad' : null)
  && m.foodBarSev(5) === 'bad' && m.hungerSev(5) === 'bad'
  && m.waterBarSev(25) === 'warn' && m.thirstSev(25) === 'warn'
  && m.fatigueBarSev(80) === 'warn' && m.fatigueSev(80) === 'warn'
  && m.fatigueBarSev(95) === 'bad' && m.fatigueSev(95) === 'bad', '');
check('barSevClass: warn -> bar-warn, bad -> bar-bad, null -> rỗng',
  m.barSevClass('warn') === 'bar-warn' && m.barSevClass('bad') === 'bar-bad'
  && m.barSevClass(null) === '', '');
check('barcolors3d: dùng đúng hàm sev của moodles3d, không tự định nghĩa ngưỡng số',
  barSrc.includes('hungerSev') && barSrc.includes('thirstSev') && barSrc.includes('fatigueSev')
  && !/< 30/.test(barSrc.replace(/\/\/[^\n]*/g, '')) && !/< 10/.test(barSrc.replace(/\/\/[^\n]*/g, ''))
  && !/> 70/.test(barSrc.replace(/\/\/[^\n]*/g, '')) && !/>= 90/.test(barSrc.replace(/\/\/[^\n]*/g, '')), '');

// --- 2. Nối dây trong syncHud ---------------------------------------------
check('main3d: import barcolors3d (foodBarSev + waterBarSev + fatigueBarSev)',
  main3d.includes("from './barcolors3d'") && main3d.includes('foodBarSev')
  && main3d.includes('waterBarSev') && main3d.includes('fatigueBarSev'), '');
check('main3d: applyBarSev toggle cả 2 class (warn + bad) để trạng thái cũ không kẹt',
  main3d.includes("el.classList.toggle('bar-warn', sev === 'warn')")
  && main3d.includes("el.classList.toggle('bar-bad', sev === 'bad')"), '');
check('main3d: syncHud đổi màu cả 4 thanh đúng nguồn giá trị (UI đợt 12: bar-stam giờ là Thể lực theo stamina, bar-fatigue riêng theo fatigue)',
  main3d.includes('applyBarSev(barFood, foodBarSev(state.food))')
  && main3d.includes('applyBarSev(barWater, waterBarSev(state.water))')
  && main3d.includes('applyBarSev(barStam, staminaBarSev(state.stamina, staminaMax()))')
  && main3d.includes('applyBarSev(barFatigue, fatigueBarSev(deep.fatigue))'), '');
check('main3d: thanh Mệt màu theo deep.fatigue (không lấy stamina làm ngưỡng)',
  !main3d.includes('fatigueBarSev(state.stamina)') && !main3d.includes('fatigueBarSev(stamina'), '');
check('main3d: thanh Máu lowhp giữ nguyên (không đụng pattern cũ)',
  main3d.includes("barHp.classList.toggle('bar-hp-low', isLowHp(state.hp))"), '');
check('main3d: moodle Đói/Khát/Mệt không đổi ngưỡng (đi qua sev cũ)',
  main3d.includes('hungerSev(state.food)') && main3d.includes('thirstSev(state.water)')
  && main3d.includes('fatigueSev(deep.fatigue)'), '');

// --- 3. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS barcolors`,
    html.includes('/* UI đợt 11: barcolors'), 'no marker');
  check(`${label}: .bar-warn vàng đặc + .bar-bad đỏ đậm nhấp nháy`,
    html.includes('.bar-fill.bar-warn') && html.includes('background: #f7d117 !important')
    && html.includes('.bar-fill.bar-bad') && html.includes('background: #8f0f0f !important')
    && html.includes('animation: bar-bad-blink') && html.includes('@keyframes bar-bad-blink'), 'missing');
  check(`${label}: keyframes nhấp nháy về đỏ sáng`,
    html.includes('@keyframes bar-bad-blink { 50% { background: #ff3b30; } }'), '');
  check(`${label}: màu nền gốc từng thanh giữ nguyên (UI đợt 12: bar-stam giờ là Thể lực xanh lá, bar-fatigue riêng giữ đỏ của thanh Mệt cũ)`,
    html.includes('id="bar-food" style="width:100%;background:#e67e22"')
    && html.includes('id="bar-water" style="width:100%;background:#3498db"')
    && html.includes('id="bar-fatigue" style="width:0%;background:#e74c3c"')
    && html.includes('id="bar-stam" style="width:100%;background:#2ecc71"'), '');
  check(`${label}: CSS lowhp cũ còn nguyên (không ghi đè)`,
    html.includes('#bar-hp.bar-hp-low') && html.includes('@keyframes bar-hp-low-blink'), '');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 4. Autotest + wiring ---------------------------------------------------
check('autotest: có test barcolors (NAMES + dispatch + method)',
  autoSrc.includes("'barcolors'") && autoSrc.includes('barcolors: () => this.autotestBarcolors()')
  && autoSrc.includes('async autotestBarcolors()'), '');
check('autotest: barcolors kiểm biên 30/70, vàng 25/80, đỏ 5/90, giữ 60s, hồi 100 tắt hết',
  autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.state.food = 30')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.deep.fatigue = 70')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.state.food = 25')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.deep.fatigue = 80')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.state.food = 5')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.deep.fatigue = 90')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('autotestSleep(60000)')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('h.state.food = 100')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes('debugFlags.god = false')
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes("'bar-warn'")
  && autoSrc.slice(autoSrc.indexOf('async autotestBarcolors')).includes("'bar-bad'"), '');
check('wiring: check_autotest3d pin 101 test (barcolors là test thứ 74)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'barcolors'"), '');
check('wiring: check_all đăng ký check_barcolors3d.mjs', checkAll.includes('check_barcolors3d.mjs'), 'not registered');
check('README: có mục màu thanh Đói/Khát/Mệt', readme.includes('thanh Đói/Khát/Mệt') && readme.includes('check_barcolors3d.mjs'), 'README not updated');

console.log(`\nbarcolors3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
