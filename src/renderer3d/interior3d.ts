// 3D Interior Cutaway, Hinged Doors, Barricade Planks & Lootable Furniture for Hanoi 3D.
// Reuses src/interior.ts (computeDoor, generateInterior, isWallBlocked, distToDoorOpening).

import * as THREE from 'three';
import { registerSaveFragment, type SaveCtx } from './save3d';
import type { GameMap, MapBuilding } from '../mapData';
import { distToSegment, pointInPoly } from '../iso';
import {
  DOOR_HALF_W,
  computeDoor,
  generateInterior,
  interiorSeedForFloor,
  UPPER_FLOOR_STAIR_CLEAR,
  type DoorInfo,
  type Interior,
} from '../interior';
import {
  INTERIOR_PROP_SURFACE_Y,
  WINDOW_PLANK_H,
  WINDOW_PLANK_OFFSET,
  WINDOW_PLANK_THICK,
  planInteriorProps,
  planWindowPlanks,
  type InteriorProp,
} from './interiorprops3d';
import { interiorPropKey } from './interiorloot3d';
import {
  createDsFurnSprite,
  dsFurnSpriteSize,
  DS_FURN_SPRITE_KINDS,
  DSHOUSE_ENABLED,
} from './dshouse3d';
import type { CityWindow } from './cityMesh';
import {
  FLOOR_HEIGHT_3D,
  floorY,
  stairwellFor3D,
  type Stairwell,
} from './multifloor3d';

export interface ActiveInterior3D {
  bIdx: number;
  /** Tầng của nội thất đang hiện (0 = trệt) — tầng trên có bố cục
   *  riêng, không còn là bản sao tầng trệt (đợt 16). */
  floor: number;
  interior: Interior;
  group: THREE.Group;
  furnMeshes: Map<number, THREE.Mesh>;
  /** Plan đồ nhỏ của nhà+tầng đang hiện (đợt 23 — host [E] đồ nhỏ
   *  đọc từ đây, không tính lại plan mỗi frame). */
  props: InteriorProp[];
}

/** 1 part gộp vào mesh màu chung: hộp (w×h×d) hoặc trụ (r, h).
 *  `y` là tâm world Y (đã cộng mặt đồ kê / vị trí ván); `tilt`
 *  nghiêng trong mặt phẳng tường (chỉ ván chéo mới dùng). */
interface ColoredPart {
  x: number; y: number; z: number;
  rotY: number; tilt: number;
  w: number; h: number; d: number;
  r?: number;
  color: number;
}

/** Gộp nhiều part (hộp/trụ, mỗi part 1 màu) thành 1 mesh duy nhất
 *  (vertexColors, 1 draw call): đồ nhỏ trong nhà + ván chắn cửa
 *  sổ đều dùng chung helper này. Trả null khi không có part nào. */
