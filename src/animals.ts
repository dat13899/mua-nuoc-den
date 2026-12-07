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
//
// GĐ78 adds FAWNS (Project Zomboid Build 42 — pzguide.com/hunting,
// pzfans.com butcher-hook guide B42.21, pindrop.gg animals B42.22.2,
// read from the game files):
//   - "Buck (dad), doe (mom), fawn (baby). All are White-Tailed
//     Deer." / "Deer travel in family groups." The game's own
//     migration table: deer herds are "2-5 does plus at most 1 buck
//     and the fawns" — a fawn belongs to a doe's herd, so a fawn
//     spawns next to a doe and wanders around her (the anchor in
//     tickAnimal, GĐ78 below), never straying far while calm.
//   - A fawn gives a "Fawn Hide (Unprocessed)" on the hook (B42) —
//     the game has only two hide items (small `rabbit_hide`, large
//     `deer_hide`), so a fawn's hide IS the small-hide item: same
//     item as a rabbit's, usable in the rabbit-pouch recipe. No
//     third hide item (documented, not stubbed: the hide already
//     has a real use).
//   - B42 publishes no fawn HP / speed / flee radius, and no
//     per-fawn meat count (the adult female's file yield is
//     Venison 10-19 + Sinew 3-8). The fawn's numbers are our own,
//     fitted between the rabbit and the adult deer: smaller, slower
//     and less wary than an adult (a sprinting player CAN run one
//     down on foot), 2 meat like a rabbit, 1 sinew ("Bigger animals
//     give more"), and NO bones — a fawn's bones are too small to
//     carve into a tool, same call as the rabbit (GĐ77; B42's fawn
//     bone yield is small bones, not the carvable Animal Bone the
//     game's single bone item stands for).
//
// GĐ79 puts the deer into a HERD (Project Zomboid Build 42 —
// pzguide.com/hunting, pzfans.com butcher-hook guide B42.21:
// "Deer travel in family groups." The game's own migration table:
// deer herds are "2-5 does plus at most 1 buck and the fawns").
// One herd per zone: exactly 1 buck + 2-3 does + 1-2 fawns
// (4-6 animals — the low end of the published 2-5 does, so a
// herd fits on one Hanoi park meadow and still reads as a herd
// on screen). The herd lives around ONE meadow (the herd centre):
// calm adults wander within 15m of it (the same anchor the fawn
// uses for its mother — see tickAnimal), fawns around their mother
// doe, so the whole family grazes together and drifts back when
// scattered. The herd ALARMS: a fleeing member warns herd-mates
// within 25m, and they flee the same threat too (white-tailed
// deer flag and warn the herd — B42 publishes no alarm radius;
// 25m is our own, about the deer's calm radius, so the alarm
// does not outrun the deer's own senses by much). A buck is NOT
// aggressive — it flees like a doe (B42: deer never attack; the
// antlers are decoration, GĐ75). Rabbits stay solitary: no herd,
// no alarm, still scattered 5/zone (GĐ74).
//   - GĐ79 also fixes a small freeze in the shared step: a
//     fleeing animal that already ran to its target and stopped
//     (no threat in range) used to stand frozen in flee state
//     forever with the player between the flee radius and the
//     calm radius — now it calms down after the usual 3s (see
//     the arrived branch in tickAnimal).
//
// GĐ80 adds GRAZING — the "eat" action (Project Zomboid Build 42
// — steamsolo.com hunting guide, read from the game files 42.20,
// + pzfans.com wildlife guide B42.19):
//   - B42 animals have three actions — walk, eat, sleep — and
//     eating leaves "Grazed herbs" tracks (Tracking 1, difficulty
//     100): a deer that stops to eat is a real, modelled behaviour,
//     not scenery. "Large stock that can graze also uses grass
//     tiles when available" (pzfans) and wild deer "feed
//     themselves" (playerecho) — so a calm deer/fawn on grass
//     stops, drops its head and grazes, then moves on.
//   - B42 publishes no graze chance / duration / alert penalty,
//     so those are our own, fitted to the game's numbers (see the
//     GĐ80 constants below). Grazing does NOT heal — it is an
//     ambient action, not a recovery mechanic (documented, not
//     stubbed: a wounded deer that grazes still bleeds out on
//     the GĐ76 bleed timer).
//   - Rabbits do NOT graze here: the brief keeps the rabbit a
//     hopper (it eats differently — no visible head-down graze),
//     so only deer + fawns get the graze state. A grazing deer
//     is 2m less alert (head down) — its flee radii all shrink
//     by 2m while it eats, so a sneaking player gets closer.
// GĐ81 adds SLEEP — the third B42 action (Project Zomboid Build
// 42 — steamsolo.com hunting guide, read from the game files
// 42.20, + the B42 dev diary via list23.com):
//   - "An animal drops a track while it is doing something. There
//     are three actions — walk, eat, sleep" — sleeping leaves
//     "Flattened herbs" (Tracking 1) and a "Tuft of fur"
//     (Tracking 2): a bedding site is the richest sign in the
//     game, so a sleeping animal is a real, modelled behaviour,
//     not scenery. "A herd on its eating timer is leaving a
//     trail" — same for a sleeping one.
//   - "Herds run on two timers. After 1200-1800 minutes of game
//     time a herd gets hungry and goes to eat for 100 minutes;
//     after 1500-1900 minutes it gets sleepy and sleeps for 60."
//     A herd's sleep is a 60-game-minute nap on a 25-31 game-hour
//     timer — long gaps, short sleeps.
//   - The dev diary's draft schedule was "They sleep for several
//     hours between 12 and 16, eat between 5 and 7 in the morning,
//     and eat again between 16 and 18" — a midday bed-down
//     (crepuscular deer rest at midday AND at night).
//   - ⚠️ TWO DEVIATIONS FROM VANILLA, BY THE BRIEF'S DESIGN
//     (documented here, like the GĐ62 magazine XP and the GĐ69
//     gun-cleaning kit — the parent decides later whether to
//     rework them toward vanilla):
//     (1) NIGHT WINDOW: vanilla B42.20 has NO fixed sleep window
//     at all — "There are also fields for fixed feeding and
//     sleeping windows ... and for both migrating species they are
//     commented out. The only group in the whole file that has them
//     set is 'predator', the debug leftover. Deer and rabbits
//     therefore have no dawn or dusk pattern at all: they eat when
//     the timer says so, whatever the clock says." This phase
//     sleeps animals at NIGHT (22:00-05:00) instead: real deer do
//     bed down at night too, and night sleep makes night hunting
//     a thing in this game (a sleeping deer is the night-hunt
//     opportunity). A vanilla-faithful rework would be:
//     timer-driven 60-game-minute sleeps, no clock window.
//     (2) NOISE STARTLE: vanilla animals have NO noise sense at
//     all — "There is no wind, no scent, no noise, no cover, no
//     line of sight and no memory. One radius." / "Your footsteps
//     do not exist to an animal. Neither does a gunshot."
//     (steamsolo, read from the files). This phase DOES wake a
//     sleeping animal on a loud noise (gunshot / car crash /
//     alarm): a sleeping deer that ignored a gunshot 30m away
//     while the player shoots zombies would read as broken, and
//     this game already models animals fleeing zombies (which
//     vanilla does not either). Wandering / grazing animals are
//     NOT noise-startled — the noise path is sleeping-only.
//   - Sleep does NOT heal — it is an ambient action, not a
//     recovery mechanic (same call as grazing in GĐ80: a wounded
//     animal that sleeps still bleeds out on the GĐ76 timer).
//   - Sleep duration here is 1-3 game-hours (150-450 real
//     seconds at normal clock speed) — longer than vanilla's 60
//     game-minutes, and denser (a 50% roll per night arrival,
//     not a 1500-1900 min timer), so animals are actually found
//     asleep at night instead of almost never. All three species
//     sleep — deer, fawns AND rabbits (the brief's scope).
//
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
// SCOPE: rabbits (GĐ74) + deer (GĐ75) + fawns (GĐ78) + the herd
// (GĐ79: one family group per zone — 1 buck + 2-3 does + 1-2
// fawns, adults anchored to the meadow, herd alarm) + grazing
// (GĐ80: a calm deer/fawn on grass stops to eat — the B42 "eat"
// action — head down for 10-30s, 2m less alert while it eats). The abstract
// GĐ15 traps are UNTOUCHED — they still catch abstract meat; live
// deer are a separate, visible population. Deer are ambient wildlife:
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
  /** GĐ80: 'graze' is the head-down eat action (deer + fawns
   * only — rabbits never graze). A grazing animal stands still
   * until its graze timer runs out or a threat scares it. */
  /** GĐ81: 'sleep' is the lying-down night action (deer + fawns
   * + rabbits — all three species sleep). A sleeping animal lies
   * still until its sleep timer runs out, until day breaks, or
   * until a loud noise startles it — a threat scares it the same
   * frame, like a grazer. Sleeping does NOT heal. */
  state: 'wander' | 'flee' | 'graze' | 'sleep';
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
  /** GĐ80: seconds left grazing (0 when not grazing). */
  grazeT: number;
  /** GĐ80: graze decisions made so far — drives the deterministic
   * graze roll (a deer that rolled "no" once must roll
   * differently next time, so the counter advances on every
   * decision, graze or not). */
  grazeRolls: number;
  /** GĐ81: seconds left sleeping (real seconds, like grazeT —
   * 150-450s = 1-3 game-hours at normal clock speed; 0 when not
   * sleeping). */
  sleepT: number;
  /** GĐ81: sleep decisions made so far — drives the deterministic
   * sleep roll (same shape as grazeRolls, separate counter so a
   * sleep roll never reuses a graze roll). */
  sleepRolls: number;
  /** GĐ76: metres fled since the last blood-trail drop (the
   * bloodtrail step carries the leftover distance so drops land
   * exactly every spacing metres even in 0.1 m frame steps). */
  trailDist: number;
  /** GĐ75: deer sex — bucks are drawn with antlers, does without.
   * Rabbits have no sex (undefined). */
  sex?: 'buck' | 'doe';
  /** GĐ78: a fawn's mother doe (stable id into the scene's deer
   * list) — the anchor for the follow behaviour in tickAnimal.
   * Undefined for a motherless fawn (no doe in the zone, or the
   * mother died): it wanders freely, like a rabbit. */
  motherId?: number;
}

