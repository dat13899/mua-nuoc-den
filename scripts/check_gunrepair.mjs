// GĐ82 donor-gun repair self-check (node, no browser): bundles the
// pure modules with esbuild and asserts the vanilla rework (the GĐ69
// cleaning kit was a mod mechanic — it is GONE: no def, no loot, no
// old API, old saves load with their kits dropped), the donor repair
// model (same family by calibre, donor consumed, 1st 50% / 2nd 20% /
// later 10% of the missing condition, Aiming gates shotgun 2 /
// pistol 3 / rifle 4, donor's loaded rounds refunded), the scene
// wiring (repairGun timed action spent only on completion, "Gộp
// súng" bag button, R chain reload-only (fix-interact-loot A5: car
// repair left R for the right-click menu / 'Sửa xe' pill) — repair is
// maintenance, not combat), the save migration (validateSave accepts an
// a kit; deserializeInventory + migrateRemovedItems drop it and
// remap the worn / equipped indices; repairs ride on the instance),
// and the starting pistol (every new character starts with a loaded
// 9mm pistol + 15 loose rounds on top of the katana, under even the
// 8 kg minimum capacity).
// Run: node scripts/check_gunrepair.mjs
import { buildSync } from 'esbuild';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'gunrepair-bundle.mjs');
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
  OCCUPATIONS, SMOKING, carryCapacity, SKILL_XP,
  serializeInventory, deserializeInventory, validateSave, migrateRemovedItems, SAVE_VERSION,
  isGunInst, jamChance, stimulusForTimedKind,
  GUN_REPAIR_AIMING, GUN_REPAIR_TIME_SEC, GUN_FAMILY_MEMBERS,
  gunFamilyOf, repairsDone, repairRestoreFrac, findDonorGun, canRepairGun, repairGun,
  REMOVED_ITEM_IDS, isRemovedItemId,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const gunrepairSrc = readFileSync('src/gunrepair.ts', 'utf8');

const makeGun = (defId, condition, ammo) => {
  const g = makeItem(defId);
  g.condition = condition;
  if (ammo !== undefined) g.ammo = ammo;
  return g;
};
const invWith = (...items) => {
  const inv = new Inventory();
  inv.items.push(...items);
  return inv;
};

// --- audit: the wear + jam model GĐ11 built (unchanged) --------------------
check('audit: wear per shot — pistol 0.4 / shotgun 0.6 / rifle 0.3',
  ITEM_DEFS.pistol_9mm.wearPerShot === 0.4 && ITEM_DEFS.shotgun_12g.wearPerShot === 0.6 &&
  ITEM_DEFS.rifle_308.wearPerShot === 0.3,
  JSON.stringify([ITEM_DEFS.pistol_9mm.wearPerShot, ITEM_DEFS.shotgun_12g.wearPerShot, ITEM_DEFS.rifle_308.wearPerShot]));
check('audit: jamChance 0 at >= 50, 10% at 25, 20% at 0',
  jamChance(50) === 0 && jamChance(100) === 0 && approx(jamChance(25), 0.1) && approx(jamChance(0), 0.2),
  `${jamChance(50)} / ${jamChance(25)} / ${jamChance(0)}`);

// --- families + gates (vanilla, verified 2026-12-07) -----------------------
check('families: pistol = 9mm (pistol_9mm + zip_gun), shotgun = 12ga (shotgun_12g + shotgun_sawed), rifle = rifle_308',
  gunFamilyOf('pistol_9mm') === 'pistol' && gunFamilyOf('zip_gun') === 'pistol' &&
  gunFamilyOf('shotgun_12g') === 'shotgun' && gunFamilyOf('shotgun_sawed') === 'shotgun' &&
  gunFamilyOf('rifle_308') === 'rifle' && gunFamilyOf('katana') === null &&
  JSON.stringify(GUN_FAMILY_MEMBERS.pistol) === '["pistol_9mm","zip_gun"]',
  JSON.stringify(GUN_FAMILY_MEMBERS));
