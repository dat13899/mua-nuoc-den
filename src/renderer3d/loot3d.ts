// 3D container loot (pure — no DOM, no three.js — so node checks can
// bundle it through scripts/check-entry.ts).
//
// A container kind is the furniture's `container` field
// (src/items.ts ContainerType: fridge | cupboard | wardrobe | shelf |
// counter | desk | trunk). Every kind rolls the same common table,
// PLUS a thematic minimum: a first-open container always holds at
// least one on-theme item, so it never *feels* empty.
//
// History: the original 3D roll had separate kitchen / medical /
// tools branches, but no container kind ever mapped to them — every
// container rolled the one generic table, and 22.5% of containers
// held nothing to eat or drink (a home fridge with no food in 45%
// of cases). Worse, the generic table was gun-rich: a pistol in
// 20% of containers (~59% of 4-container houses). The fix below
// guarantees the theme minimum per kind and cuts gun rates
// (pistol 20% -> 10%, shotgun 10% -> 5% per container); `lucky`
// still adds +15pp on weapons only. This is NOT a loot shower:
// expected distinct stacks per container stay ~3.
export interface LootStack {
  id: string;
  qty: number;
}

export function rollContainerLoot(
  lootKind: string,
  lucky: boolean,
  rnd: () => number = Math.random,
): LootStack[] {
  const gunBonus = lucky ? 0.15 : 0;
  const out: LootStack[] = [];
  const push = (id: string, qty: number): void => {
    const ex = out.find((x) => x.id === id);
    if (ex) ex.qty += qty;
    else out.push({ id, qty });
  };
  // Thematic minimum by kind.
  if (lootKind === 'fridge' || lootKind === 'cupboard') {
    // Kitchen: always >= 1 food/drink.
    if (rnd() < 0.5) push('canned_food', 1);
    else push('water_bottle', 1);
    if (rnd() < 0.25) push('raw_meat', 1);
    // loop2-content: gạo/mì là lương thực khô trong bếp Hà Nội.
    if (rnd() < 0.25) push('rice', 1);
    if (rnd() < 0.2) push('noodles', 1);
    if (rnd() < 0.15) push('coffee', 1);
    if (rnd() < 0.12) push('beer', 1);
  } else if (lootKind === 'wardrobe') {
    // Clothes: always >= 1 cloth, often a bandage too.
    push('cloth', 1 + (rnd() < 0.5 ? 1 : 0));
    if (rnd() < 0.3) push('bandage', 1);
    // loop2-content: chỉ/băng keo trong tủ quần áo (may vá).
    if (rnd() < 0.2) push('thread', 1);
    if (rnd() < 0.15) push('tape', 1);
  } else if (lootKind === 'shelf' || lootKind === 'desk' || lootKind === 'counter') {
    // Shelf/desk/counter: always >= 1 of cloth / plank / book.
    const r = rnd();
    if (r < 0.4) push('cloth', 1);
    else if (r < 0.7) push('plank', 1);
    else push('skill_book', 1);
    // loop2-content: đinh/bật lửa trên kệ bàn làm việc.
    if (rnd() < 0.25) push('nails', 2);
    if (rnd() < 0.15) push('lighter', 1);
  }
  // (trunk / unknown kinds: no guarantee — the old common table.)
  // Farming seeds (loop1-farming): a seed packet or a worm turns up
  // in ~1 of 8 containers, so farming/fishing can start from loot
  // instead of only from the debug panel. Seeds are NOT food/drink,
  // so the kitchen guarantees above are unaffected.
  const SEED_IDS = ['seed_cabbage', 'seed_carrot', 'seed_potato', 'seed_tomato'] as const;
  if (rnd() < 0.12) push(SEED_IDS[Math.floor(rnd() * SEED_IDS.length)], 1);
  if (rnd() < 0.1) push('worm', 1 + (rnd() < 0.5 ? 1 : 0));
  // Common rolls (every kind). Food/drink are slightly more common
  // than before (canned 55% -> 60%, water 50% -> 55%) so a
  // non-kitchen container still usually holds something to eat or
  // drink; guns are rarer (see header).
  if (rnd() < 0.6) push('canned_food', 1);
  if (rnd() < 0.55) push('water_bottle', 1);
  if (rnd() < 0.45) push('cloth', 1);
  if (rnd() < 0.4) push('plank', 1);
  if (rnd() < 0.28 + gunBonus) push('bat', 1);
  // loop2-content: món mới vào loot chung. Giáo/đuốc KHÔNG lục ra —
  // chỉ chế được (xem renderCraftModal). Tỉ lệ súng KHÔNG đổi:
  // lục 10%/tủ, shotgun 5%/tủ (xem dưới).
  if (rnd() < 0.15) push('rice', 1);
  if (rnd() < 0.12) push('noodles', 1);
  if (rnd() < 0.1) push('coffee', 1);
  if (rnd() < 0.08) push('beer', 1);
  if (rnd() < 0.15) push('nails', 2);
  if (rnd() < 0.1) push('rope', 1);
  if (rnd() < 0.12) push('tape', 1);
  if (rnd() < 0.1) push('thread', 1);
  if (rnd() < 0.12) push('lighter', 1);
  if (rnd() < 0.08) push('flashlight', 1);
  if (rnd() < 0.1) push('painkillers', 1);
  if (rnd() < 0.1) push('vitamins', 1);
  if (rnd() < 0.12) push('hammer', 1);
  if (rnd() < 0.1) push('screwdriver', 1);
  if (rnd() < 0.1) push('wrench', 1);
  if (rnd() < 0.08) push('saw', 1);
  if (rnd() < 0.08) push('crowbar', 1);
  if (rnd() < 0.04) push('katana', 1); // hiếm: vũ khí cận chiến mạnh nhất
  if (rnd() < 0.1 + gunBonus) {
    push('pistol', 1);
    push('ammo9', 10);
  }
  if (rnd() < 0.05 + gunBonus) {
    push('shotgun', 1);
    push('shells', 4);
  }
  if (rnd() < 0.25) push('skill_book', 1);
  // Safety net (unreachable in practice: every kind above guarantees
  // at least one item, and the common rolls almost always add more).
  if (out.length === 0) push('cloth', 1);
  return out;
}
