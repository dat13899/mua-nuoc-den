// GĐ4 — Crafting, carpentry, barricades, building, sleep.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Crafting takes real seconds (the game does NOT pause — you stand
//   still and are vulnerable; moving or being hit interrupts it).
// - Sheet -> 4 ripped sheets -> bandage (Zomboid: 1 sheet rips into 4
//   ripped sheets; 1 ripped sheet makes 1 bandage). A t-shirt rips into
//   2. A wooden spear is a branch sharpened with a kitchen knife (the
//   knife is a TOOL — it is kept, not consumed). A torch is a branch +
//   ripped sheet, lit with a lighter (lighter is a tool, kept).
// - Carpentry: dismantling furniture needs a HAMMER in the inventory
//   (Zomboid: most furniture needs a hammer to dismantle); an AXE in
//   the inventory speeds it up. Fridges cannot be dismantled (too heavy
//   an appliance — Zomboid lets you move them, not break them down).
//   A container must be emptied before it can be dismantled.
// - Barricade: 1 plank + 2 nails per plank, hammer required, max 4
//   planks per door (Zomboid). A barricaded door cannot be opened until
//   the planks are removed (hammer required, nails are lost — Zomboid
//   returns the planks, not the nails).
// - Doors have HP (100): zombies that can smell/see the player through
//   a closed door bang on it; planks absorb the damage first (30 HP
//   each), then the door itself. A broken door stays open for good.
// - Building: a wooden wall is 3 planks + 2 nails, a floor 1 plank +
//   1 nail, a crate 4 planks + 4 nails; walls and crates need a SAW as
//   well as a hammer (planks must be cut to size). Everything is placed
//   on a 1m grid tile in front of the player.
// - Sleep: you can only fall asleep when tired (fatigue <= 50, i.e.
//   ~8 game-hours awake). Sleeping restores fatigue fast and runs the
//   clock 10x faster (Zomboid fast-forwards sleep); you wake at 07:00
//   (or after a 4-hour nap in the daytime), when fully rested, when
//   attacked, or when a barricade is smashed nearby.

import { Inventory, itemDef, makeItem, type ItemInstance } from './items';
import type { Furniture } from './interior';
import { SKILL_NAME, type SkillId, type SkillsState } from './skills';
import { magazineTitle, type MagazinesRead } from './press';

export type BuildKind = 'wall' | 'floor' | 'crate' | 'collector' | 'generator' | 'campfire' | 'trap_snare' | 'trap_cage' | 'composter';

export interface Ingredient {
  id: string;
  count: number;
  /** false = a tool: must be present, but is NOT consumed */
  consumed: boolean;
  /** GĐ77: substitute item ids that also satisfy this ingredient
   * (counted in canCraft, consumed after the main id in
   * consumeIngredients). Sinew thread is thread for tailoring —
   * B42: sinew thread is "tough animal thread" used in Tailoring
   * recipes — so every sew recipe's thread accepts it. */
  alt?: string[];
}

export interface Recipe {
  id: string;
  name: string;
  /** real seconds the craft/build takes (game does not pause) */
  timeSec: number;
  ingredients: Ingredient[];
  /** crafted item (absent for build recipes — the result is a placed object) */
  result?: { id: string; count: number };
  buildKind?: BuildKind;
  /** GĐ5: cooking recipes need a stove nearby */
  needsStove?: boolean;
  /** GĐ14: minimum skill level to attempt the recipe (absent = anyone
   * can try it; shown as a missing requirement when the player is
   * below it). Checked in canCraft when the caller's skills are
   * passed in. */
  skillReq?: { skill: SkillId; level: number };
  /** GĐ14: a metalworking recipe (welding torch + gas) — the craft
   * runs faster with Metalworking and grants Metalworking XP */
  metalwork?: boolean;
  /** GĐ71: a magazine-taught recipe — only learnable by reading
   * that skill's magazine (vanilla B42: recipe magazines unlock
   * recipes skill levels alone do not give you). The authoritative
   * skill -> recipe-ids table is MAGAZINE_RECIPES in press.ts; this
   * field must agree with it (check_press asserts both directions).
   * Absent = anyone can learn it from skill level alone. */
  magazine?: SkillId;
}

