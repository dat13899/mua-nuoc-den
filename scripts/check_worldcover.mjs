import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ16 (2/3) world-cover self-check (node, no browser): bundles the
// pure modules via check-entry.ts and asserts the ground-cover layer:
// every land point has exactly one cover type (market / park /
// sidewalk / alley / yard / site / grass), buildings & water classify
// as null, roads as 'road', zone geometry agrees with the classifier
// (no zone claims building/water/road land), per-type areas are > 0
// and sum sanely, colours are distinct + muted, drawWorldCover emits
// the zones in priority order with view culling, and the build is
// deterministic. Fail-on-old: master has no src/worldcover.ts, so the
// guard below must FAIL (not crash) there.
//
// Run: node scripts/check_worldcover.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'worldcover-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// Fail-on-old: code cũ chưa có src/worldcover.ts thì check này phải
// FAIL rõ ràng, không crash khó đọc.
if (!M.buildWorldCover || !M.coverAt || !M.drawWorldCover || !M.sampleCoverAreas) {
  console.log('FAIL  worldcover module missing (old code has no src/worldcover.ts)');
  console.log('\n1 WORLDCOVER CHECKS FAILED (of 1)');
  process.exit(1);
}

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const {
  buildWorldCover, coverAt, drawWorldCover, sampleCoverAreas,
  COVER_COLORS, COVER_RANK, DRAW_ORDER, SITE_CELL,
} = M;
const { pointInPoly, polyArea, polyBBox, mulberry32 } = M;
const rnd = mulberry32(20261206);

const t0 = Date.now();
const cover = buildWorldCover(map);
const buildMs = Date.now() - t0;
check('buildWorldCover completes in < 5000ms (one-time load cost)', buildMs < 5000, `${buildMs}ms`);

// --- domain: buildings+roads bbox + 60m (khớp MapScene mapBBox) ---------
const dom = cover.domain;
let bx0 = Infinity;
let by0 = Infinity;
let bx1 = -Infinity;
let by1 = -Infinity;
for (const b of map.buildings) for (const [x, y] of b.poly) {
  bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
}
for (const r of map.roads) for (const [x, y] of r.pts) {
  bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
}
check('domain = buildings+roads bbox + 60m (same as MapScene mapBBox)',
  dom.minX === bx0 - 60 && dom.minY === by0 - 60 && dom.maxX === bx1 + 60 && dom.maxY === by1 + 60,
  JSON.stringify(dom));

// --- zone counts ----------------------------------------------------------
const counts = {};
for (const z of cover.zones) counts[z.type] = (counts[z.type] || 0) + 1;
check('total zones >= 10000', cover.zones.length >= 10000, cover.zones.length);
check('yard zones >= 5000 (one band per building edge)', (counts.yard || 0) >= 5000, counts.yard);
check('alley zones >= 2000 (both sides of every small-road segment)', (counts.alley || 0) >= 2000, counts.alley);
check('sidewalk zones >= 300 (both sides of every major-road segment)', (counts.sidewalk || 0) >= 300, counts.sidewalk);
check('park zones >= 100 (12m band around every lake edge)', (counts.park || 0) >= 100, counts.park);
check('market zones == 24 discs (2 marketplace + 10 supermarket + 12 convenience POIs)', (counts.market || 0) === 24, counts.market);
check('site zones >= 20 rects (row-run merged vacant-lot cells)', (counts.site || 0) >= 20, counts.site);
check('site clusters >= 3 kept (500-20000 m2, inside building hull)', cover.siteClusters >= 3, cover.siteClusters);
check('site area in [3000, 80000] m2 (measured ~6016; fringe excluded)', cover.siteArea >= 3000 && cover.siteArea <= 80000, cover.siteArea);
// (2026-12-07 map regen: the MS AI houses filled most vacant lots, so
// site area fell from ~41000 m2 to ~6016 m2 (27 zones, 4 clusters —
// was >=50 zones, >=10 clusters, [10000, 80000] m2). The thresholds
// above are recalibrated to the new map with margin; a future regen
// that fills more lots will need them recalibrated again, not the
// site logic changed — the lots are genuinely gone, not unrendered.)
// zones stored in draw order (priority rank non-decreasing)
let ordered = true;
for (let i = 1; i < cover.zones.length; i++) {
  if (COVER_RANK[cover.zones[i].type] < COVER_RANK[cover.zones[i - 1].type]) { ordered = false; break; }
}
check('zones stored in DRAW_ORDER (yard, alley, sidewalk, park, market, site)', ordered, '');
check('DRAW_ORDER lists all 6 drawn types once', DRAW_ORDER.length === 6 && new Set(DRAW_ORDER).size === 6, DRAW_ORDER.join(','));

