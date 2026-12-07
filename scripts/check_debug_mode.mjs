// Debug mode check (node, no browser): ?debug=1 enables a small debug
// panel in the 3D game (teleport, set-time, god mode, freeze zombies) so
// eye-checks no longer take 30+ minutes of walking and waiting for the
// clock. The panel must be fully gated: without ?debug=1 no panel exists
// in the DOM and no debug code path runs, so normal gameplay is
// byte-identical. Static source asserts (main3d.ts is not a pure module
// — it touches document/THREE/WebGL at top level — so a runtime check
// needs a browser; the eye-check after deploy covers the real behaviour).
// Fail-on-old: FAILS on master d0f6cfd (no debug mode at all).
// Run: node scripts/check_debug_mode.mjs
import { readFileSync } from 'node:fs';

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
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
  'debug: preset Ho Linh Quang is on the Ga Ha Noi east shore (-700, -83)',
  main3d.includes("debugTeleport('ga-hanoi', -700, -83, 'Hồ Linh Quang')"),
  'Ho Linh Quang preset missing or wrong coords',
);
check(
  'debug: preset Cong Bach Mai is at the hospital POI (-262, 238)',
  main3d.includes("debugTeleport('bach-mai', -262, 238, 'Cổng Bạch Mai')"),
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
  /if \(!debugGod && !drivingVehicle && dist < 1\.2 \* zb\.scale && zb\.atkCd <= 0\) \{/.test(main3d),
  'zombie attack does not check debugGod',
);

// --- freeze zombies: no chase, no movement, no attack, no idle bob ---
const freezeBlock = sliceBetween(main3d, 'if (!debugFreezeZombies) {', 'dummy.position.set(zb.x, 0.82');
check(
  'debug: freeze zombies wraps chase + move + attack',
  freezeBlock.includes('zb.vx = (dx / (dist || 1)) * zb.speed')
    && freezeBlock.includes('zb.x = nx; zb.z = nz;')
    && freezeBlock.includes('if (!debugGod && !drivingVehicle'),
  'freeze guard does not wrap the zombie AI',
);
check(
  'debug: freeze zombies also freezes the idle bob',
  main3d.includes('Math.sin((debugFreezeZombies ? 0 : elapsed * 5) + zb.phase)'),
  'idle bob is not frozen',
);

// --- CSS + docs ---
check('debug: index.html has #debug-panel CSS', indexHtml.includes('#debug-panel {'), 'no #debug-panel CSS in index.html');
check('debug: README documents ?debug=1', readme.includes('?debug=1'), 'README does not mention ?debug=1');

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
