import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ2 logic self-check (node, no browser): bundles src/items.ts,
// src/interior.ts and src/survival.ts with esbuild and asserts the pure
// helpers + tuning math. Run: node scripts/check_phase2.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase2-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);
const I = M; // items + interior + survival are bundled together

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
  SURVIVAL, barFrac, // survival
  ITEM_DEFS, Inventory, makeItem, itemDef, isBroken, wearPerHit, BARE_HANDS, rollLoot, LOOT_TABLES, // items
  computeDoor, pointInDoorPassage, isWallBlocked, generateInterior, isInteriorWallBlocked, isFurnitureBlocked, distToBoundary, // interior
  mulberry32, pointInPoly,
} = I;

// --- item catalogue ---
check('all defs have weight > 0 and a name', Object.values(ITEM_DEFS).every((d) => d.weight > 0 && d.name.length > 0), '');
check('canned food +30 hunger (GĐ1 value kept)', ITEM_DEFS.canned_food.hunger === SURVIVAL.foodRestore, ITEM_DEFS.canned_food.hunger);
check('water bottle +40 thirst (GĐ1 value kept)', ITEM_DEFS.water.thirst === SURVIVAL.waterRestore, ITEM_DEFS.water.thirst);
check('katana 25 dmg / 2.0m / 50 hits', ITEM_DEFS.katana.damage === 25 && ITEM_DEFS.katana.range === 2.0 && ITEM_DEFS.katana.durability === 50, `${ITEM_DEFS.katana.damage}/${ITEM_DEFS.katana.range}/${ITEM_DEFS.katana.durability}`);
check('weapon damage order: hands 5 < knife 12 < hammer 18 < bat 20 < katana 25',
  BARE_HANDS.damage === 5 && ITEM_DEFS.knife.damage === 12 && ITEM_DEFS.hammer.damage === 18 && ITEM_DEFS.bat.damage === 20 && ITEM_DEFS.katana.damage === 25, '');
check('wear per hit: katana 2 (50 hits), knife 3.33 (30), hammer 1.67 (60), bat 4 (25)',
  approx(wearPerHit(ITEM_DEFS.katana), 2) && approx(wearPerHit(ITEM_DEFS.knife), 100 / 30) && approx(wearPerHit(ITEM_DEFS.hammer), 100 / 60) && approx(wearPerHit(ITEM_DEFS.bat), 4), '');
check('fresh katana not broken; 50 hits breaks it', (() => {
  const k = makeItem('katana');
  if (isBroken(k)) return false;
  for (let i = 0; i < 50; i++) k.condition -= wearPerHit(ITEM_DEFS.katana);
  return isBroken(k) && k.condition <= 0;
})(), '');

// --- inventory: weight / capacity / encumbrance ---
const inv = new Inventory();
check('base capacity 12 kg', inv.capacity === 12, inv.capacity);
check('empty inventory weighs 0', inv.weight === 0, inv.weight);
inv.add(makeItem('canned_food'));
check('1 canned food = 0.6 kg', approx(inv.weight, 0.6), inv.weight);
check('canAdd: 11.4 kg more fits, 12.1 kg does not', inv.canAdd({ weight: 11.4 }) && !inv.canAdd({ weight: 12.1 }), '');
for (let i = 0; i < 19; i++) inv.add(makeItem('canned_food')); // 20 cans = 12.0 kg
check('20 cans = exactly 12.0 kg (full)', approx(inv.weight, 12.0), inv.weight);
check('add() refuses when it would exceed capacity', inv.add(makeItem('water')) === false && inv.items.length === 20, inv.items.length);
check('loadFrac 1.0 at full', approx(inv.loadFrac, 1), inv.loadFrac);
check('speedMult 0.9 at >=75% load', approx(inv.speedMult(), 0.9), inv.speedMult());
check('cannot run at >=90% load', inv.canRun() === false, inv.canRun());
const inv2 = new Inventory();
for (let i = 0; i < 10; i++) inv2.add(makeItem('canned_food')); // 6.0 kg = 50%
check('speedMult 0.95 at 50% load', approx(inv2.speedMult(), 0.95), inv2.speedMult());
check('can run at 50% load', inv2.canRun() === true, inv2.canRun());
const inv3 = new Inventory();
for (let i = 0; i < 8; i++) inv3.add(makeItem('canned_food')); // 4.8 kg = 40%
check('speedMult 1.0 below 50% load', approx(inv3.speedMult(), 1), inv3.speedMult());
check('removeAt out of range returns null', inv3.removeAt(99) === null, '');
check('firstOf/countOf find food', inv3.firstOf('food') !== null && inv3.countOf('food') === 8, inv3.countOf('food'));

