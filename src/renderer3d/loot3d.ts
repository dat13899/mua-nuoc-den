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
//
// loop5-lootrespawn: loot RESPAWNS, mirroring 2D GĐ13
// (src/lootRespawn.ts — 7 game-days, "looted" = took >= 1 item,
// refill replaces leftovers, one refill per loot). The 3D roll is
// lazy (rolled when the player opens the container), so the 2D
// "refill only when the player is >60m away / not in the building"
// rule is subsumed: a refill is only ever observed when the player
// comes back to the container >= 7 days after looting it. The
// refill rolls the SAME table at 60% (LOOT_REFILL_SCALE): every
// probability roll is scaled, choices (canned vs water, which seed,
// which of cloth/plank/book) are not — so a refilled fridge still
// always holds food/drink, exactly like a first-open one.
export interface LootStack {
  id: string;
  qty: number;
}

/** Game-days after a loot before the container refills (2D GĐ13). */
export const LOOT_RESPAWN_DAYS_3D = 7;
/** A refilled container rolls this fraction of a normal roll (2D GĐ13). */
export const LOOT_REFILL_SCALE = 0.6;

/** Loot state of one container, from its last-looted day. */
export type ContainerLootState = 'fresh' | 'waiting' | 'due';

export function containerLootStatus(
  lastLootedDay: number | null,
  today: number,
): { state: ContainerLootState; daysLeft: number } {
  if (lastLootedDay === null || lastLootedDay === undefined) return { state: 'fresh', daysLeft: 0 };
  const elapsed = today - lastLootedDay;
  if (elapsed >= LOOT_RESPAWN_DAYS_3D) return { state: 'due', daysLeft: 0 };
  // Clamped to [0, 7]: a day set backwards (debug) never shows >7.
  return { state: 'waiting', daysLeft: Math.min(LOOT_RESPAWN_DAYS_3D, LOOT_RESPAWN_DAYS_3D - elapsed) };
}

export function rollContainerLoot(
  lootKind: string,
  lucky: boolean,
  rnd: () => number = Math.random,
  /** Probability scale: 1 = first roll, 0.6 = refill (2D GĐ13). */
  scale = 1,
): LootStack[] {
  const gunBonus = lucky ? 0.15 : 0;
  // Probability rolls scale with the refill factor; choices between
  // items (canned vs water, which seed, cloth vs plank vs book) do
  // not — the thematic minimum survives a refill untouched.
  const hit = (p: number): boolean => rnd() < p * scale;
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
    if (hit(0.25)) push('raw_meat', 1);
    // loop2-content: gạo/mì là lương thực khô trong bếp Hà Nội.
    if (hit(0.25)) push('rice', 1);
    if (hit(0.2)) push('noodles', 1);
    if (hit(0.15)) push('coffee', 1);
    if (hit(0.12)) push('beer', 1);
  } else if (lootKind === 'wardrobe') {
    // Clothes: always >= 1 cloth, often a bandage too.
    push('cloth', 1 + (hit(0.5) ? 1 : 0));
    if (hit(0.3)) push('bandage', 1);
    // loop2-content: chỉ/băng keo trong tủ quần áo (may vá).
    if (hit(0.2)) push('thread', 1);
    if (hit(0.15)) push('tape', 1);
  } else if (lootKind === 'shelf' || lootKind === 'desk' || lootKind === 'counter') {
    // Shelf/desk/counter: always >= 1 of cloth / plank / book.
    const r = rnd();
    if (r < 0.4) push('cloth', 1);
    else if (r < 0.7) push('plank', 1);
    else push('skill_book', 1);
    // loop2-content: đinh/bật lửa trên kệ bàn làm việc.
    if (hit(0.25)) push('nails', 2);
    if (hit(0.15)) push('lighter', 1);
    // loop7-sleep: đồng hồ báo thức nằm trên kệ/bàn đầu giường
    // (~8%/tủ — đủ hiếm để phải đi tìm, đủ thường để có trước khi
    // cần ngủ đúng giờ; tủ lạnh/tủ quần áo KHÔNG có).
    if (hit(0.08)) push('alarm_clock', 1);
  }
  // (trunk / unknown kinds: no guarantee — the old common table.)
  // Farming seeds (loop1-farming): a seed packet or a worm turns up
  // in ~1 of 8 containers, so farming/fishing can start from loot
  // instead of only from the debug panel. Seeds are NOT food/drink,
  // so the kitchen guarantees above are unaffected.
  const SEED_IDS = ['seed_cabbage', 'seed_carrot', 'seed_potato', 'seed_tomato'] as const;
  if (hit(0.12)) push(SEED_IDS[Math.floor(rnd() * SEED_IDS.length)], 1);
  if (hit(0.1)) push('worm', 1 + (hit(0.5) ? 1 : 0));
  // Common rolls (every kind). Food/drink are slightly more common
  // than before (canned 55% -> 60%, water 50% -> 55%) so a
  // non-kitchen container still usually holds something to eat or
  // drink; guns are rarer (see header).
  if (hit(0.6)) push('canned_food', 1);
  if (hit(0.55)) push('water_bottle', 1);
  if (hit(0.45)) push('cloth', 1);
  if (hit(0.4)) push('plank', 1);
  if (hit(0.28 + gunBonus)) push('bat', 1);
  // loop2-content: món mới vào loot chung. Giáo/đuốc KHÔNG lục ra —
  // chỉ chế được (xem renderCraftModal). Tỉ lệ súng KHÔNG đổi:
  // lục 10%/tủ, shotgun 5%/tủ (xem dưới).
  if (hit(0.15)) push('rice', 1);
  if (hit(0.12)) push('noodles', 1);
  if (hit(0.1)) push('coffee', 1);
  if (hit(0.08)) push('beer', 1);
  if (hit(0.15)) push('nails', 2);
  if (hit(0.1)) push('rope', 1);
  if (hit(0.12)) push('tape', 1);
  if (hit(0.1)) push('thread', 1);
  if (hit(0.12)) push('lighter', 1);
  if (hit(0.08)) push('flashlight', 1);
  if (hit(0.1)) push('painkillers', 1);
  if (hit(0.1)) push('vitamins', 1);
  if (hit(0.12)) push('hammer', 1);
  if (hit(0.1)) push('screwdriver', 1);
  if (hit(0.1)) push('wrench', 1);
  if (hit(0.08)) push('saw', 1);
  if (hit(0.08)) push('crowbar', 1);
  if (hit(0.04)) push('katana', 1); // hiếm: vũ khí cận chiến mạnh nhất
  if (hit(0.1 + gunBonus)) {
    push('pistol', 1);
    push('ammo9', 10);
  }
  if (hit(0.05 + gunBonus)) {
    push('shotgun', 1);
    push('shells', 4);
  }
  if (hit(0.25)) push('skill_book', 1);
  // loop5-trader: thuốc lá là hàng barter — lục được ở tủ/kệ/bàn để
  // có cái mà trả cho thương nhân lang thang.
  if (rnd() < 0.08) push('cigarettes', 1 + (rnd() < 0.3 ? 1 : 0));
  // Safety net (unreachable in practice: every kind above guarantees
  // at least one item, and the common rolls almost always add more).
  if (out.length === 0) push('cloth', 1);
  return out;
}

