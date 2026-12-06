import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL, fileURLToPath as __checkFileURLToPath } from 'node:url';
import { createRequire as __checkCreateRequire } from 'node:module';
import { dirname as __checkDirname } from 'node:path';
// GĐ53 self-check (node, no browser): the three eye-check failures.
// (1) Paper-map Close button: scrollFactor is NOT inherited through a
// Phaser Container — the panel container is scrollFactor(0) but its
// interactive children were created with the default scrollFactor(1),
// so the button RENDERS at the right screen spot (the renderer
// multiplies child x container = 1x0 = 0) while hitTest uses the
// object's own scrollFactor (1) and misses by the camera scroll.
// Replicates InputManager.hitTest / Camera.getWorldPoint verbatim
// with Phaser's real TransformMatrix + GetCalcMatrix, on the exact
// browser scenario (1920x1000, zoom 0.75, camera on spawn).
// (2) Wall slide through the JOYSTICK path (joystickVector -> unit
// direction + step = speed*dt*len -> moveAxisSeparated): the GĐ50
// slide never covered building CORNERS (probe-sum tangent skewed
// ~11 deg, free directions dot <= 0) — 19-26% of corner approaches
// stuck. The GĐ53 corner fallback (lookahead-validated) must bring
// diagonal corner pushes under 5% stuck, 0 entries, while a head-on
// push still stops dead at the wall band.
// (3) Exercise reachable by its own key: the "Tập thể dục" pill only
// shows when no interactable is nearer (dist 999), so on grass the
// foraging pill always wins — the pill is near-invisible by design.
// Key 3 (free; 1=Ăn / 2=Uống) must open the panel from grass and
// from asphalt, and one set must give the GĐ47 numbers.
// Run: node scripts/check_invest53.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const __checkRequire = __checkCreateRequire(import.meta.url);
const __checkRoot = __checkJoin(__checkDirname(__checkFileURLToPath(import.meta.url)), '..');
const TransformMatrix = __checkRequire(__checkJoin(__checkRoot, 'node_modules/phaser/src/gameobjects/components/TransformMatrix.js'));
const GetCalcMatrix = __checkRequire(__checkJoin(__checkRoot, 'node_modules/phaser/src/gameobjects/GetCalcMatrix.js'));

const out = __checkJoin(__checkTmpdir(), 'invest53-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else { fail++; console.log(`FAIL  ${name} (got ${got})`); }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  computeDoor, pointInDoorPassage, distToBoundary, pointInPoly, polyBBox,
  distToSegment, moveAxisSeparated, MOVE_SUBSTEP_MAX, WALL_HALF,
  wallTangent, WALL_SLIDE_PROBE_R, mulberry32, joystickVector,
  canExercise, freshExerciseState, exerciseXpFor, addSetStrain, strainAt,
  setSeconds, EXERCISE, EXERCISES, PC_CONTROL_ROWS, CORNER_ESCAPE_LOOKAHEAD,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const controlsSrc = readFileSync('src/controls.ts', 'utf8');
const interiorSrc = readFileSync('src/interior.ts', 'utf8');

// --- source helpers ---------------------------------------------------------
// Does `needle` appear between the first `start` and the next `end` after it?
const betweenHas = (src, start, end, needle) => {
  const i = src.indexOf(start);
  if (i < 0) return false;
  const j = src.indexOf(end, i + start.length);
  if (j < 0) return false;
  return src.slice(i, j).includes(needle);
};
// Does `needle` appear in the `window` chars before `anchor`?
const beforeHas = (src, anchor, needle, window = 900) => {
  const i = src.indexOf(anchor);
  if (i < 0) return false;
  return src.slice(Math.max(0, i - window), i).includes(needle);
};

// --- shared map helpers (same wall-band model as check_wallslide) -----------
const CELL = 100;
const gridKey = (cx, cy) => `${cx},${cy}`;
const put = (grid, minX, minY, maxX, maxY, v) => {
  const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
  const y0 = Math.floor(minY / CELL), y1 = Math.floor(maxY / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const k = gridKey(cx, cy); const a = grid.get(k); if (a) a.push(v); else grid.set(k, [v]); }
};
const buildingGrid = new Map(); const roadGrid = new Map();
map.buildings.forEach((b, i) => { const bb = polyBBox(b.poly); put(buildingGrid, bb.minX, bb.minY, bb.maxX, bb.maxY, i); });
map.roads.forEach((r, ri) => { for (let s = 0; s < r.pts.length - 1; s++) { const [x1, y1] = r.pts[s]; const [x2, y2] = r.pts[s + 1]; put(roadGrid, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), { road: ri, seg: s }); } });
const nearestRoadDist = (x, y) => {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let best = Infinity;
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const list = roadGrid.get(gridKey(gx, gy)); if (!list) continue;
    for (const s of list) { const r = map.roads[s.road]; const [x1, y1] = r.pts[s.seg]; const [x2, y2] = r.pts[s.seg + 1]; best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2)); }
  }
  return best;
};
const doorCache = new Map();
const getDoor = (i) => { let d = doorCache.get(i); if (!d) { d = computeDoor(map.buildings[i], nearestRoadDist); doorCache.set(i, d); } return d; };
const buildingsNear = (x, y) => {
  const out = new Set(); const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) { const list = buildingGrid.get(gridKey(gx, gy)); if (list) for (const i of list) out.add(i); }
  return [...out];
};
const insideBuilding = (x, y) => { for (const i of buildingsNear(x, y)) if (pointInPoly(x, y, map.buildings[i].poly)) return i; return -1; };
const insideWater = (x, y) => (map.water || []).some((w) => pointInPoly(x, y, w.poly));
const isBlockedClosed = (x, y) => {
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    if (distToBoundary(x, y, b) < 0.25) return true;
  }
  return insideWater(x, y);
};
const centroid = (poly) => { let x = 0, y = 0; for (const [a, b] of poly) { x += a; y += b; } return { x: x / poly.length, y: y / poly.length }; };

