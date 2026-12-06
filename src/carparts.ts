// GĐ57 — Chi tiết từng bộ phận xe kiểu Project Zomboid.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// AUDIT — xe đã có gì trước GĐ57 (xem src/vehicles.ts):
//   CÓ: động cơ 0-100 (tốc độ tối đa / tăng tốc / nổ máy khó dưới 20),
//   thân xe 0-100 (0 = thành đống sắt), xăng, số lốp xì 0-4 (mỗi lốp
//   -15% tốc độ tối đa), chìa khóa / câu dây, cốp, đèn pha (bật/tắt),
//   sửa động cơ (1 Phụ tùng xe), sửa thân (phế liệu / hàn Kim khí 2),
//   thay lốp xì (1 Lốp dự phòng).
//   THIẾU (so với Zomboid B41 — đây là những gì phase này làm):
//   - Ắc-quy: game cũ không có khái niệm ắc-quy — nổ máy chỉ thất bại
//     khi động cơ yếu. Zomboid thật: ắc-quy chết thì không nổ máy được
//     dù động cơ còn tốt; ắc-quy yếu thì nổ máy lúc được lúc không;
//     ắc-quy tự xả khi đỗ lâu, sạc lại khi chạy (máy phát); thay ắc-quy
//     cần Cơ khí 1 + Điện 1 (B41: tháo cần Cơ khí 1, lắp cần thêm Điện 1).
//   - Độ mòn lốp (gai lốp): game cũ chỉ đếm lốp xì (nhị phân). Zomboid
//     thật: mỗi lốp có tình trạng 0-100; gai mòn làm giảm bám đường
//     (tốc độ tối đa + độ ăn lái) và mòn dần theo km + cán zombie.
//   - Phanh: game cũ dùng brakeDecel hằng số 10 m/s². Zomboid thật:
//     má phanh mòn làm quãng phanh dài ra; thay má phanh cần Cơ khí 2.
//   KHÔNG làm trong phase này (ghi rõ để khỏi tưởng quên): bình xăng
//   (xăng đã có số lượng, không có "tình trạng bình"), đèn pha (chỉ
//   bật/tắt, không có tình trạng bóng đèn — bóng đèn đã loot được ở
//   GĐ14 cho đèn pin), cửa sổ xe (xe trong game không có kính vỡ
//   riêng), bugi / dây curoa (sửa động cơ giữ Phụ tùng xe chung như
//   cũ — Zomboid dùng phụ tùng riêng từng loại, game này trừu tượng
//   hóa thành 1 loại phụ tùng từ GĐ9, không đổi).
//
// Số liệu chốt (căn cứ trong comment từng hằng số):
// - Ắc-quy: Zomboid B41 không công bố % tuyệt đối; nhịp ở đây theo
//   logic thật — ắc-quy sạc đầy nổ máy luôn được, ắc-quy càng yếu càng
//   hay trượt (tuyến tính 0% trượt ở 100% sạc → 50% trượt ở 0% sạc,
//   cộng với trượt động cơ yếu 30% đã có); mỗi lần đề tốn 1% sạc
//   (quay máy phát tốn điện); tự xả 0,3%/ngày đỗ (ắc-quy ô tô thật
//   tự xả ~1%/ngày, xe cũ trong game xả chậm hơn vì không có thiết bị
//   rò rỉ — 0,3%/ngày thì sau 100 ngày đỗ mới mất 30%); sạc khi chạy
//   +3%/giờ game (máy phát ô tô sạc đầy trong vài giờ chạy).
// - Gai lốp: Zomboid B41 — lốp mòn giảm tốc độ tối đa và độ bám.
//   Ở đây: tốc độ tối đa = (1 - 0,15 × lốp xì) × (0,75 + 0,25 × gai/100)
//   (gai mới = như cũ, gai 0 = thêm -25%); độ ăn lái = 0,7 + 0,3 × gai/100.
//   Mòn: -0,05%/100m chạy (4000m = 1 bình xăng ≈ -2% — lốp bền nhiều
//   tháng như thật) + -1% mỗi lần cán zombie (cán bầy zombie mòn lốp
//   thấy rõ sau vài chục con).
// - Phanh: Zomboid B41 — má phanh mòn làm phanh yếu dần. Ở đây:
//   brakeDecel = 4 + 6 × (phanh/100) m/s² (10 như cũ ở 100%, 4 ở 0% —
//   xe vẫn phanh được, chỉ dừng muộn hơn: từ 20 m/s cần ~40m thay vì
//   ~20m). Mòn: -0,03%/giây phanh thường, -0,06%/giây khi phanh gấp
//   trên 15 m/s (phanh gấp mòn nhanh gấp đôi).
// - Động cơ (đã có): thêm hao mòn chậm khi chạy để việc sửa động cơ
//   có nguồn hao thật — -0,02%/100m (4000m ≈ -0,8%) + -1% mỗi lần
//   cán zombie trên 15 m/s (va chạm mạnh rung động cơ).

