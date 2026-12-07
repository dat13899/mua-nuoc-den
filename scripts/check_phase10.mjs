import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ10 logic self-check (node, no browser): bundles src/difficulty.ts,
// src/audio.ts, src/save.ts, src/render.ts, src/items.ts, src/food.ts
// and src/survival.ts with esbuild and asserts the save/load round-trip
// (incl. permadeath + version + corrupt saves), difficulty multipliers,
// the audio module's no-audio safety, building colour variety, road
// joint geometry, tree scatter, the rainwater-boil recipe, the bat loot
// fix, and source-checks the scene wiring (menu / pause / autosave /
// delete-on-death). Run: node scripts/check_phase10.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts / audio.ts use it at call time)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = __checkJoin(__checkTmpdir(), 'phase10-bundle.mjs');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  ITEM_DEFS, makeItem, Inventory, LOOT_TABLES,
  SURVIVAL,
  cookRecipeById,
  // GĐ10
  DIFFICULTY, difficultyById, lootCountScaled, zombieCountScaled,
  SoundFX, loadAudioSettings, saveAudioSettings,
  SAVE_VERSION, SAVE_KEY, validateSave, readSave, writeSave, deleteSave, hasSave, discardBadSave, saveSummary,
  serializeInventory, deserializeInventory,
  roofColorFor, wallColorFor, roadJointRadii, scatterTrees,
  DEFAULT_ZOOM,
  mulberry32, distToSegment,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const main = readFileSync('src/main.ts', 'utf8');
const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');

// --- difficulty ---------------------------------------------------------------
check('difficulty: easy/normal/hard all exist', DIFFICULTY.easy && DIFFICULTY.normal && DIFFICULTY.hard, '');
check('difficulty: normal is the identity (all mults 1)', ['zombieCountMult', 'zombieDamageMult', 'zombieHpMult', 'lootMult', 'drainMult', 'knoxMult'].every((k) => DIFFICULTY.normal[k] === 1), JSON.stringify(DIFFICULTY.normal));
check('difficulty: easy is kinder than normal on every axis', DIFFICULTY.easy.zombieCountMult < 1 && DIFFICULTY.easy.zombieDamageMult < 1 && DIFFICULTY.easy.lootMult > 1 && DIFFICULTY.easy.drainMult < 1 && DIFFICULTY.easy.knoxMult > 1, JSON.stringify(DIFFICULTY.easy));
check('difficulty: hard is harsher than normal on every axis', DIFFICULTY.hard.zombieCountMult > 1 && DIFFICULTY.hard.zombieDamageMult > 1 && DIFFICULTY.hard.lootMult < 1 && DIFFICULTY.hard.drainMult > 1 && DIFFICULTY.hard.knoxMult < 1, JSON.stringify(DIFFICULTY.hard));
check('difficulty: exact multipliers recorded', DIFFICULTY.easy.zombieCountMult === 0.6 && DIFFICULTY.easy.zombieDamageMult === 0.75 && DIFFICULTY.easy.zombieHpMult === 0.9 && DIFFICULTY.easy.lootMult === 1.5 && DIFFICULTY.easy.drainMult === 0.8 && DIFFICULTY.easy.knoxMult === 1.25 && DIFFICULTY.hard.zombieCountMult === 1.5 && DIFFICULTY.hard.zombieDamageMult === 1.25 && DIFFICULTY.hard.zombieHpMult === 1.1 && DIFFICULTY.hard.lootMult === 0.7 && DIFFICULTY.hard.drainMult === 1.2 && DIFFICULTY.hard.knoxMult === 0.75, '');
check('difficultyById: unknown id falls back to normal', difficultyById('bogus').id === 'normal', difficultyById('bogus').id);
check('lootCountScaled: 10 items -> 15 easy / 10 normal / 7 hard', lootCountScaled(10, 1.5) === 15 && lootCountScaled(10, 1) === 10 && lootCountScaled(10, 0.7) === 7, `${lootCountScaled(10, 1.5)}/${lootCountScaled(10, 0.7)}`);
check('zombieCountScaled: 40 zombies -> 24 easy / 60 hard', zombieCountScaled(40, 0.6) === 24 && zombieCountScaled(40, 1.5) === 60, `${zombieCountScaled(40, 0.6)}/${zombieCountScaled(40, 1.5)}`);
check('zombieCountScaled: never drops below 1', zombieCountScaled(1, 0.1) === 1, zombieCountScaled(1, 0.1));
check('MapScene wires difficulty into zombies (hp / count / damage / drain / loot / knox)',
  scene.includes('this.difficulty.zombieHpMult') && scene.includes('zombieCountScaled') && scene.includes('this.difficulty.zombieDamageMult') && scene.includes('this.difficulty.drainMult') && scene.includes('lootCountScaled') && scene.includes('this.difficulty.knoxMult'), '');

