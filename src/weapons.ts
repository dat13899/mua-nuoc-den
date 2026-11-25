import { WeaponConfig, WeaponType } from './types';

export const WEAPON_DEFINITIONS: Record<WeaponType, WeaponConfig> = {
  [WeaponType.PISTOL]: {
    type: WeaponType.PISTOL,
    name: 'Beretta M9',
    shortName: 'PISTOL',
    description: 'Súng lục tiêu chuẩn vô hạn đạn, độ chính xác cao.',
    cost: 0,
    ammoPackCost: 0,
    ammoPackAmount: 999,
    damage: 32,
    fireRate: 5.2,
    magazineSize: 14,
    reloadTime: 0.95,
    bulletSpeed: 1040,
    spread: 0.032,
    bulletsPerShot: 1,
    knockback: 135,
    range: 920,
    color: '#fbbf24',
  },
  [WeaponType.SHOTGUN]: {
    type: WeaponType.SHOTGUN,
    name: 'Remington 870',
    shortName: 'SHOTGUN',
    description: 'Bắn chùm 7 viên xòe rộng, đẩy lùi mạnh bầy zombie áp sát.',
    cost: 150,
    ammoPackCost: 45,
    ammoPackAmount: 24,
    damage: 25,
    fireRate: 1.5,
    magazineSize: 6,
    reloadTime: 1.6,
    bulletSpeed: 860,
    spread: 0.21,
    bulletsPerShot: 7,
    knockback: 320,
    range: 570,
    color: '#fb923c',
  },
  [WeaponType.RIFLE]: {
    type: WeaponType.RIFLE,
    name: 'AK-47 Tactical',
    shortName: 'AK-47',
    description: 'Súng trường tự động tốc độ cao, đa dụng mọi cự ly.',
    cost: 270,
    ammoPackCost: 60,
    ammoPackAmount: 90,
    damage: 38,
    fireRate: 9.8,
    magazineSize: 30,
    reloadTime: 1.45,
    bulletSpeed: 1140,
    spread: 0.07,
    bulletsPerShot: 1,
    knockback: 150,
    range: 1150,
    color: '#38bdf8',
  },
  [WeaponType.GRENADE_LAUNCHER]: {
    type: WeaponType.GRENADE_LAUNCHER,
    name: 'M79 Thumper',
    shortName: 'M79',
    description: 'Phóng lựu đạn nổ AOE cực mạnh, để lại vùng lửa thiêu đốt.',
    cost: 400,
    ammoPackCost: 85,
    ammoPackAmount: 6,
    damage: 230,
    fireRate: 1.0,
    magazineSize: 3,
    reloadTime: 2.0,
    bulletSpeed: 660,
    spread: 0.02,
    bulletsPerShot: 1,
    knockback: 490,
    range: 840,
    explosiveRadius: 170,
    color: '#f87171',
  },
  [WeaponType.FLAMETHROWER]: {
    type: WeaponType.FLAMETHROWER,
    name: 'Hellfire Flamer',
    shortName: 'FLAMER',
    description: 'Phun biển lửa xuyên đám đông tại các cửa hẹp và đốt cháy liên tục.',
    cost: 340,
    ammoPackCost: 70,
    ammoPackAmount: 100,
    damage: 17,
    fireRate: 18.0,
    magazineSize: 80,
    reloadTime: 1.75,
    bulletSpeed: 520,
    spread: 0.16,
    bulletsPerShot: 1,
    knockback: 45,
    range: 340,
    isFlame: true,
    color: '#f97316',
  },
  [WeaponType.TESLA_CANNON]: {
    type: WeaponType.TESLA_CANNON,
    name: 'Tesla Arc Cannon',
    shortName: 'TESLA',
    description: 'Tia sét nhảy chuỗi tới 3 mục tiêu lân cận (+45% DMG trong bùn).',
    cost: 480,
    ammoPackCost: 90,
    ammoPackAmount: 30,
    damage: 88,
    fireRate: 2.8,
    magazineSize: 12,
    reloadTime: 1.65,
    bulletSpeed: 1280,
    spread: 0.015,
    bulletsPerShot: 1,
    knockback: 110,
    range: 920,
    isTesla: true,
    color: '#22d3ee',
  },
  [WeaponType.RAILGUN]: {
    type: WeaponType.RAILGUN,
    name: 'Hyperion Railgun',
    shortName: 'RAILGUN',
    description: 'Bắn tia plasma tức thời xuyên thủng toàn bộ zombie trên đường thẳng!',
    cost: 620,
    ammoPackCost: 110,
    ammoPackAmount: 14,
    damage: 310,
    fireRate: 1.15,
    magazineSize: 5,
    reloadTime: 1.9,
    bulletSpeed: 2400,
    spread: 0,
    bulletsPerShot: 1,
    knockback: 380,
    range: 1350,
    isRailgun: true,
    color: '#e879f9',
  },
  [WeaponType.MINIGUN]: {
    type: WeaponType.MINIGUN,
    name: 'Vulcan Minigun',
    shortName: 'MINIGUN',
    description: 'Súng 6 nòng 22 phát/giây, bão đạn nghiền nát cả làn sóng zombie.',
    cost: 740,
    ammoPackCost: 120,
    ammoPackAmount: 200,
    damage: 29,
    fireRate: 21.0,
    magazineSize: 120,
    reloadTime: 2.3,
    bulletSpeed: 1200,
    spread: 0.12,
    bulletsPerShot: 1,
    knockback: 95,
    range: 1050,
    color: '#facc15',
  },
};

