// GĐ74: live wild animals — RABBITS (Project Zomboid Build 42).
//
// B42 changed trapping from abstract catches to real animals walking
// around Knox Country ("Build 42 changed that. Now real animals walk
// around the woods of Knox Country" — pzguide.com/hunting; "The game
// counts 5 animals as wild: deer, rabbits, raccoons, mice and rats.
// Wild animals feed themselves. They run away when they notice you."
// — playerecho.com animals-guide). Rabbit facts from the same guides:
//   - "Rabbit: Traps at night. You can also lure one and pick it up.
//     You get: Rabbit meat and a small hide."
//   - "Shooting an animal does not drop it on the spot. It flees and
//     leaves a blood trail to the corpse. How far it runs depends on
//     the animal and on your Aiming skill" — a wounded rabbit keeps
//     running (this phase: it keeps fleeing; a corpse appears where it
//     dies, no blood-trail tracking yet).
//   - "Butcher a rabbit by hand and you still get a small hide. Keep
//     it for rabbit leather." / "Put the dead animal in your inventory
//     with a sharp knife... You get Meat, feet, a head, feathers or a
//     hide" — this phase models meat + hide only (no head/feet:
//     the game has no trophy system for heads, and rabbit bones are
//     too small to carve — GĐ77 adds sinew + bones for DEER only,
//     see below).
//   - "Animals cannot become zombies" — zombies never chase or eat
//     rabbits; a rabbit still flees a zombie that wanders close (it
//     flees anything that gets near).
//   - "Sneaking near wild animals grants Tracking XP" — the game has
//     no Tracking skill, so sneaking only shrinks the flee radius
//     (rabbits let a sneaking player get closer).
//   - B42 has a Butchering skill; the game does not — butchering pays
//     a flat yield and no XP (documented, not stubbed: the yield is
//     the whole mechanic).
//
// GĐ75 adds DEER on the same step (the rabbit and deer share one
// flee/wander step, driven by an AnimalSpec — only the numbers
// differ). Deer facts from the same guides (pzguide.com/hunting,
// gamers.wiki B42 hunting guide, pzguide.com/butchering):
//   - "The game counts 5 animals as wild: deer, rabbits, raccoons,
//     mice and rats." Deer types: "Buck (dad), doe (mom), fawn
//     (baby). All are White-Tailed Deer." — this phase models adults
//     only (buck/doe 50/50); fawns later.
//   - "Best way to get [a deer]: Track it, then use a rifle."
//     "You get: Venison, a deer hide, sinew, bones and a head."
//   - "A shot deer usually runs. Follow the blood trail to find
//     it." — a wounded deer keeps fleeing (like the rabbit); a
//     corpse appears where it dies, no blood-trail tracking yet.
//   - "Deer are very heavy. Carry the body to your car. Put it in
//     the trunk." — this phase butchers on the spot with just a
//     knife ("Butcher on the spot ... you get less meat"): ground
//     butchering, no butcher-hook system in the game (B42 big
//     animals give hides only on the hook — documented difference).
//   - "A body changes stage about every 50 hours" — deer carcasses
//     here never rot, like rabbit carcasses (GĐ74): the cap drops
//     the oldest one, no rotten-meat stage.
//   - Antlers: B42 keeps the buck's head for mounting/trophies —
//     the game has no mount/trophy system, so bucks are DRAWN with
//     antlers and no antler item exists (documented, not stubbed:
//     the hide is the deer's real use — see the coat recipe).
//
// GĐ77 adds SINEW + BONES to the butcher yield (Project Zomboid
// Build 42 — pzguide.com/butchering + wiki.eso-ui.com Deer):
//   - "You get: Venison, a deer hide, sinew, bones and a head."
//     (deer); adult deer: Animal Bone 5-8 + Large Animal Bone 3-5.
//   - "Bones and sinew: Tools, needles, bone armor and thread."
//     / "Animal Sinew. Hammer it into sinew thread with Make Sinew
//     Thread in the Tailoring recipes." / "Animal bones. Bone
//     needles, bone hooks, bone tools and bone armor."
//   - Heads: "The brain inside tans the hide. Keep every head." —
//     NOT modelled: the game has no trophy/mount system and no
//     tanning chain (same call as the antlers in GĐ75 — no head
//     item exists, documented, not stubbed).
// Yields (own numbers where B42 publishes no count):
//   - Deer: 6 meat + 1 hide + 2 sinew + 5 bones (bones = low end
//     of the published 5-8 Animal Bone range; the game uses ONE
//     bone item instead of splitting Animal / Large Animal Bone).
//   - Rabbit: 2 meat + 1 hide + 1 sinew + 0 bones ("Bigger animals
//     give more [sinew]" — a rabbit gives some; B42 never lists a
//     bone yield for rabbits, and a rabbit's bones are too small
//     to carve into a tool).
// Uses (both real, not reserve material — see crafting.ts):
//   - sinew -> sinew thread (hammer, Tailoring) -> substitutes for
//     thread in the sew recipes and the fishing-rod line.
//   - bones -> bone knife (bound with sinew thread) / bone meal
//     (ground with a hammer — fertiliser, same effect as compost).
//
// SCOPE: rabbits (GĐ74) + deer (GĐ75). The abstract GĐ15
// traps are UNTOUCHED — they still catch abstract meat; live deer
// are a separate, visible population. Deer are ambient wildlife:
// they are NOT saved (a fresh full population spawns per zone on
// create/load, like rabbits, and a trickle tops the population
// back up in play).
//
// Numbers the guides do NOT publish (flee radii / speeds / HP /
// spawn counts / butcher yields) are our own, chosen to fit the
// game's existing movement numbers and marked as such below.

