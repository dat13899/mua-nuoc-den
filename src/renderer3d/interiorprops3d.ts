// interiorprops3d.ts — Đợt 16: đồ nhỏ trang trí trong nhà + ván chắn
// cửa sổ (mesh thật). Pure module, no THREE/DOM/Math.random — để
// node-check được như streetprops3d.ts. Render (mesh gộp) nằm trong
// interior3d.ts; plan ở đây chỉ tính VỊ TRÍ + MÀU, deterministic theo
// seed (cùng seed -> cùng bố cục mọi lần load).
//
// Đồ nhỏ CHỈ trang trí: không loot được, không tương tác, không va
// chạm (nằm trên mặt đồ kê đã chặn sẵn) — đợt sau quyết có cho loot
// không thì mới nối vào loot/container. Ván chắn cửa sổ nối đúng
// trạng thái `windowBarricades` đã có trong save (1..2 ván/nhà).

import { mulberry32 } from '../iso';
import type { Furniture } from '../interior';

/** Đồ kê có mặt phẳng để đặt đồ nhỏ lên (tủ lạnh/TV/bếp/bồn không
 *  đặt — mặt trên cao, hẹp hoặc là thiết bị). */
export const INTERIOR_PROP_FLAT_TOP: Furniture['kind'][] = ['table', 'desk', 'shelf', 'counter', 'bed'];
/** Mỗi đồ kê phẳng có 65% được đặt đồ nhỏ. */
export const INTERIOR_PROP_CHANCE = 0.65;
/** Tối đa đồ nhỏ / nhà (mỗi đồ nhỏ = 1-3 part gộp chung 1 mesh). */
export const INTERIOR_PROP_MAX = 12;
/** Mặt đồ kê phải chừa biên (m) để đồ nhỏ không thò ra ngoài. */
export const INTERIOR_PROP_EDGE_INSET = 0.2;
/** 2 đồ nhỏ trên cùng 1 đồ kê phải cách nhau >= 0,25m. */
export const INTERIOR_PROP_MIN_GAP = 0.25;
/** Màu bìa sách (đỏ gạch / xanh dương / xanh lá / nâu vàng). */
export const INTERIOR_PROP_BOOK_COLORS = [0x8a3b2e, 0x2e4a6b, 0x4a6b3a, 0x6b5a2e] as const;

/** Chiều cao mặt trên của đồ kê phẳng (m, KHÔNG tính sàn 0,22m) —
 *  PHẢI khớp FURN_HEIGHT trong interior3d.ts (check_interior3d
 *  đối chiếu từng giá trị — đổi 1 bên phải đổi cả 2). */
export const INTERIOR_PROP_SURFACE_Y: Record<string, number> = {
  table: 0.8,
  desk: 0.85,
  shelf: 1.65,
  counter: 0.95,
  bed: 0.65,
};

export type InteriorPropKind = 'books' | 'dishes' | 'lamp' | 'plant' | 'mug';

/** 1 part của đồ nhỏ: hộp (w×h×d) hoặc trụ tròn (r, h).
 *  `dy` = cao độ tâm part tính từ MẶT đồ kê (renderer cộng thêm
 *  0,22 + FURN_HEIGHT[kind]); `x`/`z` là world, đã xoay theo
 *  `rot` của đồ kê; `rot` là góc xoay riêng của part (sách xếp
 *  lệch nhau cho tự nhiên). */
export interface InteriorPropPart {
  kind: InteriorPropKind;
  x: number;
  z: number;
  dy: number;
  rot: number;
  w: number;
  h: number;
  d: number;
  /** Trụ tròn (bát/đĩa/bình/lọ): bán kính, dùng CylinderGeometry. */
  r?: number;
  color: number;
}

export interface InteriorProp {
  kind: InteriorPropKind;
  /** id đồ kê đang đặt lên (f0, f1, ...) + loại đồ kê. */
  on: string;
  onKind: Furniture['kind'];
  parts: InteriorPropPart[];
}

/** Trọng số chọn loại đồ nhỏ (sách hay gặp nhất, cốc ít nhất). */
const PROP_PICK: [InteriorPropKind, number][] = [
  ['books', 0.35],
  ['dishes', 0.2],
  ['lamp', 0.2],
  ['plant', 0.15],
  ['mug', 0.1],
];

