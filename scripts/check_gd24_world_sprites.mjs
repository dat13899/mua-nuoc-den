import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ24 check (node, no browser): Hanoi 1993 survivor, 4 car types (8 dirs),
// 4 Hanoi trees, corpses PNG integrity, frame math, and MapScene wiring.
// Run: node scripts/check_gd24_world_sprites.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

const out = __checkJoin(__checkTmpdir(), 'gd24-bundle.mjs');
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
if (!M.SURVIVOR_SHEET || !M.CAR_SHEET || !M.TREE_SHEET || !M.CORPSE_SHEET) {
  console.log('FAIL  GĐ24 module missing (old code has no src/worldSprites.ts)');
  console.log('\n1 GĐ24 CHECKS FAILED (of 1)');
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
  SURVIVOR_SHEET,
  CAR_SHEET,
  TREE_SHEET,
  CORPSE_SHEET,
  CAR_TYPE_IDS,
  survivorFrameIndex,
  carSpriteFrame,
  treeVariantCol,
  corpseSpriteFrame,
  treeWindSwayRad,
} = M;

const sheets = [
  { file: 'public/assets/sprites/survivor-1993.png', w: 256, h: 512 },
  { file: 'public/assets/sprites/cars-iso.png', w: 512, h: 1024 },
  { file: 'public/assets/sprites/trees-iso.png', w: 384, h: 96 },
  { file: 'public/assets/sprites/corpses-iso.png', w: 192, h: 128 },
];

for (const s of sheets) {
  const ok = existsSync(s.file);
  check(`sheet exists: ${s.file}`, ok);
  if (!ok) continue;
  const png = PNG.sync.read(readFileSync(s.file));
  check(`sheet dims ${s.file}: ${s.w}x${s.h}`, png.width === s.w && png.height === s.h, `${png.width}x${png.height}`);
  let opaque = 0;
  let transparent = 0;
  for (let i = 3; i < png.data.length; i += 4) {
    if (png.data[i] === 0) transparent++;
    else opaque++;
  }
  const tot = png.width * png.height;
  check(`sheet alpha ${s.file}: transparent bg (>30%) & non-empty art (>1%)`,
    transparent / tot > 0.3 && opaque / tot > 0.01,
    `opaque=${((opaque / tot) * 100).toFixed(1)}%`);
}

check('cars: CAR_TYPE_IDS remains 4 and all map into CAR_SHEET range',
  CAR_TYPE_IDS.length === 4 &&
  CAR_TYPE_IDS.every((t) => carSpriteFrame(0.8, t) >= 0 && carSpriteFrame(0.8, t) < CAR_SHEET.cols * CAR_SHEET.rows),
);
check('survivor: idle/walk/swing frames stay within 0..31',
  survivorFrameIndex(1, 0, false, 0, false) >= 0 &&
  survivorFrameIndex(1, 0, true, 1.5, true) < SURVIVOR_SHEET.cols * SURVIVOR_SHEET.rows,
);
check('trees & corpses: valid variant indices & stronger sway in storm',
  treeVariantCol(12, 34) >= 0 && treeVariantCol(12, 34) < TREE_SHEET.cols &&
  corpseSpriteFrame('runner', 0.3) >= 0 && corpseSpriteFrame('runner', 0.3) < CORPSE_SHEET.cols * CORPSE_SHEET.rows &&
  Math.abs(treeWindSwayRad(0.5, 'rain_heavy', 0, 0)) > Math.abs(treeWindSwayRad(0.5, 'clear', 0, 0)),
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene preloads & pools survivor1993, cars, trees & corpses',
  scene.includes("from '../worldSprites'") &&
  scene.includes('SURVIVOR_SHEET') &&
  scene.includes('CAR_SHEET') &&
  scene.includes('TREE_SHEET') &&
  scene.includes('CORPSE_SHEET') &&
  scene.includes('acquireCarSprite(') &&
  scene.includes('acquireTreeSprite(') &&
  scene.includes('acquireCorpseSprite('),
);

console.log(fail ? `\n${fail} GĐ24 CHECK(S) FAILED (of ${total})` : `\nALL GĐ24 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
