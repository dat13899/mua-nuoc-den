import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// e2e-audit self-check (node, no browser): audits the GĐ10 end-to-end
// flows by exercising the REAL save/load functions (src/save.ts,
// bundled with esbuild) + source-checking the scene wiring that can
// only run inside Phaser (MenuScene / CreationScene / MapScene).
//
// (a) Pause (Esc) -> "Lưu & về menu (Q)" saves and returns to the
//     menu; the menu shows "Tiếp tục" WITH the summary (day/time/
//     kills); "Tiếp tục" resumes (skips creation, restores the run).
// (b) Death deletes the save (permadeath) — "Tiếp tục" disappears;
//     no path writes a save after death; "Chơi lại" replays the same
//     character with a fresh seed.
// (c) New game -> difficulty -> creation -> game; a new run's first
//     autosave overwrites an old save (no resurrection).
// (d) Autosave every game-hour (not while sleeping; once on waking)
//     and on quit-to-menu; a failed write never leaves a half save.
// (e) A corrupt / old-version / entry-broken save is discarded
//     cleanly, the menu shows the "Lưu cũ" notice, and a broken save
//     never bricks the game.
//
// Fixes in this branch (src/save.ts): validateSave now checks the
// ENTRIES of every array applySaveData dereferences (a shape-valid
// save with a null wound / car without a trunk / unknown item def
// used to crash on load), and the inventory round-trips
// baseCapacity so a continued run keeps its Strength-derived carry
// capacity. Fixes in MapScene.ts (parent, after the audit): the
// carryCapacity assignment in applySaveData now runs AFTER the
// inventory swap (it used to set baseCapacity on the old object,
// which the swap then discarded — Continue always loaded at 12 kg),
// and create() resets lastAutosaveHour to -1 for a fresh run (the
// "Chơi lại" restart used to inherit the dead run's watermark and
// delay its first autosave by up to an hour). Run: node scripts/check_e2e.mjs
import { buildSync } from 'esbuild';
import { unlinkSync, readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = __checkJoin(__checkTmpdir(), 'e2e-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const {
  makeItem, Inventory,
  SAVE_VERSION, SAVE_KEY, validateSave, readSave, writeSave, deleteSave, hasSave, discardBadSave, saveSummary,
  serializeInventory, deserializeInventory,
  buildCharacter, carryCapacity, skillLevel,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const creation = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const main = readFileSync('src/main.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- a realistic mid-run save (the shape collectSaveData emits) -------
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 9 * 60 + 137, // Day 1, 11:17
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: {
        items: [makeItem('katana'), makeItem('canned_food'), makeItem('water')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15, // Strength 3 -> 12 + 3
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
      pickups: [{ x: 105, y: 205, defId: 'canned_food', taken: false }],
      groundItems: [{ x: 106, y: 206, item: makeItem('water') }],
      containerLoot: [['3:f2', [makeItem('bandage')]]],
      doorOpen: [['3', true]],
      interiors: [],
      barricades: [['3', { planks: 2, plankHp: 30, doorHp: 80 }]],
      built: [{ x: 120, y: 210, kind: 'wall', loot: [] }],
      plots: [['130,220', { x: 130, y: 220, crop: 'cabbage', progress: 0.3, water: 40, dryDays: 0, dead: false }]],
      generators: [{ x: 140, y: 230, fuel: 5, on: true }],
      cars: [{ x: 150, y: 240, angle: 0.5, speed: 0, type: 'sedan', engine: 80, body: 90, fuel: 20, locked: false, keyKind: 'ignition', hasKey: true, hotwired: false, started: false, lights: false, flatTires: 0, trunk: [makeItem('gasoline')], lowWarned: false, color: 0x808080 }],
      driving: -1,
      fuelPumps: [{ x: 150, y: 240, poiIdx: 2, supply: 400 }],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
    },
  };
}

// --- (a) pause -> save & quit -> Continue with summary -> resume ------
check('a: pause overlay offers Save & quit to menu (Q)', scene.includes('Lưu & về menu') && scene.includes("keydown-Q") && scene.includes('quitToMenu'), '');
check('a: quitToMenu saves BEFORE leaving for the menu', (() => {
  const i = scene.indexOf('private quitToMenu');
  const body = scene.slice(i, i + 300);
  return body.includes('saveGame()') && body.indexOf('saveGame()') < body.indexOf("scene.start('MenuScene')");
})(), '');
check('a: saveGame refuses to write while dead', scene.slice(scene.indexOf('private saveGame'), scene.indexOf('private saveGame') + 200).includes('if (this.gameOver) return'), '');
check('a: menu shows Continue only when a valid save exists, with the summary', menu.includes('const save = readSave()') && menu.includes('if (save)') && menu.includes('Tiếp tục') && menu.includes('saveSummary(save)'), '');
check('a: Continue passes the save + difficulty to MapScene (skips creation)', menu.includes("registry.set('continueSave', save)") && menu.includes("registry.set('difficulty', save.difficulty)") && menu.includes("scene.start('MapScene')"), '');
check('a: MapScene applies the save once, then removes it (no re-apply on restart)', scene.includes("registry.get('continueSave')") && scene.includes("registry.remove('continueSave')") && scene.includes('applySaveData(this.loadedSave)'), '');
check('a: MapScene swaps in the saved run seed before rolling weather/shutoffs/cars', (() => {
  const i = scene.indexOf("if (this.loadedSave) this.runSeed = this.loadedSave.run.runSeed");
  return i > 0 && i < scene.indexOf('rollShutoffs(mulberry32');
})(), '');
check('a: applySaveData restores player/skills/inventory/medical/zombies/cars/driving/radio', (() => {
  const i = scene.indexOf('private applySaveData');
  // GĐ45: the VHS restore block pushed the cars/driving/radio lines
  // past 6000 chars from the method start (radioOn sits at ~6490).
  // GĐ47: the exercise restore block pushed radioOn past 7000 (7199),
  // so the window grows again — same precedent, code is unchanged.
  // GĐ54: the mood restore block pushed radioOn past 8000, same story.
  // GĐ60: the blood restore block pushed radioOn past 9000 (9019),
  // same story — widen to 10000.
  // GĐ62: the press restore block pushed radioOn past 10000 (10013),
  // same story — widen to 11000.
  const body = scene.slice(i, i + 11000);
  return ['this.clockMin = r.clockMin', 'this.kills = r.kills', 'this.player.x = r.player.x', 'deserializeInventory', 'this.zombies = r.zombies', 'this.cars = r.cars', 'this.driving =', 'this.radioOn = r.radioOn'].every((s) => body.includes(s));
})(), '');
check('a: applySaveData does not autosave immediately after loading', scene.includes('do not autosave immediately after loading') && scene.includes('this.lastAutosaveHour = day * 24 + hour'), '');
check('a: applySaveData sets baseCapacity AFTER swapping in the deserialized inventory (not on the discarded old object)', (() => {
  const i = scene.indexOf('private applySaveData');
  // GĐ65: the alcohol restore line pushed baseCapacity past 6000
  // chars from the method start — widen the window, no game change.
  const body = scene.slice(i, i + 7000);
  const swap = body.indexOf('this.inventory = inventory;');
  const cap = body.indexOf('this.inventory.baseCapacity = carryCapacity(');
  return swap > 0 && cap > swap;
})(), '');
check('d: create() resets lastAutosaveHour to -1 for a fresh run (no delayed first autosave after "Chơi lại")', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 8000);
  return body.includes('this.lastAutosaveHour = -1;');
})(), '');
check('a: saveSummary is exact (day + hh:mm + kills)', saveSummary(sampleSave()) === 'Ngày 1 11:17 — 5 zombie đã giết', saveSummary(sampleSave()));
check('a: saveSummary counts days correctly (day 2)', saveSummary({ ...sampleSave(), run: { ...sampleSave().run, clockMin: 1440 + 60, kills: 0 } }) === 'Ngày 2 01:00 — 0 zombie đã giết', '');
check('a: write -> read round-trips the whole run (skills/inventory/zombies/cars/heli)', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const r = back.run;
  return r.runSeed === 12345 && r.clockMin === 677 && r.kills === 5 &&
    r.character.occupationId === 'firefighter' && r.skills.strength.level === 3 &&
    r.inventory.items[0].defId === 'katana' && r.inventory.equippedWeapon === 0 &&
    r.inventory.baseCapacity === 15 &&
    r.zombies[0].type === 'shambler' && r.cars[0].trunk[0].defId === 'gasoline' &&
    r.driving === -1 && r.helicopter.nextEventIndex === 0 && r.helicopter.flight === null;
})(), '');
check('a: inventory round-trips worn/equipped AND the saved carry capacity', (() => {
  const inv = new Inventory();
  inv.baseCapacity = 15;
  const katana = makeItem('katana');
  const pack = makeItem('backpack_school');
  inv.add(katana);
  inv.add(pack);
  inv.wornBackpack = pack;
  const data = serializeInventory(inv, katana);
  if (data.baseCapacity !== 15 || data.wornBackpack !== 1 || data.equippedWeapon !== 0) return false;
  const back = deserializeInventory(data);
  return back.inventory.baseCapacity === 15 && back.inventory.capacity === 15 + 14 && // school backpack adds 14 kg
    back.inventory.wornBackpack?.defId === 'backpack_school' && back.equippedWeapon?.defId === 'katana';
})(), '');
check('a: an old save without baseCapacity still loads (default 12 kg)', (() => {
  const old = sampleSave();
  delete old.run.inventory.baseCapacity;
  if (validateSave(old) === null) return false;
  writeSave(old);
  const back = readSave();
  if (back === null) return false;
  return deserializeInventory(back.run.inventory).inventory.baseCapacity === 12;
})(), '');
check('a: buildCharacter restores the saved occupation + traits', (() => {
  const c = buildCharacter(sampleSave().run.character);
  return c.occupation.id === 'firefighter' && c.effects.has('strong') === true &&
    carryCapacity(skillLevel(c.skills, 'strength'), true, false) === 12 + skillLevel(c.skills, 'strength') + 4;
})(), '');

