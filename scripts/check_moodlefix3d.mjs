// check_moodlefix3d.mjs — moodles biến mất khi #hud-tr tràn + moodles/
// chip thú không lên đầu panel ở màn ngắn rộng >640px (audit HUD đợt
// 19, CAO, đo thật bằng probe tĩnh + nhìn mắt): #moodles có
// overflow:hidden nên automatic min-height = 0, flex-shrink bóp nó
// về 0px khi #hud-tr tràn (844×390 và 390×844 đều 0px khi có chip
// thú 2 hàng hoặc đang lái xe + moodle). Fix thuần CSS: (a) base
// #moodles thêm flex-shrink:0 → lại 32–34px; (b) order:-1 cho
// moodles + chip thú trong @media (max-height: 500px) (trước đây chỉ
// có trong @media ≤640px, nên ở 844×390 chúng nằm dưới nếp gấp ngay
// cả sau khi sửa lỗi bóp 0 — panel vẫn cuộn 412 > 368).
// Đo chiều cao render thật KHÔNG làm được ở node check (không có
// trình duyệt) — phần đó nằm trong autotest moodlefix (browser): đo
// getBoundingClientRect #moodles + scrollHeight/clientHeight của
// #hud-tr ở 844×390 và 390×844. Check này pin các rule CSS tạo ra
// chiều cao đó + pin autotest có đo hình học thật.
// Fail-on-old: FAILS on master ffb460b6 (base #moodles chưa có
// flex-shrink:0, block màn ngắn chưa có order:-1 cho moodles/chips).
// Run: node scripts/check_moodlefix3d.mjs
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

// --- 2. Rule chống bóp 0 (base #moodles) ------------------------------------
check('base: #moodles có flex-shrink: 0 (không bị bóp về 0 khi #hud-tr tràn)',
  html.includes('#moodles { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; justify-content: flex-end; max-height: 68px; overflow: hidden; flex-shrink: 0; }'), '');
check('base không đổi khác: max-height 68px + overflow hidden + ô moodle 32px còn nguyên',
  html.includes('max-height: 68px; overflow: hidden; flex-shrink: 0;') && html.includes('.moodle-cell { width: 32px; height: 32px;'), '');

// --- 3. order:-1 ở màn ngắn rộng >640px --------------------------------------
// (Có 2 block @media (max-height: 500px) — block hudlayout2 ở trên
// và block màn ngắn ở dưới; lấy block thứ hai bằng lastIndexOf
// trước block (min-width: 641px), không thì slice nuốt cả rule
// ≤640px ở giữa và check #pet-chips thành false-pass trên master cũ.)
const shortEnd = html.indexOf('@media (max-height: 500px) and (min-width: 641px)');
const shortBlock = html.slice(html.lastIndexOf('@media (max-height: 500px) {', shortEnd), shortEnd);
check('màn ngắn: #moodles order:-1 trong @media (max-height: 500px) (max-height 34px giữ nguyên)',
  shortBlock.includes('#moodles { max-height: 34px; order: -1; }'), '');
check('màn ngắn: #pet-chips order:-1 trong @media (max-height: 500px)',
  shortBlock.includes('#pet-chips { order: -1; }'), '');
check('màn ngắn: comment giải thích vì sao order:-1 cần cả ở màn ngắn rộng >640px',
  shortBlock.includes('Đợt 19 — moodlefix') && shortBlock.includes('≤640px'), '');
check('portrait ≤640px không đổi: #moodles + #pet-chips vẫn order:-1',
  html.includes('#moodles { order: -1; }') && html.includes('#pet-chips { order: -1; }'), '');
check('pin liên quan đã cập nhật: check_hudlayout23d pin rule màn ngắn #moodles max-height 34px + order:-1 (không còn rule cũ)',
  checkHudlayout2.includes("#moodles { max-height: 34px; order: -1; }") && !checkHudlayout2.includes("#moodles { max-height: 34px; }'"), '');

// --- 4. Autotest moodlefix (test thứ 110) ------------------------------------
const methodSrc = autoSrc.slice(autoSrc.indexOf('async autotestMoodlefix'));
check('autotest: có test moodlefix (NAMES + dispatch + method)',
  autoSrc.includes("'moodlefix'") && autoSrc.includes('moodlefix: () => this.autotestMoodlefix()')
  && autoSrc.includes('async autotestMoodlefix()'), '');
check('autotest: đo chiều cao render thật (getBoundingClientRect #moodles ≥ 30px + scrollHeight/clientHeight #hud-tr chứng minh panel tràn)',
  methodSrc.includes('getBoundingClientRect') && methodSrc.includes('scrollHeight')
  && methodSrc.includes('clientHeight') && methodSrc.includes('>= 30'), '');
check('autotest: ép đúng kịch bản kích hoạt (moodle + thú thuần + lái xe) rồi assert order:-1 + trên nếp gấp',
  methodSrc.includes('tamed = true') && methodSrc.includes('toggleVehicle')
  && methodSrc.includes('getComputedStyle') && methodSrc.includes("order"), '');
check('autotest: có chế độ eye desktop (?moodlefixEye=1) để ép kịch bản + giữ khung kiểm mắt ở desktop (panel desktop không tràn được)',
  methodSrc.includes('moodlefixEye'), '');
check('wiring: check_autotest3d liệt kê moodlefix (moodlefix là test thứ 110)',
  checkAutotest.includes("'moodlefix'"), '');
check('pin đuôi đã cập nhật: check_moodleplus3d + check_moodstats3d soi đuôi AUTOTEST_NAMES tới moodlefix',
  checkMoodleplus.includes("'moodlefix'") && checkMoodstats.includes("'moodlefix'"), '');

// --- 5. Đăng ký check_all -------------------------------------------------------
check('check_all: đăng ký check_moodlefix3d.mjs sau check_mobilereload3d.mjs (đợt 19 sau đợt 18)',
  checkAll.includes('check_moodlefix3d.mjs')
  && checkAll.indexOf('check_moodlefix3d.mjs') > checkAll.indexOf('check_mobilereload3d.mjs'), '');

console.log(`\nmoodlefix3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
