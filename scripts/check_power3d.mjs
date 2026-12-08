// Power grid 3D check: lưới điện theo quận kiểu Project Zomboid
// (power3d.ts) — mỗi quận roll 1 ngày cắt riêng (7–21), máy phát
// đang chạy cấp điện lại trong 22m, báo động chết khi mất điện,
// tủ lạnh mất điện thì thịt tươi hỏng, cửa sổ tối khi lưới cắt.
// Runtime test qua esbuild bundle (pattern check_worldsim3d.mjs) +
// static wiring asserts trên main3d.ts / survival3d / loot3d /
// cityMesh / clock3d / save3d / debug3d.
// Fail-on-old: FAILS on master 8fdb5ee (no power3d.ts).
// Run: node scripts/check_power3d.mjs
import { buildSync } from 'esbuild';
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

const out = join(tmpdir(), 'check-power3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-power3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const src = readFileSync('src/renderer3d/power3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const survSrc = readFileSync('src/renderer3d/survival3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const dbgSrc = readFileSync('src/renderer3d/debug3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('power3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('power3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('power3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('power3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('power3d: exports grid + house + save + hourly', src.includes('export function rollPowerGrid')
  && src.includes('export function gridOn') && src.includes('export function housePowered')
  && src.includes('export function mergePowerGridSave') && src.includes('export function registerPowerHourly')
  && src.includes('export function registerPowerSave'), 'missing export');

// --- 1. Roll ngày cắt: 7–21, mỗi quận riêng ------------------------------
check('roll: rnd 0 -> ngày 7 (sớm nhất)', m.rollBlackoutDay(() => 0) === 7, String(m.rollBlackoutDay(() => 0)));
check('roll: rnd ~1 -> ngày 21 (muộn nhất)', m.rollBlackoutDay(() => 0.999) === 21, String(m.rollBlackoutDay(() => 0.999)));
check('roll: rnd 0.5 -> ngày 14', m.rollBlackoutDay(() => 0.5) === 14, String(m.rollBlackoutDay(() => 0.5)));
{
  const grid = m.rollPowerGrid(['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'], () => 0.5);
  check('rollPowerGrid: 4 quận, mỗi quận 1 ngày', Object.keys(grid).length === 4
    && grid['hoang-cau'] === 14 && grid['bach-mai'] === 14, JSON.stringify(grid));
  const grid2 = m.rollPowerGrid(['hoang-cau', 'pho-co'], (() => { let i = 0; return () => [0, 0.999][i++]; })());
  check('rollPowerGrid: 2 quận roll riêng (7 và 21)', grid2['hoang-cau'] === 7 && grid2['pho-co'] === 21, JSON.stringify(grid2));
}

// --- 2. Ngày cắt theo quận + fallback hash cho save cũ -------------------
{
  const grid = { 'hoang-cau': 12 };
  check('blackoutDay: entry đã roll thì dùng', m.blackoutDayForZone(grid, 'hoang-cau') === 12, String(m.blackoutDayForZone(grid, 'hoang-cau')));
  const fb = m.blackoutDayForZone({}, 'pho-co');
  check('blackoutDay: save cũ thiếu -> hash 7..21', fb >= 7 && fb <= 21, String(fb));
  check('blackoutDay: hash ổn định giữa các lần load', m.blackoutDayForZone({}, 'pho-co') === fb, '');
  check('blackoutDay: null grid -> hash', m.blackoutDayForZone(null, 'ga-hanoi') >= 7 && m.blackoutDayForZone(null, 'ga-hanoi') <= 21, '');
  check('gridOn: ngày trước ngày cắt thì có điện', m.gridOn(grid, 'hoang-cau', 11) === true, '');
  check('gridOn: đúng ngày cắt thì mất điện', m.gridOn(grid, 'hoang-cau', 12) === false, '');
  check('gridOn: sau ngày cắt vẫn mất điện', m.gridOn(grid, 'hoang-cau', 30) === false, '');
}

// --- 3. Máy phát cấp điện trong 22m ---------------------------------------
{
  const gens = [
    { x: 0, z: 0, running: true },
    { x: 100, z: 0, running: true },
    { x: 0, z: 30, running: false },
  ];
  check('generatorPowerAt: máy chạy 10m -> có điện', m.generatorPowerAt(gens, 10, 0) === true, '');
  check('generatorPowerAt: máy chạy 30m -> không', m.generatorPowerAt(gens, 30, 0) === false, '');
  check('generatorPowerAt: máy hết xăng 10m -> không', m.generatorPowerAt(gens, 0, 30) === false, '');
  check('generatorPowerAt: đúng 22m (bán kính) -> không', m.generatorPowerAt(gens, 22, 0) === false, '');
  check('generatorPowerAt: 21.9m -> có', m.generatorPowerAt(gens, 21.9, 0) === true, '');
  const grid = { 'hoang-cau': 12 };
  check('housePowered: lưới còn -> có điện dù không máy phát', m.housePowered(grid, 'hoang-cau', 5, 50, 50, []) === true, '');
  check('housePowered: lưới cắt + máy chạy gần tâm nhà -> có', m.housePowered(grid, 'hoang-cau', 15, 10, 0, gens) === true, '');
  check('housePowered: lưới cắt + máy chạy xa nhà -> không', m.housePowered(grid, 'hoang-cau', 15, 60, 0, gens) === false, '');
  check('housePowered: lưới cắt + máy tắt gần nhà -> không', m.housePowered(grid, 'hoang-cau', 15, 0, 30, gens) === false, '');
  check('houseCenter: trung bình các đỉnh poly', JSON.stringify(m.houseCenter([[0, 0], [10, 0], [10, 10], [0, 10]])) === JSON.stringify({ x: 5, z: 5 }), '');
}

// --- 4. Nhà được máy phát cấp điện (cửa sổ sáng) -------------------------
{
  const buildings = [
    { poly: [[0, 0], [10, 0], [10, 10], [0, 10]] },
    { poly: [[100, 100], [110, 100], [110, 110], [100, 110]] },
    { poly: [[-50, -50], [-40, -50], [-40, -40], [-50, -40]] },
  ];
  const withGen = m.poweredBuildingIds(buildings, [{ x: 5, z: 5, fuel: 50 }]);
  check('poweredBuildingIds: nhà gần máy phát (fuel > 0)', withGen.has(0) && withGen.size === 1, JSON.stringify([...withGen]));
  check('poweredBuildingIds: máy phát hết xăng -> không nhà nào', m.poweredBuildingIds(buildings, [{ x: 5, z: 5, fuel: 0 }]).size === 0, '');
  check('poweredBuildingIds: không máy phát -> không nhà nào', m.poweredBuildingIds(buildings, []).size === 0, '');
  const two = m.poweredBuildingIds(buildings, [{ x: 5, z: 5, fuel: 10 }, { x: 105, z: 105, fuel: 100 }]);
  check('poweredBuildingIds: 2 máy phát -> 2 nhà', two.has(0) && two.has(1) && two.size === 2, JSON.stringify([...two]));
}

// --- 5. Merge save field powerGrid -----------------------------------------
{
  const base = { 'hoang-cau': 12 };
  check('merge: entry hợp lệ thì nhận', JSON.stringify(m.mergePowerGridSave(base, { 'pho-co': 9 })) === JSON.stringify({ 'hoang-cau': 12, 'pho-co': 9 }), '');
  check('merge: entry cũ giữ nguyên khi save thiếu', JSON.stringify(m.mergePowerGridSave(base, {})) === JSON.stringify(base), '');
  check('merge: số ngoài khoảng thì kẹp 7..21', JSON.stringify(m.mergePowerGridSave({}, { a: 3, b: 99, c: 12 })) === JSON.stringify({ a: 7, b: 21, c: 12 }), '');
  check('merge: rác (chuỗi/null) thì bỏ', JSON.stringify(m.mergePowerGridSave(base, { 'pho-co': 'x', 'ga-hanoi': null })) === JSON.stringify(base), '');
  check('merge: data không phải object -> giữ grid', JSON.stringify(m.mergePowerGridSave(base, null)) === JSON.stringify(base)
    && JSON.stringify(m.mergePowerGridSave(base, [1, 2])) === JSON.stringify(base), '');
  check('merge: không mutate grid gốc', (() => { const g = { 'hoang-cau': 12 }; m.mergePowerGridSave(g, { 'pho-co': 9 }); return g['pho-co'] === undefined; })(), '');
}

// --- 6. Toast mất điện 1 lần/quận ------------------------------------------
{
  const mkHost = (grid) => {
    const notified = new Set();
    return {
      host: {
        grid: () => grid,
        zoneName: (z) => z,
        isBlackoutNotified: (z) => notified.has(z),
        markBlackoutNotified: (z) => { notified.add(z); },
      },
      notified,
    };
  };
  const { host, notified } = mkHost({ 'hoang-cau': 12 });
  check('notify: lưới còn -> không toast', m.maybeNotifyBlackout(host, 'hoang-cau', 5) === false && notified.size === 0, '');
  check('notify: ngày cắt -> toast 1 lần', m.maybeNotifyBlackout(host, 'hoang-cau', 12) === true && notified.has('hoang-cau'), '');
  check('notify: đã báo rồi -> không toast lại', m.maybeNotifyBlackout(host, 'hoang-cau', 13) === false, '');
  check('notify: quận khác chưa báo -> toast riêng', m.maybeNotifyBlackout(host, 'pho-co', 30) === true, '');
  check('blackoutToastText: có tên quận + ngày cắt', m.blackoutToastText('Hoàng Cầu', 12).includes('Hoàng Cầu')
    && m.blackoutToastText('Hoàng Cầu', 12).includes('12'), m.blackoutToastText('Hoàng Cầu', 12));
}

// --- 7. Save fragment: round-trip qua registry ----------------------------
{
  m.registerPowerSave();
  check('save: fragment powerGrid đã đăng ký', m.saveFragmentIds().includes('powerGrid'), JSON.stringify(m.saveFragmentIds()));
  check('save: key powerGrid đã đăng ký', m.saveFragmentKeys().includes('powerGrid'), JSON.stringify(m.saveFragmentKeys()));
  let grid = { 'hoang-cau': 12, 'pho-co': 9 };
  const ctx = {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 10 * 1440,
    power: { grid: () => grid, setGrid: (g) => { grid = g; } },
  };
  const payload = m.assembleSave(ctx);
  check('save: assemble ghi powerGrid', JSON.stringify(payload.powerGrid) === JSON.stringify({ 'hoang-cau': 12, 'pho-co': 9 }), JSON.stringify(payload));
  grid = {};
  m.restoreSave(payload, ctx, 'main');
  check('save: restore đọc lại powerGrid', JSON.stringify(grid) === JSON.stringify({ 'hoang-cau': 12, 'pho-co': 9 }), JSON.stringify(grid));
  grid = { 'bach-mai': 20 };
  m.restoreSave({}, ctx, 'main');
  check('save: save cũ thiếu field -> giữ grid hiện tại', JSON.stringify(grid) === JSON.stringify({ 'bach-mai': 20 }), JSON.stringify(grid));
  grid = { 'bach-mai': 20 };
  m.restoreSave({ powerGrid: { 'ga-hanoi': 3, 'pho-co': 'x' } }, ctx, 'main');
  check('save: restore kẹp + bỏ rác', JSON.stringify(grid) === JSON.stringify({ 'bach-mai': 20, 'ga-hanoi': 7 }), JSON.stringify(grid));
}

// --- 8. Hourly: toast đúng ngày cắt ---------------------------------------
{
  // (đăng ký hourly + chạy dispatcher trong cùng bundle — registry
  // module-level nên chỉ gọi registerPowerHourly 1 lần ở đây.)
  const { registerPowerHourly: reg, runHourlyCallbacks: run } = m;
  reg();
  const mkCtx = (day, zone, grid) => {
    const toasts = [];
    const notified = new Set();
    return {
      ctx: {
        day, hour: 1, prevAbsMin: (day - 1) * 1440, nowAbsMin: day * 1440 + 60, zoneSlug: zone,
        px: 0, pz: 0, countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
        toast: (t) => { toasts.push(t); }, save: () => {},
        power: {
          grid: () => grid,
          zoneName: (z) => z,
          isBlackoutNotified: (z) => notified.has(z),
          markBlackoutNotified: (z) => { notified.add(z); },
        },
      },
      toasts,
    };
  };
  const a = mkCtx(5, 'hoang-cau', { 'hoang-cau': 12 });
  run(a.ctx);
  check('hourly: trước ngày cắt -> không toast', a.toasts.length === 0, JSON.stringify(a.toasts));
  const b = mkCtx(12, 'hoang-cau', { 'hoang-cau': 12 });
  run(b.ctx);
  check('hourly: đúng ngày cắt -> toast 1 lần', b.toasts.length === 1 && b.toasts[0].includes('Mất điện'), JSON.stringify(b.toasts));
  run(b.ctx);
  check('hourly: tick giờ sau -> không toast lại', b.toasts.length === 1, JSON.stringify(b.toasts));
  const c = mkCtx(12, 'hoang-cau', { 'hoang-cau': 12 });
  delete c.ctx.power;
  run(c.ctx);
  check('hourly: không có host power -> bỏ qua, không crash', c.toasts.length === 0, '');
}

// --- 9. survival3d: powerOn/waterGridOn theo lưới quận --------------------
{
  const ds = m.createDeepSurvival();
  m.tickDeepSurvival(ds, 1, 20, false, true, false, false);
  check('survival: mặc định (không truyền gridOn) giữ ngày 14 cũ — ngày 20 mất điện', ds.powerOn === false && ds.waterGridOn === false, `power=${ds.powerOn} water=${ds.waterGridOn}`);
  const ds2 = m.createDeepSurvival();
  m.tickDeepSurvival(ds2, 1, 20, false, true, false, false, 0, 0, true);
  check('survival: gridOn=true ngày 20 -> có điện + có nước', ds2.powerOn === true && ds2.waterGridOn === true, '');
  const ds3 = m.createDeepSurvival();
  m.tickDeepSurvival(ds3, 1, 5, false, true, false, false, 0, 0, false);
  check('survival: gridOn=false ngày 5 -> mất điện + mất nước', ds3.powerOn === false && ds3.waterGridOn === false, '');
  const ds4 = m.createDeepSurvival();
  m.tickDeepSurvival(ds4, 1, 20, false, true, true, false, 0, 0, false);
  check('survival: gần lửa/máy phát thì có điện dù lưới cắt (nước vẫn cắt)', ds4.powerOn === true && ds4.waterGridOn === false, '');
}

// --- 10. loot3d: tủ lạnh mất điện thì thịt tươi hỏng ----------------------
{
  const always0 = () => 0; // mọi hit() đều trúng, mọi lựa chọn đều lấy nhánh đầu
  const powered = m.rollContainerLoot('fridge', false, always0, 1, 1, true);
  check('loot: tủ lạnh có điện -> có raw_meat', powered.some((s) => s.id === 'raw_meat'), JSON.stringify(powered));
  const unpowered = m.rollContainerLoot('fridge', false, always0, 1, 1, false);
  check('loot: tủ lạnh mất điện -> không raw_meat', !unpowered.some((s) => s.id === 'raw_meat'), JSON.stringify(unpowered));
  check('loot: tủ lạnh mất điện vẫn có đồ hộp/nước (không hỏng)', unpowered.some((s) => s.id === 'canned_food' || s.id === 'water_bottle'), JSON.stringify(unpowered));
  const refill = m.rollContainerLootRefill('fridge', false, always0, 1, false);
  check('loot: refill mất điện cũng không raw_meat', !refill.some((s) => s.id === 'raw_meat'), JSON.stringify(refill));
  const cup = m.rollContainerLoot('cupboard', false, always0, 1, 1, false);
  check('loot: tủ bếp (không phải tủ lạnh) không bị ảnh hưởng', cup.some((s) => s.id === 'raw_meat'), JSON.stringify(cup));
}

// --- 11. Tĩnh: wiring trong main3d + module liên quan ---------------------
check('wiring: clock HourlyCtx có host power', clockSrc.includes('power?: PowerHourlyHost'), '');
check('wiring: save SaveCtx có host power', saveSrc.includes('power?: PowerSaveHost'), '');
check('wiring: survival tick theo gridOn', survSrc.includes('ds.powerOn = gridOn || nearHeat') && survSrc.includes('ds.waterGridOn = gridOn'), '');
check('wiring: loot roll có tham số powered', lootSrc.includes('powered = true') && lootSrc.includes("if (hit(0.25) && (lootKind !== 'fridge' || powered)) push('raw_meat', 1);"), '');
check('wiring: cityMesh plan nhận power opts', citySrc.includes('planCityDetails(map: GameMap, power?: CityPowerOpts)') && citySrc.includes('(!power?.powerOut || power.poweredBuildings?.has(bIdx) === true)'), '');
check('wiring: main3d đăng ký power hourly', main3d.includes('registerPowerHourly();'), '');
check('wiring: main3d đăng ký power save', main3d.includes('registerPowerSave();'), '');
check('wiring: buildHourlyCtx gắn host power', main3d.includes('power: powerHourlyHost,'), '');
check('wiring: buildSaveCtx gắn host power', main3d.includes('power: powerSaveHost,'), '');
check('wiring: loadZone merge grid từ save', main3d.includes('powerGrid = mergePowerGridSave(powerGrid, restore.powerGrid);'), '');
check('wiring: loadZone build city theo lưới điện', main3d.includes('buildCity3D(map, gridOutHere') && main3d.includes('poweredBuildingIds(map.buildings, generatorsForZone(placedGenerators, fileSlug))'), '');
check('wiring: loadZone báo mất điện khi vào quận đã cắt', main3d.includes('maybeNotifyBlackout(powerHourlyHost, fileSlug, state.day)'), '');
check('wiring: nhân vật mới roll lưới điện', main3d.includes('powerGrid = rollPowerGrid(Object.keys(SLUG_TO_ZONE));'), '');
check('wiring: đột nhập kiểm tra điện nhà', main3d.includes('housePowered(powerGrid, state.zoneSlug, state.day, c.x, c.z,'), '');
check('wiring: còi đang hú tắt khi nhà mất điện', main3d.includes('houseAlarms.splice(i, 1);') && main3d.includes('đã tắt vì mất điện'), '');
check('wiring: HUD điện theo lưới quận', main3d.includes("gridOn(powerGrid, state.zoneSlug, state.day) ? 'CÓ'"), '');
check('wiring: tickDeepSurvival nhận gridOn', main3d.includes('clothingWarmBonusC(clothingWorn), gridOn(powerGrid, state.zoneSlug, state.day));'), '');
check('wiring: lục tủ truyền powered', main3d.includes("openContainerLoot(containerLootCache, lootedContainers, key, lootKind, state.traits.includes('lucky'), state.day, Math.random, gridOn(powerGrid, state.zoneSlug, state.day), bIdx !== undefined && currentMap ? currentMap.buildings[bIdx].cat : '')"), '');
check('wiring: debug host biết lưới điện', dbgSrc.includes('powerGridOn(zone: string, day: number): boolean') && dbgSrc.includes('powerGridOn(this.h.state.zoneSlug, this.h.state.day)'), '');
check('check_all.mjs đăng ký check_power3d.mjs', checkAll.includes('check_power3d.mjs'), 'check_all missing power3d');

console.log(`\npower3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
