// check_newgame3d.mjs — "Chơi mới" reset save 3D (loop6-newgame-reset)
// Pure-logic runtime test qua esbuild bundle (pattern của
// check_trader3d.mjs) + static wiring asserts trên main3d.ts.
//
// BUG (kiểm mắt đợt 3): bấm "Chơi mới" sau khi chết thì máy phát đã
// đặt, vết thương và nhiễm Knox CÒN NGUYÊN qua chết + chơi mới.
// Gốc rễ (xem src/renderer3d/newgame3d.ts): startNewCharacterRun đã
// gán placedGenerators = [], nhưng loadZone MỞ ĐẦU bằng snapshot rời
// quận của loop3-gen-vanish — máy phát LIVE của nhân vật cũ vẫn còn
// trong fxMgr (clearAll chưa chạy) nên snapshot ghi chúng trở lại
// store vừa dọn rồi đặt lại ra thế giới. Ngoài ra trader không được
// reset (ensureTraderForDay chỉ roll lại khi đổi ngày, nên chết cùng
// ngày thì nhân vật mới thấy đúng stock đã mua cạn).
// FIX: loadZone nhận cờ freshStart — chơi mới thì bỏ qua snapshot
// rời-quận; startNewCharacterRun reset trader + các state lẻ
// (đèn pin, trực thăng, giỏ barter/trader, mục loot, tiếng đập cửa).
// "Tiếp tục" không đổi: loadZone restore vẫn merge save cũ.
// Fail-on-old: FAILS on master fc7100f (no newgame3d.ts, loadZone
// has no freshStart flag, startNewCharacterRun never resets trader).
// Run: node scripts/check_newgame3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

if (!existsSync('src/renderer3d/newgame3d.ts')) {
  console.log('FAIL: src/renderer3d/newgame3d.ts missing (new-game reset not implemented)');
  process.exit(1);
}
const out = join(tmpdir(), 'check-newgame3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-newgame3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.prepareGeneratorStoreForLoad !== 'function' || typeof m.freshMedical3d !== 'function') {
  console.log('FAIL: prepareGeneratorStoreForLoad/freshMedical3d missing from bundle');
  process.exit(1);
}
const {
  prepareGeneratorStoreForLoad, prepareBarricadeStoreForLoad,
  mergeGeneratorSave, snapshotGeneratorStore,
  freshMedical3d, createDeepSurvival,
  deserializeRadio, freshRadio3d, serializeRadio,
  deserializeTrader, ensureTraderForDay, freshTrader3d, rollTraderStock, serializeTrader,
  BARTER3D, freshNpcBarter3D,
  parseContainerLoot, parseLootedDays,
  mergeTrapSave, mergeSupplyDropSave, newCampfire3D,
} = m;

// --- 1) Gốc rễ: máy phát không được snapshot lại khi chơi mới --------
// Nhân vật cũ đặt 1 máy ở Hoàng Cầu (fuel 55) + 1 máy ở Phố Cổ đã lưu
// trong store; chơi mới ở cùng quận phải mất CẢ HAI (máy Phố Cổ mà
// còn trong store thì quay lại quận đó sẽ thấy nó).
const liveOld = [{ x: 10, z: 20, fuel: 55 }];
const storeOld = [{ x: 100, z: -50, fuel: 80, zone: 'pho-co' }];
const fresh = prepareGeneratorStoreForLoad(storeOld, 'hoang-cau', liveOld, true);
assert(Array.isArray(fresh) && fresh.length === 0,
  'fresh start must return an EMPTY generator store (live + other-zone generators all dropped)');
assert(storeOld.length === 1 && liveOld.length === 1,
  'prepareGeneratorStoreForLoad must not mutate its inputs');
// Đổi quận / teleport / continue thì snapshot như loop3 (không phá fix cũ).
const kept = prepareGeneratorStoreForLoad(storeOld, 'hoang-cau', liveOld, false);
assert(kept.length === 2 && kept.some((g) => g.zone === 'hoang-cau' && g.fuel === 55)
  && kept.some((g) => g.zone === 'pho-co' && g.fuel === 80),
  'zone change must keep live + other-zone generators (loop3-gen-vanish behaviour)');
// Cái bẫy cũ: snapshot vô điều kiện CHÍNH là thứ hồi sinh máy phát.
assert(snapshotGeneratorStore([], 'hoang-cau', liveOld).length === 1,
  'unconditional snapshot resurrects a live generator from an emptied store (the old bug)');
// Continue: merge save giữ máy đã lưu.
assert(mergeGeneratorSave([], [{ x: 10, z: 20, fuel: 55, zone: 'hoang-cau' }], 'hoang-cau').length === 1,
  'continue must keep generators merged from the save');

// --- 2) Fresh-state contract: chơi mới reset hết -----------------------
// Y tế: không vết thương, không Knox, không kháng sinh dở.
const med = freshMedical3d();
assert(med.wounds.length === 0 && med.knox === null && med.antibioticsUntilMin === 0,
  'fresh medical must have no wounds, no Knox, no antibiotics course');
