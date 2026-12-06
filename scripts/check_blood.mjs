// GĐ60 blood self-check (node, no browser): bundles the pure modules
// with esbuild and asserts blood gain per kill cause + distance +
// weapon, the Hemophobic stress feed, the wash pill + timed action,
// the health-panel line, and the save round-trip.
// Run: node scripts/check_blood.mjs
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

const out = join(tmpdir(), 'blood-bundle.mjs');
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
  BLOOD, isBladedWeapon, bloodGainOnKill, freshBloodState, addBlood,
  bloodFearPerMin, bloodLine, canWashBlood, bloodFromSave,
  TRAITS, traitById, traitEffects,
  freshMoodState, tickMood, noteWashedBlood,
  makeItem,
  SAVE_VERSION, validateSave, writeSave, readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- blood gain per kill ------------------------------------------------------
check('fresh blood state is clean (0)', freshBloodState().level === 0, '');
check('melee kill close (<= 1.5m): bladed 12, blunt 8 (Zomboid: bladed weapons spray more)',
  bloodGainOnKill('melee', 1.0, true) === 12 && bloodGainOnKill('melee', 1.5, false) === 8, '');
check('melee kill near (1.5–2.5m): bladed 8, blunt 5',
  bloodGainOnKill('melee', 2.0, true) === 8 && bloodGainOnKill('melee', 2.5, false) === 5, '');
check('melee kill beyond reach (> 2.5m): no blood',
  bloodGainOnKill('melee', 3.0, true) === 0 && bloodGainOnKill('melee', 10, false) === 0, '');
check('stomp kill is point-blank: +10', bloodGainOnKill('stomp', 0.5, false) === 10, '');
check('gunshot kill: point-blank (<= 3m) +4, farther 0',
  bloodGainOnKill('shot', 2.5, false) === 4 && bloodGainOnKill('shot', 5, false) === 0, '');
check('run-over (inside the car) and fire (blood burns off): no blood',
  bloodGainOnKill('runover', 0.5, false) === 0 && bloodGainOnKill('fire', 0.5, false) === 0, '');
check('NPC / guard / siege kills (cause other): no blood for the player',
  bloodGainOnKill('other', 0.5, false) === 0, '');
check('bladed weapons: knife / katana / axe spray; hammer / bat / spear / metal spear / stick / torch / bare hands do not',
  isBladedWeapon('knife') && isBladedWeapon('katana') && isBladedWeapon('axe') &&
  !isBladedWeapon('hammer') && !isBladedWeapon('bat') && !isBladedWeapon('spear') &&
  !isBladedWeapon('metal_spear') && !isBladedWeapon('stick') && !isBladedWeapon('torch') &&
  !isBladedWeapon(null) && !isBladedWeapon(undefined), '');
check('addBlood clamps at 100 and never below 0',
  addBlood(95, 12) === 100 && addBlood(0, 0) === 0 && addBlood(50, -100) === 0, '');
check('wound blood: a scratch / laceration / bite stains you +5 (B42: bleeding wounds stain the garment)',
  BLOOD.woundBlood === 5, '');

// --- Hemophobic stress feed ---------------------------------------------------
check('blood fear: 0 below the 25 threshold (B42: the threshold "isn\'t too low")',
  bloodFearPerMin(0) === 0 && bloodFearPerMin(24) === 0, '');
check('blood fear: 0.1/min at 25 blood, 0.4/min at 100, linear between (0.25 at 62.5)',
  approx(bloodFearPerMin(25), 0.1) && approx(bloodFearPerMin(100), 0.4) &&
  approx(bloodFearPerMin(62.5), 0.25), '');
check('tickMood: a Hemophobic at full blood gains 0.4/min stress (60 min -> +24)',
  (() => {
    const s = tickMood(freshMoodState(), {
      moving: false, indoors: true, radioOn: false, pain: 0, bloodFearPerMin: 0.4,
    }, 60);
    return approx(s.stress, 24);
  })(), '');
