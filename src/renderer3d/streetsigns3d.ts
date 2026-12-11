// Biển tên đường Hà Nội 3D (loop8-streetsigns) — mẫu ngoài đời thật:
// cột sơn đỏ-trắng xen kẽ, 2 biển xanh dương chữ trắng + viền trắng,
// logo Hà Nội tròn ở góc trái biển, chữ nhỏ "ĐƯỜNG"/"PHỐ" trên, tên
// đường lớn ở dưới. Ảnh mẫu của user:
//   workspace/user/media_library/image/image-f8156e82.png
//     ("ĐƯỜNG THANH NIÊN" + "PHỐ NGUYỄN ĐÌNH THI", ngã ba Hồ Tây)
//   workspace/user/media_library/image/image-71cc54b9.png
//     ("ĐƯỜNG PHẠM HÙNG" + "PHỐ MẠC THÁI TÔNG", ngã tư cầu vượt)
//
// Quy tắc:
// - Tên THẬT 100% từ dữ liệu đường OSM trong map (MapRoad.name) —
//   không bịa tên nào. Mỗi cột đứng ở nút giao nơi 2 đường CÓ TÊN
//   cắt nhau (chung 1 node OSM), mỗi biển chỉ tên 1 đường.
// - Biển quay theo đúng hướng đường nó chỉ: trục dài của biển song
//   song với hướng đường tại nút giao (kiểu biển-blade Hà Nội: mặt
//   biển nhìn ra đường cắt ngang), mặt trước/sau đều đọc được.
// - CHỈ trang trí: không chặn di chuyển, không tương tác [E], không
//   va chạm. Cột đặt sát mép vỉa hè (ngoài lòng đường + 0,6m).
// - KHÔNG save: biển suy ra xác định từ dữ liệu map nên rebuild lại
//   mỗi lần loadZone như cây/cột đèn (chơi mới/teleport không ảnh
//   hưởng). planStreetSigns là pure + deterministic (không
//   Math.random) nên cùng 1 map luôn cho cùng 1 bộ biển.
// - CAP + TIÊU CHÍ CHỌN (giới hạn tải máy): tối đa 96 cột/quận
//   (đợt 29 signbatch nâng từ 48 sau khi batch plate theo tên).
//   Ưu tiên nút giao của đường lớn trước: trọng số theo loại đường
//   OSM (primary/trunk 5 > secondary 4 > tertiary 3 > residential
//   2 > service 1; ngõ/ngách tính nửa trọng số, cầu/vòng xoay/bến
//   không tính), cộng bề rộng đường; các cột cách nhau ≥ 40m để
//   biển rải đều khắp quận thay vì dồn 1 chỗ.
// - ATLAS (đợt 34 signalatlas, THAY THẾ signsplit đợt 32): mọi mặt
//   biển của 1 quận gộp vào 1 canvas atlas duy nhất (mỗi tên 1 ô
//   512×128, 8 cột) + 1 InstancedMesh cho mọi mặt biển, UV từng
//   instance trỏ vào ô của tên mình (attribute aAtlasUV + patch
//   shader qua onBeforeCompile). Kết quả: group biển chỉ còn 3
//   renderable/quận (1 cột + 1 plate + 1 shop-sign-text do cityMesh
//   add sau), 1 texture atlas/quận thay vì 83–127 texture rời.
//   Đánh đổi: 1 InstancedMesh phủ cả quận nên boundingSphere phủ
//   cả quận → plate luôn vẽ (1 call) dù ngoài frustum, nhưng 384
//   instance × 2 tri là không đáng kể so với 111–163 mesh trước đây.
//   Biển shop-sign-text KHÔNG nằm trong atlas này: nó đã có atlas
//   riêng (shopsigns3d.ts, 1 texture 1024×1024 cho 8 loại cửa hàng)
//   và vẫn là 1 mesh riêng trong cùng group biển.
// - Text render bằng canvas texture: mọi tên đường khác nhau của
//   1 quận gộp vào 1 atlas duy nhất (đợt 34 signalatlas — trước đây
//   1 texture / tên), cột dùng chung 1 InstancedMesh + 1 texture
//   sọc đỏ-trắng. Biển dùng chung 1 PlaneGeometry(1,1) rồi scale
//   theo độ dài tên.

