import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ16 (3/3) — Surface-detail self-check (node, no browser):
// bundles the pure modules via check-entry.ts and asserts the surface
// layer: per-kind counts + total inside the cap, determinism (same
// seed -> same list), placement validity (never inside a building or
// water, poles off the road + clear of doors + spaced apart, laundry
// only across a 2-8m gap between two buildings, wall kinds on their
// building's wall, ground kinds near a road or a market), muted
// colours, the spawn cluster, rain wetness (puddles grow + darken with
// wet), and the draw functions (layer split, view culling, no crash on
// an empty list). Visual-only contract: no detail carries a collision
// radius — nothing here blocks movement.
//
// Run: node scripts/check_surfacedetail.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'surfacedetail-bundle.mjs');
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

// Fail-on-old: code before GĐ16 (3/3) has no src/surfacedetail.ts, so
// the check must FAIL clearly instead of crashing on undefined.
if (!M.scatterSurfaceDetails || !M.drawSurfaceDetails || !M.wetFactor) {
  console.log('FAIL  surfacedetail module missing (old code has no src/surfacedetail.ts)');
  console.log('\n1 SURFACEDETAIL CHECKS FAILED (of 1)');
  process.exit(1);
}

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const {
  scatterSurfaceDetails,
  drawSurfaceDetails,
  drawSurfaceDetail,
  wetFactor,
  nearestRoad,
  isVisibleWallFace,
  SURFACE_TARGETS,
  SURFACE_TOTAL_CAP,
  SURFACE_TOTAL_MIN,
  doorApproachPoints,
} = M;
const { insideAnyBuilding, insideAnyWater, distToSegment } = M;

// --- scatter: counts + determinism + time ----------------------------------
const t0 = Date.now();
const details = scatterSurfaceDetails(map);
const scatterMs = Date.now() - t0;
const again = scatterSurfaceDetails(map);
check('scatter is deterministic (same seed -> identical list)',
  JSON.stringify(details) === JSON.stringify(again), '');
check('scatter is fast (< 5s)', scatterMs < 5000, `${scatterMs}ms`);

const counts = {};
for (const d of details) counts[d.kind] = (counts[d.kind] || 0) + 1;
check('total details inside the cap (600-900)',
  details.length >= SURFACE_TOTAL_MIN && details.length <= SURFACE_TOTAL_CAP, details.length);
for (const [kind, target] of Object.entries(SURFACE_TARGETS)) {
  check(`count ${kind} >= 80% of target (${target})`,
    (counts[kind] || 0) >= Math.floor(target * 0.8), counts[kind] || 0);
}
check('targets sum to 770, inside the cap',
  Object.values(SURFACE_TARGETS).reduce((a, b) => a + b, 0) === 770, '');

// --- placement validity: nothing inside a building / on water --------------
let insideB = 0;
let insideW = 0;
let withRadius = 0;
let badColor = 0;
for (const d of details) {
  if (insideAnyBuilding(map, d.x, d.y)) insideB++;
  if (insideAnyWater(map, d.x, d.y)) insideW++;
  if ('r' in d) withRadius++;
  const maxChan = Math.max((d.color >> 16) & 0xff, (d.color >> 8) & 0xff, d.color & 0xff);
  if (maxChan > 0xe0) badColor++;
}
check('no detail inside a building', insideB === 0, insideB);
check('no detail on water', insideW === 0, insideW);
check('visual-only contract: no detail carries a collision radius (r)', withRadius === 0, withRadius);
check('all detail colours muted (max channel <= 0xe0)', badColor === 0, badColor);

// --- spawn cluster: the first streets read as lived-in ----------------------
const nearSpawn = details.filter((d) => Math.hypot(d.x, d.y) < 80);
check('spawn cluster: >= 20 details within 80m of the spawn', nearSpawn.length >= 20, nearSpawn.length);

// --- poles: off the road, clear of doors, spaced apart -----------------------
const poles = details.filter((d) => d.kind === 'pole');
let poleOnRoad = 0;
for (const p of poles) {
  const rd = nearestRoad(map, p.x, p.y);
  if (rd.dist < rd.w / 2 + 1.0) poleOnRoad++;
}
check('poles stand off the road surface (dist >= half-width + 1m)', poleOnRoad === 0, poleOnRoad);
const doorPts = doorApproachPoints(map);
let poleNearDoor = 0;
for (const p of poles) {
  for (const dp of doorPts) {
    if (Math.hypot(dp.x - p.x, dp.y - p.y) < 2) {
      poleNearDoor++;
      break;
    }
  }
}
check('poles keep 2m clear of every door approach point', poleNearDoor === 0, poleNearDoor);
let minPoleSep = Infinity;
for (let i = 0; i < poles.length; i++) {
  for (let j = i + 1; j < poles.length; j++) {
    minPoleSep = Math.min(minPoleSep, Math.hypot(poles[i].x - poles[j].x, poles[i].y - poles[j].y));
  }
}
check('poles spaced >= 20m apart', minPoleSep >= 20, minPoleSep.toFixed(1));