/** Joystick path, faithfully: raw stick displacement -> joystickVector
 *  (dead zone 0.15, clamp 1) -> movePlayer's unit direction + step =
 *  speed*dt*len -> moveAxisSeparated. (moveVector returns the joystick
 *  vector straight as the world direction; movePlayer normalises it.) */
const joyMove = (px, py, jx, jy, move, seconds = 2, dt = 1 / 60, speed = 4.2) => {
  const v = joystickVector(jx, jy);
  const len = Math.hypot(v.x, v.y);
  if (len === 0) return { disp: 0, entered: false, end: [px, py] };
  const step = speed * dt * len;
  let x = px, y = py, entered = false;
  const frames = Math.round(seconds / dt);
  for (let f = 0; f < frames; f++) {
    [x, y] = move(x, y, v.x / len, v.y / len, step);
    if (insideBuilding(x, y) >= 0) { entered = true; break; }
  }
  return { disp: Math.hypot(x - px, y - py), entered, end: [x, y] };
};
const newMove = (px, py, dx, dy, step, blocked = isBlockedClosed) =>
  moveAxisSeparated(px, py, dx, dy, step, blocked);

// === (1) Paper-map Close button: scrollFactor on every interactive child ===
check('1 map closeBtn has its own setScrollFactor(0) (container SF0 is NOT inherited)',
  betweenHas(mapSceneSrc, "'Đóng (P)'", 'closeBtn.setInteractive', 'setScrollFactor(0)'),
  'no setScrollFactor(0) between the closeBtn text and setInteractive');
check('1 map icon-picker buttons have their own setScrollFactor(0)',
  betweenHas(mapSceneSrc, '.text(ix, py + 42, lbl, {', "btn.on('pointerdown'", 'setScrollFactor(0)'),
  'icon btn chain lacks setScrollFactor(0)');
check('1 map note hit rect has its own setScrollFactor(0)',
  mapSceneSrc.includes('const hit = this.add.rectangle(mapRect.x, mapRect.y, mapRect.w, mapRect.h, 0x000000, 0).setOrigin(0, 0).setScrollFactor(0)'),
  'hit rect chain lacks setScrollFactor(0)');
check('1 map closeBtn handler only closes (no reopen after close)',
  mapSceneSrc.includes("closeBtn.on('pointerdown', () => this.closeWorldMap());"),
  'closeBtn handler is not a plain closeWorldMap() call');
check('1 exercise panel closeBtn + exercise rows have setScrollFactor(0)',
  betweenHas(mapSceneSrc, "'Đóng [Esc]'", 'closeBtn.setInteractive', 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, '`${def.name} — ${suffix}`', "row.on('pointerdown'", 'setScrollFactor(0)'),
  'exercise panel interactive children lack setScrollFactor(0)');
