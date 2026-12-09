// Pack A — Deep Survival Systems for 3D Hanoi Game:
// Skills & XP, Sleep/Fatigue, Cooking/Raw Food, Temperature/Wetness/Seasons,
// Power & Water Grid, Books/VHS, Exercise, and Deep Medical (Bleeding/Poison).
import { ambientCForMonth, gameDateForDay, seasonNameForDay } from './seasonal3d';

export type SkillKey = 'melee' | 'aiming' | 'crafting' | 'medical' | 'survival' | 'mechanics' | 'strength' | 'fitness' | 'reloading'
  // Đợt 16 — tách kỹ năng theo vanilla B41: 9 kỹ năng gộp → 17.
  // Mộc/Nấu ăn/Nông nghiệp/Câu cá/Sơ cứu tách khỏi Chế tạo/Y tế/
  // Sinh tồn chung; Lén lút/Chạy nhanh/Bước nhẹ là 3 kỹ năng
  // nhanh nhẹn có XP sống thật (xem movexp3d.ts). KHÔNG tách vũ
  // khí theo loại của B42 (Long Blade/Short Blade...) — ngoài
  // phạm vi việc này.
  | 'carpentry' | 'cooking' | 'farming' | 'fishing' | 'firstAid' | 'sneaking' | 'sprinting' | 'lightfooted';

export interface SkillEntry {
  key: SkillKey;
  name: string;
  level: number;
  xp: number;
}

export interface DeepSurvivalState {
  tempC: number;
  wetness: number; // 0..100
  fatigue: number; // 0..100 (100 = exhausted)
  poison: number;  // 0..100
  rawMeat: number;
  cookedFood: number;
  fish: number;
  meds: number;
  books: number;
  serum: number;
  powerOn: boolean;
  waterGridOn: boolean;
  skills: Record<SkillKey, SkillEntry>;
}

export function createDeepSurvival(): DeepSurvivalState {
  return {
    tempC: 37.0,
    wetness: 0,
    fatigue: 0,
    poison: 0,
    rawMeat: 1,
    cookedFood: 1,
    fish: 0,
    meds: 1,
    books: 1,
    serum: 0,
    powerOn: true,
    waterGridOn: true,
    skills: {
      melee: { key: 'melee', name: 'Cận chiến', level: 1, xp: 0 },
      aiming: { key: 'aiming', name: 'Bắn súng', level: 1, xp: 0 },
      // Đợt 16 — 'Chế tạo / Mộc' tách làm 2: Chế tạo chung + Mộc
      // riêng (đóng ván/dựng tường/chế đồ gỗ); 'Sinh tồn / Câu cá'
      // tách làm 2: Sinh tồn chung + Câu cá riêng.
      crafting: { key: 'crafting', name: 'Chế tạo', level: 1, xp: 0 },
      medical: { key: 'medical', name: 'Y tế', level: 1, xp: 0 },
      survival: { key: 'survival', name: 'Sinh tồn', level: 1, xp: 0 },
      mechanics: { key: 'mechanics', name: 'Cơ khí', level: 1, xp: 0 },
      // Đợt 3 — tập thể dục (exercise3d): 2 kỹ năng thụ động kiểu
      // Zomboid, chỉ tăng bằng tập (chống đẩy → Sức mạnh, gập bụng
      // → Thể lực, squat → cả hai). Cùng hệ XP/cap với 6 kỹ năng cũ.
      strength: { key: 'strength', name: 'Sức mạnh', level: 1, xp: 0 },
      fitness: { key: 'fitness', name: 'Thể lực', level: 1, xp: 0 },
      // Đợt 15 — băng đạn (reload3d): kỹ năng Nạp đạn kiểu Zomboid
      // (đã tồn tại trong src/skills.ts 2D nhưng chết ở 3D — không
      // cho lợi ích gì). Tăng bằng nạp đạn (+12 XP) / gỡ kẹt (+6 XP)
      // / đọc sách Nạp đạn; mỗi cấp −5% thời gian nạp (sàn 50%).
      // Save cũ thiếu key thì core restore merge mặc định Lv.1.
      reloading: { key: 'reloading', name: 'Nạp đạn', level: 1, xp: 0 },
      // Đợt 16 — 8 kỹ năng tách theo vanilla B41 (xem SkillKey):
      // 4 kỹ năng nghề (Mộc/Nấu ăn/Nông nghiệp/Câu cá), Sơ cứu
      // tách khỏi Y tế chung, 3 kỹ năng nhanh nhẹn có XP sống thật
      // (movexp3d.ts). Save cũ thiếu key thì core restore merge
      // mặc định Lv.1 (như strength/fitness/reloading trước đây).
      carpentry: { key: 'carpentry', name: 'Mộc', level: 1, xp: 0 },
      cooking: { key: 'cooking', name: 'Nấu ăn', level: 1, xp: 0 },
      farming: { key: 'farming', name: 'Nông nghiệp', level: 1, xp: 0 },
      fishing: { key: 'fishing', name: 'Câu cá', level: 1, xp: 0 },
      firstAid: { key: 'firstAid', name: 'Sơ cứu', level: 1, xp: 0 },
      sneaking: { key: 'sneaking', name: 'Lén lút', level: 1, xp: 0 },
      sprinting: { key: 'sprinting', name: 'Chạy nhanh', level: 1, xp: 0 },
      lightfooted: { key: 'lightfooted', name: 'Bước nhẹ', level: 1, xp: 0 },
    },
  };
}

