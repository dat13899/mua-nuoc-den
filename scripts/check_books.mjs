import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ13 skill-books self-check (node, no browser): bundles src/books.ts,
// src/items.ts, src/skills.ts and src/save.ts with esbuild and asserts
// the Zomboid book rules — 5 volumes per learnable skill, x3 XP only
// while the level fits the volume's range, reading time + interrupt /
// resume, loot rarity (shelf / desk / school), and save/load of the
// read flags + reading progress — plus the scene wiring (source checks).
// Run: node scripts/check_books.mjs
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

const out = __checkJoin(__checkTmpdir(), 'books-bundle.mjs');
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
  // books.ts
  BOOK_SKILLS,
  BOOK_VOLUME_NAMES,
  BOOK_XP_MULTIPLIER,
  bookDefId,
  bookVolumeRange,
  bookVolumeForLevel,
  bookReadMinutes,
  freshBooksRead,
  isBookRead,
  markBookRead,
  activeBookVolume,
  bookXpMultiplier,
  bookTitle,
  // items.ts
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

// --- the 5-volume model ------------------------------------------------------
check('BOOK_XP_MULTIPLIER is 3 (Zomboid)', BOOK_XP_MULTIPLIER === 3, BOOK_XP_MULTIPLIER);
check(
  'BOOK_SKILLS is exactly the 11 learnable skills (no Strength/Fitness/Sprinting/Sneaking/Lightfooted; GĐ15 adds Electrical/Metalworking/Tailoring)',
  JSON.stringify(BOOK_SKILLS) ===
    JSON.stringify(['carpentry', 'cooking', 'firstAid', 'farming', 'fishing', 'mechanics', 'aiming', 'reloading', 'electrical', 'metalworking', 'tailoring']),
  BOOK_SKILLS.join(','),
);
check(
  'volume names are the 5 Zomboid volumes in Vietnamese',
  JSON.stringify(BOOK_VOLUME_NAMES) === JSON.stringify(['Sơ cấp', 'Trung cấp', 'Cao cấp', 'Chuyên gia', 'Bậc thầy']),
  BOOK_VOLUME_NAMES.join(','),
);
check('volume ranges are [1,2] [3,4] [5,6] [7,8] [9,10]', (() => {
  const want = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]];
  return want.every(([lo, hi], i) => {
    const [a, b] = bookVolumeRange(i + 1);
    return a === lo && b === hi;
  });
})(), '');
check('bookVolumeForLevel maps level -> working-toward volume (0->1, 1->1, 2->2, 3->2, 4->3, 8->5, 9->5, 10->null)', (() => {
  const want = [[0, 1], [1, 1], [2, 2], [3, 2], [4, 3], [5, 3], [6, 4], [7, 4], [8, 5], [9, 5], [10, null]];
  return want.every(([lv, v]) => bookVolumeForLevel(lv) === v);
})(), '');
check('reading time is 20/25/30/35/40 game-minutes by volume', (() => {
  const want = [20, 25, 30, 35, 40];
  return want.every((m, i) => bookReadMinutes(i + 1) === m);
})(), '');
check('reading time converts to real seconds via minPerRealSec (vol 1 = 50s, vol 5 = 100s)', (() => {
  return SURVIVAL.minPerRealSec === 0.4 && bookReadMinutes(1) / SURVIVAL.minPerRealSec === 50 && bookReadMinutes(5) / SURVIVAL.minPerRealSec === 100;
})(), '');

