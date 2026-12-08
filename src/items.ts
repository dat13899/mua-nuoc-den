// GĐ2 — Items, inventory (Zomboid-style, weight-based) and loot tables.
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Carry capacity: 12 kg base (Zomboid default, no bag). Backpacks add:
//   school bag +14, hiking bag +20, duffel bag +25 (Zomboid values).
// - Every item is an instance (no stacking, like Zomboid). Weapons have a
//   Condition 0-100; each landed hit wears it down; at 0 it is broken and
//   unusable (bare hands: 5 dmg, 1.2m, 0.6s — Zomboid punch is weak).
// - Weight / encumbrance: 50-75% load -> walk x0.95, 75-100% -> x0.9,
//   and you cannot run at >=90% load. Taking an item that would exceed
//   capacity is refused ("Túi đã đầy") — a playability guard; Zomboid
//   itself lets you exceed it with penalties, but the brief requires a
//   hard "full" state.
// - Loot is rolled per container on first open, seeded by runSeed so it is
//   stable inside one run and different across runs (Zomboid randomises
//   loot per game start; house layouts are fixed, loot is not).

import { SURVIVAL } from './survival';
import type { SkillId } from './skills';

export type ItemKind =
  | 'food'
  | 'drink'
  | 'weapon'
  | 'tool'
  | 'medical'
  | 'backpack'
  | 'clothing'
  | 'misc'
  | 'book' // GĐ13: skill books (readable, see src/books.ts)
  | 'vhs' // GĐ45: VHS skill tapes (watchable on a powered TV, see src/vhs.ts)
  | 'newspaper' // GĐ62: newspapers (readable once, see src/press.ts)
  | 'magazine' // GĐ62: skill magazines (readable once, see src/press.ts)
  | 'seed'; // GĐ5: seed packets (planted, not eaten)

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  /** kg (Zomboid-plausible) */
  weight: number;
  /** food/drink: +hunger / +thirst when used */
  hunger?: number;
  thirst?: number;
  /** weapon */
  damage?: number;
  range?: number; // m
  cooldown?: number; // s between swings
  durability?: number; // hits before it breaks (condition 100 -> 0)
  knockback?: number; // m
  /** medical: HP when used */
  heal?: number;
  /** backpack: extra kg when worn */
  capacity?: number;
  /** torch: condition lost per game-minute while equipped (burns out) */
  burnPerMin?: number;
  /** torch: how much night darkness it cuts while equipped (0..0.55) */
  light?: number;
  /** GĐ5: game-minutes until this perishable food is fully rotten
   * (absent = non-perishable, never spoils). 1 in-game day = 1440. */
  shelfLifeMin?: number;
  /** GĐ5: watering can — how many water units it holds (4 in Zomboid) */
  waterCap?: number;
  /** GĐ8: clothing warmth (insulation points, 0 = no protection) */
  warmth?: number;
  /** GĐ66: water resistance of this garment, 0..100 % (was a
   * boolean before GĐ66 — Zomboid gives every garment a Water
   * Resistance %; raincoat 100 = rain never soaks, áo mưa cánh dơi
   * 80 = wetting slowed by 80%). */
  waterproof?: number;
  /** fix-balance (B3): clothing bite/scratch defence, 0..1 — the
   * chance a wound of that type is downgraded one step by the
   * garment (bite -> laceration, laceration -> scratch, scratch ->
   * no wound; see rollHitWound in medical.ts). Zomboid B42 gives
   * every garment a Scratch Defense and a Bite Defense; the numbers
   * here are SELF-TUNED (no published per-garment table), ordered
   * the vanilla way — thick leather stops the most, a thin t-shirt
   * almost nothing — and scaled by condition like warmth (see
   * clothingDefence in clothing.ts). */
  biteDefence?: number;
  /** fix-balance (B3): see biteDefence — scratch defence, 0..1. */
  scratchDefence?: number;
  // --- GĐ11: firearms (ballistics live in firearms.ts; these fields
  // are the gun's stats, like damage/range/cooldown are for melee) ---
  /** this item is a gun (has a magazine + an ammo type) */
  isGun?: boolean;
  /** ammo item id the gun loads ('ammo_9mm' / 'ammo_shell' / 'ammo_308') */
  ammoId?: string;
  /** rounds the magazine holds */
  magSize?: number;
  /** seconds to reload (base, before the Reloading skill) */
  reloadTime?: number;
  /** pellets per trigger pull (1 except the shotgun's 6) */
  pellets?: number;
  /** half-angle of the pellet cone, degrees (shotgun only) */
  spreadDeg?: number;
  /** base hit chance at or inside the optimal range (0..1) */
  accuracy?: number;
  /** metres: no distance penalty inside this range */
  optimalRange?: number;
  /** condition (0-100) lost per shot fired */
  wearPerShot?: number;
  /** stackable item (ammo): one instance holds a whole stack (count),
   * like a box of rounds — the inventory has no stack model, so a
   * stack is one instance with count > 1 */
  stackable?: boolean;
  /** GĐ13: skill book — which skill this book teaches */
  bookSkill?: SkillId;
  /** GĐ13: skill book — volume 1..5 (Beginner … Master) */
  bookVolume?: number;
  /** GĐ45: VHS tape — which skill this tape teaches */
  vhsSkill?: SkillId;
  /** GĐ62: skill magazine — which skill this magazine teaches */
  magazineSkill?: SkillId;
}