// --- backpacks ---
const inv4 = new Inventory();
const school = makeItem('backpack_school');
const hiking = makeItem('backpack_hiking');
check('equipping a backpack NOT in inventory does nothing', (() => { inv4.equipBackpack(school); return inv4.capacity === 12; })(), inv4.capacity);
inv4.add(school);
inv4.equipBackpack(school);
check('school bag worn: capacity 12 + 14 = 26', inv4.capacity === 26, inv4.capacity);
inv4.add(hiking);
inv4.equipBackpack(hiking);
check('switching to hiking bag: capacity 12 + 20 = 32', inv4.capacity === 32, inv4.capacity);
inv4.removeItem(hiking);
check('removing the worn backpack clears it (capacity back to 12)', inv4.capacity === 12 && inv4.wornBackpack === null, inv4.capacity);

// --- loot tables ---
const det = (seed) => {
  const rng = mulberry32(seed);
  return rollLoot('fridge', rng).map((it) => it.defId).join(',');
};
check('loot is deterministic for the same seed', det(12345) === det(12345), det(12345));
check('all rolled items exist in ITEM_DEFS', (() => {
  for (let s = 0; s < 50; s++) {
    for (const it of rollLoot('shelf', mulberry32(s))) if (!ITEM_DEFS[it.defId]) return false;
  }
  return true;
})(), '');
const fridgeCounts = [];
let fridgeEmpty = 0;
for (let s = 0; s < 200; s++) {
  const items = rollLoot('fridge', mulberry32(1000 + s));
  fridgeCounts.push(items.length);
  if (items.length === 0) fridgeEmpty++;
}
const fridgeAvg = fridgeCounts.reduce((a, b) => a + b, 0) / fridgeCounts.length;
check('fridge rolls 2-4 items when not empty (avg ~2.7)', fridgeAvg > 2 && fridgeAvg < 4, fridgeAvg);
check('fridge rarely empty (<15% over 200 rolls)', fridgeEmpty < 30, fridgeEmpty);
let deskEmpty = 0;
for (let s = 0; s < 200; s++) if (rollLoot('desk', mulberry32(5000 + s)).length === 0) deskEmpty++;
check('desk is often empty (>10% over 200 rolls)', deskEmpty > 20, deskEmpty);
let wardrobeBag = false;
let shelfWeapon = false;
for (let s = 0; s < 200; s++) {
  if (rollLoot('wardrobe', mulberry32(9000 + s)).some((it) => itemDef(it).kind === 'backpack')) wardrobeBag = true;
  if (rollLoot('shelf', mulberry32(11000 + s)).some((it) => it.defId === 'hammer')) shelfWeapon = true;
}
check('wardrobe can contain a backpack', wardrobeBag, '');
check('shelf can contain a hammer', shelfWeapon, '');
check('loot tables exist for all 7 container types (GĐ9 adds trunk)', Object.keys(LOOT_TABLES).length === 7, Object.keys(LOOT_TABLES).length);

