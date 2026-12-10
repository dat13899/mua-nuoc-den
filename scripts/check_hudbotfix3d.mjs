// check_hudbotfix3d.mjs — sửa HỒI QUY do đợt 22 (tutcombat) gây ra:
// .hint-compact nằm trong #hud-bot làm #hud-bot cao thêm ~31px (dòng
// 25px + gap 6px) → mép trên y 187 < 215, đè cụm cảm ứng landscape ở
// 844×390 (autotest hudoverlap FAIL trên master dd653527, tái hiện
// bằng run-autotest-844.js: "mép trên y 187 < 215"). Thu gọn #hud-bot
// không đủ: bot-btns 3 hàng (hàng 1 đã 313px/328px) không gộp được 2
// hàng. Fix: ở màn ngắn + rộng ≥800px, .hint-compact thành
// position: fixed neo đỉnh màn hình (top 12px, giữa), còn #hud-bot bỏ
// transform để fixed neo đúng viewport (căn giữa bằng
// left: calc(50% - 170px), rộng đúng 340px nhờ max-width chặn
// shrink-to-fit). #hud-bot về cao 162px (hotbar 46 + gap 6 + bot-btns
// 110), mép trên y 218 như baseline đợt 18. Ở ≤640px dòng thu gọn vẫn
// nằm trong #hud-bot như cũ (portrait không có chỗ trống ở đỉnh).
// Đo hình học render thật KHÔNG làm được ở node check — phần đó nằm
// trong autotest hudbotfix (browser, 844×390 hasTouch): mép trên
// #hud-bot ≥ 215, compact fixed neo đỉnh y 12, không đè #hud-tl /
// #hud-tr / cụm nút cảm ứng, hudoverlap PASS lại ở 844×390.
// Fail-on-old: FAILS on master dd653527 (không có rule fix, #hud-bot
// mép trên y 187).
// Test 125 (đánh lại từ 123 dự kiến — gộp thứ ba đợt 23, sau farmyield 123 + interiorloot 124).
// Run: node scripts/check_hudbotfix3d.mjs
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
const checkHudlayout2 = readFileSync('scripts/check_hudlayout23d.mjs', 'utf8');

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

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Rule fix ở màn ngắn + rộng ≥800px ------------------------------------
const fixBlock = mediaBlock('(max-height: 500px) and (min-width: 800px)');
check('có block @media (max-height: 500px) and (min-width: 800px) cho fix',
  fixBlock.includes('@media (max-height: 500px) and (min-width: 800px)'), '');
check('#hud-bot bỏ transform trong block fix (để fixed của con neo đúng viewport)',
  fixBlock.includes('#hud-bot { transform: none; left: calc(50% - 170px); }'), '');
check('#hud-bot căn giữa bằng left calc(50% - 170px) — rộng đúng 340px nhờ max-width',
  fixBlock.includes('left: calc(50% - 170px)'), '');
check('.hint-compact position fixed + top 12px + giữa màn trong block fix',
  fixBlock.includes('.hint-compact { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 20; }'), '');
check('comment trong CSS giải thích vì sao bỏ transform (fixed của con neo theo #hud-bot có transform)',
  html.includes('transform: translateX(-50%) nên fixed của con sẽ neo theo')
  && html.includes('bỏ transform ở đây và căn giữa bằng'), '');

// --- 3. Không phá luật cũ -----------------------------------------------------
check('màn ngắn: #hud-bot vẫn chặn max-width 340px (fix không động rule này)',
  mediaBlock('(max-height: 500px)').includes('#hud-bot { max-width: 340px; }'), '');
check('màn ngắn: .hint-compact vẫn display block sau .hint-line display none (đợt 22)',
  mediaBlock('(max-height: 500px)').includes('.hint-line { display: none; }')
  && mediaBlock('(max-height: 500px)').indexOf('.hint-compact { display: block; }') > mediaBlock('(max-height: 500px)').indexOf('.hint-line { display: none; }'), '');
check('≤640px: .hint-compact vẫn nằm trong #hud-bot (không áp rule fixed — portrait không có chỗ ở đỉnh)',
  !mediaBlock('(max-width: 640px)').includes('position: fixed'), '');
check('rule gốc .hint-compact mặc định ẩn giữ nguyên',
  html.includes('.hint-compact { display: none; }'), '');
check('phần tử .hint-compact vẫn nằm trong #hud-bot trong DOM (không dời ra ngoài)',
  (() => {
    const botOpen = html.indexOf('<div id="hud-bot">');
    const botClose = html.indexOf('\n    </div>', botOpen); // đóng #hud-bot (4 khoảng trắng; các con đóng bằng 6)
    return botOpen >= 0 && botClose > botOpen
      && html.slice(botOpen, botClose).includes('<div class="panel hint-line hint-compact">');
  })(), '');

// --- 4. Pin stale ở check_hudlayout23d đã cập nhật -----------------------------
check('check_hudlayout23d: rationale mép trên ~218 (ngưỡng 215) ở pin prompt 250px, không còn "mép trên 215" cũ',
  checkHudlayout2.includes('#hud-bot mép trên ~218, ngưỡng autotest 215')
  && !checkHudlayout2.includes('#hud-bot mép trên 215 nên 166px'), '');
check('check_hudlayout23d: rationale mép trên ~218 ở pin cụm cảm ứng 1 hàng',
  checkHudlayout2.includes('hotbar mép trên ~218, ngưỡng autotest 215'), '');

// --- 5. Autotest hudbotfix: hình học thật + wiring ----------------------------
check("AUTOTEST_NAMES có 'hudbotfix' (membership — không pin thứ tự đuôi)",
  autoSrc.includes("'hudbotfix',"), '');
check("dispatch map có hudbotfix -> autotestHudbotfix",
  autoSrc.includes('hudbotfix: () => this.autotestHudbotfix(),'), '');
check('autotest hudbotfix assert mép trên #hud-bot ≥ 215 ở màn ngắn rộng',
  autoSrc.slice(autoSrc.indexOf('async autotestHudbotfix')).includes('if (bot.top < 215)'), '');
check('autotest hudbotfix assert .hint-compact fixed + neo đỉnh y 12',
  autoSrc.slice(autoSrc.indexOf('async autotestHudbotfix')).includes("getComputedStyle(compact).position !== 'fixed'")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudbotfix')).includes('Math.abs(cb.top - 12) > 2'), '');
check('autotest hudbotfix assert compact không đè cụm nút cảm ứng',
  autoSrc.slice(autoSrc.indexOf('async autotestHudbotfix')).includes('.hint-compact đè cụm nút cảm ứng'), '');
check('autotest hudoverlap gom rule theo từng property (putDecl) — block fix mới có rule #hud-bot riêng (transform/left) không được ghi đè mất max-width 340px của block màn ngắn gốc',
  autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes('putDecl')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudoverlap'), autoSrc.indexOf('async autotestHudbotfix')).includes("m.set(p, style.getPropertyValue(p))"), '');
check("EXPECTED_AUTOTESTS có 'hudbotfix' (check_autotest3d giữ pin danh sách đầy đủ)",
  checkAutotest.includes("'hudbotfix'"), '');
check('check_all.mjs đăng ký check_hudbotfix3d.mjs',
  checkAll.includes("'check_hudbotfix3d.mjs',"), '');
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