// --- save / load --------------------------------------------------------------
// A realistic mid-run save, in the real SaveData shape (version /
// savedAt / difficulty / run{...}) — the same shape collectSaveData
// emits in MapScene.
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
    },
  };
}

check('save: SAVE_VERSION is 1 and SAVE_KEY is namespaced', SAVE_VERSION === 1 && SAVE_KEY === 'zomboid-hanoi-save-v1', `${SAVE_VERSION}/${SAVE_KEY}`);
check('save: validateSave accepts a well-formed save', validateSave(sampleSave()) !== null, '');
check('save: writeSave -> hasSave -> readSave round-trips the whole state', (() => {
  writeSave(sampleSave());
  if (!hasSave()) return false;
  const back = readSave();
  if (back === null) return false;
  const r = back.run;
  return r.runSeed === 12345 && r.clockMin === 9 * 60 + 137 && r.kills === 5 &&
    r.player.x === 100 && r.player.health === 80 && r.player.sneaking === false &&
    r.character.occupationId === 'firefighter' && r.character.traitIds[0] === 'strong' &&
    r.skills.strength.level === 3 && r.skills.strength.xp === 45 &&
    r.inventory.items.length === 3 && r.inventory.items[0].defId === 'katana' && r.inventory.equippedWeapon === 0 &&
    r.medical.knox === null && r.zombies.length === 1 && r.zombies[0].hp === 50 && r.zombies[0].type === 'shambler' &&
    r.hordes[0].cx === 500 && r.pickups[0].defId === 'canned_food' && r.groundItems[0].item.defId === 'water' &&
    r.containerLoot[0][0] === '3:f2' && r.containerLoot[0][1][0].defId === 'bandage' &&
    r.doorOpen[0][0] === '3' && r.doorOpen[0][1] === true && r.barricades[0][1].planks === 2 &&
    r.built[0].kind === 'wall' && r.plots[0][1].crop === 'cabbage' && r.plots[0][1].progress === 0.3 &&
    r.generators[0].fuel === 5 && r.cars[0].trunk[0].defId === 'gasoline' && r.cars[0].type === 'sedan' &&
    r.driving === -1 && r.fuelPumps[0].supply === 400 && r.radioOn === true && r.radioMin === 3 && r.lastForecastDay === 1;
})(), '');
check('save: saveSummary describes the save (day + hour + kills)', (() => {
  const s = saveSummary(sampleSave());
  return typeof s === 'string' && s.includes('Ngày 1') && s.includes('11:17') && s.includes('5 zombie đã giết');
})(), saveSummary(sampleSave()));
check('save: deleteSave removes it (permadeath — the dead run is gone)', (() => {
  writeSave(sampleSave());
  deleteSave();
  return !hasSave() && readSave() === null;
})(), '');
check('save: a version mismatch is discarded cleanly (no throw, no valid save)', (() => {
  const bad = sampleSave();
  bad.version = 999;
  store.set(SAVE_KEY, JSON.stringify(bad));
  const back = readSave();
  return back === null && !hasSave();
})(), '');
check('save: corrupt JSON is discarded cleanly (never bricks the game)', (() => {
  store.set(SAVE_KEY, '{not json at all');
  const back = readSave();
  return back === null && !hasSave();
})(), '');
check('save: a save missing required fields is rejected', (() => {
  const bad = sampleSave();
  delete bad.run.player;
  return validateSave(bad) === null;
})(), '');
check('save: a save with a non-array zombies list is rejected', (() => {
  const bad = sampleSave();
  bad.run.zombies = 'nope';
  return validateSave(bad) === null;
})(), '');
check('save: discardBadSave clears a stale save and reports it', (() => {
  store.set(SAVE_KEY, 'garbage');
  return discardBadSave() === true && !hasSave();
})(), '');
check('save: discardBadSave leaves a good save alone', (() => {
  writeSave(sampleSave());
  return discardBadSave() === false && hasSave();
})(), '');
check('save: inventory serialises worn/equipped as indices and round-trips', (() => {
  const inv = new Inventory();
  const katana = makeItem('katana');
  const pack = makeItem('backpack_school');
  inv.add(katana);
  inv.add(pack);
  inv.add(makeItem('canned_food'));
  inv.wornBackpack = pack;
  const data = serializeInventory(inv, katana);
  if (data.wornBackpack !== 1 || data.equippedWeapon !== 0 || data.items.length !== 3) return false;
  const back = deserializeInventory(data);
  return back.inventory.items.length === 3 && back.inventory.items[0].defId === 'katana' &&
    back.inventory.wornBackpack !== null && back.inventory.wornBackpack.defId === 'backpack_school' &&
    back.equippedWeapon !== null && back.equippedWeapon.defId === 'katana';
})(), '');
check('save: MapScene deletes the save on death (Zomboid permadeath)', scene.includes('deleteSave()') && scene.includes('private die()'), '');
check('save: MapScene autosaves every in-game hour in update()', scene.includes('lastAutosaveHour') && scene.includes('this.saveGame()') && scene.includes('hourKey'), '');
check('save: MapScene restores a save in create() (applySaveData + registry continueSave)', scene.includes('applySaveData') && scene.includes("registry.get('continueSave')"), '');
check('save: MenuScene offers Continue only when a (valid) save exists', menu.includes('const save = readSave()') && menu.includes('if (save)') && menu.includes('Tiếp tục'), '');
check('save: main.ts boots the menu first (menu -> creation -> game)', main.includes('MenuScene') && main.indexOf('MenuScene') < main.indexOf('CreationScene') && main.indexOf('CreationScene') < main.indexOf('MapScene'), '');
check('save: check-entry.ts re-exports the new GĐ10 modules', readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/save'") && readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/difficulty'") && readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/audio'") && readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/render'"), '');

