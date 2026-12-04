// The river world of Mùa Nước Đen (one chapter at a time, see delta_chapters.ts).
// Owns the elevation field, the day/night tide, the procedural pixel floor & water, and the map's
// points of interest (secrets, notes, survivors, lantern spots). All art here is generated in code.

import type { MapId } from './types';
import { CHAPTERS, hash2, valueNoise, type ChapterLayout, type PoiKind, type SurvivorRole, type Seg, type Rect } from './delta_chapters';
import { mulberry32 } from './delta_gen';
import { WATER_RAMP, WATER_RAMP_BLACK, WET_SHINE_HEX } from './style_ref';

export type { PoiKind } from './delta_chapters';

export const DELTA_MAP: MapId = 'BEN_DAU_NGUON';

export interface DeltaPoi {
  id: string;
  kind: PoiKind;
  x: number;
  y: number;
  /** Ground elevation; the POI is only reachable/visible while the water line is below it. */
  elev: number;
  done: boolean;
  /** Journal page unlocked when this POI is first used (see JOURNAL_PAGES). */
  page?: string;
  /** Survivor-only */
  name?: string;
  role?: SurvivorRole;
}

export interface JournalPage {
  id: string;
  title: string;
  text: string;
}

/** Discoverable pages. Persist across runs in meta save data (knowledge is progression). */
export const JOURNAL_PAGES: JournalPage[] = [
  {
    id: 'stele',
    title: 'Bia đá đầu làng',
    text: 'Năm ấy nước sông hóa đen. Ai ngủ quên dưới mái nhà thấp thì sáng ra chẳng thấy đâu. Đêm đêm họ trở về theo con nước — người làng gọi là Người Chìm.',
  },
  {
    id: 'bottle',
    title: 'Thư trong chai (ao sen)',
    text: 'Ghe của ông Ba chìm giữa sông, ngay khúc quanh phía đông. Chỉ đúng giờ Ngọ, nước ròng sát đáy, mới thấy mũi ghe nhô lên. Trong khoang còn cây súng sét ông giấu.',
  },
  {
    id: 'scarecrow',
    title: 'Tờ giấy trên bù nhìn',
    text: 'Miếu Bà ngoài cù lao giờ bị nước vây. Lúc ròng có doi cát nối vào bờ, mà ngắn lắm. Thùng nitơ ở bến đông — làm đóng băng mặt nước được đó.',
  },
  {
    id: 'pier',
    title: 'Sổ ghi chép của ông Tám',
    text: 'Tụi nó né ánh đèn. Đèn lồng treo cao thì tụi nó bò chậm hẳn. Làng còn chỗ treo đèn quanh sân làng — có tiền mua dầu thì thắp lên.',
  },
  {
    id: 'radio',
    title: 'Mảnh giấy ghi sóng đài',
    text: 'Đêm nào cũng nghe đài phát mấy con số: 7 · 3 · 1 · ... rồi tắt. Có người nói đó là tọa độ đầu nguồn, nơi Nước Đen bắt đầu.',
  },
  {
    id: 'cache',
    title: 'Rương dưới bùn',
    text: 'Nước rút để lộ những gì người ta chôn vội. Thứ gì dưới bãi bùn cũng chỉ lộ ra khi nước xuống thấp — phải canh cho đúng giờ.',
  },
  {
    id: 'boat',
    title: 'Ghe ông Ba',
    text: 'Cây súng sét vẫn khô trong khoang kín. Điện lan trong nước — đứng trên cạn mà bắn xuống sông thì cả đám dưới nước đều giật.',
  },
  {
    id: 'shrine',
    title: 'Miếu Bà cù lao',
    text: 'Nhang còn ấm. Trên vách có khắc bản đồ con sông chảy ngược lên phía bắc, tận cùng là một vòng tròn đen. Bên dưới ghi: "Nước có nguồn".',
  },
  {
    id: 'source',
    title: 'Hộp sắt dưới cột đo nước',
    text: 'Vạch 73. Nước chạm đúng vạch thì nắp hộp mới hở. Bên trong: cây súng bắn cá của ông Ba và tấm bản đồ vẽ tay — con sông ngược lên phía bắc, qua rừng đước, tới một vòng tròn đen ghi "Đầu Nguồn".',
  },
  {
    id: 'bench',
    title: 'Bàn thợ ông Hai',
    text: 'Ông Hai để lại bàn thợ với một mảnh giấy: "Súng nào cũng ghép được với lửa, sét hay thuốc nổ — miễn là con có thứ đó trong tay." Đổi nguyên tố mỗi đêm thì Người Chìm không kịp quen.',
  },
  {
    id: 'adapt',
    title: 'Người Chìm biết học',
    text: 'Đêm qua đánh chúng kiểu gì, đêm nay chúng chịu được kiểu đó. Đổi cách đánh mỗi đêm — đừng để chúng quen tay.',
  },
  {
    id: 'bossnight',
    title: 'Đêm Boss',
    text: 'Cứ 10 đêm lại có một Đêm Boss — đêm 5, 15, 25, 35... Ba trùm cùng kéo lên, quái thường thì lèo tèo vài con. Hạ hết cả ba tới sáng được thưởng thêm Hồn. Đêm chia hết cho 10 thì khác — đó là đêm Mẹ Nước Đen với Vua Nước Đen, không phải Đêm Boss.',
  },
  {
    id: 'healer',
    title: 'Bà Tư thầy thuốc',
    text: 'Bà Tư ở lại làng. Mỗi sáng bà sắc thuốc — sống qua một đêm là được băng bó lại.',
  },
  {
    id: 'lampwright',
    title: 'Chú Sáu thợ đèn',
    text: 'Chú Sáu biết pha dầu đèn. Có chú, đèn lồng rẻ hơn và sáng xa hơn.',
  },
];

/** Exposed for tests: chapter 1 layout constants */
export const VILLAGE = CHAPTERS.BEN_DAU_NGUON.village;

const FINE = 8; // elevation grid resolution in world units
/** Plaza 75%: sân làng thu còn 0.75 lần tuyến tính so với trước (rộng ×0.75, cao ×0.75). */
const PLAZA_SCALE = 0.75;
const WATER_RES = 4; // water mask resolution in world units (2x2 virtual pixels)
const LOW_WATER = 0.12;
/** P1 SpriteCook: muc nuoc tham chieu CO DINH de bake truong khoang cach toi bo
 *  (giua trieu — bo chi lech vai cell khi trieu len/xuong, mat thuong khong thay;
 *  bake theo muc hien tai thi truong phai tinh lai moi khi trieu dich). */
const SHORE_REF_LINE = LOW_WATER + 0.155;
/** P1: cap khoang cach toi bo (cell WATER_RES = 4 world): >15 cell (~60 world) coi nhu giua song. */
const SHORE_DIST_CAP = 15;
/** P1: cap khoang cach huong (cell, Uint8): phai lon hon nua be ngang song
 *  (song rong ~150 cell) — cap 24 lam moi o giua song co dOpp = dSun = cap,
 *  f = 0.5 khap noi, dai sang chi con vai tram pixel (fix 4). */
const SHORE_DIR_CAP = 120;
/** P3: cap khoang cach toi bo da lam muot (cell WATER_RES = 4 world): dai
 *  song liem chi chay o ring 2-3 cell, cap 8 la du. */
const LAP_DIST_CAP = 8;
/** P4 SpriteCook (bai ao): bang GLINT — 1 diem lap lanh co dinh moi o
 * 256x160 world, chu ky 5 s, moi diem sang 0.6 s. Trung binh ~2.4 diem sang
 * cung luc tren 20 diem (0.6/5 = 12%): khung 1 px -> 3 px -> 5 px -> tach
 * doi. Diem co dinh theo hash (khong random moi khung), so chu ky nguyen
 * trong 5 s nen khong vet noi khi lap. */
const GLINT_CELL_W = 256;
const GLINT_CELL_H = 160;
const GLINT_CYCLE_S = 5;
const GLINT_LIFE_S = 0.6;
/** P7: 4 bac nuoc cung — muc nuoc chi dung o 4 muc (0 = rong, 3 = lon nhat),
 *  khong troi lien tuc theo trieu. */
const TIDE_STAGES = 4;
/** P7: bien do trieu dung cho chia bac — bang 0.31 cung trong setTime. */
const TIDE_RANGE = 0.31;
/** P7: nguong trieu chia 4 bac — KHONG deu: bac 0 la "nuoc rong" (trieu < 0.08,
 *  cua so thuyen chim chi lo luc buoi trua, an theo check_delta_world "boat
 *  hidden by mid-afternoon": o 0.35 trieu da 0.0955 nen phai qua bac 1).
 *  Cac bac sau chia doan trieu len (0.4, 0.75). Muc bac van chia deu
 *  (0, 1/3, 2/3, 1 cua bien do) — chi thoi diem chuyen bac la khong deu. */