check('gates (vanilla B42.19-42.22, projectzom + pzfans + eso-ui): shotgun 2, pistol 3, rifle 4',
  GUN_REPAIR_AIMING.shotgun === 2 && GUN_REPAIR_AIMING.pistol === 3 && GUN_REPAIR_AIMING.rifle === 4,
  JSON.stringify(GUN_REPAIR_AIMING));
check('restore fractions: 1st 50%, 2nd 20%, 3rd+ 10% of the MISSING condition',
  repairRestoreFrac(0) === 0.5 && repairRestoreFrac(1) === 0.2 &&
  repairRestoreFrac(2) === 0.1 && repairRestoreFrac(5) === 0.1 && repairRestoreFrac(-1) === 0.5,
  `${repairRestoreFrac(0)} / ${repairRestoreFrac(1)} / ${repairRestoreFrac(2)}`);
check('repair time 5s + 5 Aiming XP per successful repair (self-chosen, documented)',
  GUN_REPAIR_TIME_SEC === 5 && SKILL_XP.aimingRepair === 5,
  `${GUN_REPAIR_TIME_SEC} / ${SKILL_XP.aimingRepair}`);
check('vanilla sources documented in the module header (projectzom + pzfans + eso-ui, 50/20/10, Brita kits are mods)',
  /projectzom\.com\/gun-attachments/.test(gunrepairSrc) && /pzfans\.com/.test(gunrepairSrc) &&
  /eso-ui/.test(gunrepairSrc) && /50%/.test(gunrepairSrc) && /Brita/.test(gunrepairSrc), '');

// --- repair count ----------------------------------------------------------
check('repairsDone: undefined = 0, 2 = 2, garbage = 0',
  repairsDone(makeGun('pistol_9mm', 40)) === 0 &&
  repairsDone({ ...makeGun('pistol_9mm', 40), repairs: 2 }) === 2 &&
  repairsDone({ ...makeGun('pistol_9mm', 40), repairs: 'x' }) === 0, '');

// --- findDonorGun ----------------------------------------------------------
check('findDonorGun: same model donates, self excluded',
  (() => {
    const target = makeGun('pistol_9mm', 40);
    const donor = makeGun('pistol_9mm', 80);
    return findDonorGun(invWith(target, donor), target) === donor &&
      findDonorGun(invWith(target), target) === null;
  })(), '');
check('findDonorGun: same model preferred over another family member (zip gun)',
  (() => {
    const target = makeGun('pistol_9mm', 40);
    const zip = makeGun('zip_gun', 90);
    const same = makeGun('pistol_9mm', 70);
    return findDonorGun(invWith(target, zip, same), target) === same;
  })(), '');
check('findDonorGun: homemade gun joins by calibre (zip gun donates to a pistol, sawed-off to a shotgun)',
  (() => {
    const pistol = makeGun('pistol_9mm', 40);
    const zip = makeGun('zip_gun', 90);
    const shotgun = makeGun('shotgun_12g', 40);
    const sawed = makeGun('shotgun_sawed', 90);
    return findDonorGun(invWith(pistol, zip), pistol) === zip &&
      findDonorGun(invWith(shotgun, sawed), shotgun) === sawed;
  })(), '');
check('findDonorGun: wrong family is no donor; a non-gun target has no donor',
  (() => {
    const pistol = makeGun('pistol_9mm', 40);
    const shotgun = makeGun('shotgun_12g', 90);
    return findDonorGun(invWith(pistol, shotgun), pistol) === null &&
      findDonorGun(invWith(makeItem('katana'), pistol), makeItem('katana')) === null;
  })(), '');

// --- canRepairGun gates ------------------------------------------------------
check('canRepairGun: worn gun + donor + enough Aiming = OK (null)',
  canRepairGun(makeGun('pistol_9mm', 40), makeGun('pistol_9mm', 80), 3) === null, '');
