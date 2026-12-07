// GĐ10 — Save / load (Project Zomboid-style permadeath).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// The run is saved to localStorage as one JSON document:
//   - versioned (SAVE_VERSION): an old save is discarded cleanly with
//     a notice, never a crash — validateSave() returns null for
//     anything that is not a well-formed save of the current version.
//   - a corrupt save (bad JSON, wrong shapes) also returns null —
//     the game must never brick on a bad save.
//   - on death the save is DELETED (Zomboid permadeath: the dead run
//     is gone; "Chơi lại" starts a fresh run with the same character).
//   - autosave runs every in-game hour + on quit-to-menu.
//
// All game state is plain data (ItemInstance / MedicalState /
// SkillsState / CarState / Plot / Interior / BarricadeState are
// already plain objects in their modules). MapScene maps its live
// state (Zombie / Horde / Built / Generator / Maps) to these plain
// shapes in collectSaveData() and back in applySaveData().

import type { ItemInstance } from './items';
import { Inventory, ITEM_DEFS, isRemovedItemId } from './items';
import type { MedicalState } from './medical';
import type { SkillsState, CharacterChoice } from './skills';
import type { CarState } from './vehicles';
import type { Plot } from './food';
import type { Interior } from './interior';
import type { BarricadeState } from './crafting';
import type { DifficultyId } from './difficulty';
import type { HeliFlightState } from './helicopter';
import type { LootedContainer } from './lootRespawn';
import type { Campfire } from './fire';
import type { Trap, TrapAnimalId } from './trapping';
import type { WindowSave } from './windows';
import type { SheetRope } from './floors';
import type { BikeState } from './twowheel';
import type { MapNote } from './worldmap';
import type { Safehouse } from './safehouse';
import type { ExerciseSave } from './exercise';
import type { WeightSave } from './weight';
import type { MoodSave } from './moodles';
import type { SmokingSave } from './smoking';
import type { SleepSave } from './sleep';
import type { BloodSave } from './blood';
import type { MedsSave } from './meds';
import type { AlcoholSave } from './alcohol';
import { COMPOST, type CompostBin } from './compost';
import { checkMapFp } from './mapFingerprint';

// Bumped 1 -> 2 on 2026-12-07: the 3D commit (3ac8323) regenerated all
// map JSONs (MS AI footprints merged in), so ~98% of stored building
// indices (bIdx) now point at different houses — a v1 save would load
// into silently corrupt world state (interiors, loot, barricades,
// safehouses keyed by bIdx). v1 saves are discarded with a notice;
// there is no migration, by user decision.
// Bumped 2 -> 3 on 2026-12-07 (Overpass regen): the full-relation
// re-fetch reshuffled building order again, so v2 saves are discarded
// for the same reason.
export const SAVE_VERSION = 3;
export const SAVE_KEY = 'zomboid-hanoi-save-v1';

/** Plain (JSON-safe) zombie state — mirrors MapScene's Zombie. */
export interface ZombieSave {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  type: string;
  walk: number;
  chase: number;
  horde: number;
  state: string;
  targetX: number;
  targetY: number;
  retarget: number;
  attackCd: number;
  stuck: number;
  stuckX: number;
  stuckY: number;
  stuckT: number;
  phase: number;
  shirt: number;
  pants: number;
  seed: number;
  deathT: number;
  carHitCd: number;
  faceX: number;
  faceY: number;
  losT: number;
  los: boolean;
  lastSeenX: number;
  lastSeenY: number;
  loseT: number;
  invX: number;
  invY: number;
  invT: number;
}

export interface HordeSave {
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  retarget: number;
  radius: number;
}

export interface BuiltSave {
  x: number;
  y: number;
  kind: string;
  loot: ItemInstance[];
  water?: number;
  /** GĐ52: composter bin state (absent = not a composter / old save) */
  compost?: CompostBin;
}

export interface GeneratorSave {
  x: number;
  y: number;
  fuel: number;
  on: boolean;
  /** GĐ14: condition 0-100 (missing = 100 — a generator that never
   * wore down, e.g. from an old save, is at full condition). */
  condition?: number;
}

/** GĐ14: a motion sensor placed on a door — building index + the last
 * game-minute it alerted (the 5-minute cooldown is measured from it). */
export interface SensorSave {
  bIdx: number;
  lastAlertMin: number;
}

/** GĐ13: a corpse on the ground — position + what it was + its
 * (possibly partly looted) loot + when it died (rot is measured
 * from bornMin, so the round-trip must preserve it exactly). */
export interface CorpseSave {
  id: number;
  x: number;
  y: number;
  type: string;
  shirt: number;
  pants: number;
  seed: number;
  bornMin: number;
  loot: ItemInstance[];
}

/** GĐ12: helicopter event schedule + in-progress flight. Optional —
 * saves from before this feature do not have it (the scene migrates
 * by rolling the schedule forward from the run seed). */
export interface HelicopterSave {
  /** absolute game-minute the next event starts */
  nextEventMin: number;
  /** event index (0 = first event of the run) */
  nextEventIndex: number;
  /** the day-before radio warning already aired for the pending event */
  warned: boolean;
  /** the flight in progress, null when no event is running */
  flight: HeliFlightState | null;
}

