// GĐ74 animals self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ15 traps still give
// abstract meat — untouched; rabbit meat is the existing meat_raw and
// cooks through the existing cook_meat recipe; knives already exist),
// the rabbit model (spawn picker, flee/wander step, butcher yield),
// the new items + the rabbit-hide pouch recipe, the scene wiring
// (spawn / tick / melee / shot / run-over / butcher pill + timed
// action / drawing) and the save contract (rabbits are ambient
// wildlife — NOT saved; an old save loads and gets a fresh full
// population). Run: node scripts/check_animals.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'animals-bundle.mjs');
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
  // GĐ74 module under test
  RABBIT_HP, RABBIT_FLEE_RADIUS, RABBIT_FLEE_RADIUS_SNEAK, RABBIT_ZOMBIE_FLEE_RADIUS,
  RABBIT_FLEE_SPEED, RABBIT_WANDER_SPEED, RABBIT_CALM_RADIUS, RABBIT_CALM_TIME_SEC,
  RABBIT_COUNT_PER_ZONE, RABBIT_BUTCHER_TIME_SEC, RABBIT_BUTCHER_MEAT, RABBIT_BUTCHER_HIDE,
  RABBIT_CARCASS_CAP, BUTCHER_KNIFE_IDS,
  pickRabbitSpawn, rabbitThreat, tickRabbit, butcherRabbitYield, findButcherKnife,
  // audit: the things GĐ74 reuses (must already exist, unchanged)
  TRAP_ANIMALS, trapAnimalById, COOK_RECIPES, ITEM_DEFS, BARE_HANDS,
  recipeById, canCraft, freshSkills, makeItem, Inventory,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trappingSrc = readFileSync('src/trapping.ts', 'utf8');

// --- audit: what GĐ74 reuses (and must NOT have changed) -------------------
check('audit: GĐ15 trap rabbit still gives 2 abstract meat (traps untouched)',
  trapAnimalById('rabbit').meat === 2 && TRAP_ANIMALS.find((a) => a.id === 'rabbit')?.meat === 2,
  trapAnimalById('rabbit').meat);
check('audit: trap catch stays abstract — trapping.ts has no live-rabbit entity',
  !trappingSrc.includes('Rabbit') && !trappingSrc.includes('rabbitCarcass'),
  '');
check('audit: rabbit meat is the existing meat_raw, cooked by the existing cook_meat recipe',
  (() => {
    const r = COOK_RECIPES.find((x) => x.id === 'cook_meat');
    return !!r && r.ingredients.some((i) => i.id === 'meat_raw' && i.count === 1) && r.result.id === 'meat_cooked';
  })(),
  '');
check('audit: knives already exist for butchering (kitchen 12 dmg, forged-steel 18 dmg)',
  ITEM_DEFS.knife?.damage === 12 && ITEM_DEFS.knife_steel?.damage === 18,
  `${ITEM_DEFS.knife?.damage}/${ITEM_DEFS.knife_steel?.damage}`);
check('audit: bare hands are 5 dmg — 2 hits kill a 10 HP rabbit, 1 knife hit kills',
  BARE_HANDS.damage === 5 && RABBIT_HP === 10 && BARE_HANDS.damage * 2 >= RABBIT_HP && ITEM_DEFS.knife.damage >= RABBIT_HP,
  BARE_HANDS.damage);

// --- constants: the rabbit table -------------------------------------------
check('rabbit: HP 10, flee 5.5 m/s (faster than walking 4.2, slower than sprinting 6.5)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_FLEE_SPEED > 4.2 && RABBIT_FLEE_SPEED < 6.5,
  RABBIT_FLEE_SPEED);
check('rabbit: flee radius 12m walking, 6m sneaking, 8m vs zombies; calm at 20m after 3s',
  RABBIT_FLEE_RADIUS === 12 && RABBIT_FLEE_RADIUS_SNEAK === 6 &&
  RABBIT_ZOMBIE_FLEE_RADIUS === 8 && RABBIT_CALM_RADIUS === 20 && RABBIT_CALM_TIME_SEC === 3,
  `${RABBIT_FLEE_RADIUS}/${RABBIT_FLEE_RADIUS_SNEAK}/${RABBIT_ZOMBIE_FLEE_RADIUS}`);
