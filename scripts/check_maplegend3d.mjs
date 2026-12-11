// UI đợt 3 — map [M]: chú thích (legend) + nút zoom, kiểu Project
// Zomboid. Map trước đây chỉ có chấm/ký hiệu mà không giải thích (người
// mới không biết chấm nào là gì), zoom chỉ có wheel/pinch (touch/chuột
// không wheel thì khó). Legend liệt kê đúng các loại dấu đang vẽ trên
// map (đọc code render map, không bịa): zombie, thùng tiếp tế, NPC đã
// chiêu mộ, thương nhân, trạm xăng, điểm hẹn survivor, chợ phiên, chợ
// đen, marker 4 loại, tên địa danh (+ bạn ở giữa map). Nút +/− zoom
// cùng giới hạn 20–540 với wheel/pinch.
// Static wiring asserts trên index.html / 3d.html / main3d.ts /
// autotest3d.ts (main3d chạm document/THREE/WebGL ở top level nên
// wiring DOM assert tĩnh; autotest `maplegend` chạy hành vi thật trong
// browser). Fail-on-old: FAILS on master f7c9e2b (no map-legend).
// Run: node scripts/check_maplegend3d.mjs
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
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1. HTML: legend + zoom buttons có mặt ở cả 2 file -----------------
for (const [name, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${name}: có panel #map-legend + nút thu gọn`,
    html.includes('id="map-legend"') && html.includes('id="btn-map-legend-toggle"'), '');
  check(`${name}: có #map-zoom + 2 nút +/−`,
    html.includes('id="map-zoom"') && html.includes('id="btn-map-zoom-in"') && html.includes('id="btn-map-zoom-out"'), '');
  check(`${name}: CSS block riêng có marker đợt 3`,
    html.includes('/* UI đợt 3 — map legend kiểu Zomboid */'), '');
}
check('index.html và 3d.html byte-identical', indexHtml === html3d, 'diverge');
// Vị trí: góc phải dưới HUD top-right (cột trái đã có tutorial +
// escape panel nên legend trái sẽ đè chúng) — thân cuộn trong panel,
// mép trên panel luôn ở ~407px (dưới đáy #hud-tr ~385px ở debug)
// nhờ max-height calc(100vh − 550px) (đợt 19 poimap: 23 dòng làm
// panel cũ cao 458px, mép trên chìm 70px dưới #hud-tr).
// Đợt 23 maplegend — màn lùn: calc âm → max-height thân tính ra
// 0px (đo thật 844×390: body clientH 12px, scrollH 485px) nên
// legend không hiện dòng nào; panel lại nằm dưới #hud-tr (cùng
// z-index 20, #hud-tr đứng sau trong DOM) nên nút thu gọn + zoom +
// không bấm được. Sửa: max(90px, ...) để thân luôn hiện ~4 dòng +
// cuộn được, z-index 21 cho legend + zoom (trên HUD 20, dưới
// prompt [E] 25).
// Đợt 28 maplegend — màn hẹp ngắn (≤900px × ≤500px): legend dời
// sang trái (left: 12px, right: auto) vì cột trái trống ở map mode:
// cụm cảm ứng ẩn theo mapOverlayShown + tut/escape panel đều ẩn ở
// ≤900px; đo thật 844×390: legend cũ đè trọn #hud-tr 23.876px²
// (5 thanh trạng thái), sang trái thì hết đè (khe 52px với #hud-bot).
// Chỉ màn hẹp ngắn mới dời: portrait (390×844) legend phải không đè
// #hud-tr (khe 15px) nên giữ nguyên; màn rộng >900px giữ phải (cột
// trái còn tut/escape panel).
// Đợt 29 legendwide — màn ngang touch 901–1020px × ≤500px cũng dời
// sang trái: cột trái ở 932×430 touch đã trống nhờ gate đợt 28
// (tut/escape đều ẩn khi touch + vh≤500 + vw≤1020) nên lý do giữ
// phải ở >900px không còn đúng ở khoảng này. CSS thuần
// (pointer: coarse) nên desktop không dính: 1396×450 giữ nguyên.
// Thân dùng dvh (fallback vh) ở cả 2 rule để mobile URL bar
// co/giãn không làm panel nhảy chiều cao.
check('legend: đặt góc phải dưới HUD top-right, thân cuộn, mép trên ~407px (không đè #hud-tr)',
  indexHtml.includes('#map-legend {') && indexHtml.includes('right: 12px; bottom: 108px;')
  && indexHtml.includes('max-height: max(90px, calc(100vh - 550px))')
  && indexHtml.includes('max-height: max(90px, calc(100vh - 590px))'), '');
