// V2 — 5 vung mo dan theo dem (map vo tan mo rong).
// Vi tri lang la NGAY NHIEN theo seed (delta_gen tim go cao nhat, khong phai
// co dinh W/2,H/3), nen rect vung KHONG duoc cung — dat luc setup run bang
// placeSectors() dua tren lang/nha/POI that cua the gioi vua sinh.
// Khoa vung = luoi flood zone (co che co san cua DeltaWorld): nuoc ngap sau
// toan bo rect, nguoi choi khong loi qua duoc (keepOutOfDeepWater), mo vung =
// go zone + waterDirty -> nuoc rut thay duoc bang mat.

export interface SectorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SectorId = 'benPhu' | 'rungDuoc' | 'baiCan' | 'mieuHoang' | 'hoDen';

export interface SectorDef {
  id: SectorId;
  name: string;
  /** Dem mo vung (nightNumber). */
  unlockNight: number;
  /** Kich co muc tieu (placer co the thu nho neu the gioi chat). */
  w: number;
  h: number;
  /** Dai la ban tuyet doi cua map ma rect vung phai nam trong (ti le 0-1
   * cua W/H). Dat theo dai, khong theo huong tu lang: lang o gan bien thi
   * huong do chĩa ra ngoai map, khong con cho dat vung. */
  band: { x0: number; y0: number; x1: number; y1: number };
  /** Banner luc mo vung. */
  blurb: string;
}

export const SECTOR_DEFS: SectorDef[] = [
  { id: 'benPhu', name: 'Bến Phụ', unlockNight: 5, w: 1600, h: 520, band: { x0: 0.02, y0: 0.78, x1: 0.98, y1: 0.99 }, blurb: '🌊 Nước rút ở Bến Phụ — bến ghe phía nam đã mở! Thương nhân đang chờ.' },
  { id: 'rungDuoc', name: 'Rừng Đước Hoang', unlockNight: 10, w: 760, h: 1100, band: { x0: 0.70, y0: 0.03, x1: 0.99, y1: 0.97 }, blurb: '🌊 Nước rút ở Rừng Đước Hoang — rừng đước phía đông đã mở!' },
  { id: 'baiCan', name: 'Bãi Cạn', unlockNight: 15, w: 760, h: 1100, band: { x0: 0.01, y0: 0.03, x1: 0.30, y1: 0.97 }, blurb: '🌊 Nước rút ở Bãi Cạn — bãi cạn phía tây đã mở!' },
  { id: 'mieuHoang', name: 'Miếu Hoang', unlockNight: 20, w: 1100, h: 380, band: { x0: 0.08, y0: 0.02, x1: 0.60, y1: 0.16 }, blurb: '🌊 Nước rút ở Miếu Hoang — miếu hoang phía bắc đã mở!' },
  { id: 'hoDen', name: 'Hồ Đen', unlockNight: 30, w: 1200, h: 380, band: { x0: 0.40, y0: 0.02, x1: 0.98, y1: 0.16 }, blurb: '🌊 Nước rút ở Hồ Đen — hồ đen phía đông-bắc đã mở! Coi chừng Mẹ Nước Đen…' },
];

export interface PlacedSector {
  def: SectorDef;
  rect: SectorRect;
}

/** Flood zone giong hinh dang zone cua cong (sluice): {x,y,r,amount,level}. */
export interface SectorFloodZone {
  x: number;
  y: number;
  r: number;
  amount: number;
  level: number;
}

/** Ban kinh 1 zone; luoi cach nhau <= 300 nen diem xa tam nhat trong rect
 * cach tam zone <= 212 < 0.545*420 = 229 -> boost day du moi noi (xem
 * floodBoost2: he so day khi k*2.2 >= 1, tuc dist <= 0.545*r). */
