// Đun sôi nước bẩn 3D check: thùng mưa nhiễm bẩn theo nguồn + bẩn
// dần theo ngày, uống sống lăn ngộ độc theo tầng (dùng hệ deep.poison
// đã có), Shift+[E] múc chai (sạch/bẩn theo thùng), [E] múc nước hồ,
// đun sôi [K] 1 nước bẩn -> 1 nước sạch (10 phút, +15 XP), save
// `rainBarrels` giữ taint mỗi thùng (save cũ thiếu taint -> sạch).
// Runtime test qua esbuild bundle (pattern check_cold3d.mjs /
// check_fire3d.mjs) + static wiring asserts trên main3d.ts /
// cooking3d / rainbarrel3d / worldSim3d / interact3d / README.
// Fail-on-old: FAILS on master 113dd81 (no boilwater3d.ts).
// Run: node scripts/check_boilwater3d.mjs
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

const out = join(tmpdir(), 'check-boilwater3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-boilwater3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const bwSrc = readFileSync('src/renderer3d/boilwater3d.ts', 'utf8');
const barrelSrc = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkCooking = readFileSync('scripts/check_cooking3d.mjs', 'utf8');
const checkContent = readFileSync('scripts/check_content3d.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkBuild = readFileSync('scripts/check_build3d.mjs', 'utf8');
const checkPrompt = readFileSync('scripts/check_prompt3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('boilwater3d: no three import', !/from\s+['"]three['"]/.test(bwSrc), 'imports three');
check('boilwater3d: no document usage', !/\bdocument\./.test(bwSrc), 'touches document');
check('boilwater3d: no window usage', !/\bwindow\./.test(bwSrc), 'touches window');
check('boilwater3d: no main3d import', !bwSrc.includes("from './main3d'"), 'imports main3d');
check('boilwater3d: exports taint + poison + fill + scoop + register',
  bwSrc.includes('export function barrelTaint') && bwSrc.includes('export function taintTier')
  && bwSrc.includes('export function taintLabel') && bwSrc.includes('export function taintedDrinkPoison3D')
  && bwSrc.includes('export function mixRainTaint') && bwSrc.includes('export function ageBarrelTaint')
  && bwSrc.includes('export function fillBottleFromBarrel') && bwSrc.includes('export function tryFillBottleInteract3D')
  && bwSrc.includes('export function tryScoopLakeInteract3D') && bwSrc.includes('export function registerBoilWaterInteracts'), 'missing export');
check('boilwater3d: chỉ import type từ rainbarrel3d (không cycle runtime)',
  bwSrc.includes("import type { RainBarrel3D } from './rainbarrel3d'") && !/import \{[^}]*\} from '\.\/rainbarrel3d'/.test(bwSrc), '');
check('boilwater3d: unitsPerBottle = 10 bằng RAINBARREL3D',
  m.BOILWATER3D.unitsPerBottle === 10 && m.BOILWATER3D.unitsPerBottle === m.RAINBARREL3D.unitsPerBottle, String(m.BOILWATER3D.unitsPerBottle));

// --- 1. Hằng số cân bằng --------------------------------------------------
check('consts: mưa mới 30 / già +0,25/giờ / sạch <25 / rất bẩn >=60',
  m.BOILWATER3D.rainTaint === 30 && m.BOILWATER3D.stagnantPerHour === 0.25
  && m.BOILWATER3D.cleanBelow === 25 && m.BOILWATER3D.heavyAt === 60, JSON.stringify(m.BOILWATER3D));
check('consts: hơi bẩn 25% +20 / rất bẩn 50% +30',
  m.BOILWATER3D.lightChance === 0.25 && m.BOILWATER3D.lightPoison === 20
  && m.BOILWATER3D.heavyChance === 0.5 && m.BOILWATER3D.heavyPoison === 30, '');
