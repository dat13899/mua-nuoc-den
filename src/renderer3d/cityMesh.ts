// WebGL 3D Batched City Mesh Builder (F4map-style) for Hanoi OSM + MS AI maps.
// Merges thousands of buildings, roads, landuse & railways into a handful
// of GPU draw calls with hardware Z-buffer, vertex-color AO, animated water
// shader, and 3D metro viaducts. Windows + static door recesses are baked
// into the building mesh (so the interior cutaway hides them with the
// building); night-lit windows live in one extra mesh whose opacity
// follows the day/night cycle. Trees come from park/grass landuse plus a
// deterministic street scatter (same rules as the 2D scatterTrees).

import * as THREE from 'three';
import type { GameMap, MapBuilding } from '../mapData';
import { distToSegment, mulberry32, pointInPoly, polyBBox, polyCentroid } from '../iso';
import { insideAnyWater } from '../zombies';
import { computeDoor, type DoorInfo } from '../interior';
import { roofColorFor, wallColorFor } from '../render';
import { createDstreeBillboards, DSTREE_ENABLED } from './dstree3d';
import { DSCAR_ENABLED } from './dscar3d';
import { DSMOTORBIKE_ENABLED } from './dsmotorbike3d';
import { setDsNightFactor } from './dsnight3d';
import {
  createDshouseDecals,
  dsDoorDecalSize,
  dsRailingDecalSize,
  dsSignDecalSize,
  dsSignTextRect,
  dsWinDecalSize,
  DSHOUSE_DECAL_OFF,
  DSHOUSE_DOOR_DECAL_OFF,
  DSHOUSE_ENABLED,
  DSHOUSE_MAX_H,
  DS_WALL_TILE_FILES,
  dsWallTileVariant,
  loadDshouseWallTexture,
  type DshouseDecalIndex,
  type DshouseDecalSpot,
} from './dshouse3d';
import { buildStreetSigns, type StreetSign } from './streetsigns3d';
import {
  connectPowerWires,
  pickTrafficLights,
  trafficLightCorners,
  POWER_POLE_H,
  POWER_POLE_MAX,
  POWER_POLE_MIN_GAP,
  POWER_POLE_MIN_HALF_W,
  POWER_POLE_MIN_JUNCTION,
  POWER_POLE_OFFSET,
  POWER_POLE_SPACING,
  POWER_WIRE_SAG,
  TRAFFIC_LAMP_DIM,
  TRAFFIC_LAMP_LIT,
  TRAFFIC_LAMP_Y,
  TRAFFIC_POLE_H,
  type PowerPole,
  type PowerWire,
  type TrafficLightSpot,
  type TrafficPhase,
} from './streetlife3d';
import {
  buildShopSignTextMesh,
  planShopFrontProps,
  type ShopFrontProps,
  shopKindForCat,
} from './shopsigns3d';
import {
  hexToRgb01,
  mergeStreetTrees,
  PARKED_CAR_COLORS,
  PARKED_CAR_DIMS,
  PARKED_CAR_MAX,
  PARKED_CAR_MIN_GAP,
  PARKED_CAR_MIN_HALF_W,
  PARKED_CAR_MIN_JUNCTION,
  PARKED_CAR_OFFSET,
  PARKED_CAR_SPACING,
  PARKED_TRUCK_COLORS,
  PARKED_TRUCK_MAX,
  PARKED_TRUCK_MIN_GAP,
  PARKED_TRUCK_MIN_JUNCTION,
  PARKED_TRUCK_OFFSET,
  PARKED_TRUCK_SPACING,
  STREET_BIN_MAX,
  STREET_BIN_MIN_GAP,
  STREET_BIN_MIN_JUNCTION,
  STREET_BIN_OFFSET,
  STREET_BIN_SPACING,
  STREET_PROPS_SPAWN_CLEAR,
  STREET_TREE_CANOPY_COLORS,
  STREET_TREE_CLEARANCE,
  STREET_TREE_MAX,
  STREET_TREE_MIN_GAP,
  STREET_TREE_MIN_HALF_W,
  STREET_TREE_MIN_JUNCTION,
  STREET_TREE_OFFSET,
  STREET_TREE_SPACING,
  type ParkedCar,
} from './streetprops3d';

export interface City3DBuildResult {
  group: THREE.Group;
  waterUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 }; uNight: { value: number } };
  landmarks: { name: string; x: number; y: number; z: number; priority: number }[];
  lakeCenter: { x: number; z: number };
  stats: { buildings: number; triangles: number; drawCallsEst: number };
  /** Instantly hides/restores building bIdx in the batched GPU mesh for 3D interior cutaway. */
  setCutawayBuilding: (bIdx: number | null) => void;
  /** Night-lit window glow: 0 = day (hidden), 1 = full night glow. Driven by applySkyLighting. */
  setNightFactor: (f: number) => void;
  /** Đợt 16 streetlife — đổi màu 3 bóng đèn giao thông theo phase
   *  (xanh/vàng/đỏ theo phút game); chỉ chạm instanceColor khi phase
   *  đổi (main3d gọi mỗi frame nhưng early-return khi phase cũ). */
  setTrafficPhase: (phase: TrafficPhase) => void;
  /** Đợt 21 shopsigns — biển chữ + props mặt phố của quận đang build.
   *  Đợt 24 streetpolish: bands = số dải tầng trệt (1 / biển).
   *  Đợt 26 bandall: bands = số dải tầng trệt (1 / nhà, 1 / cửa). */
  shopFront: { signs: number; textQuads: number; motorbikes: number; stalls: number; pots: number; bins: number; bands: number };
  /** Đợt 25 trashloot — plan props mặt phố đầy đủ (vị trí từng xe
   *  máy / sạp / chậu / thùng) để entry [E] tìm thùng rác gần nhất
   *  theo khoảng cách (findNearestTrashBin ở main3d), như
   *  street.parkedCars cho cốp xe. Chỉ expose plan đã tính (không
   *  thêm mesh — bins đã vẽ trong b2-streetprops, +0 draw call). */
  shopFrontProps: ShopFrontProps;
  /** Biển tên đường Hà Nội (loop8-streetsigns): cột ở nút giao 2 đường có tên. */
  streetSigns: StreetSign[];
  /** Giải phóng CanvasTexture của biển (gọi khi loadZone dỡ group cũ). */
  disposeStreetSigns: () => void;
  /** B2 — plan đường phố / bờ hồ của quận đang build (curb, vạch, lan can, đồ). */
  street: StreetDetails;
  /** Cây của quận (planCityDetails — vị trí tán cây để sét đánh
   *  bén lửa cây, lightningfire3d). */
  trees: CityTreeSpot[];
  /** Cửa sổ của quận (planCityDetails — vị trí cửa sổ thật để
   *  interior3d vẽ ván chắn cửa sổ, đợt 16). */
  windows: CityWindow[];
}

class GeomBuilder {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];
  uv: number[] = [];

  /** True once any pushed primitive carried UVs (explicit uvs or the
   *  planar default below — a material with `map` never hits a missing
   *  attribute). */
  hasUV = false;

  /** Planar UV by dominant normal (~0.35/m, stucco tile repeats every
   * ~2.9m): walls map (along-wall, up), roofs map (x, z). Default for
   *  every triangle that does not pass explicit `uvs` (B2 asphalt). */
  private pushUv(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    const s = 0.35;
    if (Math.abs(ny) > 0.5) this.uv.push(x * s, z * s);
    else if (Math.abs(nx) > Math.abs(nz)) this.uv.push(z * s, y * s);
    else this.uv.push(x * s, y * s);
  }

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    r: number, g: number, b: number,
    ra = r, ga = g, ba = b,
    rb = r, gb = g, bb = b,
    rc = r, gc = g, bc = b,
    uvs?: [number, number, number, number, number, number],
  ): void {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.col.push(ra, ga, ba, rb, gb, bb, rc, gc, bc);
    if (uvs) { this.hasUV = true; this.uv.push(...uvs); }
    else {
      this.pushUv(ax, ay, az, nx, ny, nz);
      this.pushUv(bx, by, bz, nx, ny, nz);
      this.pushUv(cx, cy, cz, nx, ny, nz);
      this.hasUV = true;
    }
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    rBot: number, gBot: number, bBot: number,
    rTop = rBot, gTop = gBot, bTop = bBot,
    uvs?: [number, number, number, number, number, number, number, number],
  ): void {
    // a,b = bottom; c,d = top (CCW)
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rBot, gBot, bBot, rTop, gTop, bTop, uvs ? [uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]] : undefined);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rTop, gTop, bTop, rTop, gTop, bTop, uvs ? [uvs[0], uvs[1], uvs[4], uvs[5], uvs[6], uvs[7]] : undefined);
  }

  toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.hasUV) geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geom.computeBoundingSphere();
    return geom;
  }
}

/** Hash giả-ngẫu nhiên deterministic [0, 1) — export để check +
 *  autotest tính lại đúng tỉ lệ màu cửa sáng theo cùng công thức
 *  build (không copy công thức sang file khác). */
export function hash01(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hex01(hex: number): [number, number, number] {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
}

function mix01(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] * t + b[0] * (1 - t), a[1] * t + b[1] * (1 - t), a[2] * t + b[2] * (1 - t)];
}

const WHITE01: [number, number, number] = [1, 1, 1];

/**
 * 3D building colours (B1 — bảng màu Hà Nội nhìn thấy được, kiểu
 * F4map): tường giữ 95% màu gốc (trộn 5% về trắng), mái giữ 85%
 * (trộn 15% về trắng) — không vàng Pháp cổ riêng, không kính xanh
 * cao ốc. Towers keep the near-white glass palette; hospitals keep a
 * warm off-white (đợt 21 warmhanoi: trắng xanh cũ làm Bạch Mai trắng
 * bệch trên ảnh góc cao).
 */
export function buildingColors3D(b: MapBuilding, idx: number): { wall: [number, number, number]; roof: [number, number, number] } {
  const u = hash01(idx);
  // Crisp F4map architectural white palette (bright clean white roofs & walls, subtle glass tint on towers)
  if (b.h >= 20 || (b.cat === 'commercial' && b.h >= 14)) {
    return {
      wall: [0.88, 0.96, 0.97],
      roof: [0.92, 0.97, 0.98],
    };
  }
  if (b.cat === 'hospital') {
    // Đợt 21 warmhanoi: trắng ấm thay vì trắng xanh phát sáng
    // ([0.94,0.98,0.96] cũ làm cả khu Bạch Mai trắng bệch trên ảnh
    // góc cao). Vẫn rõ là bệnh viện sáng màu, chỉ bớt chói.
    return {
      wall: [0.87, 0.90, 0.86],
      roof: [0.84, 0.88, 0.86],
    };
  }
  const v = 0.96 + u * 0.04;
  // loop12-eyefix: kiểm mắt thấy mái/tường nhà nhỏ ra xám nhợt
  // (#b8b8b6, R≈G≈B) — mix01(a, b, t) = a*t + b*(1−t) nên trọng số
  // cũ 0.45/0.15 nghĩa là mái CHỈ GIỮ 45% màu gốc (55% trắng),
  // tường chỉ giữ 15% (85% trắng) — màu ngói đỏ/vàng đất bị giết
  // hẳn. Đảo lại: mái giữ 85% màu gốc (trộn 15% về trắng), tường
  // giữ 95% (trộn 5% về trắng). Tháp/hospital vẫn giữ palette
  // trắng F4map riêng ở trên.
  const roof = mix01(hex01(roofColorFor(b.cat, idx)), WHITE01, 0.85);
  const wallBase = mix01(hex01(wallColorFor(b.cat, idx, 'E')), WHITE01, 0.95);
  return {
    wall: [wallBase[0] * v, wallBase[1] * v, wallBase[2] * v],
    roof,
  };
}

/** Stucco / bê-tông cho tường nhà: procedural canvas texture (không
 * tải ảnh ngoài) — hạt speckle + vết loang thạch cao nhạt trên nền
 * gần trắng, nhân với vertexColors nên bảng màu tường giữ nguyên.
 * Trả null khi không có document (node check) — material map lúc đó
 * để trống, UV vẫn được bake sẵn trong geometry. */
function makeStuccoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fbfaf7';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const g = 200 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${g},${g},${g - 6},${0.05 + Math.random() * 0.09})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
  }
  for (let i = 0; i < 14; i++) {
    const r = 6 + Math.random() * 16;
    const cx = Math.random() * S, cy = Math.random() * S;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, 'rgba(178,172,160,0.10)');
    grad.addColorStop(1, 'rgba(178,172,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- city detail planning (pure data, no THREE objects) ---------------------
// planCityDetails computes windows, static door recesses and trees for one
// map, deterministically (hash/seed per building, never Math.random), so a
// house looks the same on every load. buildCity3D turns the plan into
// geometry; the check script asserts on the plan directly.

export interface CityWindow {
  bIdx: number;
  /** quad centre (world x, height y, world z) */
  x: number; y: number; z: number;
  /** outward wall normal */
  nx: number; nz: number;
  /** along-wall unit vector */
  ux: number; uz: number;
  w: number; h: number;
  lit: boolean;
  streetFacing: boolean;
  edgeLen: number;
  /** window row (0 = ground floor — only these get a frame quad). */
  floor: number;
}

export interface CityDoorQuad {
  bIdx: number;
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  edgeLen: number;
  /** distance from the door edge midpoint to the nearest road (m) */
  roadDist: number;
}

export interface CityTreeSpot {
  x: number; z: number;
  scale: number;
  color: number;
  /** 'street' = cây vỉa hè dọc lề đường (đợt 15 streetprops); các
   *  source khác đã có từ trước (park / scatter / lake). */
  source: 'park' | 'scatter' | 'lake' | 'street';
}

/** B1 — ban công tầng trên (mặt tiền phố): sàn nhô ra + lan can. */
export interface CityBalcony {
  bIdx: number;
  /** slab centre (world x, height y, world z) — slab top at y */
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; depth: number;
  floor: number;
}

/** B1 — mái hiên di động tầng trệt (mặt tiền phố): tấm nghiêng + diềm. */
export interface CityAwning {
  bIdx: number;
  /** inner top edge centre (at the wall, y ~ 2.95) */
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number;
  color: [number, number, number];
}

/** B1 — biển hiệu tầng 1, treo trên cửa chính. */
export interface CitySign {
  bIdx: number;
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  color: [number, number, number];
  /** Loại nhà (mapData cat: house/apartments/commercial/school/
   *  industrial/hospital/religious/government) — đợt 24
   *  streetpolish: biển theo loại nhà (bệnh viện -> THUỐC TÂY,
   *  trường -> TẠP HÓA). */
  cat: string;
  /** Độ dài cạnh tường mặt tiền (m) — đợt 24: dải tầng trệt
   *  không vượt quá tường (dải căn giữa cửa, rộng <= cạnh). */
  edgeLen: number;
  /** Đợt 37: nhà này có tường 2D không (DSHOUSE_ENABLED && h <= 15)
   *  — quyết định chữ biển đặt theo khung 3D cũ hay theo tấm gỗ
   *  của decal biển ai-v2 (xem dsSignTextRect). */
  dsWall: boolean;
}

/** Đợt 26 bandall — dải tầng trệt: 1 dải / nhà (1 / cửa), không
 *  chỉ nhà có biển. Dùng đúng hình học cửa (mid/nx/edgeLen) mà
 *  biển đang dùng; `w` tính y hệt công thức rộng biển để dải
 *  nhà có biển giữ nguyên hình học cũ. */
export interface CityBand {
  bIdx: number;
  x: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  /** Rộng "biển" tương đương — dải rộng = min(edgeLen, max(w + 1, 3)). */
  w: number;
  /** Độ dài cạnh tường mặt tiền (m) — dải không vượt quá tường. */
  edgeLen: number;
}

/** Đợt 24 streetpolish — dải tầng trệt: quad tối hơn tường 1 nấc,
 *  0–2,9m trên tường mặt phố của mọi nhà (đợt 26 bandall: trước
 *  đây chỉ nhà có biển; dưới mái hiên 2,95m và biển 3,05m), đọc
 *  ra "tầng trệt" mà không cần texture mới.
 *  1 quad (2 tris) / nhà, gộp vào mesh nhà (+0 draw call).
 *  Tường đã có AO dọc (đáy ×0,88, đỉnh ×1,0) nên dải phải tối
 *  hẳn hơn ×0,78 ban đầu: ×0,78 chỉ tối hơn tường ngay trên nó
 *  (~×0,92 ở y=2,9m) có ~7% trên màn (0,78 linear -> ~0,89
 *  sRGB) — đo ảnh closeup 2026-12-11: trong dải chỉ tối hơn
 *  ngoài dải ~10%, mắt không đọc ra dải. ×0,58 cho ~19% tối
 *  hơn trên màn, đọc ra dải rõ mà chưa đen hẳn. */
export const CITY_BAND_H = 2.9;
export const CITY_BAND_DIM = 0.58;
/** Offset dải khỏi mặt tường: sau tường (0), trước cửa sổ/khung
 *  cửa/biển (0,02) để dải làm nền cho mọi chi tiết tầng trệt. */
export const CITY_BAND_OFF = 0.01;

/** B1 — khối trên mái: tum cầu thang / bồn nước inox / khối HVAC. */
export interface CityRoofBox {
  bIdx: number;
  kind: 'tum' | 'tank' | 'hvac';
  /** box centre (world x, roof height y, world z) */
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  color: [number, number, number];
}

export interface CityDetails {
  windows: CityWindow[];
  litWindows: CityWindow[];
  doors: CityDoorQuad[];
  trees: CityTreeSpot[];
  balconies: CityBalcony[];
  awnings: CityAwning[];
  signs: CitySign[];
  /** Đợt 26 bandall — dải tầng trệt: 1 dải / cửa (mọi nhà),
   *  cùng thứ tự bIdx với doors. */
  bands: CityBand[];
  /** bIdx of low flat-roof houses that get a parapet rim. */
  parapets: number[];
  /** bIdx of rectangular low houses that get a gable roof. */
  slopedRoofs: number[];
  roofBoxes: CityRoofBox[];
}

/** Window geometry (m). */
export const CITY_WIN_W = 0.95;
export const CITY_WIN_H = 1.25;
export const CITY_WIN_FRAME = 0.24;
/** Fraction of windows that glow warm at night (deterministic hash).
 *  0.35: ~85% nhà có ≥1 cửa sáng, trung vị 3 cửa/nhà — đủ để phố
 *  đọc được từ xa mà không thành "phố Giáng sinh" (pin [0.15, 0.40]
 *  ở check_3d_city). */
export const CITY_LIT_FRAC = 0.35;
/** Đợt 21 nightrain — tầng trệt sáng nhiều hơn tầng trên: cửa tầng
 *  trệt (y=1.9m) là tầng duy nhất đọc được rõ từ góc phố (camera
 *  nhìn dọc đường, tường 2 bên quay lưng); tầng trên giữ thấp hơn
 *  để tỉ lệ chung vẫn trong [0.30, 0.40] (pin check_nightwindows). */
export const CITY_LIT_FRAC_GROUND = 0.43;
export const CITY_LIT_FRAC_UPPER = 0.23;
/** Static door recess (m) — dark opening the hinged panel covers when closed. */
export const CITY_DOOR_W = 1.7;
export const CITY_DOOR_H = 2.5;
/** B1 — balcony slab depth (m). */
export const CITY_BALCONY_DEPTH = 0.9;
/** B1 — parapet rim height above the flat roof (m). */
export const CITY_PARAPET_H = 0.45;
/** B1 — gable roof ridge rise above the flat roofline (m). */
export const CITY_SLOPE_RISE = 0.9;
/** B1 — mái hiên di động Hà Nội: xanh lá / đỏ / xanh dương / vàng. */
export const AWNING_COLORS: [number, number, number][] = [
  [0.18, 0.49, 0.31],
  [0.69, 0.23, 0.18],
  [0.18, 0.37, 0.64],
  [0.85, 0.66, 0.13],
];
/** B1 — biển hiệu tầng 1: đỏ / vàng / xanh dương / trắng. */
export const SIGN_COLORS: [number, number, number][] = [
  [0.78, 0.16, 0.12],
  [0.92, 0.72, 0.10],
  [0.12, 0.32, 0.62],
  [0.94, 0.93, 0.88],
];
/** Đợt 21 shopsigns — mái hiên sọc: 5 dải xen kẽ màu / trắng ngà
 *  (kiểu mái hiên vải Hà Nội trong ảnh mẫu tube-houses.jpg). */
export const AWNING_STRIPES = 5;
/** Đợt 15 — đèn cửa sổ sáng ban đêm: 3 vàng ấm + 1 trắng tuýp
 *  (đa số ấm để phố vàng về đêm; vẫn giữ 1 tuýp trắng cho nhà
 *  dùng đèn huỳnh quang — pin check_b1city3d: ≥4 màu, có trắng
 *  tuýp gần trắng + có vàng ấm). */
export const LIT_COLORS_3D: [number, number, number][] = [
  [1.0, 0.72, 0.32],
  [1.0, 0.62, 0.22],
  [0.95, 0.68, 0.38],
  [0.95, 0.97, 1.0],
];
/** loop12-lights — đèn đường phát sáng ban đêm (batch vào lit mesh,
 *  0 draw call mới): mỗi cột đèn = 1 đĩa vũng phẳng mặt đường
 *  + 1 quầng ở đầu đèn. Đợt 24 streetpolish: nón sáng đã bỏ. */
export const LAMP_GLOW_HEAD_Y = 4.85;
/** Bán kính vũng sáng (m). Đợt 21 nightrain: 2.2 -> 3.2m để vũng
 *  sáng đọc được ở góc phố (probe: vũng r=2.2m ở 30m chỉ ~30px,
 *  chìm giữa đường tối). Đợt 22 lampcone: đĩa vũng phẳng dùng
 *  cùng bán kính 3.2m — thử 4.5m thì đĩa đọc thành UFO bát giác
 *  khổng lồ (ảnh lần 3), vì vậy quay về 3.2m. Đợt 24
 *  streetpolish: nón sáng đã bỏ hẳn nên đây chỉ còn là bán
 *  kính đĩa vũng phẳng. */
export const LAMP_POOL_RADIUS = 3.2;
/** Tối đa cột đèn mỗi quận. Đợt 21 nightrain: 80 -> 1200 — 80 cột
 *  trải trên 115-179km đường/quận thì điểm phố điển hình cách đèn
 *  gần nhất ~95m (p50), ngoài khung nhìn góc phố (~37m đường nhìn
 *  thấy ở dist 42/phi 0.66) nên đêm vẫn không thấy vũng sáng; probe
 *  đo thật: 160 cột đèn gần spawn còn 40m, 320 cột vẫn 40m (vũng
 *  ngoài khung cả 4 hướng nhìn — stride toàn cục thưa ~265m dọc
 *  đường). 1200 cột ~= giữ mỗi ứng viên thứ 2 (ứng viên mỗi 35m
 *  dọc đường) -> đèn cách nhau ~70m dọc đường, điểm phố điển
 *  hình cách đèn gần nhất ~20-30m, vũng sáng (r=3.2m) lọt khung
 *  thường xuyên. Chi phí: +1200 cột × 6 tris vào mesh streetprops
 *  batched + 1200 × 42 đỉnh vào lit mesh, +0 draw call (trần 2
 *  call/quận còn nguyên). Đèn mỗi 70m dọc đường là mật độ thật
 *  của phố Hà Nội có đèn. */
export const LAMP_MAX_PER_ZONE = 1200;
/** y vệt sáng mặt đường (trên vạch tim đường cao nhất 0.165, dưới
 *  không đáng kể so với tầm nhìn camera — không z-fight). */
export const LAMP_POOL_Y = 0.17;
/** Màu quầng ở đầu đèn: giữ sáng như cũ (đây là bóng đèn, phải
 *  là điểm sáng nhất).
 *  Đợt 24 streetpolish: NÓN SÁNG ĐÃ BỎ HẲN — LAMP_GLOW_TOP /
 *  LAMP_GLOW_BASE / LAMP_GLOW_BASE_Y đã xóa cùng vòng push nón.
 *  Lý do: nón đã dim tới ~0,02–0,04 màu mà vẫn để lại viền kim
 *  cương mờ ở giữa vũng (đáy nón 4 cạnh vs đĩa 8 cạnh); từ camera
 *  chéo trên cao chóp 3D KHÔNG BAO GIỜ đọc ra "ánh sáng", chỉ
 *  đĩa phẳng mới đọc ra vũng. Bỏ nón giải phóng 12 đỉnh + 4 tris
 *  / đèn (1.200 đèn = −4.800 tris/quận), đúng ngân sách cho dải
 *  tầng trệt đợt 24 (đo thật: BM 394.466/400k, HC 408.881/450k). Đĩa vũng + quầng đầu đèn
 *  ở lại, đủ đọc "vũng sáng" (ảnh đêm đối chiếu đợt 22). */
export const LAMP_HEAD_GLOW: [number, number, number] = [1.0, 0.88, 0.60];
/** Màu vệt sáng: tâm ấm sáng -> vành mờ. Đợt 22 lampcone: tâm
 *  0.85 (không 1.0 — trắng chói) + rìa 0.0 để additive fade
 *  hẳn vào đêm, không còn biên cứng (rìa 0.52 đọc thành UFO
 *  bát giác ở ảnh lần 3). */
export const LAMP_POOL_CENTER: [number, number, number] = [0.85, 0.68, 0.38];
export const LAMP_POOL_EDGE: [number, number, number] = [0.0, 0.0, 0.0];
/** Số đỉnh lit mesh mỗi cột đèn: vệt quạt 8 tam giác (24) +
 *  quầng đầu đèn 1 quad (6) = 30. Đợt 24 streetpolish: bỏ nón
 *  sáng (−12 đỉnh/đèn: 42 -> 30). */
export const LAMP_GLOW_VERTS = 30;
/** Số đỉnh lit mesh mỗi cửa sổ sáng: quầng mờ 1 quad (6) + ô sáng
 *  1 quad (6) = 12 — quầng rộng hơn ô sáng để cửa đọc được từ xa
 *  ở zoom chơi, vẫn gộp chung lit mesh (0 draw call mới). */
export const LIT_WINDOW_VERTS = 12;
/** Hệ số mờ của quầng so với ô sáng (màu quầng = màu ô × 0.42). */
export const LIT_HALO_DIM = 0.42;

/** Target scattered (street) trees for a Hoang-Cau-sized zone (~2.9 km2);
 * scales with the map extent so tree density stays ~2D-like everywhere. */
export function cityScatterTarget(map: GameMap): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const extentKm2 = ((maxX - minX) * (maxY - minY)) / 1e6;
  return Math.min(300, Math.max(150, Math.round((180 * extentKm2) / 2.93)));
}

