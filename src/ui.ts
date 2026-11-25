import { Player } from './player';
import { TerrainManager, MAP_CATALOG } from './terrain';
import { WaveSpawner, ItemDrop, DropType } from './spawner';
import { Zombie, ZOMBIE_DEFINITIONS } from './zombie';
import { WEAPON_DEFINITIONS } from './weapons';
import {
  WeaponType,
  PerkConfig,
  PerkId,
  DifficultyMode,
  MapId,
  OperatorId,
  AchievementDef,
  GameSettings,
} from './types';
import { MetaManager, META_UPGRADE_DEFS } from './meta';
import { OPERATOR_CATALOG, getOperatorById } from './operators';
import { ACHIEVEMENTS } from './achievements';
import { TACTICAL_ICONS } from './icons';

export interface ArmoryActions {
  buyWeapon: (slotIndex: number) => void;
  upgradeWeapon: (slotIndex: number) => void;
  buyAmmo: (slotIndex: number) => void;
  buyMedkit: () => void;
  buyArmor: () => void;
  buyTurret: () => void;
  buyMine: () => void;
  buyGrenadePack: () => void;
}

export class UIController {
  private canvas: HTMLCanvasElement;
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null;

  private damageVignette: HTMLElement;
  private overdriveVignette: HTMLElement;
  private bulletTimeVignette: HTMLElement;
  private eventBanner: HTMLElement;
  private achievementToast: HTMLElement;
  private liveAnnouncer: HTMLElement;
  private eventTimerId: number | null = null;
  private toastTimerId: number | null = null;

  private hudOpBadge: HTMLElement;
  private armorFill: HTMLElement;
  private armorValue: HTMLElement;
  private hpFill: HTMLElement;
  private hpValue: HTMLElement;
  private dashLabel: HTMLElement;
  private ultLabel: HTMLElement;
  private cashValue: HTMLElement;
  private bioRunValue: HTMLElement;

  private waveTitle: HTMLElement;
  private mutatorBadge: HTMLElement;
  private waveRemaining: HTMLElement;
  private waveFill: HTMLElement;
  private intermissionBar: HTMLElement;
  private intermissionText: HTMLElement;

  private objectivePanel: HTMLElement;
  private objectiveText: HTMLElement;

  private bossPanel: HTMLElement;
  private bossName: HTMLElement;
  private bossHpText: HTMLElement;
  private bossFill: HTMLElement;

  private scoreValue: HTMLElement;
  private fpsBadge: HTMLElement;
  private bestValue: HTMLElement;
  private comboBadge: HTMLElement;

  private activeWeaponName: HTMLElement;
  private activeAmmoText: HTMLElement;
  private ultBtnLabel: HTMLElement;
  private grenadeCount: HTMLElement;
  private mineCount: HTMLElement;
  private turretCount: HTMLElement;
  private controlsPanel: HTMLElement;

  private weaponSlots: HTMLElement[];
  private slotNames: HTMLElement[];
  private slotAmmos: HTMLElement[];

  private startDialog: HTMLDialogElement;
  private labDialog: HTMLDialogElement;
  private codexDialog: HTMLDialogElement;
  private settingsDialog: HTMLDialogElement;
  private perkDialog: HTMLDialogElement;
  private armoryDialog: HTMLDialogElement;
  private pauseDialog: HTMLDialogElement;
  private gameOverDialog: HTMLDialogElement;

  lightBtn: HTMLButtonElement;
  bgmBtn: HTMLButtonElement;
  muteBtn: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  helpBtn: HTMLButtonElement;
  pauseBtn: HTMLButtonElement;
  skipWaveBtn: HTMLButtonElement;
  ultBtn: HTMLButtonElement;
  grenadeBtn: HTMLButtonElement;
  mineBtn: HTMLButtonElement;
  turretBtn: HTMLButtonElement;
  shopBtn: HTMLButtonElement;

  private lastHudCache: Record<string, string> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.minimapCanvas = this.el('minimapCanvas') as HTMLCanvasElement;
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.damageVignette = this.el('damageVignette');
    this.overdriveVignette = this.el('overdriveVignette');
    this.bulletTimeVignette = this.el('bulletTimeVignette');
    this.eventBanner = this.el('eventBanner');
    this.achievementToast = this.el('achievementToast');
    this.liveAnnouncer = this.el('liveAnnouncer');

    this.hudOpBadge = this.el('hudOpBadge');
    this.armorFill = this.el('armorFill');
    this.armorValue = this.el('armorValue');
    this.hpFill = this.el('hpFill');
    this.hpValue = this.el('hpValue');
    this.dashLabel = this.el('dashLabel');
    this.ultLabel = this.el('ultLabel');
    this.cashValue = this.el('cashValue');
    this.bioRunValue = this.el('bioRunValue');

    this.waveTitle = this.el('waveTitle');
    this.mutatorBadge = this.el('mutatorBadge');
    this.waveRemaining = this.el('waveRemaining');
    this.waveFill = this.el('waveFill');
    this.intermissionBar = this.el('intermissionBar');
    this.intermissionText = this.el('intermissionText');

    this.objectivePanel = this.el('objectivePanel');
    this.objectiveText = this.el('objectiveText');

    this.bossPanel = this.el('bossPanel');
    this.bossName = this.el('bossName');
    this.bossHpText = this.el('bossHpText');
    this.bossFill = this.el('bossFill');

    this.scoreValue = this.el('scoreValue');
    this.fpsBadge = this.el('fpsBadge');
    this.bestValue = this.el('bestValue');
    this.comboBadge = this.el('comboBadge');

    this.activeWeaponName = this.el('activeWeaponName');
    this.activeAmmoText = this.el('activeAmmoText');
    this.ultBtnLabel = this.el('ultBtnLabel');
    this.grenadeCount = this.el('grenadeCount');
    this.mineCount = this.el('mineCount');
    this.turretCount = this.el('turretCount');
    this.controlsPanel = this.el('controlsPanel');

