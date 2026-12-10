// check_safezone3d.mjs — safe zone mobile (audit HUD đợt 20, CAO):
// meta viewport thiếu viewport-fit=cover nên cả 3 chỗ
// env(safe-area-inset-*) đều = 0 trên máy tai thỏ, và #mobile-touch
// không dùng env() ở breakpoint nào — HUD trên chui dưới notch,
// joystick/nút chạm home indicator. Fix: (a) meta viewport thêm
// viewport-fit=cover (index.html + 3d.html đồng nhất); (b) rule gốc
// #mobile-touch chừa inset trái/phải (max(20px, env())) + đáy
// calc(104px + env(bottom)); (c) 2 override padding-bottom thành
// calc(226px + env(bottom)) portrait ≤640px và calc(180px +
// env(bottom)) màn ngắn. Không notch thì env() = 0 nên số đo y hệt
// cũ (104/226/180px). Check này pin rule CSS + meta; đo hình học
// thật nằm trong autotest safezone (browser): meta qua DOM, rule qua
// CSSOM, padding tính được qua getComputedStyle.
// Fail-on-old: FAILS on master a9cac2db (meta không có
// viewport-fit=cover, #mobile-touch không có env() nào).
// Run: node scripts/check_safezone3d.mjs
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
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');
const checkMoodstats = readFileSync('scripts/check_moodstats3d.mjs', 'utf8');
const checkHudlayout2 = readFileSync('scripts/check_hudlayout23d.mjs', 'utf8');

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Meta viewport có viewport-fit=cover ---------------------------------
const metaViewport = html.match(/<meta name="viewport" content="([^"]+)"\s*\/>/)?.[1] ?? '';
check('meta viewport có viewport-fit=cover (không có thì env(safe-area-inset-*) = 0 trên máy tai thỏ)',
  metaViewport.includes('viewport-fit=cover'), metaViewport);
check('meta viewport vẫn giữ width/device-width + maximum-scale + user-scalable=no (không đụng phần cũ)',
  metaViewport.includes('width=device-width') && metaViewport.includes('maximum-scale=1.0')
  && metaViewport.includes('user-scalable=no'), metaViewport);

// --- 3. Rule gốc #mobile-touch dùng env() cả 3 phía --------------------------
const mtBaseStart = html.indexOf('    #mobile-touch {');
const mtBaseRule = mtBaseStart >= 0 ? html.slice(mtBaseStart, html.indexOf('}', mtBaseStart) + 1) : '';
check('rule gốc #mobile-touch chừa inset trái (joystick không chui dưới mép vuốt trái)',
  mtBaseRule.includes('padding-left: max(20px, env(safe-area-inset-left))'), '');
check('rule gốc #mobile-touch chừa inset phải (cụm nút không chui dưới mép vuốt phải)',
  mtBaseRule.includes('padding-right: max(20px, env(safe-area-inset-right))'), '');
check('rule gốc #mobile-touch chừa inset-bottom (không chạm home indicator)',
  mtBaseRule.includes('padding-bottom: calc(104px + env(safe-area-inset-bottom))'), '');
check('rule gốc giữ shorthand cũ padding: 18px 20px 104px (số gốc khi inset = 0 không đổi)',
  mtBaseRule.includes('padding: 18px 20px 104px;'), '');

// --- 4. Override 2 breakpoint cộng thêm inset-bottom -------------------------
check('portrait ≤640px: #mobile-touch padding-bottom calc(226px + env(safe-area-inset-bottom))',
  html.includes('#mobile-touch { padding-bottom: calc(226px + env(safe-area-inset-bottom)); }'), '');
check('màn ngắn: #mobile-touch padding-bottom calc(180px + env(safe-area-inset-bottom)) + vẫn dồn trái (justify-content: flex-start)',
  html.includes('#mobile-touch { padding-bottom: calc(180px + env(safe-area-inset-bottom)); justify-content: flex-start; gap: 16px; }'), '');
