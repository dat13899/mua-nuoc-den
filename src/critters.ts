// Cá kèo / lươn / ba khía ở bãi bùn: ban ngày là cá kèo nhảy, ban đêm là cua
// với lươn; lại gần thì chạy, chạm vào thì bắt được (cá vào kho, +tiền).
//
// Owns the critter list and the spawn timer. Everything the critters can
// touch — the player, the river, the pantry, sound, particles, the camera —
// arrives through CritterCtx, built fresh by Game at the two places that
// need it (per-frame update and render). The idea-round touch-catch critters
// (bướm, chuồn chuồn, bọ...) are NOT here: each has its own spawn/update/
// prompt/minimap code scattered through Game and stays there for now.
import type { Player } from './player';
import type { DeltaWorld } from './delta_world';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';
import type { Camera } from './camera';
import * as CS from './critter_sprites';

export interface Critter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  eel: boolean;
  t: number;
  keo: boolean;
}

export interface CritterCtx {
  delta: DeltaWorld | null;
  player: Player;
  isNight: boolean;
  pantry: { CA: number; GAO: number; TRUNG: number; RAU: number };
  sound: SoundManager;
  particles: ParticleSystem;
  camera: Camera;
}

export class CritterSystem {
  critters: Critter[] = [];
  private critterT = 0;

  reset(): void {
    this.critters = [];
    this.critterT = 0;
  }

  update(dt: number, ctx: CritterCtx): void {
    const d = ctx.delta;
    if (!d) return;
    const p = ctx.player;
    // by day the mud belongs to cá kèo (mudskippers) hopping about; by night to crabs and eels
    const day = !ctx.isNight;
    for (let i = this.critters.length - 1; i >= 0; i--) if (!!this.critters[i].keo !== day) this.critters.splice(i, 1);
    const mud = (x: number, y: number) => d.depthAt(x, y) === 0 && d.elevationAt(x, y) < 0.5;
    this.critterT -= dt;
    if (this.critterT <= 0 && this.critters.length < 7 && mud(p.x, p.y)) {
      this.critterT = 2.5;
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 80 + Math.random() * 140;
        const x = p.x + Math.cos(a) * rr;
        const y = p.y + Math.sin(a) * rr * 0.7;
        if (!mud(x, y)) continue;
        this.critters.push({ x, y, vx: 0, vy: 0, eel: !day && Math.random() < 0.3, t: 0, keo: day });
        break;
      }
    }
    for (const c of this.critters) {
      c.t += dt;
      // crabs scuttle sideways in bursts, eels wriggle; both flee when you come close
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const dd = Math.hypot(dx, dy) || 1;
      if (c.keo) {
        // a hop every so often, a long skip away when you come near
        if (dd < 90 && Math.random() < dt * 3) {
          c.vx = (dx / dd) * 160;
          c.vy = (dy / dd) * 110;
        } else if (Math.random() < dt * 0.6) {
          c.vx = (Math.random() - 0.5) * 120;
          c.vy = (Math.random() - 0.5) * 60;
        }
      } else if (dd < 70) {
        c.vx = (dx / dd) * (c.eel ? 60 : 80);
        c.vy = (dy / dd) * (c.eel ? 60 : 40);
      } else if (Math.random() < dt * 0.8) {
        c.vx = (Math.random() - 0.5) * (c.eel ? 50 : 90);
        c.vy = (Math.random() - 0.5) * 20;
      }
      const nx = c.x + c.vx * dt;
      const ny = c.y + c.vy * dt;
      if (mud(nx, ny) || d.depthAt(nx, ny) > 0) {
        c.x = nx;
        c.y = ny;
      }
      c.vx *= c.keo ? 0.9 : 0.96;
      c.vy *= c.keo ? 0.9 : 0.96;
    }
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      if (d.depthAt(c.x, c.y) > 0.04 || c.t > 30) {
        this.critters.splice(i, 1);
        continue;
      }
      if (!p.isDead && Math.hypot(c.x - p.x, c.y - p.y) < 20) {
        this.critters.splice(i, 1);
        ctx.pantry.CA += 1;
        p.cash += c.keo ? 3 : c.eel ? 6 : 4;
        ctx.sound.playPickup();
        ctx.particles.spawnFloatingText(c.keo ? 'Chụp được con cá kèo nhảy lóc chóc +$3' : c.eel ? 'Chụp được con lươn! +$6' : 'Bắt được con ba khía +$4', c.x, c.y - 24, '#e8d07a', 11);
      }
    }
  }

  render(ctx2d: CanvasRenderingContext2D, ctx: CritterCtx): void {
    for (const c of this.critters) {
      if (!ctx.camera.isVisible(c.x, c.y, 20)) continue;
      if (c.keo) CS.drawMudskipper(ctx2d, c.x, c.y, c.vx >= 0 ? 1 : -1, Math.hypot(c.vx, c.vy) > 20);
      else if (c.eel) CS.drawEel(ctx2d, c.x, c.y, c.t);
      else CS.drawCrab(ctx2d, c.x, c.y, c.t);
    }
  }
}
