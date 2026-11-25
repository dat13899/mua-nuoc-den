import { Player } from './player';
import { Camera } from './camera';
import { InputManager } from './input';
import { TerrainManager, getMapMeta } from './terrain';
import { SpatialGrid } from './spatial_grid';
import { FlowField } from './flow_field';
import { Zombie } from './zombie';
import {
  ZombieType,
  WeaponType,
  DifficultyMode,
  BarrelProp,
  WallProp,
  CryoStasisVat,
  CarWreck,
  MapId,
  OperatorId,
  AcidProjectile,
  GameSettings,
} from './types';
import { Bullet } from './bullet';
import { WaveSpawner, DropType } from './spawner';
import { ParticleSystem } from './particles';
import { SoundManager } from './audio';
import { LightingSystem } from './lighting';
import { UIController } from './ui';
import { MetaManager } from './meta';
import { pickRandomPerks, applyPerkToPlayer } from './perks';
import { WEAPON_DEFINITIONS } from './weapons';
import { MathUtils } from './math';
import { GameAssets } from './assets';
import { WebGL2Compositor } from './gl_compositor';
import { ChemistryGrid, CHEM_WATER, CHEM_OIL, CHEM_ACID, CHEM_ICE, SteamShockEvent } from './chemistry';
import { DepthQueue, ParallaxAtmosphere, CampfireProp, TreeProp } from './depth_renderer';
import { WaterReflectionRenderer } from './water_renderer';
import { drawPixelText } from './palette';

export enum GameState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
}

