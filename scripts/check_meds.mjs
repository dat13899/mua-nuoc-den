// GĐ63 meds self-check (node, no browser): bundles the pure modules
// with esbuild and asserts the three psychiatric medicines —
// beta-blocker panic drain + new-panic cut, sleeping-pill drowsiness
// + deeper sleep, antidepressant delay + sustained unhappiness drain
// — plus the loot tables, the health-panel lines + buttons, and the
// save round-trip.
// Run: node scripts/check_meds.mjs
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

const out = join(tmpdir(), 'meds-bundle.mjs');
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
  MEDS, freshMedsState, takeBetaBlocker, betaPanicDrainPerMin, betaPanicGainMult,
  isBetaActive, clearBetaBlocker, takeSleepingPill, isSleepPillActive,
  sleepPillDrowsinessPerMin, sleepPillRestoreMult, takeAntidepressant,
  isAntidepActive, isAntidepWaiting, antidepUnhappinessPerMin, medsLines, medsFromSave,
  freshMoodState, tickMood,
  ITEM_DEFS, LOOT_TABLES, HANOI_CLINIC_LOOT, rollLoot, mulberry32, makeItem,
  SAVE_VERSION, validateSave, writeSave, readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const medsSrc = readFileSync('src/meds.ts', 'utf8');
const uiLayout = readFileSync('src/uilayout.ts', 'utf8');

// --- constants (B42 numbers — see meds.ts header) ------------------------------
check('MEDS: beta 1h, drain 67.5/min (−4,050/h zomboiddb), cut 0.3/dose, max 4 doses',
  MEDS.betaDurationMin === 60 && approx(MEDS.betaPanicDrainPerMin, 67.5) &&
  approx(MEDS.betaGainCutPerDose, 0.3) && MEDS.betaMaxDoses === 4, JSON.stringify(MEDS));
check('MEDS: sleeping pill 4h, drowsiness 0.3/min, restore ×1.5 (self-chosen)',
  MEDS.sleepPillDurationMin === 240 && approx(MEDS.sleepPillDrowsinessPerMin, 0.3) &&
  approx(MEDS.sleepPillRestoreMult, 1.5), JSON.stringify(MEDS));
check('MEDS: antidepressant delay 2h, window 12h, drain −5/hour (self-chosen)',
  MEDS.antidepDelayMin === 120 && MEDS.antidepWindowMin === 720 &&
  MEDS.antidepUnhappinessPerHour === 5, JSON.stringify(MEDS));
check('fresh meds state is all-zero (no drug active)',
  JSON.stringify(freshMedsState()) === JSON.stringify({
    betaUntilMin: 0, betaDoses: 0, sleepPillUntilMin: 0,
    antidepActiveFromMin: 0, antidepUntilMin: 0,
  }), JSON.stringify(freshMedsState()));

// --- beta blockers ---------------------------------------------------------------
check('beta: 1 dose at t=0 → 1 dose, until 60, drain 67.5/min, new panic ×0.7',
  (() => {
    const s = freshMedsState();
    const doses = takeBetaBlocker(s, 0);
    return doses === 1 && s.betaUntilMin === 60 && approx(betaPanicDrainPerMin(s, 0), 67.5) &&
      approx(betaPanicGainMult(s, 0), 0.7) && isBetaActive(s, 0);
  })(), '');
check('beta: doses stack — 2 doses ×0.4, 3 ×0.1, 4 ×0 (no new panic at all)',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0); takeBetaBlocker(s, 0);
    const g2 = betaPanicGainMult(s, 0);
    takeBetaBlocker(s, 0);
    const g3 = betaPanicGainMult(s, 0);
    takeBetaBlocker(s, 0);
    const g4 = betaPanicGainMult(s, 0);
    return approx(g2, 0.4) && approx(g3, 0.1) && approx(g4, 0);
  })(), '');
check('beta: 5th dose does not stack past 4 (doses stay 4, gain stays ×0)',
  (() => {
    const s = freshMedsState();
    for (let i = 0; i < 5; i++) takeBetaBlocker(s, 0);
    return s.betaDoses === 4 && approx(betaPanicGainMult(s, 0), 0);
  })(), '');
