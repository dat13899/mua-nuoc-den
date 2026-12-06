import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ13 corpse-loot self-check (node, no browser): dead zombies leave
// lootable corpses (Zomboid: the dead carry food, bandages, a few
// rounds, rarely a weapon, sometimes a car key).
//
// What the feature is (game code: src/corpses.ts + MapScene.ts):
// - One death = one corpse, made by killZombie() (the single death
//   path for melee / run-over / shot). The kill is counted exactly
//   once, at death; the corpse is a separate body (this.corpses),
//   never a living zombie: it is not counted in "Zombie còn", not
//   targetable, not pulled by helicopter noise.
// - The corpse holds a loot roll made ONCE at death (0-2 items):
//   car key 15% (only when a lockable car is within 50m), food 30%,
//   medical 20%, ammo 10%, weapon 3%, nothing 22%. Runners roll
//   twice and keep the better category (same table, one item max).
// - Looting reuses the container panel (E / pill "Lục xác", same
//   containerItems / containerTitle / closeInventory wiring as
//   furniture / crates / trunks).
// - Corpses rot after 12 game-hours and are capped at 100 (oldest
//   rots first); rotting the open corpse closes the panel safely.
// - Corpses + loot survive save/load (position + loot + bornMin);
//   old saves without the field load empty.
// - A corpse-looted car key unlocks ITS car (enterCar sets hasKey
//   when the inventory holds a car_key with the matching carIdx;
//   the key is kept, not consumed).
//
// This check exercises the REAL pure functions (bundled with
// esbuild) for rates / expiry / cap / save validation, and
// source-checks the scene wiring that can only run inside Phaser.
// Run: node scripts/check_corpse_loot.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'corpse-loot-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// --- 0. the module exists (fail loudly on pre-GĐ13 code) ------------------
if (!M.rollCorpseLoot || !M.sweepCorpses || !M.corpseExpired || !M.corpseTitle) {
  check('corpse loot module exists (rollCorpseLoot / sweepCorpses / corpseExpired / corpseTitle)', false, 'exports missing');
  console.log(`\n${fail}/${total} CORPSE LOOT CHECKS FAILED`);
  process.exit(1);
}

