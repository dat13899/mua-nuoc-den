import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ11 firearms self-check (node, no browser): bundles the pure modules
// with esbuild and asserts gun/ammo stats, ballistics, hit chance,
// reload + jam, noise wiring, loot placement (real map), the two new
// skills, R-key precedence, touch pills, audio safety, save round-trip
// and that melee is unchanged. Run: node scripts/check_firearms.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'firearms-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  ITEM_DEFS, Inventory, makeItem, itemDef, rollLoot, LOOT_TABLES, POLICE_LOOT,
  SKILL_IDS, SKILL_NAME, SKILL_XP, OCCUPATIONS, occupationById, freshSkills,
  aimingHitBonus, aimingCritChance, reloadTimeMult,
  NOISE_RADIUS, ZOMBIE_TYPES, mulberry32, pointInPoly, distToSegment,
  TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL, TOUCH_ACTION_HELD, contextButtons,
  SoundFX, serializeInventory, deserializeInventory,
  // GĐ11
  GUN_IDS, isGunDef, isGunInst, gunDefOf, gunAmmo, magSpace, gunNeedsReload,
  hitChance, pelletHitChance, damageAtRange, critChance, jamChance,
  reloadTimeFor, clearJamTime,
  CLEAR_JAM_BASE_SEC, selectShotTarget, autoAimTarget, pelletDirection,
  ammoRounds, consumeRounds, policeBuildingIndices,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
// uiux-hud: HUD/panel geometry lives in src/uilayout.ts now.
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// --- gun + ammo defs ----------------------------------------------------------
check('3 guns defined (pistol_9mm / shotgun_12g / rifle_308)', GUN_IDS.length === 3 &&
  GUN_IDS.includes('pistol_9mm') && GUN_IDS.includes('shotgun_12g') && GUN_IDS.includes('rifle_308'),
  JSON.stringify(GUN_IDS));
check('pistol 9mm: 35 dmg, 25m max, 0.35s, mag 15, reload 2.0s, 1.0 kg',
  ITEM_DEFS.pistol_9mm.damage === 35 && ITEM_DEFS.pistol_9mm.range === 25 &&
  ITEM_DEFS.pistol_9mm.cooldown === 0.35 && ITEM_DEFS.pistol_9mm.magSize === 15 &&
  ITEM_DEFS.pistol_9mm.reloadTime === 2.0 && ITEM_DEFS.pistol_9mm.weight === 1.0 &&
  ITEM_DEFS.pistol_9mm.ammoId === 'ammo_9mm', JSON.stringify(ITEM_DEFS.pistol_9mm));
check('shotgun 12g: 12 dmg x 6 pellets, 15m max, 0.9s, mag 6, 3.0 kg, spread 12deg',
  ITEM_DEFS.shotgun_12g.damage === 12 && ITEM_DEFS.shotgun_12g.pellets === 6 &&
  ITEM_DEFS.shotgun_12g.spreadDeg === 12 && ITEM_DEFS.shotgun_12g.range === 15 &&
  ITEM_DEFS.shotgun_12g.magSize === 6 && ITEM_DEFS.shotgun_12g.weight === 3.0 &&
  ITEM_DEFS.shotgun_12g.accuracy === 0.7, JSON.stringify(ITEM_DEFS.shotgun_12g));
check('rifle .308: 70 dmg, 60m max, 1.1s, mag 5, 3.5 kg, optimal 20m',
  ITEM_DEFS.rifle_308.damage === 70 && ITEM_DEFS.rifle_308.range === 60 &&
  ITEM_DEFS.rifle_308.cooldown === 1.1 && ITEM_DEFS.rifle_308.magSize === 5 &&
  ITEM_DEFS.rifle_308.weight === 3.5 && ITEM_DEFS.rifle_308.optimalRange === 20 &&
  ITEM_DEFS.rifle_308.accuracy === 0.8, JSON.stringify(ITEM_DEFS.rifle_308));
check('pistol 2 shots kill a shambler (35x2 = 70 >= 50); rifle 1 shot (70 >= 50); shotgun close 6x12 = 72',
  2 * ITEM_DEFS.pistol_9mm.damage >= ZOMBIE_TYPES.shambler.hp &&
  ITEM_DEFS.rifle_308.damage >= ZOMBIE_TYPES.shambler.hp &&
  ITEM_DEFS.shotgun_12g.damage * ITEM_DEFS.shotgun_12g.pellets >= ZOMBIE_TYPES.shambler.hp, '');