check('beta: re-dose restarts the ~1h duration (take at 0 → 60, again at 30 → 90)',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0);
    takeBetaBlocker(s, 30);
    return s.betaUntilMin === 90 && s.betaDoses === 2;
  })(), '');
check('beta: expired at t=60 → inactive (drain 0, gain ×1); a new dose restarts at 1',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0);
    const expired = !isBetaActive(s, 60) && betaPanicDrainPerMin(s, 60) === 0 &&
      approx(betaPanicGainMult(s, 60), 1);
    const doses = takeBetaBlocker(s, 60);
    return expired && doses === 1 && s.betaUntilMin === 120;
  })(), '');
check('beta: clearBetaBlocker ends the effect (sleeping ends it — B42)',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0);
    const cleared = clearBetaBlocker(s);
    return cleared.betaDoses === 0 && cleared.betaUntilMin === 0 &&
      !isBetaActive(cleared, 0) && betaPanicDrainPerMin(cleared, 0) === 0;
  })(), '');

// --- sleeping pills --------------------------------------------------------------
check('sleeping pill: take at t=0 → active 240 min, drowsiness 0.3/min, restore ×1.5',
  (() => {
    const s = freshMedsState();
    takeSleepingPill(s, 0);
    return isSleepPillActive(s, 0) && s.sleepPillUntilMin === 240 &&
      approx(sleepPillDrowsinessPerMin(s, 0), 0.3) && approx(sleepPillRestoreMult(s, 0), 1.5);
  })(), '');
check('sleeping pill: re-dose only refreshes the window (take at 0 → 240, again at 100 → 340)',
  (() => {
    const s = freshMedsState();
    takeSleepingPill(s, 0);
    takeSleepingPill(s, 100);
    return s.sleepPillUntilMin === 340 && approx(sleepPillDrowsinessPerMin(s, 100), 0.3);
  })(), '');
check('sleeping pill: expired at t=240 → no drowsiness, restore ×1',
  (() => {
    const s = freshMedsState();
    takeSleepingPill(s, 0);
    return !isSleepPillActive(s, 240) && sleepPillDrowsinessPerMin(s, 240) === 0 &&
      approx(sleepPillRestoreMult(s, 240), 1);
  })(), '');
check('sleeping pill: drowsiness pushes a rested player toward the sleep threshold',
  (() => {
    // 0.3/min × 200 min = −60 fatigue: 100 → 40, below canSleep's ≤ 50
    const s = freshMedsState();
    takeSleepingPill(s, 0);
    const after = 100 - sleepPillDrowsinessPerMin(s, 0) * 200;
    return after === 40 && after <= 50;
  })(), '');

// --- antidepressants ---------------------------------------------------------------
check('antidep: take at t=0 → "started", waiting, active from 120, until 840, no drain in delay',
  (() => {
    const s = freshMedsState();
    const res = takeAntidepressant(s, 0);
    return res === 'started' && isAntidepWaiting(s, 0) && !isAntidepActive(s, 0) &&
      s.antidepActiveFromMin === 120 && s.antidepUntilMin === 840 &&
      antidepUnhappinessPerMin(s, 60) === 0;
  })(), '');
check('antidep: active at t=200 → drain −5/hour (−5/60 per min); still active at 839, done at 840',
  (() => {
    const s = freshMedsState();
    takeAntidepressant(s, 0);
    return isAntidepActive(s, 200) && approx(antidepUnhappinessPerMin(s, 200), -5 / 60) &&
      isAntidepActive(s, 839) && !isAntidepActive(s, 840) && antidepUnhappinessPerMin(s, 840) === 0;
  })(), '');
check('antidep: re-dose while active → "extended", window +12h from now, NO new delay',
  (() => {
    const s = freshMedsState();
    takeAntidepressant(s, 0);
    const res = takeAntidepressant(s, 300);
    return res === 'extended' && s.antidepActiveFromMin === 120 && s.antidepUntilMin === 1020 &&
      isAntidepActive(s, 300);
  })(), '');
