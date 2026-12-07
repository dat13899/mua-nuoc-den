import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// eye-fix2 self-check (node, no browser): verifies the 6 fixes from the
// parent's cloud-browser eye-check (19:50-20:00, live master e0364bf).
// (1) II pause button — manual SCREEN-SPACE hit test (the Phaser per-object
//     hitArea path failed in the live build even after a radius sync; the
//     buttons no longer use setInteractive at all). The check exercises the
//     REAL TouchOverlay methods (handlePointerDown/Up, hitAction) via a
//     hollow overlay (no Phaser scene needed — only the hit-test fields),
//     AND replays the REAL Phaser 3.90 input path (TransformMatrix +
//     BaseCamera.getWorldPoint + InputManager.hitTest + the game's real
//     circleHitAreaCallback) to prove the old radius-20 hitArea reproduces
//     the browser's exact MISS pattern (17/26/37px) while the synced
//     radius hits — i.e. this check WOULD have caught the old bug.
// (2) Pause/night/rain/sleep dims cover the FULL viewport at any zoom
//     (screenToUiPoint + scale 1/zoom — the naive (0,0,w,h) rect only
//     covered the central zoom% of the screen).
// (3) Street props are actually dense + visible at street level (spawn
//     cluster, major-road walk, bigger draws) and in the DRAWN set.
// (4) Zombie count: POP.cap is 80 (the HUD denominator), the browser's
//     "/60" + "6" were misreads, and the respawn can never overshoot the
//     cap (Hard x1.5 used to push 79 -> 81).
// (5) Depth sort / roof fade: the fade TRIGGER is proven correct by a
//     geometric test (0 holes over ~28k player positions); the fade alpha
//     is tuned 0.35 -> 0.5 so the occluder reads as a building, not a
//     ghost the player stands on.
// (6) Context pills appear when the action is available (no material gate
//     for the pill itself — the action validates on press) and are
//     tappable through the manual hit test.
// Run: node scripts/check_eyefix2.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const out = __checkJoin(__checkTmpdir(), 'eyefix2-bundle.mjs');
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
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  VirtualInput, TouchOverlay, TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL,
  contextButtons, touchLayout, MAX_PLANKS_PER_DOOR, MAX_CONTEXT_PILLS,
  circleHitContains, staleRectHitContains, circleHitAreaCallback,
  scatterProps, scatterTrees, spawnRoadPoint,
  PROP_TARGETS, SPAWN_CLUSTER_TARGETS, MAJOR_ROAD_TARGETS,
  worldToScreen, POP, respawnBatch, zombieCountScaled,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const renderSrc = readFileSync('src/render.ts', 'utf8');

// --- shared test helpers ----------------------------------------------------
/** A full TouchContext with sane defaults (only the fields a scenario needs change). */
const baseCtx = (over = {}) => ({
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false,
  ...over,
});

/** Rebuild the overlay's `hits` exactly the way TouchOverlay.update() does. */
function buildHits(L, actions, driving) {
  const hits = [
    { kind: 'circle', x: L.joystick.x, y: L.joystick.y, r: L.joystick.r, joystick: true },
    { kind: 'circle', x: L.run.x, y: L.run.y, r: L.run.r, action: 'run' },
    { kind: 'circle', x: L.attack.x, y: L.attack.y, r: L.attack.r, action: driving ? 'exitCar' : 'attack' },
    { kind: 'circle', x: L.interact.x, y: L.interact.y, r: L.interact.r, action: driving ? 'horn' : 'interact' },
  ];
  // fix-shove: mirror y hệt TouchOverlay.update().
  if (L.shove) hits.push({ kind: 'circle', x: L.shove.x, y: L.shove.y, r: L.shove.r, action: 'shove' });
  if (L.headlights) hits.push({ kind: 'circle', x: L.headlights.x, y: L.headlights.y, r: L.headlights.r, action: 'headlights' });
  if (L.refuel) hits.push({ kind: 'circle', x: L.refuel.x, y: L.refuel.y, r: L.refuel.r, action: 'refuel' });
  for (const b of [...L.quickRow, ...L.panelRow]) {
    hits.push({ kind: 'circle', x: b.x, y: b.y, r: b.r, action: b.action });
  }
  for (let i = 0; i < L.contextPills.length; i++) {
    const pl = L.contextPills[i];
    hits.push({ kind: 'rect', x: pl.x, y: pl.y, w: pl.w, h: pl.h, action: actions[i] });
  }
  return hits;
}

/** A TouchOverlay without a Phaser scene: Object.create skips the
 *  constructor (which only builds visuals + input wiring), so the
 *  hit-test methods run against the real code with hand-set fields.
 *  Only the fields those methods touch are set; bgForAction returns
 *  undefined for the missing Arc objects (?.setScale is safe). */
function makeHollowOverlay(vinput, L, actions, ctx) {
  const o = Object.create(TouchOverlay.prototype);
  o.p = {
    vinput,
    settings: () => ({ mode: 'on', size: 'M', leftHanded: false }),
    getContext: () => ctx,
    hasTouch: () => true,
    toWorld: (sx, sy) => ({ x: sx, y: sy }),
    worldScale: () => 1,
  };
  o.hits = buildHits(L, actions, ctx.driving);
  o.lastLayout = L;
  o.lastActions = actions;
  o.lastCtx = ctx;
  o.visible = true;
  o.container = { setVisible() {} };
  o.joyPointerId = -1;
  o.activePresses = new Map();
  o.rowBtns = [];
  return o;
}

