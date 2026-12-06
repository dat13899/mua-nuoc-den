import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ38 check (node, no browser): Hanoi Typhoon phases, real OSM flood basins, wading
// slow vs rubber boat boost, motorbike exhaust stall in deep water & MapScene wiring.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd38-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.initTyphoonState || !M.waterDepthAt || !M.bikeStallInFlood) {
  console.log('FAIL  GĐ38 module missing (old code has no src/typhoon.ts)');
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

const {
  ITEM_DEFS,
  initTyphoonState,
  typhoonPhaseAt,
  waterDepthAt,
  floodSpeedMult,
  bikeStallInFlood,
  tickTyphoon,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const ty = initTyphoonState(map, 1993);

check('flood zones: built deterministically from real Hoàng Cầu lakes & major streets',
  ty.zones.length >= 6 && ty.zones.every((z) => z.rx >= 40 && z.depthMax > 0.4));

check('typhoon cycle: calm -> watch -> landfall -> flood_aftermath',
  typhoonPhaseAt(1, 10, 4) === 'calm' &&
  typhoonPhaseAt(4, 10, 4) === 'watch' &&
  typhoonPhaseAt(4, 16, 4) === 'landfall' &&
  typhoonPhaseAt(5, 8, 4) === 'flood_aftermath');

for (let i = 0; i < 40; i++) tickTyphoon(ty, ty.firstStormDay, 16, 'rain_heavy', 1.0, () => 0.2);
const sampleZone = ty.zones[0];
const depth = waterDepthAt(ty, sampleZone.x, sampleZone.y);
check('flood depth: rises inside basin during typhoon landfall (>0.35m)', depth > 0.35, depth.toFixed(2));

check('wading vs rubber boat: deep flood slows walking, rubber_boat turns it into a boost',
  Boolean(ITEM_DEFS.rubber_boat) &&
  floodSpeedMult(0.45, false) < 0.6 &&
  floodSpeedMult(0.45, true) > 1.05);

check('motorbike flood stall: Cub 81/50 & Minsk stall at >=0.35m, bicycle keeps rolling',
  bikeStallInFlood('cub50', 0.4) &&
  bikeStallInFlood('minsk', 0.38) &&
  !bikeStallInFlood('bicycle', 0.5));

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates typhoon tick, flood wading speed, motorbike stall & lightning',
  mapSrc.includes('initTyphoonState(') &&
  mapSrc.includes('floodSpeedMult(') &&
  mapSrc.includes('bikeStallInFlood('));

console.log(fail ? `\n${fail} GĐ38 CHECK(S) FAILED (of ${total})` : `\nALL GĐ38 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
