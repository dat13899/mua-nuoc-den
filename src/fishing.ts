// Câu cá: cast a line from the bank, wait for a bite, reel it in.
//
// Owns the bobber state (`cast`) and whether the cast was made from the pier
// at night (`nightSpot`, the rare-catch spot). Everything the catch can touch
// — the player, the river, the spawner, the pantry of materials, charms,
// deeds — arrives through FishingCtx, built by Game at the two places that
// need the full context (reel-in and the per-frame update). Finding a cast
// spot only needs the player and the river, so `castSpot(player, delta)` is
// a small standalone query Game also uses for prompts and other bank jobs.

import { Zombie } from './zombie';
import { ZombieType } from './types';
import type { Player } from './player';
import type { DeltaWorld } from './delta_world';
import type { WaveSpawner } from './spawner';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';
import type { UIController } from './ui';
import type { Village } from './village';
import type { Wildlife } from './wildlife';
import { AIM_HEIGHT } from './types';

export interface FishingCast {
  x: number;
  y: number;
  t: number;
  biteAt: number;
  bite: boolean;
}

export interface FishingCtx {
  player: Player;
  delta: DeltaWorld | null;
  isNight: boolean;
  nightNumber: number;
  /** Night the fisherman's special bait runs out (nightNumber < baitUntil). */
  baitUntil: number;
  /** Floating raft of rau muống: fish gather under it. */
  raft: { x: number; y: number } | null;
  spawner: WaveSpawner;
  zombies: Zombie[];
  wildlife: Wildlife;
  village: Village;
  particles: ParticleSystem;
  sound: SoundManager;
  ui: UIController;
  giveCharm: (source: string) => void;
  addDeeds: (n: number) => void;
  addShake: (intensity: number, duration: number) => void;
}

export class FishingSystem {
  /** The live bobber, or null when no line is in the water. */
  cast: FishingCast | null = null;
  /** Điểm câu cá đêm ở bến: câu ở đầu bến ban đêm thì cá hiếm hơn, thỉnh thoảng dính đồ lạ. */
  private nightSpot = false;

  get isFishing(): boolean {
    return this.cast !== null;
  }

  get bite(): boolean {
    return this.cast?.bite ?? false;
  }

  reset(): void {
    this.cast = null;
    this.nightSpot = false;
  }

  castSpot(player: Player, delta: DeltaWorld | null): { x: number; y: number } | null {
    if (!delta || player.inSkiff) return null;
    if (delta.depthAt(player.x, player.y) > 0.02) return null;
    for (const dist of [70, 100, 130]) {
      const x = player.x + Math.cos(player.aimAngle) * dist;
      const y = player.y + Math.sin(player.aimAngle) * dist;
      if (delta.depthAt(x, y) > 0.04) return { x, y };
    }
    return null;
  }

  /** Drop the line at a spot found by castSpot. `atPier` marks a night pier cast. */
  startCast(spot: { x: number; y: number }, atPier: boolean, isNight: boolean): void {
    this.cast = { x: Math.round(spot.x / 2) * 2, y: Math.round(spot.y / 2) * 2, t: 0, biteAt: 2 + Math.random() * 4, bite: false };
    this.nightSpot = isNight && atPier;
  }

