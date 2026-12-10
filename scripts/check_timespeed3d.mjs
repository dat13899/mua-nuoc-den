// Tốc độ thời gian kiểu Project Zomboid (UI đợt 5): chỉ Pause/Cài đặt
// mới dừng thế giới — mở túi/chế tạo/bản đồ thì đồng hồ + zombie vẫn
// chạy; nút ❚❚/1×/2×/3× cạnh đồng hồ + phím [T] xoay vòng.
// Trước đây toàn bộ tick sim nằm trong `!anyModalOpen()` nên mở BẤT
// KỲ modal nào cũng đóng băng thời gian/zombie/đói/khát.
// Fail-on-old: FAILS on master ded2534 (no timespeed3d.ts).
// Run: node scripts/check_timespeed3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-timespeed3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-timespeed3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const tsSrc = readFileSync('src/renderer3d/timespeed3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('timespeed3d: no three import', !/from\s+['"]three['"]/.test(tsSrc), 'imports three');
check('timespeed3d: no document usage', !/\bdocument\./.test(tsSrc), 'touches document');
check('timespeed3d: no window usage', !/\bwindow\./.test(tsSrc), 'touches window');
check('timespeed3d: exports speeds + labels + fns',
  Array.isArray(m.TIME_SPEEDS) && m.TIME_SPEED_DEFAULT === 1
  && typeof m.timeSpeedFactor === 'function' && typeof m.nextTimeSpeed === 'function'
  && typeof m.isTimeSpeed === 'function' && typeof m.clampTimeSpeed === 'function', '');

// --- 1. Logic thuần: 4 mức + nhãn + xoay vòng + kẹp ------------------------
check('speeds: đúng 4 mức 0/1/2/3', JSON.stringify(m.TIME_SPEEDS) === '[0,1,2,3]', JSON.stringify(m.TIME_SPEEDS));
check('labels: ❚❚/1×/2×/3×',
  m.TIME_SPEED_LABELS[0] === '❚❚' && m.TIME_SPEED_LABELS[1] === '1×'
  && m.TIME_SPEED_LABELS[2] === '2×' && m.TIME_SPEED_LABELS[3] === '3×', JSON.stringify(m.TIME_SPEED_LABELS));
check('factor: 0 dừng, 1/2/3 nhân đúng',
  m.timeSpeedFactor(0) === 0 && m.timeSpeedFactor(1) === 1 && m.timeSpeedFactor(2) === 2 && m.timeSpeedFactor(3) === 3, '');
check('cycle: 1→2→3→0→1 (tạm dừng để cuối)',
  m.nextTimeSpeed(1) === 2 && m.nextTimeSpeed(2) === 3 && m.nextTimeSpeed(3) === 0 && m.nextTimeSpeed(0) === 1, '');
check('clamp: lạ → 1, hợp lệ giữ nguyên',
  m.clampTimeSpeed(9) === 1 && m.clampTimeSpeed('x') === 1 && m.clampTimeSpeed(null) === 1
  && m.clampTimeSpeed(0) === 0 && m.clampTimeSpeed(3) === 3, '');
check('isTimeSpeed: chỉ 0/1/2/3',
  m.isTimeSpeed(0) && m.isTimeSpeed(3) && !m.isTimeSpeed(4) && !m.isTimeSpeed('1'), '');

// --- 2. Wiring main3d: state + cổng pause ----------------------------------
check('main3d: import timespeed3d (clamp/next/type/default)',
  main3d.includes("from './timespeed3d'") && main3d.includes('clampTimeSpeed') && main3d.includes('nextTimeSpeed'), '');
check('main3d: state timeSpeed mặc định 1 + setter setTimeSpeed',
  main3d.includes('let timeSpeed: TimeSpeed = TIME_SPEED_DEFAULT') && main3d.includes('function setTimeSpeed'), '');
check('main3d: isSimPaused chỉ dừng khi tốc độ 0 hoặc modal Pause/Cài đặt mở',
  main3d.includes('function isSimPaused()')
  && main3d.includes("timeSpeed === 0 || modalPause.style.display === 'flex' || modalSettings.style.display === 'flex'"), '');
check('main3d: cổng sim dùng isSimPaused, KHÔNG còn anyModalOpen ở cổng đó',
  main3d.includes('if (currentMap && !state.dead && !gameWon && !isSimPaused())')
  && !main3d.includes('if (currentMap && !state.dead && !gameWon && !anyModalOpen())'), '');
