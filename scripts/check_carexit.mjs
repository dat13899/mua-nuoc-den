import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ48 self-check (node, no browser): 2 known car edge cases from
// eye-fix3 + the narrow-landscape driving-button overlap.
// (1) Car exit: the old exitCar only checked `isBlocked` when choosing
//     where to step out, and buildings are hollow shells (only the
//     0.5m wall band blocks), so a spot inside a house interior passed
//     `!isBlocked` and the player stepped out INTO the house — 7/100
//     sampled cars parked next to a house on the real map. The fix
//     (findExitSpot in vehicles.ts) also requires `!insideBuilding`,
//     tries widening rings when the 8 primary spots are bad, and
//     returns null when the car is boxed in — then the player stays in
//     the car (non-forced) instead of being placed anywhere.
// (2) Car-vs-zombie knockback: the old 2m sideways jump could land the
//     zombie INSIDE a house (138/400 sampled pushes, 123 of them
//     through a solid wall, not a door) — a 2m step jumps the 0.5m wall
//     band. The fix substeps the push with moveAxisSeparated (<=0.2m,
//     eye-fix3 precedent) so the zombie slides along the wall and
//     stops at its edge; entering through a DOOR is still allowed
//     (doors are real openings — zombies walk through them).
// (3) Narrow landscape while driving: when the panel row folded to a
//     3+2 grid, its bottom row sat on top of the driving buttons
//     (Đèn/Đổ xăng) at 500x390 S/M, and at 700x390 L the bottom gap was
//     too narrow so Đèn overlapped CHẠY and Đổ xăng overlapped Uống.
//     The fix hides the panel row while driving when the layout folds
//     (the 5 panel buttons are reachable again after stopping / getting
//     out) and puts the driving pair on the panel band at panel size;
//     when the row fits, the pair stays in the bottom gap, and Ăn/Uống
//     hide while driving if the gap cannot fit the pair at full size
//     (still reachable via inventory I).
// Run: node scripts/check_carexit.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'carexit-bundle.mjs');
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

const {
  computeDoor, pointInDoorPassage, distToBoundary, pointInPoly, polyBBox,
  distToSegment, moveAxisSeparated, MOVE_SUBSTEP_MAX, mulberry32,
  findExitSpot, exitSpots, touchLayout, touchExclusionZones,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const vehiclesSrc = readFileSync('src/vehicles.ts', 'utf8');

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
// Doors closed: the scene's default (a door only opens when the player
// opens it), so the wall band is solid except at a door passage.
const isBlocked = (x, y) => {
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
// Did the X-then-Y path (how moveAxisSeparated moves) from (x0,y0) to
// (x1,y1) cross a door passage? Sampled at 0.05m along both legs.
const crossedDoorL = (x0, y0, x1, y1) => {
  const legs = [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]]];
  for (const [[ax, ay], [bx, by]] of legs) {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.05);
    for (let s = 0; s <= steps; s++) {
      const x = ax + (bx - ax) * (s / steps), y = ay + (by - ay) * (s / steps);
      for (const i of buildingsNear(x, y)) if (pointInDoorPassage(x, y, getDoor(i))) return true;
    }
  }
  return false;
};
const inBounds = (c, W, H) => c.x - c.r >= -0.5 && c.x + c.r <= W + 0.5 && c.y - c.r >= -0.5 && c.y + c.r <= H + 0.5;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// --- (1) car exit ------------------------------------------------------------
const hasExitSearch = typeof findExitSpot === 'function' && typeof exitSpots === 'function';
check('1 findExitSpot + exitSpots exist in vehicles.ts', hasExitSearch,
  `findExitSpot=${typeof findExitSpot} exitSpots=${typeof exitSpots}`);
check('1 exitCar calls findExitSpot (wired)', mapSceneSrc.includes('const spot = findExitSpot('),
  'exitCar still uses the old inline spots loop');
check('1 exitCar keeps the player in the car when no spot (non-forced)',
  mapSceneSrc.includes('Không có chỗ xuống xe — xe kẹt sát tường'),
  'stay-in-car notice missing');
check('1 forced fallback guards the road point with insideBuilding',
  mapSceneSrc.includes('if (this.insideBuilding(px, py) >= 0)'),
  'nearestRoadPoint result used unchecked');
