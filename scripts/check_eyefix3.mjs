import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// eye-fix3 self-check (node, no browser): verifies the 5 items from the
// parent's cloud-browser eye-check (20:41-21:11, live master 1648f86).
// (1) Player on the roof — the wall band is airtight at dt<=0.05 (probe v2:
//     0 entries in ~94k walks), but a low-FPS run step (0.65m at dt=0.1)
//     jumped the 0.5m wall band (960/62900 approaches entered with doors
//     closed at dt=0.1). The fix substeps movement (moveAxisSeparated,
//     max 0.2m/step). This check reproduces the tunnel with the OLD
//     single-step move and proves the NEW move never enters at dt=0.1/0.2
//     and is bit-identical at 60 FPS. The fade / depth-sort / interior
//     trigger were already proven correct (eye-fix2) and are NOT re-tested.
// (2) Portrait: the touch overlay is hidden while any panel is open
//     (overlayVisible), and every panel fits the screen (fitPanelRect /
//     skills clamp) so its "Đóng" button is reachable.
// (3) "Chắn cửa" pill: the trigger (door midpoint < 2.2m) is reachable
//     from real play — a reachable standing point exists for every
//     sampled door — and the pill chain (doorPlanks -> barricade) holds.
//     (eye-fix4 widened the live trigger to DOOR_REACH=4.0m to the door
//     OPENING; the 2.2m reachability below is the stronger property and
//     still holds, so this section is unchanged.)
// (4) Wheel zoom: NOT A GAME BUG — Phaser defaults preventDefaultWheel to
//     true, the game does not override it, and 2d.html has no overlay
//     over the canvas. (Since 3ac8323 the 2D game lives in 2d.html;
//     index.html is the 3D entry whose DOM overlays are intentional.)
// (5) Stalls / benches / billboards near the spawn (within 150m), with
//     the map-wide totals unchanged.
// Run: node scripts/check_eyefix3.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'eyefix3-bundle.mjs');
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
  computeDoor, pointInDoorPassage, distToBoundary, pointInPoly, polyBBox,
  distToSegment, moveAxisSeparated, MOVE_SUBSTEP_MAX, WALL_HALF, mulberry32,
  overlayVisible, contextButtons, touchLayout, fitPanelRect,
  SKILLS_PANEL_W, SKILLS_ROW_H,
  scatterProps, scatterTrees, spawnRoadPoint, doorApproachPoints,
  PROP_TARGETS, SPAWN_CLUSTER_TARGETS,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const mainSrc = readFileSync('src/main.ts', 'utf8');
const html2d = readFileSync('2d.html', 'utf8');
const index3dSrc = readFileSync('index.html', 'utf8');
const phaserConfigSrc = readFileSync('node_modules/phaser/src/core/Config.js', 'utf8');
const phaserMouseSrc = readFileSync('node_modules/phaser/src/input/mouse/MouseManager.js', 'utf8');

// --- shared map helpers (same wall-band model as the roof probe) -----------
const CELL = 100;
const gridKey = (cx, cy) => `${cx},${cy}`;
const put = (grid, minX, minY, maxX, maxY, v) => {
  const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
  const y0 = Math.floor(minY / CELL), y1 = Math.floor(maxY / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const k = gridKey(cx, cy); const a = grid.get(k);
    if (a) a.push(v); else grid.set(k, [v]);
  }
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
  const out = new Set();
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const list = buildingGrid.get(gridKey(gx, gy)); if (list) for (const i of list) out.add(i);
  }
  return [...out];
};
const insideBuilding = (x, y) => {
  for (const i of buildingsNear(x, y)) if (pointInPoly(x, y, map.buildings[i].poly)) return i;
  return -1;
};
const insideWater = (x, y) => (map.water || []).some((w) => pointInPoly(x, y, w.poly));
const distToNearestWall = (x, y) => {
  let best = Infinity;
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    best = Math.min(best, distToBoundary(x, y, b));
  }
  return best;
};
const isBlocked = (x, y, doorOpen) => {
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    if (distToBoundary(x, y, b) < 0.25) {
      const door = getDoor(i);
      if (!(doorOpen && pointInDoorPassage(x, y, door))) return true;
    }
  }
  return false;
};
const centroid = (poly) => { let x = 0, y = 0; for (const [a, b] of poly) { x += a; y += b; } return { x: x / poly.length, y: y / poly.length }; };
const interiorPoint = (b) => {
  const c = centroid(b.poly); if (pointInPoly(c.x, c.y, b.poly)) return c;
  const bb = polyBBox(b.poly); const cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
  if (pointInPoly(cx, cy, b.poly)) return { x: cx, y: cy };
  for (let gy = bb.minY + 0.5; gy < bb.maxY; gy += 0.5) for (let gx = bb.minX + 0.5; gx < bb.maxX; gx += 0.5) if (pointInPoly(gx, gy, b.poly)) return { x: gx, y: gy };
  return null;
};
const pushOutside = (sx, sy, dx, dy) => {
  for (let k = 0; k < 60; k++) {
    if (insideBuilding(sx, sy) < 0 && distToNearestWall(sx, sy) >= 0.3) return [sx, sy];
    sx += dx; sy += dy;
  }
  return null;
};

