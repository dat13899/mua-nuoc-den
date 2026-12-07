import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// A1 + A3 aim/camera self-check (node, no browser): bundles the pure
// modules with esbuild and asserts PC mouse aim + right-button camera
// pan in src/scenes/MapScene.ts. Run: node scripts/check_aimcam.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'aimcam-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const { worldToScreen, screenToWorld, pickAutoAimTarget, autoAimTarget } = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');

// --- A1: mouse aim math (pure iso round-trip, no Phaser) ------------------
// Camera centred on the player: getWorldPoint(cursor) = camTarget +
// (cursor - viewportCentre) / zoom, camTarget = worldToScreen(player).
// pointerAimWorld then runs screenToWorld on that point; the aim
// direction is (worldPoint - player) normalised — exactly what
// faceMouseCursor()/shoot() compute.
const aimDir = (player, cursor, zoom, W, H) => {
  const target = worldToScreen(player.x, player.y, 0);
  const wp = {
    x: target.x + (cursor.x - W / 2) / zoom,
    y: target.y + (cursor.y - H / 2) / zoom,
  };
  const w = screenToWorld(wp.x, wp.y);
  const dx = w.x - player.x;
  const dy = w.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d <= 0.01) return null; // dead zone: cursor on the player
  return { x: dx / d, y: dy / d };
};
// Screen position of a world point R metres from the player in world
// direction (cos t, sin t) — i.e. where the cursor sits when the user
// points that way on screen.
const cursorFor = (player, deg, R, zoom, W, H) => {
  const t = (deg * Math.PI) / 180;
  const wp = worldToScreen(player.x + Math.cos(t) * R, player.y + Math.sin(t) * R, 0);
  const pc = worldToScreen(player.x, player.y, 0);
  return {
    x: W / 2 + (wp.x - pc.x) * zoom,
    y: H / 2 + (wp.y - pc.y) * zoom,
  };
};
const angDiffDeg = (a, b) => {
  const d = Math.abs(Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x)) * 180 / Math.PI;
  return d > 180 ? 360 - d : d;
};

const players = [
  { x: 0, y: 0 },
  { x: 100, y: 100 },
  { x: -250, y: 80 },
  { x: 37.5, y: -120 },
];
const zooms = [0.75, 1, 1.5];
const viewports = [
  { W: 1396, H: 881 },
  { W: 800, H: 600 },
];
const angles = [0, 45, 90, 135, 180, 225, 270, 315];
let worstDeg = 0;
let worstCase = '';
for (const p of players) {
  for (const z of zooms) {
    for (const v of viewports) {
      for (const deg of angles) {
        const t = (deg * Math.PI) / 180;
        const expected = { x: Math.cos(t), y: Math.sin(t) };
        const got = aimDir(p, cursorFor(p, deg, 10, z, v.W, v.H), z, v.W, v.H);
        const err = got ? angDiffDeg(got, expected) : 999;
        if (err > worstDeg) {
          worstDeg = err;
          worstCase = `player(${p.x},${p.y}) zoom ${z} ${v.W}x${v.H} ${deg}deg`;
        }
        if (!got || err > 0.5) {
          check(`aim ${deg}deg player(${p.x},${p.y}) zoom ${z} ${v.W}x${v.H}`, false,
            got ? `${err.toFixed(3)}deg off` : 'dead zone hit');
        }
      }
    }
  }
}
check(`aim exact across 8 angles x 4 players x 3 zooms x 2 viewports (worst ${worstDeg.toFixed(4)}deg at ${worstCase})`,
  worstDeg <= 0.5, `${worstDeg}deg`);

// Dead zone: cursor exactly on the player's screen position -> no
// direction (faceMouseCursor keeps the old faceDir).
check('aim dead zone: cursor on the player returns no direction',
  aimDir({ x: 100, y: 100 }, { x: 1396 / 2, y: 881 / 2 }, 1, 1396, 881) === null, 'non-null');

// The OLD shoot() formula (raw getWorldPoint minus player in metres)
// is genuinely wrong, so the fix matters: it must be >20deg off for a
// player away from the origin. (Guards against "fixing" by reverting.)
{
  const p = { x: 100, y: 100 };
  const target = worldToScreen(p.x, p.y, 0);
  const wp = { x: target.x + 100, y: target.y }; // cursor 100px east on screen
  const od = { x: wp.x - p.x, y: wp.y - p.y };
  const ol = Math.hypot(od.x, od.y);
  const old = { x: od.x / ol, y: od.y / ol };
  // screen-east from (100,100) is world NE (0.707, -0.707)
  const err = angDiffDeg(old, { x: Math.SQRT1_2, y: -Math.SQRT1_2 });
  check(`old shoot() formula was wrong (off ${err.toFixed(1)}deg at (100,100), screen-east)`, err > 20, `${err}deg`);
}

