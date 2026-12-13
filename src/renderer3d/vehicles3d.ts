// 3D Drivable Hanoi Vehicles (Cars & Motorbikes) for the WebGL 3D Survival Game.
//
// Đợt 2 loop2-vehicles — tình trạng xe sâu theo Zomboid vanilla:
// mỗi xe có thân / động cơ / ắc-quy / lốp (0-100), chìa khóa (60% xe
// spawn có chìa, 40% phải kích điện), cốp chứa đồ, khói khi hỏng nặng.
// feat-carparts (đợt 5): thêm 3 bộ phận nữa — bình xăng / phanh / đèn
// pha (0-100), sửa bằng phụ tùng thật (carparts3d.ts): lốp 0 = xe
// chết hẳn (không lốp thì không lái được, đúng Zomboid), bình nứt
// thì rò xăng theo giờ, đèn hỏng thì tắt/mờ cụm đèn phát sáng.
// Logic thuần nằm trong file này để node unit-check được
// (scripts/check_vehicles3d.mjs); phần mesh three.js chỉ là vỏ hiển thị.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { insideAnyWater } from '../zombies';
import { glowOpacity } from './carparts3d';
import { DSCAR_ENABLED } from './dscar3d';
import { DSMOTORBIKE_ENABLED } from './dsmotorbike3d';
import { DSBICYCLE_ENABLED } from './dsbicycle3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Một món đồ trong cốp xe — cùng hình dạng với InvStack của main3d
 *  nhưng khai báo ở đây để module này không phụ thuộc main3d. */
export interface TrunkItem {
  id: string;
  qty: number;
}

export type VehiclePart = 'body' | 'engine' | 'battery' | 'tires' | 'tank' | 'brakes' | 'lights';

export interface Vehicle3D {
  id: number;
  kind: 'car' | 'motorbike' | 'bicycle' | 'truck';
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
  /** feat-carparts: bình xăng / phanh / đèn pha (0-100). Xe đạp
   *  không có 3 bộ phận này — giữ 100 để mọi công thức chung
   *  (maxSpeed, rò xăng, phanh) không bị ảnh hưởng. */
  tank: number;
  brakes: number;
  lights: number;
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
  /** Đợt 42 dscar / đợt 43 dsmotorbike / đợt 48 dsbicycle — màu thân
   *  xe (1 trong CAR_COLORS / BIKE_COLORS / BICYCLE_COLORS theo
   *  kind): billboard DS tint theo màu này. */
  colorHex: number;
  /** Material cụm đèn pha (chỉ ô tô có — buildCarMesh) để
   *  refreshLights() tắt/mờ khi đèn hỏng (feat-carparts). */
  headlightGlow: THREE.MeshBasicMaterial | null;
}

/** Dạng lưu save của một xe — khớp theo chỉ số trong mảng vehicles
 *  (thứ tự spawn xác định theo map nên load theo index là đủ). */
export interface VehicleSave {
  body: number;
  engine: number;
  battery: number;
  tires: number;
  /** feat-carparts: save cũ thiếu 3 field này thì xe về 60 mặc định
   *  (applySave), không bump v5. */
  tank?: number;
  brakes?: number;
  lights?: number;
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
  repairMinLevel: { body: 1, engine: 2, battery: 1, tires: 1, tank: 2, brakes: 2, lights: 1 } as Record<VehiclePart, number>,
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
  /** Cốp xe: ô tô 30kg, xe máy 15kg, giỏ xe đạp 5kg, xe tải 80kg
   *  (bảng 2D cũ src/vehicles.ts CAR_TYPES truck trunkKg 80). */
  trunkCapacityKg: { car: 30, motorbike: 15, bicycle: 5, truck: 80 } as Record<Vehicle3D['kind'], number>,
} as const;

/** Xe đạp Phượng Hoàng (loop4-bicycle) — phương tiện mới rất Hà Nội,
 *  CHƯA CÓ trong Zomboid vanilla: im lặng, không tốn xăng, đạp bằng
 *  sức người. Tốc độ trong game: đi bộ 7,8 · xe đạp 15 (≈ gấp đôi
 *  đi bộ, hiển thị ~18 km/h) · xe máy 24 · ô tô 20. */
