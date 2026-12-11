// loop6-rainbarrel check (node, no browser): rain barrel / rain
// collector for the 3D game. Runtime test of the pure module
// src/renderer3d/rainbarrel3d.ts (bundled with esbuild, same pattern
// as check_forage3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts and README.md (main3d touches
// document/THREE/WebGL at top level, so the DOM wiring itself is
// asserted statically; the eye-check after deploy covers the real
// behaviour).
//
// What it pins (numbers: vanilla B42 barrel via PZwiki — 600 L,
// Mộc 5, 6 ván + 5 đinh + 4 túi rác/1 bạt, +50 XP, 4,5 L/giờ lúc
// mưa to nhất — adapted to 3D, see rainbarrel3d.ts header):
// - craft: 4 plank + 4 nails + 1 cloth (cloth = B42 tarp liner),
//   Crafting >= 3, +50 XP; anything short fails with a reason;
// - placement: outdoors ONLY (rain never falls indoors), no water /
//   road / built-on / within 2 m of another barrel, in bounds;
// - rain: +4 units per rainy game-hour, 0 when dry or full; full
//   (100) after 25h of continuous rain (~1 rainy day); capacity
//   100 units = 10 bottles (1 bottle = 10 units);
// - drink: 10 units = +45 thirst +25 stamina (same as a
//   water_bottle); a half-full drink scales down, an empty barrel
//   gives nothing;
// - water plot: 10 units = +50 soil water (same as 1 bottle);
//   under 10 units the barrel spends nothing;
// - per-zone save: merge/forZone/snapshot round-trip, dedup < 0.6 m,
//   zone-less old entries belong to the save's zone, a missing list
//   loads with no barrels (old-save compatible, no version bump).
// Fail-on-old: FAILS on master fc7100f (no rainbarrel3d.ts at all).
// Run: node scripts/check_rainbarrel3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- bundle the pure module (fail-on-old: missing on master fc7100f) ---
const out = join(tmpdir(), 'check-rainbarrel3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-rainbarrel3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: rainbarrel3d module missing/unbundlable (old code has no rain barrel): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  RAINBARREL3D, barrelBottlesLeft, barrelLabel3D, barrelsForZone,
  canCraftRainBarrel, canPlaceBarrelAt3D, clampBarrelWater,
  drinkFromBarrel, fillBarrelRain, mergeRainBarrelSave,
  newRainBarrel3D, snapshotRainBarrelStore, tickRainBarrels,
  waterPlotFromBarrel, tryBarrelInteract3D,
} = m;

// --- constants (vanilla B42 barrel, scaled to 3D — see header) ---
check('barrel: capacity 100 units (= 10 bottles)', RAINBARREL3D.capacity === 100, String(RAINBARREL3D.capacity));
check('barrel: 10 units per bottle', RAINBARREL3D.unitsPerBottle === 10, String(RAINBARREL3D.unitsPerBottle));
check('barrel: fill 4/h while raining (≈ vanilla 4.5 L/h)', RAINBARREL3D.fillPerHour === 4, String(RAINBARREL3D.fillPerHour));
check('barrel: reach 2.8 m (same as plots/traps)', RAINBARREL3D.reach === 2.8, String(RAINBARREL3D.reach));
check('barrel: craft 4 plank + 4 nails + 1 cloth', RAINBARREL3D.craftPlanks === 4 && RAINBARREL3D.craftNails === 4 && RAINBARREL3D.craftCloth === 1, `${RAINBARREL3D.craftPlanks}/${RAINBARREL3D.craftNails}/${RAINBARREL3D.craftCloth}`);
check('barrel: min Crafting 3', RAINBARREL3D.minCrafting === 3, String(RAINBARREL3D.minCrafting));
check('barrel: craft XP 50 (vanilla B42 barrel)', RAINBARREL3D.craftXp === 50, String(RAINBARREL3D.craftXp));
check('barrel: drink +45 thirst +25 stamina (= 1 bottle)', RAINBARREL3D.drinkThirst === 45 && RAINBARREL3D.drinkStamina === 25, `${RAINBARREL3D.drinkThirst}/${RAINBARREL3D.drinkStamina}`);

