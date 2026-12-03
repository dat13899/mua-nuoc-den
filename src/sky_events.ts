// Sky events: meteor showers and waterspouts.
//
// Two small systems that only exist on river maps, both driven by the storm
// and the night. A meteor shower (26 s of falling stones) can start on some
// nights; each impact hurts whatever stands in the red ring, sets dry ground
// alight, and may leave a lump of sky iron to pick up for +1 sắt. A
// waterspout may rise in a big storm (35% once per storm) and drift across
// the land for up to 20 s, flinging the drowned and the player around,
// smashing bamboo fences and wearing traps down.
//
// Both own their state and take the shared world through SkyCtx, built by
// Game where they are ticked or drawn.

import { ZombieType } from './types';
import type { Zombie } from './zombie';
import type { Player } from './player';
import type { TerrainManager } from './terrain';
import type { DeltaWorld } from './delta_world';
import type { SpatialGrid } from './spatial_grid';
import type { ChemistryGrid } from './chemistry';
import type { Wildlife } from './wildlife';
import type { Village } from './village';
import type { ParticleSystem } from './particles';
import { GameAssets, type SpriteSheetMeta } from './assets';
import type { SoundManager } from './audio';
import type { UIController } from './ui';

export interface SkyCtx {
  player: Player;
  delta: DeltaWorld | null;
  terrain: TerrainManager;
  /** Current storm strength (weather.intensity). */
  storm: number;
  zombieGrid: SpatialGrid<Zombie>;
  scratch: Zombie[];
  chemistry: ChemistryGrid;
  wildlife: Wildlife;
  village: Village;
  particles: ParticleSystem;
  sound: SoundManager;
  ui: UIController;
  addShake: (intensity: number) => void;
  onZombieKilled: (z: Zombie) => void;
  setLastHitBy: (s: string) => void;
}

export interface Meteor {
  x: number;
  y: number;
  t: number;
}

export class MeteorShower {
  /** Seconds left of the shower (0 = no shower running). */
  private showerT = 0;
  /** Nhan khoang cach roi sao bang: Cao 0.55 (day hon), Vua/Thap 1 (Game dat trong applySettings) */
  spawnIntervalMult = 1;
  private meteorT = 0;
  private meteors: Meteor[] = [];
  private skyStones: { x: number; y: number }[] = [];

  /** Anything to draw (a stone in flight or sky iron on the ground). */
  get hasVisible(): boolean {
    return this.meteors.length > 0 || this.skyStones.length > 0;
  }

  reset(): void {
    this.showerT = 0;
    this.meteorT = 0;
    this.meteors = [];
    this.skyStones = [];
  }

  /** A shower begins (26 s of falling stones). */
  startShower(seconds: number): void {
    this.showerT = seconds;
  }

  /** Dawn: uncollected sky iron is gone by morning. */
  clearStones(): void {
    this.skyStones = [];
  }

