import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ45 VHS skill-tapes self-check (node, no browser): bundles src/vhs.ts,
// src/items.ts, src/skills.ts and src/save.ts with esbuild and asserts
// the Zomboid VHS rules — 1 tape per learnable skill, flat XP once,
// media cap at level 3, 30-minute watch + interrupt / resume, loot
// rarity (shelf / desk / school), and save/load of the watched flags
// + watch progress — plus the scene wiring (source checks).
// Run: node scripts/check_vhs.mjs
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

const out = __checkJoin(__checkTmpdir(), 'vhs-bundle.mjs');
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
  // vhs.ts
  VHS_XP,
  VHS_WATCH_MIN,
  VHS_MAX_LEVEL,
  vhsTitle,
  vhsSkillOf,
  freshVhsWatched,
  isVhsWatched,
  markVhsWatched,
  vhsXpFor,
  firstUnwatchedVhs,
  // items.ts
  VHS_SKILLS,
  VHS_TITLES,
  vhsDefId,
  ITEM_DEFS,
  LOOT_TABLES,
  SCHOOL_LOOT,
  rollLoot,
  makeItem,
  // skills.ts
  SKILL_NAME,
  gainXp,
  freshSkills,
  // survival.ts
  SURVIVAL,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- the model: 1 tape per learnable skill, flat XP, media cap ----------
// Zomboid B41: a skill VHS grants flat XP, 12.5–125 per tape, most
// tapes 50–100 (Carzone 75, Woodcraft 50–75, The Cook Show 50–100,
// Tailoring 101 75, Muldraugh AV Club 75, Basic Gun Handling 75).
// Our curve is xpForNext(level) = 100*(level+1), so 100 XP is
// exactly one level at level 0 — "about one level at low levels,
// fading at higher levels". B42 caps media XP at level 3.
check('VHS_XP is 100 (Zomboid B41 tapes: 50-125, most 75; 100 = exactly 1 level at 0 on this curve)', VHS_XP === 100, VHS_XP);
check('VHS_WATCH_MIN is 30 game-minutes (half a 60-minute live show)', VHS_WATCH_MIN === 30, VHS_WATCH_MIN);
check('VHS_MAX_LEVEL is 3 (Zomboid B42 Maximum Media XP Level)', VHS_MAX_LEVEL === 3, VHS_MAX_LEVEL);
check(
  'VHS_SKILLS is exactly the 11 learnable skills (no Strength/Fitness/Sprinting/Sneaking/Lightfooted; same list as books)',
  JSON.stringify(VHS_SKILLS) ===
    JSON.stringify(['carpentry', 'cooking', 'firstAid', 'farming', 'fishing', 'mechanics', 'aiming', 'reloading', 'electrical', 'metalworking', 'tailoring']),
  VHS_SKILLS.join(','),
);
check('tape titles are short 1993 show names (Băng VHS: Dạy nấu ăn, Hàn xì, ...)', (() => {
  const want = {
    carpentry: 'Nghề mộc',
    cooking: 'Dạy nấu ăn',
    firstAid: 'Sơ cứu',
    farming: 'Trồng rau',
    fishing: 'Câu cá',
    mechanics: 'Sửa xe máy',
    aiming: 'Bắn súng',
    reloading: 'Nạp đạn',
    electrical: 'Điện',
    metalworking: 'Hàn xì',
    tailoring: 'May vá',
  };
  return VHS_SKILLS.every((s) => VHS_TITLES[s] === want[s] && vhsTitle(s) === `Băng VHS: ${want[s]}`);
})(), '');
check('watch time converts to real seconds via minPerRealSec (30 min = 75s)', (() => {
  return SURVIVAL.minPerRealSec === 0.4 && VHS_WATCH_MIN / SURVIVAL.minPerRealSec === 75;
})(), '');
check('vhsSkillOf maps tape def ids to skills and null to anything else', (() => {
  return (
    vhsSkillOf('vhs_carpentry') === 'carpentry' &&
    vhsSkillOf('vhs_tailoring') === 'tailoring' &&
    vhsSkillOf('book_carpentry_1') === null &&
    vhsSkillOf('katana') === null &&
    vhsSkillOf('') === null
  );
})(), '');