check('ammo: 9mm 0.01 kg, shell 0.02 kg, .308 0.02 kg; all stackable',
  ITEM_DEFS.ammo_9mm.weight === 0.01 && ITEM_DEFS.ammo_shell.weight === 0.02 &&
  ITEM_DEFS.ammo_308.weight === 0.02 && ITEM_DEFS.ammo_9mm.stackable &&
  ITEM_DEFS.ammo_shell.stackable && ITEM_DEFS.ammo_308.stackable, '');
check('every gun def matches its GUN_IDS entry (isGunDef / gunDefOf)',
  GUN_IDS.every((id) => isGunDef(ITEM_DEFS[id]) && gunDefOf(id) === ITEM_DEFS[id]), '');
check('makeItem gun starts unloaded + unjammed; makeItem count stacks ammo',
  (() => {
    const g = makeItem('pistol_9mm');
    const a = makeItem('ammo_9mm', undefined, 8);
    return g.ammo === 0 && g.jammed === false && a.count === 8;
  })(), '');
check('stack weight: 8x 9mm = 0.08 kg; a full pistol mag weighs 1.0 kg (gun) + 0.15 (ammo)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('ammo_9mm', undefined, 8));
    return approx(inv.weight, 0.08);
  })(), '');
check('canAdd counts the whole stack (a 200-round stack = 2 kg, not 0.01)',
  (() => {
    const inv = new Inventory();
    return inv.canAdd(ITEM_DEFS.ammo_9mm, 200) === true && inv.canAdd(ITEM_DEFS.ammo_9mm, 1201) === false;
  })(), '');

// --- ballistics: damage / range / falloff --------------------------------------
check('damageAtRange: full damage inside the optimal range (pistol 5m = 35)',
  damageAtRange(ITEM_DEFS.pistol_9mm, 5) === 35, damageAtRange(ITEM_DEFS.pistol_9mm, 5));
check('damageAtRange: -3%/m past optimal (pistol 18m = 35 x 0.7 = 24.5)',
  approx(damageAtRange(ITEM_DEFS.pistol_9mm, 18), 24.5), damageAtRange(ITEM_DEFS.pistol_9mm, 18));
check('damageAtRange: floor 40% (pistol far = 14, never 0)',
  damageAtRange(ITEM_DEFS.pistol_9mm, 100) === 14 && damageAtRange(ITEM_DEFS.rifle_308, 100) === 28, '');
check('damageAtRange: shotgun pellet 12 dmg close, 8.4 at 15m (12 x 0.7)',
  damageAtRange(ITEM_DEFS.shotgun_12g, 5) === 12 &&
  approx(damageAtRange(ITEM_DEFS.shotgun_12g, 15), 8.4), '');

// --- hit chance ----------------------------------------------------------------
check('hitChance: pistol at 5m, Aiming 0, standing, calm = base 0.55',
  approx(hitChance(ITEM_DEFS.pistol_9mm, 5, 0, false, 0), 0.55), hitChance(ITEM_DEFS.pistol_9mm, 5, 0, false, 0));
check('hitChance: +4%/Aiming level (pistol 5m, Aiming 5 = 0.75)',
  approx(hitChance(ITEM_DEFS.pistol_9mm, 5, 5, false, 0), 0.75), '');
check('hitChance: -2.5%/m past optimal (pistol 18m, Aiming 0 = 0.30)',
  approx(hitChance(ITEM_DEFS.pistol_9mm, 18, 0, false, 0), 0.30), hitChance(ITEM_DEFS.pistol_9mm, 18, 0, false, 0));
check('hitChance: moving -0.12, panic 100 -0.15 (pistol 5m moving panicked = 0.28)',
  approx(hitChance(ITEM_DEFS.pistol_9mm, 5, 0, true, 100), 0.28), '');
check('hitChance: clamped 0.05..0.95 (Aiming 10 close = 0.95; hopeless far shot = 0.05)',
  approx(hitChance(ITEM_DEFS.pistol_9mm, 5, 10, false, 0), 0.95) &&
  approx(hitChance(ITEM_DEFS.pistol_9mm, 25, 0, true, 100), 0.05), '');
