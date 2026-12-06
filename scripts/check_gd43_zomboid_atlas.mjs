import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ43 check (node, no browser): Zomboid 2:1 isometric furniture & street/base props
// PNG atlases exist with exact dimensions, frame mappers cover all 11 furniture types
// + street/base props, zero-GC pools wired in MapScene.
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

const out = __checkJoin(__checkTmpdir(), 'gd43-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.FURNITURE_SHEET || !M.PROPS_SHEET || !M.furnitureAtlasFrame) {
  console.log('FAIL  GĐ43 module missing (old code has no src/zomboidSprites.ts)');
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

const { FURNITURE_SHEET, PROPS_SHEET, furnitureAtlasFrame, propAtlasFrame, builtAtlasFrame } = M;

const fPath = 'public/' + FURNITURE_SHEET.path;
const pPath = 'public/' + PROPS_SHEET.path;
check('assets: furniture-iso.png and props-iso.png exist on disk', existsSync(fPath) && existsSync(pPath));

const fPng = PNG.sync.read(readFileSync(fPath));
const pPng = PNG.sync.read(readFileSync(pPath));
check('dimensions: furniture-iso is 704x64 (11x64) and props-iso is 512x64 (8x64)',
  fPng.width === 11 * 64 && fPng.height === 64 && pPng.width === 8 * 64 && pPng.height === 64,
  `${fPng.width}x${fPng.height} / ${pPng.width}x${pPng.height}`);

const allFurn = ['bed', 'table', 'fridge', 'cupboard', 'wardrobe', 'shelf', 'counter', 'desk', 'stove', 'sink', 'tv'];
check('furniture frames: all 11 interior furniture kinds map to unique frames 0..10',
  new Set(allFurn.map((k) => furnitureAtlasFrame(k))).size === 11 &&
  allFurn.every((k) => furnitureAtlasFrame(k) >= 0 && furnitureAtlasFrame(k) < 11));

check('prop & built frames: stall/bin/bench/lamp/billboard & crate/collector/generator map cleanly',
  ['stall', 'bin', 'bench', 'lamp', 'billboard'].every((k) => propAtlasFrame(k) >= 0) &&
  ['crate', 'collector', 'generator'].every((k) => builtAtlasFrame(k) >= 0));

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene preloads atlases & uses zero-GC furnSpritePool + propSpritePool',
  mapSrc.includes('FURNITURE_SHEET.key') &&
  mapSrc.includes('PROPS_SHEET.key') &&
  mapSrc.includes('acquireFurnSprite(') &&
  mapSrc.includes('acquirePropSprite('));

console.log(fail ? `\n${fail} GĐ43 CHECK(S) FAILED (of ${total})` : `\nALL GĐ43 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
