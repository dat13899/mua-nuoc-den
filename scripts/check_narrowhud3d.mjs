// check_narrowhud3d.mjs — đợt 25 việc 3/4: THIẾT KẾ LẠI HUD lớp màn
// ngắn hẹp 641–799×≤500 (iPhone 6/7/8/SE 667×375, Galaxy 740×360
// xoay ngang). Đo thật trên master 99adb202 (driver
// narrowhud-measure.js, hasTouch): #hud-bot cao 193px, mép trên y
// 187 → đè cụm cảm ứng 23px (đáy cụm y 210); #hud-bot rộng 334–340px
// → đè #hud-tr (220px) 77px ở 641, 64px ở 667, 50px ở 700, 1px ở
// 799. 844×390 vẫn tốt (mép trên 218, khe 22px) nên KHÔNG động lớp
// ≥800px. Fix (index.html, block @media (max-height: 500px) and
// (min-width: 641px) and (max-width: 799px)): ẩn .hint-compact →
// #hud-bot cao 162px, mép trên y 218; thu #hud-tr 220→150px; thu
// hotbar ô 60→48px (tên 52→40px); nút bottom font 10.5→10px, padding
// 5px 4px→5px 3px, gap 4→3px; chặn #hud-bot max-width 296px (hàng 4
// nút rộng nhất ~277px + padding 12px nên bot-btns vẫn 3 hàng).
// Đo hình học render thật KHÔNG làm được ở node check — phần đó nằm
// trong autotest narrowhud (browser, 641/700/799×390 hasTouch):
// mép trên #hud-bot ≥ 215, cao ≤ 170px (3 hàng), khe #hud-bot/#hud-tr
// ≥ 8px, không đè #hud-tr/cụm nút/joystick, .hint-compact ẩn, 10 nút
// gọn trong panel.
// Fail-on-old: FAILS on master 99adb202 (không có block hẹp).
// Test 132 (đánh lại từ 129 dự kiến — gộp thứ ba đợt 25, sau
// trashloot 130 + nightzombie 131; nhánh này append cuối danh sách
// vì 2 nhánh kia chưa có trên base, merge agent xếp lại thứ tự).
// Run: node scripts/check_narrowhud3d.mjs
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
// khối) — cùng mẫu check_hudbotfix3d.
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

// --- 2. Block hẹp mới --------------------------------------------------------
const narrowCond = '(max-height: 500px) and (min-width: 641px) and (max-width: 799px)';
const narrow = mediaBlocks(narrowCond);
check('có block @media hẹp 641–799×≤500',
  narrow.includes(`@media ${narrowCond}`), '');
check('.hint-compact display none trong block hẹp (ẩn dòng thu gọn — không còn chỗ neo đỉnh, trong flow thì #hud-bot cao thêm)',
  narrow.includes('.hint-compact { display: none; }'), '');
check('#hud-tr width 150px trong block hẹp (220→150px)',
  narrow.includes('#hud-tr { width: 150px; }'), '');
check('#hud-bot max-width 296px trong block hẹp (chặn cứng để hàng 4 nút vẫn 3 hàng)',
  narrow.includes('#hud-bot { max-width: 296px; }'), '');
check('.hotbar-slot min-width 48px trong block hẹp (ô 60→48px)',
  narrow.includes('.hotbar-slot { min-width: 48px; }'), '');
check('.hotbar-slot .hb-name max-width 40px trong block hẹp (tên 52→40px)',
  narrow.includes('.hotbar-slot .hb-name { max-width: 40px; }'), '');
check('.bot-btns gap 3px trong block hẹp (gap 4→3px)',
  narrow.includes('.bot-btns { gap: 3px; }'), '');
check('.hud-btn padding 5px 3px + font-size 10px trong block hẹp (10.5px/5px 4px → 10px/5px 3px)',
  narrow.includes('.hud-btn { padding: 5px 3px; font-size: 10px; }'), '');
check('comment trong CSS ghi số đo thật trước sửa (đè cụm 23px, đè #hud-tr 77/64/50/1px)',
  html.includes('đè cụm cảm ứng 23px') && html.includes('77px ở 641, 64px ở 667, 50px ở 700, 1px ở 799'), '');
check('block hẹp đứng sau block màn ngắn gốc + block min-width:641px (rule sau thắng)',
  html.indexOf(`@media ${narrowCond}`) > html.indexOf('@media (max-height: 500px) and (min-width: 641px)')
  && html.indexOf(`@media ${narrowCond}`) > html.indexOf('@media (max-height: 500px) {'), '');

// --- 3. Không phá luật cũ -----------------------------------------------------
check('màn ngắn rộng ≥800px: block hudbotfix còn nguyên (transform none + left calc(50% - 170px) + compact fixed top 12px)',
  mediaBlocks('(max-height: 500px) and (min-width: 800px)').includes('#hud-bot { transform: none; left: calc(50% - 170px); }')
  && mediaBlocks('(max-height: 500px) and (min-width: 800px)').includes('.hint-compact { position: fixed; top: 12px;'), '');
