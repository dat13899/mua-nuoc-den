// Hình người ở sân làng vẽ trong depth queue (kind 50-61, 62-96): người bán dạo,
// trò chơi sân làng, bà nấu ăn/giặt đồ, gà/lu nước, mèo Mun, lồng cu gáy.
// Trước đây mỗi kind là một case riêng trong visitor switch của Game.render
// (và một dòng push riêng) — giờ gom thành một bảng tra. Thêm một hình mới chỉ
// cần thêm một dòng vào bảng này + một dòng vào bảng push ở Game.
import * as VP from './village_props';
import * as CS from './critter_sprites';
import { drawVillager } from './delta_render';
import { drawRowBoatSprite } from './boat_sprites';
import { footShadow } from './sprite_kit';

export interface PlazaFigureEnv {
  /** Đồng hồ chạy của game (giây) */
  t: number;
  /** Đêm hiện tại — trò chơi chỉ "đang chơi" khi ref.day === night */
  night: number;
  isNight: boolean;
  /** Lu nước mưa có gắn sao (kit SAO) + cá trong lu */
  hasSao: boolean;
  locInJar: number;
  roInJar: number;
}

export interface PlazaFigureRef {
  x: number;
  y: number;
  day?: number;
  fill?: number;
  brown?: boolean;
  face?: number;
  peck?: number;
  gold?: boolean;
}

export type PlazaFigureDraw = (ctx: CanvasRenderingContext2D, ref: PlazaFigureRef, env: PlazaFigureEnv) => void;

/** Hình chỉ cần (x, y, thời gian): người bán dạo, bà Tư, ông đồ... */
const plain = (fn: (ctx: CanvasRenderingContext2D, x: number, y: number, t: number) => void): PlazaFigureDraw =>
  (ctx, ref, env) => fn(ctx, ref.x, ref.y, env.t);

/** Trò chơi sân làng: vẽ khác nhau khi "đang chơi" (ref.day === đêm hiện tại) */
const dayGame = (fn: (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, active: boolean) => void): PlazaFigureDraw =>
  (ctx, ref, env) => fn(ctx, ref.x, ref.y, env.t, ref.day === env.night);

// Ba Ngoai v10 (npc-fix C2): ngoi ghe bap benh ben bep lua — sheet
// npc_grandma.png (3 cot: sit0, sit1, portrait), sit0/sit1 xen ke nhip cham.
// Load luoi nhu drawVillager (delta_render.ts); anh chua san thi khong ve.
let grandmaSheetImg: HTMLImageElement | undefined;
function grandmaSheetFrame(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!grandmaSheetImg) {
    grandmaSheetImg = new Image();
    grandmaSheetImg.src = '/assets/pixel/npc_grandma.png';
  }
  return grandmaSheetImg.complete && grandmaSheetImg.naturalWidth > 0 ? grandmaSheetImg : undefined;
}
function drawGrandmaSit(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const img = grandmaSheetFrame();
  if (!img) return;
  const col = Math.floor(t * 1.5) % 2;
  footShadow(ctx, x, y, 24);
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, col * 64, 0, 64, 64, x - 32, y - 64, 64, 64);
  ctx.imageSmoothingEnabled = prev;
}

export const PLAZA_FIGURE_DRAW: Record<number, PlazaFigureDraw> = {
  50: plain(VP.drawHealer),
  51: plain(VP.drawCakeSeller),
  52: plain(VP.drawCheVendor),
  53: plain(VP.drawKeoVendor),
  54: plain(VP.drawGranny),
  55: plain(VP.drawStarPriestess),
  56: (ctx, ref, env) => {
    if (env.isNight) CS.drawRoostingHen(ctx, ref.x, ref.y, !!ref.brown);
    else CS.drawHen(ctx, ref.x, ref.y, ref.face ?? 0, !!ref.brown, (ref.peck ?? 0) > 0 && Math.floor((ref.peck ?? 0) * 4) % 3 === 0, Math.floor((ref.x + ref.y) / 10) % 2);
  },
  57: (ctx, ref) => CS.drawEgg(ctx, ref.x, ref.y, !!ref.gold),
  58: (ctx, ref, env) => VP.drawRainJar(ctx, ref.x, ref.y, ref.fill ?? 0, env.hasSao, env.t, env.locInJar, env.roInJar),
  59: (ctx, ref, env) => drawRowBoatSprite(ctx, ref.x, ref.y, 1, true, Math.floor(env.t * 2) % 2),
  60: (ctx, ref, env) => CS.drawCat(ctx, ref.x, ref.y, ref.face ?? 1, false, Math.floor(env.t * 2) % 2, Math.round(Math.sin(env.t * 2))),
  61: plain(VP.drawCuckooCage),
  98: plain(VP.drawFiresideFolk),
  63: dayGame(VP.drawHammock),
  64: dayGame(VP.drawSwing),
  65: dayGame(VP.drawTugRope),
  66: dayGame(VP.drawJumpRope),
  67: dayGame(VP.drawSackRace),
  68: dayGame(VP.drawMarbles),
  69: dayGame(VP.drawCockRing),
  70: dayGame(VP.drawTuSacMat),
  71: dayGame(VP.drawOAnQuan),
  72: dayGame(VP.drawLoCo),
  73: dayGame(VP.drawSpinTop),
  74: dayGame(VP.drawBlindGoat),
  75: dayGame(VP.drawHideSeek),
  76: dayGame(VP.drawCuopCo),
  77: dayGame(VP.drawChoiU),
  78: dayGame(VP.drawNemCon),
  79: dayGame(VP.drawDaCau),
  80: dayGame(VP.drawCaKheo),
  81: dayGame(VP.drawRongRan),
  82: plain(VP.drawLotteryLady),
  83: plain(VP.drawBanhMi),
  84: plain(VP.drawHuTieu),
  85: plain(VP.drawChaoGa),
  86: plain(VP.drawCaPhe),
  87: plain(VP.drawKemOng),
  88: plain(VP.drawXoiLady),
  89: dayGame(VP.drawChuyen),
  90: dayGame(VP.drawMoCau),
  91: dayGame(VP.drawHorseChess),
  92: (ctx, ref) => VP.drawRiceCart(ctx, ref.x, ref.y),
  93: (ctx, ref, env) => drawVillager(ctx, ref.x, ref.y, 'COOK', env.t, true),
  94: (ctx, ref, env) => drawVillager(ctx, ref.x, ref.y, 'WASH', env.t, true),
  95: plain(VP.drawScholar),
  96: plain(drawGrandmaSit),
};