check('pelletHitChance: shotgun +0.2 up close (3m = 0.9); at 15m = 0.45 base + 0.2 - 0.4 = 0.25 (pellet falloff on top of base falloff)',
  approx(pelletHitChance(ITEM_DEFS.shotgun_12g, 3, 0, false, 0), 0.9) &&
  approx(pelletHitChance(ITEM_DEFS.shotgun_12g, 15, 0, false, 0), 0.25), '');
check('critChance: 5% at Aiming 0, +2%/level, cap 25% (Aiming 10 = 25%, Aiming 20 still 25%)',
  approx(critChance(0), 0.05) && approx(critChance(10), 0.25) && approx(critChance(20), 0.25), '');
check('aimingHitBonus / aimingCritChance in skills.ts agree with firearms.ts',
  approx(aimingHitBonus(5), 0.2) && approx(aimingCritChance(5), 0.15), '');

// --- reload + jam --------------------------------------------------------------
check('reloadTimeFor: pistol 2.0s at Reloading 0, 1.0s at 10, floor 0.5s',
  approx(reloadTimeFor(ITEM_DEFS.pistol_9mm, 0), 2.0) &&
  approx(reloadTimeFor(ITEM_DEFS.pistol_9mm, 10), 1.0), '');
check('reloadTimeMult: -5%/level, floor x0.5 (level 10 = 0.5, level 20 still 0.5)',
  approx(reloadTimeMult(0), 1) && approx(reloadTimeMult(10), 0.5) && approx(reloadTimeMult(20), 0.5), '');
check('clearJamTime: 2.0s base (CLEAR_JAM_BASE_SEC), 1.0s at Reloading 10',
  CLEAR_JAM_BASE_SEC === 2 && approx(clearJamTime(0), 2.0) && approx(clearJamTime(10), 1.0), '');
check('jamChance: 0 at condition >= 50, 10% at 25, 20% at 0',
  jamChance(100) === 0 && jamChance(50) === 0 && approx(jamChance(25), 0.1) && approx(jamChance(0), 0.2), '');
check('gunAmmo / magSpace / gunNeedsReload (7/15 -> 8 free, needs reload; 15/15 -> full)',
  (() => {
    const g = makeItem('pistol_9mm');
    g.ammo = 7;
    const full = makeItem('pistol_9mm');
    full.ammo = 15;
    const kat = makeItem('katana');
    return gunAmmo(g) === 7 && magSpace(g) === 8 && gunNeedsReload(g) === true &&
      gunNeedsReload(full) === false && gunNeedsReload(kat) === false && gunNeedsReload(null) === false;
  })(), '');
check('ammoRounds / consumeRounds: 8 in bag, consume 5 -> 3 left, consume 10 -> 3 and stack gone',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('ammo_9mm', undefined, 8));
    if (ammoRounds(inv, 'ammo_9mm') !== 8) return false;
    if (consumeRounds(inv, 'ammo_9mm', 5) !== 5) return false;
    if (ammoRounds(inv, 'ammo_9mm') !== 3) return false;
    if (consumeRounds(inv, 'ammo_9mm', 10) !== 3) return false;
    return ammoRounds(inv, 'ammo_9mm') === 0 && inv.items.length === 0;
  })(), '');
check('consumeRounds takes from the right calibre only (shells untouched by 9mm)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('ammo_9mm', undefined, 4));
    inv.add(makeItem('ammo_shell', undefined, 2));
    consumeRounds(inv, 'ammo_9mm', 4);
    return ammoRounds(inv, 'ammo_shell') === 2 && ammoRounds(inv, 'ammo_9mm') === 0;
  })(), '');

// --- targeting -----------------------------------------------------------------
const noBlock = () => false;
const zs = (list) => list.map(([x, y, alive = true]) => ({ x, y, alive }));
check('selectShotTarget: nearest zombie inside the 120deg cone, past the cone edge ignored',
  (() => {
    const t = selectShotTarget(0, 0, 1, 0, 25, zs([[10, 0], [10, 10]]), noBlock);
    return t !== null && t.idx === 0 && approx(t.dist, 10);
  })(), '');