/** Coarse spatial grid over road segments: nearest-road queries in O(nearby). */
class RoadGrid {
  private readonly cell = 25;
  // Numeric cell keys (cells stay within +-512 of the origin) — string
  // keys showed up hot in profiling (millions of lookups per zone load).
  private readonly grid = new Map<number, { x1: number; z1: number; x2: number; z2: number; w: number }[]>();
  private key(cx: number, cy: number): number { return (cx + 512) * 1024 + (cy + 512); }

  constructor(roads: GameMap['roads']) {
    for (const r of roads) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const seg = { x1: r.pts[i][0], z1: r.pts[i][1], x2: r.pts[i + 1][0], z2: r.pts[i + 1][1], w: r.w };
        const loX = Math.floor(Math.min(seg.x1, seg.x2) / this.cell);
        const hiX = Math.floor(Math.max(seg.x1, seg.x2) / this.cell);
        const loY = Math.floor(Math.min(seg.z1, seg.z2) / this.cell);
        const hiY = Math.floor(Math.max(seg.z1, seg.z2) / this.cell);
        for (let cx = loX; cx <= hiX; cx++) {
          for (let cy = loY; cy <= hiY; cy++) {
            const k = this.key(cx, cy);
            const list = this.grid.get(k);
            if (list) list.push(seg);
            else this.grid.set(k, [seg]);
          }
        }
      }
    }
  }

  private cellSegs(cx: number, cy: number): { x1: number; z1: number; x2: number; z2: number; w: number }[] {
    return this.grid.get(this.key(cx, cy)) ?? [];
  }

  /** Distance to the nearest road segment; rings expand until the best
   * distance is provably exact (no unsearched segment can beat it). */
  nearestDist(x: number, z: number): number {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    let best = Infinity;
    for (let r = 0; ; r++) {
      for (let gx = cx - r; gx <= cx + r; gx++) {
        for (let gy = cy - r; gy <= cy + r; gy++) {
          if (r > 0 && Math.abs(gx - cx) < r && Math.abs(gy - cy) < r) continue;
          for (const s of this.cellSegs(gx, gy)) {
            const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
            if (d < best) best = d;
          }
        }
      }
      if (best <= r * this.cell) break;
    }
    return best;
  }

  /** Closest point on any road segment within 20m (3x3 cells cover it), or null. */
  nearestPoint(x: number, z: number): { x: number; z: number; d: number } | null {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    let best: { x: number; z: number; d: number } | null = null;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of this.cellSegs(gx, gy)) {
          const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
          const len2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / len2));
          const px = s.x1 + dx * t, pz = s.z1 + dz * t;
          const d = Math.hypot(x - px, z - pz);
          if (!best || d < best.d) best = { x: px, z: pz, d };
        }
      }
    }
    return best;
  }

  /** True when (x, z) is on/near a road (half-width + 2.5m clearance, 2D rule). */
  nearRoad(x: number, z: number): boolean {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of this.cellSegs(gx, gy)) {
          if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) < s.w / 2 + 2.5) return true;
        }
      }
    }
    return false;
  }

  /** Đợt 15 streetprops — true khi (x, z) đứng NGOÀI mọi làn đường
   *  với biên >= margin: khoảng cách tới mọi đoạn đường gần đó trừ
   *  nửa rộng của đoạn đó >= margin. 3x3 ô đủ vì mọi đoạn có làn
   *  chứa được điểm đều phải đi qua một trong 9 ô quanh điểm
   *  (cùng lý luận như nearRoad). Cây vỉa hè cần clearOfRoad >= 0.5m
   *  để không mọc giữa đường dù là đường cắt ngang gần ngã rẽ. */
  clearOfRoad(x: number, z: number, margin: number): boolean {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of this.cellSegs(gx, gy)) {
          if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) - s.w / 2 < margin) return false;
        }
      }
    }
    return true;
  }

  /** True when a road segment passes within d metres. Unlike
   * nearestDist this search is BOUNDED (rings only up to ceil(d/cell))
   * — nearestDist quét vòng mở rộng tới khi gặp đường gần nhất, gọi
   * hàng nghìn lần (lan can ven hồ) sẽ chậm tới hàng chục giây. */
  nearWithin(x: number, z: number, d: number): boolean {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    const R = Math.max(0, Math.ceil(d / this.cell));
    for (let r = 0; r <= R; r++) {
      for (let gx = cx - r; gx <= cx + r; gx++) {
        for (let gy = cy - r; gy <= cy + r; gy++) {
          if (r > 0 && Math.abs(gx - cx) < r && Math.abs(gy - cy) < r) continue;
          for (const s of this.cellSegs(gx, gy)) {
            if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) < d) return true;
          }
        }
      }
    }
    return false;
  }
}

/** Coarse spatial grid over building footprints (same idea as BLD_CELL). */
class BuildingGrid {
  private readonly cell = 25;
  private readonly grid = new Map<number, number[]>();
  private key(cx: number, cy: number): number { return (cx + 512) * 1024 + (cy + 512); }

  constructor(private readonly map: GameMap) {
    for (let i = 0; i < map.buildings.length; i++) {
      const bb = polyBBox(map.buildings[i].poly);
      for (let gx = Math.floor(bb.minX / this.cell); gx <= Math.floor(bb.maxX / this.cell); gx++) {
        for (let gy = Math.floor(bb.minY / this.cell); gy <= Math.floor(bb.maxY / this.cell); gy++) {
          const k = this.key(gx, gy);
          const list = this.grid.get(k);
          if (list) list.push(i);
          else this.grid.set(k, [i]);
        }
      }
    }
  }

  insideAny(x: number, z: number): boolean {
    const list = this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return false;
    for (const i of list) {
      if (pointInPoly(x, z, this.map.buildings[i].poly)) return true;
    }
    return false;
  }
}

/** Bảng màu tán cây — cây vỉa hè (streetprops3d.ts,
 *  STREET_TREE_CANOPY_COLORS) phải dùng Y HỆT bảng này
 *  (check_streetprops3d so sánh trực tiếp). */
export const CANOPY_COLORS = [0x4a6a3a, 0x3f5f33, 0x55703f, 0x46663a];
/** Hoa phượng đỏ — chỉ cây ven hồ (B2), KHÔNG lẫn vào CANOPY_COLORS
 *  (cây park/scatter vẫn chỉ xanh). */
export const PHOENIX_RED = 0xc23b2a;

/** Tuỳ chọn build theo lưới điện (power3d): quận đã cắt thì cửa sổ
 *  các nhà không có điện không sáng nữa — chỉ nhà trong
 *  `poweredBuildings` (được máy phát đang chạy cấp điện) mới giữ
 *  cửa sổ sáng. Không truyền opts thì giữ hành vi cũ (mọi nhà đều
 *  có thể sáng cửa sổ theo hash). */
export interface CityPowerOpts {
  powerOut?: boolean;
  poweredBuildings?: ReadonlySet<number>;
}

export function planCityDetails(map: GameMap, power?: CityPowerOpts): CityDetails {
  const windows: CityWindow[] = [];
  const litWindows: CityWindow[] = [];
  const doors: CityDoorQuad[] = [];
  const balconies: CityBalcony[] = [];
  const awnings: CityAwning[] = [];
  const signs: CitySign[] = [];
  const bands: CityBand[] = [];
  const parapets: number[] = [];
  const slopedRoofs: number[] = [];
  const roofBoxes: CityRoofBox[] = [];
  const roadGrid = new RoadGrid(map.roads);
  const nearestRoadDist = (x: number, y: number): number => roadGrid.nearestDist(x, y);

  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length < 3) continue;
    const h = Math.max(3.0, Math.min(55.0, b.h));
    const door: DoorInfo = computeDoor(b, nearestRoadDist);
    doors.push({
      bIdx,
      x: door.mid.x, y: 1.25, z: door.mid.y,
      nx: door.nx, nz: door.ny, ux: door.ux, uz: door.uy,
      w: Math.min(CITY_DOOR_W, (Math.hypot(door.edge[2] - door.edge[0], door.edge[3] - door.edge[1]) || 1.7) * 0.85),
      h: CITY_DOOR_H,
      edgeLen: Math.hypot(door.edge[2] - door.edge[0], door.edge[3] - door.edge[1]),
      roadDist: nearestRoadDist(door.mid.x, door.mid.y),
    });
    // Đợt 26 bandall — dải tầng trệt cho MỌI nhà (1/cửa): dùng đúng
    // hình học cửa; w tính y hệt rộng biển nên nhà có biển giữ
    // nguyên dải cũ (bandW = min(edgeLen, max(w + 1, 3))).
    bands.push({
      bIdx,
      x: door.mid.x, z: door.mid.y,
      nx: door.nx, nz: door.ny, ux: door.ux, uz: door.uy,
      w: Math.min(CITY_DOOR_W + 1.2, Math.max(1.0, doors[doors.length - 1].edgeLen * 0.8)),
      edgeLen: doors[doors.length - 1].edgeLen,
    });

    // Window floors: one row per ~3.2m of height, capped at 4 (towers keep
    // windows only on their lower floors — upper floors fade in fog).
    // Per-building cap (16) keeps the triangle budget sane on big
    // apartments. Đợt 32 winquota — quota chia theo (cạnh, tầng):
    // nhóm ứng viên theo (cạnh e, tầng f), xếp nhóm mặt phố trước,
    // tầng thấp trước, cạnh dài trước, rồi lấy vòng tròn 1 cửa/
    // nhóm/vòng cho tới hết quota (xem dưới). Trước đây sort mặt phố
    // + tầng thấp rồi slice(0,16) khiến cạnh dài nuốt hết quota: nhà
    // 12,8m có 16 cửa toàn tầng trệt, 3 tầng trên trống tường.
    const floors = Math.max(1, Math.min(4, Math.round(h / 3.2)));
    // Nhóm ứng viên theo (cạnh, tầng) — key `${e}:${f}`.
    const winGroups = new Map<string, { edge: number; streetFacing: boolean; floor: number; len: number; mx: number; mz: number; ux: number; uz: number; wins: CityWindow[]; taken: number }>();
    // Đợt 35 backcand: cạnh sau ngắn chưa đủ 1 ứng viên.
    const shortBackEdges: { e: number; len: number; mx: number; mz: number; ux: number; uz: number; nx: number; nz: number }[] = [];
    // Outward normal convention — SAME as the wall builder in buildCity3D:
    // signed area gives the winding, and outward is (wSign*uz, -wSign*ux).
    // (The polygon centroid is NOT a safe interior reference: for concave
    // L-shaped houses it can sit outside the house and flip the normal
    // inward, which would make those windows invisible — FrontSide.)
    let signedArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      signedArea += x1 * z2 - x2 * z1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;
    const streetEdges: { mx: number; mz: number; ux: number; uz: number; nx: number; nz: number; len: number; e: number }[] = [];
    for (let e = 0; e < ring.length; e++) {
      const [x1, z1] = ring[e];
      const [x2, z2] = ring[(e + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 2.2) continue;
      const ux = dx / len, uz = dz / len;
      const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
      // Outward normal (wall-builder convention).
      const nx = wSign * uz, nz = -wSign * ux;
      // Street-facing: a road within 20m roughly in front of the wall.
      const rp = roadGrid.nearestPoint(mx, mz);
      const streetFacing = Boolean(
        rp && rp.d < 20 &&
        ((rp.x - mx) * nx + (rp.z - mz) * nz) / (rp.d || 1) > 0.25,
      );
      if (streetFacing) streetEdges.push({ mx, mz, ux, uz, nx, nz, len, e });
      const spacing = streetFacing ? 3.0 : 5.5;
      const nWin = Math.floor((len - 0.6) / spacing);
      // Đợt 35 backcand: ghi nhớ cạnh sau ngắn (< 6,1m, chưa đủ 1 ứng
      // viên với spacing 5,5m) — chỉ dùng khi nhà hoàn toàn không có
      // ứng viên cạnh sau nào (xem sau vòng cạnh).
      if (nWin < 1) {
        if (!streetFacing) shortBackEdges.push({ e, len, mx, mz, ux, uz, nx, nz });
        continue;
      }
      for (let f = 0; f < floors; f++) {
        const yc = 1.9 + f * 3.0;
        if (yc + CITY_WIN_H / 2 > h - 0.3) break;
        for (let k = 0; k < nWin; k++) {
          const s = -((nWin - 1) * spacing) / 2 + k * spacing;
          // Lưới điện: nhà mất điện thì cửa sổ không sáng (trừ nhà
          // được máy phát cấp điện — xem power3d.poweredBuildingIds).
          // Đợt 21 nightrain: tầng trệt sáng nhiều hơn (CITY_LIT_FRAC_GROUND)
          // vì chỉ tầng trệt đọc được từ góc phố.
          const litFrac = f === 0 ? CITY_LIT_FRAC_GROUND : CITY_LIT_FRAC_UPPER;
          const lit = hash01(bIdx * 7 + e * 13 + f * 29 + k * 3 + 1) < litFrac
            && (!power?.powerOut || power.poweredBuildings?.has(bIdx) === true);
          const gk = `${e}:${f}`;
          let g = winGroups.get(gk);
          if (!g) {
            g = { edge: e, streetFacing, floor: f, len, mx, mz, ux, uz, wins: [], taken: 0 };
            winGroups.set(gk, g);
          }
          g.wins.push({
            bIdx,
            x: mx + ux * s, y: yc, z: mz + uz * s,
            nx, nz, ux, uz,
            w: CITY_WIN_W, h: CITY_WIN_H,
            lit, streetFacing, edgeLen: len, floor: f,
          });
        }
      }
    }
    // Đợt 35 backcand: CHỈ nhà bão hòa quota phố (≥16 ứng viên phố,
    // sẽ lấy đủ 16 cửa toàn phố) mà hoàn toàn không có ứng viên cạnh
    // sau thì mỗi cạnh sau ngắn được 1 cửa giữa cạnh / tầng — nhóm sau
    // đi vào quota đợt 33 như ứng viên thường (dự trữ tối đa 3).
    // Nhà chưa bão hòa không chạm: nhà nhỏ 1-2 cửa có mặt sau trống
    // không phải khuyết điểm thấy được, mà cấp ứng viên cho mọi nhà
    // 0-cửa-sau sẽ kéo tỉ lệ phố Phố Cổ 42,5% -> ~38-41% (đo thật:
    // toàn cục 38,4%, chỉ-cấp-1-cửa/nhà 41,2%), phá pin >= 40%.
    // Nhà mọi cạnh đều hướng phố (101/148) không có cạnh sau nào nên
    // không cứu được bằng luật ứng viên — chấp nhận 0 cửa sau (về
    // logic mọi mặt đều là mặt phố). Đo thật: 148 -> 101 nhà 16-cửa
    // toàn-phố, tổng cửa toàn map +59 (+0,03%), tỉ lệ phố không đổi.
    if (shortBackEdges.length > 0 && ![...winGroups.values()].some((g) => !g.streetFacing)) {
      const streetCand = [...winGroups.values()].filter((g) => g.streetFacing).reduce((s, g) => s + g.wins.length, 0);
      if (streetCand >= 16) {
        for (const se of shortBackEdges) {
          for (let f = 0; f < floors; f++) {
            const yc = 1.9 + f * 3.0;
            if (yc + CITY_WIN_H / 2 > h - 0.3) break;
            const lit = hash01(bIdx * 7 + se.e * 13 + f * 29 + 1) < (f === 0 ? CITY_LIT_FRAC_GROUND : CITY_LIT_FRAC_UPPER)
              && (!power?.powerOut || power.poweredBuildings?.has(bIdx) === true);
            const gk = `${se.e}:${f}`;
            let g = winGroups.get(gk);
            if (!g) {
              g = { edge: se.e, streetFacing: false, floor: f, len: se.len, mx: se.mx, mz: se.mz, ux: se.ux, uz: se.uz, wins: [], taken: 0 };
              winGroups.set(gk, g);
            }
            g.wins.push({
              bIdx,
              x: se.mx, y: yc, z: se.mz,
              nx: se.nx, nz: se.nz, ux: se.ux, uz: se.uz,
              w: CITY_WIN_W, h: CITY_WIN_H,
              lit, streetFacing: false, edgeLen: se.len, floor: f,
            });
          }
        }
      }
    }
    // Phân bổ quota 16 cửa/nhà theo (cạnh, tầng) — round-robin, mặt
    // phố trước, cạnh còn lại lấp phần thừa. Trong mỗi lớp lấy vòng
    // tròn 1 cửa/nhóm/vòng, nhóm xếp theo cạnh (cạnh dài trước) rồi
    // tầng trong cạnh. Mặt phố đi trước nên tỉ lệ cửa mặt phố giữ
    // nguyên như master (check_3d_city_assert cần >= 0,40 — Phố Cổ
    // trên master chỉ 45,5%; chia ngân sách cố định 10/6 hay 12/4
    // đều kéo Phố Cổ xuống dưới ngưỡng), đồng thời cửa trải đều
    // tầng/cạnh thay vì dồn tầng trệt như trước (sort mặt phố +
    // tầng thấp rồi slice(0,16) khiến nhà 12,8m có 16 cửa toàn tầng
    // trệt, 3 tầng trên trống tường). Tổng cửa/nhà vẫn <= 16 nên
    // tris/draw call không tăng.
    // Đợt 33 backwin — dự trữ 3 cửa cho cạnh sau + ưu tiên cạnh cửa:
    // mặt phố lấy tối đa 13 trước, cạnh sau lấy 3, phần thừa tràn lại
    // cho bên còn ứng viên (spillover 2 chiều, xem dưới). Trước đây
    // phố lấy trọn 16 nên ~2.400 nhà bão hòa quota phố (≥16 ứng viên
    // phố) mà 0 cửa cạnh sau dù có ứng viên sau; với 13/3 + spillover,
    // mọi nhà bão hòa có ứng viên sau đều có ≥1 cửa sau (đo thật:
    // 2.406 -> 0), tỉ lệ phố Phố Cổ 45,6% -> ~42,5% (pin >= 0,40 vẫn
    // pass, đã mô phỏng offline 4 mức 16/14/13/12 trước khi code:
    // 12/4 chỉ còn ~41,3%, sát pin quá nên không lấy). Cạnh sau lấy
    // theo cùng thứ tự cạnh-dài-rồi-tầng nên 3 cửa xếp chồng 3 tầng
    // trên cạnh sau dài nhất — tầng trên cạnh sau cũng có cửa.
    // SỬA (đợt 33, sau khi kiểm mắt): luật 13/3 cứng làm 33 nhà mất
    // hết cửa tầng trên ở CẠNH CỬA — nhà có >13 nhóm phố (4+ cạnh
    // phố, vd bIdx 62 HC: 28 nhóm phố) thì round-robin 13 suất dừng
    // trước khi tới nhóm của cạnh ngắn nhất, mà cạnh cửa thường là
    // cạnh ngắn (mặt tiền nhà ống). Vì vậy: (1) cạnh cửa xếp ĐẦU
    // trong lớp phố — mặt tiền chính luôn đủ cửa mọi tầng; (2) ngân
    // sách phố = min(16, max(13, số nhóm phố)): nhà nhiều nhóm phố
    // giữ nguyên bao phủ như đợt 32 (1 cửa/nhóm, tối đa 16), chỉ nhà
    // ít nhóm mới nhường 3 suất cho cạnh sau — tổng quota tối đa 19
    // (16 phố + 3 sau) và CHỈ với nhà S>13 có ứng viên sau (đo thật:
    // 372 nhà trên cả 4 quận, mỗi nhà +1..3 cửa, tổng cửa toàn map
    // +~0,6%, tris trong trần check). Tầng trên mặt phố được bảo
    // đảm như đợt 32: round-robin lấy 1 cửa/nhóm/vòng, nhóm (cạnh
    // đầu, tầng 1) luôn nằm trong 13 lượt đầu của lớp phố (đo thật: 0
    // nhà h>=9,6m thiếu cửa tầng >=2, cả floor>=1 lẫn floor>=2, trên
    // cả 4 quận — số 0/1/3/0 trong commit đợt 32 không tái hiện được
    // trên master hiện tại).
    const groups = [...winGroups.values()];
    // Xếp nhóm theo cạnh trước (mặt phố, cạnh dài trước), rồi tầng
    // trong mỗi cạnh: cạnh mặt tiền dài nhất có cửa đủ các tầng
    // (mặt tiền đọc như 1 facade hoàn chỉnh) thay vì tầng trệt của
    // nhiều cạnh nuốt hết quota. Nhóm trong cùng cạnh xếp tầng thấp
    // trước; round-robin dưới lấy 1 cửa/nhóm/vòng.
    // Đợt 33 backwin: cạnh cửa (chứa door.mid — chính là trung điểm
    // cạnh cửa) xếp đầu trong lớp của nó để mặt tiền chính luôn đủ
    // cửa mọi tầng; không sợ trùng cạnh khác (mid cách các cạnh còn
    // lại ít nhất nửa dài cạnh cửa, ngưỡng 0,05m chỉ phòng float).
    let doorEdgeIdx = -1;
    {
      let bestD = Infinity;
      for (let e = 0; e < ring.length; e++) {
        const [x1, z1] = ring[e];
        const [x2, z2] = ring[(e + 1) % ring.length];
        const d = distToSegment(door.mid.x, door.mid.y, x1, z1, x2, z2);
        if (d < bestD) { bestD = d; doorEdgeIdx = e; }
      }
      if (bestD > 0.05) doorEdgeIdx = -1;
    }
    const edgeInfo = new Map<number, { streetFacing: boolean; len: number }>();
    for (const g of groups) if (!edgeInfo.has(g.edge)) edgeInfo.set(g.edge, { streetFacing: g.streetFacing, len: g.len });
    const edgePos = new Map([...edgeInfo.entries()]
      .sort((a, b) => {
        if (a[1].streetFacing !== b[1].streetFacing) return a[1].streetFacing ? -1 : 1;
        const aDoor = a[0] === doorEdgeIdx, bDoor = b[0] === doorEdgeIdx;
        if (aDoor !== bDoor) return aDoor ? -1 : 1;
        return b[1].len - a[1].len;
      })
      .map(([e], i) => [e, i]));
    groups.sort((a, b) => (edgePos.get(a.edge)! - edgePos.get(b.edge)!) || (a.floor - b.floor));
    for (const g of groups) {
      g.wins.sort((a, b) => Math.abs((a.x - g.mx) * g.ux + (a.z - g.mz) * g.uz) - Math.abs((b.x - g.mx) * g.ux + (b.z - g.mz) * g.uz));
    }
    const takeFrom = (gs: typeof groups, budget: number): number => {
      let n = 0;
      while (n < budget) {
        let took = false;
        for (const g of gs) {
          if (n >= budget) break;
          const win = g.wins[g.taken];
          if (!win) continue;
          g.taken++;
          windows.push(win);
          if (win.lit) litWindows.push(win);
          n++;
          took = true;
        }
        if (!took) break;
      }
      return n;
    };
    const streetGroups = groups.filter((g) => g.streetFacing);
    const otherGroups = groups.filter((g) => !g.streetFacing);
    // Đợt 33 backwin: phố 13 + sau 3, spillover 2 chiều — nhà ít ứng
    // viên phố (phố lấy < 13) thì sau lấy phần còn lại tới 16 như cũ;
    // nhà ít ứng viên sau (sau lấy < 3) thì phố lấy lại phần thừa
    // (tối đa 16 cửa phố). Nhà nhiều nhóm phố (S > 13) giữ ngân sách
    // phố tới 16 để bao phủ đủ nhóm như đợt 32 — tổng tối đa 19
    // (16 phố + 3 sau), chỉ với nhà S>13 có ứng viên sau.
    const streetBudget = Math.min(16, Math.max(13, streetGroups.length));
    const totalCap = streetBudget + 3;
    let streetTaken = takeFrom(streetGroups, streetBudget);
    let picked = streetTaken + takeFrom(otherGroups, totalCap - streetTaken);
    if (picked < totalCap && streetTaken < 16) {
      const more = takeFrom(streetGroups, Math.min(totalCap - picked, 16 - streetTaken));
      streetTaken += more;
      picked += more;
    }
    if (picked < totalCap) picked += takeFrom(otherGroups, totalCap - picked);

    // --- B1: ban công / mái hiên / biển hiệu / parapet / mái dốc / khối mái ---
    // Balcony: first street edge >= 3.5m, floor 1 (needs h >= ~5.8m so
    // the slab sits under a 2nd-floor window), at most one per house.
    if (h >= 5.8) {
      for (const se of streetEdges) {
        if (se.len < 3.5) continue;
        if (hash01(bIdx * 31 + se.e * 7) >= 0.45) continue;
        balconies.push({
          bIdx,
          x: se.mx, y: 1.9 + 3.0 - CITY_WIN_H / 2 - 0.05, z: se.mz,
          nx: se.nx, nz: se.nz, ux: se.ux, uz: se.uz,
          w: Math.min(2.4, se.len * 0.55), depth: CITY_BALCONY_DEPTH,
          floor: 1,
        });
        break;
      }
    }
    // Awning: first street edge >= 2.6m, ground floor just above the
    // door / ground-floor window tops (y ~ 2.95), one per house.
    for (const se of streetEdges) {
      if (se.len < 2.6) continue;
      if (hash01(bIdx * 37 + se.e * 11 + 3) >= 0.5) continue;
      awnings.push({
        bIdx,
        x: se.mx, y: 2.95, z: se.mz,
        nx: se.nx, nz: se.nz, ux: se.ux, uz: se.uz,
        w: Math.min(2.6, se.len * 0.6),
        color: AWNING_COLORS[Math.floor(hash01(bIdx * 41 + se.e * 5) * AWNING_COLORS.length)],
      });
      break;
    }
    // Shop sign above the front door (ground floor). Đợt 25
    // signtypes: trường/chùa/cơ quan không treo biển
    // (shopKindForCat trả -1) — chỉ nhà buôn bán mới có biển.
    // Đợt 37 việc 1: biển ai-v2 cao gấp đôi (422×325, thêm giá treo
    // dây thừng) nên khung nâng 0,75m -> 1,0m cho decal vừa khít
    // mà không bóp hẹp (giữ nguyên ảnh, không cắt giá treo); tâm
    // biển vẫn y=3,05 nên đáy 2,55m vừa trên đỉnh cửa 2,5m, đỉnh
    // 3,55m vẫn dưới hàng cửa tầng 1. Cap check_b1city3d là 1,0m.
    if (hash01(bIdx * 43 + 9) < 0.55 && shopKindForCat(b.cat, bIdx) >= 0) {
      signs.push({
        bIdx,
        x: door.mid.x, y: 3.05, z: door.mid.y,
        nx: door.nx, nz: door.ny, ux: door.ux, uz: door.uy,
        w: Math.min(CITY_DOOR_W + 1.2, Math.max(1.0, doors[doors.length - 1].edgeLen * 0.8)),
        h: 1.0,
        color: SIGN_COLORS[Math.floor(hash01(bIdx * 47 + 4) * SIGN_COLORS.length)],
        cat: b.cat,
        edgeLen: doors[doors.length - 1].edgeLen,
        dsWall: DSHOUSE_ENABLED && h <= DSHOUSE_MAX_H,
      });
    }
    // Sloped (gable) roof: rectangular low houses only; parapet is the
    // flat-roof counterpart and never coexists with a gable.
    const area = Math.abs(signedArea) / 2;
    if (ring.length === 4 && h <= 10 && hash01(bIdx * 13 + 5) < 0.55) {
      slopedRoofs.push(bIdx);
    } else if (h <= 12 && area >= 25 && hash01(bIdx * 43 + 2) < 0.8) {
      parapets.push(bIdx);
    }
    // Roof boxes (tum / bồn inox / HVAC) on roofs >= 6m: around the
    // footprint centroid (falling back to the longest edge midpoint
    // inset 1.5m when the centroid of a concave house sits outside).
    if (h >= 6) {
      const c = polyCentroid(ring);
      let bx = c.x, bz = c.y;
      if (!pointInPoly(bx, bz, ring)) {
        let bestLen = -1, bestMx = bx, bestMz = bz, bestNx = 0, bestNz = 0;
        for (let e = 0; e < ring.length; e++) {
          const [x1, z1] = ring[e];
          const [x2, z2] = ring[(e + 1) % ring.length];
          const el = Math.hypot(x2 - x1, z2 - z1);
          if (el > bestLen) {
            bestLen = el;
            bestMx = (x1 + x2) / 2; bestMz = (z1 + z2) / 2;
            const eux = (x2 - x1) / (el || 1), euz = (z2 - z1) / (el || 1);
            bestNx = -wSign * euz; bestNz = wSign * eux;
          }
        }
        bx = bestMx + bestNx * 1.5;
        bz = bestMz + bestNz * 1.5;
      }
      const { wall } = buildingColors3D(b, bIdx);
      const boxAt = (seed: number, kind: 'tum' | 'tank' | 'hvac', w: number, d: number, hh: number, col: [number, number, number]): void => {
        const ox = (hash01(bIdx * 53 + seed) - 0.5) * 2.4;
        const oz = (hash01(bIdx * 59 + seed) - 0.5) * 2.4;
        const x = bx + ox, z = bz + oz;
        if (!pointInPoly(x, z, ring)) return;
        roofBoxes.push({ bIdx, kind, x, y: h, z, w, d, h: hh, color: col });
      };
      if (hash01(bIdx * 47 + 1) < 0.35) boxAt(1, 'tum', 1.8, 1.5, 1.4, [wall[0] * 0.85, wall[1] * 0.85, wall[2] * 0.85]);
      if (hash01(bIdx * 47 + 2) < 0.35) boxAt(2, 'tank', 1.3, 1.3, 1.1, [0.78, 0.80, 0.83]);
      if (hash01(bIdx * 47 + 3) < 0.3) boxAt(3, 'hvac', 1.0, 0.6, 0.6, [0.55, 0.58, 0.60]);
    }
  }

  // Trees: park/grass clusters (existing rule) + deterministic street
  // scatter (2D scatterTrees rules: not in a building/water, not near a
  // road, >= 6m apart, clear of the spawn centre).
  const trees: CityTreeSpot[] = [];
  for (const lu of map.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass') continue;
    const bb = polyBBox(lu.poly);
    const ccx = (bb.minX + bb.maxX) * 0.5;
    const ccz = (bb.minY + bb.maxY) * 0.5;
    const count = Math.min(18, Math.max(2, Math.floor(((bb.maxX - bb.minX) * (bb.maxY - bb.minY)) / 420)));
    for (let k = 0; k < count && trees.length < 450; k++) {
      const tx = ccx + (hash01(trees.length * 3 + 1) - 0.5) * (bb.maxX - bb.minX) * 0.72;
      const tz = ccz + (hash01(trees.length * 3 + 2) - 0.5) * (bb.maxY - bb.minY) * 0.72;
      if (insideAnyWater(map, tx, tz)) continue;
      const scale = 0.75 + hash01(trees.length * 3 + 3) * 0.65;
      trees.push({ x: tx, z: tz, scale, color: CANOPY_COLORS[Math.floor(hash01(trees.length * 5 + 7) * CANOPY_COLORS.length)], source: 'park' });
    }
  }
  // Lưới khoảng cách cây (dùng chung cho cây hồ + scatter): cây mới
  // phải cách mọi cây đã đặt >= 6m.
  const bGrid = new BuildingGrid(map);
  const placed = new Map<number, [number, number][]>();
  const pkey = (gx: number, gy: number): number => (gx + 1024) * 2048 + (gy + 1024);
  const addPlaced = (x: number, z: number): void => {
    const gx = Math.floor(x / 6), gy = Math.floor(z / 6);
    const list = placed.get(pkey(gx, gy));
    if (list) list.push([x, z]);
    else placed.set(pkey(gx, gy), [[x, z]]);
  };
  const nearPlaced = (x: number, z: number, d: number): boolean => {
    const gx = Math.floor(x / 6), gy = Math.floor(z / 6);
    for (let ax = gx - 1; ax <= gx + 1; ax++) {
      for (let ay = gy - 1; ay <= gy + 1; ay++) {
        for (const [px, pz] of placed.get(pkey(ax, ay)) ?? []) {
          if (Math.hypot(px - x, pz - z) < d) return true;
        }
      }
    }
    return false;
  };
  // Seed lưới bằng cây park để cây hồ/scatter không đè lên tán park.
  for (const t of trees) addPlaced(t.x, t.z);
  // B2 — hàng cây ven hồ: dọc mép hồ lớn (bbox >= 3000 m2), cách mép
  // nước 3m về phía bờ, bước ~8m, không trong nhà/nước, không sát
  // đường, cách nhau >= 6m. ~50% nở hoa phượng đỏ (mùa hè), còn lại
  // xanh như cây thường. Tối đa 120 cây/quận.
  let lakeTrees = 0;
  for (const w of map.water ?? []) {
    if (lakeTrees >= 120) break;
    const wRing = w.poly;
    if (wRing.length < 3) continue;
    const ring = wRing[0][0] === wRing[wRing.length - 1][0] && wRing[0][1] === wRing[wRing.length - 1][1]
      ? wRing.slice(0, -1)
      : wRing;
    const bb = polyBBox(ring);
    if ((bb.maxX - bb.minX) * (bb.maxY - bb.minY) < 3000) continue;
    // Loại sông (bbox >= 600000 m2 — sông Hồng bbox ~30 km2, chu vi
    // ~26km — cùng ngưỡng lakeCenter đã dùng): cây hồ chỉ trồng
    // quanh hồ trong quận, không dọc sông ngoài vùng chơi.
    if ((bb.maxX - bb.minX) * (bb.maxY - bb.minY) >= 600000) continue;
    const c = polyCentroid(ring);
    for (let i = 0; i < ring.length && lakeTrees < 120; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(1, Math.floor(len / 8));
      for (let s = 0; s < steps && lakeTrees < 120; s++) {
        const t = (s + 0.5) / steps;
        const ex = x1 + (x2 - x1) * t, ez = z1 + (z2 - z1) * t;
        let ox = ex - c.x, oz = ez - c.y;
        const ol = Math.hypot(ox, oz) || 1;
        ox /= ol; oz /= ol;
        const tx = ex + ox * 3, tz = ez + oz * 3;
        if (insideAnyWater(map, tx, tz)) continue;
        if (bGrid.insideAny(tx, tz)) continue;
        if (roadGrid.nearRoad(tx, tz)) continue;
        if (nearPlaced(tx, tz, 6)) continue;
        addPlaced(tx, tz);
        lakeTrees++;
        const h = hash01(Math.floor(tx) * 7 + Math.floor(tz) * 13 + 5);
        trees.push({
          x: tx, z: tz,
          scale: 0.8 + hash01(Math.floor(tx) * 3 + Math.floor(tz) * 11 + 9) * 0.6,
          color: h < 0.5 ? PHOENIX_RED : CANOPY_COLORS[Math.floor(h * 2) % CANOPY_COLORS.length],
          source: 'lake',
        });
      }
    }
  }
  // Street scatter (grid-accelerated so zone load stays fast: the naive
  // 2D scatterTrees costs 0.6-2.7s here because insideAnyBuilding is O(n)
  // per probe; the building/road grids make each probe O(nearby)).
  {
    const rnd = mulberry32(20261210);
    const xs = map.buildings.flatMap((b) => b.poly.map((p) => p[0]));
    const ys = map.buildings.flatMap((b) => b.poly.map((p) => p[1]));
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40;
    const minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 40;
    let ccx = 0, ccy = 0, cn = 0;
    for (const b of map.buildings) for (const [px, py] of b.poly) { ccx += px; ccy += py; cn++; }
    ccx /= cn; ccy /= cn;
    const target = cityScatterTarget(map);
    let tries = 0;
    let scattered = 0;
    while (scattered < target && tries < target * 40) {
      tries++;
      const x = minX + rnd() * (maxX - minX);
      const y = minY + rnd() * (maxY - minY);
      if (Math.hypot(x - ccx, y - ccy) < 20) continue;
      if (bGrid.insideAny(x, y) || insideAnyWater(map, x, y)) continue;
      if (roadGrid.nearRoad(x, y)) continue;
      if (nearPlaced(x, y, 6)) continue;
      addPlaced(x, y);
      scattered++;
      trees.push({
        x, z: y,
        scale: 0.75 + rnd() * 0.65,
        color: CANOPY_COLORS[Math.floor(rnd() * CANOPY_COLORS.length)],
        source: 'scatter',
      });
    }
  }

  return { windows, litWindows, doors, trees, balconies, awnings, signs, bands, parapets, slopedRoofs, roofBoxes };
}