check('rabbit: 5 per zone, butcher 8s, yield 2 meat + 1 hide, carcass cap 20',
  RABBIT_COUNT_PER_ZONE === 5 && RABBIT_BUTCHER_TIME_SEC === 8 &&
  RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1 && RABBIT_CARCASS_CAP === 20,
  `${RABBIT_COUNT_PER_ZONE}/${RABBIT_BUTCHER_TIME_SEC}`);
check('rabbit: wander speed 0.8 m/s (slow hop)',
  RABBIT_WANDER_SPEED === 0.8, RABBIT_WANDER_SPEED);

// --- spawn picker ------------------------------------------------------------
const mkRabbit = (x, y) => ({
  id: 1, x, y, hp: RABBIT_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
});
check('spawn: accepts a grass spot far from the player',
  (() => {
    const p = pickRabbitSpawn(() => ({ x: 100, y: 100 }), () => true, 0, 0);
    return !!p && p.x === 100 && p.y === 100;
  })(),
  '');
check('spawn: rejects spots too close to the player (40m) and non-grass spots',
  pickRabbitSpawn(() => ({ x: 10, y: 0 }), () => true, 0, 0) === null &&
  pickRabbitSpawn(() => ({ x: 100, y: 100 }), () => false, 0, 0) === null,
  '');
check('spawn: returns null when no acceptable spot exists (zone gets fewer rabbits, never road/lake spawns)',
  pickRabbitSpawn(() => ({ x: 100, y: 100 }), () => false, 0, 0, 40, 5) === null,
  '');

// --- threat + flee step ------------------------------------------------------
check('threat: player inside 12m scares, outside does not; sneaking halves it to 6m',
  !!rabbitThreat(mkRabbit(0, 0), 11, 0, false, []) &&
  !rabbitThreat(mkRabbit(0, 0), 13, 0, false, []) &&
  !!rabbitThreat(mkRabbit(0, 0), 5, 0, true, []) &&
  !rabbitThreat(mkRabbit(0, 0), 8, 0, true, []),
  '');
check('threat: a zombie inside 8m scares (but never chases — flee only), outside 8m does not',
  !!rabbitThreat(mkRabbit(0, 0), 100, 100, false, [{ x: 7, y: 0 }]) &&
  !rabbitThreat(mkRabbit(0, 0), 100, 100, false, [{ x: 9, y: 0 }]),
  '');