const TIDE_STAGE_CUTS = [0.08, 0.4, 0.75];

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export class DeltaWorld {
  readonly worldW: number;
  readonly worldH: number;
  readonly cols: number;
  readonly rows: number;
  readonly elev: Float32Array;

  /** 0 = lowest ebb, 1 = highest flood of the current night */
  tide: number = 0;
  waterLine: number = LOW_WATER;
  /** P7: bac trieu hien tai (0..TIDE_STAGES-1) — muc nuoc chi nhay theo bac. */
  tideStage = 0;
  /** P7: muc nuoc muc tieu cua bac hien tai (nuoc mo); nuoc tu dung muc nay. */
  stageLine: number = LOW_WATER;
  /** P7: dat khi bac (hoac floodBoost/surge lam doi stageLine) vua doi —
   *  renderWater se huy rebuild dang do va bat dau rebuild moi ve muc bac moi. */
  stageChanged = false;
  /** P7: lan setTime dau tien (mo run/load) — nuoc tu khoi dong cung muc voi
   *  nuoc mo, khong lag. */
  private firstSetTime = true;
  /** P7: nhom nuoc bake 1 lan cung waterElev (Uint8, cung luoi WATER_RES):
   *  0 = nuoc mo (song/kenh — thanh phan nuoc lon nhat), 1 = nuoc tu (ao/vung/
   *  ho — cac thanh phan nuoc rieng biet). O kho mac dinh 0, lan ra tu bo ao. */
  waterGroup: Uint8Array | null = null;
  /** P7: thoi gian bake waterGroup (ms) — phan cua shoreBakeMs. */
  waterGroupBakeMs = 0;
  /** P7: muc nuoc muc tieu cua nhom nuoc tu — cham hon stageLine. */
  stillStageLine: number = LOW_WATER;
  /** P7: thoi diem (wall time, giay) nhom nuoc tu bat kip muc bac moi; -1 = khong cho. */
  private stillCatchUpAt = -1;
  /** P7: muc nuoc cua nhom nuoc tu da ve xong (khoa trigger rebuild). */
  private stillDrawnLine = -1;
  /** P7: muc nuoc muc tieu cua nhom nuoc tu cho rebuild dang chay. */
  private waterTargetStillLine = LOW_WATER;
  /** Night number raises the peak flood a little each night */
  floodBoost: number = 0;
  /** Extra water level from a flash flood (negative while the river drains before the wave) */
  surge: number = 0;
  /** Y tuong 2 (mua): nuoc dang them khi mua to — Game truot theo
   *  weather.intensity moi khung (toi da +0,05 o mua to = ~1/6 bien trieu
   *  0,31). Rieng biet voi `surge` (lu dot xuat) de khong danh nhau. */
  rainSurge: number = 0;
  /** Sluice floods: water raised locally around an open cống, falling off toward the edge of the zone */
  floodZones: { x: number; y: number; r: number; amount: number; level: number }[] = [];
  /** Force the water mask to redraw (a flood zone changed) */
  waterDirty = false;

  /** Extra water level a sluice flood adds here */
  floodBoost2(x: number, y: number): number {
    let b = 0;
    for (const z of this.floodZones) {
      if (z.amount <= 0 || z.level <= this.waterLine) continue;
      const dx = x - z.x;
      const dy = (y - z.y) * 1.3;
      const d2 = dx * dx + dy * dy;
      if (d2 >= z.r * z.r) continue;
      const k = 1 - Math.sqrt(d2) / z.r;
      b = Math.max(b, (z.level - this.waterLine) * z.amount * Math.min(1, k * 2.2));
    }
    return b;
  }

  readonly layout: ChapterLayout;
  pois: DeltaPoi[] = [];
  palms: { x: number; y: number; kind: 'PALM' | 'MANGROVE' | 'BANANA' | 'BUSH' | 'BAN' }[] = [];
  /** Seeded stream for growing houses and groves: the same layout seed always grows the
   *  same village (hand-made layouts carry no seed and keep the old Math.random behaviour) */
  private seedRnd: () => number = Math.random;

  // Created lazily on first render so the simulation also runs outside the browser (self-checks)
  waterCanvas: HTMLCanvasElement | null = null;
  private waterCtx: CanvasRenderingContext2D | null = null;
  private waterImage: ImageData | null = null;
  private waterDrawnLine: number = -1;

  constructor(worldW: number, worldH: number, layout: ChapterLayout = CHAPTERS.BEN_DAU_NGUON) {
    this.layout = layout;
    if (layout.seed !== undefined) this.seedRnd = mulberry32(layout.seed);
    this.worldW = worldW;
    this.worldH = worldH;
    this.cols = Math.ceil(worldW / FINE) + 1;
    this.rows = Math.ceil(worldH / FINE) + 1;
    this.elev = new Float32Array(this.cols * this.rows);
    this.buildElevation();

    this.placePois();
    this.placeHouses();
    this.placePlaza();
    this.placeVegetation();
  }

  // ---------------------------------------------------------------- elevation

  private rawElevation(x: number, y: number): number {
    let e = this.layout.elevation(x, y);
    // Raised ground under boardwalks so they never flood
    for (const b of this.layout.boardwalks) {
      if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) e = Math.max(e, 0.95);
    }
    return e;
  }

  private buildElevation() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.elev[r * this.cols + c] = this.edgeBank(c * FINE, r * FINE, this.rawElevation(c * FINE, r * FINE));
      }
    }
    // Mud-flat caches sit in small dished hollows
    for (const st of this.layout.stamps) this.stampDisc(st.x, st.y, st.r, st.e);
  }

  /**
   * Land slopes down into the river along the west, east and south borders, inside the border fence
   * (walls are 40 units thick), so the map's edge reads as a wavy bank instead of a straight cut.
   */
  private edgeBank(x: number, y: number, e: number): number {
    const d = Math.min(x, this.worldW - x, this.worldH - y);
    const wob = 8 + 8 * Math.sin((x + y) * 0.017) + 5 * Math.sin((x - y) * 0.049);
    const k = Math.max(0, Math.min(1, (d - 4 - wob) / 64));
    const s = k * k * (3 - 2 * k);
    return Math.min(e, LOW_WATER - 0.06 + (e - LOW_WATER + 0.06) * s);
  }

  private stampDisc(x: number, y: number, r: number, value: number) {
    for (let gy = Math.floor((y - r) / FINE); gy <= Math.ceil((y + r) / FINE); gy++) {
      for (let gx = Math.floor((x - r) / FINE); gx <= Math.ceil((x + r) / FINE); gx++) {
        if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) continue;
        if (Math.hypot(gx * FINE - x, gy * FINE - y) <= r) this.elev[gy * this.cols + gx] = value;
      }
    }
  }

  elevationAt(x: number, y: number): number {
    const fx = Math.max(0, Math.min(this.cols - 1.001, x / FINE));
    const fy = Math.max(0, Math.min(this.rows - 1.001, y / FINE));
    const c = Math.floor(fx);
    const r = Math.floor(fy);
    const tx = fx - c;
    const ty = fy - r;
    const i = r * this.cols + c;
    const a = this.elev[i];
    const b = this.elev[i + 1];
    const d = this.elev[i + this.cols];
    const e = this.elev[i + this.cols + 1];
    return a + (b - a) * tx + (d - a) * ty + (a - b - d + e) * tx * ty;
  }

  /** Water depth (0 when dry) at a world point. */
  depthAt(x: number, y: number): number {
    return Math.max(0, this.waterLine + (this.floodZones.length ? this.floodBoost2(x, y) : 0) - this.elevationAt(x, y));
  }

  isWet(x: number, y: number): boolean {
    return this.depthAt(x, y) > 0;
  }

  // ---------------------------------------------------------------- land pieces

  /** Connected pieces of walkable ground, built lazily on the elevation grid and cached.
   *  Walkable means the ground is above the deep water (elevation >= 0: dry at noon, at
   *  most ankle-deep on the way home, and always climbable toward shallower ground — the
   *  same rule the player gets in keepOutOfDeepWater), so a river or canal splits the map
   *  but a low-tide sandbar, a mudflat bridgehead or a bridge does not — boardwalks count
   *  as land, because the ground under them is raised. */
  private landComp: Int32Array | null = null;

  private buildLand() {
    if (this.landComp) return;
    const comp = new Int32Array(this.cols * this.rows).fill(-1);
    let n = 0;
    const stack: number[] = [];
    for (let i = 0; i < comp.length; i++) {
      if (this.elev[i] < 0 || comp[i] >= 0) continue;
      comp[i] = n;
      stack.push(i);
      while (stack.length) {
        const j = stack.pop()!;
        const c = j % this.cols;
        for (const k of [j - this.cols, j + this.cols, c > 0 ? j - 1 : -1, c < this.cols - 1 ? j + 1 : -1]) {
          if (k < 0 || k >= comp.length || comp[k] >= 0 || this.elev[k] < 0) continue;
          comp[k] = n;
          stack.push(k);
        }
      }
      n++;
    }
    this.landComp = comp;
  }

  /** Which piece of walkable ground a point stands on (-1 = water too deep to walk) */
  landId(x: number, y: number): number {
    this.buildLand();
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(x / FINE)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor(y / FINE)));
    return this.landComp![r * this.cols + c];
  }

  /** Can someone walk from (ax, ay) to (bx, by) without crossing water too deep to wade? */
  sameLand(ax: number, ay: number, bx: number, by: number): boolean {
    const a = this.landId(ax, ay);
    return a >= 0 && a === this.landId(bx, by);
  }

  /**
   * Audit 5 F#2: them 1 cau (boardwalk) vao layout SAU KHI DeltaWorld da
   * dung — dung cho cau noi vung khoa bi song sau ngan cach voi lang.
   * Nang luoi cao do duoi cau len 0.95 (giong rawElevation luc dung) +
   * huy cache lien thong + cap nhat waterElev/truong bo neu da bake, de
   * depthAt/landId/render nuoc dung ngay. Chi goi luc setup run (truoc
   * khi nguoi choi di vao vung) — cau khong anh huong POI/nha da dat.
   */
  addBoardwalk(b: { x: number; y: number; w: number; h: number }): void {
    this.layout.boardwalks.push({ x: b.x, y: b.y, w: b.w, h: b.h });
    const c0 = Math.max(0, Math.floor((b.x - 4) / FINE));
    const c1 = Math.min(this.cols - 1, Math.floor((b.x + b.w + 4) / FINE));
    const r0 = Math.max(0, Math.floor((b.y - 4) / FINE));
    const r1 = Math.min(this.rows - 1, Math.floor((b.y + b.h + 4) / FINE));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cx = c * FINE;
        const cy = r * FINE;
        if (cx >= b.x - 4 && cx <= b.x + b.w + 4 && cy >= b.y - 4 && cy <= b.y + b.h + 4) {
          const i = r * this.cols + c;
          if (this.elev[i] < 0.95) this.elev[i] = 0.95;
        }
      }
    }
    this.landComp = null;
    // waterElev lay mau tu elevationAt luc bake dau — cap nhat cac o duoi
    // cau roi bake lai truong bo/nhom nuoc, danh dau ve lai mask nuoc.
    if (this.waterElev && this.waterCanvas) {
      const w = this.waterCanvas.width;
      const h = this.waterCanvas.height;
      const x0 = Math.max(0, Math.floor(b.x / WATER_RES));
      const x1 = Math.min(w - 1, Math.floor((b.x + b.w) / WATER_RES));
      const y0 = Math.max(0, Math.floor(b.y / WATER_RES));
      const y1 = Math.min(h - 1, Math.floor((b.y + b.h) / WATER_RES));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) this.waterElev[y * w + x] = this.elevationAt(x * WATER_RES, y * WATER_RES);
      }
      this.buildShoreFields(w, h);
      this.buildWaterGroups(w, h);
      this.waterCellLine = -1;
      this.waterDirty = true;
    }
  }

  /**
   * Audit 5 F#2: dam bao co duong bo tu lang toi rect (1 vung khoa) —
   * kiem tra bang sameLand (dat elev >= 0 + cau, cung luat voi
   * keepOutOfDeepWater). Neu chua toi duoc, bac 1 cau thang (ngang/doc)
   * ngan nhat tu dat lien cua lang toi diem kho trong rect; tranh cat qua
   * cac rect vung khac (avoidRects) de cau khong bi khoa theo vung chua mo
   * (flood zone cua vung khac van ngap cau). Tra true neu toi duoc (san co
   * hoac vua bac cau xong). Gap cau toi da 2400u.
   */
  ensureWalkableToRect(rect: { x: number; y: number; w: number; h: number }, avoidRects: { x: number; y: number; w: number; h: number }[] = []): boolean {
    const village = this.village;
    const villageComp = this.landId(village.x, village.y);
    if (villageComp < 0) return false;
    const dry: { x: number; y: number }[] = [];
    for (let y = rect.y + 40; y < rect.y + rect.h; y += 80) {
      for (let x = rect.x + 40; x < rect.x + rect.w; x += 80) {
        if (this.elevationAt(x, y) >= 0.15) dry.push({ x, y });
      }
    }
    if (!dry.length) return false;
    for (const p of dry) if (this.sameLand(village.x, village.y, p.x, p.y)) return true;
    // Tim cau thang ngan nhat: tu moi diem kho, que 4 huong tren luoi FINE
    // toi o dat thuoc cum lang. O dat cua cum khac (ke ca cum cua chinh
    // diem kho) KHONG chan: cau boardwalk bac qua ca dat trung gian, chi
    // can dau kia cham cum lang — dung som o cum khac la loi khien cau
    // khong bao gio tim thay (5 seed con lai cua audit 5).
    const comp = this.landComp!;
    const MAX_GAP = 2400;
    const crossesAvoid = (x0: number, y0: number, x1: number, y1: number): boolean => {
      for (const r of avoidRects) {
        if (y0 === y1) {
          if (y0 >= r.y && y0 <= r.y + r.h && Math.min(x0, x1) < r.x + r.w && Math.max(x0, x1) > r.x) return true;
        } else if (x0 >= r.x && x0 <= r.x + r.w && Math.min(y0, y1) < r.y + r.h && Math.max(y0, y1) > r.y) return true;
      }
      return false;
    };
    let best: { x0: number; y0: number; x1: number; y1: number; horiz: boolean; gap: number } | null = null;
    for (const p of dry) {
      const c0 = Math.floor(p.x / FINE);
      const r0 = Math.floor(p.y / FINE);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        let cc = c0;
        let rr = r0;
        let gap = 0;
        let hit: { c: number; r: number } | null = null;
        while (gap < MAX_GAP) {
          cc += dc;
          rr += dr;
          gap += FINE;
          if (cc < 0 || rr < 0 || cc >= this.cols || rr >= this.rows) break;
          const id = comp[rr * this.cols + cc];
          if (id < 0) continue; // nuoc — cau se bac qua
          if (id === villageComp) {
            hit = { c: cc, r: rr };
            break;
          }
          // Dat cua cum khac (cum cua diem kho / cum trung gian): cau bac
          // qua chu khong dung lai — chi cum lang moi la dich.
          continue;
        }
        if (!hit) continue;
        const hx = hit.c * FINE + FINE / 2;
        const hy = hit.r * FINE + FINE / 2;
        const horiz = dr === 0;
        if (crossesAvoid(horiz ? Math.min(p.x, hx) : p.x, horiz ? p.y : Math.min(p.y, hy), horiz ? Math.max(p.x, hx) : p.x, horiz ? p.y : Math.max(p.y, hy))) continue;
        if (!best || gap < best.gap) best = { x0: p.x, y0: p.y, x1: hx, y1: hy, horiz, gap };
      }
    }
    if (!best) return false;
    const sn = (v: number) => Math.round(v / 2) * 2;
    if (best.horiz) {
      this.addBoardwalk({ x: sn(Math.min(best.x0, best.x1)), y: sn(best.y0 - 17), w: sn(Math.abs(best.x1 - best.x0)), h: 34 });
    } else {
      this.addBoardwalk({ x: sn(best.x0 - 22), y: sn(Math.min(best.y0, best.y1)), w: 44, h: sn(Math.abs(best.y1 - best.y0)) });
    }
    // Kiem lai sau khi bac cau (dat duoi cau da nang len 0.95).
    for (const p of dry) if (this.sameLand(village.x, village.y, p.x, p.y)) return true;
    return false;
  }

  // ---------------------------------------------------------------- tide

  /** Tide follows the day: lowest at noon (0.25), highest at midnight (0.75). */
  setTime(time01: number) {
    this.tide = 0.5 - 0.5 * Math.cos((time01 - 0.25) * Math.PI * 2);
    // P7: 4 bac cung — bac theo nguong TIDE_STAGE_CUTS (khong deu, xem tren);
    // muc nuoc nhay theo bac, khong troi lien tuc. floodBoost/surge van cong
    // vao muc bac (chi doi o su kien roi rac: sang dem, lu, mo cong).
    const stage = this.tide < TIDE_STAGE_CUTS[0] ? 0 : this.tide < TIDE_STAGE_CUTS[1] ? 1 : this.tide < TIDE_STAGE_CUTS[2] ? 2 : 3;
    const line = LOW_WATER + (stage / (TIDE_STAGES - 1)) * (TIDE_RANGE + this.floodBoost) + this.surge + this.rainSurge;
    // P7-2: lan setTime dau tien (mo run/load): nuoc tu khoi dong cung muc voi
    // nuoc mo, khong lag (khong thi ao "day len" ngay sau khi vao run).
    if (this.firstSetTime) {
      this.firstSetTime = false;
      this.tideStage = stage;
      this.stageLine = line;
      this.stillStageLine = line;
    } else if (stage !== this.tideStage || line !== this.stageLine) {
      this.tideStage = stage;
      this.stageLine = line;
      this.stageChanged = true;
    }
    this.waterLine = this.stageLine;
    // P1: huong nang theo cung ngay/dem — giong cong thuc shadowDir trong
    // day_cycle.ts (arc 0->PI ban ngay, 0.45+sin(arc)*0.25 lech ve truoc de bong
    // van thay duoc). Dai sang nam ve phia doi dien mat troi = huong bong do.
    const arc = (time01 < 0.5 ? time01 / 0.5 : (time01 - 0.5) / 0.5) * Math.PI;
    let dx = -Math.cos(arc);
    let dy = 0.45 + Math.sin(arc) * 0.25;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const night = time01 > 0.55 && time01 < 0.95;
    // Ngay: manh nhat luc troi dung bong (sin arc = 1); dem: vet trang yeu hon.
    const strength = night ? 0.45 : 0.55 + 0.45 * Math.sin(arc);
    const sector = Math.round(((Math.atan2(dy, dx) / (Math.PI * 2)) * 16 + 16) % 16);
    const key = sector * 20 + Math.round(strength * 10) * 2 + (night ? 1 : 0);
    if (key !== this.waterSkyKey) {
      this.waterSkyKey = key;
      this.skyDirX = dx;
      this.skyDirY = dy;
      this.skyStrength = strength;
      this.waterSkyDirty = true;
    }
  }

  // ---------------------------------------------------------------- spawning

  /** A deep-water point at least `minDist` from the player (Người Chìm crawl out of the river). */
  pickNightSpawn(px: number, py: number, minDist: number = 520): { x: number; y: number } | null {
    for (let i = 0; i < 40; i++) {
      const x = 80 + Math.random() * (this.worldW - 160);
      const y = 160 + Math.random() * (this.worldH - 240);
      if (this.depthAt(x, y) < 0.05) continue;
      if (Math.hypot(x - px, y - py) < minDist) continue;
      return { x, y };
    }
    return null;
  }

  // ---------------------------------------------------------------- POIs

  private placePois() {
    const p = (id: string, kind: PoiKind, x: number, y: number, extra: Partial<DeltaPoi> = {}): DeltaPoi => ({
      id,
      kind,
      x,
      y,
      elev: this.elevationAt(x, y),
      done: false,
      ...extra,
    });
    this.pois = this.layout.pois.map((spec) => p(spec.id, spec.kind, spec.x, spec.y, { page: spec.page, name: spec.name, role: spec.role }));
    this.layout.lanterns.forEach(([x, y], i) => this.pois.push(p(`lantern_${i}`, 'LANTERN', x, y)));
  }

  get village() {
    return this.layout.village;
  }

  /** Is (x, y) on one of the dirt paths (within margin of its centre line)? */
  onPath(x: number, y: number, margin: number): boolean {
    for (const s of this.layout.paths) {
      const dx = s.x1 - s.x0;
      const dy = s.y1 - s.y0;
      const t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (y - s.y0) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x - s.x0 - dx * t, y - s.y0 - dy * t) < margin) return true;
    }
    return false;
  }

  /** Inside a house or its front yard (with a margin) */
  inHouse(x: number, y: number, margin: number): boolean {
    return this.houses.some((h) => x > h.x - margin && x < h.x + h.w + margin && y > h.y - margin && y < h.y + h.h + margin + 30);
  }

  /** Strictement trong than nha (khong tinh san truoc 30 don vi): dan lang khong duoc buoc vao.
   *  Cua o y = h.y + h.h + 14, ngoai chan nay nen dan van ra vao duoc. */
  inHouseFootprint(x: number, y: number): boolean {
    return this.houses.some((h) => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.h);
  }

  /** San choi chung bang be tong giua lang: tam + kich thuoc day du + goc.
   *  Tinh mot lan trong constructor (sau khi moc nha) nen floor bake va logic game
   *  doc chung mot hinh chu nhat. */
  plaza: { x: number; y: number; w: number; h: number; x0: number; y0: number; x1: number; y1: number } = { x: 0, y: 0, w: 0, h: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  /** Vach ke tro choi tren san: ban o an quan (tay tren), o lo co (dong duoi),
   *  vong tron giua san — game.ts neo diem choi vao dung cac vi tri nay. */
  plazaMarks: { oaq: { x: number; y: number }; loco: { x: number; y: number }; circleR: number; boardW: number; boardH: number; hopS: number } = { oaq: { x: 0, y: 0 }, loco: { x: 0, y: 0 }, circleR: 36, boardW: 96, boardH: 48, hopS: 28 };

  /** Diem co nam trong san be tong khong (margin mo rong ra ngoai)? */
  inPlaza(x: number, y: number, margin: number = 0): boolean {
    return x >= this.plaza.x0 - margin && x < this.plaza.x1 + margin && y >= this.plaza.y0 - margin && y < this.plaza.y1 + margin;
  }

  /** Co o luoi theo co san: 96 world neu san du rong ca hai chieu (>= 480x300),
   *  khong thi 64 de san hep van du o cho 4 dan san (o 96 tren san hep chi con 3-7 o
   *  vi vong tron/vach ke an mat). San khong doi trong run nen co o on dinh. */
  private get plazaCellSize(): number {
    return this.plaza.w >= 480 && this.plaza.h >= 300 ? 96 : 64;
  }

  /** Luoi o tren san: o thu i (bo qua o giu cho vong tron/ban/o lo co va
   *  o khong kho hoac trong nha), tra ve tam o hoac null khi san het o. Dan SQUARE
   *  moi nguoi mot o nen tam o cach nhau toi thieu mot o, khong dinh nhau duoc. */
  plazaCell(i: number): { x: number; y: number } | null {
    const CELL = this.plazaCellSize;
    const cols = Math.floor(this.plaza.w / CELL);
    const rows = Math.floor(this.plaza.h / CELL);
    let seen = -1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = this.plaza.x0 + c * CELL + CELL / 2;
        const y = this.plaza.y0 + r * CELL + CELL / 2;
        // Giu cho: vong tron giua san, ban o an quan, o lo co
        if (Math.hypot(x - this.plaza.x, y - this.plaza.y) < this.plazaMarks.circleR + CELL / 2) continue;
        if (Math.hypot(x - this.plazaMarks.oaq.x, y - this.plazaMarks.oaq.y) < CELL) continue;
        if (Math.hypot(x - this.plazaMarks.loco.x, y - this.plazaMarks.loco.y) < CELL) continue;
        // Chi dung o kho, khong trong nha
        if (this.elevationAt(x, y) <= 0.4 || this.inHouseFootprint(x, y)) continue;
        seen++;
        if (seen === i) return { x, y };
      }
    }
    return null;
  }

  /** Diem random trong o grid con thu i: lay tam o tu plazaCell roi lech ngau nhien
   *  trong o (chua le CELL/4 moi mep) de NPC khong dung dung tam o thanh hang ngay
   *  ngan. Le toi da CELL/4 nen 2 NPC o ke nhau van cach nhau it nhat CELL/2.
   *  Thu toi da 8 lan de diem van kho, khong trong nha; het luot thi tra tam o. */
  /** Khoang cach toi thieu giua 2 diem dung tren san (7.3): bang nguong day
   *  tach dan idle o villagers.ts (40) — cap dan gan nhat luc seed phai >= 40.
   *  plazaCellSpot chi nhan diem tranh (avoid) khi lech jitter; diem roi ve tam
   *  o (fallback) van an toan: tam o cach tam o khac it nhat CELL, diem da dat
   *  lech khoi tam o cua no toi da (CELL/4)*sqrt(2) nen tam o cach diem do it
   *  nhat CELL*(1 - sqrt(2)/4) = 41.3 o CELL=64, 62 o CELL=96. */
  plazaCellSpot(i: number, avoid: { x: number; y: number }[] = []): { x: number; y: number } | null {
    const c = this.plazaCell(i);
    if (!c) return null;
    const CELL = this.plazaCellSize;
    const j = CELL / 4;
    for (let k = 0; k < 8; k++) {
      const x = c.x + (Math.random() - 0.5) * 2 * j;
      const y = c.y + (Math.random() - 0.5) * 2 * j;
      if (this.elevationAt(x, y) > 0.4 && !this.inHouseFootprint(x, y) && avoid.every((o) => Math.hypot(o.x - x, o.y - y) >= 40)) return { x, y };
    }
    return c;
  }

  /** San be tong random theo seed: rong ~840, cao ~555 (75% cua ~1120x740 truoc day; gap doi tb cu 637x341 nho giu khoang trong
   *  quanh tam lang cho san moc; nha chan thi co lai),
   *  moc tu tam lang
   *  (hat giong 80x60, tam lang khong bao gio nam trong nha — do o 36 world mep
   *  nha gan tam nhat la 103) roi mo tung phia 20 world mot buoc, dung khi cham
   *  dich random hoac nha gan nhat (+24 de khong de len cua nha). San luon giu
   *  duoc tam lang ben trong, hinh dang lech theo nha xung quanh nhu san that. */
  /** Khoảng trống chữ nhật quanh tâm làng giữ cho sân mọc (GĐ2 nới làng): nửa rộng 0.58r,
   *  nửa cao 0.38r. Nhà không được lấn vào vùng này (xem fits) nên sân mọc tới ~1120x740
   *  thay vì ~640x340 như trước — vòng nhà quanh làng mới là giới hạn thật của sân.
   *  Góc khoảng trống (~0.69r) nằm trong vùng khô của gò làng mới (tới ~0.85r) nên nhà
   *  còn vành đai khô mà đứng; khoảng trống cũ 0.72r/0.48r đẩy góc ra ngoài gò, Rừng Đước
   *  chỉ còn 4 nhà/trung bình, có thế giới 1 nhà. */
  private get plazaReserve(): { hw: number; hh: number } {
    const r = this.layout.village.r;
    return { hw: r * 0.58, hh: r * 0.38 };
  }

  private placePlaza() {
    const v = this.layout.village;
    const r = this.seedRnd;
    // GĐ2 nới làng: đích sân chặn theo khoảng trống đã giữ (sân mọc tới ~1120x740)
    // thay vì đích cũ 1280-2080 mà nhà chặn mất.
    // Plaza 75%: chỉ thu đích mọc (×0.75), nhà và khoảng trống giữ nhà không đổi
    // nên vòng nhà vẫn ở yên, sân chỉ nhỏ lại quanh tâm làng.
    const res = this.plazaReserve;
    const tW = Math.min(640 + r() * 400, res.hw) * PLAZA_SCALE;
    const tH = Math.min(440 + r() * 280, res.hh) * PLAZA_SCALE;
    let x0 = v.x - 40;
    let x1 = v.x + 40;
    let y0 = v.y - 30;
    let y1 = v.y + 30;
    const hitsHouse = (nx0: number, ny0: number, nx1: number, ny1: number) =>
      this.houses.some((h) => nx0 < h.x + h.w + 24 && nx1 > h.x - 24 && ny0 < h.y + h.h + 24 && ny1 > h.y - 24);
    let grew = true;
    while (grew) {
      grew = false;
      if (v.x - x0 < tW && !hitsHouse(x0 - 20, y0, x1, y1)) { x0 -= 20; grew = true; }
      if (x1 - v.x < tW && !hitsHouse(x0, y0, x1 + 20, y1)) { x1 += 20; grew = true; }
      if (v.y - y0 < tH && !hitsHouse(x0, y0 - 20, x1, y1)) { y0 -= 20; grew = true; }
      if (y1 - v.y < tH && !hitsHouse(x0, y0, x1, y1 + 20)) { y1 += 20; grew = true; }
    }
    this.plaza = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, x0, y0, x1, y1 };
    // Vach ke: ban o an quan o tay tren, o lo co o dong duoi (cheo nhau de khong
    // de len vong tron giua san), moi vach cach mep san it nhat 8 world.
    const bw = Math.max(56, Math.min(96, Math.floor(this.plaza.w * 0.24)));
    const bh = Math.floor(bw / 2);
    const hs = Math.max(16, Math.min(28, Math.floor(this.plaza.h / 8)));
    const oaqY = this.plaza.y - Math.min(Math.floor(this.plaza.h * 0.22), Math.floor(this.plaza.h / 2) - Math.floor(bh / 2) - 8);
    const locoY = this.plaza.y + Math.min(Math.floor(this.plaza.h * 0.22), Math.floor(this.plaza.h / 2) - 3 * hs - 8);
    this.plazaMarks = {
      oaq: { x: this.plaza.x0 + Math.floor(bw / 2) + 12, y: oaqY },
      loco: { x: this.plaza.x1 - hs - 8, y: locoY },
      circleR: 36,
      boardW: bw,
      boardH: bh,
      hopS: hs,
    };
  }

  /** The chapter's fixed houses plus the ones this run grew along the village paths */
  houses: Rect[] = [];

  /**
   * A village that grows differently every run, the way Minecraft villages do: houses line the
   * paths that leave the village square, mostly facing the path, only on ground that stays dry at
   * high tide, clear of the paths themselves, the boardwalks, the points of interest and each other.
   */
  private placeHouses() {
    const L = this.layout;
    const rnd = this.seedRnd;
    const weights = [4, 3, 2, 2, 2];
    const pickStyle = () => {
      let t = rnd() * weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < weights.length; i++) if ((t -= weights[i]) < 0) return i;
      return 0;
    };
    const sizeFor = (style: number) =>
      // footprints to scale (1 m is about 32 units): a hut ~5 m wide, houses 6-9 m
      style === 3 ? { w: 150 + rnd() * 30, h: 92 + rnd() * 14 } : style === 1 ? { w: 240 + rnd() * 60, h: 120 + rnd() * 20 } : { w: 200 + rnd() * 60, h: 108 + rnd() * 20 };
    this.houses = L.houses.map((h) => ({ ...h, style: pickStyle() }));
    const segDist = (px: number, py: number, s: Seg) => {
      const dx = s.x1 - s.x0;
      const dy = s.y1 - s.y0;
      const t = Math.max(0, Math.min(1, ((px - s.x0) * dx + (py - s.y0) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(px - s.x0 - dx * t, py - s.y0 - dy * t);
    };
    const fits = (x: number, y: number, w: number, h: number) => {
      if (x < 140 || y < 280 || x + w > this.worldW - 140 || y + h > this.worldH - 140) return false;
      // GĐ2 nới làng: giữ khoảng trống chữ nhật quanh tâm làng cho sân mọc tới ~2x
      // (rộng ~1120, cao ~740): nhà không được lấn vào vùng này (cộng 24 world mép
      // như kiểm tra sân), nếu không sân mọc tới đâu nhà chặn tới đó.
      const res = this.plazaReserve;
      if (x < L.village.x + res.hw + 24 && x + w > L.village.x - res.hw - 24 && y < L.village.y + res.hh + 24 && y + h > L.village.y - res.hh - 24) return false;
      // dry at the highest tide, house and front yard
      for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) if (this.rawElevation(x + (w * i) / 3, y + ((h + 30) * j) / 3) < 0.505) return false;
      const cx = x + w / 2;
      const cy = y + h / 2;
      // the door itself (what the villagers walk out of) must stay dry at peak flood too —
      // the 4x4 grid above can straddle a dip between samples, which once left a door wet
      if (this.rawElevation(cx, y + h + 10) < 0.51 || this.rawElevation(x + 10, y + h + 10) < 0.51 || this.rawElevation(x + w - 10, y + h + 10) < 0.51) return false;
      if (Math.hypot(cx - L.village.x, cy - L.village.y) < Math.min(170, L.village.r * 0.3)) return false; // keep the square open
      // side gap for the eaves; a vertical gap tall enough for the lower house's walls and roof
      for (const o of this.houses) if (x < o.x + o.w + 48 && x + w + 48 > o.x && y < o.y + o.h + 170 && y + h + 170 > o.y) return false;
      for (const b of L.boardwalks) if (x < b.x + b.w + 40 && x + w + 40 > b.x && y < b.y + b.h + 40 && y + h + 40 > b.y) return false;
      for (const p of this.pois) if (p.x > x - 70 && p.x < x + w + 70 && p.y > y - 70 && p.y < y + h + 70) return false;
      for (const [lx, ly] of L.lanterns) if (lx > x - 50 && lx < x + w + 50 && ly > y - 50 && ly < y + h + 50) return false;
      for (const b of L.barrels) if (b.x > x - 50 && b.x < x + w + 50 && b.y > y - 50 && b.y < y + h + 50) return false;
      for (const s of L.paths) {
        for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) if (segDist(x + (w * i) / 4, y + ((h + 24) * j) / 2, s) < 26) return false;
      }
      return true;
    };
    const reach = L.village.r * 3;
    /** From a door: a few steps straight out, then a bend to the nearest road (or the square's edge) */
    const roads = L.paths.slice();
    const footpath = (dx: number, dy: number) => {
      let best = { x: L.village.x, y: L.village.y, d: Infinity };
      const plazaR = L.village.r * 0.3;
      const pa = Math.atan2((dy - L.village.y) / 0.8, dx - L.village.x);
      const ex = L.village.x + Math.cos(pa) * plazaR;
      const ey = L.village.y + Math.sin(pa) * plazaR * 0.8;
      best = { x: ex, y: ey, d: Math.hypot(ex - dx, ey - dy) };
      for (const s of roads) {
        const vx = s.x1 - s.x0;
        const vy = s.y1 - s.y0;
        const t = Math.max(0, Math.min(1, ((dx - s.x0) * vx + (dy - s.y0) * vy) / (vx * vx + vy * vy || 1)));
        const px = s.x0 + vx * t;
        const py = s.y0 + vy * t;
        const d = Math.hypot(px - dx, py - dy);
        if (d < best.d) best = { x: px, y: py, d };
      }
      if (best.d > 600) return;
      const sy = dy + 28;
      L.paths.push({ x0: dx, y0: dy, x1: dx, y1: sy }, { x0: dx, y0: sy, x1: best.x, y1: sy }, { x0: best.x, y0: sy, x1: best.x, y1: best.y });
    };
    const target = L.houses.length ? 8 + Math.floor(rnd() * 5) : 14 + Math.floor(rnd() * 7);
    let added = 0;
    for (let attempt = 0; attempt < 6000 && added < target; attempt++) {
      // every third try: a house round the village square rather than along a road
      if (attempt % 3 === 2) {
        const style = pickStyle();
        const { w, h } = sizeFor(style);
        const a = rnd() * Math.PI * 2;
        const d = L.village.r * (0.32 + rnd() * 0.55);
        const x = Math.round((L.village.x + Math.cos(a) * d - w / 2) / 2) * 2;
        const y = Math.round((L.village.y + Math.sin(a) * d * 0.8 - h / 2) / 2) * 2;
        const W2 = Math.round(w / 2) * 2;
        const H2 = Math.round(h / 2) * 2;
        if (fits(x, y, W2, H2)) {
          this.houses.push({ x, y, w: W2, h: H2, style });
          // a footpath from the door to the square (generated worlds only: hand-made layouts are shared)
          if (!L.houses.length) footpath(x + W2 / 2, y + H2 + 8);
          added++;
        }
        continue;
      }
      const s = L.paths[Math.floor(rnd() * L.paths.length)];
      const t = 0.08 + rnd() * 0.9;
      const px = s.x0 + (s.x1 - s.x0) * t;
      const py = s.y0 + (s.y1 - s.y0) * t;
      if (Math.hypot(px - L.village.x, py - L.village.y) > reach) continue;
      const style = pickStyle();
      const { w, h } = sizeFor(style);
      // the side of the path: above it (front door onto the path) three times out of four
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) || 1;
      let nx = -(s.y1 - s.y0) / len;
      let ny = (s.x1 - s.x0) / len;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      if (rnd() < 0.25) {
        nx = -nx;
        ny = -ny;
      }
      const off = 40 + rnd() * 40;
      const cx = px + nx * (off + h / 2);
      const cy = py + ny * (off + h / 2) - (ny < 0 ? h * 0.2 : 0);
      const x = Math.round((cx - w / 2) / 2) * 2;
      const y = Math.round((cy - h / 2) / 2) * 2;
      const W = Math.round(w / 2) * 2;
      const H = Math.round(h / 2) * 2;
      if (!fits(x, y, W, H)) continue;
      this.houses.push({ x, y, w: W, h: H, style });
      if (!L.houses.length) footpath(x + W / 2, y + H + 8);
      added++;
    }
  }

  /** Is this POI above water right now? */
  isExposed(poi: DeltaPoi): boolean {
    return poi.elev > this.waterLine + 0.004;
  }

  findInteractable(x: number, y: number, range: number = 70): DeltaPoi | null {
    let best: DeltaPoi | null = null;
    let bestD = range;
    for (const poi of this.pois) {
      if ((poi.done && poi.kind !== 'SHRINE' && poi.kind !== 'RUINED_SHRINE') || !this.isExposed(poi)) continue;
      const d = Math.hypot(poi.x - x, poi.y - y);
      if (d < bestD) {
        bestD = d;
        best = poi;
      }
    }
    return best;
  }

  get builtLanterns(): DeltaPoi[] {
    return this.pois.filter((p) => p.kind === 'LANTERN' && p.done);
  }

  // ---------------------------------------------------------------- vegetation

  private placeVegetation() {
    // a fresh seed every run, so the groves grow somewhere else each time
    let seed = Math.floor(this.seedRnd() * 4294967296);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const blocked = (x: number, y: number) => {
      const L = this.layout;
      if (this.inPlaza(x, y)) return true;
      for (const h of this.houses) if (x > h.x - 50 && x < h.x + h.w + 50 && y > h.y - 70 && y < h.y + h.h + 40) return true;
      // canopies are wide and trees south of a bridge are drawn over it, so keep well clear
      for (const b of L.boardwalks) if (x > b.x - 70 && x < b.x + b.w + 70 && y > b.y - 50 && y < b.y + b.h + 130) return true;
      if (this.onPath(x, y, 34)) return true;
      for (const poi of this.pois) if (Math.hypot(poi.x - x, poi.y - y) < 60) return true;
      return Math.hypot(x - L.village.x, y - L.village.y) < L.village.r * 0.6;
    };
    for (let i = 0; i < 900 && this.palms.length < 95; i++) {
      const x = 80 + rand() * (this.worldW - 160);
      const y = 220 + rand() * (this.worldH - 300);
      const e = this.elevationAt(x, y);
      if (blocked(x, y) || this.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 70)) continue;
      // Coconut palms on the banks, mangroves in the tidal mud; each seeds a small grove of its kind
      let kind: 'PALM' | 'MANGROVE' | 'BAN' | null = null;
      if (e > 0.36 && e < 0.62 && rand() < this.layout.palmChance) kind = 'PALM';
      else if (e > 0.2 && e < this.layout.mangroveMax) kind = rand() < 0.25 ? 'BAN' : 'MANGROVE'; // fixleft step 5: 25% duoc thanh ban (cung dai bun trieu)
      if (!kind) continue;
      this.palms.push({ x, y, kind });
      const grove = Math.floor(rand() * 4);
      for (let k = 0; k < grove; k++) {
        const a = rand() * Math.PI * 2;
        const d = 60 + rand() * 60;
        const gx = x + Math.cos(a) * d;
        const gy = y + Math.sin(a) * d * 0.7;
        const ge = this.elevationAt(gx, gy);
        const sameBand = kind === 'PALM' ? ge > 0.36 && ge < 0.66 : ge > 0.2 && ge < this.layout.mangroveMax;
        if (!sameBand || blocked(gx, gy) || this.palms.some((t) => Math.hypot(t.x - gx, t.y - gy) < 54)) continue;
        this.palms.push({ x: gx, y: gy, kind });
      }
    }
    // User chot 2026-12-03 (QA N5 -> bat buoc): moi seed co it nhat 1 cay ban.
    // Neu vong chinh khong sinh duoc BAN nao (P~4%) thi doi cay duoc dau tien
    // thanh BAN — giu nguyen tong so cay, chi doi loai. Thuc te luon co duoc
    // (~11 cay/seed) nen truong hop khong co duoc nao khong xay ra.
    if (!this.palms.some((t) => t.kind === 'BAN')) {
      const mg = this.palms.find((t) => t.kind === 'MANGROVE');
      if (mg) mg.kind = 'BAN';
    }
    // Banana plants hug the houses; bushes dot the high ground
    for (const h of this.houses) {
      for (const [x, y] of [
        [h.x - 70, h.y + h.h - 10],
        [h.x + h.w + 80, h.y + h.h + 30],
      ]) {
        if (rand() < 0.75 && this.elevationAt(x, y) > 0.45 && !this.pois.some((p) => Math.hypot(p.x - x, p.y - y) < 50) && !this.inHouse(x, y, 30) && !this.onPath(x, y, 30)) this.palms.push({ x, y, kind: 'BANANA' });
      }
    }
    for (let i = 0; i < 600; i++) {
      const x = 80 + rand() * (this.worldW - 160);
      const y = 220 + rand() * (this.worldH - 300);
      const e = this.elevationAt(x, y);
      if (e < 0.5 || blocked(x, y) || this.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 60)) continue;
      this.palms.push({ x, y, kind: rand() < 0.3 ? 'BANANA' : 'BUSH' });
      if (this.palms.length > 110) break;
    }
  }

  // ---------------------------------------------------------------- floor art

  /** Paints the static ground (riverbed, mud flats, grass, village yard, paths, boardwalks) into ctx. */
  /** Paints the static ground (riverbed, mud flats, grass, village yard, paths, boardwalks) into ctx.
   * P15 phase 1: 1 don vi/diem (vw = W, vh = H) — khong con canvas nho upscale 2x.
   * - Khong dither Bayer tren mang lon: chi giu o vien duong (dai chuyen tiep 16-19).
   * - 3 tang chi tiet: vi mo = nhieu tan thap chu ky ~320 (lech sang +-3%);
   *   trung = vet am/vet banh xe/dau chan theo nhieu /24 (mang 20-60 don vi);
   *   vi mo = soi/co con/vo/la thua (speck + stamp, ~1/440 diem nen).
   * - Chuoi mep nuoc 5 bac theo khoang cach that toi duong dong muc e=0.33
   *   (uoc luong qua gradient do cao): dat am 0-3 don vi phia nuoc, soi/bot 0-2 don vi phia kho.
   * - Toc do: do cao + nhieu duoc noi suy song tuyen tang dan theo hang quet
   *   (khong goi elevationAt/valueNoise theo diem); hillshade lay tu gradient
   *   giai tich cua truong do cao (eDx, eGy), mep bo uoc luong bang gradient.
   */
  paintFloor(ctx: CanvasRenderingContext2D, horizonY: number) {
    const W = this.worldW;
    const H = this.worldH;
    const vw = W;
    const vh = H;
    const img = ctx.createImageData(vw, vh);
    const px = new Uint32Array(img.data.buffer);
    const rgb = (hex: number) => 0xff000000 | ((hex & 0xff) << 16) | (hex & 0xff00) | ((hex >> 16) & 0xff);

    // P15 phase 3: nen tram xuong — moi tong giam bao hoa 15-25% (do HSL),
    // chi dung mau DA CO trong src/ (trung tinh audit_palette, khong mau moi).
    // Tai su dung literal: #6a5a42 (MUD[1]/SILT[1]/PATH_EDGE), #7a6a4a
    // (SILT[0]/YARD[1]/PATH[1]), #8a7a5a (YARD[0]/PATH[0]), #4a3a2a (MUD[2]/BANK).
    // Ngoai le co ghi chu: BED[1] -6%, MUD[2] -10%, SILT[0] -12%, YARD[1] -9%,
    // PATH[1] -11% (khong co mau trung tinh nao giam du 15% o cung do sang);
    // YARD[2] -29% (vuot nhe); SILT[1] doi hue o-liu 58° -> nau 36°.
    // Chenh sang 2 tong lien ke giu <= 8 diem (do bang script phase3).
    const BED = [rgb(0x2b2620), rgb(0x3a3428)];
    const MUD = [rgb(0x5a4a36), rgb(0x6a5a42), rgb(0x4a3a2a)];
    const SILT = [rgb(0x7a6a4a), rgb(0x6a5a42)];
    const GRASS = [rgb(0x4a6a3a), rgb(0x457a40), rgb(0x5a8a4a), rgb(0x7a9a5a)];
    const YARD = [rgb(0x8a7a5a), rgb(0x7a6a4a), rgb(0x9a8a72)];
    const PATH = [rgb(0x8a7a5a), rgb(0x7a6a4a)];
    const PATH_EDGE = rgb(0x6a5a42);
    const BANK = rgb(0x4a3a2a);
    const BANK_DARK = rgb(0x33281e);
    const BANK_ROOT = rgb(0x2a2018);
    /** Scale the brightness of a packed ABGR colour */
    const tint = (c: number, f: number) => {
      const r = Math.min(255, (c & 255) * f) | 0;
      const g = Math.min(255, ((c >>> 8) & 255) * f) | 0;
      const bl = Math.min(255, ((c >>> 16) & 255) * f) | 0;
      return (0xff000000 | (bl << 16) | (g << 8) | r) >>> 0;
    };

    // --- Luoi nhieu valueNoise lay mau truoc: noi suy tuyen tinh tang dan
    // trong vong lap chinh thay vi goi valueNoise (4x hash2) theo diem.
    // Luoi luu gia tri valueNoise tai diem luoi nguyen (noi suy tuyen tinh
    // giua cac diem luoi — lien tuc, chi doi do doc o moi luoi, khong thay
    // bang mat thuong o muc chon 2-4 tong).
    const noiseGrid = (sx: number, sy: number) => {
      const gw = Math.ceil(W / sx) + 2;
      const gh = Math.ceil(H / sy) + 2;
      const g = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = valueNoise(i, j);
      return { g, gw, gh };
    };
    const n24 = noiseGrid(24, 24);
    const n320 = noiseGrid(320, 320);
    const n28 = noiseGrid(28, 28);
    const n60 = noiseGrid(60, 30);
    // Scanner lazy cho nhieu phu (chi goi trong nhanh bun): bu theo khoang
    // cach x tu lan goi truoc, doc theo hang (x chi tang).
    const lazyScan = (grid: { g: Float32Array; gw: number; gh: number }, cx: number, cy: number) => {
      const s = { r: -1, ty: 0, x: -1, cellEnd: -1, top: 0, bot: 0, tStep: 0, bStep: 0, val: 0 };
      return {
        row(y: number) {
          const fy = y / cy;
          s.r = Math.max(0, Math.min(grid.gh - 2, Math.floor(fy)));
          s.ty = Math.max(0, Math.min(1, fy - s.r));
          s.x = -1;
          s.cellEnd = -1;
        },
        at(x: number) {
          if (x > s.cellEnd) {
            const c = Math.max(0, Math.min(grid.gw - 2, Math.floor(x / cx)));
            const i = s.r * grid.gw + c;
            const a = grid.g[i];
            const b = grid.g[i + 1];
            const d = grid.g[i + grid.gw];
            const e = grid.g[i + grid.gw + 1];
            s.tStep = (b - a) / cx;
            s.bStep = (e - d) / cx;
            const off = x - c * cx;
            s.top = a + s.tStep * off;
            s.bot = d + s.bStep * off;
            s.cellEnd = (c + 1) * cx - 1;
          } else {
            const adv = x - s.x;
            s.top += s.tStep * adv;
            s.bot += s.bStep * adv;
          }
          s.x = x;
          s.val = s.top + (s.bot - s.top) * s.ty;
          return s.val;
        },
      };
    };
    const s28 = lazyScan(n28, 28, 28);
    const s60 = lazyScan(n60, 60, 30);

    // Distance to the nearest path, precomputed per pixel (only near each segment), so painting
    // stays one lookup per pixel however many roads and footpaths the village grew.
    // P15: luu Uint8 theo buoc 0.5 don vi (cap 255 = xa) thay vi Float32 — du
    // chinh xac cho cac nguong duong (4/16/19) va vet banh xe, nhe hon 4x.
    const REACH = 40;
    const pathD = new Uint8Array(vw * vh).fill(255);
    for (const s of this.layout.paths) {
      const dx = s.x1 - s.x0;
      const dy = s.y1 - s.y0;
      const l2 = dx * dx + dy * dy || 1;
      const x0 = Math.max(0, Math.floor(Math.min(s.x0, s.x1) - REACH));
      const x1 = Math.min(vw - 1, Math.ceil(Math.max(s.x0, s.x1) + REACH));
      const y0 = Math.max(0, Math.floor(Math.min(s.y0, s.y1) - REACH));
      const y1 = Math.min(vh - 1, Math.ceil(Math.max(s.y0, s.y1) + REACH));
      for (let py = y0; py <= y1; py++)
        for (let qx = x0; qx <= x1; qx++) {
          const t = Math.max(0, Math.min(1, ((qx - s.x0) * dx + (py - s.y0) * dy) / l2));
          const d = Math.hypot(qx - (s.x0 + dx * t), py - (s.y0 + dy * t));
          if (d >= REACH) continue;
          const q = (d * 2) | 0;
          const i = py * vw + qx;
          if (q < pathD[i]) pathD[i] = q;
        }
    }
    const segDist = (x: number, y: number) => {
      const vx = Math.floor(x);
      const vy = Math.floor(y);
      return vx >= 0 && vy >= 0 && vx < vw && vy < vh ? pathD[vy * vw + vx] * 0.5 : 1e9;
    };

    const elev = this.elev;
    const cols = this.cols;
    const rows = this.rows;
    const FINE = 8;
    const invF = 1 / FINE;
    for (let y = horizonY; y < vh; y++) {
      // --- Do cao: noi suy song tuyen tang dan trong cell 8x8 (khop y het
      // elevationAt, chi sai so tich luy float ~1e-12). eDx = de/dx (hang so
      // trong cell), eGy = 12*de/dy (tang dan theo x) — hillshade + mep bo
      // dung truc tiep 2 gia tri nay, khong can lay mau lech +-6 nua.
      const fy = y / FINE;
      const er = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
      const ety = Math.max(0, Math.min(1, fy - er));
      const eRow = er * cols;
      let eCellEnd = -1;
      let eTop = 0;
      let eBot = 0;
      let eTStep = 0;
      let eBStep = 0;
      let eDx = 0;
      let eGx = 0;
      let eGy = 0;
      let eGyStep = 0;
      // --- Nhieu /24 (trung: mang 20-60 don vi, chon tong) ---
      const ny = y / 24;
      const nr = Math.max(0, Math.min(n24.gh - 2, Math.floor(ny)));
      const nty = Math.max(0, Math.min(1, ny - nr));
      const nRow = nr * n24.gw;
      let nCellEnd = -1;
      let nTop = 0;
      let nBot = 0;
      let nTStep = 0;
      let nBStep = 0;
      // --- Nhieu vi mo /320 (chu ky 200-400 don vi, lech sang +-3%) ---
      const my = y / 320;
      const mr = Math.max(0, Math.min(n320.gh - 2, Math.floor(my)));
      const mty = Math.max(0, Math.min(1, my - mr));
      const mRow = mr * n320.gw;
      let mCellEnd = -1;
      let mTop = 0;
      let mBot = 0;
      let mTStep = 0;
      let mBStep = 0;
      s28.row(y);
      s60.row(y);
      const rowBase = y * vw;
      for (let x = 0; x < vw; x++) {
        if (x > eCellEnd) {
          const c = x >> 3; // FINE = 8
          const i = eRow + c;
          const a = elev[i];
          const b = elev[i + 1];
          const d = elev[i + cols];
          const e2 = elev[i + cols + 1];
          eTStep = (b - a) * invF;
          eBStep = (e2 - d) * invF;
          const off = x - (c << 3);
          eTop = a + eTStep * off;
          eBot = d + eBStep * off;
          eCellEnd = ((c + 1) << 3) - 1;
          eDx = eTStep + (eBStep - eTStep) * ety;
          eGx = eDx * 12;
          eGy = (eBot - eTop) * invF * 12;
          eGyStep = (eBStep - eTStep) * invF * 12;
        } else {
          eTop += eTStep;
          eBot += eBStep;
          eGy += eGyStep;
        }
        if (x > nCellEnd) {
          const c = Math.floor(x / 24);
          const i = nRow + c;
          const a = n24.g[i];
          const b = n24.g[i + 1];
          const d = n24.g[i + n24.gw];
          const e2 = n24.g[i + n24.gw + 1];
          nTStep = (b - a) / 24;
          nBStep = (e2 - d) / 24;
          const off = x - c * 24;
          nTop = a + nTStep * off;
          nBot = d + nBStep * off;
          nCellEnd = (c + 1) * 24 - 1;
        } else {
          nTop += nTStep;
          nBot += nBStep;
        }
        if (x > mCellEnd) {
          const c = Math.floor(x / 320);
          const i = mRow + c;
          const a = n320.g[i];
          const b = n320.g[i + 1];
          const d = n320.g[i + n320.gw];
          const e2 = n320.g[i + n320.gw + 1];
          mTStep = (b - a) / 320;
          mBStep = (e2 - d) / 320;
          const off = x - c * 320;
          mTop = a + mTStep * off;
          mBot = d + mBStep * off;
          mCellEnd = (c + 1) * 320 - 1;
        } else {
          mTop += mTStep;
          mBot += mBStep;
        }
        const e = eTop + (eBot - eTop) * ety;
        const n = nTop + (nBot - nTop) * nty;
        const macro = mTop + (mBot - mTop) * mty;
        const speck = hash2(x, y);
        let col: number;

        if (e < 0.11) {
          col = BED[n > 0.7 ? 1 : 0];
          if (speck > 0.9962) col = rgb(0x5c5448); // pebbles (thua: 1/440 diem nen)
        } else if (e < 0.33) {
          col = MUD[n > 0.62 ? 1 : n < 0.3 ? 2 : 0];
          // Tide ripple marks on the flats (khoang 12 don vi, theo nhieu /60x30)
          if (((y + Math.floor(s60.at(x) * 6)) % 12 === 0) && n > 0.45) col = MUD[2];
          if (speck > 0.9982) col = rgb(0xa89676); // shells
          // Vet nut bun khi nuoc rut: chi tren bai bun gan nuoc (e < 0.27),
          // mong hon — khong de thanh vet "giun" khap mat dat lang.
          if (e < 0.27 && Math.abs(s28.at(x) - 0.5) < 0.005) col = rgb(0x3a2c1e);
          // Vung am trung (mang 20-60): loang toi theo nhieu /24
          if (n > 0.82) col = MUD[2];
        } else if (e < 0.4) {
          col = SILT[(e - 0.33) / 0.07 > 0.5 ? 1 : 0];
        } else if (e < 0.74) {
          const t = n * 0.75 + (e - 0.4) * 0.6;
          col = GRASS[Math.min(3, Math.max(0, Math.floor(t * 3.2)))];
          if (speck > 0.9937) col = GRASS[3]; // tufts
          if (n > 0.85) col = GRASS[0]; // vung co ram (mang 20-60)
        } else {
          col = YARD[n > 0.64 ? 2 : n < 0.24 ? 1 : 0];
          if (speck > 0.9975) col = rgb(0xc9a960); // straw
        }

        // Chuoi mep nuoc 5 bac (15.2.5): dat kho -> dat am sam hon 1 bac
        // (0-3 don vi phia nuoc cua duong dong muc e=0.33) -> vet bot/soi
        // (0-2 don vi phia kho) -> nuoc nong trong -> nuoc sau (nuoc do
        // renderWater ve). Khoang cach tinh qua gradient do cao nen dung
        // chieu rong that du doc doc dung yen hay thoai.
        if (e > 0.25 && e < 0.42) {
          const eDy = eGy / 12;
          const gmag = Math.sqrt(eDx * eDx + eDy * eDy);
          if (gmag > 0.0004) {
            const dist = (0.33 - e) / gmag;
            if (dist >= 0 && dist < 3) col = MUD[2];
            else if (dist < 0 && dist > -2 && speck > 0.996) col = rgb(0xa89676);
          }
        }

        // G2 A393: san dat nen — dat vang-nau nhe hon co xung quanh
        // (tint YARD, khong dung be tong xam phang CONC nua), vet banh xe,
        // co dai mep san, soi, vung am. Chi ve tren dat kho (e > 0.4).
        if (e > 0.4 && x >= this.plaza.x0 && x < this.plaza.x1 && y >= this.plaza.y0 && y < this.plaza.y1) {
          const tConc = n;
          let ciConc = tConc > 0.7 ? 2 : tConc < 0.25 ? 1 : 0;
          const cellConc = hash2(Math.floor((x - this.plaza.x0) / 160), Math.floor((y - this.plaza.y0) / 160));
          if (cellConc > 0.72) ciConc = 1;
          else if (cellConc < 0.22 && ciConc === 0) ciConc = 2;
          col = tint(YARD[ciConc], 1.12); // dat nen quet sach, sang hon co xung quanh
          if (speck > 0.998) col = rgb(0x7a766c); // vet ban dat
          // (P15: bo vet nut contour o day — san da co vet nut stamp thua
          // (CL_CRACK); contour /28 phu khap san thanh mang "giun".)
          const rut = (x - this.plaza.x0) % 160;
          if ((rut < 3 || (rut > 78 && rut < 81)) && hash2(x, y) > 0.3) col = MUD[2]; // vet banh xe song song
          const edge = Math.min(x - this.plaza.x0, this.plaza.x1 - x, y - this.plaza.y0, this.plaza.y1 - y);
          if (edge < 8 && speck > 0.985) col = GRASS[Math.floor(speck * 4) % 4]; // co dai mep san
          if (speck > 0.999) col = rgb(0x5c5448); // soi
          if (valueNoise(x / 46, y / 46) > 0.9 && speck > 0.5) col = tint(YARD[0], 0.6); // vung dat am
          if (edge < 4) col = tint(YARD[1], 0.85); // vien san toi hon
        }

        // Duong lang (15.2.6): giua mon sang hon, vet banh xe 2 ben cach tim
        // 5.5 don vi, vien lom toi 1 diem o hai ben — khong bang soc deu.
        // Dither Bayer CHI giu o dai vien chuyen tiep 16-19 (3 don vi).
        if (e > 0.36) {
          const d = segDist(x, y);
          if (d < 4) col = tint(PATH[0], 1.08);
          else if (d < 16) {
            col = PATH[n > 0.6 ? 1 : 0];
            if (Math.abs(d - 5.5) < 1) col = tint(PATH[1], 0.8);
          } else if (d < 19 && BAYER4[(y & 3) * 4 + (x & 3)] > 0.4) col = PATH_EDGE;
        }

        // Hillshade (light from the north-west) in three steps: gives the ground relief.
        // Gradient giai tich (eGx = 12*de/dx, eGy = 12*de/dy) thay cho lay mau
        // lech +-6; khong con so hang dither. Anh sang vi mo (macro +-3%) nhan
        // chung 1 lan tint duy nhat voi hillshade.
        const lit = (-eGx * 0.6 - eGy) * 30;
        let hillF = 1;
        if (lit > 0.45) hillF = 1.12;
        else if (lit < -1.1) hillF = 0.7;
        else if (lit < -0.4) hillF = 0.85;
        const f = (0.97 + macro * 0.06) * hillF;
        if (f !== 1) {
          const rr = (col & 255) * f;
          const gg = ((col >>> 8) & 255) * f;
          const bb = ((col >>> 16) & 255) * f;
          col = (0xff000000 | ((bb > 255 ? 255 : bb | 0) << 16) | ((gg > 255 ? 255 : gg | 0) << 8) | (rr > 255 ? 255 : rr | 0)) >>> 0;
        }

        // Earth bank faces where land drops toward the camera (the 3/4 riverbank lip).
        // Do cao lech uoc luong qua gradient (eGy = 12*de/dy): e(y+12) ~ e+eGy,
        // e(y-4) ~ e-eGy/3, e(y+2) ~ e+eGy/6 — khong goi elevationAt theo diem.
        if (e > 0.36 && e < 0.8) {
          const below = e + eGy;
          if (below < 0.36) {
            const lip = e - eGy / 3 >= 0.36 && e + eGy / 6 < 0.36 ? 0 : 1;
            col = lip === 0 ? GRASS[3] : (x + y * 3) % 14 === 0 ? BANK_ROOT : below < 0.3 ? BANK_DARK : BANK;
          }
        }
        px[rowBase + x] = col;
      }
    }

    // Hand-placed-looking detail stamps (deterministic): grass tufts, reeds, stones, flowers.
    // P15: so luong giu nguyen theo dien tich the gioi (vw*vh/440 ~ 1/440
    // diem nen, trong nguong vi mo 1/400-600); hinh ve bang px (= don vi the
    // gioi) nen chi tiet nho gap doi truoc (khi 1 px ao = 2 don vi).
    let seed = 8020; // single map (was CH1: 7919 + 1*101)
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const put = (vx: number, vy: number, c: number) => {
      if (vx >= 0 && vy >= 0 && vx < vw && vy < vh) px[vy * vw + vx] = c;
    };
    /** A little cluster of round pebbles: mixed sizes and colours, each lit on top with a dark foot */
    const PEBBLE = [
      [rgb(0x8e8878), rgb(0xb8b2a0), rgb(0x55514a)],
      [rgb(0x7a6a56), rgb(0xa89478), rgb(0x4a3e30)],
      [rgb(0xa49a84), rgb(0xd0c6ae), rgb(0x6a6252)],
      [rgb(0x5e6266), rgb(0x8a9094), rgb(0x3a3e42)],
    ];
    const pebbles = (cx: number, cy: number) => {
      const n = 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const [body, lit, foot] = PEBBLE[Math.floor(rnd() * PEBBLE.length)];
        const px = cx + Math.floor(rnd() * 7) - 3;
        const py = cy + Math.floor(rnd() * 4) - 2;
        const big = rnd() < 0.35;
        if (big) {
          // 3x2 with rounded corners
          put(px, py, body);
          put(px + 1, py, lit);
          put(px + 2, py, body);
          put(px - 1, py + 1, body);
          put(px, py + 1, body);
          put(px + 1, py + 1, body);
          put(px + 2, py + 1, body);
          put(px + 3, py + 1, foot);
          put(px, py + 2, foot);
          put(px + 1, py + 2, foot);
          put(px + 2, py + 2, foot);
        } else {
          put(px, py, lit);
          put(px + 1, py, body);
          put(px, py + 1, foot);
          put(px + 1, py + 1, foot);
        }
      }
    };
    const REED = [rgb(0x6f7a3a), rgb(0x8a9446), rgb(0xa58a4a)];
    const STONE = [rgb(0x5d5a52), rgb(0x8a857a), rgb(0x3b3832)];
    const FLOWERS = [rgb(0xe8d46a), rgb(0xe07a96), rgb(0xf2efe0), rgb(0xb98ad8)];
    // sparse enough that the ground reads as clean grass with details, not as noise
    const stamps = Math.floor((vw * vh) / 440);
    for (let i = 0; i < stamps; i++) {
      const vx = Math.floor(rnd() * vw);
      const vy = Math.floor(rnd() * vh);
      const kind = rnd();
      const x = vx;
      const y = vy;
      const e = this.elevationAt(x, y);
      if (vy < horizonY) continue;
      if (e >= 0.74 || segDist(x, y) < 18) {
        // Swept village yard and paths: straw, pebbles, leaf litter, chicken tracks
        if (kind > 0.97 && segDist(x, y) < 18) {
          // gravel kicked to the edge of the path
          pebbles(vx, vy);
          continue;
        }
        if (kind > 0.9 && segDist(x, y) < 10) {
          // Cart-wheel ruts pressed into the path
          const c = rgb(0x6a5236);
          for (let k = 0; k < 6; k++) {
            put(vx + k, vy, c);
            put(vx + k, vy + 4, c);
          }
          continue;
        }
        if (kind < 0.25) {
          const c = rnd() < 0.5 ? rgb(0xc9a960) : rgb(0xb08c48);
          const dir = rnd() < 0.5 ? 1 : -1;
          for (let k = 0; k < 3; k++) put(vx + k, vy + (k === 2 ? dir : 0), c);
        } else if (kind < 0.37) {
          put(vx, vy, rgb(0x6e5a40));
          put(vx + 1, vy, rgb(0xa8926c));
        } else if (kind < 0.45) {
          put(vx, vy, rgb(0x8a5a2a));
          put(vx + 1, vy + 1, rgb(0xa86a30));
        } else if (kind < 0.47) {
          for (let k = 0; k < 4; k++) {
            const tx = vx + k * 3;
            const ty = vy + (k & 1);
            put(tx, ty, rgb(0x6a5236));
            put(tx - 1, ty - 1, rgb(0x6a5236));
            put(tx + 1, ty - 1, rgb(0x6a5236));
          }
        }
        continue;
      }
      if (e >= 0.42 && e < 0.74) {
        if (kind < 0.72) {
          // Grass tuft: 3-5 blades, dark base, light tips
          const blades = 3 + Math.floor(rnd() * 3);
          for (let k = 0; k < blades; k++) {
            const bx = vx + k - (blades >> 1);
            const hgt = 2 + Math.floor(rnd() * 3);
            for (let h = 0; h < hgt; h++) put(bx + (h === hgt - 1 && k !== blades >> 1 ? (k < blades >> 1 ? -1 : 1) : 0), vy - h, h === 0 ? GRASS[0] : h === hgt - 1 ? GRASS[3] : GRASS[2]);
          }
        } else if (kind < 0.8 && valueNoise(x / 420 + 7, y / 420) > 0.6) {
          // Flower cluster, only in the wildflower meadows
          const fc = FLOWERS[Math.floor(rnd() * FLOWERS.length)];
          for (let k = 0; k < 4; k++) {
            const fx = vx + Math.floor(rnd() * 5) - 2;
            const fy = vy + Math.floor(rnd() * 3) - 1;
            put(fx, fy + 1, GRASS[0]);
            put(fx, fy, fc);
          }
        } else if (kind < 0.84) {
          pebbles(vx, vy);
        }
      } else if (e >= 0.27 && e < 0.42) {
        if (kind < 0.55) {
          // Reed clump (sậy) on the wet margin
          const stalks = 3 + Math.floor(rnd() * 4);
          for (let k = 0; k < stalks; k++) {
            const sx = vx + k * 2 - stalks;
            const hgt = 6 + Math.floor(rnd() * 7);
            for (let h = 0; h < hgt; h++) put(sx + (h > hgt - 3 && k % 2 ? 1 : 0), vy - h, h === hgt - 1 ? REED[2] : REED[h & 1]);
          }
        } else if (kind < 0.62) {
          put(vx, vy, STONE[0]);
          put(vx, vy - 1, STONE[1]);
          put(vx + 1, vy, STONE[2]);
        }
      } else if (e < 0.27 && kind < 0.05) {
        // Half-buried snag in the mud
        for (let k = 0; k < 6; k++) put(vx + k, vy - (k >> 1), rgb(0x3a2a1c));
        put(vx + 5, vy - 3, rgb(0x5a4430));
      }
    }
    // Chi tiet nen bun giua lang: mang nau giua cac nha trong anh live gan nhu tron,
    // nen them co dai, soi, vung nuoc nho, dau chan bun, la kho — chi trong vong 1.3r
    // quanh tam lang, tren dat kho (e >= 0.45), ne san be tong, duong, nha, POI.
    // Ve 1 lan vao bake nen khong ton ms/khung; khong dung vet nut bun luc nuoc rut.
    {
      const V = this.layout.village;
      const R = V.r * 1.3;
      const YARD_WEED = [rgb(0x4a6a2e), rgb(0x5d7a35), rgb(0x6d8a3e)];
      const DRY_LEAF = [rgb(0xa8843c), rgb(0x8a6a30), rgb(0xc09a4a)];
      const POOL = rgb(0x4d5c50);
      const POOL_LIT = rgb(0x8a9a86);
      const POOL_DEEP = rgb(0x3d4a42);
      const MUD_PRINT = rgb(0x4a3826);
      for (let i = 0; i < 420; i++) {
        const a = rnd() * Math.PI * 2;
        const d = Math.sqrt(rnd()) * R;
        const x = V.x + Math.cos(a) * d;
        const y = V.y + Math.sin(a) * d * 0.8;
        const vx = Math.floor(x);
        const vy = Math.floor(y);
        if (vx < 2 || vy < 2 || vx >= vw - 2 || vy >= vh - 2) continue;
        if (y < horizonY) continue;
        if (this.elevationAt(x, y) < 0.45) continue;
        if (this.inPlaza(x, y)) continue;
        if (segDist(x, y) < 20) continue;
        if (this.inHouse(x, y, 14)) continue;
        if (this.pois.some((p) => Math.hypot(p.x - x, p.y - y) < 60)) continue;
        const kind = rnd();
        if (kind < 0.3) {
          // Co dai lua thua: 2-4 la hep, goc toi, ngon sang
          const blades = 2 + Math.floor(rnd() * 3);
          for (let k = 0; k < blades; k++) {
            const bx = vx + k - (blades >> 1);
            const hgt = 2 + Math.floor(rnd() * 2);
            for (let h = 0; h < hgt; h++) put(bx, vy - h, h === hgt - 1 ? YARD_WEED[2] : YARD_WEED[h & 1]);
          }
        } else if (kind < 0.5) {
          // Da soi nho (dung lai cum pebbles co san)
          pebbles(vx, vy);
        } else if (kind < 0.65) {
          // Vung nuoc nho: than toi xanh, mep tren sang nhu phan chieu troi
          const w = 3 + Math.floor(rnd() * 4);
          const h = 2 + Math.floor(rnd() * 2);
          for (let dx = 0; dx < w; dx++)
            for (let dy = 0; dy < h; dy++) {
              const edge = dx === 0 || dx === w - 1 || dy === 0 || dy === h - 1;
              put(vx + dx, vy + dy, dy === 0 ? POOL_LIT : edge ? POOL : POOL_DEEP);
            }
        } else if (kind < 0.82) {
          // Dau chan bun: 3-4 cap vet tron doc theo mot huong ngau nhien
          const dir = rnd() * Math.PI * 2;
          const steps = 3 + Math.floor(rnd() * 2);
          const px2 = Math.cos(dir);
          const py2 = Math.sin(dir);
          const ox = Math.cos(dir + Math.PI / 2);
          const oy = Math.sin(dir + Math.PI / 2);
          for (let st = 0; st < steps; st++) {
            const cx = Math.round(vx + px2 * st * 4 + ox * (st % 2 ? 1 : -1));
            const cy = Math.round(vy + py2 * st * 4 + oy * (st % 2 ? 1 : -1));
            put(cx, cy, MUD_PRINT);
            put(cx + 1, cy, MUD_PRINT);
          }
        } else {
          // Cum la kho: 3-5 la vang nau nam rai
          const leaves = 3 + Math.floor(rnd() * 3);
          for (let k = 0; k < leaves; k++) {
            const lx = vx + Math.floor(rnd() * 7) - 3;
            const ly = vy + Math.floor(rnd() * 4) - 2;
            const c = DRY_LEAF[Math.floor(rnd() * DRY_LEAF.length)];
            put(lx, ly, c);
            put(lx + 1, ly, c);
          }
        }
      }
    }

    // Clutter tren san dat nen (G2 A393, cu audit 3.3): la kho, vet nut dai, co dai moc ke mach, vung nuoc
    // nho — san khong con la mang xam tron. Ne vong tron/o choi giua san.
    {
      const pz = this.plaza;
      const m = this.plazaMarks;
      const CL_LEAF = [rgb(0xa8843c), rgb(0x8a6a30), rgb(0xc09a4a)];
      const CL_WEED = [rgb(0x4a6a2e), rgb(0x5d7a35)];
      const CL_POOL = rgb(0x4d5c50);
      const CL_POOL_LIT = rgb(0x8a9a86);
      const CL_CRACK = rgb(0x5a564e);
      for (let i = 0; i < 170; i++) {
        const x = pz.x0 + rnd() * pz.w;
        const y = pz.y0 + rnd() * pz.h;
        const vx = Math.floor(x);
        const vy = Math.floor(y);
        if (vx < 2 || vy < 2 || vx >= vw - 2 || vy >= vh - 2) continue;
        if (Math.hypot(x - pz.x, y - pz.y) < m.circleR + 10) continue;
        if (Math.hypot(x - m.oaq.x, y - m.oaq.y) < 60) continue;
        if (Math.hypot(x - m.loco.x, y - m.loco.y) < 50) continue;
        if (this.elevationAt(x, y) < 0.4) continue;
        const kind = rnd();
        if (kind < 0.34) {
          const n2 = 2 + Math.floor(rnd() * 3);
          for (let k = 0; k < n2; k++) {
            const c = CL_LEAF[Math.floor(rnd() * CL_LEAF.length)];
            put(vx + Math.floor(rnd() * 5) - 2, vy + Math.floor(rnd() * 3) - 1, c);
          }
        } else if (kind < 0.52) {
          const a = rnd() * Math.PI;
          const len = 4 + Math.floor(rnd() * 5);
          for (let k = 0; k < len; k++) put(Math.round(vx + Math.cos(a) * k), Math.round(vy + Math.sin(a) * k * 0.6), CL_CRACK);
        } else if (kind < 0.72) {
          const blades = 2 + Math.floor(rnd() * 2);
          for (let k = 0; k < blades; k++) {
            const bx = vx + k - 1;
            put(bx, vy, CL_WEED[k & 1]);
            put(bx, vy - 1, CL_WEED[(k + 1) & 1]);
          }
        } else if (kind < 0.86) {
          const w = 3 + Math.floor(rnd() * 3);
          for (let dx = 0; dx < w; dx++) { put(vx + dx, vy, CL_POOL_LIT); put(vx + dx, vy + 1, CL_POOL); }
        } else {
          pebbles(vx, vy);
        }
      }
    }

    // Lom tron cho re/giao duong (15.2.6): vet toi mo o dau mut moi doan
    // duong — cho re/giao co dau mon tron thay vi cat soc.
    for (const s of this.layout.paths) {
      for (const [ex, ey] of [[s.x0, s.y0], [s.x1, s.y1]] as const) {
        const cx = Math.round(ex);
        const cy = Math.round(ey);
        for (let dy = -5; dy <= 5; dy++)
          for (let dx = -5; dx <= 5; dx++) {
            if (dx * dx + dy * dy > 25) continue;
            if (this.elevationAt(cx + dx, cy + dy) < 0.4) continue;
            put(cx + dx, cy + dy, rgb(0x6a5236));
          }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Vach ke tro choi tren san be tong: ban o an quan, o lo co, vong tron giua san
    {
      const m = this.plazaMarks;
      const pz = this.plaza;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      // Vong tron giua san (phan vang mo)
      ctx.strokeStyle = '#d8c860';
      ctx.beginPath();
      ctx.arc(pz.x, pz.y, m.circleR, 0, Math.PI * 2);
      ctx.stroke();
      // Ban o an quan: khung chu nhat, vach giua, 6 vach doc chia 7 cot, 2 o lon hai dau
      ctx.strokeStyle = '#e8e4d8';
      const bw = m.boardW;
      const bh = m.boardH;
      ctx.strokeRect(m.oaq.x - bw / 2, m.oaq.y - bh / 2, bw, bh);
      ctx.beginPath();
      ctx.moveTo(m.oaq.x - bw / 2, m.oaq.y);
      ctx.lineTo(m.oaq.x + bw / 2, m.oaq.y);
      const cellW = bw / 7;
      for (let j = 1; j < 7; j++) {
        ctx.moveTo(m.oaq.x - bw / 2 + cellW * j, m.oaq.y - bh / 2);
        ctx.lineTo(m.oaq.x - bw / 2 + cellW * j, m.oaq.y + bh / 2);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(m.oaq.x - bw / 2, m.oaq.y, bh / 4, 0, Math.PI * 2);
      ctx.arc(m.oaq.x + bw / 2, m.oaq.y, bh / 4, 0, Math.PI * 2);
      ctx.stroke();
      // Lo co: 6 o xep doc, xen ke don/doi
      const s = m.hopS;
      const rows = [1, 1, 2, 1, 2, 1];
      let hy = m.loco.y - 3 * s;
      for (const n of rows) {
        if (n === 1) ctx.strokeRect(m.loco.x - s / 2, hy, s, s);
        else {
          ctx.strokeRect(m.loco.x - s, hy, s, s);
          ctx.strokeRect(m.loco.x, hy, s, s);
        }
        hy += s;
      }
      ctx.restore();
    }

    // Boardwalks: weathered planks on posts
    for (const bw of this.layout.boardwalks) {
      const vertical = bw.h > bw.w;
      ctx.fillStyle = '#3b2a1c';
      ctx.fillRect(bw.x - 2, bw.y + 2, bw.w + 4, bw.h + 4);
      const step = 8;
      if (vertical) {
        for (let yy = bw.y; yy < bw.y + bw.h; yy += step) {
          ctx.fillStyle = ((yy / step) | 0) % 3 === 0 ? '#9a7550' : '#a9845c';
          ctx.fillRect(bw.x, yy, bw.w, step - 2);
        }
      } else {
        for (let xx = bw.x; xx < bw.x + bw.w; xx += step) {
          ctx.fillStyle = ((xx / step) | 0) % 3 === 0 ? '#9a7550' : '#a9845c';
          ctx.fillRect(xx, bw.y, step - 2, bw.h);
        }
      }
      ctx.fillStyle = '#c9a77a';
      if (vertical) {
        ctx.fillRect(bw.x, bw.y, 2, bw.h);
      } else {
        ctx.fillRect(bw.x, bw.y, bw.w, 2);
      }
    }
  }

  // ---------------------------------------------------------------- water

  /** Elevation sampled once per water pixel (the terrain never changes within a run) */
  private waterElev: Float32Array | null = null;
  /** Next row to repaint; the mask is rebuilt a slice at a time so a tide step never stalls a frame */
  private waterRow = 0;
  private waterRebuilding = false;

  /**
   * P1 SpriteCook: khoang cach toi bo gan nhat (cell, Chebyshev 2-pass, cap
   * SHORE_DIST_CAP) — bake 1 lan cung waterElev o muc tham chieu SHORE_REF_LINE.
   * 0 = kho (chi doc o o nuoc). Dai sau key theo truong nay thay vi chi theo
   * do sau: vien sang <3 cell, giua toi >7 cell (bai ao).
   */
  private shoreDist: Uint8Array | null = null;
  /**
   * P1: khoang cach toi bo gan nhat theo 4 huong chinh (cell, cap SHORE_DIR_CAP),
   * thu tu [+x dong, -x tay, +y nam, -y bac] — phuc vu dai sang troi: dai sang
   * nam sat bo doi dien mat troi/trang (doc tu day_cycle shadowDir).
   */
  private shoreDir: Uint8Array[] | null = null;
  /**
   * P3 SpriteCook: khoang cach toi bo DA LAM MUOT (max-filter 5x5 tren
   * shoreDist, xem buildShoreFields) — dai song liem do tu truong nay, khong
   * do tu bo tho (bai ao: khong thi moi khom co co 1 dai rieng). 0 = tren bo
   * kho sau khi lam muot (o dat gan bo co the > 0 vi max-filter keo gia tri
   * nuoc lan sang — vong lap phai loc them bang do sau nuoc).
   */
  private lapDist: Uint8Array | null = null;
  /** P3: thoi gian bake lapDist (ms) — phan cua shoreBakeMs. */
  lapBakeMs = 0;
  /** P1: thoi gian bake truong bo (ms) — kiem chung ngan sach sinh map (<50 ms). */
  shoreBakeMs = 0;

  /**
   * P1: dai sang troi — huong + do manh hien tai (tinh trong setTime, cung
   * cong thuc cung ngay/dem voi day_cycle.ts shadowDir: arc 0->PI ban ngay,
   * mat troi dong->nam->tay; dem trang the cho). Dai sang nam ve phia doi
   * dien mat troi = phia bong do chi toi (skyDir). Luong tu hoa thanh key:
   * 16 huong + 10 muc manh + ngay/dem — chi rebuild khi key doi.
   */
  private skyDirX = 0;
  private skyDirY = 1;
  private skyStrength = 0;
  private waterSkyKey = -1;
  private waterSkyDirty = false;
  /** Gia tri dai sang ma lan rebuild hien tai dang ve (chup o luc bat dau rebuild). */
  private waterTargetSkyDirX = 0;
  private waterTargetSkyDirY = 1;
  private waterTargetSkyStrength = 0;

  /**
   * P1: bake truong khoang cach toi bo (Chebyshev 2-pass: moi o nuoc = so cell
   * toi o kho gan nhat) + khoang cach 4 huong (quet 1 luot moi huong). Chi chay
   * 1 lan cung waterElev (map khong doi trong run); chi phi O(N) ~6 luot quet
   * luoi, do bang shoreBakeMs. Khong tinh lai moi khung, khong tinh theo
   * waterLine hien tai (xem SHORE_REF_LINE).
   */
  /** P7: phan nhom nuoc mo/tu — bake 1 lan cung waterElev (xem buildShoreFields).
   *  Flood-fill tren luoi WATER_RES o muc SHORE_REF_LINE: thanh phan nuoc lon
   *  nhat (song/kenh) = mo (0), cac thanh phan rieng biet (ao/vung/ho) = tu (1).
   *  O kho mac dinh mo, sau do lan nhom tu ra 6 vong (24 world) de bo ao cung
   *  thuoc nhom tu. Chi tinh 1 lan luc sinh map (waterElev != null thi thoi). */
  private buildWaterGroups(w: number, h: number) {
    const t0 = performance.now();
    const elev = this.waterElev!;
    const n = w * h;
    const comp = new Int32Array(n).fill(-1);
    const sizes: number[] = [];
    let count = 0;
    const stack: number[] = [];
    for (let i = 0; i < n; i++) {
      if (elev[i] >= SHORE_REF_LINE || comp[i] >= 0) continue;
      let size = 0;
      stack.length = 0;
      stack.push(i);
      comp[i] = count;
      while (stack.length) {
        const j = stack.pop()!;
        size++;
        const cx = j % w;
        if (cx > 0 && elev[j - 1] < SHORE_REF_LINE && comp[j - 1] < 0) { comp[j - 1] = count; stack.push(j - 1); }
        if (cx + 1 < w && elev[j + 1] < SHORE_REF_LINE && comp[j + 1] < 0) { comp[j + 1] = count; stack.push(j + 1); }
        if (j - w >= 0 && elev[j - w] < SHORE_REF_LINE && comp[j - w] < 0) { comp[j - w] = count; stack.push(j - w); }
        if (j + w < n && elev[j + w] < SHORE_REF_LINE && comp[j + w] < 0) { comp[j + w] = count; stack.push(j + w); }
      }
      sizes.push(size);
      count++;
    }
    let open = -1;
    for (let c = 0; c < count; c++) if (open < 0 || sizes[c] > sizes[open]) open = c;
    const group = new Uint8Array(n);
    for (let i = 0; i < n; i++) group[i] = comp[i] >= 0 && comp[i] !== open ? 1 : 0;
    // Lan nhom tu ra bo ao (6 vong): o kho ke ao ngap theo ao, khong theo song.
    // Doc tu ban sao moi vong de moi vong chi lan dung 1 o (khong cascade).
    for (let pass = 0; pass < 6; pass++) {
      const src = group.slice();
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (src[i] === 1) continue;
          if ((x > 0 && src[i - 1] === 1) || (x + 1 < w && src[i + 1] === 1) || (y > 0 && src[i - w] === 1) || (y + 1 < h && src[i + w] === 1)) group[i] = 1;
        }
      }
    }
    this.waterGroup = group;
    this.waterGroupBakeMs = performance.now() - t0;
  }

  private buildShoreFields(w: number, h: number) {
    const t0 = performance.now();
    const elev = this.waterElev!;
    const n = w * h;
    const dist = new Uint8Array(n);
    for (let i = 0; i < n; i++) dist[i] = elev[i] >= SHORE_REF_LINE ? 0 : 255;
    // Luot xuoi: 4 o da quet (trai, tren-trai, tren, tren-phai).
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x > 0 && dist[i - 1] < 250 && dist[i - 1] + 1 < d) d = dist[i - 1] + 1;
        if (x > 0 && y > 0 && dist[i - w - 1] < 250 && dist[i - w - 1] + 1 < d) d = dist[i - w - 1] + 1;
        if (y > 0 && dist[i - w] < 250 && dist[i - w] + 1 < d) d = dist[i - w] + 1;
        if (x + 1 < w && y > 0 && dist[i - w + 1] < 250 && dist[i - w + 1] + 1 < d) d = dist[i - w + 1] + 1;
        dist[i] = d;
      }
    }
    // Luot nguoc: 4 o con lai (phai, duoi-phai, duoi, duoi-trai).
    for (let y = h - 1; y >= 0; y--) {
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        if (dist[i] === 0) continue;
        let d = dist[i];
        if (x + 1 < w && dist[i + 1] < 250 && dist[i + 1] + 1 < d) d = dist[i + 1] + 1;
        if (x + 1 < w && y + 1 < h && dist[i + w + 1] < 250 && dist[i + w + 1] + 1 < d) d = dist[i + w + 1] + 1;
        if (y + 1 < h && dist[i + w] < 250 && dist[i + w] + 1 < d) d = dist[i + w] + 1;
        if (x > 0 && y + 1 < h && dist[i + w - 1] < 250 && dist[i + w - 1] + 1 < d) d = dist[i + w - 1] + 1;
        dist[i] = d;
      }
    }
    for (let i = 0; i < n; i++) if (dist[i] > SHORE_DIST_CAP) dist[i] = SHORE_DIST_CAP;
    this.shoreDist = dist;
    // Khoang cach 4 huong: moi huong quet 1 luot tu phia do ve. O kho = 0.
    const dE = new Uint8Array(n);
    const dW = new Uint8Array(n);
    const dS = new Uint8Array(n);
    const dN = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        dE[i] = elev[i] >= SHORE_REF_LINE ? 0 : x + 1 < w ? Math.min(SHORE_DIR_CAP, dE[i + 1] + 1) : SHORE_DIR_CAP;
      }
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        dW[i] = elev[i] >= SHORE_REF_LINE ? 0 : x > 0 ? Math.min(SHORE_DIR_CAP, dW[i - 1] + 1) : SHORE_DIR_CAP;
      }
    }
    for (let x = 0; x < w; x++) {
      for (let y = h - 1; y >= 0; y--) {
        const i = y * w + x;
        dS[i] = elev[i] >= SHORE_REF_LINE ? 0 : y + 1 < h ? Math.min(SHORE_DIR_CAP, dS[i + w] + 1) : SHORE_DIR_CAP;
      }
      for (let y = 0; y < h; y++) {
        const i = y * w + x;
        dN[i] = elev[i] >= SHORE_REF_LINE ? 0 : y > 0 ? Math.min(SHORE_DIR_CAP, dN[i - w] + 1) : SHORE_DIR_CAP;
      }
    }
    this.shoreDir = [dE, dW, dS, dN];
    // P3: lam muot bo bang max-filter 5x5 tren shoreDist (2 luot 1D ban kinh
    // 2: ngang roi doc) — tuong duong closing 5x5 cua bai ao tren mat na bo.
    // Khom co/doi dat nho (<=2 cell) cham vao nuoc tao "notch" trong
    // shoreDist (o nuoc sat khom co khoang cach tut xuong 0-1); max-filter
    // lap day notch bang gia tri xung quanh nen dai song liem chi bam theo
    // duong bo chinh, khong bam tung khom. Chi them 2 luot quet luoi (O(N)),
    // khong tinh lai moi khung.
    const tLap = performance.now();
    const tmp = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let m = dist[row + x];
        if (x > 0) m = Math.max(m, dist[row + x - 1]);
        if (x > 1) m = Math.max(m, dist[row + x - 2]);
        if (x + 1 < w) m = Math.max(m, dist[row + x + 1]);
        if (x + 2 < w) m = Math.max(m, dist[row + x + 2]);
        tmp[row + x] = m;
      }
    }
    const lap = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let m = tmp[y * w + x];
        if (y > 0) m = Math.max(m, tmp[(y - 1) * w + x]);
        if (y > 1) m = Math.max(m, tmp[(y - 2) * w + x]);
        if (y + 1 < h) m = Math.max(m, tmp[(y + 1) * w + x]);
        if (y + 2 < h) m = Math.max(m, tmp[(y + 2) * w + x]);
        lap[y * w + x] = m > LAP_DIST_CAP ? LAP_DIST_CAP : m;
      }
    }
    this.lapDist = lap;
    this.lapBakeMs = performance.now() - tLap;
    this.shoreBakeMs = performance.now() - t0;
  }

  /**
   * P3: khoang cach toi bo da lam muot (cell) tai diem world — dung cho dai
   * song liem o renderWater (step 4). Tra LAP_DIST_CAP khi chua bake.
   */
  lapDistAt(x: number, y: number): number {
    const m = this.lapDist;
    if (!m || !this.waterCanvas) return LAP_DIST_CAP;
    const gw = this.waterCanvas.width;
    const gx = Math.max(0, Math.min(gw - 1, Math.floor(x / WATER_RES)));
    const gy = Math.max(0, Math.min(this.waterCanvas.height - 1, Math.floor(y / WATER_RES)));
    return m[gy * gw + gx];
  }

  private rebuildWater(rowsBudget = Infinity) {
    if (!this.waterCanvas || !this.waterCtx || !this.waterImage) {
      this.waterCanvas = document.createElement('canvas');
      this.waterCanvas.width = Math.ceil(this.worldW / WATER_RES);
      this.waterCanvas.height = Math.ceil(this.worldH / WATER_RES);
      const wctx = this.waterCanvas.getContext('2d');
      if (!wctx) return;
      this.waterCtx = wctx;
      this.waterImage = wctx.createImageData(this.waterCanvas.width, this.waterCanvas.height);
    }
    const w = this.waterCanvas.width;
    const h = this.waterCanvas.height;
    if (!this.waterElev) {
      this.waterElev = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.waterElev[y * w + x] = this.elevationAt(x * WATER_RES, y * WATER_RES);
      this.buildShoreFields(w, h);
      this.buildWaterGroups(w, h);
    }
    const elev = this.waterElev;
    const data = new Uint32Array(this.waterImage.data.buffer);
    if (!this.waterRebuilding) {
      this.waterRebuilding = true;
      this.waterRow = 0;
      this.waterTargetLine = this.waterLine;
      this.waterTargetStillLine = this.stillStageLine;
      this.waterTargetSkyDirX = this.skyDirX;
      this.waterTargetSkyDirY = this.skyDirY;
      this.waterTargetSkyStrength = this.skyStrength;
      this.waterSkyDirty = false;
    }
    const y0 = this.waterRow;
    const y1 = Math.min(h, y0 + rowsBudget);
    const line = this.waterTargetLine;
    const stillLine = this.waterTargetStillLine;
    const pack = (r: number, g: number, b: number, a: number) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    // P1: moi tone nuoc doc tu ramp trong src/style_ref.ts (khong literal rieng):
    // WATER_RAMP[0..5] = FOAM/LAP/SHALLOW/MID/DEEP/ABYSS, [7..8] = WET/DAMP,
    // [9] = SKY (dai sang troi); ho den dung WATER_RAMP_BLACK[0..5]. Alpha
    // giu nguyen nhu truoc (ho den dam hon nuoc thuong 1 chut).
    const tone = (hex: string, a: number) =>
      pack(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), a);
    const black = false; // single river map: never black water
    const R = black ? WATER_RAMP_BLACK : WATER_RAMP;
    const A = black ? [230, 190, 150, 220, 240, 250] : [240, 190, 140, 205, 230, 242];
    const FOAM = tone(R[0], A[0]);
    const LAP = tone(R[1], A[1]);
    const SHALLOW = tone(R[2], A[2]);
    // P3: nuoc nong tren bun — tone 7 (dem 1-based) cua WATER_RAMP =
    // R[6] #8fbcae (riverShallow, xanh la). Ho den chi co 6 tone
    // (R[6] undefined) nen giu SHALLOW cho ho den.
    const RIVER_SHALLOW = black ? SHALLOW : tone(WATER_RAMP[6], A[2]);
    const MID = tone(R[3], A[3]);
    const DEEP = tone(R[4], A[4]);
    const ABYSS = tone(R[5], A[5]);
    const WET = tone(WATER_RAMP[7], 80);
    const DAMP = tone(WATER_RAMP[8], 45);
    const WET_SHINE = tone(WET_SHINE_HEX, 60);
    // P3: dat am phia KHO — lop phu DAMP (WATER_RAMP[8]) alpha 70 len nen
    // dat: do sang con ~82-85% (tinh tren co xanh/bun). Nhe hon dai WET
    // (alpha 80, mau #241a12 dam hon) de doc duoc 2 nac am: uot sat nuoc
    // roi am dan ra ngoai.
    const DAMP_DRY = tone(WATER_RAMP[8], 70);
    const SKY = tone(WATER_RAMP[9], 150);
    // STEP 6 — P3: muc nuoc: do rong dai WET/DAMP ti le tide01 (tinh tu
    // waterTargetLine — muc trieu ma mask dang bake, khong phai muc hien
    // tai). Trieu thap (tide01=0): dai hep nhu cu (nguong goc);
    // trieu cao (tide01=1): dai rong gap ~2 lan — mat thay duoc muc nuoc
    // bo len/xuong theo trieu. Cap 1.3 nhu tide01 cua renderWater.
    const tide01 = Math.max(0, Math.min(1.3, (line - LOW_WATER) / 0.31));
    const wetShineD = 0.008 + 0.01 * tide01;
    const wetD = 0.014 + 0.014 * tide01;
    const dampD = 0.05 + 0.05 * tide01;
    const dampDryD = 0.09 + 0.06 * tide01;
    const dampDryInner = 0.07 + 0.05 * tide01;

    // P1: dao nghich huong nang tinh 1 lan cho ca rebuild (moi o nuoc dung
    // phep nhan thay vi 4 phep chia khi do khoang cach doc tia).
    const skyInvX = 1 / Math.max(0.01, Math.abs(this.waterTargetSkyDirX));
    const skyInvY = 1 / Math.max(0.01, Math.abs(this.waterTargetSkyDirY));

    const flood = this.floodZones.some((z) => z.amount > 0 && z.level > this.waterLine);
    // Audit 5 B#6: truong khoang cach toi bo (cell 4u) — dai bot/mep nuoc
    // key theo truong nay thay vi chi theo do sau.
    const lap = this.lapDist;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < w; x++) {
        // P7-2: moi o dung muc cua nhom minh — nuoc tu (ao/vung) cham hon nuoc mo.
        const grp = this.waterGroup;
        const ln = grp && grp[y * w + x] === 1 ? stillLine : line;
        const d = ln + (flood ? this.floodBoost2(x * WATER_RES, y * WATER_RES) : 0) - elev[y * w + x];
        const b = BAYER4[(y & 3) * 4 + (x & 3)];
        let c = 0;
        if (d > 0) {
          // Dithered depth bands: foam, lapping edge, shallow (bed shows through), mid, deep, abyss
          // R-B#6: dai bot DAC theo do sau (khong dither Bayer) de dai bot
          // bam theo mep nuoc that o moi muc trieu, lien tuc thay vi dut doan
          // thanh vet roi; LAP dac o bo doc (sc <= 1) cung vay. Rong hon cu
          // (FOAM 0.008 -> 0.015, LAP 0.02 -> 0.03) de dai bot khong dut o bo
          // doc (do sau nhay qua nguong hep trong 1 cell).
          if (d < 0.015) c = FOAM;
          else if (d < 0.03) c = LAP;
          // P3: nuoc nong tren bun — dai nuoc nong nhat (d 0.014-0.03,
          // ngay trong mep bot) xanh la rieng (RIVER_SHALLOW #8fbcae, tone
          // 7 dem 1-based) thay cho SHALLOW. Key theo DO SAU hien tai
          // (d) nen dai xanh bam theo mep nuoc that o moi muc trieu; key
          // theo shoreDist (bo tham chieu co dinh) sai o trieu thap/cao
          // vi bo tham chieu luc do da kho hoac da chim sau.
          else if (d < 0.03) c = RIVER_SHALLOW;
          else if (d < 0.07) c = b < (d - 0.03) / 0.04 ? MID : SHALLOW;
          else if (d < 0.13) c = b < (d - 0.07) / 0.06 ? DEEP : MID;
          else if (d < 0.22) c = b < (d - 0.13) / 0.09 ? ABYSS : DEEP;
          else c = ABYSS;
          // P1 SpriteCook: dai sau key them theo khoang cach toi bo (bai ao:
          // vien sang <3 cell, giua toi >7 cell) + dai sang troi theo huong
          // nang. Chi ap khi nuoc du sau de thay day khong ap dao (d > 0.03);
          // ho den (BLACK) giu bang mau rieng, khong dung.
          const sd = this.shoreDist;
          const sDir = this.shoreDir;
          if (sd && sDir && !black && d > 0.03) {
            const idx = y * w + x;
            const sc = sd[idx];
            if (sc <= 1) c = LAP; // G2 A391: LAP dac thay vi dither 50/50 voi SHALLOW
            else if (sc === 2) c = SHALLOW;
            else if (sc === 3) c = b < 0.5 ? SHALLOW : MID;
            else if (sc >= 8) {
              // Giua song toi them 1 nac (MID->DEEP); giu DEEP lam vong chuyen,
              // khong day het ve ABYSS (lan sua truoc bet giai tone).
              if (c === MID) c = DEEP;
            }
            // Dai sang troi + gradient ngang song (sc >= 2: dai nam ngay duoi
            // bo doi dien, ca o nuoc nong — nhu bai ao). f = vi tri ngang song
            // theo huong nang: 0 = sat bo doi dien nang (sang), 1 = sat bo
            // phia mat troi (toi), tinh tu khoang cach 2 bo doi nhau
            // (dOpp + dSun) — song rong thi giua song f ~ 0.5, khong co dai.
            // Khoang cach doc tia = MIN 2 thanh phan truc: tia cheo cham bo
            // theo thanh phan gan nhat (noi suy co trong so lam tia cheo "xa
            // bo" gap doi khi song chay doc truc — loi nay lam dai bien mat
            // o fix truoc, probe dem duoc SKY 0.0%). Dem thanh vet trang
            // (skyStrength thap hon, xem setTime).
            if (sc >= 2) {
              const sx = this.waterTargetSkyDirX;
              const sy = this.waterTargetSkyDirY;
              let dOpp = 250;
              if (sx > 0.01) dOpp = Math.min(dOpp, sDir[0][idx] * skyInvX);
              else if (sx < -0.01) dOpp = Math.min(dOpp, sDir[1][idx] * skyInvX);
              if (sy > 0.01) dOpp = Math.min(dOpp, sDir[2][idx] * skyInvY);
              else if (sy < -0.01) dOpp = Math.min(dOpp, sDir[3][idx] * skyInvY);
              let dSun = 250;
              if (sx < -0.01) dSun = Math.min(dSun, sDir[0][idx] * skyInvX);
              else if (sx > 0.01) dSun = Math.min(dSun, sDir[1][idx] * skyInvX);
              if (sy < -0.01) dSun = Math.min(dSun, sDir[2][idx] * skyInvY);
              else if (sy > 0.01) dSun = Math.min(dSun, sDir[3][idx] * skyInvY);
              const f = dOpp / Math.max(1, dOpp + dSun);
              // Gradient rong: nuoc sau sang dan 1 nac ve phia bo doi dien
              // (ABYSS->DEEP, dither theo f).
              if (d > 0.07 && sc >= 4 && c === ABYSS && f < 0.5 && b < (0.5 - f) * 0.9) c = DEEP;
              // Dai sang: pixel SKY (#eef4e0) tap trung sat bo doi dien, mo
              // dan trong nua be ngang song (f < 0.5).
              const band = Math.max(0, 1 - f / 0.5);
              const skyP = this.waterTargetSkyStrength * band * band;
              // R-B#6: giam do "cham" cua dai sang troi (doc nhu mua): thua
              // hon (0.25 -> 0.12), cham theo khoi 2x2 thay vi 1 cell rieng
              // le, mo hon (SKY alpha 200 -> 150, xem tren).
              const bSky = BAYER4[((y >> 1) & 3) * 4 + ((x >> 1) & 3)];
              if (bSky < skyP * 0.12) c = SKY;
            }
          }
          // Audit 5 B#6: dai bot/mep nuoc key theo lap[] (khoang cach toi
          // bo da bake) thay vi chi theo do sau — do sau deu thi ca doan
          // song chi con 1 tone (mat song phang). Luc nuoc rong (tide01
          // thap) dai rong + sang hon: FOAM trong 3 cell (~12u) sat bo,
          // LAP them 3 cell nua; trieu cao thi hep lai (1 + 3 cell).
          // Chi ap cho o nuoc (d > 0), khong de len dai sang troi (SKY).
          if (lap && !black && c !== SKY) {
            const foamCells = tide01 < 0.5 ? 3 : 1;
            const l = lap[y * w + x];
            // R-B#6: bot theo lap[] rong + sau hon (d < 0.06 -> 0.10, LAP
            // them 3 -> 4 cell) de dai bot lien tuc o bo doc; van giu
            // nguong do sau de bot khong roi giua song sau khi trieu cao.
            if (l <= foamCells && d < 0.10) c = FOAM;
            else if (l <= foamCells + 4 && d < 0.10) c = LAP;
          }
        } else if (d > -dampD) {
          // Bùn ướt vừa lộ khi nước rút (đậm, có vệt bóng trời) rồi khô dần ra ngoài
          // (nhạt): vệt bờ ướt-khô chạy theo triều, để mắt thấy được mực nước lên xuống.
          // Do rong dai ti le tide01 (P3 step 6): trieu cao dai rong gap ~2 lan.
          // Audit 5 B#6: tone bun uot DAC theo do sau — bo vet sang caro
          // Bayer (b > 0.6) vi doc nhu loi dither, khong nhu bun uot.
          c = d > -wetShineD ? WET_SHINE : d > -wetD ? WET : DAMP;
        } else if (d > -dampDryD) {
          // P3: dat am phia KHO — dat ke bo (cao hon muc nuoc hien tai toi
          // dampDryD do cao) toi con ~82% do sang. Audit 5 B#6: tone dac,
          // bo dither Bayer o mep ngoai (b > 0.5) vi doc nhu caro.
          c = d > -dampDryInner ? DAMP_DRY : 0;
        }
        data[y * w + x] = c;
      }
    }
    // push only the slice just painted (a view on the same pixels, no copy)
    if (y1 > y0) this.waterCtx.putImageData(new ImageData(new Uint8ClampedArray(this.waterImage.data.buffer, y0 * w * 4, (y1 - y0) * w * 4), w, y1 - y0), 0, y0);
    this.waterRow = y1;
    if (y1 >= h) {
      this.waterRebuilding = false;
      this.waterDrawnLine = line;
      this.stillDrawnLine = stillLine;
    }
  }
  private waterTargetLine = 0;

  /** Floating water hyacinth (lục bình) rafts, placed once in the river channels. */
  private hyacinths: { x: number; y: number; seed: number }[] | null = null;

  /** Audit 6.11: do sau nuoc theo o 48x16 cho vong shimmer/bot — tinh 1 lan
   *  khi muc nuoc doi (>0.0025, cung nguong voi mat na nuoc), tra O(1) tu
   *  waterElev da co san; truoc day moi o nhin thay goi depthAt (kem
   *  floodBoost2 quet floodZones) sau cua hash — ~1.740 o shimmer + ~1.500 o
   *  bot o zoom 405. Do sau lay o tam o: du cho vet sang/bot trang tri thua. */
  private waterCellDepth: Float32Array | null = null;
  private waterCellLine = -1;
  private rebuildWaterCellDepth() {
    const cols = Math.ceil(this.worldW / 48);
    const rows = Math.ceil(this.worldH / 16);
    if (!this.waterCellDepth || this.waterCellDepth.length !== cols * rows) this.waterCellDepth = new Float32Array(cols * rows);
    if (!this.waterElev || !this.waterCanvas) return;
    const ew = this.waterCanvas.width;
    const eh = this.waterCanvas.height;
    const line = this.waterLine;
    const hasFlood = this.floodZones.length > 0;
    for (let r = 0; r < rows; r++) {
      const cy = r * 16 + 8;
      const er = Math.min(eh - 1, Math.floor(cy / WATER_RES));
      for (let c = 0; c < cols; c++) {
        const cx = c * 48 + 24;
        const ec = Math.min(ew - 1, Math.floor(cx / WATER_RES));
        this.waterCellDepth[r * cols + c] = Math.max(0, line + (hasFlood ? this.floodBoost2(cx, cy) : 0) - this.waterElev[er * ew + ec]);
      }
    }
    this.waterCellLine = line;
  }
  private cellDepth(x: number, y: number): number {
    const m = this.waterCellDepth;
    if (!m) return this.depthAt(x, y);
    const cols = Math.ceil(this.worldW / 48);
    const c = Math.max(0, Math.min(cols - 1, Math.floor(x / 48)));
    const r = Math.max(0, Math.min(Math.ceil(this.worldH / 16) - 1, Math.floor(y / 16)));
    return m[r * cols + c];
  }

  /** Draws the tide water in world space (call with the camera transform applied). */
  renderWater(ctx: CanvasRenderingContext2D, vLeft: number, vTop: number, vW: number, vH: number, time: number) {
    // P7-2: nuoc tu bat kip muc bac moi sau delay (time la wall time, giay).
    // Chi doi muc (rebuild se chay theo trigger ben duoi).
    if (this.stillCatchUpAt >= 0 && time >= this.stillCatchUpAt) {
      this.stillCatchUpAt = -1;
      if (this.stillStageLine !== this.stageLine) this.stillStageLine = this.stageLine;
    }
    // Audit 6.11: giu lai co dirty truoc khi khoi mask phia duoi an no.
    const waterWasDirty = this.waterDirty;
    if (!this.waterCanvas) this.rebuildWater();
    // P7: doi bac — huy rebuild dang do (muc cu) va bat dau rebuild moi ve muc
    // bac moi. Khong rebuild Infinity 1 khung: do duoc rebuild day du mat
    // 58-292 ms o headless (>> ngan sach 8 ms/khung) nen de tang dan 40
    // hang/khung nhu cu — mat na mo dan trong ~0.4 s, muc nuoc van dung yen
    // o 1 bac trong nhieu gio choi truoc khi nhay bac ke tiep.
    else if (this.stageChanged) {
      this.stageChanged = false;
      this.waterRebuilding = false;
      // P7-2: hen gio nuoc tu bat kip — delay 0.5 s + 0.2 s moi bac (bac 1:
      // 0.7 s, bac 2: 0.9 s, bac 3: 1.1 s), khoang cach cac bac tang dan de
      // tranh nhip tik-tak. Chi hen khi muc bac that su doi.
      if (this.stillStageLine !== this.stageLine) this.stillCatchUpAt = time + 0.5 + 0.2 * this.tideStage;
      this.rebuildWater(40);
    }
    else if (this.waterRebuilding) this.rebuildWater(40);
    else if (this.waterDirty || this.waterSkyDirty || Math.abs(this.waterDrawnLine - this.waterLine) > 0.0025 || Math.abs(this.stillDrawnLine - this.stillStageLine) > 0.0025) {
      // a sluice or flood changes the mask outright: redo it at once; the tide creeping can take a few frames
      const now = this.waterDirty;
      this.waterDirty = false;
      this.rebuildWater(now ? Infinity : 40);
    }
    if (!this.waterCanvas) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // only the part of the mask under the view
    const sx = Math.max(0, Math.floor(vLeft / WATER_RES) - 1);
    const sy = Math.max(0, Math.floor(vTop / WATER_RES) - 1);
    const sw = Math.min(this.waterCanvas.width - sx, Math.ceil(vW / WATER_RES) + 3);
    const sh = Math.min(this.waterCanvas.height - sy, Math.ceil(vH / WATER_RES) + 3);
    if (sw > 0 && sh > 0) ctx.drawImage(this.waterCanvas, sx, sy, sw, sh, sx * WATER_RES, sy * WATER_RES, sw * WATER_RES, sh * WATER_RES);

    // Audit 6.11: mat na o chi tinh lai khi muc nuoc dich >0.0025 hoac co luc
    // (sluice doi floodBoost2 ma waterLine khong doi).
    if (!this.waterCellDepth || Math.abs(this.waterCellLine - this.waterLine) > 0.0025 || waterWasDirty) {
      this.rebuildWaterCellDepth();
    }
    // P4: lap lanh theo bang GLINT (thay 2 luoi shimmer hash cu) —
    // lap lanh rieng cho vung nuoc sau van giu: nuoc sau tone WATER_RAMP[2]
    // + loi sang, nuoc nong tone WATER_RAMP[6]. Moi o 256x160 world co dung 1
    // diem co dinh (vi tri + lech chu ky theo hash), sang 0.6 s trong vong
    // 5 s: 1 px -> 3 px -> 5 px -> tach doi. Ho den dung WATER_RAMP_BLACK.
    // M1: chi con 1 map song — khong bao gio co ho den.
    const black = false;
    {
      const gx0 = Math.floor(vLeft / GLINT_CELL_W) * GLINT_CELL_W;
      const gy0 = Math.floor(vTop / GLINT_CELL_H) * GLINT_CELL_H;
      for (let cy = gy0; cy < vTop + vH; cy += GLINT_CELL_H) {
        for (let cx = gx0; cx < vLeft + vW; cx += GLINT_CELL_W) {
          const hx = hash2(cx, cy);
          const gx = cx + Math.floor(hx * (GLINT_CELL_W - 24)) + 12;
          const y = cy + Math.floor(hash2(cx + 7, cy + 3) * (GLINT_CELL_H - 8)) + 4;
          const depth = this.cellDepth(gx, y);
          if (depth < 0.05) continue;
          // Lech chu ky theo hash: diem sang dung 0.6 s roi tat 4.4 s.
          const ct = (time + hash2(cx + 13, cy + 29) * GLINT_CYCLE_S) % GLINT_CYCLE_S;
          if (ct >= GLINT_LIFE_S) continue;
          const q = ct / GLINT_LIFE_S;
          const bx = Math.round(gx * 0.5) * 2;
          const by = Math.round(y * 0.5) * 2;
          ctx.fillStyle = black
            ? WATER_RAMP_BLACK[2]
            : depth > 0.13
              ? WATER_RAMP[2]
              : WATER_RAMP[6];
          if (q < 0.25) {
            ctx.fillRect(bx, by, 2, 2);
          } else if (q < 0.5) {
            ctx.fillRect(bx - 2, by, 6, 2);
          } else if (q < 0.75) {
            ctx.fillRect(bx - 4, by, 10, 2);
            // Loi sang chi o nuoc sau (depth > 0.13) — lap lanh rieng cho
            // vung nuoc sau (audit 3.7); nuoc nong chi co vet mo.
            if (depth > 0.13) {
              ctx.fillStyle = black ? WATER_RAMP_BLACK[0] : WATER_RAMP[9];
              ctx.fillRect(bx - 1, by, 2, 2);
            }
          } else {
            // Tach doi: 2 vet 4 px cach nhau 4 px, mo dan ve het chu ky.
            ctx.fillRect(bx - 6, by, 4, 2);
            ctx.fillRect(bx + 2, by, 4, 2);
          }
        }
      }
    }

    // Audit 3.7: bong may troi tren vung nuoc sau — 3 vung toi mo, troi cham
    // theo gio, chi tam giua phai la nuoc sau (me co the cham bo, nhu may that).
    if (!black) {
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = '#0e2a30';
      for (let i = 0; i < 3; i++) {
        const cx = (((hash2(i, 61) * this.worldW + time * (6 + i * 2)) % this.worldW) + this.worldW) % this.worldW;
        const cy = hash2(i, 63) * this.worldH + Math.sin(time * 0.02 + i * 2) * 60;
        if (cx < vLeft - 280 || cx > vLeft + vW + 280 || cy < vTop - 160 || cy > vTop + vH + 160) continue;
        if (this.cellDepth(cx, cy) < 0.13) continue;
        ctx.beginPath();
        ctx.ellipse(Math.round(cx * 0.5) * 2, Math.round(cy * 0.5) * 2, 220 + i * 60, 90 + i * 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // P3 SpriteCook: song liem (lapping) — dai bot dut doan chay doc bo,
    // nho ra/thut vao theo chu ky 5 s, 2 lan/vong (thay bot cham nhap nhay
    // cu). phase(t,n) = 2π·n·t/5: so chu ky nguyen trong 5 s, khong vet
    // noi khi lap.
    // Do tu bo DA LAM MUOT (lapDist, bake o buildShoreFields — max-filter
    // 5x5): chi ve o gan bo da lam muot (lapDist 2-6) chu khong ve o bai
    // can giua song — khong thi moi khom co co 1 dai rieng (bai ao).
    // CHINH SO VOI CONG THUC GOC (ring = 2/3 co dinh): bo tham chieu
    // (SHORE_REF_LINE) lech khoi mep nuoc that 3-5 cell khi trieu thap/cao
    // (do doc bo ~0.03/cell), nen ring co dinh se kho o trieu thap va
    // chim giua vung nuoc o trieu cao; probe dem duoc ring 3 chi co 2
    // diem/khung (vo hinh). Thay bang dai do sau hien tai (d 0.005 -
    // lapOuter) — bam theo mep nuoc that o moi muc trieu — va "nho ra"
    // bang cach mo rong lapOuter 0.03 -> 0.055 khi sin(phase(t,2)) > 0.35
    // (2 lan/vong 5 s), nhu cong thuc ring goc.
    // Quet tung cell (buoc 4 world): dai chi rong 1-2 cell nen luoi thua
    // 16x8 bo lot gan het dai (probe: 2/3740 diem trung ring).
    // along = toa do doc bo (cell): truc doc khi bo gan thang dung (bo
    // gan nhat o dong/tay), truc ngang khi bo gan nam ngang. Trieu len
    // thi dai bot dam hon (nuoc vo manh vao bo).
    const tide01 = Math.max(0, Math.min(1.3, (this.waterLine - LOW_WATER) / 0.31));
    const lapPhase1 = (Math.PI * 2 * time) / 5;
    const lapPhase2 = (Math.PI * 4 * time) / 5;
    const lapOuter = Math.sin(lapPhase2) > 0.35 ? 0.055 : 0.03;
    ctx.globalAlpha = 0.4 + 0.3 * tide01;
    ctx.fillStyle = black ? '#c8b8d8' : '#eef4e4';
    {
      const lapElev = this.waterElev;
      const lapD = this.lapDist;
      const sDir = this.shoreDir;
      const lapGw = this.waterCanvas.width;
      const lapGh = this.waterCanvas.height;
      const lineNow = this.waterLine;
      if (lapElev && lapD) {
        const gx0 = Math.max(0, Math.floor(vLeft / WATER_RES));
        const gx1 = Math.min(lapGw - 1, Math.ceil((vLeft + vW) / WATER_RES));
        const gy0 = Math.max(0, Math.floor(vTop / WATER_RES));
        const gy1 = Math.min(lapGh - 1, Math.ceil((vTop + vH) / WATER_RES));
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * lapGw;
          for (let gx = gx0; gx <= gx1; gx++) {
            const gi = row + gx;
            const d = lineNow - lapElev[gi];
            if (d <= 0.005 || d >= lapOuter) continue;
            const ld = lapD[gi];
            if (ld < 2 || ld > 6) continue;
            let along = gx;
            if (sDir) {
              const dEW = Math.min(sDir[0][gi], sDir[1][gi]);
              const dNS = Math.min(sDir[2][gi], sDir[3][gi]);
              along = dEW <= dNS ? gy : gx;
            }
            const dash =
              Math.sin(along * 0.55 - lapPhase2) + 0.6 * Math.sin(along * 0.23 + 1.3 - lapPhase1);
            // R-B#6: dai liem lien tuc hon (nguong 0.55 -> 0.35, vach dai
            // 16 -> 24 de cac doan ke nhau noi thanh vet dai) thay vi dut
            // doan roi rac nhu cu.
            if (dash <= 0.35) continue;
            // Moi cell "on" ve 1 doan 24x3 (can giua cell): cac doan ke nhau
            // noi thanh vet dai 24-48 world, DAY 3px de doc duoc la "dai dut
            // doan" chu khong lan voi cham shimmer/dot dai sang (2px, cung
            // mau trang kem) — nhin that thay dot dai P1 at het vet liem.
            ctx.fillRect(gx * WATER_RES - 10, gy * WATER_RES - 1, 24, 3);
          }
        }
      }
    }
    // STEP 5 — P3: duong tiep xuc: duong sang dut doan BEN VA DUOI vat
    // dung trong nuoc (goc dua/duoc, chan nha san). Khong ve phia tren
    // (se thanh vien). Nhap nhay nhe: pulse = sin(x*0.9 + y*0.4 -
    // phase(t,2)) > 0.3, dung chung lapPhase2 cua vet liem. Ve trong
    // renderWater (tren mask nuoc, duoi sprite vat) bang mau bot.
    // (Lau say/da chi la stamp trong paintFloor, khong co props rieng
    // nen khong lam rieng — re duoc + goc cay + coc nha la doi tuong.)
    const contactCol = black ? '#c8b8d8' : '#eef4e4';
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = contactCol;
    const contactSeg = (x: number, y: number, len: number) => {
      if (Math.sin(x * 0.9 + y * 0.4 - lapPhase2) > 0.3) ctx.fillRect(x, y, len, 2);
    };
    // (a) Goc dua/duoc dang dung trong nuoc nong: 2 doan ben + 1 doan duoi.
    for (const p of this.palms) {
      if (p.x < vLeft - 40 || p.x > vLeft + vW + 40 || p.y < vTop - 30 || p.y > vTop + vH + 30) continue;
      const palmD = this.cellDepth(p.x, p.y);
      if (palmD < 0.01 || palmD > 0.35) continue;
      contactSeg(p.x - 16, p.y + 2, 10);
      contactSeg(p.x + 6, p.y + 2, 10);
      contactSeg(p.x - 7, p.y + 6, 14);
    }
    // (b) Chan nha san dang dung trong nuoc: doan dut doan doc chan truoc
    // (baseY = h.y + h.h, coc/be nam ngay duoi do).
    for (const h of this.houses) {
      const baseY = h.y + h.h;
      if (h.x + h.w < vLeft || h.x > vLeft + vW || baseY < vTop || baseY > vTop + vH + 30) continue;
      const houseD = this.cellDepth(h.x + h.w / 2, baseY + 4);
      if (houseD < 0.01 || houseD > 0.4) continue;
      for (let sx = h.x + 4; sx < h.x + h.w - 6; sx += 16) contactSeg(sx, baseY + 2, 10);
    }
    ctx.globalAlpha = 1;

    // Sóng lăn tăn: vệt sáng dài trôi xuôi dòng trên mặt nước, nhanh hơn lúc triều lên
    ctx.globalAlpha = 0.1 + 0.05 * tide01;
    ctx.fillStyle = black ? WATER_RAMP_BLACK[0] : WATER_RAMP[9];
    for (let i = 0; i < 10; i++) {
      const wy = vTop + ((i * 173 + time * (10 + tide01 * 10)) % Math.max(1, vH));
      const wx = vLeft + (hash2(i, 7) * Math.max(1, vW - 60));
      if (this.cellDepth(wx, wy) < 0.05) continue;
      ctx.fillRect(Math.round(wx * 0.5) * 2, Math.round(wy * 0.5) * 2, 24 + (i % 3) * 12, 2);
    }
    ctx.globalAlpha = 1;

    // Lục bình rafts drifting slowly with the current
    if (!this.hyacinths) {
      this.hyacinths = [];
      for (let i = 0; i < 900 && this.hyacinths.length < 64; i++) {
        const hx = hash2(i, 17) * this.worldW;
        const hy = hash2(i, 91) * this.worldH;
        if (this.elevationAt(hx, hy) < 0.22) this.hyacinths.push({ x: hx, y: hy, seed: i });
      }
    }
    if (!black) {
      for (const r of this.hyacinths) {
        const rx = r.x + Math.sin(time * 0.07 + r.seed) * 40;
        const ry = r.y + Math.sin(time * 0.05 + r.seed * 3) * 6;
        if (rx < vLeft - 40 || rx > vLeft + vW + 40 || ry < vTop - 30 || ry > vTop + vH + 30) continue;
        if (this.cellDepth(rx, ry) < 0.03) continue;
        const bx = Math.round(rx * 0.5) * 2;
        // P4: be luc binh nhap nho 1 px (virtual = 2 world) lech pha theo
        // seed; bong 1 px duoi be, dung yen tren mat nuoc (khong bob theo).
        const byBase = Math.round(ry * 0.5) * 2;
        const by = byBase + Math.round(Math.sin(time * 0.9 + r.seed * 1.7)) * 2;
        ctx.fillStyle = 'rgba(10, 20, 10, 0.35)';
        ctx.fillRect(bx - 10, byBase + 6, 20, 2);
        const n = 4 + (r.seed % 4);
        for (let k = 0; k < n; k++) {
          const ox = Math.round((hash2(r.seed, k) - 0.5) * 18) * 2;
          const oy = Math.round((hash2(k, r.seed) - 0.5) * 6) * 2;
          ctx.fillStyle = '#1e3a22';
          ctx.fillRect(bx + ox - 4, by + oy + 2, 8, 2);
          ctx.fillStyle = k % 2 ? '#3f7a3a' : '#4f8f45';
          ctx.fillRect(bx + ox - 4, by + oy - 2, 8, 4);
          ctx.fillStyle = '#7ab055';
          ctx.fillRect(bx + ox - 2, by + oy - 2, 2, 2);
        }
        if (r.seed % 3 !== 0) {
          ctx.fillStyle = '#b98ad8';
          ctx.fillRect(bx, by - 6, 4, 4);
          ctx.fillStyle = '#e2c8f2';
          ctx.fillRect(bx + 2, by - 6, 2, 2);
          ctx.fillStyle = '#f2d04a';
          ctx.fillRect(bx, by - 4, 2, 2);
        }
      }
    }

    // Bong ca duoi nuoc nong: dan ca boi lu lo gan bo, silhouette toi 2 tong,
    // troi cham theo dong roi doi huong; chi o nuoc thuong, khong ve o ho den.
    if (!black) {
      for (let i = 0; i < 8; i++) {
        const fx = hash2(i, 51) * this.worldW + Math.sin(time * 0.05 + i * 1.7) * 46;
        const fy = hash2(i, 77) * this.worldH + Math.cos(time * 0.04 + i * 2.3) * 12;
        if (fx < vLeft - 30 || fx > vLeft + vW + 30 || fy < vTop - 20 || fy > vTop + vH + 20) continue;
        const fd = this.cellDepth(fx, fy);
        if (fd < 0.05 || fd > 0.25) continue;
        const dir = Math.sin(time * 0.05 + i * 1.7) > 0 ? 1 : -1;
        const bx = Math.round(fx * 0.5) * 2;
        const by = Math.round(fy * 0.5) * 2;
        const wig = Math.round(Math.sin(time * 3 + i * 2) * 2);
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#16302c';
        ctx.fillRect(bx - 7, by - 2 + wig, 14, 4);
        ctx.fillRect(bx + dir * 7, by - 2 + wig, 4, 4);
        ctx.fillStyle = '#0e201e';
        ctx.fillRect(bx - 3, by - 2 + wig, 6, 2);
        ctx.globalAlpha = 1;
      }
    }

    // Beo tam: mang xanh li ti troi cham tren mat nuoc lang gan bo, cum theo
    // hash, troi xuoi dong; khong ve o ho den.
    if (!black) {
      for (let i = 0; i < 26; i++) {
        const dx = hash2(i, 31) * this.worldW + time * (2 + (i % 3)) + Math.sin(time * 0.1 + i) * 8;
        const dy = hash2(i, 47) * this.worldH + Math.cos(time * 0.07 + i * 2) * 5;
        const wx = ((dx % this.worldW) + this.worldW) % this.worldW;
        if (wx < vLeft - 30 || wx > vLeft + vW + 30 || dy < vTop - 20 || dy > vTop + vH + 20) continue;
        if (this.cellDepth(wx, dy) < 0.03) continue;
        const px = Math.round(wx * 0.5) * 2;
        const py = Math.round(dy * 0.5) * 2;
        const n = 5 + (i % 4);
        for (let k = 0; k < n; k++) {
          const ox = Math.round((hash2(i, k) - 0.5) * 22) * 2;
          const oy = Math.round((hash2(k, i) - 0.5) * 8) * 2;
          ctx.fillStyle = k % 3 === 0 ? '#5a8a3a' : '#3f7030';
          ctx.fillRect(px + ox - 2, py + oy - 1, 4, 2);
        }
        if (i % 4 === 0) {
          ctx.fillStyle = '#8ab055';
          ctx.fillRect(px, py - 2, 2, 2);
        }
      }
    }
    ctx.restore();
  }

  /**
   * Warm lights reflected in the water as wobbling vertical columns (call after the lighting pass,
   * camera transform applied, additive blend). Lights on dry land reflect only if water lies below them.
   */
  renderLightReflections(ctx: CanvasRenderingContext2D, lights: { x: number; y: number }[], time: number, strength: number) {
    if (strength <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const lx = Math.round(l.x * 0.5) * 2;
      for (let k = 0; k < 34; k += 2) {
        // Audit 6.4: bo hang truoc khi hoi depthAt (truoc day tinh xong moi bo).
        if ((k + Math.floor(time * 8)) % 3 === 0) continue;
        const wy = l.y + 20 + k * 4;
        if (this.depthAt(l.x, wy) < 0.01) continue;
        const fade = 1 - k / 34;
        const wob = Math.round(Math.sin(time * 3 + k * 0.9 + l.x) * 2) * 2;
        const half = Math.max(2, Math.round((6 - k * 0.12) * (0.6 + 0.4 * Math.sin(time * 5 + k))) * 2);
        ctx.globalAlpha = 0.5 * fade * strength;
        ctx.fillStyle = k < 6 ? '#ffd27a' : '#ff9a4a';
        ctx.fillRect(lx - half + wob, Math.round(wy * 0.5) * 2, half * 2, 4);
      }
    }
    ctx.restore();
  }
}
