import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ50 self-check (node, no browser): wall slide on angled walls.
// The old moveAxisSeparated (X-then-Y) stands dead still when both
// axes land in the wall band — which is what an angled wall does to
// a diagonal approach: the browser eye-check (2026-12-06 23:06–00:21)
// stuck ~20 minutes on one wall corner (985,465) and 4 characters
// died without ever reaching the Bạch Mai portal. Baseline probe on
// the real Hoàng Cầu map (9620 diagonal-wall approaches, doors
// closed, walk speed): the OLD move is stuck (<0.5m in 2s) in 57.6%
// of trials, mean progress along the wall only 0.99m. The fix
// (interior.ts): on an exact dead stop, slide along the wall tangent
// (probe-estimated normal -> perpendicular) at the tangential
// component of the intended velocity, substepped <=0.2m with every
// landing checked — so it cannot jump the 0.5m wall band (same
// 1-Lipschitz argument as eye-fix3), and it only engages on a dead
// stop, so unobstructed and axis-aligned-wall movement is unchanged.
// Run: node scripts/check_wallslide.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'wallslide-bundle.mjs');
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
  distToSegment, moveAxisSeparated, MOVE_SUBSTEP_MAX, WALL_HALF,
  wallTangent, WALL_SLIDE_PROBE_R, mulberry32,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const interiorSrc = readFileSync('src/interior.ts', 'utf8');

const hasSlide = typeof wallTangent === 'function';
check('0 wallTangent is exported from interior.ts (the slide exists)',
  hasSlide, `wallTangent=${typeof wallTangent}`);
check('0 substep cap is still 0.2m (the anti-tunnel mechanism is untouched)',
  MOVE_SUBSTEP_MAX === 0.2, `MOVE_SUBSTEP_MAX=${MOVE_SUBSTEP_MAX}`);
check('0 substep is still well under the wall band (0.2m < 0.5m)',
  MOVE_SUBSTEP_MAX < 2 * WALL_HALF, `MOVE_SUBSTEP_MAX=${MOVE_SUBSTEP_MAX}, WALL_HALF=${WALL_HALF}`);

// --- shared map helpers (same wall-band model as check_eyefix3) -----------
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
const isBlockedClosed = (x, y) => {
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    if (distToBoundary(x, y, b) < 0.25) return true;
  }
  return insideWater(x, y);
};
const isBlockedOpen = (x, y) => {
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    if (distToBoundary(x, y, b) < 0.25) {
      const door = getDoor(i);
      if (!pointInDoorPassage(x, y, door)) return true;
    }
  }
  return insideWater(x, y);
};

// --- (1) wallTangent unit tests on synthetic walls -------------------------
{
  // 45-degree wall: the line y = x (segment -10..10). The tangent is
  // (0.7071, 0.7071) up to sign. The probe point must sit ~0.3m from
  // the line (a point 0.7m away is out of the 0.35m probes' reach).
  const blocked45 = (x, y) => Math.abs(y - x) / Math.SQRT2 < 0.25
    && x > -10 && x < 10 && y > -10 && y < 10;
  const t45 = hasSlide ? wallTangent(0.5, 0.1, blocked45) : null;
  check('1 wallTangent on a 45-degree wall returns the wall tangent (up to sign)',
    t45 !== null && Math.abs(Math.abs(t45[0] * 0.7071 + t45[1] * 0.7071) - 1) < 0.02,
    t45 ? `t=(${t45[0].toFixed(3)}, ${t45[1].toFixed(3)})` : 'null');
  // Axis-aligned wall: the line y = 0. Tangent is (1, 0) up to sign.
  const blockedFlat = (x, y) => Math.abs(y) < 0.25 && x > -10 && x < 10;
  const tf = hasSlide ? wallTangent(0, 0.5, blockedFlat) : null;
  check('1 wallTangent on an axis-aligned wall returns the horizontal tangent',
    tf !== null && Math.abs(Math.abs(tf[0]) - 1) < 0.02 && Math.abs(tf[1]) < 0.02,
    tf ? `t=(${tf[0].toFixed(3)}, ${tf[1].toFixed(3)})` : 'null');
  // Open ground: nothing blocked -> null.
  check('1 wallTangent in open ground returns null',
    hasSlide ? wallTangent(0, 0, () => false) === null : false,
    hasSlide ? 'non-null' : 'missing');
  // Probe radius is smaller than the wall band's reach: a probe from a
  // point pressed against a wall must see the band.
  check('1 probe radius (0.35m) reaches the band from a pressed-against point (0.45m out)',
    typeof WALL_SLIDE_PROBE_R === 'number' && WALL_SLIDE_PROBE_R > 0.2 && WALL_SLIDE_PROBE_R < 0.5,
    `WALL_SLIDE_PROBE_R=${WALL_SLIDE_PROBE_R}`);
}

