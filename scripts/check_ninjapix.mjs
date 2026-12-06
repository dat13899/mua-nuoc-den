// PIXELLAB NINJA TRIAL self-check (node, no browser): the sprite
// swap for the code-drawn hero — sheets on disk, direction mapping,
// frame timing, scene wiring, and the one-line rollback.
//
// What the feature is (game code: src/ninjapix.ts + MapScene.ts):
// - USE_PIXELLAB_NINJA = true swaps the hero's body to the PixelLab
//   sprite (ninja-hero, 64x64, 8 directions); false restores the
//   code-drawn ninja (drawPlayer keeps the old body behind the flag).
// - Sheets: public/assets/ninja-pixellab/ninja-{walk,run,idle}.png,
//   one per animation, 8 rows (directions, clockwise from screen-east)
//   x N cols (walk 6 / run 8 / idle 4 frames), 64px cells.
// - Scale 0.65 + origin (0.5, 58/64) match the old ninja exactly:
//   median figure height 56px in a 64px cell -> 56 * 0.65 = 36.4 scene
//   px = 28 * PLAYER_DRAW_SCALE (1.3); feet sit on the median foot
//   line (y=58), so the feet land where the old ninja's feet were.
// - Direction: the world move vector (faceDir) is turned into its
//   on-screen angle (iso: screen-down is world (+1,+1), screen-right
//   is world (+1,-1)) and bucketed into the nearest of 8 directions.
// - Frames: walk/run follow walkPhase (the same phase that swings
//   the code-drawn legs — walk 11 rad/s = 95ms/frame, run 15 rad/s =
//   52ms/frame); idle follows its own clock (200ms/frame).
// - Y-sort: the world draws in two graphics layers (gfx below the
//   sprite, gfxTop above it); the sprite image sits between them at
//   depth 1, so the player keeps its exact sorted place. The slash
//   arc still draws on top of the sprite (top layer).
//
// This check exercises the REAL pure functions (bundled with
// esbuild), reads the sheet PNG headers, and source-checks the scene
// wiring that can only run inside Phaser. Run: node scripts/check_ninjapix.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = '/tmp/ninjapix-bundle.mjs';
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(out);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// --- the flag + constants -------------------------------------------------
// (?. guards so fail-on-old reports clean FAILs instead of crashing
// when the module does not exist yet)
const DIRS = M.NINJA_DIRS ?? [];
const SHEETS = M.NINJA_SHEETS ?? {};
const dirIdx = (...a) => (typeof M.ninjaDirIndex === 'function' ? M.ninjaDirIndex(...a) : -1);
const frameCol = (...a) => (typeof M.ninjaFrameCol === 'function' ? M.ninjaFrameCol(...a) : -1);
const frameIdx = (...a) => (typeof M.ninjaFrameIndex === 'function' ? M.ninjaFrameIndex(...a) : -1);
check('flag: USE_PIXELLAB_NINJA is true (trial on)', M.USE_PIXELLAB_NINJA === true, M.USE_PIXELLAB_NINJA);
check('dirs: 8 rows, clockwise from screen-east',
  DIRS.length === 8 && DIRS[0] === 'east' && DIRS[2] === 'south' &&
  DIRS[4] === 'west' && DIRS[6] === 'north', JSON.stringify(DIRS));
check('sheets: walk 6 / run 8 / idle 4 frames, cols match',
  SHEETS.walk?.frames === 6 && SHEETS.walk?.cols === 6 &&
  SHEETS.run?.frames === 8 && SHEETS.run?.cols === 8 &&
  SHEETS.idle?.frames === 4 && SHEETS.idle?.cols === 4, JSON.stringify(SHEETS));
check('sheets: keys + urls under assets/ninja-pixellab',
  SHEETS.walk?.key === 'ninja-walk' && SHEETS.run?.key === 'ninja-run' &&
  SHEETS.idle?.key === 'ninja-idle' &&
  SHEETS.walk?.url === 'assets/ninja-pixellab/ninja-walk.png' &&
  SHEETS.run?.url === 'assets/ninja-pixellab/ninja-run.png' &&
  SHEETS.idle?.url === 'assets/ninja-pixellab/ninja-idle.png', '');
check('scale: 0.65 = 36.4 / 56 (old ninja height / median figure height)',
  Math.abs(M.NINJA_SCALE - 36.4 / 56) < 1e-9, M.NINJA_SCALE);
check('origin: (0.5, 58/64) — centred, feet on the median foot line',
  M.NINJA_ORIGIN_X === 0.5 && M.NINJA_ORIGIN_Y === 58 / 64, `${M.NINJA_ORIGIN_X}, ${M.NINJA_ORIGIN_Y}`);
check('idle: 200ms per frame', M.NINJA_IDLE_FRAME_SEC === 0.2, M.NINJA_IDLE_FRAME_SEC);

// --- direction mapping (world move vector -> sheet row) ------------------
// iso: screen-down is world (+1,+1), screen-right is world (+1,-1).
const dirCases = [
  [[1, -1], 0, 'east'], [[1, 0], 1, 'south-east'], [[1, 1], 2, 'south'],
  [[0, 1], 3, 'south-west'], [[-1, 1], 4, 'west'], [[-1, 0], 5, 'north-west'],
  [[-1, -1], 6, 'north'], [[0, -1], 7, 'north-east'],
];
for (const [[fx, fy], row, name] of dirCases) {
  check(`dir: world (${fx},${fy}) -> ${name} (row ${row})`,
    dirIdx(fx, fy) === row, dirIdx(fx, fy));
}
check('dir: diagonal world vectors normalise the same (0.7, 0.7) -> south',
  dirIdx(0.7071, 0.7071) === 2, dirIdx(0.7071, 0.7071));
