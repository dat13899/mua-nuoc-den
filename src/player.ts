import type { SpriteSheetMeta } from './assets';
import { WeaponInstance, createSharedAmmoPool } from './weapons';
import type { SharedAmmoPool } from './weapons';
import { createInitialRunFrameState } from './weapon_frames';
import type { RunFrameState } from './weapon_frames';
import { computeFrameStats, WEAPON_TO_FRAME, weaponIndexForFrame } from './frame_effects';
import type { FrameCombatStats } from './frame_effects';
import type { WeaponFrameId } from './types';
import { WeaponType, PlayerModifiers, PerkId, MetaSaveData, OperatorConfig, OperatorId, Vec2 } from './types';
import { startCashFor, endlessDmgMult, hasPermanentMod } from './bigupdate';
import { getOperatorById } from './operators';
import { Bullet } from './bullet';
import { GameAssets } from './assets';
import { renderWadeOverlay, renderSkiffHull, renderBananaRaft } from './delta_render';
import { VerletChain } from './kinematics';
import { drawContactShadow, drawPixelLine, snapWorldPx } from './palette';
import { FOLK_FRAME, heldGuns, GUN_ANGLES } from './sprite_gen';

/** Hero v11 sheet (hero_v11.json): 10 anim x 3 huong S/E/N, khung 64x64, 8 cot.
    Hang = co so + (S:0, E:5, N:10); frame tuyet doi = row*8 + col.
    Hero v12 (hero_v12.json, redraw-chars) DUNG CHUNG bang nay — cung layout
    hang/khung/ms, chi khac diem tay (handByDir trong assets.ts).
    Hero forge (hero_forge.json, agent-sprite-forge PixelSpec) CUNG DUNG CHUNG
    bang nay — cung layout hang/khung/ms + diem tay giong he v12. */
export type HeroV11Dir = 'S' | 'E' | 'N';
const HERO_V11_ROWS: Record<string, number> = {
  idle: 0, walk: 1, shoot: 2, hurt: 3, die: 4,
  melee: 15, dash: 16, wade: 17, throw: 18, interact: 19,
};
const HERO_V11_DIR_OFF: Record<HeroV11Dir, number> = { S: 0, E: 5, N: 10 };
const HERO_V11_FRAMES: Record<string, number> = {
  idle: 4, walk: 8, shoot: 2, hurt: 1, die: 5,
  melee: 4, dash: 3, wade: 6, throw: 3, interact: 2,
};
/** ms/khung — giong JSON (idle 180, walk 90, shoot 60, hurt 120, die 120,
    melee 70, dash 60, wade 120, throw 80, interact 200). */