// --- (2) diagonal-wall slide probe on the real map --------------------------
// The OLD move (replicated inline: single X-then-Y step, no slide) and
// the NEW move (the real helper). Both hold a FIXED direction for 2s
// at walk speed, starting 0.4m outside a diagonal wall (edge 15-75
// deg from the x-axis, >= 4m long), heading 45 deg between the inward
// normal and the wall tangent — i.e. into the wall while wanting to
// slide along it. Doors closed, so nobody can enter through a door.
const oldMove = (px, py, dx, dy, step, blocked = isBlockedClosed) => {
  const nx = px + dx * step;
  if (!blocked(nx, py)) px = nx;
  const ny = py + dy * step;
  if (!blocked(px, ny)) py = ny;
  return [px, py];
};
const newMove = (px, py, dx, dy, step, blocked = isBlockedClosed) =>
  moveAxisSeparated(px, py, dx, dy, step, blocked);
const holdWalk = (sx, sy, vx, vy, move, seconds = 2, dt = 1 / 60, speed = 4.2) => {
  let px = sx, py = sy, entered = false;
  const frames = Math.round(seconds / dt);
  for (let f = 0; f < frames; f++) {
    [px, py] = move(px, py, vx, vy, speed * dt);
    if (insideBuilding(px, py) >= 0) { entered = true; break; }
  }
  return { disp: Math.hypot(px - sx, py - sy), entered, end: [px, py] };
};
const centroid = (poly) => { let x = 0, y = 0; for (const [a, b] of poly) { x += a; y += b; } return { x: x / poly.length, y: y / poly.length }; };
const diagonalWalls = [];
for (let i = 0; i < map.buildings.length; i++) {
  const b = map.buildings[i];
  const c = centroid(b.poly);
  for (let e = 0; e < b.poly.length; e++) {
    const [x1, y1] = b.poly[e]; const [x2, y2] = b.poly[(e + 1) % b.poly.length];
    const ex = x2 - x1, ey = y2 - y1; const len = Math.hypot(ex, ey);
    if (len < 4) continue;
    const ang = Math.atan2(ey, ex) * 180 / Math.PI;
    const a = Math.abs(((ang % 90) + 90) % 90);
    if (a < 15 || a > 75) continue;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const ux = ex / len, uy = ey / len;
    let nx = -uy, ny = ux;
    if ((mx - c.x) * nx + (my - c.y) * ny < 0) { nx = -nx; ny = -ny; }
    diagonalWalls.push({ bIdx: i, mx, my, ux, uy, nx, ny, x1, y1, x2, y2 });
  }
}
// Deterministic subsample: every 25th wall, max 4 trials per building,
// both tangent signs — ~240 trials, a few seconds (the full 9620-trial
// baseline probe measured OLD stuck 57.6% / NEW stuck 0.6%, mean
// tangent progress 0.99m -> 3.34m, 0 entries either way).
const sample = diagonalWalls.filter((_, i) => i % 25 === 0);
{
  let trials = 0, oldStuck = 0, newStuck = 0, oldEntered = 0, newEntered = 0;
  let oldTangent = 0, newTangent = 0;
  const perBuilding = new Map();
  for (const w of sample) {
    const cnt = perBuilding.get(w.bIdx) || 0;
    if (cnt >= 4) continue;
    perBuilding.set(w.bIdx, cnt + 1);
    for (const sgn of [1, -1]) {
      let vx = -w.nx + sgn * w.ux, vy = -w.ny + sgn * w.uy;
      const vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
      const sx = w.mx + w.nx * 0.4, sy = w.my + w.ny * 0.4;
      if (insideBuilding(sx, sy) >= 0 || insideWater(sx, sy)) continue;
      if (isBlockedClosed(sx, sy)) continue;
      trials++;
      const o = holdWalk(sx, sy, vx, vy, oldMove);
      const n = holdWalk(sx, sy, vx, vy, newMove);
      if (o.disp < 0.5) oldStuck++;
      if (n.disp < 0.5) newStuck++;
      if (o.entered) oldEntered++;
      if (n.entered) newEntered++;
      oldTangent += Math.abs((o.end[0] - sx) * w.ux + (o.end[1] - sy) * w.uy);
      newTangent += Math.abs((n.end[0] - sx) * w.ux + (n.end[1] - sy) * w.uy);
    }
  }
  check('2 OLD move is stuck on diagonal walls (bug reproduced, >35% of approaches)',
    trials > 100 && oldStuck / trials > 0.35,
    `old stuck ${oldStuck}/${trials} (${(100 * oldStuck / trials).toFixed(1)}%)`);
  check('2 NEW move is almost never stuck on diagonal walls (<5%)',
    hasSlide && trials > 100 && newStuck / trials < 0.05,
    `new stuck ${newStuck}/${trials} (${(100 * newStuck / trials).toFixed(1)}%)`);
  check('2 NEW move slides along the wall (mean tangent progress > 3m in 2s)',
    hasSlide && trials > 100 && newTangent / trials > 3.0,
    `new mean tangent ${(newTangent / trials).toFixed(2)}m vs old ${(oldTangent / trials).toFixed(2)}m`);
  check('2 NEW move never enters a closed building while sliding',
    hasSlide && newEntered === 0, `${newEntered}/${trials} entered`);
  check('2 OLD move never enters a closed building either (sanity: the probe is airtight)',
    oldEntered === 0, `${oldEntered}/${trials} entered`);
}

