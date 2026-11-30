// Thuyền ma: on some nights a ghost junk drifts down the river, green lanterns swinging, and lets
// drowned off onto the banks as it passes. Shoot it to pieces before it empties its hold.

import { drawGhostBoatSprite } from './boat_sprites';

export class GhostBoat {
  x: number;
  y: number;
  hp = 600;
  maxHp = 600;
  dir = 1;
  dropT = 3;
  hurt = 0;
  sunk = 0;
  t = 0;

  constructor(x: number, y: number, dir: number) {
    this.x = x;
    this.y = y;
    this.dir = dir;
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2 + (this.sunk > 0 ? Math.round(this.sunk * 40) : 0);
    const a = this.sunk > 0 ? Math.max(0, 1 - this.sunk) : 0.88;
    const bob = Math.round(Math.sin(time * 1.5));
    const sway = Math.round(Math.sin(time * 2) * 2) > 0 ? 1 : 0;
    ctx.save();
    ctx.globalAlpha *= a;
    drawGhostBoatSprite(ctx, X, Y, this.dir, this.hurt > 0, bob, sway);
    ctx.restore();
  }

  /** Phan chieu ghe ma lat doc tren mat nuoc: chi than ghe, khong den long xanh (den ve o lop sang rieng). */
  renderReflection(ctx: CanvasRenderingContext2D, time: number) {
    if (this.sunk > 0.6) return;
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2 + (this.sunk > 0 ? Math.round(this.sunk * 40) : 0);
    const bob = Math.round(Math.sin(time * 1.5));
    const sway = Math.round(Math.sin(time * 2) * 2) > 0 ? 1 : 0;
    ctx.save();
    ctx.translate(0, Y * 2 + 4);
    ctx.scale(1, -1);
    drawGhostBoatSprite(ctx, X, Y, this.dir, this.hurt > 0, bob, sway);
    ctx.restore();
  }

  /** green lanterns and eye-glints, drawn over the lighting pass */
  renderGlow(ctx: CanvasRenderingContext2D, time: number) {
    if (this.sunk > 0.6) return;
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2 + Math.round(Math.sin(time * 1.5) * 2);
    for (const lx of [-64, 0, 50]) {
      const sw = Math.round(Math.sin(time * 2 + lx) * 3);
      const x = X + this.dir * lx + sw;
      const y = Y - 44;
      ctx.fillStyle = 'rgba(120, 255, 150, 0.18)';
      ctx.fillRect(x - 14, y - 14, 28, 28);
      ctx.fillStyle = '#7aff9a';
      ctx.fillRect(x - 4, y - 6, 8, 10);
      ctx.fillStyle = '#e8ffe8';
      ctx.fillRect(x - 2, y - 4, 4, 4);
      ctx.fillStyle = '#1a2a22'; // day treo den long (chi tiet 1 world)
      ctx.fillRect(x, y - 14, 1, 8);
      ctx.fillStyle = '#0e1410';
      ctx.fillRect(x - 4, y - 6, 8, 1); // vien tren den
      ctx.fillRect(x - 4, y + 3, 8, 1); // vien duoi den
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 3, 1, 1); // anh sang trong loi den
    }
  }
}
