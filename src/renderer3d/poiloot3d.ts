// Loot theo POI gần nhất (đợt 20, bước 2 sau poimap đợt 19): tủ trong
// vòng POI_LOOT_RADIUS_M quanh 1 POI thì roll thêm đồ theo kind POI
// (bệnh viện → thuốc/băng, hiệu thuốc → thuốc, quán ăn → đồ ăn...).
// Đợt 19 mới chỉ hiện dấu POI lên bản đồ [M], chưa nối loot — grep
// `nearestPoi` = 0 hit, các kind pharmacy/restaurant/supermarket/
// cafe/atm = 0 hit gameplay. Nay nối: lúc mở tủ, main3d tính kind
// của POI gần nhất từ centroid tòa nhà chứa tủ (brute-force ≤ 2.463
// POI/quận, 1 lần/mở tủ — đủ rẻ, không cần spatial index POI mới)
// rồi truyền vào rollContainerLoot (loot3d.ts).
//
// File thuần (không THREE/DOM) để node-check được từ
// scripts/check_poiloot3d.mjs. Mọi id trong bảng đều phải có trong
// catalog 3D (main3d.ts ITEMS) — check đối chiếu từng id.
//
// Bảng ánh xạ (parent chốt đợt 20):
//   hospital → thuốc/băng; pharmacy → thuốc; restaurant/cafe → đồ
//   ăn/uống; supermarket → đồ ăn/đồ gia dụng; school → sách/văn
//   phòng phẩm; fuel → phụ tùng xe/xăng; police → đạn/vũ khí (tỉ lệ
//   nhỏ); market → hỗn hợp; atm → TIỀN MẶT — NHƯNG catalog 3D không
//   có item tiền nào (grep 'cash'/'money' = 0 hit) nên kind atm
//   KHÔNG có trong bảng (bỏ qua, không roll tiền giả).
//   'market' cũng không có POI nào trong map JSON (0/4 quận) — kind
//   chợ thật là 'marketplace' (15 POI, anchor chợ phiên) nên bảng
//   map cả hai kind về cùng 1 nhóm hỗn hợp; 'market' giữ lại phòng
//   khi dữ liệu map sau này có kind này.
//
// Mỗi nhóm có 2 phần (theo mẫu "tối thiểu theo chủ đề" sẵn có trong
// rollContainerLoot — tủ bếp luôn ≥ 1 đồ ăn, tủ quần áo luôn ≥ 1
// vải): `guaranteed` — roll mới/refill LUÔN có đúng 1 món trong
// nhóm (chọn bằng rnd(), không qua hit() nên refill 60% vẫn giữ);
// `extra` — mỗi món roll thêm với tỉ lệ riêng (qua hit() nên refill
// scale 0.6 như mọi roll thường). Tủ xa mọi POI (hoặc kind không
// trong bảng) thì roll như cũ — không đổi hành vi cũ.

/** POI gần nhất trong vòng này (m) tính từ centroid tòa nhà chứa
 *  tủ thì đổi loot tủ. 40m ≈ 1 mặt phố + nhà đối diện. */
export const POI_LOOT_RADIUS_M = 40;

/** Một món loot thêm theo POI: id catalog 3D + số lượng + tỉ lệ
 *  roll thêm (0–1, qua hit() nên refill ×0.6). */
export interface PoiLootExtra {
  id: string;
  qty: number;
  p: number;
}

/** Nhóm loot của 1 kind POI: 1 món bảo đảm + các món roll thêm. */
export interface PoiLootBoost {
  /** Roll mới/refill luôn có đúng 1 món trong nhóm này (chọn ngẫu
   *  nhiên bằng rnd()). */
  guaranteed: { id: string; qty: number }[];
  /** Mỗi món roll thêm với tỉ lệ riêng. */
  extra: PoiLootExtra[];
}

/** Bảng ánh xạ kind POI → nhóm loot (parent chốt đợt 20; xem
 *  header về atm/market/marketplace). */