export const RECIPES: Recipe[] = [
  {
    id: 'rip_sheet',
    name: 'Xé ga trải giường',
    timeSec: 3,
    ingredients: [{ id: 'sheet', count: 1, consumed: true }],
    result: { id: 'cloth', count: 4 },
  },
  {
    id: 'rip_tshirt',
    name: 'Xé áo thun',
    timeSec: 3,
    ingredients: [{ id: 'tshirt', count: 1, consumed: true }],
    result: { id: 'cloth', count: 2 },
  },
  {
    // GĐ14: tear ripped fabric into thread + cloth (the thread comes
    // from the recipe result; the extra cloth is granted in
    // MapScene.completeTimed — one recipe result holds a single def).
    // Ripping is the level-0 way to learn Tailoring (see the XP grant
    // in completeTimed).
    id: 'rip_fabric',
    name: 'Xé vải rách (lấy chỉ)',
    timeSec: 3,
    ingredients: [{ id: 'ripped_fabric', count: 1, consumed: true }],
    result: { id: 'thread', count: 1 },
  },
  {
    // GĐ14: sew a cloth bag (Tailoring 2) — 4 cloth + 2 thread. The
    // bag holds +8 kg and uses the normal backpack slot, so it never
    // stacks with a real backpack.
    id: 'sew_bag',
    name: 'May túi vải',
    timeSec: 20,
    ingredients: [
      { id: 'cloth', count: 4, consumed: true },
      { id: 'thread', count: 2, consumed: true, alt: ['sinew_thread'] },
    ],
    result: { id: 'bag_cloth', count: 1 },
    skillReq: { skill: 'tailoring', level: 2 },
  },
  {
    // GĐ74: sew a rabbit-hide pouch (Tailoring 1) — 1 rabbit hide +
    // 1 thread. The hide is small, so the pouch only holds +4 kg
    // (half a cloth bag), but it is the only bag a hunter can sew
    // from the field — the hide's real use, not a reserve item.
    id: 'sew_rabbit_pouch',
    name: 'May túi da thỏ',
    timeSec: 15,
    ingredients: [
      { id: 'rabbit_hide', count: 1, consumed: true },
      { id: 'thread', count: 1, consumed: true, alt: ['sinew_thread'] },
    ],
    result: { id: 'bag_hide', count: 1 },
    skillReq: { skill: 'tailoring', level: 1 },
  },
  {
    // GĐ75: sew a leather coat (Tailoring 2) — 1 deer hide + 2
    // thread. Warmth 4 (see items.ts): the warmest outer layer in
    // the game, and the reason to hunt deer instead of just
    // rabbits — a deer hide becomes a coat, not a reserve item.
    id: 'sew_leather_coat',
    name: 'May áo khoác da',
    timeSec: 30,
    ingredients: [
      { id: 'deer_hide', count: 1, consumed: true },
      { id: 'thread', count: 2, consumed: true, alt: ['sinew_thread'] },
    ],
    result: { id: 'coat_leather', count: 1 },
    skillReq: { skill: 'tailoring', level: 2 },
  },
  {
    // GĐ77: sinew -> sinew thread (B42: "Hammer it into sinew
    // thread with Make Sinew Thread in the Tailoring recipes").
    // 1 sinew + a hammer (tool) -> 2 sinew thread. Sinew thread
    // IS thread for tailoring (see the `alt` on the sew recipes)
    // and for the fishing-rod line — the hunter's thread supply.
    id: 'make_sinew_thread',
    name: 'Đập gân thành chỉ',
    timeSec: 5,
    ingredients: [
      { id: 'animal_sinew', count: 1, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
    ],
    result: { id: 'sinew_thread', count: 2 },
  },
  {
    // GĐ77: carve a bone knife (B42: "Bone needles, bone hooks,
    // bone tools and bone armor"). 1 bone + 1 sinew thread to bind
    // the handle (B42: sinew is for "binding tools") -> a weak
    // blade (8 dmg, see items.ts) that still counts as a butcher
    // knife. No XP: whittling bone is a chore, like butchering
    // (the hunt already paid the XP on the kill).
    id: 'carve_bone_knife',
    name: 'Mài dao xương',
    timeSec: 10,
    ingredients: [
      { id: 'animal_bone', count: 1, consumed: true },
      { id: 'sinew_thread', count: 1, consumed: true },
    ],
    result: { id: 'bone_knife', count: 1 },
  },
  {
    // GĐ77: grind a bone into bone meal (fertiliser). 1 bone + a
    // hammer (tool) -> 1 bone meal, which fertilises a plot exactly
    // like compost (+30% growth, +1 yield — see the plot panel).
    // B42 has no bone-meal recipe; this is the game's own use for
    // the bones, chosen because the farm loop already has a
    // fertiliser slot to fill (documented, not vanilla).
    id: 'grind_bone_meal',
    name: 'Nghiền xương thành bột',
    timeSec: 5,
    ingredients: [
      { id: 'animal_bone', count: 1, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
    ],
    result: { id: 'bone_meal', count: 1 },
  },
  {
    id: 'bandage',
    name: 'Băng gạc',
    timeSec: 4,
    ingredients: [{ id: 'cloth', count: 1, consumed: true }],
    result: { id: 'bandage', count: 1 },
  },
  {
    // GĐ6: a splint (Zomboid: 1 plank + 2 ripped sheets) — splints a
    // fractured leg so it can heal (without one it never heals).
    id: 'splint',
    name: 'Nẹp gỗ',
    timeSec: 5,
    ingredients: [
      { id: 'plank', count: 1, consumed: true },
      { id: 'cloth', count: 2, consumed: true },
    ],
    result: { id: 'splint', count: 1 },
  },
  {
    id: 'spear',
    name: 'Giáo gỗ',
    timeSec: 8,
    ingredients: [
      { id: 'stick', count: 1, consumed: true },
      { id: 'knife', count: 1, consumed: false },
    ],
    result: { id: 'spear', count: 1 },
  },
  {
    id: 'torch',
    name: 'Đuốc',
    timeSec: 6,
    ingredients: [
      { id: 'stick', count: 1, consumed: true },
      { id: 'cloth', count: 1, consumed: true },
      { id: 'lighter', count: 1, consumed: false },
    ],
    result: { id: 'torch', count: 1 },
  },
  {
    // GĐ14: flashlight (Zomboid: a flashlight is brighter than a torch
    // but eats batteries — 1 battery + 1 bulb, Electrical 1).
    id: 'flashlight',
    name: 'Đèn pin',
    timeSec: 8,
    ingredients: [
      { id: 'battery', count: 1, consumed: true },
      { id: 'bulb', count: 1, consumed: true },
    ],
    result: { id: 'flashlight', count: 1 },
    skillReq: { skill: 'electrical', level: 1 },
  },
  {
    // GĐ14: handheld radio (Zomboid: build a radio from parts — the
    // result is the same `radio` item houses have: 1 battery per
    // 6 game-hours, 09:00 forecast while on. Electrical 2).
    id: 'hand_radio',
    name: 'Radio cầm tay',
    timeSec: 12,
    ingredients: [
      { id: 'radio_parts', count: 1, consumed: true },
      { id: 'wire', count: 1, consumed: true },
      { id: 'battery', count: 1, consumed: true },
    ],
    result: { id: 'radio', count: 1 },
    skillReq: { skill: 'electrical', level: 2 },
  },
  {
    // GĐ14: motion sensor (Zomboid: a door sensor built from
    // electronics — place it on a door from the inventory; it chirps
    // when a zombie comes within 10m. Electrical 5).
    id: 'motion_sensor',
    name: 'Cảm biến chuyển động',
    timeSec: 10,
    ingredients: [
      { id: 'radio_parts', count: 1, consumed: true },
      { id: 'wire', count: 2, consumed: true },
      { id: 'battery', count: 1, consumed: true },
    ],
    result: { id: 'motion_sensor', count: 1 },
    skillReq: { skill: 'electrical', level: 5 },
  },
  {
    // GĐ14: a steel pipe (Zomboid: the metal pipe — a straight upgrade
    // over the baseball bat: harder, far more durable). Forged from a
    // sheet: the torch is the tool, the gas is consumed by the weld.
    id: 'pipe',
    name: 'Ống tuýp',
    timeSec: 10,
    ingredients: [
      { id: 'metal_sheet', count: 1, consumed: true },
      { id: 'gas_canister', count: 1, consumed: true },
      { id: 'welding_torch', count: 1, consumed: false },
    ],
    result: { id: 'pipe', count: 1 },
    metalwork: true,
  },
  {
    // GĐ14: a forged metal spear — a steel tip welded onto a shaft
    // (the wooden spear is stick + knife; this one is sheet + stick
    // + weld). Longer reach and harder hitting than the wooden spear,
    // and it does not snap as fast.
    id: 'metal_spear',
    name: 'Giáo kim loại',
    timeSec: 12,
    ingredients: [
      { id: 'metal_sheet', count: 1, consumed: true },
      { id: 'stick', count: 1, consumed: true },
      { id: 'gas_canister', count: 1, consumed: true },
      { id: 'welding_torch', count: 1, consumed: false },
    ],
    result: { id: 'metal_spear', count: 1 },
    metalwork: true,
  },
  {
    id: 'build_wall',
    name: 'Tường gỗ',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 3, consumed: true },
      { id: 'nails', count: 2, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
      { id: 'saw', count: 1, consumed: false },
    ],
    buildKind: 'wall',
  },
  {
    id: 'build_floor',
    name: 'Sàn gỗ',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 1, consumed: true },
      { id: 'nails', count: 1, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
    ],
    buildKind: 'floor',
  },
  {
    id: 'build_crate',
    name: 'Thùng gỗ (chứa đồ)',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 4, consumed: true },
      { id: 'nails', count: 4, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
      { id: 'saw', count: 1, consumed: false },
    ],
    buildKind: 'crate',
  },
  {
    // GĐ8: rain-collector barrel (Zomboid: 4 planks + 4 nails + a
    // waterproof liner — here a bed sheet stands in for the garbage
    // bag). Must be placed OUTSIDE (open sky) to catch rain; it holds
    // 40 water units and fills the watering can / bottles.
    id: 'build_collector',
    name: 'Thùng hứng nước mưa',
    timeSec: 10,
    ingredients: [
      { id: 'plank', count: 4, consumed: true },
      { id: 'nails', count: 4, consumed: true },
      { id: 'sheet', count: 1, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
      { id: 'saw', count: 1, consumed: false },
    ],
    buildKind: 'collector',
  },
  {
    // GĐ52: compost bin (Zomboid: Carpentry 2, 5 planks + 4 nails).
    // Rotten food + dry leaves go in; 7 days later each input is 1
    // compost for fertilizing farm plots (see compost.ts).
    id: 'build_composter',
    name: 'Thùng ủ phân',
    timeSec: 10,
    ingredients: [
      { id: 'plank', count: 5, consumed: true },
      { id: 'nails', count: 4, consumed: true },
      { id: 'hammer', count: 1, consumed: false },
      { id: 'saw', count: 1, consumed: false },
    ],
    buildKind: 'composter',
    skillReq: { skill: 'carpentry', level: 2 },
  },
  {
    // GĐ14: campfire (Zomboid: campfire kit + a fire source). Built
    // OUTDOORS only (canBuildAt blocks indoors) — 4 planks are the
    // construction AND the initial fuel (4 game-hours of fire; see
    // fire.ts). Two recipes because a recipe has no OR-ingredients:
    // a lighter or a box of matches lights it. The timed build is
    // BUILD_TIME_SEC (3s) like every other build.
    id: 'build_campfire',
    name: 'Lửa trại (bật lửa)',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 4, consumed: true },
      { id: 'lighter', count: 1, consumed: false },
    ],
    buildKind: 'campfire',
  },
  {
    id: 'build_campfire_m',
    name: 'Lửa trại (diêm)',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 4, consumed: true },
      { id: 'matches', count: 1, consumed: false },
    ],
    buildKind: 'campfire',
  },
  {
    // GĐ14: molotov cocktail (Zomboid: bottle + alcohol + rag wick,
    // lit with a lighter). The bottle is the fuel, the liquor is the
    // flammable liquid, the cloth is the wick; the lighter is a tool
    // (kept). Thrown from the inventory (useItem) — it shatters into
    // a 3m fire pool for 10 seconds (see fire.ts).
    id: 'molotov',
    name: 'Bom xăng (Molotov)',
    timeSec: 5,
    ingredients: [
      { id: 'bottle', count: 1, consumed: true },
      { id: 'liquor', count: 1, consumed: true },
      { id: 'cloth', count: 1, consumed: true },
      { id: 'lighter', count: 1, consumed: false },
    ],
    result: { id: 'molotov', count: 1 },
  },
  {
    // GĐ15: snare trap (Zomboid: twine + a stick — catches ground
    // animals: mice, rabbits, squirrels). Placed outdoors on open
    // ground (not on roads / indoors / water — see canTrapAt in
    // trapping.ts). Bait it with a worm or vegetables afterwards.
    id: 'build_snare',
    name: 'Bẫy dây',
    timeSec: 3,
    ingredients: [
      { id: 'rope', count: 1, consumed: true },
      { id: 'stick', count: 1, consumed: true },
    ],
    buildKind: 'trap_snare',
  },
  {
    // GĐ15: cage trap (Zomboid: a cage — also catches birds). Costs
    // more (planks + rope + net) but is the only trap that catches
    // birds, and it holds squirrels better than a snare.
    id: 'build_cage',
    name: 'Bẫy lồng',
    timeSec: 3,
    ingredients: [
      { id: 'plank', count: 2, consumed: true },
      { id: 'rope', count: 1, consumed: true },
      { id: 'net', count: 1, consumed: true },
    ],
    buildKind: 'trap_cage',
  },
  {
    // GĐ17: sheet rope — tie to an upper-floor open window to climb in/out safely
    id: 'sheet_rope',
    name: 'Dây vải thoát hiểm',
    timeSec: 5,
    ingredients: [
      { id: 'cloth', count: 2, consumed: true },
      { id: 'nails', count: 1, consumed: true },
    ],
    result: { id: 'sheet_rope', count: 1 },
  },
  // ── GĐ71: magazine-taught recipes (vanilla recipe magazines). ──
  // One entry per recipe in MAGAZINE_RECIPES (press.ts) — the
  // `magazine` field must agree with that table; check_press asserts
  // it. The magazine IS the gate, so skill requirements stay modest
  // (except where vanilla asks for one).
  {
    // Wilderness Survival — fire-hardened spear (vanilla): a spear
    // hardened in the fire (the lighter is the tool, kept).
    id: 'spear_fire',
    name: 'Giáo lửa',
    timeSec: 8,
    ingredients: [
      { id: 'spear', count: 1, consumed: true },
      { id: 'lighter', count: 1, consumed: false },
    ],
    result: { id: 'spear_fire', count: 1 },
    magazine: 'carpentry',
  },
  {
    // Wilderness Survival — herbal poultice (vanilla: grind herbs
    // into a poultice; bandages + disinfects a wound in one step).
    id: 'poultice_herb',
    name: 'Thuốc đắp thảo mộc',
    timeSec: 6,
    ingredients: [
      { id: 'herbs', count: 1, consumed: true },
      { id: 'cloth', count: 1, consumed: true },
    ],
    result: { id: 'poultice', count: 1 },
    magazine: 'firstAid',
  },
  {
    // Farmers Guide — self-chosen (Hanoi adaptation: the vanilla
    // scarecrow needs bird pests and barbed wire is already a colony
    // trap from raw wire, so the slot is a quick compost that trades
    // leaves for time — 5:1 against the composter bin's 1:1 in 7 days).
    id: 'compost_quick',
    name: 'Ủ phân nhanh',
    timeSec: 10,
    ingredients: [{ id: 'dry_leaves', count: 5, consumed: true }],
    result: { id: 'compost', count: 1 },
    magazine: 'farming',
  },
  {
    // Angler USA — a fishing rod from a stick + wire + thread
    // (vanilla: the rod recipe).
    id: 'rod_craft',
    name: 'Cần câu tự chế',
    timeSec: 10,
    ingredients: [
      { id: 'stick', count: 1, consumed: true },
      { id: 'wire', count: 1, consumed: true },
      // GĐ77: sinew thread works as the line too (sinew was
      // cordage before it was thread — an own extension, not B42).
      { id: 'thread', count: 1, consumed: true, alt: ['sinew_thread'] },
    ],
    result: { id: 'fishing_rod', count: 1 },
    magazine: 'fishing',
  },
  {
    // Angler USA — rod repair (vanilla): re-string a broken rod with
    // wire; the old rod is consumed and a fresh 100% rod comes out.
    id: 'rod_repair',
    name: 'Sửa cần câu',
    timeSec: 8,
    ingredients: [
      { id: 'fishing_rod', count: 1, consumed: true },
      { id: 'wire', count: 1, consumed: true },
    ],
    result: { id: 'fishing_rod', count: 1 },
    magazine: 'fishing',
  },
  {
    // Self-chosen garage equipment (Hanoi adaptation: vanilla has no
    // mechanics-magazine recipe that fits this game's repair system,
    // which already covers engine/body/tires/battery/brakes).
    id: 'fire_extinguisher',
    name: 'Bình chữa cháy',
    timeSec: 8,
    ingredients: [
      { id: 'metal_sheet', count: 1, consumed: true },
      { id: 'gas_canister', count: 1, consumed: true },
    ],
    result: { id: 'fire_extinguisher', count: 1 },
    magazine: 'mechanics',
  },
  {
    // Self-chosen improvised firearm (Hanoi 1993 — vanilla has no
    // craftable gun; Aiming 1 keeps it from being a day-1 weapon).
    id: 'zip_gun',
    name: 'Súng lục tự chế',
    timeSec: 15,
    ingredients: [
      { id: 'pipe', count: 1, consumed: true },
      { id: 'nails', count: 2, consumed: true },
    ],
    result: { id: 'zip_gun', count: 1 },
    skillReq: { skill: 'aiming', level: 1 },
    magazine: 'aiming',
  },
  {
    // Vanilla "Saw off Shotgun" — a shotgun + a saw (the saw is the
    // tool, kept); the shotgun is consumed into the sawn-off version.
    id: 'shotgun_sawed',
    name: 'Súng săn cưa nòng',
    timeSec: 10,
    ingredients: [
      { id: 'shotgun_12g', count: 1, consumed: true },
      { id: 'saw', count: 1, consumed: false },
    ],
    result: { id: 'shotgun_sawed', count: 1 },
    magazine: 'reloading',
  },
  {
    // "How to Use Generators" — self-chosen extension (vanilla only
    // teaches connecting a generator): assemble one from parts.
    id: 'generator_craft',
    name: 'Máy phát điện tự chế',
    timeSec: 30,
    ingredients: [
      { id: 'metal_sheet', count: 2, consumed: true },
      { id: 'car_parts', count: 2, consumed: true },
      { id: 'wire', count: 2, consumed: true },
      { id: 'battery', count: 1, consumed: true },
    ],
    result: { id: 'generator', count: 1 },
    skillReq: { skill: 'electrical', level: 2 },
    magazine: 'electrical',
  },
  {
    // Smithing titles — forged steel knife (vanilla: the smithing
    // magazines teach forged blades; the weld needs torch + gas).
    id: 'knife_steel',
    name: 'Dao thép rèn',
    timeSec: 12,
    ingredients: [
      { id: 'metal_sheet', count: 1, consumed: true },
      { id: 'gas_canister', count: 1, consumed: true },
      { id: 'welding_torch', count: 1, consumed: false },
    ],
    result: { id: 'knife_steel', count: 1 },
    metalwork: true,
    magazine: 'metalworking',
  },
  {
    // Smithing titles — forged steel axe.
    id: 'axe_steel',
    name: 'Rìu thép rèn',
    timeSec: 15,
    ingredients: [
      { id: 'metal_sheet', count: 1, consumed: true },
      { id: 'stick', count: 1, consumed: true },
      { id: 'gas_canister', count: 1, consumed: true },
      { id: 'welding_torch', count: 1, consumed: false },
    ],
    result: { id: 'axe_steel', count: 1 },
    metalwork: true,
    magazine: 'metalworking',
  },
  {
    // Self-chosen (vanilla has no tailoring magazine; magazine armour
    // needs an armour system this game does not have): a sleeping bag
    // that makes any spot sleep like a bed.
    id: 'sleeping_bag',
    name: 'Túi ngủ',
    timeSec: 20,
    ingredients: [
      { id: 'cloth', count: 4, consumed: true },
      { id: 'thread', count: 2, consumed: true, alt: ['sinew_thread'] },
    ],
    result: { id: 'sleeping_bag', count: 1 },
    skillReq: { skill: 'tailoring', level: 2 },
    magazine: 'tailoring',
  },
  {
    // Self-chosen tailoring recipe: knit a sweater from thread +
    // cloth (the sweater def already existed as loot).
    id: 'sweater_knit',
    name: 'Áo len đan tay',
    timeSec: 20,
    ingredients: [
      { id: 'thread', count: 4, consumed: true, alt: ['sinew_thread'] },
      { id: 'cloth', count: 2, consumed: true },
    ],
    result: { id: 'sweater', count: 1 },
    skillReq: { skill: 'tailoring', level: 1 },
    magazine: 'tailoring',
  },
];

