import type { PersistentBuildKind } from './bigupdate';
import type { GraphicsQuality } from './graphics_quality';

export interface Vec2 {
  x: number;
  y: number;
}

export enum WeaponType {
  PISTOL = 'PISTOL',
  SHOTGUN = 'SHOTGUN',
  RIFLE = 'RIFLE',
  GRENADE_LAUNCHER = 'GRENADE_LAUNCHER',
  FLAMETHROWER = 'FLAMETHROWER',
  TESLA_CANNON = 'TESLA_CANNON',
  RAILGUN = 'RAILGUN',
  MINIGUN = 'MINIGUN',
  /** GĐ4: 4 súng mở bằng Hồn (không bán bằng $ ở ghe hàng rong). */
  ROGUE_SHOTGUN = 'ROGUE_SHOTGUN',
  ROGUE_RIFLE = 'ROGUE_RIFLE',
  ROGUE_DUAL = 'ROGUE_DUAL',
  ROGUE_CROSSBOW = 'ROGUE_CROSSBOW',
  /** Y tuong 3 (2026-12-05): 2 khung Hon moi — COI (sung coi, dan no
   *  vong cung) + VOI (voi rong, phun nuoc lam uot). Tong 6 khung Hon,
   *  2.500 Hon. */
  ROGUE_MORTAR = 'ROGUE_MORTAR',
  ROGUE_WATER_CANNON = 'ROGUE_WATER_CANNON',
  /** Y tuong 7 (2026-12-05): khung HIEM thu 13 — LUOI (sung luoi, ban
   *  luoi giu bay tai cho). Chi mua o ghe Chu Tu (khong ban o man Mo
   *  khoa), gia 700 Hon — dat nhat. Tong 7 khung Hon, 3.200 Hon. */
  ROGUE_NET_GUN = 'ROGUE_NET_GUN',
}

export interface WeaponConfig {
  type: WeaponType;
  name: string;
  shortName: string;
  description: string;
  cost: number;
  damage: number;
  fireRate: number;
  magazineSize: number;
  reloadTime: number;
  bulletSpeed: number;
  spread: number;
  bulletsPerShot: number;
  knockback: number;
  range: number;
  explosiveRadius?: number;
  isFlame?: boolean;
  isTesla?: boolean;
  isRailgun?: boolean;
  /** Y tuong 3: dan coi bay vong cung (z len roi xuong theo quang duong). */
  isLobbed?: boolean;
  /** Y tuong 3: tia nuoc — trung dich thi uot (wetTimer) thay vi chay. */
  isWater?: boolean;
  /** Y tuong 7: dan luoi — cham dich/tuong thi mo luoi giu bay trong
   *  ban kinh netRadius (giay giu lay tu frame.stun, mac dinh 2,5s). */
  isNet?: boolean;
  netRadius?: number;
  color: string;
}