  update(dt: number, ctx: SkyCtx): void {
    const d = ctx.delta;
    if (!d) return;
    const p = ctx.player;
    if (this.showerT > 0) {
      this.showerT -= dt;
      this.meteorT -= dt;
      if (this.meteorT <= 0) {
        this.meteorT = (0.8 + Math.random() * 0.8) * this.spawnIntervalMult;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() < 0.3 ? Math.random() * 120 : 150 + Math.random() * 550;
        this.meteors.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.7, t: 0 });
      }
    }
    for (const m of this.meteors) {
      m.t += dt;
      if (m.t < 1.1) continue;
      // impact: everyone near gets hurt, dry ground catches fire, a lump of sky iron is left
      if (Math.hypot(p.x - m.x, p.y - m.y) < 70 && !p.isDead && p.takeDamage(30)) ctx.setLastHitBy('sao băng');
      for (const z of ctx.zombieGrid.queryInto(m.x, m.y, 80, ctx.scratch)) {
        if (z.isDead || z.untargetable) continue;
        z.takeDamage(z.type === ZombieType.BOSS ? 40 : 120, Math.atan2(z.y - m.y, z.x - m.x), 260);
        if (z.isDead) ctx.onZombieKilled(z);
      }
      if (d.depthAt(m.x, m.y) < 0.02) {
        ctx.chemistry.igniteAt(m.x, m.y, 40, 4);
        if (Math.random() < 0.6) this.skyStones.push({ x: m.x, y: m.y });
      } else ctx.wildlife.splash(m.x, m.y, true);
      ctx.addShake(Math.hypot(p.x - m.x, p.y - m.y) < 300 ? 6 : 2);
      ctx.sound.playExplosion();
      // G6 fx-pixelfx: vung lua cham dat (sheet fire/meteor pha impact)
      ctx.particles.spawnMeteorImpact(m.x, m.y);
      m.t = 99;
    }
    this.meteors = this.meteors.filter((m) => m.t < 99);
    // walk over sky iron to pick it up
    for (const st of this.skyStones) {
      if (Math.hypot(st.x - p.x, st.y - p.y) < 24) {
        st.x = -9999;
        ctx.village.res.SAT += 1;
        ctx.sound.playPickup();
        ctx.particles.spawnFloatingText('Nhặt được cục sắt trời · +1 sắt', p.x, p.y - 50, '#c8d0e8', 11);
      }
    }
    this.skyStones = this.skyStones.filter((st) => st.x > -9000);
  }

  render(g: CanvasRenderingContext2D, isVisible: (x: number, y: number, r: number) => boolean, assets?: GameAssets): void {
    const snap = (q: number) => Math.round(q / 2) * 2;
    for (const m of this.meteors) {
      const k = Math.min(1, m.t / 1.1);
      g.fillStyle = `rgba(255, 90, 40, ${0.15 + k * 0.25})`;
      g.beginPath();
      g.ellipse(m.x, m.y, 70 * (1.2 - k * 0.2), 35 * (1.2 - k * 0.2), 0, 0, Math.PI * 2);
      g.fill();
      // G6 fx-pixelfx: sao bang roi = sheet fire/meteor (6 khung) — cau lua
      // co duoi that thay cho 10 o vuong. Sheet tu roi trong khung (dau di
      // tu tren-phai xuong diem cham dat = pivot), ve them doan truot
      // (1-k)*120 phai + (1-k)*180 tren de vet roi dai nhu ban cu.
      const sheet: SpriteSheetMeta | undefined = assets?.vfxSheets.meteorFall;
      if (sheet && GameAssets.isReady(sheet.img)) {
        const frame = Math.min(5, Math.floor(k * 6));
        GameAssets.drawSheetFramePivot(g, sheet, frame, m.x + (1 - k) * 120, m.y - (1 - k) * 180, 0, 160);
      } else {
        // fallback khi chua co assets: vet da roi bang o vuong nhu cu
        const sx = m.x + (1 - k) * 260;
        const sy = m.y - (1 - k) * 420;
        for (let i = 0; i < 10; i++) {
          g.fillStyle = i < 2 ? '#fff0c0' : i < 5 ? '#ffb040' : '#c84020';
          g.fillRect(snap(sx + i * 6), snap(sy - i * 10), 6 - Math.floor(i / 3), 6 - Math.floor(i / 3));
        }
        g.fillStyle = '#ffffff';
        g.fillRect(snap(sx) - 1, snap(sy) - 1, 4, 4);
        g.fillStyle = '#ffd27a';
        g.fillRect(snap(sx + 18) + 2, snap(sy - 30) - 2, 2, 2);
        g.fillRect(snap(sx + 30) - 2, snap(sy - 50) + 2, 2, 2);
      }
    }
    for (const st of this.skyStones) {
      if (!isVisible(st.x, st.y, 20)) continue;
      g.fillStyle = '#2a2a34';
      g.fillRect(snap(st.x) - 6, snap(st.y) - 6, 12, 8);
      g.fillStyle = '#8a90b8';
      g.fillRect(snap(st.x) - 4, snap(st.y) - 6, 4, 2);
      g.fillStyle = '#ff8040';
      g.fillRect(snap(st.x) + 2, snap(st.y) - 4, 2, 2);
      g.fillStyle = '#14141e';
      g.fillRect(snap(st.x) - 2, snap(st.y) - 4, 1, 6); // vet nut doc than da
      g.fillRect(snap(st.x) + 1, snap(st.y) - 2, 1, 4);
      g.fillStyle = '#ffffff';
      g.fillRect(snap(st.x) - 4, snap(st.y) - 6, 1, 1); // diem sang kim loai
      g.fillStyle = '#a85a2a';
      g.fillRect(snap(st.x) + 4, snap(st.y), 2, 2); // gieng o mep da
    }
  }
}

