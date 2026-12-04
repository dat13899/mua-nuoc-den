// Self-check P1 farm — du lieu + save he thong Nong trai (plan-nong-trai-day-du.md).
// - Bang cay/ca/cong thuc/gia xay + mo khoa theo quest N0-N9.
// - Logic binh minh thuan (advanceFarmDay): tuoi/an/trung/ca hoang/doi/giam.
// - Sim 30 ngay tai dung mo hinh P0 (~/workspace/farm-p0-sim/sim_farm_30d.mjs:
//   farm du, RNG seed 7, zombie 10%/dem, hoang 10%/ao/dem) nhung chay bang
//   chinh engine farm.ts (advanceFarmDay/harvestPlot/harvestPond) thay vi
//   mo hinh tuoi rieng cua P0 — de P2-P4 dung cung 1 luat lon.
// - Save round-trip qua normalizeVillageSave (save cu khong farm -> load
//   duoc + khong co key farm; save co farm -> giu nguyen).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_farm.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  advanceFarmDay,
  ANIMAL_BUY_PRICE,
  CA_RESERVE_FOR_FEED,
  canCookDishToSell,
  CHICKEN_MEAT_YIELD,
  coopUnlocked,
  coopUnlockQuest,
  CROP_DEFS,
  cropStage,
  cropUnlocked,
  cropUnlockQuest,
  damageCoop,
  defaultFarmSave,
  dishesCookedToSellToday,
  estimateDailyIncome,
  FARM_DISH_DEFS,
  FARM_DISH_SELL_ORDER,
  FARM_DISH_STORED_ID,
  FARM_MARKET_PRICES,
  FARM_N9_GOAL,
  FARM_SELL_GOODS,
  FARM_SPRITE_FNS,
  farmerCarePlan,
  farmDishUnlockQuest,
  farmN9Progress,
  farmSellableCa,
  feedPond,
  FISH_DEFS,
  FISH_SEED_STORED_ID,
  fishStage,
  fishUnlocked,
  harvestPlot,
  harvestPond,
  isCropRipe,
  isFishFeedDue,
  isFishReady,
  kitchenUnlocked,
  makeFullFarm,
  maxPlotsForUnlocks,
  normalizeFarmSave,
  plowPlot,
  pondAgeDays,
  POND_SEED_BATCH,
  pondSlotsForUnlocks,
  recipesUnlocked,
  recordCookedDishToSell,
  seedBatchPrice,
  stockPond,
  takeCoopEggs,
  totalFarmBuildCost,
  unlockedCrops,
} from '../src/farm.ts';
import { defaultVillageSave, normalizeVillageSave, PERSISTENT_BUILD_COSTS, STRUCTURE_MIN_LEVEL } from '../src/bigupdate.ts';
import { DISHES, dishBuffFor, INGREDIENT_LABELS } from '../src/cooking.ts';
import { FARM_QUEST_DEFS, farmQuestReady, nextFarmId } from '../src/requests.ts';
import {
  buffaloAdults,
  buffaloCalves,
  buffaloPlowTarget,
  butcherChicken,
  buyAnimal,
  collectCoopEggs,
  coopEggPrice,
  coopLosesAnimal,
  coopSummary,
  duckAlarmShouldSound,
  farmKindToCoopKind,
  hasAdultBuffalo,
  loseCoopAnimal,
  markCoopFed,
  repairCoop,
  sellBuffalo,
  sellChicken,
  sellCoopEggs,
  takeFromStored,
} from '../src/farm_livestock.ts';
import type { FarmCoop, FarmPlot, FarmSaveData } from '../src/types.ts';

