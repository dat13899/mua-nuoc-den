import { WeaponConfig, Infusion, AIM_HEIGHT } from './types';

export class Bullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  speed: number;
  angle: number;
  radius: number = 3.5;
  damage: number;
  knockback: number;
  range: number;
  distanceTraveled: number = 0;
  explosiveRadius: number = 0;
  color: string;
  isDead: boolean = false;
  isExplosive: boolean = false;
  isFlame: boolean = false;
  isTesla: boolean = false;
  /** Workbench infusion carried by this bullet */
  infusion: Infusion | null = null;
  /** Đạn bạc: gấp đôi với ma, gần như vô dụng với Người Chìm thường */
  isSilver = false;
  /** Drawn this far above its ground position (gun height; lower for turrets) */
  z: number = AIM_HEIGHT;
  isRailgun: boolean = false;
  isCrit: boolean = false;
  isOvercharged: boolean = false;
  isDragonBreath: boolean = false;
  bouncesLeft: number = 0;

  pierceLeft: number = 0;
  /** Damage at the muzzle; past 55% of its range a bullet loses up to half of it */
  baseDamage = 0;
  hitZombieIds: Set<number> = new Set();

  trail: { x: number; y: number }[] = [];
  maxTrailLength: number = 6;

  constructor(
    x: number,
    y: number,
    angle: number,
    config: WeaponConfig,
    damageMult: number = 1.0,
    pierceCount: number = 0,
    isCrit: boolean = false,
    explosionScale: number = 1.0
  ) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.angle = angle;
    this.speed = config.bulletSpeed;
    this.damage = Math.round(config.damage * damageMult);
    this.baseDamage = this.damage;
    this.knockback = config.knockback;
    this.range = config.range;
    this.color = config.color;
    this.isCrit = isCrit;

    this.isFlame = !!config.isFlame;
    this.isTesla = !!config.isTesla;
    this.isRailgun = !!config.isRailgun;

    if (this.isFlame) {
      this.pierceLeft = 4;
      this.radius = 12;
    } else if (config.explosiveRadius && config.explosiveRadius > 0) {
      this.isExplosive = true;
      this.explosiveRadius = config.explosiveRadius * explosionScale;
      this.radius = 6;
      this.pierceLeft = 0;
    } else {
      this.pierceLeft = pierceCount;
    }

    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
  }

  update(dt: number) {
    if (this.isDead) return;

    this.prevX = this.x;
    this.prevY = this.y;

    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > this.maxTrailLength) {
      this.trail.shift();
    }

    const stepDist = this.speed * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.distanceTraveled += stepDist;

    if (this.isFlame) {
      this.radius = 10 + (this.distanceTraveled / this.range) * 18;
    }

    if (this.distanceTraveled >= this.range) {
      this.isDead = true;
    }
    if (!this.isExplosive && !this.isFlame) {
      const k = (this.distanceTraveled / this.range - 0.55) / 0.45;
      if (k > 0) this.damage = Math.max(1, Math.round(this.baseDamage * (1 - 0.5 * Math.min(1, k))));
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    if (this.isDead) return;
    ctx.save();
    ctx.translate(0, -this.z);
    this.renderRaised(ctx);
    ctx.restore();
  }

  private renderRaised(ctx: CanvasRenderingContext2D) {

    if (this.isFlame) {
      const lifeRatio = 1 - Math.min(1, this.distanceTraveled / this.range);
      const sz = Math.max(4, Math.round(this.radius * 1.4));
      const px = Math.round(this.x - sz * 0.5);
      const py = Math.round(this.y - sz * 0.5);
      ctx.save();
      ctx.globalAlpha = lifeRatio * 0.65;
      ctx.fillStyle = this.isDragonBreath ? '#38bdf8' : '#ea580c';
      ctx.fillRect(px, py, sz, sz);
      ctx.globalAlpha = lifeRatio * 0.92;
      ctx.fillStyle = this.isDragonBreath ? '#e0f2fe' : '#fde047';
      const inner = Math.max(2, Math.round(sz * 0.5));
      ctx.fillRect(Math.round(this.x - inner * 0.5), Math.round(this.y - inner * 0.5), inner, inner);
      ctx.restore();
      return;
    }

    if (this.trail.length > 0) {
      ctx.save();
      const tail = this.trail[0];
      const traceColor = this.isOvercharged ? '#2de2e6' : this.isDragonBreath ? '#ff5e3a' : this.isCrit ? '#ffb800' : this.color;
      ctx.lineCap = 'butt';

      ctx.globalAlpha = this.isOvercharged ? 0.72 : 0.52;
      ctx.strokeStyle = traceColor;
      ctx.lineWidth = this.isExplosive ? 5 : this.isOvercharged ? 4 : this.isTesla ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.round(tail.x), Math.round(tail.y));
      ctx.lineTo(Math.round(this.x), Math.round(this.y));
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = this.isExplosive ? 2 : 1.5;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(Math.round(this.x), Math.round(this.y));
    ctx.rotate(this.angle);

    if (this.isExplosive) {
      ctx.fillStyle = '#090b14';
      ctx.fillRect(-6, -4, 12, 8);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-5, -3, 8, 6);
      ctx.fillStyle = '#ff5e3a';
      ctx.fillRect(2, -2, 3, 4);
    } else if (this.isTesla) {
      ctx.fillStyle = '#2de2e6';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(-2, -2, 4, 4);
    } else {
      ctx.fillStyle = this.isOvercharged ? '#2de2e6' : this.isCrit ? '#ffb800' : '#fef08a';
      ctx.fillRect(-4, -2, 8, 4);
    }

    ctx.restore();
  }
}