export interface Spout {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export class Waterspout {
  private spout: Spout | null = null;
  private rolled = false;
  private hurt = 0;

  get active(): boolean {
    return this.spout !== null;
  }

  reset(): void {
    this.spout = null;
    this.rolled = false;
    this.hurt = 0;
  }

  update(dt: number, ctx: SkyCtx): void {
    const d = ctx.delta;
    if (!d) return;
    const p = ctx.player;
    const storm = ctx.storm;
    if (storm > 0.75 && !this.spout && !this.rolled) {
      this.rolled = true;
      if (Math.random() < 0.35) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.spout = { x: p.x - side * 700, y: p.y + (Math.random() - 0.5) * 300, vx: side * 70, vy: (Math.random() - 0.5) * 30, t: 0 };
        ctx.addShake(5);
        ctx.ui.showEventBanner('🌪️ Vòi rồng! Cột nước xoáy đang quét ngang qua, tránh xa ra!', 4500);
      }
    }
    if (storm < 0.3) this.rolled = false;
    const sp = this.spout;
    if (!sp) return;
    sp.t += dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt + Math.sin(sp.t * 0.9) * 20 * dt;
    const R = 90;
    for (const z of ctx.zombieGrid.queryInto(sp.x, sp.y, R + 20, ctx.scratch)) {
      if (z.isDead || z.type === ZombieType.BOSS) continue;
      if (Math.hypot(z.x - sp.x, z.y - sp.y) > R) continue;
      const a = Math.atan2(z.y - sp.y, z.x - sp.x) + 1.2;
      z.takeDamage(70 * dt * 3, a, 900);
      if (z.isDead) ctx.onZombieKilled(z);
    }
    const pd = Math.hypot(p.x - sp.x, p.y - sp.y);
    if (pd < R && !p.isDead) {
      const a = Math.atan2(p.y - sp.y, p.x - sp.x) + 1.3;
      p.x += Math.cos(a) * 160 * dt;
      p.y += Math.sin(a) * 160 * dt;
      this.hurt += dt;
      if (this.hurt > 0.5) {
        this.hurt = 0;
        if (p.takeDamage(4)) ctx.setLastHitBy('vòi rồng');
      }
    }
    for (const b of ctx.terrain.barricades) {
      if (b.bamboo && !b.isDestroyed && Math.hypot(b.x + b.width / 2 - sp.x, b.y + b.height / 2 - sp.y) < R) b.isDestroyed = true;
    }
    for (const t of ctx.village.traps) if (Math.hypot(t.x - sp.x, t.y - sp.y) < R && t.kind !== 'AO_CA') t.life -= dt * 20;
    if (sp.t > 20 || ctx.storm < 0.4) this.spout = null;
  }

  render(g: CanvasRenderingContext2D, isVisible: (x: number, y: number, r: number) => boolean): void {
    const sp = this.spout;
    if (!sp || !isVisible(sp.x, sp.y, 300)) return;
    // a twisting column of grey water and spray, wide at the cloud and narrow at the ground
    for (let h = 0; h < 260; h += 4) {
      const k = h / 260;
      const w = 18 + k * k * 90;
      const twist = Math.sin(sp.t * 6 - h * 0.06) * (8 + k * 20);
      const x = Math.round((sp.x + twist - w / 2) / 2) * 2;
      const y = Math.round((sp.y - h) / 2) * 2;
      g.globalAlpha = 0.35 + 0.25 * Math.sin(h * 0.3 + sp.t * 9);
      g.fillStyle = h % 12 < 6 ? '#8a98a0' : '#5e6a72';
      g.fillRect(x, y, Math.round(w / 2) * 2, 4);
    }
    g.globalAlpha = 0.6;
    g.fillStyle = '#c8d4dc';
    for (let i = 0; i < 16; i++) {
      const a = sp.t * 5 + i;
      g.fillRect(Math.round((sp.x + Math.cos(a) * (40 + i * 3)) / 2) * 2, Math.round((sp.y - 6 + Math.sin(a) * 14) / 2) * 2, 2, 2);
    }
    g.globalAlpha = 1;
  }
}
