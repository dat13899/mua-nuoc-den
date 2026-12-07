// fix-interior-orientation check (node, no browser): divider walls +
// furniture must follow the HOUSE's orientation, not the world axes.
// Bundles the pure modules with esbuild and asserts, on real rotated
// houses from hoang-cau.json, that:
//  - the interior reports the house frame (rot ~= longest-edge angle)
//  - every divider-wall segment runs parallel to the frame (<=3 deg)
//  - every furniture piece's w-axis runs parallel to the frame (<=3 deg)
//  - furniture centres stay inside the footprint, generation is
//    deterministic, and the oriented furniture collision matches the
//    visual (a point just outside a rotated piece's SHORT side is
//    free — the old AABB test blocked it)
//  - the three.js rotation sign (rotation.y = -rot) puts the mesh's
//    long axis along (cos rot, sin rot), matching the wall convention
//    rotation.y = -atan2(dz, dx)
//  - axis-aligned houses are untouched (walls 0/90 deg, rot in {0, 90})
// Fail-on-old: FAILS on master 0d58258 (walls/furniture axis-aligned,
// no rot field, AABB collision). Run: node scripts/check_interior_orientation.mjs
import { buildSync } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const out = join(tmpdir(), 'interior-orientation-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);
const { generateInterior, computeDoor, pointInPoly, isFurnitureBlocked, nearestRoadPoint } = M;

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const DEG = 180 / Math.PI;

// --- independent oracle (NOT the generator's houseOrientation):
// longest-edge angle, reduced mod 90deg into [-45, 45) (the frame
// hugging the world axes). Duplicated here on purpose: the check
// must not trust the code under test for its own oracle.
function thetaOf(poly) {
  let bestLen = -1;
  let bestAng = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(y2 - y1, x2 - x1);
    }
  }
  // reduce mod 90deg into [-45, 45)
  return ((((bestAng * DEG + 45) % 90) + 90) % 90) - 45;
}
// deviation of a house from the nearest world axis (0..45)
const devAxis = (thetaDeg) => {
  const d = (((thetaDeg % 90) + 90) % 90);
  return Math.min(d, 90 - d);
};
// angular distance (deg) between an undirected line angle and the
// frame {theta, theta+90}
function frameDev(angleDeg, thetaDeg) {
  const norm = (a) => ((a % 180) + 180) % 180;
  const d1 = Math.abs(norm(angleDeg) - norm(thetaDeg));
  const d2 = Math.abs(norm(angleDeg) - norm(thetaDeg + 90));
  return Math.min(Math.min(d1, 180 - d1), Math.min(d2, 180 - d2));
}

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const nearestRoadDist = (x, y) => {
  const p = nearestRoadPoint(map, x, y);
  return Math.hypot(p.x - x, p.y - y);
};

// --- sample: rotated houses (dev >= 15deg) spread across the map ---
const rotated = [];
const axisAligned = [];
for (let bi = 0; bi < map.buildings.length; bi++) {
  const b = map.buildings[bi];
  if (!b.poly || b.poly.length < 4) continue;
  const t = thetaOf(b.poly);
  if (devAxis(t) >= 15) rotated.push({ bi, theta: t });
  else if (devAxis(t) < 1) axisAligned.push({ bi, theta: t });
}
const pickSpread = (arr, n) => {
  if (arr.length <= n) return arr;
  const step = arr.length / n;
  const out = [];
  for (let i = 0; i < n; i++) out.push(arr[Math.floor(i * step)]);
  return out;
};
const rotSample = pickSpread(rotated, 40);
const aaSample = pickSpread(axisAligned, 10);
check(`real map: enough rotated houses to sample (got ${rotated.length})`, rotated.length >= 40, rotated.length);