export function recipeById(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}

/** True when the recipe's skill requirement (if any) is met. */
export function skillReqMet(recipe: Recipe, skills?: SkillsState): boolean {
  if (!recipe.skillReq) return true;
  return (skills?.[recipe.skillReq.skill]?.level ?? 0) >= recipe.skillReq.level;
}

/** How many instances of a given item definition the inventory holds. */
export function countOfDef(inv: Inventory, defId: string): number {
  let n = 0;
  for (const it of inv.items) if (it.defId === defId) n++;
  return n;
}

export function hasTool(inv: Inventory, defId: string): boolean {
  return countOfDef(inv, defId) > 0;
}

/** Remove `count` instances of `defId` from the inventory (assumes they exist).
 * Returns how many were actually removed (GĐ77: consumeIngredients
 * spends substitutes after the main id, so it needs the count). */
export function removeDefs(inv: Inventory, defId: string, count: number): number {
  let left = count;
  for (let i = inv.items.length - 1; i >= 0 && left > 0; i--) {
    if (inv.items[i].defId === defId) {
      inv.removeAt(i);
      left--;
    }
  }
  return count - left;
}

/** GĐ71: is this recipe locked behind a magazine? */
export function isMagazineLocked(recipe: Recipe, read?: MagazinesRead): boolean {
  if (!recipe.magazine) return false;
  return !read?.[recipe.magazine];
}

