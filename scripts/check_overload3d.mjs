// Moodle Quá tải + giảm tốc độ khi mang nặng kiểu Project Zomboid
// (UI đợt 9): túi >= 80% trần hiệu dụng thì moodle 'Nặng' (vàng) +
// di chuyển chậm 10%, >= 100% thì 'Quá tải' (đỏ) + chậm 25% + không
// nhặt thêm được (addItem chặn cứng như cũ); cân HUD đổi màu theo
// ngưỡng + tooltip báo mức phạt, modal túi hiện nhãn '(nặng/quá tải
// — di chuyển chậm %)' nhất quán với nhãn tủ (containercap).
// CHỈ đổi hiển thị + tốc độ: không đổi trần 12 kg, không đổi logic
// chặn của addItem, không thêm field save, không bump v5.
// Run: node scripts/check_overload3d.mjs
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

const out = join(tmpdir(), 'check-overload3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-overload3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ovSrc = readFileSync('src/renderer3d/overload3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const stealthSrc = readFileSync('src/renderer3d/stealth3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const invSrc = readFileSync('src/renderer3d/inventory3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('overload3d: no three import', !/from\s+['"]three['"]/.test(ovSrc), 'imports three');
check('overload3d: no document usage', !/\bdocument\./.test(ovSrc), 'touches document');
check('overload3d: no window usage', !/\bwindow\./.test(ovSrc), 'touches window');
check('overload3d: không chạm save (không field mới, không bump v5)',
  !ovSrc.includes('saveGame') && !ovSrc.includes('save3d') && !ovSrc.includes('registerSave'), '');

// --- 1. Ngưỡng + hệ số tốc độ (biên) --------------------------------------
check('ngưỡng: WARN 0.8, BAD 1.0, tốc 0.9 / 0.75',
  m.OVERLOAD_WARN_RATIO === 0.8 && m.OVERLOAD_BAD_RATIO === 1
  && m.OVERLOAD_WARN_SPEED_MULT === 0.9 && m.OVERLOAD_BAD_SPEED_MULT === 0.75, '');
check('overloadRatio: 9.6/12 -> 0.8, 12/12 -> 1, 0/12 -> 0, trần 0 -> 0',
  Math.abs(m.overloadRatio(9.6, 12) - 0.8) < 1e-9 && m.overloadRatio(12, 12) === 1
  && m.overloadRatio(0, 12) === 0 && m.overloadRatio(5, 0) === 0, '');
check('overloadSev: 9.5/12 -> null, 9.6/12 -> warn, 11.9/12 -> warn, 12/12 -> bad, 15/12 -> bad',
  m.overloadSev(9.5, 12) === null && m.overloadSev(9.6, 12) === 'warn'
  && m.overloadSev(11.9, 12) === 'warn' && m.overloadSev(12, 12) === 'bad'
  && m.overloadSev(15, 12) === 'bad', '');
check('overloadSpeedMult: 0 -> 1, 0.79 -> 1, 0.8 -> 0.9, 0.99 -> 0.9, 1 -> 0.75, 1.5 -> 0.75',
  m.overloadSpeedMult(0) === 1 && m.overloadSpeedMult(0.79) === 1
  && m.overloadSpeedMult(0.8) === 0.9 && m.overloadSpeedMult(0.99) === 0.9
  && m.overloadSpeedMult(1) === 0.75 && m.overloadSpeedMult(1.5) === 0.75, '');

// --- 2. moveSpeed3d nhân thêm phạt quá tải ---------------------------------
const approx = (a, b) => Math.abs(a - b) < 0.01;
check('moveSpeed3d: không weightRatio thì không đổi (đi 7.8, chạy 13, lén 4.368)',
  approx(m.moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false }), 7.8)
  && approx(m.moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false }), 13)
  && approx(m.moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false }), 4.368), '');
check('moveSpeed3d: tỉ lệ 0.9 -> đi 7.02, chạy 11.7',
  approx(m.moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false, weightRatio: 0.9 }), 7.02)
  && approx(m.moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false, weightRatio: 0.9 }), 11.7), '');
check('moveSpeed3d: tỉ lệ 1.0 -> đi 5.85, chạy 9.75',
  approx(m.moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false, weightRatio: 1.0 }), 5.85)
  && approx(m.moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false, weightRatio: 1.0 }), 9.75), '');
check('moveSpeed3d: phạt quá tải nhân chung với lén + trait runner (lén 0.9 -> 3.9312, runner 0.9 -> 8.073)',
  approx(m.moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false, weightRatio: 0.9 }), 3.9312)
  && approx(m.moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: true, weightRatio: 0.9 }), 8.073), '');