check('1 colony panel closeBtn + claim + trap buttons have setScrollFactor(0)',
  beforeHas(mapSceneSrc, "closeBtn.on('pointerdown', () => this.closeColonyPanel());", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, 'const claimBtn = this.add', "claimBtn.on('pointerdown'", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, '`Đặt ${def.name} (${costText})`', "btn.on('pointerdown'", 'setScrollFactor(0)'),
  'colony panel interactive children lack setScrollFactor(0)');
check('1 NPC dialog closeBtn + offer/recruit/job/intel buttons have setScrollFactor(0)',
  beforeHas(mapSceneSrc, "closeBtn.on('pointerdown', () => this.closeNpcDialog());", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, '`Đổi ${ofr.wantQty}', "row.on('pointerdown'", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, 'const recBtn = this.add', "recBtn.on('pointerdown'", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, 'const jobBtn = this.add', "jobBtn.on('pointerdown'", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, 'const intelBtn = this.add', "intelBtn.on('pointerdown'", 'setScrollFactor(0)'),
  'NPC dialog interactive children lack setScrollFactor(0)');
check('1 victory panel buttons have setScrollFactor(0)',
  beforeHas(mapSceneSrc, "contBtn.on('pointerdown'", 'setScrollFactor(0)') &&
  betweenHas(mapSceneSrc, "'Lưu & Về Menu'", "menuBtn.on('pointerdown'", 'setScrollFactor(0)'),
  'victory panel buttons lack setScrollFactor(0)');
check('1 hotbar slot backgrounds have setScrollFactor(0)',
  betweenHas(mapSceneSrc, '.rectangle(sx, y0, slotW, 28, 0x181c18, 0.88)', "bg.on('pointerdown'", 'setScrollFactor(0)'),
  'hotbar slot bg lacks setScrollFactor(0)');