const root = new URL('..', import.meta.url).pathname;
const sprites = fs.readFileSync(root + 'src/farm_sprites.ts', 'utf8');
const farmSrc = fs.readFileSync(root + 'src/farm.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
const testSrc = fs.readFileSync(root + 'src/test_screen.ts', 'utf8');

// --- 1. Bang cay (plan muc 1.2) ---
// IDEA-MERCHANT — them BI (bi do, hat giong hiem chi mua o thuong nhan):
// 5 ngay / 2 BI / $14 / can tuoi, mo qua co biUnlocked (khong qua quest N).
assert.deepEqual(Object.keys(CROP_DEFS), ['LUA', 'RAU', 'CU', 'OT', 'BI'], 'phai co dung 5 loai cay');
assert.deepEqual(
  [CROP_DEFS.LUA.days, CROP_DEFS.LUA.yield, CROP_DEFS.LUA.yieldKey, CROP_DEFS.LUA.sellPrice, CROP_DEFS.LUA.needsWater],
  [3, 4, 'GAO', 4, false], 'Lua: 3 ngay / 4 GAO / $4 / khong can tuoi',
);
assert.deepEqual(
  [CROP_DEFS.RAU.days, CROP_DEFS.RAU.yield, CROP_DEFS.RAU.sellPrice, CROP_DEFS.RAU.needsWater],
  [2, 3, 3, true], 'Rau: 2 ngay / 3 RAU / $3 / can tuoi',
);
assert.deepEqual(
  [CROP_DEFS.CU.days, CROP_DEFS.CU.yield, CROP_DEFS.CU.sellPrice],
  [3, 3, 8], 'Cu: 3 ngay / 3 CU / $8 (theo sweetPotato.sell, P0.4 — khong phai $4)',
);
assert.deepEqual(
  [CROP_DEFS.OT.days, CROP_DEFS.OT.yield, CROP_DEFS.OT.sellPrice],
  [4, 4, 5], 'Ot: 4 ngay / 4 OT / $5',
);
assert.deepEqual(
  [CROP_DEFS.BI.days, CROP_DEFS.BI.yield, CROP_DEFS.BI.sellPrice, CROP_DEFS.BI.needsWater, CROP_DEFS.BI.yieldKey],
  [5, 2, 14, true, 'BI'], 'Bi: 5 ngay / 2 BI / $14 / can tuoi (hat giong hiem, thuong nhan)',
);

// --- 2. Bang ca (plan muc 3.2) ---
assert.deepEqual(Object.keys(FISH_DEFS), ['RO', 'TRA', 'TRE', 'LOC'], 'phai co dung 4 loai ca');
assert.deepEqual(
  [FISH_DEFS.RO.days, FISH_DEFS.RO.feedKey, FISH_DEFS.RO.feedEvery, FISH_DEFS.RO.meatPerFish, FISH_DEFS.RO.pricePerFish, FISH_DEFS.RO.seedPrice],
  [3, 'RAU', 1, 2, 12, 8], 'Ro: 3 ngay / 1 RAU / 2 CA / $12 / giong $8',
);
assert.deepEqual(
  [FISH_DEFS.TRA.days, FISH_DEFS.TRA.feedKey, FISH_DEFS.TRA.meatPerFish, FISH_DEFS.TRA.pricePerFish, FISH_DEFS.TRA.seedPrice],
  [4, 'GAO', 3, 24, 10], 'Tra: 4 ngay / 1 GAO / 3 CA / $24 / giong $10',
);
assert.deepEqual(
  [FISH_DEFS.TRE.days, FISH_DEFS.TRE.feedKey, FISH_DEFS.TRE.feedEvery, FISH_DEFS.TRE.meatPerFish, FISH_DEFS.TRE.pricePerFish, FISH_DEFS.TRE.seedPrice],
  [5, 'RAU', 2, 3, 27, 12], 'Tre: 5 ngay / 1 RAU 2 ngay/lan / 3 CA / $27 / giong $12',
);
assert.deepEqual(
  [FISH_DEFS.LOC.days, FISH_DEFS.LOC.feedKey, FISH_DEFS.LOC.meatPerFish, FISH_DEFS.LOC.pricePerFish, FISH_DEFS.LOC.seedPrice],
  [6, 'CA', 2, 30, 15], 'Loc: 6 ngay / 1 CA / 2 CA / $30 / giong $15',
);

// --- 3. Cong thuc farm (plan muc 4.2): 4 mon moi + 2 mon cu mo qua quest ---
assert.equal(FARM_DISH_DEFS.length, 6, 'phai co 6 mon farm dung duoc');
assert.equal(FARM_DISH_DEFS.filter((d) => d.isNew).length, 4, '4 mon moi them vao DISHES o P5');
assert.equal(FARM_DISH_DEFS.filter((d) => !d.isNew).length, 2, '2 mon cu mo qua quest, khong them dong');
const dishByName = (n: string) => FARM_DISH_DEFS.find((d) => d.name === n)!;
assert.deepEqual(dishByName('Cơm gà').use, { GAO: 1, THIT_GA: 1 }, 'Com ga dung THIT_GA (key moi duy nhat)');
assert.equal(dishByName('Cơm gà').sellPrice, 25, 'Com ga $25 (da ha tu $35, P0.3 #6)');
assert.deepEqual(dishByName('Canh rau').use, { RAU: 2 }, 'Canh rau: 2 RAU');
assert.equal(dishByName('Canh rau').buff, 'fear30', 'Canh rau khang so 30% (khong co muc 20%)');
assert.deepEqual(dishByName('Canh chua cá đồng').use, { CA: 1, RAU: 1 }, 'Canh chua ca dong: 1 CA + 1 RAU');
assert.deepEqual(dishByName('Cơm trứng').use, { GAO: 1, TRUNG: 2 }, 'Com trung: 1 GAO + 2 TRUNG');
assert.ok(!FARM_DISH_DEFS.some((d) => d.name === 'Cá kho ớt hiểm' && d.isNew), 'Ca kho ot hiem la mon cu, khong them moi');
assert.deepEqual(FARM_DISH_SELL_ORDER, ['Canh chua cá đồng', 'Cơm trứng', 'Cá kho ớt hiểm', 'Canh rau'], 'thu tu nau de ban theo margin (nhu sim P0)');

// --- 4. Gia xay + tran (plan muc 9.1a + quyet dinh 11.1 #4/#5) ---
assert.deepEqual(totalFarmBuildCost(), { cash: 500, wood: 84 }, 'tong farm du: $500 + 84 go');
assert.ok(farmSrc.includes("KHÔNG leo gia +10%/cai") || farmSrc.includes('KHONG leo gia'), 'ghi ro khong leo gia farm');

// --- 5. Mo khoa theo quest N0-N9 (plan muc 5.2) ---
assert.equal(maxPlotsForUnlocks([]), 0, 'chua lam N0: 0 o ruong');
assert.equal(maxPlotsForUnlocks(['N0']), 2, 'N0: 2 o');
assert.equal(maxPlotsForUnlocks(['N0', 'N1']), 4, 'N1: 4 o');
assert.equal(maxPlotsForUnlocks(['N0', 'N1', 'N4']), 6, 'N4: 6 o');
assert.equal(maxPlotsForUnlocks(['N0', 'N1', 'N4', 'N9']), 8, 'N9: 8 o');
assert.equal(pondSlotsForUnlocks([]), 0, 'chua lam N3: 0 ao');
assert.equal(pondSlotsForUnlocks(['N3']), 1, 'N3: 1 ao');
assert.equal(pondSlotsForUnlocks(['N3', 'N7']), 2, 'N7: 2 ao');
assert.equal(pondSlotsForUnlocks(['N3', 'N7', 'N8']), 3, 'N8: 3 ao');
assert.ok(fishUnlocked('RO', ['N3']) && !fishUnlocked('TRA', ['N3']), 'N3 chi mo ca ro');
assert.ok(fishUnlocked('TRA', ['N7']) && fishUnlocked('TRE', ['N7']) && !fishUnlocked('LOC', ['N7']), 'N7 mo tra + tre, chua mo loc');
assert.ok(fishUnlocked('LOC', ['N8']), 'N8 mo ca loc');
assert.ok(kitchenUnlocked(['N4']) && !kitchenUnlocked(['N3']), 'bep nau mo o N4');
assert.deepEqual(recipesUnlocked(['N4']), ['Canh rau', 'Cơm trứng'], 'N4 mo 2 mon re nhat');
assert.deepEqual(
  recipesUnlocked(['N4', 'N8', 'N9']),
  ['Canh rau', 'Cơm trứng', 'Canh chua cá đồng', 'Cá kho ớt hiểm', 'Cá kho nghệ', 'Cơm gà'],
  'N9 mo du 6 mon farm',
);

// --- 6. Ten sprite khop farm_sprites.ts (P1 chua dung art, chi can khop ten) ---
for (const def of Object.values(CROP_DEFS)) {
  assert.ok(sprites.includes(`export function ${def.spriteFn}`), `thieu ham bake cay ${def.spriteFn}`);
}
for (const def of Object.values(FISH_DEFS)) {
  assert.ok(sprites.includes(`export function ${def.spriteFn}`), `thieu ham bake ca ${def.spriteFn}`);
}
for (const fn of Object.values(FARM_SPRITE_FNS.coop)) {
  assert.ok(sprites.includes(`export function ${fn}`), `thieu ham bake chuong ${fn}`);
}
for (const fn of [FARM_SPRITE_FNS.pond, FARM_SPRITE_FNS.kitchen, FARM_SPRITE_FNS.fieldEmpty]) {
  assert.ok(sprites.includes(`export function ${fn}`), `thieu ham bake ${fn}`);
}
// AO_CA vs AO_NUOI: ghi ro diem khac trong farm.ts de P4 khong nham.
assert.ok(farmSrc.includes('AO_CA GIU HO AO qua run, MAT CA qua run'), 'farm.ts phai ghi ket qua do AO_CA');
assert.ok(farmSrc.includes('restorePersistentStructures'), 'ghi ro co che khoi phuc AO_CA');

// --- 7. Logic binh minh (advanceFarmDay) ---
{
  // 7a. Lua tu lon, rau khong tuoi thi dung yen.
  const farm = defaultFarmSave();
  farm.plots = [
    { x: 0, y: 0, cell: 0, crop: 'LUA', plantedDay: 0, wateredDay: -1 },
    { x: 0, y: 0, cell: 1, crop: 'RAU', plantedDay: 0, wateredDay: -1 },
    { x: 0, y: 0, cell: 2, crop: 'RAU', plantedDay: 0, wateredDay: 0 },
  ];
  const { farm: f1 } = advanceFarmDay(farm);
  assert.equal(f1.farmDay, 1, 'farmDay tang 1 moi binh minh');
  assert.equal(f1.plots![0].plantedDay, 0, 'lua khong can tuoi van lon');
  assert.equal(f1.plots![1].plantedDay, 1, 'rau khong tuoi hom qua: plantedDay +1 (dung yen)');
  assert.equal(f1.plots![2].plantedDay, 0, 'rau da tuoi hom qua thi lon');
  assert.ok(isCropRipe({ ...f1.plots![0], plantedDay: -2 } as FarmPlot, 1), 'lua gieo ngay -2 thi chin ngay 1 (3 ngay)');
  const h = harvestPlot(f1.plots![0], 1);
  assert.equal(h, null, 'lua 1 ngay tuoi chua gat duoc');
  const h2 = harvestPlot({ ...f1.plots![0], plantedDay: -2 }, 1);
  assert.deepEqual([h2!.key, h2!.n], ['GAO', 4], 'gat lua chin duoc 4 GAO');
  assert.equal(h2!.plot.crop, null, 'gat xong o tro ve trong');
}
// 7b. Ga/vit de trung khi duoc cho an hom qua; chuong hong thi khong de.
{
  const farm = defaultFarmSave();
  farm.coops = [
    { kind: 'GA', x: 0, y: 0, cell: 10, count: 6, fedDay: 0, meals: 0, eggs: 0, hp: 30 },
    { kind: 'VIT', x: 0, y: 0, cell: 11, count: 6, fedDay: -1, meals: 0, eggs: 0, hp: 30 },
    { kind: 'TRAU', x: 0, y: 0, cell: 12, count: 1, fedDay: 0, meals: 2, eggs: 0, hp: 0 },
  ];
  const { farm: f1, log } = advanceFarmDay(farm);
  assert.equal(log.eggsLaid, 6, '6 ga duoc an thi de 6 trung');
  assert.equal(f1.coops![0].eggs, 6, 'trung chua thu nam trong chuong');
  assert.equal(f1.coops![1].eggs, 0, 'vit doi thi khong de');
  assert.equal(f1.coops![2].meals, 2, 'chuong trau hong (HP 0) thi nghe khong lon them bua');
  const taken = takeCoopEggs(f1.coops![0]);
  assert.equal(taken.eggs, 6, 'thu trung lay 6 trung');
  assert.equal(taken.coop.eggs, 0, 'thu xong chuong het trung');
}
// 7c. Nghe an du 5 bua -> trau cay; trau cay +1 giai doan/o.
{
  const farm = defaultFarmSave();
  farm.coops = [{ kind: 'TRAU', x: 0, y: 0, cell: 12, count: 1, fedDay: 0, meals: 4, eggs: 0, hp: 30 }];
  const { farm: f1 } = advanceFarmDay(farm);
  assert.equal(f1.coops![0].meals, 5, 'nghe an bua thu 5 -> du 5 bua, thanh trau cay');
  const plot: FarmPlot = { x: 0, y: 0, cell: 0, crop: 'LUA', plantedDay: 0, wateredDay: -1 };
  assert.equal(plowPlot(plot).plantedDay, -1, 'cay ruong: plantedDay -1 (lon them 1 giai doan)');
}
// 7d. Zombie giam ruong: mat vu, o trong; chuong bi dap mat HP.
{
  const farm = defaultFarmSave();
  farm.plots = [{ x: 0, y: 0, cell: 0, crop: 'LUA', plantedDay: 0, wateredDay: -1 }];
  farm.coops = [{ kind: 'GA', x: 0, y: 0, cell: 10, count: 6, fedDay: 0, meals: 0, eggs: 0, hp: 30 }];
  const { farm: f1, log } = advanceFarmDay(farm, { trampledCells: [0], coopHits: [{ cell: 10, dmg: 5 }] });
  assert.equal(log.plotsTrampled, 1, '1 o bi giam');
  assert.equal(f1.plots![0].crop, null, 'o bi giam tro ve trong');
  assert.equal(f1.coops![0].hp, 25, 'chuong bi dap 5 HP/don');
  assert.equal(damageCoop(f1.coops![0], 25).hp, 0, 'dap du 30 HP thi chuong vo');
}
// 7e. Ca: cho an thi lon, bo 2 chu ky thi chet 1 con; hoang mat ngay lon + sang sau an khong tinh.
{
  const farm = defaultFarmSave();
  farm.farmDay = 10;
  farm.ponds = [
    { x: 0, y: 0, cell: 20, fish: 'RO', count: 5, stockedDay: 10, fedDay: 10, scaredDay: -1 },
    { x: 0, y: 0, cell: 21, fish: 'TRE', count: 5, stockedDay: 10, fedDay: 8, scaredDay: -1 },
  ];
  // Binh minh ngay 11: ao ro duoc an hom qua (fedDay 10) -> lon; ao tre
  // an lan cuoi ngay 8 (TRE an 2 ngay/lan, den ngay 10 la bo 1 chu ky) -> chua chet.
  const { farm: f1, log } = advanceFarmDay(farm);
  assert.equal(f1.farmDay, 11, 'farmDay 10 -> 11');
  assert.equal(f1.ponds![0].stockedDay, 10, 'ca ro duoc an thi lon (stockedDay giu nguyen)');
  assert.equal(f1.ponds![1].stockedDay, 11, 'ca tre bo 1 chu ky an (an lan cuoi ngay 8, den ngay 10 moi den ky) thi khong lon');
  assert.equal(log.fishDied, 0, 'chua con nao chet doi');
  assert.equal(log.pondsStalled, 1, '1 ao khong lon (tre doi)');
  // Them 2 ngay khong cho an ca 2 ao (fedDay van 8/10): sang ngay 13 ca 2 ao
  // deu bo 2 chu ky -> moi ao chet 1 con.
  const f2 = advanceFarmDay({ ...f1, ponds: f1.ponds!.map((p) => (p.cell === 21 ? { ...p } : p)) }).farm;
  const { farm: f3, log: log3 } = advanceFarmDay(f2);
  assert.equal(log3.fishDied, 2, 'bo 2 chu ky an -> moi ao chet 1 con');
  assert.equal(f3.ponds![1].count, 4, 'ao tre con 4 con');
  assert.equal(f3.ponds![0].count, 4, 'ao ro cung chet 1 con vi bo an tu ngay 10');
  // Ca hoang: dem qua zombie toi gan ao ro.
  const { farm: f4, log: log4 } = advanceFarmDay(f3, { scaredCells: [20] });
  assert.equal(log4.pondsScared, 1, '1 ao hoang');
  assert.equal(f4.ponds![0].scaredDay, f4.farmDay, 'scaredDay = sang hom sau');
  assert.equal(f4.ponds![0].stockedDay, f3.ponds![0].stockedDay + 1, 'ao hoang mat 1 ngay lon');
  // Sang sau khi hoang, cho an cung khong tinh: cho an ngay hom nay (fedDay = farmDay),
  // binh minh mai van khong lon.
  const fedToday = { ...f4, ponds: f4.ponds!.map((p) => (p.cell === 20 ? { ...p, fedDay: f4.farmDay! } : p)) };
  const { farm: f5 } = advanceFarmDay(fedToday);
  assert.equal(f5.ponds![0].stockedDay, f4.ponds![0].stockedDay + 1, 'an vao sang sau khi hoang khong tinh -> mat them 1 ngay');
  assert.ok(isFishReady({ x: 0, y: 0, cell: 0, fish: 'RO', count: 5, stockedDay: 0, fedDay: 0, scaredDay: -1 }, 3), 'ca ro du 3 ngay thi thu duoc');
  const hp = harvestPond({ x: 0, y: 0, cell: 0, fish: 'RO', count: 5, stockedDay: 0, fedDay: 0, scaredDay: -1 }, 3);
  assert.equal(hp!.meat, 10, 'thu ao ro: 5 con x 2 thit = 10 CA');
  assert.equal(hp!.pond.fish, null, 'thu xong ao trong');
}

// --- 8. Thu nhap uoc tinh farm du (dieu kien ly tuong, chua cong mon nau) ---
{
  const est = estimateDailyIncome(makeFullFarm(0));
  // Ruong: 2 lua 2*16/3 + 2 rau 2*9/2 + 2 cu 2*24/3 + 2 ot 2*20/4 = 45,7
  // Trung: 6*4 + 6*5 = 54. Ca (tru giong): ro 5*4/3 + tra 5*14/4 + loc 5*15/6 = 36,7
  assert.ok(Math.abs(est.totalPerDay - 136.3) < 0.5, `farm du uoc tinh ~$136,3/ngay (chua mon nau), thay $${est.totalPerDay.toFixed(1)}`);
}

// --- 9. Sim 30 ngay (tai dung mo hinh P0, chay bang engine farm.ts) ---
function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
interface SimInv { GAO: number; RAU: number; CU: number; OT: number; CA: number; TRUNG_GA: number; TRUNG_VIT: number }
function runFarmSim(opts: { zombieP: number; scareP: number; days?: number; seed?: number; fishSell?: 'species' | 'ca10'; reserveCA?: number }) {
  const { zombieP, scareP, days = 30, seed = 7, fishSell = 'species', reserveCA = 1 } = opts;
  const rnd = mulberry32(seed);
  const PLOT_MIX = ['LUA', 'LUA', 'RAU', 'RAU', 'CU', 'CU', 'OT', 'OT'] as const;
  const POND_MIX = ['RO', 'TRA', 'LOC'] as const;
  const inv: SimInv = { GAO: 0, RAU: 0, CU: 0, OT: 0, CA: 0, TRUNG_GA: 0, TRUNG_VIT: 0 };
  // Von giong ban dau (P0): 6 ga $15 + 6 vit $20 + nghe $80 + 5 con/lua x 3 ao.
  let cash = -(6 * ANIMAL_BUY_PRICE.GA + 6 * ANIMAL_BUY_PRICE.VIT + ANIMAL_BUY_PRICE.TRAU);
  for (const s of POND_MIX) cash -= 5 * FISH_DEFS[s].seedPrice;
  let farm = makeFullFarm(0);
  // Giong P0: chuong bat dau CHUA cho an (trung dau tien sang ngay 2),
  // nghe 0 bua -> trau cay tu ngay 6.
  farm.coops = farm.coops!.map((c) => (c.kind === 'TRAU' ? { ...c, meals: 0, fedDay: -1 } : { ...c, fedDay: -1 }));
  farm.ponds = farm.ponds!.map((p, i) => ({ ...p, fish: POND_MIX[i] }));
  const stats = { harvests: 0, eggsGa: 0, eggsVit: 0, fishHarvests: 0, fishMeat: 0, dishes: 0, plotsLost: 0, scares: 0, fishDied: 0, revenue: 0, restock: 0, revCrop: 0, revEgg: 0, revFish: 0, revDish: 0, dishByName: {} as Record<string, number>, harvestByCrop: {} as Record<string, number> };
  const reserve = { RAU: 2, GAO: 1, CA: reserveCA };
  let pendingTrample: number[] = [];
  let pendingScare: number[] = [];
  const canUse = (use: Partial<Record<string, number>>) => Object.entries(use).every(([k, n]) => {
    if (k === 'TRUNG') return inv.TRUNG_GA + inv.TRUNG_VIT >= n!;
    return (inv[k as keyof SimInv] ?? 0) >= n!;
  });
  const takeUse = (use: Partial<Record<string, number>>) => {
    for (const [k, n] of Object.entries(use)) {
      if (k === 'TRUNG') {
        let left = n!;
        const fromGa = Math.min(inv.TRUNG_GA, left); inv.TRUNG_GA -= fromGa; left -= fromGa;
        inv.TRUNG_VIT -= left;
      } else inv[k as keyof SimInv] -= n!;
    }
  };

  for (let day = 1; day <= days; day++) {
    // --- SANG: binh minh (engine farm.ts) ---
    const step = advanceFarmDay(farm, { trampledCells: pendingTrample, scaredCells: pendingScare });
    farm = step.farm;
    stats.plotsLost += step.log.plotsTrampled;
    stats.scares += step.log.pondsScared;
    stats.fishDied += step.log.fishDied;
    // CA ngoai farm: ao bay AO_CA cho 1 CA/sang neu khong cho an (3 CA neu
    // cho an 1 GAO, game.ts:2831). Lay muc toi thieu +1 CA/ngay — khong co
    // no thi ca loc (an CA) khong bao gio duoc an trong sim kin (kenh plan
    // ban ca song theo con, khong doi thanh CA). P4 sim chinh sach hon hop
    // (1 ao de nau, 2 ao de ban) + cau ca that.
    inv.CA += 1;
    // --- SANG: thu hoach + gieo lai cung loai; thu trung ---
    for (let i = 0; i < farm.plots!.length; i++) {
      const plot = farm.plots![i];
      if (!plot.crop && i < PLOT_MIX.length) {
        farm.plots![i] = { ...plot, crop: PLOT_MIX[i], plantedDay: farm.farmDay!, wateredDay: -1 };
      }
      const cur = farm.plots![i];
      if (isCropRipe(cur, farm.farmDay!)) {
        const h = harvestPlot(cur, farm.farmDay!)!;
        inv[h.key as keyof SimInv] += h.n;
        stats.harvests++;
        stats.harvestByCrop[cur.crop!] = (stats.harvestByCrop[cur.crop!] ?? 0) + 1;
        farm.plots![i] = { ...h.plot, crop: PLOT_MIX[i], plantedDay: farm.farmDay!, wateredDay: -1 };
      }
    }
    // Trau cay: +1 giai doan cho o lua kem tuoi nhat (tu ngay trau truong thanh).
    const trau = farm.coops!.find((c) => c.kind === 'TRAU');
    if (trau && trau.meals >= 5) {
      const cand = farm.plots!
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.crop === 'LUA' && farm.farmDay! - p.plantedDay > 0)
        .sort((a, b) => (farm.farmDay! - b.p.plantedDay) - (farm.farmDay! - a.p.plantedDay))[0];
      if (cand) {
        const plowed = plowPlot(cand.p);
        farm.plots![cand.i] = plowed;
        if (isCropRipe(plowed, farm.farmDay!)) {
          const h = harvestPlot(plowed, farm.farmDay!)!;
          inv.GAO += h.n;
          stats.harvests++;
          farm.plots![cand.i] = { ...h.plot, crop: 'LUA', plantedDay: farm.farmDay!, wateredDay: -1 };
        }
      }
    }
    for (const coop of farm.coops!) {
      if (coop.kind !== 'GA' && coop.kind !== 'VIT') continue;
      if (coop.eggs > 0) {
        const taken = takeCoopEggs(coop);
        farm.coops = farm.coops!.map((c) => (c.cell === coop.cell ? taken.coop : c));
        if (coop.kind === 'GA') { inv.TRUNG_GA += taken.eggs; stats.eggsGa += taken.eggs; }
        else { inv.TRUNG_VIT += taken.eggs; stats.eggsVit += taken.eggs; }
      }
    }
    // --- SANG: thu ca (ban theo loai o kenh plan) + tha lua moi ---
    // Ao chet het ca thi tha lua moi ngay (mua giong lai) — nguoi choi
    // that khong de ao trong mai.
    for (let i = 0; i < farm.ponds!.length; i++) {
      const pond = farm.ponds![i];
      if (!pond.fish || pond.count <= 0) {
        const species = POND_MIX[i];
        const cost = 5 * FISH_DEFS[species].seedPrice;
        cash -= cost; stats.restock += cost;
        farm.ponds![i] = { ...pond, fish: species, count: 5, stockedDay: farm.farmDay!, fedDay: farm.farmDay!, scaredDay: -1 };
        continue;
      }
      if (!isFishReady(pond, farm.farmDay!)) continue;
      const species = pond.fish!;
      const count = pond.count;
      const h = harvestPond(pond, farm.farmDay!)!;
      if (fishSell === 'ca10') {
        // P4 (game that): thit ca ve kho chung CA, nau mon truoc (mon an
        // CA theo FARM_DISH_SELL_ORDER), thua moi ban $10/thit o buoi chieu.
        inv.CA += h.meat;
        stats.fishMeat += h.meat;
      } else {
        const rev = count * FISH_DEFS[species].pricePerFish;
        cash += rev; stats.revenue += rev; stats.revFish += rev;
      }
      stats.fishHarvests += count;
      const restockCost = 5 * FISH_DEFS[species].seedPrice;
      cash -= restockCost; stats.restock += restockCost;
      farm.ponds = farm.ponds!.map((p) => (p.cell === pond.cell
        ? { ...h.pond, fish: species, count: 5, stockedDay: farm.farmDay!, fedDay: farm.farmDay! } : p));
    }
    // --- NGAY: tuoi het ruong; cho an ga/vit/nghe/ca ---
    for (let i = 0; i < farm.plots!.length; i++) {
      if (farm.plots![i].crop) farm.plots![i] = { ...farm.plots![i], wateredDay: farm.farmDay! };
    }
    const feedCoop = (kind: 'GA' | 'VIT' | 'TRAU') => {
      if (inv.RAU < 1) return;
      const coop = farm.coops!.find((c) => c.kind === kind);
      if (!coop) return;
      if (kind === 'TRAU' && coop.meals >= 5) return;
      inv.RAU -= 1;
      farm.coops = farm.coops!.map((c) => (c.kind === kind ? { ...c, fedDay: farm.farmDay! } : c));
    };
    feedCoop('GA');
    feedCoop('VIT');
    feedCoop('TRAU');
    for (const pond of farm.ponds!) {
      if (!pond.fish || pond.count <= 0) continue;
      if (pond.scaredDay === farm.farmDay!) continue; // sang sau khi hoang: cho an khong tinh, khong ton thuc an
      if (!isFishFeedDue(pond, farm.farmDay!)) continue;
      const def = FISH_DEFS[pond.fish];
      if ((inv[def.feedKey as keyof SimInv] ?? 0) >= def.feedAmount) {
        inv[def.feedKey as keyof SimInv] -= def.feedAmount;
        farm.ponds = farm.ponds!.map((p) => (p.cell === pond.cell ? { ...p, fedDay: farm.farmDay! } : p));
      }
    }
    // --- CHIEU: nau toi da 3 mon de ban (kenh plan) ---
    let cooked = 0;
    for (const name of FARM_DISH_SELL_ORDER) {
      const d = FARM_DISH_DEFS.find((x) => x.name === name)!;
      while (cooked < 3 && canUse(d.use)) {
        takeUse(d.use);
        cash += d.sellPrice; stats.revenue += d.sellPrice; stats.revDish += d.sellPrice;
        stats.dishes++; cooked++;
        stats.dishByName[name] = (stats.dishByName[name] ?? 0) + 1;
      }
      if (cooked >= 3) break;
    }
    // --- CHIEU: ban thua (kenh plan, gia sap) ---
    for (const k of ['GAO', 'RAU', 'CU', 'OT'] as const) {
      const keep = reserve[k as keyof typeof reserve] ?? 0;
      const sell = Math.max(0, inv[k] - keep);
      if (sell > 0) { cash += sell * FARM_MARKET_PRICES[k]; stats.revenue += sell * FARM_MARKET_PRICES[k]; stats.revCrop += sell * FARM_MARKET_PRICES[k]; inv[k] -= sell; }
    }
    for (const k of ['TRUNG_GA', 'TRUNG_VIT'] as const) {
      if (inv[k] > 0) { cash += inv[k] * FARM_MARKET_PRICES[k]; stats.revenue += inv[k] * FARM_MARKET_PRICES[k]; stats.revEgg += inv[k] * FARM_MARKET_PRICES[k]; inv[k] = 0; }
    }
    const sellCA = Math.max(0, inv.CA - (reserve.CA ?? 0));
    if (sellCA > 0) {
      const revCA = sellCA * FARM_MARKET_PRICES.CA;
      cash += revCA; stats.revenue += revCA;
      // Ca10: thit ca ban qua CA — doanh thu CA tinh vao ca (bao gom toi da
      // $10/ngay ca AO_CA bay, khong dang ke so voi thit ao farm).
      if (fishSell === 'ca10') stats.revFish += revCA;
      inv.CA -= sellCA;
    }
    // --- DEM: zombie giam 1 o ngau nhien; ca hoang moi ao ---
    pendingTrample = [];
    if (rnd() < zombieP) {
      const planted = farm.plots!.map((p, i) => (p.crop ? i : -1)).filter((i) => i >= 0);
      if (planted.length) pendingTrample = [farm.plots![planted[Math.floor(rnd() * planted.length)]].cell];
    }
    pendingScare = [];
    for (const pond of farm.ponds!) {
      if (pond.fish && pond.count > 0 && rnd() < scareP) pendingScare.push(pond.cell);
    }
  }
  let invValue = 0;
  for (const [k, v] of Object.entries(inv)) invValue += v * (FARM_MARKET_PRICES[k] ?? 0);
  return { ...stats, cash, inv, invValue, perDay: (cash + invValue) / days };
}
{
  const a2 = runFarmSim({ zombieP: 0.10, scareP: 0.10 });
  const a1 = runFarmSim({ zombieP: 0, scareP: 0 });
  console.log(`  sim A2 (zombie 10%): $${a2.perDay.toFixed(1)}/ngay (thu ${a2.harvests} vu, trung ${a2.eggsGa + a2.eggsVit}, ca ${a2.fishHarvests}, mon ${a2.dishes}, giam ${a2.plotsLost} o, hoang ${a2.scares}, chet doi ${a2.fishDied})`);
  console.log(`  sim A2 breakdown: ruong $${a2.revCrop.toFixed(0)} | trung $${a2.revEgg.toFixed(0)} | ca $${a2.revFish.toFixed(0)} - tai tha $${a2.restock.toFixed(0)} | mon $${a2.revDish.toFixed(0)} | ton kho $${a2.invValue.toFixed(0)}`);
  console.log(`  sim A2 mon: ${JSON.stringify(a2.dishByName)} | vu theo cay: ${JSON.stringify(a2.harvestByCrop)}`);
  console.log(`  sim A1 (zombie 0%): $${a1.perDay.toFixed(1)}/ngay`);
  // So voi log P0 (A2 $100,8/ngay, A1 $106,3/ngay) — chenh lech GIAI THICH DUOC,
  // khong phai bug: sim P0 don gian hoa 3 cho so voi chu plan, sim nay chay
  // bang engine farm.ts nen theo dung chu plan:
  //  (1) CU $8/cu theo plan + sweetPotato.sell (P0 sim dung $4 sai) -> +~$8/ngay;
  //  (2) P0: ao chet het ca thi bo khong (khong tha lai), sim nay tha lua moi
  //      nhu nguoi choi that + CA tu AO_CA (+1 CA/sang) nuoi duoc ca loc
  //      -> ca rong +~$200/30 ngay, mon +~$700/30 ngay (nhieu Com trung hon);
  //  (3) P0: ca lon khong can an; engine: khong an thi khong lon (muc 3.3)
  //      -> trung ban tho thap hon P0 ($584 vs $996) vi nhieu trung bi nau
  //      thanh Com trung + thieu RAU lam vit doi vai ngay.
  //  Ket luan: ~$121/ngay van DUOI nguong $150/ngay cua plan muc 8.3
  //  (qua nguong moi giam gia), ~7-8% thu nhap dinh dem 10 (M6) — P4 sim
  //  lai chinh sach hon hop (1 ao de nau, 2 ao de ban) de chot.
  assert.ok(a2.perDay >= 110 && a2.perDay <= 135, `A2 phai ~$121/ngay (mo hinh dung chu plan), thay $${a2.perDay.toFixed(1)}`);
  assert.ok(a1.perDay >= 125 && a1.perDay <= 150, `A1 phai ~$136/ngay, thay $${a1.perDay.toFixed(1)}`);
  assert.ok(a1.perDay > a2.perDay, 'khong zombie phai loi hon co zombie');
  assert.ok(a2.revCrop > 600, `ruong 30 ngay phai >$600, thay $${a2.revCrop.toFixed(0)}`);
  assert.ok(a2.revEgg > 500, `trung 30 ngay phai >$500, thay $${a2.revEgg.toFixed(0)}`);
  assert.ok(a2.revFish - a2.restock > 600, `ca rong 30 ngay phai >$600, thay $${(a2.revFish - a2.restock).toFixed(0)}`);
  assert.ok(a2.revDish > 1500, `mon ban 30 ngay phai >$1500, thay $${a2.revDish.toFixed(0)}`);
}