function pickPropKind(rnd: () => number): InteriorPropKind {
  const u = rnd();
  let acc = 0;
  for (const [kind, w] of PROP_PICK) {
    acc += w;
    if (u < acc) return kind;
  }
  return 'books';
}

/** Part của 1 đồ nhỏ, tâm đặt tại (x, z) trên mặt đồ kê. */
function propParts(kind: InteriorPropKind, x: number, z: number, rot: number, rnd: () => number): InteriorPropPart[] {
  const base = { x, z, rot };
  switch (kind) {
    case 'books': {
      // Chồng sách 1-3 quyển, mỗi quyển lệch góc một chút.
      const n = 1 + Math.floor(rnd() * 3);
      const parts: InteriorPropPart[] = [];
      for (let i = 0; i < n; i++) {
        parts.push({
          ...base, kind, dy: 0.0225 + i * 0.045, rot: rot + (rnd() - 0.5) * 0.3,
          w: 0.28, h: 0.045, d: 0.2,
          color: INTERIOR_PROP_BOOK_COLORS[Math.floor(rnd() * INTERIOR_PROP_BOOK_COLORS.length)],
        });
      }
      return parts;
    }
    case 'dishes': {
      // Đĩa + bát úp trên đĩa.
      return [
        { ...base, kind, dy: 0.01, rot, w: 0.26, h: 0.02, d: 0.26, r: 0.13, color: 0xe8e2d4 },
        { ...base, kind, dy: 0.055, rot, w: 0.19, h: 0.07, d: 0.19, r: 0.095, color: 0xd8d2c4 },
      ];
    }
    case 'lamp': {
      // Đèn bàn: đế + thân + chao vàng ấm.
      return [
        { ...base, kind, dy: 0.015, rot, w: 0.12, h: 0.03, d: 0.12, r: 0.06, color: 0x3a3a3a },
        { ...base, kind, dy: 0.14, rot, w: 0.03, h: 0.22, d: 0.03, color: 0x3a3a3a },
        { ...base, kind, dy: 0.315, rot, w: 0.17, h: 0.13, d: 0.17, color: 0xe8c878 },
      ];
    }
    case 'plant': {
      // Chậu cây nhỏ: chậu đất nung + 2 tán lá.
      return [
        { ...base, kind, dy: 0.065, rot, w: 0.15, h: 0.13, d: 0.15, r: 0.075, color: 0xa85f3c },
        { ...base, kind, dy: 0.21, rot, w: 0.14, h: 0.16, d: 0.14, color: 0x4a6a3a },
        { ...base, kind, dy: 0.32, rot: rot + 0.4, w: 0.1, h: 0.1, d: 0.1, color: 0x55703f },
      ];
    }
    case 'mug': {
      return [
        { ...base, kind, dy: 0.05, rot, w: 0.09, h: 0.1, d: 0.09, r: 0.045, color: rnd() < 0.5 ? 0x7a4a2e : 0x3a5a7a },
      ];
    }
  }
}

/**
 * Plan đồ nhỏ cho 1 nhà: mỗi đồ kê phẳng có 65% được đặt 1-2 đồ
 * nhỏ, tối đa 12 đồ/nhà. Vị trí nằm gọn trong footprint đồ kê
 * (chừa biên 0,2m), xoay theo rot của đồ kê — đồ nhỏ không bao giờ
 * thò ra ngoài mép đồ kê, không chạm cửa/cầu thang (nằm trên đồ kê
 * đã chặn sẵn). Deterministic theo seed (cùng seed -> y hệt).
 */
