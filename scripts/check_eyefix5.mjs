import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// eye-fix5 self-check (node, no browser): verifies the 3 items from the
// parent's cloud-browser eye-check (22:43-23:03, live master 47ca732).
// (1) Player on the roof via the NORTH side (reproduced twice): walking
//     south into a house's north wall puts the player "on the roof" and
//     they cannot walk down via the south edge — they must go back
//     north. Eye-fix3 proved the wall band is airtight (0 entries with
//     doors closed) and the interior cutaway works, so this is NOT a
//     collision gap and NOT a failed interior trigger: it is the roof
//     FADE. A player pressed against the north wall is behind the house
//     (larger x+y), so the building draws AFTER the player at alpha 0.5
//     — and a faded horizontal roof surface under the player sprite
//     reads as a floor the player is standing on. Reproduced: 87/90
//     north-wall walks at b1400 (red roof, door on the north wall),
//     106/110 at b1399 (green roof), 59/59 in a 60-building sample end
//     pressed against the north wall with a faded roof over the player,
//     0 entries. (2026-12-07 map regen: those indices are now b1396 /
//     b1395 — resolved by nearest centroid in the code below, since
//     roof colours follow the index and changed too.) Fix: a faded building hides its roof (walls stay at
//     0.5, still reading as an occluder) so the player stands on visible
//     grass behind the house — the same "no roof" treatment as the
//     interior cutaway. The source asserts below FAIL on the old code.
// (2) Roof colours change over time: NOT A BUG (no code change). The
//     roof colour is a deterministic Knuth hash of the building index
//     (roofColorFor) and the detail is seeded the same way, so a house
//     never changes colour. The perceived change is the SAME 0.5 fade
//     blending the roof with the green grass behind it when the player
//     walks behind the house: brown 0x8a4a38 -> olive #746740, red
//     0xa85a40 -> brown-yellow #836f44, green 0x5a6a4a -> darker green
//     #5c7749 (50% over grassDark 0x5d8347) — exactly the three
//     transitions the browser reported. The night overlay is a dark
//     blue-black (0x0a0a20) at ~0.12 alpha in the morning rain, which
//     darkens but cannot shift a hue to olive.
// (3) Stalls still not visible from the spawn viewport: the eye-fix4
//     60m stalls (36.7/41.1/54.1m) were inside the 0.75 viewport, but
//     the browser inspects at 1.5x zoom (and a phone viewport is smaller
//     still): at 1.5x the north stall fell just beyond the top edge, the
//     south one off the left edge, the east one in the bottom-right
//     corner under the touch buttons. Two placement bugs made the 30m
//     fix land only 1 stall: (a) the stall offset (2.6-4.0m past the
//     half-width) only clears the parked-car band (half-width + 2.45 +
//     r=0.9 -> half-width + 3.35) 46% of the time, and (b) the segment
//     filter used the MIDPOINT, so the spawn road itself (midpoint 31m
//     out, but running through the spawn) was excluded, leaving one 12m
//     segment. Fix: 30m spot + wider offset (3.6-4.6m) + segment filter
//     by closest approach + 15m separation. Now 3 stalls at
//     17.5/23.6/26.4m, all inside the spawn viewport at 0.75 AND 1.5x
//     with margins (real camera math: camera centred on
//     worldToScreen(spawn), 1920x1000 screen). Map-wide total unchanged
//     (1132 props, 20 stalls).
// Run: node scripts/check_eyefix5.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'eyefix5-bundle.mjs');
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
  roofColorFor, houseDetailFor, spawnRoadPoint, scatterProps, scatterTrees,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const renderSrc = readFileSync('src/render.ts', 'utf8');

