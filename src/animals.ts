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
//     hide" — this phase models meat + hide only (no head/feet/bones:
//     the game has no bone system to feed them into).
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
// SCOPE: rabbits only in this phase (deer later). The abstract GĐ15
// traps are UNTOUCHED — they still catch abstract meat; live rabbits
// are a separate, visible population. Rabbits are ambient wildlife:
// they are NOT saved (a fresh full population spawns per zone on
// create/load, like zombies are re-spawned per run, and a trickle
// tops the population back up in play).
//
// Numbers the guides do NOT publish (flee radius / speeds / HP /
// spawn count / butcher yield) are our own, chosen to fit the game's
// existing movement numbers and marked as such below.

/** A live rabbit on the map. */
export interface Rabbit {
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
}

/** A dead rabbit waiting to be butchered (NOT a GĐ13 zombie corpse:
 * no loot roll, no 12h rot, no 100-corpse cap — a rabbit carcass is
 * just meat + hide on the ground until the player butchers it). */
export interface RabbitCarcass {
  id: number;
  x: number;
  y: number;
  bornMin: number;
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
 * "small hide" (1 hide). Meat is the existing `meat_raw` item, so it
 * cooks through the existing `cook_meat` recipe. */
export const RABBIT_BUTCHER_MEAT = 2;
export const RABBIT_BUTCHER_HIDE = 1;
/** Carcasses never rot; the cap only stops the list growing forever
 * (oldest carcass is removed when a new one arrives past the cap). */
export const RABBIT_CARCASS_CAP = 20;

/** Knives that can butcher a rabbit (B42: "a sharp knife"). Both
 * kitchen and forged-steel knives count. */
export const BUTCHER_KNIFE_IDS = ['knife', 'knife_steel'] as const;

/** First butcher knife id the inventory holds, or null. `has` is the
 * caller's inventory lookup (countOfDef), so this stays pure. */
export function findButcherKnife(has: (id: string) => boolean): string | null {
  for (const id of BUTCHER_KNIFE_IDS) if (has(id)) return id;
  return null;
}

/** Flat butcher yield (B42: rabbit meat + a small hide). */
export function butcherRabbitYield(): { meat: number; hide: number } {
  return { meat: RABBIT_BUTCHER_MEAT, hide: RABBIT_BUTCHER_HIDE };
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

/** Nearest threat to a rabbit: the player (flee radius 12m, 6m while
 * sneaking) or the nearest zombie (8m). Returns null when nothing is
 * close enough to scare it. Zombies never CHASE rabbits (B42: animals
 * cannot become zombies, zombies hunt the player) — the rabbit only
 * flees a zombie that wanders into range. */
export function rabbitThreat(
  r: Rabbit,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
): { x: number; y: number } | null {
  const pr = sneaking ? RABBIT_FLEE_RADIUS_SNEAK : RABBIT_FLEE_RADIUS;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  const pd = Math.hypot(px - r.x, py - r.y);
  if (pd < pr) {
    best = { x: px, y: py };
    bestD = pd;
  }
  for (const z of zombies) {
    const zd = Math.hypot(z.x - r.x, z.y - r.y);
    if (zd < RABBIT_ZOMBIE_FLEE_RADIUS && zd < bestD) {
      best = { x: z.x, y: z.y };
      bestD = zd;
    }
  }
  return best;
}

/**
 * One rabbit step (pure apart from mutating `r` in place, like the
 * zombie step). `isBlocked` is the scene's wall/water test; movement
 * is axis-separated so a fleeing rabbit slides along walls instead
 * of teleporting through them (same helper the zombies use).
 *
 * Returns `'fled'` exactly on the wander -> flee transition (the
 * scene shows the "Có thỏ!" notice once per run on it), else null.
 */
export function tickRabbit(
  r: Rabbit,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
): 'fled' | null {
  const threat = rabbitThreat(r, px, py, sneaking, zombies);
  let fled: 'fled' | null = null;
  if (threat) {
    if (r.state !== 'flee') {
      r.state = 'flee';
      fled = 'fled';
    }
    r.fleeT += dt;
    r.calmT = 0;
    // flee directly away from the threat, with a little jitter so
    // two rabbits don't run the same line
    const dx = r.x - threat.x;
    const dy = r.y - threat.y;
    const d = Math.hypot(dx, dy) || 1;
    const jx = Math.sin(r.seed * 7.3) * 0.35;
    const jy = Math.cos(r.seed * 5.1) * 0.35;
    r.tx = r.x + (dx / d + jx) * 4;
    r.ty = r.y + (dy / d + jy) * 4;
  } else if (r.state === 'flee') {
    // no threat in range: calm down only once it has stayed far
    // (a rabbit that just outran you does not instantly sit down
    // the moment you step back 12.1m)
    const pd = Math.hypot(px - r.x, py - r.y);
    if (pd > RABBIT_CALM_RADIUS) {
      r.calmT += dt;
      if (r.calmT >= RABBIT_CALM_TIME_SEC) {
        r.state = 'wander';
        r.fleeT = 0;
        r.calmT = 0;
        r.retarget = 0;
      }
    } else {
      r.calmT = 0;
    }
  }
  const speed = r.state === 'flee' ? RABBIT_FLEE_SPEED : RABBIT_WANDER_SPEED;
  if (r.state === 'wander') {
    r.retarget -= dt;
    if (r.retarget <= 0 || Math.hypot(r.tx - r.x, r.ty - r.y) < 0.3) {
      const a = r.seed * 6.283 + r.phase * 0.7;
      const dist = 3 + ((r.seed * 13) % 5);
      r.tx = r.x + Math.cos(a) * dist;
      r.ty = r.y + Math.sin(a) * dist;
      r.retarget = 4 + ((r.seed * 29) % 4);
    }
  }
  // move toward the target, axis-separated (slides along walls)
  const dx = r.tx - r.x;
  const dy = r.ty - r.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.05) {
    const step = Math.min(speed * dt, d);
    const mx = (dx / d) * step;
    const my = (dy / d) * step;
    const nx = r.x + mx;
    if (!isBlocked(nx, r.y)) r.x = nx;
    const ny = r.y + my;
    if (!isBlocked(r.x, ny)) r.y = ny;
    // hopping: the phase advances with distance actually covered
    r.phase += (step / 0.6) * (r.state === 'flee' ? 1.6 : 1);
  }
  return fled;
}
