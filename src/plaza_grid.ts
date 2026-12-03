// Grid dat NPC/POI tren san lang (mo dan) — logic thuan, khong cham DOM/canvas/
// game de check Node import duoc (nhu folk_roles.ts). Game (game.ts) chi noi
// runtime (vi tri thap/vuon/bep...) vao cac ham nay.
// San: 47 o (P0 do 20 seed: san 920x620, o 96, khong can vong ngoai).
import type { PoiPlotKind, VillagerRole } from './types';

/** 1 o grid: tam o + chi so (chi so = i cua plazaCell(i), on dinh trong run) */
export interface PlazaCell {
  index: number;
  x: number;
  y: number;
}

/** Liet ke het o dung duoc tren san (dung ham plazaCell cua DeltaWorld). */
export function enumeratePlazaCells(cellAt: (i: number) => { x: number; y: number } | null): PlazaCell[] {
  const out: PlazaCell[] = [];
  for (let i = 0; ; i++) {
    const c = cellAt(i);
    if (!c) break;
    out.push({ index: i, x: c.x, y: c.y });
    if (i > 500) break; // phong thu
  }
  return out;
}

/** O gan nhat voi (x, y) trong ban kinh maxDist (thuong CELL*0.75), -1 neu khong co. */
export function nearestCell(cells: PlazaCell[], x: number, y: number, maxDist: number): number {
  let best = -1;
  let bestD = maxDist;
  for (const c of cells) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) {
      bestD = d;
      best = c.index;
    }
  }
  return best;
}

/** O gan nhat voi (x, y) khong gioi han khoang cach (dung luc snap save). */
export function nearestCellAny(cells: PlazaCell[], x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (const c of cells) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) {
      bestD = d;
      best = c.index;
    }
  }
  return best;
}

export interface CellBlockers {
  /** Chi so o da co nguoi/POI (khong tinh thuc the dang cam tren tay). */
  occupied: Set<number>;
  /** Diem neo san (gieng, ban tho, den, lu...): khong dat trong vong anchorR. */
  anchors: { x: number; y: number }[];
  /** Ban kinh cam quanh neo (60 = vua du khong dung chong len do vat). */
  anchorR: number;
  /** true neu (x, y) nam tren duong di chinh/boardwalk. */
  onPath: (x: number, y: number) => boolean;
}

/** Vi sao khong dat duoc vao o cell, null neu dat duoc. */
export function cellProblem(cell: PlazaCell, blockers: CellBlockers): string | null {
  if (blockers.occupied.has(cell.index)) return 'Ô này đã có người';
  for (const a of blockers.anchors) {
    if (Math.hypot(a.x - cell.x, a.y - cell.y) < blockers.anchorR) return 'Gần đồ trong sân quá';
  }
  if (blockers.onPath(cell.x, cell.y)) return 'Ô này nằm trên đường đi';
  return null;
}

/** Diem neo can de tinh bonus vi tri (game.ts gom tu runtime). */
export interface BonusAnchors {
  /** Vi tri cac thap canh dang dung. */
  towers: { x: number; y: number }[];
  /** Vi tri vuon lang. */
  gardens: { x: number; y: number }[];
  /** Vi tri ruong (hinh chu nhat). */
  paddies: { x: number; y: number; w: number; h: number }[];
  /** Vi tri kho + nha dan. */
  sheds: { x: number; y: number }[];
  /** Vi tri ben (dau cau boardwalk) + cho. */
  piers: { x: number; y: number }[];
  /** Vi tri bep lua chung. */
  fire: { x: number; y: number } | null;
  /** Diem cong lang (cho duong ra khoi san). */
  gates: { x: number; y: number }[];
}

const nearAny = (x: number, y: number, pts: { x: number; y: number }[], r: number): boolean =>
  pts.some((p) => Math.hypot(p.x - x, p.y - y) <= r);
const nearRect = (x: number, y: number, r: { x: number; y: number; w: number; h: number }, pad: number): boolean =>
  x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

/**
 * Bonus cua 1 o theo vai tro/POI dat o do (plan muc 3). Tra ve ban kinh vong
 * hien + cau mo ta (null neu o khong nam trong vung bonus nao).
 * Vai tro/POI khac nhau co vung khac nhau; DAN_THUONG can >=2 nguoi gan bep
 * moi duoc +1 viec tot — cau mo ta ghi ro dieu kien do.
 */
export function placeBonusFor(
  kind: 'folk' | 'poi',
  role: VillagerRole | PoiPlotKind,
  x: number,
  y: number,
  a: BonusAnchors,
): { radius: number; text: string | null } {
  if (kind === 'folk' && role === 'CANH_GAC') {
    const ok = nearAny(x, y, a.towers, 150) || nearAny(x, y, a.gates, 150);
    return { radius: 150, text: ok ? 'Gần tháp/cổng: bắn nhanh +10%' : null };
  }
  if (kind === 'folk' && role === 'NONG_DAN') {
    const ok = nearAny(x, y, a.gardens, 200) || a.paddies.some((p) => nearRect(x, y, p, 200));
    return { radius: 200, text: ok ? 'Gần ruộng/vườn: +1 rau/ngày' : null };
  }
  if (kind === 'folk' && role === 'THO') {
    const ok = nearAny(x, y, a.sheds, 150);
    return { radius: 150, text: ok ? 'Gần kho/nhà: sửa nhanh +1 HP/s' : null };
  }
  if (kind === 'folk' && role === 'BUON_BAN') {
    const ok = nearAny(x, y, a.piers, 200);
    return { radius: 200, text: ok ? 'Gần bến/chợ: +$5/ngày' : null };
  }
  if (kind === 'folk' && role === 'DAN_THUONG') {
    const ok = !!a.fire && Math.hypot(a.fire.x - x, a.fire.y - y) <= 100;
    return { radius: 100, text: ok ? 'Quây bếp (cần ≥2 dân thường gần bếp): +1 việc tốt/ngày' : null };
  }
  if (kind === 'poi' && role === 'HEALER') {
    const ok = !!a.fire && Math.hypot(a.fire.x - x, a.fire.y - y) <= 150;
    return { radius: 150, text: ok ? 'Gần bếp: băng bó +10 HP' : null };
  }
  if (kind === 'poi' && role === 'LAMPWRIGHT') {
    const ok = !!a.fire && Math.hypot(a.fire.x - x, a.fire.y - y) <= 150;
    return { radius: 150, text: ok ? 'Gần bếp: đèn sáng +10%' : null };
  }
  if (kind === 'poi' && role === 'STALL') {
    const ok = nearAny(x, y, a.piers, 200);
    return { radius: 200, text: ok ? 'Gần bến/chợ: +$5/ngày' : null };
  }
  return { radius: 0, text: null };
}