check('1 vehicles.ts documents the old exit bug (7/100)', vehiclesSrc.includes('7/100'),
  'GĐ48 comment missing from vehicles.ts');

// Cars parked roadside next to a house: same sampler as the baseline
// probe (seed 20261206) — the old rule placed the player inside a
// house for 7/100 of these cars.
const sampleCarsNearHouses = (seed, count) => {
  const rng = mulberry32(seed);
  const cars = [];
  let tries = 0;
  while (cars.length < count && tries++ < 20000) {
    const r = map.roads[Math.floor(rng() * map.roads.length)];
    if (r.pts.length < 2) continue;
    const s = Math.floor(rng() * (r.pts.length - 1));
    const [x1, y1] = r.pts[s]; const [x2, y2] = r.pts[s + 1];
    const len = Math.hypot(x2 - x1, y2 - y1); if (len < 2) continue;
    const t = rng(); const bx = x1 + (x2 - x1) * t, by = y1 + (y2 - y1) * t;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const side = rng() < 0.5 ? 1 : -1;
    const off = (r.w || 6) / 2 + 1.3;
    const cx = bx + nx * off * side, cy = by + ny * off * side;
    if (insideBuilding(cx, cy) >= 0 || insideWater(cx, cy)) continue;
    let nearB = false;
    for (const i of buildingsNear(cx, cy)) {
      const b = map.buildings[i]; const bb = polyBBox(b.poly);
      if (cx > bb.minX - 6 && cx < bb.maxX + 6 && cy > bb.minY - 6 && cy < bb.maxY + 6) { nearB = true; break; }
    }
    if (!nearB) continue;
    cars.push({ x: cx, y: cy, angle: Math.atan2(y2 - y1, x2 - x1) + (rng() - 0.5) * 0.2 });
  }
  return cars;
};
{
  const cars = sampleCarsNearHouses(20261206, 100);
  // BUG REPRODUCTION (old rule, replicated here — inline geometry so
  // this assert also runs on the old master, where exitSpots does not
  // exist yet): first primary spot that is merely unblocked — must
  // place the player inside a house for at least one of these cars,
  // or the bug never existed.
  const oldExitSpots = (cx, cy, angle) => {
    const fx = Math.cos(angle), fy = Math.sin(angle), px = -fy, py = fx;
    return [
      [cx + px * 2.5, cy + py * 2.5], [cx - px * 2.5, cy - py * 2.5],
      [cx - fx * 4, cy - fy * 4], [cx + fx * 4, cy + fy * 4],
      [cx + px * 2.5 + fx * 2, cy + py * 2.5 + fy * 2],
      [cx - px * 2.5 - fx * 2, cy - py * 2.5 - fy * 2],
      [cx + px * 2.5 - fx * 2, cy + py * 2.5 - fy * 2],
      [cx - px * 2.5 + fx * 2, cy - py * 2.5 + fy * 2],
    ];
  };
  let oldInside = 0;
  for (const c of cars) {
    for (const [sx, sy] of oldExitSpots(c.x, c.y, c.angle)) {
      if (!isBlocked(sx, sy)) {
        if (insideBuilding(sx, sy) >= 0) oldInside++;
        break;
      }
    }
  }
  check('1 OLD exit rule places the player inside a house (bug reproduced)',
    oldInside >= 1, `${oldInside}/100 cars`);
  if (hasExitSearch) {
    let placed = 0, bad = 0, nulls = 0, unjustifiedNull = 0;
    for (const c of cars) {
      const spot = findExitSpot(c.x, c.y, c.angle,
        (x, y) => isBlocked(x, y), (x, y) => insideBuilding(x, y) >= 0);
      if (!spot) {
        nulls++;
        // a null is only justified if EVERY candidate is bad
        const cands = [...exitSpots(c.x, c.y, c.angle)];
        for (let r = 3; r <= 8; r++) for (let k = 0; k < 8; k++) {
          const a = c.angle + (k * Math.PI) / 4;
          cands.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]);
        }
        if (cands.some(([x, y]) => !isBlocked(x, y) && insideBuilding(x, y) < 0)) unjustifiedNull++;
        continue;
      }
      placed++;
      if (insideBuilding(spot.x, spot.y) >= 0 || isBlocked(spot.x, spot.y)) bad++;
    }
    check('1 NEW exit rule: 100/100 spots outside a house + unblocked',
      placed === 100 && bad === 0, `placed=${placed} bad=${bad} nulls=${nulls}`);
    check('1 NEW exit rule: no unjustified null (a null means truly boxed in)',
      unjustifiedNull === 0, `${unjustifiedNull} unjustified nulls`);
    // The refactor must not have moved the 8 primary spots.
    let geomOk = true;
    for (const c of cars.slice(0, 10)) {
      const a = exitSpots(c.x, c.y, c.angle);
      const b = oldExitSpots(c.x, c.y, c.angle);
      if (a.length !== b.length || a.some(([x, y], i) => Math.abs(x - b[i][0]) > 1e-9 || Math.abs(y - b[i][1]) > 1e-9)) geomOk = false;
    }
    check('1 exitSpots keeps the old 8 primary spots (same geometry)',
      geomOk, 'primary spots moved');
  } else {
    check('1 NEW exit rule (skipped: findExitSpot missing)', false, 'old code');
    check('1 NEW exit rule null justification (skipped)', false, 'old code');
    check('1 exitSpots keeps the old 8 primary spots (skipped)', false, 'old code');
  }
  // Adversarial: car parked parallel 1m from a wall — the driver's
  // side spot is inside the house under the old rule.
  const rngA = mulberry32(4242);
  let advPlaced = 0, advInside = 0;
  for (let n = 0; n < 100; n++) {
    const b = map.buildings[Math.floor(rngA() * map.buildings.length)];
    const bb = polyBBox(b.poly);
    const edge = Math.floor(rngA() * 4);
    let cx, cy, ang;
    if (edge === 0) { cx = bb.minX + rngA() * (bb.maxX - bb.minX); cy = bb.minY - 1; ang = 0; }
    else if (edge === 1) { cx = bb.minX + rngA() * (bb.maxX - bb.minX); cy = bb.maxY + 1; ang = 0; }
    else if (edge === 2) { cx = bb.minX - 1; cy = bb.minY + rngA() * (bb.maxY - bb.minY); ang = Math.PI / 2; }
    else { cx = bb.maxX + 1; cy = bb.minY + rngA() * (bb.maxY - bb.minY); ang = Math.PI / 2; }
    if (insideBuilding(cx, cy) >= 0) continue;
    if (!hasExitSearch) continue;
    const spot = findExitSpot(cx, cy, ang,
      (x, y) => isBlocked(x, y), (x, y) => insideBuilding(x, y) >= 0);
    if (!spot) continue;
    advPlaced++;
    if (insideBuilding(spot.x, spot.y) >= 0) advInside++;
  }
  check('1 NEW exit rule adversarial (car 1m from a wall): 0 inside',
    hasExitSearch && advInside === 0 && advPlaced > 0,
    `placed=${advPlaced} inside=${advInside}`);
}

