// streetlife3d.ts — Đợt 16: đèn giao thông + cột/dây điện + sao/trăng
// ban đêm + NPC sống sót tuần tra quanh điểm hẹn.
// Pure module, no THREE/DOM/Math.random — để node-check được như các
// module thuần khác. Plan thật nằm trong planStreetDetails (cityMesh.ts,
// nơi có RoadGrid/BuildingGrid/ngã rẽ); module này giữ hằng số, kiểu
// dữ liệu, pha đèn, vị trí sao/trăng và mục tiêu tuần tra của NPC.
//
// Hiện trạng trước đợt này (đo trên master cd2a49aa):
// - grep `traffic|đèn giao thông` = 0: ngã tư không có đèn nào.
// - grep `pole|cột điện|powerline|dây điện` trong cityMesh.ts = 0:
//   phố không có cột/dây điện.
// - grep `stars|starfield|moon` trong main3d.ts/cityMesh.ts = 0: trời
//   đêm chỉ có fog đậm + đèn đường (cityMesh.ts có cột đèn đường).
// - NPC đồng hành (world3d.ts, 3 người/quận) đứng yên 1 chỗ khi chưa
//   chiêu mộ — update chỉ di chuyển NPC đã recruited.
// Đợt này lấp đúng 4 khoảng trống đó, KHÔNG đổi dữ liệu map JSON gốc
// (đặt props lúc build scene từ hash/dữ liệu map, load lại y hệt),
// KHÔNG đổi logic NPC khác (barter/chiêu mộ/bắn zombie giữ nguyên).

import { mulberry32 } from '../iso';

// --- Đèn giao thông ----------------------------------------------------------

/** Chu kỳ đèn giao thông theo phút game: xanh 20' → vàng 5' → đỏ 20'
 *  (45'/chu kỳ ≈ 7,5 giây thật ở tốc độ 1× — đủ thấy đèn đổi màu mà
 *  không đứng chờ lâu; không đồng bộ với xe vì xe đỗ không chạy). */
export const TRAFFIC_LIGHT_CYCLE_MIN = 45;
export const TRAFFIC_GREEN_MIN = 20;
export const TRAFFIC_YELLOW_MIN = 5;
/** Đỏ = 45 − 20 − 5 = 20 phút game. */
export const TRAFFIC_RED_MIN = TRAFFIC_LIGHT_CYCLE_MIN - TRAFFIC_GREEN_MIN - TRAFFIC_YELLOW_MIN;

export type TrafficPhase = 'green' | 'yellow' | 'red';

/** Pha đèn tại phút game `gameMinutes` (âm vẫn đúng nhờ modulo). */
export function trafficLightPhase(gameMinutes: number): TrafficPhase {
  const m = ((Math.floor(gameMinutes) % TRAFFIC_LIGHT_CYCLE_MIN) + TRAFFIC_LIGHT_CYCLE_MIN) % TRAFFIC_LIGHT_CYCLE_MIN;
  if (m < TRAFFIC_GREEN_MIN) return 'green';
  if (m < TRAFFIC_GREEN_MIN + TRAFFIC_YELLOW_MIN) return 'yellow';
  return 'red';
}

/** Màu bóng đèn: sáng (đang bật) / mờ (đang tắt) — InstancedMesh đổi
 *  instanceColor theo phase, chỉ chạm GPU khi phase đổi. */
export const TRAFFIC_LAMP_LIT = { red: 0xff2a1a, yellow: 0xffc21a, green: 0x2aff5a } as const;
export const TRAFFIC_LAMP_DIM = { red: 0x3a0d0a, yellow: 0x3a2c08, green: 0x0a2a12 } as const;
/** Chiều cao cột đèn giao thông + vị trí 3 bóng (đỏ trên, vàng giữa,
 *  xanh dưới — như đèn thật). */
export const TRAFFIC_POLE_H = 5.0;
export const TRAFFIC_LAMP_Y = { red: 5.55, yellow: 5.25, green: 4.95 } as const;
/** Tối đa đèn giao thông mỗi quận (chỉ ngã tư lớn). */
export const TRAFFIC_LIGHT_MAX = 24;
/** Ngã tư "lớn": ≥ 2 đường rộng (halfW ≥ 3, tức w ≥ 6) gặp nhau, hoặc
 *  1 đường rất rộng (halfW ≥ 4.5, tức w ≥ 9). */