// --- coverage: every land point has exactly one cover type ---------------
const GROUND = new Set(['sidewalk', 'alley', 'yard', 'park', 'market', 'site', 'grass']);
let landSamples = 0;
let roadSamples = 0;
let badLand = 0;
for (let i = 0; i < 900; i++) {
  const x = dom.minX + rnd() * (dom.maxX - dom.minX);
  const y = dom.minY + rnd() * (dom.maxY - dom.minY);
  const t = coverAt(cover, x, y);
  if (t === null) continue; // trong nhà / trong nước — không phải đất
  if (t === 'road') { roadSamples++; continue; }
  landSamples++;
  if (!GROUND.has(t)) badLand++;
}
check('coverage: >= 500 land samples found in 900 random domain points', landSamples >= 500, landSamples);
check('coverage: every land sample has exactly one ground type', badLand === 0, badLand);
check('coverage: >= 50 road samples found (roads are classified, not cover)', roadSamples >= 50, roadSamples);

// --- buildings / water classify as null, roads as 'road' ------------------
let nullOk = 0;
let nullTries = 0;
while (nullOk < 60 && nullTries < 2000) {
  nullTries++;
  const b = map.buildings[Math.floor(rnd() * map.buildings.length)];
  const bb = polyBBox(b.poly);
  const x = bb.minX + rnd() * (bb.maxX - bb.minX);
  const y = bb.minY + rnd() * (bb.maxY - bb.minY);
  if (!pointInPoly(x, y, b.poly)) continue;
  if (coverAt(cover, x, y) === null) nullOk++;
}
check('points inside buildings classify as null (no cover type)', nullOk === 60, `${nullOk}/60`);
let waterOk = 0;
let waterTries = 0;
while (waterOk < 20 && waterTries < 2000) {
  waterTries++;
  const w = map.water[Math.floor(rnd() * map.water.length)];
  const bb = polyBBox(w.poly);
  const x = bb.minX + rnd() * (bb.maxX - bb.minX);
  const y = bb.minY + rnd() * (bb.maxY - bb.minY);
  if (!pointInPoly(x, y, w.poly)) continue;
  if (coverAt(cover, x, y) === null) waterOk++;
}
check('points inside water classify as null (no cover type)', waterOk === 20, `${waterOk}/20`);
let roadOk = 0;
let roadTries = 0;
while (roadOk < 40 && roadTries < 2000) {
  roadTries++;
  const r = map.roads[Math.floor(rnd() * map.roads.length)];
  const s = Math.floor(rnd() * (r.pts.length - 1));
  const x = (r.pts[s][0] + r.pts[s + 1][0]) / 2;
  const y = (r.pts[s][1] + r.pts[s + 1][1]) / 2;
  const t = coverAt(cover, x, y);
  if (t === null) continue; // midpoint inside a building (driveway under a roof) — building wins, correct
  if (t === 'road') roadOk++;
}
check('road segment midpoints classify as road (unless inside a building)', roadOk === 40, `${roadOk}/40`);

// --- priority spot checks (điểm thật, đo từ dữ liệu) -----------------------
// Chợ Thái Hà (marketplace POI 443,275): tìm điểm đất gần chợ và
// khẳng định nó phân loại thành market (ưu tiên cao nhất).
let marketProbe = null;
for (let a = 0; a < 24 && !marketProbe; a++) {
  const ang = (a / 24) * Math.PI * 2;
  for (const d of [5, 10, 15, 20]) {
    const x = 443 + Math.cos(ang) * d;
    const y = 275 + Math.sin(ang) * d;
    if (coverAt(cover, x, y) === 'market') { marketProbe = { x, y }; break; }
  }
}
check('land near Chợ Thái Hà marketplace classifies as market', marketProbe !== null, JSON.stringify(marketProbe));
// Điểm spawn (78,-6) nằm trên mặt đường.
check('spawn road point classifies as road', coverAt(cover, 78, -6) === 'road', coverAt(cover, 78, -6));