check('canRepairGun: a BROKEN gun (0) CAN be repaired back — repair is how you save it',
  canRepairGun(makeGun('shotgun_12g', 0), makeGun('shotgun_12g', 80), 2) === null, '');
check('canRepairGun: a mint gun (100) needs no repair',
  canRepairGun(makeGun('pistol_9mm', 100), makeGun('pistol_9mm', 80), 5) !== null, '');
check('canRepairGun: no donor / donor is the gun itself / wrong family all refuse with a reason',
  canRepairGun(makeGun('pistol_9mm', 40), null, 5) !== null &&
  (() => {
    const g = makeGun('pistol_9mm', 40);
    return canRepairGun(g, g, 5) !== null;
  })() &&
  canRepairGun(makeGun('pistol_9mm', 40), makeGun('shotgun_12g', 80), 5) !== null, '');
check('canRepairGun: not a gun refuses',
  canRepairGun(makeItem('katana'), makeGun('pistol_9mm', 80), 5) !== null, '');
check('canRepairGun: Aiming gates per family — shotgun 2, pistol 3, rifle 4 (one below refuses, at the gate passes)',
  canRepairGun(makeGun('shotgun_12g', 40), makeGun('shotgun_12g', 80), 1) !== null &&
  canRepairGun(makeGun('shotgun_12g', 40), makeGun('shotgun_12g', 80), 2) === null &&
  canRepairGun(makeGun('pistol_9mm', 40), makeGun('pistol_9mm', 80), 2) !== null &&
  canRepairGun(makeGun('pistol_9mm', 40), makeGun('pistol_9mm', 80), 3) === null &&
  canRepairGun(makeGun('rifle_308', 40), makeGun('rifle_308', 80), 3) !== null &&
  canRepairGun(makeGun('rifle_308', 40), makeGun('rifle_308', 80), 4) === null, '');
check('canRepairGun: the low-Aiming reason names the required level',
  (canRepairGun(makeGun('rifle_308', 40), makeGun('rifle_308', 80), 0) ?? '').includes('Ngắm bắn 4'), '');

// --- repairGun math ------------------------------------------------------------
check('repairGun: 1st repair — pistol 25 -> 62.5 (50% of the missing 75), jam 10% -> 0%, repairs 0 -> 1',
  (() => {
    const gun = makeGun('pistol_9mm', 25);
    const res = repairGun(gun, makeGun('pistol_9mm', 80, 7));
    return approx(res.before, 25) && approx(res.after, 62.5) && approx(res.restored, 37.5) &&
      res.frac === 0.5 && res.repairs === 1 && gun.repairs === 1 &&
      approx(res.jamBefore, 0.1) && res.jamAfter === 0;
  })(), '');
check('repairGun: a ruined shotgun 0 -> 50 on the 1st repair (50% of 100), jam 20% -> 0%',
  (() => {
    const res = repairGun(makeGun('shotgun_12g', 0), makeGun('shotgun_12g', 80));
    return approx(res.after, 50) && approx(res.jamBefore, 0.2) && res.jamAfter === 0;
  })(), '');
check('repairGun: taper — 2nd repair 50 -> 60 (20% of 50), 3rd 60 -> 64 (10% of 40), 6th 64 -> 67.6 (10% of 36)',
  (() => {
    const gun = makeGun('pistol_9mm', 50);
    gun.repairs = 1;
    const r2 = repairGun(gun, makeGun('pistol_9mm', 80));
    if (!approx(r2.after, 60) || r2.frac !== 0.2 || gun.repairs !== 2) return false;
    const r3 = repairGun(gun, makeGun('pistol_9mm', 80));
    if (!approx(r3.after, 64) || r3.frac !== 0.1 || gun.repairs !== 3) return false;
    gun.repairs = 5;
    const r6 = repairGun(gun, makeGun('pistol_9mm', 80));
    return approx(r6.after, 67.6) && r6.frac === 0.1;
  })(), '');
