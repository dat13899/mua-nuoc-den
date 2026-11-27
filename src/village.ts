// The village kit for the river chapters: materials gathered by day (bamboo, oil, scrap, coconuts),
// the build mode that turns them into defences (bamboo fences, spike pits, fishing-net snares, oil
// spills, lantern posts, home-made gun towers) and the drawing of all of it.
// Game owns the rules that touch other systems (zombie damage, chemistry, light); this file holds state.

import type { DeltaWorld } from './delta_world';
import { drawLotusLantern } from './drift';

export type Res = 'TRE' | 'DAU' | 'SAT' | 'DUA';
export const RES_ORDER: Res[] = ['TRE', 'DAU', 'SAT', 'DUA'];
export const RES_NAME: Record<Res, string> = { TRE: 'Tre', DAU: 'Dầu', SAT: 'Sắt vụn', DUA: 'Dừa' };

export type BuildKind = 'RAO' | 'CHONG' | 'LUOI' | 'LU_DAU' | 'DEN' | 'THAP' | 'BU_NHIN' | 'HOA_DANG' | 'COT_SET' | 'NOM' | 'DIEU' | 'AO_CA' | 'CAU_KHI' | 'CHUONG' | 'TO_ONG' | 'TUONG' | 'CHOI' | 'MEO' | 'HO' | 'LUA' | 'PHAO' | 'SUNG_BAY' | 'DEN_TROI' | 'MUOI' | 'LUOI_SONG' | 'HO_PHAP' | 'CHUONG_GIO' | 'LON';
export const BUILD_ORDER: BuildKind[] = ['RAO', 'CHONG', 'LUOI', 'LU_DAU', 'DEN', 'THAP', 'BU_NHIN', 'HOA_DANG', 'COT_SET', 'NOM', 'DIEU', 'AO_CA', 'CAU_KHI', 'CHUONG', 'TO_ONG', 'TUONG', 'CHOI', 'MEO', 'HO', 'LUA', 'PHAO', 'SUNG_BAY', 'DEN_TROI', 'MUOI', 'LUOI_SONG', 'HO_PHAP', 'CHUONG_GIO', 'LON'];

export interface Blueprint {
  name: string;
  cost: Partial<Record<Res, number>>;
  hint: string;
  /** May stand in shallow water */
  wet: boolean;
}

export const BLUEPRINTS: Record<BuildKind, Blueprint> = {
  LON: { name: 'Dây lon báo động', cost: { TRE: 1, SAT: 1 }, hint: 'Căng dây cột lon thiếc: đêm Người Chìm vướng phải là khua leng keng, chỉ hướng tụi nó, con vướng dây đứng khựng một chút', wet: false },
  CHUONG_GIO: { name: 'Chuông gió', cost: { TRE: 1, SAT: 1 }, hint: 'Treo chuông gió bằng ống tre, vỏ ốc: leng keng nghe yên lòng, quanh đó nỗi sợ lên chậm một nửa', wet: false },
  LUOI_SONG: { name: 'Lưới giăng sông', cost: { TRE: 2 }, hint: 'Giăng dưới nước: sáng nào cũng có cá vô bếp; Người Chìm lội ngang là vướng lưới', wet: true },
  HO_PHAP: { name: 'Tượng Hộ Pháp', cost: { TRE: 4, SAT: 4 }, hint: 'Tượng đá giữ cổng làng: mỗi đêm giáng một đòn trời giáng vô con Người Chìm đầu tiên lại gần', wet: false },
  MUOI: { name: 'Rắc muối', cost: { SAT: 1 }, hint: 'Rắc một vệt muối hột: Người Chìm tới là khựng lại, không dám bước qua. Muối hao dần mỗi lần chặn', wet: false },
  DEN_TROI: { name: 'Đèn trời', cost: { TRE: 1, DAU: 1 }, hint: 'Dán đèn giấy, chạng vạng tự thả lên trời: cả làng đỡ sợ, ma lai thấy là lánh xa một lúc', wet: false },
  LUA: { name: 'Lửa trại', cost: { TRE: 2, DAU: 1 }, hint: 'Đốt đống lửa giữa đồng: sáng, đỡ sợ, ma lai không dám xuống, nấu ăn được (E)', wet: false },
  PHAO: { name: 'Dây pháo đất', cost: { TRE: 1, DAU: 1 }, hint: 'Treo dây pháo: con nào lại gần là nổ đì đùng, hất văng cả đám xung quanh. Dùng một lần', wet: false },
  SUNG_BAY: { name: 'Súng bẫy', cost: { TRE: 1, SAT: 2 }, hint: 'Cột khẩu súng cũ chĩa theo hướng mình đứng nhìn: con nào đi ngang là tự bắn. Sáu phát', wet: false },
  HO: { name: 'Hố bẫy', cost: { TRE: 1 }, hint: 'Đào hố, gác que phủ lá: con nào bước lên là rớt xuống, kẹt sáu giây. Bốn lần thì sập', wet: false },
  MEO: { name: 'Ổ mèo', cost: { TRE: 1, DUA: 1 }, hint: 'Nuôi con mèo mướp: ban đêm nó đi bắt chuột đồng mò vô bếp', wet: false },
  CHOI: { name: 'Chòi canh', cost: { TRE: 4 }, hint: 'Leo lên (E) mà bắn: đạn bay xa hơn, Người Chìm không với tới, nhưng tụi nó phá chân chòi', wet: false },
  TUONG: { name: 'Tường đất', cost: { TRE: 2, SAT: 1 }, hint: 'Đắp bùn lên khung tre: chắc gấp ba rào tre, lửa không cháy được', wet: false },
  RAO: { name: 'Rào tre', cost: { TRE: 3 }, hint: 'Chắn đường, bắt chúng phải phá mới qua', wet: false },
  CHONG: { name: 'Hố chông', cost: { TRE: 2, SAT: 1 }, hint: 'Đâm chân cả bầy. Giấu dưới nước càng hiểm', wet: true },
  LUOI: { name: 'Lưới cá', cost: { TRE: 1, DUA: 1 }, hint: 'Sập xuống trùm cả đám, ghìm chặt vài giây', wet: true },
  LU_DAU: { name: 'Lu dầu', cost: { DAU: 2 }, hint: 'Đổ dầu loang. Một mồi lửa là cháy rực', wet: false },
  DEN: { name: 'Cột đèn', cost: { TRE: 1, DAU: 1 }, hint: 'Người Chìm sợ ánh sáng, đi chậm hẳn', wet: false },
  THAP: { name: 'Tháp súng', cost: { SAT: 3, TRE: 1 }, hint: 'Tự bắn suốt một khoảng đêm', wet: false },
  HOA_DANG: { name: 'Hoa đăng', cost: { DAU: 1, TRE: 1 }, hint: 'Thả xuống nước, trôi theo dòng soi sáng cả khúc sông', wet: true },
  TO_ONG: { name: 'Thùng ong', cost: { TRE: 2, DUA: 1 }, hint: 'Nuôi ong mật: mỗi sáng thu mật hồi máu, no bụng. Ban đêm ong chích Người Chìm lảng vảng gần thùng', wet: false },
  CHUONG: { name: 'Chuông lon', cost: { TRE: 1, SAT: 1 }, hint: 'Dây giăng ngang lối có treo lon: vấp phải là leng keng, cả đám quanh đó khựng lại. Treo lại sau sáu giây', wet: false },
  NOM: { name: 'Nơm tre', cost: { TRE: 2 }, hint: 'Úp nhốt con đầu tiên bước vô, giữ chặt tám giây. Ba lần là bung', wet: true },
  CAU_KHI: { name: 'Cầu khỉ', cost: { TRE: 4 }, hint: 'Đứng ở mé bờ mà bắc: cây cầu tre tự tìm bờ bên kia gần nhất, qua sông không cần ghe', wet: true },
  AO_CA: { name: 'Ao cá', cost: { TRE: 3 }, hint: 'Đào ao thả cá. Sáng nào cũng có cá đem vô bếp, cho ăn thì nhiều hơn. Đêm coi chừng dưới đáy ao', wet: false },
  DIEU: { name: 'Diều sáo', cost: { TRE: 2 }, hint: 'Thả diều có gắn sáo. Tiếng sáo vi vu làm ma lai không dám sà xuống quanh đây', wet: false },
  COT_SET: { name: 'Cột thu lôi', cost: { TRE: 2, SAT: 2 }, hint: 'Trời giông thì sét đánh vô đây. Cắm giữa nước hay giữa bầy là ăn trọn', wet: true },
  BU_NHIN: { name: 'Bù nhìn', cost: { TRE: 2, DUA: 1 }, hint: 'Dụ cả bầy xúm lại cấu xé. Đặt giữa vũng dầu hay hố chông', wet: true },
};

