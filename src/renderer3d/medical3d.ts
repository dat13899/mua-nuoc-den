// Y tế sâu 3D — mô hình nhiễm Knox + vết thương đầy đủ (loop1-medical).
// Pure TypeScript (không DOM, không three.js) để node check được qua
// esbuild, giống loot3d.ts. Đưa 3D về gần Zomboid vanilla / 2D
// (bản 2D cũ, GĐ6) — trước đây 3D chỉ có 1 cờ `state.bleeding`
// boolean, zombie cắn 35% là chảy máu, băng gạc xóa cờ, không phân
// biệt loại vết thương, không có nhiễm Knox, không lành theo thời gian.
//
// Số liệu lấy thẳng từ bản 2D cũ (bảng MED) và wiki Zomboid
// B41 — mọi số dưới đây đều có nguồn đó, trừ những chỗ ghi rõ "3D":
// - Knox theo loại vết thương: trầy 7%, rách 25%, cắn 100%.
// - Knox giết sau 48–72 giờ game (2–3 ngày), tiến triển qua các giai
//   đoạn: ủ bệnh (<12h, không triệu chứng) → buồn nôn (12–24h) →
//   sốt (24–36h) → hấp hối (≥36h); rút máu 0 / 0,5 / 1,5 / 3 HP/giờ.
// - Chảy máu khi vết thương hở: trầy 1, rách 3, cắn 5 HP/giờ game.
// - Lành: trầy 12h, rách 24h, cắn 36h (khi đã băng bó); vết thương
//   hở lành chậm (×0,35); băng bẩn (bẩn ≥70) lành chậm một nửa và
//   nhiễm trùng nhanh hơn; khử trùng lành nhanh ×1,5; kỹ năng Y tế
//   +8%/cấp (công thức firstAidHealMult của 2D); ăn no (đói >50)
//   lành nhanh ×1,5.
// - Nhiễm trùng vết thương THƯỜNG (không phải Knox): vết hở +4/giờ,
//   băng sạch +0,5/giờ, băng bẩn +2/giờ; ≥50 là nhiễm trùng (không
//   lành, rút 1 HP/giờ); kháng sinh trừ 10/giờ trong liệu trình 12h.
// - Kháng sinh LÀM CHẬM Knox một nửa (tiến triển 0,5× trong liệu
//   trình) — nhưng KHÔNG chữa Knox (vanilla: chỉ huyết thanh mới
//   chữa, xem dưới). Kháng sinh cũng KHÔNG chữa ngộ độc (B42, như 2D).
// - Huyết thanh Knox-26 CHỮA ĐƯỢC nhiễm Knox — ĐÂY LÀ ĐIỂM KHÁC
//   VANILLA/2D, có chủ ý và là TRADEOFF RÕ RÀNG: 3D dùng huyết thanh
//   làm điều kiện thắng (đủ 3/3 là thắng game), nên tiêm 1 liều để
//   chữa nhiễm tốn đúng 1 liều đếm (deep.serum −1) và làm thắng chậm
//   lại — người chơi phải chọn giữa sống tiếp hay giữ tiến độ thắng.
//   Ghi rõ trong code gọi (main3d.ts) và README.
//
// Thời gian: mọi mốc đều tính bằng PHÚT GAME tuyệt đối
// (absoluteGameMinutes = (ngày−1)×1440 + phút trong ngày), giống 2D.

export type WoundType3D = 'scratch' | 'laceration' | 'bite';
export type BodyPart3D = 'torso' | 'armL' | 'armR' | 'legL' | 'legR';

export const WOUND_NAME3D: Record<WoundType3D, string> = {
  scratch: 'Trầy xước',
  laceration: 'Rách sâu',
  bite: 'Bị cắn',
};

export const BODY_PART_NAME3D: Record<BodyPart3D, string> = {
  torso: 'Ngực',
  armL: 'Tay trái',
  armR: 'Tay phải',
  legL: 'Chân trái',
  legR: 'Chân phải',
};

export interface Wound3D {
  id: number;
  part: BodyPart3D;
  type: WoundType3D;
  /** phút game tuyệt đối lúc bị thương */
  startMin: number;
  /** 0..100 tiến độ lành; 100 = lành hẳn (bị gỡ khỏi danh sách) */
  heal: number;
  bandaged: boolean;
  /** 0..100 độ bẩn của băng (chỉ khi đang băng) */
  dirt: number;
  disinfected: boolean;
  /** 0..100 nhiễm trùng vết thương thường (>= 50 = đã nhiễm trùng) */
  infection: number;
}