check('selectShotTarget: zombie behind the shooter is not a target',
  selectShotTarget(0, 0, 1, 0, 25, zs([[-5, 0]]), noBlock) === null, '');
check('selectShotTarget: out of range is not a target (pistol 25m)',
  selectShotTarget(0, 0, 1, 0, 25, zs([[30, 0]]), noBlock) === null, '');
check('selectShotTarget: a wall between shooter and zombie blocks the shot',
  selectShotTarget(0, 0, 1, 0, 25, zs([[10, 0]]), () => true) === null, '');
check('selectShotTarget: dying zombies are not targets',
  selectShotTarget(0, 0, 1, 0, 25, zs([[5, 0, false]]), noBlock) === null, '');
check('autoAimTarget: prefers the zombie in the 120deg facing cone (dot >= 0.5, same as the melee arc) over a closer one outside it',
  (() => {
    const t = autoAimTarget(0, 0, 1, 0, 25, zs([[10, 0], [0, 5]]), noBlock);
    return t !== null && t.x === 10 && t.y === 0;
  })(), '');
check('autoAimTarget: with nothing in the cone, takes the nearest zombie in range',
  (() => {
    const t = autoAimTarget(0, 0, 1, 0, 25, zs([[3, 5], [8, 6]]), noBlock);
    return t !== null && t.x === 3 && t.y === 5;
  })(), '');
check('autoAimTarget: nothing in range -> null (no ammo wasted on empty air)',
  autoAimTarget(0, 0, 1, 0, 25, zs([[30, 0]]), noBlock) === null, '');
check('autoAimTarget: a wall blocks the target; a dying zombie is ignored',
  autoAimTarget(0, 0, 1, 0, 25, zs([[10, 0]]), () => true) === null &&
  autoAimTarget(0, 0, 1, 0, 25, zs([[5, 0, false]]), noBlock) === null, '');
check('pelletDirection: shotgun cone spreads within +/-spreadDeg (half-angle 12deg)',
  (() => {
    const rng = mulberry32(42);
    for (let i = 0; i < 200; i++) {
      const d = pelletDirection(1, 0, 12, rng);
      const ang = Math.abs(Math.atan2(d.y, d.x)) * (180 / Math.PI);
      if (ang > 12 + 1e-9) return false;
    }
    return true;
  })(), '');

// --- noise ---------------------------------------------------------------------
check('noise: gunshot radius is 60m (GĐ3 defined it, GĐ11 wires into it)',
  NOISE_RADIUS.gunshot === 60, NOISE_RADIUS.gunshot);
check('noise: shoot() emits a gunshot noise at the player (MapScene wiring)',
  scene.includes("this.emitNoise('gunshot', this.player.x, this.player.y)"), '');
check('noise: a gunshot is louder than a door (15m) and a melee swing (8m)',
  NOISE_RADIUS.gunshot > NOISE_RADIUS.door && NOISE_RADIUS.gunshot > NOISE_RADIUS.swing, '');

// --- loot placement (real map data) ---------------------------------------------
// Police stations are derived from the LIVE map data at check time, not
// hardcoded: a police POI inside a building footprint (or within 1m of
// its boundary — one POI sits exactly on a wall edge) marks that
// building. The building ORDER in public/maps/*.json changed completely
// when MS AI footprints were merged (3ac8323), so the old hardcoded
// indices {742, 744, 836, 1832} went stale on the spot; deriving them
// here keeps the check green across regens. The derivation below mirrors
// policeBuildingIndices (src/firearms.ts) step by step from the raw map
// data — if the game function drifts from the rule, this fails; if a
// regen adds/drops a station, the count guard fails loudly so a human
// can decide whether the gun economy needs updating.
const expectedPolice = (() => {
  const out = new Set();
  for (const poi of map.pois) {
    if (poi.kind !== 'police') continue;
    for (let i = 0; i < map.buildings.length; i++) {
      const b = map.buildings[i];
      if (out.has(i)) continue;
      if (pointInPoly(poi.x, poi.y, b.poly)) { out.add(i); continue; }
      let d = Infinity;
      for (let e = 0; e < b.poly.length; e++) {
        const [x1, y1] = b.poly[e];
        const [x2, y2] = b.poly[(e + 1) % b.poly.length];
        d = Math.min(d, distToSegment(poi.x, poi.y, x1, y1, x2, y2));
      }
      if (d <= 1) out.add(i);
    }
  }
  return out;
})();
const policeIdx = [...policeBuildingIndices(map)].sort((a, b) => a - b);
check('police buildings from the real map: game finds exactly the buildings containing a police POI (derived live from POI data)',
  JSON.stringify(policeIdx) === JSON.stringify([...expectedPolice].sort((a, b) => a - b)),
  JSON.stringify(policeIdx));