/** A live wild animal on the map (rabbit or deer — GĐ75: the step
 * is shared, only the AnimalSpec differs). */
export interface Animal {
  id: number;
  x: number;
  y: number;
  hp: number;
  state: 'wander' | 'flee';
  /** current wander / flee target (world metres) */
  tx: number;
  ty: number;
  /** seconds until a new wander target is picked */
  retarget: number;
  /** hop phase (drives the draw bob) */
  phase: number;
  seed: number;
  /** seconds spent fleeing (drives the hop + the calm-down timer) */
  fleeT: number;
  /** seconds the nearest threat has stayed beyond the calm radius */
  calmT: number;
  /** GĐ76: metres fled since the last blood-trail drop (the
   * bloodtrail step carries the leftover distance so drops land
   * exactly every spacing metres even in 0.1 m frame steps). */
  trailDist: number;
  /** GĐ75: deer sex — bucks are drawn with antlers, does without.
   * Rabbits have no sex (undefined). */
  sex?: 'buck' | 'doe';
}

/** Back-compat alias: the GĐ74 rabbit code (scene + check) uses Rabbit. */
export type Rabbit = Animal;
/** A deer — an Animal with a sex (buck/doe, 50/50 at spawn). */
export interface Deer extends Animal {
  sex: 'buck' | 'doe';
}

/** A dead animal waiting to be butchered (NOT a GĐ13 zombie corpse:
 * no loot roll, no 12h rot, no 100-corpse cap — an animal carcass is
 * just meat + hide on the ground until the player butchers it). */
export interface AnimalCarcass {
  id: number;
  x: number;
  y: number;
  bornMin: number;
}

/** Back-compat aliases for the GĐ74 rabbit carcass type. */
export type RabbitCarcass = AnimalCarcass;
/** A dead deer waiting to be butchered (bigger yield, longer job). */
export type DeerCarcass = AnimalCarcass;

/** The numbers that make one animal differ from another in the
 * shared flee/wander step (GĐ75). */
export interface AnimalSpec {
  /** flee radius vs a walking player (metres) */
  fleeRadius: number;
  /** flee radius vs a sneaking player (metres) */
  fleeRadiusSneak: number;
  /** flee radius vs a zombie that wanders close (metres) */
  zombieFleeRadius: number;
  /** flee speed (m/s) */
  fleeSpeed: number;
  /** wander speed (m/s) */
  wanderSpeed: number;
  /** beyond this distance a fleeing animal starts calming down */
  calmRadius: number;
  /** seconds the threat must stay beyond the calm radius before
   * the animal goes back to wandering */
  calmTimeSec: number;
}

