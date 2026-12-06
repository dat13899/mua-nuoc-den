// GĐ69 gun-cleaning self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (wear per shot pistol
// 0.4 / shotgun 0.6 / rifle 0.3, jamChance 0 at >= 50 rising to 20%
// at 0, broken at 0 — and NOTHING could restore condition before
// GĐ69), the kit model (10 cleans, +20 per clean capped at 100, jam
// falls because jamChance is a function of condition), the loot
// (police w 2, shelf / desk / counter w 0.2, trunk w 0.4), the scene
// wiring (cleanGun timed action spent only on completion, "Lau súng"
// bag button, U on the kit cleans the equipped gun, R chain untouched
// — cleaning is maintenance, not combat), and the save round-trip
// (uses ride on the instance; old saves have no kits).
// Run: node scripts/check_gunclean.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'gunclean-bundle.mjs');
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
  ITEM_DEFS, Inventory, makeItem, rollLoot, LOOT_TABLES, POLICE_LOOT, mulberry32,
  serializeInventory, deserializeInventory,
  isGunInst, jamChance, stimulusForTimedKind,
  GUNCLEAN_KIT_ID, GUNCLEAN_USES_PER_KIT, GUNCLEAN_RESTORE_PER_CLEAN, GUNCLEAN_TIME_SEC,
  kitUsesLeft, findCleaningKit, canCleanGun, cleanGun,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const guncleanSrc = readFileSync('src/gunclean.ts', 'utf8');

const makeGun = (defId, condition) => {
  const g = makeItem(defId);
  g.condition = condition;
  return g;
};
const makeKit = (uses) => {
  const k = makeItem(GUNCLEAN_KIT_ID);
  if (uses !== undefined) k.uses = uses;
  return k;
};

// --- audit: the wear + jam model GĐ11 built -------------------------------
check('audit: wear per shot — pistol 0.4 / shotgun 0.6 / rifle 0.3',
  ITEM_DEFS.pistol_9mm.wearPerShot === 0.4 && ITEM_DEFS.shotgun_12g.wearPerShot === 0.6 &&
  ITEM_DEFS.rifle_308.wearPerShot === 0.3,
  JSON.stringify([ITEM_DEFS.pistol_9mm.wearPerShot, ITEM_DEFS.shotgun_12g.wearPerShot, ITEM_DEFS.rifle_308.wearPerShot]));
check('audit: jamChance 0 at >= 50, 10% at 25, 20% at 0',
  jamChance(50) === 0 && jamChance(100) === 0 && approx(jamChance(25), 0.1) && approx(jamChance(0), 0.2),
  `${jamChance(50)} / ${jamChance(25)} / ${jamChance(0)}`);
check('audit: 125 pistol shots wear 100 -> 50 (still never jams); the 126th drops below 50',
  (() => {
    let cond = 100;
    for (let i = 0; i < 125; i++) cond = Math.max(0, cond - (ITEM_DEFS.pistol_9mm.wearPerShot ?? 0.4));
    // float note: 125 x 0.4 accumulates ~1e-13 error, so compare with
    // approx — the game rounds the label, and a 1e-16 jam chance
    // never rolls in practice.
    if (!approx(cond, 50) || !approx(jamChance(cond), 0, 1e-9)) return false;
    cond = Math.max(0, cond - (ITEM_DEFS.pistol_9mm.wearPerShot ?? 0.4));
    return approx(cond, 49.6) && jamChance(cond) > 0;
  })(), '');
check('audit: 250 pistol shots wear a mint gun to 0 (broken)',
  (() => {
    let cond = 100;
    for (let i = 0; i < 250; i++) cond = Math.max(0, cond - (ITEM_DEFS.pistol_9mm.wearPerShot ?? 0.4));
    return cond === 0;
  })(), '');
check('audit: MapScene shoot() wears the gun per shot and rolls jamChance after it',
  scene.includes('w.condition - (def.wearPerShot') && scene.includes('jamChance(w.condition)'), '');

