// check_hudwrap3d.mjs — đợt 27 việc 2/4: WRAP BOT-BTNS MÀN NGẮN +
// PROMPT DESKTOP 166→180px (bugfix: hudoverlap FAIL ở 1396×450).
// Nguyên nhân thật (audit HUD đợt 27): block màn ngắn chặn #hud-bot
// max-width 340px cho mọi chiều rộng, nhưng .bot-btns gốc là nowrap
// (chỉ wrap trong @media ≤900px) nên ở 1396×450 hàng 10 nút 1 dòng
// ~830px tràn khỏi panel 340px, autotest báo nút Túi [I] bị cắt.
// Fix (index.html, sync 3d.html): thêm `.bot-btns { flex-wrap: wrap; }`
// vào block màn ngắn → 3 hàng như 844×390, #hud-bot cao ~162px, mép
// trên y 278 ở 1396×450 (vẫn ≥ 215). Tác dụng phụ: prompt 166px
// (đáy y 284) đè bot 6px — và ở desktop 844×390 cũng đè 6px latent
// (promptbag chỉ đo touch nên không thấy) — nên nâng prompt desktop
// lên 180px → đáy y 270, khe 8px ở cả 1396×450 lẫn 844×390 desktop;
// ngưỡng khe desktop trong autotest promptbag 30px → 6px (hình học
// cố định theo CSS, khe 8px đo thật).
// Đo thật trước sửa (driver hudwrap-driver.js, branch dist master
// 0d728abf): hudoverlap FAIL "nút 🎒 Túi [I] bị cắt khỏi #hud-bot
// (1396×450)", bot-btns nowrap 1 hàng, bot y 346 h 94; 844×390
// desktop hudoverlap PASS nhưng prompt đè #hud-bot 114×6px.
// Test 138 (đợt 27 — merge lô đánh lại số nếu cần).
// Run: node scripts/check_hudwrap3d.mjs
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

// --- 2. Wrap bot-btns ở block màn ngắn ---------------------------------------
const shortPlain = mediaBlocks('(max-height: 500px)');
check('block màn ngắn gốc có .bot-btns { flex-wrap: wrap; } (10 nút 1 dòng ~830px không còn tràn #hud-bot 340px ở vw > 900)',
  shortPlain.includes('.bot-btns { flex-wrap: wrap; }'), '');
check('rule wrap đứng trong block màn ngắn gốc, không phải chỉ trong @media ≤900px',
  shortPlain.indexOf('.bot-btns { flex-wrap: wrap; }') >= 0
  && shortPlain.indexOf('#hud-bot { max-width: 340px; }') >= 0, '');
check('rule gap/padding màn ngắn giữ nguyên dòng riêng (pin hudoverlap)',
  shortPlain.includes('.bot-btns { gap: 4px; padding: 5px 6px; }'), '');
check('comment CSS giải thích nguyên nhân wrap (nowrap + 340px → Túi bị cắt ở 1396×450)',
  html.includes('Đợt 27 — hudwrap') && html.includes('1396×450') && html.includes('nút Túi bị cắt'), '');

// --- 3. Prompt desktop 166 → 180px --------------------------------------------
check('block màn ngắn gốc có #interact-prompt bottom 180px (bot 3 hàng cao 162px, mép trên y 278 — 166px đè 6px)',
  shortPlain.includes('#interact-prompt { bottom: 180px; }'), '');
check('block coarse vẫn giữ #interact-prompt bottom 250px cho touch (không động)',
  mediaBlocks('(max-height: 500px) and (pointer: coarse)').includes('#interact-prompt { bottom: 250px; }'), '');

// --- 4. Autotest: hudoverlap kiểm nút trong panel + promptbag khe ≥ 6px -------
const hovFn = autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'));
check('autotest hudoverlap kiểm mọi nút .bot-btns gọn trong #hud-bot (bắt đúng lỗi 1396×450)',
  hovFn.includes('bị cắt khỏi #hud-bot') && hovFn.includes('vw >= 800'), '');
const pbFn = autoSrc.slice(autoSrc.indexOf('async autotestPromptbag'));
check('autotest promptbag assert prompt desktop 180px + khe #hud-bot ≥ 6px (không còn 166px / 30px thời bot 1 hàng)',
  pbFn.includes("bottom: 180px") && pbFn.includes('bot.top - pr.bottom < 6')
  && !pbFn.includes("bottom: 166px") && !pbFn.includes('bot.top - pr.bottom < 30'), '');
check("EXPECTED_AUTOTESTS vẫn có 'hudoverlap' + 'promptbag' (không thêm autotest mới — dùng lại 2 autotest cũ)",
  checkAutotest.includes("'hudoverlap'") && checkAutotest.includes("'promptbag'"), '');
check('check_all.mjs đăng ký check_hudwrap3d.mjs sau check_promptbag3d.mjs',
  checkAll.includes("'check_hudwrap3d.mjs',")
  && checkAll.indexOf('check_hudwrap3d.mjs') > checkAll.indexOf('check_promptbag3d.mjs'), '');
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
