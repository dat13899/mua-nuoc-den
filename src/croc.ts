// Cá sấu: crocodiles of the delta. They bask asleep on the mud banks at low tide and lie in the
// shallows with only eyes and snout showing. Come too close and one lunges and snaps; wade near one
// and it drags at you. They are no friend of the drowned either: any wading by gets taken under.
// Shot dead (only while basking or lunging), one leaves a hide worth money and, once, its teeth.

export type CrocState = 'BASK' | 'LURK' | 'LUNGE' | 'DEAD';

export class Croc {
  x: number;
  y: number;
  hp = 240;
  state: CrocState = 'LURK';
  t = 0;
  face = 1;
  cd = 0;
  lx = 0;
  ly = 0;
  hurt = 0;
  /** seconds a drowned it took under keeps churning the water */
  churn = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    const X = Math.round(this.x / 2) * 2;
    const Y = Math.round(this.y / 2) * 2;
    const f = this.face;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : c;
      ctx.fillRect(f > 0 ? X + rx : X - rx - w, Y + ry, w, h);
    };
    if (this.state === 'DEAD') {
      r('#3a3a2a', -40, -8, 80, 8);
      r('#c8c0a0', -30, -10, 50, 4);
      return;
    }
    if (this.state === 'LURK') {
      // only the knobs of the eyes, the snout and a ripple
      ctx.fillStyle = 'rgba(200, 230, 240, 0.5)';
      const rr = 10 + ((time * 8) % 10);
      ctx.fillRect(X - rr - 20, Y, 2 * rr + 40, 2);
      r('#3a4a2a', -6, -6, 8, 6);
      r('#3a4a2a', 6, -6, 8, 6);
      r('#e8c030', -4, -6, 2, 2);
      r('#e8c030', 8, -6, 2, 2);
      r('#3a4a2a', 26, -4, 14, 4);
      r('#1a1a10', 36, -4, 2, 2);
      if (this.churn > 0) {
        ctx.fillStyle = 'rgba(230, 240, 245, 0.8)';
        for (let i = 0; i < 10; i++) ctx.fillRect(Math.round((X - 30 + Math.random() * 60) / 2) * 2, Math.round((Y - 8 + Math.random() * 10) / 2) * 2, 4, 2);
      }
      return;
    }
    const open = this.state === 'LUNGE' ? 8 : Math.floor(time * 0.3) % 6 === 0 ? 4 : 0;
    const tail = Math.round(Math.sin(time * (this.state === 'LUNGE' ? 10 : 1.2)) * 3);
    ctx.fillStyle = 'rgba(10, 8, 6, 0.35)';
    ctx.fillRect(X - 50, Y - 4, 100, 8);
    // tail tapering with ridges
    for (let k = 0; k < 8; k++) {
      const w = 12 - k;
      r('#2e3a22', -30 - k * 6, -10 + (k > 3 ? tail : 0), 8, w);
      r('#4a5a32', -30 - k * 6, -10 + (k > 3 ? tail : 0), 8, 2);
      if (k % 2 === 0) r('#1e2818', -28 - k * 6, -12 + (k > 3 ? tail : 0), 4, 2);
    }
    // body: armoured back with rows of scutes, pale belly, splayed legs
    r('#14180c', -32, -18, 56, 18);
    r('#3a4a2a', -30, -16, 52, 14);
    for (let k = 0; k < 6; k++) {
      r('#26301a', -28 + k * 9, -16, 6, 4);
      r('#5a6a3a', -28 + k * 9, -16, 2, 2);
    }
    r('#c8c090', -26, -4, 46, 4);
    for (const lx of [-24, 12]) {
      r('#2e3a22', lx - 4, -6, 10, 6);
      r('#2e3a22', lx + 4, -6, 10, 6);
      r('#d8d0a0', lx - 4, -2, 2, 2);
    }
    // head: long snout, teeth along the jaw line, a yellow eye
    r('#14180c', 22, -16, 40, 14);
    r('#3a4a2a', 24, -14, 36, 8 - open / 2);
    r('#4a5a32', 24, -14, 36, 2);
    if (open) {
      r('#7a2a2a', 28, -8, 32, open);
      for (let k = 0; k < 6; k++) r('#f0ead8', 30 + k * 5, -8, 2, 3);
    }
    r('#3a4a2a', 24, -6 + open, 36, 6);
    for (let k = 0; k < 6; k++) r('#f0ead8', 30 + k * 5, -6 + open - 2, 2, 2);
    r('#26301a', 26, -18, 8, 4);
    r(this.state === 'BASK' && Math.floor(time * 0.5) % 4 !== 0 ? '#2a3020' : '#e8c030', 28, -18, 4, 2);
    r('#1a1a10', 58, -14, 2, 2);
  }
}
