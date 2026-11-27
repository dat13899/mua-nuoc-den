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

/** A raft of lục bình (water hyacinth): drifts with the current, strands on the mud at low tide, burns */
export interface Hyacinth {
  x: number;
  y: number;
  seed: number;
  size: number;
  stranded: boolean;
}

export class Wildlife {
  private critters: Critter[] = [];
  hyacinths: Hyacinth[] = [];
  hens: Hen[] = [];
  /** Eggs laid at dawn by the hens still alive; walk over one to eat it */
  eggs: { x: number; y: number }[] = [];
  private puffs: Puff[] = [];
  /** Expanding rings on the water where something dropped in */
  private ripples: { x: number; y: number; t: number; big: boolean }[] = [];
  /** Prints pressed into mud (or left by wet feet), fading over ~25 s */
  private prints: { x: number; y: number; t: number; dog: boolean; side: number }[] = [];
  private printSide = 1;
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

  /** A brooding hen's clutch hatches: a new bird joins the flock by the first hen's roost */
  hatch(): boolean {
    const m = this.hens[0];
    if (!m || this.hens.length >= 10) return false;
    const hx = m.hx + (Math.random() - 0.5) * 60;
    const hy = m.hy + (Math.random() - 0.5) * 40;
    this.hens.push({ x: hx, y: hy, hx, hy, tx: hx, ty: hy, wait: 1, peck: 0, brown: Math.random() < 0.5, face: 1 });
    return true;
  }

  /** Dawn: every hen still alive lays an egg where she roosted */
  layEggs() {
    for (const h of this.hens) if (this.eggs.length < 12) this.eggs.push({ x: h.hx + (Math.random() - 0.5) * 20, y: h.hy + 6 });
  }

  /** A drowned one caught a hen: feathers everywhere */
  killHen(h: Hen) {
    const i = this.hens.indexOf(h);
    if (i < 0) return;
    this.hens.splice(i, 1);
    for (let k = 0; k < 8; k++) this.puffs.push({ x: h.x + (Math.random() - 0.5) * 16, y: h.y - 6, t: Math.random() * 0.1, wet: false, vx: (Math.random() - 0.5) * 80 });
  }

