// Onboarding theo ngữ cảnh kiểu Project Zomboid (UI đợt 10): 10 gợi
// ý 1 câu lần đầu gặp tính năng, qua toast mức 'hint' (5s, viền vàng)
// + nhật ký [J]; mỗi hint chỉ hiện 1 lần mỗi nhân vật (cờ lưu save
// qua fragment 'onboard', field optional `hintsShown`, không bump v5).
// CHỈ đổi hiển thị: không đổi logic game của 10 tính năng, không thêm
// hệ UI mới.
// Run: node scripts/check_onboard3d.mjs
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

const out = join(tmpdir(), 'check-onboard3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-onboard3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const onSrc = readFileSync('src/renderer3d/onboard3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const toastSrc = readFileSync('src/renderer3d/toastlog3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('onboard3d: no three import', !/from\s+['"]three['"]/.test(onSrc), 'imports three');
check('onboard3d: no document usage', !/\bdocument\./.test(onSrc), 'touches document');
check('onboard3d: no window usage', !/\bwindow\./.test(onSrc), 'touches window');
check('onboard3d: không chạm saveGame (chỉ đăng ký fragment qua save3d)',
  onSrc.includes('registerSaveFragment') && !onSrc.includes('saveGame('), '');

// --- 1. Registry: đúng 10 hint, câu chữ đọc được --------------------------
check('ONBOARD_HINT_IDS: đúng 10 id duy nhất, đủ 10 tính năng',
  m.ONBOARD_HINT_IDS.length === 10 && new Set(m.ONBOARD_HINT_IDS).size === 10
  && ['vehicle', 'gun', 'radio', 'market', 'cold', 'generator', 'animal', 'horde', 'craft', 'fishing'].every((id) => m.ONBOARD_HINT_IDS.includes(id)),
  String(m.ONBOARD_HINT_IDS.length));
check('ONBOARD_HINTS: đủ 10 câu, đều bắt đầu bằng 💡, dài ≤ 110 ký tự (đọc kịp 5s)',
  Object.keys(m.ONBOARD_HINTS).length === 10
  && Object.values(m.ONBOARD_HINTS).every((t) => typeof t === 'string' && t.startsWith('💡') && t.length > 20 && t.length <= 110),
  '');
check('ONBOARD_HINTS: câu xe nhắc [E] + xăng, câu cá nhắc Giun, câu chợ nhắc cuối tuần 07:00–17:00',
  m.ONBOARD_HINTS.vehicle.includes('[E]') && m.ONBOARD_HINTS.vehicle.includes('xăng')
  && m.ONBOARD_HINTS.fishing.includes('Giun') && m.ONBOARD_HINTS.market.includes('cuối tuần')
  && m.ONBOARD_HINTS.market.includes('07:00'), '');

// --- 2. Cờ đã hiện: sanitize + mark + should ------------------------------
check('sanitizeHintsShown: lọc id lạ + bỏ trùng, giữ thứ tự; null/không phải mảng -> []',
  JSON.stringify(m.sanitizeHintsShown(['vehicle', 'gun', 'vehicle', 'xxx', 1, null])) === JSON.stringify(['vehicle', 'gun'])
  && JSON.stringify(m.sanitizeHintsShown(null)) === '[]'
  && JSON.stringify(m.sanitizeHintsShown('vehicle')) === '[]'
  && JSON.stringify(m.sanitizeHintsShown([])) === '[]', '');
check('markHintShown: chưa hiện thì thêm, hiện rồi thì không nhân đôi, không mutate đầu vào',
  (() => {
    const a = ['vehicle'];
    const b = m.markHintShown(a, 'gun');
    const c = m.markHintShown(b, 'gun');
    return a.length === 1 && b.length === 2 && c.length === 2 && b.includes('gun');
  })(), '');