/** Refill roll: same table at 60% (2D GĐ13 LOOT_REFILL_QTY). */
export function rollContainerLootRefill(
  lootKind: string,
  lucky: boolean,
  rnd: () => number = Math.random,
): LootStack[] {
  return rollContainerLoot(lootKind, lucky, rnd, LOOT_REFILL_SCALE);
}

// --- Per-container loot book (pure state machine) -----------------------
// The game keeps two maps, both keyed `${zoneSlug}:${bIdx}:${fIdx}`
// (zone-qualified — a bIdx in Hoàng Cầu is a different house than
// the same bIdx in Phố Cổ):
//   contents:      the roll the container currently holds (leftovers
//                  included — taking items splices this in place);
//   lastLootedDay: the game day an item was last TAKEN from it
//                  (null = never looted). "Looted" = took >= 1 item
//                  (2D GĐ13); merely opening never starts the timer.
//
// Rules (all enforced in openContainerLoot; the scene only wires
// them in — the check drives this exact function through the
// open / take / save / load / +6d / +7d cycle):
//   - never looted -> fresh full roll ('fresh');
//   - looted < 7 days ago -> empty, no re-roll ('waiting', daysLeft);
//   - looted >= 7 days ago -> refill roll at 60% ('refill'); the
//     refill REPLACES leftovers, and the last-looted record is
//     cleared, so an unlooted refill is never double-filled —
//     taking from it re-starts the 7-day timer from that take.
//   - leftovers still in the cache are shown as-is ('leftovers').

export type ContainerLootOutcome = 'fresh' | 'refill' | 'leftovers' | 'waiting';

export function openContainerLoot(
  contents: Map<string, LootStack[]>,
  lastLootedDay: Map<string, number>,
  key: string,
  lootKind: string,
  lucky: boolean,
  today: number,
  rnd: () => number = Math.random,
): { items: LootStack[]; outcome: ContainerLootOutcome; daysLeft: number } {
  let cached = contents.get(key);
  if (cached && cached.length === 0) {
    // Stale empty entry (a take emptied it) — the day record below
    // decides, not the empty array.
    contents.delete(key);
    cached = undefined;
  }
  const st = containerLootStatus(lastLootedDay.get(key) ?? null, today);
  if (cached) {
    if (st.state === 'due') {
      // Refill replaces leftovers (2D GĐ13) — the old roll is gone.
      const refill = rollContainerLootRefill(lootKind, lucky, rnd);
      contents.set(key, refill);
      lastLootedDay.delete(key);
      return { items: refill, outcome: 'refill', daysLeft: 0 };
    }
    return { items: cached, outcome: 'leftovers', daysLeft: st.state === 'waiting' ? st.daysLeft : 0 };
  }
  if (st.state === 'waiting') return { items: [], outcome: 'waiting', daysLeft: st.daysLeft };
  if (st.state === 'due') {
    const refill = rollContainerLootRefill(lootKind, lucky, rnd);
    contents.set(key, refill);
    lastLootedDay.delete(key);
    return { items: refill, outcome: 'refill', daysLeft: 0 };
  }
  const fresh = rollContainerLoot(lootKind, lucky, rnd);
  contents.set(key, fresh);
  return { items: fresh, outcome: 'fresh', daysLeft: 0 };
}

