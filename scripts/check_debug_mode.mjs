// Debug mode check (node, no browser): ?debug=1 enables a small debug
// panel in the 3D game (teleport, set-time, freeze time, set-day, weather,
// enter nearest house, spawn/clear zombies, give items, god mode, freeze
// zombies) so eye-checks no longer take 30+ minutes of walking and
// waiting for the clock. The panel must be fully gated: without ?debug=1
// no panel exists in the DOM and no debug code path runs, so normal
// gameplay is byte-identical. Static source asserts (main3d.ts is not a
// pure module — it touches document/THREE/WebGL at top level — so a
// runtime check needs a browser; the eye-check after deploy covers the
// real behaviour). Fail-on-old: FAILS on master 8d68747 (no debug-more
// features; the first debug mode was master 9351825).
// Run: node scripts/check_debug_mode.mjs
import { readFileSync } from 'node:fs';

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const sim3d = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8'); // S10c: step AI + freeze guard sống ở đây
const weather3d = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const readme = readFileSync('README.md', 'utf8');

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const count = (src, sub) => src.split(sub).length - 1;
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- the gate: URL param ?debug=1 only ---
check(
  'debug: gated by ?debug=1 URL param',
  /const DEBUG_MODE = new URLSearchParams\(window\.location\.search\)\.get\('debug'\) === '1';/.test(main3d),
  'DEBUG_MODE gate missing',
);

// --- the panel is built exactly once, and only inside the gate ---
check(
  'debug: panel built only when gated (if (DEBUG_MODE) debugBuildPanel())',
  main3d.includes('if (DEBUG_MODE) debugBuildPanel();') && count(main3d, 'debugBuildPanel()') === 2,
  `debugBuildPanel() calls: ${count(main3d, 'debugBuildPanel()')}`,
);
check(
  'debug: panel id created exactly once (inside the builder)',
  count(main3d, "panel.id = 'debug-panel'") === 1,
  count(main3d, "panel.id = 'debug-panel'"),
);
check(
  'debug: panel buttons exist (collapse / teleport-go / god / freeze / close)',
  ['debug-collapse', 'debug-tp-go', 'debug-god', 'debug-freeze', 'debug-close'].every((id) => main3d.includes(id)),
  'a panel button id is missing',
);

// --- teleport: loads the zone, finds walkable ground, places the player ---
check(
  'debug: debugTeleport() loads the zone and places the player on walkable ground',
  /async function debugTeleport\(slug: string, x: number, z: number, label: string\)/.test(main3d)
    && sliceBetween(main3d, 'async function debugTeleport', 'async function debugTeleportSpawn').includes('await loadZone(slug, null, true)')
    && sliceBetween(main3d, 'async function debugTeleport', 'async function debugTeleportSpawn').includes('debugFindWalkable(map, x, z)')
    && sliceBetween(main3d, 'async function debugTeleport', 'async function debugTeleportSpawn').includes('player.x = spot.x; player.z = spot.z;'),
  'debugTeleport does not loadZone / find walkable / place player',
);
check(
  'debug: debugFindWalkable() rejects water and building walls (isPlayerBlocked)',
  /function debugFindWalkable\(map: GameMap, x: number, z: number\)/.test(main3d)
    && sliceBetween(main3d, 'function debugFindWalkable', 'async function debugTeleport').includes('isPlayerBlocked'),
  'debugFindWalkable missing or does not use isPlayerBlocked',
);
check(
  'debug: debugTeleportSpawn() reloads a zone at its normal spawn point',
  /async function debugTeleportSpawn\(slug: string, label: string\)/.test(main3d)
    && sliceBetween(main3d, 'async function debugTeleportSpawn', 'const DEBUG_PRESETS').includes('await loadZone(slug, null, false)'),
  'debugTeleportSpawn missing or does not loadZone with preservePlayer=false',
);

