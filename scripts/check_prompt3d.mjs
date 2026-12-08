// 3D interact-prompt freeze check (node, no browser): the prompt
// (#interact-prompt) is only refreshed inside animate()'s playing
// gate (if currentMap && !state.dead && !gameWon && !anyModalOpen()),
// so dying next to an open door froze "🚪 [E] Đóng cửa · [B] Đóng ván" onto
// the game-over screen and the main menu — the gate never runs again
// once state.dead is true, and neither menu path cleared it.
// The fix adds hideInteractPrompt() and calls it on game over, on
// both ways back to the menu, and in an else branch after the gate.
// Static source asserts (main3d.ts is not a pure module — it touches
// document/THREE/WebGL at top level — so a runtime check needs a
// browser; the eye-check after deploy covers the real behaviour).
// Fail-on-old: FAILS on master f691312 (no hideInteractPrompt).
// Run: node scripts/check_prompt3d.mjs
import { readFileSync } from 'node:fs';

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const forage3d = readFileSync('src/renderer3d/forage3d.ts', 'utf8');
const loot3d = readFileSync('src/renderer3d/loot3d.ts', 'utf8'); // S6a: container entry lives here
const build3d = readFileSync('src/renderer3d/build3d.ts', 'utf8'); // S6a: door/window entries live here
const multifloor3d = readFileSync('src/renderer3d/multifloor3d.ts', 'utf8'); // S6a: stairs entry lives here
const barter3d = readFileSync('src/renderer3d/barter3d.ts', 'utf8'); // S6b: npc entry lives here
const dog3d = readFileSync('src/renderer3d/dog3d.ts', 'utf8'); // S6b: dog entry lives here
const cat3d = readFileSync('src/renderer3d/cat3d.ts', 'utf8'); // Đợt 3: cat entry lives here
const chicken3d = readFileSync('src/renderer3d/chicken3d.ts', 'utf8'); // Đợt 5: chicken + chicken-coop entries live here
const vehicles3d = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8'); // S6b: vehicle entry lives here
const trader3d = readFileSync('src/renderer3d/trader3d.ts', 'utf8'); // S6c1: trader entry lives here
const radioquest3d = readFileSync('src/renderer3d/radioquest3d.ts', 'utf8'); // S6c1: radioquest entry lives here
const escape3d = readFileSync('src/renderer3d/escape3d.ts', 'utf8'); // S6c1: escape entry lives here
const world3d = readFileSync('src/renderer3d/world3d.ts', 'utf8'); // S6c1: bunker entry lives here
const radio3d = readFileSync('src/renderer3d/radio3d.ts', 'utf8'); // S6c1: police-radio entry lives here
const weather3d = readFileSync('src/renderer3d/weather3d.ts', 'utf8'); // S6c1: portal entry lives here
const generator3d = readFileSync('src/renderer3d/generator3d.ts', 'utf8'); // S6c1: generator entry lives here
const supplydrop3d = readFileSync('src/renderer3d/supplydrop3d.ts', 'utf8'); // S6c2: supply-crate entry lives here
const farming3d = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: fishing-reel/farm/fishing-cast entries live here
const rainbarrel3d = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8'); // S6c2: rain-barrel entry lives here
const animals3d = readFileSync('src/renderer3d/animals3d.ts', 'utf8'); // S6c2: butcher entry lives here
const cooking3d = readFileSync('src/renderer3d/cooking3d.ts', 'utf8'); // S6c2: campfire entry lives here
const pillar2_3d = readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8'); // S6c2: corpse/alarm entries live here
const sheetrope3d = readFileSync('src/renderer3d/sheetrope3d.ts', 'utf8'); // sheet-rope entry lives here
const fuel3d = readFileSync('src/renderer3d/fuel3d.ts', 'utf8'); // fuel-pump entry lives here
const survivor3d = readFileSync('src/renderer3d/survivor3d.ts', 'utf8'); // survivor entry lives here
const fire3d = readFileSync('src/renderer3d/fire3d.ts', 'utf8'); // fire-douse entry lives here (đợt 3)
const market3d = readFileSync('src/renderer3d/market3d.ts', 'utf8'); // market entry lives here (đợt 4)
const blackmarket3d = readFileSync('src/renderer3d/blackmarket3d.ts', 'utf8'); // blackmarket entry lives here (đợt 5)
const boilwater3d = readFileSync('src/renderer3d/boilwater3d.ts', 'utf8'); // barrel-fill + scoop-water entries live here (đợt 4)
const preserve3d = readFileSync('src/renderer3d/preserve3d.ts', 'utf8'); // drying-rack entry lives here (đợt 5)
const traps23d = readFileSync('src/renderer3d/traps23d.ts', 'utf8'); // spike-pit + electric-fence entries live here (đợt 6)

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

