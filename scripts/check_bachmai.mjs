import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ45a check (node, no browser): Bạch Mai zone — real OSM data for Bệnh viện
// Bạch Mai, manifest gating, south portal from Hoàng Cầu, return portals,
// and hospital medical loot (clinic table, no Knox serum).
// Run: node scripts/check_bachmai.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'bachmai-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.ZONES || !M.findZonePortals || !M.parseManifest || !M.classifyHanoiLandmarks || !M.landmarkLootTable) {
  console.log('FAIL  GĐ45a module missing (old code has no src/zones.ts / src/landmarks.ts)');
  console.log('\n1 GĐ45a CHECKS FAILED (of 1)');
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

const { ZONES, parseManifest, zoneAvailable, findZonePortals, playableBounds, classifyHanoiLandmarks, landmarkLootTable } = M;

// --- 1. manifest ------------------------------------------------------------
const manifestFile = JSON.parse(readFileSync('public/maps/zones.json', 'utf8'));
const live = parseManifest(manifestFile);
check('manifest: shipped zones.json lists bach_mai (4 zones total)',
  live.zones.length === 4 && zoneAvailable(live, 'bach_mai'), live.zones.join());
check('registry: bach_mai points at the real data file maps/bach-mai.json',
  ZONES.bach_mai.file === 'maps/bach-mai.json');

// --- 2. real OSM data --------------------------------------------------------
const dataPath = 'public/' + ZONES.bach_mai.file;
check('data: maps/bach-mai.json exists in the repo', existsSync(dataPath));
if (!existsSync(dataPath)) {
  console.log(`\n${fail} GĐ45a CHECK(S) FAILED (of ${total}) — data file missing, cannot check further`);
  process.exit(1);
}
const bm = JSON.parse(readFileSync(dataPath, 'utf8'));
check('data: meta name is Bệnh viện Bạch Mai',
  typeof bm.meta?.name === 'string' && bm.meta.name.includes('Bạch Mai'), bm.meta?.name ?? '');
check('data: bbox matches the GĐ35 fetch bbox (20.9960,105.8340,21.0110,105.8500)',
  bm.meta?.bbox?.south === 20.996 && bm.meta?.bbox?.west === 105.834 &&
  bm.meta?.bbox?.north === 21.011 && bm.meta?.bbox?.east === 105.85,
  JSON.stringify(bm.meta?.bbox));
check('data: real OSM counts — 1561 buildings (>1000), 1598 roads (>500), 633 POIs (>100)',
  Array.isArray(bm.buildings) && bm.buildings.length > 1000 &&
  Array.isArray(bm.roads) && bm.roads.length > 500 &&
  Array.isArray(bm.pois) && bm.pois.length > 100,
  `${bm.buildings?.length}/${bm.roads?.length}/${bm.pois?.length}`);

// --- 3. the hospital itself --------------------------------------------------
const hospPois = bm.pois.filter((p) => p.kind === 'hospital' && p.name === 'Bệnh viện Bạch Mai');
check('hospital: exactly one POI named Bệnh viện Bạch Mai, kind hospital',
  hospPois.length === 1, hospPois.length);
const bb = playableBounds(bm);
check('hospital: POI lies inside the playable bounds',
  hospPois.length === 1 &&
  hospPois[0].x >= bb.minX && hospPois[0].x <= bb.maxX &&
  hospPois[0].y >= bb.minY && hospPois[0].y <= bb.maxY,
  hospPois.length ? `${hospPois[0].x},${hospPois[0].y} vs ${JSON.stringify(bb)}` : 'no POI');
const roadNames = new Set(bm.roads.map((r) => r.name || ''));
const hasStreet = (frag) => [...roadNames].some((n) => n.includes(frag));
check('streets: anchor roads present — Giải Phóng, Phương Mai, Bạch Mai, Lê Thanh Nghị',
  hasStreet('Giải Phóng') && hasStreet('Phương Mai') && hasStreet('Bạch Mai') && hasStreet('Lê Thanh Nghị'),
  [...roadNames].filter((n) => /Giải Phóng|Phương Mai|Bạch Mai|Lê Thanh Nghị/.test(n)).slice(0, 6).join(' | '));

