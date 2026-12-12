// Pack B — Living 3D Hanoi World:
// Wildlife (Rabbits & Deer), Allied NPC Colony Companions, 1972 Wartime Bunkers (Knox Serum),
// and Dynamic 3D Helicopter Meta Event.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { pointInPoly, polyBBox } from '../iso';
import { insideAnyWater } from '../zombies';
import {
  ANIMALS3D, ANIMAL_HP_3D, newAnimal3D,
  pickAnimalSpawn3D, pickFawnNearDoe3D, pickHerdComposition3D,
  pruneCarcasses3D, rabbitCountForDay3D, tickAnimal3D,
  type Animal3DState, type AnimalCarcass3D, type AnimalKind3D, type HerdAlarm3D,
} from './animals3d';
import type { SpatialIndex } from './spatial3d';
import {
  DSANIMAL_ENABLED, createDsAnimalBlobMesh, createDsAnimalMesh, hideDsAnimalBlobInstance, hideDsAnimalInstance, setDsAnimalBlobInstance, setDsAnimalInstance,
  type DsAnimalKey,
} from './dsanimal3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';
import { RADIO3D, heliWillFly, supplyDropWillHappen } from './radio3d';
import { NPC_PATROL_SPEED, patrolTargetFor } from './streetlife3d';

/** Đợt 28 animalsil: thú hoang silhouette — mỗi loài 1 merged geometry
 *  từ nhiều hộp (thân + đầu + 4 chân + tai/sừng/đuôi), vẫn 1 material
 *  + 1 InstancedMesh/loài, +0 draw call. Pivot ở tâm thân, bounding
 *  box ≈ hộp cũ (đáy hộp = đáy cũ, chân chạm đất đúng như trước) nên
 *  pose ngủ (roll π/2) / gặm cỏ (pitch 0,45) áp qua instance matrix
 *  vẫn đúng, không chìm/nổi. Tai/sừng nhô cao hơn hộp cũ một chút là
 *  có chủ ý (đặc điểm nhận dạng loài). Nối kiểu buildColoredPartsMesh
 *  (interior3d.ts): box → applyMatrix4 → non-indexed.
 *  Tris: 468 → 3.336 (+2.868, toàn scene, ngoài trần quận). */
export interface AnimalSilhouettePart { w: number; h: number; d: number; x: number; y: number; z: number; tiltX?: number }
export type AnimalSilhouetteKind = 'rabbit' | 'deer' | 'fawn' | 'carcass';
export const ANIMAL_SILHOUETTE_PARTS: Record<AnimalSilhouetteKind, readonly AnimalSilhouettePart[]> = {
  rabbit: [
    { w: 0.34, h: 0.26, d: 0.42, x: 0, y: 0.02, z: -0.04 }, // thân
    { w: 0.20, h: 0.18, d: 0.18, x: 0, y: 0.08, z: 0.20 }, // đầu
    { w: 0.05, h: 0.16, d: 0.05, x: -0.06, y: 0.22, z: 0.20 }, // tai trái
    { w: 0.05, h: 0.16, d: 0.05, x: 0.06, y: 0.22, z: 0.20 }, // tai phải
    { w: 0.08, h: 0.12, d: 0.08, x: -0.10, y: -0.12, z: 0.14 }, // chân trước trái
    { w: 0.08, h: 0.12, d: 0.08, x: 0.10, y: -0.12, z: 0.14 }, // chân trước phải
    { w: 0.08, h: 0.12, d: 0.08, x: -0.10, y: -0.12, z: -0.14 }, // chân sau trái
    { w: 0.08, h: 0.12, d: 0.08, x: 0.10, y: -0.12, z: -0.14 }, // chân sau phải
  ],
  deer: [
    { w: 0.60, h: 0.60, d: 1.10, x: 0, y: 0.18, z: -0.05 }, // thân
    { w: 0.30, h: 0.30, d: 0.34, x: 0, y: 0.30, z: 0.55 }, // đầu
    { w: 0.12, h: 0.42, d: 0.12, x: -0.20, y: -0.31, z: 0.38 }, // chân trước trái
    { w: 0.12, h: 0.42, d: 0.12, x: 0.20, y: -0.31, z: 0.38 }, // chân trước phải
    { w: 0.12, h: 0.42, d: 0.12, x: -0.20, y: -0.31, z: -0.38 }, // chân sau trái
    { w: 0.12, h: 0.42, d: 0.12, x: 0.20, y: -0.31, z: -0.38 }, // chân sau phải
    { w: 0.06, h: 0.30, d: 0.06, x: -0.10, y: 0.52, z: 0.52, tiltX: -0.30 }, // sừng trái (ngả sau)
    { w: 0.06, h: 0.30, d: 0.06, x: 0.10, y: 0.52, z: 0.52, tiltX: -0.30 }, // sừng phải
    { w: 0.10, h: 0.12, d: 0.14, x: 0, y: 0.22, z: -0.62 }, // đuôi
  ],
  fawn: [
    { w: 0.38, h: 0.36, d: 0.62, x: 0, y: 0.08, z: -0.03 }, // thân
    { w: 0.22, h: 0.22, d: 0.24, x: 0, y: 0.16, z: 0.30 }, // đầu
    { w: 0.05, h: 0.12, d: 0.05, x: -0.07, y: 0.28, z: 0.30 }, // tai trái
    { w: 0.05, h: 0.12, d: 0.05, x: 0.07, y: 0.28, z: 0.30 }, // tai phải
    { w: 0.09, h: 0.22, d: 0.09, x: -0.12, y: -0.19, z: 0.20 },
    { w: 0.09, h: 0.22, d: 0.09, x: 0.12, y: -0.19, z: 0.20 },
    { w: 0.09, h: 0.22, d: 0.09, x: -0.12, y: -0.19, z: -0.20 },
    { w: 0.09, h: 0.22, d: 0.09, x: 0.12, y: -0.19, z: -0.20 },
  ],
  carcass: [
    { w: 0.50, h: 0.30, d: 0.70, x: 0, y: 0, z: -0.05 }, // thân nằm ngang (dày = hộp cũ, scale y 0,55 của instance bẹp xuống như trước)
    { w: 0.24, h: 0.18, d: 0.28, x: 0, y: 0.02, z: 0.36 }, // đầu lệch bên
    { w: 0.08, h: 0.10, d: 0.30, x: -0.24, y: -0.02, z: 0.10 }, // chân xòe trái trước
    { w: 0.08, h: 0.10, d: 0.30, x: 0.24, y: -0.02, z: 0.10 }, // chân xòe phải trước
    { w: 0.08, h: 0.10, d: 0.30, x: -0.24, y: -0.02, z: -0.10 }, // chân xòe trái sau
    { w: 0.08, h: 0.10, d: 0.30, x: 0.24, y: -0.02, z: -0.10 }, // chân xòe phải sau
  ],
};
export function buildAnimalGeometry(kind: AnimalSilhouetteKind): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const m = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  for (const p of ANIMAL_SILHOUETTE_PARTS[kind]) {
    const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
    tmp.makeRotationX(p.tiltX ?? 0);
    m.makeTranslation(p.x, p.y, p.z);
    m.multiply(tmp);
    geo.applyMatrix4(m);
    const nonIndexed = geo.toNonIndexed();
    geo.dispose();
    const pos = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
    const nor = nonIndexed.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    }
    nonIndexed.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

/** Live-animal runtime state (pure fields from animals3d.ts). */
export type Animal3D = Animal3DState;