check('repairGun: near-mint gun barely gains (99 -> 99.5 on the 1st repair)',
  (() => {
    const res = repairGun(makeGun('rifle_308', 99), makeGun('rifle_308', 80));
    return approx(res.after, 99.5) && approx(res.restored, 0.5);
  })(), '');
check('repairGun: donor ammo refund — loaded pistol donor returns 7 x 9mm, empty donor returns 0 / no id',
  (() => {
    const a = repairGun(makeGun('pistol_9mm', 40), makeGun('pistol_9mm', 80, 7));
    const b = repairGun(makeGun('pistol_9mm', 40), makeGun('pistol_9mm', 80, 0));
    const c = repairGun(makeGun('shotgun_12g', 40), makeGun('shotgun_sawed', 80, 3));
    const d = repairGun(makeGun('rifle_308', 40), makeGun('rifle_308', 80, 5));
    return a.donorAmmo === 7 && a.donorAmmoId === 'ammo_9mm' &&
      b.donorAmmo === 0 && b.donorAmmoId === '' &&
      c.donorAmmo === 3 && c.donorAmmoId === 'ammo_shell' &&
      d.donorAmmo === 5 && d.donorAmmoId === 'ammo_308';
  })(), '');
check('repairGun: the donor is NOT mutated (only the repaired gun changes)',
  (() => {
    const gun = makeGun('pistol_9mm', 40);
    const donor = makeGun('pistol_9mm', 80, 7);
    repairGun(gun, donor);
    return donor.condition === 80 && donor.ammo === 7 && donor.repairs === undefined;
  })(), '');

// --- the cleaning kit is GONE ---------------------------------------------------
check('kit def gone: ITEM_DEFS has no gun_cleaning_kit',
  ITEM_DEFS['gun_cleaning_kit'] === undefined, JSON.stringify(ITEM_DEFS['gun_cleaning_kit']));
check('kit listed as a removed item (save migration list)',
  REMOVED_ITEM_IDS.includes('gun_cleaning_kit') && isRemovedItemId('gun_cleaning_kit') &&
  !isRemovedItemId('pistol_9mm'), JSON.stringify(REMOVED_ITEM_IDS));
check('old API gone from the bundle: no GUNCLEAN_*, cleanGun, kitUsesLeft, findCleaningKit, canCleanGun',
  M.GUNCLEAN_KIT_ID === undefined && M.GUNCLEAN_USES_PER_KIT === undefined &&
  typeof M.cleanGun === 'undefined' && typeof M.kitUsesLeft === 'undefined' &&
  typeof M.findCleaningKit === 'undefined' && typeof M.canCleanGun === 'undefined', '');
check('old files gone: src/gunclean.ts + scripts/check_gunclean.mjs deleted',
  !existsSync('src/gunclean.ts') && !existsSync('scripts/check_gunclean.mjs'), '');
check('no cleanGun / Lau súng / GUNCLEAN / Bộ vệ sinh súng strings anywhere in src/ (gun_cleaning_kit only in the migration list)',
  (() => {
    const bad = /cleanGun|GUNCLEAN|Lau súng|Bộ vệ sinh súng/;
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (!walk(p)) return false; }
        else if (p.endsWith('.ts')) {
          const txt = readFileSync(p, 'utf8');
          if (bad.test(txt)) return false;
          if (txt.includes('gun_cleaning_kit') && !p.endsWith('src/items.ts')) return false;
        }
      }
      return true;
    };
    return walk('src');
  })(), '');
check('loot: no table carries the kit any more (shelf / desk / counter / trunk / police)',
  !LOOT_TABLES.shelf.entries.some((e) => e.id === 'gun_cleaning_kit') &&
  !LOOT_TABLES.desk.entries.some((e) => e.id === 'gun_cleaning_kit') &&
  !LOOT_TABLES.counter.entries.some((e) => e.id === 'gun_cleaning_kit') &&
  !LOOT_TABLES.trunk.entries.some((e) => e.id === 'gun_cleaning_kit') &&
  !POLICE_LOOT.entries.some((e) => e.id === 'gun_cleaning_kit'), '');