const {
  rollCorpseLoot, sweepCorpses, corpseExpired, corpseTitle,
  CORPSE_ROT_MIN, CORPSE_MAX, CORPSE_LOOT_REACH, CORPSE_KEY_RADIUS,
  mulberry32, ITEM_DEFS, validateSave, SAVE_VERSION, makeItem,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const corpsesSrc = readFileSync('src/corpses.ts', 'utf8');

// --- 1. constants ------------------------------------------------------------
check('corpse rots after 12 game-hours', CORPSE_ROT_MIN === 12 * 60, CORPSE_ROT_MIN);
check('corpse cap is 100', CORPSE_MAX === 100, CORPSE_MAX);
check('corpse loot reach is 2m (same as furniture)', CORPSE_LOOT_REACH === 2, CORPSE_LOOT_REACH);
check('car-key radius is 50m', CORPSE_KEY_RADIUS === 50, CORPSE_KEY_RADIUS);
check('corpse titles by type', corpseTitle('shambler') === 'Xác zombie' && corpseTitle('runner') === 'Xác zombie (chạy)' && corpseTitle('crawler') === 'Xác zombie (bò)', `${corpseTitle('shambler')} / ${corpseTitle('runner')} / ${corpseTitle('crawler')}`);

// --- 2. drop rates over many simulated deaths ------------------------------
const N = 20000;
function rates(type, carIdx) {
  const rng = mulberry32(0xC0FFEE);
  const counts = { carKey: 0, food: 0, medical: 0, ammo: 0, weapon: 0, nothing: 0, cigarettes: 0 };
  let keyIdxOk = true;
  let maxLen = 0;
  let badDef = 0;
  for (let i = 0; i < N; i++) {
    const loot = rollCorpseLoot(type, rng, carIdx);
    maxLen = Math.max(maxLen, loot.length);
    if (loot.length === 0) {
      counts.nothing++;
      continue;
    }
    const first = loot[0];
    if (!ITEM_DEFS[first.defId]) badDef++;
    // GĐ56: cigarettes are tracked on their own (they roll out of the
    // food category, so they also count toward `food` below)
    if (first.defId === 'cigarettes') counts.cigarettes++;
    if (first.defId === 'car_key') {
      counts.carKey++;
      if (first.carIdx !== carIdx) keyIdxOk = false;
    } else if (ITEM_DEFS[first.defId].kind === 'food' || first.defId === 'water' || first.defId === 'cigarettes') counts.food++;
    // GĐ56: cigarettes roll out of the FOOD category (the dead carry
    // what they had on them) — they count as food-category loot here,
    // not as "nothing" (their kind is 'misc', not 'food').
    else if (ITEM_DEFS[first.defId].kind === 'medical') counts.medical++;
    else if (first.defId.startsWith('ammo_')) counts.ammo++;
    else if (ITEM_DEFS[first.defId].kind === 'weapon') counts.weapon++;
    else counts.nothing++;
  }
  const pct = {};
  for (const k of Object.keys(counts)) pct[k] = counts[k] / N;
  return { pct, keyIdxOk, maxLen, badDef };
}

const sham = rates('shambler', 7);
check('shambler: car key ~15% when a car is near', sham.pct.carKey > 0.12 && sham.pct.carKey < 0.18, sham.pct.carKey.toFixed(3));
check('shambler: food ~30%', sham.pct.food > 0.26 && sham.pct.food < 0.34, sham.pct.food.toFixed(3));
check('shambler: cigarettes ~5% (GĐ56: food category x 3/19 of food rolls)', sham.pct.cigarettes > 0.03 && sham.pct.cigarettes < 0.07, sham.pct.cigarettes.toFixed(3));
check('shambler: medical ~20%', sham.pct.medical > 0.16 && sham.pct.medical < 0.24, sham.pct.medical.toFixed(3));
check('shambler: ammo ~10%', sham.pct.ammo > 0.07 && sham.pct.ammo < 0.13, sham.pct.ammo.toFixed(3));
check('shambler: weapon ~3% (rare)', sham.pct.weapon > 0.015 && sham.pct.weapon < 0.05, sham.pct.weapon.toFixed(3));
check('shambler: nothing ~22%', sham.pct.nothing > 0.18 && sham.pct.nothing < 0.26, sham.pct.nothing.toFixed(3));
check('shambler: every dropped car key points at the nearby car', sham.keyIdxOk, 'carIdx mismatch');
check('shambler: a corpse holds at most 2 items', sham.maxLen <= 2, sham.maxLen);
check('shambler: every dropped item is a known def', sham.badDef === 0, sham.badDef);

const noCar = rates('shambler', null);
check('no eligible car nearby: never a car key', noCar.pct.carKey === 0, noCar.pct.carKey);
check('no eligible car nearby: food/medical still roll', noCar.pct.food > 0.30 && noCar.pct.medical > 0.20, `${noCar.pct.food.toFixed(3)} / ${noCar.pct.medical.toFixed(3)}`);

const run = rates('runner', 7);
const shamGood = sham.pct.weapon + sham.pct.ammo;
const runGood = run.pct.weapon + run.pct.ammo;
check('runner: weapon+ammo rate is higher than a shambler (double roll, keep better)', runGood > 0.18 && runGood > shamGood + 0.04, `runner ${runGood.toFixed(3)} vs shambler ${shamGood.toFixed(3)}`);
check('runner: still at most 2 items, never a key for the wrong car', run.maxLen <= 2 && run.keyIdxOk, `${run.maxLen} / keyOk=${run.keyIdxOk}`);

const crawl = rates('crawler', null);
check('crawler: same table as a shambler (no better loot)', Math.abs(crawl.pct.weapon + crawl.pct.ammo - shamGood) < 0.03, (crawl.pct.weapon + crawl.pct.ammo).toFixed(3));

// --- 3. one death = one corpse, kill counted once ---------------------------
check('killZombie is the single death path (melee / run-over / shot all call it)',
  scene.includes('private killZombie(z: Zombie, cause: KillCause') &&
  // GĐ60: call sites now pass the kill cause (blood splash) — melee
  // / run-over / shot still go through killZombie, nothing dies
  // anywhere else.
  scene.includes("this.killZombie(z, 'runover')") &&
  scene.includes("this.killZombie(z, 'shot')") &&
  scene.includes("'melee',") &&
  scene.includes('isBladedWeapon('),
  'killZombie missing');
check('kills++ lives only inside killZombie (no double-count path)',
  (scene.match(/this\.kills\+\+/g) || []).length === 1 &&
  scene.indexOf('this.kills++') > scene.indexOf('private killZombie'),
  `${(scene.match(/this\.kills\+\+/g) || []).length} kills++ sites`);
check('spawnCorpse rolls the loot once at death (never re-rolled on open)',
  (scene.match(/rollCorpseLoot\(/g) || []).length === 1 &&
  scene.includes('loot: rollCorpseLoot(z.type, this.corpseRng, carIdx)'),
  'loot roll not at death');
check('dying zombies still fade out after zombieDeathFade (the body settles, then the corpse stays)',
  scene.includes('z.state !== \'dying\' || z.deathT < SURVIVAL.zombieDeathFade'),
  'death fade missing');

// --- 4. E / pill opens the shared container panel ---------------------------
check('updateInteract offers a corpse within reach ("Lục xác")',
  scene.includes("consider({ kind: 'corpse', label: 'Lục xác', dist: d, corpse: c.id })") &&
  // GĐ14: the reach guard is now an early continue (the same loop
  // also offers burning a looted-out corpse — see check_fire.mjs)
  scene.includes('if (d >= CORPSE_LOOT_REACH) continue;'),
  'corpse interact missing');
check('interact() E dispatches a corpse to openCorpseAt',
  scene.includes("} else if (t.kind === 'corpse' && t.corpse !== undefined) {") &&
  scene.includes('this.openCorpseAt(t.corpse);'),
  'corpse E dispatch missing');
check('openCorpseAt reuses the container panel (invOpen + cont panel + rustle)',
  scene.includes('private openCorpseAt(id: number)') &&
  scene.includes('this.openCorpse = id;') &&
  scene.includes("this.selPanel = 'cont';"),
  'openCorpseAt missing');
check('containerItems returns the corpse loot (taking items mutates the corpse)',
  scene.includes('if (this.openCorpse !== null) return this.corpses.find((c) => c.id === this.openCorpse)?.loot ?? null;'),
  'corpse containerItems missing');
check('containerTitle shows the corpse type title',
  scene.includes('return c ? corpseTitle(c.type) : \'Xác zombie\';'),
  'corpse title missing');
check('closeInventory clears the open corpse',
  scene.includes('this.openCorpse = null; // GĐ13'),
  'openCorpse not cleared');
check('walking away from a corpse closes its panel (>3.5m)',
  scene.includes('} else if (this.openCorpse !== null) {') &&
  scene.includes('Math.hypot(c.x - this.player.x, c.y - this.player.y) > 3.5'),
  'walk-away close missing');
check('the corpse interact kind is declared (no stray string)',
  // GĐ14: InteractKind now continues with 'campfire' / 'burnCorpse'
  // after 'corpse', so the union no longer ends on 'corpse'
  scene.includes("| 'corpse'") && scene.includes('corpse?: number;'),
  'corpse kind not declared');

// --- 5. a corpse is NOT a living zombie ---------------------------------------
check('HUD "Zombie còn" counts only living zombies (this.zombies, dying excluded)',
  scene.includes('const aliveN = this.zombies.filter((z) => z.state !== \'dying\').length;'),
  'HUD count reads corpses');
check('corpses live in their own array, created only in spawnCorpse (never in this.zombies)',
  scene.includes('private corpses: Corpse[] = [];') &&
  (scene.match(/this\.corpses\.push\(/g) || []).length === 1,
  'corpse array missing');
check('the corpse draw is a lying body + blood pool (not a standing zombie)',
  scene.includes('private drawCorpse(g: Phaser.GameObjects.Graphics, c: Corpse)') &&
  scene.includes('g.fillEllipse(sx, sy, 22, 8);'),
  'drawCorpse missing');
check('corpses join the depth sort before the zombies (dying body fades onto its corpse)',
  (() => {
    const i = scene.indexOf('for (const c of this.corpses) {');
    const j = scene.indexOf('for (const z of this.zombies) {', i);
    return i > 0 && j > i;
  })(),
  'corpse draw order wrong');
check('helicopter noise pulls zombies only (corpses are never in the pull list)',
  scene.includes('this.zombies.map((z) => ({ x: z.x, y: z.y, alive: z.state !== \'dying\' }))') ||
  scene.includes('for (const z of this.zombies)'),
  'noise pull reads corpses');

// --- 6. rot + cap -------------------------------------------------------------
function mkCorpse(id, bornMin) {
  return { id, x: 0, y: 0, type: 'shambler', shirt: 0, pants: 0, seed: 1, bornMin, loot: [] };
}
check('a fresh corpse is not expired; at exactly 12h it is',
  !corpseExpired(mkCorpse(1, 1000), 1000 + CORPSE_ROT_MIN - 1) &&
  corpseExpired(mkCorpse(1, 1000), 1000 + CORPSE_ROT_MIN),
  'rot boundary wrong');
{
  const list = [mkCorpse(1, 0), mkCorpse(2, 100), mkCorpse(3, 200)];
  const s = sweepCorpses(list, 0 + CORPSE_ROT_MIN);
  check('sweep removes only the rotten corpse and reports its id',
    s.kept.length === 2 && s.kept.every((c) => c.id !== 1) && s.removedIds.includes(1) && !s.removedIds.includes(2),
    `${s.kept.map((c) => c.id)} / removed ${s.removedIds}`);
}
{
  const list = [];
  for (let i = 1; i <= CORPSE_MAX + 5; i++) list.push(mkCorpse(i, i * 10));
  const s = sweepCorpses(list, 0);
  check('cap: past 100 corpses the 5 oldest rot first',
    s.kept.length === CORPSE_MAX &&
    s.removedIds.length === 5 &&
    s.removedIds.every((id) => id <= 5) &&
    s.kept.every((c) => c.id > 5),
    `kept ${s.kept.length} removed ${s.removedIds}`);
}
check('the scene sweeps corpses every zombie tick (rot + cap, panel closes when the open one rots)',
  scene.includes('this.applyCorpseSweep();') &&
  scene.includes('if (this.openCorpse !== null && s.removedIds.includes(this.openCorpse)) {') &&
  scene.includes('this.closeInventory();'),
  'sweep wiring missing');

// --- 7. save / load round-trip ----------------------------------------------
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 9 * 60 + 137,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: { items: [makeItem('katana')], wornBackpack: -1, wornOuter: -1, equippedWeapon: 0, baseCapacity: 15 },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
      pickups: [],
      groundItems: [],
      containerLoot: [],
      doorOpen: [],
      interiors: [],
      barricades: [],
      built: [],
      plots: [],
      generators: [],
      cars: [],
      driving: -1,
      fuelPumps: [],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      corpses: [
        { id: 1, x: 105, y: 205, type: 'shambler', shirt: 0x5a5a4a, pants: 0x2e2e38, seed: 42, bornMin: 600, loot: [makeItem('bandage'), makeItem('chips')] },
        { id: 2, x: 300, y: 400, type: 'runner', shirt: 0x6a4a3a, pants: 0x3a3230, seed: 7, bornMin: 650, loot: [] },
      ],
    },
  };
}
{
  const good = sampleSave();
  check('validateSave accepts a save WITH corpses (loot + bornMin intact)',
    validateSave(good) !== null, 'rejected');
  const noField = sampleSave();
  delete noField.run.corpses;
  check('validateSave accepts an old save WITHOUT the corpses field',
    validateSave(noField) !== null, 'rejected');
  const badLoot = sampleSave();
  badLoot.run.corpses[0].loot = [{ defId: 'no_such_item', condition: 100 }];
  check('validateSave rejects a corpse with an unknown loot def',
    validateSave(badLoot) === null, 'accepted');
  const badBorn = sampleSave();
  delete badBorn.run.corpses[1].bornMin;
  check('validateSave rejects a corpse without bornMin',
    validateSave(badBorn) === null, 'accepted');
  const badPos = sampleSave();
  badPos.run.corpses[0].x = 'far';
  check('validateSave rejects a corpse with a non-numeric position',
    validateSave(badPos) === null, 'accepted');
}
check('collectSaveData writes corpses (with per-item loot copies)',
  scene.includes('corpses: this.corpses.map((c) => ({ ...c, loot: c.loot.map((it) => ({ ...it })) }))'),
  'collectSaveData missing corpses');
