// Chip môi trường trên màn hẹp kiểu Project Zomboid (UI đợt 13 —
// hudenv): dòng #hud-env đầy đủ (Ướt · Thân nhiệt · Điện · Nước ·
// cảm lạnh / đau cơ / cháy nhà / cháy cây / giá phơi) bị ẩn hẳn ở 2
// breakpoint màn hẹp (max-width 640px + max-height 500px) nên người
// chơi mobile không còn cách nào xem Điện/Nước CẮT trên HUD. Trên
// màn hẹp chỉ hiện chip gọn KHI BẤT THƯỜNG, bình thường thì không
// chiếm chỗ nào:
//   Ướt ≥ 1% / thân nhiệt < 36.0°C hoặc > 37.8°C / Điện CẮT / Nước
//   CẮT / text cảm lạnh / đau cơ / cháy nhà / cháy cây / giá phơi
//   (tái dùng đúng text helper đã có, chỉ gom lại thành chip).
// Ngưỡng thân nhiệt: targetTemp trong survival3d = 37 + (ambient -
// 26)*0.06 - ướt*1.4% + gần lửa 0.6 — tháng lạnh nhất Hà Nội ~17°C
// nên thân nhiệt khô ráo thấp nhất ~36.5°C, chỉ ướt đẫm + lạnh mới
// xuống < 36.0°C; nóng nhất ~37.8°C (đồ ấm + gần lửa).
// Không THREE, không DOM — dùng được trong node check.
export const HUDENV3D = { wetMin: 1, tempLow: 36.0, tempHigh: 37.8 } as const;

export interface EnvAlertInput {
  /** độ ướt 0..100 (deep.wetness) */
  wetness: number;
  /** thân nhiệt °C (deep.tempC) */
  tempC: number;
  /** true khi điện sinh tồn CẮT (!deep.powerOn) */
  powerCut: boolean;
  /** true khi nước sinh tồn CẮT (!deep.waterGridOn) */
  waterCut: boolean;
  /** text helper đã có: cảm lạnh / viêm phổi / đang rét, '' khi không có */
  coldText: string;
  /** text helper đã có: đau cơ, '' khi không có */
  soreText: string;
  /** text helper đã có: nhà đang cháy, '' khi không có */
  fireText: string;
  /** text helper đã có: cây đang cháy, '' khi không có */
  treeFireText: string;
  /** text helper đã có: giá phơi, '' khi không có */
  preserveText: string;
}

/** Danh sách chip ngắn cho màn hẹp — [] khi mọi thứ bình thường. */
export function envAlertChips(i: EnvAlertInput): string[] {
  const chips: string[] = [];
  if (Math.round(i.wetness) >= HUDENV3D.wetMin) chips.push(`💦 Ướt ${Math.round(i.wetness)}%`);
  if (i.tempC < HUDENV3D.tempLow || i.tempC > HUDENV3D.tempHigh) chips.push(`🌡 ${i.tempC.toFixed(1)}°C`);
  if (i.powerCut) chips.push('⚡ Điện CẮT');
  if (i.waterCut) chips.push('💧 Nước CẮT');
  if (i.coldText) chips.push(i.coldText);
  if (i.soreText) chips.push(i.soreText);
  if (i.fireText) chips.push(i.fireText);
  if (i.treeFireText) chips.push(i.treeFireText);
  if (i.preserveText) chips.push(i.preserveText);
  return chips;
}
