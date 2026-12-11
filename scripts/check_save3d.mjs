// S8 save registry (refactor): mỗi feature đăng ký fragment save của
// nó; saveGame chỉ assemble, loadZone chỉ restore qua registry.
// 50 module fragment + 1 core fragment trong main3d (state/deep/med3d/
// inventory/vị trí/tầng). Thứ tự đăng ký = thứ tự restore cũ trong
// loadZone; zombieMeta riêng phase 'pre-spawn' (phải có trước khi
// loadZone spawn zombie). Registry là LIST có thứ tự (array), không
// phải Map — như clock3d.ts ở S7.
// Runtime test qua esbuild bundle (pattern check_clock3d.mjs) +
// static wiring asserts trên main3d.ts (saveGame chỉ assemble,
// loadZone không còn đọc field restore.* inline).
// Fail-on-old: FAILS on master ad01e26 (no save3d.ts).
// Run: node scripts/check_save3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// sliceBetween: cắt từ marker bắt đầu tới marker kết thúc (hàm kế
// tiếp) — miễn nhiễm với độ dài hàm như cửa sổ slice(i, i+N) cũ.
const sliceBetween = (src, from, to) => {
  const s = src.indexOf(from);
  if (s < 0) return '';
  const e = src.indexOf(to, s + from.length);
  return e < 0 ? src.slice(s) : src.slice(s, e);
};

const out = join(tmpdir(), 'check-save3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-save3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  assembleSave, registerSaveFragment, restoreSave, saveFragmentIds, saveFragmentKeys,
  registerGeneratorSave, registerPowerSave, registerBarricadeSave, registerWallSave, registerSearchedFurnSave,
  registerLootSave, registerWorldFlagsSave, registerNpcBarterSave, registerFarmSave,
  registerTrapSave, registerVehicleSave, registerCookingSave, registerRadioSave,
  registerTraderSave, registerQuestSave, registerEscapeSave, registerSleepSave,
  registerSiegeSave, registerClothingSave, registerSupplyDropSave, registerPillar2Save,
  registerAnimalSave, registerDogSave, registerCatSave, registerRainBarrelSave, registerZombiePopSave,
  registerSheetRopeSave, registerColdSave, registerFuelSave, registerSurvivorSave, registerExerciseSave, registerFireSave, registerTreeFireSave, registerSkillBooksSave, registerMarketSave, registerBlackMarketSave, registerPreserveSave, registerCarPartsSave, registerChickenSave, registerHerbalSave, registerMapMarkSave, registerTraps2Save, registerHotbarSave, registerInvpolishSave, registerCraftfilterSave, registerPlaytimeSave, registerAppearanceSave, registerOnboardSave, registerPanicSave, registerReloadSave, registerMoodStatsSave, registerCaloriesSave,
  newMapMark3D,
  deserializeNpcBarter3D, newCampfire3D, newDog3D, newCat3D, newChicken3D, newCoop3D, newRainBarrel3D, initZombiePop, newDryingRack3D, newSpikePit3D, newElectricFence3D,
  freshRadio3d, freshTrader3d, freshRadioQuest3d, freshEscape3d, freshSleepSave3D,
  freshSiege3d, freshClothing, freshSurvivor3d, freshSkillBooks3d, freshMarket3d, freshBlackMarket3d, } = m;

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1) register all module fragments in main3d order -------------------
registerZombiePopSave();
registerBarricadeSave();
registerSearchedFurnSave();
registerLootSave();
registerWallSave();
registerGeneratorSave();
registerPowerSave();
registerWorldFlagsSave();
registerNpcBarterSave();
registerFarmSave();
registerTrapSave();
registerVehicleSave();
registerCookingSave();
registerRadioSave();
registerTraderSave();
registerQuestSave();
registerEscapeSave();
registerSleepSave();
registerSiegeSave();
registerClothingSave();
registerSupplyDropSave();
registerPillar2Save();
registerAnimalSave();
registerDogSave();
registerCatSave();
registerChickenSave();
registerRainBarrelSave();
registerSheetRopeSave();
registerColdSave();
registerFuelSave();
registerSurvivorSave();
registerExerciseSave();
registerFireSave();
registerTreeFireSave();
registerSkillBooksSave();
registerMarketSave();
registerBlackMarketSave();
registerPreserveSave();
registerCarPartsSave();
registerHerbalSave();
registerMapMarkSave();
registerTraps2Save();
registerHotbarSave();
registerInvpolishSave();
registerCraftfilterSave();
registerPlaytimeSave();
registerAppearanceSave();
registerOnboardSave();
registerPanicSave();
registerReloadSave();
registerMoodStatsSave();
registerCaloriesSave();
const EXPECTED_IDS = ['zombieMeta', 'barricades', 'searchedFurn', 'loot', 'walls', 'generators', 'powerGrid',
  'worldFlags', 'npcBarter', 'farm', 'traps', 'vehicles', 'cooking', 'radio', 'trader',
  'radioQuest', 'escape', 'sleep', 'siege', 'clothing', 'supplyDrops', 'corpses', 'alarms',
  'animals', 'dogs', 'cats', 'chickens', 'rainBarrels', 'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise', 'houseFires', 'treeFires', 'skillbooks', 'market', 'blackmarket', 'preserve', 'carParts', 'herbal', 'mapmarks', 'traps2', 'hotbar', 'invpolish', 'craftfilter', 'playtime', 'appearance', 'onboard', 'panic', 'reload', 'moodstats', 'calories'];
assert(eq(saveFragmentIds(), EXPECTED_IDS),
  `fragment order wrong: got ${JSON.stringify(saveFragmentIds())}`);
const EXPECTED_KEYS = ['zombieMeta', 'barricades', 'searchedFurn', 'lootedContainers', 'containerLoot',
  'walls', 'generators', 'powerGrid', 'lootedBunkers', 'recruitedNpcs', 'npcBarter', 'repRescueAt', 'plots', 'farmLastDay',
  'traps', 'vehicles', 'cookingCampfires', 'cookingSpoil', 'cookingTainted', 'radio', 'trader',
  'radioQuest', 'escape', 'sleep', 'siege', 'clothing', 'supplyDrops', 'corpses', 'alarms',
  'animals', 'animalCarcasses', 'dogs', 'cats', 'chickens', 'coops', 'rainBarrels', 'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise', 'houseFires', 'treeFires', 'skillbooks', 'market', 'blackmarket', 'dryingRacks', 'carPartConds', 'remediesCrafted', 'mapMarks', 'spikePits', 'electricFences', 'nextTrap2Id', 'hotbar', 'favorites', 'favRecipes', 'playtimeSec', 'appearance', 'hintsShown', 'panic', 'gunMags', 'moodstats', 'calories'];
