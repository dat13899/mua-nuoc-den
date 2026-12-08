// loop7-build — Xây dựng bền vững: tường gỗ per-zone + chắn cửa/cửa
// sổ sâu + cửa thắng tủ khi gần hơn (3D).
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
import { buildSync } from 'esbuild';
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
const interiorSrc = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const newgameSrc = readFileSync('src/renderer3d/newgame3d.ts', 'utf8');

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
const { BARRICADE3D, barricadeCheck, nearestWins, snapshotWallStore, wallsForZone, mergeWallSave } = B;
const { ZombieAi3D, ZAI } = Z;
const { prepareWallStoreForLoad } = N;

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

// --- Scene wiring (source greps) -------------------------------------------
const idx = (sub) => mainSrc.indexOf(sub);
check('main3d: imports wall store + barricade rules from build3d', /from '\.\/build3d'/.test(mainSrc) && /mergeWallSave/.test(mainSrc) && /barricadeCheck/.test(mainSrc) && /nearestWins/.test(mainSrc), 'build3d import missing');
check('main3d: save snapshots live walls into the store first', /placedWalls = snapshotWallStore\(placedWalls, state\.zoneSlug, liveWalls\(\)\)/.test(mainSrc), 'save does not snapshot walls');
check('main3d: save stores walls per-zone (all zones, with zone)', /walls: placedWalls\.map\(\(w\) => \(\{[^{}]*zone: w\.zone/.test(mainSrc), 'walls not saved per-zone');
check('main3d: flat wall save is gone (no fxMgr.walls.map in save)', !/walls: fxMgr\.walls\.map/.test(mainSrc), 'flat save still present');
check('main3d: loadZone snapshots the zone being left (freshStart-gated) before clearAll',
  idx('placedWalls = prepareWallStoreForLoad(placedWalls, prevZone, liveWalls(), freshStart)') >= 0
  && idx('placedWalls = prepareWallStoreForLoad(placedWalls, prevZone, liveWalls(), freshStart)') < idx('fxMgr.clearAll()'),
  'wall snapshot gate missing or after clearAll');
check('main3d: load merges the save walls into the store', /placedWalls = mergeWallSave\(placedWalls, restore\.walls/.test(mainSrc), 'walls not merged on load');
check('main3d: re-place runs for the entered zone (both restore paths)', /for \(const w of wallsForZone\(placedWalls, fileSlug\)\) fxMgr\.placeWall\(w\.x, w\.z, w\.yaw\)/.test(mainSrc), 'no per-zone wall re-place');
check('main3d: fresh character clears the wall store', /placedWalls = \[\];/.test(mainSrc), 'wall store not cleared on new character');
check('main3d: no new save field / no version bump', /v: 5/.test(mainSrc) && !/saveVersion/.test(mainSrc), 'save shape changed');
check('newgame3d: prepareWallStoreForLoad exists (freshStart skips snapshot)', /export function prepareWallStoreForLoad/.test(newgameSrc) && /if \(freshStart\) return \[\];/.test(newgameSrc), 'helper missing');
// --- Barricade depth wiring ---
check('main3d: barricading spends 1 plank + 2 nails', /removeItem\('plank', 1\)/.test(mainSrc) && /removeItem\('nails', BARRICADE3D\.nailsPerPlank\)/.test(mainSrc), 'nail cost missing');
check('main3d: barricading requires a hammer in the bag', /hammer: countItem\('hammer'\) > 0/.test(mainSrc), 'hammer check missing');
check('main3d: barricading grants +10 XP Mộc (crafting)', /addXp\('crafting', BARRICADE3D\.xpPerPlank\)/.test(mainSrc), 'barricade XP missing');
check('main3d: unbarricading returns the plank (nails lost)', (() => {
  // Scope to the two unbarricade paths (addItem('nails') exists
  // elsewhere — rain-barrel dismantle refunds its own nails).
  const door = mainSrc.slice(mainSrc.indexOf('function tryDoorInteract'), mainSrc.indexOf('function tryWindowInteract'));
  const win = mainSrc.slice(mainSrc.indexOf('function tryWindowInteract'), mainSrc.indexOf('function tryBarricadeDoor'));
  return door.includes("addItem('plank', 1)") && !door.includes("addItem('nails'")
    && win.includes("addItem('plank', 1)") && !win.includes("addItem('nails'");
})(), 'plank refund / nail loss wrong');
check('main3d: [B] dispatches door first, window second', /function tryBarricade\(\): void \{[\s\S]*?findNearestDoor\(currentMap\)[\s\S]*?findNearestWindow\(currentMap\)/.test(mainSrc), 'no [B] dispatcher');
check('main3d: KeyB calls the dispatcher (not door-only)', /if \(e\.code === 'KeyB'\) tryBarricade\(\);/.test(mainSrc), 'KeyB still door-only');
check('main3d: window barricade uses the shared doBarricade', /doBarricade\('window', near\.bIdx, cur, BARRICADE3D\.windowMaxPlanks\)/.test(mainSrc) && /doBarricade\('door', near\.bIdx, cur, BARRICADE3D\.doorMaxPlanks\)/.test(mainSrc), 'window does not share the door mechanism');
check('main3d: zombie AI gets window planks in the world', /windowPlanks: \(bIdx\) => interiorMgr\.windowBarricades\.get\(bIdx\) \?\? 0/.test(mainSrc), 'AI world missing windowPlanks');
check('main3d: window plank broken syncs interior + AI + toast', /ev\.type === 'windowPlankBroken'/.test(mainSrc) && /Ván chắn cửa sổ bị zombie đập vỡ/.test(mainSrc), 'windowPlankBroken not handled');
check('main3d: window barricades + window damage saved (optional)', /windowBarricades: \[\.\.\.interiorMgr\.windowBarricades\.entries\(\)\]/.test(mainSrc) && /windowDamage: zombieAi\.serializeWindows\(\)/.test(mainSrc), 'window save missing');
check('main3d: window barricades + window damage restored', /interiorMgr\.windowBarricades\.set\(k, v\)/.test(mainSrc) && /zombieAi\.loadWindows\(restore\.windowDamage\)/.test(mainSrc), 'window restore missing');
check('interior3d: windowBarricades map exists + reset clears it', /public windowBarricades = new Map<number, number>\(\);/.test(interiorSrc) && /this\.windowBarricades\.clear\(\);/.test(interiorSrc), 'windowBarricades missing');
// --- Door prompt: planks + exact missing item ---
check('main3d: door prompt shows plank count + what is missing', /doorPromptText/.test(mainSrc) && /barricadeHint\(doorBars, BARRICADE3D\.doorMaxPlanks\)/.test(mainSrc), 'door prompt has no hint');
check('main3d: window prompt shows plank count + what is missing', /windowPromptText/.test(mainSrc) && /barricadeHint\(windowBars, BARRICADE3D\.windowMaxPlanks\)/.test(mainSrc), 'window prompt has no hint');
// --- Door-vs-container: nearest wins, prompt + handler agree ---
check('main3d: prompt computes nearD independently of nearF/nearC', /const nearD = \(!nearNpc && !nearBk && !nearRadio && !nearP && !nearG\) \? findNearestDoor\(currentMap\) : null;/.test(mainSrc), 'nearD still guarded by !nearF');
check('main3d: prompt picks the nearer of door/container (doorFirst)', /const doorFirst = !!nearD/.test(mainSrc) && /nearestWins\(nearD\.dist, nearF\.d\)/.test(mainSrc), 'doorFirst missing in prompt');
check('main3d: prompt shows the door first when it is nearer', /else if \(nearD && doorFirst\) promptText = doorPromptText;/.test(mainSrc), 'door-first prompt branch missing');
check('main3d: handler computes the same doorFirst', /const doorFirst = !!nearDoor/.test(mainSrc) && /nearestWins\(nearDoor\.dist, furn\.d\)/.test(mainSrc), 'doorFirst missing in handler');
check('main3d: handler runs the door before the container when nearer', /if \(doorFirst && tryDoorInteract\(\)\) return;/.test(mainSrc), 'door-first handler branch missing');
// --- [E] order is otherwise untouched ---------------------------------------
// trader 0 -> quest 0b -> NPC 1 -> bunker -> radio -> portal -> generator
// -> container 4 -> crate 4b -> door 5 -> window 5b -> fish/vehicle/
// trap 8 -> barrel 8b -> butcher 8c -> farm 9 -> forage -> fish -> fire.
{
  const h = mainSrc.slice(mainSrc.indexOf('function tryInteractE'), mainSrc.indexOf('let activeVehicle'));
  const order = [
    'if (doorFirst && tryDoorInteract()) return;',
    'if (furn) {',
    'if (nearCrate) {',
    'if (tryDoorInteract()) return;',
    'if (tryWindowInteract()) return;',
    'if (tryTrapInteract()) return;',
    'if (tryBarrelInteract()) return;',
    'if (tryButcherInteract()) return;',
    'if (tryFarmInteract()) return;',
    'if (tryForageInteract()) return;',
    'tryFish();',
  ];
  let last = -1;
  let okOrder = true;
  for (const step of order) {
    const i = h.indexOf(step);
    if (i < 0 || i <= last) { okOrder = false; break; }
    last = i;
  }
  check('[E] order kept: door-first -> container -> crate -> door -> window -> trap -> barrel -> butcher -> farm -> forage -> fish', okOrder, 'order changed');
  const p = mainSrc.slice(mainSrc.indexOf('// Context prompt'), mainSrc.indexOf('// Zombies AI'));
  const porder = ['else if (nearD && doorFirst)', 'else if (nearF)', 'else if (nearC)', 'else if (nearD)', 'else if (nearW', 'else if (nearV)'];
  let plast = -1;
  let pok = true;
  for (const step of porder) {
    const i = p.indexOf(step);
    if (i < 0 || i <= plast) { pok = false; break; }
    plast = i;
  }
  check('prompt order kept: door-first -> container -> crate -> door -> window -> vehicle', pok, 'prompt order changed');
}

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