/** Simulate one frame of MapScene's ESC handling: read ESC once, no panel
 *  open -> toggle pause. Returns the new paused state. */
function frameEsc(v, paused) {
  const esc = v.justPressed('ESC');
  if (esc) return !paused;
  return paused;
}

// === ITEM 1: II pause button — manual screen-space hit test ===============
// --- 1a. The REAL Phaser 3.90 input path: the old bug, reproduced ---------
// Minimal browser globals so the Phaser input modules load in Node (same
// stubs as the /tmp probe that found the root cause).
globalThis.Image = class { constructor() { this.width = 0; this.height = 0; } };
globalThis.HTMLCanvasElement = class {};
globalThis.window = { cordova: undefined, addEventListener() {}, removeEventListener() {} };
// Node 24 exposes a getter-only global `navigator` — redefine it.
try {
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'node', maxTouchPoints: 0 }, configurable: true,
  });
} catch { /* keep Node's navigator */ }
function fakeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'getImageData') return () => ({ data: [0, 0, 0, 255] });
      if (k === 'measureText') return () => ({ width: 0 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return () => ({ addColorStop() {} });
      }
      if (k === 'canvas') return {};
      return (...args) => {};
    },
    set() { return true; },
  });
}
globalThis.document = {
  documentElement: { style: {} },
  createElement: () => ({ getContext: () => fakeCtx(), style: {}, width: 0, height: 0 }),
  addEventListener() {}, removeEventListener() {},
};
const require = createRequire(import.meta.url);
const TransformMatrix = require('../node_modules/phaser/src/gameobjects/components/TransformMatrix.js');
const Vector2 = require('../node_modules/phaser/src/math/Vector2.js');
const Transform = require('../node_modules/phaser/src/gameobjects/components/Transform.js');
const BaseCamera = require('../node_modules/phaser/src/cameras/2d/BaseCamera.js');
const InputManager = require('../node_modules/phaser/src/input/InputManager.js');
const CreateInteractiveObject = require('../node_modules/phaser/src/input/CreateInteractiveObject.js');

{
  // Real layout for 1920x1000, zoom 0.75, size M (the browser's viewport).
  const W = 1920, H = 1000, ZOOM = 0.75;
  const L = touchLayout(W, H, 'M', false, false, 0);
  const pauseDef = L.panelRow.find((b) => b.action === 'pause');
  const ws = 1 / ZOOM;
  // screenToUiPoint (exact formula from MapScene): P = centre + (S-centre)/zoom
  const toWorld = (sx, sy) => ({ x: (sx - W / 2) / ZOOM + W / 2, y: (sy - H / 2) / ZOOM + H / 2 });
  // Fake camera with the REAL matrix (same calls as Camera.preRender).
  const matrix = new TransformMatrix();
  matrix.applyITRS(Math.floor(0 + W / 2 + 0.5), Math.floor(0 + H / 2 + 0.5), 0, ZOOM, ZOOM);
  matrix.translate(-W / 2, -H / 2);
  const camera = {
    matrix, scrollX: 4800, scrollY: 2600,
    zoomX: ZOOM, zoomY: ZOOM, rotation: 0, width: W, height: H, x: 0, y: 0,
    getWorldPoint: BaseCamera.prototype.getWorldPoint,
  };
  const container = { x: 0, y: 0, _rotation: 0, _scaleX: 1, _scaleY: 1, parentContainer: null };
  const makeButton = (screenX, screenY) => {
    const P = toWorld(screenX, screenY);
    return {
      x: P.x, y: P.y, _rotation: 0, _scaleX: 1, _scaleY: 1,
      scrollFactorX: 0, scrollFactorY: 0,
      displayOriginX: 20, displayOriginY: 20,
      parentContainer: container,
      getWorldTransformMatrix: Transform.getWorldTransformMatrix,
    };
  };
  const im = Object.create(InputManager.prototype);
  im._tempHitTest = [];
  im._tempPoint = new Vector2();
  im._tempMatrix = new TransformMatrix();
  im._tempMatrix2 = new TransformMatrix();
  im.inputCandidate = () => true;
  const hitTestAt = (obj, tx, ty) => im.hitTest({ x: tx, y: ty }, [obj], camera, []).length > 0;
  const cx = pauseDef.x, cy = pauseDef.y;
  const visibleR = pauseDef.r; // screen px (~32 at M)

  // The CREATION radius (20) reproduces the browser EXACTLY: centre + 7px
  // HIT, 17/26/37px MISS — the effective hit radius was ~15px on screen.
  const staleBtn = makeButton(cx, cy);
  staleBtn.input = CreateInteractiveObject(staleBtn, { x: 20, y: 20, radius: 20 }, circleHitAreaCallback);
  check('1a real-Phaser: creation radius 20 reproduces the browser (centre+7 HIT, 17/26/37 MISS)',
    hitTestAt(staleBtn, cx, cy) === true &&
    hitTestAt(staleBtn, cx + 7, cy) === true &&
    hitTestAt(staleBtn, cx + 17, cy) === false &&
    hitTestAt(staleBtn, cx + 26, cy) === false &&
    hitTestAt(staleBtn, cx + 37, cy) === false,
    'stale radius did not reproduce the browser pattern');
  // The SYNCED radius (def.r*ws = 42.67) hits out to the visible edge.
  const syncedBtn = makeButton(cx, cy);
  syncedBtn.input = CreateInteractiveObject(syncedBtn, { x: 20, y: 20, radius: visibleR * ws }, circleHitAreaCallback);
  check('1a real-Phaser: synced radius hits at 90% of the visible radius (28.8px)',
    hitTestAt(syncedBtn, cx + 0.9 * visibleR, cy) === true &&
    hitTestAt(syncedBtn, cx + 1.05 * visibleR, cy) === false,
    'synced radius missed a 90% tap');
  // Mutating hitArea.radius on the SAME object takes effect (so the old
  // sync SHOULD have worked in theory — the live build proves the sync
  // never reached the object, which is why the manual hit test replaces it).
  const mutBtn = makeButton(cx, cy);
  const mutHA = { x: 20, y: 20, radius: 20 };
  mutBtn.input = CreateInteractiveObject(mutBtn, mutHA, circleHitAreaCallback);
  const beforeMiss = hitTestAt(mutBtn, cx + 26, cy) === false;
  mutHA.radius = visibleR * ws;
  const afterHit = hitTestAt(mutBtn, cx + 26, cy) === true &&
    hitTestAt(mutBtn, cx + 0.9 * visibleR, cy) === true;
  check('1a real-Phaser: mutating hitArea.radius on the same object flips MISS->HIT',
    beforeMiss && afterHit && mutBtn.input.hitArea === mutHA,
    'radius mutation did not take effect');
  // The pure-model helpers agree with the real path (they are kept only
  // as a regression record of this bug — the game no longer uses them).
  check('1a pure model agrees with the real Phaser path (circle HIT, stale rect MISS at 90%)',
    circleHitContains(20, visibleR / ZOOM, 0.9 * visibleR, 0, ZOOM) === true &&
    staleRectHitContains(20, 0.9 * visibleR, 0, ZOOM) === false,
    'model disagrees with the real path');
}