check('legend: z-index 21 cho legend + zoom (trên HUD 20, dưới prompt [E] 25) — màn lùn bấm được nút thu gọn/zoom',
  sliceBetween(indexHtml, '#map-legend {', '#map-legend-head').includes('z-index: 21')
  && sliceBetween(indexHtml, '#map-zoom {', '#map-zoom button').includes('z-index: 21'), '');
check('legend: màn hẹp ngắn (≤900px × ≤500px) dời sang trái (left: 12px, right: auto) — cột trái trống ở map mode (cụm cảm ứng ẩn + tut/escape ẩn)',
  indexHtml.includes('@media (max-width: 900px) and (max-height: 500px)') && indexHtml.includes('#map-legend { left: 12px; right: auto; }'), '');
check('legend: màn ngang touch 901–1020px × ≤500px cũng dời sang trái (left: 12px, right: auto) — cột trái trống nhờ gate đợt 28, CSS thuần pointer: coarse nên desktop 1396×450 không dính',
  indexHtml.includes('@media (max-width: 1020px) and (max-height: 500px) and (pointer: coarse)'), '');
check('legend: thân dùng dvh (fallback vh) ở cả 2 rule — mobile URL bar co/giãn không làm panel nhảy chiều cao',
  indexHtml.includes('max-height: max(90px, calc(100dvh - 550px))') && indexHtml.includes('max-height: max(90px, calc(100dvh - 590px))'), '');
check('map mode: ẩn cụm cảm ứng khi legend hiện (syncTouchClusterForMap theo mapOverlayShown, hiện lại theo thiết bị khi đóng map)',
  main3d.includes('function syncTouchClusterForMap()') && main3d.includes("getElementById('mobile-touch')")
  && main3d.includes("mt.style.display = mapOverlayShown ? 'none' : (isTouchDevice ? 'flex' : 'none')"), '');
check('map mode: toggleMapOverview + render loop gọi syncTouchClusterForMap ở cả 3 chỗ mapOverlayShown đổi',
  (main3d.match(/syncTouchClusterForMap\(\);/g) || []).length === 3, '');

// --- 2. Legend liệt kê đủ 23 loại dấu đang vẽ trên map -----------------
const legendHtml = sliceBetween(indexHtml, '<div id="map-legend"', '<div id="map-zoom"');
const rows = legendHtml.split('map-legend-row').length - 1;
check('legend: đúng 23 dòng (1 bạn + 8 dấu + 9 POI đợt 19 + 4 loại marker + 1 tên địa danh)', rows === 23, String(rows));
for (const label of ['Bạn (giữa map)', 'Zombie', 'Thùng tiếp tế', 'NPC đã chiêu mộ', 'Thương nhân', 'Trạm xăng', 'Điểm hẹn người sống sót', 'Chợ phiên', 'Chợ đen', 'Bệnh viện', 'Hiệu thuốc', 'Quán ăn', 'Quán cà phê', 'ATM', 'Siêu thị', 'Trường học', 'Công an', 'Bãi đỗ xe', 'Marker: Nhà', 'Marker: Loot', 'Marker: Nguy hiểm', 'Marker: Gặp mặt', 'Tên đường / địa danh']) {
  check(`legend: có dòng "${label}"`, legendHtml.includes(label), '');
}
check('legend: màu/ký hiệu khớp code render (zombie #ff2222, thùng #f7d117, NPC #2ecc71 thoi, trader #ff8c1a vuông, survivor #9b59b6 thoi)',
  legendHtml.includes('background:#ff2222') && legendHtml.includes('background:#f7d117')
  && legendHtml.includes('background:#2ecc71') && legendHtml.includes('background:#ff8c1a')
  && legendHtml.includes('background:#9b59b6')
  && legendHtml.includes('⛽') && legendHtml.includes('🛒') && legendHtml.includes('🌑'), '');
check('legend: 4 loại marker khớp MAPMARK_KINDS (🏠 #2ecc71, 📦 #f7d117, ⚠️ #e74c3c, 🤝 #3498db)',
  legendHtml.includes('background:#2ecc71">🏠') && legendHtml.includes('background:#f7d117">📦')
  && legendHtml.includes('background:#e74c3c">⚠️') && legendHtml.includes('background:#3498db">🤝'), '');
check('legend: nút zoom có title + ký hiệu +/−',
  indexHtml.includes('id="btn-map-zoom-in" title="Zoom vào (phóng to)">+</button>')
  && indexHtml.includes('id="btn-map-zoom-out" title="Zoom ra (thu nhỏ)">−</button>'), '');