// --- pause --------------------------------------------------------------------
check('pause: Esc opens the pause overlay when nothing else is open (togglePause)', scene.includes('togglePause()') && scene.includes('private togglePause'), '');
check('pause: update() freezes the world while paused and Esc resumes', scene.includes('if (this.paused)') && scene.includes('this.resumeGame()'), '');
check('pause: the pause panel offers Save & quit to menu', scene.includes('quitToMenu') && scene.includes('Lưu & về menu'), '');
check('pause: quitToMenu saves before leaving', scene.includes('quitToMenu()') && scene.slice(scene.indexOf('private quitToMenu')).includes('saveGame()'), '');

// --- audio (no-audio safety) ---------------------------------------------------
check('audio: SoundFX constructs with no window / no AudioContext', (() => {
  const sfx = new SoundFX();
  return sfx !== null;
})(), '');
check('audio: every sound method is a no-op (no throw) without audio', (() => {
  const sfx = new SoundFX();
  try {
    sfx.unlock(); sfx.groan(); sfx.footstep(true); sfx.footstep(false);
    sfx.door(true); sfx.door(false); sfx.rustle(); sfx.knock(); sfx.craftDone();
    sfx.eat(); sfx.drink(); sfx.swing(); sfx.hit(); sfx.zombieDeath();
    sfx.click(); sfx.horn(); sfx.engineStart(); sfx.setEngineSpeed(10, 28);
    sfx.engineStop(); sfx.setRainLevel(1); sfx.setRainLevel(0);
    sfx.startMusic(); sfx.stopMusic(); sfx.stopAllLoops();
    return true;
  } catch (e) {
    return false;
  }
})(), '');
check('audio: settings load with sane defaults (volume 0.7, not muted, shake on)', (() => {
  store.delete('zomboid-settings-v1');
  const s = loadAudioSettings();
  return s.volume === 0.7 && s.muted === false && s.shake === true;
})(), JSON.stringify(loadAudioSettings()));
check('audio: settings round-trip (volume + mute persist)', (() => {
  saveAudioSettings({ volume: 0.5, muted: true, shake: false });
  const s = loadAudioSettings();
  return s.volume === 0.5 && s.muted === true && s.shake === false;
})(), '');
check('audio: volume is clamped to 0..1', (() => {
  saveAudioSettings({ volume: 2, muted: false, shake: true });
  const s = loadAudioSettings();
  return s.volume === 1;
})(), '');
check('audio: MapScene hooks the sounds (swing / hit / death / door / loot / craft / eat / drink / horn)', scene.includes('this.sfx.swing()') && scene.includes('this.sfx.hit()') && scene.includes('this.sfx.zombieDeath()') && scene.includes('this.sfx.door(') && scene.includes('this.sfx.rustle()') && scene.includes('this.sfx.craftDone()') && scene.includes('this.sfx.eat()') && scene.includes('this.sfx.drink()') && scene.includes('this.sfx.horn()'), '');
check('audio: MapScene drives the ambience (footsteps / groans / rain / engine) per frame', scene.includes('tickAmbientAudio') && scene.includes('this.sfx.footstep(') && scene.includes('this.sfx.groan()') && scene.includes('setRainLevel') && scene.includes('setEngineSpeed'), '');
check('audio: menu settings expose volume / mute / shake', menu.includes('Âm lượng') && menu.includes('Tắt tiếng') && menu.includes('Rung màn hình'), '');