/** GĐ13: house burglar alarms. Optional — saves from before this
 * feature do not have it (the scene starts fresh: flags are
 * re-derived from the run seed, nothing triggered). */
export interface AlarmSave {
  /** house indices whose alarm has already gone off (spent) */
  triggered: number[];
  /** the alarm currently wailing (null = none); endMin is the
   * absolute game-minute the siren stops */
  active: { bIdx: number; endMin: number } | null;
}

export interface PickupSave {
  x: number;
  y: number;
  defId: string;
  taken: boolean;
}

export interface GroundItemSave {
  x: number;
  y: number;
  item: ItemInstance;
}

export interface InventorySave {
  items: ItemInstance[];
  /** index into items, -1 = none */
  wornBackpack: number;
  wornOuter: number;
  equippedWeapon: number;
  /** e2e-audit: base carry capacity (kg) at save time. It is derived
   * from Strength + strong/weak traits, and the scene re-derives it on
   * load — persisting it here makes the round-trip exact even if the
   * scene applies the derived value to the wrong inventory object
   * (see MapScene.applySaveData). Optional: old saves do not have it
   * and fall back to the 12 kg default. */
  baseCapacity?: number;
}

export interface RunSave {
  runSeed: number;
  clockMin: number;
  /** GĐ46: erosion stage at save time (optional — old saves do not
   * have it; they load with the stage derived from the day survived). */
  erosionStage?: number;
  kills: number;
  player: {
    x: number;
    y: number;
    facing: number;
    health: number;
    hunger: number;
    thirst: number;
    fatigue: number;
    bodyTemp: number;
    wetness: number;
    panic: number;
    sneaking: boolean;
    /** GĐ17: walkable floor index (0 = ground floor; absent in old saves = 0) */
    floor?: number;
  };
  character: CharacterChoice;
  skills: SkillsState;
  inventory: InventorySave;
  medical: MedicalState;
  zombies: ZombieSave[];
  hordes: HordeSave[];
  pickups: PickupSave[];
  groundItems: GroundItemSave[];
  containerLoot: [string, ItemInstance[]][];
  /** GĐ13: loot respawn — per world container the game-time it was
   * last looted (+ the last refill time and its position). Optional:
   * saves from before this feature do not have it, and migrate as
   * "never looted" (no container refills until the player loots it
   * again after the update — the safe migration: no surprise refills
   * of containers the player only peeked at). */
  containerLooted?: [string, LootedContainer][];
  doorOpen: [string, boolean][];
  interiors: [number, Interior][];
  barricades: [string, BarricadeState][];
  built: BuiltSave[];
  plots: [string, Plot][];
  generators: GeneratorSave[];
  /** GĐ14: motion sensors placed on doors (optional — saves from
   * before this feature do not have it; the scene starts empty then). */
  sensors?: SensorSave[];
  cars: CarState[];
  /** GĐ13: corpses with their loot (optional — saves from before
   * this feature do not have it; the scene starts empty then). */
  corpses?: CorpseSave[];
  /** index into cars, -1 = on foot */
  driving: number;
  fuelPumps: { x: number; y: number; poiIdx: number; supply: number }[];
  radioOn: boolean;
  radioMin: number;
  lastForecastDay: number;
  /** GĐ12: helicopter event (optional — old saves do not have it) */
  helicopter?: HelicopterSave;
  /** GĐ13: house alarms (optional — old saves do not have it) */
  alarms?: AlarmSave;
  /** GĐ13: skill books (optional — old saves do not have it).
   * `read` is the per-skill bitmask of volumes read (see books.ts);
   * `progress` is the fraction read (0..1) per book def id, kept when
   * a read is interrupted. Old saves load with nothing read. */
  books?: {
    read: Partial<Record<string, number>>;
    progress: Record<string, number>;
  };
  /** GĐ45: VHS tapes (optional — old saves do not have it).
   * `watched` is the per-skill flag of tapes watched (see vhs.ts);
   * `progress` is the fraction watched (0..1) per tape def id, kept
   * when a watch is interrupted. Old saves load with nothing watched. */
  vhs?: {
    watched: Partial<Record<string, boolean>>;
    progress: Record<string, number>;
  };
  /** GĐ62: press — newspapers / skill magazines / alarm clock
   * (optional — old saves do not have it). `newspaperRead` is the
   * single newspaper's read flag; `magazinesRead` is the per-skill
   * flag of magazines read (see press.ts); `progress` is the fraction
   * read (0..1) per press def id, kept when a read is interrupted;
   * `alarmHour` is the last wake hour set on the alarm clock
   * (04:00–10:00, null = no alarm set). Old saves load with nothing
   * read and no alarm. */
  press?: {
    newspaperRead: boolean;
    magazinesRead: Partial<Record<string, boolean>>;
    progress: Record<string, number>;
    alarmHour: number | null;
  };
  /** GĐ14: campfires (optional — old saves do not have it; the scene
   * starts with none). Fire pools and burning corpses are TRANSIENT
   * (10 real seconds) and are never saved — a load never resurrects
   * a fire that already burned out. */
  campfires?: Campfire[];
  /** GĐ15: traps (optional — old saves do not have it; the scene
   * starts with none). A trap saves its kind / bait / next check /
   * caught animal — a load resumes the wait exactly where it was.
   * A trap with no bait and no catch saves as exactly that: a load
   * never invents an animal. */
  traps?: Trap[];
  /** GĐ17: modified window states (glass / curtain / planks) — optional for old saves */
  windows?: WindowSave[];
  /** GĐ17: upper-floor escape sheet ropes — optional for old saves */
  sheetRopes?: SheetRope[];
  /** GĐ18: explored 2m fog-of-war cells — optional for old saves */
  explored?: string[];
  /** GĐ19: Hanoi 1993 two-wheelers (bicycle / Cub 81 / Minsk) — optional for old saves */
  bikes?: BikeState[];
  /** GĐ19: index into bikes, -1 = not riding a two-wheeler */
  ridingBike?: number;
  /** GĐ20: paper map annotations & safehouses — optional for old saves */
  mapNotes?: MapNote[];
  safehouses?: Safehouse[];
  /** GĐ47: exercise — muscle strain + interrupted-set progress
   * (optional — old saves do not have it; the scene starts fresh). */
  exercise?: ExerciseSave;
  /** GĐ51: weight — kilos + today's calories + last settled day
   * (optional — old saves do not have it; the scene starts at 80 kg). */
  weight?: WeightSave;
  /** GĐ54: mood — boredom + unhappiness 0..100 (optional — old saves
   * do not have it; the scene starts at 0/0). */
  mood?: MoodSave;
  /** GĐ56: smoking — last smoke + total smoked (optional — old saves
   * do not have it; the scene starts fresh, Smokers count as just
   * smoked at load). */
  smoking?: SmokingSave;
  /** GĐ58: sleep — consecutive rough nights (optional — old saves do
   * not have it; the scene starts at 0). */
  sleep?: SleepSave;
  /** GĐ60: blood — blood on the body 0..100 (optional — old saves do
   * not have it; the scene starts clean at 0). */
  blood?: BloodSave;
  /** GĐ63: psychiatric medicines — beta-blocker doses + duration,
   * sleeping-pill drowsiness, antidepressant delay + drain window
   * (optional — old saves do not have it; the scene starts fresh). */
  meds?: MedsSave;
  /** GĐ65: drunkenness — drunk meter 0..100 (optional — old saves
   * do not have it; the scene starts sober at 0). */
  alcohol?: AlcoholSave;
  /** fix-tutorial-rebind (B5): tiến độ nhiệm vụ mở đầu 5 bước
   * (optional — old saves do not have it; they load with the tutorial
   * finished, i.e. never shown again). */
  tutorial?: { done: string[]; completed: boolean };
}