// --- the 11 tape items -----------------------------------------------------
const vhsDefIds = Object.keys(ITEM_DEFS).filter((id) => id.startsWith('vhs_'));
check('exactly 11 VHS tape defs exist (11 skills x 1 tape)', vhsDefIds.length === 11, vhsDefIds.length);
check('every tape def has kind vhs, weight 0.3, matching vhsSkill, and the right title', (() => {
  for (const skill of VHS_SKILLS) {
    const def = ITEM_DEFS[vhsDefId(skill)];
    if (!def) return false;
    if (def.kind !== 'vhs' || def.weight !== 0.3) return false;
    if (def.vhsSkill !== skill) return false;
    if (def.name !== vhsTitle(skill)) return false;
    if (def.name !== `Băng VHS: ${VHS_TITLES[skill]}`) return false;
  }
  return true;
})(), '');
check('no tapes for the 5 non-learnable skills', (() => {
  for (const skill of ['strength', 'fitness', 'sprinting', 'sneaking', 'lightfooted']) {
    if (ITEM_DEFS[vhsDefId(skill)]) return false;
    if (vhsSkillOf(vhsDefId(skill))) return false;
  }
  return true;
})(), '');
check('worst real tape label fits the 330px inventory column (UI rule)', (() => {
  // itemLabel() for a tape is name + weight + the watched / progress
  // suffix; the longest suffix is "  (Đã xem 100%)". check_ui
  // estimates width as 7.5px/char and requires < 330px.
  const estW = (s) => s.length * 7.5;
  for (const skill of VHS_SKILLS) {
    const label = `${vhsTitle(skill)}  0.3kg  (Đã xem 100%)`;
    if (estW(label) >= 330) return false;
  }
  return true;
})(), `longest: ${vhsTitle('cooking')}  0.3kg  (Đã xem 100%)`);

// --- XP rules: flat once, capped at level 3 --------------------------------
check('vhsXpFor is 100 at levels 0-2 unwatched', (() => {
  const w = freshVhsWatched();
  return [0, 1, 2].every((lv) => vhsXpFor('carpentry', lv, w) === 100);
})(), '');
check('vhsXpFor is 0 at level 3+ (B42 media cap)', (() => {
  const w = freshVhsWatched();
  return [3, 4, 10].every((lv) => vhsXpFor('carpentry', lv, w) === 0);
})(), '');
check('vhsXpFor is 0 when already watched (replays give nothing)', (() => {
  const w = freshVhsWatched();
  markVhsWatched(w, 'cooking');
  return [0, 1, 2].every((lv) => vhsXpFor('cooking', lv, w) === 0);
})(), '');
check('a tape for one skill does not pay another skill', (() => {
  const w = freshVhsWatched();
  markVhsWatched(w, 'cooking');
  return vhsXpFor('carpentry', 0, w) === 100 && vhsXpFor('cooking', 0, w) === 0;
})(), '');
check('fresh run has watched nothing; mark/is are per-skill flags', (() => {
  const w = freshVhsWatched();
  if (VHS_SKILLS.some((s) => isVhsWatched(w, s))) return false;
  markVhsWatched(w, 'fishing');
  return isVhsWatched(w, 'fishing') && !isVhsWatched(w, 'farming') && !isVhsWatched(w, 'cooking');
})(), '');
check('100 XP at level 0 is exactly one level (gainXp: 100 = xpForNext(0))', (() => {
  const s = freshSkills();
  const gained = gainXp(s, 'carpentry', 100);
  return gained === 1 && s.carpentry.level === 1 && s.carpentry.xp === 0;
})(), '');
check('100 XP at level 1 is half a level; at level 2 a third (fading value)', (() => {
  const s1 = freshSkills();
  s1.cooking.level = 1;
  gainXp(s1, 'cooking', 100);
  const s2 = freshSkills();
  s2.cooking.level = 2;
  gainXp(s2, 'cooking', 100);
  return s1.cooking.level === 1 && s1.cooking.xp === 100 && s2.cooking.level === 2 && s2.cooking.xp === 100;
})(), '');