check('step: a threatened rabbit flees AWAY from the player, at most flee-speed x dt, and reports fled',
  (() => {
    const r = mkRabbit(0, 0);
    const fled = tickRabbit(r, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && r.state === 'flee' && r.x < 0 && Math.abs(r.x) <= RABBIT_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('step: an unthreatened rabbit wanders slowly (never faster than wander speed)',
  (() => {
    const r = mkRabbit(0, 0);
    const before = { x: r.x, y: r.y };
    tickRabbit(r, 1, 100, 100, false, [], () => false);
    const moved = Math.hypot(r.x - before.x, r.y - before.y);
    return r.state === 'wander' && moved <= RABBIT_WANDER_SPEED * 1 + 1e-9;
  })(),
  '');
check('step: a fleeing rabbit calms down only after 3s beyond 20m (not the instant the player steps back)',
  (() => {
    const r = mkRabbit(0, 0);
    tickRabbit(r, 0.1, 5, 0, false, [], () => false); // flees
    if (r.state !== 'flee') return false;
    tickRabbit(r, 2, 30, 0, false, [], () => false); // 2s calm — not enough
    if (r.state !== 'wander' && r.state === 'flee') {
      tickRabbit(r, 2, 30, 0, false, [], () => false); // 4s total — enough
      return r.state === 'wander';
    }
    return false;
  })(),
  '');
check('step: a fleeing rabbit slides along a wall instead of crossing it',
  (() => {
    const r = mkRabbit(0, 0);
    // wall at x < -1: the rabbit flees west from a player to the east
    tickRabbit(r, 1, 5, 0, false, [], (x) => x < -1);
    return r.x >= -1 && r.state === 'flee';
  })(),
  '');
check('step: a rabbit never attacks (no attack fields, no damage output — flee only)',
  (() => {
    const r = mkRabbit(0, 0);
    tickRabbit(r, 1, 0.5, 0, false, [], () => false);
    return r.state === 'flee' && !('damage' in r) && !('attackCd' in r);
  })(),
  '');

// --- butchering ---------------------------------------------------------------
check('butcher: yield is flat 2 meat + 1 hide + 1 sinew, no bones (B42 rabbit meat + small hide; GĐ77 adds the sinew — rabbit bones are too small to carve)',
  (() => {
    const y = butcherRabbitYield();
    return y.meat === 2 && y.hide === 1 && y.sinew === 1 && y.bones === 0;
  })(),
  '');
check('butcher: THREE knives count now (kitchen + forged steel + bone knife — GĐ77), no knife means no butcher',
  findButcherKnife((id) => id === 'knife') === 'knife' &&
  findButcherKnife((id) => id === 'knife_steel') === 'knife_steel' &&
  findButcherKnife((id) => id === 'bone_knife') === 'bone_knife' &&
  findButcherKnife(() => false) === null &&
  BUTCHER_KNIFE_IDS.length === 3,
  '');

// --- items + pouch recipe ------------------------------------------------------
check('item: rabbit_hide exists (misc, 0.2 kg)',
  ITEM_DEFS.rabbit_hide?.kind === 'misc' && ITEM_DEFS.rabbit_hide?.weight === 0.2,
  JSON.stringify(ITEM_DEFS.rabbit_hide));
check('item: bag_hide exists (backpack, +4 kg — half a cloth bag, a hide is small)',
  ITEM_DEFS.bag_hide?.kind === 'backpack' && ITEM_DEFS.bag_hide?.capacity === 4,
  JSON.stringify(ITEM_DEFS.bag_hide));
check('recipe: sew_rabbit_pouch — 1 hide + 1 thread, Tailoring 1, 15s, makes bag_hide',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    return !!r && r.result.id === 'bag_hide' && r.timeSec === 15 &&
      r.skillReq?.skill === 'tailoring' && r.skillReq?.level === 1 &&
      r.ingredients.some((i) => i.id === 'rabbit_hide' && i.count === 1) &&
      r.ingredients.some((i) => i.id === 'thread' && i.count === 1);
  })(),
  '');
check('recipe: canCraft is ok with hide + thread + Tailoring 1, and reports the missing hide without it',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const skills = freshSkills();
    skills.tailoring.level = 1;
    const inv = new Inventory();
    inv.add(makeItem('rabbit_hide'));
    inv.add(makeItem('thread'));
    const ok = canCraft(r, inv, skills);
    const inv2 = new Inventory();
    inv2.add(makeItem('thread'));
    const no = canCraft(r, inv2, skills);
    return ok.ok && !no.ok && no.missing.join(' ').includes('Da thỏ');
  })(),
  '');

// --- scene wiring ---------------------------------------------------------------
check('scene: rabbit fields exist (rabbits + carcasses + notice flag + respawn timer)',
  scene.includes('private rabbits: Rabbit[] = [];') &&
  scene.includes('private rabbitCarcasses: RabbitCarcass[] = [];') &&
  scene.includes('private rabbitNoticed = false;') &&
  scene.includes('private rabbitRespawnT = 0;'),
  '');
check('scene: create() spawns rabbits right after zombies (fresh population per zone, incl. loads)',
  scene.includes('this.spawnZombies();\n    this.spawnRabbits();'),
  '');
check('scene: spawnRabbits uses the grass picker (isGrassSpot) and the 5-per-zone quota',
  scene.includes('private spawnRabbits(): void') &&
  scene.includes('pickRabbitSpawn(') &&
  scene.includes('(x, y) => this.isGrassSpot(x, y)') &&
  scene.includes('RABBIT_COUNT_PER_ZONE'),
  '');
check('scene: updateZombies ticks rabbits (all three update branches) + respawn trickle tops up out of sight',
  scene.includes('this.updateRabbits(dt);') &&
  scene.includes('private updateRabbits(dt: number): void') &&
  scene.includes('RABBIT_RESPAWN_MIN_PLAYER_DIST'),
  '');
check('scene: first flee shows "Có thỏ!" once per run (rabbitNoticed flag)',
  scene.includes("this.showNotice('Có thỏ!');") && scene.includes('if (fled && !this.rabbitNoticed)'),
  '');