// --- (b) death deletes the save (permadeath) -----------------------------
check('b: deleteSave removes the save (Continue disappears)', (() => {
  writeSave(sampleSave());
  deleteSave();
  return !hasSave() && readSave() === null;
})(), '');
check('b: die() deletes the save FIRST, before building the death panel', (() => {
  const i = scene.indexOf('private die()');
  const body = scene.slice(i, i + 1500);
  return body.includes('deleteSave()') && body.indexOf('deleteSave()') < body.indexOf('BẠN ĐÃ CHẾT');
})(), '');
check('b: no path writes a save after death (saveGame + autosave both guard gameOver)', scene.slice(scene.indexOf('private saveGame'), scene.indexOf('private saveGame') + 200).includes('if (this.gameOver) return') && scene.includes('if (!this.gameOver && !this.sleeping)'), '');
check('b: pause (and quit-to-menu) is unreachable after death', scene.includes('if (this.gameOver || this.sleeping) return') && scene.includes('private togglePause'), '');
check('b: Chơi lại restarts with the SAME character (registry persists across restart)', scene.includes('scene.restart()') && scene.includes("registry.get('character')"), '');
check('b: a restarted run gets a FRESH seed (create re-rolls it)', scene.includes('this.runSeed = (Date.now() % 2147483647) >>> 0'), '');
check('b: a new run after death autosaves on its first frame (lastAutosaveHour starts at -1)', scene.includes('private lastAutosaveHour = -1'), '');

