// A new river world every run. Takes a chapter (its theme, story points and rules) and lays it out
// from scratch: a meandering river and canals or a mangrove maze or a black lake, the village on the
// best high ground, a pier down to the water, roads out to every place worth walking to, bridges
// where a road meets a canal, and the story points placed by what they need (a sunken boat in the
// shallows, caches in the mud flats, a shrine islet reached by a low-tide sandbar...).
// Everything scales with the world, so a bigger map simply gets more of everything.

import { smooth, valueNoise, type ChapterLayout, type PoiSpec, type Rect, type Seg } from './delta_chapters';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A channel of water: a meandering centre line along one axis */
interface Channel {
  horiz: boolean;
  /** centre line as a function of the along-axis coordinate */
  c: (u: number) => number;
  half: (u: number) => number;
  slope: number;
  bed: number;
  /** along-axis extent; the channel fades out past it */
  from: number;
  to: number;
}

const carveCh = (e: number, x: number, y: number, ch: Channel) => {
  const u = ch.horiz ? x : y;
  const v = ch.horiz ? y : x;
  if (u < ch.from - 200 || u > ch.to + 200) return e;
  const fade = smooth(ch.from - 160, ch.from, u) * (1 - smooth(ch.to, ch.to + 160, u));
  const d = Math.abs(v - ch.c(u));
  const half = ch.half(u);
  const t = Math.pow(smooth(half * 0.55, half + ch.slope, d), 1.25);
  const carved = ch.bed + (e - ch.bed) * t;
  return e + (Math.min(e, carved) - e) * fade;
};

const rise = (e: number, d: number, r: number, top: number) => {
  const s = smooth(r * 0.6, r, d);
  return Math.max(e, top * (1 - s) + e * s);
};