check('consts: nước hồ 80 / chai bẩn 60 / 10 đơn vị 1 chai / đun +15 XP',
  m.BOILWATER3D.lakeTaint === 80 && m.BOILWATER3D.bottledTaint === 60
  && m.BOILWATER3D.unitsPerBottle === 10 && m.BOILWATER3D.boilXp === 15, '');

// --- 2. Tầng bẩn + nhãn -----------------------------------------------------
check('tier: 0/24 clean / 25/59 light / 60/100 heavy',
  m.taintTier(0) === 'clean' && m.taintTier(24) === 'clean'
  && m.taintTier(25) === 'light' && m.taintTier(59) === 'light'
  && m.taintTier(60) === 'heavy' && m.taintTier(100) === 'heavy', '');
check('label: sạch / hơi bẩn (30%) / rất bẩn (80%)',
  m.taintLabel(0) === 'sạch' && m.taintLabel(30) === 'hơi bẩn (30%)' && m.taintLabel(80) === 'rất bẩn (80%)', '');
check('label: kẹp ngoài khoảng', m.taintLabel(-5) === 'sạch' && m.taintLabel(200) === 'rất bẩn (200%)', '');
check('barrelTaint: thiếu taint -> sạch (save cũ)',
  m.barrelTaint({ water: 50 }) === 0 && m.barrelTaint({ water: 50, taint: 80 }) === 80, '');
check('barrelLabel: thùng sạch nhắc uống, thùng bẩn nhắc ngộ độc + Shift+[E]',
  m.barrelLabel3D({ x: 0, z: 0, water: 50, taint: 10 }).includes('nước sạch')
  && m.barrelLabel3D({ x: 0, z: 0, water: 50, taint: 80 }).includes('rất bẩn')
  && m.barrelLabel3D({ x: 0, z: 0, water: 50, taint: 80 }).includes('ngộ độc')
  && m.barrelLabel3D({ x: 0, z: 0, water: 50, taint: 80 }).includes('Shift+[E] múc chai'), '');
check('barrelLabel: thùng trống báo chờ mưa', m.barrelLabel3D({ x: 0, z: 0, water: 0, taint: 0 }).includes('trống'), '');

// --- 3. Roll ngộ độc (rng inject) -------------------------------------------
check('poison: sạch <25 không bao giờ độc (rng 0)',
  m.taintedDrinkPoison3D(10, () => 0).poisoned === false && m.taintedDrinkPoison3D(24, () => 0).poisoned === false, '');
check('poison: hơi bẩn rng 0 -> +20, rng 0,25 -> không (cận trên mở)',
  m.taintedDrinkPoison3D(40, () => 0).poisoned === true && m.taintedDrinkPoison3D(40, () => 0).poison === 20
  && m.taintedDrinkPoison3D(40, () => 0.25).poisoned === false, '');
check('poison: rất bẩn rng 0,49 -> +30, rng 0,5 -> không',
  m.taintedDrinkPoison3D(80, () => 0.49).poisoned === true && m.taintedDrinkPoison3D(80, () => 0.49).poison === 30
  && m.taintedDrinkPoison3D(80, () => 0.5).poisoned === false, '');
check('poison: kẹp taint ngoài khoảng', m.taintedDrinkPoison3D(200, () => 0).poison === 30 && m.taintedDrinkPoison3D(-10, () => 0).poisoned === false, '');

// --- 4. Trộn mưa + già hóa --------------------------------------------------
check('mix: thùng trống + mưa -> 30',
  m.mixRainTaint(0, 0, 10) === 30, String(m.mixRainTaint(0, 0, 10)));
check('mix: 100 sạch + 10 mưa -> 2,7 (pha loãng)',
  Math.abs(m.mixRainTaint(100, 0, 10) - 30 / 11) < 1e-9, String(m.mixRainTaint(100, 0, 10)));
check('mix: 50 nước bẩn 50 + 50 mưa -> 40',
  m.mixRainTaint(50, 50, 50) === 40, String(m.mixRainTaint(50, 50, 50)));