// --- 10. Save round-trip: farm day du + save cu khong farm + du lieu hong ---
{
  const full: FarmSaveData = {
    unlocks: ['N0', 'N1', 'N2'],
    plots: [{ x: 1000, y: 700, cell: 0, crop: 'LUA', plantedDay: 5, wateredDay: 6 }],
    coops: [{ kind: 'GA', x: 1000, y: 800, cell: 10, count: 4, fedDay: 6, meals: 0, eggs: 3, hp: 25 }],
    ponds: [{ x: 1000, y: 900, cell: 20, fish: 'RO', count: 5, stockedDay: 4, fedDay: 6, scaredDay: -1 }],
    kitchen: { x: 1300, y: 800, cell: 13 },
    recipes: ['Canh rau'],
    cooked: ['Canh rau'],
    dishSellDay: 6,
    dishSellCount: 2,
    farmDay: 7,
  };
  const v = normalizeVillageSave({ level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1, farm: full });
  assert.deepEqual(v.farm, full, 'round-trip: farm giu nguyen qua normalize');
  assert.deepEqual(normalizeVillageSave(v).farm, full, 'round-trip lan 2: normalize idempotent');
  // Save cu khong co key farm -> khong co key farm (farm trong, khong grant).
  const old = normalizeVillageSave(defaultVillageSave());
  assert.ok(!('farm' in old), 'save cu khong co farm: khong them key farm');
  assert.deepEqual(defaultFarmSave(), { unlocks: [], plots: [], coops: [], ponds: [], kitchen: null, recipes: [], cooked: [], dishSellDay: -1, dishSellCount: 0, farmDay: 0 }, 'farm mac dinh la farm trong');
  // Du lieu hong -> loc sach, khong crash.
  const bad = normalizeFarmSave({
    unlocks: ['N0', 'XX', 'N0', 'N9'],
    plots: [
      { x: 1, y: 2, cell: 0, crop: 'LUA', plantedDay: 5, wateredDay: 6 },
      { x: 1, y: 2, cell: 0, crop: 'OT', plantedDay: 1, wateredDay: 1 },
      { x: NaN, y: 2, cell: 1, crop: 'RAU', plantedDay: 1, wateredDay: 1 },
      { x: 1, y: 2, cell: 2, crop: 'BOGUS', plantedDay: -3, wateredDay: 1 },
    ],
    coops: [
      { kind: 'GA', x: 1, y: 2, cell: 10, count: 99, fedDay: 1, meals: 0, eggs: -2, hp: 99 },
      { kind: 'GA', x: 1, y: 2, cell: 11, count: 1, fedDay: 1, meals: 0, eggs: 0, hp: 30 },
      { kind: 'BOGUS', x: 1, y: 2, cell: 12, count: 1, fedDay: 1, meals: 0, eggs: 0, hp: 30 },
    ],
    ponds: [{ x: 1, y: 2, cell: 20, fish: 'LOC', count: 9, stockedDay: 1, fedDay: 1, scaredDay: 1 }],
    kitchen: { x: 1, y: 2, cell: -1 },
    recipes: ['Canh rau', 'Mon la', 'Canh rau'],
    farmDay: -4,
  });
  assert.deepEqual(bad.unlocks, ['N0', 'N9'], 'loc unlocks farm: bo id la + trung lap');
  assert.equal(bad.plots!.length, 2, 'loc plots: trung cell + NaN bi loai, cay la ve null');
  assert.equal(bad.plots![1].crop, null, 'cay la ve null (o trong)');
  assert.equal(bad.plots![1].plantedDay, 0, 'plantedDay am kep ve 0');
  assert.equal(bad.coops!.length, 1, 'loc coops: trung loai + loai la bi loai');
  assert.equal(bad.coops![0].count, 6, 'so ga kep ve toi da 6');
  assert.equal(bad.coops![0].eggs, 0, 'trung am ve 0');
  assert.equal(bad.coops![0].hp, 30, 'HP chuong kep ve toi da 30');
  assert.equal(bad.ponds![0].count, 5, 'so ca kep ve toi da 5');
  assert.equal(bad.kitchen, null, 'bep cell am ve null');
  assert.deepEqual(bad.recipes, ['Canh rau'], 'loc recipes: bo mon la + trung lap');
  assert.equal(bad.farmDay, 0, 'farmDay am ve 0');
}

