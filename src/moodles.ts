// GĐ26 (2/2) — Hệ thống Moodles (biểu tượng trạng thái kiểu Project Zomboid)
// & dữ liệu Hotbar nhanh. Pure TypeScript (no Phaser).

export type MoodleId =
  | 'hungry'
  | 'thirsty'
  | 'tired'
  | 'panic'
  | 'pain'
  | 'bleeding'
  | 'wet'
  | 'cold'
  | 'hot'
  | 'heavy';

export interface MoodleBadge {
  id: MoodleId;
  icon: string;
  label: string;
  severity: 1 | 2 | 3;
  bgColor: number;
  borderColor: number;
}

export interface MoodleInput {
  hunger: number; // 0..100 (low = hungry)
  thirst: number; // 0..100 (low = thirsty)
  fatigue: number; // 0..100 (low = tired in this codebase: SURVIVAL.fatigue drains to 0)
  panic: number; // 0..100
  pain: number; // 0..100
  bleeding: boolean;
  wetness: number; // 0..100
  bodyTemp: number; // C (normal 37)
  loadRatio: number; // weight / capacity
}

export const MOODLE_MAX_SHOWN = 6;

function severityColors(sev: 1 | 2 | 3): { bgColor: number; borderColor: number } {
  if (sev === 3) return { bgColor: 0x7c1d1d, borderColor: 0xff5a4a };
  if (sev === 2) return { bgColor: 0x7a4418, borderColor: 0xf0a040 };
  return { bgColor: 0x5c5420, borderColor: 0xd8c858 };
}

/**
 * Evaluates active Project Zomboid-style Moodles sorted by severity (worst first).
 * Empty array when the survivor is completely healthy & comfortable.
 */
export function computeMoodles(inp: MoodleInput): MoodleBadge[] {
  const out: MoodleBadge[] = [];
  const push = (id: MoodleId, icon: string, label: string, sev: 1 | 2 | 3): void => {
    const c = severityColors(sev);
    out.push({ id, icon, label, severity: sev, ...c });
  };

  if (inp.bleeding) push('bleeding', '🩸', 'Chảy máu', 3);

  if (inp.hunger < 15) push('hungry', '🍖', 'Đói lả', 3);
  else if (inp.hunger < 30) push('hungry', '🍖', 'Rất đói', 2);
  else if (inp.hunger < 45) push('hungry', '🍖', 'Hơi đói', 1);

  if (inp.thirst < 15) push('thirsty', '💧', 'Khát khô', 3);
  else if (inp.thirst < 30) push('thirsty', '💧', 'Rất khát', 2);
  else if (inp.thirst < 45) push('thirsty', '💧', 'Hơi khát', 1);

  if (inp.fatigue < 15) push('tired', '💤', 'Kiệt sức', 3);
  else if (inp.fatigue < 30) push('tired', '💤', 'Buồn ngủ', 2);
  else if (inp.fatigue < 45) push('tired', '💤', 'Mệt', 1);

  if (inp.panic >= 70) push('panic', '!', 'Hoảng loạn', 3);
  else if (inp.panic >= 40) push('panic', '!', 'Hoảng sợ', 2);
  else if (inp.panic >= 20) push('panic', '!', 'Lo lắng', 1);

  if (inp.pain >= 60) push('pain', '✚', 'Đau dữ dội', 3);
  else if (inp.pain >= 25) push('pain', '✚', 'Đau nhức', 2);

  if (inp.wetness >= 75) push('wet', '☂', 'Ướt sũng', 2);
  else if (inp.wetness >= 40) push('wet', '☂', 'Ẩm ướt', 1);

  if (inp.bodyTemp <= 35.4) push('cold', '❄', 'Hạ thân nhiệt', 3);
  else if (inp.bodyTemp <= 36.2) push('cold', '❄', 'Lạnh', 1);
  else if (inp.bodyTemp >= 38.6) push('hot', '☀', 'Say nắng', 3);
  else if (inp.bodyTemp >= 37.9) push('hot', '☀', 'Nóng', 1);

  if (inp.loadRatio >= 0.95) push('heavy', '⚖', 'Quá tải', 3);
  else if (inp.loadRatio >= 0.8) push('heavy', '⚖', 'Nặng nề', 1);

  out.sort((a, b) => b.severity - a.severity);
  return out.slice(0, MOODLE_MAX_SHOWN);
}