export enum ZombieType {
  WALKER = 'WALKER',
  RUNNER = 'RUNNER',
  TANK = 'TANK',
  EXPLODER = 'EXPLODER',
  SPITTER = 'SPITTER',
  STALKER = 'STALKER',
  SUMMONER = 'SUMMONER',
  BOSS = 'BOSS',
  /** V3: Kẻ Bơi — bơi nhanh dưới nước, lên cạn thì chậm (mở đêm 4). */
  SWIMMER = 'SWIMMER',
  /** V3: Ma Da — tay dài quắp người chơi lôi về phía nước (mở đêm 5). */
  GRABBER = 'GRABBER',
  /** V3: Kẻ Lặn — lặn mất dạng, trồi lên ngay cạnh người chơi (mở đêm 5). */
  DIVER = 'DIVER',
  /** V3: Kẻ Leo — trèo nhà/tháp/tường, bắn rụng khi đang leo (x2 sát thương) (mở đêm 6). */
  CLIMBER = 'CLIMBER',
  /** V3: Kẻ Chui — chui dưới bùn, vệt bùn báo hướng nó tới, trồi lên sau lưng (mở đêm 6). */
  BURROWER = 'BURROWER',
  /** V3: Lân Tinh — đốm lửa ma lơ lửng trên nước, xuyên chướng ngại thấp; gần ánh sáng thì hiện hình + yếu đi. Không nhận affix. (mở đêm 7). */
  WISP = 'WISP',
  /** V3: Kẻ Húc — rống 0.7s rồi húc thẳng, húc đổ cả rào mỏng; né sang bên lúc nó rống (mở đêm 7). */
  CHARGER = 'CHARGER',
  /** V3: Kẻ Ném — ném đá, xác cá, bùn từ xa theo đường vòng cung; thấy nó giơ tay thì di chuyển là né được (mở đêm 8). */
  THROWER = 'THROWER',
  /** Vo Tan dot 2 (17): Kẻ Hút — bám vào người chơi/dân, hút máu hồi cho chính nó; để lâu nó to ra (mở đêm 8). */
  LEECHER = 'LEECHER',
  /** Vo Tan dot 2 (18): Kẻ Quật — hai tay to như chày, đập đất tạo sóng xung kích lan ra (mở đêm 9). */
  SLAMMER = 'SLAMMER',
  /** Vo Tan dot 2 (19): Kẻ Mù — không mắt, phun bùn đen làm mờ tầm nhìn một lúc (mở đêm 9). */
  BLINDER = 'BLINDER',
  /** Vo Tan dot 2 (20): Kẻ Gào — gào làm choáng 1 giây và tăng tốc bầy xung quanh (mở đêm 10). */
  SCREAMER = 'SCREAMER',
  /** Vo Tan dot 2 (21): Kẻ Hồi — đứng sau hồi máu cho quái xung quanh; giết nó trước khi bầy khó chết (mở đêm 10). */
  MENDER = 'MENDER',
  /** Đợt 2 nhóm B: Kẻ Phình — bụng căng nước, chậm chạp; chết vỡ ra 2–3 Kẻ Lết con. Bắn từ xa, đừng để nó tới sát mới giết (mở đêm 11). */
  BLOATER = 'BLOATER',
  /** Đợt 2 nhóm B: Kẻ Khiên — khiên bùn chặn đạn thường phía trước; vòng sang hông, hoặc dùng lựu/đạn nổ (mở đêm 12). */
  SHIELDER = 'SHIELDER',
  /** Đợt 2 nhóm B: Kẻ Trống — gõ bụng, bầy xung quanh chạy nhanh hơn; giết nó trước (mở đêm 12). */
  DRUMMER = 'DRUMMER',
  /** Đợt 2 nhóm B: Kẻ Giáp — đạn thường nảy ra phía trước; điểm yếu là khe hở sau lưng. Key SHELLBACK (ARMORED trùng key affix) (mở đêm 13). */
  SHELLBACK = 'SHELLBACK',
  /** Đợt 2 nhóm B: Kẻ Giả — giả thùng tiếp tế/dân kêu cứu, tới gần mới lộ hình; để ý thùng có khe mắt phát sáng. Không nhận affix (mở đêm 14). */
  MIMIC = 'MIMIC',
  /** Vo Tan dot 3 (27): Kẻ Tái — bị thương thì mọc lại thịt rất nhanh (6% máu tối đa/giây trong 4s sau khi bị đánh); dồn sát thương giết dứt trong một đợt (mở đêm 14). */
  REGROWER = 'REGROWER',
  /** Vo Tan dot 3 (28): Bóng Sương — nửa trong suốt, đạn thường chỉ 50% trúng; đèn pin rọi vào (hoặc lúc nó tấn công) thì hiện rõ, mất né 3s. Không nhận affix (mở đêm 15). */
  MISTLING = 'MISTLING',
  /** Vo Tan dot 3 (29): Kẻ Bùn — thân bùn nhão, đạn thường chỉ gây 50% sát thương; lửa ×2 (bùn khô cứng rồi vỡ). Khắc chế: súng phun lửa / đạn lửa / lựu cháy (mở đêm 16). */
  MUDDY = 'MUDDY',
  /** Vo Tan dot 3 (30): Kẻ Bẫy — đào hố bùn ngụy trang (tối đa 3 hố), người/dân bước vào kẹt 2 giây; hố hơi sậm màu, chó Mực đánh hơi báo trước (mở đêm 16). */
  TRAPPER = 'TRAPPER',
  /** Vo Tan dot 3 (31): Trùm Bùn — trùm mini, tay bùn khổng lồ quật sóng xung kích lớn (bán kính 340, 40 sát thương); xuất hiện mỗi mốc 5 đêm (đêm 5). */
  MUD_TYRANT = 'MUD_TYRANT',
  /** Vo Tan dot 3 (32): Bà Đồng Sông — trùm mini bay lơ lửng, gọi sương mù dày (giảm tầm nhìn) + gọi bầy nhỏ; mỗi con bầy nhỏ chết làm nó yếu đi 5% máu. Đêm 10. */
  RIVER_WITCH = 'RIVER_WITCH',
  /** Vo Tan dot 3 (33): Cá Sấu Chìm — trùm mini lao đớp từ dưới nước; da dày (sát thương thường ×0,6), lúc há miệng đớp (windup) thì hở bụng chịu ×2. Đêm 15. */
  DROWNED_CROC = 'DROWNED_CROC',
  /** Vo Tan dot 3 (34): Kẻ Khổng Lồ — trùm mini cao gấp đôi, bước chậm, mỗi bước rung màn hình, phá tường bằng tay không (×3 sát thương công trình). Đêm 20. */
  GIANT = 'GIANT',
  /** Vo Tan dot 3 (35): Ma Nữ Sông — trùm mini, tiếng khóc làm SỢ tăng nhanh (+14/giây trong 500), gọi Bóng Sương; lúc khóc thì đứng yên — đó là lúc áp sát an toàn nhất. Đêm 25. */
  WAILING_MAIDEN = 'WAILING_MAIDEN',
  /** Vo Tan dot 3 (36): Vua Nước Đen — trùm cuối vô tận, mỗi 10 đêm xuất hiện 1 lần (thêm, không thay boss đêm đó), mỗi lần mạnh hơn (+50% máu, +15% sát thương theo số lần đã giết) và đổi chiêu theo chu kỳ: dâng nước → gọi bầy → hút đèn. Giết rớt nhiều Hồn. Đêm 10/20/30… */
  BLACKWATER_KING = 'BLACKWATER_KING',
}