    this.weaponSlots = Array.from(document.querySelectorAll('.weapon-slot'));
    this.slotNames = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.el(`slotName${i}`));
    this.slotAmmos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.el(`slotAmmo${i}`));

    this.startDialog = this.el('startDialog') as HTMLDialogElement;
    this.labDialog = this.el('labDialog') as HTMLDialogElement;
    this.codexDialog = this.el('codexDialog') as HTMLDialogElement;
    this.settingsDialog = this.el('settingsDialog') as HTMLDialogElement;
    this.perkDialog = this.el('perkDialog') as HTMLDialogElement;
    this.armoryDialog = this.el('armoryDialog') as HTMLDialogElement;
    this.pauseDialog = this.el('pauseDialog') as HTMLDialogElement;
    this.gameOverDialog = this.el('gameOverDialog') as HTMLDialogElement;

    this.lightBtn = this.el('lightBtn') as HTMLButtonElement;
    this.bgmBtn = this.el('bgmBtn') as HTMLButtonElement;
    this.muteBtn = this.el('muteBtn') as HTMLButtonElement;
    this.settingsBtn = this.el('settingsBtn') as HTMLButtonElement;
    this.helpBtn = this.el('helpBtn') as HTMLButtonElement;
    this.pauseBtn = this.el('pauseBtn') as HTMLButtonElement;
    this.skipWaveBtn = this.el('skipWaveBtn') as HTMLButtonElement;
    this.ultBtn = this.el('ultBtn') as HTMLButtonElement;
    this.grenadeBtn = this.el('grenadeBtn') as HTMLButtonElement;
    this.mineBtn = this.el('mineBtn') as HTMLButtonElement;
    this.turretBtn = this.el('turretBtn') as HTMLButtonElement;
    this.shopBtn = this.el('shopBtn') as HTMLButtonElement;

    this.setupDialogSafety();
    this.setupHudFocusHygiene();
  }

  private el(id: string): HTMLElement {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing DOM element #${id}`);
    return node;
  }

  private setupDialogSafety() {
    for (const dlg of [this.startDialog, this.perkDialog, this.gameOverDialog]) {
      dlg.addEventListener('cancel', (e) => e.preventDefault());
    }

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dlg of [this.armoryDialog, this.labDialog, this.codexDialog, this.settingsDialog]) {
        let pressedOutside = false;
        dlg.addEventListener('pointerdown', (e) => {
          pressedOutside = isOutside(e, dlg);
        });
        dlg.addEventListener('pointerup', (e) => {
          if (pressedOutside && isOutside(e, dlg)) dlg.close('dismiss');
        });
      }
    }
  }

  private setupHudFocusHygiene() {
    const hudButtons = document.querySelectorAll('#hudLayer button');
    hudButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if ((e as MouseEvent).detail > 0) {
          (btn as HTMLElement).blur();
          this.focusCanvas();
        }
      });
    });
  }

  focusCanvas() {
    this.canvas.focus({ preventScroll: true });
  }

  isAnyModalOpen(): boolean {
    return document.querySelector('dialog[open]') !== null;
  }

  isArmoryOpen(): boolean {
    return this.armoryDialog.open;
  }

  announce(message: string) {
    this.liveAnnouncer.textContent = message;
  }

  showEventBanner(text: string, durationMs: number = 3200) {
    this.eventBanner.textContent = text;
    this.eventBanner.removeAttribute('hidden');
    if (this.eventTimerId !== null) window.clearTimeout(this.eventTimerId);
    this.eventTimerId = window.setTimeout(() => {
      this.eventBanner.setAttribute('hidden', '');
    }, durationMs);
  }

  showAchievementToast(ach: AchievementDef) {
    this.achievementToast.textContent = `MEDAL UNLOCKED // ${ach.name} (+${ach.rewardShards} SHARDS)`;
    this.achievementToast.removeAttribute('hidden');
    if (this.toastTimerId !== null) window.clearTimeout(this.toastTimerId);
    this.toastTimerId = window.setTimeout(() => {
      this.achievementToast.setAttribute('hidden', '');
    }, 3800);
  }

  toggleControlsHelp(): boolean {
    const isHidden = this.controlsPanel.hasAttribute('hidden');
    if (isHidden) {
      this.controlsPanel.removeAttribute('hidden');
      this.helpBtn.setAttribute('aria-expanded', 'true');
      return true;
    } else {
      this.controlsPanel.setAttribute('hidden', '');
      this.helpBtn.setAttribute('aria-expanded', 'false');
      return false;
    }
  }

  setLightButtonState(enabled: boolean) {
    this.lightBtn.setAttribute('aria-pressed', String(enabled));
  }

  setBgmButtonState(enabled: boolean) {
    this.bgmBtn.setAttribute('aria-pressed', String(enabled));
  }

  setMuteButtonState(isMuted: boolean) {
    this.muteBtn.setAttribute('aria-pressed', String(isMuted));
    this.muteBtn.innerHTML = isMuted ? TACTICAL_ICONS.soundOff : TACTICAL_ICONS.sound;
  }

  private setCachedText(key: string, el: HTMLElement, text: string) {
    if (this.lastHudCache[key] !== text) {
      this.lastHudCache[key] = text;
      el.textContent = text;
    }
  }

  syncHUD(
    player: Player,
    terrain: TerrainManager,
    spawner: WaveSpawner,
    activeZombiesCount: number,
    activeBoss: Zombie | null,
    score: number,
    highScore: number,
    combo: number,
    bioEarnedRun: number,
    fps: number = 60
  ) {
    this.setCachedText('opBadge', this.hudOpBadge, player.operator.name);
    const portraitKey = `portrait_${player.operator.id}`;
    if (this.lastHudCache['opPortrait'] !== portraitKey) {
      this.lastHudCache['opPortrait'] = portraitKey;
      const pImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (pImg) pImg.src = `/assets/ui/portrait_${player.operator.id.toLowerCase()}.png`;
    }

    const armorPctStr = `${(player.maxArmor > 0 ? Math.max(0, Math.min(100, (player.armor / player.maxArmor) * 100)) : 0).toFixed(1)}%`;
    if (this.lastHudCache['armorW'] !== armorPctStr) {
      this.lastHudCache['armorW'] = armorPctStr;
      this.armorFill.style.width = armorPctStr;
    }
    this.setCachedText('armor', this.armorValue, `${Math.ceil(player.armor)} / ${player.maxArmor}`);

    const hpPct = Math.max(0, Math.min(100, (player.health / player.maxHealth) * 100));
    const hpPctStr = `${hpPct.toFixed(1)}%`;
    if (this.lastHudCache['hpW'] !== hpPctStr) {
      this.lastHudCache['hpW'] = hpPctStr;
      this.hpFill.style.width = hpPctStr;
      this.hpFill.classList.toggle('low', hpPct <= 35);
    }
    this.setCachedText('hp', this.hpValue, `${Math.ceil(player.health)} / ${player.maxHealth}`);

    if (player.hurtFlashTimer > 0) {
      this.damageVignette.style.opacity = '0.9';
    } else if (hpPct <= 32 && !player.isDead) {
      this.damageVignette.style.opacity = '0.45';
    } else {
      this.damageVignette.style.opacity = '0';
    }

    this.overdriveVignette.style.opacity = player.isOverdrive && !player.isDead ? '0.85' : '0';
    this.bulletTimeVignette.style.opacity = player.bulletTimeTimer > 0 && !player.isDead ? '0.9' : '0';

    const dashReady = player.dashCharges > 0;
    this.dashLabel.classList.toggle('ready', dashReady);
    const dashTxt =
      player.maxDashCharges > 1
        ? `DASH x${player.dashCharges}${player.dashCharges < player.maxDashCharges ? ` (${player.dashCooldownTimer.toFixed(1)}s)` : ''}`
        : dashReady
          ? 'DASH READY'
          : `${player.dashCooldownTimer.toFixed(1)}s`;
    this.setCachedText('dash', this.dashLabel, dashTxt);

    const ultReady = player.ultimateCooldownTimer <= 0;
    this.ultLabel.classList.toggle('ready', ultReady);
    const ultTxt = ultReady ? 'ULT READY' : `${Math.ceil(player.ultimateCooldownTimer)}s`;
    this.setCachedText('ult', this.ultLabel, ultTxt);
    this.setCachedText(
      'ultBtn',
      this.ultBtnLabel,
      ultReady ? player.operator.ultimateName.split(' ')[0] : `${Math.ceil(player.ultimateCooldownTimer)}s`
    );

    this.setCachedText('cash', this.cashValue, `$${player.cash}`);
    this.setCachedText('bioRun', this.bioRunValue, `${bioEarnedRun}`);
    this.setCachedText('grenades', this.grenadeCount, String(player.grenades));
    this.setCachedText('mines', this.mineCount, String(player.landmines));
    this.setCachedText('turrets', this.turretCount, String(player.turrets));

    const waveNum = Math.max(1, spawner.currentWave);
    this.setCachedText('waveTitle', this.waveTitle, `WAVE ${String(waveNum).padStart(2, '0')}`);
    const remaining = activeZombiesCount + spawner.zombiesRemainingToSpawn;
    const total = Math.max(1, spawner.totalZombiesInWave);
    const wavePctStr = `${(spawner.isIntermission ? 0 : Math.min(100, (remaining / total) * 100)).toFixed(1)}%`;
    if (this.lastHudCache['waveW'] !== wavePctStr) {
      this.lastHudCache['waveW'] = wavePctStr;
      this.waveFill.style.width = wavePctStr;
    }
    this.setCachedText(
      'waveRem',
      this.waveRemaining,
      spawner.extractionWindowOpen
        ? 'RÚT QUÂN / OVERSTAY'
        : spawner.isIntermission
          ? 'CHUẨN BỊ ĐỢT MỚI'
          : `${remaining} MỤC TIÊU`
    );

    const mutLabel = spawner.getMutatorLabel();
    if (mutLabel) {
      this.mutatorBadge.removeAttribute('hidden');
      this.setCachedText('mutator', this.mutatorBadge, mutLabel);
    } else {
      this.mutatorBadge.setAttribute('hidden', '');
    }

    if (spawner.isIntermission) {
      this.intermissionBar.removeAttribute('hidden');
      this.setCachedText(
        'inter',
        this.intermissionText,
        spawner.extractionWindowOpen
          ? 'BEACON ĐÃ MỞ! RÚT QUÂN [E] HOẶC OVERSTAY'
          : `Wave mới sau ${Math.ceil(spawner.intermissionTimer)}s`
      );
      this.setCachedText(
        'skipBtn',
        this.skipWaveBtn,
        spawner.extractionWindowOpen ? 'OVERSTAY PROTOCOL [Enter]' : 'TRIỂN KHAI NGAY [Enter]'
      );
    } else {
      this.intermissionBar.setAttribute('hidden', '');
    }

    if (spawner.extractionWindowOpen && spawner.extractionBeacon) {
      const pct = Math.floor(spawner.extractionBeacon.holdProgress * 100);
      this.objectivePanel.removeAttribute('hidden');
      this.setCachedText(
        'obj',
        this.objectiveText,
        pct > 0 ? `EXTRACTING TO CHOPPER // ${pct}%` : 'BEACON READY // GIỮ [E] ĐỂ RÚT QUÂN (HOẶC [Enter] OVERSTAY)'
      );
    } else if (terrain.uplinkZones.length > 0) {
      const u = terrain.uplinkZones[0];
      this.objectivePanel.removeAttribute('hidden');
      this.setCachedText('obj', this.objectiveText, `UPLINK SYNC ${Math.floor(u.progress)}% // ${Math.ceil(u.lifeTime)}s`);
    } else if (terrain.subwayTrain.enabled && terrain.subwayTrain.warningTimer > 0) {
      this.objectivePanel.removeAttribute('hidden');
      this.setCachedText('obj', this.objectiveText, `⚠ TÀU TỐC HÀNH (${terrain.subwayTrain.warningTimer.toFixed(1)}s) — TRÁNH RAY TRÊN!`);
    } else {
      this.objectivePanel.setAttribute('hidden', '');
    }

    if (activeBoss && !activeBoss.isDead) {
      this.bossPanel.removeAttribute('hidden');
      const bossPct = Math.max(0, Math.min(100, (activeBoss.health / activeBoss.maxHealth) * 100));
      this.bossFill.style.width = `${bossPct.toFixed(1)}%`;
      this.setCachedText('bossName', this.bossName, `HIGH THREAT // ${activeBoss.getDisplayName()}`);
      this.setCachedText('bossHp', this.bossHpText, `${Math.ceil(activeBoss.health)} / ${activeBoss.maxHealth}`);
    } else {
      this.bossPanel.setAttribute('hidden', '');
    }

    const fpsText = `${fps} FPS · ${activeZombiesCount}`;
    this.setCachedText('fps', this.fpsBadge, fpsText);
    const fpsTier = fps >= 50 ? 'ok' : fps >= 30 ? 'warn' : 'crit';
    if (this.lastHudCache['fpsTier'] !== fpsTier) {
      this.lastHudCache['fpsTier'] = fpsTier;
      this.fpsBadge.classList.remove('ok', 'warn', 'crit');
      this.fpsBadge.classList.add(fpsTier);
    }

    this.setCachedText('score', this.scoreValue, score.toLocaleString('en-US'));
    this.setCachedText('best', this.bestValue, `BEST: ${Math.max(score, highScore).toLocaleString('en-US')}`);
    if (combo > 1) {
      this.comboBadge.removeAttribute('hidden');
      this.comboBadge.classList.toggle('overdrive', player.isOverdrive);
      this.setCachedText('combo', this.comboBadge, player.isOverdrive ? `${combo}x OVERDRIVE` : `${combo}x COMBO`);
    } else {
      this.comboBadge.setAttribute('hidden', '');
    }

    const activeW = player.activeWeapon;
    const lvTag = activeW.isAwakened ? ` ★ ${activeW.getAwakeningName()}` : activeW.upgradeLevel > 1 ? ` LV.${activeW.upgradeLevel}` : '';
    this.setCachedText('wName', this.activeWeaponName, `${activeW.config.name}${lvTag}`);
    const reserveStr = activeW.reserveAmmo === Infinity ? '∞' : String(activeW.reserveAmmo);
    const ammoText = activeW.isReloading
      ? 'RELOADING [R]'
      : activeW.activeReloadBonus
        ? `⚡ ${activeW.currentAmmo} / ${reserveStr}`
        : `${activeW.currentAmmo} / ${reserveStr}`;
    this.setCachedText('ammo', this.activeAmmoText, ammoText);

    player.weapons.forEach((w, i) => {
      const slotEl = this.weaponSlots[i];
      if (!slotEl) return;
      slotEl.classList.toggle('active', i === player.currentWeaponIndex);
      slotEl.classList.toggle('locked', !w.isUnlocked);
      slotEl.classList.toggle('awakened', w.isAwakened);

      const nameEl = this.slotNames[i];
      if (nameEl) {
        const short = w.config.shortName;
        this.setCachedText(`slotName${i}`, nameEl, w.upgradeLevel > 1 ? `${short}·${w.upgradeLevel}` : short);
      }

      const ammoEl = this.slotAmmos[i];
      if (ammoEl) {
        const res = w.reserveAmmo === Infinity ? '∞' : w.reserveAmmo;
        const label = w.isUnlocked ? `${w.currentAmmo}/${res}` : `$${w.config.cost}`;
        this.setCachedText(`slot${i}`, ammoEl, label);
      }
    });
  }

  renderMinimap(terrain: TerrainManager, player: Player, zombies: Zombie[], drops: ItemDrop[], extractionBeacon?: { x: number; y: number } | null) {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const sx = mw / terrain.worldWidth;
    const sy = mh / terrain.worldHeight;

    ctx.clearRect(0, 0, mw, mh);
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, mw, mh);

    ctx.fillStyle = 'rgba(120, 80, 40, 0.5)';
    for (const m of terrain.mudPits) {
      ctx.fillRect(m.x * sx, m.y * sy, m.width * sx, m.height * sy);
    }

    ctx.fillStyle = '#3e4756';
    for (const w of terrain.walls) {
      ctx.fillRect(w.x * sx, w.y * sy, Math.max(1.5, w.width * sx), Math.max(1.5, w.height * sy));
    }

    ctx.fillStyle = 'rgba(255, 94, 58, 0.75)';
    for (const f of terrain.fireZones) {
      ctx.beginPath();
      ctx.arc(f.x * sx, f.y * sy, Math.max(2, f.radius * sx), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const u of terrain.uplinkZones) {
      ctx.strokeStyle = '#2de2e6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(u.x * sx, u.y * sy, Math.max(4, u.radius * sx), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const b of terrain.barrels) {
      if (!b.isExploded) {
        ctx.fillStyle = b.variant === 'CRYO' ? '#2de2e6' : '#ff5e3a';
        ctx.fillRect(b.x * sx - 1, b.y * sy - 1, 2.5, 2.5);
      }
    }

    ctx.fillStyle = '#2de2e6';
    for (const t of terrain.turrets) {
      ctx.fillRect(t.x * sx - 1.5, t.y * sy - 1.5, 3, 3);
    }

    ctx.fillStyle = '#ffb800';
    for (const c of terrain.supplyCrates) {
      ctx.beginPath();
      ctx.arc(c.x * sx, c.y * sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (extractionBeacon) {
      ctx.strokeStyle = '#2de2e6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(extractionBeacon.x * sx, extractionBeacon.y * sy, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const d of drops) {
      ctx.fillStyle = d.type === DropType.MEDKIT ? '#34d399' : d.type === DropType.ARMOR ? '#2de2e6' : '#ffb800';
      ctx.beginPath();
      ctx.arc(d.x * sx, d.y * sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const z of zombies) {
      if (z.isDead) continue;
      if (z.config.type === 'BOSS') {
        ctx.fillStyle = '#ffb800';
        ctx.beginPath();
        ctx.arc(z.x * sx, z.y * sy, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = z.affix !== 'NONE' ? '#c084fc' : '#ff3b5c';
        ctx.fillRect(z.x * sx - 1.2, z.y * sy - 1.2, 2.5, 2.5);
      }
    }

    if (!player.isDead) {
      const px = player.x * sx;
      const py = player.y * sy;
      ctx.fillStyle = 'rgba(45, 226, 230, 0.25)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 16, player.aimAngle - 0.45, player.aimAngle + 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#2de2e6';
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  openStartDialog(
    meta: MetaManager,
    selectedOperator: OperatorId,
    selectedMap: MapId,
    onDeploy: (opId: OperatorId, mapId: MapId, difficulty: DifficultyMode) => void,
    onOpenLab: () => void,
    onOpenCodex: () => void,
    onOpenSettings: () => void
  ) {
    const refreshHeader = () => {
      this.el('startBestScore').textContent = meta.data.highScore.toLocaleString('en-US');
      this.el('startBioShards').textContent = meta.data.bioShards.toLocaleString('en-US');
      this.el('startMedals').textContent = `${meta.data.unlockedAchievements.length}/${ACHIEVEMENTS.length}`;
    };
    refreshHeader();

    const renderDossier = (opId: OperatorId) => {
      const op = getOperatorById(opId);
      const hpTotal = 100 + op.baseHpBonus + meta.data.upgrades.hpRank * 15;
      const armorTotal = op.baseArmor + meta.data.upgrades.armorRank * 15;
      const spdPct = Math.round((op.baseSpeedMult + meta.data.upgrades.speedRank * 0.04) * 100);
      const critPct = Math.round((0.08 + op.baseCritBonus + meta.data.upgrades.critRank * 0.05) * 100);

      const meter = (label: string, valText: string, pct: number) => `
        <div class="stat-meter">
          <div class="stat-meter-top"><span>${label}</span><span>${valText}</span></div>
          <div class="stat-meter-bar"><div class="stat-meter-fill" style="width:${Math.min(100, pct)}%"></div></div>
        </div>
      `;

      this.el('operatorDossier').innerHTML = `
        <div class="dossier-header">
          <img class="dossier-portrait" src="/assets/ui/portrait_${op.id.toLowerCase()}.png" alt="${op.name}" width="74" height="74" />
          <div class="dossier-id">
            <div class="dossier-role">${op.codename}</div>
            <h2>${op.name}</h2>
          </div>
        </div>
        <div class="dossier-stats">
          ${meter('SINH LỰC', `${hpTotal} HP`, (hpTotal / 210) * 100)}
          ${meter('GIÁP KEVLAR', `${armorTotal}`, (armorTotal / 140) * 100)}
          ${meter('TỐC ĐỘ', `${spdPct}%`, (spdPct / 135) * 100)}
          ${meter('CHÍ MẠNG', `${critPct}%`, (critPct / 50) * 100)}
        </div>
        <div class="dossier-abilities">
          <div>${op.passiveText}</div>
          <div class="dossier-ult-tag">${TACTICAL_ICONS.ult} [F] ${op.ultimateName}</div>
          <div>${op.ultimateDesc}</div>
        </div>
      `;
    };

    const opGrid = this.el('operatorCardsGrid');
    opGrid.innerHTML = '';
    for (const op of OPERATOR_CATALOG) {
      const lbl = document.createElement('label');
      lbl.className = 'map-card-label op-card';
      lbl.innerHTML = `
        <div class="map-card-top">
          <input type="radio" name="operatorSelect" value="${op.id}" ${op.id === selectedOperator ? 'checked' : ''} />
          <img class="op-card-portrait" src="/assets/ui/portrait_${op.id.toLowerCase()}.png" alt="" width="38" height="38" />
          <div>
            <div>${op.name}</div>
            <span class="map-card-sub">${op.codename}</span>
          </div>
        </div>
      `;
      const radio = lbl.querySelector('input') as HTMLInputElement;
      radio.addEventListener('change', () => {
        if (radio.checked) renderDossier(op.id);
      });
      opGrid.appendChild(lbl);
    }
    renderDossier(selectedOperator);

    const tileByMap: Record<MapId, string> = {
      SECTOR_04: 'floor_bunker.png',
      BIO_LAB: 'floor_biolab.png',
      HIGHWAY: 'floor_highway.png',
      SUBWAY_RUINS: 'floor_subway.png',
    };
    const mapGrid = this.el('mapCardsGrid');
    mapGrid.innerHTML = '';
    for (const m of MAP_CATALOG) {
      const lbl = document.createElement('label');
      lbl.className = 'map-card-label';
      lbl.innerHTML = `
        <div class="map-card-top">
          <input type="radio" name="mapSelect" value="${m.id}" ${m.id === selectedMap ? 'checked' : ''} />
          <span class="map-tile-thumb" style="background-image:url('/assets/tiles/${tileByMap[m.id]}')"></span>
          <span>${m.name}</span>
        </div>
        <span class="map-card-sub">${TACTICAL_ICONS.weather} ${m.subtitle}</span>
        <span class="map-card-desc">${m.description}</span>
      `;
      mapGrid.appendChild(lbl);
    }

    this.el('openLabFromStartBtn').onclick = () => onOpenLab();
    this.el('openCodexFromStartBtn').onclick = () => onOpenCodex();
    this.el('openSettingsFromStartBtn').onclick = () => onOpenSettings();

    this.el('deployBtn').onclick = () => {
      const diffEl = document.querySelector('input[name="difficulty"]:checked') as HTMLInputElement | null;
      const mapEl = document.querySelector('input[name="mapSelect"]:checked') as HTMLInputElement | null;
      const opEl = document.querySelector('input[name="operatorSelect"]:checked') as HTMLInputElement | null;
      const diff: DifficultyMode = (diffEl?.value as DifficultyMode) || 'STANDARD';
      const mapId: MapId = (mapEl?.value as MapId) || 'SECTOR_04';
      const opId: OperatorId = (opEl?.value as OperatorId) || 'VANGUARD';
      this.startDialog.close('deploy');
      this.startDialog.returnValue = '';
      this.focusCanvas();
      onDeploy(opId, mapId, diff);
    };

    if (!this.startDialog.open) {
      this.startDialog.showModal();
    }
  }

  openLabDialog(meta: MetaManager, onUpdate?: () => void) {
    const iconForUpgrade: Record<string, string> = {
      hpRank: TACTICAL_ICONS.heart,
      armorRank: TACTICAL_ICONS.shield,
      cashRank: TACTICAL_ICONS.credits,
      critRank: TACTICAL_ICONS.ult,
      speedRank: TACTICAL_ICONS.deploy,
      gearRank: TACTICAL_ICONS.turret,
    };
    const renderLab = () => {
      this.el('labBioBalance').textContent = `${meta.data.bioShards} SHARDS`;
      const list = this.el('labUpgradesList');
      list.innerHTML = '';

      for (const def of META_UPGRADE_DEFS) {
        const rank = meta.data.upgrades[def.key];
        const isMax = rank >= def.maxRank;
        const cost = meta.getUpgradeCost(def);
        const pips = '■'.repeat(rank) + '□'.repeat(def.maxRank - rank);

        const card = document.createElement('div');
        card.className = 'armory-item';
        card.innerHTML = `
          <div class="armory-info">
            <h2>${iconForUpgrade[def.key] ?? TACTICAL_ICONS.bio} ${def.name} <span style="color:var(--accent-bio);font-size:0.7rem">[${pips}]</span></h2>
            <p>${def.description(rank)}</p>
          </div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'buy-btn bio';
        btn.disabled = isMax || meta.data.bioShards < cost;
        btn.textContent = isMax ? 'MAX' : `${cost} SHARDS`;
        btn.addEventListener('click', () => {
          if (meta.buyUpgrade(def)) {
            renderLab();
            if (onUpdate) onUpdate();
          }
        });
        card.appendChild(btn);
        list.appendChild(card);
      }
    };

    renderLab();

    this.el('closeLabBtn').onclick = () => this.labDialog.close('done');
    this.labDialog.onclose = () => {
      this.labDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };

    if (!this.labDialog.open) this.labDialog.showModal();
  }

  openCodexDialog(meta: MetaManager) {
    this.el('medalCountTab').textContent = `${meta.data.unlockedAchievements.length}/${ACHIEVEMENTS.length}`;
    this.el('codexCareerStats').innerHTML = `<span>${TACTICAL_ICONS.skull} ${meta.data.totalKillsAllTime} Diệt</span><span>${TACTICAL_ICONS.trophy} Wave ${meta.data.bestWave}</span>`;

    const renderTab = (tab: 'medals' | 'weapons' | 'enemies') => {
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-codex') === tab);
      });
      const content = this.el('codexContent');
      content.innerHTML = '';

      if (tab === 'medals') {
        for (const a of ACHIEVEMENTS) {
          const unlocked = meta.data.unlockedAchievements.includes(a.id);
          const card = document.createElement('div');
          card.className = `armory-item ${unlocked ? '' : 'locked-medal'}`;
          card.innerHTML = `
            <div class="armory-info">
              <h2>${unlocked ? TACTICAL_ICONS.check : TACTICAL_ICONS.lock} ${a.name}</h2>
              <p>${a.description}</p>
            </div>
            <span class="bio-pill">+${a.rewardShards}</span>
          `;
          content.appendChild(card);
        }
      } else if (tab === 'weapons') {
        for (const w of Object.values(WEAPON_DEFINITIONS)) {
          const card = document.createElement('div');
          card.className = 'armory-item';
          card.innerHTML = `
            <div class="armory-lead">
              <img class="codex-thumb weapon" src="/assets/weapons/${w.type.toLowerCase()}.svg" alt="" width="56" height="28" />
              <div class="armory-info">
                <h2 style="color:${w.color}">${w.name} (${w.cost === 0 ? 'Mặc định' : `$${w.cost}`})</h2>
                <p>${w.description}<br/>DMG: ${w.damage}×${w.bulletsPerShot} | RPM: ${(w.fireRate * 60).toFixed(0)} | Băng: ${w.magazineSize}</p>
              </div>
            </div>
          `;
          content.appendChild(card);
        }
      } else {
        const spriteMap: Record<string, string> = {
          WALKER: 'zom_walker.png',
          RUNNER: 'zom_runner.png',
          TANK: 'zom_tank.png',
          EXPLODER: 'zom_exploder.png',
          SPITTER: 'zom_spitter.png',
          STALKER: 'zom_stalker.png',
          SUMMONER: 'zom_summoner.png',
          BOSS: 'boss_tyrant.png',
        };
        for (const z of Object.values(ZOMBIE_DEFINITIONS)) {
          const card = document.createElement('div');
          card.className = 'armory-item';
          card.innerHTML = `
            <div class="armory-lead">
              <img class="codex-thumb sprite" src="/assets/sprites/${spriteMap[z.type] ?? 'zom_walker.png'}" alt="" width="48" height="48" />
              <div class="armory-info">
                <h2>${z.name}</h2>
                <p>${z.description}<br/>HP nền: ${z.maxHealth} | Tốc: ${z.speed} | Thưởng: $${z.cashValue} · +${z.bioValue} Shards</p>
              </div>
            </div>
          `;
          content.appendChild(card);
        }
      }
    };

    document.querySelectorAll('.tab-btn').forEach((b) => {
      (b as HTMLButtonElement).onclick = () => {
        renderTab((b.getAttribute('data-codex') as 'medals' | 'weapons' | 'enemies') || 'medals');
      };
    });

    renderTab('medals');
    this.el('closeCodexBtn').onclick = () => this.codexDialog.close('done');
    this.codexDialog.onclose = () => {
      this.codexDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };

    if (!this.codexDialog.open) this.codexDialog.showModal();
  }

  openSettingsDialog(settings: GameSettings, onChange: (next: GameSettings) => void, onClose?: () => void) {
    const sh = this.el('setShadows') as HTMLInputElement;
    const we = this.el('setWeather') as HTMLInputElement;
    const bgm = this.el('setBgm') as HTMLInputElement;
    const mu = this.el('setMute') as HTMLInputElement;
    const sk = this.el('setShake') as HTMLSelectElement;

    sh.checked = settings.shadowsEnabled;
    we.checked = settings.weatherEnabled;
    bgm.checked = settings.bgmEnabled;
    mu.checked = settings.muted;
    sk.value = String(settings.shakeScale);

    const glFx = this.el('setGlPostFx') as HTMLInputElement | null;
    if (glFx) glFx.checked = settings.glPostFxEnabled;

    const emit = () => {
      onChange({
        shadowsEnabled: sh.checked,
        weatherEnabled: we.checked,
        bgmEnabled: bgm.checked,
        muted: mu.checked,
        shakeScale: parseFloat(sk.value) || 0,
        glPostFxEnabled: glFx ? glFx.checked : settings.glPostFxEnabled,
      });
    };
    if (glFx) glFx.onchange = emit;

    sh.onchange = emit;
    we.onchange = emit;
    bgm.onchange = emit;
    mu.onchange = emit;
    sk.onchange = emit;

    this.el('closeSettingsBtn').onclick = () => this.settingsDialog.close('done');
    this.settingsDialog.onclose = () => {
      this.settingsDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
      if (onClose) onClose();
    };

    if (!this.settingsDialog.open) this.settingsDialog.showModal();
  }

  openPerkDialog(perks: PerkConfig[], onPick: (perkId: PerkId) => void) {
    const grid = this.el('perkOptionsGrid');
    grid.innerHTML = '';

    for (const perk of perks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'perk-option-btn';
      btn.innerHTML = `
        <div class="perk-top">
          <span class="tac-ico teal">${TACTICAL_ICONS.ult}</span>
          <span class="perk-tag">${perk.tag}</span>
        </div>
        <div class="perk-name">${perk.name}</div>
        <div class="perk-desc">${perk.description}</div>
      `;
      btn.addEventListener('click', () => {
        this.perkDialog.close('picked');
        this.perkDialog.returnValue = '';
        this.focusCanvas();
        onPick(perk.id);
      });
      grid.appendChild(btn);
    }

    if (!this.perkDialog.open) this.perkDialog.showModal();
  }

  openArmoryDialog(player: Player, actions: ArmoryActions, onClose: () => void) {
    const renderShop = () => {
      this.el('armoryCash').textContent = `$${player.cash}`;
      const list = this.el('armoryItemsList');
      list.innerHTML = '';

      const slots: { index: number; type: WeaponType }[] = [
        { index: 0, type: WeaponType.PISTOL },
        { index: 1, type: WeaponType.SHOTGUN },
        { index: 2, type: WeaponType.RIFLE },
        { index: 3, type: WeaponType.GRENADE_LAUNCHER },
        { index: 4, type: WeaponType.FLAMETHROWER },
        { index: 5, type: WeaponType.TESLA_CANNON },
        { index: 6, type: WeaponType.RAILGUN },
        { index: 7, type: WeaponType.MINIGUN },
      ];

      for (const item of slots) {
        const w = player.weapons[item.index];
        const cfg = WEAPON_DEFINITIONS[item.type];
        const card = document.createElement('div');
        card.className = 'armory-item';

        if (!w.isUnlocked) {
          card.innerHTML = `
            <div class="armory-lead">
              <img class="codex-thumb weapon" src="/assets/weapons/${item.type.toLowerCase()}.svg" alt="" width="52" height="26" />
              <div class="armory-info">
                <h2>${TACTICAL_ICONS.lock} ${cfg.name}</h2>
                <p>DMG ${cfg.damage}×${w.config.bulletsPerShot} · Băng ${cfg.magazineSize}</p>
              </div>
            </div>
          `;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'buy-btn';
          btn.disabled = player.cash < cfg.cost;
          btn.textContent = `Mua $${cfg.cost}`;
          btn.addEventListener('click', () => {
            actions.buyWeapon(item.index);
            renderShop();
          });
          card.appendChild(btn);
        } else {
          const isMax = w.upgradeLevel >= w.maxUpgradeLevel;
          const upgCost = w.getUpgradeCost();
          const reserveTxt = w.reserveAmmo === Infinity ? '∞' : w.reserveAmmo;
          card.innerHTML = `
            <div class="armory-lead">
              <img class="codex-thumb weapon" src="/assets/weapons/${item.type.toLowerCase()}.svg" alt="" width="52" height="26" />
              <div class="armory-info">
                <h2>${cfg.name} <span style="color:var(--accent-teal)">[LV.${w.upgradeLevel}]</span></h2>
                <p>Dự trữ: ${reserveTxt} · +${Math.round((w.getUpgradeDamageMult() - 1) * 100)}% DMG</p>
              </div>
            </div>
          `;
          const btns = document.createElement('div');
          btns.className = 'armory-btns';

          const upgBtn = document.createElement('button');
          upgBtn.type = 'button';
          upgBtn.className = 'buy-btn upgrade';
          upgBtn.disabled = isMax || player.cash < upgCost;
          upgBtn.textContent = isMax ? 'MAX LV.5' : `Nâng $${upgCost}`;
          upgBtn.addEventListener('click', () => {
            actions.upgradeWeapon(item.index);
            renderShop();
          });
          btns.appendChild(upgBtn);

          if (cfg.ammoPackCost > 0) {
            const ammoBtn = document.createElement('button');
            ammoBtn.type = 'button';
            ammoBtn.className = 'buy-btn';
            ammoBtn.disabled = player.cash < cfg.ammoPackCost;
            ammoBtn.textContent = `+${cfg.ammoPackAmount} Đạn ($${cfg.ammoPackCost})`;
            ammoBtn.addEventListener('click', () => {
              actions.buyAmmo(item.index);
              renderShop();
            });
            btns.appendChild(ammoBtn);
          }

          card.appendChild(btns);
        }
        list.appendChild(card);
      }

      const gearItems = [
        {
          title: `${TACTICAL_ICONS.shield} Giáp Kevlar`,
          desc: `Nạp +50 Giáp (${Math.ceil(player.armor)}/${player.maxArmor})`,
          cost: 65,
          disabled: player.cash < 65 || player.armor >= player.maxArmor,
          label: player.armor >= player.maxArmor ? 'Đầy giáp' : 'Mua $65',
          onBuy: actions.buyArmor,
        },
        {
          title: `${TACTICAL_ICONS.heart} Hộp Cứu Thương`,
          desc: `Hồi ngay +55 HP (${Math.ceil(player.health)}/${player.maxHealth})`,
          cost: 50,
          disabled: player.cash < 50 || player.health >= player.maxHealth,
          label: player.health >= player.maxHealth ? 'Đầy máu' : 'Mua $50',
          onBuy: actions.buyMedkit,
        },
        {
          title: `${TACTICAL_ICONS.turret} Tháp Pháo Tự Động [T]`,
          desc: `Tự động bắn zombie (Đang giữ: ${player.turrets})`,
          cost: 120,
          disabled: player.cash < 120,
          label: 'Mua $120',
          onBuy: actions.buyTurret,
        },
        {
          title: `${TACTICAL_ICONS.grenade} Lựu Đạn Nổ [RMB / G]`,
          desc: `Ném nổ AOE (Đang giữ: ${player.grenades}/${player.maxGrenades})`,
          cost: 35,
          disabled: player.cash < 35 || player.grenades >= player.maxGrenades,
          label: player.grenades >= player.maxGrenades ? 'Đầy' : 'Mua $35',
          onBuy: actions.buyGrenadePack,
        },
        {
          title: `${TACTICAL_ICONS.mine} Mìn Cảm Ứng [Q]`,
          desc: `Đặt bẫy cửa hẹp (Đang giữ: ${player.landmines})`,
          cost: 40,
          disabled: player.cash < 40,
          label: 'Mua $40',
          onBuy: actions.buyMine,
        },
      ];

      for (const g of gearItems) {
        const card = document.createElement('div');
        card.className = 'armory-item';
        card.innerHTML = `<div class="armory-info"><h2>${g.title}</h2><p>${g.desc}</p></div>`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'buy-btn';
        btn.disabled = g.disabled;
        btn.textContent = g.label;
        btn.addEventListener('click', () => {
          g.onBuy();
          renderShop();
        });
        card.appendChild(btn);
        list.appendChild(card);
      }
    };

    renderShop();
    this.el('closeArmoryBtn').onclick = () => this.armoryDialog.close('done');
    this.armoryDialog.onclose = () => {
      this.armoryDialog.returnValue = '';
      this.focusCanvas();
      onClose();
    };

    if (!this.armoryDialog.open) this.armoryDialog.showModal();
  }

  closeArmoryDialog() {
    if (this.armoryDialog.open) this.armoryDialog.close('toggle');
  }

  openPauseDialog(onResume: () => void, onOpenSettings: () => void, onBackToMenu: () => void) {
    this.el('resumeBtn').onclick = () => this.pauseDialog.close('resume');
    this.el('pauseSettingsBtn').onclick = () => onOpenSettings();
    this.el('pauseRestartBtn').onclick = () => this.pauseDialog.close('menu');

    this.pauseDialog.onclose = () => {
      const val = this.pauseDialog.returnValue;
      this.pauseDialog.returnValue = '';
      this.focusCanvas();
      if (val === 'menu') onBackToMenu();
      else onResume();
    };

    if (!this.pauseDialog.open) this.pauseDialog.showModal();
  }

  openGameOverDialog(
    stats: { wave: number; kills: number; score: number; bioEarned: number; isNewRecord: boolean; isVictory?: boolean },
    onPlayAgain: () => void,
    onOpenLab: () => void,
    onBackToMenu: () => void
  ) {
    const card = this.gameOverDialog.querySelector('.gameover-card');
    const badge = card?.querySelector('.modal-badge');
    const title = this.el('gameOverTitle');
    if (stats.isVictory) {
      card?.classList.add('victory');
      if (badge) {
        badge.className = 'modal-badge';
        badge.textContent = 'VICTORY // EXTRACTED SAFELY';
      }
      title.textContent = 'RÚT QUÂN THÀNH CÔNG!';
    } else {
      card?.classList.remove('victory');
      if (badge) {
        badge.className = 'modal-badge danger';
        badge.textContent = 'KIA // MISSION TERMINATED';
      }
      title.textContent = 'ĐẶC NHIỆM ĐÃ HI SINH';
    }

    this.el('finalWave').textContent = String(stats.wave);
    this.el('finalKills').textContent = String(stats.kills);
    this.el('finalScore').textContent = stats.score.toLocaleString('en-US');
    this.el('finalBioEarned').textContent = `+${stats.bioEarned} SHARDS`;

    const rec = this.el('newRecordBanner');
    if (stats.isNewRecord) rec.removeAttribute('hidden');
    else rec.setAttribute('hidden', '');

    this.el('openLabFromOverBtn').onclick = () => onOpenLab();
    this.el('backToMenuBtn').onclick = () => {
      this.gameOverDialog.close('menu');
      this.gameOverDialog.returnValue = '';
      onBackToMenu();
    };
    this.el('playAgainBtn').onclick = () => {
      this.gameOverDialog.close('replay');
      this.gameOverDialog.returnValue = '';
      this.focusCanvas();
      onPlayAgain();
    };

    if (!this.gameOverDialog.open) this.gameOverDialog.showModal();
  }
}
