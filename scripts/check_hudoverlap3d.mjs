// check_hudoverlap3d.mjs — màn ngắn 844×390, #hud-bot đè #hud-tr (audit
// HUD đợt 18, CAO, tồn tại từ đợt 14): #hud-bot rộng 422px (hotbar 404 +
// 10 nút 3 hàng) đè 31px mép trái #hud-tr, che "Đang cầm:"/"Túi:".
// Fix thuần CSS trong @media (max-height: 500px): #hud-bot chặn
// max-width 340px (fixed left:50% nên rộng nó = nửa viewport, thu nhỏ
// nút KHÔNG làm hẹp container — bẫy đã đo: nút 10.5px mà container
// vẫn 422px), #hud-tr 232→220px, nút bottom 10.5px/padding 5px 4px/
// gap 4px, ô hotbar 60px khi rộng >640px. Đo thật 844×390: #hud-bot
// x 252–592, #hud-tr x 614–834, chồng lấn 0, khe 22px hai bên, mép trên
// y 218 (qua đáy cụm cảm ứng landscape 210). 640×390 vẫn đè 58px
// (bản hẹp không tách ngang được, chỉ cải thiện từ 83px). Kèm đồng bộ
// fallback rộng moodle 232→220px (main3d) — vẫn 6 ô/hàng.
// Fail-on-old: FAILS on master c83a364e (chưa có max-width 340px,
// #hud-tr còn 232px).
// Run: node scripts/check_hudoverlap3d.mjs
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
const checkHudlayout2 = readFileSync('scripts/check_hudlayout23d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Rule màn ngắn trong @media (max-height: 500px) -----------------------
check('màn ngắn: #hud-bot chặn max-width 340px (không thu nhỏ nút suông)',
  html.includes('#hud-bot { max-width: 340px; }'), '');
check('màn ngắn: #hud-tr 232→220px (không còn rule 232px)',
  html.includes('#hud-tr { width: 220px; max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px); overflow-y: auto; gap: 5px; }')
  && !html.includes('#hud-tr { width: 232px;'), '');
check('màn ngắn: nút bottom nhỏ lại — font 10.5px, padding 5px 4px, gap 4px, vẫn cao 30px',
  html.includes('.hud-btn { padding: 5px 4px; font-size: 10.5px; }')
  && html.includes('.bot-btns { gap: 4px; padding: 5px 6px; }')
  && !html.includes('.hud-btn { padding: 5px 4px; font-size: 10.5px; min-height: 34px; }'), '');
check('màn ngắn rộng >640px: ô hotbar 60px + tên ô tối đa 52px (hotbar 334px vừa trong #hud-bot 340px)',
  html.includes('@media (max-height: 500px) and (min-width: 641px)')
  && html.includes('.hotbar-slot { min-width: 60px; }')
  && html.includes('.hotbar-slot .hb-name { max-width: 52px; }'), '');
check('màn ngắn: comment giải thích bẫy max-width (rộng container = nửa viewport)',
  html.includes('Đợt 18 — hudoverlap') && html.includes('max-width\n         340px') && html.includes('nửa viewport'), '');
check('desktop/portrait không đổi: hotbar base 74px, nút base 11.5px/padding 5px 9px còn nguyên',
  html.includes('min-width: 74px; min-height: 34px;') && html.includes('padding: 5px 9px; font-size: 11.5px; min-height: 30px;'), '');

// --- 3. Đồng bộ fallback rộng moodle -----------------------------------------
check('main3d: fallback rộng moodle màn ngắn 232→220px (vẫn 6 ô/hàng)',
  main3d.includes("window.innerHeight <= 500 ? 220 : 248"), '');
check('pin liên quan đã cập nhật: check_hudlayout23d pin #hud-tr 220px, check_moodleplus3d pin 220px = 6 ô',
  checkHudlayout2.includes('#hud-tr { width: 220px;') && !checkHudlayout2.includes('width: 232px')
  && checkMoodleplus.includes('220px màn ngắn') && checkMoodleplus.includes('m.moodleVisibleMax(220, 1) === 6'), '');

// --- 4. Autotest hudoverlap (test thứ 104) ------------------------------------
check('autotest: có test hudoverlap (NAMES + dispatch + method)',
  autoSrc.includes("'hudoverlap'") && autoSrc.includes('hudoverlap: () => this.autotestHudoverlap()')
  && autoSrc.includes('async autotestHudoverlap()'), '');
check('autotest: kiểm rule CSS qua stylesheet + đo hình học khi vw ≥ 800 (không đè, khe ≥ 8px, mép trên ≥ 215, nút không bị cắt)',
  autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('document.styleSheets')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('vw >= 800')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('#hud-bot vẫn đè #hud-tr')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('khe #hud-bot/#hud-tr')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('mép trên y')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap')).includes('bị cắt khỏi #hud-bot'), '');
check('wiring: check_autotest3d liệt kê hudoverlap (hudoverlap là test thứ 104)',
  checkAutotest.includes("'hudoverlap'"), '');

// --- 5. Đăng ký check_all -------------------------------------------------------
check('check_all: đăng ký check_hudoverlap3d.mjs sau check_lootqty3d.mjs (đợt 18 sau đợt 17)',
  checkAll.includes('check_hudoverlap3d.mjs')
  && checkAll.indexOf('check_hudoverlap3d.mjs') > checkAll.indexOf('check_lootqty3d.mjs'), '');

console.log(`\nhudoverlap3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
