// check_hudlayout23d.mjs — HUD layout 2 kiểu Zomboid, UI đợt 7 (node,
// đọc index.html + 3d.html + main3d.ts + moodles3d.ts + autotest3d.ts):
// 1) prompt [E] dời lên trên #hud-bot (desktop 152px, mobile 240px,
// màn ngắn 250px) thay vì 96px che hotbar/nút; 2) màn ngắn/xoay ngang
// (max-height 500px): #hud-tr gọn + max-height/cuộn, ẩn hint-line,
// cụm cảm ứng xếp 1 hàng 7 nút dồn trái + đáy vùng cảm ứng 180px,
// car-dash gọn lại; 3) mobile portrait: nút cảm ứng 48px + ẩn dòng env phụ + moodle lên
// 3) mobile portrait: nút cảm ứng 48px + ẩn dòng env phụ + moodle lên
// đầu panel (order:-1) + #hud-tr chặn max-height để cụm nút không đè
// moodle cuối #hud-tr (đo thật: xấu nhất moodle 2 hàng + car-dash thì
// #hud-tr đáy 497, cụm nút đỉnh 399 — che 98px nếu không chặn); 4) 3
// moodle xe bỏ hẳn (trùng car-dash); 5) số zombie còn lại chỉ hiện ở
// debug mode (?debug=1).
// Fail-on-old: FAILS on master 08632ac (prompt còn bottom: 96px, chưa
// có block CSS marker `UI đợt 7 — HUD layout 2`).
// Run: node scripts/check_hudlayout23d.mjs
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
const moodlesSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodles = readFileSync('scripts/check_moodles3d.mjs', 'utf8');

// --- 1. index.html và 3d.html đồng nhất ------------------------------------
check('index.html và 3d.html byte-identical', html === html3d, html === html3d ? '' : 'diverge');
check('block CSS marker UI đợt 7 — HUD layout 2', html.includes('UI đợt 7 — HUD layout 2'), 'missing marker');
const b7Start = html.indexOf('UI đợt 7 — HUD layout 2');
const b7 = b7Start >= 0 ? html.slice(b7Start) : '';

// --- 2. Prompt [E] dời lên trên #hud-bot ------------------------------------
check('prompt [E] desktop bottom: 152px (không còn 96px che hotbar)',
  html.includes('bottom: 152px') && !html.includes('bottom: 96px'), '');
check('prompt [E] mobile portrait bottom: 240px (qua mép trên #hud-bot ~227px)',
  b7.includes('#interact-prompt { bottom: 240px; }'), '');
check('prompt [E] màn ngắn tách desktop 180px / touch 250px (đợt 27 hudwrap: đo thật 844×390 touch #hud-bot mép trên ~218, ngưỡng autotest 215, nên 180px khe 8px với #hud-bot; touch giữ 250px thì đáy prompt y 140, qua đỉnh cụm 1 hàng 162; desktop lùn 1396×450 #hud-bot mép trên y 278 nên 180px khe 8px, còn 250px lơ lửng cách 78px)',
  b7.includes('#interact-prompt { bottom: 180px; }')
  && b7.includes('@media (max-height: 500px) and (pointer: coarse)')
  && b7.includes('#interact-prompt { bottom: 250px; }'), '');

// --- 3. #hud-tr không tràn viewport ------------------------------------------
check('#hud-tr có max-height + cuộn trong (lưới an toàn mọi màn)',
  html.includes('#hud-tr { top: max(10px, env(safe-area-inset-top))') && html.includes('max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px); overflow-y: auto;'), '');
check('màn ngắn: #hud-tr gọn 220px + max-height/cuộn (đợt 18 hudoverlap thu từ 232px để #hud-bot 340px không đè)',
  b7.includes('#hud-tr { width: 220px; max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px); overflow-y: auto; gap: 5px; }'), '');
check('màn ngắn: tr-meta gọn 3 dòng (Đang cầm + Đạn + Túi/Huyết thanh) thay vì ẩn hẳn + dòng env phụ vẫn ẩn (UI đợt 14 — trmeta; đợt 17 jamsignal thêm dòng đạn riêng)',
  b7.includes('#hud-tr .tr-meta { font-size: 10.5px; line-height: 1.35; margin-top: 4px; padding-top: 4px; }')
  && b7.includes('#hud-tr .tr-meta > div:nth-child(n+4) { display: none; }')
  && b7.includes('#hud-tr .tr-meta > div:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }')
  && !b7.includes('#hud-tr .tr-meta { display: none; }')
  && b7.includes('#hud-tr #hud-env { display: none; }'), '');