// --- presets use real map coordinates (verified against the map data) ---
check(
  'debug: preset Ho Linh Quang is in the lake (-760, -83) so the walkable search lands on the shore edge',
  main3d.includes("debugTeleport('ga-hanoi', -760, -83, 'Hồ Linh Quang')"),
  'Ho Linh Quang preset missing or wrong coords',
);
check(
  // loop11-eyefix6 (a): the OLD (-262, 238) was the "Bệnh viện Bạch Mai"
  // POI node (hospital centroid deep inside the grounds, ~205 m east
  // of Giải Phóng) — NOT a gate. The real gate is on Đường Giải Phóng
  // at the mouth of the hospital driveway: (-80, 200).
  'debug: preset Cong Bach Mai is at the real gate on Giai Phong (-80, 200)',
  main3d.includes("debugTeleport('bach-mai', -80, 200, 'Cổng Bạch Mai')"),
  'Cong Bach Mai preset missing or wrong coords',
);
check(
  'debug: preset Dang Tien Dong is on the road near spawn (16, -23)',
  main3d.includes("debugTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông')"),
  'Dang Tien Dong preset missing or wrong coords',
);
check(
  'debug: presets cover all 4 zones (spawn Hoang Cau / Pho Co / Bach Mai)',
  main3d.includes("debugTeleportSpawn('hoang-cau', 'Hoàng Cầu')")
    && main3d.includes("debugTeleportSpawn('pho-co', 'Phố Cổ')")
    && main3d.includes("debugTeleportSpawn('bach-mai', 'Bạch Mai')"),
  'a zone spawn preset is missing',
);

