// streetprops3d.ts — Đợt 15: cây vỉa hè + xe đỗ + thùng rác đường phố.
// Pure module, no THREE/DOM/Math.random — để node-check được như các
// module thuần khác. Plan thật nằm trong planStreetDetails (cityMesh.ts,
// nơi có RoadGrid/BuildingGrid/ngã rẽ); module này giữ hằng số, kiểu
// dữ liệu, bảng màu, kích thước xe và hàm gộp cây.
//
// Hiện trạng trước đợt này (đo trên master 94ef586):
// - Cây chỉ có trong công viên/hồ/scatter ngẫu nhiên (planCityDetails):
//   scatter TRÁNH đường (nearRoad) nên dọc vỉa hè không có cây nào.
// - Ghế đá/thùng rác chỉ ở hồ/công viên (planStreetDetails), không có
//   thùng rác nào dọc phố thường.
// - Chưa có xe đỗ nào: xe lái được spawn rời rạc (vehicles3d.ts,
//   ~22 xe/quận, ở tim đường), vỉa hè + lề đường trống trơn.
// Đợt này lấp đúng 3 khoảng trống đó, KHÔNG đổi dữ liệu map JSON gốc
// (đặt props lúc build scene từ seed/hash, load lại vẫn y hệt).

/** Cây vỉa hè: dọc lề đường chính, cách nhau 14m, xen kẽ 2 phía. */
export const STREET_TREE_SPACING = 14;
/** Tối đa cây vỉa hè mỗi quận (vượt thì lấy đều theo stride).
 *  Cap 900 ≈ mỗi ~4 ứng viên giữ 1 → cây mỗi ~45–55m dọc đường
 *  chính: đủ đọc là "phố có cây" mà không rối (cap 180 cũ lấy
 *  mỗi ~15 ứng viên → cây cách nhau ~200m, đường vẫn trống). */
export const STREET_TREE_MAX = 900;
/** Đường chính mới trồng cây vỉa hè: nửa rộng tối thiểu 2.5m (w >= 5). */
export const STREET_TREE_MIN_HALF_W = 2.5;
/** Cây đứng ngoài mép đường 1.1m (bó vỉa rộng 0.3m + 0.8m vỉa hè). */
export const STREET_TREE_OFFSET = 1.1;
/** Thân cây phải cách mọi tường nhà >= 1.5m (không chắn cửa ra vào). */
export const STREET_TREE_CLEARANCE = 1.5;
/** Cây cách ngã rẽ >= 6m (không chắn tầm nhìn rẽ). */
export const STREET_TREE_MIN_JUNCTION = 6;
/** Cây vỉa hè cách nhau >= 10m (cùng cây park/hồ/scatter >= 6m khi gộp). */
export const STREET_TREE_MIN_GAP = 10;
/** Khoảng trống quanh điểm spawn (tâm nhà) không trồng cây/xe đỗ. */
export const STREET_PROPS_SPAWN_CLEAR = 20;

/** Xe đỗ: dọc lề đường rộng, cách nhau 20m, song song lề đường. */
export const PARKED_CAR_SPACING = 20;
/** Tối đa xe đỗ mỗi quận (vượt thì lấy đều theo stride).
 *  Cap 450 ≈ mỗi ~5 ứng viên giữ 1 → xe mỗi ~100m dọc đường rộng:
 *  lác đác như phố thật (cap 50 cũ lấy mỗi ~40–70 ứng viên → xe
 *  cách nhau ~1km, gần như không bao giờ gặp xe đỗ). */
export const PARKED_CAR_MAX = 450;
/** Chỉ đỗ ở đường rộng: nửa rộng tối thiểu 3m (w >= 6, còn >= 3.5m
 *  làn chạy sau khi xe chiếm 1.9m lề đường). */
export const PARKED_CAR_MIN_HALF_W = 3;
/** Tâm xe cách tim đường halfW - 1.15m: xe 1.9m rộng chiếm từ
 *  halfW-2.1 tới halfW-0.2 — sát lề, giữa đường vẫn trống. */
export const PARKED_CAR_OFFSET = 1.15;
/** Xe đỗ cách ngã rẽ >= 10m (không chắn vạch sang đường). */
export const PARKED_CAR_MIN_JUNCTION = 10;
/** Xe đỗ cách nhau >= 12m dọc đường. */
export const PARKED_CAR_MIN_GAP = 12;

