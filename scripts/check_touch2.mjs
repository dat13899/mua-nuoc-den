import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// fix-touch-portrait self-check (node, no browser): A6 floating joystick
// + tap-no-longer-attacks + A7 playable portrait.
//
// A6 — joystick NỔI: the base appears where the thumb touches in the
// LEFT half of the screen (joystick zone) and vanishes on release;
// the right half stays camera drag-pan. A quick touch tap on the map
// NO LONGER attacks (gun mis-taps used to fire one round, noise 60m)
// — attack is only via the ĐÁNH button (or J / mouse click).
// activePointers is 5: joystick (1) + pinch (2) + ĐÁNH (1) + one more
// button (1) at the same time. Dead zone stays 0.15, speed stays
// linear with tilt (joystickVector, untouched).
//
// A7 — portrait is PLAYABLE: overlayVisible no longer gates on
// portrait, MapScene no longer gates input on portraitMode, the
// full-screen rotate prompt is replaced by a small dismissible hint
// banner (RotateOverlay hint mode, "Xoay ngang để chơi tốt hơn"),
// HUD stays visible and panels open in portrait (fitPanelRect).
// Creation/Menu KEEP the blocking prompt (their 3-column/menu layout
// genuinely does not fit portrait) — see check_portrait.mjs.
//
// FAILS on master 63694bf (no FloatingJoystick, activePointers 3,
// overlayVisible gates portrait, tap-attack unconditional, block-only
// RotateOverlay). Run: node scripts/check_touch2.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'touch2-bundle.mjs');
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
const approx = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const rotateSrc = existsSync('src/rotateOverlay.ts') ? readFileSync('src/rotateOverlay.ts', 'utf8') : '';
const mainSrc = readFileSync('src/main.ts', 'utf8');
const uiSrc = readFileSync('src/ui.ts', 'utf8');

const {
  FloatingJoystick, joystickZoneContains, joystickVector, touchLayout,
  overlayVisible, JOYSTICK_DEAD_ZONE, rotateHintLayout, ROTATE_HINT,
  VirtualInput, TouchOverlay,
} = M;

// --- the fix exists at all (fails on old code) ------------------------------
check('A6: FloatingJoystick exported from src/touch.ts',
  typeof FloatingJoystick === 'function', typeof FloatingJoystick);
check('A6: joystickZoneContains exported from src/touch.ts',
  typeof joystickZoneContains === 'function', typeof joystickZoneContains);
check('A7: rotateHintLayout exported from src/ui.ts',
  typeof rotateHintLayout === 'function', typeof rotateHintLayout);
check('A7: ROTATE_HINT is the small non-blocking wording',
  ROTATE_HINT === 'Xoay ngang để chơi tốt hơn', ROTATE_HINT);
check('A6: dead zone is still 0.15 (unchanged)',
  JOYSTICK_DEAD_ZONE === 0.15, JOYSTICK_DEAD_ZONE);

