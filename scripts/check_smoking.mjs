// GĐ56 smoking self-check (node, no browser): bundles the pure modules
// with esbuild and asserts cigarettes + lighter + loot, the smoke timed
// action's relief numbers, the Smoker trait + starting kit, the
// withdrawal curve, the danger blocks, and the save round-trip.
// Run: node scripts/check_smoking.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// --- node localStorage polyfill (save.ts uses it at call time;
// same pattern as check_e2e.mjs — needed for the write/read test)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = join(tmpdir(), 'smoking-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  ITEM_DEFS, LOOT_TABLES, POLICE_LOOT, makeItem, Inventory,
  TRAITS, traitById, TRAIT_OPPOSITES, toggleTrait, pointsOf,
  SMOKING, freshSmokingState, withdrawalStressPerMin, inWithdrawal,
  noteSmoked, withdrawalLine, canSmoke, cigaretteCount, consumeCigarette,
  smokingFromSave,
  rollCorpseLoot, rollLoot, mulberry32,
  freshMoodState,
  SAVE_VERSION, validateSave, writeSave, readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- items ----------------------------------------------------------------------
check('cigarettes item exists: pack, stackable, 0.01 kg a smoke (Zomboid: 20/pack = 0.2 kg)',
  ITEM_DEFS.cigarettes?.id === 'cigarettes' && ITEM_DEFS.cigarettes.name === 'Gói thuốc lá' &&
  ITEM_DEFS.cigarettes.stackable === true && ITEM_DEFS.cigarettes.weight === 0.01,
  JSON.stringify(ITEM_DEFS.cigarettes));
check('lighter already exists as a tool (GĐ56 reuses it, no new item needed)',
  ITEM_DEFS.lighter?.kind === 'tool' && ITEM_DEFS.lighter.weight === 0.1,
  JSON.stringify(ITEM_DEFS.lighter));
check('a fresh pack holds 20 cigarettes (SMOKING.packSize)',
  SMOKING.packSize === 20 && makeItem('cigarettes', undefined, 20).count === 20, '');

// --- loot -----------------------------------------------------------------------
const cigEntry = (t) => t.entries.find((e) => e.id === 'cigarettes');
check('cigarettes loot on shelf / counter / desk (5-20 smokes a pack, w 1.5)',
  ['shelf', 'counter', 'desk'].every((k) => {
    const e = cigEntry(LOOT_TABLES[k]);
    return e && e.w === 1.5 && e.min === 5 && e.max === 20;
  }),
  JSON.stringify(['shelf', 'counter', 'desk'].map((k) => cigEntry(LOOT_TABLES[k]))));
check('cigarettes loot in the car trunk (5-20 smokes, w 1)',
  (() => {
    const e = cigEntry(LOOT_TABLES.trunk);
    return e && e.w === 1 && e.min === 5 && e.max === 20;
  })(), JSON.stringify(cigEntry(LOOT_TABLES.trunk)));
check('cigarettes loot at police stations (5-20 smokes, w 2 — cops smoke)',
  (() => {
    const e = cigEntry(POLICE_LOOT);
    return e && e.w === 2 && e.min === 5 && e.max === 20;
  })(), JSON.stringify(cigEntry(POLICE_LOOT)));
check('cigarettes actually roll out of a shelf (seeded, 500 rolls)',
  (() => {
    const rng = mulberry32(20261207);
    for (let i = 0; i < 500; i++) {
      if (rollLoot('shelf', rng).some((it) => it.defId === 'cigarettes')) return true;
    }
    return false;
  })(), '');
check('cigarettes actually roll out of a corpse (seeded, 500 rolls — 1-2 smokes)',
  (() => {
    const rng = mulberry32(20261207);
    for (let i = 0; i < 500; i++) {
      const loot = rollCorpseLoot('shambler', rng, null);
      if (loot.some((it) => it.defId === 'cigarettes')) {
        const c = loot.find((it) => it.defId === 'cigarettes');
        return c.count >= 1 && c.count <= 2;
      }
    }
    return false;
  })(), '');

// --- trait ----------------------------------------------------------------------
check('Smoker trait: bad, +3 points (Zomboid B42, not +4)',
  traitById('smoker')?.kind === 'bad' && traitById('smoker').cost === 3 &&
  pointsOf(['smoker']) === 3, JSON.stringify(traitById('smoker')));
check('Smoker is mutually exclusive with Athletic (B42) both ways',
  TRAIT_OPPOSITES.smoker === 'athletic' &&
  JSON.stringify(toggleTrait(['athletic'], 'smoker')) === JSON.stringify(['smoker']) &&
  JSON.stringify(toggleTrait(['smoker'], 'athletic')) === JSON.stringify(['athletic']), '');