  reelIn(ctx: FishingCtx): void {
    const f = this.cast;
    if (!f) return;
    this.cast = null;
    if (!f.bite) {
      ctx.particles.spawnFloatingText('Thu cần', ctx.player.x, ctx.player.y - 36, '#94a3b8', 11);
      return;
    }
    const r = Math.random();
    ctx.sound.playPickup();
    if (this.nightSpot && ctx.isNight) {
      // Điểm câu đêm ở bến: cá hiếm đáng tiền hơn, thỉnh thoảng dính đồ lạ
      this.nightSpot = false;
      if (r < 0.15) ctx.giveCharm('Câu đêm ở bến dính một thứ lạ');
      else if (r < 0.3) {
        for (const w of ctx.player.weapons) w.addReserveAmmo(Math.max(4, Math.round(w.config.magazineSize / 2)));
        ctx.particles.spawnFloatingText('Câu dính hộp đạn cũ còn nguyên! Mỗi súng thêm nửa băng', f.x, f.y - 30, '#f0d890', 13);
      } else if (r < 0.8) {
        ctx.player.cash += 80;
        ctx.particles.spawnFloatingText('Cá tra dầu đêm! Bán được $80', f.x, f.y - 30, '#c8a0f0', 13);
      } else {
        const z = new Zombie(ctx.spawner.nextZombieId++, f.x, f.y, ZombieType.WALKER, 1);
        z.emergeTimer = 1.2;
        ctx.zombies.push(z);
        ctx.wildlife.splash(f.x, f.y, true);
        ctx.particles.spawnFloatingText('Có bàn tay níu dây câu!', f.x, f.y - 30, '#ff8a7a', 14);
      }
      return;
    }
    if (ctx.isNight) {
      // Night fishing: mutated catch worth far more, but sometimes something else bites back
      // Vong 7 — moi cau cua lao ngu phu: cau dem dinh ca hiem gap doi ca tuan da hoc
      const baited = ctx.nightNumber < ctx.baitUntil;
      const deep = !!ctx.delta && ctx.delta.depthAt(f.x, f.y) > 0.3;
      if (baited && deep && r < 0.35) {
        // Vong 8 — ca tra dau khong lo duoi song sau: chi dinh khi dang co moi cau dac biet cua lao ngu phu
        ctx.player.cash += 200;
        ctx.addDeeds(1);
        ctx.sound.playAchievement();
        ctx.ui.showEventBanner('🐟 CÁ TRA DẦU KHỔNG LỒ! Mồi lão ngư phủ dụ được con cá tra dầu to bằng chiếc xuồng dưới sông sâu — bán được $200, cả làng có bữa cá no nê (+1 công đức).', 6000);
        ctx.particles.spawnFloatingText('Cá tra dầu khổng lồ! Bán được $200', f.x, f.y - 30, '#ffd060', 14);
        return;
      }
      if (r < 0.1) ctx.giveCharm('Đêm câu dính một thứ lạ');
      else if (r < (baited ? 0.9 : 0.45)) {
        ctx.player.cash += 45;
        ctx.particles.spawnFloatingText(baited ? 'Cá dị dạng ba mắt! Mồi lão ngư phủ hiệu nghiệm — bán được $45' : 'Cá dị dạng ba mắt! Bán được $45', f.x, f.y - 30, '#c8a0f0', 13);
      } else {
        const z = new Zombie(ctx.spawner.nextZombieId++, f.x, f.y, ZombieType.WALKER, 1);
        z.emergeTimer = 1.2;
        ctx.zombies.push(z);
        const a = Math.atan2(f.y - ctx.player.y, f.x - ctx.player.x);
        ctx.player.x += Math.cos(a) * 24;
        ctx.player.y += Math.sin(a) * 24;
        ctx.addShake(6, 0.2);
        ctx.particles.spawnFloatingText('Có bàn tay níu dây câu!', f.x, f.y - 30, '#ff8a7a', 14);
      }
      return;
    }
    // Vong 15 — ca tu duoi be rau muong nen cau gan be de dinh hon
    const nearRaft = !!ctx.raft && Math.hypot(f.x - ctx.raft.x, f.y - ctx.raft.y) < 260;
    if (r < 0.05) {
      ctx.giveCharm('Câu dính một thứ lạ');
    } else if (r < (nearRaft ? 0.85 : 0.55)) {
      const kind = Math.random() < 0.5 ? 'Cá lóc' : Math.random() < 0.5 ? 'Cá rô' : 'Cá trê';
      ctx.player.cash += 15;
      ctx.particles.spawnFloatingText(`${kind}! Bán được $15` + (nearRaft ? ' (cá tụ dưới bè rau muống)' : ''), f.x, f.y - 30, '#9fe8a8', 13);
    } else if (r < 0.75) {
      ctx.village.res.SAT++;
      ctx.particles.spawnFloatingText('Vớt được miếng sắt rỉ', f.x, f.y - 30, '#c8c8d0', 12);
    } else if (r < 0.9) {
      ctx.village.res.DAU++;
      ctx.particles.spawnFloatingText('Vớt được can dầu trôi', f.x, f.y - 30, '#a8b8e0', 12);
    } else {
      ctx.village.res.DUA++;
      ctx.particles.spawnFloatingText('Trái dừa trôi ngang, vớt luôn', f.x, f.y - 30, '#a8d878', 12);
    }
    ctx.particles.spawnBloodSpurt(f.x, f.y, -Math.PI / 2, 6, false);
  }

  update(dt: number, moving: boolean, ctx: FishingCtx): void {
    const f = this.cast;
    if (!f) return;
    if (moving || ctx.player.isDead) {
      this.cast = null;
      this.nightSpot = false;
      return;
    }
    f.t += dt;
    if (!f.bite && f.t >= f.biteAt) {
      f.bite = true;
      ctx.sound.playClickSplash();
      ctx.particles.spawnFloatingText('Cá cắn câu! Bấm E', f.x, f.y - 34, '#ffe08a', 13);
    } else if (f.bite && f.t > f.biteAt + 0.8) {
      this.cast = null;
      ctx.particles.spawnFloatingText('Cá sổng mất rồi', f.x, f.y - 34, '#94a3b8', 12);
    }
  }

  /** Sagging line + ripples + bobber, drawn in world space after the depth queue. */
  renderLine(ctx: CanvasRenderingContext2D, player: Player, runClock: number): void {
    const f = this.cast;
    if (!f) return;
    const hx = player.x + Math.cos(player.aimAngle) * 14;
    const hy = player.y - AIM_HEIGHT;
    const dip = f.bite ? 4 : Math.round(Math.sin(runClock * 3) * 1) * 2;
    // Sagging line
    ctx.fillStyle = 'rgba(230, 230, 220, 0.7)';
    for (let k = 0; k <= 16; k++) {
      const u = k / 16;
      const lx = hx + (f.x - hx) * u;
      const ly = hy + (f.y - 4 - hy) * u + Math.sin(u * Math.PI) * 18;
      ctx.fillRect(Math.round(lx / 2) * 2, Math.round(ly / 2) * 2, 2, 2);
    }
    // Ripples and the red-and-white bobber
    ctx.fillStyle = 'rgba(220, 236, 240, 0.5)';
    const rr = 6 + ((runClock * 10) % 10) * 2;
    ctx.fillRect(f.x - rr, f.y, rr * 2, 2);
    ctx.fillStyle = '#f0f0e8';
    ctx.fillRect(f.x - 2, f.y - 6 + dip, 4, 4);
    ctx.fillStyle = '#d83a2a';
    ctx.fillRect(f.x - 2, f.y - 10 + dip, 4, 4);
    if (f.bite) {
      ctx.fillStyle = '#ffe08a';
      ctx.fillRect(f.x - 1, f.y - 28, 2, 10);
      ctx.fillRect(f.x - 1, f.y - 16, 2, 2);
    }
  }
}