// --- the helper exists, exactly once ---
check('prompt: hideInteractPrompt() helper is defined', /function hideInteractPrompt\(\): void \{ promptEl\.style\.display = 'none'; \}/.test(main3d), 'helper missing');

// --- game over clears the prompt ---
const gameOver = sliceBetween(main3d, 'function triggerGameOver', 'function syncHud');
check('prompt: triggerGameOver hides the prompt', gameOver.includes('hideInteractPrompt()'), 'no hide call in triggerGameOver');

// --- both ways back to the menu clear the prompt ---
const pauseMenu = sliceBetween(main3d, "getElementById('pause-menu')", "getElementById('btn-respawn')");
check('prompt: pause-menu handler hides the prompt', pauseMenu.includes('hideInteractPrompt()'), 'no hide call in pause-menu');
const respawn = sliceBetween(main3d, "getElementById('btn-respawn')", "btn-loot-all");
check('prompt: respawn handler hides the prompt', respawn.includes('hideInteractPrompt()'), 'no hide call in btn-respawn');

// --- the animate gate has an else branch that hides the prompt ---
// The gate's own close is the first 2-space "} else {" after it; the
// else body hides the prompt (with a comment explaining why).
// loop9-escape: the gate also blocks after winning (!gameWon — Esc
// closes the win modal via closeAllModals, so anyModalOpen alone
// cannot stop the game resuming after a win).
const gateIdx = main3d.indexOf('if (currentMap && !state.dead && !gameWon && !anyModalOpen())');
check('prompt: animate() gate blocks after winning (!gameWon)', gateIdx >= 0, 'gate must include !gameWon so Esc cannot resume play after the win screen');
const elseIdx = gateIdx >= 0 ? main3d.indexOf('\n  } else {', gateIdx) : -1;
const elseBody = elseIdx >= 0 ? main3d.slice(elseIdx, elseIdx + 600) : '';
check(
  'prompt: animate() gate has an else branch hiding the prompt',
  elseIdx >= 0 && elseBody.includes('hideInteractPrompt();'),
  elseIdx < 0 ? 'no else branch after the gate' : 'else branch does not hide the prompt',
);

// --- hygiene: the prompt is only ever SHOWN in one place, and every
// exit from gameplay hides it ---
check('prompt: shown in exactly one place (the gate)', count(main3d, "promptEl.style.display = promptText ? 'block' : 'none';") === 1, count(main3d, "promptEl.style.display = promptText ? 'block' : 'none';"));
check(
  'prompt: hidden on every exit from gameplay (game over + 2 menu paths + gate else)',
  count(main3d, 'hideInteractPrompt();') >= 4,
  count(main3d, 'hideInteractPrompt();'),
);

// --- S4: bảng priority 30 entry [E] (registry thay 2 chuỗi riêng) ----------
// Thứ tự thật xác nhận trên master f13f6cc (đọc tryInteractE cũ +
// chuỗi prompt cũ): priority = vị trí thật × 10. Corpse (slot 11)
// và alarm (slot 12) KHÔNG ở 110/120: trong handler chúng đứng SAU
// hái lượm 9b và TRƯỚC quăng cần 10, nên priority là 96/97.
// Band container/door (40–50) là 3 entry duy nhất có tieBreak.
const regStart = main3d.indexOf('function registerAllInteracts(): void {');
const regEnd = main3d.indexOf('registerAllInteracts();', regStart);
const regBlock = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
// S5: the trap entry lives in forage3d.ts (registerTrapInteracts),
// S6a: container in loot3d.ts, door/window in build3d.ts, stairs
// in multifloor3d.ts — merge all tables, sort by priority.
// S6b: npc in barter3d.ts, dog in dog3d.ts, vehicle in vehicles3d.ts.
// S6c1: trader in trader3d.ts, radioquest in radioquest3d.ts, escape
// in escape3d.ts, bunker in world3d.ts, police-radio in radio3d.ts,
// portal in weather3d.ts, generator in generator3d.ts.
// S6c2: supply-crate in supplydrop3d.ts, fishing-reel/farm/
// fishing-cast in farming3d.ts, rain-barrel in rainbarrel3d.ts,
// butcher in animals3d.ts, campfire in cooking3d.ts, corpse/
// alarm in pillar2_3d.ts (forage already in forage3d.ts).
const regPairs = [
  ...regBlock.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...forage3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...loot3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...build3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...multifloor3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...dog3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...cat3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...chicken3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...vehicles3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...trader3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radioquest3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...escape3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...world3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radio3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...weather3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...generator3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...supplydrop3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...farming3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...rainbarrel3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...animals3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...cooking3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...pillar2_3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...sheetrope3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...fuel3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...survivor3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...fire3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...market3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...blackmarket3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...boilwater3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...preserve3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...traps23d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]).sort((a, b) => a[1] - b[1]);