// --- craft gate ---
check('craft: full materials + Crafting 3 passes', canCraftRainBarrel(4, 4, 1, 3).ok);
check('craft: Crafting 2 fails', !canCraftRainBarrel(9, 9, 9, 2).ok, JSON.stringify(canCraftRainBarrel(9, 9, 9, 2)));
check('craft: 3 planks fail', !canCraftRainBarrel(3, 4, 1, 5).ok);
check('craft: 3 nails fail', !canCraftRainBarrel(4, 3, 1, 5).ok);
check('craft: 0 cloth fails', !canCraftRainBarrel(4, 4, 0, 5).ok);
check('craft: failure carries a reason', canCraftRainBarrel(4, 4, 0, 5).reason.length > 0);

// --- placement: outdoors only + ground rules ---
const openWorld = {
  isWater: () => false,
  isInsideBuilding: () => false,
  roadEdgeDist: () => 5,
  builtNear: () => false,
  barrelNear: () => false,
  inBounds: () => true,
};
check('place: open ground is legal', canPlaceBarrelAt3D(10.5, 20.5, openWorld).ok);
check('place: indoors is REFUSED (rain never falls inside)', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, isInsideBuilding: () => true }).ok);
check('place: indoors reason says outdoors', /ngoài trời/.test(canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, isInsideBuilding: () => true }).reason));
check('place: on water refused', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, isWater: () => true }).ok);
check('place: on road refused', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, roadEdgeDist: () => 0 }).ok);
check('place: built-on refused', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, builtNear: () => true }).ok);
check('place: within 2 m of another barrel refused', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, barrelNear: () => true }).ok);
check('place: out of bounds refused', !canPlaceBarrelAt3D(10.5, 20.5, { ...openWorld, inBounds: () => false }).ok);

// --- rain fill ---
{
  const b = newRainBarrel3D(10.5, 20.5, 'hoang-cau');
  check('fill: new barrel starts empty', b.water === 0, String(b.water));
  check('fill: 24h of rain adds 96 units', approx(fillBarrelRain(b, 24, true), 96) && approx(b.water, 96), String(b.water));
  check('fill: 1 more rainy hour fills it (25h total ≈ 1 rainy day)', approx(fillBarrelRain(b, 1, true), 4) && approx(b.water, 100), String(b.water));
  check('fill: a full barrel collects nothing more', fillBarrelRain(b, 5, true) === 0 && b.water === 100, String(b.water));
  const dry = newRainBarrel3D(0, 0);
  check('fill: no rain = no water', fillBarrelRain(dry, 24, false) === 0 && dry.water === 0, String(dry.water));
  check('fill: zero hours = no water', fillBarrelRain(dry, 0, true) === 0 && dry.water === 0, String(dry.water));
  check('clamp: water never exceeds 100', clampBarrelWater(250) === 100, String(clampBarrelWater(250)));
  check('clamp: water never goes below 0', clampBarrelWater(-5) === 0, String(clampBarrelWater(-5)));
}
{
  const a = newRainBarrel3D(0, 0, 'hoang-cau');
  const c = newRainBarrel3D(5, 5, 'hoang-cau');
  check('tick: two barrels fill together (8 units per rainy hour)', tickRainBarrels([a, c], 1, true) === 8 && a.water === 4 && c.water === 4, `${a.water}/${c.water}`);
  check('tick: dry tick collects nothing', tickRainBarrels([a, c], 10, false) === 0 && a.water === 4, String(a.water));
}

// --- drink ---
{
  const b = newRainBarrel3D(0, 0);
  b.water = 100;
  const d = drinkFromBarrel(b);
  check('drink: full drink takes 10 units', d.taken === 10 && b.water === 90, `${d.taken}/${b.water}`);
  check('drink: full drink = +45 thirst +25 stamina', d.thirst === 45 && d.stamina === 25, `${d.thirst}/${d.stamina}`);
  check('drink: 10 bottles in a full barrel', barrelBottlesLeft({ ...b, water: 100 }) === 10, String(barrelBottlesLeft({ ...b, water: 100 })));
  b.water = 4;
  const s = drinkFromBarrel(b);
  check('drink: 4 units left gives a partial drink (scaled)', s.taken === 4 && s.thirst === 18 && s.stamina === 10 && b.water === 0, `${s.taken}/${s.thirst}/${s.stamina}/${b.water}`);
  const e = drinkFromBarrel(b);
  check('drink: empty barrel gives nothing', e.taken === 0 && e.thirst === 0 && e.stamina === 0, `${e.taken}/${e.thirst}`);
}