// --- (c) new game -> difficulty -> creation -> game ------------------------
check('c: New Game clears any pending Continue and goes to creation', menu.includes("registry.remove('continueSave')") && menu.includes("scene.start('CreationScene')"), '');
check('c: creation refuses to start with negative points', creation.includes('if (!this.canStart) return') && creation.includes('traitsValid'), '');
check('c: creation stores the choice and starts the game', creation.includes("registry.set('character', choice)") && creation.includes("scene.start('MapScene')"), '');
check('c: a new run overwrites an old save (no resurrection)', (() => {
  const old = sampleSave();
  old.run.kills = 99;
  writeSave(old);
  const fresh = sampleSave();
  fresh.run.kills = 0;
  writeSave(fresh);
  const back = readSave();
  return back !== null && back.run.kills === 0;
})(), '');
check('c: boot order is menu -> creation -> game', main.indexOf('MenuScene') < main.indexOf('CreationScene') && main.indexOf('CreationScene') < main.indexOf('MapScene'), '');

// --- (d) autosave ------------------------------------------------------------
check('d: autosave runs every game-hour in update() (hour key = day*24+hour)', scene.includes('lastAutosaveHour') && scene.includes('hourKey') && scene.includes('day * 24 + hour') && scene.includes('this.saveGame()'), '');
check('d: the hour key changes once per game-hour (rule check)', (() => {
  const key = (clockMin) => Math.floor(clockMin / 1440) * 24 + Math.floor((clockMin % 1440) / 60);
  return key(540) === key(599) && key(540) !== key(600) && key(540) !== key(540 + 1440) && key(540) !== key(0);
})(), '');
check('d: autosave is skipped while sleeping', scene.includes('if (!this.gameOver && !this.sleeping)'), '');
check('d: the clock runs 10x while sleeping (so waking crosses an hour boundary)', scene.includes('SLEEP.timeMult') && scene.includes('this.sleeping ? SLEEP.timeMult : 1'), '');
check('d: waking clears sleeping so the next frame autosaves once', scene.includes('private wakeUp') && scene.slice(scene.indexOf('private wakeUp'), scene.indexOf('private wakeUp') + 200).includes('this.sleeping = false'), '');
check('d: a failed write leaves the previous good save intact (atomic setItem)', (() => {
  writeSave(sampleSave());
  const before = store.get(SAVE_KEY);
  const circular = { a: 1 };
  circular.self = circular;
  const ok = writeSave(circular);
  return ok === false && store.get(SAVE_KEY) === before && readSave() !== null && readSave().run.kills === 5;
})(), '');
check('d: writeSave stringifies as the setItem argument (a crash mid-stringify cannot half-write)', saveSrc.includes('localStorage.setItem(SAVE_KEY, JSON.stringify(data))'), '');