check('loot: police stations still loot guns (pistol w 3, shotgun w 1, rifle w 0.5) — the gun economy is untouched',
  POLICE_LOOT.entries.some((e) => e.id === 'pistol_9mm' && e.w === 3) &&
  POLICE_LOOT.entries.some((e) => e.id === 'shotgun_12g' && e.w === 1) &&
  POLICE_LOOT.entries.some((e) => e.id === 'rifle_308' && e.w === 0.5), '');
check('loot: 2000 police rolls + 8000 shelf rolls + 4000 trunk rolls yield ZERO kits',
  (() => {
    const rng = mulberry32(69);
    for (let i = 0; i < 2000; i++) {
      if (rollLoot('desk', rng, 0, POLICE_LOOT).some((it) => it.defId === 'gun_cleaning_kit')) return false;
    }
    const rng2 = mulberry32(71);
    for (let i = 0; i < 8000; i++) {
      if (rollLoot('shelf', rng2, 0).some((it) => it.defId === 'gun_cleaning_kit')) return false;
    }
    const rng3 = mulberry32(73);
    for (let i = 0; i < 4000; i++) {
      if (rollLoot('trunk', rng3, 0).some((it) => it.defId === 'gun_cleaning_kit')) return false;
    }
    return true;
  })(), '');

// --- scene wiring ----------------------------------------------------------
check('scene: TimedAction has the repairGun kind + the donor field (no cleanGun, no kit field)',
  scene.includes("'repairGun'") && scene.includes('donor?: ItemInstance') &&
  !scene.includes("'cleanGun'") && !scene.includes('kit?: ItemInstance'), '');
check('scene: tryRepairGun starts a repairGun timed action (5s, "Đang gộp súng" label, blocked while driving / riding / busy)',
  scene.includes('private tryRepairGun(gun: ItemInstance): void') &&
  scene.includes("kind: 'repairGun'") && scene.includes('GUN_REPAIR_TIME_SEC') &&
  scene.includes('Đang gộp súng') && scene.includes('this.driving !== null') &&
  scene.includes('this.ridingBike !== null') && scene.includes('Đang làm việc khác — đợi xong đã'), '');
check('scene: completeTimed repairGun branch re-validates gun + donor, removes the donor, refunds its ammo, grants aimingRepair XP, notices',
  scene.includes("a.kind === 'repairGun'") && scene.includes('repairGun(gun, donor)') &&
  scene.includes('removeItem(donor)') && scene.includes('res.donorAmmo') &&
  scene.includes('SKILL_XP.aimingRepair') && scene.includes('Đã gộp'), '');
check('scene: donor was equipped -> the repaired gun takes its place (no dangling equippedWeapon)',
  scene.includes('donorWasEquipped') && scene.includes('if (donorWasEquipped) this.equippedWeapon = gun'), '');
check('scene: bag panel has a "Gộp súng" button — worn gun + donor in the bag (no "Lau súng")',
  scene.includes("'Gộp súng'") && scene.includes('tryRepairGun(inst)') &&
  scene.includes('findDonorGun(this.inventory, inst)') && !scene.includes("'Lau súng'"), '');
check('scene: the 50/20/10 taper is visible where the player decides — tryRepairGun previews the exact gain from the repair count',
  scene.includes('repairRestoreFrac(repairsDone(gun))') && scene.includes('Đang gộp súng (+${gain}% độ bền)'), '');
check('scene: R chain — R is reload-only (fix-interact-loot A5: car repair left R for the menu / pill), never repairGun',
  (() => {
    const rAt = scene.indexOf("if (this.keyJustDown('R')) this.tryReload();");
    const mAt = scene.indexOf("if (this.keyJustDown('M'))", rAt);
    if (rAt < 0 || mAt < 0) return false;
    const block = scene.slice(rAt, mAt);
    return block.includes('tryReload()') && !block.includes('tryRepair()') && !block.includes('tryRepairGun');
  })(), '');
