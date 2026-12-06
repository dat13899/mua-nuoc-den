// GĐ61 — Ngộ độc thực phẩm kiểu Project Zomboid (thang đo 0..100).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Audit trước GĐ61: game đã có ngộ độc thực phẩm dạng NHỊ PHÂN từ
// GĐ5/GĐ6 (medical.ts: foodPoisonUntilMin — đồ thối 12h / nấm độc 8h,
// -1 HP/giờ suốt thời gian, khỏi khi hết giờ). GĐ61 thay nó bằng thang
// đo kiểu Zomboid B42, vì Zomboid thật không làm theo kiểu "bị hay
// không bị" mà theo mức độ.
//
// Căn cứ B42 (ghi rõ số nào tra được, số nào tự chốt):
// - Thang Sick moodle 4 nấc (pzfans B42.20.4, "Queasy in Project
//   Zomboid"): Queasy > 25, Nauseous > 50, Sick > 75, Fever > 90.
//   Đây là các ngưỡng đã tra được — dùng nguyên văn.
// - Chỉ nấc Fever mới rút máu (projectzom illness guide B42.22):
//   "Only the Fever stage drains health, so severe or repeated
//   poisoning can become dangerous." Các nấc dưới chỉ buồn nôn/nôn.
// - Khỏi: "stop eating the bad item first. Food sickness then fades
//   on its own... Staying Well Fed and rested speeds things up."
//   (projectzom B42.22). KHÔNG có thuốc đặc trị.
// - KHÁNG SINH KHÔNG CHỮA NGỘ ĐỘC (projectzom B42.22, mục FAQ:
//   "Do antibiotics cure sickness? No. Antibiotics only fight
//   ordinary wound infection."). Brief GĐ61 đoán kháng sinh chữa được
//   là SAI theo Zomboid — GĐ61 không nối kháng sinh vào ngộ độc.
//   Kháng sinh vẫn chữa nhiễm trùng vết thương như cũ (medical.ts).
// - Sả chanh (Lemongrass) trừ ~12 điểm ngộ độc mỗi lần dùng, sau đó
//   có thời gian chờ (projectzom wild-food guide B42.22 / pzfans
//   Queasy guide: "Lemongrass removes about 12 points of sickness
//   per use and then has a cooldown"). Số 12 đã tra được; thời gian
//   chờ không có con số công bố — tự chốt 6 giờ game, ghi rõ.
// - Hút thuốc khi KHÔNG phải người nghiện cũng cộng ngộ độc (pzfans
//   Queasy guide; nghiên cứu GĐ56: +14 điểm). GĐ56 đã hoãn việc này
//   vì lúc đó chưa có thang đo — nay thang đo đã có nên nối luôn.
// - Điểm cộng từng nguồn, tốc độ hồi, tỉ lệ nôn: TỰ CHỐT theo thang
//   B42 (ghi rõ): 1 bữa thối (+35) đưa lên Nauseous, 2 bữa lên Sick,
//   3 bữa lên Fever — đúng tinh thần "severe or repeated poisoning
//   can become dangerous". Nôn mửa là triệu chứng Zomboid có ở các
//   nấc cao (mất nước/đói khi nôn); tỉ lệ và lượng mất tự chốt.
// - Máu KHÔNG tự phai: Zomboid giữ ngộ độc cho tới khi thang đo hồi
//   về 0 (chỉ thời gian + ăn no + nghỉ mới làm nó giảm).

