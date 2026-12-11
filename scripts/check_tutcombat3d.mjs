// check_tutcombat3d.mjs — onboarding mobile đợt 22 (audit modal CAO-1 +
// CAO-2, audit HUD mục 2 + 5): (a) tutorial 5 bước không dạy đánh —
// thêm bước 6 "Đánh hạ 1 zombie [Click / ĐÁNH]", hoàn thành khi giết
// zombie đầu tiên (completeTut(5) trong onZombieKilled); (b) joystick
// đè tut-panel ở landscape màn hẹp 844×390 (joystick mép trên y≈106
// đè panel y≈92–206) — ẩn panel khi ≤900px × ≤500px theo mẫu gate
// #escape-panel; đợt 28 nới thêm màn ngang touch 901–1020px × ≤500px
// (vd 932×430, joystick vẫn che) khi isTouchDevice, desktop lùn cùng
// cỡ giữ panel (không có joystick). Cả 2 gate (tut + escape) nới cùng
// lúc, pin ở check này + check_hudmobile3d (gate escape).
// (c) hint-line thu gọn (di chuyển + combat + tương tác) hiện thay
// dòng đầy đủ ở màn ngắn/≤640px/vùng cắt 901–1020px
// (dòng đầy đủ ~997px bị cắt 2 đầu ở 901–1017px, bị ẩn ở màn ngắn
// và ≤640px). Đo hình học render thật KHÔNG làm được ở node check —
// phần đó nằm trong autotest tutcombat (browser, 844×390): panel ẩn,
// hint thu gọn hiện, giết zombie thật → bước 6 hoàn thành.
// Fail-on-old: FAILS on master 67d4a6cf (tutorial 5 bước, không gate
// tut-panel, không có .hint-compact).
// Run: node scripts/check_tutcombat3d.mjs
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

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Tutorial 6 bước trong DOM -------------------------------------------
check('tut-panel có đủ 6 bước tut-0..tut-5',
  [0, 1, 2, 3, 4, 5].every((i) => html.includes(`id="tut-${i}"`)), '');
check('bước 6 dạy combat: "Đánh hạ 1 zombie [Click / ĐÁNH]"',
  html.includes('id="tut-5">○ 6. Đánh hạ 1 zombie [Click / ĐÁNH]</div>'), '');
check('tiêu đề tutorial khởi đầu (0/6), không còn (0/5)',
  html.includes('id="tut-title">Nhiệm vụ mở đầu (0/6)</div>') && !html.includes('(0/5)'), '');
check('5 bước cũ giữ nguyên thứ tự + nội dung',
  html.includes('id="tut-0">▸ 1. Mở cửa nhà gần nhất [E]</div>')
  && html.includes('id="tut-1">○ 2. Lục tủ trong nhà, lấy đồ [E]</div>')
  && html.includes('id="tut-2">○ 3. Mở túi & ăn/uống [I]</div>')
  && html.includes('id="tut-3">○ 4. Đóng ván chắn cửa [B]</div>')
  && html.includes('id="tut-4">○ 5. Ngủ hồi sức trong nhà [Z]</div>'), '');

// --- 3. Luật tutorial 6 bước trong main3d.ts ---------------------------------
check('state.tut khởi tạo 6 phần tử false (state init)',
  main3d.includes('tut: [false, false, false, false, false, false]'), '');
check('startNewCharacterRun reset tut về 6 false',
  main3d.includes('state.tut = [false, false, false, false, false, false];'), '');
check('completeTut báo hoàn thành ở 6/6 (không còn 5/5)',
  main3d.includes("if (doneCount === 6) showToast('🎉 Hoàn thành toàn bộ Nhiệm vụ mở đầu (6/6)!');")
  && !main3d.includes('(5/5)!'), '');
check('onZombieKilled gọi completeTut(5) — giết zombie đầu tiên xong bước 6',
  main3d.slice(main3d.indexOf('onZombieKilled: (zb) => {'), main3d.indexOf('onZombieKilled: (zb) => {') + 600).includes('completeTut(5);'), '');
check('syncHud lặp 6 bước tutorial (không còn i < 5)',
  main3d.includes('for (let i = 0; i < 6; i++) {') && main3d.includes('Nhiệm vụ mở đầu (${doneCnt}/6)'), '');

// --- 4. Gate ẩn tut-panel landscape màn hẹp ----------------------------------
// Đợt 28: nới thêm màn ngang touch 901–1020px × ≤500px (vd 932×430).
check('gate tut-panel: ẩn khi xong 6/6 HOẶC màn hẹp landscape ≤900px × ≤500px HOẶC touch màn ngang ≤1020px × ≤500px',
  main3d.includes("document.getElementById('tut-panel')!.style.display = doneCnt >= 6 || (window.innerWidth <= 900 && window.innerHeight <= 500) || (isTouchDevice && window.innerHeight <= 500 && window.innerWidth <= 1020) ? 'none' : 'block';"), '');