/** Back-compat alias: the GĐ74 rabbit code (scene + check) uses Rabbit. */
export type Rabbit = Animal;
/** A deer — an Animal with a sex (buck/doe, 50/50 at spawn). */
export interface Deer extends Animal {
  sex: 'buck' | 'doe';
}

/** A fawn — an Animal that may follow its mother doe (GĐ78).
 * Fawns have no sex (B42 lists fawn as its own deer type, not a
 * buck/doe) and never grow antlers. */
export interface Fawn extends Animal {
  motherId?: number;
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
/** A dead fawn waiting to be butchered (small yield, quick job). */
export type FawnCarcass = AnimalCarcass;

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
  /** GĐ80: chance a calm animal stops to graze instead of picking
   * a new wander target (only when standing on grass). Undefined
   * (or 0) = never grazes — rabbits have no grazeChance. */
  grazeChance?: number;
  /** GĐ81: chance a calm animal lies down to sleep instead of
   * picking a new wander target (only at night — see
   * isAnimalNightHour). Undefined (or 0) = never sleeps. All
   * three species carry it: deer, fawns AND rabbits sleep. */
  sleepChance?: number;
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
/** Deer per zone — GĐ79: adults no longer spawn scattered
 * 2/zone; they spawn as ONE herd (1 buck + 2-3 does, see the
 * herd constants below), so there is no per-zone adult count
 * any more. Deer are still much rarer than rabbits (5/zone):
 * a herd is a find, not background. */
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

// --- fawn constants (GĐ78 — own numbers unless noted) --------------------

/** Fawn HP — a pistol round (35) or an axe (28) kills in 1, a knife
 * (12) takes 2, bare hands (5) take 3. B42 publishes no fawn HP;
 * 15 sits between the rabbit's 10 and the adult deer's 40, so a
 * fawn is the one deer a player can take down without a gun. */
export const FAWN_HP = 15;
/** Flee radius vs a walking player (metres) — a fawn is less wary
 * than an adult deer (18m): same as a rabbit (12m). Own number. */
export const FAWN_FLEE_RADIUS = 12;
/** Sneaking lets the player get closer (B42: sneaking near wild
 * animals is how you get close) — 6m, same as a rabbit. */
export const FAWN_FLEE_RADIUS_SNEAK = 6;
/** A fawn also flees a zombie that wanders close (zombies do NOT
 * chase fawns — B42: animals cannot become zombies — but the fawn
 * still runs). 8m, same as a rabbit. */
export const FAWN_ZOMBIE_FLEE_RADIUS = 8;
/** Flee speed — 4.5 m/s, SLOWER than a sprinting player (6.5 m/s)
 * but faster than a walking one (4.2 m/s): you CAN run a fawn down
 * on foot, unlike an adult deer (7.0). That is the fawn's whole
 * point — the easy deer, for a player without a rifle. Own number,
 * fitted to the game's speeds. */
export const FAWN_FLEE_SPEED = 4.5;
/** Wander speed — a slow graze around its mother. */
export const FAWN_WANDER_SPEED = 1.0;
/** Beyond this distance a fleeing fawn starts calming down. */
export const FAWN_CALM_RADIUS = 20;
/** Seconds the threat must stay beyond the calm radius before the
 * fawn goes back to wandering. */
export const FAWN_CALM_TIME_SEC = 3;
/** Fawns per zone — GĐ79: fawns no longer spawn 1/zone on their
 * own; they spawn as part of the herd (1-2 per herd, see the
 * herd constants below), always next to a doe of the herd when
 * the herd has one (B42: deer travel in family groups — "2-5
 * does plus at most 1 buck and the fawns"). A motherless fawn
 * (no doe in the zone) spawns on open grass and wanders freely. */
/** Spawn tries to keep fawns this far from the player at spawn
 * (the doe it stands next to is already 60m out, so this only
 * binds the motherless fallback). */
export const FAWN_SPAWN_MIN_PLAYER_DIST = 60;
/** Respawn trickle only places fawns at least this far away (out
 * of sight, like the rabbit/deer trickles). */
export const FAWN_RESPAWN_MIN_PLAYER_DIST = 60;
/** Seconds between respawn-trickle attempts. */
export const FAWN_RESPAWN_INTERVAL_SEC = 30;
/** Butcher timed action (seconds of real time) — a fawn is a
 * small job, between the rabbit's 8s and the adult deer's 20s. */
export const FAWN_BUTCHER_TIME_SEC = 10;
/** Butcher yield — 2 raw meat (same as a rabbit: "One deer done
 * right feeds you for days" is the ADULT; a fawn is a snack) + 1
 * SMALL hide (the `rabbit_hide` item — B42's Fawn Hide is its own
 * hide, but the game has only two hide sizes and a fawn's hide is
 * a small one, so it reuses the rabbit-hide item and the pouch
 * recipe) + 1 sinew ("Bigger animals give more" — a fawn gives
 * some) + NO bones (too small to carve, same call as the rabbit —
 * see the module header). Meat is the existing `meat_raw` item,
 * so it cooks through the existing `cook_meat` recipe. */
export const FAWN_BUTCHER_MEAT = 2;
export const FAWN_BUTCHER_HIDE = 1;
export const FAWN_BUTCHER_SINEW = 1;
export const FAWN_BUTCHER_BONES = 0;
/** Carcasses never rot; the cap only stops the list growing forever
 * (fawns are rare, so 10 is plenty). */
export const FAWN_CARCASS_CAP = 10;
/** Follow radius (metres) — a calm fawn wanders within this
 * distance of its mother doe; past it, it turns back toward her
 * (see the anchor in tickAnimal). */
export const FAWN_FOLLOW_RADIUS = 8;
/** Spawn ring around the mother doe (metres) — a fawn spawns 2-4m
 * from its mother, on grass (close enough to read as "with her",
 * far enough not to overlap her). */
export const FAWN_SPAWN_RING_MIN = 2;
export const FAWN_SPAWN_RING_MAX = 4;

// --- grazing constants (GĐ80 — own numbers unless noted) --------------

/** Chance a calm deer/fawn stops to graze instead of picking a new
 * wander target, per arrival on grass. 0.4: a deer spends a good
 * share of its calm time eating (B42: eat is one of the three
 * animal actions), but it still wanders — the herd drifts, it
 * does not stand in one spot all day. */
export const GRAZE_CHANCE = 0.4;
/** Graze duration (seconds of real time) — 10-30s standing still
 * with its head down, then it moves on. Real seconds, like every
 * other animal timer (retarget, calm) — the game's clock-driven
 * things (bleed, rot) use game-minutes, animal behaviour does
 * not. Long enough to watch (and to sneak up on), short enough
 * that a herd keeps drifting. */
export const GRAZE_MIN_SEC = 10;
export const GRAZE_MAX_SEC = 30;
/** Alert penalty while grazing (metres) — a deer with its head
 * down spots a threat 2m later: ALL three flee radii shrink by
 * this while it eats (deer 18/10/10m -> 16/8/8m; fawn 12/6/8m ->
 * 10/4/6m). A sneaking player gets 2m closer to a grazing deer
 * — the graze is a hunting opportunity, not just scenery. */
export const GRAZE_ALERT_PENALTY_M = 2;

// --- sleep constants (GĐ81 — own numbers unless noted) --------------

/** Night window for the sleep roll (game hours) — 22:00-05:00.
 * See the GĐ81 header note: vanilla B42.20 has NO fixed sleep
 * window (the windows are commented out in the files; herds
 * sleep when the sleep timer fires), so this window is the
 * brief's design, not a B42 number — real deer do bed down at
 * night too, and night sleep makes night hunting a thing. */
export const SLEEP_START_HOUR = 22;
export const SLEEP_END_HOUR = 5;
/** Chance a calm animal lies down to sleep instead of picking a
 * new wander target, per arrival at night. 0.5: a herd spends
 * most of the night bedding down, with brief wanderings between
 * sleeps (vanilla sleeps are 60 game-minutes on a 1500-1900 min
 * timer — this phase's roll is denser, so animals are actually
 * found asleep at night instead of almost never). */
export const SLEEP_CHANCE = 0.5;
/** Sleep duration (seconds of real time) — 150-450s = 1-3 game
 * hours at normal clock speed (1 game-hour is 150 real seconds
 * at SURVIVAL.minPerRealSec 0.4). Real seconds, like every other
 * animal timer (retarget, calm, graze) — the clock runs 10x
 * while the player sleeps, so a sleeping animal is woken by
 * daybreak instead of by the timer when the player fast-forwards
 * through the night (see the daybreak rule in tickAnimal).
 * Vanilla sleeps are 60 game-minutes (steamsolo, read from the
 * B42.20 files); 1-3 hours here is the brief's design. */
export const SLEEP_MIN_SEC = 150;
export const SLEEP_MAX_SEC = 450;
/** Alert penalty while sleeping (metres) — a sleeping animal
 * spots a threat 4m later: ALL three flee radii shrink by this
 * while it sleeps (deer 18/10/10m -> 14/6/6m; fawn and rabbit
 * 12/6/8m -> 8/2/4m). A sneaking player gets 4m closer to a
 * sleeping animal — night hunting is the point of the sleep
 * state, not just scenery. */
export const SLEEP_ALERT_PENALTY_M = 4;

/** True when the game hour is inside the animals' night window
 * (GĐ81: 22:00-05:00 — the sleep roll only fires at night, and
 * a sleeping animal wakes at daybreak). */
export function isAnimalNightHour(hour: number): boolean {
  return hour >= SLEEP_START_HOUR || hour < SLEEP_END_HOUR;
}

/** Deterministic sleep roll (GĐ81): same shape as grazeHash, a
 * different hash stream (different constants) so sleep rolls are
 * independent of graze rolls. `salt` picks a stream (0 = the
 * sleep decision, 1 = the sleep duration). Pure — the step takes
 * no Math.random — so a test can count sleepers over many seeds
 * and expect ~SLEEP_CHANCE of them. */
export function sleepHash(seed: number, n: number, salt: number): number {
  const s = Math.sin(seed * 26.651 + n * 11.135 + salt * 7.77) * 24634.6345;
  return s - Math.floor(s);
}

/** The loud-noise startle (GĐ81): the nearest noise event whose
 * radius reaches the animal, else null. Only sleeping animals
 * consult it (see tickAnimal) — vanilla B42 animals have no
 * noise sense at all ("Neither does a gunshot"), so this is our
 * own addition: a gunshot / car crash / house alarm within earshot
 * wakes a sleeping animal, which flees AWAY from the noise
 * position (the returned point is the threat to run from). */
export function noiseStartleThreat(
  noises: { x: number; y: number; radius: number }[],
  ax: number,
  ay: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const n of noises) {
    const d = Math.hypot(n.x - ax, n.y - ay);
    if (d < n.radius && d < bestD) {
      best = { x: n.x, y: n.y };
      bestD = d;
    }
  }
  return best;
}

