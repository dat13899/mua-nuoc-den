// 3D Drivable Hanoi Vehicles (Cars & Motorbikes) for the WebGL 3D Survival Game.
//
// Đợt 2 loop2-vehicles — tình trạng xe sâu theo Zomboid vanilla:
// mỗi xe có thân / động cơ / ắc-quy / lốp (0-100), chìa khóa (60% xe
// spawn có chìa, 40% phải kích điện), cốp chứa đồ, khói khi hỏng nặng.
// Logic thuần nằm trong file này để node unit-check được
// (scripts/check_vehicles3d.mjs); phần mesh three.js chỉ là vỏ hiển thị.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { insideAnyWater } from '../zombies';

/** Một món đồ trong cốp xe — cùng hình dạng với InvStack của main3d
 *  nhưng khai báo ở đây để module này không phụ thuộc main3d. */
export interface TrunkItem {
  id: string;
  qty: number;
}

export type VehiclePart = 'body' | 'engine' | 'battery' | 'tires';

export interface Vehicle3D {
  id: number;
  kind: 'car' | 'motorbike';
  name: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  fuel: number;
  maxFuel: number;
  group: THREE.Group;
  headlight: THREE.SpotLight | null;
  /** Tình trạng từng bộ phận, 0-100 (loop2-vehicles). */
  body: number;
  engine: number;
  battery: number;
  tires: number;
  /** 60% xe spawn có chìa — lái như cũ; 40% còn lại phải kích điện. */
  hasKey: boolean;
  /** Đã kích điện thành công (xe không chìa vẫn lái được sau đó). */
  hotwired: boolean;
  /** Động cơ chết máy giữa đường — phải nổ máy lại (tốn ắc-quy). */
  engineOff: boolean;
  /** Đồ cất trong cốp (lưu trong save). */
  trunk: TrunkItem[];
  /** Cụm khói hiện khi thân < 30 (hỏng nặng). */
  smoke: THREE.Group | null;
}

/** Dạng lưu save của một xe — khớp theo chỉ số trong mảng vehicles
 *  (thứ tự spawn xác định theo map nên load theo index là đủ). */
export interface VehicleSave {
  body: number;
  engine: number;
  battery: number;
  tires: number;
  hasKey: boolean;
  hotwired: boolean;
  fuel: number;
  trunk: TrunkItem[];
}

export const VEHICLES3D = {
  /** Nổ máy tốn ắc-quy mỗi lần. */
  startBatteryCost: 5,
  /** Ắc-quy sạc lại khi đang chạy (điểm / giây chạy). Một lần nổ máy
   *  (~5 điểm) được bù lại sau ~35 giây lái. */
  batteryChargePerSec: 0.15,
  /** Động cơ < ngưỡng này thì tốc độ giảm + có tỉ lệ chết máy. */
  engineWeakBelow: 30,
  /** Tỉ lệ chết máy mỗi giây ở động cơ yếu nhất (engine = 0 không nổ
   *  được nên thực tế tối đa ở engine ~1: ~1,5%/giây ≈ 60%/phút). */
  stallPerSecAtWorst: 0.015,
  /** Lốp < ngưỡng này thì tốc độ tối đa giảm mạnh. */
  tiresBadBelow: 25,
  /** Lốp mòn theo quãng đường (điểm / km) + mỗi con zombie cán qua. */
  tireWearPerKm: 2,
  tireWearPerZombie: 1.5,
  /** Mỗi con zombie cán qua trừ thân xe. */
  bodyDamagePerZombie: 2,
  /** Thân < ngưỡng này là "hỏng nặng": bốc khói + tốc độ giảm. */
  heavyDamageBelow: 30,
  /** Sửa xe: 1 phế liệu = +10 điểm bộ phận. */
  repairPerScrap: 10,
  /** Thay ắc-quy mới: tốn phế liệu, ắc-quy về 100. */
  batteryReplaceScrap: 2,
  /** Yêu cầu kỹ năng Cơ khí tối thiểu để sửa từng bộ phận. */
  repairMinLevel: { body: 1, engine: 2, battery: 1, tires: 1 } as Record<VehiclePart, number>,
  /** XP Cơ khí mỗi lần sửa / thay ắc-quy / kích điện thành công. */
  repairXp: 15,
  batteryReplaceXp: 25,
  hotwireXp: 25,
  /** Kích điện: tỉ lệ cơ bản + mỗi cấp Cơ khí + bonus nghề thợ cơ khí. */
  hotwireBaseChance: 0.2,
  hotwirePerMechLevel: 0.15,
  hotwireMechanicBonus: 0.2,
  hotwireMaxChance: 0.95,
  /** Tỉ lệ xe spawn có chìa khóa (60% — lái như cũ, không đổi). */
  spawnHasKeyChance: 0.6,
  /** Cốp xe: ô tô 30kg, xe máy 15kg. */
  trunkCapacityKg: { car: 30, motorbike: 15 } as Record<Vehicle3D['kind'], number>,
} as const;

