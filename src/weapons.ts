import { WeaponConfig, WeaponType } from './types';
import type { FrameCombatStats } from './frame_effects';

/** Huong C phase 3 — kho dan chung duy nhat: moi sung (tru Luc Cu + No,
 *  dan vo han) nap/xa tu cung 1 pool nay. Pool duoc tao o Player va gan
 *  vao moi WeaponInstance; reserveAmmo chi la cua so nhin vao pool. */
export interface SharedAmmoPool {
  value: number;
}
/** Dan chung luc bat dau run (1 goi $40/100 vien — xem AMMO_COMMON_*). */
export function createSharedAmmoPool(initial: number = 100): SharedAmmoPool {
  return { value: initial };
}

export const WEAPON_DEFINITIONS: Record<WeaponType, WeaponConfig> = {
  [WeaponType.PISTOL]: {
    type: WeaponType.PISTOL,
    name: 'Súng Lục Cũ',
    shortName: 'LỤC',
    description: 'Cây súng lục cũ ba để lại. Không bao giờ hết đạn, bắn chắc tay.',
    cost: 0,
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
    name: 'Súng Hoa Cải',
    shortName: 'HOA CẢI',
    description: 'Một phát xòe bảy viên, hất văng cả đám đang áp sát.',
    cost: 150,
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
    name: 'Súng Trường',
    shortName: 'TRƯỜNG',
    description: 'Súng trường bắn liên thanh, gần xa gì cũng dùng được. Đạn xuyên qua 1 con rồi mới dừng.',
    cost: 270,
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
    name: 'Súng Phóng Lựu M79',
    shortName: 'M79',
    description: 'Lựu đạn nổ trùm cả một khoảng rộng, để lại lửa cháy âm ỉ.',
    cost: 400,
    damage: 230,
    fireRate: 1.0,
    magazineSize: 3,
    reloadTime: 2.0,
    bulletSpeed: 660,
    spread: 0.02,
    bulletsPerShot: 1,
    knockback: 490,
    range: 840,
    explosiveRadius: 220,
    color: '#f87171',
  },
  [WeaponType.FLAMETHROWER]: {
    type: WeaponType.FLAMETHROWER,
    name: 'Ống Phun Dầu',
    shortName: 'PHUN DẦU',
    description: 'Phun dầu cháy thành bức tường lửa, chặn đứng mọi lối hẹp.',
    cost: 340,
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
    name: 'Súng Sét Ông Ba',
    shortName: 'SÉT',
    description: 'Tia sét nhảy qua ba con đứng gần nhau. Con nào đứng dưới bùn nước thì giật càng mạnh.',
    cost: 480,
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
    name: 'Súng Bắn Cá',
    shortName: 'BẮN CÁ',
    description: 'Phóng mũi lao xuyên một đường thẳng, con nào đứng trên đường cũng dính.',
    cost: 620,
    damage: 340,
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
    name: 'Súng Máy Ghe Tuần',
    shortName: 'SÚNG MÁY',
    description: 'Sáu nòng quay tít, hai mươi mốt phát mỗi giây, cày nát cả một đêm.',
    cost: 740,
    // A#10: sat thuong 29 -> 23: DPS ben 434 -> ~344, ngang hang sung Hon
    // (~290-302) thay vi hon ~45%; phanh tien dan lai co y nghia.
    damage: 23,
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
  /** GĐ4: 4 súng mở bằng Hồn (cost $ = 0: không bán ở ghe hàng rong, chỉ mở ở màn Mở khóa). */
  [WeaponType.ROGUE_SHOTGUN]: {
    type: WeaponType.ROGUE_SHOTGUN,
    name: 'Súng Săn',
    shortName: 'SĂN',
    description: 'Súng săn hai nòng cưa ngắn: một phát xòe năm viên, mạnh ở gần, chậm mà chắc.',
    cost: 0,
    damage: 75, // audit 2.1: 75x1.1x5 = 412 DPS (truoc 165)
    fireRate: 1.1,
    magazineSize: 5,
    reloadTime: 1.8,
    bulletSpeed: 860,
    spread: 0.24,
    bulletsPerShot: 5,
    knockback: 300,
    range: 480,
    color: '#f97316',
  },
  [WeaponType.ROGUE_RIFLE]: {
    type: WeaponType.ROGUE_RIFLE,
    name: 'Súng Bắn Tỉa',
    shortName: 'TỈA',
    description: 'Súng bắn tỉa độ lại: xa, chuẩn, một viên là một con nằm xuống.',
    cost: 0,
    damage: 450, // audit 2.1: 450x0.9 = 405 DPS (truoc 144)
    fireRate: 0.9,
    magazineSize: 5,
    reloadTime: 2.0,
    bulletSpeed: 1600,
    spread: 0.005,
    bulletsPerShot: 1,
    knockback: 260,
    range: 1400,
    color: '#7dd3fc',
  },
  [WeaponType.ROGUE_DUAL]: {
    type: WeaponType.ROGUE_DUAL,
    name: 'Lục Đôi',
    shortName: 'ĐÔI',
    description: 'Hai cây lục cùng bắn: nhanh như chớp, đạn bay như mưa.',
    cost: 0,
    damage: 50, // audit 2.1: 50x9.0 = 450 DPS (truoc 234)
    fireRate: 9.0,
    magazineSize: 24,
    reloadTime: 1.3,
    bulletSpeed: 1100,
    spread: 0.09,
    bulletsPerShot: 1,
    knockback: 90,
    range: 800,
    color: '#facc15',
  },
  [WeaponType.ROGUE_CROSSBOW]: {
    type: WeaponType.ROGUE_CROSSBOW,
    name: 'Nỏ Liên Thanh',
    shortName: 'NỎ',
    description: 'Nỏ liên thanh tự chế: không tiếng, không tốn đạn thường — tên tự vót lấy.',
    cost: 0,
    damage: 115, // audit 2.1: 115x3.5 = 402 DPS (truoc 121)
    fireRate: 3.5, // audit 2.1: tang toc ban cung dmg
    magazineSize: 10,
    reloadTime: 1.1,
    bulletSpeed: 900,
    spread: 0.02,
    bulletsPerShot: 1,
    knockback: 120,
    range: 900,
    color: '#a78bfa',
  },
  /** Y tuong 3 (2026-12-05): 2 khung Hon moi (400 + 300 = tong 2.500 Hon).
   *  COI — Sung Coi Dong: dan no vong cung, cham nhung no to (R320, 420 dmg,
   *  0,55/s = 231 DPS don muc tieu, tam gan; manh that khi danh bay 3+ con:
   *  ~405 DPS ben). Khac M79 (ban thang, no ngay): dan coi bay cham 300,
   *  phai dan truoc muc tieu, no cham hon. Khong vuot he cu: DPS don thap
   *  hon Sung Truong 372, chi manh khi bay dong.
   *  VOI — Voi Rong: phun nuoc lam uot (wetTimer 6s) + hat vang manh, dmg
   *  thap co y (15x10 = 150 DPS). Gia tri la mo combo voi Sung Set (quai
   *  uot an set x1,5-2,5) + chan cho. Dan vo han (bom nuoc song — nhu Luc
   *  Cu + No), neu khong 10 phat/s se dot sach kho dan chung. */
  [WeaponType.ROGUE_MORTAR]: {
    type: WeaponType.ROGUE_MORTAR,
    name: 'Súng Cối Đồng',
    shortName: 'CỐI',
    description: 'Súng cối đúc từ cối đồng giã gạo: bắn đạn nổ bay vòng cung, rơi xuống nổ trùm cả một khoảng rộng. Chậm mà chắc — phải đón đầu bầy.',
    cost: 0,
    damage: 420,
    fireRate: 0.55,
    magazineSize: 2,
    reloadTime: 2.6,
    bulletSpeed: 300,
    spread: 0.03,
    bulletsPerShot: 1,
    knockback: 500,
    range: 900,
    explosiveRadius: 320,
    isLobbed: true,
    color: '#f97316',
  },
  [WeaponType.ROGUE_WATER_CANNON]: {
    type: WeaponType.ROGUE_WATER_CANNON,
    name: 'Vòi Rồng',
    shortName: 'VÒI RỒNG',
    description: 'Vòi rồng bơm nước sông: phun tia nước mạnh hất văng quái, làm ướt sũng — con nào ướt thì ăn sét mạnh gấp rưỡi. Không tốn đạn thường.',
    cost: 0,
    damage: 15,
    fireRate: 10,
    magazineSize: 60,
    reloadTime: 1.5,
    bulletSpeed: 600,
    spread: 0.18,
    bulletsPerShot: 1,
    knockback: 220,
    range: 380,
    isWater: true,
    color: '#38bdf8',
  },
  /** Y tuong 7 (2026-12-05): khung HIEM thu 13 — LUOI (Sung Luoi).
   *  Chi mua o ghe Chu Tu, 700 Hon (dat nhat). Dan luoi: cham dich hoac
   *  tuong thi mo luoi giu moi quai trong R150 tai cho 2,5s (nhanh B
   *  keo dai toi 5s). Dmg truc tiep thap co y (60x1,2 = 72 DPS dot pha,
   *  ~53 DPS ben — thap hon ca Voi 150): gia tri la KHONG CHE bay, mo
   *  cua cho sung khac don dmg trong luc bay bi giu (nhu combo Voi+Set).
   *  Khong phai sung chu luc — khong dung de solo boss (can than khi
   *  doi slot: toi da 6 khung/run). */
  [WeaponType.ROGUE_NET_GUN]: {
    type: WeaponType.ROGUE_NET_GUN,
    name: 'Súng Lưới',
    shortName: 'LƯỚI',
    description: 'Súng lưới đan từ lưới bắt cá: bắn lưới chụp cả bầy tại chỗ 2,5 giây — quái bị giữ không nhúc nhích được. Đạn yếu, giữ bầy để súng khác dồn lửa. Chỉ Chú Tư mới có bán.',
    cost: 0,
    damage: 60,
    fireRate: 1.2,
    magazineSize: 6,
    reloadTime: 1.8,
    bulletSpeed: 520,
    spread: 0.05,
    bulletsPerShot: 1,
    knockback: 60,
    range: 520,
    isNet: true,
    netRadius: 150,
    color: '#d6c9a8',
  },
};

export class WeaponInstance {
  /** The gun as it left the maker; config is this with the frame stats applied */
  readonly base: WeaponConfig;
  config: WeaponConfig;
  currentAmmo: number;
  /** Huong C phase 3: kho dan chung (Player tao, gan vao moi sung). Khi co
   *  pool, reserveAmmo doc/ghi qua pool.value; khong co pool (test don le)
   *  thi dung _reserveAmmo rieng nhu cu. Sung dan vo han (Luc Cu, No)
   *  luon tra Infinity, khong cham pool. */
  ammoPool: SharedAmmoPool | null = null;
  private _reserveAmmo: number = 0;
  private _infiniteAmmo: boolean = false;
  get reserveAmmo(): number {
    if (this._infiniteAmmo) return Infinity;
    return this.ammoPool ? this.ammoPool.value : this._reserveAmmo;
  }
  set reserveAmmo(v: number) {
    if (this._infiniteAmmo) return;
    if (this.ammoPool) this.ammoPool.value = v;
    else this._reserveAmmo = v;
  }
  isUnlocked: boolean = false;
  /** Huong C phase 2: so khung roguelite da phan giai (tu runFrames) — null
   *  = khung chua co pick nao (so goc). Player gan lai moi khi runFrames
   *  doi (draft/pick) roi goi applyStats() de tinh lai config. */
  frameStats: FrameCombatStats | null = null;

  fireCooldown: number = 0;
  reloadTimer: number = 0;
  reloadTotalDuration: number = 0;
  isReloading: boolean = false;

  // Breakthrough: Active Reload, Overcharged Mag & Minigun Overheat
  activeReloadAttempted: boolean = false;
  activeReloadBonus: boolean = false;
  heatLevel: number = 0; // 0..1 — nhiet Sung May: +0,055/phat, giam 0,28/s.
  // R-A#4: KHONG phai co che chet — heatLevel chi la cong tac mo dan no
  // cua Sung May nhanh A (frame.explosiveRounds, player.ts: dan no khi
  // heatLevel >= 0,7 o A2, luon no tu A3). Huong C phase 5: hieu ung dan no
  // Thuc tinh cu (R58 khi nong, bat ke nhanh) da go. Khong co hinh phat
  // qua nhiet (khong khoa co, khong giam DPS). KHONG xoa 3 dong nay.
  shotCounter: number = 0;

  constructor(type: WeaponType, isUnlocked: boolean = false, initialReserve: number = 100) {
    this.base = WEAPON_DEFINITIONS[type];
    this.config = { ...this.base };
    this.currentAmmo = this.config.magazineSize;
    this._infiniteAmmo = type === WeaponType.PISTOL || type === WeaponType.ROGUE_CROSSBOW || type === WeaponType.ROGUE_WATER_CANNON;
    // initialReserve chi con y nghia khi sung chua gan pool chung (test
    // don le); trong game Player gan pool ngay sau khi tao sung.
    this._reserveAmmo = this._infiniteAmmo ? 0 : initialReserve;
    this.isUnlocked = isUnlocked;
  }

  /** Huong C phase 5: Thuc tinh = khung dat Lv.5 (4 pick nhanh) — CHI la
   *  co danh dau cap (dung cho check + UI vong sang nong sung). Cac hieu
   *  ung Thuc tinh cu (Luc ban doi, Hoa Cai lua xanh, Truong nay dan,
   *  M79 +25% no + chum no phu, Set nhay 5 + vong xoay, Ban Ca Void Prism,
   *  Sung May dan no R58) da GO HET o phase 5 vi chung cong don / tang
   *  mien phi cho nhanh Lv.5 moi; hieu ung Thuc tinh gio CHI nam trong
   *  pick tier 5 cua tung nhanh (frame_effects.ts). Phun Dau "Blue
   *  Napalm" va 4 sung Hon chi co TEN Thuc tinh cu, khong co code hieu
   *  ung nao — khong co gi de go. */
  get isAwakened(): boolean {
    return this.upgradeLevel >= 5;
  }

  /** Cap khung hien tai (1..5; chua co khung = 1) — dung cho isAwakened
   *  va vong dong trang tri tren nong sung (player.ts). */
  get upgradeLevel(): number {
    return this.frameStats?.level ?? 1;
  }

  /** Rebuild config from the base + so khung (frameStats).
   *  Huong C phase 4: bo phan so shop (stats 6 chi so) — chi con mult* /
   *  set* cua nhanh len cap (vd setMagazine 24 thay 6x1,5). */
  applyStats() {
    const b = this.base;
    const c = this.config;
    const f = this.frameStats;
    c.magazineSize =
      f?.magSet != null
        ? f.magSet
        : Math.max(1, Math.round(b.magazineSize * (f?.magMult ?? 1) + (f?.magAdd ?? 0)));
    c.reloadTime = f?.reloadSet != null ? f.reloadSet : b.reloadTime * (f?.reloadMult ?? 1);
    c.spread = b.spread;
    c.range = f?.rangeSet != null ? f.rangeSet : b.range * (f?.rangeMult ?? 1);
    c.bulletSpeed = b.bulletSpeed;
    // Y tuong 7: ban kinh no/luoi nhan he so nhanh (multAoeRadius). Truoc
    // day aoeRadiusMult chi luu trong FrameCombatStats ma khong ap vao
    // config — pick "No rong +25%" cua COI-A (Y tuong 3) chi nam tren
    // giay, ban kinh no that khong doi. Sua o day (1 cho duy nhat tinh
    // lai config): COI-A + LUOI-A gio rong that. He so operator PYRO
    // (modifiers.explosionScale) nhan them luc tao dan, khong trung.
    if (b.explosiveRadius) c.explosiveRadius = b.explosiveRadius * (f?.aoeRadiusMult ?? 1);
    if (b.netRadius) c.netRadius = b.netRadius * (f?.aoeRadiusMult ?? 1);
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
    this.fireCooldown = 1 / (this.config.fireRate * fireRateMult);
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