export interface ResNode {
  id: number;
  kind: Res;
  x: number;
  y: number;
  left: number;
  max: number;
  seed: number;
}

export interface Trap {
  id: number;
  kind: 'CHONG' | 'LUOI' | 'LU_DAU' | 'DEN' | 'BU_NHIN' | 'HOA_DANG' | 'COT_SET' | 'NOM' | 'DIEU' | 'AO_CA' | 'CAU_KHI' | 'CHUONG' | 'TO_ONG' | 'CHOI' | 'MEO' | 'HO' | 'LUA' | 'PHAO' | 'SUNG_BAY' | 'DEN_TROI' | 'MUOI' | 'LUOI_SONG' | 'HO_PHAP' | 'CHUONG_GIO' | 'LON';
  x: number;
  y: number;
  /** Spikes: seconds of stabbing left. Net: drops left. Jar: seconds until it crumbles. */
  life: number;
  maxLife: number;
  /** Net re-arm timer / snap animation */
  timer: number;
  snap: number;
  blood: number;
  /** Fish pond: fed today */
  fed?: boolean;
}

const snap = (v: number) => Math.round(v * 0.5) * 2;

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Village {
  res: Record<Res, number> = { TRE: 0, DAU: 0, SAT: 0, DUA: 0 };
  nodes: ResNode[] = [];
  traps: Trap[] = [];
  buildMode = false;
  charms: CharmId[] = [];
  selected: BuildKind = 'RAO';
  /** Fence orientation: false = along x, true = along y */
  rotated = false;
  private nextId = 1;

  reset() {
    this.res = { TRE: 4, DAU: 2, SAT: 1, DUA: 2 };
    this.nodes = [];
    this.traps = [];
    this.charms = [];
    this.buildMode = false;
    this.selected = 'RAO';
    this.rotated = false;
  }

  /** Scatter gatherable materials over the chapter; `free` rejects spots inside walls and houses */
  generate(delta: DeltaWorld, seed: number, free: (x: number, y: number) => boolean) {
    const rnd = mulberry(seed);
    const W = delta.worldW;
    const H = delta.worldH;
    const v = delta.village;
    const add = (kind: Res, x: number, y: number, max: number) =>
      this.nodes.push({ id: this.nextId++, kind, x: snap(x), y: snap(y), left: max, max, seed: Math.floor(rnd() * 1000) });
    const farFromOthers = (x: number, y: number, d: number) => this.nodes.every((n) => (n.x - x) ** 2 + (n.y - y) ** 2 > d * d);
    // Coconuts lie under the palms
    for (const p of delta.palms) {
      if (p.kind !== 'PALM' || rnd() < 0.75) continue;
      const x = p.x + (rnd() - 0.5) * 30;
      const y = p.y + 14;
      if (free(x, y)) add('DUA', x, y, 2);
    }
    const scatter = (kind: Res, count: number, lo: number, hi: number, max: number, minVillage: number) => {
      let tries = 0;
      let made = 0;
      while (made < count && tries++ < 3000) {
        const x = 120 + rnd() * (W - 240);
        const y = 200 + rnd() * (H - 300);
        const e = delta.elevationAt(x, y);
        if (e < lo || e > hi) continue;
        if (Math.hypot(x - v.x, y - v.y) < minVillage) continue;
        if (!free(x, y) || !farFromOthers(x, y, 110)) continue;
        add(kind, x, y, max);
        made++;
      }
    };
    scatter('TRE', 11, 0.56, 2, 3, 160); // bamboo clumps on high ground
    scatter('DAU', 6, 0.44, 0.56, 2, 140); // oil drums washed up along the banks
    scatter('SAT', 8, 0.14, 0.32, 2, 0); // scrap on the mud flats: only reachable at low tide
  }

  /** Dawn: picked-over spots fill up again */
  regrow() {
    for (const n of this.nodes) n.left = n.max;
  }

  nearestNode(x: number, y: number, r: number, usable: (n: ResNode) => boolean): ResNode | null {
    let best: ResNode | null = null;
    let bestD = r * r;
    for (const n of this.nodes) {
      if (n.left <= 0 || !usable(n)) continue;
      const d = (n.x - x) ** 2 + (n.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** Take from a node; returns how much was gathered */
  harvest(n: ResNode): number {
    if (n.left <= 0) return 0;
    n.left--;
    const amount = n.kind === 'TRE' ? 2 : 1;
    this.res[n.kind] += amount;
    return amount;
  }

  canAfford(k: BuildKind): boolean {
    const c = BLUEPRINTS[k].cost;
    return RES_ORDER.every((r) => this.res[r] >= (c[r] ?? 0));
  }

  pay(k: BuildKind) {
    const c = BLUEPRINTS[k].cost;
    for (const r of RES_ORDER) this.res[r] -= c[r] ?? 0;
  }

  /** A one-off pile to gather (storm-felled branches and the like) */
  addNode(kind: Res, x: number, y: number, amount: number) {
    this.nodes.push({ id: this.nextId++, kind, x: snap(x), y: snap(y), left: amount, max: amount, seed: Math.floor(Math.random() * 1000) });
  }

  addTrap(kind: Trap['kind'], x: number, y: number): Trap {
    const life = kind === 'HO_PHAP' ? 1e9 : kind === 'LUOI_SONG' ? 12 : kind === 'MUOI' ? 25 : kind === 'SUNG_BAY' ? 6 : kind === 'PHAO' ? 1 : kind === 'HO' ? 4 : kind === 'CHOI' ? 30 : kind === 'CHONG' ? 22 : kind === 'LUOI' || kind === 'NOM' ? 3 : kind === 'LU_DAU' ? 600 : kind === 'BU_NHIN' ? 140 : 1e9;
    const t: Trap = { id: this.nextId++, kind, x: snap(x), y: snap(y), life, maxLife: life, timer: 0, snap: 0, blood: 0 };
    this.traps.push(t);
    return t;
  }

  /** Light sources from lantern posts (for the lighting pass and the Người Chìm's fear of light) */
  lampLights(): { x: number; y: number }[] {
    return this.traps.filter((t) => t.kind === 'DEN' || t.kind === 'LUA').map((t) => ({ x: t.x, y: t.kind === 'LUA' ? t.y - 10 : t.y - 34 }));
  }

  // ------------------------------------------------------------------ drawing (world units, 2 per virtual px)

  renderNode(ctx: CanvasRenderingContext2D, n: ResNode, time: number, highlight: boolean, dry: boolean) {
    const x = n.x;
    const y = n.y;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + rx, y + ry, w, h);
    };
    ctx.save();
    if (n.left <= 0) ctx.globalAlpha = 0.45;
    r('rgba(10, 14, 8, 0.35)', -14, -2, 28, 4);
    switch (n.kind) {
      case 'TRE': {
        // Clump of bamboo: dark-outlined stalks with pale nodes, feathery leaf sprays on top
        const stalks = n.left <= 0 ? 0 : 6;
        for (let i = 0; i < stalks; i++) {
          const sx = -14 + i * 5;
          const h = 40 + ((n.seed + i * 7) % 4) * 8;
          const lean = (i - 2.5) * 0.08;
          const sway = Math.round(Math.sin(time * 1.3 + i + n.seed) * 1) * 2;
          for (let k = 0; k < h; k += 2) {
            const ox = Math.round((lean * k) / 2) * 2 + (k > h * 0.6 ? sway : 0);
            r('#24360f', sx + ox - 2, -k - 2, 8, 2);
            r(k % 12 === 10 ? '#d8d890' : i % 2 ? '#5e8a2a' : '#7aa83a', sx + ox, -k - 2, 4, 2);
          }
          const tx = sx + Math.round((lean * h) / 2) * 2 + sway;
          for (let l = 0; l < 3; l++) {
            const d = l % 2 ? 1 : -1;
            r('#24360f', tx + d * (4 + l * 3) - 4, -h + l * 6 - 2, 10, 4);
            r(l === 0 ? '#9ac84a' : '#5a9030', tx + d * (4 + l * 3) - 3, -h + l * 6 - 1, 8, 2);
          }
        }
        if (n.left <= 0) for (let i = 0; i < 4; i++) {
          r('#3a2a14', -12 + i * 7, -8, 6, 8);
          r('#d8c48a', -11 + i * 7, -8, 4, 2);
        }
        break;
      }
      case 'DAU': {
        // Rusted drum lying on its side, a dark slick leaking out
        r('rgba(20, 16, 24, 0.6)', 4, 0, 18, 4);
        r('#2a3a5a', -14, -16, 22, 16);
        r('#3e5a86', -14, -16, 22, 4);
        r('#8a4a22', -14, -8, 22, 2);
        r('#a86a30', -6, -14, 4, 12);
        r('#1a2438', 6, -16, 4, 16);
        r('#c8c0a8', -12, -12, 4, 4);
        break;
      }
      case 'SAT': {
        // Scrap heap: bent sheet metal, a gear and pipe
        r('#4a4a50', -14, -8, 18, 8);
        r('#6a6a72', -12, -10, 14, 4);
        r('#8a5a3a', 2, -12, 12, 4);
        r('#3a3a40', 4, -8, 10, 8);
        r('#9a9aa2', -8, -14, 8, 2);
        r('#7a7a82', 8, -16, 6, 6);
        r('#4a4a50', 10, -14, 2, 2);
        break;
      }
      case 'DUA': {
        // A few green and brown coconuts in the grass
        const k = n.left;
        if (k >= 1) {
          r('#5a8a2a', -10, -10, 10, 10);
          r('#7aaa3a', -10, -10, 4, 4);
        }
        if (k >= 2) {
          r('#7a5a2a', 0, -8, 10, 8);
          r('#9a7a3a', 0, -8, 4, 2);
        }
        if (k <= 0) r('#6a5a3a', -6, -4, 10, 4); // husks
        break;
      }
    }
    if (n.kind === 'SAT' && !dry) {
      r('rgba(120, 170, 190, 0.5)', -16, -6, 32, 6); // under water
    }
    if (highlight && n.left > 0) {
      const b = Math.floor(time * 4) % 2 ? 2 : 0;
      ctx.fillStyle = '#fff0a0';
      ctx.fillRect(x - 2, y - 52 - b, 4, 4);
      ctx.fillRect(x - 6, y - 48 - b, 12, 2);
    }
    ctx.restore();
  }

  renderTrap(ctx: CanvasRenderingContext2D, t: Trap, time: number, night: boolean) {
    const x = t.x;
    const y = t.y;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + rx, y + ry, w, h);
    };
    switch (t.kind) {
      case 'CHONG': {
        r('rgba(40, 26, 12, 0.6)', -22, -6, 44, 12);
        const worn = 1 - t.life / t.maxLife;
        for (let i = 0; i < 7; i++) {
          const sx = -18 + i * 6;
          const sy = (i % 2) * 4 - 2;
          const h = Math.max(4, 14 - Math.round(worn * 8) - (i % 3) * 2);
          r('#a88a4a', sx, sy - h, 2, h);
          r('#d8c48a', sx, sy - h, 2, 2);
          if (t.blood > 0 && i % 2 === 0) r('#7a1e1e', sx, sy - h + 2, 2, 4);
        }
        break;
      }
      case 'LUOI': {
        if (t.snap > 0) {
          // Net thrown up over the catch
          const h = Math.round(Math.sin((1 - t.snap) * Math.PI) * 20);
          ctx.fillStyle = 'rgba(200, 180, 130, 0.8)';
          for (let i = -30; i <= 30; i += 6) ctx.fillRect(x + i, y - 30 - h, 2, 32);
          for (let j = -30; j <= 2; j += 6) ctx.fillRect(x - 30, y + j - h, 62, 2);
        } else {
          const armed = t.timer <= 0;
          ctx.fillStyle = armed ? 'rgba(200, 180, 130, 0.55)' : 'rgba(150, 130, 90, 0.35)';
          for (let i = -24; i <= 24; i += 6) ctx.fillRect(x + i, y - 12, 2, 24);
          for (let j = -12; j <= 12; j += 6) ctx.fillRect(x - 24, y + j, 50, 2);
          r('#e8d070', -26, -14, 4, 4); // floats
          r('#e8d070', 22, -14, 4, 4);
          r('#e8d070', -26, 12, 4, 4);
          r('#e8d070', 22, 12, 4, 4);
        }
        for (let i = 0; i < t.life; i++) r('#c8a050', -6 + i * 6, 18, 4, 2);
        break;
      }
      case 'LU_DAU': {
        // Toppled clay jar
        r('#5a3418', -12, -14, 20, 14);
        r('#8a5428', -12, -14, 20, 4);
        r('#3a2210', 8, -10, 6, 8);
        r('#a86a34', -10, -12, 4, 8);
        break;
      }
      case 'HOA_DANG':
        drawLotusLantern(ctx, x, y, time);
        break;
      case 'BU_NHIN': {
        // Straw scarecrow in a torn shirt and a nón lá; it shakes while being torn at
        const hurt = 1 - t.life / t.maxLife;
        const sh = t.timer > 0 ? Math.round(Math.sin(time * 40) * 1) * 2 : 0;
        r('rgba(10, 8, 4, 0.4)', -10, -2, 20, 4);
        r('#6a4a24', -2 + sh, -40, 4, 40);
        r('#c8a858', -16 + sh, -32, 32, 4);
        r('#e8cc78', -18 + sh, -34, 4, 6);
        r('#e8cc78', 14 + sh, -34, 4, 6);
        r(hurt > 0.5 ? '#5a3a30' : '#8a3a2a', -8 + sh, -32, 16, 16);
        r('#6a2a1e', 2 + sh, -26, 6, 10);
        r('#e8cc78', -6 + sh, -16, 4, 6);
        r('#d8b868', -6 + sh, -42, 12, 10);
        r('#1a1008', -2 + sh, -38, 2, 2);
        r('#1a1008', 2 + sh, -38, 2, 2);
        r('#e2cf96', -12 + sh, -44, 24, 2);
        r('#e2cf96', -8 + sh, -46, 16, 2);
        r('#e2cf96', -4 + sh, -48, 8, 2);
        r('#060606', -12, -54, 24, 4);
        r('#d8a050', -12, -54, Math.round((24 * t.life) / t.maxLife / 2) * 2, 4);
        break;
      }
      case 'LON': {
        // two stakes with a cord strung between them, hung with old tin cans that jangle when touched
        const jig = t.timer > 18 ? Math.round(Math.sin(time * 40) * 2) : 0;
        r('#5a3a1e', -30, -22, 3, 22);
        r('#5a3a1e', 27, -22, 3, 22);
        r('#c8b890', -28, -18, 56, 1);
        for (let k = 0; k < 5; k++) {
          const sw = Math.round(Math.sin(time * 2 + k) * 1) + jig;
          r('#3a2a14', -22 + k * 11 + sw, -17, 1, 4);
          r(k % 2 ? '#a8a8a0' : '#c87a4a', -24 + k * 11 + sw, -13, 6, 7);
          r('#e8e8e0', -24 + k * 11 + sw, -13, 2, 7);
        }
        break;
      }
      case 'CHUONG_GIO': {
        // a post with a crossbar hung with bamboo tubes and shells that swing in the wind
        r('#5a3a1e', -2, -44, 4, 44);
        r('#6a4a24', -14, -44, 28, 3);
        for (let k = 0; k < 5; k++) {
          const sw = Math.round(Math.sin(time * 3 + k * 1.3) * 2);
          r('#3a2410', -12 + k * 6 + sw, -41, 1, 6);
          r(k % 2 ? '#c8b070' : '#e8e0d0', -13 + k * 6 + sw, -35, 4, 8 + (k % 3) * 2);
        }
        break;
      }
      case 'LUOI_SONG': {
        // floats on a line between two poles, the mesh hanging below the surface
        r('#5a3a1e', -30, -26, 3, 26);
        r('#5a3a1e', 27, -26, 3, 26);
        r('#d8c8a0', -28, -22, 56, 2);
        for (let k = 0; k < 7; k++) r('#e8d060', -26 + k * 8, -24, 4, 3);
        for (let yy = -18; yy < 0; yy += 4) for (let xx = -26; xx < 26; xx += 6) r('rgba(220, 210, 180, 0.5)', xx + ((yy / 4) % 2 ? 3 : 0), yy, 2, 2);
        if (t.timer > 0) r('rgba(40, 60, 50, 0.6)', -8, -14, 16, 10);
        break;
      }
      case 'HO_PHAP': {
        // a weathered stone guardian with a raised mace on a plinth; its eyes glow when ready at night
        r('rgba(10, 8, 6, 0.4)', -18, -2, 36, 6);
        r('#5a5650', -16, -12, 32, 12);
        r('#7a766e', -16, -12, 32, 3);
        r('#3a3834', -12, -52, 24, 40);
        r('#8a867c', -10, -50, 20, 36);
        r('#a8a498', -10, -50, 6, 36);
        r('#8a867c', -8, -66, 16, 16);
        r('#3a3834', -6, -58, 4, 2);
        r('#3a3834', 2, -58, 4, 2);
        if (t.timer <= 0) {
          r('#ffd040', -6, -60, 4, 2);
          r('#ffd040', 2, -60, 4, 2);
        }
        r('#6a665e', 10, -72, 6, 30);
        r('#8a867c', 6, -80, 14, 10);
        r('#4a4842', -12, -70, 24, 4);
        break;
      }
      case 'MUOI': {
        // a dotted white line of coarse salt (along or across, as it was laid)
        const rot = t.blood === 1;
        const n = Math.max(2, Math.round(10 * (t.life / t.maxLife)));
        for (let k = 0; k < n; k++) {
          const o = -36 + k * 8;
          r(k % 2 ? '#e8e8e0' : '#ffffff', rot ? -2 : o, rot ? o : -2, 4, 2);
          r('#c8c8c0', rot ? 0 : o + 2, rot ? o + 2 : 0, 2, 2);
        }
        break;
      }
      case 'DEN_TROI': {
        // a paper lantern tethered to a stake, waiting for dusk
        r('#5a3a1e', -1, -16, 2, 16);
        r('#3a2410', -8, -34, 16, 18);
        r('#f0e0b8', -6, -32, 12, 14);
        r('#e8c888', -6, -32, 4, 14);
        r('#c8281e', -6, -20, 12, 2);
        break;
      }
      case 'LUA': {
        // a ring of stones with crossed logs and dancing flames
        r('rgba(10, 8, 4, 0.4)', -16, -2, 32, 6);
        for (let k = 0; k < 8; k++) r(k % 2 ? '#6a6258' : '#8a8274', -16 + k * 4, -4, 4, 4);
        r('#4a2a14', -12, -8, 24, 4);
        r('#5a3418', -8, -10, 16, 4);
        const fl = Math.floor(time * 10) % 3;
        r('#c8401a', -8, -16 - fl, 16, 8);
        r('#f08a2a', -6, -22 + fl, 12, 10);
        r('#ffd060', -4, -26 - fl, 8, 8);
        r('#fff0c0', -2, -22, 4, 4);
        break;
      }
      case 'PHAO': {
        // a bamboo pole with a long red string of firecrackers; just a burnt stub once it has gone off
        r('#5a3a1e', -2, -40, 4, 40);
        if (t.life > 0) {
          for (let k = 0; k < 8; k++) {
            r('#c8281e', 2 + (k % 2) * 4, -38 + k * 4, 4, 4);
            r('#e8c050', 2 + (k % 2) * 4, -38 + k * 4, 4, 1);
          }
        } else r('#2a2a2a', 2, -38, 6, 6);
        break;
      }
      case 'SUNG_BAY': {
        // an old rifle lashed on a forked stake, pointing where it was set; a cord trailing out
        const dx = Math.round(Math.cos(t.blood) * 2) * 2;
        const dy = Math.round(Math.sin(t.blood) * 2) * 2;
        r('rgba(10, 8, 4, 0.35)', -12, -2, 24, 4);
        r('#5a3a1e', -2, -20, 4, 20);
        r('#5a3a1e', -6, -24, 4, 6);
        r('#5a3a1e', 2, -24, 4, 6);
        for (let k = 0; k < 7; k++) r(k > 4 ? '#6a6a72' : '#4a2e14', -2 + dx * k * 0.8, -24 + dy * k * 0.5, 4, 3);
        if (t.snap > 0) r('#ffe080', -2 + dx * 6, -26 + dy * 3, 6, 6);
        for (let k = 0; k < t.life; k++) r('#e8c050', -10 + k * 3, -30, 2, 2);
        break;
      }
      case 'HO': {
        // armed: a mat of sticks and leaves; sprung: an open dark hole with something clawing in it
        if (t.timer > 0) {
          r('#1a1008', -18, -6, 36, 12);
          r('#0a0604', -14, -4, 28, 8);
          r('#3a2a1a', -18, -6, 36, 2);
          const claw = Math.round(Math.sin(time * 20)) * 2;
          r('#4a5a48', -4 + claw, -8, 4, 4);
          r('#4a5a48', 4 - claw, -8, 4, 4);
        } else {
          r('#5a4228', -18, -6, 36, 12);
          for (let k = 0; k < 7; k++) r(k % 2 ? '#4a6a2a' : '#6a8a3a', -16 + k * 5, -6 + (k % 3) * 3, 6, 4);
          r('#8a6a34', -18, -2, 36, 2);
        }
        break;
      }
      case 'MEO': {
        // a woven basket bed under a little thatch lean-to
        r('rgba(10, 8, 4, 0.35)', -14, -2, 28, 4);
        r('#6a4a24', -12, -10, 24, 10);
        r('#a8884a', -10, -10, 20, 6);
        r('#c8a868', -10, -10, 20, 2);
        r('#5a3a1e', -14, -26, 2, 16);
        r('#5a3a1e', 12, -26, 2, 16);
        r('#b89858', -16, -28, 32, 4);
        break;
      }
      case 'CHOI': {
        // four bamboo legs with cross braces, a plank deck and a thatch roof; shakes when battered
        const sh = t.timer > 0 ? Math.round(Math.sin(time * 40)) * 2 : 0;
        r('rgba(10, 8, 4, 0.4)', -26, -2, 52, 6);
        for (const lx of [-22, 18]) {
          r('#5a3a1e', lx + sh, -64, 4, 64);
          r('#8a6a34', lx + sh, -64, 2, 64);
        }
        for (let k = 0; k < 6; k++) {
          r('#6a4a24', -20 + k * 7 + sh, -12 - k * 8, 4, 2);
          r('#6a4a24', 16 - k * 7 + sh, -12 - k * 8, 4, 2);
        }
        r('#3a2410', -28 + sh, -68, 56, 6);
        r('#a8884a', -26 + sh, -68, 52, 4);
        r('#5a3a1e', -26 + sh, -98, 4, 30);
        r('#5a3a1e', 22 + sh, -98, 4, 30);
        for (let k = 0; k < 6; k++) r(k % 2 ? '#b89858' : '#c8a868', -32 + k * 2 + sh, -104 + k * 2, 64 - k * 4, 2);
        r('#3a2410', -12, -64, 4, 64);
        for (let k = 0; k < 8; k++) r('#6a4a24', -14, -8 - k * 8, 8, 2);
        if (t.life < t.maxLife) {
          r('#060606', -20, -112, 40, 3);
          r('#d8a050', -20, -112, Math.round((40 * t.life) / t.maxLife / 2) * 2, 3);
        }
        break;
      }
      case 'TO_ONG': {
        // a wooden hive box on a stake under a little thatch roof, bees drifting round it
        r('rgba(10, 8, 4, 0.35)', -14, -2, 28, 4);
        r('#5a3a1e', -2, -20, 4, 20);
        r('#3a2410', -14, -40, 28, 22);
        r('#a87a40', -12, -38, 24, 18);
        r('#c89a58', -12, -38, 24, 4);
        r('#6a4a24', -12, -30, 24, 2);
        r('#1a1008', -4, -24, 8, 2);
        r('#c8a050', -18, -46, 36, 6);
        r('#e2cf96', -16, -46, 32, 2);
        for (let k = 0; k < 6; k++) {
          const a = time * (3 + (k % 3)) + k * 1.1;
          r(k % 2 ? '#1a1008' : '#e8c020', Math.round((Math.cos(a) * 20) / 2) * 2, Math.round((-30 + Math.sin(a * 1.3) * 14) / 2) * 2, 2, 2);
        }
        break;
      }
      case 'CHUONG': {
        // two stakes with a cord strung low between them, tin cans hanging; they swing when tripped
        const ring = t.timer > 0 ? Math.round(Math.sin(time * 40) * 2) : 0;
        r('rgba(10, 8, 4, 0.35)', -26, -2, 52, 4);
        r('#5a3a1e', -24, -18, 4, 18);
        r('#5a3a1e', 20, -18, 4, 18);
        r('#d8c8a0', -22, -14 + (t.timer > 0 ? 2 : 0), 44, 2);
        for (let k = 0; k < 4; k++) {
          const cx = -16 + k * 10 + (k % 2 ? ring : -ring);
          r('#8a8a90', cx, -12, 6, 8);
          r('#c8c8d0', cx, -12, 2, 8);
          r('#3a3a40', cx, -4, 6, 2);
        }
        break;
      }
      case 'NOM': {
        // A bell-shaped bamboo nơm. Armed, it is propped up on a stick; sprung, it sits over its catch.
        const down = t.timer > 0;
        const lift = down ? 0 : 10;
        r('rgba(10, 8, 4, 0.4)', -16, -2, 32, 4);
        if (!down) r('#5a3a1e', 8, -12, 2, 12); // prop stick
        // Bell shape: narrow open top widening to the rim, slats every 4 px and a woven band
        for (let yy = 0; yy < 28; yy += 2) {
          const half = Math.round((6 + yy * 0.42) / 2) * 2;
          const y = -30 - lift + yy;
          r('#3a2410', -half - 2, y, 2, 2);
          r('#3a2410', half, y, 2, 2);
          for (let x = -half; x < half; x += 4) r(down ? '#c8a860' : '#a8884a', x, y, 2, 2);
          if (yy === 12 || yy === 22) r('#6a4a24', -half, y, half * 2, 2);
        }
        r('#e8d090', -4, -34 - lift, 8, 4); // open top where you reach in
        r('#5a3a1e', -4, -34 - lift, 8, 2);
        if (down) {
          const shake = Math.round(Math.sin(time * 30) * 1) * 2;
          r('rgba(40, 60, 50, 0.6)', -8 + shake, -18, 16, 14); // something thrashing inside
        }
        for (let i = 0; i < t.life; i++) r('#c8a050', -6 + i * 6, 6, 4, 2);
        break;
      }
      case 'CAU_KHI': {
        // preview: a short bamboo span with a hand rail
        r('#8a6a34', -34, -4, 68, 4);
        r('#c8a050', -34, -4, 68, 2);
        r('#6a5028', -34, -20, 68, 2);
        for (let x = -30; x <= 30; x += 20) r('#5a4424', x, -20, 2, 20);
        break;
      }
      case 'AO_CA': {
        // a little dug pond: muddy rim, dark water, fish rings, a bamboo feeding pole
        r('#5a4430', -34, -16, 68, 34);
        r('#2e4a48', -30, -12, 60, 26);
        r('#3e6a64', -30, -12, 60, 4);
        r('#8ab0a4', -24, -10, 20, 2);
        for (let k = 0; k < 3; k++) {
          const ph = (time * 0.8 + k * 0.37) % 1;
          const rr = Math.round(2 + ph * 8);
          r('rgba(200, 230, 220, 0.5)', -16 + k * 14 - rr, 2 - k * 4, rr * 2, 2);
        }
        if (t.fed) r('#e8d07a', -6, -2, 4, 2);
        r('#8a6a34', 30, -30, 2, 30);
        break;
      }
      case 'DIEU': {
        // a tall bamboo pole, a long string and a diamond kite with a tail, riding the wind
        r('rgba(10, 8, 4, 0.4)', -6, -2, 12, 4);
        r('#8a6a34', -2, -70, 4, 70);
        r('#c8a050', -2, -70, 2, 70);
        const kx = 40 + Math.round(Math.sin(time * 0.7) * 8);
        const ky = -170 + Math.round(Math.sin(time * 1.1) * 6);
        for (let k = 0; k <= 20; k++) r('rgba(240, 230, 200, 0.7)', Math.round((kx * k) / 20 / 2) * 2, Math.round((-70 + ((ky + 70) * k) / 20 + Math.sin((k / 20) * Math.PI) * 14) / 2) * 2, 2, 2);
        r('#d84a3a', kx - 2, ky - 10, 4, 20);
        r('#d84a3a', kx - 8, ky - 2, 16, 4);
        r('#f2c04a', kx - 6, ky - 6, 12, 2);
        r('#f2c04a', kx - 6, ky + 4, 12, 2);
        for (let k = 0; k < 6; k++) r(k % 2 ? '#f2e0b0' : '#3a7ac8', kx - 1 + Math.round(Math.sin(time * 3 + k) * 3), ky + 10 + k * 4, 2, 4);
        break;
      }
      case 'COT_SET': {
        // A tall bamboo pole lashed with copper wire, an iron spike on top; it glows right after a strike
        const hot = t.timer > 0;
        r('rgba(10, 8, 4, 0.4)', -6, -2, 12, 4);
        r('#6a7a32', -2, -60, 4, 60);
        r('#9aaa4a', -2, -60, 2, 60);
        for (let y = -56; y < -4; y += 6) r(hot ? '#ffe0a0' : '#c87a3a', -4, y, 8, 2);
        r('#3a3a42', -2, -70, 4, 10);
        r(hot ? '#ffffff' : '#8a8a92', 0, -72, 2, 4);
        if (hot) {
          r('rgba(200, 230, 255, 0.6)', -8, -76, 16, 4);
          r('#bde8ff', -10 + Math.round(Math.sin(time * 40) * 2) * 2, -40, 4, 2);
          r('#bde8ff', 6 - Math.round(Math.sin(time * 33) * 2) * 2, -24, 4, 2);
        }
        break;
      }
      case 'DEN': {
        // Bamboo pole with a red paper lantern
        r('rgba(10, 8, 4, 0.4)', -6, -2, 12, 4);
        r('#8a6a34', -2, -44, 4, 44);
        r('#c8a050', -2, -44, 2, 44);
        r('#6a4a24', -8, -46, 16, 2);
        const sw = Math.round(Math.sin(time * 2 + t.id) * 1) * 2;
        r('#3a2010', 4 + sw, -44, 2, 6);
        r('#b8281e', 0 + sw, -38, 12, 14);
        r('#e8483a', 2 + sw, -36, 4, 10);
        r(night ? '#ffd27a' : '#d8a050', 4 + sw, -32, 4, 4);
        r('#2a1a10', 2 + sw, -40, 8, 2);
        r('#2a1a10', 2 + sw, -24, 8, 2);
        break;
      }
    }
  }

  /** Bamboo fence for a built barricade (x, y, w, h = its collision box) */
  /** A mud wall: rammed earth over a bamboo frame, straw sticking out, cracks as it is battered */
  static renderMudWall(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const W = Math.round(w / 2) * 2;
    const H = Math.max(Math.round(h / 2) * 2, 8);
    const top = Y - 30;
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X + 2, Y + H, W, 4);
    ctx.fillStyle = '#2a1a0e';
    ctx.fillRect(X - 2, top - 2, W + 4, H + 32);
    ctx.fillStyle = '#7a5a36';
    ctx.fillRect(X, top, W, H + 28);
    ctx.fillStyle = '#9a7448';
    ctx.fillRect(X, top, W, 4);
    ctx.fillStyle = '#5a3e22';
    ctx.fillRect(X, top + H + 22, W, 6);
    // straw flecks and trowel marks
    for (let k = 4; k < W - 4; k += 10) {
      ctx.fillStyle = '#c8b070';
      ctx.fillRect(X + k, top + 6 + ((k * 7) % 14), 4, 2);
      ctx.fillStyle = '#6a4a2a';
      ctx.fillRect(X + k + 4, top + 12 + ((k * 3) % 10), 2, 6);
    }
    // cracks open up as it takes damage
    if (hp < 0.7) {
      ctx.fillStyle = '#2a1a0e';
      for (let k = 8; k < W - 8; k += 22) {
        ctx.fillRect(X + k, top + 4, 2, 10);
        ctx.fillRect(X + k + 2, top + 12, 2, 8);
        if (hp < 0.35) ctx.fillRect(X + k + 4, top + 18, 2, 10);
      }
    }
  }

  static renderFence(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number) {
    x = snap(x);
    y = snap(y);
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(x, y + h - 2, w, 6);
    if (w >= h) {
      const top = y + h - 30;
      for (let px = x; px < x + w; px += 6) {
        const tip = (px >> 1) % 3 === 0 ? 4 : 0;
        ctx.fillStyle = '#7a6a34';
        ctx.fillRect(px, top - tip, 6, h + 30 - h + tip);
        ctx.fillStyle = hp > 0.5 ? '#b8a05a' : '#8a7a44';
        ctx.fillRect(px, top - tip, 4, 26 + tip);
        ctx.fillStyle = '#d8c88a';
        ctx.fillRect(px, top - tip, 4, 2);
      }
      ctx.fillStyle = '#5a4424';
      ctx.fillRect(x - 2, top + 8, w + 4, 4);
      ctx.fillRect(x - 2, top + 18, w + 4, 4);
      if (hp < 0.5)
        for (let px = x + 8; px < x + w; px += 22) {
          ctx.fillStyle = '#3a2a14';
          ctx.fillRect(px, top + 4, 4, 18);
        }
    } else {
      for (let py = y; py < y + h; py += 8) {
        ctx.fillStyle = '#7a6a34';
        ctx.fillRect(x + w / 2 - 4, py - 26, 8, 28);
        ctx.fillStyle = hp > 0.5 ? '#b8a05a' : '#8a7a44';
        ctx.fillRect(x + w / 2 - 4, py - 26, 6, 26);
        ctx.fillStyle = '#d8c88a';
        ctx.fillRect(x + w / 2 - 4, py - 26, 6, 2);
      }
      ctx.fillStyle = '#5a4424';
      ctx.fillRect(x + w / 2 - 6, y - 18, 12, h);
    }
  }

  /** Fence box for a placement at (x, y) */
  fenceBox(x: number, y: number): { x: number; y: number; w: number; h: number } {
    return this.rotated ? { x: snap(x - 8), y: snap(y - 36), w: 16, h: 72 } : { x: snap(x - 40), y: snap(y - 8), w: 80, h: 16 };
  }

  /** Translucent preview of the selected blueprint; red when it can't go there */
  renderGhost(ctx: CanvasRenderingContext2D, x: number, y: number, ok: boolean, time: number) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.15 * Math.sin(time * 6);
    const k = this.selected;
    if (k === 'RAO') {
      const b = this.fenceBox(x, y);
      Village.renderFence(ctx, b.x, b.y, b.w, b.h, 1);
    } else if (k === 'MUOI') {
      const b = this.fenceBox(x, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b.x, b.y + b.h / 2 - 1, b.w, 2);
    } else if (k === 'TUONG') {
      const b = this.fenceBox(x, y);
      Village.renderMudWall(ctx, b.x, b.y, b.w, b.h, 1);
    } else if (k === 'THAP') {
      ctx.fillStyle = '#5a5a62';
      ctx.fillRect(snap(x) - 12, snap(y) - 24, 24, 24);
      ctx.fillStyle = '#8a6a34';
      ctx.fillRect(snap(x) - 2, snap(y) - 34, 20, 6);
    } else {
      const fake: Trap = { id: 0, kind: k, x: snap(x), y: snap(y), life: k === 'LUOI' ? 3 : 1, maxLife: 1, timer: 0, snap: 0, blood: 0 };
      this.renderTrap(ctx, fake, time, false);
    }
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = ok ? '#8af0a0' : '#ff6a5a';
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + time;
      ctx.fillRect(snap(x + Math.cos(a) * 30) - 1, snap(y + Math.sin(a) * 16) - 1, 2, 2);
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ small pixel icons for the HUD (8x8)