export const VEHICLE_PART_LABEL: Record<VehiclePart, string> = {
  body: 'Thân xe',
  engine: 'Động cơ',
  battery: 'Ắc-quy',
  tires: 'Lốp xe',
};

/** Kẹp 0-100, KHÔNG làm tròn — các tick liên tục (sạc ắc-quy
 *  +0,15/giây, mòn lốp theo mét) sẽ bị nuốt mất nếu làm tròn mỗi
 *  lần; làm tròn chỉ ở lúc spawn (rollVehicleCondition) và save. */
export function clampCond(v: number): number {
  return Math.max(0, Math.min(100, v));
}

/**
 * Tung tình trạng xe lúc spawn — xe cũ nát nhiều, xe tốt hiếm
 * (đúng vanilla: bãi xe Hà Nội 2026 toàn xe cũ).
 * Tầng: 50% nát (25-60), 35% trung bình (55-85), 15% tốt (80-100);
 * ắc-quy thường yếu hơn các bộ phận khác.
 */
export function rollVehicleCondition(rand: () => number = Math.random): {
  body: number;
  engine: number;
  battery: number;
  tires: number;
  hasKey: boolean;
} {
  const tier = rand();
  const lo = tier < 0.5 ? 25 : tier < 0.85 ? 55 : 80;
  const hi = tier < 0.5 ? 60 : tier < 0.85 ? 85 : 100;
  const roll = () => Math.round(clampCond(lo + rand() * (hi - lo)));
  return {
    body: roll(),
    engine: roll(),
    tires: roll(),
    // Ắc-quy hay chết trước nhất trong xe bỏ hoang.
    battery: Math.round(clampCond(lo + rand() * (hi - lo) - 15)),
    hasKey: rand() < VEHICLES3D.spawnHasKeyChance,
  };
}

/** Hệ số tốc độ tối đa theo tình trạng xe (nhân với tốc độ gốc). */
export function maxSpeedFactor(v: Pick<Vehicle3D, 'body' | 'engine' | 'tires'>): number {
  let f = 1;
  if (v.engine < VEHICLES3D.engineWeakBelow) {
    f *= 0.55 + 0.45 * (v.engine / VEHICLES3D.engineWeakBelow);
  }
  if (v.tires < VEHICLES3D.tiresBadBelow) f *= 0.55;
  else if (v.tires < 50) f *= 0.85;
  if (v.body < VEHICLES3D.heavyDamageBelow) f *= 0.7;
  return f;
}

export function maxSpeedFor(v: Pick<Vehicle3D, 'body' | 'engine' | 'tires'>, baseMax: number): number {
  return baseMax * maxSpeedFactor(v);
}

/** Xe hỏng hẳn không lái được: động cơ 0 hoặc thân nát 0. */
export function isVehicleDead(v: Pick<Vehicle3D, 'body' | 'engine'>): boolean {
  return v.engine <= 0 || v.body <= 0;
}

