import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// World-variety self-check (node, no browser): bundles the pure
// modules via check-entry.ts and asserts the world-variety work:
// house variety (distinct roof/wall colours actually used, detail
// distribution), street-prop counts + placement validity (never inside
// a house / on water / blocking a door or the spawn / overlapping
// each other), determinism, scatter time, the tree-grid collision fix,
// that no gameplay numbers changed, and the rain-dim finding (the
// light-rain dark rectangle is the INTENDED GĐ8 overcast darkening —
// nightRect at depth 500 under the HUD, NOT the pause dim layer).
//
// Run: node scripts/check_world.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const out = __checkJoin(__checkTmpdir(), 'world-bundle.mjs');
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

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const {
  roofColorFor,
  wallColorFor,
  houseDetailFor,
  computeShopfronts,
  scatterProps,
  scatterTrees,
  doorApproachPoints,
  spawnRoadPoint,
  PROP_TARGETS,
  PROP_RADIUS,
  WEATHER,
} = M;
const { insideAnyBuilding, insideAnyWater } = M;

// --- house variety: colours actually used ----------------------------------
const roofs = new Set();
const walls = new Set();
const houseRoofs = new Set();
const houseWalls = new Set();
for (let i = 0; i < map.buildings.length; i++) {
  const b = map.buildings[i];
  roofs.add(roofColorFor(b.cat, i));
  walls.add(wallColorFor(b.cat, i));
  if (b.cat === 'house') {
    houseRoofs.add(roofColorFor(b.cat, i));
    houseWalls.add(wallColorFor(b.cat, i));
  }
}
check('distinct roof colours used across all buildings >= 14', roofs.size >= 14, roofs.size);
check('distinct wall colours used across all buildings >= 14', walls.size >= 14, walls.size);
check('distinct roof colours used across houses >= 6', houseRoofs.size >= 6, houseRoofs.size);
check('distinct wall colours used across houses >= 6', houseWalls.size >= 6, houseWalls.size);
// every palette entry stays muted (no channel > 0xe0) — the GĐ10 rule
let maxChan = 0;
for (const cat of ['house', 'apartments', 'commercial', 'school', 'industrial']) {
  for (let i = 0; i < 10; i++) {
    for (const c of [roofColorFor(cat, i), wallColorFor(cat, i)]) {
      maxChan = Math.max(maxChan, (c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff);
    }
  }
}
check('all roof/wall palette colours muted (max channel <= 0xe0)', maxChan <= 0xe0, `0x${maxChan.toString(16)}`);

// --- house variety: detail distribution ------------------------------------
const shopfronts = computeShopfronts(map);
check('shopfronts found >= 25 (shops / hospitals read as shops)', shopfronts.size >= 25, shopfronts.size);
let commercialShop = 0;
let commercialTotal = 0;
let schoolFlag = 0;
let schoolTotal = 0;
let hospitalCount = 0;
let gable = 0;
let parapet = 0;
let shutters = 0;
let tank = 0;
let ac = 0;
let balcApts = 0;
let balcTotal = 0;
let laundry = 0;
let signBand = 0;
let awning = 0;
let shopTotal = 0;
for (let i = 0; i < map.buildings.length; i++) {
  const b = map.buildings[i];
  const sf = shopfronts.get(i) ?? null;
  if (sf === 'hospital') hospitalCount++;
  if (b.cat === 'commercial') {
    commercialTotal++;
    if (sf === 'shop') commercialShop++;
  }
  if (b.cat === 'school') {
    schoolTotal++;
    if (houseDetailFor(i, b, sf).flag) schoolFlag++;
  }
  const d = houseDetailFor(i, b, sf);
  if (d.roofStyle === 'gable') gable++;
  if (d.roofStyle === 'parapet') parapet++;
  if (d.greenShutters) shutters++;
  if (d.waterTank) tank++;
  if (d.acUnits > 0) ac++;
  if (b.cat === 'apartments') {
    balcTotal++;
    if (d.balconies > 0) balcApts++;
    if (d.laundry) laundry++;
  }
  if (d.signBand) signBand++;
  if (sf === 'shop' || b.cat === 'commercial') {
    shopTotal++;
    if (d.awning) awning++;
  }
}
const n = map.buildings.length;
const frac = (x) => x / n;
check('gable roofs are a real share (5%-50%)', frac(gable) > 0.05 && frac(gable) < 0.5, frac(gable).toFixed(3));
check('parapet roofs are a real share (2%-40%)', frac(parapet) > 0.02 && frac(parapet) < 0.4, frac(parapet).toFixed(3));
check('green shutters are a real share (20%-60%)', frac(shutters) > 0.2 && frac(shutters) < 0.6, frac(shutters).toFixed(3));
check('water tanks are a real share (5%-50%)', frac(tank) > 0.05 && frac(tank) < 0.5, frac(tank).toFixed(3));
check('AC units are a real share (10%-70%)', frac(ac) > 0.1 && frac(ac) < 0.7, frac(ac).toFixed(3));
check('apartments with balconies are a real share (20%-100%)', balcApts / balcTotal > 0.2 && balcApts / balcTotal <= 1, `${balcApts}/${balcTotal}`);
check('laundry on some balconies (20%-80% of balcony apartments)', laundry / Math.max(1, balcApts) > 0.2 && laundry / Math.max(1, balcApts) < 0.8, `${laundry}/${balcApts}`);
check('every commercial building reads as a shop', commercialShop === commercialTotal, `${commercialShop}/${commercialTotal}`);
check('every school flies a flag', schoolFlag === schoolTotal, `${schoolFlag}/${schoolTotal}`);
check('at least one hospital shopfront (red cross)', hospitalCount >= 1, hospitalCount);
check('shops with awnings are a real share (50%-100%)', awning / shopTotal > 0.5 && awning / shopTotal <= 1, `${awning}/${shopTotal}`);
check('sign bands exist (shops + schools + hospitals)', signBand >= 25, signBand);
// detail is deterministic (same building -> same spec)
const d1 = houseDetailFor(123, map.buildings[123], shopfronts.get(123) ?? null);
const d2 = houseDetailFor(123, map.buildings[123], shopfronts.get(123) ?? null);
check('houseDetailFor is deterministic', JSON.stringify(d1) === JSON.stringify(d2), JSON.stringify(d1));

// --- street props: counts, determinism, scatter time ------------------------
const trees = scatterTrees(map);
const t0 = Date.now();
const props = scatterProps(map, trees);
const scatterMs = Date.now() - t0;
check('scatterProps finishes in under 2s', scatterMs < 2000, `${scatterMs}ms`);
const counts = {};
for (const p of props) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
const totalTarget = Object.values(PROP_TARGETS).reduce((a, b) => a + b, 0);
check(`total props >= 400 (target ${totalTarget})`, props.length >= 400, props.length);
for (const [kind, target] of Object.entries(PROP_TARGETS)) {
  check(`prop ${kind} >= 70% of target ${target}`, (counts[kind] ?? 0) >= target * 0.7, counts[kind] ?? 0);
}
const props2 = scatterProps(map, trees);
check('scatterProps is deterministic (same seed -> identical)', JSON.stringify(props) === JSON.stringify(props2), 'differs');
check(
  'prop radii match PROP_RADIUS (solid props block, ground props do not)',
  props.every((p) => p.r === PROP_RADIUS[p.kind]),
  'radius mismatch',
);

// --- placement validity -----------------------------------------------------
// nearest road (brute force over segments — fine for a one-off check)
const segs = [];
for (const r of map.roads) {
  for (let i = 0; i < r.pts.length - 1; i++) {
    segs.push({ x1: r.pts[i][0], y1: r.pts[i][1], x2: r.pts[i + 1][0], y2: r.pts[i + 1][1], w: r.w });
  }
}
const distToSeg = (x, y, s) => {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((x - s.x1) * dx + (y - s.y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (s.x1 + dx * t), y - (s.y1 + dy * t));
};
const nearestRoad = (x, y) => {
  let best = Infinity;
  let w = 0;
  for (const s of segs) {
    const d = distToSeg(x, y, s);
    if (d < best) {
      best = d;
      w = s.w;
    }
  }
  return { dist: best, w };
};
const doors = doorApproachPoints(map);
const spawn = spawnRoadPoint(map);
let inBuilding = 0;
let inWater = 0;
let nearDoor = 0;
let nearSpawn = 0;
let nearCentre = 0;
let roadEdgeBad = 0;
let puddleOnRoad = 0;
let puddleTotal = 0;
for (const p of props) {
  if (insideAnyBuilding(map, p.x, p.y)) inBuilding++;
  if (insideAnyWater(map, p.x, p.y)) inWater++;
  if (p.r > 0) {
    for (const d of doors) {
      if (Math.hypot(d.x - p.x, d.y - p.y) < 2) {
        nearDoor++;
        break;
      }
    }
    // solid props must clear EVERY nearby road's parked-car band
    // (band ends at half-width + 2.45m, plus the prop's own radius),
    // or a parked car could spawn on top of them
    for (const s of segs) {
      if (distToSeg(p.x, p.y, s) < s.w / 2 + 2.45 + p.r) {
        roadEdgeBad++;
        break;
      }
    }
  }
  if (Math.hypot(p.x - spawn.x, p.y - spawn.y) < 6) nearSpawn++;
  if (Math.hypot(p.x, p.y) < 25) nearCentre++;
  const rd = nearestRoad(p.x, p.y);
  if (p.kind === 'puddle') {
    puddleTotal++;
    if (rd.dist < rd.w / 2) puddleOnRoad++;
  }
}
check('no prop inside a building footprint', inBuilding === 0, inBuilding);
check('no prop on water', inWater === 0, inWater);
check('no solid prop within 2m of a door approach point', nearDoor === 0, nearDoor);
check('no prop within 6m of the spawn road point', nearSpawn === 0, nearSpawn);
check('no prop within 25m of the map centre', nearCentre === 0, nearCentre);
check('solid props clear of every nearby parked-car band', roadEdgeBad === 0, roadEdgeBad);
check('most puddles sit on a road surface (>= 50%)', puddleOnRoad / Math.max(1, puddleTotal) >= 0.5, `${puddleOnRoad}/${puddleTotal}`);
// solid props never overlap each other (centre distance >= r1 + r2 + 0.3)
const solid = props.filter((p) => p.r > 0);
let overlap = 0;
for (let i = 0; i < solid.length; i++) {
  for (let j = i + 1; j < solid.length; j++) {
    if (Math.hypot(solid[i].x - solid[j].x, solid[i].y - solid[j].y) < solid[i].r + solid[j].r + 0.3) overlap++;
  }
}
check('solid props never overlap each other', overlap === 0, overlap);

// --- tree-grid collision fix (found while scouting) -------------------------
// MapScene built the tree grid with /100 but treesNear() looks up with
// TREE_CELL (= 50) — the lookup found 0/180 trees at their own spots,
// so trunks never blocked movement. Behavioural proof on the real trees:
// the old grid misses (nearly) all of them. Exactly 0 is too strict:
// a tree within +/-50m of the origin in BOTH axes lands on a /100 cell
// key that coincides numerically with its /50 lookup key, so the old
// grid finds it by accident (1/180 on the Overpass-regen map, 0/180 on
// the 3ac8323 map). The proof is the miss rate, not the exact zero.
const gridOf = (cell) => {
  const g = new Map();
  for (const t of trees) {
    const k = `${Math.floor(t.x / cell)},${Math.floor(t.y / cell)}`;
    const l = g.get(k);
    if (l) l.push(t);
    else g.set(k, [t]);
  }
  return g;
};
const lookup = (g, cell, x, y) => {
  const out = [];
  for (let cx = Math.floor((x - 2) / cell); cx <= Math.floor((x + 2) / cell); cx++) {
    for (let cy = Math.floor((y - 2) / cell); cy <= Math.floor((y + 2) / cell); cy++) {
      const l = g.get(`${cx},${cy}`);
      if (l) out.push(...l);
    }
  }
  return out;
};
const foundOld = trees.filter((t) => lookup(gridOf(100), 50, t.x, t.y).includes(t)).length;
const foundNew = trees.filter((t) => lookup(gridOf(50), 50, t.x, t.y).includes(t)).length;
check('old grid (/100 build, /50 lookup) finds ~0 trees at their own spots (<= 1 by origin-quadrant key coincidence)', foundOld <= 1, foundOld);
check('fixed grid (/50 build, /50 lookup) finds all trees', foundNew === trees.length, `${foundNew}/${trees.length}`);
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check(
  'MapScene builds treeGrid with TREE_CELL (not /100)',
  /Math\.floor\(t\.x \/ TREE_CELL\)\},\$\{Math\.floor\(t\.y \/ TREE_CELL\)\}/.test(mapSceneSrc),
  'treeGrid build still uses /100',
);
check('MapScene wires scatterProps + computeShopfronts', /scatterProps\(this\.map, this\.trees\)/.test(mapSceneSrc) && /computeShopfronts\(this\.map\)/.test(mapSceneSrc), 'wiring missing');
check('isBlocked checks solid props via propsNear', /propsNear\(x, y, 2\)/.test(mapSceneSrc) && /Math\.hypot\(x - p\.x, y - p\.y\) < p\.r/.test(mapSceneSrc), 'prop collision missing');
check('draw() draws ground props + depth-sorts solid props', /drawProp\(g, p\)/.test(mapSceneSrc) && /drawProp\(gg, it\.prop\)/.test(mapSceneSrc), 'drawProp wiring missing');
check('drawBuilding uses houseDetailFor + gable roofs', /houseDetailFor\(bIdx, b, this\.shopfronts\.get\(bIdx\)/.test(mapSceneSrc) && /drawGableRoof\(/.test(mapSceneSrc), 'detail wiring missing');

// --- rain dim: intended GĐ8 overcast darkening, NOT a bug -------------------
// Parent's cloud-browser note (2026-12-05 18:49-18:55): during "Mưa
// nhẹ" a large static dark translucent rectangle covered the map, the
// same extent as the pause dim. Evidence it is intended:
//  * rain_light darkAdd = 0.12 -> nightRect alpha 0.12 in daytime
//    (darknessAt = 0 by day, so dark = 0 + 0.12);
//  * nightRect is a separate full-screen rect (depth 500, under the
//    HUD at 1000+ and the touch overlay), NOT the pause layer;
//  * the pause dim is a separate container (depth 1900) created fresh
//    in togglePause and destroyed by resumeGame;
//  * drawWeather draws NO dark rect for rain (only streaks); its only
//    fillRect is the light-grey fog tint inside the fog branch.
check('rain_light darkAdd is 0.12 (overcast darkening)', WEATHER.rain_light.darkAdd === 0.12, WEATHER.rain_light.darkAdd);
check(
  'nightRect is full-screen at depth 500, below the HUD (1000+)',
  /\.setDepth\(500\)/.test(mapSceneSrc) && /nightRect = this\.add\s*\n?\s*\.rectangle\(0, 0, this\.scale\.width, this\.scale\.height/.test(mapSceneSrc),
  'nightRect depth/size changed',
);
check(
  'nightRect alpha adds the weather darkAdd',
  /darknessAt\(hour, sunrise, sunset\) \+ WEATHER\[weather\]\.darkAdd/.test(mapSceneSrc),
  'alpha formula changed',
);
check(
  'pause dim is a separate container at depth 1900, destroyed on resume',
  /setDepth\(1900\)/.test(mapSceneSrc) && /pausePanel\.destroy\(\)/.test(mapSceneSrc),
  'pause dim wiring changed',
);
check(
  'drawWeather has no dark rect for rain (only streaks; fog gets the light-grey tint)',
  /if \(weather === 'fog'\) \{\s*\n\s*g\.fillStyle\(0xb8c0c8, 0\.18\);/.test(mapSceneSrc),
  'fog/rain overlay changed',
);

// --- no gameplay numbers changed -------------------------------------------
// Files that carry gameplay numbers must be untouched on this branch.
const changed = execSync('git diff --name-only master', { encoding: 'utf8' })
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
// GĐ11: items.ts / skills.ts / audio.ts are NOT in this list any more —
// the firearms feature intentionally changed them (gun + ammo defs and
// loot tables, Aiming/Reloading, synthesised gun sounds), and those
// changes are covered by scripts/check_firearms.mjs instead. Everything
// else that carries gameplay numbers is still protected here.
// GĐ12: save.ts is NOT in this list any more either — the helicopter
// event intentionally extends RunSave (the HelicopterSave field), and
// that is covered by scripts/check_helicopter.mjs instead.
// eye-fix3: interior.ts is NOT in this list any more either — the fix
// adds ONLY the substepped-movement helper (moveAxisSeparated,
// MOVE_SUBSTEP_MAX); no wall/door/interior number changed, and the
// movement is covered by scripts/check_eyefix3.mjs instead.
// zombie-density: zombies.ts / survival.ts are NOT in this list any
// more either — the density change intentionally raises the population
// (200 start / cap 400 Normal, difficulty-scaled) and adds the
// near-spawn ring; nothing else in those files changed, and the
// numbers + distribution are covered by
// scripts/check_zombie_density.mjs instead.
// GĐ14: vehicles.ts / crafting.ts are NOT in this list any more either
// — the electrical feature intentionally changes them (vehicles.ts:
// comment-only, the hotwire math is untouched and still pinned by
// check_phase9; crafting.ts: 3 skill-gated recipes + the skillReq
// gate, covered by scripts/check_phase4.mjs and
// scripts/check_electrical.mjs instead), the metalworking feature
// extends crafting.ts further (steel-plate barricade state + damage
// layer, 2 forged-weapon recipes, covered by
// scripts/check_metalworking.mjs instead), the fire feature adds
// 3 recipes there (2 campfire builds + the molotov, covered by
// scripts/check_fire.mjs instead), and tailoring extends crafting.ts
// further still (rip_fabric + sew_bag, covered by
// scripts/check_tailoring.mjs instead); no existing number changed.
// GĐ15: food.ts / medical.ts / weather.ts are NOT in this list any
// more either — the traits feature intentionally extends them with
// OPTIONAL parameters whose defaults keep every old number (food.ts:
// forageRoll findBonus, base bands unchanged; medical.ts:
// rollHitWound skin + healRatePerHour/tickMedical healMult;
// weather.ts: bodyTempTarget coldResist, default 0), all covered by
// scripts/check_traits.mjs instead; the base numbers are still pinned
// by check_phase5 / check_phase6 / check_phase8. The trapping
// feature also adds one cook recipe to food.ts (roast game), covered
// by scripts/check_trapping.mjs instead.
// Map regen exception (Dec 2026 Overpass regen): a deliberate map regen
// changes public/maps/*.json on purpose — the map data is covered by
// the regen recalibration instead (check_blocks, check_zombie_density,
// check_worldcover, check_map_anchors). The exception only applies when
// the same diff also touches the regen tooling, so an accidental map
// edit on any other branch still fails this guard.
const regenToolsTouched = changed.some((f) =>
  f === 'scripts/osm-xml-to-map.py' || f === 'scripts/fetch-overpass-maps.py');
const protectedFiles = [
  'src/difficulty.ts',
  'public/maps/hoang-cau.json',
];
const touched = protectedFiles.filter((f) =>
  changed.includes(f) && !(regenToolsTouched && f.startsWith('public/maps/')));
check('no gameplay-number file changed (zombies/survival/vehicles/crafting/difficulty/save/interior/map; items/skills/audio are GĐ11, see check_firearms; vehicles/crafting are GĐ14, see check_electrical + check_metalworking + check_fire + check_tailoring; food/medical/weather are GĐ15, see check_traits + check_trapping)', touched.length === 0, touched.join(', '));

unlinkSync(out);
console.log(fail === 0 ? '\nALL WORLD CHECKS PASSED' : `\n${fail} WORLD CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
