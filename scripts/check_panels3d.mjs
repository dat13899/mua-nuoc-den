// Panel nhân vật + màn chết thống kê + Cài đặt từ menu chính, kiểu
// Project Zomboid (UI đợt 5): modal Kỹ năng [K] thêm section nghề /
// trait + XP số + mô tả từng kỹ năng; modal-gameover thêm bảng thống
// kê cùng mẫu màn thắng; nút Cài đặt ở menu chính mở #modal-settings
// và quay về đúng menu (không kẹt dưới menu do z-index).
// Fail-on-old: FAILS on master ded2534 (no #skills-char / #go-stats / #menu-settings).
// Run: node scripts/check_panels3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. HTML ---------------------------------------------------------------
check('html: #skills-char trong modal-skills (sau skills-sub)',
  indexHtml.includes('<div id="skills-char"></div>') && indexHtml.indexOf('id="skills-char"') > indexHtml.indexOf('id="skills-sub"'), '');
check('html: #go-stats trong modal-gameover (sau go-summary)',
  indexHtml.includes('id="go-stats"') && indexHtml.indexOf('id="go-stats"') > indexHtml.indexOf('id="go-summary"')
  && indexHtml.indexOf('id="go-stats"') < indexHtml.indexOf('id="btn-respawn"'), '');
check('html: nút Cài đặt ở menu chính (#menu-settings, sau menu-help)',
  indexHtml.includes('id="menu-settings"') && indexHtml.indexOf('id="menu-settings"') > indexHtml.indexOf('id="menu-help"'), '');
check('html: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 2. CSS ------------------------------------------------------------------
check('css: block riêng có marker UI đợt 5',
  indexHtml.includes('/* UI đợt 5 — panel nhân vật kiểu Zomboid'), '');
check('css: .skill-xp + .skill-desc + #skills-char có đủ',
  indexHtml.includes('.skill-xp {') && indexHtml.includes('.skill-desc {') && indexHtml.includes('#skills-char {'), '');
check('css: mobile hẹp thanh XP xuống dòng riêng (không bị bóp)',
  indexHtml.includes('.skill-row .bar-bg { flex: 1 1 100%; order: 3; }'), '');

// --- 3. Panel nhân vật [K] ----------------------------------------------------
check('skills: SKILL_DESCS đủ 17 kỹ năng',
  ['melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics', 'strength', 'fitness', 'reloading', 'carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted']
    .every((k) => main3d.includes(`${k}: '`)), '');
check('skills: renderSkillsModal đọc nghề từ state.occupation',
  main3d.includes("OCCUPATIONS.find((o) => o.id === state.occupation)"), '');
check('skills: renderSkillsModal liệt kê trait từ state.traits (tốt/xấu + điểm)',
  main3d.includes('state.traits.map((tid) =>') && main3d.includes("good ? 'tốt' : 'xấu'"), '');
check('skills: hàng kỹ năng hiện XP số dạng xp/need + MAX ở Lv.10 (xp làm tròn tới đơn vị)',
  main3d.includes("`${Math.round(s.xp)}/${need} XP`") && main3d.includes("s.level >= 10 ? 'MAX'"), '');
check('skills: hàng kỹ năng hiện mô tả ngắn (SKILL_DESCS[k])',
  main3d.includes('SKILL_DESCS[k]'), '');
check('skills: section nhân vật render vào #skills-char',
  main3d.includes("document.getElementById('skills-char')!.innerHTML"), '');

// --- 4. Màn chết thống kê -------------------------------------------------------
check('gameover: triggerGameOver điền #go-stats (ngày/kills/kỹ năng cao nhất)',
  main3d.includes("document.getElementById('go-stats')!.innerHTML")
  && main3d.includes('Kỹ năng cao nhất:'), '');
check('gameover: go-stats có nhiệm vụ + huyết thanh + chuyến bay lỡ (như màn thắng)',
  main3d.includes('Nhiệm vụ cứu trợ đã giúp:') && count(main3d, 'Chuyến bay đã lỡ:') === 2, '');
check('gameover: kỹ năng cao nhất xếp theo level rồi XP',
  main3d.includes('.sort((a, b) => b.level - a.level || b.xp - a.xp)[0]'), '');

// --- 5. Cài đặt từ menu chính ---------------------------------------------------
check('settings-menu: có settingsReturn + openSettings(from) + closeSettingsBack()',
  main3d.includes("let settingsReturn: 'pause' | 'menu' = 'pause';")
  && main3d.includes("function openSettings(from: 'pause' | 'menu'): void")
  && main3d.includes('function closeSettingsBack(): void'), '');
check('settings-menu: nút menu-settings mở cài đặt từ menu',
  main3d.includes("document.getElementById('menu-settings')!.addEventListener('click', () => openSettings('menu'));"), '');
check('settings-menu: mở từ menu thì ẩn screenMenu (modal z-index 45 < menu 50)',
  main3d.includes("if (from === 'menu') screenMenu.style.display = 'none';"), '');
check('settings-menu: quay về menu thì hiện lại screenMenu',
  main3d.includes("if (settingsReturn === 'menu') screenMenu.style.display = 'flex';"), '');
check('settings-menu: nút Quay lại đổi nhãn theo nơi mở (menu chính / tạm dừng)',
  main3d.includes("settingsReturn === 'menu' ? '← Quay lại menu chính' : '← Quay lại tạm dừng'"), '');
check('settings-menu: Esc trong cài đặt về đúng nơi mở (kể cả ở menu)',
  main3d.includes("if (e.code === 'Escape' && modalSettings.style.display === 'flex') { closeSettingsBack(); return; }"), '');
check('settings-menu: Enter ở menu bỏ qua khi cài đặt đang mở',
  main3d.includes("if (gamePhase === 'menu' && e.code === 'Enter' && modalSettings.style.display !== 'flex' && modalConfirm.style.display !== 'flex')"), '');
check('settings-menu: nút Đóng trong modal cài đặt về đúng nơi mở (không kẹt màn trống)',
  main3d.includes("if ((b as HTMLElement).closest('#modal-settings')) { closeSettingsBack(); return; }"), '');
check('settings-menu: nút Cài đặt trong pause vẫn mở từ pause',
  main3d.includes("document.getElementById('pause-settings')!.addEventListener('click', () => openSettings('pause'));"), '');
check('settings-menu: nút Quay lại dùng closeSettingsBack',
  main3d.includes("document.getElementById('settings-back')!.addEventListener('click', () => closeSettingsBack());"), '');

// --- 6. Autotest + đăng ký -------------------------------------------------------
check('autotest: có test panels (NAMES + dispatch + method)',
  autoSrc.includes("'panels',") && autoSrc.includes('panels: () => this.autotestPanels()')
  && autoSrc.includes('async autotestPanels()'), '');
check('autotest: panels kiểm panel nhân vật + màn chết + cài đặt từ menu',
  autoSrc.includes("document.getElementById('skills-char')") && autoSrc.includes("document.getElementById('go-stats')")
  && autoSrc.includes("document.getElementById('menu-settings')"), '');
check('wiring: check_autotest3d pin 102 test (panels là test thứ 49)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'panels'"), '');check('wiring: check_all đăng ký check_panels3d sau check_craftsearch3d',  checkAll.indexOf('check_panels3d.mjs') > checkAll.indexOf('check_craftsearch3d.mjs'), '');
console.log(`\npanels3d: ${total} checks, ${fail} failures`);
process.exit(fail === 0 ? 0 : 1);