// --- (1) tunnelling: old single-step vs new substepped move ----------------
check('1 substep is well under the wall band (0.2m < 0.5m)',
  MOVE_SUBSTEP_MAX < 2 * WALL_HALF, `MOVE_SUBSTEP_MAX=${MOVE_SUBSTEP_MAX}, WALL_HALF=${WALL_HALF}`);
check('1 a single run step at dt=0.1 exceeds the band (so the old code could tunnel)',
  6.5 * 0.1 > 2 * WALL_HALF, `6.5*0.1=${6.5 * 0.1}, band=${2 * WALL_HALF}`);
check('1 a single run step at dt=0.05 does NOT exceed the band (wall airtight at 20 FPS)',
  6.5 * 0.05 < 2 * WALL_HALF, `6.5*0.05=${6.5 * 0.05}`);

// The two moves: OLD = the pre-fix single axis-separated step; NEW = the
// substepped helper the game now uses. Both take (x, y, dx, dy, step).
const oldMove = (px, py, dx, dy, step, doorOpen) => {
  const nx = px + dx * step;
  if (!isBlocked(nx, py, doorOpen)) px = nx;
  const ny = py + dy * step;
  if (!isBlocked(px, ny, doorOpen)) py = ny;
  return [px, py];
};
const newMove = (px, py, dx, dy, step, doorOpen) =>
  moveAxisSeparated(px, py, dx, dy, step, (x, y) => isBlocked(x, y, doorOpen));

const walk = (sx, sy, tx, ty, speed, dt, doorOpen, move, maxT = 4) => {
  let px = sx, py = sy;
  const path = [[px, py]];
  const steps = Math.ceil(maxT / dt);
  let lastDist = Math.hypot(tx - px, ty - py); let stall = 0;
  for (let s = 0; s < steps; s++) {
    const dx = tx - px, dy = ty - py; const len = Math.hypot(dx, dy);
    if (len < 0.05) break;
    const step = speed * dt;
    [px, py] = move(px, py, dx / len, dy / len, step, doorOpen);
    path.push([px, py]);
    const inside = insideBuilding(px, py);
    if (inside >= 0) {
      const door = getDoor(inside);
      const via = path.some(([x, y]) => pointInDoorPassage(x, y, door));
      return { entered: true, bIdx: inside, via, end: [px, py] };
    }
    const d = Math.hypot(tx - px, ty - py);
    if (d > lastDist - 0.001) { if (++stall > Math.ceil(0.4 / dt)) break; } else stall = 0;
    lastDist = d;
  }
  return { entered: false, end: [px, py] };
};
const DIRS8 = [[0, -1], [0.7071, -0.7071], [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071]];
const sample = (n) => map.buildings.map((_, i) => i).slice(0, n);
const sweep = (bList, dts, speed, doorOpen, move) => {
  let entries = 0; let viaEntries = 0; let walks = 0;
  for (const i of bList) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    const c = interiorPoint(b); if (!c) continue;
    const radius = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) / 2 + 3;
    for (let ai = 0; ai < 8; ai++) {
      const [dx, dy] = DIRS8[ai];
      const start = pushOutside(c.x + dx * radius, c.y + dy * radius, dx, dy);
      if (!start) continue;
      for (const dt of dts) {
        walks++;
        const r = walk(start[0], start[1], c.x, c.y, speed, dt, doorOpen, move);
        if (r.entered) { entries++; if (r.via) viaEntries++; }
      }
    }
  }
  return { walks, entries, viaEntries };
};
// Doors CLOSED, run speed, low FPS: the OLD move tunnels (this check WOULD
// have caught the bug on the old code), the NEW move never enters.
const oldLow = sweep(sample(60), [0.1, 0.2], 6.5, false, oldMove);
check('1 OLD single-step move tunnels through closed walls at dt=0.1/0.2 (reproduces the bug)',
  oldLow.entries > 0, `${oldLow.entries}/${oldLow.walks} walks entered`);
