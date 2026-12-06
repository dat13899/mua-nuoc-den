import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ31 check (node, no browser): extracted pure sceneHelpers (viewport culling,
// nearest-within search, milestone badge formatter) and MapScene integration.
// Run: node scripts/check_gd31_helpers_arch.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd31-bundle.mjs');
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
if (!M.pointInViewBox || !M.segInViewBox || !M.findNearestWithin || !M.formatMilestoneBadge) {
  console.log('FAIL  GĐ31 module missing (old code has no src/sceneHelpers.ts)');
  console.log('\n1 GĐ31 CHECKS FAILED (of 1)');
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

const { pointInViewBox, segInViewBox, findNearestWithin, formatMilestoneBadge } = M;
const box = { minX: -10, minY: -10, maxX: 10, maxY: 10 };
check('culling: pointInViewBox respects padding', pointInViewBox(12, 0, box, 3) && !pointInViewBox(15, 0, box, 3));
check('culling: segInViewBox detects spanning segment', segInViewBox(-20, 0, 20, 0, box) && !segInViewBox(20, 20, 30, 30, box));
const near = findNearestWithin([{ x: 5, y: 0, id: 'a' }, { x: 2, y: 0, id: 'b' }], 0, 0, 10);
check('nearest: findNearestWithin returns closest within maxDist', near?.id === 'b');
check('format: formatMilestoneBadge outputs Vietnamese count', formatMilestoneBadge(3, 8) === 'Cột mốc sinh tồn: 3/8');

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene uses extracted sceneHelpers',
  scene.includes("from '../sceneHelpers'") &&
  scene.includes('findNearestWithin(') &&
  scene.includes('formatMilestoneBadge('),
);

console.log(fail ? `\n${fail} GĐ31 CHECK(S) FAILED (of ${total})` : `\nALL GĐ31 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
