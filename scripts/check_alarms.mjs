import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ13 house burglar alarms self-check (node, no browser): bundles the
// pure modules with esbuild and asserts the seeded alarmed flag (~20%),
// the trigger gates (outside entry only, power required, once only),
// the 30 game-minute wail + 100m noise through the existing noise
// system, the two-tone siren (volume/mute), the HUD warning, save
// round-trip + old-save compatibility, and the scene wiring. Run:
// node scripts/check_alarms.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = __checkJoin(__checkTmpdir(), 'alarms-bundle.mjs');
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
const {
  ALARM, isHouseAlarmed, alarmShouldTrigger, alarmTick, alarmHearLevel,
  freshAlarmState, serializeAlarms, deserializeAlarms,
  NOISE_RADIUS, noiseHeard, SoundFX,
  SAVE_VERSION, validateSave, readSave, writeSave, makeItem,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const audioSrc = readFileSync('src/audio.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const count = (src, sub) => src.split(sub).length - 1;

// --- constants -------------------------------------------------------------
check('ALARM.rate = 0.20 (~20% of houses)', ALARM.rate === 0.2, String(ALARM.rate));
check('ALARM.durationMin = 30 game-minutes', ALARM.durationMin === 30, String(ALARM.durationMin));
check('ALARM.noiseRadius = 100m', ALARM.noiseRadius === 100, String(ALARM.noiseRadius));
check('ALARM.reEmitSec = 5s (noise events live 5s)', ALARM.reEmitSec === 5, String(ALARM.reEmitSec));
check('ALARM.hearDist = 150m', ALARM.hearDist === 150, String(ALARM.hearDist));

// --- seeded alarmed flag ---------------------------------------------------
{
  // ~20% of houses alarmed, across several seeds (1970 map houses)
  let rateOk = true;
  let rates = [];
  for (const seed of [1, 12345, 999983, 20261205]) {
    let n = 0;
    for (let i = 0; i < 1970; i++) if (isHouseAlarmed(seed, i)) n++;
    const r = n / 1970;
    rates.push(r.toFixed(3));
    if (r < 0.15 || r > 0.25) rateOk = false;
  }
  check('~20% of houses alarmed (15-25% across 4 seeds, 1970 houses)', rateOk, rates.join(', '));
  check('flag is deterministic per (runSeed, house)',
    isHouseAlarmed(12345, 7) === isHouseAlarmed(12345, 7) &&
    isHouseAlarmed(12345, 100) === isHouseAlarmed(12345, 100), '');
  let varies = false;
  for (let i = 0; i < 200; i++) if (isHouseAlarmed(1, i) !== isHouseAlarmed(2, i)) { varies = true; break; }
  check('alarmed set varies per run seed (not the same houses every run)', varies, '');
  let someAlarmed = false;
  let someClear = false;
  for (let i = 0; i < 200; i++) {
    if (isHouseAlarmed(12345, i)) someAlarmed = true;
    else someClear = true;
  }
  check('same seed has both alarmed and unalarmed houses', someAlarmed && someClear, '');
}

// --- trigger decision (pure truth table) -----------------------------------
{
  const open = { alarmed: true, triggered: false, doorWasOpen: false, playerInside: false, powered: true };
  check('trigger: all gates open -> fires', alarmShouldTrigger(open) === true, '');
  check('trigger: unalarmed house -> silent', alarmShouldTrigger({ ...open, alarmed: false }) === false, '');
  check('trigger: already triggered (spent) -> silent', alarmShouldTrigger({ ...open, triggered: true }) === false, '');
  check('trigger: door was already open (re-entry) -> silent', alarmShouldTrigger({ ...open, doorWasOpen: true }) === false, '');
  check('trigger: player inside (leaving) -> silent', alarmShouldTrigger({ ...open, playerInside: true }) === false, '');
  check('trigger: no power (grid down, no generator) -> silent', alarmShouldTrigger({ ...open, powered: false }) === false, '');
  // exactly one of the 32 gate combinations fires
  let fires = 0;
  for (let mask = 0; mask < 32; mask++) {
    if (
      alarmShouldTrigger({
        alarmed: !!(mask & 1),
        triggered: !!(mask & 2),
        doorWasOpen: !!(mask & 4),
        playerInside: !!(mask & 8),
        powered: !!(mask & 16),
      })
    ) {
      fires++;
    }
  }
  check('trigger truth table: exactly 1 of 32 gate combinations fires', fires === 1, String(fires));
}

// --- tick / duration (pure state machine) ----------------------------------
{
  const s = freshAlarmState();
  check('freshAlarmState: nothing triggered, no active alarm', s.triggered.size === 0 && s.active === null, '');
  s.triggered.add(7);
  s.active = { bIdx: 7, endMin: 1000 + ALARM.durationMin };
  check('alarm lasts exactly 30 game-minutes (endMin - startMin)', s.active.endMin - 1000 === 30, String(s.active.endMin - 1000));
  check('tick: active 1 min before the end', alarmTick(s, 1000 + 29) === 'active' && s.active !== null, '');
  check('tick: ends exactly at endMin (active cleared)', alarmTick(s, 1000 + 30) === 'ended' && s.active === null, '');
  check('tick: none after expiry', alarmTick(s, 1000 + 31) === 'none', '');
  check('tick: triggered set survives expiry (spent forever)', s.triggered.has(7), '');
}

// --- noise radius + investigation (existing system) ------------------------
check('NOISE_RADIUS.alarm = 100', NOISE_RADIUS.alarm === 100, String(NOISE_RADIUS.alarm));
check('alarm radius > gunshot (60) > door (15)', NOISE_RADIUS.alarm > NOISE_RADIUS.gunshot && NOISE_RADIUS.gunshot > NOISE_RADIUS.door, '');
check('noiseHeard: 50m from the house hears it', noiseHeard(50, 'alarm') === true, '');
check('noiseHeard: 99m hears it, 100m is out of range (dist < radius)', noiseHeard(99, 'alarm') === true && noiseHeard(100, 'alarm') === false, '');
check('noiseHeard: 150m does not hear it', noiseHeard(150, 'alarm') === false, '');
check('scene: alarm noise emitted at the HOUSE door (not the player)',
  scene.includes("this.emitNoise('alarm', door.mid.x, door.mid.y)"), '');
check('scene: alarm noise emitted twice — on trigger and on re-emit',
  count(scene, "this.emitNoise('alarm'") === 2, String(count(scene, "this.emitNoise('alarm'")));

// --- siren sound -------------------------------------------------------------
check('audio: setAlarmLevel + two-tone loop (square osc, 0.7 Hz LFO, 620-880 Hz)',
  audioSrc.includes('setAlarmLevel') && audioSrc.includes('startAlarmLoop') &&
  audioSrc.includes("lfo.frequency.value = 0.7") && audioSrc.includes('lfoGain.gain.value = 130'),
  '');
check('audio: siren stops in stopAllLoops (death / quit to menu)',
  audioSrc.slice(audioSrc.indexOf('stopAllLoops'), audioSrc.indexOf('stopAllLoops') + 400).includes('this.setAlarmLevel(0)'),
  '');
check('audio: pending alarm level restored on unlock (pre-gesture trigger)',
  audioSrc.includes('if (this.pendingAlarm > 0) this.setAlarmLevel(this.pendingAlarm);'), '');
check('audio: siren goes through the master gain (volume / mute apply)',
  audioSrc.slice(audioSrc.indexOf('startAlarmLoop'), audioSrc.indexOf('startAlarmLoop') + 900).includes('f.connect(g).connect(this.master)'),
  '');
{
  const sfx = new SoundFX();
  sfx.setAlarmLevel(0.5);
  check('SoundFX (node, no AudioContext): level is recorded', sfx.sirenLevel === 0.5, String(sfx.sirenLevel));
  sfx.setAlarmLevel(0);
  check('SoundFX: level 0 silences the siren', sfx.sirenLevel === 0, String(sfx.sirenLevel));
  sfx.setAlarmLevel(2);
  check('SoundFX: level clamps to 1', sfx.sirenLevel === 1, String(sfx.sirenLevel));
  sfx.setAlarmLevel(-1);
  check('SoundFX: level clamps to 0', sfx.sirenLevel === 0, String(sfx.sirenLevel));
}
check('alarmHearLevel: 0m = 1, 75m = 0.5, 150m+ = 0',
  alarmHearLevel(0) === 1 && alarmHearLevel(75) === 0.5 && alarmHearLevel(150) === 0 && alarmHearLevel(200) === 0,
  `${alarmHearLevel(0)}, ${alarmHearLevel(75)}, ${alarmHearLevel(150)}`);
check('alarmHearLevel: negative distance = 1', alarmHearLevel(-5) === 1, String(alarmHearLevel(-5)));

// --- scene wiring ------------------------------------------------------------
check('scene: toggleDoor open branch tries the alarm (after the creak)',
  (() => {
    const i = scene.indexOf('private toggleDoor');
    const body = scene.slice(i, i + 2500);
    const open = body.indexOf('this.doorOpen.set(bIdx, true)');
    const trig = body.indexOf('this.maybeTriggerAlarm(bIdx)');
    return open > 0 && trig > open;
  })(),
  '');
check('scene: maybeTriggerAlarm checks flag + power + inside + spent',
  scene.includes('isHouseAlarmed(this.runSeed, bIdx)') &&
  scene.includes('this.isBuildingPowered(bIdx)') &&
  scene.includes('this.insideBuilding(this.player.x, this.player.y) === bIdx') &&
  scene.includes('this.alarms.triggered.has(bIdx)'),
  '');
check('scene: trigger spends the house and starts a 30-min alarm',
  scene.includes('this.alarms.triggered.add(bIdx)') &&
  scene.includes('this.alarms.active = { bIdx, endMin: this.clockMin + ALARM.durationMin }'),
  '');
check('scene: no UI marker before triggering (flag read only in maybeTriggerAlarm)',
  count(scene, 'isHouseAlarmed(') === 1, String(count(scene, 'isHouseAlarmed(')));
check('scene: door label never mentions the alarm (no warning before entry)',
  !scene.slice(scene.indexOf("kind: 'door'"), scene.indexOf("kind: 'door'") + 800).includes('BÁO ĐỘNG'),
  '');
check('scene: create() resets alarms + silences the siren for a fresh run',
  scene.includes('this.alarms = freshAlarmState();') && scene.includes('this.sfx.setAlarmLevel(0);'),
  '');
check('scene: alarm ticks inside tickWeather (runs while walking, driving AND sleeping)',
  (() => {
    const i = scene.indexOf('private tickWeather');
    const body = scene.slice(i, i + 9000);
    return body.includes('alarmTick(this.alarms, this.clockMin)') && body.includes('ALARM.reEmitSec');
  })(),
  '');
check('scene: tickWeather is called in all 3 update branches (walk/drive/sleep)',
  count(scene, 'this.tickWeather(dt);') === 3, String(count(scene, 'this.tickWeather(dt);')));
// uiux-hud: the alarm line moved to contextStripLines() in
// src/uilayout.ts (the scene passes alarm: active !== null).
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
check('scene: HUD shows a BÁO ĐỘNG! line while an alarm wails',
  scene.includes('alarm: this.alarms.active !== null') && uiLayoutSrc.includes('BÁO ĐỘNG! Còi báo động đang hú'),
  '');
check('scene: player-built structures can never trip an alarm (toggleDoor only takes map-building indices)',
  count(scene, 'this.toggleDoor(') === 1 && scene.includes('this.toggleDoor(t.building)'),
  String(count(scene, 'this.toggleDoor(')));
check('scene: alarm and helicopter are independent (separate state, same noise list)',
  scene.includes('private alarms: AlarmState') && scene.includes('private heliFlight: HeliFlightState | null') &&
  scene.includes("this.emitNoise('alarm'") && scene.includes('emitNoiseRadius(this.heliFlight.x, this.heliFlight.y, HELI.noiseRadius)'),
  '');

// --- save / load ---------------------------------------------------------------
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
      alarms: { triggered: [3, 7], active: { bIdx: 7, endMin: 800 } },
    },
  };
}
check('save: a save WITH alarms validates', validateSave(sampleSave()) !== null, '');
check('save: an old save WITHOUT alarms still validates (field optional)',
  (() => {
    const old = sampleSave();
    delete old.run.alarms;
    return validateSave(old) !== null;
  })(),
  '');