assert(eq(saveFragmentKeys(), EXPECTED_KEYS),
  `fragment keys wrong: got ${JSON.stringify(saveFragmentKeys())}`);

// --- 2) duplicate id / key must throw (after real registration) ---------
{
  let threw = false;
  try { registerSaveFragment({ id: 'loot', keys: ['__probe__'], phase: 'main', save: () => ({}), restore: () => {} }); } catch { threw = true; }
  assert(threw, 'duplicate fragment id must throw');
  threw = false;
  try { registerSaveFragment({ id: '__probe__', keys: ['traps'], phase: 'main', save: () => ({}), restore: () => {} }); } catch { threw = true; }
  assert(threw, 'duplicate fragment key must throw');
  assert(eq(saveFragmentIds(), EXPECTED_IDS) && eq(saveFragmentKeys(), EXPECTED_KEYS),
    'failed registrations must not pollute the registry');
}

// --- helpers: mock ctx + hosts -------------------------------------------
// Mỗi setter ghi lại tên host vào touched (để assert phase), giá trị
// vào state (để assert round-trip).
const mkState = () => {
  const st = {
    touched: new Set(),
    generators: [{ x: 10, z: 20, fuel: 42, zone: 'hoang-cau' }],
    powerGrid: { 'hoang-cau': 12, 'pho-co': 9 },
    walls: [{ x: 1, z: 2, yaw: 0.5, zone: 'hoang-cau' }],
    barricades: [{ zone: 'hoang-cau', bIdx: 3, doorPlanks: 2, doorPlankHp: 50, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false }],
    searched: ['1:2'],
    lootedDays: new Map([['hoang-cau:1:2', 5]]),
    lootCache: new Map([['hoang-cau:1:2', [{ id: 'bread', qty: 2 }]]]),
    bunkers: [{ looted: true }, { looted: false }],
    npcs: [{ recruited: true }, { recruited: false }],
    barter: deserializeNpcBarter3D(undefined, 2, () => 0.5),
    repRescueAt: 4320,
    plots: [{ x: 5, z: 6, crop: 'potato', progress: 0.5, water: 80, dryDays: 0, dead: false }],
    farmLastDay: 7,
    traps: [{ id: 3, x: 1, z: 1, kind: 'snare', bait: null, placedDay: 2, lastDay: 2, zone: 'hoang-cau' }],
    nextTrapId: 0, trapLastDay: 0,
    vehicles: null,
    campfires: [newCampfire3D(1, 2, 5, 100, 'hoang-cau')],
    spoil: { bread: 3 },
    tainted: { stew: { n: 1, stage: 'stale' } },
    radio: freshRadio3d(), trader: freshTrader3d(), quest: freshRadioQuest3d(),
    escape: freshEscape3d(), sleep: freshSleepSave3D(), siege: freshSiege3d(),
    clothing: freshClothing(),
    crates: [{ id: 2, x: 1, z: 1, zone: 'hoang-cau', day: 3, area: 'Đường X', loot: [{ id: 'bread', qty: 1 }], opened: false }],
    nextSupplyDropId: 0,
    corpses: [{ id: 2, zone: 'hoang-cau', x: 1, z: 1, dayDied: 9, role: 'civilian', loot: [{ id: 'bread', qty: 1 }] }],
    nextCorpseId: 0,
    alarms: [{ zone: 'hoang-cau', bIdx: 1, ringingUntilAbsMin: 99999, silenced: false, lastPullAbsMin: 0 }],
    animals: [{ x: 1, z: 1, kind: 'rabbit', zone: 'hoang-cau', alive: true }],
    carcasses: [{ x: 2, z: 2, kind: 'rabbit', zone: 'hoang-cau' }],
    dogs: [Object.assign(newDog3D(5, 1, 1, 'hoang-cau', () => 0.5), { tamed: true, feeds: 2, bag: [{ id: 'meat', qty: 1 }] })],
    nextDogId: 0,
    cats: [Object.assign(newCat3D(7, 1, 1, 'hoang-cau', () => 0.5), { tamed: true, feeds: 0, hunger: 80, hp: 15 })],
    nextCatId: 0,
    chickens: [Object.assign(newChicken3D(11, 1, 1, 'hoang-cau', () => 0.5), { tamed: true, hunger: 80, hp: 8, sex: 'hen', ageDays: 120 })],
    nextChickenId: 0,
    coops: [Object.assign(newCoop3D(1, 2, 1, 'hoang-cau'), { feedKg: 4, water: 60, cleanliness: 80, eggs: 2 })],
    nextCoopId: 0,
    barrels: [Object.assign(newRainBarrel3D(1, 2, 'hoang-cau'), { water: 50 })],
    sheetRopes: [{ zone: 'hoang-cau', bIdx: 7, floor: 2, count: 2 }],
    cold: { exposure: 40, stage: 'cold', stageStartMin: 500, sickHours: 3, coughSuppressUntilMin: 0 },
    exercise: { soreUntilMin: 5000, sessionsDay: 3, sessionsToday: 2 },
    fuelStations: { 'hoang-cau': [29, 40] },
    survivor: Object.assign(freshSurvivor3d(), { lastSlotKey: 51, heardDay: 5, staticWarnedDay: 4, meetupDay: 5, meetupSpotIdx: 2, wantId: 'battery', wantQty: 2, offer: [{ id: 'shells', qty: 2 }], meetupAnnounced: true }),
    houseFires: [{ zone: 'hoang-cau', bIdx: 3, stage: 'burning', intensity: 70, fullHours: 2, floors: 1, startedDay: 9, startedAbsMin: 14000 }],
    treeFires: [{ zone: 'hoang-cau', x: 20, z: 0, hoursLeft: 2, startedDay: 9, startedAbsMin: 14000 }],
    skillbooks: { progress: { book_melee_1: 60 }, read: ['book_aiming_2'] },
    market: Object.assign(freshMarket3d(), { weekKey: 0, stock: [{ id: 'bread', qty: 2 }, { id: 'coffee', qty: 3 }], questDoneWeek: -1 }),
    blackmarket: Object.assign(freshBlackMarket3d(), { nightKey: 2, stock: [{ id: 'ammo9', qty: 10 }, { id: 'fuel', qty: 1 }], shakedownNight: 2 }),
    dryingRacks: [Object.assign(newDryingRack3D(1, 2, 'hoang-cau'), { slots: [{ foodId: 'cabbage', progress: 100 }] })],
    carPartConds: { car_tire: [90, 75], spark_plug: [60] },
    remediesCrafted: 7,
    mapMarks: [newMapMark3D(1, 10, 20, 'hoang-cau', 'Nhà A', 'home')],
    nextMarkId: 0,
    spikePits: [Object.assign(newSpikePit3D(1, 1, 2, 'hoang-cau'), { cond: 60 })],
    electricFences: [Object.assign(newElectricFence3D(2, 3, 4, 'hoang-cau'), { zaps: 7 })],
    nextTrap2Id: 3,
    hotbar: ['katana', null, 'water_bottle', null, 'bandage'],
    favorites: ['katana', 'ammo9'],
    favRecipes: ['molotov'],
    playtimeSec: 5400,
    appearance: { skin: 0xc68e5e, hair: 0x6b4423, shirt: 0xa83232, pants: 0x2e4a6b },
    hintsShown: ['vehicle', 'craft'],
    panic: { panic: 42, betaUntilAbsMin: 15000 },
    gunMags: { pistol: { ammo: 7, jammed: true, condition: 55 } },
    moodstats: { unhappy: 30, boredom: 40, stress: 50 },
    calories: { weightKg: 82.5, calEatenToday: 1500, calBurnedToday: 800, dayCounted: 10 },
    zombiePop: initZombiePop('normal'),    zombiePopSet: null,
  };
  const touch = (k) => st.touched.add(k);
  const ctx = {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 10 * 1440 + 720,
    generators: { store: () => st.generators, setStore: (s) => { touch('generators'); st.generators = s; }, live: () => [{ x: 10, z: 20, fuel: 42 }] },
    power: { grid: () => st.powerGrid, setGrid: (g) => { touch('powerGrid'); st.powerGrid = g; } },
    walls: { store: () => st.walls, setStore: (s) => { touch('walls'); st.walls = s; }, live: () => [{ x: 1, z: 2, yaw: 0.5 }] },
    barricades: { store: () => st.barricades, setStore: (s) => { touch('barricades'); st.barricades = s; }, live: () => [{ bIdx: 3, doorPlanks: 2, doorPlankHp: 50, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false }] },
    searchedFurn: { all: () => [...st.searched], add: (k) => { touch('searchedFurn'); st.searched.push(k); } },
    loot: { lootedDays: () => st.lootedDays, setLootedDays: (mm) => { touch('loot'); st.lootedDays = mm; }, lootCache: () => st.lootCache, setLootCache: (mm) => { touch('loot'); st.lootCache = mm; } },
    worldFlags: { bunkers: () => st.bunkers, npcs: () => st.npcs },
    npcBarter: { states: () => st.barter, setStates: (s) => { touch('npcBarter'); st.barter = s; }, npcCount: () => st.npcs.length, rescueAt: () => st.repRescueAt, setRescueAt: (v) => { touch('npcBarter'); st.repRescueAt = v; } },
    farm: { plots: () => st.plots, setPlots: (p) => { touch('farm'); st.plots = p; }, farmLastDay: () => st.farmLastDay, setFarmLastDay: (n) => { touch('farm'); st.farmLastDay = n; }, refreshPlots: () => {} },
    traps: { traps: () => st.traps, setTraps: (t) => { touch('traps'); st.traps = t; }, setNextTrapId: (n) => { touch('traps'); st.nextTrapId = n; }, setTrapLastDay: (n) => { touch('traps'); st.trapLastDay = n; } },
    vehicles: { serialize: () => [{ body: 80, engine: 70, battery: 90, tires: 60, hasKey: true, hotwired: false, fuel: 30, trunk: [] }], applySave: (s) => { touch('vehicles'); st.vehicles = s; } },
    cooking: { campfires: () => st.campfires, addCampfire: (f) => { touch('cooking'); st.campfires.push(f); }, spoil: () => st.spoil, setSpoil: (mm) => { touch('cooking'); st.spoil = mm; }, tainted: () => st.tainted, setTainted: (mm) => { touch('cooking'); st.tainted = mm; }, inventoryIds: () => ['bread'], ownedDishQty: (id) => (id === 'stew' ? 1 : 0) },
    radio: { state: () => st.radio, setState: (s) => { touch('radio'); st.radio = s; } },
    trader: { state: () => st.trader, setState: (s) => { touch('trader'); st.trader = s; } },
    quest: { state: () => st.quest, setState: (s) => { touch('quest'); st.quest = s; } },
    escape: { state: () => st.escape, setState: (s) => { touch('escape'); st.escape = s; } },
    sleep: { state: () => st.sleep, setState: (s) => { touch('sleep'); st.sleep = s; } },
    siege: { state: () => st.siege, setState: (s) => { touch('siege'); st.siege = s; } },
    clothing: { worn: () => st.clothing, setWorn: (w) => { touch('clothing'); st.clothing = w; }, refreshClothing: () => {} },
    supplyDrops: { crates: () => st.crates, setCrates: (c) => { touch('supplyDrops'); st.crates = c; }, setNextSupplyDropId: (n) => { touch('supplyDrops'); st.nextSupplyDropId = n; } },
    corpses: { corpses: () => st.corpses, setCorpses: (c) => { touch('corpses'); st.corpses = c; }, setNextCorpseId: (n) => { touch('corpses'); st.nextCorpseId = n; } },
    alarms: { alarms: () => st.alarms, setAlarms: (a) => { touch('alarms'); st.alarms = a; } },
    animals: { animals: () => st.animals, setAnimals: (a) => { touch('animals'); st.animals = a; }, liveAnimals: () => [{ x: 1, z: 1, tx: 1, tz: 1, kind: 'rabbit', zone: 'hoang-cau', alive: true }], carcasses: () => st.carcasses, setCarcasses: (c) => { touch('animals'); st.carcasses = c; }, liveCarcasses: () => [{ x: 2, z: 2, kind: 'rabbit', zone: 'hoang-cau' }] },
    dogs: { dogs: () => st.dogs, setDogs: (d) => { touch('dogs'); st.dogs = d; }, setNextDogId: (n) => { touch('dogs'); st.nextDogId = n; }, knownItem: () => true },
    cats: { cats: () => st.cats, setCats: (c) => { touch('cats'); st.cats = c; }, setNextCatId: (n) => { touch('cats'); st.nextCatId = n; } },
    chickens: { chickens: () => st.chickens, setChickens: (c) => { touch('chickens'); st.chickens = c; }, setNextChickenId: (n) => { touch('chickens'); st.nextChickenId = n; }, coops: () => st.coops, setCoops: (c) => { touch('chickens'); st.coops = c; }, setNextCoopId: (n) => { touch('chickens'); st.nextCoopId = n; } },
    rainBarrels: { barrels: () => st.barrels, setBarrels: (b) => { touch('rainBarrels'); st.barrels = b; } },
    sheetRopes: { ropes: () => st.sheetRopes, setRopes: (r) => { touch('sheetRopes'); st.sheetRopes = r; } },
    cold: { cold: () => st.cold, setCold: (s) => { touch('cold'); st.cold = s; } },
    fuelStations: { tanks: () => st.fuelStations, setTanks: (t) => { touch('fuelStations'); st.fuelStations = t; } },
    survivor: { state: () => st.survivor, setState: (s) => { touch('survivor'); st.survivor = s; } },
    exercise: { exercise: () => st.exercise, setExercise: (s) => { touch('exercise'); st.exercise = s; } },
    fires: { fires: () => st.houseFires, setFires: (f) => { touch('houseFires'); st.houseFires = f; } },
    treeFires: { fires: () => st.treeFires, setFires: (f) => { touch('treeFires'); st.treeFires = f; } },
    skillbooks: { skillbooks: () => st.skillbooks, setSkillBooks: (s) => { touch('skillbooks'); st.skillbooks = s; } },
    market: { state: () => st.market, setState: (s) => { touch('market'); st.market = s; } },
    blackmarket: { state: () => st.blackmarket, setState: (s) => { touch('blackmarket'); st.blackmarket = s; } },
    preserve: { racks: () => st.dryingRacks, setRacks: (r) => { touch('preserve'); st.dryingRacks = r; } },
    carParts: { ledger: () => st.carPartConds, setLedger: (l) => { touch('carParts'); st.carPartConds = l; } },
    herbal: { remediesCrafted: () => st.remediesCrafted, setRemediesCrafted: (n) => { touch('herbal'); st.remediesCrafted = n; } },
    mapMarks: { mapMarks: () => st.mapMarks, setMapMarks: (m) => { touch('mapMarks'); st.mapMarks = m; }, setNextMarkId: (n) => { touch('mapMarks'); st.nextMarkId = n; } },
    traps2: { pits: () => st.spikePits, setPits: (p) => { touch('traps2'); st.spikePits = p; }, fences: () => st.electricFences, setFences: (f) => { touch('traps2'); st.electricFences = f; }, nextId: () => st.nextTrap2Id, setNextId: (n) => { touch('traps2'); st.nextTrap2Id = n; } },
    hotbar: { hotbar: () => st.hotbar, setHotbar: (s) => { touch('hotbar'); st.hotbar = s; }, isKnownAssignable: (id) => ['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage'].includes(id) },
    invpolish: { favorites: () => st.favorites, setFavorites: (f) => { touch('invpolish'); st.favorites = f; }, isKnownItem: () => true },
    craftfilter: { favorites: () => st.favRecipes, setFavorites: (f) => { touch('craftfilter'); st.favRecipes = f; }, isKnownRecipe: () => true },
    playtime: { getPlaytimeSec: () => st.playtimeSec, setPlaytimeSec: (s) => { touch('playtime'); st.playtimeSec = s; } },
    appearance: { appearance: () => st.appearance, setAppearance: (a) => { touch('appearance'); st.appearance = a; }, applyAppearance: () => {} },
    onboard: { hintsShown: () => st.hintsShown, setHintsShown: (ids) => { touch('onboard'); st.hintsShown = ids; } },
    panic: { state: () => st.panic, setState: (s) => { touch('panic'); st.panic = s; } },
    reload: { getGunMags: () => st.gunMags, setGunMags: (mm) => { touch('reload'); st.gunMags = mm; }, magSizeOf: (id) => ({ pistol: 15, shotgun: 6 })[id] },
    moodstats: { state: () => st.moodstats, setState: (s) => { touch('moodstats'); st.moodstats = s; } },
    calories: { state: () => st.calories, setState: (s) => { touch('calories'); st.calories = s; } },
    zombiePop: { pop: () => st.zombiePop, setPop: (p) => { touch('zombiePop'); st.zombiePop = p; st.zombiePopSet = p; }, difficulty: () => 'normal' },
  };
  return { st, ctx };
};

