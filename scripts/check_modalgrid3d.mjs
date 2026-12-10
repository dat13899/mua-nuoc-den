// Grid modal barter/chó + màn tạo nhân vật xếp dọc ở portrait hẹp
// (UI đợt 19): trước đây grid 2 cột modal barter + modal chó là inline
// style `display:grid;grid-template-columns:1fr 1fr` nên media query
// không override được — ở ~390px mỗi cột còn ~165px, ô tìm kiếm/sort/
// nút bị bóp; `.create-grid` màn tạo nhân vật cũng 2 cột ở 390px
// (mỗi cột 139px, tên nghề gãy 2–3 dòng). Nay cả 3 grid dùng class
// CSS (`.two-col-grid` cho 2 modal, `.create-grid` sẵn có) và
// @media (max-width: 640px) ép về 1 cột; desktop + landscape giữ
// 2 cột. Chỉ đổi layout, không đổi nội dung/chức năng modal hay màn
// tạo nhân vật.
// Fail-on-old: FAILS on master ffb460b6 (no .two-col-grid).
// Run: node scripts/check_modalgrid3d.mjs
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

const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');
const checkMoodstats = readFileSync('scripts/check_moodstats3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 1. CSS: class grid dùng chung + media query portrait hẹp -------------
check('CSS: .two-col-grid là grid 2 cột (1fr 1fr, gap 12px)',
  indexHtml.includes('.two-col-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }'), '');
check('CSS: .create-grid gốc vẫn 2 cột desktop (1fr 1fr, gap 14px)',
  indexHtml.includes('.create-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px; }'), '');
check('CSS: @media (max-width: 640px) ép .two-col-grid về 1 cột',
  indexHtml.includes('@media (max-width: 640px) {\n      .two-col-grid { grid-template-columns: 1fr; }'), '');
check('CSS: @media (max-width: 640px) ép .create-grid về 1 cột',
  indexHtml.includes('.create-grid { grid-template-columns: 1fr; }'), '');
check('CSS: media query xếp dọc nằm đúng trong block 640px (cả 2 rule cùng block)',
  (() => {
    const i = indexHtml.indexOf('@media (max-width: 640px) {\n      .two-col-grid { grid-template-columns: 1fr; }');
    if (i < 0) return false;
    const j = indexHtml.indexOf('.create-grid { grid-template-columns: 1fr; }', i);
    const k = indexHtml.indexOf('}', indexHtml.indexOf('.two-col-grid { grid-template-columns: 1fr; }', i));
    return j > 0 && j < k + 60;
  })(), '');
check('HTML: không còn inline grid 1fr 1fr (media query mới override được)',
  !indexHtml.includes('grid-template-columns:1fr 1fr'), '');
check('HTML: modal barter dùng class .two-col-grid',
  (() => {
    const b = indexHtml.indexOf('id="modal-barter"');
    const g = indexHtml.indexOf('<div class="two-col-grid">', b);
    const e = indexHtml.indexOf('id="modal-dog"');
    return b > 0 && g > b && g < e;
  })(), '');
check('HTML: modal chó dùng class .two-col-grid',
  (() => {
    const b = indexHtml.indexOf('id="modal-dog"');
    const g = indexHtml.indexOf('<div class="two-col-grid">', b);
    return b > 0 && g > b;
  })(), '');
check('HTML: đúng 2 grid .two-col-grid (barter + chó, không thêm/không thiếu)',
  (indexHtml.match(/<div class="two-col-grid">/g) ?? []).length === 2, '');
check('HTML: màn tạo nhân vật vẫn dùng .create-grid (không đổi class)',
  indexHtml.includes('<div class="create-grid">'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '3d.html chưa sync sau khi sửa index.html');

// --- 2. Autotest modalgrid (thứ 107) ----------------------------------------
check('autotest: có test modalgrid (NAMES + dispatch + method)',
  autoSrc.includes("'modalgrid'") && autoSrc.includes('modalgrid: () => this.autotestModalgrid()')
  && autoSrc.includes('async autotestModalgrid()'), '');
check('autotest: kiểm rule CSS portrait hẹp cho cả .two-col-grid + .create-grid',
  autoSrc.includes("decls.get('.two-col-grid')?.gridTemplateColumns")
  && autoSrc.includes("decls.get('.create-grid')?.gridTemplateColumns")
  && autoSrc.includes("conditionText.includes('max-width: 640px')"), '');
check('autotest: mở modal barter bằng đúng phím E cạnh NPC đã chiêu mộ',
  autoSrc.includes("bấm E cạnh NPC mà không chiêu mộ được")
  && autoSrc.includes("bấm E cạnh NPC đã chiêu mộ mà modal trao đổi không mở"), '');
check('autotest: mở modal chó bằng đúng phím E cạnh chó đã thuần',
  autoSrc.includes("cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần")
  && autoSrc.includes("bấm E cạnh chó thuần mà modal chó không mở"), '');
check('autotest: đo số cột thật + không tràn ngang ở cả 3 chỗ',
  autoSrc.includes("modal barter ở ${vw}px vẫn ${colsOf(barterGrid)} cột (mong 1 cột)")
  && autoSrc.includes("modal chó ở ${vw}px vẫn ${colsOf(dogGrid)} cột (mong 1 cột)")
  && autoSrc.includes("màn tạo nhân vật ở ${vw}px vẫn ${colsOf(createGrid)} cột (mong 1 cột)")
  && autoSrc.includes('tràn ngang'), '');
check('autotest: màn tạo nhân vật mở bằng đúng luồng menu → Tạo nhân vật mới (điền list nghề/đặc điểm) rồi ẩn lại',
  autoSrc.includes('menuNewBtn.click()')
  && autoSrc.includes("if (createScreen.style.display !== 'flex') return fail('bấm Tạo nhân vật mới mà màn tạo nhân vật không mở')")
  && autoSrc.includes("createScreen.style.display = 'none'"), '');
check('wiring: check_autotest3d liệt kê modalgrid (modalgrid là test thứ 107)',
  checkAutotest.includes("'modalgrid'"), '');
// Meta-pin membership (không pin thứ tự đuôi): thứ tự đầy đủ chỉ pin ở check_autotest3d.mjs
// (EXPECTED_AUTOTESTS); thêm test mới vào cuối AUTOTEST_NAMES không được làm pin này stale.
check('wiring: check_moodleplus3d kiểm tra có mặt các test mới trong AUTOTEST_NAMES (modalgrid + poimap + radioquest + moodlefix + charpanel + safezone + toastfix + warmhanoi + herostand + wildcull, membership, không pin thứ tự đuôi)',
  ['modalgrid', 'poimap', 'radioquest', 'moodlefix', 'charpanel', 'safezone', 'toastfix', 'warmhanoi', 'herostand', 'wildcull'].every((n) => checkMoodleplus.includes(`'${n}'`)), '');
check('wiring: check_moodstats3d kiểm tra có mặt các test mới trong AUTOTEST_NAMES (modalgrid + poimap + radioquest + moodlefix + charpanel + safezone + toastfix + warmhanoi + herostand + wildcull, membership, không pin thứ tự đuôi)',
  ['modalgrid', 'poimap', 'radioquest', 'moodlefix', 'charpanel', 'safezone', 'toastfix', 'warmhanoi', 'herostand', 'wildcull'].every((n) => checkMoodstats.includes(`'${n}'`)), '');
// --- 3. Đăng ký check_all + README -------------------------------------------
check('check_all: đăng ký check_modalgrid3d sau check_mobilereload3d (đợt 19 sau đợt 18)',
  checkAll.includes('check_modalgrid3d.mjs')
  && checkAll.indexOf('check_modalgrid3d.mjs') > checkAll.indexOf('check_mobilereload3d.mjs'), '');
check('README: có mục grid modal portrait hẹp',
  readme.includes('modalgrid') && readme.includes('check_modalgrid3d.mjs'), 'README not updated');

console.log(`\nmodalgrid3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
