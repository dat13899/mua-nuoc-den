// check_promptbag3d.mjs — đợt 26 việc 3/4: PROMPT [E] TÁCH DESKTOP/TOUCH
// + DÒNG TÚI NOWRAP (bugfix/regression do narrowhud đợt 25 làm nặng
// thêm). Đo thật trên master e5dd1a34 (driver promptbag-measure.js):
// - Prompt: 1396×450 desktop lùn bottom 250px → prompt y 169–200,
//   cách #hud-bot (mép trên y 346) tới 146px — lơ lửng giữa màn.
//   844×390 touch bottom 250px → đáy prompt y 140, qua đỉnh cụm
//   1 hàng (162) 22px, không đè (đúng thiết kế cũ cho touch).
//   1396×881 desktop bottom 152px, khe #hud-bot 16px — không đổi.
// - Dòng Túi: đo thật KHÔNG gãy ở 844×390 (chuỗi vừa khít 192px,
//   1 dòng mọi mức túi 1.2–15.0 kg) — khẳng định audit đợt 26 ước
//   sai chỗ "gãy ở ≥10,0 kg" ở 844; chỗ gãy thật chỉ còn lớp hẹp
//   641–799 (panel 150px, chuỗi ~190px → gãy mọi mức túi).
// Fix (index.html, sync 3d.html): block màn ngắn gốc 250px → 166px
// (desktop lùn 1396×450: prompt đáy y 284, khe #hud-bot 62px) +
// block mới @media (max-height: 500px) and (pointer: coarse) giữ
// 250px cho touch + #hud-bag-line nowrap/overflow hidden/ellipsis
// (mẫu dòng Đang cầm). Đợt 27 hudwrap: wrap bot-btns màn ngắn →
// #hud-bot cao 162px, mép trên y 278 ở 1396×450 nên prompt desktop
// nâng 166px → 180px (đáy y 270, khe #hud-bot 8px); ngưỡng khe
// desktop trong autotest 30px → 6px. Đo hình học render thật KHÔNG làm được ở
// node check — phần đó nằm trong autotest promptbag (browser):
// prompt bottom đúng theo từng loại thiết bị + dòng Túi 1 dòng
// khi tràn (narrow layer + túi 15,0 kg ở 844×390).
// Fail-on-old: FAILS on master e5dd1a34 (không có block coarse,
// không có #hud-bag-line).
// Test 136 (đợt 26, sau bandall 135 — nhánh này chèn sau nightzombie,
// merge agent xếp lại thứ tự khi gộp lô).
// Run: node scripts/check_promptbag3d.mjs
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

// Lấy khối @media theo điều kiện (quét dấu ngoặc để lấy đúng hết
// khối) — cùng mẫu check_hudbotfix3d / check_narrowhud3d.
const mediaBlocks = (cond) => {
  const out = [];
  const needle = `@media ${cond} {`;
  let from = 0;
  for (;;) {
    const start = html.indexOf(needle, from);
    if (start < 0) break;
    let depth = 0;
    let i = start + needle.length - 1; // tại '{' mở khối
    for (; i < html.length; i++) {
      if (html[i] === '{') depth++;
      else if (html[i] === '}') { depth--; if (depth === 0) break; }
    }
    out.push(html.slice(start, i + 1));
    from = i + 1;
  }
  return out.join('\n');
};

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Prompt [E] tách desktop / touch --------------------------------------
const shortPlain = mediaBlocks('(max-height: 500px)');
const shortCoarse = mediaBlocks('(max-height: 500px) and (pointer: coarse)');
check('block màn ngắn gốc có #interact-prompt bottom 180px (desktop lùn)',
  shortPlain.includes('#interact-prompt { bottom: 180px; }'), '');
check('block màn ngắn gốc KHÔNG còn bottom 250px (250px cũ đẩy prompt desktop lùn lên cao oan so với #hud-bot)',
  !shortPlain.includes('#interact-prompt { bottom: 250px; }'), '');
check('có block @media (max-height: 500px) and (pointer: coarse)',
  shortCoarse.includes('@media (max-height: 500px) and (pointer: coarse)'), '');
check('block coarse giữ #interact-prompt bottom 250px (touch 844×390: đáy prompt y 140, qua đỉnh cụm 162)',
  shortCoarse.includes('#interact-prompt { bottom: 250px; }'), '');
check('block coarse đứng sau block màn ngắn gốc (cùng specificity, rule sau thắng)',
  html.indexOf('@media (max-height: 500px) and (pointer: coarse)') > html.indexOf('@media (max-height: 500px) {'), '');
check('prompt gốc desktop 152px + portrait 240px không đổi',
  html.includes('bottom: 152px') && html.includes('#interact-prompt { bottom: 240px; }'), '');
check('comment CSS ghi số đo thật sau wrap đợt 27 (desktop lùn khe 8px, touch đáy y 140 qua cụm 162)',
  html.includes('cách #hud-bot tới 78px') && html.includes('đỉnh cụm (162) 22px'), '');

// --- 3. Dòng Túi nowrap --------------------------------------------------------
check('HTML: dòng Túi có id hud-bag-line, vẫn chứa #hud-weight + #hud-serum',
  html.includes('<div id="hud-bag-line">Túi: <span id="hud-weight">')
  && html.includes('Huyết thanh: <span id="hud-serum">'), '');
check('CSS: #hud-bag-line nowrap + overflow hidden + text-overflow ellipsis (mẫu dòng Đang cầm)',
  html.includes('#hud-bag-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }'), '');
check('dòng Đang cầm vẫn nowrap + ellipsis (không phá mẫu cũ)',
  html.includes('#hud-tr .tr-meta > div:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }'), '');
check('màn ngắn vẫn chỉ hiện 3 dòng tr-meta (div:nth-child(n+4) ẩn)',
  html.includes('#hud-tr .tr-meta > div:nth-child(n+4) { display: none; }'), '');

// --- 4. Autotest promptbag: hình học thật + wiring -----------------------------
check("AUTOTEST_NAMES có 'promptbag' (membership — không pin thứ tự đuôi)",
  autoSrc.includes("'promptbag',"), '');
check('dispatch map có promptbag -> autotestPromptbag',
  autoSrc.includes('promptbag: () => this.autotestPromptbag(),'), '');
const pbFn = autoSrc.slice(autoSrc.indexOf('async autotestPromptbag'));
check('autotest promptbag assert rule tách desktop 180px / touch 250px',
  pbFn.includes("bottom: 180px") && pbFn.includes("bottom: 250px"), '');
check('autotest promptbag assert dòng Túi 1 dòng khi tràn (narrow layer + túi 15,0 kg)',
  pbFn.includes('hud-bag-line') && pbFn.includes('15.0/12.0 kg'), '');
check('autotest promptbag assert prompt không đè #hud-bot / cụm cảm ứng',
  pbFn.includes('prompt vẫn đè #hud-bot') && pbFn.includes('prompt vẫn đè cụm nút cảm ứng'), '');
check("EXPECTED_AUTOTESTS có 'promptbag' (check_autotest3d giữ pin danh sách đầy đủ)",
  checkAutotest.includes("'promptbag'"), '');
check('check_all.mjs đăng ký check_promptbag3d.mjs',
  checkAll.includes("'check_promptbag3d.mjs',"), '');
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng — mỗi việc gộp sau đều thêm 1 entry và
// làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);

console.log(fail === 0 ? `\nPASS (${total}/${total})` : `\nFAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