// --- zone geometry agrees with the classifier -----------------------------
// Điểm trong 1 vùng vẽ phải phân loại thành: đúng loại vùng đó, hoặc
// loại ưu tiên cao hơn, hoặc null (nhà/nước đè lên), hoặc 'road'
// (đường đè lên). Không bao giờ được là loại mặt đất ưu tiên THẤP
// hơn (vùng vẽ nói dối về đất của loại khác) — trừ < 2% artefact
// dưới mét ở mép nối tứ giác (đầu đoạn kéo dài 0,3m).
const colorToType = {};
for (const [t, c] of Object.entries(COVER_COLORS)) colorToType[c] = t;
function sampleInZone(z) {
  if (z.kind === 'disc') {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * z.r;
    return { x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr };
  }
  const bb = z.bb;
  for (let t = 0; t < 20; t++) {
    const x = bb.minX + rnd() * (bb.maxX - bb.minX);
    const y = bb.minY + rnd() * (bb.maxY - bb.minY);
    if (pointInPoly(x, y, z.poly)) return { x, y };
  }
  return null;
}
for (const type of DRAW_ORDER) {
  const zones = cover.zones.filter((z) => z.type === type);
  let accepted = 0;
  let contradicting = 0;
  let tries = 0;
  while (accepted < 120 && tries < 3000) {
    tries++;
    const z = zones[Math.floor(rnd() * zones.length)];
    const p = sampleInZone(z);
    if (!p) continue;
    const t = coverAt(cover, p.x, p.y);
    if (t === null || t === 'road') { accepted++; continue; }
    if (t === type || COVER_RANK[t] > COVER_RANK[type]) { accepted++; continue; }
    // t là loại mặt đất khác có hạng thấp hơn (kể cả grass) -> vùng vẽ
    // đang lấn đất của loại khác
    accepted++;
    contradicting++;
  }
  check(`zone agreement: ${type} zones agree with classifier (<2% contradicting)`,
    accepted >= 50 && contradicting / Math.max(1, accepted) < 0.02,
    `${contradicting}/${accepted} contradicting`);
}

// --- site rects: every rect centre is really a site ------------------------
let siteRects = 0;
let siteRectOk = 0;
for (const z of cover.zones) {
  if (z.type !== 'site') continue;
  siteRects++;
  const cx = (z.bb.minX + z.bb.maxX) / 2;
  const cy = (z.bb.minY + z.bb.maxY) / 2;
  if (coverAt(cover, cx, cy) === 'site') siteRectOk++;
}
check('every site rect centre classifies as site', siteRectOk === siteRects, `${siteRectOk}/${siteRects}`);

// --- areas: Monte Carlo 8m grid --------------------------------------------
const areas = sampleCoverAreas(cover, 8);
const A = areas.area;
check('sampled area: sidewalk > 20000 m2', A.sidewalk >= 20000, Math.round(A.sidewalk));
check('sampled area: alley > 100000 m2', A.alley >= 100000, Math.round(A.alley));
check('sampled area: yard > 50000 m2', A.yard >= 50000, Math.round(A.yard));
check('sampled area: park > 20000 m2', A.park >= 20000, Math.round(A.park));
check('sampled area: market > 5000 m2', A.market >= 5000, Math.round(A.market));
check('sampled area: site > 3000 m2 (was > 20000; MS AI houses filled most vacant lots in the 2026-12-07 regen)', A.site >= 3000, Math.round(A.site));
check('sampled area: grass > 1000000 m2 (fringe + lawns)', A.grass >= 1000000, Math.round(A.grass));
check('sampled area: road > 100000 m2', A.road >= 100000, Math.round(A.road));
// tổng đất + đường ≈ miền trừ nhà và nước (±10%)
let bArea = 0;
for (const b of map.buildings) bArea += Math.abs(polyArea(b.poly));
let wArea = 0;
for (const w of map.water) wArea += Math.abs(polyArea(w.poly));
const domainArea = (dom.maxX - dom.minX) * (dom.maxY - dom.minY);
const expectLand = domainArea - bArea - wArea;
const ratio = areas.total / expectLand;
check('sampled land+road total ≈ domain minus buildings minus water (±10%)',
  ratio > 0.9 && ratio < 1.1, `ratio ${ratio.toFixed(3)} (total ${Math.round(areas.total)} vs expect ${Math.round(expectLand)})`);
// diện tích nhìn thấy không vượt quá diện tích hình học (+15% sai số lấy mẫu)
for (const type of DRAW_ORDER) {
  const geom = cover.geomArea[type];
  check(`sampled ${type} area <= geometric zone area (+15%)`, A[type] <= geom * 1.15,
    `sampled ${Math.round(A[type])} vs geom ${Math.round(geom)}`);
}