/** Stamp a take: every take re-starts the 7-day timer (2D GĐ13). */
export function stampContainerLooted(
  lastLootedDay: Map<string, number>,
  key: string,
  today: number,
): void {
  lastLootedDay.set(key, Math.floor(today));
}

/** Validate a save's `lootedContainers` field ([key, day] pairs).
 *  Junk entries are dropped; an old save (no field) loads empty —
 *  its containers roll fresh once, per the loop5 spec. */
export function parseLootedDays(value: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(value)) return out;
  for (const e of value) {
    if (!Array.isArray(e) || e.length !== 2) continue;
    const [k, d] = e as [unknown, unknown];
    if (typeof k !== 'string' || !k || typeof d !== 'number' || !Number.isFinite(d)) continue;
    out.set(k, Math.floor(d));
  }
  return out;
}

/** Validate a save's `containerLoot` field ([key, stacks] pairs).
 *  Only non-empty, well-formed stacks survive; an old save (no
 *  field) loads empty. */
export function parseContainerLoot(value: unknown): Map<string, LootStack[]> {
  const out = new Map<string, LootStack[]>();
  if (!Array.isArray(value)) return out;
  for (const e of value) {
    if (!Array.isArray(e) || e.length !== 2) continue;
    const [k, items] = e as [unknown, unknown];
    if (typeof k !== 'string' || !k || !Array.isArray(items)) continue;
    const stacks: LootStack[] = [];
    for (const st of items as unknown[]) {
      if (!st || typeof st !== 'object') continue;
      const { id, qty } = st as { id?: unknown; qty?: unknown };
      if (typeof id !== 'string' || !id || typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) continue;
      stacks.push({ id, qty: Math.floor(qty) });
    }
    if (stacks.length > 0) out.set(k, stacks);
  }
  return out;
}
// --- loop5-supplydrop: thùng tiếp tế trực thăng ---------------------------
// Một thùng tiếp tế là hàng cứu trợ quân sự thả từ trực thăng, nên nó
// KHÔNG roll bảng tủ thường: luôn có đạn + thuốc + đồ hộp + pin (đồ
// hiếm, đúng "tiếp tế"), và chỉ 5% có 1 liều huyết thanh Knox —
// huyết thanh là vật phẩm hiếm nhất game (thắng cần 3 liều, hầm trú
// mới cho 1), không thể farm bằng cách chờ trực thăng (trực thăng
// chỉ ~35%/ngày, thả hàng chỉ ~50% trong số đó).
// Id dùng đúng catalog 3D (main3d.ts ITEMS + RADIO_ITEMS merge):
// ammo9 / shells / canned_food / water_bottle / antibiotic (số ít!)
// / painkillers / battery (pin AA) / bandage / flashlight — KHÔNG
// dùng 'antibiotics' (số nhiều, chỉ có ở catalog 2D) hay
// 'knox_serum' ngoài SUPPLYDROP_ITEMS (xem supplydrop3d.ts).
export function rollSupplyDropLoot(rnd: () => number = Math.random): LootStack[] {
  const out: LootStack[] = [];
  const push = (id: string, qty: number): void => {
    const ex = out.find((x) => x.id === id);
    if (ex) ex.qty += qty;
    else out.push({ id, qty });
  };
  // Bảo đảm có đồ hiếm mỗi thùng (không bao giờ ra thùng rỗng).
  push('ammo9', 10 + (rnd() < 0.5 ? 10 : 0)); // 10–20 viên đạn 9mm
  if (rnd() < 0.5) push('shells', 4); // đạn shotgun
  push('canned_food', 2);
  push('water_bottle', 2);
  push('antibiotic', 1); // kháng sinh
  push('battery', 2); // pin AA cho radio
  push('bandage', 2);
  if (rnd() < 0.5) push('painkillers', 1);
  if (rnd() < 0.25) push('flashlight', 1);
  if (rnd() < 0.25) push('coffee', 1);
  // Huyết thanh Knox: đúng 5% mỗi thùng (Monte Carlo ở
  // scripts/check_supplydrop3d.mjs).
  if (rnd() < 0.05) push('knox_serum', 1);
  return out;
}
