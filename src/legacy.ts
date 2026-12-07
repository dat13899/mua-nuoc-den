// GĐ20 (3/3) — Kế thừa Thế giới khi Chết (Project Zomboid Shared-World Respawn).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Keeps the existing permadeath `deleteSave()` contract untouched (`check_e2e.mjs`),
// while storing the surviving world state in a separate key (`LEGACY_WORLD_KEY`)
// so a new character can optionally spawn into the SAME Hanoi world and hunt down
// their previous zombified self carrying all old backpack gear.

import type { ItemInstance } from './items';
import type { DifficultyId } from './difficulty';
import type { BarricadeState } from './crafting';
import type { Plot } from './food';
import type { CarState } from './vehicles';
import type { Campfire } from './fire';
import type { Trap } from './trapping';
import type { BuiltSave, GeneratorSave, RunSave } from './save';
import type { WindowSave } from './windows';
import type { SheetRope } from './floors';
import type { BikeState } from './twowheel';
import type { MapNote } from './worldmap';
import type { Safehouse } from './safehouse';
import { checkMapFp, MAP_FINGERPRINT } from './mapFingerprint';

export const LEGACY_WORLD_KEY = 'zomboid-hanoi-legacy-v1';
// Bumped 1 -> 2 on 2026-12-07, same reason as SAVE_VERSION (see
// src/save.ts): the map regen moved ~98% of building indices, and the
// legacy world stores barricades/doors/windows/safehouses keyed by
// bIdx. A v1 legacy world is discarded, not loaded; no migration.
// Bumped 2 -> 3 on 2026-12-07 (Overpass regen): same reason again.
export const LEGACY_WORLD_VERSION = 3;

export interface LegacyZombie {
  x: number;
  y: number;
  name: string;
  diedDay: number;
  gear: ItemInstance[];
  shirt: number;
  pants: number;
}

export interface LegacyWorldState {
  version: number;
  savedAt: number;
  /** map fingerprint — see src/mapFingerprint.ts (grandfathered once
   *  for legacy worlds written before fingerprints existed). */
  mapFp?: string;
  runSeed: number;
  clockMin: number;
  difficulty: DifficultyId;
  built: BuiltSave[];
  cars: CarState[];
  bikes: BikeState[];
  barricades: [string, BarricadeState][];
  doorOpen: [string, boolean][];
  windows: WindowSave[];
  sheetRopes: SheetRope[];
  plots: [string, Plot][];
  generators: GeneratorSave[];
  campfires: Campfire[];
  traps: Trap[];
  mapNotes: MapNote[];
  safehouses: Safehouse[];
  explored: string[];
  legacyZombies: LegacyZombie[];
}

export function buildLegacyWorldFromRun(
  run: RunSave,
  difficulty: DifficultyId,
  diedDay: number,
  playerName: string,
  prevLegacyZombies: LegacyZombie[] = [],
): LegacyWorldState {
  const corpseGear = run.inventory.items.map((it) => ({ ...it }));
  const nextLegacy: LegacyZombie = {
    x: run.player.x,
    y: run.player.y,
    name: playerName || 'Người sống sót cũ',
    diedDay,
    gear: corpseGear,
    shirt: 0x3a3a44,
    pants: 0x262a34,
  };
  return {
    version: LEGACY_WORLD_VERSION,
    savedAt: Date.now(),
    mapFp: MAP_FINGERPRINT,
    runSeed: run.runSeed,
    clockMin: run.clockMin,
    difficulty,
    built: run.built.map((b) => ({ ...b, loot: b.loot.map((it) => ({ ...it })) })),
    cars: run.cars.map((c) => ({ ...c, trunk: c.trunk.map((it) => ({ ...it })) })),
    bikes: (run.bikes ?? []).map((bk) => ({ ...bk, rack: bk.rack.map((it) => ({ ...it })) })),
    barricades: run.barricades.map(([k, v]) => [k, { ...v }]),
    doorOpen: run.doorOpen.map(([k, v]) => [k, v]),
    windows: (run.windows ?? []).map((w) => ({ key: w.key, state: { ...w.state } })),
    sheetRopes: (run.sheetRopes ?? []).map((r) => ({ ...r })),
    plots: run.plots.map(([k, v]) => [k, { ...v }]),
    generators: run.generators.map((g) => ({ ...g })),
    campfires: (run.campfires ?? []).map((c) => ({ ...c })),
    traps: (run.traps ?? []).map((t) => ({ ...t })),
    mapNotes: (run.mapNotes ?? []).map((n) => ({ ...n })),
    safehouses: (run.safehouses ?? []).map((s) => ({ ...s })),
    explored: [...(run.explored ?? [])],
    legacyZombies: [...prevLegacyZombies.slice(-5), nextLegacy],
  };
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function writeLegacyWorld(state: LegacyWorldState): boolean {
  const st = getStorage();
  if (!st) return false;
  try {
    st.setItem(LEGACY_WORLD_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function readLegacyWorld(): LegacyWorldState | null {
  const st = getStorage();
  if (!st) return null;
  try {
    const raw = st.getItem(LEGACY_WORLD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LegacyWorldState;
    if (!parsed || parsed.version !== LEGACY_WORLD_VERSION || !Array.isArray(parsed.legacyZombies) || !checkMapFp(parsed.mapFp, parsed.savedAt)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasLegacyWorld(): boolean {
  return readLegacyWorld() !== null;
}

export function deleteLegacyWorld(): void {
  const st = getStorage();
  if (!st) return;
  try {
    st.removeItem(LEGACY_WORLD_KEY);
  } catch {
    // ignore storage errors
  }
}
