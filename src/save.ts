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
import { Inventory } from './items';
import type { MedicalState } from './medical';
import type { SkillsState, CharacterChoice } from './skills';
import type { CarState } from './vehicles';
import type { Plot } from './food';
import type { Interior } from './interior';
import type { BarricadeState } from './crafting';
import type { DifficultyId } from './difficulty';
import type { HeliFlightState } from './helicopter';

export const SAVE_VERSION = 1;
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
}

export interface GeneratorSave {
  x: number;
  y: number;
  fuel: number;
  on: boolean;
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
}

export interface RunSave {
  runSeed: number;
  clockMin: number;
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
  doorOpen: [string, boolean][];
  interiors: [number, Interior][];
  barricades: [string, BarricadeState][];
  built: BuiltSave[];
  plots: [string, Plot][];
  generators: GeneratorSave[];
  cars: CarState[];
  /** index into cars, -1 = on foot */
  driving: number;
  fuelPumps: { x: number; y: number; poiIdx: number; supply: number }[];
  radioOn: boolean;
  radioMin: number;
  lastForecastDay: number;
  /** GĐ12: helicopter event (optional — old saves do not have it) */
  helicopter?: HelicopterSave;
}

export interface SaveData {
  version: number;
  /** real epoch ms, for the "Continue" label */
  savedAt: number;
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
  };
}

/** Plain data -> a live Inventory (indices resolved back to objects). */
export function deserializeInventory(data: InventorySave): {
  inventory: Inventory;
  equippedWeapon: ItemInstance | null;
} {
  const inv = new Inventory();
  inv.items = data.items.map((it) => ({ ...it }));
  const at = (i: number): ItemInstance | null =>
    i >= 0 && i < inv.items.length ? inv.items[i] : null;
  inv.wornBackpack = at(data.wornBackpack);
  inv.wornOuter = at(data.wornOuter);
  return { inventory: inv, equippedWeapon: at(data.equippedWeapon) };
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
  return v.every((it) => isObj(it) && isStr(it.defId) && isNum(it.condition));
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
  if (!isObj(data.run)) return null;
  const r = data.run;
  if (!isNum(r.runSeed) || !isNum(r.clockMin) || !isNum(r.kills)) return null;
  if (!isObj(r.player)) return null;
  const p = r.player;
  const nums: unknown[] = [p.x, p.y, p.facing, p.health, p.hunger, p.thirst, p.fatigue, p.bodyTemp, p.wetness, p.panic];
  if (!nums.every(isNum) || !isBool(p.sneaking)) return null;
  if (!isObj(r.character) || !isStr(r.character.occupationId) || !Array.isArray(r.character.traitIds)) return null;
  if (!isObj(r.skills) || !isObj(r.medical) || !Array.isArray(r.medical.wounds)) return null;
  if (!isObj(r.inventory) || !isItemArray(r.inventory.items)) return null;
  if (!isNum(r.inventory.wornBackpack) || !isNum(r.inventory.wornOuter) || !isNum(r.inventory.equippedWeapon)) {
    return null;
  }
  if (
    !Array.isArray(r.zombies) ||
    !Array.isArray(r.hordes) ||
    !Array.isArray(r.pickups) ||
    !Array.isArray(r.groundItems) ||
    !Array.isArray(r.containerLoot) ||
    !Array.isArray(r.doorOpen) ||
    !Array.isArray(r.interiors) ||
    !Array.isArray(r.barricades) ||
    !Array.isArray(r.built) ||
    !Array.isArray(r.plots) ||
    !Array.isArray(r.generators) ||
    !Array.isArray(r.cars) ||
    !Array.isArray(r.fuelPumps)
  ) {
    return null;
  }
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
