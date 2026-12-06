import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ62 press self-check (node, no browser): bundles src/press.ts,
// src/items.ts, src/skills.ts, src/moodles.ts and src/save.ts with
// esbuild and asserts the Zomboid press rules — one newspaper read
// once for boredom relief (no XP), 11 skill magazines read once for
// flat 25 XP (cap level 3, NO book x3), an alarm clock that wakes you
// at a picked hour (04:00-10:00, Zomboid 3h/16h sleep bounds, 15m
// ring noise), loot rarity (shelf / desk / school), and save/load of
// the read flags + progress + alarm hour — plus the scene wiring
// (source checks).
// Run: node scripts/check_press.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time, like check_e2e)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const out = __checkJoin(__checkTmpdir(), 'press-bundle.mjs');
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
  // press.ts
  NEWSPAPER_READ_MIN,
  MAGAZINE_XP,
  MAGAZINE_READ_MIN,
  MAGAZINE_MAX_LEVEL,
  ALARM_HOUR_MIN,
  ALARM_HOUR_MAX,
  ALARM_DEFAULT_HOUR,
  ALARM_MIN_SLEEP_MIN,
  ALARM_MAX_SLEEP_MIN,
  ALARM_NOISE_RADIUS,
  magazineTitle,
  magazineSkillOf,
  freshMagazinesRead,
  isMagazineRead,
  markMagazineRead,
  magazineXpFor,
  alarmWakeAt,
  freshPressSave,
  pressFromSave,
  // items.ts
  BOOK_SKILLS,
  MAGAZINE_SKILLS,
  MAGAZINE_TITLES,
  magazineDefId,
  NEWSPAPER_DEF_ID,
  ALARM_CLOCK_DEF_ID,
  ITEM_DEFS,
  LOOT_TABLES,
  SCHOOL_LOOT,
  rollLoot,
  makeItem,
  // skills.ts
  gainXp,
  freshSkills,
  // survival.ts
  SURVIVAL,
  // moodles.ts
  MOOD,
  noteStimulus,
  stimulusForTimedKind,
  freshMoodState,
  // itemIcons.ts
  itemIconSpec,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- the model: constants -----------------------------------------------
// Newspaper: a short 10-minute read (self-chosen — a newspaper is
// quicker than a 20-40 minute book volume). Magazine: 25 XP = 1/4 of
// a VHS tape's 100 (brief), 20 minutes (between a newspaper and a
// book volume). Alarm clock: Zomboid B42 — settable alarm, "The alarm
// also wakes you"; 15-tile ring; sleep never < 3h, never > 16h.
check('NEWSPAPER_READ_MIN is 10 game-minutes (short read, less than a 20-40 min book volume)', NEWSPAPER_READ_MIN === 10, NEWSPAPER_READ_MIN);
check('MAGAZINE_XP is 25 (1/4 of a VHS tape = 100)', MAGAZINE_XP === 25, MAGAZINE_XP);
check('MAGAZINE_READ_MIN is 20 game-minutes (between a newspaper and a book volume)', MAGAZINE_READ_MIN === 20, MAGAZINE_READ_MIN);
check('MAGAZINE_MAX_LEVEL is 3 (B42 Maximum Media XP Level, same as VHS)', MAGAZINE_MAX_LEVEL === 3, MAGAZINE_MAX_LEVEL);
check('alarm hour range is 04:00-10:00, default 07:00 (the game wake hour)', ALARM_HOUR_MIN === 4 && ALARM_HOUR_MAX === 10 && ALARM_DEFAULT_HOUR === 7, `${ALARM_HOUR_MIN}-${ALARM_HOUR_MAX} def ${ALARM_DEFAULT_HOUR}`);
check('Zomboid sleep bounds: never < 3h, never > 16h asleep', ALARM_MIN_SLEEP_MIN === 180 && ALARM_MAX_SLEEP_MIN === 960, `${ALARM_MIN_SLEEP_MIN}/${ALARM_MAX_SLEEP_MIN}`);
check('ALARM_NOISE_RADIUS is 15m (Zomboid: alarm clock sound radius 15 tiles)', ALARM_NOISE_RADIUS === 15, ALARM_NOISE_RADIUS);
check('read times convert to real seconds via minPerRealSec (10 min = 25s, 20 min = 50s)', (() => {
  return SURVIVAL.minPerRealSec === 0.4 && NEWSPAPER_READ_MIN / SURVIVAL.minPerRealSec === 25 && MAGAZINE_READ_MIN / SURVIVAL.minPerRealSec === 50;
})(), '');