// --- 3) assemble + round-trip: đồ không mất ------------------------------
const seed = mkState();
const payload = assembleSave(seed.ctx);
assert(eq(Object.keys(payload), EXPECTED_KEYS),
  `assembleSave keys wrong: got ${JSON.stringify(Object.keys(payload))}`);
assert(Array.isArray(payload.zombieMeta) && payload.zombieMeta.length > 0,
  'zombieMeta must serialize to a non-empty meta table');
assert(eq(payload.lootedContainers, [['hoang-cau:1:2', 5]]),
  `lootedContainers must round-trip the day map: got ${JSON.stringify(payload.lootedContainers)}`);
assert(eq(payload.containerLoot, [['hoang-cau:1:2', [{ id: 'bread', qty: 2 }]]]),
  `containerLoot must round-trip the rolls: got ${JSON.stringify(payload.containerLoot)}`);
assert(eq(payload.searchedFurn, ['1:2']), 'searchedFurn must round-trip');
assert(eq(payload.appearance, { skin: 0xc68e5e, hair: 0x6b4423, shirt: 0xa83232, pants: 0x2e4a6b }),
  `appearance must round-trip: got ${JSON.stringify(payload.appearance)}`);
assert(eq(payload.hintsShown, ['vehicle', 'craft']),
  `hintsShown must round-trip: got ${JSON.stringify(payload.hintsShown)}`);