/** The fawn's numbers as a spec. GĐ80: fawns graze like adults
 * (same chance — a fawn eats beside its mother). GĐ81: fawns
 * sleep like adults (same chance — a fawn beds down beside its
 * mother). */
export const FAWN_SPEC: AnimalSpec = {
  fleeRadius: FAWN_FLEE_RADIUS,
  fleeRadiusSneak: FAWN_FLEE_RADIUS_SNEAK,
  zombieFleeRadius: FAWN_ZOMBIE_FLEE_RADIUS,
  fleeSpeed: FAWN_FLEE_SPEED,
  wanderSpeed: FAWN_WANDER_SPEED,
  calmRadius: FAWN_CALM_RADIUS,
  calmTimeSec: FAWN_CALM_TIME_SEC,
  grazeChance: GRAZE_CHANCE,
  sleepChance: SLEEP_CHANCE,
};

/** The rabbit's numbers as a spec (drives tickAnimal / animalThreat
 * — bit-identical to the old rabbit-only step). GĐ80: NO
 * grazeChance — rabbits never graze (they eat differently; the
 * visible head-down graze is deer + fawns only). GĐ81: rabbits
 * DO sleep (same chance as deer — a rabbit beds down at night
 * like everything else). */
export const RABBIT_SPEC: AnimalSpec = {
  fleeRadius: RABBIT_FLEE_RADIUS,
  fleeRadiusSneak: RABBIT_FLEE_RADIUS_SNEAK,
  zombieFleeRadius: RABBIT_ZOMBIE_FLEE_RADIUS,
  fleeSpeed: RABBIT_FLEE_SPEED,
  wanderSpeed: RABBIT_WANDER_SPEED,
  calmRadius: RABBIT_CALM_RADIUS,
  calmTimeSec: RABBIT_CALM_TIME_SEC,
  sleepChance: SLEEP_CHANCE,
};
/** The deer's numbers as a spec. GĐ80: deer graze (chance 0.4
 * per wander-arrival on grass). GĐ81: deer sleep (chance 0.5
 * per wander-arrival at night). */