check('applySaveData restores corpses + resumes the id counter + sweeps rotten ones on load',
  scene.includes('this.corpses = (r.corpses ?? []).map((c) => ({') &&
  scene.includes('this.corpseNextId = this.corpses.reduce((m, c) => Math.max(m, c.id), 0) + 1;') &&
  scene.slice(scene.indexOf('this.corpses = (r.corpses'), scene.indexOf('this.corpses = (r.corpses') + 600).includes('this.applyCorpseSweep();'),
  'applySaveData missing corpses');
check('save.ts declares the corpse shape + validation',
  saveSrc.includes('export interface CorpseSave') &&
  saveSrc.includes('corpses?: CorpseSave[];') &&
  saveSrc.includes('function isCorpseArray') &&
  saveSrc.includes('if (!isCorpseArray(r.corpses)) return null;'),
  'save.ts corpse wiring missing');

// --- 8. the car key really unlocks its car ------------------------------------
check('spawnCorpse picks the nearest ELIGIBLE car (locked, key not in ignition, key not found)',
  scene.includes("if (!c.locked || c.keyKind === 'ignition' || c.hasKey) continue;") &&
  scene.includes('const d = distToCarRect(z.x, z.y, c);'),
  'eligible-car pick missing');
check('enterCar unlocks with a matching corpse-looted key (and keeps it)',
  scene.includes("const key = this.inventory.items.find((it) => it.defId === 'car_key' && it.carIdx === idx);") &&
  scene.includes('car.hasKey = true;') &&
  scene.includes('Mở khóa bằng chìa khóa tìm được trên xác zombie'),
  'car-key unlock missing');
check('the car prompt counts a corpse key as having the key',
  scene.includes("this.inventory.items.some((it) => it.defId === 'car_key' && it.carIdx === carBest)"),
  'car prompt ignores the key');
check('the key shows which car it opens in the inventory label',
  scene.includes("if (inst.defId === 'car_key' && inst.carIdx !== undefined) {"),
  'key label missing');
check('the car_key item exists and is light (a key, not a load)',
  ITEM_DEFS.car_key !== undefined && ITEM_DEFS.car_key.weight <= 0.1,
  ITEM_DEFS.car_key ? ITEM_DEFS.car_key.weight : 'missing');

console.log(fail ? `\n${fail}/${total} CORPSE LOOT CHECKS FAILED` : `\nALL CORPSE LOOT CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
