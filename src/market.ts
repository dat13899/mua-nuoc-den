// Chợ nổi: at first light the trading boats gather on the deep water near the village, the way they
// do at Cái Răng (busiest 4-6 AM). Each ghe bầu advertises what it sells by hanging a sample from a
// tall pole, the cây bẹo. Buy one of each before the market breaks up mid-morning.

import { drawMarketBoatSprite } from './boat_sprites';

export type MarketKind = 'FOOD' | 'TRE' | 'DAU' | 'SAT' | 'CHARM' | 'GEAR' | 'DAN' | 'HIEM' | 'CAU_DOI' | 'PHAO' | 'GO' | 'DA' | 'CA_GIONG' | 'THUONG_NHAN';

/** Thuong nhan lang thang (idea-merchant): ghe rieng, khong phai ghe cho
 *  thuong — 1 ghe duy nhat, mo menu mua hang hiem (game.ts openMerchantMenu),
 *  khong ban le 1 mon nhu cac ghe khac (MARKET_GOODS chi la nhan hien). */
export const MERCHANT_NIGHT_EVERY = 3;
/** IDEA-BRIDGE — cau go ra ben xong thi ghe thuong nhan di lai de hon:
 *  ghe 2 dem 1 lan thay vi 3 dem 1 lan. */
export const MERCHANT_NIGHT_EVERY_BRIDGE = 2;
/** Dem thuong nhan ghe ben: dem 3, 6, 9... (nightNumber la so dem, dem 1 = 1).
 *  Cau xong (bridgeDone): dem 2, 4, 6... */
export function isMerchantNight(nightNumber: number, bridgeDone = false): boolean {
  if (bridgeDone) return nightNumber >= MERCHANT_NIGHT_EVERY_BRIDGE && nightNumber % MERCHANT_NIGHT_EVERY_BRIDGE === 0;
  return nightNumber >= MERCHANT_NIGHT_EVERY && nightNumber % MERCHANT_NIGHT_EVERY === 0;
}

export interface MarketBoat {
  x: number;
  y: number;
  kind: MarketKind;
  sold: boolean;
  seed: number;
}

export const MARKET_GOODS: Record<MarketKind, { name: string; price: number }> = {
  FOOD: { name: 'Bí, dưa, khóm', price: 8 },
  TRE: { name: 'Bó tre', price: 12 },
  DAU: { name: 'Can dầu lửa', price: 15 },
  SAT: { name: 'Sắt vụn', price: 15 },
  CHARM: { name: 'Bùa hộ mạng', price: 50 },
  GEAR: { name: 'Đồ chế cho súng', price: 70 },
  DAN: { name: 'Đạn đặc biệt', price: 40 },
  HIEM: { name: 'Bó đồ hiếm', price: 60 },
  CAU_DOI: { name: 'Câu đối Tết', price: 15 },
  PHAO: { name: 'Pháo Tết', price: 12 },
  GO: { name: 'Bó gỗ', price: 10 },
  DA: { name: 'Đá tảng', price: 12 },
  // FARM P4 — ghe ca giong: gia hien la gia lua ro re nhat ($40); gia that
  // theo loai (ro $40 / tra $50 / tre $60 / loc $75) hien trong menu chon
  // loai luc mua (game.ts, ghe khong danh dau sold de mua duoc nhieu lua).
  CA_GIONG: { name: 'Cá giống (5 con/lứa)', price: 40 },
  // IDEA-MERCHANT — ghe thuong nhan: khong ban le 1 mon; bam E mo menu
  // hang hiem (gia trong menu), price 0 chi de prompt khong vo.
  THUONG_NHAN: { name: 'Hàng thương hồ', price: 0 },
};

const snap = (v: number) => Math.round(v / 2) * 2;