// --- the 11 magazine items ------------------------------------------------
check('MAGAZINE_SKILLS is exactly the 11 learnable skills (same list as books/VHS)', JSON.stringify(MAGAZINE_SKILLS) === JSON.stringify(BOOK_SKILLS), MAGAZINE_SKILLS.join(','));
check('magazine titles are short 1993 names (Tạp chí Nấu ăn ngon, Xe máy, ...)', (() => {
  const want = {
    carpentry: 'Nghề mộc',
    cooking: 'Nấu ăn ngon',
    firstAid: 'Sức khỏe',
    farming: 'Nhà nông',
    fishing: 'Câu cá',
    mechanics: 'Xe máy',
    aiming: 'Bắn súng',
    reloading: 'Vũ khí',
    electrical: 'Điện tử',
    metalworking: 'Cơ khí',
    tailoring: 'May mặc',
  };
  return MAGAZINE_SKILLS.every((s) => MAGAZINE_TITLES[s] === want[s] && magazineTitle(s) === `Tạp chí ${want[s]}`);
})(), '');
check('magazineSkillOf maps magazine def ids to skills and null to anything else', (() => {
  return (
    magazineSkillOf('magazine_carpentry') === 'carpentry' &&
    magazineSkillOf('magazine_tailoring') === 'tailoring' &&
    magazineSkillOf('vhs_carpentry') === null &&
    magazineSkillOf('book_carpentry_1') === null &&
    magazineSkillOf('katana') === null &&
    magazineSkillOf('') === null
  );
})(), '');
const magazineDefIds = Object.keys(ITEM_DEFS).filter((id) => id.startsWith('magazine_'));
check('exactly 11 magazine defs exist (11 skills x 1 magazine)', magazineDefIds.length === 11, magazineDefIds.length);
check('every magazine def has kind magazine, weight 0.3, matching magazineSkill, and the right title', (() => {
  for (const skill of MAGAZINE_SKILLS) {
    const def = ITEM_DEFS[magazineDefId(skill)];
    if (!def) return false;
    if (def.kind !== 'magazine' || def.weight !== 0.3) return false;
    if (def.magazineSkill !== skill) return false;
    if (def.name !== magazineTitle(skill)) return false;
    if (def.name !== `Tạp chí ${MAGAZINE_TITLES[skill]}`) return false;
  }
  return true;
})(), '');
check('no magazines for the 5 non-learnable skills', (() => {
  for (const skill of ['strength', 'fitness', 'sprinting', 'sneaking', 'lightfooted']) {
    if (ITEM_DEFS[magazineDefId(skill)]) return false;
    if (magazineSkillOf(magazineDefId(skill))) return false;
  }
  return true;
})(), '');
check('worst real magazine label fits the 330px inventory column (UI rule)', (() => {
  // itemLabel() for a magazine is name + weight + the read / progress
  // suffix; the longest suffix is "  (Đã đọc 100%)". check_ui
  // estimates width as 7.5px/char and requires < 330px.
  const estW = (s) => s.length * 7.5;
  for (const skill of MAGAZINE_SKILLS) {
    const label = `${magazineTitle(skill)}  0.3kg  (Đã đọc 100%)`;
    if (estW(label) >= 330) return false;
  }
  return true;
})(), `longest: ${magazineTitle('cooking')}  0.3kg  (Đã đọc 100%)`);

