// Con trâu: the village water buffalo. By day it grazes near the village with a child on its back
// playing a bamboo flute; E climbs on and rides it (faster, steady through mud and shallows, and it
// bowls over any drowned in its path). At night it is tied by the square and gores drowned that come
// close. It cannot be killed: the drowned leave it be.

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
    const f = this.face;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(f > 0 ? X + rx : X - rx - w, Y + ry, w, h);
    };
    const step = this.moving ? Math.floor(this.walkT) % 4 : 0;
    const leg = step === 1 ? 2 : step === 3 ? -2 : 0;
    const head = this.goreT > 0 ? 6 : !this.moving && !this.riding ? Math.round(Math.sin(time * 0.8) * 2) + 4 : 0;
    if (wade <= 0) {
      ctx.fillStyle = 'rgba(10, 8, 6, 0.4)';
      ctx.fillRect(X - 44, Y - 4, 88, 8);
    }
    const O = '#14100e';
    const B = '#4a4a50';
    const L = '#6a6a72';
    const D = '#34343a';
    // legs
    for (const [lx, d] of [[-30, leg], [-18, -leg], [16, leg], [28, -leg]] as const) {
      r(O, lx - 1, -24, 10, 24 + d);
      r(D, lx, -22, 8, 20 + d);
      r('#1a1a1a', lx, -2 + d, 8, 2);
    }
    // barrel body with a mud-caked belly and a hint of ribs
    r(O, -40, -56, 80, 36);
    r(B, -38, -54, 76, 32);
    r(L, -36, -54, 60, 8);
    r('#5a4a3a', -36, -28, 72, 6);
    for (let k = 0; k < 4; k++) r(D, -12 + k * 8, -46, 2, 12);
    // tail with a tuft
    const tw = Math.round(Math.sin(time * 2.5) * 2);
    r(D, -44, -52, 4, 20 + tw);
    r('#1a1a1a', -46, -34 + tw, 6, 6);
    // head lowered when grazing or goring, big swept horns, ears, a nose ring rope
    const hy = -60 + head;
    r(O, 32, hy, 22, 24);
    r(B, 34, hy + 2, 18, 20);
    r(L, 34, hy + 2, 18, 4);
    r('#8a8a90', 46, hy + 16, 8, 6);
    r('#1a1a1a', 50, hy + 18, 2, 2);
    r('#1a1008', 42, hy + 8, 2, 2);
    r(D, 28, hy + 6, 6, 4);
    // horns: crescent sweeping back and up
    const horn = '#d8ccb0';
    const hornD = '#a89878';
    r(horn, 26, hy - 2, 30, 4);
    r(horn, 20, hy - 6, 8, 4);
    r(horn, 16, hy - 12, 6, 6);
    r(hornD, 26, hy, 30, 2);
    r(hornD, 14, hy - 14, 4, 4);
    r('#c8a050', 52, hy + 20, 2, 8);
    if (kid) {
      // a white egret perched on the rump, now and then pecking at a fly
      const peck = Math.floor(time * 0.9) % 5 === 0 ? 2 : 0;
      r('#e8e8e0', -32, -66, 10, 8);
      r('#ffffff', -30, -66, 6, 4);
      r('#e8e8e0', -24, -74 + peck, 4, 8);
      r('#ffffff', -24, -78 + peck, 6, 4);
      r('#e8c030', -18, -76 + peck, 6, 2);
      r('#2a2a2a', -30, -58, 2, 4);
      r('#2a2a2a', -26, -58, 2, 4);
      // a child sitting astride, playing a sáo trúc; notes drift up now and then
      r(O, -6, -74, 14, 20);
      r('#e8e0d0', -4, -72, 10, 16);
      r('#2a2420', -8, -58, 6, 6);
      r('#2a2420', 8, -58, 6, 6);
      r(O, -4, -86, 12, 12);
      r('#d8a878', -2, -84, 8, 10);
      r('#1a1210', -2, -86, 8, 4);
      r('#8a6a34', 6, -78, 14, 2);
      if (Math.floor(time * 1.2) % 3 === 0) {
        const ny = -96 - ((time * 20) % 16);
        r('#f0e8d0', 16, ny, 2, 4);
        r('#f0e8d0', 18, ny, 2, 2);
      }
    }
  }
}