export type KnoxStage = 'none' | 'incubation' | 'nausea' | 'fever' | 'terminal';

export const KNOX_STAGE_NAME: Record<KnoxStage, string> = {
  none: 'Không nhiễm',
  incubation: 'Ủ bệnh',
  nausea: 'Buồn nôn',
  fever: 'Sốt cao',
  terminal: 'Hấp hối',
};

export interface Knox3D {
  /** phút game tuyệt đối lúc nhiễm */
  startMin: number;
  /** số giờ game từ lúc nhiễm tới lúc chết (48–72, roll lúc nhiễm) */
  deathHours: number;
  /** số giờ nhiễm ĐÃ TIẾN TRIỂN (kháng sinh làm nó chạy chậm 0,5×) */
  progressHours: number;
}

export interface Medical3DState {
  wounds: Wound3D[];
  nextWoundId: number;
  /** phút game tuyệt đối tới lúc hết liệu trình kháng sinh (0 = không uống) */
  antibioticsUntilMin: number;
  /** nhiễm Knox — null = chưa nhiễm */
  knox: Knox3D | null;
}

export function freshMedical3d(): Medical3DState {
  return { wounds: [], nextWoundId: 1, antibioticsUntilMin: 0, knox: null };
}

/** Phút game tuyệt đối, dùng làm mốc cho mọi vết thương / liệu trình. */
export function absoluteGameMinutes(day: number, gameMinutes: number): number {
  return (day - 1) * 1440 + gameMinutes;
}

export const MED3D = {
  // Knox theo loại vết thương — tỉ lệ vanilla B41 / 2D (MED.knoxChance).
  knoxChance: { scratch: 0.07, laceration: 0.25, bite: 1.0 } as Record<WoundType3D, number>,
  /** Knox giết sau 48–72 giờ game (2D: knoxDeathHoursMin/Max). */
  knoxDeathHoursMin: 48,
  knoxDeathHoursMax: 72,
  /** Rút máu Knox theo giai đoạn (giờ đã tiến triển) — 2D knoxDrainPerHour. */
  knoxDrainPerHour: [
    { untilHour: 12, hp: 0 },
    { untilHour: 24, hp: 0.5 },
    { untilHour: 36, hp: 1.5 },
    { untilHour: Infinity, hp: 3 },
  ] as { untilHour: number; hp: number }[],
  /** Kháng sinh làm Knox tiến triển chậm lại bấy nhiêu lần. */
  antibioticsKnoxSlowMult: 0.5,
  /** Liệu trình kháng sinh: 12 giờ game (2D: antibioticsHours). */
  antibioticsHours: 12,
  // Chảy máu HP/giờ khi vết thương HỞ (2D: bleedPerHour).
  bleedPerHour: { scratch: 1, laceration: 3, bite: 5 } as Record<WoundType3D, number>,
  // Lành: giờ game để lành hẳn khi đã băng bó (2D: healHours).
  healHours: { scratch: 12, laceration: 24, bite: 36 } as Record<WoundType3D, number>,
  /** Vết thương hở (không băng) lành chậm bấy nhiêu so với đã băng. */
  openHealMult: 0.35,
  /** Băng bẩn (>= dirtyAt): lành chậm một nửa (2D: dirtyAt 70). */
  dirtyAt: 70,
  dirtyHealMult: 0.5,
  /** Băng bẩn thêm bẩn bấy nhiêu / giờ (100 = bẩn hẳn sau ~24h). */
  dirtPerHour: 100 / 24,
  /** Khử trùng: lành nhanh ×1,5 (2D: disinfectHealMult). */
  disinfectHealMult: 1.5,
  /** Y tế: +8% tốc độ lành / cấp (2D: firstAidHealMult). */
  healPerMedicalLevel: 0.08,
  /** Ăn no (đói > 50): lành nhanh ×1,5. */
  fedHealMult: 1.5,
  // Nhiễm trùng vết thương thường / giờ (2D: infectionPerHour).
  infectionPerHour: { open: 4, cleanBandage: 0.5, dirtyBandage: 2 } as const,
  /** infection >= này: vết thương đã nhiễm trùng (không lành, rút máu). */
  infectedAt: 50,
  /** HP rút / giờ bởi MỘT vết thương đã nhiễm trùng. */
  infectedDrainPerHour: 1,
  /** Kháng sinh trừ nhiễm trùng vết thương bấy nhiêu / giờ. */
  antibioticsClearPerHour: 10,
  // Đau: cộng vào chỉ số đau tổng (2D: painOf, không tính gãy/bỏng ở 3D).
  painOf: { scratch: 10, laceration: 25, bite: 35 } as Record<WoundType3D, number>,
  infectedPainBonus: 15,
  /** Hồi máu +HP/giờ khi không chảy máu + ăn no + uống đủ (2D: regenPerHour). */
  regenPerHour: 1,
  /** Tỉ lệ 1 cú zombie đánh trúng gây ra vết thương (3D: brute cắn
   *  nhiều hơn walker — phân bố loại vết thương theo 2D woundType). */
  noWoundChance: { walker: 0.25, brute: 0.15 } as const,
  woundType: {
    walker: { scratch: 0.6, laceration: 0.25, bite: 0.15 },
    brute: { scratch: 0.45, laceration: 0.3, bite: 0.25 },
  } as Record<'walker' | 'brute', Record<WoundType3D, number>>,
  partWeight: { torso: 0.3, armL: 0.2, armR: 0.2, legL: 0.15, legR: 0.15 } as Record<BodyPart3D, number>,
} as const;

