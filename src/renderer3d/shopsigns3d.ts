// shopsigns3d.ts — Đợt 21 Hướng 2 "Phố có hồn": biển hiệu cửa hàng CÓ CHỮ
// + props mặt phố (xe máy xếp hàng, sạp hàng rong, chậu cây, thùng rác).
//
// Bối cảnh: planCityDetails (cityMesh.ts) ĐÃ có biển hiệu tầng 1
// (55% nhà, 0.75m, trên cửa chính) + mái hiên di động (50% nhà mặt phố)
// nhưng biển chỉ là hình chữ nhật MÀU TRƠN, không có chữ — nhìn từ góc
// phố nó là mảng màu vô nghĩa, không đọc ra "cửa hàng". Mái hiên cũng
// chỉ 1 màu đặc. Module này thêm đúng phần còn thiếu, KHÔNG đổi plan
// nhà (số lượng/vị trí biển + mái hiên giữ nguyên — check_b1city3d
// vẫn pin như cũ):
// - Chữ biển: 8 loại cửa hàng Hà Nội, vẽ bằng canvas texture atlas
//   (1 texture 1024×1024, 8 mặt 1024×128) + gộp mọi biển thành 1 mesh
//   duy nhất ('shop-sign-text', MeshBasicMaterial transparent +
//   vertexColors để nhuộm màu chữ theo nền biển). Mesh này được add
//   vào group biển tên đường sẵn có (buildStreetSigns) nên
//   drawCallsEst (số child của group thành phố) KHÔNG đổi (+0 call).
// - Mái hiên sọc: code vẽ ở cityMesh.ts (cùng mesh nhà, +0 call) —
//   module này chỉ giữ hằng số AWNING_STRIPES (xuất từ cityMesh).
// - Props mặt phố: plan thuần + deterministic (hash theo bIdx, không
//   Math.random) — xe máy / sạp / chậu / thùng đặt quanh chân biển,
//   vẽ vào mesh batched b2-streetprops sẵn có ở cityMesh.ts (+0 call).
// - Cột điện mỏng lại trong cityMesh.ts (thân 0.24 -> 0.14m).
//
// Mẫu thật: workspace/pilot-previews/hanoi-street-ref/tube-houses.jpg
// (nhà ống vàng, biển bia Trúc Bạch/Tiger/Tuborg sặc sỡ, mái hiên sọc
// xanh lá, xe máy xếp dọc vỉa hè, ghế nhựa + hàng rong trước cửa).

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { pointInPoly, polyBBox } from '../iso';
import { insideAnyWater } from '../zombies';

/** Biển cửa hàng: chữ chính + dòng phụ (kiểu phố Hà Nội, đối chiếu
 *  ảnh mẫu tube-houses.jpg — biển bia/quán ăn là chủ đạo phố cổ). */
export interface ShopType {
  key: string;
  /** chữ lớn giữa biển, vd "PHỞ" */
  text: string;
  /** dòng nhỏ dưới, vd "BÒ · GÀ" */
  sub: string;
}
export const SHOP_TYPES: readonly ShopType[] = [
  { key: 'pho', text: 'PHỞ', sub: 'BÒ · GÀ' },
  { key: 'cafe', text: 'CÀ PHÊ', sub: 'PHIN · ĐÁ' },
  { key: 'banhmi', text: 'BÁNH MÌ', sub: 'THỊT · TRỨNG' },
  { key: 'taphoa', text: 'TẠP HÓA', sub: 'ĐỒ KHÔ · GIA VỊ' },
  { key: 'thuoc', text: 'THUỐC TÂY', sub: 'MỞ CỬA 24/24' },
  { key: 'cattoc', text: 'CẮT TÓC', sub: 'NAM · NỮ' },
  { key: 'com', text: 'CƠM BÌNH DÂN', sub: 'ĂN TRƯA · TỐI' },
  { key: 'bia', text: 'BIA HƠI', sub: 'HÀ NỘI' },
] as const;

/** 1 mặt biển trong atlas: 1024×128 (chữ đậm đọc được từ ~15m). */
export const SHOP_SIGN_FACE_W = 1024;
export const SHOP_SIGN_FACE_H = 128;
/** Atlas 1024×1024 = 8 mặt xếp dọc (1 mặt / loại cửa hàng). */
export const SHOP_SIGN_ATLAS_SIZE = 1024;

/** Hash giả-ngẫu nhiên deterministic [0, 1) — Y HỆT công thức
 *  hash01 của cityMesh.ts (copy để tránh import vòng: shopsigns3d
 *  được cityMesh import, không import ngược lại). */