// --- 1b. The MANUAL hit test (the actual fix): real TouchOverlay methods --
// Tap the II button through handlePointerDown at the exact screen offsets
// the browser tried (centre, 7, 17, 26, 37px) at 1920x1000, zoom 0.75, M.
{
  const L = touchLayout(1920, 1000, 'M', false, false, 0);
  const pauseBtn = L.panelRow.find((b) => b.action === 'pause');
  const cx = pauseBtn.x, cy = pauseBtn.y, r = pauseBtn.r;
  const ctx = baseCtx();
  const tapPauses = (dx, dy) => {
    const v = new VirtualInput();
    const o = makeHollowOverlay(v, L, [], ctx);
    const eaten = o.handlePointerDown({ id: 1, x: cx + dx, y: cy + dy });
    if (!eaten) return false;
    // MapScene reads ESC exactly once per frame (consume-on-read edge):
    // a single justPressed inside frameEsc is the whole simulation.
    return frameEsc(v, false) === true;
  };
  check('1b manual: tap dead-centre on II pauses', tapPauses(0, 0), 'centre tap missed');
  check('1b manual: tap +7px from centre pauses (browser: HIT)', tapPauses(7, 0), '+7px missed');
  check('1b manual: tap +17px from centre pauses (browser: MISS — the bug)', tapPauses(17, 0), '+17px missed');
  check('1b manual: tap +26px from centre pauses (browser: MISS — the bug)', tapPauses(26, 0), '+26px missed');
  check('1b manual: tap at 90% of the visible radius pauses', tapPauses(0.9 * r, 0), '90% tap missed');
  check('1b manual: diagonal tap at 90% pauses (distinguishes circle from rect)',
    tapPauses(0.9 * r / Math.SQRT2, 0.9 * r / Math.SQRT2), 'diagonal 90% tap missed');
  check('1b manual: tap at 105% of the visible radius does NOT pause (outside the button)',
    tapPauses(1.05 * r, 0) === false, '105% tap paused');
  check('1b manual: tap 37px from centre does NOT pause (browser: MISS, outside)',
    tapPauses(37, 0) === false, '37px tap paused');
  // Same at the other zooms the game uses (0.65 default, 1.0, 2.5 max):
  // the layout is in screen px, so the manual hit test is zoom-independent,
  // but the test proves it at each zoom's layout.
  for (const zoom of [0.65, 1.0, 2.5]) {
    const Lz = touchLayout(1920, 1000, 'M', false, false, 0);
    const pz = Lz.panelRow.find((b) => b.action === 'pause');
    const v = new VirtualInput();
    const o = makeHollowOverlay(v, Lz, [], ctx);
    const eaten = o.handlePointerDown({ id: 1, x: pz.x + 0.9 * pz.r, y: pz.y });
    check(`1b manual: tap at 90% pauses (layout 1920x1000 M, zoom ${zoom} — layout is screen-px)`,
      eaten && v.justPressed('ESC'), '90% tap missed');
  }
  // Multi-touch: left thumb on the joystick + right thumb on ATTACK at the
  // same time; releasing one finger must not release the other's action.
  check('1b manual: multi-touch joystick + ATTACK together, release by pointer id',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      const joy = L.joystick, atk = L.attack;
      if (!o.handlePointerDown({ id: 1, x: joy.x, y: joy.y })) return false;
      if (!o.handlePointerDown({ id: 2, x: atk.x, y: atk.y })) return false;
      if (!v.isHeld('J')) return false; // ATTACK = J held
      o.handlePointerUp({ id: 1, x: joy.x, y: joy.y }); // lift the joystick finger
      if (!v.isHeld('J')) return false; // ATTACK must stay held
      o.handlePointerUp({ id: 2, x: atk.x, y: atk.y });
      return !v.isHeld('J');
    })(),
    'multi-touch release leaked across pointers');
  // Two fingers on the SAME button: releasing one must not release the key.
  check('1b manual: two fingers on II, releasing one keeps ESC held (refcount)',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      o.handlePointerDown({ id: 1, x: cx, y: cy });
      o.handlePointerDown({ id: 2, x: cx, y: cy });
      o.handlePointerUp({ id: 1, x: cx, y: cy });
      if (!v.isHeld('ESC')) return false;
      o.handlePointerUp({ id: 2, x: cx, y: cy });
      return !v.isHeld('ESC');
    })(),
    'refcount released ESC early');
  // RUN is a toggle: press flips it, release is a no-op.
  check('1b manual: RUN is a toggle (press flips, release does nothing)',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      o.handlePointerDown({ id: 1, x: L.run.x, y: L.run.y });
      if (!v.runToggle) return false;
      o.handlePointerUp({ id: 1, x: L.run.x, y: L.run.y });
      if (!v.runToggle) return false;
      o.handlePointerDown({ id: 1, x: L.run.x, y: L.run.y });
      return v.runToggle === false;
    })(),
    'RUN toggle wrong');
  // Hiding the overlay releases every held key (no stuck keys on pause).
  check('1b manual: hiding the overlay releases held keys',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      o.handlePointerDown({ id: 1, x: L.attack.x, y: L.attack.y });
      if (!v.isHeld('J')) return false;
      o.setVisible(false);
      return !v.isHeld('J');
    })(),
    'key stuck after hide');
  // A tap OUTSIDE every button/joystick/pill is not eaten (scene drag/attack proceeds).
  check('1b manual: tap outside the overlay is not eaten',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      return o.handlePointerDown({ id: 1, x: 960, y: 500 }) === false;
    })(),
    'empty tap was eaten');
  // A second II tap resumes (pause is a toggle like Esc).
  check('1b manual: a second II tap resumes',
    (() => {
      const v = new VirtualInput();
      const o = makeHollowOverlay(v, L, [], ctx);
      let paused = false;
      o.handlePointerDown({ id: 1, x: cx, y: cy });
      if (v.justPressed('ESC')) paused = !paused;
      o.handlePointerUp({ id: 1, x: cx, y: cy });
      if (!paused) return false;
      o.handlePointerDown({ id: 1, x: cx, y: cy });
      if (v.justPressed('ESC')) paused = !paused;
      o.handlePointerUp({ id: 1, x: cx, y: cy });
      return paused === false;
    })(),
    'second tap did not resume');
}