const ICON_ROWS: Record<Res, string[]> = {
  TRE: ['..g.g...', '..g.g.l.', '..y.y.g.', '..g.g.g.', '..g.y.g.', '..y.g.y.', '..g.g.g.', '..g.g.g.'],
  DAU: ['.bbbbbb.', '.BBBBBB.', '.bbbbbb.', '.rrrrrr.', '.bbbbbb.', '.bbbbbb.', '.BBBBBB.', '........'],
  SAT: ['.....ww.', '....wsw.', '..sss.w.', '.sssss..', 'ssrsss..', 'sssss...', '.sss....', '........'],
  DUA: ['........', '..GGG...', '.GGLGG..', '.GGGGGG.', '.GGGGGG.', '..GGGG..', '........', '........'],
};
const ICON_COL: Record<string, string> = {
  g: '#8ab448', l: '#5a8a2a', y: '#d8d07a', b: '#2a3a5a', B: '#4a6a98', r: '#a86a30',
  s: '#7a7a82', w: '#b8b8c0', G: '#5a8a2a', L: '#9aca5a',
};

export function drawResIcon(ctx: CanvasRenderingContext2D, res: Res, x: number, y: number, px: number) {
  const rows = ICON_ROWS[res];
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      const c = rows[j][i];
      if (c === '.') continue;
      ctx.fillStyle = ICON_COL[c];
      ctx.fillRect(Math.round(x + i * px), Math.round(y + j * px), Math.ceil(px), Math.ceil(px));
    }
}