export interface AnimalOpts3D {
  /** true inside the night window (22:00–05:00) */
  isNight: boolean;
  /** live loud noises this frame (gunshots etc.) — wake sleepers */
  noises: { x: number; z: number; radius: number }[];
  /** live zombies (animals flee ones that wander close; zombies
   *  never chase animals) */
  zombies: { x: number; z: number; alive: boolean }[];
  /** O1a: zombie index (S3, id = slot trong `zombies[]`) — có thì
   *  thú tra theo ô thay vì quét toàn mảng; không có thì quét cũ. */
  zombieIndex?: SpatialIndex | null;
  /** in-game day (stamped on carcasses for the save store) */
  day: number;
  /** first-sighting notice (once per kind per zone): "Có thỏ!" */
  onFled?: (kind: AnimalKind3D) => void;
}

/** Is (x, z) inside a park/grass landuse polygon? Same convention
 *  as main3d's isOnForageGround (poly y = world z).
 *  Đợt 30: thêm 'pitch' — sân cỏ (sân bóng) cũng là cỏ thật, đồng bộ
 *  với isOnForageGround (đợt 29 mở pitch cho hái lượm + spawn thú).
 *  Cả 3 caller đều hợp lý trên pitch: gặm cỏ/ngủ (isGrass của
 *  tickAnimal3D), acceptGrass khi spawn thỏ, và vòng cỏ mở 8 m của
 *  pickHerdCentre (lòng sân đủ rộng cho bầy hươu) — nên mở chung ở
 *  đây, không tách hàm riêng. Sân vẫn bị chặn bởi nước/nhà ở caller. */
export function isGrassPoint3D(map: GameMap, x: number, z: number): boolean {
  for (const lu of map.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass' && lu.kind !== 'pitch') continue;
    if (pointInPoly(x, z, lu.poly)) return true;
  }
  return false;
}

export interface AllyNPC3D {
  name: string;
  x: number;
  z: number;
  yaw: number;
  recruited: boolean;
  shootCd: number;
  mesh: THREE.Group;
  /** Đợt 16 streetlife — điểm hẹn của NPC (vị trí spawn): NPC chưa
   *  chiêu mộ đi lại trong vòng NPC_PATROL_RADIUS quanh đây. */
  homeX: number;
  homeZ: number;
  /** Đích tuần tra hiện tại + thời gian chờ khi tới đích + số bước
   *  đã đi (patrolTargetFor(npcIndex, step) deterministic). */
  patrolTx: number;
  patrolTz: number;
  patrolWait: number;
  patrolStep: number;
}

export interface Bunker3D {
  name: string;
  x: number;
  z: number;
  looted: boolean;
  mesh: THREE.Group;
}

export class LivingWorld3D {
  public animals: Animal3D[] = [];
  /** dead animals waiting to be butchered (loop6-animals) */
  public carcasses: AnimalCarcass3D[] = [];
  public npcs: AllyNPC3D[] = [];
  public bunkers: Bunker3D[] = [];
  /** herd centre for the deer anchor (null when no live herd) */
  private herdCentre: { x: number; z: number } | null = null;
  private nextAnimalId = 1;
  private nextCarcassId = 1;
  private fledNoticed = new Set<AnimalKind3D>();

  private rabbitMesh: THREE.InstancedMesh;
  private deerMesh: THREE.InstancedMesh;
  private fawnMesh: THREE.InstancedMesh;
  private carcassMesh: THREE.InstancedMesh;
  /** Đợt 37 dsanimal — billboard 2D kiểu DS thay mesh 3D
   *  (đợt 41: mặc định BẬT, ?dsanimal=0 → null, mesh 3D cũ giữ nguyên).
   *  deerGraze dùng chung cho hươu + hươu con gặm cỏ (cap 10). */
  private dsRabbitMesh: THREE.InstancedMesh | null = null;
  private dsRabbitSleepMesh: THREE.InstancedMesh | null = null;
  private dsDeerMesh: THREE.InstancedMesh | null = null;
  private dsDeerGrazeMesh: THREE.InstancedMesh | null = null;
  private dsFawnMesh: THREE.InstancedMesh | null = null;
  /** Đợt 39 dsanimal — hươu ngủ + xác thú 2D (user duyệt 14:25
   *  2026-12-12): hươu ngủ dùng chung cho hươu + hươu con ngủ
   *  (cap 10, hươu con heightOverride 0,52m); xác hươu dùng chung
   *  cho hươu + hươu con chết (cap 20 = deer 10 + fawn 10 theo
   *  pruneCarcasses3D); xác thỏ cap 20. */
  private dsDeerSleepMesh: THREE.InstancedMesh | null = null;
  private dsDeerCorpseMesh: THREE.InstancedMesh | null = null;
  private dsRabbitCorpseMesh: THREE.InstancedMesh | null = null;
  /** Đợt 38 — bóng blob dưới chân thú billboard DS (thú DS đợt 37 mất
   *  bóng hẳn vì mesh 3D castShadow bị giấu slot): 1 mesh chung cho
   *  mọi thú sống vẽ billboard (+1 draw call khi cờ bật). */
  private dsAnimalBlobMesh: THREE.InstancedMesh | null = null;
  private worldGroup = new THREE.Group();
  private heliGroup: THREE.Group;
  private heliRotor: THREE.Mesh;
  public heliActive = false;
  private heliT = 0;
  private heliStartX = 0;
  private heliStartZ = 0;
  /** loop2-radio: trực thăng sâu — thời lượng bay + bán kính ồn theo
   *  lần trigger (mặc định giữ như cũ 16s / 95m). */
  private heliDurationSec = 16;
  private heliNoiseRadius = 95;
  private dummy = new THREE.Object3D();