export function buildColoredPartsMesh(parts: ColoredPart[]): THREE.Mesh | null {
  if (parts.length === 0) return null;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const m = new THREE.Matrix4();
  const rotY = new THREE.Matrix4();
  const tilt = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  for (const p of parts) {
    const geo = p.r !== undefined
      ? new THREE.CylinderGeometry(p.r, p.r, p.h, 8)
      : new THREE.BoxGeometry(p.w, p.h, p.d);
    rotY.makeRotationY(p.rotY);
    tilt.makeRotationZ(p.tilt);
    tmp.multiplyMatrices(rotY, tilt);
    m.makeTranslation(p.x, p.y, p.z);
    m.multiply(tmp);
    geo.applyMatrix4(m);
    const nonIndexed = geo.toNonIndexed();
    geo.dispose();
    const pos = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
    const nor = nonIndexed.getAttribute('normal') as THREE.BufferAttribute;
    const r = ((p.color >> 16) & 255) / 255;
    const g = ((p.color >> 8) & 255) / 255;
    const b = (p.color & 255) / 255;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(r, g, b);
    }
    nonIndexed.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Đợt 23 — dựng mesh đồ nhỏ của 1 nhà từ plan, TRỪ món đã lấy
 *  (key theo chỉ số trong plan — plan deterministic nên chỉ số ổn
 *  định qua các lần load). Trả null khi không còn đồ nào (nhà đã
 *  lấy hết hoặc plan rỗng). Dùng chung cho lần vào nhà đầu
 *  (setActiveBuilding) và rebuild sau mỗi lần lấy (rebuildPropsMesh)
 *  — cùng 1 đường build, không 2 bản mesh lệch nhau. Mesh trả về đã
 *  đặt tên 'interior-props'. */
export function buildInteriorPropsMesh(
  props: readonly InteriorProp[],
  looted: ReadonlySet<string>,
  keyFor: (propIdx: number) => string,
): THREE.Mesh | null {
  const propParts: ColoredPart[] = [];
  for (let i = 0; i < props.length; i++) {
    if (looted.has(keyFor(i))) continue;
    const prop = props[i];
    const surfaceY = 0.22 + (INTERIOR_PROP_SURFACE_Y[prop.onKind] ?? 0.9);
    for (const part of prop.parts) {
      propParts.push({
        x: part.x,
        y: surfaceY + part.dy,
        z: part.z,
        rotY: -part.rot,
        tilt: 0,
        w: part.w, h: part.h, d: part.d, r: part.r,
        color: part.color,
      });
    }
  }
  const mesh = buildColoredPartsMesh(propParts);
  if (mesh) mesh.name = 'interior-props';
  return mesh;
}

/** Chiều cao đồ nội thất (m) — INTERIOR_PROP_SURFACE_Y trong
 *  interiorprops3d.ts phải khớp đúng 5 giá trị mặt phẳng (đợt 16). */
export const FURN_HEIGHT: Record<string, number> = {
  fridge: 1.85,
  cupboard: 1.5,
  wardrobe: 1.9,
  shelf: 1.65,
  counter: 0.95,
  stove: 0.92,
  sink: 0.92,
  desk: 0.85,
  table: 0.8,
  bed: 0.65,
  tv: 1.15,
};

const FURN_COLOR: Record<string, number> = {
  fridge: 0xdde6ec,
  cupboard: 0x9c7248,
  wardrobe: 0x7c5838,
  shelf: 0x8b623c,
  counter: 0xc2b8a8,
  stove: 0x484c52,
  sink: 0xc8d4da,
  desk: 0x8d633e,
  table: 0x9b7048,
  bed: 0x5c7aa2,
  tv: 0x2c3038,
};

export const FURN_LABEL_VI: Record<string, string> = {
  fridge: 'Tủ lạnh',
  cupboard: 'Tủ bếp',
  wardrobe: 'Tủ quần áo',
  shelf: 'Kệ hàng',
  counter: 'Quầy bếp',
  stove: 'Bếp nấu',
  sink: 'Bồn rửa',
  desk: 'Bàn làm việc',
  table: 'Bàn ăn',
  bed: 'Giường',
  tv: 'Tivi',
};

// PILLAR A4 — geometry/material cầu thang dùng chung cho MỌI
// cầu thang (tạo 1 lần ở module load): dốc dài
// hypot(3.2, 2.2) ≈ 3,88m, chiếu nghỉ 1,4m, lan can. clearStairs
// chỉ remove mesh, không dispose — không rò GPU qua mỗi refresh.
const STAIR_RAMP_LEN = Math.hypot(FLOOR_HEIGHT_3D, 2.2);
const STAIR_RAMP_ANGLE = Math.atan2(FLOOR_HEIGHT_3D, 2.2);
const STAIR_RAMP_GEO = new THREE.BoxGeometry(STAIR_RAMP_LEN, 0.14, 1.3);
const STAIR_LAND_GEO = new THREE.BoxGeometry(1.4, 0.14, 1.4);
const STAIR_RAIL_GEO = new THREE.BoxGeometry(STAIR_RAMP_LEN, 0.9, 0.08);
const STAIR_WOOD_MAT = new THREE.MeshLambertMaterial({ color: 0x8a6a42 });
const STAIR_RAIL_MAT = new THREE.MeshLambertMaterial({ color: 0x6b4e2e });

export class Interior3DManager {
  private doorCache = new Map<number, DoorInfo>();
  /** Cache nội thất theo `${bIdx}:${floor}` — tầng trên có bố cục
   *  riêng (seed riêng), không dùng chung layout tầng trệt. */
  private interiorCache = new Map<string, Interior>();
  private doorGroup = new THREE.Group();
  private active: ActiveInterior3D | null = null;
  /** Map của nội thất đang hiện (để setFloor dựng lại đúng tầng
   *  khi đổi tầng mà không cần caller truyền map). */
  private activeMap: GameMap | null = null;
  /** Cửa sổ tầng trệt đã plan (cityMesh, theo bIdx — mặt phố
   *  trước) để vẽ ván chắn đúng vị trí cửa sổ thật. */
  private cityWindows = new Map<number, CityWindow[]>();
  private lastDoorScanX = Infinity;
  private lastDoorScanZ = Infinity;
  // PILLAR A4 — cầu thang gỗ 3D: 1 nhóm mesh riêng (chỉ nhà GẦN
  // người chơi, cùng nhịp với refreshNearbyDoors — KHÔNG 1 mesh riêng
  // mỗi nhà trong 4.667 nhà có cầu thang). Mỗi cầu thang = 2 mesh
  // chia sẻ geometry/material (dốc + chiếu nghỉ), rẻ hơn nhiều so
  // với 1 mesh riêng mỗi bậc. Vị trí từ stairwellFor3D
  // (computeStairwell 2D, deterministic theo bIdx).
  private stairGroup = new THREE.Group();
  private stairCache = new Map<number, Stairwell | null>();
  private lastStairScanX = Infinity;
  private lastStairScanZ = Infinity;
  private lastStairFloor = -1;

  public openDoors = new Set<number>();
  public barricades = new Map<number, number>(); // bIdx -> planks (1..3)
  /** Đợt 23 — đồ nhỏ đã lấy, key `zone:prop:<bIdx>:<floor>:<idx>`
   *  (interiorPropKey): plan deterministic theo seed nên cùng nhà +
   *  cùng tầng thì cùng chỉ số mọi lần load; key tag zone nên 2
   *  quận không đụng nhau (như lootedContainers). Sống trong
   *  InteriorManager3D như searchedFurn, lưu/load trong save
   *  (field optional `lootedProps`, không bump version). */
  public lootedProps = new Set<string>();
  /** Zone của nhà đang hiện (để build key đồ đã lấy — main3d
   *  truyền qua setActiveBuilding; setFloor dùng lại giá trị đã
   *  lưu vì đổi tầng không đổi quận). */
  private activeZone = '';
  /** Ván chắn cửa sổ (loop7-build): bIdx -> planks (1..2). 3D không
   *  có vị trí cửa sổ riêng — zombie đập kính vốn đã trừu tượng
   *  theo tường nhà (zombieWallTarget) — nên ván cửa sổ key theo
   *  nhà, không theo từng ô cửa sổ; zombie phải đập vỡ từng ván
   *  (30 HP/ván, như ván cửa) rồi mới tới kính (36 HP). Lưu/load
   *  trong save (field optional `windowBarricades`), cùng họ với
   *  `barricades`. Đợt 16: CÓ render mesh riêng — ván gỗ thật che
   *  cửa sổ tầng trệt (planWindowPlanks + setCityWindows), gộp
   *  chung 1 mesh 'window-planks' trong refreshNearbyDoors. */
  public windowBarricades = new Map<number, number>();
  /** Cửa bị zombie đập vỡ (loop1-zombieai): lối đi mở vĩnh viễn, không
   *  đóng/ván lại được; lưu/load trong save (field optional). */
  public brokenDoors = new Set<number>();
  public searchedFurn = new Set<string>(); // `${bIdx}:${fIdx}`

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.doorGroup);
    this.scene.add(this.stairGroup);
  }

  reset(clearProgress = true): void {
    this.doorCache.clear();
    this.interiorCache.clear();
    this.clearActive();
    this.clearDoors();
    this.clearStairs();
    this.stairCache.clear();
    this.activeMap = null;
    this.cityWindows.clear();
    this.lastDoorScanX = Infinity;
    this.lastDoorScanZ = Infinity;
    this.lastStairScanX = Infinity;
    this.lastStairScanZ = Infinity;
    this.lastStairFloor = -1;
    if (clearProgress) {
      this.openDoors.clear();
      this.barricades.clear();
      this.windowBarricades.clear();
      this.brokenDoors.clear();
      this.searchedFurn.clear();
      this.lootedProps.clear();
      this.activeZone = '';
    }
  }

  getActive(): ActiveInterior3D | null {
    return this.active;
  }

  getDoor(map: GameMap, bIdx: number): DoorInfo {
    let d = this.doorCache.get(bIdx);
    if (d) return d;
    const b = map.buildings[bIdx];
    const nearestRoadDist = (x: number, y: number): number => {
      let best = Infinity;
      for (let i = 0; i < map.roads.length; i++) {
        const pts = map.roads[i].pts;
        for (let j = 0; j < pts.length - 1; j++) {
          const dist = distToSegment(x, y, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]);
          if (dist < best) best = dist;
        }
      }
      return best;
    };
    d = computeDoor(b, nearestRoadDist);
    this.doorCache.set(bIdx, d);
    return d;
  }

  getInterior(map: GameMap, bIdx: number, floor = 0): Interior {
    const f = Math.max(0, Math.floor(floor));
    const key = `${bIdx}:${f}`;
    let inter = this.interiorCache.get(key);
    if (!inter) {
      // Đợt 16 — tầng trên: seed riêng theo tầng (interiorSeedForFloor),
      // thưa/trống + tránh cầu thang (generateInterior opts). Tầng
      // trệt seed gốc (bIdx + 1), layout y hệt cũ — loot key/save cũ
      // không đổi.
      const stair = f > 0 ? this.getStairwell(map, bIdx) : null;
      inter = generateInterior(map.buildings[bIdx], interiorSeedForFloor(bIdx, f), this.getDoor(map, bIdx), {
        floor: f,
        stairKeepOut: stair
          ? { x: stair.x, y: stair.y, w: UPPER_FLOOR_STAIR_CLEAR, h: UPPER_FLOOR_STAIR_CLEAR }
          : undefined,
      });
      this.interiorCache.set(key, inter);
    }
    return inter;
  }

  /** Cửa sổ tầng trệt đã plan của quận đang load (gọi 1 lần sau
   *  buildCity3D ở loadZone) — để ván chắn cửa sổ vẽ đúng vị trí
   *  cửa sổ thật. Thay thế toàn bộ danh sách cũ khi đổi quận. */
  setCityWindows(windows: readonly CityWindow[]): void {
    this.cityWindows.clear();
    for (const w of windows) {
      if (w.floor !== 0) continue;
      const list = this.cityWindows.get(w.bIdx);
      if (list) list.push(w);
      else this.cityWindows.set(w.bIdx, [w]);
    }
    for (const list of this.cityWindows.values()) {
      list.sort((a, b) => (a.streetFacing === b.streetFacing ? 0 : a.streetFacing ? -1 : 1));
    }
  }

  /** Mesh ván chắn cửa sổ đang hiện (để autotest/debug đối chiếu) —
   *  null khi không có nhà nào gần bị chắn ván. */
  windowPlankMesh(): THREE.Mesh | null {
    for (const c of this.doorGroup.children) {
      if (c.name === 'window-planks') return c as THREE.Mesh;
    }
    return null;
  }

  /** Enter or exit a building cutaway in 3D. */
  setActiveBuilding(map: GameMap, bIdx: number | null, floor = 0, zone?: string): void {
    const f = Math.max(0, Math.floor(floor));
    if (zone !== undefined) this.activeZone = zone;
    if (this.active?.bIdx === bIdx && this.active.floor === f) return;
    this.clearActive();
    if (bIdx === null) {
      this.activeMap = null;
      return;
    }
    this.activeMap = map;

    const b = map.buildings[bIdx];
    const door = this.getDoor(map, bIdx);
    const interior = this.getInterior(map, bIdx, f);
    const group = new THREE.Group();
    const furnMeshes = new Map<number, THREE.Mesh>();

    // 1) Warm interior floor polygon
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length >= 3) {
      const shape = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, -y)));
      const floorGeo = new THREE.ShapeGeometry(shape);
      floorGeo.rotateX(-Math.PI / 2);
      const floorCol = b.cat === 'hospital' ? 0xdde8e6 : b.cat === 'commercial' ? 0xd2cec4 : 0xc8b294;
      const floorMesh = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ color: floorCol }));
      floorMesh.position.y = 0.22;
      floorMesh.receiveShadow = true;
      group.add(floorMesh);

      // 2) Low cutaway perimeter walls (1.05m tall, split around the front doorway!)
      const wallMat = new THREE.MeshLambertMaterial({ color: 0xe6e2d8 });
      const wallH = 1.05;
      const addWallSeg = (x1: number, z1: number, x2: number, z2: number, h: number, thick = 0.22): void => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 0.15) return;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, thick), wallMat);
        mesh.position.set((x1 + x2) * 0.5, 0.22 + h * 0.5, (z1 + z2) * 0.5);
        mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      };

      const [dex1, dey1, dex2, dey2] = door.edge;
      for (let i = 0; i < ring.length; i++) {
        const [x1, z1] = ring[i];
        const [x2, z2] = ring[(i + 1) % ring.length];
        const isDoorEdge =
          (Math.abs(x1 - dex1) < 0.05 && Math.abs(z1 - dey1) < 0.05 && Math.abs(x2 - dex2) < 0.05 && Math.abs(z2 - dey2) < 0.05) ||
          (Math.abs(x2 - dex1) < 0.05 && Math.abs(z2 - dey1) < 0.05 && Math.abs(x1 - dex2) < 0.05 && Math.abs(z1 - dey2) < 0.05);
        if (isDoorEdge) {
          const ax = door.mid.x - door.ux * DOOR_HALF_W;
          const az = door.mid.y - door.uy * DOOR_HALF_W;
          const bx = door.mid.x + door.ux * DOOR_HALF_W;
          const bz = door.mid.y + door.uy * DOOR_HALF_W;
          // Connect each endpoint to the closer side of the doorway gap
          if (Math.hypot(x1 - ax, z1 - az) < Math.hypot(x1 - bx, z1 - bz)) {
            addWallSeg(x1, z1, ax, az, wallH);
            addWallSeg(bx, bz, x2, z2, wallH);
          } else {
            addWallSeg(x1, z1, bx, bz, wallH);
            addWallSeg(ax, az, x2, z2, wallH);
          }
        } else {
          addWallSeg(x1, z1, x2, z2, wallH);
        }
      }

      // 3) Interior room divider walls (1.45m tall)
      for (const [wx1, wz1, wx2, wz2] of interior.walls) {
        addWallSeg(wx1, wz1, wx2, wz2, 1.45, 0.16);
      }
    }

    // 4) 3D Furniture & Lootable Containers
    interior.furniture.forEach((f, fIdx) => {
      const fh = FURN_HEIGHT[f.kind] ?? 0.9;
      // PROTOTYPE ?dshouse=1 — đồ có sprite thì đổi sang billboard 2D
      // (dshouse3d.ts): sprite đứng ở chân đồ, cao = chiều cao đồ thật
      // (kệ thì rộng = bề rộng đồ thật). Đồ chưa có sprite — hoặc
      // sprite tạo thất bại — giữ hộp 3D.
      if (DSHOUSE_ENABLED && DS_FURN_SPRITE_KINDS.has(f.kind)) {
        const { w, h } = dsFurnSpriteSize(f.kind, f, fh);
        const sprite = createDsFurnSprite(f.kind, w, h);
        if (sprite) {
          sprite.position.set(f.x, 0.22, f.y);
          group.add(sprite);
          furnMeshes.set(fIdx, sprite);
          return;
        }
      }
      const baseCol = FURN_COLOR[f.kind] ?? 0x8e6b48;
      const isLootable = Boolean(f.container);
      const searched = this.searchedFurn.has(`${bIdx}:${fIdx}`);
      const mat = new THREE.MeshLambertMaterial({
        color: searched ? 0x6e6a64 : baseCol,
        emissive: isLootable && !searched ? 0x2a2008 : 0x000000,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(f.w, fh, f.h), mat);
      mesh.position.set(f.x, 0.22 + fh * 0.5, f.y);
      // fix-interior-orientation: the mesh's long axis (BoxGeometry X)
      // must follow the furniture's world angle f.rot. Three.js maps
      // world (x, y) -> (x, z = y), and rotation.y = α sends +X to
      // (cos α, 0, −sin α) — so α = −rot puts the long axis along
      // (cos rot, 0, sin rot), exactly the wall convention in
      // addWallSeg (rotation.y = −atan2(dz, dx)). Verified by the
      // rotation-matrix assert in scripts/check_interior_orientation.mjs.
      mesh.rotation.y = -(f.rot ?? 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      furnMeshes.set(fIdx, mesh);
    });

    // 5) Đồ nhỏ trang trí trên mặt đồ kê (đợt 16): sách / bát đĩa /
    // đèn bàn / chậu cây / cốc — gộp tất cả part của nhà đang hiện
    // vào 1 mesh 'interior-props' (+1 draw call, chỉ nhà đang vào
    // — không động mesh quận). Đợt 23: TRỪ món đã lấy (lootedProps)
    // — cùng đường build với rebuildPropsMesh.
    // PROTOTYPE ?dshouse=1 — bỏ đồ nhỏ trên mặt đồ đã thành sprite
    // (đợt 40: đủ 11/11 kind đều có sprite nên không còn đồ nhỏ trên
    // mặt đồ kê nào — sprite đã vẽ sẵn bát/hũ trên mặt, đồ 3D sẽ lơ
    // lửng trước mặt phẳng sprite). props đã lọc được lưu vào active
    // nên rebuild sau này cũng nhất quán.
    let props = planInteriorProps(interior.furniture, interiorSeedForFloor(bIdx, f));
    if (DSHOUSE_ENABLED) props = props.filter((p) => !DS_FURN_SPRITE_KINDS.has(p.onKind));
    const propsMesh = buildInteriorPropsMesh(props, this.lootedProps, (idx) => interiorPropKey(this.activeZone, bIdx, f, idx));
    if (propsMesh) {
      group.add(propsMesh);
    }

    this.scene.add(group);
    // PILLAR A4 — nội thất tầng trên: group nội thất (sàn + tường
    // thấp + tủ) nâng nguyên khối theo tầng, nên tủ tầng trên đứng
    // đúng cao độ và lục được như tầng trệt. Đợt 16: tầng trên KHÔNG
    // còn là bản sao tầng trệt — getInterior(map, bIdx, floor) sinh
    // bố cục riêng theo seed tầng (thưa đồ, có tầng trống, tránh cầu
    // thang), vẫn đúng loại phòng; tường ngăn/tủ không che khuất vì
    // cutaway sập toàn bộ mesh nhà (setCutawayBuilding theo nhà,
    // không theo tầng).
    group.position.y = floorY(f);
    this.active = { bIdx, floor: f, interior, group, furnMeshes, props };
  }

  /** Đợt 23 — dựng lại mesh đồ nhỏ của nhà đang hiện (sau 1 lần
   *  lấy): chỉ gỡ + dựng lại mesh 'interior-props' của nhà này,
   *  không rebuild cả quận, không động tủ/tường/cửa. Mesh cũ được
   *  dispose geometry (không rò GPU qua mỗi lần lấy). Không có nhà
   *  đang hiện thì không làm gì. */
  rebuildPropsMesh(): void {
    const act = this.active;
    if (!act) return;
    for (const child of [...act.group.children]) {
      if ((child as THREE.Mesh).name === 'interior-props') {
        act.group.remove(child);
        const m = child as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      }
    }
    const mesh = buildInteriorPropsMesh(act.props, this.lootedProps, (idx) => interiorPropKey(this.activeZone, act.bIdx, act.floor, idx));
    if (mesh) act.group.add(mesh);
  }

  /** Đợt 23 — đánh dấu 1 đồ nhỏ đã lấy + rebuild mesh nhà đó ngay
   *  (đồ biến khỏi kệ trong cùng frame [E]). */
  markPropLooted(key: string): void {
    this.lootedProps.add(key);
    this.rebuildPropsMesh();
  }

  /** PILLAR A4 — nâng/hạ nội thất đang hiện theo tầng (gọi khi
   *  người chơi lên/xuống cầu thang). Đợt 16: đổi tầng thì DỰNG LẠI
   *  group nội thất theo bố cục riêng của tầng đó (không chỉ nâng
   *  Y như trước — tầng trên không còn là bản sao tầng trệt). */
  setFloor(floor: number): void {
    if (!this.active) return;
    const f = Math.max(0, Math.floor(floor));
    if (f === this.active.floor) {
      this.active.group.position.y = floorY(f);
      return;
    }
    if (!this.activeMap) {
      this.active.group.position.y = floorY(f);
      return;
    }
    this.setActiveBuilding(this.activeMap, this.active.bIdx, f);
  }

  /** Cầu thang 3D của 1 nhà (cache theo bIdx — deterministic). */
  getStairwell(map: GameMap, bIdx: number): Stairwell | null {
    let s = this.stairCache.get(bIdx);
    if (s === undefined) {
      s = stairwellFor3D(map.buildings[bIdx], bIdx, this.getDoor(map, bIdx));
      this.stairCache.set(bIdx, s);
    }
    return s;
  }

  /** PILLAR A4 — dựng lại cầu thang gỗ cho nhà gần người chơi.
   *  Mỗi cầu thang là 1 dốc gỗ (dài ~3,9m cho 3,2m cao / 2,2m
   *  chạy) + 1 chiếu nghỉ ở đầu trên, từ tầng hiện tại lên tầng
   *  kế — lên tầng 2 thì dốc vẽ từ 3,2m lên 6,4m. Geometry và
   *  material dùng chung cho mọi cầu thang nên chỉ tốn 2 draw
   *  call / nhà gần. Gọi cùng nhịp refreshNearbyDoors; force = true
   *  khi đổi tầng (dốc phải vẽ lại ở cao độ mới). */
  refreshNearbyStairs(map: GameMap, px: number, pz: number, nearbyBIds: number[], floor: number, force = false): void {
    if (!force && Math.hypot(px - this.lastStairScanX, pz - this.lastStairScanZ) < 12 && floor === this.lastStairFloor) return;
    this.lastStairScanX = px;
    this.lastStairScanZ = pz;
    this.lastStairFloor = floor;
    this.clearStairs();
    const baseY = floorY(floor);
    for (const bIdx of nearbyBIds) {
      const s = this.getStairwell(map, bIdx);
      if (!s || floor >= s.maxFloors - 1) continue;
      const ramp = new THREE.Mesh(STAIR_RAMP_GEO, STAIR_WOOD_MAT);
      ramp.position.set(s.x, baseY + FLOOR_HEIGHT_3D / 2, s.y);
      ramp.rotation.z = STAIR_RAMP_ANGLE;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      this.stairGroup.add(ramp);
      const land = new THREE.Mesh(STAIR_LAND_GEO, STAIR_WOOD_MAT);
      land.position.set(s.x + 1.1 + 0.6, baseY + FLOOR_HEIGHT_3D - 0.07, s.y);
      land.castShadow = true;
      land.receiveShadow = true;
      this.stairGroup.add(land);
      const rail = new THREE.Mesh(STAIR_RAIL_GEO, STAIR_RAIL_MAT);
      rail.position.set(s.x, baseY + FLOOR_HEIGHT_3D / 2 + 0.5, s.y + 0.65);
      rail.rotation.z = STAIR_RAMP_ANGLE;
      this.stairGroup.add(rail);
    }
  }

  private clearStairs(): void {
    while (this.stairGroup.children.length > 0) {
      this.stairGroup.remove(this.stairGroup.children[0]);
    }
  }

  markFurnitureSearched(bIdx: number, fIdx: number): void {
    this.searchedFurn.add(`${bIdx}:${fIdx}`);
    if (this.active && this.active.bIdx === bIdx) {
      const m = this.active.furnMeshes.get(fIdx);
      if (m) {
        const mat = m.material as THREE.MeshLambertMaterial;
        // PROTOTYPE ?dshouse=1 — sprite dùng MeshBasicMaterial (không
        // có emissive): chỉ dim màu xám, không chạm emissive.
        if (m.userData.dsSprite) {
          mat.color.setHex(0x8a8a8a);
        } else {
          mat.color.setHex(0x6e6a64);
          mat.emissive.setHex(0x000000);
        }
      }
    }
  }

  /** loop5-lootrespawn: the container refilled (or an old save's
   *  searched mark turned out to be a fresh roll) — restore the
   *  base colour + the lootable glow, mirroring markFurnitureSearched. */
  markFurnitureUnsearched(bIdx: number, fIdx: number): void {
    this.searchedFurn.delete(`${bIdx}:${fIdx}`);
    if (this.active && this.active.bIdx === bIdx) {
      const m = this.active.furnMeshes.get(fIdx);
      if (m) {
        const f = this.active.interior.furniture[fIdx];
        const mat = m.material as THREE.MeshLambertMaterial;
        // PROTOTYPE ?dshouse=1 — sprite: trả màu về trắng (không tint),
        // không có emissive để khôi phục.
        if (m.userData.dsSprite) {
          mat.color.setHex(0xffffff);
        } else {
          mat.color.setHex(FURN_COLOR[f?.kind ?? ''] ?? 0x8e6b48);
          mat.emissive.setHex(f?.container ? 0x2a2008 : 0x000000);
        }
      }
    }
  }

  /** Rebuild visible 3D hinged doors + barricade planks for buildings near the player. */
  refreshNearbyDoors(map: GameMap, px: number, pz: number, nearbyBIds: number[], force = false): void {
    if (!force && Math.hypot(px - this.lastDoorScanX, pz - this.lastDoorScanZ) < 12) return;
    this.lastDoorScanX = px;
    this.lastDoorScanZ = pz;
    this.clearDoors();

    const frameMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1e });
    const closedMat = new THREE.MeshLambertMaterial({ color: 0x7c4e2a });
    const openMat = new THREE.MeshLambertMaterial({ color: 0x9c6b3b });
    const plankMat = new THREE.MeshLambertMaterial({ color: 0xc9a050 });

    for (const bIdx of nearbyBIds) {
      const d = this.getDoor(map, bIdx);
      const isOpen = this.openDoors.has(bIdx) || this.brokenDoors.has(bIdx);
      const planks = this.barricades.get(bIdx) ?? 0;
      const angle = -Math.atan2(d.uy, d.ux);

      // Door threshold on ground
      const thresh = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2 + 0.2, 0.08, 0.5), frameMat);
      thresh.position.set(d.mid.x, 0.2, d.mid.y);
      thresh.rotation.y = angle;
      this.doorGroup.add(thresh);

      // Door panel (swings open 85° inward when opened!)
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(DOOR_HALF_W * 2, 2.2, 0.14),
        isOpen ? openMat : closedMat,
      );
      if (isOpen) {
        const hingeX = d.mid.x - d.ux * DOOR_HALF_W;
        const hingeZ = d.mid.y - d.uy * DOOR_HALF_W;
        panel.position.set(hingeX - d.nx * DOOR_HALF_W, 1.3, hingeZ - d.ny * DOOR_HALF_W);
        panel.rotation.y = angle + Math.PI * 0.48;
      } else {
        panel.position.set(d.mid.x + d.nx * 0.08, 1.3, d.mid.y + d.ny * 0.08);
        panel.rotation.y = angle;
      }
      panel.castShadow = true;
      this.doorGroup.add(panel);

      // Barricade planks nailed horizontally across the door
      for (let p = 0; p < planks; p++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2 + 0.35, 0.22, 0.12), plankMat);
        bar.position.set(d.mid.x + d.nx * 0.22, 0.65 + p * 0.52, d.mid.y + d.ny * 0.22);
        bar.rotation.y = angle;
        bar.rotation.z = (p - 1) * 0.05;
        bar.castShadow = true;
        this.doorGroup.add(bar);
      }
    }

    // Đợt 16 — ván chắn cửa sổ: mỗi ván gỗ thật che 1 cửa sổ tầng
    // trệt của nhà đã chắn (vị trí cửa sổ thật từ setCityWindows).
    // Gộp mọi ván của mọi nhà gần vào 1 mesh 'window-planks' (+1
    // draw call khi có nhà bị chắn gần, 0 khi không có). Đóng/gỡ
    // ván đều gọi refreshNearbyDoors(force) nên mesh cập nhật ngay.
    const plankParts: ColoredPart[] = [];
    for (const bIdx of nearbyBIds) {
      const wp = this.windowBarricades.get(bIdx) ?? 0;
      if (wp <= 0) continue;
      const d = this.getDoor(map, bIdx);
      const fallback = {
        x: d.mid.x + d.nx * WINDOW_PLANK_OFFSET,
        y: 1.9,
        z: d.mid.y + d.ny * WINDOW_PLANK_OFFSET,
        rotY: -Math.atan2(d.uy, d.ux),
      };
      const wins = this.cityWindows.get(bIdx) ?? [];
      for (const pl of planWindowPlanks(wins, wp, fallback)) {
        plankParts.push({
          x: pl.x, y: pl.y, z: pl.z,
          rotY: pl.rotY, tilt: pl.tilt,
          w: pl.len, h: WINDOW_PLANK_H, d: WINDOW_PLANK_THICK,
          color: 0xc9a050,
        });
      }
    }
    const plankMesh = buildColoredPartsMesh(plankParts);
    if (plankMesh) {
      plankMesh.name = 'window-planks';
      this.doorGroup.add(plankMesh);
    }
  }

  /** Find the building index containing point (x, z), or -1 if outdoors. */
  findContainingBuilding(map: GameMap, x: number, z: number, candIds: number[]): number {
    for (let i = 0; i < candIds.length; i++) {
      const idx = candIds[i];
      if (pointInPoly(x, z, map.buildings[idx].poly)) return idx;
    }
    return -1;
  }

  private clearActive(): void {
    if (!this.active) return;
    this.scene.remove(this.active.group);
    this.active.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.active = null;
  }

  private clearDoors(): void {
    while (this.doorGroup.children.length > 0) {
      const c = this.doorGroup.children[0] as THREE.Mesh;
      this.doorGroup.remove(c);
      if (c.geometry) c.geometry.dispose();
    }
  }
}