// --- roll vết thương khi zombie đánh trúng -----------------------------------

function rollPart(rng: () => number): BodyPart3D {
  const parts: BodyPart3D[] = ['torso', 'armL', 'armR', 'legL', 'legR'];
  let r = rng();
  for (const p of parts) {
    r -= MED3D.partWeight[p];
    if (r <= 0) return p;
  }
  return 'torso';
}

export interface ZombieHitResult {
  /** null = cú đánh trúng nhưng không gây vết thương (chỉ mất máu) */
  wound: Wound3D | null;
  /** true = cú này đã gây nhiễm Knox (chỉ khi có vết thương mới) */
  knoxInfected: boolean;
}

/** Gây 1 vết thương (roll Knox kèm theo). Trả về vết thương + có nhiễm Knox không. */
export function addWound3d(
  s: Medical3DState,
  type: WoundType3D,
  part: BodyPart3D,
  nowMin: number,
  rng: () => number = Math.random,
): { wound: Wound3D; knoxInfected: boolean } {
  const wound: Wound3D = {
    id: s.nextWoundId++,
    part,
    type,
    startMin: nowMin,
    heal: 0,
    bandaged: false,
    dirt: 0,
    disinfected: false,
    infection: 0,
  };
  s.wounds.push(wound);
  let knoxInfected = false;
  if (!s.knox && rng() < MED3D.knoxChance[type]) {
    const deathHours =
      MED3D.knoxDeathHoursMin + rng() * (MED3D.knoxDeathHoursMax - MED3D.knoxDeathHoursMin);
    s.knox = { startMin: nowMin, deathHours, progressHours: 0 };
    knoxInfected = true;
  }
  return { wound, knoxInfected };
}

/** Roll toàn bộ 1 cú zombie đánh trúng: có vết thương không, loại nào, ở đâu. */
export function applyZombieHit(
  s: Medical3DState,
  nowMin: number,
  opts: { brute?: boolean; rng?: () => number } = {},
): ZombieHitResult {
  const rng = opts.rng ?? Math.random;
  const kind = opts.brute ? 'brute' : 'walker';
  if (rng() < MED3D.noWoundChance[kind]) return { wound: null, knoxInfected: false };
  const t = MED3D.woundType[kind];
  const r = rng();
  const type: WoundType3D =
    r < t.scratch ? 'scratch' : r < t.scratch + t.laceration ? 'laceration' : 'bite';
  const { wound, knoxInfected } = addWound3d(s, type, rollPart(rng), nowMin, rng);
  return { wound, knoxInfected };
}

// --- băng bó / kháng sinh / huyết thanh ---------------------------------------

/** Băng 1 vết thương. Băng sạch (clean=true) cầm máu; băng bẩn
 *  (clean=false — vd băng lại bằng vải bẩn) bắt đầu đã bẩn 80/100:
 *  lành chậm một nửa, nhiễm trùng nhanh hơn (xem tickMedical3d). */