// --- set-time: sets the clock and re-applies sky lighting for the hour ---
check(
  'debug: debugSetTime() sets gameMinutes and re-applies sky lighting',
  /function debugSetTime\(hour: number\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugSetTime', 'function debugFindWalkable').includes('state.gameMinutes = hour * 60;')
    && sliceBetween(main3d, 'function debugSetTime', 'function debugFindWalkable').includes('applySkyLighting(debugModeForHour(hour));'),
  'debugSetTime missing or does not set the clock + lighting',
);
check(
  'debug: time buttons are 06:00 / 12:00 / 17:00 / 20:00 / 00:00',
  /const DEBUG_TIMES = \[6, 12, 17, 20, 0\];/.test(main3d),
  'DEBUG_TIMES is not [6, 12, 17, 20, 0]',
);

// --- god mode: vitals topped up, zombie bites never land ---
const godBlock = sliceBetween(main3d, 'if (debugGod) {', 'const foodDrain');
check(
  'debug: god mode tops up vitals before the drains (food/water/hp/fatigue)',
  godBlock.includes('state.food = 100') && godBlock.includes('state.hp = state.maxHp')
    && godBlock.includes('deep.fatigue = 0') && godBlock.includes('state.bleeding = false'),
  'god reset block does not top up vitals',
);
check(
  'debug: god mode blocks zombie bites (attack condition has !debugGod)',
  // loop3-bite-wall: điều kiện cắn dài thêm mệnh đề chặn cắn xuyên
  // tường (segmentCrossesBlocked) nên regex chỉ neo đầu điều kiện,
  // không neo ") {" cuối — vẫn khẳng định god mode chặn cắn.
  // PILLAR A4: điều kiện cắn thêm `playerFloor === 0` (zombie tầng
  // trệt không cắn được người tầng trên) giữa !drivingVehicle và dist.
  // O4: cắn so bằng bình phương khoảng cách (distSq) thay vì dist.
  // S10c: cổng cắn đọc kết quả sim (r.stepped/r.distSq) + tiền tố
  // !debugFreezeZombies — god mode vẫn chặn cắn qua !debugGod.
  /if \(!debugFreezeZombies && r\.stepped && !debugGod && !drivingVehicle && playerFloor === 0 && r\.distSq < \(1\.2 \* zb\.scale\) \* \(1\.2 \* zb\.scale\) && zb\.atkCd <= 0/.test(main3d),
  'zombie attack does not check debugGod',
);

// --- freeze zombies: no chase, no movement, no attack, no idle bob ---
// loop1-zombieai: di chuyển/đuổi/điều tra/đập cửa giờ đi qua zombieAi.step
// (thay cho code đuổi inline cũ) — freeze guard vẫn bọc step + cắn
// (S9 thêm && stepped: tier 1/2 chỉ step theo nhịp, tier 0 luôn step).
// S10c: step dời vào sim — main3d truyền cờ frozen qua stepFrame,
// sim bọc step bằng `if (!f.frozen && stepped)`; cổng cắn ở main3d
// vẫn chặn bằng !debugFreezeZombies && r.stepped.
check(
  'debug: freeze zombies wraps chase + move + attack',
  main3d.includes('frozen: debugFreezeZombies')
    && sim3d.includes('if (!f.frozen && stepped)')
    && sim3d.includes('h.ai().step(')
    && sim3d.includes('zb.x += step.dx;')
    && main3d.includes('if (!debugFreezeZombies && r.stepped && !debugGod && !drivingVehicle'),
  'freeze guard does not wrap the zombie AI',
);
check(
  'debug: freeze zombies also freezes the idle bob',
  main3d.includes('Math.sin((debugFreezeZombies ? 0 : elapsed * 5) + zb.phase)'),
  'idle bob is not frozen',
);

// --- freeze time: the ambient clock tick is gated ---
check(
  'debug: freeze time state exists (debugFreezeTime toggle + panel button)',
  /let debugFreezeTime = false;/.test(main3d) && main3d.includes('debug-freeze-time'),
  'debugFreezeTime missing',
);
check(
  'debug: freeze time gates the clock tick (gameMinutes only advances when unfrozen)',
  sliceBetween(main3d, 'const prevHr = Math.floor(state.gameMinutes / 60);', 'const curHr = Math.floor(state.gameMinutes / 60);').includes('if (!debugFreezeTime) {')
    && sliceBetween(main3d, 'const prevHr = Math.floor(state.gameMinutes / 60);', 'const curHr = Math.floor(state.gameMinutes / 60);').includes('state.gameMinutes += dt * 4.0'),
  'clock tick is not gated by debugFreezeTime',
);

// --- loadZone lighting follows the clock (no daylight flash at night) ---
// loop12-lights: autotestLights gọi applySkyLighting('day') để kiểm
// đèn tắt ban ngày, nên đếm toàn file ra 2. Ý của check là code game
// không hardcode day trong main3d — 06:00 day sống trong weather3d.ts
// (registerSkyHourly) dưới dạng setSky('day').
// S7: applySkyLighting('day') moved out of main3d entirely.
const gameCode = main3d.slice(0, main3d.indexOf('// --- Các test ---'));
check(
  'debug: loadZone lighting follows the clock hour, not hardcoded day',
  main3d.includes('applySkyLighting(debugModeForHour(Math.floor(state.gameMinutes / 60)));')
    && count(gameCode, "applySkyLighting('day');") === 0
    && weather3d.includes('curHr === 6') && weather3d.includes("setSky('day')"),
  'loadZone does not follow the clock',
);

// --- set day: jump the day counter (power cut day >= 14, heli day >= 2) ---
check(
  'debug: debugSetDay() sets state.day (validates >= 1)',
  /function debugSetDay\(day: number\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugSetDay', 'function debugSetWeather').includes('state.day = Math.floor(day);'),
  'debugSetDay missing or does not set state.day',
);
check(
  'debug: set-day panel controls exist (input + go button)',
  main3d.includes('debug-day') && main3d.includes('debug-day-go'),
  'set-day controls missing',
);

// --- weather: sun / rain right now (the game has no storm system) ---
check(
  'debug: debugSetWeather() toggles rain via fxMgr.setRaining',
  /function debugSetWeather\(raining: boolean\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugSetWeather', 'function debugSpawnZombieNear').includes('fxMgr.setRaining(raining);'),
  'debugSetWeather missing or does not call setRaining',
);
check(
  'debug: weather panel buttons exist (sun / rain)',
  main3d.includes('debug-weather-sun') && main3d.includes('debug-weather-rain'),
  'weather buttons missing',
);

// --- enter nearest house: open its door, step inside, cutaway follows ---
check(
  'debug: debugEnterNearestHouse() opens the nearest door and places the player inside',
  /function debugEnterNearestHouse\(\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugEnterNearestHouse', 'function debugGiveItem').includes('interiorMgr.openDoors.add(bIdx);')
    && sliceBetween(main3d, 'function debugEnterNearestHouse', 'function debugGiveItem').includes('pointInPoly(x, z, b.poly)')
    && sliceBetween(main3d, 'function debugEnterNearestHouse', 'function debugGiveItem').includes('player.x = spot.x; player.z = spot.z;'),
  'debugEnterNearestHouse missing or does not open + place inside',
);
check(
  'debug: enter-house panel button exists',
  main3d.includes('debug-enter-house'),
  'enter-house button missing',
);

// --- spawn / clear zombies: test combat and map dots fast ---
check(
  'debug: debugSpawnZombieNear() pushes a walker near the player (capped at MAX_ZOMBIES)',
  /function debugSpawnZombieNear\(\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugSpawnZombieNear', 'function debugClearZombies').includes('zombies.push({')
    && sliceBetween(main3d, 'function debugSpawnZombieNear', 'function debugClearZombies').includes("kind: 'walker'")
    && sliceBetween(main3d, 'function debugSpawnZombieNear', 'function debugClearZombies').includes('zombies.length >= MAX_ZOMBIES'),
  'debugSpawnZombieNear missing or does not push a capped walker',
);
check(
  'debug: debugClearZombies() removes every zombie',
  /function debugClearZombies\(\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugClearZombies', 'function debugEnterNearestHouse').includes('zombies.length = 0;'),
  'debugClearZombies missing or does not clear the array',
);
check(
  'debug: zombie panel buttons exist (spawn near / clear all)',
  main3d.includes('debug-spawn-zombie') && main3d.includes('debug-clear-zombies'),
  'zombie buttons missing',
);

// --- give item: select from the 3D catalog, addItem enforces the weight cap ---
check(
  'debug: debugGiveItem() validates the id and uses addItem()',
  /function debugGiveItem\(id: string, qty: number\): void \{/.test(main3d)
    && sliceBetween(main3d, 'function debugGiveItem', 'const DEBUG_PRESETS').includes('addItem(id, Math.floor(qty))'),
  'debugGiveItem missing or does not use addItem',
);
check(
  'debug: give-item panel controls exist (select built from ITEMS + qty + give)',
  main3d.includes('debug-item') && main3d.includes('debug-item-qty') && main3d.includes('debug-item-give')
    && main3d.includes('Object.values(ITEMS)'),
  'give-item controls missing',
);

// --- panel status line shows freeze-time and weather state ---
check(
  'debug: panel status line shows time-freeze and weather state',
  sliceBetween(main3d, 'function debugRefreshPos', 'if (DEBUG_MODE) debugBuildPanel();').includes('debugFreezeTime')
    && sliceBetween(main3d, 'function debugRefreshPos', 'if (DEBUG_MODE) debugBuildPanel();').includes('fxMgr.raining'),
  'status line does not show freeze-time/weather',
);

// --- CSS + docs ---
check('debug: index.html has #debug-panel CSS', indexHtml.includes('#debug-panel {'), 'no #debug-panel CSS in index.html');
check('debug: README documents ?debug=1', readme.includes('?debug=1'), 'README does not mention ?debug=1');
check(
  'debug: README documents the new buttons (freeze time / set day / weather / enter house / spawn-clear zombies / give item)',
  ['Đóng băng time', 'Đặt ngày', 'Thời tiết', 'Vào nhà gần nhất', 'Spawn zombie gần', 'Cho đồ'].every((s) => readme.includes(s)),
  'README does not document the new debug buttons',
);

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
