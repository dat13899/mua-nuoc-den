import { FOLK, renderFolkBoss, type FolkState } from './folk_bosses';
import { ZombieConfig, ZombieType, EliteAffix, BossVariant, AdaptKind } from './types';
import { GameAssets } from './assets';
import { renderWadeOverlay } from './delta_render';
import { VerletChain } from './kinematics';
import { drawContactShadow, snapWorldPx } from './palette';
import { haloSprite } from './sprite_kit';

export const ZOMBIE_DEFINITIONS: Record<ZombieType, ZombieConfig> = {
  [ZombieType.WALKER]: {
    type: ZombieType.WALKER,
    name: 'Người Chìm',
    description: 'Dân làng chết đuối năm ấy. Đi thành bầy, bủa vây từ mọi phía.',
    maxHealth: 65,
    speed: 112,
    damage: 14,
    attackRate: 1.2,
    radius: 16,
    scoreValue: 20,
    cashValue: 10,
    bioValue: 1,
    color: '#4a6b53',
    headColor: '#2d4a34',
  },
  [ZombieType.RUNNER]: {
    type: ZombieType.RUNNER,
    name: 'Kẻ Lội Nhanh',
    description: 'Lội nước như chạy, lao tới dồn người vào góc.',
    maxHealth: 42,
    speed: 202,
    damage: 10,
    attackRate: 1.8,
    radius: 14,
    scoreValue: 30,
    cashValue: 15,
    bioValue: 1,
    color: '#993b3b',
    headColor: '#5c1d1d',
  },
  [ZombieType.TANK]: {
    type: ZombieType.TANK,
    name: 'Xác Phình',
    description: 'Trương phình, quấn lưới cá, da dày khó hạ. Húc sập rào rất nhanh.',
    maxHealth: 360,
    speed: 80,
    damage: 32,
    attackRate: 0.9,
    radius: 24,
    scoreValue: 85,
    cashValue: 40,
    bioValue: 3,
    color: '#334155',
    headColor: '#1e293b',
  },
  [ZombieType.EXPLODER]: {
    type: ZombieType.EXPLODER,
    name: 'Bọng Khí Đầm',
    description: 'Bụng căng khí đầm lầy. Bị hạ là nổ tung, văng độc ra cả vùng.',
    maxHealth: 82,
    speed: 134,
    damage: 20,
    attackRate: 1.0,
    radius: 18,
    scoreValue: 45,
    cashValue: 22,
    bioValue: 2,
    color: '#16a34a',
    headColor: '#14532d',
  },
  [ZombieType.SPITTER]: {
    type: ZombieType.SPITTER,
    name: 'Kẻ Phun Bùn',
    description: 'Bò bằng bốn chân, phun bùn độc từ xa, rớt xuống thành vũng.',
    maxHealth: 72,
    speed: 102,
    damage: 15,
    attackRate: 1.0,
    radius: 16,
    scoreValue: 55,
    cashValue: 25,
    bioValue: 2,
    color: '#65a30d',
    headColor: '#365314',
  },
  [ZombieType.STALKER]: {
    type: ZombieType.STALKER,
    name: 'Bóng Rừng Đước',
    description: 'Rễ đước mọc xuyên người. Lẩn trong bóng tối, lại gần mới thấy rõ.',
    maxHealth: 58,
    speed: 178,
    damage: 19,
    attackRate: 1.6,
    radius: 15,
    scoreValue: 65,
    cashValue: 30,
    bioValue: 2,
    color: '#312e81',
    headColor: '#1e1b4b',
  },
  [ZombieType.SUMMONER]: {
    type: ZombieType.SUMMONER,
    name: 'Bà Đồng Nước',
    description: 'Giơ nhang gọi sông, kéo thêm Kẻ Lội Nhanh lên không ngớt cho tới khi bà gục.',
    maxHealth: 155,
    speed: 82,
    damage: 16,
    attackRate: 1.0,
    radius: 20,
    scoreValue: 110,
    cashValue: 55,
    bioValue: 4,
    color: '#6b21a8',
    headColor: '#3b0764',
  },
  [ZombieType.BOSS]: {
    type: ZombieType.BOSS,
    name: 'THỦY QUÁI',
    description: 'Chúa đáy sông. Thủy Quái gầm rồi húc thẳng một đường; Mẹ Nước Đen trút mưa bùn độc.',
    maxHealth: 1850,
    speed: 92,
    damage: 42,
    attackRate: 1.0,
    radius: 34,
    scoreValue: 550,
    cashValue: 240,
    bioValue: 18,
    color: '#7f1d1d',
    headColor: '#450a0a',
  },
};