/** Tuning cho các bộ phận xe mới (xem comment đầu file về căn cứ). */
export const CARPARTS = {
  /** ắc-quy: % sạc mất mỗi lần đề (thành công hay trượt đều tốn) */
  batteryCrankCost: 1,
  /** ắc-quy: % sạc tự xả mỗi ngày game đỗ không chạy */
  batteryDrainPerDay: 0.3,
  /** ắc-quy: % sạc lại mỗi giờ game khi động cơ đang nổ */
  batteryChargePerHour: 3,
  /** ắc-quy: dưới mức này (50%) mới đề nghị thay trong R (ắc-quy
   * còn trên 50% thay là phí — người chơi vẫn thay được bằng cách
   * nào? Không: R chỉ đề nghị khi < 50%, ghi rõ trong notice) */
  batterySwapBelow: 50,
  /** thay ắc-quy cần Cơ khí 1 + Điện 1 (B41: tháo Cơ khí 1, lắp + Điện 1) */
  batteryMechanics: 1,
  batteryElectrical: 1,
  /** thay ắc-quy: thời gian (giây thật, trước hệ số tốc độ Cơ khí) */
  repairBatteryTimeSec: 25,
  /** gai lốp: % mòn mỗi 100m chạy */
  tireWearPer100m: 0.05,
  /** gai lốp: % mòn thêm mỗi lần cán zombie */
  tireWearPerRunOver: 1,
  /** gai lốp: hệ số tốc độ tối đa khi gai = 0 (gai mới = 1) */
  tireWearTopSpeedFloor: 0.75,
  /** gai lốp: hệ số độ ăn lái khi gai = 0 (gai mới = 1) */
  tireGripFloor: 0.7,
  /** phanh: brakeDecel ở 100% (giữ đúng 10 m/s² cũ) và ở 0% */
  brakeDecelMax: 10,
  brakeDecelMin: 4,
  /** phanh: % mòn mỗi giây phanh (thường / phanh gấp trên 15 m/s) */
  brakeWearPerSec: 0.03,
  brakeWearHardPerSec: 0.06,
  /** phanh gấp: ngưỡng tốc độ tính là "gấp" */
  brakeHardSpeed: 15,
  /** thay má phanh cần Cơ khí 2 (B41) */
  brakeMechanics: 2,
  /** thay má phanh: thời gian (giây thật, trước hệ số tốc độ Cơ khí) */
  repairBrakesTimeSec: 20,
  /** động cơ: % mòn mỗi 100m chạy (nguồn hao chậm cho sửa động cơ) */
  engineWearPer100m: 0.02,
  /** động cơ: % mòn thêm mỗi lần cán zombie trên 15 m/s */
  engineWearPerHardRunOver: 1,
  /** động cơ: ngưỡng tốc độ cán zombie tính là "mạnh" */
  engineWearRunOverSpeed: 15,
} as const;

/**
 * Trạng thái bộ phận của một xe — các trường đều optional để xe cũ
 * (spawn trước GĐ57 / save cũ) load được; `migrateCarParts` điền
 * giá trị mặc định "xe cũ mức trung bình, không hỏng hẳn".
 */
export interface CarPartState {
  /** ắc-quy: % sạc 0-100 (undefined = xe cũ, migrate về 60) */
  battery?: number;
  /** ngày game lần cuối chạm vào ắc-quy (để tính tự xả khi đỗ) */
  batteryDay?: number;
  /** gai lốp: % 0-100 (undefined = xe cũ, migrate về 70) */
  tireWear?: number;
  /** phanh: % 0-100 (undefined = xe cũ, migrate về 70) */
  brakes?: number;
}

/** Điền giá trị mặc định cho xe chưa có bộ phận GĐ57 (spawn cũ / save cũ). */
export function migrateCarParts<T extends CarPartState>(car: T): T {
  if (car.battery === undefined) car.battery = 60;
  if (car.batteryDay === undefined) car.batteryDay = 1;
  if (car.tireWear === undefined) car.tireWear = 70;
  if (car.brakes === undefined) car.brakes = 70;
  return car;
}

/** Roll tình trạng bộ phận cho một xe mới spawn (xe cũ nát hơn xe mới). */
export function rollCarParts(rng: () => number): Required<CarPartState> {
  return {
    // ắc-quy: 25-90% sạc (xe đỗ lâu ắc-quy yếu dần)
    battery: Math.round(25 + rng() * 65),
    batteryDay: 1,
    // gai lốp: 40-100% (lốp theo xe thường còn dùng được)
    tireWear: Math.round(40 + rng() * 60),
    // phanh: 30-100% (xe cũ phanh mòn là thường)
    brakes: Math.round(30 + rng() * 70),
  };
}

/** Xác suất đề máy trượt do ắc-quy yếu: 0 ở 100% sạc → 50% ở 0% sạc. */
export function batteryStartFailChance(battery: number): number {
  return (1 - Math.max(0, Math.min(100, battery)) / 100) * 0.5;
}