// --- 11. P2 trong trot: mo cay + nong dan cham ho + giam nat + cay ---
{
  // 11a. Cay mo theo quest: LUA <- N0, RAU/CU <- N1, OT <- N4 (P2 gia dinh, xem farm.ts).
  assert.deepEqual(unlockedCrops([]), [], 'chua quest: khong cay nao mo');
  assert.deepEqual(unlockedCrops(['N0']), ['LUA'], 'N0: chi mo Lua');
  assert.deepEqual(unlockedCrops(['N0', 'N1']), ['LUA', 'RAU', 'CU'], 'N1: them Rau + Cu');
  assert.deepEqual(unlockedCrops(['N0', 'N1', 'N4']), ['LUA', 'RAU', 'CU', 'OT'], 'N4: mo Ot');
  assert.equal(cropUnlocked('OT', ['N0', 'N1']), false, 'Ot chua mo khi chi co N0/N1');
  assert.equal(cropUnlockQuest('LUA'), 'N0', 'khoa Lua ghi N0');
  assert.equal(cropUnlockQuest('OT'), 'N4', 'khoa Ot ghi N4');

  // 11b. farmerCarePlan: tuoi truoc, thu sau, toi da 2 o/nong dan/ngay.
  const mk = (cell: number, crop: FarmPlot['crop'], plantedDay: number, wateredDay: number): FarmPlot =>
    ({ x: cell * 96, y: 700, cell, crop, plantedDay, wateredDay });
  const day = 10;
  const plots = [
    mk(0, 'RAU', 10, -1), // can tuoi
    mk(1, 'RAU', 10, 10), // da tuoi hom nay
    mk(2, 'LUA', 10, -1), // lua tu lon, khong tuoi
    mk(3, 'OT', 6, 9), // chin (tuoi 4/4 ngay) — chi thu, khong tuoi
    mk(4, 'CU', 10, -1), // can tuoi
  ];
  const t1 = farmerCarePlan(plots, day, 1);
  assert.deepEqual(t1.map((t) => [t.plot.cell, t.kind]), [[0, 'water'], [4, 'water']], '1 nong dan: tuoi 2 o can tuoi, khong dong vao o chin');
  const t2 = farmerCarePlan(plots, day, 2);
  assert.deepEqual(t2.map((t) => [t.plot.cell, t.kind]), [[0, 'water'], [4, 'water'], [3, 'harvest']], '2 nong dan: tuoi xong moi thu o chin');
  assert.deepEqual(farmerCarePlan(plots, day, 0), [], '0 nong dan: khong viec');
  assert.deepEqual(farmerCarePlan([], day, 3), [], 'khong co ruong: khong viec');

  // 11c. Zombie giam nat: o co cay -> trong, o khac khong sao; log dem dung.
  let f = defaultFarmSave();
  f.plots = [mk(0, 'LUA', 0, -1), mk(1, 'RAU', 0, 0)];
  f.farmDay = 2;
  const tr = advanceFarmDay(f, { trampledCells: [0] });
  assert.equal(tr.farm.plots![0].crop, null, 'o bi giam: cay mat, ve trong');
  assert.equal(tr.farm.plots![1].crop, 'RAU', 'o khong bi giam: cay con nguyen');
  assert.equal(tr.log.plotsTrampled, 1, 'log giam nat dem dung 1 o');
  assert.equal(tr.farm.farmDay, 3, 'farmDay tang sau binh minh ke ca khi co giam nat');

  // 11d. Trau cay (phia ruong): plowPlot -1 plantedDay = +1 tuoi = +1 giai doan.
  // plowPlot thuan khong chan goi 2 lan — gioi han 1 o/ngay nam o game.ts (farmPlowedCells).
  const plowed = plowPlot(mk(5, 'LUA', 5, -1));
  assert.equal(plowed.plantedDay, 4, 'cay 1 lan: plantedDay -1 (tuoi +1)');
  assert.equal(plowPlot(plowed).plantedDay, 3, 'plowPlot thuan goi 2 lan thi -2 (game phai chan)');

  // 11e. Sim 10 ngay: 8 o (2 LUA/2 RAU/2 CU/2 OT), nguoi choi KHONG tuoi,
  // 1 nong dan cham 2 o/ngay, thu + gieo lai ngay. Lua tu lon nen thu duoc
  // deu; rau/cu/ot chi lon khi nong dan tuoi kip.
  let sim = defaultFarmSave();
  sim.unlocks = ['N0', 'N1', 'N4'];
  const crops: FarmPlot['crop'][] = ['LUA', 'LUA', 'RAU', 'RAU', 'CU', 'CU', 'OT', 'OT'];
  sim.plots = crops.map((crop, i) => mk(i, crop, 0, -1));
  sim.farmDay = 0;
  const got: Record<string, number> = {};
  for (let d = 0; d < 10; d++) {
    const res = advanceFarmDay(sim, {});
    sim = res.farm;
    // Nong dan lam truoc khi nguoi choi gieo lai (thu o chin truoc da).
    for (const task of farmerCarePlan(sim.plots!, sim.farmDay, 1)) {
      const p = sim.plots!.find((x) => x.cell === task.plot.cell)!;
      if (task.kind === 'water') p.wateredDay = sim.farmDay;
      else {
        const h = harvestPlot(p, sim.farmDay);
        assert.ok(h, 'o chin nong dan thu phai co san luong');
        got[h!.key] = (got[h!.key] ?? 0) + h!.n;
        Object.assign(p, h!.plot);
        p.crop = crops[p.cell]; // gieo lai ngay loai cu
        p.plantedDay = sim.farmDay;
        p.wateredDay = -1;
      }
    }
    // Nguoi choi thu not o chin con lai (khong gioi han luot/ngay).
    for (const p of sim.plots!) {
      if (!isCropRipe(p, sim.farmDay)) continue;
      const h = harvestPlot(p, sim.farmDay);
      assert.ok(h, 'o chin nguoi choi thu phai co san luong');
      got[h!.key] = (got[h!.key] ?? 0) + h!.n;
      Object.assign(p, h!.plot);
      p.crop = crops[p.cell];
      p.plantedDay = sim.farmDay;
      p.wateredDay = -1;
    }
  }
  assert.equal(sim.farmDay, 10, 'sim 10 ngay: farmDay = 10');
  assert.ok((got.GAO ?? 0) >= 8, `lua tu lon: 10 ngay phai thu >= 8 GAO (co ${got.GAO ?? 0})`);
  assert.ok((got.RAU ?? 0) + (got.CU ?? 0) + (got.OT ?? 0) > 0, 'nong dan tuoi kip: rau/cu/ot co thu hoach');
  assert.ok(sim.plots!.every((p) => p.crop !== null), 'sim: gieo lai ngay nen khong o nao trong');
}

