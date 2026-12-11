// POI lên bản đồ [M] (đợt 19, bước 1): trước đây map [M] chỉ có 3
// dấu POI (⛽ trạm xăng, 🛒 chợ phiên, 🌑 chợ đen) trong khi map JSON
// có 4.590 POI / 156 kind. Nay thêm dấu emoji cho 9 kind hữu ích
// (bệnh viện/hiệu thuốc/quán ăn/cà phê/ATM/siêu thị/trường/công an/
// bãi đỗ) + 9 dòng legend mới, cap mỗi kind để bản đồ vẫn đọc được
// (Phố Cổ có 470 quán ăn / 361 café / 260 ATM — chọn lan tỏa xác
// định theo hash, không phải N POI đầu trong JSON). Chỉ là dấu hiển
// thị — KHÔNG teleport, KHÔNG đổi loot/gameplay (loot theo POI là
// bước riêng sau). Map [M] là overlay DOM 2D nên không thêm draw
// call 3D nào. Hàm chết computeShopfronts (0 caller) đã xóa khỏi
// src/render.ts trong cùng đợt này.
// Fail-on-old: FAILS on master ffb460b6 (no poisForMap / #poi-dots).
// Run: node scripts/check_poimap3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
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

const out = join(tmpdir(), 'check-poimap3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-poimap3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const poimapSrc = readFileSync('src/renderer3d/poimap3d.ts', 'utf8');
const renderSrc = readFileSync('src/render.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('poimap3d: no three import', !/from\s+['"]three['"]/.test(poimapSrc), 'imports three');
check('poimap3d: no document usage', !/\bdocument\./.test(poimapSrc), 'touches document');
check('poimap3d: no window usage', !/\bwindow\./.test(poimapSrc), 'touches window');
check('poimap3d: 9 kind, icon + nhãn + cap đều có',
  m.POI_MAP_KINDS.length === 9
  && m.POI_MAP_KINDS.every((k) => typeof k.kind === 'string' && typeof k.icon === 'string' && k.icon.length > 0
    && typeof k.label === 'string' && k.label.length > 0 && Number.isInteger(k.cap) && k.cap > 0), '');
check('poimap3d: kind không trùng nhau, không trùng dấu cũ (fuel/marketplace)',
  new Set(m.POI_MAP_KINDS.map((k) => k.kind)).size === 9
  && !m.POI_MAP_KINDS.some((k) => k.kind === 'fuel' || k.kind === 'marketplace' || k.kind === 'gas'), '');
check('poimap3d: MAX_DOTS = tổng cap = 102',
  m.POI_MAP_MAX_DOTS === 102 && m.POI_MAP_KINDS.reduce((n, k) => n + k.cap, 0) === 102, String(m.POI_MAP_MAX_DOTS));

// --- 1. Luật thuần: chọn dấu theo map JSON thật --------------------------
const zones = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
const expectedTotals = { 'hoang-cau': 67, 'pho-co': 96, 'ga-hanoi': 97, 'bach-mai': 80 };
for (const zone of zones) {
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  const dots = m.poisForMap(map.pois);
  const byKind = {};
  for (const d of dots) byKind[d.kind] = (byKind[d.kind] ?? 0) + 1;
  let perKindOk = true;
  for (const def of m.POI_MAP_KINDS) {
    const raw = map.pois.filter((p) => p.kind === def.kind).length;
    if ((byKind[def.kind] ?? 0) !== Math.min(raw, def.cap)) perKindOk = false;
  }
  check(`poisForMap ${zone}: mỗi kind = min(số POI, cap), tổng ${expectedTotals[zone]}`,
    perKindOk && dots.length === expectedTotals[zone], `${dots.length} (perKindOk=${perKindOk})`);
  const kindsInOrder = [...new Set(dots.map((d) => d.kind))];
  check(`poisForMap ${zone}: dấu xếp theo thứ tự POI_MAP_KINDS`,
    JSON.stringify(kindsInOrder) === JSON.stringify(m.POI_MAP_KINDS.map((k) => k.kind).filter((k) => (byKind[k] ?? 0) > 0)), '');
  check(`poisForMap ${zone}: icon + tên lấy từ def/POI, z = map y`,
    dots.every((d) => {
      const def = m.POI_MAP_KINDS.find((k) => k.kind === d.kind);
      const src = map.pois.find((p) => p.kind === d.kind && p.x === d.x && p.y === d.z);
      return def && d.icon === def.icon && src && d.name === (src.name || def.label);
    }), '');
}
const phoCo = JSON.parse(readFileSync('public/maps/pho-co.json', 'utf8'));
const runA = JSON.stringify(m.poisForMap(phoCo.pois));
const runB = JSON.stringify(m.poisForMap(phoCo.pois));
check('poisForMap: xác định — chạy 2 lần trên Phố Cổ cho kết quả y hệt', runA === runB, '');
check('poisForMap: rỗng khi map null/không có POI',
  m.poisForMap(null).length === 0 && m.poisForMap(undefined).length === 0 && m.poisForMap([]).length === 0, '');