const newLow = sweep(sample(60), [0.1, 0.2], 6.5, false, newMove);
check('1 NEW substepped move never enters a closed building at dt=0.1/0.2',
  newLow.entries === 0, `${newLow.entries}/${newLow.walks} walks entered`);
const newNormal = sweep(sample(60), [1 / 60, 0.05], 6.5, false, newMove);
check('1 NEW move never enters a closed building at 60/20 FPS either',
  newNormal.entries === 0, `${newNormal.entries}/${newNormal.walks} walks entered`);
// Doors OPEN: the new move still lets the player in — but ONLY through the
// (entered) building's door passage.
const newOpen = sweep(sample(20), [0.05], 6.5, true, newMove);
check('1 NEW move with doors open enters ONLY via a door passage',
  newOpen.entries > 0 && newOpen.viaEntries === newOpen.entries,
  `${newOpen.viaEntries}/${newOpen.entries} via passage, ${newOpen.walks} walks`);
// 60 FPS: the new move is identical to the old one in the OPEN
// (no blocking) — the slide only engages on an exact dead stop, so
// free movement is unchanged. (The old version of this assert also
// compared walks TOWARD building centres; GĐ50 intentionally changes
// those — the new move slides along the wall instead of stopping at
// the same point — so that comparison now lives in check_wallslide,
// which measures the slide on diagonal walls instead.) The comparison
// is within 1e-9, not bit-exact: multi-substep moves accumulate
// floating-point rounding (a step < 0.2m is a single substep and IS
// bit-exact).
{
  const free = () => false;
  const oldFree = (px, py, dx, dy, step) => {
    const nx = px + dx * step;
    if (!free(nx, py)) px = nx;
    const ny = py + dy * step;
    if (!free(px, ny)) py = ny;
    return [px, py];
  };
  let identical = 0; let compared = 0;
  const rng = mulberry32(20261207);
  for (let n = 0; n < 200; n++) {
    let x1 = rng() * 100, y1 = rng() * 100, x2 = x1, y2 = y1;
    const a = rng() * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    const step = 0.05 + rng() * 1.5;
    [x1, y1] = oldFree(x1, y1, dx, dy, step);
    [x2, y2] = moveAxisSeparated(x2, y2, dx, dy, step, free);
    compared++;
    if (Math.abs(x1 - x2) < 1e-9 && Math.abs(y1 - y2) < 1e-9) identical++;
  }
  check('1 NEW move is identical to the OLD move in the open at 60 FPS (no behaviour change)',
    compared > 0 && identical === compared, `${identical}/${compared} walks identical`);
}
// The game actually uses the helper for the player + zombies + knockback.
check('1 source: movePlayer uses moveAxisSeparated',
  mapSceneSrc.includes('moveAxisSeparated(this.player.x, this.player.y, dx / len, dy / len, step,'), 'player move not substepped');
// uiux-fix (1): the player call passes a UNIT direction (dx/len, dy/len)
// — the old unnormalized call double-counted |v| (speed x len^2).
check('1 source: movePlayer passes a unit direction, not the raw vector',
  !mapSceneSrc.includes('moveAxisSeparated(this.player.x, this.player.y, dx, dy, step,'), 'raw vector still passed');