check('mix: không mưa thêm -> giữ nguyên', m.mixRainTaint(50, 80, 0) === 80, '');
{
  const b = m.newRainBarrel3D(0, 0, 'hoang-cau');
  b.water = 50; b.taint = 10;
  m.ageBarrelTaint(b, 10);
  check('age: 10 + 10h -> 12,5', b.taint === 12.5, String(b.taint));
  b.taint = 99;
  m.ageBarrelTaint(b, 24);
  check('age: 99 + 24h -> kẹp 100', b.taint === 100, String(b.taint));
  b.taint = 40;
  m.ageBarrelTaint(b, 0);
  check('age: 0 giờ không đổi', b.taint === 40, String(b.taint));
  const empty = m.newRainBarrel3D(0, 0, 'hoang-cau');
  empty.taint = 50;
  m.ageBarrelTaint(empty, 24);
  check('age: thùng trống không bẩn thêm', empty.taint === 50, String(empty.taint));
  const barrels = [{ x: 0, z: 0, water: 50, taint: 10 }, { x: 1, z: 1, water: 0, taint: 50 }, { x: 2, z: 2, water: 30 }];
  m.ageBarrelTaints(barrels, 4);
  check('ageBarrelTaints: thùng có nước +1/giờ*4h, thùng trống không đổi, thiếu taint tính sạch',
    barrels[0].taint === 11 && barrels[1].taint === 50 && barrels[2].taint === 1, JSON.stringify(barrels.map((b) => b.taint)));
}

// --- 5. Múc chai từ thùng ----------------------------------------------------
{
  const b = m.newRainBarrel3D(0, 0, 'hoang-cau');
  b.water = 50; b.taint = 10;
  const r = m.fillBottleFromBarrel(b);
  check('fill: thùng sạch 50 -> chai sạch, thùng còn 40', r !== null && r.kind === 'water_bottle' && b.water === 40, JSON.stringify(r));
  b.taint = 80;
  const r2 = m.fillBottleFromBarrel(b);
  check('fill: thùng bẩn 80 -> chai bẩn, thùng còn 30', r2 !== null && r2.kind === 'dirty_water' && b.water === 30, JSON.stringify(r2));
  b.taint = 24;
  const r3 = m.fillBottleFromBarrel(b);
  check('fill: taint 24 (sạch) -> chai sạch', r3 !== null && r3.kind === 'water_bottle', JSON.stringify(r3));
  b.water = 5;
  const before = b.water;
  check('fill: thùng chỉ 5 đơn vị -> null, không mất nước', m.fillBottleFromBarrel(b) === null && b.water === before, String(b.water));
  b.water = 10;
  const r4 = m.fillBottleFromBarrel(b);
  check('fill: đúng 10 đơn vị -> múc hết, thùng 0', r4 !== null && b.water === 0, String(b.water));
}