// --- A6: floating joystick state machine (pure) -----------------------------
if (typeof FloatingJoystick === 'function' && typeof joystickZoneContains === 'function') {
  const W = 390; const H = 844;
  const L = touchLayout(W, H, 'M', false, false, 0);
  // Zone: left half yes, right half no, HUD/stats rects no.
  check('A6 zone: left half (100,500) is joystick zone at 390x844',
    joystickZoneContains(100, 500, W, H, false) === true, '');
  check('A6 zone: right half (300,500) is NOT joystick zone (camera drag)',
    joystickZoneContains(300, 500, W, H, false) === false, '');
  check('A6 zone: top HUD rect (50,50) is NOT joystick zone',
    joystickZoneContains(50, 50, W, H, false) === false, '');
  check('A6 zone: left-handed mirrors the zone to the right half',
    joystickZoneContains(300, 500, W, H, true) === true &&
    joystickZoneContains(100, 500, W, H, true) === false, '');
  check('A6 zone: landscape 844x390 left half (200,300) is zone, (600,300) is not',
    joystickZoneContains(200, 300, 844, 390, false) === true &&
    joystickZoneContains(600, 300, 844, 390, false) === false, '');

  // Base appears AT the touch point (not the fixed corner home).
  const joy = new FloatingJoystick();
  check('A6 float: tryStart claims a left-half touch',
    joy.tryStart(1, 100, 500, W, H, false, L.joystick.r) === true, '');
  const st = joy.state;
  check('A6 float: base appears AT the touch point (100,500), not the fixed corner',
    st.active && st.baseX === 100 && st.baseY === 500, JSON.stringify(st));
  check('A6 float: base radius is the layout joystick radius',
    st.radius === L.joystick.r, String(st.radius));
  check('A6 float: second finger in the left half is NOT claimed as joystick',
    joy.tryStart(2, 150, 600, W, H, false, L.joystick.r) === false, '');
  check('A6 float: second finger in the right half is NOT claimed either',
    joy.tryStart(2, 300, 500, W, H, false, L.joystick.r) === false, '');
  // Vector: linear with tilt, dead zone 0.15, clamp 1.
  const vHalf = joy.move(1, 100 + L.joystick.r * 0.5, 500);
  check('A6 float: half-tilt right gives vector (0.5, 0)',
    vHalf !== null && approx(vHalf.x, 0.5) && approx(vHalf.y, 0), JSON.stringify(vHalf));
  const vDead = joy.move(1, 100 + L.joystick.r * 0.1, 500);
  check('A6 float: 10% tilt is inside the 0.15 dead zone -> (0,0)',
    vDead !== null && vDead.x === 0 && vDead.y === 0, JSON.stringify(vDead));
  const vFull = joy.move(1, 100 + L.joystick.r * 2, 500);
  check('A6 float: 200% tilt clamps to magnitude 1',
    vFull !== null && approx(Math.hypot(vFull.x, vFull.y), 1), JSON.stringify(vFull));
  check('A6 float: move from the wrong pointer id returns null',
    joy.move(2, 200, 500) === null, '');
  check('A6 float: end with the wrong id does NOT release',
    joy.end(2) === false && joy.state.active === true, '');
  check('A6 float: end releases the joystick (base vanishes)',
    joy.end(1) === true && joy.state.active === false, '');
  check('A6 float: after release a new touch can claim again',
    joy.tryStart(3, 120, 550, W, H, false, L.joystick.r) === true, '');
  joy.reset();
  check('A6 float: reset drops a held joystick',
    joy.state.active === false, '');
  check('A6 float: startAt claims at the touch point without a zone check (home-circle tap)',
    joy.startAt(4, L.joystick.x, L.joystick.y, L.joystick.r) === true &&
    joy.state.baseX === L.joystick.x && joy.state.baseY === L.joystick.y, '');
  check('A6 float: startAt refuses while another joystick is held',
    joy.startAt(5, 100, 500, L.joystick.r) === false, '');
  check('A6 float: joystickVector is unchanged (linear, dead zone 0.15)',
    approx(joystickVector(0.5, 0).x, 0.5) && joystickVector(0.1, 0).x === 0, '');
}

