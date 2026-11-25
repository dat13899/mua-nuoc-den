import { WeaponInstance } from './weapons';
import { WeaponType, PlayerModifiers, PerkId, MetaSaveData, OperatorConfig, OperatorId, Vec2 } from './types';
import { getOperatorById } from './operators';
import { Bullet } from './bullet';
import { GameAssets } from './assets';
import { LowerBodyRig, VerletChain } from './kinematics';
import { drawPixelLine, snapWorldPx } from './palette';

export class Player {
  x: number = 0;
  y: number = 0;
  radius: number = 18;
  baseSpeed: number = 250;
  currentSpeed: number = 250;
  speedMultiplier: number = 1.0;

  operator: OperatorConfig;

  maxHealth: number = 100;
  health: number = 100;
  maxArmor: number = 25;
  armor: number = 25;
  isDead: boolean = false;

  // Economy & Gear
  cash: number = 60;
  landmines: number = 2;
  turrets: number = 1;
  grenades: number = 2;
  maxGrenades: number = 3;
  grenadeRegenTimer: number = 0;
  grenadeRegenInterval: number = 11.0;

  // Perks & Modifiers
  acquiredPerks: PerkId[] = [];
  modifiers: PlayerModifiers = {
    damageMult: 1.0,
    fireRateMult: 1.0,
    reloadSpeedMult: 1.0,
    moveSpeedMult: 1.0,
    mudImmune: false,
    piercingCount: 0,
    lifeOnKill: 0,
    dashCooldownMult: 1.0,
    critChance: 0.08,
    critMult: 1.85,
    explosionScale: 1.0,
    turretPowerMult: 1.0,
    cryoOnHitChance: 0,
    fireImmune: false,
  };

  aimAngle: number = 0;
  moveAngle: number = 0;
  velX: number = 0;
  velY: number = 0;
  slippingOnIce: boolean = false;

  // Breakthrough: Verlet Cloth/Hose, Phase-Parry & Glory Execution
  verletScarf: VerletChain;
  parryWindowTimer: number = 0;
  parryFlashTimer: number = 0;
  isExecuting: boolean = false;
  executeTimer: number = 0;
  executeDuration: number = 0.14;
  executeStart: Vec2 = { x: 0, y: 0 };
  executeTarget: Vec2 = { x: 0, y: 0 };

  // Multi-charge Dash mechanic
  isDashing: boolean = false;
  dashDuration: number = 0.17;
  dashTimer: number = 0;
  dashCooldown: number = 1.8;
  dashCooldownTimer: number = 0;
  dashCharges: number = 1;
  maxDashCharges: number = 1;
  dashSpeedMultiplier: number = 3.2;
  dashDir: { x: number; y: number } = { x: 0, y: 0 };

  // Operator Ultimate [F]
  ultimateCooldownTimer: number = 0;
  bulletTimeTimer: number = 0;

  weapons: WeaponInstance[] = [];
  currentWeaponIndex: number = 0;

  hurtFlashTimer: number = 0;
  muzzleFlashTimer: number = 0;
  shootAnimTimer: number = 0;
  animClock: number = 0;
  recoilOffset: number = 0;
  walkCycle: number = 0;
  isMoving: boolean = false;
  isOverdrive: boolean = false;