check('1 source: zombie movement uses moveAxisSeparated',
  mapSceneSrc.includes('moveAxisSeparated(z.x, z.y, mx, my, step,'), 'zombie move not substepped');
check('1 source: knockbacks use moveAxisSeparated (0.5m = exactly the band width)',
  (mapSceneSrc.match(/moveAxisSeparated\(z\.x, z\.y, kx, ky,/g) || []).length === 2, 'knockback not substepped');

// --- (2) portrait: overlay hides while a panel is open + panels fit -------
const baseCtx = (over = {}) => ({
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
  ...over,
});
const touchSettings = { mode: 'on', size: 'M', leftHanded: false };
check('2 overlay is shown when no panel is open',
  overlayVisible(touchSettings, true, baseCtx()) === true, 'hidden with no panel');
check('2 overlay is HIDDEN while a panel is open',
  overlayVisible(touchSettings, true, baseCtx({ panelOpen: true })) === false, 'shown with a panel open');
check('2 overlay stays hidden when paused / sleeping (unchanged)',
  overlayVisible(touchSettings, true, baseCtx({ paused: true })) === false &&
  overlayVisible(touchSettings, true, baseCtx({ sleeping: true })) === false, 'shown while paused/sleeping');
check('2 source: TouchOverlay.update uses overlayVisible (single formula)',
  touchSrc.includes('overlayVisible(this.p.settings(), this.p.hasTouch(), ctx)'), 'update does not use overlayVisible');
// fitPanelRect: portrait shrinks + stays on-screen; landscape is a no-op.
for (const [W, H, label] of [[500, 902, '500x902'], [390, 844, '390x844']]) {
  const f = fitPanelRect(W, H, 720, 440);
  check(`2 fitPanelRect ${label} (720x440 panel) scales down and stays on-screen`,
    f.fit < 1 && f.x >= 0 && f.y >= 0 && f.x + f.w <= W && f.y + f.h <= H,
    `fit=${f.fit.toFixed(2)} rect=${JSON.stringify(f)}`);
}
{
  const f = fitPanelRect(1396, 881, 720, 440);
  check('2 fitPanelRect landscape 1396x881 is a no-op (fit=1, centred)',
    f.fit === 1 && approx(f.x, (1396 - 720) / 2), `fit=${f.fit} x=${f.x}`);
  const g = fitPanelRect(1920, 1080, 780, 486);
  check('2 fitPanelRect landscape 1920x1080 is a no-op for the skills panel',
    g.fit === 1, `fit=${g.fit}`);
}
// Skills panel rect (same math as buildSkillsPanel): clamped width, close
// button on-screen, in portrait AND landscape.
const skillsRect = (SW, SH) => {
  const W = Math.min(SKILLS_PANEL_W, SW - 16);
  const H = 44 + 13 * SKILLS_ROW_H + 52;
  const x0 = Math.max(8, (SW - W) / 2);
  const y0 = Math.max(8, (SH - H) / 2);
  return { x: x0, y: y0, w: W, h: H, closeX: x0 + W - 16 };
};
for (const [SW, SH] of [[500, 902], [390, 844]]) {
  const r = skillsRect(SW, SH);
  check(`2 skills panel ${SW}x${SH} fits the screen, close button on-screen`,
    r.x + r.w <= SW && r.y + r.h <= SH && r.closeX <= SW && r.closeX >= 0,
    `rect=${JSON.stringify(r)}`);
}
{
  const r = skillsRect(1396, 881);
  check('2 skills panel 1396x881 keeps the full 780px width (landscape unchanged)',
    r.w === SKILLS_PANEL_W, `w=${r.w}`);
}
// The OLD panel (780px, unclamped) really did overlap the portrait panel
// row — this is the bug the fix removes (by hiding the overlay, not by
// moving the panel: the panel still sits in the same place).
{
  const L = touchLayout(500, 902, 'M', false, false, 0);
  const oldRect = { x: 8, y: Math.max(8, (902 - 486) / 2), w: 780, h: 486 };
  const buttons = [...L.quickRow, ...L.panelRow];
  const overlap = buttons.filter((b) => b.x + b.r > oldRect.x && b.x - b.r < oldRect.x + oldRect.w
    && b.y + b.r > oldRect.y && b.y - b.r < oldRect.y + oldRect.h);
  check('2 OLD 780px panel at 500x902 really overlapped the touch rows (bug reproduced)',
    overlap.length > 0, `${overlap.length}/${buttons.length} row buttons inside the old panel`);
}
check('2 source: buildSkillsPanel clamps its width to the screen',
  mapSceneSrc.includes('Math.min(SKILLS_PANEL_W, this.scale.width - 16)'), 'skills clamp missing');
check('2 source: buildSkillsPanel drops the effect column when narrow',
  mapSceneSrc.includes('if (!narrow)'), 'narrow effect-column guard missing');

// --- (3) "Chắn cửa" pill: the trigger is reachable in real play ------------
const doorReach = (door, ownIdx) => {
  // Any reachable standing point within 2.2m of the door midpoint?
  // Reachable = outside every building, >=0.25m from every wall, not in
  // water — OR inside a DIFFERENT building the player can enter (its own
  // interior counts as a standing position; the door's own interior does
  // not, because entering it requires reaching the door first).
  // (One real door — building 26, a school — faces straight into
  // neighbouring building 1636, so no outside point exists; the trigger
  // is still reachable from inside 1636.)
  const mx = door.mid.x, my = door.mid.y;
  for (let ox = -2; ox <= 2; ox += 0.5) {
    for (let oy = -2; oy <= 2; oy += 0.5) {
      const x = mx + ox, y = my + oy;
      if (Math.hypot(ox, oy) > 2.2) continue;
      if (distToNearestWall(x, y) < 0.25) continue;
      if (insideWater(x, y)) continue;
      const inside = insideBuilding(x, y);
      if (inside < 0) return { x, y, front: false };
      if (inside !== ownIdx) return { x, y, front: false };
    }
  }
  return null;
};
{
  let reachable = 0; let frontOk = 0; const n = 100;
  for (let i = 0; i < n; i++) {
    const door = getDoor(i);
    if (doorReach(door, i)) reachable++;
    const fx = door.mid.x + door.nx * 0.5, fy = door.mid.y + door.ny * 0.5;
    if (insideBuilding(fx, fy) < 0 && distToNearestWall(fx, fy) >= 0.25 && !insideWater(fx, fy)) frontOk++;
  }
  check(`3 every sampled door has a reachable trigger point within 2.2m of its midpoint (${n} doors)`,
    reachable === n, `${reachable}/${n} reachable`);
  check('3 the spot 0.5m in front of the door is reachable for most doors (walk straight up to it)',
    frontOk >= n * 0.8, `${frontOk}/${n} front spots reachable`);
}
check('3 pill chain: doorPlanks=0 offers "barricade" (Chắn cửa)',
  contextButtons(baseCtx({ doorPlanks: 0 })).includes('barricade'), 'no barricade pill at 0 planks');
check('3 pill chain: doorPlanks=2 offers barricade AND unbarricade',
  contextButtons(baseCtx({ doorPlanks: 2 })).includes('barricade')
  && contextButtons(baseCtx({ doorPlanks: 2 })).includes('unbarricade'), 'missing pill at 2 planks');
check('3 pill chain: doorPlanks=4 (max) offers no more barricade',
  !contextButtons(baseCtx({ doorPlanks: 4 })).includes('barricade'), 'barricade offered at max planks');
check('3 pill chain: no door nearby offers no barricade',
  !contextButtons(baseCtx({ doorPlanks: null })).includes('barricade'), 'barricade offered with no door');
check('3 source: nearestBarricade is set within DOOR_REACH of a door opening',
  mapSceneSrc.includes('if (d < DOOR_REACH && (!this.nearestBarricade || d < this.nearestBarricade.dist))'), 'barricade range missing');
check('3 source: getTouchContext wires doorPlanks from nearestBarricade',
  mapSceneSrc.includes('doorPlanks: this.nearestBarricade ? this.nearestBarricade.planks : null'), 'doorPlanks wiring missing');

// --- (4) wheel zoom: NOT A GAME BUG ----------------------------------------
check('4 Phaser defaults preventDefaultWheel to true',
  phaserConfigSrc.includes("GetValue(config, 'input.mouse.preventDefaultWheel', true)"), 'Phaser default not true');
check('4 Phaser preventDefaults the wheel when the event targets the canvas (non-passive listener)',
  phaserMouseSrc.includes('if (_this.preventDefaultWheel && event.target === canvas)')
  && phaserMouseSrc.includes("target.addEventListener('wheel', this.onMouseWheel, { passive: false })"),
  'Phaser wheel preventDefault missing');
check('4 the game does NOT override preventDefaultWheel (only activePointers)',
  !mainSrc.includes('preventDefaultWheel'), 'game overrides the wheel default');
check('4 2d.html has no overlay over the canvas (only #game) + user-scalable=no',
  html2d.includes('<div id="game"></div>') && !html2d.includes('<div id="overlay"')
  && html2d.includes('user-scalable=no'), '2d.html has an overlay or allows pinch zoom');
// 3D entry (index.html since 3ac8323): DOM overlays are INTENTIONAL here
// (menu / creation / HUD are HTML), so the no-overlay rule above applies
// to 2d.html only. The 3D page must load the 3D renderer and offer the
// way back to classic 2D.
check('4 3D entry (index.html) loads the 3D renderer + offers the switch back to 2D',
  index3dSrc.includes('/src/renderer3d/main3d.ts') && index3dSrc.includes('id="menu-2d"'),
  '3D entry does not load main3d or has no 2D switch');
check('4 the game uses the wheel for camera zoom (0.4-2.5), not page zoom',
  mapSceneSrc.includes("this.input.on('wheel'"), 'no wheel handler in MapScene');

// --- (5) stalls / benches / billboards near the spawn -----------------------
{
  const trees = scatterTrees(map);
  const props = scatterProps(map, trees);
  const spawn = spawnRoadPoint(map);
  const counts = {};
  for (const p of props) counts[p.kind] = (counts[p.kind] || 0) + 1;
  check('5 map-wide prop totals are unchanged (cluster reserves, global pass tops up)',
    props.length === 1132 && Object.keys(PROP_TARGETS).every((k) => counts[k] === PROP_TARGETS[k]),
    `total=${props.length} counts=${JSON.stringify(counts)}`);
  for (const [kind, want] of [['stall', 3], ['bench', 3], ['billboard', 2]]) {
    const near = props.filter((p) => p.kind === kind && Math.hypot(p.x - spawn.x, p.y - spawn.y) <= 150);
    check(`5 ${kind}: ${want}+ within 150m of the spawn`,
      near.length >= want, `${near.length} within 150m`);
  }
  // The near-spawn showpieces obey the placement rules.
  const doors = doorApproachPoints(map);
  const nearProps = props.filter((p) => ['stall', 'bench', 'billboard'].includes(p.kind)
    && Math.hypot(p.x - spawn.x, p.y - spawn.y) <= 150);
  let bad = 0;
  for (const p of nearProps) {
    if (insideBuilding(p.x, p.y) >= 0) bad++;
    if (insideWater(p.x, p.y)) bad++;
    if (Math.hypot(p.x - spawn.x, p.y - spawn.y) < 6) bad++;
    for (const d of doors) {
      if (Math.hypot(d.x - p.x, d.y - p.y) < 2) { bad++; break; }
    }
  }
  check('5 near-spawn stalls/benches/billboards break no placement rule (building/water/spawn/door)',
    bad === 0, `${bad} rule violations over ${nearProps.length} props`);
  check('5 spawn cluster targets include stall/bench/billboard',
    (SPAWN_CLUSTER_TARGETS.stall ?? 0) === 3 && (SPAWN_CLUSTER_TARGETS.bench ?? 0) === 3
    && (SPAWN_CLUSTER_TARGETS.billboard ?? 0) === 2,
    JSON.stringify(SPAWN_CLUSTER_TARGETS));
}

console.log(fail ? `\n${fail}/${total} EYE-FIX3 CHECKS FAILED` : `\nALL EYE-FIX3 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