// --- the 55 book items -------------------------------------------------------
const bookDefIds = Object.keys(ITEM_DEFS).filter((id) => id.startsWith('book_'));
check('exactly 55 skill-book defs exist (11 skills x 5 volumes)', bookDefIds.length === 55, bookDefIds.length);
check('every book def has kind book, weight 0.4, matching bookSkill/bookVolume, and the right title', (() => {
  for (const skill of BOOK_SKILLS) {
    for (let v = 1; v <= 5; v++) {
      const def = ITEM_DEFS[bookDefId(skill, v)];
      if (!def) return false;
      if (def.kind !== 'book' || def.weight !== 0.4) return false;
      if (def.bookSkill !== skill || def.bookVolume !== v) return false;
      if (def.name !== bookTitle(skill, v)) return false;
      if (def.name !== `Sách ${SKILL_NAME[skill]} ${2 * v - 1}–${2 * v}`) return false;
    }
  }
  return true;
})(), '');
check('GĐ15: titles for the 3 new skills show the range (Sách Điện 1–2, Sách Kim khí 9–10, Sách May vá 5–6)', (() => {
  return (
    bookTitle('electrical', 1) === 'Sách Điện 1–2' &&
    bookTitle('metalworking', 5) === 'Sách Kim khí 9–10' &&
    bookTitle('tailoring', 3) === 'Sách May vá 5–6' &&
    ITEM_DEFS[bookDefId('tailoring', 3)]?.name === 'Sách May vá 5–6' &&
    ITEM_DEFS[bookDefId('electrical', 5)]?.bookSkill === 'electrical' &&
    ITEM_DEFS[bookDefId('metalworking', 1)]?.bookVolume === 1
  );
})(), '');
check('no books for the 5 non-learnable skills', (() => {
  for (const skill of ['strength', 'fitness', 'sprinting', 'sneaking', 'lightfooted']) {
    for (let v = 1; v <= 5; v++) if (ITEM_DEFS[bookDefId(skill, v)]) return false;
  }
  return true;
})(), '');
check('worst real book label fits the 330px inventory column (UI rule)', (() => {
  // itemLabel() for a book is name + weight + the read-progress
  // suffix; the longest suffix is "  (Đã đọc 100%)". check_ui
  // estimates width as 7.5px/char and requires < 330px — the old
  // volume-name titles ("Sách Nông nghiệp — Chuyên gia", 30 chars)
  // failed this, which is why titles show the level range.
  const estW = (s) => s.length * 7.5;
  for (const skill of BOOK_SKILLS) {
    for (let v = 1; v <= 5; v++) {
      const label = `${bookTitle(skill, v)}  0.4kg  (Đã đọc 100%)`;
      if (estW(label) >= 330) return false;
    }
  }
  return true;
})(), `longest: ${bookTitle('farming', 5)}  0.4kg  (Đã đọc 100%)`);
check("the generic 'book' item is still a plain misc book (untouched)", ITEM_DEFS.book?.kind === 'misc' && ITEM_DEFS.book?.name === 'Sách', ITEM_DEFS.book?.kind);