// --- firstUnwatchedVhs: inventory order, skips watched + capped -----------
check('firstUnwatchedVhs returns the first unwatched tape in inventory order', (() => {
  const w = freshVhsWatched();
  const got = firstUnwatchedVhs(['katana', 'vhs_cooking', 'vhs_carpentry'], w);
  return got !== null && got.defId === 'vhs_cooking' && got.skill === 'cooking' && got.title === 'Băng VHS: Dạy nấu ăn';
})(), '');
check('firstUnwatchedVhs skips watched tapes', (() => {
  const w = freshVhsWatched();
  markVhsWatched(w, 'cooking');
  const got = firstUnwatchedVhs(['vhs_cooking', 'vhs_carpentry'], w);
  return got !== null && got.defId === 'vhs_carpentry';
})(), '');
check('firstUnwatchedVhs skips non-tape defs and returns null when none', (() => {
  const w = freshVhsWatched();
  return (
    firstUnwatchedVhs(['katana', 'book_cooking_1'], w) === null &&
    firstUnwatchedVhs([], w) === null &&
    firstUnwatchedVhs(['vhs_cooking'], { ...w, cooking: true }) === null
  );
})(), '');
check('firstUnwatchedVhs usable predicate skips capped skills', (() => {
  const w = freshVhsWatched();
  const usable = (skill) => skill !== 'cooking';
  const got = firstUnwatchedVhs(['vhs_cooking', 'vhs_carpentry'], w, usable);
  return got !== null && got.defId === 'vhs_carpentry';
})(), '');

// --- loot: tapes on shelves/desks, best in schools --------------------------
function tableVhsWeight(table) {
  let vhs = 0;
  let total = 0;
  for (const e of table.entries) {
    total += e.w;
    if (e.id.startsWith('vhs_')) vhs += e.w;
  }
  return { vhs, total };
}
check('shelf table contains all 11 tape ids', (() => {
  const ids = new Set(LOOT_TABLES.shelf.entries.map((e) => e.id));
  return VHS_SKILLS.every((s) => ids.has(vhsDefId(s)));
})(), '');
check('desk table contains all 11 tape ids', (() => {
  const ids = new Set(LOOT_TABLES.desk.entries.map((e) => e.id));
  return VHS_SKILLS.every((s) => ids.has(vhsDefId(s)));
})(), '');
check('SCHOOL_LOOT contains all 11 tape ids', (() => {
  const ids = new Set(SCHOOL_LOOT.entries.map((e) => e.id));
  return VHS_SKILLS.every((s) => ids.has(vhsDefId(s)));
})(), '');
check('a shelf tape (0.8) is rarer than a vol-1 book (1.2) per title', (() => {
  const tw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  const bw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'book_carpentry_1')?.w ?? 0;
  return tw === 0.8 && bw === 1.2 && tw < bw;
})(), '');
check('school tapes (2.0) are weighted higher than shelf tapes (0.8)', (() => {
  const sw = SCHOOL_LOOT.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  return sw === 2.0 && sh === 0.8 && sw > sh;
})(), '');

// --- loot rolls: measured rates match the tables ----------------------------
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
  let rollsWithTapes = 0;
  let tapes = 0;
  for (let i = 0; i < rolls; i++) {
    const got = rollLoot('shelf', rng, undefined, table);
    let had = false;
    for (const it of got) {
      const def = ITEM_DEFS[it.defId];
      if (def?.kind === 'vhs') {
        tapes++;
        had = true;
      }
    }
    if (had) rollsWithTapes++;
  }
  return { rolls, rollsWithTapes, tapes };
}
const shelf = rollStats(LOOT_TABLES.shelf, 4000);
const shelfW = tableVhsWeight(LOOT_TABLES.shelf);
const expectedTapesPerRoll =
  (1 - LOOT_TABLES.shelf.emptyChance) *
  ((LOOT_TABLES.shelf.countMin + LOOT_TABLES.shelf.countMax) / 2) *
  (shelfW.vhs / shelfW.total);
