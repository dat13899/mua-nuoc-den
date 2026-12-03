// Đuốc tre ném tay (phím U): bay theo vòng cung, tắt xèo khi rơi xuống nước,
// không thì cắm xuống đất cháy 28 s — vừa là điểm sáng (chậm Người Chìm, dịu
// nỗi sợ, xua ma lai), vừa là mồi nhử khi bạn đang núp: ném xa thì cả bầy
// quay đầu về phía ánh lửa.
//
// Owns the torch list. Everything a torch can touch — resources, the river,
// chemistry (dry grass / oil catch), the weather (rain eats a torch 3x
// faster), the hidden state — arrives through TorchCtx, built by Game where
// the torch is thrown or ticked. The render takes the darkness level, the
// run clock and a visibility test so it stays a pure draw of its own state.

import type { Player } from './player';
import { haloSprite } from './sprite_kit';
import { GameAssets, type GameAssets as GameAssetsT } from './assets';
import type { Village } from './village';
import type { DeltaWorld } from './delta_world';
import type { ChemistryGrid } from './chemistry';
import type { Wildlife } from './wildlife';
import type { Weather } from './weather';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';
import type { Narrator } from './narrator';

export interface Torch {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  life: number;
  landed: boolean;
}

export interface TorchCtx {
  player: Player;
  village: Village;
  delta: DeltaWorld | null;
  chemistry: ChemistryGrid;
  wildlife: Wildlife;
  weather: Weather;
  particles: ParticleSystem;
  sound: SoundManager;
  narrator: Narrator;
  /** Whether the player is currently hidden (a far torch redirects the horde). */
  hidden: boolean;
  /** Where the torch is aimed (mouse world position, or ahead of the player). */
  aimTarget: () => { x: number; y: number };
  /** A landed torch far away while hidden pulls the horde toward it. */
  onLandedRedirect: (x: number, y: number) => void;
  /** The set of light points changed (a torch landed or burnt out). */
  onLightsChanged: () => void;
}

export class TorchSystem {
  torches: Torch[] = [];

  get count(): number {
    return this.torches.length;
  }

  reset(): void {
    this.torches = [];
  }

  /** Light points for the lighting pass: landed torches, flame ~18 above the stake. */ // mapscale step 3: duoc cao hon
  landedPoints(): { x: number; y: number }[] {
    return this.torches.filter((t) => t.landed).map((t) => ({ x: t.x, y: t.y - 18 }));
  }

  /** True when any torch (flying or landed) is within r of the point. */
  near(x: number, y: number, r: number): boolean {
    for (const t of this.torches) if (Math.hypot(t.x - x, t.y - y) < r) return true;
    return false;
  }