export const DEER_SPEC: AnimalSpec = {
  fleeRadius: DEER_FLEE_RADIUS,
  fleeRadiusSneak: DEER_FLEE_RADIUS_SNEAK,
  zombieFleeRadius: DEER_ZOMBIE_FLEE_RADIUS,
  fleeSpeed: DEER_FLEE_SPEED,
  wanderSpeed: DEER_WANDER_SPEED,
  calmRadius: DEER_CALM_RADIUS,
  calmTimeSec: DEER_CALM_TIME_SEC,
  grazeChance: GRAZE_CHANCE,
  sleepChance: SLEEP_CHANCE,
};

// --- herd constants (GĐ79 — own numbers unless noted) --------------------

/** Deer herds per zone — exactly ONE family group per zone (B42:
 * deer travel in family groups; one herd per zone keeps the herd
 * a find, not background — the meadow it lives on is one place). */
export const HERD_COUNT_PER_ZONE = 1;
/** Does per herd — B42's migration table says "2-5 does plus at
 * most 1 buck and the fawns"; this phase uses the low end (2-3)
 * so a herd is 4-6 animals total — a Hanoi park meadow is small,
 * and 4-6 deer already read as a herd on screen. */
export const HERD_DOES_MIN = 2;
export const HERD_DOES_MAX = 3;
/** Fawns per herd — 1-2, each attached to a doe of the herd (the
 * GĐ78 mother anchor). */