check('tickMood: no blood-fear driver -> stress decays when safe (10 -> 7 over 10 min)',
  (() => {
    const s0 = { ...freshMoodState(), stress: 10 };
    const s = tickMood(s0, { moving: true, indoors: false, radioOn: false, pain: 0 }, 10);
    return approx(s.stress, 7);
  })(), '');
check('noteWashedBlood: washing blood off relieves 2 unhappiness (B42: −2 per bloody part cleaned)',
  noteWashedBlood({ ...freshMoodState(), unhappiness: 10 }).unhappiness === 8 &&
  noteWashedBlood({ ...freshMoodState(), unhappiness: 1 }).unhappiness === 0, '');
check('blood line: null when clean, "(nhẹ)" below the fear threshold, "cần rửa" at/above it',
  bloodLine(0) === null && bloodLine(10) === 'Dính máu: 10% (nhẹ)' &&
  bloodLine(30) === 'Dính máu: 30% — cần rửa' && bloodLine(100) === 'Dính máu: 100% — cần rửa', '');

// --- wash guards ---------------------------------------------------------------
check('canWashBlood: ok when bloody and calm',
  canWashBlood({ blood: 40, driving: false, chased: false }).ok === true, '');
check('canWashBlood: blocked with no blood / while driving / while chased',
  canWashBlood({ blood: 0, driving: false, chased: false }).ok === false &&
  canWashBlood({ blood: 40, driving: true, chased: false }).ok === false &&
  canWashBlood({ blood: 40, driving: false, chased: true }).ok === false, '');
check('wash tuning: 3 game-minutes, 1 rain-barrel unit, −2 unhappiness',
  BLOOD.washMinutes === 3 && BLOOD.washCollectorUnits === 1 && BLOOD.washUnhappinessRelief === 2, '');

// --- trait ----------------------------------------------------------------------
check('Hemophobic is a bad trait worth +5 (B42.18/42.22 game files — GĐ7 had +4, uncited)',
  traitById('hemophobic')?.cost === 5 && traitById('hemophobic')?.kind === 'bad' &&
  traitById('hemophobic')?.name === 'Sợ máu', JSON.stringify(traitById('hemophobic')));
check('Hemophobic description mentions stress when bloody',
  (traitById('hemophobic')?.desc ?? '').includes('dính máu'), traitById('hemophobic')?.desc);
check('no Desensitized trait in this game — the B42 Hemophobic conflict has nothing to attach to (documented skip)',
  TRAITS.every((t) => t.id !== 'desensitized'), '');
check('traitEffects includes hemophobic (GĐ7 panic-on-self-treatment is still wired)',
  traitEffects(['hemophobic']).has('hemophobic'), '');

// --- scene wiring -----------------------------------------------------------------
check('killZombie takes a cause + bladed flag (default other = NPC/guard/siege kills splash nothing)',
  scene.includes('private killZombie(z: Zombie, cause: KillCause = \'other\', bladed = false): void'), '');
check('killZombie applies blood from the kill (distance + weapon) and notices at 50+',
  scene.includes('bloodGainOnKill(cause, Math.hypot(z.x - this.player.x, z.y - this.player.y), bladed)') &&
  scene.includes('BLOOD.noticeThreshold'), '');
check('melee kill passes cause melee + the bladed check on the equipped weapon',
  scene.includes("'melee',") && scene.includes('isBladedWeapon(') &&
  scene.includes('this.equippedWeapon.defId'), '');
check('stomp / shot / fire / run-over kills pass their own cause',
  scene.includes("this.killZombie(stompTarget, 'stomp')") &&
  scene.includes("this.killZombie(z, 'shot')") &&
  scene.includes("this.killZombie(z, 'fire')") &&
  scene.includes("this.killZombie(z, 'runover')"), '');
check('NPC / siege / guard kills keep the default cause (no blood for the player)',
  scene.includes('this.killZombie(nearZ);') && scene.includes('this.killZombie(zb);') &&
  scene.includes('this.killZombie(z);'), '');