// --- B2 streets / lakeside (plan thuần, không THREE) -------------------------
// Lòng đường thụt + bó vỉa + vạch sang đường + lan can hồ + đồ đường phố.
// Mọi số đo theo plan (1 đơn vị = 1m).

/** Lòng đường hạ đúng 0.045m so với mặt đường cũ (0.16 / 0.13 / 0.10). */
export const ROAD_DROP = 0.045;
/** Bó vỉa cao 17cm, tính từ mặt đường đã hạ (đỉnh = mặt đường + 0.17). */
export const CURB_H = 0.17;
/** Bề rộng dải bó vỉa (tính từ mép đường ra ngoài). */
export const CURB_W = 0.3;
/** Mặt đường sau khi hạ (m): đường lớn 0.115, đường thường 0.085, lối đi 0.055. */
export const ROAD_Y = { major: 0.115, minor: 0.085, path: 0.055 } as const;
/** Mặt đường cũ (trước B2) — chỉ để đối chiếu trong check/autotest. */
export const ROAD_Y_OLD = { major: 0.16, minor: 0.13, path: 0.10 } as const;

export function roadSurfaceY(type: string): number {
  if (type === 'primary' || type === 'secondary' || type === 'trunk' || type === 'tertiary') return ROAD_Y.major;
  if (type === 'footway' || type === 'path' || type === 'steps' || type === 'cycleway') return ROAD_Y.path;
  return ROAD_Y.minor;
}

/** Một dải bó vỉa dọc một phía của một đoạn đường (đã trừ khoảng trống ở ngã rẽ). */
export interface StreetCurb {
  x1: number; z1: number; x2: number; z2: number;
  /** +1 = phía trái hướng đi của đoạn, -1 = phía phải. */
  side: 1 | -1;
  /** Nửa bề rộng đường (m) — mép đường = tim + side * halfW. */
  halfW: number;
  /** y mặt đường đã hạ tại đoạn này. */
  roadY: number;
  /** y đỉnh bó vỉa = roadY + CURB_H. */
  topY: number;
}

/** Vạch sang đường (ngựa vằn) tại một ngã rẽ. */
export interface StreetCrosswalk {
  x: number; z: number;
  /** Hướng dọc đường (đơn vị). */
  ux: number; uz: number;
  /** Bề rộng đường (m) — vạch kẻ ngang hết bề rộng. */
  w: number;
  roadY: number;
}

/** Một đoạn lan can ven hồ (2 thanh ngang + cọc). */
export interface StreetRailing {
  x1: number; z1: number; x2: number; z2: number;
  /** y 2 thanh ngang. */
  y1: number; y2: number;
}

/** Đồ đường phố: cột đèn / ghế đá / thùng rác / tủ điện / rào chắn. */
export interface StreetProp {
  kind: 'lamp' | 'bench' | 'bin' | 'cabinet' | 'barrier';
  x: number; z: number;
  /** Hướng mặt ra (đơn vị): đèn -> phía đường, ghế -> phía hồ, rào -> dọc đường. */
  ux: number; uz: number;
  /** Bề rộng đường tại vị trí đặt (chỉ rào chắn dùng). */
  w: number;
}

export interface StreetDetails {
  /** Ngã rẽ (điểm giao ≥ 2 đường) — bó vỉa thụt và vạch sang đường neo vào đây. */
  junctions: { x: number; z: number }[];
  /** Đầu cụt (điểm cuối đường không giao đường khác) — đặt rào chắn. */
  deadEnds: { x: number; z: number; ux: number; uz: number; w: number }[];
  curbs: StreetCurb[];
  crosswalks: StreetCrosswalk[];
  railings: StreetRailing[];
  props: StreetProp[];
  roadY: typeof ROAD_Y;
  /** Đợt 15 streetprops — cây vỉa hè dọc lề đường chính (gộp vào
   *  details.trees ở buildCity3D, dùng chung 2 InstancedMesh cây). */
  streetTrees: CityTreeSpot[];
  /** Đợt 15 streetprops — xe đỗ ven đường (trang trí, không loot/lái),
   *  render gộp vào mesh batched b2-streetprops. */
  parkedCars: ParkedCar[];
  /** Đợt 45 dstruck — xe tải đỗ ven đường (trang trí, không loot/lái),
   *  CHỈ vẽ bằng billboard DS (dstruck3d.ts) — xe tải không có mesh 3D
   *  cũ nên không bake hộp fallback (cũng không thêm draw call cho
   *  group thành phố). Dùng chung struct ParkedCar (x/z/ux/uz/color/
   *  halfW/lat). */
  parkedTrucks: ParkedCar[];
  /** Đợt 16 streetlife — đèn giao thông ở ngã tư lớn (cột + đầu đèn
   *  gộp vào mesh batched b2-streetprops, 3 bóng là 1 InstancedMesh
   *  riêng đổi màu theo phase). */
  trafficLights: TrafficLightSpot[];
  /** Đợt 16 streetlife — cột điện dọc lề đường chính (gộp vào mesh
   *  batched b2-streetprops, +0 draw call). */
  powerPoles: PowerPole[];
  /** Đợt 16 streetlife — nhịp dây điện nối đỉnh 2 cột liên tiếp cùng
   *  đoạn (1 LineSegments, +1 draw call). */
  powerWires: PowerWire[];
}

/**
 * Tính ngã rẽ bằng lưới: một đỉnh đường là ngã rẽ khi trong vòng 2m có
 * đỉnh của một đường KHÁC. O(đỉnh × lân cận) nhờ lưới 4m.
 */
function findJunctions(map: GameMap): { x: number; z: number }[] {
  const cell = 4;
  const grid = new Map<number, { x: number; z: number; road: number }[]>();
  const key = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);
  const vtx: { x: number; z: number; road: number }[] = [];
  (map.roads ?? []).forEach((r, ri) => {
    for (const [x, z] of r.pts) {
      vtx.push({ x, z, road: ri });
      const k = key(Math.floor(x / cell), Math.floor(z / cell));
      const list = grid.get(k);
      if (list) list.push({ x, z, road: ri });
      else grid.set(k, [{ x, z, road: ri }]);
    }
  });
  const junctions: { x: number; z: number }[] = [];
  const jGrid = new Map<number, { x: number; z: number }[]>();
  const jKey = (cx: number, cy: number): number => (cx + 4096) * 8192 + (cy + 4096);
  for (const v of vtx) {
    const cx = Math.floor(v.x / cell), cy = Math.floor(v.z / cell);
    let isJ = false;
    for (let gx = cx - 1; gx <= cx + 1 && !isJ; gx++) {
      for (let gy = cy - 1; gy <= cy + 1 && !isJ; gy++) {
        for (const o of grid.get(key(gx, gy)) ?? []) {
          if (o.road !== v.road && Math.hypot(o.x - v.x, o.z - v.z) < 2) { isJ = true; break; }
        }
      }
    }
    if (!isJ) continue;
    // Gộp các đỉnh kề của cùng một ngã rẽ (cách nhau < 2m) thành 1 điểm.
    const jcx = Math.floor(v.x / 2), jcy = Math.floor(v.z / 2);
    let dup = false;
    for (let gx = jcx - 1; gx <= jcx + 1 && !dup; gx++) {
      for (let gy = jcy - 1; gy <= jcy + 1 && !dup; gy++) {
        for (const j of jGrid.get(jKey(gx, gy)) ?? []) {
          if (Math.hypot(j.x - v.x, j.z - v.z) < 2) { dup = true; break; }
        }
      }
    }
    if (dup) continue;
    junctions.push({ x: v.x, z: v.z });
    const k = jKey(jcx, jcy);
    const list = jGrid.get(k);
    if (list) list.push({ x: v.x, z: v.z });
    else jGrid.set(k, [{ x: v.x, z: v.z }]);
  }
  return junctions;
}

