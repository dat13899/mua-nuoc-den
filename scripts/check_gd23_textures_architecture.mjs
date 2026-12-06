import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ23 check (node, no browser): procedural surface grain patterns, animated water
// shimmer, Hanoi 1993 architectural specs (mái ngói / tôn gỉ / chuồng cọp), and MapScene wiring.
// Run: node scripts/check_gd23_textures_architecture.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd23-bundle.mjs');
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
if (!M.tilePixelDelta || !M.waterShimmerAlpha || !M.buildingArchSpec) {
  console.log('FAIL  GĐ23 module missing (old code has no src/textures.ts)');
  console.log('\n1 GĐ23 CHECKS FAILED (of 1)');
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

const { SURFACE_TILE_SIZE, tilePixelDelta, waterShimmerAlpha, buildingArchSpec } = M;

check('textures: tile size is 64px', SURFACE_TILE_SIZE === 64);
for (const kind of ['asphalt', 'grass', 'brick', 'tile1993']) {
  const vals = new Set();
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) vals.add(Math.round(tilePixelDelta(kind, x, y) * 100));
  }
  check(`textures: ${kind} produces rich multi-tone grain (>= 3 distinct levels)`, vals.size >= 3, vals.size);
}

const sh1 = waterShimmerAlpha(0.2, 1);
const sh2 = waterShimmerAlpha(1.1, 1);
check('water: shimmer animates smoothly within 0.02..0.30',
  sh1 >= 0.02 && sh1 <= 0.3 && sh2 >= 0.02 && sh2 <= 0.3 && sh1 !== sh2,
);

const apts = Array.from({ length: 20 }, (_, i) => buildingArchSpec(i, 'apartments', 12));
check('architecture: multi-story khu tập thể generates floor bands & chuồng cọp cages',
  apts.every((a) => a.floorBands >= 2) && apts.some((a) => a.hasTigerCage),
);
const houses = Array.from({ length: 20 }, (_, i) => buildingArchSpec(i, 'house', 4));
check('architecture: houses mix mái ngói đỏ and tôn gỉ roofs',
  houses.some((a) => a.roofStyle === 'tile_red') && houses.some((a) => a.roofStyle === 'corrugated_rust'),
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates ground grain texture, lake ripples & Hanoi 1993 facade/roof details',
  scene.includes("from '../textures'") &&
  scene.includes('groundGrainTile') &&
  scene.includes('waterShimmerAlpha(') &&
  scene.includes('buildingArchSpec('),
);

console.log(fail ? `\n${fail} GĐ23 CHECK(S) FAILED (of ${total})` : `\nALL GĐ23 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
