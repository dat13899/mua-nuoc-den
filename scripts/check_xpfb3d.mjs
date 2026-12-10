// Phản hồi XP khi đánh nhau kiểu Project Zomboid (UI đợt 10):
// hạ zombie / bắn trúng thì floating text `+14 XP Cận chiến` /
// `+16 XP Bắn súng` hiện thoáng qua gần nhân vật (bay lên + mờ sau
// 1,5s); nhiều lần hạ cùng kỹ năng trong 1 giây thì GỘP DỒN thành
// 1 dòng hiện tổng (không spam 10 dòng). Không dùng toast cho XP
// từng lần hạ (toast đã cap 5 + có nhật ký ở đợt 8). Chỉ XP combat
// (melee/aiming) — không đổi số XP, không đổi các nguồn XP khác,
// không thêm field save, không bump v5.
// Fail-on-old: FAILS on master 767fb47 (no xpfb3d.ts).
// Run: node scripts/check_xpfb3d.mjs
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

const out = join(tmpdir(), 'check-xpfb3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-xpfb3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const xfSrc = readFileSync('src/renderer3d/xpfb3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const addXp = section(main3d, 'function addXp(', '\n}\n');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('xpfb3d: no three import', !/from\s+['"]three['"]/.test(xfSrc), 'imports three');
check('xpfb3d: no document usage', !/\bdocument\./.test(xfSrc), 'touches document');
check('xpfb3d: no window usage', !/\bwindow\./.test(xfSrc), 'touches window');
check('xpfb3d: exports hằng + gộp + text + guard + khung hình',
  typeof m.XPFB_MERGE_WINDOW_MS === 'number' && typeof m.XPFB_LIFETIME_MS === 'number'
  && typeof m.pushXpFloat === 'function' && typeof m.xpFloatText === 'function'
  && typeof m.isXpFloatSkill === 'function' && typeof m.xpFloatFrame === 'function', '');

// --- 1. Luật thuần --------------------------------------------------------
check('hằng: gộp 1000ms, lifetime 1500ms',
  m.XPFB_MERGE_WINDOW_MS === 1000 && m.XPFB_LIFETIME_MS === 1500,
  `${m.XPFB_MERGE_WINDOW_MS}/${m.XPFB_LIFETIME_MS}`);
check('text: +14 XP Cận chiến / +16 XP Bắn súng (đúng tên kỹ năng trong game)',
  m.xpFloatText({ amount: 14, label: 'Cận chiến' }) === '+14 XP Cận chiến'
  && m.xpFloatText({ amount: 16, label: 'Bắn súng' }) === '+16 XP Bắn súng', '');
check('text: XP hiển thị làm tròn tới phần đơn vị (11.9568 → +12, 11.4 → +11)',
  m.xpFloatText({ amount: 11.9568, label: 'Cận chiến' }) === '+12 XP Cận chiến'
  && m.xpFloatText({ amount: 11.4, label: 'Cận chiến' }) === '+11 XP Cận chiến'
  && m.xpFloatText({ amount: 28.5, label: 'Bắn súng' }) === '+29 XP Bắn súng', '');
check('guard: chỉ melee/aiming mới có float, crafting/survival không',
  m.isXpFloatSkill('melee') && m.isXpFloatSkill('aiming')
  && !m.isXpFloatSkill('crafting') && !m.isXpFloatSkill('survival')
  && !m.isXpFloatSkill('medical') && !m.isXpFloatSkill(''), '');
check('push: 1 lần hạ → 1 dòng, merged false, text đúng',
  (() => {
    const r = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    return r.list.length === 1 && r.merged === false && r.entry.amount === 14
      && m.xpFloatText(r.entry) === '+14 XP Cận chiến';
  })(), '');
check('push: hạ lần 2 cùng kỹ năng trong 1s → gộp (cùng object, amount 28, startedAt mới)',
  (() => {
    const r1 = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    const r2 = m.pushXpFloat(r1.list, 'melee', 'Cận chiến', 14, 1500);
    return r2.list.length === 1 && r2.merged === true && r2.entry === r1.entry
      && r2.entry.amount === 28 && r2.entry.startedAt === 1500
      && m.xpFloatText(r2.entry) === '+28 XP Cận chiến';
  })(), '');
check('push: đúng biên 1000ms vẫn gộp, 1001ms thì dòng mới',
  (() => {
    const a = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    const b = m.pushXpFloat(a.list, 'melee', 'Cận chiến', 14, 2000);
    const c = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    const d = m.pushXpFloat(c.list, 'melee', 'Cận chiến', 14, 2001);
    return b.merged === true && b.list.length === 1 && d.merged === false && d.list.length === 2;
  })(), '');
check('push: kỹ năng khác thì dòng riêng (không gộp chéo melee/aiming)',
  (() => {
    const a = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    const b = m.pushXpFloat(a.list, 'aiming', 'Bắn súng', 16, 1200);
    return b.merged === false && b.list.length === 2
      && b.list[0].amount === 14 && b.list[1].amount === 16;
  })(), '');
check('push: dòng quá lifetime 1,5s thì cắt khỏi danh sách (còn sống nhưng hết cửa sổ gộp thì dòng mới)',
  (() => {
    const a = m.pushXpFloat([], 'melee', 'Cận chiến', 14, 1000);
    const b = m.pushXpFloat(a.list, 'aiming', 'Bắn súng', 16, 2500);
    return b.list.length === 1 && b.list[0].skill === 'aiming'
      && m.pushXpFloat(a.list, 'melee', 'Cận chiến', 14, 2499).list.length === 2;
  })(), '');
check('frame: 0ms mờ/+6px, 180ms rõ/0px, giữa rõ, 1500ms mờ/−52px, kẹp biên',
  (() => {
    const f0 = m.xpFloatFrame(0), f180 = m.xpFloatFrame(180), f600 = m.xpFloatFrame(600),
      f1050 = m.xpFloatFrame(1050), f1500 = m.xpFloatFrame(1500);
    return f0.opacity === 0 && f0.risePx === 6
      && f180.opacity === 1 && Math.abs(f180.risePx - (6 - 58 * 0.12)) < 0.01
      && f600.opacity === 1 && f1050.opacity === 1
      && f1500.opacity === 0 && f1500.risePx === -52
      && m.xpFloatFrame(-100).opacity === 0 && m.xpFloatFrame(9999).opacity === 0
      && m.xpFloatFrame(9999).risePx === -52;
  })(), '');

// --- 2. Wiring main3d ------------------------------------------------------
check('main3d: import xpfb3d (guard + gộp + khung hình + text + lifetime)',
  main3d.includes("isXpFloatSkill, pushXpFloat, xpFloatFrame, xpFloatText, XPFB_LIFETIME_MS")
  && main3d.includes("from './xpfb3d';"), '');
check('addXp: chỉ melee/aiming mới gọi showXpFloat, level-up vẫn toast như cũ',
  addXp.includes('if (isXpFloatSkill(key)) showXpFloat(key, scaled);')
  && addXp.includes("if (msg) { playLootChime(); showToast(msg); }")
  && addXp.includes('grantSkillXp(deep, key, scaled)'), '');
check('addXp: không toast XP từng lần hạ (chỉ toast message lên cấp)',
  (addXp.match(/showToast\(/g) ?? []).length === 1, '');
check('combat: số XP không đổi — chém 14 (xô 4), bắn trúng 16',
  combatSrc.includes("h.addXp('melee', shoveOnly ? 4 : 14)")
  && combatSrc.includes("h.addXp('aiming', 16)"), '');
check('showXpFloat: label lấy đúng tên kỹ năng trong game (deep.skills), không hardcode',
  main3d.includes('deep.skills[key].name') && main3d.includes('function showXpFloat(key: XpFloatSkill, amt: number)'), '');
check('showXpFloat: vị trí neo theo nhân vật trên màn hình (project camera), kẹp viewport',
  main3d.includes('xpProjVec.set(player.x, 2.0, player.z).project(camera)')
  && main3d.includes('Math.max(70, Math.min(w - 70, x))')
  && main3d.includes('Math.max(70, Math.min(h - 170, y))'), '');
check('showXpFloat: tính khung hình ngay sau khi gán text (float hiện ngay trong frame đó)',
  main3d.includes('el.textContent = xpFloatText(entry);')
  && main3d.includes('tickXpFloats(now);'), '');
check('tickXpFloats: gọi mỗi frame trong animate + xóa khi hết lifetime (không hẹn setTimeout)',
  main3d.includes('tickXpFloats(performance.now());')
  && main3d.includes('function tickXpFloats(now: number)')
  && main3d.includes('if (age >= XPFB_LIFETIME_MS) {')
  && main3d.includes('const f = xpFloatFrame(age);')
  && main3d.includes('el.style.opacity = String(f.opacity);')
  && !main3d.includes('xpFloatTimers'), '');
check('main3d: container #xp-floats lấy 1 lần như toastWrap',
  main3d.includes("const xpFloatsWrap = document.getElementById('xp-floats')!;"), '');

// --- 3. HTML/CSS -------------------------------------------------------------
check('index.html: container #xp-floats là con trực tiếp của body; 3d.html byte-identical',
  indexHtml.includes('<div id="xp-floats"></div>') && indexHtml === html3d, '');
check('index.html: CSS float (fixed, pointer-events none, z-index 24 dưới prompt [E]; KHÔNG dùng CSS animation — JS tính khung hình vì đồng hồ animation headless bị đóng băng)',
  indexHtml.includes('#xp-floats { position: fixed; inset: 0; pointer-events: none; z-index: 24; overflow: hidden; }')
  && indexHtml.includes('.xp-float-aim { color: #7ec8ff; }')
  && !indexHtml.includes('xpFloatRise') && !indexHtml.includes('xp-float-anim'), '');

// --- 4. Autotest xpfb (thứ 71) ----------------------------------------------
check('autotest: có test xpfb (NAMES + dispatch + method)',
  autoSrc.includes("'xpfb'") && autoSrc.includes('xpfb: () => this.autotestXpfb()')
  && autoSrc.includes('async autotestXpfb()'), '');
check('autotest: chém 1 +14, chém 2 gộp +28, hết 1,5s biến mất, súng 2 phát +32 Bắn súng',
  autoSrc.includes("'+14 XP Cận chiến'") && autoSrc.includes("'+28 XP Cận chiến'")
  && autoSrc.includes("'+32 XP Bắn súng'") && autoSrc.includes('quá 10s mà float +28 vẫn còn'), '');
check('wiring: check_autotest3d pin 101 test (xpfb là test thứ 71)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'xpfb'"), '');

// --- 5. Đăng ký check_all + README -------------------------------------------
check('check_all: đăng ký check_xpfb3d sau check_dragdrop3d',
  checkAll.includes('check_xpfb3d.mjs')
  && checkAll.indexOf('check_xpfb3d.mjs') > checkAll.indexOf('check_dragdrop3d.mjs'), '');
check('README: có mục floating +XP khi đánh nhau',
  readme.includes('floating +XP khi đánh nhau') && readme.includes('check_xpfb3d.mjs'), 'README not updated');

console.log(`\nxpfb3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