export function shopHash01(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Loại cửa hàng của nhà bIdx — deterministic, phân bố đều ~1/8 mỗi loại. */
export function shopKindFor(bIdx: number): number {
  return Math.floor(shopHash01(bIdx * 53 + 7) * SHOP_TYPES.length);
}

/** Loại nhà KHÔNG treo biển cửa hàng (đợt 25 signtypes): trường /
 *  chùa / cơ quan không phải mặt tiền buôn bán — treo "TẠP HÓA"
 *  trên trường hay "BIA HƠI" trên chùa đều sai. Đếm thật từ map
 *  2026-12-11: 180 biển sai loại (trường 105, tôn giáo 32, cơ
 *  quan 43) — bỏ hết, giữ bệnh viện -> THUỐC TÂY (70 biển). */
export const SHOP_SIGNLESS_CATS: readonly string[] = ['school', 'religious', 'government'];
/** Không có biển: trả -1 (sentinel — code nào quên gate sẽ thấy
 *  kind -1 thay vì treo nhầm biển, không lặng lẽ sai). */
export const SHOP_SIGNLESS_KIND = -1;

/** Loại cửa hàng theo LOẠI NHÀ (đợt 24 streetpolish, đợt 25
 *  signtypes) — 1 hàm duy nhất cho cả chữ atlas lẫn plan props,
 *  không lệch nhau: bệnh viện -> THUỐC TÂY; trường/chùa/cơ quan
 *  -> -1 (không biển); còn lại giữ hash như cũ. cat undefined
 *  (input cũ không có cat) -> hash như cũ. */
const CAT_SHOP_KIND: Record<string, number> = {
  hospital: 4, // THUỐC TÂY
};
export function shopKindForCat(cat: string | undefined, bIdx: number): number {
  if (cat !== undefined && SHOP_SIGNLESS_CATS.includes(cat)) return SHOP_SIGNLESS_KIND;
  const k = cat === undefined ? undefined : CAT_SHOP_KIND[cat];
  return k === undefined ? shopKindFor(bIdx) : k;
}

/** Màu chữ theo nền biển (nền biển lấy từ SIGN_COLORS của cityMesh):
 *  nền tối (đỏ/xanh dương) -> chữ trắng; nền sáng (vàng/trắng) -> chữ
 *  đỏ sẫm (kiểu biển vàng chữ đỏ ngoài phố thật). Trả [r, g, b] 0..1
 *  để làm vertexColor nhuộm texture chữ trắng trong atlas. */
export function shopSignTextColor(bg: [number, number, number]): [number, number, number] {
  const lum = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2];
  return lum > 0.55 ? [0.3, 0.1, 0.08] : [1, 1, 1];
}

/** Màu chữ trên tấm gỗ biển DS (đợt 38 dspolish) — CHỈ dùng khi biển
 *  nằm trên decal biển gỗ ai-v2 (dswall-sign.png), không phải trên
 *  khung màu SIGN_COLORS cũ: tấm gỗ nâu sẫm (mean RGB đo từ PNG
 *  91,85,73, lum ≈ 0,092) nên chữ đỏ sẫm [0.3,0.1,0.08] của nền
 *  vàng/trắng chỉ đạt tương phản ~1,35:1 — đọc được gần, xa chỉ
 *  thấy vệt chữ. Kem ấm [1,0.95,0.85] đạt ~6,7:1 trên cùng tấm gỗ
 *  (trắng tinh là 7,4:1 nhưng kem hợp tông DS ấm hơn, chênh không
 *  đáng kể), dùng cho MỌI biển trên tấm gỗ bất kể SIGN_COLORS cũ. */
export const DS_BOARD_TEXT_COLOR: [number, number, number] = [1, 0.95, 0.85];

/** Vẽ 1 mặt biển: chữ trắng (để vertexColor nhuộm) trên nền trong
 *  suốt — nền màu đã có sẵn ở quad biển trong mesh nhà. textColor
 *  chỉ dùng cho preview ngoài game (trong game luôn vẽ trắng).
 *  Pure ctx calls — check chạy được với ctx giả như streetsigns. */