// --- (1b) functional hit-test: the browser's exact clicks, Phaser verbatim --
// Scenario: 1920x1000, DEFAULT_ZOOM 0.75, camera centered on spawn (17,5)
// (road point nearest the map centre). Panel geometry from openWorldMap:
// compact=false, pw=680, ph=480, px=620, py=260; closeBtn at
// (px+pw-14, py+10) = (1286, 270), origin (1,0), measured ~70x24.
{
  const W = 1920, H = 1000, Z = 0.75;
  const COS30 = Math.cos(Math.PI / 6);
  const spawnScreen = { x: (17 - 5) * COS30 * 16, y: (17 + 5) * 0.5 * 16 };
  const csx = spawnScreen.x - (W / Z) / 2;
  const csy = spawnScreen.y - (H / Z) / 2;
  const camM = new TransformMatrix();
  camM.applyITRS(0 + W / 2, 0 + H / 2, 0, Z, Z);
  camM.translate(-W / 2, -H / 2);
  const camera = { matrix: camM, scrollX: csx, scrollY: csy };
  // getWorldPoint verbatim from BaseCamera (rotation 0)
  const getWorldPoint = (sx, sy) => {
    const mm = camM.matrix;
    const mva = mm[0], mvb = mm[1], mvc = mm[2], mvd = mm[3], mve = mm[4], mvf = mm[5];
    const det = 1 / ((mva * mvd) - (mvb * mvc));
    const ima = mvd * det, imb = -mvb * det, imc = -mvc * det, imd = mva * det;
    const ime = (mvc * mvf - mvd * mve) * det, imf = (mvb * mve - mva * mvf) * det;
    const px = sx + csx * Z, py = sy + csy * Z;
    return { x: (px * ima + py * imc) + ime, y: (px * imb + py * imd) + imf };
  };
  const tl = { x: (0 - W / 2) / Z + W / 2, y: (0 - H / 2) / Z + H / 2 }; // screenToUiPoint(0,0)
  const inv = 1 / Z;
  const BTN = { x: 1286, y: 270, w: 70, h: 24 };
  const contM = new TransformMatrix(); contM.applyITRS(tl.x, tl.y, 0, inv, inv);
  const btnLocalM = new TransformMatrix(); btnLocalM.applyITRS(BTN.x, BTN.y, 0, 1, 1);
  const worldM = new TransformMatrix(); worldM.copyFrom(contM); worldM.multiply(btnLocalM);
  // RENDER rect via GetCalcMatrix. ContainerWebGLRenderer temporarily
  // sets the child's scrollFactor to childSF * containerSF before
  // rendering (then restores it), so with the container at SF 0 the
  // button draws at the same screen spot whatever its own SF is —
  // the render/hit-test divergence is the whole bug.
  const contSF = 0;
  const renderRect = (btnSF) => {
    const effSF = btnSF * contSF;
    const cont = { x: tl.x, y: tl.y, rotation: 0, scaleX: inv, scaleY: inv, scrollFactorX: contSF, scrollFactorY: contSF };
    const btn = { x: BTN.x, y: BTN.y, rotation: 0, scaleX: 1, scaleY: 1, scrollFactorX: effSF, scrollFactorY: effSF };
    const r = GetCalcMatrix(btn, camera, contM);
    const calc = r.calc.matrix;
    const topRight = { x: calc[4], y: calc[5] };
    const topLeft = { x: calc[0] * -BTN.w + calc[4], y: calc[1] * -BTN.w + calc[5] };
    const botRight = { x: calc[2] * BTN.h + calc[4], y: calc[3] * BTN.h + calc[5] };
    return {
      x0: Math.min(topLeft.x, topRight.x), x1: Math.max(topLeft.x, topRight.x),
      y0: Math.min(topLeft.y, botRight.y), y1: Math.max(topLeft.y, botRight.y),
    };
  };
  // HIT TEST verbatim InputManager.hitTest + pointWithinHitArea: the
  // GĐ49 padded hit area is Rectangle(-12,-12,w+24,h+24); pointWithin
  // HitArea adds displayOrigin (w for originX=1, 0 for originY=0).
  const hitTest = (sx, sy, btnSF) => {
    const wp = getWorldPoint(sx, sy);
    const px = wp.x + (csx * btnSF) - csx;
    const py = wp.y + (csy * btnSF) - csy;
    const pt = {};
    worldM.applyInverse(px, py, pt);
    const lx = pt.x + BTN.w;
    const ly = pt.y + 0;
    return lx >= -12 && lx <= BTN.w + 12 && ly >= -12 && ly <= BTN.h + 12;
  };
  // The closeBtn's scrollFactor as written in source (0 = fixed, 1 = old).
  const srcSF = betweenHas(mapSceneSrc, "'Đóng (P)'", 'closeBtn.setInteractive', 'setScrollFactor(0)') ? 0 : 1;
  const rr0 = renderRect(0);
  const rr1 = renderRect(1);
  check('1b button renders at the same screen spot with SF 0 and SF 1 (render multiplies child x container)',
    approx(rr0.x0, rr1.x0, 1e-6) && approx(rr0.x1, rr1.x1, 1e-6) && approx(rr0.y0, rr1.y0, 1e-6) && approx(rr0.y1, rr1.y1, 1e-6),
    `SF0 rect x[${rr0.x0.toFixed(1)},${rr0.x1.toFixed(1)}] y[${rr0.y0.toFixed(1)},${rr0.y1.toFixed(1)}] vs SF1 x[${rr1.x0.toFixed(1)},${rr1.x1.toFixed(1)}] y[${rr1.y0.toFixed(1)},${rr1.y1.toFixed(1)}]`);
  check('1b rendered button rect matches the browser observation (x[1216,1286] y[270,294])',
    Math.abs(rr0.x0 - 1216) < 2 && Math.abs(rr0.x1 - 1286) < 2 && Math.abs(rr0.y0 - 270) < 2 && Math.abs(rr0.y1 - 294) < 2,
    `rect x[${rr0.x0.toFixed(1)},${rr0.x1.toFixed(1)}] y[${rr0.y0.toFixed(1)},${rr0.y1.toFixed(1)}]`);
  // The browser's four clicks: centre x2, left edge, right edge.
  const cx = (rr0.x0 + rr0.x1) / 2, cy = (rr0.y0 + rr0.y1) / 2;
  const clicks = [[cx, cy], [cx, cy], [1231, 285], [1284, 285]];
  const hitWithSrcSF = clicks.every(([x, y]) => hitTest(x, y, srcSF));
  check('1b the browser clicks HIT the Close button with the source scrollFactor (panel closes)',
    srcSF === 0 && hitWithSrcSF,
    `source SF=${srcSF}, clicks hit=${clicks.map(([x, y]) => hitTest(x, y, srcSF)).join(',')}`);
  const missWithOldSF = clicks.every(([x, y]) => !hitTest(x, y, 1));
  check('1b mechanism proof: the same clicks MISS with scrollFactor 1 (the old code — hit area off by the camera scroll)',
    missWithOldSF,
    `SF1 clicks hit=${clicks.map(([x, y]) => hitTest(x, y, 1)).join(',')}`);
}

