// The village kit for the river chapters: materials gathered by day (bamboo, oil, scrap, coconuts),
// the build mode that turns them into defences (bamboo fences, spike pits, fishing-net snares, oil
// spills, lantern posts, home-made gun towers) and the drawing of all of it.
// Game owns the rules that touch other systems (zombie damage, chemistry, light); this file holds state.

import type { DeltaWorld } from './delta_world';
import { drawLotusLantern } from './drift';
import * as TS from './trap_sprites';
import { bake, blit, type Pix } from './sprite_kit';

export type Res = 'TRE' | 'DAU' | 'SAT' | 'DUA';
export const RES_ORDER: Res[] = ['TRE', 'DAU', 'SAT', 'DUA'];
export const RES_NAME: Record<Res, string> = { TRE: 'Tre', DAU: 'Dầu', SAT: 'Sắt vụn', DUA: 'Dừa' };

export type BuildKind = 'RAO' | 'CHONG' | 'LUOI' | 'LU_DAU' | 'DEN' | 'THAP' | 'BU_NHIN' | 'HOA_DANG' | 'COT_SET' | 'NOM' | 'DIEU' | 'AO_CA' | 'CAU_KHI' | 'CHUONG' | 'TO_ONG' | 'TUONG' | 'CHOI' | 'MEO' | 'HO' | 'LUA' | 'PHAO' | 'SUNG_BAY' | 'DEN_TROI' | 'MUOI' | 'LUOI_SONG' | 'HO_PHAP' | 'CHUONG_GIO' | 'LON' | 'TUONG_DA' | 'NHA_DAN' | 'KHO' | 'GIENG';
export const BUILD_ORDER: BuildKind[] = ['RAO', 'CHONG', 'LUOI', 'LU_DAU', 'DEN', 'THAP', 'BU_NHIN', 'HOA_DANG', 'COT_SET', 'NOM', 'DIEU', 'AO_CA', 'CAU_KHI', 'CHUONG', 'TO_ONG', 'TUONG', 'CHOI', 'MEO', 'HO', 'LUA', 'PHAO', 'SUNG_BAY', 'DEN_TROI', 'MUOI', 'LUOI_SONG', 'HO_PHAP', 'CHUONG_GIO', 'LON', 'TUONG_DA', 'NHA_DAN', 'KHO', 'GIENG'];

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
  HO_PHAP: { name: 'Tượng Hộ Pháp', cost: { TRE: 4, SAT: 4 }, hint: 'Tượng đá giữ cổng làng: mỗi đêm giáng một đòn sấm sét vô con Người Chìm đầu tiên lại gần', wet: false },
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
  THAP: { name: 'Tháp súng', cost: { SAT: 3, TRE: 1 }, hint: 'Tự bắn suốt đêm, chừng nào còn đứng', wet: false },
  HOA_DANG: { name: 'Hoa đăng', cost: { DAU: 1, TRE: 1 }, hint: 'Thả xuống nước, trôi theo dòng soi sáng cả khúc sông', wet: true },
  TO_ONG: { name: 'Thùng ong', cost: { TRE: 2, DUA: 1 }, hint: 'Nuôi ong mật: mỗi sáng thu mật hồi máu, no bụng. Ban đêm ong chích Người Chìm lảng vảng gần thùng', wet: false },
  CHUONG: { name: 'Chuông lon', cost: { TRE: 1, SAT: 1 }, hint: 'Dây giăng ngang lối có treo lon: vấp phải là leng keng, cả đám quanh đó khựng lại. Treo lại sau sáu giây', wet: false },
  NOM: { name: 'Nơm tre', cost: { TRE: 2 }, hint: 'Úp nhốt con đầu tiên bước vô, giữ chặt tám giây. Ba lần là bung', wet: true },
  CAU_KHI: { name: 'Cầu khỉ', cost: { TRE: 4 }, hint: 'Đứng ở mé bờ mà bắc: cây cầu tre tự tìm bờ bên kia gần nhất, qua sông không cần ghe', wet: true },
  AO_CA: { name: 'Ao cá', cost: { TRE: 3 }, hint: 'Đào ao thả cá. Sáng nào cũng có cá đem vô bếp, cho ăn thì nhiều hơn. Đêm coi chừng dưới đáy ao', wet: false },
  DIEU: { name: 'Diều sáo', cost: { TRE: 2 }, hint: 'Thả diều có gắn sáo. Tiếng sáo vi vu làm ma lai không dám sà xuống quanh đây', wet: false },
  COT_SET: { name: 'Cột thu lôi', cost: { TRE: 2, SAT: 2 }, hint: 'Trời giông thì sét đánh vô đây. Cắm giữa nước hay giữa bầy là ăn trọn', wet: true },
  BU_NHIN: { name: 'Bù nhìn', cost: { TRE: 2, DUA: 1 }, hint: 'Dụ cả bầy xúm lại cấu xé. Đặt giữa vũng dầu hay hố chông', wet: true },
  TUONG_DA: { name: 'Tường đá', cost: {}, hint: 'Xây tường bằng đá tảng: cứng hơn tường đất nhiều, Người Chìm phá lâu mới đổ. Công trình giữ lại qua các lần chơi.', wet: false },
  NHA_DAN: { name: 'Nhà dân', cost: {}, hint: 'Dựng thêm một căn nhà sàn cho dân mới tới ở: +2 chỗ ở. Công trình giữ lại qua các lần chơi.', wet: false },
  KHO: { name: 'Kho làng', cost: {}, hint: 'Dựng kho chứa đồ chung của làng: +50 ô chứa. Công trình giữ lại qua các lần chơi.', wet: false },
  GIENG: { name: 'Giếng làng', cost: {}, hint: 'Đào giếng đá: đứng gần giếng thì lòng yên, bớt sợ. Công trình giữ lại qua các lần chơi.', wet: false },
};