assert(eq(payload.gunMags, { pistol: { ammo: 7, jammed: true, condition: 55 } }),
  `gunMags must round-trip: got ${JSON.stringify(payload.gunMags)}`);
assert(eq(payload.moodstats, { unhappy: 30, boredom: 40, stress: 50 }),
  `moodstats must round-trip: got ${JSON.stringify(payload.moodstats)}`);
assert(eq(payload.calories, { weightKg: 82.5, calEatenToday: 1500, calBurnedToday: 800, dayCounted: 10 }),
  `calories must round-trip: got ${JSON.stringify(payload.calories)}`);
assert(payload.plots.length === 1 && payload.plots[0].progress === 0.5 && payload.farmLastDay === 7,
  'farm plots + farmLastDay must assemble');
assert(payload.traps.length === 1 && payload.traps[0].id === 3, 'traps must assemble');
assert(payload.barricades.length === 1 && payload.barricades[0].bIdx === 3, 'barricades must assemble');
assert(payload.walls.length === 1 && payload.walls[0].yaw === 0.5, 'walls must assemble');
assert(payload.generators.length === 1 && payload.generators[0].fuel === 42, 'generators must assemble');
assert(eq(payload.powerGrid, { 'hoang-cau': 12, 'pho-co': 9 }), `powerGrid must assemble: got ${JSON.stringify(payload.powerGrid)}`);
assert(eq(payload.lootedBunkers, [0]) && eq(payload.recruitedNpcs, [0]),
  'world flags must assemble as index lists');