export class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  private dpr: number = 1;
  private viewWidth: number = 800;
  private viewHeight: number = 600;

  state: GameState = GameState.MENU;
  difficulty: DifficultyMode = 'STANDARD';
  selectedMap: MapId = 'SECTOR_04';
  selectedOperator: OperatorId = 'VANGUARD';
  lastTime: number = 0;

  meta: MetaManager;
  camera: Camera;
  input: InputManager;
  terrain: TerrainManager;
  flowField: FlowField;
  zombieGrid: SpatialGrid<Zombie>;
  spawner: WaveSpawner;
  particles: ParticleSystem;
  sound: SoundManager;
  lighting: LightingSystem;
  ui: UIController;
  assets: GameAssets;
  glCompositor: WebGL2Compositor;
  chemistry: ChemistryGrid;
  depthQueue: DepthQueue = new DepthQueue();
  parallax: ParallaxAtmosphere = new ParallaxAtmosphere();
  waterRenderer: WaterReflectionRenderer = new WaterReflectionRenderer(480, 270);

  player: Player;
  zombies: Zombie[] = [];
  bullets: Bullet[] = [];
  acidProjectiles: AcidProjectile[] = [];
  private nextAcidId: number = 1;

  score: number = 0;
  totalKills: number = 0;
  bioShardsEarnedRun: number = 0;
  combo: number = 1;
  comboTimer: number = 0;
  comboMaxTime: number = 3.5;

  private hitmarkerTimer: number = 0;
  private hitmarkerKill: boolean = false;
  private minimapTick: number = 0;
  private flameSoundTick: number = 0;
  private minigunSoundTick: number = 0;
  private shakeScale: number = 1.0;

  private hitStopTimer: number = 0;
  private playerChemTick: number = 0;
  private zombieChemTick: number = 0;
  private laserGateTick: number = 0;
  private trainPlayerInvuln: number = 0;
  private acidStormTick: number = 0;
  private runClock: number = 0;

  // Performance telemetry & zero-GC scratch buffers
  private fpsFrames: number = 0;
  private fpsAccum: number = 0;
  currentFps: number = 60;
  private frameTick: number = 0;
  private scratchNeighbors: Zombie[] = [];
  private scratchQuery: Zombie[] = [];
  private playerPosScratch = { x: 0, y: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not get 2D context');
    this.ctx = context;

    this.meta = new MetaManager();
    this.terrain = new TerrainManager(this.selectedMap);
    this.flowField = new FlowField(this.terrain.worldWidth, this.terrain.worldHeight);
    this.camera = new Camera(window.innerWidth, window.innerHeight);
    this.particles = new ParticleSystem();
    this.sound = new SoundManager();
    this.lighting = new LightingSystem();
    this.assets = new GameAssets(() => this.terrain.invalidateFloorCache());
    this.glCompositor = new WebGL2Compositor(document.getElementById('glCanvas') as HTMLCanvasElement);
    this.chemistry = new ChemistryGrid(this.terrain.worldWidth, this.terrain.worldHeight);
    this.chemistry.initBiomeSurfaces(this.selectedMap);
    this.rebuildParallaxFlora();
    this.ui = new UIController(this.canvas);
    this.input = new InputManager(this.canvas, () => this.ui.isAnyModalOpen());
    this.spawner = new WaveSpawner(this.terrain.worldWidth, this.terrain.worldHeight, this.difficulty);
    this.zombieGrid = new SpatialGrid<Zombie>(this.terrain.worldWidth, this.terrain.worldHeight, 100);

    const startX = this.terrain.worldWidth / 2;
    const startY = this.terrain.worldHeight / 2;
    this.player = new Player(startX, startY, this.meta.data, this.selectedOperator);
    this.camera.snapTo(startX, startY);

    this.applySettings(this.meta.data.settings);
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    this.bindUIControls();
    this.syncAllUI();
    this.openMainMenu();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private applySettings(s: GameSettings) {
    this.meta.data.settings = s;
    this.lighting.shadowsEnabled = s.shadowsEnabled;
    this.lighting.weatherEnabled = s.weatherEnabled;
    this.glCompositor?.setEnabled(s.glPostFxEnabled);
    this.sound.bgmEnabled = s.bgmEnabled;
    this.sound.isMuted = s.muted;
    this.shakeScale = s.shakeScale;
    this.ui.setBgmButtonState(s.bgmEnabled);
    this.ui.setMuteButtonState(s.muted);
    this.meta.save();
  }

  private addShake(intensity: number, duration: number) {
    if (this.shakeScale > 0) {
      this.camera.addShake(intensity * this.shakeScale, duration);
    }
  }

  private tryUnlockAchievement(id: string) {
    const ach = this.meta.unlockAchievement(id);
    if (ach) {
      this.sound.playAchievement();
      this.ui.showAchievementToast(ach);
    }
  }

  private openMainMenu() {
    this.state = GameState.MENU;
    this.sound.setMusicIntensity('OFF');
    this.ui.openStartDialog(
      this.meta,
      this.selectedOperator,
      this.selectedMap,
      (opId, mapId, selectedDiff) => {
        this.sound.unlock();
        this.selectedOperator = opId;
        this.selectedMap = mapId;
        this.difficulty = selectedDiff;
        this.startNewRun(opId, mapId, selectedDiff);
      },
      () => {
        this.ui.openLabDialog(this.meta, () => {
          const bioEl = document.getElementById('startBioShards');
          if (bioEl) bioEl.textContent = this.meta.data.bioShards.toLocaleString('en-US');
        });
      },
      () => {
        this.ui.openCodexDialog(this.meta);
      },
      () => {
        this.ui.openSettingsDialog(this.meta.data.settings, (next) => this.applySettings(next));
      }
    );
  }

  private resizeCanvas() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.viewWidth = window.innerWidth;
    this.viewHeight = window.innerHeight;

    this.canvas.width = Math.floor(this.viewWidth * this.dpr);
    this.canvas.height = Math.floor(this.viewHeight * this.dpr);

    this.camera?.resize(this.viewWidth, this.viewHeight);
    const vW = this.camera?.virtualWidth ?? 480;
    const vH = this.camera?.virtualHeight ?? 270;
    this.lighting?.resize(vW, vH);
    this.waterRenderer?.resize(vW, vH);
    this.glCompositor?.resize(this.canvas.width, this.canvas.height, vW, vH);
  }

  private rebuildParallaxFlora() {
    this.parallax.rebuildForMap(this.selectedMap, this.terrain.worldWidth, this.terrain.worldHeight, (x, y) => {
      for (const w of this.terrain.walls) {
        if (x >= w.x - 10 && x <= w.x + w.width + 10 && y >= w.y - 10 && y <= w.y + w.height + 10) return true;
      }
      return false;
    });
  }

  private bindUIControls() {
    this.ui.lightBtn.addEventListener('click', () => {
      this.lighting.enabled = !this.lighting.enabled;
      this.ui.setLightButtonState(this.lighting.enabled);
    });

    this.ui.bgmBtn.addEventListener('click', () => {
      const enabled = this.sound.toggleBgm();
      this.meta.data.settings.bgmEnabled = enabled;
      this.meta.save();
      this.ui.setBgmButtonState(enabled);
    });

    this.ui.muteBtn.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.meta.data.settings.muted = muted;
      this.meta.save();
      this.ui.setMuteButtonState(muted);
    });

    this.ui.settingsBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) {
        this.state = GameState.PAUSED;
        this.input.clearAll();
        this.ui.openSettingsDialog(
          this.meta.data.settings,
          (next) => this.applySettings(next),
          () => {
            if (this.state === GameState.PAUSED) this.state = GameState.PLAYING;
          }
        );
      }
    });

    this.ui.helpBtn.addEventListener('click', () => this.ui.toggleControlsHelp());

    this.ui.pauseBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.openPauseMenu();
    });

    this.ui.skipWaveBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING && this.spawner.isIntermission) {
        if (this.spawner.extractionWindowOpen) {
          this.triggerOverstayProtocol();
        } else {
          this.spawner.skipIntermission();
        }
      }
    });

    this.ui.ultBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.tryUseUltimate();
    });

    this.ui.grenadeBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.tryThrowGrenade();
    });

    this.ui.mineBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.tryPlaceLandmine();
    });

    this.ui.turretBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.tryDeployTurret();
    });

    this.ui.shopBtn.addEventListener('click', () => {
      if (this.state === GameState.PLAYING) this.openArmory();
    });

    document.querySelectorAll('.weapon-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state !== GameState.PLAYING) return;
        const slotStr = btn.getAttribute('data-slot');
        const idx = slotStr ? parseInt(slotStr, 10) : -1;
        if (idx >= 0) {
          if (this.player.weapons[idx]?.isUnlocked) {
            if (this.player.switchWeapon(idx)) this.sound.playReload();
          } else {
            this.openArmory();
          }
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && this.ui.isArmoryOpen()) {
        e.preventDefault();
        this.ui.closeArmoryDialog();
      }
    });
  }

  startNewRun(
    opId: OperatorId = this.selectedOperator,
    mapId: MapId = this.selectedMap,
    difficulty: DifficultyMode = this.difficulty
  ) {
    this.selectedOperator = opId;
    this.selectedMap = mapId;
    this.difficulty = difficulty;
    this.state = GameState.PLAYING;
    this.terrain.generateMap(mapId);
    this.chemistry.initBiomeSurfaces(mapId);
    this.rebuildParallaxFlora();
    this.glCompositor.clearEffects();
    this.lighting.initWeather(getMapMeta(mapId).weather);
    this.flowField.markDirty();

    const startX = this.terrain.worldWidth / 2;
    const startY = this.terrain.worldHeight / 2;
    this.player = new Player(startX, startY, this.meta.data, opId);
    this.camera.snapTo(startX, startY);

    this.zombies = [];
    this.bullets = [];
    this.acidProjectiles = [];
    this.particles = new ParticleSystem();
    this.spawner = new WaveSpawner(this.terrain.worldWidth, this.terrain.worldHeight, this.difficulty);
    this.spawner.startNextWave();

    this.score = 0;
    this.totalKills = 0;
    this.bioShardsEarnedRun = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.hitmarkerTimer = 0;
    this.hitStopTimer = 0;
    this.playerChemTick = 0;
    this.zombieChemTick = 0;
    this.laserGateTick = 0;
    this.trainPlayerInvuln = 0;
    this.acidStormTick = 0;
    this.runClock = 0;

    this.input.clearAll();
    this.sound.setMusicIntensity('COMBAT');
    this.ui.showEventBanner(`🚀 ${this.player.operator.icon} ${this.player.operator.name.toUpperCase()} — ${getMapMeta(mapId).name}`, 2800);
    this.ui.announce('Wave 1 bắt đầu');
    this.syncAllUI();
  }

  private openPauseMenu() {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.PAUSED;
    this.input.clearAll();
    this.sound.setMusicIntensity('CALM');
    this.ui.openPauseDialog(
      () => {
        if (this.state === GameState.PAUSED) {
          this.state = GameState.PLAYING;
          this.updateMusicState();
        }
      },
      () => {
        this.ui.openSettingsDialog(this.meta.data.settings, (next) => this.applySettings(next));
      },
      () => {
        this.openMainMenu();
      }
    );
  }

  private openArmory() {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.PAUSED;
    this.input.clearAll();
    this.sound.setMusicIntensity('CALM');

    this.ui.openArmoryDialog(
      this.player,
      {
        buyWeapon: (slotIdx) => {
          const w = this.player.weapons[slotIdx];
          if (!w || w.isUnlocked || this.player.cash < w.config.cost) return;
          this.player.cash -= w.config.cost;
          w.isUnlocked = true;
          this.player.switchWeapon(slotIdx);
          this.sound.playPickup();
          this.particles.spawnFloatingText(`MỞ KHÓA: ${w.config.name}`, this.player.x, this.player.y - 34, w.config.color, 15);
          if (slotIdx >= 6) this.tryUnlockAchievement('HEAVY_ARSENAL');
        },
        upgradeWeapon: (slotIdx) => {
          const w = this.player.weapons[slotIdx];
          if (!w || !w.isUnlocked) return;
          const cost = w.getUpgradeCost();
          if (this.player.cash < cost || !w.upgrade()) return;
          this.player.cash -= cost;
          this.sound.playPickup();
          this.particles.spawnFloatingText(`${w.config.shortName} LV.${w.upgradeLevel}!`, this.player.x, this.player.y - 34, '#38bdf8', 15);
        },
        buyAmmo: (slotIdx) => {
          const w = this.player.weapons[slotIdx];
          if (!w || !w.isUnlocked || this.player.cash < w.config.ammoPackCost) return;
          this.player.cash -= w.config.ammoPackCost;
          w.addReserveAmmo(w.config.ammoPackAmount);
          this.sound.playReload();
        },
        buyArmor: () => {
          if (this.player.cash < 65 || this.player.armor >= this.player.maxArmor) return;
          this.player.cash -= 65;
          this.player.restoreArmor(50);
          this.sound.playPickup();
        },
        buyMine: () => {
          if (this.player.cash < 40) return;
          this.player.cash -= 40;
          this.player.landmines += 1;
          this.sound.playMinePlace();
        },
        buyTurret: () => {
          if (this.player.cash < 120) return;
          this.player.cash -= 120;
          this.player.turrets += 1;
          this.sound.playPickup();
        },
        buyGrenadePack: () => {
          if (this.player.cash < 35 || this.player.grenades >= this.player.maxGrenades) return;
          this.player.cash -= 35;
          this.player.grenades += 1;
          this.sound.playReload();
        },
        buyMedkit: () => {
          if (this.player.cash < 50 || this.player.health >= this.player.maxHealth) return;
          this.player.cash -= 50;
          this.player.heal(55);
          this.sound.playPickup();
        },
      },
      () => {
        if (this.state === GameState.PAUSED) {
          this.state = GameState.PLAYING;
          this.updateMusicState();
        }
        this.syncAllUI();
      }
    );
  }

  private openPerkDraft() {
    this.state = GameState.PAUSED;
    this.input.clearAll();
    this.sound.setMusicIntensity('CALM');
    const choices = pickRandomPerks(3);
    this.ui.openPerkDialog(choices, (perkId) => {
      applyPerkToPlayer(this.player, perkId);
      this.sound.playPickup();
      this.terrain.respawnBarrels(7);
      // Vanguard regenerates 25 Armor between waves
      if (this.player.operator.id === 'VANGUARD') {
        this.player.restoreArmor(25);
      }
      this.particles.spawnFloatingText('NÂNG CẤP HOÀN TẤT!', this.player.x, this.player.y - 36, '#4ade80', 16);
      this.state = GameState.PLAYING;
      this.updateMusicState();
      this.syncAllUI();
    });
  }

  private updateMusicState() {
    if (this.state !== GameState.PLAYING) {
      this.sound.setMusicIntensity(this.state === GameState.PAUSED ? 'CALM' : 'OFF');
      return;
    }
    if (this.spawner.isIntermission) {
      this.sound.setMusicIntensity('CALM');
    } else if (this.getActiveBoss() !== null) {
      this.sound.setMusicIntensity('BOSS');
    } else {
      this.sound.setMusicIntensity('COMBAT');
    }
  }

  private getActiveBoss(): Zombie | null {
    for (const z of this.zombies) {
      if (!z.isDead && z.type === ZombieType.BOSS) return z;
    }
    return null;
  }

  private loop(currentTime: number) {
    const rawDt = Math.max(0.0001, (currentTime - this.lastTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    this.lastTime = currentTime;
    this.frameTick++;

    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.25) {
      this.currentFps = Math.max(1, Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.state === GameState.PLAYING) {
      this.glCompositor.update(dt, this.player.bulletTimeTimer > 0);
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        this.updatePlaying(dt);
      }
    } else if (this.state === GameState.GAME_OVER) {
      this.glCompositor.update(dt, false);
      this.particles.update(dt);
      this.lighting.update(dt, this.camera.virtualWidth, this.camera.virtualHeight);
      this.camera.update(dt);
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  private completeExtractionVictory() {
    this.state = GameState.GAME_OVER;
    this.input.clearAll();
    this.sound.setMusicIntensity('OFF');

    const waveBonus = this.spawner.currentWave * 5 + this.spawner.overstayTier * 15;
    const diffBonus = this.difficulty === 'NIGHTMARE' ? 1.75 : this.difficulty === 'HARDCORE' ? 1.35 : 1.0;
    const totalBio = Math.round((this.bioShardsEarnedRun + waveBonus) * diffBonus);
    const isNewRecord = this.meta.recordRunEnd(this.score, this.spawner.currentWave, this.totalKills, totalBio);

    this.sound.playPickup();
    this.syncAllUI();
    this.ui.openGameOverDialog(
      {
        wave: this.spawner.currentWave,
        kills: this.totalKills,
        score: this.score,
        bioEarned: totalBio,
        isNewRecord,
        isVictory: true,
      },
      () => this.startNewRun(this.selectedOperator, this.selectedMap, this.difficulty),
      () => this.ui.openLabDialog(this.meta),
      () => this.openMainMenu()
    );
  }

  private triggerOverstayProtocol() {
    const mut = this.spawner.skipExtraction();
    this.sound.playBossRoar();
    this.glCompositor.triggerImpulse(0.5);
    this.updateMusicState();
    this.ui.showEventBanner(`☣️ ${this.spawner.getMutatorLabel()} — WAVE ${this.spawner.currentWave}!`, 3600);
    if (mut === 'CRYO_BLACKOUT') {
      this.chemistry.paintDisc(this.player.x, this.player.y, 240, CHEM_ICE, 12);
    }
  }

  private updatePlaying(dt: number) {
    if (this.player.isDead) {
      this.state = GameState.GAME_OVER;
      this.input.clearAll();
      this.sound.setMusicIntensity('OFF');

      const waveBonus = this.spawner.currentWave * 3;
      const diffBonus = this.difficulty === 'NIGHTMARE' ? 1.75 : this.difficulty === 'HARDCORE' ? 1.35 : 1.0;
      const totalBio = Math.round((this.bioShardsEarnedRun + waveBonus) * diffBonus);
      const isNewRecord = this.meta.recordRunEnd(this.score, this.spawner.currentWave, this.totalKills, totalBio);
      if (this.meta.data.totalKillsAllTime >= 500) {
        this.tryUnlockAchievement('SLAYER_500');
      }

      this.addShake(16, 0.55);
      this.sound.playExplosion();
      this.particles.spawnBloodSpurt(this.player.x, this.player.y, 0, 32);
      this.syncAllUI();

      this.ui.openGameOverDialog(
        {
          wave: this.spawner.currentWave,
          kills: this.totalKills,
          score: this.score,
          bioEarned: totalBio,
          isNewRecord,
        },
        () => this.startNewRun(this.selectedOperator, this.selectedMap, this.difficulty),
        () => this.ui.openLabDialog(this.meta),
        () => this.openMainMenu()
      );
      return;
    }

    if (this.hitmarkerTimer > 0) this.hitmarkerTimer -= dt;
    if (this.flameSoundTick > 0) this.flameSoundTick -= dt;
    if (this.minigunSoundTick > 0) this.minigunSoundTick -= dt;

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.player.isOverdrive = false;
      }
    }

    // Bullet Time slows enemies & enemy projectiles by 65%, while player acts at full speed!
    const worldDt = this.player.bulletTimeTimer > 0 ? dt * 0.35 : dt;
    this.runClock += dt;
    if (this.trainPlayerInvuln > 0) this.trainPlayerInvuln = Math.max(0, this.trainPlayerInvuln - dt);

    if (this.spawner.extractionWindowOpen && this.spawner.extractionBeacon) {
      if (this.input.isInteractHeld()) {
        if (this.spawner.holdExtractionBeacon(dt, { x: this.player.x, y: this.player.y })) {
          this.completeExtractionVictory();
          return;
        }
      } else {
        this.spawner.holdExtractionBeacon(dt, { x: -9999, y: -9999 });
      }
    }

    this.terrain.update(dt);
    const trainEv = this.terrain.updateSubwayTrain(worldDt);
    if (trainEv === 'WARNING_STARTED') {
      this.sound.playTrainHorn();
      this.ui.showEventBanner('⚠️ TÀU TỐC HÀNH SẮP LAO QUA RAY TRÊN — TRÁNH RA NGAY!', 3800);
    } else if (trainEv === 'ARRIVED') {
      this.sound.playTrainHorn();
      this.addShake(9, 0.5);
    }
    this.updateSubwayTrainCollisions();
    this.updateCarWrecks();
    this.updateLaserGates(worldDt);

    const steamEvents: SteamShockEvent[] = [];
    this.chemistry.update(worldDt, steamEvents);
    if (steamEvents.length > 0) {
      this.sound.playThermalShock();
      for (let s = 0; s < Math.min(2, steamEvents.length); s++) {
        const ev = steamEvents[s];
        this.triggerExplosion(ev.x, ev.y, 120, 140, false, false, false);
        this.particles.spawnFloatingText('💨 THERMAL SHOCK!', ev.x, ev.y - 18, '#e0f2fe', 13);
      }
    }

    if (this.spawner.activeMutator === 'ACID_STORM') {
      this.acidStormTick += worldDt;
      if (this.acidStormTick >= 3.4) {
        this.acidStormTick = 0;
        const ax = MathUtils.clamp(this.player.x + MathUtils.randomRange(-340, 340), 120, this.terrain.worldWidth - 120);
        const ay = MathUtils.clamp(this.player.y + MathUtils.randomRange(-280, 280), 120, this.terrain.worldHeight - 120);
        this.chemistry.paintDisc(ax, ay, 88, CHEM_ACID, 8.5);
      }
    }

    this.updateOrbitalStrikes(dt);
    this.updateThrownGrenades(dt);
    this.updateAcidProjectiles(worldDt);
    this.updateUplinkZones(dt);

    this.handleInput(dt);

    const pChem = this.chemistry.sampleAt(this.player.x, this.player.y);
    this.player.slippingOnIce = pChem.slippery;
    this.player.speedMultiplier = Math.min(this.terrain.getMudSlowFactor(this.player.x, this.player.y), pChem.speedMult);
    this.player.update(dt, () => this.terrain.resolveCollisions(this.player, true));
    this.terrain.resolveCollisions(this.player, true);

    this.playerChemTick += dt;
    if (this.playerChemTick >= 0.35) {
      this.playerChemTick = 0;
      if (pChem.onFire && !this.player.modifiers.fireImmune) {
        if (this.player.takeDamage(6)) {
          this.particles.spawnFloatingText('-6 🔥', this.player.x, this.player.y - 24, '#f97316', 11);
        }
      } else if (pChem.surface === CHEM_ACID) {
        if (this.player.takeDamage(5)) {
          this.particles.spawnFloatingText('-5 ACID', this.player.x, this.player.y - 24, '#a3e635', 11);
        }
      }
    }
    if (pChem.trailColor && this.player.isMoving && Math.random() < 0.16) {
      this.particles.particles.push({
        x: this.player.x + (Math.random() - 0.5) * 10,
        y: this.player.y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 28,
        vy: (Math.random() - 0.5) * 28,
        radius: 2.2,
        color: pChem.trailColor,
        alpha: 0.75,
        decay: 2.2,
        isDead: false,
      });
    }

    this.camera.setTarget(
      this.player.x,
      this.player.y,
      this.input.hasMouseMoved ? this.input.mouseX : undefined,
      this.input.hasMouseMoved ? this.input.mouseY : undefined
    );
    // Lock exact 1:1 integer zoom so 480x270 virtual pixels never introduce mixels
    this.camera.targetZoom = 1.0;
    this.camera.update(dt);

    if (this.input.hasMouseMoved) {
      const mouseWorld = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
      this.player.aimAngle = MathUtils.angle(this.player.x, this.player.y, mouseWorld.x, mouseWorld.y);
    }

    const prevWave = this.spawner.currentWave;
    this.spawner.update(
      worldDt,
      this.zombies.length,
      { x: this.player.x, y: this.player.y },
      (newZombie) => {
        this.zombies.push(newZombie);
        if (newZombie.type === ZombieType.BOSS) {
          this.sound.playBossRoar();
          this.addShake(12, 0.5);
          this.ui.showEventBanner(`⚠️ BOSS XUẤT HIỆN: ${newZombie.getDisplayName()}!`, 4200);
          this.updateMusicState();
        } else if (Math.random() < 0.2) {
          this.sound.playZombieGroan();
        }
      },
      () => {
        this.terrain.spawnSupplyCrate({ x: this.player.x, y: this.player.y });
        this.sound.playPickup();
        this.ui.showEventBanner('📦 TIẾP TẾ HẠ CÁNH — THEO MŨI TÊN VÀNG!', 3600);
      },
      () => {
        this.terrain.spawnUplinkZone({ x: this.player.x, y: this.player.y });
        this.sound.playPickup();
        this.ui.showEventBanner('📡 TÍN HIỆU BLACKBOX UPLINK — ĐỨNG TRONG VÙNG XANH ĐỂ NHẬN $180 + 8🧬!', 4200);
      }
    );

    if (this.spawner.currentWave > prevWave) {
      this.updateMusicState();
      this.ui.showEventBanner(`⚔️ WAVE ${this.spawner.currentWave} BẮT ĐẦU!`, 2600);
    }

    if (this.spawner.justFinishedWave) {
      this.spawner.justFinishedWave = false;
      if (this.spawner.currentWave >= 5) this.tryUnlockAchievement('WAVE_5');
      if (this.spawner.currentWave >= 10) this.tryUnlockAchievement('WAVE_10');
      if (this.spawner.extractionWindowOpen) {
        this.ui.showEventBanner('🚁 BOSS ĐÃ HẠ! GIỮ [E] TẠI BEACON ĐỂ RÚT QUÂN HOẶC [Enter] OVERSTAY!', 5500);
        return;
      }
      this.openPerkDraft();
      return;
    }

    this.flowField.update(
      this.player.x,
      this.player.y,
      this.terrain.walls,
      this.terrain.barricades,
      this.terrain.mudPits,
      this.terrain.blastDoors,
      this.terrain.carWrecks
    );

    this.zombieGrid.clear();
    for (const z of this.zombies) {
      if (!z.isDead) this.zombieGrid.insert(z);
    }

    const zombieDt = this.spawner.activeMutator === 'HYPER_ADRENALINE' ? worldDt * 1.28 : worldDt;
    this.updateZombies(zombieDt);
    this.updateTurrets();
    this.updateLandmines();
    this.updateFireZones();
    this.updateAcidPools();

    this.updateBullets(dt);
    this.updateDrops();
    this.updateSupplyCrates();

    this.particles.update(dt);
    this.lighting.update(dt, this.camera.virtualWidth, this.camera.virtualHeight);

    this.syncAllUI();
    this.minimapTick += dt;
    const minimapInterval = this.zombies.length > 40 ? 0.1 : 0.05;
    if (this.minimapTick >= minimapInterval) {
      this.minimapTick = 0;
      this.ui.renderMinimap(this.terrain, this.player, this.zombies, this.spawner.itemDrops, this.spawner.extractionBeacon);
    }
  }

  private syncAllUI() {
    this.ui.syncHUD(
      this.player,
      this.terrain,
      this.spawner,
      this.zombies.length,
      this.getActiveBoss(),
      this.score,
      this.meta.data.highScore,
      this.combo,
      this.bioShardsEarnedRun,
      this.currentFps
    );
  }

  private handleInput(dt: number) {
    if (this.input.consumePauseToggle()) {
      this.openPauseMenu();
      return;
    }

    if (this.input.consumeShopToggle()) {
      this.openArmory();
      return;
    }

    if (this.input.consumeControlsToggle()) this.ui.toggleControlsHelp();
    if (this.input.consumeSkipIntermission() && this.spawner.isIntermission) {
      if (this.spawner.extractionWindowOpen) {
        this.triggerOverstayProtocol();
      } else {
        this.spawner.skipIntermission();
      }
    }

    const moveDir = this.input.getMovementVector();
    this.player.move(moveDir, dt);

    if (this.input.consumeDash() && this.player.triggerDash(moveDir)) {
      this.addShake(4, 0.14);
    }

    if (this.input.consumeUltimate()) this.tryUseUltimate();
    if (this.input.consumeGrenade()) this.tryThrowGrenade();
    if (this.input.consumeMine()) this.tryPlaceLandmine();
    if (this.input.consumeTurret()) this.tryDeployTurret();
    if (this.input.consumeInteract()) this.tryContextInteract();
    if (this.input.consumeExecute()) this.tryGloryExecution();

    const reqWeapon = this.input.consumeWeaponSwitch();
    if (reqWeapon !== null) {
      if (this.player.switchWeapon(reqWeapon)) {
        this.sound.playReload();
        this.particles.spawnFloatingText(
          this.player.activeWeapon.config.name,
          this.player.x,
          this.player.y - 32,
          this.player.activeWeapon.config.color,
          13
        );
      } else if (this.player.weapons[reqWeapon] && !this.player.weapons[reqWeapon].isUnlocked) {
        this.particles.spawnFloatingText('Mở khóa ở Armory [B]!', this.player.x, this.player.y - 32, '#94a3b8', 12);
      }
    }

    const cycle = this.input.consumeWeaponCycle();
    if (cycle !== 0 && this.player.cycleWeapon(cycle)) this.sound.playReload();

    if (this.input.consumeReload()) {
      const ar = this.player.activeWeapon.tryActiveReload();
      if (ar === 'SUCCESS') {
        this.sound.playActiveReloadSuccess();
        this.particles.spawnFloatingText('⚡ ACTIVE RELOAD! (+35% DMG)', this.player.x, this.player.y - 32, '#2de2e6', 14);
        this.glCompositor.triggerImpulse(0.28);
      } else if (ar === 'FAIL') {
        this.sound.playActiveReloadJam();
        this.particles.spawnFloatingText('KẸT ĐẠN! (+0.25s)', this.player.x, this.player.y - 32, '#ef4444', 13);
      } else if (this.player.reload()) {
        this.sound.playReload();
      }
    }

    if (this.input.isMouseDown) {
      const shot = this.player.shoot();
      if (shot) {
        if (shot.isRailgunShot) {
          this.fireRailgunBeam(shot.barrelPos.x, shot.barrelPos.y, this.player.aimAngle, shot.damage, shot.isCrit, shot.isAwakened);
        } else if (shot.bullets.length > 0) {
          for (const b of shot.bullets) this.bullets.push(b);

          const wType = this.player.activeWeapon.config.type;
          if (wType === WeaponType.PISTOL) {
            this.sound.playPistol();
            this.addShake(2, 0.08);
            this.particles.spawnShellCasing(this.player.x, this.player.y, this.player.aimAngle, '#facc15');
          } else if (wType === WeaponType.SHOTGUN) {
            this.sound.playShotgun();
            this.addShake(6.5, 0.16);
            this.camera.applyRecoil(this.player.aimAngle, 9);
            this.particles.spawnShellCasing(this.player.x, this.player.y, this.player.aimAngle, '#ef4444');
          } else if (wType === WeaponType.RIFLE) {
            this.sound.playRifle();
            this.addShake(2.8, 0.08);
            this.particles.spawnShellCasing(this.player.x, this.player.y, this.player.aimAngle, '#eab308');
          } else if (wType === WeaponType.GRENADE_LAUNCHER) {
            this.sound.playGrenadeThump();
            this.addShake(8, 0.2);
          } else if (wType === WeaponType.FLAMETHROWER) {
            if (this.flameSoundTick <= 0) {
              this.flameSoundTick = 0.08;
              this.sound.playFlame();
            }
            this.addShake(1.2, 0.06);
          } else if (wType === WeaponType.TESLA_CANNON) {
            this.sound.playTeslaZap();
            this.addShake(4.2, 0.11);
          } else if (wType === WeaponType.MINIGUN) {
            if (this.minigunSoundTick <= 0) {
              this.minigunSoundTick = 0.06;
              this.sound.playMinigun();
            }
            this.addShake(3.2, 0.08);
            this.particles.spawnShellCasing(this.player.x, this.player.y, this.player.aimAngle, '#facc15');
          }
        }
      }
    }
  }

  private fireRailgunBeam(
    startX: number,
    startY: number,
    angle: number,
    damage: number,
    isCrit: boolean,
    isAwakened: boolean = false
  ) {
    this.sound.playRailgun();
    this.addShake(10, 0.22);
    this.camera.applyRecoil(angle, 13);
    this.lighting.addFlash(startX, startY, 260);
    this.glCompositor.triggerImpulse(0.32);

    const maxRange = 1350;
    let endX = startX + Math.cos(angle) * maxRange;
    let endY = startY + Math.sin(angle) * maxRange;
    let minWallT = 1.0;

    for (const wall of this.terrain.walls) {
      const hit = MathUtils.segmentIntersectsRect(startX, startY, endX, endY, wall.x, wall.y, wall.width, wall.height);
      if (hit && hit.t < minWallT) {
        minWallT = hit.t;
        endX = hit.x;
        endY = hit.y;
      }
    }

    // Trigger barrels & cryo vats along beam
    for (const b of this.terrain.barrels) {
      if (!b.isExploded && MathUtils.segmentIntersectsCircle(startX, startY, endX, endY, b.x, b.y, b.radius + 8)) {
        b.health = 0;
        this.detonateBarrel(b);
      }
    }
    for (const v of this.terrain.cryoVats) {
      if (!v.isShattered && MathUtils.segmentIntersectsCircle(startX, startY, endX, endY, v.x, v.y, v.radius + 8)) {
        this.shatterCryoVat(v);
      }
    }

    // Pierce EVERY zombie along the beam line!
    let firstHit: Zombie | null = null;
    for (const z of this.zombies) {
      if (z.isDead) continue;
      if (MathUtils.segmentIntersectsCircle(startX, startY, endX, endY, z.x, z.y, z.radius + 8)) {
        if (!firstHit) firstHit = z;
        z.takeDamage(damage, angle, 360);
        this.particles.spawnBloodSpurt(z.x, z.y, angle, 12, z.type === ZombieType.EXPLODER || z.type === ZombieType.SPITTER);
        this.particles.spawnFloatingText(
          isCrit ? `RAIL CRIT -${damage}!` : `-${damage}`,
          z.x,
          z.y - 16,
          '#f0abfc',
          isCrit ? 15 : 13
        );
        this.hitmarkerTimer = 0.14;
        this.hitmarkerKill = z.isDead;
        if (z.isDead) this.onZombieKilled(z);
      }
    }

    // Lv.5 Awakening: Void Prism refracts 2 secondary beams from first target
    if (isAwakened && firstHit) {
      let prisms = 0;
      for (const z2 of this.zombies) {
        if (z2.isDead || z2.id === firstHit.id) continue;
        if (MathUtils.distance(firstHit.x, firstHit.y, z2.x, z2.y) <= 340) {
          const splitDmg = Math.round(damage * 0.55);
          z2.takeDamage(splitDmg, MathUtils.angle(firstHit.x, firstHit.y, z2.x, z2.y), 180);
          this.particles.spawnBeam(firstHit.x, firstHit.y, z2.x, z2.y, '#2de2e6', 5);
          this.particles.spawnFloatingText(`PRISM -${splitDmg}`, z2.x, z2.y - 14, '#2de2e6', 12);
          if (z2.isDead) this.onZombieKilled(z2);
          if (++prisms >= 2) break;
        }
      }
    }

    this.particles.spawnBeam(startX, startY, endX, endY, isCrit ? '#fde047' : '#e879f9', isCrit ? 11 : 8);
  }

  private tryUseUltimate() {
    if (this.player.ultimateCooldownTimer > 0) {
      this.particles.spawnFloatingText(`Đang hồi (${Math.ceil(this.player.ultimateCooldownTimer)}s)`, this.player.x, this.player.y - 30, '#94a3b8', 12);
      return;
    }

    const op = this.player.operator;
    this.player.ultimateCooldownTimer = op.ultimateCooldown;

    if (op.id === 'VANGUARD') {
      const target = this.input.hasMouseMoved
        ? this.camera.screenToWorld(this.input.mouseX, this.input.mouseY)
        : { x: this.player.x + Math.cos(this.player.aimAngle) * 200, y: this.player.y + Math.sin(this.player.aimAngle) * 200 };
      this.ui.showEventBanner('🚀 ORBITAL AIRSTRIKE INCOMING!', 2400);
      this.sound.playGrenadeThump();
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const ox = target.x + (i === 0 ? 0 : Math.cos(ang) * 95);
        const oy = target.y + (i === 0 ? 0 : Math.sin(ang) * 95);
        this.terrain.addOrbitalStrike(ox, oy, 0.8 + i * 0.35, 520, 185);
      }
    } else if (op.id === 'TECHNICIAN') {
      this.ui.showEventBanner('⚡ EMP OVERLOAD!', 2200);
      this.sound.playTeslaZap();
      this.addShake(11, 0.3);
      this.lighting.addFlash(this.player.x, this.player.y, 440);
      this.particles.spawnCryoBurst(this.player.x, this.player.y, 360);
      const targets = this.zombieGrid.query(this.player.x, this.player.y, 380);
      for (const z of targets) {
        if (z.isDead) continue;
        if (MathUtils.distance(this.player.x, this.player.y, z.x, z.y) <= 380) {
          this.particles.spawnLightningArc(this.player.x, this.player.y, z.x, z.y, '#22d3ee');
          z.applyStun(2.8);
          z.takeDamage(210, MathUtils.angle(this.player.x, this.player.y, z.x, z.y), 250);
          if (z.isDead) this.onZombieKilled(z);
        }
      }
    } else if (op.id === 'PYRO') {
      this.ui.showEventBanner('🔥 NAPALM INFERNO RING!', 2400);
      this.sound.playExplosion();
      this.addShake(11, 0.3);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const fx = this.player.x + Math.cos(a) * 125;
        const fy = this.player.y + Math.sin(a) * 125;
        this.terrain.addFireZone(fx, fy, 105, 7.0, 68);
        this.particles.spawnExplosion(fx, fy, 95, false);
      }
    } else {
      // PHANTOM: Bullet Time Matrix
      this.ui.showEventBanner('🎯 BULLET TIME: THỜI GIAN CHẬM LẠI!', 2600);
      this.sound.playBulletTime();
      this.player.bulletTimeTimer = 4.5;
    }
  }

  private tryThrowGrenade() {
    if (this.player.grenades <= 0) {
      this.particles.spawnFloatingText('Hết Lựu đạn (tự hồi)', this.player.x, this.player.y - 28, '#f87171', 12);
      return;
    }
    this.player.grenades--;
    const target = this.input.hasMouseMoved
      ? this.camera.screenToWorld(this.input.mouseX, this.input.mouseY)
      : {
          x: this.player.x + Math.cos(this.player.aimAngle) * 240,
          y: this.player.y + Math.sin(this.player.aimAngle) * 240,
        };
    const g = this.terrain.addThrownGrenade(
      this.player.x,
      this.player.y,
      target.x,
      target.y,
      Math.round(320 * this.player.modifiers.damageMult)
    );
    g.explosionRadius *= this.player.modifiers.explosionScale;
    this.sound.playGrenadeThump();
  }

  private tryPlaceLandmine() {
    if (this.player.landmines <= 0) {
      this.particles.spawnFloatingText('Hết Mìn! Mua ở [B] Armory', this.player.x, this.player.y - 28, '#f87171', 12);
      return;
    }
    this.player.landmines--;
    this.terrain.addLandmine(this.player.x, this.player.y);
    this.sound.playMinePlace();
    this.particles.spawnFloatingText('ĐÃ ĐẶT MÌN!', this.player.x, this.player.y - 28, '#fbbf24', 13);
  }

  private tryDeployTurret() {
    if (this.player.turrets <= 0) {
      this.particles.spawnFloatingText('Hết Tháp pháo! Mua ở [B]', this.player.x, this.player.y - 28, '#f87171', 12);
      return;
    }
    this.player.turrets--;
    this.terrain.addTurret(this.player.x, this.player.y, this.player.modifiers.turretPowerMult);
    this.sound.playMinePlace();
    this.particles.spawnFloatingText('THÁP PHÁO HOẠT ĐỘNG!', this.player.x, this.player.y - 30, '#38bdf8', 13);
  }

  private tryGloryExecution() {
    if (this.player.isDead || this.player.isExecuting) return;

    let best: Zombie | null = null;
    let bestScore = Infinity;
    for (const z of this.zombies) {
      if (!z.canExecute()) continue;
      const dist = MathUtils.distance(this.player.x, this.player.y, z.x, z.y);
      if (dist > 225) continue;
      const ang = MathUtils.angle(this.player.x, this.player.y, z.x, z.y);
      let diff = Math.abs(ang - this.player.aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const rank = dist + diff * 110;
      if (rank < bestScore) {
        bestScore = rank;
        best = z;
      }
    }

    if (!best) return;

    const killAngle = MathUtils.angle(this.player.x, this.player.y, best.x, best.y);
    this.player.triggerExecute(best.x, best.y);
    best.takeDamage(99999, killAngle, 580);
    this.hitStopTimer = 0.042;
    this.sound.playGloryExecute();
    this.glCompositor.triggerImpulse(0.48);
    const scr = this.camera.worldToScreen(best.x, best.y);
    this.glCompositor.addShockwave(scr.x, scr.y, 170, 0.85, 0.34);

    this.player.restoreArmor(20);
    this.player.activeWeapon.instantRefillMag(true);
    this.onZombieKilled(best);
    this.particles.spawnFloatingText('⚔️ EXECUTION! +20 GIÁP · NẠP ĐẠN!', best.x, best.y - 34, '#ffb800', 14);
  }

  private shatterCryoVat(vat: { x: number; y: number; radius: number; health: number; isShattered: boolean }) {
    if (vat.isShattered) return;
    vat.isShattered = true;
    vat.health = 0;
    this.sound.playCryoShatter();
    this.addShake(9, 0.25);
    this.particles.spawnCryoBurst(vat.x, vat.y, 175);
    const scr = this.camera.worldToScreen(vat.x, vat.y);
    this.glCompositor.addShockwave(scr.x, scr.y, 185, 0.75, 0.36);

    this.chemistry.paintDisc(vat.x, vat.y, 150, CHEM_WATER, 15);
    const steam: SteamShockEvent[] = [];
    this.chemistry.freezeAt(vat.x, vat.y, 160, steam);
    if (steam.length > 0) this.sound.playThermalShock();

    const nearby = this.zombieGrid.query(vat.x, vat.y, 175);
    for (const z of nearby) {
      if (z.isDead) continue;
      if (MathUtils.distance(vat.x, vat.y, z.x, z.y) <= 175) {
        z.applyFreeze(5.2);
        z.takeDamage(95, MathUtils.angle(vat.x, vat.y, z.x, z.y), 190);
        this.particles.spawnFloatingText('❄️ FROZEN!', z.x, z.y - 16, '#7dd3fc', 12);
        if (z.isDead) this.onZombieKilled(z);
      }
    }
  }

  private updateSubwayTrainCollisions() {
    const tr = this.terrain.subwayTrain;
    if (!tr.enabled || !tr.active) return;

    const minX = tr.trainX;
    const maxX = tr.trainX + tr.trainWidth;
    const minY = tr.trainY - tr.trainHeight * 0.5;
    const maxY = tr.trainY + tr.trainHeight * 0.5;
    const crushAngle = tr.direction === 1 ? 0 : Math.PI;

    for (const z of this.zombies) {
      if (z.isDead) continue;
      if (z.x + z.radius > minX && z.x - z.radius < maxX && z.y + z.radius > minY && z.y - z.radius < maxY) {
        z.takeDamage(99999, crushAngle, 800);
        this.onZombieKilled(z);
      }
    }

    if (
      this.trainPlayerInvuln <= 0 &&
      this.player.x + this.player.radius > minX &&
      this.player.x - this.player.radius < maxX &&
      this.player.y + this.player.radius > minY &&
      this.player.y - this.player.radius < maxY
    ) {
      this.trainPlayerInvuln = 0.9;
      this.player.y += this.player.y < tr.trainY ? -62 : 62;
      this.terrain.resolveCollisions(this.player, true);
      if (this.player.takeDamage(45)) {
        this.sound.playExplosion();
        this.addShake(15, 0.4);
        this.glCompositor.triggerImpulse(0.95);
        const scr = this.camera.worldToScreen(this.player.x, this.player.y);
        this.glCompositor.addShockwave(scr.x, scr.y, 240, 1.0, 0.42);
        this.particles.spawnFloatingText('-45 TÀU ĐÂM!', this.player.x, this.player.y - 28, '#ef4444', 16);
      }
    }
  }

  private updateCarWrecks() {
    for (const car of this.terrain.carWrecks) {
      if (car.triggered && !car.exploded && car.alarmTimer <= 0) {
        car.exploded = true;
        const cx = car.x + car.width * 0.5;
        const cy = car.y + car.height * 0.5;
        this.triggerExplosion(cx, cy, 240, 440, false, true, true, false);
        this.chemistry.paintDisc(cx, cy, 130, CHEM_OIL, 14);
        this.chemistry.igniteAt(cx, cy, 135, 5.5);
      }
    }
  }

  private updateLaserGates(dt: number) {
    this.laserGateTick += dt;
    if (this.laserGateTick < 0.16) return;
    this.laserGateTick = 0;

    for (const g of this.terrain.laserGates) {
      if (g.activeTimer <= 0) continue;
      for (const z of this.zombies) {
        if (z.isDead) continue;
        if (
          z.x + z.radius >= g.x &&
          z.x - z.radius <= g.x + g.width &&
          z.y + z.radius >= g.y &&
          z.y - z.radius <= g.y + g.height
        ) {
          z.isBurning = true;
          z.burnFlashTimer = 0.4;
          z.applyStun(0.25);
          z.takeDamage(48, Math.random() * Math.PI * 2, 160);
          this.particles.spawnFloatingText('⚡48', z.x, z.y - 16, '#e879f9', 12);
          if (z.isDead) this.onZombieKilled(z);
        }
      }
    }
  }

  private tryContextInteract() {
    const pylon = this.terrain.findNearestShockPylon(this.player.x, this.player.y, 95);
    if (pylon) {
      if (pylon.cooldown > 0) {
        this.particles.spawnFloatingText(`Đang sạc (${Math.ceil(pylon.cooldown)}s)`, pylon.x, pylon.y - 26, '#94a3b8', 12);
        return;
      }
      if (this.player.cash < pylon.cost) {
        this.particles.spawnFloatingText(`Cần $${pylon.cost}!`, pylon.x, pylon.y - 26, '#f87171', 12);
        return;
      }
      this.player.cash -= pylon.cost;
      pylon.cooldown = pylon.maxCooldown;
      pylon.flashTimer = 0.25;
      this.sound.playTeslaZap();
      this.addShake(9, 0.25);
      this.lighting.addFlash(pylon.x, pylon.y, pylon.shockRadius * 1.6);
      this.chemistry.electrifyAt(pylon.x, pylon.y, 130, 1.8);
      const scr = this.camera.worldToScreen(pylon.x, pylon.y);
      this.glCompositor.addShockwave(scr.x, scr.y, 240, 0.8, 0.36);

      const shocked = this.zombieGrid.query(pylon.x, pylon.y, pylon.shockRadius);
      let killedByPylon = false;
      for (const z of shocked) {
        if (z.isDead) continue;
        if (MathUtils.distance(pylon.x, pylon.y, z.x, z.y) <= pylon.shockRadius) {
          const inMud = this.terrain.getMudSlowFactor(z.x, z.y) < 1.0;
          const dmg = inMud ? Math.round(pylon.damage * 1.5) : pylon.damage;
          this.particles.spawnLightningArc(pylon.x, pylon.y, z.x, z.y, '#38bdf8');
          z.takeDamage(dmg, MathUtils.angle(pylon.x, pylon.y, z.x, z.y), 140);
          this.particles.spawnFloatingText(inMud ? `⚡${dmg} WET!` : `⚡${dmg}`, z.x, z.y - 16, '#38bdf8', 13);
          if (z.isDead) {
            killedByPylon = true;
            this.onZombieKilled(z);
          }
        }
      }
      if (killedByPylon) this.tryUnlockAchievement('TESLA_SHOCK');
      return;
    }

    const laser = this.terrain.findNearestLaserSwitch(this.player.x, this.player.y, 90);
    if (laser) {
      if (laser.activeTimer > 0 || laser.cooldown > 0) {
        this.particles.spawnFloatingText(`Laser CD ${Math.ceil(laser.cooldown)}s`, laser.switchX, laser.switchY - 26, '#94a3b8', 12);
        return;
      }
      laser.activeTimer = laser.maxActiveTime;
      laser.cooldown = laser.maxCooldown;
      this.sound.playTeslaZap();
      this.particles.spawnFloatingText('LASER GATE ON!', laser.switchX, laser.switchY - 26, '#e879f9', 13);
      return;
    }

    const door = this.terrain.findNearestBlastDoor(this.player.x, this.player.y, 90);
    if (door) {
      if (door.closedTimer > 0 || door.cooldown > 0) {
        this.particles.spawnFloatingText(`Door CD ${Math.ceil(door.cooldown)}s`, door.switchX, door.switchY - 26, '#94a3b8', 12);
        return;
      }
      door.closedTimer = door.maxClosedTime;
      door.cooldown = door.maxCooldown;
      this.flowField.markDirty();
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('BLAST DOOR SEALED!', door.switchX, door.switchY - 26, '#2de2e6', 13);
      return;
    }

    const car = this.terrain.findNearestCarWreck(this.player.x, this.player.y, 105);
    if (car) {
      car.triggered = true;
      car.alarmTimer = car.maxAlarmTime;
      this.sound.playCarAlarm();
      this.particles.spawnFloatingText('🚨 CAR ALARM LURE!', car.x + car.width * 0.5, car.y - 18, '#ffb800', 13);
      return;
    }

    const bar = this.terrain.findNearestRepairableBarricade(this.player.x, this.player.y, 95);
    if (bar) {
      if (this.player.cash < 30) {
        this.particles.spawnFloatingText('Cần $30 để sửa rào!', bar.x + bar.width / 2, bar.y - 12, '#f87171', 12);
        return;
      }
      this.player.cash -= 30;
      bar.health = bar.maxHealth;
      bar.isDestroyed = false;
      this.flowField.markDirty();
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('ĐÃ SỬA RÀO!', bar.x + bar.width / 2, bar.y - 15, '#4ade80', 13);
    }
  }

  private updateOrbitalStrikes(dt: number) {
    for (let i = this.terrain.orbitalStrikes.length - 1; i >= 0; i--) {
      const s = this.terrain.orbitalStrikes[i];
      s.delay -= dt;
      if (s.delay <= 0 && !s.detonated) {
        s.detonated = true;
        this.triggerExplosion(s.x, s.y, s.radius, s.damage, false, true, false);
        this.terrain.orbitalStrikes.splice(i, 1);
      }
    }
  }

  private updateUplinkZones(dt: number) {
    for (let i = this.terrain.uplinkZones.length - 1; i >= 0; i--) {
      const u = this.terrain.uplinkZones[i];
      if (MathUtils.distance(this.player.x, this.player.y, u.x, u.y) <= u.radius) {
        u.progress += dt * 18.5; // ~5.4 seconds to capture
        if (u.progress >= 100) {
          u.completed = true;
          this.player.cash += 180;
          this.player.turrets += 1;
          this.bioShardsEarnedRun += 8;
          this.sound.playPickup();
          this.particles.spawnFloatingText('📡 UPLINK HOÀN TẤT! +$180 +1 THÁP +8🧬', u.x, u.y - 25, '#22d3ee', 15);
          this.ui.showEventBanner('📡 ĐÃ GIẢI MÃ BLACKBOX UPLINK! +$180 & +8 🧬', 3200);
          this.tryUnlockAchievement('UPLINK_HACKER');
          this.terrain.uplinkZones.splice(i, 1);
        }
      }
    }
  }

  private updateThrownGrenades(dt: number) {
    for (let i = this.terrain.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.terrain.thrownGrenades[i];
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.flightTime);
      g.x = MathUtils.lerp(g.startX, g.targetX, t);
      g.y = MathUtils.lerp(g.startY, g.targetY, t);

      if (t >= 1) {
        this.triggerExplosion(g.targetX, g.targetY, g.explosionRadius, g.damage, false, true);
        this.terrain.thrownGrenades.splice(i, 1);
      }
    }
  }

  private updateAcidProjectiles(dt: number) {
    for (let i = this.acidProjectiles.length - 1; i >= 0; i--) {
      const a = this.acidProjectiles[i];
      a.elapsed += dt;
      const t = Math.min(1, a.elapsed / a.flightTime);
      a.x = MathUtils.lerp(a.startX, a.targetX, t);
      a.y = MathUtils.lerp(a.startY, a.targetY, t);

      if (t >= 1) {
        this.terrain.addAcidPool(a.targetX, a.targetY, a.poolRadius, 5.0, 14);
        if (MathUtils.distance(a.targetX, a.targetY, this.player.x, this.player.y) <= a.poolRadius * 0.7) {
          if (this.player.takeDamage(a.damage)) {
            this.particles.spawnFloatingText(`-${a.damage}`, this.player.x, this.player.y - 24, '#a3e635', 14);
          }
        }
        this.acidProjectiles.splice(i, 1);
      }
    }
  }

  private updateTurrets() {
    for (const t of this.terrain.turrets) {
      if (t.fireCooldown > 0) continue;

      const candidates = this.zombieGrid.queryInto(t.x, t.y, t.range, this.scratchQuery);
      let best: Zombie | null = null;
      let bestDist = t.range;

      for (let i = 0; i < candidates.length; i++) {
        const z = candidates[i];
        if (z.isDead) continue;
        const d = MathUtils.distance(t.x, t.y, z.x, z.y);
        if (d < bestDist && this.terrain.checkLineOfSight(t.x, t.y, z.x, z.y)) {
          bestDist = d;
          best = z;
        }
      }

      if (best) {
        t.angle = MathUtils.angle(t.x, t.y, best.x, best.y);
        t.fireCooldown = 1 / t.fireRate;
        t.muzzleFlashTimer = 0.05;
        this.sound.playTurretShot();

        const barrelX = t.x + Math.cos(t.angle) * 24;
        const barrelY = t.y + Math.sin(t.angle) * 24;
        const b = new Bullet(
          barrelX,
          barrelY,
          t.angle + (Math.random() - 0.5) * 0.05,
          {
            ...WEAPON_DEFINITIONS[WeaponType.RIFLE],
            damage: t.damage,
            bulletSpeed: 1180,
            range: t.range + 40,
            color: '#38bdf8',
          },
          1.0,
          0
        );
        this.bullets.push(b);
      }
    }
  }

  private updateZombies(dt: number) {
    const px = this.player.x;
    const py = this.player.y;
    this.playerPosScratch.x = px;
    this.playerPosScratch.y = py;
    const highCrowd = this.zombies.length > 60;

    let lureX = 0;
    let lureY = 0;
    let hasLure = false;
    for (const car of this.terrain.carWrecks) {
      if (car.triggered && !car.exploded) {
        lureX = car.x + car.width * 0.5;
        lureY = car.y + car.height * 0.5;
        hasLure = true;
        break;
      }
    }

    this.zombieChemTick += dt;
    const doChemTick = this.zombieChemTick >= 0.25;
    if (doChemTick) this.zombieChemTick = 0;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (z.isDead) {
        const lastIdx = this.zombies.length - 1;
        if (i !== lastIdx) this.zombies[i] = this.zombies[lastIdx];
        this.zombies.pop();
        continue;
      }

      const zChem = this.chemistry.sampleAt(z.x, z.y);
      z.isSlippingOnIce = zChem.slippery;
      z.speedMultiplier = Math.min(this.terrain.getMudSlowFactor(z.x, z.y), zChem.speedMult);

      if (doChemTick) {
        if (zChem.onFire) {
          z.isBurning = true;
          z.burnFlashTimer = 0.35;
          z.takeDamage(14);
          if (z.isDead) {
            this.onZombieKilled(z);
            continue;
          }
        } else if (zChem.electrified) {
          z.applyStun(0.32);
          z.takeDamage(18);
          if (z.isDead) {
            this.onZombieKilled(z);
            continue;
          }
        } else if (zChem.surface === CHEM_ACID) {
          z.takeDamage(10);
          if (z.isDead) {
            this.onZombieKilled(z);
            continue;
          }
        }
      }

      const distToPlayer = MathUtils.distance(z.x, z.y, px, py);
      let hasLOS = false;
      if (distToPlayer < 440) {
        if (!highCrowd || distToPlayer < 160 || z.type === ZombieType.BOSS || z.type === ZombieType.SPITTER || ((z.id + this.frameTick) & 1) === 0) {
          hasLOS = this.terrain.checkLineOfSight(z.x, z.y, px, py);
        }
      }

      let seekDir: { x: number; y: number };
      if (hasLure && z.type !== ZombieType.BOSS && MathUtils.distance(z.x, z.y, lureX, lureY) < 520) {
        const dLure = MathUtils.distance(z.x, z.y, lureX, lureY) || 1;
        seekDir = { x: (lureX - z.x) / dLure, y: (lureY - z.y) / dLure };
      } else if (distToPlayer < 105 && hasLOS) {
        const len = distToPlayer || 1;
        seekDir = { x: (px - z.x) / len, y: (py - z.y) / len };
      } else {
        seekDir = this.flowField.sampleDirection(z.x, z.y, px, py);
      }

      const neighbors = this.zombieGrid.queryInto(z.x, z.y, 75, this.scratchNeighbors);
      const action = z.update(dt, seekDir, neighbors, this.playerPosScratch, distToPlayer, hasLOS);

      if (action.spitTargets) {
        for (const st of action.spitTargets) {
          const dist = MathUtils.distance(z.x, z.y, st.x, st.y);
          this.acidProjectiles.push({
            id: this.nextAcidId++,
            x: z.x,
            y: z.y,
            startX: z.x,
            startY: z.y,
            targetX: st.x,
            targetY: st.y,
            elapsed: 0,
            flightTime: Math.max(0.35, dist / 460),
            damage: z.config.damage,
            poolRadius: 65,
          });
        }
      }

      if (action.summonCount && this.zombies.length < 180) {
        for (let m = 0; m < action.summonCount; m++) {
          const minion = this.spawner.spawnMinionNear(z.x, z.y);
          this.zombies.push(minion);
        }
        this.particles.spawnFloatingText('SUMMON!', z.x, z.y - 26, '#e879f9', 12);
      }

      for (const bar of this.terrain.barricades) {
        if (!bar.isDestroyed && MathUtils.resolveCircleRect(z, bar)) {
          if (z.canAttack()) {
            z.onAttack();
            const barDamage = z.type === ZombieType.BOSS ? z.config.damage * 3 : z.type === ZombieType.TANK ? z.config.damage * 1.8 : z.config.damage;
            bar.health -= barDamage;
            this.sound.playZombieHit();
            this.particles.spawnFloatingText(`-${Math.round(barDamage)}`, bar.x + bar.width / 2, bar.y, '#fb923c', 11);
            if (bar.health <= 0) {
              bar.health = 0;
              bar.isDestroyed = true;
              this.flowField.markDirty();
              this.sound.playExplosion();
              this.addShake(8, 0.25);
            }
          }
        }
      }

      this.terrain.resolveCollisions(z, false);

      const afterDist = MathUtils.distance(z.x, z.y, this.player.x, this.player.y);
      if (afterDist <= z.radius + this.player.radius + 7) {
        if (this.player.parryWindowTimer > 0 && z.canAttack()) {
          z.onAttack();
          this.player.parryWindowTimer = 0;
          this.player.parryFlashTimer = 0.24;
          this.player.bulletTimeTimer = Math.max(this.player.bulletTimeTimer, 0.22);
          this.player.dashCharges = Math.min(this.player.maxDashCharges, this.player.dashCharges + 1);
          const parryAngle = MathUtils.angle(this.player.x, this.player.y, z.x, z.y);
          z.applyStun(1.4);
          z.staggerTimer = 1.4;
          z.takeDamage(90, parryAngle, 440);
          this.hitStopTimer = 0.036;
          this.sound.playPhaseParry();
          this.glCompositor.triggerImpulse(0.65);
          const scr = this.camera.worldToScreen(z.x, z.y);
          this.glCompositor.addShockwave(scr.x, scr.y, 180, 0.9, 0.34);
          this.particles.spawnFloatingText('⚡ PHASE PARRY!', this.player.x, this.player.y - 34, '#2de2e6', 15);
          if (z.isDead) this.onZombieKilled(z);
        } else if (z.canAttack()) {
          z.onAttack();
          if (this.player.takeDamage(z.config.damage)) {
            this.sound.playZombieHit();
            this.addShake(8, 0.2);
            this.particles.spawnBloodSpurt(this.player.x, this.player.y, z.angle, 12);
            if (z.affix === 'VAMPIRIC') {
              z.health = Math.min(z.maxHealth, z.health + 25);
            }
          }
        }
      }
    }
  }

  private updateLandmines() {
    for (let i = this.terrain.landmines.length - 1; i >= 0; i--) {
      const mine = this.terrain.landmines[i];
      if (mine.isDetonated) {
        this.terrain.landmines.splice(i, 1);
        continue;
      }
      if (mine.armTimer > 0) continue;

      const nearby = this.zombieGrid.queryInto(mine.x, mine.y, mine.triggerRadius + 24, this.scratchQuery);
      let triggered = false;
      for (const z of nearby) {
        if (!z.isDead && MathUtils.distance(mine.x, mine.y, z.x, z.y) <= mine.triggerRadius + z.radius * 0.5) {
          triggered = true;
          break;
        }
      }

      if (triggered) {
        mine.isDetonated = true;
        this.triggerExplosion(
          mine.x,
          mine.y,
          mine.explosionRadius * this.player.modifiers.explosionScale,
          mine.damage,
          false,
          true
        );
        this.terrain.landmines.splice(i, 1);
      }
    }
  }

  private updateFireZones() {
    for (const fire of this.terrain.fireZones) {
      if (fire.tickTimer > 0) continue;
      fire.tickTimer = 0.25;

      const inFire = this.zombieGrid.queryInto(fire.x, fire.y, fire.radius + 20, this.scratchQuery);
      for (const z of inFire) {
        if (z.isDead) continue;
        if (MathUtils.distance(fire.x, fire.y, z.x, z.y) <= fire.radius + z.radius * 0.5) {
          const dmg = Math.round(fire.dps * 0.25);
          z.isBurning = true;
          z.burnFlashTimer = 0.3;
          z.takeDamage(dmg);
          if (z.isDead) this.onZombieKilled(z);
        }
      }
    }
  }

  private updateAcidPools() {
    for (const pool of this.terrain.acidPools) {
      if (pool.tickTimer > 0) continue;
      pool.tickTimer = 0.35;

      if (MathUtils.distance(pool.x, pool.y, this.player.x, this.player.y) <= pool.radius) {
        if (this.player.takeDamage(Math.round(pool.dps * 0.35))) {
          this.particles.spawnFloatingText(`-${Math.round(pool.dps * 0.35)} ACID`, this.player.x, this.player.y - 24, '#a3e635', 11);
        }
      }
    }
  }

  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.update(dt);

      if (b.isDead) {
        if (b.isExplosive) {
          this.triggerExplosion(b.x, b.y, b.explosiveRadius, b.damage, false, true);
        }
        this.bullets.splice(i, 1);
        continue;
      }

      let minSolidT = 2.0;
      let solidHitX = b.x;
      let solidHitY = b.y;
      let hitWall: WallProp | null = null;
      let hitCryoVat: CryoStasisVat | null = null;
      let hitCarWreck: CarWreck | null = null;

      for (const wall of this.terrain.walls) {
        const hit = MathUtils.segmentIntersectsRect(b.prevX, b.prevY, b.x, b.y, wall.x, wall.y, wall.width, wall.height);
        if (hit && hit.t < minSolidT) {
          minSolidT = hit.t;
          solidHitX = hit.x;
          solidHitY = hit.y;
          hitWall = wall;
        }
      }

      for (const bar of this.terrain.barricades) {
        if (bar.isDestroyed) continue;
        const hit = MathUtils.segmentIntersectsRect(b.prevX, b.prevY, b.x, b.y, bar.x, bar.y, bar.width, bar.height);
        if (hit && hit.t < minSolidT) {
          minSolidT = hit.t;
          solidHitX = hit.x;
          solidHitY = hit.y;
          hitWall = null;
        }
      }

      for (const car of this.terrain.carWrecks) {
        const hit = MathUtils.segmentIntersectsRect(b.prevX, b.prevY, b.x, b.y, car.x, car.y, car.width, car.height);
        if (hit && hit.t < minSolidT) {
          minSolidT = hit.t;
          solidHitX = hit.x;
          solidHitY = hit.y;
          hitWall = null;
          hitCarWreck = car;
        }
      }

      let hitBarrel: BarrelProp | null = null;
      for (const barrel of this.terrain.barrels) {
        if (barrel.isExploded) continue;
        const hit = MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, barrel.x, barrel.y, barrel.radius + b.radius);
        if (hit && hit.t < minSolidT) {
          minSolidT = hit.t;
          solidHitX = hit.x;
          solidHitY = hit.y;
          hitBarrel = barrel;
          hitWall = null;
          hitCarWreck = null;
        }
      }

      for (const vat of this.terrain.cryoVats) {
        if (vat.isShattered) continue;
        const hit = MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, vat.x, vat.y, vat.radius + b.radius);
        if (hit && hit.t < minSolidT) {
          minSolidT = hit.t;
          solidHitX = hit.x;
          solidHitY = hit.y;
          hitCryoVat = vat;
          hitBarrel = null;
          hitWall = null;
          hitCarWreck = null;
        }
      }

      const midX = (b.prevX + b.x) * 0.5;
      const midY = (b.prevY + b.y) * 0.5;
      const segHalfLen = MathUtils.distance(b.prevX, b.prevY, b.x, b.y) * 0.5;
      const potentialZombies = this.zombieGrid.queryInto(midX, midY, segHalfLen + b.radius + 42, this.scratchQuery);

      const zombieHits: { z: Zombie; t: number; x: number; y: number }[] = [];
      for (const z of potentialZombies) {
        if (z.isDead || b.hitZombieIds.has(z.id)) continue;
        const hit = MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, z.x, z.y, z.radius + b.radius);
        if (hit && hit.t <= minSolidT) {
          zombieHits.push({ z, t: hit.t, x: hit.x, y: hit.y });
        }
      }

      zombieHits.sort((a, c) => a.t - c.t);

      for (const zh of zombieHits) {
        b.hitZombieIds.add(zh.z.id);
        zh.z.takeDamage(b.damage, b.angle, b.knockback);

        if (b.isFlame || b.isDragonBreath) {
          zh.z.isBurning = true;
          zh.z.burnFlashTimer = b.isDragonBreath ? 0.65 : 0.5;
          this.chemistry.igniteAt(zh.x, zh.y, b.isDragonBreath ? 55 : 46, 3.6);
        }
        if (this.player.modifiers.cryoOnHitChance > 0 && Math.random() < this.player.modifiers.cryoOnHitChance) {
          zh.z.applyFreeze(2.5);
        }

        this.sound.playZombieHit();
        this.sound.playHitmarker();
        this.hitmarkerTimer = 0.12;
        this.hitmarkerKill = zh.z.isDead;

        this.particles.spawnBloodSpurt(
          zh.x,
          zh.y,
          b.angle,
          b.isFlame ? 3 : 8,
          zh.z.type === ZombieType.EXPLODER || zh.z.type === ZombieType.SPITTER
        );
        this.particles.spawnFloatingText(
          b.isCrit ? `CRIT -${b.damage}!` : `-${b.damage}`,
          zh.z.x,
          zh.z.y - 14,
          b.isOvercharged ? '#2de2e6' : b.isCrit ? '#fde047' : '#ffffff',
          b.isCrit ? 14 : 12
        );

        if (zh.z.isDead) this.onZombieKilled(zh.z);
        if (b.isTesla) {
          this.triggerTeslaChain(zh.z, Math.round(b.damage * 0.65), this.player.weapons[5].isAwakened ? 5 : 3);
          const shockedCells = this.chemistry.electrifyAt(zh.x, zh.y, 95, 1.8);
          if (shockedCells > 0) {
            this.particles.spawnFloatingText('⚡ WATER CONDUCTION!', zh.x, zh.y - 28, '#38bdf8', 11);
          }
          if (this.player.weapons[5].isAwakened) {
            for (const cand of potentialZombies) {
              if (cand.isDead || cand.id === zh.z.id) continue;
              const pullA = MathUtils.angle(cand.x, cand.y, zh.x, zh.y);
              cand.applyKnockback(pullA, 150);
            }
          }
        }

        if (b.isExplosive) {
          b.isDead = true;
          const isMiniHe = b.explosiveRadius < 80;
          this.triggerExplosion(zh.x, zh.y, b.explosiveRadius, b.damage, false, !isMiniHe, !isMiniHe);
          if (!isMiniHe && this.player.weapons[3].isAwakened && b.explosiveRadius > 140) {
            for (let k = 0; k < 3; k++) {
              const ca = (k * Math.PI * 2) / 3 + Math.random() * 0.4;
              this.triggerExplosion(
                zh.x + Math.cos(ca) * 75,
                zh.y + Math.sin(ca) * 75,
                82,
                Math.round(b.damage * 0.42),
                false,
                true,
                false
              );
            }
          }
          break;
        }

        if (b.pierceLeft > 0) b.pierceLeft--;
        else {
          b.isDead = true;
          break;
        }
      }

      if (!b.isDead && minSolidT <= 1.0) {
        if (hitWall && b.bouncesLeft > 0) {
          const dxEdge = Math.min(Math.abs(solidHitX - hitWall.x), Math.abs(solidHitX - (hitWall.x + hitWall.width)));
          const dyEdge = Math.min(Math.abs(solidHitY - hitWall.y), Math.abs(solidHitY - (hitWall.y + hitWall.height)));
          if (dxEdge < dyEdge) b.vx = -b.vx;
          else b.vy = -b.vy;
          b.angle = Math.atan2(b.vy, b.vx);
          b.x = solidHitX + Math.cos(b.angle) * 4;
          b.y = solidHitY + Math.sin(b.angle) * 4;
          b.prevX = b.x;
          b.prevY = b.y;
          b.bouncesLeft--;
          b.hitZombieIds.clear();
          continue;
        }

        b.isDead = true;
        if (hitBarrel) {
          hitBarrel.health -= b.damage;
          this.sound.playZombieHit();
          if (hitBarrel.health <= 0) this.detonateBarrel(hitBarrel);
        } else if (hitCryoVat) {
          hitCryoVat.health -= b.damage;
          this.sound.playZombieHit();
          if (hitCryoVat.health <= 0) this.shatterCryoVat(hitCryoVat);
        } else if (hitCarWreck && !hitCarWreck.triggered && !hitCarWreck.exploded) {
          hitCarWreck.triggered = true;
          hitCarWreck.alarmTimer = hitCarWreck.maxAlarmTime;
          this.sound.playCarAlarm();
          this.particles.spawnFloatingText('🚨 CAR ALARM!', hitCarWreck.x + hitCarWreck.width * 0.5, hitCarWreck.y - 16, '#ffb800', 13);
        }

        if (b.isExplosive) {
          const isMiniHe = b.explosiveRadius < 80;
          this.triggerExplosion(solidHitX, solidHitY, b.explosiveRadius, b.damage, false, !isMiniHe, !isMiniHe);
        } else if (!b.isFlame) {
          for (let s = 0; s < 5; s++) {
            this.particles.particles.push({
              x: solidHitX,
              y: solidHitY,
              vx: (Math.random() - 0.5) * 140,
              vy: (Math.random() - 0.5) * 140,
              radius: 1.6,
              color: b.isTesla ? '#22d3ee' : '#fbbf24',
              alpha: 1.0,
              decay: 2.8,
              isDead: false,
            });
          }
        }
      }

      if (b.isDead) this.bullets.splice(i, 1);
    }
  }

  private triggerTeslaChain(source: Zombie, chainDamage: number, maxJumps: number) {
    const visited = new Set<number>([source.id]);
    let curr = source;

    for (let j = 0; j < maxJumps; j++) {
      const nearby = this.zombieGrid.query(curr.x, curr.y, 200);
      let nextTarget: Zombie | null = null;
      let bestDist = 200;

      for (const cand of nearby) {
        if (cand.isDead || visited.has(cand.id)) continue;
        const d = MathUtils.distance(curr.x, curr.y, cand.x, cand.y);
        if (d < bestDist) {
          bestDist = d;
          nextTarget = cand;
        }
      }

      if (!nextTarget) break;
      visited.add(nextTarget.id);

      const inMud = this.terrain.getMudSlowFactor(nextTarget.x, nextTarget.y) < 1.0;
      const dmg = inMud ? Math.round(chainDamage * 1.45) : chainDamage;

      this.particles.spawnLightningArc(curr.x, curr.y, nextTarget.x, nextTarget.y, '#22d3ee');
      nextTarget.takeDamage(dmg, MathUtils.angle(curr.x, curr.y, nextTarget.x, nextTarget.y), 70);
      this.particles.spawnFloatingText(inMud ? `⚡${dmg}!` : `⚡${dmg}`, nextTarget.x, nextTarget.y - 14, '#22d3ee', 12);
      if (nextTarget.isDead) this.onZombieKilled(nextTarget);

      curr = nextTarget;
    }
  }

  private onZombieKilled(z: Zombie, fromBarrel: boolean = false) {
    this.totalKills++;
    if (this.totalKills === 1) this.tryUnlockAchievement('FIRST_BLOOD');

    const kbMag = Math.hypot(z.knockbackX, z.knockbackY);
    const ragAngle = kbMag > 10 ? Math.atan2(z.knockbackY, z.knockbackX) : z.angle + Math.PI;
    this.particles.spawnRagdollExplosion(
      z.x,
      z.y,
      ragAngle,
      Math.max(240, kbMag),
      z.config.color,
      z.freezeTimer > 0,
      z.type === ZombieType.EXPLODER || z.type === ZombieType.SPITTER,
      this.spawner.activeMutator === 'LOW_GRAVITY_GORE'
    );

    if (fromBarrel) {
      this.meta.data.totalBarrelKills++;
      if (this.meta.data.totalBarrelKills >= 25) this.tryUnlockAchievement('BARREL_BOOM');
    }

    this.combo = Math.min(35, this.combo + 1);
    this.comboTimer = this.comboMaxTime;

    if (this.combo >= 12 && !this.player.isOverdrive) {
      this.player.isOverdrive = true;
      this.ui.showEventBanner('🔥 OVERDRIVE FEVER! (+22% Tốc bắn, +14% Tốc chạy)', 2500);
    }
    if (this.combo >= 15) this.tryUnlockAchievement('COMBO_15');
    if (this.combo >= 30) this.tryUnlockAchievement('COMBO_30');

    const eliteMult = z.affix !== 'NONE' ? 2 : 1;
    const points = z.config.scoreValue * eliteMult * this.combo;
    this.score += points;
    this.player.cash += z.config.cashValue * eliteMult;
    this.bioShardsEarnedRun += z.config.bioValue * eliteMult;

    if (this.player.modifiers.lifeOnKill > 0) {
      this.player.heal(this.player.modifiers.lifeOnKill);
    }

    const scoreColor = this.combo >= 5 ? '#fbbf24' : '#e2e8f0';
    const text = this.combo > 1 ? `+${points} (x${this.combo})` : `+${points}`;
    this.particles.spawnFloatingText(text, z.x, z.y - 22, scoreColor, 13);

    if (z.type === ZombieType.EXPLODER || z.affix === 'BLAZING') {
      this.triggerExplosion(z.x, z.y, 140, 100, z.type === ZombieType.EXPLODER, z.affix === 'BLAZING');
    } else if (z.type === ZombieType.BOSS) {
      this.meta.data.totalBossKills++;
      this.tryUnlockAchievement('BOSS_SLAYER');
      this.ui.showEventBanner('🏆 ĐÃ HẠ GỤC BOSS! +$240 & +18 🧬', 3500);
      this.updateMusicState();
    }

    this.spawner.rollDrop(
      z.x,
      z.y,
      {
        shotgun: this.player.weapons[1].isUnlocked,
        rifle: this.player.weapons[2].isUnlocked,
        grenade: this.player.weapons[3].isUnlocked,
      },
      z.affix !== 'NONE' || z.type === ZombieType.BOSS
    );
  }

  private triggerExplosion(
    x: number,
    y: number,
    radius: number,
    damage: number,
    isToxic: boolean = false,
    leaveFire: boolean = false,
    allowPlayerSelfDamage: boolean = true,
    fromBarrel: boolean = false
  ) {
    this.sound.playExplosion();
    this.addShake(13, 0.35);
    this.lighting.addFlash(x, y, radius * 2.2);
    this.particles.spawnExplosion(x, y, radius, isToxic);
    const scr = this.camera.worldToScreen(x, y);
    this.glCompositor.addShockwave(scr.x, scr.y, Math.max(150, radius * 1.25), radius > 160 ? 0.95 : 0.65, 0.38);
    if (radius >= 150) {
      this.glCompositor.triggerImpulse(0.45);
    }

    if (isToxic) {
      this.chemistry.paintDisc(x, y, radius * 0.55, CHEM_ACID, 9.0);
    } else if (leaveFire) {
      this.terrain.addFireZone(x, y, radius * 0.55, 5.5, 48);
      this.chemistry.igniteAt(x, y, radius * 0.65, 4.5);
    }

    const nearbyZombies = this.zombieGrid.query(x, y, radius + 35);
    for (const z of nearbyZombies) {
      if (z.isDead) continue;
      const dist = MathUtils.distance(x, y, z.x, z.y);
      if (dist <= radius) {
        const falloff = Math.max(0.25, 1 - dist / radius);
        const finalDmg = Math.floor(damage * falloff);
        const angle = MathUtils.angle(x, y, z.x, z.y);
        z.takeDamage(finalDmg, angle, 420 * falloff);
        this.particles.spawnBloodSpurt(z.x, z.y, angle, 10, isToxic);
        if (z.isDead) this.onZombieKilled(z, fromBarrel);
      }
    }

    if (allowPlayerSelfDamage && !this.player.modifiers.fireImmune) {
      const distToPlayer = MathUtils.distance(x, y, this.player.x, this.player.y);
      if (distToPlayer <= radius) {
        const falloff = 1 - distToPlayer / radius;
        const playerDmg = Math.floor(damage * 0.3 * falloff);
        if (playerDmg > 0 && this.player.takeDamage(playerDmg)) {
          this.particles.spawnFloatingText(`-${playerDmg}`, this.player.x, this.player.y - 26, '#ef4444', 15);
        }
      }
    }

    for (const b of this.terrain.barrels) {
      if (!b.isExploded && MathUtils.distance(x, y, b.x, b.y) <= radius) {
        b.health = 0;
        this.detonateBarrel(b);
      }
    }
  }

  private detonateBarrel(b: BarrelProp) {
    if (b.isExploded) return;
    b.isExploded = true;

    if (b.variant === 'CRYO') {
      this.sound.playCryoShatter();
      this.addShake(9, 0.28);
      this.lighting.addFlash(b.x, b.y, b.explosionRadius * 1.9);
      this.particles.spawnCryoBurst(b.x, b.y, b.explosionRadius);
      const scr = this.camera.worldToScreen(b.x, b.y);
      this.glCompositor.addShockwave(scr.x, scr.y, b.explosionRadius * 1.15, 0.85, 0.36);

      this.chemistry.paintDisc(b.x, b.y, b.explosionRadius * 0.72, CHEM_WATER, 14);
      const cryoSteam: SteamShockEvent[] = [];
      this.chemistry.freezeAt(b.x, b.y, b.explosionRadius * 0.85, cryoSteam);
      if (cryoSteam.length > 0) this.sound.playThermalShock();

      const frozenList = this.zombieGrid.query(b.x, b.y, b.explosionRadius);
      let frozenCount = 0;
      for (const z of frozenList) {
        if (z.isDead) continue;
        if (MathUtils.distance(b.x, b.y, z.x, z.y) <= b.explosionRadius) {
          frozenCount++;
          z.applyFreeze(5.2);
          z.takeDamage(b.damage, MathUtils.angle(b.x, b.y, z.x, z.y), 180);
          this.particles.spawnFloatingText('❄️ FROZEN!', z.x, z.y - 16, '#7dd3fc', 12);
          if (z.isDead) this.onZombieKilled(z, true);
        }
      }
      if (frozenCount >= 5) this.tryUnlockAchievement('CRYO_COMBO');
      return;
    }

    this.triggerExplosion(b.x, b.y, b.explosionRadius, b.damage, false, true, true, true);
  }

  private updateDrops() {
    for (let i = this.spawner.itemDrops.length - 1; i >= 0; i--) {
      const drop = this.spawner.itemDrops[i];
      const dist = MathUtils.distance(this.player.x, this.player.y, drop.x, drop.y);

      if (dist <= this.player.radius + drop.radius + 8) {
        this.sound.playPickup();
        if (drop.type === DropType.MEDKIT) {
          this.player.heal(35);
          this.particles.spawnFloatingText('+35 HP', this.player.x, this.player.y - 30, '#4ade80', 15);
        } else if (drop.type === DropType.ARMOR) {
          this.player.restoreArmor(35);
          this.particles.spawnFloatingText('+35 GIÁP', this.player.x, this.player.y - 30, '#38bdf8', 15);
        } else if (drop.type === DropType.AMMO) {
          for (let w = 1; w < this.player.weapons.length; w++) {
            this.player.weapons[w].addReserveAmmo(Math.ceil(this.player.weapons[w].config.ammoPackAmount * 0.65));
          }
          this.particles.spawnFloatingText('+ĐẠN TIẾP TẾ', this.player.x, this.player.y - 30, '#fbbf24', 14);
        } else if (drop.type === DropType.CASH) {
          this.player.cash += 35;
          this.particles.spawnFloatingText('+$35', this.player.x, this.player.y - 30, '#facc15', 15);
        } else if (drop.type === DropType.WEAPON_SHOTGUN) {
          this.player.weapons[1].isUnlocked = true;
          this.player.switchWeapon(1);
          this.particles.spawnFloatingText(`MỞ KHÓA: ${WEAPON_DEFINITIONS[WeaponType.SHOTGUN].name}`, this.player.x, this.player.y - 34, '#fb923c', 16);
        } else if (drop.type === DropType.WEAPON_RIFLE) {
          this.player.weapons[2].isUnlocked = true;
          this.player.switchWeapon(2);
          this.particles.spawnFloatingText(`MỞ KHÓA: ${WEAPON_DEFINITIONS[WeaponType.RIFLE].name}`, this.player.x, this.player.y - 34, '#38bdf8', 16);
        } else if (drop.type === DropType.WEAPON_GRENADE) {
          this.player.weapons[3].isUnlocked = true;
          this.player.switchWeapon(3);
          this.particles.spawnFloatingText(`MỞ KHÓA: ${WEAPON_DEFINITIONS[WeaponType.GRENADE_LAUNCHER].name}`, this.player.x, this.player.y - 34, '#f87171', 16);
        }
        this.spawner.itemDrops.splice(i, 1);
      }
    }
  }

  private updateSupplyCrates() {
    for (let i = this.terrain.supplyCrates.length - 1; i >= 0; i--) {
      const c = this.terrain.supplyCrates[i];
      if (MathUtils.distance(this.player.x, this.player.y, c.x, c.y) <= this.player.radius + c.radius + 10) {
        this.sound.playPickup();
        this.player.cash += 120;
        this.player.heal(45);
        this.player.restoreArmor(30);
        this.player.turrets += 1;
        this.player.landmines += 1;
        this.bioShardsEarnedRun += 6;
        this.particles.spawnFloatingText('AIRDROP! +$120 +30🛡️ +1 THÁP +6🧬', c.x, c.y - 26, '#facc15', 15);
        this.terrain.supplyCrates.splice(i, 1);
      }
    }
  }

  private render() {
    const useGl = this.glCompositor.isActive;
    const ctx = this.glCompositor.beginSceneRender();
    const virtW = this.camera.virtualWidth;
    const virtH = this.camera.virtualHeight;
    const sc = this.camera.getVirtualScale();
    const vW = virtW / sc;
    const vH = virtH / sc;
    const vLeft = this.camera.x - vW * 0.5;
    const vTop = this.camera.y - vH * 0.5;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Layer 0: Kingdom Two Crowns Dithered Sky, Crescent Moon, Clouds & Multi-Plane Parallax
    this.parallax.renderDeepBackdrop(ctx, virtW, virtH, this.camera.x, this.camera.y, this.selectedMap, this.runClock);

    this.camera.applyTransform(ctx);

    // Layer 1: 4-Variant 16x16 Pixel Floor, Swaying 1px Flora, Kingdom Canal Water, Extraction Beacon
    this.terrain.renderFloorLayer(ctx, this.assets, vLeft, vTop, vW, vH);
    this.parallax.renderAmbientFlora(ctx, vLeft, vTop, vW, vH, this.runClock);
    this.chemistry.render(ctx, vLeft, vTop, vW, vH, this.runClock);
    this.spawner.renderExtractionBeacon(ctx, this.runClock, this.playerPosScratch);

    // Layer 2: Real-Time Scanline Sinusoidal Water Reflections inside CHEM_WATER
    this.playerPosScratch.x = this.player.x;
    this.playerPosScratch.y = this.player.y;
    const rctx = this.waterRenderer.beginCapture((c) => this.camera.applyTransform(c));
    this.player.renderReflection(rctx, this.assets);
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.isDead && this.camera.isVisible(z.x, z.y, z.radius + 70)) {
        z.renderReflection(rctx, this.assets);
      }
    }
    for (const c of this.parallax.campfires) {
      if (this.camera.isVisible(c.x, c.y, 60)) {
        this.terrain.renderCampfireReflection(rctx, c, this.assets);
      }
    }
    for (const t of this.parallax.trees) {
      if (this.camera.isVisible(t.x, t.y, 70)) {
        this.terrain.renderTreeReflection(rctx, t, this.assets);
      }
    }
    for (const f of this.terrain.fireZones) {
      if (this.camera.isVisible(f.x, f.y, f.radius + 40)) {
        rctx.fillStyle = '#d94a38';
        rctx.fillRect(Math.round(f.x - f.radius * 0.45), Math.round(f.y), Math.round(f.radius * 0.9), Math.round(f.radius * 0.45));
      }
    }
    for (const p of this.terrain.shockPylons) {
      if (this.camera.isVisible(p.x, p.y, 60)) {
        rctx.fillStyle = '#5fa8c9';
        rctx.fillRect(Math.round(p.x - 10), Math.round(p.y), 20, 24);
      }
    }
    if (this.chemistry.beginWaterReflectionClip(ctx, vLeft, vTop, vW, vH)) {
      this.waterRenderer.compositeRippledScanlines(ctx, 0, virtH, this.runClock);
      this.chemistry.endWaterReflectionClip(ctx, vLeft, vTop, vW, vH, this.runClock);
    }

    this.particles.renderDecals(ctx, vLeft, vTop, vW, vH);
    this.spawner.renderDrops(ctx, this.assets);

    // Layer 3: Zero-GC Y-Sorted Depth Queue (Walls, Props, Campfires, Trees, Zombies & Player ordered by footY)
    this.depthQueue.begin();
    for (const w of this.terrain.walls) {
      if (this.camera.isVisible(w.x + w.width * 0.5, w.y + w.height * 0.5, Math.max(w.width, w.height) * 0.6 + 40)) {
        this.depthQueue.push(w.y + w.height, 0, w);
      }
    }
    for (const bar of this.terrain.barricades) {
      if (this.camera.isVisible(bar.x + bar.width * 0.5, bar.y + bar.height * 0.5, Math.max(bar.width, bar.height) * 0.6 + 20)) {
        this.depthQueue.push(bar.y + bar.height, 1, bar);
      }
    }
    for (const door of this.terrain.blastDoors) {
      this.depthQueue.push(door.y + door.height, 2, door);
    }
    for (const car of this.terrain.carWrecks) {
      if (this.camera.isVisible(car.x + car.width * 0.5, car.y + car.height * 0.5, Math.max(car.width, car.height) * 0.6 + 25)) {
        this.depthQueue.push(car.y + car.height, 3, car);
      }
    }
    for (const b of this.terrain.barrels) {
      if (this.camera.isVisible(b.x, b.y, b.radius + 30)) {
        this.depthQueue.push(b.y + 4, 4, b);
      }
    }
    for (const v of this.terrain.cryoVats) {
      if (this.camera.isVisible(v.x, v.y, v.radius + 30)) {
        this.depthQueue.push(v.y + 4, 5, v);
      }
    }
    for (const p of this.terrain.shockPylons) {
      if (this.camera.isVisible(p.x, p.y, p.shockRadius + 20)) {
        this.depthQueue.push(p.y + 4, 6, p);
      }
    }
    for (const t of this.terrain.turrets) {
      this.depthQueue.push(t.y + 4, 7, t);
    }
    for (const gate of this.terrain.laserGates) {
      this.depthQueue.push(gate.y + gate.height, 12, gate);
    }
    for (const c of this.parallax.campfires) {
      if (this.camera.isVisible(c.x, c.y, 40)) {
        this.depthQueue.push(c.y, 13, c);
      }
    }
    for (const t of this.parallax.trees) {
      if (this.camera.isVisible(t.x, t.y, 50)) {
        this.depthQueue.push(t.y, 14, t);
      }
    }
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (this.camera.isVisible(z.x, z.y, z.radius + 55)) {
        this.depthQueue.push(z.y, 10, z);
      }
    }
    this.depthQueue.push(this.player.y, 11, this.player);

    this.depthQueue.sortAndIterate((item) => {
      switch (item.kind) {
        case 0:
          this.terrain.renderWall34(ctx, item.ref as WallProp, this.assets);
          break;
        case 1:
          this.terrain.renderBarricade34(ctx, item.ref as any, this.playerPosScratch, this.assets);
          break;
        case 2:
          this.terrain.renderBlastDoor34(ctx, item.ref as any, this.playerPosScratch);
          break;
        case 3:
          this.terrain.renderCarWreck34(ctx, item.ref as CarWreck, this.playerPosScratch, this.assets);
          break;
        case 4:
          this.terrain.renderBarrel34(ctx, item.ref as BarrelProp, this.assets);
          break;
        case 5:
          this.terrain.renderCryoVat34(ctx, item.ref as CryoStasisVat, this.assets);
          break;
        case 6:
          this.terrain.renderShockPylon34(ctx, item.ref as any, this.playerPosScratch, this.assets);
          break;
        case 7:
          this.terrain.renderTurret34(ctx, item.ref as any, this.assets);
          break;
        case 10: {
          const z = item.ref as Zombie;
          const showExec = z.canExecute() && MathUtils.distance(this.player.x, this.player.y, z.x, z.y) <= 225;
          z.render(ctx, this.playerPosScratch, this.assets, showExec);
          break;
        }
        case 11:
          this.player.render(ctx, this.assets);
          break;
        case 12:
          this.terrain.renderLaserGate34(ctx, item.ref as any, this.playerPosScratch);
          break;
        case 13:
          this.terrain.renderCampfire34(ctx, item.ref as CampfireProp, this.assets);
          break;
        case 14:
          this.terrain.renderTree34(ctx, item.ref as TreeProp, this.assets);
          break;
      }
    });

    this.terrain.renderProjectilesOverlay(ctx);

    for (const a of this.acidProjectiles) {
      const t = Math.min(1, a.elapsed / a.flightTime);
      const h = Math.round(Math.sin(t * Math.PI) * 19) * 2;
      ctx.fillStyle = '#b8e36b';
      ctx.fillRect(Math.round(a.x * 0.5) * 2 - 4, Math.round(a.y * 0.5) * 2 - h - 4, 8, 8);
    }

    for (const b of this.bullets) b.render(ctx);
    this.particles.renderParticles(ctx, this.assets);

    this.camera.restoreTransform(ctx);

    // Crisp pixel lighting, warm campfires & weather in 480x270 virtual space
    this.lighting.render(
      ctx,
      virtW,
      virtH,
      this.camera,
      this.player,
      this.terrain,
      this.zombies,
      this.bullets,
      this.getActiveBoss() !== null,
      this.parallax.campfires
    );

    if (this.spawner.activeMutator === 'CRYO_BLACKOUT') {
      ctx.fillStyle = 'rgba(4, 12, 26, 0.34)';
      ctx.fillRect(0, 0, virtW, virtH);
    }

    // Layer 4: Fast Foreground Silhouette Parallax Girders & Hanging Cables (1.24x)
    this.parallax.renderForegroundParallax(ctx, virtW, virtH, this.camera.x);

    if (this.state === GameState.PLAYING) {
      this.renderOffscreenIndicators(ctx, virtW, virtH);
      if (this.input.hasMouseMoved) this.renderCrosshair(ctx, virtW, virtH);
    }

    if (useGl) {
      this.glCompositor.compositeAndPresent(
        this.viewWidth,
        this.viewHeight,
        this.camera.x,
        this.camera.y,
        this.camera.zoom,
        this.selectedMap
      );
    } else {
      // Nearest-neighbor Canvas 2D pixel upscale fallback
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(this.glCompositor.sceneCanvas, 0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private renderOffscreenIndicators(ctx: CanvasRenderingContext2D, virtW: number, virtH: number) {
    const cx = virtW * 0.5;
    const cy = virtH * 0.5;
    const padX = virtW * 0.42;
    const padY = virtH * 0.36;

    const drawMarker = (wx: number, wy: number, color: string) => {
      const screen = this.camera.worldToScreen(wx, wy);
      const sx = (screen.x / this.viewWidth) * virtW;
      const sy = (screen.y / this.viewHeight) * virtH;
      if (sx >= 10 && sx <= virtW - 10 && sy >= 10 && sy <= virtH - 10) {
        return;
      }
      const angle = Math.atan2(sy - cy, sx - cx);
      const ax = Math.round(cx + Math.cos(angle) * Math.min(padX, 145));
      const ay = Math.round(cy + Math.sin(angle) * Math.min(padY, 100));

      ctx.fillStyle = '#060812';
      ctx.fillRect(ax - 3, ay - 3, 7, 7);
      ctx.fillStyle = color;
      ctx.fillRect(ax - 2, ay - 2, 5, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ax, ay, 1, 1);
    };

    for (const c of this.terrain.supplyCrates) drawMarker(c.x, c.y, '#ffb84d');
    for (const u of this.terrain.uplinkZones) drawMarker(u.x, u.y, '#5fa8c9');
    if (this.spawner.extractionWindowOpen && this.spawner.extractionBeacon) {
      drawMarker(this.spawner.extractionBeacon.x, this.spawner.extractionBeacon.y, '#6ba644');
    }
    const boss = this.getActiveBoss();
    if (boss) drawMarker(boss.x, boss.y, '#d94a38');
  }

  private renderCrosshair(ctx: CanvasRenderingContext2D, virtW: number, virtH: number) {
    const mx = Math.round((this.input.mouseX / this.viewWidth) * virtW);
    const my = Math.round((this.input.mouseY / this.viewHeight) * virtH);
    const w = this.player.activeWeapon;

    ctx.save();
    ctx.translate(mx, my);

    const gap = Math.round(2 + w.config.spread * 14 + this.player.recoilOffset * 0.6);
    const len = 3;

    ctx.fillStyle = this.hitmarkerTimer > 0 && this.hitmarkerKill ? '#d94a38' : '#5fa8c9';
    ctx.fillRect(-gap - len, 0, len, 1);
    ctx.fillRect(gap + 1, 0, len, 1);
    ctx.fillRect(0, -gap - len, 1, len);
    ctx.fillRect(0, gap + 1, 1, len);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1, 1);

    if (this.hitmarkerTimer > 0) {
      ctx.fillStyle = this.hitmarkerKill ? '#d94a38' : '#ffffff';
      ctx.fillRect(-4, -4, 1, 1);
      ctx.fillRect(4, -4, 1, 1);
      ctx.fillRect(-4, 4, 1, 1);
      ctx.fillRect(4, 4, 1, 1);
    }

    if (w.isReloading) {
      const progress = w.getReloadProgress();
      const inSweetSpot = !w.activeReloadAttempted && progress >= 0.42 && progress <= 0.64;

      // Pixel reload progress bar below crosshair (zero mixel arc!)
      const bw = 20;
      ctx.fillStyle = '#060812';
      ctx.fillRect(-10, 8, bw, 4);
      if (!w.activeReloadAttempted) {
        ctx.fillStyle = inSweetSpot ? '#ffffff' : '#5fa8c9';
        ctx.fillRect(-10 + Math.round(bw * 0.42), 8, Math.round(bw * 0.22), 4);
      }
      ctx.fillStyle = inSweetSpot ? '#b8e36b' : '#ffb84d';
      ctx.fillRect(-9 + Math.round((bw - 3) * progress), 8, 2, 4);

      if (inSweetSpot) {
        drawPixelText(ctx, 'R', 0, -14, '#5fa8c9', 1, 'center', true);
      }
    }

    ctx.restore();
  }
}
