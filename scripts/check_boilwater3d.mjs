// Đun sôi nước bẩn 3D check: [E] múc nước hồ (nước bẩn nặng, taint
// 80), uống sống lăn ngộ độc theo tầng (dùng hệ deep.poison đã có),
// đun sôi [K] 1 nước bẩn -> 1 nước sạch (10 phút, +15 XP).
// Thùng mưa đã bỏ hẳn (feat-norain): không còn barrelTaint /
// mixRainTaint / ageBarrelTaint / fillBottleFromBarrel /
// tryFillBottleInteract3D / rainbarrel3d — nguồn nước bẩn duy nhất
// còn lại là múc nước hồ.
// Runtime test qua esbuild bundle (pattern check_cold3d.mjs /
// check_fire3d.mjs) + static wiring asserts trên main3d.ts /
// cooking3d / interact3d / README.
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
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkBuild = readFileSync('scripts/check_build3d.mjs', 'utf8');
const checkPrompt = readFileSync('scripts/check_prompt3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần, không còn dấu vết thùng mưa --------------------
check('boilwater3d: no three import', !/from\s+['"]three['"]/.test(bwSrc), 'imports three');
check('boilwater3d: no document usage', !/\bdocument\./.test(bwSrc), 'touches document');
check('boilwater3d: no window usage', !/\bwindow\./.test(bwSrc), 'touches window');
check('boilwater3d: no main3d import', !bwSrc.includes("from './main3d'"), 'imports main3d');
check('boilwater3d: exports taint + poison + scoop + register',
  bwSrc.includes('export function taintTier')
  && bwSrc.includes('export function taintLabel') && bwSrc.includes('export function taintedDrinkPoison3D')
  && bwSrc.includes('export function tryScoopLakeInteract3D') && bwSrc.includes('export function registerBoilWaterInteracts'), 'missing export');
check('boilwater3d: no barrel left (feat-norain)', !/barrel/i.test(bwSrc), 'still mentions barrel');
check('boilwater3d: no rain left (feat-norain)', !/rain/i.test(bwSrc.replace(/terrain/g, '')), 'still mentions rain'); // 'terrain' chứa 'rain' — loại trước khi quét

// --- 1. Hằng số cân bằng --------------------------------------------------
check('consts: sạch <25 / rất bẩn >=60',
  m.BOILWATER3D.cleanBelow === 25 && m.BOILWATER3D.heavyAt === 60, JSON.stringify(m.BOILWATER3D));
check('consts: hơi bẩn 25% +20 / rất bẩn 50% +30',
  m.BOILWATER3D.lightChance === 0.25 && m.BOILWATER3D.lightPoison === 20
  && m.BOILWATER3D.heavyChance === 0.5 && m.BOILWATER3D.heavyPoison === 30, '');
check('consts: nước hồ 80 / chai bẩn 60 / đun +15 XP',
  m.BOILWATER3D.lakeTaint === 80 && m.BOILWATER3D.bottledTaint === 60
  && m.BOILWATER3D.boilXp === 15, '');

// --- 2. Tầng bẩn + nhãn -----------------------------------------------------
check('tier: 0/24 clean / 25/59 light / 60/100 heavy',
  m.taintTier(0) === 'clean' && m.taintTier(24) === 'clean'
  && m.taintTier(25) === 'light' && m.taintTier(59) === 'light'
  && m.taintTier(60) === 'heavy' && m.taintTier(100) === 'heavy', '');
check('label: sạch / hơi bẩn (30%) / rất bẩn (80%)',
  m.taintLabel(0) === 'sạch' && m.taintLabel(30) === 'hơi bẩn (30%)' && m.taintLabel(80) === 'rất bẩn (80%)', '');
check('label: kẹp ngoài khoảng', m.taintLabel(-5) === 'sạch' && m.taintLabel(200) === 'rất bẩn (200%)', '');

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

// --- 4. Công thức đun sôi [K] -------------------------------------------------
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

// --- 5. [E] múc nước hồ (registry thật + mock host) ---------------------------
{
  m.clearInteracts();
  m.registerBoilWaterInteracts();
  check('interact: 1 entry duy nhất scoop-water 99',
    m.interactEntries().length === 1
    && m.interactEntries()[0].id === 'scoop-water' && m.interactEntries()[0].priority === 99,
    JSON.stringify(m.interactEntries().map((e) => [e.id, e.priority])));
  const mkBoilHost = (nearWater) => {
    const w = { bag: new Map(), toasts: [], xp: 0 };
    return {
      w,
      host: {
        isNearWater: () => nearWater,
        addItem: (id, qty) => { w.bag.set(id, (w.bag.get(id) ?? 0) + qty); return true; },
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
  // Múc nước hồ: gần nước + không mang Giun -> scoop-water.
  {
    const { w, host } = mkBoilHost(true);
    const ctx = { ...baseCtx, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: gần hồ + không Giun -> scoop-water', resolved !== null && resolved.entry.id === 'scoop-water', JSON.stringify(resolved?.target));
    check('interact: prompt Múc nước hồ + nhắc đun sôi', m.interactPrompt(ctx).includes('Múc nước hồ') && m.interactPrompt(ctx).includes('đun sôi'), m.interactPrompt(ctx));
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] múc hồ -> túi +1 dirty_water +5 XP Sinh tồn',
      w.bag.get('dirty_water') === 1 && w.xp === 5, JSON.stringify(w));
  }
  // Túi đầy -> không mất gì thêm, toast báo đầy.
  {
    const { w, host } = mkBoilHost(true);
    host.addItem = () => false;
    const ctx = { ...baseCtx, boilWater: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: túi đầy -> toast báo túi quá nặng',
      w.toasts.some((t) => t.includes('Túi quá nặng')), JSON.stringify(w.toasts));
  }
  // Mang Giun (có mồi câu) -> scoop không khớp (câu ưu tiên 100).
  {
    const { host } = mkBoilHost(true);
    check('interact: mang Giun thì scoop-water không khớp',
      m.resolveInteract({ ...baseCtx, countItem: (id) => (id === 'worm' ? 1 : 0), boilWater: host }) === null, '');
  }
  // Không gần nước -> scoop không khớp.
  {
    const { host } = mkBoilHost(false);
    check('interact: xa hồ thì scoop-water không khớp',
      m.resolveInteract({ ...baseCtx, boilWater: host }) === null, '');
  }
  // Thiếu host -> không resolve.
  check('interact: thiếu host boilWater thì không resolve', m.resolveInteract({ ...baseCtx }) === null, '');
  // Đăng ký lại trùng id/priority phải throw.
  let threw = false;
  try { m.registerBoilWaterInteracts(); } catch { threw = true; }
  check('interact: đăng ký trùng scoop-water phải throw', threw, '');
}

// --- 6. Tĩnh: wiring vào main3d / cooking / interact / README ----------------
check('wiring: main3d import boilwater3d', main3d.includes("from './boilwater3d'"), '');
check('wiring: main3d ITEMS có dirty_water kind water 0,5kg', main3d.includes("dirty_water: { id: 'dirty_water', name: '💧 Nước bẩn', weight: 0.5, kind: 'water'"), '');
check('wiring: main3d uống dirty_water roll độc qua taintedDrinkPoison3D', main3d.includes("if (id === 'dirty_water')") && main3d.includes('taintedDrinkPoison3D(BOILWATER3D.bottledTaint)'), '');
check('wiring: main3d registerBoilWaterInteracts', main3d.includes('registerBoilWaterInteracts();'), '');
check('wiring: main3d buildInteractCtx gắn boilWater host', main3d.includes('boilWater: boilWaterHost'), '');
check('wiring: cooking3d có công thức boil_water', cookingSrc.includes("id: 'boil_water'") && cookingSrc.includes("needs: ['dirty_water']") && cookingSrc.includes("makes: 'water_bottle'"), '');
check('wiring: interact3d InteractCtx có boilWater host', interactSrc.includes('boilWater?: BoilWaterInteractHost'), '');
check('wiring: check_all đăng ký check_boilwater3d', checkAll.includes('check_boilwater3d.mjs'), '');
check('wiring: check_build3d chỉ còn scoop-water 99 (không barrel-fill)', checkBuild.includes("['scoop-water', 99]") && !checkBuild.includes("['barrel-fill', 84]"), '');
check('wiring: check_prompt3d chỉ còn scoop-water 99 (không barrel-fill)', checkPrompt.includes("['scoop-water', 99]") && !checkPrompt.includes("['barrel-fill', 84]"), '');
check('wiring: README 205 món + mục đun sôi nước', readme.includes('205 món') && readme.includes('đun sôi nước'), '');
console.log(`\nboilwater3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
