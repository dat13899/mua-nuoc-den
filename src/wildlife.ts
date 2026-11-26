// Small river life that makes the world feel inhabited: fish leaping from deep water, dragonflies
// over the shallows by day, frogs hopping along the wet margins at night, and puffs of mud or spray
// at the player's feet. Pure decoration (world space, camera transform applied by the caller).

interface Critter {
  kind: 'FISH' | 'FLY' | 'FROG';
  x: number;
  y: number;
  t: number;
  life: number;
  dir: number;
  seed: number;
}

interface Puff {
  x: number;
  y: number;
  t: number;
  wet: boolean;
  vx: number;
}

interface Hen {
  x: number;
  y: number;
  hx: number;
  hy: number;
  tx: number;
  ty: number;
  wait: number;
  peck: number;
  brown: boolean;
  face: number;
}

export class Wildlife {
  private critters: Critter[] = [];
  private hens: Hen[] = [];
  private puffs: Puff[] = [];
  private spawnT = 0;

  /** A few village hens that scratch around the yard by day and scatter when you run at them */
  placeHens(x: number, y: number, n: number) {
    this.hens = [];
    for (let i = 0; i < n; i++) {
      const hx = x + (Math.random() - 0.5) * 200;
      const hy = y + (Math.random() - 0.5) * 120;
      this.hens.push({ x: hx, y: hy, hx, hy, tx: hx, ty: hy, wait: Math.random() * 2, peck: 0, brown: i % 2 === 0, face: 1 });
    }
  }