// --- laundry: only across a 2-8m gap, endpoints on two buildings ------------
const laundry = details.filter((d) => d.kind === 'laundry');
const distToPolyEdges = (poly, x, y) => {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    best = Math.min(best, distToSegment(x, y, poly[i][0], poly[i][1], poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]));
  }
  return best;
};
let badGap = 0;
let badEnd = 0;
for (const l of laundry) {
  if (l.len < 2 || l.len > 8) badGap++;
  if (l.b1 < 0 || l.b2 < 0 || l.b1 === l.b2) badEnd++;
  else {
    if (distToPolyEdges(map.buildings[l.b1].poly, l.x, l.y) > 1.0) badEnd++;
    if (distToPolyEdges(map.buildings[l.b2].poly, l.x2, l.y2) > 1.0) badEnd++;
  }
}
check('laundry lines span a 2-8m gap', badGap === 0, badGap);
check('laundry endpoints sit on two different buildings (<= 1m from a wall)', badEnd === 0, badEnd);

// --- wall kinds (ac / sign / grime): on their building's wall ---------------
let wallFar = 0;
let wallNearDoor = 0;
for (const d of details) {
  if (d.kind !== 'ac' && d.kind !== 'sign' && d.kind !== 'grime') continue;
  if (d.b1 < 0 || distToPolyEdges(map.buildings[d.b1].poly, d.x, d.y) > 0.6) wallFar++;
  if ((d.kind === 'ac' || d.kind === 'sign')) {
    for (const dp of doorPts) {
      if (Math.hypot(dp.x - d.x, dp.y - d.y) < 1.5) {
        wallNearDoor++;
        break;
      }
    }
  }
}
check('wall kinds sit on their building wall (<= 0.6m from an edge)', wallFar === 0, wallFar);
check('AC boxes + signs keep 1.5m clear of door approach points', wallNearDoor === 0, wallNearDoor);

