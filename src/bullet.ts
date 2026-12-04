import { WeaponConfig, AIM_HEIGHT } from './types';
import type { FrameCombatStats } from './frame_effects';
import type { WeaponFrameId } from './types';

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
  /** Y tuong 3: dan nuoc (Voi Rong) — trung dich thi uot, xuyen 4 con. */
  isWater: boolean = false;
  /** Y tuong 3: dan coi bay vong cung (z len roi xuong theo quang duong). */
  isLobbed: boolean = false;
  /** Y tuong 7: dan luoi (Sung Luoi) — cham dich/tuong thi mo luoi giu
   *  bay trong ban kinh netRadius (game.ts triggerNetBurst). */
  isNet: boolean = false;
  netRadius: number = 0;
  /** Drawn this far above its ground position (gun height; lower for turrets) */
  z: number = AIM_HEIGHT;
  isRailgun: boolean = false;
  isCrit: boolean = false;
  isOvercharged: boolean = false;
  /** Dan no do NHANH cap (Sung May A / Set C5), khong phai do cau hinh
   *  sung goc (M79): muc tieu trung truc tiep KHONG an them dmg no cua
   *  chinh vien dan do (game.ts loai no khoi triggerExplosion) — tranh
   *  double-dip truc tiep + no toan phan len cung muc tieu. M79 giu
   *  double-dip goc (no la ban chat sung). */
  explosiveFromFrame: boolean = false;
  bouncesLeft: number = 0; // Huong C phase 5: khong con ai set >0 (nay dan
  // Thuc tinh cu cua Truong da go) — giu field + code nay tuong o game.ts
  // nhu co che dan chung, hien khong kich hoat.
  /** Huong C phase 2: khung sung da ban vien nay (de tinh kill XP + hieu
   *  ung nhanh luc trung dich). null = dan khong phai cua nguoi choi
   *  (thap sung...) — khong tinh XP khung. */
  frame: FrameCombatStats | null = null;
  frameId: WeaponFrameId | null = null;
  /** Dan no co lua (Sung May A5): trung dich thi dot chay. */
  burnOnHit: boolean = false;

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
    this.isWater = !!config.isWater;
    this.isLobbed = !!config.isLobbed;
    this.isNet = !!config.isNet;
    this.netRadius = config.netRadius ?? 0;

    if (this.isFlame) {
      this.pierceLeft = 4;
      this.radius = 12;
    } else if (this.isWater) {
      // Tia nuoc xuyen 4 con nhu lua (cong them pierce tu nhanh Voi B).
      this.pierceLeft = 4 + pierceCount;
      this.radius = 10;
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

    if (this.isFlame || this.isWater) {
      this.radius = 10 + (this.distanceTraveled / this.range) * 18;
    }

    if (this.isLobbed) {
      // Dan coi bay vong cung: z len toi +60 giua quang duong roi ha
      // xuong muc AIM_HEIGHT luc cham dat (chi anh huong ve, va cham
      // van theo x/y nhu dan thuong).
      const p = Math.min(1, this.distanceTraveled / this.range);
      this.z = AIM_HEIGHT + Math.sin(p * Math.PI) * 60;
    }

    if (this.distanceTraveled >= this.range) {
      this.isDead = true;
    }
    if (!this.isExplosive && !this.isFlame && !this.isWater) {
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
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(px, py, sz, sz);
      ctx.globalAlpha = lifeRatio * 0.92;
      ctx.fillStyle = '#fde047';
      const inner = Math.max(2, Math.round(sz * 0.5));
      ctx.fillRect(Math.round(this.x - inner * 0.5), Math.round(this.y - inner * 0.5), inner, inner);
      // tan lua do: 2 dom nho bay lech khoi ngon lua, nhap nhay theo quang duong bay
      const em = Math.floor(this.distanceTraveled / 6) % 4;
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(Math.round(this.x - sz * 0.5) + em, Math.round(this.y - sz * 0.5) + 2, 2, 2);
      ctx.fillRect(Math.round(this.x + sz * 0.5) - 2 - em, Math.round(this.y + sz * 0.5) - 4, 2, 2);
      ctx.restore();
      return;
    }

    if (this.isWater) {
      // Tia nuoc: khoi xanh loang dan nhu lua nhung mau nuoc (xanh dam
      // ngoai, xanh nhat trong, bot trang vang). Cung kich thuoc voi lua.
      const lifeRatio = 1 - Math.min(1, this.distanceTraveled / this.range);
      const sz = Math.max(4, Math.round(this.radius * 1.4));
      const px = Math.round(this.x - sz * 0.5);
      const py = Math.round(this.y - sz * 0.5);
      ctx.save();
      ctx.globalAlpha = lifeRatio * 0.7;
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(px, py, sz, sz);
      ctx.globalAlpha = lifeRatio * 0.95;
      ctx.fillStyle = '#7dd3fc';
      const inner = Math.max(2, Math.round(sz * 0.55));
      ctx.fillRect(Math.round(this.x - inner * 0.5), Math.round(this.y - inner * 0.5), inner, inner);
      // bot nuoc vang: 2 dom trang bay lech khoi tia nuoc
      const em = Math.floor(this.distanceTraveled / 6) % 4;
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(Math.round(this.x - sz * 0.5) + em, Math.round(this.y - sz * 0.5) + 2, 2, 2);
      ctx.fillRect(Math.round(this.x + sz * 0.5) - 2 - em, Math.round(this.y + sz * 0.5) - 4, 2, 2);
      ctx.restore();
      return;
    }

    if (this.isNet) {
      // Dan luoi (Y tuong 7): cum luoi tron dang bay — vong day thung
      // mau be + mat luoi caro, nhan giua la cuc chi (de phan biet voi
      // dan thuong o tam xa).
      const r = 7;
      const cx = Math.round(this.x);
      const cy = Math.round(this.y);
      ctx.save();
      ctx.strokeStyle = '#d6c9a8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
      ctx.moveTo(cx - 5, cy - 5); ctx.lineTo(cx + 5, cy + 5);
      ctx.moveTo(cx - 5, cy + 5); ctx.lineTo(cx + 5, cy - 5);
      ctx.stroke();
      ctx.fillStyle = '#8a7a52';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
      ctx.restore();
      return;
    }

    if (this.trail.length > 0) {
      ctx.save();
      const tail = this.trail[0];
      const traceColor = this.isOvercharged ? '#2de2e6' : this.isCrit ? '#ffb800' : this.color;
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
      // khoi thuoc sung loang o duoi dan: 1 cum nho mo dan theo vet
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#9a9a92';
      ctx.fillRect(Math.round(tail.x) - 2, Math.round(tail.y) - 2, 4, 4);
      ctx.globalAlpha = 0.18;
      ctx.fillRect(Math.round(tail.x) - 1, Math.round(tail.y) - 1, 2, 2);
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
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(4, -1, 1, 2); // ngoi no sang o dau dan
      ctx.fillStyle = '#2a3444';
      ctx.fillRect(-2, -3, 1, 6); // vanh kim loai giua than
      ctx.fillRect(1, -3, 1, 6);
      ctx.fillStyle = '#c8d0dc';
      ctx.fillRect(-5, -3, 2, 1); // anh kim loai tren than
    } else if (this.isTesla) {
      ctx.fillStyle = '#2de2e6';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.fillStyle = '#ecfeff';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, -4, 1, 1); // tia dien o 4 goc
      ctx.fillRect(3, 3, 1, 1);
      ctx.fillRect(-4, -4, 1, 1);
      ctx.fillRect(-4, 3, 1, 1);
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(-4, 3, 8, 1); // vien toi duoi
    } else {
      ctx.fillStyle = this.isOvercharged ? '#2de2e6' : this.isCrit ? '#ffb800' : '#fef08a';
      ctx.fillRect(-4, -2, 8, 4);
      ctx.fillStyle = '#8a6a1a';
      ctx.fillRect(-4, -2, 1, 4); // day dong o duoi dan
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, -1, 1, 2); // dau dan nong trang
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(-4, 1, 8, 1); // bong duoi than dan
    }

    ctx.restore();
  }
}