// --- (3) head-on: the slide must never push the player INTO the wall ----
// Walking straight into a wall (direction = inward normal) must never
// penetrate the wall band: the slide magnitude is the tangential
// component (0 head-on), so the player walks up to the band and stops
// there. (Displacement alone is the wrong metric here — the approach
// from 0.4m out is real movement, and a wall at 15-75 deg still lets
// one axis slide along it — so this asserts the invariant that
// matters: the minimum distance to the wall edge over the walk stays
// outside the 0.25m band, and nobody enters.)
{
  let trials = 0, entered = 0, minD = Infinity;
  for (const w of sample.slice(0, 60)) {
    const sx = w.mx + w.nx * 0.4, sy = w.my + w.ny * 0.4;
    if (insideBuilding(sx, sy) >= 0 || insideWater(sx, sy)) continue;
    if (isBlockedClosed(sx, sy)) continue;
    trials++;
    let px = sx, py = sy;
    for (let f = 0; f < 60; f++) {
      [px, py] = newMove(px, py, -w.nx, -w.ny, 4.2 / 60);
      minD = Math.min(minD, distToSegment(px, py, w.x1, w.y1, w.x2, w.y2));
      if (insideBuilding(px, py) >= 0) { entered++; break; }
    }
  }
  check('3 head-on into a wall: never penetrates the 0.25m wall band',
    hasSlide && trials > 20 && minD >= 0.24, `min distance to the wall edge=${minD.toFixed(3)}m over ${trials} walks`);
  check('3 head-on into a wall: never enters',
    hasSlide && entered === 0, `${entered}/${trials} entered`);
}

// --- (4) low FPS + run speed: slide at zombie/knockback pace ---------------
// Same diagonal-wall probe at run speed 6.5 m/s, dt=0.1 (10 FPS — the
// eye-fix3 tunnel regime): the slide substeps at <=0.2m, so it still
// cannot jump the band, and it still un-sticks the walker.
{
  let trials = 0, stuck = 0, entered = 0;
  const perBuilding = new Map();
  for (const w of sample) {
    const cnt = perBuilding.get(w.bIdx) || 0;
    if (cnt >= 4) continue;
    perBuilding.set(w.bIdx, cnt + 1);
    for (const sgn of [1, -1]) {
      let vx = -w.nx + sgn * w.ux, vy = -w.ny + sgn * w.uy;
      const vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
      const sx = w.mx + w.nx * 0.4, sy = w.my + w.ny * 0.4;
      if (insideBuilding(sx, sy) >= 0 || insideWater(sx, sy)) continue;
      if (isBlockedClosed(sx, sy)) continue;
      trials++;
      const r = holdWalk(sx, sy, vx, vy, newMove, 2, 0.1, 6.5);
      if (r.disp < 0.5) stuck++;
      if (r.entered) entered++;
    }
  }
  check('4 run speed at dt=0.1: almost never stuck (<5%)',
    hasSlide && trials > 100 && stuck / trials < 0.05,
    `stuck ${stuck}/${trials}`);
  check('4 run speed at dt=0.1: never enters a closed building',
    hasSlide && entered === 0, `${entered}/${trials} entered`);
}