// --- the newspaper + alarm clock items ------------------------------------
check('newspaper def: id newspaper, name Báo cũ, kind newspaper, weight 0.2', (() => {
  const def = ITEM_DEFS[NEWSPAPER_DEF_ID];
  return def && def.id === 'newspaper' && def.name === 'Báo cũ' && def.kind === 'newspaper' && def.weight === 0.2;
})(), JSON.stringify(ITEM_DEFS[NEWSPAPER_DEF_ID]));
check('alarm clock def: id alarm_clock, name Đồng hồ báo thức, kind misc, weight 1.0 (Zomboid item data)', (() => {
  const def = ITEM_DEFS[ALARM_CLOCK_DEF_ID];
  return def && def.id === 'alarm_clock' && def.name === 'Đồng hồ báo thức' && def.kind === 'misc' && def.weight === 1.0;
})(), JSON.stringify(ITEM_DEFS[ALARM_CLOCK_DEF_ID]));
check('item icons exist for the new kinds + the clock (GĐ45 lesson: Record<ItemKind> must cover every kind)', (() => {
  return (
    itemIconSpec('newspaper', 'newspaper').badge === '📰' &&
    itemIconSpec('magazine_carpentry', 'magazine').badge === '📗' &&
    itemIconSpec('alarm_clock', 'misc').badge === '⏰'
  );
})(), '');

// --- XP rules: flat once, capped at level 3, no book x3 --------------------
check('magazineXpFor is 25 at levels 0-2 unread', (() => {
  const r = freshMagazinesRead();
  return [0, 1, 2].every((lv) => magazineXpFor('carpentry', lv, r) === 25);
})(), '');
check('magazineXpFor is 0 at level 3+ (B42 media cap)', (() => {
  const r = freshMagazinesRead();
  return [3, 4, 10].every((lv) => magazineXpFor('carpentry', lv, r) === 0);
})(), '');
check('magazineXpFor is 0 when already read (re-reads give nothing)', (() => {
  const r = freshMagazinesRead();
  markMagazineRead(r, 'cooking');
  return [0, 1, 2].every((lv) => magazineXpFor('cooking', lv, r) === 0);
})(), '');
check('a magazine for one skill does not pay another skill', (() => {
  const r = freshMagazinesRead();
  markMagazineRead(r, 'cooking');
  return magazineXpFor('carpentry', 0, r) === 25 && magazineXpFor('cooking', 0, r) === 0;
})(), '');
check('fresh run has read no magazines; mark/is are per-skill flags', (() => {
  const r = freshMagazinesRead();
  if (MAGAZINE_SKILLS.some((s) => isMagazineRead(r, s))) return false;
  markMagazineRead(r, 'fishing');
  return isMagazineRead(r, 'fishing') && !isMagazineRead(r, 'farming') && !isMagazineRead(r, 'cooking');
})(), '');
check('25 XP at level 0 is a quarter of a level (gainXp: 25 of xpForNext(0) = 100)', (() => {
  const s = freshSkills();
  const gained = gainXp(s, 'carpentry', 25);
  return gained === 0 && s.carpentry.level === 0 && s.carpentry.xp === 25;
})(), '');