export function generateChapter(base: ChapterLayout, W: number, H: number, seed: number = (Math.random() * 4294967296) >>> 0): ChapterLayout {
  const rnd = mulberry32(seed);
  const R = (a: number, b: number) => a + rnd() * (b - a);
  const S = Math.min(W / 2400, H / 1800);
  const nox = R(0, 500);
  const noy = R(0, 500);

  const channels: Channel[] = [];
  const holes: { x: number; y: number; r: number; bed: number; squash: number }[] = [];
  const rises: { x: number; y: number; r: number; top: number }[] = [];
  const forced: ((x: number, y: number, e: number) => number)[] = [];

  let baseLevel = 0.56;
  let baseAmp = 0.22;
  const landNoise = (x: number, y: number) =>
    baseLevel + (valueNoise((x + nox) / (260 * S), (y + noy) / (260 * S)) - 0.5) * baseAmp + (valueNoise((x + nox) / 90 + 40, (y + noy) / 90) - 0.5) * 0.08;

  // ---- water ---------------------------------------------------------------------------------
  let river: Channel | null = null;
  const y0 = H * R(0.62, 0.72);
  const amp = R(80, 180) * S;
  const per = R(320, 520) * S;
  const ph = R(0, 6.28);
  const ph2 = R(0, 6.28);
  river = {
    horiz: true,
    c: (x) => y0 + amp * Math.sin(x / per + ph) + amp * 0.35 * Math.sin(x / (per * 0.47) + ph2),
    half: (x) => (150 + 35 * Math.sin(x / 250)) * S * 0.9,
    slope: 230 * S,
    // deep enough that mid-river can never be waded, even at the lowest ebb
    bed: -0.15,
    from: -400,
    to: W + 400,
  };
  channels.push(river);
  const canals = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < canals; i++) {
    const x0 = W * (0.2 + (0.6 * (i + R(0.2, 0.8))) / canals);
    const ph3 = R(0, 6.28);
    const wob = R(40, 70) * S;
    const startY = H * R(0.12, 0.3);
    channels.push({ horiz: false, c: (y) => x0 + wob * Math.sin(y / (150 * S) + ph3), half: () => 36 * S, slope: 110 * S, bed: -0.06, from: startY, to: H + 400 });
  }
  const ponds = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < ponds; i++) holes.push({ x: R(W * 0.1, W * 0.9), y: R(H * 0.12, H * 0.45), r: R(110, 190) * S, bed: 0.08, squash: 1 });

  /** Ground before the village and story features are added */
  const terrain0 = (x: number, y: number) => {
    let e = landNoise(x, y);
    for (const ch of channels) e = carveCh(e, x, y, ch);
    for (const h of holes) {
      const d = Math.hypot(x - h.x, (y - h.y) * h.squash);
      e = Math.min(e, h.bed + (e - h.bed) * smooth(h.r * (h.bed < 0 ? 1 : 0.37), h.r * (h.bed < 0 ? 2 : 1), d));
    }
    return e;
  };
  const chDist = (x: number, y: number) => {
    let m = Infinity;
    for (const ch of channels) m = Math.min(m, Math.abs((ch.horiz ? y : x) - ch.c(ch.horiz ? x : y)));
    return m;
  };

  // ---- village: the best high ground with room around it -------------------------------------
  // GĐ2 nới làng: gò làng to hơn (1.3 -> 1.6) để vòng nhà nới ra cho sân mọc mà nhà
  // vẫn đứng trên đất khô (đất ngập Rừng Đước vốn ướt, nhà ra khỏi gò là rớt kiểm tra khô).
  const vr = Math.max(300, base.village.r) * S * 1.6;
  let village = { x: W / 2, y: H / 3, r: vr };
  const tryVillage = (cdMin: number, tries: number) => {
    let bestV: { x: number; y: number; r: number } | null = null;
    let best = -Infinity;
    for (let i = 0; i < tries; i++) {
      // the whole village, lanterns and all, inside the playable area
      const x = R(Math.max(W * 0.18, vr + 240), Math.min(W * 0.82, W - vr - 240));
      const y = R(Math.max(H * 0.16, vr + 420), Math.min(H * 0.8, H - vr - 240));
      const cd = chDist(x, y);
      if (cd < cdMin) continue;
      let sum = 0;
      for (let k = 0; k < 8; k++) sum += terrain0(x + Math.cos(k) * vr * 0.8, y + Math.sin(k) * vr * 0.8);
      // a riverside village: high, but close enough to the water for a pier
      const score = sum / 8 - Math.max(0, cd - (vr + 600 * S)) / (3000 * S);
      if (score > best) {
        best = score;
        bestV = { x, y, r: vr };
      }
    }
    return bestV;
  };
  // Strict first (dry, clear of every channel, well away from the lake); relax step by step
  // rather than falling back to one fixed spot — the old single-pass search failed outright
  // on most seeds, so nearly every run played the same default village, and on black-lake
  // maps the default could sit on top of the altar islet
  village =
    tryVillage(vr + 140 * S, 400) ??
    tryVillage(vr * 0.7, 400) ??
    tryVillage(vr * 0.35, 400) ??
    tryVillage(0, 400) ??
    village;
  village.x = Math.round(village.x / 2) * 2;
  village.y = Math.round(village.y / 2) * 2;
  rises.push({ x: village.x, y: village.y, r: vr, top: 0.8 });

  const pois: PoiSpec[] = [];
  const stamps: ChapterLayout['stamps'] = [];
  const boardwalks: Rect[] = [];

  // ---- the final elevation (features added below push into rises/forced) ----------------------
  const elevation = (x: number, y: number) => {
    let e = terrain0(x, y);
    for (const r of rises) e = rise(e, Math.hypot(x - r.x, y - r.y), r.r, r.top);
    for (const f of forced) e = f(x, y, e);
    return e;
  };

  const taken: { x: number; y: number }[] = [{ x: village.x, y: village.y }];
  const spot = (ok: (x: number, y: number) => boolean, minV: number, maxV: number, gap = 420 * S, tries = 3000, extraOk?: (x: number, y: number) => boolean): { x: number; y: number } => {
    const good = (x: number, y: number) => x >= 220 && y >= 320 && x <= W - 220 && y <= H - 220 && ok(x, y) && (!extraOk || extraOk(x, y));
    const claim = (x: number, y: number) => {
      const p = { x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2 };
      taken.push(p);
      return p;
    };
    for (let i = 0; i < tries; i++) {
      const a = R(0, 6.28);
      const d = R(minV, maxV);
      const x = village.x + Math.cos(a) * d;
      const y = village.y + Math.sin(a) * d;
      if (!good(x, y)) continue;
      if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < gap)) continue;
      return claim(x, y);
    }
    // Give up on spacing first, then on distance — but never on validity, and never
    // inside the village: a point that lands in the square reads as a bug (a boat on dry land)
    for (let ring = 0; ring < 3; ring++) {
      for (let i = 0; i < 1200; i++) {
        const a = R(0, 6.28);
        const d = R(minV * 0.6, maxV * (1 + ring * 0.5));
        const x = village.x + Math.cos(a) * d;
        const y = village.y + Math.sin(a) * d;
        if (!good(x, y)) continue;
        if (Math.hypot(x - village.x, y - village.y) < vr * 0.9) continue;
        return claim(x, y);
      }
    }
    // Last resort: sweep the whole map on a coarse grid for any valid point
    for (let gy = 320; gy <= H - 220; gy += 120) {
      for (let gx = 220; gx <= W - 220; gx += 120) {
        if (!good(gx, gy)) continue;
        if (Math.hypot(gx - village.x, gy - village.y) < vr * 0.9) continue;
        return claim(gx, gy);
      }
    }
    // No valid ground anywhere (should not happen): the village edge, dry by the village rise
    return claim(village.x + vr * 1.1, village.y);
  };
  const dry = (x: number, y: number) => elevation(x, y) > 0.56;

  // ---- pier from the village edge down to the nearest water -----------------------------------
  let pierEnd = { x: village.x, y: village.y + vr };
  let pierDir = { dx: 0, dy: 1 };
  let pierStart = { x: village.x, y: village.y };
  {
    let bestDir = { dx: 0, dy: 1, len: Infinity };
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      for (let len = vr * 0.8; len < vr + 900 * S; len += 10) {
        if (terrain0(village.x + dx * len, village.y + dy * len) < 0.3) {
          if (len < bestDir.len) bestDir = { dx, dy, len };
          break;
        }
      }
    }
    if (bestDir.len < Infinity) {
      const len = bestDir.len + 40 * S;
      const x0 = village.x + bestDir.dx * vr * 0.7;
      const y0 = village.y + bestDir.dy * vr * 0.7;
      const x1 = village.x + bestDir.dx * len;
      const y1 = village.y + bestDir.dy * len;
      const snap = (v: number) => Math.round(v / 2) * 2;
      if (bestDir.dx === 0) boardwalks.push({ x: snap(x0 - 22), y: snap(Math.min(y0, y1)), w: 44, h: snap(Math.abs(y1 - y0)) });
      else boardwalks.push({ x: snap(Math.min(x0, x1)), y: snap(y0 - 17), w: snap(Math.abs(x1 - x0)), h: 34 });
      if (bestDir.dx === 0) boardwalks.push({ x: snap(x1 - 54), y: snap(bestDir.dy > 0 ? y1 - 28 : y1), w: 108, h: 28 });
      pierEnd = { x: x1, y: y1 - bestDir.dy * 14 };
      pierDir = { dx: bestDir.dx, dy: bestDir.dy };
      pierStart = { x: x0, y: y0 };
    }
  }

  // ---- story points by kind ---------------------------------------------------------------------
  const islandFor = (minV: number, maxV: number, top: number, r: number, inWater: boolean) => {
    const p = spot((x, y) => (inWater ? terrain0(x, y) < 0.15 && chDist(x, y) < 400 * S : terrain0(x, y) > 0.2), minV, maxV, 500 * S);
    rises.push({ x: p.x, y: p.y, r, top });
    return p;
  };
  for (const spec of base.pois) {
    const k = spec.kind;
    let p: { x: number; y: number };
    // the tide gauge and the pier note stand on the pier itself, back from its end
    if (spec.id === 'gauge') p = { x: pierEnd.x - pierDir.dx * 30, y: pierEnd.y - pierDir.dy * 30 };
    else if (spec.id === 'note_pier') p = { x: pierEnd.x - pierDir.dx * 90, y: pierEnd.y - pierDir.dy * 90 };
    else if (k === 'BENCH') p = { x: village.x + Math.round(vr * 0.32), y: village.y - 48 };
    else if (spec.id === 'note_bottle' && holes[0]) {
      const h = holes[0];
      p = { x: Math.round(h.x + h.r * 0.75), y: Math.round(h.y + h.r * 0.2) };
    } else if (k === 'BOAT') {
      // the sunken boat lies in the shallows by a bank, close enough to see from the village
      p = spot((x, y) => terrain0(x, y) < 0.06 && terrain0(x, y) > 0.02 && terrain0(x, y - 120 * S) > 0.3 && Math.hypot(x - village.x, y - village.y) > vr * 1.1, vr * 1.1, 1300 * S + vr, 300 * S);
      const bx = p.x;
      const by = p.y;
      forced.push((x, y, e) => (Math.abs(x - bx) < 44 && Math.abs(y - by) < 16 ? Math.max(e, 0.135) : e));
    } else if (k === 'SHRINE') {
      if (river) {
        // a shrine islet in the river, reached at low tide by a sandbar from the near bank
        const rv = river;
        p = spot((x, y) => Math.abs(y - rv.c(x)) < rv.half(x) * 0.5 && terrain0(x, y - rv.half(x) * 2.2) > 0.4, 500 * S, 1500 * S, 400 * S);
        const sx = p.x;
        const sy = p.y;
        const r = 75 * S;
        forced.push((x, y, e) => (Math.hypot(x - sx, y - sy) < r ? Math.max(e, 0.62 * (1 - smooth(r * 0.6, r, Math.hypot(x - sx, y - sy)))) : e));
        const bankY = rv.c(sx) - rv.half(sx) - rv.slope * 0.6;
        forced.push((x, y, e) => (Math.abs(x - sx) < 20 && y > bankY && y < sy - r * 0.6 ? Math.max(e, 0.15) : e));
      } else p = islandFor(900 * S, 1700 * S, 0.62, 260 * S * 0.8, false);
    } else if (k === 'CACHE') {
      p = spot((x, y) => {
        const e = terrain0(x, y);
        return e > 0.22 && e < 0.4;
      }, 500 * S, 2000 * S, 380 * S);
      stamps.push({ x: p.x, y: p.y, r: 26, e: 0.24 });
    } else if (k === 'SURVIVOR') {
      // out past the water, on a hummock of their own
      p = spot((x, y) => chDist(x, y) > 160 * S, 800 * S, 1900 * S, 600 * S);
      rises.push({ x: p.x, y: p.y, r: 150 * S, top: 0.62 });
    } else {
      // notes and the rest: dry ground, spread out
      p = spot((x, y) => dry(x, y) || terrain0(x, y) > 0.45, 450 * S, 1800 * S, 420 * S);
      if (!dry(p.x, p.y)) rises.push({ x: p.x, y: p.y, r: 90 * S, top: 0.62 });
    }
    pois.push({ ...spec, x: Math.round(p.x / 2) * 2, y: Math.round(p.y / 2) * 2 });
  }

  // ---- bridges, then roads ----------------------------------------------------------------------
  // A coarse grid over the world: land is what stays walkable at the high tide. Each piece of land
  // that holds somewhere worth going gets a bridge from the village's side, across the narrowest
  // straight stretch of water; then roads are routed over land (and bridges) as one network that
  // joins the village, every bridge end, the pier and every place worth walking to.
  const G = 32;
  const gc = Math.ceil(W / G);
  const gr = Math.ceil(H / G);
  const N = gc * gr;
  const land = new Uint8Array(N);
  const cellE = new Float32Array(N);
  for (let r = 0; r < gr; r++)
    for (let c = 0; c < gc; c++) {
      const x = c * G + G / 2;
      const y = r * G + G / 2;
      const i = r * gc + c;
      cellE[i] = elevation(x, y);
      land[i] = cellE[i] >= 0.47 && x > 120 && y > 300 && x < W - 120 && y < H - 120 ? 1 : 0;
    }
  for (const b of boardwalks)
    for (let y = b.y; y <= b.y + b.h; y += G / 2) for (let x = b.x; x <= b.x + b.w; x += G / 2) land[Math.floor(y / G) * gc + Math.floor(x / G)] = 1;
  const cellOf = (x: number, y: number) => Math.max(0, Math.min(gr - 1, Math.floor(y / G))) * gc + Math.max(0, Math.min(gc - 1, Math.floor(x / G)));
  const comp = new Int32Array(N).fill(-1);
  let comps = 0;
  for (let i = 0; i < N; i++) {
    if (!land[i] || comp[i] >= 0) continue;
    const stack = [i];
    comp[i] = comps;
    while (stack.length) {
      const j = stack.pop()!;
      const c = j % gc;
      for (const k of [j - gc, j + gc, c > 0 ? j - 1 : -1, c < gc - 1 ? j + 1 : -1]) {
        if (k < 0 || k >= N || !land[k] || comp[k] >= 0) continue;
        comp[k] = comps;
        stack.push(k);
      }
    }
    comps++;
  }
  const villageComp = comp[cellOf(village.x, village.y)];
  const linked = new Set<number>([villageComp]);
  const nodes: { x: number; y: number }[] = [];
  const addBridge = (from: number, to: number, horiz: boolean) => {
    const c0 = from % gc;
    const r0 = Math.floor(from / gc);
    const c1 = to % gc;
    const r1 = Math.floor(to / gc);
    const sn = (v: number) => Math.round(v / 2) * 2;
    if (horiz) {
      const y = r0 * G + G / 2;
      const xa = Math.min(c0, c1) * G + G / 2;
      const xb = Math.max(c0, c1) * G + G / 2;
      boardwalks.push({ x: sn(xa), y: sn(y - 17), w: sn(xb - xa), h: 34 });
      nodes.push({ x: xa, y }, { x: xb, y });
    } else {
      const x = c0 * G + G / 2;
      const ya = Math.min(r0, r1) * G + G / 2;
      const yb = Math.max(r0, r1) * G + G / 2;
      boardwalks.push({ x: sn(x - 22), y: sn(ya), w: 44, h: sn(yb - ya) });
      nodes.push({ x, y: ya }, { x, y: yb });
    }
    const step = horiz ? Math.sign(c1 - c0) : Math.sign(r1 - r0) * gc;
    for (let k = from; k !== to; k += step) land[k] = 1;
  };
  /** Shortest straight crossing from linked land to the component `target`.
   * maxKCells mac dinh du de bac qua song luc trieu cao (~1600u o S=2);
   * pass sua F#4 co the goi voi cau dai hon cho POI o xa. */
  const bridgeTo = (target: number, maxKCells = Math.ceil((800 * S) / G)) => {
    const maxK = maxKCells; // long enough to span the river at high tide
    let best: { from: number; to: number; horiz: boolean; cost: number } | null = null;
    for (let i = 0; i < N; i++) {
      if (!land[i] || !linked.has(comp[i])) continue;
      const c = i % gc;
      const r = Math.floor(i / gc);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let k = 1; k <= maxK; k++) {
          const cc = c + dc * k;
          const rr = r + dr * k;
          if (cc < 0 || rr < 0 || cc >= gc || rr >= gr) break;
          const j = rr * gc + cc;
          if (!land[j]) continue;
          if (comp[j] === target && k > 1) {
            const cost = k + Math.hypot(c * G - village.x, r * G - village.y) / (G * 25);
            if (!best || cost < best.cost) best = { from: i, to: j, horiz: dr === 0, cost };
          }
          break;
        }
      }
    }
    if (!best) return false;
    addBridge(best.from, best.to, best.horiz);
    linked.add(target);
    return true;
  };
  // places reached at low tide (sandbar islet, causeway altar, boats, caches) are left as they are
  const lowTideOnly = (p: PoiSpec) => p.kind === 'BOAT' || p.kind === 'CACHE' || p.kind === 'SKIFF' || p.kind === 'GAUGE' || p.kind === 'SHRINE';
  const destinations = pois.filter((p) => !lowTideOnly(p) && p.kind !== 'BENCH');
  const byDist = [...destinations].sort((a, b) => Math.hypot(a.x - village.x, a.y - village.y) - Math.hypot(b.x - village.x, b.y - village.y));
  /** The piece of land a point stands on, or the nearest one within reach (for mud-flat and shallow points) */
  const landOf = (x: number, y: number) => {
    const c0 = cellOf(x, y);
    if (comp[c0] >= 0) return comp[c0];
    let best = -1;
    let bd = Infinity;
    const rr = Math.ceil((420 * S) / G);
    const cx = c0 % gc;
    const cy = Math.floor(c0 / gc);
    for (let dy = -rr; dy <= rr; dy++)
      for (let dx = -rr; dx <= rr; dx++) {
        const c = cx + dx;
        const r = cy + dy;
        if (c < 0 || r < 0 || c >= gc || r >= gr) continue;
        const k = comp[r * gc + c];
        if (k < 0) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
    return best;
  };
  for (const p of byDist) {
    const t = comp[cellOf(p.x, p.y)];
    if (t >= 0 && !linked.has(t)) bridgeTo(t);
  }
  // low-tide places are walked to from their nearest shore: that shore must be reachable too
  for (const p of pois.filter(lowTideOnly)) {
    const t = landOf(p.x, p.y);
    if (t >= 0 && !linked.has(t)) bridgeTo(t);
  }
  // and the larger stretches of land across the water, so the world opens up past the river
  const size = new Map<number, number>();
  for (let i = 0; i < N; i++) if (comp[i] >= 0) size.set(comp[i], (size.get(comp[i]) ?? 0) + 1);
  const big = [...size.entries()].filter(([id, n]) => n > 500 && !linked.has(id)).sort((a, b) => b[1] - a[1]);
  for (const [id] of big.slice(0, 3)) bridgeTo(id);

  // ---- Audit 5 F#4: POI bat buoc phai di bo toi duoc tu lang ------------------
  // bridgeTo mac dinh chi bac toi da ~1600u; POI nam xa hon — hoac dung
  // tren diem khong phai dat >= 0,47 nen comp = -1, khong thu bac cau —
  // thi van co lap (Ba Tu seed 42/117, note_bottle 96/107/109/150).
  // Kiem lai bang flood-fill theo luat di bo that (elev >= 0 + cau, nhu
  // DeltaWorld.buildLand / sweep audit): POI nao khong toi duoc thi thu
  // bac cau dai hon (3200u), roi neu van khong duoc thi doi POI ve diem
  // kho gan nhat thuoc cum lang. Chi sua POI bat buoc (SURVIVOR/NOTE/...);
  // BOAT/CACHE/SKIFF/GAUGE/SHRINE chi toi luc nuoc rong + BENCH o lang
  // thi giu nguyen. Doi POI xay ra truoc khi ve duong (roads) nen duong
  // van noi toi vi tri moi; go dap kem theo (rises) de cho moi van kho.
  {
    const FG = 40;
    const fgc = Math.ceil(W / FG);
    const fgr = Math.ceil(H / FG);
    const buildFlood = () => {
      const fw = new Uint8Array(fgc * fgr);
      for (let r = 0; r < fgr; r++) {
        for (let c = 0; c < fgc; c++) {
          const x = c * FG + FG / 2;
          const y = r * FG + FG / 2;
          fw[r * fgc + c] = elevation(x, y) >= 0 ? 1 : 0;
        }
      }
      for (const b of boardwalks) {
        for (let y = b.y; y <= b.y + b.h; y += FG / 2) {
          for (let x = b.x; x <= b.x + b.w; x += FG / 2) {
            const ci = Math.floor(x / FG);
            const ri = Math.floor(y / FG);
            if (ci >= 0 && ri >= 0 && ci < fgc && ri < fgr) fw[ri * fgc + ci] = 1;
          }
        }
      }
      const seen = new Uint8Array(fgc * fgr);
      const start = Math.floor(village.y / FG) * fgc + Math.floor(village.x / FG);
      seen[start] = 1;
      const stack = [start];
      while (stack.length) {
        const j = stack.pop()!;
        const c = j % fgc;
        for (const k of [j - fgc, j + fgc, c > 0 ? j - 1 : -1, c < fgc - 1 ? j + 1 : -1]) {
          if (k < 0 || k >= fgc * fgr || !fw[k] || seen[k]) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      const cell = (x: number, y: number) => Math.max(0, Math.min(fgr - 1, Math.floor(y / FG))) * fgc + Math.max(0, Math.min(fgc - 1, Math.floor(x / FG)));
      const reach = (x: number, y: number) => {
        for (let dy = -60; dy <= 60; dy += 30) {
          for (let dx = -60; dx <= 60; dx += 30) {
            if (seen[cell(x + dx, y + dy)]) return true;
          }
        }
        return false;
      };
      return { seen, reach };
    };
    let flood = buildFlood();
    const LONG_BRIDGE = Math.ceil((1600 * S) / G); // ~3200u o S=2
    for (const p of pois) {
      if (lowTideOnly(p) || p.kind === 'BENCH') continue;
      if (flood.reach(p.x, p.y)) continue;
      // 1. bac cau dai hon toi cum dat gan POI nhat
      const t = landOf(p.x, p.y);
      if (t >= 0 && !linked.has(t) && bridgeTo(t, LONG_BRIDGE)) flood = buildFlood();
      if (flood.reach(p.x, p.y)) continue;
      // 2. doi POI ve diem kho gan nhat thuoc cum lang (quet luoi 40u,
      // xac dinh — khong dung rnd de giu seed tai hien).
      let bestPt: { x: number; y: number } | null = null;
      let bestD = Infinity;
      for (let r = 0; r < fgr; r++) {
        for (let c = 0; c < fgc; c++) {
          if (!flood.seen[r * fgc + c]) continue;
          const x = c * FG + FG / 2;
          const y = r * FG + FG / 2;
          if (elevation(x, y) < 0.15) continue;
          if (Math.hypot(x - village.x, y - village.y) < vr * 0.9) continue;
          if (pois.some((q) => q !== p && Math.hypot(q.x - x, q.y - y) < 200)) continue;
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < bestD) {
            bestD = d;
            bestPt = { x, y };
          }
        }
      }
      if (bestPt) {
        p.x = Math.round(bestPt.x / 2) * 2;
        p.y = Math.round(bestPt.y / 2) * 2;
        if (p.kind === 'SURVIVOR') rises.push({ x: p.x, y: p.y, r: 150 * S, top: 0.62 });
        else if (elevation(p.x, p.y) < 0.56) rises.push({ x: p.x, y: p.y, r: 90 * S, top: 0.62 });
      } else {
        console.warn(`[delta_gen] POI ${p.id} (${p.kind}) khong toi duoc va khong doi duoc`);
      }
    }
  }

  // roads: grow one network outward from the village square (Dijkstra to the nearest road cell),
  // preferring firm ground and reusing roads already laid, so branches merge instead of running side by side
  const road = new Uint8Array(N);
  // roads start at the edge of the village square, not its centre, so the square stays an open yard
  const plazaR = vr * 0.3;
  for (let a = 0; a < Math.PI * 2; a += 0.05) road[cellOf(village.x + Math.cos(a) * plazaR, village.y + Math.sin(a) * plazaR * 0.8)] = 1;
  const paths: Seg[] = [];
  // a little noise in the cost bends roads the way trodden paths bend, around hummocks and soft ground
  const cost = (i: number) => 1 + (cellE[i] < 0.55 ? 2 : 0) + (road[i] ? -0.6 : 0) + valueNoise((i % gc) / 3 + nox, Math.floor(i / gc) / 3 + noy) * 1.6;
  const dist = new Float64Array(N); // float64: a float32 store rounds up and relaxes forever
  const prev = new Int32Array(N);
  const route = (start: number): number[] | null => {
    dist.fill(Infinity);
    prev.fill(-1);
    const heap: [number, number][] = [[0, start]];
    dist[start] = 0;
    while (heap.length) {
      // tiny binary heap
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[i], heap[m]] = [heap[m], heap[i]];
          i = m;
        }
      }
      const [d, j] = top;
      if (d > dist[j]) continue;
      if (road[j] && j !== start) {
        const out = [j];
        let k = j;
        while (prev[k] >= 0) {
          k = prev[k];
          out.push(k);
        }
        return out;
      }
      const c = j % gc;
      for (const [dc, dr, m] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [-1, 1, 1.42], [1, -1, 1.42], [-1, -1, 1.42]]) {
        const cc = c + dc;
        if (cc < 0 || cc >= gc) continue;
        const k = j + dr * gc + dc;
        if (k < 0 || k >= N || !land[k]) continue;
        const nd = d + cost(k) * m;
        if (nd < dist[k]) {
          dist[k] = nd;
          prev[k] = j;
          heap.push([nd, k]);
          let i = heap.length - 1;
          while (i > 0) {
            const p2 = (i - 1) >> 1;
            if (heap[p2][0] <= heap[i][0]) break;
            [heap[p2], heap[i]] = [heap[i], heap[p2]];
            i = p2;
          }
        }
      }
    }
    return null;
  };
  /** Cells to segments, straightened: keep a point only where the road really turns */
  const toSegs = (cells: number[]) => {
    const pts = cells.map((i) => ({ x: (i % gc) * G + G / 2, y: Math.floor(i / gc) * G + G / 2 }));
    const keep: { x: number; y: number }[] = [pts[0]];
    let anchor = 0;
    for (let i = 2; i < pts.length; i++) {
      const a = pts[anchor];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      let off = 0;
      for (let k = anchor + 1; k < i; k++) off = Math.max(off, Math.abs((b.x - a.x) * (a.y - pts[k].y) - (a.x - pts[k].x) * (b.y - a.y)) / len);
      if (off > G * 0.4) {
        keep.push(pts[i - 1]);
        anchor = i - 1;
      }
    }
    keep.push(pts[pts.length - 1]);
    for (let i = 1; i < keep.length; i++) paths.push({ x0: keep[i - 1].x, y0: keep[i - 1].y, x1: keep[i].x, y1: keep[i].y });
  };
  const targets = [...nodes, ...destinations.map((p) => ({ x: p.x, y: p.y })), pierStart].sort(
    (a, b) => Math.hypot(a.x - village.x, a.y - village.y) - Math.hypot(b.x - village.x, b.y - village.y)
  );
  for (const t of targets) {
    const s = cellOf(t.x, t.y);
    if (!land[s] || road[s]) continue;
    const cells = route(s);
    if (!cells) continue;
    for (const i of cells) road[i] = 1;
    toSegs(cells);
  }
  // the last stretch into the square itself
  if (!paths.length) paths.push({ x0: village.x, y0: village.y, x1: village.x + 1, y1: village.y });

  // ---- lanterns round the square, fuel by the houses, cryo drums by the water ------------------
  // A lantern or drum never stands in the middle of a road or on a bridge, and fuel drums
  // never sit where the flood reaches them (the old ring put them in the mud at high tide)
  const nearPath = (x: number, y: number, m: number) => {
    for (const s of paths) {
      const dx = s.x1 - s.x0;
      const dy = s.y1 - s.y0;
      const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (y - s.y0) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - s.x0 - dx * t, y - s.y0 - dy * t) < m) return true;
    }
    return false;
  };
  const onBoardwalk = (x: number, y: number, m: number) => boardwalks.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  const lanterns: [number, number][] = [];
  const n = 6;
  const a0 = R(0, 6.28);
  for (let i = 0; i < n; i++) {
    // ring round the square, but only on ground that stays dry at the highest tide and
    // clear of the paths, so no lantern ever stands in a road or in the flood
    let placed: [number, number] | null = null;
    for (let k = 0; k < 60 && !placed; k++) {
      const a = a0 + (i / n) * Math.PI * 2 + R(-0.3, 0.3);
      const rr = vr * R(0.6, 0.85);
      const x = Math.round((village.x + Math.cos(a) * rr) / 2) * 2;
      const y = Math.round((village.y + Math.sin(a) * rr * 0.84) / 2) * 2;
      if (elevation(x, y) < 0.55) continue;
      if (nearPath(x, y, 24) || onBoardwalk(x, y, 30)) continue;
      if (lanterns.some(([lx, ly]) => Math.hypot(lx - x, ly - y) < 120)) continue;
      placed = [x, y];
    }
    lanterns.push(placed ?? [Math.round((village.x + Math.cos(a0 + (i / n) * Math.PI * 2) * vr * 0.74) / 2) * 2, Math.round((village.y + Math.sin(a0 + (i / n) * Math.PI * 2) * vr * 0.62) / 2) * 2]);
  }
  const barrels: ChapterLayout['barrels'] = [];
  for (let i = 0; i < 3; i++) {
    // fuel drums on dry ground by the houses, never in the mud or on a road
    const p = spot((x, y) => elevation(x, y) > 0.55, vr * 0.7, vr * 1.15, 120 * S, 800, (x, y) => !nearPath(x, y, 30) && !onBoardwalk(x, y, 30));
    barrels.push({ x: p.x, y: p.y, v: 'FUEL' });
  }
  for (let i = 0; i < 3; i++) {
    const p = spot((x, y) => {
      const e = elevation(x, y);
      return e > 0.46 && e < 0.56;
    }, 300 * S, 1000 * S, 120 * S, 800, (x, y) => !nearPath(x, y, 30) && !onBoardwalk(x, y, 30));
    barrels.push({ x: p.x, y: p.y, v: 'CRYO' });
  }

  return {
    ...base,
    seed,
    village,
    houses: [],
    boardwalks,
    paths,
    stamps,
    pois,
    lanterns,
    barrels,
    elevation,
  };
}