export type EliteAffix = 'NONE' | 'SHOCK' | 'BLAZING' | 'ARMORED' | 'VAMPIRIC';

/** What the Người Chìm horde has adapted against after a night (Bến Đầu Nguồn) */
export type AdaptKind = 'NONE' | 'FIRE' | 'SHOCK' | 'BLAST' | 'LEAD';

export type BossVariant = 'TYRANT' | 'OVERLORD';

export interface ZombieConfig {
  type: ZombieType;
  name: string;
  description: string;
  maxHealth: number;
  speed: number;
  damage: number;
  attackRate: number;
  radius: number;
  scoreValue: number;
  cashValue: number;
  bioValue: number;
  color: string;
  headColor: string;
}

export enum PropType {
  WALL = 'WALL',
  BARREL = 'BARREL',
  BARRICADE = 'BARRICADE',
  MUD = 'MUD',
}

/** World-unit height of wall facades in the 3/4 view (also used for their cast shadows). */
export const WALL_FACADE_H = 44;
/**
 * Height (world units) of the player's gun above the feet. Shots are simulated on the ground plane
 * but drawn raised by this much, and the cursor is read as pointing at chest height, so the laser,
 * the tracer and the crosshair all lie on one line and a cursor on a Người Chìm's body hits it.
 */
export const AIM_HEIGHT = 24;

export interface WallProp {
  id: number;
  type: PropType.WALL;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  isSubwayCar?: boolean;
  isParapet?: boolean;
  /** Delta map: render as a thatched stilt house instead of a bunker wall */
  isStiltHouse?: boolean;
  /** Which village house it is: 0 thatch stilt, 1 tiled brick, 2 tin roof, 3 mud hut, 4 timber stilt */
  houseStyle?: number;
}

export interface BarrelProp {
  id: number;
  type: PropType.BARREL;
  variant: 'FUEL'; // user 2026-12-03: xoa thung cryo
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  radius: number;
  health: number;
  maxHealth: number;
  isExploded: boolean;
  explosionRadius: number;
  damage: number;
}

export interface BarricadeProp {
  id: number;
  type: PropType.BARRICADE;
  x: number;
  y: number;
  width: number;
  height: number;
  health: number;
  maxHealth: number;
  isDestroyed: boolean;
  /** Built by the player from bamboo (drawn as a bamboo fence) */
  bamboo?: boolean;
  /** Tường đất: a mud wall on a bamboo frame (tougher, does not burn) */
  mud?: boolean;
  /** GĐ2: công trình giữ lại qua các lần chơi (đồng bộ với VillageSaveData.structures) */
  persistent?: boolean;
  /** Id của bản ghi VillageStructure tương ứng trong save */
  structId?: number;
  /** Tường đá (TUONG_DA) */
  stone?: boolean;
  /** Nhà dân (NHA_DAN) */
  house?: boolean;
  /** Kho làng (KHO) */
  shed?: boolean;
  /** Giếng làng (GIENG) */
  well?: boolean;
  /** Giá sửa bằng $ (mặc định 30 cho rào theo run; công trình vĩnh viễn = 50% giá xây) */
  repairCost?: number;
}

export interface MudProp {
  id: number;
  type: PropType.MUD;
  x: number;
  y: number;
  width: number;
  height: number;
  slowFactor: number;
}

export interface Landmine {
  id: number;
  x: number;
  y: number;
  radius: number;
  triggerRadius: number;
  explosionRadius: number;
  damage: number;
  armTimer: number;
  isDetonated: boolean;
  pulseTimer: number;
}

export interface SentryTurret {
  id: number;
  x: number;
  y: number;
  radius: number;
  angle: number;
  range: number;
  fireRate: number;
  fireCooldown: number;
  damage: number;
  lifeTime: number;
  maxLifeTime: number;
  muzzleFlashTimer: number;
  /** A rescued villager standing guard for the night (drawn as a person with a musket) */
  villager?: { name: string; shirt: string; hat: string };
  /** GĐ2: tháp canh giữ lại qua các lần chơi */
  persistent?: boolean;
  /** Id của bản ghi VillageStructure tương ứng trong save */
  structId?: number;
  /** Y tuong 10 — cap thap (1..3) cua thap vinh vien nay; thap tam mac dinh 1. */
  towerLevel?: number;
  /** Y tuong 10 — nhip trong cap 3 (1 = vua danh, giam dan ve 0 de ve vong lan). */
  drumPulse?: number;
}