// --- item catalogue (weights / values are Zomboid-plausible) --------------
export const ITEM_DEFS: Record<string, ItemDef> = {
  canned_food: { id: 'canned_food', name: 'Đồ hộp', kind: 'food', weight: 0.6, hunger: SURVIVAL.foodRestore },
  chips: { id: 'chips', name: 'Bim bim', kind: 'food', weight: 0.3, hunger: 12, shelfLifeMin: 30 * 1440 },
  bread: { id: 'bread', name: 'Bánh mì', kind: 'food', weight: 0.5, hunger: 18, shelfLifeMin: 3 * 1440 },
  apple: { id: 'apple', name: 'Táo', kind: 'food', weight: 0.2, hunger: 8, thirst: 4, shelfLifeMin: 2 * 1440 },
  // --- GĐ5: cooking ingredients, farm produce, fish, forage ---
  // Zomboid-plausible: raw rice is barely edible, cooked rice is a
  // staple; canned beans never spoil; raw fish spoils in a day, cooked
  // food in two; potatoes keep a week, other crops ~4 days.
  rice: { id: 'rice', name: 'Gạo', kind: 'food', weight: 0.5, hunger: 5, shelfLifeMin: 60 * 1440 },
  vegetables: { id: 'vegetables', name: 'Rau củ', kind: 'food', weight: 0.3, hunger: 10, shelfLifeMin: 4 * 1440 },
  canned_beans: { id: 'canned_beans', name: 'Đậu hộp', kind: 'food', weight: 0.5, hunger: 20 },
  fish_dace: { id: 'fish_dace', name: 'Cá diếc', kind: 'food', weight: 0.3, hunger: 10, shelfLifeMin: 1440 },
  fish_roach: { id: 'fish_roach', name: 'Cá rô', kind: 'food', weight: 0.5, hunger: 15, shelfLifeMin: 1440 },
  fish_carp: { id: 'fish_carp', name: 'Cá chép', kind: 'food', weight: 1.2, hunger: 25, shelfLifeMin: 1440 },
  fish_catfish: { id: 'fish_catfish', name: 'Cá trê', kind: 'food', weight: 1.8, hunger: 35, shelfLifeMin: 1440 },
  fish_cooked: { id: 'fish_cooked', name: 'Cá nướng', kind: 'food', weight: 0.6, hunger: 25, shelfLifeMin: 2 * 1440 },
  cooked_rice: { id: 'cooked_rice', name: 'Cơm', kind: 'food', weight: 0.4, hunger: 35, shelfLifeMin: 2 * 1440 },
  soup: { id: 'soup', name: 'Canh rau', kind: 'food', weight: 0.7, hunger: 30, thirst: 15, shelfLifeMin: 2 * 1440 },
  canned_heated: { id: 'canned_heated', name: 'Đồ hộp đã hâm', kind: 'food', weight: 0.6, hunger: 35, shelfLifeMin: 2 * 1440 },
  berries: { id: 'berries', name: 'Quả dại', kind: 'food', weight: 0.2, hunger: 6, shelfLifeMin: 2 * 1440 },
  mushroom: { id: 'mushroom', name: 'Nấm', kind: 'food', weight: 0.2, hunger: 8, shelfLifeMin: 2 * 1440 },
  herbs: { id: 'herbs', name: 'Thảo mộc', kind: 'food', weight: 0.1, hunger: 4, shelfLifeMin: 5 * 1440 },
  // GĐ61: lemongrass — the B42 food-sickness remedy (eat it: -12
  // sickness, 6-game-hour cooldown — see foodpoison.ts). Found while
  // foraging (shares the herbs band, 1 in 3 herb finds).
  lemongrass: { id: 'lemongrass', name: 'Sả chanh', kind: 'food', weight: 0.1, hunger: 2, shelfLifeMin: 5 * 1440 },
  cabbage: { id: 'cabbage', name: 'Bắp cải', kind: 'food', weight: 0.4, hunger: 18, shelfLifeMin: 4 * 1440 },
  carrot: { id: 'carrot', name: 'Cà rốt', kind: 'food', weight: 0.2, hunger: 10, shelfLifeMin: 4 * 1440 },
  potato: { id: 'potato', name: 'Khoai tây', kind: 'food', weight: 0.3, hunger: 15, shelfLifeMin: 7 * 1440 },
  tomato: { id: 'tomato', name: 'Cà chua', kind: 'food', weight: 0.3, hunger: 12, shelfLifeMin: 4 * 1440 },
  // --- GĐ5: farming / fishing tools ---
  hoe: { id: 'hoe', name: 'Cuốc', kind: 'tool', weight: 1.5 },
  trowel: { id: 'trowel', name: 'Xẻng tay', kind: 'tool', weight: 0.3 },
  watering_can: { id: 'watering_can', name: 'Bình tưới', kind: 'tool', weight: 0.5, waterCap: 4 },
  fishing_rod: { id: 'fishing_rod', name: 'Cần câu', kind: 'tool', weight: 0.8 },
  worm: { id: 'worm', name: 'Giun', kind: 'misc', weight: 0.05 },
  // GĐ52: compost — dry leaves (gathered near trees) go into the
  // composter with rotten food; finished compost fertilizes plots.
  dry_leaves: { id: 'dry_leaves', name: 'Lá khô', kind: 'misc', weight: 0.05 },
  compost: { id: 'compost', name: 'Phân compost', kind: 'misc', weight: 0.5 },
  seeds_cabbage: { id: 'seeds_cabbage', name: 'Hạt bắp cải', kind: 'seed', weight: 0.05 },
  seeds_carrot: { id: 'seeds_carrot', name: 'Hạt cà rốt', kind: 'seed', weight: 0.05 },
  seeds_potato: { id: 'seeds_potato', name: 'Hạt khoai tây', kind: 'seed', weight: 0.05 },
  seeds_tomato: { id: 'seeds_tomato', name: 'Hạt cà chua', kind: 'seed', weight: 0.05 },
  water: { id: 'water', name: 'Chai nước', kind: 'drink', weight: 1.0, thirst: SURVIVAL.waterRestore },
  // GĐ10: rainwater from the rain barrel is NOT clean — it must be
  // boiled at a stove first (recipe 'boil_rainwater' in food.ts).
  // Drinking it raw gives only a little thirst and food poisoning
  // (Zomboid: dirty water makes you sick). It is still fine for the
  // watering can (plants do not care).
  rainwater: { id: 'rainwater', name: 'Nước mưa (chưa đun)', kind: 'drink', weight: 1.0, thirst: 0 },
  knife: { id: 'knife', name: 'Dao bếp', kind: 'weapon', weight: 0.3, damage: 12, range: 1.4, cooldown: 0.35, durability: 30, knockback: 0.8 },
  hammer: { id: 'hammer', name: 'Búa', kind: 'weapon', weight: 0.9, damage: 18, range: 1.6, cooldown: 0.6, durability: 60, knockback: 1.2 },
  bat: { id: 'bat', name: 'Gậy bóng chày', kind: 'weapon', weight: 1.2, damage: 20, range: 1.8, cooldown: 0.7, durability: 25, knockback: 1.6 },
  katana: { id: 'katana', name: 'Katana', kind: 'weapon', weight: 1.5, damage: SURVIVAL.attackDamage, range: SURVIVAL.attackRange, cooldown: SURVIVAL.attackCooldown, durability: 50, knockback: SURVIVAL.attackKnockback },
  // --- GĐ6: medical — bandage/alcohol are now WOUND treatments, not
  // instant heals (xem y tế 3D trong src/renderer3d/medical3d.ts). A bandage stops bleeding and
  // starts healing the wound; alcohol disinfects it. Painkillers clear
  // pain for ~6 game-hours; antibiotics clear NORMAL wound infection
  // over a 12-hour course (they do NOT cure the Knox infection).
  // Suture needle stitches lacerations/bites. Splint is crafted
  // (plank + cloth, see crafting.ts) and splints a fractured leg.
  bandage: { id: 'bandage', name: 'Băng gạc', kind: 'medical', weight: 0.1 },
  alcohol: { id: 'alcohol', name: 'Bông cồn', kind: 'medical', weight: 0.1 },
  suture: { id: 'suture', name: 'Kim khâu', kind: 'medical', weight: 0.1 },
  painkillers: { id: 'painkillers', name: 'Thuốc giảm đau', kind: 'medical', weight: 0.1 },
  antibiotics: { id: 'antibiotics', name: 'Kháng sinh', kind: 'medical', weight: 0.1 },
  // GĐ63: psychiatric medicines (B42 — 10 doses/bottle, weight 0.2
  // each; see meds.ts). Beta blockers drain panic, sleeping pills
  // induce sleep, antidepressants slowly drain unhappiness.
  betablockers: { id: 'betablockers', name: 'Thuốc chẹn beta', kind: 'medical', weight: 0.2 },
  sleeping_pills: { id: 'sleeping_pills', name: 'Thuốc ngủ', kind: 'medical', weight: 0.2 },
  antidepressants: { id: 'antidepressants', name: 'Thuốc chống trầm cảm', kind: 'medical', weight: 0.2 },
  splint: { id: 'splint', name: 'Nẹp gỗ', kind: 'medical', weight: 0.5 },
  screwdriver: { id: 'screwdriver', name: 'Tua vít', kind: 'tool', weight: 0.2 },
  book: { id: 'book', name: 'Sách', kind: 'misc', weight: 0.5 },
  cloth: { id: 'cloth', name: 'Vải vụn', kind: 'misc', weight: 0.1 },
  // GĐ8: warm clothing (wardrobe loot) + generator fuel + radio gear.
  // Zomboid-plausible: a sweater insulates best, a jacket is a good
  // all-rounder, a raincoat is thin but keeps you dry; a t-shirt is
  // barely warm. A generator is heavy (8 kg) and rare; gasoline is
  // 1 unit per can; a radio needs batteries (1 per 6 game-hours).
  tshirt: { id: 'tshirt', name: 'Áo thun', kind: 'clothing', weight: 0.3, warmth: 0.5, biteDefence: 0.05, scratchDefence: 0.15 },
  jacket: { id: 'jacket', name: 'Áo khoác', kind: 'clothing', weight: 0.8, warmth: 2, biteDefence: 0.3, scratchDefence: 0.5 },
  sweater: { id: 'sweater', name: 'Áo len', kind: 'clothing', weight: 0.6, warmth: 3, biteDefence: 0.25, scratchDefence: 0.45 },
  raincoat: { id: 'raincoat', name: 'Áo mưa', kind: 'clothing', weight: 0.5, warmth: 1, waterproof: 100, biteDefence: 0.15, scratchDefence: 0.3 },
  gasoline: { id: 'gasoline', name: 'Xăng', kind: 'misc', weight: 1.0 },
  battery: { id: 'battery', name: 'Pin', kind: 'misc', weight: 0.1 },
  radio: { id: 'radio', name: 'Radio', kind: 'misc', weight: 0.4 },
  generator: { id: 'generator', name: 'Máy phát điện', kind: 'misc', weight: 8.0 },
  backpack_school: { id: 'backpack_school', name: 'Ba lô học sinh', kind: 'backpack', weight: 0.5, capacity: 14 },
  backpack_hiking: { id: 'backpack_hiking', name: 'Ba lô leo núi', kind: 'backpack', weight: 1.0, capacity: 20 },
  duffel: { id: 'duffel', name: 'Túi du lịch', kind: 'backpack', weight: 1.2, capacity: 25 },
  // --- GĐ4: carpentry + crafting ---
  // Zomboid-plausible: a fire axe hits hard but swings slow and is very
  // durable; a wooden spear has reach but snaps easily; a torch is a
  // weak club that burns out (360 game-minutes = 6 game-hours) and cuts
  // the night darkness while held.
  saw: { id: 'saw', name: 'Cưa', kind: 'tool', weight: 0.7 },
  nails: { id: 'nails', name: 'Đinh', kind: 'misc', weight: 0.1 },
  plank: { id: 'plank', name: 'Ván gỗ', kind: 'misc', weight: 1.0 },
  stick: { id: 'stick', name: 'Cành cây', kind: 'weapon', weight: 0.4, damage: 8, range: 1.4, cooldown: 0.5, durability: 10, knockback: 0.6 },
  sheet: { id: 'sheet', name: 'Ga trải giường', kind: 'misc', weight: 0.5 },
  lighter: { id: 'lighter', name: 'Bật lửa', kind: 'tool', weight: 0.1 },
  // --- GĐ56: smoking — a cigarette pack is a stackable item whose
  // `count` is the cigarettes left (same stack model as ammo): one
  // cigarette weighs 0.01 kg, a full pack of 20 weighs 0.2 kg
  // (Zomboid B42). Smokers smoke it to calm stress (see smoking.ts).
  cigarettes: { id: 'cigarettes', name: 'Gói thuốc lá', kind: 'misc', weight: 0.01, stackable: true },
  // --- GĐ14: fire — matches light campfires / corpses like a lighter
  // (a matchbox is a tool, kept, not consumed); an empty glass bottle
  // + liquor + a rag wick + a lighter make a molotov (see crafting.ts).
  matches: { id: 'matches', name: 'Diêm', kind: 'tool', weight: 0.1 },
  bottle: { id: 'bottle', name: 'Chai thủy tinh', kind: 'misc', weight: 0.3 },
  // GĐ65: the strong spirit is Hà Nội rice wine now (the id stays
  // 'liquor' — the molotov recipe + check_fire assert on the id, not
  // the name). Drinking it is no longer thirst-only: it cuts stress
  // / unhappiness / boredom / panic and raises the drunk meter (see
  // alcohol.ts). Bia hơi + rượu thuốc are the other two 1993 drinks.
  liquor: { id: 'liquor', name: 'Rượu nếp', kind: 'drink', weight: 0.7, thirst: 10 },
  beer: { id: 'beer', name: 'Bia hơi', kind: 'drink', weight: 0.5, thirst: 15 },
  ruou_thuoc: { id: 'ruou_thuoc', name: 'Rượu thuốc', kind: 'drink', weight: 0.7, thirst: 10 },
  molotov: { id: 'molotov', name: 'Bom xăng (Molotov)', kind: 'misc', weight: 0.8 },
  // --- GĐ15: trapping — rope + net are the trap materials (loot in
  // houses / car trunks); raw meat comes out of a caught animal and
  // must be cooked (eating it raw risks food poisoning, see food.ts).
  rope: { id: 'rope', name: 'Dây thừng', kind: 'misc', weight: 0.3 },
  net: { id: 'net', name: 'Lưới', kind: 'misc', weight: 0.4 },
  meat_raw: { id: 'meat_raw', name: 'Thịt sống', kind: 'food', weight: 0.5, hunger: 5, shelfLifeMin: 1440 },
  meat_cooked: { id: 'meat_cooked', name: 'Thịt nướng', kind: 'food', weight: 0.6, hunger: 25, shelfLifeMin: 2 * 1440 },
  // --- GĐ74: rabbit hide — a butchered rabbit gives 1 small hide
  // (B42: "Butcher a rabbit by hand and you still get a small hide.
  // Keep it for rabbit leather"). Sewn into a small pouch (see
  // crafting.ts `sew_rabbit_pouch`); the hide itself is just material.
  rabbit_hide: { id: 'rabbit_hide', name: 'Da thỏ', kind: 'misc', weight: 0.2 },
  // --- GĐ75: deer hide — a butchered deer gives 1 LARGE hide (B42:
  // "a deer hide", the deer's leather). 4x the rabbit hide's weight
  // (a deer hide is big); sewn into a leather coat (see crafting.ts
  // `sew_leather_coat`) — the hide's real use, not a reserve item.
  deer_hide: { id: 'deer_hide', name: 'Da hươu', kind: 'misc', weight: 0.8 },
  // --- GĐ77: sinew + bones from butchering (B42: "You get: Venison,
  // a deer hide, sinew, bones and a head" — no head: the game has no
  // trophy/mount system, same call as the antlers in GĐ75).
  // Sinew is hammered into sinew thread (see crafting.ts
  // `make_sinew_thread` — B42: "Hammer it into sinew thread with
  // Make Sinew Thread in the Tailoring recipes"); bones become a
  // bone knife or bone meal (fertiliser). Neither is lootable — the
  // only source is butchering a rabbit (sinew only) or a deer.
  animal_sinew: { id: 'animal_sinew', name: 'Gân thú', kind: 'misc', weight: 0.1 },
  sinew_thread: { id: 'sinew_thread', name: 'Chỉ gân', kind: 'misc', weight: 0.05 },
  animal_bone: { id: 'animal_bone', name: 'Xương thú', kind: 'misc', weight: 0.3 },
  bone_meal: { id: 'bone_meal', name: 'Bột xương', kind: 'misc', weight: 0.3 },
  // --- GĐ77: bone knife — a carved bone blade (B42: "Bone needles,
  // bone hooks, bone tools and bone armor"). Weaker than a kitchen
  // knife (8 vs 12 dmg, 20 vs 30 durability) but it is a real
  // weapon AND a butcher knife (see BUTCHER_KNIFE_IDS) — the bone
  // loop closes: hunt -> bone knife -> butcher the next animal.
  bone_knife: { id: 'bone_knife', name: 'Dao xương', kind: 'weapon', weight: 0.2, damage: 8, range: 1.4, cooldown: 0.35, durability: 20, knockback: 0.8 },
  axe: { id: 'axe', name: 'Rìu', kind: 'weapon', weight: 1.5, damage: 28, range: 1.7, cooldown: 0.9, durability: 80, knockback: 1.8 },
  spear: { id: 'spear', name: 'Giáo gỗ', kind: 'weapon', weight: 1.0, damage: 18, range: 2.2, cooldown: 0.8, durability: 20, knockback: 1.0 },
  torch: { id: 'torch', name: 'Đuốc', kind: 'weapon', weight: 0.5, damage: 6, range: 1.4, cooldown: 0.5, durability: 100, knockback: 0.5, burnPerMin: 100 / 360, light: 0.25 },
  // --- GĐ11: firearms (Zomboid: M9 pistol / pump shotgun / hunting
  // rifle — powerful, loud, ammo scarce). `range` is the max range
  // (the shot cannot reach past it); `damage` is per shot — per
  // PELLET for the shotgun. Ballistics live in firearms.ts.
  pistol_9mm: { id: 'pistol_9mm', name: 'Súng lục 9mm', kind: 'weapon', weight: 1.0, damage: 35, range: 25, cooldown: 0.35, isGun: true, ammoId: 'ammo_9mm', magSize: 15, reloadTime: 2.0, pellets: 1, spreadDeg: 0, accuracy: 0.55, optimalRange: 8, wearPerShot: 0.4 },
  shotgun_12g: { id: 'shotgun_12g', name: 'Súng săn 12 ly', kind: 'weapon', weight: 3.0, damage: 12, range: 15, cooldown: 0.9, isGun: true, ammoId: 'ammo_shell', magSize: 6, reloadTime: 2.8, pellets: 6, spreadDeg: 12, accuracy: 0.7, optimalRange: 5, wearPerShot: 0.6 },
  rifle_308: { id: 'rifle_308', name: 'Súng trường .308', kind: 'weapon', weight: 3.5, damage: 70, range: 60, cooldown: 1.1, isGun: true, ammoId: 'ammo_308', magSize: 5, reloadTime: 2.8, pellets: 1, spreadDeg: 0, accuracy: 0.8, optimalRange: 20, wearPerShot: 0.3 },
  ammo_9mm: { id: 'ammo_9mm', name: 'Đạn 9mm', kind: 'misc', weight: 0.01, stackable: true },
  ammo_shell: { id: 'ammo_shell', name: 'Đạn 12 ly', kind: 'misc', weight: 0.02, stackable: true },
  ammo_308: { id: 'ammo_308', name: 'Đạn .308', kind: 'misc', weight: 0.02, stackable: true },
  // --- GĐ71: magazine-recipe results (vanilla recipe magazines). ---
  // All of these are crafted, never looted — the magazine is the only
  // way to learn them. Uses: fire_extinguisher 5 uses per canister
  // (ItemInstance.uses — the same multi-use counter the fire
  // extinguisher still uses; the gun cleaning kit is gone, GĐ82).
  spear_fire: { id: 'spear_fire', name: 'Giáo lửa', kind: 'weapon', weight: 1.0, damage: 22, range: 2.3, cooldown: 0.8, durability: 30, knockback: 1.1 },
  poultice: { id: 'poultice', name: 'Thuốc đắp thảo mộc', kind: 'medical', weight: 0.1 },
  fire_extinguisher: { id: 'fire_extinguisher', name: 'Bình chữa cháy', kind: 'misc', weight: 2.0 },
  zip_gun: { id: 'zip_gun', name: 'Súng lục tự chế', kind: 'weapon', weight: 0.8, damage: 20, range: 10, cooldown: 1.5, isGun: true, ammoId: 'ammo_9mm', magSize: 1, reloadTime: 3.0, pellets: 1, spreadDeg: 0, accuracy: 0.4, optimalRange: 4, wearPerShot: 2.0 },
  shotgun_sawed: { id: 'shotgun_sawed', name: 'Súng săn cưa nòng', kind: 'weapon', weight: 2.2, damage: 12, range: 10, cooldown: 1.0, isGun: true, ammoId: 'ammo_shell', magSize: 2, reloadTime: 2.8, pellets: 8, spreadDeg: 20, accuracy: 0.6, optimalRange: 3, wearPerShot: 0.8 },
  knife_steel: { id: 'knife_steel', name: 'Dao thép rèn', kind: 'weapon', weight: 0.5, damage: 18, range: 1.5, cooldown: 0.3, durability: 60, knockback: 0.9 },
  axe_steel: { id: 'axe_steel', name: 'Rìu thép rèn', kind: 'weapon', weight: 1.8, damage: 34, range: 1.8, cooldown: 0.85, durability: 120, knockback: 2.0 },
  sleeping_bag: { id: 'sleeping_bag', name: 'Túi ngủ', kind: 'misc', weight: 1.5 },
  fish_soup: { id: 'fish_soup', name: 'Canh cá chua', kind: 'food', weight: 0.7, hunger: 40, thirst: 10, shelfLifeMin: 2 * 1440 },
  fried_rice: { id: 'fried_rice', name: 'Cơm rang', kind: 'food', weight: 0.5, hunger: 45, shelfLifeMin: 2 * 1440 },
  // --- GĐ9: car parts — engine repair (car_parts), body repair
  // (scrap_metal), flat-tire replacement (spare_tire). Found in car
  // trunks, on shelves / desks / counters, and in garages.
  car_parts: { id: 'car_parts', name: 'Phụ tùng xe', kind: 'misc', weight: 1.5 },
  scrap_metal: { id: 'scrap_metal', name: 'Kim loại phế liệu', kind: 'misc', weight: 1.0 },
  spare_tire: { id: 'spare_tire', name: 'Lốp dự phòng', kind: 'misc', weight: 3.5 },
  // GĐ57: per-part car repair — a car battery (charge = the item's
  // `condition`, see ItemInstance) and brake pads. A looted battery
  // is always fully charged (condition 100); a battery taken OUT of
  // a car keeps that car's charge as its condition.
  car_battery: { id: 'car_battery', name: 'Ắc-quy xe', kind: 'misc', weight: 10 },
  brake_pads: { id: 'brake_pads', name: 'Má phanh', kind: 'misc', weight: 0.5 },
  // GĐ73: a spare car window pane (3 kg — B42 wiki Front Window).
  // It is NOT container loot: the only way to get one is to strip it
  // off a wrecked / dead / beaten-up car with a screwdriver (see
  // windowrepair.ts) — that donor loop is the point of the pane.
  car_window: { id: 'car_window', name: 'Kính xe', kind: 'misc', weight: 3 },
  // --- GĐ14: metalworking — welding kit + forged weapons (Zomboid:
  // a propane tank feeds the blow torch; sheet metal is the raw
  // material for plates, body welds and forged weapons. A steel pipe
  // hits harder and lasts far longer than a baseball bat; a forged
  // metal spear out-reaches and out-damages the wooden one.)
  metal_sheet: { id: 'metal_sheet', name: 'Tấm kim loại', kind: 'misc', weight: 1.0 },
  gas_canister: { id: 'gas_canister', name: 'Bình gas', kind: 'misc', weight: 2.0 },
  welding_torch: { id: 'welding_torch', name: 'Mỏ hàn', kind: 'tool', weight: 1.0 },
  pipe: { id: 'pipe', name: 'Ống tuýp', kind: 'weapon', weight: 1.3, damage: 22, range: 1.7, cooldown: 0.7, durability: 40, knockback: 1.4 },
  metal_spear: { id: 'metal_spear', name: 'Giáo kim loại', kind: 'weapon', weight: 1.4, damage: 24, range: 2.4, cooldown: 0.85, durability: 35, knockback: 1.2 },
  // --- GĐ13: a car key looted from a corpse (Zomboid: the dead
  // often carry the key to the car they drove). The key's car is
  // stored on the instance (carIdx) — see rollCorpseLoot.
  car_key: { id: 'car_key', name: 'Chìa khóa xe', kind: 'misc', weight: 0.05 },
  // --- GĐ14: electrical (Zomboid: wire / bulbs / radio parts are the
  // raw materials of the Electrical skill — found on shelves, desks,
  // counters and in car trunks. A flashlight is a brighter, tighter
  // light than a torch (0.4 vs 0.25) with the same 6-game-hour charge;
  // a motion sensor is placed on a door and chirps when a zombie
  // comes within 10m of it.)
  wire: { id: 'wire', name: 'Dây điện', kind: 'misc', weight: 0.2 },
  bulb: { id: 'bulb', name: 'Bóng đèn', kind: 'misc', weight: 0.1 },
  radio_parts: { id: 'radio_parts', name: 'Linh kiện radio', kind: 'misc', weight: 0.3 },
  flashlight: { id: 'flashlight', name: 'Đèn pin', kind: 'weapon', weight: 0.4, damage: 4, range: 1.2, cooldown: 0.5, durability: 100, knockback: 0.5, burnPerMin: 100 / 360, light: 0.4 },
  motion_sensor: { id: 'motion_sensor', name: 'Cảm biến chuyển động', kind: 'misc', weight: 0.5 },
  // --- GĐ14: tailoring — a needle (tool, kept), thread (consumed by
  // mending / lining / sewing), ripped fabric (torn into thread +
  // cloth) and the sewn cloth bag (+8 kg — less than a school bag's
  // +14, it is a sewn bag, not a manufactured backpack).
  needle: { id: 'needle', name: 'Kim may', kind: 'tool', weight: 0.05 },
  thread: { id: 'thread', name: 'Chỉ may', kind: 'misc', weight: 0.05 },
  ripped_fabric: { id: 'ripped_fabric', name: 'Vải rách', kind: 'misc', weight: 0.2 },
  bag_cloth: { id: 'bag_cloth', name: 'Túi vải', kind: 'backpack', weight: 0.4, capacity: 8 },
  // --- GĐ74: rabbit-hide pouch — 1 hide + 1 thread, Tailoring 1
  // (see crafting.ts). +4 kg: half a cloth bag, a rabbit hide is
  // small — but it is the only bag a hunter can sew from the field.
  bag_hide: { id: 'bag_hide', name: 'Túi da thỏ', kind: 'backpack', weight: 0.3, capacity: 4 },
  // --- GĐ75: leather coat — sewn from 1 deer hide (see crafting.ts
  // `sew_leather_coat`). Warmth 4: warmer than a sweater (3) and a
  // jacket (2) — the warmest outer layer in the game, and the
  // reason to hunt deer instead of just rabbits. Worn like any
  // outer layer (wornOuter slot); no waterproofing — leather is
  // not rain gear.
  coat_leather: { id: 'coat_leather', name: 'Áo khoác da', kind: 'clothing', weight: 1.0, warmth: 4, biteDefence: 0.6, scratchDefence: 0.8 },
  // --- GĐ17: windows & multi-story escape ---
  sheet_rope: { id: 'sheet_rope', name: 'Dây vải thoát hiểm', kind: 'tool', weight: 0.6 },
  // --- GĐ19: Hanoi 1993 cultural survival items ---
  ao_mua: { id: 'ao_mua', name: 'Áo mưa cánh dơi', kind: 'clothing', weight: 0.4, waterproof: 80, warmth: 0.2, biteDefence: 0.1, scratchDefence: 0.2 },
  cao_sao_vang: { id: 'cao_sao_vang', name: 'Cao Sao Vàng', kind: 'medical', weight: 0.05, heal: 6 },
  phich_rang_dong: { id: 'phich_rang_dong', name: 'Phích nước Rạng Đông', kind: 'drink', weight: 1.2, thirst: 50 },
  mi_miliket: { id: 'mi_miliket', name: 'Mì tôm Miliket', kind: 'food', weight: 0.15, hunger: 22 },
  // --- GĐ20: paper map annotations & annotated safehouse maps ---
  pen: { id: 'pen', name: 'Bút chì', kind: 'tool', weight: 0.05 },
  eraser: { id: 'eraser', name: 'Cục tẩy', kind: 'tool', weight: 0.05 },
  annotated_map: { id: 'annotated_map', name: 'Bản đồ ghi chú', kind: 'misc', weight: 0.1 },
  // --- GĐ38–GĐ39: Monsoon rubber raft & Bach Mai Knox suppressant serum ---
  rubber_boat: { id: 'rubber_boat', name: 'Xuồng cao su', kind: 'misc', weight: 2.2 },
  knox_serum: { id: 'knox_serum', name: 'Huyết thanh Knox', kind: 'medical', weight: 0.3, heal: 30 },
};