// --- (2) car-vs-zombie knockback ---------------------------------------------
check('2 runOverZombie substeps the 2m knockback (wired)',
  mapSceneSrc.includes('moveAxisSeparated(z.x, z.y, px * side, py * side, 2,'),
  'runOverZombie still does the instant 2m jump');
check('2 substep cap is 0.2m (the mechanism that makes the push dt-proof)',
  typeof MOVE_SUBSTEP_MAX === 'number' && MOVE_SUBSTEP_MAX <= 0.2,
  `MOVE_SUBSTEP_MAX=${MOVE_SUBSTEP_MAX}`);
// Zombies standing just outside a wall (0.3-1.5m), pushed 2m sideways
// in 8 directions — same sampler as the baseline probe (seed 777).
{
  const DIRS8 = [[0, -1], [0.7071, -0.7071], [1, 0], [0.7071, 0.7071],
    [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071]];
  const starts = [];
  const rng2 = mulberry32(777);
  for (let n = 0; n < 400 && starts.length < 50; n++) {
    const b = map.buildings[Math.floor(rng2() * map.buildings.length)];
    const bb = polyBBox(b.poly);
    const cx = bb.minX + rng2() * (bb.maxX - bb.minX);
    const cy = bb.minY + rng2() * (bb.maxY - bb.minY);
    if (insideBuilding(cx, cy) >= 0) continue;
    let dmin = Infinity;
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i]; const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      dmin = Math.min(dmin, distToSegment(cx, cy, x1, y1, x2, y2));
    }
    if (dmin < 0.3 || dmin > 1.5) continue;
    starts.push([cx, cy]);
  }
  // BUG REPRODUCTION (old rule, replicated here): the instant 2m jump
  // lands the zombie inside a house through a SOLID WALL — the
  // destination is merely unblocked, and house interiors are
  // unblocked. Must happen at least once, or the bug never existed.
  let oldJumps = 0, oldInside = 0, oldThroughWall = 0;
  for (const [cx, cy] of starts) {
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      oldJumps++;
      if (!isBlocked(nx, ny) && insideBuilding(nx, ny) >= 0) {
        oldInside++;
        if (!crossedDoorL(cx, cy, nx, ny)) oldThroughWall++;
      }
    }
  }
  check('2 OLD 2m jump lands zombies inside houses through walls (bug reproduced)',
    oldThroughWall >= 1, `${oldThroughWall}/${oldJumps} through a wall (${oldInside} inside total)`);
  // NEW rule: the substepped push never ends inside a house unless
  // the path crossed a door passage (a real opening).
  let pushes = 0, insideNoDoor = 0, insideViaDoor = 0, moved = 0;
  for (const [cx, cy] of starts) {
    for (const [dx, dy] of DIRS8) {
      const [kx, ky] = moveAxisSeparated(cx, cy, dx, dy, 2, (x, y) => isBlocked(x, y));
      pushes++;
      if (insideBuilding(kx, ky) >= 0) {
        if (crossedDoorL(cx, cy, kx, ky)) insideViaDoor++;
        else insideNoDoor++;
      }
      if (Math.hypot(kx - cx, ky - cy) > 0.01) moved++;
    }
  }
  check('2 NEW substepped push: 0 end inside a house except via a door',
    insideNoDoor === 0, `${insideNoDoor}/${pushes} through a wall (${insideViaDoor} via a door)`);
  check('2 NEW substepped push still moves the zombie in most directions',
    moved >= pushes * 0.75, `moved=${moved}/${pushes}`);
}

