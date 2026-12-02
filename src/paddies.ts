// Ruộng lúa: flooded rice plots on the high ground, each ringed by a raised earth dike.
// The rice sways in the wind; mud slows the drowned wading through; you can cut a plot once a day
// for a little money; fire turns it to black stubble for the rest of the run.

export interface Paddy {
  x: number;
  y: number;
  w: number;
  h: number;
  burnt: boolean;
  harvested: boolean;
  /** Ploughed by the buffalo: the next harvest of this plot is doubled */
  plowed?: boolean;
  /** Stripped by the sparrows: no ripe bonus this harvest */
  pecked?: boolean;
  /** Day the player last groped the mud for snakehead here */
  fishDay?: number;
  /** Vong 20 — ngay cay dam lua chet gan nhat (1 lan/ngay/o) */
  replantDay?: number;
  /** Vong 20 — da bon phan luc binh: vu gat sau cua o nay gap doi */
  fed?: boolean;
  seed: number;
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function placePaddies(
  count: number,
  W: number,
  H: number,
  elevAt: (x: number, y: number) => number,
  blocked: (x: number, y: number, w: number, h: number) => boolean
): Paddy[] {
  const out: Paddy[] = [];
  for (let i = 0; i < 6000 && out.length < count; i++) {
    // a real field: several times a person's height on each side
    // shrink the ask as tries run out, so crowded maps still get fields
    const k = i < 2000 ? 1 : i < 4000 ? 0.8 : 0.62;
    const w = snap((200 + Math.floor(Math.random() * 7) * 20) * k);
    const h = snap((130 + Math.floor(Math.random() * 5) * 16) * k);
    const x = snap(140 + Math.random() * (W - 280 - w));
    const y = snap(240 + Math.random() * (H - 360 - h));
    // Flat, dry high ground only: all four corners and the middle in the same band
    const pts = [elevAt(x, y), elevAt(x + w, y), elevAt(x, y + h), elevAt(x + w, y + h), elevAt(x + w / 2, y + h / 2)];
    if (pts.some((e) => e < 0.56 || e > 0.85) || Math.max(...pts) - Math.min(...pts) > 0.18) continue;
    if (blocked(x, y, w, h)) continue;
    if (out.some((p) => x < p.x + p.w + 40 && x + w + 40 > p.x && y < p.y + p.h + 40 && y + h + 40 > p.y)) continue;
    out.push({ x, y, w, h, burnt: false, harvested: false, seed: Math.random() * 100 });
  }
  return out;
}

export function paddyAt(paddies: Paddy[], x: number, y: number): Paddy | null {
  for (const p of paddies) if (x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h) return p;
  return null;
}

export function renderPaddy(ctx: CanvasRenderingContext2D, p: Paddy, time: number, wind: number, night: boolean, ripe = false) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const hsh = (n: number) => {
    const v = Math.sin(n * 12.9898 + p.seed * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  // inner dikes split a big field into smaller plots, as farmers do
  const splitX = p.w >= 240 ? snap(p.x + p.w * (0.42 + hsh(1) * 0.16)) : 0;
  const splitY = p.h >= 160 ? snap(p.y + p.h * (0.42 + hsh(2) * 0.16)) : 0;
  const onDike = (x: number, y: number) => (splitX && Math.abs(x - splitX) < 6) || (splitY && Math.abs(y - splitY) < 6);

  // Standing water: darker in the deep middle, a band of reflected sky and a few glints
  r(p.burnt ? '#2a2a22' : night ? '#22323a' : '#4e7470', p.x, p.y, p.w, p.h);
  if (!p.burnt) {
    r(night ? '#2c3e46' : '#6a948a', p.x + 2, p.y + 2, p.w - 4, 6);
    r(night ? '#34484e' : '#9cc0b4', p.x + 4, p.y + 4, p.w - 8, 2);
    for (let i = 0; i < p.w / 24; i++) {
      const gx = snap(p.x + 6 + hsh(10 + i) * (p.w - 16));
      const gy = snap(p.y + 10 + hsh(30 + i) * (p.h - 20));
      const tw = Math.sin(time * 2 + i) > 0.3 ? 6 : 4;
      r(night ? '#3e545c' : '#b4d4c8', gx, gy, tw, 2);
      if (i % 3 === 0) r(night ? '#4a6068' : '#d8ece2', gx + 2, gy + 1, 1, 1); // chop nuoc nho
    }
  }
  // Rice transplanted in straight rows: three-stalk clumps that lean with the wind in a travelling wave
  // lúa chín: the stems turn straw-gold and every head hangs heavy
  const stem = night ? (ripe ? '#3a3418' : '#1c361c') : ripe ? '#a88a2a' : '#3a742a';
  const stem2 = night ? (ripe ? '#44401e' : '#22401f') : ripe ? '#c8a838' : '#4e8a34';
  for (let row = 10; row < p.h - 6; row += 8) {
    for (let col = 6; col < p.w - 6; col += 8) {
      const x = p.x + col;
      const y = p.y + row;
      if (onDike(x, y)) continue;
      const k = hsh(col * 0.37 + row * 1.31);
      if (p.burnt) {
        if (k < 0.6) r('#120e0a', x, y - 2, 2, 2);
        continue;
      }
      const lean = Math.round(Math.sin(time * 1.6 - col * 0.05 + row * 0.02 + p.seed) * (1 + wind * 2));
      const tall = p.harvested ? 2 : 32 + Math.floor(k * 3) * 2; // mapscale step 2: lua 8-14 -> 32-36
      // a dark ring of water around the clump base
      r(night ? '#1a2a2e' : '#3e605a', x - 2, y, 6, 2);
      r(stem, x - 2, y - tall + 4, 2, tall - 4);
      r(stem2, x, y - tall + 2, 2, tall - 2);
      r(stem, x + 2, y - tall + 4, 2, tall - 4);
      if (!p.harvested) {
        const tip = night ? (ripe ? '#5a5428' : '#2e4e24') : ripe ? (k > 0.5 ? '#f0d860' : '#e0c050') : k > 0.5 ? '#a8d060' : '#78b448';
        r(tip, x - 2 + lean * 2, y - tall + 2, 2, 2);
        r(tip, x + lean * 2, y - tall, 2, 2);
        r(tip, x + 2 + lean * 2, y - tall + 2, 2, 2);
        if (ripe || k > 0.82) r(night ? '#5a5a2a' : ripe ? '#f8e888' : '#e8d070', x + lean * 2, y - tall - 2, 2, 2); // ripening heads
        if (!p.harvested && k > 0.6) r(night ? '#3a4a1e' : ripe ? '#d8b848' : '#8ab84a', x + 1 + lean * 2, y - tall + 1, 1, 1); // hat lua 1-world
      }
    }
  }
  // Dikes: packed earth with a lit crest, a shaded face and grass growing along the top
  const dk = night ? '#3a2e1e' : '#8a6a42';
  const lit = night ? '#4a3e2a' : '#b8935a';
  const sh = night ? '#241c12' : '#5a4228';
  const gr = night ? '#2a3a1e' : '#5e8a34';
  const dike = (x: number, y: number, w: number, h: number) => {
    r(dk, x, y, w, h);
    r(lit, x, y, w, 2);
    r(sh, x, y + h - 2, w, 2);
    for (let i = 0; i < (w + h) / 6; i++) {
      const tx = snap(x + hsh(50 + i + x) * Math.max(2, w - 2));
      const ty = snap(y + hsh(70 + i + y) * Math.max(2, h - 4));
      r(gr, tx, ty - 2, 2, 4);
    }
  };
  if (splitX) dike(splitX - 4, p.y, 8, p.h);
  if (splitY) dike(p.x, splitY - 4, p.w, 8);
  dike(p.x - 8, p.y - 8, p.w + 16, 8);
  dike(p.x - 8, p.y + p.h, p.w + 16, 10);
  dike(p.x - 8, p.y - 8, 8, p.h + 16);
  dike(p.x + p.w, p.y - 8, 8, p.h + 16);
  r(sh, p.x - 8, p.y + p.h + 10, p.w + 16, 2);
  for (let i = 0; i < p.w / 30; i++) r(night ? '#3a2e1e' : '#a88858', snap(p.x + 10 + hsh(90 + i) * (p.w - 20)), p.y - 8, 2, 2); // soi tren bo ruong
  // A gap in the dike where water is let in
  r(p.burnt ? '#2a2a22' : night ? '#22323a' : '#4e7470', p.x + snap(p.w / 2), p.y + p.h, 10, 10);
}

// Audit 5 E#1: ruong lua la nut that ve lon nhat — do tach theo call site
// (stack sample, 2026-12-01): renderPaddy chiem ~70% tong so fillRect/khung
// (1 o ruong ~6k fillRect: moi cum lua 7-9 fillRect truc tiep). Bake toan bo
// o ruong ra sprite 1 lan cho moi pha dao dong roi ve lai bang 1 drawImage.
// Pha luong tu hoa 8 buoc/giay (dao dong lua chi ~0,25 Hz nen 8 Hz la thua
// muot): lean da lam tron so nguyen + snap 2px nen anh bake gan nhu khong
// khac ve truc tiep; trang thai (dem/chin/chay/gat) va gio (lam tron 0,25)
// nam trong key nen doi trang thai la bake lai. Moi (o, trang thai) GIU 1
// canvas va ve lai vao chinh no khi doi pha — khong cap phat canvas moi
// moi pha ( tranh GC churn). Cache LRU toi da 12 sprite (~360x240px moi cai);
// chi dung o trinh duyet.
interface PaddyBake {
  c: HTMLCanvasElement;
  phase: number;
  last: number;
}
const PADDY_SPRITE_CACHE = new Map<string, PaddyBake>();
const PADDY_SPRITE_MAX = 12;
let paddySpriteTick = 0;

export function renderPaddyBaked(ctx: CanvasRenderingContext2D, p: Paddy, time: number, wind: number, night: boolean, ripe = false) {
  if (typeof document === 'undefined') {
    renderPaddy(ctx, p, time, wind, night, ripe);
    return;
  }
  const phase = Math.floor(time * 8);
  const windQ = Math.round(wind * 4) / 4;
  const key = `${p.seed}|${night ? 1 : 0}|${ripe ? 1 : 0}|${p.burnt ? 1 : 0}|${p.harvested ? 1 : 0}|${windQ}`;
  let hit = PADDY_SPRITE_CACHE.get(key);
  if (!hit) {
    // Khung bao cua renderPaddy: x tu p.x-8 den p.x+p.w+8, y tu p.y-32 den
    // p.y+p.h+12 (bo duoi + soi); ngon lua cao nhat toi p.y-28.
    const c = document.createElement('canvas');
    c.width = p.w + 16;
    c.height = p.h + 44;
    if (PADDY_SPRITE_CACHE.size >= PADDY_SPRITE_MAX) {
      let oldest = '';
      let oldestLast = Infinity;
      for (const [k, v] of PADDY_SPRITE_CACHE) {
        if (v.last < oldestLast) {
          oldest = k;
          oldestLast = v.last;
        }
      }
      if (oldest) PADDY_SPRITE_CACHE.delete(oldest);
    }
    hit = { c, phase: -1, last: ++paddySpriteTick };
    PADDY_SPRITE_CACHE.set(key, hit);
  }
  if (hit.phase !== phase) {
    const bctx = hit.c.getContext('2d');
    if (!bctx) {
      renderPaddy(ctx, p, time, wind, night, ripe);
      return;
    }
    bctx.clearRect(0, 0, hit.c.width, hit.c.height);
    bctx.save();
    bctx.translate(-(p.x - 8), -(p.y - 32));
    renderPaddy(bctx, p, phase / 8, windQ, night, ripe);
    bctx.restore();
    hit.phase = phase;
  }
  hit.last = ++paddySpriteTick;
  ctx.drawImage(hit.c, p.x - 8, p.y - 32);
}