// --- newspaper relief: boredom first, never XP -----------------------------
check('MOOD press reliefs are 10 boredom / 5 unhappiness / 5 stress (short read, less than a book 25/15/10)', MOOD.pressBoredomRelief === 10 && MOOD.pressUnhappinessRelief === 5 && MOOD.pressStressRelief === 5, `${MOOD.pressBoredomRelief}/${MOOD.pressUnhappinessRelief}/${MOOD.pressStressRelief}`);
check("stimulusForTimedKind maps 'readPress' and 'readMagazine' to the press class (both are short reads)", stimulusForTimedKind('readPress') === 'readPress' && stimulusForTimedKind('readMagazine') === 'readPress', '');
check("stimulusForTimedKind leaves book/TV/VHS and work classes alone", stimulusForTimedKind('read') === 'read' && stimulusForTimedKind('watchVhs') === 'watchVhs' && stimulusForTimedKind('craft') === 'work', '');
check('noteStimulus(readPress) relieves 10 boredom / 5 unhappiness / 5 stress and clamps at 0', (() => {
  const s = noteStimulus({ ...freshMoodState(), boredom: 50, unhappiness: 30, stress: 20 }, 'readPress');
  if (s.boredom !== 40 || s.unhappiness !== 25 || s.stress !== 15) return false;
  const floored = noteStimulus({ ...freshMoodState(), boredom: 3, unhappiness: 2, stress: 1 }, 'readPress');
  return floored.boredom === 0 && floored.unhappiness === 0 && floored.stress === 0;
})(), '');

// --- alarm wake hour: next occurrence, 3h min / 16h max ---------------------
// clockMin is absolute in-game minutes (day 1 = 1440..2879, day 2 = 2880..4319).
check('alarmWakeAt: 23:00 + alarm 05:00 wakes next day 05:00 (6h)', alarmWakeAt(1440 + 23 * 60, 5) === 1440 + 24 * 60 + 5 * 60, alarmWakeAt(1440 + 23 * 60, 5));
check('alarmWakeAt: 02:00 + alarm 05:00 wakes same day 05:00 (exactly 3h — the minimum, allowed)', alarmWakeAt(2880 + 2 * 60, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 2 * 60, 5));
check('alarmWakeAt: 01:30 + alarm 05:00 wakes same day 05:00 (3.5h)', alarmWakeAt(2880 + 90, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 90, 5));
check('alarmWakeAt: 01:00 + alarm 05:00 would be 4h — no push to the next day', alarmWakeAt(2880 + 60, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 60, 5));
check('alarmWakeAt: 04:30 + alarm 05:00 is 30 min away (< 3h) so it pushes to the next day — but that is 24.5h away (> 16h) so it clamps to 16h (20:30)', alarmWakeAt(2880 + 270, 5) === 2880 + 270 + 960, alarmWakeAt(2880 + 270, 5));
check('alarmWakeAt: 23:30 + alarm 04:00 wakes next day 04:00 (4.5h)', alarmWakeAt(1440 + 23 * 60 + 30, 4) === 1440 + 24 * 60 + 4 * 60, alarmWakeAt(1440 + 23 * 60 + 30, 4));
check('alarmWakeAt: 19:00 + alarm 10:00 wakes next day 10:00 (15h)', alarmWakeAt(1440 + 19 * 60, 10) === 1440 + 24 * 60 + 10 * 60, alarmWakeAt(1440 + 19 * 60, 10));
check('alarmWakeAt: 18:00 + alarm 10:00 wakes next day 10:00 (exactly 16h — the maximum, allowed)', alarmWakeAt(1440 + 18 * 60, 10) === 1440 + 24 * 60 + 10 * 60, alarmWakeAt(1440 + 18 * 60, 10));
check('alarmWakeAt: 06:00 + alarm 04:00 would be 22h away (> 16h) so it clamps to 16h (22:00)', alarmWakeAt(360, 4) === 360 + 960, alarmWakeAt(360, 4));
check('alarmWakeAt clamps the hour into 04:00-10:00 (02:00 behaves like 04:00, 12:00 like 10:00)', alarmWakeAt(1440 + 23 * 60, 2) === alarmWakeAt(1440 + 23 * 60, 4) && alarmWakeAt(1440 + 23 * 60, 12) === alarmWakeAt(1440 + 23 * 60, 10), '');