check('shouldShowHint/isHintShown: chưa hiện -> true, đã hiện -> false',
  m.shouldShowHint([], 'vehicle') && !m.shouldShowHint(['vehicle'], 'vehicle')
  && m.isHintShown(['vehicle'], 'vehicle') && !m.isHintShown([], 'vehicle'), '');

// --- 3. Vị trí/bầy: biên bán kính + số lượng -------------------------------
check('withinRadius: đúng biên (6m: 6 -> true, 6.01 -> false), dùng bình phương khoảng cách',
  m.withinRadius(0, 0, 6, 0, 6) && !m.withinRadius(0, 0, 6.01, 0, 6) && m.withinRadius(0, 0, 3, 4, 5), '');
check('countWithinRadius: đếm đúng số điểm trong vòng',
  m.countWithinRadius([{ x: 1, z: 0 }, { x: 29, z: 0 }, { x: 31, z: 0 }], 0, 0, 30) === 2, '');
check('isHorde: 4 -> false, 5 -> true, 0 -> false (ngưỡng 5 con trong 30m)',
  !m.isHorde(4) && m.isHorde(5) && !m.isHorde(0) && m.ONBOARD_HORDE_MIN_COUNT === 5, '');
check('Bán kính kích hoạt: xe 6m, máy phát 8m, thú 10m, chợ 30m, bầy 30m',
  m.ONBOARD_VEHICLE_RADIUS_M === 6 && m.ONBOARD_GENERATOR_RADIUS_M === 8
  && m.ONBOARD_ANIMAL_RADIUS_M === 10 && m.ONBOARD_MARKET_RADIUS_M === 30
  && m.ONBOARD_HORDE_RADIUS_M === 30, '');
check('ONBOARD_HINT_MS = TOAST_HINT_MS = 5000 (1 chỗ quyết, dài hơn toast thường 2450ms)',
  m.ONBOARD_HINT_MS === 5000 && m.TOAST_HINT_MS === 5000 && m.ONBOARD_HINT_MS === m.TOAST_HINT_MS, '');

// --- 4. Toast mức hint ------------------------------------------------------
check('toastlog3d: ToastLevel có hint, lifetime 5000, nhãn Gợi ý, class toastlog-hint',
  m.toastLifetimeMs('hint') === 5000 && m.TOAST_LEVEL_LABEL.hint === 'Gợi ý'
  && m.TOAST_LEVEL_CLASS.hint === 'toastlog-hint'
  && m.toastLifetimeMs('normal') === 2450 && m.toastLifetimeMs('critical') === 7000, '');
check('main3d: showToast gắn class toast-hint cho mức hint (không dùng class critical)',
  main3d.includes("level === 'hint' ? ' toast-hint' : ''"), '');
check('main3d: showOnboardHint đánh dấu cờ rồi bắn đúng text qua mức hint',
  main3d.includes('function showOnboardHint(id: OnboardHintId)') && main3d.includes('hintsShown = markHintShown(hintsShown, id)')
  && main3d.includes("showToast(onboardHintText(id, isTouchDevice), 'hint')"), '');

// --- 5. Nối dây: 3 hook hành động + kiểm tra theo vị trí -------------------
check('main3d: cầm súng lần đầu -> hint gun (chỉ súng, không phải cận chiến)',
  main3d.includes("if (state.equippedId && !def.melee) showOnboardHint('gun');"), '');
check('main3d: mở radio lần đầu -> hint radio, mở chế tạo lần đầu -> hint craft',
  main3d.includes("showOnboardHint('radio')") && main3d.includes("showOnboardHint('craft')")
  && main3d.slice(main3d.indexOf('function renderRadioModal')).slice(0, 200).includes("showOnboardHint('radio')")
  && main3d.slice(main3d.indexOf('function renderCraftModal')).slice(0, 200).includes("showOnboardHint('craft')"), '');
check('main3d: syncHud gọi checkOnboardHints mỗi khung hình (throttle trong hàm)',
  main3d.includes('checkOnboardHints();') && main3d.includes('function checkOnboardHints(force = false)'), '');
