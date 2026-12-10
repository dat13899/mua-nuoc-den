// Đồng hồ xe khi lái kiểu Project Zomboid (UI đợt 6): khi đang lái xe
// thì hiện bảng cố định trong #hud-tr — tốc độ km/h số thật, thanh xăng
// + %, dòng cảnh báo chỉ khi có bộ phận cần chú ý; xuống xe thì ẩn.
// Trước đây tốc độ xe máy/ô tô không hiện ở đâu cả (chỉ xe đạp có km/h
// trong tooltip moodle), xăng/bộ phận cũng chỉ nằm trong tooltip moodle
// xe — phải hover đúng icon mới thấy, mà moodle xe xếp cuối nên khi
// nhiều moodle thì bị cắt mất đúng lúc đang lái.
// Fail-on-old: FAILS on master f22c521 (no cardash3d.ts).
// Run: node scripts/check_cardash3d.mjs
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

const out = join(tmpdir(), 'check-cardash3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-cardash3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const cdSrc = readFileSync('src/renderer3d/cardash3d.ts', 'utf8');
const vehSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('cardash3d: no three import', !/from\s+['"]three['"]/.test(cdSrc), 'imports three');
check('cardash3d: no document usage', !/\bdocument\./.test(cdSrc), 'touches document');
check('cardash3d: no window usage', !/\bwindow\./.test(cdSrc), 'touches window');
check('cardash3d: exports motorKmh + bicycleKmh + dashWarnings + CARDASH_WARN',
  typeof m.motorKmh === 'function' && typeof m.bicycleKmh === 'function'
  && typeof m.dashWarnings === 'function' && typeof m.CARDASH_WARN === 'object', '');

// --- 1. Logic thuần: đổi km/h + cảnh báo ----------------------------------
check('motorKmh: 24 m/s → 86 km/h, 20 m/s → 72 km/h, 0 → 0, lùi vẫn dương',
  m.motorKmh(24) === 86 && m.motorKmh(20) === 72 && m.motorKmh(0) === 0 && m.motorKmh(-10) === 36, '');
check('bicycleKmh: 15 m/s → 18 km/h (khớp BICYCLE3D.kmhFactor 1,2)',
  m.bicycleKmh(15) === 18 && m.bicycleKmh(0) === 0 && m.bicycleKmh(-5) === 6, '');
check('thresholds: khớp VEHICLES3D (máy yếu 30 / lốp 25 / thân 30)',
  m.CARDASH_WARN.engineWeakBelow === 30 && m.CARDASH_WARN.tiresBadBelow === 25
  && m.CARDASH_WARN.bodyBadBelow === 30
  && vehSrc.includes('engineWeakBelow: 30') && vehSrc.includes('tiresBadBelow: 25')
  && vehSrc.includes('heavyDamageBelow: 30'), '');
const goodMotor = { kind: 'car', fuel: 80, body: 90, engine: 90, battery: 90, tires: 90, engineOff: false };
check('dashWarnings: xe tốt thì rỗng',
  JSON.stringify(m.dashWarnings(goodMotor)) === '[]', JSON.stringify(m.dashWarnings(goodMotor)));
check('dashWarnings: chết máy + xăng thấp + thân/máy/lốp/ắc-quy yếu đều báo',
  (() => {
    const w = m.dashWarnings({ kind: 'car', fuel: 10, body: 20, engine: 20, battery: 20, tires: 20, engineOff: true });
    return w.length === 6 && w[0].includes('Chết máy') && w.some((s) => s.includes('Xăng thấp'))
      && w.some((s) => s.includes('Thân hỏng nặng')) && w.some((s) => s.includes('Máy yếu'))
      && w.some((s) => s.includes('Lốp mòn')) && w.some((s) => s.includes('Ắc-quy yếu'));
  })(), '');
check('dashWarnings: hết xăng (0%) báo riêng, không báo thêm xăng thấp',
  (() => {
    const w = m.dashWarnings({ ...goodMotor, fuel: 0 });
    return w.length === 1 && w[0].includes('Hết xăng');
  })(), '');
check('dashWarnings: xe đạp bỏ qua xăng/máy/ắc-quy, chỉ báo thân/lốp',
  (() => {
    const w = m.dashWarnings({ kind: 'bicycle', fuel: 100, body: 20, engine: 100, battery: 100, tires: 20, engineOff: false });
    return w.length === 2 && w.some((s) => s.includes('Thân hỏng nặng')) && w.some((s) => s.includes('Lốp mòn'));
  })(), '');

// --- 2. Wiring main3d: renderCarDash + syncHud ------------------------------
check('main3d: import cardash3d (dashWarnings + motorKmh)',
  main3d.includes("from './cardash3d'") && main3d.includes('dashWarnings') && main3d.includes('motorKmh'), '');
check('main3d: renderCarDash tồn tại, ẩn khi không lái + hiện khi lái',
  main3d.includes('function renderCarDash(dtSim = 0): void')
  && main3d.includes("if (!drivingVehicle) {") && main3d.includes("carDashEl.style.display = 'none'")
  && main3d.includes("carDashEl.style.display = 'block'"), '');
check('main3d: xe đạp dùng bicycleDisplayKmh(dtSim), xe máy/ô tô dùng motorKmh(speed)',
  main3d.includes("v.kind === 'bicycle' ? bicycleDisplayKmh(dtSim) : motorKmh(v.speed)"), '');
// Xe đạp đo tốc độ theo thời gian SIM (dt từng frame), không theo
// wall-clock: lúc fps thấp dt bị clamp nên đo bằng Date.now() sẽ đọc
// thiếu; mốc chỉ dời khi đã đo xong (đủ 0,05s sim).
check('main3d: bicycleDisplayKmh đo theo thời gian SIM (dtSim + elapsed, không Date.now)',
  main3d.includes('function bicycleDisplayKmh(dtSim = 0)')
  && main3d.includes('const elapsed = bikeSpeedSample.elapsed + dtSim')
  && main3d.includes('bikeSpeedSample.elapsed = elapsed')
  && (() => {
    const i = main3d.indexOf('function bicycleDisplayKmh(dtSim = 0)');
    const body = main3d.slice(i, main3d.indexOf('\n}\n', i));
    return !body.includes('Date.now()');
  })(), '');
check('main3d: xe đạp ẩn hàng xăng, xe máy/ô tô hiện thanh xăng theo %',
  main3d.includes("carDashFuelRowEl.style.display = 'none'")
  && main3d.includes("carDashFuelBarEl.style.width = `${Math.max(0, Math.min(100, fuel))}%`"), '');
check('main3d: cảnh báo từ dashWarnings, rỗng thì ẩn dòng',
  main3d.includes('const warns = dashWarnings(v)') && main3d.includes("carDashWarnEl.style.display = 'none'")
  && main3d.includes("carDashWarnEl.textContent = warns.join(' · ')"), '');
// UI đợt 7 — bỏ moodle xe trùng lặp: dòng tình trạng Thân/Máy/Ắc-quy/
// Lốp (xe đạp: Khung/Lốp) chuyển sang car-dash, luôn hiện khi lái;
// sig-cache gồm cả số tình trạng nên hỏng thêm khi lái thì dòng đổi.
check('main3d: car-dash luôn hiện dòng tình trạng Thân/Máy/Ắc-quy/Lốp (xe đạp: Khung/Lốp)',
  main3d.includes("carDashCondEl.textContent = cond")
  && main3d.includes("`Thân ${Math.round(drivingVehicle.body)} · Máy ${Math.round(drivingVehicle.engine)} · Ắc-quy ${Math.round(drivingVehicle.battery)} · Lốp ${Math.round(drivingVehicle.tires)}`")
  && main3d.includes("`Khung ${Math.round(drivingVehicle.body)} · Lốp ${Math.round(drivingVehicle.tires)}`")
  && main3d.includes("const sig = `${v.kind}|${v.name}|${kmh}|${fuel}|${cond}|${warns.join(',')}`"), '');
check('main3d: syncHud gọi renderCarDash (sau renderHotbar)',
  main3d.includes('renderHotbar();\n  // UI đợt 6 — đồng hồ xe khi lái: chỉ hiện khi đang lái, ẩn khi xuống xe.\n  renderCarDash();'), '');
// syncHud throttle 0,3s nên đồng hồ chỉ cập nhật qua syncHud sẽ giật
// từng nấc (fps thấp kẹt số cũ cả giây): nhánh lái trong animate phải
// gọi renderCarDash() mỗi khung hình (sig-cache nên rẻ).
check('main3d: nhánh lái trong animate gọi renderCarDash() mỗi frame (không đợi syncHud throttle 0,3s)',
  main3d.includes('zombieAi.emitNoise(player.x, player.z, NOISE_RADIUS_3D.car, zombies, { zombieIndex });\n      }\n      // UI đợt 6 — đồng hồ xe cập nhật mỗi khung hình, không qua\n      // syncHud (throttle 0,3s): tốc độ đổi liên tục, đợi throttle\n      // thì đồng hồ giật từng nấc 0,3s, lúc fps thấp còn kẹt số cũ\n      // cả giây; renderCarDash có sig-cache nên gọi mỗi frame vẫn rẻ.\n      // Truyền dt để đồng hồ xe đạp đo theo thời gian SIM.\n      renderCarDash(dt);'), '');
check('main3d: cardash KHÔNG lưu vào save (chỉ hiển thị, như timespeed)',
  !readFileSync('src/renderer3d/save3d.ts', 'utf8').includes('cardash'), 'cardash in save3d');

// --- 3. HTML: #car-dash + CSS + byte-identical ------------------------------
check('index.html: #car-dash trong #hud-tr với đủ id con (kmh/tên/xăng/cảnh báo/tình trạng)',
  indexHtml.includes('id="car-dash"') && indexHtml.includes('id="car-dash-kmh"')
  && indexHtml.includes('id="car-dash-name"') && indexHtml.includes('id="car-dash-fuelrow"')
  && indexHtml.includes('id="car-dash-fuelbar"') && indexHtml.includes('id="car-dash-fuel"')
  && indexHtml.includes('id="car-dash-warn"') && indexHtml.includes('id="car-dash-cond"')
  && indexHtml.indexOf('id="car-dash"') > indexHtml.indexOf('id="hud-tr"')
  && indexHtml.indexOf('id="car-dash"') < indexHtml.indexOf('id="hud-bot"'), '');
check('index.html: CSS .car-dash-cond cho dòng tình trạng',
  indexHtml.includes('.car-dash-cond'), '');
check('index.html: mặc định ẩn (display:none), tốc độ + xăng có sẵn trong HTML',
  indexHtml.includes('<div id="car-dash" style="display:none">')
  && indexHtml.includes('<b id="car-dash-kmh">0</b> km/h'), '');
check('index.html: CSS block marker UI đợt 6 + .car-dash-top/.car-dash-speed/.car-dash-warn',
  indexHtml.includes('/* UI đợt 6 — đồng hồ xe khi lái kiểu Zomboid')
  && indexHtml.includes('.car-dash-top') && indexHtml.includes('#car-dash-kmh')
  && indexHtml.includes('.car-dash-warn'), '');
check('index.html: CSS mobile ≤640px gọn lại (km/h 16px)',
  indexHtml.includes('@media (max-width: 640px)') && indexHtml.includes('#car-dash-kmh { font-size: 16px; }'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 4. Autotest cardash (thứ 56) ------------------------------------------
check('autotest: có test cardash (NAMES + dispatch + method)',
  autoSrc.includes("'cardash'") && autoSrc.includes('cardash: () => this.autotestCardash()')
  && autoSrc.includes('async autotestCardash()'), '');
check('autotest: test kiểm xe máy/ô tô (km/h + xăng đúng số thật) + xe đạp (ẩn xăng) + xuống xe ẩn bảng',
  autoSrc.includes("lái thử 3 xe máy/ô tô mà đồng hồ vẫn 0 km/h")
  && autoSrc.includes("đạp xe đạp mà hàng xăng vẫn hiện")
  && autoSrc.includes("xuống xe máy/ô tô mà đồng hồ xe vẫn hiện")
  && autoSrc.includes("xuống xe đạp mà đồng hồ xe vẫn hiện"), '');
check('wiring: check_autotest3d pin 101 test (cardash là test thứ 56)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'cardash'"), '');
// --- 5. Đăng ký check_all --------------------------------------------------
check('check_all: đăng ký check_cardash3d sau check_timespeed3d',
  checkAll.includes('check_cardash3d.mjs')
  && checkAll.indexOf('check_cardash3d.mjs') > checkAll.indexOf('check_timespeed3d.mjs'), '');

console.log(`\ncardash3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