// --- loot: newspapers common, magazines rarer than books, clock moderate ----
check('shelf table contains the newspaper + all 11 magazine ids + the alarm clock', (() => {
  const ids = new Set(LOOT_TABLES.shelf.entries.map((e) => e.id));
  return ids.has('newspaper') && ids.has('alarm_clock') && MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('desk table contains the newspaper + all 11 magazine ids + the alarm clock', (() => {
  const ids = new Set(LOOT_TABLES.desk.entries.map((e) => e.id));
  return ids.has('newspaper') && ids.has('alarm_clock') && MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('SCHOOL_LOOT contains all 11 magazine ids', (() => {
  const ids = new Set(SCHOOL_LOOT.entries.map((e) => e.id));
  return MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('a shelf newspaper (1.5) is a touch commoner than a vol-1 book (1.2)', (() => {
  const nw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'newspaper')?.w ?? 0;
  const bw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'book_carpentry_1')?.w ?? 0;
  return nw === 1.5 && bw === 1.2 && nw > bw;
})(), '');
check('a shelf magazine (0.5) is rarer than a vol-1 book (1.2) and rarer than a tape (0.8) per title', (() => {
  const mw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const bw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'book_carpentry_1')?.w ?? 0;
  const tw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  return mw === 0.5 && bw === 1.2 && tw === 0.8 && mw < tw && mw < bw;
})(), '');
check('a desk magazine (0.3) is rarer than a shelf magazine (0.5)', (() => {
  const dw = LOOT_TABLES.desk.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const sw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  return dw === 0.3 && sw === 0.5 && dw < sw;
})(), '');
check('school magazines (1.0) are weighted higher than shelf magazines (0.5), lower than school tapes (2.0)', (() => {
  const sc = SCHOOL_LOOT.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const tw = SCHOOL_LOOT.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  return sc === 1.0 && sh === 0.5 && tw === 2.0 && sc > sh && sc < tw;
})(), '');
check('alarm clock is 0.5 on shelf and desk (moderately rare)', (() => {
  const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === 'alarm_clock')?.w ?? 0;
  const dk = LOOT_TABLES.desk.entries.find((e) => e.id === 'alarm_clock')?.w ?? 0;
  return sh === 0.5 && dk === 0.5;
})(), '');

// --- loot rolls: measured rates match the tables ----------------------------
// (same seeded-roll harness as check_vhs)
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rollStats(table, rolls) {
  const rng = mulberry32(20261206);
  let newspapers = 0;
  let magazines = 0;
  let clocks = 0;
  let books = 0;
  for (let i = 0; i < rolls; i++) {
    const got = rollLoot('shelf', rng, undefined, table);
    for (const it of got) {
      const def = ITEM_DEFS[it.defId];
      if (def?.kind === 'newspaper') newspapers++;
      if (def?.kind === 'magazine') magazines++;
      if (it.defId === 'alarm_clock') clocks++;
      if (def?.kind === 'book') books++;
    }
  }
  return { rolls, newspapers, magazines, clocks, books };
}
const shelf = rollStats(LOOT_TABLES.shelf, 4000);
check('shelf rolls yield newspapers, magazines and alarm clocks (all three spawn)', shelf.newspapers > 0 && shelf.magazines > 0 && shelf.clocks > 0, `paper ${shelf.newspapers} mag ${shelf.magazines} clock ${shelf.clocks} / ${shelf.rolls} rolls`);
check('shelf rolls yield magazines strictly less often than skill books (rarer per roll)', shelf.magazines < shelf.books, `mag ${shelf.magazines} vs books ${shelf.books}`);
const school = rollStats(SCHOOL_LOOT, 4000);
check('school rolls yield magazines far more often than shelf rolls', (() => {
  const sRate = school.magazines / school.rolls;
  const shRate = shelf.magazines / shelf.rolls;
  return sRate > shRate * 1.5;
})(), `school ${(school.magazines / school.rolls).toFixed(3)} vs shelf ${(shelf.magazines / shelf.rolls).toFixed(3)} magazines/roll`);

// --- save/load: read flags + progress + alarm hour round-trip ----------------
// Minimal valid save (same shape collectSaveData emits; see check_e2e).
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 677,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: {
        items: [makeItem('katana'), makeItem('magazine_carpentry'), makeItem('magazine_cooking'), makeItem('newspaper'), makeItem('alarm_clock')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [],
      hordes: [],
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
      radioOn: false,
      radioMin: 0,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      books: { read: { carpentry: 1, cooking: 2 }, progress: { book_carpentry_2: 0.5 } },
      vhs: { watched: { carpentry: true, cooking: false }, progress: { vhs_carpentry: 0.5 } },
      press: {
        newspaperRead: true,
        magazinesRead: { carpentry: true, cooking: false },
        progress: { magazine_carpentry: 0.5 },
        alarmHour: 5,
      },
    },
  };
}
check('a save WITH press validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT press still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.press;
  return validateSave(old) !== null;
})(), '');
check('a save with a non-boolean newspaper flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.newspaperRead = 'yes';
  return validateSave(bad) === null;
})(), '');
check('a save with a non-boolean magazine flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.magazinesRead.carpentry = 'yes';
  return validateSave(bad) === null;
})(), '');
check('a save with progress > 1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.progress.magazine_carpentry = 1.5;
  return validateSave(bad) === null;
})(), '');
check('a save with alarmHour 25 is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.alarmHour = 25;
  return validateSave(bad) === null;
})(), '');
check('a save with a fractional alarmHour is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.alarmHour = 5.5;
  return validateSave(bad) === null;
})(), '');
check('a save with press of the wrong shape is rejected', (() => {
  const bad = sampleSave();
  bad.run.press = 'read them all';
  return validateSave(bad) === null;
})(), '');
check('write -> read round-trips press + the press items in the inventory', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const p = back.run.press;
  return (
    p.newspaperRead === true &&
    p.magazinesRead.carpentry === true &&
    p.magazinesRead.cooking === false &&
    p.progress.magazine_carpentry === 0.5 &&
    p.alarmHour === 5 &&
    back.run.inventory.items.some((it) => it.defId === 'magazine_carpentry') &&
    back.run.inventory.items.some((it) => it.defId === 'newspaper') &&
    back.run.inventory.items.some((it) => it.defId === 'alarm_clock')
  );
})(), '');
check('save.ts declares the press field as optional on RunSave', /press\?: \{/.test(saveSrc), '');
check('save.ts validates press in validateSave', saveSrc.includes('if (!isPress(r.press)) return null;'), '');
check('pressFromSave: undefined loads fresh (nothing read, no alarm)', (() => {
  const p = pressFromSave(undefined);
  return p.newspaperRead === false && Object.keys(p.magazinesRead).length === 0 && Object.keys(p.progress).length === 0 && p.alarmHour === null;
})(), '');
check('pressFromSave sanitizes: bad flags dropped, progress clamped, out-of-range alarm hour becomes null', (() => {
  const p = pressFromSave({
    newspaperRead: 'yes',
    magazinesRead: { carpentry: true, cooking: 'yes' },
    progress: { magazine_carpentry: 1.5, magazine_cooking: -0.2, magazine_fishing: 0.4 },
    alarmHour: 25,
  });
  return (
    p.newspaperRead === false &&
    p.magazinesRead.carpentry === true &&
    p.magazinesRead.cooking === undefined &&
    p.progress.magazine_carpentry === 1 &&
    p.progress.magazine_cooking === 0 &&
    p.progress.magazine_fishing === 0.4 &&
    p.alarmHour === null
  );
})(), '');

// --- scene wiring (source checks) -------------------------------------------
check('scene: TimedAction has readPress/readMagazine kinds with a press reference', /kind: .*'readPress'.*'readMagazine'/.test(scene) && /press\?: ItemInstance; \/\/ GĐ62/.test(scene), '');
check('scene: using a newspaper starts a readPress timed action (10 min, resumable)', (() => {
  const i = scene.indexOf("def.kind === 'newspaper'");
  const body = scene.slice(i, i + 1200);
  return body.includes("kind: 'readPress'") && body.includes('NEWSPAPER_READ_MIN / SURVIVAL.minPerRealSec') && body.includes('this.pressProgress[inst.defId]');
})(), '');
check('scene: a newspaper already read is refused', (() => {
  const i = scene.indexOf("def.kind === 'newspaper'");
  const body = scene.slice(i, i + 600);
  return body.includes('if (this.newspaperRead)') && body.includes('Đã đọc tờ báo này rồi');
})(), '');
check('scene: using a magazine starts a readMagazine timed action (20 min, capped at level 3)', (() => {
  const i = scene.indexOf("def.kind === 'magazine'");
  const body = scene.slice(i, i + 1600);
  return (
    body.includes("kind: 'readMagazine'") &&
    body.includes('MAGAZINE_READ_MIN / SURVIVAL.minPerRealSec') &&
    body.includes('lv >= MAGAZINE_MAX_LEVEL') &&
    body.includes('isMagazineRead(this.magazinesRead, skill)')
  );
})(), '');
check('scene: using an alarm clock from the inventory explains the alarm is set at bedtime', scene.includes('Đồng hồ báo thức — đặt giờ dậy lúc đi ngủ'), '');
check('scene: cancelling a press read keeps the pages read (fraction into pressProgress)', (() => {
  const i = scene.indexOf('private cancelTimed');
  const body = scene.slice(i, i + 2200);
  return body.includes("this.timed.kind === 'readPress'") && body.includes("this.timed.kind === 'readMagazine'") && body.includes('this.pressProgress[this.timed.press.defId] = frac');
})(), '');
check('scene: completing a newspaper read marks it read and clears progress (no XP — the relief came from the stimulus)', (() => {
  const i = scene.indexOf("a.kind === 'readPress'");
  const body = scene.slice(i, i + 1200);
  return (
    body.includes('this.newspaperRead = true') &&
    body.includes('delete this.pressProgress[paper.defId]') &&
    body.includes('!this.inventory.items.includes(paper)')
  );
})(), '');
check('scene: completing a magazine read marks it read and grants flat XP through gainSkillXp with skipBook (NO book x3)', (() => {
  const i = scene.indexOf("a.kind === 'readMagazine'");
  const body = scene.slice(i, i + 1800);
  return (
    body.includes('markMagazineRead(this.magazinesRead, skill)') &&
    body.includes('magazineXpFor(skill, lv, this.magazinesRead)') &&
    body.includes('this.gainSkillXp(skill, xp, true)') &&
    body.includes('delete this.pressProgress[mag.defId]')
  );
})(), '');
check('scene: gainSkillXp has a skipBook flag that drops the book multiplier to 1', (() => {
  const i = scene.indexOf('private gainSkillXp');
  const body = scene.slice(i, i + 600);
  return body.includes('skipBook = false') && body.includes('skipBook ? 1 : bookXpMultiplier');
})(), '');
check('scene: inventory panel offers Đọc [U] for newspapers and magazines', (() => {
  const i = scene.indexOf("def.kind === 'newspaper' || def.kind === 'magazine'");
  return i > 0 && scene.slice(i, i + 300).includes("'Đọc [U]'");
})(), '');
check('scene: item labels show read status for newspapers and magazines', (() => {
  const i = scene.indexOf('private itemLabel');
  const body = scene.slice(i, i + 5000); // GĐ62: the newspaper/magazine labels sit after the VHS block; GĐ70: rod-condition label widened itemLabel
  return body.includes("def.kind === 'newspaper'") && body.includes("def.kind === 'magazine'") && body.includes('this.pressProgress[inst.defId]');
})(), '');
check('scene: trySleep opens the alarm picker at night when the player carries a clock', (() => {
  const i = scene.indexOf('private trySleep');
  const body = scene.slice(i, i + 1400);
  return body.includes("countOfDef(this.inventory, 'alarm_clock') > 0") && body.includes('this.openAlarmPanel()') && body.includes('isNight');
})(), '');
check('scene: startSleep wakes at the alarm hour (alarmWakeAt) or the default wake (sleepWakeAt)', (() => {
  const i = scene.indexOf('private startSleep');
  const body = scene.slice(i, i + 1400);
  return body.includes('alarmWakeAt(this.clockMin, alarmHour)') && body.includes('sleepWakeAt(this.clockMin)') && body.includes('this.sleepAlarmHour = alarmHour');
})(), '');
check('scene: the alarm ringing wakes the player with a 15m noise event (Zomboid: zombies hear it)', (() => {
  const i = scene.indexOf('private updateSleepWake');
  const body = scene.slice(i, i + 900);
  return body.includes('ALARM_NOISE_RADIUS') && body.includes('this.emitNoiseRadius(this.player.x, this.player.y, ALARM_NOISE_RADIUS)') && body.includes('Báo thức reo');
})(), '');
check('scene: wakeUp takes a natural flag (alarm + timer + fully-rested wakes count as natural)', (() => {
  const i = scene.indexOf('private wakeUp');
  const body = scene.slice(i, i + 900);
  return body.includes('private wakeUp(reason: string, natural = false)') && body.includes('if (natural)') && body.includes('this.sleepAlarmHour = null');
})(), '');
check('scene: the alarm picker lists 04:00-10:00, marks the last hour, and its rows are SF0 (GĐ53 lesson)', (() => {
  const i = scene.indexOf('private openAlarmPanel');
  const body = scene.slice(i, i + 4200);
  return (
    body.includes('ALARM_HOUR_MIN') &&
    body.includes('ALARM_HOUR_MAX') &&
    body.includes('Ngủ không báo thức (dậy 07:00)') &&
    body.includes('(lần trước)') &&
    body.includes('setScrollFactor(0)')
  );
})(), '');
check('scene: the alarm panel is a real panel (anyPanelOpen + Esc close + closeAllOverlays)', scene.includes('this.alarmPanelOpen') && scene.includes('if (esc && this.alarmPanelOpen) this.closeAlarmPanel();') && scene.includes('this.closeAlarmPanel();'), '');
check('scene: the sleep overlay shows the alarm hour while asleep', (() => {
  const i = scene.indexOf('Đang ngủ (${SLEEP_SPOTS[this.sleepSpot].label})');
  return i > 0 && scene.slice(i, i + 300).includes('báo thức');
})(), '');
check('scene: create() resets newspaper/magazine/alarm state for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return (
    body.includes('this.newspaperRead = false;') &&
    body.includes('this.magazinesRead = freshMagazinesRead();') &&
    body.includes('this.pressProgress = {};') &&
    body.includes('this.alarmHour = null;')
  );
})(), '');
check('scene: collectSaveData persists press (read flags + progress + alarm hour)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 5200); // GĐ62: the press block sits after the vhs block
  return body.includes('newspaperRead: this.newspaperRead') && body.includes('magazinesRead: { ...this.magazinesRead }') && body.includes('alarmHour: this.alarmHour');
})(), '');
check('scene: applySaveData restores press via pressFromSave (old saves load fresh)', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 14000);
  return body.includes('pressFromSave(r.press)') && body.includes('this.newspaperRead = press.newspaperRead') && body.includes('this.alarmHour = press.alarmHour');
})(), '');

console.log(`\n${total - fail}/${total} press checks passed`);
if (fail > 0) {
  console.log('SOME PRESS CHECKS FAILED');
  process.exit(1);
}
console.log('ALL PRESS CHECKS PASSED');