// --- the kit ---------------------------------------------------------------
check('kit def: Bộ vệ sinh súng, misc, 0.5 kg, not stackable (one instance per kit)',
  ITEM_DEFS[GUNCLEAN_KIT_ID]?.name === 'Bộ vệ sinh súng' && ITEM_DEFS[GUNCLEAN_KIT_ID]?.kind === 'misc' &&
  ITEM_DEFS[GUNCLEAN_KIT_ID]?.weight === 0.5 && !ITEM_DEFS[GUNCLEAN_KIT_ID]?.stackable,
  JSON.stringify(ITEM_DEFS[GUNCLEAN_KIT_ID]));
check('kit constants: 10 cleans per kit, +20 condition per clean, 5s timed action',
  GUNCLEAN_USES_PER_KIT === 10 && GUNCLEAN_RESTORE_PER_CLEAN === 20 && GUNCLEAN_TIME_SEC === 5,
  `${GUNCLEAN_USES_PER_KIT} / ${GUNCLEAN_RESTORE_PER_CLEAN} / ${GUNCLEAN_TIME_SEC}`);
check('kitUsesLeft: fresh kit (uses undefined) = 10, uses 7 = 7, uses 0 = 0',
  kitUsesLeft(makeKit()) === 10 && kitUsesLeft(makeKit(7)) === 7 && kitUsesLeft(makeKit(0)) === 0, '');
check('findCleaningKit: finds a kit, null without one, skips a spent kit',
  (() => {
    const inv = new Inventory();
    if (findCleaningKit(inv) !== null) return false;
    inv.items.push(makeKit(0));
    if (findCleaningKit(inv) !== null) return false;
    const fresh = makeKit();
    inv.items.push(fresh);
    return findCleaningKit(inv) === fresh;
  })(), '');
check('canCleanGun: worn gun + kit = OK (null)',
  canCleanGun(makeGun('pistol_9mm', 25), makeKit()) === null, '');
check('canCleanGun: a mint gun (100) needs no cleaning',
  canCleanGun(makeGun('pistol_9mm', 100), makeKit()) !== null, '');
check('canCleanGun: a BROKEN gun (0) CAN be cleaned back — cleaning is how you save it',
  canCleanGun(makeGun('pistol_9mm', 0), makeKit()) === null, '');
check('canCleanGun: no kit / spent kit / not a gun all refuse with a reason',
  canCleanGun(makeGun('pistol_9mm', 25), null) !== null &&
  canCleanGun(makeGun('pistol_9mm', 25), makeKit(0)) !== null &&
  canCleanGun(makeItem('katana'), makeKit()) !== null, '');
check('cleanGun: 25 -> 45, jam 10% -> 2%, kit 10 -> 9 uses',
  (() => {
    const gun = makeGun('pistol_9mm', 25);
    const kit = makeKit();
    const res = cleanGun(gun, kit);
    return res.before === 25 && res.after === 45 && approx(res.jamBefore, 0.1) &&
      approx(res.jamAfter, 0.02) && res.usesLeft === 9 && gun.condition === 45 && kit.uses === 9;
  })(), '');
check('cleanGun: 0 -> 20, jam 20% -> 12% (one clean does not fully save a ruined gun)',
  (() => {
    const gun = makeGun('shotgun_12g', 0);
    const res = cleanGun(gun, makeKit());
    return res.after === 20 && approx(res.jamBefore, 0.2) && approx(res.jamAfter, 0.12);
  })(), '');
check('cleanGun: 90 -> 100 (capped), jam 0 -> 0',
  (() => {
    const gun = makeGun('rifle_308', 90);
    const res = cleanGun(gun, makeKit());
    return res.after === 100 && res.jamBefore === 0 && res.jamAfter === 0;
  })(), '');
check('cleanGun: jam falls monotonically — 0 -> 20 (12%) -> 40 (4%) -> 60 (0%) over 3 cleans',
  (() => {
    const gun = makeGun('pistol_9mm', 0);
    const kit = makeKit();
    const jams = [];
    for (let i = 0; i < 3; i++) jams.push(cleanGun(gun, kit).jamAfter);
    return approx(jams[0], 0.12) && approx(jams[1], 0.04) && jams[2] === 0;
  })(), '');