  constructor(x: number, y: number, meta?: MetaSaveData, operatorId: OperatorId = 'VANGUARD') {
    this.x = x;
    this.y = y;
    this.operator = getOperatorById(operatorId);
    this.verletScarf = new VerletChain(6, operatorId === 'PYRO' ? 7.8 : 7.0, 0.84);
    this.verletScarf.reset(x, y, Math.PI);

    this.maxHealth = 100 + this.operator.baseHpBonus;
    this.maxArmor = this.operator.baseArmor;
    this.modifiers.moveSpeedMult = this.operator.baseSpeedMult;
    this.modifiers.critChance += this.operator.baseCritBonus;
    this.modifiers.fireImmune = this.operator.fireImmune;
    if (this.operator.id === 'PYRO') this.modifiers.explosionScale += 0.25;
    if (this.operator.id === 'TECHNICIAN') this.modifiers.turretPowerMult += 0.25;

    this.maxDashCharges = this.operator.maxDashCharges;
    this.dashCharges = this.maxDashCharges;
    this.turrets = 1 + this.operator.extraTurrets;
    this.landmines = 2 + this.operator.extraMines;
    this.grenades = 2 + this.operator.extraGrenades;
    this.maxGrenades = 3 + this.operator.extraGrenades;

    if (meta) {
      this.maxHealth += meta.upgrades.hpRank * 15;
      this.maxArmor += meta.upgrades.armorRank * 15;
      this.cash = 60 + meta.upgrades.cashRank * 45;
      this.modifiers.critChance += meta.upgrades.critRank * 0.05;
      this.modifiers.moveSpeedMult += meta.upgrades.speedRank * 0.04;
      this.landmines += meta.upgrades.gearRank;
      const bonusG = Math.floor(meta.upgrades.gearRank / 2);
      this.maxGrenades += bonusG;
      this.grenades = Math.min(this.maxGrenades, this.grenades + bonusG);
    }

    this.health = this.maxHealth;
    this.armor = this.maxArmor;

    this.weapons = [
      new WeaponInstance(WeaponType.PISTOL, true, Infinity),
      new WeaponInstance(WeaponType.SHOTGUN, false, 36),
      new WeaponInstance(WeaponType.RIFLE, false, 120),
      new WeaponInstance(WeaponType.GRENADE_LAUNCHER, false, 12),
      new WeaponInstance(WeaponType.FLAMETHROWER, false, 160),
      new WeaponInstance(WeaponType.TESLA_CANNON, false, 36),
      new WeaponInstance(WeaponType.RAILGUN, false, 16),
      new WeaponInstance(WeaponType.MINIGUN, false, 240),
    ];
  }

  get activeWeapon(): WeaponInstance {
    return this.weapons[this.currentWeaponIndex];
  }

  getEffectiveDashCooldown(): number {
    return this.dashCooldown * this.modifiers.dashCooldownMult;
  }

