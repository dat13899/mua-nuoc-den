// check_toastfix3d.mjs — cụm toast + #hud-env title (audit HUD đợt 20,
// vừa + nhỏ): (a) #toast-wrap không có width nên fixed + left:50%
// shrink-to-fit chỉ còn 100vw-50% = 195px ở 390px — toast dài thành
// cột hẹp 195×99px che cả 2 panel trên. Fix width min(420px,
// 100vw-24px); max-width suông KHÔNG đủ vì nó không nới available
// width của shrink-to-fit (đã đo thật bằng probe: toast dài trước
// fix 195×82px, che 7.790px² #hud-tl + 8.528px² #hud-tr ở 390×844).
// (b) toast z-35 < backdrop modal 45 nên toast (kể cả nghiêm trọng
// 7s) chạy hết sau backdrop khi modal mở; fix z-index 46 — trên
// backdrop, dưới overlay menu fullscreen 50. (c) #hud-env không có
// title — dòng cắt "…" không đọc được phần cắt; fix title = toàn bộ
// chuỗi trong syncHud (như #hud-save/#hud-compass đã có title).
// Đo hình học render thật KHÔNG làm được ở node check — phần đó nằm
// trong autotest toastfix (browser): đo rect toast dài ở 390×844 +
// elementFromPoint chứng minh toast trên cùng khi modal mở.
// Fail-on-old: FAILS on master a9cac2db (toast-wrap không width,
// z-index 35, #hud-env không title).
// Run: node scripts/check_toastfix3d.mjs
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

const html = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');
const checkMoodstats = readFileSync('scripts/check_moodstats3d.mjs', 'utf8');

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. #toast-wrap: width + z-index -----------------------------------------
const wrapRule = html.slice(html.indexOf('#toast-wrap {'), html.indexOf('#toast-wrap {') + 1200);
check('#toast-wrap có width min(420px, calc(100vw - 24px)) (không chỉ max-width — max-width suông không nới shrink-to-fit)',
  wrapRule.includes('width: min(420px, calc(100vw - 24px));'), '');
check('#toast-wrap có max-width cùng giá trị (khóa cả 2 chiều)',
  wrapRule.includes('max-width: min(420px, calc(100vw - 24px));'), '');
check('#toast-wrap z-index 46 — trên backdrop modal 45, dưới overlay menu 50',
  wrapRule.includes('z-index: 46;'), '');
check('comment giải thích vì sao width (không phải max-width suông) + vì sao 46',
  wrapRule.includes('shrink-to-fit') && wrapRule.includes('46'), '');
check('.modal-backdrop z-index 45 giữ nguyên (không nâng cả modal theo)',
  html.includes('background: rgba(10, 14, 20, 0.65); backdrop-filter: blur(4px); z-index: 45;'), '');
check('.screen-overlay z-index 50 giữ nguyên (toast không trồi lên màn hình menu)',
  html.includes('position: fixed; inset: 0; z-index: 50;'), '');
check('thời gian sống toast không đổi (fadeToast 2.4s / critical 7s / hint 5s)',
  html.includes('animation: fadeToast 2.4s forwards;') && html.includes('animation: fadeToastCritical 7s forwards;')
  && html.includes('animation: fadeToastHint 5s forwards;'), '');

// --- 3. #hud-env title (main3d syncHud) --------------------------------------
check('main3d: hudEnv.title = hudEnv.textContent ngay sau dòng textContent (đồng bộ mỗi lần syncHud)',
  main3d.includes('hudEnv.title = hudEnv.textContent;')
  && main3d.indexOf('hudEnv.title = hudEnv.textContent;') > main3d.indexOf('hudEnv.textContent = `Thân nhiệt'), '');
check('main3d: dòng textContent #hud-env mới giữ nguyên (Thân nhiệt, không còn Ướt — feat-norain bỏ deep.wetness)',
  main3d.includes("hudEnv.textContent = `Thân nhiệt ${deep.tempC.toFixed(1)}°C"), '');
check('check_hudenv3d còn pin dòng textContent #hud-env mới (không phá check cũ)',
  readFileSync('scripts/check_hudenv3d.mjs', 'utf8').includes("hudEnv.textContent = `Thân nhiệt ${deep.tempC.toFixed(1)}°C"), '');

// --- 4. Autotest toastfix (test thứ 114) -------------------------------------
const methodSrc = autoSrc.slice(autoSrc.indexOf('async autotestToastfix'));
check('autotest: có test toastfix (NAMES + dispatch + method)',
  autoSrc.includes("'toastfix'") && autoSrc.includes('toastfix: () => this.autotestToastfix()')
  && autoSrc.includes('async autotestToastfix()'), '');
check('autotest: pin rule CSS #toast-wrap (width + max-width + z-index 46, backdrop 45, overlay 50)',
  methodSrc.includes("wrapDecl?.width") && methodSrc.includes("wrapDecl?.maxWidth")
  && methodSrc.includes("wrapDecl?.zIndex") && methodSrc.includes("backdropDecl?.zIndex")
  && methodSrc.includes("overlayDecl?.zIndex"), '');
check('autotest: normalize calc khi so width (CSSOM serialize calc(100vw - 24px) thành -24px + 100vw, so tuyệt đối FAIL oan)',
  methodSrc.includes("min(420px,-24px+100vw)"), '');
check('autotest: #hud-env title bằng textContent + chứa "Thân nhiệt"',
  methodSrc.includes("envEl.title !== envEl.textContent") && methodSrc.includes("includes('Thân nhiệt')"), '');
check('autotest: đo hình học thật toast dài ở portrait (rộng ≥ 300, ≤ 100vw-24, cao ≤ 70 — trước fix 195×82)',
  methodSrc.includes('tR.width < 300') && methodSrc.includes('tR.width > maxW + 1') && methodSrc.includes('tR.height > 70'), '');
check('autotest: mở modal túi + toast nghiêm trọng + elementsFromPoint chứng minh toast đứng trước backdrop trong thứ tự sơn',
  methodSrc.includes("btn-inv") && methodSrc.includes("toast-critical") && methodSrc.includes('elementsFromPoint')
  && methodSrc.includes("pointerEvents = 'auto'"), '');
check('autotest: dọn sạch sau test (clearToasts + closeAllModals)',
  methodSrc.includes('h.clearToasts()') && methodSrc.includes('h.closeAllModals()'), '');
check('wiring: check_autotest3d liệt kê toastfix (toastfix là test thứ 114)',
  checkAutotest.includes("'toastfix'"), '');
check('pin đuôi đã cập nhật: check_moodleplus3d + check_moodstats3d soi đuôi AUTOTEST_NAMES tới toastfix',
  checkMoodleplus.includes("'toastfix'") && checkMoodstats.includes("'toastfix'"), '');

// --- 5. Đăng ký check_all -------------------------------------------------------
check('check_all: đăng ký check_toastfix3d.mjs sau check_modalgrid3d.mjs (đợt 20 sau đợt 19)',
  checkAll.includes('check_toastfix3d.mjs')
  && checkAll.indexOf('check_toastfix3d.mjs') > checkAll.indexOf('check_modalgrid3d.mjs'), '');

console.log(`\ntoastfix3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