export const POI_LOOT_BOOSTS: Readonly<Record<string, PoiLootBoost>> = {
  hospital: {
    guaranteed: [
      { id: 'bandage', qty: 1 },
      { id: 'painkillers', qty: 1 },
      { id: 'antibiotic', qty: 1 },
      { id: 'alcohol', qty: 1 },
      { id: 'vitamins', qty: 1 },
    ],
    extra: [
      { id: 'bandage', qty: 1, p: 0.35 },
      { id: 'painkillers', qty: 1, p: 0.3 },
      { id: 'antibiotic', qty: 1, p: 0.2 },
      { id: 'alcohol', qty: 1, p: 0.25 },
      { id: 'vitamins', qty: 1, p: 0.25 },
      { id: 'herbal_bandage', qty: 1, p: 0.15 },
      { id: 'betablockers', qty: 1, p: 0.1 },
    ],
  },
  pharmacy: {
    guaranteed: [
      { id: 'painkillers', qty: 1 },
      { id: 'vitamins', qty: 1 },
      { id: 'antibiotic', qty: 1 },
      { id: 'alcohol', qty: 1 },
      { id: 'betablockers', qty: 1 },
      { id: 'sleeping_pills', qty: 1 },
      { id: 'antidepressants', qty: 1 },
    ],
    extra: [
      { id: 'painkillers', qty: 1, p: 0.4 },
      { id: 'vitamins', qty: 1, p: 0.35 },
      { id: 'antibiotic', qty: 1, p: 0.25 },
      { id: 'alcohol', qty: 1, p: 0.3 },
      { id: 'betablockers', qty: 1, p: 0.15 },
      { id: 'sleeping_pills', qty: 1, p: 0.1 },
      { id: 'antidepressants', qty: 1, p: 0.1 },
      { id: 'herbal_painkiller', qty: 1, p: 0.1 },
    ],
  },
  restaurant: {
    guaranteed: [
      { id: 'canned_food', qty: 1 },
      { id: 'water_bottle', qty: 1 },
      { id: 'rice', qty: 1 },
      { id: 'noodles', qty: 1 },
      { id: 'coffee', qty: 1 },
      { id: 'beer', qty: 1 },
      { id: 'bread', qty: 1 },
    ],
    extra: [
      { id: 'canned_food', qty: 1, p: 0.4 },
      { id: 'water_bottle', qty: 1, p: 0.4 },
      { id: 'rice', qty: 1, p: 0.3 },
      { id: 'noodles', qty: 1, p: 0.3 },
      { id: 'coffee', qty: 1, p: 0.25 },
      { id: 'beer', qty: 1, p: 0.2 },
      { id: 'bread', qty: 1, p: 0.25 },
      { id: 'rice_noodles', qty: 1, p: 0.2 },
    ],
  },
  cafe: {
    guaranteed: [
      { id: 'coffee', qty: 1 },
      { id: 'water_bottle', qty: 1 },
      { id: 'bread', qty: 1 },
      { id: 'canned_food', qty: 1 },
    ],
    extra: [
      { id: 'coffee', qty: 1, p: 0.5 },
      { id: 'water_bottle', qty: 1, p: 0.3 },
      { id: 'bread', qty: 1, p: 0.3 },
      { id: 'beer', qty: 1, p: 0.15 },
    ],
  },
  supermarket: {
    guaranteed: [
      { id: 'canned_food', qty: 1 },
      { id: 'water_bottle', qty: 1 },
      { id: 'rice', qty: 1 },
      { id: 'noodles', qty: 1 },
      { id: 'cloth', qty: 1 },
      { id: 'salt', qty: 1 },
    ],
    extra: [
      { id: 'canned_food', qty: 1, p: 0.4 },
      { id: 'water_bottle', qty: 1, p: 0.4 },
      { id: 'rice', qty: 1, p: 0.35 },
      { id: 'noodles', qty: 1, p: 0.3 },
      { id: 'salt', qty: 1, p: 0.2 },
      { id: 'coffee', qty: 1, p: 0.2 },
      { id: 'beer', qty: 1, p: 0.15 },
      { id: 'cloth', qty: 1, p: 0.25 },
      { id: 'tape', qty: 1, p: 0.15 },
    ],
  },
  school: {
    guaranteed: [{ id: 'skill_book', qty: 1 }],
    extra: [
      { id: 'skill_book', qty: 1, p: 0.4 },
      { id: 'cloth', qty: 1, p: 0.2 },
      { id: 'plank', qty: 1, p: 0.2 },
      { id: 'thread', qty: 1, p: 0.15 },
      { id: 'tape', qty: 1, p: 0.15 },
      { id: 'nails', qty: 2, p: 0.15 },
    ],
  },
  fuel: {
    guaranteed: [
      { id: 'fuel', qty: 1 },
      { id: 'spark_plug', qty: 1 },
      { id: 'car_tire', qty: 1 },
      { id: 'car_battery', qty: 1 },
      { id: 'brake_pads', qty: 1 },
      { id: 'headlight_bulb', qty: 1 },
    ],
    extra: [
      { id: 'fuel', qty: 1, p: 0.25 },
      { id: 'spark_plug', qty: 1, p: 0.3 },
      { id: 'headlight_bulb', qty: 1, p: 0.25 },
      { id: 'car_tire', qty: 1, p: 0.15 },
      { id: 'car_battery', qty: 1, p: 0.15 },
      { id: 'brake_pads', qty: 1, p: 0.2 },
      { id: 'wrench', qty: 1, p: 0.2 },
    ],
  },
  police: {
    guaranteed: [
      { id: 'ammo9', qty: 5 },
      { id: 'shells', qty: 2 },
      { id: 'bat', qty: 1 },
    ],
    extra: [
      { id: 'ammo9', qty: 5, p: 0.3 },
      { id: 'shells', qty: 2, p: 0.2 },
      { id: 'bat', qty: 1, p: 0.15 },
      { id: 'pistol', qty: 1, p: 0.04 },
      { id: 'shotgun', qty: 1, p: 0.02 },
    ],
  },
  market: {
    guaranteed: [
      { id: 'canned_food', qty: 1 },
      { id: 'water_bottle', qty: 1 },
      { id: 'cloth', qty: 1 },
      { id: 'rice', qty: 1 },
      { id: 'coffee', qty: 1 },
      { id: 'salt', qty: 1 },
    ],
    extra: [
      { id: 'canned_food', qty: 1, p: 0.3 },
      { id: 'water_bottle', qty: 1, p: 0.3 },
      { id: 'rice', qty: 1, p: 0.25 },
      { id: 'cloth', qty: 1, p: 0.2 },
      { id: 'coffee', qty: 1, p: 0.15 },
      { id: 'salt', qty: 1, p: 0.15 },
      { id: 'cigarettes', qty: 1, p: 0.1 },
    ],
  },
  // Kind chợ thật trong map JSON là 'marketplace' (15 POI — anchor
  // chợ phiên, xem market3d.ts); 'market' không có POI nào nhưng
  // giữ trong bảng phòng dữ liệu sau này đổi kind.
  marketplace: {
    guaranteed: [
      { id: 'canned_food', qty: 1 },
      { id: 'water_bottle', qty: 1 },
      { id: 'cloth', qty: 1 },
      { id: 'rice', qty: 1 },
      { id: 'coffee', qty: 1 },
      { id: 'salt', qty: 1 },
    ],
    extra: [
      { id: 'canned_food', qty: 1, p: 0.3 },
      { id: 'water_bottle', qty: 1, p: 0.3 },
      { id: 'rice', qty: 1, p: 0.25 },
      { id: 'cloth', qty: 1, p: 0.2 },
      { id: 'coffee', qty: 1, p: 0.15 },
      { id: 'salt', qty: 1, p: 0.15 },
      { id: 'cigarettes', qty: 1, p: 0.1 },
    ],
  },
} as const;