const wantPairs = [
  ['trader', 0], ['market', 1], ['blackmarket', 2], ['radioquest', 5], ['escape', 6], ['survivor', 7], ['npc', 10], ['dog-fetch', 14], ['dog', 15], ['cat', 16], ['chicken', 17],
  ['bunker', 20], ['police-radio', 25], ['portal', 30], ['generator', 35],
  ['container', 40], ['supply-crate', 45], ['door', 50], ['fuel-pump', 51], ['sheet-rope', 54], ['window-unboard', 55],
  ['stairs', 58], ['fishing-reel', 60], ['vehicle', 70], ['trap', 80],
  ['barrel-fill', 84], ['rain-barrel', 85], ['drying-rack', 86], ['fire-douse', 87], ['butcher', 88], ['campfire', 89], ['farm', 90],
  ['chicken-coop', 91], ['spike-pit', 92], ['electric-fence', 93], ['forage', 95], ['corpse', 96], ['alarm', 97], ['scoop-water', 99], ['fishing-cast', 100],
];
check(
  'prompt: registry has exactly the 40 [E] entries in true handler order',
  JSON.stringify(regPairs) === JSON.stringify(wantPairs),
  `got ${JSON.stringify(regPairs)}`,
);
check(
  'prompt: no duplicate priority in the registry',
  new Set(regPairs.map(([, p]) => p)).size === regPairs.length,
  `dup in ${JSON.stringify(regPairs.map(([, p]) => p))}`,
);
// S6a: the band entries live in 3 files now (container in loot3d,
// door in build3d, supply-crate still inline in main3d) — scan the
// merged sources for tieBreak, like the table merge above.
// S6c2: supply-crate moved to supplydrop3d.ts — scan that too.
const bandChunks = (regBlock + loot3d + build3d + supplydrop3d).split('registerInteract({').slice(1);
const bandIds = bandChunks.filter((c) => c.includes("tieBreak: 'nearest'")).map((c) => (c.match(/id: '([a-z-]+)'/) || [])[1]);
check(
  'prompt: only container/supply-crate/door are in the nearest band',
  JSON.stringify(bandIds.sort()) === JSON.stringify(['container', 'door', 'supply-crate']),
  `got ${JSON.stringify(bandIds)}`,
);
check(
  'prompt: S5 trap entry lives in forage3d.ts (registerTrapInteracts), called at boot',
  forage3d.includes('export function registerTrapInteracts()') &&
  forage3d.includes("id: 'trap', priority: 80") &&
  main3d.includes('registerTrapInteracts();'),
  '',
);
check(
  'prompt: S6c1 entries live in their modules, called at boot',
  trader3d.includes('export function registerTraderInteracts()') &&
  trader3d.includes("id: 'trader', priority: 0") &&
  main3d.includes('registerTraderInteracts();') &&
  radioquest3d.includes('export function registerQuestInteracts()') &&
  radioquest3d.includes("id: 'radioquest', priority: 5") &&
  main3d.includes('registerQuestInteracts();') &&
  escape3d.includes('export function registerEscapeInteracts()') &&
  escape3d.includes("id: 'escape', priority: 6") &&
  main3d.includes('registerEscapeInteracts();') &&
  world3d.includes('export function registerBunkerInteracts()') &&
  world3d.includes("id: 'bunker', priority: 20") &&
  main3d.includes('registerBunkerInteracts();') &&
  radio3d.includes('export function registerPoliceRadioInteracts()') &&
  radio3d.includes("id: 'police-radio', priority: 25") &&
  main3d.includes('registerPoliceRadioInteracts();') &&
  weather3d.includes('export function registerPortalInteracts()') &&
  weather3d.includes("id: 'portal', priority: 30") &&
  main3d.includes('registerPortalInteracts();') &&
  generator3d.includes('export function registerGeneratorInteracts()') &&
  generator3d.includes("id: 'generator', priority: 35") &&
  main3d.includes('registerGeneratorInteracts();') &&
  market3d.includes('export function registerMarketInteracts()') &&
  market3d.includes("id: 'market', priority: 1") &&
  main3d.includes('registerMarketInteracts();') &&
  blackmarket3d.includes('export function registerBlackMarketInteracts()') &&
  blackmarket3d.includes("id: 'blackmarket', priority: 2") &&
  main3d.includes('registerBlackMarketInteracts();'),
  '',
);
check(
  'prompt: S6a container/door/window/stairs entries live in their modules, called at boot',
  loot3d.includes('export function registerContainerInteracts()') &&
  loot3d.includes("id: 'container', priority: 40") &&
  build3d.includes('export function registerDoorInteracts()') &&
  build3d.includes("id: 'door', priority: 50") &&
  build3d.includes('export function registerWindowInteracts()') &&
  build3d.includes("id: 'window-unboard', priority: 55") &&
  multifloor3d.includes('export function registerStairInteracts()') &&
  multifloor3d.includes("id: 'stairs', priority: 58") &&
  main3d.includes('registerContainerInteracts();') &&
  main3d.includes('registerDoorInteracts();') &&
  main3d.includes('registerWindowInteracts();') &&
  main3d.includes('registerStairInteracts();') &&
  !main3d.includes('function tryDoorInteract(') &&
  !main3d.includes('function tryWindowInteract(') &&
  !main3d.includes('function tryStairInteract(') &&
  !main3d.includes('function barricadeHint('),
  '',
);
check(
  'prompt: S6b npc/dog/vehicle entries live in their modules, called at boot',
  barter3d.includes('export function registerNpcInteracts()') &&
  barter3d.includes("id: 'npc', priority: 10") &&
  dog3d.includes('export function registerDogInteracts()') &&
  dog3d.includes("id: 'dog', priority: 15") &&
  vehicles3d.includes('export function registerVehicleInteracts()') &&
  vehicles3d.includes("id: 'vehicle', priority: 70") &&
  main3d.includes('registerNpcInteracts();') &&
  main3d.includes('registerDogInteracts();') &&
  main3d.includes('registerVehicleInteracts();') &&
  !main3d.includes('function tryNpcInteract(') &&
  !main3d.includes('function tryDogInteract(') &&
  !main3d.includes('function tryVehicleInteract('),
  '',
);

