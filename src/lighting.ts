import { TerrainManager } from './terrain';
import { Zombie } from './zombie';
import { ZombieType, WeatherType, WallProp } from './types';
import { Bullet } from './bullet';
import { Camera, SCENE_MUL } from './camera';
import { MathUtils } from './math';
import { snapWorldPx } from './palette';

export interface FlashBurst {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface WeatherDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  /** P5: lop mua arena 0 = xa, 1 = giua, 2 = gan (chi RAIN dung) */
  layer: number;
}

export class LightingSystem {
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightSprite: HTMLCanvasElement;
  private glowAmber: HTMLCanvasElement;
  private glowCyan: HTMLCanvasElement;
  private glowCrimson: HTMLCanvasElement;
  private nearbyWalls: WallProp[] = [];
  private coneHits: number[] = [];
  // H8 5.1: cache gradient den pin thay vi tao moi moi khung. Gradient khong
  // gan voi canvas nao nen dung lai an toan; luot raycast luong tu tam theo
  // luoi 16px (lech toi da ~11px, khong nhin thay vi vung giua gan nhu trang
  // dac) de van dung lai khi nguoi choi dung yen/di cham.
  private flashGradFlat: CanvasGradient | null = null;
  private flashGrad: CanvasGradient | null = null;
  private flashGradKey = '';
  private dustMotes: { x: number; y: number; vx: number; vy: number; r: number }[] = [];
  enabled: boolean = true;
  /** Alpha of the darkness layer; driven by the day/night cycle. */
  ambientDarkness: number = 0.56;
  /** GĐ4: hệ số tầm nhìn đêm của người chơi (Ấn Sáng ×1.2). */
  playerLightMult: number = 1;
  /** RGB of the darkness layer */
  ambientColor: [number, number, number] = [4, 7, 14];
  shadowsEnabled: boolean = true;
  weatherEnabled: boolean = true;
  /** A#15: giam chop sang — flash thanh tint nhe thay vi sang choang. */
  reduceFlash: boolean = false;

  private bursts: FlashBurst[] = [];
  private weatherParticles: WeatherDrop[] = [];
  private weatherType: WeatherType = 'ASH';
  private lightningFlashAlpha: number = 0;
  private nextThunderTimer: number = 14;

  constructor() {
    this.lightCanvas = document.createElement('canvas');
    const ctx = this.lightCanvas.getContext('2d');
    if (!ctx) throw new Error('Could not create lighting context');
    this.lightCtx = ctx;

    // Pre-bake reusable 128x128 radial light & colored bloom sprites once (0 per-frame gradients!)
    const bakeGlow = (c0: string, c1: string) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const gctx = c.getContext('2d');
      if (gctx) {
        const grad = gctx.createRadialGradient(64, 64, 2, 64, 64, 64);
        grad.addColorStop(0, c0);
        grad.addColorStop(0.45, c1);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        gctx.fillStyle = grad;
        gctx.fillRect(0, 0, 128, 128);
      }
      return c;
    };

    this.lightSprite = bakeGlow('rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, 0.45)');
    this.glowAmber = bakeGlow('rgba(255, 184, 0, 0.85)', 'rgba(255, 94, 58, 0.35)');
    this.glowCyan = bakeGlow('rgba(45, 226, 230, 0.85)', 'rgba(14, 165, 233, 0.32)');
    this.glowCrimson = bakeGlow('rgba(255, 59, 92, 0.78)', 'rgba(185, 28, 28, 0.28)');

    for (let i = 0; i < 28; i++) {
      this.dustMotes.push({
        x: Math.random() * 2400,
        y: Math.random() * 1800,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        r: 1.1 + Math.random() * 1.4,
      });
    }