// --- 6. Mưa hứng + uống từ thùng (đường thật) -------------------------------
{
  const b = m.newRainBarrel3D(0, 0, 'hoang-cau');
  const got = m.fillBarrelRain(b, 1, true);
  check('rain: 1h mưa hứng 4 đơn vị ở taint 30', got === 4 && b.water === 4 && b.taint === 30, `${got} ${b.water} ${b.taint}`);
  m.fillBarrelRain(b, 1, true);
  check('rain: giờ thứ 2 trộn: (4*30 + 4*30)/8 = 30', b.water === 8 && b.taint === 30, `${b.water} ${b.taint}`);
  b.taint = 80;
  m.fillBarrelRain(b, 1, true);
  check('rain: mưa mới pha loãng thùng bẩn: (8*80 + 4*30)/12 = 63,3', b.water === 12 && Math.abs(b.taint - 190 / 3) < 1e-9, `${b.water} ${b.taint}`);
  check('rain: không mưa -> hứng 0, taint giữ nguyên', m.fillBarrelRain(b, 5, false) === 0 && b.taint === 190 / 3, '');
}
{
  // Uống từ thùng qua tryBarrelInteract3D (mock host) — rng 0 luôn độc.
  const mkBarrelHost = (barrel) => {
    const w = { drink: [], poison: 0, toasts: [], changed: 0 };
    return {
      w,
      host: {
        nearestBarrel: () => barrel,
        blockedByContainerOrDoor: () => false,
        nearestPlot: () => null,
        digSpot: () => ({ x: 0, z: 0 }),
        placeCheck: () => ({ ok: true }),
        placeBarrel: () => {},
        barrelChanged: () => { w.changed++; },
        plotChanged: () => {},
        drink: (t, s) => { w.drink.push([t, s]); },
        poison: (n) => { w.poison += n; },
        tut: () => {},
        removeItem: () => false,
        addSurvivalXp: () => {},
        chime: () => {},
        toast: (t) => w.toasts.push(t),
        persist: () => {},
        blocked: () => false,
        zoneSlug: () => 'hoang-cau',
      },
    };
  };
  const origRandom = Math.random;
  Math.random = () => 0;
  try {
    const dirty = m.newRainBarrel3D(0, 0, 'hoang-cau');
    dirty.water = 50; dirty.taint = 80;
    const { w, host } = mkBarrelHost(dirty);
    const ctx = { px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0, hasItem: () => false, barrel: host };
    check('drink: uống thùng rất bẩn (rng 0) -> +45 Khát + ngộ độc 30',
      m.tryBarrelInteract3D(ctx) === true && w.drink.length === 1 && w.drink[0][0] === 45 && w.poison === 30 && dirty.water === 40, JSON.stringify(w));
    check('drink: toast ngộ độc nhắc đun sôi', w.toasts.some((t) => t.includes('ngộ độc') && t.includes('Đun sôi')), JSON.stringify(w.toasts));
    const clean = m.newRainBarrel3D(0, 0, 'hoang-cau');
    clean.water = 50; clean.taint = 10;
    const c2 = mkBarrelHost(clean);
    const ctx2 = { ...ctx, barrel: c2.host };
    check('drink: uống thùng sạch -> không độc, vẫn +45 Khát',
      m.tryBarrelInteract3D(ctx2) === true && c2.w.drink.length === 1 && c2.w.poison === 0 && clean.water === 40, JSON.stringify(c2.w));
  } finally {
    Math.random = origRandom;
  }
}

// --- 7. Save round-trip taint -------------------------------------------------
{
  m.registerRainBarrelSave();
  const sample = [m.newRainBarrel3D(1, 2, 'hoang-cau'), m.newRainBarrel3D(3, 4, 'hoang-cau')];
  sample[0].water = 50; sample[0].taint = 80;
  sample[1].water = 20; sample[1].taint = 10;
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    rainBarrels: { barrels: () => sample, setBarrels: () => {} },
  });
  check('save: assemble rainBarrels giữ taint mỗi thùng',
    Array.isArray(assembled.rainBarrels) && assembled.rainBarrels.length === 2
    && assembled.rainBarrels[0].taint === 80 && assembled.rainBarrels[1].taint === 10, JSON.stringify(assembled.rainBarrels));
  let restored = null;
  m.restoreSave({ rainBarrels: [{ x: 1, z: 2, water: 50, taint: 80, zone: 'hoang-cau' }] }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    rainBarrels: { barrels: () => [], setBarrels: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại taint 80', restored !== null && restored.length === 1 && restored[0].taint === 80, JSON.stringify(restored));
  let restoredOld = null;
  m.restoreSave({ rainBarrels: [{ x: 1, z: 2, water: 50, zone: 'hoang-cau' }] }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    rainBarrels: { barrels: () => [], setBarrels: (v) => { restoredOld = v; } },
  }, 'main');
  check('save: save cũ thiếu taint -> thùng sạch (0)', restoredOld !== null && restoredOld.length === 1 && restoredOld[0].taint === 0, JSON.stringify(restoredOld));
  const snap = m.snapshotRainBarrelStore([], 'hoang-cau', sample);
  check('save: snapshot giữ taint', snap.length === 2 && snap[0].taint === 80 && snap[1].taint === 10, JSON.stringify(snap));
  const merged = m.mergeRainBarrelSave([], [{ x: 1, z: 2, water: 50, zone: 'hoang-cau' }], 'hoang-cau');
  check('save: merge save cũ thiếu taint -> 0', merged.length === 1 && merged[0].taint === 0, JSON.stringify(merged));
}