export interface SaveData {
  version: number;
  /** real epoch ms, for the "Continue" label */
  savedAt: number;
  /** map fingerprint (src/mapFingerprint.ts): this save belongs to
   *  the map build that wrote it. Missing on saves written before
   *  fingerprints existed — grandfathered once, see checkMapFp. */
  mapFp?: string;
  difficulty: DifficultyId;
  run: RunSave;
}

// --- inventory (de)serialisation -------------------------------------------
/** Inventory -> plain data (worn / equipped items become indices). */
export function serializeInventory(inv: Inventory, equippedWeapon: ItemInstance | null): InventorySave {
  const idx = (it: ItemInstance | null): number => (it ? inv.items.indexOf(it) : -1);
  return {
    items: inv.items.map((it) => ({ ...it })),
    wornBackpack: idx(inv.wornBackpack),
    wornOuter: idx(inv.wornOuter),
    equippedWeapon: idx(equippedWeapon),
    baseCapacity: inv.baseCapacity,
  };
}

/** Plain data -> a live Inventory (indices resolved back to objects). */
export function deserializeInventory(data: InventorySave): {
  inventory: Inventory;
  equippedWeapon: ItemInstance | null;
} {
  const inv = new Inventory();
  // e2e-audit: restore the saved carry capacity (old saves have no
  // field and keep the 12 kg default — the scene re-derives it).
  if (typeof data.baseCapacity === 'number' && Number.isFinite(data.baseCapacity)) {
    inv.baseCapacity = data.baseCapacity;
  }
  // GĐ82: drop items whose def was removed from the game (the gun
  // cleaning kit) and REMAP the worn / equipped indices — dropping
  // an entry shifts every later index, so resolve through the
  // old->new map (a removed item can never be worn or equipped, so
  // its own slot maps to -1 and is never referenced).
  const newIdx = new Map<number, number>();
  const kept: ItemInstance[] = [];
  data.items.forEach((it, i) => {
    if (isRemovedItemId(it.defId)) return;
    newIdx.set(i, kept.length);
    kept.push({ ...it });
  });
  inv.items = kept;
  const at = (i: number): ItemInstance | null => {
    const n = newIdx.get(i);
    return n === undefined ? null : (inv.items[n] ?? null);
  };
  inv.wornBackpack = at(data.wornBackpack);
  inv.wornOuter = at(data.wornOuter);
  return { inventory: inv, equippedWeapon: at(data.equippedWeapon) };
}