check('gate có comment giải thích vì sao không dời joystick / dời panel',
  main3d.includes('Không chọn dời joystick') && main3d.includes('dời panel'), '');
check('gate #escape-panel nới cùng đợt 28: ≤900px HOẶC touch màn ngang ≤1020px × ≤500px',
  main3d.includes("escPanel.style.display = window.innerWidth <= 900 || (isTouchDevice && window.innerHeight <= 500 && window.innerWidth <= 1020) ? 'none' : 'block';"), '');
check('autotestTutcombat nới narrowLandscape cùng đợt 28 (touch màn ngang ≤1020px × ≤500px)',
  autoSrc.includes('const narrowLandscape = (vw <= 900 && vh <= 500) || (isTouch && vh <= 500 && vw <= 1020);'), '');
check('autotestTutcombat kiểm luôn gate escape-panel (đợt 28)',
  autoSrc.includes('const escDisplay = getComputedStyle(escPanel).display;'), '');

// --- 5. Hint-line thu gọn ------------------------------------------------------
check('có phần tử .hint-compact sau dòng đầy đủ, chỉ 4 phím (di chuyển + combat + tương tác)',
  html.includes('<div class="panel hint-line hint-compact">')
  && html.includes('<kbd data-kb="move">WASD</kbd> Đi · <kbd>Click</kbd> Đánh/Bắn · <kbd data-kb="attack">Space</kbd> Xô · <kbd data-kb="interact">E</kbd> Cửa/Tủ'), '');
check('dòng thu gọn dùng data-kb như dòng đầy đủ (đổi phím cập nhật cả 2 dòng)',
  (html.match(/<kbd data-kb="move">WASD<\/kbd>/g) ?? []).length === 2
  && (html.match(/<kbd data-kb="attack">Space<\/kbd>/g) ?? []).length === 2
  && (html.match(/<kbd data-kb="interact">E<\/kbd>/g) ?? []).length === 2, '');
check('rule gốc .hint-compact mặc định ẩn (màn rộng hiện dòng đầy đủ)',
  html.includes('.hint-compact { display: none; }'), '');

// Lấy mọi khối @media theo điều kiện (một điều kiện có thể xuất hiện
// nhiều lần trong file — vd (max-width: 640px) có cả block load-slot
// lẫn block HUD; chỉ pin đúng block chứa rule cần kiểm). Quét dấu
// ngoặc để lấy đúng hết khối, không cắt nhầm ở @media kế tiếp.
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
check('≤640px: dòng đầy đủ ẩn, dòng thu gọn hiện (rule sau thắng — cùng specificity)',
  mediaBlock('(max-width: 640px)').includes('.hint-line { display: none; }')
  && mediaBlock('(max-width: 640px)').indexOf('.hint-compact { display: block; }') > mediaBlock('(max-width: 640px)').indexOf('.hint-line { display: none; }'), '');
check('màn ngắn (max-height: 500px): dòng đầy đủ ẩn, dòng thu gọn hiện',
  mediaBlock('(max-height: 500px)').includes('.hint-line { display: none; }')
  && mediaBlock('(max-height: 500px)').indexOf('.hint-compact { display: block; }') > mediaBlock('(max-height: 500px)').indexOf('.hint-line { display: none; }'), '');
check('vùng cắt 901–1020px: dòng đầy đủ ẩn, dòng thu gọn hiện thay thế',
  mediaBlock('(min-width: 901px) and (max-width: 1020px)').includes('.hint-line:not(.hint-compact) { display: none; }')
  && mediaBlock('(min-width: 901px) and (max-width: 1020px)').includes('.hint-compact { display: block; }'), '');
check('dòng đầy đủ KHÔNG bị ẩn ở ≤900px (ở đó nó wrap 2 dòng, vẫn đọc được)',
  mediaBlock('(max-width: 900px)').includes('.hint-line { white-space: normal; }')
  && !mediaBlock('(max-width: 900px)').includes('.hint-line { display: none; }'), '');

// --- 6. Wiring: autotest + đăng ký check ---------------------------------------
// Test 119 (gộp đầu tiên đợt 22, sau 118 nightrain; các việc 119/120
// dự kiến ban đầu gộp sau, sẽ đánh lại 120/121/122 theo thứ tự gộp).
check("AUTOTEST_NAMES có 'tutcombat' (membership — không pin thứ tự đuôi)",
  autoSrc.includes("'tutcombat',"), '');
check("dispatch map có tutcombat -> autotestTutcombat",
  autoSrc.includes('tutcombat: () => this.autotestTutcombat(),'), '');
check("EXPECTED_AUTOTESTS có 'tutcombat' (check_autotest3d giữ pin danh sách đầy đủ)",
  checkAutotest.includes("'tutcombat'"), '');
check('check_all.mjs đăng ký check_tutcombat3d.mjs',
  checkAll.includes("'check_tutcombat3d.mjs',"), '');
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng 173/174 — mỗi việc gộp sau đều thêm 1
// entry và làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);

console.log(fail === 0 ? `\nPASS (${total}/${total})` : `\nFAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