// --- 8. Công thức đun sôi [K] -------------------------------------------------
{
  const boil = m.COOK_RECIPES_3D.find((r) => r.id === 'boil_water');
  check('cook: có công thức boil_water 1 dirty_water -> water_bottle, 10 phút, +15 XP',
    boil !== undefined && JSON.stringify(boil.needs) === JSON.stringify(['dirty_water'])
    && boil.makes === 'water_bottle' && boil.minutes === 10 && boil.xp === 15, JSON.stringify(boil));
  check('cook: tổng 12 công thức nấu', m.COOK_RECIPES_3D.length === 12, String(m.COOK_RECIPES_3D.length));
  const bag = new Map([['dirty_water', 1]]);
  check('cook: canCook với 1 chai bẩn', boil !== undefined && m.canCook3D(boil, (id) => bag.get(id) ?? 0), '');
  check('cook: canCook không chai bẩn -> không nấu được', boil !== undefined && !m.canCook3D(boil, () => 0), '');
}

// --- 9. [E] múc chai + múc nước hồ (registry thật + mock host) ---------------
{
  m.clearInteracts();
  m.registerBoilWaterInteracts();
  check('interact: 2 entry barrel-fill 84 + scoop-water 99',
    m.interactEntries().length === 2
    && m.interactEntries()[0].id === 'barrel-fill' && m.interactEntries()[0].priority === 84
    && m.interactEntries()[1].id === 'scoop-water' && m.interactEntries()[1].priority === 99,
    JSON.stringify(m.interactEntries().map((e) => [e.id, e.priority])));
  const mkBoilHost = (barrel, nearWater) => {
    const w = { bag: new Map(), toasts: [], changed: 0, xp: 0 };
    return {
      w,
      host: {
        nearestBarrel: () => barrel,
        isNearWater: () => nearWater,
        addItem: (id, qty) => { w.bag.set(id, (w.bag.get(id) ?? 0) + qty); return true; },
        barrelChanged: () => { w.changed++; },
        addSurvivalXp: (n) => { w.xp += n; },
        chime: () => {},
        toast: (t) => w.toasts.push(t),
        persist: () => {},
        blocked: () => false,
      },
    };
  };
  const baseCtx = {
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: () => 0,
  };
  // Không giữ Shift -> không múc (barrel 85 uống thường vẫn chạy).
  {
    const barrel = m.newRainBarrel3D(0, 0, 'hoang-cau');
    barrel.water = 50; barrel.taint = 80;
    const { host } = mkBoilHost(barrel, false);
    check('interact: không giữ Shift thì barrel-fill không khớp', m.resolveInteract({ ...baseCtx, boilWater: host }) === null, '');
    check('interact: prompt thường không nhắc múc chai khi không giữ Shift',
      !m.interactPrompt({ ...baseCtx, boilWater: host }).includes('Múc 1 chai'), m.interactPrompt({ ...baseCtx, boilWater: host }));
  }
  // Giữ Shift + thùng bẩn -> múc chai bẩn.
  {
    const barrel = m.newRainBarrel3D(0, 0, 'hoang-cau');
    barrel.water = 50; barrel.taint = 80;
    const { w, host } = mkBoilHost(barrel, false);
    const ctx = { ...baseCtx, shiftHeld: true, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: Shift + thùng bẩn -> barrel-fill', resolved !== null && resolved.entry.id === 'barrel-fill', JSON.stringify(resolved?.target));
    check('interact: prompt Múc 1 chai nước bẩn', m.interactPrompt(ctx).includes('Múc 1 chai nước bẩn'), m.interactPrompt(ctx));
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] múc -> túi +1 dirty_water, thùng 50 -> 40, toast nhắc đun sôi',
      w.bag.get('dirty_water') === 1 && barrel.water === 40 && w.toasts.some((t) => t.includes('đun sôi')), JSON.stringify(w));
  }
  // Giữ Shift + thùng sạch -> chai sạch.
  {
    const barrel = m.newRainBarrel3D(0, 0, 'hoang-cau');
    barrel.water = 50; barrel.taint = 10;
    const { w, host } = mkBoilHost(barrel, false);
    const ctx = { ...baseCtx, shiftHeld: true, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: Shift + thùng sạch -> túi +1 water_bottle, thùng 40',
      w.bag.get('water_bottle') === 1 && barrel.water === 40, JSON.stringify(w));
  }
  // Túi đầy -> không mất nước, toast báo đầy.
  {
    const barrel = m.newRainBarrel3D(0, 0, 'hoang-cau');
    barrel.water = 50; barrel.taint = 80;
    const { w, host } = mkBoilHost(barrel, false);
    host.addItem = () => false;
    const ctx = { ...baseCtx, shiftHeld: true, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: túi đầy -> thùng giữ nguyên 50, toast báo túi quá nặng',
      barrel.water === 50 && w.toasts.some((t) => t.includes('Túi quá nặng')), JSON.stringify(w.toasts));
  }
  // Thùng < 10 đơn vị -> entry vẫn khớp (báo lý do) nhưng không mất nước.
  {
    const barrel = m.newRainBarrel3D(0, 0, 'hoang-cau');
    barrel.water = 5; barrel.taint = 80;
    const { w, host } = mkBoilHost(barrel, false);
    const ctx = { ...baseCtx, shiftHeld: true, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: thùng chỉ 5 đơn vị + Shift -> vẫn khớp để báo lý do',
      resolved !== null && resolved.entry.id === 'barrel-fill', '');
    resolved.entry.act(resolved.target, ctx);
    check('interact: thùng 5 đơn vị -> toast chưa đủ 1 chai, nước giữ nguyên 5',
      barrel.water === 5 && w.toasts.some((t) => t.includes('chưa đủ 1 chai')), JSON.stringify(w.toasts));
  }
  // Múc nước hồ: gần nước + không mang Giun -> scoop-water.
  {
    const { w, host } = mkBoilHost(null, true);
    const ctx = { ...baseCtx, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: gần hồ + không Giun -> scoop-water', resolved !== null && resolved.entry.id === 'scoop-water', JSON.stringify(resolved?.target));
    check('interact: prompt Múc nước hồ + nhắc đun sôi', m.interactPrompt(ctx).includes('Múc nước hồ') && m.interactPrompt(ctx).includes('đun sôi'), m.interactPrompt(ctx));
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] múc hồ -> túi +1 dirty_water +5 XP Sinh tồn',
      w.bag.get('dirty_water') === 1 && w.xp === 5, JSON.stringify(w));
  }
  // Mang Giun (có mồi câu) -> scoop không khớp (câu ưu tiên 100).
  {
    const { host } = mkBoilHost(null, true);
    check('interact: mang Giun thì scoop-water không khớp',
      m.resolveInteract({ ...baseCtx, countItem: (id) => (id === 'worm' ? 1 : 0), boilWater: host }) === null, '');
  }
  // Không gần nước -> scoop không khớp.
  {
    const { host } = mkBoilHost(null, false);
    check('interact: xa hồ thì scoop-water không khớp',
      m.resolveInteract({ ...baseCtx, boilWater: host }) === null, '');
  }
  // Thiếu host -> không resolve.
  check('interact: thiếu host boilWater thì không resolve', m.resolveInteract({ ...baseCtx }) === null, '');
  // Đăng ký lại trùng id/priority phải throw.
  let threw = false;
  try { m.registerBoilWaterInteracts(); } catch { threw = true; }
  check('interact: đăng ký trùng barrel-fill/scoop-water phải throw', threw, '');
}

