// Cá kèo / lươn / ba khía ở bãi bùn: ban ngày là cá kèo nhảy, ban đêm là cua
// với lươn; lại gần thì chạy, chạm vào thì bắt được (cá vào kho, +tiền).
//
// Owns the critter list and the spawn timer. Everything the critters can
// touch — the player, the river, the pantry, sound, particles, the camera —
// arrives through CritterCtx, built fresh by Game at the two places that
// need it (per-frame update and render).
//
// Refactor vòng 2: 15 critter bắt tay theo vòng ý tưởng (dế, ve sầu, chuồn
// chuồn, bướm, cào cào, bọ cánh cam, bọ hung, ốc sên, ốc gạo, còng gió, bọ
// ngựa, tắc kè, kiến vàng, tôm càng xanh, rắn nước) cũng về đây thành bảng
// CRITTER_DEFS + các method updateRound/tryInteract/promptAt/clockLabels/
// dots/renderRound. Trước đây mỗi con một khối spawn/update/prompt/minimap
// riêng rải khắp Game (~35 dòng/con, khung y hệt nhau, chỉ khác cửa giờ,
// chỗ spawn, giá, màu chấm, hàm vẽ). Thêm con mới chỉ cần 1 dòng def +
// 1 hàm vẽ trong critter_sprites (nếu chưa có).
//
// Giữ code riêng trong Game (không theo mẫu chung): ếch (soi ếch đêm mưa),
// mực ống (soi đèn), cua đồng đêm (bắt bằng E, 20% bị kẹp), ốc bươu vàng
// (bò trên bờ ruộng, có vx/fat), nấm mối sau mưa.
import type { Player } from './player';
import type { DeltaWorld } from './delta_world';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';
import type { Camera } from './camera';
import * as CS from './critter_sprites';

// Bảng dữ liệu 15 critter bắt tay theo vòng ý tưởng — SINH TỰ ĐỘNG từ
// critters_extract.json (xem ~/workspace/refactor2-scratch/critter_extract.cjs).
// Không sửa tay: sửa script rồi sinh lại.
// Thứ tự = thứ tự khối update trong Game cũ (để giữ đúng thứ tự spawn/xóa).
export type RoundCritterId = 'crickets' | 'cicadas' | 'dragonflies' | 'butterflies' | 'grasshoppers' | 'ladybugs' | 'dungBeetles' | 'gardenSnails' | 'riceSnails' | 'congGios' | 'mantises' | 'tokays' | 'kienVang' | 'prawns' | 'snakes';
export type SpawnMode = 'grass' | 'house' | 'palm' | 'player';
export type DrawPhase = 'pct3' | 'pct4' | 'pct2dir' | 'clock';

export interface RoundCritterDef {
  id: RoundCritterId;
  night: boolean; // true = chỉ spawn ban đêm; false = chỉ ban ngày
  t0: number | null; t1: number | null; // cửa giờ time01, null = cả ngày/đêm
  weather: 'dry' | 'rain' | null; // dry = intensity < 0.3, rain = >= 0.3, null = không kiểm tra
  max: number; timer: number; life: number;
  spawn: SpawnMode;
  clearOutside: boolean; // hết cửa giờ thì xóa sạch
  extraCaught: boolean; // chỉ dế: chỉ spawn khi cricketsCaught < 3
  price: number | null; // tiền khi chạm-bắt; null = dế (đếm) hoặc E-bắt
  catchText: string | null; // dế: template {n} = số dế đã bắt
  catchColor: string | null;
  barkDog: string; barkBanner: string;
  clock: string | null; // nhãn đồng hồ ' · ...', null = không có nhãn
  dot: [string, string] | null; // màu chấm bản đồ [nhấp nháy, thường]
  dotNightOnly: boolean;
  drawFn: 'drawCricket' | 'drawCicada' | 'drawDragonfly' | 'drawButterfly' | 'drawGrasshopper' | 'drawLadybug' | 'drawDungBeetle' | 'drawSnail' | 'drawCrab' | 'drawMantis' | 'drawTokay' | 'drawKienVang' | 'drawPrawn' | 'drawWaterSnake';
  drawPhase: DrawPhase;
  prompt: string | null; // nhãn prompt E (tôm/rắn), null = không có
}