export interface ThrownGrenade {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  flightTime: number;
  explosionRadius: number;
  damage: number;
}

export interface OrbitalStrike {
  id: number;
  x: number;
  y: number;
  delay: number;
  maxDelay: number;
  radius: number;
  damage: number;
  detonated: boolean;
}

export interface FireZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  duration: number;
  maxDuration: number;
  dps: number;
  tickTimer: number;
  /** Huong C phase 2: vung dau (Phun Dau B) — quai trong vung cham lai
   *  (ti le toc con lai 1 - slow, vd slow 0,4 = cham 40%). */
  slow?: number;
}

export interface AcidProjectile {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  flightTime: number;
  damage: number;
  poolRadius: number;
}

/** V3: Kẻ Ném — đá ném bay vòng cung, gây sát thương trực tiếp khi chạm đất (không để lại vũng). */
export interface ThrownProjectile {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  flightTime: number;
  damage: number;
}

/** Mech 17-26: Kẻ Quật — sóng xung kích lan ra từ điểm đập. Vành sóng có
 * bề dày ±24, chỉ trúng người chơi 1 lần mỗi sóng. */
export interface Shockwave {
  id: number;
  x: number;
  y: number;
  /** Bán kính hiện tại của vành sóng (nở 30 -> maxRadius, tốc 320 u/s). */
  radius: number;
  /** Bán kính tối đa của vành sóng (mặc định 260 — sóng Kẻ Quật; Trùm Bùn 340). */
  maxRadius?: number;
  /** Đã trúng người chơi chưa (mỗi sóng chỉ trúng 1 lần). */
  hitPlayer: boolean;
  /** Sát thương khi vành chạm người chơi (đã scale theo độ khó đêm). */
  damage: number;
}

/** Mech 17-26: Kẻ Mù — cục bùn bay vòng cung tới điểm rơi; chạm đất thì
 * người chơi trong 80 bị mờ mắt 2,5s. */
export interface MudGlob {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  flightTime: number;
}

export interface AcidPool {
  id: number;
  x: number;
  y: number;
  radius: number;
  duration: number;
  dps: number;
  tickTimer: number;
}

export interface LaserGate {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  switchX: number;
  switchY: number;
  activeTimer: number;
  maxActiveTime: number;
  cooldown: number;
  maxCooldown: number;
}

export interface CarWreck {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  alarmTimer: number;
  maxAlarmTime: number;
  triggered: boolean;
  exploded: boolean;
  pulseTimer: number;
}

export interface BlastDoor {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  switchX: number;
  switchY: number;
  closedTimer: number;
  maxClosedTime: number;
  cooldown: number;
  maxCooldown: number;
}

export interface SubwayTrainState {
  enabled: boolean;
  active: boolean;
  warningTimer: number;
  trainX: number;
  trainY: number;
  trainWidth: number;
  trainHeight: number;
  speed: number;
  direction: 1 | -1;
  cycleTimer: number;
  cycleInterval: number;
}


export interface LightningArc {
  points: Vec2[];
  alpha: number;
  color: string;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  alpha: number;
  width: number;
  /** G7 fx-pixelfx: ve bang sheet pixelfx arcane-beam thay cho pixel line */
  sheet?: 'beam' | 'beamGold';
}

export type MapId = 'BEN_DAU_NGUON';

export type WeatherType = 'ASH' | 'SPORES' | 'RAIN' | 'SPARKS';

export interface MapMeta {
  id: MapId;
  name: string;
  subtitle: string;
  weather: WeatherType;
  description: string;
}

export type OperatorId = 'VANGUARD' | 'TECHNICIAN' | 'PYRO' | 'PHANTOM';

export interface OperatorConfig {
  id: OperatorId;
  name: string;
  codename: string;
  icon: string;
  accentColor: string;
  jacketColor: string;
  visorColor: string;
  passiveText: string;
  ultimateName: string;
  ultimateDesc: string;
  ultimateCooldown: number;
  baseHpBonus: number;
  baseArmor: number;
  baseSpeedMult: number;
  baseCritBonus: number;
  maxDashCharges: number;
  extraTurrets: number;
  extraMines: number;
  extraGrenades: number;
  fireImmune: boolean;
}

export type DifficultyMode = 'STANDARD' | 'HARDCORE' | 'NIGHTMARE';

export type PerkId =
  | 'HOLLOW_POINT'
  | 'SLEIGHT_OF_HAND'
  | 'MUD_BOOTS'
  | 'JUGGERNAUT'
  | 'PIERCING_ROUNDS'
  | 'VAMPIRISM'
  | 'ADRENALINE_DASH'
  | 'CRITICAL_EYE'
  | 'PYROMANIAC'
  | 'SHIELD_BATTERY'
  | 'TURRET_OVERCLOCK'
  | 'CRYO_MUNITIONS';