check('scene: R precedence comment records that repair is deliberately NOT on R',
  scene.includes('GĐ82: gun REPAIR is deliberately NOT on R'), '');
check('mood: repair counts as plain work (stimulusForTimedKind default — no new moodle class)',
  stimulusForTimedKind('repairGun') === 'work', '');

// --- save migration --------------------------------------------------------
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
      zombies: [],
      hordes: [],
      pickups: [{ x: 105, y: 205, defId: 'canned_food', taken: false }],
      groundItems: [{ x: 106, y: 206, item: makeItem('water') }],
      containerLoot: [['3:f2', [makeItem('bandage')]]],
      doorOpen: [['3', true]],
      interiors: [],
      barricades: [],
      built: [{ x: 120, y: 210, kind: 'wall', loot: [] }],
      plots: [],
      generators: [],
      cars: [{ x: 150, y: 240, angle: 0.5, speed: 0, type: 'sedan', engine: 80, body: 90, fuel: 20, locked: false, keyKind: 'ignition', hasKey: true, hotwired: false, started: false, lights: false, flatTires: 0, trunk: [makeItem('gasoline')], lowWarned: false, color: 0x808080 }],
      driving: -1,
      fuelPumps: [],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
    },
  };
}
check('save: an old save WITH a cleaning kit in the bag still validates (not discarded)',
  (() => {
    const old = sampleSave();
    old.run.inventory.items.push({ defId: 'gun_cleaning_kit', condition: 100 });
    return validateSave(old) !== null;
  })(), '');
check('save: a hand-edited save with a TRULY unknown def is still rejected',
  (() => {
    const bad = sampleSave();
    bad.run.inventory.items.push({ defId: 'no_such_item_xyz', condition: 100 });
    return validateSave(bad) === null;
  })(), '');
check('save: deserializeInventory drops the kit and remaps worn / equipped indices',
  (() => {
    const inv = new Inventory();
    const kit = { defId: 'gun_cleaning_kit', condition: 100 };
    const pack = makeItem('backpack_school');
    const katana = makeItem('katana');
    const pistol = makeGun('pistol_9mm', 40);
    inv.items.push(kit, pack, katana, pistol);
    inv.wornBackpack = pack;
    const data = serializeInventory(inv, katana);
    const back = deserializeInventory(data);
    // NOTE: deserialize copies every item, so compare by identity
    // WITHIN the returned inventory (not against the originals).
    return back.inventory.items.length === 3 &&
      !back.inventory.items.some((it) => it.defId === 'gun_cleaning_kit') &&
      back.inventory.items[0].defId === 'backpack_school' &&
      back.inventory.items[1].defId === 'katana' &&
      back.inventory.items[2].defId === 'pistol_9mm' &&
      back.inventory.wornBackpack === back.inventory.items[0] &&
      back.equippedWeapon === back.inventory.items[1];
  })(), '');
check('save: migrateRemovedItems strips the kit from inventory + ground + containers + built + trunks + corpses + pickups',
  (() => {
    const run = sampleSave().run;
    const kit = () => ({ defId: 'gun_cleaning_kit', condition: 100 });
    run.inventory.items.push(kit());
    run.groundItems.push({ x: 1, y: 1, item: kit() });
    run.containerLoot.push(['9:f1', [makeItem('bandage'), kit()]]);
    run.built.push({ x: 1, y: 1, kind: 'crate', loot: [kit()] });
    run.cars[0].trunk.push(kit());
    run.corpses = [{ id: 1, x: 1, y: 1, type: 'shambler', shirt: 0, pants: 0, seed: 1, bornMin: 0, loot: [makeItem('bandage'), kit()] }];
    run.pickups.push({ x: 1, y: 1, defId: 'gun_cleaning_kit', taken: false });
    const clean = migrateRemovedItems(run);
    const hasKit = (arr) => arr.some((it) => it.defId === 'gun_cleaning_kit');
    return !hasKit(clean.inventory.items) &&
      !clean.groundItems.some((g) => g.item.defId === 'gun_cleaning_kit') &&
      !clean.containerLoot.some(([, v]) => hasKit(v)) &&
      !clean.built.some((b) => hasKit(b.loot)) &&
      !hasKit(clean.cars[0].trunk) &&
      !clean.corpses.some((c) => hasKit(c.loot)) &&
      !clean.pickups.some((p) => p.defId === 'gun_cleaning_kit') &&
      clean.containerLoot[0][1].length === 1 && // the bandage survived
      clean.corpses[0].loot.length === 1;
  })(), '');