export const TRAFFIC_MIN_HALF_W = 3;
export const TRAFFIC_MIN_WIDE_ROADS = 2;
export const TRAFFIC_MIN_MAX_HALF_W = 4.5;
/** Cột đèn đứng ở góc ngã tư: điểm trên tia phân giác phải cách mỗi
 *  tim đường halfW + 0.6m (ngoài làn + vỉa hè) — xem
 *  trafficLightCorners. */
export const TRAFFIC_CORNER_OFFSET = 0.6;

/** Vị trí + hướng mặt của 1 cột đèn giao thông (ux/uz = hướng mặt đèn
 *  ra đường lớn nhất tại ngã tư; halfW = nửa rộng đường đó). */
export interface TrafficLightSpot {
  x: number; z: number;
  ux: number; uz: number;
  halfW: number;
}

/** Chấm điểm 1 ngã tư: đếm đường rộng gặp nhau + nửa rộng lớn nhất +
 *  hướng đường rộng nhất (để đèn quay mặt ra đó). */
export interface JunctionScore {
  x: number; z: number;
  /** Số đường rộng (halfW ≥ 3) có đỉnh trong 4m. */
  wideRoads: number;
  /** Nửa rộng lớn nhất trong các đường chạm ngã tư. */
  maxHalfW: number;
  /** Hướng đường rộng nhất (đơn vị). */
  ux: number; uz: number;
  /** Điểm chấm: 10/đường rộng + maxHalfW (ngã tư càng lớn càng cao). */
  score: number;
}

export function scoreJunctions(
  junctions: readonly { x: number; z: number }[],
  roads: readonly { pts: [number, number][]; w?: number }[],
): JunctionScore[] {
  const out: JunctionScore[] = [];
  for (const j of junctions) {
    let wideRoads = 0;
    let maxHalfW = 0;
    let ux = 1, uz = 0;
    let bestLen = -1;
    for (const r of roads) {
      const halfW = Math.max(0.9, (r.w ?? 6) * 0.5);
      // Đường chạm ngã tư khi có đỉnh trong 4m (findJunctions gộp
      // đỉnh kề < 2m nên 4m bắt chắc cả 2 phía của ngã rẽ).
      let touches = false;
      let segLen = 0;
      let segUx = 1, segUz = 0;
      const pts = r.pts ?? [];
      for (let i = 0; i < pts.length; i++) {
        const [px, pz] = pts[i];
        if (Math.hypot(px - j.x, pz - j.z) < 4) {
          touches = true;
          // Hướng đoạn dài nhất kề đỉnh chạm (để đèn quay mặt ra đó).
          for (const k of [i - 1, i]) {
            if (k < 0 || k + 1 >= pts.length) continue;
            const [ax, az] = pts[k];
            const [bx, bz] = pts[k + 1];
            const len = Math.hypot(bx - ax, bz - az);
            if (len > segLen) {
              segLen = len;
              segUx = (bx - ax) / (len || 1);
              segUz = (bz - az) / (len || 1);
            }
          }
          break;
        }
      }
      if (!touches) continue;
      if (halfW > maxHalfW) maxHalfW = halfW;
      if (halfW >= TRAFFIC_MIN_HALF_W) wideRoads++;
      if (segLen > bestLen) { bestLen = segLen; ux = segUx; uz = segUz; }
    }
    out.push({ x: j.x, z: j.z, wideRoads, maxHalfW, ux, uz, score: wideRoads * 10 + maxHalfW });
  }
  return out;
}

/** Ngã tư `s` có phải ngã tư lớn không (đủ tiêu chuẩn đặt đèn). */
export function isBigJunction(s: JunctionScore): boolean {
  return s.wideRoads >= TRAFFIC_MIN_WIDE_ROADS || s.maxHalfW >= TRAFFIC_MIN_MAX_HALF_W;
}

/** Vị trí góc đặt cột đèn cho 1 ngã tư (theo thứ tự ưu tiên: góc mở
 *  nhất trước). Tính từ tia đường thật: cột đứng trên tia phân giác
 *  giữa 2 tia đường kề nhau, đủ xa để ngoài cả 2 làn xe — đặt theo
 *  góc hash bừa (như bản đầu) thì cột rơi giữa làn xe và bị
 *  clearOfRoad loại ~99% (đo: 254 ngã tư lớn Hoàng Cầu chỉ đặt được
 *  1 cột). Góc nhọn < 25° thì bỏ qua (cột phải lùi quá xa).
 *  `faceUx/faceUz` là hướng mặt đèn (đường rộng nhất, từ
 *  scoreJunctions) — cột nào cũng quay mặt ra đó. */