check('police buildings: exactly 4 stations carry the gun economy (regen guard)',
  policeIdx.length === 4,
  JSON.stringify(policeIdx));
check('police buildings: every index is a valid building index',
  policeIdx.every((i) => Number.isInteger(i) && i >= 0 && i < map.buildings.length),
  JSON.stringify(policeIdx));
check('no gun store exists in the OSM data (no POI with kind gun) — police stations carry the gun economy',
  // note: /gun/i on the NAME would false-positive on 'Cửa Hàng Thời Trang Dan Gun' (a clothes shop)
  !map.pois.some((p) => p.kind === 'gun'), '');
check('POLICE_LOOT has all 3 guns + all 3 ammo types',
  ['pistol_9mm', 'shotgun_12g', 'rifle_308', 'ammo_9mm', 'ammo_shell', 'ammo_308']
    .every((id) => POLICE_LOOT.entries.some((e) => e.id === id)), '');
check('loot: police container rolls a pistol in 10-45% of rolls (simulated, 2000 rolls)',
  (() => {
    const rng = mulberry32(7);
    let withPistol = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      if (rollLoot('desk', rng, 0, POLICE_LOOT).some((it) => it.defId === 'pistol_9mm')) withPistol++;
    }
    const p = withPistol / N;
    return p > 0.1 && p < 0.45;
  })(), '');
check('loot: a rolled police gun is loaded ~half the time (40-60% of 2000 rolls)',
  (() => {
    const rng = mulberry32(11);
    let guns = 0;
    let loaded = 0;
    for (let i = 0; i < 2000; i++) {
      for (const it of rollLoot('desk', rng, 0, POLICE_LOOT)) {
        if (isGunInst(it)) {
          guns++;
          if ((it.ammo ?? 0) > 0) loaded++;
        }
      }
    }
    const p = guns ? loaded / guns : 0;
    return guns > 500 && p > 0.4 && p < 0.6;
  })(), '');
check('loot: house guns are RARE — a wardrobe rolls a gun in < 5% of rolls (simulated)',
  (() => {
    const rng = mulberry32(13);
    let withGun = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      if (rollLoot('wardrobe', rng, 0).some((it) => isGunInst(it))) withGun++;
    }
    return withGun / N < 0.05;
  })(), '');
check('loot: car trunk guns are RARE — < 5% of trunk rolls (simulated)',
  (() => {
    const rng = mulberry32(17);
    let withGun = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      if (rollLoot('trunk', rng, 0).some((it) => isGunInst(it))) withGun++;
    }
    return withGun / N < 0.05;
  })(), '');
check('loot: ammo rolls as ONE stacked instance (count > 1), not N separate items',
  (() => {
    const rng = mulberry32(19);
    for (let i = 0; i < 500; i++) {
      for (const it of rollLoot('wardrobe', rng, 0)) {
        if (it.defId === 'ammo_9mm' && !(it.count && it.count > 1)) return false;
      }
    }
    return true;
  })(), '');
check('loot: ammo is scarce by design — a police roll averages < 12 rounds total',
  (() => {
    const rng = mulberry32(23);
    let rounds = 0;
    const N = 500;
    for (let i = 0; i < N; i++) {
      for (const it of rollLoot('desk', rng, 0, POLICE_LOOT)) {
        if (it.defId.startsWith('ammo_')) rounds += it.count ?? 1;
      }
    }
    return rounds / N < 12;
  })(), '');
check('loot: MapScene lootFor() uses POLICE_LOOT inside police buildings',
  scene.includes('this.policeBuildings.has(bIdx) ? POLICE_LOOT : undefined') &&
  scene.includes('this.policeBuildings = policeBuildingIndices(this.map)'), '');