/**
 * GĐ71 — Can this recipe be made right now? `missing` lists what is short, in
 * human-readable form ("Ván gỗ 1/3", "Búa (cần có)"). `skills` is
 * optional — without it a skill-gated recipe reports its requirement
 * as missing (the safe default: the requirement cannot be proven met);
 * when passed, an unmet requirement lists like a missing ingredient.
 * `magazinesRead` is optional — without it a magazine-taught recipe
 * reports the magazine as missing (safe default: unread).
 */
export function canCraft(recipe: Recipe, inv: Inventory, skills?: SkillsState, magazinesRead?: MagazinesRead): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (recipe.magazine && !magazinesRead?.[recipe.magazine]) {
    missing.push(`Đọc ${magazineTitle(recipe.magazine)} trước`);
  }
  if (recipe.skillReq && !skillReqMet(recipe, skills)) {
    missing.push(
      `${SKILL_NAME[recipe.skillReq.skill]} cấp ${recipe.skillReq.level} (đang cấp ${skills?.[recipe.skillReq.skill]?.level ?? 0})`,
    );
  }
  for (const ing of recipe.ingredients) {
    // GĐ77: substitutes count toward the total (sinew thread is
    // thread for tailoring) — the missing message names the
    // alternative so the player knows what else works.
    const have =
      countOfDef(inv, ing.id) +
      (ing.alt ?? []).reduce((n, altId) => n + countOfDef(inv, altId), 0);
    const def = itemDef({ defId: ing.id, condition: 100 });
    if (ing.consumed) {
      if (have < ing.count) {
        const altNames = (ing.alt ?? [])
          .map((altId) => itemDef({ defId: altId, condition: 100 }).name)
          .join(' / ');
        missing.push(
          `${def.name} ${have}/${ing.count}${altNames ? ` (hoặc ${altNames})` : ''}`,
        );
      }
    } else if (have < 1) {
      missing.push(`${def.name} (cần có)`);
    }
  }
  if (recipe.skillReq) {
    const have = skills?.[recipe.skillReq.skill]?.level ?? 0;
    if (have < recipe.skillReq.level) {
      missing.push(`${SKILL_NAME[recipe.skillReq.skill]} cấp ${have}/${recipe.skillReq.level}`);
    }
  }
  return { ok: missing.length === 0, missing };
}