  updateHens(dt: number, px: number, py: number, night: boolean) {
    for (const h of this.hens) {
      if (night) continue;
      const dp = Math.hypot(px - h.x, py - h.y);
      if (dp < 60) {
        h.tx = h.x + ((h.x - px) / (dp || 1)) * 90;
        h.ty = h.y + ((h.y - py) / (dp || 1)) * 90;
        h.wait = 0;
      }
      const dx = h.tx - h.x;
      const dy = h.ty - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 3) {
        const sp = dp < 80 ? 140 : 45;
        h.x += (dx / d) * sp * dt;
        h.y += (dy / d) * sp * dt;
        if (Math.abs(dx) > 1) h.face = dx > 0 ? 1 : -1;
        h.peck = 0;
      } else {
        h.wait -= dt;
        h.peck += dt;
        if (h.wait <= 0) {
          h.wait = 1 + Math.random() * 3;
          h.tx = h.hx + (Math.random() - 0.5) * 220;
          h.ty = h.hy + (Math.random() - 0.5) * 130;
        }
      }
    }
  }

  renderHens(ctx: CanvasRenderingContext2D, night: boolean) {
    if (night) return;
    for (const h of this.hens) {
      const x = Math.round(h.x * 0.5) * 2;
      const y = Math.round(h.y * 0.5) * 2;
      const pk = h.peck > 0 && Math.floor(h.peck * 4) % 3 === 0 ? 2 : 0;
      const f = h.face;
      const r = (c: string, rx: number, ry: number, w: number, hh: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(x + (f > 0 ? rx : -rx - w), y + ry, w, hh);
      };
      r('rgba(10, 14, 8, 0.3)', -6, 0, 12, 2);
      r('#c8a040', -2, -2, 2, 2);
      r('#c8a040', 2, -2, 2, 2);
      r(h.brown ? '#8a4a22' : '#e8e2d0', -6, -10, 12, 8);
      r(h.brown ? '#5a2a12' : '#b8b2a0', -8, -12, 4, 6);
      r(h.brown ? '#a86030' : '#f8f4e8', 2, -14 + pk, 6, 6);
      r('#d83a2a', 4, -16 + pk, 4, 2);
      r('#e8b040', 8, -12 + pk, 2, 2);
      r('#1a1008', 6, -12 + pk, 2, 2);
    }
  }

  clear() {
    this.critters.length = 0;
    this.puffs.length = 0;
  }

  /** A footstep: dust on land, spray in water */
  step(x: number, y: number, wet: boolean) {
    if (this.puffs.length > 40) return;
    for (let i = 0; i < (wet ? 3 : 2); i++) this.puffs.push({ x: x + (Math.random() - 0.5) * 12, y: y + 2, t: 0, wet, vx: (Math.random() - 0.5) * 40 });
  }

  update(
    dt: number,
    camX: number,
    camY: number,
    halfW: number,
    halfH: number,
    depthAt: (x: number, y: number) => number,
    night: boolean,
    daylight: number
  ) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.critters.length < 14) {
      this.spawnT = 0.5;
      for (let tries = 0; tries < 8; tries++) {
        const x = camX + (Math.random() * 2 - 1) * halfW;
        const y = camY + (Math.random() * 2 - 1) * halfH;
        const d = depthAt(x, y);
        const r = Math.random();
        let kind: Critter['kind'] | null = null;
        if (d > 0.08 && r < 0.5) kind = 'FISH';
        else if (d > 0.005 && d < 0.06 && daylight > 0.5 && r < 0.5) kind = 'FLY';
        else if (d < 0.005 && night && depthAt(x, y + 30) > 0.01 && r < 0.6) kind = 'FROG';
        if (!kind) continue;
        this.critters.push({ kind, x, y, t: 0, life: kind === 'FISH' ? 0.9 : kind === 'FLY' ? 9 : 6, dir: Math.random() < 0.5 ? -1 : 1, seed: Math.random() * 100 });
        break;
      }
    }
    for (const c of this.critters) {
      c.t += dt;
      if (c.kind === 'FLY') {
        // Darting hover: dwell, then zip a short way
        const phase = (c.t + c.seed) % 1.6;
        if (phase > 1.3) c.x += c.dir * 90 * dt;
        if (Math.random() < 0.01) c.dir *= -1;
      } else if (c.kind === 'FROG') {
        const hop = (c.t + c.seed) % 2.2;
        if (hop > 1.9) {
          c.x += c.dir * 50 * dt;
          c.y += 6 * dt;
        }
      }
    }
    this.critters = this.critters.filter((c) => c.t < c.life);
    for (const p of this.puffs) {
      p.t += dt;
      p.x += p.vx * dt;
    }
    this.puffs = this.puffs.filter((p) => p.t < 0.45);
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    const s = (v: number) => Math.round(v * 0.5) * 2;
    for (const c of this.critters) {
      const x = s(c.x);
      const y = s(c.y);
      if (c.kind === 'FISH') {
        // A silver fish arcs out of the water and splashes back in
        const k = c.t / c.life;
        const h = s(Math.sin(k * Math.PI) * 26);
        const dx = s((k - 0.5) * 30 * c.dir);
        ctx.fillStyle = 'rgba(220, 236, 240, 0.6)';
        if (k < 0.2 || k > 0.8) ctx.fillRect(x - 8 + (k > 0.8 ? dx * 2 : 0), y, 16, 2);
        ctx.fillStyle = '#c8d8d8';
        ctx.fillRect(x + dx - 6, y - h - 2, 10, 4);
        ctx.fillStyle = '#7a9a9a';
        ctx.fillRect(x + dx - 6, y - h, 10, 2);
        ctx.fillStyle = '#c8d8d8';
        ctx.fillRect(x + dx + (c.dir > 0 ? -10 : 4), y - h - 4 + (k < 0.5 ? 0 : 4), 4, 4);
      } else if (c.kind === 'FLY') {
        // Dragonfly: thin red body, flickering wings
        const bob = s(Math.sin(time * 6 + c.seed) * 3);
        const fy = y - 24 + bob;
        ctx.fillStyle = '#c83a2a';
        ctx.fillRect(x - 4, fy, 10, 2);
        ctx.fillStyle = Math.floor(time * 30 + c.seed) % 2 ? 'rgba(220, 240, 255, 0.7)' : 'rgba(220, 240, 255, 0.35)';
        ctx.fillRect(x - 2, fy - 4, 2, 4);
        ctx.fillRect(x + 2, fy - 4, 2, 4);
        ctx.fillStyle = 'rgba(10, 14, 8, 0.25)';
        ctx.fillRect(x - 2, y, 6, 2);
      } else {
        // Frog: crouched green lump, bulging eyes, leaps now and then
        const hop = (c.t + c.seed) % 2.2;
        const up = hop > 1.9 ? s(Math.sin(((hop - 1.9) / 0.3) * Math.PI) * 8) : 0;
        ctx.fillStyle = 'rgba(10, 14, 8, 0.35)';
        ctx.fillRect(x - 4, y, 8, 2);
        ctx.fillStyle = '#4a7a2a';
        ctx.fillRect(x - 4, y - 4 - up, 8, 4);
        ctx.fillStyle = '#6aa83a';
        ctx.fillRect(x - 4, y - 6 - up, 2, 2);
        ctx.fillRect(x + 2, y - 6 - up, 2, 2);
        ctx.fillStyle = '#1a1008';
        ctx.fillRect(x + (c.dir > 0 ? 2 : -4), y - 6 - up, 2, 2);
      }
    }
    for (const p of this.puffs) {
      const k = p.t / 0.45;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.wet ? '#d8ecf0' : '#a8906a';
      const h = p.wet ? s(Math.sin(k * Math.PI) * 10) : s(k * 6);
      ctx.fillRect(s(p.x), s(p.y - h), 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}