// --- rotated houses: walls + furniture follow the frame ---
let worstWall = 0;
let worstFurn = 0;
let worstRot = 0;
let checkedWalls = 0;
let checkedFurn = 0;
let collisionChecked = 0;
for (const { bi, theta } of rotSample) {
  const b = map.buildings[bi];
  const door = computeDoor(b, nearestRoadDist);
  const it = generateInterior(b, 1000003 + bi * 7919, door);
  if (typeof it.rot === 'number') worstRot = Math.max(worstRot, frameDev(it.rot * DEG, theta));
  else worstRot = Infinity;
  for (const [x1, y1, x2, y2] of it.walls) {
    const a = Math.atan2(y2 - y1, x2 - x1) * DEG;
    worstWall = Math.max(worstWall, frameDev(a, theta));
    checkedWalls++;
  }
  for (const f of it.furniture) {
    if (typeof f.rot !== 'number') {
      worstFurn = Infinity;
      continue;
    }
    worstFurn = Math.max(worstFurn, frameDev(f.rot * DEG, theta));
    checkedFurn++;
  }
  // furniture centres inside the footprint
  if (!it.furniture.every((f) => pointInPoly(f.x, f.y, b.poly))) {
    fail++;
    console.log(`FAIL  b${bi}: furniture centre outside the footprint`);
  }
  // deterministic: same seed = same layout
  if (JSON.stringify(generateInterior(b, 1000003 + bi * 7919, door)) !== JSON.stringify(it)) {
    fail++;
    console.log(`FAIL  b${bi}: interior not deterministic`);
  }
  // oriented collision: a non-square piece, point just outside its
  // SHORT side must be FREE (the old AABB test blocked it)
  const f = it.furniture.find((x) => Math.abs(x.w - x.h) > 0.5 && typeof x.rot === 'number');
  if (f) {
    const rot = f.rot;
    // h-axis unit vector (perpendicular to the w-axis)
    const hx = -Math.sin(rot);
    const hy = Math.cos(rot);
    const px = f.x + hx * (f.h / 2 + 0.15 + 0.1);
    const py = f.y + hy * (f.h / 2 + 0.15 + 0.1);
    const centreBlocks = isFurnitureBlocked(f.x, f.y, [f]);
    const shortSideFree = !isFurnitureBlocked(px, py, [f]);
    if (centreBlocks && shortSideFree) collisionChecked++;
    else {
      fail++;
      console.log(
        `FAIL  b${bi} ${f.kind}: oriented collision centre=${centreBlocks} shortSideFree=${shortSideFree} (rot=${(rot * DEG).toFixed(1)} w=${f.w} h=${f.h})`,
      );
    }
  }
}
check(`rotated houses (${rotSample.length}): interior.rot matches the frame (worst ${worstRot === Infinity ? 'MISSING' : worstRot.toFixed(2) + 'deg'})`, worstRot <= 3, worstRot);
check(`rotated houses: divider walls follow the frame (worst ${worstWall.toFixed(2)}deg over ${checkedWalls} segs)`, worstWall <= 3, worstWall);
check(`rotated houses: furniture w-axes follow the frame (worst ${worstFurn === Infinity ? 'MISSING rot' : worstFurn.toFixed(2) + 'deg'} over ${checkedFurn} pieces)`, worstFurn <= 3, worstFurn);
check(`rotated houses: oriented collision verified on pieces (got ${collisionChecked})`, collisionChecked >= 10, collisionChecked);

// --- axis-aligned control: the fix is a no-op there ---
let aaWallBad = 0;
let aaFurnBad = 0;
let aaRotBad = 0;
for (const { bi, theta } of aaSample) {
  const b = map.buildings[bi];
  const door = computeDoor(b, nearestRoadDist);
  const it = generateInterior(b, 1000003 + bi * 7919, door);
  // the frame itself hugs the world axes (|theta| <= 1deg by sampling)
  // and the interior reports it. Wall/furniture tolerance is 1.5deg
  // (looser than the 0.5deg rot check) because the sampled frame can
  // itself sit up to 1deg off axis — the control's job is to catch
  // walls NOT following the frame, not the frame's own tilt.
  if (typeof it.rot !== 'number' || frameDev(it.rot * DEG, theta) > 0.5) aaRotBad++;
  if (Math.abs(theta) > 1) aaRotBad++;
  for (const [x1, y1, x2, y2] of it.walls) {
    const a = Math.atan2(y2 - y1, x2 - x1) * DEG;
    if (frameDev(a, theta) > 1.5) aaWallBad++;
  }
  for (const f of it.furniture) {
    if (typeof f.rot !== 'number' || frameDev(f.rot * DEG, theta) > 1.5) aaFurnBad++;
  }
}
check(`axis-aligned houses (${aaSample.length}): rot ~= 0, walls 0/90deg, furniture rot in {0, 90} (bad rot=${aaRotBad} walls=${aaWallBad} furn=${aaFurnBad})`, aaRotBad === 0 && aaWallBad === 0 && aaFurnBad === 0, `${aaRotBad}/${aaWallBad}/${aaFurnBad}`);

// --- three.js rotation sign (pure math, no three.js import):
// rotation.y = α sends +X to (cos α, 0, −sin α) (right-handed, Y up).
// With α = −rot the mesh long axis lands on (cos rot, 0, sin rot) —
// the world (x, z=y) direction of the furniture's w-axis. This is
// exactly the wall convention rotation.y = −atan2(dz, dx): for a
// direction (cos rot, sin rot) in (x, z), −atan2(sin rot, cos rot)
// equals −rot.
let signOk = true;
for (const rotDeg of [0, 30, 45, 90, 140]) {
  const rot = (rotDeg * Math.PI) / 180;
  const alpha = -rot;
  const mx = Math.cos(alpha); // +X -> (mx, 0, mz)
  const mz = -Math.sin(alpha);
  if (!approx(mx, Math.cos(rot)) || !approx(mz, Math.sin(rot))) signOk = false;
  if (!approx(-Math.atan2(Math.sin(rot), Math.cos(rot)), -rot)) signOk = false;
}
check('three.js rotation.y = -rot puts the mesh long axis on (cos rot, sin rot)', signOk, '');

console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
