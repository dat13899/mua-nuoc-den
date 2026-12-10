// Tách thanh Thể lực / Mệt mỏi kiểu Project Zomboid (UI đợt 12) —
// follow-up của barcolors đợt 11: trước đây 1 thanh "Mệt" duy nhất
// fill theo state.stamina nhưng màu theo deep.fatigue nên lúc
// fatigue 95 + stamina 100 thanh trông ĐẦY nhưng đỏ đậm toàn chiều
// dài — không phân biệt được "sắp kiệt sức" hay "buồn ngủ". Giờ 2
// thanh riêng trong HUD (thứ tự Máu/Đói/Khát/Mệt mỏi/Thể lực, khớp
// panel [H]): bar-stam (Thể lực, xanh lá) fill + số theo stamina,
// màu theo tỉ lệ stamina/staminaMax (< 30% vàng, < 10% đỏ đậm);
// bar-fatigue (Mệt mỏi, đỏ) fill + số theo deep.fatigue, màu theo
// fatigueBarSev của barcolors (> 70 vàng, >= 90 đỏ đậm). Nhãn rộng
// 56px (46px màn hẹp) để vừa "Thể lực"/"Mệt mỏi". Chỉ đổi hiển thị,
// không đổi logic stamina/fatigue, không đổi ngưỡng moodle, không
// thêm field save, không bump v5.
// Run: node scripts/check_stambar3d.mjs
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

const out = join(tmpdir(), 'check-stambar3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-stambar3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const stamSrc = readFileSync('src/renderer3d/stambar3d.ts', 'utf8');
const barSrc = readFileSync('src/renderer3d/barcolors3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('stambar3d: no three import', !/from\s+['"]three['"]/.test(stamSrc), 'imports three');
check('stambar3d: no document usage', !/\bdocument\./.test(stamSrc), 'touches document');
check('stambar3d: no window usage', !/\bwindow\./.test(stamSrc), 'touches window');
check('stambar3d: không chạm save (không field mới, không bump v5)',
  !stamSrc.includes('saveGame') && !stamSrc.includes('save3d') && !stamSrc.includes('registerSave'), '');

// --- 1. Ngưỡng Thể lực theo tỉ lệ % staminaMax (biên) ---------------------
check('staminaBarSev: hằng ngưỡng 30/10', m.STAMINA_WARN_BELOW_PCT === 30 && m.STAMINA_BAD_BELOW_PCT === 10, '');
check('staminaBarSev(100, 100): 100% -> null; (30, 100): đúng 30% -> null; (29, 100) -> warn; (10, 100) -> warn; (9, 100) -> bad; (0, 100) -> bad',
  m.staminaBarSev(100, 100) === null && m.staminaBarSev(30, 100) === null && m.staminaBarSev(29, 100) === 'warn'
  && m.staminaBarSev(10, 100) === 'warn' && m.staminaBarSev(9, 100) === 'bad' && m.staminaBarSev(0, 100) === 'bad', '');
check('staminaBarSev theo tỉ lệ, không theo số tuyệt đối: (40, 145) = 27,6% -> warn; (45, 145) = 31% -> null; (14, 145) = 9,7% -> bad',
  m.staminaBarSev(40, 145) === 'warn' && m.staminaBarSev(45, 145) === null && m.staminaBarSev(14, 145) === 'bad', '');
check('staminaBarSev: staminaMax <= 0 -> null (không chia 0)',
  m.staminaBarSev(50, 0) === null && m.staminaBarSev(50, -5) === null, '');
const stamNoComment = stamSrc.replace(/\/\/[^\n]*/g, '');
check('stambar3d: không tự định nghĩa ngưỡng fatigue (tái dùng fatigueBarSev của barcolors3d, module chỉ import type BarSev)',
  !stamNoComment.includes('> 70') && !stamNoComment.includes('>= 90') && stamSrc.includes("from './barcolors3d'"), '');
check('barcolors3d: fatigueBarSev vẫn đúng ngưỡng moodle (70 -> null, 71 -> warn, 90 -> bad)',
  m.fatigueBarSev(70) === null && m.fatigueBarSev(71) === 'warn' && m.fatigueBarSev(90) === 'bad', '');

// --- 2. Nối dây trong syncHud ---------------------------------------------
check('main3d: import stambar3d (staminaBarSev)',
  main3d.includes("from './stambar3d'") && main3d.includes('staminaBarSev'), '');
check('main3d: lấy đúng 2 element mới (bar-fatigue + val-fatigue)',
  main3d.includes("getElementById('bar-fatigue')") && main3d.includes("getElementById('val-fatigue')"), '');