export function bandageWound(
  s: Medical3DState,
  woundId: number,
  clean = true,
): Wound3D | null {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w) return null;
  w.bandaged = true;
  w.dirt = clean ? 0 : 80;
  return w;
}

/** Băng vết thương đang chảy máu nặng nhất (cắn > rách > trầy). */
export function bandageWorstBleedingWound(
  s: Medical3DState,
  clean = true,
): Wound3D | null {
  const open = s.wounds.filter((w) => !w.bandaged);
  if (open.length === 0) return null;
  open.sort((a, b) => MED3D.bleedPerHour[b.type] - MED3D.bleedPerHour[a.type]);
  return bandageWound(s, open[0].id, clean);
}

/** UI đợt 6 — khử trùng 1 vết thương bằng bông cồn: bật cờ
 *  `disinfected` để nhịp sau lành nhanh ×1,5 (MED3D.disinfectHealMult,
 *  đã có trong tickMedical3d). Trả null khi vết không có hoặc đã
 *  khử trùng rồi (không tốn cồn vô ích). */
export function disinfectWound(
  s: Medical3DState,
  woundId: number,
): Wound3D | null {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w || w.disinfected) return null;
  w.disinfected = true;
  return w;
}

/** Khử trùng vết thương chưa khử trùng nặng nhất (cắn > rách > trầy)
 *  — dùng khi bấm "Dùng" bông cồn trong túi (không cần chọn vết). */
export function disinfectWorstWound(s: Medical3DState): Wound3D | null {
  const open = s.wounds.filter((w) => !w.disinfected);
  if (open.length === 0) return null;
  open.sort((a, b) => MED3D.bleedPerHour[b.type] - MED3D.bleedPerHour[a.type]);
  return disinfectWound(s, open[0].id);
}

/** Tháo băng 1 vết thương (để thay băng bẩn bằng băng sạch). */
export function removeBandage(s: Medical3DState, woundId: number): Wound3D | null {
  const w = s.wounds.find((x) => x.id === woundId);
  if (!w) return null;
  w.bandaged = false;
  w.dirt = 0;
  return w;
}

/** Uống kháng sinh: bắt đầu liệu trình 12 giờ game — trong thời gian
 *  này nhiễm trùng vết thương thường giảm dần và Knox tiến triển
 *  chậm một nửa. KHÔNG chữa khỏi Knox, KHÔNG chữa ngộ độc. */
export function startAntibiotics(s: Medical3DState, nowMin: number): void {
  s.antibioticsUntilMin = nowMin + MED3D.antibioticsHours * 60;
}

export function antibioticsActive(s: Medical3DState, nowMin: number): boolean {
  return s.antibioticsUntilMin > nowMin;
}

/** Tiêm huyết thanh Knox-26 để chữa nhiễm Knox. TRADEOFF (xem đầu
 *  file): hàm này chỉ xóa nhiễm — việc tốn 1 liều đếm (serum −1,
 *  thắng chậm lại) do code gọi (main3d.ts) thực hiện và hiển thị rõ
 *  cho người chơi. Trả false khi không nhiễm (không tốn liều). */
export function cureKnoxWithSerum(s: Medical3DState): boolean {
  if (!s.knox) return false;
  s.knox = null;
  return true;
}

// --- truy vấn trạng thái -------------------------------------------------------

export function isBleeding(s: Medical3DState): boolean {
  return s.wounds.some((w) => !w.bandaged);
}

export function bleedRatePerHour(w: Wound3D): number {
  return w.bandaged ? 0 : MED3D.bleedPerHour[w.type];
}

export function isWoundInfected(w: Wound3D): boolean {
  return w.infection >= MED3D.infectedAt;
}

export function isBandageDirty(w: Wound3D): boolean {
  return w.bandaged && w.dirt >= MED3D.dirtyAt;
}

/** Giai đoạn nhiễm Knox hiện tại (tính theo giờ ĐÃ TIẾN TRIỂN,
 *  kháng sinh làm đồng hồ này chạy chậm lại). */
export function knoxStage(s: Medical3DState): KnoxStage {
  if (!s.knox) return 'none';
  const h = s.knox.progressHours;
  if (h < 12) return 'incubation';
  if (h < 24) return 'nausea';
  if (h < 36) return 'fever';
  return 'terminal';
}