/** Tốc độ tối đa giảm theo lốp: lốp xì -15% mỗi cái, gai mòn thêm tới -25%. */
export function tireTopSpeedMult(flatTires: number, tireWear: number): number {
  const flatMult = 1 - 0.15 * flatTires;
  const wearMult =
    CARPARTS.tireWearTopSpeedFloor +
    (1 - CARPARTS.tireWearTopSpeedFloor) * (Math.max(0, Math.min(100, tireWear)) / 100);
  return Math.max(0.25, flatMult * wearMult);
}

/** Độ ăn lái theo gai lốp: gai mới = 1, gai 0 = 0,7 (xe loạng choạng). */
export function tireGrip(tireWear: number): number {
  return (
    CARPARTS.tireGripFloor +
    (1 - CARPARTS.tireGripFloor) * (Math.max(0, Math.min(100, tireWear)) / 100)
  );
}

/** Lực phanh (m/s²) theo tình trạng phanh: 10 ở 100%, 4 ở 0%. */
export function brakeDecelFor(brakes: number): number {
  const b = Math.max(0, Math.min(100, brakes)) / 100;
  return CARPARTS.brakeDecelMin + (CARPARTS.brakeDecelMax - CARPARTS.brakeDecelMin) * b;
}

/** Quãng đường phanh (m) từ `speed` m/s với phanh ở `brakes`% (v²/2a). */
export function brakingDistance(speed: number, brakes: number): number {
  return (speed * speed) / (2 * brakeDecelFor(brakes));
}

/** Đổi ắc-quy cần Cơ khí 1 + Điện 1 (B41: tháo Cơ khí 1, lắp + Điện 1). */
export function canSwapBattery(mechanicsLevel: number, electricalLevel: number): boolean {
  return mechanicsLevel >= CARPARTS.batteryMechanics && electricalLevel >= CARPARTS.batteryElectrical;
}

/** Thay má phanh cần Cơ khí 2 (B41). */
export function canReplaceBrakes(mechanicsLevel: number): boolean {
  return mechanicsLevel >= CARPARTS.brakeMechanics;
}

/**
 * Hao mòn khi lái: gọi sau mỗi bước lái thành công (xe đã di chuyển).
 * - động cơ mòn chậm theo km; gai lốp mòn theo km; phanh mòn theo
 *   thời gian đạp phanh (gấp đôi khi phanh gấp trên 15 m/s).
 * `speed` là tốc độ tuyệt đối hiện tại (m/s), `dt` là giây thật.
 */
export function applyDriveWear(
  car: { engine: number; tireWear?: number; brakes?: number },
  movedM: number,
  braking: boolean,
  speed: number,
  dt: number,
): void {
  car.engine = Math.max(0, car.engine - (CARPARTS.engineWearPer100m * movedM) / 100);
  const wear = car.tireWear ?? 100;
  car.tireWear = Math.max(0, wear - (CARPARTS.tireWearPer100m * movedM) / 100);
  if (braking && speed > 0.5) {
    const rate = speed > CARPARTS.brakeHardSpeed ? CARPARTS.brakeWearHardPerSec : CARPARTS.brakeWearPerSec;
    car.brakes = Math.max(0, (car.brakes ?? 100) - rate * dt);
  }
}

/**
 * Hao mòn khi cán zombie: gai lốp -1% mỗi lần cán; động cơ -1% khi
 * cán mạnh (trên 15 m/s — va chạm mạnh rung động cơ).
 */
export function applyRunOverWear(car: { engine: number; tireWear?: number }, speed: number): void {
  car.tireWear = Math.max(0, (car.tireWear ?? 100) - CARPARTS.tireWearPerRunOver);
  if (speed > CARPARTS.engineWearRunOverSpeed) {
    car.engine = Math.max(0, car.engine - CARPARTS.engineWearPerHardRunOver);
  }
}

/**
 * Ắc-quy tự xả khi đỗ: gọi khi người chơi lên xe (ngày game hiện tại
 * `day`). Trả về % sạc đã mất; cập nhật `batteryDay` về ngày hiện tại
 * để lần sau chỉ tính từ đây (xe không ai động tới thì không cần tính).
 */
export function applyBatterySelfDischarge(car: { battery?: number; batteryDay?: number }, day: number): number {
  const b = car.battery ?? 100;
  const last = car.batteryDay ?? day;
  const days = Math.max(0, day - last);
  const lost = CARPARTS.batteryDrainPerDay * days;
  car.battery = Math.max(0, b - lost);
  car.batteryDay = day;
  return lost;
}

/** Sạc ắc-quy khi động cơ đang nổ: +% mỗi giây thật (máy phát). */
export function batteryChargePerSec(): number {
  // +3%/giờ game; 1 giờ game = 150 giây thật (ngày dài 60 phút thật).
  return CARPARTS.batteryChargePerHour / 150;
}