// --- 12. P3 chan nuoi: mua/cho an/trung/ban/lam thit/trau/cua/sua/bao dong ---
{
  const coop = (kind: FarmCoop['kind'], over: Partial<FarmCoop> = {}): FarmCoop => ({
    kind, x: 1000, y: 800, cell: 10, count: 0, fedDay: -1, meals: 0, eggs: 0, hp: 30, ...over,
  });
  const farmWith = (coops: FarmCoop[], farmDay = 5): FarmSaveData => ({
    unlocks: [], plots: [], coops, ponds: [], kitchen: null, recipes: [], farmDay,
  });
  assert.equal(farmKindToCoopKind('CHUONG_GA'), 'GA', 'CHUONG_GA -> GA');
  assert.equal(farmKindToCoopKind('CHUONG_VIT'), 'VIT', 'CHUONG_VIT -> VIT');
  assert.equal(farmKindToCoopKind('CHUONG_TRAU'), 'TRAU', 'CHUONG_TRAU -> TRAU');
  assert.equal(farmKindToCoopKind('RUONG'), null, 'RUONG khong phai chuong (P2)');

  // Mua giong: can chuong + cho trong + du tien; ga $15, vit $20, nghe $80.
  assert.equal(buyAnimal(farmWith([]), 'GA', 100), null, 'chua co chuong thi khong mua duoc ga');
  const f1 = farmWith([coop('GA', { count: 5 })]);
  assert.equal(buyAnimal(f1, 'GA', 14), null, 'khong du $15 thi khong mua duoc ga');
  const b1 = buyAnimal(f1, 'GA', 15)!;
  assert.equal(b1.cost, 15, 'ga con $15');
  assert.equal(b1.farm.coops![0].count, 6, 'mua ga: 5 -> 6 con');
  assert.equal(buyAnimal(b1.farm, 'GA', 100), null, 'chuong ga day 6 con thi khong mua them');
  assert.equal(buyAnimal(farmWith([coop('VIT', { count: 0 })]), 'VIT', 20)!.cost, 20, 'vit con $20');
  assert.equal(buyAnimal(farmWith([coop('TRAU', { count: 0 })]), 'TRAU', 80)!.farm.coops![0].count, 1, 'nghe $80: 0 -> 1');

  // Cho an: 1 RAU/ngay/chuong, 1 lan/ngay; chuong hong hoac trong thi khong an.
  const f2 = farmWith([coop('GA', { count: 3 })], 5);
  assert.equal(markCoopFed(f2, 'GA', 5)!.farm.coops![0].fedDay, 5, 'cho an ghi fedDay = farmDay');
  assert.equal(markCoopFed(markCoopFed(f2, 'GA', 5)!.farm, 'GA', 5), null, 'cho an 2 lan/ngay thi lan 2 khong tinh');
  assert.equal(markCoopFed(farmWith([coop('GA', { count: 0 })], 5), 'GA', 5), null, 'chuong trong thi khong cho an');
  assert.equal(markCoopFed(farmWith([coop('GA', { count: 3, hp: 0 })], 5), 'GA', 5), null, 'chuong hong thi khong cho an');

  // De trung o binh minh (farm.ts): an hom qua -> moi ga 1 trung; khong an -> 0.
  const fed = advanceFarmDay(farmWith([coop('GA', { count: 4, fedDay: 5 }), coop('VIT', { count: 2, fedDay: 5 })], 5));
  assert.equal(fed.farm.coops![0].eggs, 4, '4 ga an hom qua -> de 4 trung');
  assert.equal(fed.farm.coops![1].eggs, 2, '2 vit an hom qua -> de 2 trung');
  assert.equal(fed.log.eggsLaid, 6, 'log trung = 6');
  const unfed = advanceFarmDay(farmWith([coop('GA', { count: 4, fedDay: 3 })], 5));
  assert.equal(unfed.farm.coops![0].eggs, 0, 'khong cho an hom qua -> khong de');
  const broken = advanceFarmDay(farmWith([coop('GA', { count: 4, fedDay: 5, hp: 0 })], 5));
  assert.equal(broken.farm.coops![0].eggs, 0, 'chuong hong qua dem khong sua -> khong de hom sau');

  // Ban trung tai chuong (2 gia) + thu trung vao pantry.
  const f3 = farmWith([coop('GA', { count: 2, eggs: 5 }), coop('VIT', { count: 2, eggs: 3 })]);
  const s3 = sellCoopEggs(f3, 'GA')!;
  assert.deepEqual([s3.eggs, s3.cash], [5, 20], 'ban 5 trung ga tai chuong: 5 x $4 = $20');
  assert.equal(sellCoopEggs(s3.farm, 'VIT')!.cash, 15, 'ban 3 trung vit tai chuong: 3 x $5 = $15');
  assert.equal(coopEggPrice('GA'), 4, 'gia trung ga $4');
  assert.equal(coopEggPrice('VIT'), 5, 'gia trung vit $5');
  const c3 = collectCoopEggs(farmWith([coop('GA', { eggs: 4 })]), 'GA')!;
  assert.equal(c3.eggs, 4, 'thu trung: 4 trung vao pantry');
  assert.equal(c3.farm.coops![0].eggs, 0, 'thu xong chuong het trung');
  assert.equal(sellCoopEggs(farmWith([coop('GA', { eggs: 0 })]), 'GA'), null, 'khong co trung thi khong ban duoc');

  // Ban ga song $12 + lam thit 1 ga -> 2 THIT_GA.
  const f4 = farmWith([coop('GA', { count: 3 })]);
  const s4 = sellChicken(f4)!;
  assert.deepEqual([s4.cash, s4.farm.coops![0].count], [12, 2], 'ban ga song $12/con');
  const b4 = butcherChicken(s4.farm)!;
  assert.deepEqual([b4.meat, b4.farm.coops![0].count], [2, 1], 'lam thit 1 ga -> 2 THIT_GA');
  assert.equal(sellChicken(farmWith([coop('GA', { count: 0 })])), null, 'het ga thi khong ban duoc');
  assert.equal(butcherChicken(farmWith([coop('GA', { count: 0 })])), null, 'het ga thi khong lam thit duoc');

  // Trau: nghe 5 bua -> truong thanh; toi da 1 nghe + 1 trau cay; ban $120.
  let f5 = farmWith([coop('TRAU', { count: 1, fedDay: 5, meals: 0 })], 5);
  assert.equal(buffaloAdults(f5.coops![0]), 0, 'nghe moi mua chua phai trau cay');
  assert.equal(buffaloCalves(f5.coops![0]), 1, '1 nghe trong chuong');
  assert.equal(buyAnimal(f5, 'TRAU', 200), null, 'da co nghe thi khong mua them nghe');
  for (let d = 5; d < 10; d++) {
    const r = advanceFarmDay(f5);
    f5 = r.farm;
    // Nghe an moi ngay (fedDay = farmDay cu truoc khi tang o binh minh).
    f5 = markCoopFed(f5, 'TRAU', f5.farmDay!)!.farm;
  }
  assert.equal(f5.coops![0].meals, 5, 'nghe an du 5 bua');
  assert.equal(buffaloAdults(f5.coops![0]), 1, 'du 5 bua -> thanh trau cay');
  assert.equal(hasAdultBuffalo(f5.coops![0]), true, 'co trau cay de cay ruong');
  const b5 = buyAnimal(f5, 'TRAU', 200)!;
  assert.deepEqual([b5.farm.coops![0].count, b5.farm.coops![0].meals], [2, 0], 'mua nghe moi khi da co trau cay: 2 trau, bua ve 0');
  assert.deepEqual([buffaloAdults(b5.farm.coops![0]), buffaloCalves(b5.farm.coops![0])], [1, 1], '1 trau cay + 1 nghe');
  const s5 = sellBuffalo(b5.farm)!;
  assert.deepEqual([s5.cash, s5.farm.coops![0].count, s5.farm.coops![0].meals], [120, 1, 0], 'ban trau truong thanh $120, nghe o lai giu bua');
  assert.equal(sellBuffalo(farmWith([coop('TRAU', { count: 1, meals: 2 })])), null, 'chi co nghe thi khong ban duoc trau');
  assert.equal(sellBuffalo(farmWith([coop('TRAU', { count: 1, meals: 5 })]))!.cash, 120, 'ban trau cay don $120');

  // Trau cay chon o: uu tien lua, bo o chin + o da cay hom nay.
  const farmPlots: FarmSaveData = {
    unlocks: [], plots: [
      { x: 0, y: 0, cell: 1, crop: 'RAU', plantedDay: 4, wateredDay: 4 },
      { x: 0, y: 0, cell: 2, crop: 'LUA', plantedDay: 4, wateredDay: -1 },
      { x: 0, y: 0, cell: 3, crop: 'LUA', plantedDay: 0, wateredDay: -1 },
    ],
    coops: [coop('TRAU', { count: 1, meals: 5 })], ponds: [], kitchen: null, recipes: [], farmDay: 5,
  };
  assert.equal(buffaloPlowTarget(farmPlots, 5, new Set())!.cell, 2, 'trau cay uu tien o lua chua chin');
  assert.equal(buffaloPlowTarget(farmPlots, 5, new Set([2]))!.cell, 1, 'o lua da cay hom nay thi cay o rau');
  assert.equal(buffaloPlowTarget(farmPlots, 5, new Set([1, 2])), null, 'het o can cay thi trau nghi');
  assert.equal(buffaloPlowTarget({ ...farmPlots, coops: [coop('TRAU', { count: 1, meals: 2 })] }, 5, new Set()), null, 'chi co nghe thi khong cay duoc');

  // Chuong HP/sua: 30 HP, dap 5/don, vo thi mat ga/vit 1 con/10s, trau khong chet.
  const f6 = farmWith([coop('GA', { count: 3, hp: 30 }), coop('TRAU', { count: 1, meals: 5, hp: 30 })]);
  const d6 = advanceFarmDay(f6, { coopHits: [{ cell: 10, dmg: 5 }, { cell: 10, dmg: 5 }] });
  assert.equal(d6.farm.coops![0].hp, 20, 'zombie dap 2 don x 5 HP: 30 -> 20');
  assert.equal(coopLosesAnimal({ ...f6.coops![0], hp: 0 }), true, 'chuong ga vo -> mat ga');
  assert.equal(coopLosesAnimal({ ...f6.coops![1], hp: 0 }), false, 'chuong trau vo -> trau khong chet');
  const l6 = loseCoopAnimal({ ...f6, coops: [{ ...f6.coops![0], hp: 0 }] }, 'GA')!;
  assert.equal(l6.farm.coops![0].count, 2, 'chuong vo mat 1 ga: 3 -> 2');
  assert.equal(repairCoop(f6, 'GA'), null, 'chuong con nguyen thi khong sua');
  const r6 = repairCoop({ ...f6, coops: [{ ...f6.coops![0], hp: 12 }] }, 'GA')!;
  assert.equal(r6.farm.coops![0].hp, 30, 'sua chuong: HP ve 30 (ton 2 go, game tru)');

  // Vit bao dong: chi keu khi duoc an hom nay + co zombie gan; vit doi khong keu.
  const vitFed = coop('VIT', { count: 3, fedDay: 5 });
  assert.equal(duckAlarmShouldSound(vitFed, 5, true), true, 'vit an roi + zombie gan -> keu');
  assert.equal(duckAlarmShouldSound(vitFed, 5, false), false, 'khong co zombie gan -> khong keu');
  assert.equal(duckAlarmShouldSound({ ...vitFed, fedDay: 4 }, 5, true), false, 'vit doi (khong an hom nay) -> khong keu');
  assert.equal(duckAlarmShouldSound({ ...vitFed, hp: 0 }, 5, true), false, 'chuong hong -> khong keu');
  assert.equal(duckAlarmShouldSound({ ...vitFed, count: 0 }, 5, true), false, 'het vit -> khong keu');

  // Kho lang: tru RAU cho nong dan cho an ho / sua chuong.
  const stored = [{ id: 'RAU', n: 2 }, { id: 'CU', n: 1 }];
  assert.equal(takeFromStored(stored, 'RAU', 1), 1, 'lay 1 RAU trong kho');
  assert.equal(stored[0].n, 1, 'kho con 1 RAU');
  assert.equal(takeFromStored(stored, 'RAU', 5), 1, 'lay het so RAU con lai');
  assert.equal(stored.some((x) => x.id === 'RAU'), false, 'het RAU thi mat dong kho');
  assert.equal(takeFromStored(stored, 'RAU', 1), 0, 'kho het RAU thi lay duoc 0');
}