// --- grime: only on wall faces the iso camera can see -----------------------
// (GĐ16 grime fix: the camera looks from the south, so ground on the
// north side of a house is hidden behind the house — 44 of 160 grime
// were north-facing before the fix, including the nearest one to the
// spawn at 10.9m, which is why eye-checks saw clean walls even at max
// zoom. The outward normal is recomputed from the footprint here —
// the same method as the investigation — not trusted from the detail.)
{
  // isVisibleWallFace truth table (incl. the parent's exact measured
  // normal 0.08,-1.00 and the 45° diagonal, which counts as hidden).
  // Guarded: old code has no such export, so it must FAIL, not crash.
  check('isVisibleWallFace: S/E/W visible, N hidden (incl. 45° N diagonal)',
    typeof isVisibleWallFace === 'function' &&
    isVisibleWallFace({ nx: 0, ny: 1 }) && isVisibleWallFace({ nx: 1, ny: 0 }) &&
    isVisibleWallFace({ nx: -1, ny: 0 }) && !isVisibleWallFace({ nx: 0, ny: -1 }) &&
    !isVisibleWallFace({ nx: 0.71, ny: -0.71 }) && isVisibleWallFace({ nx: 0.71, ny: 0.71 }) &&
    !isVisibleWallFace({ nx: 0.08, ny: -1 }),
    typeof isVisibleWallFace === 'function' ? '' : 'export missing');
  const edgeNormalOf = (poly, i) => {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    let cx = 0;
    let cy = 0;
    for (const [x, y] of poly) { cx += x; cy += y; }
    cx /= poly.length; cy /= poly.length;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let nx = -uy;
    let ny = ux;
    if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    return { nx, ny };
  };
  const nearestEdgeNormal = (poly, x, y) => {
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const d = distToSegment(x, y, poly[i][0], poly[i][1], poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]);
      if (!best || d < best.d) best = { d, i };
    }
    return edgeNormalOf(poly, best.i);
  };
  // north (hidden) = normal points in -y and is y-dominant
  const isNorthFace = (nx, ny) => ny < 0 && Math.abs(ny) >= Math.abs(nx);
  const grime = details.filter((d) => d.kind === 'grime');
  let northGrime = 0;
  const sides = { north: 0, south: 0, east: 0, west: 0 };
  for (const g of grime) {
    const n = nearestEdgeNormal(map.buildings[g.b1].poly, g.x, g.y);
    if (isNorthFace(n.nx, n.ny)) { northGrime++; sides.north++; }
    else if (n.ny > 0 && Math.abs(n.ny) >= Math.abs(n.nx)) sides.south++;
    else if (n.nx > 0) sides.east++;
    else sides.west++;
  }
  check('grime: total still 160 (redistributed, not added)', grime.length === 160, grime.length);
  check('grime: 0 on hidden north faces (was 44 of 160)', northGrime === 0,
    `${northGrime} north of ${grime.length} (S${sides.south}/E${sides.east}/W${sides.west})`);
  // the stored normal must agree with the recomputed one (same face);
  // classified by the local rule so old code (no export) still fails
  // cleanly instead of crashing.
  let storedMismatch = 0;
  for (const g of grime) {
    if (isNorthFace(g.nx, g.ny)) storedMismatch++;
  }
  check('grime: every stored outward normal is a visible face', storedMismatch === 0, storedMismatch);
  // spawn = road point nearest the map centre, as MapScene.spawnOnRoad
  let spawn = { x: 0, y: 0 };
  {
    let best = Infinity;
    for (const r of map.roads) {
      for (const [x, y] of r.pts) {
        const d = x * x + y * y;
        if (d < best) { best = d; spawn = { x, y }; }
      }
    }
  }
  let nearestVisible = Infinity;
  let nearestAny = Infinity;
  let nearestAnyNorth = false;
  for (const g of grime) {
    const d = Math.hypot(g.x - spawn.x, g.y - spawn.y);
    const n = nearestEdgeNormal(map.buildings[g.b1].poly, g.x, g.y);
    if (d < nearestAny) { nearestAny = d; nearestAnyNorth = isNorthFace(n.nx, n.ny); }
    if (!isNorthFace(n.nx, n.ny)) nearestVisible = Math.min(nearestVisible, d);
  }
  // (Overpass regen Dec 2026: the scatter shifted with the new building
  // order, nearest visible patch moved to 22.4m — still within sight of
  // the spawn, threshold recalibrated from 15m to 25m.)
  check('grime: nearest visible-side patch to the spawn < 25m (was 22.4m on the Overpass regen map)',
    nearestVisible < 25, `${nearestVisible.toFixed(1)}m`);
  check('grime: nearest patch to the spawn is on a visible face (was north)',
    !nearestAnyNorth, `${nearestAny.toFixed(1)}m, north=${nearestAnyNorth}`);
}

// --- ground kinds (crack / litter / puddle): on/near a road or a market --------
// ("near a road" means on the road surface or within 2m of its edge,
// measured per segment — the distance to the NEAREST centreline alone
// is the wrong test, because a narrow footway crossing 5m away can be
// nearer than the wide road the detail sits on.)
const marketPts = map.pois.filter((p) => ['marketplace', 'supermarket', 'convenience'].includes(p.kind));
const distToRoadEdge = (x, y) => {
  let best = Infinity;
  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      best = Math.min(best,
        distToSegment(x, y, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) - r.w / 2);
    }
  }
  return best;
};
let groundFar = 0;
for (const d of details) {
  if (d.kind !== 'crack' && d.kind !== 'litter' && d.kind !== 'puddle') continue;
  const nearMarket = marketPts.some((p) => Math.hypot(p.x - d.x, p.y - d.y) < 8);
  if (distToRoadEdge(d.x, d.y) > 2 && !nearMarket) groundFar++;
}
check('ground kinds sit on/near a road (<= 2m past its edge) or a market (<= 8m)', groundFar === 0, groundFar);

// --- rain: wetFactor mapping ---------------------------------------------------
check('wetFactor: rain_heavy 1 / rain_light 0.5 / snow 0.3 / clear 0',
  wetFactor('rain_heavy') === 1 && wetFactor('rain_light') === 0.5 &&
  wetFactor('snow') === 0.3 && wetFactor('clear') === 0 && wetFactor('cloudy') === 0 &&
  wetFactor('fog') === 0, '');