export const CRITTER_DEFS: RoundCritterDef[] = [
  { id: 'crickets', night: false, t0: null, t1: null, weather: 'dry', max: 3, timer: 3, life: 60, spawn: 'grass', clearOutside: false, extraCaught: true, price: null, catchText: 'Bắt được con dế cơm ({n}/3 — tối ra sân làng đá dế)', catchColor: '#c8b060', barkDog: 'Gâu gâu! Dế cơm ra bãi cỏ rồi — đi ngang chạm là bắt được, tối ra sân làng đá dế!', barkBanner: '🦗 Dế cơm ra bãi cỏ! Mực sủa báo — đi ngang chạm là bắt, tối ra sân làng đá dế thắng $10.', clock: null, dot: null, dotNightOnly: false, drawFn: 'drawCricket', drawPhase: 'pct4', prompt: null },
  { id: 'cicadas', night: false, t0: 0.2, t1: 0.35, weather: 'dry', max: 2, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 6, catchText: 'Bắt được con ve sầu, bán cho trẻ con $6', catchColor: '#7ac85a', barkDog: 'Gâu gâu! Ve sầu đậu trên cây kêu râm ran — đi ngang chạm là bắt được, bán cho trẻ con $6 một con!', barkBanner: '🪰 Ve sầu đậu trên cây buổi trưa! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $6/con.', clock: ' · VE SẦU', dot: ['#7ae85a', '#c8f0a0'], dotNightOnly: false, drawFn: 'drawCicada', drawPhase: 'pct3', prompt: null },
  { id: 'dragonflies', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 4, catchText: 'Bắt được con chuồn chuồn ớt đỏ, bán cho trẻ con $4', catchColor: '#e85a3a', barkDog: 'Gâu gâu! Chuồn chuồn ớt bay về bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!', barkBanner: '🪰 Chuồn chuồn bay về bãi cỏ buổi sáng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $4/con.', clock: ' · CHUỒN CHUỒN', dot: ['#5aa8e8', '#a0d8f0'], dotNightOnly: false, drawFn: 'drawDragonfly', drawPhase: 'pct3', prompt: null },
  { id: 'butterflies', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 5, catchText: 'Bắt được con bướm cánh vàng, bán cho trẻ con $5', catchColor: '#f0c040', barkDog: 'Gâu gâu! Bướm vàng bay về bãi hoa rồi — đi ngang chạm là bắt được, bán cho trẻ con $5 một con!', barkBanner: '🦋 Bướm bay về bãi hoa buổi sáng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $5/con.', clock: ' · BƯỚM', dot: ['#f0a0d8', '#f8d0e8'], dotNightOnly: false, drawFn: 'drawButterfly', drawPhase: 'pct3', prompt: null },
  { id: 'grasshoppers', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 3, catchText: 'Bắt được con cào cào xanh, bán cho trẻ con $3', catchColor: '#7ac85a', barkDog: 'Gâu gâu! Cào cào bay về bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!', barkBanner: '🦗 Cào cào bay về bãi cỏ buổi sáng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $3/con.', clock: ' · CÀO CÀO', dot: ['#6ac85a', '#c8f0a0'], dotNightOnly: false, drawFn: 'drawGrasshopper', drawPhase: 'pct3', prompt: null },
  { id: 'ladybugs', night: false, t0: 0.3, t1: 0.45, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 4, catchText: 'Bắt được con bọ cánh cam, bán cho trẻ con $4', catchColor: '#e84a3a', barkDog: 'Gâu gâu! Bọ cánh cam đậu trên lá rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!', barkBanner: '🐞 Bọ cánh cam đậu trên lá buổi chiều! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $4/con.', clock: ' · BỌ CÁNH CAM', dot: ['#e84a3a', '#f0a0a0'], dotNightOnly: false, drawFn: 'drawLadybug', drawPhase: 'pct3', prompt: null },
  { id: 'dungBeetles', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 3, catchText: 'Bắt được con bọ hung đen bóng, bán cho trẻ con $3', catchColor: '#8a7a5a', barkDog: 'Gâu gâu! Bọ hung bò lên bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!', barkBanner: '🪲 Bọ hung bò lên bãi cỏ buổi sáng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $3/con.', clock: ' · BỌ HUNG', dot: ['#8a6a3a', '#c8b090'], dotNightOnly: false, drawFn: 'drawDungBeetle', drawPhase: 'pct3', prompt: null },
  { id: 'gardenSnails', night: false, t0: 0.05, t1: 0.3, weather: 'rain', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 2, catchText: 'Bắt được con ốc sên bò chậm, bán cho trẻ con $2', catchColor: '#a88848', barkDog: 'Gâu gâu! Ốc sên bò ra bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $2 một con!', barkBanner: '🐌 Ốc sên bò ra bãi cỏ sau mưa! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $2/con.', clock: ' · ỐC SÊN', dot: ['#8ac85a', '#c8f0a0'], dotNightOnly: false, drawFn: 'drawSnail', drawPhase: 'pct2dir', prompt: null },
  { id: 'riceSnails', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 3, catchText: 'Bắt được con ốc gạo vỏ vàng, bán cho trẻ con $3', catchColor: '#c8a848', barkDog: 'Gâu gâu! Ốc gạo bò lên bờ ruộng rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!', barkBanner: '🐌 Ốc gạo bò lên bờ ruộng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $3/con.', clock: ' · ỐC GẠO', dot: ['#e8c820', '#f0e0a0'], dotNightOnly: false, drawFn: 'drawSnail', drawPhase: 'pct2dir', prompt: null },
  { id: 'congGios', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 3, catchText: 'Bắt được con còng gió càng to, bán cho trẻ con $3', catchColor: '#c86a44', barkDog: 'Gâu gâu! Còng gió chạy lên bãi bùn rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!', barkBanner: '🦀 Còng gió chạy lên bãi bùn! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $3/con.', clock: ' · CÒNG GIÓ', dot: ['#8a5a3a', '#c8a888'], dotNightOnly: false, drawFn: 'drawCrab', drawPhase: 'clock', prompt: null },
  { id: 'mantises', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'grass', clearOutside: true, extraCaught: false, price: 4, catchText: 'Bắt được con bọ ngựa xanh rì, bán cho trẻ con $4', catchColor: '#7ac85a', barkDog: 'Gâu gâu! Bọ ngựa đậu trên bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!', barkBanner: '🦗 Bọ ngựa đậu trên bãi cỏ! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $4/con.', clock: ' · BỌ NGỰA', dot: ['#7ac85a', '#c8f0a0'], dotNightOnly: false, drawFn: 'drawMantis', drawPhase: 'pct3', prompt: null },
  { id: 'tokays', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'house', clearOutside: true, extraCaught: false, price: 5, catchText: 'Bắt được con tắc kè kêu tắc tắc, bán cho trẻ con $5', catchColor: '#e8a040', barkDog: 'Gâu gâu! Tắc kè đậu trên vách nhà rồi — đi ngang chạm là bắt được, bán cho trẻ con $5 một con!', barkBanner: '🦎 Tắc kè đậu trên vách nhà! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $5/con.', clock: ' · TẮC KÈ', dot: ['#7ac85a', '#c8f0a0'], dotNightOnly: false, drawFn: 'drawTokay', drawPhase: 'pct4', prompt: null },
  { id: 'kienVang', night: false, t0: 0.05, t1: 0.3, weather: 'dry', max: 3, timer: 4, life: 45, spawn: 'palm', clearOutside: true, extraCaught: false, price: 2, catchText: 'Bắt được con kiến vàng bụng to, bán cho trẻ con $2', catchColor: '#e8c020', barkDog: 'Gâu gâu! Kiến vàng bò lên gốc cây rồi — đi ngang chạm là bắt được, bán cho trẻ con $2 một con!', barkBanner: '🐜 Kiến vàng bò lên gốc cây! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $2/con.', clock: null, dot: ['#e8c020', '#f0e060'], dotNightOnly: false, drawFn: 'drawKienVang', drawPhase: 'pct3', prompt: null },
  { id: 'prawns', night: true, t0: null, t1: null, weather: null, max: 3, timer: 4, life: 60, spawn: 'player', clearOutside: false, extraCaught: false, price: null, catchText: null, catchColor: null, barkDog: 'Gâu gâu! Tôm càng xanh bò lên bờ sông — ra bắt đi, đói thì nướng ăn, đủ 2 con thì nướng muối ớt!', barkBanner: '🦐 Tôm càng xanh bò lên bờ sông! Mực sủa báo — ra bắt, đủ 2 con thì nướng muối ớt ở bếp.', clock: null, dot: null, dotNightOnly: false, drawFn: 'drawPrawn', drawPhase: 'clock', prompt: 'BẮT TÔM CÀNG XANH (đói thì nướng ăn +20 bụng, không thì để dành nướng muối ớt)' },
  { id: 'snakes', night: true, t0: null, t1: null, weather: null, max: 2, timer: 6, life: 60, spawn: 'player', clearOutside: false, extraCaught: false, price: null, catchText: null, catchColor: null, barkDog: 'Gâu gâu! Rắn nước bò lên bờ sông — ra bắt bán $12 đi, coi chừng nó cắn!', barkBanner: '🐍 Rắn nước bò lên bờ sông! Mực sủa báo — ra bắt bán $12/con, coi chừng bị cắn.', clock: null, dot: ['#7ae85a', '#c8f0a0'], dotNightOnly: true, drawFn: 'drawWaterSnake', drawPhase: 'clock', prompt: 'BẮT RẮN NƯỚC (bán $12/con — coi chừng bị cắn -8 máu)' },
];

