// GĐ70 fishing self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (rod + 1 worm per cast,
// 3 fish with static weights, dawn/dusk +20%, +3%/level, Outdoorsman
// +10%, 12 XP per catch / 2 per empty cast — and NO rod wear, NO
// level gating, NO hour/season effect on species), the new model
// (rod -5 condition per caught fish, breaks at 0; Cá diếc joins as
// the 4th fish; species gated by Fishing level via the B42 weight
// cap; size small/medium/big by level with XP 12/18/24; catfish
// bite at night, carp at midday; winter x0.8 bite chance), the scene
// wiring (month passed to rollCatch, rod worn + removed on break,
// "Câu cá (hết giun)" pill label, rod % in the bag label), and the
// save round-trip (rod condition rides the instance; old saves have
// rods at 100).
// Run: node scripts/check_fishing.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'fishing-bundle.mjs');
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
  ITEM_DEFS, Inventory, makeItem, rollLoot, LOOT_TABLES, mulberry32,
  serializeInventory, deserializeInventory,
  FISH, availableFish, fishChance, rollCatch,
  ROD_WEAR_PER_CATCH, wearRod, levelCapKg, sizeOdds, rollFishSize,
  FISHING_XP_BY_SIZE, sizeAdjective, speciesHourFactor,
  isWinterMonth, seasonBiteMult,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const fishingSrc = readFileSync('src/fishing.ts', 'utf8');

// --- audit: the species table ----------------------------------------------
check('FISH: 4 species — diếc joins (w 0.35, hunger 10, L0, max 1.0kg)',
  FISH.length === 4 &&
  FISH.some((f) => f.id === 'fish_dace' && f.w === 0.35 && f.hunger === 10 && f.minLevel === 0 && f.maxKg === 1.0), JSON.stringify(FISH.map((f) => f.id)));
check('FISH: roach L0/1.4kg, carp L2/1.9kg, catfish L4/2.3kg (B42 level gates — each max equals the cap of its unlock level)',
  FISH.find((f) => f.id === 'fish_roach').minLevel === 0 &&
  FISH.find((f) => f.id === 'fish_roach').maxKg === 1.4 &&
  FISH.find((f) => f.id === 'fish_carp').minLevel === 2 &&
  FISH.find((f) => f.id === 'fish_carp').maxKg === 1.9 &&
  FISH.find((f) => f.id === 'fish_catfish').minLevel === 4 &&
  FISH.find((f) => f.id === 'fish_catfish').maxKg === 2.3, '');
check('availableFish: L0 roach+dace only, L2 adds carp, L4 adds catfish',
  availableFish(0).map((f) => f.id).join() === 'fish_dace,fish_roach' &&
  availableFish(2).map((f) => f.id).join() === 'fish_dace,fish_roach,fish_carp' &&
  availableFish(4).length === 4 &&
  availableFish(10).length === 4, availableFish(0).map((f) => f.id).join());
check('levelCapKg: B42 cap table (L0 1.4, L2 1.9, L4 2.3, L5 2.8, L6 4.5, L7 9, L8 27, L10 45)',
  levelCapKg(0) === 1.4 && levelCapKg(2) === 1.9 && levelCapKg(4) === 2.3 &&
  levelCapKg(5) === 2.8 && levelCapKg(6) === 4.5 && levelCapKg(7) === 9 &&
  levelCapKg(8) === 27 && levelCapKg(10) === 45, levelCapKg(4));

// --- size odds by level ------------------------------------------------------
check('sizeOdds: L0 95/5/0, L4 60/30/10, L10 10/40/50 (B42 table)',
  sizeOdds(0).join() === '0.95,0.05,0' &&
  sizeOdds(4).join() === '0.6,0.3,0.1' &&
  sizeOdds(10).join() === '0.1,0.4,0.5', sizeOdds(10).join());
check('rollFishSize: level 0 never rolls big over 2000 seeded rolls',
  (() => {
    const rng = mulberry32(31);
    for (let i = 0; i < 2000; i++) if (rollFishSize(rng, 0) === 'big') return false;
    return true;
  })(), '');