// --- A6: overlay input routing (hollow TouchOverlay, like check_controls) --
if (typeof TouchOverlay === 'function' && typeof FloatingJoystick === 'function') {
  const W = 390; const H = 844;
  const L = touchLayout(W, H, 'M', false, false, 0);
  const buildHits = (Lx, driving) => {
    const hits = [
      { kind: 'circle', x: Lx.joystick.x, y: Lx.joystick.y, r: Lx.joystick.r + 8, joystick: true },
      { kind: 'circle', x: Lx.run.x, y: Lx.run.y, r: Lx.run.r, action: 'run' },
      { kind: 'circle', x: Lx.attack.x, y: Lx.attack.y, r: Lx.attack.r, action: driving ? 'exitCar' : 'attack' },
      { kind: 'circle', x: Lx.interact.x, y: Lx.interact.y, r: Lx.interact.r, action: driving ? 'horn' : 'interact' },
    ];
    for (const b of [...Lx.quickRow, ...Lx.panelRow]) hits.push({ kind: 'circle', x: b.x, y: b.y, r: b.r, action: b.action });
    return hits;
  };
  const idleCtx = {
    driving: false, paused: false, gameOver: false, sleeping: false,
    panelOpen: false, placing: false, sneaking: false,
    interactKind: null, interactLabel: null, doorPlanks: null, doorMetal: null,
    canDigPlot: false, canDigWorms: false, canDismantle: false,
    nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
    portrait: true,
  };
  const makeHollow = () => {
    const v = new VirtualInput();
    const o = Object.create(TouchOverlay.prototype);
    o.p = {
      vinput: v,
      settings: () => ({ mode: 'on', size: 'M', leftHanded: false }),
      getContext: () => idleCtx,
      hasTouch: () => true,
      toWorld: (sx, sy) => ({ x: sx, y: sy }),
      worldScale: () => 1,
      safeInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
    o.hits = buildHits(L, false);
    o.lastLayout = L;
    o.lastActions = [];
    o.lastCtx = idleCtx;
    o.visible = true;
    o.container = { setVisible() {} };
    o.joyPointerId = -1;
    o.floating = new FloatingJoystick();
    o.activePresses = new Map();
    o.lastW = W;
    o.lastH = H;
    o.rowBtns = [];
    return { o, v };
  };
  {
    const { o, v } = makeHollow();
    // (60,400): vùng trống nửa trái (không trúng hàng panel y=504 /
    // hàng nhanh y=578 / joystick nhà (78,766)) — xem touchLayout.
    check('A6 overlay: left-half touch starts the floating joystick (claimed)',
      o.handlePointerDown({ id: 1, x: 60, y: 400 }) === true, '');
    check('A6 overlay: joystick is active with zero vector right after touch-down',
      v.joystickActive === true && v.joystickVector().x === 0 && v.joystickVector().y === 0, '');
    // Drag the thumb half a radius right -> move (0.5, 0). Drive the
    // real private path (the scene pointermove handler calls it).
    o.updateJoystickFromPointer({ id: 1, x: 60 + L.joystick.r * 0.5, y: 400 });
    check('A6 overlay: dragging the floating joystick gives (0.5, 0)',
      approx(v.joystickVector().x, 0.5) && approx(v.joystickVector().y, 0), JSON.stringify(v.joystickVector()));
    // (200,650): vùng trống nửa trái (không trúng nút nào) — ngón thứ
    // 2 không được bắt làm joystick, rơi xuống drag/pinch.
    check('A6 overlay: second left-half finger is NOT claimed (falls to drag/pinch)',
      o.handlePointerDown({ id: 2, x: 200, y: 650 }) === false, '');
    check('A6 overlay: right-half touch is NOT claimed (camera drag)',
      o.handlePointerDown({ id: 3, x: 300, y: 500 }) === false, '');
    o.handlePointerUp({ id: 1, x: 92, y: 400 });
    check('A6 overlay: releasing the joystick zeroes the vector + deactivates',
      v.joystickActive === false && v.joystickVector().x === 0 && v.joystickVector().y === 0, '');
  }
  {
    const { o, v } = makeHollow();
    check('A6 overlay: tap on ĐÁNH still presses attack (J held)',
      o.handlePointerDown({ id: 1, x: L.attack.x, y: L.attack.y }) === true && v.isHeld('J') === true, '');
    o.handlePointerUp({ id: 1, x: L.attack.x, y: L.attack.y });
    check('A6 overlay: releasing ĐÁNH releases J',
      v.isHeld('J') === false, '');
  }
}

// --- A6: activePointers + tap-no-longer-attacks ------------------------------
{
  const m = mainSrc.match(/activePointers:\s*(\d+)/);
  check('A6: activePointers is 5 in src/main.ts (joystick + pinch 2 + ĐÁNH + 1)',
    m !== null && Number(m[1]) === 5, m ? m[1] : 'no match');
  check('A6: activePointers comment documents the 5-pointer budget',
    mainSrc.includes('joystick nổi (1) + pinch zoom (2)') && mainSrc.includes('ĐÁNH (1)'), 'comment missing');
}
check('A6: MapScene endDrag only attacks for non-touch pointers (mouse keeps click-attack)',
  mapSceneSrc.includes('!pointer.wasTouch') && mapSceneSrc.includes('this.pointerDownButton && !pointer.wasTouch'),
  'no wasTouch gate in endDrag');
check('A6: MapScene has no other unconditional tap-attack in endDrag',
  !/if \(this\.pointerDownButton && this\.time\.now - this\.pointerDownAt < 350\)/.test(mapSceneSrc),
  'old unconditional tap-attack still present');

// --- A7: portrait layout is playable ----------------------------------------
for (const [W, H, size] of [[390, 844, 'M'], [390, 844, 'S'], [390, 844, 'L'], [360, 740, 'M']]) {
  const L = touchLayout(W, H, size, false, false, 6);
  check(`A7 layout ${W}x${H} ${size}: portrait flag set`,
    L.portrait === true, String(L.portrait));
  check(`A7 layout ${W}x${H} ${size}: joystick bottom-left + attack bottom-right`,
    L.joystick.x < W / 2 && L.attack.x > W / 2 &&
    L.joystick.y > H - 200 && L.attack.y > H - 200,
    `joy=(${L.joystick.x},${L.joystick.y}) atk=(${L.attack.x},${L.attack.y})`);
  check(`A7 layout ${W}x${H} ${size}: all 5 panel + 4 quick buttons present`,
    L.panelRow.length === 5 && L.quickRow.length === 4,
    `panel=${L.panelRow.length} quick=${L.quickRow.length}`);
  check(`A7 layout ${W}x${H} ${size}: every button inside the viewport`,
    [L.joystick, L.run, L.attack, L.interact, ...L.quickRow, ...L.panelRow].every(
      (c) => c.x - c.r >= -0.5 && c.x + c.r <= W + 0.5 && c.y - c.r >= -0.5 && c.y + c.r <= H + 0.5),
    '');
  check(`A7 layout ${W}x${H} ${size}: joystick does not overlap attack`,
    Math.hypot(L.joystick.x - L.attack.x, L.joystick.y - L.attack.y) >= L.joystick.r + L.attack.r + 4,
    '');
}
{
  const L = touchLayout(390, 844, 'M', false, true, 0);
  check('A7 layout portrait driving: headlights + refuel present',
    L.headlights !== null && L.refuel !== null, '');
}

// --- A7: overlay visible in portrait -----------------------------------------
{
  const settings = { mode: 'on', size: 'M', leftHanded: false };
  const baseCtx = {
    driving: false, paused: false, gameOver: false, sleeping: false,
    panelOpen: false, placing: false, sneaking: false,
    interactKind: null, interactLabel: null, doorPlanks: null, doorMetal: null,
    canDigPlot: false, canDigWorms: false, canDismantle: false,
    nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
    portrait: true,
  };
  check('A7: overlayVisible is TRUE in portrait with touch on (no longer blocked)',
    overlayVisible(settings, true, baseCtx) === true,
    String(overlayVisible(settings, true, baseCtx)));
  check('A7: overlayVisible still hidden when paused in portrait',
    overlayVisible(settings, true, { ...baseCtx, paused: true }) === false, '');
  check('A7: overlayVisible still hidden when a panel is open in portrait',
    overlayVisible(settings, true, { ...baseCtx, panelOpen: true }) === false, '');
  check('A7: overlayVisible source has no portrait gate left',
    !touchSrc.includes('&& !ctx.portrait'), 'gate still present');
}

// --- A7: small hint banner layout (pure) --------------------------------------
if (typeof rotateHintLayout === 'function') {
  for (const [W, H] of [[390, 844], [360, 740]]) {
    const L = rotateHintLayout(W, H);
    check(`A7 hint ${W}x${H}: visible in portrait`,
      L.visible === true, String(L.visible));
    check(`A7 hint ${W}x${H}: banner inside the screen with margin`,
      L.banner.cx - L.banner.w / 2 >= 8 && L.banner.cx + L.banner.w / 2 <= W - 8 &&
      L.banner.cy - L.banner.h / 2 >= 0 && L.banner.cy + L.banner.h / 2 <= H,
      JSON.stringify(L.banner));
    check(`A7 hint ${W}x${H}: banner is a small top strip (<= 40px tall, top edge)`,
      L.banner.h <= 40 && L.banner.cy - L.banner.h / 2 < 60, JSON.stringify(L.banner));
    check(`A7 hint ${W}x${H}: close button inside the banner`,
      L.close.cx - L.close.r >= L.banner.cx - L.banner.w / 2 &&
      L.close.cx + L.close.r <= L.banner.cx + L.banner.w / 2 &&
      Math.abs(L.close.cy - L.banner.cy) <= 1, JSON.stringify(L.close));
  }
  for (const [W, H] of [[1920, 1000], [844, 390]]) {
    check(`A7 hint ${W}x${H}: hidden in landscape`,
      rotateHintLayout(W, H).visible === false, String(rotateHintLayout(W, H).visible));
  }
  check('A7 hint: top safe-area inset pushes the banner down',
    rotateHintLayout(390, 844, 24).banner.cy > rotateHintLayout(390, 844, 0).banner.cy, '');
}

// --- A7: wiring in source ------------------------------------------------------
check('A7 wiring: RotateOverlay has a hint mode (banner + dismiss, no blocking dim)',
  rotateSrc.includes("mode: RotateMode = 'block'") &&
  rotateSrc.includes('updateHint') &&
  rotateSrc.includes('hintDismissed') &&
  rotateSrc.includes('ROTATE_HINT'),
  'no hint mode in rotateOverlay.ts');
check('A7 wiring: hint mode disables the interactive dim (taps pass through)',
  rotateSrc.includes('this.dim.disableInteractive()'), 'dim still interactive in hint mode');
check('A7 wiring: MapScene creates the overlay in hint mode',
  mapSceneSrc.includes("new RotateOverlay(this, 5000, 'hint')"), 'not hint mode');
check('A7 wiring: MapScene drives the hint banner (updateHint + rotateHintLayout)',
  mapSceneSrc.includes('this.rotateOverlay?.updateHint(') &&
  mapSceneSrc.includes('rotateHintLayout(W, H,'),
  'no updateHint wiring');
check('A7 wiring: MapScene does NOT gate scene input on portrait any more',
  !mapSceneSrc.includes('if (this.portraitMode) return;') &&
  !mapSceneSrc.includes('if (this.portraitMode) return false;'),
  'portrait input gate still present');
check('A7 wiring: MapScene HUD stays visible in portrait',
  mapSceneSrc.includes('this.hud.setVisible(true)'), 'HUD still hidden in portrait');
check('A7 wiring: MapScene no longer force-hides panels in portrait',
  !mapSceneSrc.includes('p?.setVisible(!portrait)'), 'panels still hidden in portrait');
check('A7 wiring: TouchOverlay draws the joystick base only while held (floating)',
  touchSrc.includes('joySt.active') && touchSrc.includes('this.joyBase?.setVisible(joySt.active)'),
  'fixed base still drawn');
check('A7 wiring: TouchOverlay resets the floating joystick on resize/rotation',
  touchSrc.includes('W !== this.lastW || H !== this.lastH') &&
  touchSrc.includes('this.floating.reset()'),
  'no rotation reset');
check('A7 wiring: TouchOverlay claims left-half touches for the floating joystick',
  touchSrc.includes('startFloatingJoystick') && touchSrc.includes('this.floating.tryStart('),
  'no floating claim in handlePointerDown');

unlinkSync(out);
console.log(fail === 0 ? `\nTOUCH2 CHECKS PASSED` : `\nTOUCH2 CHECKS FAILED (${fail} failures)`);
process.exit(fail === 0 ? 0 : 1);