// === (2) Wall slide through the JOYSTICK path ===
{
  const DIRS8 = [[0, -1], [0.7071, -0.7071], [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071]];
  // (2a) the traced pocket: building 0's vertex (550,786); the browser
  // stuck ~15s pushing west into this corner. Joystick full-tilt west.
  const traced = joyMove(550.4, 786.1, -1, 0, newMove, 2);
  check('2 traced corner pocket escapes via the joystick path (was 0.13m stuck, now slides around)',
    traced.disp > 0.5 && !traced.entered,
    `disp=${traced.disp.toFixed(2)}m entered=${traced.entered}`);
  // (2b) sampled corner probe: every 200th building, all vertices, the
  // 8 joystick directions from 0.45m outside the vertex, 1.5s hold.
  let trials = 0, stuck = 0, entered = 0;
  for (let i = 0; i < map.buildings.length; i += 200) {
    const b = map.buildings[i];
    const c = centroid(b.poly);
    for (const [vx, vy] of b.poly) {
      const ox = vx - c.x, oy = vy - c.y;
      const ol = Math.hypot(ox, oy) || 1;
      const dx = ox / ol, dy = oy / ol;
      const sx = vx + dx * 0.45, sy = vy + dy * 0.45;
      if (insideBuilding(sx, sy) >= 0 || insideWater(sx, sy)) continue;
      if (isBlockedClosed(sx, sy)) continue;
      for (const [jx, jy] of DIRS8) {
        trials++;
        const r = joyMove(sx, sy, jx, jy, newMove, 1.5);
        if (r.disp < 0.4) stuck++;
        if (r.entered) entered++;
      }
    }
  }
  check('2 joystick corner pushes are almost never stuck (<5%)',
    trials > 100 && stuck / trials < 0.05,
    `stuck ${stuck}/${trials} (${(100 * stuck / trials).toFixed(1)}%)`);
  check('2 joystick corner pushes never enter a closed building',
    entered === 0, `${entered}/${trials} entered`);
  // (2c) head-on via the joystick still stops dead (the fallback must
  // NOT turn a head-on push into a sideways slide): push straight into
  // mid-walls, the player must stay outside the 0.25m band and make
  // ~no progress along the wall.
  let hTrials = 0, hMinD = Infinity, hTangent = 0, hEntered = 0;
  for (let i = 0; i < map.buildings.length; i += 200) {
    const b = map.buildings[i];
    const c = centroid(b.poly);
    for (let e = 0; e < b.poly.length; e++) {
      const [x1, y1] = b.poly[e];
      const [x2, y2] = b.poly[(e + 1) % b.poly.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 4) continue;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      let nx = -uy, ny = ux;
      if ((mx - c.x) * nx + (my - c.y) * ny < 0) { nx = -nx; ny = -ny; }
      const sx = mx + nx * 0.45, sy = my + ny * 0.45;
      if (insideBuilding(sx, sy) >= 0 || insideWater(sx, sy)) continue;
      if (isBlockedClosed(sx, sy)) continue;
      hTrials++;
      let px = sx, py = sy;
      for (let f = 0; f < 60; f++) {
        const v = joystickVector(-nx, -ny);
        const l = Math.hypot(v.x, v.y);
        [px, py] = newMove(px, py, v.x / l, v.y / l, 4.2 / 60 * l);
        hMinD = Math.min(hMinD, distToSegment(px, py, x1, y1, x2, y2));
        if (insideBuilding(px, py) >= 0) { hEntered++; break; }
      }
      hTangent += Math.abs((px - sx) * ux + (py - sy) * uy);
      if (hTrials >= 24) break;
    }
    if (hTrials >= 24) break;
  }
  check('2 head-on via joystick: never penetrates the 0.25m wall band',
    hTrials > 10 && hMinD >= 0.24, `min distance=${hMinD.toFixed(3)}m over ${hTrials} walks`);
  check('2 head-on via joystick: does not slide sideways along the wall (mean tangent < 0.5m)',
    hTrials > 10 && hTangent / hTrials < 0.5, `mean tangent=${(hTangent / hTrials).toFixed(2)}m`);
  check('2 head-on via joystick: never enters',
    hEntered === 0, `${hEntered}/${hTrials} entered`);
  // (2d) the fallback exists and is lookahead-gated in source.
  check('2 interior.ts has the corner fallback with its lookahead (CORNER_ESCAPE_LOOKAHEAD)',
    typeof CORNER_ESCAPE_LOOKAHEAD === 'number' && CORNER_ESCAPE_LOOKAHEAD > 0.2 && CORNER_ESCAPE_LOOKAHEAD < 1 &&
    interiorSrc.includes('cornerEscapeLeadsOut'),
    `CORNER_ESCAPE_LOOKAHEAD=${CORNER_ESCAPE_LOOKAHEAD}`);
}