export const BICYCLE3D = {
  /** Tốc độ tối đa (đơn vị game/giây) — gấp đôi đi bộ, chậm hơn xe máy rõ rệt. */
  maxSpeed: 15,
  /** Hiển thị km/h = tốc độ game × hệ số này (15 → ~18 km/h). */
  kmhFactor: 1.2,
  /** Đạp hết tốc tốn 6 thể lực/giây (chạy bộ tốn 17/s, đi bộ hồi 11/s). */
  pedalStaminaPerSec: 6,
  /** Hết thể lực (0) thì chỉ đạp được nhanh như đi bộ. */
  exhaustedMaxSpeed: 7.8,
  /** Lùi xe đạp tối đa (đơn vị game/giây). */
  reverseMax: 4,
  /** Gia tốc đạp (đơn vị/giây²) — lên tốc chậm hơn xe máy (24). */
  accel: 18,
  /** Độ ồn khi đạp: 0m — im lặng, không kéo zombie tới. */
  noiseRadiusM: 0,
  /** Cán zombie cần tốc độ tối thiểu (xe máy/ô tô chỉ cần 5,5). */
  runOverMinSpeed: 8,
  /** Cán zombie trừ 3 khung (khung xe đạp nhẹ, yếu hơn xe máy trừ 2). */
  bodyDamagePerZombie: 3,
  /** Giỏ xe đạp chứa 5kg. */
  trunkKg: 5,
} as const;

export const VEHICLE_PART_LABEL: Record<VehiclePart, string> = {
  body: 'Thân xe',
  engine: 'Động cơ',
  battery: 'Ắc-quy',
  tires: 'Lốp xe',
  tank: 'Bình xăng',
  brakes: 'Phanh',
  lights: 'Đèn pha',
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
  tank: number;
  brakes: number;
  lights: number;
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
    // feat-carparts: 3 bộ phận mới tung cùng tầng với xe.
    tank: roll(),
    brakes: roll(),
    lights: roll(),
    // Ắc-quy hay chết trước nhất trong xe bỏ hoang.
    battery: Math.round(clampCond(lo + rand() * (hi - lo) - 15)),
    hasKey: rand() < VEHICLES3D.spawnHasKeyChance,
  };
}

/**
 * Tung xăng lúc xe spawn theo loại xe (vanilla: bình ngẫu nhiên).
 * Xe khởi đầu gần chỗ spawn giữ mức cao như cũ để người chơi làm
 * quen lái xe ngay; xe rải rác tung: ô tô 25–75, xe máy 35–85
 * (xe máy bình nhỏ hơn nhưng thường đầy hơn xe bỏ hoang).
 * (fuel3d.ts — trạm xăng dùng chung luật "bình ngẫu nhiên" này.)
 */
