// Mobile touch-controls self-check (node, no browser): bundles src/touch.ts
// (pure — no Phaser runtime) via check-entry.ts and asserts the settings
// round-trip, VirtualInput edge/consume semantics, joystick vectors,
// button -> PC-key mapping against the real MapScene key handling,
// contextual-button visibility, short interact labels, layout bounds at
// phone landscape / portrait / desktop x 3 button sizes, pinch zoom, the
// camera-transform math the overlay + HUD anchor rely on, and source
// wiring in MapScene / MenuScene / main.ts / index.html.
// Run: node scripts/check_mobile.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = '/tmp/mobile-bundle.mjs';
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(out);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  VirtualInput, joystickVector, EDGE_PRESS_TTL_MS, JOYSTICK_DEAD_ZONE,
  TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL, TOUCH_ACTION_HELD,
  TOUCH_STATS_INFO_INDEXES, touchStatsPanelHeight,
  MAX_PLANKS_PER_DOOR, contextButtons, shortInteractLabel,
  touchLayout, pinchZoom,
  loadTouchSettings, saveTouchSettings, shouldShowTouchControls,
  DEFAULT_TOUCH_SETTINGS, TOUCH_STORAGE_KEY,
} = M;

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menuSceneSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const mainSrc = readFileSync('src/main.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const checkEntrySrc = readFileSync('scripts/check-entry.ts', 'utf8');

// --- settings ---------------------------------------------------------------
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
check('touch defaults: mode auto, size M, right-handed',
  DEFAULT_TOUCH_SETTINGS.mode === 'auto' && DEFAULT_TOUCH_SETTINGS.size === 'M' &&
  DEFAULT_TOUCH_SETTINGS.leftHanded === false,
  JSON.stringify(DEFAULT_TOUCH_SETTINGS));
check('touch storage key is versioned',
  TOUCH_STORAGE_KEY === 'zomboid-hanoi-touch-v1', TOUCH_STORAGE_KEY);
store.clear();
check('load with no save returns defaults',
  JSON.stringify(loadTouchSettings()) === JSON.stringify(DEFAULT_TOUCH_SETTINGS),
  JSON.stringify(loadTouchSettings()));
saveTouchSettings({ mode: 'on', size: 'L', leftHanded: true });
check('settings round-trip (on / L / left-handed)',
  JSON.stringify(loadTouchSettings()) === JSON.stringify({ mode: 'on', size: 'L', leftHanded: true }),
  JSON.stringify(loadTouchSettings()));
store.set(TOUCH_STORAGE_KEY, 'not-json{{{');
check('corrupt settings JSON falls back to defaults',
  JSON.stringify(loadTouchSettings()) === JSON.stringify(DEFAULT_TOUCH_SETTINGS),
  JSON.stringify(loadTouchSettings()));
store.set(TOUCH_STORAGE_KEY, JSON.stringify({ mode: 'banana', size: 'XL', leftHanded: 'yes' }));
check('invalid settings values fall back to defaults',
  JSON.stringify(loadTouchSettings()) === JSON.stringify(DEFAULT_TOUCH_SETTINGS),
  JSON.stringify(loadTouchSettings()));
check('shouldShow: on forces on, off forces off, auto follows device',
  shouldShowTouchControls({ mode: 'on', size: 'M', leftHanded: false }, false) === true &&
  shouldShowTouchControls({ mode: 'off', size: 'M', leftHanded: false }, true) === false &&
  shouldShowTouchControls({ mode: 'auto', size: 'M', leftHanded: false }, true) === true &&
  shouldShowTouchControls({ mode: 'auto', size: 'M', leftHanded: false }, false) === false,
  'see fn');

// --- VirtualInput -----------------------------------------------------------
const vi = new VirtualInput();
check('run toggle defaults off', vi.runToggle === false, String(vi.runToggle));
check('held: press -> held, release -> not held',
  (() => { vi.pressKey('J'); const a = vi.isHeld('J'); vi.releaseKey('J'); return a && !vi.isHeld('J'); })(),
  'see fn');
check('justPressed: true once then consumed (same press)',
  (() => {
    const v = new VirtualInput();
    v.pressKey('E');
    const first = v.justPressed('E');
    const second = v.justPressed('E');
    return first && !second;
  })(),
  'see fn');
check(`justPressed expires after ${EDGE_PRESS_TTL_MS}ms if nobody reads it`,
  (() => {
    const v = new VirtualInput();
    v.pressKey('E');
    // simulate reading 600ms after the press (explicit clock)
    return v.justPressed('E', performance.now() + EDGE_PRESS_TTL_MS + 100) === false;
  })(),
  'see fn');
check('justPressed with an explicit now inside TTL still fires',
  (() => {
    const v = new VirtualInput();
    v.pressKey('E');
    return v.justPressed('E', 100) === true;
  })(),
  'see fn');
check('anyJustPressed sees an unread edge press, then goes quiet after consume',
  (() => {
    const v = new VirtualInput();
    v.pressKey('B');
    const a = v.anyJustPressed();
    v.justPressed('B');
    const b = v.anyJustPressed();
    return a && !b;
  })(),
  'see fn');
check('re-pressing after release re-arms the edge',
  (() => {
    const v = new VirtualInput();
    v.pressKey('E'); v.justPressed('E'); v.releaseKey('E');
    v.pressKey('E');
    return v.justPressed('E') === true;
  })(),
  'see fn');

// --- joystick vectors -------------------------------------------------------
check('joystick dead zone: small tilt reads as no movement',
  (() => { const v = joystickVector(0.1, 0.05); return v.x === 0 && v.y === 0; })(),
  JSON.stringify(joystickVector(0.1, 0.05)));
check('joystick dead zone constant is 0.15',
  JOYSTICK_DEAD_ZONE === 0.15, String(JOYSTICK_DEAD_ZONE));
const dirs = [
  [[1, 0], [1, 0]], [[-1, 0], [-1, 0]], [[0, 1], [0, 1]], [[0, -1], [0, -1]],
  [[1, 1], [Math.SQRT1_2, Math.SQRT1_2]], [[-1, 1], [-Math.SQRT1_2, Math.SQRT1_2]],
  [[1, -1], [Math.SQRT1_2, -Math.SQRT1_2]], [[-1, -1], [-Math.SQRT1_2, -Math.SQRT1_2]],
];
let dirsOk = true;
for (const [[ix, iy], [ex, ey]] of dirs) {
  const v = joystickVector(ix, iy);
  if (!approx(v.x, ex, 1e-6) || !approx(v.y, ey, 1e-6)) dirsOk = false;
}
check('joystick gives all 8 directions (diagonals normalized to 1)',
  dirsOk, 'see dirs');
check('joystick clamps over-tilt to magnitude 1',
  (() => { const v = joystickVector(2, 0); return approx(v.x, 1) && v.y === 0; })(),
  JSON.stringify(joystickVector(2, 0)));
check('joystick keeps analog magnitude (half tilt = half speed)',
  (() => { const v = joystickVector(0, -0.5); return approx(v.y, -0.5) && v.x === 0; })(),
  JSON.stringify(joystickVector(0, -0.5)));
check('VirtualInput joystick: set + read back through the same dead-zone/clamp',
  (() => {
    const v = new VirtualInput();
    v.setJoystick(1, 1, true);
    const r = v.joystickVector();
    return v.joystickActive && approx(r.x, Math.SQRT1_2, 1e-6) && approx(r.y, Math.SQRT1_2, 1e-6);
  })(),
  'see fn');

// --- button -> PC key mapping -----------------------------------------------
// Keys registered in MapScene.create(): 'W,A,S,D,UP,DOWN,LEFT,RIGHT,ZERO,
// SHIFT,J,ONE,TWO,E,I,TAB,ESC,U,Q,X,ENTER,C,B,N,F,G,V,H,K,R,P,T,Y,L,M,F9'
const keysMatch = mapSceneSrc.match(/addKeys\(\s*'([^']+)'/);
const registeredKeys = keysMatch ? keysMatch[1].split(',') : [];
const EXPECTED_MAP = {
  attack: 'J', interact: 'E', run: 'SHIFT',
  eat: 'ONE', drink: 'TWO', weapon: 'Q', sneak: 'M',
  inventory: 'I', health: 'H', skills: 'K', craft: 'C', pause: 'ESC',
  barricade: 'B', unbarricade: 'N', digPlot: 'G', digWorms: 'V', dismantle: 'F',
  trunk: 'T', repair: 'R', hotwire: 'L', siphon: 'F',
  headlights: 'L', horn: 'Q', exitCar: 'E', refuel: 'F',
  place: 'ENTER', cancelPlace: 'ESC',
};
check('mapping table has every touch action (27 actions)',
  Object.keys(TOUCH_ACTION_KEY).length === 27, String(Object.keys(TOUCH_ACTION_KEY).length));
let mapOk = true;
let mapBad = '';
for (const [action, key] of Object.entries(EXPECTED_MAP)) {
  if (TOUCH_ACTION_KEY[action] !== key) { mapOk = false; mapBad = `${action}: ${TOUCH_ACTION_KEY[action]} != ${key}`; }
}
check('mapping table matches the PC bindings read from MapScene code',
  mapOk, mapBad);
let keysOk = true;
let keysBad = '';
for (const [action, key] of Object.entries(TOUCH_ACTION_KEY)) {
  if (!registeredKeys.includes(key)) { keysOk = false; keysBad = `${action} -> ${key} not registered`; }
}
check('every mapped PC key is registered in MapScene.addKeys',
  keysOk, keysBad);
// The game must actually READ each mapped key through the shared helpers
// (keyDown = held, keyJustDown = edge) — otherwise the button would be dead.
let readOk = true;
let readBad = '';
for (const key of new Set(Object.values(TOUCH_ACTION_KEY))) {
  const read = mapSceneSrc.includes(`keyJustDown('${key}')`) || mapSceneSrc.includes(`keyDown('${key}')`);
  if (!read) { readOk = false; readBad = key; }
}
check('every mapped PC key is read via keyDown/keyJustDown in MapScene',
  readOk, readBad);
check('craft key is C (confirmed from MapScene handleUseKeys, not a guess)',
  mapSceneSrc.includes("keyJustDown('C')"), 'no C read');
check('attack is held-read (J) and horn is edge-read (Q) in the car keys',
  mapSceneSrc.includes("keyDown('J')") && mapSceneSrc.includes("keyJustDown('Q')"),
  'see src');
check('TOUCH_ACTION_HELD agrees: attack held, horn edge',
  TOUCH_ACTION_HELD.attack === true && TOUCH_ACTION_HELD.horn === false,
  JSON.stringify({ attack: TOUCH_ACTION_HELD.attack, horn: TOUCH_ACTION_HELD.horn }));
check('every action has a short Vietnamese label',
  Object.keys(TOUCH_ACTION_KEY).every((a) => typeof TOUCH_ACTION_LABEL[a] === 'string' && TOUCH_ACTION_LABEL[a].length > 0),
  'see labels');
check('no raw Phaser JustDown(this.keys.X) left in MapScene (refactor complete)',
  !/Phaser\.Input\.Keyboard\.JustDown\(this\.keys\./.test(mapSceneSrc),
  'raw JustDown remains');
check('no raw this.keys.X.isDown / k.X.isDown left in MapScene',
  !/this\.keys\.[A-Z0-9]+\.isDown/.test(mapSceneSrc) && !/k\.[A-Z]+\.isDown/.test(mapSceneSrc),
  'raw isDown remains');

// --- contextual buttons -----------------------------------------------------
const baseCtx = {
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false,
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
check('context: nothing nearby -> no pills',
  eq(contextButtons(baseCtx), []), JSON.stringify(contextButtons(baseCtx)));
check('context: driving hides all pills (driving cluster takes over)',
  eq(contextButtons({ ...baseCtx, driving: true, nearCar: true, canDigPlot: true }), []),
  'see fn');
check('context: placing shows only place + cancel',
  eq(contextButtons({ ...baseCtx, placing: true, nearCar: true }), ['place', 'cancelPlace']),
  JSON.stringify(contextButtons({ ...baseCtx, placing: true })));
check('context: any panel open hides pills',
  eq(contextButtons({ ...baseCtx, panelOpen: true, nearCar: true }), []), 'see fn');
check('context: paused / game over / sleeping hide pills',
  eq(contextButtons({ ...baseCtx, paused: true, nearCar: true }), []) &&
  eq(contextButtons({ ...baseCtx, gameOver: true, nearCar: true }), []) &&
  eq(contextButtons({ ...baseCtx, sleeping: true, nearCar: true }), []),
  'see fn');
check('context: door with 0 planks -> barricade only',
  eq(contextButtons({ ...baseCtx, doorPlanks: 0 }), ['barricade']),
  JSON.stringify(contextButtons({ ...baseCtx, doorPlanks: 0 })));
check('context: door with 2 planks -> barricade + unbarricade',
  eq(contextButtons({ ...baseCtx, doorPlanks: 2 }), ['barricade', 'unbarricade']),
  JSON.stringify(contextButtons({ ...baseCtx, doorPlanks: 2 })));
check(`context: door with ${MAX_PLANKS_PER_DOOR} planks -> unbarricade only (maxed)`,
  MAX_PLANKS_PER_DOOR === 4 &&
  eq(contextButtons({ ...baseCtx, doorPlanks: 4 }), ['unbarricade']),
  JSON.stringify(contextButtons({ ...baseCtx, doorPlanks: 4 })));
check('context: near car -> trunk + repair + siphon (no hotwire when unlocked/has key)',
  eq(contextButtons({ ...baseCtx, nearCar: true }), ['trunk', 'repair', 'siphon']),
  JSON.stringify(contextButtons({ ...baseCtx, nearCar: true })));
check('context: near locked car without key -> + hotwire',
  eq(contextButtons({ ...baseCtx, nearCar: true, nearCarLockedNoKey: true }),
    ['trunk', 'repair', 'hotwire', 'siphon']),
  JSON.stringify(contextButtons({ ...baseCtx, nearCar: true, nearCarLockedNoKey: true })));
check('context: grass + tools -> dig plot + dig worms',
  eq(contextButtons({ ...baseCtx, canDigPlot: true, canDigWorms: true }), ['digPlot', 'digWorms']),
  'see fn');
check('context: dismantlable furniture -> dismantle',
  eq(contextButtons({ ...baseCtx, canDismantle: true }), ['dismantle']),
  'see fn');
check('context: full combo keeps door -> car -> ground order',
  eq(contextButtons({
    ...baseCtx, doorPlanks: 1, canDismantle: true,
    nearCar: true, nearCarLockedNoKey: true, canDigPlot: true, canDigWorms: true,
  }), ['barricade', 'unbarricade', 'dismantle', 'trunk', 'repair', 'hotwire', 'siphon', 'digPlot', 'digWorms']),
  JSON.stringify(contextButtons({
    ...baseCtx, doorPlanks: 1, canDismantle: true,
    nearCar: true, nearCarLockedNoKey: true, canDigPlot: true, canDigWorms: true,
  })));

// --- short interact labels --------------------------------------------------
const labelCases = [
  [null, null, 'TƯƠNG TÁC'],
  ['door', 'Mở cửa', 'Mở cửa'],
  ['door', 'Đóng cửa', 'Đóng cửa'],
  ['door', 'Cửa đã chắn (2 ván — N: gỡ)', 'Cửa chắn'],
  ['door', 'Cửa đã hỏng', 'Cửa hỏng'],
  ['container', 'Lục tủ lạnh', 'Lục đồ'],
  ['bed', 'Ngủ (đến 7:00)', 'Ngủ'],
  ['stove', 'Nấu ăn', 'Nấu ăn'],
  ['sink', 'Uống nước (vòi)', 'Uống nước'],
  ['sink', 'Vòi nước đã cạn', 'Vòi cạn'],
  ['tv', 'Xem TV', 'Xem TV'],
  ['crate', 'Mở thùng gỗ', 'Mở thùng'],
  ['collector', 'Lấy nước mưa (chai)', 'Lấy nước'],
  ['generator', 'Máy phát điện', 'Máy phát'],
  ['car', 'Lên xe (sedan)', 'Lên xe'],
  ['car', 'Xe đã khóa — cần chìa', 'Xe khóa'],
  ['car', 'Xe đã hỏng hoàn toàn', 'Xe hỏng'],
  ['pump', 'Lấy xăng', 'Lấy xăng'],
  ['plot', 'Luống (bắp cải)', 'Luống'],
  ['ground', 'Nhặt Đồ hộp', 'Nhặt đồ'],
  ['fill', 'Đổ đầy bình tưới (hồ)', 'Đổ đầy bình'],
  ['fish', 'Câu cá', 'Câu cá'],
  ['forage', 'Hái lượm (cỏ dại)', 'Hái lượm'],
  ['unknown-kind', '???', 'TƯƠNG TÁC'],
];
let labelsOk = true;
let labelsBad = '';
for (const [kind, label, expected] of labelCases) {
  const got = shortInteractLabel(kind, label);
  if (got !== expected) { labelsOk = false; labelsBad = `${kind}/${label}: ${got} != ${expected}`; }
}
check('short interact labels for all 16 interactable kinds + states',
  labelsOk, labelsBad);

// --- layout -----------------------------------------------------------------
// Stats gọn khi bật touch: 3 dòng info (túi kg [3], zombie còn [5],
// vết thương [7]) — chỉ số phải khớp mảng info[] trong updateHud().
check('compact stats uses info indexes [3, 5, 7] (bag / zombies left / wounds)',
  eq(TOUCH_STATS_INFO_INDEXES, [3, 5, 7]), JSON.stringify(TOUCH_STATS_INFO_INDEXES));
check('compact stats panel height is 196px (12 + 4*26 + 8 + 3*20 + 12)',
  touchStatsPanelHeight() === 196, String(touchStatsPanelHeight()));

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function layoutOk(W, H, size, leftHanded, driving, ctxCount) {
  const L = touchLayout(W, H, size, leftHanded, driving, ctxCount);
  const problems = [];
  const inBounds = (x, y, r = 0) => x - r >= -0.5 && x + r <= W + 0.5 && y - r >= -0.5 && y + r <= H + 0.5;
  for (const [name, c] of [
    ['joystick', L.joystick], ['run', L.run], ['attack', L.attack], ['interact', L.interact],
  ]) {
    if (!inBounds(c.x, c.y, c.r)) problems.push(`${name} out of bounds`);
  }
  if (L.headlights && !inBounds(L.headlights.x, L.headlights.y, L.headlights.r)) problems.push('headlights oob');
  if (L.refuel && !inBounds(L.refuel.x, L.refuel.y, L.refuel.r)) problems.push('refuel oob');
  for (const b of [...L.quickRow, ...L.panelRow]) {
    if (!inBounds(b.x, b.y, b.r)) problems.push(`${b.action} oob`);
  }
  for (const p of L.contextPills) {
    if (p.x < -0.5 || p.x + p.w > W + 0.5 || p.y < -0.5 || p.y + p.h > H + 0.5) problems.push('pill oob');
  }
  // joystick must not overlap the action cluster
  if (dist(L.joystick, L.attack) < L.joystick.r + L.attack.r + 8) problems.push('joystick overlaps attack');
  if (dist(L.joystick, L.interact) < L.joystick.r + L.interact.r + 8) problems.push('joystick overlaps interact');
  // bottom rows must not overlap joystick / cluster
  for (const b of [...L.quickRow, ...L.panelRow]) {
    if (dist(b, L.joystick) < b.r + L.joystick.r + 4) problems.push(`${b.action} overlaps joystick`);
    if (dist(b, L.attack) < b.r + L.attack.r + 4) problems.push(`${b.action} overlaps attack`);
    if (dist(b, L.interact) < b.r + L.interact.r + 4) problems.push(`${b.action} overlaps interact`);
  }
  // pills sit above the panel row in landscape / below the portrait
  // column — either way they must not cover any row button (circle-rect).
  for (const p of L.contextPills) {
    for (const b of [...L.quickRow, ...L.panelRow]) {
      const cx = Math.max(p.x, Math.min(b.x, p.x + p.w));
      const cy = Math.max(p.y, Math.min(b.y, p.y + p.h));
      if (Math.hypot(b.x - cx, b.y - cy) < b.r) problems.push('pill overlaps row button');
    }
  }
  // portrait: rotate hint present + column on the right below the stats panel
  if (H > W) {
    if (!L.rotateHint) problems.push('no rotate hint in portrait');
    if (L.rotateHint && (L.rotateHint.x < 0 || L.rotateHint.x > W)) problems.push('rotate hint oob');
  } else if (L.rotateHint) {
    problems.push('rotate hint shown in landscape');
  }
  if (driving !== !!(L.headlights && L.refuel)) problems.push('driving small buttons mismatch');
  if (L.portrait !== (H > W)) problems.push('portrait flag wrong');
  return problems;
}
const viewports = [
  [844, 390, 'phone landscape'], [390, 844, 'phone portrait'], [1396, 881, 'desktop'],
];
for (const [W, H, name] of viewports) {
  for (const size of ['S', 'M', 'L']) {
    for (const lh of [false, true]) {
      for (const driving of [false, true]) {
        for (const ctxCount of [0, 6]) {
          const problems = layoutOk(W, H, size, lh, driving, ctxCount);
          check(`layout ${name} ${W}x${H} size ${size} ${lh ? 'left' : 'right'}-handed ${driving ? 'driving' : 'on foot'} ctx ${ctxCount}: in bounds, no overlap`,
            problems.length === 0, problems.join('; '));
        }
      }
    }
  }
}
check('left-handed mirrors the joystick (x mirrors across the centre)',
  (() => {
    const a = touchLayout(844, 390, 'M', false, false, 0);
    const b = touchLayout(844, 390, 'M', true, false, 0);
    return approx(a.joystick.x + b.joystick.x, 844) && approx(a.attack.x + b.attack.x, 844);
  })(),
  'see fn');
check('statsBottom used by the portrait column is 206 (10 + 196)',
  touchLayout(390, 844, 'M', false, false, 0).statsBottom === 206,
  String(touchLayout(390, 844, 'M', false, false, 0).statsBottom));

// --- pinch zoom --------------------------------------------------------------
check('pinch zoom follows the finger-distance ratio',
  approx(pinchZoom(100, 200, 0.75), 1.5), String(pinchZoom(100, 200, 0.75)));
check('pinch zoom clamps to 0.4–2.5 like the mouse wheel',
  approx(pinchZoom(200, 100, 0.75), 0.4) && approx(pinchZoom(100, 400, 1.5), 2.5),
  [pinchZoom(200, 100, 0.75), pinchZoom(100, 400, 1.5)].join('/'));
check('pinch zoom ignores a zero/negative previous distance',
  pinchZoom(0, 100, 0.75) === 0.75 && pinchZoom(-5, 100, 0.75) === 0.75,
  'see fn');

// --- camera transform (screen <-> world for scrollFactor(0) UI) -------------
// Render: screen = zoom*(P - center) + center (scroll ignored for sf=0).
// Correct UI position: P = center + (S - center)/zoom.
// getWorldPoint(S) = P + scroll — right for WORLD objects, WRONG for sf=0 UI
// (it would render at S + zoom*scroll). The overlay + HUD anchor use the
// scroll-free formula (MapScene.screenToUiPoint).
const renderScreen = (P, z, W, H) => z * (P - W / 2) + W / 2;
const screenToUi = (S, z, W, H) => (S - W / 2) / z + W / 2;
const getWorldPoint = (S, z, scroll, W) => (S - W / 2) / z + W / 2 + scroll;
let xfOk = true;
let xfBad = '';
for (const z of [0.65, 0.75, 1.0, 2.5]) {
  for (const [W, H] of [[1920, 1000], [844, 390], [390, 844]]) {
    for (const S of [10, W - 10, W / 2]) {
      for (const scroll of [0, 700, -1234]) {
        const P = screenToUi(S, z, W, H);
        if (!approx(renderScreen(P, z, W, H), S, 1e-6)) { xfOk = false; xfBad = `z=${z} S=${S} scroll=${scroll}`; }
        // getWorldPoint alone does NOT round-trip for sf=0 UI (scroll leaks in)
        const wrong = getWorldPoint(S, z, scroll, W);
        if (scroll !== 0 && approx(renderScreen(wrong, z, W, H), S, 1e-6)) { xfOk = false; xfBad = `getWorldPoint round-trips?! z=${z}`; }
      }
    }
  }
}
check('screenToUi round-trips to the exact screen corner at zoom 0.65/0.75/1.0/2.5 (any scroll)',
  xfOk, xfBad);
check('screenToUi(10,10) at zoom 0.75 on 1920x1000 is NOT the naive (10,10) (drift the HUD had)',
  (() => {
    const P = screenToUi(10, 0.75, 1920, 1000);
    // (10-960)/0.75 + 960 = -306.67: the world pos sits left of the
    // viewport centre because zoom scales about the centre.
    return approx(P, -306.6667, 1e-3) && P !== 10;
  })(),
  String(screenToUi(10, 0.75, 1920, 1000)));

// --- source wiring ------------------------------------------------------------
check('touch.ts is type-only Phaser (no runtime import to bundle into checks)',
  touchSrc.includes('import type Phaser') && !/^import Phaser from 'phaser'/m.test(touchSrc),
  'runtime Phaser import?');
check('check-entry.ts re-exports touch.ts',
  checkEntrySrc.includes("export * from '../src/touch'"), 'missing export');
check('main.ts enables 3 simultaneous pointers (joystick + button + pinch)',
  mainSrc.includes('activePointers: 3'), 'no activePointers');
check('index.html locks viewport scaling and disables touch scrolling',
  indexHtml.includes('maximum-scale=1') && indexHtml.includes('user-scalable=no') &&
  indexHtml.includes('touch-action: none'),
  'viewport/touch-action missing');
check('MapScene creates the TouchOverlay and updates it every frame',
  mapSceneSrc.includes('new TouchOverlay(this') && mapSceneSrc.includes('touchOverlay?.update()'),
  'no overlay wiring');
check('MapScene guards pointerdown with overlay hitTest + pill action',
  mapSceneSrc.includes('touchOverlay.hitTest(pointer.x, pointer.y)') &&
  mapSceneSrc.includes('touchOverlay.hitPillAction(pointer.x, pointer.y)'),
  'no hitTest guard');
check('MapScene tracks a second finger for pinch zoom',
  mapSceneSrc.includes('mapPointers') && mapSceneSrc.includes('pinchZoom('),
  'no pinch tracking');
check('MapScene hides the hint bar and compacts stats when touch is on',
  mapSceneSrc.includes('hintText.setVisible(!this.touchControlsOn)') &&
  mapSceneSrc.includes('TOUCH_STATS_INFO_INDEXES'),
  'no touch HUD bits');
check('MapScene has the shared input helpers (keyDown / keyJustDown / moveVector / screenToUiPoint)',
  mapSceneSrc.includes('private keyDown(code: string)') &&
  mapSceneSrc.includes('private keyJustDown(code: string)') &&
  mapSceneSrc.includes('private moveVector()') &&
  mapSceneSrc.includes('private screenToUiPoint('),
  'helpers missing');
check('MapScene driving uses the shared move vector (analog steer + gas/brake thresholds)',
  mapSceneSrc.includes('throttle: v.y < -0.3') && mapSceneSrc.includes('brake: v.y > 0.3') &&
  mapSceneSrc.includes('steer: v.x'),
  'driveCar not refactored');
check('MenuScene has the 3 touch settings rows (mode / size / left-handed)',
  menuSceneSrc.includes('Điều khiển cảm ứng:') &&
  menuSceneSrc.includes('Cỡ nút cảm ứng:') &&
  menuSceneSrc.includes('Tay trái (đổi bên nút):'),
  'settings rows missing');
check('MenuScene persists touch settings on change',
  menuSceneSrc.includes('saveTouchSettings(this.touchSettings)'),
  'no persist');
check('MenuScene settings box grew 190 -> 284 for the touch rows',
  menuSceneSrc.includes('panelW, 284,') || menuSceneSrc.includes(', 284, 0x222222'),
  'box still 190?');
check('MenuScene main buttons are >= 44px tall (18px font + 12px vertical padding)',
  menuSceneSrc.includes('b.setPadding(16, 12)'),
  'mkBtn padding missing');
check('MenuScene panels centre on narrow screens and have a close button',
  menuSceneSrc.includes('const placePanel = (panelW: number)') &&
  menuSceneSrc.includes('Math.floor((W - panelW) / 2)') &&
  menuSceneSrc.includes('✕ Đóng'),
  'no responsive panels');
check('MenuScene help panel goes 2-column on short screens',
  menuSceneSrc.includes('const twoCol = compact && W >= 760'),
  'no 2-col help');

unlinkSync(out);
console.log(fail === 0 ? '\nALL MOBILE CHECKS PASSED' : `\n${fail} MOBILE CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
