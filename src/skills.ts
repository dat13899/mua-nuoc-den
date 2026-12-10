// 2D-ERA FILE — không dùng trong bản 3D: không module 3D nào import
// file này (chỉ còn 2 import type SkillId từ items.ts/press.ts, bị
// xóa lúc compile nên file không vào bundle 3D). SkillId ở đây khác
// SkillKey 3D (survival3d.ts: có electrical/metalworking/tailoring/
// trapping, không có medical/survival/crafting). Giữ lại làm tài
// liệu 2D; đừng import từ 3D.
// GĐ7 — Kỹ năng & tạo nhân vật (kiểu Project Zomboid).
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Skills 0-10, XP earned BY DOING (Zomboid: you level by using the
//   skill, not by spending points). XP to go from level n to n+1 is
//   100*(n+1) (Zomboid's curve: 100, 200, 300, ...). Level 10 is the cap.
// - Occupations give starting skill levels (Zomboid: e.g. Carpenter
//   starts at Carpentry 3, Chef at Cooking 3) plus a couple of starting
//   items that fit the job. The ninja's katana stays the universal
//   starting weapon (the character's signature weapon — the scene still
//   hands it out on top of the occupation kit).
// - Traits use Zomboid's point system: positive traits COST points
//   (negative values), negative traits GIVE points (positive values),
//   and the total must be >= 0 to start. Costs are Zomboid's own
//   (Strong 6, Athletic 10, Fast Learner 6, Brave 4, Handy 4,
//   Outdoorsman 2, Weak 6, Unfit 6, Slow Learner 6, Cowardly 4,
//   Hemophobic 4, Clumsy 4).
// - Every trait has a REAL mechanical effect (not a label): Strong/Weak
//   change carry weight and melee damage, Athletic/Unfit change run
//   speed and fatigue, Fast/Slow Learner change ALL XP gain, Brave/
//   Cowardly change the panic system, Handy/Clumsy change timed-action
//   speed, Outdoorsman gives fishing/farming skill and bite chance,
//   Hemophobic spikes panic when blood is involved (getting wounded or
//   treating a wound).
// - Panic (Zomboid): zombies chasing you up close raise panic; panic
//   weakens melee damage. It decays when you are safe. Brave halves
//   both the rise and the damage penalty; Cowardly raises both.
// - Sneaking (Zomboid: hold/toggle to sneak, slower but harder to
//   spot): while sneaking, zombie sight/hearing ranges shrink, and
//   moving while sneaking earns Sneaking XP. Lightfooted (Zomboid:
//   quieter footsteps) shrinks the hearing ranges further and levels
//   up by walking near zombies.
// - Skill effects are Zomboid-plausible and deliberately modest
//   (+5% damage per Strength level, +1 kg carry per level, +2% run
//   speed per Sprinting level, -5% craft time per Carpentry level,
//   +8% healing speed per First Aid level, +7% crop growth per
//   Farming level, +3% catch chance per Fishing level...).

export type SkillId =
  | 'strength'
  | 'fitness'
  | 'sprinting'
  | 'sneaking'
  | 'carpentry'
  | 'cooking'
  | 'firstAid'
  | 'farming'
  | 'fishing'
  | 'lightfooted'
  | 'mechanics'
  | 'aiming'
  | 'reloading'
  | 'electrical' // GĐ14
  | 'metalworking' // GĐ14
  | 'tailoring' // GĐ14
  | 'trapping'; // GĐ15

export const SKILL_NAME: Record<SkillId, string> = {
  strength: 'Sức mạnh',
  fitness: 'Thể lực',
  sprinting: 'Chạy nhanh',
  sneaking: 'Lén lút',
  carpentry: 'Nghề mộc',
  cooking: 'Nấu ăn',
  firstAid: 'Sơ cứu',
  farming: 'Nông nghiệp',
  fishing: 'Câu cá',
  lightfooted: 'Bước nhẹ',
  mechanics: 'Cơ khí',
  aiming: 'Ngắm bắn',
  reloading: 'Nạp đạn',
  electrical: 'Điện',
  metalworking: 'Kim khí', // GĐ14
  tailoring: 'May vá',
  trapping: 'Bẫy thú', // GĐ15
};

export interface SkillProgress {
  level: number;
  /** XP toward the next level (0 at a fresh level) */
  xp: number;
}

export type SkillsState = Record<SkillId, SkillProgress>;

export function skillLevel(s: SkillsState, id: SkillId): number {
  return s[id]?.level ?? 0;
}

// --- GĐ9: mechanics -----------------------------------------------------------
// (Zomboid: hotwiring needs Electrical 1 + Mechanics 2 — this game
// lets either skill open the car (GĐ14 adds the Electrical path);
// the chance rises with the higher level. Repairs restore more and
// take less time as you level.)
// GĐ9: the Mechanics math lives in vehicles.ts (single source of truth);
// re-exported here so skill consumers have one import site.
export {
  canHotwire,
  hotwireChance,
  mechanicsTimeMult,
  engineRepairAmount,
  bodyRepairAmount,
} from './vehicles';

// --- GĐ14: electrical -----------------------------------------------------------
// (Zomboid: Electrical is the wiring skill — hotwire by either skill,
// build radios, repair generators. The math lives in electrical.ts;
// re-exported here so skill consumers have one import site.)
export {
  canHotwireEither,
  hotwireEffectiveLevel,
  electricalTimeMult,
  genRepairAmount,
} from './electrical';

// --- occupations ---------------------------------------------------------------
export interface Occupation {
  id: string;
  name: string;
  desc: string;
  /** starting skill levels (Zomboid: e.g. Carpenter starts Carpentry 3) */
  skills: Partial<Record<SkillId, number>>;
  /** starting items: [item id, count] (on top of the katana) */
  items: [string, number][];
}

export const OCCUPATIONS: Occupation[] = [
  {
    id: 'firefighter',
    name: 'Lính cứu hỏa',
    desc: 'Khỏe, bền bỉ. Bắt đầu với rìu cứu hỏa.',
    skills: { strength: 2, fitness: 1 },
    items: [['axe', 1]],
  },
  {
    id: 'police',
    name: 'Cảnh sát',
    desc: 'Nhanh nhẹn, quen đánh nhau và dùng súng. Bắt đầu với gậy.',
    // GĐ11: a police officer starts with Aiming 1 + Reloading 1
    // (Zomboid: Police Officer starts with Aiming 1, Reloading 1)
    skills: { strength: 1, fitness: 1, sprinting: 1, aiming: 1, reloading: 1 },
    items: [['bat', 1]],
  },
  {
    id: 'carpenter',
    name: 'Thợ mộc',
    desc: 'Đóng ván, xây nhà nhanh. Bắt đầu với búa + cưa.',
    skills: { carpentry: 3 },
    items: [
      ['hammer', 1],
      ['saw', 1],
    ],
  },
  {
    id: 'chef',
    name: 'Đầu bếp',
    desc: 'Nấu ăn ngon, đồ ăn no hơn. Bắt đầu với dao bếp + đồ hộp.',
    skills: { cooking: 3 },
    items: [
      ['knife', 1],
      ['canned_food', 2],
    ],
  },
  {
    id: 'nurse',
    name: 'Y tá',
    desc: 'Băng bó, chữa thương giỏi. Bắt đầu với băng + bông cồn.',
    skills: { firstAid: 3 },
    items: [
      ['bandage', 3],
      ['alcohol', 1],
    ],
  },
  {
    id: 'farmer',
    name: 'Nông dân',
    desc: 'Trồng trọt, thu hoạch nhiều. Bắt đầu với cuốc + hạt giống.',
    skills: { farming: 3 },
    items: [
      ['hoe', 1],
      ['seeds_cabbage', 1],
      ['seeds_carrot', 1],
    ],
  },
  {
    id: 'fisherman',
    name: 'Ngư dân',
    desc: 'Câu cá giỏi. Bắt đầu với cần câu + giun.',
    skills: { fishing: 3 },
    items: [
      ['fishing_rod', 1],
      ['worm', 2],
    ],
  },
  {
    id: 'mechanic',
    name: 'Thợ sửa xe',
    desc: 'Sửa xe, câu dây giỏi. Bắt đầu với phụ tùng + tua vít.',
    // GĐ15: Zomboid Mechanic starts Mechanics 3 + Electrical 1
    // (the old kit had Mechanics 3 only — the Electrical 1 was missing)
    skills: { mechanics: 3, electrical: 1 },
    items: [
      ['car_parts', 2],
      ['screwdriver', 1],
    ],
  },
  {
    id: 'electrician',
    name: 'Thợ điện',
    desc: 'Đấu dây điện, sửa máy phát giỏi. Bắt đầu với dây điện + bóng đèn.',
    // GĐ15: Zomboid Electrician starts Electrical 3
    skills: { electrical: 3 },
    items: [
      ['wire', 2],
      ['bulb', 1],
    ],
  },
  {
    id: 'metalworker',
    name: 'Thợ hàn',
    desc: 'Hàn thép, rèn vũ khí kim loại. Bắt đầu với mỏ hàn + tấm kim loại.',
    // GĐ15: Zomboid Metalworker starts Metalworking 3
    skills: { metalworking: 3 },
    items: [
      ['welding_torch', 1],
      ['metal_sheet', 1],
    ],
  },
  {
    id: 'tailor',
    name: 'Thợ may',
    desc: 'Vá đồ, lót ấm, may túi vải. Bắt đầu với kim + chỉ.',
    // GĐ15: Zomboid Tailor starts Tailoring 3
    skills: { tailoring: 3 },
    items: [
      ['needle', 1],
      ['thread', 2],
    ],
  },
];

// --- traits ----------------------------------------------------------------------
export interface Trait {
  id: string;
  name: string;
  desc: string;
  /** point cost: NEGATIVE = a good trait (it costs points), POSITIVE =
   * a bad trait (it gives points). The total must be >= 0 to start. */
  cost: number;
  kind: 'good' | 'bad';
}

export const TRAITS: Trait[] = [
  // good (Zomboid costs)
  { id: 'strong', name: 'Khỏe mạnh', desc: '+4 kg sức mang, +10% sát thương cận chiến', cost: -6, kind: 'good' },
  { id: 'athletic', name: 'Thể thao', desc: 'Chạy nhanh 5%, mệt chậm 20%, hồi mệt nhanh 20%', cost: -10, kind: 'good' },
  { id: 'fastLearner', name: 'Học nhanh', desc: '+30% kinh nghiệm mọi kỹ năng', cost: -6, kind: 'good' },
  { id: 'brave', name: 'Dũng cảm', desc: 'Hoảng sợ chậm hơn, sát thương ít giảm khi hoảng', cost: -4, kind: 'good' },
  { id: 'handy', name: 'Khéo tay', desc: 'Chế tạo / đóng ván nhanh hơn 15%, +1 Nghề mộc', cost: -4, kind: 'good' },
  { id: 'outdoorsman', name: 'Dân dã', desc: '+1 Câu cá/Nông nghiệp, cắn câu +10%, ít bị lạnh', cost: -2, kind: 'good' },
  // GĐ15 good (Zomboid costs; Thick Skinned is -8 in Zomboid, clamped
  // to the -6 ceiling the other good traits use here)
  { id: 'keenEyesight', name: 'Mắt tinh', desc: 'Tìm đồ khi hái lượm tốt hơn 10%', cost: -2, kind: 'good' },
  { id: 'keenHearing', name: 'Tai thính', desc: 'Nghe tiếng zombie rên xa hơn (35m)', cost: -6, kind: 'good' },
  { id: 'thickSkinned', name: 'Da dày', desc: 'Vết thương nhẹ hơn khi bị cắn/cào', cost: -6, kind: 'good' },
  { id: 'fastHealer', name: 'Hồi phục nhanh', desc: 'Vết thương lành nhanh hơn 30%', cost: -6, kind: 'good' },
  { id: 'graceful', name: 'Nhẹ nhàng', desc: 'Di chuyển êm hơn, zombie khó nghe thấy', cost: -4, kind: 'good' },
  // bad (Zomboid values)
  { id: 'weak', name: 'Yếu ớt', desc: '-4 kg sức mang, -10% sát thương cận chiến', cost: 6, kind: 'bad' },
  { id: 'unfit', name: 'Thể lực kém', desc: 'Chạy chậm hơn 5%, mệt nhanh hơn 25%', cost: 6, kind: 'bad' },
  { id: 'slowLearner', name: 'Học chậm', desc: '-30% kinh nghiệm mọi kỹ năng', cost: 6, kind: 'bad' },
  { id: 'cowardly', name: 'Nhát gan', desc: 'Hoảng sợ nhanh hơn, sát thương giảm nhiều khi hoảng', cost: 4, kind: 'bad' },
  // GĐ60: Hemophobic is +5 in Zomboid B42 (B42.18 + B42.22 game
  // files — the GĐ7 value of +4 had no cited basis and is corrected
  // here). Đợt 15 (3D): cả hai nửa ĐÃ nối thật — tự chữa thương
  // +30 panic (hemoSelfTreatmentSpike trong main3d, gọi ở nhánh
  // băng bó/khử trùng của useInventoryItem + nút khử trùng [H]);
  // bị thương mới +15 panic (đếm vết thương trước/sau mỗi frame
  // trong animate). B42 cũng cấm chữa cho người khác — game này
  // không có hành động đó, và không có trait Desensitized để loại
  // trừ, nên không có gì thêm. (Chú thích cũ ở đây từng khẳng định
  // GĐ7 đã nối +30 qua blood.ts — sai: 3D chưa từng có panic hay
  // blood.ts cho tới đợt 15; đã sửa cho đúng sự thật.)
  { id: 'hemophobic', name: 'Sợ máu', desc: 'Hoảng sợ khi băng bó vết thương; căng thẳng khi dính máu (rửa sạch là hết)', cost: 5, kind: 'bad' },
  { id: 'clumsy', name: 'Vụng về', desc: 'Chế tạo / đóng ván chậm hơn 15%', cost: 4, kind: 'bad' },
  // GĐ15 bad (Thin Skinned is +8 in Zomboid, clamped to the +6 ceiling;
  // Deaf is +12 in Zomboid — a full +12 would buy any two good traits
  // on its own, so it is +6 here like the other big bad traits)
  { id: 'poorEyesight', name: 'Mắt kém', desc: 'Tìm đồ khi hái lượm kém hơn 10%', cost: 2, kind: 'bad' },
  { id: 'deaf', name: 'Tai điếc', desc: 'Không nghe được tiếng zombie rên', cost: 6, kind: 'bad' },
  { id: 'thinSkinned', name: 'Da mỏng', desc: 'Vết thương nặng hơn khi bị cắn/cào', cost: 6, kind: 'bad' },
  { id: 'sickly', name: 'Hay ốm', desc: 'Dễ bị lạnh, thân nhiệt tụt nhanh hơn', cost: 4, kind: 'bad' },
  // GĐ56: Smoker (Zomboid B42: +3 points, mutually exclusive with
  // Athletic — "Unhappiness rises when tobacco is not smoked. Stress
  // and unhappiness decrease after smoking tobacco."). There is no
  // smoking.ts in this repo and no 'smoker' trait in 3D (this trait
  // list is 2D-era); in 3D anyone smoking gets stress −5 / unhappy
  // −2 / boredom −2 via moodAfterCigarette in moodstats3d.ts.
  { id: 'smoker', name: 'Nghiện thuốc', desc: 'Hút thuốc giải stress; lâu không hút thì stress tăng dần. Bắt đầu với thuốc lá + bật lửa', cost: 3, kind: 'bad' },
  // GĐ59: weight traits — the B41 SELECTABLE form. B41: Underweight
  // +6 (start 70 kg, present 65–75), Overweight +6 (start 90 kg,
  // present 85–100), Obese +10 (start 105 kg, present 100+). B42
  // reworked these into DYNAMIC weight states (Low / High / Very
  // High Weight, cost 0 — pzfans B42.19: Low Weight start 70, High
  // Weight start 95 from Slow Metabolism, Very High Weight start
  // 105) with Fast/Slow Metabolism (−2) as the selectable picks —
  // but this game's trait system is point-based, so the B41
  // selectable form is kept and the points are the B41 values.
  // The starting weights below are NOT the literal B41 starts: this
  // game's weight bands (GĐ51) are under <60 kg / normal 60–100 /
  // over >100 kg, so B41's 70/90 kg would sit in the normal band and
  // the traits would be free points. The starts below are the
  // smallest band-correct values inside Zomboid's documented
  // presence ranges: Underweight 55 kg (Very Underweight is present
  // 50–65 kg), Overweight 105 kg and Obese 110 kg (Obese is present
  // 100+ kg; the brief's "~110 kg" example). Each trait therefore
  // starts in its penalised band and the band penalty lifts as
  // weight returns to normal through eating / dieting.
  // Obese keeps the true +10 (not clamped to the +6 ceiling GĐ15
  // used for Deaf/Thin Skinned): the weight-band penalty IS the
  // trait's whole effect here, and Obese starts 5 kg deeper in the
  // over band than Overweight — 5+ more days of dieting to reach
  // normal — so the extra 4 points are paid for in game.
  // Exclusivity: the three are one group (one body, one weight).
  // Obese does NOT exclude Athletic: the B42.18 exclusion table
  // checked against the game files (zap-hosting trait calculator)
  // lists Athletic as exclusive with Fit, Unfit, Out of Shape and
  // Smoker only; only the extreme Very Low Weight state (start 60,
  // not a trait here) blocks Athletic (pzfans B42.19).
  { id: 'underweight', name: 'Thiếu cân', desc: 'Bắt đầu ở 55 kg — Thiếu cân (Sức mạnh −1, Thể lực −1, hồi máu chậm) cho tới khi ăn lên đủ cân', cost: 6, kind: 'bad' },
  { id: 'overweight', name: 'Thừa cân', desc: 'Bắt đầu ở 105 kg — Thừa cân (Thể lực −1, chạy chậm 10%, mệt nhanh) cho tới khi ăn kiêng về đủ cân', cost: 6, kind: 'bad' },
  { id: 'obese', name: 'Béo phì', desc: 'Bắt đầu ở 110 kg — Thừa cân nặng (Thể lực −1, chạy chậm 10%, mệt nhanh) cho tới khi giảm cân', cost: 10, kind: 'bad' },
];