check('antidep: re-dose during the delay restarts the delay (take at 0, again at 60 → active from 180)',
  (() => {
    const s = freshMedsState();
    takeAntidepressant(s, 0);
    const res = takeAntidepressant(s, 60);
    return res === 'started' && s.antidepActiveFromMin === 180 && s.antidepUntilMin === 900;
  })(), '');
check('antidep: re-dose after expiry restarts the delay (take at 0, again at 900 → active from 1020)',
  (() => {
    const s = freshMedsState();
    takeAntidepressant(s, 0);
    const res = takeAntidepressant(s, 900);
    return res === 'started' && s.antidepActiveFromMin === 1020 && s.antidepUntilMin === 1740;
  })(), '');

// --- health-panel lines ------------------------------------------------------------
check('medsLines: fresh state → no lines',
  medsLines(freshMedsState(), 0).length === 0, JSON.stringify(medsLines(freshMedsState(), 0)));
check('medsLines: beta active → one line naming the drug + ~1 hour + dose count',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0);
    const lines = medsLines(s, 0);
    return lines.length === 1 && lines[0].includes('chẹn beta') && lines[0].includes('1 giờ') &&
      lines[0].includes('1/4');
  })(), JSON.stringify(medsLines((() => { const s = freshMedsState(); takeBetaBlocker(s, 0); return s; })(), 0)));
check('medsLines: sleeping pill → one line naming it + ~4 hours',
  (() => {
    const s = freshMedsState();
    takeSleepingPill(s, 0);
    const lines = medsLines(s, 0);
    return lines.length === 1 && lines[0].includes('Thuốc ngủ') && lines[0].includes('4 giờ');
  })(), '');
check('medsLines: antidepressant waiting → "chờ ~2 giờ"; active → "đang có tác dụng"',
  (() => {
    const s = freshMedsState();
    takeAntidepressant(s, 0);
    const waiting = medsLines(s, 0);
    const active = medsLines(s, 200);
    return waiting.length === 1 && waiting[0].includes('chờ') && waiting[0].includes('2 giờ') &&
      active.length === 1 && active[0].includes('đang có tác dụng');
  })(), '');
check('medsLines: all three active → 3 lines (panel counts them in its layout)',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 0);
    takeSleepingPill(s, 0);
    takeAntidepressant(s, 0);
    // at t=0 the beta course (until 60) is still running, the pill is
    // active, and the antidepressant is in its delay — 3 lines
    return medsLines(s, 0).length === 3;
  })(), '');

// --- medsFromSave ------------------------------------------------------------------
check('medsFromSave: undefined → fresh state (old saves load with no drug active)',
  JSON.stringify(medsFromSave(undefined)) === JSON.stringify(freshMedsState()), '');
check('medsFromSave: a valid state round-trips unchanged',
  (() => {
    const s = freshMedsState();
    takeBetaBlocker(s, 100);
    takeSleepingPill(s, 100);
    takeAntidepressant(s, 100);
    const back = medsFromSave({ ...s });
    return JSON.stringify(back) === JSON.stringify(s);
  })(), '');
check('medsFromSave: bad values are clamped (doses 9 → 4, negative minutes → 0, NaN/wrong type → fresh)',
  (() => {
    const a = medsFromSave({ betaUntilMin: -5, betaDoses: 9, sleepPillUntilMin: 100, antidepActiveFromMin: 0, antidepUntilMin: 0 });
    const b = medsFromSave({ betaUntilMin: NaN, betaDoses: 'x', sleepPillUntilMin: null, antidepActiveFromMin: {}, antidepUntilMin: [] });
    return a.betaUntilMin === 0 && a.betaDoses === 4 && a.sleepPillUntilMin === 100 &&
      JSON.stringify(b) === JSON.stringify(freshMedsState());
  })(), '');

// --- tickMood integration (antidepressant drain) -----------------------------------
const baseMood = () => ({ boredom: 0, unhappiness: 80, stress: 0, discomfort: 0 });
const calmInput = (antidepPerMin) => ({
  moving: true, indoors: false, radioOn: false, pain: 0, antidepPerMin,
});
check('antidep via tickMood: exactly −5 unhappiness over 60 min vs the same tick without it',
  (() => {
    const control = tickMood(baseMood(), calmInput(0), 60);
    const treated = tickMood(baseMood(), calmInput(-5 / 60), 60);
    return approx(control.unhappiness, 77) && approx(treated.unhappiness, 72) &&
      approx(control.unhappiness - treated.unhappiness, 5);
  })(), '');
