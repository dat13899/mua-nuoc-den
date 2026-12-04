import { SCENE_MUL } from './camera';
/**
 * Kingdom Two Crowns-style Scanline Wave Water Reflection System.
 * Renders upright world objects vertically flipped into an offscreen pixel buffer,
 * then blits 1px horizontal scanline strips displaced by a traveling sine ripple
 * clipped strictly to visible water surfaces.
 */
import { windSwayQ, windAmp, WIND_FREQ_RIPPLE } from './wind'; // P8: 1 nguon gio chung

/**
 * P8: bien do rung song tang dan theo hang (bai ao) — 3 hang dau dung yen
 * (bong sat bo), toi hang 30 rung 1 px, xa hon 2 px; thay vi bien do deu
 * 1.6 nhu cu. Don vi: virtual px.
 */
export function rippleAmp(sy: number): number {
  return sy < 3 ? 0 : sy < 30 ? 1 : 2;
}

export class WaterReflectionRenderer {
  private buffer: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;

  constructor(width: number = 480, height: number = 270) {
    this.buffer = document.createElement('canvas');
    this.buffer.width = width;
    this.buffer.height = height;
    const ctx = this.buffer.getContext('2d');
    if (!ctx) throw new Error('Could not create water reflection context');
    ctx.imageSmoothingEnabled = false;
    this.bctx = ctx;
  }

  resize(width: number, height: number) {
    const w = Math.max(120, Math.floor(width));
    const h = Math.max(90, Math.floor(height));
    if (this.buffer.width === w && this.buffer.height === h) return;
    this.buffer.width = w;
    this.buffer.height = h;
    this.bctx.imageSmoothingEnabled = false;
  }

  beginCapture(applyCameraTransform: (ctx: CanvasRenderingContext2D) => void): CanvasRenderingContext2D {
    const ctx = this.bctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.buffer.width, this.buffer.height);
    ctx.imageSmoothingEnabled = false;
    applyCameraTransform(ctx);
    return ctx;
  }

  /**
   * Restores reflection buffer transform and blits 1px horizontal sine-wave scanlines
   * onto the main pixel scene inside the currently clipped water region.
   * soft (Vua/Cao): them luot mo lech song gap doi, bong rung nhe theo song thay vi
   * dung yen.
   *
   * P8: pha rung doc theo pha gio chung (windSway, tan so RIPPLE 4.8) +
   * bien do tang dan theo hang (rippleAmp) — bong cay lay dung khung sway
   * dang ve (P2) nen van dung nhip voi cay; rung song chi la bien dang them
   * tren bong do. time giu nguyen runClock o caller (game.ts).
   * (Hoan thanh P2 hook cho P8: noi pha rung voi pha gio.)
   *
   * R-E#1: step toi thieu 2 o moi muc (cu Vua/Cao step=1 o virtH<=324 ->
   * 405 goi/khung o zoom mac dinh, gap 4x nguong E#7; scanline 2px o zoom
   * gan kho thay). waterYRange (hang man hinh co nuoc that, tinh tu
   * ChemistryGrid.waterRowRange) thu hep vong lap thay vi 0..virtH — clip
   * da cat theo o nuoc nen cac hang ngoai pham vi nay ve thua.
   */
  compositeRippledScanlines(
    targetCtx: CanvasRenderingContext2D,
    minScreenY: number,
    maxScreenY: number,
    time: number,
    soft: boolean = false,
    waterYRange?: { min: number; max: number } | null
  ) {
    this.bctx.restore();
    const w = this.buffer.width;
    let yStart = Math.max(0, Math.floor(minScreenY));
    let yEnd = Math.min(this.buffer.height, Math.ceil(maxScreenY));
    if (waterYRange) {
      yStart = Math.max(yStart, Math.floor(waterYRange.min));
      yEnd = Math.min(yEnd, Math.ceil(waterYRange.max));
    }
    if (yEnd <= yStart) return;

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.globalAlpha = 0.52;
    // H8 5.1: step theo zoom hien tai (maxScreenY = virtH) — nhanh cu chi theo
    // buffer.height khong doi khi zoom (buffer chi resize khi cua so doi) nen
    // gan nhu khong bao gio chay. Zoom 405: gop 4 hang (khoa audit 6.14:
    // ~102 goi thay vi ~203 o buffer 405, ~68 thay vi ~270 o buffer 270).
    // R-E#1: virtH<=324 cung gop 2 hang (cu step=1, 270 luot chinh + 135
    // luot soft = 405 goi/khung o zoom mac dinh) — con ~135 chinh + ~68
    // soft = ~203. Khong bo han pass vi bong nha san/thuyen tren nuoc van
    // thay duoc.
    // P15 phase 1: Scene 2x (SCENE_MUL=2) nhan doi so hang (405->810) nen
    // step cung phai nhan doi (4->8, 2->4) de giu nguyen so goi ve va do
    // rong tuong doi cua dai scanline nhu truoc 2x (xem river_backdrop.ts
    // ds 8/4 — cung kieu di cu). Chi nhan nguong ma khong nhan step thi
    // zoom 405 ve ~203 goi thay vi ~102 (khoa audit 6.14).
    const step = maxScreenY >= 405 * SCENE_MUL ? 8 : this.buffer.height > 324 * SCENE_MUL ? 8 : 4;
    for (let sy = yStart; sy < yEnd; sy += step) {
      const wave = windSwayQ(time, sy * 0.48, rippleAmp(sy) * windAmp(1), WIND_FREQ_RIPPLE); // P8: rung doc pha gio, bien do tang theo hang
      targetCtx.drawImage(this.buffer, 0, sy, w, step, wave, sy, w, step);
    }
    if (soft) {
      // Luot mo: cung anh phan chieu, lech song gap doi + mo hon, alpha thap
      targetCtx.globalAlpha = 0.16;
      for (let sy = yStart; sy < yEnd; sy += step * 2) {
        const wave = windSwayQ(time, sy * 0.48 + 1.3, rippleAmp(sy) * 2 * windAmp(1), WIND_FREQ_RIPPLE); // P8: luot mo lech song gap doi
        targetCtx.drawImage(this.buffer, 0, sy, w, step * 2, wave, sy, w, step * 2);
      }
    }
    targetCtx.restore();
  }
}
