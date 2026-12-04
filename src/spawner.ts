import { Zombie } from './zombie';
import { ZombieType, DifficultyMode, EliteAffix, BossVariant } from './types';
import { MathUtils } from './math';
import { GameAssets } from './assets';
import { drawPixelText, snapWorldPx } from './palette';
import { dangerHpMult, nightCountMult, nightHpMult } from './rogue_night';

export enum DropType {
  MEDKIT = 'MEDKIT',
  ARMOR = 'ARMOR',
  AMMO = 'AMMO',
  CASH = 'CASH',
  WEAPON_SHOTGUN = 'WEAPON_SHOTGUN',
  WEAPON_RIFLE = 'WEAPON_RIFLE',
  WEAPON_GRENADE = 'WEAPON_GRENADE',
}

export interface ItemDrop {
  id: number;
  type: DropType;
  x: number;
  y: number;
  radius: number;
  lifeTime: number;
  bobTimer: number;
}

const AFFIX_LIST: EliteAffix[] = ['SHOCK', 'BLAZING', 'ARMORED', 'VAMPIRIC'];

/** V3: Vo Tan roster dot 1 — dem mo cua tung loai moi (plan-vo-tan-big-update §3.3).
 * Doi 2 nhom B them 5 loai (plan-vo-tan-roster-36 §4): BLOATER dem 11,
 * SHIELDER + DRUMMER dem 12, SHELLBACK (Kẻ Giáp) dem 13, MIMIC dem 14.
 * Dot 3 them 4 loai (plan §2.5): REGROWER dem 14, MISTLING dem 15,
 * MUDDY + TRAPPER dem 16. 6 trum mini (31-36) KHONG di qua pool nay —
 * chung spawn theo luat boss dem moc (miniBossForNight, xem duoi). */
const VO_TAN_UNLOCK: { type: ZombieType; night: number }[] = [
  { type: ZombieType.SWIMMER, night: 4 },
  { type: ZombieType.GRABBER, night: 5 },
  { type: ZombieType.DIVER, night: 5 },
  { type: ZombieType.CLIMBER, night: 6 },
  { type: ZombieType.BURROWER, night: 6 },
  { type: ZombieType.WISP, night: 7 },
  { type: ZombieType.CHARGER, night: 7 },
  { type: ZombieType.THROWER, night: 8 },
  { type: ZombieType.LEECHER, night: 8 },
  { type: ZombieType.SLAMMER, night: 9 },
  { type: ZombieType.BLINDER, night: 9 },
  { type: ZombieType.SCREAMER, night: 10 },
  { type: ZombieType.MENDER, night: 10 },
  { type: ZombieType.BLOATER, night: 11 },
  { type: ZombieType.SHIELDER, night: 12 },
  { type: ZombieType.DRUMMER, night: 12 },
  { type: ZombieType.SHELLBACK, night: 13 },
  { type: ZombieType.MIMIC, night: 14 },
  { type: ZombieType.REGROWER, night: 14 },
  { type: ZombieType.MISTLING, night: 15 },
  { type: ZombieType.MUDDY, night: 16 },
  { type: ZombieType.TRAPPER, night: 16 },
];

/**
 * Roster 3 (31-35): trum mini xuat hien dung dem moc cua plan-vo-tan-roster-36
 * §2.6 — dem 5 Trum Bun, 10 Ba Dong Song, 15 Ca Sau Chim, 20 Ke Khong Lo,
 * 25 Ma Nu Song. Vua Nuoc Den (36) KHONG o day: no xuat hien moi 10 dem
 * nhu boss THU 2 (extraBossType), khong thay boss dem do.
 * Luat spawn (Game chon, xem updateDeltaCycle): trum mini THAY BOSS dem do
 * (ke ca dem %3 TYRANT va dem %10 OVERLORD) — giu 1 boss/dem, khong vo
 * pacing slot boss, folk conversion (chi ap cho type BOSS) va getActiveBoss.
 * Dem 5/25 binh thuong khong co boss thi trum mini TRO THANH boss dem do
 * (Game bat nightBossPending). Chi vo tan (endless); truyen giu roster cu.
 */
export function miniBossForNight(night: number): ZombieType | null {
  switch (night) {
    case 5: return ZombieType.MUD_TYRANT;
    case 10: return ZombieType.RIVER_WITCH;
    case 15: return ZombieType.DROWNED_CROC;
    case 20: return ZombieType.GIANT;
    case 25: return ZombieType.WAILING_MAIDEN;
    default: return null;
  }
}

