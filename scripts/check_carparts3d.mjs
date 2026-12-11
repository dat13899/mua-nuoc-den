// Sửa xe bằng phụ tùng thật (đợt 5): xe hỏng từng bộ phận (lốp,
// ắc-quy, bình xăng, động cơ, phanh, đèn), sửa bằng phụ tùng thật
// lục được (lốp xe, ắc-quy, bugi, má phanh, bóng đèn pha, bình
// xăng) + dụng cụ (cờ-lê / tua-vít) + kỹ năng Cơ khí; tháo/lắp
// theo kỹ năng, tháo kém thì phụ tùng mẻ (có thể vỡ hẳn); bình
// xăng nứt rò xăng theo giờ, phanh kém khó dừng, đèn hỏng tắt/mờ
// cụm đèn pha; sổ tình trạng phụ tùng rời lưu save qua fragment
// 'carParts' (không bump v5).
// Pure-module tests via esbuild bundle (mẫu check_fuel3d.mjs),
// drive cả registry save + hourly thật bằng mock host.
// Run: node scripts/check_carparts3d.mjs
// Fail-on-old: FAILS on master 898a475 (no carparts3d.ts, no tank/
// brakes/lights fields, no car-part items).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const src = readFileSync('src/renderer3d/carparts3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const vehSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần + nối dây ----------------------------------------
check('carparts3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('carparts3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('carparts3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('carparts3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('carparts3d: exports remove/install + leak + brake + glow + ledger + registries',
  src.includes('export function removePart') && src.includes('export function installPart')
  && src.includes('export function tankLeakPerHour') && src.includes('export function tickCarPartLeaks')
  && src.includes('export function brakeFactor') && src.includes('export function wearBrakesByDistance')
  && src.includes('export function glowOpacity') && src.includes('export function rollCarPartId')
  && src.includes('export function ledgerPush') && src.includes('export function ledgerPopBest')
  && src.includes('export function registerCarPartsSave') && src.includes('export function registerCarPartsHourly'),
  'missing export');
check('carparts3d: 6 parts with tool + min level',
  src.includes("tires: { itemId: 'car_tire'") && src.includes("battery: { itemId: 'car_battery'")
  && src.includes("lights: { itemId: 'headlight_bulb'") && src.includes("brakes: { itemId: 'brake_pads'")
  && src.includes("tank: { itemId: 'gas_tank'") && src.includes("engine: { itemId: 'spark_plug'"),
  'part defs incomplete');
check('carparts3d: save fragment carParts / key carPartConds, hourly id carparts',
  src.includes("id: 'carParts', keys: ['carPartConds']") && src.includes("id: 'carparts'"),
  'registry ids wrong');
check('clock3d: HourlyCtx has carparts host', clockSrc.includes('carparts?: CarPartsHourlyHost;'), 'no ctx field');
check('save3d: SaveCtx has carParts host', saveSrc.includes('carParts?: CarPartsSaveHost;'), 'no ctx field');
check('main3d: imports carparts3d', main3d.includes("from './carparts3d'"), 'no import');
check('main3d: holds carPartConds ledger + save host + hourly host',
  main3d.includes('let carPartConds: PartCondLedger = {};')
  && main3d.includes('const carPartsSaveHost: CarPartsSaveHost')
  && main3d.includes('const carPartsHourlyHost: CarPartsHourlyHost'), 'no hosts');
check('main3d: registers carParts save + hourly at boot',
  main3d.includes('registerCarPartsSave();') && main3d.includes('registerCarPartsHourly();'), 'no register');
check('main3d: save ctx + hourly ctx carry carParts',
  main3d.includes('carParts: carPartsSaveHost,') && main3d.includes('carparts: carPartsHourlyHost,'), 'no ctx entry');
check('main3d: 6 part items in ITEMS',
  main3d.includes("car_tire: { id: 'car_tire'") && main3d.includes("car_battery: { id: 'car_battery'")
  && main3d.includes("spark_plug: { id: 'spark_plug'") && main3d.includes("brake_pads: { id: 'brake_pads'")
  && main3d.includes("headlight_bulb: { id: 'headlight_bulb'") && main3d.includes("gas_tank: { id: 'gas_tank'"),
  'missing items');
check('main3d: vehicle modal has Tháo/Lắp buttons + handlers',
  main3d.includes('data-remove-part=') && main3d.includes('data-install-part=')
  && main3d.includes("b.getAttribute('data-remove-part')") && main3d.includes("b.getAttribute('data-install-part')")
  && main3d.includes('removePart(v, part, mech,') && main3d.includes('installPart(v, part, cond, mech,'),
  'no modal buttons');
check('main3d: loot-take + trunk-take push part cond 75 into ledger',
  main3d.includes('if (isCarPartItem(it.id)) for (let i = 0; i < it.qty; i++) ledgerPush(carPartConds, it.id, CARPARTS3D.lootInstallCond);')
  && main3d.includes('if (isCarPartItem(id)) for (let i = 0; i < fit; i++) ledgerPush(carPartConds, id, CARPARTS3D.lootInstallCond);'),
  'no ledger hooks');
check('main3d: drive tick uses brakeFactor + wears brakes',
  main3d.includes('3.2 * brakeFactor(drivingVehicle) * dt') && main3d.includes('wearBrakesByDistance(drivingVehicle, distM);'),
  'no brake wiring');
check('main3d: dead-vehicle message names the dead parts',
  main3d.includes('const deadParts = ') && main3d.includes('Xe chết hẳn (${deadParts.join'),
  'no dead parts message');
check('vehicles3d: 3 new parts in VehiclePart + labels + repair levels',
  vehSrc.includes("export type VehiclePart = 'body' | 'engine' | 'battery' | 'tires' | 'tank' | 'brakes' | 'lights';")
  && vehSrc.includes("tank: 'Bình xăng'") && vehSrc.includes("brakes: 'Phanh'") && vehSrc.includes("lights: 'Đèn pha'")
  && vehSrc.includes('tank: 2, brakes: 2, lights: 1'), 'no new parts');
check('vehicles3d: roll + serialize + applySave carry tank/brakes/lights',
  vehSrc.includes('tank: roll(),') && vehSrc.includes('brakes: roll(),') && vehSrc.includes('lights: roll(),')
  && vehSrc.includes('tank: Math.round(v.tank),') && vehSrc.includes('brakes: Math.round(v.brakes),')
  && vehSrc.includes('lights: Math.round(v.lights),')
  && vehSrc.includes("if (typeof s.tank === 'number') v.tank = clampCond(s.tank);")
  && vehSrc.includes('else v.tank = 60;'), 'no save fields');
check('vehicles3d: tires 0 = dead + refreshLights toggles glow',
  vehSrc.includes("return v.engine <= 0 || v.body <= 0 || v.tires <= 0;")
  && vehSrc.includes('refreshLights(v: Vehicle3D)') && vehSrc.includes('v.headlightGlow.visible = o > 0;'),
  'no dead/lights wiring');
check('loot3d: industrial/commercial shelf + trunk + common part rolls',
  lootSrc.includes("const partCut = buildingCat === 'industrial' ? 0.5 : buildingCat === 'commercial' ? 0.25 : 0;")
  && lootSrc.includes("if (lootKind === 'trunk') {") && lootSrc.includes("if (hit(0.15)) push('car_tire', 1);")
  && lootSrc.includes("if (hit(0.04)) push('spark_plug', 1);"),
  'no loot rolls');
check('README: 205 món + mục sửa xe phụ tùng',
  readme.includes('205 món') && readme.includes('phụ tùng'), 'README not updated');
check('autotest: carparts test registered',
  autoSrc.includes("'carparts'") && autoSrc.includes('carparts: () => this.autotestCarparts()')
  && autoSrc.includes('async autotestCarparts('), 'no autotest');

// --- 1. Bundle + mock world -------------------------------------------------
const outFile = join(tmpdir(), `carparts-check-${process.pid}.mjs`);
buildSync({
  entryPoints: ['scripts/check-carparts3d-entry.ts'],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outFile).href);

const {
  CARPARTS3D, PART_DEFS, partForItemId, isCarPartItem,
  removeChance, installChance, removePart, installPart,
  tankLeakPerHour, tickCarPartLeaks, brakeFactor, wearBrakesByDistance,
  glowOpacity, rollCarPartId,
  ledgerPush, ledgerPopBest, ledgerSetOne, sanitizeLedger,
} = m;

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const mkVeh = (over = {}) => ({
  body: 80, engine: 80, battery: 80, tires: 80, tank: 80, brakes: 80, lights: 80, fuel: 50, ...over,
});

// --- 2. Chances --------------------------------------------------------------
check('chances: remove 50% at req, +10%/level, +10% mechanic, cap 95%',
  removeChance(1, 1, false) === 0.5 && removeChance(3, 1, false) === 0.7
  && removeChance(1, 1, true) === 0.6 && removeChance(10, 1, true) === 0.95, `${removeChance(1, 1, false)}/${removeChance(3, 1, false)}`);
check('chances: install 60% at req (easier than remove)',
  installChance(2, 2, false) === 0.6 && installChance(4, 2, false) === 0.8, String(installChance(2, 2, false)));
check('partForItemId: 6 items map to slots, unknown -> undefined',
  partForItemId('car_tire') === 'tires' && partForItemId('spark_plug') === 'engine'
  && partForItemId('gas_tank') === 'tank' && partForItemId('scrap') === undefined
  && isCarPartItem('brake_pads') && !isCarPartItem('wrench'), 'map wrong');

// --- 3. removePart ------------------------------------------------------------
{
  const v = mkVeh({ tires: 75 });
  const r = removePart(v, 'tires', 1, true, false, () => 0.1);
  check('remove: success clears slot + returns cond + 20 XP',
    r.ok && v.tires === 0 && r.cond === 75 && r.xp === CARPARTS3D.removeXp, JSON.stringify(r));
}
{
  const v = mkVeh({ tires: 75 });
  const r = removePart(v, 'tires', 1, true, false, () => 0.9);
  check('remove: fail damages slot -25, keeps 5 XP, not destroyed',
    !r.ok && v.tires === 50 && r.xp === CARPARTS3D.failXp && !r.destroyed, JSON.stringify(r));
}
{
  const v = mkVeh({ tires: 20 });
  const r = removePart(v, 'tires', 1, true, false, () => 0.9);
  check('remove: fail at 20 -> slot 0, destroyed, no item',
    !r.ok && v.tires === 0 && r.destroyed === true, JSON.stringify(r));
}
{
  const v = mkVeh({ engine: 60 });
  const r = removePart(v, 'engine', 1, true, false, () => 0.1);
  check('remove: engine needs Mechanics 2 (gate, no XP, slot untouched)',
    !r.ok && r.xp === 0 && v.engine === 60 && /Cơ khí 2/.test(r.reason ?? ''), JSON.stringify(r));
}
{
  const v = mkVeh({ lights: 60 });
  const r = removePart(v, 'lights', 1, false, false, () => 0.1);
  check('remove: no tool (screwdriver) -> gate, no XP',
    !r.ok && r.xp === 0 && v.lights === 60 && /Tua-vít/.test(r.reason ?? ''), JSON.stringify(r));
}
{
  const v = mkVeh({ tires: 0 });
  const r = removePart(v, 'tires', 1, true, false, () => 0.1);
  check('remove: slot already 0 -> gate',
    !r.ok && r.xp === 0, JSON.stringify(r));
}

// --- 4. installPart -----------------------------------------------------------
{
  const v = mkVeh({ tires: 0 });
  const r = installPart(v, 'tires', 75, 1, true, false, () => 0.1);
  check('install: success sets slot to part cond + 25 XP',
    r.ok && v.tires === 75 && r.xp === CARPARTS3D.installXp, JSON.stringify(r));
}
{
  const v = mkVeh({ tires: 40 });
  const r = installPart(v, 'tires', 75, 1, true, false, () => 0.1);
  check('install: slot not empty -> must remove old part first',
    !r.ok && r.xp === 0 && v.tires === 40 && /tháo bộ phận cũ/.test(r.reason ?? ''), JSON.stringify(r));
}
{
  const v = mkVeh({ tires: 0 });
  const r = installPart(v, 'tires', 75, 1, true, false, () => 0.9);
  check('install: fail damages part -20 (kept in bag, retry allowed)',
    !r.ok && v.tires === 0 && r.damagedCond === 55 && r.xp === CARPARTS3D.failXp, JSON.stringify(r));
}
{
  const v = mkVeh({ brakes: 0 });
  const r = installPart(v, 'brakes', 80, 1, true, false, () => 0.1);
  check('install: brakes need Mechanics 2 (gate)',
    !r.ok && r.xp === 0 && v.brakes === 0, JSON.stringify(r));
}
{
  const v = mkVeh({ engine: 0 });
  const r = installPart(v, 'engine', 75, 2, true, false, () => 0.1);
  check('install: spark plug revives a dead engine at plug cond',
    r.ok && v.engine === 75, JSON.stringify(r));
}

// --- 5. Tank leak / brakes / lights ------------------------------------------
check('tank leak: 0% at >=50, 2%/h at 25, 4%/h at 0',
  tankLeakPerHour(50) === 0 && tankLeakPerHour(80) === 0
  && Math.abs(tankLeakPerHour(25) - 2) < 1e-9 && tankLeakPerHour(0) === 4, `${tankLeakPerHour(25)}/${tankLeakPerHour(0)}`);
{
  const a = mkVeh({ tank: 0, fuel: 50 });
  const b = mkVeh({ tank: 25, fuel: 50 });
  const c = mkVeh({ tank: 60, fuel: 50 });
  const leaked = tickCarPartLeaks([a, b, c], 2);
  check('tick leaks: 0% tank loses 8 in 2h, 25% loses 4, 60% loses 0',
    Math.abs(leaked - 12) < 1e-9 && a.fuel === 42 && b.fuel === 46 && c.fuel === 50,
    `${leaked}/${a.fuel}/${b.fuel}/${c.fuel}`);
}
{
  const a = mkVeh({ tank: 0, fuel: 3 });
  tickCarPartLeaks([a], 2);
  check('tick leaks: fuel never goes below 0', a.fuel === 0, String(a.fuel));
}
check('brake factor: 1 at >=50, 0.7 at 25, 0.4 at 0',
  brakeFactor({ brakes: 50 }) === 1 && brakeFactor({ brakes: 80 }) === 1
  && Math.abs(brakeFactor({ brakes: 25 }) - 0.7) < 1e-9 && brakeFactor({ brakes: 0 }) === 0.4,
  String(brakeFactor({ brakes: 25 })));
{
  const v = mkVeh({ brakes: 80 });
  wearBrakesByDistance(v, 2000);
  check('brake wear: 0.5/km (80 -> 79 after 2km)', v.brakes === 79, String(v.brakes));
  wearBrakesByDistance(v, 0);
  check('brake wear: 0 meters = no wear', v.brakes === 79, String(v.brakes));
}
check('glow opacity: 0 off, <50 dim 0.45, >=50 full 1',
  glowOpacity(0) === 0 && glowOpacity(30) === 0.45 && glowOpacity(50) === 1 && glowOpacity(100) === 1,
  `${glowOpacity(0)}/${glowOpacity(30)}/${glowOpacity(50)}`);

// --- 6. Ledger ----------------------------------------------------------------
{
  const ledger = {};
  ledgerPush(ledger, 'car_tire', 90);
  ledgerPush(ledger, 'car_tire', 75);
  ledgerPush(ledger, 'spark_plug', 60);
  check('ledger: push keeps all conds', JSON.stringify(ledger.car_tire) === '[90,75]', JSON.stringify(ledger));
  const best = ledgerPopBest(ledger, 'car_tire');
  check('ledger: popBest takes the best (90), leaves 75',
    best === 90 && JSON.stringify(ledger.car_tire) === '[75]', `${best}/${JSON.stringify(ledger.car_tire)}`);
  check('ledger: popBest on empty -> null', ledgerPopBest(ledger, 'car_battery') === null, '');
  ledgerSetOne(ledger, 'spark_plug', 40);
  check('ledger: setOne replaces cond (install fail damage)',
    JSON.stringify(ledger.spark_plug) === '[40]', JSON.stringify(ledger.spark_plug));
  const clean = sanitizeLedger({ car_tire: [90, 150, -5, 'x'], wrench: [80], car_battery: 'nope', spark_plug: [] });
  check('ledger: sanitize clamps 0-100, drops non-part ids + junk',
    JSON.stringify(clean) === JSON.stringify({ car_tire: [90, 100, 0] }), JSON.stringify(clean));
  check('ledger: sanitize non-object -> {}', JSON.stringify(sanitizeLedger(null)) === '{}', '');
}

// --- 7. rollCarPartId distribution --------------------------------------------
{
  const rnd = lcg(7);
  const counts = {};
  for (let i = 0; i < 2000; i++) {
    const id = rollCarPartId(rnd);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  const totalN = Object.values(counts).reduce((a, b) => a + b, 0);
  check('rollCarPartId: all 6 parts roll, tire ~25% / tank ~8%',
    totalN === 2000 && Object.keys(counts).length === 6
    && counts.car_tire > 400 && counts.car_tire < 600
    && counts.gas_tank > 100 && counts.gas_tank < 240,
    JSON.stringify(counts));
}

// --- 8. Save fragment round-trip ----------------------------------------------
{
  m.registerCarPartsSave();
  check('save registry: fragment carParts, key carPartConds',
    m.saveFragmentIds().includes('carParts') && m.saveFragmentKeys().includes('carPartConds'),
    JSON.stringify(m.saveFragmentIds()));
  const ledger = { car_tire: [90, 75], spark_plug: [60] };
  const payload = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    carParts: { ledger: () => ledger, setLedger: (l) => { for (const k of Object.keys(ledger)) delete ledger[k]; Object.assign(ledger, l); } },
  });
  check('assembleSave: writes carPartConds',
    JSON.stringify(payload.carPartConds) === JSON.stringify(ledger), JSON.stringify(payload.carPartConds));
  const ledger2 = { car_tire: [50] };
  m.restoreSave({ carPartConds: { car_tire: [88, 150], wrench: [70], spark_plug: 'junk' } }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    carParts: { ledger: () => ledger2, setLedger: (l) => { for (const k of Object.keys(ledger2)) delete ledger2[k]; Object.assign(ledger2, l); } },
  }, 'main');
  check('restoreSave: sanitizes ledger (clamps, drops non-part ids)',
    JSON.stringify(ledger2) === JSON.stringify({ car_tire: [88, 100] }), JSON.stringify(ledger2));
  const ledger3 = { car_tire: [50] };
  m.restoreSave({}, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    carParts: { ledger: () => ledger3, setLedger: (l) => { for (const k of Object.keys(ledger3)) delete ledger3[k]; Object.assign(ledger3, l); } },
  }, 'main');
  check('restoreSave: old save without carPartConds -> empty ledger',
    JSON.stringify(ledger3) === '{}', JSON.stringify(ledger3));
}

// --- 9. Hourly block ------------------------------------------------------------
{
  m.registerCarPartsHourly();
  check('hourly registry: block carparts registered last',
    m.hourlyEntryIds().includes('carparts'), JSON.stringify(m.hourlyEntryIds()));
  const a = mkVeh({ tank: 0, fuel: 50 });
  const b = mkVeh({ tank: 80, fuel: 50 });
  const vehicles = [a, b];
  m.runHourlyCallbacks({
    day: 3, hour: 10, prevAbsMin: 4000, nowAbsMin: 4060, zoneSlug: 'hoang-cau',
    px: 0, pz: 0, countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
    toast: () => {}, save: () => {},
    carparts: { vehicles: () => vehicles },
  });
  check('hourly tick: cracked tank leaks 4%/h through the real registry',
    a.fuel === 46 && b.fuel === 50, `${a.fuel}/${b.fuel}`);
}

console.log(`\ncarparts3d: ${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