export function rollVehicleFuel(
  kind: 'car' | 'motorbike' | 'truck',
  starter: boolean,
  rand: () => number = Math.random,
): number {
  if (starter) return kind === 'motorbike' ? 80 : 70;
  if (kind === 'motorbike') return 35 + Math.floor(rand() * 51);
  return 25 + Math.floor(rand() * 51);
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

// --- Xe đạp (loop4-bicycle) -------------------------------------------------
/**
 * Tung tình trạng xe đạp lúc spawn — chỉ khung + lốp (không động cơ /
 * ắc-quy / chìa khóa). Cùng tầng phân phối với xe máy: 50% nát
 * (25-60), 35% trung bình (55-85), 15% tốt (80-100).
 */
export function rollBicycleCondition(rand: () => number = Math.random): {
  body: number;
  tires: number;
} {
  const tier = rand();
  const lo = tier < 0.5 ? 25 : tier < 0.85 ? 55 : 80;
  const hi = tier < 0.5 ? 60 : tier < 0.85 ? 85 : 100;
  const roll = () => Math.round(clampCond(lo + rand() * (hi - lo)));
  return { body: roll(), tires: roll() };
}

/** Hệ số tốc độ xe đạp theo khung / lốp (không có động cơ). */
export function bicycleSpeedFactor(v: Pick<Vehicle3D, 'body' | 'tires'>): number {
  let f = 1;
  if (v.tires < VEHICLES3D.tiresBadBelow) f *= 0.55;
  else if (v.tires < 50) f *= 0.85;
  if (v.body < VEHICLES3D.heavyDamageBelow) f *= 0.7;
  return f;
}

/**
 * Tốc độ tối đa của xe đạp: 15 × hệ số khung/lốp; hết thể lực (0)
 * thì trần về tốc độ đi bộ 7,8 — đạp không nổi nữa.
 */
export function bicycleMaxSpeed(v: Pick<Vehicle3D, 'body' | 'tires'>, stamina: number): number {
  const top = BICYCLE3D.maxSpeed * bicycleSpeedFactor(v);
  return stamina <= 0 ? Math.min(top, BICYCLE3D.exhaustedMaxSpeed) : top;
}

/**
 * Thể lực tốn mỗi giây khi đạp: 0 lúc đứng yên, 6/s ở tốc độ tối đa,
 * tỉ lệ thuận với tốc độ đang đạp.
 */
export function bicyclePedalDrainPerSec(speed: number): number {
  if (speed <= 0) return 0;
  return BICYCLE3D.pedalStaminaPerSec * Math.min(1, Math.abs(speed) / BICYCLE3D.maxSpeed);
}

/**
 * km/h hiển thị cho xe đạp, tính từ quãng đường THỰC đi được trong
 * khoảng mẫu HUD (~0,3s) — thay vì tốc độ tức thời `v.speed`.
 * GỐC RỄ BUG (kiểm mắt đợt 4, loop6-bicycle-speedo): đồng hồ xe đạp
 * luôn hiện 0 km/h dù xe đang chạy. Tốc độ tức thời về 0 gần như ngay
 * khi nhả W (giảm tốc 3,2/s: từ tối đa 15 về <0,4 chỉ trong ~0,7s),
 * mà input kiểu tap (browser cloud mỗi phím chỉ nhích ~0,3m) thì giữa
 * 2 lần bấm tốc độ đã về ~0 — đồng hồ lấy mẫu tốc độ tức thời mỗi
 * 0,3s nên gần như lúc nào cũng đọc 0, dù xe vẫn đang lăn về phía
 * trước (vị trí ở footer debug vẫn đổi). Đo quãng đường thực / thời
 * gian thực thì hiển thị đúng tốc độ xe đang chạy với mọi kiểu input
 * (giữ phím, tap, joystick cảm ứng); giữ phím ở tốc độ tối đa vẫn
 * hiện 18 km/h như cũ (15 × 1,2). Trả 0 khi khoảng mẫu không hợp lệ
 * (<= 0) hoặc quãng đường âm — không bao giờ hiện NaN / số âm.
 */
export function bicycleMeasuredKmh(distM: number, dtSec: number): number {
  if (!(dtSec > 0) || !(distM >= 0)) return 0;
  return Math.round((distM / dtSec) * BICYCLE3D.kmhFactor);
}

/** Cán một con zombie bằng xe đạp: trừ 3 khung + mòn lốp. Trả về khung còn lại. */
export function bicycleRunOverZombie(v: Pick<Vehicle3D, 'body' | 'tires'>): number {
  v.body = clampCond(v.body - BICYCLE3D.bodyDamagePerZombie);
  v.tires = clampCond(v.tires - VEHICLES3D.tireWearPerZombie);
  return v.body;
}

/** Xe hỏng hẳn không lái được: động cơ 0 hoặc thân nát 0 — hoặc
 *  lốp 0 (feat-carparts: không lốp thì không lái được, đúng Zomboid;
 *  xe mất lốp phải lắp lốp mới vào mới đi được). */
export function isVehicleDead(v: Pick<Vehicle3D, 'body' | 'engine' | 'tires'>): boolean {
  return v.engine <= 0 || v.body <= 0 || v.tires <= 0;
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

/** Bảng màu ô tô lái được — xe đỗ (streetprops3d.ts, PARKED_CAR_COLORS)
 *  phải dùng Y HỆT bảng này (check_streetprops3d so sánh trực tiếp). */
export const CAR_COLORS = [0x3b6ea5, 0xc0392b, 0x2c3e50, 0xd4ac0d, 0x2e7d52, 0xe8ecee];
const BIKE_COLORS = [0xb03a2e, 0x1f618d, 0x273746, 0x1e8449, 0xd68910];
const BICYCLE_COLORS = [0x1e8449, 0xc0392b, 0x1f618d, 0xd4ac0d, 0x7d3c98];

/** Ô tô: trả thêm material cụm đèn pha để refreshLights() tắt/mờ
 *  khi đèn hỏng (feat-carparts) — transparent để opacity có tác dụng. */
function buildCarMesh(colorHex: number): { group: THREE.Group; glowMat: THREE.MeshBasicMaterial } {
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
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff4b8, transparent: true });
  for (const hx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), hlMat);
    hl.position.set(hx, 0.7, 2.06);
    g.add(hl);
  }
  g.add(body, cabin, roof);
  return { group: g, glowMat: hlMat };
}

function buildBicycleMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
  // Hai bánh mỏng (không có thân máy như xe máy — nhìn là biết xe đạp).
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(0.34, 0.02, 6, 16);
  rimGeo.rotateY(Math.PI / 2);
  for (const wz of [0.55, -0.55]) {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(0, 0.34, wz);
    const rim = new THREE.Mesh(rimGeo, steelMat);
    rim.position.set(0, 0.34, wz);
    g.add(w, rim);
  }
  // Khung: ống trên ngang + 2 ống chéo (xuống trục giữa + lên cổ lái).
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6), frameMat);
  topTube.rotation.x = Math.PI / 2;
  topTube.position.set(0, 0.78, 0);
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), frameMat);
  downTube.rotation.x = 0.62;
  downTube.position.set(0, 0.6, 0.28);
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), frameMat);
  seatTube.rotation.x = -0.5;
  seatTube.position.set(0, 0.58, -0.32);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), steelMat);
  fork.rotation.x = 0.45;
  fork.position.set(0, 0.62, 0.48);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.3), darkMat);
  seat.position.set(0, 0.86, -0.42);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.08), steelMat);
  handle.position.set(0, 0.92, 0.62);
  const pedalBar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.08), darkMat);
  pedalBar.position.set(0, 0.36, 0.02);
  // Giỏ xe phía trước (cốp 5kg).
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.3), new THREE.MeshLambertMaterial({ color: 0x8a6d3b }));
  basket.position.set(0, 0.68, 0.78);
  g.add(topTube, downTube, seatTube, fork, seat, handle, pedalBar, basket);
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
    const tryAdd = (x: number, z: number, yaw: number, kind: 'car' | 'motorbike' | 'bicycle' | 'truck', starter = false): boolean => {
      if (insideAnyWater(map, x, z) || hitBuilding(x, z)) return false;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) return false;
      const col = kind === 'car' || kind === 'truck' ? CAR_COLORS[id % CAR_COLORS.length]
        : kind === 'motorbike' ? BIKE_COLORS[id % BIKE_COLORS.length]
        : BICYCLE_COLORS[id % BICYCLE_COLORS.length];
      // Đợt 42 dscar — xe con vẽ bằng billboard 4 hướng (dscar3d.ts,
      // main3d refreshDsCars): KHÔNG build thân/cabin/nóc/bánh/đèn 3D
      // nữa (group trống, chỉ còn khói + position/rotation — tick lái
      // vẫn cập nhật group như cũ, va chạm vẫn chặn bằng
      // hitBuildingFast). Đợt 43 dsmotorbike — xe máy cũng vậy
      // (dsmotorbike3d.ts, main3d refreshDsMotorbikes): KHÔNG build
      // khung/yên/tay lái/bánh 3D nữa. Đợt 46 dstruckdrive — xe tải
      // cũng vậy (dstruck3d.ts, main3d refreshDsTrucks): xe tải
      // KHÔNG có mesh 3D cũ (chưa từng tồn tại trong game 3D) nên
      // group luôn trống, cờ chung ?dstruck=0 thì xe vô hình. Đợt 48
      // dsbicycle — xe đạp cũng vậy (dsbicycle3d.ts, main3d
      // refreshDsBicycles): KHÔNG build khung/yên/tay lái/bánh/giỏ
      // 3D nữa.
      const built = kind === 'car' && !DSCAR_ENABLED ? buildCarMesh(col) : null;
      const group = built ? built.group
        : kind === 'car' ? new THREE.Group()
        : kind === 'truck' ? new THREE.Group()
        : kind === 'motorbike' ? (DSMOTORBIKE_ENABLED ? new THREE.Group() : buildMotorbikeMesh(col)) : (DSBICYCLE_ENABLED ? new THREE.Group() : buildBicycleMesh(col));
      // Chỉ ô tô có cụm đèn pha phát sáng (xe máy/xe đạp: null).
      const headlightGlow = built ? built.glowMat : null;
      group.position.set(x, 0.14, z);
      group.rotation.y = yaw;
      // Xe đạp không bốc khói khi hỏng nặng (không có máy) — chỉ
      // khung cong vênh làm chậm xe; xe máy/ô tô vẫn bốc khói.
      const smoke = kind === 'bicycle' ? null : buildSmokeGroup();
      if (smoke) group.add(smoke);
      this.container.add(group);
      // Xe đạp không có động cơ / ắc-quy / chìa: khung + lốp tung
      // ngẫu nhiên, còn lại để 100 / có chìa (lên xe là đạp).
      if (kind === 'bicycle') {
        const cond = rollBicycleCondition();
        this.vehicles.push({
          id: id++,
          kind,
          name: 'Xe đạp Phượng Hoàng',
          x,
          z,
          yaw,
          speed: 0,
          fuel: 100,
          maxFuel: 100,
          group,
          headlight: null,
          body: cond.body,
          engine: 100,
          battery: 100,
          tires: cond.tires,
          tank: 100,
          brakes: 100,
          lights: 100,
          hasKey: true,
          hotwired: false,
          engineOff: false,
          trunk: [],
          smoke,
          headlightGlow,
          colorHex: col,
        });
        return true;
      }
      // Xe khởi đầu gần chỗ spawn luôn có chìa + tình trạng khá để
      // người chơi làm quen lái xe ngay; xe rải rác thì tung ngẫu nhiên.
      const cond = starter
        ? { body: 70, engine: 75, battery: 80, tires: 70, tank: 75, brakes: 75, lights: 80, hasKey: true }
        : rollVehicleCondition();
      this.vehicles.push({
        id: id++,
        kind,
        name: kind === 'car' ? 'Ô tô VinFast VF' : kind === 'truck' ? 'Xe tải Kia K250' : 'Xe máy Honda SH',
        x,
        z,
        yaw,
        speed: 0,
        fuel: rollVehicleFuel(kind, starter),
        maxFuel: 100,
        group,
        headlight: null,
        body: cond.body,
        engine: cond.engine,
        battery: cond.battery,
        tires: cond.tires,
        tank: cond.tank,
        brakes: cond.brakes,
        lights: cond.lights,
        hasKey: cond.hasKey,
        hotwired: false,
        engineOff: false,
        trunk: [],
        smoke,
        headlightGlow,
        colorHex: col,
      });
      this.refreshLights(this.vehicles[this.vehicles.length - 1]);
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

    // loop4-bicycle: xe đạp đậu rải rác dọc đường lớn + 1 chiếc gần
    // chỗ spawn (dựa vào vệ đường, công viên, trước nhà — xe đạp Hà
    // Nội dựng khắp nơi). Đặt SAU vòng xe máy/ô tô để save cũ khớp
    // index (xe đạp chiếm index cuối); vị trí xác định theo map nên
    // load theo index vẫn đúng.
    let placedSpawnBike = false;
    for (const r of map.roads) {
      if (r.w < 6 || r.pts.length < 2) continue;
      for (let pi = 0; pi < r.pts.length - 1; pi++) {
        const [ax, az] = r.pts[pi];
        const [bx, bz] = r.pts[pi + 1];
        const d = Math.hypot(ax - playerX, az - playerZ);
        if (d > 5 && d < 22) {
          const yaw = Math.atan2(bx - ax, bz - az);
          if (tryAdd(ax, az, yaw, 'bicycle')) { placedSpawnBike = true; break; }
        }
      }
      if (placedSpawnBike) break;
    }
    if (!placedSpawnBike) {
      tryAdd(playerX + 6.5, playerZ - 2.5, 0.5, 'bicycle');
    }
    // ~8 xe đạp rải rác khắp quận (mỗi đường lớn cách nhau vài đoạn).
    let bikeCount = 0;
    for (let i = 0; i < map.roads.length && bikeCount < 8; i += Math.max(1, Math.floor(map.roads.length / 9))) {
      const r = map.roads[i];
      if (r.w < 6 || r.pts.length < 2) continue;
      const [ax, az] = r.pts[0];
      const [bx, bz] = r.pts[1];
      const yaw = Math.atan2(bx - ax, bz - az);
      if (tryAdd(ax, az, yaw, 'bicycle')) bikeCount++;
    }

    // Đợt 46 dstruckdrive: 4 xe tải lái được/quận (xe dài 6,5m nên chỉ
    // đậu đường rộng w ≥ 8; hiếm như bảng 2D spawnWeight truck 0,1).
    // Đặt SAU vòng xe đạp để save cũ khớp index (xe tải chiếm index
    // cuối); tổng xe tối đa 1 + 21 + 9 + 4 = 35 nên slot billboard
    // DS_TRUCK_MAX = 40 (main3d) là đủ.
    let truckCount = 0;
    for (let i = 0; i < map.roads.length && truckCount < 4; i++) {
      const r = map.roads[i];
      if (r.w < 8 || r.pts.length < 2) continue;
      const [ax, az] = r.pts[0];
      const [bx, bz] = r.pts[1];
      const yaw = Math.atan2(bx - ax, bz - az);
      if (tryAdd(ax, az, yaw, 'truck')) truckCount++;
    }
  }

  /** Hiện / ẩn khói theo thân xe (gọi sau spawn, sau khi cán zombie,
   *  sau khi sửa thân). */
  refreshSmoke(v: Vehicle3D): void {
    if (v.smoke) v.smoke.visible = isHeavilyDamaged(v);
  }

  /** Tắt / mờ cụm đèn pha theo độ bền đèn (gọi sau spawn, sau load
   *  save, sau khi sửa/tháo/lắp đèn). Xe máy/xe đạp không có cụm
   *  đèn trên mesh nên headlightGlow = null → không làm gì. */
  refreshLights(v: Vehicle3D): void {
    if (!v.headlightGlow) return;
    const o = glowOpacity(v.lights);
    v.headlightGlow.visible = o > 0;
    v.headlightGlow.opacity = o;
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
      tank: Math.round(v.tank),
      brakes: Math.round(v.brakes),
      lights: Math.round(v.lights),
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
      // feat-carparts: save cũ thiếu 3 field này thì xe về 60 mặc
      // định (xe cũ trung bình) thay vì 100 như xe mới.
      if (typeof s.tank === 'number') v.tank = clampCond(s.tank);
      else v.tank = 60;
      if (typeof s.brakes === 'number') v.brakes = clampCond(s.brakes);
      else v.brakes = 60;
      if (typeof s.lights === 'number') v.lights = clampCond(s.lights);
      else v.lights = 60;
      if (typeof s.hasKey === 'boolean') v.hasKey = s.hasKey;
      if (typeof s.hotwired === 'boolean') v.hotwired = s.hotwired;
      if (typeof s.fuel === 'number') v.fuel = Math.max(0, Math.min(v.maxFuel, s.fuel));
      if (Array.isArray(s.trunk)) {
        v.trunk = (s.trunk as TrunkItem[])
          .filter((t) => t && typeof t.id === 'string' && Number.isFinite(t.qty) && t.qty > 0)
          .map((t) => ({ id: t.id, qty: Math.floor(t.qty) }));
      }
      this.refreshSmoke(v);
      this.refreshLights(v);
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

// --- Vehicle [E] entry (S6b) ---------------------------------------------------
// S6b: entry 'vehicle' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerVehicleInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryVehicleInteract() cũ ở main3d.ts.
// Logic giữ nguyên: xe không chìa thì [E] kích điện (thất bại gây
// tiếng động kéo zombie — tryHotwire ở main3d); xe có chìa / đã
// kích điện thì mở menu xe. Mọi thứ main3d sở hữu (xe trong quận,
// trạng thái lái, modal, kích điện) đi qua VehicleInteractHost
// gắn trên InteractCtx — entry này không chạm DOM/THREE (manager
// mesh của module vẫn ở trên, nhưng entry chỉ gọi host + hàm thuần).

/** Những gì logic xe cần từ thế giới game — main3d bind 1 lần ở
 *  boot (vehicleHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryVehicleInteract3D mà không cần browser. */
export interface VehicleInteractHost {
  /** Xe gần (x, z) nhất trong 4.2m (vehicleMgr.findNearest ở main3d). */
  nearestVehicle(x: number, z: number): Vehicle3D | null;
  /** Đang lái xe — [E] bị chặn hẳn khi đang lái. */
  driving(): boolean;
  /** Text tình trạng xe (vehicleCondText ở main3d). */
  condText(v: Vehicle3D): string;
  /** Kích điện 1 lần (tryHotwire ở main3d: roll + tiếng động khi trượt). */
  hotwire(v: Vehicle3D): void;
  /** Mở menu xe (openVehicleModal ở main3d). */
  openModal(v: Vehicle3D): void;
}

/** Hành động [E] của xe — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã kích điện / mở
 *  menu xe; false khi đang lái hoặc không có xe ở đây. */
export function tryVehicleInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.vehicle;
  if (!host || host.driving()) return false;
  const v = host.nearestVehicle(ctx.px, ctx.pz);
  if (!v) return false;
  if (needsHotwire(v)) { host.hotwire(v); return true; }
  host.openModal(v);
  return true;
}

