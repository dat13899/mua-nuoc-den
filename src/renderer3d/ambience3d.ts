// Nhạc nền + ambient procedural bằng Web Audio, kiểu Project Zomboid
// (UI đợt 9 — ambience): module thuần, không THREE/DOM — chỉ hằng số
// + hàm chọn mức âm theo môi trường, node-check được bằng node.
// Âm thanh thật (oscillator/noise) sống trong sfx3d.ts; module này
// không phát tiếng, không chạm context âm thanh.
// Chỉ tổng hợp bằng Web Audio (oscillator/noise/filter), KHÔNG tải
// file nhạc ngoài, KHÔNG dùng nhạc có bản quyền.

/** Mức âm mặc định (gain 0..1, đã nhân qua master gain chung):
 *  nhạc pad nghe rõ mà không át hiệu ứng; mưa/gió/rên đều nhỏ hơn
 *  tiếng súng/đánh (0,14–0,34 trong sfx3d.ts). */
export const AMBIENCE3D = {
  /** Pad nhạc nền: đủ nghe trong lúc im ắng, không át tiếng game. */
  musicGain: 0.06,
  /** Tiếng mưa thường. */
  rainGain: 0.12,
  /** Tiếng mưa khi bão (ngày stormWillHappen). */
  stormRainGain: 0.18,
  /** Gió nhẹ trời quang. */
  windGain: 0.03,
  /** Gió bão. */
  stormWindGain: 0.07,
  /** Zombie rên ở 5m (gần nhất nghe rõ). */
  groanGainNear: 0.14,
  /** Zombie rên ở 30m (xa nhất còn nghe). */
  groanGainFar: 0.02,
  /** Xa hơn thì không nghe rên. */
  groanRadiusM: 30,
  /** Rên cách nhau 5–10 giây (không rên liên tục). */
  groanMinMs: 5000,
  groanMaxMs: 10000,
  /** Mỗi hợp âm pad kéo 8 giây. */
  chordSec: 8,
} as const;

/** Hợp âm pad u ám (Am – F – Dm – E), tần số Hz, quãng trầm —
 *  không chói tai, hợp không khí sinh tồn Hà Nội về đêm. */
export const AMBIENCE_CHORDS: readonly (readonly number[])[] = [
  [110.0, 130.81, 164.81], // Am: A2 C3 E3
  [87.31, 110.0, 130.81], // F: F2 A2 C3
  [146.83, 174.61, 220.0], // Dm: D3 F3 A3
  [164.81, 207.65, 246.94], // E: E3 G#3 B3
];

/** Hợp âm ở bước step (quay vòng Am–F–Dm–E). */
export function chordAt(step: number): readonly number[] {
  const n = AMBIENCE_CHORDS.length;
  return AMBIENCE_CHORDS[((step % n) + n) % n];
}

/** Mức tiếng mưa: 0 khi quang, 0,12 mưa thường, 0,18 mưa bão. */
export function rainLevel(raining: boolean, storm: boolean): number {
  if (!raining) return 0;
  return storm ? AMBIENCE3D.stormRainGain : AMBIENCE3D.rainGain;
}

/** Mức tiếng gió: bão to nhất, mưa thường thì gió chìm dưới tiếng
 *  mưa (nửa mức quang), trời quang chỉ gió nhẹ. */
export function windLevel(raining: boolean, storm: boolean): number {
  if (storm) return AMBIENCE3D.stormWindGain;
  if (raining) return AMBIENCE3D.windGain * 0.5;
  return AMBIENCE3D.windGain;
}

/** Độ to tiếng rên theo khoảng cách zombie gần nhất: 0 ngoài 30m,
 *  tăng dần (bình phương) khi lại gần, to nhất 0,14 ở sát người. */
export function groanLevel(distM: number): number {
  if (!Number.isFinite(distM) || distM >= AMBIENCE3D.groanRadiusM) return 0;
  const d = Math.max(0, distM);
  const t = 1 - d / AMBIENCE3D.groanRadiusM;
  return AMBIENCE3D.groanGainFar + (AMBIENCE3D.groanGainNear - AMBIENCE3D.groanGainFar) * t * t;
}

/** Khoảng nghỉ tới lần rên tiếp theo (5–10s, ngẫu nhiên). */
export function nextGroanDelayMs(): number {
  return AMBIENCE3D.groanMinMs + Math.random() * (AMBIENCE3D.groanMaxMs - AMBIENCE3D.groanMinMs);
}