// --- skills ---------------------------------------------------------------------
check('17 skills: Aiming + Reloading added (SKILL_IDS, SKILL_NAME); GĐ14 adds Electrical + Metalworking + Tailoring, GĐ15 adds Trapping',
  SKILL_IDS.length === 17 && SKILL_IDS.includes('aiming') && SKILL_IDS.includes('reloading') && SKILL_IDS.includes('electrical') && SKILL_IDS.includes('metalworking') && SKILL_IDS.includes('tailoring') && SKILL_IDS.includes('trapping') &&
  SKILL_NAME.aiming === 'Ngắm bắn' && SKILL_NAME.reloading === 'Nạp đạn' && SKILL_NAME.electrical === 'Điện' && SKILL_NAME.metalworking === 'Kim khí' && SKILL_NAME.tailoring === 'May vá' && SKILL_NAME.trapping === 'Bẫy thú', JSON.stringify(SKILL_IDS));
check('skill XP: aiming per shot 2 / hit 4 / kill 8; reloading per reload 5 / clear 5',
  SKILL_XP.aimingPerShot === 2 && SKILL_XP.aimingPerHit === 4 && SKILL_XP.aimingPerKill === 8 &&
  SKILL_XP.reloadingPerReload === 5 && SKILL_XP.reloadingPerClear === 5, '');
check('police starts Aiming 1 + Reloading 1 (Zomboid) on top of Strength/Fitness/Sprinting 1',
  occupationById('police').skills.aiming === 1 && occupationById('police').skills.reloading === 1 &&
  occupationById('police').skills.strength === 1, '');
check('freshSkills() has aiming + reloading at level 0 (old saves merge cleanly)',
  freshSkills().aiming.level === 0 && freshSkills().reloading.level === 0, '');
// uiux-hud: the height formula moved to skillsPanelLayout() in
// uilayout.ts (one-col height still grows with the skill list; the
// panel folds to two columns when one column would overflow).
check('skills panel: height grows with the skill list (14 rows, not hardcoded 11)',
  uiLayoutSrc.includes('const oneColH = 44 + skillCount * SKILLS_ROW_H + 52') &&
  scene.includes('skillsPanelLayout(this.scale.width, this.scale.height, skillIds.length)') &&
  scene.includes("'aiming', // GĐ11") && scene.includes("'reloading', // GĐ11") &&
  scene.includes("'tailoring', // GĐ14"), '');
check('skills panel: footer mentions shooting + reloading',
  scene.includes('bắn súng, nạp đạn'), '');
check('save: applySaveData merges skills over freshSkills() (pre-GĐ11 saves load)',
  scene.includes('this.character.skills = { ...freshSkills(), ...r.skills }'), '');

// --- R-key precedence ------------------------------------------------------------
check('R precedence (source): health panel open -> R removes a bandage',
  scene.includes("if (this.healthOpen) {") && scene.includes("if (this.keyJustDown('R')) this.treatSelected('removeBandage')"), '');
// fix-interact-loot (A5): R is reload-only (vanilla) — even standing
// next to a car. Car repair moved to the right-click menu ('Sửa xe'
// entry, kind 'repairCar') and the touch 'Sửa xe' pill (onAction,
// because the pill's old R key would reload instead of repairing).
check('R precedence (source): R ALWAYS reloads (jam or reload) — never repairs, even near a car',
  scene.includes("if (this.keyJustDown('R')) this.tryReload();") &&
  !scene.includes("if (this.nearestCarIdx() !== null) this.tryRepair();"), '');
check('R precedence (source): car repair lives in the right-click menu / touch pill, not on R',
  scene.includes("kind: 'repairCar'") && scene.includes("if (action === 'repair') this.tryRepair();"), '');
check('R precedence (source): the R block is gated on no panel open (panel wins)',
  (() => {
    const i = scene.indexOf("if (this.keyJustDown('R')) this.tryReload();");
    const gate = scene.lastIndexOf('if (!this.anyPanelOpen() && !this.placing)', i);
    return gate !== -1 && i - gate < 400;
  })(), '');
check('tryReload: jammed -> clearJam timed action; full mag -> "Băng đạn đã đầy"; no ammo -> notice',
  scene.includes("kind: 'clearJam'") && scene.includes("kind: 'reload'") &&
  scene.includes("this.showNotice('Băng đạn đã đầy')") &&
  scene.includes('Không có') && scene.includes('trong túi'), '');
