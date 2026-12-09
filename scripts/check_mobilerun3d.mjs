// check_mobilerun3d.mjs — Nút CHẠY / LÉN / XÔ trên mobile kiểu Zomboid,
// UI đợt 6 (node, đọc index.html + 3d.html + main3d.ts +
// mobileAndCoop3d.ts + autotest3d.ts): mobile không có Shift/Ctrl/
// Space nên chạy/lén/xô không bấm được — thêm 3 nút cảm ứng vào cụm
// #mobile-touch, nối vào đúng hàm thật của PC (sprint như Shift,
// toggleSneak, combat.attack(true)), không đổi logic PC.
// Không tách module thuần mới: trạng thái giữ chạy chỉ là 1 cờ boolean
// trong main3d, logic chạy/lén/xô đã có sẵn — chỉ thêm đường bấm.
// Fail-on-old: FAILS on master f22c521 (không có tbtn-run/tbtn-sneak/tbtn-shove).
// Run: node scripts/check_mobilerun3d.mjs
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
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. index.html: 3 nút trong cụm cảm ứng -------------------------------
check('html: #mobile-touch có đủ 3 nút CHẠY/LÉN/XÔ',
  html.includes('id="tbtn-run">CHẠY</button>') && html.includes('id="tbtn-sneak">LÉN</button>')
  && html.includes('id="tbtn-shove">XÔ</button>'), '');
check('html: 3 nút mới nằm sau 4 nút cũ (không xáo thứ tự ĐÁNH/MỞ-LỤC/LÊN XE/TÚI)',
  html.indexOf('id="tbtn-run"') > html.indexOf('id="tbtn-g"')
  && html.indexOf('id="tbtn-sneak"') > html.indexOf('id="tbtn-run"')
  && html.indexOf('id="tbtn-shove"') > html.indexOf('id="tbtn-sneak"'), '');
check('html: index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');
check('css: block riêng có marker UI đợt 6', html.includes('UI đợt 6'), 'missing marker');
check('css: .tbtn.active tô trạng thái đang bật (nền vàng + chữ tối)',
  html.includes('.tbtn.active') && html.includes('background: rgba(247,211,122,0.92)'), '');
check('css: màn ngắn xếp cụm nút 4 cột × 2 hàng cho gọn (không leo cao che HUD)',
  html.includes('@media (max-height: 500px)') && html.includes('grid-template-columns: repeat(4, 1fr)'), '');

// --- 2. mobileAndCoop3d: callback + binding ---------------------------------
check('mobile: initMobileTouch3D nhận thêm onRunHold/onSneakToggle/onShove',
  mobile.includes('onRunHold: (held: boolean) => void') && mobile.includes('onSneakToggle: () => void')
  && mobile.includes('onShove: () => void'), '');
check('mobile: nút CHẠY bind pointerdown (giữ) + pointerup/cancel/leave (nhả)',
  mobile.includes("getElementById('tbtn-run')")
  && mobile.includes("runBtn.addEventListener('pointerdown'") && mobile.includes("runBtn.addEventListener('pointerup'")
  && mobile.includes("runBtn.addEventListener('pointercancel'") && mobile.includes("runBtn.addEventListener('pointerleave'"), '');
check('mobile: nút LÉN + XÔ bind pointerdown 1 lần',
  mobile.includes("getElementById('tbtn-sneak')?.addEventListener('pointerdown'")
  && mobile.includes("getElementById('tbtn-shove')?.addEventListener('pointerdown'"), '');
check('mobile: 4 nút cũ vẫn bind như trước (ĐÁNH/MỞ-LỤC/LÊN XE/TÚI)',
  mobile.includes("getElementById('tbtn-atk')") && mobile.includes("getElementById('tbtn-e')")
  && mobile.includes("getElementById('tbtn-v')") && mobile.includes("getElementById('tbtn-g')"), '');

