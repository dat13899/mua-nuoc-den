import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ35 check (node, no browser): multi-zone Hanoi OSM registry, manifest gating,
// real Phố Cổ + Ga Hà Nội OSM data verification, border-road portals & return portals,
// and MapScene zone travel wiring.
// Run: node scripts/check_gd35_multi_zone.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd35-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.ZONES || !M.findZonePortals || !M.parseManifest) {
  console.log('FAIL  GĐ35 module missing (old code has no src/zones.ts)');
  console.log('\n1 GĐ35 CHECKS FAILED (of 1)');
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

const { ZONES, parseManifest, zoneAvailable, findZonePortals, portalAt, zoneStateKey, playableBounds } = M;
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

check('registry: 4 zones incl. hoang_cau, pho_co, ga_hanoi, bach_mai',
  Object.keys(ZONES).sort().join() === 'bach_mai,ga_hanoi,hoang_cau,pho_co');

const manifestFile = JSON.parse(readFileSync('public/maps/zones.json', 'utf8'));
const live = parseManifest(manifestFile);
check('manifest: hoang_cau always present; unknown/garbage ids are dropped',
  zoneAvailable(parseManifest(null), 'hoang_cau') &&
  parseManifest({ zones: ['nope', 7, 'pho_co'] }).zones.join() === 'hoang_cau,pho_co');
check('gating: every zone listed in the shipped manifest has real OSM JSON (>1000 buildings)',
  live.zones.length >= 3 &&
  live.zones.every((z) => {
    const p = 'public/' + ZONES[z].file;
    if (!existsSync(p)) return false;
    const j = JSON.parse(readFileSync(p, 'utf8'));
    return Array.isArray(j.buildings) && j.buildings.length > 1000 && Array.isArray(j.roads) && j.roads.length > 500;
  }), live.zones.join());

const livePortals = findZonePortals(map, live, 'hoang_cau');
check('gating: shipped manifest exposes portals ONLY for shipped neighbour zones (not missing ones)',
  livePortals.length === live.zones.length - 1 &&
  livePortals.every((p) => live.zones.includes(p.to)),
  livePortals.map((p) => p.to).join());

const phoCoMap = JSON.parse(readFileSync('public/maps/pho-co.json', 'utf8'));
const gaMap = JSON.parse(readFileSync('public/maps/ga-hanoi.json', 'utf8'));
check('return portals: Phố Cổ and Ga Hà Nội both provide real-road return portals back to Hoàng Cầu',
  findZonePortals(phoCoMap, live, 'pho_co').some((p) => p.to === 'hoang_cau') &&
  findZonePortals(gaMap, live, 'ga_hanoi').some((p) => p.to === 'hoang_cau'));

const all = { zones: ['hoang_cau', 'pho_co', 'ga_hanoi', 'bach_mai'] };
const portals = findZonePortals(map, all);
check('portals: one portal per neighbour when all zones are available',
  portals.length === 3 && new Set(portals.map((p) => p.to)).size === 3, portals.length);
const east = portals.find((p) => p.to === 'ga_hanoi');
const south = portals.find((p) => p.to === 'bach_mai');
const north = portals.find((p) => p.to === 'pho_co');
const bb = playableBounds(map);
check('portals: sit on the correct border INSIDE the playable area, within 90 m of the edge',
  east && south && north &&
  [east, south, north].every((p) => p.x >= bb.minX && p.x <= bb.maxX && p.y >= bb.minY && p.y <= bb.maxY) &&
  bb.maxX - east.x <= 90 && bb.maxY - south.y <= 90 && north.y - bb.minY <= 90,
  JSON.stringify({ bb, east, south, north }));
const onRoad = (p) => map.roads.some((r) => r.pts.some(([x, y]) => x === p.x && y === p.y));
check('portals: each lies exactly on a real road vertex', portals.every(onRoad));
check('portalAt: finds a portal within radius, none far away',
  east && portalAt(portals, east.x + 3, east.y, 12)?.to === 'ga_hanoi' && portalAt(portals, 0, 0, 12) === null);
check('state key: unique per run seed and zone',
  zoneStateKey(1, 'pho_co') !== zoneStateKey(2, 'pho_co') && zoneStateKey(1, 'pho_co') !== zoneStateKey(1, 'bach_mai'));

const fetchSrc = readFileSync('scripts/fetch-osm-zone.mjs', 'utf8');
check('fetch script: single endpoint, single request, stops on non-OK (no retry loop)',
  fetchSrc.includes('Not retrying') && (fetchSrc.match(/https:\/\//g) || []).length === 1 && !/while\s*\(/.test(fetchSrc));

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene loads zones.json, computes findZonePortals & supports travelToZone',
  mapSceneSrc.includes('zones_manifest') &&
  mapSceneSrc.includes('findZonePortals(') &&
  mapSceneSrc.includes('travelToZone('));

console.log(fail ? `\n${fail} GĐ35 CHECK(S) FAILED (of ${total})` : `\nALL GĐ35 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