  update(dt: number, resolveCollision?: () => void) {
    if (this.isDead) return;

    this.activeWeapon.update(dt);

    if (this.ultimateCooldownTimer > 0) {
      this.ultimateCooldownTimer = Math.max(0, this.ultimateCooldownTimer - dt);
    }

    if (this.bulletTimeTimer > 0) {
      this.bulletTimeTimer = Math.max(0, this.bulletTimeTimer - dt);
    }
    if (this.parryWindowTimer > 0) {
      this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    }
    if (this.parryFlashTimer > 0) {
      this.parryFlashTimer = Math.max(0, this.parryFlashTimer - dt);
    }

    // Dash charge regeneration
    if (this.dashCharges < this.maxDashCharges) {
      this.dashCooldownTimer -= dt;
      if (this.dashCooldownTimer <= 0) {
        this.dashCharges++;
        if (this.dashCharges < this.maxDashCharges) {
          this.dashCooldownTimer = this.getEffectiveDashCooldown();
        } else {
          this.dashCooldownTimer = 0;
        }
      }
    }

    if (this.grenades < this.maxGrenades) {
      this.grenadeRegenTimer += dt;
      if (this.grenadeRegenTimer >= this.grenadeRegenInterval) {
        this.grenadeRegenTimer = 0;
        this.grenades++;
      }
    } else {
      this.grenadeRegenTimer = 0;
    }

    if (this.isExecuting) {
      this.executeTimer -= dt;
      const t = Math.min(1, Math.max(0, 1 - this.executeTimer / this.executeDuration));
      const ease = 1 - (1 - t) * (1 - t);
      this.x = this.executeStart.x + (this.executeTarget.x - this.executeStart.x) * ease;
      this.y = this.executeStart.y + (this.executeTarget.y - this.executeStart.y) * ease;
      if (resolveCollision) resolveCollision();
      if (this.executeTimer <= 0) {
        this.isExecuting = false;
      }
    } else if (this.isDashing) {
      const subSteps = 4;
      const stepDt = Math.min(dt, this.dashTimer) / subSteps;
      const dashSpeed =
        this.baseSpeed * this.modifiers.moveSpeedMult * (this.isOverdrive ? 1.15 : 1.0) * this.dashSpeedMultiplier;

      for (let s = 0; s < subSteps; s++) {
        this.x += this.dashDir.x * dashSpeed * stepDt;
        this.y += this.dashDir.y * dashSpeed * stepDt;
        if (resolveCollision) resolveCollision();
      }

      this.dashTimer -= dt;
      if (this.dashTimer <= 0) {
        this.isDashing = false;
      }
    } else if (this.slippingOnIce && !this.isMoving) {
      this.x += this.velX * dt;
      this.y += this.velY * dt;
      const slideDecay = Math.exp(-2.8 * dt);
      this.velX *= slideDecay;
      this.velY *= slideDecay;
      if (Math.hypot(this.velX, this.velY) < 12) {
        this.velX = 0;
        this.velY = 0;
      }
    }

    if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer -= dt;
    if (this.shootAnimTimer > 0) this.shootAnimTimer = Math.max(0, this.shootAnimTimer - dt);
    this.animClock += dt;
    if (this.recoilOffset > 0) {
      this.recoilOffset = Math.max(0, this.recoilOffset - dt * 28);
    }

    // Update 6-node Verlet scarf / fuel hose / telemetry cable from operator neck/shoulder in 3/4 view
    const facingSign = Math.cos(this.aimAngle) >= 0 ? 1 : -1;
    const shoulderX = this.x - facingSign * 5;
    const shoulderY = this.y - 22;
    const windX = Math.cos(this.animClock * 1.9) * 0.25 - this.velX * 0.009;
    const windY = Math.sin(this.animClock * 2.3) * 0.2 - this.velY * 0.006;
    this.verletScarf.update(shoulderX, shoulderY, this.animClock, windX, windY);

    this.speedMultiplier = 1.0;
    this.slippingOnIce = false;
  }

  move(dir: { x: number; y: number }, dt: number) {
    if (this.isDead || this.isDashing || this.isExecuting) return;

    if (dir.x !== 0 || dir.y !== 0) {
      this.isMoving = true;
      this.walkCycle += dt * 13;
      const terrainFactor = this.modifiers.mudImmune ? 1.0 : this.speedMultiplier;
      const feverSpeed = this.isOverdrive ? 1.14 : 1.0;
      this.currentSpeed = this.baseSpeed * this.modifiers.moveSpeedMult * feverSpeed * terrainFactor;
      const targetVx = dir.x * this.currentSpeed;
      const targetVy = dir.y * this.currentSpeed;
      const accel = this.slippingOnIce ? Math.min(1, dt * 6.5) : 1.0;
      this.velX += (targetVx - this.velX) * accel;
      this.velY += (targetVy - this.velY) * accel;
      this.x += this.velX * dt;
      this.y += this.velY * dt;

      const targetMoveAngle = Math.atan2(this.velY, this.velX);
      let aDiff = targetMoveAngle - this.moveAngle;
      while (aDiff > Math.PI) aDiff -= Math.PI * 2;
      while (aDiff < -Math.PI) aDiff += Math.PI * 2;
      this.moveAngle += aDiff * Math.min(1, dt * 16);
    } else {
      this.isMoving = false;
      if (!this.slippingOnIce) {
        this.velX = 0;
        this.velY = 0;
      }
    }
  }

  triggerDash(dir: { x: number; y: number }): boolean {
    if (this.isDashing || this.isExecuting || this.dashCharges <= 0 || this.isDead) return false;

    if (dir.x === 0 && dir.y === 0) {
      this.dashDir = { x: Math.cos(this.aimAngle), y: Math.sin(this.aimAngle) };
    } else {
      this.dashDir = { x: dir.x, y: dir.y };
    }

    this.moveAngle = Math.atan2(this.dashDir.y, this.dashDir.x);
    this.isDashing = true;
    this.dashTimer = this.dashDuration;
    this.parryWindowTimer = 0.17;
    this.dashCharges--;
    if (this.dashCooldownTimer <= 0) {
      this.dashCooldownTimer = this.getEffectiveDashCooldown();
    }
    this.verletScarf.applyImpulse(this.dashDir.x * 22, this.dashDir.y * 22);
    return true;
  }