// Nhân vật: serum 0/3 (điều kiện thắng về 0), không mệt/độc/ướt, kỹ năng Lv.1.
const deep = createDeepSurvival();
assert(deep.serum === 0 && deep.fatigue === 0 && deep.poison === 0 && deep.wetness === 0,
  'fresh deep-survival must have 0 serum / fatigue / poison / wetness');
assert(Object.values(deep.skills).every((s) => s.level === 1 && s.xp === 0),
  'fresh skills must all be level 1 with 0 XP');
// Radio: không nghe, log trống, radio đồn/hầm chưa nhặt.
const radio = freshRadio3d();
assert(radio.listening === false && radio.log.length === 0
  && radio.policeTaken === false && radio.bunkerTaken === false,
  'fresh radio must not be listening, empty log, no fixed radio taken');
// Trader: fresh có day 0; roll ngày 1 cho đúng stock ngày 1 (không phải
// stock đã mua cạn của nhân vật cũ).
const traderFresh = freshTrader3d();
assert(traderFresh.day === 0 && traderFresh.stock.length === 0, 'fresh trader must be day 0 with no stock');
const day1 = ensureTraderForDay(freshTrader3d(), 1);
assert(day1.day === 1 && JSON.stringify(day1.stock) === JSON.stringify(rollTraderStock(1, day1.spotIdx)),
  'day-1 trader for a new character must roll the full deterministic day-1 stock');
// Vì sao PHẢI reset trader thay vì chỉ ensure: chết cùng ngày thì
// ensure giữ nguyên stock đã mua cạn (chứng minh lỗi cũ).
const depleted = { day: 1, spotIdx: 0, stock: [{ id: 'knox_serum', qty: 0 }] };
assert(ensureTraderForDay(depleted, 1) === depleted
  && ensureTraderForDay(depleted, 1).stock[0].qty === 0,
  'ensureTraderForDay on the SAME day keeps a depleted stock (reset-by-replacement is required)');
// Barter NPC: trust về mặc định, chưa mở đồ hiếm, có túi roll mới.
const barter = freshNpcBarter3D('veteran', () => 0.5);
assert(barter.trust === BARTER3D.startTrust && barter.rareGiven === false && barter.stock.length > 0,
  'fresh NPC barter must start at startTrust, rare not given, with stock');
// Loot book: save thiếu field -> sổ trống (chơi mới không còn dấu tủ đã lục).
assert(parseLootedDays(undefined).size === 0 && parseContainerLoot(undefined).size === 0,
  'missing loot fields must parse to empty maps (fresh loot book)');
// Bẫy / thùng tiếp tế: save thiếu field -> không còn gì.
assert(mergeTrapSave([], undefined, 'hoang-cau').length === 0,
  'missing trap field must merge to no traps');
assert(mergeSupplyDropSave([], undefined, 'hoang-cau').length === 0,
  'missing supply-drop field must merge to no crates');
// Lửa trại mới: helper tạo lửa với đúng fuel/zone (store chơi mới là []).
const fire = newCampfire3D(5, 6, 60, 0, 'hoang-cau');
assert(fire.fuel === 60 && fire.zone === 'hoang-cau', 'new campfire helper must keep fuel + zone');

// --- 3) Continue giữ nguyên: save/load round-trip ---------------------
// Trader: serialize -> deserialize giữ ngày/điểm/stock (kể cả serum đã mua hết).
const traderSaved = { day: 5, spotIdx: 2, stock: [{ id: 'knox_serum', qty: 0 }, { id: 'ammo9', qty: 10 }] };
const traderBack = deserializeTrader(serializeTrader(traderSaved));
assert(traderBack.day === 5 && traderBack.spotIdx === 2
  && traderBack.stock.find((s) => s.id === 'ammo9')?.qty === 10,
  'continue must keep trader day/spot/stock from the save');
assert(deserializeTrader(undefined).day === 0, 'save without trader must load fresh, not crash');
// Radio: log + radio đã nhặt + listening giữ nguyên qua save.
const radioSaved = { ...freshRadio3d(), listening: true, policeTaken: true, log: [{ day: 3, hour: 6, kind: 'weather', text: 'Mưa' }] };
const radioBack = deserializeRadio(serializeRadio(radioSaved));
assert(radioBack.listening === true && radioBack.policeTaken === true && radioBack.log.length === 1,
  'continue must keep radio listening / taken flags / log from the save');
// Loot book: tủ đã lục + đồ thừa giữ nguyên qua save.
const lootDays = parseLootedDays([['hoang-cau:12:3', 4], ['junk', 'x'], [null, 1]]);
assert(lootDays.size === 1 && lootDays.get('hoang-cau:12:3') === 4,
  'continue must keep valid looted days and drop junk entries');
const lootCache = parseContainerLoot([['hoang-cau:12:3', [{ id: 'canned_food', qty: 2 }]], ['bad', []]]);
assert(lootCache.size === 1 && lootCache.get('hoang-cau:12:3')[0].id === 'canned_food',
  'continue must keep container leftovers and drop empty entries');