export const HERD_FAWNS_MIN = 1;
export const HERD_FAWNS_MAX = 2;
/** Herd radius (metres) — a calm adult wanders around the herd
 * centre within this radius (the same anchor the fawn uses for
 * its mother — see tickAnimal). 15m keeps the whole family on
 * one meadow without stacking them on top of each other. */
export const HERD_RADIUS = 15;
/** Alarm radius (metres) — a fleeing herd member alarms
 * herd-mates this close to it: they flee the same threat too
 * (white-tailed deer flag and warn the herd — B42 publishes no
 * alarm radius; 25m is our own, about the deer's calm radius,
 * so the alarm does not outrun the deer's own senses by much). */
export const HERD_ALARM_RADIUS = 25;
/** Spawn ring around the herd centre (metres) — adults spawn
 * 2-8m from the centre, on grass (close enough to read as
 * "together on one meadow", far enough not to overlap). */
export const HERD_SPAWN_RING_MIN = 2;
export const HERD_SPAWN_RING_MAX = 8;

/** One herd's composition — always exactly 1 buck (B42: "at most
 * 1 buck"), 2-3 does, 1-2 fawns. */
export interface HerdComposition {
  bucks: number;
  does: number;
  fawns: number;
}

/** Roll a herd's composition. `rand` is the caller's random
 * supplier (Math.random in the scene, a seeded one in tests). */
export function pickHerdComposition(rand: () => number): HerdComposition {
  return {
    bucks: 1,
    does: HERD_DOES_MIN + Math.floor(rand() * (HERD_DOES_MAX - HERD_DOES_MIN + 1)),
    fawns: HERD_FAWNS_MIN + Math.floor(rand() * (HERD_FAWNS_MAX - HERD_FAWNS_MIN + 1)),
  };
}

/** Total animals in a herd (4-6). */
export function herdSize(c: HerdComposition): number {
  return c.bucks + c.does + c.fawns;
}

/** One alarmed herd-mate: its position + the threat that alarmed
 * it (the scene recomputes the threat each frame from the fleeing
 * animal — a threat that moved out of range stops alarming). */
export interface HerdAlarm {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** The threat an animal should flee from because an alarmed
 * herd-mate shared it: the nearest alarmed herd-mate within
 * HERD_ALARM_RADIUS, else null. (The animal flees AWAY from the
 * shared threat position — the alarm tells it WHERE the danger
 * is, not just that there is danger.) */
export function herdAlarmThreat(
  alarms: HerdAlarm[],
  ax: number,
  ay: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const al of alarms) {
    const d = Math.hypot(al.x - ax, al.y - ay);
    if (d < HERD_ALARM_RADIUS && d < bestD) {
      best = { x: al.tx, y: al.ty };
      bestD = d;
    }
  }
  return best;
}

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

/** Flat fawn butcher yield (GĐ78 — 2 meat like a rabbit + 1 SMALL
 * hide (the `rabbit_hide` item) + 1 sinew, no bones). */