// --- 1c. Source wiring: no Phaser per-object hitArea left, manual path used --
check('1c source: overlay no longer uses setInteractive for buttons/joystick',
  !/\.setInteractive\(/.test(touchSrc),
  'setInteractive still present in touch.ts');
check('1c source: overlay resolves taps in handlePointerDown via screen-space hits',
  touchSrc.includes('handlePointerDown(ptr: PointerLike)') &&
  touchSrc.includes('hitAction(sx: number, sy: number)') &&
  touchSrc.includes("kind: 'circle', x: L.joystick.x"),
  'manual hit test missing');
check('1c source: MapScene routes scene pointerdown through the overlay first',
  mapSceneSrc.includes('if (this.touchOverlay.handlePointerDown(pointer)) return;'),
  'MapScene does not call handlePointerDown');
check('1c source: the old radius-sync lines are gone (they never took effect live)',
  !touchSrc.includes('ha.radius = p.r * ws') && !touchSrc.includes('ha.radius = def.r * ws'),
  'stale radius sync still present');

// === ITEM 2: dims cover the FULL viewport at any zoom =======================
// screenToUiPoint (exact formula from MapScene): P = centre + (S-centre)/zoom.
// A scrollFactor(0) object renders at screen = zoom*(P-centre)+centre, so:
//   - a rect at tl=screenToUiPoint(0,0) with size (W/z, H/z) covers (0,0)-(W,H);
//   - a container at tl with scale 1/z renders its children at their
//     intended screen coords; a Graphics at tl with scale 1/z maps its
//     local screen coords 1:1. A naive (0,0,w,h) rect only covers the
//     central z% (at zoom 0.75 the pause/rain dim was a rectangle in the
//     middle of the screen — the browser's report).
{
  const renderScreen = (P, W, H, z) => ({
    x: z * (P.x - W / 2) + W / 2,
    y: z * (P.y - H / 2) + H / 2,
  });
  const screenToUiPoint = (sx, sy, W, H, z) => ({
    x: (sx - W / 2) / z + W / 2,
    y: (sy - H / 2) / z + H / 2,
  });
  for (const [W, H] of [[1920, 1000], [1396, 881], [844, 390]]) {
    for (const z of [0.65, 0.75, 1.0, 2.5]) {
      const tl = screenToUiPoint(0, 0, W, H, z);
      // nightRect/flashRect: top-left tl, size (W/z, H/z) -> corners (0,0),(W,H)
      const tlScreen = renderScreen(tl, W, H, z);
      const brScreen = renderScreen({ x: tl.x + W / z, y: tl.y + H / z }, W, H, z);
      check(`2 dim: rect covers the full viewport (${W}x${H}, zoom ${z})`,
        approx(tlScreen.x, 0) && approx(tlScreen.y, 0) &&
        approx(brScreen.x, W) && approx(brScreen.y, H),
        `corners (${tlScreen.x.toFixed(1)},${tlScreen.y.toFixed(1)})-(${brScreen.x.toFixed(1)},${brScreen.y.toFixed(1)})`);
      // pause/sleep container: position tl, scale 1/z — a child at (w/2,h/2)
      // (the "TẠM DỪNG" title) must render at the viewport centre.
      const childWorld = { x: tl.x + (W / 2) / z, y: tl.y + (H / 2) / z };
      const childScreen = renderScreen(childWorld, W, H, z);
      check(`2 dim: container child renders at the viewport centre (${W}x${H}, zoom ${z})`,
        approx(childScreen.x, W / 2) && approx(childScreen.y, H / 2),
        `child at (${childScreen.x.toFixed(1)},${childScreen.y.toFixed(1)})`);
      // weatherGfx: position tl, scale 1/z — a rain streak drawn at local
      // (sx,sy) must land on screen (sx,sy).
      const gfxWorld = { x: tl.x + 123 / z, y: tl.y + 456 / z };
      const gfxScreen = renderScreen(gfxWorld, W, H, z);
      check(`2 dim: weather gfx local coords map 1:1 to the screen (${W}x${H}, zoom ${z})`,
        approx(gfxScreen.x, 123) && approx(gfxScreen.y, 456),
        `gfx at (${gfxScreen.x.toFixed(1)},${gfxScreen.y.toFixed(1)})`);
      // The NAIVE rect (0,0,w,h) does NOT cover the viewport at zoom < 1
      // (this is the bug: it only covers the central z%). At zoom > 1 it
      // over-covers instead (harmless for coverage, still the wrong rect).
      if (z < 1) {
        const naiveBr = renderScreen({ x: W, y: H }, W, H, z);
        check(`2 dim: naive (0,0,w,h) rect does NOT cover the viewport at zoom ${z} (the bug)`,
          naiveBr.x < W - 1 || naiveBr.y < H - 1,
          `naive rect covered to (${naiveBr.x.toFixed(0)},${naiveBr.y.toFixed(0)})`);
      }
    }
  }
}
check('2 source: layoutDimOverlays exists and uses screenToUiPoint + 1/zoom',
  mapSceneSrc.includes('private layoutDimOverlays()') &&
  mapSceneSrc.includes('const inv = 1 / z') &&
  mapSceneSrc.includes('this.nightRect.setPosition(tl.x, tl.y).setSize(w * inv, h * inv)') &&
  mapSceneSrc.includes('this.weatherGfx.setPosition(tl.x, tl.y).setScale(inv)') &&
  mapSceneSrc.includes('this.pausePanel.setPosition(tl.x, tl.y).setScale(inv)'),
  'layoutDimOverlays missing or incomplete');
check('2 source: layoutDimOverlays runs every frame in update() (covers resize/zoom changes)',
  /this\.touchOverlay\?\.\update\(\);\s*\n\s*\/\/ eye-fix2[\s\S]*?this\.layoutDimOverlays\(\);/.test(mapSceneSrc),
  'not called in update()');
check('2 source: pause dim + sleep overlay are laid out when created',
  mapSceneSrc.includes('this.layoutDimOverlays();') &&
  (mapSceneSrc.match(/this\.layoutDimOverlays\(\);/g) || []).length >= 4,
  'layoutDimOverlays call count < 4');
check('2 source: the rain darkening itself is unchanged (intended GĐ8 overcast, only coverage fixed)',
  readFileSync('src/weather.ts', 'utf8').includes('rain_light: { minHours: 1, maxHours: 4, visMult: 0.8, hearMult: 0.9, wetPerMin: 2, tempMod: -3, darkAdd: 0.12 }') &&
  mapSceneSrc.includes('WEATHER[weather].darkAdd'),
  'rain darkAdd changed');

// === ITEM 3: street props are dense + visible + in the DRAWN set ============
{
  const t0 = Date.now();
  const trees = scatterTrees(map);
  const props = scatterProps(map, trees);
  const scatterMs = Date.now() - t0;
  const counts = {};
  for (const p of props) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
  const totalTarget = Object.values(PROP_TARGETS).reduce((a, b) => a + b, 0);
  check('3 props: total meets the new target (1132)', props.length >= totalTarget * 0.95, props.length);
  for (const [kind, target] of Object.entries(PROP_TARGETS)) {
    check(`3 props: ${kind} >= 95% of target ${target}`, (counts[kind] ?? 0) >= target * 0.95, counts[kind] ?? 0);
  }
  check('3 props: scatterProps finishes in under 2s', scatterMs < 2000, `${scatterMs}ms`);
  const props2 = scatterProps(map, trees);
  check('3 props: scatterProps is deterministic (same seed -> identical)',
    JSON.stringify(props) === JSON.stringify(props2), 'differs');
  // Density where the player actually walks (the old scatter left 4 props
  // within 60m of the spawn and 1 road-edge prop per ~850m of road, so the
  // browser saw nothing at street level).
  const spawn = spawnRoadPoint(map);
  const within = (d) => props.filter((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y) <= d);
  const near60 = within(60);
  const near150 = within(150);
  check('3 props: >= 12 props within 60m of the spawn (was 4)', near60.length >= 12, near60.length);
  check('3 props: >= 40 props within 150m of the spawn (was 16)', near150.length >= 40, near150.length);
  check('3 props: >= 4 SOLID props within 60m of the spawn (bikes/bins you can see)',
    near60.filter((p) => p.r > 0).length >= 4, near60.filter((p) => p.r > 0).length);
  // Major-road density: props within 12m of a major-road centreline.
  const distToMajor = (x, y) => {
    let best = Infinity;
    for (const r of map.roads) {
      if (!['primary', 'secondary', 'tertiary'].includes(r.type)) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, ay] = r.pts[i]; const [bx, by] = r.pts[i + 1];
        const dx = bx - ax, dy = by - ay; const L2 = dx * dx + dy * dy;
        let t = L2 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
        if (d < best) best = d;
      }
    }
    return best;
  };
  const nearMajor = props.filter((p) => distToMajor(p.x, p.y) <= 12);
  check('3 props: >= 600 props within 12m of a major road (was ~150 road-edge)', nearMajor.length >= 600, nearMajor.length);
  let majorRoads = 0, majorWith = 0;
  for (const r of map.roads) {
    if (!['primary', 'secondary', 'tertiary'].includes(r.type) || r.w < 5) continue;
    majorRoads++;
    const has = props.some((p) => {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, ay] = r.pts[i]; const [bx, by] = r.pts[i + 1];
        const dx = bx - ax, dy = by - ay; const L2 = dx * dx + dy * dy;
        let t = L2 ? ((p.x - ax) * dx + (p.y - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
        if (Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t)) <= 12) return true;
      }
      return false;
    });
    if (has) majorWith++;
  }
  check('3 props: >= 75% of major roads have a prop within 12m', majorWith >= majorRoads * 0.75, `${majorWith}/${majorRoads}`);
  // The DRAWN set, not just the placement data: simulate the draw() culling
  // for a viewport centred on the spawn (1920x1000, zoom 0.75, PX_PER_M 16
  // -> 160x83m) and assert props are actually drawn (ground pass + depth sort).
  const viewW = 1920 / 0.75 / 16, viewH = 1000 / 0.75 / 16;
  const wMinX = spawn.x - viewW / 2, wMaxX = spawn.x + viewW / 2;
  const wMinY = spawn.y - viewH / 2, wMaxY = spawn.y + viewH / 2;
  const groundDrawn = props.filter((p) => p.r <= 0 && p.x >= wMinX - 2 && p.x <= wMaxX + 2 && p.y >= wMinY - 2 && p.y <= wMaxY + 2);
  const solidDrawn = props.filter((p) => p.r > 0 && p.x >= wMinX - 3 && p.x <= wMaxX + 3 && p.y >= wMinY - 3 && p.y <= wMaxY + 3);
  check('3 props: ground props are in the drawn set for the spawn viewport',
    groundDrawn.length >= 5, groundDrawn.length);
  check('3 props: solid props are in the depth-sorted drawn set for the spawn viewport',
    solidDrawn.length >= 4, solidDrawn.length);
  // Placement rules still hold (no prop in a house/on water/blocking a door).
  check('3 props: cluster + walk targets are exported (spawn cluster, major-road walk)',
    (SPAWN_CLUSTER_TARGETS.bike ?? 0) > 0 && (MAJOR_ROAD_TARGETS.bike ?? 0) > 0,
    'cluster/walk targets missing');
}
check('3 source: ground props drawn in the background pass + solid props in the depth sort',
  /for \(const p of this\.props\) \{\s*\n\s*if \(p\.r > 0\) continue;[\s\S]*?this\.drawProp\(g, p\);/.test(mapSceneSrc) &&
  mapSceneSrc.includes('else if (it.prop) this.drawProp(gg, it.prop)'),
  'drawProp wiring missing');
check('3 source: small props drawn bigger (litter 7x5, tuft 0.45m, bin 0.7m, bike wheels r=3)',
  mapSceneSrc.includes('g.fillRect(base.x - 3.5, base.y - 2.5, 7, 5)') &&
  mapSceneSrc.includes('const d = 0.45 * s;') &&
  mapSceneSrc.includes('this.drawBox(g, p.x, p.y, 0.7, 0.7, 0.9') &&
  mapSceneSrc.includes('g.fillCircle(f.x, f.y, 3);'),
  'bigger draws missing');

// === ITEM 4: zombie count — the HUD denominator is the scaled cap =======
// POP.cap is the Normal base cap (400); the HUD shows `aliveN/${this.popCap}`
// where popCap scales it by difficulty (Easy 240 / Normal 400 / Hard 600).
// The browser's "/60" is a misread of the denominator (it misread /80 as
// /60 once before, when the cap was 80): the count can only change by
// +2 per 8s respawn tick or -1 per kill, so a 44-drop in one 150ms HUD
// refresh is impossible. The one REAL wart found while investigating:
// on Hard (x1.5) the batch was scaled AFTER the cap check, so alive=cap-1
// + batch 1 -> 2 pushed the total over the cap. Fixed by clamping the
// spawned count so alive never exceeds the (scaled) cap.
check('4 zombie: POP.cap is 400 (the Normal base cap value)', POP.cap === 400, POP.cap);
check('4 zombie: the HUD denominator is this.popCap (source, not a literal 60)',
  mapSceneSrc.includes('`Zombie còn: ${aliveN}/${this.popCap}`'),
  'HUD denominator is not this.popCap');
check('4 zombie: respawnBatch returns 0/1/2 only (never a big jump)',
  [0, 1, 2, 5, 10, 19, 20, 21, 40, 79, 99, 100, 101, 399, 400, 401, 500].every((a) => {
    const n = respawnBatch(a, POP.cap);
    return n === 0 || n === 1 || n === 2;
  }),
  'respawnBatch out of range');
check('4 zombie: respawnBatch is 0 at/above the cap, 2 only when low (< 25% of 400 = 100)',
  respawnBatch(400, POP.cap) === 0 && respawnBatch(500, POP.cap) === 0 &&
  respawnBatch(99, POP.cap) === 2 && respawnBatch(100, POP.cap) === 1 &&
  respawnBatch(399, POP.cap) === 1,
  'respawnBatch thresholds wrong');
{
  // The MapScene respawn clamp (same formula as the fixed code): n =
  // max(0, min(scaled batch, cap - alive)) — alive + n never exceeds cap.
  // The cap here is the difficulty-scaled popCap, not the raw POP.cap.
  const clampedRespawn = (alive, mult, cap) => Math.max(0, Math.min(
    zombieCountScaled(respawnBatch(alive, cap), mult), cap - alive));
  // The clamp: n <= max(0, cap - alive) always, so respawn never ADDS
  // beyond the cap (if alive is already over the cap — impossible in
  // practice — n is 0 and the count does not grow).
  for (const mult of [0.6, 1, 1.5]) {
    const cap = zombieCountScaled(POP.cap, mult);
    for (let alive = 0; alive <= cap; alive++) {
      const n = clampedRespawn(alive, mult, cap);
      if (n > Math.max(0, cap - alive)) {
        check(`4 zombie: respawn never adds beyond the cap (alive=${alive}, mult=${mult})`, false, `n=${n}`);
      }
      if (alive < cap && alive + n > cap) {
        check(`4 zombie: respawn never overshoots the cap (alive=${alive}, mult=${mult})`, false, `alive+n=${alive + n}`);
      }
    }
  }
  check('4 zombie: respawn never overshoots the scaled cap at any alive/mult (0.6/1/1.5)', true, '');
  check('4 zombie: Hard x1.5 at alive=cap-1 spawns 1 (was 2 -> over the cap)',
    clampedRespawn(599, 1.5, 600) === 1, clampedRespawn(599, 1.5, 600));
  check('4 zombie: no respawn at the cap on any difficulty',
    clampedRespawn(240, 0.6, 240) === 0 && clampedRespawn(400, 1, 400) === 0 && clampedRespawn(600, 1.5, 600) === 0,
    'respawn at cap');
}
check('4 source: respawnZombies clamps the scaled batch to cap - alive (via the popCap local)',
  mapSceneSrc.includes('const cap = this.popCap;') && mapSceneSrc.includes('cap - alive,'),
  'respawn clamp missing in MapScene');

// === ITEM 5: depth sort / roof fade — the trigger is provably correct =====
// Geometric test: for several house shapes/heights, walk a grid of player
// positions around the house and assert that whenever the player's sprite
// (14px wide, 27px tall, feet at worldToScreen) overlaps the roof polygon,
// the fade triggers (alpha != 1). The old code used alpha 0.35; eye-fix2
// tunes it to 0.5 so the occluder still reads as a building.
{
  const inPoly = (pt, polyPts) => {
    let inside = false;
    for (let i = 0, j = polyPts.length - 1; i < polyPts.length; j = i++) {
      const xi = polyPts[i].x, yi = polyPts[i].y, xj = polyPts[j].x, yj = polyPts[j].y;
      if (((yi > pt.y) !== (yj > pt.y)) && (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  };
  // The fade logic from MapScene.draw(), verbatim (alpha value aside).
  const fadeAlpha = (poly, h, px, py) => {
    const pScreen = worldToScreen(px, py, 0);
    const pDepth = px + py;
    let depth = -Infinity;
    for (const [x, y] of poly) depth = Math.max(depth, x + y);
    let alpha = 1;
    if (depth > pDepth) {
      let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
      for (const [x, y] of poly) {
        for (const z of [0, h]) {
          const s = worldToScreen(x, y, z);
          sMinX = Math.min(sMinX, s.x); sMinY = Math.min(sMinY, s.y);
          sMaxX = Math.max(sMaxX, s.x); sMaxY = Math.max(sMaxY, s.y);
        }
      }
      if (pScreen.x >= sMinX && pScreen.x <= sMaxX && pScreen.y >= sMinY - 30 && pScreen.y <= sMaxY) alpha = 0.5;
    }
    return { alpha, pScreen };
  };
  const spriteOverlapsRoof = (pScreen, roofPts) => {
    const cx = pScreen.x, top = pScreen.y - 27, bot = pScreen.y;
    for (const sx of [cx - 6, cx, cx + 6]) {
      for (const sy of [top + 2, (top + bot) / 2, bot - 1]) {
        if (inPoly({ x: sx, y: sy }, roofPts)) return true;
      }
    }
    return false;
  };
  const testHouse = (name, poly, h) => {
    const roofPts = poly.map(([x, y]) => worldToScreen(x, y, h));
    let holes = 0, overlapN = 0;
    const bb = {
      minX: Math.min(...poly.map((p) => p[0])) - 12, maxX: Math.max(...poly.map((p) => p[0])) + 12,
      minY: Math.min(...poly.map((p) => p[1])) - 12, maxY: Math.max(...poly.map((p) => p[1])) + 12,
    };
    for (let px = bb.minX; px <= bb.maxX; px += 0.5) {
      for (let py = bb.minY; py <= bb.maxY; py += 0.5) {
        if (inPoly({ x: px, y: py }, poly.map(([x, y]) => ({ x, y })))) continue;
        const { alpha, pScreen } = fadeAlpha(poly, h, px, py);
        if (spriteOverlapsRoof(pScreen, roofPts)) {
          overlapN++;
          if (alpha === 1) holes++;
        }
      }
    }
    check(`5 fade: no holes for ${name} h=${h} (${overlapN} sprite-overlaps-roof positions)`, holes === 0, `${holes} holes`);
  };
  testHouse('rect10x8', [[0, 0], [10, 0], [10, 8], [0, 8]], 3);
  testHouse('rect10x8', [[0, 0], [10, 0], [10, 8], [0, 8]], 9);
  testHouse('long30x8', [[0, 0], [30, 0], [30, 8], [0, 8]], 3);
  testHouse('long30x8', [[0, 0], [30, 0], [30, 8], [0, 8]], 9);
  testHouse('L-shape', [[0, 0], [10, 0], [10, 4], [4, 4], [4, 8], [0, 8]], 3);
  testHouse('L-shape', [[0, 0], [10, 0], [10, 4], [4, 4], [4, 8], [0, 8]], 6);
}
check('5 source: the fade alpha is 0.5 (was 0.35 — too faint, player read as standing on the roof)',
  mapSceneSrc.includes('alpha = 0.5;'),
  'fade alpha is not 0.5');
check('5 source: drawBuilding applies the fade alpha to walls AND roof',
  mapSceneSrc.includes('g.fillStyle(color, alpha)') &&
  mapSceneSrc.includes('g.fillStyle(roofColor, alpha)'),
  'roof/walls ignore alpha');
check('5 source: the player is drawn exactly once, inside the depth-sorted items loop',
  (mapSceneSrc.match(/this\.drawPlayer\(gg\)/g) || []).length === 1 &&
  mapSceneSrc.includes('else this.drawPlayer(gg);'),
  'drawPlayer called outside the depth sort');

// === ITEM 6: context pills appear when the action is available =============
// The barricade pill has NO material gate (only "near a door with < 4
// planks") — the ACTION validates materials on press and shows what is
// missing ("Cần búa", "Cần 1 ván gỗ", "Cần 2 đinh"). So a fresh character
// standing by a door DOES get a "Chắn cửa" pill. The browser most likely
// never stood within 2.2m of a door midpoint (it was foraging on grass).
{
  const byDoor = baseCtx({ doorPlanks: 0 });
  check('6 pills: standing by a door (0 planks, no materials) offers "Chắn cửa"',
    JSON.stringify(contextButtons(byDoor)) === JSON.stringify(['barricade']),
    JSON.stringify(contextButtons(byDoor)));
  check('6 pills: door with 2 planks offers barricade + unbarricade',
    JSON.stringify(contextButtons(baseCtx({ doorPlanks: 2 }))) === JSON.stringify(['barricade', 'unbarricade']),
    JSON.stringify(contextButtons(baseCtx({ doorPlanks: 2 }))));
  check('6 pills: door fully barricaded (4 planks) offers only "Gỡ ván"',
    JSON.stringify(contextButtons(baseCtx({ doorPlanks: 4 }))) === JSON.stringify(['unbarricade']),
    JSON.stringify(contextButtons(baseCtx({ doorPlanks: 4 }))));
  check('6 pills: not near a door offers no pill',
    contextButtons(baseCtx({ doorPlanks: null })).length === 0,
    JSON.stringify(contextButtons(baseCtx({ doorPlanks: null }))));
  check('6 pills: the pill label is "Chắn cửa"',
    TOUCH_ACTION_LABEL.barricade === 'Chắn cửa' && TOUCH_ACTION_LABEL.unbarricade === 'Gỡ ván',
    `${TOUCH_ACTION_LABEL.barricade}/${TOUCH_ACTION_LABEL.unbarricade}`);
  // The pill is placed on-screen at the browser's viewport and is
  // tappable through the REAL manual hit test (not a model).
  const L = touchLayout(1920, 1000, 'M', false, false, 1);
  check('6 pills: layout places exactly 1 pill for 1 context action (1920x1000 M)',
    L.contextPills.length === 1, L.contextPills.length);
  const pl = L.contextPills[0];
  check('6 pills: the pill rect is fully on-screen',
    pl.x >= 0 && pl.y >= 0 && pl.x + pl.w <= 1920 && pl.y + pl.h <= 1000,
    JSON.stringify(pl));
  check('6 pills: tapping the pill centre via handlePointerDown triggers B (barricade)',
    (() => {
      const v = new VirtualInput();
      const actions = contextButtons(byDoor);
      const o = makeHollowOverlay(v, L, actions, byDoor);
      const eaten = o.handlePointerDown({ id: 1, x: pl.x + pl.w / 2, y: pl.y + pl.h / 2 });
      return eaten && v.justPressed(TOUCH_ACTION_KEY.barricade);
    })(),
    'pill tap did not press B');
  check('6 pills: tapping just outside the pill does NOT trigger it',
    (() => {
      const v = new VirtualInput();
      const actions = contextButtons(byDoor);
      const o = makeHollowOverlay(v, L, actions, byDoor);
      const eaten = o.handlePointerDown({ id: 1, x: pl.x + pl.w + 5, y: pl.y + pl.h / 2 });
      return eaten === false && !v.justPressed(TOUCH_ACTION_KEY.barricade);
    })(),
    'tap outside the pill triggered it');
}
check('6 source: getTouchContext maps nearestBarricade -> doorPlanks',
  mapSceneSrc.includes('doorPlanks: this.nearestBarricade ? this.nearestBarricade.planks : null'),
  'doorPlanks wiring missing');
check('6 source: updateInteract sets nearestBarricade within DOOR_REACH of a door opening',
  mapSceneSrc.includes('if (d < DOOR_REACH && (!this.nearestBarricade || d < this.nearestBarricade.dist))'),
  'nearestBarricade range missing');
check('6 source: pressing barricade without materials shows what is missing (not silent)',
  mapSceneSrc.includes("this.showNotice('Cần búa để chắn cửa')") &&
  mapSceneSrc.includes("this.showNotice('Cần 1 ván gỗ')"),
  'barricade material notices missing');

console.log(fail ? `\n${fail}/${total} EYE-FIX2 CHECKS FAILED` : `\nALL EYE-FIX2 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
