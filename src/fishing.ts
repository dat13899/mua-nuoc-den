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
  /** Dang o minigame giu can: bam E khi kim vao vung xanh, 2 lan thi dinh ca. */
  reel: boolean;
  reelHits: number;
  reelT: number;
}

/** Vung xanh cua minigame giu can (kim = 0,5 + 0,45*sin(reelT*3,5)). */
export const REEL_GREEN: [number, number] = [0.3, 0.7];
/** So lan bam E dung nhip can de dinh ca. */
export const REEL_HITS_TO_LAND = 2;
/** Qua 5 giay giu can khong xong thi ca song. */
export const REEL_TIMEOUT = 5;

export function reelTension(reelT: number): number {
  return 0.5 + 0.45 * Math.sin(reelT * 3.5);
}

export function reelTensionInGreen(reelT: number): boolean {
  const t = reelTension(reelT);
  return t >= REEL_GREEN[0] && t <= REEL_GREEN[1];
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
  addShake: (intensity: number) => void;
  /** Them ca vao kho bep (pantry.CA) — cau duoc ca that, khong chi ban lay tien. */
  addFish: (n: number) => void;
  /** Goi khi dinh duoc 1 con ca (de tinh tien do nho viec FISH). */
  onCatch: () => void;
}

export class FishingSystem {
  /** The live bobber, or null when no line is in the water. */
  cast: FishingCast | null = null;
  /** Điểm câu cá đêm ở bến: câu ở đầu bến ban đêm thì cá hiếm hơn, thỉnh thoảng dính đồ lạ. */
  private nightSpot = false;
  /** IDEA-BRIDGE — cau go ra ben xong: cau o ben can nhanh hon + de dinh do la hon. */
  private bridgeSpot = false;

  get isFishing(): boolean {
    return this.cast !== null;
  }

  get bite(): boolean {
    return this.cast?.bite ?? false;
  }

  get reeling(): boolean {
    return this.cast?.reel ?? false;
  }