check('save: a gun\'s repair count + condition survive a serialize/deserialize round-trip',
  (() => {
    const inv = new Inventory();
    const gun = makeGun('pistol_9mm', 62.5);
    gun.repairs = 1;
    inv.items.push(gun);
    const back = deserializeInventory(serializeInventory(inv, gun));
    const gunBack = back.inventory.items.find((it) => it.defId === 'pistol_9mm');
    return gunBack?.condition === 62.5 && gunBack?.repairs === 1 && back.equippedWeapon === gunBack;
  })(), '');

// --- starting pistol (user request 2026-12-07) ------------------------------
check('start: katana is still the starting weapon (made + equipped first)',
  scene.includes("const katana = makeItem('katana');") && scene.includes('this.equippedWeapon = katana;'), '');
check('start: a 9mm pistol is added right after the katana — loaded mag + 15 loose rounds in the bag',
  scene.includes("const pistol = makeItem('pistol_9mm');") &&
  scene.includes('pistol.ammo = ITEM_DEFS.pistol_9mm.magSize ?? 15;') &&
  scene.includes("this.inventory.add(makeItem('ammo_9mm', undefined, 15));"), '');
check('start: pistol is 9mm, mag 15, ammo 0.01 kg/round (2 magazines = 30 rounds total)',
  ITEM_DEFS.pistol_9mm.ammoId === 'ammo_9mm' && ITEM_DEFS.pistol_9mm.magSize === 15 &&
  ITEM_DEFS.ammo_9mm.weight === 0.01, '');
check('start: every occupation fits under the 8 kg minimum capacity (weak trait, Strength 0) with katana + pistol + 15 loose rounds + kit + smoker pack',
  (() => {
    const base = ITEM_DEFS.katana.weight + ITEM_DEFS.pistol_9mm.weight + 15 * ITEM_DEFS.ammo_9mm.weight;
    const smoker = SMOKING.packSize * ITEM_DEFS.cigarettes.weight + ITEM_DEFS.lighter.weight;
    const minCap = carryCapacity(0, false, true);
    if (minCap !== 8) return false;
    for (const occ of OCCUPATIONS) {
      let tot = base + smoker;
      for (const [id, n] of occ.items) tot += (ITEM_DEFS[id]?.weight ?? NaN) * n;
      if (!(tot <= minCap)) return false;
    }
    return true;
  })(), '');
check('start: worst case (mechanic kit) totals ~5.9 kg — well under 12 kg standard',
  (() => {
    const mech = OCCUPATIONS.find((o) => o.id === 'mechanic');
    let tot = ITEM_DEFS.katana.weight + ITEM_DEFS.pistol_9mm.weight + 15 * ITEM_DEFS.ammo_9mm.weight;
    for (const [id, n] of mech.items) tot += ITEM_DEFS[id].weight * n;
    return approx(tot, 5.85);
  })(), '');

console.log(`\n${total - fail}/${total} gunrepair asserts passed`);
if (fail > 0) {
  console.log('ALL GUNREPAIR CHECKS FAILED');
  process.exit(1);
}
console.log('ALL GUNREPAIR CHECKS PASSED');