// --- colours: distinct + muted ----------------------------------------------
const chan = (c, i) => (c >> (16 - 8 * i)) & 0xff;
const colorDist = (a, b) => Math.abs(chan(a, 0) - chan(b, 0)) + Math.abs(chan(a, 1) - chan(b, 1)) + Math.abs(chan(a, 2) - chan(b, 2));
const types = Object.keys(COVER_COLORS);
let minPair = Infinity;
for (let i = 0; i < types.length; i++) {
  for (let j = i + 1; j < types.length; j++) {
    minPair = Math.min(minPair, colorDist(COVER_COLORS[types[i]], COVER_COLORS[types[j]]));
  }
}
check('cover colours pairwise distinct (sum |d channel| >= 30)', minPair >= 30, minPair);
const OTHERS = { grass: 0x6a8f4f, road: 0x3a3a3e, water: 0x2f6a8a, footway: 0x8a8578 };
let minOther = Infinity;
for (const t of types) {
  for (const o of Object.values(OTHERS)) minOther = Math.min(minOther, colorDist(COVER_COLORS[t], o));
}
check('cover colours distinct from grass/road/water/footway (>= 30)', minOther >= 30, minOther);
check('park colour is the darker GĐ16-visibility value (0x3a6030, was 0x4a7038)',
  COVER_COLORS.park === 0x3a6030, `0x${COVER_COLORS.park.toString(16)}`);
check('park grass clearly darker than base grass (channel dist >= 100, was 86)',
  colorDist(COVER_COLORS.park, OTHERS.grass) >= 100, colorDist(COVER_COLORS.park, OTHERS.grass));
let maxChan = 0;
for (const t of types) {
  for (let i = 0; i < 3; i++) maxChan = Math.max(maxChan, chan(COVER_COLORS[t], i));
}
check('all cover colours muted (max channel <= 0xe0, GĐ10 rule)', maxChan <= 0xe0, `0x${maxChan.toString(16)}`);

// --- draw: mock Graphics records every fill ---------------------------------
function mockGfx() {
  const fills = [];
  return {
    fills,
    fillStyle(color, alpha) { this._c = color; this._a = alpha; },
    fillPoints(points) { fills.push({ color: this._c, alpha: this._a, kind: 'poly', n: points.length, pts: points }); },
    fillEllipse(x, y, w, h) { fills.push({ color: this._c, alpha: this._a, kind: 'disc', x, y, w, h }); },
  };
}
const full = mockGfx();
drawWorldCover(full, cover, dom);
check('drawWorldCover over full domain emits exactly one fill per zone', full.fills.length === cover.zones.length,
  `${full.fills.length} vs ${cover.zones.length}`);
check('drawWorldCover only uses cover colours (never grass/road)', full.fills.every((f) => colorToType[f.color] !== undefined), '');
check('drawWorldCover fills are opaque (alpha 1)', full.fills.every((f) => f.alpha === 1), '');
check('drawWorldCover emits 24 market discs (fillEllipse)', full.fills.filter((f) => f.kind === 'disc').length === 24,
  full.fills.filter((f) => f.kind === 'disc').length);
let drawOrdered = true;
let prevRank = -1;
for (const f of full.fills) {
  const r = COVER_RANK[colorToType[f.color]];
  if (r < prevRank) { drawOrdered = false; break; }
  prevRank = r;
}
check('drawWorldCover emits fills in priority order (low rank first)', drawOrdered, '');
// culling: small view draws some but not all; far-away view draws none
const small = mockGfx();
drawWorldCover(small, cover, { minX: -50, minY: -50, maxX: 50, maxY: 50 });
check('drawWorldCover culls: 100x100m view draws > 0 and < full count',
  small.fills.length > 0 && small.fills.length < full.fills.length, small.fills.length);
const far = mockGfx();
drawWorldCover(far, cover, { minX: 100000, minY: 100000, maxX: 100100, maxY: 100100 });
check('drawWorldCover culls: far-away view draws 0 fills', far.fills.length === 0, far.fills.length);

// --- determinism --------------------------------------------------------------
const cover2 = buildWorldCover(map);
check('deterministic: second build has same zone count', cover2.zones.length === cover.zones.length,
  `${cover2.zones.length} vs ${cover.zones.length}`);
check('deterministic: second build has same site area', cover2.siteArea === cover.siteArea,
  `${cover2.siteArea} vs ${cover.siteArea}`);
let geomSame = true;
for (const t of DRAW_ORDER) {
  if (cover2.geomArea[t] !== cover.geomArea[t]) geomSame = false;
}
check('deterministic: second build has same geometric areas', geomSame, '');

console.log(fail === 0 ? `\nALL WORLDCOVER CHECKS PASSED (${total} asserts)` : `\n${fail} WORLDCOVER CHECKS FAILED (of ${total})`);
process.exit(fail === 0 ? 0 : 1);