/** Đợt 45 dstruck — xe tải ĐỖ (trang trí, không loot/lái): hiếm hơn xe
 *  con — dọc lề đường rộng, cách nhau 100m, song song lề đường. */
export const PARKED_TRUCK_SPACING = 100;
/** Tối đa xe tải đỗ mỗi quận (vượt thì lấy đều theo stride).
 *  Cap 80 ≈ mỗi ~5 ứng viên giữ 1 → xe tải mỗi ~500m dọc đường rộng:
 *  lác đác như phố thật (xe tải đỗ ít hơn xe con nhiều — xe con cap
 *  450). */
export const PARKED_TRUCK_MAX = 80;
/** Chỉ đỗ ở đường rộng: nửa rộng tối thiểu 3m (w >= 6 — như xe con). */
export const PARKED_TRUCK_MIN_HALF_W = 3;
/** Tâm xe cách tim đường halfW - 1.35m: xe 2.3m rộng chiếm từ
 *  halfW-2.5 tới halfW-0.2 — sát lề, giữa đường vẫn trống. */
export const PARKED_TRUCK_OFFSET = 1.35;
/** Xe tải đỗ cách ngã rẽ >= 10m (không chắn vạch sang đường). */
export const PARKED_TRUCK_MIN_JUNCTION = 10;
/** Xe tải đỗ cách nhau >= 25m dọc đường (xe dài 6.5m); cách xe con
 *  đỗ >= 12m (PARKED_CAR_MIN_GAP — không đè lên xe đỗ). */
export const PARKED_TRUCK_MIN_GAP = 25;

/** Thùng rác đường phố: dọc lề đường chính, cách nhau 40m. */
export const STREET_BIN_SPACING = 40;
/** Tối đa thùng rác đường phố mỗi quận (chưa kể thùng ở hồ/công viên).
 *  Cap 150 ≈ mỗi ~6 ứng viên giữ 1 → thùng mỗi ~250m dọc phố
 *  (cap 30 cũ → thùng cách nhau ~1,3km, gần như không thấy). */
export const STREET_BIN_MAX = 150;
/** Thùng đứng ngoài mép đường 0.9m (sát bó vỉa). */
export const STREET_BIN_OFFSET = 0.9;
/** Thùng cách ngã rẽ >= 5m, cách thùng khác >= 8m. */
export const STREET_BIN_MIN_JUNCTION = 5;
export const STREET_BIN_MIN_GAP = 8;

/**
 * Bảng màu xe đỗ — Y HỆT CAR_COLORS của xe lái được (vehicles3d.ts):
 * xanh dương / đỏ / xanh đen / vàng / xanh lá / trắng. Xe đỗ chỉ là
 * trang trí nên không cần chìa/xăng/tình trạng, chỉ cần nhìn đúng
 * "xe Hà Nội" như xe lái được.
 */
export const PARKED_CAR_COLORS = [0x3b6ea5, 0xc0392b, 0x2c3e50, 0xd4ac0d, 0x2e7d52, 0xe8ecee] as const;

/**
 * Bảng màu xe tải đỗ — Y HỆT PARKED_CAR_COLORS (xe tải Hà Nội cũng
 * sơn các màu này; thân base xám nhạt tint như xe con).
 */
export const PARKED_TRUCK_COLORS = [0x3b6ea5, 0xc0392b, 0x2c3e50, 0xd4ac0d, 0x2e7d52, 0xe8ecee] as const;

/**
 * Kích thước xe tải đỗ — theo REPORT.md (mẫu Kia K250 thùng kín) +
 * `src/vehicles.ts` CAR_TYPES.truck (dài 6,5m, rộng 2,3m): plane
 * profile 6,5×2,98m (giữ aspect art, xem DS_TRUCK_SIZE), trước
 * 2,30×2,55m, sau 1,96×2,55m. Dùng cho check/autotest đối chiếu.
 */
export const PARKED_TRUCK_DIMS = {
  bodyW: 2.3, bodyL: 6.5,
  frontW: 2.3, frontH: 2.55, backW: 1.96, backH: 2.55, profileW: 6.5, profileH: 2.98,
} as const;