// --- graphics: building variety ------------------------------------------------
check('render: roof colour is deterministic per building index', roofColorFor('house', 7) === roofColorFor('house', 7), '');
check('render: roof colours vary across houses (not one flat colour)', (() => {
  const set = new Set();
  for (let i = 0; i < 40; i++) set.add(roofColorFor('house', i));
  return set.size >= 3;
})(), '');
check('render: different categories get different roof palettes', roofColorFor('commercial', 0) !== roofColorFor('house', 0) || roofColorFor('school', 0) !== roofColorFor('house', 0), '');
check('render: wall colours vary across houses', (() => {
  const set = new Set();
  for (let i = 0; i < 40; i++) set.add(wallColorFor('house', i, 'E'));
  return set.size >= 3;
})(), '');
check('render: the south wall face is shaded darker than the east face', (() => {
  const lum = (c) => 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
  return lum(wallColorFor('house', 5, 'S')) < lum(wallColorFor('house', 5, 'E'));
})(), '');
check('render: colours stay muted (no channel brighter than 0xe0 — Zomboid palette)', (() => {
  for (const cat of ['house', 'apartments', 'commercial', 'school', 'industrial']) {
    for (let i = 0; i < 10; i++) {
      for (const c of [roofColorFor(cat, i), wallColorFor(cat, i, 'E'), wallColorFor(cat, i, 'S')]) {
        if (((c >> 16) & 255) > 0xe0 || ((c >> 8) & 255) > 0xe0 || (c & 255) > 0xe0) return false;
      }
    }
  }
  return true;
})(), '');
check('render: MapScene draws buildings with the per-building colours', scene.includes('roofColorFor(b.cat, bIdx)') && scene.includes('wallColorFor(b.cat, bIdx'), '');

// --- graphics: road joints ------------------------------------------------------
check('render: road joint ellipse is wider than tall (iso squashed circle)', (() => {
  const { rx, ry } = roadJointRadii(6);
  return rx > ry && approx(ry / rx, 0.577, 0.01);
})(), JSON.stringify(roadJointRadii(6)));
check('render: joint radius scales with road width', roadJointRadii(8).rx > roadJointRadii(4).rx, '');
check('render: MapScene caps road corners with joint ellipses', scene.includes('roadJointRadii') && scene.includes('fillEllipse(p.x, p.y, rx * 2, ry * 2)'), '');

// --- graphics: trees -------------------------------------------------------------
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const trees = scatterTrees(map, 20261205);
check('render: tree scatter is deterministic (same seed -> same trees)', (() => {
  const again = scatterTrees(map, 20261205);
  return again.length === trees.length && again.every((t, i) => t.x === trees[i].x && t.y === trees[i].y);
})(), '');
check('render: a modest number of trees (50..400, not a forest)', trees.length >= 50 && trees.length <= 400, trees.length);
check('render: trees stay inside the map bounds', (() => {
  const xs = map.buildings.flatMap((b) => b.poly.map((p) => p[0]));
  const ys = map.buildings.flatMap((b) => b.poly.map((p) => p[1]));
  const minX = Math.min(...xs) - 40;
  const maxX = Math.max(...xs) + 40;
  const minY = Math.min(...ys) - 40;
  const maxY = Math.max(...ys) + 40;
  return trees.every((t) => t.x >= minX && t.x <= maxX && t.y >= minY && t.y <= maxY);
})(), '');
check('render: trees keep 6m apart (no clumps)', (() => {
  for (let i = 0; i < trees.length; i++) {
    for (let j = i + 1; j < trees.length; j++) {
      const dx = trees[i].x - trees[j].x;
      const dy = trees[i].y - trees[j].y;
      if (dx * dx + dy * dy < 35) return false; // < ~5.9m
    }
  }
  return true;
})(), '');
check('render: trees are not inside buildings or water', (() => {
  const inPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  for (const t of trees) {
    for (const b of map.buildings) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of b.poly) {
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
      if (t.x < minX || t.x > maxX || t.y < minY || t.y > maxY) continue;
      if (inPoly(t.x, t.y, b.poly)) return false;
    }
    for (const w of map.water) if (inPoly(t.x, t.y, w.poly)) return false;
  }
  return true;
})(), '');
check('render: trees keep 2.5m clear of roads', (() => {
  // coarse pre-filter by road bbox, then exact segment distance
  for (const t of trees) {
    for (const r of map.roads) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of r.pts) {
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
      if (t.x < minX - 3 || t.x > maxX + 3 || t.y < minY - 3 || t.y > maxY + 3) continue;
      for (let s = 0; s + 1 < r.pts.length; s++) {
        const d = distToSegment(t.x, t.y, r.pts[s][0], r.pts[s][1], r.pts[s + 1][0], r.pts[s + 1][1]);
        if (d < r.w / 2 + 2.5) return false;
      }
    }
  }
  return true;
})(), '');
check('render: MapScene draws trees in the depth sort and blocks on trunks', scene.includes('drawTree(gg, it.tree)') && scene.includes('treesNear(x, y, 2)'), '');