    this.initWeather('ASH');
  }

  initWeather(type: WeatherType) {
    this.weatherType = type;
    this.weatherParticles = [];
    const count = type === 'RAIN' ? 95 : 55;
    for (let i = 0; i < count; i++) {
      this.weatherParticles.push(this.createWeatherParticle(type));
    }
  }

  /** No drifting particles or arena thunder (river maps draw their own weather) */
  clearWeather() {
    this.weatherType = 'ASH';
    this.weatherParticles = [];
  }

  private createWeatherParticle(type: WeatherType): WeatherDrop {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 800;
    if (type === 'RAIN') {
      // P5: 3 lop mua arena — xa nho/mo/cham, giua vua, gan to/sang/nhanh.
      const r = Math.random();
      const layer = r < 1 / 3 ? 0 : r < 2 / 3 ? 1 : 2;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        vx: -140,
        vy: layer === 0 ? 620 + Math.random() * 80 : layer === 1 ? 700 + Math.random() * 90 : 790 + Math.random() * 70,
        size: layer === 0 ? 12 + Math.random() * 2 : layer === 1 ? 14 + Math.random() * 3 : 17 + Math.random() * 3,
        alpha: layer === 0 ? 0.2 + Math.random() * 0.1 : layer === 1 ? 0.28 + Math.random() * 0.1 : 0.35 + Math.random() * 0.1,
        layer,
      };
    } else if (type === 'SPORES') {
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 24,
        vy: -14 - Math.random() * 18,
        size: 1.8 + Math.random() * 2.5,
        alpha: 0.25 + Math.random() * 0.35,
        layer: 1,
      };
    } else {
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 15 + Math.random() * 25,
        vy: -22 - Math.random() * 25,
        size: 1.5 + Math.random() * 2.2,
        alpha: 0.25 + Math.random() * 0.45,
        layer: 1,
      };
    }
  }

  resize(width: number, height: number) {
    // Stepped half-virtual resolution for crisp pixel-art light shadows,
    // cap o muc viewHeight 324: 405 cho 360x202 px thi cap ve 288x162
    // (bot ~46% so pixel lop toi), 270/324 giu nguyen nhu cu.
    this.lightCanvas.width = Math.max(160, Math.min(288, Math.floor(width * 0.5)));
    this.lightCanvas.height = Math.max(90, Math.min(162, Math.floor(height * 0.5)));
    this.lightCtx.imageSmoothingEnabled = false;
  }

  addFlash(x: number, y: number, radius: number = 220) {
    // A#15 reduceFlash: burst chi la tint nhe (alpha 0,25) thay vi chop trang.
    this.bursts.push({ x, y, radius, alpha: this.reduceFlash ? 0.25 : 1.0 });
  }

  update(dt: number, viewW: number = 1280, viewH: number = 800) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].alpha -= dt * 4.5;
      if (this.bursts[i].alpha <= 0) this.bursts.splice(i, 1);
    }

    if (this.lightningFlashAlpha > 0) {
      this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dt * 2.4);
    }

    if (this.weatherEnabled) {
      if (this.weatherType === 'RAIN') {
        this.nextThunderTimer -= dt;
        if (this.nextThunderTimer <= 0) {
          this.nextThunderTimer = 12 + Math.random() * 14;
          // A#15 reduceFlash: set chi lam toi bot di mot chut thay vi chop sang.
          this.lightningFlashAlpha = this.reduceFlash ? 0.08 : 0.38;
        }
      }

      for (const p of this.weatherParticles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < -30) p.x = viewW + 20;
        if (p.x > viewW + 30) p.x = -20;
        if (p.y < -30) p.y = viewH + 20;
        if (p.y > viewH + 30) p.y = -20;
      }

      for (const m of this.dustMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x < 40) m.x = 2360;
        if (m.x > 2360) m.x = 40;
        if (m.y < 40) m.y = 1760;
        if (m.y > 1760) m.y = 40;
      }
    }
  }

  render(
    mainCtx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camera: Camera,
    player: { x: number; y: number; aimAngle: number; muzzleFlashTimer: number; isDead: boolean },
    terrain: TerrainManager,
    zombies: Zombie[],
    bullets: Bullet[],
    bossActive: boolean = false,
    campfires: { x: number; y: number }[] = [],
    /** Small warm lights such as lit house windows */
    smallLights: { x: number; y: number }[] = []
  ) {
    if (this.enabled) {
      const lw = this.lightCanvas.width;
      const lh = this.lightCanvas.height;
      const lctx = this.lightCtx;
      const scaleX = lw / viewportW;
      const scaleY = lh / viewportH;

      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);

      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      const [ar, ag, ab] = this.ambientColor;
      lctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${this.ambientDarkness.toFixed(3)})`;
      lctx.fillRect(0, 0, lw, lh);

      lctx.scale(scaleX, scaleY);
      const effScale = camera.getVirtualScale();
      const camSnapX = Math.round(camera.x * effScale);
      const camSnapY = Math.round(camera.y * effScale);
      lctx.translate(Math.round(viewportW * 0.5) - camSnapX, Math.round(viewportH * 0.5) - camSnapY);
      lctx.scale(effScale, effScale);
      lctx.globalCompositeOperation = 'destination-out';

      if (!player.isDead) {
        this.punchRadialLight(lctx, player.x, player.y, 230 * this.playerLightMult, 0.92);
        if (this.ambientDarkness > 0.22) this.renderFlashlightCone(lctx, player.x, player.y, player.aimAngle, terrain.walls, camera);

        if (player.muzzleFlashTimer > 0) {
          this.punchRadialLight(
            lctx,
            player.x + Math.cos(player.aimAngle) * 32,
            player.y + Math.sin(player.aimAngle) * 32,
            235,
            1.0
          );
        }
      }

      if (!terrain.delta) this.punchRadialLight(lctx, terrain.worldWidth / 2, terrain.worldHeight / 2, 240, 0.45);

      for (const f of terrain.fireZones) {
        if (camera.isVisible(f.x, f.y, f.radius * 2.1 + 40)) {
          const fl = this.flick(f.x, f.y, performance.now(), 1.6);
          this.punchRadialLight(lctx, f.x, f.y, f.radius * 2.1 * fl, Math.min(1, f.duration) * 0.9 * fl);
        }
      }

      for (const s of smallLights) {
        if (camera.isVisible(s.x, s.y, 80)) {
          const fl = this.flick(s.x, s.y, performance.now(), 0.8);
          this.punchRadialLight(lctx, s.x, s.y, 62 * fl, 0.55 * fl);
        }
      }

      for (const c of campfires) {
        if (camera.isVisible(c.x, c.y, 170)) {
          const flk = 152 + Math.sin(performance.now() * 0.012 + c.x) * 14;
          this.punchRadialLight(lctx, c.x, c.y - 8, flk, 0.88 * this.flick(c.x, c.y, performance.now(), 1.2));
        }
      }

      for (const s of terrain.orbitalStrikes) {
        if (camera.isVisible(s.x, s.y, s.radius * 1.5 + 40)) this.punchRadialLight(lctx, s.x, s.y, s.radius * 1.5, 0.85);
      }

      for (const p of terrain.shockPylons) {
        if (camera.isVisible(p.x, p.y, 320)) this.punchRadialLight(lctx, p.x, p.y, p.flashTimer > 0 ? 280 : 95, p.flashTimer > 0 ? 1.0 : 0.45);
      }

      for (const t of terrain.turrets) {
        if (camera.isVisible(t.x, t.y, 225)) this.punchRadialLight(lctx, t.x, t.y, t.muzzleFlashTimer > 0 ? 185 : 105, 0.58);
      }

      for (const b of terrain.barrels) {
        if (!b.isExploded && camera.isVisible(b.x, b.y, 90)) {
          this.punchRadialLight(lctx, b.x, b.y, 70, 0.44);
        }
      }

      for (const z of zombies) {
        if (z.isDead || !camera.isVisible(z.x, z.y, 90)) continue;
        if (z.type === ZombieType.EXPLODER || z.type === ZombieType.SPITTER || z.type === ZombieType.SUMMONER) {
          this.punchRadialLight(lctx, z.x, z.y, 75, 0.48);
        } else if (z.type === ZombieType.WISP) {
          this.punchRadialLight(lctx, z.x, z.y, 85, 0.55);
        } else if (z.type === ZombieType.BOSS) {
          this.punchRadialLight(lctx, z.x, z.y, 150, 0.72);
        } else if (z.type !== ZombieType.STALKER || Math.hypot(player.x - z.x, player.y - z.y) <= 230) {
          this.punchRadialLight(lctx, z.x, z.y, 58, 0.3);
        }
      }

      let bulletLights = 0;
      for (const b of bullets) {
        if (!b.isDead && camera.isVisible(b.x, b.y, 60)) {
          this.punchRadialLight(lctx, b.x, b.y, b.isFlame ? 95 : 58, b.isFlame ? 0.72 : 0.45);
          if (++bulletLights >= 22) break;
        }
      }

      for (const burst of this.bursts) {
        this.punchRadialLight(lctx, burst.x, burst.y, burst.radius, burst.alpha);
      }

      lctx.globalAlpha = 1.0;
      lctx.restore();

      mainCtx.save();
      // Light falls off softly (bilinear) on the river maps; arenas keep the stepped look
      mainCtx.imageSmoothingEnabled = !!terrain.delta;
      mainCtx.drawImage(this.lightCanvas, 0, 0, viewportW, viewportH);
      mainCtx.imageSmoothingEnabled = false;

      // PASS 2: 2026 Additive Volumetric Light Spill & Dust Motes inside Flashlight Cone
      camera.applyTransform(mainCtx);
      mainCtx.globalCompositeOperation = 'lighter';

      // only once it is dark enough to need the torch: by day it is just a haze over the scene
      if (!player.isDead && this.ambientDarkness > 0.22) {
        // Warm torch glow: layered wedges so the cone edge falls off softly instead of cutting the screen in half
        mainCtx.save();
        mainCtx.translate(player.x, player.y);
        mainCtx.rotate(player.aimAngle);
        mainCtx.fillStyle = '#ffb040';
        const wedge = (half: number, alpha: number) => {
          mainCtx.globalAlpha = alpha;
          mainCtx.beginPath();
          mainCtx.moveTo(0, 0);
          mainCtx.arc(0, 0, 640, -half, half);
          mainCtx.closePath();
          mainCtx.fill();
        };
        wedge(0.4, 0.03);
        wedge(0.28, 0.035);
        wedge(0.16, 0.035);
        mainCtx.restore();

        if (this.weatherEnabled) {
          mainCtx.fillStyle = '#ffe2b0'; // warm dust in the torch beam
          for (let i = 0; i < this.dustMotes.length; i++) {
            const m = this.dustMotes[i];
            const dx = m.x - player.x;
            const dy = m.y - player.y;
            const dSq = dx * dx + dy * dy;
            if (dSq > 640 * 640 || dSq < 900) continue;
            let diff = Math.atan2(dy, dx) - player.aimAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < 0.62) {
              mainCtx.globalAlpha = 0.35 * (1 - Math.sqrt(dSq) / 640);
              mainCtx.fillRect(m.x, m.y, m.r * 1.4, m.r * 1.4);
            }
          }
        }

        if (player.muzzleFlashTimer > 0) {
          mainCtx.globalAlpha = 0.42;
          mainCtx.drawImage(
            this.glowAmber,
            player.x + Math.cos(player.aimAngle) * 32 - 110,
            player.y + Math.sin(player.aimAngle) * 32 - 110,
            220,
            220
          );
        }
      }

      for (const f of terrain.fireZones) {
        if (!camera.isVisible(f.x, f.y, f.radius * 1.5 + 40)) continue;
        mainCtx.globalAlpha = Math.min(1, f.duration) * 0.24;
        const r = f.radius * 1.5;
        mainCtx.drawImage(this.glowAmber, f.x - r, f.y - r, r * 2, r * 2);
      }

      // Warm window/lantern spill stays warm against the cold night grade
      const warmth = Math.min(1, this.ambientDarkness * 1.6);
      for (const s of smallLights) {
        if (!camera.isVisible(s.x, s.y, 80)) continue;
        mainCtx.globalAlpha = 0.22 * warmth * this.flick(s.x, s.y, performance.now(), 0.8);
        mainCtx.drawImage(this.glowAmber, s.x - 46, s.y - 46, 92, 92);
      }
      for (const c of campfires) {
        if (!camera.isVisible(c.x, c.y, 150)) continue;
        const pulse = 115 + Math.sin(performance.now() * 0.014 + c.x) * 12;
        mainCtx.globalAlpha = 0.18 + 0.3 * warmth;
        mainCtx.drawImage(this.glowAmber, c.x - pulse, c.y - 8 - pulse, pulse * 2, pulse * 2);
      }

      for (const p of terrain.shockPylons) {
        if (!camera.isVisible(p.x, p.y, 120)) continue;
        mainCtx.globalAlpha = p.flashTimer > 0 ? 0.55 : p.cooldown <= 0 ? 0.2 : 0.06;
        const r = p.flashTimer > 0 ? 180 : 85;
        mainCtx.drawImage(this.glowCyan, p.x - r, p.y - r, r * 2, r * 2);
      }

      for (const b of terrain.barrels) {
        if (!b.isExploded && camera.isVisible(b.x, b.y, 70)) {
          mainCtx.globalAlpha = 0.16;
          const r = 52;
          mainCtx.drawImage(b.variant === 'CRYO' ? this.glowCyan : this.glowAmber, b.x - r, b.y - r, r * 2, r * 2);
        }
      }

      for (const burst of this.bursts) {
        mainCtx.globalAlpha = burst.alpha * 0.45;
        const r = burst.radius * 1.1;
        mainCtx.drawImage(this.glowAmber, burst.x - r, burst.y - r, r * 2, r * 2);
      }

      if (bossActive) {
        for (const z of zombies) {
          if (!z.isDead && z.type === ZombieType.BOSS) {
            mainCtx.globalAlpha = 0.28;
            mainCtx.drawImage(this.glowCrimson, z.x - 135, z.y - 135, 270, 270);
          }
        }
      }

      camera.restoreTransform(mainCtx);
      mainCtx.restore();
    }

    // Weather particles overlay in screen space
    if (this.weatherEnabled) {
      this.renderWeather(mainCtx, viewportW, viewportH, bossActive);
    }
  }

  private renderFlashlightCone(
    lctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    aimAngle: number,
    walls: WallProp[],
    camera: Camera
  ) {
    const coneLen = 780;
    const halfAngle = 0.62;

    if (!this.shadowsEnabled) {
      lctx.save();
      lctx.translate(px, py);
      lctx.rotate(aimAngle);
      if (!this.flashGradFlat) {
        this.flashGradFlat = lctx.createRadialGradient(0, 0, 20, 0, 0, coneLen);
        // Audit-scene2x 4a: gradient doc DAN theo khoang cach (truoc phang
        // 0,86 den 0,65 roi moi tat -> vet sang doc phang tren nuoc dem).
        // Ban dau thu (0,3->0,88; 0,6->0,5) qua nhe: trong khung hinh chi
        // toi r~0,35 nen vet gan nhu khong doi. Doc manh hon: r=0,25
        // (195px, tam quai truoc mat) con 0,55; r=0,4 con 0,25; gan hero
        // (r<0,12) van 0,9-1,0 de soi ro hero + quai gan.
        this.flashGradFlat.addColorStop(0, 'rgba(255, 255, 255, 1)');
        this.flashGradFlat.addColorStop(0.12, 'rgba(255, 255, 255, 0.9)');
        this.flashGradFlat.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
        this.flashGradFlat.addColorStop(0.4, 'rgba(255, 255, 255, 0.25)');
        this.flashGradFlat.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      const coneGrad = this.flashGradFlat;
      lctx.fillStyle = coneGrad;
      // Layered bands: the beam fades out toward its edges instead of ending in a hard line
      const band = (half: number, alpha: number) => {
        lctx.save();
        lctx.globalAlpha = alpha;
        lctx.beginPath();
        lctx.moveTo(0, 0);
        lctx.arc(0, 0, coneLen, -half, half);
        lctx.closePath();
        lctx.fill();
        lctx.restore();
      };
      // Audit-scene2x 4a: giam alpha 3 band (0,55/0,45/0,4 -> 0,45/0,35/0,3)
      // de loi chum (noi 3 band chong nhau) khong choi gat nuoc xa.
      band(halfAngle, 0.45);
      band(halfAngle * 0.7, 0.35);
      band(halfAngle * 0.4, 0.3);
      lctx.restore();
      return;
    }

    // Raycasted 2D visibility shadow polygon clipped to solid walls (skip low North railing parapet)
    this.nearbyWalls.length = 0;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.isParapet) continue;
      if (camera.isVisible(w.x + w.width * 0.5, w.y + w.height * 0.5, Math.max(w.width, w.height) * 0.6 + 80)) {
        this.nearbyWalls.push(w);
      }
    }

    // Audit 6.5: zoom 405 khung rong ~2,25x dien tich so voi 270 nen nearbyWalls
    // tang theo — giam tia 42 -> 28 o muc nay (3 band noi suy lai tu bang tia nay).
    const rayCount = camera.virtualHeight >= 405 * SCENE_MUL ? 28 : 42;
    const flashKey = Math.round(px / 16) + ':' + Math.round(py / 16);
    if (!this.flashGrad || this.flashGradKey !== flashKey) {
      const gx = Math.round(px / 16) * 16;
      const gy = Math.round(py / 16) * 16;
      this.flashGrad = lctx.createRadialGradient(gx, gy, 20, gx, gy, coneLen);
      // Audit-scene2x 4a: nhu flashGradFlat — doc dan theo khoang cach.
      this.flashGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      this.flashGrad.addColorStop(0.12, 'rgba(255, 255, 255, 0.9)');
      this.flashGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
      this.flashGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.25)');
      this.flashGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      this.flashGradKey = flashKey;
    }
    const coneGrad = this.flashGrad;

    // Raycast 1 lan o goc rong nhat, 2 band hep noi suy khoang cach tu bang do:
    // truoc day moi band raycast lai toan bo tuong (3x so tia). Hinh non giu
    // nguyen vi cac tia cua band hep deu nam trong goc cua band rong.
    const hits = this.coneHits;
    hits.length = 0;
    for (let i = 0; i <= rayCount; i++) {
      const angle = aimAngle - halfAngle + (i / rayCount) * (halfAngle * 2);
      const ex = px + Math.cos(angle) * coneLen;
      const ey = py + Math.sin(angle) * coneLen;
      let bestT = 1.0;
      for (let wi = 0; wi < this.nearbyWalls.length; wi++) {
        const w = this.nearbyWalls[wi];
        const hit = MathUtils.segmentIntersectsRect(px, py, ex, ey, w.x, w.y, w.width, w.height);
        if (hit && hit.t < bestT) {
          bestT = hit.t;
        }
      }
      hits.push(bestT);
    }
    const hitAt = (angle: number): number => {
      const pos = ((angle - (aimAngle - halfAngle)) / (halfAngle * 2)) * rayCount;
      const i0 = Math.max(0, Math.min(rayCount - 1, Math.floor(pos)));
      const f = Math.max(0, Math.min(1, pos - i0));
      return hits[i0] * (1 - f) + hits[i0 + 1] * f;
    };
    // Layered bands: each pass punches the dark a little less far toward the edge, so the beam
    // fades out softly at its rim instead of cutting the screen into a lit half and a dark half
    lctx.save();
    lctx.fillStyle = coneGrad;
    const band = (half: number, alpha: number) => {
      lctx.save();
      lctx.globalAlpha = alpha;
      lctx.beginPath();
      lctx.moveTo(px, py);
      for (let i = 0; i <= rayCount; i++) {
        const angle = aimAngle - half + (i / rayCount) * (half * 2);
        const bestT = hitAt(angle);
        const ex = px + Math.cos(angle) * coneLen;
        const ey = py + Math.sin(angle) * coneLen;
        // Let flashlight illuminate slightly past wall surface (+14px) so concrete top edges remain visible!
        const hx = px + (ex - px) * Math.min(1, bestT + 0.024);
        const hy = py + (ey - py) * Math.min(1, bestT + 0.024);
        lctx.lineTo(hx, hy);
      }
      lctx.closePath();
      lctx.fill();
      lctx.restore();
    };
    // Audit-scene2x 4a: giam alpha 3 band nhu duong flat (0,55/0,45/0,4 ->
    // 0,45/0,35/0,3) de loi chum khong choi gat nuoc xa.
    band(halfAngle, 0.45);
    band(halfAngle * 0.7, 0.35);
    band(halfAngle * 0.4, 0.3);
    lctx.restore();
  }

  private renderWeather(ctx: CanvasRenderingContext2D, w: number, h: number, bossActive: boolean) {
    ctx.save();
    if (this.weatherType === 'RAIN') {
      for (let i = 0; i < this.weatherParticles.length; i++) {
        const p = this.weatherParticles[i];
        // P5: 3 lop mua arena — xa nho/mo/cham, giua vua, gan to/sang/nhanh.
        const len = p.layer === 2 ? 5 : p.layer === 1 ? 4 : 3;
        const wdt = p.layer === 2 ? 2 : 1;
        ctx.fillStyle = `rgba(208, 228, 247, ${p.alpha})`;
        const px = Math.round(p.x);
        const py = Math.round(p.y);
        ctx.fillRect(px, py, wdt, len);
        ctx.fillRect(px - 1, py + len, wdt, len);
      }

      if (this.lightningFlashAlpha > 0) {
        ctx.fillStyle = `rgba(208, 228, 247, ${this.lightningFlashAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      const color =
        this.weatherType === 'SPORES'
          ? '#6ba644'
          : this.weatherType === 'SPARKS'
            ? '#5fa8c9'
            : '#ff7b3b';
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.44;
      for (let i = 0; i < this.weatherParticles.length; i++) {
        const p = this.weatherParticles[i];
        ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(p.size * 0.6)), Math.max(1, Math.round(p.size * 0.6)));
      }
    }

    if (bossActive) {
      const pulse = 0.04 + 0.04 * Math.sin(performance.now() * 0.006);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  /** Nhap nhay lua/den: 0.86..1.0, moi den mot pha theo vi tri (2 tan so le nhau de khong nhap dong bo). */
  private flick(x: number, y: number, now: number, rate: number = 1): number {
    return 0.93 + 0.07 * Math.sin(now * 0.011 * rate + x * 0.37) * Math.sin(now * 0.007 * rate + y * 0.53);
  }

  private punchRadialLight(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, strength: number) {
    const r = snapWorldPx(radius);
    ctx.globalAlpha = Math.max(0, Math.min(1, strength));
    ctx.drawImage(this.lightSprite, snapWorldPx(x) - r, snapWorldPx(y) - r, r * 2, r * 2);
  }
}