export const SECTOR_ZONE_R = 420;
export const SECTOR_ZONE_SPACING = 300;
/** Muc nuoc zone: cao hon moi cao do dat tren map (do toi da ~0.95) de do
 * sau trong vung = level - elev >= 0.35 > 0.12 (nguong chan cua
 * keepOutOfDeepWater) o moi diem, ke ca go lang/go doi. */
export const SECTOR_ZONE_LEVEL = 1.3;

/** Luoi flood zone phu kin rect (tam zone cach deu, luoi 300). */
export function sectorFloodZones(rect: SectorRect): SectorFloodZone[] {
  const nx = Math.max(1, Math.ceil(rect.w / SECTOR_ZONE_SPACING));
  const ny = Math.max(1, Math.ceil(rect.h / SECTOR_ZONE_SPACING));
  const out: SectorFloodZone[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      out.push({
        x: rect.x + ((i + 0.5) * rect.w) / nx,
        y: rect.y + ((j + 0.5) * rect.h) / ny,
        r: SECTOR_ZONE_R,
        amount: 1,
        level: SECTOR_ZONE_LEVEL,
      });
    }
  }
  return out;
}

/** V2-2: chon diem spawn trong rect — cho co nuoc sau (quai loi tu nuoc),
 * cach nguoi choi it nhat minDist. Tra null neu het luot thu. */
export function pickWetPointInRect(
  rect: SectorRect,
  isWet: (x: number, y: number) => boolean,
  px: number, py: number, minDist: number,
  rand: () => number = Math.random,
  tries = 12,
): { x: number; y: number } | null {
  for (let i = 0; i < tries; i++) {
    const x = rect.x + 40 + rand() * (rect.w - 80);
    const y = rect.y + 40 + rand() * (rect.h - 80);
    if (!isWet(x, y)) continue;
    if (Math.hypot(x - px, y - py) < minDist) continue;
    return { x, y };
  }
  return null;
}

/** V2-2: chon diem bat ky trong rect, cach nguoi choi it nhat minDist.
 * Dung lam fallback khi khong tim duoc diem uot (trieu thap): quai di bo
 * ra tu vung thay vi loi tu nuoc — huong moi la cai can giu. */
export function pickPointInRect(
  rect: SectorRect,
  px: number, py: number, minDist: number,
  rand: () => number = Math.random,
  tries = 12,
): { x: number; y: number } | null {
  for (let i = 0; i < tries; i++) {
    const x = rect.x + 40 + rand() * (rect.w - 80);
    const y = rect.y + 40 + rand() * (rect.h - 80);
    if (Math.hypot(x - px, y - py) < minDist) continue;
    return { x, y };
  }
  return null;
}

/** Vung chua diem (x,y) trong danh sach vung da dat (undefined neu khong co). */
export function sectorAt(sectors: PlacedSector[], x: number, y: number): PlacedSector | undefined {
  for (const s of sectors) {
    if (x >= s.rect.x && x < s.rect.x + s.rect.w && y >= s.rect.y && y < s.rect.y + s.rect.h) return s;
  }
  return undefined;
}

export interface SectorWorldInfo {
  worldW: number;
  worldH: number;
  village: { x: number; y: number; r: number };
  /** Diem co kho o trua nuoc rong khong (elevationAt >= ~0.15). */
  isDry: (x: number, y: number) => boolean;
  /** Rect co cham vung cam tuyet doi khong: go lang / nha / POI quan trong /
   * ben goc. NOTE/CACHE/LANTERN khong chan (loot cho trong vung khoa). */
  rectBlocked: (r: SectorRect) => boolean;
  /** (Audit 5 F#2) Diem co di bo toi duoc tu lang khong — vd
   * DeltaWorld.sameLand(lang, diem). Neu co, placer uu tien rect co diem
   * kho toi duoc; neu khong co thi van dat vung roi game bac cau sau. */
  isReachable?: (x: number, y: number) => boolean;
}

/** Cac dinh nghia vung chua duoc dat (de bao cho nguoi choi khi sinh map
 * that bai — Audit 5 F#1: khong im lang nua). */