check('main3d: clockDt nhân cả debug clockSpeed lẫn timeSpeed',
  main3d.includes('const clockDt = dt * 4.0 * debugFlags.clockSpeed * timeSpeed'), '');
check('main3d: đồng hồ + vũng nước dùng clockDt',
  main3d.includes('state.gameMinutes += clockDt') && main3d.includes('updatePuddleWetness(puddleWet, fxMgr.raining, clockDt)'), '');
check('main3d: máy phát + lửa trại cháy theo phút game × timeSpeed',
  main3d.includes('(dt * 4 * timeSpeed) / 60'), '');
check('main3d: prompt [E] ẩn khi modal đang mở',
  main3d.includes("const promptText = anyModalOpen() ? '' : interactPrompt(buildInteractCtx())"), '');
check('main3d: phím [T] xoay tốc độ, không xoay khi gõ trong input',
  main3d.includes("if (e.code === kb().timespeed)") && main3d.includes('setTimeSpeed(nextTimeSpeed(timeSpeed))')
  && main3d.includes("if (!typingInField) setTimeSpeed(nextTimeSpeed(timeSpeed))"), '');
check('main3d: nút tốc độ gắn click → setTimeSpeed theo data-speed',
  main3d.includes("document.querySelectorAll('#hud-timespeed [data-speed]')")
  && main3d.includes('setTimeSpeed(clampTimeSpeed(Number((b as HTMLElement).dataset.speed)))'), '');
check('main3d: syncHud tô nút đang chọn (active theo timeSpeed)',
  main3d.includes("b.classList.toggle('active', Number(b.dataset.speed) === timeSpeed)"), '');
check('main3d: timeSpeed KHÔNG lưu vào save (phiên chơi, như Zomboid)',
  !readFileSync('src/renderer3d/save3d.ts', 'utf8').includes('timeSpeed'), 'timeSpeed in save3d');

// --- 3. HTML: 4 nút + CSS + byte-identical -------------------------------
check('index.html: 4 nút tốc độ trong #hud-timespeed (0/1/2/3)',
  indexHtml.includes('id="hud-timespeed"')
  && ['data-speed="0"', 'data-speed="1"', 'data-speed="2"', 'data-speed="3"'].every((s) => indexHtml.includes(s)), '');
check('index.html: nút 1× sáng mặc định',
  indexHtml.includes('class="hud-ts-btn active" data-speed="1"'), '');
check('index.html: CSS block marker UI đợt 5 + .hud-ts-btn',
  indexHtml.includes('/* UI đợt 5 — tốc độ thời gian kiểu Zomboid') && indexHtml.includes('.hud-ts-btn'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 4. Autotest timespeed (thứ 52) ---------------------------------------
check('autotest: có test timespeed (NAMES + dispatch + method)',
  autoSrc.includes("'timespeed'") && autoSrc.includes('timespeed: () => this.autotestTimespeed()')
  && autoSrc.includes('async autotestTimespeed()'), '');
check('autotest: host lộ timeSpeed cho test',
  autoSrc.includes('timeSpeed: TimeSpeed') && main3d.includes('get timeSpeed() { return timeSpeed; }')
  && main3d.includes('set timeSpeed(v) { timeSpeed = clampTimeSpeed(v); }'), '');
check('autotest: freshStart + cleanup reset timeSpeed về 1',
  count(autoSrc, 'this.h.timeSpeed = 1;') === 2, `count=${count(autoSrc, 'this.h.timeSpeed = 1;')}`);
check('autotest: test kiểm mở modal đồng hồ vẫn chạy + Pause/0 đứng yên + 3× nhanh hơn 1× + [T] xoay vòng',
  autoSrc.includes('mở modal đồng hồ vẫn chạy') && autoSrc.includes('tốc độ 0 mà đồng hồ vẫn chạy')
  && autoSrc.includes('3× không nhanh hơn hẳn 1×') && autoSrc.includes("code: 'KeyT'"), '');
check('wiring: check_autotest3d pin 102 test (timespeed là test thứ 52)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'timespeed'"), '');

// --- 5. Đăng ký check_all --------------------------------------------------
check('check_all: đăng ký check_timespeed3d sau check_craftsearch3d',
  checkAll.includes('check_timespeed3d.mjs')
  && checkAll.indexOf('check_timespeed3d.mjs') > checkAll.indexOf('check_craftsearch3d.mjs'), '');

console.log(`\ntimespeed3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
