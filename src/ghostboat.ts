// Thuyền ma: on some nights a ghost junk drifts down the river, green lanterns swinging, and lets
// drowned off onto the banks as it passes. Shoot it to pieces before it empties its hold.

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
    const f = this.dir;
    const a = this.sunk > 0 ? Math.max(0, 1 - this.sunk) : 0.88;
    ctx.save();
    ctx.globalAlpha *= a;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = this.hurt > 0 ? '#e8fff0' : c;
      ctx.fillRect(f > 0 ? X + rx : X - rx - w, Y + ry, w, h);
    };
    const bob = Math.round(Math.sin(time * 1.5) * 2);
    // hull: a junk with a raised stern, rotten planks, a dark waterline
    r('#0e1410', -70, -20 + bob, 140, 22);
    r('#2a3430', -66, -18 + bob, 132, 14);
    for (let k = 0; k < 7; k++) r('#1a2420', -62 + k * 20, -18 + bob, 2, 14);
    r('#3a4a42', -66, -18 + bob, 132, 2);
    r('#0e1410', -76, -34 + bob, 22, 16);
    r('#2a3430', -74, -32 + bob, 18, 12);
    r('#0e1410', 60, -26 + bob, 16, 8);
    // a painted eye on the prow (mắt ghe), faded
    r('#c8d0c0', 54, -14 + bob, 8, 6);
    r('#0e1410', 58, -12 + bob, 2, 2);
    // masts with ragged batten sails
    for (const [mx, h] of [[-20, 90], [24, 70]] as const) {
      r('#1a1410', mx, -20 - h + bob, 4, h);
      for (let k = 0; k < 6; k++) {
        const w = 34 - (k % 2) * 6;
        const tear = (k * 7 + mx) % 3 === 0 ? 8 : 0;
        r('#4a5a52', mx - w / 2 + 2, -16 - h + k * 12 + bob, w - tear, 10);
        r('#6a7a70', mx - w / 2 + 2, -16 - h + k * 12 + bob, w - tear, 2);
      }
    }
    // shapes of the drowned crowding the deck
    for (let k = 0; k < 5; k++) {
      const sway = Math.round(Math.sin(time * 2 + k) * 2);
      r('#1a2a22', -48 + k * 20 + sway, -34 + bob, 8, 16);
      r('#2a3a30', -46 + k * 20 + sway, -40 + bob, 6, 6);
      r('#a8f0b0', -44 + k * 20 + sway, -38 + bob, 2, 2);
    }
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
    }
  }
}