assert(payload.cookingCampfires.length === 1 && payload.cookingCampfires[0].fuel === 5,
  'campfires must assemble');
assert(payload.cookingSpoil.bread === 3 && payload.cookingTainted.stew.n === 1,
  'spoil/tainted clocks must assemble');
assert(payload.dogs.length === 1 && payload.dogs[0].id === 5 && payload.dogs[0].tamed === true,
  'dogs must assemble');
assert(payload.chickens.length === 1 && payload.chickens[0].id === 11 && payload.chickens[0].tamed === true
  && payload.chickens[0].hunger === 80 && payload.chickens[0].sex === 'hen' && payload.chickens[0].ageDays === 120,
  'chickens must assemble');
assert(payload.coops.length === 1 && payload.coops[0].id === 1 && payload.coops[0].eggs === 2
  && payload.coops[0].feedKg === 4 && payload.coops[0].water === 60 && payload.coops[0].cleanliness === 80,
  'coops must assemble');
assert(payload.rainBarrels.length === 1 && payload.rainBarrels[0].water === 50,
  'rainBarrels must assemble');
assert(payload.sheetRopes.length === 1 && payload.sheetRopes[0].bIdx === 7
  && payload.sheetRopes[0].floor === 2 && payload.sheetRopes[0].count === 2,
  'sheetRopes must assemble');
assert(eq(payload.cold, { exposure: 40, stage: 'cold', stageStartMin: 500, sickHours: 3, coughSuppressUntilMin: 0 }),
  `cold must assemble: got ${JSON.stringify(payload.cold)}`);
assert(eq(payload.fuelStations, { 'hoang-cau': [29, 40] }),
  `fuelStations must assemble: got ${JSON.stringify(payload.fuelStations)}`);
assert(payload.survivor.heardDay === 5 && payload.survivor.meetupDay === 5 && payload.survivor.wantId === 'battery'
  && payload.survivor.wantQty === 2 && payload.survivor.offer[0].id === 'shells' && payload.survivor.meetupAnnounced === true,
  `survivor must assemble: got ${JSON.stringify(payload.survivor)}`);
assert(eq(payload.exercise, { soreUntilMin: 5000, sessionsDay: 3, sessionsToday: 2 }),
  `exercise must assemble: got ${JSON.stringify(payload.exercise)}`);
assert(payload.houseFires.length === 1 && payload.houseFires[0].bIdx === 3 && payload.houseFires[0].stage === 'burning'
  && payload.houseFires[0].intensity === 70, `houseFires must assemble: got ${JSON.stringify(payload.houseFires)}`);
assert(payload.treeFires.length === 1 && payload.treeFires[0].x === 20 && payload.treeFires[0].hoursLeft === 2,
  `treeFires must assemble: got ${JSON.stringify(payload.treeFires)}`);
assert(eq(payload.skillbooks, { progress: { book_melee_1: 60 }, read: ['book_aiming_2'] }),
  `skillbooks must assemble: got ${JSON.stringify(payload.skillbooks)}`);
assert(payload.market.weekKey === 0 && payload.market.stock.length === 2 && payload.market.stock[0].id === 'bread'
  && payload.market.stock[0].qty === 2 && payload.market.questDoneWeek === -1,
  `market must assemble: got ${JSON.stringify(payload.market)}`);
assert(payload.blackmarket.nightKey === 2 && payload.blackmarket.stock.length === 2 && payload.blackmarket.stock[0].id === 'ammo9'
  && payload.blackmarket.stock[0].qty === 10 && payload.blackmarket.shakedownNight === 2,
  `blackmarket must assemble: got ${JSON.stringify(payload.blackmarket)}`);
assert(payload.dryingRacks.length === 1 && payload.dryingRacks[0].x === 1 && payload.dryingRacks[0].slots.length === 1
  && payload.dryingRacks[0].slots[0].foodId === 'cabbage' && payload.dryingRacks[0].slots[0].progress === 100,
  `dryingRacks must assemble: got ${JSON.stringify(payload.dryingRacks)}`);
assert(payload.spikePits.length === 1 && payload.spikePits[0].id === 1 && payload.spikePits[0].cond === 60
  && payload.electricFences.length === 1 && payload.electricFences[0].id === 2 && payload.electricFences[0].zaps === 7
  && payload.nextTrap2Id === 3,
  `traps2 must assemble: got ${JSON.stringify({ spikePits: payload.spikePits, electricFences: payload.electricFences, nextTrap2Id: payload.nextTrap2Id })}`);
assert(eq(payload.hotbar, ['katana', null, 'water_bottle', null, 'bandage']),
  `hotbar must assemble: got ${JSON.stringify(payload.hotbar)}`);
