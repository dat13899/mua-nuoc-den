// Ngủ trong xe 3D (đợt 6) — Project Zomboid B42, thu gọn cho nhịp 3D.
// Pure TypeScript (no DOM, no three.js) so node checks can bundle it
// through esbuild.
//
// Vanilla grounding (PZWiki "Sleep" B42.20.4, như sleep3d.ts đã trích):
//   - Ghế xe là bề mặt ngủ tệ (+1h độ dài giấc) — ở đây hồi ~70%
//     giường (mệt −70 / +25 Máu sau 8h, xem SLEEP_SPOT3D.vehicle
//     trong sleep3d.ts — tăng từ 50/12 cũ lên 70/25 theo brief đợt 6:
//     ghế xe chật nhưng vẫn là chỗ ngủ có mái che, không tệ bằng
//     ngủ sàn ngoài trời).
//   - Ngủ trong xe KHÔNG an toàn tuyệt đối: zombie đập cửa/kính có
//     thể đánh thức (sleep3d.ts đã có roll 12%/giờ/zombie trong 30m
//     — ở đây thêm roll riêng cho zombie SÁT xe (trong 8m): 25%/giờ
//     mỗi con, tối đa 3 con; thân xe < 30% (cửa/kính vỡ) thì tỉ lệ
//     nhân đôi — zombie "mở được cửa" qua chỗ vỡ, đúng luật xe có
//     sẵn: xe chỉ ngủ được khi có chìa/kích điện (khóa được), xe nát
//     (thân/máy/lốp 0%) thì không ngủ được.
//   - Xe máy/xe đạp KHÔNG ngủ được (không có ghế/mái che) —
//     nearestSleepVehicle trong main3d.ts chỉ nhận kind === 'car'.
//   - Lạnh: ngủ xe tính là ngoài trời trong hệ cảm lạnh (cold3d.ts
//     advanceColdForSleep với indoors=false) — lạnh hơn trong nhà;
//     có Vải trong túi thì tính như có chăn (ấm như trong nhà cho
//     riêng nhịp ngủ này — Vải không bị tốn).
//   - Gate mới (ngoài gate zombie 8m có sẵn, chặt hơn brief 5m nên
//     giữ nguyên 8m): xe đang chạy (speed > 0 / đang lái), đói/khát
//     nặng (food/water ≤ 10 — ngủ tiếp sẽ kiệt sức), mưa to (mưa +
//     bão trong ngày) + thân xe < 30% (xe dột).
//   - Save: số đêm đã ngủ trong xe (`carNights`) sống trong field
//     `sleep` có sẵn (sleep3d.ts) — optional, save cũ thiếu thì 0,
//     KHÔNG bump version, KHÔNG thêm fragment mới.

/** Những gì logic ngủ xe cần biết về một xe (cấu trúc khớp
 *  Vehicle3D trong vehicles3d.ts — không import runtime). */
export interface CarSleepVehicle {
  kind: 'car' | 'motorbike' | 'bicycle';
  /** Tình trạng thân xe 0–100 (carparts: < 30 = dột/vỡ cửa). */
  body: number;
  engine: number;
  tires: number;
  /** Tốc độ hiện tại (m/s) — xe đỗ thì 0. */
  speed: number;
  hasKey: boolean;
  hotwired: boolean;
}

export const CARSLEEP3D = {
  /** Zombie trong từng này mét thì không ngủ được (brief) — gate
   *  thực tế vẫn là SLEEP_VEHICLE_GATE_M = 8m (chặt hơn), hằng này
   *  chỉ để check tham chiếu. */
  gateZombieM: 5,
  /** Đói/khát từ mức này trở xuống thì không ngủ được (sắp kiệt
   *  sức — ngủ 8h sẽ chạm 0 và mất máu). */
  hungerGate: 10,
  thirstGate: 10,
  /** Thân xe dưới mức này thì xe dột khi mưa to. */
  leakBodyMax: 30,
  /** Zombie trong 8m đập cửa xe: 25%/giờ mỗi con. */
  bangRadiusM: 8,
  bangPerZombiePerHour: 0.25,
  bangMaxZombies: 3,
  /** Thân < 30% (cửa/kính vỡ) thì tỉ lệ đập tỉnh nhân đôi. */
  bangBrokenBodyMax: 30,
  bangBrokenMult: 2,
  /** Trần tỉ lệ đập tỉnh mỗi giờ. */
  bangCap: 0.9,
  /** Chăn = 1 Vải trong túi (không tốn khi ngủ). */
  blanketItemId: 'cloth',
} as const;