check('poisForMap: không chọn kind ngoài 9 kind đã định',
  m.poisForMap(phoCo.pois).every((d) => m.POI_MAP_KINDS.some((k) => k.kind === d.kind)), '');

// --- 2. Wiring main3d: pool + sync + ẩn ------------------------------------
check('main3d: import poimap3d (POI_MAP_MAX_DOTS + poisForMap)',
  main3d.includes("import { POI_MAP_MAX_DOTS, poisForMap } from './poimap3d';"), '');
check('main3d: pool #poi-dots = POI_MAP_MAX_DOTS div .poi-dot (tạo động nếu HTML thiếu)',
  main3d.includes('const MAX_POI_DOTS = POI_MAP_MAX_DOTS;')
  && main3d.includes("let poiDotsEl = document.getElementById('poi-dots');")
  && main3d.includes("for (let i = 0; i < MAX_POI_DOTS; i++) {")
  && main3d.includes("el.className = 'poi-dot';"), '');
check('main3d: sync dấu POI mỗi frame ở map mode (poisForMap + projectDots, icon + title tên POI)',
  main3d.includes('const poiSources = currentMap ? poisForMap(currentMap.pois) : [];')
  && main3d.includes('projectDots(poiSources.map((p) => ({ x: p.x, z: p.z, alive: true })), MAX_POI_DOTS, camera, w, h)')
  && main3d.includes('el.textContent = p.icon;')
  && main3d.includes('el.title = p.name;'), '');
check('main3d: sync POI không tạo THREE object (map [M] là overlay DOM, +0 draw call)',
  !/poisForMap[\s\S]{0,800}new THREE/.test(sliceBetween(main3d, 'const poiSources = currentMap', '// Đợt 6 — map marks')), '');
check('main3d: đóng map thì ẩn hết dấu POI (nhánh dotsShown=false)',
  main3d.includes('for (const el of poiDotEls) el.style.display = ' + `'none';`), '');

// --- 3. HTML: div + CSS + legend -------------------------------------------
for (const [name, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${name}: có #poi-dots + CSS .poi-dot`,
    html.includes('id="poi-dots"') && html.includes('#poi-dots {') && html.includes('.poi-dot {'), '');
}
check('index.html và 3d.html byte-identical', indexHtml === html3d, 'diverge');
const legendHtml = sliceBetween(indexHtml, '<div id="map-legend"', '<div id="map-zoom"');
const legendRows = legendHtml.split('map-legend-row').length - 1;
check('legend: đúng 23 dòng (14 cũ + 9 POI mới)', legendRows === 23, String(legendRows));
for (const def of m.POI_MAP_KINDS) {
  check(`legend: có dòng "${def.label}" với icon ${def.icon} khớp poimap3d`,
    legendHtml.includes(def.label) && legendHtml.includes(def.icon), '');
}

// --- 4. computeShopfronts đã xóa --------------------------------------------
check('render.ts: computeShopfronts đã xóa (0 caller từ trước)',
  !renderSrc.includes('computeShopfronts'), '');
check('render.ts: SHOP_POI_KINDS + distToBBox đã xóa theo',
  !renderSrc.includes('SHOP_POI_KINDS') && !renderSrc.includes('distToBBox'), '');
check('render.ts: không còn import polyBBox (chỉ computeShopfronts dùng)',
  !renderSrc.includes('polyBBox'), '');
check('render.ts: vẫn giữ 2 hàm màu cityMesh import (roofColorFor/wallColorFor)',
  renderSrc.includes('export function roofColorFor') && renderSrc.includes('export function wallColorFor'), '');
check('repo: không còn chỗ nào nhắc computeShopfronts',
  !main3d.includes('computeShopfronts') && !autoSrc.includes('computeShopfronts'), '');

// --- 5. Autotest poimap (thứ 108) -------------------------------------------
check('autotest: có test poimap (NAMES + dispatch + method)',
  autoSrc.includes("'poimap'") && autoSrc.includes('poimap: () => this.autotestPoimap()')
  && autoSrc.includes('async autotestPoimap()'), '');
check('autotest: pool đủ 102 div, cap mỗi kind, legend 23 dòng, đóng map thì ẩn',
  autoSrc.includes('pool poi-dot có ${dots().length} div (mong đợi ${POI_MAP_MAX_DOTS})')
  && autoSrc.includes('vượt cap')
  && autoSrc.includes('legend có ${rows.length} dòng (mong đợi 23)')
  && autoSrc.includes('đóng map mà vẫn còn dấu POI hiện'), '');
check('wiring: check_autotest3d liệt kê poimap (poimap là test thứ 108)',
  checkAutotest.includes("'poimap'"), '');

// --- 6. Đăng ký check_all + README -------------------------------------------
check('check_all: đăng ký check_poimap3d sau check_maplegend3d',
  checkAll.includes('check_poimap3d.mjs')
  && checkAll.indexOf('check_poimap3d.mjs') > checkAll.indexOf('check_maplegend3d.mjs'), '');
check('README: có mục POI lên map [M]',
  readme.includes('poimap') && readme.includes('check_poimap3d.mjs'), 'README not updated');

console.log(`\npoimap3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
