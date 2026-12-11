// loop7-build — Xây dựng bền vững: tường gỗ per-zone + chắn cửa/cửa
// sổ sâu + cửa thắng tủ khi gần hơn (3D).
// loop9-barricade-zone: ván chắn/cửa/cửa sổ per-zone (store
// BarricadeSave tag zone, mẫu loop3-gen-vanish — xem build3d.ts).
// Pure-logic self-check (node, no browser): bundles the pure modules
// src/renderer3d/build3d.ts + zombieAi3d.ts + newgame3d.ts with
// esbuild and asserts the wall store, the barricade cost/XP rules,
// the nearest-wins rule, and the zombie window-plank behaviour,
// plus the scene wiring in main3d.ts / interior3d.ts (per-zone wall
// save/load, fresh-character wipe, door/window prompt + [E] order).
// Số liệu vanilla B41 (thu gọn cho 3D, xem build3d.ts): 1 ván =
// 1 Ván gỗ + 2 Đinh + Búa trong túi, +10 XP Mộc/ván, ván 30 HP
// (walker 10 dmg/cú → 3 cú/ván), cửa 3 ván, cửa sổ 2 ván/nhà,
// gỡ ván thu lại ván (mất đinh), đóng đinh ồn 20m.
// Fail-on-old: FAILS on master 2fedc46 (no build3d.ts at all).
// Run: node scripts/check_build3d.mjs
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const bundle = (entry, outName) => {
  const out = __checkJoin(__checkTmpdir(), outName);
  buildSync({ entryPoints: [entry], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  return import(__checkFileURL(out).href);
};

const B = await bundle('src/renderer3d/build3d.ts', 'build3d-bundle.mjs');
const Z = await bundle('src/renderer3d/zombieAi3d.ts', 'build3d-zombie-bundle.mjs');
const N = await bundle('src/renderer3d/newgame3d.ts', 'build3d-newgame-bundle.mjs');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const forageSrc = readFileSync('src/renderer3d/forage3d.ts', 'utf8'); // S5: trap entry lives here
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8'); // S6a: container entry lives here
const buildSrc = readFileSync('src/renderer3d/build3d.ts', 'utf8'); // S6a: door/window entries live here
const multifloorSrc = readFileSync('src/renderer3d/multifloor3d.ts', 'utf8'); // S6a: stairs entry lives here
const barterSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8'); // S6b: npc entry lives here
const dogSrc = readFileSync('src/renderer3d/dog3d.ts', 'utf8'); // S6b: dog entry lives here
const catSrc = readFileSync('src/renderer3d/cat3d.ts', 'utf8'); // Đợt 3: cat entry lives here
const chickenSrc = readFileSync('src/renderer3d/chicken3d.ts', 'utf8'); // Đợt 5: chicken + chicken-coop entries live here
const vehiclesSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8'); // S6b: vehicle entry lives here
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8'); // S6c1: trader entry lives here
const radioquestSrc = readFileSync('src/renderer3d/radioquest3d.ts', 'utf8'); // S6c1: radioquest entry lives here
const escapeSrc = readFileSync('src/renderer3d/escape3d.ts', 'utf8'); // S6c1: escape entry lives here
const worldSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8'); // S6c1: bunker entry lives here
const radioSrc = readFileSync('src/renderer3d/radio3d.ts', 'utf8'); // S6c1: police-radio entry lives here
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8'); // S6c1: portal entry lives here
const generatorSrc = readFileSync('src/renderer3d/generator3d.ts', 'utf8'); // S6c1: generator entry lives here
const supplydropSrc = readFileSync('src/renderer3d/supplydrop3d.ts', 'utf8'); // S6c2: supply-crate entry lives here
const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: fishing-reel/farm/fishing-cast entries live here
const rainbarrelSrc = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8'); // S6c2: rain-barrel entry lives here
const animalsSrc = readFileSync('src/renderer3d/animals3d.ts', 'utf8'); // S6c2: butcher entry lives here
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8'); // S6c2: campfire entry lives here
const pillar2Src = readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8'); // S6c2: corpse/alarm entries live here
const sheetropeSrc = readFileSync('src/renderer3d/sheetrope3d.ts', 'utf8'); // sheet-rope entry lives here
const fuelSrc = readFileSync('src/renderer3d/fuel3d.ts', 'utf8'); // fuel-pump entry lives here
const survivorSrc = readFileSync('src/renderer3d/survivor3d.ts', 'utf8'); // survivor entry lives here
const fireSrc = readFileSync('src/renderer3d/fire3d.ts', 'utf8'); // fire-douse entry lives here (đợt 3)
const marketSrc = readFileSync('src/renderer3d/market3d.ts', 'utf8'); // market entry lives here (đợt 4)
const blackmarketSrc = readFileSync('src/renderer3d/blackmarket3d.ts', 'utf8'); // blackmarket entry lives here (đợt 5)
const boilwaterSrc = readFileSync('src/renderer3d/boilwater3d.ts', 'utf8'); // barrel-fill + scoop-water entries live here (đợt 4)
const preserveSrc = readFileSync('src/renderer3d/preserve3d.ts', 'utf8'); // drying-rack entry lives here (đợt 5)
const traps2Src = readFileSync('src/renderer3d/traps23d.ts', 'utf8'); // spike-pit + electric-fence entries live here (đợt 6)
const interiorSrc = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const newgameSrc = readFileSync('src/renderer3d/newgame3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');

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
const { BARRICADE3D, barricadeCheck, nearestWins, snapshotWallStore, wallsForZone, mergeWallSave, snapshotBarricadeStore, barricadesForZone, mergeBarricadeSave, mergeLegacyBarricadeSave, DOOR_HP_FULL, barricadeHint3D, tryDoorInteract3D, tryWindowInteract3D, tryClimbWindow3D } = B;
const { ZombieAi3D, ZAI } = Z;
const { prepareWallStoreForLoad, prepareBarricadeStoreForLoad } = N;

// --- Constants (vanilla B41, thu gọn cho 3D) ------------------------------
check('barricade: cửa tối đa 3 ván (giữ như cũ)', BARRICADE3D.doorMaxPlanks === 3, BARRICADE3D.doorMaxPlanks);
check('barricade: cửa sổ tối đa 2 ván/nhà', BARRICADE3D.windowMaxPlanks === 2, BARRICADE3D.windowMaxPlanks);
check('barricade: 2 đinh / ván (vanilla B41)', BARRICADE3D.nailsPerPlank === 2, BARRICADE3D.nailsPerPlank);
check('barricade: +10 XP Mộc / ván', BARRICADE3D.xpPerPlank === 10, BARRICADE3D.xpPerPlank);
check('barricade: ván 30 HP', BARRICADE3D.plankHp === 30, BARRICADE3D.plankHp);
check('barricade: HP ván khớp ZAI.plankHp (đợt 1)', BARRICADE3D.plankHp === ZAI.plankHp, `${BARRICADE3D.plankHp} vs ${ZAI.plankHp}`);
check('barricade: cửa 100 HP không đổi', ZAI.doorHp === 100, ZAI.doorHp);
check('barricade: walker 10 dmg/cú → 3 cú/ván', ZAI.bangDmg.walker === 10, ZAI.bangDmg.walker);

// --- barricadeCheck: đủ / thiếu đúng thứ ----------------------------------
const rich = { planks: 3, nails: 4, hammer: true };
check('check: đủ đồ thì đóng được', barricadeCheck(rich, 0, 3).ok === true, JSON.stringify(barricadeCheck(rich, 0, 3)));
check('check: đủ ván thì báo max', barricadeCheck(rich, 3, 3).ok === false && barricadeCheck(rich, 3, 3).missing === 'max', JSON.stringify(barricadeCheck(rich, 3, 3)));
check('check: hết ván thì báo plank', barricadeCheck({ ...rich, planks: 0 }, 0, 3).missing === 'plank', JSON.stringify(barricadeCheck({ ...rich, planks: 0 }, 0, 3)));
check('check: 1 đinh thì báo nails (cần 2)', barricadeCheck({ ...rich, nails: 1 }, 0, 3).missing === 'nails', JSON.stringify(barricadeCheck({ ...rich, nails: 1 }, 0, 3)));
check('check: không búa thì báo hammer', barricadeCheck({ ...rich, hammer: false }, 0, 3).missing === 'hammer', JSON.stringify(barricadeCheck({ ...rich, hammer: false }, 0, 3)));
check('check: thiếu ván báo ván trước đinh/búa', barricadeCheck({ planks: 0, nails: 0, hammer: false }, 0, 3).missing === 'plank', 'wrong priority');
check('check: cửa sổ max 2 (không phải 3)', barricadeCheck(rich, 2, BARRICADE3D.windowMaxPlanks).missing === 'max', JSON.stringify(barricadeCheck(rich, 2, 2)));

// --- nearestWins: vật gần nhất thắng ---------------------------------------
check('nearest: cửa gần hơn thì cửa thắng', nearestWins(1.2, 2.5) === 'door', nearestWins(1.2, 2.5));
check('nearest: tủ gần hơn thì tủ thắng', nearestWins(2.5, 1.2) === 'container', nearestWins(2.5, 1.2));
check('nearest: ngang nhau thì cửa thắng (lối thoát ưu tiên)', nearestWins(2.0, 2.0) === 'door', nearestWins(2.0, 2.0));

// --- Per-zone wall store (mẫu loop3-gen-vanish) -----------------------------
// Đặt 2 tường ở Hoàng Cầu, teleport sang Phố Cổ, quay lại: tường còn
// nguyên đúng chỗ; Phố Cổ không dính tường Hoàng Cầu; chơi mới dọn sạch.
check('store helpers exist (snapshot / forZone / merge)', typeof snapshotWallStore === 'function' && typeof wallsForZone === 'function' && typeof mergeWallSave === 'function', 'helpers missing');
{
  let store = [];
  store = snapshotWallStore(store, 'hoang-cau', [{ x: 10, z: -20, yaw: 0.5 }, { x: 12, z: -20, yaw: 1.57 }]);
  check('snapshot stores 2 walls with zone', store.length === 2 && store[0].zone === 'hoang-cau' && store[0].yaw === 0.5, JSON.stringify(store));
  store = snapshotWallStore(store, 'pho_co', []);
  check('other zone has no walls after teleport', wallsForZone(store, 'pho_co').length === 0, 'leaked across zones');
  check('store still holds the Hoàng Cầu walls', wallsForZone(store, 'hoang-cau').length === 2, 'lost on leave');
  const back = wallsForZone(store, 'hoang-cau');
  check('returning restores walls at the same spot + yaw', back.length === 2 && back[0].x === 10 && back[0].z === -20 && back[1].yaw === 1.57, JSON.stringify(back));
  store = snapshotWallStore(store, 'pho_co', [{ x: 5, z: 5, yaw: 0 }]);
  check('two zones keep their own walls', wallsForZone(store, 'hoang-cau').length === 2 && wallsForZone(store, 'pho_co').length === 1, JSON.stringify(store));
  // Re-snapshot một quận không động tới quận kia; tường dỡ đi thì
  // snapshot sau (live trống) xóa đúng quận đó.
  store = snapshotWallStore(store, 'hoang-cau', [{ x: 10, z: -20, yaw: 0.5 }]);
  check('re-snapshot replaces only that zone', wallsForZone(store, 'hoang-cau').length === 1 && wallsForZone(store, 'pho_co').length === 1, JSON.stringify(store));
  // Save cũ không `zone` thuộc về quận của save; trùng vị trí thì
  // snapshot live thắng (save không ghi đè); entry hỏng thì bỏ qua.
  let store2 = mergeWallSave([], [{ x: 1, z: 2, yaw: 0 }], 'ga_hanoi');
  check('old save entry without zone lands in the save zone', store2.length === 1 && store2[0].zone === 'ga_hanoi', JSON.stringify(store2));
  store2 = mergeWallSave(store2, [{ x: 1, z: 2, yaw: 0.9, zone: 'ga_hanoi' }], 'ga_hanoi');
  check('merge never overwrites the live snapshot with stale save yaw', store2.length === 1 && store2[0].yaw === 0, JSON.stringify(store2));
  const store3 = mergeWallSave([], [{ x: NaN, z: 1, yaw: 0 }, null, { x: 3, z: 4, yaw: 1, zone: 'bach_mai' }], 'hoang-cau');
  check('bad save entries are skipped', store3.length === 1 && store3[0].x === 3 && store3[0].zone === 'bach_mai', JSON.stringify(store3));
  // Chơi mới: freshStart dọn sạch, không snapshot lại tường live cũ.
  const fresh = prepareWallStoreForLoad([{ x: 1, z: 2, yaw: 0, zone: 'hoang-cau' }], 'hoang-cau', [{ x: 9, z: 9, yaw: 0 }], true);
  check('freshStart returns an empty store (no resurrection)', fresh.length === 0, JSON.stringify(fresh));
  const kept = prepareWallStoreForLoad([{ x: 1, z: 2, yaw: 0, zone: 'hoang-cau' }], 'hoang-cau', [{ x: 9, z: 9, yaw: 0 }], false);
  check('non-fresh snapshots the zone being left (replaces it)', kept.length === 1 && kept[0].x === 9 && kept[0].zone === 'hoang-cau', JSON.stringify(kept));
}

// --- Zombie window planks (runtime, zombieAi3d) ----------------------------
// Zombie đập cửa sổ nhà bIdx 9 đã chắn 2 ván: 6 cú walker (2 ván ×
// 3 cú × 1.1s) vỡ 2 ván TRƯỚC, rồi 3 cú nữa mới vỡ kính — kính không
// vỡ khi còn ván (kiểm tra thứ tự event).
{
  const ai = new ZombieAi3D();
  ai.setWindowPlanks(9, 2);
  const world = {
    playerX: 10, playerZ: 0, night: false, bleeding: false,
    playerMoving: false, playerRunning: false, playerInVehicle: false,
    isBlocked: (x) => x > 5,
    doorNear: () => null,
    doorPlanks: () => 0,
    windowPlanks: (b) => ai.windowState(b)?.planks ?? 0,
    doorPos: () => ({ x: 5, z: 8 }),
    wallTarget: (x) => (x > 4 ? { bIdx: 9 } : null),
  };
  const zb = { x: 0, z: 0, vx: 0, vz: 0, speed: 3.0, kind: 'walker', alive: true };
  const events = [];
  for (let f = 0; f < 160; f++) {
    const r = ai.step(0, zb, 0.1, world, [zb]);
    zb.x += r.dx; zb.z += r.dz;
    events.push(...r.events);
  }
  const wPlanks = events.filter((e) => e.type === 'windowPlankBroken');
  const smashed = events.filter((e) => e.type === 'windowSmashed');
  check('window: 2 ván vỡ trước kính (2 windowPlankBroken)', wPlanks.length === 2, `got ${wPlanks.length}`);
  check('window: kính vỡ sau khi hết ván', smashed.length === 1, `got ${smashed.length}`);
  check('window: ván vỡ TRƯỚC kính (thứ tự event)', wPlanks.length === 2 && smashed.length === 1 && events.indexOf(wPlanks[1]) < events.indexOf(smashed[0]), 'glass broke before planks');
  check('window: hết ván sau khi đập', (ai.windowState(9)?.planks ?? -1) === 0, JSON.stringify(ai.windowState(9)));
  // Serialize/load giữ tiến độ đập dở: 1 ván đã vỡ, ván còn lại
  // nguyên 30 HP; load vào AI mới thì zombie tiếp tục từ đó.
  const ai2 = new ZombieAi3D();
  ai2.setWindowPlanks(9, 2);
  const world2 = { ...world, windowPlanks: (b) => ai2.windowState(b)?.planks ?? 0 };
  const zb2 = { x: 0, z: 0, vx: 0, vz: 0, speed: 3.0, kind: 'walker', alive: true };
  const ev2 = [];
  for (let f = 0; f < 70; f++) {
    const r = ai2.step(0, zb2, 0.1, world2, [zb2]);
    zb2.x += r.dx; zb2.z += r.dz;
    ev2.push(...r.events);
    if (ev2.some((e) => e.type === 'windowPlankBroken')) break;
  }
  check('window: 1 ván vỡ sau ~3 cú + đi tới', ev2.filter((e) => e.type === 'windowPlankBroken').length === 1, `got ${ev2.filter((e) => e.type === 'windowPlankBroken').length}`);
  const saved = ai2.serializeWindows();
  check('window: serialize giữ 1 ván còn lại', saved.length === 1 && saved[0][0] === 9 && saved[0][1] === 1 && saved[0][2] === 30, JSON.stringify(saved));
  const ai3 = new ZombieAi3D();
  ai3.loadWindows(saved);
  check('window: load khôi phục đúng ván + HP', ai3.windowState(9)?.planks === 1 && ai3.windowState(9)?.plankHp === 30, JSON.stringify(ai3.windowState(9)));
  ai3.loadWindows(undefined);
  check('window: load save cũ (không có) thì không ván nào', ai3.windowState(9) === null, 'stale windows survived');
  // Không ván: kính vỡ sau 3 cú như cũ (không regression).
  const ai4 = new ZombieAi3D();
  const zb4 = { x: 0, z: 0, vx: 0, vz: 0, speed: 3.0, kind: 'walker', alive: true };
  const ev4 = [];
  for (let f = 0; f < 80; f++) {
    const r = ai4.step(0, zb4, 0.1, world, [zb4]);
    zb4.x += r.dx; zb4.z += r.dz;
    ev4.push(...r.events);
  }
  check('window: không ván thì kính vỡ sau 3 cú như cũ', ev4.some((e) => e.type === 'windowSmashed') && ev4.filter((e) => e.type === 'windowPlankBroken').length === 0, `smashed=${ev4.some((e) => e.type === 'windowSmashed')}`);
}

// --- Per-zone barricade/door store (loop9-barricade-zone) -----------------
// GỐC BUG: ván chắn cửa/cửa sổ + HP ván + HP cửa + cửa mở/vỡ key theo
// bIdx trần, loadZone reset() xóa sạch mỗi lần đổi quận, đường
// portal/teleport (restore === null) không khôi phục lại, autosave
// sau đó ghi đè save bằng danh sách trống. Store per-zone này (mẫu
// loop3-gen-vanish như máy phát/tường) mới là source of truth.
// Đặt ván ở Hoàng Cầu, teleport sang Phố Cổ rồi quay lại (2 lần):
// ván còn nguyên đúng số + đúng HP từng ván; Phố Cổ không dính ván
// Hoàng Cầu; cùng bIdx ở quận khác là nhà khác; load save giữa chừng
// vẫn còn; chơi mới dọn sạch; gỡ ván vẫn thu hồi đúng (wiring cũ giữ
// nguyên, xem dưới); save cũ 6 field bIdx trần vẫn đọc được.
const hasBarrStore = typeof snapshotBarricadeStore === 'function'
  && typeof barricadesForZone === 'function' && typeof mergeBarricadeSave === 'function'
  && typeof mergeLegacyBarricadeSave === 'function' && typeof prepareBarricadeStoreForLoad === 'function';
check('barricade store helpers exist (snapshot / forZone / merge / legacy / fresh)', hasBarrStore, 'helpers missing');
if (hasBarrStore) {
  const liveHC = [
    // Cửa bIdx 5: 2 ván, ván ngoài còn 17/30 HP (zombie đập dở), cửa còn 80/100 HP; cửa sổ bIdx 5: 1 ván nguyên.
    { bIdx: 5, doorPlanks: 2, doorPlankHp: 17, doorHp: 80, open: false, windowPlanks: 1, windowPlankHp: 30 },
    { bIdx: 7, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: true, windowPlanks: 0, windowPlankHp: 0 },
    { bIdx: 9, doorPlanks: 0, doorPlankHp: 0, doorHp: 0, open: true, windowPlanks: 0, windowPlankHp: 0 },
  ];
  let store = [];
  store = snapshotBarricadeStore(store, 'hoang-cau', liveHC);
  check('barricade snapshot stores door+window planks with HP', store.length === 3
    && store.find((e) => e.bIdx === 5)?.doorPlanks === 2 && store.find((e) => e.bIdx === 5)?.doorPlankHp === 17
    && store.find((e) => e.bIdx === 5)?.doorHp === 80 && store.find((e) => e.bIdx === 5)?.windowPlanks === 1
    && store.find((e) => e.bIdx === 9)?.doorHp === 0, JSON.stringify(store));
  store = snapshotBarricadeStore(store, 'pho_co', []);
  check('barricade: other zone has no barricades after teleport', barricadesForZone(store, 'pho_co').length === 0, 'leaked across zones');
  const hcBack = barricadesForZone(store, 'hoang-cau');
  check('barricade: Hoàng Cầu keeps planks + partial HP after leave', hcBack.length === 3
    && hcBack.find((e) => e.bIdx === 5)?.doorPlankHp === 17 && hcBack.find((e) => e.bIdx === 5)?.doorHp === 80
    && hcBack.find((e) => e.bIdx === 5)?.windowPlankHp === 30, JSON.stringify(hcBack));
  // Đổi quận lần 2: sang Phố Cổ đặt ván ở CÙNG bIdx 5 (nhà khác), quay lại HC rồi lại sang PC — mỗi quận giữ đúng ván của mình.
  store = snapshotBarricadeStore(store, 'pho_co', [{ bIdx: 5, doorPlanks: 3, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 }]);
  check('barricade: same bIdx in another zone is a different house', barricadesForZone(store, 'pho_co').find((e) => e.bIdx === 5)?.doorPlanks === 3
    && barricadesForZone(store, 'hoang-cau').find((e) => e.bIdx === 5)?.doorPlanks === 2, JSON.stringify(store));
  store = snapshotBarricadeStore(store, 'hoang-cau', liveHC);
  store = snapshotBarricadeStore(store, 'pho_co', [{ bIdx: 5, doorPlanks: 3, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 }]);
  check('barricade: survives a second zone switch (2 round trips)', barricadesForZone(store, 'hoang-cau').find((e) => e.bIdx === 5)?.doorPlankHp === 17
    && barricadesForZone(store, 'pho_co').find((e) => e.bIdx === 5)?.doorPlanks === 3, JSON.stringify(store));
  // Gỡ hết ván ở HC (live trống) → snapshot xóa đúng quận đó, PC còn nguyên.
  store = snapshotBarricadeStore(store, 'hoang-cau', []);
  check('barricade: re-snapshot with empty live clears only that zone', barricadesForZone(store, 'hoang-cau').length === 0 && barricadesForZone(store, 'pho_co').length === 1, JSON.stringify(store));
  // Save/load giữa chừng: JSON qua lại rồi merge vào store trống.
  const store2 = mergeBarricadeSave([], JSON.parse(JSON.stringify(store)), 'hoang-cau');
  check('barricade: save/load round-trip keeps zone + planks', store2.length === 1 && store2[0].zone === 'pho_co' && store2[0].bIdx === 5 && store2[0].doorPlanks === 3, JSON.stringify(store2));
  // Merge không ghi đè snapshot live (save cũ hơn) — ván PC đã bị đập dở còn 5 HP trong save thì live 30 HP thắng.
  const store3 = mergeBarricadeSave(store, [{ zone: 'pho_co', bIdx: 5, doorPlanks: 1, doorPlankHp: 5, doorHp: 50, open: false, windowPlanks: 0, windowPlankHp: 0 }], 'pho_co');
  check('barricade: merge never overwrites the live snapshot', store3.length === 1 && store3[0].doorPlanks === 3 && store3[0].doorPlankHp === 30 && store3[0].doorHp === 100, JSON.stringify(store3));
  // Entry không trạng thái / hỏng thì bỏ; số vượt trần thì clamp về trần vanilla.
  const store4 = mergeBarricadeSave([], [
    { zone: 'ga_hanoi', bIdx: 3, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 },
    { zone: 'ga_hanoi', bIdx: NaN, doorPlanks: 2, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 },
    null, [5, 2],
  ], 'ga_hanoi');
  check('barricade: stateless / bad entries are skipped', store4.length === 0, JSON.stringify(store4));
  const store5 = mergeBarricadeSave([], [{ zone: 'bach_mai', bIdx: 1, doorPlanks: 9, doorPlankHp: 999, doorHp: 500, open: false, windowPlanks: 9, windowPlankHp: 999 }], 'bach_mai');
  check('barricade: out-of-range values clamp to vanilla caps (3/2 ván, 30 HP, 100 HP)', store5.length === 1 && store5[0].doorPlanks === 3 && store5[0].doorPlankHp === 30 && store5[0].doorHp === 100 && store5[0].windowPlanks === 2 && store5[0].windowPlankHp === 30, JSON.stringify(store5));
  check('barricade: DOOR_HP_FULL matches ZAI.doorHp (100)', DOOR_HP_FULL === 100 && DOOR_HP_FULL === ZAI.doorHp, `${DOOR_HP_FULL} vs ${ZAI.doorHp}`);
  // Save cũ (6 field bIdx trần) gộp đúng quận của save; doorDamage thắng cặp barricades thường (nó mang HP đập dở).
  const legacy = { barricades: [[5, 2]], windowBarricades: [[5, 1]], doorDamage: [[5, 2, 17, 80]], windowDamage: [[5, 1, 30]], openDoors: [7], brokenDoors: [9] };
  const store6 = mergeLegacyBarricadeSave([], legacy, 'ga_hanoi');
  const e5 = store6.find((e) => e.bIdx === 5);
  check('barricade: legacy save folds into the save zone (planks + partial HP)', store6.length === 3 && store6.every((e) => e.zone === 'ga_hanoi')
    && e5?.doorPlanks === 2 && e5?.doorPlankHp === 17 && e5?.doorHp === 80 && e5?.windowPlanks === 1 && e5?.windowPlankHp === 30
    && store6.find((e) => e.bIdx === 7)?.open === true && store6.find((e) => e.bIdx === 9)?.doorHp === 0, JSON.stringify(store6));
  const store7 = mergeLegacyBarricadeSave(store6, { barricades: [[5, 1]], doorDamage: [[5, 1, 30, 100]] }, 'ga_hanoi');
  check('barricade: legacy merge never overwrites the live snapshot', store7.find((e) => e.bIdx === 5)?.doorPlanks === 2 && store7.find((e) => e.bIdx === 5)?.doorPlankHp === 17, JSON.stringify(store7));
  const store8 = mergeLegacyBarricadeSave([], { barricades: [], windowBarricades: [], doorDamage: [], windowDamage: [], openDoors: [], brokenDoors: [] }, 'hoang-cau');
  check('barricade: legacy merge of an empty old save adds nothing', store8.length === 0, JSON.stringify(store8));
  // Chơi mới: freshStart dọn sạch, không snapshot lại ván live cũ.
  const fresh = prepareBarricadeStoreForLoad(store, 'hoang-cau', liveHC, true);
  check('barricade: freshStart returns an empty store (no resurrection)', fresh.length === 0, JSON.stringify(fresh));
  const kept = prepareBarricadeStoreForLoad(store, 'pho_co', [{ bIdx: 5, doorPlanks: 1, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 }], false);
  check('barricade: non-fresh snapshots the zone being left (replaces it)', kept.length === 1 && kept[0].zone === 'pho_co' && kept[0].doorPlanks === 1, JSON.stringify(kept));
} else {
  // Fail-on-old: code cũ không có store helpers — đếm fail thay vì crash ở lần gọi đầu tiên.
  check('barricade snapshot stores door+window planks with HP', false, 'no helpers on old code');
  check('barricade: other zone has no barricades after teleport', false, 'no helpers on old code');
  check('barricade: Hoàng Cầu keeps planks + partial HP after leave', false, 'no helpers on old code');
  check('barricade: same bIdx in another zone is a different house', false, 'no helpers on old code');
  check('barricade: survives a second zone switch (2 round trips)', false, 'no helpers on old code');
  check('barricade: re-snapshot with empty live clears only that zone', false, 'no helpers on old code');
  check('barricade: save/load round-trip keeps zone + planks', false, 'no helpers on old code');
  check('barricade: merge never overwrites the live snapshot', false, 'no helpers on old code');
  check('barricade: stateless / bad entries are skipped', false, 'no helpers on old code');
  check('barricade: out-of-range values clamp to vanilla caps (3/2 ván, 30 HP, 100 HP)', false, 'no helpers on old code');
  check('barricade: DOOR_HP_FULL matches ZAI.doorHp (100)', false, 'no helpers on old code');
  check('barricade: legacy save folds into the save zone (planks + partial HP)', false, 'no helpers on old code');
  check('barricade: legacy merge never overwrites the live snapshot', false, 'no helpers on old code');
  check('barricade: legacy merge of an empty old save adds nothing', false, 'no helpers on old code');
  check('barricade: freshStart returns an empty store (no resurrection)', false, 'no helpers on old code');
  check('barricade: non-fresh snapshots the zone being left (replaces it)', false, 'no helpers on old code');
}

// --- Smashed windows per-zone (loop10-smashed-windows) --------------------
// GỐC BUG: kính vỡ chỉ sống trong zombieAi.smashedWindows (Set bIdx
// trần, resetDoors() xóa sạch mỗi lần đổi quận) — kính "lành lại"
// khi quay về, và bIdx trần của quận khác là nhà khác. Fix: kính vỡ
// là 1 field `smashed` trong BarricadeSave (cùng store per-zone như
// ván chắn đợt 9) — snapshot ghi, apply đặt lại vào zombieAi, save
// gom chung field `barricades`, save cũ không field thì kính lành
// (không bump v5), chơi mới dọn sạch. Luật vanilla B41 không đổi:
// zombie đập vỡ từng ván rồi mới tới kính (đã kiểm ở trên).
if (hasBarrStore) {
  // Entry CHỈ có kính vỡ (không ván, cửa nguyên, cửa đóng) vẫn là
  // state — snapshot phải giữ, không thì kính lành lại khi đổi quận.
  const smashedOnly = [
    { bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: true },
  ];
  let sStore = snapshotBarricadeStore([], 'hoang-cau', smashedOnly);
  check('smashed: snapshot keeps a smashed-only entry (glass is state)', sStore.length === 1 && sStore[0].smashed === true && sStore[0].bIdx === 12, JSON.stringify(sStore));
  sStore = snapshotBarricadeStore(sStore, 'pho_co', []);
  check('smashed: glass stays broken after leaving the zone', barricadesForZone(sStore, 'hoang-cau').length === 1
    && barricadesForZone(sStore, 'hoang-cau')[0]?.smashed === true, JSON.stringify(sStore));
  check('smashed: other zone has no smashed glass after teleport', barricadesForZone(sStore, 'pho_co').length === 0, 'leaked across zones');
  // Cùng bIdx ở quận khác là nhà khác: vỡ ở HC, lành ở PC.
  sStore = snapshotBarricadeStore(sStore, 'pho_co', [{ bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false }]);
  check('smashed: same bIdx in another zone is a different house (intact there)', barricadesForZone(sStore, 'pho_co').length === 0
    && barricadesForZone(sStore, 'hoang-cau')[0]?.smashed === true, JSON.stringify(sStore));
  // Vỡ kính + ván cửa cùng nhà: snapshot giữ cả hai, quay lại còn cả hai.
  sStore = snapshotBarricadeStore(sStore, 'hoang-cau', [
    { bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: true },
    { bIdx: 14, doorPlanks: 2, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false },
  ]);
  sStore = snapshotBarricadeStore(sStore, 'pho_co', []);
  sStore = snapshotBarricadeStore(sStore, 'hoang-cau', [
    { bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: true },
    { bIdx: 14, doorPlanks: 2, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false },
  ]);
  check('smashed: survives a second zone switch with planks intact', barricadesForZone(sStore, 'hoang-cau').length === 2
    && barricadesForZone(sStore, 'hoang-cau').find((e) => e.bIdx === 12)?.smashed === true
    && barricadesForZone(sStore, 'hoang-cau').find((e) => e.bIdx === 14)?.doorPlanks === 2, JSON.stringify(sStore));
  // Save/load giữa chừng: JSON qua lại rồi merge — kính vỡ còn nguyên.
  const sStore2 = mergeBarricadeSave([], JSON.parse(JSON.stringify(sStore)), 'hoang-cau');
  check('smashed: save/load round-trip keeps smashed glass', sStore2.length === 2
    && sStore2.find((e) => e.bIdx === 12)?.smashed === true && sStore2.find((e) => e.bIdx === 12)?.zone === 'hoang-cau', JSON.stringify(sStore2));
  // Merge không ghi đè snapshot live: save cũ hơn nói kính lành thì live vỡ thắng.
  const sStore3 = mergeBarricadeSave(sStore, [{ zone: 'hoang-cau', bIdx: 12, doorPlanks: 0, doorPlankHp: 0, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0, smashed: false }], 'hoang-cau');
  check('smashed: merge never overwrites the live snapshot (stale intact loses)', sStore3.find((e) => e.bIdx === 12)?.smashed === true, JSON.stringify(sStore3));
  // Entry cũ không có field `smashed` → kính lành (mặc định false).
  const sStore4 = mergeBarricadeSave([], [{ zone: 'ga_hanoi', bIdx: 3, doorPlanks: 1, doorPlankHp: 30, doorHp: 100, open: false, windowPlanks: 0, windowPlankHp: 0 }], 'ga_hanoi');
  check('smashed: old entry without the field loads as intact glass', sStore4.length === 1 && sStore4[0].smashed === false, JSON.stringify(sStore4));
  // Save cũ (6 field bIdx trần) không có thông tin kính vỡ → lành.
  const sStore5 = mergeLegacyBarricadeSave([], { barricades: [[5, 2]], windowBarricades: [[5, 1]], doorDamage: [[5, 2, 17, 80]], windowDamage: [[5, 1, 30]], openDoors: [7], brokenDoors: [9] }, 'ga_hanoi');
  check('smashed: legacy save folds with glass intact (no smashed info in old saves)', sStore5.length === 3 && sStore5.every((e) => e.smashed === false), JSON.stringify(sStore5));
  // Chơi mới: freshStart dọn sạch cả kính vỡ, không snapshot lại.
  const sFresh = prepareBarricadeStoreForLoad(sStore, 'hoang-cau', smashedOnly, true);
  check('smashed: freshStart returns an empty store (broken glass does not resurrect)', sFresh.length === 0, JSON.stringify(sFresh));
  const sKept = prepareBarricadeStoreForLoad(sStore, 'hoang-cau', smashedOnly, false);
  check('smashed: non-fresh snapshots the smashed glass of the zone being left', sKept.some((e) => e.zone === 'hoang-cau' && e.bIdx === 12 && e.smashed === true), JSON.stringify(sKept));
  // AI-level: zombie đập vỡ kính, giả lập đổi quận (resetDoors xóa
  // live view) rồi đặt lại từ store — zombie quay về KHÔNG đập lại
  // kính đó mà đi vòng ra cửa.
  {
    const ai = new ZombieAi3D();
    const hasSmash = typeof ai.applySmashedWindow === 'function'
      && typeof ai.isWindowSmashed === 'function' && typeof ai.smashedWindowEntries === 'function';
    check('smashed: applySmashedWindow/isWindowSmashed/smashedWindowEntries exist', hasSmash, 'smash methods missing');
    if (hasSmash) {
      check('smashed: fresh AI has no smashed glass', ai.isWindowSmashed(9) === false && ai.smashedWindowEntries().length === 0, 'stale glass on fresh AI');
      ai.applySmashedWindow(9);
      check('smashed: apply marks the glass broken', ai.isWindowSmashed(9) === true && ai.smashedWindowEntries().includes(9), JSON.stringify(ai.smashedWindowEntries()));
      ai.applySmashedWindow(-1);
      ai.applySmashedWindow(NaN);
      check('smashed: apply ignores invalid bIdx', ai.smashedWindowEntries().length === 1, JSON.stringify(ai.smashedWindowEntries()));
      ai.resetDoors();
      check('smashed: resetDoors clears smashed glass (loadZone wipe)', ai.isWindowSmashed(9) === false && ai.smashedWindowEntries().length === 0, 'glass survived resetDoors');
      ai.applySmashedWindow(9);
      const worldS = {
        playerX: 10, playerZ: 0, night: false, bleeding: false,
        playerMoving: false, playerRunning: false, playerInVehicle: false,
        isBlocked: (x) => x > 5,
        doorNear: () => null,
        doorPlanks: () => 0,
        windowPlanks: (b) => ai.windowState(b)?.planks ?? 0,
        doorPos: () => ({ x: 5, z: 8 }),
        wallTarget: (x) => (x > 4 ? { bIdx: 9 } : null),
      };
      const zbS = { x: 0, z: 0, vx: 0, vz: 0, speed: 3.0, kind: 'walker', alive: true };
      const evS = [];
      const statesS = new Set();
      let maxZ = 0;
      for (let f = 0; f < 100; f++) {
        const r = ai.step(0, zbS, 0.1, worldS, [zbS]);
        zbS.x += r.dx; zbS.z += r.dz;
        evS.push(...r.events);
        statesS.add(r.state);
        maxZ = Math.max(maxZ, zbS.z);
      }
      check('smashed: restored glass is never re-smashed (no second windowSmashed)', !evS.some((e) => e.type === 'windowSmashed'), `got ${evS.filter((e) => e.type === 'windowSmashed').length}`);
      check('smashed: zombie never re-enters bangWindow on restored glass', !statesS.has('bangWindow'), [...statesS].join(','));
      // Đi vòng ra cửa (5,8): z tăng rõ rệt giữa chừng; sau đó mock
      // doorNear() luôn null nên nó quay lại tường — chỉ đo đỉnh z.
      check('smashed: zombie detours toward the door (max z > 1)', maxZ > 1, `maxZ=${maxZ.toFixed(1)}`);
    } else {
      check('smashed: fresh AI has no smashed glass', false, 'no smash methods on old code');
      check('smashed: apply marks the glass broken', false, 'no smash methods on old code');
      check('smashed: apply ignores invalid bIdx', false, 'no smash methods on old code');
      check('smashed: resetDoors clears smashed glass (loadZone wipe)', false, 'no smash methods on old code');
      check('smashed: restored glass is never re-smashed (no second windowSmashed)', false, 'no smash methods on old code');
      check('smashed: zombie never re-enters bangWindow on restored glass', false, 'no smash methods on old code');
      check('smashed: zombie detours toward the door (max z > 1)', false, 'no smash methods on old code');
    }
  }
} else {
  check('smashed: snapshot keeps a smashed-only entry (glass is state)', false, 'no helpers on old code');
  check('smashed: glass stays broken after leaving the zone', false, 'no helpers on old code');
  check('smashed: other zone has no smashed glass after teleport', false, 'no helpers on old code');
  check('smashed: same bIdx in another zone is a different house (intact there)', false, 'no helpers on old code');
  check('smashed: survives a second zone switch with planks intact', false, 'no helpers on old code');
  check('smashed: save/load round-trip keeps smashed glass', false, 'no helpers on old code');
  check('smashed: merge never overwrites the live snapshot (stale intact loses)', false, 'no helpers on old code');
  check('smashed: old entry without the field loads as intact glass', false, 'no helpers on old code');
  check('smashed: legacy save folds with glass intact (no smashed info in old saves)', false, 'no helpers on old code');
  check('smashed: freshStart returns an empty store (broken glass does not resurrect)', false, 'no helpers on old code');
  check('smashed: non-fresh snapshots the smashed glass of the zone being left', false, 'no helpers on old code');
  check('smashed: applySmashedWindow/isWindowSmashed/smashedWindowEntries exist', false, 'no helpers on old code');
  check('smashed: fresh AI has no smashed glass', false, 'no helpers on old code');
  check('smashed: apply marks the glass broken', false, 'no helpers on old code');
  check('smashed: apply ignores invalid bIdx', false, 'no helpers on old code');
  check('smashed: resetDoors clears smashed glass (loadZone wipe)', false, 'no helpers on old code');
  check('smashed: restored glass is never re-smashed (no second windowSmashed)', false, 'no helpers on old code');
  check('smashed: zombie never re-enters bangWindow on restored glass', false, 'no helpers on old code');
  check('smashed: zombie detours to the door instead (heads +z)', false, 'no helpers on old code');
}
check('main3d: liveBarricades collects smashed glass from zombieAi', /for \(const k of zombieAi\.smashedWindowEntries\(\)\) bIdxs\.add\(k\);/.test(mainSrc) && /smashed: zombieAi\.isWindowSmashed\(bIdx\)/.test(mainSrc), 'liveBarricades misses smashed glass');
check('main3d: applyBarricadesForZone restores smashed glass into zombieAi', /if \(e\.smashed\) zombieAi\.applySmashedWindow\(e\.bIdx\);/.test(mainSrc), 'no smashed re-apply');
check('build3d: save fragment serialises barricades as one per-zone field (smashed rides along) (S8)', /barricades: h\.store\(\)/.test(buildSrc) && mainSrc.includes('registerBarricadeSave();'), 'barricade save field missing');

// --- Zombie AI: apply per-zone door/window state (loop9) -------------------
// Cửa zombie đập dở (doorHp < 100, chưa có ván) cũng phải sống qua đổi
// quận — AI map là live view của quận hiện tại, store mới là truth.
{
  const ai = new ZombieAi3D();
  const hasApply = typeof ai.applyDoorState === 'function' && typeof ai.applyWindowState === 'function'
    && typeof ai.doorEntries === 'function' && typeof ai.windowEntries === 'function';
  check('ai: applyDoorState/applyWindowState + door/windowEntries exist', hasApply, 'apply methods missing');
  if (hasApply) {
    ai.applyDoorState(5, 2, 17, 80);
    check('ai: applyDoorState restores planks + partial HP', ai.doorState(5)?.planks === 2 && ai.doorState(5)?.plankHp === 17 && ai.doorState(5)?.doorHp === 80, JSON.stringify(ai.doorState(5)));
    ai.applyDoorState(6, 0, 0, 100);
    check('ai: applyDoorState with no state leaves no entry', ai.doorState(6) === null, 'stale door survived');
    ai.applyDoorState(9, 0, 0, 0);
    check('ai: applyDoorState restores a broken door', ai.isDoorBroken(9) === true, 'broken door lost');
    ai.applyDoorState(11, 0, 0, 40);
    check('ai: doorEntries exposes a half-broken door (no planks) for the snapshot', ai.doorEntries().some(([k, d]) => k === 11 && d.doorHp === 40), JSON.stringify(ai.doorEntries()));
    ai.applyWindowState(5, 1, 12);
    check('ai: applyWindowState restores window planks + HP', ai.windowState(5)?.planks === 1 && ai.windowState(5)?.plankHp === 12, JSON.stringify(ai.windowState(5)));
    ai.applyWindowState(5, 0, 0);
    check('ai: applyWindowState with 0 planks clears the entry', ai.windowState(5) === null, 'stale window survived');
  } else {
    check('ai: applyDoorState restores planks + partial HP', false, 'no apply methods on old code');
    check('ai: applyDoorState with no state leaves no entry', false, 'no apply methods on old code');
    check('ai: applyDoorState restores a broken door', false, 'no apply methods on old code');
    check('ai: doorEntries exposes a half-broken door (no planks) for the snapshot', false, 'no apply methods on old code');
    check('ai: applyWindowState restores window planks + HP', false, 'no apply methods on old code');
    check('ai: applyWindowState with 0 planks clears the entry', false, 'no apply methods on old code');
  }
}

// --- Scene wiring (source greps) -------------------------------------------
const idx = (sub) => mainSrc.indexOf(sub);
check('main3d: imports wall store + barricade rules from build3d', /from '\.\/build3d'/.test(mainSrc) && /mergeWallSave/.test(buildSrc) && /barricadeCheck/.test(mainSrc) && /nearestWins/.test(mainSrc), 'build3d import missing');
check('build3d: save fragment snapshots live walls into the store first (S8)', /snapshotWallStore\(h\.store\(\), ctx\.zoneSlug, h\.live\(\)\)/.test(buildSrc), 'save does not snapshot walls');
check('build3d: save fragment stores walls per-zone (all zones, with zone) (S8)', /walls: h\.store\(\)\.map\(\(w\) => \(\{[^{}]*zone: w\.zone/.test(buildSrc), 'walls not saved per-zone');
check('main3d: flat wall save is gone (no fxMgr.walls.map in save)', !/walls: fxMgr\.walls\.map/.test(mainSrc), 'flat save still present');
check('main3d: loadZone snapshots the zone being left (freshStart-gated) before clearAll',
  idx('placedWalls = prepareWallStoreForLoad(placedWalls, prevZone, liveWalls(), freshStart)') >= 0
  && idx('placedWalls = prepareWallStoreForLoad(placedWalls, prevZone, liveWalls(), freshStart)') < idx('fxMgr.clearAll()'),
  'wall snapshot gate missing or after clearAll');
check('build3d: load fragment merges the save walls into the store (S8)', /mergeWallSave\(h\.store\(\), data\.walls, ctx\.saveZone\)/.test(buildSrc), 'walls not merged on load');
check('main3d: re-place runs for the entered zone (both restore paths)', /for \(const w of wallsForZone\(placedWalls, fileSlug\)\) fxMgr\.placeWall\(w\.x, w\.z, w\.yaw\)/.test(mainSrc), 'no per-zone wall re-place');
check('main3d: fresh character clears the wall store', /placedWalls = \[\];/.test(mainSrc), 'wall store not cleared on new character');
check('main3d: no new save field / no version bump', /v: 5/.test(mainSrc) && !/saveVersion/.test(mainSrc), 'save shape changed');
check('newgame3d: prepareWallStoreForLoad exists (freshStart skips snapshot)', /export function prepareWallStoreForLoad/.test(newgameSrc) && /if \(freshStart\) return \[\];/.test(newgameSrc), 'helper missing');
// --- Barricade depth wiring ---
check('main3d: barricading spends 1 plank + 2 nails', /removeItem\('plank', 1\)/.test(mainSrc) && /removeItem\('nails', BARRICADE3D\.nailsPerPlank\)/.test(mainSrc), 'nail cost missing');
check('main3d: barricading requires a hammer in the bag', /hammer: countItem\('hammer'\) > 0/.test(mainSrc), 'hammer check missing');
check('main3d: barricading grants +10 XP Mộc (carpentry)', /addXp\('carpentry', BARRICADE3D\.xpPerPlank\)/.test(mainSrc), 'barricade XP missing');
check('main3d: unbarricading returns the plank (nails lost)', (() => {
  // S6a: tryDoorInteract/tryWindowInteract moved to build3d.ts
  // (tryDoorInteract3D / tryWindowInteract3D) — scope to the two
  // unbarricade paths there (addItem('nails') exists elsewhere —
  // rain-barrel dismantle refunds its own nails).
  const door = buildSrc.slice(buildSrc.indexOf('export function tryDoorInteract3D'), buildSrc.indexOf('export function tryClimbWindow3D'));
  const win = buildSrc.slice(buildSrc.indexOf('export function tryWindowInteract3D'), buildSrc.indexOf('export function registerDoorInteracts'));
  return door.includes("addItem('plank', 1)") && !door.includes("addItem('nails'")
    && win.includes("addItem('plank', 1)") && !win.includes("addItem('nails'");
})(), 'plank refund / nail loss wrong');
check('main3d: [B] dispatches door first, window second', /function tryBarricade\(\): void \{[\s\S]*?findNearestDoor\(currentMap\)[\s\S]*?findNearestWindow\(currentMap\)/.test(mainSrc), 'no [B] dispatcher');
check('main3d: KeyB calls the dispatcher (not door-only)', /if \(e\.code === kb\(\)\.barricade\) tryBarricade\(\);/.test(mainSrc), 'KeyB still door-only');
check('main3d: window barricade uses the shared doBarricade', /doBarricade\('window', near\.bIdx, cur, BARRICADE3D\.windowMaxPlanks\)/.test(mainSrc) && /doBarricade\('door', near\.bIdx, cur, BARRICADE3D\.doorMaxPlanks\)/.test(mainSrc), 'window does not share the door mechanism');
check('main3d: zombie AI gets window planks in the world', /windowPlanks: \(bIdx\) => interiorMgr\.windowBarricades\.get\(bIdx\) \?\? 0/.test(mainSrc), 'AI world missing windowPlanks');
check('main3d: window plank broken syncs interior + AI + toast', /ev\.type === 'windowPlankBroken'/.test(mainSrc) && /Ván chắn cửa sổ bị zombie đập vỡ/.test(mainSrc), 'windowPlankBroken not handled');
check('build3d: window barricades saved per-zone (one field, all zones) (S8)', /barricades: h\.store\(\)/.test(buildSrc)
  && !/windowBarricades: \[\.\.\.interiorMgr\.windowBarricades\.entries\(\)\]/.test(mainSrc)
  && !/doorDamage: zombieAi\.serializeDoors\(\)/.test(mainSrc) && !/windowDamage: zombieAi\.serializeWindows\(\)/.test(mainSrc)
  && !/openDoors: \[\.\.\.interiorMgr\.openDoors\]/.test(mainSrc) && !/brokenDoors: \[\.\.\.interiorMgr\.brokenDoors\]/.test(mainSrc),
  'flat bIdx save still present or per-zone save missing');
check('build3d: save fragment snapshots live barricades into the store first (S8)', /snapshotBarricadeStore\(h\.store\(\), ctx\.zoneSlug, h\.live\(\)\)/.test(buildSrc), 'save does not snapshot barricades');
check('build3d: barricades restored per-zone (new save + legacy fold, no direct bIdx restore) (S8)', /mergeBarricadeSave\(h\.store\(\), data\.barricades, ctx\.saveZone\)/.test(buildSrc)
  && /mergeLegacyBarricadeSave\(s, data, ctx\.saveZone\)/.test(buildSrc)
  && !/interiorMgr\.barricades\.set\(k, v\)/.test(mainSrc) && !/zombieAi\.loadDoors\(restore\.doorDamage\)/.test(mainSrc) && !/zombieAi\.loadWindows\(restore\.windowDamage\)/.test(mainSrc), 'barricade restore missing or old direct restore still present');
check('main3d: loadZone snapshots the zone being left (freshStart-gated) before clearAll',
  idx('barricadeStore = prepareBarricadeStoreForLoad(barricadeStore, prevZone, liveBarricades(), freshStart)') >= 0
  && idx('barricadeStore = prepareBarricadeStoreForLoad(barricadeStore, prevZone, liveBarricades(), freshStart)') < idx('fxMgr.clearAll()'),
  'barricade snapshot gate missing or after clearAll');
check('main3d: re-apply runs for the entered zone (both restore paths)', /applyBarricadesForZone\(barricadesForZone\(barricadeStore, fileSlug\)\)/.test(mainSrc), 'no per-zone barricade re-apply');
check('main3d: fresh character clears the barricade store', /barricadeStore = \[\];/.test(mainSrc), 'barricade store not cleared on new character');
check('newgame3d: prepareBarricadeStoreForLoad exists (freshStart skips snapshot)', /export function prepareBarricadeStoreForLoad/.test(newgameSrc) && /if \(freshStart\) return \[\];/.test(newgameSrc), 'helper missing');
check('interior3d: windowBarricades map exists + reset clears it', /public windowBarricades = new Map<number, number>\(\);/.test(interiorSrc) && /this\.windowBarricades\.clear\(\);/.test(interiorSrc), 'windowBarricades missing');
// --- Door prompt: planks + exact missing item ---
// S4: the door/window prompt text now lives in the door/window
// registry entries (registerAllInteracts), not in doorPromptText /
// windowPromptText locals — the text itself is unchanged.
// S6a: those entries live in build3d.ts (registerDoorInteracts /
// registerWindowInteracts), prompts use barricadeHint3D.
check('build3d: door entry prompt shows plank count + what is missing', /id: 'door', priority: 50/.test(buildSrc) && /Gỡ ván \(\$\{doorBars\}\/\$\{BARRICADE3D\.doorMaxPlanks\}\)/.test(buildSrc) && /barricadeHint3D\(ctx\.countItem, doorBars, BARRICADE3D\.doorMaxPlanks\)/.test(buildSrc), 'door prompt has no hint');
check('build3d: window entry prompt shows plank count + what is missing', /id: 'window-unboard', priority: 55/.test(buildSrc) && /Gỡ ván cửa sổ \(\$\{windowBars\}\/\$\{BARRICADE3D\.windowMaxPlanks\}\)/.test(buildSrc) && /barricadeHint3D\(ctx\.countItem, windowBars, BARRICADE3D\.windowMaxPlanks\)/.test(buildSrc), 'window prompt has no hint');
// --- Door-vs-container: nearest wins, prompt + handler agree ---
// S4: the doorFirst rule moved into the registry band
// (interact3d.ts pickBandWinner, using nearestWins) — prompt and
// handler share the same resolve, so they cannot diverge anymore.
// S5: the trap entry moved to forage3d.ts (registerTrapInteracts) —
// merge both tables, sort by priority, like check_prompt3d.mjs.
// S6a: container moved to loot3d.ts, door/window to build3d.ts,
// stairs to multifloor3d.ts — merge all tables.
// S6b: npc to barter3d.ts, dog to dog3d.ts, vehicle to vehicles3d.ts.
// S6c1: trader to trader3d.ts, radioquest to radioquest3d.ts, escape
// to escape3d.ts, bunker to world3d.ts, police-radio to radio3d.ts,
// portal to weather3d.ts, generator to generator3d.ts.
// S6c2: supply-crate to supplydrop3d.ts, fishing-reel/farm/
// fishing-cast to farming3d.ts, rain-barrel to rainbarrel3d.ts,
// butcher to animals3d.ts, campfire to cooking3d.ts, corpse/
// alarm to pillar2_3d.ts (forage already in forage3d.ts).
const regPairs = [
  ...mainSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...forageSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...lootSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...buildSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...multifloorSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barterSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...dogSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...catSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...chickenSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...vehiclesSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...traderSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radioquestSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...escapeSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...worldSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radioSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...weatherSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...generatorSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...supplydropSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...farmingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...rainbarrelSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...animalsSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...cookingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...pillar2Src.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...sheetropeSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...fuelSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...survivorSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...fireSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...marketSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...blackmarketSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...boilwaterSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...preserveSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...traps2Src.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]).sort((a, b) => a[1] - b[1]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
check('registry: door/container/crate form the nearest band (40/45/50)',
  pri('container') === 40 && pri('supply-crate') === 45 && pri('door') === 50
  && /id: 'container', priority: 40, group: 'container', radius: 2\.8, tieBreak: 'nearest'/.test(lootSrc)
  && /id: 'door', priority: 50, group: 'door', radius: DOOR_REACH, tieBreak: 'nearest'/.test(buildSrc),
  `priorities container/supply-crate/door = ${pri('container')}/${pri('supply-crate')}/${pri('door')}`);
check('interact3d: band winner uses nearestWins (door wins ties) + crate distance',
  /nearestWins\(door\.target\.dist, cont\.target\.dist\)/.test(interactSrc) && /door\.target\.dist <= crate\.target\.dist/.test(interactSrc), 'doorFirst rule missing in pickBandWinner');
check('registry: door entry act opens/closes via tryDoorInteract3D',
  /id: 'door', priority: 50/.test(buildSrc) && buildSrc.includes('act: (_t, ctx) => { tryDoorInteract3D(ctx); }'), 'door act missing');
// --- [E] order is otherwise untouched ---------------------------------------
// trader 0 -> quest 0b -> NPC 1 -> bunker -> radio -> portal -> generator
// -> container 4 -> crate 4b -> door 5 -> window 5b -> fish/vehicle/
// trap 8 -> barrel 8b -> butcher 8c -> farm 9 -> forage -> fish -> fire.
// S4: order now lives in the registry priorities (one table), not in
// a chain of if/return blocks — prompt and handler read the same table.
{
  const order = [
    ['trader', 0], ['market', 1], ['blackmarket', 2], ['radioquest', 5], ['escape', 6], ['survivor', 7], ['npc', 10], ['dog-fetch', 14], ['dog', 15], ['cat', 16], ['chicken', 17],
    ['bunker', 20], ['police-radio', 25], ['portal', 30], ['generator', 35],
    ['container', 40], ['supply-crate', 45], ['door', 50], ['fuel-pump', 51], ['sheet-rope', 54], ['window-unboard', 55],
    ['stairs', 58], ['fishing-reel', 60], ['vehicle', 70], ['trap', 80],
    ['barrel-fill', 84], ['rain-barrel', 85], ['drying-rack', 86], ['fire-douse', 87], ['butcher', 88], ['campfire', 89], ['farm', 90],
    ['chicken-coop', 91], ['spike-pit', 92], ['electric-fence', 93], ['forage', 95], ['corpse', 96], ['alarm', 97], ['scoop-water', 99], ['fishing-cast', 100],
  ];
  let okOrder = regPairs.length === order.length;
  for (let i = 0; okOrder && i < order.length; i++) {
    if (regPairs[i][0] !== order[i][0] || regPairs[i][1] !== order[i][1]) okOrder = false;
  }
  check('[E] order kept: trader -> market -> blackmarket -> quest -> escape -> survivor -> npc -> dog-fetch -> dog -> cat -> chicken -> bunker -> radio -> portal -> generator -> container -> crate -> door -> fuel-pump -> sheet-rope -> window -> stairs -> reel -> vehicle -> trap -> barrel-fill -> barrel -> rack -> butcher -> campfire -> farm -> chicken-coop -> spike-pit -> electric-fence -> forage -> corpse -> alarm -> scoop-water -> fish', okOrder, `got ${JSON.stringify(regPairs)}`);
}

// --- S6a: mock-host tests for tryDoorInteract3D / tryWindowInteract3D ------
// Same pattern as S5's mock-host tests in check_forage3d.mjs: a fake
// HouseInteractHost records every call, so the moved [E] logic runs
// in node without a browser. The host mirrors main3d's bindings.
const makeHouseWorld = (over = {}) => {
  const state = {
    doorBars: 0, windowBars: 0, broken: false, open: false,
    smashed: false, inside: false, stair: false, shards: false,
    floor: 0, shift: false, blocked: false,
    door: { bIdx: 3, dist: 1.0 }, window: { bIdx: 3, dist: 1.0 },
    toasts: [], noises: [], wounds: [], items: new Map([['plank', 5], ['nails', 10], ['hammer', 1]]),
    pos: { x: 0, z: 0 }, planks: { door: 0, window: 0 }, alarm: null,
    clockMin: 0, persisted: 0, hud: 0, tut: -1, refreshed: 0,
    ...over,
  };
  const host = {
    blocked: () => state.blocked,
    nearestDoor: () => state.door,
    nearestWindow: () => state.window,
    nearestStairwell: () => (state.stair ? { bIdx: 3, d: 1.0 } : null),
    doorBars: () => state.doorBars,
    windowBars: () => state.windowBars,
    doorBroken: () => state.broken,
    doorOpen: () => state.open,
    setDoorBars: (_b, n) => { state.doorBars = n; },
    setWindowBars: (_b, n) => { state.windowBars = n; },
    setDoorPlanks: (_b, n) => { state.planks.door = n; },
    setWindowPlanks: (_b, n) => { state.planks.window = n; },
    setDoorOpen: (_b, o) => { state.open = o; },
    refreshDoors: () => { state.refreshed++; },
    emitNoise: (x, z, r) => { state.noises.push(r); },
    addItem: (id, qty) => { state.items.set(id, (state.items.get(id) ?? 0) + qty); return true; },
    toast: (m) => { state.toasts.push(m); },
    syncHud: () => { state.hud++; },
    persist: () => { state.persisted++; state.hud++; },
    buildingName: () => 'Nhà 12',
    completeTut: (n) => { state.tut = n; },
    playSwing: () => { state.swing = true; },
    playHurt: () => { state.hurt = true; },
    windowSmashed: () => state.smashed,
    smashWindow: () => { state.smashed = true; },
    isInsideBuilding: () => state.inside,
    triggerAlarm: (_b, _x, _z, why) => { state.alarm = why; },
    advanceClock: (m) => { state.clockMin += m; },
    shardsCleared: () => state.shards,
    clearShards: () => { state.shards = true; },
    buildingPoly: () => [[-5, -5], [5, -5], [5, 5], [-5, 5]],
    isBlocked: () => false,
    setPlayerPos: (x, z) => { state.pos = { x, z }; },
    addScratchWound: (part) => { state.wounds.push(part); },
  };
  const ctx = {
    px: 0, pz: 0, floor: state.floor, day: 1, gameMinutes: 540, nowMs: 100000,
    fishing: null, shiftHeld: !!state.shift, countItem: (id) => state.items.get(id) ?? 0,
    house: host,
  };
  return { state, host, ctx };
};
{
  const w = makeHouseWorld({ doorBars: 2 });
  check('S6a door: unbarricade removes 1 bar + refunds plank, no nails back',
    tryDoorInteract3D(w.ctx) === true && w.state.doorBars === 1 && (w.state.items.get('plank') ?? 0) === 6 && w.state.planks.door === 1 && w.state.toasts.join(' ').includes('còn 1/3'), '');
  const wb = makeHouseWorld({ broken: true });
  check('S6a door: broken door toasts and does nothing else',
    tryDoorInteract3D(wb.ctx) === true && wb.state.open === false && wb.state.toasts.join(' ').includes('đập vỡ nát'), '');
  const wo = makeHouseWorld({ open: false });
  check('S6a door: closed door opens (+tut 0, building name in toast)',
    tryDoorInteract3D(wo.ctx) === true && wo.state.open === true && wo.state.tut === 0 && wo.state.toasts.join(' ').includes('Nhà 12'), '');
  const wc = makeHouseWorld({ open: true });
  check('S6a door: open door closes',
    tryDoorInteract3D(wc.ctx) === true && wc.state.open === false && wc.state.toasts.join(' ').includes('Đã đóng cửa'), '');
  const wn = makeHouseWorld({ door: null });
  check('S6a door: no door in reach -> false', tryDoorInteract3D(wn.ctx) === false, '');
  const wblk = makeHouseWorld({ blocked: true });
  check('S6a door: blocked (no map) -> false', tryDoorInteract3D(wblk.ctx) === false, '');
  const wu = makeHouseWorld({ windowBars: 1 });
  check('S6a window: unbarricade removes 1 window bar + refunds plank',
    tryWindowInteract3D(wu.ctx) === true && wu.state.windowBars === 0 && (wu.state.items.get('plank') ?? 0) === 6 && wu.state.planks.window === 0, '');
  const ws = makeHouseWorld({ stair: true });
  check('S6a window: at stairs with no bars -> false (stairs owns [E])',
    tryWindowInteract3D(ws.ctx) === false, '');
  const wf = makeHouseWorld({ inside: false, window: { bIdx: 3, dist: 2.0 } });
  check('S6a window: outside + far from wall -> false (no random smash)',
    tryWindowInteract3D(wf.ctx) === false && wf.state.smashed === false, '');
  const wi = makeHouseWorld({ inside: true });
  check('S6a window: inside + intact glass -> smashes + triggers alarm + persists',
    tryWindowInteract3D(wi.ctx) === true && wi.state.smashed === true && wi.state.alarm === 'đập vỡ kính' && wi.state.persisted === 1, '');
  const wsh = makeHouseWorld({ smashed: true, shift: true });
  check('S6a window: smashed + Shift -> clears shards + advances clock 5 min',
    tryWindowInteract3D(wsh.ctx) === true && wsh.state.shards === true && wsh.state.clockMin === 5, '');
  const wfl = makeHouseWorld({ smashed: true, floor: 1, items: new Map([['gloves', 1]]) });
  check('S6a window: smashed glass on floor 1 -> false (climb is ground floor only)',
    tryWindowInteract3D(wfl.ctx) === false, '');
  const wcl = makeHouseWorld({ inside: true, items: new Map([['gloves', 1]]) });
  check('S6a climb: moves player across the wall (inside -> outside)',
    tryClimbWindow3D(wcl.host, wcl.ctx, 3, true, true) === true && (wcl.state.pos.x !== 0 || wcl.state.pos.z !== 0) && wcl.state.toasts.join(' ').includes('ra ngoài'), '');
  const wcl2 = makeHouseWorld({ inside: false, floor: 1 });
  check('S6a climb: floor 1 -> false', tryClimbWindow3D(wcl2.host, wcl2.ctx, 3, false, true) === false, '');
  check('S6a barricadeHint3D: full planks -> "Đủ N ván"',
    barricadeHint3D(() => 0, 3, 3) === ' · Đủ 3 ván', barricadeHint3D(() => 0, 3, 3));
  check('S6a barricadeHint3D: no plank -> needs plank',
    barricadeHint3D((id) => (id === 'plank' ? 0 : 9), 0, 3) === ' · [B] Cần Ván gỗ', '');
  check('S6a barricadeHint3D: stocked -> offers [B] barricade',
    barricadeHint3D((id) => (id === 'hammer' ? 1 : 9), 0, 3) === ' · [B] Đóng ván (1 Ván gỗ + 2 Đinh)', '');
}

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