export function planStreetDetails(map: GameMap): StreetDetails {
  const roadGrid = new RoadGrid(map.roads);
  const bGrid = new BuildingGrid(map);
  const junctions = findJunctions(map);
  // Lưới ngã rẽ để tra nhanh khi cắt bó vỉa / đặt vạch.
  const jCell = 8;
  const jGrid = new Map<number, { x: number; z: number }[]>();
  const jKey = (cx: number, cy: number): number => (cx + 1024) * 2048 + (cy + 1024);
  for (const j of junctions) {
    const k = jKey(Math.floor(j.x / jCell), Math.floor(j.z / jCell));
    const list = jGrid.get(k);
    if (list) list.push(j);
    else jGrid.set(k, [j]);
  }
  const nearJunction = (x: number, z: number, d: number): boolean => {
    const cx = Math.floor(x / jCell), cy = Math.floor(z / jCell);
    // Quét vòng đủ rộng theo d: 3x3 ô 8m chỉ phủ chắc <= 8m; d = 10m
    // (xe đỗ, đợt 15 streetprops) cần 5x5 ô — không thì ngã rẽ ở ô
    // cách 2 bị sót (xe cách ngã rẽ 9,6m vẫn qua). Các caller cũ
    // (d <= 6) vẫn R = 1 như trước, không đổi hành vi.
    const R = Math.max(1, Math.ceil(d / jCell));
    for (let gx = cx - R; gx <= cx + R; gx++) {
      for (let gy = cy - R; gy <= cy + R; gy++) {
        for (const j of jGrid.get(jKey(gx, gy)) ?? []) {
          if (Math.hypot(j.x - x, j.z - z) < d) return true;
        }
      }
    }
    return false;
  };

  const isPath = (t: string): boolean => t === 'footway' || t === 'path' || t === 'steps' || t === 'cycleway';

  // --- lưới đoạn đường (KỂ CẢ lối đi bộ) để cắt bó vỉa khỏi mặt đường khác ---
  // loop12-eyefix: kiểm mắt thấy dải bó vỉa nằm giữa ngã rẽ Phố Cổ
  // (crop_slabs) — cắt theo ngã rẽ chỉ chừa (halfW + 1.2)m dọc đoạn,
  // nhưng đường cắt ngang rộng (halfW tới 6.4m) hoặc chéo góc hẹp thì
  // hành lang của nó còn chồm lên mép đường này xa hơn thế; probe
  // node đếm 512–1184 dải/quận nằm trên mặt đường khác. Lưới này chỉ
  // dùng cho bó vỉa (vạch sang đường có lưới riêng ở dưới, bỏ lối đi bộ).
  const curbSegCell = 16;
  const curbSegGrid = new Map<number, { ax: number; az: number; bx: number; bz: number; halfW: number }[]>();
  const curbSegKey = (cx: number, cy: number): number => (cx + 1024) * 2048 + (cy + 1024);
  for (const r of map.roads ?? []) {
    const halfW = Math.max(0.9, (r.w ?? 6) * 0.5);
    for (let i = 0; i < (r.pts?.length ?? 0) - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const seg = { ax, az, bx, bz, halfW };
      // Index MỌI ô bbox chạm tới (không chỉ 2 ô đầu mút như lưới
      // vạch sang đường): đoạn dài 100m đi qua ~7 ô, chỉ index đầu
      // mút thì điểm giữa đoạn không tra được → sót cắt.
      const loX = Math.floor(Math.min(ax, bx) / curbSegCell), hiX = Math.floor(Math.max(ax, bx) / curbSegCell);
      const loY = Math.floor(Math.min(az, bz) / curbSegCell), hiY = Math.floor(Math.max(az, bz) / curbSegCell);
      for (let gx = loX; gx <= hiX; gx++) {
        for (let gy = loY; gy <= hiY; gy++) {
          const k = curbSegKey(gx, gy);
          const list = curbSegGrid.get(k);
          if (list) list.push(seg);
          else curbSegGrid.set(k, [seg]);
        }
      }
    }
  }
  /** Điểm (x, z) trên dải bó vỉa (chạy dọc hướng ux/uz) có nằm trên
   *  mặt một đoạn đường KHÁC không — tức trong hành lang của đoạn đó
   *  (dist < halfW − 0.3) mà đoạn đó không song song với dải (> 25°).
   *  Đoạn của chính dải không bao giờ trúng: điểm cách tim nó đúng
   *  halfW, ngoài ngưỡng halfW − 0.3. (Ngưỡng 0.3 khớp probe/check
   *  bó-vỉa — đừng nới lỏng về 0.2: các dải sót lại đều là mẩu ~1m
   *  nằm sát mép hành lang.) */
  const curbOnOtherRoad = (x: number, z: number, ux: number, uz: number): boolean => {
    const cx = Math.floor(x / curbSegCell), cy = Math.floor(z / curbSegCell);
    // Không dùng Set chống trùng: cùng đoạn xuất hiện ở nhiều ô thì
    // tính lại distToSegment vẫn rẻ hơn cấp phát Set mỗi điểm rà
    // (kế hoạch rà ~10^5 điểm/quận — Set là nút thắt, xem planMs).
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of curbSegGrid.get(curbSegKey(gx, gy)) ?? []) {
          if (distToSegment(x, z, s.ax, s.az, s.bx, s.bz) >= s.halfW - 0.3) continue;
          const sl = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
          const dot = Math.abs(ux * (s.bx - s.ax) / sl + uz * (s.bz - s.az) / sl);
          // dot < cos(25°) ≈ 0.9063 ⟺ góc > 25° (tránh Math.acos).
          if (dot < 0.9063) return true;
        }
      }
    }
    return false;
  };

  // --- bó vỉa: dọc 2 phía đoạn đường (trừ lối đi bộ) ---
  // Mỗi ngã rẽ (kể cả chữ T giữa đoạn, không chỉ đầu đoạn) cắt một
  // khoảng trống (halfW + 1.2)m dọc đoạn để xe/người rẽ không bị bó
  // vỉa chặn; phần còn lại chia thành các dải, dải < 1m thì bỏ.
  // loop12-eyefix: sau bước cắt theo ngã rẽ, mỗi phía còn được rà
  // từng 0.75m (xem curbOnOtherRoad) để cắt nốt phần chồm lên mặt
  // đường khác — xem lưới đoạn đường ở trên.
  const curbs: StreetCurb[] = [];
  // --- đầu cụt (đặt rào chắn) ---
  const deadEnds: StreetDetails['deadEnds'] = [];
  for (const r of map.roads ?? []) {
    if (isPath(r.type)) continue;
    const halfW = Math.max(0.9, r.w * 0.5);
    const y = roadSurfaceY(r.type);
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const ux = dx / len, uz = dz / len;
      // Ngã rẽ gần đoạn này (lưới 8m quét theo bbox đoạn).
      const gaps: [number, number][] = [];
      const loX = Math.floor((Math.min(ax, bx) - halfW - 3) / jCell), hiX = Math.floor((Math.max(ax, bx) + halfW + 3) / jCell);
      const loY = Math.floor((Math.min(az, bz) - halfW - 3) / jCell), hiY = Math.floor((Math.max(az, bz) + halfW + 3) / jCell);
      const seenJ = new Set<object>();
      for (let gx = loX; gx <= hiX; gx++) {
        for (let gy = loY; gy <= hiY; gy++) {
          for (const j of jGrid.get(jKey(gx, gy)) ?? []) {
            if (seenJ.has(j)) continue;
            seenJ.add(j);
            if (distToSegment(j.x, j.z, ax, az, bx, bz) > halfW + 2.5) continue;
            const t = Math.max(0, Math.min(1, ((j.x - ax) * dx + (j.z - az) * dz) / (len * len)));
            const th = (halfW + 1.2) / len;
            gaps.push([Math.max(0, t - th), Math.min(1, t + th)]);
          }
        }
      }
      gaps.sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const g of gaps) {
        const last = merged[merged.length - 1];
        if (last && g[0] <= last[1]) last[1] = Math.max(last[1], g[1]);
        else merged.push([g[0], g[1]]);
      }
      // Phần bù của các khoảng trống = các dải bó vỉa.
      let t0 = 0;
      const runs: [number, number][] = [];
      for (const [g0, g1] of merged) {
        if (g0 - t0 >= 1 / len) runs.push([t0, g0]);
        t0 = Math.max(t0, g1);
      }
      if (1 - t0 >= 1 / len) runs.push([t0, 1]);
      for (const [r0, r1] of runs) {
        for (const side of [1, -1] as const) {
          // loop12-eyefix: rà từng 0.25m dọc dải, ở cả mép trong
          // (halfW + 0.05) lẫn mép ngoài (halfW + 0.25) — điểm nào
          // nằm trên mặt đường khác thì cắt bỏ đoạn đó; đoạn lành còn
          // lại < 1m thì bỏ hẳn (cùng luật với bước cắt theo ngã rẽ ở
          // trên). Bước rà 0.25m (không phải 0.75m): mẩu dải ~1m ở
          // mép hành lang vẫn lọt qua lưới thưa.
          const runLen = (r1 - r0) * len;
          const nSteps = Math.max(1, Math.ceil(runLen / 0.25));
          const step = runLen / nSteps;
          const nx = -uz * side, nz = ux * side;
          let goodStart: number | null = null;
          const flush = (goodEnd: number): void => {
            if (goodStart === null) return;
            const sLen = goodEnd - goodStart;
            if (sLen >= 1) {
              const gsx = ax + ux * goodStart, gsz = az + uz * goodStart;
              const gex = ax + ux * goodEnd, gez = az + uz * goodEnd;
              curbs.push({ x1: gsx, z1: gsz, x2: gex, z2: gez, side, halfW, roadY: y, topY: y + CURB_H });
            }
            goodStart = null;
          };
          for (let k = 0; k <= nSteps; k++) {
            const d = r0 * len + k * step;
            // Rà cả mép trong (halfW + 0.05) lẫn mép ngoài (halfW +
            // 0.25): chỉ rà giữa dải thì mẩu ~1m nằm sát mép hành
            // lang vẫn lọt (probe/check rà cả hai mép).
            const bad = curbOnOtherRoad(ax + ux * d + nx * (halfW + 0.05), az + uz * d + nz * (halfW + 0.05), ux, uz)
              || curbOnOtherRoad(ax + ux * d + nx * (halfW + 0.25), az + uz * d + nz * (halfW + 0.25), ux, uz);
            if (bad) flush(d - step / 2);
            else if (goodStart === null) goodStart = Math.max(r0 * len, d - step / 2);
          }
          flush(r1 * len);
        }
      }
    }
    // Đầu cụt: đỉnh đầu/cuối polyline không gần ngã rẽ nào.
    const ends: [number, number, number, number][] = [];
    if (r.pts.length >= 2) {
      ends.push([r.pts[0][0], r.pts[0][1], r.pts[1][0], r.pts[1][1]]);
      const n = r.pts.length;
      ends.push([r.pts[n - 1][0], r.pts[n - 1][1], r.pts[n - 2][0], r.pts[n - 2][1]]);
    }
    for (const [ex, ez, nx, nz] of ends) {
      if (nearJunction(ex, ez, 3)) continue;
      const dx = ex - nx, dz = ez - nz;
      const len = Math.hypot(dx, dz) || 1;
      deadEnds.push({ x: ex, z: ez, ux: dx / len, uz: dz / len, w: r.w });
    }
  }

  // --- vạch sang đường: tại mỗi ngã rẽ, trên mỗi đoạn đường chĩa vào ngã rẽ ---
  // Vạch đặt cách tâm ngã rẽ (halfW + 2.5)m, 3 sọc trắng ngang hết bề
  // rộng đường. Chỉ ngã rẽ có đường lớn/thường; tối đa 80 vạch/quận.
  // (Lưới đoạn đường theo đầu mút để không quét toàn bộ đường cho mỗi ngã rẽ.)
  const crosswalks: StreetCrosswalk[] = [];
  const placedCw = new Set<string>();
  {
    const segCell = 16;
    const segGrid = new Map<number, { ax: number; az: number; bx: number; bz: number; halfW: number; roadY: number }[]>();
    const sKey = (cx: number, cy: number): number => (cx + 1024) * 2048 + (cy + 1024);
    for (const r of map.roads ?? []) {
      if (isPath(r.type)) continue;
      const halfW = Math.max(0.9, r.w * 0.5);
      const y = roadSurfaceY(r.type);
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i];
        const [bx, bz] = r.pts[i + 1];
        const seg = { ax, az, bx, bz, halfW, roadY: y };
        for (const [px, pz] of [[ax, az], [bx, bz]] as const) {
          const k = sKey(Math.floor(px / segCell), Math.floor(pz / segCell));
          const list = segGrid.get(k);
          if (list) list.push(seg);
          else segGrid.set(k, [seg]);
        }
      }
    }
    for (const j of junctions) {
      if (crosswalks.length >= 80) break;
      const jcx = Math.floor(j.x / segCell), jcy = Math.floor(j.z / segCell);
      const seenSegs = new Set<object>();
      for (let gx = jcx - 1; gx <= jcx + 1; gx++) {
        for (let gy = jcy - 1; gy <= jcy + 1; gy++) {
          for (const s of segGrid.get(sKey(gx, gy)) ?? []) {
            if (seenSegs.has(s)) continue;
            seenSegs.add(s);
            const dA = Math.hypot(s.ax - j.x, s.az - j.z);
            const dB = Math.hypot(s.bx - j.x, s.bz - j.z);
            // Đoạn chĩa vào ngã rẽ: một đầu gần tâm ngã rẽ, đầu kia xa.
            if (Math.min(dA, dB) > 2.5 || Math.max(dA, dB) < 2.5) continue;
            const nearIsA = dA <= dB;
            const nx = nearIsA ? s.ax : s.bx, nz = nearIsA ? s.az : s.bz;
            const fx = nearIsA ? s.bx : s.ax, fz = nearIsA ? s.bz : s.az;
            const dx = fx - nx, dz = fz - nz;
            const len = Math.hypot(dx, dz) || 1;
            const ux = dx / len, uz = dz / len;
            const cx = j.x + ux * (s.halfW + 2.5), cz = j.z + uz * (s.halfW + 2.5);
            const key = `${Math.round(cx / 4)}:${Math.round(cz / 4)}`;
            if (placedCw.has(key)) continue;
            placedCw.add(key);
            crosswalks.push({ x: cx, z: cz, ux, uz, w: s.halfW * 2, roadY: s.roadY });
            if (crosswalks.length >= 80) break;
          }
          if (crosswalks.length >= 80) break;
        }
        if (crosswalks.length >= 80) break;
      }
    }
  }

  // --- lan can hồ: dọc mép hồ lớn, lệch 0.4m về phía bờ ---
  // Bỏ đoạn nào mép đường chạy sát hồ (< 2m) để lan can không chắn cầu/đường.
  // Hồ "vừa": bbox 2000–600000 m2 (loại ao nhỏ và sông Hồng ~30 km2).
  // Tối đa 2500 đoạn/quận để giữ ngân sách tris.
  const railings: StreetRailing[] = [];
  for (const w of map.water ?? []) {
    if (railings.length >= 2500) break;
    const wRing = w.poly;
    if (wRing.length < 3) continue;
    const ring = wRing[0][0] === wRing[wRing.length - 1][0] && wRing[0][1] === wRing[wRing.length - 1][1]
      ? wRing.slice(0, -1)
      : wRing;
    const bb = polyBBox(ring);
    const bbArea = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (bbArea < 2000 || bbArea >= 600000) continue;
    const c = polyCentroid(ring);
    for (let i = 0; i < ring.length && railings.length < 2500; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const pieces = Math.max(1, Math.floor(len / 4));
      for (let s = 0; s < pieces && railings.length < 2500; s++) {
        const t0 = s / pieces, t1 = (s + 1) / pieces;
        const px1 = x1 + (x2 - x1) * t0, pz1 = z1 + (z2 - z1) * t0;
        const px2 = x1 + (x2 - x1) * t1, pz2 = z1 + (z2 - z1) * t1;
        const mx = (px1 + px2) / 2, mz = (pz1 + pz2) / 2;
        let ox = mx - c.x, oz = mz - c.y;
        const ol = Math.hypot(ox, oz) || 1;
        ox /= ol; oz /= ol;
        // Hướng "ra ngoài" theo centroid sai ở hồ lõm (vịnh/khúc cong:
        // phía ngoài có thể chĩa vào nước). Thử cả 2 phía, lấy phía
        // nào đứng trên bờ (không trong nước/nhà, không sát đường).
        for (const sgn of [1, -1]) {
          const rx = mx + ox * 0.4 * sgn, rz = mz + oz * 0.4 * sgn;
          if (insideAnyWater(map, rx, rz)) continue;
          if (bGrid.insideAny(rx, rz)) continue;
          // nearWithin có giới hạn bán kính (không dùng nearestDist không
          // giới hạn — gọi hàng nghìn lần sẽ chậm tới hàng chục giây).
          if (roadGrid.nearWithin(rx, rz, 2)) continue;
          railings.push({
            x1: px1 + ox * 0.4 * sgn, z1: pz1 + oz * 0.4 * sgn,
            x2: px2 + ox * 0.4 * sgn, z2: pz2 + oz * 0.4 * sgn,
            y1: 0.55, y2: 1.0,
          });
          break;
        }
      }
    }
  }

  // --- đồ đường phố ---
  const props: StreetProp[] = [];
  const onLand = (x: number, z: number): boolean => !insideAnyWater(map, x, z) && !bGrid.insideAny(x, z);
  // Cột đèn: dọc đường lớn/thường, mỗi ~35m, xen kẽ 2 phía, lệch mép đường 0.7m.
  // Đợt 21 nightrain — phân bố ĐỀU khắp quận: gom HẾT ứng viên rồi lấy
  // đều LAMP_MAX_PER_ZONE theo stride. Bản cũ dừng ngay khi đủ 80 nên
  // đèn dồn theo thứ tự JSON của roads — probe đo thật: spawn Hoàng
  // Cầu cách cột đèn gần nhất 449m (cả khu spawn không có đèn nào).
  const lampCandidates: StreetProp[] = [];
  for (const r of map.roads ?? []) {
    if (isPath(r.type)) continue;
    const halfW = Math.max(0.9, r.w * 0.5);
    let acc = 17; // lệch pha để đèn không trùng ngã rẽ
    let side = 1;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const ux = dx / len, uz = dz / len;
      const nx = -uz, nz = ux;
      acc += len;
      while (acc >= 35) {
        acc -= 35;
        const t = Math.min(1, Math.max(0, (len - acc) / len));
        const px = ax + dx * t + nx * side * (halfW + 0.7);
        const pz = az + dz * t + nz * side * (halfW + 0.7);
        side = -side as 1 | -1;
        if (!onLand(px, pz)) continue;
        if (nearJunction(px, pz, 5)) continue;
        lampCandidates.push({ kind: 'lamp', x: px, z: pz, ux: -nx * side, uz: -nz * side, w: r.w });
      }
    }
  }
  {
    const keep = Math.min(LAMP_MAX_PER_ZONE, lampCandidates.length);
    for (let k = 0; k < keep; k++) {
      props.push(lampCandidates[Math.floor((k * lampCandidates.length) / keep)]);
    }
  }
  // Ghế đá + thùng rác: dọc mép hồ lớn (cách mép 4.5m về phía bờ), mỗi
  // ~30m; thùng rác cạnh mỗi ghế chẵn. Thêm 1 ghế ở mỗi công viên lớn.
  let benchCount = 0;
  const benchSpots: { x: number; z: number; ux: number; uz: number }[] = [];
  for (const w of map.water ?? []) {
    if (benchCount >= 16) break;
    const wRing = w.poly;
    if (wRing.length < 3) continue;
    const ring = wRing[0][0] === wRing[wRing.length - 1][0] && wRing[0][1] === wRing[wRing.length - 1][1]
      ? wRing.slice(0, -1)
      : wRing;
    const bb = polyBBox(ring);
    const bbArea = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (bbArea < 2000 || bbArea >= 600000) continue; // loại ao nhỏ + sông Hồng
    const c = polyCentroid(ring);
    let acc = 0;
    for (let i = 0; i < ring.length && benchCount < 16; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      acc += len;
      while (acc >= 30 && benchCount < 16) {
        acc -= 30;
        const t = 1 - acc / len;
        const ex = x1 + (x2 - x1) * t, ez = z1 + (z2 - z1) * t;
        let ox = ex - c.x, oz = ez - c.y;
        const ol = Math.hypot(ox, oz) || 1;
        ox /= ol; oz /= ol;
        const bx = ex + ox * 4.5, bz = ez + oz * 4.5;
        if (!onLand(bx, bz)) continue;
        if (roadGrid.nearRoad(bx, bz)) continue;
        benchSpots.push({ x: bx, z: bz, ux: -ox, uz: -oz });
        benchCount++;
      }
    }
  }
  for (const lu of map.landuse ?? []) {
    if (benchCount >= 24 || lu.kind !== 'park') continue;
    const bb = polyBBox(lu.poly);
    if ((bb.maxX - bb.minX) * (bb.maxY - bb.minY) < 5000) continue;
    const c = polyCentroid(lu.poly);
    if (!onLand(c.x, c.y)) continue;
    benchSpots.push({ x: c.x, z: c.y, ux: 0, uz: 1 });
    benchCount++;
  }
  benchSpots.forEach((b, i) => {
    props.push({ kind: 'bench', x: b.x, z: b.z, ux: b.ux, uz: b.uz, w: 0 });
    if (i % 2 === 0 && props.filter((p) => p.kind === 'bin').length < 24) {
      const bx = b.x + b.uz * 1.4, bz = b.z - b.ux * 1.4;
      if (onLand(bx, bz)) props.push({ kind: 'bin', x: bx, z: bz, ux: b.ux, uz: b.uz, w: 0 });
    }
  });
  // Tủ điện: cạnh mỗi ngã rẽ thứ 5. Ngã rẽ nằm GIỮA đường nên lệch 3m
  // vẫn còn trên mặt đường (đường rộng 6–12m) — lệch 8m và thử 4 hướng
  // (mỗi 90°), lấy hướng đầu tiên đứng ngoài mặt đường (cách tim đường
  // gần nhất > 1.5m) mà vẫn trên đất.
  let cabinetCount = 0;
  junctions.forEach((j, i) => {
    if (i % 5 !== 0 || cabinetCount >= 12) return;
    const baseA = hash01(i * 17 + 3) * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const a = baseA + (k * Math.PI) / 2;
      const cx = j.x + Math.cos(a) * 8, cz = j.z + Math.sin(a) * 8;
      if (!onLand(cx, cz)) continue;
      if (roadGrid.nearWithin(cx, cz, 1.5)) continue;
      props.push({ kind: 'cabinet', x: cx, z: cz, ux: Math.cos(a), uz: Math.sin(a), w: 0 });
      cabinetCount++;
      break;
    }
  });
  // Rào chắn đỏ-trắng: chắn ngang đầu cụt (tối đa 12).
  for (const d of deadEnds.slice(0, 12)) {
    props.push({ kind: 'barrier', x: d.x - d.ux * 0.6, z: d.z - d.uz * 0.6, ux: d.ux, uz: d.uz, w: d.w });
  }

  // ---- Đợt 15 streetprops: cây vỉa hè + xe đỗ + thùng rác đường phố ----
  // Trước đợt này: cây chỉ ở park/hồ/scatter (scatter TRÁNH đường nên
  // vỉa hè không có cây), ghế/thùng chỉ ở hồ/công viên, không xe đỗ
  // nào. Đặt props lúc build scene từ hash của dữ liệu map
  // (deterministic, load lại y hệt), KHÔNG sửa file map JSON gốc.
  // Cây/xe/thùng đều đứng ngoài làn xe chạy, cách tường nhà (không
  // chắn cửa ra vào — cửa neo theo mặt tiền nhà) và chừa 20m quanh
  // tâm nhà để không chắn điểm spawn.
  const streetTrees: CityTreeSpot[] = [];
  const parkedCars: ParkedCar[] = [];
  const parkedTrucks: ParkedCar[] = [];
  let spCx = 0, spCz = 0, spCn = 0;
  for (const b of map.buildings) for (const [px, py] of b.poly) { spCx += px; spCz += py; spCn++; }
  spCx /= spCn || 1; spCz /= spCn || 1;
  // Lưới khoảng cách cục bộ cho props mới (tránh đè nhau dọc phố).
  const spaced = (cell: number): { near: (x: number, z: number, d: number) => boolean; add: (x: number, z: number) => void } => {
    const m = new Map<number, [number, number][]>();
    const key = (gx: number, gy: number): number => (gx + 4096) * 8192 + (gy + 4096);
    return {
      near(x, z, d) {
        const gx = Math.floor(x / cell), gy = Math.floor(z / cell);
        for (let ax = gx - 1; ax <= gx + 1; ax++) for (let ay = gy - 1; ay <= gy + 1; ay++) {
          for (const [ox, oz] of m.get(key(ax, ay)) ?? []) if (Math.hypot(ox - x, oz - z) < d) return true;
        }
        return false;
      },
      add(x, z) {
        const k = key(Math.floor(x / cell), Math.floor(z / cell));
        const l = m.get(k);
        if (l) l.push([x, z]); else m.set(k, [[x, z]]);
      },
    };
  };
  const treeGrid = spaced(10);
  const carGrid = spaced(12);
  const truckGrid = spaced(25);
  const binGrid = spaced(8);
  // Đợt 16 streetlife — lưới khoảng cách cho cột điện (cách nhau ≥ 12m).
  const poleGrid = spaced(12);
  // Cách tường >= r: mọi điểm mẫu trên vòng bán kính r đều ngoài nhà.
  // 16 mẫu (mỗi 22,5°): 8 mẫu cũ để lọt góc lõm nhà Phố Cổ (cây
  // cách tường 1,24m vẫn qua — mẫu thưa, tường chui qua khe giữa
  // 2 mẫu); 16 mẫu thì khe chỉ còn ~0,03m, tường/vách hẹp < 0,6m
  // mới lọt được (dữ liệu OSM gần như không có).
  const clearOfBuildings = (x: number, z: number, r: number, samples: number): boolean => {
    for (let k = 0; k < samples; k++) {
      const a = (k * Math.PI * 2) / samples;
      if (bGrid.insideAny(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
    }
    return true;
  };
  // Đường "chính" có vỉa hè trồng cây/thùng được: không phải lối đi
  // bộ, không phải đường mòn; service/ngõ hẹp (w < 5) không đủ chỗ
  // cây + người đi bộ.
  const isMainRoad = (t: string): boolean =>
    t === 'primary' || t === 'secondary' || t === 'tertiary' || t === 'residential' ||
    t === 'unclassified' || t === 'living_street' || t === 'trunk';
  // Lấy đều theo stride khi ứng viên vượt cap (không lấy dồn theo
  // thứ tự đường trong JSON — cây/xe rải khắp quận, không dồn 1 góc).
  const strideTake = <T>(all: T[], max: number): T[] => {
    if (all.length <= max) return all;
    const step = all.length / max;
    const out: T[] = [];
    for (let i = 0; i < max; i++) out.push(all[Math.floor(i * step)]);
    return out;
  };
  const treeCandidates: CityTreeSpot[] = [];
  const carCandidates: ParkedCar[] = [];
  const truckCandidates: ParkedCar[] = [];
  const binCandidates: { x: number; z: number; ux: number; uz: number }[] = [];
  for (let ri = 0; ri < (map.roads ?? []).length; ri++) {
    const r = map.roads[ri];
    if (isPath(r.type)) continue;
    const main = isMainRoad(r.type);
    const halfW = Math.max(0.9, (r.w ?? 6) * 0.5);
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i]; const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 8) continue;
      const ux = dx / len, uz = dz / len;
      const nx = -uz, nz = ux;
      // Cây vỉa hè: đường chính w >= 5, mỗi 14m, xen kẽ 2 phía.
      if (main && halfW >= STREET_TREE_MIN_HALF_W) {
        const phase = hash01(ri * 131 + i * 17 + 5) * STREET_TREE_SPACING;
        let side = hash01(ri * 131 + i * 17 + 9) < 0.5 ? 1 : -1;
        for (let d = phase; d < len; d += STREET_TREE_SPACING) {
          const cxp = ax + ux * d, czp = az + uz * d;
          const tx = cxp + nx * side * (halfW + STREET_TREE_OFFSET);
          const tz = czp + nz * side * (halfW + STREET_TREE_OFFSET);
          side = -side;
          if (Math.hypot(tx - spCx, tz - spCz) < STREET_PROPS_SPAWN_CLEAR) continue;
          if (!onLand(tx, tz)) continue;
          if (!roadGrid.clearOfRoad(tx, tz, 0.5)) continue;
          if (nearJunction(tx, tz, STREET_TREE_MIN_JUNCTION)) continue;
          if (!clearOfBuildings(tx, tz, STREET_TREE_CLEARANCE, 16)) continue;
          if (treeGrid.near(tx, tz, STREET_TREE_MIN_GAP)) continue;
          treeGrid.add(tx, tz);
          const h = hash01(ri * 57 + i * 23 + Math.floor(d));
          treeCandidates.push({
            x: tx, z: tz,
            scale: 0.85 + h * 0.45,
            color: STREET_TREE_CANOPY_COLORS[Math.floor(h * STREET_TREE_CANOPY_COLORS.length) % STREET_TREE_CANOPY_COLORS.length],
            source: 'street',
          });
        }
      }
      // Xe đỗ: đường rộng w >= 6, đoạn >= 25m, mỗi 20m từ 10m vào
      // đoạn, sát lề (tâm cách tim đường halfW - 1.15m, xe chiếm từ
      // halfW-2.1 tới halfW-0.2 — giữa đường vẫn trống >= 3.5m mỗi
      // phía cho xe chạy + người đi), tránh ngã rẽ 10m.
      if (halfW >= PARKED_CAR_MIN_HALF_W && len >= 25) {
        const side = hash01(ri * 131 + i * 17 + 13) < 0.5 ? 1 : -1;
        for (let d = 10; d < len - 5; d += PARKED_CAR_SPACING) {
          const cxp = ax + ux * d, czp = az + uz * d;
          const lat = side * (halfW - PARKED_CAR_OFFSET);
          const px = cxp + nx * lat, pz = czp + nz * lat;
          if (Math.hypot(px - spCx, pz - spCz) < STREET_PROPS_SPAWN_CLEAR) continue;
          if (nearJunction(px, pz, PARKED_CAR_MIN_JUNCTION)) continue;
          if (carGrid.near(px, pz, PARKED_CAR_MIN_GAP)) continue;
          if (truckGrid.near(px, pz, PARKED_CAR_MIN_GAP)) continue;
          carGrid.add(px, pz);
          carCandidates.push({
            x: px, z: pz,
            ux: side > 0 ? ux : -ux, uz: side > 0 ? uz : -uz,
            color: PARKED_CAR_COLORS[Math.floor(hash01(ri * 71 + i * 29 + Math.floor(d)) * PARKED_CAR_COLORS.length) % PARKED_CAR_COLORS.length],
            halfW, lat,
          });
        }
        // Xe tải đỗ (đợt 45 dstruck): hiếm hơn xe con — mỗi 100m từ
        // 15m vào đoạn, một phía/đoạn (hash riêng nên không trùng phía
        // xe con), sát lề (tâm cách tim đường halfW - 1.35m, xe 2.3m
        // rộng chiếm từ halfW-2.5 tới halfW-0.2), tránh ngã rẽ 10m,
        // cách xe con ≥ 12m và cách xe tải khác ≥ 25m (xe dài 6.5m).
        const tSide = hash01(ri * 131 + i * 17 + 37) < 0.5 ? 1 : -1;
        for (let d = 15; d < len - 5; d += PARKED_TRUCK_SPACING) {
          const cxp = ax + ux * d, czp = az + uz * d;
          const tLat = tSide * (halfW - PARKED_TRUCK_OFFSET);
          const px = cxp + nx * tLat, pz = czp + nz * tLat;
          if (Math.hypot(px - spCx, pz - spCz) < STREET_PROPS_SPAWN_CLEAR) continue;
          if (nearJunction(px, pz, PARKED_TRUCK_MIN_JUNCTION)) continue;
          if (carGrid.near(px, pz, PARKED_CAR_MIN_GAP)) continue;
          if (truckGrid.near(px, pz, PARKED_TRUCK_MIN_GAP)) continue;
          truckGrid.add(px, pz);
          truckCandidates.push({
            x: px, z: pz,
            ux: tSide > 0 ? ux : -ux, uz: tSide > 0 ? uz : -uz,
            color: PARKED_TRUCK_COLORS[Math.floor(hash01(ri * 71 + i * 29 + Math.floor(d) + 3) * PARKED_TRUCK_COLORS.length) % PARKED_TRUCK_COLORS.length],
            halfW, lat: tLat,
          });
        }
      }
      // Thùng rác đường phố: đường chính w >= 3, mỗi 40m, sát bó vỉa.
      if (main && halfW >= 1.5) {
        const phase = hash01(ri * 131 + i * 17 + 21) * STREET_BIN_SPACING;
        let side = hash01(ri * 131 + i * 17 + 27) < 0.5 ? 1 : -1;
        for (let d = phase; d < len; d += STREET_BIN_SPACING) {
          const cxp = ax + ux * d, czp = az + uz * d;
          const bx2 = cxp + nx * side * (halfW + STREET_BIN_OFFSET);
          const bz2 = czp + nz * side * (halfW + STREET_BIN_OFFSET);
          side = -side;
          if (Math.hypot(bx2 - spCx, bz2 - spCz) < STREET_PROPS_SPAWN_CLEAR) continue;
          if (!onLand(bx2, bz2)) continue;
          if (!roadGrid.clearOfRoad(bx2, bz2, 0.3)) continue;
          if (nearJunction(bx2, bz2, STREET_BIN_MIN_JUNCTION)) continue;
          if (!clearOfBuildings(bx2, bz2, 1.0, 8)) continue;
          if (binGrid.near(bx2, bz2, STREET_BIN_MIN_GAP)) continue;
          binGrid.add(bx2, bz2);
          binCandidates.push({ x: bx2, z: bz2, ux, uz });
        }
      }
    }
  }
  for (const t of strideTake(treeCandidates, STREET_TREE_MAX)) streetTrees.push(t);
  for (const c of strideTake(carCandidates, PARKED_CAR_MAX)) parkedCars.push(c);
  for (const t of strideTake(truckCandidates, PARKED_TRUCK_MAX)) parkedTrucks.push(t);
  for (const b of strideTake(binCandidates, STREET_BIN_MAX)) {
    props.push({ kind: 'bin', x: b.x, z: b.z, ux: b.ux, uz: b.uz, w: 0 });
  }

  // ---- Đợt 16 streetlife: đèn giao thông + cột/dây điện ----
  // Trước đợt này: ngã tư không có đèn nào, phố không có cột/dây
  // điện. Đặt props lúc build scene từ dữ liệu map (deterministic,
  // load lại y hệt), KHÔNG sửa file map JSON gốc. Tất cả đều đứng
  // ngoài làn xe chạy (không chặn đường/cửa nhà/spawn — đồ trang trí
  // vốn không va chạm, nhưng đứng ngoài làn thì nhìn mới đúng).
  // Đèn giao thông ở ngã tư lớn: pickTrafficLights chấm điểm từ dữ
  // liệu đường (≥ 2 đường rộng gặp nhau hoặc 1 đường rất rộng),
  // cột đặt ở góc ngã tư theo tia phân giác giữa 2 tia đường kề
  // nhau (trafficLightCorners — đủ xa để ngoài cả 2 làn xe), thử
  // các góc theo thứ tự mở nhất trước, phải đứng trên đất, ngoài
  // làn xe, cách tường ≥ 1m.
  const trafficLights: TrafficLightSpot[] = [];
  for (const c of pickTrafficLights(junctions, map.roads ?? [])) {
    for (const corner of trafficLightCorners(c, map.roads ?? [], c.ux, c.uz)) {
      if (!onLand(corner.x, corner.z)) continue;
      if (!roadGrid.clearOfRoad(corner.x, corner.z, 0.3)) continue;
      // 16 mẫu vòng (không phải 8 như cây cũ): góc nhà lõm chui qua
      // khe 8 mẫu làm cột cách tường < 1m (bẫy streetprops đã gặp).
      if (!clearOfBuildings(corner.x, corner.z, 1.0, 16)) continue;
      // 2 ngã tư kề không chung 1 cột: cột mới phải cách cột đã đặt
      // ≥ 5m (Phố Cổ có cặp ngã tư kề đặt 2 cột cách nhau < 5m).
      if (trafficLights.some((l) => Math.hypot(l.x - corner.x, l.z - corner.z) < 5)) continue;
      trafficLights.push({ x: corner.x, z: corner.z, ux: c.ux, uz: c.uz, halfW: c.halfW });
      break;
    }
  }
  // Cột điện dọc lề đường chính (w ≥ 5, không phải lối đi bộ), mỗi
  // 30m, một phía/đoạn (hash chọn phía), lệch mép đường 1.0m, cách
  // ngã rẽ ≥ 5m, cách cột khác ≥ 12m. Vượt cap thì lấy đều theo
  // stride (không dồn 1 góc như lấy theo thứ tự đường).
  const poleCandidates: PowerPole[] = [];
  for (let ri = 0; ri < (map.roads ?? []).length; ri++) {
    const r = map.roads[ri];
    if (isPath(r.type)) continue;
    if (!isMainRoad(r.type)) continue;
    const halfW = Math.max(0.9, (r.w ?? 6) * 0.5);
    if (halfW < POWER_POLE_MIN_HALF_W) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const ux = dx / len, uz = dz / len;
      const nx = -uz, nz = ux;
      const side = hash01(ri * 131 + i * 17 + 31) < 0.5 ? 1 : -1;
      for (let d = POWER_POLE_SPACING / 2; d < len; d += POWER_POLE_SPACING) {
        const px = ax + ux * d + nx * side * (halfW + POWER_POLE_OFFSET);
        const pz = az + uz * d + nz * side * (halfW + POWER_POLE_OFFSET);
        if (!onLand(px, pz)) continue;
        if (!roadGrid.clearOfRoad(px, pz, 0.3)) continue;
        if (nearJunction(px, pz, POWER_POLE_MIN_JUNCTION)) continue;
        // 16 mẫu + clearance 1.2m (không phải 8 mẫu/1.0m): góc nhà
        // chui qua khe mẫu 8 điểm làm cột cách tường thật chỉ 0.78m
        // (đo Phố Cổ/Bạch Mai) — cùng bẫy cây vỉa hè đợt 15 đã fix.
        if (!clearOfBuildings(px, pz, 1.2, 16)) continue;
        if (poleGrid.near(px, pz, POWER_POLE_MIN_GAP)) continue;
        poleGrid.add(px, pz);
        poleCandidates.push({ x: px, z: pz, ux, uz, seg: ri * 1000 + i });
      }
    }
  }
  const powerPoles = strideTake(poleCandidates, POWER_POLE_MAX);
  const powerWires = connectPowerWires(powerPoles);

  return { junctions, deadEnds, curbs, crosswalks, railings, props, roadY: ROAD_Y, streetTrees, parkedCars, parkedTrucks, trafficLights, powerPoles, powerWires };
}

