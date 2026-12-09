// Đồng hồ HUD chuẩn Project Zomboid (UI đợt 2): dòng đồng hồ top-right
// hiện thứ trong tuần (tiếng Việt) + ngày/tháng dương lịch + số ngày
// sinh tồn, vd "Thứ Năm, 1/1 · Ngày 1 | 09:00"; tuần Tết thêm "· 🧧 Tết".
// Ngày 1 = 1/1/2026, thứ Năm (lịch thật). CHỈ đổi hiển thị — logic
// ngày/giờ game (state.day, clock tick) không đổi.
// Run: node scripts/check_hudclock3d.mjs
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

const out = join(tmpdir(), 'check-hudclock3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['src/renderer3d/seasonal3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const S = await import(pathToFileURL(out).href + `?v=${Date.now()}`);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. weekdayVi thuần: ngày 1 = thứ Năm (lịch thật) ----------------------
check('weekdayVi: ngày 1 -> Thứ Năm, ngày 2 -> Thứ Sáu, ngày 7 -> Thứ Tư, ngày 8 -> Thứ Năm',
  S.weekdayVi(1) === 'Thứ Năm' && S.weekdayVi(2) === 'Thứ Sáu'
  && S.weekdayVi(7) === 'Thứ Tư' && S.weekdayVi(8) === 'Thứ Năm',
  `${S.weekdayVi(1)} / ${S.weekdayVi(2)} / ${S.weekdayVi(7)} / ${S.weekdayVi(8)}`);
check('weekdayVi: ngày 48 (Mùng 1 Tết 17/2) -> Thứ Ba',
  S.weekdayVi(48) === 'Thứ Ba', S.weekdayVi(48));
check('weekdayVi: ngày 365 (31/12/2026) -> Thứ Năm, ngày 366 (1/1/2027) -> Thứ Sáu',
  S.weekdayVi(365) === 'Thứ Năm' && S.weekdayVi(366) === 'Thứ Sáu',
  `${S.weekdayVi(365)} / ${S.weekdayVi(366)}`);
check('weekdayVi: ngày 0 / âm / lẻ clamp về ngày 1 (Thứ Năm)',
  S.weekdayVi(0) === 'Thứ Năm' && S.weekdayVi(-5) === 'Thứ Năm' && S.weekdayVi(1.9) === 'Thứ Năm', '');
check('weekdayVi: khớp Date.UTC thật (1/1/2026 thứ Năm, 17/2/2026 thứ Ba)',
  new Date(Date.UTC(2026, 0, 1)).getUTCDay() === 4 && new Date(Date.UTC(2026, 1, 17)).getUTCDay() === 2, '');
check('gameDateForDay(48): 17/2, tet=true (đồng hồ lấy ngày/tháng từ đây)',
  S.gameDateForDay(48).dayOfMonth === 17 && S.gameDateForDay(48).month === 2 && S.gameDateForDay(48).tet === true, '');

// --- 2. Wiring: syncHud dùng weekdayVi + ngày/tháng + Ngày N + Tết --------
check('syncHud: dùng weekdayVi(state.day) cho thứ trong tuần',
  main3d.includes('weekdayVi(state.day)'), '');
check('syncHud: hiện ngày/tháng dương lịch từ gameDateForDay',
  main3d.includes('gameDateForDay(state.day)') && main3d.includes('gd.dayOfMonth}/${gd.month}'), '');
check('syncHud: vẫn hiện số ngày sinh tồn (Ngày ${state.day})',
  main3d.includes('Ngày ${state.day}'), '');
check('syncHud: tuần Tết thêm nhãn 🧧 Tết qua seasonLabelForDay',
  main3d.includes('seasonLabelForDay(state.day)') && main3d.includes('gd.tet ?'), '');
check('syncHud: tuần Tết gắn class .tet cho #hud-clock (dòng Tết 1 dòng trên desktop)',
  main3d.includes("hudClock.classList.toggle('tet', gd.tet)"), '');
check('syncHud: không còn format cũ "Ngày N · Tháng M · Mùa"',
  !main3d.includes('Tháng ${gd.month}'), 'old format left');
check('main3d: import weekdayVi từ seasonal3d',
  /from '\.\/seasonal3d'/.test(main3d) && main3d.includes('weekdayVi'), '');

// --- 3. HTML: placeholder + CSS --------------------------------------------
check('index.html: placeholder đồng hồ đúng format mới (Thứ Năm, 1/1 · Ngày 1 | 09:00)',
  indexHtml.includes('Thứ Năm, 1/1 · Ngày 1 | 09:00'), '');
check('index.html: #hud-clock.tet thu nhỏ font (12.5px, không letter-spacing) cho dòng Tết 1 dòng',
  /#hud-clock\.tet \{[^}]*font-size: 12\.5px/.test(indexHtml) && /#hud-clock\.tet \{[^}]*letter-spacing: 0/.test(indexHtml), '');
check('index.html: #hud-clock vẫn white-space normal (mobile được 2 dòng)',
  /#hud-clock \{[^}]*white-space: normal/.test(indexHtml), '');
check('index.html: #hud-env dài cắt ngắn có "…" thay vì wrap 2 dòng',
  /\.hud-env-line \{[^}]*white-space: nowrap/.test(indexHtml)
  && /\.hud-env-line \{[^}]*overflow: hidden/.test(indexHtml)
  && /\.hud-env-line \{[^}]*text-overflow: ellipsis/.test(indexHtml), '');
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 4. Autotest + wiring ----------------------------------------------------
check('autotest: có test hudclock (NAMES + dispatch + method)',
  autoSrc.includes("'hudclock',") && autoSrc.includes('hudclock: () => this.autotestHudclock(),')
  && autoSrc.includes('async autotestHudclock()'), '');
check('autotest hudclock: kiểm ngày 50 (dòng Tết dài nhất) vừa 1 dòng trên desktop',
  autoSrc.includes('debugSetDay(50)') && autoSrc.includes("classList.contains('tet')")
  && autoSrc.includes('dòng Tết dài nhất vẫn 2 dòng'), '');
check('autotest hudclock: kiểm #hud-env dài cắt "…" 1 dòng (scrollWidth/scrollHeight)',
  autoSrc.includes('scrollWidth') && autoSrc.includes('scrollHeight'), '');
check('wiring: check_all đăng ký check_hudclock3d.mjs', checkAll.includes('check_hudclock3d.mjs'), 'not registered');
check('wiring: check_autotest3d pin 49 test (hudclock là test thứ 41)',
  checkAutotest.includes('length === 49') && checkAutotest.includes("'hudclock'"), '');

console.log(`\nhudclock3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
