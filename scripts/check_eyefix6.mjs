import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// eye-fix6 self-check (node, no browser): verifies the 3 items from the
// parent's cloud-browser eye-check (23:27-23:56, live master 7af17fa).
// (1) North-side roof illusion — STILL NOT FIXED on eye-fix5. The browser
//     pressed the character against the north wall of a small house
//     (grey-green/olive roof, pale green-beige walls, spawn area) and at
//     3x zoom the whole body read as standing ON a solid grey-green
//     roof. Eye-fix5 hid the roof when faded, and the parent verified
//     the fix IS in the live bundle — so the cause is NOT a stale build
//     and NOT a roof polygon. The eye-fix6 probes found the real cause:
//     (a) the FADED WALLS still cover the player's whole sprite. A
//     faded wall is pale beige at 0.5 over green grass = grey-green /
//     olive (#b8a888 @0.5 over #6a8f4f = #919c6c) — exactly the "roof"
//     colour the browser reported — and the probe found 107 wall-hits
//     along b1399's north wall alone (feet to head, all from the house's
//     OWN faded walls, 0 from neighbours, 0 solid). (2026-12-07 map
//     regen: that house is now b1395; b1400 is now b1396, b1401 is now
//     b1397 — resolved by nearest centroid in the code below.) A large grey-green
//     surface drawn OVER the player reads as a roof under them. (b) the
//     fade MISSED the east/west ends of a north wall: the player's
//     screen X sits just outside the building's X range there (probe:
//     131/1629 hug positions did not fade, e.g. b1399 (now b1395) at (23.78, 31.72)
//     — pScreen.x 0.9px past sMaxX), so the roof was drawn SOLID right
//     next to the player. Fix: (i) a faded building is drawn BEFORE the
//     player (item depth = pDepth - 0.5), so the player is always on
//     top of a faded building, visibly on grass in front of it; (ii)
//     the fade's X range gets the same 30px margin as the top
//     (sMinY - 30), closing the corner gap. The source asserts below
//     FAIL on the old code.
// (2) Roof colour still changes: the same cause as (1). The "roof"
//     changing brown <-> olive is the fade turning on/off: the walls
//     (and the roof, where it was drawn solid at a corner) change
//     apparent colour when the fade blends them with grass. With the
//     fix, a faded building never covers the player and never shows a
//     solid roof at a corner, so there is no surface under the player
//     left to change colour. No separate code change; covered by the
//     same asserts as (1) plus the fade-blend determinism asserts from
//     eye-fix5 (roof colour itself is a deterministic Knuth hash).
// (4) Zombie count numerator exceeds the denominator ("Zombie còn"
//     40/40 -> 42/60 -> 57/60 -> 60/60 -> 62/60 -> 77/80): NOT A BUG
//     (no code change). The HUD is `Zombie còn: ${aliveN}/${POP.cap}`
//     with POP.cap a constant, and alive can never exceed it: the
//     initial spawn (hordes + scattered, capped at the initial count)
//     is <= cap on every difficulty, and the respawn trickle is clamped
//     to cap - alive (eye-fix2). The browser misread the denominator
//     "80" as "60" (and once "40") — the same misread the parent already
//     documented ("/80" as "/60"). The asserts below prove the invariant
//     from the real constants, deriving the numbers from the bundle so
//     the check survives the zombie-density rebase (cap/initial may
//     change; the invariant alive <= cap must not).
// (5) No wall sliding: the mechanism WORKS (axis-separated substepped
//     move, eye-fix3) — the probe shows full 4.2m slides along an
//     axis-aligned north wall (b1400) both ways, and along a slanted
//     north wall in the direction the wall recedes (b1399 west). The
//     narrow limitation is a slanted wall in the "uphill" direction:
//     sliding east along b1399's slanted north wall closes the 0.25m
//     wall band after ~1m (the wall's y drops 1m over 15m of x), and at
//     the west end the corner wall blocks the other way — which is the
//     browser's spot (pressed at the north-west corner). No movement
//     code change: a wall-following fix would risk the eye-fix3
//     airtightness guarantee, and the mechanism demonstrably slides in
//     the common cases. Recorded here as a known limitation. (House
//     indices in this section are the new ones: b1396 = old b1400,
//     b1395 = old b1399.)
// Run: node scripts/check_eyefix6.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'eyefix6-bundle.mjs');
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
  computeDoor, pointInDoorPassage, pointInPoly, polyBBox, distToSegment,
  distToBoundary, moveAxisSeparated, worldToScreen, polyCentroid,
  houseDetailFor, rectCorners, roofColorFor,
  POP, SURVIVAL, DIFFICULTY, DIFFICULTY_IDS, zombieCountScaled, respawnBatch,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');

