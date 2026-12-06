import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ21 check (node, no browser): baked 8-dir pixel sprite sheets (PNG integrity,
// exact dimensions, alpha cleanliness, 8-dir compass parity with ninjapix.ts),
// rollback flag, pool sizing, perf benchmark, and MapScene wiring.
// Run: node scripts/check_gd21_sprites_perf.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

const out = __checkJoin(__checkTmpdir(), 'gd21-bundle.mjs');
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
if (!M.ZOMBIE_SHEETS || !M.BIKE_SHEET || !M.WEAPON_HAND_SHEET || !M.computePoolCap) {
  console.log('FAIL  GĐ21 module missing (old code has no src/sprites8.ts)');
  console.log('\n1 GĐ21 CHECKS FAILED (of 1)');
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
  USE_PIXEL_SPRITES,
  SPRITE8_CELL,
  ZOMBIE_SHEETS,
  BIKE_SHEET,
  WEAPON_HAND_SHEET,
  zombieSpriteDirRow,
  zombieSpriteCol,
  zombieSpriteFrame,
  bikeSpriteFrame,
  weaponOverlayFrame,
  computePoolCap,
  ninjaDirIndex,
} = M;

// --- 1. Verify all 5 baked PNG sheets exist & have crisp pixel art content ---
const sheets = [
  { file: 'public/assets/sprites/zombie-shambler.png', cols: 4, rows: 8 },
  { file: 'public/assets/sprites/zombie-runner.png', cols: 4, rows: 8 },
  { file: 'public/assets/sprites/zombie-crawler.png', cols: 4, rows: 8 },
  { file: 'public/assets/sprites/bikes-iso.png', cols: 3, rows: 8 },
  { file: 'public/assets/sprites/weapons-hand.png', cols: 4, rows: 8 },
];

for (const s of sheets) {
  const okExists = existsSync(s.file);
  check(`sheet exists: ${s.file}`, okExists);
  if (!okExists) continue;
  const png = PNG.sync.read(readFileSync(s.file));
  check(`sheet dims ${s.file}: ${s.cols * SPRITE8_CELL}x${s.rows * SPRITE8_CELL}`,
    png.width === s.cols * SPRITE8_CELL && png.height === s.rows * SPRITE8_CELL,
    `${png.width}x${png.height}`);
  let opaque = 0;
  let transparent = 0;
  for (let i = 3; i < png.data.length; i += 4) {
    if (png.data[i] === 0) transparent++;
    else opaque++;
  }
  const totalPx = png.width * png.height;
  check(`sheet alpha ${s.file}: clean transparent bg (>40%) & non-empty art (>1%)`,
    transparent / totalPx > 0.4 && opaque / totalPx > 0.01,
    `opaque=${((opaque / totalPx) * 100).toFixed(1)}%`);
}

// --- 2. Direction parity with ninjapix.ts & frame math ---
check('rollback flag: USE_PIXEL_SPRITES is boolean true', USE_PIXEL_SPRITES === true);
check('direction parity: zombieSpriteDirRow matches ninjaDirIndex across 8 compass points',
  [
    [1, -1], [1, 0], [1, 1], [0, 1],
    [-1, 1], [-1, 0], [-1, -1], [0, -1],
  ].every(([fx, fy]) => zombieSpriteDirRow(fx, fy) === ninjaDirIndex(fx, fy)),
);
check('frame index: zombie lunge uses column 3', zombieSpriteCol('chase', 0, true) === 3 && zombieSpriteFrame(2, 3) === 11);
check('frame index: bike & weapon sheets stay within valid cell range',
  bikeSpriteFrame(0.5, 'cub50') >= 0 && bikeSpriteFrame(0.5, 'cub50') < BIKE_SHEET.cols * BIKE_SHEET.rows &&
  weaponOverlayFrame(1, 0, 'rifle_308', true) >= 0 && weaponOverlayFrame(1, 0, 'rifle_308', true) < WEAPON_HAND_SHEET.cols * WEAPON_HAND_SHEET.rows,
);

// --- 3. Sprite pool sizing & 400-zombie frame math benchmark ---
check('pool cap: grows in 16-slot chunks and respects maxCap 240',
  computePoolCap(10, 0) === 32 && computePoolCap(30, 32) === 32 && computePoolCap(50, 32) === 64 && computePoolCap(400, 64, 240) === 240);

const t0 = performance.now();
let sink = 0;
for (let i = 0; i < 400; i++) {
  const dir = zombieSpriteDirRow(Math.cos(i), Math.sin(i));
  const col = zombieSpriteCol('chase', i * 0.3, i % 10 === 0);
  sink += zombieSpriteFrame(dir, col);
}
const dtMs = performance.now() - t0;
check('perf: 400-zombie sprite frame resolution under 15ms', dtMs < 15 && sink > 0, `${dtMs.toFixed(2)}ms`);

// --- 4. MapScene wiring ---
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene preloads & pools zombie, bike and weapon sprites',
  scene.includes("from '../sprites8'") &&
  scene.includes('ZOMBIE_SHEETS') &&
  scene.includes('BIKE_SHEET') &&
  scene.includes('WEAPON_HAND_SHEET') &&
  scene.includes('acquireZombieSprite(') &&
  scene.includes('flushUnusedPooledSprites('),
);
check('regression: weaponHandSprite hides when driving/riding, restart resets GĐ17–20, worldMap Esc/zoom/dt wired',
  scene.includes('this.weaponHandSprite?.setVisible(false);') &&
  scene.includes('if (esc && this.worldMapOpen) this.closeWorldMap();') &&
  scene.includes('if (this.worldMapPanel) this.worldMapPanel.setPosition(tl.x, tl.y).setScale(inv);') &&
  scene.includes('this.draw(dt);') &&
  scene.includes('this.windowStates.clear();') &&
  scene.includes('this.exploredCells.clear();'),
);

console.log(fail ? `\n${fail} GĐ21 CHECK(S) FAILED (of ${total})` : `\nALL GĐ21 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
