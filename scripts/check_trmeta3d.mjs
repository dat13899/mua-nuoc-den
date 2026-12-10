// Hiện lại dòng meta gọn trên màn ngắn kiểu Project Zomboid (UI đợt 14 —
// trmeta): màn ngắn (cao ≤ 500px: landscape 844×390 + cửa sổ desktop
// lùn) KHÔNG ẩn hẳn .tr-meta nữa — chỉ hiện 2 dòng quan trọng nhất
// (Đang cầm + đạn trong túi / Túi + Huyết thanh), ẩn dòng Zombie/Đã hạ
// + dòng FPS; dòng vũ khí cắt "…" khi tên dài, panel hẹp 232px. Thuần
// CSS nên không cần module mới: syncHud đã cập nhật sẵn
// #hud-weapon/#hud-weight/#hud-serum mỗi nhịp, không đổi logic game,
// không động save, không bump v5.
// Run: node scripts/check_trmeta3d.mjs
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
const readme = readFileSync('README.md', 'utf8');
const hudlayout2 = readFileSync('scripts/check_hudlayout23d.mjs', 'utf8');

// Block màn ngắn: neo vào marker trmeta (chuỗi 'UI đợt 7' xuất hiện
// sớm hơn trong comment rule #hud-tr gốc nên không neo được vào đó).
const m14 = indexHtml.indexOf('UI đợt 14 — trmeta');
const shortBlock = m14 >= 0 ? indexHtml.slice(m14, m14 + 1200) : '';
const beforeM14 = m14 >= 0 ? indexHtml.slice(Math.max(0, m14 - 2000), m14) : '';

// --- 0. Không còn rule ẩn hẳn .tr-meta ở màn ngắn ------------------------
check('màn ngắn: KHÔNG còn rule ẩn hẳn .tr-meta (đã bỏ ở đợt 14)',
  !indexHtml.includes('#hud-tr .tr-meta { display: none; }')
  && !html3d.includes('#hud-tr .tr-meta { display: none; }'), 'rule cũ còn');
check('màn ngắn: rule gọn 2 dòng nằm trong block max-height:500px (sau marker đợt 14)',
  shortBlock.includes('#hud-tr .tr-meta { font-size: 10.5px; line-height: 1.35; margin-top: 4px; padding-top: 4px; }')
  && shortBlock.includes('#hud-tr .tr-meta > div:nth-child(n+3) { display: none; }')
  && shortBlock.includes('#hud-tr .tr-meta > div:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }')
  && beforeM14.includes('@media (max-height: 500px)'),
  'rule gọn thiếu/không đúng block');
check('màn ngắn: có marker block CSS trmeta (UI đợt 14)',
  indexHtml.includes('/* UI đợt 14 — trmeta: màn ngắn KHÔNG ẩn hẳn .tr-meta nữa'), 'no marker');

// --- 1. HTML: .tr-meta vẫn đủ 4 dòng, desktop không đổi -------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: .tr-meta vẫn đủ 4 dòng (Đang cầm / Túi+Huyết thanh / Zombie+Đã hạ / FPS)`,
    html.includes('id="hud-weapon"') && html.includes('id="hud-weight"')
    && html.includes('id="hud-serum"') && html.includes('id="hud-z-row"')
    && html.includes('id="hud-kills"') && html.includes('id="hud-fps-line"'), 'thiếu dòng');
  check(`${label}: dòng env phụ VẪN ẩn ở màn ngắn (rule cũ giữ nguyên)`,
    html.includes('#hud-tr #hud-env { display: none; }'), 'rule env mất');
  check(`${label}: portrait vẫn chỉ gọn line-height (không ẩn tr-meta)`,
    html.includes('#hud-tr .tr-meta { line-height: 1.35; }'), 'rule portrait mất');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');
check('desktop: rule gốc .tr-meta còn nguyên (4 dòng, 11.5px)',
  indexHtml.includes('.tr-meta { margin-top: 7px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.1); font-size: 11.5px; color: #c4d0dc; line-height: 1.55; }'),
  'rule desktop mất');

// --- 2. Wiring trong main3d (không cần JS mới, syncHud đã viết sẵn) -------
check('main3d: syncHud vẫn viết #hud-weapon (tên + đạn trong băng X/Y + đạn túi)',
  main3d.includes("hudWeapon.textContent = (wDef ? `${wDef.name}${ammoTxt}` : 'Tay không')")
  && main3d.includes("const mag = wDef?.magSize !== undefined && state.equippedId ? gunMags[state.equippedId] : null;")
  && main3d.includes("` (${mag.ammo}/${wDef!.magSize} · ${countItem(wDef!.ammoId!)})"), '');
check('main3d: syncHud vẫn viết #hud-weight + #hud-serum',
  main3d.includes('hudWeight.textContent = `${totalWeight().toFixed(1)}/${state.maxWeight.toFixed(1)} kg`')
  && main3d.includes("hudSerum.textContent = `${deep.serum}/3`"), '');
check('main3d: không set style.display cho .tr-meta (để media query còn hiệu lực)',
  !/tr-meta.*style\.display|metaEl\.style\.display/.test(main3d), '');

// --- 3. Autotest + wiring ---------------------------------------------------
const tm = autoSrc.slice(autoSrc.indexOf('async autotestTrmeta'));
check('autotest: có test trmeta (NAMES + dispatch + method)',
  autoSrc.includes("'trmeta'") && autoSrc.includes('trmeta: () => this.autotestTrmeta()')
  && autoSrc.includes('async autotestTrmeta()'), '');
check('autotest: trmeta đặt trạng thái xác định (súng lục 9mm + 15 viên, băng đầy 15/15, id chuẩn pistol/ammo9) + assert tên súng + đạn',
  tm.includes("h.addItem('pistol', 1)") && tm.includes("h.addItem('ammo9', 15)")
  && tm.includes("h.setGunMag('pistol', 15, false)")
  && tm.includes("h.state.equippedId = 'pistol'")
  && tm.includes("w !== '🔫 Súng lục 9mm (15/15 · 15)'"), '');
check('autotest: trmeta phân nhánh màn ngắn (isShort) — 2 dòng đầu hiện, dòng 3-4 ẩn, #hud-tr gọn viewport',
  tm.includes('const isShort = vh <= 500')
  && tm.includes("disp(ls[2]) !== 'none'") && tm.includes("disp(ls[3]) !== 'none'")
  && tm.includes("tr.bottom > vh + 1"), '');
check('autotest: trmeta nhánh desktop assert đủ 4 dòng (không hồi quy)',
  tm.includes("for (let i = 0; i < 4; i++)") && tm.includes("disp(ls[i]) === 'none'"), '');
check('wiring: check_autotest3d pin 98 test (trmeta là test thứ 87)',
  checkAutotest.includes('length === 98') && checkAutotest.includes("'trmeta'"), '');
check('wiring: check_all đăng ký check_trmeta3d.mjs',
  checkAll.includes('check_trmeta3d.mjs'), 'not registered');
check('wiring: check_hudlayout23d đã cập nhật theo hành vi mới (pin rule gọn 2 dòng, không pin rule ẩn cũ)',
  hudlayout2.includes('tr-meta gọn 2 dòng')
  && hudlayout2.includes("#hud-tr .tr-meta > div:nth-child(n+3) { display: none; }")
  && !hudlayout2.includes("check('màn ngắn: ẩn tr-meta"), 'check cũ chưa sửa');
check('README: có mục dòng meta gọn trên màn ngắn',
  readme.includes('Dòng meta gọn trên màn ngắn') && readme.includes('check_trmeta3d.mjs'), 'README not updated');

console.log(`\ntrmeta3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