/** Remove the consumed ingredients (tools stay). Call only after canCraft.
 * GĐ77: substitutes are spent after the main id (thread first, then
 * sinew thread) — the player keeps the rarer material when both
 * are held. */
export function consumeIngredients(recipe: Recipe, inv: Inventory): void {
  for (const ing of recipe.ingredients) {
    if (!ing.consumed) continue;
    let left = ing.count - removeDefs(inv, ing.id, ing.count);
    for (const altId of ing.alt ?? []) {
      if (left <= 0) break;
      left -= removeDefs(inv, altId, left);
    }
  }
}

/**
 * Add the recipe's result items to the inventory. Returns the items that
 * did NOT fit (the caller drops them on the ground). `bornMin` stamps
 * the results with their creation time (GĐ5 freshness).
 */
export function grantResult(recipe: Recipe, inv: Inventory, bornMin?: number): ItemInstance[] {
  const leftovers: ItemInstance[] = [];
  if (!recipe.result) return leftovers;
  for (let i = 0; i < recipe.result.count; i++) {
    const inst = makeItem(recipe.result.id, bornMin);
    if (!inv.add(inst)) leftovers.push(inst);
  }
  return leftovers;
}

// --- dismantling -------------------------------------------------------------
export const DISMANTLE_TIME_SEC = 10; // s (hammer)
export const DISMANTLE_TIME_AXE_SEC = 6; // s (axe in the inventory speeds it up)