// --- GĐ13: skill books (Zomboid: 5 volumes per learnable skill) -------
// The item data lives here (the catalogue) so the defs can be built
// without an import cycle — skills.ts -> vehicles.ts -> items.ts, so
// items.ts cannot import the book mechanics from books.ts at runtime
// (books.ts imports SKILL_NAME from skills.ts). The mechanics live in
// src/books.ts; the names/ids below are the single source of truth
// for the item side (the check asserts they agree with books.ts).
// Skills with books: the 11 learnable ones. Zomboid has no books for
// Strength / Fitness / Sprinting / Sneaking / Lightfooted. GĐ15 adds
// the 3 GĐ14 skills (Electrical / Metalworking / Tailoring) — the
// GĐ14 agents explicitly left their 5 volumes for this workstream.
/** Skills that have books (Zomboid: the learnable ones). */
export const BOOK_SKILLS: SkillId[] = [
  'carpentry',
  'cooking',
  'firstAid',
  'farming',
  'fishing',
  'mechanics',
  'aiming',
  'reloading',
  'electrical', // GĐ15
  'metalworking', // GĐ15
  'tailoring', // GĐ15
];

/** Vietnamese volume names (Zomboid: Beginner / Intermediate / Advanced / Expert / Master). */
export const BOOK_VOLUME_NAMES = ['Sơ cấp', 'Trung cấp', 'Cao cấp', 'Chuyên gia', 'Bậc thầy'] as const;