// --- shared map helpers (same wall-band model as the eye-fix3/5 probes) -----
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
const validStart = (sx, sy) => {
  for (let k = 0; k < 30; k++) {
    if (insideBuilding(sx, sy) < 0 && distToNearestWall(sx, sy) >= 0.3) return [sx, sy];
    sy -= 1;
  }
  return null;
};
const walk = (sx, sy, tx, ty, speed, dt, doorOpen, maxT = 6) => {
  let px = sx, py = sy;
  const steps = Math.ceil(maxT / dt);
  let lastDist = Math.hypot(tx - px, ty - py); let stall = 0;
  for (let s = 0; s < steps; s++) {
    const dx = tx - px, dy = ty - py; const len = Math.hypot(dx, dy);
    if (len < 0.05) break;
    [px, py] = moveAxisSeparated(px, py, dx / len, dy / len, speed * dt, (x, y) => isBlocked(x, y, doorOpen));
    if (insideBuilding(px, py) >= 0) return { entered: true, end: [px, py] };
    const d = Math.hypot(tx - px, ty - py);
    if (d > lastDist - 0.001) { if (++stall > Math.ceil(0.4 / dt)) break; } else stall = 0;
    lastDist = d;
  }
  return { entered: false, end: [px, py] };
};

// --- (1) the draw list, replicated with the NEW fade logic -----------------
// Replicates MapScene draw(): cull, depth, currentBuilding split, fade
// (X margin + draw-before-player), sort. `oldFade` runs the OLD fade
// condition (no X margin, no depth change) so the check can prove the
// old code had the corner gap.
const buildDrawList = (px, py, oldFade = false) => {
  const current = insideBuilding(px, py);
  const pScreen = worldToScreen(px, py, 0);
  const pDepth = px + py;
  const items = [];
  const fadeDiag = new Map();
  for (const i of buildingsNear(px, py)) {
    const b = map.buildings[i];
    let depth = -Infinity;
    for (const [x, y] of b.poly) depth = Math.max(depth, x + y);
    let alpha = 1, hideRoof = false;
    if (i === current) {
      let minD = Infinity;
      for (const [x, y] of b.poly) minD = Math.min(minD, x + y);
      items.push({ depth: minD, b, bi: i, alpha: 1, part: 'floor' });
      items.push({ depth, b, bi: i, alpha: 1, part: 'walls' });
      continue;
    }
    if (depth > pDepth) {
      let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
      for (const [x, y] of b.poly) {
        for (const z of [0, b.h]) {
          const s = worldToScreen(x, y, z);
          sMinX = Math.min(sMinX, s.x); sMinY = Math.min(sMinY, s.y);
          sMaxX = Math.max(sMaxX, s.x); sMaxY = Math.max(sMaxY, s.y);
        }
      }
      // NEW: X margin +/-30 (same as the top Y margin); OLD: no X margin.
      const inX = oldFade
        ? (pScreen.x >= sMinX && pScreen.x <= sMaxX)
        : (pScreen.x >= sMinX - 30 && pScreen.x <= sMaxX + 30);
      const inY = pScreen.y >= sMinY - 30 && pScreen.y <= sMaxY;
      fadeDiag.set(i, { inX, inY, sMinX, sMaxX, faded: false });
      if (inX && inY) {
        alpha = 0.5; hideRoof = true;
        // NEW: a faded building draws BEFORE the player.
        if (!oldFade) depth = pDepth - 0.5;
        fadeDiag.get(i).faded = true;
      }
    }
    items.push({ depth, b, bi: i, alpha, hideRoof });
  }
  items.push({ depth: pDepth, player: true, alpha: 1 });
  items.sort((a, b2) => a.depth - b2.depth);
  return { items, pScreen, pDepth, current, fadeDiag };
};
// Roof screen polygons for a building item (the real drawBuilding roof
// path: gable slopes or flat poly at z=h; [] when hidden / interior part).
const roofPolys = (it) => {
  if (it.part || it.hideRoof) return [];
  const b = it.b, h = b.h;
  const detail = houseDetailFor(it.bi, b, null);
  const corners = detail.roofStyle === 'gable' ? rectCorners(b.poly) : null;
  if (corners) {
    const [p0, p1, p2, p3] = corners;
    const len = (a, d) => Math.hypot(d[0] - a[0], d[1] - a[1]);
    const mid = (a, d) => [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
    const ridgeZ = h + 1.1;
    let sA, sB, rA, rB;
    if (len(p0, p1) >= len(p1, p2)) { sA = [p0, p1]; sB = [p2, p3]; rA = mid(p1, p2); rB = mid(p3, p0); }
    else { sA = [p1, p2]; sB = [p3, p0]; rA = mid(p2, p3); rB = mid(p0, p1); }
    const slope = (e, r1, r2) => [
      [worldToScreen(e[0][0], e[0][1], h).x, worldToScreen(e[0][0], e[0][1], h).y],
      [worldToScreen(e[1][0], e[1][1], h).x, worldToScreen(e[1][0], e[1][1], h).y],
      [worldToScreen(r1[0], r1[1], ridgeZ).x, worldToScreen(r1[0], r1[1], ridgeZ).y],
      [worldToScreen(r2[0], r2[1], ridgeZ).x, worldToScreen(r2[0], r2[1], ridgeZ).y],
    ];
    return [slope(sA, rA, rB), slope(sB, rB, rA)];
  }
  return [b.poly.map(([x, y]) => { const s = worldToScreen(x, y, h); return [s.x, s.y]; })];
};
// Sprite screen points: feet, mid-body, head, top, and the left/right
// edges at each height (the sprite is 13 scene px wide, 36 tall).
const spritePoints = (pScreen) => {
  const pts = [];
  for (const dy of [0, -7, -14, -21, -28, -36]) {
    for (const dx of [-6.5, 0, 6.5]) pts.push({ x: pScreen.x + dx, y: pScreen.y + dy });
  }
  return pts;
};
// End-to-end: for a player position, does ANY roof polygon in the FINAL
// draw list cover the sprite, and is every faded building drawn BEFORE
// the player (so no faded wall can cover them either)?
const finalDrawCheck = (px, py) => {
  const { items, pScreen, pDepth, current, fadeDiag } = buildDrawList(px, py);
  const pts = spritePoints(pScreen);
  let roofHits = 0; let roofHitInfo = '';
  let fadedAfterPlayer = 0; let fadedAfterInfo = '';
  for (const it of items) {
    if (it.player) continue;
    if (!it.b || it.part) continue;
    if (it.alpha === 0.5 && it.depth >= pDepth) {
      fadedAfterPlayer++;
      if (!fadedAfterInfo) fadedAfterInfo = `b${it.bi} depth=${it.depth} pDepth=${pDepth}`;
    }
    for (const poly of roofPolys(it)) {
      for (const pt of pts) {
        if (pointInPoly(pt.x, pt.y, poly)) {
          roofHits++;
          if (!roofHitInfo) roofHitInfo = `b${it.bi} roof ${roofColorFor(it.b.cat, it.bi).toString(16)} alpha=${it.alpha}`;
        }
      }
    }
  }
  return { roofHits, roofHitInfo, fadedAfterPlayer, fadedAfterInfo, current, fadeDiag, nItems: items.length };
};
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

// --- (1) source: the fix is wired in (these FAIL on the old code) ----------
check('1 source: the fade condition has the X margin (sMinX - 30 / sMaxX + 30)',
  /pScreen\.x >= sMinX - 30 && pScreen\.x <= sMaxX \+ 30/.test(mapSceneSrc),
  'fade condition has no X margin');
check('1 source: a faded building draws before the player (depth = pDepth - 0.5)',
  /depth = pDepth - 0\.5;/.test(mapSceneSrc),
  'fade branch does not lower the depth');
check('1 source: the fade branch still sets alpha 0.5 + hideRoof (eye-fix5 kept)',
  /alpha = 0\.5;\s*\n\s*hideRoof = true;/.test(mapSceneSrc),
  'fade branch does not hide the roof');

// --- (1) the browser scenario, end-to-end ---------------------------------
// The two houses the browser tested: b1399 (green roof, the small house
// at the spawn) and b1400 (red gable roof, door on the north wall) — on
// the OLD map. The 2026-12-07 map regen reordered ALL building indices:
// old b1400 -> b1396, old b1399 -> b1395, old b1401 -> b1397 (all within
// 0.5 m of their old centroids). Resolve by NEAREST CENTROID so the
// next regen remaps automatically (same helper as check_eyefix5).
const findHouseNear = (cx, cy, tol = 5) => {
  let best = -1, bestD = Infinity;
  map.buildings.forEach((b, i) => {
    const c = polyCentroid(b.poly);
    const d = Math.hypot(c.x - cx, c.y - cy);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best < 0 || bestD > tol) {
    throw new Error(`no house near (${cx}, ${cy}) within ${tol} m (nearest ${bestD.toFixed(2)} m) — fixture needs a new recorded centroid`);
  }
  return best;
};
const H1400 = findHouseNear(12.40, 22.60); // old b1400 -> b1396 on the new map
const H1399 = findHouseNear(15.80, 38.80); // old b1399 -> b1395 on the new map
const H1401 = findHouseNear(-7.20, 18.00); // old b1401 -> b1397 on the new map
check('1 fixtures: old b1400/b1399/b1401 resolve to houses near their recorded centroids',
  H1400 >= 0 && H1399 >= 0 && H1401 >= 0, `b1400->b${H1400} b1399->b${H1399} b1401->b${H1401}`);
const northWallProbe = (bIdx) => {
  const b = map.buildings[bIdx];
  const bb = polyBBox(b.poly);
  const dirs = [[0, 1], [0.26, 0.97], [-0.26, 0.97], [0.5, 0.87], [-0.5, 0.87]];
  let n = 0, entered = 0, roofHits = 0, fadedAfter = 0;
  for (let sx = bb.minX - 2; sx <= bb.maxX + 2; sx += 1) {
    for (const [ddx, ddy] of dirs) {
      const st = validStart(sx, bb.minY - 6);
      if (!st) continue;
      n++;
      const r = walk(st[0], st[1], sx + ddx * 20, st[1] + ddy * 20, 4.2, 1 / 60, false);
      if (r.entered) { entered++; continue; }
      const fc = finalDrawCheck(r.end[0], r.end[1]);
      roofHits += fc.roofHits;
      fadedAfter += fc.fadedAfterPlayer;
    }
  }
  return { n, entered, roofHits, fadedAfter };
};
const p1400 = northWallProbe(H1400);
check('1 b1396 (was b1400) north-wall walks: wall airtight, 0 entries with doors closed',
  p1400.entered === 0, `${p1400.entered}/${p1400.n} entered`);
check('1 b1396 north-wall walks: NO roof polygon in the final draw list covers the sprite',
  p1400.roofHits === 0, `${p1400.roofHits} roof hits over ${p1400.n} walks`);
check('1 b1396 north-wall walks: every faded building draws BEFORE the player',
  p1400.fadedAfter === 0, `${p1400.fadedAfter} faded buildings drawn after the player`);
const p1399 = northWallProbe(H1399);
check('1 b1395 (was b1399) north-wall walks: wall airtight, 0 entries with doors closed',
  p1399.entered === 0, `${p1399.entered}/${p1399.n} entered`);
check('1 b1395 north-wall walks: NO roof polygon in the final draw list covers the sprite',
  p1399.roofHits === 0, `${p1399.roofHits} roof hits over ${p1399.n} walks`);
check('1 b1395 north-wall walks: every faded building draws BEFORE the player',
  p1399.fadedAfter === 0, `${p1399.fadedAfter} faded buildings drawn after the player`);
// The corner gap: the exact positions where the OLD fade missed
// (probe4 noFade list) now fade, and the old condition demonstrably did not.
{
  // The corner positions are unchanged (the houses moved <=0.5 m);
  // only the indices were remapped by the 2026-12-07 regen. One
  // position moved: the b1401 corner (-5.09, 11.71) now sits 2.8 px
  // INSIDE the new b1397's screen X range, so the OLD fade triggers
  // there too and the control loses its meaning. Nudged east to
  // -4.50 (old fade misses by 5.4 px, new fade hits with 25 px spare)
  // — same north-wall end, same corner-gap mechanism.
  const corners = [
    [23.78, 31.72, H1399], [24.03, 31.70, H1399],
    [19.84, 18.71, H1400], [20.09, 18.69, H1400],
    [-4.50, 11.71, H1401],
  ];
  let newFaded = 0, oldFaded = 0;
  for (const [x, y, bi] of corners) {
    if (buildDrawList(x, y, false).fadeDiag.get(bi)?.faded) newFaded++;
    if (buildDrawList(x, y, true).fadeDiag.get(bi)?.faded) oldFaded++;
  }
  check('1 corner gap: the old fade missed the north-wall ends (proves the gap was real)',
    oldFaded === 0, `old fade triggered at ${oldFaded}/${corners.length} corners`);
  check('1 corner gap: the new fade (X margin) triggers at every north-wall end',
    newFaded === corners.length, `new fade triggered at ${newFaded}/${corners.length} corners`);
}
// Broad wall-hug sweep: 0.25m steps along the north walls of the 18
// houses nearest the spawn, 0.3m off the wall — the final draw list must
// never put a roof polygon over the sprite, and no faded building may
// draw after the player.
{
  const spawn = { x: 17, y: 5 };
  const near = map.buildings
    .map((b, i) => ({ i, d: Math.hypot(polyCentroid(b.poly).x - spawn.x, polyCentroid(b.poly).y - spawn.y) }))
    .sort((a, b2) => a.d - b2.d).slice(0, 18).map((o) => o.i);
  let positions = 0, roofHits = 0, fadedAfter = 0;
  for (const bi of near) {
    const b = map.buildings[bi];
    let mnx = 1e9, mny = 1e9, mxx = -1e9;
    for (const [x, y] of b.poly) { mnx = Math.min(mnx, x); mny = Math.min(mny, y); mxx = Math.max(mxx, x); }
    for (let x = mnx + 0.5; x <= mxx - 0.5; x += 0.25) {
      // north-wall hug: 0.3m north of the wall line at this x
      // (find the wall's y at x by interpolating the north edge)
      let wallY = null;
      for (let e = 0; e < b.poly.length; e++) {
        const [x1, y1] = b.poly[e]; const [x2, y2] = b.poly[(e + 1) % b.poly.length];
        if (Math.min(x1, x2) <= x && x <= Math.max(x1, x2) && x1 !== x2) {
          const yAt = y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
          if (wallY === null || yAt < wallY) wallY = yAt;
        }
      }
      if (wallY === null) continue;
      const px = x, py = wallY - 0.3;
      if (insideBuilding(px, py) >= 0) continue;
      if (distToNearestWall(px, py) < 0.25) continue;
      positions++;
      const fc = finalDrawCheck(px, py);
      roofHits += fc.roofHits;
      fadedAfter += fc.fadedAfterPlayer;
    }
  }
  check('1 wall-hug sweep (18 houses near spawn): no roof polygon covers the sprite',
    roofHits === 0, `${roofHits} roof hits over ${positions} positions`);
  check('1 wall-hug sweep: no faded building draws after the player',
    fadedAfter === 0, `${fadedAfter} faded-after-player over ${positions} positions`);
  console.log(`    (sweep covered ${positions} hug positions)`);
}
// The faded-wall colour the browser reported: pale beige @0.5 over green
// grass is exactly the grey-green/olive "roof" colour — and with the fix
// that surface is now drawn BEFORE the player, never over them.
{
  const blend = (fg, bg, a = 0.5) => {
    const r = Math.round((((fg >> 16) & 0xff) * a) + (((bg >> 16) & 0xff) * (1 - a)));
    const g = Math.round((((fg >> 8) & 0xff) * a) + (((bg >> 8) & 0xff) * (1 - a)));
    const bl = Math.round(((fg & 0xff) * a) + ((bg & 0xff) * (1 - a)));
    return (r << 16) | (g << 8) | bl;
  };
  const GRASS = 0x6a8f4f;
  check('1 faded-wall blend explains the browser roof colour (beige #b8a888 @0.5 over grass = #919c6c, grey-green/olive)',
    blend(0xb8a888, GRASS) === 0x919c6c, hex(blend(0xb8a888, GRASS)));
  check('1 faded-wall blend (b1396 wall #c4b49a @0.5 over grass = #97a275)',
    blend(0xc4b49a, GRASS) === 0x97a275, hex(blend(0xc4b49a, GRASS)));
}

// --- (4) zombie count: NOT A BUG — alive can never exceed the cap --------
// The cap is per-difficulty. Old code (this branch's base): POP.cap is
// the cap for every difficulty (HUD + respawn use it directly). New code
// (zombie-density, master 8a1108f): the cap is the difficulty-scaled
// popCap = zombieCountScaled(POP.cap, mult) (240/400/600) — POP.cap is
// only the Normal base value. Derive the cap the same way the scene
// does, so this check survives the rebase.
{
  const hasPopCap = mapSceneSrc.includes('get popCap');
  const capFor = (id) => hasPopCap
    ? zombieCountScaled(POP.cap, DIFFICULTY[id].zombieCountMult)
    : POP.cap;
  const initial = SURVIVAL.zombieCount;
  check('4 HUD: the denominator is the cap (POP.cap, or the difficulty-scaled popCap)',
    Number.isFinite(POP.cap) && POP.cap > 0, `POP.cap=${POP.cap}`);
  check('4 source: the HUD line is aliveN over the cap',
    mapSceneSrc.includes('`Zombie còn: ${aliveN}/${POP.cap}`') || mapSceneSrc.includes('`Zombie còn: ${aliveN}/${this.popCap}`'),
    'HUD line is not aliveN/cap');
  // initial spawn: hordes (10 x hordeMin..hordeMax, scaled) + scattered
  // up to `initial` (scaled). The total is max(hordeTotal, initial),
  // so BOTH must be <= the cap on every difficulty.
  let worst = '';
  for (const id of DIFFICULTY_IDS) {
    const mult = DIFFICULTY[id].zombieCountMult;
    const cap = capFor(id);
    const initN = zombieCountScaled(initial, mult);
    const hordeMax = POP.hordeCount * zombieCountScaled(POP.hordeMax, mult);
    const total = Math.max(initN, hordeMax);
    if (total > cap) worst = `${id}: initial=${initN} hordeMax=${hordeMax} cap=${cap}`;
    check(`4 initial spawn on ${id} never exceeds the cap (initial=${initN}, hordeMax=${hordeMax}, cap=${cap})`,
      total <= cap, worst);
  }
  // respawn: respawnBatch(alive, cap) returns 0 at the cap, and the
  // scene clamps the scaled batch to cap - alive — so alive never
  // exceeds the cap however many ticks run. Simulate every alive level
  // for every difficulty.
  let respawnOk = true; let respawnWorst = '';
  for (const id of DIFFICULTY_IDS) {
    const cap = capFor(id);
    const mult = DIFFICULTY[id].zombieCountMult;
    for (let alive = 0; alive <= cap; alive++) {
      const batch = respawnBatch(alive, cap);
      if (batch < 0 || batch > cap - alive) { respawnOk = false; respawnWorst = `${id} alive=${alive} batch=${batch} cap=${cap}`; break; }
      const scaled = zombieCountScaled(batch, mult);
      const clamped = Math.min(scaled, cap - alive);
      if (clamped < 0 || alive + clamped > cap) { respawnOk = false; respawnWorst = `${id} alive=${alive} scaled=${scaled} clamped=${clamped} cap=${cap}`; break; }
    }
    if (!respawnOk) break;
  }
  check('4 respawn trickle (batch + difficulty scale + clamp) never pushes alive over the cap',
    respawnOk, respawnWorst);
  check('4 respawnBatch returns 0 exactly at the cap',
    respawnBatch(POP.cap, POP.cap) === 0 && respawnBatch(POP.cap + 5, POP.cap) === 0, `batch(${POP.cap})=${respawnBatch(POP.cap, POP.cap)}`);
  console.log(`    (POP.cap=${POP.cap}, initial=${initial}, popCap getter ${hasPopCap ? 'present (scaled caps)' : 'absent (flat cap)'}; the browser's "62/60" is a misread of "62/80" — the denominator is always the cap)`);
}

// --- (5) wall sliding: the mechanism works --------------------------------
{
  // Press the player against a north wall (walk south until blocked),
  // then push east/west for 1s (60 frames at 4.2 m/s = 4.2m) and
  // measure how far they slide along the wall.
  const pressAgainst = (bi, startX) => {
    const b = map.buildings[bi];
    let northY = 1e9;
    for (const [x, y] of b.poly) northY = Math.min(northY, y);
    let x = startX, y = northY - 5;
    for (let i = 0; i < 600; i++) {
      const [nx, ny] = moveAxisSeparated(x, y, 0, 1, 0.07, (a, c) => isBlocked(a, c, false));
      if (nx === x && ny === y) break;
      x = nx; y = ny;
    }
    return { x, y };
  };
  const slideDist = (p, dx, dy) => {
    let x = p.x, y = p.y;
    for (let f = 0; f < 60; f++) {
      const [nx, ny] = moveAxisSeparated(x, y, dx, dy, 0.07, (a, c) => isBlocked(a, c, false));
      x = nx; y = ny;
    }
    return Math.hypot(x - p.x, y - p.y);
  };
  // b1396 (was b1400): axis-aligned north wall — slides both ways, full speed.
  const p1400c = pressAgainst(H1400, 13.5);
  const e1400 = slideDist(p1400c, 1, 0);
  const w1400 = slideDist(p1400c, -1, 0);
  check('5 b1396 (was b1400; axis-aligned north wall): pushing east slides the full 4.2m in 1s',
    e1400 >= 4.0, `${e1400.toFixed(2)}m`);
  check('5 b1396 (was b1400; axis-aligned north wall): pushing west slides the full 4.2m in 1s',
    w1400 >= 4.0, `${w1400.toFixed(2)}m`);
  // b1395 (was b1399): slanted north wall — slides the full distance in
  // the direction the wall recedes (west); east is limited by the slant
  // (known limitation, see header — no movement change). The press
  // startX is 17.5 on the new map (was 21.75): the regen shifted the
  // slanted north edge, so 21.75 presses against a different stretch.
  const p1399e = pressAgainst(H1399, 17.5);
  const w1399 = slideDist(p1399e, -1, 0);
  check('5 b1395 (was b1399; slanted north wall): pushing west (wall recedes) slides the full 4.2m in 1s',
    w1399 >= 4.0, `${w1399.toFixed(2)}m`);
  // Diagonal into the wall still slides along it (X component survives
  // while Y is blocked) — the axis-separated slide.
  const se1400 = slideDist(p1400c, 0.707, 0.707);
  check('5 b1396: diagonal push into the wall (SE) still slides ~3m along it (X survives, Y blocked)',
    se1400 >= 2.5, `${se1400.toFixed(2)}m`);
  // And pushing straight into the wall does not move (the wall is solid).
  const s1400 = slideDist(p1400c, 0, 1);
  check('5 b1396: pushing straight south into the wall does not move (wall stays airtight)',
    s1400 === 0, `${s1400.toFixed(2)}m`);
  console.log(`    (b1395 east slide is limited to ~1m by the wall slant — known limitation, no movement change; see header)`);
}

console.log(fail === 0 ? `\nEYE-FIX6: ${total} OK` : `\nEYE-FIX6: ${fail}/${total} FAILED`);
process.exit(fail === 0 ? 0 : 1);
