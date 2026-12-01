// Ham dat vat the theo the gioi moi, tach tu Game.startNewRun (audit 10.2) — ham thuan:
// nhan delta + mang dich ro rang, khong cham field private cua Game.
// Chi la lat dau: phan lon startNewRun van o trong Game vi moi khoi lon deu dung
// field private (people/doors/gear/nests...) va method private
// (seedAndLinkFolk/claimPlazaCell) — tach het can mo public hang loat field,
// rui ro cao hon loi, nen dung lai o cac ham thuan nay.
import type { DeltaWorld } from './delta_world';
import type { Banyan } from './banyan';
import type { Paddy } from './paddies';

export interface PlacedKid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  seed: number;
}

export interface PlacedWreck {
  x: number;
  y: number;
  e: number;
  looted: boolean;
  seed: number;
}

/** 4 dua tre choi o san lang: moi dua 1 o grid rieng, chon xa nhau nhat co the
 *  (max-min nhu claimPlazaCell) roi random trong o — khong chum quanh tam san nua.
 *  7.3: `avoid` la diem dung that cua dan SQUARE da dat — tre chon o xa cac diem
 *  do (tinh ca trong max-min) va diem jitter cung tranh chung it nhat 40,
 *  de khong con cap dan–tre dung sat nhau luc seed (audit 3, 4.3 do 23). */
export function placeKids(delta: DeltaWorld, kids: PlacedKid[], avoid: { x: number; y: number }[] = []): void {
  const spots: { x: number; y: number }[] = [...avoid];
  for (let i = 0; i < 4; i++) {
    let best: { x: number; y: number } | null = null;
    let bestJ = -1;
    let bestD = -1;
    for (let j = 0; ; j++) {
      const c = delta.plazaCell(j);
      if (!c) break;
      if (spots.some((o) => o.x === c.x && o.y === c.y)) continue;
      let m = Infinity;
      for (const o of spots) m = Math.min(m, Math.hypot(c.x - o.x, c.y - o.y));
      if (m > bestD) {
        bestD = m;
        best = c;
        bestJ = j;
      }
    }
    if (!best) break;
    spots.push(best);
    const s = delta.plazaCellSpot(bestJ, [...avoid, ...kids.map((k) => ({ x: k.x, y: k.y }))]) ?? best;
    kids.push({ x: s.x, y: s.y, vx: 0, vy: 0, seed: Math.random() * 100 });
  }
}

/** Toi da 3 xac ghe tren doi song (elevation 0.124-0.138), cach nhau 700, xa cay 220. */
export function placeWrecks(delta: DeltaWorld, wrecks: PlacedWreck[]): void {
  for (let i = 0; i < 6000 && wrecks.length < 3; i++) {
    const x = 300 + Math.random() * (delta.worldW - 600);
    const y = 500 + Math.random() * (delta.worldH - 700);
    const e = delta.elevationAt(x, y);
    if (e < 0.124 || e > 0.138 || wrecks.some((w) => Math.hypot(w.x - x, w.y - y) < 700)) continue;
    if (delta.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 220)) continue;
    wrecks.push({ x, y, e, looted: false, seed: Math.floor(Math.random() * 100) });
  }
}

/** Toi da 2 cay da tren dat cao, xa lang/ruong/duong/nha/cay khac. */
export function placeBanyans(
  delta: DeltaWorld,
  village: { x: number; y: number; r: number },
  paddies: Paddy[],
  banyans: Banyan[],
): void {
  for (let i = 0; i < 400 && banyans.length < 2; i++) {
    const x = 300 + Math.random() * (delta.worldW - 600);
    const y = 500 + Math.random() * (delta.worldH - 700);
    if (delta.elevationAt(x, y) < 0.6 || Math.hypot(x - village.x, y - village.y) < village.r * 1.3) continue;
    if (delta.onPath(x, y, 160) || delta.inHouse(x, y, 260) || banyans.some((b) => Math.hypot(b.x - x, b.y - y) < 900)) continue;
    if (paddies.some((pd) => x > pd.x - 200 && x < pd.x + pd.w + 200 && y > pd.y - 200 && y < pd.y + pd.h + 200)) continue;
    banyans.push({ x, y, seed: Math.floor(Math.random() * 100), cutDay: -1 });
  }
}