/** Item def id for one book: `book_<skill>_<volume>`. */
export function bookDefId(skill: SkillId, volume: number): string {
  return `book_${skill}_${volume}`;
}

/** Vietnamese skill names for the book titles (must match SKILL_NAME in skills.ts). */
const BOOK_SKILL_VN: Record<SkillId, string> = {
  strength: 'Sức mạnh',
  fitness: 'Thể lực',
  sprinting: 'Chạy nhanh',
  sneaking: 'Lén lút',
  carpentry: 'Nghề mộc',
  cooking: 'Nấu ăn',
  firstAid: 'Sơ cứu',
  farming: 'Nông nghiệp',
  fishing: 'Câu cá',
  lightfooted: 'Bước nhẹ',
  mechanics: 'Cơ khí',
  aiming: 'Ngắm bắn',
  reloading: 'Nạp đạn',
  electrical: 'Điện', // GĐ15: now has books (added to BOOK_SKILLS)
  metalworking: 'Kim khí', // GĐ15: now has books (added to BOOK_SKILLS)
  tailoring: 'May vá',
  trapping: 'Bẫy thú', // GĐ15 (no books for it — see BOOK_SKILLS)
};

for (const skill of BOOK_SKILLS) {
  for (let v = 1; v <= 5; v++) {
    ITEM_DEFS[bookDefId(skill, v)] = {
      id: bookDefId(skill, v),
      // Skill names are duplicated here (not imported from skills.ts)
      // to keep this module cycle-free — see the note above. The
      // check asserts every generated name matches SKILL_NAME.
      // Title shows the level range (2v-1 .. 2v, mirroring
      // bookVolumeRange in books.ts — the check cross-verifies the
      // two) instead of the volume name: the range is what the
      // player needs, and the volume-name form ("Sách Nông nghiệp
      // — Chuyên gia", 30 chars) overflowed the 330px inventory
      // label column.
      name: `Sách ${BOOK_SKILL_VN[skill]} ${2 * v - 1}–${2 * v}`,
      kind: 'book',
      weight: 0.4,
      bookSkill: skill,
      bookVolume: v,
    };
  }
}

// --- GĐ45: VHS skill tapes (Zomboid: one tape per learnable skill) -----
// Same 11 learnable skills as books (see books.ts for why the other
// 5 have none). Titles are short show names so the longest label
// ("Băng VHS: Dạy nấu ăn  0.3kg  (Đã xem 100%)", 41 chars) still
// fits the 330px inventory column (7.5px/char — see check_vhs).
/** Show names for the tapes (the title is `Băng VHS: <show>`). */
export const VHS_TITLES: Partial<Record<SkillId, string>> = {
  carpentry: 'Nghề mộc',
  cooking: 'Dạy nấu ăn',
  firstAid: 'Sơ cứu',
  farming: 'Trồng rau',
  fishing: 'Câu cá',
  mechanics: 'Sửa xe máy',
  aiming: 'Bắn súng',
  reloading: 'Nạp đạn',
  electrical: 'Điện',
  metalworking: 'Hàn xì',
  tailoring: 'May vá',
};

/** Skills that have VHS tapes (Zomboid: the learnable ones). */
export const VHS_SKILLS: SkillId[] = [...BOOK_SKILLS];

/** Item def id for one tape: `vhs_<skill>`. */
export function vhsDefId(skill: SkillId): string {
  return `vhs_${skill}`;
}

for (const skill of VHS_SKILLS) {
  ITEM_DEFS[vhsDefId(skill)] = {
    id: vhsDefId(skill),
    name: `Băng VHS: ${VHS_TITLES[skill]}`,
    kind: 'vhs',
    weight: 0.3,
    vhsSkill: skill,
  };
}

// --- GĐ62: newspapers, skill magazines & alarm clocks ---------------------
// Newspaper: one generic def (Zomboid's "Newspaper") — a used paper,
// read once for a little boredom relief (see press.ts). Alarm clock:
// Zomboid item data — weighs 1.0, sits on bedside tables (shelves /
// desks here). Magazines: one per learnable skill, like VHS tapes.
export const NEWSPAPER_DEF_ID = 'newspaper';
export const ALARM_CLOCK_DEF_ID = 'alarm_clock';

/** Magazine titles (Hanoi 1993 — short, like the VHS show names). */
export const MAGAZINE_TITLES: Partial<Record<SkillId, string>> = {
  carpentry: 'Nghề mộc',
  cooking: 'Nấu ăn ngon',
  firstAid: 'Sức khỏe',
  farming: 'Nhà nông',
  fishing: 'Câu cá',
  mechanics: 'Xe máy',
  aiming: 'Bắn súng',
  reloading: 'Vũ khí',
  electrical: 'Điện tử',
  metalworking: 'Cơ khí',
  tailoring: 'May mặc',
};

/** Skills that have magazines (Zomboid: the learnable ones). */
export const MAGAZINE_SKILLS: SkillId[] = [...BOOK_SKILLS];

/** Item def id for one magazine: `magazine_<skill>`. */
export function magazineDefId(skill: SkillId): string {
  return `magazine_${skill}`;
}

ITEM_DEFS[NEWSPAPER_DEF_ID] = {
  id: NEWSPAPER_DEF_ID,
  name: 'Báo cũ',
  kind: 'newspaper',
  weight: 0.2,
};
ITEM_DEFS[ALARM_CLOCK_DEF_ID] = {
  id: ALARM_CLOCK_DEF_ID,
  name: 'Đồng hồ báo thức',
  kind: 'misc',
  weight: 1.0, // Zomboid: an alarm clock weighs 1.0
};
for (const skill of MAGAZINE_SKILLS) {
  ITEM_DEFS[magazineDefId(skill)] = {
    id: magazineDefId(skill),
    name: `Tạp chí ${MAGAZINE_TITLES[skill]}`,
    kind: 'magazine',
    weight: 0.3,
    magazineSkill: skill,
  };
}