check('save: corrupt alarms are rejected (triggered not an array)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, alarms: { triggered: 'x', active: null } } }) === null, '');
check('save: corrupt alarms are rejected (active endMin not a number)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, alarms: { triggered: [], active: { bIdx: 7, endMin: 'soon' } } } }) === null, '');
check('save: corrupt alarms are rejected (active bIdx missing)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, alarms: { triggered: [], active: { endMin: 800 } } } }) === null, '');
check('save: corrupt alarms are rejected (alarms not an object)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, alarms: 42 } }) === null, '');
check('save: write -> read round-trips the alarms field',
  (() => {
    writeSave(sampleSave());
    const back = readSave();
    return back !== null && back.run.alarms.triggered.join(',') === '3,7' &&
      back.run.alarms.active.bIdx === 7 && back.run.alarms.active.endMin === 800;
  })(),
  '');
check('save: serialize/deserialize round-trips triggered + active',
  (() => {
    const s = freshAlarmState();
    s.triggered.add(3);
    s.triggered.add(7);
    s.active = { bIdx: 7, endMin: 800 };
    const back = deserializeAlarms(serializeAlarms(s), 700);
    return back.triggered.has(3) && back.triggered.has(7) && back.active?.bIdx === 7 && back.active?.endMin === 800;
  })(),
  '');
check('save: an active alarm whose end already passed is dropped on load (triggered kept)',
  (() => {
    const back = deserializeAlarms({ triggered: [7], active: { bIdx: 7, endMin: 800 } }, 900);
    return back.active === null && back.triggered.has(7);
  })(),
  '');
check('save: deserialize(undefined) = fresh (pre-feature save)',
  (() => {
    const back = deserializeAlarms(undefined, 700);
    return back.triggered.size === 0 && back.active === null;
  })(),
  '');
check('save: an active alarm is always in triggered, even in a hand-edited save',
  (() => {
    const back = deserializeAlarms({ triggered: [], active: { bIdx: 9, endMin: 800 } }, 700);
    return back.active?.bIdx === 9 && back.triggered.has(9);
  })(),
  '');
check('save: applySaveData restores alarms + resumes the wail at once',
  (() => {
    const i = scene.indexOf('private applySaveData');
    // GĐ14: sensors + campfires pushed the alarm-restore lines past
    // 7000 chars from the method start (the wail-resume line sits at ~7020).
    // GĐ45: the VHS restore block pushed them further (wail-resume at ~7980).
    // GĐ51: the weight restore block pushed them past 9000 (wail-resume at ~9060).
    // GĐ56: the smoking restore block pushed them past 10000 (wail-resume at ~10066).
    // GĐ61: the food-poisoning sanitize + legacy-migration block pushed
    // them past 11000 — widen the window, no game change.
    // GĐ65: the alcohol restore line pushed them past 12000 — widen
    // the window, no game change.
    const body = scene.slice(i, i + 13000);
    return body.includes('this.alarms = deserializeAlarms(r.alarms, this.clockMin)') &&
      body.includes('this.alarmNoiseT = 0;') &&
      body.includes('this.sfx.setAlarmLevel(this.alarmLevelFor(this.alarms.active.bIdx));');
  })(),
  '');
check('save: collectSaveData writes the alarms field',
  scene.includes('alarms: serializeAlarms(this.alarms),'), '');
check('save: save.ts declares the optional alarms field + validator',
  saveSrc.includes('alarms?: AlarmSave;') && saveSrc.includes('function isAlarms') && saveSrc.includes('if (!isAlarms(r.alarms)) return null;'),
  '');

// --- full timeline (pure simulation) -----------------------------------------
check('timeline: trigger -> wails 30 min attracting at 100m -> silent',
  (() => {
    const s = freshAlarmState();
    const startMin = 500;
    if (!alarmShouldTrigger({ alarmed: true, triggered: false, doorWasOpen: false, playerInside: false, powered: true })) return false;
    s.triggered.add(7);
    s.active = { bIdx: 7, endMin: startMin + ALARM.durationMin };
    if (alarmTick(s, startMin + 15) !== 'active') return false;
    if (!noiseHeard(50, 'alarm') || noiseHeard(150, 'alarm')) return false;
    if (alarmTick(s, startMin + 30) !== 'ended') return false;
    // spent: opening the door again after closing it stays silent
    if (alarmShouldTrigger({ alarmed: true, triggered: s.triggered.has(7), doorWasOpen: false, playerInside: false, powered: true })) return false;
    return true;
  })(),
  '');

console.log(fail === 0 ? `\nALL ALARM CHECKS PASSED (${total} asserts)` : `\n${fail} ALARM CHECK FAILURES`);
process.exit(fail === 0 ? 0 : 1);