/**
 * IDEA-BOSS NIGHT (y tuong 5): Dem Boss — dem %5 nhung TRU %10 (dem 5,
 * 15, 25, 35, 45...). Dem %10 da co Me Nuoc Den + Vua Nuoc Den (boss
 * thu 2) nen khong chong len nhau. Chi vo tan (Game kiem this.endless).
 */
export function isBossNight(night: number): boolean {
  return night >= 5 && night % 5 === 0 && night % 10 !== 0;
}

/**
 * IDEA-BOSS NIGHT: hang doi 3 trum cua Dem Boss. Trum dau la trum mini
 * moc cua dem do (miniBossForNight: dem 5 Trum Bun, 15 Ca Sau Chim, 25
 * Ma Nu Song); 2 trum sau chon ngau nhien khac nhau trong pool 31-35
 * con lai. Dem 35+ khong co trum moc thi ca 3 deu ngau nhien. Vua Nuoc
 * Den (36) KHONG o day — no chi xuat hien dem %10 nhu boss thu 2.
 */
export function bossNightQueue(night: number): ZombieType[] {
  const pool = [ZombieType.MUD_TYRANT, ZombieType.RIVER_WITCH, ZombieType.DROWNED_CROC, ZombieType.GIANT, ZombieType.WAILING_MAIDEN];
  const first = miniBossForNight(night);
  const rest = pool.filter((t) => t !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first ? [first, rest[0], rest[1]] : [rest[0], rest[1], rest[2]];
}

/** IDEA-BOSS NIGHT: ti le quai con lai thi tung trum trong hang doi moi
 *  xuat hien (65% / 45% / 25%) — 3 trum ra rai rac trong dem, khong do
 *  bo cung luc ngay dau dem. */
export const BOSS_NIGHT_QUEUE_FRACS = [0.65, 0.45, 0.25];

/**
 * V3: chon 1 loai moi cho dem nay (neu co). Ti le moi loai: 2% o dem mo,
 * +2%/dem sau do, toi da 8%/loai; tong loai moi toi da 30% pool dem.
 */
function pickVoTanType(wave: number): ZombieType | null {
  const rates: { type: ZombieType; rate: number }[] = [];
  let total = 0;
  for (const e of VO_TAN_UNLOCK) {
    if (wave < e.night) continue;
    const rate = Math.min(0.08, 0.02 + 0.02 * (wave - e.night));
    rates.push({ type: e.type, rate });
    total += rate;
  }
  if (total <= 0) return null;
  const newShare = Math.min(total, 0.3);
  if (Math.random() >= newShare) return null;
  let roll = Math.random() * total;
  for (const r of rates) {
    roll -= r.rate;
    if (roll <= 0) return r.type;
  }
  return rates[rates.length - 1].type;
}

export class WaveSpawner {
  currentWave: number = 0;
  totalZombiesInWave: number = 0;
  zombiesRemainingToSpawn: number = 0;
  spawnTimer: number = 0;
  spawnInterval: number = 0.8;

  isIntermission: boolean = false;
  intermissionDuration: number = 12.0;
  intermissionTimer: number = 0;
  justFinishedWave: boolean = false;

  private bossPendingForWave: boolean = false;
  /** Roster 3: boss thu 2 cua dem (Vua Nuoc Den, dem %10 vo tan) — spawn
   *  muon hon boss dem do (khi quai con lai <= 35% thay vi 65%). */
  private extraBossPendingForWave: boolean = false;

  /** Roster 3: trum mini dem moc (miniBossForNight) — Game set truoc
   *  startNextWave; null = boss dem thuong (TYRANT/OVERLORD). */
  miniBossType: ZombieType | null = null;
  /** IDEA-BOSS NIGHT: hang doi trum cua Dem Boss (bossNightQueue) —
   *  Game set truoc startNextWave; rong = dem thuong (chi 1 boss dem).
   *  generateZombie lay tung trum trong hang doi thay vi miniBossType,
   *  mo lai slot voi ti le ke (BOSS_NIGHT_QUEUE_FRACS). */
  bossQueue: ZombieType[] = [];
  /** Roster 3: boss them dem %10 vo tan (BLACKWATER_KING) — Game set truoc
   *  startNextWave; null = khong co boss thu 2. */
  extraBossType: ZombieType | null = null;
  /** Roster 3: so lan da giet Vua Nuoc Den (meta.blackwaterKingKills) —
   *  Game set truoc startNextWave; Vua manh dan theo so lan nay. */
  kingKills: number = 0;

  nextZombieId: number = 1;
  nextDropId: number = 1;
  itemDrops: ItemDrop[] = [];

  arenaWidth: number;
  arenaHeight: number;
  difficulty: DifficultyMode = 'STANDARD';

  /** Day/night maps: waves are started at dusk by the game, intermission never counts down. */
  nightMode: boolean = false;
  /** GĐ5: cấp hiểm (Game set từ meta.danger) — quái +5% máu mỗi cấp. */
  dangerLevel: number = 0;
  /** GĐ5 B4: phước Lòng sắt — quái cứng hơn (Game set khi chọn phước, mặc định 1). */
  blessingHpMult: number = 1;
  /** Night mode: spawn the boss this night (the chapter's final night), with this variant */
  nightBossPending: boolean = false;
  /** V2-2: boss dem nay chua spawn (de game.ts cho boss xuat hien tu Ho Den). */
  get bossStillPending(): boolean { return this.bossPendingForWave; }
  /** He so mau boss dem (audit 1.4): dem 1-2 boss nho x0,6 (~600 mau dem 1, ~700 dem 2). */
  nightBossHpMult: number = 1;
  /** Ti le quai con lai thi boss moi xuat hien (audit 1.4): dem 1 boss nho ra muon (0,25). */
  nightBossSpawnFrac: number = 0.65;
  nightBossVariant: BossVariant = 'TYRANT';
  /** Optional custom spawn point picker (e.g. emerge from deep water); null falls back to arena edges. */
  spawnPicker: ((playerPos: { x: number; y: number }) => { x: number; y: number } | null) | null = null;

  constructor(arenaWidth: number, arenaHeight: number, difficulty: DifficultyMode = 'STANDARD') {
    this.arenaWidth = arenaWidth;
    this.arenaHeight = arenaHeight;
    this.difficulty = difficulty;
  }

  update(
    dt: number,
    activeZombiesCount: number,
    playerPos: { x: number; y: number },
    onSpawnZombie: (zombie: Zombie) => void
  ) {
    for (let i = this.itemDrops.length - 1; i >= 0; i--) {
      const drop = this.itemDrops[i];
      drop.lifeTime -= dt;
      drop.bobTimer += dt * 4.5;
      if (drop.lifeTime <= 0) {
        this.itemDrops.splice(i, 1);
      }
    }

    if (this.isIntermission) {
      if (this.nightMode) return;
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        this.startNextWave();
      }
      return;
    }

    if (this.zombiesRemainingToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        // River nights come in packs that crawl out of the water together, so they can't be picked off one by one
        const pack = Math.min(this.zombiesRemainingToSpawn, (this.currentWave === 1 ? 5 : 6 + this.currentWave) + Math.floor(Math.random() * 3));
        this.spawnTimer = this.spawnInterval * pack;
        const lead = this.generateZombie(playerPos);
        onSpawnZombie(lead);
        this.zombiesRemainingToSpawn--;
        // Half the pack flanks from a second spot so standing still and facing one way isn't enough
        let flank = pack >= 6 ? this.generateZombie(playerPos) : null;
        // Never let a pack surface right on top of the player
        const near = (z: Zombie | null) => !!z && z.type !== ZombieType.BOSS && Math.hypot(z.x - playerPos.x, z.y - playerPos.y) < 260;
        for (let k = 0; near(flank) && k < 4; k++) flank = this.generateZombie(playerPos);
        if (near(flank)) flank = null;
        if (flank) {
          onSpawnZombie(flank);
          this.zombiesRemainingToSpawn--;
        }
        for (let i = flank ? 2 : 1; i < pack; i++) {
          const z = this.generateZombie(playerPos);
          const base = flank && i % 2 ? flank : lead;
          const a = (i / pack) * Math.PI * 2;
          z.x = base.x + Math.cos(a) * (24 + i * 5);
          z.y = base.y + Math.sin(a) * (16 + i * 3);
          onSpawnZombie(z);
          this.zombiesRemainingToSpawn--;
        }
      }
    }

    if (this.currentWave > 0 && this.zombiesRemainingToSpawn === 0 && activeZombiesCount === 0) {
      this.finishWave();
    }
  }

  startNextWave() {
    this.currentWave++;
    this.isIntermission = false;
    this.justFinishedWave = false;
    this.bossPendingForWave = this.nightBossPending;
    // Roster 3: boss thu 2 (Vua Nuoc Den) cung cho theo slot rieng.
    this.extraBossPendingForWave = this.extraBossType !== null;

    const diffMult = this.difficulty === 'NIGHTMARE' ? 1.6 : this.difficulty === 'HARDCORE' ? 1.35 : 1.0;

    if (this.currentWave === 1) {
      this.totalZombiesInWave = Math.round(18 * diffMult);
      this.spawnInterval = 0.85;
    } else if (this.currentWave === 2) {
      this.totalZombiesInWave = Math.round(30 * diffMult);
      this.spawnInterval = 0.65;
    } else if (this.currentWave === 3) {
      this.totalZombiesInWave = Math.round(42 * diffMult);
      this.spawnInterval = 0.54;
    } else {
      // V1 (sim_vo_tan): sau wave 10, so quai co so chi +5/wave thay vi +20.
      const countBase = this.currentWave > 10
        ? 46 + 7 * 20 + (this.currentWave - 10) * 5
        : 46 + (this.currentWave - 3) * 20;
      this.totalZombiesInWave = Math.round(countBase * diffMult);
      this.spawnInterval = Math.max(0.15, 0.52 - (this.currentWave - 3) * 0.05);
    }

    if (this.nightMode) {
      // River nights: a bigger first horde (playtest: night 1 was too safe at the village fire)
      // Bot playtests (aim error, reaction delay): nights 1-2 cost nothing while night 3 killed, so the early
      // nights get bigger, tighter hordes and night 3 eases off a little for an even climb
      // Audit 1.4: lam muot bac nhay dem 2 (1,5 -> 1,25); dem 1 giu 2,3.
      // H7 3.2: dem 3 1,05 -> 0,85 (chi dem 3; vo tan wave 4+ giu 1,05) — pool dem 3 66 -> 54 con.
      const mult = this.currentWave === 1 ? 2.3 : this.currentWave === 2 ? 1.25 : this.currentWave === 3 ? 0.85 : 1.05;
      this.totalZombiesInWave = Math.round(this.totalZombiesInWave * mult);
      // GĐ5: khó dần theo đêm — mỗi đêm đông hơn 25% (tuyến tính, đêm 1 hệ số 1).
      this.totalZombiesInWave = Math.round(this.totalZombiesInWave * nightCountMult(this.currentWave));
      this.spawnInterval = Math.max(0.22, (this.currentWave === 1 ? 45 : this.currentWave === 2 ? 55 : 70) / this.totalZombiesInWave);
    }
    this.zombiesRemainingToSpawn = this.totalZombiesInWave;
    this.spawnTimer = 0.25;
  }

  finishWave() {
    this.isIntermission = true;
    this.intermissionTimer = this.intermissionDuration;
    this.justFinishedWave = true;

  }

  skipIntermission() {
    if (this.isIntermission) {
      this.intermissionTimer = 0;
    }
  }

  spawnMinionNear(x: number, y: number): Zombie {
    const angle = Math.random() * Math.PI * 2;
    const sx = MathUtils.clamp(x + Math.cos(angle) * 42, 80, this.arenaWidth - 80);
    const sy = MathUtils.clamp(y + Math.sin(angle) * 42, 80, this.arenaHeight - 80);
    return new Zombie(this.nextZombieId++, sx, sy, ZombieType.RUNNER, 0.85);
  }

  /** Mech 17-26: Kẻ Phình vỡ ra Kẻ Lết con — như spawnMinionNear nhưng
   * sinh WALKER (Kẻ Lết) thay vì RUNNER. */
  spawnWalkerNear(x: number, y: number): Zombie {
    const angle = Math.random() * Math.PI * 2;
    const sx = MathUtils.clamp(x + Math.cos(angle) * 42, 80, this.arenaWidth - 80);
    const sy = MathUtils.clamp(y + Math.sin(angle) * 42, 80, this.arenaHeight - 80);
    return new Zombie(this.nextZombieId++, sx, sy, ZombieType.WALKER, 0.85);
  }

  /** Roster 3: sinh 1 con bat ky loai nao sat 1 diem (bay nho do trum mini
   *  goi: Ba Dong Song, Ma Nu Song, Vua Nuoc Den). Khong affix, khong di
   *  qua pool dem mo — chi goi khi trum mini da spawn. */
  spawnZombieNear(x: number, y: number, type: ZombieType, hpScale: number = 0.9): Zombie {
    const angle = Math.random() * Math.PI * 2;
    const sx = MathUtils.clamp(x + Math.cos(angle) * 52, 80, this.arenaWidth - 80);
    const sy = MathUtils.clamp(y + Math.sin(angle) * 52, 80, this.arenaHeight - 80);
    return new Zombie(this.nextZombieId++, sx, sy, type, hpScale);
  }

  private pickSpawnPosition(playerPos: { x: number; y: number }): { x: number; y: number } {
    const custom = this.spawnPicker?.(playerPos);
    if (custom) return custom;
    let spawnX = 0;
    let spawnY = 0;
    let attempts = 0;

    while (attempts < 15) {
      const edge = Math.floor(Math.random() * 4);
      const margin = 70;
      if (edge === 0) {
        spawnX = MathUtils.randomRange(margin, this.arenaWidth - margin);
        spawnY = margin;
      } else if (edge === 1) {
        spawnX = MathUtils.randomRange(margin, this.arenaWidth - margin);
        spawnY = this.arenaHeight - margin;
      } else if (edge === 2) {
        spawnX = margin;
        spawnY = MathUtils.randomRange(margin, this.arenaHeight - margin);
      } else {
        spawnX = this.arenaWidth - margin;
        spawnY = MathUtils.randomRange(margin, this.arenaHeight - margin);
      }

      if (MathUtils.distance(spawnX, spawnY, playerPos.x, playerPos.y) > 450) {
        break;
      }
      attempts++;
    }
    return { x: spawnX, y: spawnY };
  }

  private generateZombie(playerPos: { x: number; y: number }): Zombie {
    const pos = this.pickSpawnPosition(playerPos);
    const diffHp = this.difficulty === 'NIGHTMARE' ? 1.4 : this.difficulty === 'HARDCORE' ? 1.22 : 1.0;
    // GĐ5: khó dần theo đêm (máu +15%/đêm, chỉ đêm sông/vô tận) × cấp hiểm (+5%/cấp) × phước Lòng sắt.
    // V1 (sim_vo_tan): thua so mau phu (1+0,1*(w-3)) dong bang o wave 10 (1,7).
    const hpWaveFactor = 1 + Math.min(Math.max(0, this.currentWave - 3), 7) * 0.1;
    const hpScale =
      diffHp * hpWaveFactor * nightHpMult(this.currentWave) * dangerHpMult(this.dangerLevel, this.currentWave) * this.blessingHpMult;

    if (this.bossPendingForWave && this.zombiesRemainingToSpawn <= Math.floor(this.totalZombiesInWave * this.nightBossSpawnFrac)) {
      this.bossPendingForWave = false;
      const bossIndex = Math.floor(this.currentWave / 3);
      const variant: BossVariant = this.nightBossVariant;
      // Roster 3: trum mini dem moc THAY BOSS dem do (cung slot, cung he
      // so). Vua Nuoc Den manh dan theo so lan da giet (+50% mau, +15%
      // sat thuong/lan — sat thuong qua z.kingPower, Game nhan luc can).
      // IDEA-BOSS NIGHT: hang doi 3 trum — lay trum ke tiep trong hang
      // doi; con trum thi mo lai slot voi ti le ke (0,45 roi 0,25) de 3
      // trum khong do bo cung luc. Het hang doi thi ve luat cu (trum
      // mini moc ?? BOSS), chi 1 con.
      let bossType: ZombieType;
      if (this.bossQueue.length > 0) {
        bossType = this.bossQueue.shift()!;
        if (this.bossQueue.length > 0) {
          this.bossPendingForWave = true;
          this.nightBossSpawnFrac = BOSS_NIGHT_QUEUE_FRACS[BOSS_NIGHT_QUEUE_FRACS.length - this.bossQueue.length];
        }
      } else {
        bossType = this.miniBossType ?? ZombieType.BOSS;
      }
      const kingMult = bossType === ZombieType.BLACKWATER_KING ? 1 + this.kingKills * 0.5 : 1;
      const bossScale = hpScale * (1 + (bossIndex - 1) * 0.45) * this.nightBossHpMult * kingMult;
      const boss = new Zombie(this.nextZombieId++, pos.x, pos.y, bossType, bossScale, 'NONE', variant);
      if (bossType === ZombieType.BLACKWATER_KING) boss.kingPower = 1 + this.kingKills * 0.15;
      return boss;
    }

    // Roster 3: boss thu 2 (Vua Nuoc Den, dem %10) — spawn muon hon, khi
    // quai con lai <= 35%, de 2 boss khong do bo cung luc.
    if (this.extraBossPendingForWave && this.extraBossType && this.zombiesRemainingToSpawn <= Math.floor(this.totalZombiesInWave * 0.35)) {
      this.extraBossPendingForWave = false;
      const bossIndex = Math.floor(this.currentWave / 3);
      const kingMult = this.extraBossType === ZombieType.BLACKWATER_KING ? 1 + this.kingKills * 0.5 : 1;
      const bossScale = hpScale * (1 + (bossIndex - 1) * 0.45) * this.nightBossHpMult * kingMult;
      const boss = new Zombie(this.nextZombieId++, pos.x, pos.y, this.extraBossType, bossScale, 'NONE', 'TYRANT');
      if (this.extraBossType === ZombieType.BLACKWATER_KING) boss.kingPower = 1 + this.kingKills * 0.15;
      return boss;
    }

    let type = ZombieType.WALKER;
    const roll = Math.random();

    if (this.currentWave === 1) {
      // Night 1 on the river already has a few fast waders so the first night bites a little
      type = roll < 0.32 ? ZombieType.RUNNER : ZombieType.WALKER;
    } else if (this.currentWave === 2) {
      if (roll < 0.06) type = ZombieType.TANK;
      else if (roll < 0.14) type = ZombieType.STALKER;
      else if (roll < 0.42) type = ZombieType.RUNNER;
      else type = ZombieType.WALKER;
    } else if (this.currentWave === 3) {
      // H7 3.2: Tank 12% -> 8% (phan giam ve Walker 44% -> 48%) de ha pool dem 3.
      if (roll < 0.08) type = ZombieType.TANK;
      else if (roll < 0.20) type = ZombieType.SPITTER;
      else if (roll < 0.32) type = ZombieType.STALKER;
      else if (roll < 0.52) type = ZombieType.RUNNER;
      else type = ZombieType.WALKER;
    } else {
      const voTan = pickVoTanType(this.currentWave);
      if (voTan) {
        type = voTan;
      } else if (roll < 0.08) type = ZombieType.SUMMONER;
      else if (roll < 0.20) type = ZombieType.TANK;
      else if (roll < 0.33) type = ZombieType.EXPLODER;
      else if (roll < 0.46) type = ZombieType.SPITTER;
      else if (roll < 0.58) type = ZombieType.STALKER;
      else if (roll < 0.78) type = ZombieType.RUNNER;
      else type = ZombieType.WALKER;
    }

    // Elite affix chance starting Wave 2+
    let affix: EliteAffix = 'NONE';
    const eliteChance = this.currentWave >= 2 ? Math.min(0.18, 0.05 + (this.currentWave - 2) * 0.025) : 0;
    if (Math.random() < eliteChance && (type === ZombieType.TANK || type === ZombieType.WALKER || type === ZombieType.RUNNER || type === ZombieType.SWIMMER || type === ZombieType.GRABBER || type === ZombieType.DIVER || type === ZombieType.CLIMBER || type === ZombieType.BURROWER || type === ZombieType.CHARGER || type === ZombieType.LEECHER || type === ZombieType.SLAMMER || type === ZombieType.BLINDER || type === ZombieType.SCREAMER || type === ZombieType.MENDER || type === ZombieType.SHIELDER || type === ZombieType.DRUMMER || type === ZombieType.BLOATER || type === ZombieType.SHELLBACK || type === ZombieType.REGROWER || type === ZombieType.MUDDY || type === ZombieType.TRAPPER)) {
      affix = AFFIX_LIST[Math.floor(Math.random() * AFFIX_LIST.length)];
    }

    return new Zombie(this.nextZombieId++, pos.x, pos.y, type, hpScale, affix);
  }

  rollDrop(
    x: number,
    y: number,
    unlockedWeapons: { shotgun: boolean; rifle: boolean; grenade: boolean },
    guaranteed: boolean = false,
    dropMult: number = 1,
    // Audit 2.11: cong thang vao ti le co so (vd An May +0.15: 23% -> 38%)
    dropBonus: number = 0
  ) {
    const roll = Math.random();
    if (!guaranteed && roll > 0.23 * dropMult + dropBonus) return;

    let type: DropType = DropType.CASH;
    const subRoll = Math.random();

    if (!unlockedWeapons.shotgun && this.currentWave >= 2 && subRoll < 0.22) {
      type = DropType.WEAPON_SHOTGUN;
    } else if (!unlockedWeapons.rifle && this.currentWave >= 3 && subRoll < 0.18) {
      type = DropType.WEAPON_RIFLE;
    } else if (!unlockedWeapons.grenade && this.currentWave >= 4 && subRoll < 0.14) {
      type = DropType.WEAPON_GRENADE;
    } else if (subRoll < 0.35) {
      type = DropType.MEDKIT;
    } else if (subRoll < 0.52) {
      type = DropType.ARMOR;
    } else if (subRoll < 0.78) {
      type = DropType.AMMO;
    } else {
      type = DropType.CASH;
    }

    this.itemDrops.push({
      id: this.nextDropId++,
      type,
      x,
      y,
      radius: 15,
      lifeTime: 32.0,
      bobTimer: 0,
    });
  }

  renderDrops(ctx: CanvasRenderingContext2D, assets?: GameAssets) {
    for (const drop of this.itemDrops) {
      const bob = snapWorldPx(Math.sin(drop.bobTimer) * 4);
      const color = this.getDropColor(drop.type);
      const dx = snapWorldPx(drop.x);
      const dy = snapWorldPx(drop.y + bob);

      ctx.save();
      ctx.translate(dx, dy);

      // Grounded 1:1 pixel border frame instead of smooth circle
      const half = 12;
      ctx.fillStyle = '#060812';
      ctx.fillRect(-half, -half, half * 2, half * 2);
      ctx.fillStyle = color;
      ctx.fillRect(-half, -half, half * 2, 2);
      ctx.fillRect(-half, half - 2, half * 2, 2);
      ctx.fillRect(-half, -half, 2, half * 2);
      ctx.fillRect(half - 2, -half, 2, half * 2);

      const dropImg =
        drop.type === DropType.MEDKIT
          ? assets?.pickups.medkit
          : drop.type === DropType.ARMOR
            ? assets?.pickups.armor
            : drop.type === DropType.AMMO
              ? assets?.pickups.ammo
              : undefined;

      if (GameAssets.isReady(dropImg)) {
        ctx.drawImage(dropImg, -10, -10, 20, 20);
      } else {
        this.renderDropIcon(ctx, drop.type, color);
      }
      ctx.restore();
    }
  }

  private getDropColor(type: DropType): string {
    switch (type) {
      case DropType.MEDKIT: return '#22c55e';
      case DropType.ARMOR: return '#38bdf8';
      case DropType.AMMO: return '#f59e0b';
      case DropType.CASH: return '#eab308';
      case DropType.WEAPON_SHOTGUN: return '#fb923c';
      case DropType.WEAPON_RIFLE: return '#38bdf8';
      case DropType.WEAPON_GRENADE: return '#f87171';
    }
  }

  private renderDropIcon(ctx: CanvasRenderingContext2D, type: DropType, color: string) {
    if (type === DropType.MEDKIT) {
      ctx.fillStyle = color;
      ctx.fillRect(-2.5, -7, 5, 14);
      ctx.fillRect(-7, -2.5, 14, 5);
    } else if (type === DropType.ARMOR) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, -3);
      ctx.lineTo(4, 6);
      ctx.lineTo(0, 8);
      ctx.lineTo(-4, 6);
      ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.fill();
    } else if (type === DropType.AMMO) {
      ctx.fillStyle = color;
      ctx.fillRect(-5, -5, 2.5, 10);
      ctx.fillRect(-1, -5, 2.5, 10);
      ctx.fillRect(3, -5, 2.5, 10);
    } else if (type === DropType.CASH) {
      drawPixelText(ctx, '$', 0, -4, color, 2, 'center', true);
    } else {
      drawPixelText(ctx, '*', 0, -4, color, 2, 'center', true);
    }
  }
}