export interface TrafficLightCorner {
  x: number; z: number;
  ux: number; uz: number;
  halfW: number;
}

export function trafficLightCorners(
  j: { x: number; z: number },
  roads: readonly { pts: [number, number][]; w?: number }[],
  faceUx: number,
  faceUz: number,
): TrafficLightCorner[] {
  // Thu tia đường: mỗi đoạn kề đỉnh chạm cho 1 tia hướng ra khỏi
  // ngã tư (từ đỉnh chạm đi về phía đầu kia của đoạn).
  const rays: { ux: number; uz: number; halfW: number }[] = [];
  let maxHalfW = 0;
  for (const r of roads) {
    const halfW = Math.max(0.9, (r.w ?? 6) * 0.5);
    const pts = r.pts ?? [];
    for (let i = 0; i < pts.length; i++) {
      if (Math.hypot(pts[i][0] - j.x, pts[i][1] - j.z) >= 4) continue;
      if (halfW > maxHalfW) maxHalfW = halfW;
      for (const k of [i - 1, i]) {
        if (k < 0 || k + 1 >= pts.length) continue;
        const [ax, az] = pts[k];
        const [bx, bz] = pts[k + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        // Đỉnh chạm là pts[i]: tia đi về phía đầu còn lại của đoạn.
        const ox = k === i ? bx - pts[i][0] : ax - pts[i][0];
        const oz = k === i ? bz - pts[i][1] : az - pts[i][1];
        const ol = Math.hypot(ox, oz) || 1;
        rays.push({ ux: ox / ol, uz: oz / ol, halfW });
      }
      break;
    }
  }
  if (rays.length < 2 || maxHalfW <= 0) return [];
  // Sắp xếp theo góc + gộp tia gần song song (< 5° — cùng đường).
  rays.sort((a, b) => Math.atan2(a.uz, a.ux) - Math.atan2(b.uz, b.ux));
  const dedup: typeof rays = [];
  for (const r of rays) {
    const prev = dedup[dedup.length - 1];
    if (prev) {
      const dot = prev.ux * r.ux + prev.uz * r.uz;
      if (dot > Math.cos((5 * Math.PI) / 180)) {
        if (r.halfW > prev.halfW) dedup[dedup.length - 1] = r;
        continue;
      }
    }
    dedup.push(r);
  }
  if (dedup.length < 2) return [];
  const corners: { d: number; x: number; z: number }[] = [];
  for (let i = 0; i < dedup.length; i++) {
    const a = dedup[i];
    const b = dedup[(i + 1) % dedup.length];
    const aA = Math.atan2(a.uz, a.ux);
    let bA = Math.atan2(b.uz, b.ux);
    while (bA <= aA) bA += Math.PI * 2;
    const gap = bA - aA;
    // Góc kề > 150° nghĩa là các tia dồn 1 phía (ngã rẽ cụt méo) —
    // tia phân giác bên đó nằm giữa đường, bỏ qua.
    if (gap < (25 * Math.PI) / 180 || gap > (150 * Math.PI) / 180) continue;
    const bis = aA + gap / 2;
    const hw = Math.max(a.halfW, b.halfW);
    // Điểm trên tia phân giác cách mỗi tim đường d·sin(gap/2) — cần
    // > halfW + 0.6 (ngoài làn + vỉa hè) rồi +0.3 biên an toàn.
    const d = (hw + TRAFFIC_CORNER_OFFSET) / Math.sin(gap / 2) + 0.3;
    corners.push({ d, x: j.x + Math.cos(bis) * d, z: j.z + Math.sin(bis) * d });
  }
  corners.sort((a, b) => a.d - b.d);
  return corners.slice(0, 4).map((c) => ({ x: c.x, z: c.z, ux: faceUx, uz: faceUz, halfW: maxHalfW }));
}

/** Chọn ngã tư đặt đèn: chỉ ngã tư lớn, xếp theo điểm giảm dần
 *  (điểm bằng nhau thì x rồi z — deterministic), lấy tối đa
 *  TRAFFIC_LIGHT_MAX. */
export function pickTrafficLights(
  junctions: readonly { x: number; z: number }[],
  roads: readonly { pts: [number, number][]; w?: number }[],
): TrafficLightSpot[] {
  const scored = scoreJunctions(junctions, roads).filter(isBigJunction);
  scored.sort((a, b) => b.score - a.score || a.x - b.x || a.z - b.z);
  return scored.slice(0, TRAFFIC_LIGHT_MAX).map((s) => ({
    x: s.x, z: s.z, ux: s.ux, uz: s.uz, halfW: s.maxHalfW,
  }));
}

// --- Cột + dây điện ----------------------------------------------------------

/** Cột điện dọc lề đường chính, mỗi 30m, một phía/đoạn (hash chọn
 *  phía — như cột đèn đường xen kẽ nhưng cột điện chỉ 1 phía cho
 *  giống phố Hà Nội). */
export const POWER_POLE_SPACING = 30;
/** Tối đa cột điện mỗi quận. Đo trên map hiện tại: 712–900 cột/quận
 *  (3/4 quận chạm cap). Cap KHÔNG được đặt thấp: cap 120 cũ làm
 *  stride step ~10 → các cột cùng đoạn cách nhau ~300m nên dây nối
 *  được 0 nhịp (đo wires = 0). Cap 900 → stride step chỉ ~1.5–2,
 *  các cột cùng đoạn vẫn cách nhau ≤ 35m nên dây nối được 331–436
 *  nhịp/quận. Cột gộp vào mesh batched nên số cột không tốn draw
 *  call, chỉ ~24 tris/cột. */
export const POWER_POLE_MAX = 900;
/** Chỉ dựng cột ở đường chính w ≥ 5 (halfW ≥ 2.5 — ngõ hẹp không đủ
 *  chỗ cột + người đi bộ). */
export const POWER_POLE_MIN_HALF_W = 2.5;
/** Cột đứng ngoài mép đường 1.0m (bó vỉa 0.3m + 0.7m vỉa hè). */
export const POWER_POLE_OFFSET = 1.0;
/** Chiều cao cột điện (dây nối ở đỉnh, võng giữa nhịp 0.5m). */
export const POWER_POLE_H = 7.0;
/** Cột cách ngã rẽ ≥ 5m, cách cột khác ≥ 12m. */
export const POWER_POLE_MIN_JUNCTION = 5;
export const POWER_POLE_MIN_GAP = 12;
/** Dây chỉ nối 2 cột liên tiếp cùng đoạn khi nhịp ≤ 35m. */
export const POWER_WIRE_MAX_SPAN = 35;
/** Độ võng giữa nhịp dây (m). */
export const POWER_WIRE_SAG = 0.5;

/** 1 cột điện (ux/uz = hướng dọc đường — xà ngang vuông góc với nó). */
export interface PowerPole {
  x: number; z: number;
  ux: number; uz: number;
  /** Id đoạn đường chứa cột (để nối dây: chỉ nối cột cùng đoạn). */
  seg: number;
}

/** 1 nhịp dây điện nối đỉnh 2 cột (y đỉnh = POWER_POLE_H, võng
 *  POWER_WIRE_SAG ở giữa — render vẽ cong, plan chỉ giữ 2 đầu). */
export interface PowerWire {
  x1: number; z1: number;
  x2: number; z2: number;
}

/** Nối dây giữa các cột liên tiếp cùng đoạn (theo đúng thứ tự dọc
 *  đoạn), bỏ nhịp dài hơn POWER_WIRE_MAX_SPAN. Generic để không phụ
 *  thuộc kiểu PowerPole của cityMesh (tránh import vòng). */
export function connectPowerWires<T extends { x: number; z: number; seg: number }>(
  polesInOrder: readonly T[],
): PowerWire[] {
  const wires: PowerWire[] = [];
  for (let i = 0; i + 1 < polesInOrder.length; i++) {
    const a = polesInOrder[i];
    const b = polesInOrder[i + 1];
    if (a.seg !== b.seg) continue;
    if (Math.hypot(b.x - a.x, b.z - a.z) > POWER_WIRE_MAX_SPAN) continue;
    wires.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z });
  }
  return wires;
}