export function knoxDrainPerHour(s: Medical3DState): number {
  if (!s.knox) return 0;
  const h = s.knox.progressHours;
  for (const tier of MED3D.knoxDrainPerHour) {
    if (h < tier.untilHour) return tier.hp;
  }
  return 3;
}

/** Số giờ game còn lại trước khi Knox giết (theo tiến triển thực tế). */
export function knoxHoursLeft(s: Medical3DState): number {
  if (!s.knox) return 0;
  return Math.max(0, s.knox.deathHours - s.knox.progressHours);
}

export function woundSummary(w: Wound3D): string {
  const bits = [`${WOUND_NAME3D[w.type]} (${BODY_PART_NAME3D[w.part]})`];
  if (w.bandaged) bits.push(isBandageDirty(w) ? 'băng bẩn — thay băng!' : 'đã băng');
  else bits.push('đang chảy máu');
  if (isWoundInfected(w)) bits.push('NHIỄM TRÙNG');
  if (w.disinfected) bits.push('đã khử trùng');
  bits.push(`lành ${Math.floor(w.heal)}%`);
  return bits.join(' · ');
}

// --- nhịp thời gian (gọi mỗi khi đồng hồ game nhảy) ----------------------------

export interface MedicalTickResult {
  /** HP thay đổi trong nhịp này (âm = mất máu, dương = hồi máu). */
  hpDelta: number;
  /** true = Knox đã tới giờ chết trong nhịp này. */
  knoxDied: boolean;
  /** id các vết thương vừa lành hẳn. */
  healedIds: number[];
  /** Giai đoạn Knox sau nhịp (để UI/toast phát hiện đổi giai đoạn). */
  knoxStage: KnoxStage;
}

export interface MedicalTickOpts {
  /** phút game tuyệt đối lúc bắt đầu nhịp (để tính liệu trình kháng sinh). */
  nowMin: number;
  /** cấp kỹ năng Y tế (1..10) — càng cao lành càng nhanh. */
  medicalLevel?: number;
  /** đói > 50 — ăn no lành nhanh ×1,5. */
  fed?: boolean;
  /** khát > 50 — cần cùng `fed` để hồi máu. */
  hydrated?: boolean;
  /** Đợt 16 — moodstats: hệ số hồi máu theo Buồn bã (unhappyHealMult:
   *  1 ở buồn 0, 0,5 ở buồn 100); mặc định 1. Chỉ nhân regen HP/giờ,
   *  không nhân lành vết thương. */
  healMult?: number;
}

/** Tiến thời gian y tế thêm `dtMin` phút game. Gọi 1 lần mỗi nhịp
 *  game (kể cả khi ngủ nhảy 4 tiếng — lúc đó dtMin = 240). */
export function tickMedical3d(
  s: Medical3DState,
  dtMin: number,
  opts: MedicalTickOpts,
): MedicalTickResult {
  const h = Math.max(0, dtMin) / 60;
  const medicalLevel = opts.medicalLevel ?? 1;
  const onAntibiotics = antibioticsActive(s, opts.nowMin);
  let hpDelta = 0;
  let knoxDied = false;

  // --- Knox: tiến triển (kháng sinh 0,5×) + rút máu theo giai đoạn ---
  if (s.knox) {
    s.knox.progressHours += h * (onAntibiotics ? MED3D.antibioticsKnoxSlowMult : 1);
    hpDelta -= knoxDrainPerHour(s) * h;
    if (s.knox.progressHours >= s.knox.deathHours) knoxDied = true;
  }

  // --- từng vết thương: bẩn băng, nhiễm trùng, lành, chảy máu ---
  const healedIds: number[] = [];
  for (const w of s.wounds) {
    if (w.bandaged) w.dirt = Math.min(100, w.dirt + MED3D.dirtPerHour * h);
    const dirty = isBandageDirty(w);
    const infRate = w.bandaged
      ? dirty
        ? MED3D.infectionPerHour.dirtyBandage
        : MED3D.infectionPerHour.cleanBandage
      : MED3D.infectionPerHour.open;
    w.infection = Math.min(100, Math.max(0, w.infection + infRate * h));
    if (onAntibiotics) {
      w.infection = Math.max(0, w.infection - MED3D.antibioticsClearPerHour * h);
    }
    hpDelta -= bleedRatePerHour(w) * h;
    if (isWoundInfected(w)) hpDelta -= MED3D.infectedDrainPerHour * h;
    if (!isWoundInfected(w)) {
      const mult =
        (w.bandaged ? 1 : MED3D.openHealMult) *
        (dirty ? MED3D.dirtyHealMult : 1) *
        (w.disinfected ? MED3D.disinfectHealMult : 1) *
        (1 + MED3D.healPerMedicalLevel * medicalLevel) *
        (opts.fed ? MED3D.fedHealMult : 1);
      w.heal = Math.min(100, w.heal + (100 / MED3D.healHours[w.type]) * mult * h);
    }
    if (w.heal >= 100) healedIds.push(w.id);
  }
  if (healedIds.length > 0) {
    s.wounds = s.wounds.filter((w) => w.heal < 100);
  }

  // --- hồi máu: không chảy máu + ăn no + uống đủ (như 2D regen) ---
  // Đợt 16: Buồn bã cao hồi máu chậm (healMult 1 -> 0,5) — chỉ regen
  // HP/giờ, vết thương lành theo tốc độ riêng ở trên.
  if (!isBleeding(s) && opts.fed && opts.hydrated) {
    hpDelta += MED3D.regenPerHour * h * (opts.healMult ?? 1);
  }

  return { hpDelta, knoxDied, healedIds, knoxStage: knoxStage(s) };
}