/** Anchor a row of boats on deep water as close to the village as the river allows */
export function gatherMarket(
  village: { x: number; y: number },
  deepAt: (x: number, y: number) => boolean,
  W: number,
  H: number,
  rare = false
): MarketBoat[] {
  const kinds: MarketKind[] = ['FOOD', 'TRE', 'DAU', 'SAT', 'CHARM', 'GEAR', 'CAU_DOI', 'PHAO', 'GO', 'DA', 'CA_GIONG'];
  // Chợ phiên buổi sáng: thêm 2 ghe hàng hiếm, chỉ bán trong buổi chợ đó, hết buổi là hết
  if (rare) kinds.push('DAN', 'HIEM');
  const SPACING = 140; // mapscale step 3: ghe bau dai 128, dau cach 140 (khe 12)
  const span = (kinds.length - 1) * SPACING;
  // Thu hang ngang truoc; song uon khong co doan thang du dai thi neo doc
  // (ghe noi nhau doc bo song, van cach nhau 140, khong chong lan).
  for (const vertical of [false, true]) {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let i = 0; i < 4000; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 120 + Math.random() * 1000;
      const x = village.x + Math.cos(a) * r;
      const y = village.y + Math.sin(a) * r * 0.8;
      // Stay inside the playable river, clear of the border fences
      if (vertical) {
        if (x < 200 || x + 64 > W - 200 || y < 300 || y + span + 64 > H - 180) continue;
      } else if (x < 200 || x + span + 64 > W - 200 || y < 300 || y > H - 180) continue;
      let ok = true;
      for (let k = 0; k < kinds.length && ok; k++) {
        const bx = vertical ? x : x + k * SPACING;
        const by = vertical ? y + k * SPACING : y;
        if (!deepAt(bx, by) || !deepAt(bx + 64, by)) ok = false;
      }
      if (!ok) continue;
      const cx = vertical ? x : x + span / 2;
      const cy = vertical ? y + span / 2 : y;
      const d = Math.hypot(cx - village.x, cy - village.y);
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    }
    if (best) {
      return kinds.map((kind, k) => ({
        x: snap(vertical ? best!.x + (k % 2) * 14 : best!.x + k * SPACING),
        y: snap(vertical ? best!.y + k * SPACING : best!.y + (k % 2) * 14),
        kind, sold: false, seed: Math.random() * 100,
      }));
    }
  }
  return [];
}

/** IDEA-MERCHANT — neo 1 ghe thuong nhan rieng gan ben (khong chen vao
 *  hang ghe cho): tim nuoc sau gan anchor, cach cac ghe cho san co >= 120,
 *  trong pham vi song choi duoc. Tra null neu khong tim duoc cho (khi do
 *  thuong nhan khong ghe dem do, khong bao loi). */
export function gatherMerchantBoat(
  anchor: { x: number; y: number },
  deepAt: (x: number, y: number) => boolean,
  W: number,
  H: number,
  avoid: readonly MarketBoat[],
): MarketBoat | null {
  for (let k = 0; k < 800; k++) {
    const a = Math.random() * Math.PI * 2;
    const r = 60 + Math.random() * 340;
    const x = snap(anchor.x + Math.cos(a) * r);
    const y = snap(anchor.y + Math.sin(a) * r * 0.8);
    if (x < 200 || x + 64 > W - 200 || y < 300 || y > H - 180) continue;
    if (!deepAt(x, y) || !deepAt(x + 64, y)) continue;
    if (avoid.some((b) => Math.hypot(b.x - x, b.y - y) < 120)) continue;
    return { x, y, kind: 'THUONG_NHAN', sold: false, seed: Math.random() * 100 };
  }
  return null;
}

/** A ghe bầu: broad hull, an arched mui (cabin roof), a potted plant, and the cây bẹo with its sample */
export function renderMarketBoat(ctx: CanvasRenderingContext2D, b: MarketBoat, time: number, near: boolean) {
  const bob = Math.round(Math.sin(time * 1.6 + b.seed) * 1) * 2;
  const y = b.y + bob;
  ctx.fillStyle = 'rgba(10, 16, 18, 0.35)';
  ctx.fillRect(b.x - 56, y + 8, 112, 6); // mapscale step 3: bong theo ghe bau 128
  const sway = Math.round(Math.sin(time * 1.2 + b.seed) * 1);
  drawMarketBoatSprite(ctx, b.x, y, b.kind, b.sold, sway);
  if (near && !b.sold) {
    // a glint on the sample when you are close enough to buy
    const k = Math.floor(time * 4) % 2 ? 2 : 0;
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(b.x + 32 + sway * 2, y - 100 - k, 4, 4); // mapscale step 3: tia sang tren mau cay beo cao hon
  }
}

/** Phan chieu ghe cho lat doc tren mat nuoc: chi than ghe voi cay beo, khong bong, khong anh sang mau hang. */
export function renderMarketBoatReflection(ctx: CanvasRenderingContext2D, b: MarketBoat, time: number) {
  const bob = Math.round(Math.sin(time * 1.6 + b.seed) * 1) * 2;
  const y = b.y + bob;
  const sway = Math.round(Math.sin(time * 1.2 + b.seed) * 1);
  ctx.save();
  ctx.translate(0, y * 2 + 4);
  ctx.scale(1, -1);
  drawMarketBoatSprite(ctx, b.x, y, b.kind, b.sold, sway);
  ctx.restore();
}
