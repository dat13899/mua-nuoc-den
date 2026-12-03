import { MathUtils } from './math';
import { LightningArc, BeamEffect, Vec2 } from './types';
import { GameAssets } from './assets';
import { getSmokeSprite } from './atmosphere';
import { drawPixelLine, snapWorldPx } from './palette';

export interface SpriteVfx {
  x: number;
  y: number;
  size: number;
  age: number;
  duration: number;
  kind: 'explosion' | 'toxic' | 'cryo' | 'bless' | 'curse' | 'hitSpark' | 'critHit' | 'poof' | 'dirt' | 'ripples' | 'meteorImpact' | 'collect';
  /** G3: tri hoan truoc khi hieu ung bat dau chay khung (curse cho 0,5s sau bless) */
  delay?: number;
  /** G1 fx-pixelfx: huong xoay cua hieu ung (radian) — hit spark bay theo huong dan */
  angle?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
  isDead: boolean;
  /** G3 A317: hat khoi — ve bang sprite khoi mem (getSmokeSprite) thay fillRect vuong */
  smoke?: boolean;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

export interface ShellCasing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  life: number;
  color: string;
}

export interface FloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  vy: number;
  alpha: number;
  decay: number;
  // H8 2.1: giay cho truoc khi chu hien (xep hang theo cum neo).
  delay: number;
  /** A419: tuoi (s) ke tu khi chu hien — de pop scale 1,3->1 trong 0,1s dau. */
  age: number;
  color: string;
  fontSize: number;
  /** A#8: 'dmg' = so sat thuong (hien ngay, khong xep hang); 'event' = chu su kien (xep hang 0,75s). */
  channel?: 'event' | 'dmg';
}

export interface BloodDecal {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
}

export interface RagdollDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  radius: number;
  color: string;
  secondaryColor: string;
  kind: 'CORPSE' | 'LIMB' | 'ICE_SHARD';
  life: number;
  maxLife: number;
  smearDist: number;
}

export class ParticleSystem {
  particles: Particle[] = [];
  shockwaves: ShockwaveRing[] = [];
  lightningArcs: LightningArc[] = [];
  beams: BeamEffect[] = [];
  spriteVfx: SpriteVfx[] = [];
  casings: ShellCasing[] = [];
  /** Set by the game on river maps: true if a resting casing at this spot drops into water (it then sinks) */
  casingSinks: ((x: number, y: number) => boolean) | null = null;
  /** River maps: the drowned bleed silt-thick river water, not blood */
  riverBlood = false;
  floatingTexts: FloatingText[] = [];
  bloodDecals: BloodDecal[] = [];
  ragdolls: RagdollDebris[] = [];
  maxDecals: number = 550;
  maxCasings: number = 140;
  maxRagdolls: number = 48;
  private decalCanvas: HTMLCanvasElement | null = null;
  private decalCtx: CanvasRenderingContext2D | null = null;

  private nextTextId: number = 1;

  private worldW: number;
  private worldH: number;