  throwTorch(ctx: TorchCtx): void {
    const p = ctx.player;
    const r = ctx.village.res;
    if (p.isDead) return;
    if (r.TRE < 1 || r.DAU < 1) {
      ctx.particles.spawnFloatingText('Bó đuốc cần 1 tre và 1 dầu', p.x, p.y - 40, '#f87171', 12);
      return;
    }
    r.TRE--;
    r.DAU--;
    const m = ctx.aimTarget();
    let dx = m.x - p.x;
    let dy = m.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 380) {
      dx *= 380 / d;
      dy *= 380 / d;
    }
    this.torches.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, tx: p.x + dx, ty: p.y + dy, t: 0, life: 28, landed: false });
    ctx.sound.playFlame();
    ctx.narrator.say('TORCH');
  }

  update(dt: number, ctx: TorchCtx): void {
    if (!this.torches.length) return;
    const d = ctx.delta;
    let changed = false;
    for (const t of this.torches) {
      if (!t.landed) {
        t.t += dt / 0.55;
        const k = Math.min(1, t.t);
        t.x = t.sx + (t.tx - t.sx) * k;
        t.y = t.sy + (t.ty - t.sy) * k;
        if (k < 1) continue;
        t.landed = true;
        changed = true;
        if (d && d.depthAt(t.x, t.y) > 0.01) {
          // Into the river: a hiss and it's gone
          t.life = 0;
          ctx.wildlife.splash(t.x, t.y, false);
          ctx.particles.spawnFloatingText('Xèo...', t.x, t.y - 30, '#9fc8e8', 11);
          ctx.narrator.say('TORCH_WATER');
          continue;
        }
        // Lands burning: dry grass and spilled oil catch
        ctx.chemistry.igniteAt(t.x, t.y, 34, 3);
        // Thrown well away while you're hidden, it pulls the drowned toward it instead of you
        if (ctx.hidden && Math.hypot(t.x - ctx.player.x, t.y - ctx.player.y) > 200) {
          ctx.onLandedRedirect(t.x, t.y);
        }
        continue;
      }
      // Rain eats a torch three times faster
      t.life -= dt * (ctx.weather.intensity > 0.5 ? 3 : 1);
      if (t.life <= 0) changed = true;
    }
    this.torches = this.torches.filter((t) => !t.landed || t.life > 0);
    if (changed) ctx.onLightsChanged();
  }

  render(g: CanvasRenderingContext2D, darkness: number, runClock: number, isVisible: (x: number, y: number, r: number) => boolean, assets?: GameAssetsT): void {
    for (const t of this.torches) {
      if (!isVisible(t.x, t.y, 80)) continue;
      const lift = t.landed ? 0 : Math.sin(Math.min(1, t.t) * Math.PI) * 90;
      const bx = Math.round(t.x / 2) * 2;
      const by = Math.round((t.y - lift) / 2) * 2;
      const fl = 0.7 + 0.3 * Math.sin(runClock * 17 + t.x) * Math.sin(runClock * 6.1);
      const dying = t.landed && t.life < 5 ? t.life / 5 : 1;
      if (darkness > 0.15) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        // Audit 6.3: gradient moi duoc moi khung -> sprite bake san
        const rad = 70 * dying;
        g.globalAlpha = fl * Math.min(1, darkness * 1.6);
        g.drawImage(haloSprite('torch', 128, [[0, 'rgba(255,170,70,0.4)'], [1, 'rgba(255,90,20,0)']]), bx - rad, by - 20 - rad, rad * 2, rad * 2); // mapscale step 3: quang theo ngon lua cao
        g.globalAlpha = 1;
        g.restore();
      }
      if (t.landed) {
        // a bamboo stake leaning in the mud, oil rag on top
        g.fillStyle = '#6a4a22';
        g.fillRect(bx - 1, by - 16, 3, 16); // mapscale step 3: coc duoc 12->16
        g.fillRect(bx - 2, by - 2, 3, 2);
        g.fillStyle = '#3a2a18';
        g.fillRect(bx - 4, by - 22, 8, 6); // mapscale step 3: gie dau 6x4->8x6
      } else {
        // tumbling end over end
        const a = t.t * 14;
        g.fillStyle = '#6a4a22';
        for (let i = -3; i <= 3; i++) g.fillRect(Math.round((bx + Math.cos(a) * i * 2) / 2) * 2, Math.round((by - 10 + Math.sin(a) * i * 2) / 2) * 2, 2, 2);
      }
      const fy = t.landed ? by - 24 : by - 10; // mapscale step 3: lua cam cao hon
      const h = Math.max(2, Math.round(((8 + fl * 5) * dying) / 2) * 2); // mapscale step 3: ngon lua to hon
      // G6 fx-pixelfx (THU): ngon lua = sheet fire/torch (8 khung, chay theo
      // runClock) thay cho 3 o chu nhat chong nhau; halo + coc duoc GIU.
      // Neu khong co assets thi ve lai 3 o nhu cu.
      const tSheet = assets?.vfxSheets.torchFlame;
      if (tSheet && GameAssets.isReady(tSheet.img)) {
        const frame = Math.floor(runClock * 12 + t.x) % 8;
        const w = 12 * dying;
        g.save();
        g.globalAlpha = Math.min(1, 0.65 + fl * 0.35);
        GameAssets.drawSheetFramePivot(g, tSheet, frame, bx, fy, 0, w);
        g.restore();
      } else {
        g.fillStyle = '#e8501a';
        g.fillRect(bx - 3, fy - h + 2, 8, h);
        g.fillStyle = '#ffb030';
        g.fillRect(bx - 1, fy - h + 5, 3, Math.max(2, h - 5));
        g.fillStyle = '#fff2b0';
        g.fillRect(bx - 1, fy, 3, 2);
      }
    }
  }
}
