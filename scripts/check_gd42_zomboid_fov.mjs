import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ42 check (node, no browser): Zomboid raycasted FOV shadow quads (zero-framebuffer),
// wall-clipped flashlight beam, wet asphalt rain sheen & MapScene wiring.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd42-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.buildFovShadowQuads || !M.buildClippedLightBeam || !M.fovShroudAlpha) {
  console.log('FAIL  GĐ42 module missing (old code has no src/zomboidLighting.ts)');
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
  castVisionPolygon,
  fovShroudAlpha,
  buildFovShadowQuads,
  buildShadowRingQuads,
  buildClippedLightBeam,
  wetAsphaltSheenAlpha,
} = M;

const dayA = fovShroudAlpha(12, 'clear', false, 6, 18.5);
const nightA = fovShroudAlpha(23, 'clear', true, 6, 18.5);
check('fov shroud: subtle in bright midday, deeper at night/indoors, capped <= 0.62',
  dayA >= 0.22 && dayA < nightA && nightA <= 0.62, JSON.stringify({ dayA, nightA }));

const visPoly = castVisionPolygon(0, 0, 1, 0, 20, [{ x1: 8, y1: -10, x2: 8, y2: 10 }], 24);
const quads = buildFovShadowQuads(0, 0, visPoly, 160);
check('fov quads: emits one convex exterior shadow quad per vision polygon edge projected to outer radius',
  quads.length === visPoly.length &&
  quads.every((q) => Math.hypot(q[1].x, q[1].y) >= 159 && Math.hypot(q[2].x, q[2].y) >= 159));
check('vision polygon: 360deg since fix-vision-night — east ray clips at wall x=8, west ray reaches full 20m',
  Math.abs(visPoly[0].x - 8) < 0.05 && Math.abs(visPoly[12].x + 20) < 0.05, `${visPoly[0].x.toFixed(2)}/${visPoly[12].x.toFixed(2)}`);
const ringNear = castVisionPolygon(0, 0, 1, 0, 11, [], 24);
const ringFar = castVisionPolygon(0, 0, 1, 0, 16, [], 24);
const ring = buildShadowRingQuads(ringNear, ringFar);
check('distance shroud ring: one quad per edge between two concentric 360deg polys, outer verts at 16m',
  ring.length === 25 && ring.every((q) => Math.abs(Math.hypot(q[1].x, q[1].y) - 16) < 0.01));
check('distance shroud ring: mismatched polys -> [] (never throws mid-frame)',
  buildShadowRingQuads(ringNear, castVisionPolygon(0, 0, 1, 0, 16, [], 12)).length === 0);

const beamBlocked = buildClippedLightBeam(0, 0, 1, 0, 18, 0.35, [{ x1: 6, y1: -10, x2: 6, y2: 10 }], 10);
check('flashlight clip: wall at x=6 stops every forward light ray (never bleeds through brick wall)',
  beamBlocked.length === 12 && beamBlocked.every((p) => p.x <= 6.01));

check('wet sheen: 0 when dry, rises in light/heavy rain & flood',
  wetAsphaltSheenAlpha('clear', 0) === 0 &&
  wetAsphaltSheenAlpha('rain_light', 0) > 0 &&
  wetAsphaltSheenAlpha('rain_heavy', 0.8) > wetAsphaltSheenAlpha('rain_light', 0));

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene renders distance-graded shroud (rings + outer quads), clipped light beam & wet road sheen',
  mapSrc.includes('this.fovGfx') &&
  mapSrc.includes('buildFovShadowQuads(') &&
  mapSrc.includes('buildShadowRingQuads(') &&
  mapSrc.includes('buildClippedLightBeam(') &&
  mapSrc.includes('wetAsphaltSheenAlpha('));

console.log(fail ? `\n${fail} GĐ42 CHECK(S) FAILED (of ${total})` : `\nALL GĐ42 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
