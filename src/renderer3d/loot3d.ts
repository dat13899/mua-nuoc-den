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
//
// loop7-seasonal: the roll takes the GAME DAY and weights loot by
// the real Hanoi season of that day (seasonal3d.ts — day 1 =
// 1/1/2026). A REFILL rolls with the season of the REFILL day, not
// the season of the first loot: loot a wardrobe in January, come
// back in June, and the refill rolls hot-season weights. Gun
// rates are NOT touched by any season (pistol 10%, shotgun 5%).
// Seasonal multipliers (× base rate, capped by the hit() roll):
//   Mùa nóng (tháng 5–10):  vải ×0.85; gạo/mì ×0.8;
//     cà-phê ×0.7; đèn pin ×0.75 (đồ khô/đồ điện ít hơn một chút).
//   Mùa lạnh/khô (tháng 11–4): vải ×1.3 (vải = chăn/áo ấm — catalog
//     chưa có áo khoác/chăn riêng nên vải gánh vai này); cà-phê ×1.8
//     (đồ uống nóng nhiều hơn).
//   Mùa nồm ẩm (tháng 2–4, chồng lên mùa lạnh): thuốc giảm đau /
//     vitamin ×1.5 (hay cảm cúm); gạo/mì ×1.3 (đồ khô).
//     Đồ ăn ôi sớm hơn 1 ngày trong mùa nồm — không làm
//     trong roll này mà ở main3d lúc LẤY đồ (noteAcquired3D lùi
//     1 ngày), vì spoil clock chỉ bắt đầu khi đồ vào túi.
//   Tết (ngày 45–55, quanh Mùng 1 Tết 17/2): tủ nhà dân (mọi loại
//     trừ cốp xe 'trunk') roll thêm bánh chưng 40%, mứt Tết 35%,
//     bao lì xì 25% — ngoài tuần Tết tỉ lệ là 0.
import { isHumidSeasonDay, isTetDay, seasonKeyForDay } from './seasonal3d';
import { rollSkillBookId } from './skillbooks3d';
import { rollCarPartId } from './carparts3d';
import { poiLootBoost } from './poiloot3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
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
  /** Game day of the roll (day 1 = 1/1/2026) — drives the seasonal
   *  weights + Tet loot. Defaults to 1 (January, cold, no Tet) so
   *  old callers keep old behaviour. */
  day = 1,
  /** Lưới điện quận còn không (power3d.gridOn) — mất điện thì thịt
   *  tươi trong tủ lạnh đã hỏng (không roll raw_meat). Mặc định
   *  true giữ hành vi cũ cho caller chưa truyền. */
  powered = true,
  /** Loại tòa nhà chứa tủ (MapBuilding.cat: 'school' = trường học
   *  — kệ sách ở trường roll sách nhiều hơn + luôn là sách theo kỹ
   *  năng; '' = không biết, giữ hành vi cũ). */
  buildingCat = '',
  /** Kind của POI gần nhất trong vòng 40m quanh tòa nhà chứa tủ
   *  (poiloot3d.nearestPoiKind, tính ở openLootModal lúc mở tủ;
   *  '' = không có POI nào gần, roll như cũ). Nhánh 'hospital':
   *  tòa nhà cat 'hospital' tự là bệnh viện nên roll như kề POI
   *  hospital dù quanh đó không có node POI hospital nào — 129
   *  nhà hospital trước đây roll y hệt nhà dân. */
  poiKind = '',
): LootStack[] {
  const gunBonus = lucky ? 0.15 : 0;
  // loop7-seasonal: hệ số mùa (xem header). Nồm chồng lên lạnh nên
  // hệ số tính từ cả hai: ví dụ tháng 3 (lạnh + nồm) thì vải ×1.3
  // (lạnh), thuốc ×1.5 (nồm), gạo ×1.3 (nồm).
  const season = seasonKeyForDay(day);
  const humid = isHumidSeasonDay(day);
  const mCloth = season === 'cold' ? 1.3 : 0.85;
  const mCoffee = season === 'cold' ? 1.8 : 0.7;
  const mMeds = humid ? 1.5 : 1;
  const mDry = humid ? 1.3 : season === 'hot' ? 0.8 : 1;
  const mElec = season === 'hot' ? 0.75 : 1;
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
    // Lưới điện: tủ lạnh mất điện thì thịt tươi đã hỏng — chỉ tủ
    // lạnh còn điện mới có raw_meat (tủ bếp không cần lạnh nên
    // không ảnh hưởng; đồ hộp/khô/nước không cần lạnh).
    if (hit(0.25) && (lootKind !== 'fridge' || powered)) push('raw_meat', 1);
    // loop2-content: gạo/mì là lương thực khô trong bếp Hà Nội.
    // loop7-seasonal: đồ khô ×mDry (nồm ×1.3, nóng ×0.8).
    if (hit(0.25 * mDry)) push('rice', 1);
    if (hit(0.2 * mDry)) push('noodles', 1);
    // feat-hanoifood: bánh phở/bún khô + bánh mì tươi trong bếp —
    // nguyên liệu món Hà Nội, cùng hệ số đồ khô mùa (×mDry).
    if (hit(0.15 * mDry)) push('rice_noodles', 1);
    if (hit(0.15 * mDry)) push('rice_vermicelli', 1);
    if (hit(0.12)) push('bread', 1);
    // loop7-seasonal: cà-phê ×mCoffee (lạnh ×1.8, nóng ×0.7).
    if (hit(0.15 * mCoffee)) push('coffee', 1);
    if (hit(0.12)) push('beer', 1);
    // Đợt 5-preserve: muối trong bếp — ướp thịt/cá [C] trước khi
    // phơi khô (vanilla B42: muối là nguyên liệu đóng lọ).
    if (hit(0.12)) push('salt', 1);
  } else if (lootKind === 'wardrobe') {
    // Clothes: always >= 1 cloth, often a bandage too.
    push('cloth', 1 + (hit(0.5) ? 1 : 0));
    if (hit(0.3)) push('bandage', 1);
    // loop12-A3: tủ quần áo là nguồn chính của quần áo mặc được —
    // mỗi món roll riêng (áo giáp da CHỈ chế được, không lục ra —
    // như giáo/đuốc chỉ chế). Tỉ lệ theo CLOTHING3D.lootRate.
    if (hit(0.12)) push('moto_helmet', 1);
    if (hit(0.15)) push('winter_beanie', 1);
    if (hit(0.15)) push('winter_jacket', 1);
    if (hit(0.12)) push('leather_jacket', 1);
    if (hit(0.1)) push('work_gloves', 1);
    if (hit(0.1)) push('military_boots', 1);
    // loop2-content: chỉ/băng keo trong tủ quần áo (may vá).
    if (hit(0.2)) push('thread', 1);
    if (hit(0.15)) push('tape', 1);
  } else if (lootKind === 'shelf' || lootKind === 'desk' || lootKind === 'counter') {
    // Shelf/desk/counter: always >= 1 of cloth / plank / book.
    // Đợt 4 — sách kỹ năng (skillbooks3d): nhánh sách (30%) roll
    // sách theo kỹ năng 60% / sách thường 40%; trường học là tủ
    // sách thật — nhánh sách lên 55% và LUÔN là sách theo kỹ năng
    // (tỉ lệ vải/ván/sách ngoài trường không đổi).
    // feat-carparts: gara/xưởng (industrial) + cửa hàng phụ tùng
    // (commercial) — kệ roll phụ tùng xe thật thay cho 1 món vải/
    // ván/sách: industrial 50%, commercial 25% (kệ vẫn luôn có
    // tối thiểu 1 món, chỉ đổi chủ đề).
    const partCut = buildingCat === 'industrial' ? 0.5 : buildingCat === 'commercial' ? 0.25 : 0;
    if (rnd() < partCut) {
      push(rollCarPartId(rnd), 1);
    } else {
      const clothCut = buildingCat === 'school' ? 0.25 : 0.4;
      const plankCut = buildingCat === 'school' ? 0.45 : 0.7;
      const r = rnd();
      if (r < clothCut) push('cloth', 1);
      else if (r < plankCut) push('plank', 1);
      else if (buildingCat === 'school' || rnd() < 0.6) push(rollSkillBookId(rnd), 1);
      else push('skill_book', 1);
    }
    // loop2-content: đinh/bật lửa trên kệ bàn làm việc.
    if (hit(0.25)) push('nails', 2);
    if (hit(0.15)) push('lighter', 1);
    // loop7-sleep: đồng hồ báo thức nằm trên kệ/bàn đầu giường
    // (~8%/tủ — đủ hiếm để phải đi tìm, đủ thường để có trước khi
    // cần ngủ đúng giờ; tủ lạnh/tủ quần áo KHÔNG có).
    if (hit(0.08)) push('alarm_clock', 1);
  }
  // Đợt 20 — loot theo POI gần nhất (poiloot3d): tủ trong vòng 40m
  // quanh POI thì roll thêm đồ theo kind POI — tối thiểu 1 món
  // theo chủ đề POI (chọn bằng rnd(), không qua hit() nên refill
  // 60% vẫn giữ, như tối thiểu theo loại tủ ở trên) + các món
  // roll thêm (qua hit(), refill scale 0.6). Nhánh hospital:
  // buildingCat 'hospital' mà không có poiKind thì tự tính là
  // 'hospital' (tòa nhà hospital tự là bệnh viện).
  const effPoiKind = poiKind !== '' ? poiKind : (buildingCat === 'hospital' ? 'hospital' : '');
  const boost = poiLootBoost(effPoiKind);
  if (boost) {
    const g = boost.guaranteed[Math.floor(rnd() * boost.guaranteed.length)];
    push(g.id, g.qty);
    for (const b of boost.extra) if (hit(b.p)) push(b.id, b.qty);
  }
  // (trunk / unknown kinds: no guarantee — the old common table.)
  // feat-carparts: cốp xe hỏng hay có đồ nghề / phụ tùng dự phòng
  // (lốp dự phòng, ắc-quy, bugi, má phanh, bóng đèn) — bình xăng
  // là món lớn nên chỉ có ở kệ gara, không nằm trong cốp.
  if (lootKind === 'trunk') {
    if (hit(0.15)) push('car_tire', 1);
    if (hit(0.1)) push('car_battery', 1);
    if (hit(0.12)) push('spark_plug', 1);
    if (hit(0.08)) push('brake_pads', 1);
    if (hit(0.1)) push('headlight_bulb', 1);
  }
  // Đợt 27 — sạp hàng rong ('stall'): lục sạp kiểu Zomboid — đồ ăn
  // thừa của quán rong (bánh mì, đồ hộp, phở khô, nước, gạo/mì...),
  // toàn item có sẵn trong catalog, KHÔNG súng/katana/phụ tùng xe
  // (súng chỉ ở tủ nhà/xác zombie; phụ tùng chỉ ở cốp/gara). Tối
  // thiểu luôn >= 1 món ăn, còn lại roll bảng sạp. Early return
  // nên không dính bảng chung (súng/katana), không dính hạt giống/
  // giun (khối seed ở dưới), không dính đồ Tết (không phải tủ nhà
  // dân), không dính POI boost (openStall truyền poiKind '').
  if (lootKind === 'stall') {
    const r = rnd();
    if (r < 0.35) push('bread', 1);
    else if (r < 0.65) push('canned_food', 1);
    else push('rice_noodles', 1);
    if (hit(0.3)) push('bread', 1);
    if (hit(0.35)) push('canned_food', 1);
    if (hit(0.25)) push('rice_noodles', 1);
    if (hit(0.45)) push('water_bottle', 1);
    if (hit(0.2)) push('rice', 1);
    if (hit(0.2)) push('noodles', 1);
    if (hit(0.15)) push('rice_vermicelli', 1);
    if (hit(0.2)) push('coffee', 1);
    if (hit(0.15)) push('beer', 1);
    if (hit(0.1)) push('salt', 1);
    return out;
  }
  // Farming seeds (loop1-farming): a seed packet or a worm turns up
  // in ~1 of 8 containers, so farming/fishing can start from loot
  // instead of only from the debug panel. Seeds are NOT food/drink,
  // so the kitchen guarantees above are unaffected.
  const SEED_IDS = ['seed_cabbage', 'seed_carrot', 'seed_potato', 'seed_tomato', 'seed_herbs'] as const;
  if (hit(0.12)) push(SEED_IDS[Math.floor(rnd() * SEED_IDS.length)], 1);
  if (hit(0.1)) push('worm', 1 + (hit(0.5) ? 1 : 0));
  // Đợt 25 — thùng rác đường phố ('trash'): lục thùng rác kiểu
  // Zomboid — đồ bỏ đi, KHÔNG súng/katana/phụ tùng xe (súng chỉ ở
  // tủ nhà/xác zombie; phụ tùng chỉ ở cốp/gara). Tối thiểu luôn >= 1
  // món rác (vải vụn/báo/đồ hộp), còn lại roll bảng rác. Early
  // return nên không dính bảng chung (súng/katana), không dính đồ
  // Tết (không phải tủ nhà dân), không dính POI boost (openTrash
  // truyền poiKind ''). Hạt giống/giun đã roll ở khối chung trên
  // (mọi kind) nên bảng dưới không roll lại.
  if (lootKind === 'trash') {
    const r = rnd();
    if (r < 0.4) push('cloth', 1);
    else if (r < 0.7) push('newspaper', 1);
    else push('canned_food', 1);
    if (hit(0.4)) push('cloth', 1);
    if (hit(0.28)) push('newspaper', 1);
    if (hit(0.15)) push('magazine', 1);
    if (hit(0.25)) push('canned_food', 1);
    if (hit(0.2)) push('water_bottle', 1);
    if (hit(0.2)) push('nails', 2);
    if (hit(0.15)) push('tape', 1);
    if (hit(0.1)) push('thread', 1);
    if (hit(0.1)) push('plank', 1);
    if (hit(0.1)) push('beer', 1);
    if (hit(0.1)) push('cigarettes', 1 + (rnd() < 0.3 ? 1 : 0));
    if (hit(0.07)) push('rope', 1);
    if (hit(0.08)) push('lighter', 1);
    if (hit(0.07)) push('screwdriver', 1);
    if (hit(0.04)) push('hammer', 1);
    if (hit(0.05)) push('coffee', 1);
    if (hit(0.04)) push('salt', 1);
    if (hit(0.07)) push('bandage', 1);
    if (hit(0.03)) push('painkillers', 1);
    if (hit(0.03)) push('vitamins', 1);
    return out;
  }
  // Common rolls (every kind). Food/drink are slightly more common
  // than before (canned 55% -> 60%, water 50% -> 55%) so a
  // non-kitchen container still usually holds something to eat or
  // drink; guns are rarer (see header).
  if (hit(0.6)) push('canned_food', 1);
  if (hit(0.55)) push('water_bottle', 1);
  // loop7-seasonal: vải ×mCloth (lạnh ×1.3 = chăn/áo ấm, nóng ×0.85).
  if (hit(0.45 * mCloth)) push('cloth', 1);
  if (hit(0.4)) push('plank', 1);
  if (hit(0.28 + gunBonus)) push('bat', 1);
  // loop2-content: món mới vào loot chung. Giáo/đuốc KHÔNG lục ra —
  // chỉ chế được (xem renderCraftModal). Tỉ lệ súng KHÔNG đổi:
  // lục 10%/tủ, shotgun 5%/tủ (xem dưới).
  // loop7-seasonal: gạo/mì ×mDry; cà-phê ×mCoffee; thuốc ×mMeds (nồm ×1.5);
  // đèn pin ×mElec (nóng ×0.75 — đồ điện ít hơn một chút).
  if (hit(0.15 * mDry)) push('rice', 1);
  if (hit(0.12 * mDry)) push('noodles', 1);
  if (hit(0.1 * mCoffee)) push('coffee', 1);
  if (hit(0.08)) push('beer', 1);
  if (hit(0.15)) push('nails', 2);
  if (hit(0.1)) push('rope', 1);
  if (hit(0.12)) push('tape', 1);
  if (hit(0.1)) push('thread', 1);
  if (hit(0.12)) push('lighter', 1);
  if (hit(0.08 * mElec)) push('flashlight', 1);
  if (hit(0.1 * mMeds)) push('painkillers', 1);
  if (hit(0.1 * mMeds)) push('vitamins', 1);
  // UI đợt 6 — bông cồn khử trùng trong tủ thuốc nhà dân (cùng tỉ lệ
  // thuốc tây thường: 10% × hệ số tủ thuốc).
  if (hit(0.1 * mMeds)) push('alcohol', 1);
  // Đợt 15 — panic: thuốc tâm thần trong tủ thuốc nhà dân (chẹn beta
  // là hàng nhà thuốc nên cùng tỉ lệ thuốc tây thường; thuốc ngủ /
  // chống trầm cảm hiếm hơn một chút).
  if (hit(0.08 * mMeds)) push('betablockers', 1);
  if (hit(0.06 * mMeds)) push('sleeping_pills', 1);
  if (hit(0.06 * mMeds)) push('antidepressants', 1);
  // Đợt 6-herbal: thuốc thảo dược trong tủ thuốc nhà dân (tỉ lệ
  // thấp hơn thuốc tây — đồ tự chế, không phải hàng nhà thuốc).
  if (hit(0.06 * mMeds)) push('herbal_painkiller', 1);
  if (hit(0.06 * mMeds)) push('herbal_bandage', 1);
  if (hit(0.12)) push('hammer', 1);
  if (hit(0.1)) push('screwdriver', 1);
  if (hit(0.1)) push('wrench', 1);
  // feat-carparts: bugi / bóng đèn pha lác đác trong loot chung.
  if (hit(0.04)) push('spark_plug', 1);
  if (hit(0.03)) push('headlight_bulb', 1);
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
  // Đợt 16 — moodstats: báo/tạp chí đọc giải trí — lục được ở
  // tủ/kệ/bàn như thuốc lá (đủ thường để có cái mà đọc).
  if (rnd() < 0.12) push('newspaper', 1);
  if (rnd() < 0.08) push('magazine', 1);
  // loop5-trader: thuốc lá là hàng barter — lục được ở tủ/kệ/bàn để
  // có cái mà trả cho thương nhân lang thang.
  if (rnd() < 0.08) push('cigarettes', 1 + (rnd() < 0.3 ? 1 : 0));
  // loop7-seasonal: Tết (ngày 45–55) — tủ NHÀ DÂN roll thêm đồ Tết.
  // Cốp xe ('trunk') không phải tủ nhà nên không có bánh chưng.
  // Ngoài tuần Tết các tỉ lệ này = 0 (check_seasonal3d pin).
  if (isTetDay(day) && lootKind !== 'trunk') {
    if (hit(0.4)) push('banh_chung', 1);
    if (hit(0.35)) push('mut_tet', 1);
    if (hit(0.25)) push('li_xi', 1);
  }
  // Safety net (unreachable in practice: every kind above guarantees
  // at least one item, and the common rolls almost always add more).
  if (out.length === 0) push('cloth', 1);
  return out;
}

