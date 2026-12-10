// Toast giới hạn số lượng + nhật ký thông báo kiểu Project Zomboid
// (UI đợt 8): cap 5 toast cùng lúc (cũ nhất mờ dần rồi xóa), toast
// nghiêm trọng ở 7s + viền đỏ, nhật ký ~30 mục gần nhất kèm ngày/giờ
// game xem lại từ tab "Thông báo" trong modal nhật ký [J].
// Chỉ phiên chơi hiện tại — không lưu save.
// Fail-on-old: FAILS on master 2a38dba (no toastlog3d.ts).
// Run: node scripts/check_toastlog3d.mjs
import { buildSync } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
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

const out = join(tmpdir(), 'check-toastlog3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-toastlog3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const logSrc = readFileSync('src/renderer3d/toastlog3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('toastlog3d: no three import', !/from\s+['"]three['"]/.test(logSrc), 'imports three');
check('toastlog3d: no document usage', !/\bdocument\./.test(logSrc), 'touches document');
check('toastlog3d: no window usage', !/\bwindow\./.test(logSrc), 'touches window');
check('toastlog3d: exports classify + log + format + constants',
  typeof m.classifyToast === 'function' && typeof m.pushToastLog === 'function'
  && typeof m.formatToastLogStamp === 'function' && typeof m.toastLifetimeMs === 'function'
  && m.TOAST_MAX_VISIBLE === 5 && m.TOAST_LOG_MAX === 30
  && m.TOAST_NORMAL_MS === 2450 && m.TOAST_CRITICAL_MS === 7000 && m.TOAST_HINT_MS === 5000
  && m.TOAST_LOW_HP_BELOW === 25 && m.TOAST_LOW_HP_RESET_AT === 30, '');

// --- 1. Phân loại nghiêm trọng --------------------------------------------
const critical = [
  '☠️ Hấp hối vì nhiễm Knox — chỉ huyết thanh mới cứu được!',
  '🚨 BÁO ĐỘNG Nhà 12 phố Hàng Bông hú còi (cửa sổ vỡ) — zombie trong 60m đang kéo về! Vào nhà [E] tắt ở bảng điều khiển.',
  '🐕 Rex bỏ đi vì đói! Nó thành chó hoang lại ở quận này (mang theo túi đồ — cho ăn Thịt tươi để thuần lại). Nhớ cho chó ăn mỗi ngày!',
  '🐱 Mimi bỏ đi vì đói! Nó thành mèo hoang lại ở quận này (cho ăn Cá tươi / Thịt tươi để thuần lại). Nhớ cho mèo ăn mỗi ngày!',
  '💀 Rex đã chết — zombie cắn chết chó của bạn!',
  '💀 Mimi đã chết — zombie cắn chết mèo của bạn!',
  '💀 Gà Mái đã chết — zombie cắn chết gà của bạn!',
  '💀 Gà Mái chết vì đói/khát! Gà nuôi cần cho ăn Gạo + nước mỗi ngày — chuồng hết thức ăn/nước thì gà chết sau 24 giờ.',
  '⛽ Hết xăng giữa đường! Xuống xe [V] đổ Can xăng hoặc đẩy bộ về.',
  '🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.',
];
for (const msg of critical) {
  check(`classify: nghiêm trọng — "${msg.slice(0, 32)}…"`, m.classifyToast(msg) === 'critical', m.classifyToast(msg));
}
const normal = [
  '🩹 Một vết thương đã lành hẳn!',
  '🤢 Bạn thấy buồn nôn… (nhiễm Knox đang tiến triển!)',
  '🤒 Sốt cao! Nhiễm Knox đang nặng lên — tìm huyết thanh ngay!',
  '📦 Trực thăng vừa thả hàng tiếp tế ở Chợ Đồng Xuân! Tới lấy nhanh — tiếng ồn đang kéo zombie tới đó!',
  '⚡ Máy phát đã hết xăng và tắt! Châm Can xăng để chạy lại.',
  '💥 Động cơ chết máy! Bấm [W] để nổ máy lại (tốn 5 Ắc-quy).',
  '💥 Xe Wave nát thân hoàn toàn — xe chết hẳn!',
  '🌱 Đã dọn luống cây chết.',
  '🔕 Báo động Nhà 12 đã tắt vì mất điện.',
  '📌 Đã gỡ Băng gạc khỏi ô nhanh',
  '💾 Đã lưu tiến trình!',
  '🔧 Đã gỡ kẹt súng!',
];
for (const msg of normal) {
  check(`classify: thường — "${msg.slice(0, 32)}…"`, m.classifyToast(msg) === 'normal', m.classifyToast(msg));
}
check('toastLifetimeMs: thường 2450ms, nghiêm trọng 7000ms (6–8s), gợi ý 5000ms',
  m.toastLifetimeMs('normal') === 2450 && m.toastLifetimeMs('critical') === 7000
  && m.toastLifetimeMs('hint') === 5000,
  `${m.toastLifetimeMs('normal')} / ${m.toastLifetimeMs('critical')} / ${m.toastLifetimeMs('hint')}`);
check('labels: Nghiêm trọng / Thường / Gợi ý + class toastlog-critical/hint',
  m.TOAST_LEVEL_LABEL.critical === 'Nghiêm trọng' && m.TOAST_LEVEL_LABEL.normal === 'Thường'
  && m.TOAST_LEVEL_LABEL.hint === 'Gợi ý'
  && m.TOAST_LEVEL_CLASS.critical === 'toastlog-critical' && m.TOAST_LEVEL_CLASS.hint === 'toastlog-hint', '');

// --- 2. Nhật ký: cap 30 + timestamp ----------------------------------------
const e = (i) => ({ msg: `toast ${i}`, level: 'normal', day: 1, hour: 9, minute: i });
let log = [];
for (let i = 0; i < 35; i++) log = m.pushToastLog(log, e(i));
check('pushToastLog: 35 mục -> giữ 30 mục gần nhất (mục 5..34)',
  log.length === 30 && log[0].msg === 'toast 5' && log[29].msg === 'toast 34',
  `${log.length} / ${log[0]?.msg} / ${log[29]?.msg}`);
check('pushToastLog: không mutate mảng đầu vào',
  (() => { const a = [e(0)]; const b = m.pushToastLog(a, e(1)); return a.length === 1 && b.length === 2; })(), '');
check('formatToastLogStamp: ngày 1 09:05 -> "Ngày 1 (1/1) · 09:05"',
  m.formatToastLogStamp(1, 9, 5) === 'Ngày 1 (1/1) · 09:05', m.formatToastLogStamp(1, 9, 5));
check('formatToastLogStamp: ngày 48 18:30 -> "Ngày 48 (17/2) · 18:30" (Tết)',
  m.formatToastLogStamp(48, 18, 30) === 'Ngày 48 (17/2) · 18:30', m.formatToastLogStamp(48, 18, 30));

// --- 3. Wiring trong main3d -----------------------------------------------
check('wiring: main3d import toastlog3d (classify + log + hằng)',
  main3d.includes("from './toastlog3d'") && main3d.includes('classifyToast')
  && main3d.includes('pushToastLog') && main3d.includes('TOAST_MAX_VISIBLE'), '');
check('wiring: showToast nhận level tường minh, mặc định classifyToast(msg)',
  /function showToast\(msg: string, level: ToastLevel = classifyToast\(msg\)\)/.test(main3d), '');
check('wiring: showToast ghi nhật ký kèm ngày/giờ game thật',
  main3d.includes('toastLog = pushToastLog(toastLog,') && main3d.includes('day: state.day')
  && main3d.includes('hour: Math.floor(state.gameMinutes / 60)'), '');
check('wiring: showToast cap 5 — toast cũ nhất mờ dần (toast-leaving) rồi xóa',
  main3d.includes('toastEls') && main3d.includes('TOAST_FADE_OUT_MS')
  && main3d.includes("classList.add('toast-leaving')"), '');
check('wiring: toast nghiêm trọng có class toast-critical + sống theo toastLifetimeMs',
  main3d.includes('toast-critical') && main3d.includes('toastLifetimeMs(level)'), '');
check('wiring: máu dưới 25 báo nghiêm trọng 1 lần (reset khi hồi >= 30)',
  main3d.includes('TOAST_LOW_HP_BELOW') && main3d.includes('TOAST_LOW_HP_RESET_AT')
  && /showToast\(`🩸 Máu còn/.test(main3d), '');
check('wiring: hết xăng giữa đường báo nghiêm trọng 1 lần (reset khi đổ xăng)',
  /showToast\(`⛽ Hết xăng giữa đường/.test(main3d) && main3d.includes('carFuelEmptyWarned'), '');
check('wiring: renderQuestModal render cả tab Thông báo từ toastLog',
  main3d.includes('toastlog-list') && main3d.includes('formatToastLogStamp')
  && main3d.includes('TOAST_LEVEL_LABEL'), '');
check('wiring: tab Thông báo có nút chuyển, không thêm phím tắt mới',
  main3d.includes("getElementById('quest-tab-toasts')") && main3d.includes("getElementById('quest-tab-quests')")
  && !/kb\(\)\.toastlog/.test(main3d), '');
check('wiring: nhật ký trống thì hiện "Chưa có thông báo nào"',
  main3d.includes('Chưa có thông báo nào'), '');
check('wiring: host cho autotest có showToast + toastLogEntries + clearToastLog + clearToasts',
  main3d.includes('showToast: (msg, level)') && main3d.includes('toastLogEntries')
  && main3d.includes('clearToastLog') && main3d.includes('clearToasts'), '');
check('wiring: không bump save v5, không thêm field save cho toastlog',
  !/toastLog/.test(readFileSync('src/renderer3d/save3d.ts', 'utf8')), '');

// --- 4. HTML + CSS -----------------------------------------------------------
check('HTML: modal #modal-quest có 2 tab + 2 body (quest-list + toastlog-list)',
  indexHtml.includes('id="quest-tab-quests"') && indexHtml.includes('id="quest-tab-toasts"')
  && indexHtml.includes('id="quest-list"') && indexHtml.includes('id="toastlog-list"'), '');
check('HTML: 3d.html giống hệt index.html (tab + CSS)',
  indexHtml === html3d, '3d.html khác index.html');
check('CSS: block riêng marker UI đợt 8: toastlog',
  indexHtml.includes('/* UI đợt 8: toastlog */'), '');
check('CSS: .toast-critical viền đỏ + animation 7s riêng',
  indexHtml.includes('.toast-critical') && indexHtml.includes('fadeToastCritical')
  && indexHtml.includes('border: 1px solid #ff5a4e'), '');
check('CSS: .toast-leaving mờ dần + tab active + hàng nhật ký nghiêm trọng đỏ',
  indexHtml.includes('.toast-leaving') && indexHtml.includes('.quest-tab.active')
  && indexHtml.includes('.toastlog-critical'), '');

// --- 5. Autotest + đăng ký --------------------------------------------------
check('autotest: có test toastlog (NAMES + dispatch + method)',
  autoSrc.includes("'toastlog'") && autoSrc.includes('toastlog: () => this.autotestToastlog()')
  && autoSrc.includes('async autotestToastlog()'), '');
check('autotest: host có showToast(level?) + toastLogEntries + clearToastLog + clearToasts',
  autoSrc.includes('showToast(msg: string, level?: ToastLevel): void')
  && autoSrc.includes('toastLogEntries(): ToastLogEntry[]')
  && autoSrc.includes('clearToastLog(): void') && autoSrc.includes('clearToasts(): void'), '');
check('wiring: check_autotest3d pin 100 test (toastlog là test thứ 64)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'toastlog'"), '');
check('wiring: check_all đăng ký check_toastlog3d', checkAll.includes('check_toastlog3d.mjs'), 'not registered');
console.log(`\ntoastlog3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