check('25 traits total (11 good + 14 bad) — GĐ59 added the weight trio after Smoker',
  TRAITS.length === 25 &&
  TRAITS.filter((t) => t.kind === 'good').length === 11 &&
  TRAITS.filter((t) => t.kind === 'bad').length === 14, TRAITS.length);
check('Smoker starting kit is wired in the scene (pack of 20 + lighter)',
  scene.includes("this.character.effects.has('smoker')") &&
  scene.includes("makeItem('cigarettes', undefined, SMOKING.packSize)") &&
  scene.includes("makeItem('lighter')"), '');

// --- relief ---------------------------------------------------------------------
check('one cigarette: Smoker gets stress -5 and unhappiness -5 (B42)',
  (() => {
    const m = noteSmoked({ ...freshMoodState(), stress: 50, unhappiness: 40 }, true);
    return m.stress === 45 && m.unhappiness === 35;
  })(), '');
check('relief clamps at 0 (no negative mood)',
  (() => {
    const m = noteSmoked({ ...freshMoodState(), stress: 3, unhappiness: 2 }, true);
    return m.stress === 0 && m.unhappiness === 0;
  })(), '');
check('a non-smoker gets NO relief from nicotine (and no addiction)',
  (() => {
    const m = noteSmoked({ ...freshMoodState(), stress: 50, unhappiness: 40 }, false);
    return m.stress === 50 && m.unhappiness === 40;
  })(), '');
check('smoking does NOT touch boredom or discomfort (only stress + unhappiness)',
  (() => {
    const m = noteSmoked({ ...freshMoodState(), boredom: 70, discomfort: 60, stress: 50, unhappiness: 40 }, true);
    return m.boredom === 70 && m.discomfort === 60;
  })(), '');

// --- withdrawal -----------------------------------------------------------------
check('withdrawal: 0 inside the 2h delay, then ramps 0.1 -> 0.3 at ~13h',
  withdrawalStressPerMin(0, 60) === 0 &&
  withdrawalStressPerMin(0, 120) === 0 &&
  // just past the delay the rate has only just started ramping
  // (0.1 + a hair), so this is a range check, not an exact one
  withdrawalStressPerMin(0, 121) > 0.1 && withdrawalStressPerMin(0, 121) < 0.101 &&
  approx(withdrawalStressPerMin(0, 450), 0.2, 0.001) &&
  approx(withdrawalStressPerMin(0, 780), 0.3) &&
  approx(withdrawalStressPerMin(0, 2000), 0.3), '');
check('withdrawal: a fresh run (never smoked) has no withdrawal',
  withdrawalStressPerMin(null, 10000) === 0 && !inWithdrawal(freshSmokingState(), 10000), '');
check('withdrawal: inWithdrawal flips on right after the delay',
  !inWithdrawal({ lastSmokeMin: 0, smoked: 0 }, 120) &&
  inWithdrawal({ lastSmokeMin: 0, smoked: 0 }, 121), '');
check('withdrawal: the scene feeds the rate into the mood tick (driver wired)',
  scene.includes('withdrawalPerMin: this.character.effects.has(\'smoker\')') &&
  scene.includes('withdrawalStressPerMin(this.smoking.lastSmokeMin, this.clockMin)'), '');
check('withdrawal line shows for a Smoker in withdrawal, hidden otherwise',
  withdrawalLine({ lastSmokeMin: 0, smoked: 1 }, 300, true)?.includes('đang cai') === true &&
  withdrawalLine({ lastSmokeMin: 0, smoked: 1 }, 60, true) === null &&
  withdrawalLine({ lastSmokeMin: 0, smoked: 1 }, 300, false) === null, '');
check('health panel shows the withdrawal line when it exists (layout counts it)',
  scene.includes('withdrawalLine(this.smoking, this.clockMin') &&
  // GĐ66: +1 more row for the always-shown clothing totals line
  scene.includes('Math.max(1, statuses.length) + 1 + 1 + (wLine ? 1 : 0)'), '');

// --- danger blocks --------------------------------------------------------------
check('canSmoke blocks driving / in water / chased, allows a safe smoke',
  canSmoke({ driving: true, inWater: false, chased: false }).ok === false &&
  canSmoke({ driving: false, inWater: true, chased: false }).ok === false &&
  canSmoke({ driving: false, inWater: false, chased: true }).ok === false &&
  canSmoke({ driving: false, inWater: false, chased: false }).ok === true, '');