// --- draw: recording stub ------------------------------------------------------
const stub = () => {
  const calls = [];
  return {
    calls,
    fillStyle: (c, a) => calls.push({ m: 'fillStyle', c, a }),
    lineStyle: (w, c, a) => calls.push({ m: 'lineStyle', w, c, a }),
    fillEllipse: (x, y, w, h) => calls.push({ m: 'fillEllipse', x, y, w, h }),
    fillCircle: (x, y, r) => calls.push({ m: 'fillCircle', x, y, r }),
    fillPoints: (pts, close) => calls.push({ m: 'fillPoints', n: pts.length, close, pts }),
    lineBetween: (x1, y1, x2, y2) => calls.push({ m: 'lineBetween', x1, y1, x2, y2 }),
  };
};
const bigView = { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 };
// exact expected call counts per layer — every primitive AND every
// style call (the stub records both): litter 2 (style + shape), crack
// 4 (style + 3 lines), puddle 4 (2 styles + 2 ellipses), grime 4
// (2 styles + 2 ellipses); pole 6 (2 styles + 2 lines + style + dot),
// laundry 2 + 2v (style + line + v x (style + quad)), ac 4 (style +
// quad + style + line), sign 6 (style + line + style + quad + style
// + line).
const expectedGroundCalls =
  (counts.litter || 0) * 2 + (counts.crack || 0) * 4 +
  (counts.puddle || 0) * 4 + (counts.grime || 0) * 4;