// --- the x3 multiplier: only in range ---------------------------------------
check('multiplier is 1 with nothing read (all levels)', (() => {
  const read = freshBooksRead();
  return [0, 1, 5, 9, 10].every((lv) => bookXpMultiplier(read, 'carpentry', lv) === 1);
})(), '');
check('vol 1 read: x3 at levels 0-1, x1 at level 2+', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'carpentry', 1);
  return bookXpMultiplier(read, 'carpentry', 0) === 3 && bookXpMultiplier(read, 'carpentry', 1) === 3 && bookXpMultiplier(read, 'carpentry', 2) === 1;
})(), '');
check('vol 2 read: x1 below, x3 at levels 2-3, x1 at level 4+', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'carpentry', 2);
  return (
    bookXpMultiplier(read, 'carpentry', 1) === 1 &&
    bookXpMultiplier(read, 'carpentry', 2) === 3 &&
    bookXpMultiplier(read, 'carpentry', 3) === 3 &&
    bookXpMultiplier(read, 'carpentry', 4) === 1
  );
})(), '');
check('vol 5 read: x3 at levels 8-9, x1 at level 10 (cap)', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'carpentry', 5);
  return bookXpMultiplier(read, 'carpentry', 8) === 3 && bookXpMultiplier(read, 'carpentry', 9) === 3 && bookXpMultiplier(read, 'carpentry', 10) === 1;
})(), '');
check('read-ahead gives nothing yet (vol 5 read at level 0 -> x1)', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'carpentry', 5);
  return bookXpMultiplier(read, 'carpentry', 0) === 1;
})(), '');
check('a book for one skill does not boost another skill', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'cooking', 1);
  return bookXpMultiplier(read, 'carpentry', 0) === 1 && bookXpMultiplier(read, 'cooking', 0) === 3;
})(), '');
check('GĐ15: vol 1 of a new skill boosts x3 at levels 0-1, x1 at 2+ (Electrical)', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'electrical', 1);
  return bookXpMultiplier(read, 'electrical', 0) === 3 && bookXpMultiplier(read, 'electrical', 1) === 3 && bookXpMultiplier(read, 'electrical', 2) === 1;
})(), '');
check('GĐ15: a fresh run has read none of the 3 new skills\' volumes (old saves load as unread)', (() => {
  const read = freshBooksRead();
  return ['electrical', 'metalworking', 'tailoring'].every((s) => [1, 2, 3, 4, 5].every((v) => !isBookRead(read, s, v)));
})(), '');
check('all 5 volumes read: x3 at every level 0-9, x1 at 10', (() => {
  const read = freshBooksRead();
  for (let v = 1; v <= 5; v++) markBookRead(read, 'farming', v);
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].every((lv) => bookXpMultiplier(read, 'farming', lv) === 3) && bookXpMultiplier(read, 'farming', 10) === 1;
})(), '');
check('read flags are independent per volume (vol 2 does not mark vol 1)', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'fishing', 2);
  return isBookRead(read, 'fishing', 2) && !isBookRead(read, 'fishing', 1) && !isBookRead(read, 'fishing', 3);
})(), '');
check('activeBookVolume returns the boosting volume or null', (() => {
  const read = freshBooksRead();
  markBookRead(read, 'mechanics', 3);
  return activeBookVolume(read, 'mechanics', 4) === 3 && activeBookVolume(read, 'mechanics', 5) === 3 && activeBookVolume(read, 'mechanics', 3) === null && activeBookVolume(read, 'mechanics', 6) === null;
})(), '');
check('gainXp itself is untouched (x3 comes from the caller passing xpMult)', (() => {
  const s = freshSkills();
  const gained = gainXp(s, 'carpentry', 30, 3);
  return gained === 0 && s.carpentry.xp === 90;
})(), '');

