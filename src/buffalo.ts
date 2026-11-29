// Con trâu: the village water buffalo. By day it grazes near the village with a child on its back
// playing a bamboo flute; E climbs on and rides it (faster, steady through mud and shallows, and it
// bowls over any drowned in its path). At night it is tied by the square and gores drowned that come
// close. It cannot be killed: the drowned leave it be.

import { drawBuffaloSprite } from './critter_sprites';

export class Buffalo {
  x = 0;
  y = 0;
  homeX = 0;
  homeY = 0;
  tx = 0;
  ty = 0;
  face = 1;
  walkT = 0;
  moving = false;
  riding = false;
  waitT = 0;
  buttCd = 0;
  /** brief head-down lunge when it gores */
  goreT = 0;
  /** Vong 6 — nghe con: ve nho hon trau me theo ti le nay */
  scale = 1;
  /** Vong 6 — nghe con thi khong co dua nho thoi sao tren lung */
  isCalf = false;

  place(x: number, y: number) {
    this.x = this.homeX = this.tx = x;
    this.y = this.homeY = this.ty = y;
    this.riding = false;
  }

  /** When not ridden: graze around home by day, stand tied at home by night */
  update(dt: number, night: boolean, walkable: (x: number, y: number) => boolean) {
    this.buttCd = Math.max(0, this.buttCd - dt);
    this.goreT = Math.max(0, this.goreT - dt);
    if (this.riding) return;
    this.moving = false;
    if (night) {
      this.tx = this.homeX;
      this.ty = this.homeY;
    } else {
      this.waitT -= dt;
      if (this.waitT <= 0) {
        this.waitT = 5 + Math.random() * 8;
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const x = this.homeX + Math.cos(a) * (60 + Math.random() * 220);
          const y = this.homeY + Math.sin(a) * (40 + Math.random() * 140);
          if (walkable(x, y)) {
            this.tx = x;
            this.ty = y;
            break;
          }
        }
      }
    }
    const dx = this.tx - this.x;
    const dy = this.ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      const sp = Math.min(d, 34 * dt);
      this.x += (dx / d) * sp;
      this.y += (dy / d) * sp;
      this.walkT += dt * 3;
      this.moving = true;
      if (Math.abs(dx) > 2) this.face = dx > 0 ? 1 : -1;
    }
  }

  /** Big grey buffalo with swept-back horns; a child with a flute on its back by day (not ridden) */
  render(ctx: CanvasRenderingContext2D, time: number, kid: boolean, wade: number) {
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2 + (this.riding ? 10 : 0);
    if (this.scale !== 1) {
      ctx.save();
      ctx.translate(X, Y);
      ctx.scale(this.scale, this.scale);
      ctx.translate(-X, -Y);
    }
    const step = this.moving ? Math.floor(this.walkT) % 4 : 0;
    const head = this.goreT > 0 ? 6 : !this.moving && !this.riding ? Math.round(Math.sin(time * 0.8) * 2) + 4 : 0;
    const headQ = Math.round(head / 2);
    const twQ = Math.round(Math.sin(time * 2.5) / 2);
    const peck = kid && Math.floor(time * 0.9) % 5 === 0;
    if (wade <= 0) {
      ctx.fillStyle = 'rgba(10, 8, 6, 0.4)';
      ctx.fillRect(X - 36, Y - 4, 72, 8);
    }
    drawBuffaloSprite(ctx, X, Y, this.face, step, headQ, twQ, kid, peck);
    if (kid && Math.floor(time * 1.2) % 3 === 0) {
      // notes drifting up from the flute, live
      const ny = -76 - ((time * 20) % 16);
      ctx.fillStyle = '#f0e8d0';
      ctx.fillRect(this.face > 0 ? X + 16 : X - 18, Y + ny, 2, 4);
      ctx.fillRect(this.face > 0 ? X + 18 : X - 20, Y + ny, 2, 2);
    }
    if (this.scale !== 1) ctx.restore();
  }

  /** Phan chieu trau lat doc tren mat nuoc: chi than trau, khong bong, khong not nhac sao. */
  renderReflection(ctx: CanvasRenderingContext2D, time: number, kid: boolean) {
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2 + (this.riding ? 10 : 0);
    const step = this.moving ? Math.floor(this.walkT) % 4 : 0;
    const head = this.goreT > 0 ? 6 : !this.moving && !this.riding ? Math.round(Math.sin(time * 0.8) * 2) + 4 : 0;
    const headQ = Math.round(head / 2);
    const twQ = Math.round(Math.sin(time * 2.5) / 2);
    const peck = kid && Math.floor(time * 0.9) % 5 === 0;
    ctx.save();
    ctx.translate(0, Y * 2 + 4);
    ctx.scale(1, -1);
    if (this.scale !== 1) {
      ctx.translate(X, Y);
      ctx.scale(this.scale, this.scale);
      ctx.translate(-X, -Y);
    }
    drawBuffaloSprite(ctx, X, Y, this.face, step, headQ, twQ, kid, peck);
    ctx.restore();
  }
}
