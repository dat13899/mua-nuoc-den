// Crisp text layer drawn at full screen resolution on top of the post-processed scene, so labels are
// never blurred by the 270p upscale or the compositor's chromatic aberration, keep their Vietnamese
// diacritics (VT323) and scale with the window. Positions come from Camera.worldToScreen (CSS px).

const FONT = 'VT323, monospace';

export class TextOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private dpr = 1;
  /** Chieu rong man hinh (CSS px), de prompt/chu tu co khi man hep */
  private cssW = 0;
  /** CSS pixels per virtual pixel (viewport height / 270) */
  unit = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  begin(cssW: number, cssH: number, virtualH: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = cssW;
    const w = Math.round(cssW * this.dpr);
    const h = Math.round(cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.unit = cssH / virtualH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  /** Free drawing in CSS pixels on the overlay (unit = CSS px per virtual px) */
  draw(fn: (ctx: CanvasRenderingContext2D, unit: number) => void) {
    if (!this.ctx) return;
    this.ctx.save();
    fn(this.ctx, this.unit);
    this.ctx.restore();
  }

  /** Text with a solid dark outline; size is in virtual pixels and scales with the screen.
   *  Chu dai qua 90% rong man hinh thi co tung nac 2px, neu van tran thi tach 2 dong. */
  /** Layout that text() will draw: shrink font + optional 2-line split.
   *  Returns the drawn lines, the font size (CSS px) and the widest line
   *  (CSS px), so a background plaque can be sized to the real text. */
  layoutText(str: string, size: number, maxWOverride?: number): { lines: string[]; px: number; width: number } {
    const ctx = this.ctx;
    if (!ctx) return { lines: [str], px: Math.max(15, Math.round(size * this.unit)), width: 0 };
    const maxW = maxWOverride ?? (this.cssW > 0 ? Math.round(this.cssW * 0.9) : Infinity);
    const MIN_PX = 12;
    let px = Math.max(15, Math.round(size * this.unit));
    ctx.save();
    ctx.font = `${px}px ${FONT}`;
    let tw = ctx.measureText(str).width;
    while (tw > maxW && px > MIN_PX) {
      px -= 2;
      ctx.font = `${px}px ${FONT}`;
      tw = ctx.measureText(str).width;
    }
    let lines = [str];
    if (tw > maxW) {
      const two = this.splitTwo(str);
      if (two) {
        lines = two;
        while (px > MIN_PX) {
          ctx.font = `${px}px ${FONT}`;
          if (Math.max(ctx.measureText(two[0]).width, ctx.measureText(two[1]).width) <= maxW) break;
          px -= 2;
        }
      }
    }
    ctx.font = `${px}px ${FONT}`;
    let width = 0;
    for (const ln of lines) width = Math.max(width, ctx.measureText(ln).width);
    ctx.restore();
    return { lines, px, width };
  }

  text(str: string, x: number, y: number, color: string, size: number, alpha = 1, align: CanvasTextAlign = 'center', maxW?: number) {
    const ctx = this.ctx;
    if (!ctx || alpha <= 0) return;
    const { lines, px } = this.layoutText(str, size, maxW);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `${px}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, Math.round(px * 0.22));
    ctx.strokeStyle = 'rgba(10, 6, 2, 0.92)';
    ctx.fillStyle = color;
    const step = Math.round(px * 1.1);
    for (let i = 0; i < lines.length; i++) {
      const ly = Math.round(y + (i - (lines.length - 1) / 2) * step);
      ctx.strokeText(lines[i], Math.round(x), ly);
      ctx.fillText(lines[i], Math.round(x), ly);
    }
    ctx.restore();
  }

  /** Tach chuoi thanh 2 dong o khoang trang gan giua nhat; null neu khong co khoang trang */
  private splitTwo(str: string): [string, string] | null {
    const mid = str.length / 2;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === ' ') {
        const d = Math.abs(i - mid);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best < 0) return null;
    return [str.slice(0, best), str.slice(best + 1)];
  }

  /** Wooden plaque with a key cap, e.g. "[E] Thắp đèn $60", centred above (x, y).
   *  Nhan dai qua 90% rong man hinh thi co chu tung nac 2px (toi da xuong 14px),
   *  neu van tran thi tach 2 dong o khoang trang gan giua, tam bang van can giua. */
  prompt(label: string, key: string, x: number, y: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    // Audit 4.2: prompt o dai tren (noi minimap nam) thi chua le phai ~360px;
    // tam bang van co chu tung nac 2px / tach 2 dong nhu cu, nhung khong bao gio
    // chay ra khoi mep phai nua — truoc day chi can giua theo x cua vat nen
    // nua phai tam bang dut ngang, mat mo ta/gia.
    const inMinimapBand = y < 150;
    const rightEdge = inMinimapBand ? Math.max(200, this.cssW - 360) : this.cssW - 8;
    // Fix text: prompt E nho lai 9u -> 7u va hep lai 90% -> 62% man hinh —
    // truoc day prompt to (~27px o 800p) nam giua man hinh, che ca gameplay.
    const maxW = Math.max(120, Math.min(Math.round(this.cssW * 0.62), rightEdge - 8));
    const MIN_PX = 14;
    let px = Math.max(15, Math.round(7 * this.unit));
    // Be rong tam bang theo co chu va dong chu dai nhat (gom phim E + dem)
    const plaqueW = (size: number, lines: string[]): number => {
      ctx.font = `${size}px ${FONT}`;
      let tw = 0;
      for (const ln of lines) tw = Math.max(tw, Math.ceil(ctx.measureText(ln).width));
      const cap = Math.round(size * 1.05);
      const padX = Math.round(size * 0.45);
      return padX + cap + padX + tw + padX;
    };
    let lines = [label];
    while (px > MIN_PX && plaqueW(px, lines) > maxW) px -= 2;
    if (plaqueW(px, lines) > maxW) {
      const two = this.splitTwo(label);
      if (two) {
        lines = two;
        while (px > MIN_PX && plaqueW(px, lines) > maxW) px -= 2;
      }
    }
    const b = Math.max(2, Math.round(px / 9)); // border thickness, chunky like the pixel art
    ctx.save();
    ctx.font = `${px}px ${FONT}`;
    const cap = Math.round(px * 1.05);
    const padX = Math.round(px * 0.45);
    const w = plaqueW(px, lines);
    const lineStep = Math.round(px * 1.15);
    const h = lines.length > 1 ? Math.round(px * 1.5) + lineStep : Math.round(px * 1.5);
    const left = Math.max(8, Math.min(Math.round(x - w / 2), rightEdge - w));
    // Audit2 2.6: clamp mep tren — truoc day top = y - h co the am khi vat
    // sat mep tren man hinh, tam bang bi cat dinh (2.3 da lat prompt xuong
    // duoi nguoi choi khi neo o nua tren; day la luoi an toan cho moi duong).
    const top = Math.max(8, Math.round(y - h));
    ctx.fillStyle = 'rgba(8, 5, 2, 0.5)';
    ctx.fillRect(left + b * 2, top + b * 2, w, h);
    ctx.fillStyle = '#2a1c0e';
    ctx.fillRect(left, top, w, h);
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(left + b, top + b, w - b * 2, h - b * 2);
    ctx.fillStyle = '#6e4e30';
    ctx.fillRect(left + b, top + b, w - b * 2, b);
    // Key cap
    const cx = left + padX;
    const cy = top + Math.round((h - cap) / 2);
    ctx.fillStyle = '#f2e6c8';
    ctx.fillRect(cx, cy, cap, cap);
    ctx.fillStyle = '#b8a882';
    ctx.fillRect(cx, cy + cap - b, cap, b);
    ctx.fillStyle = '#2a1c0e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, cx + cap / 2, cy + cap / 2);
    // Label: 1-2 dong, dong 2 nam duoi dong 1, can giua doc quanh giua tam bang
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff3d0';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], cx + cap + padX, top + h / 2 + (i - (lines.length - 1) / 2) * lineStep + 1);
    }
    ctx.restore();
  }
}
