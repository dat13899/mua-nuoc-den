// Cảnh báo HP thấp kéo dài kiểu Project Zomboid (UI đợt 8): HP < 25
// thì moodle 'low-hp' (bad, critical: nhấp nháy) + thanh Máu đỏ đậm
// nhấp nháy (class .bar-hp-low) + vignette đỏ duy trì mờ, opacity tỉ
// lệ với độ thấp; HP hồi >= 25 thì tắt hết. Flash 0,35s khi trúng đòn
// giữ nguyên — vignette lấy max của flash và mức duy trì.
// CHỈ đổi hiển thị: không đổi sát thương/hồi máu, không thêm field
// save, không bump v5.
// Run: node scripts/check_lowhp3d.mjs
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

const out = join(tmpdir(), 'check-lowhp3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-lowhp3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const lowSrc = readFileSync('src/renderer3d/lowhp3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('lowhp3d: no three import', !/from\s+['"]three['"]/.test(lowSrc), 'imports three');
check('lowhp3d: no document usage', !/\bdocument\./.test(lowSrc), 'touches document');
check('lowhp3d: no window usage', !/\bwindow\./.test(lowSrc), 'touches window');

// --- 1. Ngưỡng + opacity vignette (biên) ---------------------------------
check('LOWHP_THRESHOLD = 25', m.LOWHP_THRESHOLD === 25, String(m.LOWHP_THRESHOLD));
check('isLowHp: 24 -> true, 25 -> false, 0 -> true, 100 -> false',
  m.isLowHp(24) && !m.isLowHp(25) && m.isLowHp(0) && !m.isLowHp(100), '');
check('lowHpVignetteOpacity: 25/100 -> 0, 24 -> > 0, 0 -> max 0.6',
  m.lowHpVignetteOpacity(25) === 0 && m.lowHpVignetteOpacity(100) === 0
  && m.lowHpVignetteOpacity(24) > 0 && m.lowHpVignetteOpacity(0) === m.LOWHP_VIGNETTE_MAX
  && m.LOWHP_VIGNETTE_MAX === 0.6, String(m.lowHpVignetteOpacity(0)));
check('lowHpVignetteOpacity: đơn điệu tăng theo độ thấp (20 < 12 < 5 < 0)',
  m.lowHpVignetteOpacity(20) < m.lowHpVignetteOpacity(12)
  && m.lowHpVignetteOpacity(12) < m.lowHpVignetteOpacity(5)
  && m.lowHpVignetteOpacity(5) < m.lowHpVignetteOpacity(0), '');
check('lowHpVignetteOpacity: luôn trong [0, 0.6], kể cả HP âm/vượt max',
  m.lowHpVignetteOpacity(-50) <= 0.6 && m.lowHpVignetteOpacity(-50) >= 0
  && m.lowHpVignetteOpacity(200) === 0, '');

// --- 2. Moodle low-hp đăng ký đủ ------------------------------------------
check('MOODLE_IDS: có low-hp, đủ 30 id duy nhất',
  m.MOODLE_IDS.includes('low-hp') && m.MOODLE_IDS.length === 30
  && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
check('moodles3d: comment đếm 30 id', moodSrc.includes('(30)'), '');
check('main3d: pushMoodle low-hp bad + critical + icon riêng (không trùng 🩸 chảy máu)',
  main3d.includes("pushMoodle('bad', 'low-hp',") && main3d.includes("'low-hp', '💔',")
  && main3d.includes("isLowHp(state.hp)) pushMoodle('bad', 'low-hp'") && main3d.includes(', true);'), '');
check('main3d: moodle low-hp dùng isLowHp, không hardcode ngưỡng 25',
  main3d.includes('isLowHp(state.hp)') && !main3d.includes('state.hp < 25'), '');

// --- 3. Thanh Máu + vignette: nối dây --------------------------------------
check('main3d: import lowhp3d (isLowHp + lowHpVignetteOpacity)',
  main3d.includes("from './lowhp3d'") && main3d.includes('isLowHp') && main3d.includes('lowHpVignetteOpacity'), '');
check('main3d: toggle class bar-hp-low trên barHp theo isLowHp',
  main3d.includes("barHp.classList.toggle('bar-hp-low', isLowHp(state.hp))"), '');
check('main3d: vignette lấy max flash 0,35s và mức duy trì, có nhánh else khi hết flash',
  main3d.includes('Math.max(Math.max(0, state.hurtTimer / 0.35), lowHpVignetteOpacity(state.hp))')
  && main3d.includes('else hurtEl.style.opacity = String(lowHpVignetteOpacity(state.hp));'), '');
check('main3d: không còn dòng vignette cũ chỉ theo flash',
  !main3d.includes('hurtEl.style.opacity = String(Math.max(0, state.hurtTimer / 0.35));'), '');
check('combat3d: flash trúng đòn vẫn setHurtTimer(0.35) — không đổi',
  combatSrc.includes('setHurtTimer(0.35)'), '');
check('lowhp3d: không chạm save (không field mới, không bump v5)',
  !lowSrc.includes('saveGame') && !lowSrc.includes('save3d') && !lowSrc.includes('registerSave'), '');

// --- 4. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS lowhp`,
    html.includes('/* UI đợt 8: lowhp'), 'no marker');
  check(`${label}: #bar-hp.bar-hp-low đỏ đậm + animation nhấp nháy`,
    html.includes('#bar-hp.bar-hp-low') && html.includes('background: #8f0f0f !important')
    && html.includes('animation: bar-hp-low-blink') && html.includes('@keyframes bar-hp-low-blink'), 'missing');
  check(`${label}: keyframes nhấp nháy về đỏ sáng`,
    html.includes('@keyframes bar-hp-low-blink { 50% { background: #ff3b30; } }'), '');
  check(`${label}: chỉ thanh Máu có class low — không có bar-food/bar-water/bar-stam low`,
    !html.includes('bar-food-low') && !html.includes('bar-water-low') && !html.includes('bar-stam-low'), '');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 5. Autotest + wiring ---------------------------------------------------
check('autotest: có test lowhp (NAMES + dispatch + method)',
  autoSrc.includes("'lowhp'") && autoSrc.includes('lowhp: () => this.autotestLowhp()')
  && autoSrc.includes('async autotestLowhp()'), '');
check('autotest: lowhp kiểm biên 25, HP 20 đủ 3 dấu hiệu, duy trì qua 5 frame, hồi 100 tắt hết',
  autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('h.state.hp = 25')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('h.state.hp = 20')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes("data-moodle=\"low-hp\"")
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('bar-hp-low')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('h.state.hp = 100')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('autotestFrames(')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('lowHpVignetteOpacity(20)')
  && autoSrc.slice(autoSrc.indexOf('async autotestLowhp')).includes('debugFlags.god = false'), '');
check('wiring: check_autotest3d pin 101 test (lowhp là test thứ 61)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'lowhp'"), '');
check('wiring: check_all đăng ký check_lowhp3d.mjs', checkAll.includes('check_lowhp3d.mjs'), 'not registered');
check('README: có mục cảnh báo HP thấp', readme.includes('HP thấp') && readme.includes('check_lowhp3d.mjs'), 'README not updated');

console.log(`\nlowhp3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