// --- (3) narrow-landscape driving layout -------------------------------------
check('3 grid hides the panel row + tail while driving (touch.ts)',
  touchSrc.includes('GĐ48: khi lái thì KHÔNG vẽ lưới'),
  'grid branch still draws the panel row while driving');
check('3 bottom gap hides Ăn/Uống while driving when too narrow (touch.ts)',
  touchSrc.includes('quickHiddenWhileDriving'),
  'eat/drink never hide while driving');
check('3 panel-band pair takes the panel-button size (touch.ts)',
  touchSrc.includes('Cặp nút lấy CỠ NÚT PANEL'),
  'panel-band pair still uses smallR');
{
  // check_mobile's rules, applied to the narrow widths it never tested:
  // every pair of circles needs 4px clearance, every button in bounds,
  // no button over the HUD/stats zones, driving buttons at full size
  // on the bottom gap (56/64/73px by size) and at panel size (>=56px)
  // on the panel band (grid case).
  const minDiam = { S: 56, M: 64, L: 73 };
  const noInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  let driveChecks = 0, driveBad = 0, driveBadDetail = '';
  let gridPairOk = 0, gridPairTotal = 0, singleRowOk = 0, singleRowTotal = 0;
  let footGridOk = 0, footGridTotal = 0;
  for (const [W, H] of [[390, 844], [500, 390], [600, 390], [650, 390], [700, 390], [778, 390], [844, 390]]) {
    for (const size of ['S', 'M', 'L']) {
      for (const left of [false, true]) {
        const L = touchLayout(W, H, size, left, true, 0, noInsets);
        const circles = [];
        if (L.joystick) circles.push(['joystick', L.joystick]);
        if (L.run) circles.push(['run', L.run]);
        if (L.attack) circles.push(['attack', L.attack]);
        if (L.interact) circles.push(['interact', L.interact]);
        if (L.headlights) circles.push(['headlights', L.headlights]);
        if (L.refuel) circles.push(['refuel', L.refuel]);
        for (const b of L.quickRow) circles.push([`quick:${b.action}`, b]);
        for (const b of L.panelRow) circles.push([`panel:${b.action}`, b]);
        const gridCase = L.panelRow.length === 0;
        const floor = gridCase ? 56 : minDiam[size];
        for (const n of ['headlights', 'refuel']) {
          const c = L[n];
          driveChecks++;
          let bad = '';
          if (!c) bad = `${n} missing`;
          else if (!inBounds(c, W, H)) bad = `${n} out of bounds`;
          else if (2 * c.r < floor - 0.5) bad = `${n} diameter ${(2 * c.r).toFixed(1)}px < ${floor}px`;
          else {
            for (const z of touchExclusionZones(W)) {
              const nx = Math.max(z.x, Math.min(c.x, z.x + z.w));
              const ny = Math.max(z.y, Math.min(c.y, z.y + z.h));
              if (Math.hypot(c.x - nx, c.y - ny) < c.r - 0.5) { bad = `${n} overlaps HUD/stats zone`; break; }
            }
          }
          if (!bad) {
            for (let i = 0; i < circles.length; i++) {
              for (let j = i + 1; j < circles.length; j++) {
                const [na, a] = circles[i]; const [nb, b] = circles[j];
                if ((na === n || nb === n) && dist(a, b) < a.r + b.r + 4 - 0.5) {
                  bad = `${na} overlaps ${nb}`;
                }
              }
            }
          }
          if (bad) {
            driveBad++;
            if (!driveBadDetail) driveBadDetail = `${W}x${H} ${size}${left ? ' LH' : ''}: ${bad}`;
          }
        }
        // Structural: grid+driving puts the pair exactly on the first
        // two panel slots (headlights anchored on slot 0, refuel one
        // slot-step to its right — or to its left in left-handed mode,
        // where the layout mirrors).
        const foot = touchLayout(W, H, size, left, false, 0, noInsets);
        const footGrid = foot.panelRow.length === 5
          && new Set(foot.panelRow.map((b) => b.y)).size === 2;
        if (gridCase && footGrid) {
          gridPairTotal++;
          const r = L.headlights.r;
          const step = 2 * (r + 8);
          const ok = Math.abs(L.headlights.x - foot.panelRow[0].x) < 0.5
            && Math.abs(L.headlights.y - foot.panelRow[0].y) < 0.5
            && Math.abs(L.refuel.y - foot.panelRow[0].y) < 0.5
            && (Math.abs(L.refuel.x - (foot.panelRow[0].x + step)) < 0.5
              || Math.abs(L.refuel.x - (foot.panelRow[0].x - step)) < 0.5);
          if (ok) gridPairOk++;
        }
        // Structural: when the row fits, it stays a full 5-button row
        // and the pair sits BELOW it (bottom gap, as before).
        if (!gridCase) {
          singleRowTotal++;
          if (L.panelRow.length === 5 && L.headlights.y > L.panelRow[0].y) singleRowOk++;
        }
        // Regression: hiding is driving-only — on foot the grid still
        // shows at narrow widths.
        if (footGrid) {
          footGridTotal++;
          if (foot.panelRow.length === 5) footGridOk++;
        }
      }
    }
  }
  check('3 driving buttons: no overlap / in bounds / outside HUD zones / full size',
    driveBad === 0, `${driveBad}/${driveChecks} bad (${driveBadDetail})`);
  check('3 grid+driving: pair sits exactly on the first two panel slots',
    gridPairTotal > 0 && gridPairOk === gridPairTotal,
    `${gridPairOk}/${gridPairTotal} slots matched`);
  check('3 single-row+driving: full 5-button panel row, pair below it',
    singleRowTotal > 0 && singleRowOk === singleRowTotal,
    `${singleRowOk}/${singleRowTotal} layouts`);
  check('3 on-foot grid still shows at narrow widths (hiding is driving-only)',
    footGridTotal > 0 && footGridOk === footGridTotal,
    `${footGridOk}/${footGridTotal} layouts`);
}

console.log(fail ? `\n${fail}/${total} CAREXIT CHECKS FAILED` : `\nALL CAREXIT CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