export const FURNITURE_NAME: Record<Furniture['kind'], string> = {
  bed: 'Giường',
  table: 'Bàn',
  fridge: 'Tủ lạnh',
  cupboard: 'Tủ bếp',
  wardrobe: 'Tủ quần áo',
  shelf: 'Kệ',
  counter: 'Quầy',
  desk: 'Bàn làm việc',
  stove: 'Bếp', // GĐ5: cooking station
  sink: 'Bồn rửa', // GĐ8: tap
  tv: 'Ti vi', // GĐ8: television
};

/** Planks a piece of furniture breaks down into (null = cannot dismantle). */
export const DISMANTLE_PLANKS: Record<Furniture['kind'], number | null> = {
  bed: 3,
  table: 2,
  fridge: null, // too heavy an appliance to break down
  cupboard: 2,
  wardrobe: 3,
  shelf: 2,
  counter: 2,
  desk: 2,
  stove: null, // GĐ5: fixed appliance, like the fridge
  sink: null, // GĐ8: fixed plumbing
  tv: 1, // GĐ8: a TV breaks down into 1 plank (light electronics)
};

/** Dismantle yield: planks (fixed per kind) + 1 nail half the time. */
export function dismantleYield(
  kind: Furniture['kind'],
  rng: () => number,
): { planks: number; nails: number } | null {
  const planks = DISMANTLE_PLANKS[kind];
  if (planks === null) return null;
  return { planks, nails: rng() < 0.5 ? 1 : 0 };
}