check('cleanGun: 5 cleans take a ruined gun 0 -> 100 (5 x 20)',
  (() => {
    const gun = makeGun('pistol_9mm', 0);
    const kit = makeKit();
    for (let i = 0; i < 5; i++) cleanGun(gun, kit);
    return gun.condition === 100 && kit.uses === 5;
  })(), '');
check('cleanGun: the 10th clean spends the kit (usesLeft 0 — the caller removes it)',
  (() => {
    const gun = makeGun('pistol_9mm', 0);
    const kit = makeKit(1);
    const res = cleanGun(gun, kit);
    return res.usesLeft === 0 && kit.uses === 0;
  })(), '');
check('kits track uses independently — cleaning with kit A leaves kit B at 10',
  (() => {
    const a = makeKit(3);
    const b = makeKit();
    cleanGun(makeGun('pistol_9mm', 40), a);
    return a.uses === 2 && kitUsesLeft(b) === 10;
  })(), '');
check('vanilla caveat documented: no vanilla cleaning kit — donor-gun repair instead (Brita-style kits are mods)',
  /no vanilla cleaning/i.test(guncleanSrc) && /donor/i.test(guncleanSrc) && /Brita/i.test(guncleanSrc), '');

// --- loot ------------------------------------------------------------------
check('POLICE_LOOT has the kit at w 2 (rarer than rounds w 5, commoner than a spare rifle w 0.5)',
  POLICE_LOOT.entries.some((e) => e.id === GUNCLEAN_KIT_ID && e.w === 2), '');
check('house / trunk tables carry the kit: shelf 0.2, desk 0.2, counter 0.2, trunk 0.4',
  LOOT_TABLES.shelf.entries.some((e) => e.id === GUNCLEAN_KIT_ID && e.w === 0.2) &&
  LOOT_TABLES.desk.entries.some((e) => e.id === GUNCLEAN_KIT_ID && e.w === 0.2) &&
  LOOT_TABLES.counter.entries.some((e) => e.id === GUNCLEAN_KIT_ID && e.w === 0.2) &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === GUNCLEAN_KIT_ID && e.w === 0.4), '');
check('loot: police rolls a kit sometimes, less often than a box of 9mm (2000 rolls)',
  (() => {
    const rng = mulberry32(69);
    let kits = 0;
    let ammo = 0;
    for (let i = 0; i < 2000; i++) {
      for (const it of rollLoot('desk', rng, 0, POLICE_LOOT)) {
        if (it.defId === GUNCLEAN_KIT_ID) kits++;
        if (it.defId === 'ammo_9mm') ammo++;
      }
    }
    return kits > 0 && kits < ammo;
  })(), '');
check('loot: shelf rolls a kit in 8000 rolls (w 0.2 — rare, not absent)',
  (() => {
    const rng = mulberry32(71);
    for (let i = 0; i < 8000; i++) {
      if (rollLoot('shelf', rng, 0).some((it) => it.defId === GUNCLEAN_KIT_ID)) return true;
    }
    return false;
  })(), '');
check('loot: trunk rolls a kit in 4000 rolls (w 0.4)',
  (() => {
    const rng = mulberry32(73);
    for (let i = 0; i < 4000; i++) {
      if (rollLoot('trunk', rng, 0).some((it) => it.defId === GUNCLEAN_KIT_ID)) return true;
    }
    return false;
  })(), '');
check('loot: a rolled kit is fresh (uses undefined -> 10 cleans left)',
  (() => {
    const rng = mulberry32(79);
    for (let i = 0; i < 8000; i++) {
      for (const it of rollLoot('desk', rng, 0, POLICE_LOOT)) {
        if (it.defId === GUNCLEAN_KIT_ID) return kitUsesLeft(it) === 10;
      }
    }
    return false;
  })(), '');

// --- scene wiring ----------------------------------------------------------
check('scene: TimedAction has the cleanGun kind + the kit field',
  scene.includes("'cleanGun'") && scene.includes('kit?: ItemInstance'), '');