// --- 13. P4: ao ca — giong / tha / cho an / ban sap / chinh sach hon hop ---
{
  // 11a. Giong: 1 lua = 5 con, id kho rieng tung loai, gia lua = 5 x gia/con.
  assert.equal(POND_SEED_BATCH, 5, '1 lua giong = 5 con');
  assert.deepEqual(
    [seedBatchPrice('RO'), seedBatchPrice('TRA'), seedBatchPrice('TRE'), seedBatchPrice('LOC')],
    [40, 50, 60, 75], 'gia lua giong: ro $40 / tra $50 / tre $60 / loc $75',
  );
  assert.equal(new Set(Object.values(FISH_SEED_STORED_ID)).size, 4, '4 loai ca co 4 id giong kho rieng');
  // 11b. Tha giong vao ao trong (thuan): ao da co ca thi khong tha de len.
  const empty = { x: 0, y: 0, cell: 20, fish: null, count: 0, stockedDay: 0, fedDay: -1, scaredDay: -1 };
  const stocked = stockPond(empty, 'TRA', 10)!;
  assert.deepEqual([stocked.fish, stocked.count, stocked.stockedDay, stocked.fedDay], ['TRA', 5, 10, 10], 'tha 5 ca tra, coi nhu da an ngay tha');
  assert.equal(stockPond(stocked, 'RO', 10), null, 'ao da co ca thi khong tha lua moi de len');
  // 11c. Cho an (thuan): chua den ky / sang sau hoang thi khong tinh.
  assert.equal(feedPond({ ...stocked, fedDay: 10 }, 10), null, 'vua tha (fedDay = hom nay) thi chua den ky an');
  assert.ok(feedPond({ ...stocked, fedDay: 9 }, 10), 'hom sau den ky an thi cho an duoc');
  assert.equal(feedPond({ ...stocked, fedDay: 9, scaredDay: 10 }, 10), null, 'sang sau khi hoang: cho an khong tinh');
  // 11d. Menu ban: gia + nguon dung bang; CA chi ban phan tren du tru 6.
  // IDEA-MERCHANT — them BI $14 (bi do, hat giong hiem chi mua o thuong nhan).
  assert.deepEqual(
    FARM_SELL_GOODS.map((g) => [g.key, g.price, g.source]),
    [['GAO', 4, 'stored'], ['RAU', 3, 'stored'], ['CU', 8, 'stored'], ['OT', 5, 'stored'], ['BI', 14, 'stored'], ['CA', 10, 'stored'], ['TRUNG', 4, 'pantry']],
    'menu ban sap: GAO $4 / RAU $3 / CU $8 / OT $5 / BI $14 / CA $10 / TRUNG $4',
  );
  assert.equal(CA_RESERVE_FOR_FEED, 6, 'du tru CA >= 6 truoc khi ban (P0.3 #5)');
  assert.equal(farmSellableCa(5), 0, 'CA duoi du tru thi khong ban con nao');
  assert.equal(farmSellableCa(20), 14, 'CA 20 thi ban duoc 14 (giu lai 6 cho ca an)');
  // 11e. Sim chinh sach hon hop (P4): thit ca ve kho CA ($10/thit), mon an
  // CA truoc (toi da 3 mon/ngay), thua moi ban, du tru CA 6. So voi A2
  // (ban song theo loai): hon hop phai giu duoc ca song (chet doi ~0 nho
  // CA doi dao) + nau duoc mon ca + thu nhap van trong nguong plan $150/ngay.
  const mixed = runFarmSim({ zombieP: 0.10, scareP: 0.10, fishSell: 'ca10', reserveCA: CA_RESERVE_FOR_FEED });
  const a2ref = runFarmSim({ zombieP: 0.10, scareP: 0.10 });
  console.log(`  sim P4 hon hop (CA $10, du tru 6): $${mixed.perDay.toFixed(1)}/ngay (ca ${mixed.fishHarvests} con -> ${mixed.fishMeat} thit, mon ${mixed.dishes}, chet doi ${mixed.fishDied})`);
  console.log(`  sim P4 hon hop breakdown: ruong $${mixed.revCrop.toFixed(0)} | trung $${mixed.revEgg.toFixed(0)} | ca $${mixed.revFish.toFixed(0)} - tai tha $${mixed.restock.toFixed(0)} | mon $${mixed.revDish.toFixed(0)} | ton kho $${mixed.invValue.toFixed(0)}`);
  console.log(`  sim P4 hon hop mon: ${JSON.stringify(mixed.dishByName)} | A2 doi chieu: $${a2ref.perDay.toFixed(1)}/ngay, chet doi ${a2ref.fishDied}`);
  assert.ok(mixed.fishMeat > 100, `ao farm 30 ngay phai cho >100 thit CA, thay ${mixed.fishMeat}`);
  assert.ok(mixed.fishDied <= 2, `du tru CA 6 + thit ve kho: ca chet doi phai <= 2 con/30 ngay, thay ${mixed.fishDied}`);
  assert.ok((mixed.dishByName['Canh chua cá đồng'] ?? 0) + (mixed.dishByName['Cá kho ớt hiểm'] ?? 0) >= 10,
    `hon hop phai nau duoc mon ca (>=10 mon ca/30 ngay), thay ${JSON.stringify(mixed.dishByName)}`);
  assert.ok(mixed.perDay >= 90 && mixed.perDay <= 150, `hon hop phai $90-150/ngay (duoi nguong plan $150), thay $${mixed.perDay.toFixed(1)}`);
  assert.ok(mixed.revFish - mixed.restock > 0, 'ca ban thua sau khi nau van loi (doanh thu > tai tha giong)');
}

