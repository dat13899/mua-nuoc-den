// GĐ30 — Sự kiện Phố phường Hà Nội 1993 (Meta Events) & Cột mốc Sinh tồn (Milestones).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

export type MetaEventId =
  | 'loa_phuong'
  | 'distant_gunfire'
  | 'distant_scream'
  | 'siren_fade'
  | 'thunder_crack'
  | 'military_convoy';

export interface MetaEvent {
  id: MetaEventId;
  headline: string;
  noiseM: number;
  offsetX: number;
  offsetY: number;
}

const META_TEMPLATES: { id: MetaEventId; headline: string; noiseM: number }[] = [
  {
    id: 'loa_phuong',
    headline: 'Loa phường Đống Đa rè rè phát bản tin khẩn cấp 1993 — zombie đang dồn về phía cột loa!',
    noiseM: 75,
  },
  {
    id: 'distant_gunfire',
    headline: 'Tiếng súng vang lên từ phía Đường Láng rồi im bặt — bầy xác sống gần đó đang đổi hướng.',
    noiseM: 90,
  },
  {
    id: 'distant_scream',
    headline: 'Tiếng kêu cứu vọng ra từ trong ngõ Hào Nam...',
    noiseM: 60,
  },
  {
    id: 'siren_fade',
    headline: 'Tiếng còi xe cấp cứu rú ngắn phía Tây Sơn rồi lịm dần.',
    noiseM: 80,
  },
  {
    id: 'thunder_crack',
    headline: 'Một tiếng nổ lớn phía Đê La Thành làm rung chuyển cửa kính!',
    noiseM: 95,
  },
  {
    id: 'military_convoy',
    headline: 'Tiếng động cơ xe tải quân sự rền vang ngoài đường lớn rồi xa dần...',
    noiseM: 85,
  },
];

/** Deterministic meta event roll for a given runSeed, day & hour slot. */
export function rollMetaEvent(seed: number, day: number, hourSlot: number): MetaEvent {
  let h = ((seed ^ (day * 2654435761) ^ (hourSlot * 2246822519)) >>> 0);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  const tpl = META_TEMPLATES[h % META_TEMPLATES.length];
  const ang = ((h >>> 8) % 360) * (Math.PI / 180);
  const dist = 42 + ((h >>> 16) % 45);
  return {
    id: tpl.id,
    headline: tpl.headline,
    noiseM: tpl.noiseM,
    offsetX: Math.round(Math.cos(ang) * dist),
    offsetY: Math.round(Math.sin(ang) * dist),
  };
}

export interface MilestoneDef {
  id: string;
  title: string;
}

export const SURVIVAL_MILESTONES: MilestoneDef[] = [
  { id: 'first_kill', title: 'Hạ gục xác sống đầu tiên' },
  { id: 'survive_day2', title: 'Sống sót qua đêm đầu tiên (Ngày 2)' },
  { id: 'ride_bike', title: 'Lái xe 2 bánh Hà Nội 1993' },
  { id: 'read_map', title: 'Khám phá 1 Nhà trú ẩn trên Bản đồ' },
  { id: 'barricade_home', title: 'Đóng ván cố thủ nhà cửa' },
  { id: 'survive_heli', title: 'Sống sót qua đợt trực thăng (Ngày 10)' },
  { id: 'generator_on', title: 'Vận hành máy phát điện tự chủ' },
  { id: 'slayer_50', title: 'Hạ gục 50 xác sống' },
];

export interface MilestoneSnapshot {
  kills: number;
  day: number;
  rodeBike: boolean;
  revealedSafehouse: boolean;
  barricadedCount: number;
  runningGenerator: boolean;
}

/** Returns all milestone IDs satisfied by the current run snapshot. */
export function evaluateMilestones(snap: MilestoneSnapshot): string[] {
  const done: string[] = [];
  if (snap.kills >= 1) done.push('first_kill');
  if (snap.day >= 2) done.push('survive_day2');
  if (snap.rodeBike) done.push('ride_bike');
  if (snap.revealedSafehouse) done.push('read_map');
  if (snap.barricadedCount >= 1) done.push('barricade_home');
  if (snap.day >= 10) done.push('survive_heli');
  if (snap.runningGenerator) done.push('generator_on');
  if (snap.kills >= 50) done.push('slayer_50');
  return done;
}