import * as THREE from 'three';
import type { GameMap, MapRoad } from '../mapData';
import { distToSegment, pointInPoly, polyBBox } from '../iso';
import { insideAnyWater } from '../zombies';

/** Tối đa cột biển tên đường mỗi quận (cap chống nặng máy — đợt 29
 *  signbatch nâng 48 -> 96 sau khi batch plate theo tên; đợt 34
 *  signalatlas gộp mọi plate vào 1 atlas + 1 InstancedMesh nên
 *  group biển chỉ còn 3 renderable/quận). */
export const STREETSIGN_MAX_PER_ZONE = 96;
/** Kích thước 1 mặt biển trong atlas (px) — bằng nửa texture rời
 *  cũ (1024×256) nhưng vẫn gấp ~2,5× bề rộng biển trên màn hình ở
 *  pose chơi thường (dist 16) nên chữ không mờ hơn trước. */
export const STREETSIGN_ATLAS_FACE_W = 512;
export const STREETSIGN_ATLAS_FACE_H = 128;
/** Số cột lưới atlas (8 cột × ceil(n/8) hàng; 127 tên tối đa đo
 *  thật → 16 hàng → canvas 4096×2048, vừa giới hạn texture 8192). */
export const STREETSIGN_ATLAS_COLS = 8;
/** Lề tránh bleed giữa các ô atlas khi mipmap (px trong mặt biển). */
export const STREETSIGN_ATLAS_INSET_PX = 2;

/** 1 ô mặt biển trong atlas, theo UV (v0 < v1; CanvasTexture
 *  flipY=true nên hàng 0 của canvas là v lớn). */
export interface StreetSignAtlasRect { u0: number; v0: number; u1: number; v1: number }

/** Bố cục atlas cho 1 danh sách tên (đã sort): tên sort theo
 *  alphabet (deterministic), xếp theo hàng, 8 cột/hàng. Trả số
 *  cột/hàng + rect từng tên. Pure — check chạy được ở node. */
export function streetSignAtlasLayout(names: readonly string[]): {
  cols: number; rows: number; rects: Map<string, StreetSignAtlasRect>;
} {
  const sorted = [...new Set(names)].sort();
  const cols = STREETSIGN_ATLAS_COLS;
  const rows = Math.max(1, Math.ceil(sorted.length / cols));
  const W = cols * STREETSIGN_ATLAS_FACE_W;
  const H = rows * STREETSIGN_ATLAS_FACE_H;
  const inset = STREETSIGN_ATLAS_INSET_PX;
  const rects = new Map<string, StreetSignAtlasRect>();
  sorted.forEach((name, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    rects.set(name, {
      u0: (col * STREETSIGN_ATLAS_FACE_W + inset) / W,
      u1: ((col + 1) * STREETSIGN_ATLAS_FACE_W - inset) / W,
      // Hàng 0 là đầu canvas (y nhỏ) -> v lớn (flipY).
      v1: 1 - (row * STREETSIGN_ATLAS_FACE_H + inset) / H,
      v0: 1 - ((row + 1) * STREETSIGN_ATLAS_FACE_H - inset) / H,
    });
  });
  return { cols, rows, rects };
}

/** Rect atlas của 1 tên trong 1 danh sách tên (null nếu tên không
 *  có trong danh sách). */
export function streetSignAtlasRect(
  name: string,
  names: readonly string[],
): StreetSignAtlasRect | null {
  return streetSignAtlasLayout(names).rects.get(name) ?? null;
}

/** Vẽ 1 atlas canvas chứa mọi tên biển (mỗi tên 1 ô) + trả texture.
 *  Trả texture null khi không có document (node check) — bố cục
 *  rect vẫn tính được, material lúc đó để màu trơn như cũ. */
