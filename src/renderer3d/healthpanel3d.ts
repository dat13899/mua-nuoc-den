// Health panel kiểu Project Zomboid (UI đợt 1) — sơ đồ cơ thể 6 bộ
// phận + thanh trạng thái + danh sách vết thương.
//
// Module THUẦN (không THREE/DOM): mọi quyết định hiển thị sống ở
// đây để check node kiểm được; main3d.ts chỉ render HTML theo nó.
// Dữ liệu y tế gốc vẫn ở medical3d.ts (wounds/bleeding/infection/
// Knox) và survival3d.ts (deep) — module này không đổi logic chữa
// trị nào, chỉ map dữ liệu sang màu/nhãn/thanh.
//
// Sơ đồ cơ thể (đúng kiểu Zomboid B41/B42):
//   - 6 bộ phận: Đầu, Thân, Tay trái, Tay phải, Chân trái, Chân phải.
//   - Game chỉ roll vết thương ở 5 bộ phận (medical3d.ts:
//     torso/armL/armR/legL/legR) — KHÔNG có vết thương ở đầu, nên
//     Đầu luôn xanh lá trừ khi có dữ liệu lạ. Vết thương nào có
//     `part` ngoài 5 giá trị trên (save cũ/lỗi) thì tính vào Thân
//     và ghi rõ "vị trí không rõ" ở danh sách vết thương.
//   - Màu theo mức nặng nhất của bộ phận: xanh lá = lành, vàng =
//     xước nhẹ, cam = nặng/nhiễm trùng, đỏ = đang chảy máu, xám =
//     đã băng (nhẹ, đang lành).
//
// Thanh trạng thái (kiểu Zomboid): Máu, Đói, Khát, Mệt, Thể lực,
// Thân nhiệt, Ướt — thanh ngang có số/%, màu xanh→vàng→đỏ theo mức.

import { isWoundInfected, knoxHoursLeft, knoxStage, type BodyPart3D, type Medical3DState, type Wound3D } from './medical3d';

export type HealthPartId = 'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR';

export type PartSeverity = 'ok' | 'scratch' | 'hurt' | 'bleeding' | 'bandaged';

export interface HealthBodyPart {
  id: HealthPartId;
  name: string;
  /** Bộ phận vết thương tương ứng trong medical3d (null = đầu: game không roll vết thương ở đầu). */
  woundPart: BodyPart3D | null;
  /** Slot quần áo mặc tương ứng (null = không có đồ mặc ở bộ phận này). */
  clothingSlot: 'head' | 'torso' | 'hands' | 'feet' | null;
}

export const HEALTH_BODY_PARTS: readonly HealthBodyPart[] = [
  { id: 'head', name: 'Đầu', woundPart: null, clothingSlot: 'head' },
  { id: 'torso', name: 'Thân', woundPart: 'torso', clothingSlot: 'torso' },
  { id: 'armL', name: 'Tay trái', woundPart: 'armL', clothingSlot: 'hands' },
  { id: 'armR', name: 'Tay phải', woundPart: 'armR', clothingSlot: 'hands' },
  { id: 'legL', name: 'Chân trái', woundPart: 'legL', clothingSlot: 'feet' },
  { id: 'legR', name: 'Chân phải', woundPart: 'legR', clothingSlot: 'feet' },
];

export const HEALTH_PART_IDS: readonly HealthPartId[] = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];

/** Class CSS cho từng mức (ghép sau `hp-part `): hp-ok / hp-scratch / hp-hurt / hp-bleeding / hp-bandaged. */
export const PART_SEVERITY_CLASS: Record<PartSeverity, string> = {
  ok: 'hp-ok',
  scratch: 'hp-scratch',
  hurt: 'hp-hurt',
  bleeding: 'hp-bleeding',
  bandaged: 'hp-bandaged',
};

export const PART_SEVERITY_LABEL: Record<PartSeverity, string> = {
  ok: 'Lành',
  scratch: 'Xước nhẹ',
  hurt: 'Nặng',
  bleeding: 'Đang chảy máu',
  bandaged: 'Đã băng',
};

/** Điểm nặng của 1 vết thương: càng cao càng nặng (quyết định màu bộ phận). */
export function woundSeverityScore(w: Wound3D): number {
  if (!w.bandaged && (w.type === 'bite' || w.type === 'laceration')) return 4; // chảy máu mạnh
  if (isWoundInfected(w)) return 3; // nhiễm trùng (dù đã băng)
  if (w.bandaged && (w.type === 'bite' || w.type === 'laceration')) return 3; // nặng, đang lành
  if (!w.bandaged) return 2; // trầy xước chưa băng
  return 1; // trầy xước đã băng, đang lành
}

export function severityFromScore(score: number): PartSeverity {
  if (score >= 4) return 'bleeding';
  if (score >= 3) return 'hurt';
  if (score >= 2) return 'scratch';
  if (score >= 1) return 'bandaged';
  return 'ok';
}

/** Mức nặng nhất của 1 bộ phận = max điểm các vết thương ở đó. */
export function partSeverity(wounds: readonly Wound3D[], woundPart: BodyPart3D | null): PartSeverity {
  if (!woundPart) return 'ok'; // đầu: game không roll vết thương ở đầu
  let worst = 0;
  for (const w of wounds) {
    if (woundPartOf(w) !== woundPart) continue;
    worst = Math.max(worst, woundSeverityScore(w));
  }
  return severityFromScore(worst);
}

