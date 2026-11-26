// Mực, the yellow village dog that follows you through the chapters. By day it sniffs out materials
// and sits barking by them; by night it bites any Người Chìm that strays close to you and barks to
// warn of ones coming from off screen. It cannot die, but a pile-up of Người Chìm knocks it out
// for a while. Pure movement/state; Game applies the bites.

export interface DogTarget {
  x: number;
  y: number;
  isDead: boolean;
}

type DogState = 'FOLLOW' | 'CHASE' | 'POINT' | 'DAZED';

export class Dog {
  /** Where it was at the last footstep check (for paw prints) */
  prevX = 0;
  prevY = 0;
  x = 0;
  y = 0;
  private vx = 0;
  private vy = 0;
  state: DogState = 'FOLLOW';
  facing = 1;
  private anim = 0;
  private biteCd = 0;
  private barkCd = 0;
  private sniffCd = 3;
  private dazed = 0;
  target: DogTarget | null = null;
  pointAt: { x: number; y: number } | null = null;
  /** Set when the dog barks this frame (Game plays the sound / floating text) */
  barked: string | null = null;
  /** Bite landed this frame */
  bit: DogTarget | null = null;
  petToday = false;
  hearts = 0;

  placeAt(x: number, y: number) {
    this.x = x - 30;
    this.y = y + 10;
    this.vx = this.vy = 0;
    this.state = 'FOLLOW';
    this.target = null;
    this.pointAt = null;
    this.dazed = 0;
  }

  daze(seconds: number) {
    this.state = 'DAZED';
    this.dazed = seconds;
    this.target = null;
  }