// --- 4. portals --------------------------------------------------------------
const hc = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const hcBb = playableBounds(hc);
const hcPortals = findZonePortals(hc, live, 'hoang_cau');
const south = hcPortals.find((p) => p.to === 'bach_mai');
const onRoad = (m, p) => m.roads.some((r) => r.pts.some(([x, y]) => x === p.x && y === p.y));
check('portal: Hoàng Cầu south exit to Bạch Mai exists, inside playable area, within 90 m of the south edge',
  !!south && south.x >= hcBb.minX && south.x <= hcBb.maxX && south.y >= hcBb.minY && south.y <= hcBb.maxY &&
  hcBb.maxY - south.y <= 90, south ? `${south.x},${south.y} (edge ${hcBb.maxY - south.y}m)` : 'missing');
check('portal: Hoàng Cầu south portal lies exactly on a real road vertex',
  !!south && onRoad(hc, south), south ? `${south.x},${south.y}` : 'missing');
const bmPortals = findZonePortals(bm, live, 'bach_mai');
const backNorth = bmPortals.find((p) => p.to === 'hoang_cau');
const eastGa = bmPortals.find((p) => p.to === 'ga_hanoi');
check('return portals: Bạch Mai has north → Hoàng Cầu and east → Ga Hà Nội',
  !!backNorth && !!eastGa,
  bmPortals.map((p) => p.to).join());
check('return portals: both lie exactly on real road vertices',
  !!backNorth && !!eastGa && onRoad(bm, backNorth) && onRoad(bm, eastGa),
  backNorth && eastGa ? `${backNorth.x},${backNorth.y} / ${eastGa.x},${eastGa.y}` : 'missing');

// --- 5. medical loot ---------------------------------------------------------
const landmarks = classifyHanoiLandmarks(bm);
const clinics = landmarks.filter((l) => l.kind === 'clinic');
const bmClinic = clinics.find((l) => l.name === 'Bệnh viện Bạch Mai');
check('loot: Bệnh viện Bạch Mai is classified as a clinic landmark (nearest building)',
  !!bmClinic && bmClinic.kind === 'clinic', bmClinic ? `bIdx ${bmClinic.bIdx}` : 'missing');
check('loot: zone is a medical hub — at least 10 clinic landmarks (measured 21)',
  clinics.length >= 10, clinics.length);
const clinicTable = landmarkLootTable('clinic');
// GĐ63: the clinic table now also carries the three psychiatric
// medicines (beta blockers / sleeping pills / antidepressants) —
// still medical-only, still no Knox serum (that stays in the GĐ39
// bio-lab vault).
const MEDICAL_IDS = new Set(['bandage', 'cao_sao_vang', 'alcohol', 'antibiotics', 'painkillers', 'suture', 'betablockers', 'sleeping_pills', 'antidepressants']);
check('loot: clinic table is medical-only (bandage/alcohol/antibiotics/painkillers/suture/Cao Sao Vàng + GĐ63 psych meds)',
  !!clinicTable && clinicTable.entries.length > 0 &&
  clinicTable.entries.every((e) => MEDICAL_IDS.has(e.id)),
  clinicTable ? clinicTable.entries.map((e) => e.id).join(',') : 'no table');
check('loot: clinic table does NOT contain Knox serum (Knox stays in the GĐ39 bio-lab vault only)',
  !!clinicTable && !clinicTable.entries.some((e) => e.id === 'knox_serum'));

// --- 6. reproducibility ------------------------------------------------------
const fetchSrc = readFileSync('scripts/fetch-osm-zone.mjs', 'utf8');
check('fetch: scripts/fetch-osm-zone.mjs already carries the bach_mai bbox entry (reproducible)',
  fetchSrc.includes('bach_mai') && fetchSrc.includes('20.9960,105.8340,21.0110,105.8500'));

console.log(fail ? `\n${fail} GĐ45a CHECK(S) FAILED (of ${total})` : `\nALL GĐ45a CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
