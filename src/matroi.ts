// Ma trơi: the will-o'-the-wisp of Southern Vietnamese marsh lore, a pale blue-green flame that
// rises over graves and paddies at night. Walk near it and it drifts off, waiting for you to follow.
// Where it finally settles, it either marks something buried (old money, a charm, a gun part)
// or it was leading you into the drowned all along.

import { bake, blit, haloSprite } from './sprite_kit';

export type MaTroiState = 'IDLE' | 'LEAD' | 'SETTLE' | 'GONE';

export class MaTroi {
  x: number;
  y: number;
  state: MaTroiState = 'IDLE';
  t = 0;
  /** Đêm không trăng: đốm này dẫn đường tới chỗ an toàn, không phải bẫy */
  guide = false;
  /** True when this one was luring you to an ambush (cleared on a star-blessed night, vong 13) */
  trap = Math.random() < 0.4;
  constructor(
    x: number,
    y: number,
    private tx: number,
    private ty: number
  ) {
    this.x = x;
    this.y = y;
  }

  /** Returns true on the frame it reaches its spot and settles */
  update(dt: number, px: number, py: number): boolean {
    this.t += dt;
    const pd = Math.hypot(px - this.x, py - this.y);
    if (this.state === 'IDLE') {
      // bob in place until someone comes close
      if (pd < 170) this.state = 'LEAD';
      return false;
    }
    if (this.state === 'LEAD') {
      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) {
        this.state = 'SETTLE';
        this.t = 0;
        return false;
      }
      // keeps ahead of you; waits (flickering) if you fall behind
      const sp = pd > 260 ? 0 : pd < 120 ? 70 : 42;
      const wob = Math.sin(this.t * 1.7) * 30;
      this.x += (dx / d) * sp * dt + (-dy / d) * wob * dt;
      this.y += (dy / d) * sp * dt + (dx / d) * wob * dt;
      return false;
    }
    if (this.state === 'SETTLE' && this.t > 1.2 && pd < 60) {
      this.state = 'GONE';
      return true;
    }
    return false;
  }

  /** Drawn after the lighting pass so it glows in the dark */
  renderGlow(ctx: CanvasRenderingContext2D, clock: number) {
    if (this.state === 'GONE') return;
    const fl = 0.75 + 0.25 * Math.sin(clock * 13 + this.x) * Math.sin(clock * 7.3);
    const h = this.state === 'SETTLE' ? 10 + Math.sin(clock * 4) * 2 : 30 + Math.sin(clock * 2.1 + this.y) * 8;
    const cx = Math.round(this.x / 2) * 2;
    const cy = Math.round((this.y - h) / 2) * 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Audit 6.3: halo bake san, do nhap nhay fl dat bang globalAlpha
    ctx.globalAlpha = fl;
    ctx.drawImage(haloSprite('matroi', 92, [[0, 'rgba(120,230,210,0.45)'], [1, 'rgba(40,120,140,0)']]), cx - 46, cy - 46, 92, 92);
    ctx.globalAlpha = 1;
    ctx.restore();
    // the flame: a pixel teardrop licking upward, baked as a sprite
    const tip = Math.round(Math.sin(clock * 9) * 1) * 2;
    // Old flame was 8x10 world = 4x5 virtual px; the 6x8 bake was 12x14 world.
    const fb = bake(`matroi|flame|${tip > 0 ? 1 : 0}`, 8, 10, 4, 8, (p) => {
      p.zoom(2);
      p.ball(2, 3, 1.6, 1.4, '#5fd8c0');
      p.rect(1, 1, 1, 2, '#5fd8c0');
      p.rect(2 + (tip > 0 ? 1 : 0), 0, 1, 2, '#5fd8c0');
      p.px(2, 2, '#8fe8d8'); // ngon lua sang trong
      p.px(1, 4, '#2a8a78'); // duoi lua mo phia duoi
      p.fx(1, 3, 1, 1, '#e0fff4');
      p.fx(2, 3, 1, 1, '#ffffff'); // loi trang nong nhat
      p.px(2.5, 1.5, '#a8f0e0'); // tia lua trong
      p.fx(1.5, 2.5, 0.5, 0.5, '#ffffff'); // tia sang loi
      p.px(3.5, 0.5, '#5fd8c0'); // ngon lua tach ra
    });
    blit(ctx, fb, cx, cy + 4, false, 1);
    // marks the ground once it has settled
    if (this.state === 'SETTLE') {
      ctx.globalAlpha = 0.5 * fl;
      ctx.fillStyle = '#5fd8c0';
      ctx.fillRect(cx - 10, Math.round(this.y / 2) * 2, 20, 2);
      ctx.globalAlpha = 1;
    }
  }
}