// --- loot: books on shelves/desks, rarer at higher volumes -----------------
function tableBookWeight(table) {
  let book = 0;
  let total = 0;
  for (const e of table.entries) {
    total += e.w;
    if (e.id.startsWith('book_')) book += e.w;
  }
  return { book, total };
}
check('shelf table contains all 55 book ids', (() => {
  const ids = new Set(LOOT_TABLES.shelf.entries.map((e) => e.id));
  return BOOK_SKILLS.every((s) => [1, 2, 3, 4, 5].every((v) => ids.has(bookDefId(s, v))));
})(), '');
check('desk table contains all 55 book ids', (() => {
  const ids = new Set(LOOT_TABLES.desk.entries.map((e) => e.id));
  return BOOK_SKILLS.every((s) => [1, 2, 3, 4, 5].every((v) => ids.has(bookDefId(s, v))));
})(), '');
check('book weights strictly decrease with volume on the shelf (rarer higher volumes)', (() => {
  const w = (v) => LOOT_TABLES.shelf.entries.find((e) => e.id === bookDefId('carpentry', v))?.w ?? 0;
  return w(1) > w(2) && w(2) > w(3) && w(3) > w(4) && w(4) > w(5) && w(5) > 0;
})(), '');
check('SCHOOL_LOOT exists and weights every book volume higher than the shelf does', (() => {
  if (!SCHOOL_LOOT) return false;
  for (let v = 1; v <= 5; v++) {
    const sw = SCHOOL_LOOT.entries.find((e) => e.id === bookDefId('carpentry', v))?.w ?? 0;
    const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === bookDefId('carpentry', v))?.w ?? 0;
    if (!(sw > sh)) return false;
  }
  return true;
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
function rollStats(table, rolls, override) {
  const rng = mulberry32(20261206);
  let rollsWithBooks = 0;
  let books = 0;
  const byVol = [0, 0, 0, 0, 0];
  for (let i = 0; i < rolls; i++) {
    const got = rollLoot('shelf', rng, undefined, override ?? table);
    let had = false;
    for (const it of got) {
      const def = ITEM_DEFS[it.defId];
      if (def?.kind === 'book') {
        books++;
        had = true;
        byVol[(def.bookVolume ?? 1) - 1]++;
      }
    }
    if (had) rollsWithBooks++;
  }
  return { rolls, rollsWithBooks, books, byVol };
}
const shelf = rollStats(LOOT_TABLES.shelf, 4000);
const shelfW = tableBookWeight(LOOT_TABLES.shelf);
// Books per roll is the exact metric (each book pick is exactly one
// instance; other entries roll 1..6 instances per pick, so a per-item
// rate would understate the book chance). Expected = P(not empty) x
// E[count] x book-weight share.
const expectedBooksPerRoll =
  (1 - LOOT_TABLES.shelf.emptyChance) *
  ((LOOT_TABLES.shelf.countMin + LOOT_TABLES.shelf.countMax) / 2) *
  (shelfW.book / shelfW.total);
check('shelf rolls yield books at the table rate (measured vs expected)', (() => {
  const observed = shelf.books / shelf.rolls;
  return Math.abs(observed - expectedBooksPerRoll) < 0.05;
})(), `observed ${(shelf.books / shelf.rolls).toFixed(3)} vs expected ${expectedBooksPerRoll.toFixed(3)}`);
check('shelf rolls: vol 1 books far outnumber vol 5 books (rarity ordering)', shelf.byVol[0] > shelf.byVol[4] * 3, shelf.byVol.join(','));
check('shelf rolls: a specific vol-1 title is rare (<5% of rolls)', (() => {
  const rng = mulberry32(777);
  let hits = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const got = rollLoot('shelf', rng, undefined);
    if (got.some((it) => it.defId === 'book_carpentry_1')) hits++;
  }
  return hits / N < 0.05;
})(), '');
const school = rollStats(SCHOOL_LOOT, 4000, SCHOOL_LOOT);
check('school rolls yield books far more often than shelf rolls', (() => {
  const sRate = school.books / school.rolls;
  const shRate = shelf.books / shelf.rolls;
  return sRate > shRate * 1.5;
})(), `school ${(school.books / school.rolls).toFixed(3)} vs shelf ${(shelf.books / shelf.rolls).toFixed(3)} books/roll`);

// --- save/load: read flags + progress round-trip ----------------------------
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
        items: [makeItem('katana'), makeItem('book_carpentry_1'), makeItem('book_cooking_2')],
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
    },
  };
}
check('a save WITH books validates', validateSave(sampleSave()) !== null, '');
check('a save with the 3 new skills in books.read validates (validator does not whitelist skills)', (() => {
  const s = sampleSave();
  s.run.books.read.electrical = 31;
  s.run.books.read.metalworking = 1;
  s.run.books.read.tailoring = 2;
  s.run.books.progress.book_electrical_1 = 0.25;
  return validateSave(s) !== null;
})(), '');
check('a save WITHOUT books still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.books;
  return validateSave(old) !== null;
})(), '');
check('a save with a bitmask > 31 is rejected', (() => {
  const bad = sampleSave();
  bad.run.books.read.carpentry = 32;
  return validateSave(bad) === null;
})(), '');
check('a save with progress > 1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.books.progress.book_carpentry_2 = 1.5;
  return validateSave(bad) === null;
})(), '');
check('a save with a non-numeric read flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.books.read.carpentry = 'x';
  return validateSave(bad) === null;
})(), '');
check('a save with books of the wrong shape is rejected', (() => {
  const bad = sampleSave();
  bad.run.books = 'read them all';
  return validateSave(bad) === null;
})(), '');
check('write -> read round-trips books + book items in the inventory', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const b = back.run.books;
  return (
    b.read.carpentry === 1 &&
    b.read.cooking === 2 &&
    b.progress.book_carpentry_2 === 0.5 &&
    back.run.inventory.items.some((it) => it.defId === 'book_carpentry_1') &&
    back.run.inventory.items.some((it) => it.defId === 'book_cooking_2')
  );
})(), '');
check('save.ts declares the books field as optional on RunSave', /books\?: \{/.test(saveSrc), '');

// --- scene wiring (source checks) -------------------------------------------
check('scene: gainSkillXp multiplies XP by the book multiplier at the pre-gain level', (() => {
  const i = scene.indexOf('private gainSkillXp');
  const body = scene.slice(i, i + 900);
  return body.includes('bookXpMultiplier(this.booksRead, id, lv)') && body.includes('this.character.effects.xpMult * bookMult');
})(), '');
check('scene: TimedAction has a read kind with a book reference', /kind: .*'read'/.test(scene) && /book\?: ItemInstance; \/\/ GĐ13/.test(scene), '');
check('scene: useItem starts a read timed action for books (before the unusable else)', (() => {
  const use = scene.indexOf("def.kind === 'book'");
  const nope = scene.indexOf('không dùng trực tiếp được');
  return use > 0 && nope > 0 && use < nope;
})(), '');
check('scene: reading refuses an already-read volume', scene.includes('Đã đọc quyển này rồi'), '');
check('scene: reading refuses a volume the player outgrew', scene.includes('Đã vượt cấp của'), '');
check('scene: reading time is bookReadMinutes / minPerRealSec, resumed from saved progress', scene.includes('bookReadMinutes(volume) / SURVIVAL.minPerRealSec') && scene.includes('this.readProgress[inst.defId]'), '');
check('scene: cancelling a read keeps the pages read (fraction into readProgress)', (() => {
  const i = scene.indexOf('private cancelTimed');
  const body = scene.slice(i, i + 1200);
  return body.includes("this.timed.kind === 'read'") && body.includes('this.readProgress[this.timed.book.defId] = frac');
})(), '');
check('scene: completing a read marks the volume read and clears progress', (() => {
  const i = scene.indexOf("a.kind === 'read'");
  const body = scene.slice(i, i + 1500);
  return body.includes('markBookRead(this.booksRead, skill, volume)') && body.includes('delete this.readProgress[book.defId]');
})(), '');
check('scene: completing a read requires the book to still be in the inventory', (() => {
  const i = scene.indexOf("a.kind === 'read'");
  const body = scene.slice(i, i + 800);
  return body.includes('!this.inventory.items.includes(book)');
})(), '');
check('scene: lootFor uses SCHOOL_LOOT for shelf/desk inside a school building', (() => {
  const i = scene.indexOf('private lootFor');
  const body = scene.slice(i, i + 1200);
  return body.includes("this.map.buildings[bIdx]?.cat === 'school'") && body.includes('SCHOOL_LOOT');
})(), '');
check('scene: inventory shows a Đọc [U] button for books', scene.includes("mkBtn(bx, 'Đọc [U]'"), '');
check('scene: item labels show read status for books', (() => {
  const i = scene.indexOf('private itemLabel');
  const body = scene.slice(i, i + 5600); // GĐ69: the gun-condition + kit labels widened itemLabel; GĐ71: the extinguisher label widened it again
  return body.includes('(Đã đọc)') && body.includes('Math.round(done * 100)');
})(), '');
check('scene: skills panel shows the x3 marker for boosted skills', scene.includes('activeBookVolume(this.booksRead, id, st.level)') && scene.includes("'×3 sách'"), '');
check('scene: skills footer mentions the book x3', scene.includes('Đọc sách đúng cấp cho ×3 kinh nghiệm'), '');
check('scene: create() resets booksRead + readProgress for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.booksRead = freshBooksRead();') && body.includes('this.readProgress = {};');
})(), '');
check('scene: collectSaveData persists books (read + progress)', (() => {
  const i = scene.indexOf('private collectSaveData');
  // GĐ14: generators + sensors + campfires pushed the books block past
  // 3000 chars from the method start (it sits at ~3060 now).
  const body = scene.slice(i, i + 4000);
  return body.includes('read: { ...this.booksRead }') && body.includes('progress: { ...this.readProgress }');
})(), '');
check('scene: applySaveData restores books, clamping bitmasks to 5 bits and progress to 0..1', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 6000);
  return body.includes('this.booksRead = freshBooksRead();') && body.includes('Math.min(31, Math.floor(bits))') && body.includes('Math.min(1, frac)');
})(), '');

console.log(`\n${fail === 0 ? 'ALL BOOK CHECKS PASSED' : `${fail} BOOK CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