/** Refill roll: same table at 60% (2D GĐ13 LOOT_REFILL_QTY).
 *  loop7-seasonal: the refill day decides the season — a refill
 *  observed in June rolls hot-season weights even if the first
 *  loot was in January (openContainerLoot passes `today`). */
export function rollContainerLootRefill(
  lootKind: string,
  lucky: boolean,
  rnd: () => number = Math.random,
  day = 1,
  /** Lưới điện quận còn không — xem rollContainerLoot. */
  powered = true,
  /** Loại tòa nhà chứa tủ — xem rollContainerLoot. */
  buildingCat = '',
  /** Kind POI gần nhất — xem rollContainerLoot. */
  poiKind = '',
): LootStack[] {
  return rollContainerLoot(lootKind, lucky, rnd, LOOT_REFILL_SCALE, day, powered, buildingCat, poiKind);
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
  /** Lưới điện quận còn không (power3d.gridOn) — xem rollContainerLoot. */
  powered = true,
  /** Loại tòa nhà chứa tủ — xem rollContainerLoot. */
  buildingCat = '',
  /** Kind POI gần nhất — xem rollContainerLoot. */
  poiKind = '',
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
      // loop7-seasonal: refill rolls with TODAY's season, not the
      // season of the first loot.
      const refill = rollContainerLootRefill(lootKind, lucky, rnd, today, powered, buildingCat, poiKind);
      contents.set(key, refill);
      lastLootedDay.delete(key);
      return { items: refill, outcome: 'refill', daysLeft: 0 };
    }
    return { items: cached, outcome: 'leftovers', daysLeft: st.state === 'waiting' ? st.daysLeft : 0 };
  }
  if (st.state === 'waiting') return { items: [], outcome: 'waiting', daysLeft: st.daysLeft };
  if (st.state === 'due') {
    const refill = rollContainerLootRefill(lootKind, lucky, rnd, today, powered, buildingCat, poiKind);
    contents.set(key, refill);
    lastLootedDay.delete(key);
    return { items: refill, outcome: 'refill', daysLeft: 0 };
  }
  const fresh = rollContainerLoot(lootKind, lucky, rnd, 1, today, powered, buildingCat, poiKind);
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
// / painkillers / battery (pin AA) / bandage / alcohol / flashlight — KHÔNG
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
  push('alcohol', 1); // UI đợt 6 — bông cồn khử trùng trong thùng tiếp tế
  if (rnd() < 0.5) push('painkillers', 1);
  if (rnd() < 0.25) push('flashlight', 1);
  if (rnd() < 0.25) push('coffee', 1);
  // Huyết thanh Knox: đúng 5% mỗi thùng (Monte Carlo ở
  // scripts/check_supplydrop3d.mjs).
  if (rnd() < 0.05) push('knox_serum', 1);
  return out;
}