/**
 * GĐ82: item defs REMOVED from the game (vanilla rework — the gun
 * cleaning kit was a mod mechanic; vanilla repairs guns with a donor
 * gun, see gunrepair.ts). The def no longer exists in ITEM_DEFS, so
 * an old save still carrying one must be MIGRATED, not rejected:
 * validateSave (save.ts) accepts these ids, and deserializeInventory
 * + migrateRemovedItems drop them from every item array on load
 * (inventory, ground, containers, car trunks, corpses, built loot,
 * pickups). The kit is deleted outright — no replacement item: it
 * was a mod item with no vanilla equivalent, and converting it into
 * ripped fabric would invent value the player never earned.
 */
export const REMOVED_ITEM_IDS: readonly string[] = ['gun_cleaning_kit'];

/** True when a def id belongs to an item removed from the game. */
export function isRemovedItemId(defId: string): boolean {
  return (REMOVED_ITEM_IDS as readonly string[]).includes(defId);
}

export interface ItemInstance {
  defId: string;
  /** weapon condition 0-100; 100 for everything else — except a car
   * battery (GĐ57), whose `condition` IS its charge % (a looted one
   * is 100; one taken out of a car keeps that car's charge). */
  condition: number;
  /** GĐ5: clock minute (absolute in-game minutes) this item was
   * created (looted / cooked / harvested / caught). Freshness is
   * derived from it; undefined = legacy item, treated as fresh. */
  bornMin?: number;
  /** GĐ5: water units currently in a watering can (0..waterCap) */
  water?: number;
  /** GĐ8: game-minutes this item spent in a POWERED fridge (food ages
   * 4x slower while cold — see freshnessOf in food.ts) */
  fridgeMin?: number;
  /** GĐ11: rounds currently in a gun's magazine (guns only) */
  ammo?: number;
  /** GĐ11: the gun is jammed — it cannot fire until cleared (R) */
  jammed?: boolean;
  /** GĐ11: stack size for stackable items (ammo): how many rounds
   * this one instance holds. Undefined = 1 (every non-ammo item). */
  count?: number;
  /** GĐ71: remaining uses of a multi-use item (fire extinguisher,
   * 5 sprays per canister — the gun cleaning kit that used to share
   * this field was removed in GĐ82). Undefined = a fresh item. The
   * field rides on the instance, so save/load carries it for free
   * (serializeInventory spreads instances wholesale). */
  uses?: number;
  /** GĐ82: successful donor repairs done on this gun (donor-gun
   * repair, vanilla B42 — see gunrepair.ts). Undefined = never
   * repaired (old saves load as 0). The 1st repair restores 50% of
   * the missing condition, the 2nd 20%, later ones 10%. */
  repairs?: number;
  /** GĐ13: a car key looted from a corpse — the index into the
   * scene's cars array of the car this key unlocks (undefined =
   * not a car key). The key stays on the key ring: it is never
   * consumed, it just sets that car's hasKey when you get in. */
  carIdx?: number;
  /** GĐ14: this garment has been lined (Tailoring 3, +1 warmth).
   * Undefined = never lined (old saves load as unlined). */
  lined?: boolean;
}

export function makeItem(defId: string, bornMin?: number, count = 1): ItemInstance {
  const def = ITEM_DEFS[defId];
  return {
    defId,
    condition: 100,
    bornMin,
    water: def?.waterCap ? 0 : undefined,
    fridgeMin: 0,
    // GĐ11: a fresh gun starts with an empty magazine, unjammed
    ammo: def?.isGun ? 0 : undefined,
    jammed: def?.isGun ? false : undefined,
    count: count > 1 ? count : undefined,
  };
}

export function itemDef(inst: ItemInstance): ItemDef {
  return ITEM_DEFS[inst.defId];
}

/** GĐ14: warmth added by lining a garment (must match
 * TAILORING.lineWarmth in tailoring.ts — the check asserts they agree). */
export const LINED_WARMTH_BONUS = 1;

/**
 * GĐ14: effective warmth of one garment. A torn garment insulates
 * less — warmth scales with condition (a garment at 50% condition
 * gives half its warmth); lining adds +1 on top. A pristine
 * garment (condition 100, the state of every old save) gives its
 * full listed warmth.
 */
export function effectiveWarmth(def: ItemDef, inst: ItemInstance): number {
  const base = (def.warmth ?? 0) + (inst.lined ? LINED_WARMTH_BONUS : 0);
  if (base <= 0) return 0;
  return (base * Math.max(0, Math.min(100, inst.condition))) / 100;
}

/**
 * GĐ66: effective water resistance (0..100 %) of a worn garment.
 * Like warmth, a torn layer leaks more — scaled by condition
 * (a raincoat at 50% condition only resists 50% of the rain).
 * Lining does not affect waterproofing (it only adds warmth).
 */
export function effectiveWaterResist(def: ItemDef, inst: ItemInstance): number {
  const base = def.waterproof ?? 0;
  if (base <= 0) return 0;
  return (base * Math.max(0, Math.min(100, inst.condition))) / 100;
}
export function wearPerHit(def: ItemDef): number {
  return def.durability ? 100 / def.durability : 0;
}

export function isBroken(inst: ItemInstance): boolean {
  const def = itemDef(inst);
  return def.kind === 'weapon' && inst.condition <= 0;
}

/** Bare-hands attack (Zomboid punch: weak, short reach). */
export const BARE_HANDS: { damage: number; range: number; cooldown: number; knockback: number } = {
  damage: 5,
  range: 1.2,
  cooldown: 0.6,
  knockback: 0.5,
};

// --- inventory -------------------------------------------------------------
export class Inventory {
  items: ItemInstance[] = [];
  baseCapacity = 12; // kg, Zomboid default
  /** the worn backpack (must also be an entry of `items`) */
  wornBackpack: ItemInstance | null = null;
  /** GĐ8: the worn outer layer (jacket / sweater / raincoat) — also an
   * entry of `items`. Only one outer layer can be worn at a time. */
  wornOuter: ItemInstance | null = null;

  /** Total warmth: 0.5 for the clothes you start in + the worn outer layer.
   * GĐ14: a torn outer layer gives less warmth, a lined one more
   * (see effectiveWarmth). */
  warmth(): number {
    const outer = this.wornOuter ? effectiveWarmth(itemDef(this.wornOuter), this.wornOuter) : 0;
    return 0.5 + outer;
  }

  /** GĐ66: effective water resistance (0..100 %) of the worn outer
   * layer — raincoat 100, áo mưa cánh dơi 80, everything else 0
   * (torn layers leak more, see effectiveWaterResist). */
  waterResist(): number {
    return this.wornOuter ? effectiveWaterResist(itemDef(this.wornOuter), this.wornOuter) : 0;
  }

  /** Is the worn outer layer fully waterproof (raincoat at full condition)?
   * Kept for the old binary call sites — the graded value is waterResist(). */
  waterproof(): boolean {
    return this.waterResist() >= 100;
  }

  /** Wear a clothing item as the outer layer (must be in the inventory). */
  equipOuter(inst: ItemInstance | null): void {
    if (inst && itemDef(inst).kind === 'clothing' && this.items.includes(inst)) {
      this.wornOuter = inst;
    } else if (!inst) {
      this.wornOuter = null;
    }
  }

  get capacity(): number {
    const extra = this.wornBackpack ? (itemDef(this.wornBackpack).capacity ?? 0) : 0;
    return this.baseCapacity + extra;
  }

  get weight(): number {
    let w = 0;
    // GĐ11: a stack counts as count x its unit weight (ammo stacks)
    for (const it of this.items) w += itemDef(it).weight * (it.count ?? 1);
    // round to 2 decimals: sums of 0.1-0.3 kg weights drift by ~1e-15,
    // which would flip the 50%/75%/90% encumbrance bands at exact bounds
    return Math.round(w * 100) / 100;
  }

  /** 0..1+ fraction of capacity used */
  get loadFrac(): number {
    return this.weight / this.capacity;
  }

  /** Zomboid encumbrance: heavier load = slower walk. */
  speedMult(): number {
    const f = this.loadFrac;
    if (f >= 0.75) return 0.9;
    if (f >= 0.5) return 0.95;
    return 1;
  }

  /** Cannot run (Shift) when carrying >= 90% of capacity. */
  canRun(): boolean {
    return this.loadFrac < 0.9;
  }

  canAdd(def: ItemDef, count = 1): boolean {
    // GĐ11: a stack's weight is count x unit weight
    return this.weight + def.weight * count <= this.capacity + 1e-9;
  }

  /** Add an item; false = would exceed capacity (item NOT added). */
  add(inst: ItemInstance): boolean {
    if (!this.canAdd(itemDef(inst), inst.count ?? 1)) return false;
    this.items.push(inst);
    return true;
  }

  /** How many more units of a definition fit by weight (0 if none).
   * GĐ9: siphoning / pump-filling gasoline is capped by this. */
  roomForDef(defId: string): number {
    const def = ITEM_DEFS[defId];
    if (!def || def.weight <= 0) return 0;
    return Math.max(0, Math.floor((this.capacity - this.weight + 1e-9) / def.weight));
  }

  removeAt(index: number): ItemInstance | null {
    if (index < 0 || index >= this.items.length) return null;
    const [it] = this.items.splice(index, 1);
    if (this.wornBackpack === it) this.wornBackpack = null;
    if (this.wornOuter === it) this.wornOuter = null;
    return it;
  }

  removeItem(inst: ItemInstance): boolean {
    const i = this.items.indexOf(inst);
    if (i < 0) return false;
    this.removeAt(i);
    return true;
  }

  /** First item of a kind (for the 1/2 quick-use keys). */
  firstOf(kind: ItemKind): ItemInstance | null {
    for (const it of this.items) if (itemDef(it).kind === kind) return it;
    return null;
  }

  countOf(kind: ItemKind): number {
    let n = 0;
    for (const it of this.items) if (itemDef(it).kind === kind) n++;
    return n;
  }

  /** Wearing a backpack only counts if it is actually in the inventory. */
  equipBackpack(inst: ItemInstance | null): void {
    if (inst && itemDef(inst).kind === 'backpack' && this.items.includes(inst)) {
      this.wornBackpack = inst;
    } else if (!inst) {
      this.wornBackpack = null;
    }
  }
}

// --- loot tables -----------------------------------------------------------
export type ContainerType = 'fridge' | 'cupboard' | 'wardrobe' | 'shelf' | 'counter' | 'desk' | 'trunk';