export interface ZombieActionResult {
  spitTargets?: { x: number; y: number }[];
  summonCount?: number;
}

export class Zombie {
  /** Which river the drowned came out of; each chapter marks them differently (set by Game per run) */
  static chapterSkin: 'NONE' | 'MANGROVE' | 'BLACK' = 'NONE';
  id: number;
  x: number;
  y: number;
  type: ZombieType;
  config: ZombieConfig;
  affix: EliteAffix = 'NONE';
  bossVariant: BossVariant = 'TYRANT';

  health: number;
  maxHealth: number;
  radius: number;
  baseSpeed: number;
  currentSpeed: number;
  speedMultiplier: number = 1.0;
  /** Seconds left caught in a spike pit or fishing net (heavy slow) */
  trapSlow: number = 0;
  /** Seconds it stays soaked after leaving the water */
  wetTimer: number = 0;
  /** Seconds it stays slick with oil after wading through a slick; a burning oily one drips fire */
  oilTimer: number = 0;

  angle: number = 0;
  isDead: boolean = false;
  isBurning: boolean = false;
  freezeTimer: number = 0;
  stunTimer: number = 0;

  knockbackX: number = 0;
  knockbackY: number = 0;

  attackCooldown: number = 0;
  walkCycle: number = Math.random() * 10;
  animClock: number = Math.random() * 10;
  attackAnimTimer: number = 0;
  hurtFlashTimer: number = 0;
  burnFlashTimer: number = 0;
  staggerTimer: number = 0;
  isSlippingOnIce: boolean = false;
  /** Audit 6.7: cache he so moi truong — tinh lai moi 0.25s (xem updateZombies). */
  envStamp: number = -1;
  envMult: number = 1;
  envWade: number = 0;
  envSlippery: boolean = false;
  envChemSurface: number = 0;
  envChemFire: boolean = false;
  envChemShock: boolean = false;
  tendrilChain: VerletChain | null = null;

  spitCooldown: number = 2.2;
  summonCooldown: number = 5.5;

  bossState: 'CHASE' | 'TELEGRAPH' | 'CHARGE' = 'CHASE';
  /** A folk-tale boss (or one of the fox's false copies): Game runs its trick, it draws itself */
  folk: FolkState | null = null;
  decoy = false;
  /** Bà Đồng: mends the drowned around her */
  healer = false;
  /** Kẻ đánh trống: its war drum hurries the drowned around it */
  drummer = false;
  decoyT = 0;
  /** Bullets pass it (in the air, under water) */
  untargetable = false;
  /** Damage taken multiplier, set each frame for a folk boss's weakness */
  dmgTakenMult = 1;
  bossStateTimer: number = 3.2;
  bossChargeDir: { x: number; y: number } = { x: 1, y: 0 };

  trail: { x: number; y: number }[] = [];

  constructor(
    id: number,
    x: number,
    y: number,
    type: ZombieType,
    healthScale: number = 1.0,
    affix: EliteAffix = 'NONE',
    bossVariant: BossVariant = 'TYRANT'
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.type = type;
    this.affix = affix;
    this.bossVariant = bossVariant;
    this.config = ZOMBIE_DEFINITIONS[type];

    const eliteHpMult = affix !== 'NONE' ? 1.75 : 1.0;
    const armorMult = affix === 'ARMORED' ? 1.35 : 1.0;
    this.maxHealth = Math.round(this.config.maxHealth * healthScale * eliteHpMult * armorMult);
    this.health = this.maxHealth;
    this.radius = affix !== 'NONE' ? Math.round(this.config.radius * 1.15) : this.config.radius;
    this.baseSpeed = affix === 'SHOCK' ? this.config.speed * 1.2 : this.config.speed;
    this.currentSpeed = this.baseSpeed;
    if (type === ZombieType.SUMMONER || (type === ZombieType.BOSS && bossVariant === 'OVERLORD')) {
      this.tendrilChain = new VerletChain(5, 8.5, 0.85);
      this.tendrilChain.reset(x, y, Math.PI);
    }
  }

  canExecute(threshold: number = 0.3): boolean {
    if (this.isDead || this.type === ZombieType.BOSS) return false;
    return this.health / this.maxHealth <= threshold || this.freezeTimer > 0 || this.stunTimer > 0 || this.staggerTimer > 0;
  }

  getDisplayName(): string {
    if (this.folk) return FOLK[this.folk.id].name;
    if (this.healer) return 'BÀ ĐỒNG CHỮA THƯƠNG';
    if (this.drummer) return 'KẺ ĐÁNH TRỐNG';
    if (this.type === ZombieType.BOSS) {
      return this.bossVariant === 'OVERLORD' ? 'MẸ NƯỚC ĐEN' : 'THỦY QUÁI';
    }
    return this.config.name;
  }