// --- B2 procedural textures (canvas, không tải ảnh ngoài) ------------------
// Trả null khi không có document (node check) — material lúc đó dùng
// màu trơn như cũ. Singleton theo module để loadZone nhiều lần không
// tạo lại texture.
let groundTex: THREE.CanvasTexture | null | undefined;
function makeGroundTexture(): THREE.CanvasTexture | null {
  if (groundTex !== undefined) return groundTex;
  if (typeof document === 'undefined') { groundTex = null; return groundTex; }
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) { groundTex = null; return groundTex; }
  // Vỉa hè lát gạch: nền #ddd5ba (đất cát ấm — đợt 21 warmhanoi đổi từ
  // màu gần trắng cũ vì vỉa hè cũ làm cả khung trôi về be/xám),
  // gạch 2m (4 viên / 8m), mỗi viên lệch sáng nhẹ theo hash, mạch
  // gạch #c8bda0.
  ctx.fillStyle = '#ddd5ba';
  ctx.fillRect(0, 0, S, S);
  const tile = S / 4;
  for (let ix = 0; ix < 4; ix++) {
    for (let iz = 0; iz < 4; iz++) {
      const h = hash01(ix * 7 + iz * 13 + 1);
      const v = 0.93 + h * 0.07;
      const r = Math.round(221 * v), g = Math.round(213 * v), b = Math.round(186 * v);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(ix * tile + 1, iz * tile + 1, tile - 2, tile - 2);
      // Vài đốm sần trong viên gạch.
      for (let k = 0; k < 6; k++) {
        const sx = ix * tile + 4 + hash01(ix * 31 + iz * 17 + k * 5) * (tile - 8);
        const sz = iz * tile + 4 + hash01(ix * 19 + iz * 23 + k * 7) * (tile - 8);
        ctx.fillStyle = h > 0.5 ? 'rgba(120,110,90,0.10)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(sx, sz, 2, 2);
      }
    }
  }
  ctx.strokeStyle = '#d8d2c2';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * tile, 0); ctx.lineTo(i * tile, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * tile); ctx.lineTo(S, i * tile); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  groundTex = tex;
  return groundTex;
}

let asphaltTex: THREE.CanvasTexture | null | undefined;
function makeAsphaltTexture(): THREE.CanvasTexture | null {
  if (asphaltTex !== undefined) return asphaltTex;
  if (typeof document === 'undefined') { asphaltTex = null; return asphaltTex; }
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) { asphaltTex = null; return asphaltTex; }
  // Nhựa đường sần: nền gần trắng (nhân với vertex color xám của đường
  // nên mặt đường giữ đúng màu cũ), đốm sần đậm/nhạt ngẫu nhiên.
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, S, S);
  for (let k = 0; k < 900; k++) {
    const h = hash01(k * 3 + 1);
    const v = 0.80 + h * 0.20;
    const g = Math.round(255 * v);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    const s = h < 0.15 ? 3 : 1;
    ctx.fillRect(hash01(k * 7 + 2) * S, hash01(k * 11 + 3) * S, s, s);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  asphaltTex = tex;
  return asphaltTex;
}

/**
 * Shader nước hồ (gợn sóng + phản chiếu mặt trời + tối dần về đêm).
 */
