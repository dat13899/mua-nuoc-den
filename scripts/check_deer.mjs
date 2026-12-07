// GĐ75 deer self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits unchanged;
// traps untouched; deer meat is the existing meat_raw and cooks
// through the existing cook_meat recipe; knives already exist), the
// deer model (spawn preference for open grass, flee/wander step via
// the shared AnimalSpec, butcher yield), the new items + the
// leather-coat recipe, the scene wiring (spawn / tick / melee /
// shot / run-over / butcher pill + timed action / drawing) and the
// save contract (deer are ambient wildlife — NOT saved; an old save
// loads and gets a fresh full population). Run: node scripts/check_deer.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'deer-bundle.mjs');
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

const {
  // GĐ75 module under test
  DEER_HP, DEER_FLEE_RADIUS, DEER_FLEE_RADIUS_SNEAK, DEER_ZOMBIE_FLEE_RADIUS,
  DEER_FLEE_SPEED, DEER_WANDER_SPEED, DEER_CALM_RADIUS, DEER_CALM_TIME_SEC,
  DEER_SPAWN_MIN_PLAYER_DIST, DEER_RESPAWN_MIN_PLAYER_DIST,
  DEER_RESPAWN_INTERVAL_SEC, DEER_BUTCHER_TIME_SEC, DEER_BUTCHER_MEAT, DEER_BUTCHER_HIDE,
  DEER_CARCASS_CAP, DEER_OPEN_GRASS_RADIUS, DEER_SPEC, RABBIT_SPEC,
  // GĐ79: adults no longer spawn scattered 2/zone — they spawn as
  // ONE herd (1 buck + 2-3 does); the herd count replaces the old
  // DEER_COUNT_PER_ZONE (removed, see check_herd.mjs).
  HERD_COUNT_PER_ZONE, HERD_DOES_MIN, HERD_DOES_MAX,
  deerThreat, tickDeer, tickRabbit, butcherDeerYield, butcherRabbitYield,
  findButcherKnife, pickRabbitSpawn,
  // GĐ74 rabbits (must be unchanged)
  RABBIT_HP, RABBIT_FLEE_RADIUS, RABBIT_FLEE_RADIUS_SNEAK, RABBIT_ZOMBIE_FLEE_RADIUS,
  RABBIT_FLEE_SPEED, RABBIT_WANDER_SPEED, RABBIT_CALM_RADIUS, RABBIT_CALM_TIME_SEC,
  RABBIT_COUNT_PER_ZONE, RABBIT_BUTCHER_TIME_SEC, RABBIT_BUTCHER_MEAT, RABBIT_BUTCHER_HIDE,
  // audit: the things GĐ75 reuses (must already exist, unchanged)
  TRAP_ANIMALS, trapAnimalById, COOK_RECIPES, ITEM_DEFS, BARE_HANDS,
  recipeById, canCraft, freshSkills, makeItem, Inventory,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trappingSrc = readFileSync('src/trapping.ts', 'utf8');

// --- audit: what GĐ75 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5, 5/zone, butcher 8s, yield 2+1)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_COUNT_PER_ZONE === 5 &&
  RABBIT_BUTCHER_TIME_SEC === 8 && RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1 &&
  RABBIT_FLEE_RADIUS === 12 && RABBIT_FLEE_RADIUS_SNEAK === 6 && RABBIT_ZOMBIE_FLEE_RADIUS === 8 &&
  RABBIT_WANDER_SPEED === 0.8 && RABBIT_CALM_RADIUS === 20 && RABBIT_CALM_TIME_SEC === 3,
  `${RABBIT_HP}/${RABBIT_FLEE_SPEED}/${RABBIT_COUNT_PER_ZONE}`);