// --- save/load (không bump SAVE_VERSION: field mới optional) -------------------

export function serializeMedical3d(s: Medical3DState): Medical3DState {
  return {
    wounds: s.wounds.map((w) => ({ ...w })),
    nextWoundId: s.nextWoundId,
    antibioticsUntilMin: s.antibioticsUntilMin,
    knox: s.knox ? { ...s.knox } : null,
  };
}

/** Đọc trạng thái y tế từ save. Save cũ không có field này → trạng
 *  thái mới trống; save cũ đang chảy máu (cờ boolean cũ) → giữ lại
 *  1 vết rách hở để không tự dưng hết chảy máu khi load lại. */
export function deserializeMedical3d(
  raw: unknown,
  legacyBleeding = false,
): Medical3DState {
  const fresh = freshMedical3d();
  if (!raw || typeof raw !== 'object') {
    if (legacyBleeding) {
      fresh.wounds.push({
        id: 1, part: 'armL', type: 'laceration', startMin: 0,
        heal: 0, bandaged: false, dirt: 0, disinfected: false, infection: 0,
      });
      fresh.nextWoundId = 2;
    }
    return fresh;
  }
  const r = raw as Partial<Medical3DState>;
  const wounds = Array.isArray(r.wounds) ? r.wounds : [];
  fresh.wounds = wounds
    .filter((w): w is Wound3D => !!w && typeof w === 'object')
    .map((w) => ({
      id: typeof w.id === 'number' ? w.id : 0,
      part: (['torso', 'armL', 'armR', 'legL', 'legR'].includes(w.part) ? w.part : 'torso') as BodyPart3D,
      type: (['scratch', 'laceration', 'bite'].includes(w.type) ? w.type : 'scratch') as WoundType3D,
      startMin: typeof w.startMin === 'number' ? w.startMin : 0,
      heal: Math.min(100, Math.max(0, typeof w.heal === 'number' ? w.heal : 0)),
      bandaged: w.bandaged === true,
      dirt: Math.min(100, Math.max(0, typeof w.dirt === 'number' ? w.dirt : 0)),
      disinfected: w.disinfected === true,
      infection: Math.min(100, Math.max(0, typeof w.infection === 'number' ? w.infection : 0)),
    }))
    .filter((w) => w.heal < 100);
  fresh.nextWoundId =
    Math.max(1, typeof r.nextWoundId === 'number' ? r.nextWoundId : 1, ...fresh.wounds.map((w) => w.id + 1));
  fresh.antibioticsUntilMin = typeof r.antibioticsUntilMin === 'number' ? r.antibioticsUntilMin : 0;
  const k = r.knox;
  fresh.knox =
    k && typeof k === 'object' && typeof k.deathHours === 'number'
      ? {
          startMin: typeof k.startMin === 'number' ? k.startMin : 0,
          deathHours: Math.min(72, Math.max(48, k.deathHours)),
          progressHours: Math.min(
            k.deathHours,
            Math.max(0, typeof k.progressHours === 'number' ? k.progressHours : 0),
          ),
        }
      : null;
  return fresh;
}