// --- barricades / doors --------------------------------------------------------
export const BARRICADE = {
  maxPlanks: 4, // per door (Zomboid)
  nailsPerPlank: 2,
  plankHp: 30, // one plank takes 3 shambler bites (10 dmg) to break
  doorHp: 100, // an unbarricaded door takes 10 shambler bites to break
  addTimeSec: 3, // hammering one plank on
  removeTimeSec: 2, // prying one plank off
  // GĐ14: steel plates (Zomboid metal barricades) — twice a plank's
  // HP, half as many fit, 2 sheets + a gas canister per plate
  metalPlateHp: 60,
  maxMetalPlates: 2,
  metalSheetsPerPlate: 2,
} as const;

export interface BarricadeState {
  planks: number;
  plankHp: number; // HP of the current (outermost) plank
  doorHp: number;
  /** GĐ14: welded steel plates (the OUTERMOST layer — zombies break
   * them before the wood, and they are cut off before the wood) */
  metal: number;
  /** HP of the current (outermost) steel plate */
  metalHp: number;
}

export function freshBarricade(): BarricadeState {
  return {
    planks: 0,
    plankHp: BARRICADE.plankHp,
    doorHp: BARRICADE.doorHp,
    metal: 0,
    metalHp: BARRICADE.metalPlateHp,
  };
}

/** Add one plank (fails when the door is already at the max).
 * GĐ7: `plankHp` is the plank's HP — Carpentry raises it (30 + 3/level). */
export function addPlank(s: BarricadeState, plankHp: number = BARRICADE.plankHp): boolean {
  if (s.planks >= BARRICADE.maxPlanks) return false;
  s.planks++;
  s.plankHp = plankHp;
  return true;
}

/** Remove one plank (fails when there is none). Nails are lost. */
export function removePlank(s: BarricadeState, plankHp: number = BARRICADE.plankHp): boolean {
  if (s.planks <= 0) return false;
  s.planks--;
  if (s.planks > 0) s.plankHp = plankHp;
  return true;
}

/**
 * GĐ14: weld one steel plate onto the door (fails at the max).
 * `metalHp` is the plate's HP — Metalworking raises it (60 + 6/level).
 */