/** Bộ phận thật của vết thương; `part` lạ (save cũ/lỗi) thì tính vào Thân. */
export function woundPartOf(w: Wound3D): BodyPart3D {
  const known: readonly string[] = ['torso', 'armL', 'armR', 'legL', 'legR'];
  return known.includes(w.part) ? w.part : 'torso';
}

/** true = vết thương có `part` ngoài 5 giá trị game roll (hiện ở Thân + ghi rõ). */
export function woundPartUnknown(w: Wound3D): boolean {
  return !['torso', 'armL', 'armR', 'legL', 'legR'].includes(w.part);
}

/** Mức nặng nhất toàn thân (dòng tóm tắt ở health-sub). */
export function worstSeverity(wounds: readonly Wound3D[]): PartSeverity {
  let worst = 0;
  for (const w of wounds) worst = Math.max(worst, woundSeverityScore(w));
  return severityFromScore(worst);
}

// --- thanh trạng thái -------------------------------------------------------

export type HealthBarKind = 'hp' | 'food' | 'water' | 'fatigue' | 'stamina' | 'temp' | 'wet';

export interface HealthBarDef {
  kind: HealthBarKind;
  label: string;
  /** Text hiển thị ở cột số (vd "55/100", "38,2°C"). */
  valueText: string;
  /** % đầy của thanh (0..100). */
  pct: number;
  /** Màu fill (#2ecc71 xanh / #f7d117 vàng / #e74c3c đỏ). */
  color: string;
}

export interface HealthBarsInput {
  hp: number;
  maxHp: number;
  food: number; // 0..100 (cao = no)
  water: number; // 0..100 (cao = đã khát)
  fatigue: number; // 0..100 (cao = mệt)
  stamina: number;
  staminaMax: number;
  tempC: number;
  wetness: number; // 0..100 (cao = ướt)
}

const GREEN = '#2ecc71';
const YELLOW = '#f7d117';
const RED = '#e74c3c';

/** Màu theo % "tốt": xanh ≥50, vàng 25–50, đỏ <25. */
export function colorForGoodPct(pct: number): string {
  if (pct >= 50) return GREEN;
  if (pct >= 25) return YELLOW;
  return RED;
}

/** Màu theo % "xấu" (mệt/ướt: cao = xấu): xanh <25, vàng 25–50, đỏ ≥50. */
export function colorForBadPct(pct: number): string {
  if (pct < 25) return GREEN;
  if (pct < 50) return YELLOW;
  return RED;
}

/** Màu thân nhiệt: 36,5–37,5°C xanh; lệch ±1°C vàng; lệch hơn đỏ. */
export function colorForTemp(tempC: number): string {
  const d = Math.abs(tempC - 37);
  if (d <= 0.5) return GREEN;
  if (d <= 1.5) return YELLOW;
  return RED;
}

const clamp01 = (v: number): number => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;

/** 7 thanh trạng thái kiểu Zomboid, theo đúng thứ tự hiển thị. */
export function healthBarDefs(input: HealthBarsInput): HealthBarDef[] {
  const hpPct = clamp01((input.hp / Math.max(1, input.maxHp)) * 100);
  const staminaPct = clamp01((input.stamina / Math.max(1, input.staminaMax)) * 100);
  const tempPct = clamp01(((input.tempC - 34) / (40 - 34)) * 100); // thang 34–40°C
  return [
    { kind: 'hp', label: 'Máu', valueText: `${Math.ceil(input.hp)}/${input.maxHp}`, pct: hpPct, color: colorForGoodPct(hpPct) },
    { kind: 'food', label: 'Đói', valueText: `${Math.round(input.food)}`, pct: clamp01(input.food), color: colorForGoodPct(input.food) },
    { kind: 'water', label: 'Khát', valueText: `${Math.round(input.water)}`, pct: clamp01(input.water), color: colorForGoodPct(input.water) },
    { kind: 'fatigue', label: 'Mệt', valueText: `${Math.round(input.fatigue)}%`, pct: clamp01(input.fatigue), color: colorForBadPct(input.fatigue) },
    { kind: 'stamina', label: 'Thể lực', valueText: `${Math.round(input.stamina)}/${Math.round(input.staminaMax)}`, pct: staminaPct, color: colorForGoodPct(staminaPct) },
    { kind: 'temp', label: 'Thân nhiệt', valueText: `${input.tempC.toFixed(1)}°C`, pct: tempPct, color: colorForTemp(input.tempC) },
    { kind: 'wet', label: 'Ướt', valueText: `${Math.round(input.wetness)}%`, pct: clamp01(input.wetness), color: colorForBadPct(input.wetness) },
  ];
}

// --- dòng Knox ---------------------------------------------------------------

export interface KnoxLine {
  stage: string;
  hoursLeft: number;
}

/** Dòng Knox khi đang nhiễm (null = chưa nhiễm): giai đoạn + giờ còn lại. */
export function knoxLine(med3d: Medical3DState): KnoxLine | null {
  if (!med3d.knox) return null;
  const stage = knoxStage(med3d);
  return { stage, hoursLeft: Math.round(knoxHoursLeft(med3d)) };
}

/** Tên giai đoạn Knox để hiện (Buồn nôn/Sốt/Hấp hối...). */
export function knoxStageLabel(med3d: Medical3DState): string {
  const line = knoxLine(med3d);
  if (!line) return 'Không nhiễm';
  const names: Record<string, string> = {
    incubation: 'Ủ bệnh',
    nausea: 'Buồn nôn',
    fever: 'Sốt cao',
    terminal: 'Hấp hối',
    none: 'Không nhiễm',
  };
  return names[line.stage] ?? line.stage;
}