function makeWaterShader(
  uniforms: City3DBuildResult['waterUniforms'],
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uNight;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float microWave(vec2 p, float t) {
        float n1 = vnoise(p * 0.42 + vec2(t * 0.35, -t * 0.22));
        float n2 = vnoise(p * 0.95 + vec2(-t * 0.28, t * 0.41));
        float n3 = vnoise(p * 2.1 + vec2(t * 0.5, t * 0.3));
        return n1 * 0.5 + n2 * 0.33 + n3 * 0.17;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float h = microWave(p, uTime);
        float hx = microWave(p + vec2(0.25, 0.0), uTime) - h;
        float hz = microWave(p + vec2(0.0, 0.25), uTime) - h;
        vec3 n = normalize(vec3(-hx * 1.4, 1.0, -hz * 1.4));

        // Exact F4map slate-teal lake water tone
        vec3 dayDeep = vec3(0.32, 0.54, 0.64);
        vec3 dayLight = vec3(0.42, 0.64, 0.74);
        vec3 nightDeep = vec3(0.06, 0.13, 0.21);
        vec3 base = mix(mix(dayDeep, dayLight, h), nightDeep, uNight);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 36.0) * (1.0 - uNight * 0.75);
        vec3 col = base + vec3(0.85, 0.94, 1.0) * (spec * 0.36);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Plan đã tính sẵn để buildCity3D dùng lại (Tầng 2 tốc độ check_all:
 * cache bền qua lần chạy, scripts/check-plan-cache.mjs).
 * Chỉ dùng khi KHÔNG có power opts — plan có power (powerOut /
 * poweredBuildings) không nằm trong cache, phải tính live như cũ.
 * buildCity3D không mutate plans (xem trees bên dưới) nên caller dùng
 * chung object cho nhiều lần build cũng an toàn.
 */
export interface CityBuildPlans {
  city: CityDetails;
  street: StreetDetails;
}

export function buildCity3D(map: GameMap, power?: CityPowerOpts, plans?: CityBuildPlans): City3DBuildResult {
  const group = new THREE.Group();
  const landmarks: City3DBuildResult['landmarks'] = [];
  let totalTris = 0;

  // Windows / doors / trees, planned once and deterministically.
  // Tầng 2: check có thể truyền plans đã tính sẵn trong lần chạy
  // (cache bền qua lần chạy, scripts/check-plan-cache.mjs) thay vì plan lại
  // ~3s/quận cho mỗi lần build. Game gọi không plans -> live như cũ.
  // Plans thiếu 1 phần -> bỏ qua hết, plan live như cũ (không crash).
  const usePlans = !power && !!plans && !!plans.city && !!plans.street;
  const details = usePlans ? plans!.city : planCityDetails(map, power);
  // B2 — đường phố / bờ hồ, plan thuần (curb, vạch, lan can, đồ).
  const street = usePlans ? plans!.street : planStreetDetails(map);
  // Đợt 21 shopsigns — props mặt phố quanh chân biển cửa hàng
  // (xe máy / sạp / chậu / thùng), plan thuần + deterministic.
  const shopFront = planShopFrontProps(details.signs, map);
  // Đợt 15 streetprops — gộp cây vỉa hè vào cây của quận: cây mới phải
  // cách mọi cây park/hồ/scatter >= 6m (dedup trong mergeStreetTrees),
  // dùng chung 2 InstancedMesh cây ở mục 7 (+0 draw call).
  // KHÔNG push vào details.trees nữa: plans có thể là object dùng chung
  // của caller (cache), mutate sẽ làm bẩn lần build sau. Gộp vào mảng
  // mới — giá trị y hệt như cũ (details trước đây luôn là object tươi).
  const trees = [...details.trees, ...mergeStreetTrees(details.trees, street.streetTrees)];

  // 1) Base ground plane (clean F4map light warm stone-grey ground)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minZ) minZ = y;
      if (y > maxZ) maxZ = y;
    }
  }
  const pad = 350;
  const gw = maxX - minX + pad * 2;
  const gh = maxZ - minZ + pad * 2;
  const groundGeo = new THREE.PlaneGeometry(gw, gh);
  groundGeo.rotateX(-Math.PI / 2);
  // B2 — vỉa hè lát gạch procedural (1 repeat = 8m -> gạch 2m); ở node
  // (không có document) texture null, material giữ màu trơn cũ.
  const gTex = makeGroundTexture();
  if (gTex) { gTex.repeat.set(gw / 8, gh / 8); }
  const groundMat = new THREE.MeshLambertMaterial({ color: gTex ? 0xffffff : 0xddd5ba, map: gTex ?? null });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.name = 'b2-ground';
  groundMesh.position.set((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2) Batched Landuse polygons (parks, grass, football pitches with white markings, plazas)
  const luBuilder = new GeomBuilder();
  const pitchLineBuilder = new GeomBuilder();
  const luColors: Record<string, [number, number, number]> = {
    park: [0.58, 0.74, 0.38],
    grass: [0.64, 0.78, 0.44],
    pitch: [0.39, 0.57, 0.24],
    parking: [0.84, 0.83, 0.80],
    cemetery: [0.62, 0.72, 0.52],
    plaza: [0.90, 0.89, 0.85],
    construction: [0.84, 0.80, 0.72],
  };
  const addLineQuad = (
    builder: GeomBuilder,
    ax: number, az: number, bx: number, bz: number,
    halfW: number, y: number, r: number, g: number, b: number,
    uvScale?: number,
  ): void => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
    // UV theo mét (uvScale = mét / 1 repeat): u dọc đoạn, v ngang đoạn.
    const uvs: [number, number, number, number, number, number, number, number] | undefined =
      uvScale ? [0, 0, len / uvScale, 0, len / uvScale, (halfW * 2) / uvScale, 0, (halfW * 2) / uvScale] : undefined;
    builder.pushQuad(
      ax + nx, y, az + nz,
      bx + nx, y, bz + nz,
      bx - nx, y, bz - nz,
      ax - nx, y, az - nz,
      0, 1, 0,
      r, g, b,
      r, g, b,
      uvs,
    );
  };

  for (const lu of map.landuse ?? []) {
    const pts = lu.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const [r, g, b] = luColors[lu.kind] ?? [0.62, 0.78, 0.46];
    const y = lu.kind === 'pitch' ? 0.045 : 0.03;
    for (const [i0, i1, i2] of tris) {
      const a = ring[i0], b2 = ring[i1], c = ring[i2];
      luBuilder.pushTri(a[0], y, a[1], b2[0], y, b2[1], c[0], y, c[1], 0, 1, 0, r, g, b);
    }
    if (lu.kind === 'pitch' && ring.length >= 4) {
      for (let i = 0; i < ring.length; i++) {
        const p1 = ring[i], p2 = ring[(i + 1) % ring.length];
        addLineQuad(pitchLineBuilder, p1[0], p1[1], p2[0], p2[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      }
      const p0 = ring[0], p1 = ring[1], p2 = ring[2], p3 = ring[3];
      const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const mA = d01 >= d12 ? [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5] : [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
      const mB = d01 >= d12 ? [(p2[0] + p3[0]) * 0.5, (p2[1] + p3[1]) * 0.5] : [(p3[0] + p0[0]) * 0.5, (p3[1] + p0[1]) * 0.5];
      addLineQuad(pitchLineBuilder, mA[0], mA[1], mB[0], mB[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      // Center circle
      const cx = (mA[0] + mB[0]) * 0.5, cz = (mA[1] + mB[1]) * 0.5;
      const rad = Math.min(d01, d12) * 0.16;
      const segs = 20;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        addLineQuad(
          pitchLineBuilder,
          cx + Math.cos(a0) * rad, cz + Math.sin(a0) * rad,
          cx + Math.cos(a1) * rad, cz + Math.sin(a1) * rad,
          0.2, 0.07, 0.94, 0.96, 0.92,
        );
      }
    }
  }
  if (luBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      luBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    m.receiveShadow = true;
    group.add(m);
    totalTris += luBuilder.pos.length / 9;
  }
  if (pitchLineBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      pitchLineBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    group.add(m);
  }

  // 3) Batched Roads (separated casing, asphalt & dashes with polygonOffset = ZERO Z-fighting!)
  // B2 — LỚP CAO ĐỘ SAU KHI HẠ LÒNG ĐƯỜNG −0.045m (mặt đất y=0 là vỉa hè):
  //   mặt đường lớn 0.115 / thường 0.085 / lối đi 0.055 (vẫn nổi trên
  //   đất 0 / landuse 0.03–0.045 / nước 0.06 nên không z-fight; đĩa nối
  //   khớp thấp hơn mặt đường 0.015); vạch tim +0.05 trên mặt đường;
  //   vạch sang đường +0.05; bó vỉa đỉnh = mặt đường + 0.17 (mặt trên
  //   ngang + 2 mặt đứng, cùng mesh casing nên không thêm draw call).
  //   Người/zombie đứng y=0: chân vẫn chìm dưới mặt đường như trước
  //   (đường cũ nổi 0.10–0.16), nhưng B2 chìm ÍT hơn (0.055–0.115
  //   thay vì 0.10–0.16). Cầu/đường qua hồ: mặt đường thường 0.085
  //   chỉ còn cao hơn mặt nước 0.06 đúng 0.025m — polygonOffset của
  //   road mesh giữ thứ tự vẽ, không z-fight.
  const casingBuilder = new GeomBuilder();
  const roadBuilder = new GeomBuilder();
  const dashBuilder = new GeomBuilder();
  for (const r of map.roads) {
    const isMajor = r.type === 'primary' || r.type === 'secondary' || r.type === 'trunk' || r.type === 'tertiary';
    const isPath = r.type === 'footway' || r.type === 'path' || r.type === 'steps' || r.type === 'cycleway';
    const c = isPath ? 0.58 : isMajor ? 0.36 : 0.46;
    const halfW = Math.max(0.9, r.w * 0.5);
    const y = roadSurfaceY(r.type);
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      if (!isPath) {
        addLineQuad(casingBuilder, ax, az, bx, bz, halfW + 0.75, 0.07, 0.98, 0.98, 0.97);
      }
      addLineQuad(roadBuilder, ax, az, bx, bz, halfW, y, c, c + 0.015, c + 0.03, 4);
      if (isMajor) {
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len > 4) {
          const steps = Math.max(1, Math.floor(len / 7));
          for (let s = 0; s < steps; s++) {
            const t0 = (s + 0.2) / steps;
            const t1 = (s + 0.65) / steps;
            addLineQuad(dashBuilder, ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, 0.14, y + 0.05, 0.98, 0.98, 0.96);
          }
        }
      }
    }
    // Joint cap discs (placed 1.5cm below road quad with upward CCW winding)
    const yDisc = y - 0.015;
    for (let i = 0; i < r.pts.length; i++) {
      const [jx, jz] = r.pts[i];
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        roadBuilder.pushTri(
          jx, yDisc, jz,
          jx + Math.cos(a1) * halfW, yDisc, jz + Math.sin(a1) * halfW,
          jx + Math.cos(a0) * halfW, yDisc, jz + Math.sin(a0) * halfW,
          0, 1, 0,
          c, c + 0.015, c + 0.03,
        );
      }
    }
  }
  // B2 — bó vỉa (vào casingBuilder = cùng mesh cũ, 0 draw call mới):
  // mỗi dải = mặt trên ngang ở topY + mặt trong đứng (mép đường, từ mặt
  // đường lên đỉnh) + mặt ngoài đứng (từ đất y=0 lên đỉnh). Màu bê-tông
  // xám, mặt trên sáng hơn mặt đứng một chút. Chỗ dải bó vỉa của 2 đoạn
  // kề gặp nhau ở góc cua có thể chồng/chừa khe nhỏ (giới hạn đã biết —
  // plan chỉ cắt ở ngã rẽ, không bo góc).
  for (const cu of street.curbs) {
    const dx = cu.x2 - cu.x1, dz = cu.z2 - cu.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const ux = dx / len, uz = dz / len;
    const nx = -uz * cu.side, nz = ux * cu.side;
    const inX1 = cu.x1 + nx * cu.halfW, inZ1 = cu.z1 + nz * cu.halfW;
    const inX2 = cu.x2 + nx * cu.halfW, inZ2 = cu.z2 + nz * cu.halfW;
    const outX1 = cu.x1 + nx * (cu.halfW + CURB_W), outZ1 = cu.z1 + nz * (cu.halfW + CURB_W);
    const outX2 = cu.x2 + nx * (cu.halfW + CURB_W), outZ2 = cu.z2 + nz * (cu.halfW + CURB_W);
    // Mặt trên (ngang, y = topY).
    casingBuilder.pushQuad(
      inX1, cu.topY, inZ1, inX2, cu.topY, inZ2, outX2, cu.topY, outZ2, outX1, cu.topY, outZ1,
      0, 1, 0, 0.80, 0.80, 0.78,
    );
    // Mặt trong (đứng, nhìn về phía lòng đường).
    casingBuilder.pushQuad(
      inX2, cu.roadY, inZ2, inX1, cu.roadY, inZ1, inX1, cu.topY, inZ1, inX2, cu.topY, inZ2,
      -nx, 0, -nz, 0.68, 0.68, 0.66,
    );
    // Mặt ngoài (đứng, nhìn ra vỉa hè, chân ở đất y=0).
    casingBuilder.pushQuad(
      outX1, 0, outZ1, outX2, 0, outZ2, outX2, cu.topY, outZ2, outX1, cu.topY, outZ1,
      nx, 0, nz, 0.68, 0.68, 0.66,
    );
  }
  // B2 — vạch sang đường (vào dashBuilder = cùng mesh vạch cũ):
  // 3 sọc trắng ngang hết bề rộng đường, mỗi sọc rộng 0.55m dọc đường,
  // cách nhau 1.15m, ở y = mặt đường + 0.05.
  for (const cw of street.crosswalks) {
    const px = -cw.uz, pz = cw.ux; // ngang đường
    const halfSpan = cw.w / 2;
    for (let s = -1; s <= 1; s++) {
      const ox = cw.x + cw.ux * s * 1.15, oz = cw.z + cw.uz * s * 1.15;
      addLineQuad(dashBuilder, ox - px * halfSpan, oz - pz * halfSpan, ox + px * halfSpan, oz + pz * halfSpan, 0.275, cw.roadY + 0.05, 0.98, 0.98, 0.96);
    }
  }
  let casingMat: THREE.MeshLambertMaterial | null = null;
  if (casingBuilder.pos.length > 0) {
    casingMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const casingMesh = new THREE.Mesh(
      casingBuilder.toGeometry(),
      casingMat,
    );
    casingMesh.name = 'b2-curb';
    casingMesh.receiveShadow = true;
    group.add(casingMesh);
  }
  let roadMat: THREE.MeshLambertMaterial | null = null;
  if (roadBuilder.pos.length > 0) {
    // B2 — nhựa đường sần procedural (map gần trắng nên nhân với vertex
    // color xám giữ đúng màu đường cũ; UV theo mét, 1 repeat = 4m).
    const aTex = makeAsphaltTexture();
    roadMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: aTex ?? null,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const roadMesh = new THREE.Mesh(
      roadBuilder.toGeometry(),
      roadMat,
    );
    roadMesh.name = 'b2-road';
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    totalTris += roadBuilder.pos.length / 9;
  }
  if (dashBuilder.pos.length > 0) {
    const dashMesh = new THREE.Mesh(
      dashBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    dashMesh.name = 'b2-dash';
    group.add(dashMesh);
  }

  // 4) Animated WebGL Water Shader + 3D Grassy Islands inside water holes!
  const waterUniforms: City3DBuildResult['waterUniforms'] = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uNight: { value: 0 },
  };
  const waterMat = makeWaterShader(waterUniforms);
  const islandBuilder = new GeomBuilder();
  let lakeCenter = { x: 0, z: 0 };
  let biggestWaterArea = 0;
  for (const w of map.water) {
    const pts = w.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const bb = polyBBox(ring);
    const approxArea = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (approxArea > biggestWaterArea && approxArea < 600000) {
      biggestWaterArea = approxArea;
      const c = polyCentroid(ring);
      lakeCenter = { x: c.x, z: c.y };
    }
    const shape = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, -y)));
    if (w.holes) {
      for (const hPoly of w.holes) {
        const hr = hPoly[0][0] === hPoly[hPoly.length - 1][0] && hPoly[0][1] === hPoly[hPoly.length - 1][1]
          ? hPoly.slice(0, -1)
          : hPoly;
        if (hr.length < 3) continue;
        shape.holes.push(new THREE.Path(hr.map(([x, y]) => new THREE.Vector2(x, -y))));
        // Build lush 3D island with concrete embankment
        const hc = hr.map(([x, y]) => new THREE.Vector2(x, -y));
        const hTris = THREE.ShapeUtils.triangulateShape(hc, []);
        for (const [i0, i1, i2] of hTris) {
          const a = hr[i0], b2 = hr[i1], c = hr[i2];
          islandBuilder.pushTri(a[0], 0.45, a[1], b2[0], 0.45, b2[1], c[0], 0.45, c[1], 0, 1, 0, 0.56, 0.72, 0.38);
        }
        for (let i = 0; i < hr.length; i++) {
          const [x1, z1] = hr[i];
          const [x2, z2] = hr[(i + 1) % hr.length];
          const dx = x2 - x1, dz = z2 - z1;
          const len = Math.hypot(dx, dz) || 1;
          islandBuilder.pushQuad(x1, 0.0, z1, x2, 0.0, z2, x2, 0.45, z2, x1, 0.45, z1, dz / len, 0, -dx / len, 0.62, 0.64, 0.62, 0.74, 0.75, 0.72);
        }
      }
    }
    const wGeo0 = new THREE.ShapeGeometry(shape);
    wGeo0.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo0, waterMat);
    wMesh.position.y = 0.06;
    group.add(wMesh);
    if (w.name) {
      const c = polyCentroid(ring);
      landmarks.push({ name: w.name === 'Hố Đống Đa' ? 'Hồ Hoàng Cầu' : w.name, x: c.x, y: 2.0, z: c.y, priority: 100 });
    }
  }
  if (islandBuilder.pos.length > 0) {
    const islandMesh = new THREE.Mesh(
      islandBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    islandMesh.receiveShadow = true;
    group.add(islandMesh);
  }

  // 5) Batched 3D Buildings (1 single GPU mesh for ALL 3,000–11,000 buildings!)
  const bldBuilder = new GeomBuilder();
  const litBuilder = new GeomBuilder();
  const bldRanges = new Map<number, { start: number; count: number }>();
  const litRanges = new Map<number, { start: number; count: number }>();
  // PROTOTYPE ?dshouse=1 — tường 2D: 1 wallBuilder + 1 wallRanges cho
  // MỖI biến thể tile (đợt 31: 3 tile xen kẽ theo hash vị trí nhà, xem
  // dsWallTileVariant trong dshouse3d.ts) — mặt tường nhà <= 15m vào
  // builder của biến thể nhà đó (texture vữa, Lambert ăn sáng);
  // wallRanges để cutaway ẩn tường khi vào nhà, giống bldRanges.
  const wallBuilders = DS_WALL_TILE_FILES.map(() => new GeomBuilder());
  const wallRanges: Map<number, { start: number; count: number }>[] =
    DS_WALL_TILE_FILES.map(() => new Map());
  // PROTOTYPE ?dshouse=1 — decal chi tiết tường (cửa sổ/cửa/lan can/
  // biển) + map bIdx -> instance decal để cutaway ẩn/hiện khi vào/ra.
  const decalSpots: DshouseDecalSpot[] = [];
  const decalIndex = new Map<number, DshouseDecalIndex[]>();
  const decalHiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const seenNames = new Set<string>();
  let winPtr = 0, litPtr = 0, doorPtr = 0;
  let balPtr = 0, awnPtr = 0, signPtr = 0, bandPtr = 0, boxPtr = 0;
  const parapetSet = new Set(details.parapets);
  const slopedSet = new Set(details.slopedRoofs);

  // Push one quad lying in a wall plane: (cx, yc, cz) is the quad centre,
  // (ux, uz) the along-wall unit vector, (nx, nz) the outward normal.
  // The winding matches the wall builder so the quad faces outward
  // (the building material is FrontSide — wrong winding = invisible).
  const pushWallQuad = (
    builder: GeomBuilder,
    cx: number, yc: number, cz: number,
    ux: number, uz: number, nx: number, nz: number,
    wSign: number, w: number, h: number, off: number,
    col: [number, number, number],
  ): void => {
    const hw = w / 2, hh = h / 2;
    const ax = cx - ux * hw + nx * off, az = cz - uz * hw + nz * off;
    const bx = cx + ux * hw + nx * off, bz = cz + uz * hw + nz * off;
    const yBot = yc - hh, yTop = yc + hh;
    if (wSign > 0) {
      builder.pushQuad(bx, yBot, bz, ax, yBot, az, ax, yTop, az, bx, yTop, bz, nx, 0, nz, col[0], col[1], col[2]);
    } else {
      builder.pushQuad(ax, yBot, az, bx, yBot, bz, bx, yTop, bz, ax, yTop, az, nx, 0, nz, col[0], col[1], col[2]);
    }
  };
  const LIT_COLORS = LIT_COLORS_3D;
  // Push a triangle / quad, flipping the winding so its geometric
  // normal faces the desired direction — used for sloped roofs,
  // awning slopes and slab tops, where the wall wSign convention
  // does not apply.
  const pushTriOriented = (
    builder: GeomBuilder,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    col: [number, number, number],
  ): void => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const cxn = uy * vz - uz * vy, cyn = uz * vx - ux * vz, czn = ux * vy - uy * vx;
    if (cxn * nx + cyn * ny + czn * nz >= 0) {
      builder.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, col[0], col[1], col[2]);
    } else {
      builder.pushTri(ax, ay, az, cx, cy, cz, bx, by, bz, nx, ny, nz, col[0], col[1], col[2]);
    }
  };
  const pushQuadOriented = (
    builder: GeomBuilder,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    col: [number, number, number],
  ): void => {
    pushTriOriented(builder, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, col);
    pushTriOriented(builder, ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, col);
  };
  /** Small roof box (tum / tank / HVAC): top + 4 sides, 10 tris. */
  const pushBox = (
    builder: GeomBuilder,
    cx: number, yBase: number, cz: number,
    w: number, d: number, h: number,
    col: [number, number, number],
  ): void => {
    const hw = w / 2, hd = d / 2, yT = yBase + h;
    const side: [number, number, number] = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
    pushQuadOriented(builder, cx - hw, yT, cz - hd, cx + hw, yT, cz - hd, cx + hw, yT, cz + hd, cx - hw, yT, cz + hd, 0, 1, 0, col);
    pushQuadOriented(builder, cx + hw, yBase, cz - hd, cx + hw, yBase, cz + hd, cx + hw, yT, cz + hd, cx + hw, yT, cz - hd, 1, 0, 0, side);
    pushQuadOriented(builder, cx - hw, yBase, cz + hd, cx - hw, yBase, cz - hd, cx - hw, yT, cz - hd, cx - hw, yT, cz + hd, -1, 0, 0, side);
    pushQuadOriented(builder, cx - hw, yBase, cz + hd, cx + hw, yBase, cz + hd, cx + hw, yT, cz + hd, cx - hw, yT, cz + hd, 0, 0, 1, side);
    pushQuadOriented(builder, cx + hw, yBase, cz - hd, cx - hw, yBase, cz - hd, cx - hw, yT, cz - hd, cx + hw, yT, cz - hd, 0, 0, -1, side);
  };
  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length < 3) continue;
    const startVert = bldBuilder.pos.length / 3;
    const wallVariant = dsWallTileVariant(bIdx);
    const wallStartVert = wallBuilders[wallVariant].pos.length / 3;

    // Real 3D height! Cap extreme outliers at 55m so skyscrapers look majestic without clipping camera
    const h = Math.max(3.0, Math.min(55.0, b.h));
    // PROTOTYPE ?dshouse=1 — nhà này dùng tường 2D (texture vữa +
    // decal chi tiết, xem dshouse3d.ts): tường vào wallBuilder riêng,
    // cửa sổ/cửa 3D bỏ (thay bằng decal), mái dốc/mái hiên giữ 3D.
    // Chỉ nhà <= 15m.
    const wall2dOn = DSHOUSE_ENABLED && h <= DSHOUSE_MAX_H;
    const { wall, roof } = buildingColors3D(b, bIdx);

    // Compute winding for exact outward wall normals
    let signedArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      signedArea += x1 * z2 - x2 * z1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;

    // Extrude walls with subtle vertical AO (darker near ground, crisp white near roof)
    const ao = 0.88;
    const hasParapet = parapetSet.has(bIdx);
    const parapetCol: [number, number, number] = [wall[0] * 0.72, wall[1] * 0.72, wall[2] * 0.72];
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = (wSign * dz) / len;
      const nz = (-wSign * dx) / len;
      // CCW outward winding: (x2->x1) x (+Y) = (+dz, 0, -dx) matches outward normal for wSign > 0
      // Tường 2D: mặt tường (+ parapet, cùng là tường) vào wallBuilder
      // của biến thể tile nhà này (đợt 31: 3 tile xen kẽ theo hash);
      // nhà thường vào bldBuilder như cũ.
      const wb = wall2dOn ? wallBuilders[wallVariant] : bldBuilder;
      if (wSign > 0) {
        wb.pushQuad(
          x2, 0, z2, x1, 0, z1, x1, h, z1, x2, h, z2,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
        if (hasParapet) {
          wb.pushQuad(
            x2, h, z2, x1, h, z1, x1, h + CITY_PARAPET_H, z1, x2, h + CITY_PARAPET_H, z2,
            nx, 0, nz,
            parapetCol[0], parapetCol[1], parapetCol[2],
          );
        }
      } else {
        wb.pushQuad(
          x1, 0, z1, x2, 0, z2, x2, h, z2, x1, h, z1,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
        if (hasParapet) {
          wb.pushQuad(
            x1, h, z1, x2, h, z2, x2, h + CITY_PARAPET_H, z2, x1, h + CITY_PARAPET_H, z1,
            nx, 0, nz,
            parapetCol[0], parapetCol[1], parapetCol[2],
          );
        }
      }
    }

    // Windows (frame + dark glass) + static door recess, baked into the
    // building mesh so the interior cutaway hides them with the walls.
    // The recess is a dark opening the hinged door panel covers when
    // closed — from afar it reads as a visible front door.
    while (winPtr < details.windows.length && details.windows[winPtr].bIdx < bIdx) winPtr++;
    let wCount = 0;
    while (winPtr < details.windows.length && details.windows[winPtr].bIdx === bIdx) {
      const win = details.windows[winPtr++];
      const gv = 0.9 + hash01(bIdx * 101 + wCount++) * 0.2;
      // PROTOTYPE ?dshouse=1 — tường 2D: cửa sổ 3D bỏ, thay bằng decal
      // cửa sổ chớp dán sát tường (đúng vị trí/kích thước cửa thật).
      if (wall2dOn) {
        const sz = dsWinDecalSize(win.h);
        decalSpots.push({
          bIdx, kind: 'win', x: win.x, y: win.y, z: win.z,
          ux: win.ux, uz: win.uz, nx: win.nx, nz: win.nz,
          w: sz.w, h: sz.h, off: DSHOUSE_DECAL_OFF,
        });
      } else {
        // Frame quad only on the ground floor — upper rows read fine as
        // glass alone and this saves ~40% of window triangles.
        if (win.floor === 0) {
          pushWallQuad(bldBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w + CITY_WIN_FRAME, win.h + CITY_WIN_FRAME, 0.02, [0.32, 0.27, 0.22]);
        }
        pushWallQuad(bldBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w, win.h, 0.045, [0.16 * gv, 0.22 * gv, 0.28 * gv]);
      }
    }
    while (doorPtr < details.doors.length && details.doors[doorPtr].bIdx < bIdx) doorPtr++;
    if (doorPtr < details.doors.length && details.doors[doorPtr].bIdx === bIdx) {
      const dq = details.doors[doorPtr++];
      // PROTOTYPE ?dshouse=1 — tường 2D: hốc cửa 3D bỏ, thay bằng decal
      // cửa gỗ dán sát tường (0,16m để che panel cửa đóng nhô 0,15m).
      if (wall2dOn) {
        const sz = dsDoorDecalSize(dq.h);
        decalSpots.push({
          bIdx, kind: 'door', x: dq.x, y: dq.y, z: dq.z,
          ux: dq.ux, uz: dq.uz, nx: dq.nx, nz: dq.nz,
          w: sz.w, h: sz.h, off: DSHOUSE_DOOR_DECAL_OFF,
        });
      } else {
        pushWallQuad(bldBuilder, dq.x, dq.y, dq.z, dq.ux, dq.uz, dq.nx, dq.nz, wSign, dq.w, dq.h, 0.02, [0.20, 0.14, 0.09]);
      }
    }
    // B1 — balcony (slab + front + railing), awning (sloped sheet +
    // valance) and shop sign — all baked into the building mesh so
    // the interior cutaway hides them with the walls.
    while (balPtr < details.balconies.length && details.balconies[balPtr].bIdx < bIdx) balPtr++;
    if (balPtr < details.balconies.length && details.balconies[balPtr].bIdx === bIdx) {
      const bc = details.balconies[balPtr++];
      // PROTOTYPE ?dshouse=1 — tường 2D: sàn ban công 3D giữ nguyên,
      // lan can thay bằng decal cuộn sắt ở mép ngoài sàn.
      const hw = bc.w / 2, hd = bc.depth / 2;
      const ocx = bc.x + bc.nx * hd, ocz = bc.z + bc.nz * hd;
      const slabCol: [number, number, number] = [wall[0] * 0.9, wall[1] * 0.9, wall[2] * 0.9];
      // Slab top (horizontal, y = bc.y).
      pushQuadOriented(bldBuilder,
        ocx - bc.ux * hw - bc.nx * hd, bc.y, ocz - bc.uz * hw - bc.nz * hd,
        ocx + bc.ux * hw - bc.nx * hd, bc.y, ocz + bc.uz * hw - bc.nz * hd,
        ocx + bc.ux * hw + bc.nx * hd, bc.y, ocz + bc.uz * hw + bc.nz * hd,
        ocx - bc.ux * hw + bc.nx * hd, bc.y, ocz - bc.uz * hw + bc.nz * hd,
        0, 1, 0, slabCol);
      // Slab front face on the outer edge.
      pushWallQuad(bldBuilder, bc.x + bc.nx * bc.depth, bc.y - 0.06, bc.z + bc.nz * bc.depth, bc.ux, bc.uz, bc.nx, bc.nz, wSign, bc.w, 0.12, 0, slabCol);
      if (wall2dOn) {
        // Lan can 2D: decal cuộn sắt dán đứng ở mép ngoài sàn.
        const sz = dsRailingDecalSize(bc.w);
        decalSpots.push({
          bIdx, kind: 'railing',
          x: bc.x + bc.nx * bc.depth, y: bc.y + 0.45, z: bc.z + bc.nz * bc.depth,
          ux: bc.ux, uz: bc.uz, nx: bc.nx, nz: bc.nz,
          w: sz.w, h: sz.h, off: 0.02,
        });
      } else {
        // Railing (dark metal) on the outer edge.
        pushWallQuad(bldBuilder, bc.x + bc.nx * bc.depth, bc.y + 0.45, bc.z + bc.nz * bc.depth, bc.ux, bc.uz, bc.nx, bc.nz, wSign, bc.w, 0.9, 0, [0.22, 0.24, 0.27]);
        // Railing side faces.
        const railCol: [number, number, number] = [0.22, 0.24, 0.27];
        pushQuadOriented(bldBuilder,
          bc.x - bc.ux * hw, bc.y, bc.z - bc.uz * hw,
          bc.x - bc.ux * hw + bc.nx * bc.depth, bc.y, bc.z - bc.uz * hw + bc.nz * bc.depth,
          bc.x - bc.ux * hw + bc.nx * bc.depth, bc.y + 0.9, bc.z - bc.uz * hw + bc.nz * bc.depth,
          bc.x - bc.ux * hw, bc.y + 0.9, bc.z - bc.uz * hw,
          -bc.ux, 0, -bc.uz, railCol);
        pushQuadOriented(bldBuilder,
          bc.x + bc.ux * hw + bc.nx * bc.depth, bc.y, bc.z + bc.uz * hw + bc.nz * bc.depth,
          bc.x + bc.ux * hw, bc.y, bc.z + bc.uz * hw,
          bc.x + bc.ux * hw, bc.y + 0.9, bc.z + bc.uz * hw,
          bc.x + bc.ux * hw + bc.nx * bc.depth, bc.y + 0.9, bc.z + bc.uz * hw + bc.nz * bc.depth,
          bc.ux, 0, bc.uz, railCol);
      }
    }
    while (awnPtr < details.awnings.length && details.awnings[awnPtr].bIdx < bIdx) awnPtr++;
    if (awnPtr < details.awnings.length && details.awnings[awnPtr].bIdx === bIdx) {
      const aw = details.awnings[awnPtr++];
      // Hướng mới: mái hiên 3D giữ nguyên (không có sprite 2D thay thế).
      // (Khối { } dưới đây là phần thân của gate facade cũ đã gỡ.)
      {
      const hw = aw.w / 2, d = 0.9;
      const yIn = aw.y + 0.22, yOut = aw.y - 0.12;
      const nLen = Math.hypot(aw.nx * 0.35, 1, aw.nz * 0.35);
      const snx = (aw.nx * 0.35) / nLen, sny = 1 / nLen, snz = (aw.nz * 0.35) / nLen;
      // Đợt 21 shopsigns — mái hiên SỌC: tấm nghiêng chia AWNING_STRIPES
      // dải dọc tường, xen kẽ màu / trắng ngà (kiểu mái hiên vải Hà Nội).
      // Diềm trước giữ 1 màu tối (dải 0.18m, sọc không đọc được ở zoom
      // chơi mà tốn thêm tris — trần tris Hoàng Cầu chỉ còn ~28k).
      for (let s = 0; s < AWNING_STRIPES; s++) {
        const t0 = s / AWNING_STRIPES, t1 = (s + 1) / AWNING_STRIPES;
        const inAt = (t: number): [number, number, number] => [
          aw.x + aw.ux * (-hw + t * aw.w), yIn, aw.z + aw.uz * (-hw + t * aw.w),
        ];
        const outAt = (t: number): [number, number, number] => [
          aw.x + aw.ux * (-hw + t * aw.w) + aw.nx * d, yOut,
          aw.z + aw.uz * (-hw + t * aw.w) + aw.nz * d,
        ];
        const stripeCol: [number, number, number] = s % 2 === 0
          ? aw.color : [0.96, 0.94, 0.89];
        const [ia0, ia1, ia2] = inAt(t0);
        const [ib0, ib1, ib2] = inAt(t1);
        const [oc0, oc1, oc2] = outAt(t1);
        const [od0, od1, od2] = outAt(t0);
        pushQuadOriented(bldBuilder,
          ia0, ia1, ia2, ib0, ib1, ib2, oc0, oc1, oc2, od0, od1, od2,
          snx, sny, snz, stripeCol);
      }
      // Front valance (darker shade of the awning colour).
      pushWallQuad(bldBuilder, aw.x + aw.nx * d, yOut - 0.09, aw.z + aw.nz * d, aw.ux, aw.uz, aw.nx, aw.nz, wSign, aw.w, 0.18, 0, [aw.color[0] * 0.7, aw.color[1] * 0.7, aw.color[2] * 0.7]);
      }
    }
    while (bandPtr < details.bands.length && details.bands[bandPtr].bIdx < bIdx) bandPtr++;
    if (bandPtr < details.bands.length && details.bands[bandPtr].bIdx === bIdx) {
      const bd = details.bands[bandPtr++];
      // PROTOTYPE ?dshouse=1 — tường 2D: không cần dải tầng trệt
      // (texture vữa phủ cả chân tường, decal cửa/biển ở đúng chỗ).
      if (!wall2dOn) {
        // Đợt 26 bandall — dải tầng trệt cho MỌI nhà (trước đây chỉ
        // nhà có biển): nền tối sau cửa (offset 0.01: trước tường 0,
        // sau khung cửa/biển 0.02). Rộng = w + 1m (0,5m mỗi bên),
        // tối thiểu 3m, không vượt cạnh tường mặt tiền;
        // 1 quad = 2 tris / nhà, vào mesh nhà.
        const bandW = Math.min(bd.edgeLen, Math.max(bd.w + 1.0, 3.0));
        const bandCol: [number, number, number] = [wall[0] * CITY_BAND_DIM, wall[1] * CITY_BAND_DIM, wall[2] * CITY_BAND_DIM];
        pushWallQuad(bldBuilder, bd.x, CITY_BAND_H / 2, bd.z, bd.ux, bd.uz, bd.nx, bd.nz, wSign, bandW, CITY_BAND_H, CITY_BAND_OFF, bandCol);
      }
    }
    while (signPtr < details.signs.length && details.signs[signPtr].bIdx < bIdx) signPtr++;
    if (signPtr < details.signs.length && details.signs[signPtr].bIdx === bIdx) {
      const sg = details.signs[signPtr++];
      // PROTOTYPE ?dshouse=1 — tường 2D: biển 3D bỏ, thay bằng decal
      // biển gỗ (vừa khít khung biển cũ, để trống để đắp chữ sau).
      if (wall2dOn) {
        const sz = dsSignDecalSize(sg.w, sg.h);
        decalSpots.push({
          bIdx, kind: 'sign', x: sg.x, y: sg.y, z: sg.z,
          ux: sg.ux, uz: sg.uz, nx: sg.nx, nz: sg.nz,
          w: sz.w, h: sz.h, off: DSHOUSE_DECAL_OFF,
        });
      } else {
        pushWallQuad(bldBuilder, sg.x, sg.y, sg.z, sg.ux, sg.uz, sg.nx, sg.nz, wSign, sg.w + 0.14, sg.h + 0.14, 0.02, [0.16, 0.14, 0.12]);
        pushWallQuad(bldBuilder, sg.x, sg.y, sg.z, sg.ux, sg.uz, sg.nx, sg.nz, wSign, sg.w, sg.h, 0.05, sg.color);
      }
    }
    // Night-lit window glow (separate mesh — its material opacity follows
    // the day/night cycle; same cutaway ranges as the building mesh).
    const litStart = litBuilder.pos.length / 3;
    while (litPtr < details.litWindows.length && details.litWindows[litPtr].bIdx < bIdx) litPtr++;
    let lCount = 0;
    while (litPtr < details.litWindows.length && details.litWindows[litPtr].bIdx === bIdx) {
      const win = details.litWindows[litPtr++];
      const warm = LIT_COLORS[Math.floor(hash01(bIdx * 57 + lCount++) * LIT_COLORS.length)];
      // Hướng mới: quầng sáng giữ nguyên mọi cửa (decal cửa sổ tối,
      // quầng sáng đêm phủ lên trên như với kính 3D cũ).
      {
      // Quầng sáng mờ quanh ô cửa (rộng hơn ô sáng 0.75m, màu mờ
      // LIT_HALO_DIM, nằm sau ô sáng 0.01m) để cửa sổ đọc được từ
      // xa ở zoom chơi — ánh sáng tràn ra tường, không chỉ là ô
      // vuông nhỏ. Vẫn trong cùng lit mesh (12 đỉnh/cửa).
      pushWallQuad(litBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w + 0.75, win.h + 0.75, 0.06, [warm[0] * LIT_HALO_DIM, warm[1] * LIT_HALO_DIM, warm[2] * LIT_HALO_DIM]);
      pushWallQuad(litBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w + 0.14, win.h + 0.14, 0.07, warm);
      }
    }
    const litEnd = litBuilder.pos.length / 3;
    if (litEnd > litStart) litRanges.set(bIdx, { start: litStart, count: litEnd - litStart });

    // Triangulate roof (handles concave / L-shaped / U-shaped complexes perfectly)
    // — or a B1 gable roof on rectangular low houses.
    // Hướng mới: mái dốc 3D giữ nguyên (texture tường không vẽ mái).
    if (slopedSet.has(bIdx)) {
      const c = polyCentroid(ring);
      const e0x = ring[1][0] - ring[0][0], e0z = ring[1][1] - ring[0][1];
      const e1x = ring[2][0] - ring[1][0], e1z = ring[2][1] - ring[1][1];
      const l0 = Math.hypot(e0x, e0z), l1 = Math.hypot(e1x, e1z);
      let ux: number, uz: number;
      if (l0 >= l1) { ux = e0x / (l0 || 1); uz = e0z / (l0 || 1); }
      else { ux = e1x / (l1 || 1); uz = e1z / (l1 || 1); }
      const vx = -uz, vz = ux;
      let hu = 0, hv = 0;
      for (const [px, pz] of ring) {
        const du = (px - c.x) * ux + (pz - c.y) * uz;
        const dv = (px - c.x) * vx + (pz - c.y) * vz;
        hu = Math.max(hu, Math.abs(du));
        hv = Math.max(hv, Math.abs(dv));
      }
      const ridgeY = h + CITY_SLOPE_RISE;
      const P = (du: number, dv: number, y: number): [number, number, number] => [c.x + ux * du + vx * dv, y, c.y + uz * du + vz * dv];
      const slopeLen = Math.hypot(CITY_SLOPE_RISE, hv) || 1;
      const sUp = CITY_SLOPE_RISE / slopeLen, sOut = hv / slopeLen;
      // Two slopes (+v / -v sides), ridge along the longer axis.
      const pA = P(-hu, hv, h), pB = P(hu, hv, h), pC = P(hu, 0, ridgeY), pD = P(-hu, 0, ridgeY);
      pushQuadOriented(bldBuilder, pA[0], pA[1], pA[2], pB[0], pB[1], pB[2], pC[0], pC[1], pC[2], pD[0], pD[1], pD[2], vx * sUp, sOut, vz * sUp, roof);
      const qA = P(hu, -hv, h), qB = P(-hu, -hv, h), qC = P(-hu, 0, ridgeY), qD = P(hu, 0, ridgeY);
      pushQuadOriented(bldBuilder, qA[0], qA[1], qA[2], qB[0], qB[1], qB[2], qC[0], qC[1], qC[2], qD[0], qD[1], qD[2], -vx * sUp, sOut, -vz * sUp, roof);
      // Gable-end triangles (wall colour) at both ridge ends.
      const g1a = P(hu, -hv, h), g1b = P(hu, hv, h), g1c = P(hu, 0, ridgeY);
      pushTriOriented(bldBuilder, g1a[0], g1a[1], g1a[2], g1b[0], g1b[1], g1b[2], g1c[0], g1c[1], g1c[2], ux, 0, uz, wall);
      const g2a = P(-hu, hv, h), g2b = P(-hu, -hv, h), g2c = P(-hu, 0, ridgeY);
      pushTriOriented(bldBuilder, g2a[0], g2a[1], g2a[2], g2b[0], g2b[1], g2b[2], g2c[0], g2c[1], g2c[2], -ux, 0, -uz, wall);
    } else {
      const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      for (const [i0, i1, i2] of tris) {
        const p0 = ring[i0], p1 = ring[i1], p2 = ring[i2];
        // Ensure upward-facing winding (+Y)
        const ux = p1[0] - p0[0], uz = p1[1] - p0[1];
        const vx = p2[0] - p0[0], vz = p2[1] - p0[1];
        const crossY = uz * vx - ux * vz;
        if (crossY >= 0) {
          bldBuilder.pushTri(p0[0], h, p0[1], p1[0], h, p1[1], p2[0], h, p2[1], 0, 1, 0, roof[0], roof[1], roof[2]);
        } else {
          bldBuilder.pushTri(p0[0], h, p0[1], p2[0], h, p2[1], p1[0], h, p1[1], 0, 1, 0, roof[0], roof[1], roof[2]);
        }
      }
    }

    // B1 — roof boxes (tum cầu thang / bồn nước inox / HVAC).
    while (boxPtr < details.roofBoxes.length && details.roofBoxes[boxPtr].bIdx < bIdx) boxPtr++;
    while (boxPtr < details.roofBoxes.length && details.roofBoxes[boxPtr].bIdx === bIdx) {
      const rb = details.roofBoxes[boxPtr++];
      pushBox(bldBuilder, rb.x, rb.y, rb.z, rb.w, rb.d, rb.h, rb.color);
    }

    // Record vertex slice for instant O(1) 3D interior cutaway
    const endVert = bldBuilder.pos.length / 3;
    bldRanges.set(bIdx, { start: startVert, count: endVert - startVert });

    // PROTOTYPE ?dshouse=1 — lát cắt tường 2D cho cutaway (như bldRanges),
    // ghi vào ranges của đúng biến thể tile nhà này.
    if (wall2dOn) {
      const wallEndVert = wallBuilders[wallVariant].pos.length / 3;
      if (wallEndVert > wallStartVert) {
        wallRanges[wallVariant].set(bIdx, { start: wallStartVert, count: wallEndVert - wallStartVert });
      }
    }

    // Collect named landmark labels (PeakView Tower, Geleximco, CT2/CT3, Ga Thái Hà, Bệnh viện...)
    if (b.name && !seenNames.has(b.name)) {
      const bb = polyBBox(ring);
      const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
      if (span >= 14 || h >= 12 || b.cat !== 'house') {
        seenNames.add(b.name);
        const c = polyCentroid(ring);
        landmarks.push({ name: b.name, x: c.x, y: h + 3.0, z: c.y, priority: h + span * 0.4 });
      }
    }
  }

  // loop12-lights — đèn đường phát sáng ban đêm: đĩa vũng phẳng +
  // quầng đầu đèn, gộp vào litBuilder (mesh cửa sổ sáng đêm — 0
  // draw call mới, opacity theo đêm/ngày qua setNightFactor như cửa
  // sổ, ban ngày tắt hẳn). KHÔNG dùng PointLight cho từng cột
  // (80 cột/quận = chết perf) — chỉ mesh batch + material emissive
  // (MeshBasicMaterial không chịu ảnh hưởng ánh sáng).
  // Đợt 24 streetpolish: NÓN SÁNG ĐÃ BỎ — chỉ còn đĩa + quầng
  // (xem comment ở LAMP_HEAD_GLOW). Đĩa là thứ duy nhất đọc ra
  // "vũng sáng"; nón 3D từ camera chéo chỉ đọc ra vật thể đặc.
  for (const p of street.props) {
    if (p.kind !== 'lamp') continue;
    const hx = p.x + p.ux * 1.3, hz = p.z + p.uz * 1.3; // đầu đèn vươn ra phía đường
    // Vệt sáng mặt đường: quạt 8 cạnh dưới đầu đèn, tâm ấm sáng -> vành mờ.
    // Đợt 22 lampcone: r=3.2m (đã thử 4.5m, đĩa đọc thành UFO bát giác
    // khổng lồ — ảnh lần 3). Tâm 0.85 + rìa 0.0 để additive fade mềm
    // vào đêm, không biên cứng. Vẫn 8 tris/quạt.
    for (let s = 0; s < 8; s++) {
      const a0 = (s / 8) * Math.PI * 2;
      const a1 = ((s + 1) / 8) * Math.PI * 2;
      litBuilder.pushTri(
        hx, LAMP_POOL_Y, hz,
        hx + Math.cos(a1) * LAMP_POOL_RADIUS, LAMP_POOL_Y, hz + Math.sin(a1) * LAMP_POOL_RADIUS,
        hx + Math.cos(a0) * LAMP_POOL_RADIUS, LAMP_POOL_Y, hz + Math.sin(a0) * LAMP_POOL_RADIUS,
        0, 1, 0,
        LAMP_POOL_CENTER[0], LAMP_POOL_CENTER[1], LAMP_POOL_CENTER[2],
        LAMP_POOL_CENTER[0], LAMP_POOL_CENTER[1], LAMP_POOL_CENTER[2],
        LAMP_POOL_EDGE[0], LAMP_POOL_EDGE[1], LAMP_POOL_EDGE[2],
        LAMP_POOL_EDGE[0], LAMP_POOL_EDGE[1], LAMP_POOL_EDGE[2],
      );
    }
    // Quầng sáng ở đầu đèn: quad ngang 0.7×0.7m, giữ sáng như bóng đèn.
    litBuilder.pushQuad(
      hx - 0.35, LAMP_GLOW_HEAD_Y - 0.05, hz - 0.35,
      hx + 0.35, LAMP_GLOW_HEAD_Y - 0.05, hz - 0.35,
      hx + 0.35, LAMP_GLOW_HEAD_Y - 0.05, hz + 0.35,
      hx - 0.35, LAMP_GLOW_HEAD_Y - 0.05, hz + 0.35,
      0, 1, 0,
      LAMP_HEAD_GLOW[0], LAMP_HEAD_GLOW[1], LAMP_HEAD_GLOW[2],
    );
  }

  const bldGeo = bldBuilder.toGeometry();
  const bldPosAttr = bldGeo.getAttribute('position') as THREE.BufferAttribute;
  const origPosArr = new Float32Array(bldPosAttr.array as Float32Array);
  const litGeo = litBuilder.toGeometry();
  const litPosAttr = litGeo.getAttribute('position') as THREE.BufferAttribute;
  const origLitArr = new Float32Array(litPosAttr.array as Float32Array);
  // PROTOTYPE ?dshouse=1 — geometry tường 2D (1 bộ/biến thể tile, xem
  // trên). Orig giữ lại để cutaway restore; mesh chỉ tạo khi có tường.
  const wallGeos = wallBuilders.map((b) => b.toGeometry());
  const wallPosAttrs = wallGeos.map(
    (g) => g.getAttribute('position') as THREE.BufferAttribute,
  );
  const origWallArrs = wallPosAttrs.map(
    (a) => new Float32Array(a.array as Float32Array),
  );
  let activeCutaway: number | null = null;

  const collapseRange = (
    arr: Float32Array, orig: Float32Array,
    ranges: Map<number, { start: number; count: number }>,
    idx: number | null, restore: boolean,
  ): void => {
    if (idx === null) return;
    const r = ranges.get(idx);
    if (!r) return;
    const s = r.start * 3;
    const e = (r.start + r.count) * 3;
    if (restore) {
      for (let i = s; i < e; i++) arr[i] = orig[i];
    } else {
      for (let i = s; i < e; i += 3) arr[i + 1] = -2.0;
    }
  };

  const setCutawayBuilding = (bIdx: number | null): void => {
    if (bIdx === activeCutaway) return;
    const arr = bldPosAttr.array as Float32Array;
    const litArr = litPosAttr.array as Float32Array;
    if (activeCutaway !== null) {
      collapseRange(arr, origPosArr, bldRanges, activeCutaway, true);
      collapseRange(litArr, origLitArr, litRanges, activeCutaway, true);
      for (let v = 0; v < wallBuilders.length; v++) {
        collapseRange(wallPosAttrs[v].array as Float32Array, origWallArrs[v], wallRanges[v], activeCutaway, true);
      }
      // PROTOTYPE ?dshouse=1 — decal là mesh riêng (không nằm trong
      // bldRanges) nên phải ẩn/hiện tay: scale instance về 0 khi vào
      // nhà (không thì decal lơ lửng chắn tầm nhìn trong nhà),
      // restore matrix gốc khi ra.
      const prev = decalIndex.get(activeCutaway);
      if (prev) {
        for (const e of prev) {
          e.mesh.setMatrixAt(e.index, e.matrix);
          e.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
    activeCutaway = bIdx;
    if (activeCutaway !== null) {
      // Collapse exterior vertices slightly below ground so interior cutaway is 100% unobstructed
      collapseRange(arr, origPosArr, bldRanges, activeCutaway, false);
      collapseRange(litArr, origLitArr, litRanges, activeCutaway, false);
      for (let v = 0; v < wallBuilders.length; v++) {
        collapseRange(wallPosAttrs[v].array as Float32Array, origWallArrs[v], wallRanges[v], activeCutaway, false);
      }
      const cur = decalIndex.get(activeCutaway);
      if (cur) {
        for (const e of cur) {
          e.mesh.setMatrixAt(e.index, decalHiddenMatrix);
          e.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
    bldPosAttr.needsUpdate = true;
    litPosAttr.needsUpdate = true;
    for (const a of wallPosAttrs) a.needsUpdate = true;
  };

  const stuccoTex = makeStuccoTexture();
  const bldMesh = new THREE.Mesh(
    bldGeo,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      // B1 stucco/bê-tông: procedural canvas texture (null in node —
      // document guard inside makeStuccoTexture).
      ...(stuccoTex ? { map: stuccoTex } : {}),
    }),
  );
  bldMesh.castShadow = true;
  bldMesh.receiveShadow = true;
  // Đặt tên để check/autotest tìm đúng mesh này — heuristic "mesh
  // Lambert lớn nhất" vỡ khi DS bật (tường nhà ≤15m rời khỏi bldGeo
  // sang 3 wall mesh, xem autotestCity; như lit-windows đợt 21).
  bldMesh.name = 'building-mesh';
  group.add(bldMesh);
  totalTris += bldBuilder.pos.length / 9;

  // PROTOTYPE ?dshouse=1 — mesh tường 2D (1 mesh/biến thể tile, xem
  // wallBuilders trên): cùng vertexColors (tông tường + AO) nhân với
  // texture vữa, Lambert ăn sáng như tường 3D. Chỉ tạo mesh khi
  // biến thể đó có tường (cờ tắt → builder rỗng, 0 draw call thêm).
  // +3 draw call khi bật (1/biến thể) thay vì +1 như đợt 30.
  for (let v = 0; v < DS_WALL_TILE_FILES.length; v++) {
    if (wallBuilders[v].pos.length > 0) {
      const wallTex = loadDshouseWallTexture(v);
      const wallMesh = new THREE.Mesh(
        wallGeos[v],
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          ...(wallTex ? { map: wallTex } : {}),
        }),
      );
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      group.add(wallMesh);
      totalTris += wallBuilders[v].pos.length / 9;
    }
  }

  // Night-lit windows: unlit warm quads, opacity driven by the day/night
  // cycle (hidden in daylight). Shares the building cutaway ranges.
  const litMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    // Đợt 22 lampcone: additive + không ghi depth — đĩa vũng/cửa sổ
    // là ÁNH SÁNG cộng lên nền đêm, không phải vật thể đặc. Trước
    // đây blending thường + opacity 0.95 làm nón kem gần như đục
    // hoàn toàn, đọc thành kim tự tháp trắng đặc giữa đường.
    // (Đợt 24 streetpolish: nón đã bỏ hẳn, chỉ còn đĩa + quầng.)
    // Additive cũng làm cửa sổ sáng vẫn đọc tốt trên tường tối
    // (ban ngày opacity = 0 nên không ảnh hưởng gì).
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    // loop12-lights: vệt sáng mặt đường (y=0.17) nằm sát vạch tim
    // đường (tới 0.165) — polygonOffset giữ thứ tự vẽ, không z-fight.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const litMesh = new THREE.Mesh(litGeo, litMat);
  // Đặt tên để check/autotest tìm đúng mesh này — biển hiệu cửa hàng
  // 'shop-sign-text' cũng là MeshBasicMaterial transparent, tìm theo
  // chất liệu sẽ nhầm (đợt 21 Hướng 2).
  litMesh.name = 'lit-windows';
  litMesh.visible = false;
  group.add(litMesh);
  totalTris += litBuilder.pos.length / 9;

  const setNightFactor = (f: number): void => {
    const v = Math.max(0, Math.min(1, f));
    litMat.opacity = v * 0.95;
    litMesh.visible = v > 0.02;
    // Đợt 30 dsnight: cùng hệ số đêm, tint sprite cây/nội thất 2D
    // (MeshBasicMaterial) về ~0,335 xám lúc đêm — xem dsnight3d.ts.
    // Tường/decal Lambert đã theo sáng cảnh nên không động vào.
    setDsNightFactor(v);
  };

  // 6) 3D Elevated Metro Viaducts (Cát Linh – Hà Đông!) + Surface Railways
  const railBuilder = new GeomBuilder();
  const pierPositions: [number, number][] = [];
  for (const rw of map.railways ?? []) {
    const elev = Boolean(rw.elevated);
    const yBot = elev ? 5.6 : 0.12;
    const yTop = elev ? 6.6 : 0.22;
    const halfW = elev ? 2.4 : 1.5;
    let distAcc = 0;
    for (let i = 0; i < rw.pts.length - 1; i++) {
      const [ax, az] = rw.pts[i];
      const [bx, bz] = rw.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const nx = -dz / len, nz = dx / len;
      const lx1 = ax + nx * halfW, lz1 = az + nz * halfW;
      const rx1 = ax - nx * halfW, rz1 = az - nz * halfW;
      const lx2 = bx + nx * halfW, lz2 = bz + nz * halfW;
      const rx2 = bx - nx * halfW, rz2 = bz - nz * halfW;

      const cTop = elev ? 0.78 : 0.42;
      const cSide = elev ? 0.64 : 0.34;
      // Deck top
      railBuilder.pushQuad(lx1, yTop, lz1, lx2, yTop, lz2, rx2, yTop, rz2, rx1, yTop, rz1, 0, 1, 0, cTop, cTop + 0.01, cTop + 0.02);
      if (elev) {
        // Viaduct side walls
        railBuilder.pushQuad(lx1, yBot, lz1, lx2, yBot, lz2, lx2, yTop + 0.6, lz2, lx1, yTop + 0.6, lz1, nx, 0, nz, cSide, cSide, cSide + 0.02);
        railBuilder.pushQuad(rx2, yBot, rz2, rx1, yBot, rz1, rx1, yTop + 0.6, rz1, rx2, yTop + 0.6, rz2, -nx, 0, -nz, cSide, cSide, cSide + 0.02);
        // Support piers every 26m
        distAcc += len;
        if (distAcc >= 26) {
          distAcc = 0;
          pierPositions.push([(ax + bx) * 0.5, (az + bz) * 0.5]);
        }
      }
      // Twin dark steel rails on top
      for (const off of [-0.72, 0.72]) {
        addLineQuad(
          railBuilder,
          ax + nx * off, az + nz * off,
          bx + nx * off, bz + nz * off,
          0.12, yTop + 0.06, 0.26, 0.28, 0.32,
        );
      }
    }
  }
  if (railBuilder.pos.length > 0) {
    const railMesh = new THREE.Mesh(
      railBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    group.add(railMesh);
    totalTris += railBuilder.pos.length / 9;
  }
  if (pierPositions.length > 0) {
    const pierGeo = new THREE.BoxGeometry(1.6, 5.8, 1.6);
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a2 });
    const piers = new THREE.InstancedMesh(pierGeo, pierMat, pierPositions.length);
    piers.castShadow = true;
    const dummy = new THREE.Object3D();
    pierPositions.forEach(([px, pz], i) => {
      dummy.position.set(px, 2.9, pz);
      dummy.updateMatrix();
      piers.setMatrixAt(i, dummy.matrix);
    });
    group.add(piers);
  }

  // 7) Instanced 3D Trees: park/grass clusters + deterministic street
  // scatter (planCityDetails — same rules as the 2D scatterTrees, so
  // trees spread along streets instead of hiding only inside parks).
  // 2 draw calls total; canopy colour varies per instance.
  const treeSpots = trees;
  if (DSHOUSE_ENABLED && decalSpots.length > 0) {
    // DS (mặc định bật, ?dshouse=0 tắt) — decal chi tiết tường 2D kiểu
    // Don't Starve (cửa sổ/cửa/lan can/biển, dshouse3d.ts).
    // +4 draw call tối đa (1/loại sprite). decalIndex để cutaway ẩn/hiện.
    const dec = createDshouseDecals(decalSpots, decalIndex);
    if (dec) group.add(dec);
  }
  if (DSTREE_ENABLED) {
    // DS (mặc định bật, ?dstree=0 tắt) — cây 2D billboard kiểu Don't
    // Starve thay cho cây 3D (dstree3d.ts). Nhánh else dưới giữ cây
    // 3D y cũ cho opt-out.
    const bb = createDstreeBillboards(treeSpots);
    if (bb) group.add(bb);
  } else if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b513c });
    const canopyGeo = new THREE.DodecahedronGeometry(2.1, 0);
    // Đợt 21 nightrain: emissive xanh lá rất nhạt để tán cây ban đêm
    // không thành blob đen đặc (đêm: nắng 0.55 + hemi 0.46 làm tán
    // Lambert gần như đen). Ban ngày thêm ~5% sáng, không đáng kể.
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x0e1c0b });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
    canopies.castShadow = true;
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    treeSpots.forEach((t, i) => {
      const sc = t.scale;
      dummy.position.set(t.x, 1.3 * sc, t.z);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 3.6 * sc, t.z);
      dummy.scale.set(sc, sc * 0.85, sc);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      canopies.setColorAt(i, tmpColor.setHex(t.color));
    });
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    group.add(trunks, canopies);
  }

  // B2 — 7b) Lan can hồ + đồ đường phố, gộp CHUNG 1 mesh batched
  // (Lambert vertexColors, DoubleSide) = +1 draw call duy nhất của B2
  // (tổng vẫn <= trần 21). Chỉ trang trí — không va chạm, không tương tác.
  const streetBuilder = new GeomBuilder();
  // Helper: quad đứng (dọc đoạn ax,az -> bx,bz, từ yBot lên yTop).
  const pushVQuad = (
    ax: number, az: number, bx: number, bz: number,
    yBot: number, yTop: number, r: number, g: number, b: number,
  ): void => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    streetBuilder.pushQuad(ax, yBot, az, bx, yBot, bz, bx, yTop, bz, ax, yTop, az, nx, 0, nz, r, g, b);
  };
  // Helper: quad ngang (hình chữ nhật tâm cx,cz, hướng ux,uz, dài len, rộng wid, ở y).
  const pushHQuad = (
    cx: number, cz: number, ux: number, uz: number,
    len: number, wid: number, y: number, r: number, g: number, b: number,
  ): void => {
    const px = -uz, pz = ux;
    const hx = ux * len / 2, hz = uz * len / 2;
    const wx = px * wid / 2, wz = pz * wid / 2;
    streetBuilder.pushQuad(
      cx - hx - wx, y, cz - hz - wz,
      cx + hx - wx, y, cz + hz - wz,
      cx + hx + wx, y, cz + hz + wz,
      cx - hx + wx, y, cz - hz + wz,
      0, 1, 0, r, g, b,
    );
  };
  // Helper: hộp đứng (w dọc ux,uz; d ngang; từ yBot lên yTop) — 4 mặt + nóc.
  const pushPropBox = (
    cx: number, cz: number, ux: number, uz: number,
    w: number, d: number, yBot: number, yTop: number,
    r: number, g: number, b: number,
  ): void => {
    const px = -uz, pz = ux;
    const hw = w / 2, hd = d / 2;
    const c = (sx: number, sz: number): [number, number] => [
      cx + ux * sx * hw + px * sz * hd,
      cz + uz * sx * hw + pz * sz * hd,
    ];
    const [ax, az] = c(-1, -1); const [bx, bz] = c(1, -1);
    const [ccx, ccz] = c(1, 1); const [dx2, dz2] = c(-1, 1);
    pushVQuad(ax, az, bx, bz, yBot, yTop, r, g, b);
    pushVQuad(bx, bz, ccx, ccz, yBot, yTop, r, g, b);
    pushVQuad(ccx, ccz, dx2, dz2, yBot, yTop, r, g, b);
    pushVQuad(dx2, dz2, ax, az, yBot, yTop, r, g, b);
    pushHQuad(cx, cz, ux, uz, w, d, yTop, Math.min(1, r + 0.06), Math.min(1, g + 0.06), Math.min(1, b + 0.06));
  };
  // Lan can xanh ven hồ: 2 thanh ngang (y1=0.55, y2=1.0, dày 0.07) +
  // 1 cọc đứng giữa đoạn (rộng 0.09, cao 0→1.05).
  for (const rl of street.railings) {
    pushVQuad(rl.x1, rl.z1, rl.x2, rl.z2, rl.y1 - 0.035, rl.y1 + 0.035, 0.18, 0.49, 0.31);
    pushVQuad(rl.x1, rl.z1, rl.x2, rl.z2, rl.y2 - 0.035, rl.y2 + 0.035, 0.18, 0.49, 0.31);
    const mx = (rl.x1 + rl.x2) / 2, mz = (rl.z1 + rl.z2) / 2;
    const dx = rl.x2 - rl.x1, dz = rl.z2 - rl.z1;
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len, pz = dx / len;
    pushVQuad(mx - px * 0.045, mz - pz * 0.045, mx + px * 0.045, mz + pz * 0.045, 0, 1.05, 0.15, 0.42, 0.26);
  }
  for (const p of street.props) {
    if (p.kind === 'lamp') {
      // Cột đèn đường cao 5m: cột + tay vươn 1.3m về phía đường + đầu đèn.
      pushVQuad(p.x - p.uz * 0.09, p.z + p.ux * 0.09, p.x + p.uz * 0.09, p.z - p.ux * 0.09, 0, 5.0, 0.23, 0.27, 0.28);
      const hx = p.x + p.ux * 1.3, hz = p.z + p.uz * 1.3;
      pushVQuad(p.x, p.z, hx, hz, 4.92, 5.04, 0.23, 0.27, 0.28);
      pushVQuad(hx - p.uz * 0.28, hz + p.ux * 0.28, hx + p.uz * 0.28, hz - p.ux * 0.28, 4.82, 5.04, 1.0, 0.91, 0.66);
    } else if (p.kind === 'bench') {
      // Ghế đá: mặt ngồi dài 1.8m (vuông góc hướng nhìn ra hồ) × sâu
      // 0.55m ở y=0.45, lưng tựa cao 0.5m ở mép sau, 2 chân.
      const bx = -p.uz, bz = p.ux; // trục dài ghế
      pushHQuad(p.x, p.z, bx, bz, 1.8, 0.55, 0.45, 0.54, 0.42, 0.27);
      const backX = p.x - p.ux * 0.26, backZ = p.z - p.uz * 0.26;
      pushVQuad(backX - bx * 0.9, backZ - bz * 0.9, backX + bx * 0.9, backZ + bz * 0.9, 0.45, 0.95, 0.48, 0.37, 0.24);
      const lx = p.x - bx * 0.7, lz = p.z - bz * 0.7;
      const rx = p.x + bx * 0.7, rz = p.z + bz * 0.7;
      pushVQuad(lx - p.uz * 0.08, lz + p.ux * 0.08, lx + p.uz * 0.08, lz - p.ux * 0.08, 0, 0.45, 0.42, 0.42, 0.40);
      pushVQuad(rx - p.uz * 0.08, rz + p.ux * 0.08, rx + p.uz * 0.08, rz - p.ux * 0.08, 0, 0.45, 0.42, 0.42, 0.40);
    } else if (p.kind === 'bin') {
      // Thùng rác xanh 0.5×0.9×0.5 + nắp.
      pushPropBox(p.x, p.z, p.ux, p.uz, 0.5, 0.5, 0, 0.9, 0.18, 0.49, 0.20);
      pushHQuad(p.x, p.z, p.ux, p.uz, 0.54, 0.54, 0.92, 0.15, 0.42, 0.17);
    } else if (p.kind === 'cabinet') {
      // Tủ điện xám-xanh 1.2×1.8×0.5.
      pushPropBox(p.x, p.z, p.ux, p.uz, 1.2, 0.5, 0, 1.8, 0.49, 0.54, 0.48);
    } else {
      // Rào chắn đỏ-trắng chắn ngang đầu cụt: thanh ngang y 0.55–0.95,
      // 5 sọc dọc xen kẽ đỏ/trắng, 2 chân chống.
      const px = -p.uz, pz = p.ux;
      const halfW = Math.max(0.9, p.w * 0.5);
      const nStripe = 5;
      for (let s = 0; s < nStripe; s++) {
        const t0 = -halfW + (s / nStripe) * halfW * 2;
        const t1 = -halfW + ((s + 1) / nStripe) * halfW * 2;
        const red = s % 2 === 0;
        pushVQuad(
          p.x + px * t0, p.z + pz * t0, p.x + px * t1, p.z + pz * t1,
          0.55, 0.95, red ? 0.76 : 0.95, red ? 0.23 : 0.95, red ? 0.17 : 0.95,
        );
      }
      pushVQuad(p.x - px * halfW - p.uz * 0.06, p.z - pz * halfW + p.ux * 0.06, p.x - px * halfW + p.uz * 0.06, p.z - pz * halfW - p.ux * 0.06, 0, 0.55, 0.35, 0.35, 0.35);
      pushVQuad(p.x + px * halfW - p.uz * 0.06, p.z + pz * halfW + p.ux * 0.06, p.x + px * halfW + p.uz * 0.06, p.z + pz * halfW - p.ux * 0.06, 0, 0.55, 0.35, 0.35, 0.35);
    }
  }
  // Đợt 15 streetprops — xe đỗ ven đường (chỉ trang trí, không
  // loot/lái): kích thước + bảng màu Y HỆT buildCarMesh (xe lái
  // được, vehicles3d.ts) qua PARKED_CAR_DIMS, vẽ bằng pushPropBox
  // vào mesh batched b2-streetprops có sẵn (+0 draw call).
  // Đợt 42 dscar — cờ bật thì xe đỗ vẽ bằng billboard 4 hướng
  // (dscar3d.ts, main3d refreshDsParkedCars) nên BỎ vòng này khỏi
  // mesh nướng; cờ tắt (?dscar=0) thì giữ hộp 3D cũ. Plan
  // street.parkedCars KHÔNG đổi (loot cốp + autotest vẫn đọc).
  if (!DSCAR_ENABLED) for (const c of street.parkedCars) {
    const [cr, cg, cb] = hexToRgb01(c.color);
    const px = -c.uz, pz = c.ux; // trục ngang xe (vuông góc đầu xe)
    const at = (along: number, across: number): [number, number] => [c.x + c.ux * along + px * across, c.z + c.uz * along + pz * across];
    const D = PARKED_CAR_DIMS;
    pushPropBox(c.x, c.z, c.ux, c.uz, D.bodyL, D.bodyW, D.bodyYBot, D.bodyYTop, cr, cg, cb);
    const [cabX, cabZ] = at(-D.cabinBack, 0);
    pushPropBox(cabX, cabZ, c.ux, c.uz, D.cabinL, D.cabinW, D.cabinYBot, D.cabinYTop, 0.15, 0.20, 0.24);
    pushPropBox(cabX, cabZ, c.ux, c.uz, D.roofL, D.roofW, D.roofYBot, D.roofYTop, cr, cg, cb);
    for (const [a, s] of [[D.wheelAlong, 1], [D.wheelAlong, -1], [-D.wheelAlong, 1], [-D.wheelAlong, -1]] as const) {
      const [wx, wz] = at(a, s * D.wheelAcross);
      pushPropBox(wx, wz, c.ux, c.uz, 0.68, 0.24, D.wheelYBot, D.wheelYTop, 0.10, 0.11, 0.12);
    }
    for (const s of [D.headlightAcross, -D.headlightAcross]) {
      const [hx, hz] = at(D.headlightAlong, s);
      pushPropBox(hx, hz, c.ux, c.uz, 0.08, 0.32, D.headlightYBot, D.headlightYTop, 1.0, 0.96, 0.72);
    }
  }
  // Đợt 16 streetlife — cột + đầu đèn giao thông gộp vào mesh batched
  // b2-streetprops (+0 draw call): cột 0→5m + đầu đèn (hộp tối) ở
  // đỉnh, quay mặt ra đường lớn; 3 bóng đèn là InstancedMesh riêng
  // ở dưới (đổi màu theo phase, +1 call).
  for (const t of street.trafficLights) {
    const hx = t.x + t.ux * 0.15, hz = t.z + t.uz * 0.15;
    pushVQuad(t.x - t.uz * 0.09, t.z + t.ux * 0.09, t.x + t.uz * 0.09, t.z - t.ux * 0.09, 0, TRAFFIC_POLE_H, 0.13, 0.13, 0.13);
    pushPropBox(hx, hz, t.ux, t.uz, 0.5, 0.42, 4.8, 5.85, 0.10, 0.10, 0.11);
  }
  // Đợt 16 streetlife — cột điện: thân 0→7m + xà ngang 2m ở y 6.6
  // (vuông góc hướng dọc đường), gộp vào mesh batched (+0 call).
  // Đợt 21 shopsigns: thân cột mỏng 0.24 -> 0.14m (ảnh 10 kiểm mắt:
  // cột cũ nhìn như phiến gỗ đổ ở cận cảnh).
  for (const p of street.powerPoles) {
    pushPropBox(p.x, p.z, p.ux, p.uz, 0.14, 0.14, 0, POWER_POLE_H, 0.25, 0.22, 0.18);
    pushPropBox(p.x, p.z, -p.uz, p.ux, 2.0, 0.14, 6.55, 6.7, 0.25, 0.22, 0.18);
  }
  // Đợt 21 shopsigns — props mặt phố quanh chân biển cửa hàng, gộp
  // vào mesh batched b2-streetprops (+0 draw call): xe máy xếp hàng
  // dọc vỉa hè, sạp hàng rong, chậu cây 2 bên cửa, thùng rác.
  // Đợt 44 dsparkedbike — cờ bật thì xe máy đỗ vẽ bằng billboard 4
  // hướng (dsmotorbike3d.ts, main3d refreshDsParkedBikes) nên BỎ vòng
  // này khỏi mesh nướng; cờ tắt (?dsmotorbike=0) thì giữ hộp 3D cũ.
  // Plan shopFront.motorbikes KHÔNG đổi (vị trí/số lượng/màu giữ
  // nguyên, như xe con đỗ đợt 42).
  if (!DSMOTORBIKE_ENABLED) for (const bk of shopFront.motorbikes) {
    const [br, bg, bb] = hexToRgb01(bk.color);
    const px = -bk.uz, pz = bk.ux; // trục ngang xe
    // Thân xe dài 1.7m + yên + 2 bánh (quad đứng, DoubleSide nên
    // 1 quad/bánh) + tay lái ngang + đèn pha.
    pushPropBox(bk.x, bk.z, bk.ux, bk.uz, 1.7, 0.32, 0.35, 0.72, br, bg, bb);
    pushHQuad(bk.x - bk.ux * 0.3, bk.z - bk.uz * 0.3, bk.ux, bk.uz, 0.55, 0.28, 0.74, 0.10, 0.10, 0.10);
    for (const a of [0.62, -0.62]) {
      const wx = bk.x + bk.ux * a, wz = bk.z + bk.uz * a;
      pushVQuad(wx - bk.ux * 0.26, wz - bk.uz * 0.26, wx + bk.ux * 0.26, wz + bk.uz * 0.26, 0.05, 0.52, 0.08, 0.08, 0.09);
    }
    const hx = bk.x + bk.ux * 0.85, hz = bk.z + bk.uz * 0.85;
    pushVQuad(hx - px * 0.25, hz - pz * 0.25, hx + px * 0.25, hz + pz * 0.25, 0.82, 0.92, 0.10, 0.10, 0.10);
    // Đèn pha: 1 quad đứng trước đầu xe (đủ đọc từ xa, rẻ hơn hộp).
    pushVQuad(hx + bk.ux * 0.05 - px * 0.1, hz + bk.uz * 0.05 - pz * 0.1, hx + bk.ux * 0.05 + px * 0.1, hz + bk.uz * 0.05 + pz * 0.1, 0.58, 0.72, 1.0, 0.96, 0.72);
  }
  for (const st of shopFront.stalls) {
    const px = -st.uz, pz = st.ux;
    // Bàn gỗ 1.2×0.7 cao 0.75 + 4 cọc bạt + tấm bạt 1.7×1.7 ở y=2.0
    // + 3 hộp hoa quả cam/xanh/đỏ trên bàn.
    pushPropBox(st.x, st.z, st.ux, st.uz, 1.2, 0.7, 0, 0.75, 0.54, 0.40, 0.25);
    for (const [a, s] of [[0.6, 1], [0.6, -1], [-0.6, 1], [-0.6, -1]] as const) {
      const cx = st.x + st.ux * a + px * s * 0.55, cz = st.z + st.uz * a + pz * s * 0.55;
      pushVQuad(cx - px * 0.02, cz - pz * 0.02, cx + px * 0.02, cz + pz * 0.02, 0.75, 2.0, 0.35, 0.35, 0.33);
    }
    pushHQuad(st.x, st.z, st.ux, st.uz, 1.7, 1.7, 2.0, st.canopy[0], st.canopy[1], st.canopy[2]);
    const fruits: [number, [number, number, number]][] = [
      [-0.35, [0.91, 0.57, 0.04]],
      [0, [0.25, 0.60, 0.25]],
      [0.35, [0.85, 0.14, 0.16]],
    ];
    // Hoa quả: 3 ô màu nằm trên mặt bàn (nhìn từ trên xuống vẫn đọc
    // được, rẻ hơn 3 hộp).
    for (const [a, fc] of fruits) {
      pushHQuad(st.x + st.ux * a, st.z + st.uz * a, st.ux, st.uz, 0.22, 0.22, 0.76, fc[0], fc[1], fc[2]);
    }
  }
  for (const pt of shopFront.pots) {
    // Chậu đất nung + tán lá.
    pushPropBox(pt.x, pt.z, 1, 0, 0.42, 0.42, 0, 0.35, 0.62, 0.35, 0.22);
    pushPropBox(pt.x, pt.z, 1, 0, 0.5, 0.5, 0.35, 0.75, 0.30, 0.45, 0.25);
  }
  for (const bn of shopFront.bins) {
    // Thùng rác xanh (y hệt thùng đường phố sẵn có) + nắp.
    pushPropBox(bn.x, bn.z, bn.ux, bn.uz, 0.5, 0.5, 0, 0.9, 0.18, 0.49, 0.20);
    pushHQuad(bn.x, bn.z, bn.ux, bn.uz, 0.54, 0.54, 0.92, 0.15, 0.42, 0.17);
  }
  if (streetBuilder.pos.length > 0) {
    const streetMesh = new THREE.Mesh(
      streetBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    streetMesh.name = 'b2-streetprops';
    streetMesh.castShadow = true;
    streetMesh.receiveShadow = true;
    group.add(streetMesh);
    totalTris += streetBuilder.pos.length / 9;
  }

  // Đợt 16 streetlife — 3 bóng đèn giao thông / cột: 1 InstancedMesh
  // (+1 draw call), đổi màu theo phase qua setTrafficPhase (chỉ chạm
  // instanceColor khi phase đổi). Bóng hơi nhô khỏi mặt trước đầu đèn
  // (đầu đèn sâu 0.5m → mặt trước +0.25m, bóng đặt +0.26m).
  let trafficLampMesh: THREE.InstancedMesh | null = null;
  if (street.trafficLights.length > 0) {
    const lampGeo = new THREE.BoxGeometry(0.26, 0.26, 0.12);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    trafficLampMesh = new THREE.InstancedMesh(lampGeo, lampMat, street.trafficLights.length * 3);
    const dummy = new THREE.Object3D();
    street.trafficLights.forEach((t, li) => {
      const yaw = Math.atan2(t.ux, t.uz);
      const fx = t.x + t.ux * (0.15 + 0.26);
      const fz = t.z + t.uz * (0.15 + 0.26);
      (['red', 'yellow', 'green'] as const).forEach((c, k) => {
        dummy.position.set(fx, TRAFFIC_LAMP_Y[c], fz);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        trafficLampMesh!.setMatrixAt(li * 3 + k, dummy.matrix);
      });
    });
    trafficLampMesh.instanceMatrix.needsUpdate = true;
    trafficLampMesh.name = 'traffic-lamps';
    group.add(trafficLampMesh);
  }
  const setTrafficPhase = (phase: TrafficPhase): void => {
    if (!trafficLampMesh) return;
    const col = new THREE.Color();
    street.trafficLights.forEach((_t, li) => {
      (['red', 'yellow', 'green'] as const).forEach((c, k) => {
        col.setHex(phase === c ? TRAFFIC_LAMP_LIT[c] : TRAFFIC_LAMP_DIM[c]);
        trafficLampMesh!.setColorAt(li * 3 + k, col);
      });
    });
    if (trafficLampMesh.instanceColor) trafficLampMesh.instanceColor.needsUpdate = true;
  };
  setTrafficPhase('green');

  // Đợt 16 streetlife — dây điện nối đỉnh các cột cùng đoạn (+1 draw
  // call): mỗi nhịp 3 đoạn thẳng, võng giữa nhịp 0.5m.
  if (street.powerWires.length > 0) {
    const pos: number[] = [];
    for (const w of street.powerWires) {
      const p = (t: number): [number, number, number] => [
        w.x1 + (w.x2 - w.x1) * t,
        POWER_POLE_H - POWER_WIRE_SAG * 4 * t * (1 - t),
        w.z1 + (w.z2 - w.z1) * t,
      ];
      const ts = [0, 1 / 3, 2 / 3, 1];
      for (let s = 0; s < 3; s++) {
        const a = p(ts[s]);
        const b = p(ts[s + 1]);
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const wireMesh = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x1a1a1a }));
    wireMesh.name = 'power-wires';
    group.add(wireMesh);
  }

  // Sort landmarks by prominence
  landmarks.sort((a, b) => b.priority - a.priority);

  // 8) Biển tên đường Hà Nội (loop8-streetsigns): cột đỏ-trắng ở nút
  // giao 2 đường có tên, biển xanh chữ trắng render bằng canvas
  // texture (1 texture / tên đường). Chỉ trang trí — không va chạm,
  // không tương tác; rebuild lại mỗi lần loadZone từ dữ liệu map.
  const streetSignsBuilt = buildStreetSigns(map);
  group.add(streetSignsBuilt.group);
  // Đợt 21 shopsigns — chữ biển cửa hàng: 1 mesh gộp duy nhất
  // ('shop-sign-text', atlas canvas), add vào group biển tên đường
  // sẵn có nên drawCallsEst +0 (không thêm child cho group thành phố).
  // Đợt 37: nhà tường 2D thì chữ chỉ đặt trên tấm gỗ của decal biển
  // ai-v2 (dsSignTextRect), không đè lên dây treo; nhà cao >15m giữ
  // khung 3D cũ nên chữ vẫn theo khung cũ.
  const shopSignText = buildShopSignTextMesh(details.signs.map((s) => {
    if (!s.dsWall) return s;
    const t = dsSignTextRect(s.w, s.h);
    // Đợt 38 dspolish: chữ trên tấm gỗ DS dùng màu kem ấm
    // (DS_BOARD_TEXT_COLOR) thay vì màu theo nền SIGN_COLORS cũ.
    return { ...s, w: t.w, h: t.h, y: s.y + t.dy, dsBoard: true };
  }));
  streetSignsBuilt.group.add(shopSignText.mesh);

  return {
    group,
    waterUniforms,
    landmarks: landmarks.slice(0, 28),
    lakeCenter,
    stats: {
      buildings: map.buildings.length,
      triangles: Math.round(totalTris),
      drawCallsEst: group.children.length,
    },
    setCutawayBuilding,
    setNightFactor,
    setTrafficPhase,
    streetSigns: streetSignsBuilt.signs,
    disposeStreetSigns: streetSignsBuilt.dispose,
    shopFront: {
      signs: details.signs.length,
      textQuads: shopSignText.quads,
      motorbikes: shopFront.motorbikes.length,
      stalls: shopFront.stalls.length,
      pots: shopFront.pots.length,
      bins: shopFront.bins.length,
      bands: details.bands.length,
    },
    shopFrontProps: shopFront,
    street,
    trees,
    windows: details.windows,
  };
}
