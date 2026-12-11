// Trạm xăng + hút xăng 3D: bơm Can xăng ở cây xăng (POI kind
// 'fuel' của map thật), bể hữu hạn 20–50 can, bơm cần điện (lưới
// quận còn hoặc máy phát chạy trong 22m), save field `fuelStations`
// optional; xăng xe spawn roll theo loại (ô tô 25–75, xe máy 35–85,
// xe khởi đầu giữ 70/80). Module thuần fuel3d.ts — entry [E]
// 'fuel-pump' (priority 51), save fragment 'fuelStations'.
// Pure-module tests via esbuild bundle (mẫu check_sheetrope3d.mjs),
// drive cả entry registry thật bằng mock host.
// Run: node scripts/check_fuel3d.mjs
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

const src = readFileSync('src/renderer3d/fuel3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const vehSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const htmlSrc = readFileSync('index.html', 'utf8');

// --- 0. Tĩnh: module thuần + nối dây main3d -------------------------------
check('fuel3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('fuel3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('fuel3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('fuel3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('fuel3d: exports tryFuelPumpInteract3D + register fns',
  src.includes('export function tryFuelPumpInteract3D') && src.includes('export function registerFuelInteracts')
  && src.includes('export function registerFuelSave'), 'missing export');
check('fuel3d: no new item (reuses fuel can)', src.includes("fuelItemId: 'fuel'") && !/id: '[a-z_]*hose[a-z_]*'/.test(src), 'new item?');
check('main3d: imports fuel3d', main3d.includes("from './fuel3d'"), 'no import');
check('main3d: holds fuelTanks store', main3d.includes('let fuelTanks: Record<string, number[]> = {};'), 'no store');
check('main3d: binds fuelHost + adds to ctx',
  main3d.includes('const fuelHost: FuelInteractHost') && main3d.includes('fuel: fuelHost,'), 'no host');
check('main3d: binds fuelSaveHost + adds to save ctx',
  main3d.includes('const fuelSaveHost: FuelSaveHost') && main3d.includes('fuelStations: fuelSaveHost,'), 'no save host');
check('main3d: registers fuel-pump entry at boot', main3d.includes('registerFuelInteracts();'), 'no register');
check('main3d: registers fuelStations save fragment', main3d.includes('registerFuelSave();'), 'no save register');
check('main3d: fuel map dots (pool + update + hide)',
  main3d.includes('MAX_FUEL_DOTS = 4') && main3d.includes("el.className = 'fuel-dot'")
  && main3d.includes('fuelStationsForZone(currentMap)') && main3d.includes('for (const el of fuelDotEls)'), 'no dots');
check('index.html: fuel-dots container + css', htmlSrc.includes('id="fuel-dots"') && htmlSrc.includes('.fuel-dot'), 'no html');
check('autotest: fuel test registered',
  autoSrc.includes("'fuel'") && autoSrc.includes('fuel: () => this.autotestFuel()')
  && autoSrc.includes('async autotestFuel('), 'no autotest');
check('vehicles3d: spawn fuel uses rollVehicleFuel',
  vehSrc.includes('export function rollVehicleFuel') && vehSrc.includes('fuel: rollVehicleFuel(kind, starter),'), 'no roll');

// --- 1. Bundle + mock world -------------------------------------------------
const outDir = tmpdir();
const outFile = join(outDir, `fuel-check-${process.pid}.mjs`);
buildSync({
  entryPoints: ['scripts/check-fuel3d-entry.ts'],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outFile).href);

/** Map giả: 2 trạm xăng Hoàng Cầu + 1 POI 'gas' bơm bật lửa (phải loại). */
const FAKE_MAP = {
  pois: [
    { x: 10, y: 20, kind: 'fuel', name: 'Petrolimex' },
    { x: -30, y: 40, kind: 'fuel', name: '' },
    { x: 5, y: 5, kind: 'gas', name: 'Refill your lighters here.' },
    { x: 0, y: 0, kind: 'cafe', name: 'Cafe' },
  ],
};

/** Mock world: người chơi đứng ở (px, pz), túi `inv`, bể `tanks`. */
function mkWorld(o = {}) {
  const inv = new Map(Object.entries(o.inv ?? {}));
  const tanks = JSON.parse(JSON.stringify(o.tanks ?? {}));
  const toasts = [];
  let persisted = 0;
  const stations = m.fuelStationsForZone(o.map ?? FAKE_MAP);
  const fuel = {
    zoneSlug: () => o.zone ?? 'hoang-cau',
    stations: () => stations,
    tank: (idx) => m.tankFor(tanks, o.zone ?? 'hoang-cau', idx),
    setTank: (idx, v) => { m.setTank(tanks, o.zone ?? 'hoang-cau', idx, v); },
    powered: (x, z) => (o.powered ?? (() => true))(x, z),
    blocked: () => o.blocked ?? false,
    addItem: (id, q) => {
      if (o.addItemFail) return false;
      inv.set(id, (inv.get(id) ?? 0) + q);
      return true;
    },
    toast: (s) => { toasts.push(s); },
    persist: () => { persisted++; },
  };
  const pos = { x: o.px ?? 10, z: o.pz ?? 20 };
  const ctx = () => ({
    px: pos.x, pz: pos.z, floor: 0, day: o.day ?? 1, gameMinutes: 540, nowMs: 0, fishing: null,
    shiftHeld: false,
    countItem: (id) => inv.get(id) ?? 0,
    fuel,
  });
  return { inv, tanks, toasts, pos, ctx, get persisted() { return persisted; } };
}

// --- 2. Pure helpers ---------------------------------------------------------
check('stationsForZone: chỉ kind fuel, map y -> z, tên rỗng -> Trạm xăng',
  JSON.stringify(m.fuelStationsForZone(FAKE_MAP)) === JSON.stringify([
    { idx: 0, x: 10, z: 20, name: 'Petrolimex' },
    { idx: 1, x: -30, z: 40, name: 'Trạm xăng' },
  ]), JSON.stringify(m.fuelStationsForZone(FAKE_MAP)));
check('stationsForZone: map null/rỗng -> []',
  m.fuelStationsForZone(null).length === 0 && m.fuelStationsForZone({ pois: [] }).length === 0, '');
check('defaultTankFor: 20..50, xác định (gọi 2 lần giống nhau)',
  m.defaultTankFor('hoang-cau', 0) >= 20 && m.defaultTankFor('hoang-cau', 0) <= 50
  && m.defaultTankFor('hoang-cau', 0) === m.defaultTankFor('hoang-cau', 0)
  && m.defaultTankFor('hoang-cau', 1) >= 20 && m.defaultTankFor('hoang-cau', 1) <= 50,
  `hc0=${m.defaultTankFor('hoang-cau', 0)} hc1=${m.defaultTankFor('hoang-cau', 1)}`);
check('tankFor/setTank: đọc mặc định, ghi kẹp 0..50, quận riêng biệt',
  m.tankFor({}, 'hoang-cau', 0) === m.defaultTankFor('hoang-cau', 0)
  && (() => { const t = {}; m.setTank(t, 'hoang-cau', 0, 999); return m.tankFor(t, 'hoang-cau', 0); })() === 50
  && (() => { const t = {}; m.setTank(t, 'hoang-cau', 0, -5); return m.tankFor(t, 'hoang-cau', 0); })() === 0
  && (() => { const t = {}; m.setTank(t, 'hoang-cau', 0, 30); return m.tankFor(t, 'pho-co', 0); })() === m.defaultTankFor('pho-co', 0), '');
check('mergeFuelSave: giữ hợp lệ, bỏ rác/quận rỗng/mảng rỗng',
  JSON.stringify(m.mergeFuelSave({}, { 'hoang-cau': [30, 999, -3, 'x', NaN], 'pho-co': 'nope', 'ga-hanoi': [] }))
  === JSON.stringify({ 'hoang-cau': [30, 50, 0] }), '');
check('mergeFuelSave: save cũ thiếu -> giữ store',
  JSON.stringify(m.mergeFuelSave({ 'hoang-cau': [10] }, null)) === JSON.stringify({ 'hoang-cau': [10] })
  && JSON.stringify(m.mergeFuelSave({ 'hoang-cau': [10] }, undefined)) === JSON.stringify({ 'hoang-cau': [10] }), '');
check('stationPowered: lưới còn -> có điện; lưới cắt + máy phát chạy 22m -> có điện',
  m.stationPowered({ 'hoang-cau': 10 }, 'hoang-cau', 1, [], 10, 20) === true
  && m.stationPowered({ 'hoang-cau': 10 }, 'hoang-cau', 10, [{ x: 10, z: 20, running: true }], 10, 20) === true
  && m.stationPowered({ 'hoang-cau': 10 }, 'hoang-cau', 10, [{ x: 10, z: 20, running: false }], 10, 20) === false
  && m.stationPowered({ 'hoang-cau': 10 }, 'hoang-cau', 10, [{ x: 100, z: 100, running: true }], 10, 20) === false, '');
check('rollVehicleFuel: xe khởi đầu 70/80; xe rải rác ô tô 25–75, xe máy 35–85',
  m.rollVehicleFuel('car', true) === 70 && m.rollVehicleFuel('motorbike', true) === 80
  && m.rollVehicleFuel('car', false, () => 0) === 25 && m.rollVehicleFuel('car', false, () => 0.999) === 75
  && m.rollVehicleFuel('motorbike', false, () => 0) === 35 && m.rollVehicleFuel('motorbike', false, () => 0.999) === 85, '');

// --- 3. Interact: resolve + prompt + act -------------------------------------
{
  const w = mkWorld({ tanks: { 'hoang-cau': [30, 40] } });
  const a = m.resolveFuelPumpAction(w.ctx());
  check('resolve: đứng sát trạm -> pump, tank 30', a?.kind === 'pump' && a?.idx === 0 && a?.tank === 30, JSON.stringify(a));
  check('prompt pump có tên + số can còn', /Bơm xăng/.test(m.fuelPumpPrompt(a)) && /30/.test(m.fuelPumpPrompt(a)), m.fuelPumpPrompt(a));
  const fuelBefore = w.inv.get('fuel') ?? 0;
  check('act pump: +1 Can xăng, bể 30 -> 29, persist 1 lần',
    m.tryFuelPumpInteract3D(w.ctx()) === true && (w.inv.get('fuel') ?? 0) === fuelBefore + 1
    && m.tankFor(w.tanks, 'hoang-cau', 0) === 29 && w.persisted === 1, `fuel=${w.inv.get('fuel')} tank=${m.tankFor(w.tanks, 'hoang-cau', 0)} persist=${w.persisted}`);
}
{
  const w = mkWorld({ tanks: { 'hoang-cau': [1, 40] } });
  m.tryFuelPumpInteract3D(w.ctx());
  const a2 = m.resolveFuelPumpAction(w.ctx());
  check('bể 1 -> bơm xong thành empty', a2?.kind === 'empty', JSON.stringify(a2));
  check('prompt empty báo cạn', /cạn xăng/.test(m.fuelPumpPrompt(a2)), m.fuelPumpPrompt(a2));
  const fuelBefore = w.inv.get('fuel') ?? 0;
  check('act empty: không thêm xăng, bể vẫn 0',
    m.tryFuelPumpInteract3D(w.ctx()) === true && (w.inv.get('fuel') ?? 0) === fuelBefore
    && m.tankFor(w.tanks, 'hoang-cau', 0) === 0 && /cạn xăng/.test(w.toasts.at(-1) ?? ''), w.toasts.at(-1) ?? '');
}
{
  const w = mkWorld({ powered: () => false, tanks: { 'hoang-cau': [30, 40] } });
  const a = m.resolveFuelPumpAction(w.ctx());
  check('mất điện -> no-power (thắng cả bể còn)', a?.kind === 'no-power', JSON.stringify(a));
  check('prompt no-power báo mất điện', /mất điện/.test(m.fuelPumpPrompt(a)), m.fuelPumpPrompt(a));
  const fuelBefore = w.inv.get('fuel') ?? 0;
  check('act no-power: không thêm xăng, bể không đổi',
    m.tryFuelPumpInteract3D(w.ctx()) === true && (w.inv.get('fuel') ?? 0) === fuelBefore
    && m.tankFor(w.tanks, 'hoang-cau', 0) === 30, '');
}
{
  const w = mkWorld({ px: 100, pz: 100, tanks: { 'hoang-cau': [30, 40] } });
  check('xa trạm > 2.5m -> null', m.resolveFuelPumpAction(w.ctx()) === null
    && m.tryFuelPumpInteract3D(w.ctx()) === false, '');
  const w2 = mkWorld({ px: 12.4, pz: 20, tanks: { 'hoang-cau': [30, 40] } });
  check('cách trạm 2.4m -> vẫn pump', m.resolveFuelPumpAction(w2.ctx())?.kind === 'pump', '');
  const w3 = mkWorld({ px: 12.6, pz: 20, tanks: { 'hoang-cau': [30, 40] } });
  check('cách trạm 2.6m -> null', m.resolveFuelPumpAction(w3.ctx()) === null, '');
}
{
  const w = mkWorld({ blocked: true, tanks: { 'hoang-cau': [30, 40] } });
  check('blocked (chết/lái xe/chưa có map) -> null', m.resolveFuelPumpAction(w.ctx()) === null
    && m.tryFuelPumpInteract3D(w.ctx()) === false, '');
}
{
  const w = mkWorld({ addItemFail: true, tanks: { 'hoang-cau': [30, 40] } });
  const fuelBefore = w.inv.get('fuel') ?? 0;
  check('túi quá nặng -> không trừ bể, không thêm xăng',
    m.tryFuelPumpInteract3D(w.ctx()) === true && (w.inv.get('fuel') ?? 0) === fuelBefore
    && m.tankFor(w.tanks, 'hoang-cau', 0) === 30 && /quá nặng/.test(w.toasts.at(-1) ?? ''), w.toasts.at(-1) ?? '');
}
{
  // Trạm thứ 2: idx 1, bể riêng.
  const w = mkWorld({ px: -30, pz: 40, tanks: { 'hoang-cau': [30, 40] } });
  const a = m.resolveFuelPumpAction(w.ctx());
  check('trạm idx 1: pump với tank riêng 40', a?.kind === 'pump' && a?.idx === 1 && a?.tank === 40, JSON.stringify(a));
  m.tryFuelPumpInteract3D(w.ctx());
  check('bơm trạm 1 không đụng bể trạm 0',
    m.tankFor(w.tanks, 'hoang-cau', 1) === 39 && m.tankFor(w.tanks, 'hoang-cau', 0) === 30, '');
}

// --- 4. Registry thật: entry 'fuel-pump' priority 51 ------------------------
{
  m.clearInteracts();
  m.registerFuelInteracts();
  const entries = m.interactEntries();
  check('registry: 1 entry fuel-pump priority 51',
    entries.length === 1 && entries[0].id === 'fuel-pump' && entries[0].priority === 51
    && entries[0].group === 'placed' && entries[0].radius === 2.5, JSON.stringify(entries.map((e) => [e.id, e.priority])));
  const w = mkWorld({ tanks: { 'hoang-cau': [30, 40] } });
  const r = m.resolveInteract(w.ctx());
  check('resolveInteract: thắng và act qua registry',
    r?.entry.id === 'fuel-pump' && r?.target.id === 'fuel-pump:0', JSON.stringify(r));
  check('interactPrompt: hiện prompt bơm xăng',
    /Bơm xăng/.test(m.interactPrompt(w.ctx())), m.interactPrompt(w.ctx()));
  const wFar = mkWorld({ px: 100, pz: 100, tanks: { 'hoang-cau': [30, 40] } });
  check('resolveInteract xa trạm -> null', m.resolveInteract(wFar.ctx()) === null, '');
  // Entry thứ 2 cùng priority phải throw (trùng priority là lỗi cấu hình).
  let threw = false;
  try {
    m.registerFuelInteracts();
  } catch { threw = true; }
  check('đăng ký trùng id/priority phải throw', threw, 'không throw');
}

// --- 5. Save fragment ---------------------------------------------------------
{
  m.clearInteracts();
  m.registerFuelSave();
  check('save registry: fragment fuelStations, key fuelStations',
    m.saveFragmentIds().includes('fuelStations') && m.saveFragmentKeys().includes('fuelStations'),
    JSON.stringify(m.saveFragmentIds()));
  const tanks = { 'hoang-cau': [29, 40], 'pho-co': [12] };
  const payload = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    fuelStations: { tanks: () => tanks, setTanks: (t) => { Object.assign(tanks, t); } },
  });
  check('assembleSave: ghi đúng fuelStations',
    JSON.stringify(payload.fuelStations) === JSON.stringify({ 'hoang-cau': [29, 40], 'pho-co': [12] }),
    JSON.stringify(payload.fuelStations));
  // Restore: save có field -> merge; save cũ thiếu field -> giữ store.
  const tanks2 = { 'hoang-cau': [50] };
  m.restoreSave({ fuelStations: { 'hoang-cau': [25, 40], 'bach-mai': [999, -1, 'x'] } }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    fuelStations: { tanks: () => tanks2, setTanks: (t) => { for (const k of Object.keys(tanks2)) delete tanks2[k]; Object.assign(tanks2, t); } },
  }, 'main');
  check('restoreSave: merge bể, kẹp rác 999/-1, bỏ entry xấu',
    JSON.stringify(tanks2) === JSON.stringify({ 'hoang-cau': [25, 40], 'bach-mai': [50, 0] }),
    JSON.stringify(tanks2));
  const tanks3 = { 'hoang-cau': [33] };
  m.restoreSave({}, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 4000,
    fuelStations: { tanks: () => tanks3, setTanks: (t) => { for (const k of Object.keys(tanks3)) delete tanks3[k]; Object.assign(tanks3, t); } },
  }, 'main');
  check('restoreSave: save cũ thiếu fuelStations -> giữ store',
    JSON.stringify(tanks3) === JSON.stringify({ 'hoang-cau': [33] }), JSON.stringify(tanks3));
}

// --- 6. Map thật: 9 trạm kind fuel, mỗi quận >= 1 ---------------------------
{
  const counts = {};
  let totalStations = 0;
  for (const z of ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai']) {
    const d = JSON.parse(readFileSync(`public/maps/${z}.json`, 'utf8'));
    const n = m.fuelStationsForZone(d).length;
    counts[z] = n;
    totalStations += n;
  }
  check('map thật: 9 trạm fuel (HC 4, PC 2, GH 1, BM 2)',
    totalStations === 9 && counts['hoang-cau'] === 4 && counts['pho-co'] === 2
    && counts['ga-hanoi'] === 1 && counts['bach-mai'] === 2, JSON.stringify(counts));
}

console.log(`\nfuel3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