export function drawShopSignFace(
  ctx: CanvasRenderingContext2D,
  kind: number,
  W: number,
  H: number,
  textColor = '#ffffff',
): void {
  const t = SHOP_TYPES[((kind % SHOP_TYPES.length) + SHOP_TYPES.length) % SHOP_TYPES.length];
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Chữ chính: to nhất có thể trong 92% bề rộng biển.
  let mainSize = Math.round(H * 0.52);
  ctx.font = `bold ${mainSize}px Arial, sans-serif`;
  while (mainSize > 20 && ctx.measureText(t.text).width > W * 0.92) {
    mainSize -= 4;
    ctx.font = `bold ${mainSize}px Arial, sans-serif`;
  }
  ctx.fillText(t.text, W / 2, H * 0.40);
  // Dòng phụ nhỏ dưới.
  let subSize = Math.round(H * 0.24);
  ctx.font = `bold ${subSize}px Arial, sans-serif`;
  while (subSize > 12 && ctx.measureText(t.sub).width > W * 0.9) {
    subSize -= 2;
    ctx.font = `bold ${subSize}px Arial, sans-serif`;
  }
  ctx.fillText(t.sub, W / 2, H * 0.82);
}

/** Atlas texture 8 mặt biển (1 texture / mọi biển cửa hàng).
 *  Trả null khi không có document (node check) — geometry vẫn build
 *  được, material lúc đó để trống như buildStreetSigns. */