export const CONTAINER_NAME: Record<ContainerType, string> = {
  fridge: 'Tủ lạnh',
  cupboard: 'Tủ bếp',
  wardrobe: 'Tủ quần áo',
  shelf: 'Kệ',
  counter: 'Quầy',
  desk: 'Bàn làm việc',
  trunk: 'Cốp xe',
};

interface LootEntry {
  id: string;
  /** relative weight */
  w: number;
  min: number;
  max: number;
}

export interface LootTable {
  countMin: number;
  countMax: number;
  /** chance the container is completely empty (Zomboid: many are) */
  emptyChance: number;
  entries: LootEntry[];
}

export const LOOT_TABLES: Record<ContainerType, LootTable> = {
  fridge: {
    countMin: 2,
    countMax: 4,
    emptyChance: 0.05,
    entries: [
      { id: 'canned_food', w: 5, min: 1, max: 2 },
      { id: 'water', w: 5, min: 1, max: 2 },
      { id: 'chips', w: 2, min: 1, max: 1 },
      { id: 'bread', w: 2, min: 1, max: 1 },
      { id: 'apple', w: 2, min: 1, max: 2 },
      // GĐ14: liquor + empty bottles in the fridge
      { id: 'liquor', w: 2, min: 1, max: 1 },
      // GĐ65: bia hơi ướp lạnh trong tủ lạnh (quán bia hơi Hà Nội
      // 1993 bán bia hơi ướp lạnh — nhà dân cũng hay để bia trong
      // tủ lạnh)
      { id: 'beer', w: 2, min: 1, max: 1 },
      { id: 'bottle', w: 1, min: 1, max: 1 },
      // GĐ5: fresh produce in the fridge
      { id: 'vegetables', w: 2, min: 1, max: 2 },
      { id: 'berries', w: 1, min: 1, max: 1 },
      { id: 'tomato', w: 1, min: 1, max: 2 },
    ],
  },
  cupboard: {
    countMin: 1,
    countMax: 3,
    emptyChance: 0.1,
    entries: [
      { id: 'canned_food', w: 4, min: 1, max: 2 },
      { id: 'chips', w: 3, min: 1, max: 1 },
      { id: 'water', w: 2, min: 1, max: 1 },
      { id: 'knife', w: 2, min: 1, max: 1 },
      { id: 'bread', w: 2, min: 1, max: 1 },
      { id: 'lighter', w: 1, min: 1, max: 1 },
      // GĐ14: matches + bottles + liquor in the kitchen cupboard
      { id: 'matches', w: 1, min: 1, max: 1 },
      { id: 'bottle', w: 1, min: 1, max: 1 },
      { id: 'liquor', w: 1, min: 1, max: 1 },
      // GĐ65: bia hơi + rượu thuốc trong tủ bếp (rượu thuốc nhà nào
      // cũng hay ngâm một bình — hiếm hơn rượu nếp một chút)
      { id: 'beer', w: 1, min: 1, max: 1 },
      { id: 'ruou_thuoc', w: 0.5, min: 1, max: 1 },
      { id: 'nails', w: 1, min: 2, max: 4 },
      // GĐ5: dry goods + seed packets in the kitchen cupboard
      // GĐ6: first-aid supplies in the cupboard
      { id: 'bandage', w: 1, min: 1, max: 1 },
      { id: 'alcohol', w: 1, min: 1, max: 1 },
      { id: 'painkillers', w: 0.5, min: 1, max: 1 },
      { id: 'antibiotics', w: 0.5, min: 1, max: 1 },
      // GĐ63: psychiatric medicines in the kitchen cupboard (rarer
      // than painkillers — medicine cabinets are their real home)
      { id: 'betablockers', w: 0.5, min: 1, max: 1 },
      { id: 'sleeping_pills', w: 0.5, min: 1, max: 1 },
      { id: 'antidepressants', w: 0.5, min: 1, max: 1 },
      { id: 'rice', w: 3, min: 1, max: 2 },
      { id: 'canned_beans', w: 2, min: 1, max: 1 },
      { id: 'vegetables', w: 1, min: 1, max: 1 },
      { id: 'seeds_cabbage', w: 0.5, min: 1, max: 1 },
      { id: 'seeds_carrot', w: 0.5, min: 1, max: 1 },
      { id: 'seeds_potato', w: 0.5, min: 1, max: 1 },
      { id: 'seeds_tomato', w: 0.5, min: 1, max: 1 },
      // GĐ19: Hanoi 1993 kitchen staples
      { id: 'mi_miliket', w: 2.0, min: 1, max: 2 },
      { id: 'phich_rang_dong', w: 0.6, min: 1, max: 1 },
    ],
  },
  wardrobe: {
    countMin: 1,
    countMax: 3,
    emptyChance: 0.15,
    entries: [
      { id: 'cloth', w: 5, min: 1, max: 3 },
      { id: 'tshirt', w: 3, min: 1, max: 1 },
      { id: 'sheet', w: 3, min: 1, max: 2 },
      { id: 'backpack_school', w: 1, min: 1, max: 1 },
      { id: 'backpack_hiking', w: 0.4, min: 1, max: 1 },
      { id: 'duffel', w: 0.2, min: 1, max: 1 },
      // GĐ8: warm clothing in the wardrobe
      { id: 'jacket', w: 2, min: 1, max: 1 },
      { id: 'sweater', w: 1.5, min: 1, max: 1 },
      { id: 'raincoat', w: 1, min: 1, max: 1 },
      { id: 'ao_mua', w: 1.2, min: 1, max: 1 },
      // GĐ14: sewing supplies in the wardrobe (Zomboid: bedrooms keep
      // sewing kits) — needle, thread and ripped fabric for tailoring
      { id: 'needle', w: 1.5, min: 1, max: 1 },
      { id: 'thread', w: 2, min: 1, max: 2 },
      { id: 'ripped_fabric', w: 2.5, min: 1, max: 2 },
      // GĐ11: a rare pistol / a few rounds hidden in a wardrobe
      // (Zomboid: guns are rare in houses — ~1-2% per wardrobe)
      { id: 'pistol_9mm', w: 0.2, min: 1, max: 1 },
      { id: 'ammo_9mm', w: 0.5, min: 4, max: 8 },
    ],
  },
  shelf: {
    countMin: 1,
    countMax: 3,
    emptyChance: 0.1,
    entries: [
      { id: 'book', w: 4, min: 1, max: 2 },
      { id: 'hammer', w: 1, min: 1, max: 1 },
      { id: 'screwdriver', w: 2, min: 1, max: 1 },
      { id: 'bandage', w: 2, min: 1, max: 2 },
      { id: 'alcohol', w: 2, min: 1, max: 1 },
      // GĐ6: first-aid supplies on the shelf
      { id: 'suture', w: 1.5, min: 1, max: 1 },
      { id: 'painkillers', w: 1.5, min: 1, max: 1 },
      { id: 'antibiotics', w: 1.5, min: 1, max: 1 },
      // GĐ63: psychiatric medicines on the shelf (same weight as the
      // other first-aid supplies here)
      { id: 'betablockers', w: 1.5, min: 1, max: 1 },
      { id: 'sleeping_pills', w: 1.5, min: 1, max: 1 },
      { id: 'antidepressants', w: 1.5, min: 1, max: 1 },
      { id: 'chips', w: 2, min: 1, max: 1 },
      { id: 'saw', w: 1, min: 1, max: 1 },
      { id: 'nails', w: 3, min: 2, max: 6 },
      { id: 'plank', w: 1, min: 1, max: 2 },
      // GĐ10: the baseball bat was defined but in NO loot table
      // (dead content) — a shelf is where a house keeps one
      { id: 'bat', w: 1, min: 1, max: 1 },
      { id: 'stick', w: 2, min: 1, max: 2 },
      { id: 'lighter', w: 1, min: 1, max: 1 },
      // GĐ56: cigarettes on the shelf (Zomboid: desks, counters,
      // shelves, car gloveboxes) — a found pack holds 5-20 smokes
      { id: 'cigarettes', w: 1.5, min: 5, max: 20 },
      // GĐ14: matches + bottles + liquor on the shelf
      { id: 'matches', w: 1, min: 1, max: 1 },
      { id: 'bottle', w: 1, min: 1, max: 1 },
      { id: 'liquor', w: 0.5, min: 1, max: 1 },
      // GĐ65: bia hơi + rượu thuốc trên kệ (hiếm hơn trong tủ bếp)
      { id: 'beer', w: 0.5, min: 1, max: 1 },
      { id: 'ruou_thuoc', w: 0.5, min: 1, max: 1 },
      { id: 'axe', w: 0.5, min: 1, max: 1 },
      // GĐ11: a box of rounds on a shelf (rare)
      { id: 'ammo_9mm', w: 0.3, min: 4, max: 8 },
      { id: 'ammo_shell', w: 0.2, min: 2, max: 4 },
      // GĐ5: garden + fishing gear on the shelf
      { id: 'seeds_cabbage', w: 1, min: 1, max: 1 },
      { id: 'seeds_carrot', w: 1, min: 1, max: 1 },
      { id: 'seeds_potato', w: 1, min: 1, max: 1 },
      { id: 'seeds_tomato', w: 1, min: 1, max: 1 },
      { id: 'hoe', w: 0.5, min: 1, max: 1 },
      { id: 'fishing_rod', w: 0.5, min: 1, max: 1 },
      { id: 'trowel', w: 1, min: 1, max: 1 },
      { id: 'watering_can', w: 1, min: 1, max: 1 },
      { id: 'worm', w: 1, min: 1, max: 2 },
      // GĐ8: generator fuel + radio gear on the shelf (generator: very rare)
      { id: 'gasoline', w: 0.5, min: 1, max: 1 },
      { id: 'battery', w: 1.5, min: 1, max: 2 },
      { id: 'radio', w: 1, min: 1, max: 1 },
      { id: 'generator', w: 0.2, min: 1, max: 1 },
      // GĐ9: car parts on the shelf
      { id: 'car_parts', w: 1, min: 1, max: 1 },
      { id: 'scrap_metal', w: 2, min: 1, max: 2 },
      { id: 'spare_tire', w: 0.3, min: 1, max: 1 },
      // GĐ57: per-part repair — a spare battery / brake pads on the shelf
      { id: 'car_battery', w: 0.5, min: 1, max: 1 },
      { id: 'brake_pads', w: 0.5, min: 1, max: 1 },
      // GĐ14: electrical parts on the shelf (wire / bulb / radio parts)
      { id: 'wire', w: 2, min: 1, max: 2 },
      { id: 'bulb', w: 1.5, min: 1, max: 2 },
      { id: 'radio_parts', w: 1, min: 1, max: 1 },
      // GĐ14: welding kit on the shelf (a house garage keeps tools)
      { id: 'metal_sheet', w: 1, min: 1, max: 2 },
      { id: 'gas_canister', w: 0.5, min: 1, max: 1 },
      { id: 'welding_torch', w: 0.3, min: 1, max: 1 },
      // GĐ14: sewing supplies on the shelf
      { id: 'needle', w: 1, min: 1, max: 1 },
      { id: 'thread', w: 1.5, min: 1, max: 2 },
      { id: 'ripped_fabric', w: 1, min: 1, max: 1 },
      // GĐ15: rope + net on the shelf (trap materials)
      { id: 'rope', w: 1.5, min: 1, max: 2 },
      { id: 'net', w: 0.8, min: 1, max: 1 },
      // GĐ20: stationery + annotated survivor maps on house shelves
      { id: 'pen', w: 1.2, min: 1, max: 1 },
      { id: 'eraser', w: 0.8, min: 1, max: 1 },
      { id: 'annotated_map', w: 0.35, min: 1, max: 1 },
    ],
  },
  counter: {
    countMin: 1,
    countMax: 3,
    emptyChance: 0.15,
    entries: [
      { id: 'chips', w: 3, min: 1, max: 2 },
      { id: 'water', w: 2, min: 1, max: 1 },
      { id: 'canned_food', w: 2, min: 1, max: 1 },
      { id: 'screwdriver', w: 1, min: 1, max: 1 },
      { id: 'bandage', w: 1, min: 1, max: 1 },
      // GĐ6: first-aid supplies on the counter
      { id: 'suture', w: 1, min: 1, max: 1 },
      { id: 'painkillers', w: 1, min: 1, max: 1 },
      { id: 'antibiotics', w: 1, min: 1, max: 1 },
      // GĐ63: psychiatric medicines on the counter
      { id: 'betablockers', w: 1, min: 1, max: 1 },
      { id: 'sleeping_pills', w: 1, min: 1, max: 1 },
      { id: 'antidepressants', w: 1, min: 1, max: 1 },
      { id: 'stick', w: 1, min: 1, max: 1 },
      { id: 'lighter', w: 1, min: 1, max: 1 },
      // GĐ56: cigarettes on the counter (shop counters are a classic
      // tobacco spot in Zomboid) — a found pack holds 5-20 smokes
      { id: 'cigarettes', w: 1.5, min: 5, max: 20 },
      // GĐ14: matches + bottles + liquor on the counter
      { id: 'matches', w: 1, min: 1, max: 1 },
      { id: 'bottle', w: 1, min: 1, max: 1 },
      { id: 'liquor', w: 1, min: 1, max: 1 },
      // GĐ65: bia hơi + rượu thuốc trên quầy (quầy tạp hóa / quán
      // nhậu là chỗ bán rượu — bia hơi phổ biến nhất ở quầy)
      { id: 'beer', w: 1.5, min: 1, max: 1 },
      { id: 'ruou_thuoc', w: 0.5, min: 1, max: 1 },
      { id: 'nails', w: 1, min: 2, max: 4 },
      // GĐ5
      { id: 'seeds_cabbage', w: 0.5, min: 1, max: 1 },
      { id: 'seeds_carrot', w: 0.5, min: 1, max: 1 },
      { id: 'fishing_rod', w: 0.3, min: 1, max: 1 },
      { id: 'worm', w: 1, min: 1, max: 2 },
      { id: 'vegetables', w: 1, min: 1, max: 1 },
      // GĐ8: radio gear on the counter
      { id: 'battery', w: 1, min: 1, max: 2 },
      { id: 'radio', w: 0.5, min: 1, max: 1 },
      { id: 'gasoline', w: 0.3, min: 1, max: 1 },
      // GĐ9: car parts on the counter
      { id: 'car_parts', w: 0.5, min: 1, max: 1 },
      { id: 'scrap_metal', w: 1, min: 1, max: 2 },
      // GĐ14: electrical parts on the counter
      { id: 'wire', w: 1.5, min: 1, max: 2 },
      { id: 'bulb', w: 1, min: 1, max: 1 },
      { id: 'radio_parts', w: 0.5, min: 1, max: 1 },
      // GĐ14: a metal sheet on the counter (garage workbench)
      { id: 'metal_sheet', w: 0.5, min: 1, max: 1 },
      // GĐ15: rope + net on the counter (trap materials)
      { id: 'rope', w: 1, min: 1, max: 1 },
      { id: 'net', w: 0.5, min: 1, max: 1 },
      // GĐ11: a few rounds left on a shop counter (rare)
      { id: 'ammo_9mm', w: 0.3, min: 4, max: 8 },
      // GĐ19–GĐ20: Hanoi 1993 items + map annotation supplies
      { id: 'cao_sao_vang', w: 0.8, min: 1, max: 1 },
      { id: 'mi_miliket', w: 1.0, min: 1, max: 2 },
      { id: 'pen', w: 1.2, min: 1, max: 1 },
      { id: 'annotated_map', w: 0.35, min: 1, max: 1 },
    ],
  },
  desk: {
    countMin: 0,
    countMax: 2,
    emptyChance: 0.25,
    entries: [
      { id: 'book', w: 3, min: 1, max: 1 },
      { id: 'screwdriver', w: 2, min: 1, max: 1 },
      { id: 'bandage', w: 1, min: 1, max: 1 },
      // GĐ6: first-aid supplies on the desk
      { id: 'suture', w: 0.5, min: 1, max: 1 },
      { id: 'painkillers', w: 0.5, min: 1, max: 1 },
      { id: 'antibiotics', w: 0.5, min: 1, max: 1 },
      // GĐ63: psychiatric medicines in the desk drawer
      { id: 'betablockers', w: 0.5, min: 1, max: 1 },
      { id: 'sleeping_pills', w: 0.5, min: 1, max: 1 },
      { id: 'antidepressants', w: 0.5, min: 1, max: 1 },
      { id: 'chips', w: 2, min: 1, max: 1 },
      { id: 'water', w: 1, min: 1, max: 1 },
      { id: 'saw', w: 1, min: 1, max: 1 },
      { id: 'nails', w: 2, min: 2, max: 4 },
      { id: 'stick', w: 2, min: 1, max: 1 },
      { id: 'lighter', w: 1, min: 1, max: 1 },
      // GĐ56: cigarettes in a desk drawer (Zomboid: desks are a
      // common cigarette spot) — a found pack holds 5-20 smokes
      { id: 'cigarettes', w: 1.5, min: 5, max: 20 },
      // GĐ14: matches + bottles in a desk drawer
      { id: 'matches', w: 1, min: 1, max: 1 },
      { id: 'bottle', w: 0.5, min: 1, max: 1 },
      { id: 'axe', w: 0.3, min: 1, max: 1 },
      { id: 'plank', w: 0.5, min: 1, max: 1 },
      // GĐ11: a pistol / a few rounds in a desk drawer (rare)
      { id: 'pistol_9mm', w: 0.15, min: 1, max: 1 },
      { id: 'ammo_9mm', w: 0.4, min: 4, max: 8 },
      { id: 'ammo_308', w: 0.2, min: 2, max: 4 },
      // GĐ5
      { id: 'trowel', w: 1, min: 1, max: 1 },
      { id: 'seeds_carrot', w: 0.5, min: 1, max: 1 },
      // GĐ8: radio gear on the desk
      { id: 'battery', w: 1.5, min: 1, max: 2 },
      { id: 'radio', w: 1, min: 1, max: 1 },
      { id: 'gasoline', w: 0.3, min: 1, max: 1 },
      { id: 'generator', w: 0.1, min: 1, max: 1 },
      // GĐ9: car parts on the desk
      { id: 'car_parts', w: 0.5, min: 1, max: 1 },
      { id: 'scrap_metal', w: 1, min: 1, max: 2 },
      // GĐ14: electrical parts in a desk drawer
      { id: 'wire', w: 2, min: 1, max: 2 },
      { id: 'bulb', w: 1.5, min: 1, max: 2 },
      { id: 'radio_parts', w: 1, min: 1, max: 1 },
      // GĐ14: welding kit on the desk
      { id: 'metal_sheet', w: 0.5, min: 1, max: 1 },
      { id: 'gas_canister', w: 0.3, min: 1, max: 1 },
      // GĐ14: a needle / thread in a desk drawer now and then
      { id: 'needle', w: 0.5, min: 1, max: 1 },
      { id: 'thread', w: 0.5, min: 1, max: 1 },
      // GĐ15: rope in a desk drawer (trap materials)
      { id: 'rope', w: 0.8, min: 1, max: 1 },
      // GĐ19–GĐ20: stationery + annotated survivor maps in desk drawers
      { id: 'cao_sao_vang', w: 0.8, min: 1, max: 1 },
      { id: 'pen', w: 2.0, min: 1, max: 1 },
      { id: 'eraser', w: 1.5, min: 1, max: 1 },
      { id: 'annotated_map', w: 0.5, min: 1, max: 1 },
    ],
  },
  // --- GĐ9: car trunk — rolled once at car spawn (see vehicles.ts).
  // A trunk is often empty; when it is not, it holds fuel, parts or
  // whatever the previous owner left behind.
  trunk: {
    countMin: 1,
    countMax: 3,
    emptyChance: 0.4,
    entries: [
      { id: 'gasoline', w: 2, min: 1, max: 1 },
      { id: 'car_parts', w: 2, min: 1, max: 1 },
      { id: 'scrap_metal', w: 2, min: 1, max: 1 },
      { id: 'spare_tire', w: 0.8, min: 1, max: 1 },
      // GĐ57: a trunk sometimes holds a spare battery / brake pads
      { id: 'car_battery', w: 0.8, min: 1, max: 1 },
      { id: 'brake_pads', w: 0.8, min: 1, max: 1 },
      // GĐ14: a mechanic's trunk — sheet metal, gas, sometimes a torch
      { id: 'metal_sheet', w: 1, min: 1, max: 1 },
      { id: 'gas_canister', w: 0.5, min: 1, max: 1 },
      { id: 'welding_torch', w: 0.5, min: 1, max: 1 },
      { id: 'canned_food', w: 1, min: 1, max: 1 },
      { id: 'water', w: 1, min: 1, max: 1 },
      { id: 'hammer', w: 0.5, min: 1, max: 1 },
      { id: 'screwdriver', w: 1, min: 1, max: 1 },
      { id: 'cloth', w: 1, min: 1, max: 1 },
      { id: 'book', w: 0.5, min: 1, max: 1 },
      { id: 'bandage', w: 0.5, min: 1, max: 1 },
      // GĐ10: the baseball bat (was in no loot table) — the previous
      // owner kept one in the trunk
      { id: 'bat', w: 0.5, min: 1, max: 1 },
      // GĐ11: the previous owner sometimes kept a gun in the trunk
      // (rare — Zomboid: car trunks are a real gun source)
      { id: 'pistol_9mm', w: 0.3, min: 1, max: 1 },
      { id: 'shotgun_12g', w: 0.15, min: 1, max: 1 },
      { id: 'ammo_9mm', w: 0.5, min: 4, max: 8 },
      { id: 'ammo_shell', w: 0.3, min: 2, max: 4 },
      // GĐ56: the previous owner left cigarettes in the trunk
      // (Zomboid: car seats and gloveboxes) — 5-20 smokes a pack
      { id: 'cigarettes', w: 1, min: 5, max: 20 },
      // GĐ14: electrical parts in the trunk (garage spares)
      { id: 'wire', w: 1, min: 1, max: 1 },
      { id: 'bulb', w: 0.5, min: 1, max: 1 },
      // GĐ15: rope + net in the trunk (trap materials)
      { id: 'rope', w: 1, min: 1, max: 1 },
      { id: 'net', w: 0.5, min: 1, max: 1 },
    ],
  },
};