check('antidep via tickMood: the drain works even while bored (level 2 feed +4.8, drain −5 → 79.8)',
  (() => {
    const state = { boredom: 50, unhappiness: 80, stress: 0, discomfort: 0 };
    const out = tickMood(state, { moving: false, indoors: true, radioOn: false, pain: 0, antidepPerMin: -5 / 60 }, 60);
    return approx(out.unhappiness, 79.8);
  })(), JSON.stringify(tickMood({ boredom: 50, unhappiness: 80, stress: 0, discomfort: 0 }, { moving: false, indoors: true, radioOn: false, pain: 0, antidepPerMin: -5 / 60 }, 60)));
check('antidep stopping: with the drug gone, a bored player slides back up (+4.8 over 60 min)',
  (() => {
    const state = { boredom: 50, unhappiness: 80, stress: 0, discomfort: 0 };
    const out = tickMood(state, { moving: false, indoors: true, radioOn: false, pain: 0, antidepPerMin: 0 }, 60);
    return approx(out.unhappiness, 84.8);
  })(), '');

// --- items + loot --------------------------------------------------------------------
check('items: 3 new defs, kind medical, weight 0.2 each (B42 bottle weight)',
  ITEM_DEFS.betablockers?.kind === 'medical' && ITEM_DEFS.betablockers?.weight === 0.2 &&
  ITEM_DEFS.betablockers?.name === 'Thuốc chẹn beta' &&
  ITEM_DEFS.sleeping_pills?.kind === 'medical' && ITEM_DEFS.sleeping_pills?.weight === 0.2 &&
  ITEM_DEFS.sleeping_pills?.name === 'Thuốc ngủ' &&
  ITEM_DEFS.antidepressants?.kind === 'medical' && ITEM_DEFS.antidepressants?.weight === 0.2 &&
  ITEM_DEFS.antidepressants?.name === 'Thuốc chống trầm cảm', '');
for (const table of ['cupboard', 'shelf', 'counter', 'desk']) {
  for (const id of ['betablockers', 'sleeping_pills', 'antidepressants']) {
    check(`loot: ${id} is in the ${table} table`,
      LOOT_TABLES[table].entries.some((e) => e.id === id),
      JSON.stringify(LOOT_TABLES[table].entries.map((e) => e.id)));
  }
}
check('loot: all three drugs are in the clinic table (their real B42 home)',
  ['betablockers', 'sleeping_pills', 'antidepressants'].every((id) =>
    HANOI_CLINIC_LOOT.entries.some((e) => e.id === id)),
  JSON.stringify(HANOI_CLINIC_LOOT.entries.map((e) => e.id)));
for (const table of ['shelf', 'cupboard', 'counter', 'desk']) {
  check(`loot: the drugs actually roll out of a ${table} (seeded, 1000 rolls)`,
    (() => {
      const rng = mulberry32(20261207);
      const seen = new Set();
      for (let i = 0; i < 1000; i++) {
        for (const it of rollLoot(table, rng)) seen.add(it.defId);
        if (seen.has('betablockers') && seen.has('sleeping_pills') && seen.has('antidepressants')) return true;
      }
      return false;
    })(), '');
}

// --- scene wiring (source asserts — the scene is Phaser, not unit-runnable) ---------
check('scene: useMedical handles all three drugs (take + remove + notice)',
  scene.includes("inst.defId === 'betablockers'") && scene.includes('takeBetaBlocker(this.meds, this.clockMin)') &&
  scene.includes("inst.defId === 'sleeping_pills'") && scene.includes('takeSleepingPill(this.meds, this.clockMin)') &&
  scene.includes("inst.defId === 'antidepressants'") && scene.includes('takeAntidepressant(this.meds, this.clockMin)'), '');
check('scene: tickPanic drains panic + cuts new panic while beta is active',
  scene.includes('betaPanicDrainPerMin(this.meds, this.clockMin)') &&
  scene.includes('betaPanicGainMult(this.meds, this.clockMin)'), '');