/**
 * GĐ82: strip removed-def items from a whole run save (the gun
 * cleaning kit) — every item array the save carries: the player
 * inventory (indices remapped, like deserializeInventory), ground
 * items, container loot, built loot, car trunks, corpse loot and
 * pickups (by def id). Called once at the top of applySaveData so
 * no loader ever sees an unknown def (itemDef() returns undefined
 * for one and the HUD weight read would throw). Returns a shallow
 * copy — the stored save is left untouched.
 */
export function migrateRemovedItems(run: RunSave): RunSave {
  const keep = (items: ItemInstance[]): ItemInstance[] =>
    items.filter((it) => !isRemovedItemId(it.defId)).map((it) => ({ ...it }));
  const newIdx = new Map<number, number>();
  const keptInv: ItemInstance[] = [];
  run.inventory.items.forEach((it, i) => {
    if (isRemovedItemId(it.defId)) return;
    newIdx.set(i, keptInv.length);
    keptInv.push({ ...it });
  });
  const at = (i: number): number => newIdx.get(i) ?? -1;
  return {
    ...run,
    inventory: {
      ...run.inventory,
      items: keptInv,
      wornBackpack: at(run.inventory.wornBackpack),
      wornOuter: at(run.inventory.wornOuter),
      equippedWeapon: at(run.inventory.equippedWeapon),
    },
    pickups: run.pickups
      .filter((p) => !isRemovedItemId(p.defId))
      .map((p) => ({ ...p })),
    groundItems: run.groundItems
      .filter((g) => !isRemovedItemId(g.item.defId))
      .map((g) => ({ ...g, item: { ...g.item } })),
    containerLoot: run.containerLoot.map(
      ([k, v]) => [k, keep(v)] as [string, ItemInstance[]],
    ),
    built: run.built.map((b) => ({ ...b, loot: keep(b.loot) })),
    cars: run.cars.map((c) => ({ ...c, trunk: keep(c.trunk) })),
    corpses: (run.corpses ?? []).map((c) => ({ ...c, loot: keep(c.loot) })),
  };
}

// --- validation --------------------------------------------------------------
function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function isItemArray(v: unknown): v is ItemInstance[] {
  if (!Array.isArray(v)) return false;
  // e2e-audit: the def must be KNOWN — itemDef() returns undefined
  // for an unknown def and the HUD weight read (itemDef(it).weight)
  // would throw on load, bricking the run on a hand-edited save.
  // GĐ82: a def REMOVED from the game (the gun cleaning kit) also
  // passes — the save is still well-formed, and the kit is dropped
  // on load by deserializeInventory / migrateRemovedItems instead of
  // discarding the whole run.
  return v.every(
    (it) =>
      isObj(it) &&
      isStr(it.defId) &&
      (ITEM_DEFS[it.defId] !== undefined || isRemovedItemId(it.defId)) &&
      isNum(it.condition),
  );
}

/** Every entry is a non-null object (spread-safe in applySaveData). */
function isObjectArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((e) => isObj(e));
}

/** Every entry is a [key, value] pair (Map-safe in applySaveData —
 * the Map constructor throws on a non-iterable entry). */
function isPairArray(v: unknown): v is [unknown, unknown][] {
  return Array.isArray(v) && v.every((e) => Array.isArray(e) && e.length === 2);
}

/**
 * Skills: every entry is { level: number, xp: number }.
 * applySaveData merges the saved skills over freshSkills(); a
 * non-object entry would break gainXp / the skills panel on load.
 */
function isSkillMap(v: unknown): boolean {
  if (!isObj(v)) return false;
  return Object.values(v).every((s) => isObj(s) && isNum(s.level) && isNum(s.xp));
}

/**
 * Wounds: every entry is an object with a string type. isBleeding()
 * reads w.type — a null entry would throw inside applySaveData.
 */
function isWoundArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((w) => isObj(w) && isStr(w.type));
}

/** Zombies: every entry carries the numeric fields the zombie tick
 * reads (a null / partial entry would corrupt the run with NaN). */
function isZombieArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every((z) => isObj(z) && isNum(z.x) && isNum(z.y) && isNum(z.hp) && isNum(z.maxHp))
  );
}

/** Hordes: every entry is an object with numeric centre coordinates. */
function isHordeArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((h) => isObj(h) && isNum(h.cx) && isNum(h.cy));
}

/** Pickups: every entry is an object with numeric position + def id. */
function isPickupArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((p) => isObj(p) && isNum(p.x) && isNum(p.y) && isStr(p.defId));
}

/** Ground items: every entry is an object with a valid item. */
function isGroundItemArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every((g) => isObj(g) && isNum(g.x) && isNum(g.y) && isObj(g.item) && isItemArray([g.item]))
  );
}

/** Cars: every entry is an object with an item array trunk
 * (applySaveData does c.trunk.map — a missing trunk would throw). */
function isCarArray(v: unknown): boolean {
  return Array.isArray(v) && v.every((c) => isObj(c) && isItemArray(c.trunk));
}