// --- Sao + trăng ban đêm -----------------------------------------------------

/** Sao: 400 điểm trên vòm trời bán kính 1100m, cao độ ≥ ~8.6°
 *  (y ≥ 165) để không chìm sau nhà; seed cố định nên bầu trời đêm
 *  nào cũng y hệt. Camera far = 1600 nên vòm 1100 vẫn trong tầm. */
export const STAR_COUNT = 400;
export const STAR_DOME_R = 1100;
export const STAR_MIN_Y = 165;
export const STAR_SEED = 2026;

/** Vị trí sao (tương đối tâm vòm = vị trí camera) — deterministic. */
export function starPositions(count: number = STAR_COUNT, seed: number = STAR_SEED): { x: number; y: number; z: number }[] {
  const rng = mulberry32(seed >>> 0);
  const out: { x: number; y: number; z: number }[] = [];
  while (out.length < count) {
    const a = rng() * Math.PI * 2;
    // y đều [0.15, 1] → phân bố đều trên dải vòm (không dồn đỉnh).
    const y = 0.15 + rng() * 0.85;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    out.push({
      x: Math.cos(a) * r * STAR_DOME_R,
      y: y * STAR_DOME_R,
      z: Math.sin(a) * r * STAR_DOME_R,
    });
  }
  return out;
}

