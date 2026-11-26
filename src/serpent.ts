// Thuồng Luồng: a river serpent that hunts along the waterline at night. It swims unseen (only a
// wake shows), rears up to strike whoever stands near the water, and can only be hurt while risen.
// Hook it with the lao móc while it is up and you drag it onto the mud, where it flops helpless.

export type SerpentState = 'SWIM' | 'RISE' | 'STRIKE' | 'SINK' | 'BEACHED' | 'DEAD';

export class Serpent {
  x: number;
  y: number;
  hp = 900;
  readonly maxHp = 900;
  state: SerpentState = 'SWIM';
  t = 0;
  /** Where the strike will land (fixed when it rears, so you can dodge out of the shadow) */
  strikeX = 0;
  strikeY = 0;
  face = 1;
  hurtFlash = 0;
  private cooldown = 3;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  /** Can bullets hit it right now? */
  get exposed(): boolean {
    return this.state === 'RISE' || this.state === 'STRIKE' || this.state === 'BEACHED';
  }

  /** The head's ground position for hit tests */
  get headY(): number {
    return this.y - (this.state === 'BEACHED' ? 0 : 6);
  }

  /** Returns true on the frame the strike lands */
  update(dt: number, px: number, py: number, deepAt: (x: number, y: number) => boolean): boolean {
    this.t += dt;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.state === 'DEAD') return false;
    switch (this.state) {
      case 'SWIM': {
        this.cooldown -= dt;
        const dx = px - this.x;
        const dy = py - this.y;
        const d = Math.hypot(dx, dy) || 1;
        // Glide toward you through deep water only; slide along the bank when it would run aground
        const sp = 150 * dt;
        const nx = this.x + (dx / d) * sp;
        const ny = this.y + (dy / d) * sp;
        if (deepAt(nx, ny)) {
          this.x = nx;
          this.y = ny;
        } else if (deepAt(nx, this.y)) this.x = nx;
        else if (deepAt(this.x, ny)) this.y = ny;
        if (Math.abs(dx) > 4) this.face = dx > 0 ? 1 : -1;
        if (this.cooldown <= 0 && d < 170) {
          this.state = 'RISE';
          this.t = 0;
          this.strikeX = px;
          this.strikeY = py;
        }
        return false;
      }
      case 'RISE':
        if (this.t > 0.9) {
          this.state = 'STRIKE';
          this.t = 0;
          return true;
        }
        return false;
      case 'STRIKE':
        if (this.t > 1.4) {
          this.state = 'SINK';
          this.t = 0;
        }
        return false;
      case 'SINK':
        if (this.t > 0.6) {
          this.state = 'SWIM';
          this.t = 0;
          this.cooldown = 2.5 + Math.random() * 2;
          // Dragged ashore: it slithers back to the nearest deep water before hunting again
          if (!deepAt(this.x, this.y)) {
            for (let r = 40; r < 900; r += 40) {
              const hit = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: this.x + Math.cos((k * Math.PI) / 4) * r, y: this.y + Math.sin((k * Math.PI) / 4) * r })).find((q) => deepAt(q.x, q.y));
              if (hit) {
                this.x = hit.x;
                this.y = hit.y;
                break;
              }
            }
          }
        }
        return false;
      case 'BEACHED':
        // Flops back toward the water once it has its breath back
        if (this.t > 6) {
          this.state = 'SINK';
          this.t = 0;
        }
        return false;
    }
    return false;
  }

  hit(dmg: number): boolean {
    if (!this.exposed || this.state === 'DEAD') return false;
    this.hp -= this.state === 'BEACHED' ? dmg * 2 : dmg;
    this.hurtFlash = 0.1;
    if (this.hp <= 0) {
      this.state = 'DEAD';
      this.t = 0;
    }
    return true;
  }

  beach(towardX: number, towardY: number) {
    const d = Math.hypot(towardX - this.x, towardY - this.y) || 1;
    const pull = Math.min(d - 50, 160);
    this.x += ((towardX - this.x) / d) * pull;
    this.y += ((towardY - this.y) / d) * pull;
    this.state = 'BEACHED';
    this.t = 0;
  }

  /** How high it has reared and where its head is (lunging out to the strike point mid-strike) */
  private headPos(): { rise: number; hx: number; hy: number } {
    let rise: number;
    if (this.state === 'RISE') rise = Math.min(1, this.t / 0.9) * 70;
    else if (this.state === 'STRIKE') rise = 70;
    else if (this.state === 'SINK') rise = 70 * (1 - this.t / 0.6);
    else if (this.state === 'DEAD') rise = 40 * (1 - this.t / 1.5);
    else rise = 0;
    // Head position: during a strike it lunges out to the strike point
    let hx = this.x;
    let hy = this.y - rise;
    if (this.state === 'STRIKE') {
      const k = Math.min(1, this.t / 0.15) * (this.t < 0.6 ? 1 : Math.max(0, 1 - (this.t - 0.6) / 0.8));
      hx += (this.strikeX - this.x) * k;
      hy += (this.strikeY - 30 - hy) * k;
    }
    return { rise, hx, hy };
  }

  /** Drawn after the night lighting: glowing eyes, and a red pool where a strike is about to land */
  renderGlow(ctx: CanvasRenderingContext2D, time: number) {
    if (this.state === 'SWIM' || this.state === 'DEAD' || this.state === 'BEACHED') return;
    const { hx, hy } = this.headPos();
    const s = (v: number) => Math.round(v / 2) * 2;
    const pulse = 0.7 + 0.3 * Math.sin(time * 8);
    if (this.state === 'RISE') {
      ctx.globalAlpha = 0.18 + 0.25 * Math.min(1, this.t / 0.9);
      ctx.fillStyle = '#c8281e';
      ctx.fillRect(s(this.strikeX - 34), s(this.strikeY - 10), 68, 20);
    }
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = '#f8d040';
    ctx.fillRect(s(hx - 12), s(hy - 14), 24, 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(s(hx - 8), s(hy - 10), 4, 2);
    ctx.fillRect(s(hx + 4), s(hy - 10), 4, 2);
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    const s = (v: number) => Math.round(v / 2) * 2;
    const r = (c: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = this.hurtFlash > 0 ? '#ffffff' : c;
      ctx.fillRect(s(x), s(y), w, h);
    };
    const f = this.face;
    if (this.state === 'SWIM' || (this.state === 'DEAD' && this.t > 1.5)) {
      if (this.state === 'DEAD') return;
      // Only a wake: a dark shape under the surface and a V of ripples
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 6; i++) r('#08100e', this.x - f * i * 12 - 8, this.y + Math.sin(time * 3 + i) * 3, 16, 6);
      ctx.globalAlpha = 0.6;
      for (let i = 1; i < 5; i++) {
        r('#c8e0e0', this.x - f * i * 10, this.y - i * 4, 6, 2);
        r('#c8e0e0', this.x - f * i * 10, this.y + i * 4 + 4, 6, 2);
      }
      ctx.globalAlpha = 1;
      return;
    }
    // Telegraph: a dark pool where it will strike
    if (this.state === 'RISE') {
      const k = Math.min(1, this.t / 0.9);
      ctx.globalAlpha = 0.25 + k * 0.35;
      r('#2a0a0a', this.strikeX - 34, this.strikeY - 10, 68, 20);
      ctx.globalAlpha = 1;
    }
    const beached = this.state === 'BEACHED';
    const { rise, hx, hy } = this.headPos();
    // Body: coils trailing from the water up to the head, scales dark on top, pale belly
    const segs = 10;
    for (let i = segs; i >= 0; i--) {
      const k = i / segs;
      const bx = beached ? this.x - f * i * 12 : this.x + (hx - this.x) * (1 - k) - f * k * 50;
      const wob = beached ? Math.sin(time * 9 + i) * 4 : Math.sin(time * 4 + i * 0.8) * 4 * k;
      const by = beached ? this.y + wob : this.y - rise * (1 - k) * (1 - k) + (hy - this.y + rise) * (1 - k) + wob;
      const w = 22 - Math.round(k * 5) * 2;
      r('#060a08', bx - w / 2 - 2, by - w / 2 - 2, w + 4, w + 4);
      r('#3a6a4a', bx - w / 2, by - w / 2, w, w);
      r('#6aaa6a', bx - w / 2, by - w / 2, w, 4);
      r(i % 2 ? '#2a5038' : '#4a7a52', bx - 2, by - 2, 4, 4);
      r('#e0dcac', bx - w / 2, by + w / 2 - 4, w, 4);
      if (i % 2 === 0) r('#c83a2a', bx - 2, by - w / 2 - 8, 4, 8); // dorsal fin spines
    }
    if (!beached && rise > 4) {
      // Water rings where it breaks the surface
      ctx.globalAlpha = 0.6;
      r('#d8ecf0', this.x - 24, this.y + 2, 48, 2);
      r('#d8ecf0', this.x - 16, this.y + 6, 32, 2);
      ctx.globalAlpha = 1;
    }
    // Head: blunt snout, gaping jaw while striking, barbels, horn nubs, glowing eyes
    const open = this.state === 'STRIKE' && this.t < 0.6 ? 8 : 2;
    r('#060a08', hx - 16, hy - 14, 32, 24 + open);
    r('#4a8a5a', hx - 14, hy - 12, 28, 10);
    r('#7aba7a', hx - 14, hy - 12, 28, 2);
    r('#e0dcac', hx - 14, hy - 2 + open, 28, 6);
    r('#5a0e0e', hx - 10, hy - 2, 20, open);
    r('#e8e0c8', hx - 10, hy - 2, 2, 2);
    r('#e8e0c8', hx + 8, hy - 2, 2, 2);
    r('#f8d040', hx - 8, hy - 10, 4, 2);
    r('#f8d040', hx + 4, hy - 10, 4, 2);
    r('#c8b07a', hx - 12, hy - 18, 4, 4);
    r('#c8b07a', hx + 8, hy - 18, 4, 4);
    const barb = Math.round(Math.sin(time * 5) * 2);
    r('#3a5a3a', hx - 20, hy + 2 + barb, 6, 2);
    r('#3a5a3a', hx + 14, hy + 2 - barb, 6, 2);
  }
}
