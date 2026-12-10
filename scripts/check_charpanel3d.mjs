// Panel nhân vật [K]: bảng "Đồ đang mặc" lên TRƯỚC danh sách kỹ năng
// (đợt 20): thứ tự mới nghề/trait → đồ đang mặc → kỹ năng, bảng nhìn
// thấy ngay không cần cuộn ở 1396×881 và 844×390. Chỉ đổi thứ tự
// render (HTML + renderSkillsModal), không cắt nội dung, không đổi
// luật mặc/tháo/vá, không bump save v5.
// Fail-on-old: FAILS on master a9cac2db (bảng đồ mặc còn sau kỹ năng).
// Run: node scripts/check_charpanel3d.mjs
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');
const checkMoodstats = readFileSync('scripts/check_moodstats3d.mjs', 'utf8');
const checkModalgrid = readFileSync('scripts/check_modalgrid3d.mjs', 'utf8');
const checkWornpanel = readFileSync('scripts/check_wornpanel3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const skillsFn = section(main3d, 'function renderSkillsModal', 'function renderRadioModal');
const charpanelMethod = section(autoSrc, 'async autotestCharpanel', 'async autotestHerbal');

// --- 1. HTML: thứ tự section trong modal [K] -------------------------------
check('HTML: modal [K] có đủ 3 section #skills-char, #skills-worn, #skills-list',
  indexHtml.includes('id="skills-char"') && indexHtml.includes('id="skills-worn"')
  && indexHtml.includes('id="skills-list"'), '');
check('HTML: #skills-worn nằm trong #modal-skills, sau #skills-char, trước #skills-list, trước hàng nút hành động',
  indexHtml.indexOf('id="skills-worn"') > indexHtml.indexOf('id="modal-skills"')
  && indexHtml.indexOf('id="skills-worn"') > indexHtml.indexOf('id="skills-char"')
  && indexHtml.indexOf('id="skills-worn"') < indexHtml.indexOf('id="skills-list"')
  && indexHtml.indexOf('id="skills-worn"') < indexHtml.indexOf('id="act-sleep"'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('HTML: comment ghi rõ đợt 20 đưa bảng đồ mặc lên trước kỹ năng',
  indexHtml.includes('Đợt 20: đưa lên TRƯỚC danh sách kỹ năng'), '');
check('CSS màn ngắn: panel [K] gọn lại để bảng trên nếp gấp ở 844×390 (card padding 12px, sub 6px, char 6/8px, worn 6/2px)',
  indexHtml.includes('#modal-skills .modal-card { padding: 12px 16px; }')
  && indexHtml.includes('#modal-skills .modal-sub { margin-bottom: 6px; }')
  && indexHtml.includes('#skills-char { padding-bottom: 6px; margin-bottom: 8px; }')
  && indexHtml.includes('#skills-worn { padding-top: 6px; margin-top: 2px; }'), '');

// --- 2. Wiring: renderSkillsModal vẽ bảng trước, nội dung giữ nguyên ------
check('wiring: renderSkillsModal vẽ #skills-worn TRƯỚC #skills-list (đợt 20)',
  skillsFn.indexOf("getElementById('skills-worn')") > 0
  && skillsFn.indexOf("getElementById('skills-worn')") < skillsFn.indexOf("getElementById('skills-list')"), '');
check('wiring: comment trong main3d ghi rõ vẽ trước danh sách kỹ năng',
  skillsFn.includes('Đợt 20: vẽ TRƯỚC danh sách kỹ năng'), '');
check('wiring: danh sách kỹ năng vẫn render đủ (Object.keys(deep.skills) + skill-row + skill-desc)',
  skillsFn.includes('Object.keys(deep.skills)') && skillsFn.includes('skill-row')
  && skillsFn.includes('skill-desc') && skillsFn.includes('SKILL_DESCS[k]'), '');
check('wiring: section nghề/trait/cân nặng vẫn còn trên cùng (#skills-char: Nghề + Cân nặng)',
  skillsFn.includes("getElementById('skills-char')") && skillsFn.includes('Nghề:')
  && skillsFn.includes('Cân nặng:'), '');
check('wiring: bảng đồ mặc vẫn vẽ bằng wornPanelRows + nút Tháo/Vá như cũ',
  skillsFn.includes("document.getElementById('skills-worn')!")
  && skillsFn.includes('wornPanelRows(clothingWorn')
  && skillsFn.includes('data-worn-unwear') && skillsFn.includes('data-worn-repair'), '');

// --- 3. Autotest charpanel (test thứ 111) ----------------------------------
check('autotest: có test charpanel (NAMES + dispatch + method)',
  autoSrc.includes("'charpanel'") && autoSrc.includes('charpanel: () => this.autotestCharpanel()')
  && autoSrc.includes('async autotestCharpanel()'), '');
check('autotest: test mở [K] bằng đúng phím K',
  charpanelMethod.includes("new KeyboardEvent('keydown', { code: 'KeyK' })"), '');
check('autotest: test assert thứ tự DOM nghề/trait → đồ mặc → kỹ năng',
  charpanelMethod.includes("'skills-char,skills-worn,skills-list'"), '');
check('autotest: test assert nội dung giữ nguyên (17 kỹ năng + 4 hàng đồ mặc)',
  charpanelMethod.includes('skillRows !== 17') && charpanelMethod.includes('wornRows !== 4'), '');
check('autotest: test assert bảng trên nếp gấp bằng getBoundingClientRect (worn vs modal-card)',
  charpanelMethod.includes('getBoundingClientRect') && charpanelMethod.includes('wornRect.bottom')
  && charpanelMethod.includes('cardRect.bottom'), '');
check('autotest: test giữ khung kiểm mắt 60s như wornpanel (dataset.showcase)',
  charpanelMethod.includes("dataset.showcase = 'charpanel'") && charpanelMethod.includes('autotestSleep(60000)'), '');

// --- 4. Pin đuôi + pin cũ đã cập nhật ---------------------------------------
check('wiring: check_autotest3d liệt kê charpanel cuối cùng (test thứ 111)',
  checkAutotest.includes("'moodlefix', 'charpanel']"), '');
check('pin đuôi đã cập nhật: check_moodleplus3d soi đuôi AUTOTEST_NAMES tới charpanel',
  checkMoodleplus.includes("'moodlefix',\\n  'charpanel',\\n] as const"), '');
check('pin đuôi đã cập nhật: check_moodstats3d soi đuôi AUTOTEST_NAMES tới charpanel',
  checkMoodstats.includes("'moodlefix',\\n  'charpanel',\\n] as const"), '');
check('pin đuôi đã cập nhật: check_modalgrid3d soi đuôi ở moodleplus/moodstats tới charpanel',
  checkModalgrid.includes("'moodlefix',\\\\n  'charpanel',\\\\n] as const"), '');
check('pin cũ đã cập nhật: check_wornpanel3d không còn pin thứ tự cũ (worn sau skills-list)',
  !checkWornpanel.includes("sau #skills-list, trước hàng nút hành động")
  && checkWornpanel.includes("sau #skills-char, trước #skills-list"), '');

// --- 5. Đăng ký check_all ----------------------------------------------------
check('check_all: đăng ký check_charpanel3d.mjs sau check_moodlefix3d.mjs',
  checkAll.includes('check_charpanel3d.mjs')
  && checkAll.indexOf('check_charpanel3d.mjs') > checkAll.indexOf('check_moodlefix3d.mjs'), '');

console.log(`\ncharpanel3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