check('shelf rolls yield tapes at the table rate (measured vs expected)', (() => {
  const observed = shelf.tapes / shelf.rolls;
  return Math.abs(observed - expectedTapesPerRoll) < 0.05;
})(), `observed ${(shelf.tapes / shelf.rolls).toFixed(3)} vs expected ${expectedTapesPerRoll.toFixed(3)}`);
check('shelf rolls: tapes are rarer than books per roll', (() => {
  const rng = mulberry32(20261206);
  let tapes = 0;
  let books = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const got = rollLoot('shelf', rng, undefined);
    for (const it of got) {
      if (ITEM_DEFS[it.defId]?.kind === 'vhs') tapes++;
      if (ITEM_DEFS[it.defId]?.kind === 'book') books++;
    }
  }
  return tapes > 0 && books > tapes * 2;
})(), '');
check('shelf rolls: a specific tape is rare (<5% of rolls)', (() => {
  const rng = mulberry32(777);
  let hits = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const got = rollLoot('shelf', rng, undefined);
    if (got.some((it) => it.defId === 'vhs_carpentry')) hits++;
  }
  return hits / N < 0.05;
})(), '');
const school = rollStats(SCHOOL_LOOT, 4000);
check('school rolls yield tapes far more often than shelf rolls', (() => {
  const sRate = school.tapes / school.rolls;
  const shRate = shelf.tapes / shelf.rolls;
  return sRate > shRate * 1.5;
})(), `school ${(school.tapes / school.rolls).toFixed(3)} vs shelf ${(shelf.tapes / shelf.rolls).toFixed(3)} tapes/roll`);