// --- (e) corrupt / old-version / entry-broken saves --------------------------
check('e: a version mismatch is discarded cleanly (no throw, no valid save)', (() => {
  const bad = sampleSave();
  bad.version = 999;
  store.set(SAVE_KEY, JSON.stringify(bad));
  return readSave() === null && !hasSave();
})(), '');
check('e: corrupt JSON is discarded cleanly (never bricks the game)', (() => {
  store.set(SAVE_KEY, '{not json at all');
  return readSave() === null && !hasSave();
})(), '');
check('e: a save missing required fields is rejected', (() => {
  const bad = sampleSave();
  delete bad.run.player;
  return validateSave(bad) === null;
})(), '');
check('e: a save with a non-array zombies list is rejected', (() => {
  const bad = sampleSave();
  bad.run.zombies = 'nope';
  return validateSave(bad) === null;
})(), '');
check('e: discardBadSave clears a stale save and reports it', (() => {
  store.set(SAVE_KEY, 'garbage');
  return discardBadSave() === true && !hasSave();
})(), '');
check('e: discardBadSave leaves a good save alone', (() => {
  writeSave(sampleSave());
  return discardBadSave() === false && hasSave();
})(), '');
check('e: discardBadSave reports nothing when there is no save at all', (() => {
  store.delete(SAVE_KEY);
  return discardBadSave() === false;
})(), '');
check('e: the menu shows the stale-save notice when one was discarded', menu.includes('Lưu cũ không tương thích'), '');
check('e: a save with a null wound entry is rejected (isBleeding would throw on load)', (() => {
  const bad = sampleSave();
  bad.run.medical.wounds = [null];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a wound missing its type is rejected', (() => {
  const bad = sampleSave();
  bad.run.medical.wounds = [{ id: 1, part: 'arm' }];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a zombie missing hp is rejected', (() => {
  const bad = sampleSave();
  delete bad.run.zombies[0].hp;
  return validateSave(bad) === null;
})(), '');
check('e: a save with a car missing its trunk is rejected (trunk.map would throw)', (() => {
  const bad = sampleSave();
  delete bad.run.cars[0].trunk;
  return validateSave(bad) === null;
})(), '');
check('e: a save with a built object missing its loot is rejected (loot.map would throw)', (() => {
  const bad = sampleSave();
  delete bad.run.built[0].loot;
  return validateSave(bad) === null;
})(), '');
check('e: a save with container loot that is not an array is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLoot = [['3:f2', 'not-an-array']];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a ground item that is null is rejected', (() => {
  const bad = sampleSave();
  bad.run.groundItems = [{ x: 1, y: 2, item: null }];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a non-object skill entry is rejected', (() => {
  const bad = sampleSave();
  bad.run.skills.strength = 'high';
  return validateSave(bad) === null;
})(), '');
check('e: a save with an unknown item def is rejected (itemDef would throw on load)', (() => {
  const bad = sampleSave();
  bad.run.inventory.items[0] = { defId: 'bogus_item', condition: 100 };
  return validateSave(bad) === null;
})(), '');
check('e: a save with an unknown def in a car trunk is rejected', (() => {
  const bad = sampleSave();
  bad.run.cars[0].trunk = [{ defId: 'bogus_item', condition: 100 }];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a non-pair doorOpen entry is rejected (Map would throw)', (() => {
  const bad = sampleSave();
  bad.run.doorOpen = [null];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a non-pair interiors entry is rejected', (() => {
  const bad = sampleSave();
  bad.run.interiors = [3];
  return validateSave(bad) === null;
})(), '');
check('e: a save with a malformed helicopter field is rejected', (() => {
  const bad = sampleSave();
  bad.run.helicopter = { nextEventMin: 'soon' };
  return validateSave(bad) === null;
})(), '');
check('e: a save with a negative baseCapacity is rejected', (() => {
  const bad = sampleSave();
  bad.run.inventory.baseCapacity = -5;
  return validateSave(bad) === null;
})(), '');
check('e: an old save without the helicopter field still validates', (() => {
  const old = sampleSave();
  delete old.run.helicopter;
  return validateSave(old) !== null;
})(), '');
check('e: the well-formed sample save still validates (no false positives)', validateSave(sampleSave()) !== null, '');

// --- summary ----------------------------------------------------------------------------------
try { unlinkSync(out); } catch { /* already gone */ }
console.log(fail === 0 ? '\nE2E AUDIT ALL OK' : `\nE2E AUDIT ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