  private readonly MAX_RABBITS = 9;
  private readonly MAX_DEER = 6;
  private readonly MAX_FAWNS = 4;
  private readonly MAX_CARCASSES = 20;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.worldGroup);

    const rGeo = buildAnimalGeometry('rabbit');
    const rMat = new THREE.MeshLambertMaterial({ color: 0xb89c78 });
    this.rabbitMesh = new THREE.InstancedMesh(rGeo, rMat, this.MAX_RABBITS);
    this.rabbitMesh.castShadow = true;
    // Đợt 22 wildcull: tắt frustum culling — boundingSphere của
    // InstancedMesh chỉ tính 1 lần rồi cache; lần render đầu ở menu
    // scenic mọi instance còn là matrix identity ở gốc tọa độ nên
    // sphere thành tí hon ở (0,0,0), vào game cả mesh bị cull dù
    // matrix đúng (y hệt bug zombie/mưa đợt 21).
    this.rabbitMesh.frustumCulled = false;
    this.scene.add(this.rabbitMesh);

    const dGeo = buildAnimalGeometry('deer');
    const dMat = new THREE.MeshLambertMaterial({ color: 0x9c6b3c });
    this.deerMesh = new THREE.InstancedMesh(dGeo, dMat, this.MAX_DEER);
    this.deerMesh.castShadow = true;
    this.deerMesh.frustumCulled = false; // Đợt 22 wildcull: như rabbitMesh.
    this.scene.add(this.deerMesh);

    // loop6-animals: fawns are small deer (same brown, half scale).
    const fGeo = buildAnimalGeometry('fawn');
    const fMat = new THREE.MeshLambertMaterial({ color: 0xb0824f });
    this.fawnMesh = new THREE.InstancedMesh(fGeo, fMat, this.MAX_FAWNS);
    this.fawnMesh.castShadow = true;
    this.fawnMesh.frustumCulled = false; // Đợt 22 wildcull: như rabbitMesh.
    this.scene.add(this.fawnMesh);

    // loop6-animals: carcasses lie flat (dark red-brown box).
    const cGeo = buildAnimalGeometry('carcass');
    const cMat = new THREE.MeshLambertMaterial({ color: 0x6b2d1e });
    this.carcassMesh = new THREE.InstancedMesh(cGeo, cMat, this.MAX_CARCASSES);
    this.carcassMesh.castShadow = true;
    this.carcassMesh.frustumCulled = false; // Đợt 22 wildcull: như rabbitMesh.
    this.scene.add(this.carcassMesh);

    // Đợt 37 dsanimal — billboard 2D thay mesh 3D (đợt 41: mặc định
    // BẬT, ?dsanimal=0 → createDsAnimalMesh trả null, không thêm draw
    // call nào). +8 draw call khi bật (thỏ / thỏ ngủ / hươu / hươu
    // gặm cỏ / hươu con / hươu ngủ / xác hươu / xác thỏ); xác thú
    // giữ mesh 3D cũ khi cờ tắt. Đợt 39: blob chung tăng cap 19 → 39
    // (thú sống 19 + xác 20) để xác/ngủ cũng có bóng neo xuống đất.
    if (DSANIMAL_ENABLED) {
      this.dsRabbitMesh = createDsAnimalMesh('rabbit', this.MAX_RABBITS);
      this.dsRabbitSleepMesh = createDsAnimalMesh('rabbitSleep', this.MAX_RABBITS);
      this.dsDeerMesh = createDsAnimalMesh('deer', this.MAX_DEER);
      this.dsDeerGrazeMesh = createDsAnimalMesh('deerGraze', this.MAX_DEER + this.MAX_FAWNS);
      this.dsFawnMesh = createDsAnimalMesh('fawn', this.MAX_FAWNS);
      this.dsDeerSleepMesh = createDsAnimalMesh('deerSleep', this.MAX_DEER + this.MAX_FAWNS);
      this.dsDeerCorpseMesh = createDsAnimalMesh('deerCorpse', this.MAX_CARCASSES);
      this.dsRabbitCorpseMesh = createDsAnimalMesh('rabbitCorpse', this.MAX_CARCASSES);
      this.dsAnimalBlobMesh = createDsAnimalBlobMesh(this.MAX_RABBITS + this.MAX_DEER + this.MAX_FAWNS + this.MAX_CARCASSES);
      for (const m of [this.dsRabbitMesh, this.dsRabbitSleepMesh, this.dsDeerMesh, this.dsDeerGrazeMesh, this.dsFawnMesh, this.dsDeerSleepMesh, this.dsDeerCorpseMesh, this.dsRabbitCorpseMesh, this.dsAnimalBlobMesh]) {
        if (m) this.scene.add(m);
      }
    }

    // 3D Helicopter Event Mesh
    this.heliGroup = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.0, 6.2),
      new THREE.MeshLambertMaterial({ color: 0x3b4d3b }),
    );
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.7, 4.6),
      new THREE.MeshLambertMaterial({ color: 0x2f3e2f }),
    );
    tail.position.set(0, 0.3, -4.8);
    this.heliRotor = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.14, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x1a1c1e }),
    );
    this.heliRotor.position.set(0, 1.35, 0);
    const spot = new THREE.PointLight(0xfff4c2, 24, 55);
    spot.position.set(0, -2.5, 1.5);
    this.heliGroup.add(hull, tail, this.heliRotor, spot);
    this.heliGroup.visible = false;
    this.scene.add(this.heliGroup);
  }

  /** Đợt 22 wildcull: cho autotest đọc mesh thú/xác để pin
   *  frustumCulled (mesh là private, chỉ expose đọc cho test). */
  get animalMeshes(): { rabbit: THREE.InstancedMesh; deer: THREE.InstancedMesh; fawn: THREE.InstancedMesh; carcass: THREE.InstancedMesh } {
    return { rabbit: this.rabbitMesh, deer: this.deerMesh, fawn: this.fawnMesh, carcass: this.carcassMesh };
  }

  spawnForMap(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
    opts?: {
      day?: number;
      /** live animals stored for this zone (restored, not respawned) */
      storedAnimals?: Animal3D[];
      /** carcasses stored for this zone */
      storedCarcasses?: AnimalCarcass3D[];
    },
  ): void {
    this.clear();
    const day = opts?.day ?? 1;

    // 1) Wildlife (loop6-animals): rabbits scattered on park/grass
    // landuse + ONE deer herd on open grass — or the zone's stored
    // animals when the save has them (per-zone store, gen-vanish
    // pattern: a teleport never respawns the population).
    if (opts?.storedAnimals && opts.storedAnimals.length > 0) {
      for (const s of opts.storedAnimals) {
        if (s.kind !== 'rabbit' && s.kind !== 'deer' && s.kind !== 'fawn') continue;
        const a = newAnimal3D(this.nextAnimalId++, s.kind, s.x, s.z, Math.random, { sex: s.sex, motherId: s.motherId });
        a.hp = Math.max(1, Math.min(ANIMAL_HP_3D[s.kind], s.hp || ANIMAL_HP_3D[s.kind]));
        a.phase = s.phase ?? a.phase;
        a.seed = s.seed ?? a.seed;
        this.animals.push(a);
      }
      for (const c of opts.storedCarcasses ?? []) {
        if (c.kind !== 'rabbit' && c.kind !== 'deer' && c.kind !== 'fawn') continue;
        this.carcasses.push({ id: this.nextCarcassId++, kind: c.kind, x: c.x, z: c.z, bornDay: c.bornDay ?? day });
      }
      this.carcasses = pruneCarcasses3D(this.carcasses);
      this.herdCentre = this.computeHerdCentre();
    } else {
      const grassPolys = (map.landuse ?? []).filter((lu) => lu.kind === 'park' || lu.kind === 'grass');
      const acceptGrass = (x: number, z: number): boolean =>
        isGrassPoint3D(map, x, z) && !insideAnyWater(map, x, z) && !hitBuilding(x, z);
      const randomGrassPoint = (): { x: number; z: number } => {
        if (grassPolys.length === 0) return { x: 0, z: 0 };
        const lu = grassPolys[Math.floor(Math.random() * grassPolys.length)];
        const bb = polyBBox(lu.poly);
        return {
          x: bb.minX + Math.random() * (bb.maxX - bb.minX),
          z: bb.minY + Math.random() * (bb.maxY - bb.minY),
        };
      };
      // Rabbits: 5 + 1 per erosion stage, on grass / near water.
      const rabbitTarget = Math.min(this.MAX_RABBITS, rabbitCountForDay3D(day));
      for (let i = 0; i < rabbitTarget; i++) {
        const p = pickAnimalSpawn3D(randomGrassPoint, acceptGrass, playerX, playerZ, ANIMALS3D.rabbitSpawnMinPlayerDist);
        const spot = p ?? this.roadOffsetSpot(map, playerX, playerZ, hitBuilding, i);
        if (!spot) continue;
        this.animals.push(newAnimal3D(this.nextAnimalId++, 'rabbit', spot.x, spot.z, Math.random));
      }
      // One deer herd on OPEN grass (8 m ring all grass — a wide
      // lawn / big park / lake shore, not a 1 m strip).
      const herd = pickHerdComposition3D(Math.random);
      const centre = this.pickHerdCentre(map, playerX, playerZ, hitBuilding);
      if (centre) {
        this.herdCentre = centre;
        const does: Animal3D[] = [];
        const ringSpot = (minR: number, maxR: number, cx: number, cz: number): { x: number; z: number } | null => {
          for (let t = 0; t < 20; t++) {
            const a = Math.random() * Math.PI * 2;
            const r = minR + Math.random() * (maxR - minR);
            const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
            if (acceptGrass(x, z)) return { x, z };
          }
          return null;
        };
        for (let i = 0; i < herd.bucks; i++) {
          const s = ringSpot(2, 8, centre.x, centre.z) ?? centre;
          this.animals.push(newAnimal3D(this.nextAnimalId++, 'deer', s.x, s.z, Math.random, { sex: 'buck' }));
        }
        for (let i = 0; i < herd.does; i++) {
          const s = ringSpot(2, 8, centre.x, centre.z) ?? centre;
          const doe = newAnimal3D(this.nextAnimalId++, 'deer', s.x, s.z, Math.random, { sex: 'doe' });
          this.animals.push(doe);
          does.push(doe);
        }
        for (let i = 0; i < herd.fawns; i++) {
          const mother = does[i % Math.max(1, does.length)];
          let spot: { x: number; z: number } | null = null;
          if (mother) {
            spot = pickFawnNearDoe3D(() => {
              const a = Math.random() * Math.PI * 2;
              const r = 2 + Math.random() * 2;
              return { x: mother.x + Math.cos(a) * r, z: mother.z + Math.sin(a) * r };
            }, acceptGrass);
          }
          const s = spot ?? ringSpot(2, 8, centre.x, centre.z) ?? centre;
          this.animals.push(newAnimal3D(this.nextAnimalId++, 'fawn', s.x, s.z, Math.random, { motherId: mother?.id }));
        }
      }
    }

    // 2) 3 Allied NPC Survivors (Colony Companions!)
    const npcNames = ['Anh Minh (Cựu chiến binh)', 'Chị Lan (Y tá Bạch Mai)', 'Hùng (Thợ máy Đống Đa)'];
    for (let i = 0; i < npcNames.length; i++) {
      const r = map.roads[(i * 47 + 5) % map.roads.length];
      const pt = r.pts[0];
      let nx = pt[0], nz = pt[1];
      if (i === 0) {
        // Place 1 companion fairly close to spawn (~22-40m) so player meets them quickly!
        for (const rd of map.roads) {
          const d = Math.hypot(rd.pts[0][0] - playerX, rd.pts[0][1] - playerZ);
          if (d > 18 && d < 42 && !hitBuilding(rd.pts[0][0], rd.pts[0][1]) && !insideAnyWater(map, rd.pts[0][0], rd.pts[0][1])) {
            nx = rd.pts[0][0]; nz = rd.pts[0][1]; break;
          }
        }
      }
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.36, 0.82, 5, 8),
        new THREE.MeshLambertMaterial({ color: 0x2ecc71 }),
      );
      body.position.y = 0.85;
      body.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        new THREE.MeshLambertMaterial({ color: 0xf0cfa8 }),
      );
      head.position.y = 1.62;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.52, 0.72, 18),
        new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.18;
      g.add(body, head, halo);
      g.position.set(nx, 0, nz);
      this.worldGroup.add(g);
      // Đợt 16 streetlife — điểm hẹn = vị trí spawn; NPC bắt đầu đi
      // Đợt 16 streetlife — NPC bắt đầu tuần tra ngay: đích đầu tiên
      // (patrol step 1) chọn luôn lúc spawn, patrolWait = 0 — người
      // chơi tới nơi đã thấy NPC đang đi, không đứng yên 2–6 giây
      // ở điểm hẹn rồi mới bước.
      const firstT = patrolTargetFor(i, 1);
      this.npcs.push({ name: npcNames[i], x: nx, z: nz, yaw: 0, recruited: false, shootCd: 0, mesh: g, homeX: nx, homeZ: nz, patrolTx: nx + firstT.dx, patrolTz: nz + firstT.dz, patrolWait: 0, patrolStep: 1 });
    }

    // 3) 3 Modern 2026 Hanoi Civil Defense Bunkers (hold Knox-26 Serum!)
    const bunkerNames = ['Hầm phòng thủ dân sự — Khu A', 'Hầm phòng thủ dân sự — Khu B', 'Hầm phòng thủ dân sự — Khu C'];
    for (let i = 0; i < 3; i++) {
      const r = map.roads[(i * 83 + 29) % map.roads.length];
      const pt = r.pts[0];
      const bx = pt[0] + 2.5, bz = pt[1] + 2.5;
      const g = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.25, 3.2),
        new THREE.MeshLambertMaterial({ color: 0x6c7274 }),
      );
      dome.position.y = 0.65;
      dome.castShadow = true;
      const hatch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.75, 0.25, 12),
        new THREE.MeshLambertMaterial({ color: 0xd49b38 }),
      );
      hatch.position.y = 1.35;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf7d37a, transparent: true, opacity: 0.35 }),
      );
      beacon.position.y = 5.0;
      g.add(dome, hatch, beacon);
      g.position.set(bx, 0.1, bz);
      this.worldGroup.add(g);
      this.bunkers.push({ name: bunkerNames[i], x: bx, z: bz, looted: false, mesh: g });
    }
  }

  /** Fallback spawn spot when a zone has (almost) no grass: the old
   *  road-offset point (6 m off a road start), kept only so a
   *  grass-poor zone still gets some rabbits instead of none. */
  private roadOffsetSpot(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
    i: number,
  ): { x: number; z: number } | null {
    if (map.roads.length === 0) return null;
    const r = map.roads[(i * 31 + 11) % map.roads.length];
    const pt = r.pts[0];
    const ox = pt[0] + ((i % 2 === 0 ? 1 : -1) * 6);
    const oz = pt[1] + ((i % 3 === 0 ? 1 : -1) * 6);
    if (insideAnyWater(map, ox, oz) || hitBuilding(ox, oz)) return null;
    if (Math.hypot(ox - playerX, oz - playerZ) < ANIMALS3D.rabbitSpawnMinPlayerDist) return null;
    return { x: ox, z: oz };
  }

  /** Herd centre: an open-grass spot whose 8 m ring is all grass
   *  (2D DEER_OPEN_GRASS_RADIUS — a wide lawn / big park / lake
   *  shore). Falls back to any grass point, else null (no herd
   *  this zone). */
  private pickHerdCentre(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
  ): { x: number; z: number } | null {
    const grassPolys = (map.landuse ?? []).filter((lu) => lu.kind === 'park' || lu.kind === 'grass');
    if (grassPolys.length === 0) return null;
    const isOpenGrass = (x: number, z: number): boolean => {
      if (!isGrassPoint3D(map, x, z) || insideAnyWater(map, x, z) || hitBuilding(x, z)) return false;
      for (let a = 0; a < 8; a++) {
        const rx = x + Math.cos((a * Math.PI) / 4) * ANIMALS3D.openGrassRadius;
        const rz = z + Math.sin((a * Math.PI) / 4) * ANIMALS3D.openGrassRadius;
        if (!isGrassPoint3D(map, rx, rz)) return false;
      }
      return true;
    };
    let fallback: { x: number; z: number } | null = null;
    for (let t = 0; t < 60; t++) {
      const lu = grassPolys[Math.floor(Math.random() * grassPolys.length)];
      const bb = polyBBox(lu.poly);
      const x = bb.minX + Math.random() * (bb.maxX - bb.minX);
      const z = bb.minY + Math.random() * (bb.maxY - bb.minY);
      if (Math.hypot(x - playerX, z - playerZ) < ANIMALS3D.deerSpawnMinPlayerDist) continue;
      if (isOpenGrass(x, z)) return { x, z };
      if (!fallback && isGrassPoint3D(map, x, z) && !insideAnyWater(map, x, z) && !hitBuilding(x, z)) fallback = { x, z };
    }
    return fallback;
  }

  /** Centroid of the live adult deer — the herd anchor after a
   *  restore (null when no live adults). */
  private computeHerdCentre(): { x: number; z: number } | null {
    const adults = this.animals.filter((a) => a.alive && a.kind === 'deer');
    if (adults.length === 0) return null;
    let x = 0, z = 0;
    for (const a of adults) { x += a.x; z += a.z; }
    return { x: x / adults.length, z: z / adults.length };
  }

  /** Spawn one animal (respawn trickle from main3d). Returns the
   *  animal, or null when the kind is already at its cap. */
  spawnAnimal(kind: AnimalKind3D, x: number, z: number, opts?: { sex?: 'buck' | 'doe'; motherId?: number }): Animal3D | null {
    const cap = kind === 'rabbit' ? this.MAX_RABBITS : kind === 'deer' ? this.MAX_DEER : this.MAX_FAWNS;
    const live = this.animals.filter((a) => a.alive && a.kind === kind).length;
    if (live >= cap) return null;
    const a = newAnimal3D(this.nextAnimalId++, kind, x, z, Math.random, opts);
    this.animals.push(a);
    return a;
  }

  /** Live animals (for the save snapshot in main3d). */
  liveAnimals(): Animal3D[] {
    return this.animals;
  }

  /** Replace the live animals + carcasses with a zone's stored ones
   *  (loadZone restore path — the fresh spawn from spawnForMap is
   *  discarded). */
  restoreAnimals(animals: Animal3D[], carcasses: AnimalCarcass3D[]): void {
    this.animals = animals.map((s) => {
      const a = newAnimal3D(this.nextAnimalId++, s.kind, s.x, s.z, Math.random, { sex: s.sex, motherId: s.motherId });
      a.hp = Math.max(1, Math.min(ANIMAL_HP_3D[s.kind], s.hp || ANIMAL_HP_3D[s.kind]));
      a.phase = s.phase ?? a.phase;
      a.seed = s.seed ?? a.seed;
      return a;
    });
    this.carcasses = pruneCarcasses3D(carcasses.map((c) => ({ id: this.nextCarcassId++, kind: c.kind, x: c.x, z: c.z, bornDay: c.bornDay ?? 1 })));
    this.herdCentre = this.computeHerdCentre();
  }

  /** Nearest butcherable carcass within maxD metres, else null. */
  nearestCarcass(x: number, z: number, maxD: number): AnimalCarcass3D | null {
    let best: AnimalCarcass3D | null = null;
    let bd = maxD;
    for (const c of this.carcasses) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Remove a carcass (after butchering). */
  removeCarcass(id: number): void {
    const i = this.carcasses.findIndex((c) => c.id === id);
    if (i >= 0) this.carcasses.splice(i, 1);
  }

  triggerHelicopter(playerX: number, playerZ: number, opts?: { durationSec?: number; noiseRadius?: number }): void {
    this.heliActive = true;
    this.heliT = 0;
    this.heliStartX = playerX - 180;
    this.heliStartZ = playerZ - 90;
    this.heliDurationSec = opts?.durationSec ?? 16;
    this.heliNoiseRadius = opts?.noiseRadius ?? 95;
    this.heliGroup.visible = true;
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    map: GameMap,
    hitBuilding: (x: number, z: number) => boolean,
    findNearestZombie: (x: number, z: number, maxD: number) => { x: number; z: number; hit: (dmg: number) => void } | null,
    spawnTracer: (ax: number, az: number, bx: number, bz: number) => void,
    alertZombies: (x: number, z: number, r: number) => void,
    animalOpts?: AnimalOpts3D,
  ): void {
    // 1) Update Wildlife (loop6-animals): the pure tick in
    // animals3d.ts — wander / graze / sleep / flee, herd alarm,
    // fawns anchored to their mother, herd adults to the centre.
    // Zombies never hunt animals (B42) — they only scare ones that
    // wander close. The herd centre drifts with the live adults so
    // the anchor follows the herd instead of a stale point.
    const liveZombies = animalOpts?.zombies ?? [];
    const alarms: HerdAlarm3D[] = [];
    for (const a of this.animals) {
      if (!a.alive || a.state !== 'flee' || a.kind === 'rabbit' || !a.fleeThreat) continue;
      alarms.push({ x: a.x, z: a.z, tx: a.fleeThreat.x, tz: a.fleeThreat.z });
    }
    if (this.herdCentre) {
      const c = this.computeHerdCentre();
      if (c) this.herdCentre = c;
    }
    let rIdx = 0, dIdx = 0, fIdx = 0;
    // Đợt 37 dsanimal — bộ đếm slot billboard (song song với rIdx/dIdx/fIdx của mesh 3D).
    // Đợt 39: thêm dslDsIdx (hươu ngủ, hươu + hươu con ngủ chung mesh).
    let rDsIdx = 0, rsDsIdx = 0, dDsIdx = 0, dgDsIdx = 0, fDsIdx = 0, dslDsIdx = 0;
    // Đợt 38 — slot bóng blob (1 mesh chung, đếm theo thú vẽ billboard).
    let blobIdx = 0;
    for (const a of this.animals) {
      if (!a.alive) continue;
      let anchor: { x: number; z: number; radius: number } | undefined;
      if (a.kind === 'fawn' && a.motherId !== undefined) {
        const mother = this.animals.find((m) => m.id === a.motherId && m.alive);
        if (mother) anchor = { x: mother.x, z: mother.z, radius: ANIMALS3D.fawnFollowRadius };
      }
      if (!anchor && a.kind !== 'rabbit' && this.herdCentre) {
        anchor = { x: this.herdCentre.x, z: this.herdCentre.z, radius: ANIMALS3D.herdRadius };
      }
      const fled = tickAnimal3D(a, dt, {
        px: playerX, pz: playerZ,
        zombies: liveZombies,
        zombieIndex: animalOpts?.zombieIndex ?? null,
        isBlocked: (x, z) => hitBuilding(x, z) || insideAnyWater(map, x, z),
        isGrass: (x, z) => isGrassPoint3D(map, x, z),
        isNight: animalOpts?.isNight ?? false,
        noises: animalOpts?.noises ?? [],
        alarms,
        anchor,
      });
      if (fled && animalOpts?.onFled && !this.fledNoticed.has(a.kind)) {
        this.fledNoticed.add(a.kind);
        animalOpts.onFled(a.kind);
      }
      // Pose: graze = head down (pitched forward), sleep = lying on
      // its side, flee/wander = upright with a hop bob.
      const isDeer = a.kind === 'deer';
      const isFawn = a.kind === 'fawn';
      const baseY = isDeer ? 0.6 : isFawn ? 0.34 : 0.28;
      const bob = a.state === 'flee' || a.state === 'wander'
        ? Math.abs(Math.sin(elapsed * 7 + a.phase)) * 0.12 : 0;
      const moving = a.state === 'flee' || a.state === 'wander';
      const yaw = moving ? Math.atan2(a.vx, a.vz) : Math.atan2(Math.sin(a.phase), Math.cos(a.phase));
      // Đợt 37 dsanimal — cờ bật thì thú sống vẽ bằng billboard 2D:
      // pose thể hiện bằng texture (đứng / gặm cỏ / ngủ), KHÔNG xoay
      // quad (shader billboard bỏ qua yaw/pitch/roll của instance).
      // Đợt 39: hươu/hươu con NGỦ có art riêng (deerSleep, hươu con
      // 0,52m = 0,55×) nên không còn giữ mesh 3D roll π/2 cho pose
      // ngủ; xác thú vẽ billboard ở vòng carcass dưới. Thú nào vẽ
      // billboard thì KHÔNG ghi slot 3D (vòng fill dưới giấu slot 3D thừa).
      let dsMesh: THREE.InstancedMesh | null = null;
      let dsKey: DsAnimalKey | null = null;
      let dsIdx = -1;
      let dsHeight: number | undefined;
      if (DSANIMAL_ENABLED) {
        if (a.kind === 'rabbit') {
          if (a.state === 'sleep') { dsKey = 'rabbitSleep'; dsMesh = this.dsRabbitSleepMesh; dsIdx = rsDsIdx++; }
          else { dsKey = 'rabbit'; dsMesh = this.dsRabbitMesh; dsIdx = rDsIdx++; }
        } else if (a.kind === 'deer') {
          if (a.state === 'graze') { dsKey = 'deerGraze'; dsMesh = this.dsDeerGrazeMesh; dsIdx = dgDsIdx++; }
          else if (a.state === 'sleep') { dsKey = 'deerSleep'; dsMesh = this.dsDeerSleepMesh; dsIdx = dslDsIdx++; }
          else { dsKey = 'deer'; dsMesh = this.dsDeerMesh; dsIdx = dDsIdx++; }
        } else if (a.kind === 'fawn') {
          if (a.state === 'graze') { dsKey = 'deerGraze'; dsMesh = this.dsDeerGrazeMesh; dsIdx = dgDsIdx++; dsHeight = 0.6; }
          else if (a.state === 'sleep') { dsKey = 'deerSleep'; dsMesh = this.dsDeerSleepMesh; dsIdx = dslDsIdx++; dsHeight = 0.52; }
          else { dsKey = 'fawn'; dsMesh = this.dsFawnMesh; dsIdx = fDsIdx++; }
        }
      }
      if (dsMesh && dsKey && dsIdx >= 0 && dsIdx < dsMesh.count) {
        setDsAnimalInstance(dsMesh, dsIdx, dsKey, a.x, a.z, bob, dsHeight);
        // Đợt 38 — bóng blob dưới chân thú billboard (bán kính theo loài).
        // Đợt 39: thú ngủ cũng vào nhánh này (billboard) nên bóng theo
        // pose ngủ (nằm ngang — bán kính theo nửa chiều dài thân).
        if (this.dsAnimalBlobMesh && blobIdx < this.dsAnimalBlobMesh.count) {
          const sleeping = a.state === 'sleep';
          const r = sleeping
            ? (a.kind === 'deer' ? 0.55 : a.kind === 'fawn' ? 0.3 : 0.35)
            : (a.kind === 'rabbit' ? 0.35 : a.kind === 'deer' ? 1.0 : 0.6);
          setDsAnimalBlobInstance(this.dsAnimalBlobMesh, blobIdx++, a.x, a.z, r);
        }
      } else {
        if (a.state === 'sleep') {
          this.dummy.position.set(a.x, isDeer ? 0.34 : isFawn ? 0.22 : 0.18, a.z);
          this.dummy.rotation.set(0, yaw, Math.PI / 2);
        } else if (a.state === 'graze') {
          this.dummy.position.set(a.x, baseY - 0.12, a.z);
          this.dummy.rotation.set(0.45, yaw, 0);
        } else {
          this.dummy.position.set(a.x, baseY + bob, a.z);
          this.dummy.rotation.set(0, yaw, 0);
        }
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        if (a.kind === 'rabbit' && rIdx < this.MAX_RABBITS) {
          this.rabbitMesh.setMatrixAt(rIdx++, this.dummy.matrix);
        } else if (a.kind === 'deer' && dIdx < this.MAX_DEER) {
          this.deerMesh.setMatrixAt(dIdx++, this.dummy.matrix);
        } else if (a.kind === 'fawn' && fIdx < this.MAX_FAWNS) {
          this.fawnMesh.setMatrixAt(fIdx++, this.dummy.matrix);
        }
      }
    }
    this.dummy.position.set(0, -50, 0);
    this.dummy.scale.setScalar(0.01);
    this.dummy.updateMatrix();
    while (rIdx < this.MAX_RABBITS) this.rabbitMesh.setMatrixAt(rIdx++, this.dummy.matrix);
    while (dIdx < this.MAX_DEER) this.deerMesh.setMatrixAt(dIdx++, this.dummy.matrix);
    while (fIdx < this.MAX_FAWNS) this.fawnMesh.setMatrixAt(fIdx++, this.dummy.matrix);
    this.rabbitMesh.instanceMatrix.needsUpdate = true;
    this.deerMesh.instanceMatrix.needsUpdate = true;
    this.fawnMesh.instanceMatrix.needsUpdate = true;
    // Carcasses lie flat where the animal fell.
    // Đợt 39 dsanimal — cờ bật thì xác vẽ bằng billboard 2D theo loài
    // (hươu con dùng texture xác hươu thu nhỏ 0,55× = 0,33m), kèm bóng
    // blob; xác nào vẽ billboard thì KHÔNG ghi slot 3D (vòng fill dưới
    // giấu slot 3D thừa). Cờ tắt → hộp 3D cũ như trước.
    let cIdx = 0;
    let dcDsIdx = 0, rcDsIdx = 0;
    for (const c of this.carcasses) {
      if (DSANIMAL_ENABLED) {
        const isRabbit = c.kind === 'rabbit';
        const cMesh = isRabbit ? this.dsRabbitCorpseMesh : this.dsDeerCorpseMesh;
        const cKey: DsAnimalKey = isRabbit ? 'rabbitCorpse' : 'deerCorpse';
        const cHeight = c.kind === 'fawn' ? 0.33 : undefined;
        const used = isRabbit ? rcDsIdx : dcDsIdx;
        if (cMesh && used < cMesh.count) {
          setDsAnimalInstance(cMesh, used, cKey, c.x, c.z, 0, cHeight);
          if (this.dsAnimalBlobMesh && blobIdx < this.dsAnimalBlobMesh.count) {
            const r = isRabbit ? 0.2 : c.kind === 'fawn' ? 0.3 : 0.55;
            setDsAnimalBlobInstance(this.dsAnimalBlobMesh, blobIdx++, c.x, c.z, r);
          }
          if (isRabbit) rcDsIdx++; else dcDsIdx++;
          continue;
        }
        // Hết slot billboard (không xảy ra với cap prune theo loài:
        // thỏ 20 / hươu 10 + hươu con 10): rơi xuống hộp 3D để xác
        // không biến mất hẳn.
      }
      if (cIdx >= this.MAX_CARCASSES) break;
      this.dummy.position.set(c.x, 0.14, c.z);
      this.dummy.rotation.set(0, c.id * 1.7, 0);
      this.dummy.scale.set(1, 0.55, 1);
      this.dummy.updateMatrix();
      this.carcassMesh.setMatrixAt(cIdx++, this.dummy.matrix);
    }
    this.dummy.position.set(0, -50, 0);
    this.dummy.scale.setScalar(0.01);
    this.dummy.updateMatrix();
    while (cIdx < this.MAX_CARCASSES) this.carcassMesh.setMatrixAt(cIdx++, this.dummy.matrix);
    this.carcassMesh.instanceMatrix.needsUpdate = true;
    // Đợt 37 dsanimal — giấu slot billboard thừa + upload (chỉ khi cờ bật).
    // Chạy SAU vòng xác để bộ đếm xác (dcDsIdx/rcDsIdx) và blobIdx đã
    // chốt — giấu thừa 1 lần cho cả thú sống, thú ngủ, xác, blob.
    if (DSANIMAL_ENABLED) {
      const dsFills: [THREE.InstancedMesh | null, number][] = [
        [this.dsRabbitMesh, rDsIdx], [this.dsRabbitSleepMesh, rsDsIdx],
        [this.dsDeerMesh, dDsIdx], [this.dsDeerGrazeMesh, dgDsIdx], [this.dsFawnMesh, fDsIdx],
        [this.dsDeerSleepMesh, dslDsIdx], [this.dsDeerCorpseMesh, dcDsIdx], [this.dsRabbitCorpseMesh, rcDsIdx],
      ];
      for (const [m, used] of dsFills) {
        if (!m) continue;
        for (let i = used; i < m.count; i++) hideDsAnimalInstance(m, i);
        m.instanceMatrix.needsUpdate = true;
      }
      // Đợt 38 — giấu slot bóng blob thừa.
      if (this.dsAnimalBlobMesh) {
        for (let i = blobIdx; i < this.dsAnimalBlobMesh.count; i++) hideDsAnimalBlobInstance(this.dsAnimalBlobMesh, i);
        this.dsAnimalBlobMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 2) Update Allied NPCs (follow player & shoot nearby zombies!)
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.shootCd > 0) n.shootCd -= dt;
      if (n.recruited) {
        const tx = playerX + Math.cos(i * 2.1) * 3.2;
        const tz = playerZ + Math.sin(i * 2.1) * 3.2;
        const dx = tx - n.x, dz = tz - n.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          const sp = Math.min(8.0, d * 2.2);
          const nx = n.x + (dx / d) * sp * dt;
          const nz = n.z + (dz / d) * sp * dt;
          if (!hitBuilding(nx, nz) && !insideAnyWater(map, nx, nz)) {
            n.x = nx; n.z = nz;
            n.yaw = Math.atan2(dx, dz);
          }
        }
        if (n.shootCd <= 0) {
          const zTarget = findNearestZombie(n.x, n.z, 22);
          if (zTarget) {
            n.shootCd = 0.85;
            n.yaw = Math.atan2(zTarget.x - n.x, zTarget.z - n.z);
            spawnTracer(n.x, n.z, zTarget.x, zTarget.z);
            zTarget.hit(32);
          }
        }
      } else {
        // Đợt 16 streetlife — NPC chưa chiêu mộ đi lại quanh điểm hẹn
        // (home) thay vì đứng yên 1 chỗ: tốc độ đi bộ, tới đích thì
        // đứng chờ 2–6 giây rồi đi tiếp (đích deterministic theo
        // (index, step)). Bước nào vướng nhà/nước thì bỏ qua chọn
        // đích khác — NPC không vào nhà, không ra đường lớn (đích
        // luôn trong vòng 4m quanh home).
        if (n.patrolWait > 0) {
          n.patrolWait -= dt;
        } else {
          const dx = n.patrolTx - n.x, dz = n.patrolTz - n.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.3) {
            n.patrolStep++;
            const t = patrolTargetFor(i, n.patrolStep);
            n.patrolTx = n.homeX + t.dx;
            n.patrolTz = n.homeZ + t.dz;
            n.patrolWait = t.waitSec;
          } else {
            const nx2 = n.x + (dx / d) * NPC_PATROL_SPEED * dt;
            const nz2 = n.z + (dz / d) * NPC_PATROL_SPEED * dt;
            if (!hitBuilding(nx2, nz2) && !insideAnyWater(map, nx2, nz2)) {
              n.x = nx2; n.z = nz2;
              n.yaw = Math.atan2(dx, dz);
            } else {
              // Đích kẹt sau nhà/nước: bỏ qua, chọn đích khác ngay.
              n.patrolStep++;
              const t = patrolTargetFor(i, n.patrolStep);
              n.patrolTx = n.homeX + t.dx;
              n.patrolTz = n.homeZ + t.dz;
              n.patrolWait = 0;
            }
          }
        }
      }
      // Mesh theo vị trí thật của NPC — cả recruited (theo người chơi)
      // lẫn chưa recruited (tuần tra quanh home). Trước đợt này dòng
      // này chỉ nằm trong nhánh recruited nên NPC chưa chiêu mộ đứng
      // yên dù x/z có đổi.
      n.mesh.position.set(n.x, 0, n.z);
      n.mesh.rotation.y = n.yaw;
    }

    // 3) Update 3D Helicopter Flyover
    if (this.heliActive) {
      this.heliT += dt;
      const hx = this.heliStartX + this.heliT * 26;
      const hz = this.heliStartZ + this.heliT * 12;
      this.heliGroup.position.set(hx, 26 + Math.sin(elapsed * 2) * 1.2, hz);
      this.heliGroup.rotation.y = Math.atan2(26, 12);
      this.heliRotor.rotation.y += dt * 32;
      if (Math.floor(this.heliT * 2) !== Math.floor((this.heliT - dt) * 2)) {
        alertZombies(hx, hz, this.heliNoiseRadius);
      }
      if (this.heliT > this.heliDurationSec) {
        this.heliActive = false;
        this.heliGroup.visible = false;
      }
    }
  }

  /** Damage animals near (x, z). Returns the kind when one DIES
   *  (the caller shows the butcher hint) — a kill leaves a carcass
   *  on the ground instead of meat straight into the bag (2D: a
   *  wounded animal flees and the corpse appears where it dies;
   *  here the corpse appears where it falls, [E] to butcher). */
  hitAnimalNear(x: number, z: number, radius: number, dmg: number, day = 1): AnimalKind3D | null {
    for (const a of this.animals) {
      if (!a.alive) continue;
      if (Math.hypot(a.x - x, a.z - z) <= radius) {
        a.hp -= dmg;
        if (a.hp <= 0) {
          a.alive = false;
          this.carcasses.push({ id: this.nextCarcassId++, kind: a.kind, x: +a.x.toFixed(1), z: +a.z.toFixed(1), bornDay: day });
          this.carcasses = pruneCarcasses3D(this.carcasses);
          // A dead herd adult no longer anchors the herd.
          if (a.kind === 'deer') this.herdCentre = this.computeHerdCentre();
          return a.kind;
        }
      }
    }
    return null;
  }

  clear(): void {
    while (this.worldGroup.children.length > 0) this.worldGroup.remove(this.worldGroup.children[0]);
    this.animals = [];
    this.carcasses = [];
    this.herdCentre = null;
    this.fledNoticed.clear();
    this.npcs = [];
    this.bunkers = [];
    this.heliActive = false;
    this.heliGroup.visible = false;
    // Đợt 37 dsanimal — giấu hết billboard thú (kẻo khung hình lúc đổi
    // quận còn thấy thú cũ ở vị trí cũ trước khi update() ghi lại).
    // Đợt 39: thêm hươu ngủ + xác hươu/xác thỏ.
    if (DSANIMAL_ENABLED) {
      for (const m of [this.dsRabbitMesh, this.dsRabbitSleepMesh, this.dsDeerMesh, this.dsDeerGrazeMesh, this.dsFawnMesh, this.dsDeerSleepMesh, this.dsDeerCorpseMesh, this.dsRabbitCorpseMesh]) {
        if (!m) continue;
        for (let i = 0; i < m.count; i++) hideDsAnimalInstance(m, i);
        m.instanceMatrix.needsUpdate = true;
      }
      // Đợt 38 — giấu hết bóng blob thú.
      if (this.dsAnimalBlobMesh) {
        for (let i = 0; i < this.dsAnimalBlobMesh.count; i++) hideDsAnimalBlobInstance(this.dsAnimalBlobMesh, i);
        this.dsAnimalBlobMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}

// --- Bunker [E] entry (S6c1) -------------------------------------------------
// S6c1: entry 'bunker' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerBunkerInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryBunkerInteract() cũ ở main3d.ts.
// Logic giữ nguyên: hầm chưa lục trong 4.5m thì [E] khám phá — +1
// huyết thanh (tối đa 3) + đạn/thuốc/sách; hầm đầu tiên còn có 1
// radio cầm tay + 2 pin AA. Mọi thứ main3d sở hữu (danh sách hầm,
// huyết thanh, radio hầm, túi đồ) đi qua BunkerInteractHost gắn
// trên InteractCtx — entry không import main3d, không chạm DOM
// (visual hầm vẫn do LivingWorld3D giữ như cũ).

/** Những gì logic khám phá hầm cần từ thế giới game — main3d bind
 *  1 lần ở boot (bunkerHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy tryBunkerInteract3D mà không cần browser. */
export interface BunkerInteractHost {
  /** Hầm chưa lục gần nhất trong 4.5m (theo thứ tự spawn, như find cũ). */
  nearestBunker(x: number, z: number): Bunker3D | null;
  /** Huyết thanh Knox-26 hiện có (deep.serum). */
  serum(): number;
  setSerum(n: number): void;
  /** Hầm đầu tiên đã cho radio cầm tay chưa (radio.bunkerTaken). */
  bunkerRadioTaken(): boolean;
  setBunkerRadioTaken(): void;
  addItem(id: string, qty: number): void;
  chime(): void;
  toast(msg: string): void;
  /** Đồng bộ HUD + lưu game sau khi lục hầm. */
  persist(): void;
}

/** Hành động [E] của hầm trú — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi khám phá 1 hầm; false
 *  khi không có hầm chưa lục ở đây. */
export function tryBunkerInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.bunker;
  if (!host) return false;
  const bk = host.nearestBunker(ctx.px, ctx.pz);
  if (!bk) return false;
  bk.looted = true;
  const serum = Math.min(3, host.serum() + 1);
  host.setSerum(serum);
  host.addItem('ammo9', 15);
  host.addItem('antibiotic', 1);
  host.addItem('skill_book', 1);
  // loop2-radio: hầm trú đầu tiên khám phá còn có 1 radio cầm
  // tay + 2 pin AA (radio cố định thứ hai, ngoài đồn công an).
  if (!host.bunkerRadioTaken()) {
    host.setBunkerRadioTaken();
    if (ctx.countItem('radio') <= 0) host.addItem('radio', 1);
    host.addItem('battery', 2);
    host.toast('📻 Trong hầm còn 1 Radio cầm tay + 2 Pin AA!');
  }
  host.chime();
  host.toast(serum >= 3 ? '🏆 ĐỦ 3/3 HUYẾT THANH KNOX-26! Đã cứu Hà Nội 2026!' : `🧪 ${bk.name}: +1 Huyết thanh (${serum}/3)`);
  host.persist();
  return true;
}

/** Đăng ký entry 'bunker' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 20, radius 4.5, group 'shelter' — giữ nguyên thứ tự
 *  thật (sau chó 15, trước radio đồn 25). */
export function registerBunkerInteracts(): void {
  registerInteract({
    id: 'bunker', priority: 20, group: 'shelter', radius: 4.5,
    find: (ctx) => {
      const host = ctx.bunker;
      if (!host) return null;
      const b = host.nearestBunker(ctx.px, ctx.pz);
      if (!b) return null;
      return { id: `bunker:${b.name}`, dist: Math.hypot(b.x - ctx.px, b.z - ctx.pz), data: b };
    },
    prompt: (_t, ctx) => {
      const b = ctx.bunker?.nearestBunker(ctx.px, ctx.pz);
      return b ? `🧪 [E] Khám phá ${b.name}` : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryBunkerInteract3D(ctx); },
  });
}

// --- Hourly (S7): trực thăng — block 4 của runHourlyTick --------------
// 14:00 (ngày >= 2, hash 35%/ngày) trực thăng cứu hộ bay qua; ~50%
// các đợt trực thăng thả 1 thùng tiếp tế (lịch hash theo ngày).
// Trực thăng đón của chiến dịch thoát DÙNG CHUNG hình ảnh + tiếng
// ồn nhưng KHÔNG đụng lịch thả hàng: thả hàng chỉ ở block này.
export interface HeliHourlyHost {
  heliActive(): boolean;
  triggerHeli(x: number, z: number, durationSec: number, noiseRadius: number): void;
  dropSupplyCrate(): void;
}

export function registerHelicopterHourly(): void {
  onHour((ctx) => {
    const h = ctx.heli; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (day >= 2 && curHr === 14 && !h.heliActive() && heliWillFly(day)) {
      h.triggerHeli(ctx.px, ctx.pz, RADIO3D.heliDurationSec, RADIO3D.heliNoiseRadius);
      ctx.toast('🚁 TRỰC THĂNG CỨU HỘ ĐANG BAY QUA! Tiếng ồn cực lớn — zombie khắp nơi sẽ kéo về phía bạn!');
      // loop5-supplydrop: ~50% các đợt trực thăng thả 1 thùng tiếp
      // tế (lịch hash theo ngày — đài đã cảnh báo trước 1 ngày).
      if (supplyDropWillHappen(day)) h.dropSupplyCrate();
    }
  }, { id: 'helicopter' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `lootedBunkers` + `recruitedNpcs` (chỉ số hầm đã lục /
// NPC đã chiêu mộ, theo thứ tự spawn của quận) sống ở đây, đăng ký
// ở boot trong main3d.ts (registerWorldFlagsSave) — thay cho payload
// inline trong saveGame + khối restore trong loadZone.
export interface WorldFlagsSaveHost {
  bunkers(): { looted: boolean }[];
  npcs(): { recruited: boolean }[];
}
export function registerWorldFlagsSave(): void {
  registerSaveFragment({
    id: 'worldFlags', keys: ['lootedBunkers', 'recruitedNpcs'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.worldFlags!;
      return {
        lootedBunkers: h.bunkers().map((b, i) => (b.looted ? i : -1)).filter((i) => i >= 0),
        recruitedNpcs: h.npcs().map((n, i) => (n.recruited ? i : -1)).filter((i) => i >= 0),
      };
    },
    restore: (data, ctx) => {
      const h = ctx.worldFlags!;
      if (Array.isArray(data.lootedBunkers)) for (const bi of data.lootedBunkers) if (h.bunkers()[Number(bi)]) h.bunkers()[Number(bi)].looted = true;
      if (Array.isArray(data.recruitedNpcs)) for (const ni of data.recruitedNpcs) if (h.npcs()[Number(ni)]) h.npcs()[Number(ni)].recruited = true;
    },
  });
}
