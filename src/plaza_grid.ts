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
    return { radius: 150, text: ok ? 'Gần bếp: băng bó +10 máu tối đa' : null };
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

/** Dau vao tinh bonus binh minh (game.ts gom vi tri hieu dung: o da dat, sap doi voi Buon ban). */
export interface PlacementBonusFolk {
  id: number;
  role: VillagerRole;
  x: number;
  y: number;
}
export interface PlacementBonusInput {
  folk: PlacementBonusFolk[];
  /** Vi tri Ba Tu (neu da dat vao o). */
  healer: { x: number; y: number } | null;
  /** Vi tri Chu Sau (neu da dat vao o). */
  lampwright: { x: number; y: number } | null;
}
export interface PlacementBonusResult {
  guardIds: number[];
  farmerIds: number[];
  repairIds: number[];
  vendorIds: number[];
  /** +1 RAU moi nong dan trong vung. */
  extraRau: number;
  /** +$5 moi buon ban trong vung. */
  extraCash: number;
  /** >=2 dan thuong quanh bep (<=100 world). */
  deedBonus: boolean;
  healerBonus: boolean;
  lampBonus: boolean;
  /** Cac dong tom tat hien chu noi sang. */
  lines: string[];
}

/** NPC/POI P4: clamp 1 diem ve rect (dung cho neo ben — dau xa cau cach san ~600). */
export function clampToRect(x: number, y: number, r: { x0: number; y0: number; x1: number; y1: number }): { x: number; y: number } {
  return { x: Math.min(r.x1, Math.max(r.x0, x)), y: Math.min(r.y1, Math.max(r.y0, y)) };
}

/**
 * Bonus vi tri ca lang luc binh minh (plan muc 3) — thuan, game.ts chi ap dung
 * ket qua (cong RAU/$/viec tot, snapshot toc ban/sua/den/bang bo).
 * Moi dan tinh theo vi tri hieu dung cua minh; DAN_THUONG chi tinh khi >=2
 * nguoi quanh bep. Khong co tran tong (moi thuc the +rieng) — so toi da van
 * nho so voi kinh te dem (M6) nen khong pha balance.
 */
export function computePlacementBonuses(input: PlacementBonusInput, a: BonusAnchors): PlacementBonusResult {
  const r: PlacementBonusResult = {
    guardIds: [], farmerIds: [], repairIds: [], vendorIds: [],
    extraRau: 0, extraCash: 0, deedBonus: false, healerBonus: false, lampBonus: false, lines: [],
  };
  let nearFire = 0;
  for (const f of input.folk) {
    const b = placeBonusFor('folk', f.role, f.x, f.y, a);
    if (!b.text) continue;
    if (f.role === 'CANH_GAC') r.guardIds.push(f.id);
    else if (f.role === 'NONG_DAN') { r.farmerIds.push(f.id); r.extraRau += 1; }
    else if (f.role === 'THO') r.repairIds.push(f.id);
    else if (f.role === 'BUON_BAN') { r.vendorIds.push(f.id); r.extraCash += 5; }
    else if (f.role === 'DAN_THUONG') nearFire += 1;
  }
  if (nearFire >= 2) r.deedBonus = true;
  if (input.healer && placeBonusFor('poi', 'HEALER', input.healer.x, input.healer.y, a).text) r.healerBonus = true;
  if (input.lampwright && placeBonusFor('poi', 'LAMPWRIGHT', input.lampwright.x, input.lampwright.y, a).text) r.lampBonus = true;
  if (r.guardIds.length) r.lines.push(`Gần tháp: ${r.guardIds.length} dân gác bắn nhanh +10%`);
  if (r.extraRau) r.lines.push(`Gần ruộng: +${r.extraRau} rau`);
  if (r.repairIds.length) r.lines.push(`Gần kho: ${r.repairIds.length} thợ sửa nhanh +1 HP/s`);
  if (r.extraCash) r.lines.push(`Gần bến: +$${r.extraCash}`);
  if (r.deedBonus) r.lines.push('Quây bếp: +1 việc tốt');
  if (r.healerBonus) r.lines.push('Gần bếp: băng bó +10 máu tối đa');
  if (r.lampBonus) r.lines.push('Gần bếp: đèn sáng +10%');
  return r;
}