// --- graphics: player readability ------------------------------------------------
check('render: default zoom raised from 0.55 to 0.75 (UI polish: was 0.65)', DEFAULT_ZOOM === 0.75 && scene.includes('private zoom = DEFAULT_ZOOM') && !scene.includes('private zoom = 0.55'), '');
check('render: a pale ring is drawn under the player', scene.includes('strokeEllipse(sx, sy - 1, ringR * 2'), '');

// --- rainwater boiling (GĐ8 debt) ------------------------------------------------
check('rainwater: the item exists (drink, 1.0 kg, gives no thirst — must be boiled)', ITEM_DEFS.rainwater && ITEM_DEFS.rainwater.kind === 'drink' && ITEM_DEFS.rainwater.thirst === 0 && ITEM_DEFS.rainwater.weight === 1, JSON.stringify(ITEM_DEFS.rainwater));
check('rainwater: a boil recipe exists at the stove (rainwater -> clean water, 5s)', (() => {
  const r = cookRecipeById('boil_rainwater');
  return r !== undefined && r.ingredients.some((i) => i.id === 'rainwater') && r.result?.id === 'water' && r.timeSec === 5 && r.needsStove === true;
})(), JSON.stringify(cookRecipeById('boil_rainwater')));
check('rainwater: the collector now gives rainwater, not clean water', scene.includes("makeItem('rainwater', this.clockMin)") && scene.includes('cần đun sôi trước khi uống'), '');
check('rainwater: drinking it raw poisons the player (and warns)', scene.includes("inst.defId === 'rainwater'") && scene.includes('addFoodPoisoning'), '');

// --- balance ----------------------------------------------------------------------
check('balance: the baseball bat is lootable now (shelf + trunk — was dead content)', LOOT_TABLES.shelf.entries.some((e) => e.id === 'bat') && LOOT_TABLES.trunk.entries.some((e) => e.id === 'bat'), '');
check('balance: day-1 road pickups exist (12 food + 12 water, Zomboid day-1 scavenge)', SURVIVAL.foodCount === 12 && SURVIVAL.waterCount === 12, `${SURVIVAL.foodCount}/${SURVIVAL.waterCount}`);
check('balance: zombie numbers in range (200 start, cap 400 — Zomboid town density)', SURVIVAL.zombieCount === 200, SURVIVAL.zombieCount);
check('balance: katana still kills a shambler in 2 hits (25 dmg vs 50 HP)', SURVIVAL.attackDamage * 2 >= SURVIVAL.zombieHp, `${SURVIVAL.attackDamage * 2} vs ${SURVIVAL.zombieHp}`);
check('balance: hunger/thirst last a Zomboid day (24h / 32h of game time — fix-balance, was 14h / 10h)', approx(SURVIVAL.hungerDrainPerMin, 100 / (24 * 60)) && approx(SURVIVAL.thirstDrainPerMin, 100 / (32 * 60)), '');

// --- summary ----------------------------------------------------------------------------------
try { unlinkSync(out); } catch { /* already gone */ }
console.log(fail === 0 ? '\nGĐ10 ALL OK' : `\nGĐ10 ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