// --- 3. main3d: zoom bằng nút + thu gọn + hiện/ẩn theo map mode ---------
check('zoom: có hàm zoomMapBy kẹp 20–540 như wheel/pinch',
  main3d.includes('function zoomMapBy(factor: number)') && main3d.includes('Math.max(20, Math.min(540, cam.dist * factor))'), '');
check('zoom: nút + zoom vào ×0.8, nút − zoom ra ×1.25',
  main3d.includes("mapZoomInBtn?.addEventListener('click', () => zoomMapBy(0.8))")
  && main3d.includes("mapZoomOutBtn?.addEventListener('click', () => zoomMapBy(1.25))"), '');
check('zoom: handler wheel/pinch không đổi (giới hạn 20–540 cũ còn nguyên)',
  // UI đợt 4 — wheel nhân thêm tốc độ zoom trong Cài đặt (mặc định
  // 100% nên giới hạn/clamp không đổi); pinch giữ nguyên.
  main3d.includes('cam.dist * (1 + e.deltaY * 0.001 * (settings.zoomSpeed / 100))') && main3d.includes('Math.max(20, Math.min(540, cam.dist * (pinchPrevDist / d)))'), '');
check('legend: nút thu gọn đổi body display + dấu +/−',
  main3d.includes("mapLegendToggleBtn?.addEventListener('click'") && main3d.includes("mapLegendBodyEl.style.display = mapLegendCollapsed ? 'none' : 'block'"), '');
check('overlay: legend + zoom chỉ hiện ở map mode, cùng nhánh với chấm dots',
  main3d.includes("if (mapLegendEl) mapLegendEl.style.display = 'block';")
  && main3d.includes("if (mapZoomEl) mapZoomEl.style.display = 'flex';")
  && main3d.includes("if (mapLegendEl) mapLegendEl.style.display = 'none';")
  && main3d.includes("if (mapZoomEl) mapZoomEl.style.display = 'none';"), '');
check('overlay: không hiện legend/zoom ngoài map mode (chỉ ghi style trong 2 nhánh dots)',
  !main3d.includes("mapLegendEl.style.display = 'block'") || main3d.indexOf("mapLegendEl.style.display = 'block'") > main3d.indexOf('dotsShown = true;'), '');
check('overlay: toggleMapOverview hiện/ẩn ngay khi bấm [M], không chờ frame render',
  sliceBetween(main3d, 'function toggleMapOverview', 'function saveGame').includes("mapLegendEl.style.display = camMode === 'map' ? 'block' : 'none'"), '');

// --- 4. Autotest maplegend (thứ 43) --------------------------------------
// Đợt 23 maplegend — KHÔNG thêm autotest mới: maplegend đã có từ
// UI đợt 3 (test 43), chỉ mở rộng nó với assert hình học màn lùn
// (header trong viewport, thân clamp ≥90px + cuộn được, nút thu
// gọn/zoom bấm được qua elementFromPoint). Tổng autotest vẫn 122.
check('autotest: có test maplegend (NAMES + dispatch + method)',
  autoSrc.includes("'maplegend'") && autoSrc.includes('maplegend: () => this.autotestMaplegend()')
  && autoSrc.includes('async autotestMaplegend()'), '');
check('autotest: maplegend kiểm hình học màn lùn (head trong viewport, max-height ≥90px, nút bấm được qua elementFromPoint, ẩn tạm debug panel khi đo)',
  autoSrc.includes("getElementById('map-legend-head')") && autoSrc.includes('elementFromPoint')
  && autoSrc.includes('parseFloat(getComputedStyle(legendBody).maxHeight)')
  && autoSrc.includes("debugPanel.style.display = 'none'"), '');
check('autotest: maplegend kiểm màn hẹp (≤900×500) legend không đè #hud-tr + cụm cảm ứng ẩn + legend sang trái',
  autoSrc.includes('legend màn hẹp đè #hud-tr') && autoSrc.includes('map mode mà cụm cảm ứng vẫn hiện')
  && autoSrc.includes('legend màn hẹp vẫn ở cột phải'), '');
check('autotest: maplegend mở rộng scope sang màn ngang touch 901–1020 (≤500px) — assert legend sang trái + không đè #hud-tr chạy cả ở 932×430',
  sliceBetween(autoSrc, 'async autotestMaplegend()', 'async autotestPoimap()').includes('innerWidth <= 1020'), '');
check('wiring: check_autotest3d liệt kê maplegend (maplegend là test thứ 43)',
  checkAutotest.includes("'maplegend'"), '');check('wiring: check_all đăng ký check_maplegend3d sau check_mapcenter3d',  checkAll.indexOf('check_maplegend3d.mjs') > checkAll.indexOf('check_mapcenter3d.mjs')  && checkAll.includes("'check_maplegend3d.mjs'"), '');

console.log(`\nmaplegend3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