export function makeShopSignAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SHOP_SIGN_ATLAS_SIZE;
  canvas.height = SHOP_SIGN_ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let k = 0; k < SHOP_TYPES.length; k++) {
    ctx.save();
    ctx.translate(0, k * SHOP_SIGN_FACE_H);
    drawShopSignFace(ctx, k, SHOP_SIGN_FACE_W, SHOP_SIGN_FACE_H);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Đầu vào cho mesh chữ biển — khớp CitySign của cityMesh.ts (khai
 *  riêng để không import vòng). */
export interface ShopSignInput {
  bIdx: number;
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  /** màu nền biển (SIGN_COLORS) — quyết định màu chữ */
  color: [number, number, number];
  /** loại nhà (mapData cat) — đợt 24: biển theo loại nhà */
  cat: string;
  /** Đợt 38 dspolish: biển nằm trên tấm gỗ decal DS (dswall-sign.png)
   *  thay vì khung màu SIGN_COLORS — chữ dùng DS_BOARD_TEXT_COLOR
   *  (kem ấm, tương phản cao trên gỗ nâu) bất kể màu nền cũ. */
  dsBoard?: boolean;
}

/**
 * Gộp chữ của MỌI biển cửa hàng thành 1 mesh duy nhất (1 draw call
 * thật, add vào group biển tên đường sẵn có nên drawCallsEst +0):
 * mỗi biển = 1 quad (2 tri) với UV trỏ vào mặt atlas của loại cửa
 * hàng đó + vertexColor = màu chữ theo nền biển. Quad đặt cách tường
 * 0.08m (ngoài quad nền 0.05m), depthWrite false để phần trong suốt
 * không nuốt tường phía sau.
 */
export function buildShopSignTextMesh(signs: readonly ShopSignInput[]): {
  mesh: THREE.Mesh;
  quads: number;
} {
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  for (const s of signs) {
    const kind = shopKindForCat(s.cat, s.bIdx);
    if (kind === SHOP_SIGNLESS_KIND) continue; // phòng thủ: biển không loại không lọt vào mesh chữ
    // Atlas flipY=true: mặt k (canvas y k*128..(k+1)*128) map v
    // [1-(k+1)/8, 1-k/8]; v0 = mép dưới mặt, v1 = mép trên mặt.
    const v0 = 1 - (kind + 1) / SHOP_TYPES.length;
    const v1 = 1 - kind / SHOP_TYPES.length;
    // Hướng ngang trên màn hình khi nhìn từ ngoài vào tường:
    // r = (nz, -nx) luôn trỏ sang phải (xem streetsigns3d: mặt biển
    // quay theo yaw, +X local -> hướng đường). Dùng r thay vì ux
    // vì ux có thể ngược chiều theo winding từng nhà -> chữ bị lật.
    const rx = s.nz, rz = -s.nx;
    const hw = s.w / 2, hh = s.h / 2;
    const off = 0.08;
    const cx = s.x + s.nx * off, cy = s.y, cz = s.z + s.nz * off;
    // Đợt 38 dspolish: biển trên tấm gỗ DS thì chữ kem ấm
    // (DS_BOARD_TEXT_COLOR), không theo màu nền SIGN_COLORS cũ —
    // nền thật lúc đó là gỗ nâu, chữ đỏ sẫm chỉ ~1,35:1.
    const [tr, tg, tb] = s.dsBoard ? DS_BOARD_TEXT_COLOR : shopSignTextColor(s.color);
    // a = dưới-trái, b = dưới-phải, c = trên-phải, d = trên-trái.
    const a: [number, number, number] = [cx - rx * hw, cy - hh, cz - rz * hw];
    const b: [number, number, number] = [cx + rx * hw, cy - hh, cz + rz * hw];
    const c: [number, number, number] = [cx + rx * hw, cy + hh, cz + rz * hw];
    const d: [number, number, number] = [cx - rx * hw, cy + hh, cz - rz * hw];
    const uvs: [number, number][] = [[0, v0], [1, v0], [1, v1], [0, v1]];
    const quad: [typeof a, typeof b, typeof c, typeof d] = [a, b, c, d];
    for (const [p0, p1, p2] of [[0, 1, 2], [0, 2, 3]] as const) {
      for (const vi of [p0, p1, p2]) {
        const p = quad[vi];
        pos.push(p[0], p[1], p[2]);
        norm.push(s.nx, 0, s.nz);
        col.push(tr, tg, tb);
        uv.push(uvs[vi][0], uvs[vi][1]);
      }
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.computeBoundingSphere();
  const atlas = makeShopSignAtlas();
  const mat = new THREE.MeshBasicMaterial({
    map: atlas ?? null,
    transparent: true,
    vertexColors: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'shop-sign-text';
  // quads = số biển thật sự vẽ (biển không loại bị guard bỏ qua
  // thì không đếm — check `quads === signs.length` sẽ đỏ to nếu
  // có biển lạ lọt vào đây thay vì lặng lẽ lệch mesh).
  return { mesh, quads: pos.length / 18 };
}

// --- Props mặt phố (plan thuần, deterministic) ------------------------------

/** Tối đa props mặt phố mỗi quận (vượt thì lấy đều theo stride —
 *  cùng luật cap của streetprops3d, tránh nặng máy). */
export const SHOP_MOTORBIKE_MAX = 300;
export const SHOP_STALL_MAX = 120;
export const SHOP_POT_MAX = 240;
export const SHOP_BIN_MAX = 60;
/** Xe máy đỗ cách tường 1.5m (trên vỉa hè, không chắn cửa). */
export const SHOP_MOTORBIKE_OFFSET = 1.5;
/** Sạp hàng rong cách tường 2.4m (ngoài xe máy, gần mép vỉa hè). */
export const SHOP_STALL_OFFSET = 2.4;
/** Chậu cây sát tường 0.75m, 2 chậu ôm 2 bên cửa. */
export const SHOP_POT_OFFSET = 0.75;
/** Màu xe máy Hà Nội: đen / đỏ / xanh dương / bạc / xanh lá sẫm. */
export const MOTORBIKE_COLORS = [0x1a1a1a, 0xc0392b, 0x2c4a7a, 0xd8d8d8, 0x2e5d3a] as const;
/** Màu bạt sạp hàng rong: đỏ / xanh lá / xanh dương / cam. */
export const STALL_CANOPY_COLORS: [number, number, number][] = [
  [0.85, 0.14, 0.16],
  [0.10, 0.48, 0.23],
  [0.10, 0.35, 0.60],
  [0.91, 0.57, 0.04],
];

export interface ShopMotorbike { bIdx: number; x: number; z: number; ux: number; uz: number; color: number }
export interface ShopStall { bIdx: number; x: number; z: number; ux: number; uz: number; canopy: [number, number, number] }
export interface ShopPot { bIdx: number; x: number; z: number }
export interface ShopBin { bIdx: number; x: number; z: number; ux: number; uz: number }
export interface ShopFrontProps {
  motorbikes: ShopMotorbike[];
  stalls: ShopStall[];
  pots: ShopPot[];
  bins: ShopBin[];
}

function strideTake<T>(items: readonly T[], max: number): T[] {
  if (items.length <= max) return [...items];
  const step = items.length / max;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(items[Math.floor(i * step)]);
  return out;
}

/**
 * Plan props quanh chân biển cửa hàng: xe máy xếp dọc vỉa hè trước
 * cửa hàng, sạp hàng rong trước quán ăn/tạp hóa, chậu cây 2 bên cửa,
 * thùng rác gần cửa hàng. Pure + deterministic (hash theo bIdx).
 * Props bị loại nếu nằm trong nhà (kể cả nhà lõm) hoặc trong nước.
 */
export function planShopFrontProps(
  signs: readonly ShopSignInput[],
  map: GameMap,
): ShopFrontProps {
  const bboxes = (map.buildings ?? []).map((b) => ({ bb: polyBBox(b.poly), poly: b.poly }));
  const insideBuilding = (x: number, z: number): boolean => {
    for (const { bb, poly } of bboxes) {
      if (x < bb.minX || x > bb.maxX || z < bb.minY || z > bb.maxY) continue;
      if (pointInPoly(x, z, poly)) return true;
    }
    return false;
  };
  const free = (x: number, z: number): boolean =>
    !insideBuilding(x, z) && !insideAnyWater(map, x, z);

  const motorbikes: ShopMotorbike[] = [];
  const stalls: ShopStall[] = [];
  const pots: ShopPot[] = [];
  const bins: ShopBin[] = [];
  for (const s of signs) {
    const kind = shopKindForCat(s.cat, s.bIdx);
    if (kind === SHOP_SIGNLESS_KIND) continue; // phòng thủ: nhà không biển thì không có props mặt phố
    const h = (salt: number): number => shopHash01(s.bIdx * 1000 + salt);
    const at = (out: number, along: number): [number, number] => [
      s.x + s.nx * out + s.ux * along,
      s.z + s.nz * out + s.uz * along,
    ];
    // Xe máy: 35% cửa hàng có 1 chiếc, 12% có thêm chiếc thứ 2
    // (xếp hàng dọc vỉa hè như phố thật), song song mặt tiền.
    const bikeSide = h(11) < 0.5 ? 1 : -1;
    const bikeAlong = bikeSide * (s.w / 2 + 1.1);
    if (h(13) < 0.35) {
      const [bx, bz] = at(SHOP_MOTORBIKE_OFFSET, bikeAlong);
      if (free(bx, bz)) {
        const flip = h(17) < 0.5 ? 1 : -1;
        motorbikes.push({
          bIdx: s.bIdx, x: bx, z: bz,
          ux: s.ux * flip, uz: s.uz * flip,
          color: MOTORBIKE_COLORS[Math.floor(h(19) * MOTORBIKE_COLORS.length)],
        });
      }
      if (h(23) < 0.12) {
        const [bx2, bz2] = at(SHOP_MOTORBIKE_OFFSET, bikeAlong + bikeSide * 2.1);
        if (free(bx2, bz2)) {
          motorbikes.push({
            bIdx: s.bIdx, x: bx2, z: bz2,
            ux: s.ux, uz: s.uz,
            color: MOTORBIKE_COLORS[Math.floor(h(29) * MOTORBIKE_COLORS.length)],
          });
        }
      }
    }
    // Sạp hàng rong: chỉ trước quán ăn / tạp hóa (PHỞ, BÁNH MÌ,
    // TẠP HÓA, CƠM), phía đối diện xe máy để không chồng nhau.
    const foodKind = kind === 0 || kind === 2 || kind === 3 || kind === 6;
    if (foodKind && h(31) < 0.35) {
      const [sx, sz] = at(SHOP_STALL_OFFSET, -bikeSide * (s.w / 2 + 1.6));
      if (free(sx, sz)) {
        stalls.push({
          bIdx: s.bIdx, x: sx, z: sz, ux: s.ux, uz: s.uz,
          canopy: STALL_CANOPY_COLORS[Math.floor(h(37) * STALL_CANOPY_COLORS.length)],
        });
      }
    }
    // Chậu cây: 30% cửa hàng, 2 chậu ôm 2 bên cửa.
    if (h(41) < 0.3) {
      for (const side of [1, -1]) {
        const [px, pz] = at(SHOP_POT_OFFSET, side * (s.w / 2 + 0.35));
        if (free(px, pz)) pots.push({ bIdx: s.bIdx, x: px, z: pz });
      }
    }
    // Thùng rác: 12% cửa hàng, gần mép vỉa hè.
    if (h(43) < 0.12) {
      const [gx, gz] = at(1.3, (s.w / 2 + 2.0));
      if (free(gx, gz)) bins.push({ bIdx: s.bIdx, x: gx, z: gz, ux: s.ux, uz: s.uz });
    }
  }
  return {
    motorbikes: strideTake(motorbikes, SHOP_MOTORBIKE_MAX),
    stalls: strideTake(stalls, SHOP_STALL_MAX),
    pots: strideTake(pots, SHOP_POT_MAX),
    bins: strideTake(bins, SHOP_BIN_MAX),
  };
}