/** Đăng ký entry 'vehicle' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 70, radius 4.2, group 'placed'
 *  — giữ nguyên thứ tự thật (sau fishing-reel 60, trước trap 80). */
export function registerVehicleInteracts(): void {
  registerInteract({
    id: 'vehicle', priority: 70, group: 'placed', radius: 4.2,
    find: (ctx) => {
      const host = ctx.vehicle;
      if (!host || host.driving()) return null;
      const v = host.nearestVehicle(ctx.px, ctx.pz);
      if (!v) return null;
      return { id: `vehicle:${v.x},${v.z}`, dist: Math.hypot(v.x - ctx.px, v.z - ctx.pz), data: v };
    },
    prompt: (_t, ctx) => {
      const host = ctx.vehicle;
      if (!host || host.driving()) return null;
      const v = host.nearestVehicle(ctx.px, ctx.pz);
      if (!v) return null;
      return v.kind === 'bicycle'
        ? `🚲 [V] Lên xe đạp ${v.name} (${host.condText(v)}) · [E] Sửa xe / Mở giỏ`
        : v.kind === 'truck'
        ? `🚚 [V] Lái ${v.name} (Xăng ${Math.round(v.fuel)}% · ${host.condText(v)})${needsHotwire(v) ? ' · 🔑 Không chìa — [E] Kích điện' : ' · [E] Sửa xe / Mở cốp / Hút xăng'}`
        : `🏍️ [V] Lái ${v.name} (Xăng ${Math.round(v.fuel)}% · ${host.condText(v)})${needsHotwire(v) ? ' · 🔑 Không chìa — [E] Kích điện' : ' · [E] Sửa xe / Mở cốp / Hút xăng'}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryVehicleInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `vehicles` (tình trạng + chìa + cốp từng xe, khớp theo
// chỉ số spawn) sống ở đây, đăng ký ở boot trong main3d.ts
// (registerVehicleSave) — thay cho payload inline trong saveGame +
// khối restore trong loadZone. Save cũ không có thì giữ tình trạng
// vừa spawn (applySave bỏ qua khi không phải mảng).
export interface VehicleSaveHost {
  serialize(): unknown;
  applySave(saves: unknown): void;
}
export function registerVehicleSave(): void {
  registerSaveFragment({
    id: 'vehicles', keys: ['vehicles'], phase: 'main',
    save: (ctx: SaveCtx) => ({ vehicles: ctx.vehicles!.serialize() }),
    restore: (data, ctx) => { ctx.vehicles!.applySave(data.vehicles); },
  });
}