/** Built objects: every entry is an object with an item array loot
 * (applySaveData does b.loot.map — a missing loot would throw). */
function isBuiltArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every((b) => isObj(b) && isItemArray(b.loot) && isCompostBin((b as { compost?: unknown }).compost))
  );
}

/** GĐ13 corpses: optional (old saves do not have the field). When
 * present, every entry carries a numeric position + id + bornMin
 * and a valid loot array (applySaveData spreads the loot into the
 * live corpse — a broken entry would corrupt the corpse tick). */
function isCorpseArray(v: unknown): boolean {
  if (v === undefined) return true;
  if (!Array.isArray(v)) return false;
  return v.every(
    (c) =>
      isObj(c) &&
      isNum(c.id) &&
      isNum(c.x) &&
      isNum(c.y) &&
      isStr(c.type) &&
      isNum(c.shirt) &&
      isNum(c.pants) &&
      isNum(c.seed) &&
      isNum(c.bornMin) &&
      isItemArray(c.loot),
  );
}

/** GĐ14 generators: every entry is an object with a numeric position +
 * fuel and a boolean on-flag; condition is optional (old saves do not
 * have it) but when present must be a number 0-100 (applySaveData
 * spreads it into the live generator — a broken entry would corrupt
 * the wear tick and the interact label). */
function isGeneratorArray(v: unknown): boolean {
  return (
    Array.isArray(v) &&
    v.every(
      (g) =>
        isObj(g) &&
        isNum(g.x) &&
        isNum(g.y) &&
        isNum(g.fuel) &&
        isBool(g.on) &&
        (g.condition === undefined ||
          (isNum(g.condition) && g.condition >= 0 && g.condition <= 100)),
    )
  );
}

/** GĐ14 motion sensors: optional (old saves do not have the field).
 * When present, every entry carries a numeric building index + a
 * numeric last-alert minute (applySaveData spreads them into the
 * live sensor list — a broken entry would corrupt the sensor tick). */
function isSensorArray(v: unknown): boolean {
  if (v === undefined) return true;
  if (!Array.isArray(v)) return false;
  return v.every((s) => isObj(s) && isNum(s.bIdx) && isNum(s.lastAlertMin));
}

/** Container loot: [key, items[]] pairs with valid items. */
function isContainerLoot(v: unknown): boolean {
  return isPairArray(v) && v.every(([, items]) => isItemArray(items));
}

/** GĐ13 loot respawn: optional (old saves do not have it). When
 * present it is [key, record] pairs; a record carries numeric
 * lootedAt / x / y and a refilledAt that is null or numeric. */
function isLootedContainerMap(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isPairArray(v)) return false;
  return v.every(
    ([key, rec]) =>
      isStr(key) &&
      isObj(rec) &&
      isNum(rec.lootedAt) &&
      (rec.refilledAt === null || isNum(rec.refilledAt)) &&
      isNum(rec.x) &&
      isNum(rec.y),
  );
}

/** Map pairs whose values must be objects (interiors / plots /
 * barricades — a null value would break the code that reads them). */
function isPairObjectArray(v: unknown): boolean {
  return isPairArray(v) && v.every(([, val]) => isObj(val));
}

/**
 * GĐ12 helicopter: optional (old saves do not have it). When present
 * it must carry the numeric schedule + a null-or-object flight.
 */
function isHelicopter(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!isNum(v.nextEventMin) || !isNum(v.nextEventIndex) || !isBool(v.warned)) return false;
  return v.flight === null || isObj(v.flight);
}

/**
 * GĐ13 house alarms: optional (old saves do not have it). When
 * present it must carry a number array of spent houses + a
 * null-or-object active alarm with numeric house + end minute.
 */
function isAlarms(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!Array.isArray(v.triggered) || !v.triggered.every(isNum)) return false;
  if (v.active === null) return true;
  if (!isObj(v.active)) return false;
  return isNum(v.active.bIdx) && isNum(v.active.endMin);
}

/**
 * GĐ13 skill books: optional (old saves do not have it). When present
 * it must be { read, progress } with numeric bitmasks (0..31 — 5
 * volume bits) and progress fractions (0..1). A malformed entry is
 * discarded with the whole save, like every other corrupt field.
 */
function isBooks(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!isObj(v.read) || !isObj(v.progress)) return false;
  const readOk = Object.values(v.read).every(
    (b) => isNum(b) && b >= 0 && b <= 31 && Number.isInteger(b),
  );
  const progOk = Object.values(v.progress).every((p) => isNum(p) && p >= 0 && p <= 1);
  return readOk && progOk;
}

/**
 * GĐ47 exercise: optional (old saves do not have it). When present
 * it must be { strain, progress } with strain entries { value 0..100,
 * atMin >= 0 } and progress fractions (0..1). A malformed entry is
 * discarded with the whole save, like every other corrupt field.
 */