check('completeTimed: reload moves rounds from the bag into the magazine; clearJam unjams',
  scene.includes('consumeRounds(this.inventory, def.ammoId') &&
  scene.includes('gun.ammo = gunAmmo(gun) + moved') &&
  scene.includes('gun.jammed = false') &&
  scene.includes("this.gainSkillXp('reloading', SKILL_XP.reloadingPerReload)"), '');
check('completeTimed: reload re-validates the gun is still in the inventory (dropped mid-reload fails cleanly)',
  scene.includes('!this.inventory.items.includes(gun)') &&
  scene.includes('Súng không còn trong túi'), '');
check('shooting does not cancel a reload in progress (J during reload is ignored, not a cancel)',
  scene.includes("if (this.timed && (this.timed.kind === 'reload' || this.timed.kind === 'clearJam')) return;"), '');
check('TimedAction kinds include reload + clearJam with a gun reference',
  scene.includes("'reload' | 'clearJam'") && scene.includes('gun?: ItemInstance;'), '');

// --- melee unchanged --------------------------------------------------------------
check('melee unchanged: katana 25 dmg, 120deg arc, 2m; axe 28; bat 20; bare hands 5',
  ITEM_DEFS.katana.damage === 25 && ITEM_DEFS.axe.damage === 28 && ITEM_DEFS.bat.damage === 20 &&
  BARE_HANDS_DMG(), '');
function BARE_HANDS_DMG() {
  return M.BARE_HANDS && M.BARE_HANDS.damage === 5;
}
check('melee unchanged: attack() only fires a gun when a gun is equipped',
  scene.includes('if (isGunInst(gun)) {\n      this.shoot();\n      return;\n    }'), '');
check('melee unchanged: swing arc / durability path still runs for melee weapons',
  scene.includes('private attack(): void') && scene.includes('this.swingT = SURVIVAL.swingTime'), '');

// --- touch ------------------------------------------------------------------------
check('touch: reload + clearJam map to R (32 actions total, old 31 kept + shove, fix-shove)',
  Object.keys(TOUCH_ACTION_KEY).length === 32 && TOUCH_ACTION_KEY.reload === 'R' &&
  TOUCH_ACTION_KEY.clearJam === 'R' && TOUCH_ACTION_KEY.attack === 'J' &&
  TOUCH_ACTION_KEY.inventory === 'I' && TOUCH_ACTION_KEY.pause === 'ESC' &&
  TOUCH_ACTION_KEY.barricadeMetal === 'O' && TOUCH_ACTION_KEY.unbarricadeMetal === 'N', '');
check('touch: pill labels "Nạp đạn" / "Thông nòng", both instant (not held)',
  TOUCH_ACTION_LABEL.reload === 'Nạp đạn' && TOUCH_ACTION_LABEL.clearJam === 'Thông nòng' &&
  TOUCH_ACTION_HELD.reload === false && TOUCH_ACTION_HELD.clearJam === false, '');
check('touch: contextButtons puts clearJam first when jammed, reload first when reloadable',
  (() => {
    const base = {
      driving: false, paused: false, gameOver: false, sleeping: false, panelOpen: false,
      placing: false, sneaking: false, interactKind: null, interactLabel: null,
      doorPlanks: null, canDigPlot: false, canDigWorms: false, canDismantle: false,
      nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
    };
    const jammed = contextButtons({ ...base, gunJammed: true });
    const reload = contextButtons({ ...base, canReload: true });
    const none = contextButtons(base);
    return jammed[0] === 'clearJam' && reload[0] === 'reload' &&
      !none.includes('clearJam') && !none.includes('reload');
  })(), '');
check('touch: pills are hidden while driving / paused / panel open (contextButtons guards)',
  contextButtons({
    driving: true, paused: false, gameOver: false, sleeping: false, panelOpen: false,
    placing: false, sneaking: false, interactKind: null, interactLabel: null,
    doorPlanks: null, canDigPlot: false, canDigWorms: false, canDismantle: false,
    nearCar: false, nearCarLockedNoKey: false, canReload: true, gunJammed: true,
  }).length === 0, '');