// --- water a farm plot from the barrel ---
{
  const b = newRainBarrel3D(0, 0);
  b.water = 50;
  const plot = { water: 30 };
  check('water plot: 10 units -> +50 soil water', waterPlotFromBarrel(b, plot) === 80 && b.water === 40, `${plot.water}/${b.water}`);
  const dryPlot = { water: 80 };
  check('water plot: soil water caps at 100', waterPlotFromBarrel(b, dryPlot) === 100 && b.water === 30, `${dryPlot.water}/${b.water}`);
  b.water = 9;
  const p2 = { water: 10 };
  check('water plot: under 10 units spends nothing', waterPlotFromBarrel(b, p2) === -1 && b.water === 9 && p2.water === 10, `${b.water}/${p2.water}`);
}

// --- prompt label ---
{
  const b = newRainBarrel3D(0, 0);
  check('label: empty barrel says it waits for rain', /trống/.test(barrelLabel3D(b)) && /mưa/.test(barrelLabel3D(b)), barrelLabel3D(b));
  b.water = 37;
  check('label: shows the level', /37\/100/.test(barrelLabel3D(b)), barrelLabel3D(b));
  check('label: plot needing water offers watering, not drinking', /tưới luống/.test(barrelLabel3D(b, true)) && !/\[E\] uống/.test(barrelLabel3D(b, true)), barrelLabel3D(b, true));
  check('label: otherwise offers a drink', /uống/.test(barrelLabel3D(b, false)), barrelLabel3D(b, false));
}

// --- per-zone save (loop3-gen-vanish pattern) ---
{
  const store = mergeRainBarrelSave([], [{ x: 10, z: 20, water: 42, zone: 'hoang-cau' }, { x: 30, z: 40, water: 7 }], 'pho-co');
  check('save: merge keeps zoned + zone-less (fallback) entries', store.length === 2, String(store.length));
  check('save: zone-less entry takes the save zone', store[1].zone === 'pho-co', String(store[1].zone));
  check('save: water survives the merge', store[0].water === 42, String(store[0].water));
  check('save: barrelsForZone filters by zone', barrelsForZone(store, 'hoang-cau').length === 1 && barrelsForZone(store, 'pho-co').length === 1, `${barrelsForZone(store, 'hoang-cau').length}/${barrelsForZone(store, 'pho-co').length}`);
  const dup = mergeRainBarrelSave(store, [{ x: 10.2, z: 20.1, water: 99, zone: 'hoang-cau' }], 'hoang-cau');
  check('save: same-zone entry < 0.6 m away keeps the store level (no dupe)', dup.length === 2 && dup[0].water === 42, `${dup.length}/${dup[0].water}`);
  const snap = snapshotRainBarrelStore(store, 'hoang-cau', [{ x: 10, z: 20, water: 55, zone: 'hoang-cau' }]);
  check('save: snapshot replaces only that zone', snap.length === 2 && snap.find((b) => b.zone === 'hoang-cau').water === 55 && snap.find((b) => b.zone === 'pho-co').water === 7, JSON.stringify(snap));
  check('save: missing list loads with no barrels (old save)', mergeRainBarrelSave([], undefined, 'hoang-cau').length === 0);
  check('save: junk entries are dropped', mergeRainBarrelSave([], [{ x: 'a', z: 1 }, null, { x: 1, z: 2, water: 500 }], 'hoang-cau').length === 1, String(mergeRainBarrelSave([], [{ x: 'a', z: 1 }, null, { x: 1, z: 2, water: 500 }], 'hoang-cau').length));
  check('save: over-full water clamps on load', mergeRainBarrelSave([], [{ x: 1, z: 2, water: 500 }], 'hoang-cau')[0].water === 100, String(mergeRainBarrelSave([], [{ x: 1, z: 2, water: 500 }], 'hoang-cau')[0].water));
}

// --- static wiring: main3d.ts + README.md ---
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: rain tick sống ở đây
const forage3d = readFileSync('src/renderer3d/forage3d.ts', 'utf8'); // S5: trap entry lives here
const rainbarrelSrc = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8'); // S6c2: rain-barrel entry lives here
const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: farm entry lives here
const readme = readFileSync('README.md', 'utf8');
const count = (src, sub) => src.split(sub).length - 1;