check('dir: (0,0) defaults to east, never NaN',
  dirIdx(0, 0) === 0 && Number.isFinite(dirIdx(0, 0)), dirIdx(0, 0));

// --- frame timing ---------------------------------------------------------
check('frame: walk starts at 0, half a cycle is col 3',
  frameCol('walk', 0, 0) === 0 && frameCol('walk', Math.PI, 0) === 3,
  `${frameCol('walk', 0, 0)}, ${frameCol('walk', Math.PI, 0)}`);
check('frame: walk wraps after a full cycle',
  frameCol('walk', Math.PI * 2, 0) === 0 && frameCol('walk', Math.PI * 2 + 0.5, 0) === 0,
  frameCol('walk', Math.PI * 2 + 0.5, 0));
check('frame: run half a cycle is col 4 (8 frames)',
  frameCol('run', Math.PI, 0) === 4, frameCol('run', Math.PI, 0));
check('frame: run is faster per frame than walk (more cols per cycle)',
  frameCol('run', 0.5, 0) === 0 && frameCol('walk', 0.5, 0) === 0 &&
  frameCol('run', 1.0, 0) === 1 && frameCol('walk', 1.0, 0) === 0,
  `${frameCol('run', 1.0, 0)}, ${frameCol('walk', 1.0, 0)}`);
check('frame: idle follows its own clock (0.2s per frame, wraps at 0.8s)',
  frameCol('idle', 0, 0) === 0 && frameCol('idle', 0, 0.2) === 1 &&
  frameCol('idle', 0, 0.8) === 0, frameCol('idle', 0, 0.8));
check('frame: negative walkPhase wraps (no negative index)',
  frameCol('walk', -0.5, 0) >= 0 && frameCol('walk', -0.5, 0) < 6,
  frameCol('walk', -0.5, 0));
check('index: frame = row * cols + col',
  frameIdx('walk', 2, 3) === 15 && frameIdx('run', 7, 7) === 63 &&
  frameIdx('idle', 0, 0) === 0, frameIdx('walk', 2, 3));

// --- sheet PNGs on disk (IHDR dimensions) --------------------------------
const pngSize = (path) => {
  let b;
  try {
    b = readFileSync(path);
  } catch {
    return null; // missing file = FAIL, not a crash
  }
  if (b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
for (const [anim, w, h] of [['walk', 384, 512], ['run', 512, 512], ['idle', 256, 512]]) {
  const sz = pngSize(`public/assets/ninja-pixellab/ninja-${anim}.png`);
  check(`sheet: ninja-${anim}.png is ${w}x${h} (8 rows x ${SHEETS[anim]?.cols ?? '?'} cols)`,
    !!sz && sz.w === w && sz.h === h, sz ? `${sz.w}x${sz.h}` : 'missing');
}

// --- scene wiring (source checks — the rest only runs in Phaser) ---------
const scene = readFileSync('src/scenes/MapScene.ts', 'utf-8');
check('scene: imports the ninjapix module', scene.includes("from '../ninjapix'"), '');
check('scene: preloads the 3 spritesheets at 64x64',
  scene.includes('load.spritesheet(s.key, s.url, { frameWidth: 64, frameHeight: 64 })'), '');
check('scene: creates the top world layer at depth 2',
  scene.includes('this.gfxTop = this.add.graphics().setDepth(2)'), '');
check('scene: creates the sprite at depth 1, origin + scale from ninjapix',
  scene.includes('.setOrigin(NINJA_ORIGIN_X, NINJA_ORIGIN_Y)') &&
  scene.includes('.setScale(NINJA_SCALE)') && scene.includes('.setDepth(1)'), '');
check('scene: Y-sort split — items at/before the player go below the sprite',
  scene.includes('const gg = it.depth <= pDepth ? g : gTop;'), '');
check('scene: overlays (slash/shot/heli/ghost) draw on the top layer',
  scene.includes('this.drawSlash(gTop)') && scene.includes('this.drawShot(gTop)') &&
  scene.includes('this.drawHelicopter(gTop)') && scene.includes('gTop.fillStyle'), '');
check('scene: sprite is placed + animated every frame',
  scene.includes('this.updateNinjaSprite();') &&
  scene.includes("sp.setTexture(NINJA_SHEETS[anim].key, ninjaFrameIndex(anim, dir, col))"), '');
check('scene: sprite hides while driving (player is inside the car)',
  scene.includes('if (this.driving) {\n      sp.setVisible(false);'), '');
check('scene: rollback — drawPlayer returns early in sprite mode',
  scene.includes('if (USE_PIXELLAB_NINJA) return;'), '');
check('scene: rollback — the whole code-drawn body is still there',
  scene.includes('// legs (alternate while walking)') &&
  scene.includes('// red sash') && scene.includes('// katana at the hip') &&
  scene.includes('// body (GĐ7: shirt colour from the character'), '');

console.log(`\n${fail === 0 ? 'ALL NINJAPIX CHECKS PASSED' : `${fail} NINJAPIX CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