export function planInteriorProps(furniture: readonly Furniture[], seed: number): InteriorProp[] {
  const rnd = mulberry32(seed >>> 0);
  const out: InteriorProp[] = [];
  for (const f of furniture) {
    if (out.length >= INTERIOR_PROP_MAX) break;
    if (!INTERIOR_PROP_FLAT_TOP.includes(f.kind)) continue;
    if (rnd() >= INTERIOR_PROP_CHANCE) continue;
    // 1-2 đồ nhỏ trên cùng 1 đồ kê (bàn ăn hay có 2 món).
    const nProps = 1 + (rnd() < 0.35 ? 1 : 0);
    const placed: { x: number; z: number }[] = [];
    for (let k = 0; k < nProps && out.length < INTERIOR_PROP_MAX; k++) {
      const kind = pickPropKind(rnd);
      // Vị trí trong footprint đồ kê, theo trục w/h của nó.
      let px = f.x;
      let pz = f.y; // Furniture.y là trục Z world (như interior3d: mesh.position z = f.y)
      let okPos = false;
      for (let t = 0; t < 4 && !okPos; t++) {
        const du = (rnd() * 2 - 1) * Math.max(0.05, f.w / 2 - INTERIOR_PROP_EDGE_INSET);
        const dv = (rnd() * 2 - 1) * Math.max(0.05, f.h / 2 - INTERIOR_PROP_EDGE_INSET);
        const c = Math.cos(f.rot);
        const s = Math.sin(f.rot);
        px = f.x + du * c - dv * s;
        pz = f.y + du * s + dv * c;
        okPos = placed.every((p) => Math.hypot(p.x - px, p.z - pz) >= INTERIOR_PROP_MIN_GAP);
      }
      if (!okPos && placed.length > 0) continue;
      placed.push({ x: px, z: pz });
      out.push({ kind, on: f.id, onKind: f.kind, parts: propParts(kind, px, pz, f.rot, rnd) });
    }
  }
  return out;
}

// --- Ván chắn cửa sổ -------------------------------------------------------
// Ván gỗ ngang/dọc che cửa sổ tầng trệt của nhà đã chắn (1..2 ván
// theo `windowBarricades`). Mỗi ván che 1 cửa sổ: ván 1 -> cửa sổ
// mặt phố đầu tiên, ván 2 -> cửa sổ mặt phố thứ 2; nhà chỉ có 1 cửa
// sổ tầng trệt thì ván 2 chéo trên cùng cửa sổ đó. Nhà không có cửa
// sổ tầng trệt nào thì ván đóng lên tường mặt tiền (fallback = cửa
// chính) để vẫn thấy được trạng thái chắn.

/** Cửa sổ tối thiểu để plan ván (đã lọc floor 0, mặt phố trước). */
export interface WindowLike {
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  floor: number;
  streetFacing: boolean;
}
/** Ván gỗ dài hơn cửa sổ 0,35m, dày 0,07m, cao 0,22m, nhô khỏi
 *  tường 0,07m (không z-fight với kính cửa sổ). */
export const WINDOW_PLANK_LEN_EXTRA = 0.35;
export const WINDOW_PLANK_H = 0.22;
export const WINDOW_PLANK_THICK = 0.07;
export const WINDOW_PLANK_OFFSET = 0.07;

export interface WindowPlankPlan {
  /** Tâm ván (world). */
  x: number; y: number; z: number;
  /** Góc xoay Y theo hướng tường (cùng quy ước góc cửa: -atan2(uz, ux)). */
  rotY: number;
  /** Nghiêng trong mặt phẳng tường (ván chéo = 0,5 rad). */
  tilt: number;
  len: number;
}

export function planWindowPlanks(
  windows: readonly WindowLike[],
  planks: number,
  fallback: { x: number; y: number; z: number; rotY: number },
): WindowPlankPlan[] {
  const ground = windows
    .filter((w) => w.floor === 0)
    .slice()
    .sort((a, b) => (a.streetFacing === b.streetFacing ? 0 : a.streetFacing ? -1 : 1));
  const out: WindowPlankPlan[] = [];
  const n = Math.max(0, Math.min(2, Math.floor(planks)));
  for (let i = 0; i < n; i++) {
    const win = ground[Math.min(i, ground.length - 1)];
    if (!win) {
      // Nhà không có cửa sổ tầng trệt: ván lên tường mặt tiền.
      out.push({ x: fallback.x, y: fallback.y, z: fallback.z, rotY: fallback.rotY, tilt: i === 1 ? 0.5 : 0, len: 1.3 });
      continue;
    }
    const sameWinTwice = ground.length === 1 && n === 2;
    const y = win.y + (sameWinTwice ? (i === 0 ? 0.28 : -0.12) : 0);
    const tilt = sameWinTwice && i === 1 ? 0.5 : 0;
    out.push({
      x: win.x + win.nx * WINDOW_PLANK_OFFSET,
      y,
      z: win.z + win.nz * WINDOW_PLANK_OFFSET,
      rotY: -Math.atan2(win.uz, win.ux),
      tilt,
      len: win.w + WINDOW_PLANK_LEN_EXTRA,
    });
  }
  return out;
}