export function isHeavilyDamaged(v: Pick<Vehicle3D, 'body'>): boolean {
  return v.body > 0 && v.body < VEHICLES3D.heavyDamageBelow;
}

/** Xe có lái được ngay không (còn chìa / đã kích điện trước đó). */
export function needsHotwire(v: Pick<Vehicle3D, 'hasKey' | 'hotwired'>): boolean {
  return !v.hasKey && !v.hotwired;
}

/**
 * Nổ máy: tốn 5 ắc-quy. Trả false khi động cơ chết (0) hoặc ắc-quy
 * cạn (0) — xe không nổ được, phải sửa / thay ắc-quy trước.
 */
export function startEngine(v: Pick<Vehicle3D, 'engine' | 'battery'> & { engineOff: boolean }): boolean {
  if (v.engine <= 0 || v.battery <= 0) return false;
  v.battery = clampCond(v.battery - VEHICLES3D.startBatteryCost);
  v.engineOff = false;
  return true;
}

/** Tỉ lệ chết máy mỗi giây khi động cơ yếu (< 30). */
export function stallChancePerSec(engine: number): number {
  if (engine >= VEHICLES3D.engineWeakBelow || engine <= 0) return 0;
  return ((VEHICLES3D.engineWeakBelow - engine) / VEHICLES3D.engineWeakBelow)
    * VEHICLES3D.stallPerSecAtWorst;
}

/** Tung chết máy cho một tick lái dài `dt` giây. */
export function stallRoll(engine: number, dt: number, rand: () => number = Math.random): boolean {
  const p = stallChancePerSec(engine) * dt;
  return p > 0 && rand() < p;
}

/** Sạc ắc-quy dần trong lúc chạy (chỉ gọi khi xe đang lăn bánh). */
export function rechargeBattery(v: Pick<Vehicle3D, 'battery'>, dt: number): void {
  v.battery = clampCond(v.battery + VEHICLES3D.batteryChargePerSec * dt);
}

/** Lốp mòn theo quãng đường đã chạy (mét). */
export function wearTiresByDistance(v: Pick<Vehicle3D, 'tires'>, meters: number): void {
  if (meters <= 0) return;
  v.tires = clampCond(v.tires - (meters / 1000) * VEHICLES3D.tireWearPerKm);
}

/** Cán một con zombie: trừ 2 thân xe + mòn lốp. Trả về thân xe còn lại. */
export function runOverZombie(v: Pick<Vehicle3D, 'body' | 'tires'>): number {
  v.body = clampCond(v.body - VEHICLES3D.bodyDamagePerZombie);
  v.tires = clampCond(v.tires - VEHICLES3D.tireWearPerZombie);
  return v.body;
}

export interface RepairResult {
  ok: boolean;
  reason?: string;
  scrapUsed: number;
  xp: number;
}

/**
 * Sửa một bộ phận: 1 phế liệu = +10 điểm, cần cấp Cơ khí tối thiểu
 * (ắc-quy/lốp/thân ≥ 1, động cơ ≥ 2). Trả về số phế liệu đã dùng.
 */
export function repairPart(
  v: Vehicle3D,
  part: VehiclePart,
  mechLevel: number,
  scrapCount: number,
): RepairResult {
  if (v[part] >= 100) return { ok: false, reason: 'Bộ phận đã ở 100% — không cần sửa.', scrapUsed: 0, xp: 0 };
  const need = VEHICLES3D.repairMinLevel[part];
  if (mechLevel < need) {
    return { ok: false, reason: `Cần Cơ khí cấp ${need} để sửa ${VEHICLE_PART_LABEL[part]} (đang cấp ${mechLevel}).`, scrapUsed: 0, xp: 0 };
  }
  if (scrapCount < 1) return { ok: false, reason: 'Cần 1 Phế liệu để sửa (+10 điểm).', scrapUsed: 0, xp: 0 };
  v[part] = clampCond(v[part] + VEHICLES3D.repairPerScrap);
  return { ok: true, scrapUsed: 1, xp: VEHICLES3D.repairXp };
}