export function butcherFawnYield(): { meat: number; hide: number; sinew: number; bones: number } {
  return {
    meat: FAWN_BUTCHER_MEAT,
    hide: FAWN_BUTCHER_HIDE,
    sinew: FAWN_BUTCHER_SINEW,
    bones: FAWN_BUTCHER_BONES,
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

/** A fawn spawn point next to its mother doe: `tryPoint` yields
 * candidate points in the 2-4m ring around the doe (the scene
 * supplies them); `accept` is the scene's grass test. Tries
 * `attempts` candidates, keeps the first acceptable one; returns
 * null when the ring has no grass (the scene falls back to open
 * grass anywhere, and the fawn is motherless). The doe's distance
 * from the player is the caller's job — a doe is already 60m out
 * at spawn, so a fawn 2-4m from her is out of sight too. */
export function pickFawnNearDoe(
  tryPoint: () => { x: number; y: number },
  accept: (x: number, y: number) => boolean,
  attempts = 20,
): { x: number; y: number } | null {
  for (let i = 0; i < attempts; i++) {
    const p = tryPoint();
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
  // GĐ80: a grazing animal has its head down — it spots a threat
  // GRAZE_ALERT_PENALTY_M later. All three radii shrink while it
  // eats (a grazing deer notices a walking player at 16m not
  // 18m, a sneaking one at 8m not 10m, a zombie at 8m not 10m).
  // GĐ81: a SLEEPING animal is drowsier still — it spots a threat
  // SLEEP_ALERT_PENALTY_M later (a sleeping deer notices a walking
  // player at 14m not 18m, a sneaking one at 6m not 10m, a zombie
  // at 6m not 10m). The graze and sleep penalties never stack
  // (an animal is never in both states at once).
  const pen =
    a.state === 'graze' ? GRAZE_ALERT_PENALTY_M : a.state === 'sleep' ? SLEEP_ALERT_PENALTY_M : 0;
  const pr = Math.max(1, (sneaking ? spec.fleeRadiusSneak : spec.fleeRadius) - pen);
  const zr = Math.max(1, spec.zombieFleeRadius - pen);
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  const pd = Math.hypot(px - a.x, py - a.y);
  if (pd < pr) {
    best = { x: px, y: py };
    bestD = pd;
  }
  for (const z of zombies) {
    const zd = Math.hypot(z.x - a.x, z.y - a.y);
    if (zd < zr && zd < bestD) {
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

/** Deterministic graze roll (GĐ80): a hash of the animal's seed +
 * how many graze decisions it has made, in [0, 1). Pure — the
 * step takes no Math.random — so a test can count grazes over
 * many seeds and expect ~GRAZE_CHANCE of them. `salt` picks a
 * different hash stream (0 = the graze decision, 1 = the graze
 * duration) so the two rolls are independent. */
export function grazeHash(seed: number, n: number, salt: number): number {
  const s = Math.sin(seed * 12.9898 + n * 78.233 + salt * 39.346) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * One animal step (pure apart from mutating `a` in place, like the
 * zombie step). `isBlocked` is the scene's wall/water test; movement
 * is axis-separated so a fleeing animal slides along walls instead
 * of teleporting through them (same helper the zombies use).
 *
 * `anchor` (GĐ78, fawns only): the mother doe's current position +
 * the follow radius. A calm anchored animal picks its wander
 * targets around the anchor (never straying past the radius) and
 * turns back toward her the moment it does — a fawn grazes around
 * its mother. Fleeing ignores the anchor (the flee branch above
 * overwrites the target every frame). Rabbits and adult deer pass
 * no anchor, so their step is bit-identical to before.
 *
 * `isGrass` (GĐ80, deer + fawns only): the scene's grass test. A
 * calm animal that just arrived (or whose retarget expired) rolls
 * GRAZE_CHANCE to stop and graze instead of picking a new wander
 * target — but only standing on grass, only when it is not being
 * forced back by its anchor, and only for specs with a
 * grazeChance (rabbits have none). Grazing does NOT heal.
 *
 * `isNight` (GĐ81): true inside the animals' night window
 * (22:00-05:00 — the scene passes isAnimalNightHour). A calm
 * animal that just arrived, at night, rolls SLEEP_CHANCE to lie
 * down and sleep instead of walking on — but only when it is not
 * being forced back by its anchor, and only for specs with a
 * sleepChance (all three species have one). Grazing is a DAYTIME
 * action: the graze roll never fires at night, and the sleep roll
 * never fires by day — night is walk/sleep, day is walk/eat.
 * A sleeping animal wakes at daybreak even if its timer has not
 * run out (the player may have fast-forwarded the night at 10x).
 *
 * `noises` (GĐ81): the scene's live noise events ({x, y, radius}
 * — the same list the zombies investigate). Only a SLEEPING
 * animal consults it: a loud noise that reaches it (a gunshot /
 * car crash / house alarm within its radius) startles it awake
 * and it flees away from the noise the same frame. Wandering /
 * grazing animals never noise-startle (vanilla B42 animals have
 * no noise sense at all — see the module header — so this path
 * is sleeping-only by design).
 *
 * Returns `'fled'` exactly on the wander -> flee transition (the
 * scene shows the "Có thỏ!" / "Có hươu!" notice once per run on
 * it), else null. A graze -> flee transition also reports 'fled'
 * (a grazing deer that bolts is still a first sighting). A
 * sleep -> flee transition also reports 'fled' (a sleeping
 * animal startled awake is still a first sighting).
 *
 * `alarms` (GĐ79, deer + fawns only — rabbits are solitary and
 * never get one): alarmed herd-mates, each with the threat that
 * scared it. An animal that does not see a threat itself still
 * flees when an alarmed herd-mate is within HERD_ALARM_RADIUS
 * of it — it flees AWAY from the shared threat position.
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
  anchor?: { x: number; y: number; radius: number },
  alarms?: HerdAlarm[],
  isGrass?: (x: number, y: number) => boolean,
  isNight?: boolean,
  noises?: { x: number; y: number; radius: number }[],
): 'fled' | null {
  // GĐ80: old callers (and old tests) build Animal literals without
  // the graze fields — normalise them so the step never does
  // arithmetic on undefined (a grazing animal always sets them,
  // and the scene initialises them at spawn).
  if (a.grazeT === undefined) a.grazeT = 0;
  if (a.grazeRolls === undefined) a.grazeRolls = 0;
  // GĐ81: same for the sleep fields (old literals have neither).
  if (a.sleepT === undefined) a.sleepT = 0;
  if (a.sleepRolls === undefined) a.sleepRolls = 0;
  // GĐ79: the herd alarm — a herd-mate that already fled shares
  // the threat that scared it, so a nearby herd-mate flees too.
  const threat =
    animalThreat(a, px, py, sneaking, zombies, spec) ??
    (alarms ? herdAlarmThreat(alarms, a.x, a.y) : null);
  let fled: 'fled' | null = null;
  if (threat) {
    if (a.state !== 'flee') {
      a.state = 'flee';
      fled = 'fled';
    }
    a.grazeT = 0; // GĐ80: a scared grazer stops eating at once
    a.sleepT = 0; // GĐ81: a scared sleeper wakes at once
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
    // GĐ79: a fleeing animal that already ran to its target and
    // stopped (no threat in range, target reached) calms down
    // after the usual 3s even inside the calm radius — otherwise
    // an alarmed herd-mate could stand frozen in flee state
    // forever with the player between the flee radius and the
    // calm radius (the old code only counted calm time beyond
    // the calm radius, so it never calmed there).
    const arrived = Math.hypot(a.tx - a.x, a.ty - a.y) < 0.3;
    if (pd > spec.calmRadius || arrived) {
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
  // GĐ81: sleeping — a sleeping animal lies still until its timer
  // runs out (then it goes back to wandering with a fresh target),
  // until day breaks (a sleeping animal never sleeps past 05:00 —
  // the player may have fast-forwarded the night at 10x, so the
  // timer alone cannot end a sleep), or until a loud noise
  // startles it (the noise check runs first — a startled animal
  // bolts the same frame, falling through to the movement code
  // below at flee speed). Sleeping does NOT heal: hp is untouched
  // here (a wounded animal that sleeps still bleeds out on the
  // scene's GĐ76 timer). The phase advances slowly so the draw
  // can breathe. A threat already fled above (the threat branch
  // runs first), so a sleeping animal that is scared bolts the
  // same frame — sleeping never delays fleeing.
  if (a.state === 'sleep') {
    if (!isNight) {
      a.state = 'wander';
      a.sleepT = 0;
      a.retarget = 0;
      return null;
    }
    const noise = noises ? noiseStartleThreat(noises, a.x, a.y) : null;
    if (noise) {
      a.state = 'flee';
      a.sleepT = 0;
      fled = 'fled';
      a.fleeT += dt;
      a.calmT = 0;
      // flee directly away from the noise, same shape as the
      // threat branch above (with the same jitter, so two animals
      // do not run the same line)
      const ndx = a.x - noise.x;
      const ndy = a.y - noise.y;
      const nd = Math.hypot(ndx, ndy) || 1;
      const njx = Math.sin(a.seed * 7.3) * 0.35;
      const njy = Math.cos(a.seed * 5.1) * 0.35;
      a.tx = a.x + (ndx / nd + njx) * 4;
      a.ty = a.y + (ndy / nd + njy) * 4;
    } else {
      a.sleepT -= dt;
      a.phase += dt * 0.5;
      if (a.sleepT <= 0) {
        a.state = 'wander';
        a.sleepT = 0;
        a.retarget = 0;
      }
      return null;
    }
  }
  // GĐ80: grazing — a deer/fawn that stopped to eat stands still
  // with its head down until the timer runs out (then it goes
  // back to wandering with a fresh target). The phase advances
  // slowly so the draw can nibble. A threat already fled above
  // (the threat branch runs first), so a grazing animal that is
  // scared bolts the same frame — grazing never delays fleeing.
  // Grazing does NOT heal: hp is untouched here (a wounded deer
  // that grazes still bleeds out on the scene's GĐ76 timer).
  if (a.state === 'graze') {
    a.grazeT -= dt;
    a.phase += dt * 3;
    if (a.grazeT <= 0) {
      a.state = 'wander';
      a.grazeT = 0;
      a.retarget = 0;
    }
    return null;
  }
  const speed = a.state === 'flee' ? spec.fleeSpeed : spec.wanderSpeed;
  if (a.state === 'wander') {
    a.retarget -= dt;
    // GĐ78: an anchored animal (a fawn with its mother) never
    // strays past the anchor radius — force a re-pick the moment it
    // does, so it turns back toward its mother instead of wandering
    // off alone.
    // GĐ80: an anchor-forced re-pick never grazes — a fawn that
    // strayed past its mother turns back toward her, it does not
    // stop to eat out there alone.
    const anchorForced =
      !!anchor && Math.hypot(a.x - anchor.x, a.y - anchor.y) > anchor.radius;
    if (anchorForced) a.retarget = 0;
    if (a.retarget <= 0 || Math.hypot(a.tx - a.x, a.ty - a.y) < 0.3) {
      // GĐ81: the sleep roll — a calm animal that just arrived,
      // at night, lies down instead of walking on. The roll is
      // deterministic (seed + decision count), and the counter
      // advances on EVERY night decision, sleep or not, so an
      // animal that rolled "no" once rolls differently next time.
      // Sleep needs no grass (unlike graze) — a deer beds down
      // where it stands. An anchor-forced re-pick never sleeps
      // (a fawn that strayed past its mother turns back toward
      // her, it does not stop to sleep out there alone — same
      // rule as the graze roll below).
      let slept = false;
      if (!anchorForced && isNight && spec.sleepChance) {
        const roll = sleepHash(a.seed, a.sleepRolls, 0);
        a.sleepRolls++;
        if (roll < spec.sleepChance) {
          a.state = 'sleep';
          a.sleepT =
            SLEEP_MIN_SEC + sleepHash(a.seed, a.sleepRolls, 1) * (SLEEP_MAX_SEC - SLEEP_MIN_SEC);
          a.retarget = 0;
          slept = true;
        }
      }
      // GĐ80: the graze roll — a calm animal that just arrived,
      // standing on grass, stops to eat instead of walking on.
      // The roll is deterministic (seed + decision count), and the
      // counter advances on EVERY decision, graze or not, so a
      // deer that rolled "no" once rolls differently next time.
      // GĐ81: grazing is a DAYTIME action — the graze roll never
      // fires at night (night is walk/sleep, day is walk/eat).
      let grazed = false;
      if (!slept && !isNight && !anchorForced && spec.grazeChance && isGrass && isGrass(a.x, a.y)) {
        const roll = grazeHash(a.seed, a.grazeRolls, 0);
        a.grazeRolls++;
        if (roll < spec.grazeChance) {
          a.state = 'graze';
          a.grazeT =
            GRAZE_MIN_SEC + grazeHash(a.seed, a.grazeRolls, 1) * (GRAZE_MAX_SEC - GRAZE_MIN_SEC);
          a.retarget = 0;
          grazed = true;
        }
      }
      if (!slept && !grazed) {
        const an = a.seed * 6.283 + a.phase * 0.7;
        const dist = 3 + ((a.seed * 13) % 5);
        // GĐ78: anchored wander targets centre on the anchor (the
        // mother), at a distance inside the follow radius — the fawn
        // grazes around its mother, it does not wander off. Fleeing
        // ignores the anchor (the flee branch above overwrites tx/ty
        // every frame while a threat is near).
        const cx = anchor ? anchor.x : a.x;
        const cy = anchor ? anchor.y : a.y;
        const cd = anchor ? 1 + ((a.seed * 13) % Math.max(1, anchor.radius - 1)) : dist;
        a.tx = cx + Math.cos(an) * cd;
        a.ty = cy + Math.sin(an) * cd;
        a.retarget = 4 + ((a.seed * 29) % 4);
      }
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

/** Rabbit step (GĐ74 wrapper — same numbers as before). GĐ81: +
 * the night flag and the live noises — a sleeping rabbit wakes
 * at daybreak and startles at a loud noise. */
export function tickRabbit(
  r: Rabbit,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
  isNight?: boolean,
  noises?: { x: number; y: number; radius: number }[],
): 'fled' | null {
  return tickAnimal(r, dt, px, py, sneaking, zombies, isBlocked, RABBIT_SPEC, undefined, undefined, undefined, isNight, noises);
}

/** Deer step (GĐ75 — same shape, deer spec; GĐ79: + the herd
 * anchor — a calm deer grazes around the herd centre — and the
 * herd alarm — a nearby fleeing herd-mate scares it too. GĐ80:
 * + the grass test — a calm deer on grass may stop to graze.
 * GĐ81: + the night flag and the live noises — a sleeping deer
 * wakes at daybreak and startles at a loud noise). */
export function tickDeer(
  d: Deer,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
  anchor?: { x: number; y: number; radius: number },
  alarms?: HerdAlarm[],
  isGrass?: (x: number, y: number) => boolean,
  isNight?: boolean,
  noises?: { x: number; y: number; radius: number }[],
): 'fled' | null {
  return tickAnimal(d, dt, px, py, sneaking, zombies, isBlocked, DEER_SPEC, anchor, alarms, isGrass, isNight, noises);
}

/** Fawn threat (GĐ78 — same shape, fawn spec). */
export function fawnThreat(
  f: Fawn,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
): { x: number; y: number } | null {
  return animalThreat(f, px, py, sneaking, zombies, FAWN_SPEC);
}

/** Fawn step (GĐ78 — same shape, fawn spec, plus the mother anchor:
 * a calm fawn wanders around its mother doe; a motherless fawn
 * (anchor undefined) wanders freely, like a rabbit. GĐ79: + the
 * herd alarm — a nearby fleeing herd-mate scares it too, so a
 * fawn bolts with its mother instead of waiting to be noticed.
 * GĐ80: + the grass test — a calm fawn on grass may stop to
 * graze beside its mother. GĐ81: + the night flag and the live
 * noises — a sleeping fawn wakes at daybreak and startles at a
 * loud noise). */
export function tickFawn(
  f: Fawn,
  dt: number,
  px: number,
  py: number,
  sneaking: boolean,
  zombies: { x: number; y: number }[],
  isBlocked: (x: number, y: number) => boolean,
  anchor?: { x: number; y: number; radius: number },
  alarms?: HerdAlarm[],
  isGrass?: (x: number, y: number) => boolean,
  isNight?: boolean,
  noises?: { x: number; y: number; radius: number }[],
): 'fled' | null {
  return tickAnimal(f, dt, px, py, sneaking, zombies, isBlocked, FAWN_SPEC, anchor, alarms, isGrass, isNight, noises);
}