export interface RoundCritter {
  x: number;
  y: number;
  t: number;
}

export interface Critter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  eel: boolean;
  t: number;
  keo: boolean;
}

export interface CritterCtx {
  delta: DeltaWorld | null;
  player: Player;
  isNight: boolean;
  pantry: { CA: number; GAO: number; TRUNG: number; RAU: number };
  sound: SoundManager;
  particles: ParticleSystem;
  camera: Camera;
  // Them cho critter registry (vong 21-44): cua gio, dem, thoi tiet, Muc, UI,
  // bung/an, gio tom cang (nguyen lieu bep, Game giu field), dong ho chay.
  time01: number;
  nightNumber: number;
  weatherIntensity: number;
  dog: { barked: string | null };
  ui: { showEventBanner: (text: string, ms: number) => void };
  hunger: number;
  eat: (n: number) => void;
  tomCang: () => number;
  setTomCang: (n: number) => void;
  runClock: number;
}

const freshRoundLists = (): Record<RoundCritterId, RoundCritter[]> => {
  const o = {} as Record<RoundCritterId, RoundCritter[]>;
  for (const def of CRITTER_DEFS) o[def.id] = [];
  return o;
};
const freshRoundTimers = (): Record<RoundCritterId, number> => {
  const o = {} as Record<RoundCritterId, number>;
  for (const def of CRITTER_DEFS) o[def.id] = 0;
  return o;
};
const freshRoundBarkDays = (): Record<RoundCritterId, number> => {
  const o = {} as Record<RoundCritterId, number>;
  for (const def of CRITTER_DEFS) o[def.id] = -1;
  return o;
};
const DEF_BY_ID: Record<RoundCritterId, RoundCritterDef> = (() => {
  const o = {} as Record<RoundCritterId, RoundCritterDef>;
  for (const def of CRITTER_DEFS) o[def.id] = def;
  return o;
})();

