// Món ăn Hà Nội 3D check (feat-hanoifood): 5 món nấu mới theo
// chuẩn Project Zomboid (công thức + nguyên liệu + lửa/bếp, 10
// phút/món, XP Sinh tồn) — phở gà, bún chả, bánh mì thịt nướng,
// cơm rang, canh chua cá. Món nào cũng hơn đồ hộp (+38/+6); món
// nước (phở, canh chua) bù khát + ấm người (warm -> deep.tempC);
// món nào cũng đỡ mệt (tâm trạng tốt). Nguyên liệu: bánh phở/bún
// khô + bánh mì trong tủ bếp, hạt rau thơm trong gói hạt + trồng
// được ở nông trại (cây rau thơm 5 ngày), bánh mì + bánh phở bán
// ở chợ (thương nhân). Pure-module tests via esbuild bundle (mẫu
// check_sheetrope3d.mjs) + static wiring asserts trên main3d.ts.
// Run: node scripts/check_hanoifood3d.mjs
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const cookSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const farmSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần + nối dây ---------------------------------------
check('cooking3d: no three import', !/from\s+['"]three['"]/.test(cookSrc), 'imports three');
check('cooking3d: no document usage', !/\bdocument\./.test(cookSrc), 'touches document');
check('farming3d: no three import', !/from\s+['"]three['"]/.test(farmSrc), 'imports three');
check('loot3d: no three import', !/from\s+['"]three['"]/.test(lootSrc), 'imports three');
check('trader3d: no three import', !/from\s+['"]three['"]/.test(traderSrc), 'imports three');
check('main3d: ITEMS has the 4 Hanoi ingredient ids in one block',
  main3d.includes("rice_noodles: { id: 'rice_noodles'") &&
  main3d.includes("rice_vermicelli: { id: 'rice_vermicelli'") &&
  main3d.includes("bread: { id: 'bread'") &&
  main3d.includes("seed_herbs: { id: 'seed_herbs'"), 'missing item');
check('main3d: bread is food, dry noodles are materials',
  main3d.includes("bread: { id: 'bread', name: '🥖 Bánh mì', weight: 0.5, kind: 'food'") &&
  main3d.includes("rice_noodles: { id: 'rice_noodles', name: '🍜 Bánh phở khô', weight: 0.3, kind: 'mat'") &&
  main3d.includes("rice_vermicelli: { id: 'rice_vermicelli', name: '🍜 Bún rối khô', weight: 0.3, kind: 'mat'"), 'wrong kind');
check('main3d: bread eat branch exists (fresh +18/+2)',
  main3d.includes("} else if (id === 'bread') {") && main3d.includes('Ăn Bánh mì (+18 Đói, +2 Máu)'), 'no branch');
check('main3d: hot broth warms you on eat (dish.warm -> deep.tempC)',
  main3d.includes('if (dish.warm) deep.tempC = Math.min(37.8, deep.tempC + dish.warm)'), 'no warm apply');
check('main3d: cook modal lists the bread spoil time', main3d.includes('bánh mì sau 3 ngày'), 'no spoil note');
check('README: 207 món (166 + 4 Hanoi + 9 preserve + 6 car parts + 4 chicken + 4 herbal + 2 traps2 + 1 alcohol + 3 panic meds + 5 sách Nạp đạn + 2 báo/tạp chí)', readme.includes('207 món') && readme.includes('4 món Hà Nội'), 'README not updated');
// --- 1. Bundle ---------------------------------------------------------------
const outDir = tmpdir();
const outFile = join(outDir, `hanoifood-check-${process.pid}.mjs`);
buildSync({
  entryPoints: ['scripts/check-hanoifood3d-entry.ts'],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outFile).href);
const {
  COOKING_ITEMS, COOK_RECIPES_3D, SPOIL_DAYS_3D, SPOILABLE_IDS_3D,
  canCook3D, recipeNeedsText3D, spoilStage3D,
  CROPS3D, CROP_IDS_3D, SEED_TO_CROP,
  freshPlot3D, harvestYield3D, isMature3D, tickPlotDay, tryFarmInteract3D,
  rollContainerLoot,
  TRADER_STOCK_RULES, TRADER_VALUE, rollTraderStock, traderValue,
} = m;

// --- 2. Công thức: 5 món Hà Nội, đúng nguyên liệu ----------------------------
const byId = (id) => COOK_RECIPES_3D.find((r) => r.id === id);
check('recipes: 12 total (5 old + 5 Hanoi + 1 boil + 1 boiled egg)', COOK_RECIPES_3D.length === 12, COOK_RECIPES_3D.map((r) => r.id).join());
check('recipes: every Hanoi dish takes 10 game-minutes',
  ['pho_ga', 'bun_cha', 'banh_mi', 'com_rang', 'canh_chua'].every((id) => byId(id).minutes === 10), '');
check('recipes: pho_ga = meat + rice noodles + herbs + water, xp 50',
  byId('pho_ga').needs.join() === 'raw_meat,rice_noodles,herbs,water_bottle' &&
  byId('pho_ga').makes === 'pho_ga' && byId('pho_ga').xp === 50, '');
check('recipes: bun_cha = meat + vermicelli + herbs, xp 45',
  byId('bun_cha').needs.join() === 'raw_meat,rice_vermicelli,herbs' &&
  byId('bun_cha').makes === 'bun_cha' && byId('bun_cha').xp === 45, '');
check('recipes: banh_mi = bread + meat + herbs, xp 40',
  byId('banh_mi').needs.join() === 'bread,raw_meat,herbs' &&
  byId('banh_mi').makes === 'banh_mi' && byId('banh_mi').xp === 40, '');
check('recipes: com_rang = rice + meat + veg, makes fried_rice, xp 40',
  byId('com_rang').needs.join() === 'rice,raw_meat,veg' &&
  byId('com_rang').makes === 'fried_rice' && byId('com_rang').xp === 40, '');
check('recipes: canh_chua = fish + tomato + water, xp 45',
  byId('canh_chua').needs.join() === 'fish,tomato,water_bottle' &&
  byId('canh_chua').makes === 'canh_chua' && byId('canh_chua').xp === 45, '');
check('recipes: every Hanoi dish id has a COOKING_ITEMS entry',
  ['pho_ga', 'bun_cha', 'banh_mi', 'fried_rice', 'canh_chua'].every((id) => id in COOKING_ITEMS), '');
check('recipes: needs text names the Hanoi ingredients',
  recipeNeedsText3D(byId('pho_ga'), (id) => id).includes('rice_noodles') &&
  recipeNeedsText3D(byId('bun_cha'), (id) => id).includes('rice_vermicelli') &&
  recipeNeedsText3D(byId('canh_chua'), (id) => id).includes('tomato'), '');

// --- 3. Món ăn: hơn đồ hộp, món nước bù khát + ấm người -----------------------
check('dishes: all 5 Hanoi dishes beat canned food (+38/+6)',
  COOKING_ITEMS.pho_ga.food === 70 && COOKING_ITEMS.bun_cha.food === 75 &&
  COOKING_ITEMS.banh_mi.food === 65 && COOKING_ITEMS.fried_rice.food === 60 &&
  COOKING_ITEMS.canh_chua.food === 55, '');
check('dishes: pho 70/25/30, bun cha 75/20/10, banh mi 65/15/0, com rang 60/20/0, canh chua 55/15/30',
  COOKING_ITEMS.pho_ga.hp === 25 && COOKING_ITEMS.pho_ga.water === 30 &&
  COOKING_ITEMS.bun_cha.hp === 20 && COOKING_ITEMS.bun_cha.water === 10 &&
  COOKING_ITEMS.banh_mi.hp === 15 && COOKING_ITEMS.banh_mi.water === 0 &&
  COOKING_ITEMS.fried_rice.hp === 20 && COOKING_ITEMS.fried_rice.water === 0 &&
  COOKING_ITEMS.canh_chua.hp === 15 && COOKING_ITEMS.canh_chua.water === 30, '');
check('dishes: hot broth warms you (pho + canh chua warm 0.5, others none)',
  COOKING_ITEMS.pho_ga.warm === 0.5 && COOKING_ITEMS.canh_chua.warm === 0.5 &&
  COOKING_ITEMS.bun_cha.warm === undefined && COOKING_ITEMS.banh_mi.warm === undefined &&
  COOKING_ITEMS.fried_rice.warm === undefined, '');
check('dishes: all 5 ease fatigue (mood boost)',
  COOKING_ITEMS.pho_ga.fatigue < 0 && COOKING_ITEMS.bun_cha.fatigue < 0 &&
  COOKING_ITEMS.banh_mi.fatigue < 0 && COOKING_ITEMS.fried_rice.fatigue < 0 &&
  COOKING_ITEMS.canh_chua.fatigue < 0, '');
check('dishes: old dishes untouched (grilled fish 50/12, soup 60/25 water, stew 75/25)',
  COOKING_ITEMS.grilled_fish.food === 50 && COOKING_ITEMS.grilled_fish.hp === 12 &&
  COOKING_ITEMS.soup.food === 60 && COOKING_ITEMS.soup.water === 25 &&
  COOKING_ITEMS.stew.food === 75 && COOKING_ITEMS.stew.hp === 25, '');

// --- 4. Nấu được / không nấu được ----------------------------------------------
{
  const full = {
    raw_meat: 1, fish: 1, rice: 1, bread: 1, tomato: 1, herbs: 2,
    rice_noodles: 1, rice_vermicelli: 1, water_bottle: 2, cabbage: 1,
  };
  const count = (id) => full[id] ?? 0;
  for (const id of ['pho_ga', 'bun_cha', 'banh_mi', 'com_rang', 'canh_chua']) {
    check(`cook: ${id} cookable with a full bag`, canCook3D(byId(id), count), '');
  }
  check('cook: pho_ga NOT cookable without herbs', !canCook3D(byId('pho_ga'), (id) => (id === 'herbs' ? 0 : count(id))), '');
  check('cook: pho_ga NOT cookable without rice noodles', !canCook3D(byId('pho_ga'), (id) => (id === 'rice_noodles' ? 0 : count(id))), '');
  check('cook: pho_ga NOT cookable without water', !canCook3D(byId('pho_ga'), (id) => (id === 'water_bottle' ? 0 : count(id))), '');
  check('cook: bun_cha NOT cookable without vermicelli', !canCook3D(byId('bun_cha'), (id) => (id === 'rice_vermicelli' ? 0 : count(id))), '');
  check('cook: banh_mi NOT cookable without bread', !canCook3D(byId('banh_mi'), (id) => (id === 'bread' ? 0 : count(id))), '');
  check('cook: banh_mi NOT cookable without meat', !canCook3D(byId('banh_mi'), (id) => (id === 'raw_meat' ? 0 : count(id))), '');
  check('cook: com_rang accepts any veg (carrot instead of cabbage)', canCook3D(byId('com_rang'), (id) => (id === 'carrot' ? 1 : id === 'rice' ? 1 : id === 'raw_meat' ? 1 : 0)), '');
  check('cook: com_rang NOT cookable without any veg', !canCook3D(byId('com_rang'), (id) => (['cabbage', 'carrot', 'potato', 'tomato'].includes(id) ? 0 : count(id))), '');
  check('cook: canh_chua needs tomato specifically (cabbage does NOT do)',
    !canCook3D(byId('canh_chua'), (id) => (id === 'tomato' ? 0 : count(id))), '');
  check('cook: canh_chua NOT cookable without fish', !canCook3D(byId('canh_chua'), (id) => (id === 'fish' ? 0 : count(id))), '');
}

// --- 5. Hỏng: bánh mì 3 ngày ---------------------------------------------------
check('spoil: bread goes stale after 3 days (2D shelfLifeMin)',
  SPOIL_DAYS_3D.bread === 3 && SPOILABLE_IDS_3D.includes('bread'), JSON.stringify(SPOIL_DAYS_3D));
check('spoil: bread day 0-2 fresh, day 3 stale, day 6 rotten',
  spoilStage3D('bread', 1, 3) === 'fresh' && spoilStage3D('bread', 1, 4) === 'stale' &&
  spoilStage3D('bread', 1, 7) === 'rotten', '');
check('spoil: dry noodles never spoil (not in SPOIL_DAYS_3D)',
  !('rice_noodles' in SPOIL_DAYS_3D) && !('rice_vermicelli' in SPOIL_DAYS_3D), '');

// --- 6. Rau thơm: cây thứ 5 ở nông trại ---------------------------------------
check('farm: 5 crops (cabbage/carrot/potato/tomato/herbs)',
  CROP_IDS_3D.join() === 'cabbage,carrot,potato,tomato,herbs', CROP_IDS_3D.join());
check('farm: herbs grows in 5 days, yields 2-3, seed_herbs -> herbs',
  CROPS3D.herbs.growthDays === 5 && CROPS3D.herbs.yieldMin === 2 && CROPS3D.herbs.yieldMax === 3 &&
  CROPS3D.herbs.seedId === 'seed_herbs' && CROPS3D.herbs.foodId === 'herbs' &&
  SEED_TO_CROP.seed_herbs === 'herbs', '');
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'herbs';
  for (let d = 0; d < 5; d++) { p.water = 100; tickPlotDay(p, false, 1); }
  check('farm: watered herbs matures in 5 days', isMature3D(p) && p.progress >= 0.999, p.progress);
  check('farm: herbs yield 2-3 at Lv.1', harvestYield3D('herbs', () => 0, 1) === 2 && harvestYield3D('herbs', () => 0.999, 1) === 3, '');
}
// Trồng thật qua entry [E] (mock host như check_farming3d): gieo hạt
// rau thơm -> luống thành cây rau thơm, thu hoạch ra Thảo mộc.
{
  const plots = [];
  const bag = { seed_herbs: 1, water_bottle: 3 };
  let harvested = null;
  const host = {
    blocked: () => false,
    nearestPlot: () => plots[0] ?? null,
    digSpot: () => ({ x: 0.5, z: 0.5 }),
    isForageGround: () => false,
    placeCheck: () => ({ ok: true }),
    addPlot: (p) => plots.push(p),
    removePlot: (p) => { const i = plots.indexOf(p); if (i >= 0) plots.splice(i, 1); },
    plotChanged: () => {},
    hasTrait: () => false,
    survivalLevel: () => 1,
    addItem: (id, qty) => { harvested = { id, qty }; return true; },
    removeItem: (id, qty) => { bag[id] = (bag[id] ?? 0) - qty; return true; },
    addSurvivalXp: () => {},
    chime: () => {},
    toast: () => {},
    persist: () => {},
    zoneSlug: () => 'hoang-cau',
  };
  const ctx = { px: 0.5, pz: 0.5, countItem: (id) => bag[id] ?? 0, farm: host };
  check('farm: [E] digs a plot with no plot nearby', tryFarmInteract3D(ctx) === true && plots.length === 1, String(plots.length));
  check('farm: [E] plants seed_herbs (first seed in bag)', tryFarmInteract3D(ctx) === true && plots[0].crop === 'herbs', String(plots[0]?.crop));
  check('farm: planting consumes the seed', (bag.seed_herbs ?? 0) === 0, String(bag.seed_herbs));
  plots[0].progress = 1;
  check('farm: [E] harvests mature herbs into Thảo mộc', tryFarmInteract3D(ctx) === true && harvested?.id === 'herbs' && harvested.qty >= 2, JSON.stringify(harvested));
}

// --- 7. Loot: tủ bếp + gói hạt -------------------------------------------------
{
  // RNG xác định (mulberry32) để Monte Carlo ổn định giữa các lần chạy.
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const N = 20000;
  const rate = (kind, id, seed) => {
    const r = rng(seed);
    let n = 0;
    for (let i = 0; i < N; i++) if (rollContainerLoot(kind, false, r).some((s) => s.id === id)) n++;
    return n / N;
  };
  for (const kind of ['fridge', 'cupboard']) {
    const rn = rate(kind, 'rice_noodles', 777);
    const rv = rate(kind, 'rice_vermicelli', 778);
    const br = rate(kind, 'bread', 779);
    check(`${kind}: rice_noodles ~15% (got ${(rn * 100).toFixed(1)}%)`, rn > 0.10 && rn < 0.20, String(rn));
    check(`${kind}: rice_vermicelli ~15% (got ${(rv * 100).toFixed(1)}%)`, rv > 0.10 && rv < 0.20, String(rv));
    check(`${kind}: bread ~12% (got ${(br * 100).toFixed(1)}%)`, br > 0.07 && br < 0.18, String(br));
  }
  const sh = rate('cupboard', 'seed_herbs', 780);
  check(`seed_herbs ~2.4% of containers (got ${(sh * 100).toFixed(1)}%)`, sh > 0.01 && sh < 0.05, String(sh));
}

// --- 8. Thương nhân: hàng chợ ---------------------------------------------------
check('trader: bread + rice_noodles in stock rules (1-2/day)',
  TRADER_STOCK_RULES.bread.min === 1 && TRADER_STOCK_RULES.bread.max === 2 &&
  TRADER_STOCK_RULES.rice_noodles.min === 1 && TRADER_STOCK_RULES.rice_noodles.max === 2, '');
check('trader: bread + rice_noodles cost 8 points (dry-goods scale)',
  TRADER_VALUE.bread === 8 && TRADER_VALUE.rice_noodles === 8 &&
  traderValue('bread') === 8 && traderValue('rice_noodles') === 8, '');
{
  let ok = true;
  for (let d = 1; d <= 30; d++) {
    const stock = rollTraderStock(d, 0);
    const b = stock.find((e) => e.id === 'bread');
    const n = stock.find((e) => e.id === 'rice_noodles');
    if (!b || b.qty < 1 || b.qty > 2 || !n || n.qty < 1 || n.qty > 2) ok = false;
  }
  check('trader: bread + rice_noodles in stock 1-2 every day (30 days)', ok, '');
}

console.log(`\nhanoifood3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
