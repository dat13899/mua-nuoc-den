// Save registry (S8): every feature owns its save fields as a
// fragment; saveGame only assembles, loadZone only restores.
// Pure (no THREE/DOM). Registry is an ORDERED LIST (array), NOT a
// Map — restore order matters: core first (state/inventory before
// the spoil-prune reads inventory; traps read state.day), and the
// zombieMeta fragment runs in the 'pre-spawn' phase because the
// meta population must exist BEFORE loadZone spawns zombies.
// Modelled on clock3d.ts (S7) and interact3d.ts (S4–S6): each
// feature module exports register*Save() + its SaveHost interface
// (type-only import here); main3d binds the hosts once in
// buildSaveCtx() and calls registerAllSaveFragments() at boot.
// Field names + save version v5 are UNCHANGED — a v5 save written
// before S8 loads identically (same keys, same merge functions).
import type { BarricadeSaveHost, WallSaveHost } from './build3d';
import type { SearchedFurnSaveHost, LootedPropsSaveHost } from './interior3d';
import type { LootSaveHost } from './loot3d';
import type { GeneratorSaveHost } from './generator3d';
import type { WorldFlagsSaveHost } from './world3d';
import type { NpcBarterSaveHost } from './barter3d';
import type { FarmSaveHost } from './farming3d';
import type { TrapSaveHost } from './forage3d';
import type { VehicleSaveHost } from './vehicles3d';
import type { CookingSaveHost } from './cooking3d';
import type { RadioSaveHost } from './radio3d';
import type { TraderSaveHost } from './trader3d';
import type { QuestSaveHost } from './radioquest3d';
import type { EscapeSaveHost } from './escape3d';
import type { SleepSaveHost } from './sleep3d';
import type { SiegeSaveHost } from './siege3d';
import type { ClothingSaveHost } from './clothing3d';
import type { SupplyDropSaveHost } from './supplydrop3d';
import type { CorpseSaveHost, AlarmSaveHost } from './pillar2_3d';
import type { AnimalSaveHost } from './animals3d';
import type { DogSaveHost } from './dog3d';
import type { CatSaveHost } from './cat3d';
import type { ChickenSaveHost } from './chicken3d';
import type { RainBarrelSaveHost } from './rainbarrel3d';
import type { ZombiePopSaveHost } from './zombiePop3d';
import type { PowerSaveHost } from './power3d';
import type { SheetRopeSaveHost } from './sheetrope3d';
import type { ColdSaveHost } from './cold3d';
import type { SurvivorSaveHost } from './survivor3d';
import type { ExerciseSaveHost } from './exercise3d';
import type { FuelSaveHost } from './fuel3d';
import type { FireSaveHost } from './fire3d';
import type { TreeFireSaveHost } from './lightningfire3d';
import type { SkillBooksSaveHost } from './skillbooks3d';
import type { MarketSaveHost } from './market3d';
import type { BlackMarketSaveHost } from './blackmarket3d';
import type { PreserveSaveHost } from './preserve3d';
import type { CarPartsSaveHost } from './carparts3d';
import type { CraftfilterSaveHost } from './craftfilter3d';
import type { HerbalSaveHost } from './herbal3d';
import type { MapMarkSaveHost } from './mapmark3d';
import type { Traps2SaveHost } from './traps23d';
import type { HotbarSaveHost } from './hotbar3d';
import type { InvpolishSaveHost } from './invpolish3d';
import type { PlaytimeSaveHost } from './playtime3d';
import type { AppearanceSaveHost } from './charlook3d';
import type { OnboardSaveHost } from './onboard3d';
import type { PanicSaveHost } from './panic3d';
import type { ReloadSaveHost } from './reload3d';
import type { CaloriesSaveHost } from './calories3d';
import type { MoodStatsSaveHost } from './moodstats3d';
/** What every save fragment needs from the game world. Shared
 *  fields first; per-feature hosts are optional (a fragment reads
 *  only its own host — same rule as InteractCtx in S5/S6). */