  updateHens(dt: number, px: number, py: number, night: boolean, coop?: { x: number; y: number; w: number; h: number; gateOpen: boolean; roost: (i: number) => { x: number; y: number } }) {
    for (let hi = 0; hi < this.hens.length; hi++) {
      const h = this.hens[hi];
      if (night) {
        // Roost: back to the coop through its gate (waiting outside if it is shut), or home
        let tx = h.hx;
        let ty = h.hy;
        if (coop) {
          const inside = h.x > coop.x && h.x < coop.x + coop.w && h.y > coop.y && h.y < coop.y + coop.h;
          const gx = coop.x + coop.w / 2;
          const gy = coop.y + coop.h;
          if (inside) ({ x: tx, y: ty } = coop.roost(hi));
          else if (Math.abs(h.x - gx) < 10 && Math.abs(h.y - (gy + 14)) < 10 && coop.gateOpen) {
            tx = gx;
            ty = gy - 20;
          } else {
            tx = gx;
            ty = gy + 14;
          }
        }
        const dx = tx - h.x;
        const dy = ty - h.y;
        const d = Math.hypot(dx, dy);
        if (d > 3) {
          h.x += (dx / d) * 40 * dt;
          h.y += (dy / d) * 40 * dt;
        }
        continue;
      }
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
    for (const e of this.eggs) {
      const x = Math.round(e.x / 2) * 2;
      const y = Math.round(e.y / 2) * 2;
      ctx.fillStyle = 'rgba(10, 14, 8, 0.3)';
      ctx.fillRect(x - 2, y, 6, 2);
      ctx.fillStyle = '#f0e8d8';
      ctx.fillRect(x - 2, y - 4, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 2, y - 4, 2, 2);
    }
    if (night) {
      // Roosting: a fluffed-up lump with the head tucked in
      for (const h of this.hens) {
        const x = Math.round(h.x * 0.5) * 2;
        const y = Math.round(h.y * 0.5) * 2;
        ctx.fillStyle = 'rgba(10, 14, 8, 0.3)';
        ctx.fillRect(x - 6, y, 12, 2);
        ctx.fillStyle = h.brown ? '#5a3018' : '#a8a294';
        ctx.fillRect(x - 6, y - 8, 12, 8);
        ctx.fillStyle = '#a82a1e';
        ctx.fillRect(x + 2, y - 10, 4, 2);
      }
      return;
    }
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

  placeHyacinths(n: number, W: number, H: number, depthAt: (x: number, y: number) => number) {
    this.hyacinths = [];
    for (let i = 0; i < n * 40 && this.hyacinths.length < n; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      if (depthAt(x, y) < 0.06) continue;
      this.hyacinths.push({ x, y, seed: Math.random() * 100, size: 2 + Math.floor(Math.random() * 3), stranded: false });
    }
  }

  /** Drift with the current (and the wind); beached ones wait for the water to come back */
  updateHyacinths(dt: number, wind: number, depthAt: (x: number, y: number) => number, W: number) {
    for (const h of this.hyacinths) {
      const d = depthAt(h.x, h.y);
      h.stranded = d < 0.01;
      if (h.stranded) continue;
      h.x += (6 + wind * 14) * dt * (d > 0.05 ? 1 : 0.3);
      if (h.x > W + 40) h.x = -40;
    }
  }

  /** Is there a raft thick enough to tangle legs here? */
  tangled(x: number, y: number): boolean {
    for (const h of this.hyacinths) if (!h.stranded && Math.abs(h.x - x) < 10 + h.size * 6 && Math.abs(h.y - y) < 6 + h.size * 3) return true;
    return false;
  }

  renderHyacinths(ctx: CanvasRenderingContext2D, time: number, camX: number, camY: number, halfW: number, halfH: number) {
    const s = (v: number) => Math.round(v * 0.5) * 2;
    for (const h of this.hyacinths) {
      if (Math.abs(h.x - camX) > halfW + 60 || Math.abs(h.y - camY) > halfH + 60) continue;
      const bob = h.stranded ? 0 : s(Math.sin(time * 1.3 + h.seed) * 1.5);
      for (let i = 0; i < h.size * 3; i++) {
        const a = h.seed * 7 + i * 2.4;
        const lx = s(h.x + Math.cos(a) * (4 + i * 2.2));
        const ly = s(h.y + Math.sin(a) * (2 + i * 1.1)) + bob;
        // Glossy round leaves on swollen stalks; brown and curled when stranded
        ctx.fillStyle = h.stranded ? '#4a3a1e' : '#1e3a1a';
        ctx.fillRect(lx - 4, ly - 4, 8, 6);
        ctx.fillStyle = h.stranded ? '#7a6a3a' : i % 3 === 0 ? '#5a9a3a' : '#3e7a2e';
        ctx.fillRect(lx - 2, ly - 4, 6, 4);
        if (!h.stranded) {
          ctx.fillStyle = '#8ac85a';
          ctx.fillRect(lx - 2, ly - 4, 2, 2);
        }
      }
      if (!h.stranded) {
        // Pale lilac flower spike, a yellow eye on the top petal
        const fx = s(h.x);
        const fy = s(h.y) + bob;
        ctx.fillStyle = '#2e5a24';
        ctx.fillRect(fx, fy - 10, 2, 8);
        ctx.fillStyle = '#b89ad8';
        ctx.fillRect(fx - 2, fy - 16, 6, 6);
        ctx.fillStyle = '#d8c0f0';
        ctx.fillRect(fx - 2, fy - 16, 2, 2);
        ctx.fillStyle = '#f0d040';
        ctx.fillRect(fx, fy - 14, 2, 2);
      }
    }
  }

  clear() {
    this.hyacinths = [];
    this.ripples.length = 0;
    this.eggs.length = 0;
    this.prints.length = 0;
    this.critters.length = 0;
    this.puffs.length = 0;
  }

  /** Something hit the water: a spout of spray (for a bullet or a body) and a widening ring */
  splash(x: number, y: number, big: boolean) {
    if (this.ripples.length < 30) this.ripples.push({ x, y, t: 0, big });
    if (!big && this.puffs.length > 70) return;
    for (let i = 0; i < (big ? 8 : 3); i++) this.puffs.push({ x: x + (Math.random() - 0.5) * (big ? 24 : 8), y: y + 2, t: Math.random() * 0.1, wet: true, vx: (Math.random() - 0.5) * (big ? 90 : 50) });
  }

  /** Leave a print; the caller decides whether the ground takes one */
  footprint(x: number, y: number, dog: boolean) {
    this.printSide *= -1;
    this.prints.push({ x: x + this.printSide * (dog ? 3 : 4), y: y + 2, t: 0, dog, side: this.printSide });
    if (this.prints.length > 140) this.prints.shift();
  }

  /** Drawn on the ground layer, under everything that stands */
  renderPrints(ctx: CanvasRenderingContext2D) {
    for (const p of this.prints) {
      const a = Math.max(0, 1 - p.t / 25) * 0.4;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#2a1c10';
      const x = Math.round(p.x / 2) * 2;
      const y = Math.round(p.y / 2) * 2;
      if (p.dog) {
        ctx.fillRect(x, y, 2, 2);
        ctx.fillRect(x - 2, y - 2, 2, 2);
        ctx.fillRect(x + 2, y - 2, 2, 2);
      } else {
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.fillRect(x - 2, y - 6, 4, 2);
      }
    }
    ctx.globalAlpha = 1;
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
    for (const r of this.ripples) r.t += dt;
    for (const p of this.prints) p.t += dt;
    if (this.prints.length && this.prints[0].t > 25) this.prints.shift();
    this.ripples = this.ripples.filter((r) => r.t < (r.big ? 1.2 : 0.7));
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
    for (const r of this.ripples) {
      const life = r.big ? 1.2 : 0.7;
      const k = r.t / life;
      const rx = s((r.big ? 8 : 4) + k * (r.big ? 34 : 16));
      const ry = Math.max(2, s(rx * 0.4));
      ctx.globalAlpha = 0.55 * (1 - k);
      ctx.fillStyle = '#d8ecf0';
      for (let a = 0; a < 16; a++) {
        const th = (a / 16) * Math.PI * 2;
        ctx.fillRect(s(r.x + Math.cos(th) * rx), s(r.y + Math.sin(th) * ry), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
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