// --- doors + hollow-wall collision ---
const house = { poly: [[0, 0], [12, 0], [12, 8], [0, 8]], h: 3, cat: 'house', type: 'house' };
const roadSouth = (x, y) => Math.hypot(x - 6, y - 20); // road 12m south of the house
const door = computeDoor(house, roadSouth);
check('door is on the south edge (nearest road)', approx(door.mid.y, 8) && approx(door.mid.x, 6), `${door.mid.x},${door.mid.y}`);
check('door outward normal points south (+y)', approx(door.nx, 0) && approx(door.ny, 1), `${door.nx},${door.ny}`);
check('point in door passage: centre yes, 2m away no',
  pointInDoorPassage(6, 8, door) && !pointInDoorPassage(8, 8, door) && !pointInDoorPassage(6, 6.5, door), '');
check('wall band: 0.1m inside the south wall is blocked (door closed)',
  isWallBlocked(6, 7.9, house, door, false) === true, '');
check('wall band: 0.1m inside the south wall is FREE in the open doorway',
  isWallBlocked(6, 7.9, house, door, true) === false, '');
check('wall band: 2m inside the house is free',
  isWallBlocked(6, 6, house, door, false) === false, '');
check('wall band: 0.1m outside the wall is blocked (closed door)',
  isWallBlocked(6, 8.1, house, door, false) === true, '');
check('distToBoundary: centre of 12x8 house is 4m from the nearest wall',
  approx(distToBoundary(6, 4, house), 4), distToBoundary(6, 4, house));

// --- interiors ---
const interior = generateInterior(house, 1000003, door);
check('house 12x8: 2 rooms', interior.rooms.length === 2, interior.rooms.length);
check('house 12x8: divider wall = 2 segments (cut at the doorway)',
  interior.walls.length === 2, interior.walls.length);
check('house 12x8: furniture placed (>=4)', interior.furniture.length >= 4, interior.furniture.length);
check('house 12x8: containers present (fridge+cupboard+wardrobe+shelf)',
  interior.furniture.filter((f) => f.container).length >= 3,
  interior.furniture.filter((f) => f.container).length);
check('all furniture inside the footprint', interior.furniture.every((f) => pointInPoly(f.x, f.y, house.poly)), '');
check('interior is deterministic (same seed = same layout)',
  JSON.stringify(generateInterior(house, 1000003, door)) === JSON.stringify(interior), '');
const shop = { poly: [[0, 0], [20, 0], [20, 10], [0, 10]], h: 4, cat: 'commercial', type: 'retail' };
const shopDoor = computeDoor(shop, roadSouth);
const shopInt = generateInterior(shop, 1000003, shopDoor);
check('shop 20x10: open plan (1 room)', shopInt.rooms.length === 1, shopInt.rooms.length);
check('shop: shelves >= 2 and a counter', shopInt.furniture.filter((f) => f.kind === 'shelf').length >= 2 && shopInt.furniture.some((f) => f.kind === 'counter'), shopInt.furniture.map((f) => f.kind).join(','));
const tiny = { poly: [[0, 0], [4, 0], [4, 4], [0, 4]], h: 3, cat: 'house', type: 'house' };
const tinyInt = generateInterior(tiny, 1000003, computeDoor(tiny, roadSouth));
check('tiny 4x4 house: 1 room, no crash', tinyInt.rooms.length === 1, tinyInt.rooms.length);
// L-shaped footprint: nothing may land outside the polygon
const lshape = { poly: [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], h: 3, cat: 'house', type: 'house' };
const lInt = generateInterior(lshape, 1000003, computeDoor(lshape, roadSouth));
check('L-shaped house: all furniture inside the polygon',
  lInt.furniture.every((f) => pointInPoly(f.x, f.y, lshape.poly)), lInt.furniture.length);