function isExercise(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!isObj(v.strain) || !isObj(v.progress)) return false;
  const strainOk = Object.entries(v.strain).every(
    ([k, s]) =>
      (k === 'arms' || k === 'legs' || k === 'core' || k === 'full') &&
      isObj(s) &&
      isNum((s as { value?: unknown }).value) &&
      ((s as { value?: unknown }).value as number) >= 0 &&
      ((s as { value?: unknown }).value as number) <= 100 &&
      isNum((s as { atMin?: unknown }).atMin) &&
      ((s as { atMin?: unknown }).atMin as number) >= 0,
  );
  const progOk = Object.entries(v.progress).every(
    ([k, p]) =>
      (k === 'pushups' || k === 'situps' || k === 'burpees' || k === 'squats') &&
      isNum(p) &&
      p >= 0 &&
      p <= 1,
  );
  return strainOk && progOk;
}

/**
 * GĐ52 compost bin: optional (old saves have no compost field on built
 * entries). When present it must be { inputs: [{ kind 'food'|'leaves',
 * readyMin a finite number }] } with at most binCap entries. A
 * malformed entry is discarded with the whole save, like every other
 * corrupt field. (The scene's compostBinFromSave sanitizes again on
 * load, so a hand-edited save inside the valid range still cannot
 * break the bin.)
 */
function isCompostBin(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const inputs = (v as { inputs?: unknown }).inputs;
  if (!Array.isArray(inputs) || inputs.length > COMPOST.binCap) return false;
  return inputs.every(
    (i) =>
      isObj(i) &&
      ((i as { kind?: unknown }).kind === 'food' || (i as { kind?: unknown }).kind === 'leaves') &&
      isNum((i as { readyMin?: unknown }).readyMin),
  );
}

/**
 * GĐ51 weight: optional (old saves do not have it). When present it
 * must be { kg 35..140, kcalToday >= 0, lastDay >= 1 }. A malformed
 * entry is discarded with the whole save, like every other corrupt
 * field. (The scene's weightFromSave clamps again on load, so a
 * hand-edited save inside the valid range still cannot break the tick.)
 */
function isWeight(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { kg?: unknown; kcalToday?: unknown; lastDay?: unknown };
  return (
    isNum(o.kg) &&
    (o.kg as number) >= 35 &&
    (o.kg as number) <= 140 &&
    isNum(o.kcalToday) &&
    (o.kcalToday as number) >= 0 &&
    isNum(o.lastDay) &&
    (o.lastDay as number) >= 1 &&
    Number.isInteger(o.lastDay as number)
  );
}

/**
 * GĐ54 mood: optional (old saves do not have it). When present it
 * must be { boredom 0..100, unhappiness 0..100 }. A malformed entry
 * is discarded with the whole save, like every other corrupt field.
 * (The scene's moodFromSave clamps again on load, so a hand-edited
 * save inside the valid range still cannot break the tick.)
 * GĐ55: stress + discomfort are optional too — GĐ54-era saves have
 * no such fields and must still validate; when present they must
 * also be numbers 0..100.
 */
function isMood(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { boredom?: unknown; unhappiness?: unknown; stress?: unknown; discomfort?: unknown };
  const inRange = (x: unknown): boolean =>
    x === undefined || (isNum(x) && (x as number) >= 0 && (x as number) <= 100);
  return (
    isNum(o.boredom) &&
    (o.boredom as number) >= 0 &&
    (o.boredom as number) <= 100 &&
    isNum(o.unhappiness) &&
    (o.unhappiness as number) >= 0 &&
    (o.unhappiness as number) <= 100 &&
    inRange(o.stress) &&
    inRange(o.discomfort)
  );
}

/**
 * GĐ56 smoking: optional (old saves do not have it). When present it
 * must be { lastSmokeMin: number >= 0 | null, smoked: integer >= 0 }.
 * A malformed entry is discarded with the whole save, like every
 * other corrupt field. (The scene's smokingFromSave clamps again on
 * load, so a hand-edited save inside the valid range still cannot
 * break the withdrawal tick.)
 */
function isSmoking(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { lastSmokeMin?: unknown; smoked?: unknown };
  const lastOk =
    o.lastSmokeMin === null ||
    (isNum(o.lastSmokeMin) && (o.lastSmokeMin as number) >= 0);
  return lastOk && isNum(o.smoked) && Number.isInteger(o.smoked) && (o.smoked as number) >= 0;
}

/**
 * GĐ60 blood: optional (old saves do not have it). When present it must
 * be { level: number 0..100 }. A malformed entry is discarded with
 * the whole save, like every other corrupt field. (The scene's
 * bloodFromSave clamps again on load.)
 */
function isBlood(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { level?: unknown };
  return isNum(o.level) && (o.level as number) >= 0 && (o.level as number) <= 100;
}

/**
 * GĐ63 meds: optional (old saves do not have it). When present it must
 * be { betaUntilMin, betaDoses, sleepPillUntilMin, antidepActiveFromMin,
 * antidepUntilMin } with finite non-negative minutes and betaDoses an
 * integer 0..4. A malformed entry is discarded with the whole save,
 * like every other corrupt field. (The scene's medsFromSave clamps
 * again on load.)
 */