/**
 * Thay ắc-quy mới: tốn 2 phế liệu + Cơ khí 1, ắc-quy về 100.
 * Dùng khi ắc-quy cạn (0) không nổ máy được — sửa lẻ +10/scrap
 * vẫn được nhưng thay mới nhanh hơn hẳn.
 */
export function replaceBattery(v: Vehicle3D, mechLevel: number, scrapCount: number): RepairResult {
  if (v.battery >= 100) return { ok: false, reason: 'Ắc-quy đã đầy 100% — không cần thay.', scrapUsed: 0, xp: 0 };
  if (mechLevel < 1) return { ok: false, reason: 'Cần Cơ khí cấp 1 để thay ắc-quy.', scrapUsed: 0, xp: 0 };
  if (scrapCount < VEHICLES3D.batteryReplaceScrap) {
    return { ok: false, reason: `Thay ắc-quy cần ${VEHICLES3D.batteryReplaceScrap} Phế liệu (đang có ${scrapCount}).`, scrapUsed: 0, xp: 0 };
  }
  v.battery = 100;
  return { ok: true, scrapUsed: VEHICLES3D.batteryReplaceScrap, xp: VEHICLES3D.batteryReplaceXp };
}

/** Tỉ lệ kích điện thành công: 20% + 15%/cấp Cơ khí (+20% nghề thợ cơ khí), trần 95%. */
export function hotwireChance(mechLevel: number, isMechanic: boolean): number {
  return Math.min(
    VEHICLES3D.hotwireMaxChance,
    VEHICLES3D.hotwireBaseChance
      + VEHICLES3D.hotwirePerMechLevel * mechLevel
      + (isMechanic ? VEHICLES3D.hotwireMechanicBonus : 0),
  );
}

/** Một lần kích điện: thành công thì xe lái được từ đó về sau. */
export function attemptHotwire(
  v: Pick<Vehicle3D, 'hasKey' | 'hotwired'> & { hotwired: boolean },
  mechLevel: number,
  isMechanic: boolean,
  rand: () => number = Math.random,
): boolean {
  if (v.hasKey || v.hotwired) return true;
  const ok = rand() < hotwireChance(mechLevel, isMechanic);
  if (ok) v.hotwired = true;
  return ok;
}

// --- Cốp xe ---------------------------------------------------------------
export function trunkCapacityKg(kind: Vehicle3D['kind']): number {
  return VEHICLES3D.trunkCapacityKg[kind];
}

export function trunkWeight(items: TrunkItem[], weightOf: (id: string) => number): number {
  return items.reduce((s, it) => s + weightOf(it.id) * it.qty, 0);
}

/** Cất đồ vào cốp: đủ chỗ mới nhận (không tạo đồ, không quá tải). */
export function trunkAdd(
  items: TrunkItem[],
  kind: Vehicle3D['kind'],
  id: string,
  qty: number,
  weightOf: (id: string) => number,
): boolean {
  if (qty <= 0) return false;
  if (trunkWeight(items, weightOf) + weightOf(id) * qty > trunkCapacityKg(kind) + 0.01) return false;
  const ex = items.find((it) => it.id === id);
  if (ex) ex.qty += qty;
  else items.push({ id, qty });
  return true;
}

/** Lấy đồ ra khỏi cốp: chỉ lấy được số lượng đang có. */
export function trunkRemove(items: TrunkItem[], id: string, qty: number): boolean {
  const idx = items.findIndex((it) => it.id === id);
  if (idx < 0 || items[idx].qty < qty || qty <= 0) return false;
  items[idx].qty -= qty;
  if (items[idx].qty <= 0) items.splice(idx, 1);
  return true;
}

const CAR_COLORS = [0x3b6ea5, 0xc0392b, 0x2c3e50, 0xd4ac0d, 0x2e7d52, 0xe8ecee];
const BIKE_COLORS = [0xb03a2e, 0x1f618d, 0x273746, 0x1e8449, 0xd68910];

function buildCarMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.72, 4.1),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  body.position.y = 0.64;
  body.castShadow = true;
  body.receiveShadow = true;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.62, 2.0),
    new THREE.MeshLambertMaterial({ color: 0x26323e }),
  );
  cabin.position.set(0, 1.24, -0.15);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.1, 1.88),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  roof.position.set(0, 1.56, -0.15);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1c1e });
  for (const [wx, wz] of [[-0.95, 1.25], [0.95, 1.25], [-0.95, -1.25], [0.95, -1.25]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.34, wz);
    g.add(w);
  }
  // Headlight glow blocks
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff4b8 });
  for (const hx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), hlMat);
    hl.position.set(hx, 0.7, 2.06);
    g.add(hl);
  }
  g.add(body, cabin, roof);
  return g;
}

function buildMotorbikeMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.56, 1.85),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  frame.position.y = 0.64;
  frame.castShadow = true;
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.18, 0.78),
    new THREE.MeshLambertMaterial({ color: 0x222222 }),
  );
  seat.position.set(0, 0.96, -0.2);
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.1, 0.12),
    new THREE.MeshLambertMaterial({ color: 0x888c90 }),
  );
  handle.position.set(0, 1.12, 0.56);
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.14, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1c1e });
  for (const wz of [0.68, -0.68]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(0, 0.3, wz);
    g.add(w);
  }
  g.add(frame, seat, handle);
  return g;
}

/** Cụm khói đen bốc lên khi xe hỏng nặng (thân < 30) — 3 quả cầu
 *  mờ chồng nhau phía trên nắp capo, không cần texture. */
function buildSmokeGroup(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a, transparent: true, opacity: 0.55 });
  const spots: [number, number, number, number][] = [
    [0, 1.9, 0.9, 0.42], [-0.3, 2.35, 0.9, 0.55], [0.25, 2.8, 0.85, 0.65],
  ];
  for (const [x, y, z, r] of spots) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
    s.position.set(x, y, z);
    g.add(s);
  }
  g.visible = false;
  return g;
}

