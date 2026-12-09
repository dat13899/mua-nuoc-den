// UI đợt 1 — HUD layout kiểu Project Zomboid (node, đọc index.html +
// 3d.html + main3d.ts, không browser): đồng hồ lên top-right như B41/B42
// (block ngày/giờ + mùa + thời tiết + nhiệt độ, trên cùng #hud-tr),
// top-left chỉ giữ thông tin vị trí (quận/đường/trong nhà + la bàn),
// theme tối (panel đen mờ, viền xám mỏng, accent vàng nhạt muted),
// nút #hud-bot nhỏ gọn, mobile có media query + safe-area.
// Không đổi tên/xóa ID HUD cũ — chỉ đổi vị trí/appearance.
// Fail-on-old: FAILS on master 8758f67 (đồng hồ còn ở top-left, chưa
// có block CSS marker `UI đợt 1 — HUD layout kiểu Zomboid`).
// Run: node scripts/check_hudlayout3d.mjs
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
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');

// --- 2. Đủ ID HUD cũ còn tồn tại -------------------------------------------
const HUD_IDS = ['hud-zone', 'hud-clock', 'hud-save', 'hud-street', 'hud-weather',
  'hud-env', 'hud-indoor', 'hud-compass', 'hud-weapon', 'hud-weight', 'hud-serum',
  'hud-z', 'hud-kills'];
for (const id of HUD_IDS) {
  check(`index.html còn id="${id}"`, html.includes(`id="${id}"`), 'missing');
}
for (const id of HUD_IDS) {
  check(`main3d vẫn grab #${id}`, main3d.includes(`getElementById('${id}')`), 'not grabbed');
}

// --- 3. Bố cục: đồng hồ ở top-right, vị trí ở top-left ---------------------
const tlStart = html.indexOf('id="hud-tl"');
const trStart = html.indexOf('id="hud-tr"');
const botStart = html.indexOf('id="hud-bot"');
check('thứ tự vùng HUD: tl < tr < bot', tlStart > 0 && tlStart < trStart && trStart < botStart,
  `${tlStart}/${trStart}/${botStart}`);
const tlRegion = html.slice(tlStart, trStart);
const trRegion = html.slice(trStart, botStart);
for (const id of ['hud-zone', 'hud-street', 'hud-indoor', 'hud-compass']) {
  check(`#${id} ở top-left`, tlRegion.includes(`id="${id}"`), 'not in hud-tl');
}
for (const id of ['hud-clock', 'hud-weather', 'hud-save']) {
  check(`#${id} ở top-right`, trRegion.includes(`id="${id}"`), 'not in hud-tr');
}
for (const id of ['hud-clock', 'hud-weather', 'hud-save', 'hud-env']) {
  check(`#${id} KHÔNG còn ở top-left`, !tlRegion.includes(`id="${id}"`), 'still in hud-tl');
}
// Đồng hồ là block đầu tiên của #hud-tr (trên thanh máu + moodles).
check('block đồng hồ đứng đầu #hud-tr', trRegion.indexOf('hud-clock-block') < trRegion.indexOf('bar-row'),
  'clock not first');
check('#hud-save nằm trong block đồng hồ (hàng thời tiết)',
  trRegion.indexOf('id="hud-save"') > trRegion.indexOf('hud-clock-block')
  && trRegion.indexOf('id="hud-save"') < trRegion.indexOf('bar-row')
  && trRegion.includes('hud-weather-row'), 'save not in clock block');
check('#moodles còn trong #hud-tr, dưới block đồng hồ',
  trRegion.includes('id="moodles"') && trRegion.indexOf('id="moodles"') > trRegion.indexOf('hud-clock-block'),
  'moodles moved/covered');
// hud-env dời xuống top-right (dưới tr-meta), không mất.
check('#hud-env ở top-right dưới tr-meta',
  trRegion.indexOf('id="hud-env"') > trRegion.indexOf('tr-meta'), 'env not under meta');

// --- 4. Theme Zomboid: block CSS mới ----------------------------------------
const marker = 'UI đợt 1 — HUD layout kiểu Zomboid';
check('có block CSS marker UI đợt 1', html.includes(marker), 'no marker');
const blockStart = html.indexOf(marker);
const blockEnd = html.indexOf('/* Floating interaction prompt', blockStart);
const block = blockStart >= 0 && blockEnd > blockStart ? html.slice(blockStart, blockEnd) : '';
check('panel nền đen mờ rgba(10, 10, 10, 0.62)', block.includes('rgba(10, 10, 10, 0.62)'), 'no dark panel');
check('viền xám mỏng rgba(255, 255, 255, 0.14)', block.includes('rgba(255, 255, 255, 0.14)'), 'no thin border');
check('accent vàng nhạt muted #c9a86a', block.includes('#c9a86a'), 'no muted accent');
check('block mới không dùng vàng chói #f7d37a', !block.includes('#f7d37a'), 'bright gold leaked in');
check('đồng hồ nổi bật 14px/800 màu #e6c87a',
  block.includes('#hud-clock') && block.includes('font-size: 14px') && block.includes('#e6c87a'), 'clock not prominent');
check('nút bot nhỏ gọn (min-height 30px, padding 5px 9px, 1 hàng trên desktop)',
  block.includes('min-height: 30px') && block.includes('padding: 5px 9px') && block.includes('flex-wrap: nowrap'), 'buttons not compact');
check('nút bot wrap lại ở màn hẹp (900px) + grid 3 cột ở mobile',
  block.includes('@media (max-width: 900px)') && block.includes('grid-template-columns: repeat(3, 1fr)'), 'no narrow wrap');

// --- 5. Đủ 10 nút bottom (UI đợt 4 thêm Nhiệm vụ [J]) -----------------------
const BOT_BTNS = ['btn-inv', 'btn-health', 'btn-skills', 'btn-craft', 'btn-map',
  'btn-quest', 'btn-marks', 'btn-radio', 'btn-flash', 'btn-pause'];
for (const id of BOT_BTNS) {
  check(`nút bottom còn id="${id}"`, html.includes(`id="${id}"`), 'missing');
}
const botRegion = html.slice(botStart);
check('10 nút đều nằm trong #hud-bot', BOT_BTNS.every((id) => botRegion.includes(`id="${id}"`)), 'button outside hud-bot');

// --- 6. Mobile: media query + safe zone --------------------------------------
check('có media query mobile 640px', block.includes('@media (max-width: 640px)'), 'no mobile query');
check('safe-area-inset cho top/bottom', block.includes('env(safe-area-inset-top)') && block.includes('env(safe-area-inset-bottom)'), 'no safe-area');
check('mobile: nút chạm ≥34px', block.includes('min-height: 34px'), 'touch target too small');
check('mobile: hint-line ẩn để gọn', block.includes('.hint-line { display: none; }'), 'hint not hidden');

// --- 7. Wiring ---------------------------------------------------------------
check('check_all đăng ký check_hudlayout3d', checkAll.includes('check_hudlayout3d.mjs'), 'not registered');

console.log(`\nhudlayout3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