check('main3d: checkOnboardHints kiểm đủ 7 gợi ý theo vị trí/trạng thái',
  ['vehicle', 'generator', 'animal', 'horde', 'market', 'fishing', 'cold'].every((id) => main3d.slice(main3d.indexOf('function checkOnboardHints')).slice(0, 2200).includes(`'${id}'`)), '');
check('main3d: checkOnboardHints không chạy ở menu, throttle 1s, bỏ qua xe khi đang lái',
  main3d.includes("if (gamePhase !== 'playing') return;")
  && main3d.includes('now - lastOnboardCheckMs < ONBOARD_CHECK_THROTTLE_MS')
  && main3d.includes('!drivingVehicle && vehicleMgr.findNearest'), '');
check('main3d: nhân vật mới reset cờ hint về [] (hiện lại từ đầu)',
  main3d.includes('hintsShown = [];'), '');

// --- 6. Save fragment -------------------------------------------------------
check('onboard3d: đăng ký fragment onboard, keys [hintsShown], phase main, restore sanitize',
  onSrc.includes("id: 'onboard'") && onSrc.includes("keys: ['hintsShown']") && onSrc.includes("phase: 'main'")
  && onSrc.includes('sanitizeHintsShown(data.hintsShown)'), '');
check('main3d: boot đăng ký fragment onboard + save ctx có host onboard',
  main3d.includes('registerOnboardSave();') && main3d.includes('onboard: onboardSaveHost,'), '');
check('save3d: SaveCtx có onboard?: OnboardSaveHost',
  saveSrc.includes('onboard?: OnboardSaveHost'), '');
check('check_save3d: fragment onboard đăng ký cuối sau appearance (EXPECTED_IDS/KEYS)',
  checkSave.includes("'onboard'") && checkSave.indexOf("'onboard'") > checkSave.indexOf("'appearance'"), '');

// --- 7. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS onboard`,
    html.includes('/* UI đợt 10: onboard'), 'no marker');
  check(`${label}: .toast-hint viền vàng + animation 5s riêng`,
    html.includes('.toast-hint') && html.includes('border: 1px solid #f7d37a')
    && html.includes('animation: fadeToastHint 5s forwards') && html.includes('@keyframes fadeToastHint'), 'missing');
  check(`${label}: .toastlog-hint vàng trong nhật ký`,
    html.includes('.toastlog-hint { color: #f7d37a; }'), 'missing');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 8. Autotest + wiring ---------------------------------------------------
check('autotest: có test onboard (NAMES + dispatch + method)',
  autoSrc.includes("'onboard'") && autoSrc.includes('onboard: () => this.autotestOnboard()')
  && autoSrc.includes('async autotestOnboard()'), '');
check('autotest: onboard kiểm hint xe hiện 1 lần + quay lại không hiện lại + tab Thông báo [J] + hint craft',
  autoSrc.slice(autoSrc.indexOf('async autotestOnboard')).includes("hintCount('vehicle') !== 1")
  && autoSrc.slice(autoSrc.indexOf('async autotestOnboard')).includes("toast-hint")
  && autoSrc.slice(autoSrc.indexOf('async autotestOnboard')).includes("quest-tab-toasts")
  && autoSrc.slice(autoSrc.indexOf('async autotestOnboard')).includes("hintCount('craft') !== 1")
  && autoSrc.slice(autoSrc.indexOf('async autotestOnboard')).includes('checkOnboardHints(true)'), '');
check('wiring: check_autotest3d liệt kê onboard (onboard là test thứ 72)',
  autoSrc.includes("'onboard'"), '');
check('wiring: check_all đăng ký check_onboard3d.mjs', checkAll.includes('check_onboard3d.mjs'), 'not registered');
check('README: có mục onboarding theo ngữ cảnh', readme.toLowerCase().includes('onboarding') && readme.includes('check_onboard3d.mjs'), 'README not updated');

console.log(`\nonboard3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