check('màn ngắn: moodle tối đa 1 hàng + ẩn hint-line (đợt 19 moodlefix: rule thêm order:-1 để moodles lên đầu panel, max-height 34px không đổi)',
  b7.includes('#moodles { max-height: 34px; order: -1; }') && b7.includes('.hint-line { display: none; }'), '');
check('màn ngắn: cụm cảm ứng 1 hàng 7 nút dồn trái sau joystick + đáy vùng cảm ứng 180px + inset-bottom (đo thật: cụm 4×2 ở cột phải đè kín 4 thanh trạng thái #hud-tr; 1 hàng x 140–530, y 162–210 thì tránh #hud-tr x≥600 + hotbar mép trên ~218, ngưỡng autotest 215 — đợt 23 hudbotfix đưa hint-compact ra khỏi flow để mép trên về ~218 từ 187 hồi quy đợt 22; đợt 20 safezone cộng env(safe-area-inset-bottom) để không chạm home indicator ngang)',
  b7.includes('#mobile-touch { padding-bottom: calc(180px + env(safe-area-inset-bottom)); justify-content: flex-start; gap: 16px; }')
  && b7.includes('.touch-acts { grid-template-columns: repeat(7, 48px); }'), '');
check('màn ngắn: car-dash gọn lại (km/h 15px, cảnh báo 10px)',
  b7.includes('#car-dash-kmh { font-size: 15px; }') && b7.includes('.car-dash-warn { font-size: 10px; }'), '');
check('đáy vùng cảm ứng gốc 104px + mobile 226px + inset-bottom còn nguyên (đợt 20 safezone: 226px thành calc(226px + env(safe-area-inset-bottom)), không notch thì env() = 0 nên số đo y hệt cũ)',
  html.includes('padding: 18px 20px 104px') && html.includes('#mobile-touch { padding-bottom: calc(226px + env(safe-area-inset-bottom)); }'), '');

// --- 3b. Đợt 20 — safezone: viewport-fit=cover + env() thật trong cụm cảm ứng ---
// (check_hudlayout3d.mjs:102 chỉ pin env() "có mặt" trong block UI đợt 1 —
// cảm giác an toàn giả: meta thiếu viewport-fit=cover thì env() = 0 trên
// máy tai thỏ, và #mobile-touch không dùng env() ở breakpoint nào. Ở đây
// assert cả hai: meta có viewport-fit=cover VÀ rule gốc #mobile-touch
// dùng env() cho cả 3 phía.)
const metaViewport = html.match(/<meta name="viewport" content="([^"]+)"\s*\/>/)?.[1] ?? '';
check('meta viewport có viewport-fit=cover (không có thì env(safe-area-inset-*) = 0 trên máy tai thỏ)',
  metaViewport.includes('viewport-fit=cover'), metaViewport);
const mtBaseStart = html.indexOf('    #mobile-touch {');
const mtBaseRule = mtBaseStart >= 0 ? html.slice(mtBaseStart, html.indexOf('}', mtBaseStart) + 1) : '';
check('rule gốc #mobile-touch chừa inset trái/phải (joystick + cụm nút không chui dưới mép vuốt)',
  mtBaseRule.includes('padding-left: max(20px, env(safe-area-inset-left))')
  && mtBaseRule.includes('padding-right: max(20px, env(safe-area-inset-right))'), '');
check('rule gốc #mobile-touch chừa inset-bottom (không chạm home indicator)',
  mtBaseRule.includes('padding-bottom: calc(104px + env(safe-area-inset-bottom))'), '');

// --- 4. Mobile portrait: cụm nút không đè moodle ------------------------------
check('mobile: nút cảm ứng 48px (cụm 2×4 thấp xuống 219px thay vì 251px)',
  b7.includes(".tbtn { width: 48px; height: 48px; font-size: 11px; }"), '');
check('mobile: ẩn dòng env phụ + gọn gap/tr-meta trong #hud-tr',
  b7.includes('#hud-tr #hud-env { display: none; }')
  && b7.includes('#hud-tr .tr-meta { line-height: 1.35; }'), '');
check('mobile: moodle lên đầu panel #hud-tr (order:-1, kiểu Zomboid)',
  b7.includes('#moodles { order: -1; }'), '');