check('rollFishSize: level 10 rolls big ~50% over 2000 seeded rolls',
  (() => {
    const rng = mulberry32(32);
    let big = 0;
    for (let i = 0; i < 2000; i++) if (rollFishSize(rng, 10) === 'big') big++;
    return big > 900 && big < 1100;
  })(), '');
check('FISHING_XP_BY_SIZE: small 12 (old flat rate), medium 18, big 24',
  FISHING_XP_BY_SIZE.small === 12 && FISHING_XP_BY_SIZE.medium === 18 &&
  FISHING_XP_BY_SIZE.big === 24, JSON.stringify(FISHING_XP_BY_SIZE));
check('sizeAdjective: nhỏ / (none) / lớn',
  sizeAdjective('small') === 'nhỏ' && sizeAdjective('medium') === '' &&
  sizeAdjective('big') === 'lớn', '');

// --- hour factors ------------------------------------------------------------
check('speciesHourFactor: catfish x2 at night/dawn/dusk (22/06/18), x0.5 at midday (12)',
  speciesHourFactor('fish_catfish', 22) === 2 && speciesHourFactor('fish_catfish', 6) === 2 &&
  speciesHourFactor('fish_catfish', 18) === 2 && speciesHourFactor('fish_catfish', 12) === 0.5, '');
check('speciesHourFactor: carp x1.5 at midday (12), x1 at dawn (06); roach x1 always',
  speciesHourFactor('fish_carp', 12) === 1.5 && speciesHourFactor('fish_carp', 6) === 1 &&
  speciesHourFactor('fish_roach', 12) === 1 && speciesHourFactor('fish_roach', 22) === 1, '');
check('rollCatch: catfish share at night beats midday at Fishing 10 (seeded)',
  (() => {
    const count = (hour) => {
      const rng = mulberry32(41);
      let cat = 0;
      let total = 0;
      for (let i = 0; i < 5000; i++) {
        const c = rollCatch(rng, hour, 10, 0, 7);
        if (c) {
          total++;
          if (c.id === 'fish_catfish') cat++;
        }
      }
      return total ? cat / total : 0;
    };
    const night = count(22);
    const midday = count(12);
    return night > 0.15 && night > midday * 2;
  })(), '');
check('rollCatch: carp share at midday beats night at Fishing 10 (seeded)',
  (() => {
    const count = (hour) => {
      const rng = mulberry32(42);
      let carp = 0;
      let total = 0;
      for (let i = 0; i < 5000; i++) {
        const c = rollCatch(rng, hour, 10, 0, 7);
        if (c) {
          total++;
          if (c.id === 'fish_carp') carp++;
        }
      }
      return total ? carp / total : 0;
    };
    return count(12) > count(22) * 1.3;
  })(), '');

// --- season ------------------------------------------------------------------
check('isWinterMonth: Dec/Jan/Feb only; seasonBiteMult 0.8 in winter, 1 otherwise',
  isWinterMonth(12) && isWinterMonth(1) && isWinterMonth(2) &&
  !isWinterMonth(7) && !isWinterMonth(11) &&
  seasonBiteMult(1) === 0.8 && seasonBiteMult(7) === 1, '');
check('fishChance: winter month multiplies x0.8 (0.35 -> 0.28 midday, L0)',
  approx(fishChance(12, 0, 0, 1), 0.28) && approx(fishChance(12, 0, 0, 7), 0.35) &&
  approx(fishChance(12, 0, 0), 0.35), fishChance(12, 0, 0, 1));
check('rollCatch: ~28% caught on a winter midday over 2000 seeded casts',
  (() => {
    const rng = mulberry32(43);
    let caught = 0;
    for (let i = 0; i < 2000; i++) if (rollCatch(rng, 12, 0, 0, 1)) caught++;
    return caught > 480 && caught < 640;
  })(), '');

// --- rod wear ------------------------------------------------------------------
check('ROD_WEAR_PER_CATCH is 5 (20 catches per rod)',
  ROD_WEAR_PER_CATCH === 5, ROD_WEAR_PER_CATCH);
check('wearRod: 100 -> 95 not broken; 5 -> 0 broken; 3 -> 0 broken',
  wearRod(100).condition === 95 && !wearRod(100).broken &&
  wearRod(5).condition === 0 && wearRod(5).broken &&
  wearRod(3).condition === 0 && wearRod(3).broken, JSON.stringify(wearRod(5)));
