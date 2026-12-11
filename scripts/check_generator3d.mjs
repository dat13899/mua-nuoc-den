// Đợt 1 loop1-generator — Máy phát đốt xăng + hút xăng từ xe (3D).
// Pure-logic self-check (node, no browser): bundles the pure module
// src/renderer3d/generator3d.ts with esbuild and asserts the burn
// rate, run-dry shutoff, refuel, noise pulse, low-fuel warning and
// vehicle siphon, plus the scene wiring in weather3d.ts / main3d.ts
// (save round-trip of the fuel level, running-only power, noise ->
// alertZombies). The cooking gate it used to pin moved in
// loop2-cooking and came back in fix-gen-cooking: cooking works with
// a lit CAMPFIRE nearby OR grid/generator power (deep.powerOn) —
// vanilla: an electric stove cooks while powered. See the updated
// check below. Run:
// node scripts/check_generator3d.mjs
// Fail-on-old: FAILS on master 9f6dd75 (no generator3d.ts at all).
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'generator3d-bundle.mjs');
buildSync({
  entryPoints: ['src/renderer3d/generator3d.ts'],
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
  GENERATOR3D,
  newGeneratorFuel,
  burnFuel,
  refuelWithCan,
  noiseDue,
  lowFuelDue,
  siphonAmount,
  hoursLeft,
  clampFuel,
  snapshotGeneratorStore,
  generatorsForZone,
  mergeGeneratorSave,
} = M;
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const generatorSrc = readFileSync('src/renderer3d/generator3d.ts', 'utf8');

// --- Constants -----------------------------------------------------------
check('burn rate 4 fuel / game-hour', GENERATOR3D.burnPerHour === 4, GENERATOR3D.burnPerHour);
check('one can = 55 fuel', GENERATOR3D.canFuel === 55, GENERATOR3D.canFuel);
check('tank max 100', GENERATOR3D.fuelMax === 100, GENERATOR3D.fuelMax);
check('noise radius 40m', GENERATOR3D.noiseRadius === 40, GENERATOR3D.noiseRadius);
check('noise every 30 game-min', GENERATOR3D.noiseEveryMin === 30, GENERATOR3D.noiseEveryMin);
check('power radius 22m (old radius kept)', GENERATOR3D.powerRadius === 22, GENERATOR3D.powerRadius);
check('siphon needs >=55 vehicle fuel', GENERATOR3D.siphonMinVehicleFuel === 55, GENERATOR3D.siphonMinVehicleFuel);
check('low-fuel warn at 15', GENERATOR3D.lowFuelWarn === 15, GENERATOR3D.lowFuelWarn);

// --- Burn / run dry -------------------------------------------------------
const g = newGeneratorFuel(55, 0);
check('crafted generator starts at 55 and running', g.fuel === 55 && g.running, `${g.fuel}/${g.running}`);
check('10 game-hours burn 40 fuel, still running', burnFuel(g, 10) === false && g.fuel === 15 && g.running, `${g.fuel}/${g.running}`);
check('hours left at 15 fuel is 3.75', Math.abs(hoursLeft(g) - 3.75) < 1e-9, hoursLeft(g));
check('burning the last fuel switches it off', burnFuel(g, 4) === true && g.fuel === 0 && !g.running, `${g.fuel}/${g.running}`);
check('a dry generator burns nothing more', burnFuel(g, 5) === false && g.fuel === 0, g.fuel);
check('full tank lasts 25 game-hours', Math.abs(hoursLeft(newGeneratorFuel(100)) - 25) < 1e-9, hoursLeft(newGeneratorFuel(100)));
check('dry generator starts switched off', !newGeneratorFuel(0).running, newGeneratorFuel(0).running);
check('fuel clamps to 0-100', clampFuel(150) === 100 && clampFuel(-5) === 0, `${clampFuel(150)}/${clampFuel(-5)}`);

// --- Refuel ---------------------------------------------------------------
const r = newGeneratorFuel(20, 0);
check('one can adds 55 (20 -> 75)', refuelWithCan(r) === 55 && r.fuel === 75, `${r.fuel}`);
check('refuel caps at 100 (75 + 25)', refuelWithCan(r) === 25 && r.fuel === 100, `${r.fuel}`);
check('refuel on a full tank adds 0', refuelWithCan(r) === 0 && r.fuel === 100, `${r.fuel}`);
const dry = newGeneratorFuel(0, 0);
check('refuelling a dry generator restarts it', refuelWithCan(dry) === 55 && dry.fuel === 55 && dry.running, `${dry.fuel}/${dry.running}`);

// --- Noise pulse ------------------------------------------------------------
const n = newGeneratorFuel(55, 1000);
check('no noise before 30 game-min', noiseDue(n, 1029) === false, 'due too early');
check('noise due at exactly 30 game-min', noiseDue(n, 1030) === true, 'not due');
check('noise rearms 30 min after the last pulse', noiseDue(n, 1059) === false && noiseDue(n, 1060) === true, 'rearm');
check('a dry generator never makes noise', noiseDue(newGeneratorFuel(0, 1000), 2000) === false, 'dry noise');
check('noise pulse survives the midnight wrap', noiseDue(newGeneratorFuel(55, 1430), 1460) === true, 'wrap');

// --- Low-fuel warning --------------------------------------------------------
const low = newGeneratorFuel(16, 0);
check('no warning above 15', lowFuelDue(low) === false, 'warned early');
burnFuel(low, 0.5); // 16 -> 14
check('warning fires once at <=15', lowFuelDue(low) === true && low.fuel === 14, `${low.fuel}`);
check('warning does not repeat', lowFuelDue(low) === false, 'repeated');
refuelWithCan(low);
check('refuel rearms the warning', (() => { burnFuel(low, 14); return lowFuelDue(low); })() === true, 'not rearmed');

// --- Siphon ------------------------------------------------------------------
check('vehicle at 65 gives one can (55)', siphonAmount(65) === 55, siphonAmount(65));
check('vehicle at exactly 55 gives one can', siphonAmount(55) === 55, siphonAmount(55));
check('vehicle at 54 gives nothing', siphonAmount(54) === 0, siphonAmount(54));
check('empty vehicle gives nothing', siphonAmount(0) === 0, siphonAmount(0));

// --- Scene wiring (source greps) ----------------------------------------------
check('weather3d: Generator3D carries fuel state', /fuel: GeneratorFuelState/.test(weatherSrc), 'no fuel field');
check('weather3d: placeGenerator takes a fuel level', /placeGenerator\(x: number, z: number, fuel: number/.test(weatherSrc), 'no fuel arg');
check('weather3d: updateGenerators burns + pulses noise', /updateGenerators\(/.test(weatherSrc) && /burnFuel\(g\.fuel/.test(weatherSrc) && /noiseDue\(g\.fuel/.test(weatherSrc), 'no updateGenerators');
check('weather3d: dry generator light goes dark', /applyGeneratorVisual/.test(weatherSrc) && /g\.light\.visible = g\.fuel\.running/.test(weatherSrc), 'no visual switch');
check('weather3d: isPoweredAt only counts running generators', /isPoweredAt/.test(weatherSrc) && /g\.fuel\.running/.test(weatherSrc), 'no isPoweredAt');
check('main3d: save stores fuel + zone per generator (all zones)', /generators: h\.store\(\)\.map\(\(g\) => \(\{[^{}]*fuel: Math\.round\(g\.fuel\), zone: g\.zone/.test(generatorSrc), 'generators not saved per-zone');
check('main3d: saveGame snapshots live fuel into the store first', /h\.setStore\(snapshotGeneratorStore\(h\.store\(\), ctx\.zoneSlug, h\.live\(\)\)\)/.test(generatorSrc), 'save does not snapshot');
check('main3d: load restores the saved fuel level via the store', /mergeGeneratorSave\(h\.store\(\), data\.generators/.test(generatorSrc) && /for \(const g of generatorsForZone\(placedGenerators, fileSlug\)\) fxMgr\.placeGenerator\(g\.x, g\.z, g\.fuel/.test(mainSrc), 'fuel not loaded via store');
check('main3d: no new save field / no version bump', !/generatorsFuel/.test(mainSrc) && /v: 5/.test(mainSrc), 'save shape changed');
check('main3d: main loop burns fuel + alerts zombies on noise', /updateGenerators\(/.test(mainSrc) && /combat\.alert\(x, z, GENERATOR3D\.noiseRadius\)/.test(mainSrc), 'no loop wiring');
// fix-gen-cooking (vanilla): cooking works with a lit campfire nearby
// OR power (deep.powerOn — grid before Day 14, a running generator
// after). The generator still owns running-only heat/power (checked
// right below) and the Day-14 blackout.
check('main3d: cooking works with a lit campfire OR power (stove)', /cookingHeatSource/.test(mainSrc) && /nearestLitCampfire3D\(campfiresHere\(\)/.test(mainSrc) && /if \(deep\.powerOn\) return 'Bếp điện'/.test(mainSrc), 'cooking still campfire-only');
check('main3d: heat/power only counts running generators', /g\.fuel\.running && Math\.hypot\(g\.x - player\.x, g\.z - player\.z\) < GENERATOR3D\.powerRadius/.test(mainSrc), 'nearHeat still any-generator');
check('main3d: HUD shows "Máy phát" power source', /Máy phát/.test(mainSrc) && /powerTxt/.test(mainSrc), 'no HUD text');
// S6c1: the [E] generator entry moved to generator3d.ts — the refuel
// call now lives in tryGeneratorInteract3D, not in main3d.
check('generator3d: E near generator refuels / reports', /refuelWithCan\(f\)/.test(readFileSync('src/renderer3d/generator3d.ts', 'utf8')), 'no E refuel');
check('main3d: vehicle menu siphons fuel (moved from E by loop2-vehicles)', /siphonAmount\(v\.fuel\)/.test(mainSrc), 'no siphon');
check('main3d: craft still costs 3 scrap + 1 can', /countItem\('scrap'\) >= 3 && countItem\('fuel'\) >= 1/.test(mainSrc), 'craft recipe changed');
check('main3d: blackout is per-zone (power3d grid), not global Day-14', /powerGrid = rollPowerGrid\(Object\.keys\(SLUG_TO_ZONE\)\);/.test(mainSrc) && /gridOn\(powerGrid, state\.zoneSlug, state\.day\) \? 'CÓ'/.test(mainSrc), 'per-zone grid missing');

// --- Per-zone survival (loop3-gen-vanish) ---------------------------------
// Bug on live: a generator placed in one zone vanished after a
// portal / debug teleport to another zone and back — loadZone
// clearAll()s the live generators and the restore === null path
// never re-placed them, and the save held only the current zone
// (no zone field), so the autosave then deleted them for good.
// Pure simulation of place -> burn -> leave -> enter other zone ->
// return, using the same store helpers main3d.ts wires in.
check('store helpers exist (snapshot / forZone / merge)', typeof snapshotGeneratorStore === 'function' && typeof generatorsForZone === 'function' && typeof mergeGeneratorSave === 'function', 'helpers missing');
if (typeof snapshotGeneratorStore === 'function' && typeof generatorsForZone === 'function' && typeof mergeGeneratorSave === 'function') {
  // Place in Hoàng Cầu at 55, burn 5 game-hours -> 35, leave.
  let store = [];
  const liveHC = [{ x: 10, z: -20, fuel: 55 }];
  const gState = newGeneratorFuel(55, 0);
  burnFuel(gState, 5);
  liveHC[0].fuel = gState.fuel;
  store = snapshotGeneratorStore(store, 'hoang-cau', liveHC);
  check('snapshot stores the placed generator with live fuel', store.length === 1 && store[0].fuel === 35 && store[0].zone === 'hoang-cau', JSON.stringify(store));
  // Teleport to Phố Cổ: nothing of Hoàng Cầu is placed there.
  const livePC = [];
  store = snapshotGeneratorStore(store, 'pho_co', livePC);
  check('other zone has no generator after teleport', generatorsForZone(store, 'pho_co').length === 0, 'leaked across zones');
  check('store still holds the Hoàng Cầu generator', generatorsForZone(store, 'hoang-cau').length === 1, 'lost on leave');
  // Teleport back: same spot, same fuel (no burn while away).
  const back = generatorsForZone(store, 'hoang-cau');
  check('returning restores the generator at the same spot + fuel', back.length === 1 && back[0].x === 10 && back[0].z === -20 && back[0].fuel === 35, JSON.stringify(back));
  // A second generator in another zone coexists; re-snapshot of one
  // zone never touches the other's entries.
  store = snapshotGeneratorStore(store, 'pho_co', [{ x: 5, z: 5, fuel: 80 }]);
  check('two zones keep their own generators', generatorsForZone(store, 'hoang-cau').length === 1 && generatorsForZone(store, 'pho_co').length === 1, JSON.stringify(store));
  // Old save without `zone` belongs to the save's zone; a dry one
  // restores at 0 (switched off via newGeneratorFuel).
  let store2 = mergeGeneratorSave([], [{ x: 1, z: 2, fuel: 40 }], 'ga_hanoi');
  check('old save entry without zone lands in the save zone', store2.length === 1 && store2[0].zone === 'ga_hanoi' && store2[0].fuel === 40, JSON.stringify(store2));
  store2 = mergeGeneratorSave(store2, [{ x: 1, z: 2, fuel: 0, zone: 'ga_hanoi' }], 'ga_hanoi');
  check('merge never overwrites the live snapshot with stale save fuel', store2.length === 1 && store2[0].fuel === 40, JSON.stringify(store2));
  const dryRestored = newGeneratorFuel(generatorsForZone(mergeGeneratorSave([], [{ x: 0, z: 0, fuel: 0, zone: 'bach_mai' }], 'bach_mai'), 'bach_mai')[0].fuel, 0);
  check('dry generator restores switched off', dryRestored.fuel === 0 && !dryRestored.running, `${dryRestored.fuel}/${dryRestored.running}`);
  // Invalid save entries are skipped, not crashed on.
  const store3 = mergeGeneratorSave([], [{ x: NaN, z: 1 }, null, { x: 3, z: 4, fuel: 55, zone: 'hoang-cau' }], 'hoang-cau');
  check('bad save entries are skipped', store3.length === 1 && store3[0].x === 3, JSON.stringify(store3));
}
check('main3d: loadZone snapshots the zone being left before clearAll', /const prevZone = state\.zoneSlug;\s*\n\s*placedGenerators = prepareGeneratorStoreForLoad\(placedGenerators, prevZone, liveGenerators\(\), freshStart\)/.test(mainSrc), 'no snapshot before clearAll');
// loop6-newgame-reset: the snapshot goes through prepareGeneratorStoreForLoad
// (freshStart=true skips it for a new character — the old unconditional
// snapshot is what resurrected the dead character's generators).
check('main3d: generator snapshot is gated by freshStart, before clearAll',
  mainSrc.indexOf('prepareGeneratorStoreForLoad(placedGenerators, prevZone, liveGenerators(), freshStart)') >= 0
  && mainSrc.indexOf('prepareGeneratorStoreForLoad(placedGenerators, prevZone, liveGenerators(), freshStart)') < mainSrc.indexOf('fxMgr.clearAll()'),
  'snapshot gate missing or after clearAll');
check('main3d: re-place runs for the entered zone (both restore paths)', /for \(const g of generatorsForZone\(placedGenerators, fileSlug\)\) fxMgr\.placeGenerator\(g\.x, g\.z, g\.fuel, absGameMinutes\(\)\)/.test(mainSrc), 'no per-zone re-place');
check('main3d: fresh character clears the generator store', /placedGenerators = \[\];/.test(mainSrc), 'store not cleared on new character');

// --- S6c1: generator entry lives in generator3d.ts -----------------------
// Entry 'generator' moved out of main3d.ts (registerGeneratorInteracts)
// — prompt + act live in generator3d.ts now, main3d only calls it at boot.
{
  const genSrc = readFileSync('src/renderer3d/generator3d.ts', 'utf8');
  check('S6c1: generator entry lives in generator3d.ts (registerGeneratorInteracts), called at boot',
    genSrc.includes('export function registerGeneratorInteracts()') &&
    genSrc.includes("id: 'generator', priority: 35") &&
    mainSrc.includes('registerGeneratorInteracts();'),
    '');
  check('S6c1: generator prompt lives in the generator3d.ts entry',
    genSrc.includes('Máy phát hết xăng — châm Can xăng') && genSrc.includes('Châm xăng'),
    '');
}
// --- S6c1: tryGeneratorInteract3D with a mock host ------------------------
// Same pattern as S6b's mock-host tests in check_vehicles3d.mjs: a fake
// GeneratorInteractHost records refuel/visual/persist calls, so the
// moved [E] logic runs without a browser.
{
  const mkGen = (fuel) => ({ x: 10, z: 10, fuel: newGeneratorFuel(fuel, 0) });
  const mkCtx = (host, cans) => ({
    px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: (id) => (id === 'fuel' ? cans : 0), generator: host,
  });
  const mkHost = (gen, state) => ({
    nearestGenerator: () => gen,
    applyVisual: () => { state.visual++; },
    removeItem: () => { state.removed++; },
    chime: () => { state.chimed++; },
    toast: (msg) => { state.toasts.push(msg); },
    persist: () => { state.persisted++; },
  });
  const s1 = { visual: 0, removed: 0, chimed: 0, toasts: [], persisted: 0 };
  const g1 = mkGen(50);
  check('S6c1 tryGeneratorInteract3D: has can + not full -> refuels',
    M.tryGeneratorInteract3D(mkCtx(mkHost(g1, s1), 1)) === true && g1.fuel.fuel === 100 && s1.removed === 1 && s1.visual === 1 && s1.persisted === 1,
    `${g1.fuel.fuel}/${s1.removed}/${s1.visual}`);
  const s2 = { visual: 0, removed: 0, chimed: 0, toasts: [], persisted: 0 };
  const g2 = mkGen(100);
  check('S6c1 tryGeneratorInteract3D: full tank + can -> reports full, no refuel',
    M.tryGeneratorInteract3D(mkCtx(mkHost(g2, s2), 1)) === true && s2.removed === 0 && s2.toasts.some((t) => t.includes('đã đầy xăng')),
    s2.toasts.join('|'));
  const s3 = { visual: 0, removed: 0, chimed: 0, toasts: [], persisted: 0 };
  const g3 = mkGen(0);
  check('S6c1 tryGeneratorInteract3D: dry + no can -> reports out of fuel',
    M.tryGeneratorInteract3D(mkCtx(mkHost(g3, s3), 0)) === true && s3.toasts.some((t) => t.includes('hết xăng')),
    s3.toasts.join('|'));
  const s4 = { visual: 0, removed: 0, chimed: 0, toasts: [], persisted: 0 };
  const g4 = mkGen(30);
  check('S6c1 tryGeneratorInteract3D: running partial + no can -> reports level',
    M.tryGeneratorInteract3D(mkCtx(mkHost(g4, s4), 0)) === true && s4.removed === 0 && s4.toasts.some((t) => t.includes('đang chạy')),
    s4.toasts.join('|'));
  const s5 = { visual: 0, removed: 0, chimed: 0, toasts: [], persisted: 0 };
  const noGen = { ...mkHost(null, s5) };
  check('S6c1 tryGeneratorInteract3D: no generator near -> false',
    M.tryGeneratorInteract3D(mkCtx(noGen, 1)) === false, '');
  check('S6c1 tryGeneratorInteract3D: no host -> false',
    M.tryGeneratorInteract3D(mkCtx(undefined, 1)) === false, '');
}

// --- S6c1: portal entry lives in weather3d.ts ------------------------------
// Entry 'portal' moved out of main3d.ts (registerPortalInteracts) —
// prompt + act live in weather3d.ts now, main3d only calls it at boot.
// (weather3d.ts imports three, so it is bundled separately like
// check_vehicles3d.mjs bundles vehicles3d.ts.)
const outW = __checkJoin(__checkTmpdir(), 'weather3d-portal-bundle.mjs');
buildSync({
  entryPoints: ['src/renderer3d/weather3d.ts'],
  bundle: true,
  format: 'esm',
  outfile: outW,
  logLevel: 'silent',
});
const W = await import(__checkFileURL(outW).href);
{
  check('S6c1: portal entry lives in weather3d.ts (registerPortalInteracts), called at boot',
    weatherSrc.includes('export function registerPortalInteracts()') &&
    weatherSrc.includes("id: 'portal', priority: 30") &&
    mainSrc.includes('registerPortalInteracts();'),
    '');
  check('S6c1: portal prompt lives in the weather3d.ts entry',
    weatherSrc.includes("`🚦 [E] ${p.label}`"),
    '');
  const mkCtx = (host) => ({
    px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: () => 0, portal: host,
  });
  const portal = { to: 'pho_co', slug: 'pho-co', label: 'Phố Cổ — Hồ Gươm', x: 10, z: 10 };
  const state = { travelled: null };
  const host = { nearestPortal: () => portal, travel: (p) => { state.travelled = p; } };
  check('S6c1 tryPortalInteract3D: portal near -> travels',
    W.tryPortalInteract3D(mkCtx(host)) === true && state.travelled === portal, '');
  const far = { ...host, nearestPortal: () => null };
  check('S6c1 tryPortalInteract3D: no portal near -> false',
    W.tryPortalInteract3D(mkCtx(far)) === false && state.travelled === portal, '');
  check('S6c1 tryPortalInteract3D: no host -> false',
    W.tryPortalInteract3D(mkCtx(undefined)) === false, '');
}

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