export function xpForNextLevel(level: number): number {
  return 80 + level * 60;
}

/** Tổng XP cần để đạt đúng `level` từ Lv.1 0 XP (vd Lv.2 = 140,
 *  Lv.3 = 140 + 200 = 340) — nghề cho cấp kỹ năng khởi đầu theo
 *  vanilla dùng hàm này để grant đúng cấp (đợt 16). */
export function xpToReachLevel(level: number): number {
  let total = 0;
  for (let lv = 1; lv < level; lv++) total += xpForNextLevel(lv);
  return total;
}

/** Grants XP and returns level-up message if leveled up. */
export function grantSkillXp(ds: DeepSurvivalState, key: SkillKey, amount: number): string | null {
  const s = ds.skills[key];
  s.xp += amount;
  let leveled = false;
  while (s.level < 10 && s.xp >= xpForNextLevel(s.level)) {
    s.xp -= xpForNextLevel(s.level);
    s.level++;
    leveled = true;
  }
  return leveled ? `⭐ Lên cấp ${s.name} Lv.${s.level}!` : null;
}

// loop7-seasonal: mùa + nhiệt độ theo LỊCH DƯƠNG THẬT từ 1/1/2026
// (xem seasonal3d.ts) — thay cho chu kỳ 28 ngày Xuân/Hè/Thu/Đông
// xoay vòng mỗi 7 ngày trước đây (không khớp Hà Nội thật, không
// bao giờ có Tết). Tên mùa: Nồm (tháng 2–4) / Mưa (5–10) / Lạnh
// (11–4); nhiệt độ trung bình tháng Hà Nội 17–30°C.
export function seasonForDay(day: number): { name: string; ambientC: number } {
  const gd = gameDateForDay(day);
  return { name: seasonNameForDay(day), ambientC: ambientCForMonth(gd.month) };
}

export function tickDeepSurvival(
  ds: DeepSurvivalState,
  dt: number,
  day: number,
  raining: boolean,
  indoors: boolean,
  nearHeat: boolean,
  sprinting: boolean,
  /** loop7-seasonal: tỉ lệ tốc độ ướt bị chặn (0..1) — áo mưa trong
   *  túi chặn 0.7, không có thì 0 (mặc định giữ hành vi cũ). */
  rainProtection = 0,
  /** loop12-A3: °C giữ ấm cộng dồn của đồ đang mặc (mũ + áo +
   *  găng + ủng) — cộng thẳng vào nhiệt độ mục tiêu của cơ thể. */
  warmBonusC = 0,
  /** Lưới điện quận hiện tại còn không (power3d.gridOn) — mặc định
   *  day < 14 giữ hành vi cũ cho caller chưa truyền (check cũ). */
  gridOn = day < 14,
): { hpDelta: number; statusMsg: string | null } {
  // Power & water shutoff: lưới điện + nước của TỪNG QUẬN cắt theo
  // ngày riêng của quận đó (power3d) — thay cho cắt toàn cục ngày 14
  // cũ. Gần nguồn nhiệt (lửa/máy phát) thì vẫn có điện dùng.
  ds.powerOn = gridOn || nearHeat;
  ds.waterGridOn = gridOn;

  // Wetness & body temperature
  if (raining && !indoors) {
    const prot = Math.max(0, Math.min(1, rainProtection));
    ds.wetness = Math.min(100, ds.wetness + dt * 6.5 * (1 - prot));
  } else {
    ds.wetness = Math.max(0, ds.wetness - dt * (nearHeat ? 14 : indoors ? 6 : 2.5));
  }

  const season = seasonForDay(day);
  const targetTemp = 37.0 + (season.ambientC - 26) * 0.06 - (ds.wetness / 100) * 1.4 + (nearHeat ? 0.6 : 0) + warmBonusC;
  ds.tempC += (targetTemp - ds.tempC) * Math.min(1, dt * 0.35);

  // Fatigue builds gradually
  ds.fatigue = Math.min(100, ds.fatigue + dt * (sprinting ? 0.7 : 0.22));

  let hpDelta = 0;
  if (ds.poison > 0) {
    ds.poison = Math.max(0, ds.poison - dt * 1.2);
    hpDelta -= dt * 1.8;
  }
  if (ds.tempC < 35.3) {
    hpDelta -= dt * 0.8;
  }
  return { hpDelta, statusMsg: null };
}