check('không còn rule cũ thiếu env(): padding-bottom: 226px / 180px trần đã biến mất',
  !html.includes('#mobile-touch { padding-bottom: 226px; }')
  && !html.includes('#mobile-touch { padding-bottom: 180px;'), '');
check('comment giải thích safezone có mặt ở rule gốc (viewport-fit=cover + env() = 0 khi không notch)',
  html.includes('Đợt 20 — safezone') && html.includes('viewport-fit=cover'), '');

// --- 5. Hồi quy: panel HUD trên vẫn dùng env() như cũ -------------------------
check('#hud-tl/#hud-tr/#hud-bot vẫn chừa safe-area như cũ (không đụng)',
  html.includes('#hud-tl { top: max(10px, env(safe-area-inset-top)); left: max(10px, env(safe-area-inset-left))')
  && html.includes('#hud-tr { top: max(10px, env(safe-area-inset-top)); right: max(10px, env(safe-area-inset-right))')
  && html.includes('#hud-bot { bottom: max(10px, env(safe-area-inset-bottom)); }'), '');

// --- 6. Autotest safezone (test thứ 113) --------------------------------------
const methodSrc = autoSrc.slice(autoSrc.indexOf('async autotestSafezone'));
check('autotest: có test safezone (NAMES + dispatch + method)',
  autoSrc.includes("'safezone'") && autoSrc.includes('safezone: () => this.autotestSafezone()')
  && autoSrc.includes('async autotestSafezone()'), '');
check('autotest: assert meta viewport chứa viewport-fit=cover qua DOM',
  methodSrc.includes('meta[name="viewport"]') && methodSrc.includes('viewport-fit=cover'), '');
check('autotest: đọc rule #mobile-touch qua CSSOM ở cả 3 breakpoint (gốc + max-width: 640px + max-height: 500px)',
  methodSrc.includes('cssRules') && methodSrc.includes("buckets.get('(max-width: 640px)')")
  && methodSrc.includes("buckets.get('(max-height: 500px)')")
  && methodSrc.includes('safe-area-inset-left') && methodSrc.includes('safe-area-inset-bottom'), '');
check('autotest: đo padding tính được qua getComputedStyle + số gốc theo viewport (104/226/180px khi inset = 0)',
  methodSrc.includes('getComputedStyle') && methodSrc.includes('expBottom')
  && methodSrc.includes('vh <= 500 ? 180 : vw <= 640 ? 226 : 104'), '');
check('wiring: check_autotest3d liệt kê safezone (safezone là test thứ 113)',
  checkAutotest.includes("'safezone'"), '');
check('pin đuôi đã cập nhật: check_moodleplus3d + check_moodstats3d soi đuôi AUTOTEST_NAMES tới safezone',
  checkMoodleplus.includes("'safezone'") && checkMoodstats.includes("'safezone'"), '');

// --- 7. Check hudlayout23d đã tăng cường (không còn pin env() "có mặt" suông) --
check('pin liên quan đã cập nhật: check_hudlayout23d assert viewport-fit=cover + env() trong rule gốc #mobile-touch',
  checkHudlayout2.includes('viewport-fit=cover')
  && checkHudlayout2.includes('padding-left: max(20px, env(safe-area-inset-left))')
  && checkHudlayout2.includes('padding-bottom: calc(104px + env(safe-area-inset-bottom))'), '');
check('pin liên quan đã cập nhật: check_hudlayout23d pin 2 override padding-bottom dạng calc(226px/180px + env(bottom))',
  checkHudlayout2.includes('calc(226px + env(safe-area-inset-bottom))')
  && checkHudlayout2.includes('calc(180px + env(safe-area-inset-bottom))'), '');

// --- 8. Đăng ký check_all -------------------------------------------------------
check('check_all: đăng ký check_safezone3d.mjs sau check_moodlefix3d.mjs (đợt 20 sau đợt 19)',
  checkAll.includes('check_safezone3d.mjs')
  && checkAll.indexOf('check_safezone3d.mjs') > checkAll.indexOf('check_moodlefix3d.mjs'), '');

console.log(`\nsafezone3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