export function missingSectorDefs(placed: PlacedSector[]): SectorDef[] {
  return SECTOR_DEFS.filter((d) => !placed.some((p) => p.def.id === d.id));
}

function rectsOverlap(a: SectorRect, b: SectorRect, margin: number): boolean {
  return a.x < b.x + b.w + margin && a.x + a.w + margin > b.x && a.y < b.y + b.h + margin && a.y + a.h + margin > b.y;
}

/** Cham diem: trong bien (>=60), khong cham vung da dat, khong bi cam,
 * ti le kho dat nguong. Khi requireReachable thi rect phai co it nhat 1
 * diem kho di bo toi duoc tu lang (Audit 5 F#2). Tra null neu loai. */
function scoreRect(rect: SectorRect, info: SectorWorldInfo, placed: PlacedSector[], dryMin: number, requireReachable: boolean): number | null {
  if (rect.x < 60 || rect.y < 60 || rect.x + rect.w > info.worldW - 60 || rect.y + rect.h > info.worldH - 60) return null;
  if (info.rectBlocked(rect)) return null;
  for (const p of placed) if (rectsOverlap(rect, p.rect, 80)) return null;
  let dry = 0;
  let n = 0;
  let reachableDry = 0;
  let minVillageGap = Infinity;
  for (let y = rect.y + 60; y < rect.y + rect.h; y += 120) {
    for (let x = rect.x + 60; x < rect.x + rect.w; x += 120) {
      n++;
      if (info.isDry(x, y)) {
        dry++;
        if (requireReachable && info.isReachable && info.isReachable(x, y)) reachableDry++;
      }
      const g = Math.hypot(x - info.village.x, y - info.village.y) - info.village.r;
      if (g < minVillageGap) minVillageGap = g;
    }
  }
  if (n === 0) return null;
  const dryFrac = dry / n;
  if (dryFrac < dryMin) return null;
  // F#2: khong nhan rect toan diem kho bi song sau ngan cach voi lang.
  if (requireReachable && info.isReachable && reachableDry === 0) return null;
  // Uu tien dat kho + xa go lang + nhieu diem kho toi duoc.
  let score = dryFrac + Math.min(1, Math.max(0, minVillageGap) / 800) * 0.5;
  if (info.isReachable && dry > 0) score += (reachableDry / dry) * 0.3;
  return score;
}

/** Quet 1 dai (band) voi cac kich co/nguong kho cho truoc. */
function scanBand(
  def: SectorDef, info: SectorWorldInfo, placed: PlacedSector[],
  bx0: number, by0: number, bx1: number, by1: number,
  scales: { s: number; dryMin: number }[], requireReachable: boolean,
): PlacedSector | null {
  for (const { s, dryMin } of scales) {
    const w = Math.round(def.w * s);
    const h = Math.round(def.h * s);
    let best: { rect: SectorRect; score: number } | null = null;
    for (let y = by0; y + h <= by1; y += 150) {
      for (let x = bx0; x + w <= bx1; x += 150) {
        const rect: SectorRect = { x: Math.round(x), y: Math.round(y), w, h };
        const score = scoreRect(rect, info, placed, dryMin, requireReachable);
        if (score !== null && (best === null || score > best.score)) best = { rect, score };
      }
    }
    if (best) return { def, rect: best.rect };
  }
  return null;
}

/** Dat 1 vung: truot rect trong dai la ban cua no, thu kich co
 * 1.0 -> 0.8 -> 0.6 -> 0.5, nguong kho giam dan nhung KHONG bao gio
 * xuong 0 (Audit 5 F#3: dryMin >= 0,25 — rect toan nuoc mo ra trong rong).
 * Thu tu cac luot (Audit 5 F#1/F#2):
 *  1. dai goc, can diem kho toi duoc tu lang;
 *  2. dai mo rong ±10% (lang nam trong band chan het thi rect tran ra ngoai
 *     band thay vi tra null), van can toi duoc;
 *  3. dai goc, bo dieu kien toi duoc (vung van phai ton tai — game bac cau
 *     toi no sau o DeltaWorld.ensureWalkableToRect);
 *  4. dai mo rong, bo dieu kien toi duoc.
 * Chi tra null khi ca 4 luot deu khong dat duoc — luc do game phai log
 * canh bao + bao nguoi choi (khong im lang). */
