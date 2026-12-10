// Co-op prompt native → modal theme game kiểu Project Zomboid (UI đợt
// 13): nút Co-op ở menu chính mở #modal-confirm với ô nhập mã phòng
// (mặc định HN2026) thay cho window.prompt — hộp thoại native cuối
// cùng trong game. showConfirm mở rộng thêm opts.input (placeholder +
// value) + onOk nhận giá trị ô nhập; confirm cũ không có input thì ô
// ẩn + xóa giá trị cũ. OK thì gọi coopMgr.connect đúng mã đã trim,
// mã rỗng thì không gọi (như prompt cũ trả ''/null); Hủy/Esc thì
// không gọi (kế thừa cancelConfirm có sẵn). Enter trong ô nhập = bấm
// Xác nhận. Không động logic co-op, không động save, không bump v5.
// Fail-on-old: FAILS on master c0f0d84 (no #confirm-input).
// Run: node scripts/check_coopmodal3d.mjs
import { readFileSync, readdirSync } from 'node:fs';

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

// --- 1. HTML: ô nhập mã trong #modal-confirm -----------------------------
check('index.html: #modal-confirm có ô #confirm-input (maxlength 8, placeholder VD: HN2026, ẩn mặc định), 3d.html byte-identical',
  indexHtml.includes('id="confirm-input"') && indexHtml.includes('maxlength="8"')
  && indexHtml.includes('placeholder="VD: HN2026"') && indexHtml.includes('id="confirm-input" type="text"')
  && indexHtml.includes('id="confirm-input" type="text" maxlength="8" placeholder="VD: HN2026" autocomplete="off" style="display:none')
  && indexHtml === html3d, '');
check('index.html: ô nhập nằm trong #modal-confirm, sau #confirm-text, trước nút Xác nhận',
  indexHtml.indexOf('id="confirm-input"') > indexHtml.indexOf('id="modal-confirm"')
  && indexHtml.indexOf('id="confirm-input"') > indexHtml.indexOf('id="confirm-text"')
  && indexHtml.indexOf('id="confirm-ok"') > indexHtml.indexOf('id="confirm-input"'), '');

// --- 2. showConfirm mở rộng opts.input -----------------------------------
check('showConfirm: nhận opts.input { placeholder, value } + onOk nhận (value?: string)',
  main3d.includes('input?: { placeholder?: string; value?: string }')
  && main3d.includes('onOk: (value?: string) => void'), '');
check('showConfirm: có input thì gán placeholder/value + hiện ô, không có thì ẩn + xóa giá trị cũ',
  main3d.includes("inputEl.placeholder = opts.input.placeholder ?? ''")
  && main3d.includes("inputEl.value = opts.input.value ?? ''")
  && main3d.includes("inputEl.style.display = 'block'")
  && main3d.includes("inputEl.value = '';")
  && main3d.includes("inputEl.style.display = 'none'"), '');
check('showConfirm: có input thì focus vào ô nhập khi modal mở',
  main3d.includes('if (opts.input) inputEl.focus();'), '');
check('confirm-ok: đọc giá trị ô nhập rồi trả cho onOk',
  main3d.includes("const val = (document.getElementById('confirm-input') as HTMLInputElement).value;")
  && main3d.includes('cb?.(val);'), '');
check('confirm-input: Enter trong ô nhập = bấm Xác nhận',
  main3d.includes("document.getElementById('confirm-input')!.addEventListener('keydown'")
  && main3d.includes("if (e.key === 'Enter') { e.preventDefault(); (document.getElementById('confirm-ok') as HTMLButtonElement).click(); }"), '');

// --- 3. Wiring: nút Co-op dùng showConfirm thay window.prompt ------------
check('menu-coop: mở showConfirm có input (mặc định HN2026) + nút Kết nối, from menu',
  main3d.includes("document.getElementById('menu-coop')!.addEventListener('click'")
  && main3d.includes("title: '🤝 Chơi Co-op 2–4 người'")
  && main3d.includes("input: { placeholder: 'VD: HN2026', value: 'HN2026' }")
  && main3d.includes("okLabel: 'Kết nối'")
  && main3d.includes("from: 'menu',"), '');
check('menu-coop: onOk trim mã, mã rỗng thì không gọi coopMgr.connect',
  main3d.includes('onOk: (code) => { if (code && code.trim()) coopMgr.connect(code.trim(), (m) => showToast(m)); },'), '');
check('wiring: không còn window.prompt/window.confirm trong src (hộp thoại native cuối cùng đã hết)',
  (() => {
    const walk = (dir) => {
      let out = [];
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) out = out.concat(walk(p));
        else if (e.name.endsWith('.ts')) out.push(p);
      }
      return out;
    };
    const bad = walk('src').filter((f) => {
      const s = readFileSync(f, 'utf8');
      return s.includes('window.prompt(') || s.includes('window.confirm(');
    });
    return bad.length === 0;
  })(), '');
check('wiring: logic co-op không đổi (Coop3DManager.connect vẫn là chỗ duy nhất mở phòng)',
  main3d.includes('coopMgr.connect(code.trim(), (m) => showToast(m))')
  && !main3d.includes('window.prompt('), '');

// --- 4. Autotest coopmodal (thứ 82) --------------------------------------
check('autotest: có test coopmodal (NAMES + dispatch + method)',
  autoSrc.includes("'coopmodal'") && autoSrc.includes('coopmodal: () => this.autotestCoopmodal()')
  && autoSrc.includes('async autotestCoopmodal()'), '');
check('autotest: test stub window.prompt để đếm (phải = 0) + stub connect để bắt mã',
  autoSrc.includes('window.prompt = () => { promptCalls++; return null; }')
  && autoSrc.includes('h.coopMgr.connect = (code: string, _onStatus: (m: string) => void): string =>'), '');
check('autotest: test về menu bằng đường thật (pause → Về Menu chính) rồi bấm nút Co-op',
  autoSrc.includes("document.getElementById('pause-menu')") && autoSrc.includes("document.getElementById('menu-coop')"), '');
check('autotest: test kiểm ô nhập mặc định HN2026 + OK gọi connect đúng mã abc123',
  autoSrc.includes("inputEl().value !== 'HN2026'") && autoSrc.includes("connectCalls[0] !== 'abc123'"), '');
check('autotest: test kiểm mã rỗng / Hủy / Esc đều không gọi connect',
  autoSrc.includes('OK với mã rỗng mà connect bị gọi thêm')
  && autoSrc.includes('bấm Hủy mà connect bị gọi thêm')
  && autoSrc.includes('Esc mà connect bị gọi thêm'), '');
check('autotest: host có coopMgr (interface + literal) để test stub được connect',
  autoSrc.includes('coopMgr: Coop3DManager;') && main3d.includes('  coopMgr,'), '');

// --- 5. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_coopmodal3d sau check_tradesearch3d',
  checkAll.includes('check_coopmodal3d.mjs')
  && checkAll.indexOf('check_coopmodal3d.mjs') > checkAll.indexOf('check_tradesearch3d.mjs'), '');
check('wiring: check_autotest3d pin 102 test (coopmodal là test thứ 82)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'coopmodal'"), '');

console.log(`\ncoopmodal3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