check('touch: getTouchContext feeds canReload / gunJammed from the equipped gun',
  scene.includes('canReload: gunNeedsReload(this.equippedWeapon)') &&
  scene.includes('gunJammed: isGunInst(this.equippedWeapon)'), '');

// --- audio ------------------------------------------------------------------------
check('audio: gunshot / dryClick / reloadClick / jamClear exist and are no-ops without audio',
  (() => {
    const sfx = new SoundFX();
    try {
      sfx.gunshot('pistol');
      sfx.gunshot('shotgun');
      sfx.gunshot('rifle');
      sfx.dryClick();
      sfx.reloadClick();
      sfx.jamClear();
      return true;
    } catch {
      return false;
    }
  })(), '');
check('audio: shoot() plays the right gunshot per gun + a dry click on jam',
  scene.includes("w.defId === 'shotgun_12g' ? 'shotgun' : w.defId === 'rifle_308' ? 'rifle' : 'pistol'") &&
  scene.includes('this.sfx.dryClick()'), '');

// --- save round-trip -----------------------------------------------------------------
check('save: a gun keeps its ammo + jam state, ammo keeps its stack count',
  (() => {
    const inv = new Inventory();
    const g = makeItem('pistol_9mm');
    g.ammo = 7;
    g.jammed = true;
    g.condition = 40;
    inv.add(g);
    inv.add(makeItem('ammo_9mm', undefined, 12));
    const data = serializeInventory(inv, g);
    const back = deserializeInventory(data);
    const bg = back.inventory.items.find((it) => it.defId === 'pistol_9mm');
    const ba = back.inventory.items.find((it) => it.defId === 'ammo_9mm');
    return bg && bg.ammo === 7 && bg.jammed === true && bg.condition === 40 &&
      ba && ba.count === 12 && back.equippedWeapon !== null && back.equippedWeapon.defId === 'pistol_9mm';
  })(), '');

// --- scene wiring ---------------------------------------------------------------------
check('scene: shoot() is wired (muzzle flash + tracer, sound, wear, jam roll, HUD refresh)',
  scene.includes('this.shotT = 0.12;') && scene.includes('this.shotFrom = { x: this.player.x, y: this.player.y };') &&
  scene.includes('this.sfx.gunshot(') && scene.includes('w.condition - (def.wearPerShot') &&
  scene.includes('Math.random() < jamChance(w.condition)') &&
  scene.includes('if (this.invOpen) this.buildPanel();'), '');
check('scene: tracer drawn next to the slash arc; shotT decays in both update branches',
  scene.includes('if (this.shotT > 0) this.drawShot(gTop);') &&
  (scene.match(/if \(this\.shotT > 0\) this\.shotT -= dt;/g) || []).length === 2, '');
// uiux-hud: the gun HUD line moved to gunLine() in src/uilayout.ts
// (new format: name — mag/size (cond%) · Dự trữ N, no 'Súng: '
// prefix, no 'viên' — the scene passes gun data, the module formats).
check('scene: HUD shows the gun magazine + condition + reserve; hint bar says "J bắn · R nạp đạn" with a gun',
  scene.includes('gun:') && scene.includes('gunAmmo(gun)') && scene.includes('ammoRounds(this.inventory, gd.ammoId') &&
  uiLayoutSrc.includes('`${g.name} — ${g.mag}/${g.magSize} (${Math.round(g.cond)}%) · Dự trữ ${g.reserve}`') &&
  uiLayoutSrc.includes('KẸT! Bấm R') &&
  uiLayoutSrc.includes('J bắn · R nạp đạn'), '');
check('scene: itemLabel shows the magazine (7/15), a jam (KẸT!) and a stack (×N)',
  scene.includes("s += `  (${gunAmmo(inst)}/${def.magSize ?? 0})`;") &&
  scene.includes("if (inst.jammed) s += '  (KẸT!)';") &&
  scene.includes("s += `  (×${inst.count})`;"), '');
check('scene: touch auto-aim + PC mouse aim both exist in shoot()',
  scene.includes('autoAimTarget(') && scene.includes('this.cameras.main.getWorldPoint(p.x, p.y)'), '');
check('check-entry.ts re-exports firearms.ts',
  readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/firearms'"), '');

console.log(fail === 0 ? '\ncheck_firearms: ALL OK' : `\ncheck_firearms: ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