check('scene: tickMood gets the antidepressant rate from meds.ts',
  scene.includes('antidepPerMin: antidepUnhappinessPerMin(this.meds, this.clockMin)'), '');
check('scene: sleeping pill deepens sleep (×1.5 restore) in the sleep branch',
  scene.includes('sleepPillRestoreMult(this.meds, this.clockMin)'), '');
check('scene: sleeping-pill drowsiness drains fatigue while awake',
  scene.includes('sleepPillDrowsinessPerMin(this.meds, this.clockMin)'), '');
check('scene: antidepressants keep draining unhappiness while asleep',
  scene.includes('const ad = antidepUnhappinessPerMin(this.meds, this.clockMin);'), '');
check('scene: startSleep ends the beta-blocker effect (B42: sleeping ends it)',
  scene.includes('this.meds = clearBetaBlocker(this.meds);'), '');
check('scene: health panel draws the med lines + counts them in its layout',
  scene.includes('medsLines(this.meds, this.clockMin)') &&
  scene.includes('+ medLines.length'), '');
check('scene: health panel has a third medicine button row (beta / sleep / antidepressant)',
  scene.includes("Thuốc chẹn beta (${countOfDef(this.inventory, 'betablockers')})") &&
  scene.includes("Thuốc ngủ (${countOfDef(this.inventory, 'sleeping_pills')})") &&
  scene.includes("Chống trầm cảm (${countOfDef(this.inventory, 'antidepressants')})") &&
  scene.includes("useHealthMedicine('betablockers')") &&
  scene.includes("useHealthMedicine('sleeping_pills')") &&
  scene.includes("useHealthMedicine('antidepressants')"), '');
check('scene: meds state is saved + restored (buildSave + applySaveData)',
  scene.includes('betaUntilMin: this.meds.betaUntilMin') &&
  scene.includes('this.meds = medsFromSave(r.meds);'), '');
check('save.ts: optional meds field + validator (malformed meds reject the save)',
  saveSrc.includes('meds?: MedsSave;') && saveSrc.includes('if (!isMeds(r.meds)) return null;'), '');
check('layout: health panel counts 3 medicine rows (234 = 204 + 30 for the third row)',
  uiLayout.includes('const fullH = 234 + statusH + Math.max(1, woundCount) * 26') &&
  uiLayout.includes('Math.floor((panelH - 234 - statusH) / 26)'), '');
check('meds.ts documents the B42 basis + the self-chosen numbers + no-overdose note',
  medsSrc.includes('zomboiddb') && medsSrc.includes('SELF-CHOSEN') &&
  medsSrc.includes('NO overdose death'), '');

// --- save round-trip -------------------------------------------------------------------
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
check('save: a save WITH a meds field validates (round-trip through write/read)',
  (() => {
    const s = sampleSave();
    s.run.meds = { betaUntilMin: 600, betaDoses: 2, sleepPillUntilMin: 0, antidepActiveFromMin: 300, antidepUntilMin: 1020 };
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.meds?.betaDoses === 2 && back.run.meds?.antidepUntilMin === 1020;
  })(), '');
check('save: an old save WITHOUT a meds field still validates (backward compatible)',
  validateSave(sampleSave()) !== null, '');
check('save: a malformed meds field is rejected (negative minutes / 5 doses / wrong type)',
  (() => {
    const bad1 = sampleSave(); bad1.run.meds = { betaUntilMin: -5, betaDoses: 1, sleepPillUntilMin: 0, antidepActiveFromMin: 0, antidepUntilMin: 0 };
    const bad2 = sampleSave(); bad2.run.meds = { betaUntilMin: 0, betaDoses: 5, sleepPillUntilMin: 0, antidepActiveFromMin: 0, antidepUntilMin: 0 };
    const bad3 = sampleSave(); bad3.run.meds = 'nope';
    return validateSave(bad1) === null && validateSave(bad2) === null && validateSave(bad3) === null;
  })(), '');

console.log(`\n${fail === 0 ? 'ALL MEDS CHECKS PASSED' : 'MEDS CHECKS FAILED'} (${total - fail}/${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