// --- save/load: watched flags + progress round-trip -------------------------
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
        items: [makeItem('katana'), makeItem('vhs_carpentry'), makeItem('vhs_cooking')],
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
    },
  };
}
check('a save WITH vhs validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT vhs still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.vhs;
  return validateSave(old) !== null;
})(), '');
check('a save with a non-boolean watched flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.vhs.watched.carpentry = 'yes';
  return validateSave(bad) === null;
})(), '');
check('a save with progress > 1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.vhs.progress.vhs_carpentry = 1.5;
  return validateSave(bad) === null;
})(), '');
check('a save with vhs of the wrong shape is rejected', (() => {
  const bad = sampleSave();
  bad.run.vhs = 'watched them all';
  return validateSave(bad) === null;
})(), '');
check('write -> read round-trips vhs + tape items in the inventory', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const v = back.run.vhs;
  return (
    v.watched.carpentry === true &&
    v.watched.cooking === false &&
    v.progress.vhs_carpentry === 0.5 &&
    back.run.inventory.items.some((it) => it.defId === 'vhs_carpentry') &&
    back.run.inventory.items.some((it) => it.defId === 'vhs_cooking')
  );
})(), '');
check('save.ts declares the vhs field as optional on RunSave', /vhs\?: \{/.test(saveSrc), '');
check('save.ts validates vhs in validateSave', saveSrc.includes('if (!isVhs(r.vhs)) return null;'), '');

// --- scene wiring (source checks) -------------------------------------------
check('scene: TimedAction has a watchVhs kind with a tape reference', /kind: .*'watchVhs'/.test(scene) && /vhs\?: ItemInstance; \/\/ GĐ45/.test(scene), '');
check('scene: tryWatchTv offers a tape when no show is on', (() => {
  const i = scene.indexOf('private tryWatchTv');
  const body = scene.slice(i, i + 2500);
  return body.includes('firstUnwatchedVhs(') && body.includes("kind: 'watchVhs'") && body.includes('VHS_WATCH_MIN / SURVIVAL.minPerRealSec');
})(), '');
check('scene: a live show still takes priority over a tape', (() => {
  const i = scene.indexOf('private tryWatchTv');
  const body = scene.slice(i, i + 2500);
  // the tape branch lives INSIDE `if (!show) {...}` (which returns
  // early) and the show's startTimed('watch') comes AFTER that
  // block — so a show always wins and tapes only play between shows
  const noShow = body.indexOf('if (!show)');
  const tapeStart = body.indexOf("kind: 'watchVhs'");
  const showStart = body.indexOf("kind: 'watch'");
  return noShow > 0 && tapeStart > noShow && showStart > tapeStart;
})(), '');
check('scene: TV pill offers the tape by title when no show is on', (() => {
  const i = scene.indexOf("f.kind === 'tv'");
  const body = scene.slice(i, i + 1200);
  return body.includes('firstUnwatchedVhs(') && body.includes('`Xem ${tape.title}`');
})(), '');
check('scene: watching needs a powered building (same gate as live shows)', (() => {
  const i = scene.indexOf('private tryWatchTv');
  const body = scene.slice(i, i + 600);
  return body.includes('if (!this.isBuildingPowered(bIdx))');
})(), '');
check('scene: cancelling a tape watch keeps the minutes watched (fraction into vhsProgress)', (() => {
  const i = scene.indexOf('private cancelTimed');
  const body = scene.slice(i, i + 1400);
  return body.includes("this.timed.kind === 'watchVhs'") && body.includes('this.vhsProgress[this.timed.vhs.defId] = frac');
})(), '');
check('scene: completing a tape watch marks it watched and grants XP', (() => {
  const i = scene.indexOf("a.kind === 'watchVhs'");
  const body = scene.slice(i, i + 1800);
  return (
    body.includes('markVhsWatched(this.vhsWatched, skill)') &&
    body.includes('vhsXpFor(skill, lv, this.vhsWatched)') &&
    body.includes('this.gainSkillXp(skill, xp)') &&
    body.includes('delete this.vhsProgress[tape.defId]')
  );
})(), '');
check('scene: completing a tape watch requires the tape to still be in the inventory', (() => {
  const i = scene.indexOf("a.kind === 'watchVhs'");
  const body = scene.slice(i, i + 800);
  return body.includes('!this.inventory.items.includes(tape)');
})(), '');
check('scene: completing a tape watch routes XP through gainSkillXp (book multiplier applies, Zomboid B42)', (() => {
  const i = scene.indexOf("a.kind === 'watchVhs'");
  const body = scene.slice(i, i + 1800);
  return body.includes('this.gainSkillXp(skill, xp)') && !body.includes('gainXp(this.character.skills');
})(), '');
check('scene: using a tape from the inventory points at the TV', scene.includes('Băng VHS xem trên ti vi'), '');
check('scene: item labels show watched status for tapes', (() => {
  const i = scene.indexOf('private itemLabel');
  const body = scene.slice(i, i + 5600); // GĐ57: the car-battery charge label widened itemLabel; GĐ69: gun-condition + kit labels widened it again; GĐ70: rod-condition label widened it once more; GĐ71: extinguisher label widened it again
  return body.includes('(Đã xem)') && body.includes('this.vhsProgress[inst.defId]');
})(), '');
check('scene: create() resets vhsWatched + vhsProgress for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.vhsWatched = freshVhsWatched();') && body.includes('this.vhsProgress = {};');
})(), '');
check('scene: collectSaveData persists vhs (watched + progress)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 4200);
  return body.includes('watched: { ...this.vhsWatched }') && body.includes('progress: { ...this.vhsProgress }');
})(), '');
check('scene: applySaveData restores vhs, keeping only true flags and clamping progress to 0..1', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 7000);
  return (
    body.includes('this.vhsWatched = freshVhsWatched();') &&
    body.includes('if (v === true) this.vhsWatched[skill as SkillId] = true;') &&
    body.includes('Math.min(1, frac)')
  );
})(), '');
check('scene: zone transfer carries vhsWatched to the next zone', scene.includes('vhsWatched: { ...this.vhsWatched }') && scene.includes('this.vhsWatched = { ...tr.vhsWatched };'), '');

console.log(`\n${fail === 0 ? 'ALL VHS CHECKS PASSED' : `${fail} VHS CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
