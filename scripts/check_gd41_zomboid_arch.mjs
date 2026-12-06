import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ41 check (node, no browser): Zomboid 2.5D architecture specs (AO, plinths, cornices,
// corrugated/terracotta roofs), road curbs & Hanoi 1993 checkered interior floors + MapScene wiring.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd41-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.buildingZomboidDetail || !M.roadCurbStyle || !M.zomboidInteriorFloorSpec) {
  console.log('FAIL  GĐ41 module missing (old code has no src/zomboidTextures.ts)');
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

const { buildingZomboidDetail, roadCurbStyle, zomboidInteriorFloorSpec } = M;

const bTall = buildingZomboidDetail(10, 'apartments', 12);
const bSchool = buildingZomboidDetail(3, 'school', 6);
check('architecture: deterministic roof styles, AO alpha & multi-story floor cornices',
  bSchool.roofStyle === 'terracotta_tiles' &&
  bTall.corniceHeightsM.length >= 3 &&
  bTall.aoAlpha > 0.15 &&
  bTall.plinthHeightM >= 0.45);

const primaryCurb = roadCurbStyle('primary');
const footCurb = roadCurbStyle('footway');
check('road curbs: primary/secondary have concrete curbs + high wet reflectivity; footway has none',
  primaryCurb.hasCurb && primaryCurb.curbWidthM > 0.4 && primaryCurb.wetReflectivity === 1.0 && !footCurb.hasCurb);

const bong = zomboidInteriorFloorSpec('commercial', 2);
const hosp = zomboidInteriorFloorSpec('hospital', 1);
check('interior floors: Hanoi 1993 checkered gạch bông & hospital terrazzo specs',
  bong.pattern === 'bong_checkered' && hosp.pattern === 'terrazzo_speck' && bong.primaryColor !== bong.secondaryColor);

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates buildingZomboidDetail, roadCurbStyle & zomboidInteriorFloorSpec',
  mapSrc.includes('buildingZomboidDetail(') &&
  mapSrc.includes('roadCurbStyle(') &&
  mapSrc.includes('zomboidInteriorFloorSpec('));

console.log(fail ? `\n${fail} GĐ41 CHECK(S) FAILED (of ${total})` : `\nALL GĐ41 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
