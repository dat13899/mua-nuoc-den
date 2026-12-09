// check_charcreate3d.mjs — Polish màn Tạo nhân vật kiểu Project Zomboid
// (UI đợt 4): ô chi tiết nghề/trait khi hover-chạm, dải đồ khởi đầu
// theo nghề, điểm cân bằng trực quan + khóa nút Bắt đầu khi điểm âm.
// Static wiring asserts trên index.html / 3d.html / main3d.ts — không
// đổi logic cân bằng điểm, nghề/trait, đồ khởi đầu.
// Không có autotest mới (màn tạo nhân vật ở ngoài game — harness
// autotest chạy sau khi vào game; kiểm bằng mắt qua charcreate-eye.js).
// Fail-on-old: FAILS on master c2ca3b0 (no #create-detail/#create-kit/
// #create-pts-status, nút Bắt đầu không disable khi điểm âm).
// Run: node scripts/check_charcreate3d.mjs
import { readFileSync } from 'node:fs';

let total = 0;
let fail = 0;
const check = (name, cond, why = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else { fail++; console.log(`FAIL  ${name}${why ? ` (got ${why})` : ''}`); }
};
const count = (src, sub) => src.split(sub).length - 1;

const html = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1. HTML: 3 div mới trong màn tạo nhân vật ---------------------------
check('html: có ô chi tiết #create-detail trong screen-create',
  html.includes('id="create-detail"') && html.indexOf('id="create-detail"') > html.indexOf('id="screen-create"')
  && html.indexOf('id="create-detail"') < html.indexOf('id="create-start"'), '');
check('html: có dải đồ khởi đầu #create-kit trong screen-create',
  html.includes('id="create-kit"') && html.indexOf('id="create-kit"') > html.indexOf('id="screen-create"')
  && html.indexOf('id="create-kit"') < html.indexOf('id="create-start"'), '');
check('html: có dòng trạng thái điểm #create-pts-status trong screen-create',
  html.includes('id="create-pts-status"') && html.indexOf('id="create-pts-status"') > html.indexOf('id="screen-create"')
  && html.indexOf('id="create-pts-status"') < html.indexOf('id="create-start"'), '');
check('html: 3d.html byte-identical với index.html',
  html === html3d, '');

// --- 2. CSS: block riêng + điểm to + nút disable --------------------------
check('css: block riêng marker UI đợt 4 — tạo nhân vật kiểu Zomboid',
  html.includes('/* UI đợt 4 — tạo nhân vật kiểu Zomboid */'), '');
check('css: #trait-pts to rõ (18px, đậm)',
  html.includes('#trait-pts { font-size: 18px; font-weight: 800; }'), '');
check('css: nút Bắt đầu disable mờ đi + không bấm được',
  html.includes('#create-start:disabled { opacity: 0.45; cursor: not-allowed; }'), '');
check('css: có style .create-detail / .create-kit / .create-pts-status',
  html.includes('.create-detail {') && html.includes('.create-kit {') && html.includes('.create-pts-status {'), '');

// --- 3. main3d: chi tiết nghề/trait ---------------------------------------
check('main3d: OCC_START_SKILL là 1 const dùng chung (không map inline 2 chỗ)',
  count(main3d, 'OCC_START_SKILL') >= 3
  && main3d.includes("const OCC_START_SKILL: Record<string, SkillKey> = { farmer: 'survival', chef: 'survival', nurse: 'medical', electrician: 'mechanics' }")
  && !main3d.includes("const occSkill: Record<string, SkillKey>"), '');
check('main3d: showCreateDetail có nhánh nghề (kỹ năng Lv.2 + đồ riêng)',
  main3d.includes('function showCreateDetail(kind:') && main3d.includes('SKILLBOOK_SKILL_NAMES[sk]')
  && main3d.includes('Kỹ năng khởi đầu:') && main3d.includes('Đồ riêng theo nghề:'), '');
check('main3d: showCreateDetail có nhánh trait (loại tốt/xấu theo cost)',
  main3d.includes("const kindLbl = t.cost < 0 ? `Tốt — tốn ${-t.cost} điểm`"), '');
check('main3d: hover nghề/trait hiện chi tiết, rời chuột về hàng đã chọn',
  count(main3d, "addEventListener('mouseenter', () => showCreateDetail(") === 2
  && count(main3d, "addEventListener('mouseleave', () => showCreateDetail(createDetailKind, createDetailId))") === 2, '');
check('main3d: click nghề/trait nhớ hàng chi tiết đang chọn',
  main3d.includes("createDetailKind = 'occ'; createDetailId = selectedOcc;")
  && main3d.includes("createDetailKind = 'trait'; createDetailId = id;"), '');

// --- 4. main3d: dải đồ khởi đầu theo nghề ----------------------------------
check('main3d: renderCreateKit gộp bộ chung UNIVERSAL_START + đồ riêng nghề',
  main3d.includes('function renderCreateKit(): void')
  && main3d.includes('kitItemsText(UNIVERSAL_START)') && main3d.includes('kitItemsText(occ.start)')
  && main3d.includes("import { grantStarterKit, UNIVERSAL_START,"), '');
check('main3d: renderCreationUI gọi renderCreateKit + showCreateDetail',
  main3d.includes('  renderCreateKit();\n  renderAppearancePicker();\n  showCreateDetail(createDetailKind, createDetailId);'), '');

// --- 5. main3d: điểm cân bằng trực quan + khóa nút -------------------------
check('main3d: điểm âm thì disable nút Bắt đầu (Enter vẫn bị toast chặn)',
  main3d.includes('startBtn.disabled = pts < 0;'), '');
check('main3d: dòng trạng thái điểm có 2 trạng thái đủ/thiếu + số thiếu',
  main3d.includes('✓ Đủ điểm — bấm BẮT ĐẦU để vào Hà Nội.')
  && main3d.includes('⚠️ Thiếu ${-pts} điểm — bỏ bớt đặc điểm tốt hoặc thêm đặc điểm xấu.'), '');
check('main3d: không đổi logic — startNewCharacterRun vẫn chặn điểm âm bằng toast',
  main3d.includes("if (calcTraitPts() < 0) return showToast('⚠️ Điểm đặc điểm phải ≥ 0 mới bắt đầu được!');"), '');
check('main3d: không đổi danh sách — vẫn 9 nghề + 13 trait',
  (main3d.match(/\{ id: '(unemployed|firefighter|police|doctor|mechanic|farmer|chef|nurse|electrician)'/g) || []).length === 9
  && (main3d.match(/\{ id: '(strong|runner|lucky|hungry|thirsty|weak|brave|cowardly|fast_reader|outdoorsman|light_eater|handy|hemophobic)'/g) || []).length === 13, '');

// --- 6. Đăng ký check_all --------------------------------------------------
check('wiring: check_all đăng ký check_charcreate3d sau check_starter3d',
  checkAll.includes('check_charcreate3d.mjs') && checkAll.indexOf('check_charcreate3d.mjs') > checkAll.indexOf('check_starter3d.mjs'), '');

console.log(`\ncharcreate3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