  applyFreeze(duration: number) {
    this.freezeTimer = Math.max(this.freezeTimer, duration);
  }

  applyStun(duration: number) {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  update(
    dt: number,
    flowDir: { x: number; y: number },
    neighbors: Zombie[],
    playerPos: { x: number; y: number },
    distToPlayer: number,
    hasLOS: boolean
  ): ZombieActionResult {
    const result: ZombieActionResult = {};
    if (this.isDead) return result;

    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
    if (this.staggerTimer > 0) this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.tendrilChain) {
      this.tendrilChain.update(this.x, this.y - 20, this.animClock);
    }
    this.animClock += dt * (this.freezeTimer > 0 ? 0.55 : 1.0);
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      return result;
    }

    if (this.burnFlashTimer > 0) {
      this.burnFlashTimer -= dt;
    } else {
      this.isBurning = false;
    }

    if (this.type === ZombieType.RUNNER || this.type === ZombieType.STALKER || (this.type === ZombieType.BOSS && this.bossState === 'CHARGE')) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 6) this.trail.shift();
    } else if (this.trail.length > 0) {
      this.trail.shift();
    }

    const freezeFactor = this.freezeTimer > 0 ? 0.35 : 1.0;

    // BOSS STATE MACHINE
    if (this.type === ZombieType.BOSS) {
      this.bossStateTimer -= dt * freezeFactor;
      if (this.bossVariant === 'TYRANT') {
        if (this.bossState === 'TELEGRAPH') {
          if (this.bossStateTimer > 0.25) {
            this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
            this.bossChargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
          }
          if (this.bossStateTimer <= 0) {
            this.bossState = 'CHARGE';
            this.bossStateTimer = 0.55;
          }
          this.speedMultiplier = 1.0;
          return result;
        } else if (this.bossState === 'CHARGE') {
          const chargeSpeed = 560 * freezeFactor;
          this.x += this.bossChargeDir.x * chargeSpeed * dt;
          this.y += this.bossChargeDir.y * chargeSpeed * dt;
          if (this.bossStateTimer <= 0) {
            this.bossState = 'CHASE';
            this.bossStateTimer = 4.2;
          }
          this.speedMultiplier = 1.0;
          return result;
        } else if (this.bossStateTimer <= 0 && distToPlayer > 140 && distToPlayer < 460 && hasLOS) {
          this.bossState = 'TELEGRAPH';
          this.bossStateTimer = 0.85;
          this.angle = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
          this.bossChargeDir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
          this.speedMultiplier = 1.0;
          return result;
        }
      } else {
        // OVERLORD: 5-way acid volley + summon runners
        if (this.bossStateTimer <= 0) {
          this.bossStateTimer = 4.6;
          const baseA = Math.atan2(playerPos.y - this.y, playerPos.x - this.x);
          const targets: { x: number; y: number }[] = [];
          for (const offset of [-0.36, -0.18, 0, 0.18, 0.36]) {
            targets.push({
              x: this.x + Math.cos(baseA + offset) * 280,
              y: this.y + Math.sin(baseA + offset) * 280,
            });
          }
          result.spitTargets = targets;
          result.summonCount = 2;
        }
      }
    }

    // SPITTER RANGED ATTACK
    if (this.type === ZombieType.SPITTER) {
      this.spitCooldown -= dt * freezeFactor;
      if (this.spitCooldown <= 0 && distToPlayer >= 130 && distToPlayer <= 420 && hasLOS) {
        this.spitCooldown = 3.2;
        this.attackAnimTimer = 0.42;
        result.spitTargets = [{ x: playerPos.x, y: playerPos.y }];
      }
    }

    // SUMMONER PACK SPAWN
    if (this.type === ZombieType.SUMMONER) {
      this.summonCooldown -= dt * freezeFactor;
      if (this.summonCooldown <= 0) {
        this.summonCooldown = 6.5;
        this.attackAnimTimer = 0.42;
        result.summonCount = 2;
      }
    }

    // Separation force
    let sepX = 0;
    let sepY = 0;
    let sepCount = 0;

    for (const other of neighbors) {
      if (other.id === this.id || other.isDead) continue;
      const dx = this.x - other.x;
      const dy = this.y - other.y;
      const dSq = dx * dx + dy * dy;
      const minDist = this.radius + other.radius + 6;

      if (dSq < minDist * minDist && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        sepX += (dx / d) * ((minDist - d) / minDist);
        sepY += (dy / d) * ((minDist - d) / minDist);
        sepCount++;
      }
    }

    if (sepCount > 0) {
      sepX /= sepCount;
      sepY /= sepCount;
    }

    let forwardWeight = 1.0;
    if ((this.type === ZombieType.SPITTER || this.type === ZombieType.SUMMONER) && distToPlayer < 270 && hasLOS) {
      forwardWeight = 0.22;
    }

    let moveDirX = flowDir.x * forwardWeight + sepX * 1.9;
    let moveDirY = flowDir.y * forwardWeight + sepY * 1.9;
    const moveLen = Math.hypot(moveDirX, moveDirY);
    if (moveLen > 0.001) {
      moveDirX /= moveLen;
      moveDirY /= moveLen;
    }

    const desiredAngle =
      this.type === ZombieType.SPITTER && hasLOS
        ? Math.atan2(playerPos.y - this.y, playerPos.x - this.x)
        : Math.atan2(moveDirY, moveDirX);
    let diff = desiredAngle - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.angle += diff * Math.min(1, dt * 12);

    this.currentSpeed = this.baseSpeed * this.speedMultiplier * freezeFactor;
    this.x += moveDirX * this.currentSpeed * dt;
    this.y += moveDirY * this.currentSpeed * dt;

    this.x += this.knockbackX * dt;
    this.y += this.knockbackY * dt;
    const kbDecay = Math.exp(-10 * dt);
    this.knockbackX *= kbDecay;
    this.knockbackY *= kbDecay;

    this.walkCycle += dt * (this.currentSpeed / 18);
    this.speedMultiplier = 1.0;
    return result;
  }

  applyKnockback(angle: number, force: number) {
    const resistance =
      this.type === ZombieType.BOSS ? 0.08 : this.type === ZombieType.TANK || this.affix === 'ARMORED' ? 0.25 : 1.0;
    this.knockbackX += Math.cos(angle) * force * resistance;
    this.knockbackY += Math.sin(angle) * force * resistance;
  }

  takeDamage(amount: number, hitAngle?: number, knockbackForce: number = 0): boolean {
    if (this.isDead) return false;

    if (this.untargetable) return false;
    amount *= this.dmgTakenMult;
    const dmg = this.affix === 'ARMORED' ? Math.max(1, Math.round(amount * 0.78)) : amount;
    this.health -= dmg;
    this.hurtFlashTimer = 0.1;

    if (hitAngle !== undefined && knockbackForce > 0) {
      this.applyKnockback(hitAngle, knockbackForce);
    }

    if (this.health <= 0) {
      this.health = 0;
      this.isDead = true;
    }
    return true;
  }

  canAttack(): boolean {
    return this.attackCooldown <= 0 && !this.isDead && this.stunTimer <= 0;
  }

  onAttack() {
    this.attackCooldown = 1 / this.config.attackRate;
    this.attackAnimTimer = 0.42; // 8 frames @ 19 FPS
  }

  /** World units of the body under water (set each frame by the game on tidal maps) */
  wadeDepth: number = 0;
  /** Damage kind this zombie shrugs off (adaptive horde) */
  adaptation: AdaptKind = 'NONE';
  /** Seconds left of rising out of the water after spawning */
  emergeTimer: number = 0;

  /**
   * Chapter marks. Mangrove drowned are crusted with barnacles and trail aerial roots, and some carry a
   * ba khía crab on the shoulder; the black-water drowned weep black from every seam and their eyes burn violet.
   */
  private renderChapterSkin(ctx: CanvasRenderingContext2D, drawH: number) {
    const skin = Zombie.chapterSkin;
    if (skin === 'NONE') return;
    const top = -drawH + 8;
    const r = (c: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    const sway = Math.round(Math.sin(this.animClock * 5 + this.id) * 1) * 2;
    if (skin === 'MANGROVE') {
      // Barnacle clusters on shoulders and back
      for (const [bx, by] of [
        [-10, 12],
        [-6, 14],
        [6, 10],
        [8, 16],
        [-8, 22],
      ]) {
        r('#3a3a30', bx, top + by, 4, 4);
        r('#d8d0b8', bx, top + by, 2, 2);
      }
      // Mangrove roots hanging off the arms like wet rope
      r('#4a3420', -12, top + 16, 2, 10 + sway);
      r('#5a4428', -12, top + 24 + sway, 4, 2);
      r('#4a3420', 10, top + 18, 2, 8 - sway);
      // A ba khía crab clinging to the shoulder on some of them
      if (this.id % 3 === 0) {
        const pinch = Math.floor(this.animClock * 4) % 2;
        r('#5a1a12', -12, top + 14, 8, 4);
        r('#c84a2a', -12, top + 14, 8, 2);
        r('#c84a2a', -14 - pinch * 2, top + 12, 2, 2);
        r('#c84a2a', -4 + pinch * 2, top + 12, 2, 2);
        r('#1a0a08', -10, top + 12, 2, 2);
        r('#1a0a08', -6, top + 12, 2, 2);
      }
    } else {
      // Black water seeping from the mouth, the eyes and the seams of the clothes, dripping off
      r('#0a0810', -2, top + 6, 2, 6);
      r('#0a0810', 4, top + 10, 2, 8);
      r('#0a0810', -8, top + 16, 2, 10);
      const k = (this.animClock * 1.3 + this.id * 0.17) % 1;
      r('rgba(10, 8, 16, 0.9)', -8, top + 26 + Math.round(k * 10) * 2, 2, 2);
      r('rgba(10, 8, 16, 0.9)', 4, top + 18 + Math.round(((k + 0.4) % 1) * 12) * 2, 2, 2);
      // Violet eyes, pulsing
      const glow = 0.6 + 0.4 * Math.sin(this.animClock * 5 + this.id);
      ctx.globalAlpha = glow;
      r('#c890ff', 4, top + 8, 2, 2);
      r('#c890ff', 8, top + 8, 2, 2);
      ctx.globalAlpha = 0.25 * glow;
      r('#a060ff', 2, top + 6, 10, 6);
      ctx.globalAlpha = 1;
      // A black slick spreading at the feet
      r('rgba(8, 6, 12, 0.45)', -10, -2, 20, 4);
    }
  }

  /** A torn nón lá, a fishing net, river weed, an anchor chain or a cowrie string: one per body, by id */
  private renderRelic(ctx: CanvasRenderingContext2D, drawH: number) {
    // Sheets leave a few empty rows above the head
    const top = -drawH + 8;
    const sway = Math.round(Math.sin(this.animClock * 6) * 1) * 2;
    const r = (c: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    switch (this.id % 7) {
      case 2: // nón lá, split down one side, tied on with a rotten strap
        r('#2a2214', -14, top + 2, 28, 4);
        r('#c8b07a', -12, top + 2, 24, 2);
        r('#a88a52', -8, top, 16, 2);
        r('#d8c890', -4, top - 2, 8, 2);
        r('#2a2214', 4, top, 2, 6);
        r('#5a4a2a', -10, top + 6, 2, 8);
        break;
      case 3: // a fishing net draped over head and shoulders
        for (let y = 0; y < 18; y += 4) for (let x = -12; x < 12; x += 4) r('rgba(210, 200, 170, 0.75)', x + ((y / 4) % 2) * 2, top + 6 + y, 2, 2);
        r('#c8a860', 10, top + 22 + sway, 4, 4); // a float still knotted to it
        break;
      case 4: // river weed hanging off the head and arms, dripping
        r('#2e5a24', -10, top + 4, 4, 16 + sway);
        r('#4a7a2e', -6, top + 2, 2, 12);
        r('#2e5a24', 8, top + 10, 4, 14 - sway);
        r('#6a9a3a', 8, top + 10, 2, 4);
        r('rgba(200, 230, 240, 0.7)', -10, top + 22 + ((Math.floor(this.animClock * 5) % 3) * 2), 2, 2);
        break;
      case 5: { // a rusted anchor chain dragging from the waist
        const y0 = top + Math.round(drawH * 0.55);
        for (let i = 0; i < 6; i++) r(i % 2 ? '#5a4a3a' : '#8a5a3a', -14 - i * 4, y0 + i * 2 + (i > 3 ? sway : 0), 4, 2);
        r('#3a3028', -38, y0 + 10, 8, 4);
        r('#3a3028', -36, y0 + 6, 2, 8);
        break;
      }
      case 6: // a string of cowries and a little brass bell round the neck
        for (let i = 0; i < 5; i++) r('#e8e0c8', -8 + i * 4, top + 18 + (i === 2 ? 2 : i % 2), 2, 2);
        r('#c8a040', -2, top + 22, 4, 4);
        break;
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    playerPos?: { x: number; y: number },
    assets?: GameAssets,
    showExecuteReticle: boolean = false
  ) {
    if (this.isDead) return;
    if (this.folk) {
      if (this.bossState === 'TELEGRAPH') {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.fillStyle = `rgba(217, 74, 56, ${0.25 + 0.2 * Math.sin(this.bossStateTimer * 24)})`;
        ctx.fillRect(0, -this.radius, 340, this.radius * 2);
        ctx.restore();
      }
      renderFolkBoss(ctx, this.x, this.y, this.folk, Math.cos(this.angle) < 0 ? -1 : 1, this.hurtFlashTimer > 0, this.bossState === 'CHARGE', this.animClock, this.decoy);
      return;
    }

    if (this.tendrilChain) {
      this.tendrilChain.renderRibbon(
        ctx,
        5.5,
        1.8,
        this.type === ZombieType.BOSS ? '#a855f7' : '#d946ef',
        '#e879f9',
        0.85
      );
    }

    if (this.type === ZombieType.BOSS && this.bossState === 'TELEGRAPH') {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      const pulse = 0.25 + 0.2 * Math.sin(this.bossStateTimer * 24);
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.fillRect(0, -this.radius, 340, this.radius * 2);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -this.radius, 340, this.radius * 2);
      ctx.restore();
    }

    // Stalker stealth alpha based on proximity to player
    let stealthAlpha = 1.0;
    if (this.type === ZombieType.STALKER && playerPos) {
      const d = Math.hypot(playerPos.x - this.x, playerPos.y - this.y);
      stealthAlpha = d > 230 ? 0.34 : 0.95;
    }

    if (this.trail.length > 1) {
      ctx.save();
      for (let i = 0; i < this.trail.length; i++) {
        ctx.globalAlpha = (i / this.trail.length) * 0.32 * stealthAlpha;
        ctx.fillStyle = this.type === ZombieType.STALKER ? '#863eb8' : '#d94a38';
        const trSz = Math.max(4, snapWorldPx(this.radius * 0.8));
        ctx.fillRect(snapWorldPx(this.trail[i].x - trSz * 0.5), snapWorldPx(this.trail[i].y - trSz), trSz, trSz);
      }
      ctx.restore();
    }

    const zx = snapWorldPx(this.x);
    const zy = snapWorldPx(this.y);
    const facingLeft = Math.cos(this.angle) < 0;

    ctx.save();
    ctx.globalAlpha = stealthAlpha;
    ctx.translate(zx, zy);

    // Ground contact pixel shadow & floor aura
    const shHalf = Math.max(10, snapWorldPx(this.radius * 0.85));
    if (this.wadeDepth <= 0 && this.emergeTimer <= 0) drawContactShadow(ctx, shHalf);

    if (this.affix !== 'NONE') {
      const auraColor =
        this.affix === 'SHOCK'
          ? '#2de2e6'
          : this.affix === 'BLAZING'
            ? '#ff7a33'
            : this.affix === 'VAMPIRIC'
              ? '#d96eff'
              : '#8190ab';
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-shHalf - 4, -6, (shHalf + 4) * 2, 12);
    }

    if (this.type === ZombieType.BOSS && this.bossState === 'TELEGRAPH') {
      ctx.save();
      ctx.rotate(this.angle);
      const pulse = 0.25 + 0.2 * Math.sin(this.bossStateTimer * 24);
      ctx.fillStyle = `rgba(217, 74, 56, ${pulse})`;
      ctx.fillRect(0, -this.radius, 340, this.radius * 2);
      ctx.strokeStyle = '#ff7a33';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, -this.radius, 340, this.radius * 2);
      ctx.restore();
    }

    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    const hasSheet = Boolean(pSheet && GameAssets.isReady(pSheet.img));
    // Exact 1:1 texel scale: code-drawn x2 sheet = 1 px = 1 world; PNG fallback cu (khong tints) giu *2
    const drawW = (pSheet?.frameW ?? 28) * (pSheet?.tints ? 1 : 2);
    const drawH = (pSheet?.frameH ?? 28) * (pSheet?.tints ? 1 : 2);
    const lungeX =
      this.staggerTimer > 0
        ? Math.round(Math.sin(this.animClock * 40)) * 2
        : this.attackAnimTimer > 0
          ? (facingLeft ? -4 : 4)
          : 0;
    const walkFps = Math.max(8, Math.min(16, Math.round(7 + this.currentSpeed / 18)));
    const frame = Math.floor(this.animClock * walkFps) % (pSheet?.cols ?? 4);

    if (showExecuteReticle) {
      const blink = Math.sin(this.animClock * 16) > 0;
      ctx.strokeStyle = blink ? '#ffb838' : '#ff7a33';
      ctx.lineWidth = 2;
      const bw = Math.round(drawW * 0.72);
      const bh = Math.round(drawH * 0.85);
      ctx.strokeRect(-Math.round(bw * 0.5), -bh, bw, bh);
    }

    ctx.save();
    ctx.translate(lungeX, 0);
    if (facingLeft) ctx.scale(-1, 1);
    // Squash & stretch khi vua bi danh: lun xuong nua dau cua hit-flash roi nay len
    if (this.hurtFlashTimer > 0) {
      if (this.hurtFlashTimer > 0.05) ctx.scale(1.14, 0.84);
      else ctx.scale(0.94, 1.1);
    }

    if (hasSheet && pSheet) {
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, frame, drawW, drawH, 2);
    } else {
      ctx.fillStyle = this.config.color;
      ctx.fillRect(-12, -drawH, 24, drawH);
    }

    // Status tints and the hit flash use the sheet's baked silhouettes, so they hug the figure
    if (hasSheet && pSheet) {
      if (this.freezeTimer > 0) GameAssets.drawTint(ctx, pSheet, 'ice', frame, drawW, drawH, 2, 0.5);
      else if (this.isBurning) GameAssets.drawTint(ctx, pSheet, 'fire', frame, drawW, drawH, 2, 0.35 + 0.15 * Math.sin(this.animClock * 20));
      if (this.hurtFlashTimer > 0) GameAssets.drawTint(ctx, pSheet, 'white', frame, drawW, drawH, 2, 0.85);
    }
    // What each drowned one was wearing when the river took it (hidden under hit flashes)
    if (hasSheet && this.type !== ZombieType.BOSS && this.hurtFlashTimer <= 0) {
      this.renderChapterSkin(ctx, drawH);
      this.renderRelic(ctx, drawH);
    }
    ctx.restore();
    // Adapted Người Chìm wear their adaptation: soaked (fire), mud-caked (shock), bark-plated (blast), silt-armoured (lead)
    if (this.adaptation !== 'NONE') {
      const col = { FIRE: '#6fb8d8', SHOCK: '#6b5338', BLAST: '#8a8a70', LEAD: '#4d3a29' }[this.adaptation];
      ctx.fillStyle = col;
      const top = -drawH + 8;
      for (let i = 0; i < 4; i++) {
        const dx = -10 + i * 6;
        const drip = this.adaptation === 'FIRE' ? (Math.floor(this.animClock * 6 + i) % 4) * 2 : 0;
        ctx.fillRect(dx, top + (i % 2) * 4 + drip, 4, this.adaptation === 'FIRE' ? 2 : 4);
      }
    }
    // Slick with oil: a black sheen running down the body, a rainbow glint on top
    if (this.oilTimer > 0) {
      const top = -drawH + 10;
      for (let i = 0; i < 3; i++) {
        const drip = (Math.floor(this.animClock * 4 + i * 1.7) % 5) * 2;
        ctx.fillStyle = '#0c0a10';
        ctx.fillRect(-8 + i * 6, top + 6 + drip, 2, 6);
      }
      ctx.fillStyle = Math.floor(this.animClock * 3) % 2 ? '#7ab8a0' : '#b87ac8';
      ctx.fillRect(-4, top + 6, 4, 2);
    }
    // Vong 17 — cai thien D: Nguoi Chim vua loi nuoc thi vet uot lap lanh tren nguoi
    if (this.wetTimer > 0 && this.oilTimer <= 0) {
      const wtop = -drawH + 10;
      ctx.fillStyle = Math.floor(this.animClock * 3) % 2 ? '#9fd8e8' : '#7ab8d8';
      for (let i = 0; i < 3; i++) {
        const wdrip = (Math.floor(this.animClock * 4 + i * 1.7) % 4) * 2;
        ctx.fillRect(-8 + i * 6, wtop + 4 + wdrip, 2, 5);
      }
    }
    // Người Chìm rise out of the river: submerged deeper while emerging, then wading
    // Troi len theo 3 nac ro rang (chi con dau -> ngang vai -> ca nguoi) thay vi chim dan deu
    const emStep = this.emergeTimer > 0 ? Math.ceil((this.emergeTimer / 1.2) * 3) : 0;
    const sub = Math.max(this.wadeDepth, emStep > 0 ? (emStep / 3) * drawH * 0.85 : 0);
    if (sub > 0) renderWadeOverlay(ctx, drawW * 0.3, Math.min(sub, drawH - 4), this.animClock, this.id);
    ctx.restore();

    if (this.type !== ZombieType.BOSS && (this.health < this.maxHealth || this.type === ZombieType.TANK || this.affix !== 'NONE')) {
      const barW = 28;
      const barH = 4;
      const barX = zx - 14;
      const barY = zy - drawH - 6;
      const hpPct = Math.max(0, this.health / this.maxHealth);

      ctx.fillStyle = '#060812';
      ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
      ctx.fillStyle = this.freezeTimer > 0 ? '#2de2e6' : hpPct > 0.45 ? '#64c496' : hpPct > 0.2 ? '#ffb838' : '#d94a38';
      ctx.fillRect(barX, barY, Math.round(barW * hpPct * 0.5) * 2, barH);
    }
  }

  /**
   * Night visibility, drawn AFTER the lighting pass so the dark does not swallow it: a faint
   * cold rim-light lifting the silhouette off the black water, plus two small eye glints.
   * Deliberately dim — the drowned stay scary, just no longer invisible. Bosses already
   * carry their own light (and folk bosses their own rendering), so both skip this. A far
   * stalker keeps its stealth: no glow until it is close enough to spot anyway.
   */
  renderNightGlow(ctx: CanvasRenderingContext2D, assets: GameAssets | undefined, playerPos?: { x: number; y: number }, bloodMoon: boolean = false) {
    if (this.isDead || this.folk || this.type === ZombieType.BOSS) return;
    if (this.type === ZombieType.STALKER && playerPos && Math.hypot(playerPos.x - this.x, playerPos.y - this.y) > 230) return;
    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    const drawH = (pSheet?.frameH ?? 28) * (pSheet?.tints ? 1 : 2);
    const facingLeft = Math.cos(this.angle) < 0;
    // Eye glints in flipped local coords (+x faces the player): upright bodies share the
    // violet-eye convention from renderChapterSkin, crawlers carry their head out front
    const eyes: [number, number][] =
      this.type === ZombieType.SPITTER || this.type === ZombieType.STALKER
        ? [[16, -drawH + 10], [20, -drawH + 10]]
        : this.type === ZombieType.SUMMONER
          ? [[0, -drawH + 14], [4, -drawH + 14]]
          : [[6, -drawH + 16], [10, -drawH + 16]];
    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y));
    if (facingLeft) ctx.scale(-1, 1);
    ctx.globalCompositeOperation = 'lighter';
    // Audit 6.3: halo bake san, ve bang drawImage (truoc day 1-2 gradient moi con moi khung)
    const haloR = drawH * 1.05;
    ctx.drawImage(haloSprite('night', 64, [[0, 'rgba(190, 225, 200, 0.22)'], [1, 'rgba(190, 225, 200, 0)']]), -haloR, -drawH * 0.45 - haloR, haloR * 2, haloR * 2);
    if (bloodMoon) {
      ctx.drawImage(haloSprite('night-blood', 64, [[0, 'rgba(255, 60, 40, 0.24)'], [1, 'rgba(255, 60, 40, 0)']]), -haloR, -drawH * 0.45 - haloR, haloR * 2, haloR * 2);
      ctx.fillStyle = '#ff5a3c';
    } else {
      ctx.fillStyle = '#eaffb0';
    }
    // Rim-light: duong sang mo tren dinh dau/vai, tach silhouette khoi nen nuoc toi
    const drawW = (pSheet?.frameW ?? 28) * (pSheet?.tints ? 1 : 2);
    ctx.fillStyle = 'rgba(200, 235, 210, 0.5)';
    ctx.fillRect(-Math.round(drawW * 0.35), -drawH + 2, Math.round(drawW * 0.7), 2);
    ctx.fillStyle = bloodMoon ? '#ff5a3c' : '#eaffb0';
    for (const [ex, ey] of eyes) {
      ctx.fillRect(ex - 1, ey, 4, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ex, ey, 2, 2);
      ctx.fillStyle = bloodMoon ? '#ff5a3c' : '#eaffb0';
    }
    ctx.restore();
  }

  /** Draws vertically flipped 1:1 pixel reflection anchored at feet for Kingdom Two Crowns water surface */
  renderReflection(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    if (this.isDead) return;
    const pSheet = assets?.getPixelZombieSheet(this.type, this.bossVariant);
    if (!pSheet || !GameAssets.isReady(pSheet.img)) return;
    const facingLeft = Math.cos(this.angle) < 0;
    const drawW = pSheet.frameW * (pSheet.tints ? 1 : 2);
    const drawH = pSheet.frameH * (pSheet.tints ? 1 : 2);
    const walkFps = Math.max(8, Math.min(16, Math.round(7 + this.currentSpeed / 18)));
    const frame = Math.floor(this.animClock * walkFps) % pSheet.cols;

    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y + 4));
    ctx.scale(facingLeft ? -1 : 1, -1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, frame, drawW, drawH, 2);
    ctx.restore();
  }
}