// --- shared map helpers (same wall-band model as the eye-fix3 probe) -------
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
// Replicates the draw loop's fade decision (MapScene, buildings +
// player depth sort): 'inside' (cutaway, no roof), 'roof-over' (a
// building draws its FADED roof over the player — reads as standing
// ON the roof), 'normal' (player in front / not covered).
const visualState = (px, py) => {
  const current = insideBuilding(px, py);
  if (current >= 0) return { state: 'inside', bIdx: current };
  const pScreen = worldToScreen(px, py, 0);
  const pDepth = px + py;
  for (const i of buildingsNear(px, py)) {
    const b = map.buildings[i];
    let depth = -Infinity;
    for (const [x, y] of b.poly) depth = Math.max(depth, x + y);
    if (depth <= pDepth) continue;
    let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
    for (const [x, y] of b.poly) {
      for (const z of [0, b.h]) {
        const s = worldToScreen(x, y, z);
        sMinX = Math.min(sMinX, s.x); sMinY = Math.min(sMinY, s.y);
        sMaxX = Math.max(sMaxX, s.x); sMaxY = Math.max(sMaxY, s.y);
      }
    }
    if (pScreen.x >= sMinX && pScreen.x <= sMaxX && pScreen.y >= sMinY - 30 && pScreen.y <= sMaxY) {
      return { state: 'roof-over', bIdx: i };
    }
  }
  return { state: 'normal', bIdx: -1 };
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

// --- (1) roof via the north side: reproduce + fix --------------------------
// The two houses the browser named: b1400 (red roof, door on the NORTH
// wall) and b1399 (green roof, SE of spawn) — on the OLD map. The
// 2026-12-07 map regen (MS AI houses) reordered ALL building indices,
// so those fixtures are stale: old b1400 is now b1396 (centroid 0.12 m
// from the old one, roof #9a6a3a now — roofColorFor hashes the index,
// so a new index means a new colour) and old b1399 is now b1395
// (centroid 0.04 m away, roof #6a5a4a now). Resolve by NEAREST
// CENTROID to the recorded old centroid (tolerance 5 m) so the next
// regen remaps automatically instead of going stale again.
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
check('1 fixtures: old b1400/b1399 resolve to houses near their recorded centroids',
  H1400 >= 0 && H1399 >= 0, `b1400->b${H1400} b1399->b${H1399}`);
const northWallProbe = (bIdx) => {
  const b = map.buildings[bIdx];
  const bb = polyBBox(b.poly);
  const dirs = [[0, 1], [0.26, 0.97], [-0.26, 0.97], [0.5, 0.87], [-0.5, 0.87]];
  let n = 0, entered = 0, roofOver = 0;
  for (let sx = bb.minX - 2; sx <= bb.maxX + 2; sx += 1) {
    for (const [ddx, ddy] of dirs) {
      const st = validStart(sx, bb.minY - 6);
      if (!st) continue;
      n++;
      const r = walk(st[0], st[1], sx + ddx * 20, st[1] + ddy * 20, 4.2, 1 / 60, false);
      if (r.entered) { entered++; continue; }
      if (visualState(r.end[0], r.end[1]).state === 'roof-over') roofOver++;
    }
  }
  return { n, entered, roofOver };
};
const p1400 = northWallProbe(H1400);
check('1 b1396 (was b1400; north door): wall airtight, 0 entries with doors closed',
  p1400.entered === 0, `${p1400.entered}/${p1400.n} entered`);
check('1 b1396: the bug reproduces — most north-wall walks end with a faded roof over the player',
  p1400.roofOver >= Math.floor(p1400.n * 0.8), `${p1400.roofOver}/${p1400.n} roof-over`);
const p1399 = northWallProbe(H1399);
check('1 b1395 (was b1399): wall airtight, 0 entries with doors closed',
  p1399.entered === 0, `${p1399.entered}/${p1399.n} entered`);
check('1 b1395: the bug reproduces — most north-wall walks end with a faded roof over the player',
  p1399.roofOver >= Math.floor(p1399.n * 0.8), `${p1399.roofOver}/${p1399.n} roof-over`);
// Broad sample: north approach on the first 60 buildings.
{
  let n = 0, entered = 0, roofOver = 0;
  for (let bIdx = 0; bIdx < 60; bIdx++) {
    const b = map.buildings[bIdx];
    const bb = polyBBox(b.poly);
    const cx = (bb.minX + bb.maxX) / 2;
    const st = validStart(cx, bb.minY - 6);
    if (!st) continue;
    n++;
    const r = walk(st[0], st[1], cx, bb.maxY + 6, 4.2, 1 / 60, false);
    if (r.entered) { entered++; continue; }
    if (visualState(r.end[0], r.end[1]).state === 'roof-over') roofOver++;
  }
  check('1 broad north-approach sample: 0 entries, (nearly) every walk ends roof-over',
    entered === 0 && roofOver >= Math.floor(n * 0.9), `entered=${entered} roof-over=${roofOver}/${n}`);
}
// (b) control: through an OPEN north door the player gets inside and the
// cutaway applies — the interior trigger is not broken.
{
  const b = map.buildings[H1400];
  const door = getDoor(H1400);
  const sx = door.mid.x + door.nx * 3, sy = door.mid.y + door.ny * 3;
  const c = polyCentroid(b.poly);
  const r = walk(sx, sy, c.x, c.y, 4.2, 1 / 60, true);
  const vs = visualState(r.end[0], r.end[1]);
  check('1 open-door control: entering via the north door gives the cutaway (inside, not roof-over)',
    r.entered && vs.state === 'inside', `entered=${r.entered} visual=${vs.state}`);
}
// The fix, wired in source (these FAIL on the old code, which has no
// hideRoof anywhere): the fade branch hides the roof, the render loop
// passes it through, drawBuilding skips the roof (and the roof-mounted
// water tank) when set — while the walls still draw at the 0.5 fade.
check('1 source: the fade branch sets hideRoof = true (alpha stays 0.5)',
  /alpha = 0\.5;\s*\n\s*hideRoof = true;/.test(mapSceneSrc), 'fade branch does not hide the roof');
check('1 source: the depth-sort item carries hideRoof',
  mapSceneSrc.includes('hideRoof?: boolean'), 'items type has no hideRoof');
check('1 source: the render loop passes hideRoof to drawBuilding',
  mapSceneSrc.includes('this.drawBuilding(gg, it.b, it.bi ?? -1, it.alpha, it.hideRoof ?? false)'), 'render loop does not pass hideRoof');
check('1 source: drawBuilding takes hideRoof and skips the roof when set',
  /private drawBuilding\(g: Phaser\.GameObjects\.Graphics, b: MapBuilding, bIdx: number, alpha: number, hideRoof = false\)/.test(mapSceneSrc)
  && mapSceneSrc.includes('if (!hideRoof) {'),
  'drawBuilding does not honour hideRoof');
check('1 source: the water tank (roof-mounted) is inside the hideRoof guard',
  /if \(!hideRoof\) \{[\s\S]*?water tank on the roof/.test(mapSceneSrc), 'water tank not guarded by hideRoof');

// --- (2) roof colours: NOT A BUG — deterministic + fade blend -------------
{
  // determinism: the same (category, index) always yields the same roof
  // colour, and the same building always yields the same roof style.
  let stable = true;
  for (let i = 0; i < 200; i++) {
    const b = map.buildings[i];
    if (roofColorFor(b.cat, i) !== roofColorFor(b.cat, i)) stable = false;
    if (houseDetailFor(i, b, null).roofStyle !== houseDetailFor(i, b, null).roofStyle) stable = false;
  }
  check('2 roof colour + roof style are deterministic per building (no time input)',
    stable, 'roofColorFor/houseDetailFor changed between calls');
  // the fade blend: a 50%-alpha roof over green grass shifts the
  // perceived colour exactly as the browser reported (brown -> olive,
  // red -> brown-yellow, green -> darker green).
  const blend = (fg, bg, a = 0.5) => {
    const r = Math.round((((fg >> 16) & 0xff) * a) + (((bg >> 16) & 0xff) * (1 - a)));
    const g = Math.round((((fg >> 8) & 0xff) * a) + (((bg >> 8) & 0xff) * (1 - a)));
    const bl = Math.round(((fg & 0xff) * a) + ((bg & 0xff) * (1 - a)));
    return (r << 16) | (g << 8) | bl;
  };
  const GRASS_DARK = 0x5d8347;
  check('2 fade blend explains brown roof -> olive (0x8a4a38 @0.5 over grass = #746740)',
    blend(0x8a4a38, GRASS_DARK) === 0x746740, `#${blend(0x8a4a38, GRASS_DARK).toString(16)}`);
  check('2 fade blend explains red roof -> brown-yellow (0xa85a40 @0.5 over grass = #836f44)',
    blend(0xa85a40, GRASS_DARK) === 0x836f44, `#${blend(0xa85a40, GRASS_DARK).toString(16)}`);
  check('2 fade blend explains green roof -> darker green (0x5a6a4a @0.5 over grass = #5c7749)',
    blend(0x5a6a4a, GRASS_DARK) === 0x5c7749, `#${blend(0x5a6a4a, GRASS_DARK).toString(16)}`);
  // the night overlay cannot shift a hue to olive: it is dark blue-black
  // at ~0.12 alpha in the morning rain.
  check('2 source: the night overlay is dark blue-black (0x0a0a20), not a green tint',
    mapSceneSrc.includes('.rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a20)'), 'nightRect fill is not 0x0a0a20');
}

// --- (3) stalls: inside the REAL spawn viewport at 0.75 AND 1.5x ---------
{
  const trees = scatterTrees(map);
  const props = scatterProps(map, trees);
  const spawn = spawnRoadPoint(map);
  const pScreen = worldToScreen(spawn.x, spawn.y, 0);
  // camera centred on the player's screen position; screen 1920x1000
  // (cloud browser). A point is "visibly" in the viewport when its
  // screen position clears the top HUD (~0-100px) and the bottom touch
  // controls (~900-1000px) with margin, at BOTH zooms.
  const screenPos = (x, y, z, zoom) => {
    const s = worldToScreen(x, y, z);
    return { x: 960 + (s.x - pScreen.x) * zoom, y: 500 + (s.y - pScreen.y) * zoom };
  };
  const visiblyInView = (x, y, zoom) => {
    for (const z of [0, 1.5]) { // base + awning top
      const p = screenPos(x, y, z, zoom);
      if (p.x < 80 || p.x > 1840 || p.y < 100 || p.y > 900) return false;
    }
    return true;
  };
  const total = props.length;
  const stallTotal = props.filter((p) => p.kind === 'stall').length;
  check('3 map-wide totals unchanged (1132 props, 20 stalls)',
    total === 1132 && stallTotal === 20, `props=${total} stalls=${stallTotal}`);
  // the spawn-cluster stalls are the s=1.15 ones (the global pass uses s=1)
  const cluster = props.filter((p) => p.kind === 'stall' && p.s === 1.15);
  check('3 the spawn cluster placed all 3 stalls (s=1.15)',
    cluster.length === 3, `${cluster.length} cluster stalls`);
  const dists = cluster.map((s) => Math.hypot(s.x - spawn.x, s.y - spawn.y));
  check('3 all 3 cluster stalls are within 30m of the spawn',
    dists.every((d) => d <= 30), dists.map((d) => d.toFixed(1)).join(', '));
  check('3 all 3 cluster stalls are visibly inside the spawn viewport at zoom 0.75',
    cluster.every((s) => visiblyInView(s.x, s.y, 0.75)),
    cluster.map((s) => `(${screenPos(s.x, s.y, 0, 0.75).x.toFixed(0)},${screenPos(s.x, s.y, 0, 0.75).y.toFixed(0)})`).join(' '));
  check('3 all 3 cluster stalls are visibly inside the spawn viewport at zoom 1.5x (the browser inspection zoom)',
    cluster.every((s) => visiblyInView(s.x, s.y, 1.5)),
    cluster.map((s) => `(${screenPos(s.x, s.y, 0, 1.5).x.toFixed(0)},${screenPos(s.x, s.y, 0, 1.5).y.toFixed(0)})`).join(' '));
  let minSep = Infinity;
  for (let i = 0; i < cluster.length; i++) {
    for (let j = i + 1; j < cluster.length; j++) {
      minSep = Math.min(minSep, Math.hypot(cluster[i].x - cluster[j].x, cluster[i].y - cluster[j].y));
    }
  }
  check('3 cluster stalls are spread out (>=15m apart, not chipped together)',
    minSep >= 15, `min separation ${minSep.toFixed(1)}m`);
  check('3 no other stall sits within 30m of the spawn (the cluster is the near-spawn set)',
    props.filter((p) => p.kind === 'stall' && Math.hypot(p.x - spawn.x, p.y - spawn.y) <= 30).length === 3,
    `${props.filter((p) => p.kind === 'stall' && Math.hypot(p.x - spawn.x, p.y - spawn.y) <= 30).length} stalls within 30m`);
  // the placement fixes that make the 30m cluster work (these FAIL on
  // the old code): closest-approach segment filter + wider stall offset.
  check('3 source: nearSpotFn filters segments by closest approach, not midpoint',
    renderSrc.includes('return distToSegment(spawn.x, spawn.y, x1, y1, x2, y2) < radius;'),
    'nearSpotFn still filters by midpoint');
  check('3 source: the stall spot uses the wider road-edge offset (3.6-4.6m)',
    renderSrc.includes('const nearSpot30 = nearSpotFn(30, 3.6, 1.0);'),
    'nearSpot30 does not use the wider offset');
}

console.log(`\n${fail === 0 ? 'ALL EYE-FIX5 CHECKS PASSED' : `${fail} EYE-FIX5 CHECKS FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