// --- 10. Tĩnh: wiring vào main3d / cooking / rainbarrel / sim / README ------
check('wiring: main3d import boilwater3d', main3d.includes("from './boilwater3d'"), '');
check('wiring: main3d ITEMS có dirty_water kind water 0,5kg', main3d.includes("dirty_water: { id: 'dirty_water', name: '💧 Nước bẩn', weight: 0.5, kind: 'water'"), '');
check('wiring: main3d uống dirty_water roll độc qua taintedDrinkPoison3D', main3d.includes("if (id === 'dirty_water')") && main3d.includes('taintedDrinkPoison3D(BOILWATER3D.bottledTaint)'), '');
check('wiring: main3d barrelHost có poison', main3d.includes("poison: (n) => { deep.poison = Math.min(100, deep.poison + n); }"), '');
check('wiring: main3d registerBoilWaterInteracts sau registerRainBarrelInteracts',
  main3d.indexOf('registerRainBarrelInteracts();') < main3d.indexOf('registerBoilWaterInteracts();'), '');
check('wiring: main3d buildInteractCtx gắn boilWater host', main3d.includes('boilWater: boilWaterHost'), '');
check('wiring: main3d modal [C] thùng hiện nhãn độ bẩn', main3d.includes('taintLabel(barrelTaint(b))'), '');
check('wiring: main3d test hook setBarrelWater', main3d.includes('setBarrelWater: (water: number, taint: number): boolean'), '');
check('wiring: cooking3d có công thức boil_water', cookingSrc.includes("id: 'boil_water'") && cookingSrc.includes("needs: ['dirty_water']") && cookingSrc.includes("makes: 'water_bottle'"), '');
check('wiring: rainbarrel3d RainBarrel3D có taint optional', barrelSrc.includes('taint?: number'), '');
check('wiring: rainbarrel3d newRainBarrel3D trả taint 0', barrelSrc.includes('return { x, z, water: 0, taint: 0, zone };'), '');
check('wiring: rainbarrel3d fillBarrelRain trộn taint mưa mới', barrelSrc.includes('mixRainTaint(before, barrelTaint(b), got)'), '');
check('wiring: rainbarrel3d uống thùng roll độc', barrelSrc.includes('taintedDrinkPoison3D(barrelTaint(b))'), '');
check('wiring: rainbarrel3d host có poison(n)', barrelSrc.includes('poison(n: number): void'), '');
check('wiring: rainbarrel3d save payload có taint', barrelSrc.includes('taint: Math.round(barrelTaint(b))'), '');
check('wiring: worldSim3d lão hóa taint cả khi không mưa', simSrc.includes('ageBarrelTaints(this.sim.rainBarrels, elapsedMin / 60)'), '');
check('wiring: interact3d InteractCtx có boilWater host', interactSrc.includes('boilWater?: BoilWaterInteractHost'), '');
check('wiring: check_all đăng ký check_boilwater3d', checkAll.includes('check_boilwater3d.mjs'), '');
check('wiring: check_cooking3d pin 11 công thức', checkCooking.includes('11'), '');
check('wiring: check_content3d pin 207 món', checkContent.includes('207'), '');
check('wiring: check_autotest3d pin 26 test', checkAutotest.includes('26'), '');
check('wiring: check_build3d có barrel-fill 84 + scoop-water 99', checkBuild.includes("['barrel-fill', 84]") && checkBuild.includes("['scoop-water', 99]"), '');
check('wiring: check_prompt3d có barrel-fill 84 + scoop-water 99', checkPrompt.includes("['barrel-fill', 84]") && checkPrompt.includes("['scoop-water', 99]"), '');
check('wiring: README 207 món + mục đun sôi nước', readme.includes('207 món') && readme.includes('đun sôi nước'), '');
console.log(`\nboilwater3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