check(
  'prompt: S6c2 entries live in their modules, called at boot',
  supplydrop3d.includes('export function registerSupplyCrateInteracts()') &&
  supplydrop3d.includes("id: 'supply-crate', priority: 45") &&
  supplydrop3d.includes("tieBreak: 'nearest'") &&
  main3d.includes('registerSupplyCrateInteracts();') &&
  farming3d.includes('export function registerFishingInteracts()') &&
  farming3d.includes("id: 'fishing-reel', priority: 60") &&
  farming3d.includes("id: 'fishing-cast', priority: 100") &&
  farming3d.includes('export function registerFarmInteracts()') &&
  farming3d.includes("id: 'farm', priority: 90") &&
  main3d.includes('registerFishingInteracts();') &&
  main3d.includes('registerFarmInteracts();') &&
  rainbarrel3d.includes('export function registerRainBarrelInteracts()') &&
  rainbarrel3d.includes("id: 'rain-barrel', priority: 85") &&
  main3d.includes('registerRainBarrelInteracts();') &&
  animals3d.includes('export function registerButcherInteracts()') &&
  animals3d.includes("id: 'butcher', priority: 88") &&
  main3d.includes('registerButcherInteracts();') &&
  cooking3d.includes('export function registerCampfireInteracts()') &&
  cooking3d.includes("id: 'campfire', priority: 89") &&
  main3d.includes('registerCampfireInteracts();') &&
  forage3d.includes('export function registerForageInteracts()') &&
  forage3d.includes("id: 'forage', priority: 95") &&
  main3d.includes('registerForageInteracts();') &&
  pillar2_3d.includes('export function registerCorpseInteracts()') &&
  pillar2_3d.includes("id: 'corpse', priority: 96") &&
  pillar2_3d.includes('export function registerAlarmInteracts()') &&
  pillar2_3d.includes("id: 'alarm', priority: 97") &&
  main3d.includes('registerCorpseInteracts();') &&
  main3d.includes('registerAlarmInteracts();') &&
  !main3d.includes('function tryFish(') &&
  !main3d.includes('function resolveFishing(') &&
  !main3d.includes('function tryFarmInteract(') &&
  !main3d.includes('function tryForageInteract(') &&
  !main3d.includes('function tryBarrelInteract(') &&
  !main3d.includes('function tryButcherInteract(') &&
  !main3d.includes('function tryCampfireInteract(') &&
  !main3d.includes('function tryReelInteract(') &&
  !main3d.includes('function tryCorpseInteract(') &&
  !main3d.includes('function trySilenceAlarm('),
  '',
);

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