// --- Container [E] entry (S6a) ------------------------------------------------
// S6a: entry 'container' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerContainerInteracts) — thay cho entry inline trong
// registerAllInteracts() + act mở modal loot tủ ở main3d.ts.
// Logic giữ nguyên từng nhánh: prompt hiện countdown hồi loot
// 7 ngày khi tủ trống (trừ khi còn đồ thừa), [E] mở modal loot
// với key theo tầng (containerKeyForFloor). Mọi thứ main3d sở
// hữu (interior đang đứng, cache loot, modal) đi qua
// ContainerInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic tủ cần từ thế giới game — main3d bind 1 lần ở
 *  boot (containerHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryContainerInteract3D mà không cần browser. */
export interface ContainerInteractHost {
  /** Tủ trong nhà gần nhất trong 2.8m (findNearestIndoorContainer
   *  ở main3d), null nếu không có. */
  nearestContainer(): { bIdx: number; fIdx: number; label: string; lootKind: string; d: number } | null;
  /** Key loot của tủ (containerKeyForFloor: zone + tầng hiện tại). */
  containerKey(bIdx: number, fIdx: number): string;
  /** Số món còn thừa trong cache loot của tủ (chưa lấy hết). */
  containerLeftovers(key: string): number;
  /** Trạng thái hồi loot của tủ (fresh/waiting/due + số ngày còn). */
  containerLootState(key: string, day: number): { state: ContainerLootState; daysLeft: number };
  /** Mở modal loot tủ (openLootModal ở main3d). */
  openContainer(key: string, label: string, lootKind: string, bIdx: number, fIdx: number): void;
}

/** Hành động [E] của tủ — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã mở modal loot;
 *  false khi không có tủ ở đây. */
export function tryContainerInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.container;
  if (!host) return false;
  const furn = host.nearestContainer();
  if (!furn) return false;
  host.openContainer(host.containerKey(furn.bIdx, furn.fIdx), furn.label, furn.lootKind, furn.bIdx, furn.fIdx);
  return true;
}