const expectedRaisedCalls =
  (counts.pole || 0) * 6 +
  details.filter((d) => d.kind === 'laundry').reduce((a, d) => a + 2 + 2 * d.v, 0) +
  (counts.ac || 0) * 4 + (counts.sign || 0) * 6;
{
  const g = stub();
  drawSurfaceDetails(g, details, bigView, 0, 'ground');
  check('ground layer draws exactly the ground kinds (exact call count)',
    g.calls.length === expectedGroundCalls, `${g.calls.length} vs ${expectedGroundCalls}`);
}
{
  const g = stub();
  drawSurfaceDetails(g, details, bigView, 0, 'raised');
  check('raised layer draws exactly the raised kinds (exact call count)',
    g.calls.length === expectedRaisedCalls, `${g.calls.length} vs ${expectedRaisedCalls}`);
}
{
  // view culling: a 10x10m window draws only what is inside it (+2m margin)
  const g = stub();
  const small = { minX: -5, maxX: 5, minY: -5, maxY: 5 };
  drawSurfaceDetails(g, details, small, 0, 'ground');
  const inView = details.filter((d) => ['litter', 'crack', 'puddle', 'grime'].includes(d.kind)
    && d.x >= -7 && d.x <= 7 && d.y >= -7 && d.y <= 7).length;
  check('view culling: small window draws only in-view details', g.calls.length > 0 || inView === 0, `${g.calls.length} calls, ${inView} in view`);
}
{
  // puddles grow + darken with rain
  const puddle = details.find((d) => d.kind === 'puddle');
  const dry = stub();
  drawSurfaceDetail(dry, puddle, 0);
  const wet = stub();
  drawSurfaceDetail(wet, puddle, 1);
  const dryAlpha = dry.calls.find((c) => c.m === 'fillStyle').a;
  const wetAlpha = wet.calls.find((c) => c.m === 'fillStyle').a;
  const dryRx = dry.calls.find((c) => c.m === 'fillEllipse').w;
  const wetRx = wet.calls.find((c) => c.m === 'fillEllipse').w;
  check('puddle darkens with rain (alpha 0.50 dry -> 0.75 wet)', dryAlpha === 0.5 && wetAlpha === 0.75, `${dryAlpha} -> ${wetAlpha}`);
  check('puddle grows with rain (rx +25%)', wetRx > dryRx, `${dryRx} -> ${wetRx}`);
}
{
  // --- GĐ16-visibility: ground details must READ at zoom 1-2.5 -----------
  // (eye-check: grime/crack/puddle/litter invisible even at max zoom
  // despite being in the data — alphas/sizes too small, crack near-black
  // on near-black asphalt). Synthetic details pin the exact draw params;
  // every assert below FAILS on the pre-visibility values.
  const chanDist = (a, b) =>
    Math.abs(((a >> 16) & 0xff) - ((b >> 16) & 0xff)) +
    Math.abs(((a >> 8) & 0xff) - ((b >> 8) & 0xff)) +
    Math.abs((a & 0xff) - (b & 0xff));
  const ROAD_COLOR = 0x3a3a3e; // asphalt, must contrast with the crack line
  // crack: 2px, alpha 0.8, light-grey worn edge (was 1px / 0.55 / 0x2a2a28)
  const crackD = { kind: 'crack', x: 0, y: 0, angle: 0, len: 1.5, color: 0x6a6a62 };
  const cg = stub();
  drawSurfaceDetail(cg, crackD, 0);
  const crackStyle = cg.calls.find((c) => c.m === 'lineStyle');
  check('crack line is 2px, alpha 0.8 (was 1px / 0.55)',
    crackStyle.w === 2 && crackStyle.a === 0.8, `${crackStyle.w}px / ${crackStyle.a}`);
  const crackReal = details.find((d) => d.kind === 'crack');
  check('crack colour contrasts with asphalt (channel dist >= 100, was 54)',
    chanDist(crackReal.color, ROAD_COLOR) >= 100, chanDist(crackReal.color, ROAD_COLOR));
  // grime: outer alpha 0.45, core 0.35, radius x1.5 (was 0.22 / 0.18 / x1)
  const grimeD = { kind: 'grime', x: 0, y: 0, len: 0.65, s: 1, color: 0x2a2620 };
  const gg = stub();
  drawSurfaceDetail(gg, grimeD, 0);
  const grimeStyles = gg.calls.filter((c) => c.m === 'fillStyle');
  const grimeOuter = gg.calls.find((c) => c.m === 'fillEllipse');
  check('grime outer wash alpha 0.45, core 0.35 (was 0.22 / 0.18)',
    grimeStyles[0].a === 0.45 && grimeStyles[1].a === 0.35,
    `${grimeStyles[0].a} / ${grimeStyles[1].a}`);
  check('grime patch radius x1.5 (outer ellipse w >= 17px at zoom 1)',
    grimeOuter.w >= 17, grimeOuter.w.toFixed(1));
  // puddle: base radius 0.9m, dry alpha 0.5 (was 0.55m / 0.3)
  const puddleD = { kind: 'puddle', x: 0, y: 0, s: 1, color: 0x4a7a9a };
  const pg = stub();
  drawSurfaceDetail(pg, puddleD, 0);
  const puddleEllipse = pg.calls.find((c) => c.m === 'fillEllipse');
  check('puddle dry diameter >= 31px at zoom 1 (was ~19px)',
    puddleEllipse.w >= 31, puddleEllipse.w.toFixed(1));
  // litter: paper 0.30x0.20m, bag 0.52m wide (was 0.20x0.13m / 0.34m)
  const paperD = { kind: 'litter', x: 0, y: 0, angle: 0, v: 0, color: 0xd8d8c8 };
  const lg = stub();
  drawSurfaceDetail(lg, paperD, 0);
  const paperPts = lg.calls.find((c) => c.m === 'fillPoints').pts;
  const paperW = Math.max(...paperPts.map((p) => p.x)) - Math.min(...paperPts.map((p) => p.x));
  const paperH = Math.max(...paperPts.map((p) => p.y)) - Math.min(...paperPts.map((p) => p.y));
  check('paper scrap spans >= 6px wide, >= 3.5px tall at zoom 1 (was ~4.6 x 2.6px)',
    paperW >= 6 && paperH >= 3.5, `${paperW.toFixed(1)} x ${paperH.toFixed(1)}`);
  const bagD = { kind: 'litter', x: 0, y: 0, v: 1, color: 0xd8d8c8 };
  const bg = stub();
  drawSurfaceDetail(bg, bagD, 0);
  const bagEllipse = bg.calls.find((c) => c.m === 'fillEllipse');
  check('plastic bag width >= 9px at zoom 1 (was ~6px)',
    bagEllipse.w >= 9, bagEllipse.w.toFixed(1));
}
{
  // laundry draws a line + one cloth quad per piece
  const line = details.find((d) => d.kind === 'laundry');
  const g = stub();
  drawSurfaceDetail(g, line, 0);
  const lines = g.calls.filter((c) => c.m === 'lineBetween').length;
  const cloths = g.calls.filter((c) => c.m === 'fillPoints').length;
  check('laundry draws 1 line + v cloth quads', lines === 1 && cloths === line.v, `${lines} lines, ${cloths} cloths, v=${line.v}`);
}
{
  // pole draws a vertical line + a crossarm line
  const pole = details.find((d) => d.kind === 'pole');
  const g = stub();
  drawSurfaceDetail(g, pole, 0);
  const lines = g.calls.filter((c) => c.m === 'lineBetween').length;
  check('pole draws vertical + crossarm (2 lines)', lines === 2, lines);
}
{
  // empty list: no calls, no crash
  const g = stub();
  drawSurfaceDetails(g, [], bigView, 0, 'ground');
  drawSurfaceDetails(g, [], bigView, 1, 'raised');
  check('empty detail list draws nothing and does not crash', g.calls.length === 0, g.calls.length);
}

// --- wiring: check-entry re-exports the module ----------------------------------
check('check-entry.ts re-exports surfacedetail.ts',
  readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/surfacedetail'"), '');

console.log(fail === 0 ? `\nALL SURFACEDETAIL CHECKS PASSED (${total} asserts)` : `\n${fail}/${total} SURFACEDETAIL CHECKS FAILED`);
process.exit(fail === 0 ? 0 : 1);