assert(eq(payload.favorites, ['katana', 'ammo9']),
  `favorites must assemble: got ${JSON.stringify(payload.favorites)}`);
assert(eq(payload.favRecipes, ['molotov']),
  `favRecipes must assemble: got ${JSON.stringify(payload.favRecipes)}`);
assert(eq(payload.carPartConds, { car_tire: [90, 75], spark_plug: [60] }),
  `carPartConds must assemble: got ${JSON.stringify(payload.carPartConds)}`);
assert(payload.remediesCrafted === 7,
  `remediesCrafted must assemble: got ${JSON.stringify(payload.remediesCrafted)}`);
assert(payload.mapMarks.length === 1 && payload.mapMarks[0].id === 1 && payload.mapMarks[0].name === 'Nhà A'
  && payload.mapMarks[0].kind === 'home' && payload.mapMarks[0].x === 10 && payload.mapMarks[0].z === 20
  && payload.mapMarks[0].zone === 'hoang-cau', `mapMarks must assemble: got ${JSON.stringify(payload.mapMarks)}`);
assert(payload.corpses.length === 1 && payload.corpses[0].id === 2, 'corpses must assemble');
assert(payload.alarms.length === 1 && payload.alarms[0].bIdx === 1, 'alarms must assemble');
assert(payload.supplyDrops.length === 1 && payload.supplyDrops[0].id === 2, 'supplyDrops must assemble');
assert(payload.animals.length === 1 && payload.animalCarcasses.length === 1, 'animals must assemble');

const fresh = mkState();
// Xóa seed ở ctx nhận để chứng minh restore nạp lại từ payload.
fresh.st.generators = []; fresh.st.walls = []; fresh.st.barricades = [];
fresh.st.searched = []; fresh.st.lootedDays = new Map(); fresh.st.lootCache = new Map();
fresh.st.bunkers = [{ looted: false }, { looted: false }];
fresh.st.npcs = [{ recruited: false }, { recruited: false }];
fresh.st.plots = []; fresh.st.farmLastDay = 1;
fresh.st.traps = []; fresh.st.campfires = []; fresh.st.spoil = {}; fresh.st.tainted = {};
fresh.st.crates = []; fresh.st.corpses = []; fresh.st.alarms = [];
fresh.st.animals = []; fresh.st.carcasses = []; fresh.st.dogs = []; fresh.st.barrels = [];
fresh.st.chickens = []; fresh.st.coops = []; fresh.st.mapMarks = [];
fresh.st.sheetRopes = []; fresh.st.houseFires = []; fresh.st.treeFires = [];
fresh.st.skillbooks = { progress: {}, read: [] };
fresh.st.market = freshMarket3d();
fresh.st.dryingRacks = [];
fresh.st.spikePits = []; fresh.st.electricFences = []; fresh.st.nextTrap2Id = 1; fresh.st.favorites = []; fresh.st.favRecipes = [];
fresh.st.cold = { exposure: 0, stage: 'none', stageStartMin: 0, sickHours: 0, coughSuppressUntilMin: 0 };
fresh.st.survivor = freshSurvivor3d();
fresh.st.exercise = { soreUntilMin: 0, sessionsDay: 1, sessionsToday: 0 };
fresh.st.zombiePop = null;
restoreSave(payload, fresh.ctx, 'main');
assert(fresh.st.lootedDays.get('hoang-cau:1:2') === 5, 'restore: looted day must survive');
assert(eq(fresh.st.lootCache.get('hoang-cau:1:2'), [{ id: 'bread', qty: 2 }]),
  'restore: container roll must survive');
assert(fresh.st.searched.includes('1:2'), 'restore: searchedFurn must survive');
assert(fresh.st.plots.length === 1 && fresh.st.plots[0].progress === 0.5,
  'restore: farm plot must survive');
assert(fresh.st.traps.length === 1 && fresh.st.traps[0].id === 3 && fresh.st.nextTrapId === 4,
  `restore: trap must survive + nextTrapId=4: got ${fresh.st.nextTrapId}`);
assert(fresh.st.barricades.length === 1 && fresh.st.barricades[0].bIdx === 3,
  'restore: barricade must survive');
assert(fresh.st.walls.length === 1 && fresh.st.walls[0].yaw === 0.5, 'restore: wall must survive');
assert(fresh.st.generators.length === 1 && fresh.st.generators[0].fuel === 42,
  'restore: generator must survive');
assert(fresh.st.bunkers[0].looted === true && fresh.st.npcs[0].recruited === true,
  'restore: world flags must survive');
assert(fresh.st.barter.length === 2 && fresh.st.barter[0].trust === seed.st.barter[0].trust,
  'restore: npcBarter must survive');
assert(fresh.st.repRescueAt === 4320, 'restore: repRescueAt must survive');
assert(fresh.st.campfires.length === 1 && fresh.st.campfires[0].fuel === 5,
  'restore: campfire must survive');
assert(fresh.st.spoil.bread === 3 && fresh.st.tainted.stew && fresh.st.tainted.stew.n === 1,
  'restore: spoil/tainted must survive');
assert(eq(fresh.st.radio, seed.st.radio) && eq(fresh.st.trader, seed.st.trader)
  && eq(fresh.st.quest, seed.st.quest) && eq(fresh.st.escape, seed.st.escape)
  && eq(fresh.st.sleep, seed.st.sleep) && eq(fresh.st.siege, seed.st.siege),
  'restore: radio/trader/quest/escape/sleep/siege states must round-trip');
assert(eq(fresh.st.clothing, seed.st.clothing), 'restore: clothing must round-trip');
assert(fresh.st.crates.length === 1 && fresh.st.crates[0].id === 2 && fresh.st.nextSupplyDropId === 3,
  `restore: supply drop must survive + nextId=3: got ${fresh.st.nextSupplyDropId}`);
assert(fresh.st.corpses.length === 1 && fresh.st.corpses[0].id === 2 && fresh.st.nextCorpseId === 3,
  `restore: corpse must survive + nextId=3: got ${fresh.st.nextCorpseId}`);
assert(fresh.st.alarms.length === 1 && fresh.st.alarms[0].bIdx === 1, 'restore: alarm must survive');
assert(fresh.st.animals.length === 1 && fresh.st.animals[0].kind === 'rabbit'
  && fresh.st.carcasses.length === 1, 'restore: animals + carcasses must survive');