export interface SaveCtx {
  /** Zone being entered (fileSlug) when loading, current zone when saving. */
  zoneSlug: string;
  /** Zone the save belongs to (data.state.zoneSlug ?? zoneSlug) —
   *  the fallback zone for merges of zone-less entries. */
  saveZone: string;
  /** In-game day (state.day at call time). */
  day: number;
  /** Absolute game minutes (nowAbsMin() at call time). */
  nowAbsMin: number;
  /** Core player state (state/deep/med3d/inventory/position/floor) —
   *  registered in main3d.ts itself, not a feature module. */
  core?: CoreSaveHost;
  barricades?: BarricadeSaveHost;
  searchedFurn?: SearchedFurnSaveHost;
  lootedProps?: LootedPropsSaveHost;
  loot?: LootSaveHost;
  walls?: WallSaveHost;
  generators?: GeneratorSaveHost;
  worldFlags?: WorldFlagsSaveHost;
  npcBarter?: NpcBarterSaveHost;
  farm?: FarmSaveHost;
  traps?: TrapSaveHost;
  vehicles?: VehicleSaveHost;
  cooking?: CookingSaveHost;
  radio?: RadioSaveHost;
  trader?: TraderSaveHost;
  quest?: QuestSaveHost;
  escape?: EscapeSaveHost;
  sleep?: SleepSaveHost;
  siege?: SiegeSaveHost;
  clothing?: ClothingSaveHost;
  supplyDrops?: SupplyDropSaveHost;
  corpses?: CorpseSaveHost;
  alarms?: AlarmSaveHost;
  animals?: AnimalSaveHost;
  dogs?: DogSaveHost;
  cats?: CatSaveHost;
  chickens?: ChickenSaveHost;
  rainBarrels?: RainBarrelSaveHost;
  zombiePop?: ZombiePopSaveHost;
  power?: PowerSaveHost;
  sheetRopes?: SheetRopeSaveHost;
  cold?: ColdSaveHost;
  fuelStations?: FuelSaveHost;
  survivor?: SurvivorSaveHost;
  exercise?: ExerciseSaveHost;
  fires?: FireSaveHost;
  treeFires?: TreeFireSaveHost;
  skillbooks?: SkillBooksSaveHost;
  market?: MarketSaveHost;
  blackmarket?: BlackMarketSaveHost;
  preserve?: PreserveSaveHost;
  carParts?: CarPartsSaveHost;
  herbal?: HerbalSaveHost;
  mapMarks?: MapMarkSaveHost;
  traps2?: Traps2SaveHost;
  hotbar?: HotbarSaveHost;
  invpolish?: InvpolishSaveHost;
  craftfilter?: CraftfilterSaveHost;
  playtime?: PlaytimeSaveHost;
  appearance?: AppearanceSaveHost;
  onboard?: OnboardSaveHost;
  panic?: PanicSaveHost;
  reload?: ReloadSaveHost;
  moodstats?: MoodStatsSaveHost;
  calories?: CaloriesSaveHost;
}
/** Core player state save host (main3d.ts) — state/deep/medical/
 *  inventory/position/floor. The fragment closes over main3d scope
 *  for most of it; the host only carries what loadZone must learn
 *  back (the floor to apply at the end of the load, clamped to the
 *  real floor count of the house the player stands in). */
export interface CoreSaveHost {
  /** Floor read from the save (0 = ground). Set during restore;
   *  loadZone applies it at the end via applyFloor(clampFloor(...)). */
  setRestoreFloor(n: number): void;
}

/** One feature's slice of the save. `keys` are the exact field
 *  names in the v5 payload (never renamed); `save` returns exactly
 *  those keys (a fragment may snapshot its live store first, like
 *  the old saveGame did); `restore` reads the same keys from the
 *  full save object and must tolerate them being absent (old saves).
 *  `phase` is 'pre-spawn' only for zombieMeta — everything else is
 *  'main'. */
export interface SaveFragment {
  id: string;
  keys: string[];
  phase: 'pre-spawn' | 'main';
  save(ctx: SaveCtx): Record<string, unknown>;
  restore(data: Record<string, unknown>, ctx: SaveCtx): void;
}

const fragments: SaveFragment[] = [];

/** Register one fragment. Throws on a duplicate id or a key owned
 *  by another fragment (two writers for one field would silently
 *  overwrite each other in assembleSave). */
export function registerSaveFragment(f: SaveFragment): void {
  if (fragments.some((e) => e.id === f.id)) throw new Error(`duplicate save fragment id: ${f.id}`);
  const clash = f.keys.find((k) => fragments.some((e) => e.keys.includes(k)));
  if (clash) throw new Error(`duplicate save fragment key: ${clash} (fragment ${f.id})`);
  fragments.push(f);
}

/** Run every fragment's save() in registration order and merge the
 *  returned key/value pairs into one payload object (v/savedAt/
 *  mapFp are added by saveGame in main3d, not by fragments). */
export function assembleSave(ctx: SaveCtx): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fragments) Object.assign(out, f.save(ctx));
  return out;
}

/** Run every fragment of one phase in registration order. A null
 *  save object (portal/teleport path) is a no-op — fragments only
 *  run for a real Continue restore. */
export function restoreSave(data: Record<string, unknown> | null, ctx: SaveCtx, phase: 'pre-spawn' | 'main'): void {
  if (!data) return;
  for (const f of fragments) if (f.phase === phase) f.restore(data, ctx);
}

/** Fragment ids in registration (= restore) order — for checks. */
export function saveFragmentIds(): string[] {
  return fragments.map((f) => f.id);
}

/** Every field name the registry writes — for checks (must equal
 *  the v5 field list saveGame used to build inline). */
export function saveFragmentKeys(): string[] {
  return fragments.flatMap((f) => f.keys);
}