check('audit: rabbit step still uses rabbit numbers (tickRabbit wrapper — a rabbit moves at most 5.5 m/s)',
  (() => {
    const r = {
      id: 1, x: 0, y: 0, hp: RABBIT_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
    };
    const fled = tickRabbit(r, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && r.state === 'flee' && r.x < 0 && Math.abs(r.x) <= RABBIT_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('audit: rabbit butcher yield still flat 2 meat + 1 hide, pouch recipe still exists',
  (() => {
    const y = butcherRabbitYield();
    const r = recipeById('sew_rabbit_pouch');
    return y.meat === 2 && y.hide === 1 && !!r && r.result.id === 'bag_hide' &&
      ITEM_DEFS.bag_hide?.capacity === 4;
  })(),
  '');
check('audit: GĐ15 trap rabbit still gives 2 abstract meat (traps untouched, no live-deer entity there)',
  trapAnimalById('rabbit').meat === 2 && TRAP_ANIMALS.find((a) => a.id === 'rabbit')?.meat === 2 &&
  !trappingSrc.includes('Deer') && !trappingSrc.includes('deerCarcass'),
  '');
check('audit: deer meat is the existing meat_raw, cooked by the existing cook_meat recipe',
  (() => {
    const r = COOK_RECIPES.find((x) => x.id === 'cook_meat');
    return !!r && r.ingredients.some((i) => i.id === 'meat_raw' && i.count === 1) && r.result.id === 'meat_cooked';
  })(),
  '');
check('audit: knives already exist for butchering (kitchen 12 dmg, forged-steel 18 dmg)',
  ITEM_DEFS.knife?.damage === 12 && ITEM_DEFS.knife_steel?.damage === 18,
  `${ITEM_DEFS.knife?.damage}/${ITEM_DEFS.knife_steel?.damage}`);
check('audit: firearms already exist with the damage the deer HP is tuned against (pistol 35, rifle 70, shotgun 12 x 6 pellets)',
  ITEM_DEFS.pistol_9mm?.damage === 35 && ITEM_DEFS.rifle_308?.damage === 70 &&
  ITEM_DEFS.shotgun_12g?.damage === 12 && ITEM_DEFS.shotgun_12g?.pellets === 6,
  `${ITEM_DEFS.pistol_9mm?.damage}/${ITEM_DEFS.rifle_308?.damage}/${ITEM_DEFS.shotgun_12g?.damage}x${ITEM_DEFS.shotgun_12g?.pellets}`);

// --- constants: the deer table ---------------------------------------------
check('deer: HP 40, flee 7.0 m/s — FASTER than a sprinting player (6.5), so you cannot run it down on foot',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 && DEER_FLEE_SPEED > 6.5,
  DEER_FLEE_SPEED);
check('deer: flee radius 18m walking, 10m sneaking, 10m vs zombies; calm at 25m after 3s',
  DEER_FLEE_RADIUS === 18 && DEER_FLEE_RADIUS_SNEAK === 10 &&
  DEER_ZOMBIE_FLEE_RADIUS === 10 && DEER_CALM_RADIUS === 25 && DEER_CALM_TIME_SEC === 3,
  `${DEER_FLEE_RADIUS}/${DEER_FLEE_RADIUS_SNEAK}/${DEER_ZOMBIE_FLEE_RADIUS}`);
check('deer: adults spawn as ONE herd (1 buck + 2-3 does — GĐ79), butcher 20s, yield 6 meat + 1 hide, carcass cap 10, open-grass ring 8m',
  HERD_COUNT_PER_ZONE === 1 && HERD_DOES_MIN === 2 && HERD_DOES_MAX === 3 &&
  DEER_BUTCHER_TIME_SEC === 20 &&
  DEER_BUTCHER_MEAT === 6 && DEER_BUTCHER_HIDE === 1 && DEER_CARCASS_CAP === 10 &&
  DEER_OPEN_GRASS_RADIUS === 8,
  `${HERD_COUNT_PER_ZONE}/${HERD_DOES_MIN}-${HERD_DOES_MAX}/${DEER_BUTCHER_TIME_SEC}`);
check('deer: wander speed 1.2 m/s (a slow graze, faster than a rabbit hop)',
  DEER_WANDER_SPEED === 1.2, DEER_WANDER_SPEED);
check('deer: spawn keeps 60m from the player, respawn trickle every 30s, also 60m out of sight',
  DEER_SPAWN_MIN_PLAYER_DIST === 60 && DEER_RESPAWN_MIN_PLAYER_DIST === 60 &&
  DEER_RESPAWN_INTERVAL_SEC === 30,
  `${DEER_SPAWN_MIN_PLAYER_DIST}/${DEER_RESPAWN_INTERVAL_SEC}`);

// --- deer vs rabbit: rarer, warier, faster, tougher, richer -----------------
check('deer vs rabbit: one herd per zone (not 5 scattered), warier (18 > 12m, 10 > 6m sneaking), faster (7.0 > 5.5)',
  HERD_COUNT_PER_ZONE === 1 && HERD_COUNT_PER_ZONE < RABBIT_COUNT_PER_ZONE &&
  DEER_FLEE_RADIUS > RABBIT_FLEE_RADIUS &&
  DEER_FLEE_RADIUS_SNEAK > RABBIT_FLEE_RADIUS_SNEAK &&
  DEER_FLEE_SPEED > RABBIT_FLEE_SPEED,
  '');
check('deer vs rabbit: tougher (40 > 10 HP), longer butcher (20 > 8s), more meat (6 > 2)',
  DEER_HP > RABBIT_HP && DEER_BUTCHER_TIME_SEC > RABBIT_BUTCHER_TIME_SEC &&
  DEER_BUTCHER_MEAT > RABBIT_BUTCHER_MEAT,
  '');
check('deer vs rabbit: the shared step really is shared — same spec shape, different numbers (GĐ80: grazeChance is an OPTIONAL field — deer have it, rabbits do not, so the base keys still match)',
  DEER_SPEC.fleeSpeed === DEER_FLEE_SPEED && RABBIT_SPEC.fleeSpeed === RABBIT_FLEE_SPEED &&
  DEER_SPEC.fleeRadius === DEER_FLEE_RADIUS && RABBIT_SPEC.fleeRadius === RABBIT_FLEE_RADIUS &&
  Object.keys(DEER_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') ===
    Object.keys(RABBIT_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') &&
  DEER_SPEC.grazeChance === 0.4 && RABBIT_SPEC.grazeChance === undefined,
  '');

// --- HP tuning: the rifle is the deer gun ------------------------------------
check('tuning: a pistol round (35) does NOT kill a deer (40 HP) — 2 shots; a rifle round (70) kills in 1',
  ITEM_DEFS.pistol_9mm.damage < DEER_HP && ITEM_DEFS.pistol_9mm.damage * 2 >= DEER_HP &&
  ITEM_DEFS.rifle_308.damage >= DEER_HP,
  '');
check('tuning: a close shotgun blast (6 x 12 = 72) kills in 1; a knife (12) takes 4 hits, an axe (28) takes 2',
  ITEM_DEFS.shotgun_12g.damage * ITEM_DEFS.shotgun_12g.pellets >= DEER_HP &&
  ITEM_DEFS.knife.damage * 3 < DEER_HP && ITEM_DEFS.knife.damage * 4 >= DEER_HP &&
  ITEM_DEFS.axe.damage < DEER_HP && ITEM_DEFS.axe.damage * 2 >= DEER_HP,
  '');
check('tuning: bare hands (5) take 8 hits — effectively unkillable by hand before it flees',
  BARE_HANDS.damage * 7 < DEER_HP && BARE_HANDS.damage * 8 >= DEER_HP,
  BARE_HANDS.damage);

// --- threat + flee step ------------------------------------------------------
const mkDeer = (x, y) => ({
  id: 1, x, y, hp: DEER_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0, sex: 'doe',
});
check('threat: player inside 18m scares, outside does not; sneaking shrinks it to 10m',
  !!deerThreat(mkDeer(0, 0), 17, 0, false, []) &&
  !deerThreat(mkDeer(0, 0), 19, 0, false, []) &&
  !!deerThreat(mkDeer(0, 0), 9, 0, true, []) &&
  !deerThreat(mkDeer(0, 0), 11, 0, true, []),
  '');
check('threat: a zombie inside 10m scares (but never chases — flee only), outside 10m does not',
  !!deerThreat(mkDeer(0, 0), 100, 100, false, [{ x: 9, y: 0 }]) &&
  !deerThreat(mkDeer(0, 0), 100, 100, false, [{ x: 11, y: 0 }]),
  '');
check('step: a threatened deer flees AWAY from the player, at most 7.0 m/s x dt, and reports fled',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && d.state === 'flee' && d.x < 0 && Math.abs(d.x) <= DEER_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('step: a fleeing deer outruns a fleeing rabbit over the same half-second (7.0 > 5.5 m/s)',
  (() => {
    const d = mkDeer(0, 0);
    const r = {
      id: 1, x: 0, y: 0, hp: RABBIT_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
    };
    tickDeer(d, 0.5, 5, 0, false, [], () => false);
    tickRabbit(r, 0.5, 5, 0, false, [], () => false);
    return Math.abs(d.x) > RABBIT_FLEE_SPEED * 0.5 + 1e-9 && Math.abs(d.x) > Math.abs(r.x);
  })(),
  '');
check('step: an unthreatened deer wanders slowly (never faster than 1.2 m/s)',
  (() => {
    const d = mkDeer(0, 0);
    const before = { x: d.x, y: d.y };
    tickDeer(d, 1, 100, 100, false, [], () => false);
    const moved = Math.hypot(d.x - before.x, d.y - before.y);
    return d.state === 'wander' && moved <= DEER_WANDER_SPEED * 1 + 1e-9;
  })(),
  '');
check('step: a fleeing deer calms down only after 3s beyond 25m (not the instant the player steps back)',
  (() => {
    const d = mkDeer(0, 0);
    tickDeer(d, 0.1, 5, 0, false, [], () => false); // flees
    if (d.state !== 'flee') return false;
    tickDeer(d, 2, 30, 0, false, [], () => false); // 2s calm — not enough
    if (d.state !== 'wander' && d.state === 'flee') {
      tickDeer(d, 2, 30, 0, false, [], () => false); // 4s total — enough
      return d.state === 'wander';
    }
    return false;
  })(),
  '');
check('step: a fleeing deer slides along a wall instead of crossing it',
  (() => {
    const d = mkDeer(0, 0);
    // wall at x < -1: the deer flees west from a player to the east
    tickDeer(d, 1, 5, 0, false, [], (x) => x < -1);
    return d.x >= -1 && d.state === 'flee';
  })(),
  '');
check('step: a deer never attacks (no attack fields, no damage output — flee only)',
  (() => {
    const d = mkDeer(0, 0);
    tickDeer(d, 1, 0.5, 0, false, [], () => false);
    return d.state === 'flee' && !('damage' in d) && !('attackCd' in d);
  })(),
  '');

// --- butchering ---------------------------------------------------------------
check('butcher: yield is flat 6 meat + 1 hide + 2 sinew + 5 bones (B42 venison + a deer hide; GĐ77 adds sinew + bones)',
  (() => {
    const y = butcherDeerYield();
    return y.meat === 6 && y.hide === 1 && y.sinew === 2 && y.bones === 5;
  })(),
  '');
check('butcher: THREE knives count now (kitchen + forged steel + bone knife — GĐ77), no knife means no butcher',
  findButcherKnife((id) => id === 'knife') === 'knife' &&
  findButcherKnife((id) => id === 'knife_steel') === 'knife_steel' &&
  findButcherKnife((id) => id === 'bone_knife') === 'bone_knife' &&
  findButcherKnife(() => false) === null,
  '');

// --- items + coat recipe ------------------------------------------------------
check('item: deer_hide exists (misc, 0.8 kg — 4x a rabbit hide, a deer hide is big)',
  ITEM_DEFS.deer_hide?.kind === 'misc' && ITEM_DEFS.deer_hide?.weight === 0.8,
  JSON.stringify(ITEM_DEFS.deer_hide));
check('item: coat_leather exists (clothing, warmth 4 — warmer than a sweater 3 and a jacket 2, the warmest outer layer)',
  ITEM_DEFS.coat_leather?.kind === 'clothing' && ITEM_DEFS.coat_leather?.warmth === 4 &&
  ITEM_DEFS.coat_leather?.warmth > ITEM_DEFS.sweater?.warmth &&
  ITEM_DEFS.coat_leather?.warmth > ITEM_DEFS.jacket?.warmth,
  JSON.stringify(ITEM_DEFS.coat_leather));
check('item: NO antler item exists (bucks are drawn with antlers only — the game has no mount/trophy system)',
  !ITEM_DEFS.antler && !ITEM_DEFS.deer_antler && !ITEM_DEFS.antlers,
  '');
check('recipe: sew_leather_coat — 1 deer hide + 2 thread, Tailoring 2, 30s, makes coat_leather',
  (() => {
    const r = recipeById('sew_leather_coat');
    return !!r && r.result.id === 'coat_leather' && r.timeSec === 30 &&
      r.skillReq?.skill === 'tailoring' && r.skillReq?.level === 2 &&
      r.ingredients.some((i) => i.id === 'deer_hide' && i.count === 1) &&
      r.ingredients.some((i) => i.id === 'thread' && i.count === 2);
  })(),
  '');
check('recipe: canCraft is ok with hide + 2 thread + Tailoring 2, reports the missing hide without it, and refuses Tailoring 1',
  (() => {
    const r = recipeById('sew_leather_coat');
    const skills = freshSkills();
    skills.tailoring.level = 2;
    const inv = new Inventory();
    inv.add(makeItem('deer_hide'));
    inv.add(makeItem('thread'));
    inv.add(makeItem('thread'));
    const ok = canCraft(r, inv, skills);
    const inv2 = new Inventory();
    inv2.add(makeItem('thread'));
    inv2.add(makeItem('thread'));
    const noHide = canCraft(r, inv2, skills);
    const skills1 = freshSkills();
    skills1.tailoring.level = 1;
    const lowSkill = canCraft(r, inv, skills1);
    return ok.ok && !noHide.ok && noHide.missing.join(' ').includes('Da hươu') && !lowSkill.ok;
  })(),
  '');

// --- scene wiring ---------------------------------------------------------------
check('scene: deer fields exist (deer + carcasses + notice flag + respawn timer)',
  scene.includes('private deer: Deer[] = [];') &&
  scene.includes('private deerCarcasses: DeerCarcass[] = [];') &&
  scene.includes('private deerNoticed = false;') &&
  scene.includes('private deerRespawnT = 0;'),
  '');
check('scene: create() spawns deer right after rabbits (fresh population per zone, incl. loads)',
  scene.includes('this.spawnRabbits();\n    this.spawnDeer();'),
  '');
check('scene: spawnDeer starts a herd on open grass (8m ring) with a plain-grass fallback, 60m from the player',
  scene.includes('private spawnDeer(): void') &&
  scene.includes('private startHerd(): void') &&
  scene.includes('private pickDeerSpot(') &&
  scene.includes('private isOpenGrassSpot(') &&
  scene.includes('(x, y) => this.isGrassSpot(x, y) && this.isOpenGrassSpot(x, y)') &&
  scene.includes('DEER_OPEN_GRASS_RADIUS') &&
  scene.includes('pickHerdComposition') &&
  scene.includes('DEER_SPAWN_MIN_PLAYER_DIST'),
  '');
check('scene: the open-grass preference reuses the rabbit spawn picker (2 calls: open, then plain fallback)',
  (scene.match(/pickRabbitSpawn\(/g) || []).length === 4,
  (scene.match(/pickRabbitSpawn\(/g) || []).length);
check('scene: updateZombies ticks deer (all three update branches) + respawn trickle tops up out of sight',
  scene.includes('this.updateDeer(dt);') &&
  scene.includes('private updateDeer(dt: number): void') &&
  scene.includes('DEER_RESPAWN_MIN_PLAYER_DIST'),
  '');
check('scene: first flee shows "Có hươu!" once per run (deerNoticed flag)',
  scene.includes("this.showNotice('Có hươu!');") && scene.includes('if (fled && !this.deerNoticed)'),
  '');
check('scene: melee swing can hit deer (same arc/range, counts to maxTargets, wears the weapon) and kills leave a carcass',
  scene.includes('for (const d of this.deer)') &&
  scene.includes("this.killDeer(d, 'melee')") &&
  scene.includes('private killDeer(d: Deer,'),
  '');
check('scene: touch melee auto-aim includes deer',
  scene.includes('...this.deer.map((db) => ({ x: db.x, y: db.y, alive: true })),'),
  '');
check('scene: shooting can hit deer (appended after rabbits in the raycast list, idx offset branch)',
  scene.includes('...this.deer.map((d) => ({ x: d.x, y: d.y, alive: true })),') &&
  scene.includes("this.killDeer(d, 'shot')") &&
  scene.includes('tgt.idx - this.zombies.length - this.rabbits.length'),
  '');
check('scene: touch shooting auto-aim includes deer',
  scene.includes('...this.deer.map((d) => ({ x: d.x, y: d.y, alive: true })),'),
  '');
check('scene: a car can run a deer over (killDeer runover, no body damage / noise / tire wear)',
  scene.includes("this.killDeer(d, 'runover')") && scene.includes('private checkRunOver('),
  '');
check('scene: butcher pill offers "Xẻ thịt hươu" near a carcass (says "(cần dao)" without a knife) and E dispatches tryButcherDeer',
  scene.includes("kind: 'butcherDeer',") &&
  scene.includes("label: hasKnife ? 'Xẻ thịt hươu' : 'Xẻ thịt hươu (cần dao)'") &&
  scene.includes('this.tryButcherDeer(t.deerCarcass);') &&
  scene.includes("kind: 'butcherDeer',\n      label: 'Xẻ thịt hươu...',"),
  '');
check('scene: TimedAction has the butcherDeer kind + carcass field',
  scene.includes("'butcher' | 'butcherDeer'") &&
  scene.includes('deerCarcassId?: number;'),
  '');
check('scene: completeTimed butcherDeer re-validates the carcass, pays 6 meat_raw + 1 deer_hide, drops overflow at your feet',
  scene.includes("if (a.kind === 'butcherDeer')") &&
  scene.includes("makeItem('deer_hide', this.clockMin)") &&
  scene.includes('butcherDeerYield()'),
  '');
check('scene: sewing the leather coat trains Tailoring like a sewn bag',
  scene.includes("a.recipeId === 'sew_leather_coat'"),
  '');
check('scene: deer + carcasses join the depth-sorted render list with the FOV test',
  scene.includes('items.push({ depth: d.x + d.y, deer: d, alpha: 1 });') &&
  scene.includes('items.push({ depth: c.x + c.y, deerCarcass: c, alpha: 1 });') &&
  scene.includes('else if (it.deer) this.drawDeer(gg, it.deer, it.alpha);') &&
  scene.includes('else if (it.deerCarcass) this.drawDeerCarcass(gg, it.deerCarcass);'),
  '');
check('scene: drawDeer / drawDeerCarcass exist (code-drawn, no new sprite); bucks get antlers',
  scene.includes('private drawDeer(g: Phaser.GameObjects.Graphics, d: Deer, alpha: number): void') &&
  scene.includes('private drawDeerCarcass(g: Phaser.GameObjects.Graphics, c: DeerCarcass): void') &&
  scene.includes("if (d.sex === 'buck')"),
  '');
check('scene: zombies never target or kill deer (updateZombies only ticks them — no sense/kill call)',
  (() => {
    const start = scene.indexOf('private updateZombies(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const uz = scene.slice(start, end);
    return uz.includes('this.updateDeer(dt);') && !uz.includes('killDeer') && !uz.includes('deerThreat');
  })(),
  '');

// --- save contract --------------------------------------------------------------
check('save: deer are NOT serialized (ambient wildlife — save.ts has no deer field/type)',
  !saveSrc.includes('deer') && !saveSrc.includes('Deer'),
  '');
check('save: old save loads — deer are never restored from a save (only spawned fresh in spawnDeer / filtered on kill)',
  (scene.match(/this\.deer\s*=/g) || []).length === 2,
  (scene.match(/this\.deer\s*=/g) || []).length);

console.log(`\n${total - fail}/${total} deer asserts passed`);
if (fail > 0) {
  console.log('DEER CHECKS FAILED');
  process.exit(1);
}
console.log('ALL DEER CHECKS PASSED');