check('màn ngắn: #hud-tr vẫn 220px trong block gốc (block hẹp chỉ ghi đè ở 641–799px)',
  mediaBlocks('(max-height: 500px)').includes('#hud-tr { width: 220px; max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px); overflow-y: auto; gap: 5px; }'), '');
check('màn ngắn: #hud-bot vẫn chặn max-width 340px trong block gốc',
  mediaBlocks('(max-height: 500px)').includes('#hud-bot { max-width: 340px; }'), '');
check('≤640px: .hint-compact vẫn nằm trong #hud-bot (không áp rule ẩn — portrait không có chỗ ở đỉnh)',
  !mediaBlocks('(max-width: 640px)').includes('.hint-compact { display: none; }'), '');
check('rule gốc .hint-compact mặc định ẩn giữ nguyên',
  html.includes('.hint-compact { display: none; }'), '');

// --- 4. Autotest hudoverlap không bị block hẹp ghi đè pin ----------------------
// autotestHudoverlap gom rule theo từng property từ mọi @media
// (max-height: 500px) — block hẹp cũng chứa chuỗi đó nên phải loại
// trừ riêng, kẻo pin #hud-tr 220px / ô hotbar 60px / nút 10.5px bị
// ghi đè thành 150px / 48px / 10px và hudoverlap FAIL oan ở 844×390.
check('autotestHudoverlap loại trừ block hẹp khi gom rule (max-width: 799px)',
  autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes("if (r.conditionText.includes('max-width: 799px')) continue;"), '');
check('autotestHudoverlap vẫn pin #hud-tr 220px / ô hotbar 60px / nút 10.5px (không đổi pin sang số hẹp)',
  autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes("if (trW !== '220px')")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes("if (slotMin !== '60px')")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes("if (btnFont !== '10.5px')"), '');

// --- 5. Vùng hint thu gọn (hudbotfix + tutcombat) trừ lớp hẹp -----------------
// Lớp 641–799×≤500 ẩn .hint-compact nên 2 autotest cũ không được đòi
// nó display block ở lớp này nữa.
for (const fn of ['autotestHudbotfix', 'autotestTutcombat']) {
  const body = autoSrc.slice(autoSrc.indexOf(`async ${fn}`), autoSrc.indexOf(`async ${fn}`) + 12000);
  check(`${fn}: compactZone trừ lớp hẹp 641–799×≤500`,
    body.includes("const compactZone = vw <= 640 || (vh <= 500 && vw >= 800) || (vw >= 901 && vw <= 1020);"), '');
  check(`${fn}: không còn compactZone cũ (vh <= 500 mọi vw)`,
    !body.includes('const compactZone = vw <= 640 || vh <= 500 || (vw >= 901 && vw <= 1020);'), '');
}

// --- 6. Autotest narrowhud: hình học thật + wiring -----------------------------
check("AUTOTEST_NAMES có 'narrowhud' (membership — không pin thứ tự đuôi)",
  autoSrc.includes("'narrowhud',"), '');
check('dispatch map có narrowhud -> autotestNarrowhud',
  autoSrc.includes('narrowhud: () => this.autotestNarrowhud(),'), '');
const narrowFn = autoSrc.slice(autoSrc.indexOf('async autotestNarrowhud'));
check('autotest narrowhud assert mép trên #hud-bot ≥ 215 ở lớp hẹp',
  narrowFn.includes('if (bot.top < 215)'), '');
check('autotest narrowhud assert #hud-bot cao ≤ 170px (bot-btns vẫn 3 hàng)',
  narrowFn.includes('if (bot.height > 170)'), '');
check('autotest narrowhud assert khe #hud-bot/#hud-tr ≥ 8px',
  narrowFn.includes('if (tr.left - bot.right < 8)'), '');
check('autotest narrowhud assert .hint-compact ẩn ở lớp hẹp',
  narrowFn.includes("getComputedStyle(compact).display !== 'none'"), '');
check('autotest narrowhud assert không đè cụm nút cảm ứng + joystick',
  narrowFn.includes('#hud-bot vẫn đè cụm nút cảm ứng') && narrowFn.includes('#hud-bot vẫn đè joystick'), '');
check('autotest narrowhud chỉ gom rule block hẹp (max-width: 799px)',
  narrowFn.includes("!r.conditionText.includes('max-width: 799px')"), '');
check("EXPECTED_AUTOTESTS có 'narrowhud' (check_autotest3d giữ pin danh sách đầy đủ)",
  checkAutotest.includes("'narrowhud'"), '');
check('check_all.mjs đăng ký check_narrowhud3d.mjs',
  checkAll.includes("'check_narrowhud3d.mjs',"), '');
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