  triggerExecute(targetX: number, targetY: number) {
    this.isDashing = false;
    this.isExecuting = true;
    this.executeTimer = this.executeDuration;
    this.executeStart = { x: this.x, y: this.y };
    this.executeTarget = { x: targetX, y: targetY };
    this.aimAngle = Math.atan2(targetY - this.y, targetX - this.x);
    this.moveAngle = this.aimAngle;
    this.verletScarf.applyImpulse(Math.cos(this.aimAngle) * 26, Math.sin(this.aimAngle) * 26);
  }

  switchWeapon(index: number): boolean {
    if (index >= 0 && index < this.weapons.length) {
      if (this.weapons[index].isUnlocked && index !== this.currentWeaponIndex) {
        this.currentWeaponIndex = index;
        return true;
      }
    }
    return false;
  }

  cycleWeapon(dir: number): boolean {
    const unlocked = this.weapons
      .map((w, idx) => ({ w, idx }))
      .filter((item) => item.w.isUnlocked);

    if (unlocked.length <= 1) return false;

    const currentPos = unlocked.findIndex((item) => item.idx === this.currentWeaponIndex);
    const nextPos = (currentPos + (dir > 0 ? 1 : -1) + unlocked.length) % unlocked.length;
    this.currentWeaponIndex = unlocked[nextPos].idx;
    return true;
  }

  shoot(): {
    bullets: Bullet[];
    isRailgunShot: boolean;
    barrelPos: { x: number; y: number };
    damage: number;
    isCrit: boolean;
    isAwakened: boolean;
    isOvercharged: boolean;
    shotCounter: number;
  } | null {
    if (this.isDead || this.isDashing || this.isExecuting) return null;

    const weapon = this.activeWeapon;
    if (!weapon.canShoot()) {
      if (weapon.currentAmmo === 0 && !weapon.isReloading) {
        weapon.startReload(this.modifiers.reloadSpeedMult);
      }
      return null;
    }

    const isOvercharged = weapon.activeReloadBonus;
    const isAwakened = weapon.isAwakened;
    const feverRate = this.isOverdrive ? 1.22 : 1.0;
    weapon.onShoot(this.modifiers.fireRateMult * feverRate, this.modifiers.reloadSpeedMult);
    this.muzzleFlashTimer = 0.065;
    this.shootAnimTimer = 0.167; // 4 frames @ 24 FPS
    this.recoilOffset =
      weapon.config.type === WeaponType.SHOTGUN ||
      weapon.config.type === WeaponType.GRENADE_LAUNCHER ||
      weapon.config.type === WeaponType.RAILGUN
        ? 6.5
        : weapon.config.type === WeaponType.FLAMETHROWER
          ? 1.5
          : 3.5;

    this.verletScarf.applyImpulse(-Math.cos(this.aimAngle) * 4.5, -Math.sin(this.aimAngle) * 4.5);

    const config = weapon.config;
    const gunOffset = config.type === WeaponType.PISTOL ? 24 : 33;
    const gunSide = 6;
    const barrelX = this.x + Math.cos(this.aimAngle) * gunOffset - Math.sin(this.aimAngle) * gunSide;
    const barrelY = this.y + Math.sin(this.aimAngle) * gunOffset + Math.cos(this.aimAngle) * gunSide;

    const overchargeMult = isOvercharged ? 1.35 : 1.0;
    const overchargePierce = isOvercharged ? 1 : 0;
    const totalDmgMult = this.modifiers.damageMult * weapon.getUpgradeDamageMult() * overchargeMult;
    const bulletTimeCritBonus = this.bulletTimeTimer > 0 ? 0.4 : 0;

    if (config.isRailgun) {
      const isCrit = Math.random() < this.modifiers.critChance + bulletTimeCritBonus;
      const finalDmg = Math.round(config.damage * totalDmgMult * (isCrit ? this.modifiers.critMult : 1));
      return {
        bullets: [],
        isRailgunShot: true,
        barrelPos: { x: barrelX, y: barrelY },
        damage: finalDmg,
        isCrit,
        isAwakened,
        isOvercharged,
        shotCounter: weapon.shotCounter,
      };
    }

    const bullets: Bullet[] = [];
    const pelletTotal =
      isAwakened && config.type === WeaponType.PISTOL ? 2 : config.bulletsPerShot;

    for (let i = 0; i < pelletTotal; i++) {
      const spreadAngle = (Math.random() - 0.5) * config.spread * 2;
      const finalAngle = this.aimAngle + spreadAngle;
      const isCrit = Math.random() < this.modifiers.critChance + bulletTimeCritBonus;
      const finalMult = isCrit ? totalDmgMult * this.modifiers.critMult : totalDmgMult;

      const bullet = new Bullet(
        barrelX,
        barrelY,
        finalAngle,
        config,
        finalMult,
        this.modifiers.piercingCount + overchargePierce,
        isCrit,
        this.modifiers.explosionScale * (isAwakened && config.type === WeaponType.GRENADE_LAUNCHER ? 1.25 : 1.0)
      );
      bullet.isOvercharged = isOvercharged;
      if (isOvercharged) {
        bullet.speed *= 1.18;
        bullet.vx = Math.cos(finalAngle) * bullet.speed;
        bullet.vy = Math.sin(finalAngle) * bullet.speed;
      }
      if (isAwakened) {
        if (config.type === WeaponType.SHOTGUN) {
          bullet.isDragonBreath = true;
        } else if (config.type === WeaponType.RIFLE) {
          bullet.bouncesLeft = 1;
        } else if (config.type === WeaponType.MINIGUN && weapon.heatLevel >= 0.7) {
          bullet.isExplosive = true;
          bullet.explosiveRadius = 58;
        }
      }
      bullets.push(bullet);
    }

    return {
      bullets,
      isRailgunShot: false,
      barrelPos: { x: barrelX, y: barrelY },
      damage: 0,
      isCrit: false,
      isAwakened,
      isOvercharged,
      shotCounter: weapon.shotCounter,
    };
  }