function isMeds(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as {
    betaUntilMin?: unknown;
    betaDoses?: unknown;
    sleepPillUntilMin?: unknown;
    antidepActiveFromMin?: unknown;
    antidepUntilMin?: unknown;
  };
  const mins = [o.betaUntilMin, o.sleepPillUntilMin, o.antidepActiveFromMin, o.antidepUntilMin];
  if (!mins.every((m) => isNum(m) && (m as number) >= 0)) return false;
  return (
    isNum(o.betaDoses) &&
    Number.isInteger(o.betaDoses) &&
    (o.betaDoses as number) >= 0 &&
    (o.betaDoses as number) <= 4
  );
}

/**
 * GĐ65 alcohol: optional (old saves do not have it). When present it
 * must be { level: number 0..100 }. A malformed entry is discarded
 * with the whole save, like every other corrupt field. (The scene's
 * alcoholFromSave clamps again on load.)
 */
function isAlcohol(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { level?: unknown };
  return isNum(o.level) && (o.level as number) >= 0 && (o.level as number) <= 100;
}

/**
 * GĐ58 sleep: optional (old saves do not have it). When present it must
 * be { roughNights: integer >= 0 }. A malformed entry is discarded
 * with the whole save, like every other corrupt field. (The scene's
 * sleepFromSave clamps again on load.)
 */
function isSleep(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  const o = v as { roughNights?: unknown };
  return isNum(o.roughNights) && Number.isInteger(o.roughNights) && (o.roughNights as number) >= 0;
}

/**
 * GĐ45 VHS tapes: optional (old saves do not have it). When present
 * it must be { watched, progress } with boolean watched flags and
 * progress fractions (0..1). A malformed entry is discarded with
 * the whole save, like every other corrupt field.
 */
function isVhs(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!isObj(v.watched) || !isObj(v.progress)) return false;
  const watchedOk = Object.values(v.watched).every((b) => isBool(b));
  const progOk = Object.values(v.progress).every((p) => isNum(p) && p >= 0 && p <= 1);
  return watchedOk && progOk;
}

/**
 * GĐ62 press: optional (old saves do not have it). When present it
 * must be { newspaperRead, magazinesRead, progress, alarmHour } with
 * a boolean newspaper flag, boolean magazine flags, progress
 * fractions (0..1) and an alarm hour of 04:00–10:00 (or null). A
 * malformed entry is discarded with the whole save, like every other
 * corrupt field.
 */
function isPress(v: unknown): boolean {
  if (v === undefined) return true;
  if (!isObj(v)) return false;
  if (!isBool(v.newspaperRead)) return false;
  if (!isObj(v.magazinesRead) || !isObj(v.progress)) return false;
  if (
    v.alarmHour !== null &&
    !(isNum(v.alarmHour) && Number.isInteger(v.alarmHour) && v.alarmHour >= 4 && v.alarmHour <= 10)
  )
    return false;
  const readOk = Object.values(v.magazinesRead).every((b) => isBool(b));
  const progOk = Object.values(v.progress).every((p) => isNum(p) && p >= 0 && p <= 1);
  return readOk && progOk;
}

/**
 * GĐ14 campfires: optional (old saves do not have the field). When
 * present, every entry carries a numeric id + position + fuel and a
 * boolean lit flag (applySaveData re-derives the next id from max+1).
 */
function isCampfireArray(v: unknown): boolean {
  if (v === undefined) return true;
  if (!Array.isArray(v)) return false;
  return v.every(
    (c) =>
      isObj(c) &&
      isNum(c.id) &&
      isNum(c.x) &&
      isNum(c.y) &&
      isNum(c.fuelMin) &&
      isBool(c.lit) &&
      isNum(c.rainMin),
  );
}

/** Valid caught animals (a trap holds one animal id, or none). */
const TRAP_ANIMALS: TrapAnimalId[] = ['mouse', 'bird', 'rabbit', 'squirrel'];

/**
 * GĐ15 traps: optional (old saves do not have the field). When
 * present, every entry carries a numeric id + position, a known kind,
 * a bait that is null / worm / vegetables, numeric placed + next-check
 * minutes, and a caught animal that is null or a known animal id
 * (applySaveData re-derives the next id from max+1 — a broken entry
 * would corrupt the trap tick and the interact prompt).
 */
function isTrapArray(v: unknown): boolean {
  if (v === undefined) return true;
  if (!Array.isArray(v)) return false;
  return v.every(
    (t) =>
      isObj(t) &&
      isNum(t.id) &&
      isNum(t.x) &&
      isNum(t.y) &&
      (t.kind === 'snare' || t.kind === 'cage') &&
      (t.bait === null || t.bait === 'worm' || t.bait === 'vegetables') &&
      isNum(t.placedMin) &&
      isNum(t.nextCheckMin) &&
      (t.caught === null || (isStr(t.caught) && TRAP_ANIMALS.includes(t.caught as TrapAnimalId))),
  );
}

/**
 * Validate an unknown parsed value as a save of the CURRENT version.
 * Returns the save, or null when it is missing / corrupt / from an
 * older version (the caller then discards it cleanly with a notice).
 */