check('the scene wires the same three blocks into trySmoke (driving / water / chase)',
  (() => {
    const i = scene.indexOf('private trySmoke');
    const body = scene.slice(i, i + 2500);
    return body.includes('canSmoke({') &&
      body.includes('driving: this.driving !== null || this.ridingBike !== null') &&
      body.includes('inWater: this.map.water.some') &&
      body.includes("z.state !== 'chase'") &&
      body.includes('hasFireSource((id) => countOfDef(this.inventory, id))') &&
      body.includes("SMOKING.smokeMinutes / SURVIVAL.minPerRealSec");
  })(), '');
check('smoke timed action is 2 game-minutes (5 real seconds at 0.4 min/s)',
  SMOKING.smokeMinutes === 2, SMOKING.smokeMinutes);
check('smoking does NOT raise fatigue (Zomboid: cigarettes only calm stress)',
  scene.slice(scene.indexOf("if (a.kind === 'smoke')"), scene.indexOf("if (a.kind === 'smoke')") + 1200)
    .includes('fatigue') === false, '');
check('the scene consumes the cigarette when the smoke starts (not at the end)',
  (() => {
    const i = scene.indexOf('private trySmoke');
    const body = scene.slice(i, i + 2500);
    return body.includes('consumeCigarette(this.inventory)') &&
      body.indexOf('consumeCigarette(this.inventory)') < body.indexOf("startTimed({ kind: 'smoke'");
  })(), '');
check('useItem routes a cigarette pack to trySmoke',
  scene.includes("inst.defId === 'cigarettes'") && scene.includes('this.trySmoke()'), '');

// --- inventory stack ------------------------------------------------------------
check('cigaretteCount sums pack counts; consumeCigarette removes one (oldest pack first)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('cigarettes', undefined, 20));
    inv.add(makeItem('cigarettes', undefined, 5));
    if (cigaretteCount(inv) !== 25) return false;
    if (!consumeCigarette(inv)) return false;
    return cigaretteCount(inv) === 24;
  })(), '');
check('consumeCigarette returns false with no cigarettes',
  (() => {
    const inv = new Inventory();
    return consumeCigarette(inv) === false && cigaretteCount(inv) === 0;
  })(), '');

// --- save -----------------------------------------------------------------------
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
      inventory: {
        items: [makeItem('katana'), makeItem('canned_food'), makeItem('water')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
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
check('save: a save WITH a smoking field validates (round-trip through write/read)',
  (() => {
    const s = sampleSave();
    s.run.smoking = { lastSmokeMin: 500, smoked: 3 };
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.smoking?.lastSmokeMin === 500 && back.run.smoking?.smoked === 3;
  })(), '');
check('save: an old save WITHOUT a smoking field still validates (backward compatible)',
  validateSave(sampleSave()) !== null, '');
check('save: a malformed smoking field is rejected (negative clock / negative count / wrong type)',
  (() => {
    const bad1 = sampleSave(); bad1.run.smoking = { lastSmokeMin: -5, smoked: 1 };
    const bad2 = sampleSave(); bad2.run.smoking = { lastSmokeMin: 100, smoked: -1 };
    const bad3 = sampleSave(); bad3.run.smoking = 'nope';
    return validateSave(bad1) === null && validateSave(bad2) === null && validateSave(bad3) === null;
  })(), '');
check('save: smokingFromSave sanitizes (old save -> fresh, bad values -> clamped)',
  (() => {
    const a = smokingFromSave(undefined);
    const b = smokingFromSave({ lastSmokeMin: 500, smoked: 3 });
    const c = smokingFromSave({ lastSmokeMin: -10, smoked: -2 });
    const d = smokingFromSave('junk');
    return a.lastSmokeMin === null && a.smoked === 0 &&
      b.lastSmokeMin === 500 && b.smoked === 3 &&
      c.lastSmokeMin === 0 && c.smoked === 0 &&
      d.lastSmokeMin === null && d.smoked === 0;
  })(), '');
check('save: the scene writes + restores smoking in collect/applySaveData',
  scene.includes('smoking: {\n        lastSmokeMin: this.smoking.lastSmokeMin,') &&
  scene.includes('this.smoking = smokingFromSave(r.smoking);') &&
  scene.includes("this.character.effects.has('smoker') && this.smoking.lastSmokeMin === null"), '');
check('save: RunSave declares the optional smoking field + isSmoking validator',
  saveSrc.includes('smoking?: SmokingSave;') && saveSrc.includes('if (!isSmoking(r.smoking)) return null;'), '');

unlinkSync(out);
console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