/** 4 loại công trình vĩnh viễn mới (GĐ2): giá $+gỗ/đá ở bigupdate.ts, không trả bằng nguyên liệu cũ. */
export const NEW_VILLAGE_KINDS: readonly BuildKind[] = ['TUONG_DA', 'NHA_DAN', 'KHO', 'GIENG'];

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
  /** GĐ2: bẫy/công trình giữ lại qua các lần chơi (đồng bộ với VillageSaveData.structures) */
  persistent?: boolean;
  /** Id của bản ghi VillageStructure tương ứng trong save (để đồng bộ HP khi phá/hỏng) */
  structId?: number;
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
    // 4 loại mới trả bằng $+gỗ/đá (không phải tre/dầu/sắt/dừa): Village không biết tiền,
    // game kiểm tra riêng bằng canAffordPersistent (B4). Chặn ở đây để không dựng miễn phí.
    if ((NEW_VILLAGE_KINDS as readonly string[]).includes(k)) return false;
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
    // Hoa đăng tự thả cũng là đèn (trước đây chỉ DEN/LUA phát sáng, hoa đăng tối om)
    return this.traps
      .filter((t) => t.kind === 'DEN' || t.kind === 'LUA' || t.kind === 'HOA_DANG')
      .map((t) => ({ x: t.x, y: t.kind === 'LUA' ? t.y - 10 : t.kind === 'HOA_DANG' ? t.y - 12 : t.y - 34 }));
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
    if (n.kind === 'TRE') r('rgba(10, 14, 8, 0.35)', -14, -2, 28, 4);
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
      case 'DAU':
        TS.drawOilDrum(ctx, x, y);
        break;
      case 'SAT':
        TS.drawScrap(ctx, x, y);
        break;
      case 'DUA':
        TS.drawCoconutPile(ctx, x, y, n.left);
        break;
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
      case 'CHONG':
        TS.drawSpikes(ctx, x, y, 1 - t.life / t.maxLife, t.blood > 0);
        break;
      case 'LUOI': {
        const snapFrame = t.snap > 0 ? Math.max(1, Math.min(5, Math.round(Math.sin((1 - t.snap) * Math.PI) * 5))) : 0;
        TS.drawNet(ctx, x, y, snapFrame, t.timer <= 0);
        for (let i = 0; i < t.life; i++) r('#c8a050', -6 + i * 6, 18, 4, 2);
        break;
      }
case 'LU_DAU':
        TS.drawOilJar(ctx, x, y);
        break;
      case 'HOA_DANG':
        drawLotusLantern(ctx, x, y, time);
        break;
      case 'BU_NHIN': {
        // Straw scarecrow in a torn shirt and a nón lá; it shakes while being torn at
        const hurt = 1 - t.life / t.maxLife;
        TS.drawScarecrow(ctx, x, y, hurt, t.timer > 0 ? Math.round(Math.sin(time * 40) * 1) * 2 : 0);
        r('#060606', -12, -64, 24, 4);
        r('#d8a050', -12, -64, Math.round((24 * t.life) / t.maxLife / 2) * 2, 4);
        break;
      }
      case 'LON': {
        // two stakes with a cord strung between them, hung with old tin cans that jangle when touched
        const jig = t.timer > 18 ? Math.round(Math.sin(time * 40) * 2) : 0;
        TS.drawTinCansFrame(ctx, x, y);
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
        TS.drawWindChimeFrame(ctx, x, y);
        for (let k = 0; k < 5; k++) {
          const sw = Math.round(Math.sin(time * 3 + k * 1.3) * 2);
          r('#3a2410', -12 + k * 6 + sw, -41, 1, 6);
          r(k % 2 ? '#c8b070' : '#e8e0d0', -13 + k * 6 + sw, -35, 4, 8 + (k % 3) * 2);
        }
        break;
      }
      case 'LUOI_SONG': {
        // floats on a line between two poles, the mesh hanging below the surface
        TS.drawRiverNet(ctx, x, y);
        if (t.timer > 0) r('rgba(40, 60, 50, 0.6)', -8, -14, 16, 10);
        break;
      }
case 'HO_PHAP':
        TS.drawHoPhap(ctx, x, y, t.timer <= 0);
        break;
      case 'MUOI': {
        // a dotted white line of coarse salt (along or across, as it was laid)
        const n = Math.max(2, Math.round(10 * (t.life / t.maxLife)));
        TS.drawSaltLine(ctx, x, y, n, t.blood === 1);
        break;
      }
case 'DEN_TROI':
        TS.drawPaperLantern(ctx, x, y, time);
        break;
      case 'LUA':
        TS.drawFirePit(ctx, x, y, time);
        break;
      case 'PHAO':
        TS.drawFirecrackers(ctx, x, y, t.life > 0);
        break;
      case 'SUNG_BAY': {
        // an old rifle lashed on a forked stake, pointing where it was set; a cord trailing out
        const dx = Math.round(Math.cos(t.blood) * 2) * 2;
        const dy = Math.round(Math.sin(t.blood) * 2) * 2;
        r('rgba(10, 8, 4, 0.35)', -12, -2, 24, 4);
        const dir8 = (((Math.round((t.blood / (Math.PI * 2)) * 8) % 8) + 8) % 8);
        TS.drawRifleTrap(ctx, x, y, dir8);
        if (t.snap > 0) r('#ffe080', -2 + dx * 6, -26 + dy * 3, 6, 6);
        for (let k = 0; k < t.life; k++) r('#e8c050', -10 + k * 3, -30, 2, 2);
        break;
      }
      case 'HO': {
        // armed: a mat of sticks and leaves; sprung: an open dark hole with something clawing in it
        TS.drawPitTrap(ctx, x, y, t.timer > 0);
        if (t.timer > 0) {
          const claw = Math.round(Math.sin(time * 20)) * 2;
          r('#4a5a48', -4 + claw, -8, 4, 4);
          r('#4a5a48', 4 - claw, -8, 4, 4);
        }
        break;
      }