// ------------------------------------------------------------------ bùa: charms that bend the rules

export type CharmId = 'DOM_DOM' | 'RANG_CA_SAU' | 'NOI_DONG' | 'VAY_CA_TRE' | 'CHUONG_DONG' | 'ONG_THOI_LUA' | 'HAT_SEN' | 'LUOI_CAU';

export const CHARMS: Record<CharmId, { name: string; desc: string; color: string }> = {
  DOM_DOM: { name: 'Lọ Đom Đóm', desc: 'Người Chìm gục xuống thả ra một đốm sáng, cả bầy quanh đó lết chậm hẳn.', color: '#d8f070' },
  RANG_CA_SAU: { name: 'Răng Cá Sấu', desc: 'Lướt xuyên qua bầy là cắn phập mỗi con một nhát.', color: '#e8e0c8' },
  NOI_DONG: { name: 'Nồi Đồng Của Ngoại', desc: 'Đứng dưới nước là vết thương tự lành dần.', color: '#d89a4a' },
  VAY_CA_TRE: { name: 'Vảy Cá Trê', desc: 'Sét không giật được bạn. Bắn trúng con đứng dưới nước thì điện lan ra cả đám.', color: '#7ac8e8' },
  CHUONG_DONG: { name: 'Chuông Đồng Miếu', desc: 'Cứ mười hai con gục, chuông tự ngân, choáng hết bầy xung quanh.', color: '#e8c04a' },
  ONG_THOI_LUA: { name: 'Ống Thổi Lửa', desc: 'Đạn bay ngang vũng dầu là châm lửa luôn.', color: '#ff8a4a' },
  HAT_SEN: { name: 'Hạt Sen Khô', desc: 'Thêm 30 máu tối đa. Mỗi sáng hồi đầy máu.', color: '#f0c0c8' },
  LUOI_CAU: { name: 'Lưỡi Câu Ông Năm', desc: 'Người Chìm gục hay rớt lại tre, sắt, có khi cả trái dừa.', color: '#c8c8d0' },
};
export const CHARM_ORDER = Object.keys(CHARMS) as CharmId[];