/** Điểm ngộ độc cộng vào thang đo 0..100 theo nguồn (tự chốt — xem đầu file). */
export const FP = {
  /** ngưỡng các nấc Sick moodle B42 (đã tra được — pzfans B42.20.4) */
  queasyAt: 25,
  nauseousAt: 50,
  sickAt: 75,
  feverAt: 90,
  /** điểm cộng khi ăn/uống/hút phải thứ độc (tự chốt) */
  points: {
    rotten: 35, // đồ ăn đã thối (freshness 0%)
    mushroom: 25, // nấm độc (15% khi hái — xem food.ts)
    rawMeat: 35, // thịt sống trúng độc (50% — xem food.ts)
    rainwater: 20, // nước mưa chưa đun
    cigarette: 14, // 1 điếu thuốc khi không phải người nghiện (B42)
  } as Record<string, number>,
  /** thang đo hồi tự nhiên: điểm / giờ game (tự chốt) */
  decayPerHour: 4,
  /** "Well Fed" — ăn no thì hồi nhanh gấp đôi (tự chốt ngưỡng đói) */
  wellFedAt: 75, // đói (hunger) >= 75 tính là ăn no
  wellFedMult: 2,
  /** chỉ nấc Fever mới rút máu (B42 — xem đầu file) */
  feverDrainPerHour: 1,
  /** tỉ lệ nôn mỗi giờ game ở nấc Sick / Fever (tự chốt) */
  vomitChancePerHour: { sick: 0.25, fever: 0.4 } as Record<string, number>,
  /** nôn một lần mất bao nhiêu nước / đói (tự chốt) */
  vomitThirst: 12,
  vomitHunger: 8,
  /** sả chanh: trừ 12 điểm/lần (đã tra được), chờ 6 giờ game (tự chốt) */
  lemongrassRelief: 12,
  lemongrassCooldownHours: 6,
} as const;

/** Nấc ngộ độc 0 (khỏe) .. 4 (Sốt cao). Ngưỡng B42 — xem đầu file. */
export function sicknessStage(v: number): 0 | 1 | 2 | 3 | 4 {
  const x = Math.max(0, Math.min(100, v || 0));
  if (x > FP.feverAt) return 4;
  if (x > FP.sickAt) return 3;
  if (x > FP.nauseousAt) return 2;
  if (x > FP.queasyAt) return 1;
  return 0;
}

export const SICKNESS_STAGE_NAME: Record<number, string> = {
  0: 'Khỏe',
  1: 'Buồn nôn',
  2: 'Buồn nôn nặng',
  3: 'Ốm nặng',
  4: 'Sốt cao',
};

/** Một dòng trạng thái cho panel Sức khỏe (giữ chữ "Ngộ độc"). */
export function sicknessLabel(v: number): string {
  const stage = sicknessStage(v);
  if (stage === 0) return '';
  return `Ngộ độc thực phẩm — ${SICKNESS_STAGE_NAME[stage]} (${Math.round(Math.max(0, Math.min(100, v || 0)))}%)`;
}

/** Cộng điểm ngộ độc, kẹp 0..100 (ăn thêm đồ độc khi đang ngộ độc
 * chỉ làm thang đo cao thêm, không reset thời gian như hệ nhị phân cũ). */
export function addSickness(v: number, points: number): number {
  return Math.max(0, Math.min(100, (v || 0) + points));
}

/** Thang đo hồi theo giờ game; ăn no (Well Fed) hồi nhanh gấp đôi.
 * Ngủ không nhân thêm ở đây — lúc ngủ đồng hồ game chạy nhanh gấp
 * 10 lần nên hồi theo giờ thật đã nhanh gấp 10 lần rồi. */
export function decaySickness(v: number, hours: number, wellFed: boolean): number {
  if (hours <= 0) return v || 0;
  const rate = FP.decayPerHour * (wellFed ? FP.wellFedMult : 1);
  return Math.max(0, (v || 0) - rate * hours);
}

/** Tỉ lệ nôn trong một khoảng `hours` giờ game ở nấc hiện tại
 * (chỉ nấc Sick trở lên mới nôn — tự chốt). */
export function vomitChance(hours: number, stage: number): number {
  if (hours <= 0) return 0;
  const perHour = stage >= 4 ? FP.vomitChancePerHour.fever : stage === 3 ? FP.vomitChancePerHour.sick : 0;
  if (perHour <= 0) return 0;
  return 1 - Math.pow(1 - perHour, hours);
}

/**
 * Chuyển đổi từ hệ nhị phân cũ (save cũ): save cũ lưu
 * foodPoisonUntilMin — nếu lúc lưu vẫn còn đang ngộ độc thì load
 * lên giữa thang đo (40 = Nauseous), thay vì khỏi hẳn lặng lẽ.
 * Save cũ đã hết ngộ độc thì load ở 0.
 */
export function foodSicknessFromLegacy(untilMin: number | undefined, nowMin: number): number {
  if (typeof untilMin !== 'number') return 0;
  return untilMin > nowMin ? 40 : 0;
}