// --- constants (own numbers unless noted) ------------------------------

/** Rabbit HP — 1 knife/katana hit kills (knife 12 dmg), 2 bare-hand
 * hits (bare hands ~5 dmg); a shotgun pellet (35) or pistol round
 * (35) kills outright. B42 publishes no rabbit HP. */
export const RABBIT_HP = 10;
/** Flee radius vs a walking player (metres). Own number: a rabbit
 * notices a person at roughly twice a zombie's 6m smell range. */
export const RABBIT_FLEE_RADIUS = 12;
/** Sneaking lets the player get twice as close (B42: sneaking near
 * rabbits is how you get close — Tracking XP in B42, radius here). */
export const RABBIT_FLEE_RADIUS_SNEAK = 6;
/** A rabbit also flees a zombie that wanders close (zombies do NOT
 * chase rabbits — see the module header — but the rabbit still runs). */
export const RABBIT_ZOMBIE_FLEE_RADIUS = 8;
/** Flee speed — faster than a walking player (4.2 m/s), slower than
 * a sprinting player (6.5 m/s): a running player can catch up, a
 * walking one cannot. Own number, fitted to the game's speeds. */
export const RABBIT_FLEE_SPEED = 5.5;
/** Wander speed — a slow hop around the grass. */
export const RABBIT_WANDER_SPEED = 0.8;
/** Beyond this distance a fleeing rabbit starts calming down. */
export const RABBIT_CALM_RADIUS = 20;
/** Seconds the threat must stay beyond the calm radius before the
 * rabbit goes back to wandering. */
export const RABBIT_CALM_TIME_SEC = 3;
/** Rabbits per zone (Hoàng Cầu / Phố Cổ / Ga Hà Nội / Bạch Mai). */
export const RABBIT_COUNT_PER_ZONE = 5;
/** Spawn tries to keep rabbits this far from the player at spawn. */
export const RABBIT_SPAWN_MIN_PLAYER_DIST = 40;
/** Respawn trickle only places rabbits at least this far away (out
 * of sight, like the zombie respawn trickle's 60m minimum). */
export const RABBIT_RESPAWN_MIN_PLAYER_DIST = 60;
/** Seconds between respawn-trickle attempts. */
export const RABBIT_RESPAWN_INTERVAL_SEC = 30;
/** Butcher timed action (seconds of real time). */
export const RABBIT_BUTCHER_TIME_SEC = 8;
/** Butcher yield — matches the GĐ15 trap rabbit (2 meat) + the B42
 * "small hide" (1 hide) + GĐ77: 1 sinew ("Bigger animals give more"
 * — a rabbit gives some) and NO bones (B42 lists bone yields for
 * fawns/adults only; a rabbit's bones are too small to carve). Meat
 * is the existing `meat_raw` item, so it cooks through the existing
 * `cook_meat` recipe. */
export const RABBIT_BUTCHER_MEAT = 2;
export const RABBIT_BUTCHER_HIDE = 1;
export const RABBIT_BUTCHER_SINEW = 1;
export const RABBIT_BUTCHER_BONES = 0;
/** Carcasses never rot; the cap only stops the list growing forever
 * (oldest carcass is removed when a new one arrives past the cap). */
export const RABBIT_CARCASS_CAP = 20;

// --- deer constants (GĐ75 — own numbers unless noted) -------------------

/** Deer HP — a pistol round (35) takes 2 shots, a rifle round (70)
 * or a close shotgun blast (6 x 12) takes 1, a knife (12) takes 4,
 * an axe (28) takes 2. B42 publishes no deer HP; 40 makes the rifle
 * the deer gun (pzguide: "Track it, then use a rifle") while a
 * pistol still works if you can land both shots before it bolts. */
export const DEER_HP = 40;
/** Flee radius vs a walking player (metres) — deer are warier than
 * rabbits (12m): a deer notices you at 18m. Own number. */