export class Vehicle3DManager {
  public vehicles: Vehicle3D[] = [];
  private container = new THREE.Group();

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.container);
  }

  spawnForMap(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
  ): void {
    this.clear();
    let id = 0;

    // Guarantee 1 motorbike + 1 car near spawn so the player can test driving immediately!
    const tryAdd = (x: number, z: number, yaw: number, kind: 'car' | 'motorbike', starter = false): boolean => {
      if (insideAnyWater(map, x, z) || hitBuilding(x, z)) return false;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) return false;
      const col = kind === 'car' ? CAR_COLORS[id % CAR_COLORS.length] : BIKE_COLORS[id % BIKE_COLORS.length];
      const group = kind === 'car' ? buildCarMesh(col) : buildMotorbikeMesh(col);
      group.position.set(x, 0.14, z);
      group.rotation.y = yaw;
      const smoke = buildSmokeGroup();
      group.add(smoke);
      this.container.add(group);
      // Xe khởi đầu gần chỗ spawn luôn có chìa + tình trạng khá để
      // người chơi làm quen lái xe ngay; xe rải rác thì tung ngẫu nhiên.
      const cond = starter
        ? { body: 70, engine: 75, battery: 80, tires: 70, hasKey: true }
        : rollVehicleCondition();
      this.vehicles.push({
        id: id++,
        kind,
        name: kind === 'car' ? 'Ô tô VinFast VF' : 'Xe máy Honda SH',
        x,
        z,
        yaw,
        speed: 0,
        fuel: kind === 'car' ? 65 : 80,
        maxFuel: 100,
        group,
        headlight: null,
        body: cond.body,
        engine: cond.engine,
        battery: cond.battery,
        tires: cond.tires,
        hasKey: cond.hasKey,
        hotwired: false,
        engineOff: false,
        trunk: [],
        smoke,
      });
      return true;
    };

    // Place starter motorbike right near spawn (6-18m away) so player sees it immediately!
    let placedStarter = false;
    for (const r of map.roads) {
      if (r.w < 6 || r.pts.length < 2) continue;
      for (let pi = 0; pi < r.pts.length - 1; pi++) {
        const [ax, az] = r.pts[pi];
        const [bx, bz] = r.pts[pi + 1];
        const d = Math.hypot(ax - playerX, az - playerZ);
        if (d > 5 && d < 22) {
          const yaw = Math.atan2(bx - ax, bz - az);
          if (tryAdd(ax, az, yaw, 'motorbike', true)) { placedStarter = true; break; }
        }
      }
      if (placedStarter) break;
    }
    if (!placedStarter) {
      tryAdd(playerX + 4.5, playerZ + 3.5, 0.5, 'motorbike', true);
    }

    // Scatter 20 cars & motorbikes across major roads
    for (let i = 0; i < map.roads.length && this.vehicles.length < 22; i += Math.max(1, Math.floor(map.roads.length / 26))) {
      const r = map.roads[i];
      if (r.w < 6 || r.pts.length < 2) continue;
      const [ax, az] = r.pts[0];
      const [bx, bz] = r.pts[1];
      const yaw = Math.atan2(bx - ax, bz - az);
      tryAdd(ax, az, yaw, this.vehicles.length % 2 === 0 ? 'car' : 'motorbike');
    }
  }

  /** Hiện / ẩn khói theo thân xe (gọi sau spawn, sau khi cán zombie,
   *  sau khi sửa thân). */
  refreshSmoke(v: Vehicle3D): void {
    if (v.smoke) v.smoke.visible = isHeavilyDamaged(v);
  }

  findNearest(x: number, z: number, maxDist = 4.2): Vehicle3D | null {
    let best: Vehicle3D | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  /** Save: tình trạng + chìa + cốp từng xe (field `vehicles`). */
  serialize(): VehicleSave[] {
    return this.vehicles.map((v) => ({
      body: Math.round(v.body),
      engine: Math.round(v.engine),
      battery: Math.round(v.battery),
      tires: Math.round(v.tires),
      hasKey: v.hasKey,
      hotwired: v.hotwired,
      fuel: Math.round(v.fuel),
      trunk: v.trunk.map((t) => ({ id: t.id, qty: t.qty })),
    }));
  }

  /** Load: khớp theo chỉ số spawn (thứ tự spawn xác định theo map).
   *  Save cũ không có `vehicles` thì giữ tình trạng vừa spawn. */
  applySave(saves: unknown): void {
    if (!Array.isArray(saves)) return;
    for (let i = 0; i < saves.length && i < this.vehicles.length; i++) {
      const s = saves[i] as Partial<VehicleSave>;
      if (!s || typeof s !== 'object') continue;
      const v = this.vehicles[i];
      if (typeof s.body === 'number') v.body = clampCond(s.body);
      if (typeof s.engine === 'number') v.engine = clampCond(s.engine);
      if (typeof s.battery === 'number') v.battery = clampCond(s.battery);
      if (typeof s.tires === 'number') v.tires = clampCond(s.tires);
      if (typeof s.hasKey === 'boolean') v.hasKey = s.hasKey;
      if (typeof s.hotwired === 'boolean') v.hotwired = s.hotwired;
      if (typeof s.fuel === 'number') v.fuel = Math.max(0, Math.min(v.maxFuel, s.fuel));
      if (Array.isArray(s.trunk)) {
        v.trunk = (s.trunk as TrunkItem[])
          .filter((t) => t && typeof t.id === 'string' && Number.isFinite(t.qty) && t.qty > 0)
          .map((t) => ({ id: t.id, qty: Math.floor(t.qty) }));
      }
      this.refreshSmoke(v);
    }
  }

  clear(): void {
    while (this.container.children.length > 0) {
      const c = this.container.children[0];
      this.container.remove(c);
    }
    this.vehicles = [];
  }
}