export class CritterSystem {
  critters: Critter[] = [];
  private critterT = 0;

  /** Critter registry vong 21-44: moi con mot danh sach {x, y, t}. */
  roundLists: Record<RoundCritterId, RoundCritter[]> = freshRoundLists();
  private roundTimers: Record<RoundCritterId, number> = freshRoundTimers();
  private roundBarkDays: Record<RoundCritterId, number> = freshRoundBarkDays();
  /** So de da bat mang theo (dung cho nhan dong ho DA DE + da de o dinh). */
  cricketsCaught = 0;

  reset(): void {
    this.critters = [];
    this.critterT = 0;
    // Registry: xoa sach nhu reset field cu trong startNewRun. QUIRK GIU NGUYEN:
    // code goc khong bao gio reset butterflyT (khong co dong this.butterflyT = 0
    // trong startNewRun) nen timer buom mang sang run moi; giu dung de hanh vi
    // spawn buom run sau giong het cu.
    const butterflyT = this.roundTimers.butterflies;
    this.roundLists = freshRoundLists();
    this.roundTimers = freshRoundTimers();
    this.roundTimers.butterflies = butterflyT;
    this.roundBarkDays = freshRoundBarkDays();
    this.cricketsCaught = 0;
  }

  update(dt: number, ctx: CritterCtx): void {
    const d = ctx.delta;
    if (!d) return;
    const p = ctx.player;
    // by day the mud belongs to cá kèo (mudskippers) hopping about; by night to crabs and eels
    const day = !ctx.isNight;
    for (let i = this.critters.length - 1; i >= 0; i--) if (!!this.critters[i].keo !== day) this.critters.splice(i, 1);
    const mud = (x: number, y: number) => d.depthAt(x, y) === 0 && d.elevationAt(x, y) < 0.5;
    this.critterT -= dt;
    if (this.critterT <= 0 && this.critters.length < 7 && mud(p.x, p.y)) {
      this.critterT = 2.5;
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 80 + Math.random() * 140;
        const x = p.x + Math.cos(a) * rr;
        const y = p.y + Math.sin(a) * rr * 0.7;
        if (!mud(x, y)) continue;
        this.critters.push({ x, y, vx: 0, vy: 0, eel: !day && Math.random() < 0.3, t: 0, keo: day });
        break;
      }
    }
    for (const c of this.critters) {
      c.t += dt;
      // crabs scuttle sideways in bursts, eels wriggle; both flee when you come close
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const dd = Math.hypot(dx, dy) || 1;
      if (c.keo) {
        // a hop every so often, a long skip away when you come near
        if (dd < 90 && Math.random() < dt * 3) {
          c.vx = (dx / dd) * 160;
          c.vy = (dy / dd) * 110;
        } else if (Math.random() < dt * 0.6) {
          c.vx = (Math.random() - 0.5) * 120;
          c.vy = (Math.random() - 0.5) * 60;
        }
      } else if (dd < 70) {
        c.vx = (dx / dd) * (c.eel ? 60 : 80);
        c.vy = (dy / dd) * (c.eel ? 60 : 40);
      } else if (Math.random() < dt * 0.8) {
        c.vx = (Math.random() - 0.5) * (c.eel ? 50 : 90);
        c.vy = (Math.random() - 0.5) * 20;
      }
      const nx = c.x + c.vx * dt;
      const ny = c.y + c.vy * dt;
      if (mud(nx, ny) || d.depthAt(nx, ny) > 0) {
        c.x = nx;
        c.y = ny;
      }
      c.vx *= c.keo ? 0.9 : 0.96;
      c.vy *= c.keo ? 0.9 : 0.96;
    }
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      if (d.depthAt(c.x, c.y) > 0.04 || c.t > 30) {
        this.critters.splice(i, 1);
        continue;
      }
      if (!p.isDead && Math.hypot(c.x - p.x, c.y - p.y) < 20) {
        this.critters.splice(i, 1);
        ctx.pantry.CA += 1;
        p.cash += c.keo ? 3 : c.eel ? 6 : 4;
        ctx.sound.playHarvest();  // R-C#6: bat sinh vat sot soat, khong keu tieng tien
        ctx.particles.spawnFloatingText(c.keo ? 'Chụp được con cá kèo nhảy lóc chóc +$3' : c.eel ? 'Chụp được con lươn! +$6' : 'Bắt được con ba khía +$4', c.x, c.y - 24, '#e8d07a', 11);
      }
    }
  }

  render(ctx2d: CanvasRenderingContext2D, ctx: CritterCtx): void {
    for (const c of this.critters) {
      if (!ctx.camera.isVisible(c.x, c.y, 20)) continue;
      if (c.keo) CS.drawMudskipper(ctx2d, c.x, c.y, c.vx >= 0 ? 1 : -1, Math.hypot(c.vx, c.vy) > 20);
      else if (c.eel) CS.drawEel(ctx2d, c.x, c.y, c.t);
      else CS.drawCrab(ctx2d, c.x, c.y, c.t);
    }
  }

  // ---- Registry critter vong 21-44 ----

  /** Co con registry nao dang ton tai khong (cho dieu kien ve cua Game). */
  anyRound(): boolean {
    for (const def of CRITTER_DEFS) if (this.roundLists[def.id].length > 0) return true;
    return false;
  }

  /** Spawn/update/tan/cham-bat cho 13 con ban ngay + tom/ran ban dem, dung thu tu def. */
  updateRound(dt: number, ctx: CritterCtx): void {
    const d = ctx.delta;
    if (!d) return;
    const p = ctx.player;
    for (const def of CRITTER_DEFS) {
      if (def.id === 'prawns' || def.id === 'snakes') continue; // spawn dem rieng ben duoi
      const inWindow =
        !ctx.isNight &&
        (def.t0 === null || (ctx.time01 >= def.t0 && ctx.time01 < (def.t1 as number))) &&
        (def.weather === 'dry' ? ctx.weatherIntensity < 0.3 : ctx.weatherIntensity >= 0.3);
      if (inWindow) {
        this.roundTimers[def.id] -= dt;
        if (this.roundTimers[def.id] <= 0 && this.roundLists[def.id].length < def.max && (!def.extraCaught || this.cricketsCaught < 3)) {
          this.roundTimers[def.id] = def.timer;
          for (let k = 0; k < 10; k++) {
            const spot = this.pickSpot(def, d, ctx);
            if (spot === 'stop') break;
            if (!spot) continue;
            this.roundLists[def.id].push({ x: spot.x, y: spot.y, t: def.life });
            if (this.roundLists[def.id].length === 1 && this.roundBarkDays[def.id] !== ctx.nightNumber) {
              this.roundBarkDays[def.id] = ctx.nightNumber;
              ctx.dog.barked = def.barkDog;
              ctx.ui.showEventBanner(def.barkBanner, 5000);
            }
            break;
          }
        }
      } else if (def.clearOutside && this.roundLists[def.id].length) {
        this.roundLists[def.id] = [];
      }
      // Tan theo thoi gian + cham-bat: chay ca ngoai cua gio, nhu code goc.
      for (const c of this.roundLists[def.id]) c.t -= dt;
      this.roundLists[def.id] = this.roundLists[def.id].filter((c) => c.t > 0);
      for (let i = this.roundLists[def.id].length - 1; i >= 0; i--) {
        const c = this.roundLists[def.id][i];
        if (!p.isDead && Math.hypot(c.x - p.x, c.y - p.y) < 22) {
          this.roundLists[def.id].splice(i, 1);
          if (def.id === 'crickets') {
            this.cricketsCaught++;
            ctx.sound.playHarvest();  // R-C#6: bat sinh vat sot soat, khong keu tieng tien
            ctx.particles.spawnFloatingText((def.catchText as string).replace('{n}', String(this.cricketsCaught)), c.x, c.y - 24, def.catchColor as string, 11);
          } else {
            p.cash += def.price as number;
            ctx.sound.playHarvest();  // R-C#6: bat sinh vat sot soat, khong keu tieng tien
            ctx.particles.spawnFloatingText(def.catchText as string, c.x, c.y - 24, def.catchColor as string, 11);
          }
        }
      }
    }
    // Tom cang xanh + ran nuoc: ban dem, quanh nguoi choi, khong xoa khi het dem (tu tan).
    for (const id of ['prawns', 'snakes'] as const) {
      const def = DEF_BY_ID[id];
      if (ctx.isNight) {
        this.roundTimers[id] -= dt;
        if (this.roundTimers[id] <= 0 && this.roundLists[id].length < def.max) {
          this.roundTimers[id] = def.timer;
          for (let k = 0; k < 10; k++) {
            const spot = this.pickSpot(def, d, ctx);
            if (spot === 'stop') break;
            if (!spot) continue;
            this.roundLists[id].push({ x: spot.x, y: spot.y, t: def.life });
            if (this.roundLists[id].length === 1 && this.roundBarkDays[id] !== ctx.nightNumber) {
              this.roundBarkDays[id] = ctx.nightNumber;
              ctx.dog.barked = def.barkDog;
              ctx.ui.showEventBanner(def.barkBanner, 5000);
            }
            break;
          }
        }
      }
    }
    // Tan: ran truoc, tom sau (dung thu tu code goc; muc tan rieng, o lai Game).
    for (const q of this.roundLists.snakes) q.t -= dt;
    this.roundLists.snakes = this.roundLists.snakes.filter((q) => q.t > 0);
    for (const q of this.roundLists.prawns) q.t -= dt;
    this.roundLists.prawns = this.roundLists.prawns.filter((q) => q.t > 0);
  }

  /** Chon diem spawn theo kieu cua def; null = thu lai, 'stop' = het cho (nha/cay). */
  private pickSpot(def: RoundCritterDef, d: DeltaWorld, ctx: CritterCtx): { x: number; y: number } | null | 'stop' {
    if (def.spawn === 'grass') {
      const a = Math.random() * Math.PI * 2;
      const rr = 100 + Math.random() * 220;
      const x = d.village.x + Math.cos(a) * rr;
      const y = d.village.y + Math.sin(a) * rr * 0.7;
      if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.55) return null;
      return { x, y };
    }
    if (def.spawn === 'player') {
      const a = Math.random() * Math.PI * 2;
      const rr = 120 + Math.random() * 200;
      const x = ctx.player.x + Math.cos(a) * rr;
      const y = ctx.player.y + Math.sin(a) * rr * 0.7;
      if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.5) return null;
      return { x, y };
    }
    if (def.spawn === 'house') {
      const hs = d.houses;
      if (hs.length === 0) return 'stop';
      const h = hs[Math.floor(Math.random() * hs.length)];
      const x = h.x + 8 + Math.random() * Math.max(8, h.w - 16);
      const y = h.y + h.h - 6 - Math.random() * 20;
      if (d.depthAt(x, y) > 0) return null;
      return { x, y };
    }
    // palm: goc cay trong vong 450 quanh lang
    const trees = d.palms.filter((t) => Math.hypot(t.x - d.village.x, t.y - d.village.y) < 450);
    if (trees.length === 0) return 'stop';
    const tr = trees[Math.floor(Math.random() * trees.length)];
    const x = tr.x + (Math.random() * 24 - 12);
    const y = tr.y + 6 + Math.random() * 10;
    if (d.depthAt(x, y) > 0) return null;
    return { x, y };
  }

  /** Nhan E bat tom cang xanh / ran nuoc ban dem (ban kinh 40, tom truoc ran sau). */
  tryInteract(ctx: CritterCtx): boolean {
    if (!ctx.isNight) return false;
    const p = ctx.player;
    const pr = this.roundLists.prawns.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 40);
    if (pr) {
      this.roundLists.prawns.splice(this.roundLists.prawns.indexOf(pr), 1);
      ctx.sound.playHarvest();  // R-C#6: bat sinh vat sot soat, khong keu tieng tien
      if (ctx.hunger < 60) {
        ctx.eat(20);
        ctx.particles.spawnFloatingText('Bắt được tôm càng xanh, nướng vội ăn tại chỗ: +20 bụng', pr.x, pr.y - 30, '#e8a040', 11);
      } else if (ctx.tomCang() >= 4) {
        p.cash += 12;
        ctx.particles.spawnFloatingText('Giỏ tôm càng đầy rồi (4 con), con này bán luôn $12', pr.x, pr.y - 30, '#e8a040', 11);
      } else {
        ctx.setTomCang(ctx.tomCang() + 1);
        ctx.particles.spawnFloatingText('Bắt được tôm càng xanh (đang có ' + ctx.tomCang() + ' con — đủ 2 con thì nướng muối ớt ở bếp)', pr.x, pr.y - 30, '#e8a040', 11);
      }
      return true;
    }
    const sn = this.roundLists.snakes.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < 40);
    if (sn) {
      this.roundLists.snakes.splice(this.roundLists.snakes.indexOf(sn), 1);
      p.cash += 12;
      ctx.sound.playHarvest();  // R-C#6: bat sinh vat sot soat, khong keu tieng tien
      if (Math.random() < 0.2) {
        p.takeDamage(8);
        ctx.particles.spawnFloatingText('Bắt được rắn nước bán $12 — nhưng nó cắn một phát đau điếng: -8 máu', sn.x, sn.y - 30, '#f87171', 11);
      } else {
        ctx.particles.spawnFloatingText('Bắt được rắn nước, bán cho ghe buôn $12', sn.x, sn.y - 30, '#7ae85a', 11);
      }
      return true;
    }
    return false;
  }

  /** Prompt E cho tom/ran o gan (ban dem, ban kinh 40, tom truoc ran sau). */
  promptAt(ctx: CritterCtx): { label: string; x: number; y: number } | null {
    if (!ctx.isNight) return null;
    const p = ctx.player;
    for (const id of ['prawns', 'snakes'] as const) {
      const def = DEF_BY_ID[id];
      if (def.prompt && this.roundLists[id].some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 40)) {
        const s = ctx.camera.worldToScreen(p.x, p.y - 70);
        return { label: def.prompt, x: s.x, y: s.y };
      }
    }
    return null;
  }

  /** Chuoi nhan dong ho ban ngay (' · VE SẦU · ...'), theo dung thu tu def. */
  clockLabels(time01: number, isNight: boolean): string {
    if (isNight) return '';
    let out = '';
    for (const def of CRITTER_DEFS) {
      if (!def.clock) continue;
      if (def.t0 !== null && !(time01 >= def.t0 && time01 < (def.t1 as number))) continue;
      if (this.roundLists[def.id].length > 0) out += def.clock;
    }
    return out;
  }

  /** Cham ban do cho cac con co dot (nhap nhay blink); ran chi ban dem. */
  dots(dot: (x: number, y: number, color: string, size: number) => void, blink: boolean, s: number, isNight: boolean): void {
    for (const def of CRITTER_DEFS) {
      if (!def.dot) continue;
      if (def.dotNightOnly && !isNight) continue;
      for (const c of this.roundLists[def.id]) dot(c.x, c.y, blink ? def.dot[0] : def.dot[1], s);
    }
  }

  /** Ve 15 con registry (goi trong transform cua Game, nhu cac vong cu). */
  renderRound(ctx2d: CanvasRenderingContext2D, ctx: CritterCtx): void {
    for (const def of CRITTER_DEFS) {
      for (const c of this.roundLists[def.id]) {
        if (!ctx.camera.isVisible(c.x, c.y, 20)) continue;
        this.drawOne(ctx2d, def, c.x, c.y, ctx.runClock);
      }
    }
  }

  private drawOne(ctx2d: CanvasRenderingContext2D, def: RoundCritterDef, x: number, y: number, runClock: number): void {
    // Cast an toan: phase cua def quyet dinh kieu tham so thu 4 cua tung ham ve
    // (boolean cho %3/%4, huong 1|-1 cho oc, so thoi gian cho cua/tom/ran).
    const fn = CS[def.drawFn] as (c: CanvasRenderingContext2D, x: number, y: number, p: boolean | number) => void;
    if (def.drawPhase === 'pct3') fn(ctx2d, x, y, Math.floor(runClock * 2 + x) % 3 === 0);
    else if (def.drawPhase === 'pct4') fn(ctx2d, x, y, Math.floor(runClock * 2 + x) % 4 === 0);
    else if (def.drawPhase === 'pct2dir') fn(ctx2d, x, y, Math.floor(runClock * 2 + x) % 2 === 0 ? 1 : -1);
    else fn(ctx2d, x, y, runClock + x);
  }
}
