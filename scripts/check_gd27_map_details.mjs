import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ27 check (node, no browser): clipped water/river polygons, visual height cap,
// bridges, crosswalks, Hanoi 1993 streetscape props, landmark pins & Paper Map labels.
// Run: node scripts/check_gd27_map_details.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd27-bundle.mjs');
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
if (!M.buildHanoiMapDetails || !M.clipPolyToBox || !M.visualBuildingHeight) {
  console.log('FAIL  GĐ27 module missing (old code has no src/mapDetails.ts)');
  console.log('\n1 GĐ27 CHECKS FAILED (of 1)');
  process.exit(1);
}
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const { buildHanoiMapDetails, visualBuildingHeight } = M;
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const box = { minX: -850, minY: -870, maxX: 850, maxY: 895 };
const details = buildHanoiMapDetails(map, box, [
  { x: 0, y: 0 },
  { x: 18, y: 4 },
  { x: 36, y: 8 },
]);

// --- 1. Water clipping & canonical names ---
const allWaterInsideBox = details.clippedWater.every((w) =>
  w.poly.every(([x, y]) => x >= box.minX - 1 && x <= box.maxX + 1 && y >= box.minY - 1 && y <= box.maxY + 1),
);
check('water clip: Tô Lịch river & all lakes stay strictly inside map bbox', allWaterInsideBox);
check('water names: includes Hồ Hoàng Cầu, Hồ Thành Công & Sông Tô Lịch',
  details.waterLabels.some((l) => l.name === 'Hồ Hoàng Cầu') &&
  details.waterLabels.some((l) => l.name === 'Hồ Thành Công') &&
  details.waterLabels.some((l) => l.name === 'Sông Tô Lịch'),
);

// --- 2. Building visual height cap ---
check('height cap: 93m skyscraper clamped <= 22m, 6m house stays 6m',
  visualBuildingHeight(93) <= 22 && visualBuildingHeight(6) === 6 && visualBuildingHeight(20) > visualBuildingHeight(10),
);

// --- 3. Bridges, crosswalks, props & power spans ---
check('bridges: detects real road bridges crossing water', details.bridges.length >= 2, details.bridges.length);
check('crosswalks: places zebra crosswalks at major Hoàng Cầu intersections', details.crosswalks.length >= 5, details.crosswalks.length);
check('props: generates rich Hanoi 1993 streetscape (benches, tea stalls, market tarps, shrine gates, manholes)',
  details.props.some((p) => p.kind === 'bench') &&
  details.props.some((p) => p.kind === 'tea_stall') &&
  details.props.some((p) => p.kind === 'market_tarp') &&
  details.props.some((p) => p.kind === 'shrine_gate') &&
  details.props.some((p) => p.kind === 'manhole') &&
  details.props.length >= 60,
  details.props.length,
);
check('power lines: connects nearby utility poles', details.powerSpans.length >= 1, details.powerSpans.length);

// --- 4. Real landmark pins & street labels ---
check('landmarks: extracts real named Hoàng Cầu POIs (hospitals, police, worship, markets)',
  details.landmarkPins.length >= 15 &&
  details.landmarkPins.some((p) => p.category === 'worship') &&
  details.landmarkPins.some((p) => p.category === 'hospital') &&
  details.landmarkPins.some((p) => p.category === 'police'),
  details.landmarkPins.length,
);
check('street labels: extracts major Hoàng Cầu street names for Paper Map',
  details.streetLabels.length >= 6,
  details.streetLabels.length,
);

// --- 5. MapScene wiring ---
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates buildHanoiMapDetails, visualBuildingHeight, bridges, crosswalks & signs',
  scene.includes("from '../mapDetails'") &&
  scene.includes('buildHanoiMapDetails(') &&
  scene.includes('visualBuildingHeight(') &&
  scene.includes('drawHanoiStreetProp(') &&
  scene.includes('landmarkBannerText'),
);

console.log(fail ? `\n${fail} GĐ27 CHECK(S) FAILED (of ${total})` : `\nALL GĐ27 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