export function validateSave(data: unknown): SaveData | null {
  if (!isObj(data)) return null;
  if (data.version !== SAVE_VERSION) return null;
  if (!isNum(data.savedAt)) return null;
  // Map fingerprint (Dec 2026): a regen reshuffles bIdx, so a save
  // from another map build must be discarded, not loaded into the
  // wrong houses. Grandfathered once for pre-fingerprint saves.
  if (!checkMapFp(data.mapFp, data.savedAt)) return null;
  if (!isObj(data.run)) return null;
  const r = data.run;
  if (!isNum(r.runSeed) || !isNum(r.clockMin) || !isNum(r.kills)) return null;
  if (!isObj(r.player)) return null;
  const p = r.player;
  const nums: unknown[] = [p.x, p.y, p.facing, p.health, p.hunger, p.thirst, p.fatigue, p.bodyTemp, p.wetness, p.panic];
  if (!nums.every(isNum) || !isBool(p.sneaking)) return null;
  if (!isObj(r.character) || !isStr(r.character.occupationId) || !Array.isArray(r.character.traitIds)) return null;
  // e2e-audit: entry-level validation. applySaveData dereferences
  // these entries unsafely (c.trunk.map, b.loot.map, w.type, ...), so
  // a shape-valid save with a broken entry must be discarded here —
  // never loaded into a crash. A well-formed save always passes.
  if (!isSkillMap(r.skills)) return null;
  if (!isObj(r.medical) || !isWoundArray(r.medical.wounds)) return null;
  if (!isObj(r.inventory) || !isItemArray(r.inventory.items)) return null;
  if (!isNum(r.inventory.wornBackpack) || !isNum(r.inventory.wornOuter) || !isNum(r.inventory.equippedWeapon)) {
    return null;
  }
  if (
    r.inventory.baseCapacity !== undefined &&
    (!isNum(r.inventory.baseCapacity) || r.inventory.baseCapacity < 0)
  ) {
    return null;
  }
  // GĐ46: erosion stage is optional (old saves do not have it); when
  // present it must be a finite number in stage range.
  if (
    r.erosionStage !== undefined &&
    (!isNum(r.erosionStage) || r.erosionStage < 0 || r.erosionStage > 4)
  ) {
    return null;
  }
  if (
    !isZombieArray(r.zombies) ||
    !isHordeArray(r.hordes) ||
    !isPickupArray(r.pickups) ||
    !isGroundItemArray(r.groundItems) ||
    !isContainerLoot(r.containerLoot) ||
    !isLootedContainerMap(r.containerLooted) ||
    !isPairArray(r.doorOpen) ||
    !isPairObjectArray(r.interiors) ||
    !isPairObjectArray(r.barricades) ||
    !isBuiltArray(r.built) ||
    !isPairObjectArray(r.plots) ||
    !isObjectArray(r.generators) ||
    !isGeneratorArray(r.generators) ||
    !isCarArray(r.cars) ||
    !isObjectArray(r.fuelPumps)
  ) {
    return null;
  }
  if (!isHelicopter(r.helicopter)) return null;
  if (!isAlarms(r.alarms)) return null;
  if (!isCorpseArray(r.corpses)) return null;
  if (!isSensorArray(r.sensors)) return null;
  if (!isBooks(r.books)) return null;
  if (!isVhs(r.vhs)) return null;
  if (!isPress(r.press)) return null;
  if (!isExercise(r.exercise)) return null;
  if (!isWeight(r.weight)) return null;
  if (!isMood(r.mood)) return null;
  if (!isSmoking(r.smoking)) return null;
  if (!isSleep(r.sleep)) return null;
  if (!isBlood(r.blood)) return null;
  if (!isMeds(r.meds)) return null;
  if (!isAlcohol(r.alcohol)) return null;
  if (!isCampfireArray(r.campfires)) return null;
  if (!isTrapArray(r.traps)) return null;
  if (!isNum(r.driving) || !isBool(r.radioOn) || !isNum(r.radioMin) || !isNum(r.lastForecastDay)) return null;
  return data as unknown as SaveData;
}

// --- localStorage ------------------------------------------------------------
/** Read + validate the save, or null (no save / corrupt / old version). */
export function readSave(): SaveData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return validateSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function deleteSave(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* storage is best-effort */
  }
}

export function hasSave(): boolean {
  return readSave() !== null;
}

/**
 * A save entry exists in storage but does not validate (corrupt JSON
 * or an old version). Delete it so the game never bricks on it and
 * report that there was one (the menu shows a notice).
 */
export function discardBadSave(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    if (localStorage.getItem(SAVE_KEY) === null) return false;
    if (readSave() !== null) return false;
    localStorage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** One-line summary for the menu's "Continue" button. */
export function saveSummary(d: SaveData): string {
  const day = Math.floor(d.run.clockMin / 1440) + 1;
  const hour = Math.floor((d.run.clockMin % 1440) / 60);
  const min = Math.floor(d.run.clockMin % 60);
  const hh = String(hour).padStart(2, '0');
  const mm = String(min).padStart(2, '0');
  return `Ngày ${day} ${hh}:${mm} — ${d.run.kills} zombie đã giết`;
}