  reload(): boolean {
    if (this.isDead || this.isDashing || this.isExecuting) return false;
    return this.activeWeapon.startReload(this.modifiers.reloadSpeedMult);
  }

  takeDamage(amount: number): boolean {
    if (this.isDead || this.isDashing || this.isExecuting) return false;

    let remaining = amount;
    if (this.armor > 0) {
      // Armor absorbs 75% of incoming damage
      const absorbed = Math.min(this.armor, Math.ceil(amount * 0.75));
      this.armor -= absorbed;
      remaining -= absorbed;
    }

    this.health -= remaining;
    this.hurtFlashTimer = 0.16;

    if (this.health <= 0) {
      this.health = 0;
      this.isDead = true;
    }
    return true;
  }

  heal(amount: number) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  restoreArmor(amount: number) {
    this.armor = Math.min(this.maxArmor, this.armor + amount);
  }

  render(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    if (this.isDead) return;

    // Layer 0: 6-node Verlet dynamic cloth / hose / telemetry cable in world space
    const opId = this.operator.id;
    const scarfColor =
      opId === 'PHANTOM'
        ? '#c084fc'
        : opId === 'PYRO'
          ? '#f97316'
          : opId === 'TECHNICIAN'
            ? '#38bdf8'
            : '#ff5e3a';
    const scarfGlow = this.parryFlashTimer > 0 || this.activeWeapon.activeReloadBonus ? '#2de2e6' : this.operator.accentColor;
    this.verletScarf.renderRibbon(ctx, opId === 'PYRO' ? 4 : 5, 2, scarfColor, scarfGlow, this.isExecuting ? 0.98 : 0.88);

    const px = snapWorldPx(this.x);
    const py = snapWorldPx(this.y);
    const facingLeft = Math.cos(this.aimAngle) < 0;
    const aimingUp = Math.sin(this.aimAngle) < -0.25;
    const wType = this.activeWeapon.config.type;
    const rx = snapWorldPx(-this.recoilOffset);
    const bob = this.isMoving ? Math.round(Math.abs(Math.sin(this.walkCycle))) * 2 : 0;

    ctx.save();
    ctx.translate(px, py);

    // Ground contact shadow & 1px pixel status framing on floor
    ctx.fillStyle = 'rgba(6, 8, 18, 0.58)';
    ctx.fillRect(-16, -4, 32, 8);

    LowerBodyRig.renderLegs(
      ctx,
      this.moveAngle,
      this.isMoving || Math.hypot(this.velX, this.velY) > 28,
      this.walkCycle,
      '#060812',
      this.operator.accentColor
    );

    if (this.parryWindowTimer > 0 || this.parryFlashTimer > 0) {
      ctx.strokeStyle = '#2de2e6';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -10, 40, 18);
    } else if (this.activeWeapon.activeReloadBonus) {
      ctx.strokeStyle = '#ffb838';
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -8, 36, 14);
    } else if (this.isOverdrive || this.bulletTimeTimer > 0) {
      ctx.strokeStyle = this.bulletTimeTimer > 0 ? '#d96eff' : '#ffb838';
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -8, 36, 14);
    }

    const pSheet = assets?.pixelOperatorSheets[this.operator.id];
    const hasPixelSheet = Boolean(pSheet && GameAssets.isReady(pSheet.img));
    const frameCount = pSheet?.cols ?? 8;
    const animFrame = this.isDashing
      ? Math.min(frameCount - 1, 2)
      : this.isMoving
        ? Math.floor(this.animClock * 15) % frameCount
        : Math.floor(this.animClock * 4) % 2;

    // Select nearest of 16 pre-baked pixel rotation angles (ZERO canvas rotate distortion!)
    const normA = ((this.aimAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const angleIdx = Math.round((normA / (Math.PI * 2)) * 16) % 16;

    const drawWeapon = () => {
      const mountX = facingLeft ? -4 : 4;
      const mountY = -20 - bob;

      if (!this.isDashing) {
        const lColor = this.activeWeapon.config.isRailgun
          ? 'rgba(217, 110, 255, 0.55)'
          : this.activeWeapon.config.isTesla
            ? 'rgba(45, 226, 230, 0.45)'
            : 'rgba(217, 74, 56, 0.4)';
        drawPixelLine(
          ctx,
          mountX + Math.cos(this.aimAngle) * 18,
          mountY + Math.sin(this.aimAngle) * 18,
          mountX + Math.cos(this.aimAngle) * 170,
          mountY + Math.sin(this.aimAngle) * 170,
          lColor,
          2
        );
      }

      const wpSheet = assets?.pixelWeaponsRot[wType];
      if (wpSheet && GameAssets.isReady(wpSheet.img)) {
        const ox = snapWorldPx(mountX + Math.cos(this.aimAngle) * (rx * 0.5));
        const oy = snapWorldPx(mountY + Math.sin(this.aimAngle) * (rx * 0.5));
        ctx.save();
        ctx.translate(ox, oy);
        // 24x24 native pixels * 2 world units = exact 48x48 world units = 1:1 true pixels!
        GameAssets.drawSheetFrame(ctx, wpSheet, angleIdx, 48, 48);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(mountX, mountY);
        ctx.rotate(this.aimAngle);
        if (facingLeft) ctx.scale(1, -1);
        this.renderWeaponModel(ctx, wType, rx);
        ctx.restore();
      }

      if (this.muzzleFlashTimer > 0 && wType !== WeaponType.FLAMETHROWER) {
        const dist = wType === WeaponType.PISTOL ? 22 : 30;
        const fx = snapWorldPx(mountX + Math.cos(this.aimAngle) * dist);
        const fy = snapWorldPx(mountY + Math.sin(this.aimAngle) * dist);
        ctx.fillStyle = this.activeWeapon.config.color;
        ctx.fillRect(fx - 6, fy - 6, 12, 12);
        ctx.fillStyle = '#fff099';
        ctx.fillRect(fx - 2, fy - 2, 4, 4);
      }
    };

    if (aimingUp) drawWeapon();

    // Dash afterimage ghost (1:1 texel-snapped)
    if (this.isDashing && hasPixelSheet) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.translate(snapWorldPx(-this.dashDir.x * 18), snapWorldPx(-this.dashDir.y * 12));
      if (facingLeft) ctx.scale(-1, 1);
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, 56, 56, 2);
      ctx.restore();
    }

    if (hasPixelSheet) {
      ctx.save();
      if (facingLeft) ctx.scale(-1, 1);
      // 28x28 native pixels * 2 world units = exact 56x56 = ZERO mixels!
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, 56, 56, 2 - bob);
      if (this.hurtFlashTimer > 0) {
        ctx.fillStyle = 'rgba(217, 74, 56, 0.58)';
        ctx.fillRect(-14, -48, 28, 44);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = this.hurtFlashTimer > 0 ? '#d94a38' : this.operator.jacketColor;
      ctx.fillRect(-12, -38 - bob, 24, 38);
      ctx.fillStyle = this.operator.visorColor;
      ctx.fillRect(facingLeft ? -10 : 2, -34 - bob, 8, 5);
    }

    if (!aimingUp) drawWeapon();

    ctx.restore();
  }

  /** Draws vertically flipped 1:1 pixel reflection anchored at feet for Kingdom Two Crowns water surface */
  renderReflection(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    if (this.isDead) return;
    const pSheet = assets?.pixelOperatorSheets[this.operator.id];
    if (!pSheet || !GameAssets.isReady(pSheet.img)) return;
    const facingLeft = Math.cos(this.aimAngle) < 0;
    const frameCount = pSheet.cols;
    const animFrame = this.isDashing
      ? Math.min(frameCount - 1, 2)
      : this.isMoving
        ? Math.floor(this.animClock * 15) % frameCount
        : Math.floor(this.animClock * 4) % 2;

    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y + 4));
    ctx.scale(facingLeft ? -1 : 1, -1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, 56, 56, 2);
    ctx.restore();
  }

  private renderWeaponModel(ctx: CanvasRenderingContext2D, wType: WeaponType, rx: number) {
    if (wType === WeaponType.PISTOL) {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10 + rx, 4, 14, 4.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10 + rx, 4, 5, 4.5);
    } else if (wType === WeaponType.SHOTGUN) {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(4 + rx, 4, 9, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(12 + rx, 3.5, 19, 5.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(16 + rx, 4, 7, 5);
    } else if (wType === WeaponType.RIFLE) {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(3 + rx, 4, 8, 4.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11 + rx, 3.5, 20, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(15 + rx, 8, 5, 4);
    } else if (wType === WeaponType.GRENADE_LAUNCHER) {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(4 + rx, 3, 9, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(12 + rx, 2.5, 18, 7.5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(25 + rx, 2.5, 4, 7.5);
    } else if (wType === WeaponType.FLAMETHROWER) {
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(-16, -6, 7, 12);
      ctx.fillStyle = '#334155';
      ctx.fillRect(8 + rx, 3, 21, 6);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(26 + rx, 2, 6, 8);
    } else if (wType === WeaponType.TESLA_CANNON) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(6 + rx, 3, 24, 6);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(17 + rx, 2, 3, 8);
      ctx.fillRect(23 + rx, 2, 3, 8);
    } else if (wType === WeaponType.RAILGUN) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4 + rx, 2.5, 28, 7);
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(12 + rx, 4.5, 20, 3);
    } else {
      // Vulcan Minigun multi-barrel rotary block
      ctx.fillStyle = '#334155';
      ctx.fillRect(5 + rx, 2, 13, 8);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(18 + rx, 2.5, 16, 2);
      ctx.fillRect(18 + rx, 5.2, 16, 2);
      ctx.fillRect(18 + rx, 7.8, 16, 2);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(29 + rx, 2, 3, 8.5);
    }
  }
}
