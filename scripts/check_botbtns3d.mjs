// check_botbtns3d.mjs — hàng 10 nút .bot-btns bị cắt 2 đầu ở cửa sổ
// 901–~992px (vd 960×600 — nửa màn hình 1920px, rất thường gặp):
// .bot-btns rộng ~992px (đo thật trên master d346f6e9 bằng
// local-test/botbtns-measure.js: 901 cắt 39px/bên, 960 cắt 10px/bên,
// 1015 vừa), #hud-bot căn giữa + nút flex-shrink: 0 nên không co
// được. Chưa ai phát hiện vì không autotest nào đo hình học ở lớp
// viewport này (hudoverlap/hudbotfix chỉ đo khi vw ≥ 800 && vh ≤ 500).
// Fix: ở (min-width: 901px) and (max-width: 1020px) thu padding
// 5px 9px → 5px 5px, font 11.5 → 11px, gap 5 → 4px → hàng nút ~871px
// < 901px (đo thật sau sửa: 901/960/1015 đều cắt 0/0). Giữ 1 hàng,
// không động prompt [E] / hint-compact; desktop ≥1021px vẫn rule gốc
// (padding 5px 9px, font 11.5px).
// Đo hình học render thật KHÔNG làm được ở node check — phần đó nằm
// trong autotest botbtns (browser, 960×600 + 901×600): nút đầu/cuối
// không cắt khỏi viewport, desktop ≥1021px vẫn rule gốc.
// Fail-on-old: FAILS on master d346f6e9 (không có rule fix, hàng nút
// 992px — đo thật 960 cắt 10px/bên).
// Test 128 (số dự kiến — merge agent đánh lại nếu thứ tự gộp lệch).
// Run: node scripts/check_botbtns3d.mjs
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

// Lấy mọi khối @media theo điều kiện (quét dấu ngoặc để lấy đúng hết
// khối, không cắt nhầm ở @media kế tiếp) — cùng mẫu check_tutcombat3d.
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
const mediaBlock = mediaBlocks;

// Bỏ mọi khối @media khỏi CSS để chỉ còn rule top-level (rule gốc).
const stripMedia = (src) => {
  let out = '';
  let i = 0;
  for (;;) {
    const m = src.indexOf('@media ', i);
    if (m < 0) { out += src.slice(i); break; }
    out += src.slice(i, m);
    let depth = 0;
    let j = src.indexOf('{', m);
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') { depth--; if (depth === 0) break; }
    }
    i = j + 1;
  }
  return out;
};

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Rule fix ở 901–1020px ------------------------------------------------
const fixBlock = mediaBlock('(min-width: 901px) and (max-width: 1020px)');
check('có block @media (min-width: 901px) and (max-width: 1020px) cho fix',
  fixBlock.includes('@media (min-width: 901px) and (max-width: 1020px)'), '');
check('.hud-btn thu padding 5px 9px → 5px 5px trong block fix',
  fixBlock.includes('.hud-btn { padding: 5px 5px; font-size: 11px; }'), '');
check('.hud-btn thu font 11.5px → 11px trong block fix',
  fixBlock.includes('font-size: 11px;'), '');
check('.bot-btns thu gap 5px → 4px trong block fix',
  fixBlock.includes('.bot-btns { gap: 4px; padding: 5px 6px; }'), '');
check('block fix giữ 1 hàng (không wrap — wrap chỉ ở ≤900px)',
  !fixBlock.includes('flex-wrap: wrap'), '');
check('comment trong CSS giải thích số đo thật trước/sau (901 cắt 39px, 960 cắt 10px, sau sửa ~871px)',
  html.includes('901 cắt') && html.includes('960 cắt 10px') && html.includes('~871px'), '');
check('rule hint-line của đợt 22 trong cùng block còn nguyên (fix không động nó)',
  fixBlock.includes('.hint-line:not(.hint-compact) { display: none; }')
  && fixBlock.includes('.hint-compact { display: block; }'), '');

// --- 3. Không phá luật cũ -----------------------------------------------------
// Rule gốc .hud-btn (UI đợt 1 override, top-level, đứng sau rule gốc
// 6px 11px/12px nên thắng): desktop ≥1021px vẫn padding 5px 9px,
// font 11.5px. Lấy rule .hud-btn top-level CUỐI CÙNG (thắng cascade).
const topCss = stripMedia(html);
const topBtnRules = [...topCss.matchAll(/\.hud-btn \{[^}]*\}/g)].map((m) => m[0]);
const lastTopBtn = topBtnRules[topBtnRules.length - 1] ?? '';
check('rule gốc .hud-btn top-level cuối vẫn padding 5px 9px (desktop không đổi)',
  lastTopBtn.includes('padding: 5px 9px'), lastTopBtn);
check('rule gốc .hud-btn top-level cuối vẫn font-size 11.5px (desktop không đổi)',
  lastTopBtn.includes('font-size: 11.5px'), lastTopBtn);
check('màn ngắn: .hud-btn vẫn padding 5px 4px / font 10.5px (fix không động rule này)',
  mediaBlock('(max-height: 500px)').includes('.hud-btn { padding: 5px 4px; font-size: 10.5px; }'), '');
check('≤900px: .bot-btns vẫn wrap (fix không động rule này)',
  mediaBlock('(max-width: 900px)').includes('.bot-btns { flex-wrap: wrap; }'), '');

// --- 4. Autotest botbtns: hình học thật + wiring ----------------------------
check("AUTOTEST_NAMES có 'botbtns' (membership — không pin thứ tự đuôi)",
  autoSrc.includes("'botbtns',"), '');
check("dispatch map có botbtns -> autotestBotbtns",
  autoSrc.includes('botbtns: () => this.autotestBotbtns(),'), '');
check('autotest botbtns assert nút đầu không cắt trái ở 901–1020px',
  autoSrc.slice(autoSrc.indexOf('async autotestBotbtns')).includes('if (first.left < -1)'), '');
check('autotest botbtns assert nút cuối không cắt phải ở 901–1020px',
  autoSrc.slice(autoSrc.indexOf('async autotestBotbtns')).includes('if (last.right > vw + 1)'), '');
check('autotest botbtns assert desktop ≥1021px vẫn rule gốc (padding 5px 9px / font 11.5px)',
  autoSrc.slice(autoSrc.indexOf('async autotestBotbtns')).includes("cs.paddingLeft !== '9px'")
  && autoSrc.slice(autoSrc.indexOf('async autotestBotbtns')).includes("cs.fontSize !== '11.5px'"), '');
check("EXPECTED_AUTOTESTS có 'botbtns' (check_autotest3d giữ pin danh sách đầy đủ)",
  checkAutotest.includes("'botbtns'"), '');
check('check_all.mjs đăng ký check_botbtns3d.mjs',
  checkAll.includes("'check_botbtns3d.mjs',"), '');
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