export interface PerkConfig {
  id: PerkId;
  name: string;
  tag: string;
  description: string;
  icon: string;
}

export interface PlayerModifiers {
  damageMult: number;
  fireRateMult: number;
  reloadSpeedMult: number;
  moveSpeedMult: number;
  mudImmune: boolean;
  piercingCount: number;
  lifeOnKill: number;
  dashCooldownMult: number;
  critChance: number;
  critMult: number;
  explosionScale: number;
  turretPowerMult: number;
  cryoOnHitChance: number;
  fireImmune: boolean;
}

export type MetaUpgradeKey =
  | 'hpRank'
  | 'armorRank'
  | 'cashRank'
  | 'critRank'
  | 'speedRank'
  | 'gearRank'
  | 'dmgRank'
  | 'xpRank'
  | 'pointRank'
  | 'resRank'
  | 'dogRank'
  | 'meleeRank'
  | 'foodRank';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  shadowsEnabled: boolean;
  weatherEnabled: boolean;
  glPostFxEnabled: boolean;
  /** Hieu ung man hinh cu: lop scanline mo + vien toi, mac dinh TAT */
  crtEnabled: boolean;
  shakeScale: number; // 0, 0.5, 1.0
  /** A#15: giam chop sang (set, no) thanh tint nhe — mac dinh tat */
  reduceFlash: boolean;
  bgmEnabled: boolean;
  muted: boolean;
  /** Am luong tong 0..1 (mac dinh 0.85 = gain cu) */
  volume: number;
  /** C#19: am luong rieng nhac nen 0..1 (mac dinh 1 = khong giam them) */
  musicVolume: number;
  /** C#19: am luong rieng hieu ung 0..1 (mac dinh 1 = khong giam them) */
  sfxVolume: number;
  /** Camera distance as the virtual screen height in pixels: 216 close, 270 normal, 324 far, 405 farthest */
  viewHeight: number;
}

// ------------------------------------------------------------------ big update: Lang Song + Dem Sinh Tu
// Tang du lieu luu tru vinh vien (giua cac lan choi). Giai doan 1 chi co type +
// mac dinh + chuan hoa; luat choi (xay, giao viec, mo khoa) o cac giai doan sau.

/** 10 loai cong trinh cua Lang Song (ke hoach muc 2.1) */
export type VillageStructureKind =
  | 'TUONG_GO'
  | 'TUONG_DA'
  | 'BAY_CHONG'
  | 'BAY_NO'
  | 'THAP_CANH'
  | 'NHA_DAN'
  | 'KHO'
  | 'VUON_LANG'
  | 'GIENG'
  | 'DEN_LONG';

export interface VillageStructure {
  id: number;
  kind: VillageStructureKind;
  /** Offset so với tâm làng (delta.village) — vị trí làng đổi theo seed mỗi run (GĐ2) */
  x: number;
  y: number;
  /** HP hien tai. Voi bay: so lan dung con lai */
  hp: number;
  maxHp: number;
  /** Cap cong trinh 1..3 (nang cap o giai doan sau) */
  level: number;
  /** Blueprint đã dựng — phân biệt RAO/TUONG (chung TUONG_GO), THAP/CHOI (chung THAP_CANH), AO_CA/TO_ONG (chung VUON_LANG) để khôi phục đúng HP/cơ chế */
  build?: PersistentBuildKind;
  /** Tường dựng dọc (rotated) hay ngang — chỉ dùng cho tường */
  rot?: boolean;
}

export type VillagerRole = 'CANH_GAC' | 'NONG_DAN' | 'THO' | 'BUON_BAN' | 'DAN_THUONG';

export interface VillageFolk {
  id: number;
  role: VillagerRole;
  /** Cap dan 1..3, tang khi lam viec */
  level: number;
  /** Kinh nghiem tich luy (cap 2 can 6, cap 3 can 18); tuy chon de save cu van hop le */
  xp?: number;
  /** Seed ngoai hinh vinh vien (npc-fix C1): dan giu dung nam/nu + mat/toc
   * qua cac run — chay lai makeLook(seed) moi run thay vi random lai. */
  lookSeed?: number;
  /** Id cong trinh dan dang dung chan (thap canh, vuon...), null neu chua giao viec */
  postId: number | null;
}

/** Id quest mo khoa NPC/POI (chuoi U0..U10, xem plan-npc-poi-mo-dan.md muc 1) */
export type UnlockQuestId = 'U0' | 'U1' | 'U2' | 'U3' | 'U4' | 'U5' | 'U6' | 'U7' | 'U8' | 'U9' | 'U10';
/** POI di dong dat duoc vao o grid san lang */
export type PoiPlotKind = 'HEALER' | 'LAMPWRIGHT' | 'STALL';
/** Vi tri dat cua 1 dan tren grid: luu TOA DO WORLD + cell luc dat (cell chi de
 *  hien thi/ghi nho, luc load snap lai theo x/y vi san moc theo seed moi run) */