/** Mặt trăng: hướng cố định đông-bắc, cao ~14° (THẤP — camera game
 *  nhìn xuống nên trăng cao 38° không bao giờ lọt khung hình: với
 *  phi tối đa 1.32 + dist 42, mép trên khung chỉ tới ~+11°; trăng
 *  14° lọt vào nửa trên khung khi ngửa camera (phi ~1.45). Sao ở
 *  vòm y≥165/R1100 (cao ≥ ~8.6°) cũng chỉ thấy ở dải trên khung.
 *  MOON_DIR đã gần như đơn vị (|v| ≈ 0.911 — moonPosition chuẩn
 *  hóa lại nên không cần đúng 1). */
export const MOON_DIR = { x: 0.62, y: 0.22, z: -0.63 } as const;
/** Khoảng cách trăng tới camera (trong far 1600, ngoài vòm sao để
 *  trăng luôn "sau" sao). */
export const MOON_DIST = 1250;
/** Kích thước đĩa trăng + quầng (m, trên mặt phẳng canvas texture). */
export const MOON_SIZE = 90;

/** Vị trí trăng (tương đối tâm vòm = vị trí camera). */
export function moonPosition(dist: number = MOON_DIST): { x: number; y: number; z: number } {
  const l = Math.hypot(MOON_DIR.x, MOON_DIR.y, MOON_DIR.z) || 1;
  return { x: (MOON_DIR.x / l) * dist, y: (MOON_DIR.y / l) * dist, z: (MOON_DIR.z / l) * dist };
}

// --- NPC sống sót tuần tra quanh điểm hẹn ------------------------------------

/** NPC chưa chiêu mộ đi lại trong vòng 4m quanh điểm spawn (điểm
 *  hẹn của họ) thay vì đứng yên 1 chỗ: tốc độ đi bộ, tới đích thì
 *  đứng chờ 2–6 giây rồi đi tiếp. Không ra đường lớn (đích trong
 *  vòng 4m, bước nào vướng nhà/nước thì bỏ qua chọn đích khác),
 *  không vào nhà, không động logic barter/chiêu mộ/bắn zombie. */
export const NPC_PATROL_RADIUS = 4;
export const NPC_PATROL_SPEED = 1.2;
export const NPC_PATROL_WAIT_MIN = 2;
export const NPC_PATROL_WAIT_MAX = 6;

/** Mục tiêu tuần tra thứ `step` của NPC thứ `npcIndex`: điểm đích
 *  (dx/dz tương đối điểm hẹn, đều trong đĩa bán kính 4m) + thời gian
 *  chờ khi tới đích. Deterministic theo (npcIndex, step) — load lại
 *  quận NPC đi đúng lộ trình cũ (không Math.random tại chỗ). */
export function patrolTargetFor(npcIndex: number, step: number): { dx: number; dz: number; waitSec: number } {
  const rng = mulberry32((((npcIndex + 1) * 1013 + step * 7919 + 0x5e57) >>> 0));
  const a = rng() * Math.PI * 2;
  // sqrt(rng) → điểm đều trên đĩa (không dồn tâm).
  const r = NPC_PATROL_RADIUS * Math.sqrt(rng());
  return {
    dx: Math.cos(a) * r,
    dz: Math.sin(a) * r,
    waitSec: NPC_PATROL_WAIT_MIN + rng() * (NPC_PATROL_WAIT_MAX - NPC_PATROL_WAIT_MIN),
  };
}