function placeOne(def: SectorDef, info: SectorWorldInfo, placed: PlacedSector[]): PlacedSector | null {
  const bx0 = def.band.x0 * info.worldW;
  const by0 = def.band.y0 * info.worldH;
  const bx1 = def.band.x1 * info.worldW;
  const by1 = def.band.y1 * info.worldH;
  // Dai mo rong ±10% kich thuoc map, kep trong bien 60u.
  const ex0 = Math.max(60, bx0 - 0.1 * info.worldW);
  const ey0 = Math.max(60, by0 - 0.1 * info.worldH);
  const ex1 = Math.min(info.worldW - 60, bx1 + 0.1 * info.worldW);
  const ey1 = Math.min(info.worldH - 60, by1 + 0.1 * info.worldH);
  const scales: { s: number; dryMin: number }[] = [
    { s: 1, dryMin: 0.45 },
    { s: 0.8, dryMin: 0.35 },
    { s: 0.6, dryMin: 0.3 },
    { s: 0.5, dryMin: 0.25 },
  ];
  return scanBand(def, info, placed, bx0, by0, bx1, by1, scales, true)
    ?? scanBand(def, info, placed, ex0, ey0, ex1, ey1, scales, true)
    ?? scanBand(def, info, placed, bx0, by0, bx1, by1, scales, false)
    ?? scanBand(def, info, placed, ex0, ey0, ex1, ey1, scales, false);
}

/** Dat ca 5 vung. Thu nhieu thu tu dat (dai hep truoc / dai rong truoc /
 * thu tu mo / nguoc lai) vi tham lam 1 thu tu co the cuop cho nhau: vi du
 * vung bac lay goc dong-bac cua dai bac thi Rung Duoc het cho dung khi lang
 * o phia dong. Lay ket qua dat duoc nhieu vung nhat, hoa thi tong dien tich
 * lon nhat (uu tien kich co day du). Audit 5 F#1: neu van thieu vung thi
 * log canh bao — game goi missingSectorDefs() de bao nguoi choi. */
export function placeSectors(info: SectorWorldInfo): PlacedSector[] {
  const bandArea = (d: SectorDef) => (d.band.x1 - d.band.x0) * (d.band.y1 - d.band.y0);
  const orders: SectorDef[][] = [
    [...SECTOR_DEFS].sort((a, b) => bandArea(a) - bandArea(b)),
    [...SECTOR_DEFS].sort((a, b) => bandArea(b) - bandArea(a)),
    [...SECTOR_DEFS],
    [...SECTOR_DEFS].reverse(),
  ];
  const fullArea = SECTOR_DEFS.reduce((s, d) => s + d.w * d.h, 0);
  let best: PlacedSector[] = [];
  let bestArea = -1;
  for (const order of orders) {
    const placed: PlacedSector[] = [];
    for (const def of order) {
      const p = placeOne(def, info, placed);
      if (p) placed.push(p);
    }
    const area = placed.reduce((s, p) => s + p.rect.w * p.rect.h, 0);
    if (placed.length > best.length || (placed.length === best.length && area > bestArea)) {
      best = placed;
      bestArea = area;
    }
    if (best.length === 5 && bestArea === fullArea) break;
  }
  if (best.length < SECTOR_DEFS.length) {
    console.warn(`[sectors] chi dat duoc ${best.length}/5 vung, thieu: ${missingSectorDefs(best).map((d) => d.id).join(', ')}`);
  }
  return best;
}