// --- 15. P6: tab Nong trai + icon trang thai + so mon an P5 (chi kiem, KHONG doi so) ---
{
  // 15a. Trang thai de tab/icon dung (thuan): chin / can tuoi / trung cho thu /
  // ca lon / ca hoang — tinh tu cung ham game dung (isCropRipe/isFishReady/...).
  const f15 = makeFullFarm(10);
  f15.plots![0].plantedDay = 7; // LUA gieo ngay 7, farmDay 10 -> tuoi 3/3 = chin
  f15.plots![2].plantedDay = 9; // RAU gieo ngay 9, tuoi 1/2, chua tuoi hom nay
  f15.plots![2].wateredDay = 9;
  f15.coops![0].fedDay = 10; // ga duoc cho an ngay 10 (farmDay) -> sang ngay 11 de trung
  f15.ponds![0].stockedDay = 7; // RO tha ngay 7, farmDay 10 -> tuoi 3/3 = ca lon
  f15.ponds![1].fedDay = 9; // TRA cho an hom qua -> hom nay den ky an (tab hien DOI)
  assert.equal(isCropRipe(f15.plots![0], 10), true, 'LUA tuoi 3/3: chin (tab hien CHIN, icon vong vang)');
  assert.equal(cropStage(f15.plots![0], 10), 2, 'LUA chin: stage 2 (render case 62 ve vong vang)');
  assert.equal(isCropRipe(f15.plots![2], 10), false, 'RAU tuoi 1/2: chua chin');
  assert.equal(CROP_DEFS['RAU'].needsWater && f15.plots![2].wateredDay !== 10, true, 'RAU chua tuoi hom nay: tab hien CAN TUOI, icon giot nuoc nhap nhay');
  assert.equal(isFishReady(f15.ponds![0], 10), true, 'RO tuoi 3/3: ca lon (tab hien CA LON, ao co gon vang)');
  assert.equal(fishStage(f15.ponds![0], 10), 2, 'RO lon: stage 2');
  assert.equal(isFishFeedDue(f15.ponds![1], 10), true, 'TRA chua cho an hom nay: tab hien DOI');
  const dawn15 = advanceFarmDay(f15);
  assert.equal(dawn15.farm.coops![0].eggs, 6, 'ga duoc cho an hom qua: sang nay de 6 trung (tab + icon trung)');
  assert.ok(coopSummary(dawn15.farm.coops![0], 11).includes('6 trứng'), 'coopSummary hien 6 trung cho thu');
  assert.equal(isFishReady(dawn15.farm.ponds![0], 11), true, 'RO van lon sau binh minh (thu hoach duoc)');
  const scared15 = advanceFarmDay(f15, { scaredCells: [f15.ponds![0].cell] });
  assert.equal(scared15.farm.ponds![0].scaredDay, 11, 'ao bi hoang dem qua: scaredDay = hom nay (tab hien CON HOANG)');
  assert.equal(scared15.farm.ponds![0].stockedDay, 8, 'ao hoang: mat 1 ngay lon (stockedDay +1)');
  assert.equal(scared15.log.pondsScared, 1, 'log binh minh dem 1 ao hoang');
  // 15b. So belly/cool/calm 4 mon moi la P5 tu chon — CHI KIEM hop ly, KHONG doi:
  // nam trong khoang DISHES hien co (belly 15-100, hp 5-60, cool 0-70, calm 0-45),
  // hp dung thu tu plan (Canh chua 50 nhieu nhat farm). Doi so can user quyet.
  const dishByName = (n: string) => DISHES.find((d) => d.name === n)!;
  const mins = { belly: Math.min(...DISHES.map((d) => d.belly)), hp: Math.min(...DISHES.map((d) => d.hp)), cool: Math.min(...DISHES.map((d) => d.cool)), calm: Math.min(...DISHES.map((d) => d.calm)) };
  const maxs = { belly: Math.max(...DISHES.map((d) => d.belly)), hp: Math.max(...DISHES.map((d) => d.hp)), cool: Math.max(...DISHES.map((d) => d.cool)), calm: Math.max(...DISHES.map((d) => d.calm)) };
  for (const [name, belly, hp, cool, calm] of [
    ['Cơm gà', 65, 40, 0, 10], ['Canh rau', 40, 25, 20, 10],
    ['Canh chua cá đồng', 80, 50, 10, 15], ['Cơm trứng', 55, 35, 0, 5],
  ] as const) {
    const d = dishByName(name);
    assert.deepEqual([d.belly, d.hp, d.cool, d.calm], [belly, hp, cool, calm], `${name}: so P5 giu nguyen (belly/hp/cool/calm)`);
    assert.ok(d.belly >= mins.belly && d.belly <= maxs.belly, `${name}: belly trong khoang DISHES`);
    assert.ok(d.hp >= mins.hp && d.hp <= maxs.hp, `${name}: hp trong khoang DISHES`);
    assert.ok(d.cool >= mins.cool && d.cool <= maxs.cool, `${name}: cool trong khoang DISHES`);
    assert.ok(d.calm >= mins.calm && d.calm <= maxs.calm, `${name}: calm trong khoang DISHES`);
  }
  assert.equal(dishByName('Canh chua cá đồng').hp, 50, 'Canh chua ca dong +50 HP: nhieu nhat farm (plan 4.2)');
  // 15c. Tab NONG TRAI: ui.ts co kieu du lieu + nut tab + ham ve; game.ts xay
  // du lieu (folkFarmTab) + noi vao bang Dan; nut DAT CHO hien gia/khoa khi
  // thieu tien/go (farmCanAfford).
  assert.ok(uiSrc.includes('FolkFarmTabData'), 'ui.ts co kieu FolkFarmTabData (tab Nong trai)');
  assert.ok(uiSrc.includes('FolkFarmTabLine'), 'ui.ts co kieu FolkFarmTabLine (1 dong tab farm)');
  assert.ok(uiSrc.includes("'DÂN LÀNG'") && uiSrc.includes("'NÔNG TRẠI'"), 'ui.ts co 2 nut tab DAN LANG / NONG TRAI');
  assert.ok(uiSrc.includes('renderFarmTab'), 'ui.ts co ham ve tab Nong trai');
  assert.ok(uiSrc.includes('ĐẶT CHỖ — CÔNG TRÌNH FARM'), 'tab Nong trai co muc DAT CHO cong trinh farm');
  assert.ok(gameSrc.includes('folkFarmTab()'), 'game.ts co ham xay du lieu tab Nong trai');
  assert.ok(gameSrc.includes('farmTab: this.folkFarmTab()'), 'bang Dan noi farmTab vao FolkPanelData');
  assert.ok(gameSrc.includes('farmCanAfford'), 'game.ts co farmCanAfford (khoa nut DAT CHO khi thieu tien/go)');
  assert.ok(gameSrc.includes('Thiếu tiền/gỗ — cần $'), 'nut DAT CHO ghi ro thieu tien/go + so dang co');
  assert.ok(gameSrc.includes('CHÍN — gặt được'), 'tab Nong trai hien o chin');
  assert.ok(gameSrc.includes('CẦN TƯỚI'), 'tab Nong trai hien o can tuoi');
  assert.ok(gameSrc.includes('CÁ LỚN — thu hoạch được'), 'tab Nong trai hien ao ca lon');
  assert.ok(gameSrc.includes('CÒN HOẢNG'), 'tab Nong trai hien ao ca hoang');
  assert.ok(gameSrc.includes('ĐÓI, cho ăn đi'), 'tab Nong trai hien ao doi');
  assert.ok(gameSrc.includes('Quest farm tiếp theo'), 'tab Nong trai hien quest farm hien tai/tiep theo');
  // 15d. Icon trang thai trong game: o chin co vong vang (stage 2), o can tuoi
  // co giot nuoc nhap nhay ben trai (phan biet giot dac ben phai = da tuoi).
  assert.ok(gameSrc.includes('r.stage === 2'), 'render o ruong: stage 2 (chin) ve vong vang');
  assert.ok(gameSrc.includes('plot.x - 30, plot.y - 52'), 'render o ruong: giot nuoc can tuoi o ben trai');
  assert.ok(gameSrc.includes('o CHIN (stage 2) them vong vang'), 'ghi chu icon o chin trong render');
  // 15e. Man test (F9): them bep nau + 5 icon trang thai + o lua chin (135 -> 141 muc).
  for (const id of ['farm_bep_nau', 'farm_icon_trung', 'farm_icon_bao_dong', 'farm_icon_cam', 'farm_icon_khoi', 'farm_lua_chin']) {
    assert.ok(testSrc.includes(`'${id}'`), `man test co muc ${id}`);
  }
  assert.ok(testSrc.includes('bakeBepNau'), 'man test dung bakeBepNau that (khong ve tay lai)');

  // 15f. Hoi quy kind 62 (P6 probe: crash render dem): case 62 chi ve o ruong
  // (ref co .plot), bep lua dem phai o kind khac — 98 — ca cho push lan map ve.
  // De chung kind la throw .crop moi khung dem -> loop chet (rAF o cuoi loop).
  assert.ok(gameSrc.includes('case 62:') && gameSrc.includes('const plot = r.plot;'), 'case 62 ve o ruong (ref.plot)');
  assert.ok(gameSrc.includes('this.depthQueue.push(firesidePos.y, 98, firesidePos)'), 'bep lua dem push kind 98, khong phai 62');
  assert.ok(!gameSrc.includes('this.depthQueue.push(firesidePos.y, 62,'), 'khong con push bep lua kind 62');
  const plazaSrc = fs.readFileSync(new URL('../src/plaza_figures.ts', import.meta.url), 'utf8');
  assert.ok(plazaSrc.includes('98: plain(VP.drawFiresideFolk)'), 'map ve co 98 -> drawFiresideFolk');
  assert.ok(!plazaSrc.includes('62: plain(VP.drawFiresideFolk)'), 'map ve khong con 62 -> drawFiresideFolk');

  // 15g. Hoi quy uu tien E (P6 probe: E o sap mua do an sang $4 thay vi mo
  // menu sap; E o bep/plot doi luc bi mo/fig/be nuot): 4 handler farm phai
  // chay TRUOC tryDeltaInteract o tryContextInteract, khong con o
  // tryVillageInteract (chi goi 1 noi).
  {
    const ctxIdx = gameSrc.indexOf('private tryContextInteract()');
    // Cua so 3200 (truoc 2000): ham dai ra vi them handler cau (bridge +
    // pierFish) + chuyen bep lua o giua — thu tu plot->...->village van giu.
    const ctx = gameSrc.slice(ctxIdx, ctxIdx + 3200);
    const order = ['tryFarmPlotInteract()', 'tryFarmPondInteract()', 'tryFarmKitchenInteract()', 'tryFarmStallSell()', 'tryDeltaInteract()', 'tryVillageInteract()'];
    const pos = order.map((s) => ctx.indexOf(s));
    assert.ok(pos.every((p) => p >= 0), 'tryContextInteract co du 4 handler farm + delta + village');
    assert.ok(pos.every((p, i) => i === 0 || p > pos[i - 1]), 'thu tu E: plot -> ao -> bep -> sap -> delta -> village');
    const vilIdx = gameSrc.indexOf('private tryVillageInteract()');
    const vil = gameSrc.slice(vilIdx, vilIdx + 2500);
    for (const s of ['tryFarmPlotInteract()', 'tryFarmPondInteract()', 'tryFarmKitchenInteract()', 'tryFarmStallSell()']) {
      assert.ok(!vil.includes(s), `tryVillageInteract khong goi lai ${s}`);
    }
  }
}

console.log('farm OK');