/** Điều kiện thế giới cho gate ngủ xe (host ở main3d.ts cung cấp). */
export interface CarSleepEnv {
  /** Đang lái một xe nào đó. */
  driving: boolean;
  /** Trời đang mưa. */
  raining: boolean;
  /** Hôm nay có bão (mưa to — siege3d.stormWillHappen). */
  stormToday: boolean;
  /** Đói 0..100 (state.food). */
  food: number;
  /** Khát 0..100 (state.water). */
  water: number;
  /** Có zombie sống trong gate 8m không. */
  zombieNear: boolean;
}

/** Xe chết hẳn (theo luật vehicles3d.isVehicleDead): thân/máy/lốp
 *  bất kỳ cái nào về 0. */
export function isCarSleepDead(v: Pick<CarSleepVehicle, 'body' | 'engine' | 'tires'>): boolean {
  return v.engine <= 0 || v.body <= 0 || v.tires <= 0;
}

/** Lý do KHÔNG ngủ được trong xe này (null = ngủ được). Thứ tự
 *  kiểm: loại xe → đang lái → xe chết → chìa khóa → xe chạy →
 *  zombie gần → đói/khát → mưa dột. */
export function carSleepBlocker(v: CarSleepVehicle, env: CarSleepEnv): string | null {
  if (v.kind !== 'car') return '🛌 Chỉ ngủ được trong ô tô — xe máy/xe đạp không có chỗ ngủ!';
  if (env.driving) return '🛌 Xuống xe rồi ngủ — không ngủ được khi đang lái!';
  if (isCarSleepDead(v)) return '☠️ Xe chết hẳn — sửa thân/máy/lốp về trên 0 mới ngủ được trong xe!';
  if (!v.hasKey && !v.hotwired) return '🔑 Xe không có chìa (chưa kích điện) — không khóa được cửa để ngủ!';
  if (v.speed > 0) return '🛌 Xe đang chạy — đỗ hẳn rồi ngủ!';
  if (env.zombieNear) return '⚠️ Có zombie gần đây — không thể ngủ!';
  if (env.food <= CARSLEEP3D.hungerGate) return '🍽️ Đói quá — ăn gì đó đã rồi ngủ (đói ≤ 10, ngủ tiếp sẽ kiệt sức)!';
  if (env.water <= CARSLEEP3D.thirstGate) return '💧 Khát quá — uống gì đó đã rồi ngủ (khát ≤ 10, ngủ tiếp sẽ kiệt sức)!';
  if (env.raining && env.stormToday && v.body < CARSLEEP3D.leakBodyMax) {
    return '🌧️ Mưa to + thân xe thủng (< 30%) — xe dột, không ngủ được!';
  }
  return null;
}

/** Tỉ lệ bị đập tỉnh trong 1 giờ ngủ xe (zombie trong 8m). */
export function carBangChancePerHour(zombiesWithin8m: number, body: number): number {
  if (zombiesWithin8m <= 0) return 0;
  const n = Math.min(zombiesWithin8m, CARSLEEP3D.bangMaxZombies);
  let p = 1 - Math.pow(1 - CARSLEEP3D.bangPerZombiePerHour, n);
  // Cửa/kính vỡ (thân < 30%) thì zombie lọt vào dễ hơn — nhân đôi.
  if (body < CARSLEEP3D.bangBrokenBodyMax) p = Math.min(CARSLEEP3D.bangCap, p * CARSLEEP3D.bangBrokenMult);
  return p;
}

/** Roll giờ bị đập tỉnh (1-based, tính từ giờ ngủ đầu tiên):
 *  null = ngủ trọn tới giờ dậy dự định. Dùng chung rng với
 *  resolveSleep3D ở caller (main3d.ts roll trước rồi truyền giờ
 *  vào qua ctx.carBangHour — sleep3d.ts không import module này). */
export function rollCarBangHour3D(
  plannedHours: number,
  zombiesWithin8m: number,
  body: number,
  rng: () => number = Math.random,
): number | null {
  const perHour = carBangChancePerHour(zombiesWithin8m, body);
  if (perHour <= 0 || plannedHours <= 0) return null;
  for (let h = 1; h <= plannedHours; h++) {
    if (rng() < perHour) return h;
  }
  return null;
}

/** Có chăn không: ≥ 1 Vải ('cloth') trong túi thì ngủ xe ấm như
 *  trong nhà (chăn không bị tốn — vẫn nằm trong túi khi dậy). */
export function hasCarBlanket3D(clothCount: number): boolean {
  return clothCount >= 1;
}