  constructor(worldWidth: number = 2400, worldHeight: number = 1800) {
    this.worldW = worldWidth;
    this.worldH = worldHeight;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      // half resolution: decals only ever show at virtual-pixel size (1 px = 2 world units)
      c.width = Math.ceil(worldWidth / 2);
      c.height = Math.ceil(worldHeight / 2);
      const dctx = c.getContext('2d');
      if (dctx) {
        dctx.scale(0.5, 0.5);
        this.decalCanvas = c;
        this.decalCtx = dctx;
      }
    }
  }

  update(dt: number) {
    if (this.particles.length > 340) {
      this.particles.splice(0, this.particles.length - 340);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = Math.exp(-4.5 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.alpha -= p.decay * dt;
      if (p.alpha <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius = MathUtils.lerp(s.radius, s.maxRadius, 1 - Math.exp(-12 * dt));
      s.alpha -= dt * 2.8;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].alpha -= dt * 5.2;
      if (this.lightningArcs[i].alpha <= 0) this.lightningArcs.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].alpha -= dt * 4.5;
      if (this.beams[i].alpha <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.spriteVfx.length - 1; i >= 0; i--) {
      this.spriteVfx[i].age += dt;
      if (this.spriteVfx[i].age >= this.spriteVfx[i].duration) {
        this.spriteVfx.splice(i, 1);
      }
    }

    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      const drag = Math.exp(-9 * dt);
      c.vx *= drag;
      c.vy *= drag;
      c.angle += c.spin * dt;
      c.spin *= drag;
      c.life -= dt;
      if (c.life <= 0 || (this.casingSinks && Math.abs(c.vx) + Math.abs(c.vy) < 30 && this.casingSinks(c.x, c.y))) this.casings.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      // H8 2.1: chu chua toi luot thi dung yen, an (alpha 0); het delay moi
      // hien len (alpha = 1) va bat dau troi/mo dan nhu cu.
      if (t.delay > 0) {
        t.delay -= dt;
        if (t.delay <= 0) t.alpha = 1.0;
        continue;
      }
      t.age += dt;
      t.y += t.vy * dt;
      t.alpha -= t.decay * dt;
      if (t.alpha <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const r = this.ragdolls[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.ragdolls.splice(i, 1);
        continue;
      }
      const prevX = r.x;
      const prevY = r.y;
      r.x += r.vx * dt;
      r.y += r.vy * dt;

      // Perimeter wall bounce (world size, 45px margin)
      if (r.x < 45) {
        r.x = 45;
        r.vx = Math.abs(r.vx) * 0.55;
      } else if (r.x > this.worldW - 45) {
        r.x = this.worldW - 45;
        r.vx = -Math.abs(r.vx) * 0.55;
      }
      if (r.y < 45) {
        r.y = 45;
        r.vy = Math.abs(r.vy) * 0.55;
      } else if (r.y > this.worldH - 45) {
        r.y = this.worldH - 45;
        r.vy = -Math.abs(r.vy) * 0.55;
      }

      const speed = Math.hypot(r.vx, r.vy);
      if (speed > 45 && r.kind !== 'ICE_SHARD') {
        r.smearDist += speed * dt;
        if (r.smearDist >= 11) {
          r.smearDist = 0;
          if (this.decalCtx) {
            this.decalCtx.save();
            this.decalCtx.globalAlpha = 0.42;
            this.decalCtx.strokeStyle = r.secondaryColor;
            this.decalCtx.lineWidth = r.kind === 'CORPSE' ? r.radius * 0.9 : r.radius * 0.55;
            this.decalCtx.lineCap = 'round';
            this.decalCtx.beginPath();
            this.decalCtx.moveTo(prevX, prevY);
            this.decalCtx.lineTo(r.x, r.y);
            this.decalCtx.stroke();
            this.decalCtx.restore();
          }
        }
      }

      const drag = Math.exp(-5.4 * dt);
      r.vx *= drag;
      r.vy *= drag;
      r.angle += r.angularVel * dt;
      r.angularVel *= drag;
    }
  }

  spawnRagdollExplosion(
    x: number,
    y: number,
    hitAngle: number,
    force: number,
    bodyColor: string,
    isFrozen: boolean = false,
    isToxic: boolean = false,
    lowGravity: boolean = false
  ) {
    const bloodColor = isFrozen ? '#7dd3fc' : isToxic ? '#365314' : '#650d15';
    const gravBoost = lowGravity ? 1.85 : 1.0;

    if (this.ragdolls.length >= this.maxRagdolls) {
      this.ragdolls.splice(0, 3);
    }

    // Main sliding corpse/torso
    const baseSpeed = Math.min(720, Math.max(190, force)) * gravBoost;
    this.ragdolls.push({
      x,
      y,
      vx: Math.cos(hitAngle) * baseSpeed,
      vy: Math.sin(hitAngle) * baseSpeed,
      angle: hitAngle,
      angularVel: MathUtils.randomRange(-14, 14),
      radius: 10,
      color: isFrozen ? '#38bdf8' : bodyColor,
      secondaryColor: bloodColor,
      kind: isFrozen ? 'ICE_SHARD' : 'CORPSE',
      life: lowGravity ? 3.2 : 2.1,
      maxLife: lowGravity ? 3.2 : 2.1,
      smearDist: 0,
    });

    // Severed limbs / ice shards
    const count = isFrozen ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const a = hitAngle + MathUtils.randomRange(-1.1, 1.1);
      const spd = baseSpeed * MathUtils.randomRange(0.75, 1.35);
      this.ragdolls.push({
        x: x + Math.cos(a) * 6,
        y: y + Math.sin(a) * 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        angle: a,
        angularVel: MathUtils.randomRange(-22, 22),
        radius: isFrozen ? 5.5 : 4.8,
        color: isFrozen ? '#bae6fd' : bodyColor,
        secondaryColor: bloodColor,
        kind: isFrozen ? 'ICE_SHARD' : 'LIMB',
        life: 1.6,
        maxLife: 1.6,
        smearDist: 0,
      });
    }
  }

  spawnBeam(x1: number, y1: number, x2: number, y2: number, color: string = '#e879f9', width: number = 8) {
    this.beams.push({ x1, y1, x2, y2, color, alpha: 1.0, width });
  }

  // G7 fx-pixelfx (THU): beam railgun ve bang sheet arcane-beam (tim/vang)
  // thay cho pixel line. Sheet keo dai theo do dai tia, cao = width*6
  // (than tia ~1/7 chieu cao khung). Cac beam khac (set xich, laser thap,
  // tia mong) van dung spawnBeam + pixel line nhu cu.
  spawnSheetBeam(x1: number, y1: number, x2: number, y2: number, sheet: 'beam' | 'beamGold', width: number = 8) {
    this.beams.push({ x1, y1, x2, y2, color: sheet === 'beamGold' ? '#fde047' : '#e879f9', alpha: 1.0, width, sheet });
  }

  /** Small ring of foam where something breaks the water surface */
  spawnSplash(x: number, y: number, radius: number = 44) {
    // G5 fx-pixelfx: vong nho (r <= 120: quai troi len, bat ran, xi hoi) dung
    // sheet pixelfx water/ripples (6 khung ~0,5s, vong tron dong tam + bot).
    // Vong lon (chuong rung 900 world) GIU vong cham tay — sheet ripples
    // chi co 136px, keo len 1800 world se vo nat.
    if (radius <= 120) {
      this.spriteVfx.push({ x, y, size: radius * 2, age: 0, duration: 0.5, kind: 'ripples' });
      return;
    }
    this.shockwaves.push({ x, y, radius: 6, maxRadius: radius, color: '#b9d6c4', alpha: 0.9 });
  }

  spawnCryoBurst(x: number, y: number, radius: number = 190) {
    this.spriteVfx.push({ x, y, size: radius * 1.9, age: 0, duration: 0.64, kind: 'cryo' });
    this.shockwaves.push({
      x,
      y,
      radius: 16,
      maxRadius: radius,
      color: '#38bdf8',
      alpha: 0.95,
    });

    // G4 fx-pixelfx: bo 38 hat bang vuong tu code — sheet cryo pixelfx
    // (16 khung) + shockwave + vet bang tren dat da du; hat vuong lam
    // hieu ung roi rac, khong dong bo voi sheet.
    this.addBloodDecal(x, y, radius * 0.6, 'rgba(56, 189, 248, 0.25)');
  }

  spawnLightningArc(x1: number, y1: number, x2: number, y2: number, color: string = '#22d3ee') {
    const segments = 6;
    const points: Vec2[] = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * Math.min(28, len * 0.22);
      points.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter,
      });
    }
    points.push({ x: x2, y: y2 });
    this.lightningArcs.push({ points, alpha: 1.0, color });
  }

  spawnShellCasing(x: number, y: number, gunAngle: number, color: string = '#eab308') {
    const ejectAngle = gunAngle + Math.PI / 2 + MathUtils.randomRange(-0.4, 0.4);
    const speed = MathUtils.randomRange(90, 170);
    this.casings.push({
      x,
      y,
      vx: Math.cos(ejectAngle) * speed,
      vy: Math.sin(ejectAngle) * speed,
      angle: Math.random() * Math.PI * 2,
      spin: MathUtils.randomRange(-16, 16),
      life: 6.0,
      color,
    });
    if (this.casings.length > this.maxCasings) this.casings.shift();
  }

  spawnBloodSpurt(x: number, y: number, angle: number, count: number = 10, isGreen: boolean = false) {
    const river = this.riverBlood && !isGreen;
    const baseColor = river ? '#5a6a48' : isGreen ? '#22c55e' : '#dc2626';
    const darkColor = river ? '#2a3020' : isGreen ? '#15803d' : '#7f1d1d';

    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.1;
      const speed = MathUtils.randomRange(70, 290);
      const finalAngle = angle + spread;

      this.particles.push({
        x,
        y,
        vx: Math.cos(finalAngle) * speed,
        vy: Math.sin(finalAngle) * speed,
        radius: MathUtils.randomRange(1.8, 4.5),
        color: river && Math.random() < 0.3 ? '#c8dce0' : Math.random() > 0.45 ? baseColor : darkColor,
        alpha: 1.0,
        decay: MathUtils.randomRange(1.0, 2.0),
        isDead: false,
      });

      if (Math.random() < 0.42) {
        this.addBloodDecal(
          x + Math.cos(finalAngle) * (speed * 0.11),
          y + Math.sin(finalAngle) * (speed * 0.11),
          MathUtils.randomRange(3.5, 9.5),
          darkColor
        );
      }
    }
  }

  /** Tia lua vang khi dan trung dich / dap vo do kim loai: nho, sang, bay nhanh, tan trong <1 s. */
  spawnSparks(x: number, y: number, count: number = 8) {
    const colors = ['#ffd27a', '#fff0c0', '#ffb040', '#ece4d2'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = MathUtils.randomRange(120, 420);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: MathUtils.randomRange(1.2, 2.6),
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1.0,
        decay: MathUtils.randomRange(1.8, 3.2),
        isDead: false,
      });
    }
  }

  /** G1 fx-pixelfx: tia lua khi dan trung dich — sheet pixelfx impacts/hit-spark
      (16 khung, 0,53s) bay theo huong dan; trung hiem dung impacts/crit-hit
      (14 khung, 0,47s, lon hon). Thay cho spawnSparks tron khong huong o 2 diem
      trung dan (dan thuong + beam railgun). spawnSparks giu nguyen cho tia lua
      tron khong huong (phao, giet quai, dap do). */
  // G6 fx-pixelfx: sao bang cham dat — vung lua + khoi bung len
  // (sheet fire/meteor pha impact, 10 khung ~0,83s, neo diem cham dat).
  // Logic sat thuong/dot co/dung da GIU nguyen trong sky_events.ts.
  spawnMeteorImpact(x: number, y: number): void {
    this.spriteVfx.push({ x, y, size: 160, age: 0, duration: 0.83, kind: 'meteorImpact' });
  }

  // G8 fx-pixelfx: nhat do lap lanh — tia sang vang bung len tu vi tri mon do
  // (sheet pickups/collect-burst, 10 khung ~0,83s, neo tam duoi).
  // Am thanh + chu noi GIU nguyen.
  spawnCollect(x: number, y: number): void {
    this.spriteVfx.push({ x, y, size: 96, age: 0, duration: 0.83, kind: 'collect' });
  }

  // G3 fx-pixelfx: quai chet tan bien — dam khoi xam trang boc len tu xac
  // (sheet spawn/poof, 10 khung ~0,83s, neo chan). Ragdoll + mau + decal GIU.
  spawnPoof(x: number, y: number): void {
    this.spriteVfx.push({ x, y, size: 72, age: 0, duration: 0.83, kind: 'poof' });
  }

  // G3 fx-pixelfx: quai troi len khoi dat kho — dat da + khoi bung len
  // (sheet explosions/dirt-explosion, 9 khung ~0,75s, neo chan).
  // Chi cho dat kho; choi len khoi nuoc/giếng van dung splash nhu cu.
  spawnDirtBurst(x: number, y: number): void {
    this.spriteVfx.push({ x, y, size: 120, age: 0, duration: 0.75, kind: 'dirt' });
  }

  spawnHitSpark(x: number, y: number, angle: number, isCrit: boolean = false) {
    if (isCrit) {
      this.spriteVfx.push({ x, y, size: 96, age: 0, duration: 0.47, kind: 'critHit', angle });
    } else {
      this.spriteVfx.push({ x, y, size: 52, age: 0, duration: 0.53, kind: 'hitSpark', angle });
    }
  }

  /** Bot khi noi len khi Nguoi Chim chet duoi nuoc: tron nho, xanh nhat, bay len roi vo. */
  spawnBubbles(x: number, y: number, count: number = 8) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 14,
        vy: -MathUtils.randomRange(28, 70),
        radius: MathUtils.randomRange(1.5, 3.2),
        color: Math.random() < 0.5 ? '#bfe8f0' : '#d8f4f8',
        alpha: 0.75,
        decay: MathUtils.randomRange(1.1, 1.8),
        isDead: false,
      });
    }
  }

  /** Khoi xam boc len khi ha dich (nhat la no): to, cham, lan roi tan.
   * G3 A317: hat khoi ve bang sprite mem (smoke: true), khong con fillRect vuong. */
  spawnSmokePuff(x: number, y: number, count: number = 6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = MathUtils.randomRange(12, 55);
      this.particles.push({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 22,
        radius: MathUtils.randomRange(8, 18),
        color: '#6a6a62',
        alpha: 0.5,
        decay: MathUtils.randomRange(0.5, 0.9),
        isDead: false,
        smoke: true,
      });
    }
  }

  addBloodDecal(x: number, y: number, radius: number, color: string) {
    const alpha = MathUtils.randomRange(0.45, 0.78);
    if (this.decalCtx) {
      this.decalCtx.save();
      this.decalCtx.globalAlpha = alpha;
      this.decalCtx.fillStyle = color;
      this.decalCtx.beginPath();
      this.decalCtx.arc(x, y, radius, 0, Math.PI * 2);
      this.decalCtx.fill();
      // vet ban li ti + cham toi o giua: vet mau khong con la mot dia tron tron
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2;
        const d = radius * (1.1 + Math.random() * 0.7);
        this.decalCtx.beginPath();
        this.decalCtx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, Math.max(1, radius * 0.22), 0, Math.PI * 2);
        this.decalCtx.fill();
      }
      this.decalCtx.globalAlpha = alpha * 0.8;
      this.decalCtx.fillStyle = '#1a0505';
      this.decalCtx.beginPath();
      this.decalCtx.arc(x, y, Math.max(1, radius * 0.35), 0, Math.PI * 2);
      this.decalCtx.fill();
      this.decalCtx.restore();
      return;
    }
    this.bloodDecals.push({ x, y, radius, color, alpha });
    if (this.bloodDecals.length > this.maxDecals) this.bloodDecals.shift();
  }

  spawnExplosion(x: number, y: number, radius: number = 150, isToxic: boolean = false) {
    // G3 A303: sheet pixelfx explosions/small-explosion bake du 16 khung;
    // ban doc dung sheet toxic rieng (ramp xanh #4ade80/#22c55e).
    // A6-G#1: no doc keo dai 1,6s (no thuong 0,64s) — bong bong + khoi xanh boc
    // CHAM, vet loang tren dat luu lai ~1,1s (khung 5-15); sau do dia acid
    // chemistry (CHEM_ACID 9s, game.ts) tiep tuc giu vet doc tren dat.
    this.spriteVfx.push({ x, y, size: radius * 1.95, age: 0, duration: isToxic ? 1.6 : 0.64, kind: isToxic ? 'toxic' : 'explosion' });
    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: radius,
      color: isToxic ? '#4ade80' : '#fb923c',
      alpha: 0.95,
    });

    // G4 fx-pixelfx: bo 42 hat lua vuong tu code — sheet pixelfx
    // (explosion/toxic 16 khung) + khoi mem + shockwave + vet chay da du;
    // hat vuong lam hieu ung roi rac, khong dong bo voi sheet.
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = MathUtils.randomRange(25, 110);
      this.particles.push({
        x: x + Math.cos(angle) * 18,
        y: y + Math.sin(angle) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: MathUtils.randomRange(12, 26),
        color: '#475569',
        alpha: 0.65,
        decay: MathUtils.randomRange(0.6, 1.1),
        isDead: false,
        // G3 A303/A317: khoi no la sprite mem, khong con o vuong xam
        smoke: true,
      });
    }

    // Ragged scorch: a few soft blotches in a flattened (3/4 view) spread, not one solid disc
    const scorch = isToxic ? 'rgba(20, 83, 45, 0.45)' : 'rgba(20, 14, 10, 0.5)';
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * radius * 0.3;
      this.addBloodDecal(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55, radius * MathUtils.randomRange(0.12, 0.22), scorch);
    }
  }

  /**
   * G3 A328: hieu ung phat 1 lan khi chon phước đầu đêm — pixelfx bake.
   * Bless (holy/heal-aoe: vong sang + dau cong xanh la) luon phat tren nguoi
   * choi; curse (shadow/hex-sigil: an chu tim) chi phat khi mat hai cua
   * phuoc do lam bay manh hon (them/quai nhanh/khoe hon) — 12 phuoc hien
   * tai deu "1 loi + 1 hai" nen khong co the nguyen rieng de chon.
   */
  spawnBlessingFx(x: number, y: number, cursed: boolean) {
    this.spriteVfx.push({ x, y: y + 8, size: 110, age: 0, duration: 1.7, kind: 'bless' });
    if (cursed) {
      this.spriteVfx.push({ x, y: y - 6, size: 96, age: 0, duration: 3.9, kind: 'curse', delay: 0.5 });
    }
  }

  // H8 2.1: xep hang chu noi theo cum neo (cung vung x ±240, vi du quanh
  // nguoi choi): toi da 2 dong hien cung luc, dong thu 2 lech len 26 don
  // vi (A4-HUD A9: 18 cu < chieu cao chu ~20 nen 2 dong van de nhau);
  // dong thu 3 tro di cho (moi luot 0,75s ~ dung bang tuoi tho 1/1,45
  // ≈ 0,69s cua 1 dong) roi moi hien — het canh 4-5 dong chong len nhau
  // moi khi dem bat dau. Chu o cum khac (su kien o xa nguoi choi) khong bi
  // anh huong.
  spawnFloatingText(text: string, x: number, y: number, color: string = '#fbbf24', fontSize: number = 14, channel: 'event' | 'dmg' = 'event') {
    if (this.floatingTexts.length >= 42) this.floatingTexts.shift();
    const nx = x + MathUtils.randomRange(-10, 10);
    // A#8: kenh SO SAT THUONG tach khoi kenh chu su kien — hien ngay (khong
    // xep hang), song ~0,6s; cum qua 8 so thi thay so cu nhat thay vi cho doi.
    // So ban 21 phat/s vao 1 cum khong con tre ~30s nhu truoc.
    if (channel === 'dmg') {
      const dmgInCluster = this.floatingTexts.filter((t) => t.channel === 'dmg' && Math.abs(t.x - nx) < 240);
      if (dmgInCluster.length >= 8) {
        const idx = this.floatingTexts.indexOf(dmgInCluster[0]);
        if (idx >= 0) this.floatingTexts.splice(idx, 1);
      }
      // A418: tach lane theo loai trong cung cum — diem giet (+210 (x7)) giu
      // lane goc, so sat thuong (-32) len lane tren 26 world + stagger 12 world
      // theo chi so trong lane, khoi de chong len nhau nhu truoc (+210 (x7)32).
      const isScore = text.startsWith('+');
      const sameLane = dmgInCluster.filter((t) => t.text.startsWith('+') === isScore);
      const laneY = y - (isScore ? 0 : 26) - Math.min(sameLane.length, 2) * 12;
      this.floatingTexts.push({
        id: this.nextTextId++,
        text,
        x: nx,
        y: laneY,
        age: 0,
        vy: -48,
        alpha: 1.0,
        decay: 1.67,
        delay: 0,
        color,
        fontSize,
        channel,
      });
      return;
    }
    // Chu su kien chi xep hang voi chu su kien khac — so sat thuong (kenh dmg)
    // khong day lui chu su kien.
    const cluster = this.floatingTexts.filter((t) => t.channel !== 'dmg' && Math.abs(t.x - nx) < 240);
    const visibleInCluster = cluster.filter((t) => t.delay <= 0 && t.alpha > 0).length;
    const delay = cluster.length >= 2 ? (cluster.length - 1) * 0.75 : 0;
    this.floatingTexts.push({
      id: this.nextTextId++,
      text,
      x: nx,
      y: delay === 0 ? y - Math.min(visibleInCluster, 1) * 26 : y,
      age: 0,
      vy: -48,
      alpha: delay === 0 ? 1.0 : 0,
      decay: 1.45,
      delay,
      color,
      fontSize,
      channel,
    });
  }

  renderDecals(ctx: CanvasRenderingContext2D, viewLeft?: number, viewTop?: number, viewW?: number, viewH?: number) {
    if (this.decalCanvas) {
      if (viewLeft !== undefined && viewTop !== undefined && viewW !== undefined && viewH !== undefined) {
        // the canvas is half resolution: source in half units, destination in world units
        const sx = Math.max(0, Math.floor(viewLeft / 2));
        const sy = Math.max(0, Math.floor(viewTop / 2));
        const sw = Math.min(this.decalCanvas.width - sx, Math.ceil(viewW / 2 + 4));
        const sh = Math.min(this.decalCanvas.height - sy, Math.ceil(viewH / 2 + 4));
        if (sw > 0 && sh > 0) {
          ctx.drawImage(this.decalCanvas, sx, sy, sw, sh, sx * 2, sy * 2, sw * 2, sh * 2);
        }
      } else {
        ctx.drawImage(this.decalCanvas, 0, 0, this.decalCanvas.width * 2, this.decalCanvas.height * 2);
      }
    } else {
      for (const decal of this.bloodDecals) {
        ctx.save();
        ctx.globalAlpha = decal.alpha;
        ctx.fillStyle = decal.color;
        ctx.beginPath();
        ctx.arc(decal.x, decal.y, decal.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    for (const c of this.casings) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.fillRect(-3, -1.2, 6, 2.4);
      ctx.fillStyle = '#fff0c0';
      ctx.fillRect(-1, -1.2, 2, 0.8); // anh kim loai tren than vo
      ctx.fillStyle = '#7a5a10';
      ctx.fillRect(2, -1.2, 1, 2.4); // dau vo toi
      ctx.restore();
    }

    for (let i = 0; i < this.ragdolls.length; i++) {
      const r = this.ragdolls[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, r.life / 0.65);
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      if (r.kind === 'ICE_SHARD') {
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(r.radius * 1.4, 0);
        ctx.lineTo(-r.radius, -r.radius * 0.7);
        ctx.lineTo(-r.radius, r.radius * 0.7);
        ctx.closePath();
        ctx.fill();
      } else if (r.kind === 'CORPSE') {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(2, 3, r.radius * 1.15, r.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, r.radius * 1.08, r.radius * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = r.secondaryColor;
        ctx.beginPath();
        ctx.arc(4, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = r.color;
        ctx.fillRect(-r.radius * 1.2, -2.5, r.radius * 2.4, 5);
        ctx.fillStyle = r.secondaryColor;
        ctx.fillRect(-r.radius * 1.2, -2.5, 4, 5);
      }
      ctx.restore();
    }
  }

  renderParticles(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    for (const v of this.spriteVfx) {
      const delay = v.delay ?? 0;
      if (v.age < delay) continue;
      const fxDur = Math.max(0.01, v.duration - delay);
      const sheet =
        v.kind === 'cryo' ? assets?.vfxSheets.cryo
        : v.kind === 'toxic' ? assets?.vfxSheets.toxic
        : v.kind === 'bless' ? assets?.vfxSheets.bless
        : v.kind === 'curse' ? assets?.vfxSheets.curse
        : v.kind === 'hitSpark' ? assets?.vfxSheets.hitSpark
        : v.kind === 'critHit' ? assets?.vfxSheets.critHit
        : v.kind === 'poof' ? assets?.vfxSheets.poof
        : v.kind === 'dirt' ? assets?.vfxSheets.dirt
        : v.kind === 'ripples' ? assets?.vfxSheets.ripples
        : v.kind === 'meteorImpact' ? assets?.vfxSheets.meteorImpact
        : v.kind === 'collect' ? assets?.vfxSheets.collect
        : assets?.vfxSheets.explosion;
      // G1 fx-pixelfx: so khung lay tu sheet (hit 16, crit 14), khong cung 16 nua
      const total = sheet ? sheet.cols * sheet.rows : 16;
      const frame = Math.min(total - 1, Math.floor(((v.age - delay) / fxDur) * total));
      if (sheet && GameAssets.isReady(sheet.img)) {
        ctx.save();
        ctx.translate(v.x, v.y);
        // G3 A328: phuoc/nguyen ve kieu cong sang ('lighter') de vong mong +
        // dau cong doc duoc ca tren nen dat sang ban ngay, khong chi ban dem
        if (v.kind === 'bless' || v.kind === 'curse') ctx.globalCompositeOperation = 'lighter';
        // G8: collect cung ve 'lighter' — tia sang vang mo tren co sang.
        if (v.kind === 'collect') ctx.globalCompositeOperation = 'lighter';
        // G1 fx-pixelfx: hit spark / crit xoay theo huong dan — neo theo pivot
        // (diem trung) cua sheet chu khong xoay quanh tam khung, neu khong
        // tia lua se lech khoi diem trung 1 doan theo goc ban.
        if (v.angle !== undefined) {
          ctx.rotate(v.angle);
          GameAssets.drawSheetFramePivot(ctx, sheet, frame, 0, 0, 0, v.size);
        } else {
          // G3 fx-pixelfx: ve neo theo pivot (chan) thay vi tam khung — poof/dirt
          // co pivot o chan (dat), sheet cu pivot mac dinh = tam khung nen giong het
          // cach ve cu (drawSheetFrame) voi explosion/toxic/cryo/bless/curse.
          GameAssets.drawSheetFramePivot(ctx, sheet, frame, 0, 0, 0, v.size);
        }
        ctx.restore();
      }
    }

    for (const b of this.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      if (b.sheet && assets) {
        // G7 fx-pixelfx: beam sheet — xoay theo goc ban, keo dai theo tia,
        // qua cau impact o dau tia (x2,y2). Khung chay theo alpha (tia song
        // ~0,22s, sheet 6 khung).
        const sheet = b.sheet === 'beamGold' ? assets.vfxSheets.beamGold : assets.vfxSheets.beam;
        const len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
        const ang = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
        const frame = Math.min(5, Math.floor((1 - b.alpha) * 6));
        if (!GameAssets.drawSheetFramePivotWH(ctx, sheet, frame, b.x1, b.y1, ang, len, b.width * 6)) {
          drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.color, 4);
          drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, '#ece4d2', 2);
        }
      } else {
        drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, b.color, 4);
        drawPixelLine(ctx, b.x1, b.y1, b.x2, b.y2, '#ece4d2', 2);
      }
      ctx.restore();
    }

    for (const s of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      // Flattened pixel ring (3/4 view) rather than a box
      ctx.fillStyle = s.color;
      const r = Math.max(4, s.radius);
      const n = Math.max(16, Math.round(r / 4));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        ctx.fillRect(snapWorldPx(s.x + Math.cos(a) * r) - 2, snapWorldPx(s.y + Math.sin(a) * r * 0.55) - 1, 4, 2);
      }
      // vong bot trong: dot bot nho hon, lech nua buoc, mo hon — bot nuoc co chieu sau
      ctx.globalAlpha = Math.max(0, s.alpha * 0.55);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        const r2 = r * 0.78;
        ctx.fillRect(snapWorldPx(s.x + Math.cos(a) * r2) - 1, snapWorldPx(s.y + Math.sin(a) * r2 * 0.55), 2, 1);
      }
      ctx.restore();
    }

    for (const arc of this.lightningArcs) {
      if (arc.points.length < 2) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, arc.alpha);
      for (let i = 0; i < arc.points.length - 1; i++) {
        drawPixelLine(ctx, arc.points[i].x, arc.points[i].y, arc.points[i + 1].x, arc.points[i + 1].y, arc.color, 2);
      }
      // loi trang o giua tia set: nhin nhu dien that, khong phai mot net mau don
      for (let i = 0; i < arc.points.length - 1; i++) {
        drawPixelLine(ctx, arc.points[i].x, arc.points[i].y, arc.points[i + 1].x, arc.points[i + 1].y, '#ece4d2', 1);
      }
      ctx.restore();
    }

    ctx.save();
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.smoke) {
        // G3 A317: khoi mem — sprite radial bake san, det ngang (3/4 view),
        // khong con fillRect vuong xam doc thanh "khoi xam".
        const w = Math.max(4, snapWorldPx(p.radius * 2.5));
        const h = Math.max(4, snapWorldPx(p.radius * 0.9));
        ctx.globalAlpha = Math.max(0, p.alpha * 0.85);
        ctx.drawImage(getSmokeSprite(), snapWorldPx(p.x - w / 2), snapWorldPx(p.y - h / 2), w, h);
        continue;
      }
      const sz = Math.max(2, snapWorldPx(p.radius * 2));
      const px0 = snapWorldPx(p.x - sz * 0.5);
      const py0 = snapWorldPx(p.y - sz * 0.5);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.fillRect(px0, py0, sz, sz);
      // hat lon co khoi: vien sang tren trai + vien toi duoi phai (mau, khoi, bot, tia lua)
      if (sz >= 6) {
        ctx.globalAlpha = Math.max(0, p.alpha * 0.35);
        ctx.fillStyle = '#ece4d2';
        ctx.fillRect(px0, py0, sz - 2, 1);
        ctx.fillRect(px0, py0, 1, sz - 2);
        ctx.globalAlpha = Math.max(0, p.alpha * 0.3);
        ctx.fillStyle = '#000000';
        ctx.fillRect(px0, py0 + sz - 1, sz, 1);
        ctx.fillRect(px0 + sz - 1, py0, 1, sz);
      }
    }
    ctx.restore();

    // Floating texts are drawn by Game on the screen-resolution text overlay
  }
}