check('wearRod: 20 catches break a fresh rod, 19 do not',
  (() => {
    let c = 100;
    let broken = false;
    for (let i = 0; i < 19; i++) ({ condition: c, broken } = wearRod(c));
    if (broken) return false;
    ({ broken } = wearRod(c));
    return broken;
  })(), '');

// --- items / loot / save ---------------------------------------------------------
check('fish_dace def: Cá diếc, food, 0.3kg, hunger 10, spoils in a day',
  ITEM_DEFS.fish_dace && ITEM_DEFS.fish_dace.name === 'Cá diếc' &&
  ITEM_DEFS.fish_dace.kind === 'food' && ITEM_DEFS.fish_dace.weight === 0.3 &&
  ITEM_DEFS.fish_dace.hunger === 10 && ITEM_DEFS.fish_dace.shelfLifeMin === 1440, JSON.stringify(ITEM_DEFS.fish_dace));
check('rod loot: a rod turns up on shelves (w 0.5) — the replacement for a snapped rod',
  (() => {
    const rng = mulberry32(51);
    for (let i = 0; i < 400; i++) {
      if (rollLoot('shelf', rng, 0).some((it) => it.defId === 'fishing_rod')) return true;
    }
    return false;
  })(), '');
check('rod save round-trip: condition 65 survives serialize/deserialize',
  (() => {
    const inv = new Inventory();
    const rod = makeItem('fishing_rod');
    rod.condition = 65;
    inv.add(rod);
    const back = deserializeInventory(serializeInventory(inv, null));
    const found = back.inventory.items.find((it) => it.defId === 'fishing_rod');
    return found && found.condition === 65;
  })(), '');
check('old save: a fresh rod is condition 100 (makeItem default)',
  makeItem('fishing_rod').condition === 100, makeItem('fishing_rod').condition);

// --- scene wiring (source asserts) ----------------------------------------------
check('scene: fish completion passes the month to rollCatch (winter rule)',
  scene.includes('const month = dateOfDay(day).month;') &&
  /rollCatch\(\s*Math\.random,\s*hour,\s*skillLevel\(this\.character\.skills, 'fishing'\),\s*this\.character\.effects\.fishingBonus,\s*month,?\s*\)/.test(scene), '');
check('scene: catch wears the rod and removes it on break ("Cần câu đã gãy!")',
  scene.includes('const worn = wearRod(rod.condition);') &&
  scene.includes('this.inventory.removeItem(rod);') &&
  scene.includes('Cần câu đã gãy!'), '');
check('scene: rod wear happens only on a catch (after the empty-cast early return)',
  scene.indexOf('wearRod(rod.condition)') > scene.indexOf("if (!caught) {"), '');
check('scene: XP scales by size (FISHING_XP_BY_SIZE), notice carries the size adjective',
  scene.includes("this.gainSkillXp('fishing', FISHING_XP_BY_SIZE[caught.size]);") &&
  scene.includes('const adj = sizeAdjective(caught.size);') &&
  scene.includes('Câu được: ${caughtName}!'), '');
check('scene: pill says "Câu cá (hết giun)" with a rod but no bait; tryFish still refuses without worms',
  scene.includes("'Câu cá (hết giun)'") &&
  scene.includes("this.showNotice('Cần giun làm mồi (đào bằng xẻng tay [V] trên cỏ)');"), '');
check('scene: bag label shows a worn rod condition % (like a worn gun)',
  scene.includes("if (inst.defId === 'fishing_rod' && inst.condition < 100) {"), '');
check('fishing.ts documents the B42 differences (line wear abstracted, winter/season basis)',
  fishingSrc.includes('B42 wears the LINE') && fishingSrc.includes('pindrop B42.22.2') &&
  fishingSrc.includes('winter (Nov–Feb)'), '');

console.log(fail === 0 ? `\nFISHING CHECK ALL OK (${total} asserts)` : `\nFISHING CHECK FAILED (${fail} failures / ${total})`);
process.exit(fail === 0 ? 0 : 1);