  reset(): void {
    this.cast = null;
    this.nightSpot = false;
    this.bridgeSpot = false;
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

  /** Drop the line at a spot found by castSpot. `atPier` marks a night pier cast.
   *  Y tuong 2 (mua): mua to (rainLevel > 0,3) ca can nhanh hon — thoi gian
   *  cho can x0,7 (trung binh 4s -> 2,8s). IDEA-BRIDGE: cau xong thi cau o
   *  ben can nhanh them x0,7 nua (ke ca ban ngay). Y tuong 8 (suong som):
   *  suong som day thi ca cung can nhanh x0,7 (cong don voi mua + cau). */
  startCast(spot: { x: number; y: number }, atPier: boolean, isNight: boolean, rainLevel = 0, bridgeDone = false, foggy = false): void {
    const biteMul = (rainLevel > 0.3 ? 0.7 : 1) * (bridgeDone && atPier ? 0.7 : 1) * (foggy ? 0.7 : 1);
    this.cast = { x: Math.round(spot.x / 2) * 2, y: Math.round(spot.y / 2) * 2, t: 0, biteAt: (2 + Math.random() * 4) * biteMul, bite: false, reel: false, reelHits: 0, reelT: 0 };
    this.nightSpot = isNight && atPier;
    this.bridgeSpot = bridgeDone && atPier;
  }

  reelIn(ctx: FishingCtx): void {
    const f = this.cast;
    if (!f) return;
    if (!f.bite) {
      this.cast = null;
      ctx.particles.spawnFloatingText('Thu cần', ctx.player.x, ctx.player.y - 36, '#94a3b8', 11);
      return;
    }
    // Minigame giu can: lan bam E dau tien chuyen sang giai doan giu can,
    // cac lan sau chi tinh khi kim cang dang o vung xanh — bam sai nhip la song.
    if (!f.reel) {
      f.reel = true;
      f.reelHits = 0;
      f.reelT = 0;
      ctx.particles.spawnFloatingText('Cá giãy mạnh! Bấm E khi kim vào vùng xanh (2 lần)', f.x, f.y - 34, '#ffe08a', 13);
      return;
    }
    if (!reelTensionInGreen(f.reelT)) {
      this.cast = null;
      ctx.particles.spawnFloatingText('Giật sai nhịp — cá sổng mất rồi', f.x, f.y - 34, '#94a3b8', 12);
      return;
    }
    f.reelHits++;
    if (f.reelHits < REEL_HITS_TO_LAND) {
      ctx.particles.spawnFloatingText(`Giữ cần! Còn ${REEL_HITS_TO_LAND - f.reelHits} nhịp nữa`, f.x, f.y - 34, '#ffe08a', 13);
      return;
    }
    this.cast = null;
    const r = Math.random();
    ctx.sound.playPickup();
    if (this.nightSpot && ctx.isNight) {
      // Điểm câu đêm ở bến: cá hiếm đáng tiền hơn, thỉnh thoảng dính đồ lạ.
      // IDEA-BRIDGE: cầu xong thì dễ dính đồ lạ hơn (15% -> 25%).
      const charmChance = this.bridgeSpot ? 0.25 : 0.15;
      this.nightSpot = false;
      this.bridgeSpot = false;
      if (r < charmChance) ctx.giveCharm('Câu đêm ở bến dính một thứ lạ');
      else if (r < 0.3) {
        // Huong C phase 3: dan chung — tong nua bang moi sung, cong 1 lan.
        const fishAmmo = ctx.player.weapons.reduce((s, w) => s + Math.max(4, Math.round(w.config.magazineSize / 2)), 0);
        ctx.player.addCommonAmmo(fishAmmo);
        ctx.particles.spawnFloatingText(`Câu dính hộp đạn cũ còn nguyên! +${fishAmmo} đạn thường`, f.x, f.y - 30, '#f0d890', 13);
      } else if (r < 0.8) {
        ctx.player.cash += 80;
        ctx.addFish(3);
        ctx.onCatch();
        ctx.particles.spawnFloatingText('Cá tra dầu đêm! 3 con về bếp, bán được $80', f.x, f.y - 30, '#c8a0f0', 13);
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
        ctx.addFish(3);
        ctx.onCatch();
        ctx.addDeeds(1);
        // C#3/C#4: ca hiem khung lo la phan thuong lon — arpeggio dai.
        ctx.sound.playQuestReward();
        ctx.ui.showEventBanner('🐟 CÁ TRA DẦU KHỔNG LỒ! Mồi lão ngư phủ dụ được con cá tra dầu to bằng chiếc xuồng dưới sông sâu — 3 con về bếp, bán được $200, cả làng có bữa cá no nê (+1 công đức).', 6000);
        ctx.particles.spawnFloatingText('Cá tra dầu khổng lồ! 3 con về bếp, bán được $200', f.x, f.y - 30, '#ffd060', 14);
        return;
      }
      if (r < 0.1) ctx.giveCharm('Đêm câu dính một thứ lạ');
      else if (r < (baited ? 0.9 : 0.45)) {
        ctx.player.cash += 45;
        ctx.addFish(3);
        ctx.onCatch();
        ctx.particles.spawnFloatingText(baited ? 'Cá dị dạng ba mắt! 3 con về bếp, bán được $45' : 'Cá dị dạng ba mắt! 3 con về bếp, bán được $45', f.x, f.y - 30, '#c8a0f0', 13);
      } else {
        const z = new Zombie(ctx.spawner.nextZombieId++, f.x, f.y, ZombieType.WALKER, 1);
        z.emergeTimer = 1.2;
        ctx.zombies.push(z);
        const a = Math.atan2(f.y - ctx.player.y, f.x - ctx.player.x);
        ctx.player.x += Math.cos(a) * 24;
        ctx.player.y += Math.sin(a) * 24;
        ctx.addShake(6);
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
      const n = 1 + (Math.random() < 0.5 ? 1 : 0);
      ctx.addFish(n);
      ctx.onCatch();
      ctx.particles.spawnFloatingText(`${kind}! Được ${n} con, đem về bếp nấu ăn` + (nearRaft ? ' (cá tụ dưới bè rau muống)' : ''), f.x, f.y - 30, '#9fe8a8', 13);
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
      this.bridgeSpot = false;
      return;
    }
    f.t += dt;
    if (f.reel) {
      // Minigame giu can: qua thoi gian ma khong bam du 2 nhip dung thi ca song.
      f.reelT += dt;
      if (f.reelT > REEL_TIMEOUT) {
        this.cast = null;
        ctx.particles.spawnFloatingText('Giữ cần lâu quá — cá sổng mất rồi', f.x, f.y - 34, '#94a3b8', 12);
      }
      return;
    }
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
    if (f.bite && !f.reel) {
      ctx.fillStyle = '#ffe08a';
      ctx.fillRect(f.x - 1, f.y - 28, 2, 10);
      ctx.fillRect(f.x - 1, f.y - 16, 2, 2);
    }
    if (f.reel) {
      // Thanh cang luc: vung xanh o giua, kim trang dao qua lai theo reelT.
      const bw = 44;
      const bx = f.x - bw / 2;
      const by = f.y - 34;
      ctx.fillStyle = 'rgba(10, 14, 20, 0.75)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 10);
      ctx.fillStyle = '#3a7a3a';
      ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = '#7ae07a';
      ctx.fillRect(bx + Math.round(bw * REEL_GREEN[0]), by, Math.round(bw * (REEL_GREEN[1] - REEL_GREEN[0])), 6);
      const needle = bx + Math.round(bw * reelTension(f.reelT));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(needle - 1, by - 2, 2, 10);
      ctx.fillStyle = '#ffe08a';
      ctx.fillRect(bx, by + 10, Math.round(bw * (f.reelHits / REEL_HITS_TO_LAND)), 2);
    }
  }
}