export const DEER_FLEE_RADIUS = 18;
/** Sneaking lets the player get closer (B42: sneaking near wild
 * animals is how you get close) — 10m, still warier than a rabbit
 * at 6m. */
export const DEER_FLEE_RADIUS_SNEAK = 10;
/** A deer also flees a zombie that wanders close (zombies do NOT
 * chase deer — B42: animals cannot become zombies — but the deer
 * still runs). 10m: warier than a rabbit's 8m. */
export const DEER_ZOMBIE_FLEE_RADIUS = 10;
/** Flee speed — 7.0 m/s, FASTER than a sprinting player (6.5 m/s):
 * you cannot run a deer down on foot, you must shoot it (or
 * ambush it while sneaking). Own number, fitted to the game's
 * speeds — the deer's whole difficulty is that it outruns you. */
export const DEER_FLEE_SPEED = 7.0;
/** Wander speed — a slow graze around the grass. */
export const DEER_WANDER_SPEED = 1.2;
/** Beyond this distance a fleeing deer starts calming down. */
export const DEER_CALM_RADIUS = 25;
/** Seconds the threat must stay beyond the calm radius before the
 * deer goes back to wandering. */
export const DEER_CALM_TIME_SEC = 3;
/** Deer per zone — much rarer than rabbits (5/zone): a deer is a
 * find, not background. */
export const DEER_COUNT_PER_ZONE = 2;
/** Spawn tries to keep deer this far from the player at spawn
 * (warier than rabbits at 40m). */
export const DEER_SPAWN_MIN_PLAYER_DIST = 60;
/** Respawn trickle only places deer at least this far away (out of
 * sight, like the rabbit trickle's 60m minimum). */
export const DEER_RESPAWN_MIN_PLAYER_DIST = 60;
/** Seconds between respawn-trickle attempts. */
export const DEER_RESPAWN_INTERVAL_SEC = 30;
/** Butcher timed action (seconds of real time) — a deer is a big
 * job, 2.5x the rabbit's 8s. */
export const DEER_BUTCHER_TIME_SEC = 20;
/** Butcher yield — 6 raw meat (3x the rabbit's 2: "One deer done
 * right feeds you for days") + 1 LARGE hide (B42: "a deer hide")
 * + GĐ77: 2 sinew + 5 bones (bones = low end of the published
 * 5-8 Animal Bone range for an adult deer; the game uses ONE bone
 * item instead of splitting Animal / Large Animal Bone). Meat is
 * the existing `meat_raw` item, so it cooks through the existing
 * `cook_meat` recipe. */
export const DEER_BUTCHER_MEAT = 6;
export const DEER_BUTCHER_HIDE = 1;
export const DEER_BUTCHER_SINEW = 2;
export const DEER_BUTCHER_BONES = 5;
/** Carcasses never rot; the cap only stops the list growing forever
 * (deer are rare, so 10 is plenty). */
export const DEER_CARCASS_CAP = 10;
/** Open-grass ring radius (metres) for the deer spawn preference:
 * a spot counts as "open grass" when the 8 points on this ring
 * are all grass too (a wide lawn / big park / lake shore, not a
 * 1m strip between a wall and a road). */
export const DEER_OPEN_GRASS_RADIUS = 8;

/** The rabbit's numbers as a spec (drives tickAnimal / animalThreat
 * — bit-identical to the old rabbit-only step). */
export const RABBIT_SPEC: AnimalSpec = {
  fleeRadius: RABBIT_FLEE_RADIUS,
  fleeRadiusSneak: RABBIT_FLEE_RADIUS_SNEAK,
  zombieFleeRadius: RABBIT_ZOMBIE_FLEE_RADIUS,
  fleeSpeed: RABBIT_FLEE_SPEED,
  wanderSpeed: RABBIT_WANDER_SPEED,
  calmRadius: RABBIT_CALM_RADIUS,
  calmTimeSec: RABBIT_CALM_TIME_SEC,
};
/** The deer's numbers as a spec. */
export const DEER_SPEC: AnimalSpec = {
  fleeRadius: DEER_FLEE_RADIUS,
  fleeRadiusSneak: DEER_FLEE_RADIUS_SNEAK,
  zombieFleeRadius: DEER_ZOMBIE_FLEE_RADIUS,
  fleeSpeed: DEER_FLEE_SPEED,
  wanderSpeed: DEER_WANDER_SPEED,
  calmRadius: DEER_CALM_RADIUS,
  calmTimeSec: DEER_CALM_TIME_SEC,
};

