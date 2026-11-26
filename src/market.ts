// Chợ nổi: at first light the trading boats gather on the deep water near the village, the way they
// do at Cái Răng (busiest 4-6 AM). Each ghe bầu advertises what it sells by hanging a sample from a
// tall pole, the cây bẹo. Buy one of each before the market breaks up mid-morning.

export type MarketKind = 'FOOD' | 'TRE' | 'DAU' | 'SAT' | 'CHARM' | 'GEAR';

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
};

const snap = (v: number) => Math.round(v / 2) * 2;

/** Anchor a row of boats on deep water as close to the village as the river allows */
export function gatherMarket(
  village: { x: number; y: number },
  deepAt: (x: number, y: number) => boolean,
  W: number,
  H: number
): MarketBoat[] {
  const kinds: MarketKind[] = ['FOOD', 'TRE', 'DAU', 'SAT', 'CHARM', 'GEAR'];
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let i = 0; i < 4000; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 120 + Math.random() * 1000;
    const x = village.x + Math.cos(a) * r;
    const y = village.y + Math.sin(a) * r * 0.8;
    // Stay inside the playable river, clear of the border fences
    if (x < 200 || x + 5 * 90 + 60 > W - 200 || y < 300 || y > H - 180) continue;
    let ok = true;
    for (let k = 0; k < 6 && ok; k++) if (!deepAt(x + k * 90, y) || !deepAt(x + k * 90 + 40, y)) ok = false;
    if (!ok) continue;
    const d = Math.hypot(x + 225 - village.x, y - village.y);
    if (d < bestD) {
      bestD = d;
      best = { x, y };
    }
  }
  if (!best) return [];
  return kinds.map((kind, k) => ({ x: snap(best!.x + k * 90), y: snap(best!.y + (k % 2) * 14), kind, sold: false, seed: Math.random() * 100 }));
}

/** A ghe bầu: broad hull, an arched mui (cabin roof), a potted plant, and the cây bẹo with its sample */
export function renderMarketBoat(ctx: CanvasRenderingContext2D, b: MarketBoat, time: number, near: boolean) {
  const bob = Math.round(Math.sin(time * 1.6 + b.seed) * 1) * 2;
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(b.x + x, b.y + y + bob, w, h);
  };
  r('rgba(10, 16, 18, 0.35)', -40, 8, 80, 6);
  // Hull: dark tarred wood, a lighter gunwale, painted eyes at the bow
  r('#140e08', -42, -8, 84, 14);
  r('#4a3018', -40, -8, 80, 10);
  r('#7a5230', -40, -8, 80, 2);
  r('#2a1a0c', -40, 0, 80, 2);
  r('#140e08', 36, -14, 10, 6);
  r('#c8c0a8', 34, -6, 4, 2);
  r('#c83a2a', 34, -4, 4, 2);
  // Mui: an arched woven roof over the back half
  r('#1a120a', -36, -26, 40, 18);
  r('#8a6a3a', -34, -24, 36, 4);
  r('#a8884a', -34, -26, 36, 2);
  for (let x = -32; x < 0; x += 6) r('#6a4e28', x, -22, 2, 12);
  // A potted plant on the deck (a selling boat, not a buying one)
  r('#7a3a1e', 14, -14, 6, 6);
  r('#3e7a2e', 12, -20, 10, 6);
  r('#6aaa3e', 14, -22, 4, 2);
  // Cây bẹo: a tall pole at the bow with the sample hung from the top
  r('#1a120a', 22, -74, 6, 66);
  r('#6a4a24', 24, -72, 2, 64);
  r('#a8844a', 24, -72, 1, 64);
  for (let y = -66; y < -10; y += 12) r('#3a2410', 22, y, 6, 2); // bamboo nodes
  const sw = Math.round(Math.sin(time * 1.2 + b.seed) * 1) * 2;
  const sx = 25 + sw;
  const sy = -66;
  r('#e8d8a0', sx, sy - 4, 2, 6);
  switch (b.kind) {
    case 'FOOD':
      r('#3a6a22', sx - 5, sy + 2, 10, 8);
      r('#6aaa3e', sx - 3, sy + 2, 4, 4);
      r('#e8a040', sx + 1, sy + 8, 6, 6);
      break;
    case 'TRE':
      for (let i = 0; i < 4; i++) r(i % 2 ? '#8ab84a' : '#6a9a32', sx - 4 + i * 2, sy + 2, 2, 16);
      r('#5a3a1e', sx - 4, sy + 8, 8, 2);
      break;
    case 'DAU':
      r('#1a2438', sx - 4, sy + 2, 8, 10);
      r('#3e5a86', sx - 4, sy + 2, 8, 2);
      r('#c84a2a', sx - 2, sy + 6, 4, 2);
      break;
    case 'SAT':
      r('#5a5a62', sx - 5, sy + 2, 10, 4);
      r('#8a5a3a', sx - 3, sy + 6, 6, 4);
      r('#b8bcc0', sx - 5, sy + 2, 2, 2);
      break;
    case 'CHARM':
      r('#c8a040', sx - 3, sy + 2, 6, 6);
      r('#d83a2a', sx - 1, sy + 8, 2, 6);
      r('#fff0a0', sx - 1, sy + 4, 2, 2);
      break;
    case 'GEAR':
      r('#6a8a32', sx - 2, sy + 2, 4, 14);
      r('#c8c060', sx - 2, sy + 8, 4, 2);
      r('#a8acb4', sx + 2, sy + 4, 2, 10);
      break;
  }
  if (b.sold) {
    // Sold out: the sample comes down and a woman waves from under the mui
    ctx.globalAlpha = 0.6;
    r('#1a120a', sx - 6, sy, 12, 20);
    ctx.globalAlpha = 1;
  }
  // The trader in a nón lá under the mui
  r('#14100c', -20, -24, 8, 16);
  r('#8a4a6a', -18, -20, 4, 10);
  r('#d8a878', -18, -24, 4, 4);
  r('#e2cf96', -22, -26, 12, 2);
  if (near && !b.sold) {
    const k = Math.floor(time * 4) % 2 ? 2 : 0;
    r('#fff0a0', sx - 2, sy - 12 - k, 4, 4);
  }
}