check('a wound from a zombie hit adds the victim\'s own blood (+5)',
  scene.includes('addBlood(this.blood.level, BLOOD.woundBlood)'), '');
check('tickMood passes the blood-fear rate, gated on Hemophobic (non-Hemophobic: 0, never stressed by blood)',
  scene.includes('bloodFearPerMin: this.character.effects.has(\'hemophobic\')') &&
  scene.includes('bloodFearPerMin(this.blood.level)'), '');
check('wash is an InteractKind + washSource lives on the Interactable',
  scene.includes("| 'wash'") && scene.includes("washSource?: 'sink' | 'collector' | 'water'"), '');
check('wash pills: sink / rain collector / river-lake, only when bloody, winning over drink/fish (dist −0.5)',
  scene.includes("label: this.isWaterOnNow() ? 'Rửa máu (vòi nước)' : 'Rửa máu (vòi nước đã cạn)'") &&
  scene.includes("label: 'Rửa máu (thùng nước mưa)'") &&
  scene.includes("label: 'Rửa máu (sông/hồ)'") &&
  scene.includes('dist: d - 0.5') && scene.includes('dist: wd - 0.5'), '');
check('E dispatches wash to tryWash with the pill\'s source',
  scene.includes("} else if (t.kind === 'wash') {") && scene.includes('this.tryWash(t.washSource'), '');
check('tryWash exists: timed action "Rửa máu", 3 game-minutes, sink/collector water checks',
  scene.includes('private tryWash(source:') && scene.includes("label: 'Rửa máu'") &&
  scene.includes('BLOOD.washMinutes / SURVIVAL.minPerRealSec') &&
  scene.includes('canWashBlood({'), '');
check('TimedAction knows the wash kind + its source fields',
  scene.includes("| 'smoke' | 'wash'") && scene.includes("washSource?: 'sink' | 'collector' | 'water'"), '');
check('completeTimed wash: blood to 0, collector pays 1 unit, −2 unhappiness, notice',
  scene.includes("if (a.kind === 'wash') {") &&
  scene.includes('this.blood.level = 0;') &&
  scene.includes('noteWashedBlood(this.mood)') &&
  scene.includes('BLOOD.washCollectorUnits'), '');
check('health panel shows the blood line and counts it in the layout',
  scene.includes('const bLine = bloodLine(this.blood.level);') &&
  scene.includes('(bLine ? 1 : 0)') &&
  scene.includes('if (bLine) {'), '');
check('blood is saved + restored (old saves load clean)',
  scene.includes('blood: {') && scene.includes('level: this.blood.level') &&
  scene.includes('this.blood = bloodFromSave(r.blood);'), '');
check('save.ts declares the optional blood field + validates it',
  saveSrc.includes('blood?: BloodSave;') && saveSrc.includes('if (!isBlood(r.blood)) return null;'), '');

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
check('save: a save WITH a blood field validates (round-trip through write/read)',
  (() => {
    const s = sampleSave();
    s.run.blood = { level: 65 };
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.blood?.level === 65;
  })(), '');
check('save: an old save WITHOUT a blood field still validates (backward compatible)',
  validateSave(sampleSave()) !== null, '');
check('save: a malformed blood field is rejected (negative / over 100 / wrong type)',
  (() => {
    const bad1 = sampleSave(); bad1.run.blood = { level: -5 };
    const bad2 = sampleSave(); bad2.run.blood = { level: 101 };
    const bad3 = sampleSave(); bad3.run.blood = 'nope';
    return validateSave(bad1) === null && validateSave(bad2) === null && validateSave(bad3) === null;
  })(), '');
check('save: bloodFromSave sanitizes (old save -> clean, bad values -> clamped)',
  (() => {
    const a = bloodFromSave(undefined);
    const b = bloodFromSave({ level: 65 });
    const c = bloodFromSave({ level: 150 });
    const d = bloodFromSave('junk');
    return a.level === 0 && b.level === 65 && c.level === 100 && d.level === 0;
  })(), '');

unlinkSync(out);
console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
