import { Zombie } from './zombie';
import { ZombieType, DifficultyMode, EliteAffix, BossVariant, ExtractionBeacon, WaveMutatorId } from './types';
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
  private eventTimer: number = 16.0;
  private nextEventIsUplink: boolean = false;

  nextZombieId: number = 1;
  nextDropId: number = 1;
  itemDrops: ItemDrop[] = [];

  arenaWidth: number;
  arenaHeight: number;
  difficulty: DifficultyMode = 'STANDARD';

  extractionBeacon: ExtractionBeacon | null = null;
  extractionWindowOpen: boolean = false;
  overstayTier: number = 0;
  activeMutator: WaveMutatorId = 'NONE';
  /** Day/night maps: waves are started at dusk by the game, intermission never counts down, no extraction. */
  nightMode: boolean = false;
  /** GĐ5: cấp hiểm (Game set từ meta.danger) — quái +5% máu mỗi cấp. */
  dangerLevel: number = 0;
  /** GĐ5 B4: phước Lòng sắt — quái cứng hơn (Game set khi chọn phước, mặc định 1). */
  blessingHpMult: number = 1;
  /** Night mode: spawn the boss this night (the chapter's final night), with this variant */
  nightBossPending: boolean = false;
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
    onSpawnZombie: (zombie: Zombie) => void,
    onTriggerAirdrop?: () => void,
    onTriggerUplink?: () => void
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
      if (this.extractionWindowOpen) {
        // During extraction window, player chooses [E] at Beacon or [Enter] to Overstay
        return;
      }
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        this.startNextWave();
      }
      return;
    }

    // Mid-wave alternating tactical events (Airdrop <-> Blackbox Uplink Capture)
    this.eventTimer -= dt;
    // Airdrops and uplinks belong to the arena maps, not the river chapters
    if (this.eventTimer <= 0 && this.currentWave >= 2 && !this.nightMode) {
      this.eventTimer = 22.0;
      if (this.nextEventIsUplink) {
        if (onTriggerUplink) onTriggerUplink();
      } else {
        if (onTriggerAirdrop) onTriggerAirdrop();
      }
      this.nextEventIsUplink = !this.nextEventIsUplink;
    }

    if (this.zombiesRemainingToSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        // River nights come in packs that crawl out of the water together, so they can't be picked off one by one
        const pack = this.nightMode ? Math.min(this.zombiesRemainingToSpawn, (this.currentWave === 1 ? 5 : 6 + this.currentWave) + Math.floor(Math.random() * 3)) : 1;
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
    this.extractionWindowOpen = false;
    this.extractionBeacon = null;
    this.bossPendingForWave = this.nightMode ? this.nightBossPending : this.currentWave % 3 === 0;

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
      this.totalZombiesInWave = Math.round((46 + (this.currentWave - 3) * 20) * diffMult);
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

    if (this.currentWave % 3 === 0 && !this.nightMode) {
      this.extractionWindowOpen = true;
      this.extractionBeacon = {
        x: this.arenaWidth * 0.5,
        y: this.arenaHeight * 0.5 - 125,
        radius: 68,
        holdProgress: 0,
        active: true,
      };
    }
  }

  holdExtractionBeacon(dt: number, playerPos: { x: number; y: number }): boolean {
    const b = this.extractionBeacon;
    if (!b || !b.active || !this.extractionWindowOpen) return false;
    const dist = MathUtils.distance(playerPos.x, playerPos.y, b.x, b.y);
    if (dist <= b.radius) {
      b.holdProgress = Math.min(1, b.holdProgress + dt / 3.5);
      return b.holdProgress >= 1;
    }
    b.holdProgress = Math.max(0, b.holdProgress - dt * 0.6);
    return false;
  }

  skipExtraction(): WaveMutatorId {
    this.extractionWindowOpen = false;
    this.extractionBeacon = null;
    this.overstayTier++;
    const mutators: WaveMutatorId[] = [
      'LOW_GRAVITY_GORE',
      'ACID_STORM',
      'HYPER_ADRENALINE',
      'CRYO_BLACKOUT',
    ];
    this.activeMutator = mutators[Math.floor(Math.random() * mutators.length)];
    this.startNextWave();
    return this.activeMutator;
  }

  getMutatorLabel(): string {
    switch (this.activeMutator) {
      case 'LOW_GRAVITY_GORE': return 'Ở LẠI LIỀU: NHẸ BỔNG';
      case 'ACID_STORM': return 'Ở LẠI LIỀU: MƯA AXIT';
      case 'HYPER_ADRENALINE': return 'Ở LẠI LIỀU: QUÁI CHẠY NHANH';
      case 'CRYO_BLACKOUT': return 'Ở LẠI LIỀU: CÚP ĐIỆN, LẠNH CÓNG';
      default: return '';
    }
  }

  skipIntermission() {
    if (this.extractionWindowOpen) {
      return;
    }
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
    const hpScale =
      diffHp * (1 + Math.max(0, this.currentWave - 3) * 0.1) * (this.nightMode ? nightHpMult(this.currentWave) : 1) * dangerHpMult(this.dangerLevel) * this.blessingHpMult;

    if (this.bossPendingForWave && this.zombiesRemainingToSpawn <= Math.floor(this.totalZombiesInWave * this.nightBossSpawnFrac)) {
      this.bossPendingForWave = false;
      const bossIndex = Math.floor(this.currentWave / 3);
      const variant: BossVariant = this.nightMode ? this.nightBossVariant : bossIndex % 2 === 0 ? 'OVERLORD' : 'TYRANT';
      const bossScale = hpScale * (1 + (bossIndex - 1) * 0.45) * this.nightBossHpMult;
      return new Zombie(this.nextZombieId++, pos.x, pos.y, ZombieType.BOSS, bossScale, 'NONE', variant);
    }

    let type = ZombieType.WALKER;
    const roll = Math.random();

    if (this.currentWave === 1) {
      // Night 1 on the river already has a few fast waders so the first night bites a little
      type = roll < (this.nightMode ? 0.32 : this.difficulty !== 'STANDARD' ? 0.18 : 0) ? ZombieType.RUNNER : ZombieType.WALKER;
    } else if (this.currentWave === 2) {
      if (this.nightMode && roll < 0.06) type = ZombieType.TANK;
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
      if (roll < 0.08) type = ZombieType.SUMMONER;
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
    if (Math.random() < eliteChance && (type === ZombieType.TANK || type === ZombieType.WALKER || type === ZombieType.RUNNER)) {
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

  renderExtractionBeacon(ctx: CanvasRenderingContext2D, time: number, playerPos: { x: number; y: number }) {
    const b = this.extractionBeacon;
    if (!b || !b.active || !this.extractionWindowOpen) return;

    const near = MathUtils.distance(playerPos.x, playerPos.y, b.x, b.y) <= b.radius;
    const pulse = 0.22 + 0.1 * Math.sin(time * 5.2);
    const bx = snapWorldPx(b.x);
    const by = snapWorldPx(b.y);
    const r = snapWorldPx(b.radius);

    ctx.save();
    ctx.translate(bx, by);

    ctx.fillStyle = `rgba(95, 168, 201, ${pulse.toFixed(2)})`;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    ctx.strokeStyle = '#5fa8c9';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r, -r, r * 2, r * 2);

    // Pixel extraction progress gauge bar
    if (b.holdProgress > 0) {
      const bw = 96;
      ctx.fillStyle = '#060812';
      ctx.fillRect(-bw / 2 - 2, -28, bw + 4, 8);
      ctx.fillStyle = '#6ba644';
      ctx.fillRect(-bw / 2, -26, Math.round(bw * b.holdProgress), 4);
    }

    drawPixelText(
      ctx,
      b.holdProgress > 0
        ? `EXTRACTING ${Math.floor(b.holdProgress * 100)}%`
        : near
          ? 'HOLD [E] TO EXTRACT'
          : 'EXTRACTION BEACON',
      0,
      -8,
      '#d0e4f7',
      2,
      'center',
      true
    );
    drawPixelText(ctx, '[ENTER] Ở LẠI LIỀU (+NGỌC)', 0, 12, '#ffb84d', 2, 'center', true);
    ctx.restore();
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