/**
 * GĐ13: skill books in loot. Books live on shelves and desks
 * (Zomboid: bookshelves, living rooms, bedrooms); higher volumes are
 * rarer. Weights are per-book — with 11 skills the whole set adds up:
 * shelf vol-1 books total 11 x 1.2, so a shelf roll finds *some* book
 * fairly often but a specific title stays rare. Schools (SCHOOL_LOOT,
 * used instead of the container's normal table — see MapScene.lootFor)
 * are THE book source: every volume is weighted up there.
 */
function bookLootEntries(weights: [number, number, number, number, number]): LootEntry[] {
  const out: LootEntry[] = [];
  for (const skill of BOOK_SKILLS) {
    for (let v = 1; v <= 5; v++) {
      out.push({ id: bookDefId(skill, v), w: weights[v - 1], min: 1, max: 1 });
    }
  }
  return out;
}

// Books on the shelf (the generic 'book' entry above stays — it is a
// plain book, not a skill book) and on the desk.
LOOT_TABLES.shelf.entries.push(...bookLootEntries([1.2, 0.8, 0.5, 0.3, 0.15]));
LOOT_TABLES.desk.entries.push(...bookLootEntries([0.8, 0.5, 0.3, 0.2, 0.1]));

/**
 * GĐ45: VHS tapes in loot. Tapes live where TVs live: on shelves
 * (living room / TV stand) and desks, plus school libraries
 * (SCHOOL_LOOT). One tape per skill, so the weight is per tape:
 * 0.8 on a shelf is rarer than a vol-1 book (1.2) but commoner than
 * a vol-5 book (0.15) — VHS cassettes were common in 1993 living
 * rooms, just rarer than books. No video rental store exists in
 * the OSM data, so there is no dedicated tape table (Zomboid's Hit
 * Vids stores have no Hanoi equivalent here).
 */