export interface FolkPlacement {
  folkId: number;
  x: number;
  y: number;
  cell: number;
}
/** Vi tri dat cua 1 POI di dong tren grid */
export interface PoiPlot {
  poi: PoiPlotKind;
  x: number;
  y: number;
  cell: number;
}

// ------------------------------------------------------------------ nong trai day du (plan-nong-trai-day-du.md)
// Farm la he vinh vien rieng, KHONG them vao VillageStructureKind (P0.6:
// map ve VUON_LANG se an mat tran 3 cua ao bay/thung ong + day gia tri lang).

/** Id quest mo khoa farm (chuoi N0..N9, xem plan muc 5) */
export type FarmUnlockId = 'N0' | 'N1' | 'N2' | 'N3' | 'N4' | 'N5' | 'N6' | 'N7' | 'N8' | 'N9' | 'NBI';

/** Id quest xay cau go ra ben (chuoi C0..C4, idea-bridge): C0 nghe ke,
 *  C1 gom go, C2 nho tho sua, C3 dung khung cau, C4 lop mat cau. */
export type BridgeQuestId = 'C0' | 'C1' | 'C2' | 'C3' | 'C4';

/** Id quest tim nguoi mat tich (chuoi M0..M3, idea-missing): M0 tin bao,
 *  M1 lan theo dau vet, M2 giai cuu (giet quai vay), M3 dua ve lang.
 *  Chuoi LAP LAI duoc (khac C0-C4 mot lan): moi su kien chay lai M0-M3. */
export type MissingQuestId = 'M0' | 'M1' | 'M2' | 'M3';
/** Loai thuc the farm dat tren grid san lang (placeMode, tra tien luc xac nhan) */
export type FarmKind = 'RUONG' | 'AO_NUOI' | 'CHUONG_GA' | 'CHUONG_VIT' | 'CHUONG_TRAU' | 'BEP_NAU';
/** 4 loai cay farm (plan muc 1.2) */
export type FarmCropId = 'LUA' | 'RAU' | 'CU' | 'OT' | 'BI';
/** 4 loai ca farm (plan muc 3.2) */
export type FarmFishId = 'RO' | 'TRA' | 'TRE' | 'LOC';
/** 3 loai chuong farm */
export type FarmCoopKind = 'GA' | 'VIT' | 'TRAU';

/** Key kho bep (pantry, src/game.ts:1134) — farm them duy nhat THIT_GA
 *  (lam thit 1 ga -> 2 THIT_GA, nau Com ga). Runtime literal trong game.ts +
 *  ingredientHave()/takeIngredients() + INGREDIENT_LABELS (cooking.ts) se
 *  duoc noi o P5; day la type chuan de P2-P5 dung chung. */
export type PantryKey = 'CA' | 'GAO' | 'TRUNG' | 'RAU' | 'THIT_GA';
export type Pantry = Record<PantryKey, number>;

/** 1 o ruong farm: vi tri (x, y world + cell luc dat) + cay dang trong.
 *  Ngay tinh theo farmDay (tong so dem da choi, khong reset theo run) —
 *  plantedDay/wateredDay = -1 nghia la chua gieo / chua bao gio tuoi. */
export interface FarmPlot {
  x: number;
  y: number;
  cell: number;
  crop: FarmCropId | null;
  plantedDay: number;
  wateredDay: number;
}
/** 1 chuong farm: so con + ngay cho an gan nhat + (trau) so bua da an +
 *  trung chua thu + HP chuong. fedDay = -1 nghia la chua bao gio cho an. */
export interface FarmCoop {
  kind: FarmCoopKind;
  x: number;
  y: number;
  cell: number;
  count: number;
  fedDay: number;
  meals: number;
  eggs: number;
  hp: number;
}
/** 1 ao farm: loai ca + so con + ngay tha + ngay cho an gan nhat + ngay bi
 *  hoang gan nhat. fedDay/scaredDay = -1 nghia la chua bao gio. */
export interface FarmPond {
  x: number;
  y: number;
  cell: number;
  fish: FarmFishId | null;
  count: number;
  stockedDay: number;
  fedDay: number;
  scaredDay: number;
}
/** Bep nau farm (chi 1 bep): vi tri tren grid. */
export interface FarmKitchen {
  x: number;
  y: number;
  cell: number;
}