/** Đăng ký entry 'container' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 40, radius 2.8, group
 *  'container', tieBreak 'nearest' — giữ nguyên band
 *  container/door (pickBandWinner trong interact3d.ts không đổi:
 *  cửa gần hơn thì cửa thắng, không thì tủ, không thì thùng). */
export function registerContainerInteracts(): void {
  registerInteract({
    id: 'container', priority: 40, group: 'container', radius: 2.8, tieBreak: 'nearest',
    find: (ctx) => {
      const f = ctx.container?.nearestContainer();
      if (!f) return null;
      return { id: `container:${f.bIdx}:${f.fIdx}`, dist: f.d, data: f };
    },
    prompt: (_t, ctx) => {
      const host = ctx.container;
      if (!host) return null;
      const nearF = host.nearestContainer();
      if (!nearF) return null;
      // loop5-lootrespawn: a looted container shows its refill
      // countdown in the prompt instead of a bare "loot" hint —
      // unless it still holds leftovers (half-looted), which stay
      // lootable until the 7 days are up and the refill replaces them.
      const fKey = host.containerKey(nearF.bIdx, nearF.fIdx);
      const hasLeftovers = host.containerLeftovers(fKey) > 0;
      const st = host.containerLootState(fKey, ctx.day);
      return !hasLeftovers && st.state === 'waiting'
        ? `📦 ${nearF.label} (trống — loot hồi sau ${st.daysLeft} ngày)`
        : `📦 [E] Lục ${nearF.label}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryContainerInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `lootedContainers` + `containerLoot` (sổ loot — ngày lục
// cuối + roll hiện tại từng tủ) sống ở đây, đăng ký ở boot trong
// main3d.ts (registerLootSave) — thay cho payload inline trong
// saveGame + khối restore trong loadZone. Sổ này KHÔNG bị loadZone
// wipe (key đã tag zone) — chỉ nhân vật mới mới xóa.
export interface LootSaveHost {
  lootedDays(): Map<string, number>;
  setLootedDays(m: Map<string, number>): void;
  lootCache(): Map<string, LootStack[]>;
  setLootCache(m: Map<string, LootStack[]>): void;
}
export function registerLootSave(): void {
  registerSaveFragment({
    id: 'loot', keys: ['lootedContainers', 'containerLoot'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.loot!;
      return {
        lootedContainers: [...h.lootedDays().entries()],
        containerLoot: [...h.lootCache().entries()].filter(([, items]) => items.length > 0),
      };
    },
    restore: (data, ctx) => {
      const h = ctx.loot!;
      h.setLootedDays(parseLootedDays(data.lootedContainers));
      h.setLootCache(parseContainerLoot(data.containerLoot));
    },
  });
}