// --- 14. P5: nau an + quest N0-N9 + ban mon an ---
{
  // 14a. DISHES: 54 mon cu + 4 mon farm moi O CUOI (khong cuop uu tien bep lua tu dong).
  assert.equal(DISHES.length, 58, 'DISHES phai co 58 mon (54 cu + 4 farm moi)');
  assert.deepEqual(
    DISHES.slice(-4).map((d) => d.name),
    ['Cơm gà', 'Canh rau', 'Canh chua cá đồng', 'Cơm trứng'],
    '4 mon farm moi nam O CUOI DISHES',
  );
  const dishByName2 = (n: string) => DISHES.find((d) => d.name === n)!;
  assert.deepEqual(dishByName2('Cơm gà').use, { GAO: 1, THIT_GA: 1 }, 'Com ga DISHES: 1 GAO + 1 THIT_GA');
  assert.equal(dishByName2('Cơm gà').hp, 40, 'Com ga +40 HP (plan 4.2)');
  assert.deepEqual(dishByName2('Canh rau').use, { RAU: 2 }, 'Canh rau DISHES: 2 RAU');
  assert.equal(dishByName2('Canh rau').hp, 25, 'Canh rau +25 HP');
  assert.deepEqual(dishByName2('Canh chua cá đồng').use, { CA: 1, RAU: 1 }, 'Canh chua ca dong DISHES: 1 CA + 1 RAU');
  assert.equal(dishByName2('Canh chua cá đồng').hp, 50, 'Canh chua ca dong +50 HP (nhieu nhat farm)');
  assert.deepEqual(dishByName2('Cơm trứng').use, { GAO: 1, TRUNG: 2 }, 'Com trung DISHES: 1 GAO + 2 TRUNG');
  assert.equal(dishByName2('Cơm trứng').hp, 35, 'Com trung +35 HP');
  assert.equal(DISHES.filter((d) => d.name === 'Cá kho ớt hiểm').length, 1, 'Ca kho ot hiem chi co 1 dong (mon cu, khong them trung)');
  assert.equal(DISHES.filter((d) => d.name === 'Cá kho nghệ').length, 1, 'Ca kho nghe chi co 1 dong (mon cu, khong them trung)');
  // 14b. dishBuffFor: Com ga +10% dmg, Com trung +20% Hon, Canh rau/Canh chua khang so 30%.
  assert.deepEqual(dishBuffFor(dishByName2('Cơm gà'))!.effects, { damageMult: 1.1 }, 'Com ga buff +10% dmg (P5 sua dishBuffFor)');
  assert.deepEqual(dishBuffFor(dishByName2('Cơm trứng'))!.effects, { honMult: 1.2 }, 'Com trung buff +20% Hon (P5 sua dishBuffFor)');
  assert.deepEqual(dishBuffFor(dishByName2('Canh rau'))!.effects, { fearMult: 0.7 }, 'Canh rau khang so 30% (nhu moi mon Canh)');
  assert.deepEqual(dishBuffFor(dishByName2('Canh chua cá đồng'))!.effects, { fearMult: 0.7 }, 'Canh chua ca dong khang so 30%');
  assert.deepEqual(dishBuffFor(dishByName2('Cá kho ớt hiểm'))!.effects, { damageMult: 1.1 }, 'Ca kho ot hiem +10% dmg (tien to Ca kho co san)');
  assert.equal(INGREDIENT_LABELS['THIT_GA'], 'thịt gà', 'nhan THIT_GA trong INGREDIENT_LABELS');
  // 14c. THIT_GA noi vao game.ts: literal pantry + ingredientHave + takeIngredients.
  assert.ok(gameSrc.includes('private pantry = { CA: 0, GAO: 0, TRUNG: 0, RAU: 0, THIT_GA: 0 }'), 'pantry literal co THIT_GA');
  assert.ok(gameSrc.includes('THIT_GA: k.THIT_GA'), 'ingredientHave doc THIT_GA');
  assert.ok(gameSrc.includes("'CA' | 'GAO' | 'TRUNG' | 'RAU' | 'THIT_GA'"), 'takeIngredients tru THIT_GA tu pantry');
  // Luong lam thit -> nau: 1 ga -> 2 THIT_GA (kho lang) + 1 GAO -> du nau Com ga.
  const fButcher = { unlocks: [], plots: [], coops: [{ kind: 'GA', x: 0, y: 0, cell: 10, count: 2, fedDay: -1, meals: 0, eggs: 0, hp: 30 } as FarmCoop], ponds: [], kitchen: null, recipes: [], farmDay: 0 } as FarmSaveData;
  const butchered = butcherChicken(fButcher)!;
  assert.equal(butchered.meat, 2, 'lam thit 1 ga -> 2 THIT_GA');
  const storedThit = butchered.meat;
  const pantryGao = 1;
  const comGa = FARM_DISH_DEFS.find((d) => d.name === 'Cơm gà')!;
  assert.ok(storedThit >= (comGa.use['THIT_GA'] ?? 0) && pantryGao >= (comGa.use['GAO'] ?? 0), 'lam thit xong du nguyen lieu nau Com ga (2 THIT_GA kho + 1 GAO bep)');
  // 14d. Chuoi quest N0-N9: dung 10 buoc, dung kind/goal/dem mo.
  assert.deepEqual(FARM_QUEST_DEFS.map((d) => d.id), ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'], 'chuoi farm co dung 10 buoc N0-N9 theo thu tu');
  assert.deepEqual(FARM_QUEST_DEFS.map((d) => d.kind), ['SOW', 'HARVEST', 'FEED', 'STOCK', 'COOK', 'FEED', 'USE', 'STOCK', 'STOCK', 'PLACE'], 'kind quest N0-N9 (4 loai moi SOW/FEED/COOK/STOCK + tai dung HARVEST/USE/PLACE)');
  assert.deepEqual(FARM_QUEST_DEFS.map((d) => d.goal), [1, 1, 1, 1, 1, 5, 1, 1, 2, 4], 'goal N0-N9 (N5 5 bua, N8 2 muc tieu, N9 4 dieu kien)');
  assert.deepEqual(FARM_QUEST_DEFS.map((d) => d.minNight), [0, 1, 2, 2, 3, 4, 5, 5, 7, 1], 'dem mo N0-N9 (N0 ngay 1, N8 dem 7)');
  assert.equal(FARM_QUEST_DEFS.find((d) => d.id === 'N9')!.rewardCharm, true, 'N9 thuong 1 bua hiem (nhu U10)');
  assert.equal(nextFarmId([]), 'N0', 'chua lam gi: buoc tiep la N0');
  assert.equal(nextFarmId(['N0', 'N1', 'N2']), 'N3', 'xong N0-N2: buoc tiep la N3');
  assert.equal(nextFarmId(['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9']), null, 'xong het: khong con buoc farm');
  const n5 = FARM_QUEST_DEFS.find((d) => d.id === 'N5')!;
  assert.equal(farmQuestReady(n5, 4, 79), false, 'N5 can $80 mua nghe: $79 chua giao duoc');
  assert.equal(farmQuestReady(n5, 4, 80), true, 'N5: du $80 thi giao duoc');
  assert.equal(farmQuestReady(n5, 3, 200), false, 'N5: dem 3 chua giao duoc (can dem >= 4)');
  // 14e. Gate mo ngay khi nhan quest (truyen unlocks da mo = da xong + dang lam):
  // N2 dang lam -> chuong ga mo; N5 dang lam -> chuong trau mo; N6 dang lam -> chuong vit mo.
  assert.equal(coopUnlocked('GA', ['N2']), true, 'N2 mo: chuong ga mo');
  assert.equal(coopUnlocked('GA', ['N1']), false, 'chua co N2: chuong ga khoa');
  assert.equal(coopUnlocked('VIT', ['N6']), true, 'N6 mo: chuong vit mo');
  assert.equal(coopUnlocked('TRAU', ['N5']), true, 'N5 mo: chuong trau mo');
  assert.equal(coopUnlockQuest('GA'), 'N2', 'khoa chuong ga ghi N2');
  assert.equal(coopUnlockQuest('VIT'), 'N6', 'khoa chuong vit ghi N6');
  assert.equal(coopUnlockQuest('TRAU'), 'N5', 'khoa chuong trau ghi N5');
  assert.equal(farmDishUnlockQuest('Canh rau'), 'N4', 'khoa Canh rau ghi N4');
  assert.equal(farmDishUnlockQuest('Canh chua cá đồng'), 'N8', 'khoa Canh chua ca dong ghi N8');
  assert.equal(farmDishUnlockQuest('Cơm gà'), 'N9', 'khoa Com ga ghi N9 (mon mo cuoi)');
  // 14f. N9: 4 dieu kien trang thai (4 o + 2 chuong + 2 ao + nau du 5 mon).
  assert.equal(FARM_N9_GOAL, 4, 'N9 goal = 4 dieu kien');
  const full = makeFullFarm(0);
  assert.equal(farmN9Progress(full), 4, 'farm du: N9 du 4/4 dieu kien');
  assert.equal(farmN9Progress({ ...full, plots: full.plots!.slice(0, 3) }), 3, 'chi 3 o ruong: N9 3/4');
  assert.equal(farmN9Progress({ ...full, cooked: ['Canh rau', 'Cơm trứng'] }), 3, 'moi nau 2 mon: N9 3/4');
  assert.equal(farmN9Progress(defaultFarmSave()), 0, 'farm trong: N9 0/4');
  // 14g. Nau de ban: toi da 3 mon/ngay, dem theo farmDay.
  {
    let f = defaultFarmSave();
    assert.equal(canCookDishToSell(f, 10), true, 'chua nau mon nao ngay 10: nau de ban duoc');
    f = recordCookedDishToSell(f, 10);
    f = recordCookedDishToSell(f, 10);
    f = recordCookedDishToSell(f, 10);
    assert.equal(dishesCookedToSellToday(f, 10), 3, 'nau 3 mon ngay 10: dem = 3');
    assert.equal(canCookDishToSell(f, 10), false, 'du 3 mon ngay 10: khong nau de ban them duoc');
    assert.equal(canCookDishToSell(f, 11), true, 'sang ngay 11: dem ve 0, nau de ban lai duoc');
    const afterDawn = advanceFarmDay(f);
    assert.equal(afterDawn.farm.dishSellDay, 10, 'advanceFarmDay giu lai dem nau de ban hom qua');
    assert.deepEqual(afterDawn.farm.cooked, f.cooked, 'advanceFarmDay giu lai danh sach mon da nau');
  }
  // 14h. Mon nau de ban: 6 id kho rieng, khong dung id nguyen lieu.
  assert.equal(new Set(Object.values(FARM_DISH_STORED_ID)).size, 6, '6 mon co 6 id kho rieng');
  assert.ok(Object.values(FARM_DISH_STORED_ID).every((id) => id.startsWith('MON_')), 'id mon nau bat dau MON_');
  assert.ok(!Object.values(FARM_DISH_STORED_ID).some((id) => ['CA', 'GAO', 'TRUNG', 'RAU', 'CU', 'OT', 'THIT_GA'].includes(id)), 'id mon nau khong dung id nguyen lieu');
  assert.deepEqual(
    FARM_DISH_DEFS.map((d) => d.sellPrice),
    [40, 30, 30, 15, 30, 25],
    'gia ban mon theo plan 4.2 (Canh chua $40, Com trung $30, Ca kho $30, Canh rau $15, Ca kho nghe $30, Com ga $25)',
  );
  // 14i. Kho lang bat buoc (plan 9.1a P0.3b): KHO $60 + 10 go, can lang cap 3.
  assert.deepEqual([PERSISTENT_BUILD_COSTS['KHO'].cash, PERSISTENT_BUILD_COSTS['KHO'].wood], [60, 10], 'Kho lang $60 + 10 go');
  assert.equal(STRUCTURE_MIN_LEVEL['KHO'], 3, 'Kho lang can lang cap 3');
  // 14j. Bep nau + §3.8: game.ts co handler bep + mo ta ao/lu day du so lieu.
  assert.ok(gameSrc.includes('tryFarmKitchenInteract'), 'game.ts co handler E bep nau');
  assert.ok(gameSrc.includes('openFarmKitchenMenu'), 'game.ts co menu bep nau');
  assert.ok(gameSrc.includes('cookFarmDish'), 'game.ts co ham nau mon farm');
  assert.ok(gameSrc.includes("lóc ao: 6 ngày → 2 thịt/con"), 'mo ta ao ghi ro loc ao 6 ngay -> 2 thit/con');
  assert.ok(gameSrc.includes("lóc lu: 3 ngày → $25/con"), 'mo ta lu ghi ro loc lu 3 ngay -> $25/con');
  assert.ok(gameSrc.includes('rô lu: 2 đêm → nướng +25 bụng hoặc bán $25/con'), 'mo ta lu ghi ro ro lu 2 dem -> nuong +25 bung hoac ban $25');
  assert.ok(gameSrc.includes('mưa lớn cá nhảy ra ngoài'), 'mo ta lu ghi ro mua lon ca nhay ra ngoai');
}