/** Little 6x6 glyph for a charm (HUD) */
export function drawCharmIcon(ctx: CanvasRenderingContext2D, id: CharmId, x: number, y: number, px: number) {
  const c = CHARMS[id].color;
  const dark = '#2a1a0e';
  const cells: Record<CharmId, string[]> = {
    DOM_DOM: ['.dddd.', 'dccccd', 'dc.c.d', 'dc.c.d', 'dccccd', '.dddd.'],
    RANG_CA_SAU: ['c.....', 'cc....', 'ccc...', '.ccc..', '..ccc.', '...ddd'],
    NOI_DONG: ['......', 'dccccd', 'cccccc', 'cccccc', '.cccc.', '.d..d.'],
    VAY_CA_TRE: ['..cc..', '.cddc.', 'cdccdc', 'cdccdc', '.cddc.', '..cc..'],
    CHUONG_DONG: ['..dd..', '.cccc.', '.cccc.', 'cccccc', 'dddddd', '..cc..'],
    ONG_THOI_LUA: ['....c.', '...cc.', '..dd..', '.dd...', 'dd....', 'd.....'],
    HAT_SEN: ['......', '.cccc.', 'cdccdc', 'cccccc', 'cdccdc', '.cccc.'],
    LUOI_CAU: ['..dd..', '...c..', '...c..', 'c..c..', 'cc.c..', '.ccc..'],
  };
  cells[id].forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'd' ? dark : c;
      ctx.fillRect(Math.round(x + i * px), Math.round(y + j * px), Math.ceil(px), Math.ceil(px));
    })
  );
}