check('scene: tryCleanGun starts a cleanGun timed action (5s, +20% label)',
  scene.includes('private tryCleanGun') && scene.includes("kind: 'cleanGun'") &&
  scene.includes('GUNCLEAN_TIME_SEC') && scene.includes('GUNCLEAN_RESTORE_PER_CLEAN'), '');
check('scene: completeTimed cleanGun branch re-validates gun + kit, spends the kit, notices the new condition',
  scene.includes("a.kind === 'cleanGun'") && scene.includes('cleanGun(gun, kit)') &&
  scene.includes('removeItem(kit)') && scene.includes('Đã lau súng'), '');
check('scene: cleanGun completion removes the kit only when its last use is spent',
  scene.includes('if (res.usesLeft <= 0) this.inventory.removeItem(kit)'), '');
check('scene: using the kit (U) cleans the equipped gun, refuses with a hint when none is equipped',
  scene.includes(`inst.defId === GUNCLEAN_KIT_ID`) && scene.includes('Trang bị súng trước đã (Q)'), '');
check('scene: bag panel has a "Lau súng" button — worn gun + kit in the bag',
  scene.includes("'Lau súng'") && scene.includes('tryCleanGun(inst)') &&
  scene.includes('isGunInst(inst) && inst.condition < 100 && findCleaningKit(this.inventory)'), '');
check('scene: itemLabel shows a worn gun condition % (jam OR %, never both — 330px column) + a kit\'s remaining cleans',
  scene.includes("else if (inst.condition < 100) s += `  (${Math.round(inst.condition)}%)`") &&
  scene.includes('s += `  (còn ${kitUsesLeft(inst)} lần)`'), '');
check('scene: R chain untouched — R still routes car repair / reload, never cleaning',
  (() => {
    const rAt = scene.indexOf("if (this.keyJustDown('R'))");
    const mAt = scene.indexOf("if (this.keyJustDown('M'))", rAt);
    if (rAt < 0 || mAt < 0) return false;
    const block = scene.slice(rAt, mAt);
    return block.includes('tryReload()') && block.includes('tryRepair()') && !block.includes('tryCleanGun');
  })(), '');
check('scene: R precedence comment records that cleaning is deliberately NOT on R',
  scene.includes('GĐ69: gun CLEANING is deliberately NOT on R'), '');
check('mood: cleaning counts as plain work (stimulusForTimedKind default — no new moodle class)',
  stimulusForTimedKind('cleanGun') === 'work', '');

// --- save round-trip -------------------------------------------------------
check('save: kit uses + gun condition survive a serialize/deserialize round-trip',
  (() => {
    const inv = new Inventory();
    const gun = makeGun('pistol_9mm', 45);
    const kit = makeKit(7);
    inv.items.push(gun, kit);
    const data = serializeInventory(inv, gun);
    const back = deserializeInventory(data);
    const kitBack = back.inventory.items.find((it) => it.defId === GUNCLEAN_KIT_ID);
    const gunBack = back.inventory.items.find((it) => it.defId === 'pistol_9mm');
    return kitBack?.uses === 7 && gunBack?.condition === 45 && back.equippedWeapon === gunBack;
  })(), '');
check('save: an old-save kit without a uses field loads as a fresh kit (10 cleans)',
  (() => {
    const inv = new Inventory();
    const kit = makeItem(GUNCLEAN_KIT_ID);
    delete kit.uses;
    inv.items.push(kit);
    const data = serializeInventory(inv, null);
    const back = deserializeInventory(data);
    return kitUsesLeft(back.inventory.items[0]) === 10;
  })(), '');
check('save: a spent kit (uses 0) round-trips as spent — findCleaningKit still skips it',
  (() => {
    const inv = new Inventory();
    inv.items.push(makeKit(0));
    const back = deserializeInventory(serializeInventory(inv, null));
    return findCleaningKit(back.inventory) === null;
  })(), '');

console.log(`\n${total - fail}/${total} gunclean asserts passed`);
if (fail > 0) {
  console.log('ALL GUNCLEAN CHECKS FAILED');
  process.exit(1);
}
console.log('ALL GUNCLEAN CHECKS PASSED');