check('wire: rainbarrel3d imported in main3d', main3d.includes("from './rainbarrel3d'"), 'no import');
check('wire: rain_barrel item in the catalog', /rain_barrel: \{ id: 'rain_barrel'/.test(main3d), 'no ITEMS entry');
check('wire: craft recipe in renderCraftModal', main3d.includes("id: 'rain_barrel'"), 'no recipe');
check('wire: craft handler consumes 4 plank + 4 nails + 1 cloth', /id === 'rain_barrel'/.test(main3d) && main3d.includes("removeItem('plank', 4)") && main3d.includes("removeItem('nails', 4)") && main3d.includes("removeItem('cloth', 1)"), 'handler/materials missing');
check('wire: craft handler gates on Crafting 3', main3d.includes('canCraftRainBarrel('), 'no canCraftRainBarrel gate');
check('wire: tryBarrelInteract exists', rainbarrelSrc.includes('export function tryBarrelInteract3D'), 'no tryBarrelInteract3D');
check('wire: registry calls tryBarrelInteract after traps, before farming',
  (() => {
    // S5: trap entry moved to forage3d.ts; S6c2: rain-barrel to
    // rainbarrel3d.ts, farm to farming3d.ts — merge all tables.
    const regPairs = [
      ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...forage3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...rainbarrelSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...farmingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ].map((m) => [m[1], Number(m[2])]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('trap') === 80 && pri('rain-barrel') === 85 && pri('farm') === 90
      && rainbarrelSrc.includes('act: (_t, ctx) => { tryBarrelInteract3D(ctx); }');
  })(), 'E order wrong (must be trap -> barrel -> farm)');
check('wire: barrel prompt lives in the rain-barrel registry entry (after trap, before plot)',
  (() => {
    // S5: trap prompt now lives in the forage3d trap entry; S6c2:
    // barrel prompt in rainbarrel3d, plot prompt in farming3d —
    // order is by registry priority, not by text position anymore.
    const regPairs = [
      ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...forage3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...rainbarrelSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...farmingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ].map((m) => [m[1], Number(m[2])]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('trap') === 80 && pri('rain-barrel') === 85 && pri('farm') === 90
      && forage3d.includes('trapLabel3D') // trap entry prompt (forage3d)
      && rainbarrelSrc.includes('barrelLabel3D') && farmingSrc.includes('plotLabel3D(p)');
  })(), 'prompt order wrong (must be trap -> barrel -> plot)');
check('wire: rain tick uses the live rain flag (no fresh roll, S10d)', main3d.includes('worldSim.tickRainBarrelsHere()') && /this\.sim\.fxMgr\.raining/.test(worldSim3dSrc.slice(worldSim3dSrc.indexOf('tickRainBarrelsHere()'), worldSim3dSrc.indexOf('tickRainBarrelsHere()') + 1200)), 'no live-rain tick');
check('wire: barrel visuals rebuilt on loadZone', count(main3d, 'refreshBarrelVisuals()') >= 3, `only ${count(main3d, 'refreshBarrelVisuals()')} calls`);
check('wire: saveGame serialises rainBarrels', main3d.includes('rainBarrels'), 'no save field');
check('wire: loadZone merges saved barrels', rainbarrelSrc.includes('mergeRainBarrelSave([], data.rainBarrels'), 'no merge on load');
check('wire: fresh character clears barrels', (() => {
  const s = main3d.slice(main3d.indexOf('forageTraps = [];'), main3d.indexOf('forageTraps = [];') + 800);
  return s.includes('rainBarrels = [];');
})(), 'new character keeps old barrels');
check('wire: barrel water level shown in the craft modal list', main3d.includes('barrelListHtml'), 'no barrel list in [C]');
check('wire: README documents the barrel', /Thùng chứa nước mưa/.test(readme) && /100 đơn vị/.test(readme), 'README missing');
check('wire: README [E] order lists the barrel between trap and farm', /bẫy → .*thùng mưa.* → .*nông trại/.test(readme), 'README E order missing barrel');

// --- S6c2: tryBarrelInteract3D with a mock host -----------------------------
// The moved [E] action runs in node against a fake world: barrel list,
// plot list, inventory, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map([['rain_barrel', over.held ?? 0]]);
    const barrels = over.barrels ?? [];
    const plots = over.plots ?? [];
    const toasts = [];
    const drinks = [];
    const xpCalls = [];
    const placed = [];
    const removed = [];
    let tutDone = 0;
    const host = {
      nearestBarrel: () => barrels[0] ?? null,
      blockedByContainerOrDoor: () => over.blockedByDoor ?? false,
      nearestPlot: (_maxD) => plots[0] ?? null,
      digSpot: () => ({ x: 1, z: 2 }),
      placeCheck: (_x, _z) => over.placeCheck ?? { ok: true, reason: '' },
      placeBarrel: (x, z) => { placed.push([x, z]); },
      barrelChanged: () => {},
      plotChanged: () => {},
      drink: (thirst, stamina) => { drinks.push([thirst, stamina]); },
      tut: (n) => { tutDone = n; },
      removeItem: (id, qty) => { removed.push([id, qty]); inv.set(id, (inv.get(id) ?? 0) - qty); return true; },
      addSurvivalXp: (n) => { xpCalls.push(n); },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => {},
      blocked: () => over.blocked ?? false,
      zoneSlug: () => 'pho-co',
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      barrel: host,
    };
    return { inv, barrels, plots, toasts, drinks, xpCalls, placed, removed, host, ctx, get tutDone() { return tutDone; } };
  };
  // Drink from a full barrel: +45 thirst +25 stamina, toast, true.
  const w1 = makeWorld({ barrels: [newRainBarrel3D(0, 0, 'pho-co')] });
  w1.barrels[0].water = 50;
  check('S6c2 tryBarrelInteract3D: drinks from a barrel (+45 khát)',
    tryBarrelInteract3D(w1.ctx) === true && w1.drinks.join() === '45,25' &&
    w1.barrels[0].water === 40 && w1.toasts.some((m) => m.includes('Uống nước mưa')), `${w1.drinks}`);
  // Empty barrel: toast, true, no drink.
  const w2 = makeWorld({ barrels: [newRainBarrel3D(0, 0, 'pho-co')] });
  w2.barrels[0].water = 0;
  check('S6c2 tryBarrelInteract3D: empty barrel -> toast, no drink',
    tryBarrelInteract3D(w2.ctx) === true && w2.drinks.length === 0 &&
    w2.toasts.some((m) => m.includes('Thùng đang trống')), '');
  // Thirsty plot + barrel with water: waters the plot first (not drink).
  const w3 = makeWorld({
    barrels: [newRainBarrel3D(0, 0, 'pho-co')],
    plots: [{ x: 0, z: 0, crop: 'cabbage', progress: 0.5, water: 50, dryDays: 0, dead: false }],
  });
  w3.barrels[0].water = 50;
  check('S6c2 tryBarrelInteract3D: thirsty plot is watered before drinking',
    tryBarrelInteract3D(w3.ctx) === true && w3.plots[0].water === 100 &&
    w3.barrels[0].water === 40 && w3.drinks.length === 0 &&
    w3.toasts.some((m) => m.includes('Đã tưới luống')) && w3.xpCalls.includes(5), '');
  // Container/door in reach claims [E] first.
  const w4 = makeWorld({ barrels: [newRainBarrel3D(0, 0, 'pho-co')], blockedByDoor: true });
  w4.barrels[0].water = 50;
  check('S6c2 tryBarrelInteract3D: container/door near a barrel -> [E] yields (false)',
    tryBarrelInteract3D(w4.ctx) === false && w4.drinks.length === 0, '');
  // Blocked world: nothing happens.
  const w5 = makeWorld({ blocked: true, barrels: [newRainBarrel3D(0, 0, 'pho-co')] });
  check('S6c2 tryBarrelInteract3D: blocked world -> false',
    tryBarrelInteract3D(w5.ctx) === false, '');
  // Place a held barrel outdoors.
  const w6 = makeWorld({ held: 1 });
  check('S6c2 tryBarrelInteract3D: places a held barrel outdoors',
    tryBarrelInteract3D(w6.ctx) === true && w6.placed.join() === '1,2' &&
    w6.removed.some(([id]) => id === 'rain_barrel') &&
    w6.toasts.some((m) => m.includes('Đã đặt Thùng chứa nước mưa')), '');
  // No barrel, none held: nothing to do.
  const w7 = makeWorld();
  check('S6c2 tryBarrelInteract3D: no barrel, none held -> false',
    tryBarrelInteract3D(w7.ctx) === false, '');
  // Placement refused indoors: toast with the reason, no place.
  const w8 = makeWorld({ held: 1, placeCheck: { ok: false, reason: 'Chỉ đặt ngoài trời!' } });
  check('S6c2 tryBarrelInteract3D: refused placement -> toast, no barrel placed',
    tryBarrelInteract3D(w8.ctx) === true && w8.placed.length === 0 &&
    w8.toasts.some((m) => m.includes('Chỉ đặt ngoài trời')), '');
}

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('RAINBARREL CHECK FAILED');
  process.exit(1);
}
console.log('RAINBARREL CHECK PASSED');