// interior wall collision: midpoint of a divider segment blocks, the gap does not
const seg = interior.walls[0];
const segMid = { x: (seg[0] + seg[2]) / 2, y: (seg[1] + seg[3]) / 2 };
check('divider wall segment blocks movement', isInteriorWallBlocked(segMid.x, segMid.y, interior.walls), '');
const gapX = (interior.walls[0][2] + interior.walls[1][0]) / 2;
const gapY = (interior.walls[0][3] + interior.walls[1][1]) / 2;
check('doorway gap in the divider does NOT block', !isInteriorWallBlocked(gapX, gapY, interior.walls), `${gapX},${gapY}`);
const f0 = interior.furniture[0];
check('furniture centre blocks movement', isFurnitureBlocked(f0.x, f0.y, interior.furniture), '');
// a point far from every piece of furniture is free
let freePt = null;
outer: for (let x = 0.5; x < 12; x += 0.5) {
  for (let y = 0.5; y < 8; y += 0.5) {
    if (interior.furniture.every((f) => Math.hypot(f.x - x, f.y - y) > 2)) { freePt = { x, y }; break outer; }
  }
}
check('point far from furniture is free', freePt !== null && !isFurnitureBlocked(freePt.x, freePt.y, interior.furniture), freePt ? `${freePt.x},${freePt.y}` : 'none');

// --- real-map interiors: irregular OSM footprints, not test rectangles ---
import { readFileSync } from 'node:fs';
const realMap = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const allSegs = [];
for (const r of realMap.roads) {
  for (let s = 0; s < r.pts.length - 1; s++) allSegs.push([r.pts[s], r.pts[s + 1]]);
}
const realRoadDist = (x, y) => {
  let best = Infinity;
  for (const [[x1, y1], [x2, y2]] of allSegs) {
    const d = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2 || 1);
    const t = Math.max(0, Math.min(1, d));
    best = Math.min(best, Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1))));
  }
  return best;
};
const byCat = {};
for (let i = 0; i < realMap.buildings.length; i++) {
  const c = realMap.buildings[i].cat;
  (byCat[c] ??= []).push(i);
}
let realOk = true;
let realContainers = 0;
let realFurniture = 0;
let realChecked = 0;
for (const cat of Object.keys(byCat)) {
  const sample = byCat[cat].slice(0, 8); // up to 8 real buildings per category
  for (const bi of sample) {
    const b = realMap.buildings[bi];
    const door = computeDoor(b, realRoadDist);
    // door must sit on a real edge of the polygon
    const onEdge = b.poly.some(([x1, y1], i) => {
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      return Math.abs((x1 + x2) / 2 - door.mid.x) < 0.01 && Math.abs((y1 + y2) / 2 - door.mid.y) < 0.01;
    });
    if (!onEdge) realOk = false;
    const it = generateInterior(b, 1000003 + bi * 7919, door);
    realChecked++;
    realFurniture += it.furniture.length;
    realContainers += it.furniture.filter((f) => f.container).length;
    if (!it.furniture.every((f) => pointInPoly(f.x, f.y, b.poly))) realOk = false;
    // deterministic: regenerate and compare
    if (JSON.stringify(generateInterior(b, 1000003 + bi * 7919, door)) !== JSON.stringify(it)) realOk = false;
  }
}
check(`real map: ${realChecked} buildings across ${Object.keys(byCat).length} cats — interiors valid, doors on real edges, deterministic`, realOk, '');
check('real map: interiors contain furniture + containers', realFurniture > 50 && realContainers > 20, `${realFurniture} furniture / ${realContainers} containers`);

// --- HUD bar math + day length ---
check('barFrac: 50/100 = 0.5, 0 = 0, 150/100 clamps to 1, -5 clamps to 0',
  approx(barFrac(50, 100), 0.5) && barFrac(0, 100) === 0 && barFrac(150, 100) === 1 && barFrac(-5, 100) === 0, '');
check('day length 60 real minutes (Zomboid default)', SURVIVAL.dayLengthRealSec === 3600 && approx(SURVIVAL.minPerRealSec, 0.4), `${SURVIVAL.dayLengthRealSec}/${SURVIVAL.minPerRealSec}`);

unlinkSync(out);
console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