// --- 3. main3d: cờ giữ chạy + điều kiện sprint ------------------------------
check('main3d: có cờ touchRunHeld cạnh touchMoveX/Z',
  main3d.includes('let touchRunHeld = false;'), '');
check('main3d: sprint trong animate tính cả nút giữ (Shift hoặc touchRunHeld)',
  main3d.includes("const sprinting = (keys.has('ShiftLeft') || touchRunHeld) && state.stamina > 4"), '');
check('main3d: playerMotion.running tính cả nút giữ (zombie AI nghe tiếng chạy)',
  main3d.includes("running: moving && !sneaking && (keys.has('ShiftLeft') || touchRunHeld) && state.stamina > 4"), '');
check('main3d: wiring CHẠY gán cờ + syncHud (tô nút ngay khi giữ/nhả)',
  main3d.includes('onRunHold: (held) => { touchRunHeld = held; syncHud(); }'), '');
check('main3d: wiring LÉN gọi đúng toggleSneak của PC',
  main3d.includes('onSneakToggle: () => { toggleSneak(); syncHud(); }'), '');
check('main3d: wiring XÔ gọi đúng combat.attack(true) của Space',
  main3d.includes('onShove: () => combat.attack(true)'), '');
check('main3d: syncHud tô trạng thái nút CHẠY/LÉN (.active)',
  main3d.includes("document.getElementById('tbtn-run')?.classList.toggle('active', touchRunHeld)")
  && main3d.includes("document.getElementById('tbtn-sneak')?.classList.toggle('active', sneaking)"), '');
check('main3d: host lộ touchRunHeld cho autotest',
  main3d.includes('get touchRunHeld() { return touchRunHeld; }'), '');

// --- 4. PC không đổi ---------------------------------------------------------
check('pc: phím Shift vẫn chạy (không thay điều kiện PC bằng cờ cảm ứng)',
  main3d.includes("keys.has('ShiftLeft')"), '');
check('pc: Ctrl vẫn toggle lén, Space vẫn xô (không đổi handler phím)',
  main3d.includes("if (e.code === 'ControlLeft' || e.code === 'ControlRight') { toggleSneak(); }")
  && main3d.includes("if (e.code === 'Space') { e.preventDefault(); combat.attack(true); }"), '');
check('pc: Shift+[E] (shiftHeld) không dính tới cờ cảm ứng',
  main3d.includes("shiftHeld: keys.has('ShiftLeft') || keys.has('ShiftRight')"), '');

// --- 5. Autotest + wiring -----------------------------------------------------
check('autotest: có test mobilerun (NAMES + dispatch + method)',
  autoSrc.includes("'mobilerun'") && autoSrc.includes('mobilerun: () => this.autotestMobilerun()')
  && autoSrc.includes('async autotestMobilerun()'), '');
check('autotest: test kiểm giữ CHẠY (cờ + tốc độ) + LÉN toggle + XÔ tốn thể lực',
  autoSrc.includes('touchRunHeld') && autoSrc.includes('tbtn-run') && autoSrc.includes('tbtn-sneak')
  && autoSrc.includes('tbtn-shove') && autoSrc.includes('dRun < dWalk * 1.3'), '');
check('autotest: bước XÔ tắt god (god hồi thể lực mỗi frame) rồi bật lại',
  autoSrc.includes('debugFlags.god = false;') && autoSrc.includes('debugFlags.god = true;')
  && autoSrc.slice(autoSrc.indexOf('async autotestMobilerun'), autoSrc.indexOf('async autotestMobilerun') + 6000).includes('debugFlags.god = false;'), '');
check('wiring: check_autotest3d pin 58 test (mobilerun là test thứ 55)',
  checkAutotest.includes('length === 58') && checkAutotest.includes("'mobilerun'"), '');
check('check_all: đăng ký check_mobilerun3d sau check_timespeed3d',
  checkAll.includes('check_mobilerun3d.mjs'), '');

console.log(`\nmobilerun3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
