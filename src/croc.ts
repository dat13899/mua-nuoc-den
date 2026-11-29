// Cá sấu: crocodiles of the delta. They bask asleep on the mud banks at low tide and lie in the
// shallows with only eyes and snout showing. Come too close and one lunges and snaps; wade near one
// and it drags at you. They are no friend of the drowned either: any wading by gets taken under.
// Shot dead (only while basking or lunging), one leaves a hide worth money and, once, its teeth.

export type CrocState = 'BASK' | 'LURK' | 'LUNGE' | 'DEAD';

import { drawCroc } from './critter_sprites';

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
    if (this.state === 'LURK') {
      // only the eyes and snout show, with a ripple ring on the water
      ctx.fillStyle = 'rgba(200, 230, 240, 0.5)';
      const rr = 10 + ((time * 8) % 10);
      ctx.fillRect(X - rr - 20, Y, 2 * rr + 40, 2);
      drawCroc(ctx, X, Y, this.face, 'LURK', 0, 0, this.hurt > 0);
      if (this.churn > 0) {
        ctx.fillStyle = 'rgba(230, 240, 245, 0.8)';
        for (let i = 0; i < 10; i++) ctx.fillRect(Math.round((X - 30 + Math.random() * 60) / 2) * 2, Math.round((Y - 8 + Math.random() * 10) / 2) * 2, 4, 2);
      }
      return;
    }
    if (this.state !== 'DEAD') {
      ctx.fillStyle = 'rgba(10, 8, 6, 0.35)';
      ctx.fillRect(X - 50, Y - 4, 100, 8);
    }
    const open = this.state === 'LUNGE' ? 1 : Math.floor(time * 0.3) % 6 === 0 ? 1 : 0;
    const tail = Math.round(Math.sin(time * (this.state === 'LUNGE' ? 10 : 1.2)) * 3) > 0 ? 1 : 0;
    drawCroc(ctx, X, Y, this.face, this.state, open, tail, this.hurt > 0);
  }
}