/** Nhóm loot của 1 kind POI, null khi kind không có trong bảng
 *  (vd 'atm' — không có item tiền trong catalog — hay kind lạ). */
export function poiLootBoost(kind: string): PoiLootBoost | null {
  return (POI_LOOT_BOOSTS as Readonly<Record<string, PoiLootBoost>>)[kind] ?? null;
}

/** Kind của POI gần nhất (chỉ tính kind có trong bảng loot) trong
 *  vòng `radius` (m) quanh (x, z) — map x -> world x, map y ->
 *  world z như fuelStationsForZone. Brute-force qua toàn bộ POI
 *  quận (≤ 2.463), 1 lần/mở tủ — đủ rẻ, không cần spatial index
 *  POI mới. Trả '' khi không có POI nào trong bán kính (roll như
 *  cũ). Hòa khoảng cách thì POI đứng trước trong JSON thắng
 *  (so sánh `<` nghiêm ngặt). */
export function nearestPoiKind(
  pois: readonly { x: number; y: number; kind: string }[] | null | undefined,
  x: number,
  z: number,
  radius: number = POI_LOOT_RADIUS_M,
): string {
  if (!pois || !Array.isArray(pois) || radius <= 0) return '';
  let bestKind = '';
  let bestD2 = Infinity;
  const r2 = radius * radius;
  for (const p of pois) {
    if (!poiLootBoost(p.kind)) continue;
    const dx = p.x - x;
    const dz = p.y - z;
    const d2 = dx * dx + dz * dz;
    // Đúng 40m vẫn tính là "trong vòng" (<=); hòa khoảng cách thì
    // POI đứng trước trong JSON thắng (so sánh `<` nghiêm ngặt).
    if (d2 <= r2 && d2 < bestD2) {
      bestD2 = d2;
      bestKind = p.kind;
    }
  }
  return bestKind;
}
