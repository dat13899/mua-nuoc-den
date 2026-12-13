// UI đợt 6 — đồng hồ xe khi lái kiểu Project Zomboid (pure, node-checkable
// như timespeed3d.ts). Zomboid hiện speedometer + xăng cố định khi lái;
// ở đây tốc độ xe máy/ô tô trước đây không hiện ở đâu cả (chỉ xe đạp có
// km/h trong tooltip moodle), xăng/bộ phận cũng chỉ nằm trong tooltip
// moodle xe — phải hover đúng icon mới thấy, mà moodle xe xếp cuối nên
// khi nhiều moodle thì bị cắt mất đúng lúc đang lái.
// Module này chỉ chứa logic thuần: đổi m/s → km/h, cảnh báo tình trạng
// xe theo ngưỡng đã có trong vehicles3d.ts. DOM + syncHud sống ở main3d.

/** Tốc độ game: 1 đơn vị = 1 m, speed của Vehicle3D là m/s. */
export const MS_TO_KMH = 3.6;
/** Hệ số km/h của xe đạp — khớp BICYCLE3D.kmhFactor (15 m/s → ~18 km/h). */
export const BICYCLE_KMH_FACTOR = 1.2;
/** Xe máy/ô tô: km/h = |m/s| × 3,6 (24 m/s → 86 km/h, ô tô 20 m/s → 72). */
export function motorKmh(speedMps: number): number {
  return Math.round(Math.abs(speedMps) * MS_TO_KMH);
}
/** Xe đạp: km/h = |m/s| × 1,2 (đổi tức thời; số hiển thị trực tiếp trên
 *  HUD dùng bicycleDisplayKmh() đo quãng đường thật trong main3d). */
export function bicycleKmh(speedMps: number): number {
  return Math.round(Math.abs(speedMps) * BICYCLE_KMH_FACTOR);
}

/** Ngưỡng cảnh báo — khớp VEHICLES3D trong vehicles3d.ts (không bịa số). */
export const CARDASH_WARN = {
  /** Xăng dưới mức này thì báo thấp (đi tiếp sẽ hết xăng giữa đường). */
  fuelLowBelow: 20,
  /** Thân dưới mức này là "hỏng nặng" (heavyDamageBelow). */
  bodyBadBelow: 30,
  /** Động cơ dưới mức này thì yếu, dễ chết máy (engineWeakBelow). */
  engineWeakBelow: 30,
  /** Lốp dưới mức này thì tốc độ tối đa giảm mạnh (tiresBadBelow). */
  tiresBadBelow: 25,
  /** Ắc-quy dưới mức này thì báo yếu (nổ máy tốn 5 điểm/lần). */
  batteryWeakBelow: 30,
} as const;

/** Dữ liệu tối thiểu đồng hồ cần từ xe đang lái (Pick<Vehicle3D>). */
export interface CarDashVehicle {
  kind: 'car' | 'motorbike' | 'bicycle' | 'truck';
  fuel: number;
  body: number;
  engine: number;
  battery: number;
  tires: number;
  engineOff: boolean;
}
/** Cảnh báo tình trạng xe, theo thứ tự nghiêm trọng trước. Xe đạp không
 *  có xăng/máy/ắc-quy nên bỏ qua các cảnh báo đó (fuel/battery giữ 100
 *  ở xe đạp, engineOff luôn false — nhưng vẫn kiểm kind cho chắc). */
export function dashWarnings(v: CarDashVehicle): string[] {
  const warns: string[] = [];
  if (v.engineOff) warns.push('💥 Chết máy — bấm [W] nổ lại');
  if (v.kind !== 'bicycle') {
    if (v.fuel <= 0) warns.push('⛽ Hết xăng');
    else if (v.fuel < CARDASH_WARN.fuelLowBelow) warns.push('⛽ Xăng thấp');
  }
  if (v.body < CARDASH_WARN.bodyBadBelow) warns.push('🔧 Thân hỏng nặng');
  if (v.kind !== 'bicycle' && v.engine < CARDASH_WARN.engineWeakBelow) warns.push('🔧 Máy yếu');
  if (v.tires < CARDASH_WARN.tiresBadBelow) warns.push('🔧 Lốp mòn');
  if (v.kind !== 'bicycle' && v.battery < CARDASH_WARN.batteryWeakBelow) warns.push('🔋 Ắc-quy yếu');
  return warns;
}