check('main3d: syncHud fill 2 thanh đúng nguồn (Thể lực theo stamina/staminaMax, Mệt mỏi theo deep.fatigue)',
  main3d.includes('barStam.style.width = `${Math.max(0, (state.stamina / staminaMax()) * 100)}%`')
  && main3d.includes('barFatigue.style.width = `${Math.max(0, Math.min(100, deep.fatigue))}%`'), '');
check('main3d: syncHud đổi màu 2 thanh đúng nguồn (Thể lực theo staminaBarSev, Mệt mỏi theo fatigueBarSev)',
  main3d.includes('applyBarSev(barStam, staminaBarSev(state.stamina, staminaMax()))')
  && main3d.includes('applyBarSev(barFatigue, fatigueBarSev(deep.fatigue))'), '');
check('main3d: syncHud hiện số 2 thanh đúng nguồn (Thể lực ceil stamina, Mệt mỏi ceil fatigue)',
  main3d.includes('valStam.textContent = String(Math.ceil(state.stamina))')
  && main3d.includes('valFatigue.textContent = String(Math.ceil(deep.fatigue))'), '');
check('main3d: không còn trộn fill stamina + màu fatigue trên cùng 1 thanh',
  !main3d.includes('applyBarSev(barStam, fatigueBarSev(deep.fatigue))'), '');

// --- 3. HTML + CSS (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS stambar`,
    html.includes('/* UI đợt 12: stambar'), 'no marker');
  check(`${label}: 5 thanh theo đúng thứ tự Máu/Đói/Khát/Mệt mỏi/Thể lực (khớp panel [H])`,
    html.indexOf('id="bar-hp"') < html.indexOf('id="bar-food"')
    && html.indexOf('id="bar-food"') < html.indexOf('id="bar-water"')
    && html.indexOf('id="bar-water"') < html.indexOf('id="bar-fatigue"')
    && html.indexOf('id="bar-fatigue"') < html.indexOf('id="bar-stam"')
    && html.includes('>Mệt mỏi<') && html.includes('>Thể lực<')
    && !html.includes('>Mệt</span>'), 'order/labels wrong');
  check(`${label}: thanh Mệt mỏi đỏ #e74c3c fill 0% + số 0 lúc đầu, thanh Thể lực xanh lá #2ecc71 fill 100% + số 100`,
    html.includes('id="bar-fatigue" style="width:0%;background:#e74c3c"')
    && html.includes('id="val-fatigue">0</span>')
    && html.includes('id="bar-stam" style="width:100%;background:#2ecc71"')
    && html.includes('id="val-stam">100</span>'), '');
  check(`${label}: nhãn thanh rộng 56px + không xuống dòng (vừa "Thể lực"/"Mệt mỏi")`,
    html.includes('.bar-lbl { width: 56px;') && html.includes('white-space: nowrap'), '');
  check(`${label}: màn hẹp (<=640px) nhãn 46px`,
    html.includes('.bar-lbl { width: 46px; }'), '');
  check(`${label}: class .bar-warn/.bar-bad của barcolors còn nguyên (tái dùng cho 2 thanh mới)`,
    html.includes('.bar-fill.bar-warn') && html.includes('.bar-fill.bar-bad'), '');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 4. Autotest + wiring ---------------------------------------------------
check('autotest: có test stambar (NAMES + dispatch + method)',
  autoSrc.includes("'stambar'") && autoSrc.includes('stambar: () => this.autotestStambar()')
  && autoSrc.includes('async autotestStambar()'), '');
check('autotest: stambar kiểm biên stamina 30%/25%/5%, biên Mệt mỏi 70/80/90, tách riêng 95 đỏ đầy + Thể lực xanh đầy, giữ 60s',
  autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('stamMax * 0.3')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('stamMax * 0.25')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('stamMax * 0.05')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('h.deep.fatigue = 70')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('h.deep.fatigue = 80')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('h.deep.fatigue = 90')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('h.deep.fatigue = 95')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('autotestSleep(60000)')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes('debugFlags.god = false')
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes("'bar-fatigue'")
  && autoSrc.slice(autoSrc.indexOf('async autotestStambar'), autoSrc.indexOf('async autotestOverload')).includes("'bar-stam'"), '');
check('autotest: barcolors đã chuyển sang bar-fatigue (không còn assert Mệt trên bar-stam)',
  !autoSrc.slice(autoSrc.indexOf('async autotestBarcolors'), autoSrc.indexOf('async autotestStambar')).includes("'bar-stam'"), '');
check('wiring: check_autotest3d pin 101 test (stambar là test thứ 80)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'stambar'"), '');
check('wiring: check_all đăng ký check_stambar3d.mjs', checkAll.includes('check_stambar3d.mjs'), 'not registered');
check('README: có mục tách thanh Thể lực / Mệt mỏi', readme.includes('Thể lực / Mệt mỏi') && readme.includes('check_stambar3d.mjs'), 'README not updated');

console.log(`\nstambar3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