// Bẫy / thùng / máy phát từ save: giữ nguyên (kể cả thùng đã mở không hồi).
const trapSaved = [{ id: 1, x: 3, z: 4, kind: 'snare', bait: 'worm', placedDay: 2, lastCheckDay: 2, caught: null, zone: 'hoang-cau', siteBonus: 0 }];
assert(mergeTrapSave([], trapSaved, 'hoang-cau').length === 1, 'continue must keep traps from the save');
const crateSaved = [{ id: 1, x: 7, z: 8, zone: 'hoang-cau', day: 3, area: 'Hoàng Cầu', loot: [], opened: true }];
const crateBack = mergeSupplyDropSave([], crateSaved, 'hoang-cau');
assert(crateBack.length === 1 && crateBack[0].opened === true && crateBack[0].loot.length === 0,
  'continue must keep opened crates opened with no loot (never respawn)');

// loop10-smashed-windows: kính vỡ nằm trong BarricadeSave nên chơi
// mới phải dọn sạch theo cùng cờ freshStart (không snapshot lại
// kính vỡ LIVE của nhân vật cũ); đổi quận thì snapshot giữ nguyên.
const smashedLive = [{ bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: true }];
assert(typeof prepareBarricadeStoreForLoad === 'function', 'prepareBarricadeStoreForLoad must be exported for the fresh-start check');
if (typeof prepareBarricadeStoreForLoad === 'function') {
  assert(prepareBarricadeStoreForLoad([], 'hoang-cau', smashedLive, true).length === 0,
    'freshStart must drop smashed glass (new character starts with all glass intact)');
  const keptSmash = prepareBarricadeStoreForLoad([], 'hoang-cau', smashedLive, false);
  assert(keptSmash.length === 1 && keptSmash[0].smashed === true && keptSmash[0].zone === 'hoang-cau',
    'non-fresh must snapshot the smashed glass of the zone being left');
}

// --- 4) wiring tĩnh: main3d.ts ------------------------------------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
assert(main.includes("from './newgame3d'") && main.includes('prepareGeneratorStoreForLoad'),
  'main3d must import prepareGeneratorStoreForLoad from newgame3d');
assert(main.includes('prepareGeneratorStoreForLoad(placedGenerators, prevZone, liveGenerators(), freshStart)'),
  'loadZone must prepare the generator store through prepareGeneratorStoreForLoad with freshStart');
assert(main.includes('async function loadZone(fileSlug: string, restore: Record<string, unknown> | null = null, preservePlayer = false, freshStart = false)'),
  'loadZone must take a freshStart flag defaulting to false');
assert(count(main, "loadZone('hoang-cau', null, false, true)") === 1,
  'exactly one loadZone call passes freshStart=true (startNewCharacterRun)');
assert(main.includes("loadZone('hoang-cau', null, false)") && main.includes('loadZone(slug, null, true)'),
  'boot + debug-teleport loadZone calls must keep the default freshStart=false (generators survive teleport)');
// startNewCharacterRun: đủ các reset (cũ + mới bổ sung đợt 6).
const startFn = main.slice(main.indexOf('async function startNewCharacterRun()'));
const startBody = startFn.slice(0, startFn.indexOf('\n}\n'));
for (const frag of [
  'med3d = freshMedical3d()', 'deep = createDeepSurvival()', 'radio = freshRadio3d()',
  'trader = freshTrader3d()', 'placedGenerators = []', 'placedWalls = []', 'barricadeStore = []', 'forageTraps = []',
  'campfires = []', 'cookingSpoil = {}', 'cookingTainted = {}',
  'containerLootCache.clear()', 'lootedContainers.clear()',
  'supplyDrops = []', 'nextSupplyDropId = 1',
  'localStorage.removeItem(SAVE_KEY)', 'state.flashlightOn = false',
  'barterSelPlayer.clear()', 'activeLootTarget = null',
]) {
  assert(startBody.includes(frag), `startNewCharacterRun must reset: ${frag}`);
}
// Chết vẫn xóa save; continue vẫn load từ save (không phá đường cũ).
const goFn = main.slice(main.indexOf('function triggerGameOver'));
const goBody = goFn.slice(0, goFn.indexOf('\n}\n'));
assert(goBody.includes('state.dead = true') && goBody.includes('localStorage.removeItem(SAVE_KEY)'),
  'triggerGameOver must mark dead and delete the save on death');
assert(main.includes('menuContinueBtn.addEventListener') && main.includes('loadZone(slug, sv, false)'),
  'continue button must still load the saved run');
assert(main.includes('mergeGeneratorSave(placedGenerators, restore.generators, saveZone)')
  && main.includes('deserializeTrader(restore.trader)') && main.includes('deserializeRadio(restore.radio)')
  && main.includes('parseLootedDays(restore.lootedContainers)'),
  'loadZone restore path must still merge the save (continue keeps everything)');

console.log(`check_newgame3d.mjs: ${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