  update(
    dt: number,
    px: number,
    py: number,
    night: boolean,
    findEnemy: (x: number, y: number, r: number) => DogTarget | null,
    crowd: number,
    findNode: (x: number, y: number) => { x: number; y: number } | null
  ) {
    this.barked = null;
    this.bit = null;
    this.biteCd = Math.max(0, this.biteCd - dt);
    this.barkCd = Math.max(0, this.barkCd - dt);
    this.hearts = Math.max(0, this.hearts - dt);
    let tx = px - 30;
    let ty = py + 12;
    let speed = 250;

    if (this.state === 'DAZED') {
      this.dazed -= dt;
      if (this.dazed <= 0) this.state = 'FOLLOW';
      this.vx *= 0.8;
      this.vy *= 0.8;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }

    if (night) {
      this.pointAt = null;
      if (this.target && (this.target.isDead || Math.hypot(this.target.x - px, this.target.y - py) > 320)) this.target = null;
      if (!this.target) {
        this.target = findEnemy(px, py, 230);
        if (this.target && this.barkCd <= 0) {
          this.barked = 'GÂU GÂU!';
          this.barkCd = 4;
        }
      }
      if (this.target) {
        this.state = 'CHASE';
        tx = this.target.x;
        ty = this.target.y;
        speed = 330;
        if (Math.hypot(tx - this.x, ty - this.y) < 26 && this.biteCd <= 0) {
          this.bit = this.target;
          this.biteCd = 0.65;
        }
        if (crowd >= 5) this.daze(6);
      } else {
        this.state = 'FOLLOW';
        // Growl at things approaching from beyond the light
        const far = findEnemy(px, py, 520);
        if (far && this.barkCd <= 0) {
          this.barked = 'Gừ...';
          this.barkCd = 7;
        }
      }
    } else {
      this.target = null;
      this.sniffCd -= dt;
      if (this.state === 'POINT' && this.pointAt) {
        tx = this.pointAt.x + 18;
        ty = this.pointAt.y + 6;
        speed = 280;
        if (Math.hypot(px - this.pointAt.x, py - this.pointAt.y) < 70) {
          this.state = 'FOLLOW';
          this.pointAt = null;
          this.sniffCd = 5;
        } else if (Math.hypot(tx - this.x, ty - this.y) < 10 && this.barkCd <= 0) {
          this.barked = 'Gâu! (có đồ)';
          this.barkCd = 5;
        }
      } else if (this.sniffCd <= 0) {
        this.sniffCd = 4;
        const n = findNode(this.x, this.y);
        if (n && Math.hypot(n.x - px, n.y - py) > 110) {
          this.pointAt = n;
          this.state = 'POINT';
        }
      }
    }

    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const stopAt = this.state === 'FOLLOW' ? 24 : 4;
    if (d > stopAt) {
      const s = this.state === 'FOLLOW' ? Math.min(speed, (d - stopAt) * 4) : speed;
      this.vx += ((dx / d) * s - this.vx) * Math.min(1, dt * 8);
      this.vy += ((dy / d) * s - this.vy) * Math.min(1, dt * 8);
    } else {
      this.vx *= 0.7;
      this.vy *= 0.7;
    }
    // Never get left behind
    if (Math.hypot(px - this.x, py - this.y) > 700) {
      this.x = px - 30;
      this.y = py + 12;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (Math.abs(this.vx) > 8) this.facing = this.vx > 0 ? 1 : -1;
    this.anim += dt * Math.min(14, 4 + Math.hypot(this.vx, this.vy) / 25);
  }

  /** Pet the dog: once per day it cheers you up (small heal) */
  pet(): boolean {
    this.hearts = 1.6;
    if (this.petToday) return false;
    this.petToday = true;
    return true;
  }

  render(ctx: CanvasRenderingContext2D, wade: number) {
    const x = Math.round(this.x * 0.5) * 2;
    const y = Math.round(this.y * 0.5) * 2;
    const moving = Math.hypot(this.vx, this.vy) > 20;
    const f = Math.floor(this.anim) % 4;
    const dazed = this.state === 'DAZED';
    ctx.save();
    ctx.translate(x, y);
    if (wade <= 0) {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.38)';
      ctx.fillRect(-14, -2, 28, 4);
    }
    ctx.scale(this.facing, 1);
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(rx, ry, w, h);
    };
    const O = '#3a2410';
    const B = '#c8913c';
    const L = '#e8c07a';
    const D = '#8a5a24';
    if (dazed) {
      // Lying on its side, stars over its head
      r(O, -14, -10, 28, 10);
      r(B, -12, -8, 24, 6);
      r(L, -10, -8, 12, 2);
      r(B, 10, -12, 8, 6);
      r('#1a1008', 14, -10, 2, 2);
      const s = Math.floor(performance.now() / 150) % 3;
      r('#ffe070', 8 + s * 4, -20, 2, 2);
      ctx.restore();
      return;
    }
    const legA = moving ? (f < 2 ? 2 : -2) : 0;
    // Legs
    r(O, -10 + legA, -6, 4, 6);
    r(O, 6 - legA, -6, 4, 6);
    r(D, -8 - legA, -6, 4, 6);
    r(D, 8 + legA, -6, 4, 6);
    // Body
    const bob = moving && f % 2 ? -2 : 0;
    r(O, -12, -16 + bob, 24, 12);
    r(B, -10, -16 + bob, 20, 10);
    r(L, -8, -10 + bob, 16, 2); // pale belly
    r(L, -10, -16 + bob, 14, 2);
    // Tail, wagging
    const wag = Math.floor(performance.now() / (this.state === 'POINT' || this.hearts > 0 ? 70 : 160)) % 2;
    r(B, -16, -20 + bob + wag * 2, 4, 6);
    r(L, -18, -22 + bob + wag * 2, 4, 4);
    // Head and ears
    r(O, 8, -24 + bob, 12, 12);
    r(B, 8, -24 + bob, 10, 10);
    r(L, 14, -18 + bob, 6, 4); // muzzle
    r('#1a1008', 18, -18 + bob, 2, 2); // nose
    r('#1a1008', 12, -20 + bob, 2, 2); // eye
    r(D, 8, -26 + bob, 4, 4); // ear
    if (this.state === 'CHASE') r('#f0f0e0', 16, -14 + bob, 4, 2); // teeth
    if (this.hearts > 0) {
      const hy = -36 - Math.round((1.6 - this.hearts) * 10);
      r('#e84a5a', 4, hy, 4, 4);
      r('#e84a5a', 10, hy, 4, 4);
      r('#e84a5a', 6, hy + 4, 6, 2);
      r('#e84a5a', 8, hy + 6, 2, 2);
    }
    ctx.restore();
  }
}