case 'MEO':
        TS.drawCatBed(ctx, x, y);
        break;
      case 'CHOI': {
        // four bamboo legs with cross braces, a plank deck and a thatch roof; shakes when battered
        const sh = t.timer > 0 ? Math.round(Math.sin(time * 40)) * 2 : 0;
        r('rgba(10, 8, 4, 0.4)', -26, -2, 52, 6);
        TS.drawWatchShack(ctx, x, y, sh);
        if (t.life < t.maxLife) {
          r('#060606', -20, -112, 40, 3);
          r('#d8a050', -20, -112, Math.round((40 * t.life) / t.maxLife / 2) * 2, 3);
        }
        break;
      }
      case 'TO_ONG': {
        // a wooden hive box on a stake under a little thatch roof, bees drifting round it
        r('rgba(10, 8, 4, 0.35)', -14, -2, 28, 4);
        TS.drawBeehive(ctx, x, y);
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
        TS.drawAlarmCord(ctx, x, y, t.timer > 0);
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
        r('rgba(10, 8, 4, 0.4)', -16, -2, 32, 4);
        TS.drawFishTrap(ctx, x, y, down);
        if (down) {
          const shake = Math.round(Math.sin(time * 30) * 1) * 2;
          r('rgba(40, 60, 50, 0.6)', -8 + shake, -18, 16, 14); // something thrashing inside
        }
        for (let i = 0; i < t.life; i++) r('#c8a050', -6 + i * 6, 6, 4, 2);
        break;
      }
      case 'CAU_KHI':
        // preview: a short bamboo span with a hand rail
        TS.drawMonkeyBridge(ctx, x, y);
        break;
      case 'AO_CA': {
        // a little dug pond: muddy rim, dark water, fish rings, a bamboo feeding pole
        TS.drawFishPond(ctx, x, y);
        for (let k = 0; k < 3; k++) {
          const ph = (time * 0.8 + k * 0.37) % 1;
          const rr = Math.round(2 + ph * 8);
          r('rgba(200, 230, 220, 0.5)', -16 + k * 14 - rr, 2 - k * 4, rr * 2, 2);
        }
        if (t.fed) r('#e8d07a', -6, -2, 4, 2);
        break;
      }
      case 'DIEU': {
        // a tall bamboo pole, a long string and a diamond kite with a tail, riding the wind
        r('rgba(10, 8, 4, 0.4)', -6, -2, 12, 4);
        TS.drawKitePole(ctx, x, y);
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
        TS.drawLightningRod(ctx, x, y, hot);
        if (hot) {
          r('#bde8ff', -10 + Math.round(Math.sin(time * 40) * 2) * 2, -40, 4, 2);
          r('#bde8ff', 6 - Math.round(Math.sin(time * 33) * 2) * 2, -24, 4, 2);
        }
        break;
      }
      case 'DEN': {
        // Bamboo pole with a red paper lantern
        r('rgba(10, 8, 4, 0.4)', -6, -2, 12, 4);
        const sw = Math.round(Math.sin(time * 2 + t.id) * 1);
        TS.drawPoleLantern(ctx, x, y, sw, night);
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
    const band = hp < 0.35 ? 2 : hp < 0.7 ? 1 : 0;
    // sprite anchored at its top-left corner (X-2, Y-62), so px = (worldX-X+2)/2, py = (worldY-Y+62)/2
    const b = bake(`wall|mud|${W}|${H}|${band}`, W + 4, H + 64, 0, 0, (p) => {
      p.zoom(2);
      p.rect(0, 0, (W + 4) / 2, (H + 64) / 2, '#2a1a0e');
      p.rect(1, 1, W / 2, (H + 58) / 2, '#7a5a36');
      p.rect(1, 1, W / 2, 2, '#9a7448');
      p.rect(1, (H + 56) / 2, W / 2, 3, '#5a3e22');
      for (let k = 6; k < W - 6; k += 30) p.px(2 + k / 2, 5 + ((k * 3) % 12) / 2, '#a88858'); // soi tron trong dat
      for (let k = 4; k < W - 4; k += 10) {
        p.rect(1 + k / 2, 4 + ((k * 7) % 14) / 2, 2, 1, '#c8b070');
        p.rect(3 + k / 2, 7 + ((k * 3) % 10) / 2, 1, 3, '#6a4a2a');
      }
      if (band > 0) for (let k = 8; k < W - 8; k += 22) {
        p.rect(1 + k / 2, 3, 1, 5, '#2a1a0e');
        p.rect(2 + k / 2, 7, 1, 4, '#2a1a0e');
        if (band > 1) p.rect(3 + k / 2, 10, 1, 5, '#2a1a0e');
      }
    });
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X + 2, Y + H, W, 4);
    blit(ctx, b, X - 2, Y - 62, false, 1);
  }

  static renderFence(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number) {
    x = snap(x);
    y = snap(y);
    const band = hp < 0.5 ? 1 : 0;
    if (w >= h) {
      // horizontal fence: sprite anchored at its top-left corner (x-2, y+h-34)
      const b = bake(`wall|fence|${w}|${h}|${band}|h`, w + 4, 38, 0, 0, (p) => {
        p.zoom(2);
        for (let px = 0; px < w; px += 6) {
          const tip = ((x + px) >> 1) % 3 === 0 ? 2 : 0;
          p.rect(1 + px / 2, 2 - tip, 3, 15 + tip, '#7a6a34');
          p.rect(1 + px / 2, 2 - tip, 2, 13 + tip, band ? '#8a7a44' : '#b8a05a');
          p.rect(1 + px / 2, 2 - tip, 2, 1, '#d8c88a');
        }
        p.rect(0, 6, (w + 4) / 2, 2, '#5a4424');
        p.rect(0, 11, (w + 4) / 2, 2, '#5a4424');
        if (band) for (let px = 8; px < w; px += 22) p.rect(1 + px / 2, 4, 2, 9, '#3a2a14');
        for (let px = 4; px < w; px += 18) p.px(2 + px / 2, 3, '#e8d89a'); // dau cot tre vat
      });
      ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
      ctx.fillRect(x, y + h - 2, w, 6);
      blit(ctx, b, x - 2, y + h - 34, false, 1);
    } else {
      // vertical fence: sprite anchored at its top-left corner (x+w/2-6, y-26)
      const b = bake(`wall|fence|${w}|${h}|${band}|v`, 16, h + 28, 0, 0, (p) => {
        p.zoom(2);
        for (let py = 0; py < h; py += 8) {
          p.rect(1, py / 2, 4, 14, '#7a6a34');
          p.rect(1, py / 2, 3, 13, band ? '#8a7a44' : '#b8a05a');
          p.rect(1, py / 2, 3, 1, '#d8c88a');
        }
        p.rect(0, 4, 6, h / 2, '#5a4424');
        for (let py = 6; py < h; py += 16) p.px(2, py / 2, '#e8d89a'); // mat tre doc
      });
      ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
      ctx.fillRect(x, y + h - 2, w, 6);
      blit(ctx, b, x + w / 2 - 6, y - 26, false, 1);
    }
  }

  /** Footprint (hộp va chạm) của công trình dạng barricade: tường dùng fenceBox, nhà/kho/giếng có cỡ riêng */
  structureBox(k: BuildKind, x: number, y: number, rot?: boolean): { x: number; y: number; w: number; h: number } {
    if (k === 'RAO' || k === 'TUONG' || k === 'TUONG_DA') return this.fenceBox(x, y, rot);
    if (k === 'NHA_DAN') return { x: snap(x - 50), y: snap(y - 32), w: 100, h: 64 };
    if (k === 'KHO') return { x: snap(x - 40), y: snap(y - 28), w: 80, h: 56 };
    if (k === 'GIENG') return { x: snap(x - 20), y: snap(y - 20), w: 40, h: 40 };
    return { x: snap(x - 8), y: snap(y - 8), w: 16, h: 16 };
  }

  /** Tường đá: đá tảng xám xếp so le trên nền vữa, nứt dần khi bị phá (đặt sau renderFence) */
  static renderStoneWall(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const W = Math.round(w / 2) * 2;
    const H = Math.max(Math.round(h / 2) * 2, 8);
    const band = hp < 0.35 ? 2 : hp < 0.7 ? 1 : 0;
    const b = bake(`wall|stone|${W}|${H}|${band}`, W + 4, H + 64, 0, 0, (p) => {
      p.zoom(2);
      p.rect(0, 0, (W + 4) / 2, (H + 64) / 2, '#17130e');
      p.rect(1, 1, W / 2, (H + 58) / 2, '#4a463e');
      // từng hàng đá so le: đá xám nhạt xen đá xám đậm, mạch vữa tối
      const rows = 3;
      for (let r = 0; r < rows; r++) {
        const y0 = 2 + Math.floor((r * (H + 56)) / rows / 2);
        const y1 = 2 + Math.floor(((r + 1) * (H + 56)) / rows / 2);
        const off = r % 2 ? 5 : 0;
        for (let kx = 1 + off; kx < W / 2 - 2; kx += 10) {
          const c = (kx + r * 3) % 20 < 10 ? '#8a8578' : '#6e6a60';
          p.rect(kx, y0, Math.min(9, W / 2 - 2 - kx), Math.max(1, y1 - y0 - 1), c);
          p.rect(kx, y0, Math.min(9, W / 2 - 2 - kx), 1, '#a8a294');
        }
      }
      p.rect(1, 1, W / 2, 2, '#b8b2a4');
      if (band > 0) for (let k = 8; k < W - 8; k += 22) {
        p.rect(1 + k / 2, 3, 1, 5, '#17130e');
        p.rect(2 + k / 2, 7, 1, 4, '#17130e');
        if (band > 1) p.rect(3 + k / 2, 10, 1, 5, '#17130e');
      }
    });
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X + 2, Y + H, W, 4);
    blit(ctx, b, X - 2, Y - 62, false, 1);
  }

  /** Nhà dân: nhà sàn nhỏ — mái lá, vách ván, cửa + cửa sổ sáng đèn, chân cột có giằng chéo.
   *  Pha 2a (mapredraw15, README 15.1): chi tiết 1 đơn vị — mái có hàng lợp
   *  riêng, vách ≥3 loại (ván, cửa, cửa sổ, ô thoáng), cột sàn rõ, bậc thang,
   *  đồ treo (đèn lồng), vết ẩm + rêu; 3 chi tiết kể chuyện (lá rụng trên mái,
   *  ván thay màu khác, dây phơi đồ). Khung giữ nguyên W+4 × H+120, neo chân;
   *  bỏ fill tối toàn khung cũ (giờ nhìn xuyên gầm sàn thấy đất). Tách 2 lớp
   *  Y-sort (15.1.5): mái (part 'roof', key y-120) + thân (part 'base',
   *  key y+h) — xem terrain.renderBarricade + game depth queue kind 97. */
  static renderHouse(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number, part: 'all' | 'base' | 'roof' = 'all') {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const W = Math.round(w / 2) * 2;
    const H = Math.max(Math.round(h / 2) * 2, 8);
    const band = hp < 0.35 ? 2 : hp < 0.7 ? 1 : 0;
    // canvas: rộng W+4, cao H+120; chân nhà (đáy hộp) ở đáy canvas -> blit tại Y-120
    if (part === 'roof') {
      const b = bake(`house|village|${W}|${band}|roof`, W + 4, H + 120, 0, 0, (p) => Village.drawHouseRoof(p, W));
      blit(ctx, b, X - 2, Y - 120, false, 1);
      return;
    }
    const b = bake(`house|village|${W}|${band}|${part}`, W + 4, H + 120, 0, 0, (p) => {
      Village.drawHouseBase(p, W, H, band);
      if (part === 'all') Village.drawHouseRoof(p, W);
    });
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X + 2, Y + H, W, 4);
    blit(ctx, b, X - 2, Y - 120, false, 1);
  }

  /** Mái nhà sàn (lớp Y-sort riêng, buffer y 0..34): 3 bậc lợp + hàng lợp 1 px. */
  private static drawHouseRoof(p: Pix, W: number) {
    p.zoom(2);
    const VW = (W + 4) / 2;
    const cx = VW / 2;
    // mái lá: 3 bậc thu dần lên, rìa tối, gân rơm vàng (khối lớn, giữ nguyên)
    for (let r = 0; r < 3; r++) {
      const y0 = 2 + r * 5;
      const w0 = VW - 4 - r * 6;
      p.rect(cx - w0 / 2, y0, w0, 5, r === 2 ? '#6a4a24' : '#8a6a34');
      p.rect(cx - w0 / 2, y0, w0, 1, '#c8a05a');
    }
    // --- chi tiết 1 đơn vị (zoom 1: 1 px buffer = 1 đơn vị): hàng lợp riêng
    p.zoom(1);
    for (let r = 0; r < 3; r++) {
      const x0 = 4 + 6 * r, x1 = W - 6 * r, y0 = 4 + 10 * r, y1 = 14 + 10 * r;
      p.rect(x0, y0, x1 - x0, 1, '#d8b878'); // mép sáng trên mỗi bậc
      p.rect(x0 + 2, y0 + 4, x1 - x0 - 4, 1, '#6a4a24'); // đường course
      p.rect(x0 + 2, y0 + 7, x1 - x0 - 4, 1, '#5a3a1e');
      let k = 0;
      for (let x = x0 + 3; x < x1 - 2; x += 5, k++) { // sợi rơm dọc
        p.rect(x, y0 + 1, 1, 3, k % 2 ? '#c8a05a' : '#8a6a34');
        p.rect(x + 2, y0 + 5, 1, 3, k % 2 ? '#8a6a34' : '#c8a05a');
      }
      k = 0;
      for (let x = x0 + 2; x < x1 - 2; x += 4, k++) { // ria mái rách ở mép dưới bậc
        const len = k % 3 === 0 ? 1 : 2;
        p.rect(x, y1 - len, 1, len, k % 2 ? '#7a5a2a' : '#6a4a24');
      }
    }
    // sống mái: dải buộc + sợi chéo
    p.rect(16, 24, W - 28, 2, '#5a3a1e');
    p.rect(16, 24, W - 28, 1, '#7a5628');
    for (const bx of [30, 50, 70]) p.rect(bx, 24, 2, 2, '#3a2410');
    // lá rụng trên mái (kể chuyện 1/3): 4 lá rời
    p.rect(28, 8, 2, 1, '#6a8a3a');
    p.rect(60, 18, 2, 1, '#a8883a');
    p.rect(44, 28, 2, 1, '#6a8a3a');
    p.rect(76, 10, 2, 1, '#8a7a3a');
  }

  /** Thân nhà sàn (lớp Y-sort riêng, buffer y 34..H+120): vách/cửa/cửa sổ/cột/cầu thang/đồ treo. */
  private static drawHouseBase(p: Pix, W: number, H: number, band: number) {
    p.zoom(2);
    const VW = (W + 4) / 2;
    const VH = (H + 120) / 2;
    const cx = VW / 2;
    // vách ván: nâu ấm, khe tối giữa các tấm (khối lớn, giữ nguyên)
    p.rect(4, 17, VW - 8, 42, '#a8804a');
    for (let kx = 8; kx < VW - 8; kx += 6) p.rect(kx, 17, 1, 42, '#6a4a2a');
    p.rect(4, 17, VW - 8, 2, '#c8a05a');
    // cửa + cửa sổ sáng đèn (khối lớn, giữ nguyên)
    p.rect(cx - 6, 23, 12, 36, '#3a2410');
    p.rect(cx - 5, 24, 10, 34, '#5a3a1a');
    p.rect(cx - 5, 24, 10, 2, '#ffd890');
    p.rect(cx + 11, 26, 10, 10, '#2a1a0e');
    p.rect(cx + 12, 27, 8, 8, '#ffd890');
    p.rect(cx - 21, 26, 10, 10, '#2a1a0e');
    p.rect(cx - 20, 27, 8, 8, '#c8e8f0');
    // chân cột + giằng chéo (khối lớn, giữ nguyên)
    for (const sx of [6, VW - 10]) {
      p.rect(sx, 59, 4, VH - 59, '#5a3a1a');
      p.rect(sx, 59, 4, 2, '#7a5a34');
    }
    p.rect(8, 68, 4, 2, '#5a3a1a');
    p.rect(VW - 12, 68, 4, 2, '#5a3a1a');
    for (let k = 0; k < 8; k++) {
      p.px(10 + k, 66 + Math.floor(k / 2), '#5a3a1a');
      p.px(VW - 10 - k, 66 + Math.floor(k / 2), '#5a3a1a');
    }
    if (band > 0) {
      p.rect(cx - 12, 20, 1, 10, '#2a1a0e');
      p.rect(cx + 6, 26, 1, 8, '#2a1a0e');
      if (band > 1) p.rect(cx - 2, 18, 1, 12, '#2a1a0e');
    }
    // --- chi tiết 1 đơn vị (zoom 1: 1 px buffer = 1 đơn vị); tâm nhà theo buffer = VW
    p.zoom(1);
    const cxB = VW;
    // vách: vân gỗ + đinh từng tấm (bỏ 2 tấm ở khoảng cửa)
    for (const gx of [14, 26, 38, 74, 86]) {
      p.rect(gx, 40, 1, 8, '#8a6a34');
      p.rect(gx, 76, 1, 34, '#8a6a34');
      p.rect(gx, 38, 1, 1, '#3a2410');
      p.rect(gx, 114, 1, 1, '#3a2410');
    }
    // vết ẩm dưới mái: chấm thưa nhạt dần + vệt nước chảy
    const stainDots: [number, number][] = [[12, 36], [20, 36], [28, 36], [70, 36], [78, 36], [86, 36], [92, 36], [16, 39], [24, 39], [74, 39], [82, 39], [90, 39], [20, 42], [80, 42], [86, 42], [24, 45], [84, 45]];
    for (const [sx, sy] of stainDots) p.rect(sx, sy, 1, 1, '#6a4a2a');
    p.rect(16, 36, 1, 6, '#5a3a20');
    p.rect(88, 36, 1, 8, '#5a3a20');
    p.rect(66, 36, 1, 4, '#5a3a20');
    // ô thoáng dưới mái, trên cửa (loại chi tiết tường thứ 3)
    p.rect(cxB - 10, 36, 20, 8, '#2a1a0e');
    p.rect(cxB - 10, 36, 20, 1, '#8a6a34');
    p.rect(cxB - 10, 43, 20, 1, '#8a6a34');
    p.rect(cxB - 10, 36, 1, 8, '#8a6a34');
    p.rect(cxB + 9, 36, 1, 8, '#8a6a34');
    p.rect(cxB - 8, 38, 16, 1, '#6a4a2a');
    p.rect(cxB - 8, 40, 16, 1, '#6a4a2a');
    p.rect(cxB - 8, 42, 16, 1, '#6a4a2a');
    // cửa: ván dọc, thanh ngang, tay nắm, bậc cửa
    p.rect(cxB - 4, 50, 1, 66, '#3a2410');
    p.rect(cxB + 4, 50, 1, 66, '#3a2410');
    p.rect(cxB - 10, 82, 20, 1, '#3a2410');
    p.rect(cxB + 8, 80, 2, 2, '#d8b878');
    p.rect(cxB - 12, 116, 24, 2, '#7a5a34');
    p.rect(cxB - 12, 116, 24, 1, '#c8a05a');
    // cửa sổ: khung chữ thập + bậu + điểm sáng; cửa phải thêm rèm đỏ
    for (const wx of [10, 74]) {
      p.rect(wx + 10, 52, 1, 20, '#2a1a0e');
      p.rect(wx, 62, 20, 1, '#2a1a0e');
      p.rect(wx - 2, 72, 24, 2, '#7a5a34');
      p.rect(wx - 2, 72, 24, 1, '#c8a05a');
    }
    p.rect(76, 54, 2, 16, '#c85a3a');
    p.rect(80, 58, 4, 4, '#ffe8b0');
    p.rect(18, 58, 2, 2, '#e8f4f8');
    // ván thay màu khác (kể chuyện 2/3): miếng vá dưới cửa sổ phải
    p.rect(74, 80, 12, 20, '#b8905a');
    p.rect(74, 80, 12, 1, '#8a6a34');
    p.rect(74, 99, 12, 1, '#8a6a34');
    p.rect(74, 80, 1, 20, '#6a4a2a');
    p.rect(85, 80, 1, 20, '#6a4a2a');
    p.rect(80, 84, 1, 12, '#8a6a34');
    p.rect(76, 82, 1, 1, '#3a2410');
    p.rect(83, 97, 1, 1, '#3a2410');
    // dây phơi đồ (kể chuyện 3/3): căng dưới cửa sổ phải, 2 áo
    p.rect(cxB + 16, 78, 26, 1, '#d8c8a0');
    p.rect(cxB + 18, 78, 4, 5, '#c85a3a');
    p.rect(cxB + 34, 78, 4, 5, '#5a8ab8');
    // rêu chân tường
    for (const ax of [20, 32, 68, 80, 92]) p.rect(ax, 115, 1, 1, '#4a6a2a');
    // cột: mép sáng/tối, dây buộc, vết nứt, rêu chân cột
    for (const colX of [12, W - 16]) {
      p.rect(colX, 118, 1, 66, '#8a6a44');
      p.rect(colX + 7, 118, 1, 66, '#2e1e10');
      p.rect(colX, 126, 8, 1, '#c8b070');
      p.rect(colX, 128, 8, 1, '#c8b070');
      p.rect(colX, 130, 8, 1, '#c8b070');
      p.rect(colX + 3, 140, 1, 6, '#2e1e10');
      p.rect(colX + 5, 160, 1, 5, '#2e1e10');
    }
    const moss: [number, number][] = [[12, 178], [16, 180], [20, 177], [14, 182], [84, 179], [88, 181], [92, 178], [86, 182]];
    for (const [mx, my] of moss) p.rect(mx, my, 1, 1, '#4a6a2a');
    // dầm ngang nối 2 cột
    p.rect(20, 138, 64, 4, '#5a3a1a');
    p.rect(20, 138, 64, 1, '#8a6a3a');
    // đèn lồng treo dưới mái, giữa cửa sổ trái và cửa (đồ treo)
    p.rect(cxB - 21, 34, 1, 8, '#2a1a0e');
    p.rect(cxB - 24, 42, 6, 8, '#a8302a');
    p.rect(cxB - 22, 44, 2, 4, '#ffd890');
    p.rect(cxB - 24, 42, 6, 1, '#f2c04a');
    p.rect(cxB - 24, 49, 6, 1, '#f2c04a');
    p.rect(cxB - 22, 50, 2, 3, '#f2c04a');
    // bậc thang lên nhà: từ đất lên sàn, tay vịn bên phải
    const nSteps = 6, stepH = 11;
    for (let i = 0; i < nSteps; i++) {
      const sx = cxB + 14 + i * 4, sy = 118 + i * stepH;
      p.rect(sx, sy, 6, stepH, '#6a4a2a');
      p.rect(sx, sy, 6, 1, '#a8804a');
      p.rect(sx, sy, 1, stepH, '#8a6a3a');
    }
    p.line(cxB + 20, 110, cxB + 40, 165, '#8a6a34', 1);
    p.rect(cxB + 20, 110, 1, 8, '#6a4a2a');
    p.rect(cxB + 40, 165, 1, 8, '#6a4a2a');
  }

  /** Kho làng: chòi chứa đồ — mái tôn nghiêng, vách ván xám, cửa lớn có giằng chéo, bao tải bên cạnh */
  static renderShed(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hp: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const W = Math.round(w / 2) * 2;
    const H = Math.max(Math.round(h / 2) * 2, 8);
    const band = hp < 0.35 ? 2 : hp < 0.7 ? 1 : 0;
    const b = bake(`shed|village|${W}|${band}`, W + 4, H + 70, 0, 0, (p) => {
      p.zoom(2);
      const VW = (W + 4) / 2;
      const VH = (H + 70) / 2;
      p.rect(0, 0, VW, VH, '#2a1a0e');
      const cx = VW / 2;
      // mái tôn nghiêng
      p.rect(2, 2, VW - 4, 6, '#5a6a72');
      p.rect(2, 2, VW - 4, 1, '#8a9aa2');
      for (let kx = 6; kx < VW - 4; kx += 6) p.rect(kx, 3, 1, 4, '#3a4a52');
      // vách ván xám nâu
      p.rect(4, 8, VW - 8, VH - 8, '#8a6a44');
      for (let kx = 8; kx < VW - 8; kx += 6) p.rect(kx, 8, 1, VH - 8, '#5a4424');
      // cửa lớn có giằng chéo
      p.rect(cx - 8, VH - 32, 16, 32, '#3a2410');
      p.rect(cx - 7, VH - 31, 14, 30, '#6a4a2a');
      for (let k = 0; k < 14; k++) {
        p.px(cx - 6 + k, VH - 30 + k, '#3a2410');
        p.px(cx + 6 - k, VH - 30 + k, '#3a2410');
      }
      // bao tải + thúng bên cạnh
      p.rect(5, VH - 10, 8, 10, '#c8b070');
      p.rect(6, VH - 10, 6, 2, '#a88858');
      p.rect(VW - 13, VH - 8, 8, 8, '#7a5a34');
      if (band > 0) {
        p.rect(cx + 12, 12, 1, 10, '#2a1a0e');
        if (band > 1) p.rect(cx - 12, 16, 1, 8, '#2a1a0e');
      }
    });
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X + 2, Y + H, W, 4);
    blit(ctx, b, X - 2, Y - 70, false, 1);
  }

  /** Giếng làng: thành giếng đá tròn, hai cột + mái lá nhỏ, dây + gàu, mặt nước xanh lấp lánh */
  static renderWell(ctx: CanvasRenderingContext2D, x: number, y: number, hp: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const band = hp < 0.35 ? 2 : hp < 0.7 ? 1 : 0;
    const b = bake(`well|village|${band}`, 48, 64, 0, 0, (p) => {
      p.zoom(2);
      p.rect(0, 0, 24, 32, '#2a1a0e');
      // hai cột + mái lá
      p.rect(3, 2, 2, 14, '#5a3a1a');
      p.rect(19, 2, 2, 14, '#5a3a1a');
      p.rect(1, 0, 22, 4, '#8a6a34');
      p.rect(1, 0, 22, 1, '#c8a05a');
      // dây + gàu treo giữa
      p.rect(11, 4, 2, 6, '#c8b070');
      p.rect(9, 10, 6, 4, '#6a4a2a');
      // thành giếng: đá xám xếp vòng, mặt nước xanh
      for (let kx = 4; kx < 20; kx += 4) {
        p.rect(kx, 16, 3, 4, (kx / 4) % 2 ? '#8a8578' : '#6e6a60');
        p.rect(kx, 20, 3, 4, (kx / 4) % 2 ? '#6e6a60' : '#8a8578');
      }
      p.rect(5, 17, 14, 6, '#2a4a5a');
      p.px(8, 19, '#7ac8e8');
      p.px(14, 21, '#7ac8e8');
      p.px(11, 18, '#a8e0f0');
      if (band > 0) {
        p.rect(7, 16, 1, 8, '#17130e');
        if (band > 1) p.rect(16, 16, 1, 8, '#17130e');
      }
    });
    ctx.fillStyle = 'rgba(10, 8, 4, 0.4)';
    ctx.fillRect(X - 22, Y + 2, 44, 4);
    blit(ctx, b, X - 24, Y - 40, false, 1);
  }

  /** Fence box for a placement at (x, y); rot tuy chon de khoi phuc dung huong tuong da luu (mac dinh lay this.rotated) */
  fenceBox(x: number, y: number, rot?: boolean): { x: number; y: number; w: number; h: number } {
    return (rot ?? this.rotated) ? { x: snap(x - 8), y: snap(y - 36), w: 16, h: 72 } : { x: snap(x - 40), y: snap(y - 8), w: 80, h: 16 };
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
    } else if (k === 'TUONG_DA') {
      const b = this.structureBox(k, x, y);
      Village.renderStoneWall(ctx, b.x, b.y, b.w, b.h, 1);
    } else if (k === 'NHA_DAN') {
      const b = this.structureBox(k, x, y);
      Village.renderHouse(ctx, b.x, b.y, b.w, b.h, 1);
    } else if (k === 'KHO') {
      const b = this.structureBox(k, x, y);
      Village.renderShed(ctx, b.x, b.y, b.w, b.h, 1);
    } else if (k === 'GIENG') {
      const b = this.structureBox(k, x, y);
      Village.renderWell(ctx, b.x + b.w / 2, b.y + b.h, 1);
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

// ------------------------------------------------------------------ small pixel icons for the HUD
// (16x16 ve o mat do gap doi, hien thi dung 8x8 cu: moi o cu = 2x2 o moi)

const ICON_ROWS: Record<Res, string[]> = {
  TRE: [
    '...gg......gg...', '..gLg......gLg..', '...gg......gg...', '...gg......gg...',
    '...ll......ll...', '...gg......gg...', '..L.gg....gg.L..', '...gg......gg...',
    '...ll......ll...', '...gg......gg...', '.y..gg....gg..y.', '...gg......gg...',
    '...ll......ll...', '...gg......gg...', '...ggrr..rrgg...', '...ggyy..yygg...',
  ],
  DAU: [
    '....BBBBBB......', '...bbbbbbbbbb...', '...bWbbbbbbbb...', '...bBBBBBBBBb...',
    '...bbbbbbbbbb...', '...bWbbbbbbbb...', '...brrrrrrrrb...', '...brRrrrrrrb...',
    '...brrrrrrrrb...', '...bbbbbbbbbb...', '...bWbbbbbbbb...', '...bBBBBBBBBb...',
    '...bbbbbbbbbb...', '...bWbbbbbbbb...', '...bKbbbbbbbK...', '....bbbbbb......',
  ],
  SAT: [
    '.....ssss.......', '....ssssss......', '...ssssssssss...', '...sWssssssss...',
    '...ssssssssss...', '...sssssrrsss...', '...ssssssssss...', '..ssssssssssss..',
    '..sWssssssssss..', '..sssssrrsssss..', '..ssssssssssss..', '..swssssssssss..',
    '.ssssssssssssss.', '.sWssssssssssss.', '.ssssssrrssssss.', '..KKKKKKKKKKKK..',
  ],
  DUA: [
    '......GG........', '.....GGGG.......', '....GGGGGG......', '...GGGGGGGG.....',
    '..GGGGGGGGGG....', '..GLGGGGGGGGGG..', '..GGGGGGGGGGGG..', '..GGooGGGGGGGG..',
    '..GGGGGGGGGGGG..', '..GGGGooGGGGGG..', '...GGGGGGGGGG...', '...GGLGGGGGGG...',
    '....GGGGGGGG....', '....GGooGGGG....', '.....GGGGGG.....', '......KKKK......',
  ],
};
const ICON_COL: Record<string, string> = {
  g: '#8ab448', l: '#5a8a2a', y: '#d8d07a', b: '#2a3a5a', B: '#4a6a98', r: '#a86a30',
  s: '#7a7a82', w: '#b8b8c0', G: '#5a8a2a', L: '#9aca5a',
  K: '#241a10', W: '#f4f0e0', o: '#c89048', R: '#e8604a',
};

export function drawResIcon(ctx: CanvasRenderingContext2D, res: Res, x: number, y: number, px: number) {
  const rows = ICON_ROWS[res];
  const sub = px / 2; // 16 o moi = 8 o cu, tong kich thuoc hien thi khong doi
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      const c = rows[j][i];
      if (c === '.') continue;
      ctx.fillStyle = ICON_COL[c];
      ctx.fillRect(Math.round(x + i * sub), Math.round(y + j * sub), Math.ceil(sub), Math.ceil(sub));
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
  LUOI_CAU: { name: 'Lưỡi Câu Ông Ba', desc: 'Người Chìm gục hay rớt lại tre, sắt, có khi cả trái dừa.', color: '#c8c8d0' },
};
export const CHARM_ORDER = Object.keys(CHARMS) as CharmId[];

/** Little 12x12 glyph for a charm (HUD) — ve o mat do gap doi, hien thi dung 6x6 cu */
export function drawCharmIcon(ctx: CanvasRenderingContext2D, id: CharmId, x: number, y: number, px: number) {
  const c = CHARMS[id].color;
  const dark = '#2a1a0e';
  const cells: Record<CharmId, string[]> = {
    DOM_DOM: [
      '....dddd....', '...dddddd...', '..dccccccd..', '..dcwccccd..', '..dccccccd..', '..dccwcccd..',
      '..dccccccd..', '..dcwccccd..', '..dccccccd..', '..dccccccd..', '...dddddd...', '....dddd....',
    ],
    RANG_CA_SAU: [
      'cc..........', 'ccc.........', 'cccc........', '.cccc.......', '.cccc.......', '..cccc......',
      '..cccc......', '..cccc......', '..cccccc....', '..ccddcc....', '..cwcccc....', '...dddd.....',
    ],
    NOI_DONG: [
      '............', '..dddddd....', '.dccccccd...', 'ddccccccdd..', '.cccccccc...', '.cgcgcgcg...',
      '.cccccccc...', '..cccccc....', '..cwcccc....', '...cccc.....', '...d..d.....', '............',
    ],
    VAY_CA_TRE: [
      '....cc......', '...cccc.....', '..cccccc....', '..cwcccc....', '.cdccccdc...', '.cdccccdc...',
      '.cdccccdc...', '.cdccccdc...', '..cccccc....', '...cccc.....', '....cc......', '............',
    ],
    CHUONG_DONG: [
      '....dd......', '...dddd.....', '...cccc.....', '..cccccc....', '..cwcccc....', '..cccccc....',
      '.cccccccc...', '.cgcgcgcg...', 'dddddddddd..', '.....cc.....', '.....rr.....', '....rrrr....',
    ],
    ONG_THOI_LUA: [
      '........c...', '.......cc...', '......wcc...', '.....dd.....', '....cc......', '...cc.......',
      '..dd........', '..cc........', '.cc.........', '.dd.........', 'cc..........', 'dd..........',
    ],
    HAT_SEN: [
      '............', '.....gg.....', '....gggg....', '....cccc....', '...cccccc...', '..cdccccdc..',
      '..cwccccdc..', '..cccccccc..', '..cdccccdc..', '...cccccc...', '....cccc....', '............',
    ],
    LUOI_CAU: [
      '....dd......', '.....c......', '.....c......', '.....c......', '....cc......', '...cc.......',
      '...c........', '..cc........', '..cw........', '..ccc.......', '..cc.c......', '...cc.......',
    ],
  };
  const sub = px / 2; // 12 o moi = 6 o cu, tong kich thuoc hien thi khong doi
  cells[id].forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'd' ? dark : ch === 'w' ? '#fff8e0' : ch === 'r' ? '#c83a2a' : ch === 'g' ? '#d8c040' : c;
      ctx.fillRect(Math.round(x + i * sub), Math.round(y + j * sub), Math.ceil(sub), Math.ceil(sub));
    })
  );
}