assert(fresh.st.dogs.length === 1 && fresh.st.dogs[0].id === 5 && fresh.st.dogs[0].tamed === true
  && fresh.st.nextDogId === 6, `restore: dog must survive + nextId=6: got ${fresh.st.nextDogId}`);
assert(fresh.st.cats.length === 1 && fresh.st.cats[0].id === 7 && fresh.st.cats[0].tamed === true
  && fresh.st.cats[0].hunger === 80 && fresh.st.cats[0].hp === 15
  && fresh.st.nextCatId === 8, `restore: cat must survive + nextId=8: got ${fresh.st.nextCatId}`);
assert(fresh.st.chickens.length === 1 && fresh.st.chickens[0].id === 11 && fresh.st.chickens[0].tamed === true
  && fresh.st.chickens[0].hunger === 80 && fresh.st.chickens[0].hp === 8 && fresh.st.chickens[0].sex === 'hen'
  && fresh.st.chickens[0].ageDays === 120
  && fresh.st.nextChickenId === 12, `restore: chicken must survive + nextId=12: got ${fresh.st.nextChickenId}`);
assert(fresh.st.coops.length === 1 && fresh.st.coops[0].id === 1 && fresh.st.coops[0].eggs === 2
  && fresh.st.coops[0].feedKg === 4 && fresh.st.coops[0].water === 60 && fresh.st.coops[0].cleanliness === 80
  && fresh.st.nextCoopId === 2, `restore: coop must survive + nextId=2: got ${fresh.st.nextCoopId}`);
assert(fresh.st.mapMarks.length === 1 && fresh.st.mapMarks[0].id === 1 && fresh.st.mapMarks[0].name === 'Nhà A'
  && fresh.st.mapMarks[0].kind === 'home' && fresh.st.mapMarks[0].x === 10 && fresh.st.mapMarks[0].z === 20
  && fresh.st.nextMarkId === 2, `restore: map mark must survive + nextId=2: got ${fresh.st.nextMarkId}`);
assert(fresh.st.barrels.length === 1 && fresh.st.barrels[0].water === 50,
  'restore: rain barrel must survive');
assert(eq(fresh.st.favorites, ['katana', 'ammo9']),
  `restore: favorites must survive: got ${JSON.stringify(fresh.st.favorites)}`);
assert(eq(fresh.st.favRecipes, ['molotov']),
  `restore: favRecipes must survive: got ${JSON.stringify(fresh.st.favRecipes)}`);
assert(fresh.st.sheetRopes.length === 1 && fresh.st.sheetRopes[0].bIdx === 7
  && fresh.st.sheetRopes[0].floor === 2 && fresh.st.sheetRopes[0].count === 2,
  'restore: sheet rope must survive');
assert(fresh.st.cold.stage === 'cold' && fresh.st.cold.exposure === 40 && fresh.st.cold.sickHours === 3,
  'restore: cold state must survive');
assert(eq(fresh.st.fuelStations, { 'hoang-cau': [29, 40] }),
  `restore: fuel tanks must survive: got ${JSON.stringify(fresh.st.fuelStations)}`);
assert(fresh.st.survivor.heardDay === 5 && fresh.st.survivor.meetupDay === 5 && fresh.st.survivor.meetupSpotIdx === 2
  && fresh.st.survivor.wantId === 'battery' && fresh.st.survivor.offer[0].id === 'shells' && fresh.st.survivor.meetupAnnounced === true,
  `restore: survivor state must survive: got ${JSON.stringify(fresh.st.survivor)}`);
assert(eq(fresh.st.exercise, { soreUntilMin: 5000, sessionsDay: 3, sessionsToday: 2 }),
  `restore: exercise state must survive: got ${JSON.stringify(fresh.st.exercise)}`);
assert(fresh.st.houseFires.length === 1 && fresh.st.houseFires[0].bIdx === 3 && fresh.st.houseFires[0].stage === 'burning',
  `restore: house fire must survive: got ${JSON.stringify(fresh.st.houseFires)}`);
assert(fresh.st.treeFires.length === 1 && fresh.st.treeFires[0].x === 20 && fresh.st.treeFires[0].hoursLeft === 2,
  `restore: tree fire must survive: got ${JSON.stringify(fresh.st.treeFires)}`);
assert(eq(fresh.st.skillbooks, { progress: { book_melee_1: 60 }, read: ['book_aiming_2'] }),
  `restore: skillbooks must survive: got ${JSON.stringify(fresh.st.skillbooks)}`);
assert(fresh.st.market.weekKey === 0 && fresh.st.market.stock.length === 2 && fresh.st.market.stock[1].id === 'coffee'
  && fresh.st.market.stock[1].qty === 3 && fresh.st.market.questDoneWeek === -1,
  `restore: market state must survive: got ${JSON.stringify(fresh.st.market)}`);
assert(fresh.st.dryingRacks.length === 1 && fresh.st.dryingRacks[0].x === 1 && fresh.st.dryingRacks[0].slots.length === 1
  && fresh.st.dryingRacks[0].slots[0].foodId === 'cabbage' && fresh.st.dryingRacks[0].slots[0].progress === 100,
  `restore: drying rack must survive: got ${JSON.stringify(fresh.st.dryingRacks)}`);
assert(fresh.st.spikePits.length === 1 && fresh.st.spikePits[0].id === 1 && fresh.st.spikePits[0].cond === 60
  && fresh.st.electricFences.length === 1 && fresh.st.electricFences[0].id === 2 && fresh.st.electricFences[0].zaps === 7
  && fresh.st.nextTrap2Id === 3,
  `restore: traps2 must survive: got ${JSON.stringify({ spikePits: fresh.st.spikePits, electricFences: fresh.st.electricFences, nextTrap2Id: fresh.st.nextTrap2Id })}`);
assert(eq(fresh.st.hotbar, ['katana', null, 'water_bottle', null, 'bandage']),
  `restore: hotbar must survive: got ${JSON.stringify(fresh.st.hotbar)}`);
assert(eq(fresh.st.carPartConds, { car_tire: [90, 75], spark_plug: [60] }),
  `restore: carPartConds must survive: got ${JSON.stringify(fresh.st.carPartConds)}`);
