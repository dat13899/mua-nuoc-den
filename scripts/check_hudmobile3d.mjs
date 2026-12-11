// check_hudmobile3d.mjs — Mobile HUD polish kiểu Zomboid, UI đợt 2
// (node, đọc index.html + 3d.html + main3d.ts + mobileAndCoop3d.ts):
// 1) panel "Chiến dịch thoát" ẩn khi viewport hẹp (gate JS trong syncHud,
//    vì inline display:block thắng media query); 2) joystick nghỉ không
//    chồng lên hàng nút bottom trên mobile (nâng đáy vùng cảm ứng);
// 3) nút "Cần huyết thanh" trong panel [H] không gãy 2 dòng.
// Fail-on-old: FAILS on master c200b81 (escape-panel luôn display:block,
// chưa có block CSS marker `UI đợt 2 — mobile HUD polish`).
// Run: node scripts/check_hudmobile3d.mjs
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
const mobile = readFileSync('src/renderer3d/mobileAndCoop3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');
check('block CSS marker UI đợt 2 — mobile HUD polish', html.includes('UI đợt 2 — mobile HUD polish'), 'missing marker');

// --- 2. Panel "Chiến dịch thoát" ẩn trên viewport hẹp ----------------------
// syncHud set inline display nên media query CSS không thắng được — gate
// phải nằm trong JS, ngay chỗ set display của escape-panel.
const escBlock = sliceBetween(main3d, "getElementById('escape-panel')", '// Moodles kiểu Zomboid');
check('escape-panel còn tồn tại trong index.html', html.includes('id="escape-panel"'), 'missing');
check('syncHud vẫn cập nhật nội dung panel (escapeHudLines)', escBlock.includes('escapeHudLines('), 'no update');
check('escape-panel gate theo viewport: ≤900px ẩn, rộng hơn hiện; đợt 28 nới thêm touch màn ngang ≤1020px × ≤500px',
  escBlock.includes("window.innerWidth <= 900 || (isTouchDevice && window.innerHeight <= 500 && window.innerWidth <= 1020) ? 'none' : 'block'"), 'no gate');
check('không còn display:block vô điều kiện cho escape-panel',
  !escBlock.includes("style.display = 'block'"), 'unconditional block');

// --- 3. Joystick nghỉ không chồng hàng nút bottom --------------------------
// #hud-bot mobile = hàng hotbar 5 ô (UI đợt 5: ô 40px + gap 6px ≈ 46px)
// + lưới 3×4 (UI đợt 4 thêm nút Nhiệm vụ [J] làm nút thứ 10: 10 nút ×
// 34px + gap + padding ≈ 162px) + bottom 10px → mép trên cách đáy
// ~218px; vùng cảm ứng phải chừa ≥226px.
// Rule override PHẢI đứng sau rule gốc #mobile-touch (cùng specificity
// ID, rule sau thắng) — kiểm cả thứ tự, không chỉ sự tồn tại.
const joyBaseAt = html.indexOf('#mobile-touch {');
const joyRuleAt = html.indexOf('#mobile-touch { padding-bottom: calc(226px + env(safe-area-inset-bottom)); }');
check('vùng cảm ứng mobile nâng đáy lên 226px (≤640px) + inset-bottom đợt 20 safezone (không notch thì env() = 0, số đo y hệt cũ)',
  joyRuleAt > 0 && joyRuleAt > joyBaseAt, 'no lift / wrong order');
check('đáy vùng cảm ứng gốc vẫn 104px (desktop-width touch không đổi)',
  html.includes('padding: 18px 20px 104px'), 'base padding changed');
check('joystick vẫn gắn pointerdown + kéo di chuyển (không đổi hành vi)',
  mobile.includes("getElementById('touch-joy')") && mobile.includes('pointerdown'), 'joy handler missing');

// --- 4. Nút "Cần huyết thanh" không gãy 2 dòng -----------------------------
check('nút Knox trong panel [H] giữ 1 dòng (nowrap)',
  html.includes('.hp-knox .sm-btn { white-space: nowrap; flex-shrink: 0; }'), 'no nowrap rule');
check('nút "Cần huyết thanh" vẫn còn trong main3d', main3d.includes('Cần huyết thanh'), 'serum button missing');
check('nút tiêm huyết thanh vẫn còn trong main3d', main3d.includes('id="hl-serum"'), 'hl-serum missing');

// --- 5. Đăng ký vào check_all ----------------------------------------------
check('check_all đăng ký check_hudmobile3d.mjs', checkAll.includes('check_hudmobile3d.mjs'), 'not registered');

console.log(`\nhudmobile3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