export function addMetalPlate(s: BarricadeState, metalHp: number = BARRICADE.metalPlateHp): boolean {
  if (s.metal >= BARRICADE.maxMetalPlates) return false;
  s.metal++;
  s.metalHp = metalHp;
  return true;
}

/** GĐ14: cut one steel plate off (fails when there is none). */
export function removeMetalPlate(s: BarricadeState, metalHp: number = BARRICADE.metalPlateHp): boolean {
  if (s.metal <= 0) return false;
  s.metal--;
  if (s.metal > 0) s.metalHp = metalHp;
  return true;
}

/**
 * A zombie bangs on the door: steel plates absorb the damage first
 * (they are the outermost layer), then planks, then the door.
 * Returns what broke (a plate, a plank, the door, or nothing yet).
 * GĐ7: `plankHp` is the full HP of a fresh plank (Carpentry bonus).
 * GĐ14: `metalHp` is the full HP of a fresh plate (Metalworking bonus).
 */
export function applyDoorDamage(
  s: BarricadeState,
  dmg: number,
  plankHp: number = BARRICADE.plankHp,
  metalHp: number = BARRICADE.metalPlateHp,
): { metalBroken: boolean; plankBroken: boolean; doorBroken: boolean } {
  if (s.doorHp <= 0) return { metalBroken: false, plankBroken: false, doorBroken: true }; // already broken — no-op
  if (s.metal > 0) {
    s.metalHp -= dmg;
    if (s.metalHp <= 0) {
      s.metal--;
      // the hit is consumed by the plate: no overflow onto the next
      // plate, the planks or the door (each hit damages one layer at most)
      s.metalHp = s.metal > 0 ? metalHp : 0;
      return { metalBroken: true, plankBroken: false, doorBroken: false };
    }
    return { metalBroken: false, plankBroken: false, doorBroken: false };
  }
  if (s.planks > 0) {
    s.plankHp -= dmg;
    if (s.plankHp <= 0) {
      s.planks--;
      // the hit is consumed by the plank: no overflow onto the next
      // plank or the door (each hit damages one plank at most)
      s.plankHp = s.planks > 0 ? plankHp : 0;
      return { metalBroken: false, plankBroken: true, doorBroken: false };
    }
    return { metalBroken: false, plankBroken: false, doorBroken: false };
  }
  s.doorHp = Math.max(0, s.doorHp - dmg);
  return { metalBroken: false, plankBroken: false, doorBroken: s.doorHp <= 0 };
}

// --- building ------------------------------------------------------------------
export const BUILD_TIME_SEC = 3; // s to raise one wall / floor / crate

/** A built object occupies a 1m x 1m tile (Zomboid walls are tile-based). */
export const BUILT_TILE = 1.0; // m

export interface BuildWorld {
  isWater(x: number, y: number): boolean;
  isInsideBuilding(x: number, y: number): boolean;
  /** another built object within `r` metres? */
  builtNear(x: number, y: number, r: number): boolean;
  /** the player or a zombie within `r` metres? */
  actorNear(x: number, y: number, r: number): boolean;
  inBounds(x: number, y: number): boolean;
}

/** Is this tile a legal place to build? Pure, so the check script can test it. */
export function canBuildAt(
  x: number,
  y: number,
  world: BuildWorld,
): { ok: boolean; reason: string } {
  if (!world.inBounds(x, y)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, y)) return { ok: false, reason: 'Không xây được trên mặt nước' };
  if (world.isInsideBuilding(x, y)) return { ok: false, reason: 'Không xây được trong nhà' };
  if (world.builtNear(x, y, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.actorNear(x, y, 0.8)) return { ok: false, reason: 'Có người / zombie đứng ở đó' };
  return { ok: true, reason: '' };
}

// --- sleep ---------------------------------------------------------------------
export const SLEEP = {
  /** fatigue must be at or below this to fall asleep (~8 game-hours awake) */
  tiredThreshold: 50,
  /** fatigue restored per game-minute while asleep (100 in ~400 min) */
  restorePerMin: 0.25,
  /** the clock runs this many times faster while asleep (Zomboid fast-forward) */
  timeMult: 10,
  /** wake-up hour when sleeping at night */
  wakeHour: 7,
  /** daytime nap length (game-hours) */
  napHours: 4,
} as const;

export function canSleep(fatigue: number): boolean {
  return fatigue <= SLEEP.tiredThreshold;
}

/**
 * Absolute in-game minutes to wake at: 07:00 if it is evening/night,
 * otherwise 4 game-hours from now (a daytime nap).
 */
export function sleepWakeAt(clockMin: number): number {
  const day = Math.floor(clockMin / 1440);
  const inDay = clockMin % 1440;
  const hour = inDay / 60;
  if (hour >= 18 || hour < SLEEP.wakeHour) {
    // wake at 07:00 — today if it is before 07:00, tomorrow otherwise
    const targetDay = hour < SLEEP.wakeHour ? day : day + 1;
    return targetDay * 1440 + SLEEP.wakeHour * 60;
  }
  return clockMin + SLEEP.napHours * 60;
}