// --- (5) doors still work: entries only via a door passage -----------------
// Walks toward building centres with doors OPEN (eye-fix3 sweep shape,
// smaller sample): the slide must not let anyone in except through
// the (open) door passage.
const interiorPoint = (b) => {
  const c = centroid(b.poly); if (pointInPoly(c.x, c.y, b.poly)) return c;
  const bb = polyBBox(b.poly); const cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
  if (pointInPoly(cx, cy, b.poly)) return { x: cx, y: cy };
  for (let gy = bb.minY + 0.5; gy < bb.maxY; gy += 0.5) for (let gx = bb.minX + 0.5; gx < bb.maxX; gx += 0.5) if (pointInPoly(gx, gy, b.poly)) return { x: gx, y: gy };
  return null;
};
const pushOutside = (sx, sy, dx, dy) => {
  for (let k = 0; k < 60; k++) {
    if (insideBuilding(sx, sy) < 0) {
      // outside every building and >=0.3m from the nearest wall
      let ok = true;
      for (const i of buildingsNear(sx, sy)) {
        if (distToBoundary(sx, sy, map.buildings[i]) < 0.3) { ok = false; break; }
      }
      if (ok) return [sx, sy];
    }
    sx += dx; sy += dy;
  }
  return null;
};
{
  const DIRS8 = [[0, -1], [0.7071, -0.7071], [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071]];
  let walks = 0, entries = 0, via = 0;
  for (let i = 0; i < 20; i++) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    const c = interiorPoint(b); if (!c) continue;
    const radius = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) / 2 + 3;
    for (let ai = 0; ai < 8; ai++) {
      const [dx, dy] = DIRS8[ai];
      const start = pushOutside(c.x + dx * radius, c.y + dy * radius, dx, dy);
      if (!start) continue;
      walks++;
      let px = start[0], py = start[1];
      const path = [[px, py]];
      for (let s = 0; s < 80; s++) {
        const ddx = c.x - px, ddy = c.y - py; const len = Math.hypot(ddx, ddy);
        if (len < 0.05) break;
        [px, py] = moveAxisSeparated(px, py, ddx / len, ddy / len, 6.5 * 0.05, (x, y) => isBlockedOpen(x, y));
        path.push([px, py]);
        const inside = insideBuilding(px, py);
        if (inside >= 0) {
          entries++;
          const door = getDoor(inside);
          if (path.some(([x, y]) => pointInDoorPassage(x, y, door))) via++;
          break;
        }
      }
    }
  }
  check('5 doors open: entries happen, but ONLY via a door passage',
    hasSlide && entries > 0 && via === entries, `${via}/${entries} via passage, ${walks} walks`);
}

// --- (6) open-space identity: the slide never changes free movement --------
{
  const free = () => false;
  let identical = 0, compared = 0;
  const rng = mulberry32(20261207);
  for (let n = 0; n < 200; n++) {
    let x1 = rng() * 100, y1 = rng() * 100, x2 = x1, y2 = y1;
    const a = rng() * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    const step = 0.05 + rng() * 1.5;
    [x1, y1] = oldMove(x1, y1, dx, dy, step, free);
    [x2, y2] = moveAxisSeparated(x2, y2, dx, dy, step, free);
    compared++;
    // Multi-substep moves accumulate floating-point rounding, so the
    // comparison is within 1e-9, not bit-exact (a step < 0.2m is a
    // single substep and IS bit-exact — see check_eyefix3).
    if (Math.abs(x1 - x2) < 1e-9 && Math.abs(y1 - y2) < 1e-9) identical++;
  }
  check('6 unobstructed movement is identical to the old move (no behaviour change in the open)',
    compared > 0 && identical === compared, `${identical}/${compared} identical`);
}

// --- (7) the game still routes player + zombie + knockback through it ------
check('7 source: movePlayer uses moveAxisSeparated',
  mapSceneSrc.includes('moveAxisSeparated(this.player.x, this.player.y, dx / len, dy / len, step,'), 'player move bypasses the helper');
check('7 source: zombie movement uses moveAxisSeparated',
  mapSceneSrc.includes('moveAxisSeparated(z.x, z.y, mx, my, step,'), 'zombie move bypasses the helper');
check('7 source: knockbacks use moveAxisSeparated',
  (mapSceneSrc.match(/moveAxisSeparated\(z\.x, z\.y, kx, ky,/g) || []).length === 2, 'knockback bypasses the helper');
check('7 source: interior.ts documents the GĐ50 dead-stop case',
  interiorSrc.includes('GĐ50'), 'no GĐ50 comment in interior.ts');

console.log(fail ? `\n${fail}/${total} WALLSLIDE CHECKS FAILED` : `\nALL WALLSLIDE CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