export function buildingDisplayName(b: MapBuilding): string {
  if (b.name) return b.name;
  const mapCat: Record<string, string> = {
    hospital: 'Bệnh viện / Phòng khám',
    school: 'Trường học',
    apartments: 'Chung cư',
    commercial: 'Cửa hàng',
    industrial: 'Nhà kho',
    government: 'Cơ quan',
    religious: 'Đền / Chùa',
  };
  return mapCat[b.cat] ?? 'Nhà dân Hà Nội';
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `searchedFurn` sống ở đây, đăng ký ở boot trong main3d.ts
// (registerSearchedFurnSave) — thay cho payload inline trong saveGame
// + khối restore trong loadZone. Dấu tủ đã lục là Set<string>
// `${bIdx}:${fIdx}` sống trong InteriorManager3D.
export interface SearchedFurnSaveHost {
  all(): string[];
  add(key: string): void;
}
export function registerSearchedFurnSave(): void {
  registerSaveFragment({
    id: 'searchedFurn', keys: ['searchedFurn'], phase: 'main',
    save: (ctx: SaveCtx) => ({ searchedFurn: ctx.searchedFurn!.all() }),
    restore: (data, ctx) => {
      const h = ctx.searchedFurn!;
      if (Array.isArray(data.searchedFurn)) for (const k of data.searchedFurn) h.add(String(k));
    },
  });
}

// --- Save fragment: đồ nhỏ đã lấy (đợt 23) ---------------------------------
// Field `lootedProps` sống ở đây, đăng ký ở boot trong main3d.ts
// (registerLootedPropsSave) — thay cho payload inline. Tập key đồ
// đã lấy (zone-qualified, xem interiorPropKey) sống trong
// InteriorManager3D, cùng họ với `searchedFurn` ở trên. Lấy 1 lần
// là mất vĩnh viễn (không refill như tủ) nên chỉ cần tập key, không
// cần ngày lục hay roll cache.
export interface LootedPropsSaveHost {
  all(): string[];
  add(key: string): void;
}
/** Validate a save's `lootedProps` field (array of key strings).
 *  Junk entries are dropped; an old save (no field) loads empty —
 *  its props are all still there. */
export function parseLootedProps(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const k of value) {
    if (typeof k !== 'string' || !k) continue;
    out.push(k);
  }
  return out;
}
export function registerLootedPropsSave(): void {
  registerSaveFragment({
    id: 'lootedProps', keys: ['lootedProps'], phase: 'main',
    save: (ctx: SaveCtx) => ({ lootedProps: ctx.lootedProps!.all() }),
    restore: (data, ctx) => {
      const h = ctx.lootedProps!;
      for (const k of parseLootedProps(data.lootedProps)) h.add(k);
    },
  });
}