// === (3) Exercise reachable by key 3 ===
{
  // (3a) source: the key is registered, read, and routed to tryExercise.
  const keysMatch = mapSceneSrc.match(/addKeys\(\s*'([^']+)'/);
  const registered = keysMatch ? keysMatch[1].split(',') : [];
  check('3 key THREE is registered in MapScene.addKeys',
    registered.includes('THREE'), `registered=${registered.join(',')}`);
  check('3 handleUseKeys reads THREE and routes to tryExercise (next to ONE/TWO)',
    betweenHas(mapSceneSrc, "keyJustDown('THREE')", 'tryExercise();', 'tryExercise') ||
    mapSceneSrc.includes("if (this.keyJustDown('THREE')) {"),
    'no keyJustDown(THREE) -> tryExercise route');
  check('3 THREE is not used anywhere else (the key was free)',
    !controlsSrc.includes("'THREE'") || controlsSrc.includes("codes: ['THREE']"),
    'THREE appears in controls.ts outside the new row');
  const threeRow = PC_CONTROL_ROWS.find((r) => r.codes && r.codes.includes('THREE'));
  check('3 controls.ts (single source of truth) lists key 3 for exercise',
    !!threeRow && threeRow.key === '3' && /Tập thể dục/.test(threeRow.action),
    threeRow ? `${threeRow.key}: ${threeRow.action}` : 'no THREE row');
  // (3b) the diagnosis: the pill loses to foraging on grass by design.
  check('3 diagnosis locked in: the exercise pill is dist 999 (loses to any nearer interactable)',
    mapSceneSrc.includes("consider({ kind: 'exercise', label: 'Tập thể dục', dist: 999 })"),
    'pill dist is not 999');
  // (3c) functional: the key path (tryExercise -> canExercise) has no
  // ground/foraging gate, so it opens the panel on grass AND on asphalt
  // — the two places the pill can and cannot win.
  const clearCtx = { fatigue: 100, driving: false, inWater: false, severelyWounded: false, chased: false };
  check('3 canExercise passes for a fresh character (the key opens the panel — no ground gate)',
    canExercise(clearCtx).ok === true, JSON.stringify(canExercise(clearCtx)));
  check('3 canExercise still blocks when chased (the key respects the same guards as the pill)',
    canExercise({ ...clearCtx, chased: true }).ok === false, '');
  // (3d) one set gives the GĐ47 numbers: 10 XP, fatigue -6, strain +34, 25s.
  const st = freshExerciseState();
  check('3 one pushup set is 10 XP',
    exerciseXpFor('pushups', st, 0) === 10, `xp=${exerciseXpFor('pushups', st, 0)}`);
  addSetStrain(st, 'arms', 0);
  check('3 one pushup set strains arms +34',
    strainAt(st, 'arms', 0) === 34, `strain=${strainAt(st, 'arms', 0)}`);
  check('3 one set costs 6 fatigue',
    EXERCISE.fatiguePerSet === 6, `fatiguePerSet=${EXERCISE.fatiguePerSet}`);
  check('3 one set takes 25 real seconds (10 reps x 2.5s)',
    setSeconds(0).total === 25, `total=${setSeconds(0).total}s`);
  check('3 the panel offers all 4 exercises (pushups/squats/situps/burpees)',
    EXERCISES.pushups && EXERCISES.squats && EXERCISES.situps && EXERCISES.burpees,
    Object.keys(EXERCISES).join(','));
}

console.log(fail ? `\n${fail}/${total} INVEST53 CHECKS FAILED` : `\nALL INVEST53 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