// --- A1: source wiring ------------------------------------------------------
check('pointerAimWorld exists and converts via screenToWorld(getWorldPoint)',
  scene.includes('private pointerAimWorld') &&
  scene.includes('this.cameras.main.getWorldPoint(p.x, p.y)') &&
  scene.includes('return screenToWorld(wp.x, wp.y);'),
  'helper missing');
check('shoot() PC aim uses pointerAimWorld (no raw screen-minus-metres)',
  !scene.includes('wp.x - this.player.x') && !scene.includes('wp.y - this.player.y'),
  'raw getWorldPoint subtraction still present');
check('attack() melee aims at the cursor on PC before touch auto-aim',
  scene.includes('if (!this.touchControlsOn) this.faceMouseCursor();'),
  'PC aim call missing in attack()');
check('faceMouseCursor is a no-op on touch and keeps facing on dead zone',
  scene.includes('if (this.touchControlsOn) return false;') &&
  scene.includes('if (d <= 0.01) return false;'),
  'guard missing');
check('aim mode: holding right mouse (or Ctrl) faces the cursor each frame',
  scene.includes('ap.rightButtonDown() || this.keyDown(\'CTRL\')') &&
  scene.includes('this.faceMouseCursor();'),
  'aim-mode block missing');
check('aim mode does not fight driving / bike / panels',
  scene.includes('!this.touchControlsOn && !this.driving && !this.ridingBike') &&
  scene.includes('!(this.anyPanelOpen() && this.pointerOnPanel(ap.x, ap.y))'),
  'aim-mode guards missing');
check('touch melee auto-aim untouched (pickAutoAimTarget still in attack)',
  scene.includes('pickAutoAimTarget(') && typeof pickAutoAimTarget === 'function',
  'touch auto-aim gone');
check('touch gun auto-aim untouched (autoAimTarget still in shoot)',
  scene.includes('autoAimTarget(') && typeof autoAimTarget === 'function',
  'touch gun auto-aim gone');

// --- A3: source wiring ------------------------------------------------------
check('context menu disabled so right-drag pans instead of opening a menu',
  scene.includes('this.input.mouse?.disableContextMenu();'),
  'disableContextMenu missing');
check('pointerdown splits buttons: right = pan, left = attack only',
  scene.includes('const isRight = !isTouch && pointer.rightButtonDown();') &&
  scene.includes('if (isTouch || isRight) {') &&
  !scene.includes('if (!pointer.leftButtonDown() && !pointer.wasTouch) return;'),
  'button split missing');
check('left click no longer starts a camera drag (no dragging/freeCam on left branch)',
  /else \{\s*\/\/ chuột trái PC: chỉ ghi lại/.test(scene) &&
  scene.includes('this.pointerDownButton = true;\n      }\n    });'),
  'left branch unclear');
check('right-drag release schedules camera return ~1s later',
  scene.includes('this.freeCamReturnAt = this.time.now + 1000;') &&
  scene.includes('this.rightDragging = isRight;'),
  'return scheduling missing');
check('update() returns the camera to the player after the ~1s timer',
  scene.includes('this.time.now >= this.freeCamReturnAt') &&
  scene.includes('this.freeCamReturnAt = 0;'),
  'return block missing');
check('moving still snaps the camera back immediately',
  scene.includes('if (this.player.moving) {\n      this.freeCam = false;\n      this.freeCamReturnAt = 0;\n    }'),
  'move snap changed');
check('pinch zoom still touch-only (mouse never enters mapPointers)',
  scene.includes('if (isTouch) {\n        this.mapPointers.set(pointer.id,'),
  'pinch gating changed');
check('pointercancel also schedules the right-drag camera return',
  (scene.match(/this\.freeCamReturnAt = this\.time\.now \+ 1000;/g) || []).length >= 2,
  'pointercancel return missing');

if (fail > 0) {
  console.log(`\ncheck_aimcam: ${fail} FAILURES`);
  process.exit(1);
}
console.log('\ncheck_aimcam: ALL CHECKS PASSED');