check('scene: melee swing can hit rabbits (same arc/range, counts to maxTargets, wears the weapon) and kills leave a carcass',
  scene.includes('for (const r of this.rabbits)') &&
  scene.includes("this.killRabbit(r, 'melee')") &&
  scene.includes('private killRabbit(r: Rabbit,'),
  '');
check('scene: touch melee auto-aim includes rabbits',
  scene.includes('...this.rabbits.map((rb) => ({ x: rb.x, y: rb.y, alive: true })),'),
  '');
check('scene: shooting can hit rabbits (appended after zombies in the raycast list, idx offset branch)',
  scene.includes('tgt.idx < this.zombies.length') &&
  scene.includes("this.killRabbit(r, 'shot')") &&
  scene.includes('tgt.idx - this.zombies.length'),
  '');
check('scene: a car can run a rabbit over (killRabbit runover, no body damage / noise / tire wear)',
  scene.includes("this.killRabbit(r, 'runover')") && scene.includes('private checkRunOver('),
  '');
check('scene: butcher pill offers "Xẻ thịt thỏ" near a carcass (says "(cần dao)" without a knife) and E dispatches tryButcher',
  scene.includes("kind: 'butcher',") &&
  scene.includes("label: hasKnife ? 'Xẻ thịt thỏ' : 'Xẻ thịt thỏ (cần dao)'") &&
  scene.includes('this.tryButcher(t.rabbitCarcass);') &&
  scene.includes("kind: 'butcher',\n      label: 'Xẻ thịt thỏ...',"),
  '');
check('scene: TimedAction has the butcher kind + carcass field',
  scene.includes("'smashCarWindow' | 'removeWindow' | 'installWindow' | 'butcher'") &&
  scene.includes('rabbitCarcassId?: number;'),
  '');
check('scene: completeTimed butcher re-validates the carcass, pays 2 meat_raw + 1 rabbit_hide, drops overflow at your feet',
  scene.includes("if (a.kind === 'butcher')") &&
  scene.includes("makeItem('meat_raw', this.clockMin)") &&
  scene.includes("makeItem('rabbit_hide', this.clockMin)") &&
  scene.includes('butcherRabbitYield()'),
  '');
check('scene: rabbits + carcasses join the depth-sorted render list with the FOV test',
  scene.includes('items.push({ depth: r.x + r.y, rabbit: r, alpha: 1 });') &&
  scene.includes('items.push({ depth: c.x + c.y, rabbitCarcass: c, alpha: 1 });') &&
  scene.includes('else if (it.rabbit) this.drawRabbit(gg, it.rabbit, it.alpha);') &&
  scene.includes('else if (it.rabbitCarcass) this.drawRabbitCarcass(gg, it.rabbitCarcass);'),
  '');
check('scene: drawRabbit / drawRabbitCarcass exist (code-drawn, no new sprite)',
  scene.includes('private drawRabbit(g: Phaser.GameObjects.Graphics, r: Rabbit, alpha: number): void') &&
  scene.includes('private drawRabbitCarcass(g: Phaser.GameObjects.Graphics, c: RabbitCarcass): void'),
  '');
check('scene: zombies never target or kill rabbits (updateZombies only ticks them — no sense/kill call)',
  (() => {
    const start = scene.indexOf('private updateZombies(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const uz = scene.slice(start, end);
    return uz.includes('this.updateRabbits(dt);') && !uz.includes('killRabbit') && !uz.includes('rabbitThreat');
  })(),
  '');

// --- save contract --------------------------------------------------------------
check('save: rabbits are NOT serialized (ambient wildlife — save.ts has no rabbit field/type, only the GĐ15 trap-animal id)',
  !saveSrc.includes('rabbits') && !saveSrc.includes('Rabbit') && !saveSrc.includes('rabbitCarcass'),
  '');
check('save: old save loads — rabbits are never restored from a save (only spawned fresh in spawnRabbits / filtered on kill)',
  (scene.match(/this\.rabbits\s*=/g) || []).length === 2,
  (scene.match(/this\.rabbits\s*=/g) || []).length);

console.log(`\n${total - fail}/${total} animals asserts passed`);
if (fail > 0) {
  console.log('ANIMALS CHECKS FAILED');
  process.exit(1);
}
console.log('ALL ANIMALS CHECKS PASSED');