/** Knives that can butcher an animal (B42: "a sharp knife"). Both
 * kitchen and forged-steel knives count; GĐ77 adds the bone knife
 * (a carved bone blade is still a knife — a hunter can butcher
 * the next animal with the knife the last one gave them). Order
 * matters: findButcherKnife returns the FIRST match, so the bone
 * knife is last — a steel knife is preferred when both are held. */
export const BUTCHER_KNIFE_IDS = ['knife', 'knife_steel', 'bone_knife'] as const;

/** First butcher knife id the inventory holds, or null. `has` is the
 * caller's inventory lookup (countOfDef), so this stays pure. */
export function findButcherKnife(has: (id: string) => boolean): string | null {
  for (const id of BUTCHER_KNIFE_IDS) if (has(id)) return id;
  return null;
}

/** Flat butcher yield (B42: rabbit meat + a small hide + GĐ77:
 * 1 sinew, no bones). */
export function butcherRabbitYield(): { meat: number; hide: number; sinew: number; bones: number } {
  return {
    meat: RABBIT_BUTCHER_MEAT,
    hide: RABBIT_BUTCHER_HIDE,
    sinew: RABBIT_BUTCHER_SINEW,
    bones: RABBIT_BUTCHER_BONES,
  };
}

/** Flat deer butcher yield (GĐ75 — B42: venison + a deer hide, 3x
 * the rabbit's meat: "One deer done right feeds you for days";
 * GĐ77: + 2 sinew + 5 bones). */
export function butcherDeerYield(): { meat: number; hide: number; sinew: number; bones: number } {
  return {
    meat: DEER_BUTCHER_MEAT,
    hide: DEER_BUTCHER_HIDE,
    sinew: DEER_BUTCHER_SINEW,
    bones: DEER_BUTCHER_BONES,
  };
}

/** Spawn-point picker: `tryPoint` yields candidate points (the scene
 * supplies random points in the map bbox); `accept` is the scene's
 * grass test (isGrassSpot — not in water / a building / on a road).
 * Tries `attempts` candidates, keeps the first acceptable one at
 * least `minPlayerDist` from the player; returns null when the map
 * has no acceptable spot in range (the zone simply gets fewer
 * rabbits — never spawn on a road or in a lake to fill a quota). */
export function pickRabbitSpawn(
  tryPoint: () => { x: number; y: number },
  accept: (x: number, y: number) => boolean,
  px: number,
  py: number,
  minPlayerDist = RABBIT_SPAWN_MIN_PLAYER_DIST,
  attempts = 60,
): { x: number; y: number } | null {
  for (let i = 0; i < attempts; i++) {
    const p = tryPoint();
    if (Math.hypot(p.x - px, p.y - py) < minPlayerDist) continue;
    if (!accept(p.x, p.y)) continue;
    return p;
  }
  return null;
}

/** Nearest threat to an animal: the player (flee radius, halved
 * while sneaking) or the nearest zombie. Returns null when nothing
 * is close enough to scare it. Zombies never CHASE animals (B42:
 * animals cannot become zombies, zombies hunt the player) — the
 * animal only flees a zombie that wanders into range. */
export function animalThreat(
  a: Animal,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  spec: AnimalSpec,
): { x: number; y: number } | null {
  const pr = sneaking ? spec.fleeRadiusSneak : spec.fleeRadius;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  const pd = Math.hypot(px - a.x, py - a.y);
  if (pd < pr) {
    best = { x: px, y: py };
    bestD = pd;
  }
  for (const z of zombies) {
    const zd = Math.hypot(z.x - a.x, z.y - a.y);
    if (zd < spec.zombieFleeRadius && zd < bestD) {
      best = { x: z.x, y: z.y };
      bestD = zd;
    }
  }
  return best;
}