function vhsLootEntries(weight: number): LootEntry[] {
  return VHS_SKILLS.map((skill) => ({ id: vhsDefId(skill), w: weight, min: 1, max: 1 }));
}

// Tapes on the shelf and on the desk (rarer than books per title).
LOOT_TABLES.shelf.entries.push(...vhsLootEntries(0.8));
LOOT_TABLES.desk.entries.push(...vhsLootEntries(0.5));

/**
 * GĐ62: newspapers, magazines & alarm clocks in loot. Newspapers are
 * common (a used paper on any shelf/desk — 1.5, a touch commoner than
 * a vol-1 book at 1.2). Magazines are rarer than books per title
 * (0.5 on a shelf vs 1.2 for a vol-1 book, 0.8 for a tape) and rarer
 * still on desks; school libraries stock them like tapes (1.0 vs 2.0
 * for tapes, 2.5 for vol-1 books). Alarm clocks sit on bedside tables
 * (shelves/desks, 0.5 — moderately rare).
 */
function magazineLootEntries(weight: number): LootEntry[] {
  return MAGAZINE_SKILLS.map((skill) => ({ id: magazineDefId(skill), w: weight, min: 1, max: 1 }));
}

LOOT_TABLES.shelf.entries.push({ id: NEWSPAPER_DEF_ID, w: 1.5, min: 1, max: 1 });
LOOT_TABLES.desk.entries.push({ id: NEWSPAPER_DEF_ID, w: 1.0, min: 1, max: 1 });
LOOT_TABLES.shelf.entries.push(...magazineLootEntries(0.5));
LOOT_TABLES.desk.entries.push(...magazineLootEntries(0.3));
LOOT_TABLES.shelf.entries.push({ id: ALARM_CLOCK_DEF_ID, w: 0.5, min: 1, max: 1 });
LOOT_TABLES.desk.entries.push({ id: ALARM_CLOCK_DEF_ID, w: 0.5, min: 1, max: 1 });

/**
 * GĐ13: school loot (used INSTEAD of the container's normal table
 * when the container is a shelf/desk inside a school building — see
 * MapScene.lootFor). 48 schools on the map; their shelves and desks
 * are the best place to find skill books (Zomboid: school libraries).
 */
export const SCHOOL_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.15,
  entries: [
    ...bookLootEntries([2.5, 1.8, 1.2, 0.8, 0.5]),
    // GĐ45: school libraries are the best tape source, like books
    ...vhsLootEntries(2.0),
    // GĐ62: school libraries stock magazines too (1.0 — rarer than
    // tapes at 2.0, like books at 2.5 for vol-1)
    ...magazineLootEntries(1.0),
    { id: 'book', w: 2, min: 1, max: 2 },
    { id: 'backpack_school', w: 1, min: 1, max: 1 },
    { id: 'chips', w: 1, min: 1, max: 1 },
    { id: 'water', w: 1, min: 1, max: 1 },
  ],
};

/**
 * GĐ11: police-station loot (used INSTEAD of the container's normal
 * table when the building is a police station — see
 * policeBuildingIndices in firearms.ts). The police are THE gun
 * source on this map: ~1 pistol per station, a shotgun now and then,
 * a rifle rarely, plus boxes of rounds. No gun store exists in the
 * OSM data, so this table carries the whole firearm economy.
 */
export const POLICE_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.2,
  entries: [
    { id: 'pistol_9mm', w: 3, min: 1, max: 1 },
    { id: 'shotgun_12g', w: 1, min: 1, max: 1 },
    { id: 'rifle_308', w: 0.5, min: 1, max: 1 },
    { id: 'ammo_9mm', w: 5, min: 4, max: 12 },
    { id: 'ammo_shell', w: 3, min: 2, max: 6 },
    { id: 'ammo_308', w: 2, min: 2, max: 6 },
    // GĐ56: cops smoke — cigarettes in the station (5-20 smokes a pack)
    { id: 'cigarettes', w: 2, min: 5, max: 20 },
    { id: 'bat', w: 1, min: 1, max: 1 },
    { id: 'bandage', w: 1, min: 1, max: 2 },
    { id: 'radio', w: 1, min: 1, max: 1 },
  ],
};

/**
 * GĐ14: workshop loot (used INSTEAD of the container's normal table
 * when the container is a shelf/desk/counter inside a workshop
 * building — commercial or industrial, see isWorkshopBuilding in
 * metalworking.ts — and in lootFor's refill twin). This map has 23
 * commercial + 0 industrial buildings, so workshops are THE welding
 * source: sheet metal, gas, torches, plus the usual garage tools.
 * A steel pipe sometimes lies on the bench (a found one, not forged).
 */
export const WORKSHOP_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.1,
  entries: [
    { id: 'metal_sheet', w: 5, min: 1, max: 2 },
    { id: 'gas_canister', w: 3, min: 1, max: 1 },
    { id: 'welding_torch', w: 2, min: 1, max: 1 },
    { id: 'scrap_metal', w: 3, min: 1, max: 2 },
    { id: 'car_parts', w: 2, min: 1, max: 1 },
    // GĐ57: a workshop is the best place for a spare battery / brake pads
    { id: 'car_battery', w: 1.5, min: 1, max: 1 },
    { id: 'brake_pads', w: 1.5, min: 1, max: 1 },
    { id: 'hammer', w: 1, min: 1, max: 1 },
    { id: 'saw', w: 1, min: 1, max: 1 },
    { id: 'screwdriver', w: 2, min: 1, max: 1 },
    { id: 'nails', w: 2, min: 2, max: 4 },
    { id: 'pipe', w: 1, min: 1, max: 1 },
    { id: 'plank', w: 1, min: 1, max: 1 },
  ],
};

/**
 * Roll loot for one container. `rng` is a () => [0,1) function, so callers
 * can pass a seeded RNG (deterministic per run) or Math.random.
 * `bornMin` stamps every rolled item with its creation time (GĐ5
 * freshness: items rot from the moment they are looted).
 * `tableOverride` (GĐ11): roll from a different table than the
 * container's own — the police-station table replaces the normal one.
 * Stackable items (ammo) roll as ONE instance holding the whole stack
 * (count); a rolled gun is loaded half the time (1..magSize rounds in
 * the magazine — Zomboid: a found gun is sometimes loaded).
 */
export function rollLoot(
  type: ContainerType,
  rng: () => number,
  bornMin?: number,
  tableOverride?: LootTable,
): ItemInstance[] {
  const t = tableOverride ?? LOOT_TABLES[type];
  if (rng() < t.emptyChance) return [];
  const count = t.countMin + Math.floor(rng() * (t.countMax - t.countMin + 1));
  const totalW = t.entries.reduce((s, e) => s + e.w, 0);
  const out: ItemInstance[] = [];
  for (let i = 0; i < count; i++) {
    let roll = rng() * totalW;
    let picked: LootEntry = t.entries[0];
    for (const e of t.entries) {
      roll -= e.w;
      if (roll <= 0) {
        picked = e;
        break;
      }
    }
    const n = picked.min + Math.floor(rng() * (picked.max - picked.min + 1));
    const def = ITEM_DEFS[picked.id];
    if (def?.stackable) {
      // one instance holding the whole stack (ammo)
      out.push(makeItem(picked.id, bornMin, n));
      continue;
    }
    for (let k = 0; k < n; k++) {
      const inst = makeItem(picked.id, bornMin);
      if (def?.isGun && def.magSize) {
        // GĐ11: a found gun is loaded half the time
        inst.ammo = rng() < 0.5 ? 1 + Math.floor(rng() * def.magSize) : 0;
      }
      out.push(inst);
    }
  }
  return out;
}