/** Trang trai (giu qua cac lan choi, nhu structures/folk). */
export interface FarmSaveData {
  /** Id quest farm da xong (N0..N9) — thieu = chua lam gi. */
  unlocks?: FarmUnlockId[];
  /** O ruong: vi tri + cay dang trong + ngay gieo + da tuoi hom nay. */
  plots?: FarmPlot[];
  /** Chuong: loai + vi tri + so con + ngay cho an gan nhat + (trau) so bua da an + trung chua thu. */
  coops?: FarmCoop[];
  /** Ao: vi tri + loai ca + so con + ngay tha + ngay cho an gan nhat + so ngay bi hoang. */
  ponds?: FarmPond[];
  /** Bep nau: vi tri (chi 1 bep). */
  kitchen?: FarmKitchen | null;
  /** Cong thuc da mo (ten mon trong DISHES) — thieu = chi mon mac dinh. */
  recipes?: string[];
  /** Mon farm da nau (ten mon trong DISHES) — P5: N9 dem so mon khac nhau da nau. */
  cooked?: string[];
  /** Ngay farmDay da nau mon de ban gan nhat + so mon da nau ngay do
   *  (tran 3 mon/ngay, plan muc 4.3). */
  dishSellDay?: number;
  dishSellCount?: number;
  /** Tong so dem da choi (tang o moi dawnRebuild, khong reset theo run) — ngay
   *  gieo/tha tinh theo so nay, khong theo nightNumber (neu khong cay "tre
   *  lai" khi run moi). */
  farmDay?: number;
  /** IDEA-MERCHANT — da mua hat giong bi do o thuong nhan lang thang (mo
   *  cay BI vinh vien, khong qua quest N). Luu rieng khoi unlocks vi
   *  normalizeFarmSave loc unlocks theo FARM_UNLOCK_IDS (N0..N9). */
  biUnlocked?: boolean;
}

/** Khoi luu lang: cong trinh + dan + cap lang + tai nguyen xay dung + kho do */
export interface VillageSaveData {
  /** Cap lang 1..3 */
  level: number;
  wood: number;
  stone: number;
  structures: VillageStructure[];
  folk: VillageFolk[];
  /** Do cat trong Kho lang (id vat pham -> so luong), giu lai qua cac lan choi */
  stored: { id: string; n: number }[];
  /** Bo dem id dung chung cho structures + folk */
  nextId: number;
  /** Id quest mo khoa da xong (U0..U10). Chi co tu ban co tinh nang mo dan;
   *  save cu khong co key nay duoc grant theo phuong an 1 luc normalize. */
  unlocks?: UnlockQuestId[];
  /** Vi tri dat cua dan tren grid san lang (toa do world + cell luc dat) */
  placements?: FolkPlacement[];
  /** Vi tri dat cua POI di dong tren grid san lang */
  poiPlots?: PoiPlot[];
  /** IDEA-BRIDGE — id quest cau da xong (C0..C4) + giai doan cau go ra ben
   *  (0 = gay, 1 = khung, 2 = xong). Save cu khong co key -> cau gay, chuoi
   *  chua lam gi (khong grant tu dong nhu U0/U1/U2/U9). */
  bridgeUnlocks?: BridgeQuestId[];
  bridgeStage?: 0 | 1 | 2;
  /** Trang trai (plan-nong-trai-day-du.md muc 7.2): giu qua cac lan choi nhu
   *  structures/folk. Save cu khong co key nay -> farm trong (khong grant
   *  tu dong); chi co tu ban co farm. */
  farm?: FarmSaveData;
}

/** 4 sung mo khoa vinh vien (ke hoach muc 3.1) + 2 sung Y tuong 3
 *  (2026-12-05): SUNG_COI (400 Hon) + VOI_RONG (300 Hon), tong 2.500 Hon.
 *  + 1 sung HIEM Y tuong 7 (2026-12-05): SUNG_LUOI (700 Hon, chi mua o
 *  ghe Chu Tu) — tong 7 khung Hon, 3.200 Hon. */
export type RogueGunId = 'SUNG_SAN' | 'SUNG_TRUONG' | 'LUC_DOI' | 'NO_LIEN_THANH' | 'SUNG_COI' | 'VOI_RONG' | 'SUNG_LUOI';
/** Huong C phase 1: id 14 khung sung roguelite (map 1:1 voi sung cu — xem
 *  FRAME_TO_WEAPON / ROGUE_GUN_TO_FRAME o weapon_frames.ts). Y tuong 3
 *  them 2 khung Hon: COI (Sung Coi Dong) + VOI (Voi Rong) — tong 14 khung.
 *  Y tuong 7 them 1 khung HIEM: LUOI (Sung Luoi) — tong 15 khung. */
export type WeaponFrameId =
  | 'LUC' | 'HOA_CAI' | 'TRUONG' | 'M79' | 'PHUN_DAU' | 'SET' | 'BAN_CA' | 'SUNG_MAY'
  | 'SAN' | 'TIA' | 'LUC_DOI' | 'NO' | 'COI' | 'VOI' | 'LUOI';