check('mobile: #hud-tr chặn max-height max(160px, 100vh-464px) để đáy luôn trên đỉnh cụm nút (464 = 226 đáy cụm + 219 cao cụm + 9 khe hở + 10 top panel)',
  b7.includes('#hud-tr { gap: 6px; max-height: max(160px, calc(100vh - 464px)); max-height: max(160px, calc(100dvh - 464px)); }'), '');
check('autotest: hudlayout2 có bước 3b xấu nhất (moodle 2 hàng + car-dash ép hiện, đo đồng bộ)',
  autoSrc.includes('moodle 2 hàng + car-dash') && autoSrc.slice(autoSrc.indexOf('async autotestHudlayout2')).includes('data-moodle="probe')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudlayout2')).includes("order:-1"), '');

// --- 5. Moodles xe bỏ hẳn (trùng car-dash) ------------------------------------
check('main3d: không còn pushMoodle xe nào (vehicle / damaged / engineoff)',
  !main3d.includes("pushMoodle('good', 'vehicle'") && !main3d.includes("pushMoodle('warn', 'vehicle-damaged'")
  && !main3d.includes("pushMoodle('warn', 'vehicle-engineoff'"), '');
check('main3d: giữ logic reset mẫu đo tốc độ xe đạp khi lái xe khác/xuống xe',
  main3d.includes("if (drivingVehicle.kind !== 'bicycle') bikeSpeedSample = null;")
  && main3d.includes('} else bikeSpeedSample = null;'), '');
check('moodles3d: MOODLE_IDS không còn 3 id xe',
  !moodlesSrc.includes("'vehicle',") && !moodlesSrc.includes("'vehicle-damaged',")
  && !moodlesSrc.includes("'vehicle-engineoff',"), '');
check('check_moodles3d pin 28 id (đã bỏ 3 moodle xe, UI đợt 8 thêm low-hp, UI đợt 9 thêm overload, đợt 15 thêm panic, đợt 16 thêm unhappy/bored/stressed, đợt 17 thêm overweight/underweight, feat-norain bỏ wet-cold + raincoat)',
  checkMoodles.includes('MOODLE_IDS: 28 id duy nhất') && checkMoodles.includes('m.MOODLE_IDS.length === 28'), '');

// --- 6. Số zombie chỉ hiện ở debug mode ---------------------------------------
check('html: cụm số zombie có id hud-z-row (bọc riêng để ẩn)',
  html.includes('id="hud-z-row"') && html.includes('id="hud-z"'), '');
check('main3d: grab #hud-z-row + ẩn khi không debug, hiện số khi debug',
  main3d.includes("getElementById('hud-z-row')")
  && main3d.includes("hudZRow.style.display = DEBUG_MODE ? '' : 'none';")
  && main3d.includes('if (DEBUG_MODE) hudZ.textContent'), '');

// --- 7. Autotest hudlayout2 + xe đạp đọc car-dash ------------------------------
check('autotest: có test hudlayout2 (NAMES + dispatch + method)',
  autoSrc.includes("'hudlayout2'") && autoSrc.includes('hudlayout2: () => this.autotestHudlayout2()')
  && autoSrc.includes('async autotestHudlayout2()'), '');
check('autotest: hudlayout2 đo rect thật (prompt/hud-bot/hud-tr/cụm nút/car-dash)',
  autoSrc.includes('getBoundingClientRect()') && autoSrc.slice(autoSrc.indexOf('async autotestHudlayout2')).includes("el('interact-prompt')")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudlayout2')).includes("rect('hud-tr')")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudlayout2')).includes("el('car-dash')"), '');
check('autotest: xe đạp đọc tốc độ từ car-dash (không còn tooltip moodle vehicle)',
  !autoSrc.slice(autoSrc.indexOf('async autotestBicycle'), autoSrc.indexOf('async autotestBarter')).includes('[data-moodle="vehicle"]')
  && autoSrc.slice(autoSrc.indexOf('async autotestBicycle'), autoSrc.indexOf('async autotestBarter')).includes("getElementById('car-dash-kmh')"), '');

// --- 8. Đăng ký + pin autotest -------------------------------------------------
check('wiring: check_autotest3d liệt kê hudlayout2 (hudlayout2 là test thứ 60)',
  checkAutotest.includes("'hudlayout2'"), '');
check('check_all: đăng ký check_hudlayout23d.mjs', checkAll.includes('check_hudlayout23d.mjs'), 'not registered');

console.log(`\nhudlayout23d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
