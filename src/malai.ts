// Ma lai: the floating head of Southeast Asian folklore (krasue, penanggalan), a woman's face with her
// heart and entrails trailing beneath, lit by a marsh-gas glow. It flies over everything, water
// included, circles its prey and swoops to bite. Light keeps it off; its dangling guts snag on
// thorny fences and spike pits, which is how villages kept it out.

export type MaLaiState = 'CIRCLE' | 'DIVE' | 'RETREAT' | 'SNAGGED' | 'DEAD';

export class MaLai {
  x: number;
  y: number;
  hp = 50;
  state: MaLaiState = 'CIRCLE';
  t = 0;
  hurtFlash = 0;
  private ang: number;
  private diveIn = 3 + Math.random() * 2;
  private snagCd = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.ang = Math.random() * Math.PI * 2;
  }

  /** Height the head floats at (world units above its ground shadow) */
  get height(): number {
    return this.state === 'DIVE' ? 22 : this.state === 'SNAGGED' ? 16 : 44 + Math.sin(this.t * 2.3) * 6;
  }

  /** Returns true on the frame it bites */
  update(dt: number, px: number, py: number, lit: boolean, snagAt: (x: number, y: number) => boolean): boolean {
    this.t += dt;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.snagCd = Math.max(0, this.snagCd - dt);
    if (this.state === 'DEAD') return false;
    const dx = px - this.x;
    const dy = py - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const move = (vx: number, vy: number) => {
      this.x += vx * dt;
      this.y += vy * dt;
      if (this.snagCd <= 0 && snagAt(this.x, this.y)) {
        this.state = 'SNAGGED';
        this.t = 0;
      }
    };
    switch (this.state) {
      case 'CIRCLE': {
        // Wheel around the prey; light keeps it at a wary distance and stops the swoop
        const want = lit ? 230 : 150;
        this.ang += dt * 0.9;
        const tx = px + Math.cos(this.ang) * want;
        const ty = py + Math.sin(this.ang) * want * 0.7;
        const ex = tx - this.x;
        const ey = ty - this.y;
        const e = Math.hypot(ex, ey) || 1;
        move((ex / e) * Math.min(160, e * 3), (ey / e) * Math.min(160, e * 3));
        this.diveIn -= dt;
        if (this.diveIn <= 0 && !lit) {
          this.state = 'DIVE';
          this.t = 0;
        }
        return false;
      }
      case 'DIVE':
        move((dx / d) * 330, (dy / d) * 330);
        if (d < 18) {
          this.state = 'RETREAT';
          this.t = 0;
          return true;
        }
        if (this.t > 1.6 || lit) {
          this.state = 'RETREAT';
          this.t = 0;
        }
        return false;
      case 'RETREAT':
        move((-dx / d) * 200, (-dy / d) * 200);
        if (this.t > 1.2) {
          this.state = 'CIRCLE';
          this.t = 0;
          this.diveIn = 3 + Math.random() * 3;
          this.ang = Math.atan2(this.y - py, this.x - px);
        }
        return false;
      case 'SNAGGED':
        // Guts caught on the thorns: it thrashes in place until it tears free
        if (this.t > 3.5) {
          this.state = 'RETREAT';
          this.t = 0;
          this.snagCd = 4;
        }
        return false;
    }
    return false;
  }

  hit(dmg: number): boolean {
    if (this.state === 'DEAD') return false;
    this.hp -= this.state === 'SNAGGED' ? dmg * 1.5 : dmg;
    this.hurtFlash = 0.1;
    if (this.hp <= 0) {
      this.state = 'DEAD';
      this.t = 0;
    }
    return true;
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    const s = (v: number) => Math.round(v / 2) * 2;
    const x = s(this.x);
    const gy = s(this.y);
    const dying = this.state === 'DEAD';
    const fade = dying ? Math.max(0, 1 - this.t / 0.8) : 1;
    if (fade <= 0) return;
    const hy = gy - s(dying ? this.height * (1 - this.t) : this.height);
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = this.hurtFlash > 0 ? '#ffffff' : c;
      ctx.fillRect(x + rx, ry, w, h);
    };
    ctx.globalAlpha = 0.35 * fade;
    r('#08100c', -6, gy, 12, 4);
    ctx.globalAlpha = 0.18 * fade * (0.7 + 0.3 * Math.sin(time * 5));
    r('#9affb0', -14, hy - 16, 28, 34); // marsh-gas glow
    ctx.globalAlpha = fade;
    // Entrails dangling and swinging: windpipe, heart, a loop of gut
    const sw = Math.round(Math.sin(time * 4 + this.x * 0.01) * 2) * 2;
    r('#c87a7a', -2, hy + 6, 4, 6);
    r('#8a1a1a', -4 + sw / 2, hy + 12, 8, 6);
    r('#d83a3a', -2 + sw / 2, hy + 12, 4, 2);
    for (let k = 0; k < 8; k++) {
      const wob = Math.round(Math.sin(time * 5 + k * 0.9) * 1) * 2;
      r(k % 2 ? '#e8a0a0' : '#c86a6a', -2 + sw + wob, hy + 18 + k * 2, 4, 2);
    }
    // The head: long wet black hair streaming back, a pale face, red eyes, a too-wide mouth
    r('#0a0808', -10, hy - 14, 20, 16);
    for (let k = 0; k < 4; k++) r('#0a0808', -12 - k * 2, hy - 8 + k * 3 + Math.round(Math.sin(time * 6 + k)) * 2, 4, 2);
    r('#d8d0c0', -6, hy - 10, 12, 12);
    r('#f0e8d8', -6, hy - 10, 12, 2);
    r('#ff3a2a', -4, hy - 6, 2, 2);
    r('#ff3a2a', 2, hy - 6, 2, 2);
    r('#3a0a0a', -4, hy - 2, 8, 2);
    r('#f0f0f0', -2, hy - 2, 2, 2);
    ctx.globalAlpha = 1;
  }
}