/** 3 nhanh nang cap trong run cua moi khung (A/B/C); pick Lv.5 = Thuc tinh. */
export type WeaponFrameBranch = 'A' | 'B' | 'C';
/** 6 bua bi dong, deo toi da 3 cai */
export type RogueCharmId = 'BUA_SAT' | 'BUA_GIO' | 'BUA_DA' | 'BUA_LANG' | 'BUA_MAY' | 'BUA_SANG';
/** 8 nang cap cho Muc, cong don (5 cu + 3 moi y tuong 6: Can Giu, Dao Boi, Truy Dau) */
export type RogueDogId = 'MUC_CAN_MANH' | 'MUC_CHAY_NHANH' | 'MUC_DANH_HOI' | 'MUC_CANH_GIOI' | 'MUC_GIU_NHA' | 'MUC_CAN_GIU' | 'MUC_DAO_BOI' | 'MUC_TRUY_DAU';
/** Y tuong 9 — 2 nang cap meo Mun, cong don (Tim Do + An Ui, tong 150 Hon).
 * Meo khac cho: khong can, khong giu quai — len lut, tim do, an ui. */
export type RogueCatId = 'MEO_TIM_DO' | 'MEO_AN_UI';

/** Khoi luu roguelite Dem Sinh Tu: Hon + mo khoa + cap hiem + ky luc */
export interface RogueMetaData {
  hon: number;
  /** Cap hiem: +1 moi lan hoan thanh 1 chuong, quai manh hon, Hon roi nhieu hon */
  danger: number;
  guns: RogueGunId[];
  charms: RogueCharmId[];
  equippedCharms: RogueCharmId[];
  dog: RogueDogId[];
  /** Y tuong 9 — nang cap meo Mun da mo (luu vinh vien nhu dog) */
  cat: RogueCatId[];
  /** Dem cao nhat da tru trong 1 lan choi */
  bestNight: number;
  /** Phuoc da hien Hon de chon truoc cho dem sau (id trong NIGHT_BLESSING_IDS, null = chua hien) */
  offeredBlessing: string | null;
  /** Tuoc hieu mo duoc o cac moc vo tan (dem 15/25/50) */
  titles: string[];
  /** So lan da ren suc manh vo tan (moi lan +5% sat thuong vinh vien) */
  dmgBonus: number;
  /** Da hien man chuc mung moc dem 30 chua (M5 — chi 1 lan moi save) */
  milestone30Shown: boolean;
  /** Huong C phase 1 (save v4): khung sung Hon da mo bang Hon — map 1:1 tu
   *  guns cu (SUNG_SAN->SAN, SUNG_TRUONG->TIA, LUC_DOI->LUC_DOI,
   *  NO_LIEN_THANH->NO). guns cu GIU NGUYEN de save v3 van load duoc. */
  unlockedFrames: WeaponFrameId[];
  /** Huong C phase 1 (save v4): id mod vinh vien mo dau bang Hon (phase sau
   *  dinh nghia danh sach mod; hien chi giu truong rong de migration on dinh). */
  permanentMods: string[];
}

export interface MetaSaveData {
  /** Audit 9.3: phien ban cau truc save — save cu khong co truong nay duoc
   *  coi la v1 va migrate len v4 khi load (khong mat du lieu). */
  saveVersion: number;
  highScore: number;
  bioShards: number;
  totalKillsAllTime: number;
  totalBossKills: number;
  totalBarrelKills: number;
  unlockedAchievements: string[];
  /** Journal page ids discovered on any run (Bến Đầu Nguồn) */
  journal: string[];
  /** Sinh tồn vô tận (Bến Đầu Nguồn): most nights survived */
  endlessBest: number;
  /** The five longest endless runs */
  endlessRuns: { nights: number; kills: number; level: number; date: string }[];
  /** Tips already shown to this player */
  seenTips: string[];
  upgrades: Record<MetaUpgradeKey, number>;
  settings: GameSettings;
  /** Lang Song: cong trinh + dan + cap lang (giua cac lan choi) */
  village: VillageSaveData;
  /** Dem Sinh Tu: Hon + mo khoa vinh vien + cap hiem + ky luc */
  meta: RogueMetaData;
  /** Tien $ giu lai qua lan choi (ke hoach 2.3): 50% tien cuoi run truoc, lam tron xuong */
  cashKept: number;
  /** H6: ky luc EXP nguoi choi — cap cao nhat tung dat + tong cap da len moi run.
   *  CHI de hien thi (khong cho suc manh); EXP/cap trong run van reset (xem muc 6.2). */
  playerBestLevel: number;
  playerTotalLevels: number;
  /** Roster 3 (36): số lần đã giết Vua Nước Đen — mỗi lần xuất hiện sau
   *  mạnh hơn (+50% máu, +15% sát thương). Lưu vĩnh viễn qua các run. */
  blackwaterKingKills: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  rewardShards: number;
}