/** Rabbit threat (GĐ74 wrapper — same numbers as before). */
export function rabbitThreat(
  r: Rabbit,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
): { x: number; y: number } | null {
  return animalThreat(r, px, py, sneaking, zombies, RABBIT_SPEC);
}

/** Deer threat (GĐ75 — same shape, deer spec). */
export function deerThreat(
  d: Deer,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
): { x: number; y: number } | null {
  return animalThreat(d, px, py, sneaking, zombies, DEER_SPEC);
}

/**
 * One animal step (pure apart from mutating `a` in place, like the
 * zombie step). `isBlocked` is the scene's wall/water test; movement
 * is axis-separated so a fleeing animal slides along walls instead
 * of teleporting through them (same helper the zombies use).
 *
 * Returns `'fled'` exactly on the wander -> flee transition (the
 * scene shows the "Có thỏ!" / "Có hươu!" notice once per run on
 * it), else null.
 */
export function tickAnimal(
  a: Animal,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
  spec: AnimalSpec,
): 'fled' | null {
  const threat = animalThreat(a, px, py, sneaking, zombies, spec);
  let fled: 'fled' | null = null;
  if (threat) {
    if (a.state !== 'flee') {
      a.state = 'flee';
      fled = 'fled';
    }
    a.fleeT += dt;
    a.calmT = 0;
    // flee directly away from the threat, with a little jitter so
    // two animals don't run the same line
    const dx = a.x - threat.x;
    const dy = a.y - threat.y;
    const d = Math.hypot(dx, dy) || 1;
    const jx = Math.sin(a.seed * 7.3) * 0.35;
    const jy = Math.cos(a.seed * 5.1) * 0.35;
    a.tx = a.x + (dx / d + jx) * 4;
    a.ty = a.y + (dy / d + jy) * 4;
  } else if (a.state === 'flee') {
    // no threat in range: calm down only once it has stayed far
    // (an animal that just outran you does not instantly sit down
    // the moment you step back past the flee radius)
    const pd = Math.hypot(px - a.x, py - a.y);
    if (pd > spec.calmRadius) {
      a.calmT += dt;
      if (a.calmT >= spec.calmTimeSec) {
        a.state = 'wander';
        a.fleeT = 0;
        a.calmT = 0;
        a.retarget = 0;
      }
    } else {
      a.calmT = 0;
    }
  }
  const speed = a.state === 'flee' ? spec.fleeSpeed : spec.wanderSpeed;
  if (a.state === 'wander') {
    a.retarget -= dt;
    if (a.retarget <= 0 || Math.hypot(a.tx - a.x, a.ty - a.y) < 0.3) {
      const an = a.seed * 6.283 + a.phase * 0.7;
      const dist = 3 + ((a.seed * 13) % 5);
      a.tx = a.x + Math.cos(an) * dist;
      a.ty = a.y + Math.sin(an) * dist;
      a.retarget = 4 + ((a.seed * 29) % 4);
    }
  }
  // move toward the target, axis-separated (slides along walls)
  const dx = a.tx - a.x;
  const dy = a.ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.05) {
    const step = Math.min(speed * dt, d);
    const mx = (dx / d) * step;
    const my = (dy / d) * step;
    const nx = a.x + mx;
    if (!isBlocked(nx, a.y)) a.x = nx;
    const ny = a.y + my;
    if (!isBlocked(a.x, ny)) a.y = ny;
    // hopping: the phase advances with distance actually covered
    a.phase += (step / 0.6) * (a.state === 'flee' ? 1.6 : 1);
  }
  return fled;
}

/** Rabbit step (GĐ74 wrapper — same numbers as before). */
export function tickRabbit(
  r: Rabbit,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
): 'fled' | null {
  return tickAnimal(r, dt, px, py, sneaking, zombies, isBlocked, RABBIT_SPEC);
}

/** Deer step (GĐ75 — same shape, deer spec). */
export function tickDeer(
  d: Deer,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
): 'fled' | null {
  return tickAnimal(d, dt, px, py, sneaking, zombies, isBlocked, DEER_SPEC);
}