export class WeaponInstance {
  config: WeaponConfig;
  currentAmmo: number;
  reserveAmmo: number;
  isUnlocked: boolean = false;
  upgradeLevel: number = 1;
  readonly maxUpgradeLevel: number = 5;

  fireCooldown: number = 0;
  reloadTimer: number = 0;
  reloadTotalDuration: number = 0;
  isReloading: boolean = false;

  // Breakthrough: Active Reload, Overcharged Mag & Minigun Overheat
  activeReloadAttempted: boolean = false;
  activeReloadBonus: boolean = false;
  heatLevel: number = 0; // 0..1 (Minigun Lv.5 HE Overheat)
  shotCounter: number = 0;

  constructor(type: WeaponType, isUnlocked: boolean = false, initialReserve: number = 100) {
    this.config = WEAPON_DEFINITIONS[type];
    this.currentAmmo = this.config.magazineSize;
    this.reserveAmmo = type === WeaponType.PISTOL ? Infinity : initialReserve;
    this.isUnlocked = isUnlocked;
  }

  get isAwakened(): boolean {
    return this.upgradeLevel >= this.maxUpgradeLevel;
  }

  getAwakeningName(): string {
    switch (this.config.type) {
      case WeaponType.PISTOL:
        return 'Double-Tap Sidearm';
      case WeaponType.SHOTGUN:
        return "Dragon's Breath";
      case WeaponType.RIFLE:
        return 'Gauss Ricochet';
      case WeaponType.GRENADE_LAUNCHER:
        return 'Cluster Barrage';
      case WeaponType.FLAMETHROWER:
        return 'Blue Napalm';
      case WeaponType.TESLA_CANNON:
        return 'Stormbreaker Vortex';
      case WeaponType.RAILGUN:
        return 'Void Prism';
      case WeaponType.MINIGUN:
        return 'Shredder HE';
    }
  }

  getUpgradeCost(): number {
    return 115 + (this.upgradeLevel - 1) * 95;
  }

  getUpgradeDamageMult(): number {
    return 1 + (this.upgradeLevel - 1) * 0.18;
  }

  getUpgradeFireRateMult(): number {
    return 1 + (this.upgradeLevel - 1) * 0.1;
  }

  upgrade(): boolean {
    if (this.upgradeLevel >= this.maxUpgradeLevel) return false;
    this.upgradeLevel++;
    return true;
  }

  update(dt: number) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.heatLevel > 0) {
      this.heatLevel = Math.max(0, this.heatLevel - dt * 0.28);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.finishReload();
      }
    }
  }

  canShoot(): boolean {
    return !this.isReloading && this.fireCooldown <= 0 && this.currentAmmo > 0;
  }

  getReloadProgress(): number {
    if (!this.isReloading || this.reloadTotalDuration <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - this.reloadTimer / this.reloadTotalDuration));
  }

  startReload(reloadSpeedMult: number = 1.0): boolean {
    if (this.isReloading) return false;
    if (this.currentAmmo >= this.config.magazineSize) return false;
    if (this.reserveAmmo <= 0) return false;

    this.isReloading = true;
    this.activeReloadAttempted = false;
    this.activeReloadBonus = false;
    this.reloadTotalDuration = this.config.reloadTime / reloadSpeedMult;
    this.reloadTimer = this.reloadTotalDuration;
    return true;
  }

  /**
   * Gears-style Active Reload: hit [R] again during [0.42 .. 0.64] sweet spot for instant
   * reload + Overcharged Mag (+35% DMG & +1 pierce). Missing jams slightly (+0.25s).
   */
  tryActiveReload(): 'SUCCESS' | 'FAIL' | 'IGNORED' {
    if (!this.isReloading || this.activeReloadAttempted) return 'IGNORED';
    const progress = this.getReloadProgress();
    // Ignore accidental double-tap within very first 12% of reload start
    if (progress < 0.12) return 'IGNORED';

    this.activeReloadAttempted = true;
    if (progress >= 0.42 && progress <= 0.64) {
      this.finishReload(true);
      return 'SUCCESS';
    }
    this.reloadTimer += 0.25;
    this.reloadTotalDuration += 0.25;
    return 'FAIL';
  }

  finishReload(overcharged: boolean = false) {
    this.isReloading = false;
    this.reloadTimer = 0;
    this.activeReloadAttempted = false;
    this.activeReloadBonus = overcharged;

    const needed = this.config.magazineSize - this.currentAmmo;
    if (this.reserveAmmo === Infinity) {
      this.currentAmmo = this.config.magazineSize;
    } else {
      const reloadAmount = Math.min(needed, this.reserveAmmo);
      this.currentAmmo += reloadAmount;
      this.reserveAmmo -= reloadAmount;
    }
  }

  instantRefillMag(overcharged: boolean = false) {
    this.finishReload(overcharged);
  }

  onShoot(fireRateMult: number = 1.0, reloadSpeedMult: number = 1.0) {
    this.currentAmmo--;
    this.shotCounter++;
    if (this.config.type === WeaponType.MINIGUN) {
      this.heatLevel = Math.min(1, this.heatLevel + 0.055);
    }
    this.fireCooldown = 1 / (this.config.fireRate * fireRateMult * this.getUpgradeFireRateMult());
    if (this.currentAmmo <= 0) {
      this.activeReloadBonus = false;
      this.startReload(reloadSpeedMult);
    }
  }

  addReserveAmmo(amount: number) {
    if (this.reserveAmmo !== Infinity) {
      this.reserveAmmo += amount;
    }
  }
}