assert(Array.isArray(fresh.st.vehicles) && fresh.st.vehicles.length === 1 && fresh.st.vehicles[0].body === 80,
  'restore: vehicles must survive');
assert(fresh.st.touched.has('zombiePop') === false,
  'main-phase restore must NOT touch zombieMeta (pre-spawn only)');
// Save thiếu field (save cũ) thì restore không throw, giữ mặc định.
{
  const old = mkState();
  let threw = false;
  try { restoreSave({}, old.ctx, 'main'); restoreSave({}, old.ctx, 'pre-spawn'); } catch { threw = true; }
  assert(!threw, 'restore of an empty (old) save must not throw');
}

// --- 4) phase separation ---------------------------------------------------
{
  const ph = mkState();
  ph.st.zombiePop = null;
  ph.st.touched.clear();
  restoreSave(payload, ph.ctx, 'pre-spawn');
  assert(ph.st.touched.size === 1 && ph.st.touched.has('zombiePop'),
    `pre-spawn must touch ONLY zombieMeta: got ${JSON.stringify([...ph.st.touched])}`);
  assert(ph.st.zombiePop !== null && ph.st.zombiePop.meta.size > 0,
    'pre-spawn must init zombiePop from save');
  const nul = mkState();
  nul.st.touched.clear();
  restoreSave(null, nul.ctx, 'main');
  restoreSave(null, nul.ctx, 'pre-spawn');
  assert(nul.st.touched.size === 0, 'restoreSave(null) must be a no-op');
}

// --- 5) static wiring on main3d.ts -----------------------------------------
{
  const saveBody = sliceBetween(main3d, 'function saveGame(', 'function readSave(');
  assert(saveBody.includes('...assembleSave(buildSaveCtx(state.zoneSlug, null))'),
    'saveGame must assemble via assembleSave(buildSaveCtx(...))');
  assert(saveBody.includes('v: 5,') && saveBody.includes('savedAt: Date.now(), mapFp: MAP_FINGERPRINT'),
    'saveGame must keep v:5 + savedAt + mapFp');
  assert(saveBody.includes("if (!currentMap || state.dead || gameWon || gamePhase !== 'playing' || zoneLoading) return;"),
    'saveGame must keep the zoneLoading guard');
  assert(saveBody.includes('lastSaveStats = { ms:') && saveBody.includes('hudSave.textContent')
    && saveBody.includes("showToast('💾 Đã lưu tiến trình!')"),
    'saveGame must keep lastSaveStats + HUD + toast');
  assert(!saveBody.includes('snapshotGeneratorStore') && !saveBody.includes('barricades: barricadeStore')
    && !saveBody.includes('lootedContainers: [...') && !saveBody.includes('serializeRadio(')
    && !saveBody.includes('serializeTrader(') && !saveBody.includes('snapshotWallStore'),
    'saveGame must not build any field inline anymore');
  assert(main3d.includes("restoreSave(restore, buildSaveCtx(fileSlug, restore), 'pre-spawn')")
    && main3d.includes("restoreSave(restore, buildSaveCtx(fileSlug, restore), 'main')"),
    'loadZone must restore via restoreSave (pre-spawn + main)');
  assert(main3d.includes('if (!zombiePop) zombiePop = initZombiePop(state.difficulty);'),
    'loadZone must init zombiePop when restore is null and no meta exists yet');
  for (const bad of ['restore.state', 'restore.plots', 'restore.traps', 'restore.dogs',
    'restore.zombieMeta', 'restore.barricades', 'restore.generators', 'restore.corpses',
    'restore.alarms', 'restore.clothing', 'restore.siege', 'restore.radioQuest',
    'Object.assign(state, restore.state']) {
    assert(!main3d.includes(bad), `loadZone must not read ${bad} inline anymore`);
  }
  const coreStart = main3d.indexOf('function registerCoreSave(): void {');
  const coreBody = coreStart >= 0 ? main3d.slice(coreStart, main3d.indexOf('function registerAllSaveFragments', coreStart)) : '';
  assert(coreBody.includes("keys: ['state', 'deep', 'med3d', 'inventory', 'x', 'z', 'yaw', 'floor']"),
    'core fragment must own state/deep/med3d/inventory/x/z/yaw/floor');
  assert(coreBody.includes('if (Number.isFinite(rx)) player.x = rx')
    && coreBody.includes('if (Number.isFinite(rz)) player.z = rz')
    && coreBody.includes('deserializeMedical3d(data.med3d, state.bleeding)')
    && coreBody.includes('coreSaveHost.setRestoreFloor('),
    'core fragment must keep the 0-coordinate fix + medical restore + restoreFloor');
  const regStart = main3d.indexOf('function registerAllSaveFragments(): void {');
  const regEnd = main3d.indexOf('registerAllSaveFragments();', regStart);
  const regBlock = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
  const calls = [...regBlock.matchAll(/register(\w+)Save\(\);/g)].map((x) => x[1]);
  assert(eq(calls, ['Core', 'ZombiePop', 'Barricade', 'SearchedFurn', 'LootedProps', 'Loot', 'Wall', 'Generator', 'Power',
    'WorldFlags', 'NpcBarter', 'Farm', 'Trap', 'Vehicle', 'Cooking', 'Radio', 'Trader', 'Quest',
    'Escape', 'Sleep', 'Siege', 'Clothing', 'SupplyDrop', 'Pillar2', 'Animal', 'Dog', 'Cat', 'Chicken', 'RainBarrel', 'SheetRope', 'Cold', 'Fuel', 'Survivor', 'Exercise', 'Fire', 'TreeFire', 'SkillBooks', 'Market', 'BlackMarket', 'Preserve', 'CarParts', 'Herbal', 'MapMark', 'Traps2', 'Hotbar', 'Invpolish', 'Craftfilter', 'Playtime', 'Appearance', 'Onboard', 'Panic', 'Reload', 'MoodStats', 'Calories']),
    `registerAllSaveFragments order wrong: got ${JSON.stringify(calls)}`);
  assert(checkAll.includes('check_save3d.mjs'), 'check_all.mjs must register check_save3d.mjs');
}

console.log(`check_save3d: ${checks} checks, ${failures} failures`);
if (failures > 0) process.exit(1);