/**
 * Tán cây vỉa hè — Y HỆT CANOPY_COLORS của cây hiện có (cityMesh.ts):
 * 4 sắc xanh lá. Không dùng PHOENIX_RED (hoa phượng đỏ chỉ dành
 * riêng cho hàng cây ven hồ, B2).
 */
export const STREET_TREE_CANOPY_COLORS = [0x4a6a3a, 0x3f5f33, 0x55703f, 0x46663a] as const;

/**
 * Kích thước xe đỗ — Y HỆT buildCarMesh (vehicles3d.ts) + group y 0.14:
 * thân 1.9 rộng × 4.1 dài, cabin kính 1.68 × 2.0 lệch về sau 0.15,
 * nóc 1.62 × 1.88, 4 bánh (r 0.34, rộng 0.24) ở ±0.95 ngang / ±1.25
 * dọc, đèn pha trước ở +2.06. Dùng cho render batched (cityMesh 7b)
 * và cho check/autotest đối chiếu.
 */
export const PARKED_CAR_DIMS = {
  bodyW: 1.9, bodyL: 4.1, bodyYBot: 0.42, bodyYTop: 1.14,
  cabinW: 1.68, cabinL: 2.0, cabinYBot: 1.07, cabinYTop: 1.69, cabinBack: 0.15,
  roofW: 1.62, roofL: 1.88, roofYBot: 1.65, roofYTop: 1.75,
  wheelAcross: 0.95, wheelAlong: 1.25, wheelYBot: 0.14, wheelYTop: 0.82,
  headlightAlong: 2.06, headlightAcross: 0.62, headlightYBot: 0.75, headlightYTop: 0.93,
} as const;

/** Xe đỗ ven đường — loot được cốp (đợt 22 trunkloot, entry [E]
 *  priority 71), KHÔNG lái được (đợt sau quyết có cho lái không
 *  thì mới nối vào Vehicle3DManager). Không va chạm. */
export interface ParkedCar {
  x: number; z: number;
  /** Hướng đầu xe (đơn vị, song song lề đường). */
  ux: number; uz: number;
  /** Màu thân (1 trong PARKED_CAR_COLORS). */
  color: number;
  /** Nửa rộng đường nơi đỗ (m) — để check/autotest đối chiếu vị trí
   *  mà không cần tìm lại đoạn đường. */
  halfW: number;
  /** Độ lệch ngang có dấu khỏi tim đường (m): + là phía trái hướng
   *  đi của đoạn, - là phía phải. |lat| = halfW - PARKED_CAR_OFFSET. */
  lat: number;
}

/** Hex 0xRRGGBB -> [r, g, b] 0..1 (cho vertexColors của mesh batched). */
export function hexToRgb01(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/**
 * Gộp cây vỉa hè vào cây hiện có (park/hồ/scatter): cây mới phải cách
 * mọi cây đã có >= minDist (mặc định 6m — cùng luật lưới khoảng cách
 * của planCityDetails), và cách nhau cũng >= minDist. Trả danh sách
 * cây vỉa hè ĐƯỢC GIỮ (bỏ những cây đè tán cây cũ). Generic để không
 * phụ thuộc kiểu CityTreeSpot của cityMesh (tránh import vòng).
 */
export function mergeStreetTrees<T extends { x: number; z: number }>(
  existing: readonly T[],
  candidates: readonly T[],
  minDist = 6,
): T[] {
  const cell = minDist;
  const grid = new Map<number, T[]>();
  const key = (gx: number, gy: number): number => (gx + 4096) * 8192 + (gy + 4096);
  const add = (t: T): void => {
    const k = key(Math.floor(t.x / cell), Math.floor(t.z / cell));
    const list = grid.get(k);
    if (list) list.push(t);
    else grid.set(k, [t]);
  };
  for (const t of existing) add(t);
  const kept: T[] = [];
  for (const c of candidates) {
    const gx = Math.floor(c.x / cell), gy = Math.floor(c.z / cell);
    let ok = true;
    for (let ax = gx - 1; ax <= gx + 1 && ok; ax++) {
      for (let ay = gy - 1; ay <= gy + 1 && ok; ay++) {
        for (const o of grid.get(key(ax, ay)) ?? []) {
          if (Math.hypot(o.x - c.x, o.z - c.z) < minDist) { ok = false; break; }
        }
      }
    }
    if (!ok) continue;
    add(c);
    kept.push(c);
  }
  return kept;
}