check('stealth3d: import overloadSpeedMult + moveSpeed3d nhận weightRatio tùy chọn',
  stealthSrc.includes("from './overload3d'") && stealthSrc.includes('overloadSpeedMult(opts.weightRatio ?? 0)')
  && stealthSrc.includes('weightRatio?: number'), '');

// --- 3. Moodle overload đăng ký đủ -----------------------------------------
check('MOODLE_IDS: có overload, đủ 30 id duy nhất',
  m.MOODLE_IDS.includes('overload') && m.MOODLE_IDS.length === 30
  && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
check('moodles3d: comment đếm 30 id', moodSrc.includes('(30)'), '');
check('main3d: pushMoodle overload qua overloadSev, icon 🏋️ (khác 🎒 bao da), 2 tên Nặng/Quá tải',
  main3d.includes("pushMoodle(osev, 'overload', '🏋️',") && main3d.includes("'overload', '🏋️'")
  && main3d.includes("osev === 'bad' ? 'Quá tải' : 'Nặng'") && main3d.includes('overloadSev(totalWeight(), state.maxWeight)'), '');
check('main3d: moodle overload dùng overloadSev, không hardcode ngưỡng 0.8/1.0 ở syncHud',
  main3d.includes('overloadSev(totalWeight(), state.maxWeight)') && !main3d.includes('totalWeight() / state.maxWeight >= 0.8'), '');

// --- 4. HUD cân + modal túi: nối dây ----------------------------------------
check('main3d: import overload3d (overloadSev + overloadSpeedMult + 2 ngưỡng)',
  main3d.includes("from './overload3d'") && main3d.includes('overloadSev') && main3d.includes('overloadSpeedMult')
  && main3d.includes('OVERLOAD_WARN_RATIO') && main3d.includes('OVERLOAD_BAD_RATIO'), '');
check('main3d: hudWeight toggle class warn/bad + title báo mức phạt',
  main3d.includes("hudWeight.classList.toggle('hud-weight-warn'") && main3d.includes("hudWeight.classList.toggle('hud-weight-bad'")
  && main3d.includes('hudWeight.title ='), '');
check('main3d: animate truyền tỉ lệ túi/trần thật vào moveSpeed3d',
  main3d.includes('weightRatio: totalWeight() / state.maxWeight'), '');
check('main3d: modal túi có nhãn quá tải/nặng + % chậm + thanh cân toggle warn',
  main3d.includes("? 'quá tải' : 'nặng'") && main3d.includes('di chuyển chậm ${loadPct}%')
  && main3d.includes("fill.classList.toggle('warn', osev === 'warn')"), '');
check('trần túi không đổi: state khởi tạo maxWeight 12.0 + addItem vẫn chặn ở cap + 0.01',
  main3d.includes('maxWeight: 12.0') && invSrc.includes('> cap + 0.01'), '');

// --- 5. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS overload`,
    html.includes('/* UI đợt 9: overload'), 'no marker');
  check(`${label}: #hud-weight warn vàng + bad đỏ`,
    html.includes('#hud-weight.hud-weight-warn { color: #f7d117;') && html.includes('#hud-weight.hud-weight-bad { color: #ff6b5e;'), 'missing');
  check(`${label}: thanh cân túi warn vàng (fill + span)`,
    html.includes('.inv2-weight-fill.warn { background: #f7d117; }') && html.includes('.inv2-weight.warn span { color: #f7d117;'), 'missing');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 6. Autotest + wiring ---------------------------------------------------
check('autotest: có test overload (NAMES + dispatch + method)',
  autoSrc.includes("'overload'") && autoSrc.includes('overload: () => this.autotestOverload()')
  && autoSrc.includes('async autotestOverload()'), '');
check('autotest: overload kiểm biên 0.9/1.0, tốc 7.02/5.85/11.7/9.75, chặn nhặt, khôi phục sạch',
  autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('h.state.maxWeight = h.totalWeight() / 0.9')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('h.state.maxWeight = h.totalWeight()')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes("data-moodle=\"overload\"")
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('hud-weight-warn')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('hud-weight-bad')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('7.02')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('5.85')
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes("h.addItem('plank', 1)")
  && autoSrc.slice(autoSrc.indexOf('async autotestOverload')).includes('khôi phục xong'), '');
check('wiring: check_autotest3d pin 102 test (overload là test thứ 67)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'overload'"), '');
check('wiring: check_all đăng ký check_overload3d.mjs', checkAll.includes('check_overload3d.mjs'), 'not registered');
check('README: có mục moodle Quá tải', readme.includes('Quá tải') && readme.includes('check_overload3d.mjs'), 'README not updated');

console.log(`\noverload3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