const HERO_V11_MS: Record<string, number> = {
  idle: 180, walk: 90, shoot: 60, hurt: 120, die: 120,
  melee: 70, dash: 60, wade: 120, throw: 80, interact: 200,
};
/** Tong thoi gian 1 luot anim khong loop (ms) */
const HERO_V11_DUR: Record<string, number> = {
  shoot: 120, hurt: 120, die: 600, melee: 280, dash: 180, throw: 240,
};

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
  /** What the player visibly carries (set by Game each frame on river maps) */
  gear: { bamboo: boolean; oil: boolean; charms: string[]; jar: number; hat: boolean } = { bamboo: false, oil: false, charms: [], jar: 0, hat: false };

  weapons: WeaponInstance[] = [];
  currentWeaponIndex: number = 0;
  /** Huong C phase 3 — kho dan chung duy nhat cho moi sung (tru Luc Cu +
   *  No dan vo han). Moi WeaponInstance.reserveAmmo doc/ghi qua pool nay,
   *  nen nap dan o sung nao cung tru cung 1 kho; cong dan chi can cong 1
   *  lan vao day (KHONG loop qua tung sung nua — loop cu cong N lan). */
  ammoPool: SharedAmmoPool = createSharedAmmoPool();
  /** So dan chung con lai (0 khi het — chi Luc Cu/No van ban duoc). */
  get commonAmmo(): number {
    return this.ammoPool.value;
  }
  /** Cong (am > 0) / tru (am < 0) dan chung; khong de am. */
  addCommonAmmo(amount: number): void {
    this.ammoPool.value = Math.max(0, this.ammoPool.value + amount);
  }
  /** Huong C phase 1: trang thai khung sung theo run (KHONG luu save).
   *  Player moi = run moi (startNewRun tao new Player) nen reset tu nhien
   *  ve chi Luc Cu Lv.1; draft/len cap o phase 2 thao tac tren field nay. */
  runFrames: RunFrameState = createInitialRunFrameState();
  /** Cache so khung da phan giai (key = frameId + pick da chon). */
  private frameStatsCache = new Map<string, FrameCombatStats>();
  /** Thoi diem phat ban gan nhat (ms) — cho Ban Ca C "tu luc" (ban sau
   *  khi ngam >= chargeSec thi x dmg). */
  private lastShotAtMs: number = 0;

  hurtFlashTimer: number = 0;
  muzzleFlashTimer: number = 0;
  shootAnimTimer: number = 0;
  /** Hero v11: thoi gian con lai cua anim melee/throw/interact (s) — game.ts dat
      khi vung dao / nem / tuong tac; resolver doc de chon khung. */
  meleeAnimT: number = 0;
  meleeAnimDur: number = 0.28;
  throwAnimT: number = 0;
  interactAnimT: number = 0;
  /** Hero v11: moc thoi gian chet (performance.now, ms) — render() ve anim die
      trong 0.6s sau khi chet roi moi an han (update() dung som khi isDead). */
  deathAtMs: number = 0;
  animClock: number = 0;
  recoilOffset: number = 0;
  /** 0..1: rises with every shot, cools off; a hot barrel smokes and then glows red */
  barrelHeat = 0;
  /** River maps only (set by the game): a barrel that hits full heat jams for a moment */
  heatJams = false;
  jamTimer = 0;
  /** Mech 17-26: Kẻ Gào — choáng 1s (không di chuyển/bắn/dash được).
   * Tick ở cuối Player.update như jamTimer/ghostT. */
  stunTimer: number = 0;
  /** Cooling speed multiplier the game sets each frame (wading, rain) */
  coolMult = 1;
  /** Held in place (ma da hands): movement crawls until it is cleared */
  rooted = false;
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
      this.maxHealth += meta.upgrades.hpRank * 12;
      this.maxArmor += meta.upgrades.armorRank * 12;
      // Giu 50% tien: run moi bat dau voi max(san $60 + 35/cap cashRank, tien da giu o run truoc).
      this.cash = startCashFor(meta.cashKept ?? 0, meta.upgrades.cashRank);
      this.modifiers.critChance += meta.upgrades.critRank * 0.03;
      this.modifiers.moveSpeedMult += meta.upgrades.speedRank * 0.03;
      this.modifiers.damageMult += meta.upgrades.dmgRank * 0.04;
      this.landmines += meta.upgrades.gearRank;
      // GĐ4: bùa roguelite đang đeo (meta.meta.equippedCharms) — họ khác với 8 bùa cũ village.ts
      const rogueCharms = meta.meta?.equippedCharms ?? [];
      if (rogueCharms.includes('BUA_DA')) this.maxHealth += 30;
      if (rogueCharms.includes('BUA_GIO')) this.modifiers.moveSpeedMult += 0.15;
      if (rogueCharms.includes('BUA_SAT')) this.modifiers.damageMult += 0.2;
      // Audit 2.9: suc manh da ren bang Hon (vo tan, +5%/lan) ap ngay tu dau run.
      this.modifiers.damageMult += endlessDmgMult(meta.meta) - 1;
      // Huong C phase 4: mod vinh vien mo dau (meta.permanentMods) — ap
      // tu dau run, moi run (khong can mua lai).
      if (hasPermanentMod(meta.meta, 'MOD_SHARP_BARREL')) this.modifiers.damageMult += 0.05;
      if (hasPermanentMod(meta.meta, 'MOD_FAST_HANDS')) this.modifiers.reloadSpeedMult *= 1.1;
      const bonusG = Math.floor(meta.upgrades.gearRank / 2);
      this.maxGrenades += bonusG;
      this.grenades = Math.min(this.maxGrenades, this.grenades + bonusG);
    }

    this.health = this.maxHealth;
    this.armor = this.maxArmor;

    // GĐ4: 4 súng mở bằng Hồn (mở 1 lần dùng mãi, theo meta.meta.guns) — đổi bằng lăn chuột/click ô HUD
    const rogueGuns = meta?.meta?.guns ?? [];
    this.weapons = [
      new WeaponInstance(WeaponType.PISTOL, true, Infinity),
      new WeaponInstance(WeaponType.SHOTGUN, false, 36),
      new WeaponInstance(WeaponType.RIFLE, false, 120),
      new WeaponInstance(WeaponType.GRENADE_LAUNCHER, false, 12),
      new WeaponInstance(WeaponType.FLAMETHROWER, false, 160),
      new WeaponInstance(WeaponType.TESLA_CANNON, false, 36),
      new WeaponInstance(WeaponType.RAILGUN, false, 16),
      new WeaponInstance(WeaponType.MINIGUN, false, 240),
      new WeaponInstance(WeaponType.ROGUE_SHOTGUN, rogueGuns.includes('SUNG_SAN'), 24),
      new WeaponInstance(WeaponType.ROGUE_RIFLE, rogueGuns.includes('SUNG_TRUONG'), 24),
      new WeaponInstance(WeaponType.ROGUE_DUAL, rogueGuns.includes('LUC_DOI'), 48),
      new WeaponInstance(WeaponType.ROGUE_CROSSBOW, rogueGuns.includes('NO_LIEN_THANH'), Infinity),
      // Y tuong 3 (2026-12-05): them CUOI mang de NO giu index 11 (nhieu
      // check + save phu thuoc thu tu nay — xem check_weapon_c_p2.ts).
      // Coi: kho du tru 8 vien (4 bang) nhu M79 (10). Voi: dan vo han
      // (bom nuoc song — WeaponInstance._infiniteAmmo da co VOI).
      new WeaponInstance(WeaponType.ROGUE_MORTAR, rogueGuns.includes('SUNG_COI'), 8),
      new WeaponInstance(WeaponType.ROGUE_WATER_CANNON, rogueGuns.includes('VOI_RONG'), Infinity),
      // Y tuong 7 (2026-12-05): LUOI them CUOI mang (index 14) — dan
      // thuong (6 vien/bang), kho du tru 12 vien (2 bang) nhu Sung San.
      new WeaponInstance(WeaponType.ROGUE_NET_GUN, rogueGuns.includes('SUNG_LUOI'), 12),
    ];
    // Huong C phase 3: gan kho dan chung vao moi sung (Luc Cu/No tu tra
    // Infinity, khong cham pool). initialReserve o tren gio chi la fallback
    // khi test don le chua gan pool.
    for (const w of this.weapons) w.ammoPool = this.ammoPool;
    // Huong C phase 2: ap so khung (Luc Cu Lv.1 = so goc) len config sung.
    this.applyFrameStatsToWeapons();
  }

  get activeWeapon(): WeaponInstance {
    return this.weapons[this.currentWeaponIndex];
  }

  /** Khung cua sung dang cam (map 1:1 sung cu <-> khung). */
  activeFrameId(): WeaponFrameId | null {
    return WEAPON_TO_FRAME[this.activeWeapon.config.type] ?? null;
  }

  /** So khung da phan giai cua 1 khung da so huu (null = chua co khung). */
  frameStatsFor(frameId: WeaponFrameId): FrameCombatStats | null {
    const owned = this.runFrames.ownedFrames.find((f) => f.frameId === frameId);
    if (!owned) return null;
    const key = `${frameId}:${owned.picks.join(',')}`;
    let s = this.frameStatsCache.get(key);
    if (!s) {
      s = computeFrameStats(frameId, owned.picks);
      this.frameStatsCache.set(key, s);
    }
    return s;
  }

  /** So khung da phan giai cua sung dang cam (null = chua co khung). */
  activeFrameStats(): FrameCombatStats | null {
    const id = this.activeFrameId();
    return id ? this.frameStatsFor(id) : null;
  }

  /** Gan so khung len tung WeaponInstance + tinh lai config (mag/nap/tam).
   *  Goi moi khi runFrames doi (draft them khung / chon pick len cap). */
  applyFrameStatsToWeapons(): void {
    for (const w of this.weapons) {
      const fid = WEAPON_TO_FRAME[w.config.type];
      w.frameStats = fid ? this.frameStatsFor(fid) : null;
      w.applyStats();
      if (w.currentAmmo > w.config.magazineSize) w.currentAmmo = w.config.magazineSize;
    }
  }

  /** Doi sang sung cua 1 khung (dung cho draft + phim 1-6). */
  switchToFrame(frameId: WeaponFrameId): boolean {
    return this.switchWeapon(weaponIndexForFrame(frameId));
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
    if (this.meleeAnimT > 0) this.meleeAnimT = Math.max(0, this.meleeAnimT - dt);
    if (this.throwAnimT > 0) this.throwAnimT = Math.max(0, this.throwAnimT - dt);
    if (this.interactAnimT > 0) this.interactAnimT = Math.max(0, this.interactAnimT - dt);
    this.animClock += dt;
    this.barrelHeat = Math.max(0, this.barrelHeat - dt * 0.22 * this.coolMult);
    // the aim settles back once you stop firing
    this.bloom = Math.max(0, this.bloom - dt * (this.isMoving ? 1.4 : 2.6));
    this.jamTimer = Math.max(0, this.jamTimer - dt);
    this.ghostT = Math.max(0, this.ghostT - dt);
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.wadeDepth > 4) this.soakT = 7;
    else this.soakT = Math.max(0, this.soakT - dt);
    if (this.recoilOffset > 0) {
      this.recoilOffset = Math.max(0, this.recoilOffset - dt * 28);
    }

    // Update 6-node Verlet scarf / fuel hose / telemetry cable from operator neck/shoulder in 3/4 view
    // Audit-scene2x 3b: VANGUARD dung sheet v11 (khan da bake trong sheet,
    // render bo qua ribbon) nen KHONG cap nhat Verlet — cac operator khac
    // (sheet folk) van cap nhat vi ribbon cua ho co ve. renderRibbon tu
    // guard !initialized nen khong bao gio ve ribbon cu.
    if (this.operator.id !== 'VANGUARD') {
      const facingSign = Math.cos(this.aimAngle) >= 0 ? 1 : -1;
      // Khăn rằn tail streams from the neck knot of the folk sprite
      const shoulderX = this.x - facingSign * 8;
      const shoulderY = this.y + this.scarfAnchorDy;
      const windX = Math.cos(this.animClock * 1.9) * 0.25 - this.velX * 0.009;
      const windY = Math.sin(this.animClock * 2.3) * 0.2 - this.velY * 0.006;
      this.verletScarf.update(shoulderX, shoulderY, this.animClock, windX, windY);
    }
    // speedMultiplier and slippingOnIce are set by Game from the ground each frame and read by move();
    // resetting them here (after Game set them, before move ran) used to cancel every terrain slow
  }

  move(dir: { x: number; y: number }, dt: number) {
    if (this.isDead || this.isDashing || this.isExecuting || this.stunTimer > 0) return;

    if (dir.x !== 0 || dir.y !== 0) {
      this.isMoving = true;
      this.walkCycle += dt * 13;
      const terrainFactor0 = this.modifiers.mudImmune ? 1.0 : this.speedMultiplier;
      const terrainFactor = this.rooted ? 0.1 : terrainFactor0;
      const feverSpeed = this.isOverdrive ? 1.14 : 1.0;
      // Luc Doi A2: chay nhanh hon 10% khi dang ban (shootAnimTimer > 0).
      const frame = this.activeFrameStats();
      const fireMove = this.shootAnimTimer > 0 ? (frame?.moveSpeedWhileFiring ?? 1) : 1;
      this.currentSpeed = this.baseSpeed * this.modifiers.moveSpeedMult * feverSpeed * terrainFactor * fireMove;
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
    if (this.isDashing || this.isExecuting || this.dashCharges <= 0 || this.isDead || this.stunTimer > 0) return false;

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
    isOvercharged: boolean;
    shotCounter: number;
    frame: FrameCombatStats | null;
    frameId: WeaponFrameId | null;
  } | null {
    if (this.isDead || this.isDashing || this.isExecuting || this.jamTimer > 0 || this.stunTimer > 0) return null;

    const weapon = this.activeWeapon;
    if (!weapon.canShoot()) {
      if (weapon.currentAmmo === 0 && !weapon.isReloading) {
        weapon.startReload(this.modifiers.reloadSpeedMult);
      }
      return null;
    }

    // Huong C phase 2: so nhanh cua khung dang cam (null = chua co pick).
    const frame = this.activeFrameStats();
    const frameId = this.activeFrameId();
    const isOvercharged = weapon.activeReloadBonus;
    const feverRate = this.isOverdrive ? 1.22 : 1.0;
    weapon.onShoot(this.modifiers.fireRateMult * feverRate * (frame?.fireRateMult ?? 1), this.modifiers.reloadSpeedMult);
    if (this.ammoSave > 0 && Math.random() < this.ammoSave && weapon.currentAmmo > 0) weapon.currentAmmo++;
    // Luc Doi C: % phat khong ton dan (hoan lai vien vua tru, tru vien cuoi bang).
    if (frame?.noAmmoChance && Math.random() < frame.noAmmoChance && weapon.currentAmmo > 0) weapon.currentAmmo++;
    // San A3: cu 2 phat lien tiep thi phat thu 2 khong can nap — nap lai
    // ngay khi bang vua can (onShoot vua kich hoat nap tu dong).
    if (frame?.noReloadBetweenShots && weapon.currentAmmo === 0 && weapon.shotCounter % frame.noReloadBetweenShots === 0) {
      weapon.finishReload();
    }
    this.muzzleFlashTimer = 0.065;
    // Audit-scene2x 3c: shoot v11 = 2 khung x 60ms = 0,12s (truoc 0,167s
    // thua ke tu v10 4 khung @ 24 FPS nen khung 2 keo dai ~47ms).
    this.shootAnimTimer = 0.12;
    // Heat per shot scales with fire rate, so any gun held down jams after about five seconds
    this.barrelHeat = Math.min(1, this.barrelHeat + 0.4 / Math.max(1, weapon.config.fireRate));
    if (this.heatJams && this.barrelHeat >= 1 && !frame?.noJam) {
      this.jamTimer = 1.5;
      this.barrelHeat = 0.85;
    }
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
    const gunSide = 0; // straight down the aim line, so shots go where the laser points
    const barrelX = this.x + Math.cos(this.aimAngle) * gunOffset - Math.sin(this.aimAngle) * gunSide;
    const barrelY = this.y + Math.sin(this.aimAngle) * gunOffset + Math.cos(this.aimAngle) * gunSide;

    const overchargeMult = isOvercharged ? 1.35 : 1.0;
    const overchargePierce = isOvercharged ? 1 : 0;
    // Set C "tu dien": moi N phat, 1 phat x dmg (shotCounter da tang o onShoot).
    const nth = frame?.everyNthShot;
    const isNthShot = !!nth && weapon.shotCounter % nth.every === 0;
    // Ban Ca C "tu luc": phat ban sau khi ngam du chargeSec KE TU LUC
    // sung san sang ban tro lai thi x dmg. Huong C phase 5: truoc day chi
    // doi >= chargeSec ke tu phat truoc — Ban Ca ban 0,87s/phat (> 0,5s
    // charge) nen MOI phat deu tu luc mien phi (x2 ngay tu Lv.2, x3 o
    // Lv.5 = x3,0 DPS don, vuot tran he cu toi da +30% = 2,91). Gio phai
    // ngam THEM chargeSec sau hoi chieu (chu ky toi uu: 1,37s/phat o x2,
    // 1,17s/phat o x2,5/x3 sau C4) — ban lien tuc khong duoc tu luc.
    const cs = frame?.chargedShot;
    const sinceLastShotSec = (performance.now() - this.lastShotAtMs) / 1000;
    const shotIntervalSec = 1 / Math.max(0.1, config.fireRate);
    const isChargedShot = !!cs && sinceLastShotSec >= shotIntervalSec + cs.chargeSec;
    const totalDmgMult =
      this.modifiers.damageMult *
      overchargeMult *
      (frame?.dmgMult ?? 1) *
      (isNthShot ? nth!.value : 1) *
      (isChargedShot ? cs!.value : 1);
    const bulletTimeCritBonus = this.bulletTimeTimer > 0 ? 0.4 : 0;
    const frameCritChance = this.modifiers.critChance + (frame?.critChanceAdd ?? 0);
    const frameCritMult = frame?.critMult ?? this.modifiers.critMult;

    if (config.isRailgun) {
      const isCrit = Math.random() < frameCritChance + bulletTimeCritBonus;
      const finalDmg = Math.round(config.damage * totalDmgMult * (isCrit ? frameCritMult : 1));
      this.lastShotAtMs = performance.now();
      return {
        bullets: [],
        isRailgunShot: true,
        barrelPos: { x: barrelX, y: barrelY },
        damage: finalDmg,
        isCrit,
        isOvercharged,
        shotCounter: weapon.shotCounter,
        frame,
        frameId,
      };
    }

    const bullets: Bullet[] = [];
    // single-shot guns: one cone that blooms; shotguns: a fixed pellet pattern whose centre drifts with the bloom
    const pellets = config.bulletsPerShot > 1;
    const cone = pellets ? config.spread : config.spread * this.spreadMult();
    const centre = pellets ? (Math.random() - 0.5) * config.spread * 0.4 * this.spreadMult() : 0;
    this.bloom = Math.min(1.6, this.bloom + (pellets ? 0.5 : Math.max(0.12, 0.6 / Math.max(1, config.fireRate))) * this.accMult);
    // Truong C: loat 3 vien moi lan bop co (ton 3 dan); San A5: 2 nong
    // cung luc (x2 vien); Luc B / Luc Doi B: % phat them vien.
    const burstN = Math.min(frame?.burstCount ?? 1, weapon.currentAmmo + 1);
    if (burstN > 1) weapon.currentAmmo -= burstN - 1;
    const extraShots = frame?.extraShots && Math.random() < frame.extraShots.chance ? frame.extraShots.count : 0;
    // Huong C phase 5: hieu ung Thuc tinh CU da go het — Luc ban doi cu
    // (x2 vien) cong don voi nhanh B5 (3 vien/phat) thanh 4 vien, va tang
    // mien phi cho nhanh A5/C5; chi con so nhanh (frame.extraShots).
    const pelletTotal = config.bulletsPerShot * (frame?.dualBarrel ? 2 : 1);
    const bulletCount = pelletTotal * burstN + extraShots;

    for (let i = 0; i < bulletCount; i++) {
      // two randoms averaged: most shots land near the middle of the cone, few at the edge
      const spreadAngle = centre + ((Math.random() + Math.random()) - 1) * cone;
      const finalAngle = this.aimAngle + spreadAngle;
      const isCrit = Math.random() < frameCritChance + bulletTimeCritBonus;
      const finalMult = isCrit ? totalDmgMult * frameCritMult : totalDmgMult;

      const bullet = new Bullet(
        barrelX,
        barrelY,
        finalAngle,
        config,
        finalMult,
        // A#19: Súng Trường xuyên 1 mục tiêu — niche riêng so với Súng Bắn Tỉa
        // (đạn miễn phí, DPS cao hơn) thay vì thua mọi mặt.
        this.modifiers.piercingCount + overchargePierce + (config.type === WeaponType.RIFLE ? 1 : 0) + (frame?.pierce ?? 0),
        isCrit,
        this.modifiers.explosionScale
      );
      bullet.frame = frame;
      bullet.frameId = frameId;
      // Hoa Cai A: hat vang manh hon (x he so nhanh; x2 vs quai thuong ap
      // luc trung dich o game.ts vi can biet loai quai).
      bullet.knockback *= frame?.knockbackMult ?? 1;
      // Set C5: phat tu lan thanh dan no nho (dan no do nhanh — khong
      // double-dip len muc tieu truc tiep, xem bullet.explosiveFromFrame).
      if (isNthShot && frame?.chargedSplash) {
        bullet.isExplosive = true;
        bullet.explosiveRadius = 80;
        bullet.explosiveFromFrame = true;
      }
      // Sung May A: dan no (khi nong nong, hoac luon tu Lv3). Dan no do
      // nhanh — khong double-dip len muc tieu truc tiep (xem
      // bullet.explosiveFromFrame); no chi gay dmg AoE cho quai xung quanh.
      const er = frame?.explosiveRounds;
      if (er && config.type === WeaponType.MINIGUN && (!er.whenHot || weapon.heatLevel >= 0.7)) {
        bullet.isExplosive = true;
        bullet.explosiveRadius = er.radius;
        bullet.explosiveFromFrame = true;
        if (er.fire) bullet.burnOnHit = true;
      }
      bullet.isOvercharged = isOvercharged;
      if (isOvercharged) {
        bullet.speed *= 1.18;
        bullet.vx = Math.cos(finalAngle) * bullet.speed;
        bullet.vy = Math.sin(finalAngle) * bullet.speed;
      }
      // Huong C phase 5: GO het hieu ung Thuc tinh cu o day — Hoa Cai lua
      // xanh (DragonBreath, dot +20%), Truong nay dan (bouncesLeft=1),
      // Sung May dan no R58 khi nong: tat ca deu cong don / tang mien phi
      // cho nhanh Lv.5 moi (Hoa Cai B5 dot 24/s, Truong C5 xuyen, Sung May
      // A5 dan no R100 — khoi cu con GHI DE R100 thanh R58). Hieu ung dan
      // no cua Sung May gio chi tu frame.explosiveRounds o tren.
      bullets.push(bullet);
    }

    this.lastShotAtMs = performance.now();
    return {
      bullets,
      isRailgunShot: false,
      barrelPos: { x: barrelX, y: barrelY },
      damage: 0,
      isCrit: false,
      isOvercharged,
      shotCounter: weapon.shotCounter,
      frame,
      frameId,
    };
  }

  reload(): boolean {
    if (this.isDead || this.isDashing || this.isExecuting) return false;
    return this.activeWeapon.startReload(this.modifiers.reloadSpeedMult);
  }

  /** Aim bloom: grows with each shot, settles when you hold fire (0..1.6) */
  bloom = 0;
  /** Extra sway from outside (hunger, panic), set by Game */
  aimShake = 0;
  /** Steadier hands (Tay ngắm): scales the whole cone and how fast it blooms */
  accMult = 1;
  /** How wide the cone is right now as a multiple of the gun's spread: tight when planted and calm */
  spreadMult(): number {
    // Luc Doi A: khong mat chinh xac khi chay (A4: vua chay vua ban nhu dung yen).
    const frame = this.activeFrameStats();
    const steady = frame?.accurateWhileMoving || frame?.fullMoveFire;
    return (0.3 + this.bloom + (this.isMoving && !steady ? 0.55 : 0) + this.aimShake) * this.accMult;
  }

  /** World units of the body under water (tidal maps) */
  wadeDepth: number = 0;
  /** What the night has left on you (0..1 each): mud climbing the trousers, the drowned's river-blood, soot */
  grime = { mud: 0, blood: 0, soot: 0 };

  /** Grime drawn as the sprite's own silhouette in mud/blood/soot colours, clipped to where it sticks */
  private renderGrime(ctx: CanvasRenderingContext2D, sheet: SpriteSheetMeta, frame: number, w: number, h: number, footOff: number = 2) {
    const g = this.grime;
    const top = -h + footOff;
    if (g.mud > 0.04) {
      // caked from the feet up, ragged at the line
      const line = Math.round((h * (0.12 + g.mud * 0.4)) / 2) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-w, footOff - line, w * 2, line);
      for (let x = -w / 2; x < w / 2; x += 2) if ((x * 7) % 6 < 3) ctx.rect(x, footOff - line - 2, 2, 2);
      ctx.clip();
      GameAssets.drawTint(ctx, sheet, 'mud', frame, w, h, footOff, 0.45 + g.mud * 0.4);
      ctx.restore();
    }
    if (g.blood > 0.04) {
      // spatters across the shirt and arms: fixed spots, more of them show the bloodier you get
      ctx.save();
      ctx.beginPath();
      const n = Math.ceil(g.blood * 14);
      for (let i = 0; i < n; i++) {
        const sx = Math.round(((((i * 37) % 17) / 17) * w - w / 2) / 2) * 2;
        const sy = Math.round((top + h * 0.2 + (((i * 53) % 13) / 13) * h * 0.45) / 2) * 2;
        ctx.rect(sx, sy, i % 3 === 0 ? 4 : 2, i % 4 === 0 ? 4 : 2);
      }
      ctx.clip();
      GameAssets.drawTint(ctx, sheet, 'blood', frame, w, h, footOff, 0.85);
      ctx.restore();
    }
    if (g.soot > 0.04) GameAssets.drawTint(ctx, sheet, 'soot', frame, w, h, footOff, g.soot * 0.45);
  }
  /** Seconds the clothes stay soaked after leaving the water (darker trousers, dripping) */
  soakT = 0;
  /** Body language the game sets each frame (river maps): cold sweat, a growling belly, shivering, panting */
  mood = { fear: 0, hungry: false, cold: false };
  /** Improvised gun attachments found in the world: ống tre giảm thanh, lưỡi lê, đèn pin buộc nòng */
  attachments = new Set<'SILENCER' | 'BAYONET' | 'LAMP'>();
  /** Paddling the xuồng ba lá over deep water */
  inSkiff: boolean = false;
  /** On a banana raft instead of the skiff (0..1 worn) */
  raftWear = -1;

  /** Skills: chance to dodge a blow, seconds of being untouchable, chance a shot costs no ammo */
  dodgeChance = 0;
  ghostT = 0;
  ammoSave = 0;

  takeDamage(amount: number): boolean {
    if (this.isDead || this.isDashing || this.isExecuting || this.ghostT > 0) return false;
    if (this.dodgeChance > 0 && Math.random() < this.dodgeChance) return false;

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
      this.deathAtMs = performance.now();
    }
    return true;
  }

  heal(amount: number) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  restoreArmor(amount: number) {
    this.armor = Math.min(this.maxArmor, this.armor + amount);
  }

  /** Status you can read off the character instead of the HUD: a little thought bubble over the hat */
  private renderMood(ctx: CanvasRenderingContext2D, sprH: number = FOLK_FRAME.h) {
    const t = performance.now() / 1000;
    const r = (c: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    const hurt = this.health < this.maxHealth * 0.3 && !this.isDead;
    const icon = hurt ? 'HURT' : this.mood.fear > 65 ? 'FEAR' : this.mood.cold ? 'COLD' : this.mood.hungry ? 'HUNGRY' : null;
    if (!icon) return;
    const bob = Math.round(Math.sin(t * 3) * 1) * 2;
    const bx = 2;
    const by = -(sprH + 26) + bob;
    // Bubble: outline, paper, a little tail pointing at the head
    r('#1a120a', bx - 10, by - 10, 20, 18);
    r('#f4ecd8', bx - 8, by - 8, 16, 14);
    r('#1a120a', bx - 4, by + 8, 4, 4);
    r('#f4ecd8', bx - 4, by + 6, 2, 2);
    if (icon === 'FEAR') {
      // A big cold sweat drop
      r('#3a7ab8', bx - 2, by - 6, 4, 2);
      r('#3a7ab8', bx - 4, by - 4, 8, 4);
      r('#3a7ab8', bx - 4, by, 8, 2);
      r('#bde8ff', bx - 2, by - 4, 2, 2);
    } else if (icon === 'HUNGRY') {
      // An empty rice bowl and chopsticks
      r('#8a5a2a', bx - 6, by - 2, 12, 4);
      r('#5a3a1a', bx - 4, by + 2, 8, 2);
      r('#c8a060', bx - 6, by - 2, 12, 2);
      r('#5a3a1a', bx + 2, by - 6, 2, 4);
      r('#5a3a1a', bx + 4, by - 8, 2, 4);
    } else if (icon === 'COLD') {
      // Shivering: a blue zigzag that jitters
      const j = Math.floor(t * 12) % 2 ? 2 : 0;
      r('#4a8ac8', bx - 6 + j, by - 4, 2, 2);
      r('#4a8ac8', bx - 4 + j, by - 2, 2, 2);
      r('#4a8ac8', bx - 2 + j, by - 4, 2, 2);
      r('#4a8ac8', bx + j, by - 2, 2, 2);
      r('#4a8ac8', bx + 2 + j, by - 4, 2, 2);
      r('#4a8ac8', bx + 4 + j, by - 2, 2, 2);
    } else {
      // A red heart with a crack, beating
      const beat = Math.floor(t * 4) % 2;
      r('#c83a2a', bx - 6, by - 6, 4, 2);
      r('#c83a2a', bx + 2, by - 6, 4, 2);
      r('#c83a2a', bx - 6, by - 4, 12, 4);
      r('#c83a2a', bx - 4, by, 8, 2);
      r('#c83a2a', bx - 2, by + 2, 4, 2);
      r('#f4ecd8', bx, by - 4, 2, 2);
      r('#f4ecd8', bx - 2, by - 2, 2, 2);
      if (beat) r('rgba(200, 58, 42, 0.35)', bx - 8, by - 8, 16, 12);
    }
  }

  /** Height above the ground when up a watchtower (drawn raised) */
  perch = 0;

  /** Do lech Y (world) tu chan len nut khan — set theo sheet dang dung o render() */
  scarfAnchorDy = -32;

  render(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    // Hero v11: chet thi ve anim die 0.6s (nam xuong, giu khung cuoi) roi moi an.
    // render() cu return ngay nen anim die khong bao gio hien.
    if (this.isDead) {
      this.renderDeathAnim(ctx, assets);
      return;
    }

    const pSheetEarly = assets?.pixelOperatorSheets[this.operator.id];
    const isV11Early = Boolean(pSheetEarly?.heroV11);
    // Layer 0: the khăn rằn tail (Verlet cloth) streaming behind the neck knot.
    // Hero v11 DA CO khan ran tren dau (bake trong sheet) — ve them ribbon
    // nua se thanh 2 cai khan chong nhau, nen tat khi dung sheet v11.
    if (!isV11Early) this.verletScarf.renderRibbon(ctx, 3, 2, '#2a2622', '#e8e0d0', 0.95);

    const px = snapWorldPx(this.x);
    const py = snapWorldPx(this.y);
    const facingLeft = Math.cos(this.aimAngle) < 0;
    const aimingUp = Math.sin(this.aimAngle) < -0.25;
    const wType = this.activeWeapon.config.type;
    const rx = snapWorldPx(-this.recoilOffset);
    const bob = this.isMoving ? Math.round(Math.abs(Math.sin(this.walkCycle))) * 2 : 0;

    ctx.save();
    ctx.translate(px, py - this.perch);
    // Squash & stretch khi vua bi danh: lun xuong nua dau cua hit-flash roi nay len
    // Audit-scene2x 2a: ti le ve luoi 1/16 (sprite 64: 72x56 / 60x68, so nguyen,
    // truoc 1.12/.86 va .95/1.08 cho kich thuoc dich le -> lay mau khong deu).
    if (this.hurtFlashTimer > 0) {
      if (this.hurtFlashTimer > 0.08) ctx.scale(1.125, 0.875);
      else ctx.scale(0.9375, 1.0625);
    }

    const pSheet = assets?.pixelOperatorSheets[this.operator.id];
    const hasPixelSheet = Boolean(pSheet && GameAssets.isReady(pSheet.img));
    const isV11 = Boolean(pSheet?.heroV11);
    const animFrame = isV11 ? this.sheetFrameV11() : this.sheetFrame(pSheet?.cols ?? 8);
    // Neo chan: v10 dung footOffset 2; v11 anchor y61/64 -> day khung xuong 3
    // de long ban chan dung dung diem neo (32,61).
    const footOff = isV11 ? 3 : 2;
    // Tay cam sung theo huong (v11: tu JSON points.hand; cu: handX/handY don)
    const handPt = isV11 ? pSheet?.handByDir?.[this.heroDir()] : undefined;
    // Folk sheets draw 1 world unit per sheet pixel (x2 density); the legacy PNG arena
    // sheets still draw at 2 world units per pixel (folk sheets carry baked tints)
    const folkScale = pSheet?.tints ? 1 : 2;
    const sprW = (pSheet?.frameW ?? 28) * folkScale;
    const sprH = (pSheet?.frameH ?? 28) * folkScale;
    // Ti le gear theo chieu cao sheet (1 = folk 40x52, ~1.23 = hero 64)
    const gs = sprH / FOLK_FRAME.h;
    // Nut khan theo sheet (hero 64: co o hang 40 -> -22; folk 52: -32)
    this.scarfAnchorDy = 2 - (sprH - (pSheet?.neckY ?? FOLK_FRAME.neckY));

    if (this.wadeDepth <= 0 && !this.inSkiff && !this.perch) drawContactShadow(ctx, Math.round(14 * sprW / 40), 0.5);

    if (this.parryWindowTimer > 0 || this.parryFlashTimer > 0) {
      ctx.strokeStyle = '#2de2e6';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -10, 40, 18);
    } else if (this.activeWeapon.activeReloadBonus) {
      ctx.strokeStyle = '#ffb838';
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -8, 36, 14);
    } else if (this.isOverdrive) {
      ctx.strokeStyle = '#ffb838';
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -8, 36, 14);
    }

    // (pSheet/sprW/sprH/gs da tinh o tren, truoc bong)
    const drawWeapon = () => {
      // The front hand of the sprite (sheet pixels, 1 px = 1 world unit; hero 64 co
      // handX/handY rieng tren sheet meta, mac dinh = FOLK_FRAME)
      const handX = handPt ? handPt.x - 32 : (pSheet?.handX ?? FOLK_FRAME.handX) - 1;
      const mountX = facingLeft ? -handX : handX;
      const handY = handPt ? handPt.y : (pSheet?.handY ?? FOLK_FRAME.handY);
      const mountY = footOff - ((pSheet?.frameH ?? FOLK_FRAME.h) - handY) - bob;

      if (!this.isDashing) {
        // Khong ve tia laser dai nua: duong do xuyen man hinh doc thanh do sci-fi,
        // lac voi lang que song nuoc. Chi de dau + nho nhat ngay sau dau nong,
        // van nam dung tren huong nong sung nen ngam ban khong doi.
        const dotColor = this.activeWeapon.config.isRailgun
          ? '#d96eff'
          : this.activeWeapon.config.isTesla
            ? '#7ae8ea'
            : '#ffd27a';
        const dx = snapWorldPx(mountX + Math.cos(this.aimAngle) * 46);
        const dy = snapWorldPx(mountY + Math.sin(this.aimAngle) * 46);
        ctx.fillStyle = dotColor;
        ctx.fillRect(dx - 3, dy - 1, 6, 2);
        ctx.fillRect(dx - 1, dy - 3, 2, 6);
      }

      const baked = heldGuns[wType];
      if (baked) {
        const idx = Math.round(((((this.aimAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * GUN_ANGLES) % GUN_ANGLES;
        const frame = (facingLeft ? baked.left : baked.right)[idx];
        const back = rx * 0.5;
        const gx = snapWorldPx(mountX - Math.cos(this.aimAngle) * back);
        const gy = snapWorldPx(mountY - Math.sin(this.aimAngle) * back);
        ctx.drawImage(frame, gx - 40, gy - 40, 80, 80);
      } else this.renderFolkGun(ctx, wType, mountX, mountY, rx);

      // Huong C phase 4: khoi ve infusion lo ren DA XOA (infusion luon
      // null tu phase 3) — chi con dai khan ran sau tay cam.
      {
        const ax = Math.cos(this.aimAngle);
        const ay = Math.sin(this.aimAngle);
        const at = (d: number, off: number) => ({ x: snapWorldPx(mountX + ax * d - ay * off), y: snapWorldPx(mountY + ay * d + ax * off) });
        const t = this.animClock;
        // Every gun carries a strip of khăn rằn tied behind the grip, swinging as you move
        const sw = Math.round(Math.sin(t * 5 + (this.isMoving ? this.walkCycle : 0)) * 1);
        const tie = at(-2, 2);
        ctx.fillStyle = '#e8e0d0';
        ctx.fillRect(tie.x - 1 + sw * 2, tie.y, 2, 2);
        ctx.fillStyle = '#2a2622';
        ctx.fillRect(tie.x - 1 + sw * 2, tie.y + 2, 2, 2);
        ctx.fillStyle = '#e8e0d0';
        ctx.fillRect(tie.x - 1 + sw * 4, tie.y + 4, 2, 2);
      }

      // Improvised attachments, lashed on with wire: a bamboo silencer past the muzzle, a bayonet
      // under it, a lamp on top throwing a short beam
      if (this.attachments.size) {
        const ax = Math.cos(this.aimAngle);
        const ay = Math.sin(this.aimAngle);
        const at = (d: number, off: number) => ({ x: snapWorldPx(mountX + ax * d - ay * off), y: snapWorldPx(mountY + ay * d + ax * off) });
        const dot = (d: number, off: number, c: string, s = 2) => {
          const q = at(d, off);
          ctx.fillStyle = c;
          ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
        };
        if (this.attachments.has('SILENCER')) {
          for (let d = 22; d <= 34; d += 2) dot(d, 0, '#1a1408', 6);
          for (let d = 22; d <= 34; d += 2) dot(d, 0, d === 28 ? '#c8c060' : '#8a9a42', 4);
          dot(34, 0, '#2a2410', 2);
        }
        if (this.attachments.has('BAYONET')) {
          for (let d = 18; d <= 36; d += 2) dot(d, 5, d > 30 ? '#e8e8f0' : '#a8acb4');
          dot(18, 5, '#5a3a1e', 4);
        }
        if (this.attachments.has('LAMP')) {
          dot(10, -6, '#1a1a1e', 6);
          dot(12, -6, '#3a3a42', 4);
          dot(14, -6, '#fff0b0', 4);
          ctx.globalAlpha = 0.16;
          for (let d = 18; d <= 60; d += 6) dot(d, -6, '#fff0b0', 4 + Math.round((d - 18) / 6) * 2);
          ctx.globalAlpha = 1;
        }
      }

      // A hot barrel: wisps of smoke curling up off the muzzle, and the steel going dull red when it's cooking
      if (this.barrelHeat > 0.25) {
        const ax = Math.cos(this.aimAngle);
        const ay = Math.sin(this.aimAngle);
        const mx = mountX + ax * 24;
        const my = mountY + ay * 24;
        const t = this.animClock;
        for (let i = 0; i < 4; i++) {
          const k = (t * 0.9 + i / 4) % 1;
          ctx.globalAlpha = (1 - k) * 0.65 * Math.min(1, (this.barrelHeat - 0.25) * 3);
          ctx.fillStyle = '#d8d4cc';
          const s = k < 0.5 ? 2 : 4;
          ctx.fillRect(snapWorldPx(mx + Math.sin(k * 7 + i) * 4 + k * 8), snapWorldPx(my - k * 28), s, s);
        }
        ctx.globalAlpha = 1;
        if (this.barrelHeat > 0.7) {
          ctx.fillStyle = Math.floor(t * 4) % 2 ? '#c8402a' : '#e86a3a';
          for (let d = 14; d <= 22; d += 4) ctx.fillRect(snapWorldPx(mountX + ax * d) - 1, snapWorldPx(mountY + ay * d) - 1, 2, 2);
        }
      }

      // Upgrade marks: brass bands along the barrel per level, a glowing muzzle at the top level
      const lvl = this.activeWeapon.upgradeLevel;
      if (lvl > 1) {
        const ax = Math.cos(this.aimAngle);
        const ay = Math.sin(this.aimAngle);
        for (let k = 1; k < lvl; k++) {
          ctx.fillStyle = k % 2 ? '#e8c050' : '#b88a30';
          ctx.fillRect(snapWorldPx(mountX + ax * (6 + k * 5)) - 1, snapWorldPx(mountY + ay * (6 + k * 5)) - 1, 2, 2);
        }
        if (lvl >= 5 && Math.floor(this.animClock * 6) % 2) {
          ctx.fillStyle = this.activeWeapon.config.color;
          ctx.fillRect(snapWorldPx(mountX + ax * 26) - 1, snapWorldPx(mountY + ay * 26) - 1, 2, 2);
        }
      }

      if (this.muzzleFlashTimer > 0 && wType !== WeaponType.FLAMETHROWER) {
        const ax = Math.cos(this.aimAngle);
        const ay = Math.sin(this.aimAngle);
        const dist = wType === WeaponType.PISTOL ? 16 : wType === WeaponType.MINIGUN ? 28 : 26;
        const fx = snapWorldPx(mountX + ax * dist);
        const fy = snapWorldPx(mountY + ay * dist);
        // G1 fx-pixelfx: tia lua dau nong bake tu pixelfx theo ho sung (thay dot ve tay).
        // Sheet neo theo pivot = dau nong, xoay theo huong ngam.
        const muzzleSheet =
          wType === WeaponType.PISTOL || wType === WeaponType.ROGUE_DUAL ? assets?.vfxSheets.muzzlePistol
          : wType === WeaponType.SHOTGUN || wType === WeaponType.ROGUE_SHOTGUN ? assets?.vfxSheets.muzzleShotgun
          : wType === WeaponType.RIFLE || wType === WeaponType.MINIGUN || wType === WeaponType.ROGUE_RIFLE ? assets?.vfxSheets.muzzleSmg
          : wType === WeaponType.GRENADE_LAUNCHER ? assets?.vfxSheets.muzzleCannon
          : wType === WeaponType.TESLA_CANNON || wType === WeaponType.RAILGUN ? assets?.vfxSheets.muzzleZap
          : undefined;
        const muzzleW =
          wType === WeaponType.SHOTGUN || wType === WeaponType.ROGUE_SHOTGUN ? 64
          : wType === WeaponType.GRENADE_LAUNCHER ? 68
          : wType === WeaponType.RIFLE || wType === WeaponType.MINIGUN || wType === WeaponType.ROGUE_RIFLE ? 40
          : wType === WeaponType.TESLA_CANNON || wType === WeaponType.RAILGUN ? 40
          : 36;
        const cycleFrames = wType === WeaponType.RIFLE || wType === WeaponType.MINIGUN || wType === WeaponType.ROGUE_RIFLE;
        if (muzzleSheet) {
          const total = muzzleSheet.cols * muzzleSheet.rows;
          // Auto-fire: moi phat 1 khung khac nhau (nhu that); 1 phat: chay tuan tu trong 0,065s
          const frame = cycleFrames
            ? Math.floor(this.animClock * 40) % total
            : Math.min(total - 1, Math.floor((1 - this.muzzleFlashTimer / 0.065) * total));
          GameAssets.drawSheetFramePivot(ctx, muzzleSheet, frame, fx, fy, this.aimAngle, muzzleW);
        } else {
          // Sung khong co sheet rieng (no hien tai: ROGUE_CROSSBOW): giu dot mau cu
          const dot = (d: number, side: number, s: number, c: string) => {
            ctx.fillStyle = c;
            ctx.fillRect(snapWorldPx(fx + ax * d - ay * side) - s / 2, snapWorldPx(fy + ay * d + ax * side) - s / 2, s, s);
          };
          dot(0, 0, 8, this.activeWeapon.config.color);
          dot(2, 0, 4, '#fff099');
        }
      }
    };

    if (aimingUp) drawWeapon();

    // Dash afterimage ghost (1:1 texel-snapped)
    if (this.isDashing && hasPixelSheet) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.translate(snapWorldPx(-this.dashDir.x * 18), snapWorldPx(-this.dashDir.y * 12));
      if (facingLeft) ctx.scale(-1, 1);
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, sprW, sprH, footOff);
      ctx.restore();
    }

    if (hasPixelSheet) {
      ctx.save();
      if (facingLeft) ctx.scale(-1, 1);
      // Gear carried on the back reflects what you're hauling (drawn behind the body)
      const sway = this.isMoving ? Math.round(Math.sin(this.walkCycle) * 1) * 2 : 0;
      // Hero v11 ve san tui deo trong sheet; bo tre / can dau / mai cheo ve bang fillRect
      // cua sheet cu chi la mot vet cheo thua sau lung (trong nhu cai la xanh), nen tat.
      if (this.gear.bamboo && !isV11Early) {
        // Three bamboo poles slung across the back, poking out over the shoulder
        for (let k = 0; k < 3; k++) {
          for (let s = 0; s <= 40; s += 2) {
            const x = -22 + k * 4 + Math.round(s * 0.4) * 2 * 0.5 * 2;
            const y = Math.round((-66 + s + k * 2) * gs) + sway;
            ctx.fillStyle = '#24360f';
            ctx.fillRect(x - 2, y, 6, 2);
            ctx.fillStyle = s % 12 === 10 ? '#e0e0a0' : k === 1 ? '#8ab84a' : '#6a9a32';
            ctx.fillRect(x, y, 2, 2);
          }
        }
        ctx.fillStyle = '#5a3a1e';
        ctx.fillRect(-20, Math.round(-48 * gs) + sway, 14, 2);
      }
      if (this.gear.oil && !isV11Early) {
        ctx.fillStyle = '#1a2438';
        ctx.fillRect(-14, Math.round(-26 * gs), 8, 10);
        ctx.fillStyle = '#3e5a86';
        ctx.fillRect(-14, Math.round(-26 * gs), 8, 2);
        ctx.fillStyle = '#8a4a22';
        ctx.fillRect(-12, Math.round(-22 * gs), 4, 2);
      }
      // Each operator's signature kit, slung on the back (behind the body)
      const r = (c: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      };
      const opId = this.operator.id;
      if (opId === 'VANGUARD' && !this.gear.bamboo && !isV11Early) {
        // Anh Tư: a boat oar across the back, blade up over the shoulder
        for (let s = 0; s <= 44; s += 2) r(s % 16 === 0 ? '#3a2410' : '#9a6a34', -20 + Math.round(s * 0.35) * 2 * 0.5 * 2, Math.round((-60 + s) * gs) + sway, 2, 2);
        r('#2a1a0c', -24, Math.round(-70 * gs) + sway, 8, Math.round(14 * gs));
        r('#b8844a', -22, Math.round(-68 * gs) + sway, 4, Math.round(10 * gs));
        r('#d8a868', -22, Math.round(-68 * gs) + sway, 2, Math.round(10 * gs));
      } else if (opId === 'PYRO') {
        // Cô Ba: a clay fire-pot on a cord at the hip, embers breathing inside
        const glow = Math.floor(performance.now() / 120) % 3;
        r('#1a0e08', -20, -28, 10, 10);
        r('#8a4a2a', -18, -26, 6, 6);
        r(glow === 0 ? '#ffd27a' : glow === 1 ? '#ff9a3a' : '#e85a2a', -16, -28, 2, 2);
        r('#c8b07a', -16, -34, 2, 6);
      }
      // The folk sheet is 1 world unit per pixel (x2 density); the walk frames carry their own bob
      GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, sprW, sprH, footOff);
      if (pSheet) this.renderGrime(ctx, pSheet, animFrame, sprW, sprH, footOff);
      if (opId === 'TECHNICIAN') {
        // Chú Bảy: a canvas tool satchel at the hip, a wrench poking out
        r('#1a1208', -16, -26, 12, 10);
        r('#6a5a3a', -14, -24, 8, 6);
        r('#8a7a52', -14, -24, 8, 2);
        r('#b8bcc0', -8, -32, 2, 8);
        r('#b8bcc0', -10, -34, 6, 2);
      } else if (opId === 'PHANTOM') {
        // Út Bóng: a sheathed dagger strapped to the thigh
        r('#0e0a08', 2, -24, 6, 14);
        r('#7a5a3a', 4, -22, 2, 10);
        r('#e8e0d0', 2, -26, 6, 2);
        r('#c83a2a', 4, -30, 2, 4);
      }
      // Charms hang from the scarf knot on a string
      this.gear.charms.forEach((col, i) => {
        const cx = -8 + i * 6;
        const cy = Math.round((-20 + (i % 2) * 2) * gs) + (this.isMoving ? Math.round(Math.sin(this.walkCycle + i)) * 2 : 0);
        ctx.fillStyle = '#c8b07a';
        ctx.fillRect(cx, cy - 4, 2, 4);
        ctx.fillStyle = '#1a1008';
        ctx.fillRect(cx - 2, cy, 6, 6);
        ctx.fillStyle = col;
        ctx.fillRect(cx, cy, 2, 4);
        ctx.fillRect(cx - 2, cy + 2, 6, 2);
      });
      if (this.soakT > 0 && this.wadeDepth <= 0) {
        // Soaked: trousers a shade darker, water still dripping off the hem and sleeves
        const wet = Math.min(1, this.soakT / 3);
        ctx.globalAlpha = 0.45 * wet;
        ctx.fillStyle = '#0a1418';
        ctx.fillRect(Math.round(-8 * gs), Math.round(-16 * gs), Math.round(16 * gs), Math.round(14 * gs));
        ctx.globalAlpha = 1;
        const t = performance.now() / 1000;
        for (let i = 0; i < 3; i++) {
          const k = (t * 1.6 + i * 0.37) % 1;
          if (Math.random() > wet + 0.2) continue;
          ctx.fillStyle = 'rgba(200, 230, 240, 0.85)';
          ctx.fillRect([-8, 2, 8][i], [-14, -6, -20][i] + Math.round(k * 7) * 2, 2, 2);
        }
      }
      if (this.gear.hat && opId !== 'VANGUARD') {
        // a woven nón lá from the village mat, wide brim shading the face
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(-18, -52, 36, 2);
        ctx.fillStyle = '#e2cf96';
        ctx.fillRect(-14, -54, 28, 2);
        ctx.fillStyle = '#f0e0a8';
        ctx.fillRect(-8, -56, 16, 2);
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(-2, -58, 4, 2);
      }
      if (this.gear.jar > 0) {
        // A glass jar of fireflies on a string at the hip, blinking; dims as they tire out
        const live = Math.min(1, this.gear.jar / 20);
        ctx.fillStyle = '#1a2018';
        ctx.fillRect(4, Math.round(-24 * gs), 10, 12);
        ctx.fillStyle = 'rgba(200, 230, 220, 0.35)';
        ctx.fillRect(6, Math.round(-22 * gs), 6, 8);
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(4, Math.round(-26 * gs), 10, 2);
        const t = performance.now() / 1000;
        for (let i = 0; i < 3; i++) {
          if (Math.sin(t * (3 + i) + i * 2) < 0.2 - live) continue;
          ctx.fillStyle = '#e8ff8a';
          ctx.fillRect(6 + ((i * 2) % 6), Math.round(-20 * gs) + ((i * 3) % 6), 2, 2);
        }
      }
      if (this.hurtFlashTimer > 0 && pSheet) {
        const blink = Math.floor(this.hurtFlashTimer * 24) % 2 === 0;
        GameAssets.drawTint(ctx, pSheet, 'white', animFrame, sprW, sprH, footOff, blink ? 0.85 : 0.25);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = this.hurtFlashTimer > 0 ? '#d94a38' : this.operator.jacketColor;
      ctx.fillRect(-12, -38 - bob, 24, 38);
      ctx.fillStyle = this.operator.visorColor;
      ctx.fillRect(facingLeft ? -10 : 2, -34 - bob, 8, 5);
    }

    if (!aimingUp) drawWeapon();
    this.renderMood(ctx, sprH);
    if (this.wadeDepth > 0) renderWadeOverlay(ctx, Math.round(11 * sprW / 40), this.wadeDepth, performance.now() / 1000, 7);
    if (this.inSkiff) {
      if (this.raftWear >= 0) renderBananaRaft(ctx, this.raftWear);
      else renderSkiffHull(ctx, Math.cos(this.aimAngle) < 0);
    }

    ctx.restore();
  }

  /** Draws vertically flipped 1:1 pixel reflection anchored at feet for Kingdom Two Crowns water surface */
  renderReflection(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    if (this.isDead) return;
    const pSheet = assets?.pixelOperatorSheets[this.operator.id];
    if (!pSheet || !GameAssets.isReady(pSheet.img)) return;
    const facingLeft = Math.cos(this.aimAngle) < 0;
    const isV11 = Boolean(pSheet.heroV11);
    const animFrame = isV11 ? this.sheetFrameV11() : this.sheetFrame(pSheet.cols);

    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y + 4));
    ctx.scale(facingLeft ? -1 : 1, -1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, animFrame, pSheet.frameW * (pSheet.tints ? 1 : 2), pSheet.frameH * (pSheet.tints ? 1 : 2), isV11 ? 3 : 2);
    ctx.restore();
  }

  /** Row 0 of the folk sheet is the walk cycle; row 1 holds idle breathing (0-3) and the dash lunge (4) */
  private sheetFrame(cols: number): number {
    if (this.isDashing) return cols + 4;
    if (this.hurtFlashTimer > 0) return cols + 6;
    if (this.shootAnimTimer > 0 && !this.isMoving) return cols + 5;
    if (this.isMoving) return Math.floor(this.animClock * 15) % cols;
    return cols + (Math.floor(this.animClock * 3) % 4);
  }

  /** Hero v11: huong S/E/N tu aimAngle — goc ±60 do quanh truc doc thi S/N,
      con lai E (lat guong khi quay trai = W). */
  heroDir(): HeroV11Dir {
    const ay = Math.sin(this.aimAngle);
    if (ay > 0.866) return 'S';
    if (ay < -0.866) return 'N';
    return 'E';
  }

  /** Hero v11: khung tuyet doi (row*8+col) theo trang thai that.
      Thu tu uu tien: dash > melee > throw > hurt > shoot > wade > interact
      > walk > idle. Anim 1-luot tinh theo thoi gian con lai cua timer;
      anim loop tinh theo animClock. */
  private sheetFrameV11(): number {
    const dir = this.heroDir();
    const off = HERO_V11_DIR_OFF[dir];
    const idx = (anim: string, col: number) => (HERO_V11_ROWS[anim] + off) * 8 + col;
    if (this.isDashing) {
      const el = Math.max(0, this.dashDuration - this.dashTimer);
      return idx('dash', Math.min(2, Math.floor((el * 1000) / HERO_V11_MS.dash)));
    }
    if (this.meleeAnimT > 0) {
      const el = Math.max(0, this.meleeAnimDur - this.meleeAnimT);
      return idx('melee', Math.min(3, Math.floor((el * 1000) / HERO_V11_MS.melee)));
    }
    if (this.throwAnimT > 0) {
      const el = Math.max(0, 0.24 - this.throwAnimT);
      return idx('throw', Math.min(2, Math.floor((el * 1000) / HERO_V11_MS.throw)));
    }
    if (this.hurtFlashTimer > 0) return idx('hurt', 0);
    if (this.shootAnimTimer > 0) {
      // Audit-scene2x 3c: 0,12s = 2 khung x 60ms (khop shootAnimTimer).
      const el = Math.max(0, 0.12 - this.shootAnimTimer);
      return idx('shoot', Math.min(1, Math.floor((el * 1000) / HERO_V11_MS.shoot)));
    }
    if (this.wadeDepth > 0) {
      return idx('wade', Math.floor(this.animClock * 1000 / HERO_V11_MS.wade) % HERO_V11_FRAMES.wade);
    }
    if (this.interactAnimT > 0) {
      const el = Math.max(0, 0.4 - this.interactAnimT);
      return idx('interact', Math.floor((el * 1000) / HERO_V11_MS.interact) % HERO_V11_FRAMES.interact);
    }
    if (this.isMoving) {
      return idx('walk', Math.floor(this.animClock * 1000 / HERO_V11_MS.walk) % HERO_V11_FRAMES.walk);
    }
    return idx('idle', Math.floor(this.animClock * 1000 / HERO_V11_MS.idle) % HERO_V11_FRAMES.idle);
  }

  /** Hero v11: ve anim die trong 0.6s sau khi chet (5 khung x 120ms, giu
      khung cuoi), khong sung/khong gear. Sau 0.6s thi an han. */
  private renderDeathAnim(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    const pSheet = assets?.pixelOperatorSheets[this.operator.id];
    if (!pSheet?.heroV11 || !GameAssets.isReady(pSheet.img)) return;
    const el = performance.now() - this.deathAtMs;
    if (el < 0 || el > HERO_V11_DUR.die) return;
    const dir = this.heroDir();
    const frame = (HERO_V11_ROWS.die + HERO_V11_DIR_OFF[dir]) * 8
      + Math.min(4, Math.floor(el / HERO_V11_MS.die));
    ctx.save();
    ctx.translate(snapWorldPx(this.x), snapWorldPx(this.y - this.perch));
    if (Math.cos(this.aimAngle) < 0) ctx.scale(-1, 1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, pSheet, frame, pSheet.frameW, pSheet.frameH, 3);
    ctx.restore();
  }

  /** Small hand-held gun drawn as pixel lines along the aim (villager scale), recoil pulls it back */
  private renderFolkGun(ctx: CanvasRenderingContext2D, wType: WeaponType, mx: number, my: number, rx: number) {
    const ax = Math.cos(this.aimAngle);
    const ay = Math.sin(this.aimAngle);
    const back = rx * 0.5;
    const seg = (from: number, to: number, color: string, w: number) =>
      drawPixelLine(ctx, mx + ax * (from + back), my + ay * (from + back), mx + ax * (to + back), my + ay * (to + back), color, w);
    const WOOD = '#8a5f3a';
    const IRON = '#3e3e46';
    switch (wType) {
      case WeaponType.PISTOL:
        seg(-2, 4, WOOD, 4);
        seg(2, 12, IRON, 2);
        break;
      case WeaponType.SHOTGUN:
        seg(-8, 2, WOOD, 4);
        seg(2, 20, IRON, 2);
        seg(8, 14, WOOD, 4);
        break;
      case WeaponType.RIFLE:
        seg(-10, 2, WOOD, 4);
        seg(2, 24, IRON, 2);
        break;
      case WeaponType.GRENADE_LAUNCHER:
        seg(-8, 2, WOOD, 4);
        seg(2, 18, IRON, 6);
        break;
      case WeaponType.FLAMETHROWER:
        seg(-6, 4, '#a8322a', 6);
        seg(4, 20, IRON, 2);
        seg(19, 21, '#ffb84d', 2);
        break;
      case WeaponType.TESLA_CANNON:
        seg(-6, 4, WOOD, 4);
        seg(4, 20, '#b87333', 4);
        seg(19, 21, '#bde8ff', 2);
        break;
      case WeaponType.RAILGUN:
        seg(-8, 4, WOOD, 4);
        seg(4, 24, IRON, 2);
        seg(22, 26, '#e8e0d0', 4);
        break;
      default:
        seg(-4, 4, IRON, 6);
        seg(4, 22, '#8a8a90', 4);
    }
  }
}
