// Chip thú đồng hành trên HUD kiểu Project Zomboid (UI đợt 9):
// mỗi thú đã thuần 1 chip nhỏ (icon + tên + số Đói/Khát thấp
// nhất), vàng khi đói < 30, đỏ nhấp nháy khi đói < 15 hoặc đang
// bệnh/bị thương nặng. Chó/mèo mỗi con 1 chip; gà gộp theo chuồng
// (tối đa 6 gà/chuồng — 1 chip/chuồng hiện số con + mức tệ nhất,
// vì 1 hàng chip không chứa nổi 12 con), gà thuần chưa có chuồng
// thì 1 chip/con. Bấm chip mở đúng modal thú đó (main3d nối click).
// CHỈ đổi hiển thị: không đổi logic đói/bỏ đi/chết của thú, không
// thêm field save, không bump v5.
// Module thuần: không THREE, không DOM — main3d chỉ đọc chip defs
// rồi vẽ + nối click; node check bundle trực tiếp được.

/** Đói/Khát dưới ngưỡng này thì chip vàng (cảnh báo). */
export const PETCHIP_WARN_BELOW = 30;
/** Đói/Khát dưới ngưỡng này thì chip đỏ nhấp nháy (nguy hiểm). */
export const PETCHIP_CRIT_BELOW = 15;
/** Tỉ lệ máu còn lại coi là bị thương nặng (chip đỏ dù no). */
export const PETCHIP_HURT_RATIO = 0.25;

export type PetChipLevel = 'ok' | 'warn' | 'crit';

/** Mức chip theo giá trị tệ nhất (Đói, hoặc min(Đói, Khát) với
 *  gà): < 15 → đỏ, < 30 → vàng, còn lại xanh. Bệnh hoặc thương
 *  nặng thì đỏ bất kể đói no. Ngưỡng đúng brief đợt 9. */
export function petChipLevel(value: number, sick = false, hurt = false): PetChipLevel {
  if (sick || hurt || value < PETCHIP_CRIT_BELOW) return 'crit';
  if (value < PETCHIP_WARN_BELOW) return 'warn';
  return 'ok';
}

/** Đầu vào tối thiểu để tính chip — main3d map từ DogState /
 *  CatState / ChickenState3D (không import module thú để giữ
 *  module này thuần, tránh kéo three/interact vào node check). */
export interface PetChipInput {
  kind: 'dog' | 'cat' | 'chicken';
  id: number;
  /** Tên thú (chó/mèo/gà đều có tên riêng từ lúc spawn). */
  name: string;
  /** Đói 0–100. */
  hunger: number;
  /** Khát 0–100; chó/mèo không có khát → 100. */
  thirst: number;
  /** Chỉ gà có bệnh (chuồng bẩn); chó/mèo luôn false. */
  sick: boolean;
  hp: number;
  hpMax: number;
  /** Gà trong chuồng; chó/mèo/gà lẻ = null. */
  coopId: number | null;
  tamed: boolean;
  alive: boolean;
}

export interface PetChipDef {
  /** Khóa ổn định: 'dog:3' | 'cat:5' | 'coop:2' | 'chicken:7'. */
  key: string;
  kind: 'dog' | 'cat' | 'coop' | 'chicken';
  /** Id thú (dog/cat/chicken) hoặc id chuồng (coop) để mở modal. */
  refId: number;
  icon: string;
  /** Nhãn ngắn trên chip: tên thú, hoặc 'Chuồng 2 · ×4'. */
  label: string;
  /** Số hiển thị: Đói (chó/mèo) / min(Đói, Khát) (gà). */
  value: number;
  level: PetChipLevel;
  /** Tooltip đầy đủ (hover). */
  title: string;
}

const KIND_RANK: Record<PetChipDef['kind'], number> = { dog: 0, cat: 1, chicken: 2, coop: 3 };

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Vẽ 1 chip: nút bấm (data-pet/data-ref để main3d nối click),
 *  icon + tên + số Đói/Khát, class theo mức (pet-ok/warn/crit). */
export function petChipHtml(d: PetChipDef): string {
  return `<button type="button" class="pet-chip pet-${d.level}" data-pet="${d.kind}" data-ref="${d.refId}" title="${esc(d.title)}">${d.icon} <span class="pet-chip-name">${esc(d.label)}</span> <b>${d.value}</b></button>`;
}

/** Gom thú đã thuần còn sống thành chip defs, thứ tự ổn định:
 *  chó → mèo → gà lẻ → chuồng (trong mỗi nhóm theo id tăng dần).
 *  Thú hoang / đã chết / đã bỏ đi không có chip. Chuồng không có
 *  gà thuần còn sống thì không có chip. */
export function buildPetChips(pets: PetChipInput[]): PetChipDef[] {
  const defs: PetChipDef[] = [];
  const hurtOf = (p: PetChipInput): boolean => p.hpMax > 0 && p.hp / p.hpMax <= PETCHIP_HURT_RATIO;
  for (const p of pets) {
    if (!p.tamed || !p.alive) continue;
    // Gà trong chuồng gộp ở dưới — 1 chip/chuồng.
    if (p.kind === 'chicken' && p.coopId !== null) continue;
    const value = p.kind === 'chicken' ? Math.min(p.hunger, p.thirst) : p.hunger;
    const level = petChipLevel(value, p.sick, hurtOf(p));
    const icon = p.kind === 'dog' ? '🐕' : p.kind === 'cat' ? '🐈' : '🐔';
    const title = p.kind === 'chicken'
      ? `${p.name} — Đói ${Math.round(p.hunger)} · Khát ${Math.round(p.thirst)}${p.sick ? ' · ĐANG BỆNH' : ''} — bấm để mở`
      : `${p.name} — Đói ${Math.round(p.hunger)}/100 · Máu ${p.hp}/${p.hpMax} — bấm để mở`;
    defs.push({ key: `${p.kind}:${p.id}`, kind: p.kind, refId: p.id, icon, label: p.name, value: Math.round(value), level, title });
  }
  // Gà theo chuồng: 1 chip/chuồng, số = min(Đói, Khát) tệ nhất,
  // mức = mức tệ nhất trong chuồng, đếm số gà bệnh vào tooltip.
  const byCoop = new Map<number, PetChipInput[]>();
  for (const p of pets) {
    if (p.kind !== 'chicken' || p.coopId === null || !p.tamed || !p.alive) continue;
    const list = byCoop.get(p.coopId) ?? [];
    list.push(p);
    byCoop.set(p.coopId, list);
  }
  for (const coopId of [...byCoop.keys()].sort((a, b) => a - b)) {
    const list = byCoop.get(coopId)!;
    const value = Math.min(...list.map((c) => Math.min(c.hunger, c.thirst)));
    const level = list.some((c) => petChipLevel(Math.min(c.hunger, c.thirst), c.sick, hurtOf(c)) === 'crit')
      ? 'crit'
      : list.some((c) => petChipLevel(Math.min(c.hunger, c.thirst), c.sick, hurtOf(c)) === 'warn')
        ? 'warn'
        : 'ok';
    const sickCount = list.filter((c) => c.sick).length;
    defs.push({
      key: `coop:${coopId}`,
      kind: 'coop',
      refId: coopId,
      icon: '🐔',
      label: `Chuồng ${coopId} · ×${list.length}`,
      value: Math.round(value),
      level,
      title: `Chuồng ${coopId} — ${list.length} gà · Đói/Khát thấp nhất ${Math.round(value)}${sickCount ? ` · ${sickCount} gà bệnh` : ''} — bấm để mở`,
    });
  }
  defs.sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.refId - b.refId);
  return defs;
}