export function buildStreetSignAtlas(names: readonly string[]): {
  texture: THREE.CanvasTexture | null;
  cols: number; rows: number;
  rects: Map<string, StreetSignAtlasRect>;
} {
  const { cols, rows, rects } = streetSignAtlasLayout(names);
  if (typeof document === 'undefined') return { texture: null, cols, rows, rects };
  const canvas = document.createElement('canvas');
  canvas.width = cols * STREETSIGN_ATLAS_FACE_W;
  canvas.height = rows * STREETSIGN_ATLAS_FACE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { texture: null, cols, rows, rects };
  const sorted = [...rects.keys()].sort();
  sorted.forEach((name, i) => {
    const col = i % STREETSIGN_ATLAS_COLS;
    const row = Math.floor(i / STREETSIGN_ATLAS_COLS);
    ctx.save();
    ctx.translate(col * STREETSIGN_ATLAS_FACE_W, row * STREETSIGN_ATLAS_FACE_H);
    drawStreetSignFace(ctx, name, STREETSIGN_ATLAS_FACE_W, STREETSIGN_ATLAS_FACE_H);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { texture: tex, cols, rows, rects };
}
/** Khoảng cách tối thiểu giữa 2 cột biển (rải đều khắp quận). */
export const STREETSIGN_MIN_SPACING_M = 40;
/** Chiều cao cột (m) — ngoài đời ~3m, biển trên ngang tầm mắt. */
export const STREETSIGN_POLE_H = 3.1;
/** Tâm biển trên (đường lớn hơn) / biển dưới (m). */
export const STREETSIGN_TOP_Y = 2.72;
export const STREETSIGN_BOTTOM_Y = 2.12;
/** Chiều cao biển (m). */
export const STREETSIGN_PLATE_H = 0.55;
/** Màu biển xanh dương Hà Nội + viền/trắng + sọc cột đỏ. */
export const STREETSIGN_BLUE = '#0d4da1';
export const STREETSIGN_RED = '#d8232a';

export interface StreetSignPlate {
  /** tên đường đầy đủ như trong dữ liệu OSM, vd "Phố Nguyễn Đình Thi" */
  name: string;
  /** tiền tố in nhỏ phía trên: "ĐƯỜNG" | "PHỐ" | "NGÕ" | ... */
  prefix: string;
  /** phần tên in lớn phía dưới, vd "NGUYỄN ĐÌNH THI" */
  rest: string;
  /** hướng đường tại nút giao (unit, x/z) — trục dài biển // hướng này */
  dirX: number;
  dirZ: number;
  /** rotation.y của biển (mặt trước nhìn vuông góc với đường) */
  yaw: number;
  /** kích thước biển (m) — dài theo độ dài tên */
  w: number;
  h: number;
  /** cao độ tâm biển (m) */
  y: number;
}

export interface StreetSign {
  /** vị trí chân cột (m) */
  x: number;
  z: number;
  /** vị trí nút giao 2 đường (m) — cột lệch khỏi đây ra mép vỉa hè */
  junctionX: number;
  junctionZ: number;
  /** đúng 2 biển: [0] = đường lớn hơn, [1] = đường còn lại */
  plates: [StreetSignPlate, StreetSignPlate];
}

export interface StreetSignBuildResult {
  group: THREE.Group;
  signs: StreetSign[];
  /** tên đường khác nhau trong atlas (1 ô atlas / tên) */
  textureNames: string[];
  poleCount: number;
  plateCount: number;
  /** Số InstancedMesh plate (đợt 34 signalatlas: luôn 1 — 1 mesh
   *  cho mọi mặt biển; group.children.length === 2 + 1 shop-sign-text
   *  do cityMesh add sau, tức 3 renderable/quận). */
  plateMeshCount: number;
  /** Số cột/hàng của atlas (1 texture atlas duy nhất/quận). */
  atlasCols: number;
  atlasRows: number;
  /** Giải phóng atlas + texture cột (gọi khi loadZone dỡ group cũ). */
  dispose: () => void;
}

/** Tách "Phố Nguyễn Đình Thi" -> { prefix: "PHỐ", rest: "NGUYỄN ĐÌNH THI" }. */
export function splitStreetName(fullName: string): { prefix: string; rest: string } {
  const name = fullName.trim();
  const m = name.match(/^(\S+)\s+(.+)$/);
  if (!m) return { prefix: '', rest: name.toUpperCase() };
  const head = m[1];
  const known = ['Đường', 'Phố', 'Ngõ', 'Ngách', 'Hẻm', 'Đại', 'Cầu'];
  if (known.includes(head)) {
    // "Đại lộ ..." giữ nguyên cả 2 từ đầu làm tiền tố.
    if (head === 'Đại' && m[2].startsWith('lộ ')) {
      return { prefix: 'ĐẠI LỘ', rest: m[2].slice(3).trim().toUpperCase() };
    }
    return { prefix: head.toUpperCase(), rest: m[2].trim().toUpperCase() };
  }
  return { prefix: '', rest: name.toUpperCase() };
}

/** Trọng số loại đường OSM — đường lớn được biển trước. */
export function roadClassWeight(r: MapRoad): number {
  const t = r.type.replace(/_link$/, '');
  switch (t) {
    case 'trunk':
    case 'primary': return 5;
    case 'secondary': return 4;
    case 'tertiary': return 3;
    case 'residential': return 2;
    case 'service':
    case 'living_street':
    case 'unclassified': return 1;
    default: return 0; // footway/path/cycleway/steps/construction/...: không biển
  }
}

/** Tên đường có được làm biển không (bỏ cầu, vòng xoay, bến, hầm). */
export function isSignableStreetName(name: string): boolean {
  const n = name.trim();
  if (!n) return false;
  if (/^(Cầu|Vòng xoay|Bến|Hầm)\s/.test(n)) return false;
  if (n.length > 34) return false;
  return true;
}

/** Ngõ/ngách chỉ tính nửa trọng số (đường nhỏ, chọn sau). */
function nameWeightFactor(name: string): number {
  return /^(Ngõ|Ngách)\s/.test(name.trim()) ? 0.5 : 1;
}

interface JunctionRoad {
  name: string;
  weight: number;
  width: number;
  dirX: number;
  dirZ: number;
}

/**
 * Tìm mọi nút giao 2 đường có tên + chọn tối đa
 * STREETSIGN_MAX_PER_ZONE cột theo tiêu chí đường lớn trước, rải
 * đều ≥ STREETSIGN_MIN_SPACING_M. Pure + deterministic.
 */
export function planStreetSigns(map: GameMap): StreetSign[] {
  const named = (map.roads ?? []).filter(
    (r) => r.name && r.name.trim() && roadClassWeight(r) > 0 && isSignableStreetName(r.name),
  );
  if (named.length === 0) return [];

  // Gom các đường theo node chung (làm tròn 0,1m — node OSM chung
  // nhau tại ngã rẽ có tọa độ trùng nhau).
  const keyOf = (x: number, y: number): string => `${Math.round(x * 10)},${Math.round(y * 10)}`;
  // Hướng đường tại 1 node = trung bình các đoạn CÙNG TÊN nối vào
  // node đó, hướng ra khỏi node (đường cong gấp tại nút giao thì 1
  // đoạn đơn lẻ không đại diện cho hướng đường qua ngã rẽ).
  const atPoint = new Map<string, { x: number; z: number; roads: Map<string, JunctionRoad & { sx: number; sz: number }> }>();
  for (const r of named) {
    const w = roadClassWeight(r) * nameWeightFactor(r.name);
    const pts = r.pts;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      const k = keyOf(x, y);
      let cell = atPoint.get(k);
      if (!cell) { cell = { x, z: y, roads: new Map() }; atPoint.set(k, cell); }
      const name = r.name.trim();
      let rec = cell.roads.get(name);
      if (!rec) {
        rec = { name, weight: w, width: r.w, dirX: 0, dirZ: 0, sx: 0, sz: 0 };
        cell.roads.set(name, rec);
      }
      if (w > rec.weight || (w === rec.weight && r.w > rec.width)) {
        rec.weight = w; rec.width = r.w;
      }
      // Cộng cả 2 đoạn kề node (vào + ra), hướng ra khỏi node — rồi
      // lật cho CÙNG CHIỀU với đoạn đầu tiên: đường thẳng qua nút có
      // đoạn vào/ra ngược nhau, cộng thẳng sẽ triệt tiêu thành 0.
      for (const [nx, ny] of [[pts[i + 1]?.[0], pts[i + 1]?.[1]], [pts[i - 1]?.[0], pts[i - 1]?.[1]]]) {
        if (nx === undefined || ny === undefined) continue;
        let dx = (nx - x) / (Math.hypot(nx - x, ny - y) || 1);
        let dz = (ny - y) / (Math.hypot(nx - x, ny - y) || 1);
        if (rec.sx !== 0 || rec.sz !== 0) {
          if (dx * rec.sx + dz * rec.sz < 0) { dx = -dx; dz = -dz; }
        }
        rec.sx += dx; rec.sz += dz;
      }
    }
  }
  for (const cell of atPoint.values()) {
    for (const rec of cell.roads.values()) {
      const len = Math.hypot(rec.sx, rec.sz);
      if (len < 0.01) { cell.roads.delete(rec.name); continue; }
      rec.dirX = rec.sx / len; rec.dirZ = rec.sz / len;
    }
  }

  // Bbox nhà (lọc nhanh) + toàn bộ đoạn đường (kiểm cột ngoài lòng đường).
  const bboxes = (map.buildings ?? []).map((b) => ({ bb: polyBBox(b.poly), poly: b.poly }));
  const segs: { x1: number; z1: number; x2: number; z2: number; w: number }[] = [];
  for (const r of map.roads ?? []) {
    for (let i = 0; i + 1 < r.pts.length; i++) {
      segs.push({ x1: r.pts[i][0], z1: r.pts[i][1], x2: r.pts[i + 1][0], z2: r.pts[i + 1][1], w: r.w });
    }
  }
  const insideBuilding = (x: number, z: number): boolean => {
    for (const { bb, poly } of bboxes) {
      if (x < bb.minX || x > bb.maxX || z < bb.minY || z > bb.maxY) continue;
      if (pointInPoly(x, z, poly)) return true;
    }
    return false;
  };
  // Khoảng cách tới tim đường gần nhất + bề rộng đường đó.
  const nearestRoadClearance = (x: number, z: number): { d: number; halfW: number } => {
    let best = Infinity, halfW = 3;
    for (const s of segs) {
      const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
      if (d < best) { best = d; halfW = s.w / 2; }
    }
    return { d: best, halfW };
  };
  const offCarriageway = (x: number, z: number): boolean => {
    if (insideBuilding(x, z) || insideAnyWater(map, x, z)) return false;
    const { d, halfW } = nearestRoadClearance(x, z);
    return d >= halfW + 0.6;
  };

  interface Candidate {
    jx: number; jz: number;
    a: JunctionRoad; b: JunctionRoad;
    score: number;
  }
  const candidates: Candidate[] = [];
  for (const cell of atPoint.values()) {
    const roads = [...cell.roads.values()].sort((p, q) => q.weight - p.weight || q.width - p.width);
    if (roads.length < 2) continue;
    const a = roads[0], b = roads[1];
    // Hai đường gần song song (đường cong / đường gom) không phải ngã rẽ.
    const cross = Math.abs(a.dirX * b.dirZ - a.dirZ * b.dirX);
    if (cross < 0.35) continue;
    const score = (a.weight + b.weight) * 10 + (a.width + b.width) / 2;
    candidates.push({ jx: cell.x, jz: cell.z, a, b, score });
  }
  // Đường lớn trước; hòa thì tọa độ tăng dần (deterministic).
  candidates.sort((p, q) => q.score - p.score || p.jx - q.jx || p.jz - q.jz);

  const signs: StreetSign[] = [];
  for (const c of candidates) {
    if (signs.length >= STREETSIGN_MAX_PER_ZONE) break;
    if (signs.some((s) => Math.hypot(s.junctionX - c.jx, s.junctionZ - c.jz) < STREETSIGN_MIN_SPACING_M)) continue;
    // 4 vị trí ứng viên: 2 bên vỉa hè của đường lớn, 2 bên của đường nhỏ.
    const perps: [number, number, number][] = [
      [-c.a.dirZ, c.a.dirX, c.a.width / 2 + 1.4],
      [c.a.dirZ, -c.a.dirX, c.a.width / 2 + 1.4],
      [-c.b.dirZ, c.b.dirX, c.b.width / 2 + 1.4],
      [c.b.dirZ, -c.b.dirX, c.b.width / 2 + 1.4],
    ];
    let pole: { x: number; z: number } | null = null;
    for (const [px, pz, off] of perps) {
      const x = c.jx + px * off, z = c.jz + pz * off;
      // Cột cũng phải cách cột đã chọn ≥ 40m (cột lệch khỏi nút giao
      // theo hướng khác nhau nên đo nút giao thôi là chưa đủ).
      if (signs.some((s) => Math.hypot(s.x - x, s.z - z) < STREETSIGN_MIN_SPACING_M)) continue;
      if (offCarriageway(x, z)) { pole = { x, z }; break; }
    }
    if (!pole) continue;
    const plate = (road: JunctionRoad, y: number): StreetSignPlate => {
      const { prefix, rest } = splitStreetName(road.name);
      const w = Math.max(1.6, Math.min(2.9, 1.4 + 0.085 * rest.length));
      return {
        name: road.name, prefix, rest,
        dirX: road.dirX, dirZ: road.dirZ,
        // PlaneGeometry local +X -> hướng đường; mặt biển vuông góc đường.
        yaw: Math.atan2(-road.dirZ, road.dirX),
        w, h: STREETSIGN_PLATE_H, y,
      };
    };
    signs.push({
      x: pole.x, z: pole.z,
      junctionX: c.jx, junctionZ: c.jz,
      plates: [plate(c.a, STREETSIGN_TOP_Y), plate(c.b, STREETSIGN_BOTTOM_Y)],
    });
  }
  return signs;
}

// --- Canvas drawing (pure ctx calls — check chạy được với ctx giả) --------

/** Vẽ 1 mặt biển: nền xanh, viền trắng, logo Hà Nội tròn, chữ trắng. */
export function drawStreetSignFace(
  ctx: CanvasRenderingContext2D,
  fullName: string,
  W: number,
  H: number,
): void {
  const { prefix, rest } = splitStreetName(fullName);
  ctx.fillStyle = STREETSIGN_BLUE;
  ctx.fillRect(0, 0, W, H);
  // Viền trắng trong.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(6, H * 0.035);
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - ctx.lineWidth * 2, H - ctx.lineWidth * 2);
  // Logo Hà Nội tròn ở góc trái: vòng tròn trắng + chữ H.
  const logoR = H * 0.30;
  const logoX = H * 0.42;
  const logoY = H * 0.5;
  ctx.beginPath();
  ctx.arc(logoX, logoY, logoR, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(5, H * 0.03);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(logoR * 1.15)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', logoX, logoY + logoR * 0.06);
  // Chữ: tiền tố nhỏ trên, tên lớn dưới, căn trái sau logo.
  const textX = logoX + logoR + H * 0.22;
  const maxW = W - textX - H * 0.18;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let prefixSize = Math.round(H * 0.26);
  ctx.font = `bold ${prefixSize}px Arial, sans-serif`;
  if (prefix) {
    while (prefixSize > 20 && ctx.measureText(prefix).width > maxW) {
      prefixSize -= 4;
      ctx.font = `bold ${prefixSize}px Arial, sans-serif`;
    }
    ctx.fillText(prefix, textX, H * 0.32);
  }
  let nameSize = Math.round(H * 0.44);
  ctx.font = `bold ${nameSize}px Arial, sans-serif`;
  while (nameSize > 24 && ctx.measureText(rest).width > maxW) {
    nameSize -= 4;
    ctx.font = `bold ${nameSize}px Arial, sans-serif`;
  }
  ctx.fillText(rest, textX, prefix ? H * 0.82 : H * 0.62);
}

/** Vẽ sọc cột đỏ-trắng xen kẽ (4 khoang, đỏ trên cùng như ảnh mẫu). */
export function drawPoleBands(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const bands = 4;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? STREETSIGN_RED : '#f5f5f5';
    ctx.fillRect(0, (H * i) / bands, W, H / bands + 1);
  }
}

function makePoleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawPoleBands(ctx, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Dựng toàn bộ biển tên đường của 1 map vào 1 Group (gọi trong buildCity3D). */
export function buildStreetSigns(map: GameMap): StreetSignBuildResult {
  const signs = planStreetSigns(map);
  const group = new THREE.Group();
  group.name = 'street-signs'; // autotest signbatch tìm group theo tên
  const textures: THREE.CanvasTexture[] = [];

  // Cột: 1 InstancedMesh + 1 texture sọc đỏ-trắng dùng chung.
  if (signs.length > 0) {
    const poleTex = makePoleTexture();
    if (poleTex) textures.push(poleTex);
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.07, STREETSIGN_POLE_H, 10);
    const poleMat = new THREE.MeshLambertMaterial(
      poleTex ? { map: poleTex } : { color: 0xd8d8d8 },
    );
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, signs.length);
    poles.castShadow = true;
    const dummy = new THREE.Object3D();
    signs.forEach((s, i) => {
      dummy.position.set(s.x, STREETSIGN_POLE_H / 2, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
    });
    group.add(poles);
  }

  // Biển: ATLAS (đợt 34 signalatlas, thay thế signsplit đợt 32):
  // mọi tên đường khác nhau của quận vẽ vào 1 canvas duy nhất
  // (1 ô 512×128 / tên, 8 cột) → 1 CanvasTexture + 1
  // MeshBasicMaterial cho mọi mặt biển. Mỗi mặt biển = 1 instance
  // của 1 InstancedMesh duy nhất (PlaneGeometry(1,1) chung, scale
  // theo độ dài tên như Mesh cũ); UV từng instance trỏ vào ô atlas
  // của tên mình qua attribute aAtlasUV (vec4 u0,v0,u1,v1) mà shader
  // remap trong onBeforeCompile (vMapUv = mix(min, max, vMapUv)).
  // 2 mặt của 1 biển (trước/sau đều đọc được, không lật chữ như
  // DoubleSide) chỉ lệch nhau 0,024m theo pháp tuyến, yaw lệch π.
  // Không còn 1 texture / tên (83–127 texture rời/quận) hay 1 mesh /
  // (tên, ô 250m) (111–163 mesh/quận): group biển còn 1 cột + 1
  // plate (+ 1 shop-sign-text do cityMesh add sau) = 3 renderable.
  // Plate luôn vẽ (boundingSphere 1 mesh phủ cả quận) nhưng chỉ là
  // 1 call cho ≤ 384 instance × 2 tri — rẻ hơn nhiều so với vẽ
  // từng mesh (tên, ô) khi vào frustum.
  const textureNames = [...new Set(
    signs.flatMap((s) => s.plates.map((p) => p.name)),
  )].sort();
  const atlas = buildStreetSignAtlas(textureNames);
  if (atlas.texture) textures.push(atlas.texture);
  let plateCount = 0;
  let plateMeshCount = 0;
  if (signs.length > 0) {
    const plateGeo = new THREE.PlaneGeometry(1, 1);
    const plateMat = new THREE.MeshBasicMaterial(
      atlas.texture ? { map: atlas.texture } : { color: 0x0d4da1 },
    );
    plateMat.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute vec4 aAtlasUV;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = mix( aAtlasUV.xy, aAtlasUV.zw, vMapUv );\n#endif',
      );
    };
    // Program cache: material này là material duy nhất dùng
    // aAtlasUV — key riêng để không lẫn với MeshBasicMaterial khác.
    plateMat.customProgramCacheKey = () => 'street-sign-atlas';
    const totalFaces = signs.length * 4;
    const plateMesh = new THREE.InstancedMesh(plateGeo, plateMat, totalFaces);
    const uvData = new Float32Array(totalFaces * 4);
    const dummy = new THREE.Object3D();
    for (const s of signs) {
      for (const p of s.plates) {
        const rect = atlas.rects.get(p.name);
        const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw); // mặt trước
        for (const side of [1, -1]) {
          const i = plateCount;
          dummy.position.set(s.x + nx * 0.012 * side, p.y, s.z + nz * 0.012 * side);
          dummy.rotation.set(0, side === 1 ? p.yaw : p.yaw + Math.PI, 0);
          dummy.scale.set(p.w, p.h, 1);
          dummy.updateMatrix();
          plateMesh.setMatrixAt(i, dummy.matrix);
          if (rect) {
            uvData[i * 4] = rect.u0;
            uvData[i * 4 + 1] = rect.v0;
            uvData[i * 4 + 2] = rect.u1;
            uvData[i * 4 + 3] = rect.v1;
          }
          plateCount++;
        }
      }
    }
    plateMesh.instanceMatrix.needsUpdate = true;
    plateGeo.setAttribute('aAtlasUV', new THREE.InstancedBufferAttribute(uvData, 4));
    group.add(plateMesh);
    plateMeshCount = 1;
  }

  return {
    group,
    signs,
    textureNames,
    poleCount: signs.length,
    plateCount,
    plateMeshCount,
    atlasCols: atlas.cols,
    atlasRows: atlas.rows,
    dispose: () => { for (const t of textures) t.dispose(); },
  };
}
