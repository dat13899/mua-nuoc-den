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
  AdaptKind,
  Infusion,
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
import { drawPixelText, DELTA_PALETTE } from './palette';
import { DayCycle } from './day_cycle';
import { ShadowPass } from './shadows';
import { DELTA_MAP, JOURNAL_PAGES, DeltaPoi } from './delta_world';
import { nextChapter, RiverMapId, RIVER_MAPS, isRiverMap } from './delta_chapters';
import { renderPoi, renderFireflies, renderBench, renderGauge, drawStranger, drawStrangerGlow, palmShape, drawVillager, renderStiltHouseReflection, houseFacadeH } from './delta_render';
import { Atmosphere } from './atmosphere';
import { qualityGates, leafCountFor, type GraphicsQuality } from './graphics_quality';
import { FpsCounter } from './fps_counter';
import { Weather } from './weather';
import { UltFx } from './ult_fx';
import { renderRiverBackdrop } from './river_backdrop';
import { TextOverlay } from './text_overlay';
import { Village, BLUEPRINTS, BUILD_ORDER, RES_ORDER, RES_NAME, CHARMS, CHARM_ORDER, drawResIcon, drawCharmIcon, type BuildKind, type ResNode, type Trap, type CharmId } from './village';
import { Dog } from './companion';
import { renderDrift, type Drift } from './drift';
import { drawPixelLine } from './palette';
import { Serpent } from './serpent';
import { MaLai } from './malai';
import { MaTroiSystem, type WispCtx } from './wisps';
import { MeteorShower, Waterspout, type SkyCtx } from './sky_events';
import { Narrator } from './narrator';
import { TallGrass, type Clump } from './grass';
import { HoMay } from './homay';
import { renderBanyan, BANYAN_REACH, type Banyan } from './banyan';
import { Character, SKILLS, SKILL_KEYS, type Attr, type SkillId } from './character';
import { Buffalo } from './buffalo';
import { Croc } from './croc';
import { GhostBoat } from './ghostboat';
import { renderNest as renderWaspNest, renderSwarm, type Nest as WaspNest, type Swarm } from './hornets';
import { MELEE, MELEE_ORDER, MELEE_MAX_LV, meleeCost, renderSwing, type MeleeId } from './melee';
import { FOLK, FOLK_ORDER, type FolkId } from './folk_bosses';
import { placeVillagers, updateVillagers, drawPerson, drawPersonReflection, drawKidSprite, drawMilitiaSprite, newVillager, type Villager, type Door, type Job } from './villagers';
import { rollRequests, type VillageRequest, type RequestKind } from './requests';
import { placeFlock, updateDucks, renderDuck, renderPen, inPen, fenceBlocks, gateSpan, roostSpot, type Duck, type Pen } from './ducks';
import { gatherMarket, renderMarketBoat, renderMarketBoatReflection, MARKET_GOODS, type MarketBoat } from './market';
import { placeSluices, updateSluices, renderSluice, type Sluice } from './sluice';
import { placeTombs, renderTomb, type Tomb } from './tombs';
import { spawnBoat, updateBoats, renderBoat, renderBoatReflection, type Boat } from './boats';
import { placePaddies, paddyAt, renderPaddy, type Paddy } from './paddies';
import * as VP from './village_props';
import * as CS from './critter_sprites';
import * as TR from './trap_sprites';
import * as PO from './poi_sprites';
import * as PS from './plant_sprites';
import * as SP from './spirit_sprites';
import { placeGear, updateGear, renderGear, type Gear } from './fishing_gear';
import { drawBlackBoatSprite, drawRaceBoatSprite, drawRowBoatSprite, drawSongBoatSprite } from './boat_sprites';
import { dinhMetrics, drawDinhSprite, drawStageSprite } from './building_sprites';
import { Wildlife } from './wildlife';
import { EventBus } from './events';
import { placeNests, renderNest, type Nest } from './nests';

type Vow = 'LIEU_MANG' | 'CUNG_SONG' | 'CANH_CHUNG' | 'DOT_DONG';
const VOWS: Record<Vow, { name: string; desc: string; tag: string }> = {
  LIEU_MANG: { name: 'Liều Mạng', tag: 'ĐÁNH ĐỔI', desc: 'Đêm nay súng nào cũng bắn đau gấp rưỡi, nhưng máu tối đa chỉ còn một nửa tới sáng.' },
  CUNG_SONG: { name: 'Cúng Sông', tag: 'MẤT TIỀN', desc: 'Bỏ $60 sắm lễ thả xuống sông. Đêm nay Người Chìm lên ít hơn một phần ba.' },
  CANH_CHUNG: { name: 'Cả Làng Thức Canh', tag: 'MẤT THƯỞNG', desc: 'Dân làng gác bắn nhanh gấp đôi, Mực cắn mạnh gấp đôi. Nhưng đêm nay hạ quái không được đồng nào.' },
  DOT_DONG: { name: 'Đốt Đồng Nửa Đêm', tag: 'LIỀU LĨNH', desc: 'Nửa đêm, một vòng lửa bùng quanh làng thiêu sạch những gì đang bò tới, kể cả rào và bẫy nằm trong vòng lửa.' },
};

import { NightOmens, type NightEvent } from './night_omens';
import { Diary } from './diary';
import { FishingSystem, type FishingCtx } from './fishing';
import { TorchSystem, type TorchCtx } from './torches';
import { WALL_FACADE_H, AIM_HEIGHT } from './types';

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
  /** O che tao dang hien tren man hinh (toa do CSS px), de bam chuot chon */
  private buildBarSlots: { x: number; y: number; w: number; h: number; kind: BuildKind }[] = [];

  state: GameState = GameState.MENU;
  difficulty: DifficultyMode = 'STANDARD';
  selectedMap: MapId = DELTA_MAP;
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
  dayCycle: DayCycle = new DayCycle();
  private shadowPass: ShadowPass = new ShadowPass();
  private atmosphere: Atmosphere = new Atmosphere();
  /** River storms (public for console testing: game.weather.force(1)) */
  weather: Weather = new Weather();
  private ultFx: UltFx = new UltFx();
  /** Screen-resolution text (prompts, floating numbers) drawn over the post-processed scene */
  private textOverlay = new TextOverlay(document.getElementById('textCanvas') as HTMLCanvasElement);
  private promptScreen: { label: string; x: number; y: number } | null = null;
  /** Prompt E khi nhiều vật gần nhau: bấm O đổi ưu tiên (chẵn: điểm truyện trước, lẻ: đồ gần như đống nguyên liệu/lờ/tổ trước) */
  private promptCycle = 0;
  private promptNearbyCount = 0;
  /** Materials, built traps and build mode (river chapters) */
  village = new Village();
  /** Cross-system events (see src/events.ts): Game emits, systems subscribe. */
  events: EventBus = new EventBus();
  /** Diem dem: dem nao, dem truoc, dem da doan truoc, mua boi thu (xem src/night_omens.ts). */
  nightOmens = new NightOmens();
  /** Mực, the dog */
  dog = new Dog();
  private scratchTrap: Zombie[] = [];
  /** Lọ Đom Đóm: temporary lights left where Người Chìm fell */
  private fireflyLights: { x: number; y: number; life: number }[] = [];
  private charmKillCount = 0;
  private dashBitten = new Set<number>();
  /** Cau ca: bobber, bite timing, pier-night spot (xem src/fishing.ts). */
  fishing = new FishingSystem();

  /** The shared objects a catch can touch, built fresh per call (cheap plain object). */
  private fishingCtx(): FishingCtx {
    return {
      player: this.player,
      delta: this.terrain.delta,
      isNight: this.dayCycle.isNight,
      nightNumber: this.nightNumber,
      baitUntil: this.baitUntil,
      raft: this.raft,
      spawner: this.spawner,
      zombies: this.zombies,
      wildlife: this.wildlife,
      village: this.village,
      particles: this.particles,
      sound: this.sound,
      ui: this.ui,
      giveCharm: (source) => this.giveCharm(source),
      addDeeds: (n) => {
        this.deeds += n;
      },
      addShake: (i, d) => this.addShake(i, d),
    };
  }
  /** Crates and oil drums floating down the river */
  private drifts: Drift[] = [];
  private driftTimer = 8;
  private driftId = 1;
  private wildlife = new Wildlife();
  private stepClock = 0;
  /** Tonight's vow (chosen at dusk) and the max HP it took away */
  private vow: Vow | null = null;
  private vowHpTaken = 0;
  private lanternRefresh = 0;
  private oilDripT = 0;
  private jamShown = false;
  /** Lao móc (Z): a rope harpoon. Yanks a drowned one to you (across your traps), drags you to a heavy one, reels in drift */
  private hook: { x: number; y: number; dx: number; dy: number; phase: 'OUT' | 'PULL' | 'BACK'; zombie: Zombie | null; drift: Drift | null; heavy: boolean; travelled: number } | null = null;
  private hookCd = 0;
  /** Thuồng Luồng: a river serpent that hunts the waterline on some nights */
  private serpent: Serpent | null = null;
  /** Vong 14 — le cung Ca Ong o ben: sang cung 2 ca + $10 o dau ben — dem do Thuong Luong khong troi len, ghe hang rong ghe them 1 chuyen */
  private caOngNight = -1;
  private caOngDoneDay = -1;
  /** Lờ traps in the shallows and câu cắm rods on the banks */
  private gear: Gear[] = [];
  /** Seconds of light left in the firefly jar (caught on night meadows with E) */
  private jarT = 0;
  /** Shrine bell: rung once a night, it freezes the drowned and draws them to the shrine for a while */
  private bellRung = false;
  /** Rice paddies on the high ground */
  private paddies: Paddy[] = [];
  private paddyFireT = 0;
  /** Ma da: pale hands that rise to hold the ankles of anyone wading at night. Dash to tear free. */
  private maDa = 0;
  /** No bụng, 0..100: empties over about a day and a half; fish, rice and coconuts fill it */
  hunger = 100;
  private bayonetHit = new Set<number>();
  /** Which drowned each sprung nơm is holding */
  private nomHeld = new Map<number, Zombie>();
  /** Dao rựa: a silent melee sweep on the right mouse button (river maps) */
  private macheteCd = 0;
  /** Two favours the villagers ask for each morning */
  private requests: VillageRequest[] = [];
  private macheteT = 0;
  private macheteAng = 0;
  /** Vũ khí cận chiến: owned, carried, sharpened levels, and the mã tấu's running combo */
  meleeOwned = new Set<MeleeId>(['DAO_RUA']);
  meleeEquip: MeleeId = 'DAO_RUA';
  /** Blades forged with fire at the đình forge: they set the drowned alight */
  meleeFire = false;
  meleeLv: Record<MeleeId, number> = { DAO_RUA: 0, MA_TAU: 0, GIAO: 0, BUA: 0, LIEM: 0, GAY: 0 };
  private meleeCombo = 0;
  private meleeComboT = 0;
  /** A rainbow after a daytime storm breaks: seconds left, and whether the last frame was stormy */
  private rainbowT = 0;
  /** Bước 9: cache mặt nước cho ánh trăng — lưới ướt/khô theo hàng (12 world) x cột (24 world),
   * chỉ tính lại khi mực nước/thủy triều/cống đổi hoặc camera đi xa, thay vì gọi depthAt mỗi khung. */
  private moonWetKey = '';
  private moonWetX0 = 0;
  private moonWetY0 = 0;
  private moonWetCamX = 0;
  private moonWetCamY = 0;
  private moonWetGrid: Uint8Array = new Uint8Array(0);
  private moonWetCols = 0;
  private moonWetRows = 0;
  /** Bước 9: sprite mây che nắng bake sẵn 1 lần, vẽ lại bằng drawImage thay vì ~1000 fillRect/khung. */
  private cloudSprite: HTMLCanvasElement | null = null;
  /** Vịt chạy đồng: a flock to herd into the pen by dusk */
  private ducks: Duck[] = [];
  private pen: Pen | null = null;
  private wasStormy = false;
  private puddleT = 0;
  /** Family tombs in the fields; tending one by day blesses the coming night */
  private tombs: Tomb[] = [];
  /** Night number the ancestors are watching over (-1 none) */
  private blessedNight = -1;
  /** Cống: sluice gates that flood the lowland around them when opened */
  private sluices: Sluice[] = [];
  private sluiceRedrawT = 0;
  /**
   * Thử ý chí (after Darkest Dungeon's affliction/virtue check): the first time fear hits 100 in a night,
   * the nerve breaks (HOANG: shaking aim, weaker shots) or, rarely, steels (GAN: no fear, harder shots,
   * slow healing) until dawn.
   */
  resolve: 'NONE' | 'HOANG' | 'GAN' = 'NONE';
  /** Chợ nổi: trading boats that gather at first light after each night and leave mid-morning */
  private market: MarketBoat[] = [];
  /** Vong 6 — cho noi buoi sang: 2 ghe ca tuoi neo o ben buoi sang, ban ca tuoi $5 (re hon ghe hang rong $10), het trua (0.35) la ghe di */
  private morningFish: MarketBoat[] = [];
  /** Chợ phiên đêm rằm ở bến: đêm TRANG_RAM ghe chợ neo ở bến bán đồ hiếm giá gấp đôi, hết đêm là đi */
  private nightMarketNight = -1;
  /** Chợ phiên buổi sáng: ngày (nightNumber + 1) chẵn thì chợ nổi buổi sáng có thêm 2 ghe hàng hiếm */
  private morningFairDay = -1;
  /** Ma lai: flying heads that hunt after midnight */
  private maLai: MaLai[] = [];
  /** Will-o'-the-wisps: follow one at night to treasure, or to an ambush (xem src/wisps.ts). */
  wisps = new MaTroiSystem();

  /** The shared objects a wisp can touch, built fresh per call (cheap plain object). */
  private wispCtx(): WispCtx {
    return {
      player: this.player,
      tombs: this.tombs,
      village: this.terrain.delta ? { x: this.terrain.delta.village.x, y: this.terrain.delta.village.y } : null,
      isMoonlessNight: this.nightOmens.event === 'KHONG_TRANG',
      starBlessNight: this.starBlessNight,
      nightNumber: this.nightNumber,
      spawner: this.spawner,
      zombies: this.zombies,
      particles: this.particles,
      sound: this.sound,
      ui: this.ui,
      narrator: this.narrator,
      addFear: (d) => {
        this.fear = Math.max(0, Math.min(100, this.fear + d));
      },
      giveCharm: (source) => this.giveCharm(source),
      giveAttachment: (where) => {
        this.giveAttachment(where);
      },
      dryPointNear: (x, y, minD, maxD) => this.dryPointNear(x, y, minD, maxD),
    };
  }
  /** Bà Ngoại, telling this story years later, comments on what you do */
  private narrator = new Narrator();
  private deepWarnT = 0;
  /** Nắng trưa: heat built up standing in the open around noon (0..100) */
  private heat = 0;
  /** Sinh tồn vô tận: the Bến Đầu Nguồn chapter never ends, count the nights */
  endless = false;
  /** Mùa vô tận: cứ 3 đêm đổi mùa — KHO (khô), LU (lũ), BAO (bão), xoay vòng */
  private season: 'KHO' | 'LU' | 'BAO' = 'KHO';
  private stepT = 0;
  /** Up a watchtower (the trap it stands on) */
  private onTower: Trap | null = null;
  /** Giếng làng: a stone well by the square; a drink heals and cools, once a minute. level 0..1 = 4 gàu; rain refills it */
  private well: { x: number; y: number; cd: number; level: number } | null = null;
  /** Planks over the well mouth: from night 5 the drowned climb out of an open well */
  private wellCovered = false;
  private wellT = 30;
  /** Mưa sao băng: seconds left of the shower, stones in flight, sky iron lying where they struck (xem src/sky_events.ts). */
  meteors = new MeteorShower();

  /** The shared objects a sky event can touch, built fresh per call (cheap plain object). */
  private skyCtx(): SkyCtx {
    return {
      player: this.player,
      delta: this.terrain.delta,
      terrain: this.terrain,
      storm: this.weather.intensity,
      zombieGrid: this.zombieGrid,
      scratch: this.scratchTrap,
      chemistry: this.chemistry,
      wildlife: this.wildlife,
      village: this.village,
      particles: this.particles,
      sound: this.sound,
      ui: this.ui,
      addShake: (i, d) => this.addShake(i, d),
      onZombieKilled: (z) => this.onZombieKilled(z),
      setLastHitBy: (hit) => {
        this.lastHitBy = hit;
      },
    };
  }
  /** Cúng cô hồn: an offering table by the square; an offering by day thins the coming night's horde */
  private altar: { x: number; y: number } | null = null;
  /** Vong 6 — den tho Me Nuoc Den: cung 3 cong duc xin nuoc lang mot dem, Nguoi Chim keo len it hon */
  private temple: { x: number; y: number } | null = null;
  /** Vong 7 — dan gop tre dung cau khi ra bai boi: gop du 6 tre thi bac cau, di bo qua rach khoi boi/cheo */
  private bridgeFund = 0;
  private bridgeSite: { x: number; y: number } | null = null;
  private bridgeSpan: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private bridgeBuilt = false;
  /** Vong 7 — cai thien E: cau khi muc dan sau moi mua lu, qua 2 mua thi gay, phai gop tre dung lai */
  private bridgeWear = 0;
  /** Vong 7 — lao ngu phu o ben: sang som ghe nghe chuyen (moi tuan 1 lan) thi hoc moi cau dac biet, cau dem dinh ca hiem gap doi ca tuan */
  private fisherman: { x: number; y: number; state: string } | null = null;
  /** Vong 17 — chuong bo cau dua thu: gui thu $5 mot lan/ngay, sang sau bo cau ve mang qua tu xom ben */
  private pigeonCoop: { x: number; y: number; sentDay: number } | null = null;
  /** Vong 18 — chuong ga de trung: cho an 1 rau ban ngay, sang sau ga de 1-2 trung vo bep */
  private henCoop: { x: number; y: number; fedDay: number; eggs: number } | null = null;
  /** Vong 18 — cay dua xiem: treo 1 lan/ngay hai 2 dua vo kho (dua dung uong, cung mo, nau an) */
  private coconutPalm: { x: number; y: number; pickedDay: number } | null = null;
  /** Vong 17 — bui duoc chat cui: chat 1 lan/ngay duoc 2 tre, 20% bi gai duoc cao -5 mau */
  private mangrove: { x: number; y: number; day: number } | null = null;
  /** Vong 17 — gian phoi ca kho: bo 2 ca vo phoi, sang sau thu ban $30; dem giong thi ca uon mat */
  private fishRack: { x: number; y: number; drying: number; day: number; spoiled: boolean } | null = null;
  /** Vong 11 — thay lang ghe lang: ngay 2, 9, 16... thay lang chong xuong toi, mua thang thuoc $30 hoi day mau, chua dan om $20 */
  private healer: { x: number; y: number } | null = null;
  private baitUntil = -1;
  /** Vong 17 — cai thien B: tien luc chap toi, de nhat ky sang mai ghi dem qua kiem them bao nhieu */
  private cashAtDusk = 0;
  private baitWeek = -1;
  private calmNight = -1;
  private offeredNight = -1;
  /** Mõ báo động at the đình: seconds of alarm left, and the night it was rung */
  private alarmT = 0;
  /** Vong 7 — trong chau o dinh: danh chieu toi ton 2 dau, dem do Nguoi Chim cham 20% */
  private drumNight = -1;
  /** Vòng 22 — cờ tướng ở đình: chiều (0.3–0.45) đánh 1 ván/ngày với ông đồ, thắng +$15 bớt 15 sợ */
  private chessDay: number = -1;
  /** Bão lớn và trú bão trong đình: ngày đã báo bão, dân đã vào đình trú chưa, bão đang ập tới không */
  private stormDay = -1;
  private stormSheltered = false;
  private stormActive = false;
  /** Đỉa trâu clinging to your legs, the roll timer, and how long you have been out of the water */
  private leeches = 0;
  /** Đêm Hội Ma: every tenth endless night the horde comes twice over and pays twice */
  private feastNight = -1;
  /** Vua hội ma: every 10th endless night the feast brings a crowned boss; killing it pays 5x cash + a rare charm */
  private ghostKingNight = -1;
  private ghostKingId = -1;
  /** Quạ báo điềm: crows perched on the roofs in the late afternoon before an omen night */
  private crows: { x: number; y: number; s: number }[] = [];
  /** Thủy quỷ: drowned lying in wait in the bank shallows; only two eyes and a ripple show */
  private lurkers: { x: number; y: number; s: number }[] = [];
  /** Tết Trung Thu: the night the children parade their star lanterns round the village */
  private paradeNight = -1;
  /** Đàn cá nổi: a shoal boiling at the surface by day, netted with E */
  private shoal: { x: number; y: number; t: number } | null = null;
  private shoalT = 40;
  /** Cooldown on the ducks raising the alarm */
  private quackT = 0;
  private drumT = 0;
  /** Chim sẻ on a ripe paddy: they strip it unless chased off in time */
  private sparrows: { pd: Paddy; t: number; fly: number } | null = null;
  private sparrowT = 40;
  /** Mẹo: one tip at a time, each shown once per player */
  private tipT = 6;
  /** Wearing the woven rattan armour this run */
  private rattan = false;
  /** Rượu đế: seconds of drunken courage left */
  private liquorT = 0;
  /** Water snakes hiding under hyacinth rafts: one stir every so often */
  private snakeCd = 0;
  private mynaCd = 0;
  /** Day the player last dropped in on the neighbours (once a day) */
  private visitDay = -1;
  /** Shots fired since the last dawn: the spent brass is swept up and sold to the ve chai woman */
  private casings = 0;
  /** Lân tinh: a glowing chip of rotten mangrove wood; a faint cold light that calms you without giving you away */
  private foxT = 0;
  /** Trái bần picked from each mangrove (by palm index): the day it was last stripped */
  private banPicked = new Map<number, number>();
  /** Nạn châu chấu: a locust swarm settling on a paddy; run out and drive it off before it strips the rice */
  private locusts: { x: number; y: number; pd: number; t: number } | null = null;
  /** Day on which a mother's lullaby was last heard at dusk */
  private lullabyDay = -1;
  private lullabyT = 0;
  /** Ốc bươu vàng: golden apple snails creeping on the paddy dikes each morning; pick them off for the duck farmers */
  private snails: { x: number; y: number; vx: number; fat: boolean }[] = [];
  /** Vong 21 — oc len xao dua: oc len bo tren bai bun ven rach ban ngay, luom du 2 con + 1 dua thi xao dua o bep */
  private lenSnails: { x: number; y: number; vx: number }[] = [];
  private lenSnailT = 0;
  private ocLen = 0;
  /** Vong 15 — bat oc buou vang sau mua: gom du 10 con thi ba ban oc luoc ca lang an, +10 mau */
  private snailsCaught = 0;
  /** Vòng 16 — nấm mối sau mưa: mưa tạnh thì nấm mọc trên bãi cỏ khô, đi ngang lượm */
  private mushrooms: { x: number; y: number }[] = [];
  /** Lò than: a mud charcoal kiln; load 2 bamboo by day, rake out fuel (1 oil) at dawn */
  private kiln: { x: number; y: number; loaded: boolean } | null = null;
  /** Vong 8 — lo gach nung gach: nung 2 tre mot me duoc 3 vien gach, dung gach op nha gach chong ngap chong chay */
  private brickKiln: { x: number; y: number; firing: boolean } | null = null;
  private bricks = 0;
  private brickHouses = new Set<number>();
  /** Vong 8 — vuon thuoc nam: gieo 1 rau, qua dem moc, hai duoc 2 la thuoc; sac thuoc uong hoi mau */
  private herbGarden: { x: number; y: number; plantedDay: number } | null = null;
  /** Vong 11 — trong sen lay guong sen: ao sen canh lang, gieo 1 rau, qua 2 dem hai 2 guong sen — ban $15/gương hoặc nấu chè sen +30 máu */
  private lotusPond: { x: number; y: number; plantedDay: number } | null = null;
  /** Vòng 16 — ủ mắm cá linh: hũ sành cạnh làng, 3 cá ủ 2 đêm thành mắm */
  private mamJar: { x: number; y: number; startedDay: number } | null = null;
  /** Vòng 22 — ruộng muối ven sông: nắng sớm kết tinh 2 đống muối mỗi sáng, mưa lớn làm tan; muối mang theo ủ mắm nhanh (1 đêm) hoặc bán ve chai $8 */
  private saltField: { x: number; y: number } | null = null;
  private saltPiles: number = 0;
  private salt: number = 0;
  private mamSalted: boolean = false;
  /** Vòng 22 — nuôi tằm lấy tơ (làng lụa Tân Châu): hái lá dâu cho tằm ăn 2 lần thì nhả tơ làm kén, thu kén bán $25/kén */
  private mulberry: { x: number; y: number; leaves: number } | null = null;
  private silkBasket: { x: number; y: number; fedDay: number; feedCount: number; cocoons: number } | null = null;
  private silkLeaves: number = 0;
  /** Vòng 24 — may áo bà ba bằng tơ: 2 kén tơ may 1 áo (1 lần/ván), mặc áo thì sợ tăng chậm 15% + đi nhanh 5% */
  private silkShirt: boolean = false;
  /** Vòng 22 — đê bao làng: góp 1 tre ở cọc đê cạnh đình, đủ 8 tre thì đê xong, chặn ngập triều cường */
  private dikePost: { x: number; y: number } | null = null;
  private villageDike: number = 0;
  private villageDikeBuilt: boolean = false;
  /** Vòng 22 — cồn cát giữa sông lúc nước ròng: trưa nước ròng nổi lên 3 điểm đồ quý, chiều nước lên là chìm mất */
  private sandbarSpots: { x: number; y: number; kind: string }[] = [];
  private sandbarDay: number = -1;
  /** Vòng 16 — trồng cây xoài: gieo 1 rau làm giống, 2 đêm sau hái 3 xoài cát */
  private mangoTree: { x: number; y: number; plantedDay: number } | null = null;
  /** Vòng 23 — trồng cây đu đủ: gieo 1 rau làm giống, lớn sau 1 đêm, ra 1 quả mỗi sáng (tối đa 3 quả rồi tàn); hái ăn +20 bụng hoặc bán $8 */
  private papaya: { x: number; y: number; plantedDay: number; fruits: number; total: number } | null = null;
  /** Vòng 23 — bụi chuối hái lá gói bánh tét: hái 2 lá/ngày (mang tối đa 6); 4 lá + 1 gạo gói bánh tét ở bếp */
  private bananaBush: { x: number; y: number; pickedDay: number } | null = null;
  private bananaLeaves: number = 0;
  /** Vòng 23 — cây so đũa hái bông nấu canh chua: mỗi sáng cây nở 2 bông, hái mang tối đa 6; 1 cá + 2 bông nấu canh chua bông so đũa ở bếp */
  private soDuaTree: { x: number; y: number; flowers: number } | null = null;
  private soDua: number = 0;
  /** Vòng 24 — trồng mía ven sông: mỗi sáng mọc 2 cây, chặt mang tối đa 4; đói thì ăn sống +15 bụng, 2 cây ép nước mía ở bếp */
  private sugarcane: { x: number; y: number; stalks: number } | null = null;
  private mia: number = 0;
  /** Vòng 24 — hái trầu cau biếu bà Tư ở sân làng: giàn trầu + cây cau ra 2 lá + 2 quả mỗi sáng, hái 1 bộ (1 lá + 1 cau) mang tối đa 2, biếu bà 1 lần/ngày +1 công đức */
  private betel: { x: number; y: number; leaves: number; nuts: number } | null = null;
  private betelSets: number = 0;
  private betelGiftDay: number = -1;
  private granny: { x: number; y: number } | null = null;
  /** Vòng 24 — trồng khoai lang: gieo 1 rau làm giống, 2 đêm sau đào 3 củ; đói thì nướng ăn +25 bụng/củ, no thì bán ve chai $8/củ */
  private sweetPotato: { x: number; y: number; plantedDay: number } | null = null;
  private potatoes: number = 0;
  /** Vòng 29 — trồng cây nghệ nấu cá kho nghệ: gieo 1 rau làm giống, 2 đêm sau đào 3 củ (mang tối đa 6); 1 cá + 1 nghệ kho nghệ ở bếp */
  private turmeric: { x: number; y: number; plantedDay: number } | null = null;
  private turmericRoots: number = 0;
  /** Vòng 25 — trồng cây sầu riêng: gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn); hái có 25% gai đâm -5 máu, ăn +35 bụng hoặc bán $20 */
  private durian: { x: number; y: number; plantedDay: number; fruits: number; total: number } | null = null;
  /** Vòng 27 — trồng cây mít: gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn); quả to ăn +40 bụng hoặc bán $25 */
  private jackfruit: { x: number; y: number; plantedDay: number; fruits: number; total: number } | null = null;
  /** Vòng 28 — trồng cây chôm chôm: gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn); ăn +30 bụng hoặc bán $18 */
  private rambutan: { x: number; y: number; plantedDay: number; fruits: number; total: number } | null = null;
  /** Vòng 25 — bụi lá dứa: mỗi sáng ra 2 lá, hái mang tối đa 6; 2 lá + 1 gạo nấu chè lá dứa ở bếp */
  private pandan: { x: number; y: number; leaves: number } | null = null;
  private pandanLeaves: number = 0;
  /** Vòng 25 — kéo co ở sân làng: chiều (0.3–0.45) chơi 1 ván/ngày với dân làng, thắng +$10 bớt 10 sợ, thua bớt 5 sợ */
  private tugRope: { x: number; y: number; day: number } | null = null;
  /** Vòng 26 — đá gà ở sân làng: ban ngày đá 1 trận/ngày với dân làng, cược $5, thắng +$15 bớt 10 sợ, thua mất $5 bớt 5 sợ */
  private cockRing: { x: number; y: number; day: number } | null = null;
  /** Vòng 26 — đánh bài tứ sắc ở sân làng: chiều tối (0.45–0.6) đánh 1 ván/ngày, cược $5, thắng +$12 bớt 10 sợ, thua mất $5 bớt 5 sợ */
  private tuSac: { x: number; y: number; day: number } | null = null;
  /** Vòng 27 — chơi ô ăn quan buổi sáng với trẻ con ở sân làng: sáng (0.05–0.3) chơi 1 ván/ngày, cược $3, thắng +$10 bớt 10 sợ, thua mất $3 bớt 5 sợ */
  private oAnQuan: { x: number; y: number; day: number } | null = null;
  /** Vòng 28 — chơi cờ cá ngựa buổi chập tối ở sân làng: chập tối (0.6–0.75) chơi 1 ván/ngày, cược $4, thắng +$12 bớt 10 sợ, thua mất $4 bớt 5 sợ */
  private horseChess: { x: number; y: number; day: number } | null = null;
  /** Vòng 25 — trồng cây ớt hiểm: gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); 1 cá + 1 ớt kho ớt hiểm ở bếp */
  private chili: { x: number; y: number; plantedDay: number } | null = null;
  private chiliPods: number = 0;
  /** Vòng 28 — trồng cây gấc: gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 4); 1 gấc + 1 gạo nấu xôi gấc ở bếp */
  private gac: { x: number; y: number; plantedDay: number } | null = null;
  private gacPods: number = 0;
  /** Vòng 28 — trồng dây bầu: gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); 1 cá + 1 bầu nấu canh bầu nấu cá ở bếp */
  private gourd: { x: number; y: number; plantedDay: number } | null = null;
  private bauPods: number = 0;
  /** Vòng 26 — trồng cây khế chua: gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); 1 cá + 2 khế kho khế ở bếp */
  private starfruit: { x: number; y: number; plantedDay: number } | null = null;
  private starfruitPods: number = 0;
  /** Vòng 27 — trồng cây cóc: gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); 1 cá + 1 cóc nấu canh chua cá cóc ở bếp */
  private hogPlum: { x: number; y: number; plantedDay: number } | null = null;
  private hogPlumPods: number = 0;
  /** Vòng 29 — trồng cây me: gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); 1 cá + 1 me nấu canh chua cá nấu me ở bếp */
  private tamarind: { x: number; y: number; plantedDay: number } | null = null;
  private tamarindPods: number = 0;
  /** Vòng 26 — hái rau đắng nấu lẩu cá kèo: bụi rau đắng mỗi sáng ra 2 nắm (mang tối đa 6); 1 cá + 2 rau đắng nấu lẩu cá kèo ở bếp */
  private bitterHerb: { x: number; y: number; leaves: number } | null = null;
  private bitterLeaves: number = 0;
  /** Vòng 27 — bụi lá gai: mỗi sáng ra 2 lá, hái mang tối đa 6; 2 lá + 1 gạo gói bánh ít lá gai ở bếp */
  private ramie: { x: number; y: number; leaves: number } | null = null;
  private ramieLeaves: number = 0;
  /** Vòng 28 — bụi sả: mỗi sáng ra 2 tép, hái mang tối đa 6; 1 cá + 1 sả kho sả ớt ở bếp */
  private lemongrass: { x: number; y: number; stalks: number } | null = null;
  private lemongrassStalks: number = 0;
  /** Vòng 29 — hái rau càng cua nấu gỏi: bụi rau càng cua mỗi sáng ra 2 nắm (mang tối đa 6); 2 càng cua + 1 trứng nấu gỏi rau càng cua ở bếp */
  private crabHerb: { x: number; y: number; leaves: number } | null = null;
  private crabHerbLeaves: number = 0;
  /** Vòng 25 — cây vú sữa có sẵn cạnh làng: mỗi sáng ra 1 quả (tối đa 2 quả trên cây), hái ăn +25 bụng hoặc bán $10 */
  private starApple: { x: number; y: number; fruits: number } | null = null;
  /** Vòng 27 — cây nhãn có sẵn cạnh làng: mỗi sáng ra 1 chùm (tối đa 2 chùm trên cây), hái ăn +20 bụng hoặc bán $12 */
  private longan: { x: number; y: number; fruits: number } | null = null;
  /** Vòng 23 — đánh đu ở sân làng: ban ngày chơi đu 1 lần/ngày, bớt 20 sợ, +5 máu */
  private swing: { x: number; y: number; day: number } | null = null;
  /** Vòng 23 — ghe thu mua rau ở chợ nổi: sáng ghe neo ở bến, bán 3 rau muống lấy $14, 1 lần/ngày */
  private produceBoat: { x: number; y: number } | null = null;
  private produceSoldDay: number = -1;
  /** Vòng 16 — kho lúa chung: gửi gạo vô kho, mỗi bình minh nhà nào ăn được gạo kho thì góp đạn nhiều hơn */
  private granary: { x: number; y: number; rice: number } | null = null;
  /** Vong 14 — trong dua nuoc lay la lop nha: trong ven rach ton 1 dua lam giong, qua 3 dem hai 2 tau la — lop mai dot khong ton tre, nha lop la dua khong dot mua mua sau do */
  private nipa: { x: number; y: number; plantedNight: number }[] = [];
  private nipaLeaves = 0;
  private nipaRoofed = new Set<number>();
  private lotusPods = 0;
  /** Vong 13 — trau keo xe cho lua: xe cho lua canh lang, ngay gat E thue trau keo mot chuyen cho 4 lon gao ve kho; 2 chuyen/ngay, trau met thi cho an 1 rau */
  private riceCart: { x: number; y: number } | null = null;
  private cartTripDay = -1;
  private cartTripCount = 0;
  /** Vong 12 — nuoi ca chep trong ao sen: tha 2 ca chep $20 luc sen dang moc, ca lon sau 3 dem — ban $60 hoac tha phong sinh +2 cong duc */
  private carpDay = -1;
  private carpCount = 0;
  /** Vong 14 — tha ca chep tien Ong Tao: ngay 7, 14, 21... o ao sen tha 1 ca chep phong sinh — duoc 1 bua ho menh, dem do so tang cham mot nua */
  private taoBlessNight = -1;
  private taoDoneDay = -1;
  private herbs = 0;
  /** Vong 8 — tre con tha dieu giay bao gio: chieu ra xem dieu doan gio, bao bao sap ve hay troi yen */
  private kiteSpot: { x: number; y: number } | null = null;
  private kiteReadDay = -1;
  /** Vong 9 — dan non la: chieu dan non gan lang, 1 tre dan 1 non; doi non do nang trua, non thua ban $8 */
  private hatWeave: { x: number; y: number } | null = null;
  /** Vong 14 — dan gio tre ban cho: o chieu dan non, da doi non roi thi dan 1 tre thanh 1 gio (toi da 3) — ban cho noi $12/gio, do lo day them 1 ca */
  private baskets = 0;
  /** Vong 18 — phao Tet: mua o cho noi $12/cai, mang toi da 5, dem dot phao xua Nguoi Chim trong 500 */
  private firecrackers = 0;
  /** Vong 10 — nuoi ong lay mat: to ong rung duoi cay gan lang, moi sang co them 1 mat (toi da 2); E hun khoi 1 dau lay mat an toan, khong khoi thi bi ong dot -5 mau */
  private wildHive: { x: number; y: number } | null = null;
  private hiveHoney = 0;
  /** Vong 10 — cai thien C: hun khoi ong mot lan thi ong hien ca ngay, lay mat lan nua khong ton dau, khong bi dot */
  private hiveSmokedDay = -1;
  private wearingHat = false;
  /** Vong 9 — dom dom bo lo: dem KHONG_TRANG, dom dom bay tren bai co kho; du 3 con thanh 1 lo den sang ca dem, ma lai khong dam sa xuong */
  private fireflySpots: { x: number; y: number }[] = [];
  private fireflies = 0;
  private fireflyJars = 0;
  /** Vong 9 — bep lua dem quay quan: dem ngoi ben bep lua, so giam dan; E nghe chuyen ma 1 lan/dem, biet diem dem mai */
  private firesideDay = -1;
  /** Vong 9 — nuoi ca loc trong lu: ca loc mua tha vo lu nuoc mua, 3 ngay sau ban $25/con (toi da 3 con) */
  private locInJar = 0;
  private locJarDay = -1;
  private locFedDay = -1;
  /** Vong 13 — nuoi ca ro trong lu nuoc mua: tha 3 ca ro $10, lon sau 2 dem — nuong an +25 bung hoac ban $25; mua lon ca nhay ra ngoai, phai bat lai */
  private roInJar = 0;
  private roJarDay = -1;
  private roFedDay = -1;
  private roLoose: { x: number; y: number; t: number }[] = [];
  private roEscapeT = 0;
  /** Vong 9 — cau doi Tet dan cua: mua $15 o cho noi, dan truoc cua nha, dem do Nguoi Chim ne cua nhu den long ma ma khong ton dau */
  private couplets = 0;
  private coupletDoors: number[] = [];
  /** Mộ gió: a wooden marker for each villager the drowned took; incense there calms the coming night */
  private graves: { x: number; y: number; day: number }[] = [];
  /** Chuồng heo: feed the pig scraps once a day; after three feeds it sells at the market */
  private sty: { x: number; y: number; fed: number; day: number } | null = null;
  /** Điên điển bushes on the low banks: yellow blossoms in the flood season (from night 2) */
  private dienDien: { x: number; y: number; day: number }[] = [];
  /** Vong 21 — cay ban chan song: trong ven song 1 tre/cay, toi da 4, lon sau 2 dem thi nha trong 350 khong ngap */
  private banTrees: { x: number; y: number; day: number; fruitDay: number }[] = [];
  /** Vong 19 — bong sung no sang som tren mat nuoc gan lang: hai ban $4/bong, doi thi an +15 bung */
  private lilies: { x: number; y: number; taken: boolean }[] = [];
  /** Blade honed on the whetstone by the well: sharper until the next dawn */
  private sharp = false;
  /** Bùn non: soft sucking mud patches on the flats; you sink if you stand in them, dash to break free */
  private quicksand: { x: number; y: number; r: number }[] = [];
  private sinkT = 0;
  /** Quán cà phê cóc in the square, open early: a glass of cà phê sữa đá puts a spring in your step till noon */
  private cafe: { x: number; y: number; day: number } | null = null;
  private coffeeT = 0;
  /** Belongings left in a house given up to the flood: salvage them once the water drops */
  private salvage: { x: number; y: number }[] = [];
  /** Chó Mực đánh hơi đồ chìm: 4 điểm mỗi ngày trên bùn lúc nước ròng, Mực sủa và chạy tới */
  private sunkSpots: { x: number; y: number; gold?: boolean }[] = [];
  /** Vong 21 — cui troi sau dem trieu cuong: sang sau dem TRIEU_CUONG, 3 khuc cui dat len bo gan lang, luom +1 tre/khuc */
  private driftwood: { x: number; y: number }[] = [];
  private sunkDay = -1;
  private sunkFound = 0;
  /** Bãi bồi sau lũ: ngày sau lũ có gấp đôi điểm đồ chìm (8 thay vì 4), Mực đánh hơi được nhiều hơn */
  private mudflatDay = -1;
  /** Vong 6 — bai vang sau lu: sang sau dem TRIEU_CUONG, do chim duoi bun thanh vang vun / ngoc trai */
  private goldBeachDay = -1;
  private sunkCap = 4;
  /** Vong 7 — vit an ngoc trai de trung vang: vit gan cho dao ngoc trai thi an mat, sang sau de trung vang ban $50 */
  private pearlFed = 0;
  /** Vó bè: big lift nets on the bank; lower one, wait, haul it up full of fish */
  private liftNets: { x: number; y: number; dir: number; down: boolean; t: number }[] = [];
  /** Vong 7 — luoi giang song qua dem: giang chieu, sang thu ca; luoi muc sau 3 dem, dem nao cung vuong chan Nguoi Chim loi qua */
  private riverNet: { x: number; y: number; nights: number; patched: boolean } | null = null;
  /** Vong 10 — dat do bat ca qua dem: dat chieu o me nuoc ton 1 tre, sang thu ca vo bep, co hom dinh luon to ban $15 */
  private fishTrap: { x: number; y: number } | null = null;
  /** Vòng 16 — quăng chài bắt cá: đứng chỗ nước nông ban ngày, quăng chài 1 lần/ngày */
  private castNetDay = -1;
  private castNetFx: { x: number; y: number; t: number } | null = null;
  /** Vong 14 — bay ca thoi loi tren bai bun luc nuoc rong: dat bay tre luc trua, chieu thu 2-3 con — doi thi nuong an +20 bung, khong thi ban $8/con; de qua dem thi bay troi mat */
  private mudTraps: { x: number; y: number }[] = [];
  /** Vong 20 — ong tre bat luon: dat chieu, sang ra thu luon */
  /** Vong 20 — vot luc binh u phan: ngay vot gan nhat (1 lan/ngay) */
  private compostDay = -1;
  private eelTubes: { x: number; y: number }[] = [];
  /** Rơm stacks left on cut paddies: cover to hide in at night, and they burn */
  private haystacks: { x: number; y: number }[] = [];
  /** A hammock strung between two posts in the village: a noon nap skips ahead and restores you */
  private hammock: { x: number; y: number; day: number } | null = null;
  /** Fish stunned belly-up by a bolt on the water: wade over to scoop them */
  private stunFish: { x: number; y: number; t: number; land?: boolean; vx?: number; vy?: number; loc?: boolean }[] = [];
  /** A storm that may end in a rain of fish swept up by a waterspout */
  private fishRain = false;
  /** The storm tears branches off the trees: bamboo to gather once it passes */
  private branchDrop = false;
  /** Cá nược: a river dolphin surfacing now and then of a morning; seeing it brings luck */
  private dolphin: { x: number; y: number; t: number; seen: boolean } | null = null;
  /** Lu hứng nước mưa beside the well: fills in the rain, a cool drink at noon */
  private rainJar: { x: number; y: number; fill: number } | null = null;
  /** A softshell turtle nest on the bared mud at low tide: dig the eggs before the water comes back */
  private turtleNest: { x: number; y: number } | null = null;
  /** Mưa đá: some storms carry hail that pelts anyone out in the open */
  private hail = false;
  private hailTick = 0;
  /** Where the rainbow touches down: a glint to reach before it fades */
  private rainbowFoot: { x: number; y: number } | null = null;
  /** Small kit bought from the trader: fan, a good nón lá, straw sandals */
  private kit = new Set<string>();
  /** Hò đối đáp: villagers at work singing back and forth; a phrase every few seconds */
  private hoT = 0;
  /** A family stranded on a hummock by the high water, waving for help until dusk */
  private stranded: { x: number; y: number } | null = null;
  /** Đám cưới: one wedding day a run; the bridal procession walks in from the pier */
  private weddingDay = 2;
  /** Vong 10 — dam cuoi lang: ngay cuoi, E mung $20 o san lang thi ca lang vui — dem do so tang cham mot nua, dan quan ban manh hon, co dau chu re don vo nha trong */
  private weddingGiftNight = -1;
  /** Đoàn hát bội: a travelling opera troupe plays one day a run on a stage by the square */
  private operaDay = 3;
  private stage: { x: number; y: number } | null = null;
  private operaT = 0;
  /** Vong 8 — dem hat boi o san dinh: dem TRANG_RAM dung san khau, ngoi coi thi ca lang het so, dan quan dem do ban manh hon */
  private operaNight = -1;
  private operaWatchedNight = -1;
  /** Vong 19 — mua lan dem ram: doi lan ghe san dinh dem TRANG_RAM, mung $10 thi ca lang vui */
  private lionNight = -1;
  private lionTippedNight = -1;
  /** Vòng 24 — múa rối nước ở vũng gương đêm rằm: rối gỗ múa trên mặt nước lặng, coi 1 lần/đêm bớt 15 sợ + $5 lì xì */
  private puppetNight = -1;
  private puppetWatchedNight = -1;
  private lionPos: { x: number; y: number } | null = null;
  /** Vong 19 — cai thien A: Muc sua bao truoc khi Nguoi Chim toi gan lang ban dem (hoi sau moi sua lai) */
  private warnBarkT = 0;
  /** Vong 19 — cai thien B: het dan hoan toan thi bao ro (hoi sau moi bao lai) */
  private dryFireT = 0;
  /** Vong 10 — ghe don ca tai tu tren song: toi ghe ghe ben, E ngoi nghe thi ca lang bot so, dan quan dem do ban chuan hon */
  private songBoat: { x: number; y: number } | null = null;
  private songHeardNight = -1;
  /** Vong 19 — ghe ve chai mua sat vun: sang neo o ben, ban 1 sat lay $18, toi da 3 sat/ngay */
  private scrapBoat: { x: number; y: number } | null = null;
  private scrapSoldDay = -1;
  private scrapSold = 0;
  /** Vong 11 — banh bo thot not dem: toi ba ban banh ganh ngang san dinh, mua $5 mang ve; an trong dem thi no bung +10 mau, de qua dem thi thiu, an vao dau bung -10 mau */
  private cakeSeller: { x: number; y: number } | null = null;
  private cakesHeld = 0;
  private cakeStale = false;
  /** Vong 12 — ganh che dau xanh dem: toi ganh che dau xanh ghe san dinh, mua $8 mot chen an tai cho: no bung, +15 mau, che nong bot 20 so */
  private cheVendor: { x: number; y: number } | null = null;
  /** Vong 13 — ganh keo keo dem: chieu toi ganh keo keo ghe san lang, mua $3 mot cay: no bung it, bot 10 so, tre con bu lai xem keo kẹo */
  private keoVendor: { x: number; y: number } | null = null;
  private keoBoughtNight = -1;
  /** Vong 12 — cai thien E: chen che thu hai trong cung mot dem chi $5 (ba ban quen mat giam gia) */
  private cheBoughtNight = -1;
  /** Vong 11 — dua ghe ngo dem ram: dem TRANG_RAM, dat cuoc $20 o ben chieu toi; ghe lang thang duoc $50, ca lang vui dem do */
  private raceBetNight = -1;
  private raceWon = false;
  private raceStart: { x: number; y: number } | null = null;
  /** Vong 10 — dem vui (don ca / dam cuoi): dan quan dem do ban manh hon, so tang cham mot nua */
  private cheerNight = -1;
  /** Bubbling clam beds on the bared mud (low tide only) */
  private clams: { x: number; y: number }[] = [];
  private clamT = 5;
  /** Old unexploded bombs half-buried in the fields: a shot sets them off */
  private bombs: { x: number; y: number }[] = [];
  /** Cây sung near the village: ripe figs to pick once a day each */
  private figs: { x: number; y: number; day: number }[] = [];
  /** Chai thư: a bottle washed up on the bank with an old letter inside */
  private bottle: { x: number; y: number } | null = null;
  /** Dân làng tuần đêm: two youths walking the village bounds with torches */
  private patrolShoutT = 0;
  /** Frogs out on the paddy dikes after rain, to be caught */
  private frogs: { x: number; y: number; t: number }[] = [];
  /** Vong 21 — tom cang xanh dem: ban dem tom cang len bo song gan lang, E bat — doi thi nuong an +20 bung, khong thi de danh nuong muoi ot */
  private prawns: { x: number; y: number; t: number }[] = [];
  private prawnT = 0;
  /** Vòng 28 — cải thiện D: đêm Mực sủa báo tôm càng xanh lần đầu lên bờ (1 lần/đêm) */
  private prawnBarkDay = -1;
  /** Vòng 26 — bắt rắn nước đêm: ban đêm rắn nước bò lên bờ sông gần làng, E bắt bán $12, 20% bị cắn -8 máu */
  private snakes: { x: number; y: number; t: number }[] = [];
  private snakeT = 0;
  /** Vòng 27 — cải thiện E: đêm Mực sủa báo rắn nước lần đầu bò lên bờ (1 lần/đêm) */
  private snakeBarkDay = -1;
  private tomCang = 0;
  /** Vong 21 — choi de: de tren bai co ban ngay, toi da 3 con dem ve da o dinh */
  private crickets: { x: number; y: number; t: number }[] = [];
  private cricketT = 0;
  private cricketsCaught = 0;
  private cricketFightDay = -1;
  /** Vong 18 — soi muc dem song sau: soi den 1 lan/dem, 3 con muc tu ve anh sang trong 45 giay, vot ban $15/con */
  private squids: { x: number; y: number; t: number }[] = [];
  private squidLitDay = -1;
  /** Vong 18 — bat cua dong dem: dem cua bo len bo ruong/bai bun, toi da 4 con, bat ban $5, 20% bi kep cang -3 mau */
  private crabs: { x: number; y: number; t: number }[] = [];
  private crabSpawnT = 0;
  /** Vong 18 — dau chan bun: Nguoi Chim loi qua dat kho de lai vet bun mo dan, lan dau lan theo */
  private mudPrintT = 0;
  /** Vong 15 — soi ech dem mua: dem mua ech ra bo ruong, dem spawn tung con */
  private frogSpawnT = 0;
  private wasRaining = false;
  /** Rùa Vàng: the golden turtle surfaces in the river now and then by day */
  private turtle: { x: number; y: number; t: number } | null = null;
  private turtleDone = false;
  /** Lotus patches in the bank shallows: seed pods to pick once a day */
  private lotus: { x: number; y: number; day: number; rootDay?: number }[] = [];
  private lettersRead = 0;
  private static readonly LETTERS: [string, string][] = [
    ['Thư của má', 'Con ơi, nước lên nhanh quá. Má gửi theo con nước mấy dòng này, lỡ con có về thì nhớ: nồi cơm má để trên gác, chìa khóa cột dưới chân bàn thờ. Đừng lội ra sông lúc trời tối nghe con.'],
    ['Thư anh lái đò', 'Đêm qua tui chở một người khách lạ qua sông. Ổng không có bóng. Tới giữa dòng ổng nói: "Đừng chở ai qua đây nữa." Rồi biến mất. Từ bữa đó tui bỏ nghề.'],
    ['Thư ông giáo làng', 'Nước đen không phải nước sông. Tui múc lên để lắng ba ngày, nó không trong. Đổ xuống đất, cỏ chết một vòng tròn. Ai đọc được thư này thì đừng uống nước đọng ngoài đồng.'],
    ['Thư cô Út', 'Anh Hai ơi, em chờ anh ở bến tới tối mới về. Ghe ai ngang qua em cũng ngó. Nếu anh còn sống thì đốt một ngọn đèn trên cây sung đầu làng, em nhìn là biết.'],
    ['Thư người lính cũ', 'Mấy quả bom tụi tui chôn hồi đó vẫn còn nằm ngoài ruộng, tui cắm cọc đỏ đánh dấu. Ai gặp thì tránh xa, mà nếu Người Chìm kéo tới đông, một phát súng là đủ.'],
    ['Thư bà mụ', 'Đêm nay tui đỡ đẻ cho một đứa nhỏ giữa lúc nước dâng. Đứa nhỏ khóc to lắm, tụi nó ngoài kia nghe mà rút đi. Tui tin tiếng người sống còn mạnh hơn nước đen.'],
    ['Thư thầy cúng', 'Ông bà mình dặn: muối hột rắc ngang cửa, ma không dám bước qua. Nhang thắp trên miếu, thành hoàng phù hộ. Đừng có cười, đó là chuyện thiệt.'],
    ['Thư không ký tên', 'Tụi nó không phải ma. Tụi nó là người làng mình, chìm theo con nước năm đó. Nếu bạn hạ tụi nó, xin thắp giùm một nén nhang. Họ chỉ muốn về nhà.'],
  ];
  private procession: { t: number; x0: number; y0: number; x1: number; y1: number } | null = null;
  private hoStep = 0;
  /** Miếu Ông Địa: a little earth-god shrine; a coconut offered by day brings luck (more cash) until dawn */
  private ongDia: { x: number; y: number } | null = null;
  private lucky = false;
  private luckDay = -1;
  /** Đèn trời rising into the night sky */
  private skyLanterns: { x: number; y: number; h: number; t: number }[] = [];
  /** Where packs of drowned just came ashore: shown as red arrows at the screen edge for a few seconds */
  private packWarn: { x: number; y: number; t: number }[] = [];
  private leechT = 0;
  private dryT = 0;
  private alarmNight = -1;
  /** Vong 6 — sao bang uoc dem khong trang: dem KHONG_TRANG co 3 manh sao roi xuong dong, E nhat roi doi o lo ren lay dan hoac bua */
  private starShards: { x: number; y: number }[] = [];
  /** Vong 10 — soi guong nuoc dem ram: dem TRANG_RAM co vung nuoc lang gan lang, E soi thay diem — biet cho do chim nhieu nhat, sang sau them 2 diem do chim */
  private mirrorSpot: { x: number; y: number } | null = null;
  private mirrorNight = -1;
  private mirrorBonusDay = -1;
  private starHeld = 0;
  private starTrade = 0;
  /** Ma xó: little thieving spirits that slip in at night for the pantry and the cash box */
  /** Chuột đồng after the pantry at night, and the cat that hunts them */
  private rats: { x: number; y: number; t: number; fed: boolean }[] = [];
  private ratT = 20;
  /** Vong 12 — dot rom hun chuot dong: ban ngay dot dong rom ton 1 dau, chuot chay ra, E bat duoc toi da 3 con ban $5/con */
  private fieldRats: { x: number; y: number; t: number; face: number }[] = [];
  private cat: { x: number; y: number; t: number; face: number; pounce: number } | null = null;
  private maXo: { x: number; y: number; hp: number; loot: string | null; t: number; hurt: number; ex: number; ey: number }[] = [];
  /** Bản đồ nhỏ: a shrunk picture of the land and water, refreshed every few seconds; M blows it up */
  private miniBase: HTMLCanvasElement | null = null;
  private miniT = 0;
  private bigMap = false;
  /** Stakes the player drives in to find a spot again (N); up to 3, oldest pulled first */
  private marks: { x: number; y: number; n: number }[] = [];
  private markN = 0;
  /** Con trâu: graze, ride, gore */
  private buffalo = new Buffalo();
  private hasBuffalo = false;
  /** Thuê trâu cày ruộng: việc đang làm + số ô đã thuê hôm nay (mệt sau 2 ô, cho ăn 1 rau thì cày tiếp được) */
  private buffaloJob: { x: number; y: number; pd: Paddy } | null = null;
  private buffaloPlowedDay = -1;
  private buffaloPlowedCount = 0;
  /** Vong 6 — trau de nghe: nuoi trau du 3 dem thi de nghe; nghe lon sau 2 dem nua thi cay them duoc 1 o ruong moi ngay */
  private calf = new Buffalo();
  private hasCalf = false;
  private calfAge = 0;
  private buffaloDays = 0;
  /** Vong 12 — lop mai la che nang cho trau: trua nang E gan trau ton 2 tre lop mai la, trau khoe cay them duoc 1 o ruong moi ngay */
  private buffaloRoof: { x: number; y: number } | null = null;
  /** Cá sấu in the shallows and on the mud */
  private crocs: Croc[] = [];
  private crocTeethGiven = false;
  /** Thuyền ma: a ghost junk drifting down the river on some nights */
  private ghostBoat: GhostBoat | null = null;
  /** Đình làng: the communal house, built up level by level for lasting boons */
  /** Vong 20 — cai dai phat thanh canh dinh: nghe 1 lan/ngay, biet diem dem nay */
  private radioSpot: { x: number; y: number } | null = null;
  private radioDay = -1;
  private dinh: { x: number; y: number } | null = null;
  /** Vong 17 — to yen tren dinh: yen ve lam to tu dem 2, sang som hai to ban $100 nhung mat 1 cong duc, de yen thi moi sang yen tha qua ve */
  private swallowNest: { x: number; y: number; harvested: boolean } | null = null;
  private dinhLv = 0;
  /** Vong 15 — le khai ha dau nam o dinh: ngay dau nam cung 1 ga + $15, ca tuan gat gap doi, Nguoi Chim keo len it hon 10% */
  private khaiHaUntil = -1;
  private dinhSaveNight = -1;
  /** Bản đồ kho báu: torn pieces dropped by the drowned; three show where to dig */
  private mapPieces = 0;
  private treasure: { x: number; y: number } | null = null;
  /** Ghe chợ đen: a dark boat that ties up near the village late at night with rare goods */
  private blackBoat: { x: number; y: number; bought: boolean } | null = null;
  /** Anh Sáu dân quân: stands guard at the square by day; hired, he follows you through the night with his rifle */
  private militia: { x: number; y: number; postX: number; postY: number; hired: boolean; hp: number; cd: number; face: number; shotT: number } | null = null;
  /** Thử thách đêm: one dare per night, paid at dawn if kept */
  private dare: { kind: 'MELEE' | 'NO_TAKEN' | 'DRY' | 'KILLS'; goal: number; n: number; failed: boolean } | null = null;
  /** Ông thầy bói: sits by the square by day; what he foretold for the coming night is kept to */
  private teller: { x: number; y: number } | null = null;
  private tellerDay = -1;
  private foreFolk: FolkId | null = null;
  /** Dân kể chuyện bên bếp lửa: ngày (nightNumber) đã nghe kể chưa, nghe rồi thì biết trước điềm đêm */
  private storyDay = -1;
  /** Tổ ong vò vẽ: nests in the trees and the swarms let loose from them */
  private hornetNests: WaspNest[] = [];
  private swarms: Swarm[] = [];
  private stingT = 0;
  /** Skills in effect: war cry seconds and its boost, slow heal */
  private cryT = 0;
  private cryBoost = { dmg: 0, rof: 0 };
  private healT = 0;
  private healRate = 0;
  /** Quái vật cổ tích: shots in flight (boulders, roots), tales already met this run, the flood Thủy Tinh raised */
  private folkShots: { kind: 'ROCK' | 'ROOT'; sx: number; sy: number; x: number; y: number; t: number; T: number }[] = [];
  private folkSeen: FolkId[] = [];
  private folkFlood = 0;
  private folkRootT = 0;
  /** Cấp độ & thuộc tính, only in endless */
  character: Character | null = null;
  /** Vòi rồng: a waterspout crossing the land in a big storm (xem src/sky_events.ts). */
  spout = new Waterspout();
  /** Cầu khỉ: bamboo bridges you built across narrow water */
  private monkeyBridges: { x0: number; y0: number; x1: number; y1: number }[] = [];
  /** Nhật ký: one page per night, written at dawn from what happened (xem src/diary.ts). */
  diary = new Diary();
  /** Nghề truyền đời: crafts learned from the village elders */
  private crafts = new Set<string>();
  /** Vẽ bùa: the talisman you are drawing at the shrine (stroke sequence, progress, time left) */
  private talisman: { seq: string[]; done: number; t: number; failed: boolean; end: number } | null = null;
  private talismanDay = -1;
  private keysPrev = new Set<string>();
  /** Trẻ con: kids playing tag in the square by day; some nights one has wandered off */
  private kids: { x: number; y: number; vx: number; vy: number; seed: number }[] = [];
  /** Vong 17 — day tre hoc chu o san lang: chieu day 1 lan/ngay, +1 cong duc, bot 10 so */
  private teachDay = -1;
  private lostKid: { x: number; y: number; state: 'LOST' | 'FOLLOW'; name: string } | null = null;
  /** Người đi lạc trong sương: sáng sương mù có người lạ lạc ngoài đồng, dắt về làng trước trưa thì được thưởng */
  private wanderer: { x: number; y: number; state: 'LOST' | 'FOLLOW'; name: string } | null = null;
  private wandererDay = -1;
  private councilPending = 0;
  private dikeNight = -1;
  /** Rắn hổ mây: the giant snake of full-moon nights */
  private hoMay: HoMay | null = null;
  /** Xác ghe đắm: wrecks on the river slope, bared only at the lowest ebb */
  private wrecks: { x: number; y: number; e: number; looted: boolean; seed: number }[] = [];
  /** Night critters on the mud flats: ba khía crabs and eels to catch by hand */
  private critters: { x: number; y: number; vx: number; vy: number; eel: boolean; t: number; keo?: boolean }[] = [];
  private critterT = 0;
  /** Ma cây đa: haunted banyans whose roots grab at night */
  private banyans: Banyan[] = [];
  private banyanGrabT = 0;
  /** Đờn ca tài tử: a quiet night by the fire, someone plays the zither */
  private songT = 0;
  private songNote = 0;
  private songStep = 0;
  /** Bến đò âm phủ: seconds left of the ferry scene after you fall; good deeds pay the fare */
  private ferryT = 0;
  private deeds = 0;
  /** Bến đò đưa dân qua sông: một chuyến mỗi ngày, 2-3 dân, 14 s, Người Chìm chạm tới xuồng là mất một người */
  private ferryTrip: { count: number; t: number } | null = null;
  private ferryTripDay = -1;
  /** Vong 19 — va xuong ben do: Nguoi Chim niu xuong lam thung, sang sau E va 1 tre moi cho do duoc */
  private ferryDamaged = false;
  /** Lò rèn đúc đạn theo ngày: 1 sắt + 1 than mỗi mẻ, tối đa 3 mẻ mỗi ngày, đúc xong thì nòng súng nguội hẳn */
  private forgeMadeDay = -1;
  private forgeMade = 0;
  /** Đạn bạc trong băng: mỗi viên bạc tiêu 1 viên, gấp đôi với ma lai / ma trơi / ghe ma */
  private silverAmmo = 0;
  /** Đêm hội thả đèn trời đêm rằm: đốt ở sân đình, 1 dầu + 1 tre mỗi đèn, tối đa 3 đèn, xua ma lai và hết sợ đêm đó */
  private fullMoonLanterns = 0;
  private fullMoonDay = -1;
  /** Tủ thuốc làng cạnh giếng: 1 rau + 1 cá chế thuốc, chữa cửa nhà và dân quân, dân gác mạnh hơn đêm đó */
  private medBoostNight = -1;
  private medUsedDay = -1;
  /** Vong 5 — den long ma: cua nha duoc treo den thi dem do Nguoi Chim ne cua do */
  private ghostLanternDoors: number[] = [];
  /** Vong 5 — bong trang: Nguoi Chim khong lo dem trang mau, khong giet duoc, chi du ra khoi lang bang mo dinh */
  private moonShadow: Zombie | null = null;
  private moonShadowLured = false;
  /** Vong 5 — vu mua boi thu: dem ram qua thi hom sau gat gap 3 */
  /** Vong 5 — ca loc nhay len bo khi mua lon: hoi chieu giua cac dot */
  private locRainT = 0;
  /** Vong 5 — so cong duc o dinh: da mo so thi E lan nua doi 5 cong duc lay bua */
  private meritReady = false;
  /** Gian bếp: what you have brought home to cook */
  private pantry = { CA: 0, GAO: 0, TRUNG: 0, RAU: 0 };
  /** Rau muống patches in the shallows: pick a bunch once a day each */
  private rauMuong: { x: number; y: number; day: number }[] = [];
  /** Vong 15 — be rau muong noi tren song: be tre troi gan lang, hai rau moi sang; ca tu duoi be nen cau gan be de dinh hon */
  private raft: { x: number; y: number; day: number } | null = null;
  /** Chim báo bão: storks hurrying home across the sky before a storm */
  private storks: { x: number; y: number; s: number }[] = [];
  private stormWarned = false;
  /** Lễ hội: one festival day each run (the morning after night festivalNight) */
  private festivalNight = 1;
  private festival: 'NONE' | 'RAM' | 'GIO' | 'CHO_HOA' | 'TRUNG_THU' | 'TET' = 'NONE';
  /** Vong 12 — ong do viet so cau an dem Tet: ngay Tet ong do ngoi o dinh viet so $10, dan so truoc cua dinh thi dem do Nguoi Chim keo len it hon 20% */
  private scholar: { x: number; y: number } | null = null;
  private scrollsHeld = 0;
  private prayerNight = -1;
  /** Vong 13 — ba do cung sao giai han dem ram: dem TRANG_RAM ba do ngoi o dinh, E cung $15 thi dem do so tang cham mot nua va khong bi ma am */
  private starPriestess: { x: number; y: number } | null = null;
  private starBlessNight = -1;
  private festivalKind: 'RAM' | 'GIO' | 'CHO_HOA' | 'TRUNG_THU' | 'TET' = 'RAM';
  /** The people of the village and the doors they shut at night */
  private people: Villager[] = [];
  private doors: Door[] = [];
  /** Ma Nắng: the noon ghost that shows when you are close to sunstroke */
  private maNang: { x: number; y: number; t: number } | null = null;
  /** Living tall grass on the dry high ground (river maps) */
  private tallGrass: TallGrass | null = null;
  private grassStanding: Clump[] = [];
  private grassMovers: { x: number; y: number }[] = [];
  private nightKillsTold = 0;
  private idleT = 0;
  private idleX = 0;
  private idleY = 0;
  /** Thrown bamboo torches: fly in an arc, then burn where they land as a light (and a lure) — xem src/torches.ts. */
  torches = new TorchSystem();

  /** The shared objects a torch can touch, built fresh per call (cheap plain object). */
  private torchCtx(): TorchCtx {
    return {
      player: this.player,
      village: this.village,
      delta: this.terrain.delta,
      chemistry: this.chemistry,
      wildlife: this.wildlife,
      weather: this.weather,
      particles: this.particles,
      sound: this.sound,
      narrator: this.narrator,
      hidden: this.hidden,
      aimTarget: () =>
        this.input.hasMouseMoved
          ? this.camera.screenToWorld(this.input.mouseX, this.input.mouseY)
          : { x: this.player.x + Math.cos(this.player.aimAngle) * 240, y: this.player.y + Math.sin(this.player.aimAngle) * 240 },
      onLandedRedirect: (x, y) => {
        this.lastSeenX = x;
        this.lastSeenY = y;
        this.particles.spawnFloatingText('Tụi nó quay đầu về phía ánh lửa', x, y - 40, '#ffd27a', 11);
      },
      onLightsChanged: () => this.rebuildLightPoints(),
    };
  }
  /** Soft-drawn rain puddles (their cells live in the chemistry grid) */
  private puddles: { x: number; y: number; r: number; life: number; max: number; seed: number }[] = [];
  /**
   * Lũ quét: once a run, on the second day, the river drains strangely low (crates lie on the bed),
   * then a white wall of water sweeps the lowland west to east, shoving and battering all in its path.
   */
  private flood: { phase: 'DRAIN' | 'WAVE' | 'AFTER'; t: number; front: number } | null = null;
  private floodDone = false;
  private floodAt = 0.3;
  /** Xuồng plying the river by day; some are floating vendors selling hot food */
  private boats: Boat[] = [];
  private boatT = 6;
  private hungerTick = 0;
  private hungerWarned = false;
  private maDaT = 8;
  private maDaTick = 0;
  /** Khách lạ: someone at the village edge in the dead of night begging to be let in. Maybe a person. */
  private stranger: { x: number; y: number; fake: boolean; growlT: number; callT: number } | null = null;
  private bellT = 0;
  private bellX = 0;
  private bellY = 0;
  /** Crouched in a thicket at night, unlit and quiet: the drowned lose you and search where they last saw you */
  hidden = false;
  /** Seconds until you can hide again after making noise (gunfire, dashing) */
  private noiseT = 0;
  private lastSeenX = 0;
  private lastSeenY = 0;
  /** Coconuts shot down from palm crowns: falling (h > 0) they bonk whatever is under them, landed they wait to be picked up */
  private coconuts: { x: number; y: number; h: number; v: number }[] = [];
  /** How many coconuts each palm has left to drop (keyed by palm index) */
  private palmNuts = new Map<number, number>();
  /** Nỗi Sợ, 0..100: rises in the dark, falls in light, by day and near Mực; high fear shakes your aim and shows things */
  fear = 0;
  private ghosts: { x: number; y: number; t: number; life: number }[] = [];
  /** Sleeping Người Chìm nests guarding chests out on the mud flats */
  private nests: Nest[] = [];
  private whisperT = 0;
  /** Heartbeat clock while Út Bóng holds her breath */
  private heartbeatTimer = 0;
  // Bến Đầu Nguồn day/night loop
  private nightNumber: number = 0;
  /** Times the player has been dragged back to the village at dawn instead of dying (max 2) */
  private scars: number = 0;
  /** Chapter 2: found the xuồng ba lá (fast across deep water) */
  private hasSkiff: boolean = false;
  /** Bè chuối: seconds of floating left on a banana raft */
  private raftT = 0;
  private blackWaterTick: number = 0;
  /** Set by finishChapter so the end dialog tells the story instead of arena stats */
  private pendingStory: { badge: string; title: string; text: string; waveLabel: string; killsLabel: string; playLabel: string } | null = null;
  private lastHitBy: string = 'không rõ';
  /** Kills per damage kind during the current night, and what the horde adapted to */
  private nightKills: Record<Exclude<AdaptKind, 'NONE'>, number> = { FIRE: 0, SHOCK: 0, BLAST: 0, LEAD: 0 };
  private hordeAdaptation: AdaptKind = 'NONE';
  private prevDayTime: number = 0;
  private tideSyncTimer: number = 0;
  /** Campfires + built lanterns, fed to the lighting pass */
  private lightPoints: { x: number; y: number }[] = [];
  private lanternLights: { x: number; y: number }[] = [];
  /** Quầng ấm bake sẵn cho đèn lồng/hoa đăng (1 sprite radial gradient, vẽ bằng drawImage) */
  private lanternHalo: HTMLCanvasElement | null = null;
  /** Lit house windows (only shine at night) */
  private windowLights: { x: number; y: number }[] = [];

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
  /** Muc chat luong do hoa hien tai (Thap/Vua/Cao, mac dinh Vua) — cac he do hoa doc qua qualityGates() */
  graphicsQuality: GraphicsQuality = 'VUA';

  private hitStopTimer: number = 0;
  private playerChemTick: number = 0;
  private zombieChemTick: number = 0;
  private laserGateTick: number = 0;
  private trainPlayerInvuln: number = 0;
  private acidStormTick: number = 0;
  private runClock: number = 0;

  // Performance telemetry & zero-GC scratch buffers
  /** Bo dem FPS that (EMA khoang cach khung, xem src/fps_counter.ts) */
  private fpsCounter = new FpsCounter();
  /** Giay con lai cua chuyen canh ngay/dem kieu dien anh (vien den tren/duoi, 2,5 s) */
  private cinemaT = 0;
  /** Vignette bake san (chi dung khi khong co WebGL — shader da co vignette) */
  private vignetteCanvas: HTMLCanvasElement | null = null;
  currentFps: number = 60;
  /** Smoothed milliseconds spent in update and render (shown beside the FPS) */
  perfUpdateMs = 0;
  perfRenderMs = 0;
  /** EMA khoang cach giua 2 khung rAF (ms): FPS = 1000/khung; khung ~= logic + ve + present */
  perfFrameMs = 16.7;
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
    this.assets.useRiverFolkArt();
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

    // Charm hooks used to be a direct call inside onZombieKilled; they now
    // listen on the bus so kill reactions live outside the combat path.
    this.events.on('zombie-killed', ({ zombie }) => {
      if (this.terrain.delta) this.charmsOnKill(zombie);
    });
    this.bindUIControls();
    this.syncAllUI();
    this.openMainMenu();

    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private applySettings(s: GameSettings) {
    this.meta.data.settings = s;
    this.graphicsQuality = s.graphicsQuality;
    this.weather.flashStrength = s.graphicsQuality === 'THAP' ? 0.65 : s.graphicsQuality === 'CAO' ? 1.25 : 1;
    this.glCompositor.bloomStrength = qualityGates(s.graphicsQuality).bloom;
    this.meteors.spawnIntervalMult = qualityGates(s.graphicsQuality).extraSky ? 0.55 : 1;
    this.lighting.shadowsEnabled = s.shadowsEnabled;
    this.lighting.weatherEnabled = s.weatherEnabled;
    this.glCompositor?.setEnabled(s.glPostFxEnabled);
    document.body.classList.toggle('crt-on', s.crtEnabled);
    this.sound.bgmEnabled = s.bgmEnabled;
    this.sound.isMuted = s.muted;
    this.shakeScale = s.shakeScale;
    if (this.camera && this.camera.baseVirtualHeight !== s.viewHeight) {
      this.camera.baseVirtualHeight = s.viewHeight;
      this.resizeCanvas();
    }
    this.ui.setBgmButtonState(s.bgmEnabled);
    this.ui.setMuteButtonState(s.muted);
    this.meta.save();
  }

  /** Vong 18 — co cho nuoc sau (> 0.3) trong vong r quanh nguoi choi khong (de soi muc, cau ca tra dau) */
  private nearDeepWater(r: number): boolean {
    const d = this.terrain.delta;
    if (!d) return false;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (d.depthAt(this.player.x + Math.cos(a) * r, this.player.y + Math.sin(a) * r) > 0.3) return true;
    }
    return false;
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
      if (this.terrain.delta && this.terrain.delta.elevationAt(x, y) < 0.45) return true;
      return false;
    });
    const delta = this.terrain.delta;
    if (delta) {
      this.parallax.trees = delta.palms.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, kind: p.kind }));
      this.parallax.campfires = [{ id: 1, x: delta.village.x, y: delta.village.y - 70 }];
    }
    this.rebuildLightPoints();
  }

  /** 1 at noon, 0 in the dead of night */
  private daylight(): number {
    return Math.max(0, 1 - this.dayCycle.state.darkness / 0.45);
  }

  private rebuildLightPoints() {
    this.lanternLights = this.terrain.delta
      ? [...this.terrain.delta.builtLanterns.map((p) => ({ x: p.x + 22, y: p.y - 62 })), ...this.village.lampLights(), ...this.fireflyLights, ...this.drifts.filter((d) => d.kind === 'LANTERN').map((d) => ({ x: d.x, y: d.y - 16 })), ...this.torches.landedPoints(), ...this.ghostLanternDoors.map((i) => ({ x: this.doors[i].x, y: this.doors[i].y - 40 }))]
      : [];
    this.lightPoints = [...this.parallax.campfires, ...this.lanternLights];
    this.windowLights = this.terrain.delta
      ? this.terrain.delta.houses.flatMap((h) => [
          { x: h.x + 20, y: h.y + h.h - 30 },
          { x: h.x + h.w - 20, y: h.y + h.h - 30 },
          { x: Math.round((h.x + h.w / 2 - 8) * 0.5) * 2 + 28, y: h.y + h.h - 22 },
        ])
      : [];
  }

  private hasSurvivor(role: 'HEALER' | 'LAMPWRIGHT' | 'FISHER'): boolean {
    return !!this.terrain.delta?.pois.some((p) => p.kind === 'SURVIVOR' && p.role === role && p.done);
  }

  private lanternCost(): number {
    return this.hasSurvivor('LAMPWRIGHT') ? 30 : 60;
  }

  private isInLanternLight(x: number, y: number): boolean {
    const r = this.hasSurvivor('LAMPWRIGHT') ? 210 : 160;
    for (const l of this.lanternLights) {
      const dx = l.x - x;
      const dy = l.y - y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  private discoverPage(id: string) {
    const page = JOURNAL_PAGES.find((p) => p.id === id);
    if (!page) return;
    const isNew = !this.meta.data.journal.includes(id);
    if (isNew) {
      this.meta.data.journal.push(id);
      this.meta.save();
    }
    this.ui.showNoteCard(page.title, page.text, isNew, this.meta.data.journal.length, JOURNAL_PAGES.length);
  }

  private skipToDusk() {
    if (this.dayCycle.time01 < 0.49) {
      this.dayCycle.time01 = 0.49;
      this.prevDayTime = 0.49;
      this.dayCycle.update(0);
      this.ui.showEventBanner('⏳ Chợp mắt một giấc, tỉnh dậy đã xế chiều. Lo mà chuẩn bị.', 2600);
    }
  }

  /** Damage multiplier for zombies adapted against this kind. */
  private adaptMult(z: Zombie, kind: AdaptKind): number {
    const adapted = z.adaptation === kind ? 0.45 : 1;
    // Wet Người Chìm conduct: shock bites half again as hard (Divinity-style element interplay)
    return kind === 'SHOCK' && this.isWet(z) ? adapted * 1.5 : adapted;
  }

  /** Soaked: wading, fresh out of the water, or caught in a downpour */
  private isWet(z: Zombie): boolean {
    return z.wadeDepth > 0 || z.wetTimer > 0 || (!!this.terrain.delta && this.weather.intensity > 0.45) || (!!this.terrain.delta && this.chemistry.sampleAt(z.x, z.y).surface === CHEM_WATER);
  }

  /** At dawn: the horde adapts to whatever killed most of it last night. */
  private adaptHorde() {
    const k = this.nightKills;
    const total = k.FIRE + k.SHOCK + k.BLAST + k.LEAD;
    let best: AdaptKind = 'NONE';
    let bestN = 0;
    for (const kind of ['FIRE', 'SHOCK', 'BLAST', 'LEAD'] as const) {
      if (k[kind] > bestN) {
        bestN = k[kind];
        best = kind;
      }
    }
    this.hordeAdaptation = total >= 8 && bestN / total >= 0.45 ? best : 'NONE';
    this.nightKills = { FIRE: 0, SHOCK: 0, BLAST: 0, LEAD: 0 };
    if (this.hordeAdaptation === 'NONE') return;
    const how = {
      FIRE: 'Đêm qua lửa cháy nhiều quá. Đêm nay chúng bò lên ướt sũng từ đầu tới chân — lửa chỉ còn nửa sức.',
      SHOCK: 'Đêm qua điện giật chúng tơi tả. Đêm nay chúng trát bùn khô kín người — điện yếu hẳn.',
      BLAST: 'Đêm qua nổ inh trời. Đêm nay da chúng sần lại như vỏ đước — thuốc nổ chỉ còn nửa sức.',
      LEAD: 'Đêm qua toàn đạn chì. Đêm nay da chúng bọc phù sa dày cộm — đạn thường khó xuyên. Thử lửa, sét hay thuốc nổ xem.',
    }[this.hordeAdaptation];
    if (!this.meta.data.journal.includes('adapt')) this.discoverPage('adapt');
    this.ui.showEventBanner(`🧠 Người Chìm đã học được: ${how}`, 6500);
  }

  /** Tide, dusk/dawn transitions and the HUD clock for Bến Đầu Nguồn. */
  private updateDeltaCycle(dt: number) {
    const delta = this.terrain.delta;
    this.terrain.isNight = this.dayCycle.isNight;
    this.sound.ambienceNight = this.dayCycle.isNight;
    if (!delta) {
      this.ui.clockLabel = null;
      return;
    }
    // Final chapter: the last night does not end while Mẹ Nước Đen lives
    if (!nextChapter(delta.layout.id) && this.nightNumber >= 3 && this.dayCycle.time01 > 0.93 && this.dayCycle.time01 < 0.95 && this.getActiveBoss()) {
      if (this.dayCycle.time01 > 0.931 && !this.ui.isBannerShowing()) {
        this.ui.showEventBanner('🌑 Còn Mẹ Nước Đen thì trời không chịu sáng. Phải hạ bà!', 3000);
      }
      this.dayCycle.time01 = 0.93;
      this.prevDayTime = 0.93;
      this.dayCycle.update(0);
    }
    const t = this.dayCycle.time01;
    delta.setTime(t);
    this.tideSyncTimer -= dt;
    if (this.tideSyncTimer <= 0) {
      this.tideSyncTimer = 0.5;
      this.chemistry.applyTide((x, y) => delta.depthAt(x, y));
    }

    const prev = this.prevDayTime;
    this.prevDayTime = t;
    const crossed = (mark: number) => prev < mark && t >= mark;

    if (crossed(0.52)) {
      this.cinemaT = 2.5;
      this.nightNumber++;
      this.healer = null;
      // Vong 7 — cai thien D: tuan nao da hoc moi cau, chieu toi nao lao ngu phu cung bieu lang 1 con ca cau duoc
      if (this.baitUntil > this.nightNumber) {
        this.pantry.CA += 1;
        this.particles.spawnFloatingText('Lão ngư phủ biếu con cá câu được chiều nay: +1 cá vô bếp', this.player.x, this.player.y - 70, '#a8d8f0', 11);
      }
      // mùa nước nổi: every night the flood season brings the river higher
      delta.floodBoost = Math.max(0, Math.min(this.endless ? 0.2 : 9, (this.nightNumber - 1) * 0.06) - (this.dikeNight === this.nightNumber ? 0.05 : 0));
      // Vong 11 — lop mai nha dot mua mua: nha nao con dot toi dem thi dan trong nha om, sang sau khong gop dan
      if (this.leakyHouses.size) {
        for (const hi of this.leakyHouses) this.sickHouses.add(hi);
        this.sickDay = this.nightNumber;
        this.particles.spawnFloatingText('🤒 ' + this.leakyHouses.size + ' nhà dột cả đêm, dân trong nhà ốm nằm bẹp — sáng sau họ không góp đạn được, thầy lang ghé mới chữa khỏi', this.player.x, this.player.y - 90, '#a8d8a0', 12);
        this.leakyHouses.clear();
      }
      this.spawner.nightBossPending = this.endless ? this.nightNumber % 3 === 0 : this.nightNumber >= 2;
      // the chapter's own boss keeps the last night; the others are folk-tale monsters
      this.spawner.nightBossVariant = !this.endless && this.nightNumber >= 3 ? delta.layout.finalBoss : 'TYRANT';
      this.spawner.startNextWave();
      this.ui.showChapterCard('MÙA NƯỚC ĐEN', 'ĐÊM ' + this.nightNumber, this.nightOmens.duskCardLine());
      // Vong 9 — bep lua dem quay quan: dem xuong, ba con quay quan ben bep lua, ghe ngoi cho am long
      // Vong 20 — cai thien B: chap toi bao con may dan ngoai dong chua ve
      const outNow = this.people.filter((v) => v.state === 'OUT').length;
      if (this.people.some((v) => v.state !== 'TAKEN')) this.ui.showEventBanner(outNow > 0 ? '🌆 Chập tối rồi, còn ' + outNow + ' dân ngoài đồng chưa về nhà — coi chừng đêm nay! Bà con quây quần bên bếp lửa, ghé ngồi một lúc cho ấm lòng.' : '🔥 Đêm xuống, bà con quây quần bên bếp lửa kể chuyện ma. Ghé ngồi một lúc cho ấm lòng, nghe đâu biết điềm đêm mai.', 6000);
      // Vong 12 — ong do viet so cau an dem Tet: dan so truoc cua dinh thi dem do Nguoi Chim keo len it hon 20%
      if (this.prayerNight === this.nightNumber) {
        const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.2);
        this.spawner.zombiesRemainingToSpawn -= cut;
        this.spawner.totalZombiesInWave -= cut;
        this.ui.showEventBanner('🧧 Sớ cầu an dán trước cửa đình linh nghiệm: đêm nay Người Chìm kéo lên ít hơn 20%.', 5000);
      }
      // Vong 6 — den Me Nuoc Den: dem nuoc lang thi chung keo len it hon 35%
      if (this.calmNight === this.nightNumber) {
        const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.35);
        this.spawner.zombiesRemainingToSpawn -= cut;
        this.spawner.totalZombiesInWave -= cut;
        this.ui.showEventBanner('🌊 Mẹ Nước Đen nghe lời cúng: đêm nay nước lặng, Người Chìm kéo lên ít hơn hẳn.', 5000);
      }
      // Vong 15 — le khai ha: ca tuan dau nam Nguoi Chim keo len it hon 10%
      if (this.khaiHaUntil >= this.nightNumber) {
        const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.1);
        this.spawner.zombiesRemainingToSpawn -= cut;
        this.spawner.totalZombiesInWave -= cut;
      }
      // Cân bằng đêm 1 chế độ vô tận: bớt 30% đợt đầu để người mới không bị dồn ngay, từ đêm 2 giữ nguyên
      if (this.endless && this.nightNumber === 1) {
        const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.3);
        this.spawner.zombiesRemainingToSpawn -= cut;
        this.spawner.totalZombiesInWave -= cut;
        this.particles.spawnFloatingText(`Đêm đầu làng còn lạ nước: bớt ${cut} đứa lên bờ cho quen tay`, this.player.x, this.player.y - 90, '#c8d8e8', 11);
      }
      // Mùa vô tận: cứ 3 đêm đổi mùa (khô → lũ → bão, xoay vòng); mùa nào cũng đổi spawn, nước và thời tiết
      if (this.endless) {
        const s = (['KHO', 'LU', 'BAO'] as const)[Math.floor((this.nightNumber - 1) / 3) % 3];
        const changed = (this.nightNumber - 1) % 3 === 0;
        this.season = s;
        const adj = (f: number) => {
          const c = Math.round(this.spawner.zombiesRemainingToSpawn * f);
          this.spawner.zombiesRemainingToSpawn += c;
          this.spawner.totalZombiesInWave += c;
        };
        if (s === 'KHO') {
          adj(-0.1);
          delta.floodBoost = Math.max(0, delta.floodBoost - 0.05);
          if (changed) {
            this.player.cash += 20;
            this.ui.showEventBanner('☀️ MÙA KHÔ bắt đầu! Nước thấp, bãi bùn lộ ra nhiều, chúng kéo lên ít hơn 10% — bán lúa khô được $20.', 6000);
          }
        } else if (s === 'LU') {
          adj(0.15);
          delta.floodBoost = Math.min(0.2, delta.floodBoost + 0.06);
          if (changed) {
            this.village.res.TRE += 2;
            this.village.res.DAU += 1;
            this.ui.showEventBanner('🌊 MÙA LŨ bắt đầu! Nước dâng cao, chúng kéo lên đông hơn 15% — sông trôi về 2 tre, 1 dầu.', 6000);
            if (this.bridgeBuilt) {
              this.bridgeWear++;
              if (this.bridgeWear >= 2) {
                this.monkeyBridges = this.monkeyBridges.filter((b) => b !== this.bridgeSpan);
                this.bridgeBuilt = false;
                this.bridgeFund = 0;
                this.bridgeWear = 0;
                this.ui.showEventBanner('🌉 Cầu khỉ ra bãi bồi mục sau hai mùa lũ, gãy mất rồi — góp tre dựng lại đi.', 5000);
              } else {
                this.particles.spawnFloatingText('Mùa lũ làm cầu khỉ mục thêm một nấc (1/2)', this.player.x, this.player.y - 70, '#c8b890', 11);
              }
            }
          }
        } else {
          adj(0.1);
          this.weather.force(0.7);
          if (changed) {
            this.player.cash += 30;
            this.ui.showEventBanner('⛈ MÙA BÃO bắt đầu! Giông gió suốt đêm, chúng kéo lên đông hơn 10% — làng trợ cấp $30 chống bão.', 6000);
          }
        }
      }
      this.sound.playBossRoar();
      this.updateMusicState();
      this.village.buildMode = false;
      this.postVillageGuards();
      const omen = this.nightOmens.roll({
        delta,
        nightNumber: this.nightNumber,
        weatherEnabled: this.lighting.weatherEnabled,
        spawner: this.spawner,
        playerX: this.player.x,
        playerY: this.player.y,
        showBanner: (text, ms) => this.ui.showEventBanner(text, ms),
        forceStorm: (level) => this.weather.force(level),
        onGoldBeachNight: (night) => {
          this.goldBeachDay = night;
        },
      });
      if (omen.starShards) this.starShards = omen.starShards;
      // Vong 17 — cai thien B: chup so tien luc chap toi de nhat ky sang mai ghi duoc dem qua kiem them bao nhieu
      this.cashAtDusk = this.player.cash;
      // Vong 17 — gian phoi ca kho: dem giong thi ca dang phoi uot het, uon mat
      if (this.fishRack && this.fishRack.drying > 0 && this.nightOmens.event === 'GIONG') this.fishRack.spoiled = true;
      // Vong 17 — to yen tren dinh: yen ve lam to duoi mai dinh tu dem 2
      if (this.nightNumber === 2 && this.dinh && !this.swallowNest) {
        this.swallowNest = { x: this.dinh.x - 70, y: this.dinh.y + 10, harvested: false };
        this.ui.showEventBanner('🕊️ Yến về làm tổ dưới mái đình! Sáng sớm ghé hái tổ bán được $100, nhưng phá tổ thì mất 1 công đức — để yên thì yến tha quà về mỗi sáng.', 6000);
      }
      if (omen.fireflySpots) this.fireflySpots = omen.fireflySpots;
      if (this.nightOmens.event === 'TRANG_MAU') {
        // Bong trang: dem trang mau co mot Nguoi Chim khong lo troi len — dan khong xuyen noi no, chi go mo dinh ma du ra khoi lang
        const vg = delta.village;
        const a = Math.random() * Math.PI * 2;
        const mz = new Zombie(this.spawner.nextZombieId++, vg.x + Math.cos(a) * (vg.r + 320), vg.y + Math.sin(a) * (vg.r + 320) * 0.8, ZombieType.TANK, 2.2, 'NONE', 'TYRANT');
        mz.untargetable = true;
        mz.dmgTakenMult = 0;
        this.zombies.push(mz);
        this.moonShadow = mz;
        this.moonShadowLured = false;
        this.packWarn.push({ x: mz.x, y: mz.y, t: 8 });
        this.ui.showEventBanner('🌕 BÓNG TRĂNG! Đêm trăng máu có một Người Chìm khổng lồ trồi lên — đạn không xuyên nổi nó. Gõ mõ đình mà dụ nó ra khỏi làng!', 6500);
      }
      if (this.stormActive) {
        this.stormActive = false;
        this.ui.showEventBanner('⛈ Bão tan rồi, gió lặng, mưa ngớt. Dân trong đình ùa ra, ai nấy còn run.', 4000);
      }
      if (this.nightOmens.event === 'TRANG_RAM') {
        // Chợ phiên đêm rằm: ghe chợ neo ở bến (đầu cầu bến), bán đồ hiếm giá gấp đôi, chỉ đêm nay
        const pier = delta.layout.boardwalks[0];
        const anchor = pier ? { x: pier.x + pier.w / 2, y: pier.y + pier.h / 2 } : delta.village;
        this.market = gatherMarket(anchor, (x, y) => delta.depthAt(x, y) > 0.08, delta.worldW, delta.worldH);
        this.nightMarketNight = this.nightNumber;
        if (this.market.length) this.ui.showEventBanner('🌕 Chợ phiên đêm rằm họp ở bến! Ghe chợ neo lại bán đồ hiếm — bùa, đồ chế súng, đạn — mà giá gấp đôi ngày thường. Hết đêm là ghe đi.', 6000);
      }
      if (this.nightOmens.event === 'TRANG_RAM') {
        // Đêm hát bội ở sân đình: gánh hát dựng sân khấu gần đình, ra ngồi coi thì cả làng bớt sợ, dân quân đêm đó bắn mạnh hơn
        this.operaNight = this.nightNumber;
        if (!this.stage) {
          const v = delta.village;
          for (let k = 0; k < 60 && !this.stage; k++) {
            const a = k * 0.9 + 0.7;
            const sx = v.x + Math.cos(a) * (200 + k * 4);
            const sy = v.y + Math.sin(a) * (150 + k * 3);
            if (delta.depthAt(sx, sy) > 0 || delta.inHouse(sx, sy, 90)) continue;
            this.stage = { x: sx, y: sy };
          }
        }
        if (this.stage) this.ui.showEventBanner('🎭 Đêm rằm, gánh hát bội dựng sân khấu ở sân đình! Ra ngồi coi hát: cả làng bớt sợ, dân quân đêm nay bắn mạnh hơn.', 6000);
      }
      if (this.nightOmens.event === 'TRANG_RAM') {
        // Vong 19 — mua lan dem ram: doi lan ghe san dinh, mung $10 thi ca lang vui dem do
        this.lionNight = this.nightNumber;
        if (!this.lionPos && this.dinh) {
          const v = delta.village;
          for (let k = 0; k < 60 && !this.lionPos; k++) {
            const a = k * 1.1 + 0.3;
            const sx = v.x + Math.cos(a) * (160 + k * 4);
            const sy = v.y + Math.sin(a) * (120 + k * 3);
            if (delta.depthAt(sx, sy) > 0 || delta.inHouse(sx, sy, 90)) continue;
            this.lionPos = { x: sx, y: sy };
          }
        }
        if (this.lionPos) this.ui.showEventBanner('🦁 Đêm rằm, đội lân ghé sân đình múa mừng! Ra mừng $10: cả làng vui, đêm nay sợ tăng chậm một nửa.', 6000);
      }
      // Vong 19 — ghe ve chai ve khi troi toi
      this.scrapBoat = null;
      // Vong 10 — ghe don ca tai tu: toi ghe ghe ben (50% dem), E ngoi nghe thi ca lang bot so
      if (Math.random() < 0.5) {
        const pier0 = delta.layout.boardwalks[0];
        const anchor0 = pier0 ? { x: pier0.x + pier0.w / 2 + 130, y: pier0.y + pier0.h / 2 + 40 } : delta.village;
        if (delta.depthAt(anchor0.x, anchor0.y) > 0.05) {
          this.songBoat = { x: anchor0.x, y: anchor0.y };
          this.ui.showEventBanner('🎶 Ghe đờn ca tài tử ghé bến! Ra ngồi nghe hát một lúc: cả làng bớt sợ dần, dân quân đêm nay bắn chuẩn hơn.', 6000);
        }
      }
      // Vong 10 — soi guong nuoc dem ram: dem TRANG_RAM co vung nuoc lang gan lang de soi thay diem
      if (this.nightOmens.event === 'TRANG_RAM') {
        for (let k = 0; k < 200 && !this.mirrorSpot; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 180 + Math.random() * 420;
          const mx = delta.village.x + Math.cos(a) * r;
          const my = delta.village.y + Math.sin(a) * r * 0.8;
          if (delta.depthAt(mx, my) > 0 || delta.elevationAt(mx, my) < 0.42 || delta.inHouse(mx, my, 60)) continue;
          this.mirrorSpot = { x: Math.round(mx / 2) * 2, y: Math.round(my / 2) * 2 };
        }
        if (this.mirrorSpot) this.ui.showEventBanner('🌕 Đêm rằm, có vũng nước lặng soi gương được gần làng! Ra soi mặt nước mà coi điềm — biết trước chỗ đồ chìm nhiều nhất.', 6000);
        // Vong 24 — mua roi nuoc dem ram: ganh roi dung san tren vung nuoc lang, ra coi thi bot so, ba con li xi $5
        if (this.mirrorSpot) {
          this.puppetNight = this.nightNumber;
          this.ui.showEventBanner('🎭 Đêm rằm, gánh rối nước dựng sàn trên vũng nước lặng! Ra coi rối múa: bớt 15 sợ, bà con lì xì $5.', 6000);
        }
      }
      // Vong 13 — ba do cung sao giai han dem ram: dem TRANG_RAM ba do ngoi o dinh cung sao
      if (this.nightOmens.event === 'TRANG_RAM' && this.dinh) {
        this.starPriestess = { x: this.dinh.x - 90, y: this.dinh.y + 60 };
        this.ui.showEventBanner('🌕 Đêm rằm, bà đồ ngồi ở đình cúng sao giải hạn! Ghé cúng $15: đêm nay sợ tăng chậm một nửa, không bị ma ám.', 6000);
      }
      // Vong 11 — dua ghe ngo dem ram: ghe lang dua voi ghe xom ben tren song, ket qua gieo tu luc chieu toi
      if (this.nightOmens.event === 'TRANG_RAM') {
        this.raceWon = Math.random() < 0.6;
        if (this.raceBetNight === this.nightNumber && this.raceWon) this.cheerNight = this.nightNumber;
        for (let k = 0; k < 200 && !this.raceStart; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 260 + Math.random() * 300;
          const rx = delta.village.x + Math.cos(a) * r;
          const ry = delta.village.y + Math.sin(a) * r * 0.8;
          if (delta.depthAt(rx, ry) < 0.12) continue;
          this.raceStart = { x: Math.round(rx / 2) * 2, y: Math.round(ry / 2) * 2 };
        }
        if (this.raceStart && this.raceBetNight === this.nightNumber) this.ui.showEventBanner('🚣 Đua ghe ngo đêm rằm bắt đầu! Ghe làng với ghe xóm bên đang rẽ nước — coi ghe nào về nhất.', 5000);
      }
      this.maybeSpawnSerpent();
      this.narrator.say(this.serpent ? 'SERPENT' : 'DUSK', true);
      // dân làng góp đạn: every household still standing scrapes together a few rounds
      const folks = this.people.filter((v) => v.state !== 'TAKEN' && !this.sickHouses.has(v.house)).length;
      if (folks > 0) {
        // Vòng 16 — kho lúa chung: nhà nào ăn được 1 lon gạo kho thì góp đạn nhiều hơn
        let fed = 0;
        const gr0 = this.granary;
        if (gr0 && gr0.rice > 0) {
          fed = Math.min(folks, gr0.rice);
          gr0.rice -= fed;
        }
        const per = Math.min(5, Math.ceil(folks / 4)) + (fed > 0 ? 1 : 0);
        for (const w of this.player.weapons) w.addReserveAmmo(per * Math.max(2, Math.round(w.config.magazineSize / 4)));
        this.particles.spawnFloatingText(fed > 0 ? `Bà con góp đạn: ${folks} người dúi vào túi mấy băng (ăn gạo kho no bụng nên góp thêm, kho còn ${gr0 ? gr0.rice : 0} lon)` : `Bà con góp đạn: ${folks} người dúi vào túi mấy băng`, this.player.x, this.player.y - 70, '#f0d890', 12);
      }
      if (this.pen) {
        const pen = this.pen;
        const out = this.ducks.filter((d) => !inPen(pen, d.x, d.y)).length;
        if (out) this.particles.spawnFloatingText(`Còn ${out} con vịt ngoài đồng!`, this.player.x, this.player.y - 80, '#f0c080', 12);
        else this.bumpRequest('DUCKS');
      }
      this.bellRung = false;
      this.offerVow();
      this.rollDare();
      this.placeLurkers();
      if (this.endless && this.nightNumber % 10 === 0) {
        this.feastNight = this.nightNumber;
        this.ghostKingNight = this.nightNumber;
        this.ghostKingId = -1;
        this.spawner.nightBossPending = true;
        this.spawner.nightBossVariant = 'TYRANT';
        this.ui.showEventBanner(`👑 VUA HỘI MA! Đêm hội thứ ${this.nightNumber} có một vua ma đội vương miện trồi lên. Hạ nó được gấp 5 tiền + 1 bùa hiếm!`, 6500);
        this.spawner.zombiesRemainingToSpawn *= 2;
        this.spawner.totalZombiesInWave *= 2;
        this.addShake(6, 0.8);
        this.ui.showEventBanner(`👺 ĐÊM HỘI MA! Đêm thứ ${this.nightNumber}: Người Chìm kéo lên gấp đôi, mà con nào cũng đáng gấp đôi tiền. Ráng sống tới sáng!`, 6500);
      }
      // release every sky lantern set out by day
      const set = this.village.traps.filter((t) => t.kind === 'DEN_TROI');
      if (set.length) {
        for (const t of set) this.skyLanterns.push({ x: t.x, y: t.y, h: 30, t: 0 });
        this.village.traps = this.village.traps.filter((t) => t.kind !== 'DEN_TROI');
        this.fear = Math.max(0, this.fear - Math.min(45, set.length * 15));
        this.particles.spawnFloatingText(`Thả ${set.length} chiếc đèn trời, cả làng ngước nhìn`, this.player.x, this.player.y - 110, '#ffd890', 12);
      }
      if (this.offeredNight === this.nightNumber) {
        const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.25);
        this.spawner.zombiesRemainingToSpawn -= cut;
        this.spawner.totalZombiesInWave -= cut;
        this.fear = Math.max(0, this.fear - 30);
        this.particles.spawnFloatingText(`Cô hồn đã no, đêm nay bớt ${cut} đứa lên bờ`, this.player.x, this.player.y - 100, '#e8dcc0', 12);
      }
      this.ui.showEventBanner(
        (this.nightNumber >= 3
          ? `🌑 Đêm ${this.nightNumber} — nước đen dâng tới đỉnh. Dưới lòng sông, có thứ gì to lắm đang trở mình.`
          : `🌒 Đêm ${this.nightNumber} — nước đen lên. Người Chìm lần theo con nước mà bò vô bờ.`) + omen,
        omen ? 6500 : 4200
      );
    }
    if (crossed(0.66) && Math.random() < 0.75) this.spawnStranger();
    if (crossed(0.74) && this.festival === 'GIO' && !this.stranger) this.spawnStranger();
    if (crossed(0.58)) {
      this.wisps.spawn(this.wispCtx());
      // Đêm không trăng tối đen, chỉ một đốm lửa thì khó tìm — mọc thêm một đốm nữa để có nhiều cơ hội gặp
      if (this.nightOmens.event === 'KHONG_TRANG') this.wisps.spawn(this.wispCtx());
    }
    // Ma trơi dẫn đường đêm không trăng: tới 0.85 mà bạn chưa lại gần thì nó tắt lịm, mất dấu
    if (crossed(0.85)) this.wisps.dropIdleGuide(this.wispCtx());
    if (crossed(0.68) && this.nightNumber >= 2 && Math.random() < 0.22) {
      this.meteors.startShower(26);
      this.ui.showEventBanner('☄️ Mưa sao băng! Đá trời rơi rào rào, coi vòng đỏ mà né. Sáng ra nhặt sắt trời.', 5000);
    }
    if (crossed(0.95)) {
      this.cinemaT = 2.5;
      this.meteors.clearStones();
      this.lucky = false;
      // Vong 20 — ong tre bat luon: sang ra thu luon, ban $12/con
      if (this.eelTubes.length) {
        let n = 0;
        for (let k = 0; k < this.eelTubes.length; k++) n += 1 + (Math.random() < 0.5 ? 1 : 0);
        this.player.cash += n * 12;
        this.particles.spawnFloatingText('Sáng ra thu ống tre: ' + n + ' con lươn, bán được $' + n * 12, this.player.x, this.player.y - 70, '#e8d07a', 12);
        this.eelTubes = [];
      }
    }
    // late afternoon: the coming night's omen is settled now, and if there is one the crows gather
    if (crossed(0.4) && this.nightNumber + 1 >= 2 && !this.nightOmens.foreEvent) {
      const pool: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM'];
      if (this.lighting.weatherEnabled) pool.push('GIONG');
      const pick = pool.filter((e) => e !== this.nightOmens.lastEvent);
      this.nightOmens.foreEvent = pick[Math.floor(Math.random() * pick.length)];
    }
    // Vong 11 — cai thien A: dem ram co dua ghe ngo thi bao tu luc gieo diem, de kip ra ben dat cuoc truoc toi
    if (crossed(0.4) && this.nightOmens.foreEvent === 'TRANG_RAM') {
      this.ui.showEventBanner('🌕 Đêm nay trăng rằm, làng mình đua ghe ngo với xóm bên! Chiều tối ghé bến đặt cược $20 — ghe làng thắng thì được $50.', 6000);
    }
    if (crossed(0.4) && (this.nightOmens.foreEvent === 'TRANG_MAU' || this.nightOmens.foreEvent === 'TRIEU_CUONG')) {
      this.crows = [];
      for (const h of delta.houses) {
        const n = 2 + Math.floor(Math.random() * 4);
        for (let k = 0; k < n; k++) this.crows.push({ x: h.x + 12 + Math.random() * (h.w - 24), y: h.y + 6, s: Math.random() * 10 });
      }
      this.particles.spawnFloatingText('Quạ kéo về đậu kín mái nhà, kêu inh ỏi... đêm nay có điềm', this.player.x, this.player.y - 90, '#c8c0d8', 12);
      this.sound.playCaw();
    }
    // Vong 11 — banh bo thot not dem: toi ba ban banh ganh ngang san dinh, ban toi sang
    if (crossed(0.45) && this.terrain.delta && !this.cakeSeller) {
      const d = this.terrain.delta;
      for (let k = 0; k < 60 && !this.cakeSeller; k++) {
        const a = k * 1.1 + 2.1;
        const cx = d.village.x + Math.cos(a) * (150 + k * 4);
        const cy = d.village.y + Math.sin(a) * (110 + k * 3);
        if (d.depthAt(cx, cy) > 0 || d.inHouse(cx, cy, 90)) continue;
        this.cakeSeller = { x: cx, y: cy };
      }
      if (this.cakeSeller) this.particles.spawnFloatingText('🍰 Bà bán bánh bò thốt nốt gánh ngang sân đình! Mua $5 một cái — ăn trong đêm thì ngon, để qua đêm là thiu', this.player.x, this.player.y - 90, '#ffd890', 12);
    }
    // Vong 12 — ganh che dau xanh dem: toi ganh che ghe san dinh, ban toi sang
    if (crossed(0.52) && this.terrain.delta && !this.cheVendor) {
      const d = this.terrain.delta;
      for (let k = 0; k < 60 && !this.cheVendor; k++) {
        const a = k * 1.1 + 0.4;
        const cx = d.village.x + Math.cos(a) * (150 + k * 4);
        const cy = d.village.y + Math.sin(a) * (110 + k * 3);
        if (d.depthAt(cx, cy) > 0 || d.inHouse(cx, cy, 90)) continue;
        this.cheVendor = { x: cx, y: cy };
      }
      if (this.cheVendor) this.particles.spawnFloatingText('🍵 Gánh chè đậu xanh ghé sân đình! $8 một chén nóng hổi — ăn vô no bụng, +15 máu, bớt sợ', this.player.x, this.player.y - 90, '#b8e8a0', 12);
    }
    // Vong 13 — ganh keo keo dem: chieu toi ganh keo ghe san lang, tre con bu lai xem
    if (crossed(0.45) && this.terrain.delta && !this.keoVendor) {
      const d = this.terrain.delta;
      for (let k = 0; k < 60 && !this.keoVendor; k++) {
        const a = k * 1.1 + 1.9;
        const cx = d.village.x + Math.cos(a) * (140 + k * 4);
        const cy = d.village.y + Math.sin(a) * (100 + k * 3);
        if (d.depthAt(cx, cy) > 0 || d.inHouse(cx, cy, 90)) continue;
        this.keoVendor = { x: cx, y: cy };
      }
      if (this.keoVendor) this.particles.spawnFloatingText('🍬 Gánh kẹo kéo ghé sân làng! $3 một cây kẹo ngọt — trẻ con bu lại xem bà kéo kẹo', this.player.x, this.player.y - 90, '#f0c8d8', 12);
    }
    // Dân kể chuyện bên bếp lửa: chiều xuống, dân tụ quanh bếp lửa, ghé ngồi nghe thì biết trước điềm đêm
    // Vong 20 — cai thien C: chieu xuong nhac con may diem do chim chua dao, mai nuoc len la mat
    if (crossed(0.45) && this.sunkSpots.length > 0) {
      this.particles.spawnFloatingText('Còn ' + this.sunkSpots.length + ' điểm đồ chìm chưa đào — mai nước lên là mất', this.player.x, this.player.y - 70, '#ffd27a', 12);
    }
    if (crossed(0.45) && this.storyDay !== this.nightNumber && this.people.some((v) => v.state !== 'TAKEN')) {
      this.ui.showEventBanner('🔥 Chiều xuống, dân làng tụ quanh bếp lửa kể chuyện xưa. Ghé ngồi nghe một lúc, biết đâu nghe được điềm đêm nay.', 5000);
    }
    if (crossed(0.55)) this.crows = [];
    // the golden turtle: once a run, maybe, around mid-morning
    // gió chướng: some days a steady wind blows in off the sea, cooling the noon but fanning any fire
    if (crossed(0.05)) {
      this.weather.gust = this.nightNumber >= 1 && Math.random() < 0.25 ? 0.5 : 0;
      if (this.weather.gust) this.particles.spawnFloatingText('Gió chướng thổi lồng lộng: trưa mát, mà lửa bén là cháy lan dữ lắm', this.player.x, this.player.y - 70, '#d0e8f0', 12);
    }
    // Vong 11 — thay lang ghe lang: ngay 2, 9, 16... thay lang chong xuong toi ghe lang mot ngay
    if (crossed(0.05) && this.nightNumber % 7 === 2 && this.terrain.delta && !this.healer) {
      const d = this.terrain.delta;
      for (let k = 0; k < 60 && !this.healer; k++) {
        const a = k * 0.9 + 0.7;
        const hx = d.village.x + Math.cos(a) * (140 + k * 4);
        const hy = d.village.y + Math.sin(a) * (100 + k * 3);
        if (d.depthAt(hx, hy) > 0 || d.inHouse(hx, hy, 90)) continue;
        this.healer = { x: hx, y: hy };
      }
      if (this.healer) this.ui.showEventBanner('🧑‍⚕️ Thầy lang chống xuồng ghé làng! Mua thang thuốc $30 hồi đầy máu' + (this.sickHouses.size ? ', nhà nào ốm thì thầy chữa hết $20.' : ', chiều tối thầy lại chèo đi.'), 6000);
    }
    if (crossed(0.05) && this.wandererDay !== this.nightNumber && this.terrain.delta) {
      this.wandererDay = this.nightNumber;
      const foggy = this.nightOmens.event === 'SUONG' || Math.random() < 0.25;
      if (foggy) {
        const d = this.terrain.delta;
        for (let k = 0; k < 200; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 600 + Math.random() * 600;
          const x = d.village.x + Math.cos(a) * rr;
          const y = d.village.y + Math.sin(a) * rr * 0.8;
          if (d.depthAt(x, y) > 0 || x < 300 || y < 400 || x > d.worldW - 300 || y > d.worldH - 300) continue;
          const name = ['ông Ba', 'bà Tư', 'anh Hai', 'cô Út'][Math.floor(Math.random() * 4)];
          this.wanderer = { x, y, state: 'LOST', name };
          this.ui.showEventBanner(`🌫 Sáng sương mù dày đặc, ${name} đi chợ lạc đường ngoài đồng! Dắt về làng trước trưa thì được thưởng.`, 6000);
          break;
        }
      }
    }
    if ((crossed(0.05) || crossed(0.45)) && Math.random() < 0.35) {
      // Đàn cò bay về tổ lúc sáng sớm / chạng vạng — trước đây cò chỉ bay trước bão nên ít ai thấy
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.storks.push({ x: -30 - i * 26 - Math.random() * 20, y: 40 + i * 9 + Math.random() * 10, s: 60 + Math.random() * 20 });
      this.particles.spawnFloatingText('Đàn cò bay về tổ, cánh trắng lướt ngang trời', this.player.x, this.player.y - 70, '#e0ecf4', 11);
    }
    if (crossed(0.4) && this.stormDay === this.nightNumber && !this.stormActive) {
      this.stormActive = true;
      this.weather.force(0.95);
      this.ui.showEventBanner(this.stormSheltered ? '⛈ Bão lớn ập tới! Dân đã vào đình trú, còn bạn thì núp trong đình cho chắc.' : '⛈ Bão lớn ập tới! Dân làng còn ngoài đồng run lẩy bẩy — mau vô đình trú, ngoài này sợ tăng nhanh lắm!', 6000);
    }
    if (crossed(0.5)) this.weather.gust = 0;
    if (crossed(0.08)) {
      this.snails = [];
      for (const pd of this.paddies) {
        if (pd.burnt) continue;
        for (let k = 0; k < 3; k++) {
          const top = Math.random() < 0.5;
          this.snails.push({ x: pd.x + Math.random() * pd.w, y: top ? pd.y - 4 : pd.y + pd.h + 4, vx: (Math.random() - 0.5) * 6, fat: false });
        }
      }
    }
    // Vong 15 — cai thien C: sang ngay dau nam nho lam le khai ha o dinh, keo quen mat (chi lam duoc ngay dau)
    if (crossed(0.08) && this.nightNumber === 0 && this.khaiHaUntil < 0 && this.dinh) {
      this.ui.showEventBanner('🎋 Hôm nay đầu năm! Ra đình làm lễ khai hạ (1 gà + $15) mở mùa mới — cả tuần gặt gấp đôi, Người Chìm kéo lên ít hơn. Chỉ làm được hôm nay thôi.', 6000);
    }
    if (crossed(0.5)) this.snails = [];
    if (crossed(0.15) && !this.locusts && this.nightNumber >= 2 && Math.random() < 0.3) {
      const open = this.paddies.map((_, i) => i).filter((i) => !this.paddies[i].burnt && !this.paddies[i].harvested);
      if (open.length) {
        const i = open[Math.floor(Math.random() * open.length)];
        const pd = this.paddies[i];
        this.locusts = { x: pd.x + pd.w / 2, y: pd.y + pd.h / 2, pd: i, t: 45 };
        this.packWarn.push({ x: this.locusts.x, y: this.locusts.y, t: 6 });
        this.particles.spawnFloatingText('Châu chấu kéo về đen trời, đáp xuống ruộng lúa! Ra đuổi lẹ', this.player.x, this.player.y - 80, '#e8d070', 12);
      }
    }
    if (crossed(0.1) && Math.random() < 0.4) {
      for (let k = 0; k < 200; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 220 + Math.random() * 800;
        const x = this.player.x + Math.cos(a) * r;
        const y = this.player.y + Math.sin(a) * r;
        if (delta.depthAt(x, y) < 0.12) continue;
        this.dolphin = { x, y, t: 14, seen: false };
        break;
      }
    }
    if (crossed(0.2) && this.stormDay !== this.nightNumber && Math.random() < 0.4) {
      this.stormDay = this.nightNumber;
      this.stormSheltered = false;
      this.stormActive = false;
      // Vong 22 — mua lon lam tan ruong muoi
      if (this.saltPiles > 0) {
        this.saltPiles = 0;
        this.particles.spawnFloatingText('Mưa lớn làm tan ruộng muối — mai nắng lại kết tinh', this.player.x, this.player.y - 70, '#c8b890', 11);
      }
      // Vong 11 — lop mai nha dot mua mua: mua lon lam dot 2 mai nha, sang bao mua la luc lop tre
      const occupied = this.doors.map((_, i) => i).filter((i) => !this.nipaRoofed.has(i) && this.people.some((v) => v.house === i && v.state !== 'TAKEN'));
      for (let k = 0; k < 2 && occupied.length; k++) {
        const hi = occupied.splice(Math.floor(Math.random() * occupied.length), 1)[0];
        this.leakyHouses.add(hi);
      }
      this.ui.showEventBanner('⛈ Bão lớn sắp kéo tới chiều nay! Gõ mõ ở đình tập hợp dân vào đình trú — ai còn ngoài đồng lúc bão tới thì sợ tăng nhanh lắm.' + (this.leakyHouses.size ? ' Mưa lớn còn làm dột ' + this.leakyHouses.size + ' mái nhà, ghé lợp tre (1 tre) trước tối.' : ''), 6500);
      this.narrator.say('DUSK', true);
    }
    if (crossed(0.22) && Math.random() < 0.6) {
      this.turtleNest = null;
      for (let k = 0; k < 400; k++) {
        const x = delta.village.x + (Math.random() - 0.5) * 2400;
        const y = delta.village.y + (Math.random() - 0.5) * 1800;
        if (x < 100 || y < 100 || x > delta.worldW - 100 || y > delta.worldH - 100) continue;
        if (delta.depthAt(x, y) > 0 || delta.elevationAt(x, y) > 0.48) continue;
        this.turtleNest = { x, y };
        this.particles.spawnFloatingText('Có dấu rùa bò lên bãi bùn đẻ trứng, tìm thử coi', this.player.x, this.player.y - 70, '#e8d0a0', 11);
        break;
      }
    }
    if (crossed(0.42)) this.turtleNest = null;
    if (crossed(0.2) && !this.turtleDone && !this.turtle && this.nightNumber >= 1 && Math.random() < 0.3) {
      for (let k = 0; k < 3000; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 300 + Math.random() * 900;
        const x = this.player.x + Math.cos(a) * r;
        const y = this.player.y + Math.sin(a) * r * 0.7;
        if (delta.depthAt(x, y) < 0.06) continue;
        this.turtle = { x, y, t: 45 };
        this.ui.showEventBanner('🐢 Rùa Vàng ngoi lên giữa sông! Ai tới được gần thì được ngài ban phúc. Lẹ lên!', 5500);
        break;
      }
    }
    if (crossed(0.02) && !this.bottle && this.lettersRead < Game.LETTERS.length && Math.random() < 0.55) {
      for (let k = 0; k < 3000; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 300 + Math.random() * 900;
        const x = delta.village.x + Math.cos(a) * r;
        const y = delta.village.y + Math.sin(a) * r * 0.8;
        if (delta.depthAt(x, y) > 0 || delta.depthAt(x, y + 40) < 0.02) continue;
        this.bottle = { x, y };
        this.particles.spawnFloatingText('Có cái chai trôi dạt vô bờ, lấp lánh dưới nắng', this.player.x, this.player.y - 80, '#a8d8f0', 11);
        break;
      }
    }
    if (crossed(0.12) && this.nightNumber === this.weddingDay) this.startWedding();
    if (crossed(0.15) && this.nightNumber === this.operaDay) {
      const v = delta.village;
      for (let k = 0; k < 60 && !this.stage; k++) {
        const a = k * 0.9 + 0.7;
        const sx = v.x + Math.cos(a) * (200 + k * 4);
        const sy = v.y + Math.sin(a) * (150 + k * 3);
        if (delta.depthAt(sx, sy) > 0 || delta.inHouse(sx, sy, 90)) continue;
        this.stage = { x: sx, y: sy };
      }
      if (this.stage) this.ui.showEventBanner('🎭 Gánh hát bội về làng! Sân khấu dựng gần sân đình. Ra coi thì hết sợ, khỏe người.', 5500);
    }
    if (crossed(0.45)) this.stage = null;
    if (this.procession) {
      this.procession.t += 1 / 60;
      if (this.procession.t > 40) this.procession = null;
    }
    if (crossed(0.97) && this.nightNumber >= 2 && Math.random() < 0.45) this.strandFamily();
    if (crossed(0.52) && this.stranded) {
      this.stranded = null;
      this.particles.spawnFloatingText('Nhà trên gò không ai tới cứu... nước cuốn mất rồi', this.player.x, this.player.y - 90, '#c8a8a8', 11);
    }
    if (crossed(0.95)) this.lurkers = [];
    if (crossed(0.95)) this.mushrooms = [];
    if (crossed(0.95) && this.sharp) {
      this.sharp = false;
      this.particles.spawnFloatingText('Lưỡi dao cùn lại sau một đêm chém', this.player.x, this.player.y - 70, '#c8b890', 11);
    }
    // gà gáy: while a hen-house still has its birds, the rooster calls the dawn a little early
    if (crossed(0.9) && this.wildlife.hens.length > 0) {
      this.sound.playCrow();
      this.dayCycle.time01 = Math.min(0.949, this.dayCycle.time01 + 0.025);
      this.particles.spawnFloatingText('Ò ó o...! Gà gáy, trời sắp sáng rồi', this.player.x, this.player.y - 90, '#ffe0a0', 12);
    }
    if (crossed(0.64) && this.nightNumber >= 2) this.spawnMaXo();
    if (crossed(0.95)) this.maXo = [];
    if (crossed(0.7) && this.nightNumber >= 3 && Math.random() < 0.6) this.spawnBlackBoat();
    if (crossed(0.88)) this.blackBoat = null;
    if (crossed(0.6) && this.nightNumber >= 1 && Math.random() < (this.nightNumber >= 2 ? 0.5 : 0.25)) this.spawnGhostBoat();
    if (crossed(0.95)) this.ghostBoat = null;
    if (crossed(0.64)) {
      for (const t of this.village.traps) {
        if (t.kind !== 'AO_CA' || Math.random() > 0.25) continue;
        const z = new Zombie(this.spawner.nextZombieId++, t.x, t.y, ZombieType.WALKER, 1);
        z.emergeTimer = 0.8;
        this.zombies.push(z);
        this.wildlife.splash(t.x, t.y, true);
        this.particles.spawnFloatingText('Mặt ao sủi bọt... có thứ gì trồi lên!', t.x, t.y - 40, '#ff9a7a', 11);
      }
    }
    if (crossed(0.55) && this.terrain.delta && Math.random() < 0.4) {
      const d = this.terrain.delta;
      for (let k = 0; k < 200; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 600 + Math.random() * 600;
        const x = d.village.x + Math.cos(a) * rr;
        const y = d.village.y + Math.sin(a) * rr * 0.8;
        if (d.depthAt(x, y) > 0 || x < 300 || y < 400 || x > d.worldW - 300 || y > d.worldH - 300) continue;
        const name = ['thằng Tí', 'con Mít', 'thằng Cu Đen', 'con Út'][Math.floor(Math.random() * 4)];
        this.lostKid = { x, y, state: 'LOST', name };
        this.ui.showEventBanner(`👦 Trời tối rồi mà ${name} trốn đi chơi chưa về! Má nó khóc quá trời. Đi kiếm về giùm!`, 5500);
        break;
      }
    }
    if (crossed(0.62) && !this.hoMay && (this.festival === 'RAM' || (this.nightNumber >= 2 && Math.random() < 0.35))) {
      const a = Math.random() * Math.PI * 2;
      this.hoMay = new HoMay(this.player.x + Math.cos(a) * 700, this.player.y + Math.sin(a) * 500);
      this.sound.playBossRoar();
      this.ui.showEventBanner('🐍 Trăng sáng vằng vặc... cỏ ngoài đồng rạp xuống từng đường dài. Rắn hổ mây ra mồi!', 5500);
    }
    // Vong 11 — dua ghe ngo dem ram: toi 0.7 ghe ve dich, tra thuong neu da dat cuoc
    // Vong 11 — cai thien E: khong dat cuoc thi van bao ket qua, de cuoc dua la su kien cua ca lang
    if (crossed(0.7) && this.nightOmens.event === 'TRANG_RAM') {
      if (this.raceBetNight === this.nightNumber) {
        if (this.raceWon) {
          this.player.cash += 50;
          this.fear = Math.max(0, this.fear - 20);
          this.sound.playAchievement();
          this.ui.showEventBanner('🚣 Ghe ngo làng về nhất! Thắng cược $50, cả làng vui — đêm nay đỡ sợ, dân quân bắn mạnh hơn.', 6000);
        } else {
          this.ui.showEventBanner('🚣 Ghe xóm bên về nhất, mất $20 tiền cược. Mai mốt tập chèo lại, ghe làng mình không thua hoài được.', 5000);
        }
        this.raceBetNight = -1;
      } else if (this.raceStart) {
        this.particles.spawnFloatingText(this.raceWon ? '🚣 Đua ghe ngo đêm rằm: ghe làng về nhất! Tiếc là mình không đặt cược.' : '🚣 Đua ghe ngo đêm rằm: ghe xóm bên về nhất.', this.player.x, this.player.y - 90, '#ffd890', 12);
      }
    }
    if (crossed(0.7) && this.nightNumber >= 1 && !(this.fullMoonDay === this.nightNumber && this.fullMoonLanterns > 0)) {
      // Vua hội ma chưa hạ được thì trốn lúc bình minh, mất phần thưởng gấp 5
      if (this.ghostKingNight === this.nightNumber && this.ghostKingId !== -1) {
        this.ghostKingId = -1;
        this.particles.spawnFloatingText('Trời sáng, vua hội ma trốn mất — mất phần thưởng gấp 5', this.player.x, this.player.y - 70, '#c8b890', 11);
      }
      const n = this.nightNumber >= 2 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        this.maLai.push(new MaLai(this.player.x + Math.cos(a) * 520, this.player.y + Math.sin(a) * 380));
      }
      this.sound.playWhisper();
      this.ui.showEventBanner('👁 Ngoài đồng có đốm sáng xanh bay lờ lững... Ma lai đi ăn đêm. Ở gần đèn, rào gai làm nó vướng ruột.', 5000);
    }
    // Lễ thả hoa đăng: on the evening before the last night the village sets dozens of lotus lanterns
    // on the river; their light holds the drowned back and steadies everyone's nerve
    // (also on full-moon evenings — before, it only ever happened once, before the last night)
    if (crossed(0.46) && (this.nightNumber === 2 || this.nightOmens.foreEvent === 'TRANG_RAM')) {
      let n = 0;
      for (let i = 0; i < 2000 && n < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 120 + Math.random() * 760;
        const x = delta.village.x + Math.cos(a) * r;
        const y = delta.village.y + Math.sin(a) * r * 0.8;
        if (delta.depthAt(x, y) < 0.05) continue;
        this.drifts.push({ id: this.driftId++, kind: 'LANTERN', x, y, vx: (Math.random() - 0.3) * 14, life: 200 + Math.random() * 60, beached: false });
        n++;
      }
      if (n) {
        this.rebuildLightPoints();
        this.fear = Math.max(0, this.fear - 30);
        this.sound.playAchievement();
        this.ui.showEventBanner(this.nightOmens.foreEvent === 'TRANG_RAM' && this.nightNumber !== 2 ? '🪷 Đêm rằm, cả làng ra bến thả hoa đăng cầu an. Mặt sông lấp lánh trăm đốm lửa dưới trăng.' : '🪷 Chiều xuống, cả làng ra bến thả hoa đăng cầu an. Mặt sông lấp lánh trăm đốm lửa trước đêm cuối.', 5500);
      }
    }
    if (crossed(0.35) && this.morningFish.length) {
      const left = this.morningFish.filter((b) => !b.sold).length;
      this.morningFish = [];
      this.particles.spawnFloatingText(left ? `Ghe cá tươi buổi sáng nhổ neo đi — còn ${left} ghe chưa ghé mua` : 'Ghe cá tươi buổi sáng nhổ neo đi, hết trưa rồi', this.player.x, this.player.y - 70, '#c8b890', 11);
    }
    if (crossed(0.35) && this.produceBoat) {
      this.produceBoat = null;
      this.particles.spawnFloatingText('Ghe thu mua rau nhổ neo đi, mai lại ghé', this.player.x, this.player.y - 70, '#c8b890', 11);
    }
    if (crossed(0.16) && this.market.length) {
      const left = this.market.filter((b) => !b.sold).length;
      this.market = [];
      this.particles.spawnFloatingText(left ? `Chợ nổi tan — còn ${left} ghe chưa ghé mua, mai họp lại` : 'Chợ nổi tan', this.player.x, this.player.y - 70, '#c8b890', 11);
    }
    if (crossed(0.2) && this.sunkDay !== this.nightNumber) {
      // Đồ chìm dưới bùn: 4 điểm mỗi ngày trên bãi bùn lộ ra lúc nước ròng, Mực sẽ đánh hơi
      // Bãi bồi sau lũ: ngày sau lũ có 6 điểm, Mực đánh hơi được gấp đôi trong ngày đó
      this.sunkDay = this.nightNumber;
      this.sunkFound = 0;
      this.sunkCap = this.nightNumber === this.mudflatDay ? 8 : 4;
      // Vong 10 — soi guong nuoc dem ram: dem ram truoc da soi thi sang nay them 2 diem do chim
      if (this.mirrorBonusDay === this.nightNumber) this.sunkCap += 2;
      const goldDay = this.nightNumber === this.goldBeachDay;
      if (goldDay) this.ui.showEventBanner('✨ Bãi vàng sau lũ! Đêm qua triều cường rút để lại vàng vụn với ngọc trai dưới bùn — Mực đánh hơi thấy hết.', 5000);
      // Vong 22 — ruong muoi: nang som ket tinh 2 dong muoi moi sang
      this.saltPiles = 2;
      // Vong 22 — cay dau ra 2 la non moi sang cho tam an
      if (this.mulberry) this.mulberry.leaves = 2;
      // Vong 23 — cay du du: moi sang ra them 1 qua (toi da 3 qua roi tan)
      if (this.papaya && this.papaya.plantedDay >= 0 && this.papaya.total < 3 && this.nightNumber > this.papaya.plantedDay) {
        this.papaya.fruits++;
        this.papaya.total++;
      }
      // Vong 23 — cay so dua: moi sang no 2 bong moi
      if (this.soDuaTree) this.soDuaTree.flowers = 2;
      // Vong 24 — bui mia: moi sang moc 2 cay moi
      if (this.sugarcane) this.sugarcane.stalks = 2;
      // Vong 24 — gian trau cau: moi sang ra 2 la trau + 2 qua cau moi
      if (this.betel) { this.betel.leaves = 2; this.betel.nuts = 2; }
      // Vong 25 — cay sau rieng: moi sang ra them 1 qua (toi da 2 qua roi tan)
      if (this.durian && this.durian.plantedDay >= 0 && this.durian.total < 2 && this.nightNumber > this.durian.plantedDay) {
        this.durian.fruits++;
        this.durian.total++;
      }
      // Vong 27 — cay mit: 2 dem sau ra them 1 qua moi sang (toi da 2 qua roi tan)
      if (this.jackfruit && this.jackfruit.plantedDay >= 0 && this.jackfruit.total < 2 && this.nightNumber > this.jackfruit.plantedDay + 1) {
        this.jackfruit.fruits++;
        this.jackfruit.total++;
      }
      // Vong 28 — cay chom chom: 2 dem sau ra them 1 qua moi sang (toi da 2 qua roi tan)
      if (this.rambutan && this.rambutan.plantedDay >= 0 && this.rambutan.total < 2 && this.nightNumber > this.rambutan.plantedDay + 1) {
        this.rambutan.fruits++;
        this.rambutan.total++;
      }
      // Vong 25 — bui la dua: moi sang ra 2 la moi
      if (this.pandan) this.pandan.leaves = 2;
      // Vong 26 — bui rau dang: moi sang ra 2 nam moi
      if (this.bitterHerb) this.bitterHerb.leaves = 2;
      // Vong 27 — bui la gai: moi sang ra 2 la moi
      if (this.ramie) this.ramie.leaves = 2;
      // Vong 28 — bui sa: moi sang ra 2 tep moi
      if (this.lemongrass) this.lemongrass.stalks = 2;
      // Vong 29 — bui rau cang cua: moi sang ra 2 nam moi
      if (this.crabHerb) this.crabHerb.leaves = 2;
      // Vong 25 — cay vu sua: moi sang ra them 1 qua (toi da 2 qua tren cay)
      if (this.starApple) this.starApple.fruits = Math.min(2, this.starApple.fruits + 1);
      // Vong 27 — cay nhan: moi sang ra them 1 chum (toi da 2 chum tren cay)
      if (this.longan) this.longan.fruits = Math.min(2, this.longan.fruits + 1);
      this.sunkSpots = [];
      if (this.sunkCap === 8) this.ui.showEventBanner('🌊 Bãi bồi sau lũ lộ ra nhiều đồ chìm — hôm nay Mực đánh hơi được gấp đôi (8 điểm thay vì 4).', 5000);
      // Vong 18 — bao truoc dem hoi ma tu sang hom truoc de chuan bi dan bua
      if (this.endless && (this.nightNumber + 1) % 10 === 0) {
        this.ui.showEventBanner(`👑 Mai là đêm hội ma (đêm ${this.nightNumber + 1}) — Người Chìm kéo lên gấp đôi, vua hội ma đội vương miện trồi lên. Chuẩn bị đạn với bùa đi!`, 6500);
      }
      for (let k = 0; k < 200 && this.sunkSpots.length < this.sunkCap; k++) {
        const x = 120 + Math.random() * (delta.worldW - 240);
        const y = 200 + Math.random() * (delta.worldH - 400);
        const e = delta.elevationAt(x, y);
        if (e < 0.32 || e > 0.5) continue;
        if (Math.hypot(x - delta.village.x, y - delta.village.y) < 350) continue;
        if (delta.houses.some((h) => x > h.x - 60 && x < h.x + h.w + 60 && y > h.y - 60 && y < h.y + h.h + 60)) continue;
        if (this.sunkSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 300)) continue;
        this.sunkSpots.push({ x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2, gold: goldDay });
      }
    }
    // Vong 22 — con cat giua song: trua nuoc rong noi len 3 diem do quy, chieu nuoc len la chim mat
    if (crossed(0.27) && this.sandbarDay !== this.nightNumber) {
      this.sandbarDay = this.nightNumber;
      this.sandbarSpots = [];
      for (let k = 0; k < 200 && this.sandbarSpots.length < 3; k++) {
        const x = delta.village.x + (Math.random() - 0.5) * 2400;
        const y = delta.village.y + (Math.random() - 0.5) * 2000;
        const e = delta.elevationAt(x, y);
        if (e < 0.15 || e > 0.32) continue;
        if (Math.hypot(x - delta.village.x, y - delta.village.y) < 400) continue;
        if (this.sandbarSpots.some((s) => Math.hypot(s.x - x, s.y - y) < 300)) continue;
        const r = Math.random();
        const kind = r < 0.3 ? 'PEARL' : r < 0.55 ? 'EGG' : r < 0.85 ? 'CASH' : 'CHARM';
        this.sandbarSpots.push({ x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2, kind });
      }
      // Vong 22 — cai thien E: Muc sua bao con cat noi, keo banner nhac di luom
      if (this.sandbarSpots.length > 0) {
        this.dog.barked = 'Gâu gâu! Cồn cát nổi giữa sông, có đồ kìa!';
        this.ui.showEventBanner('🏝 Trưa nước ròng, cồn cát nổi giữa sông — Mực sủa báo có đồ quý, ra lượm trước khi chiều nước lên!', 5000);
      }
    }
    if (crossed(0.52) && this.sandbarSpots.length > 0) {
      this.sandbarSpots = [];
      this.particles.spawnFloatingText('Nước lên, cồn cát chìm mất — đồ chưa lượm trôi theo sông', this.player.x, this.player.y - 70, '#c8b890', 11);
    }
    if (crossed(0.75) && this.vow === 'DOT_DONG') this.burnTheFields();
    if (crossed(0.75)) {
      const digits = ['7', '7 · 3', '7 · 3 · 1'][Math.min(2, this.nightNumber - 1)];
      this.ui.showEventBanner(`📻 Nửa đêm, cái đài trong làng rè rè: "...${digits}..." rồi tắt.`, 4200);
    }
    if (crossed(0.95)) {
      if (this.starShards.length) {
        this.particles.spawnFloatingText('Mảnh sao chưa nhặt tan theo nắng sớm', this.player.x, this.player.y - 70, '#c8b890', 11);
        this.starShards = [];
      }
      if (this.starShards.length) {
        this.particles.spawnFloatingText('Mảnh sao chưa nhặt tan theo nắng sớm', this.player.x, this.player.y - 70, '#c8b890', 11);
        this.starShards = [];
      }
      // Vong 21 — cui troi sau dem trieu cuong: sang sau dem TRIEU_CUONG, 3 khuc cui troi dat len bo gan lang
      this.driftwood = [];
      if (this.nightOmens.lastEvent === 'TRIEU_CUONG' && this.terrain.delta) {
        const d = this.terrain.delta;
        for (let k = 0; k < 200 && this.driftwood.length < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 250 + Math.random() * 350;
          const x = d.village.x + Math.cos(a) * rr;
          const y = d.village.y + Math.sin(a) * rr * 0.7;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.5) continue;
          if (this.driftwood.some((q) => Math.hypot(q.x - x, q.y - y) < 200)) continue;
          this.driftwood.push({ x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2 });
        }
        if (this.driftwood.length) this.ui.showEventBanner('🪵 Đêm triều cường trôi về mấy khúc củi — lượm về làm tre, đừng để nước cuốn mất!', 5000);
      }
      // Vong 14 — bay ca thoi loi: bay de qua dem, ca nhay mat het, bay troi theo nuoc
      if (this.mudTraps.length) {
        this.particles.spawnFloatingText('Bẫy thòi lòi để qua đêm, cá nhảy mất hết, bẫy trôi theo nước...', this.player.x, this.player.y - 70, '#c8b890', 11);
        this.mudTraps = [];
      }
      // Vong 14 — ngay cung Ong Tao: sang bao de kip ra ao sen tha ca chep truoc toi
      if ((this.nightNumber + 1) % 7 === 0 && this.taoDoneDay !== this.nightNumber) {
        this.ui.showEventBanner('🐟 Hôm nay cúng Ông Táo! Ra ao sen thả 1 cá chép tiễn ông về trời — được 1 bùa hộ mệnh, đêm nay bớt sợ.', 6000);
      }
      // Vong 14 — cai thien E: sang sau dem cung Ca Ong, dan lang gop $10 tien le ta
      if (this.caOngNight === this.nightNumber) {
        this.player.cash += 10;
        this.particles.spawnFloatingText('Sáng ra dân làng góp $10 tiền lễ tạ Cá Ông — đêm qua sóng yên biển lặng', this.player.x, this.player.y - 70, '#e8d07a', 11);
      }
      // Vong 6 — trau de nghe: nuoi trau du 3 dem thi de nghe con, nghe lon sau 2 dem nua
      if (this.hasBuffalo) {
        this.buffaloDays++;
        if (!this.hasCalf && this.buffaloDays >= 3) {
          this.calf = new Buffalo();
          this.calf.isCalf = true;
          this.calf.scale = 0.55;
          this.calf.place(this.buffalo.x - 40, this.buffalo.y + 20);
          this.hasCalf = true;
          this.calfAge = 0;
          this.ui.showEventBanner('🐃 Trâu nhà đẻ được một con nghé! Nghé còn nhỏ, lớn lên sẽ cày thêm được một ô ruộng mỗi ngày.', 6000);
        } else if (this.hasCalf && this.calfAge < 2) {
          this.calfAge++;
          this.calf.scale = this.calfAge >= 2 ? 0.8 : 0.65;
          if (this.calfAge >= 2) this.ui.showEventBanner('🐃 Nghé con đã lớn! Từ nay trâu với nghé cày thêm được một ô ruộng mỗi ngày.', 5000);
        }
      }
      this.narrator.say('DAWN', true);
      this.festival = 'NONE';
      if (this.nightNumber === this.festivalNight) this.startFestival(this.festivalKind);
      this.councilPending = 2;
      this.settleDare();
      for (const t of this.village.traps) if (t.kind === 'HO_PHAP') t.timer = 0;
      const nets = this.village.traps.filter((t) => t.kind === 'LUOI_SONG').length;
      if (nets) {
        this.pantry.CA += nets * 2;
        this.particles.spawnFloatingText(`Gỡ lưới giăng sông được ${nets * 2} con cá`, this.player.x, this.player.y - 118, '#a8d8f0', 11);
      }
      if (this.riverNet) {
        const rn = this.riverNet;
        rn.nights++;
        const n = 3 + Math.floor(Math.random() * 3);
        this.pantry.CA += n;
        if (rn.nights >= 3) {
          this.riverNet = null;
          this.particles.spawnFloatingText(`Thu lưới được ${n} con cá đem vô bếp — lưới mục rách rồi, chiều giăng tấm mới`, this.player.x, this.player.y - 104, '#a8d8f0', 11);
        } else {
          this.particles.spawnFloatingText(`Thu lưới được ${n} con cá đem vô bếp (lưới còn bền ${3 - rn.nights} đêm${rn.patched ? ', đã vá' : ''})`, this.player.x, this.player.y - 104, '#a8d8f0', 11);
        }
      }
      // Vong 10 — dat do bat ca qua dem: sang thu ca vo bep, 25% dinh luon to ban $15
      if (this.fishTrap) {
        // Vong 10 — cai thien B: dat do gan cong thi ca theo dong vo nhieu hon (+2 ca)
        const nearSluice = this.sluices.some((s) => Math.hypot(s.x - this.fishTrap!.x, s.y - this.fishTrap!.y) < 200);
        const n = 2 + Math.floor(Math.random() * 3) + (nearSluice ? 2 : 0);
        this.pantry.CA += n;
        this.fishTrap = null;
        if (Math.random() < 0.25) {
          this.player.cash += 15;
          this.particles.spawnFloatingText(`Thu đó được ${n} con cá vô bếp, lại dính lươn to bán $15!`, this.player.x, this.player.y - 104, '#a8d8f0', 11);
        } else {
          this.particles.spawnFloatingText(`Thu đó được ${n} con cá đem vô bếp${nearSluice ? ' (đặt gần cống, cá theo dòng vô nhiều hơn)' : ''}`, this.player.x, this.player.y - 104, '#a8d8f0', 11);
        }
      }
      // Vong 11 — cai thien C: dan om tu khoi sau 2 dem neu khong gap thay lang
      if (this.sickHouses.size && this.sickDay >= 0 && this.nightNumber - this.sickDay >= 2) {
        this.sickHouses.clear();
        this.sickDay = -1;
        this.particles.spawnFloatingText('Dân ốm đã tự khỏi sau 2 đêm, lại ra đồng làm việc được rồi', this.player.x, this.player.y - 90, '#a8d8a0', 12);
      }
      // Vong 11 — cai thien B: sen trong ao vua no guong thi bao luc sang, khoi quen khong hai
      if (this.lotusPond && this.lotusPond.plantedDay >= 0 && this.nightNumber > this.lotusPond.plantedDay + 1) {
        this.particles.spawnFloatingText('Sen trong ao đã nở gương, ra hái đem bán hay nấu chè sen', this.player.x, this.player.y - 90, '#e88aa8', 12);
      }
      if (this.militia) {
        this.militia.hired = false;
        this.militia.hp = 100;
      }
      if (this.dinhLv >= 2) this.pantry.GAO += 2;
      if (this.dinhLv >= 4) {
        this.village.res.SAT += 1;
        this.village.res.TRE += 1;
      }
      if (this.terrain.delta && this.nightNumber >= 1) {
        const totalHouses = this.terrain.delta.houses.length;
        // Vong 17 — to yen tren dinh: yen o lai thi moi sang tha qua ve cho lang
        if (this.swallowNest && !this.swallowNest.harvested) {
          const gr = Math.random();
          if (gr < 0.4) {
            this.village.res.SAT += 1;
            this.particles.spawnFloatingText('Yến tha về 1 sắt xóm bên gửi tặng', this.player.x, this.player.y - 100, '#e8d07a', 11);
          } else if (gr < 0.7) {
            this.village.res.DAU += 1;
            this.particles.spawnFloatingText('Yến tha về 1 dầu xóm bên gửi tặng', this.player.x, this.player.y - 100, '#e8d07a', 11);
          } else if (gr < 0.9) {
            this.player.cash += 15;
            this.particles.spawnFloatingText('Yến tha về $15 buộc ở chân', this.player.x, this.player.y - 100, '#e8d07a', 11);
          } else {
            this.giveCharm('Yến tha về');
            this.particles.spawnFloatingText('Yến tha về 1 lá bùa lạ', this.player.x, this.player.y - 100, '#ffd27a', 11);
          }
        }
        // Vong 18 — chuong ga de trung: hom qua cho an thi sang nay ga de 1-2 trung
        if (this.henCoop && this.henCoop.fedDay === this.nightNumber - 1) {
          this.henCoop.eggs = 1 + (Math.random() < 0.5 ? 1 : 0);
          this.particles.spawnFloatingText(`Gà trong chuồng đẻ ${this.henCoop.eggs} trứng — ra chuồng thu về bếp`, this.player.x, this.player.y - 110, '#f0ead8', 11);
        }
        // Vong 17 — chuong bo cau dua thu: sang sau bo cau ve mang qua tu xom ben
        if (this.pigeonCoop && this.pigeonCoop.sentDay === this.nightNumber - 1) {
          const pr = Math.random();
          if (pr < 0.4) {
            this.village.res.SAT += 1;
            this.particles.spawnFloatingText('Bồ câu về mang theo 1 sắt xóm bên gửi tặng', this.player.x, this.player.y - 110, '#e8d07a', 11);
          } else if (pr < 0.7) {
            this.village.res.DAU += 1;
            this.particles.spawnFloatingText('Bồ câu về mang theo 1 dầu xóm bên gửi tặng', this.player.x, this.player.y - 110, '#e8d07a', 11);
          } else if (pr < 0.9) {
            this.player.cash += 25;
            this.particles.spawnFloatingText('Bồ câu về mang theo $25 buộc ở chân', this.player.x, this.player.y - 110, '#e8d07a', 11);
          } else {
            this.giveCharm('Bồ câu mang về');
            this.particles.spawnFloatingText('Bồ câu về mang theo 1 lá bùa lạ', this.player.x, this.player.y - 110, '#ffd27a', 11);
          }
        }
        this.diary.writeDawnPage(
          {
            nightNumber: this.nightNumber,
            festival: this.festival,
            deeds: this.deeds,
            peopleAlive: this.people.filter((v) => v.state !== 'TAKEN').length,
            totalHouses,
            intactHouses: Math.max(0, totalHouses - this.floodedHouses.size),
            someoneAlive: this.people.some((v) => v.state !== 'TAKEN'),
            earned: this.player.cash - this.cashAtDusk,
          },
          () => {
            this.player.cash += 15;
            this.eat(10);
            this.particles.spawnFloatingText('Đêm qua không mất ai, bà con bưng mâm xôi tạ ơn: +$15', this.player.x, this.player.y - 125, '#f0e0b0', 11);
          }
        );
      }
      // Vong 10 — nuoi ong lay mat: to ong rung moi sang co them 1 mat (toi da 2)
      if (this.wildHive && this.hiveHoney < 2) this.hiveHoney++;
      const hives = this.village.traps.filter((t) => t.kind === 'TO_ONG').length;
      if (hives) {
        this.eat(20 * hives);
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 15 * hives);
        this.particles.spawnFloatingText(`Thu mật ${hives} thùng ong: +${15 * hives} máu, no bụng`, this.player.x, this.player.y - 104, '#f0c040', 11);
      }
      let fish = 0;
      for (const t of this.village.traps) if (t.kind === 'AO_CA') {
        fish += t.fed ? 3 : 1;
        t.fed = false;
      }
      if (fish) {
        this.pantry.CA += fish;
        this.particles.spawnFloatingText(`Tát ao được ${fish} con cá đem vô bếp`, this.player.x, this.player.y - 90, '#e8d07a', 11);
      }
      if (this.moonShadow && !this.moonShadow.isDead) {
        this.particles.spawnFloatingText('Bóng trăng tan khi trời sáng', this.moonShadow.x, this.moonShadow.y - 60, '#e8c8d8', 12);
        this.moonShadow = null;
        this.moonShadowLured = false;
      }
      for (const z of this.zombies) {
        if (!z.isDead) {
          z.isDead = true;
          this.particles.spawnFloatingText('~', z.x, z.y - 10, '#7fa9a0', 12);
        }
      }
      this.spawner.zombiesRemainingToSpawn = 0;
      this.spawner.isIntermission = true;
      this.adaptHorde();
      this.nightOmens.event = 'NONE';
      if (this.serpent && this.serpent.state !== 'DEAD') this.serpent = null;
      this.maLai = [];
      this.wisps.reset();
      this.songBoat = null;
      this.lionPos = null;
      this.lilies.forEach((q) => { q.taken = false; });
      this.raceStart = null;
      this.cakeSeller = null;
      if (this.cakesHeld > 0) this.cakeStale = true;
      this.cheVendor = null;
      this.keoVendor = null;
      this.fieldRats = [];
      // Vong 12 — cai thien D: sang sau dem co so cau an, dan lang gop $10 tien huong den ta on
      if (this.prayerNight === this.nightNumber) {
        this.player.cash += 10;
        this.particles.spawnFloatingText('Sáng ra dân làng góp $10 tiền hương đèn tạ ơn sớ cầu an đêm qua', this.player.x, this.player.y - 90, '#ffd27a', 11);
      }
      this.scholar = null;
      this.scrollsHeld = 0;
      this.prayerNight = -1;
      this.starPriestess = null;
      this.mirrorSpot = null;
      this.ghostLanternDoors = [];
      if (this.fireflyJars > 0 || this.fireflies > 0) this.particles.spawnFloatingText('Sáng ra, thả đom đóm trong lọ về đồng — tối lại bắt', this.player.x, this.player.y - 90, '#d8f08a', 11);
      this.fireflySpots = [];
      this.fireflies = 0;
      this.fireflyJars = 0;
      this.coupletDoors = [];
      if (this.lostKid) this.lostKid = null;
      if (this.wanderer) this.wanderer = null;
      if (this.hoMay && !this.hoMay.dead) this.hoMay = null;
      this.stranger = null;
      this.village.regrow();
      for (const pd of this.paddies) pd.harvested = false;
      this.resolve = 'NONE';
      this.wildlife.layEggs();
      this.requests = rollRequests((k) => this.requestAvailable(k));
      if (this.requests.length) this.particles.spawnFloatingText(`${this.requests[0].who} nhờ: ${this.requests[0].text}`, this.player.x, this.player.y - 90, '#f0d8a0', 11);
      if (this.pen) {
        const pen = this.pen;
        const safe = this.ducks.filter((d) => inPen(pen, d.x, d.y));
        // some eggs hatch: ducklings join the flock (up to fourteen birds)
        let hatched = 0;
        for (const d of safe) {
          if (this.ducks.length < 14 && Math.random() < 0.25) {
            this.ducks.push(...placeFlock(1, d.x + 8, d.y + 4));
            hatched++;
          } else this.wildlife.eggs.push({ x: d.x, y: d.y + 6 });
        }
        if (hatched) this.particles.spawnFloatingText(`Nở được ${hatched} con vịt con!`, pen.x + pen.w / 2, pen.y - 36, '#f8e898', 12);
        if (safe.length) this.particles.spawnFloatingText(`Chuồng vịt có ${safe.length} trứng`, pen.x + pen.w / 2, pen.y - 20, '#f0e8d8', 12);
        const goldEggs = Math.min(this.pearlFed, safe.length);
        if (goldEggs > 0) {
          for (let i = 0; i < goldEggs; i++) this.wildlife.eggs.push({ x: safe[i].x, y: safe[i].y + 6, gold: true });
          this.particles.spawnFloatingText(`Vịt ăn ngọc trai đẻ ${goldEggs} trứng vàng! Lượm bán $50 mỗi trứng`, pen.x + pen.w / 2, pen.y - 52, '#ffd24a', 12);
        }
        this.pearlFed = 0;
      }
      if (this.nightMarketNight === this.nightNumber && this.market.length) this.ui.showEventBanner('🌕 Ghe chợ phiên rằm rời bến khi trời hửng sáng. Hẹn trăng rằm sau.', 4000);
      // Chợ phiên buổi sáng: cứ ngày chẵn (ngày 2, 4, 6...) chợ nổi có thêm 2 ghe hàng hiếm, hết buổi sáng là hết
      const fairDay = (this.nightNumber + 1) % 2 === 0;
      // Vong 6 — cho noi buoi sang: 2 ghe ca tuoi neo gan dau cau ben, ban ca tuoi $5
      this.morningFish = [];
      {
        const pier = delta.layout.boardwalks[0];
        const anchor = pier ? { x: pier.x + pier.w / 2, y: pier.y + pier.h / 2 } : delta.village;
        for (let k = 0; k < 400 && this.morningFish.length < 2; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 60 + Math.random() * 260;
          const x = Math.round((anchor.x + Math.cos(a) * r) / 2) * 2;
          const y = Math.round((anchor.y + Math.sin(a) * r * 0.8) / 2) * 2;
          if (x < 200 || y < 300 || x > delta.worldW - 200 || y > delta.worldH - 180) continue;
          if (delta.depthAt(x, y) <= 0.08 || delta.depthAt(x + 40, y) <= 0.08) continue;
          if (this.morningFish.some((b) => Math.hypot(b.x - x, b.y - y) < 100)) continue;
          if (this.market.some((b) => Math.hypot(b.x - x, b.y - y) < 120)) continue;
          this.morningFish.push({ x, y, kind: 'FOOD', sold: false, seed: Math.random() * 100 });
        }
      }
      this.morningFairDay = fairDay ? this.nightNumber + 1 : -1;
      this.market = gatherMarket(delta.village, (x, y) => delta.depthAt(x, y) > 0.08, delta.worldW, delta.worldH, fairDay);
      // Khúc sông hẹp không đủ chỗ neo 8 ghe phiên sáng thì vẫn họp chợ thường 6 ghe, đừng để mất hẳn buổi chợ
      if (!this.market.length && fairDay) {
        this.morningFairDay = -1;
        this.market = gatherMarket(delta.village, (x, y) => delta.depthAt(x, y) > 0.08, delta.worldW, delta.worldH, false);
      }
      if (this.market.length)
        this.ui.showEventBanner(
          fairDay
            ? '☀️ Hôm nay là phiên chợ sáng! Có thêm ghe bán đạn đặc biệt và bó đồ hiếm — chỉ bán trong buổi sáng, hết buổi là ghe đi.'
            : '⛵ Tờ mờ sáng, ghe xuồng tụ về khúc sông gần làng: chợ nổi họp rồi! Coi cây bẹo mà mua.',
          5000
        );
      // Vong 19 — ghe ve chai: 70% sang ghe ve chai neo o ben mua sat vun, ban 1 sat lay $18
      this.scrapBoat = null;
      this.scrapSold = 0;
      if (Math.random() < 0.7) {
        const pier = delta.layout.boardwalks[0];
        const anchor = pier ? { x: pier.x + pier.w / 2, y: pier.y + pier.h / 2 } : delta.village;
        for (let k = 0; k < 200 && !this.scrapBoat; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 120 + Math.random() * 200;
          const sx = anchor.x + Math.cos(a) * r;
          const sy = anchor.y + Math.sin(a) * r * 0.8;
          if (delta.depthAt(sx, sy) < 0.12) continue;
          this.scrapBoat = { x: sx, y: sy };
        }
        if (this.scrapBoat) this.ui.showEventBanner('🚤 Ghe ve chai neo ở bến! Có sắt vụn thì bán: 1 sắt lấy $18, ngày bán tối đa 3 sắt.', 5000);
      }
      // Vong 23 — ghe thu mua rau: 80% sang ghe neo o ben mua rau, ban 3 rau lay $14, 1 lan/ngay
      this.produceBoat = null;
      if (Math.random() < 0.8) {
        const pier2 = delta.layout.boardwalks[0];
        const anchor2 = pier2 ? { x: pier2.x + pier2.w / 2, y: pier2.y + pier2.h / 2 } : delta.village;
        for (let k = 0; k < 200 && !this.produceBoat; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 120 + Math.random() * 200;
          const sx = anchor2.x + Math.cos(a) * r;
          const sy = anchor2.y + Math.sin(a) * r * 0.8;
          if (delta.depthAt(sx, sy) < 0.12) continue;
          if (this.scrapBoat && Math.hypot(this.scrapBoat.x - sx, this.scrapBoat.y - sy) < 120) continue;
          this.produceBoat = { x: sx, y: sy };
        }
        if (this.produceBoat) this.ui.showEventBanner('🚤 Ghe thu mua rau neo ở chợ nổi! Bán 3 rau muống lấy $14, ngày bán 1 lần.', 5000);
      }
      this.dog.petToday = false;
      this.dog.fedToday = false;
      this.dawnRebuild();
      if (this.vowHpTaken > 0) {
        this.player.maxHealth += this.vowHpTaken;
        this.vowHpTaken = 0;
      }
      this.vow = null;
      this.terrain.turrets = this.terrain.turrets.filter((t) => !t.villager);
      if (this.village.charms.includes('HAT_SEN')) this.player.health = this.player.maxHealth;
      if (this.nightNumber < 3) this.giveCharm('🐕 Mực đào được dưới bùn');
      if (this.hasSurvivor('FISHER')) {
        this.player.cash += 40;
        this.player.activeWeapon.reserveAmmo += 30;
        this.particles.spawnFloatingText('Ông Năm đem cá đổi được $40 và ít đạn', this.player.x, this.player.y - 56, '#7fb8a8', 13);
      }
      if (this.hasSurvivor('HEALER')) {
        this.player.health = this.player.maxHealth;
        this.particles.spawnFloatingText('Bà Tư băng bó vết thương cho bạn', this.player.x, this.player.y - 40, '#9fe8a8', 13);
      }
      if (this.endless) {
        for (const m of [5, 10, 20, 30]) if (this.nightNumber >= m) this.tryUnlockAchievement(`ENDLESS_${m}`);
        this.gainXp((50 + this.nightNumber * 15) * (1 + this.meta.data.upgrades.xpRank * 0.1));
        if (this.nightNumber > this.meta.data.endlessBest) {
          this.meta.data.endlessBest = this.nightNumber;
          this.meta.save();
          this.particles.spawnFloatingText(`Kỷ lục mới: ${this.nightNumber} đêm`, this.player.x, this.player.y - 70, '#ffd070', 14);
        }
      } else if (this.nightNumber >= 3) {
        this.finishChapter(delta.layout.id, delta.layout.chapter);
        return;
      }
      this.updateMusicState();
      this.ui.showEventBanner(`☀️ Trời hửng sáng. Bạn đã qua được đêm thứ ${this.nightNumber}, nước đang rút dần.`, 3600);
      this.ui.showChapterCard('MÙA NƯỚC ĐEN', 'NGÀY ' + (this.nightNumber + 1), this.nightOmens.dawnCardLine(this.morningFairDay, this.nightNumber));
    }

    const hours = (t * 24 + 6) % 24;
    const hh = String(Math.floor(hours)).padStart(2, '0');
    const mm = String(Math.floor((hours % 1) * 6) * 10).padStart(2, '0');
    const rising = t > 0.25 && t < 0.75;
    // The horde phase runs dusk (0.52) to dawn (0.95); label and hints follow it, not the light level
    const night = t >= 0.52 && t < 0.95;
    const remaining = this.zombies.length + this.spawner.zombiesRemainingToSpawn;
    if (night) {
      this.ui.restHint = remaining > 0 ? null : 'Bờ sông tạm yên — ráng giữ làng tới sáng';
      this.ui.restButton = null;
    } else {
      this.ui.restHint = t > 0.15 && t < 0.35 ? 'Nước đang ròng, bãi bùn lộ ra — đi tìm đồ thôi' : 'Tranh thủ trời sáng: đi dò, cứu người, thắp đèn. 18:30 trời tối.';
      this.ui.restButton = 'NGHỈ TỚI CHIỀU [Enter]';
    }
    const omenLabel = night && this.nightOmens.event !== 'NONE' ? ` · ${this.nightOmens.label()}` : '';
    // Vong 21 — cai thien A: mua vo tan doi sau 3 dem, dong ho hien con may dem nua doi mua
    const seasonLeft = 3 - ((this.nightNumber - 1) % 3);
    // Vong 21 — cai thien E: dem hoi ma moi 10 dem, dong ho hien con may dem nua toi hoi (chi hien khi sap toi, dem truoc da co bao HOI MA MAI)
    const feastIn = 10 - (this.nightNumber % 10);
    const feastLabel = this.endless && feastIn > 1 && feastIn <= 5 ? ` · HỘI MA SAU ${feastIn} ĐÊM` : '';
    const calmLabel = night && this.calmNight === this.nightNumber ? ' · NƯỚC LẶNG' : '';
    const khaiLabel = this.khaiHaUntil >= this.nightNumber ? ' · KHAI HẠ' : '';
    const drumLabel = night && this.drumNight === this.nightNumber ? ' · TRỐNG CHẦU' : '';
    // Vong 25 — cai thien B: dong ho hien KEO CO buoi chieu de biet gio choi
    const tugLabel = !night && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45 ? ' · KÉO CO' : '';
    const tuSacLabel = !night && this.dayCycle.time01 >= 0.45 && this.dayCycle.time01 < 0.6 ? ' · TỨ SẮC' : '';
    // Vong 27 — y 5: dong ho hien O AN QUAN buoi sang de biet gio choi, nhu KEO CO/TU SAC
    const oaqLabel = !night && this.dayCycle.time01 >= 0.05 && this.dayCycle.time01 < 0.3 && this.oAnQuan && this.oAnQuan.day !== this.nightNumber ? ' · Ô ĂN QUAN' : '';
    // Vong 28 — y 3: dong ho hien CA NGUA buoi chap toi de biet gio choi, nhu KEO CO/TU SAC/O AN QUAN
    const horseLabel = !night && this.dayCycle.time01 >= 0.6 && this.dayCycle.time01 < 0.75 && this.horseChess && this.horseChess.day !== this.nightNumber ? ' · CÁ NGỰA' : '';
    // Vong 27 — cai thien D: dong ho hien DA GA ban ngay khi chua da tran hom nay, nhu KEO CO/TU SAC/O AN QUAN
    const cockLabel = !night && this.cockRing && this.cockRing.day !== this.nightNumber ? ' · ĐÁ GÀ' : '';
    // Vong 22 — cai thien B: dong ho hien trang thai thuy trieu (rong/len/lon/rut)
    const td = this.terrain.delta;
    const tideLabel = !td ? '' : td.tide < 0.25 ? ' · NƯỚC RÒNG' : td.tide > 0.75 ? ' · NƯỚC LỚN' : this.dayCycle.time01 > 0.25 && this.dayCycle.time01 < 0.75 ? ' · NƯỚC ĐANG LÊN' : ' · NƯỚC ĐANG RÚT';
    this.ui.clockLabel = (night ? `ĐÊM ${Math.max(1, this.nightNumber)}${omenLabel}${calmLabel}${drumLabel}${this.operaNight === this.nightNumber ? ' · HÁT BỘI' : ''}${this.lionNight === this.nightNumber ? ' · MÚA LÂN · RỐI NƯỚC' : ''}${this.songBoat ? ' · ĐỜN CA' : ''}${this.raceBetNight === this.nightNumber ? ' · ĐUA GHE NGO' : ''}${this.cheVendor ? ' · GÁNH CHÈ' : ''}${this.keoVendor ? ' · KẸO KÉO' : ''}${this.starBlessNight === this.nightNumber ? ' · CÚNG SAO' : ''}${khaiLabel}${this.taoBlessNight === this.nightNumber ? ' · ÔNG TÁO PHÙ HỘ' : ''}${this.caOngNight === this.nightNumber ? ' · CÁ ÔNG' : ''}${this.feastNight === this.nightNumber ? (this.ghostKingNight === this.nightNumber ? ' · HỘI MA · VUA HỘI MA' : ' · HỘI MA') : ''}${this.firecrackers > 0 ? ` · PHÁO ×${this.firecrackers}` : ''}${this.silkShirt ? ' · ÁO TƠ' : ''}` : `NGÀY ${this.nightNumber + 1}${this.nightNumber === this.weddingDay ? ' · ĐÁM CƯỚI' : ''}${this.endless && (this.nightNumber + 1) % 10 === 0 ? ' · HỘI MA MAI' : ''}${feastLabel}${khaiLabel}${this.raceBetNight === this.nightNumber + 1 ? ' · ĐUA GHE NGO' : ''}${this.nightNumber % 7 === 2 ? ' · THẦY LANG GHÉ' : ''}${(this.nightNumber + 1) % 7 === 0 ? ' · ÔNG TÁO' : ''}${this.villageDikeBuilt ? ' · ĐÊ BAO' : this.villageDike > 0 ? ` · ĐÊ BAO ${this.villageDike}/8` : ''}${tugLabel}${tuSacLabel}${oaqLabel}${cockLabel}${horseLabel}`) + (this.endless ? ` · VÔ TẬN · ${this.season === 'KHO' ? 'MÙA KHÔ' : this.season === 'LU' ? 'MÙA LŨ' : 'MÙA BÃO'} · ĐỔI MÙA SAU ${seasonLeft} ĐÊM` : '') + tideLabel + (this.sickHouses.size ? ` · ỐM ×${this.sickHouses.size}` : '') + (this.sandbarSpots.length > 0 ? ' · CỒN CÁT' : '') + (this.village.charms.length ? ' · BÙA ×' + this.village.charms.length : '');
    // Vong 20 — cai thien A: dong ho hien buoi trong ngay bang chu, khoi phai doan gio
    const tod = hours < 1 ? 'NỬA ĐÊM' : hours < 5 ? 'GẦN SÁNG' : hours < 8 ? 'SÁNG SỚM' : hours < 11 ? 'BUỔI SÁNG' : hours < 13 ? 'TRƯA' : hours < 16 ? 'BUỔI CHIỀU' : hours < 18 ? 'CHIỀU TỐI' : hours < 19 ? 'CHẬP TỐI' : hours < 22 ? 'ĐÊM' : 'NỬA ĐÊM';
    this.ui.clockSub =
      night && remaining > 0
        ? `${hh}:${mm} · ${tod} · ${remaining} NGƯỜI CHÌM`
        : `${hh}:${mm} · ${tod} · NƯỚC ${Math.round(delta.tide * 100)}% ${rising ? '↑' : '↓'}`;
  }

  /** Surviving the third dawn: unlock the next chapter, or play the ending after the last. */
  private finishChapter(id: RiverMapId, chapter: number) {
    const next = nextChapter(id);
    this.meta.data.chapterUnlocked = Math.max(this.meta.data.chapterUnlocked, chapter + 1);
    const ending = JOURNAL_PAGES.find((p) => p.id === 'ending');
    this.pendingStory = {
      badge: next ? `CHƯƠNG ${chapter} · ĐÃ QUA` : 'MÙA NƯỚC ĐEN · HẾT',
      title: next ? `${getMapMeta(id).name.toUpperCase()} ĐÃ QUA` : 'NƯỚC CÓ NGUỒN',
      text: next
        ? `Ba đêm đã qua, trên người thêm ${this.scars} vết sẹo. Con sông còn dài về phía bắc — ${getMapMeta(next).name} đang đợi.`
        : (ending?.text ?? ''),
      waveLabel: 'ĐÊM ĐÃ QUA',
      killsLabel: 'NGƯỜI CHÌM ĐÃ HẠ',
      playLabel: next ? `CHƯƠNG ${chapter + 1}: ${getMapMeta(next).name.toUpperCase()}` : 'ĐI LẠI TỪ BẾN ĐẦU NGUỒN',
    };
    if (!next) this.selectedMap = DELTA_MAP;
    if (!next) {
      this.meta.data.gameCompleted = true;
      this.discoverPage('ending');
      this.ui.showEventBanner('🌅 Mùa nước đen đã qua. Cảm ơn bạn đã theo con sông tới tận đầu nguồn.', 9000);
    } else {
      this.ui.showEventBanner(`☀️ Xong chương ${chapter}. Ngược dòng lên ${getMapMeta(next).name} — chương ${chapter + 1} đã mở.`, 7000);
      this.selectedMap = next;
    }
    this.meta.save();
    this.completeExtractionVictory();
  }

  /** E on a Bến Đầu Nguồn point of interest. Returns true if something was used. */
  private tryDeltaInteract(): boolean {
    const delta = this.terrain.delta;
    if (!delta) return false;
    if (this.onTower) {
      this.leaveTower(false);
      return true;
    }
    if (this.hasBuffalo && (this.buffalo.riding || Math.hypot(this.buffalo.x - this.player.x, this.buffalo.y - this.player.y) < 70)) {
      const b = this.buffalo;
      // Vong 12 — lop mai la che nang cho trau: trua nang (0.2–0.35) E gan trau ton 2 tre lop mai la cho cho trau nam
      if (!b.riding && !this.buffaloJob && !this.dayCycle.isNight && !this.buffaloRoof && this.dayCycle.time01 >= 0.2 && this.dayCycle.time01 <= 0.35) {
        if (this.village.res.TRE < 2) {
          this.particles.spawnFloatingText('Lợp mái lá cho trâu cần 2 tre', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.TRE -= 2;
          this.buffaloRoof = { x: b.x, y: b.y };
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Lợp xong mái lá che nắng cho trâu! Trưa nắng trâu có chỗ nằm mát, khỏe hơn — cày thêm được 1 ô ruộng mỗi ngày', b.x, b.y - 90, '#e8d07a', 12);
        }
        return true;
      }
      // Thuê trâu cày ô ruộng mình đang đứng (ban ngày, trâu chưa có việc): $15 + 2 lon gạo một ô
      if (!b.riding && !this.buffaloJob && !this.dayCycle.isNight) {
        const pd = paddyAt(this.paddies, this.player.x, this.player.y);
        if (pd && !pd.burnt && !pd.harvested && !pd.plowed) {
          if (this.buffaloPlowedDay !== this.nightNumber) {
            this.buffaloPlowedDay = this.nightNumber;
            this.buffaloPlowedCount = 0;
          }
          if (this.buffaloPlowedCount >= this.plowCap()) {
            if (this.pantry.RAU < 1) {
              this.particles.spawnFloatingText('Trâu mệt rồi, cho ăn 1 rau muống mới cày tiếp được', this.player.x, this.player.y - 60, '#c8b890', 11);
            } else {
              this.pantry.RAU--;
              this.buffaloPlowedCount = 0;
              this.sound.playPickup();
              this.particles.spawnFloatingText('Cho trâu ăn rau muống, trâu khỏe lại, cày tiếp được', this.player.x, this.player.y - 60, '#9fe8a8', 12);
            }
            return true;
          }
          if (this.player.cash < 15 || this.pantry.GAO < 2) {
            this.particles.spawnFloatingText('Thuê trâu cày ô này cần $15 + 2 lon gạo', this.player.x, this.player.y - 60, '#f87171', 11);
            return true;
          }
          this.player.cash -= 15;
          this.pantry.GAO -= 2;
          this.buffaloPlowedCount++;
          this.buffaloJob = { x: pd.x + pd.w / 2, y: pd.y + pd.h / 2, pd };
          this.sound.playMoo();
          this.particles.spawnFloatingText('Thuê trâu cày ô ruộng này: -$15, -2 lon gạo. Trâu đang lội tới cày...', this.player.x, this.player.y - 60, '#e8d07a', 12);
          return true;
        }
      }
      b.riding = !b.riding;
      if (b.riding) this.buffaloJob = null;
      if (!b.riding) {
        b.x = this.player.x;
        b.y = this.player.y;
        b.tx = b.x;
        b.ty = b.y;
        b.waitT = 3;
      }
      this.sound.playMoo();
      this.particles.spawnFloatingText(b.riding ? 'Leo lên lưng trâu' : 'Leo xuống trâu', this.player.x, this.player.y - 60, '#e8dcc0', 11);
      return true;
    }
    const fg = this.figs.find((f) => Math.hypot(f.x - this.player.x, f.y + 10 - this.player.y) < 60);
    if (fg && !this.dayCycle.isNight) {
      if (fg.day === this.nightNumber) this.particles.spawnFloatingText('Sung hái hết rồi, mai chín tiếp', fg.x, fg.y - 60, '#c8b890', 11);
      else {
        fg.day = this.nightNumber;
        this.eat(20);
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 8);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái một vốc sung chín: +20 bụng, +8 máu', fg.x, fg.y - 60, '#e8a0b0', 11);
      }
      return true;
    }
    const bi = this.nearBan();
    if (bi >= 0) {
      if (this.banPicked.get(bi) === this.nightNumber) this.particles.spawnFloatingText('Cây bần này hái rồi', this.player.x, this.player.y - 60, '#c8b890', 11);
      else {
        this.banPicked.set(bi, this.nightNumber);
        this.pantry.RAU += 1;
        this.heat = Math.max(0, this.heat - 20);
        this.eat(8);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái mấy trái bần chua lè: ăn đỡ khát, đem về nấu canh (+1 rau)', this.player.x, this.player.y - 60, '#b8d890', 11);
      }
      return true;
    }
    // Vong 19 — bong sung no sang som: hai ban $4/bong, doi thi an +15 bung
    const ly = !this.dayCycle.isNight && this.dayCycle.time01 < 0.25 ? this.lilies.find((q) => !q.taken && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50) : null;
    if (ly) {
      ly.taken = true;
      this.sound.playPickup();
      if (this.hunger < 60) {
        this.eat(15);
        this.particles.spawnFloatingText('Hái bông súng ăn tại chỗ: +15 bụng', ly.x, ly.y - 50, '#f0b8c8', 11);
      } else {
        this.player.cash += 4;
        this.particles.spawnFloatingText('Hái bông súng bán $4', ly.x, ly.y - 50, '#f0b8c8', 11);
      }
      return true;
    }
    const dd = this.nightNumber >= 2 && !this.dayCycle.isNight ? this.dienDien.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50) : null;
    if (dd && this.terrain.delta && !this.terrain.delta.isWet(dd.x, dd.y)) {
      if (dd.day === this.nightNumber) this.particles.spawnFloatingText('Bông hái hết rồi, mai nở tiếp', dd.x, dd.y - 50, '#c8b890', 11);
      else {
        dd.day = this.nightNumber;
        this.eat(12);
        this.player.cash += 6;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái rổ bông điên điển vàng: nấu canh chua một nửa, bán một nửa (+12 bụng, +$6)', dd.x, dd.y - 50, '#ffe040', 11);
      }
      return true;
    }
    // Vong 21 — cay ban chan song: hai trai ban o cay lon (1 trai/ngay, +15 bung); trong cay moi ven song
    const bt = !this.dayCycle.isNight ? this.banTrees.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50) : null;
    if (bt && this.nightNumber - bt.day >= 2 && bt.fruitDay !== this.nightNumber) {
      bt.fruitDay = this.nightNumber;
      this.eat(15);
      this.sound.playPickup();
      this.particles.spawnFloatingText('Hái trái bần chín ăn tại chỗ: +15 bụng', bt.x, bt.y - 60, '#9ac078', 11);
      return true;
    }
    if (!this.dayCycle.isNight && this.terrain.delta && this.banTrees.length < 4 && this.village.res.TRE >= 1 && !this.fishing.castSpot(this.player, this.terrain.delta)) {
      const d = this.terrain.delta;
      const p = this.player;
      const el = d.elevationAt(p.x, p.y);
      if (d.depthAt(p.x, p.y) === 0 && el >= 0.4 && el < 0.55 && Math.hypot(p.x - d.village.x, p.y - d.village.y) < 1200 && !this.banTrees.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 200)) {
        this.village.res.TRE -= 1;
        this.banTrees.push({ x: Math.round(p.x / 2) * 2, y: Math.round(p.y / 2) * 2, day: this.nightNumber, fruitDay: -1 });
        this.sound.playPickup();
        this.particles.spawnFloatingText('Trồng cây bần non ven sông — 2 đêm nữa lớn, chắn sóng cho nhà gần đó', p.x, p.y - 60, '#9ac078', 11);
        return true;
      }
    }
    // Vong 15 — be rau muong noi tren song: hai rau tren be moi sang
    const rf = this.raft && !this.dayCycle.isNight && Math.hypot(this.raft.x - this.player.x, this.raft.y - this.player.y) < 80 ? this.raft : null;
    if (rf) {
      if (rf.day === this.nightNumber) this.particles.spawnFloatingText('Bè rau muống hái rồi, mai đọt mới lên', rf.x, rf.y - 40, '#c8b890', 11);
      else {
        rf.day = this.nightNumber;
        this.pantry.RAU += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Ngắt hai bó rau muống trên bè đem về bếp — cá lượn dưới bè, câu gần đây dễ dính', rf.x, rf.y - 40, '#9ae07a', 11);
      }
      return true;
    }
    const rm = !this.dayCycle.isNight ? this.rauMuong.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 60) : null;
    if (rm) {
      if (rm.day === this.nightNumber) this.particles.spawnFloatingText('Đám rau muống hái rồi, mai đọt mới lên', rm.x, rm.y - 40, '#c8b890', 11);
      else {
        rm.day = this.nightNumber;
        this.pantry.RAU += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Ngắt hai bó rau muống non đem về bếp', rm.x, rm.y - 40, '#9ae07a', 11);
      }
      return true;
    }
    const kl = this.kiln;
    if (kl && !this.dayCycle.isNight && Math.hypot(kl.x - this.player.x, kl.y - this.player.y) < 60) {
      if (kl.loaded) this.particles.spawnFloatingText('Lò đang hầm than, sáng mai mới cào', kl.x, kl.y - 60, '#c8b890', 11);
      else if (this.village.res.TRE < 2) this.particles.spawnFloatingText('Hầm than cần 2 tre', kl.x, kl.y - 60, '#f87171', 11);
      else {
        this.village.res.TRE -= 2;
        kl.loaded = true;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Chất tre vô lò, trét bùn, nhóm lửa hầm than tới sáng', kl.x, kl.y - 60, '#e8c090', 11);
      }
      return true;
    }
    const bk = this.brickKiln;
    if (bk && !this.dayCycle.isNight && Math.hypot(bk.x - this.player.x, bk.y - this.player.y) < 60) {
      if (bk.firing) this.particles.spawnFloatingText('Lò gạch đang nung, sáng mai mới dỡ gạch', bk.x, bk.y - 60, '#c8b890', 11);
      else if (this.village.res.TRE < 2) this.particles.spawnFloatingText('Nung gạch cần 2 tre làm củi (đất sét lấy ở bờ sông)', bk.x, bk.y - 60, '#f87171', 11);
      else {
        this.village.res.TRE -= 2;
        bk.firing = true;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Chất đất sét vô lò gạch, nhóm lửa nung tới sáng', bk.x, bk.y - 60, '#e8c090', 11);
      }
      return true;
    }
    const hg = this.herbGarden;
    if (hg && !this.dayCycle.isNight && Math.hypot(hg.x - this.player.x, hg.y - this.player.y) < 60) {
      const ready = hg.plantedDay >= 0 && this.nightNumber > hg.plantedDay;
      if (ready) {
        hg.plantedDay = -1;
        this.herbs += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 2 lá thuốc nam phơi khô (đang có ' + this.herbs + ' lá)', hg.x, hg.y - 50, '#9ae07a', 11);
      } else if (hg.plantedDay < 0 && this.herbs > 0 && this.player.health < this.player.maxHealth) {
        this.herbs--;
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
        this.fear = Math.max(0, this.fear - 10);
        this.heat = Math.max(0, this.heat - 30);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Sắc lá thuốc nam uống: +30 máu, bớt 30 nóng, lòng nhẹ hẳn', hg.x, hg.y - 50, '#9ae07a', 11);
      } else if (hg.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Gieo thuốc nam cần 1 bó rau làm giống', hg.x, hg.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          hg.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt thuốc nam xuống luống · qua đêm là mọc, sáng mai hái lá', hg.x, hg.y - 50, '#9ae07a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Thuốc nam mới gieo, sáng mai mới hái được lá', hg.x, hg.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 25 — bui la dua: moi sang ra 2 la, hai mang toi da 6; 2 la + 1 gao nau che la dua o bep
    const pdn = this.pandan;
    if (pdn && !this.dayCycle.isNight && Math.hypot(pdn.x - this.player.x, pdn.y - this.player.y) < 60) {
      if (pdn.leaves <= 0) this.particles.spawnFloatingText('Hôm nay hái hết lá dứa rồi, mai bụi lại ra lá mới', pdn.x, pdn.y - 50, '#c8b890', 11);
      else if (this.pandanLeaves >= 6) this.particles.spawnFloatingText('Lá dứa đầy giỏ (6) — đem nấu chè lá dứa ở bếp đi', pdn.x, pdn.y - 50, '#c8b890', 11);
      else {
        pdn.leaves = 0;
        this.pandanLeaves += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 2 lá dứa thơm ngát (đang có ' + this.pandanLeaves + '/6 lá — 2 lá + 1 gạo nấu chè lá dứa)', pdn.x, pdn.y - 50, '#8ad88a', 11);
      }
      return true;
    }
    // Vong 25 — trong cay sau rieng: gieo 1 rau, 2 dem sau ra 1 qua moi sang (toi da 2 qua roi tan); hai co 25% gai dam -5 mau, an +35 bung hoac ban $20
    const dr = this.durian;
    if (dr && !this.dayCycle.isNight && Math.hypot(dr.x - this.player.x, dr.y - this.player.y) < 60) {
      if (dr.fruits > 0) {
        dr.fruits--;
        if (Math.random() < 0.25) {
          this.player.health = Math.max(1, this.player.health - 5);
          this.particles.spawnFloatingText('Gai sầu riêng đâm đau điếng tay: -5 máu', dr.x, dr.y - 70, '#f87171', 11);
        }
        if (this.hunger < 60) {
          this.eat(35);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái sầu riêng chín cây ăn liền: +35 bụng, thơm nức mũi', dr.x, dr.y - 50, '#d8c25a', 11);
        } else {
          this.player.cash += 20;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái sầu riêng chín bán $20 (còn ' + dr.fruits + ' quả trên cây)', dr.x, dr.y - 50, '#d8c25a', 11);
        }
        if (dr.total >= 2 && dr.fruits === 0) {
          dr.plantedDay = -1;
          dr.total = 0;
          this.particles.spawnFloatingText('Cây sầu riêng tàn rồi — gieo cây mới đi', dr.x, dr.y - 70, '#c8b890', 11);
        }
      } else if (dr.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng sầu riêng cần 1 rau làm giống', dr.x, dr.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          dr.plantedDay = this.nightNumber;
          dr.fruits = 0;
          dr.total = 0;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt sầu riêng xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả', dr.x, dr.y - 50, '#d8c25a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây sầu riêng mới trồng, 2 đêm nữa mới có quả', dr.x, dr.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 27 — trong cay mit: gieo 1 rau, 2 dem sau ra 1 qua moi sang (toi da 2 qua roi tan); qua to an +40 bung hoac ban $25
    const jk = this.jackfruit;
    if (jk && !this.dayCycle.isNight && Math.hypot(jk.x - this.player.x, jk.y - this.player.y) < 60) {
      if (jk.fruits > 0) {
        jk.fruits--;
        if (this.hunger < 60) {
          this.eat(40);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bổ mít chín cây ăn liền: +40 bụng, ngọt lịm tới tận cuống', jk.x, jk.y - 50, '#e8c832', 11);
        } else {
          this.player.cash += 25;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái mít chín bán $25 (còn ' + jk.fruits + ' quả trên cây)', jk.x, jk.y - 50, '#e8c832', 11);
        }
        if (jk.total >= 2 && jk.fruits === 0) {
          jk.plantedDay = -1;
          jk.total = 0;
          this.particles.spawnFloatingText('Cây mít tàn rồi — gieo cây mới đi', jk.x, jk.y - 70, '#c8b890', 11);
        }
      } else if (jk.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng mít cần 1 rau làm giống', jk.x, jk.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          jk.plantedDay = this.nightNumber;
          jk.fruits = 0;
          jk.total = 0;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt mít xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả to', jk.x, jk.y - 50, '#e8c832', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây mít mới trồng, 2 đêm nữa mới có quả', jk.x, jk.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 28 — trong cay chom chom: gieo 1 rau, 2 dem sau ra 1 qua moi sang (toi da 2 qua roi tan); an +30 bung hoac ban $18
    const rbt = this.rambutan;
    if (rbt && !this.dayCycle.isNight && Math.hypot(rbt.x - this.player.x, rbt.y - this.player.y) < 60) {
      if (rbt.fruits > 0) {
        rbt.fruits--;
        if (this.hunger < 60) {
          this.eat(30);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bóc chôm chôm chín cây ăn liền: +30 bụng, ngọt thơm', rbt.x, rbt.y - 50, '#e8503a', 11);
        } else {
          this.player.cash += 18;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái chôm chôm bán $18 (còn ' + rbt.fruits + ' quả trên cây)', rbt.x, rbt.y - 50, '#e8503a', 11);
        }
        if (rbt.total >= 2 && rbt.fruits === 0) {
          rbt.plantedDay = -1;
          rbt.total = 0;
          this.particles.spawnFloatingText('Cây chôm chôm tàn rồi — gieo cây mới đi', rbt.x, rbt.y - 70, '#c8b890', 11);
        }
      } else if (rbt.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng chôm chôm cần 1 rau làm giống', rbt.x, rbt.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          rbt.plantedDay = this.nightNumber;
          rbt.fruits = 0;
          rbt.total = 0;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt chôm chôm xuống đất · 2 đêm sau cây lớn, mỗi sáng ra 1 quả đỏ', rbt.x, rbt.y - 50, '#e8503a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây chôm chôm mới trồng, 2 đêm nữa mới có quả', rbt.x, rbt.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 24 — trong khoai lang: gieo 1 rau, 2 dem sau dao 3 cu; doi thi nuong an +25 bung, no thi ban ve chai $8/cu
    const swp = this.sweetPotato;
    if (swp && !this.dayCycle.isNight && Math.hypot(swp.x - this.player.x, swp.y - this.player.y) < 60) {
      const spReady = swp.plantedDay >= 0 && this.nightNumber > swp.plantedDay + 1;
      if (spReady) {
        swp.plantedDay = -1;
        this.potatoes += 3;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Đào được 3 củ khoai lang (đang có ' + this.potatoes + ' củ — đói thì nướng ăn, no thì bán ve chai $8)', swp.x, swp.y - 50, '#e8b060', 11);
      } else if (this.potatoes > 0 && this.hunger < 60) {
        this.potatoes--;
        this.eat(25);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Nướng khoai lang ăn: +25 bụng (còn ' + this.potatoes + ' củ)', swp.x, swp.y - 50, '#e8b060', 11);
      } else if (this.potatoes > 0) {
        this.particles.spawnFloatingText('Khoai nướng ngon nhất lúc đói — đang no rồi, đem bán ve chai $8/củ đi', swp.x, swp.y - 50, '#c8b890', 11);
      } else if (swp.plantedDay < 0) {
        if (this.pantry.RAU < 1) {
          this.particles.spawnFloatingText('Gieo khoai lang cần 1 rau làm giống', swp.x, swp.y - 50, '#f87171', 11);
        } else {
          this.pantry.RAU--;
          swp.plantedDay = this.nightNumber;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Gieo khoai lang xuống luống — 2 đêm nữa đào được 3 củ', swp.x, swp.y - 50, '#e8b060', 11);
        }
      } else {
        this.particles.spawnFloatingText('Khoai lang đang lớn (' + (swp.plantedDay + 2 - this.nightNumber) + ' đêm nữa mới đào được)', swp.x, swp.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 29 — trong cay nghe: gieo 1 rau, 2 dem sau dao 3 cu (mang toi da 6); 1 ca + 1 nghe kho nghe o bep
    const trm = this.turmeric;
    if (trm && !this.dayCycle.isNight && Math.hypot(trm.x - this.player.x, trm.y - this.player.y) < 60) {
      const tmReady = trm.plantedDay >= 0 && this.nightNumber > trm.plantedDay + 1;
      if (tmReady) {
        if (this.turmericRoots >= 6) {
          this.particles.spawnFloatingText('Nghệ đầy giỏ (6) — đem kho cá ở bếp đi', trm.x, trm.y - 50, '#c8b890', 11);
        } else {
          trm.plantedDay = -1;
          this.turmericRoots = Math.min(6, this.turmericRoots + 3);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Đào được 3 củ nghệ vàng ươm (đang có ' + this.turmericRoots + '/6 củ — 1 cá + 1 nghệ kho nghệ)', trm.x, trm.y - 50, '#e8a820', 11);
        }
      } else if (this.turmericRoots > 0) {
        this.particles.spawnFloatingText('Củ nghệ để kho cá ở bếp, ăn sống cay lắm — đem kho cá đi', trm.x, trm.y - 50, '#c8b890', 11);
      } else if (trm.plantedDay < 0) {
        if (this.pantry.RAU < 1) {
          this.particles.spawnFloatingText('Gieo nghệ cần 1 rau làm giống', trm.x, trm.y - 50, '#f87171', 11);
        } else {
          this.pantry.RAU--;
          trm.plantedDay = this.nightNumber;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Gieo nghệ xuống luống — 2 đêm nữa đào được 3 củ', trm.x, trm.y - 50, '#e8a820', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây nghệ đang lớn (' + (trm.plantedDay + 2 - this.nightNumber) + ' đêm nữa mới đào được)', trm.x, trm.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 24 — hai trau cau: moi sang ra 2 la + 2 qua, hai 1 bo (1 la + 1 cau) mang toi da 2 bo
    const btl = this.betel;
    if (btl && !this.dayCycle.isNight && Math.hypot(btl.x - this.player.x, btl.y - this.player.y) < 60) {
      if (btl.leaves <= 0 || btl.nuts <= 0) {
        this.particles.spawnFloatingText('Giàn trầu hết lá cau rồi, mai lại ra lá mới', btl.x, btl.y - 50, '#c8b890', 11);
      } else if (this.betelSets >= 2) {
        this.particles.spawnFloatingText('Mang đủ 2 bộ trầu cau rồi — đem biếu bà Tư ở sân làng đi', btl.x, btl.y - 50, '#c8b890', 11);
      } else {
        btl.leaves--;
        btl.nuts--;
        this.betelSets++;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 1 bộ trầu cau (đang mang ' + this.betelSets + ' bộ — biếu bà Tư ở sân làng)', btl.x, btl.y - 50, '#e8a8b8', 11);
      }
      return true;
    }
    // Vong 24 — trong mia ven song: moi sang moc 2 cay, chat mang toi da 4; doi thi an song +15 bung, 2 cay ep nuoc mia o bep
    const sgc = this.sugarcane;
    if (sgc && !this.dayCycle.isNight && Math.hypot(sgc.x - this.player.x, sgc.y - this.player.y) < 60) {
      if (sgc.stalks <= 0) {
        this.particles.spawnFloatingText('Bụi mía hết cây rồi, mai lại mọc cây mới', sgc.x, sgc.y - 50, '#c8b890', 11);
      } else if (this.hunger < 60) {
        sgc.stalks--;
        this.eat(15);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Chặt mía ăn sống ngọt lịm: +15 bụng', sgc.x, sgc.y - 50, '#b8e88a', 11);
      } else if (this.mia >= 4) {
        this.particles.spawnFloatingText('Mang đủ 4 cây mía rồi — đem ép nước mía ở bếp đi', sgc.x, sgc.y - 50, '#c8b890', 11);
      } else {
        sgc.stalks--;
        this.mia++;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Chặt 1 cây mía (đang mang ' + this.mia + ' cây — 2 cây ép được nước mía ở bếp)', sgc.x, sgc.y - 50, '#b8e88a', 11);
      }
      return true;
    }
    // Vòng 22 — nuôi tằm lấy tơ: hái lá dâu ở cây dâu, cho tằm ăn 2 lần thì làm kén
    const mulb = this.mulberry;
    if (mulb && !this.dayCycle.isNight && Math.hypot(mulb.x - this.player.x, mulb.y - this.player.y) < 60) {
      if (mulb.leaves <= 0) {
        this.particles.spawnFloatingText('Cây dâu hết lá non rồi, mai lại ra lá mới', mulb.x, mulb.y - 50, '#c8b890', 11);
      } else if (this.silkLeaves >= 3) {
        this.particles.spawnFloatingText('Mang đủ 3 lá dâu rồi — đem cho tằm ăn đi', mulb.x, mulb.y - 50, '#c8b890', 11);
      } else {
        mulb.leaves--;
        this.silkLeaves++;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Hái lá dâu non cho tằm ăn (đang mang ${this.silkLeaves} lá)`, mulb.x, mulb.y - 50, '#7ac85a', 11);
      }
      return true;
    }
    const silkB = this.silkBasket;
    if (silkB && !this.dayCycle.isNight && Math.hypot(silkB.x - this.player.x, silkB.y - this.player.y) < 60) {
      // Vong 24 — may ao ba ba bang to: 2 ken to may 1 ao (1 lan/van), mac ao thi so tang cham 15% + di nhanh 5%
      if (!this.silkShirt && silkB.cocoons >= 2) {
        silkB.cocoons -= 2;
        this.silkShirt = true;
        this.sound.playAchievement();
        this.ui.showEventBanner('👘 May áo bà ba bằng tơ lụa! Áo mềm mát, mặc vào đêm bớt sợ hẳn (sợ tăng chậm 15%), đi cũng nhanh hơn một chút.', 5000);
      } else if (silkB.cocoons > 0) {
        const cash = silkB.cocoons * 25;
        silkB.cocoons = 0;
        this.player.cash += cash;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Thu kén tằm bán cho ghe chợ: +$${cash}`, silkB.x, silkB.y - 50, '#f2f0e8', 12);
      } else if (silkB.fedDay === this.nightNumber) {
        this.particles.spawnFloatingText('Hôm nay cho tằm ăn rồi, mai lại cho ăn tiếp', silkB.x, silkB.y - 50, '#c8b890', 11);
      } else if (this.silkLeaves < 1) {
        this.particles.spawnFloatingText('Tằm đói rồi — hái lá dâu ở cây dâu cho nó ăn', silkB.x, silkB.y - 50, '#f87171', 11);
      } else {
        this.silkLeaves--;
        silkB.fedDay = this.nightNumber;
        silkB.feedCount++;
        this.sound.playPickup();
        if (silkB.feedCount >= 2) {
          silkB.feedCount = 0;
          silkB.cocoons = Math.min(2, silkB.cocoons + 1);
          this.particles.spawnFloatingText('Tằm ăn no, nhả tơ làm kén trắng — mai thu kén bán $25', silkB.x, silkB.y - 50, '#f2f0e8', 12);
        } else {
          this.particles.spawnFloatingText('Cho tằm ăn lá dâu (đã cho ăn 1/2 lần, mai cho ăn nữa là làm kén)', silkB.x, silkB.y - 50, '#7ac85a', 11);
        }
      }
      return true;
    }
    // Vòng 22 — ruộng muối ven sông: lượm muối trắng, tối đa 5 bao; ủ mắm nhanh hoặc bán ve chai
    const saltF = this.saltField;
    if (saltF && !this.dayCycle.isNight && Math.hypot(saltF.x - this.player.x, saltF.y - this.player.y) < 60) {
      if (this.saltPiles <= 0) {
        this.particles.spawnFloatingText('Ruộng muối chưa kết tinh, mai nắng lại có', saltF.x, saltF.y - 50, '#c8b890', 11);
      } else if (this.salt >= 5) {
        this.particles.spawnFloatingText('Bao muối đầy rồi (5) — đem ủ mắm hoặc bán ve chai $8 đi', saltF.x, saltF.y - 50, '#c8b890', 11);
      } else {
        this.saltPiles--;
        this.salt++;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Lượm muối trắng vô bao (đang có ${this.salt} muối — ủ mắm nhanh, bán ve chai $8)`, saltF.x, saltF.y - 50, '#f2f0e8', 11);
      }
      return true;
    }
    // Vòng 16 — ủ mắm cá linh: 3 cá trong bếp bỏ vô hũ ướp muối, 2 đêm sau mắm chín
    const mj = this.mamJar;
    if (mj && !this.dayCycle.isNight && Math.hypot(mj.x - this.player.x, mj.y - this.player.y) < 60) {
      const ready = mj.startedDay >= 0 && this.nightNumber > mj.startedDay + (this.mamSalted ? 0 : 1);
      if (ready) {
        mj.startedDay = -1;
        this.mamSalted = false;
        if (this.hunger < 60) {
          this.eat(40);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Mở hũ mắm cá linh thơm nức: ăn với cơm nguội +40 bụng', mj.x, mj.y - 50, '#e8c090', 11);
        } else {
          this.player.cash += 45;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bán hũ mắm cá linh cho ghe hàng rong: +$45', mj.x, mj.y - 50, '#e8c090', 11);
        }
      } else if (mj.startedDay < 0) {
        if (this.pantry.CA < 3) this.particles.spawnFloatingText('Ủ mắm cá linh cần 3 cá trong bếp', mj.x, mj.y - 50, '#f87171', 11);
        else {
          this.pantry.CA -= 3;
          mj.startedDay = this.nightNumber;
          if (this.salt >= 1) {
            this.salt--;
            this.mamSalted = true;
            this.sound.playMinePlace();
            this.particles.spawnFloatingText('Cho 3 cá vô hũ ướp muối trắng — có muối nên mai là chín', mj.x, mj.y - 50, '#e8c090', 11);
          } else {
            this.sound.playMinePlace();
            this.particles.spawnFloatingText('Cho 3 cá vô hũ ướp muối, đậy lá chuối — 2 đêm sau là mắm chín', mj.x, mj.y - 50, '#e8c090', 11);
          }
        }
      } else {
        this.particles.spawnFloatingText(this.mamSalted ? 'Mắm đang ủ, mai là chín (ướp muối trắng)' : 'Mắm đang ủ, 2 đêm nữa mới chín', mj.x, mj.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vòng 16 — trồng cây xoài: gieo 1 rau làm giống, 2 đêm sau hái 3 xoài cát
    const mg = this.mangoTree;
    if (mg && !this.dayCycle.isNight && Math.hypot(mg.x - this.player.x, mg.y - this.player.y) < 60) {
      const ready = mg.plantedDay >= 0 && this.nightNumber > mg.plantedDay + 1;
      if (ready) {
        mg.plantedDay = -1;
        this.eat(25);
        this.player.cash += 20;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 3 xoài cát chín cây: ăn 1 quả +25 bụng, bán 2 quả +$20', mg.x, mg.y - 50, '#ffd27a', 11);
      } else if (mg.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng xoài cần 1 bó rau làm giống', mg.x, mg.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          mg.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt xoài xuống đất · 2 đêm sau cây lớn, hái xoài cát', mg.x, mg.y - 50, '#ffd27a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây xoài mới trồng, 2 đêm nữa mới hái được', mg.x, mg.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vòng 23 — cây so đũa: hái 2 bông mỗi sáng (mang tối đa 6), 1 cá + 2 bông nấu canh chua bông so đũa ở bếp
    // Vong 26 — hai rau dang: moi sang ra 2 nam (mang toi da 6), 1 ca + 2 rau dang nau lau ca keo o bep
    const bh = this.bitterHerb;
    if (bh && !this.dayCycle.isNight && Math.hypot(bh.x - this.player.x, bh.y - this.player.y) < 60) {
      if (bh.leaves <= 0) this.particles.spawnFloatingText('Hôm nay hái hết rau đắng rồi, mai lại ra nắm mới', bh.x, bh.y - 50, '#c8b890', 11);
      else if (this.bitterLeaves >= 6) this.particles.spawnFloatingText('Rau đắng đầy giỏ (6) — đem nấu lẩu cá kèo ở bếp đi', bh.x, bh.y - 50, '#c8b890', 11);
      else {
        bh.leaves = 0;
        this.bitterLeaves += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 2 nắm rau đắng xanh non (đang có ' + this.bitterLeaves + '/6 nắm — 1 cá + 2 nắm nấu lẩu cá kèo)', bh.x, bh.y - 50, '#8ac85a', 11);
      }
      return true;
    }
    // Vong 27 — bui la gai: moi sang ra 2 la (mang toi da 6), 2 la + 1 gao goi banh it la gai o bep
    const rmi = this.ramie;
    if (rmi && !this.dayCycle.isNight && Math.hypot(rmi.x - this.player.x, rmi.y - this.player.y) < 60) {
      if (rmi.leaves <= 0) this.particles.spawnFloatingText('Hôm nay hái hết lá gai rồi, mai bụi lại ra lá mới', rmi.x, rmi.y - 50, '#c8b890', 11);
      else if (this.ramieLeaves >= 6) this.particles.spawnFloatingText('Lá gai đầy giỏ (6) — đem gói bánh ít ở bếp đi', rmi.x, rmi.y - 50, '#c8b890', 11);
      else {
        rmi.leaves = 0;
        this.ramieLeaves += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 2 lá gai to bản (đang có ' + this.ramieLeaves + '/6 lá — 2 lá + 1 gạo gói bánh ít lá gai)', rmi.x, rmi.y - 50, '#5a9a4a', 11);
      }
      return true;
    }
    // Vong 28 — hai sa: moi sang ra 2 tep (mang toi da 6), 1 ca + 1 sa nau ca kho sa ot o bep
    const lmg = this.lemongrass;
    if (lmg && !this.dayCycle.isNight && Math.hypot(lmg.x - this.player.x, lmg.y - this.player.y) < 60) {
      if (lmg.stalks <= 0) this.particles.spawnFloatingText('Hôm nay hái hết sả rồi, mai bụi lại ra tép mới', lmg.x, lmg.y - 50, '#c8b890', 11);
      else if (this.lemongrassStalks >= 6) this.particles.spawnFloatingText('Sả đầy giỏ (6) — đem kho sả ớt ở bếp đi', lmg.x, lmg.y - 50, '#c8b890', 11);
      else {
        lmg.stalks = 0;
        this.lemongrassStalks += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Nhổ 2 tép sả thơm nức (đang có ' + this.lemongrassStalks + '/6 tép — 1 cá + 1 sả kho sả ớt)', lmg.x, lmg.y - 50, '#8ad88a', 11);
      }
      return true;
    }
    // Vong 29 — hai rau cang cua: moi sang ra 2 nam (mang toi da 6), 2 nam + 1 trung nau goi rau cang cua o bep
    const chb = this.crabHerb;
    if (chb && !this.dayCycle.isNight && Math.hypot(chb.x - this.player.x, chb.y - this.player.y) < 60) {
      if (chb.leaves <= 0) this.particles.spawnFloatingText('Hôm nay hái hết rau càng cua rồi, mai bụi lại ra nắm mới', chb.x, chb.y - 50, '#c8b890', 11);
      else if (this.crabHerbLeaves >= 6) this.particles.spawnFloatingText('Rau càng cua đầy giỏ (6) — đem nấu gỏi ở bếp đi', chb.x, chb.y - 50, '#c8b890', 11);
      else {
        chb.leaves = 0;
        this.crabHerbLeaves += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái 2 nắm rau càng cua mọng nước (đang có ' + this.crabHerbLeaves + '/6 nắm — 2 nắm + 1 trứng nấu gỏi)', chb.x, chb.y - 50, '#8ad88a', 11);
      }
      return true;
    }
    const sd = this.soDuaTree;
    if (sd && !this.dayCycle.isNight && Math.hypot(sd.x - this.player.x, sd.y - this.player.y) < 60) {
      if (sd.flowers <= 0) this.particles.spawnFloatingText('Hôm nay hái hết bông rồi, mai cây lại nở', sd.x, sd.y - 50, '#c8b890', 11);
      else if (this.soDua >= 6) this.particles.spawnFloatingText('Bông so đũa đầy giỏ (6) — đem nấu canh chua ở bếp đi', sd.x, sd.y - 50, '#c8b890', 11);
      else {
        sd.flowers = 0;
        this.soDua += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Hái 2 bông so đũa trắng muốt (đang có ${this.soDua}/6 bông — 1 cá + 2 bông nấu canh chua)`, sd.x, sd.y - 50, '#f0f0e0', 11);
      }
      return true;
    }
    // Vòng 23 — bụi chuối hái lá: hái 2 lá/ngày (mang tối đa 6), gói bánh tét ở bếp (4 lá + 1 gạo)
    const bnb = this.bananaBush;
    if (bnb && !this.dayCycle.isNight && Math.hypot(bnb.x - this.player.x, bnb.y - this.player.y) < 60) {
      if (bnb.pickedDay === this.nightNumber) this.particles.spawnFloatingText('Hôm nay hái đủ 2 lá rồi, mai hái tiếp', bnb.x, bnb.y - 50, '#c8b890', 11);
      else if (this.bananaLeaves >= 6) this.particles.spawnFloatingText('Lá chuối đầy giỏ (6) — đem gói bánh tét ở bếp đi', bnb.x, bnb.y - 50, '#c8b890', 11);
      else {
        bnb.pickedDay = this.nightNumber;
        this.bananaLeaves += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Hái 2 lá chuối xanh mướt (đang có ${this.bananaLeaves}/6 lá — đủ 4 lá + 1 gạo thì gói bánh tét)`, bnb.x, bnb.y - 50, '#9fe8a8', 11);
      }
      return true;
    }
    // Vòng 23 — trồng cây đu đủ: gieo 1 rau, lớn sau 1 đêm, ra 1 quả mỗi sáng (tối đa 3 quả rồi tàn); hái ăn +20 bụng hoặc bán $8
    const pp = this.papaya;
    if (pp && !this.dayCycle.isNight && Math.hypot(pp.x - this.player.x, pp.y - this.player.y) < 60) {
      if (pp.fruits > 0) {
        pp.fruits--;
        if (this.hunger < 60) {
          this.eat(20);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái đu đủ chín cây ăn liền: +20 bụng, ngọt lịm', pp.x, pp.y - 50, '#ffd27a', 11);
        } else {
          this.player.cash += 8;
          this.sound.playPickup();
          this.particles.spawnFloatingText(`Hái đu đủ chín bán $8 (còn ${pp.fruits} quả trên cây)`, pp.x, pp.y - 50, '#ffd27a', 11);
        }
        if (pp.total >= 3 && pp.fruits === 0) {
          pp.plantedDay = -1;
          pp.total = 0;
          this.particles.spawnFloatingText('Cây đu đủ tàn rồi — gieo cây mới đi', pp.x, pp.y - 70, '#c8b890', 11);
        }
      } else if (pp.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng đu đủ cần 1 bó rau làm giống', pp.x, pp.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          pp.plantedDay = this.nightNumber;
          pp.fruits = 0;
          pp.total = 0;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt đu đủ xuống đất · mai cây lớn, mỗi sáng ra 1 quả', pp.x, pp.y - 50, '#ffd27a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây đu đủ mới trồng, mai mới có quả', pp.x, pp.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vòng 16 — kho lúa chung: gửi gạo vô kho, mỗi bình minh nhà nào ăn được gạo kho thì góp đạn nhiều hơn
    const gr = this.granary;
    if (gr && !this.dayCycle.isNight && Math.hypot(gr.x - this.player.x, gr.y - this.player.y) < 60) {
      if (this.pantry.GAO < 5) this.particles.spawnFloatingText(`Gửi kho lúa cần 5 lon gạo (kho đang có ${gr.rice}/20)`, gr.x, gr.y - 50, '#f87171', 11);
      else if (gr.rice >= 20) this.particles.spawnFloatingText('Kho lúa đầy rồi (20/20), bà con no ấm', gr.x, gr.y - 50, '#c8b890', 11);
      else {
        this.pantry.GAO -= 5;
        gr.rice += 5;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText(`Gửi 5 lon gạo vô kho lúa chung (kho đang có ${gr.rice}/20) — sáng mai nhà nào ăn được thì góp đạn nhiều hơn`, gr.x, gr.y - 50, '#e8c090', 11);
      }
      return true;
    }
    // Vong 12 — dot rom hun chuot dong: E gan chuot dang chay thi bat duoc, ban $5/con
    // Vong 13 — dot dong hun chuot: doi bung thi nuong an tai cho +20 bung thay vi ban
    for (let i = this.fieldRats.length - 1; i >= 0; i--) {
      const fr = this.fieldRats[i];
      if (Math.hypot(fr.x - this.player.x, fr.y - this.player.y) < 40) {
        this.fieldRats.splice(i, 1);
        this.sound.playPickup();
        if (this.hunger < 50) {
          this.eat(20);
          this.particles.spawnFloatingText('Bắt được chuột đồng, nướng trui ăn tại chỗ: +20 bụng', fr.x, fr.y - 30, '#ffb04a', 11);
        } else {
          this.player.cash += 5;
          this.particles.spawnFloatingText('Bắt được chuột đồng, bán $5 (chuột đồng béo, người ta mua làm thịt)', fr.x, fr.y - 30, '#e8d07a', 11);
        }
        return true;
      }
    }
    // Vong 20 — cay dam lua chet: o ruong da gat, ton 1 rau cay lai thi gat them duoc 1 lan trong ngay
    if (!this.dayCycle.isNight) {
      const pd = paddyAt(this.paddies, this.player.x, this.player.y);
      if (pd && pd.harvested && !pd.burnt && pd.replantDay !== this.nightNumber && this.pantry.RAU >= 1) {
        this.pantry.RAU--;
        pd.harvested = false;
        pd.replantDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Cấy dặm lúa chét xong — ô ruộng mọc lại, gặt thêm được một lần hôm nay', this.player.x, this.player.y - 60, '#a8d8a0', 11);
        return true;
      }
    }
    // Vong 13 — dot dong hun chuot sau mua gat: dung tren o ruong da gat, dot ra ton 1 dau, 5 chuot chay ra
    if (!this.dayCycle.isNight) {
      const pd = paddyAt(this.paddies, this.player.x, this.player.y);
      if (pd && pd.harvested && !pd.burnt) {
        if (this.village.res.DAU < 1) {
          this.particles.spawnFloatingText('Đốt đồng hun chuột cần 1 dầu', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.DAU--;
          pd.burnt = true;
          this.chemistry.igniteAt(pd.x + pd.w / 2, pd.y + pd.h / 2, 60, 4);
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2 + Math.random();
            this.fieldRats.push({ x: pd.x + pd.w / 2 + Math.cos(a) * 30, y: pd.y + pd.h / 2 + Math.sin(a) * 20, t: 25, face: Math.cos(a) > 0 ? 1 : -1 });
          }
          this.sound.playFlame();
          this.particles.spawnFloatingText('Đốt đồng hun chuột! 5 con chuột đồng chạy tán loạn khỏi đám rạ — đuổi theo mà bắt, bán $5/con, đói thì nướng ăn', pd.x + pd.w / 2, pd.y - 20, '#ffb04a', 12);
        }
        return true;
      }
    }
    // Vong 12 — dot rom hun chuot dong: ban ngay dot dong rom ton 1 dau, 3 chuot chay ra
    if (!this.dayCycle.isNight) {
      for (let i = this.haystacks.length - 1; i >= 0; i--) {
        const h = this.haystacks[i];
        if (Math.hypot(h.x - this.player.x, h.y - this.player.y) < 60) {
          if (this.village.res.DAU < 1) {
            this.particles.spawnFloatingText('Đốt rơm hun chuột cần 1 dầu', this.player.x, this.player.y - 60, '#f87171', 11);
          } else {
            this.village.res.DAU--;
            this.haystacks.splice(i, 1);
            this.chemistry.igniteAt(h.x, h.y, 40, 4);
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI * 2 + Math.random();
              this.fieldRats.push({ x: h.x + Math.cos(a) * 20, y: h.y + Math.sin(a) * 14, t: 25, face: Math.cos(a) > 0 ? 1 : -1 });
            }
            this.sound.playFlame();
            this.particles.spawnFloatingText('Đốt rơm hun chuột! 3 con chuột đồng chạy tán loạn — đuổi theo mà bắt, bán $5/con', h.x, h.y - 50, '#ffb04a', 12);
          }
          return true;
        }
      }
    }
    // Vong 14 — trong dua nuoc: hai la khi bui lon (qua 3 dem), trong bui moi ven rach vao buoi sang
    const np = this.nipa.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (np && !this.dayCycle.isNight) {
      if (this.nightNumber > np.plantedNight + 2) {
        this.nipa.splice(this.nipa.indexOf(np), 1);
        this.nipaLeaves += 2;
        this.village.res.DUA++;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái được 2 tàu lá dừa nước (đang có ' + this.nipaLeaves + ' lá — lợp mái dột không tốn tre), kèm 1 trái dừa nước rụng', np.x, np.y - 60, '#a8d8a0', 12);
      } else {
        this.particles.spawnFloatingText('Dừa nước đang lớn, còn ' + (np.plantedNight + 3 - this.nightNumber) + ' đêm nữa mới hái được lá', np.x, np.y - 50, '#c8b890', 11);
      }
      return true;
    }
    if (!this.dayCycle.isNight && this.dayCycle.time01 < 0.28 && this.nipa.length < 4) {
      const spot = this.fishing.castSpot(this.player, this.terrain.delta);
      if (spot && !this.nipa.some((q) => Math.hypot(q.x - spot.x, q.y - spot.y) < 120)) {
        if (this.village.res.DUA < 1) {
          this.particles.spawnFloatingText('Trồng dừa nước cần 1 trái dừa làm giống', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.DUA--;
          this.nipa.push({ x: spot.x, y: spot.y, plantedNight: this.nightNumber });
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Trồng dừa nước ven rạch — 3 đêm sau hái được 2 tàu lá lợp nhà', spot.x, spot.y - 50, '#a8d8a0', 12);
        }
        return true;
      }
    }
    // Vong 14 — le cung Ca Ong o ben: sang cung 2 ca + $10 o dau ben, Ca Ong phu ho song yen bien lang
    if (!this.dayCycle.isNight && this.dayCycle.time01 < 0.35 && this.caOngDoneDay !== this.nightNumber && this.atPierEnd()) {
      if (this.pantry.CA < 2 || this.player.cash < 10) {
        this.particles.spawnFloatingText('Cúng Cá Ông cần 2 cá + $10 (đang có ' + this.pantry.CA + ' cá, $' + this.player.cash + ')', this.player.x, this.player.y - 60, '#f87171', 11);
        return true;
      }
      this.pantry.CA -= 2;
      this.player.cash -= 10;
      this.caOngNight = this.nightNumber;
      this.caOngDoneDay = this.nightNumber;
      this.sound.playAchievement();
      const d0 = this.terrain.delta;
      if (d0) {
        const sc = this.camera.getVirtualScale();
        const b = spawnBoat(this.camera.x, this.camera.y, this.camera.virtualWidth / sc / 2, this.camera.virtualHeight / sc / 2, (x, y) => d0.depthAt(x, y) > 0.08);
        if (b) { b.vendor = true; this.boats.push(b); }
      }
      this.particles.spawnFloatingText('Cúng Cá Ông xong — đêm nay sóng yên biển lặng, Thuồng Luồng không trồi lên, ghe hàng rong ghé thêm 1 chuyến', this.player.x, this.player.y - 70, '#ffd27a', 12);
      return true;
    }
    // Vong 12 — nuoi ca chep trong ao sen: ca lon roi, dung o me nuoc gan ao ma tha phong sinh +2 cong duc
    const lp0 = this.lotusPond;
    if (lp0 && !this.dayCycle.isNight && this.carpCount > 0 && this.nightNumber > this.carpDay + 2 && this.terrain.delta && this.terrain.delta.depthAt(this.player.x, this.player.y) > 0.02 && Math.hypot(lp0.x - this.player.x, lp0.y - this.player.y) < 300) {
      this.carpCount = 0;
      this.carpDay = -1;
      this.deeds += 2;
      this.sound.playAchievement();
      this.particles.spawnFloatingText('Thả 2 cá chép về sông phóng sinh (+2 công đức) — cá quẫy đuôi lặn mất, lòng nhẹ hẳn', this.player.x, this.player.y - 70, '#ffd27a', 12);
      return true;
    }
    // Vong 11 — trong sen lay guong sen: gieo 1 rau, qua 2 dem hai 2 guong; guong ban $15, nau che sen o bep lua +30 mau
    const lp = this.lotusPond;
    if (lp && !this.dayCycle.isNight && Math.hypot(lp.x - this.player.x, lp.y - this.player.y) < 60) {
      // Vong 14 — tha ca chep tien Ong Tao: ngay cung Ong Tao, tha 1 ca chep phong sinh o ao sen
      if (this.taoDay() && this.taoDoneDay !== this.nightNumber && this.pantry.CA >= 1) {
        this.pantry.CA--;
        this.taoDoneDay = this.nightNumber;
        this.taoBlessNight = this.nightNumber;
        this.giveCharm('Ông Táo phù hộ');
        let taoMsg = 'Thả cá chép tiễn Ông Táo về trời — ông tâu việc tốt, được 1 bùa hộ mệnh, đêm nay bớt sợ';
        if (this.carpCount > 0) {
          this.carpCount = 0;
          this.carpDay = -1;
          this.deeds++;
          taoMsg += ' · 2 cá chép trong ao sen cũng theo về sông (+1 công đức)';
        }
        this.particles.spawnFloatingText(taoMsg, lp.x, lp.y - 50, '#ffd27a', 12);
        return true;
      }
      const ready = lp.plantedDay >= 0 && this.nightNumber > lp.plantedDay + 1;
      const carpGrown = this.carpCount > 0 && this.nightNumber > this.carpDay + 2;
      if (carpGrown) {
        this.carpCount = 0;
        this.carpDay = -1;
        this.player.cash += 60;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bán 2 cá chép lớn $60 (cá chép ao sen béo múp, người ta mua cúng ông Táo)', lp.x, lp.y - 50, '#e8d07a', 11);
      } else if (ready) {
        lp.plantedDay = -1;
        // Vong 12 — cai thien C: ca chep bon phan cho sen, hai guong luc ao co ca thi duoc 3 guong thay vi 2
        const pods = this.carpCount > 0 ? 3 : 2;
        this.lotusPods += pods;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Hái ' + pods + ' gương sen' + (pods > 2 ? ' (cá chép bón phân, sen tốt hơn)' : '') + ' (đang có ' + this.lotusPods + ' gương — bán $15/gương, nấu chè sen ở bếp lửa)', lp.x, lp.y - 50, '#e88aa8', 11);
      } else if (lp.plantedDay < 0 && this.lotusPods > 0) {
        this.lotusPods--;
        this.player.cash += 15;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bán 1 gương sen $15 (còn ' + this.lotusPods + ' gương)', lp.x, lp.y - 50, '#e8d07a', 11);
      } else if (lp.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng sen cần 1 bó rau làm hạt giống', lp.x, lp.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          lp.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt sen xuống ao · qua 2 đêm mới hái được gương', lp.x, lp.y - 50, '#e88aa8', 11);
        }
      } else if (lp.plantedDay >= 0 && this.carpCount === 0) {
        if (this.player.cash < 20) this.particles.spawnFloatingText('Thả cá chép cần $20', lp.x, lp.y - 50, '#f87171', 11);
        else {
          this.player.cash -= 20;
          this.carpCount = 2;
          this.carpDay = this.nightNumber;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Thả 2 cá chép xuống ao sen ($20) · 3 đêm nữa cá lớn — bán $60 hoặc thả phóng sinh lấy công đức', lp.x, lp.y - 50, '#f0a040', 11);
        }
      } else {
        this.particles.spawnFloatingText(this.carpCount > 0 ? 'Cá chép trong ao sen đang lớn (' + (this.carpDay + 3 - this.nightNumber) + ' đêm nữa — lớn rồi bán $60 hoặc thả phóng sinh)' : 'Sen mới gieo, 2 đêm nữa mới hái được gương', lp.x, lp.y - 50, '#c8b890', 11);
      }
      return true;
    }
    const hw = this.hatWeave;
    if (hw && !this.dayCycle.isNight && Math.hypot(hw.x - this.player.x, hw.y - this.player.y) < 60) {
      if (this.village.res.TRE < 1) this.particles.spawnFloatingText('Đan nón lá cần 1 tre', hw.x, hw.y - 60, '#f87171', 11);
      else if (!this.wearingHat) {
        this.village.res.TRE--;
        this.wearingHat = true;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Đan xong nón lá, đội lên mát rượi — nắng trưa đỡ hẳn', hw.x, hw.y - 60, '#e2cf96', 11);
      } else if (this.baskets < 3) {
        this.village.res.TRE--;
        this.baskets++;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Đan xong giỏ tre (đang có ' + this.baskets + '/3 giỏ — mang ra chợ nổi bán $12/giỏ, dỡ lờ thì đựng thêm 1 cá)', hw.x, hw.y - 60, '#c8a860', 11);
      } else {
        this.village.res.TRE--;
        this.player.cash += 8;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Đan xong nón lá, có người mua liền: +$8', hw.x, hw.y - 60, '#e8d07a', 11);
      }
      return true;
    }
    const kt = this.kiteSpot;
    if (kt && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.52 && Math.hypot(kt.x - this.player.x, kt.y - this.player.y) < 70) {
      if (this.kiteReadDay === this.nightNumber) {
        this.particles.spawnFloatingText('Diều chiều nay coi rồi — mai tính tiếp', kt.x, kt.y - 90, '#c8b890', 11);
      } else {
        this.kiteReadDay = this.nightNumber;
        const storm = this.weather.stormSoon || this.stormDay === this.nightNumber || this.stormActive;
        const windy = Math.abs(this.weather.wind) > 0.6 || this.weather.gust > 0.2;
        this.fear = Math.max(0, this.fear - 5);
        this.sound.playPickup();
        if (storm) this.ui.showEventBanner('🪁 Diều giấy chao đảo, dây căng như sắp đứt — trẻ con bảo bão sắp về! Lo chằng nhà cửa, gom đồ đạc đi.', 6000);
        else if (windy) this.ui.showEventBanner('🪁 Diều giấy bay cao, gió thổi đều từ sông vô — mai trời yên, cứ việc ra đồng.', 5000);
        else this.ui.showEventBanner('🪁 Diều giấy lơ lửng, gió nhẹ hiu hiu — mai trời yên, nắng đẹp.', 5000);
        this.particles.spawnFloatingText(storm ? 'Diều chao đảo — bão sắp về!' : 'Diều bay cao — mai trời yên', kt.x, kt.y - 90, storm ? '#ff9a7a' : '#9ae07a', 12);
        if (this.nightOmens.foreEvent) {
          const omenText: Record<string, string> = { SUONG: 'sương mù giăng trắng bờ sông', TRANG_MAU: 'trăng máu, chúng kéo lên đông gấp bội', TRIEU_CUONG: 'triều cường, nước tràn vô tới sân', GIONG: 'giông sét đầy trời', KHONG_TRANG: 'không trăng, tối đen như mực', TRANG_RAM: 'trăng rằm sáng vằng vặc' };
          this.particles.spawnFloatingText('Trẻ con thì thầm: đêm nay ' + (omenText[this.nightOmens.foreEvent] ?? 'trời yên'), kt.x, kt.y - 110, '#c8b890', 11);
        }
      }
      return true;
    }
    const gv = !this.dayCycle.isNight ? this.graves.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40) : null;
    if (gv) {
      if (this.graves.some((q) => q.day === this.nightNumber)) this.particles.spawnFloatingText('Nhang đã thắp rồi, khói còn bay', gv.x, gv.y - 50, '#c8b890', 11);
      else if (this.player.cash < 2) this.particles.spawnFloatingText('Bó nhang 2 đồng', gv.x, gv.y - 50, '#f87171', 11);
      else {
        this.player.cash -= 2;
        for (const q of this.graves) q.day = this.nightNumber;
        this.blessedNight = this.nightNumber + 1;
        this.sound.playBell();
        this.particles.spawnFloatingText('Thắp nén nhang cho người đã khuất: đêm nay lòng yên hơn', gv.x, gv.y - 50, '#e8dcc0', 11);
      }
      return true;
    }
    const st = this.sty;
    if (st && !this.dayCycle.isNight && Math.hypot(st.x - this.player.x, st.y - this.player.y) < 60) {
      const k = this.pantry;
      if (st.fed >= 3) {
        st.fed = 0;
        st.day = this.nightNumber;
        this.player.cash += 90;
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Heo mập ú, lái heo trả $90. Mua con heo con nuôi tiếp', st.x, st.y - 60, '#ffe0a0', 12);
      } else if (st.day === this.nightNumber) this.particles.spawnFloatingText('Heo ăn rồi, nằm ủn ỉn ngủ', st.x, st.y - 60, '#c8b890', 11);
      else if (k.GAO < 1 && k.CA < 1) this.particles.spawnFloatingText('Cần 1 gạo hay 1 cá làm cám cho heo', st.x, st.y - 60, '#f87171', 11);
      else {
        if (k.GAO >= 1) k.GAO--;
        else k.CA--;
        st.fed++;
        st.day = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText(st.fed >= 3 ? 'Heo ăn no nê, mập lắm rồi, mai bán được' : `Đổ cám cho heo (${st.fed}/3 bữa)`, st.x, st.y - 60, '#f0c8b0', 11);
      }
      return true;
    }
    // Vong 17 — chuong bo cau dua thu: gui thu $5 mot lan/ngay, sang sau bo cau ve mang qua
    const pc = this.pigeonCoop;
    if (pc && !this.dayCycle.isNight && Math.hypot(pc.x - this.player.x, pc.y - this.player.y) < 60) {
      if (pc.sentDay === this.nightNumber) {
        this.particles.spawnFloatingText('Thư đã gửi rồi, mai bồ câu mới về', pc.x, pc.y - 60, '#c8b890', 11);
      } else if (this.player.cash < 5) {
        this.particles.spawnFloatingText('Gửi thư qua xóm bên cần $5', pc.x, pc.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 5;
        pc.sentDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Gửi thư xong, bồ câu vỗ cánh bay qua xóm bên', pc.x, pc.y - 60, '#e8dcc0', 11);
      }
      return true;
    }
    // Vong 17 — bui duoc chat cui: chat 1 lan/ngay duoc 2 tre, 20% bi gai duoc cao -5 mau
    const mv = this.mangrove;
    if (mv && !this.dayCycle.isNight && Math.hypot(mv.x - this.player.x, mv.y - this.player.y) < 60) {
      if (mv.day === this.nightNumber) {
        this.particles.spawnFloatingText('Củi đước đã chặt hôm nay rồi, mai chặt tiếp', mv.x, mv.y - 60, '#c8b890', 11);
      } else {
        mv.day = this.nightNumber;
        this.village.res.TRE += 2;
        this.sound.playPickup();
        if (Math.random() < 0.2) {
          this.player.takeDamage(5);
          this.particles.spawnFloatingText('Chặt được 2 tre mà gai đước cào rách tay -5 máu', mv.x, mv.y - 60, '#f87171', 11);
        } else {
          this.particles.spawnFloatingText('Chặt được 2 tre đước mang về', mv.x, mv.y - 60, '#e8dcc0', 11);
        }
      }
      return true;
    }
    // Vong 17 — gian phoi ca kho: bo 2 ca vo phoi, sang sau thu ban $30; dem giong thi ca uon mat
    const frk = this.fishRack;
    if (frk && !this.dayCycle.isNight && Math.hypot(frk.x - this.player.x, frk.y - this.player.y) < 60) {
      if (frk.drying > 0 && this.nightNumber > frk.day) {
        frk.drying = 0;
        if (frk.spoiled) {
          frk.spoiled = false;
          this.particles.spawnFloatingText('Đêm giông, cá phơi ướt hết ươn mất rồi', frk.x, frk.y - 60, '#f87171', 11);
        } else {
          this.player.cash += 30;
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Thu cá khô phơi nắng: bán $30', frk.x, frk.y - 60, '#ffd27a', 12);
        }
      } else if (frk.drying > 0) {
        this.particles.spawnFloatingText('Cá đang phơi, mai nắng mới khô', frk.x, frk.y - 60, '#c8b890', 11);
      } else if (this.pantry.CA < 2) {
        this.particles.spawnFloatingText('Phơi cá khô cần 2 cá trong bếp', frk.x, frk.y - 60, '#f87171', 11);
      } else {
        this.pantry.CA -= 2;
        frk.drying = 2;
        frk.day = this.nightNumber;
        frk.spoiled = false;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bỏ 2 cá lên giàn phơi — mai nắng là thành cá khô', frk.x, frk.y - 60, '#e8dcc0', 11);
      }
      return true;
    }
    // Vong 18 — chuong ga de trung: cho an 1 rau ban ngay, thu trung vo bep
    const hc = this.henCoop;
    if (hc && !this.dayCycle.isNight && Math.hypot(hc.x - this.player.x, hc.y - this.player.y) < 60) {
      if (hc.eggs > 0) {
        this.pantry.TRUNG += hc.eggs;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Thu ${hc.eggs} trứng gà vô bếp (đang có ${this.pantry.TRUNG} trứng — nấu ăn được rồi)`, hc.x, hc.y - 60, '#f0ead8', 11);
        hc.eggs = 0;
      } else if (hc.fedDay === this.nightNumber) {
        this.particles.spawnFloatingText('Gà ăn rồi, mai gà đẻ trứng', hc.x, hc.y - 60, '#c8b890', 11);
      } else if (this.pantry.RAU < 1) {
        this.particles.spawnFloatingText('Cho gà ăn cần 1 rau trong bếp', hc.x, hc.y - 60, '#f87171', 11);
      } else {
        this.pantry.RAU--;
        hc.fedDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Cho gà ăn 1 rau — sáng mai gà đẻ trứng', hc.x, hc.y - 60, '#a8d8a0', 11);
      }
      return true;
    }
    // Vong 18 — treo dua xiem: 1 lan/ngay, hai 2 dua vo kho
    const cp = this.coconutPalm;
    if (cp && !this.dayCycle.isNight && Math.hypot(cp.x - this.player.x, cp.y - this.player.y) < 60) {
      if (cp.pickedDay === this.nightNumber) {
        this.particles.spawnFloatingText('Dừa hái rồi, mai trèo lại', cp.x, cp.y - 60, '#c8b890', 11);
      } else {
        cp.pickedDay = this.nightNumber;
        this.village.res.DUA += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Trèo dừa hái 2 trái dừa xiêm vô kho (đang có ${this.village.res.DUA} dừa — uống [X] giải khát, cúng mộ, nấu ăn)`, cp.x, cp.y - 60, '#a8d8a0', 12);
      }
      return true;
    }
    const ws = this.well ? { x: this.well.x - 84, y: this.well.y + 6 } : null;
    if (ws && !this.sharp && !this.dayCycle.isNight && Math.hypot(ws.x - this.player.x, ws.y - this.player.y) < 36) {
      this.sharp = true;
      this.sound.playReload();
      this.particles.spawnFloatingText('Mài dao xoèn xoẹt trên đá: bén ngót, chém mạnh hơn 30% tới sáng', ws.x, ws.y - 50, '#e0e8f0', 11);
      return true;
    }
    const cf = this.cafe;
    if (cf && Math.hypot(cf.x - this.player.x, cf.y - this.player.y) < 60) {
      const t = this.dayCycle.time01;
      if (t > 0.2 || this.dayCycle.isNight) this.particles.spawnFloatingText('Quán dọn rồi, sáng mai ghé sớm', cf.x, cf.y - 60, '#c8b890', 11);
      else if (cf.day === this.nightNumber) this.particles.spawnFloatingText('Uống một ly thôi, hai ly run tay bắn trật', cf.x, cf.y - 60, '#c8b890', 11);
      else if (this.player.cash < 5) this.particles.spawnFloatingText('Ly cà phê 5 đồng', cf.x, cf.y - 60, '#f87171', 11);
      else {
        cf.day = this.nightNumber;
        this.player.cash -= 5;
        this.coffeeT = 150;
        this.fear = Math.max(0, this.fear - 15);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Ly cà phê sữa đá đậm đà: đi đứng lẹ làng tới trưa', cf.x, cf.y - 60, '#e8c090', 11);
      }
      return true;
    }
    const sv = this.salvage.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (sv && this.terrain.delta && !this.terrain.delta.isWet(sv.x, sv.y)) {
      this.salvage.splice(this.salvage.indexOf(sv), 1);
      const res = this.village.res;
      res.TRE += 2;
      const r = Math.random();
      if (r < 0.4) res.DAU++;
      else if (r < 0.8) res.SAT++;
      const cash = 10 + Math.floor(Math.random() * 20);
      this.player.cash += cash;
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Dọn đồ trong căn nhà ngập: 2 tre, ${r < 0.4 ? '1 dầu, ' : r < 0.8 ? '1 sắt, ' : ''}+$${cash}`, sv.x, sv.y - 50, '#e8d0a0', 11);
      return true;
    }
    const dw = this.driftwood.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (dw && this.terrain.delta && !this.terrain.delta.isWet(dw.x, dw.y)) {
      this.driftwood.splice(this.driftwood.indexOf(dw), 1);
      this.village.res.TRE += 1;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Lượm khúc củi trôi về làm tre (+1 tre)', dw.x, dw.y - 40, '#c8b890', 11);
      return true;
    }
    const sunk = this.sunkSpots.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (sunk && this.terrain.delta && !this.terrain.delta.isWet(sunk.x, sunk.y) && this.sunkFound < this.sunkCap) {
      this.sunkSpots.splice(this.sunkSpots.indexOf(sunk), 1);
      this.sunkFound++;
      const r = Math.random();
      this.sound.playPickup();
      if (sunk.gold) {
        if (r < 0.5) {
          this.player.cash += 80;
          this.particles.spawnFloatingText(`Đào được vàng vụn dưới bùn bãi vàng: +$80 (${this.sunkFound}/${this.sunkCap} hôm nay)`, sunk.x, sunk.y - 50, '#ffd27a', 12);
        } else {
          if (this.pearlFed < 3 && this.ducks.some((d) => Math.hypot(d.x - sunk.x, d.y - sunk.y) < 400)) {
            this.pearlFed++;
            this.particles.spawnFloatingText(`Vịt chạy tới mổ viên ngọc trai! Mai nó đẻ trứng vàng (${this.pearlFed} vịt đã ăn ngọc trai)`, sunk.x, sunk.y - 50, '#ffd24a', 12);
          } else {
            this.player.cash += 120;
            this.particles.spawnFloatingText(`Đào được viên ngọc trai dưới bùn bãi vàng: +$120 (${this.sunkFound}/${this.sunkCap} hôm nay)`, sunk.x, sunk.y - 50, '#f0e8ff', 12);
          }
        }
      } else if (r < 0.5) {
        this.village.res.SAT += 2;
        this.particles.spawnFloatingText(`Mực đào được đống sắt chìm dưới bùn: +2 sắt (${this.sunkFound}/${this.sunkCap} hôm nay)`, sunk.x, sunk.y - 50, '#c8b890', 12);
      } else if (r < 0.8) {
        this.village.res.DAU += 2;
        this.particles.spawnFloatingText(`Mực đào được can dầu chìm dưới bùn: +2 dầu (${this.sunkFound}/${this.sunkCap} hôm nay)`, sunk.x, sunk.y - 50, '#c8b890', 12);
      } else {
        this.giveCharm('Mực đào được dưới bùn');
        this.particles.spawnFloatingText(`Mực đào được một lá bùa chìm dưới bùn! (${this.sunkFound}/${this.sunkCap} hôm nay)`, sunk.x, sunk.y - 50, '#ffd27a', 12);
      }
      return true;
    }
    // Vong 22 — con cat giua song: luom do quy tren con cat luc nuoc rong
    const sand = this.sandbarSpots.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (sand) {
      this.sandbarSpots.splice(this.sandbarSpots.indexOf(sand), 1);
      this.sound.playPickup();
      if (sand.kind === 'PEARL') {
        this.player.cash += 80;
        this.particles.spawnFloatingText('Lượm được ngọc trai trên cồn cát: +$80', sand.x, sand.y - 50, '#f0e8ff', 12);
      } else if (sand.kind === 'EGG') {
        this.player.cash += 30;
        this.particles.spawnFloatingText('Lượm được trứng rùa trên cồn cát: +$30', sand.x, sand.y - 50, '#f0ead8', 12);
      } else if (sand.kind === 'CHARM') {
        this.giveCharm('Lượm được trên cồn cát');
        this.particles.spawnFloatingText('Lượm được một lá bùa trên cồn cát!', sand.x, sand.y - 50, '#ffd27a', 12);
      } else {
        this.player.cash += 40;
        this.particles.spawnFloatingText('Lượm được bọc tiền ai đánh rơi trên cồn cát: +$40', sand.x, sand.y - 50, '#ffe8a0', 12);
      }
      return true;
    }
    const shard = this.starShards.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50);
    if (shard) {
      this.starShards.splice(this.starShards.indexOf(shard), 1);
      this.starHeld++;
      this.fear = Math.max(0, this.fear - 10);
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Nhặt được mảnh sao băng, ước một điều, lòng nhẹ hẳn: bớt 10 sợ. Đem về lò rèn đổi đạn hoặc bùa (đang có ${this.starHeld})`, shard.x, shard.y - 50, '#ffe8a0', 12);
      return true;
    }
    const ln = this.liftNets.find((n) => Math.hypot(n.x - this.player.x, n.y - this.player.y) < 60);
    if (ln) {
      if (!ln.down) {
        ln.down = true;
        ln.t = 0;
        this.sound.playSplashBig();
        this.particles.spawnFloatingText('Hạ vó xuống nước. Đợi chút rồi kéo lên', ln.x, ln.y - 60, '#c8e0f0', 11);
      } else {
        ln.down = false;
        const fish = Math.min(4, Math.floor(ln.t / 6));
        if (fish) {
          this.pantry.CA += fish;
          this.sound.playPickup();
          this.particles.spawnFloatingText(`Kéo vó lên: ${fish} con cá nhảy lách tách`, ln.x, ln.y - 60, '#c8e0a0', 12);
        } else this.particles.spawnFloatingText('Kéo vó lên trống trơn, hạ lâu chút nữa', ln.x, ln.y - 60, '#c8b890', 11);
      }
      return true;
    }
    // Vong 25 — cay vu sua co san canh lang: moi sang ra 1 qua (toi da 2 qua), hai an +25 bung hoac ban $10
    const sa = this.starApple;
    if (sa && !this.dayCycle.isNight && Math.hypot(sa.x - this.player.x, sa.y - this.player.y) < 60) {
      if (sa.fruits > 0) {
        sa.fruits--;
        if (this.hunger < 60) {
          this.eat(25);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái vú sữa chín cây ăn liền: +25 bụng, ngọt mát', sa.x, sa.y - 50, '#c8a8e8', 11);
        } else {
          this.player.cash += 10;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái vú sữa chín bán $10 (còn ' + sa.fruits + ' quả trên cây)', sa.x, sa.y - 50, '#c8a8e8', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây vú sữa hết quả rồi, mai lại ra quả mới', sa.x, sa.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 27 — cay nhan co san canh lang: moi sang ra 1 chum (toi da 2 chum), hai an +20 bung hoac ban $12
    const lgn = this.longan;
    if (lgn && !this.dayCycle.isNight && Math.hypot(lgn.x - this.player.x, lgn.y - this.player.y) < 60) {
      if (lgn.fruits > 0) {
        lgn.fruits--;
        if (this.hunger < 60) {
          this.eat(20);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái chùm nhãn chín cây ăn liền: +20 bụng, ngọt thanh', lgn.x, lgn.y - 50, '#f0d060', 11);
        } else {
          this.player.cash += 12;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái chùm nhãn chín bán $12 (còn ' + lgn.fruits + ' chùm trên cây)', lgn.x, lgn.y - 50, '#f0d060', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây nhãn hết chùm rồi, mai lại ra chùm mới', lgn.x, lgn.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 28 — trong day bau: gieo 1 rau, 2 dem sau hai 2 qua (mang toi da 6); 1 ca + 1 bau nau canh bau nau ca o bep
    const bdv = this.gourd;
    if (bdv && !this.dayCycle.isNight && Math.hypot(bdv.x - this.player.x, bdv.y - this.player.y) < 60) {
      const bdReady = bdv.plantedDay >= 0 && this.nightNumber > bdv.plantedDay + 1;
      if (bdReady) {
        if (this.bauPods >= 6) {
          this.particles.spawnFloatingText('Bầu đầy giỏ (6) — đem nấu canh ở bếp đi', bdv.x, bdv.y - 50, '#c8b890', 11);
        } else {
          bdv.plantedDay = -1;
          this.bauPods = Math.min(6, this.bauPods + 2);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 2 quả bầu non xanh mướt (đang có ' + this.bauPods + '/6 quả — 1 cá + 1 bầu nấu canh bầu)', bdv.x, bdv.y - 50, '#a8d878', 11);
        }
      } else if (bdv.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng bầu cần 1 rau làm giống', bdv.x, bdv.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          bdv.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt bầu xuống đất · 2 đêm nữa hái được 2 quả non', bdv.x, bdv.y - 50, '#a8d878', 11);
        }
      } else {
        this.particles.spawnFloatingText('Dây bầu mới trồng, 2 đêm nữa mới hái được', bdv.x, bdv.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 28 — trong cay gac: gieo 1 rau, 2 dem sau hai 2 qua (mang toi da 4); 1 gac + 1 gao nau xoi gac o bep
    const gcv = this.gac;
    if (gcv && !this.dayCycle.isNight && Math.hypot(gcv.x - this.player.x, gcv.y - this.player.y) < 60) {
      const gcReady = gcv.plantedDay >= 0 && this.nightNumber > gcv.plantedDay + 1;
      if (gcReady) {
        if (this.gacPods >= 4) {
          this.particles.spawnFloatingText('Gấc đầy giỏ (4) — đem nấu xôi gấc ở bếp đi', gcv.x, gcv.y - 50, '#c8b890', 11);
        } else {
          gcv.plantedDay = -1;
          this.gacPods = Math.min(4, this.gacPods + 2);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 2 quả gấc đỏ cam (đang có ' + this.gacPods + '/4 quả — 1 gấc + 1 gạo nấu xôi gấc)', gcv.x, gcv.y - 50, '#f07030', 11);
        }
      } else if (gcv.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng gấc cần 1 rau làm giống', gcv.x, gcv.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          gcv.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt gấc xuống đất · 2 đêm nữa hái được 2 quả đỏ cam', gcv.x, gcv.y - 50, '#f07030', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây gấc mới trồng, 2 đêm nữa mới hái được', gcv.x, gcv.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 26 — trong cay khe chua: gieo 1 rau, 1 dem sau hai 3 trai (mang toi da 6); 1 ca + 2 khe kho khe o bep
    const sfr = this.starfruit;
    if (sfr && !this.dayCycle.isNight && Math.hypot(sfr.x - this.player.x, sfr.y - this.player.y) < 60) {
      const sfReady = sfr.plantedDay >= 0 && this.nightNumber > sfr.plantedDay;
      if (sfReady) {
        if (this.starfruitPods >= 6) {
          this.particles.spawnFloatingText('Khế chua đầy giỏ (6) — đem kho cá ở bếp đi', sfr.x, sfr.y - 50, '#c8b890', 11);
        } else {
          sfr.plantedDay = -1;
          this.starfruitPods = Math.min(6, this.starfruitPods + 3);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 3 trái khế chua xanh giòn (đang có ' + this.starfruitPods + '/6 trái — 1 cá + 2 khế kho khế)', sfr.x, sfr.y - 50, '#c8e85a', 11);
        }
      } else if (sfr.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng khế chua cần 1 rau làm giống', sfr.x, sfr.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          sfr.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt khế chua xuống đất · mai hái được 3 trái', sfr.x, sfr.y - 50, '#c8e85a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây khế chua mới trồng, mai mới hái được', sfr.x, sfr.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 27 — trong cay coc: gieo 1 rau, 1 dem sau hai 3 trai (mang toi da 6); 1 ca + 1 coc nau canh chua ca coc o bep
    const hpl = this.hogPlum;
    if (hpl && !this.dayCycle.isNight && Math.hypot(hpl.x - this.player.x, hpl.y - this.player.y) < 60) {
      const hpReady = hpl.plantedDay >= 0 && this.nightNumber > hpl.plantedDay;
      if (hpReady) {
        if (this.hogPlumPods >= 6) {
          this.particles.spawnFloatingText('Cóc đầy giỏ (6) — đem nấu canh chua ở bếp đi', hpl.x, hpl.y - 50, '#c8b890', 11);
        } else {
          hpl.plantedDay = -1;
          this.hogPlumPods = Math.min(6, this.hogPlumPods + 3);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 3 trái cóc chua giòn (đang có ' + this.hogPlumPods + '/6 trái — 1 cá + 1 cóc nấu canh chua)', hpl.x, hpl.y - 50, '#b8c85a', 11);
        }
      } else if (hpl.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng cóc cần 1 rau làm giống', hpl.x, hpl.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          hpl.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt cóc xuống đất · mai hái được 3 trái', hpl.x, hpl.y - 50, '#b8c85a', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây cóc mới trồng, mai mới hái được', hpl.x, hpl.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 29 — trong cay me: gieo 1 rau, 1 dem sau hai 3 trai (mang toi da 6); 1 ca + 1 me nau canh chua ca nau me o bep
    const tmr = this.tamarind;
    if (tmr && !this.dayCycle.isNight && Math.hypot(tmr.x - this.player.x, tmr.y - this.player.y) < 60) {
      const tmReady = tmr.plantedDay >= 0 && this.nightNumber > tmr.plantedDay;
      if (tmReady) {
        if (this.tamarindPods >= 6) {
          this.particles.spawnFloatingText('Me đầy giỏ (6) — đem nấu canh chua ở bếp đi', tmr.x, tmr.y - 50, '#c8b890', 11);
        } else {
          tmr.plantedDay = -1;
          this.tamarindPods = Math.min(6, this.tamarindPods + 3);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 3 trái me chua dốt (đang có ' + this.tamarindPods + '/6 trái — 1 cá + 1 me nấu canh chua)', tmr.x, tmr.y - 50, '#c8a060', 11);
        }
      } else if (tmr.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng me cần 1 rau làm giống', tmr.x, tmr.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          tmr.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt me xuống đất · mai hái được 3 trái', tmr.x, tmr.y - 50, '#c8a060', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây me mới trồng, mai mới hái được', tmr.x, tmr.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 25 — trong cay ot hiem: gieo 1 rau, 1 dem sau hai 3 trai (mang toi da 6); 1 ca + 1 ot kho ot hiem o bep
    const ch = this.chili;
    if (ch && !this.dayCycle.isNight && Math.hypot(ch.x - this.player.x, ch.y - this.player.y) < 60) {
      const chReady = ch.plantedDay >= 0 && this.nightNumber > ch.plantedDay;
      if (chReady) {
        if (this.chiliPods >= 6) {
          this.particles.spawnFloatingText('Ớt hiểm đầy giỏ (6) — đem kho cá ở bếp đi', ch.x, ch.y - 50, '#c8b890', 11);
        } else {
          ch.plantedDay = -1;
          this.chiliPods = Math.min(6, this.chiliPods + 3);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hái 3 trái ớt hiểm đỏ au (đang có ' + this.chiliPods + '/6 trái — 1 cá + 1 ớt kho ớt hiểm)', ch.x, ch.y - 50, '#e83828', 11);
        }
      } else if (ch.plantedDay < 0) {
        if (this.pantry.RAU < 1) this.particles.spawnFloatingText('Trồng ớt hiểm cần 1 rau làm giống', ch.x, ch.y - 50, '#f87171', 11);
        else {
          this.pantry.RAU--;
          ch.plantedDay = this.nightNumber;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('Gieo hạt ớt hiểm xuống đất · mai hái được 3 trái', ch.x, ch.y - 50, '#e83828', 11);
        }
      } else {
        this.particles.spawnFloatingText('Cây ớt hiểm mới trồng, mai mới hái được', ch.x, ch.y - 50, '#c8b890', 11);
      }
      return true;
    }
    // Vong 26 — da ga o san lang: ban ngay da 1 tran/ngay, cuoc $5, thang +$15 bot 10 so, thua mat $5 bot 5 so
    const ck = this.cockRing;
    if (ck && !this.dayCycle.isNight && Math.hypot(ck.x - this.player.x, ck.y - this.player.y) < 50) {
      if (ck.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay đá rồi, mai đá tiếp', ck.x, ck.y - 50, '#c8b890', 11);
      else if (this.player.cash < 5) this.particles.spawnFloatingText('Đá gà cần cược $5 — trong túi không đủ tiền', ck.x, ck.y - 50, '#f87171', 11);
      else {
        ck.day = this.nightNumber;
        if (Math.random() < 0.5) {
          this.player.cash += 15;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Gà chọi đá trúng cựa, thắng oanh liệt! +$15, bớt 10 sợ', ck.x, ck.y - 50, '#ffd27a', 12);
        } else {
          this.player.cash -= 5;
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Gà chọi thua chạy mất dép, mất $5 cược — bớt 5 sợ', ck.x, ck.y - 50, '#c8b890', 11);
        }
      }
      return true;
    }
    // Vong 26 — danh bai tu sac o san lang: chieu toi (0.45-0.6) danh 1 van/ngay, cuoc $5, thang +$12 bot 10 so, thua mat $5 bot 5 so
    const ts = this.tuSac;
    if (ts && !this.dayCycle.isNight && Math.hypot(ts.x - this.player.x, ts.y - this.player.y) < 50) {
      const t = this.dayCycle.time01;
      if (ts.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay đánh rồi, mai đánh tiếp', ts.x, ts.y - 50, '#c8b890', 11);
      else if (t < 0.45 || t >= 0.6) this.particles.spawnFloatingText('Tứ sắc chỉ đánh chiều tối thôi, giờ dân còn đi làm', ts.x, ts.y - 50, '#c8b890', 11);
      else if (this.player.cash < 5) this.particles.spawnFloatingText('Đánh tứ sắc cần cược $5 — trong túi không đủ tiền', ts.x, ts.y - 50, '#f87171', 11);
      else {
        ts.day = this.nightNumber;
        if (Math.random() < 0.45) {
          this.player.cash += 12;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Ù! Thắng ván tứ sắc, cả chiếu vỗ tay — +$12, bớt 10 sợ', ts.x, ts.y - 50, '#ffd27a', 12);
        } else {
          this.player.cash -= 5;
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Thua ván tứ sắc, mất $5 cược — bớt 5 sợ', ts.x, ts.y - 50, '#c8b890', 11);
        }
      }
      return true;
    }
    // Vong 27 — choi o an quan buoi sang voi tre con o san lang: sang (0.05-0.3) choi 1 van/ngay, cuoc $3, thang +$10 bot 10 so, thua mat $3 bot 5 so
    const oq = this.oAnQuan;
    if (oq && !this.dayCycle.isNight && Math.hypot(oq.x - this.player.x, oq.y - this.player.y) < 50) {
      const t = this.dayCycle.time01;
      if (oq.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay chơi rồi, mai chơi tiếp', oq.x, oq.y - 50, '#c8b890', 11);
      else if (t < 0.05 || t >= 0.3) this.particles.spawnFloatingText('Ô ăn quan chỉ chơi buổi sáng thôi, giờ trẻ con đi học rồi', oq.x, oq.y - 50, '#c8b890', 11);
      else if (this.player.cash < 3) this.particles.spawnFloatingText('Chơi ô ăn quan cần cược $3 — trong túi không đủ tiền', oq.x, oq.y - 50, '#f87171', 11);
      else {
        oq.day = this.nightNumber;
        if (Math.random() < 0.5) {
          this.player.cash += 10;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Ăn hết quan, thắng ván ô ăn quan! Trẻ con vỗ tay rần rần — +$10, bớt 10 sợ', oq.x, oq.y - 50, '#ffd27a', 12);
        } else {
          this.player.cash -= 3;
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Thua ván ô ăn quan, mất $3 cược — bớt 5 sợ', oq.x, oq.y - 50, '#c8b890', 11);
        }
      }
      return true;
    }
    // Vong 28 — choi co ca ngua buoi chap toi o san lang: chap toi (0.6-0.75) choi 1 van/ngay, cuoc $4, thang +$12 bot 10 so, thua mat $4 bot 5 so
    const hch = this.horseChess;
    if (hch && !this.dayCycle.isNight && Math.hypot(hch.x - this.player.x, hch.y - this.player.y) < 50) {
      const t = this.dayCycle.time01;
      if (hch.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay chơi rồi, mai chơi tiếp', hch.x, hch.y - 50, '#c8b890', 11);
      else if (t < 0.6 || t >= 0.75) this.particles.spawnFloatingText('Cờ cá ngựa chỉ chơi buổi chập tối thôi, giờ dân làng đang ăn cơm rồi', hch.x, hch.y - 50, '#c8b890', 11);
      else if (this.player.cash < 4) this.particles.spawnFloatingText('Chơi cờ cá ngựa cần cược $4 — trong túi không đủ tiền', hch.x, hch.y - 50, '#f87171', 11);
      else {
        hch.day = this.nightNumber;
        if (Math.random() < 0.5) {
          this.player.cash += 12;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Ngựa về chuồng trước, thắng ván cờ cá ngựa! +$12, bớt 10 sợ', hch.x, hch.y - 50, '#ffd27a', 12);
        } else {
          this.player.cash -= 4;
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Thua ván cờ cá ngựa, mất $4 cược — bớt 5 sợ', hch.x, hch.y - 50, '#c8b890', 11);
        }
      }
      return true;
    }
    // Vong 25 — keo co o san lang: chieu (0.3-0.45) choi 1 van/ngay voi dan lang, thang +$10 bot 10 so, thua bot 5 so
    const tg = this.tugRope;
    if (tg && !this.dayCycle.isNight && Math.hypot(tg.x - this.player.x, tg.y - this.player.y) < 50) {
      const t = this.dayCycle.time01;
      if (tg.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay kéo rồi, mai kéo tiếp', tg.x, tg.y - 50, '#c8b890', 11);
      else if (t < 0.3 || t >= 0.45) this.particles.spawnFloatingText('Kéo co chỉ chơi buổi chiều thôi, giờ dân còn đi làm', tg.x, tg.y - 50, '#c8b890', 11);
      else {
        tg.day = this.nightNumber;
        if (Math.random() < 0.5) {
          this.player.cash += 10;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Kéo co thắng vang trời! Cả đội hò reo — +$10, bớt 10 sợ', tg.x, tg.y - 50, '#ffd27a', 12);
        } else {
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Kéo co thua sấp mặt, cả làng cười ồ — bớt 5 sợ', tg.x, tg.y - 50, '#c8b890', 11);
        }
      }
      return true;
    }
    // Vòng 23 — đánh đu ở sân làng: ban ngày chơi 1 lần/ngày, bớt 20 sợ, +5 máu
    const swg = this.swing;
    if (swg && !this.dayCycle.isNight && Math.hypot(swg.x - this.player.x, swg.y - this.player.y) < 50) {
      if (swg.day === this.nightNumber) this.particles.spawnFloatingText('Hôm nay đu rồi, đi làm đi', swg.x, swg.y - 50, '#c8b890', 11);
      else {
        swg.day = this.nightNumber;
        this.fear = Math.max(0, this.fear - 20);
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 5);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Đánh đu vù vù trên sân làng: sợ bay hết, nhẹ cả người (-20 sợ, +5 máu)', swg.x, swg.y - 50, '#f0e0b0', 12);
      }
      return true;
    }
    const hm = this.hammock;
    if (hm && Math.hypot(hm.x - this.player.x, hm.y - this.player.y) < 50) {
      const t = this.dayCycle.time01;
      if (hm.day === this.nightNumber) this.particles.spawnFloatingText('Trưa nay ngủ rồi, đi làm đi', hm.x, hm.y - 50, '#c8b890', 11);
      else if (t < 0.18 || t > 0.36) this.particles.spawnFloatingText('Võng chỉ nằm được lúc trưa', hm.x, hm.y - 50, '#c8b890', 11);
      else if (this.zombies.some((z) => !z.isDead && Math.hypot(z.x - hm.x, z.y - hm.y) < 600)) this.particles.spawnFloatingText('Người Chìm lảng vảng gần đây, ngủ sao được', hm.x, hm.y - 50, '#f87171', 11);
      else {
        hm.day = this.nightNumber;
        this.dayCycle.time01 = t + 0.07;
        this.heat = 0;
        this.fear = 0;
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
        this.hunger = Math.max(0, this.hunger - 10);
        this.particles.spawnFloatingText('Đong đưa võng ngủ một giấc trưa: khỏe re, +25 máu', hm.x, hm.y - 50, '#f0e0b0', 12);
      }
      return true;
    }
    // Vong 13 — trau keo xe cho lua: ban ngay o xe, ngay da gat thi trau keo mot chuyen cho 4 lon gao ve kho; 2 chuyen/ngay, met thi cho an 1 rau
    const rc = this.riceCart;
    if (rc && !this.dayCycle.isNight && Math.hypot(rc.x - this.player.x, rc.y - this.player.y) < 60) {
      if (this.cartTripDay !== this.nightNumber) {
        this.cartTripDay = this.nightNumber;
        this.cartTripCount = 0;
      }
      if (!this.paddies.some((pd) => pd.harvested)) {
        this.particles.spawnFloatingText('Chưa gặt ô lúa nào hôm nay — ra ruộng gặt lúa trước đã, rồi trâu mới có lúa mà chở', this.player.x, this.player.y - 60, '#c8b890', 11);
        return true;
      }
      if (this.cartTripCount >= 2) {
        if (this.pantry.RAU < 1) {
          this.particles.spawnFloatingText('Trâu kéo xe mệt rồi, cho ăn 1 rau muống mới chở tiếp được', this.player.x, this.player.y - 60, '#c8b890', 11);
        } else {
          this.pantry.RAU--;
          this.cartTripCount = 0;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Cho trâu ăn rau muống, trâu khỏe lại, kéo xe chở lúa tiếp được', this.player.x, this.player.y - 60, '#9fe8a8', 12);
        }
        return true;
      }
      this.cartTripCount++;
      this.pantry.GAO += 4;
      // Vong 13 — cai thien C: cho du 2 chuyen trong ngay thi +1 cong duc
      const fullDay = this.cartTripCount >= 2;
      if (fullDay) this.deeds++;
      this.sound.playMoo();
      this.particles.spawnFloatingText('Trâu kéo xe chở lúa về kho: +4 lon gạo (chuyến ' + this.cartTripCount + '/2 hôm nay)' + (fullDay ? ' — chở đủ lúa cho làng, +1 công đức' : ''), rc.x, rc.y - 60, '#e8d07a', 12);
      return true;
    }
    // Vong 13 — nuoi ca ro trong lu: E bat ca ro nhay ra ngoai, tha lai vo lu
    for (let i = this.roLoose.length - 1; i >= 0; i--) {
      const rf = this.roLoose[i];
      if (Math.hypot(rf.x - this.player.x, rf.y - this.player.y) < 40) {
        this.roLoose.splice(i, 1);
        if (this.roInJar < 3) {
          this.roInJar++;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bắt được cá rô nhảy ra ngoài, thả lại vô lu nuôi (đang nuôi ' + this.roInJar + '/3)', rf.x, rf.y - 30, '#a0d8ff', 11);
        } else {
          this.player.cash += 25;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Lu đã đủ 3 cá rô rồi, con này bán luôn $25', rf.x, rf.y - 30, '#e8d07a', 11);
        }
        return true;
      }
    }
    const rj = this.rainJar;
    if (rj && Math.hypot(rj.x - this.player.x, rj.y - this.player.y) < 40) {
      if (this.locInJar > 0 && this.nightNumber - this.locJarDay < 3 && this.locFedDay !== this.nightNumber && this.pantry.RAU >= 1) {
        this.pantry.RAU--;
        this.locJarDay--;
        this.locFedDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Cho cá lóc trong lu ăn rau muống — lớn nhanh hơn 1 ngày', rj.x, rj.y - 50, '#9ae07a', 11);
        return true;
      }
      if (this.locInJar > 0 && this.nightNumber - this.locJarDay >= 3) {
        const n = this.locInJar;
        this.locInJar = 0;
        this.player.cash += 25 * n;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Cá lóc trong lu lớn rồi, bán được $' + 25 * n + ' (' + n + ' con)', rj.x, rj.y - 50, '#e8d07a', 12);
        return true;
      }
      // Vong 13 — cai thien E: cho ca ro trong lu an 1 rau thi lon nhanh hon 1 ngay, 1 lan/ngay
      if (this.roInJar > 0 && this.nightNumber - this.roJarDay < 2 && this.roFedDay !== this.nightNumber && this.pantry.RAU >= 1) {
        this.pantry.RAU--;
        this.roJarDay--;
        this.roFedDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Cho cá rô trong lu ăn rau muống — lớn nhanh hơn 1 ngày', rj.x, rj.y - 50, '#9ae07a', 11);
        return true;
      }
      // Vong 13 — nuoi ca ro trong lu: ca lon sau 2 dem thi bat len — doi thi nuong an +25 bung, khong thi ban $25
      if (this.roInJar > 0 && this.nightNumber - this.roJarDay >= 2) {
        this.roInJar--;
        if (this.roInJar === 0) this.roJarDay = -1;
        this.sound.playPickup();
        if (this.hunger < 50) {
          this.eat(25);
          this.particles.spawnFloatingText('Cá rô trong lu lớn rồi, nướng ăn tại chỗ: +25 bụng', rj.x, rj.y - 50, '#ffb04a', 12);
        } else {
          this.player.cash += 25;
          this.particles.spawnFloatingText('Cá rô trong lu lớn rồi, bán được $25', rj.x, rj.y - 50, '#e8d07a', 12);
        }
        return true;
      }
      // Vong 13 — nuoi ca ro trong lu: lu day nuoc ma khong can muc nuoc thi E tha 3 ca ro $10 vo lu nuoi
      if (this.roInJar === 0 && rj.fill >= 0.25 && this.heat <= 0 && this.player.health >= this.player.maxHealth && this.player.cash >= 10) {
        this.player.cash -= 10;
        this.roInJar = 3;
        this.roJarDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Thả 3 cá rô vô lu nước mưa nuôi — 2 đêm sau lớn, nướng ăn +25 bụng hoặc bán $25/con', rj.x, rj.y - 50, '#a0d8ff', 12);
        return true;
      }
      if (rj.fill < 0.25) this.particles.spawnFloatingText('Lu cạn, đợi trời mưa xuống', rj.x, rj.y - 50, '#c8d8e8', 11);
      else {
        rj.fill -= 0.25;
        this.heat = 0;
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Múc gáo nước mưa mát rượi: hết nóng, +10 máu', rj.x, rj.y - 50, '#a0d8ff', 11);
        if (this.locInJar > 0) this.particles.spawnFloatingText('Cá lóc trong lu đang lớn (' + this.locInJar + ' con, còn ' + (3 - (this.nightNumber - this.locJarDay)) + ' ngày)', rj.x, rj.y - 70, '#a0d8ff', 11);
      }
      return true;
    }
    const tn = this.turtleNest;
    if (tn && Math.hypot(tn.x - this.player.x, tn.y - this.player.y) < 50) {
      this.turtleNest = null;
      const n = 3 + Math.floor(Math.random() * 3);
      this.pantry.TRUNG += n;
      this.player.grime.mud = Math.min(1, this.player.grime.mud + 0.2);
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Bới được ${n} trứng rùa dưới bùn, đem về bếp`, tn.x, tn.y - 40, '#f0e0b0', 11);
      return true;
    }
    const lo = this.lotus.find((l) => Math.hypot(l.x - this.player.x, l.y - this.player.y) < 70);
    if (lo && !this.dayCycle.isNight) {
      const bared = !!this.terrain.delta && this.terrain.delta.depthAt(lo.x, lo.y) === 0;
      if (lo.day === this.nightNumber && bared && lo.rootDay !== this.nightNumber) {
        // nước ròng bared the mud: wade in and pull up a lotus root
        lo.rootDay = this.nightNumber;
        this.pantry.RAU += 1;
        this.player.cash += 10;
        this.player.grime.mud = Math.min(1, this.player.grime.mud + 0.3);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Nước ròng, lội bùn nhổ được khúc củ sen: +1 rau, bán bớt +$10', lo.x, lo.y - 40, '#f0d8c0', 11);
      } else if (lo.day === this.nightNumber) this.particles.spawnFloatingText(bared ? 'Gương sen với củ sen lấy hết rồi' : 'Gương sen hái hết rồi. Đợi nước ròng nhổ củ', lo.x, lo.y - 40, '#c8b890', 11);
      else {
        lo.day = this.nightNumber;
        this.eat(15);
        this.fear = Math.max(0, this.fear - 20);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bẻ mấy gương sen, bóc hạt ăn: +15 bụng, nhẹ lòng', lo.x, lo.y - 40, '#f0b0c8', 11);
      }
      return true;
    }
    // Vong 15 — soi ech dem mua: dem mua bat ech, doi thi nuong an +15 bung, khong thi ban $6
    // Vong 18 — bat cua dong dem: cua bo len bo ruong, bat ban $5, 20% bi kep cang -3 mau
    const cb = this.dayCycle.isNight ? this.crabs.find((c) => Math.hypot(c.x - this.player.x, c.y - this.player.y) < 40) : null;
    if (cb) {
      cb.t = 0;
      this.sound.playPickup();
      if (Math.random() < 0.2) {
        this.player.health = Math.max(1, this.player.health - 3);
        this.particles.spawnFloatingText('Cua kẹp càng một cái đau điếng (-3 máu), tuột mất!', cb.x, cb.y - 30, '#ff9a7a', 11);
      } else {
        this.player.cash += 5;
        this.particles.spawnFloatingText('Bắt được cua đồng, bán $5', cb.x, cb.y - 30, '#e8a040', 11);
      }
      return true;
    }
    // Vong 21 — tom cang xanh dem: ban dem tom cang len bo song gan lang, E bat — doi thi nuong an +20 bung, khong thi de danh nuong muoi ot
    const pr = this.dayCycle.isNight ? this.prawns.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40) : null;
    if (pr) {
      this.prawns.splice(this.prawns.indexOf(pr), 1);
      this.sound.playPickup();
      if (this.hunger < 60) {
        this.eat(20);
        this.particles.spawnFloatingText('Bắt được tôm càng xanh, nướng vội ăn tại chỗ: +20 bụng', pr.x, pr.y - 30, '#e8a040', 11);
      } else if (this.tomCang >= 4) {
        this.player.cash += 12;
        this.particles.spawnFloatingText('Giỏ tôm càng đầy rồi (4 con), con này bán luôn $12', pr.x, pr.y - 30, '#e8a040', 11);
      } else {
        this.tomCang++;
        this.particles.spawnFloatingText('Bắt được tôm càng xanh (đang có ' + this.tomCang + ' con — đủ 2 con thì nướng muối ớt ở bếp)', pr.x, pr.y - 30, '#e8a040', 11);
      }
      return true;
    }
    // Vong 26 — bat ran nuoc dem: ban dem ran bo len bo song gan lang, E bat ban $12, 20% bi can -8 mau
    const sn = this.dayCycle.isNight ? this.snakes.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40) : null;
    if (sn) {
      this.snakes.splice(this.snakes.indexOf(sn), 1);
      this.player.cash += 12;
      this.sound.playPickup();
      if (Math.random() < 0.2) {
        this.player.takeDamage(8);
        this.particles.spawnFloatingText('Bắt được rắn nước bán $12 — nhưng nó cắn một phát đau điếng: -8 máu', sn.x, sn.y - 30, '#f87171', 11);
      } else {
        this.particles.spawnFloatingText('Bắt được rắn nước, bán cho ghe buôn $12', sn.x, sn.y - 30, '#7ae85a', 11);
      }
      return true;
    }
    // Vong 18 — soi muc dem song sau: soi den du muc tu ve anh sang, vot ban $15/con
    const sq = this.dayCycle.isNight ? this.squids.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40) : null;
    if (sq) {
      this.squids.splice(this.squids.indexOf(sq), 1);
      this.player.cash += 15;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Vớt được mực ống tươi rói, bán $15', sq.x, sq.y - 30, '#d8d0c0', 11);
      return true;
    }
    if (this.dayCycle.isNight && this.squidLitDay !== this.nightNumber && this.nearDeepWater(70)) {
      this.squidLitDay = this.nightNumber;
      this.sound.playClickSplash();
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 20 + Math.random() * 50;
        this.squids.push({ x: this.player.x + Math.cos(a) * r, y: this.player.y + Math.sin(a) * r, t: 45 });
      }
      this.particles.spawnFloatingText('Soi đèn xuống sông sâu — mực ống tụ về ánh sáng, vớt đi!', this.player.x, this.player.y - 60, '#d8d0c0', 12);
      return true;
    }
    const frn = this.dayCycle.isNight && this.weather.intensity > 0.5 ? this.frogs.find((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < 40) : null;
    if (frn) {
      frn.t = 0;
      this.sound.playPickup();
      if (this.hunger < 60) {
        this.eat(15);
        this.particles.spawnFloatingText('Soi đèn bắt được con ếch, nướng vội ăn tại chỗ: +15 bụng', frn.x, frn.y - 30, '#ffb04a', 11);
      } else {
        this.player.cash += 6;
        this.particles.spawnFloatingText('Soi đèn bắt được con ếch, bán $6', frn.x, frn.y - 30, '#a8d890', 11);
      }
      return true;
    }
    const fr = this.frogs.find((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < 40);
    if (fr) {
      fr.t = 0;
      this.pantry.CA += 1;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Chụp được con ếch (vô bếp như cá)', fr.x, fr.y - 30, '#a8d890', 11);
      return true;
    }
    const cl = this.clams.find((c) => Math.hypot(c.x - this.player.x, c.y - this.player.y) < 40);
    if (cl) {
      this.clams.splice(this.clams.indexOf(cl), 1);
      const n = 1 + Math.floor(Math.random() * 3);
      this.pantry.CA += n;
      this.player.grime.mud = Math.min(1, this.player.grime.mud + 0.2);
      this.sound.playClickSplash();
      this.particles.spawnFloatingText(`Móc được ${n} con nghêu sò (vô bếp như cá)`, cl.x, cl.y - 30, '#e8dcc0', 11);
      return true;
    }
    const sf = this.stranded;
    if (sf && Math.hypot(sf.x - this.player.x, sf.y - this.player.y) < 60) {
      this.stranded = null;
      this.player.cash += 40;
      this.deeds++;
      const v = this.terrain.delta?.village;
      if (this.doors.length && v) {
        const hi = Math.floor(Math.random() * this.doors.length);
        for (let k = 0; k < 2; k++) this.people.push(newVillager(hi, this.doors[hi], (['FARM', 'FISH', 'SQUARE'] as Job[])[k], this.drySpotNear(v.x + (Math.random() - 0.5) * 200, v.y + 40 + Math.random() * 80, this.doors[hi].x, this.doors[hi].y)));
      }
      this.sound.playAchievement();
      this.ui.showEventBanner('🛶 Cứu được gia đình mắc kẹt trên gò! Họ về làng ở, biếu bạn $40.', 4500);
      return true;
    }
    const od = this.ongDia;
    if (od && !this.dayCycle.isNight && Math.hypot(od.x - this.player.x, od.y - this.player.y) < 45) {
      const p = this.player;
      if (this.luckDay === this.nightNumber) this.particles.spawnFloatingText('Hôm nay cúng Ông Địa rồi', p.x, p.y - 60, '#c8b890', 11);
      else if (this.village.res.DUA < 1) this.particles.spawnFloatingText('Cúng Ông Địa cần một trái dừa', p.x, p.y - 60, '#f87171', 11);
      else {
        this.village.res.DUA--;
        this.luckDay = this.nightNumber;
        this.lucky = true;
        this.sound.playBell();
        this.particles.spawnFloatingText('Ông Địa cười hề hề: tới sáng mai làm ăn phát đạt (+15% tiền)', od.x, od.y - 50, '#ffe0a0', 12);
      }
      return true;
    }
    const tp = this.temple;
    if (tp && !this.dayCycle.isNight && Math.hypot(tp.x - this.player.x, tp.y - this.player.y) < 60) {
      if (this.calmNight === this.nightNumber + 1) {
        this.particles.spawnFloatingText('Đã cúng rồi — đêm nay nước lặng, yên tâm mà giữ làng', tp.x, tp.y - 60, '#c8b890', 11);
      } else if (this.deeds < 3) {
        this.particles.spawnFloatingText(`Cúng Mẹ Nước Đen xin nước lặng cần 3 công đức (đang có ${this.deeds})`, tp.x, tp.y - 60, '#f87171', 11);
      } else {
        this.deeds -= 3;
        this.calmNight = this.nightNumber + 1;
        this.fear = Math.max(0, this.fear - 10);
        this.sound.playBell();
        this.particles.spawnFloatingText('Cúng Mẹ Nước Đen: -3 công đức, đêm nay nước lặng — chúng kéo lên ít hơn', tp.x, tp.y - 60, '#9fd8e8', 12);
      }
      return true;
    }
    const bs = this.bridgeSite;
    if (bs && !this.dayCycle.isNight && Math.hypot(bs.x - this.player.x, bs.y - this.player.y) < 60) {
      if (this.bridgeBuilt) {
        this.particles.spawnFloatingText(`Cầu khỉ ra bãi bồi đây — cứ đi bộ qua, khỏi bơi khỏi chèo (mục ${this.bridgeWear}/2 mùa lũ)`, bs.x, bs.y - 50, '#c8b890', 11);
      } else if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText(`Góp tre dựng cầu khỉ ra bãi bồi cần 1 tre (đã góp ${this.bridgeFund}/6)`, bs.x, bs.y - 50, '#f87171', 11);
      } else {
        this.village.res.TRE--;
        this.bridgeFund++;
        if (this.bridgeFund >= 6 && this.bridgeSpan) {
          this.monkeyBridges.push(this.bridgeSpan);
          this.bridgeBuilt = true;
          this.bridgeWear = 0;
          this.sound.playMinePlace();
          this.ui.showEventBanner('🌉 Dân góp đủ 6 tre — cầu khỉ mới bắc xong ra bãi bồi! Từ nay đi bộ qua rạch, khỏi bơi khỏi chèo.', 5000);
        } else {
          this.sound.playPickup();
          this.particles.spawnFloatingText(`Góp 1 tre dựng cầu khỉ ra bãi bồi (${this.bridgeFund}/6)`, bs.x, bs.y - 50, '#e8d07a', 12);
        }
      }
      return true;
    }
    const al = this.altar;
    if (al && !this.dayCycle.isNight && Math.hypot(al.x - this.player.x, al.y - this.player.y) < 50) {
      this.makeOffering();
      return true;
    }
    const sh = this.shoal;
    if (sh && Math.hypot(sh.x - this.player.x, sh.y - this.player.y) < 100) {
      const n = 4 + Math.floor(Math.random() * 4);
      this.pantry.CA += n;
      this.player.cash += 5;
      this.shoal = null;
      this.sound.playClickSplash();
      this.wildlife.splash(sh.x, sh.y, true);
      this.particles.spawnFloatingText(`Quăng lưới trúng mánh: ${n} con cá đem vô bếp`, sh.x, sh.y - 40, '#a8d8f0', 12);
      return true;
    }
    // Vong 10 — ghe don ca tai tu: ngoi nghe hat thi ca lang bot so, dan quan dem do ban manh hon
    const sb = this.songBoat;
    if (sb && this.dayCycle.isNight && this.songHeardNight !== this.nightNumber && Math.hypot(sb.x - this.player.x, sb.y - this.player.y) < 130) {
      this.songHeardNight = this.nightNumber;
      this.cheerNight = this.nightNumber;
      this.fear = Math.max(0, this.fear - 25);
      for (const t of this.terrain.turrets) if (t.villager) { t.damage = 55; t.fireRate = 2.4; }
      this.sound.playZither(2);
      this.ui.showNoteCard('Đờn ca tài tử', 'Đàn kìm rung lên, giọng ca cổ bay trên mặt sông. Cả làng ngồi lại nghe, tay bớt run hẳn. Đêm nay sợ tăng chậm một nửa, dân quân bắn chuẩn hơn.', true, 1, 1, 'Nghe hát');
      this.particles.spawnFloatingText('Ngồi nghe đờn ca tài tử: bớt 25 sợ, đêm nay dân quân bắn mạnh hơn', this.player.x, this.player.y - 70, '#ffd890', 12);
      return true;
    }
    // Vòng 23 — ghe thu mua rau: bán 3 rau muống lấy $14, 1 lần/ngày
    const pb = this.produceBoat;
    if (pb && !this.dayCycle.isNight && Math.hypot(pb.x - this.player.x, pb.y - this.player.y) < 130) {
      if (this.produceSoldDay === this.nightNumber) this.particles.spawnFloatingText('Hôm nay bán đủ 3 rau rồi, mai ghe lại ghé', pb.x, pb.y - 60, '#c8b890', 11);
      else if (this.pantry.RAU < 3) this.particles.spawnFloatingText('Cần 3 rau muống mới bán được cho ghe thu mua', pb.x, pb.y - 60, '#f87171', 11);
      else {
        this.pantry.RAU -= 3;
        this.player.cash += 14;
        this.produceSoldDay = this.nightNumber;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bán 3 rau muống cho ghe thu mua: +$14', pb.x, pb.y - 60, '#e8d07a', 12);
      }
      return true;
    }
    // Vong 19 — ghe ve chai: ban 1 sat lay $18, toi da 3 sat/ngay
    const scrap = this.scrapBoat;
    if (scrap && !this.dayCycle.isNight && Math.hypot(scrap.x - this.player.x, scrap.y - this.player.y) < 130) {
      if (this.scrapSoldDay !== this.nightNumber) { this.scrapSoldDay = this.nightNumber; this.scrapSold = 0; }
      if (this.salt >= 1) {
        this.salt--;
        this.player.cash += 8;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Bán 1 muối trắng cho ghe ve chai: +$8 (đang có ${this.salt} muối)`, scrap.x, scrap.y - 60, '#f0d890', 12);
      } else if (this.potatoes >= 1) {
        this.potatoes--;
        this.player.cash += 8;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bán 1 củ khoai lang cho ghe ve chai: +$8 (đang có ' + this.potatoes + ' củ)', scrap.x, scrap.y - 60, '#f0d890', 12);
      } else if (this.scrapSold >= 3) {
        this.particles.spawnFloatingText('Hôm nay bán đủ 3 sắt rồi, mai ghe lại ghé', scrap.x, scrap.y - 60, '#c8b890', 11);
      } else if (this.village.res.SAT < 1) {
        this.particles.spawnFloatingText('Có sắt vụn mới bán được — sắt lấy ở lò rèn, ghe chìm, đồ chìm', scrap.x, scrap.y - 60, '#f87171', 11);
      } else {
        this.village.res.SAT -= 1;
        this.scrapSold++;
        this.player.cash += 18;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Bán 1 sắt vụn cho ghe ve chai: +$18 (hôm nay đã bán ${this.scrapSold}/3)`, scrap.x, scrap.y - 60, '#f0d890', 12);
      }
      return true;
    }
    // Vong 10 — nuoi ong lay mat: hun khoi 1 dau lay mat an toan; khong co dau thi lay tay khong, bi ong dot -5 mau
    const wh = this.wildHive;
    if (wh && Math.hypot(wh.x - this.player.x, wh.y - this.player.y) < 60) {
      if (this.hiveHoney < 1) {
        this.particles.spawnFloatingText('Tổ ong chưa có mật, mai lại ghé', wh.x, wh.y - 60, '#c8b890', 11);
      } else {
        this.hiveHoney--;
        if (this.hiveSmokedDay === this.nightNumber) {
          this.sound.playPickup();
          this.particles.spawnFloatingText('Ong hun khói hồi sáng còn hiền, lấy mật không tốn dầu, không bị đốt', wh.x, wh.y - 60, '#f0c040', 12);
        } else if (this.village.res.DAU >= 1) {
          this.village.res.DAU--;
          this.hiveSmokedDay = this.nightNumber;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Hun khói lấy được 1 mật ong thơm phức — ong hiền cả ngày, lấy nữa không tốn dầu', wh.x, wh.y - 60, '#f0c040', 12);
        } else {
          this.player.takeDamage(5);
          this.addShake(3, 0.12);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Không có khói, ong đốt cho mấy phát (-5 máu) mà vẫn lấy được mật', wh.x, wh.y - 60, '#f0c040', 12);
        }
        if (this.player.health < this.player.maxHealth * 0.7) {
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 20);
          this.particles.spawnFloatingText('Uống mật ong: +20 máu', this.player.x, this.player.y - 70, '#f0c040', 12);
        } else {
          this.player.cash += 12;
          this.particles.spawnFloatingText('Mật ong bán được $12', this.player.x, this.player.y - 70, '#f0c040', 12);
        }
      }
      return true;
    }
    // Vong 10 — soi guong nuoc dem ram: soi thay diem, biet cho do chim nhieu nhat; sang sau them 2 diem do chim
    const mr = this.mirrorSpot;
    if (mr && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.mirrorNight !== this.nightNumber && Math.hypot(mr.x - this.player.x, mr.y - this.player.y) < 56) {
      this.mirrorNight = this.nightNumber;
      this.mirrorBonusDay = this.nightNumber + 1;
      this.fear = Math.max(0, this.fear - 10);
      const near = this.sunkSpots.length ? this.sunkSpots.reduce((a, b) => (Math.hypot(a.x - mr.x, a.y - mr.y) < Math.hypot(b.x - mr.x, b.y - mr.y) ? a : b)) : null;
      let dir = '';
      if (near) {
        const ang = Math.atan2(near.y - mr.y, near.x - mr.x);
        dir = Math.abs(ang) < Math.PI / 4 ? 'đông' : Math.abs(ang) > (3 * Math.PI) / 4 ? 'tây' : ang > 0 ? 'nam' : 'bắc';
      }
      const dist = near ? Math.round(Math.hypot(near.x - mr.x, near.y - mr.y)) : 0;
      const d0 = this.terrain.delta!;
      for (let k = 0; k < 200 && this.sunkSpots.length < this.sunkCap + 2; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 150 + Math.random() * 400;
        const sx = mr.x + Math.cos(a) * r;
        const sy = mr.y + Math.sin(a) * r * 0.8;
        const e = d0.elevationAt(sx, sy);
        if (e < 0.32 || e > 0.5 || d0.depthAt(sx, sy) > 0) continue;
        if (this.sunkSpots.some((s) => Math.hypot(s.x - sx, s.y - sy) < 300)) continue;
        this.sunkSpots.push({ x: Math.round(sx / 2) * 2, y: Math.round(sy / 2) * 2 });
        break;
      }
      this.ui.showNoteCard('Gương nước đêm rằm', near ? 'Mặt nước lặng in bóng trăng rằm. Trong gương, bạn thấy một vệt sáng lấp lánh phía ' + dir + ', cách chừng ' + dist + ' bước — chỗ đồ chìm nhiều nhất quanh làng. Sáng mai bãi bùn còn lộ thêm 2 điểm đồ chìm nữa.' : 'Mặt nước lặng in bóng trăng rằm. Đêm nay bùn chưa lộ gì, nhưng sáng mai bãi bùn sẽ lộ thêm 2 điểm đồ chìm.', true, 1, 1, 'Soi gương');
      this.sound.playPickup();
      this.particles.spawnFloatingText('Soi gương nước thấy điềm: bớt 10 sợ, sáng mai thêm đồ chìm', this.player.x, this.player.y - 70, '#c8d8f0', 12);
      return true;
    }
    // Vong 11 — dua ghe ngo dem ram: chieu toi dem ram, E o ben dat cuoc $20 cho ghe lang
    const racePier = this.terrain.delta?.layout.boardwalks[0];
    if (racePier && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.4 && this.dayCycle.time01 < 0.52 && this.nightOmens.foreEvent === 'TRANG_RAM' && this.raceBetNight !== this.nightNumber + 1 && Math.hypot(racePier.x + racePier.w / 2 - this.player.x, racePier.y + racePier.h / 2 - this.player.y) < 130) {
      if (this.player.cash < 20) {
        this.particles.spawnFloatingText('Đặt cược đua ghe ngo cần $20', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 20;
        this.raceBetNight = this.nightNumber + 1;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Đặt cược $20 cho ghe ngo làng — tối nay ghe về nhất thì được $50, cả làng vui', this.player.x, this.player.y - 70, '#ffd890', 12);
      }
      return true;
    }
    // Vong 11 — thay lang ghe lang: mua thang thuoc $30 hoi day mau, hoac chua dan om $20
    const hl = this.healer;
    if (hl && Math.hypot(hl.x - this.player.x, hl.y - this.player.y) < 70) {
      if (this.sickHouses.size > 0) {
        if (this.player.cash < 20) {
          this.particles.spawnFloatingText('Thầy lang chữa dân ốm cần $20', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          const n = this.sickHouses.size;
          this.player.cash -= 20;
          this.sickHouses.clear();
          this.sickDay = -1;
          this.deeds++;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.particles.spawnFloatingText('Thầy lang sắc thuốc chữa ' + n + ' nhà ốm, dân làng lại khỏe re (+1 công đức)', hl.x, hl.y - 70, '#a8d8a0', 12);
        }
      } else if (this.player.cash < 30) {
        this.particles.spawnFloatingText('Mua thang thuốc cần $30', this.player.x, this.player.y - 60, '#f87171', 11);
      } else if (this.player.health >= this.player.maxHealth) {
        this.particles.spawnFloatingText('Máu đang đầy, chưa cần thang thuốc', this.player.x, this.player.y - 60, '#c8b890', 11);
      } else {
        this.player.cash -= 30;
        this.player.health = this.player.maxHealth;
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Uống thang thuốc của thầy lang: hồi đầy máu', this.player.x, this.player.y - 70, '#a8d8a0', 12);
      }
      return true;
    }
    // Vong 11 — banh bo thot not dem: mua $5 mang ve; an trong dem thi ngon, de qua dem thi thiu
    const cs = this.cakeSeller;
    if (cs && Math.hypot(cs.x - this.player.x, cs.y - this.player.y) < 70) {
      if (this.cakesHeld > 0) {
        this.cakesHeld--;
        if (this.cakeStale) {
          this.player.takeDamage(10);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bánh để qua đêm thiu rồi, ăn vô đau bụng (-10 máu)', this.player.x, this.player.y - 70, '#f87171', 12);
        } else {
          this.eat(40);
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Bánh bò thốt nốt nóng hổi, ngọt lịm: no bụng, +10 máu', this.player.x, this.player.y - 70, '#ffd890', 12);
        }
      } else if (this.player.cash < 5) {
        this.particles.spawnFloatingText('Mua bánh bò cần $5', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 5;
        this.cakesHeld = 1;
        this.cakeStale = false;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Mua 1 cái bánh bò thốt nốt mang về — ăn trong đêm nay thì ngon, để qua đêm là thiu', cs.x, cs.y - 60, '#ffd890', 11);
      }
      return true;
    }
    // Vong 12 — ganh che dau xanh dem: mua $8 mot chen an tai cho, no bung +15 mau, che nong bot 20 so
    const cv = this.cheVendor;
    if (cv && Math.hypot(cv.x - this.player.x, cv.y - this.player.y) < 70) {
      // Vong 12 — cai thien E: chen che thu hai trong cung mot dem chi $5
      const chePrice = this.cheBoughtNight === this.nightNumber ? 5 : 8;
      if (this.player.cash < chePrice) {
        this.particles.spawnFloatingText('Mua chè đậu xanh cần $' + chePrice, this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= chePrice;
        this.cheBoughtNight = this.nightNumber;
        this.eat(50);
        this.player.health = Math.min(this.player.maxHealth, this.player.health + 15);
        this.fear = Math.max(0, this.fear - 20);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Chè đậu xanh nóng hổi, ngọt bùi: no bụng, +15 máu, ấm lòng bớt sợ', this.player.x, this.player.y - 70, '#b8e8a0', 12);
      }
      return true;
    }
    // Vong 13 — ganh keo keo dem: mua $3 mot cay, no bung it, bot 10 so, tre con bu lai xem
    const kv = this.keoVendor;
    if (kv && Math.hypot(kv.x - this.player.x, kv.y - this.player.y) < 70) {
      // Vong 13 — cai thien A: cay keo thu hai trong cung mot dem chi $2
      const keoPrice = this.keoBoughtNight === this.nightNumber ? 2 : 3;
      if (this.player.cash < keoPrice) {
        this.particles.spawnFloatingText('Mua kẹo kéo cần $' + keoPrice, this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= keoPrice;
        this.keoBoughtNight = this.nightNumber;
        this.eat(20);
        this.fear = Math.max(0, this.fear - 10);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Kẹo kéo ngọt lịm, kéo dài cả thước: no bụng chút, bớt 10 sợ — trẻ con bu lại xem, cười khúc khích', this.player.x, this.player.y - 70, '#f0c8d8', 12);
      }
      return true;
    }
    // Vong 12 — ong do viet so cau an dem Tet: mua so $10 o ong do
    const sc = this.scholar;
    if (sc && !this.dayCycle.isNight && Math.hypot(sc.x - this.player.x, sc.y - this.player.y) < 70) {
      if (this.scrollsHeld > 0) {
        this.particles.spawnFloatingText('Đã có sớ cầu an rồi, ra cửa đình mà dán', this.player.x, this.player.y - 60, '#c8b890', 11);
      } else if (this.player.cash < 10) {
        this.particles.spawnFloatingText('Mua sớ cầu an cần $10', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 10;
        this.scrollsHeld = 1;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Ông đồ viết xong sớ cầu an ($10) — ra cửa đình dán lên, đêm nay Người Chìm kéo lên ít hơn', sc.x, sc.y - 60, '#ffd27a', 12);
      }
      return true;
    }
    // Vong 13 — ba do cung sao giai han dem ram: dem TRANG_RAM, E cung $15 thi dem do so tang cham mot nua va khong bi ma am
    const sp = this.starPriestess;
    if (sp && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && Math.hypot(sp.x - this.player.x, sp.y - this.player.y) < 70) {
      if (this.starBlessNight === this.nightNumber) {
        this.particles.spawnFloatingText('Đêm nay đã cúng sao giải hạn rồi, yên tâm mà giữ làng', this.player.x, this.player.y - 60, '#c8b890', 11);
      } else if (this.player.cash < 15) {
        this.particles.spawnFloatingText('Cúng sao giải hạn cần $15', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 15;
        this.starBlessNight = this.nightNumber;
        this.fear = Math.max(0, this.fear - 15);
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Bà đồ cúng sao giải hạn xong: đêm nay sợ tăng chậm một nửa, không bị ma ám — bớt 15 sợ, ma trơi cũng không dám gài bẫy nữa', sp.x, sp.y - 70, '#ffd27a', 12);
      }
      return true;
    }
    // Vong 10 — dam cuoi lang: ngay cuoi, mung $20 o san lang thi ca lang vui, dem do do so, dan quan ban manh hon
    const dv = this.terrain.delta?.village;
    if (dv && !this.dayCycle.isNight && this.nightNumber === this.weddingDay && this.dayCycle.time01 >= 0.12 && this.weddingGiftNight !== this.nightNumber && Math.hypot(dv.x - this.player.x, dv.y - this.player.y) < 160) {
      if (this.player.cash < 20) {
        this.particles.spawnFloatingText('Mừng cưới cần $20', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.player.cash -= 20;
        this.weddingGiftNight = this.nightNumber;
        this.cheerNight = this.nightNumber + 1;
        this.deeds++;
        this.fear = Math.max(0, this.fear - 20);
        this.sound.playAchievement();
        const empty = this.doors.map((_, i) => i).filter((i) => !this.floodedHouses.has(i) && !this.people.some((v) => v.house === i && v.state !== 'TAKEN'));
        if (empty.length) {
          const hi = empty[Math.floor(Math.random() * empty.length)];
          for (const job of ['FISH', 'FARM'] as Job[]) this.people.push(newVillager(hi, this.doors[hi], job, this.drySpotNear(dv.x + (Math.random() - 0.5) * 160, dv.y + 50 + Math.random() * 60, this.doors[hi].x, this.doors[hi].y)));
          this.particles.spawnFloatingText('Mừng cưới $20! Cô dâu chú rể dọn vô nhà trống, cả làng vui — đêm nay đỡ sợ, dân quân bắn mạnh hơn', this.player.x, this.player.y - 70, '#ffd890', 12);
        } else {
          this.player.cash += 10;
          this.particles.spawnFloatingText('Mừng cưới $20! Nhà trống không còn, nhà gái lại quả $10 — đêm nay đỡ sợ, dân quân bắn mạnh hơn', this.player.x, this.player.y - 70, '#ffd890', 12);
        }
      }
      return true;
    }
    // Vong 15 — va luoi giang song rach: luoi sap muc thi va 1 tre, giu lai them 2 dem
    if (this.riverNet && Math.hypot(this.riverNet.x - this.player.x, this.riverNet.y - this.player.y) < 70) {
      const rn = this.riverNet;
      if (rn.nights >= 2 && !rn.patched) {
        if (this.village.res.TRE < 1) {
          this.particles.spawnFloatingText('Vá lưới cần 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.TRE--;
          rn.nights = Math.max(0, rn.nights - 2);
          rn.patched = true;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Vá lưới giăng bằng tre: lưới bền thêm 2 đêm, sáng vẫn thu cá như thường', rn.x, rn.y - 40, '#a8d8f0', 12);
        }
      } else {
        this.particles.spawnFloatingText(`Lưới đang giăng đây, sáng mai ra thu cá (còn bền ${3 - rn.nights} đêm${rn.patched ? ', đã vá' : ''})`, rn.x, rn.y - 40, '#a8d8f0', 11);
      }
      return true;
    }
    // Vong 10 — dat do bat ca qua dem: dat chieu o me nuoc ton 1 tre, sang thu ca, co hom dinh luon to ban $15
    if (!this.fishTrap && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.28 && this.dayCycle.time01 < 0.35) {
      const spot = this.fishing.castSpot(this.player, this.terrain.delta);
      if (spot) {
        if (this.village.res.TRE < 1) {
          this.particles.spawnFloatingText('Đặt đó cần 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.TRE--;
          this.fishTrap = { x: spot.x, y: spot.y };
          this.sound.playClickSplash();
          this.particles.spawnFloatingText('Đặt cái đó xuống mương này — sáng mai ra thu cá, có hôm dính lươn to', spot.x, spot.y - 40, '#a8d8f0', 12);
        }
        return true;
      }
    }
    if (this.fishTrap && Math.hypot(this.fishTrap.x - this.player.x, this.fishTrap.y - this.player.y) < 70) {
      this.particles.spawnFloatingText('Cái đó đang ngâm đây, sáng mai ra thu cá', this.fishTrap.x, this.fishTrap.y - 40, '#a8d8f0', 11);
      return true;
    }
    if (this.fishTrap && Math.hypot(this.fishTrap.x - this.player.x, this.fishTrap.y - this.player.y) < 70) {
      this.particles.spawnFloatingText('Cái đó đang ngâm đây, sáng mai ra thu cá', this.fishTrap.x, this.fishTrap.y - 40, '#a8d8f0', 11);
      return true;
    }
    // Vong 14 — bay ca thoi loi: chieu ra thu bay, ca thoi loi nhay vao bay ca buoi trua
    const mt = this.mudTraps.find((t) => Math.hypot(t.x - this.player.x, t.y - this.player.y) < 60);
    if (mt && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.35) {
      this.mudTraps.splice(this.mudTraps.indexOf(mt), 1);
      const nearSluice = this.sluices.some((sl) => Math.hypot(sl.x - mt.x, sl.y - mt.y) < 200);
      const n = 2 + Math.floor(Math.random() * 2) + (nearSluice ? 1 : 0);
      const sluiceNote = nearSluice ? ' (đặt gần cống, cá theo dòng vô nhiều hơn)' : '';
      this.sound.playPickup();
      if (this.hunger < 50) {
        this.eat(20);
        this.player.cash += (n - 1) * 8;
        this.particles.spawnFloatingText('Thu bẫy được ' + n + ' cá thòi lòi: nướng ăn 1 con tại chỗ +20 bụng, còn lại bán $' + ((n - 1) * 8) + sluiceNote, mt.x, mt.y - 50, '#ffb04a', 12);
      } else {
        this.player.cash += n * 8;
        this.particles.spawnFloatingText('Thu bẫy được ' + n + ' cá thòi lòi, bán được $' + (n * 8) + sluiceNote, mt.x, mt.y - 50, '#e8d07a', 12);
      }
      return true;
    }
    if (mt && !this.dayCycle.isNight) {
      this.particles.spawnFloatingText('Bẫy thòi lòi đang đặt đây, chiều ra thu — cá thòi lòi trưa hay nhảy vô bẫy', mt.x, mt.y - 40, '#a8d8f0', 11);
      return true;
    }
    if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.15 && this.dayCycle.time01 < 0.35 && this.mudTraps.length < 3 && this.onMudFlat()) {
      if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Đặt bẫy thòi lòi cần 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.village.res.TRE--;
        this.mudTraps.push({ x: Math.round(this.player.x / 2) * 2, y: Math.round(this.player.y / 2) * 2 });
        this.sound.playClickSplash();
        this.particles.spawnFloatingText('Đặt bẫy tre xuống bãi bùn — chiều ra thu cá thòi lòi (đã đặt ' + this.mudTraps.length + '/3)', this.player.x, this.player.y - 60, '#a8d8f0', 12);
      }
      return true;
    }
    if (!this.riverNet && !this.dayCycle.isNight) {
      const spot = this.fishing.castSpot(this.player, this.terrain.delta);
      if (spot && this.dayCycle.time01 >= 0.35 && this.dayCycle.time01 < 0.52) {
        if (this.village.res.TRE < 1) {
          this.particles.spawnFloatingText('Giăng lưới cần 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.TRE--;
          this.riverNet = { x: spot.x, y: spot.y, nights: 0, patched: false };
          this.sound.playClickSplash();
          this.particles.spawnFloatingText('Giăng lưới xuống khúc sông này — sáng mai ra thu cá, đêm nay lưới còn vướng chân chúng nó', spot.x, spot.y - 40, '#a8d8f0', 12);
        }
        return true;
      }
    }
    if (this.bucket) {
      const d0 = this.terrain.delta!;
      for (const [i] of this.houseFire) {
        const h = d0.houses[i];
        if (Math.hypot(h.x + h.w / 2 - this.player.x, h.y + h.h - this.player.y) > Math.max(h.w, 120)) continue;
        this.houseFire.delete(i);
        this.bucket = false;
        // soak the ground round the house so the embers do not catch it again
        this.chemistry.paintDisc(h.x + h.w / 2, h.y + h.h, Math.max(h.w, 120), CHEM_WATER, 20);
        this.sound.playClickSplash();
        this.particles.spawnFloatingText('Tạt gàu nước, lửa tắt rồi!', this.player.x, this.player.y - 60, '#a8d8f0', 12);
        return true;
      }
    }
    const wl = this.well;
    if (wl && this.houseFire.size && !this.bucket && Math.hypot(wl.x - this.player.x, wl.y - this.player.y) < 50) {
      this.bucket = true;
      this.sound.playClickSplash();
      this.particles.spawnFloatingText('Xách một gàu nước, chạy lẹ tới nhà cháy!', wl.x, wl.y - 50, '#a8d8f0', 12);
      return true;
    }
    if (wl && !this.wellCovered && this.nightNumber >= 3 && !this.dayCycle.isNight && Math.hypot(wl.x - this.player.x, wl.y - this.player.y) < 50) {
      if (this.village.res.TRE < 1) this.particles.spawnFloatingText('Đậy nắp giếng cần 1 tre', wl.x, wl.y - 50, '#f87171', 11);
      else {
        this.village.res.TRE--;
        this.wellCovered = true;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Gác ván đậy kín miệng giếng. Muốn múc thì nhấc ra.', wl.x, wl.y - 50, '#e8dcc0', 11);
      }
      return true;
    }
    if (wl && Math.hypot(wl.x - this.player.x, wl.y + 56 - this.player.y) < 50) {
      if (this.medUsedDay === this.nightNumber) {
        this.particles.spawnFloatingText('Hôm nay đã chế thuốc rồi, mai quay lại', wl.x, wl.y + 6, '#c8b890', 11);
      } else if (this.pantry.RAU < 1 || this.pantry.CA < 1) {
        this.particles.spawnFloatingText('Chế thuốc cần 1 rau thảo dược và 1 cá', wl.x, wl.y + 6, '#f87171', 11);
      } else {
        this.pantry.RAU--;
        this.pantry.CA--;
        this.medUsedDay = this.nightNumber;
        this.medBoostNight = this.nightNumber + 1;
        for (const d of this.doors) d.hp = 20;
        if (this.militia) this.militia.hp = 100;
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Chế xong thang thuốc: cửa nhà vá lành, Anh Sáu khỏe lại, đêm nay dân gác bắn mạnh hơn', wl.x, wl.y + 6, '#9fe8a8', 12);
      }
      return true;
    }
    // Vong 19 — ganh nuoc cho nha om: ton 1 gau gieng, 1 nha om khoi ngay + 1 cong duc, 1 lan/ngay
    if (wl && !this.dayCycle.isNight && this.sickHouses.size > 0 && this.waterDay !== this.nightNumber && wl.level >= 0.25 && Math.hypot(wl.x - this.player.x, wl.y - this.player.y) < 50) {
      wl.level = Math.max(0, wl.level - 0.25);
      this.waterDay = this.nightNumber;
      const hi = this.sickHouses.values().next().value as number;
      this.sickHouses.delete(hi);
      if (this.sickHouses.size === 0) this.sickDay = -1;
      this.deeds += 1;
      this.sound.playClickSplash();
      this.particles.spawnFloatingText(`Gánh nước cho nhà ốm: dân khỏi ngay, +1 công đức (giếng còn ${Math.ceil(wl.level * 4)}/4)`, wl.x, wl.y - 50, '#a8d8a0', 12);
      return true;
    }
    if (wl && Math.hypot(wl.x - this.player.x, wl.y - this.player.y) < 50) {
      if (wl.cd > 0) {
        this.particles.spawnFloatingText(`Gàu còn ướt, chờ ${Math.ceil(wl.cd)} giây`, wl.x, wl.y - 50, '#a8d8f0', 11);
        return true;
      }
      if (wl.level <= 0) {
        this.particles.spawnFloatingText('Giếng cạn khô rồi, đợi trời mưa đầy lại', wl.x, wl.y - 50, '#c8b890', 11);
        return true;
      }
      wl.cd = 60;
      wl.level = Math.max(0, wl.level - 0.25);
      const p = this.player;
      const noon = !this.dayCycle.isNight && this.dayCycle.time01 >= 0.19 && this.dayCycle.time01 <= 0.35;
      if (noon) {
        p.health = Math.min(p.maxHealth, p.health + 30);
        this.heat = 0;
        p.grime.mud = 0;
        p.grime.blood = Math.max(0, p.grime.blood - 0.5);
        this.sound.playClickSplash();
        this.particles.spawnFloatingText(`Nước giếng mát buổi trưa: +30 máu, hết nóng hẳn (giếng còn ${Math.ceil(wl.level * 4)}/4)`, wl.x, wl.y - 50, '#a8d8f0', 12);
      } else {
        p.health = Math.min(p.maxHealth, p.health + 20);
        this.heat = Math.max(0, this.heat - 50);
        p.grime.mud = 0;
        p.grime.blood = Math.max(0, p.grime.blood - 0.5);
        this.sound.playClickSplash();
        this.particles.spawnFloatingText(`Múc gàu nước giếng mát lạnh: +20 máu, hết nóng (giếng còn ${Math.ceil(wl.level * 4)}/4)`, wl.x, wl.y - 50, '#a8d8f0', 12);
      }
      return true;
    }
    const tw = this.village.traps.find((t) => t.kind === 'CHOI' && Math.hypot(t.x - this.player.x, t.y - this.player.y) < 50);
    if (tw) {
      this.onTower = tw;
      this.player.x = tw.x;
      this.player.y = tw.y;
      this.player.perch = 62;
      this.particles.spawnFloatingText('Leo lên chòi canh', tw.x, tw.y - 120, '#e8dcc0', 11);
      return true;
    }
    const ml = this.militia;
    if (ml && !ml.hired && Math.hypot(ml.x - this.player.x, ml.y - this.player.y) < 60) {
      if (ml.hp < 100) {
        this.particles.spawnFloatingText('Anh Sáu còn băng bó, mai mới đi được', ml.x, ml.y - 60, '#c8b890', 11);
      } else if (this.player.cash < 60) {
        this.particles.spawnFloatingText('"Đêm canh sáu chục, chú em à"', ml.x, ml.y - 60, '#c8b890', 11);
      } else {
        this.player.cash -= 60;
        ml.hired = true;
        this.sound.playReload();
        this.particles.spawnFloatingText('"Được! Tối nay tui theo chú em"', ml.x, ml.y - 60, '#e8dcc0', 12);
      }
      return true;
    }
    const bb = this.blackBoat;
    if (bb && !bb.bought && Math.hypot(bb.x - this.player.x, bb.y - this.player.y) < 190) {
      this.offerBlackMarket();
      return true;
    }
    const tr = this.treasure;
    if (tr && Math.hypot(tr.x - this.player.x, tr.y - this.player.y) < 50) {
      if (this.dayCycle.isNight) this.particles.spawnFloatingText('Tối quá, mai trời sáng hẵng đào', this.player.x, this.player.y - 60, '#c8b890', 11);
      else this.digTreasure();
      return true;
    }
    // Vong 12 — ong do viet so cau an dem Tet: dan so truoc cua dinh (ban ngay, dang cam so)
    const dm2 = this.dinh;
    if (dm2 && !this.dayCycle.isNight && this.scrollsHeld > 0 && Math.hypot(dm2.x - this.player.x, dm2.y + 10 - this.player.y) < 90) {
      this.scrollsHeld--;
      this.prayerNight = this.nightNumber + 1;
      this.sound.playAchievement();
      this.particles.spawnFloatingText('Dán sớ cầu an trước cửa đình — đêm nay Người Chìm kéo lên ít hơn 20%', dm2.x, dm2.y - 60, '#ffd27a', 12);
      return true;
    }
    const dm = this.dinh;
    if (dm && this.dayCycle.isNight && Math.hypot(dm.x - this.player.x, dm.y + 10 - this.player.y) < 90) {
      if (this.nightOmens.event === 'TRANG_RAM' && this.fullMoonLanterns < 3) {
        this.lightFullMoonLantern();
        return true;
      }
      if (this.moonShadow && !this.moonShadow.isDead && !this.moonShadowLured) this.alarmNight = -1;
      if (this.alarmNight === this.nightNumber) {
        // So cong duc o dinh: xem viec tot da lam trong run, doi 5 cong duc lay 1 bua ho menh, 10 cong duc lay bua vang + hoi day mau
        if (this.meritReady && this.deeds >= 10) {
          this.deeds -= 10;
          this.meritReady = false;
          this.giveCharm('Đổi công đức ở đình');
          this.player.health = this.player.maxHealth;
          this.fear = 0;
          this.particles.spawnFloatingText('Đổi 10 công đức lấy 1 bùa vàng: hồi đầy máu, lòng yên hẳn', dm.x, dm.y - 60, '#ffd27a', 12);
          return true;
        }
        if (this.meritReady && this.deeds >= 5) {
          this.deeds -= 5;
          this.meritReady = false;
          this.giveCharm('Đổi công đức ở đình');
          this.particles.spawnFloatingText('Đổi 5 công đức lấy 1 bùa hộ mệnh', dm.x, dm.y - 60, '#ffd27a', 12);
          return true;
        }
        const kids = this.diary.runLog.kidsSaved + (this.diary.nightLog.kidSaved ? 1 : 0);
        const alive = this.people.filter((v) => v.state !== 'TAKEN').length;
        this.meritReady = this.deeds >= 5;
        this.ui.showNoteCard('Sổ công đức', 'Công đức tích được: ' + this.deeds + ' (đủ 5 thì đổi lấy 1 bùa hộ mệnh, đủ 10 thì đổi lấy bùa vàng + hồi đầy máu). Đứa nhỏ dắt về: ' + kids + '. Người trong xóm còn: ' + alive + '. Đêm đã qua: ' + this.nightNumber + '.' + (this.deeds >= 10 ? ' Bấm E lần nữa ở đình để đổi bùa vàng.' : this.deeds >= 5 ? ' Bấm E lần nữa ở đình để đổi bùa.' : ''), false, this.deeds, 5, 'Công đức');
        return true;
      }
      // Vong 21 — choi de: dem o dinh, co de thi da 1 tran, thang duoc $10 + bot 5 so, thua mat de
      if (this.cricketsCaught > 0 && this.cricketFightDay !== this.nightNumber) {
        this.cricketFightDay = this.nightNumber;
        this.cricketsCaught--;
        if (Math.random() < 0.5) {
          this.player.cash += 10;
          this.fear = Math.max(0, this.fear - 5);
          this.particles.spawnFloatingText('Dế nhà đá thắng! +$10, cả đám reo hò, lòng nhẹ hẳn', dm.x, dm.y - 60, '#ffd27a', 12);
        } else {
          this.particles.spawnFloatingText('Dế nhà thua trận, mất con dế — mai bắt con khác đá lại', dm.x, dm.y - 60, '#c8b890', 11);
        }
        this.sound.playPickup();
        return true;
      }
      this.ringAlarm();
      return true;
    }
    // Vong 15 — le khai ha dau nam o dinh: ngay dau nam cung 1 ga + $15 mo mua moi
    const dk = this.dinh;
    if (dk && !this.dayCycle.isNight && this.nightNumber === 0 && this.khaiHaUntil < 0 && Math.hypot(dk.x - this.player.x, dk.y + 10 - this.player.y) < 90) {
      if (this.wildlife.hens.length < 1) {
        this.particles.spawnFloatingText('Lễ khai hạ cần 1 con gà — làng hết gà rồi', this.player.x, this.player.y - 60, '#f87171', 11);
      } else if (this.player.cash < 15) {
        this.particles.spawnFloatingText('Lễ khai hạ cần 1 gà + $15', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        this.wildlife.hens.pop();
        this.player.cash -= 15;
        this.khaiHaUntil = this.nightNumber + 7;
        this.deeds++;
        this.sound.playAchievement();
        this.ui.showEventBanner('🎋 Lễ khai hạ đầu năm ở đình! Cả làng vui, được phù hộ cả mùa — cả tuần này gặt gấp đôi, Người Chìm kéo lên ít hơn 10%.', 6000);
      }
      return true;
    }
    // Vong 17 — to yen tren dinh: sang som hai to ban $100 nhung mat 1 cong duc
    const yn = this.swallowNest;
    if (yn && !yn.harvested && !this.dayCycle.isNight && this.dayCycle.time01 < 0.3 && Math.hypot(yn.x - this.player.x, yn.y - this.player.y) < 70) {
      if (this.deeds < 1) {
        this.particles.spawnFloatingText('Hái tổ yến phải bù 1 công đức cho làng — đang có 0', this.player.x, this.player.y - 60, '#f87171', 11);
      } else {
        yn.harvested = true;
        this.deeds -= 1;
        this.player.cash += 100;
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Hái tổ yến bán $100 — mất 1 công đức, yến bay đi mất rồi', yn.x, yn.y - 60, '#ffd27a', 12);
      }
      return true;
    }
    // Vong 17 — day tre hoc chu o san lang: chieu day 1 lan/ngay, +1 cong duc, bot 10 so
    if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45 && this.kids.length >= 2 && this.terrain.delta && Math.hypot(this.terrain.delta.village.x - this.player.x, this.terrain.delta.village.y - this.player.y) < 130) {
      if (this.teachDay === this.nightNumber) {
        this.particles.spawnFloatingText('Hôm nay dạy rồi, mai dạy tiếp', this.player.x, this.player.y - 60, '#c8b890', 11);
      } else {
        this.teachDay = this.nightNumber;
        this.deeds++;
        this.fear = Math.max(0, this.fear - 10);
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Trẻ con ê a đánh vần dưới nắng chiều — cả xóm cười, +1 công đức', this.player.x, this.player.y - 60, '#ffd27a', 12);
      }
      return true;
    }
    // Vong 24 — bieu trau cau cho ba Tu o san lang: 1 lan/ngay, +1 cong duc, bot 10 so
    const gn = this.granny;
    if (gn && !this.dayCycle.isNight && Math.hypot(gn.x - this.player.x, gn.y - this.player.y) < 60) {
      if (this.betelSets <= 0) {
        this.particles.spawnFloatingText('Bà Tư cười móm mém: "Có trầu cau thì biếu bà một bộ nghe con"', gn.x, gn.y - 60, '#e8a8b8', 11);
      } else if (this.betelGiftDay === this.nightNumber) {
        this.particles.spawnFloatingText('Hôm nay biếu bà rồi, mai lại biếu tiếp', gn.x, gn.y - 60, '#c8b890', 11);
      } else {
        this.betelSets--;
        this.betelGiftDay = this.nightNumber;
        this.deeds++;
        this.fear = Math.max(0, this.fear - 10);
        this.sound.playAchievement();
        this.particles.spawnFloatingText('Bà Tư nhai trầu, khen bạn ngoan: +1 công đức, bớt 10 sợ', gn.x, gn.y - 60, '#ffd27a', 12);
      }
      return true;
    }
    const dn = this.dinh;
    if (dn && !this.dayCycle.isNight && Math.hypot(dn.x - this.player.x, dn.y + 10 - this.player.y) < 90) {
      if (this.stormDay === this.nightNumber && !this.stormSheltered) {
        this.gatherStormShelter();
        return true;
      }
      // Vong 22 — co tuong o dinh: chieu (0.3-0.45) danh 1 van/ngay, thang +$15 bot 15 so
      if (this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45) {
        if (this.chessDay === this.nightNumber) {
          this.particles.spawnFloatingText('Hôm nay đánh rồi, mai đánh tiếp', dn.x, dn.y - 60, '#c8b890', 11);
        } else {
          this.chessDay = this.nightNumber;
          if (Math.random() < 0.55) {
            this.player.cash += 15;
            this.fear = Math.max(0, this.fear - 15);
            this.sound.playAchievement();
            this.particles.spawnFloatingText('Chiếu tướng! Thắng ván cờ với ông đồ — +$15, bớt 15 sợ', dn.x, dn.y - 60, '#ffd27a', 12);
          } else {
            this.fear = Math.max(0, this.fear - 5);
            this.particles.spawnFloatingText('Thua ván cờ, ông đồ cười khà: "Mai đánh lại, đừng nóng!" — bớt 5 sợ', dn.x, dn.y - 60, '#c8b890', 11);
          }
        }
        return true;
      }
      if (this.dayCycle.time01 >= 0.45) {
        if (this.drumNight === this.nightNumber + 1) {
          this.particles.spawnFloatingText('Trống chầu đã đánh rồi — đêm nay chúng nó chậm hẳn, yên tâm', dn.x, dn.y - 60, '#c8b890', 11);
        } else if (this.village.res.DAU < 2) {
          this.particles.spawnFloatingText('Đánh trống chầu cần 2 dầu thắp đèn đình', dn.x, dn.y - 60, '#f87171', 11);
        } else {
          this.village.res.DAU -= 2;
          this.drumNight = this.nightNumber + 1;
          this.fear = Math.max(0, this.fear - 10);
          this.sound.playAchievement();
          this.ui.showEventBanner('🥁 Trống chầu vang khắp làng! Đêm nay Người Chìm chậm lại 20%, dân làng cũng đỡ sợ hơn.', 4500);
        }
        return true;
      }
      this.upgradeDinh();
      return true;
    }
    // Vòng 22 — đê bao làng: góp 1 tre ở cọc đê cạnh đình, đủ 8 tre thì đê xong, chặn ngập triều cường
    const dikeP = this.dikePost;
    if (dikeP && !this.dayCycle.isNight && Math.hypot(dikeP.x - this.player.x, dikeP.y - this.player.y) < 60) {
      if (this.villageDikeBuilt) {
        this.particles.spawnFloatingText('Đê bao làng đã xây xong — nước lũ không vô làng được nữa', dikeP.x, dikeP.y - 50, '#9ac078', 11);
      } else if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Góp tre xây đê bao cần 1 tre — chặt tre ở bụi đước, nhặt củi trôi', dikeP.x, dikeP.y - 50, '#f87171', 11);
      } else {
        this.village.res.TRE -= 1;
        this.villageDike++;
        this.sound.playMinePlace();
        if (this.villageDike >= 8) {
          this.villageDikeBuilt = true;
          this.sound.playAchievement();
          this.ui.showEventBanner('🛡 Đê bao làng xây xong! Từ đêm nay, triều cường không còn ngập nhà, ruộng lúa cũng khô ráo.', 5000);
        } else {
          this.particles.spawnFloatingText(`Góp 1 tre xây đê bao làng (${this.villageDike}/8)`, dikeP.x, dikeP.y - 50, '#d8b078', 11);
        }
      }
      return true;
    }
    const tl = this.teller;
    if (tl && !this.dayCycle.isNight && Math.hypot(tl.x - this.player.x, tl.y - this.player.y) < 60) {
      this.consultTeller();
      return true;
    }
    const stg = this.stage;
    if (stg && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.operaNight === this.nightNumber && this.operaWatchedNight !== this.nightNumber && Math.hypot(stg.x - this.player.x, stg.y + 40 - this.player.y) < 90) {
      this.operaWatchedNight = this.nightNumber;
      this.fear = 0;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 15);
      for (const t of this.terrain.turrets) if (t.villager) { t.fireRate = 2.4; t.damage = 55; }
      this.sound.playAchievement();
      this.ui.showEventBanner('🎭 Ngồi coi hát bội đêm rằm: cả làng hết sợ, dân quân đêm nay bắn mạnh hơn (sát thương 55, bắn nhanh hơn), bạn cũng khỏe người (+15 máu).', 5000);
      return true;
    }
    // Vong 19 — mua lan dem ram: mung $10 thi ca lang vui, dan quan dem do ban manh hon
    const lion = this.lionPos;
    if (lion && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.lionNight === this.nightNumber && this.lionTippedNight !== this.nightNumber && Math.hypot(lion.x - this.player.x, lion.y - this.player.y) < 90) {
      if (this.player.cash < 10) {
        this.particles.spawnFloatingText('Mừng lân cần $10, lân múa xong là đi mất', lion.x, lion.y - 60, '#f87171', 11);
        return true;
      }
      this.player.cash -= 10;
      this.lionTippedNight = this.nightNumber;
      this.cheerNight = this.nightNumber;
      this.fear = Math.max(0, this.fear - 15);
      for (const t of this.terrain.turrets) if (t.villager) { t.damage = 55; t.fireRate = 2.4; }
      this.sound.playAchievement();
      this.ui.showNoteCard('Múa lân đêm rằm', 'Trống lân thùng thùng, đầu lân gật gù xin lộc. Cả làng vỗ tay rần rần, tay ai cũng bớt run. Đêm nay sợ tăng chậm một nửa, dân quân bắn mạnh hơn.', true, 1, 1, 'Mừng lân');
      this.particles.spawnFloatingText('Mừng lân $10: cả làng vui, đêm nay dân quân bắn mạnh hơn', this.player.x, this.player.y - 70, '#ffd890', 12);
      return true;
    }
    // Vong 24 — mua roi nuoc dem ram: coi 1 lan/dem, bot 15 so, li xi $5
    const pup = this.mirrorSpot;
    if (pup && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.puppetNight === this.nightNumber && this.puppetWatchedNight !== this.nightNumber && Math.hypot(pup.x - this.player.x, pup.y - this.player.y) < 90) {
      this.puppetWatchedNight = this.nightNumber;
      this.fear = Math.max(0, this.fear - 15);
      this.player.cash += 5;
      this.sound.playAchievement();
      this.ui.showEventBanner('🎭 Ngồi coi rối nước đêm rằm: con rối gỗ chú Tễu gật gù, cá chép nhảy khỏi mặt nước, cả xóm cười rộ. Bớt 15 sợ, bà con lì xì $5.', 5000);
      return true;
    }
    const fm = this.fisherman;
    if (fm && !this.dayCycle.isNight && this.dayCycle.time01 <= 0.2 && Math.hypot(fm.x - this.player.x, fm.y - this.player.y) < 60) {
      const week = Math.floor(this.nightNumber / 7);
      if (this.baitWeek === week) {
        this.particles.spawnFloatingText('Lão cười khà khà: mồi câu tuần này còn hiệu nghiệm, cứ câu đêm đi', fm.x, fm.y - 60, '#c8b890', 11);
      } else {
        this.baitWeek = week;
        this.baitUntil = this.nightNumber + 7;
        this.fear = Math.max(0, this.fear - 5);
        this.sound.playAchievement();
        this.ui.showEventBanner('🎣 Lão ngư phủ dạy mồi câu đặc biệt: trùn đất trộn cám rang — câu đêm dính cá hiếm gấp đôi cả tuần nay! Nghe đâu sông sâu có con cá tra dầu khổng lồ, chỉ mồi này mới dụ nổi nó.', 6000);
      }
      return true;
    }
    for (const n of this.hornetNests) {
      if (n.state !== 'DOWN' || Math.hypot(n.x - this.player.x, n.y - this.player.y) > 60) continue;
      if (this.swarms.some((s) => s.nest === n)) {
        this.particles.spawnFloatingText('Ong còn bu, chưa lấy mật được!', n.x, n.y - 40, '#f0c040', 11);
        return true;
      }
      n.state = 'TAKEN';
      this.eat(30);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
      this.sound.playPickup();
      this.particles.spawnFloatingText('Mật ong rừng · no bụng, +10 máu', n.x, n.y - 40, '#f0c040', 12);
      return true;
    }
    // Vong 20 — vot luc binh u phan bon ruong: gan be luc binh, vot 1 lan/ngay bon o ruong gan nhat, gat o do gap doi
    if (!this.dayCycle.isNight && this.compostDay !== this.nightNumber && this.wildlife.hyacinths.length) {
      const hi = this.wildlife.hyacinths.findIndex((h) => Math.hypot(h.x - this.player.x, h.y - this.player.y) < 90);
      if (hi >= 0) {
        let best: (typeof this.paddies)[number] | null = null;
        let bestD = 700;
        for (const pd of this.paddies) {
          if (pd.burnt || pd.fed) continue;
          const dd = Math.hypot(pd.x + pd.w / 2 - this.player.x, pd.y + pd.h / 2 - this.player.y);
          if (dd < bestD) { bestD = dd; best = pd; }
        }
        if (!best) {
          this.particles.spawnFloatingText('Quanh đây không có ruộng nào cần bón phân', this.player.x, this.player.y - 60, '#c8b890', 11);
        } else {
          this.compostDay = this.nightNumber;
          best.fed = true;
          this.wildlife.hyacinths.splice(hi, 1);
          this.sound.playPickup();
          this.particles.spawnFloatingText('Vớt lục bình ủ phân, bón cho ô ruộng gần nhất — gặt ô đó gấp đôi!', this.player.x, this.player.y - 60, '#a8d8a0', 11);
        }
        return true;
      }
    }
    // Vong 20 — dat ong tre bat luon: chieu dat ong o cho nuoc nong ven bo, sang ra thu luon ban $12/con
    if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.28 && this.dayCycle.time01 < 0.52 && this.terrain.delta) {
      const d = this.terrain.delta.depthAt(this.player.x, this.player.y);
      const nearGear = this.gear.some((gr) => Math.hypot(gr.x - this.player.x, gr.y - this.player.y) < 44);
      if (d > 0.05 && d <= 0.25 && !nearGear) {
        if (this.eelTubes.some((tb) => Math.hypot(tb.x - this.player.x, tb.y - this.player.y) < 60)) {
          this.particles.spawnFloatingText('Ống tre đã đặt ở đây rồi — sáng mai ra thu lươn', this.player.x, this.player.y - 60, '#c8b890', 11);
        } else if (this.eelTubes.length >= 2) {
          this.particles.spawnFloatingText('Đã đặt đủ 2 ống tre, sáng mai thu lươn rồi đặt tiếp', this.player.x, this.player.y - 60, '#c8b890', 11);
        } else if (this.village.res.TRE < 1) {
          this.particles.spawnFloatingText('Đặt ống tre bắt lươn cần 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
        } else {
          this.village.res.TRE--;
          this.eelTubes.push({ x: Math.round(this.player.x / 2) * 2, y: Math.round(this.player.y / 2) * 2 });
          this.sound.playClickSplash();
          this.particles.spawnFloatingText('Đặt ống tre bắt lươn xong — lươn chui vô ống qua đêm, sáng ra thu', this.player.x, this.player.y - 60, '#a8d8a0', 11);
        }
        return true;
      }
    }
    // Vòng 16 — quăng chài bắt cá: đứng chỗ nước nông (lội tới gối) ban ngày, quăng chài 1 lần/ngày
    if (!this.dayCycle.isNight && this.terrain.delta) {
      const d = this.terrain.delta.depthAt(this.player.x, this.player.y);
      if (d > 0.02 && d <= 0.12) {
        if (this.castNetDay === this.nightNumber) {
          this.particles.spawnFloatingText('Chài quăng rồi, mai quăng lại', this.player.x, this.player.y - 60, '#c8b890', 11);
        } else {
          this.castNetDay = this.nightNumber;
          const n = 2 + Math.floor(Math.random() * 3);
          this.pantry.CA += n;
          const eel = Math.random() < 0.2;
          if (eel) this.player.cash += 15;
          this.castNetFx = { x: this.player.x, y: this.player.y, t: 0.9 };
          this.sound.playClickSplash();
          this.particles.spawnFloatingText(`Quăng chài chụp được ${n} cá vô bếp${eel ? ' + 1 lươn to bán $15' : ''}`, this.player.x, this.player.y - 60, '#a8d8f0', 12);
        }
        return true;
      }
    }
    // Vong 20 — nghe dai du bao o dinh: ban ngay nghe 1 lan/ngay, biet diem dem nay + gio chuong/giong, bot 5 so
    const rs = this.radioSpot;
    if (rs && !this.dayCycle.isNight && this.radioDay !== this.nightNumber && Math.hypot(rs.x - this.player.x, rs.y - this.player.y) < 60) {
      this.radioDay = this.nightNumber;
      if (!this.nightOmens.foreEvent) {
        const pool: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM'];
        if (this.lighting.weatherEnabled) pool.push('GIONG');
        const pick = pool.filter((e) => e !== this.nightOmens.lastEvent);
        this.nightOmens.foreEvent = pick[Math.floor(Math.random() * pick.length)];
      }
      this.fear = Math.max(0, this.fear - 5);
      this.sound.playPickup();
      const omenLabel: Record<string, string> = { NONE: 'trời yên, sông lặng', SUONG: 'SƯƠNG MÙ — sương trắng xóa bờ sông', TRANG_MAU: 'TRĂNG MÁU — chúng kéo lên đông gấp bội', TRIEU_CUONG: 'TRIỀU CƯỜNG — nước tràn vô tới sân', GIONG: 'GIÔNG SÉT — sấm sét đầy trời', KHONG_TRANG: 'KHÔNG TRĂNG — tối đen như mực', TRANG_RAM: 'TRĂNG RẰM — sáng vằng vặc, núp bụi cũng không qua mắt tụi nó' };
      const storm = this.weather.stormSoon ? ' Đài còn rè rè báo sắp có giông, cò bay về tổ dáo dác.' : this.weather.intensity > 0.3 ? ' Đài báo mưa lớn đang đổ ngoài sông.' : ' Đài báo mai trời yên, gió chướng nhẹ.';
      this.ui.showNoteCard('Đài phát thanh làng', 'Đài rè rè một lúc rồi rõ tiếng: đêm nay ' + (omenLabel[this.nightOmens.foreEvent ?? 'NONE'] ?? 'trời yên, sông lặng') + '.' + storm, true, 1, 1, 'Nghe đài');
      this.particles.spawnFloatingText('Nghe đài dự báo: biết điềm đêm nay, bớt 5 sợ', this.player.x, this.player.y - 70, '#a8d8f0', 11);
      return true;
    }
    // Bấm O đổi ưu tiên: lẻ thì nhường cho đồ gần (đống nguyên liệu, lờ, tổ, mộ) ở tryVillageInteract trước, nếu có đồ gần
    if (
      this.promptCycle % 2 === 1 &&
      (this.village.nearestNode(this.player.x, this.player.y, 52, (n) => this.nodeUsable(n)) ||
        this.gear.some((g) => Math.hypot(g.x - this.player.x, g.y - this.player.y) < 44) ||
        this.nests.some((n) => !n.looted && Math.hypot(n.x - this.player.x, n.y - this.player.y) < 46) ||
        this.tombs.some((t) => t.tendedDay !== this.nightNumber && Math.hypot(t.x - this.player.x, t.y - this.player.y) < 50))
    )
      return false;
    // Vong 18 — dot phao xua ma dem: choang 3 giay + hat vang Nguoi Chim trong 500, bot 10 so
    if (this.dayCycle.isNight && this.firecrackers > 0 && this.zombies.some((z) => !z.isDead && Math.hypot(z.x - this.player.x, z.y - this.player.y) < 500)) {
      this.firecrackers--;
      this.fear = Math.max(0, this.fear - 10);
      this.sound.playExplosion();
      this.particles.spawnExplosion(this.player.x, this.player.y - 30, 90);
      this.particles.spawnSparks(this.player.x, this.player.y - 30, 14);
      let n = 0;
      for (const z of this.zombies) {
        if (z.isDead || Math.hypot(z.x - this.player.x, z.y - this.player.y) >= 500) continue;
        z.stunTimer = Math.max(z.stunTimer, 3);
        z.applyKnockback(Math.atan2(z.y - this.player.y, z.x - this.player.x), 260);
        n++;
      }
      this.addShake(5, 0.4);
      this.particles.spawnFloatingText(`Đùng! Pháo nổ vang trời — ${n} Người Chìm choáng váng bật ngửa ra (còn ${this.firecrackers} pháo)`, this.player.x, this.player.y - 70, '#ffb04a', 12);
      return true;
    }
    const poi = delta.findInteractable(this.player.x, this.player.y, 80);
    if (!poi) return false;
    const say = (text: string, color = '#fff4b0') => this.particles.spawnFloatingText(text, poi.x, poi.y - 44, color, 13);

    switch (poi.kind) {
      case 'BENCH': {
        const next = this.nextInfusion();
        const weapon = this.player.activeWeapon;
        if (!next) {
          say('Phải có ống phun dầu, súng sét hoặc M79 mới ghép được', '#f87171');
        } else if (this.player.cash < 80) {
          say('Thiếu tiền, cần $80', '#f87171');
        } else if (weapon.config.type === WeaponType.FLAMETHROWER || weapon.config.type === WeaponType.TESLA_CANNON) {
          say('Cây này ghép rồi', '#f87171');
        } else {
          this.player.cash -= 80;
          weapon.infusion = next;
          say(`${weapon.config.name} + ${this.infusionLabel(next)}`, next === 'FIRE' ? '#ffb84d' : next === 'SHOCK' ? '#bde8ff' : '#e8d6a0');
          this.sound.playPickup();
        }
        break;
      }
      case 'SKIFF':
        poi.done = true;
        this.hasSkiff = true;
        say('Có xuồng rồi! Lạch sâu hết cản đường', '#bde8ff');
        this.sound.playPickup();
        break;
      case 'GAUGE': {
        const pct = Math.round(delta.tide * 100);
        if (Math.abs(delta.tide * 100 - 73) > 1.5) {
          say(`Vạch nước: ${pct}`, '#7fb8a8');
          return true;
        }
        poi.done = true;
        const rail = this.player.weapons[6];
        rail.isUnlocked = true;
        rail.reserveAmmo += 16;
        this.player.cash += 150;
        say('Nắp hộp sắt bật mở!', '#ffd27a');
        this.sound.playPickup();
        break;
      }
      case 'NOTE':
        poi.done = true;
        break;
      case 'CACHE':
        poi.done = true;
        this.player.cash += 90;
        this.spawner.rollDrop(
          poi.x,
          poi.y + 26,
          {
            shotgun: this.player.weapons[1].isUnlocked,
            rifle: this.player.weapons[2].isUnlocked,
            grenade: this.player.weapons[3].isUnlocked,
          },
          true
        );
        say('+$90');
        this.sound.playPickup();
        break;
      case 'BOAT': {
        poi.done = true;
        const tesla = this.player.weapons[5];
        tesla.isUnlocked = true;
        tesla.reserveAmmo += 36;
        say('LẤY ĐƯỢC SÚNG SÉT!', '#bde8ff');
        this.sound.playTeslaZap();
        this.tryUnlockAchievement('TESLA_SHOCK');
        break;
      }
      case 'SHRINE':
        if (poi.done && !this.dayCycle.isNight) {
          this.startTalisman();
          break;
        }
        if (poi.done) {
          this.ringBell(poi.x, poi.y);
          break;
        }
        poi.done = true;
        this.player.maxHealth += 25;
        this.player.health = this.player.maxHealth;
        say('+25 MÁU TỐI ĐA', '#ffd27a');
        this.sound.playPickup();
        break;
      case 'SURVIVOR': {
        poi.done = true;
        const home =
          poi.role === 'HEALER'
            ? { x: delta.village.x - 150, y: delta.village.y - 20 }
            : poi.role === 'FISHER'
              ? { x: delta.village.x, y: delta.village.y + 90 }
              : { x: delta.village.x + 150, y: delta.village.y - 20 };
        say(`${poi.name} về làng!`, '#9fe8a8');
        poi.x = home.x;
        poi.y = home.y;
        this.sound.playPickup();
        break;
      }
      case 'LANTERN': {
        const cost = this.lanternCost();
        if (this.player.cash < cost) {
          say(`Cần $${cost} mua dầu đèn`, '#f87171');
          return true;
        }
        this.player.cash -= cost;
        poi.done = true;
        this.rebuildLightPoints();
        this.lighting.addFlash(poi.x, poi.y - 30, 160);
        say('Đèn đã thắp', '#ffb84d');
        break;
      }
    }
    // Reusable spots (the bench) only show their page the first time
    if (poi.page && (poi.kind !== 'BENCH' || !this.meta.data.journal.includes(poi.page))) this.discoverPage(poi.page);
    this.syncAllUI();
    return true;
  }

  /** Elements the player can fuse right now: you need a weapon of that element in hand. */
  private availableInfusions(): Infusion[] {
    const w = this.player.weapons;
    const out: Infusion[] = [];
    if (w[4].isUnlocked) out.push('FIRE');
    if (w[5].isUnlocked) out.push('SHOCK');
    if (w[3].isUnlocked) out.push('BLAST');
    return out;
  }

  /** Next infusion the bench would apply to the active weapon (cycles; null when nothing is available) */
  private nextInfusion(): Infusion | null {
    const opts = this.availableInfusions();
    if (opts.length === 0) return null;
    const cur = this.player.activeWeapon.infusion;
    const i = cur ? opts.indexOf(cur) : -1;
    return opts[(i + 1) % opts.length];
  }

  private infusionLabel(k: Infusion): string {
    return k === 'FIRE' ? 'LỬA' : k === 'SHOCK' ? 'SÉT' : 'NỔ';
  }

  private deltaPrompt(poi: DeltaPoi): string {
    switch (poi.kind) {
      case 'GAUGE':
        return 'E: XEM VẠCH NƯỚC';
      case 'SKIFF':
        return 'E: LẬT XUỒNG';
      case 'BENCH': {
        const next = this.nextInfusion();
        return next ? `E: GHÉP ${this.infusionLabel(next)} $80` : 'CHƯA CÓ SÚNG ĐỂ GHÉP';
      }
      case 'NOTE':
        return 'E: ĐỌC';
      case 'CACHE':
        return 'E: ĐÀO RƯƠNG';
      case 'BOAT':
        return 'E: LỤC GHE';
      case 'SHRINE':
        return poi.done ? (this.dayCycle.isNight ? (!this.bellRung ? 'E: ĐÁNH CHUÔNG' : 'Chuông miếu (mỗi đêm một lần)') : this.talismanDay === this.nightNumber ? 'Mai vẽ bùa tiếp' : 'E: VẼ BÙA ($15)') : 'E: THẮP NHANG';
      case 'SURVIVOR':
        return 'E: CỨU NGƯỜI';
      case 'LANTERN':
        return `E: THẮP ĐÈN $${this.lanternCost()}`;
    }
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
      if (this.state === GameState.PLAYING && this.terrain.delta) {
        if (!this.dayCycle.isNight) this.skipToDusk();
      } else if (this.state === GameState.PLAYING && this.spawner.isIntermission) {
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
    this.endless = mapId === 'BEN_DAU_NGUON' && !!(document.getElementById('endlessToggle') as HTMLInputElement | null)?.checked;
    this.season = 'KHO';
    this.state = GameState.PLAYING;
    this.hasBuffalo = false;
    this.buffaloJob = null;
    this.buffaloPlowedDay = -1;
    this.buffaloPlowedCount = 0;
    this.buffaloRoof = null;
    this.calf = new Buffalo();
    this.hasCalf = false;
    this.calfAge = 0;
    this.buffaloDays = 0;
    this.miniBase = null;
    this.compostDay = -1;
    this.eelTubes = [];
    this.bigMap = false;
    this.lionNight = -1;
    this.lionTippedNight = -1;
    this.lionPos = null;
    this.scrapBoat = null;
    this.scrapSoldDay = -1;
    this.scrapSold = 0;
    this.produceBoat = null;
    this.produceSoldDay = -1;
    this.warnBarkT = 0;
    this.dryFireT = 0;
    this.fpsCounter.reset();
    this.cinemaT = 0;
    this.nightOmens.reset();
    if (isRiverMap(mapId)) {
      const chapter = RIVER_MAPS.indexOf(mapId) + 1;
      if (this.endless)
        this.ui.showChapterCard('MÙA NƯỚC ĐEN · VÔ TẬN', 'VÔ TẬN · ' + getMapMeta(mapId).name.toUpperCase(), 'Đêm nối đêm, sông không chịu sáng — ráng giữ làng.');
      else
        this.ui.showChapterCard('MÙA NƯỚC ĐEN', 'CHƯƠNG ' + chapter + ' · ' + getMapMeta(mapId).name.toUpperCase(), 'Ba đêm giữ làng — ngày nước ròng đi dò, đêm nước dâng giữ nhà.');
    }
    this.frogSpawnT = 0;
    this.raft = null;
    this.snailsCaught = 0;
    this.khaiHaUntil = -1;
    this.stormDay = -1;
    this.stormSheltered = false;
    this.stormActive = false;
    this.sunkSpots = [];
    this.driftwood = [];
    this.sunkDay = -1;
    this.sunkFound = 0;
    this.mudflatDay = -1;
    this.goldBeachDay = -1;
    this.sunkCap = 4;
    this.pearlFed = 0;
    this.castNetDay = -1;
    this.castNetFx = null;
    this.dikes = new Set();
    this.dikeBroken = new Set();
    this.leakyHouses = new Set();
    this.sickHouses = new Set();
    this.sickDay = -1;
    this.waterDay = -1;
    this.nightMarketNight = -1;
    this.morningFairDay = -1;
    this.ferryTrip = null;
    this.ferryTripDay = -1;
    this.ferryDamaged = false;
    this.forgeMadeDay = -1;
    this.forgeMade = 0;
    this.silverAmmo = 0;
    this.starShards = [];
    this.starHeld = 0;
    this.mirrorSpot = null;
    this.mirrorNight = -1;
    this.mirrorBonusDay = -1;
    this.starTrade = 0;
    this.fullMoonLanterns = 0;
    this.fullMoonDay = -1;
    this.medBoostNight = -1;
    this.medUsedDay = -1;
    this.ghostLanternDoors = [];
    this.moonShadow = null;
    this.moonShadowLured = false;
    this.nightOmens.bountiful = false;
    this.locRainT = 0;
    this.meritReady = false;
    this.promptCycle = 0;
    this.promptNearbyCount = 0;
    this.marks = [];
    this.rainbowFoot = null;
    this.hail = false;
    this.turtleNest = null;
    this.rainJar = null;
    this.dolphin = null;
    this.stunFish = [];
    this.fishRain = false;
    this.quicksand = [];
    this.sinkT = 0;
    this.sharp = false;
    this.dienDien = [];
    this.banTrees = [];
    this.lilies = [];
    this.graves = [];
    this.kiln = null;
    this.brickKiln = null;
    this.bricks = 0;
    this.brickHouses = new Set();
    this.herbGarden = null;
    this.mamJar = null;
    this.saltField = null;
    this.saltPiles = 0;
    this.salt = 0;
    this.mamSalted = false;
    this.mulberry = null;
    this.silkBasket = null;
    this.silkLeaves = 0;
    this.silkShirt = false;
    this.dikePost = null;
    this.villageDike = 0;
    this.villageDikeBuilt = false;
    this.sandbarSpots = [];
    this.sandbarDay = -1;
    this.mangoTree = null;
    this.papaya = null;
    this.bananaBush = null;
    this.bananaLeaves = 0;
    this.soDuaTree = null;
    this.soDua = 0;
    this.sugarcane = null;
    this.mia = 0;
    this.betel = null;
    this.betelSets = 0;
    this.betelGiftDay = -1;
    this.granny = null;
    this.sweetPotato = null;
    this.potatoes = 0;
    this.turmeric = null;
    this.turmericRoots = 0;
    this.durian = null;
    this.jackfruit = null;
    this.rambutan = null;
    this.pandan = null;
    this.pandanLeaves = 0;
    this.tugRope = null;
    this.cockRing = null;
    this.tuSac = null;
    this.oAnQuan = null;
    this.horseChess = null;
    this.chili = null;
    this.chiliPods = 0;
    this.gac = null;
    this.gacPods = 0;
    this.gourd = null;
    this.bauPods = 0;
    this.starfruit = null;
    this.starfruitPods = 0;
    this.hogPlum = null;
    this.hogPlumPods = 0;
    this.tamarind = null;
    this.tamarindPods = 0;
    this.bitterHerb = null;
    this.bitterLeaves = 0;
    this.ramie = null;
    this.ramieLeaves = 0;
    this.lemongrass = null;
    this.lemongrassStalks = 0;
    this.crabHerb = null;
    this.crabHerbLeaves = 0;
    this.starApple = null;
    this.longan = null;
    this.granary = null;
    this.herbs = 0;
    this.lotusPond = null;
    this.lotusPond = null;
    this.nipa = [];
    this.nipaLeaves = 0;
    this.nipaRoofed = new Set();
    this.lotusPods = 0;
    this.riceCart = null;
    this.cartTripDay = -1;
    this.cartTripCount = 0;
    this.carpDay = -1;
    this.carpCount = 0;
    this.taoBlessNight = -1;
    this.taoDoneDay = -1;
    this.kiteSpot = null;
    this.kiteReadDay = -1;
    this.hatWeave = null;
    this.hatWeave = null;
    this.baskets = 0;
    this.firecrackers = 0;
    this.wearingHat = false;
    this.wildHive = null;
    this.hiveHoney = 0;
    this.hiveSmokedDay = -1;
    this.visitDay = -1;
    this.casings = 0;
    this.foxT = 0;
    this.banPicked.clear();
    this.locusts = null;
    this.snails = [];
    this.lenSnails = [];
    this.lenSnailT = 0;
    this.ocLen = 0;
    this.mushrooms = [];
    this.sty = null;
    this.cashAtDusk = 0;
    this.fishRack = null;
    this.teachDay = -1;
    this.mangrove = null;
    this.pigeonCoop = null;
    this.henCoop = null;
    this.coconutPalm = null;
    this.swallowNest = null;
    this.hammock = null;
    this.swing = null;
    this.haystacks = [];
    this.liftNets = [];
    this.riverNet = null;
    this.fishTrap = null;
    this.riverNet = null;
    this.fishTrap = null;
    this.mudTraps = [];
    this.salvage = [];
    this.cafe = null;
    this.coffeeT = 0;
    this.weather.gust = 0;
    this.onTower = null;
    this.well = null;
    this.wellCovered = false;
    this.altar = null;
    this.temple = null;
    this.bridgeFund = 0;
    this.bridgeSite = null;
    this.bridgeSpan = null;
    this.bridgeBuilt = false;
    this.bridgeWear = 0;
    this.fisherman = null;
    this.healer = null;
    this.baitUntil = -1;
    this.baitWeek = -1;
    this.calmNight = -1;
    this.offeredNight = -1;
    this.alarmT = 0;
    this.drumNight = -1;
    this.chessDay = -1;
    this.leeches = 0;
    this.feastNight = -1;
    this.ghostKingNight = -1;
    this.ghostKingId = -1;
    this.crows = [];
    this.lurkers = [];
    this.paradeNight = -1;
    this.shoal = null;
    this.ongDia = null;
    this.sparrows = null;
    this.rattan = false;
    this.liquorT = 0;
    this.kit = new Set();
    this.stranded = null;
    this.weddingDay = 1 + Math.floor(Math.random() * 3);
    this.weddingGiftNight = -1;
    this.operaDay = this.weddingDay + 1 + Math.floor(Math.random() * 2);
    this.stage = null;
    this.operaNight = -1;
    this.puppetNight = -1;
    this.puppetWatchedNight = -1;
    this.operaWatchedNight = -1;
    this.songBoat = null;
    this.songHeardNight = -1;
    this.cheerNight = -1;
    this.raceBetNight = -1;
    this.raceWon = false;
    this.raceStart = null;
    this.cakeSeller = null;
    this.cakesHeld = 0;
    this.cakeStale = false;
    this.cheVendor = null;
    this.keoVendor = null;
    this.keoBoughtNight = -1;
    this.cheBoughtNight = -1;
    this.clams = [];
    this.bombs = [];
    this.figs = [];
    this.bottle = null;
    this.frogs = [];
    this.prawns = [];
    this.prawnT = 0;
    this.prawnBarkDay = -1;
    this.snakes = [];
    this.snakeT = 0;
    this.snakeBarkDay = -1;
    this.tomCang = 0;
    this.crickets = [];
    this.cricketT = 0;
    this.cricketsCaught = 0;
    this.cricketFightDay = -1;
    this.squids = [];
    this.squidLitDay = -1;
    this.crabs = [];
    this.crabSpawnT = 0;
    this.mudPrintT = 0;
    this.turtle = null;
    this.turtleDone = false;
    this.lotus = [];
    this.lettersRead = 0;
    this.procession = null;
    this.lucky = false;
    this.luckDay = -1;
    this.skyLanterns = [];
    this.packWarn = [];
    this.alarmNight = -1;
    this.meteors.reset();
    this.rats = [];
    this.fieldRats = [];
    this.cat = null;
    this.maXo = [];
    this.crocs = [];
    this.crocTeethGiven = false;
    this.ghostBoat = null;
    this.radioSpot = null;
    this.radioDay = -1;
    this.dinh = null;
    this.dinhLv = 0;
    this.dinhSaveNight = -1;
    this.mapPieces = 0;
    this.treasure = null;
    this.blackBoat = null;
    this.militia = null;
    this.dare = null;
    this.teller = null;
    this.tellerDay = -1;
    this.nightOmens.foreEvent = null;
    this.foreFolk = null;
    this.storyDay = -1;
    this.buffalo.riding = false;
    this.hornetNests = [];
    this.swarms = [];
    this.maLai = [];
    this.wisps.reset();
    this.torches.reset();
    this.tallGrass = null;
    this.heat = 0;
    this.maNang = null;
    this.spout.reset();
    this.monkeyBridges = [];
    this.diary.reset();
    this.crafts.clear();
    this.kids = [];
    this.lostKid = null;
    this.wanderer = null;
    this.wandererDay = -1;
    this.hoMay = null;
    this.wrecks = [];
    this.critters = [];
    this.banyans = [];
    this.ferryT = 0;
    this.deeds = 0;
    this.pantry = { CA: 0, GAO: 0, TRUNG: 0, RAU: 0 };
    this.rauMuong = [];
    this.storks = [];
    this.people = [];
    this.doors = [];
    this.festivalNight = 1 + Math.floor(Math.random() * 2);
    this.scholar = null;
    this.scrollsHeld = 0;
    this.prayerNight = -1;
    this.starPriestess = null;
    this.starBlessNight = -1;
    this.festivalKind = (['RAM', 'GIO', 'CHO_HOA', 'TRUNG_THU', 'TET'] as const)[Math.floor(Math.random() * 5)];
    this.festival = 'NONE';
    this.floodChecked = 0;
    this.floodedHouses.clear();
    this.houseFire.clear();
    this.bucket = false;
    this.ducks = [];
    this.pen = null;
    this.requests = [];
    this.meleeOwned = new Set(['DAO_RUA']);
    this.meleeEquip = 'DAO_RUA';
    this.meleeFire = false;
    this.meleeLv = { DAO_RUA: 0, MA_TAU: 0, GIAO: 0, BUA: 0, LIEM: 0, GAY: 0 };
    this.folkShots = [];
    this.folkSeen = [];
    this.folkFlood = 0;
    this.folkRootT = 0;
    this.character = this.endless ? new Character() : null;
    if (this.character) this.character.points += this.meta.data.upgrades.pointRank * 2;
    this.terrain.generateMap(mapId);
    // The world can change size between maps: rebuild everything that is laid out over it
    if (this.chemistry.worldWidth !== this.terrain.worldWidth || this.chemistry.worldHeight !== this.terrain.worldHeight) {
      this.chemistry = new ChemistryGrid(this.terrain.worldWidth, this.terrain.worldHeight);
      this.flowField = new FlowField(this.terrain.worldWidth, this.terrain.worldHeight);
      this.zombieGrid = new SpatialGrid<Zombie>(this.terrain.worldWidth, this.terrain.worldHeight, 100);
    }
    this.chemistry.initBiomeSurfaces(mapId);
    this.rebuildParallaxFlora();
    this.glCompositor.clearEffects();
    if (this.terrain.delta) this.lighting.clearWeather();
    else this.lighting.initWeather(getMapMeta(mapId).weather);
    this.weather.reset();
    this.ultFx.clear();
    this.flowField.markDirty();

    const startX = this.terrain.delta ? this.terrain.delta.village.x : this.terrain.worldWidth / 2;
    const startY = this.terrain.delta ? this.terrain.delta.village.y + 40 : this.terrain.worldHeight / 2;
    this.player = new Player(startX, startY, this.meta.data, opId);
    this.camera.snapTo(startX, startY);

    this.zombies = [];
    this.bullets = [];
    this.acidProjectiles = [];
    this.particles = new ParticleSystem(this.terrain.worldWidth, this.terrain.worldHeight);
    this.spawner = new WaveSpawner(this.terrain.worldWidth, this.terrain.worldHeight, this.difficulty);
    this.nightNumber = 0;
    this.scars = 0;
    this.hasSkiff = false;
    this.raftT = 0;
    this.village.reset();
    this.fireflyLights = [];
    this.fireflySpots = [];
    this.fireflies = 0;
    this.fireflyJars = 0;
    this.firesideDay = -1;
    this.locInJar = 0;
    this.locJarDay = -1;
    this.locFedDay = -1;
    this.roInJar = 0;
    this.roJarDay = -1;
    this.roFedDay = -1;
    this.roLoose = [];
    this.roEscapeT = 0;
    this.couplets = 0;
    this.coupletDoors = [];
    this.charmKillCount = 0;
    this.fishing.reset();
    this.drifts = [];
    this.driftTimer = 8;
    this.wildlife.clear();
    this.particles.casingSinks = null;
    this.particles.riverBlood = false;
    Zombie.chapterSkin = 'NONE';
    this.fear = 0;
    this.ghosts = [];
    this.coconuts = [];
    this.serpent = null;
    this.gear = [];
    this.coconuts = [];
    this.serpent = null;
    this.caOngNight = -1;
    this.caOngDoneDay = -1;
    this.gear = [];
    this.jarT = 0;
    this.bellRung = false;
    this.bellT = 0;
    this.paddies = [];
    this.stranger = null;
    this.maDa = 0;
    this.maDaT = 8;
    this.hunger = 100;
    this.hungerWarned = false;
    this.boats = [];
    this.boatT = 6;
    this.flood = null;
    this.floodDone = false;
    this.puddles = [];
    this.tombs = [];
    this.blessedNight = -1;
    this.sluices = [];
    this.resolve = 'NONE';
    this.market = [];
    this.morningFish = [];
    this.floodAt = 0.28 + Math.random() * 0.12;
    this.palmNuts.clear();
    this.vow = null;
    this.vowHpTaken = 0;
    this.nightOmens.event = 'NONE';
    this.nightOmens.lastEvent = 'NONE';
    this.pendingStory = null;
    this.blackWaterTick = 0;
    this.hordeAdaptation = 'NONE';
    this.nightKills = { FIRE: 0, SHOCK: 0, BLAST: 0, LEAD: 0 };
    this.lastHitBy = 'không rõ';
    const delta = this.terrain.delta;
    if (delta) {
      this.dayCycle = new DayCycle(240, 0.06);
      this.prevDayTime = this.dayCycle.time01;
      delta.setTime(this.dayCycle.time01);
      this.chemistry.applyTide((x, y) => delta.depthAt(x, y));
      this.tideSyncTimer = 0;
      this.spawner.nightMode = true;
      const seed = [...delta.layout.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
      this.village.generate(delta, seed, (x, y) => this.placeFree(x, y, 30));
      this.dog.placeAt(delta.village.x, delta.village.y + 40);
      // what earlier runs left you (lab upgrades): materials, a stocked pantry, a dog that already knows you
      const up = this.meta.data.upgrades;
      this.village.res.TRE += up.resRank;
      this.village.res.DAU += Math.ceil(up.resRank / 2);
      this.pantry.GAO += up.foodRank;
      this.pantry.CA += Math.floor(up.foodRank / 2);
      this.dog.bond = Math.min(10, 2 + up.dogRank);
      for (let k = 0; k < 60; k++) {
        const a = Math.random() * Math.PI * 2;
        const bx = delta.village.x + Math.cos(a) * (220 + k * 6);
        const by = delta.village.y + Math.sin(a) * (160 + k * 4);
        if (delta.depthAt(bx, by) > 0 || delta.inHouse(bx, by, 40)) continue;
        this.buffalo.place(bx, by);
        this.hasBuffalo = true;
        break;
      }
      for (let k = 0; k < 4000 && this.crocs.length < 3; k++) {
        const cx = 200 + Math.random() * (delta.worldW - 400);
        const cy = 200 + Math.random() * (delta.worldH - 400);
        const dep = delta.depthAt(cx, cy);
        if (dep < 0.02 || dep > 0.1) continue;
        if (Math.hypot(cx - delta.village.x, cy - delta.village.y) < 900) continue;
        if (this.crocs.some((c) => Math.hypot(c.x - cx, c.y - cy) < 900)) continue;
        this.crocs.push(new Croc(cx, cy));
      }
      for (let k = 0; k < 4000 && this.rauMuong.length < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 250 + Math.random() * 900;
        const lx = delta.village.x + Math.cos(a) * r;
        const ly = delta.village.y + Math.sin(a) * r * 0.8;
        const dep = delta.depthAt(lx, ly);
        if (dep < 0.01 || dep > 0.05) continue;
        if (this.rauMuong.some((l) => Math.hypot(l.x - lx, l.y - ly) < 350)) continue;
        this.rauMuong.push({ x: lx, y: ly, day: -1 });
      }
      // Vong 15 — be rau muong noi tren song: be tre troi tren me nuoc gan lang
      for (let k = 0; k < 4000 && !this.raft; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 200 + Math.random() * 400;
        const rx = delta.village.x + Math.cos(a) * r;
        const ry = delta.village.y + Math.sin(a) * r * 0.8;
        const dep = delta.depthAt(rx, ry);
        if (dep < 0.04 || dep > 0.12) continue;
        if (delta.inHouse(rx, ry, 100)) continue;
        this.raft = { x: rx, y: ry, day: -1 };
      }
      for (let k = 0; k < 4000 && this.lotus.length < 4; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 300 + Math.random() * 900;
        const lx = delta.village.x + Math.cos(a) * r;
        const ly = delta.village.y + Math.sin(a) * r * 0.8;
        const dep = delta.depthAt(lx, ly);
        if (dep < 0.015 || dep > 0.07) continue;
        if (this.lotus.some((l) => Math.hypot(l.x - lx, l.y - ly) < 400)) continue;
        this.lotus.push({ x: lx, y: ly, day: -1 });
      }
      for (let k = 0; k < 3000 && this.figs.length < 3; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 260 + Math.random() * 500;
        const fx = delta.village.x + Math.cos(a) * r;
        const fy = delta.village.y + Math.sin(a) * r * 0.8;
        if (delta.depthAt(fx, fy) > 0 || delta.inHouse(fx, fy, 80) || delta.onPath(fx, fy, 40)) continue;
        if (this.figs.some((f) => Math.hypot(f.x - fx, f.y - fy) < 300)) continue;
        this.figs.push({ x: fx, y: fy, day: -1 });
      }
      for (let k = 0; k < 3000 && this.bombs.length < 3; k++) {
        const bx = 300 + Math.random() * (delta.worldW - 600);
        const by = 300 + Math.random() * (delta.worldH - 600);
        if (delta.depthAt(bx, by) > 0 || delta.inHouse(bx, by, 60) || Math.hypot(bx - delta.village.x, by - delta.village.y) < 500) continue;
        if (this.bombs.some((b) => Math.hypot(b.x - bx, b.y - by) < 700)) continue;
        this.bombs.push({ x: bx, y: by });
      }
      for (let k = 0; k < 60 && !this.ongDia; k++) {
        const a = k * 0.7 + 5.6;
        const ox = delta.village.x + Math.cos(a) * (150 + k * 3);
        const oy = delta.village.y + Math.sin(a) * (110 + k * 2);
        if (delta.depthAt(ox, oy) > 0 || delta.inHouse(ox, oy, 40)) continue;
        this.ongDia = { x: ox, y: oy };
      }
      for (let k = 0; k < 60 && !this.altar; k++) {
        const a = k * 1.1 + 4.2;
        const ax = delta.village.x + Math.cos(a) * (110 + k * 3);
        const ay = delta.village.y + Math.sin(a) * (80 + k * 2);
        if (delta.depthAt(ax, ay) > 0 || delta.inHouse(ax, ay, 50)) continue;
        this.altar = { x: ax, y: ay };
      }
      for (let k = 0; k < 60 && !this.well; k++) {
        const a = k * 1.3 + 2.4;
        const wx = delta.village.x + Math.cos(a) * (120 + k * 3);
        const wy = delta.village.y + Math.sin(a) * (90 + k * 2);
        if (delta.depthAt(wx, wy) > 0 || delta.inHouse(wx, wy, 50)) continue;
        this.well = { x: wx, y: wy, cd: 0, level: 1 };
      }
      if (this.well) this.rainJar = { x: this.well.x + 56, y: this.well.y + 6, fill: 0.5 };
      for (let k = 0; k < 60 && !this.militia; k++) {
        const a = k * 0.9 + 0.4;
        const mx = delta.village.x + Math.cos(a) * (90 + k * 3);
        const my = delta.village.y + Math.sin(a) * (70 + k * 2);
        if (delta.depthAt(mx, my) > 0 || delta.inHouse(mx, my, 40)) continue;
        this.militia = { x: mx, y: my, postX: mx, postY: my, hired: false, hp: 100, cd: 0, face: 1, shotT: 0 };
      }
      for (let k = 0; k < 80 && !this.dinh; k++) {
        const a = k * 0.62 + 1.2;
        const dx = delta.village.x + Math.cos(a) * (240 + k * 5);
        const dy = delta.village.y + Math.sin(a) * (170 + k * 4);
        if (delta.depthAt(dx, dy) > 0 || delta.depthAt(dx - 80, dy) > 0 || delta.depthAt(dx + 80, dy) > 0 || delta.inHouse(dx, dy, 110) || delta.inHouse(dx, dy - 60, 110)) continue;
        this.dinh = { x: dx, y: dy };
      }
      if (this.dinh) this.radioSpot = this.drySpotNear(this.dinh.x + 130, this.dinh.y + 30, this.dinh.x, this.dinh.y);
      if (this.dinh) this.dikePost = this.drySpotNear(this.dinh.x - 150, this.dinh.y + 40, this.dinh.x, this.dinh.y);
      for (let k = 0; k < 40 && !this.teller; k++) {
        const a = k * 0.8;
        const tx = delta.village.x + Math.cos(a) * (130 + k * 4);
        const ty = delta.village.y + Math.sin(a) * (90 + k * 3);
        if (delta.depthAt(tx, ty) > 0 || delta.inHouse(tx, ty, 50)) continue;
        this.teller = { x: tx, y: ty };
      }
      for (let k = 0; k < 4000 && this.dienDien.length < 5; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 300 + Math.random() * 1200;
        const x = delta.village.x + Math.cos(a) * r;
        const y = delta.village.y + Math.sin(a) * r * 0.8;
        const e = delta.elevationAt(x, y);
        if (e < 0.5 || e > 0.56 || delta.inHouse(x, y, 130) || delta.inHouse(x, y + 120, 60) || delta.onPath(x, y, 20)) continue;
        if (this.dienDien.some((q) => Math.hypot(q.x - x, q.y - y) < 300)) continue;
        this.dienDien.push({ x, y, day: -1 });
      }
      for (let k = 0; k < 400 && this.lilies.length < 5; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 200 + Math.random() * 500;
        const lx = delta.village.x + Math.cos(a) * r;
        const ly = delta.village.y + Math.sin(a) * r * 0.8;
        if (delta.depthAt(lx, ly) < 0.12) continue;
        if (this.lilies.some((q) => Math.hypot(q.x - lx, q.y - ly) < 200)) continue;
        this.lilies.push({ x: lx, y: ly, taken: false });
      }
      for (let k = 0; k < 3000 && this.quicksand.length < 4; k++) {
        const x = 150 + Math.random() * (delta.worldW - 300);
        const y = 150 + Math.random() * (delta.worldH - 300);
        const e = delta.elevationAt(x, y);
        if (e > 0.48 || e < 0.4 || Math.hypot(x - delta.village.x, y - delta.village.y) < 500) continue;
        if (this.quicksand.some((q) => Math.hypot(q.x - x, q.y - y) < 400)) continue;
        this.quicksand.push({ x, y, r: 36 + Math.random() * 20 });
      }
      for (let k = 0; k < 4000 && this.liftNets.length < 2; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 300 + Math.random() * 2400;
        const x = delta.village.x + Math.cos(a) * r;
        const y = delta.village.y + Math.sin(a) * r * 0.8;
        if (x < 100 || y < 100 || x > delta.worldW - 100 || y > delta.worldH - 100) continue;
        if (delta.depthAt(x, y) > 0 || delta.elevationAt(x, y) < 0.5 || delta.inHouse(x, y, 60) || delta.onPath(x, y, 20)) continue;
        const dir = delta.depthAt(x + 70, y) > 0.025 ? 1 : delta.depthAt(x - 70, y) > 0.025 ? -1 : 0;
        if (!dir || this.liftNets.some((n) => Math.hypot(n.x - x, n.y - y) < 500)) continue;
        if (delta.pois.some((q) => Math.hypot(q.x - x, q.y - y) < 200)) continue;
        if (delta.layout.boardwalks.some((b) => x > b.x - 120 && x < b.x + b.w + 120 && y > b.y - 120 && y < b.y + b.h + 120)) continue;
        this.liftNets.push({ x, y, dir, down: false, t: 0 });
      }
      for (let k = 0; k < 300 && !this.temple; k++) {
        const a = k * 2.1 + 2.8;
        const tx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const ty = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(tx, ty) > 0 || delta.inHouse(tx, ty, 130) || delta.inHouse(tx, ty + 120, 60) || delta.onPath(tx, ty, 20)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - tx, o.y - ty) < 100)) continue;
        this.temple = { x: tx, y: ty };
      }
      for (let k = 0; k < 400 && !this.bridgeSite; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = 200 + Math.random() * 500;
        const bx = delta.village.x + Math.cos(a) * r;
        const by = delta.village.y + Math.sin(a) * r * 0.8;
        if (delta.depthAt(bx, by) > 0.02 || delta.inHouse(bx, by, 130) || delta.inHouse(bx, by + 120, 60) || delta.onPath(bx, by, 20)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - bx, o.y - by) < 100)) continue;
        const span = this.findBridgeSpan(bx, by);
        if (!span) continue;
        const len = Math.hypot(span.x1 - span.x0, span.y1 - span.y0);
        if (len < 60 || len > 380) continue;
        this.bridgeSite = { x: bx, y: by };
        this.bridgeSpan = span;
      }
      {
        const pier = delta.layout.boardwalks[0];
        if (pier) this.fisherman = { x: pier.x + pier.w / 2, y: pier.y + pier.h - 12, state: 'OLD' };
      }
      const taken: ({ x: number; y: number } | null)[] = [this.well, this.altar, this.ongDia, this.militia, this.dinh, this.teller, this.temple, this.rainJar];
      for (let k = 0; k < 300 && !this.hammock; k++) {
        const a = k * 1.7 + 4.1;
        const hx = delta.village.x + Math.cos(a) * (140 + k * 2.5);
        const hy = delta.village.y + Math.sin(a) * (100 + k * 1.8);
        if (delta.depthAt(hx, hy) > 0 || delta.inHouse(hx, hy, 130) || delta.inHouse(hx, hy + 120, 60) || delta.onPath(hx, hy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - hx, o.y - hy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - hx, o.y - hy) < 100)) continue;
        this.hammock = { x: hx, y: hy, day: -1 };
      }
      taken.push(this.hammock);
      for (let k = 0; k < 300 && !this.swing; k++) {
        const a = k * 2.1 + 5.3;
        const sx = delta.village.x + Math.cos(a) * (110 + k * 2.5);
        const sy = delta.village.y + Math.sin(a) * (80 + k * 1.8);
        if (delta.depthAt(sx, sy) > 0 || delta.inHouse(sx, sy, 130) || delta.inHouse(sx, sy + 120, 60) || delta.onPath(sx, sy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - sx, o.y - sy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - sx, o.y - sy) < 100)) continue;
        this.swing = { x: sx, y: sy, day: -1 };
      }
      taken.push(this.swing);
      for (let k = 0; k < 320 && !this.sty; k++) {
        const a = k * 2.9 + 0.3;
        const sx = delta.village.x + Math.cos(a) * (160 + k * 2.5);
        const sy = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(sx, sy) > 0 || delta.elevationAt(sx, sy) < 0.53 || delta.inHouse(sx, sy, 130) || delta.inHouse(sx, sy + 120, 60) || delta.onPath(sx, sy, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - sx, o.y - sy) < 170)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - sx, o.y - sy) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - sx, o.y - sy) < 200)) continue;
        this.sty = { x: sx, y: sy, fed: 0, day: -1 };
      }
      taken.push(this.sty);
      for (let k = 0; k < 320 && !this.pigeonCoop; k++) {
        const a = k * 3.3 + 0.9;
        const px = delta.village.x + Math.cos(a) * (150 + k * 2.5);
        const py = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(px, py) > 0 || delta.elevationAt(px, py) < 0.53 || delta.inHouse(px, py, 130) || delta.inHouse(px, py + 120, 60) || delta.onPath(px, py, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - px, o.y - py) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - px, o.y - py) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - px, o.y - py) < 200)) continue;
        this.pigeonCoop = { x: px, y: py, sentDay: -1 };
      }
      taken.push(this.pigeonCoop);
      for (let k = 0; k < 320 && !this.henCoop; k++) {
        const a = k * 4.1 + 2.7;
        const px = delta.village.x + Math.cos(a) * (150 + k * 2.5);
        const py = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(px, py) > 0 || delta.elevationAt(px, py) < 0.53 || delta.inHouse(px, py, 130) || delta.inHouse(px, py + 120, 60) || delta.onPath(px, py, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - px, o.y - py) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - px, o.y - py) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - px, o.y - py) < 200)) continue;
        this.henCoop = { x: px, y: py, fedDay: -1, eggs: 0 };
      }
      taken.push(this.henCoop);
      for (let k = 0; k < 320 && !this.coconutPalm; k++) {
        const a = k * 2.9 + 4.4;
        const px = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const py = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(px, py) > 0 || delta.elevationAt(px, py) < 0.53 || delta.inHouse(px, py, 130) || delta.inHouse(px, py + 120, 60) || delta.onPath(px, py, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - px, o.y - py) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - px, o.y - py) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - px, o.y - py) < 200)) continue;
        this.coconutPalm = { x: px, y: py, pickedDay: -1 };
      }
      taken.push(this.coconutPalm);
      for (let k = 0; k < 320 && !this.mangrove; k++) {
        const a = k * 2.3 + 1.4;
        const mx = delta.village.x + Math.cos(a) * (150 + k * 2.5);
        const my = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(mx, my) > 0 || delta.elevationAt(mx, my) < 0.53 || delta.inHouse(mx, my, 130) || delta.inHouse(mx, my + 120, 60) || delta.onPath(mx, my, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - mx, o.y - my) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - mx, o.y - my) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - mx, o.y - my) < 200)) continue;
        this.mangrove = { x: mx, y: my, day: -1 };
      }
      taken.push(this.mangrove);
      for (let k = 0; k < 320 && !this.fishRack; k++) {
        const a = k * 3.9 + 2.2;
        const fx = delta.village.x + Math.cos(a) * (150 + k * 2.5);
        const fy = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(fx, fy) > 0 || delta.elevationAt(fx, fy) < 0.53 || delta.inHouse(fx, fy, 130) || delta.inHouse(fx, fy + 120, 60) || delta.onPath(fx, fy, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - fx, o.y - fy) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - fx, o.y - fy) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - fx, o.y - fy) < 200)) continue;
        this.fishRack = { x: fx, y: fy, drying: 0, day: -1, spoiled: false };
      }
      taken.push(this.fishRack);
      for (let k = 0; k < 320 && !this.kiln; k++) {
        const a = k * 3.7 + 1.9;
        const kx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const ky = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(kx, ky) > 0 || delta.elevationAt(kx, ky) < 0.53 || delta.inHouse(kx, ky, 130) || delta.inHouse(kx, ky + 120, 60) || delta.onPath(kx, ky, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - kx, o.y - ky) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - kx, o.y - ky) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - kx, o.y - ky) < 200)) continue;
        this.kiln = { x: kx, y: ky, loaded: false };
      }
      taken.push(this.kiln);
      for (let k = 0; k < 320 && !this.brickKiln; k++) {
        const a = k * 3.1 + 0.6;
        const kx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const ky = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(kx, ky) > 0 || delta.elevationAt(kx, ky) < 0.53 || delta.inHouse(kx, ky, 130) || delta.inHouse(kx, ky + 120, 60) || delta.onPath(kx, ky, 30)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - kx, o.y - ky) < 160)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - kx, o.y - ky) < 100)) continue;
        if ([...this.figs, ...this.tombs].some((o) => Math.hypot(o.x - kx, o.y - ky) < 200)) continue;
        this.brickKiln = { x: kx, y: ky, firing: false };
      }
      taken.push(this.brickKiln);
      for (let k = 0; k < 300 && !this.herbGarden; k++) {
        const a = k * 2.7 + 1.3;
        const hx = delta.village.x + Math.cos(a) * (150 + k * 2.5);
        const hy = delta.village.y + Math.sin(a) * (110 + k * 1.8);
        if (delta.depthAt(hx, hy) > 0 || delta.inHouse(hx, hy, 130) || delta.inHouse(hx, hy + 120, 60) || delta.onPath(hx, hy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - hx, o.y - hy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - hx, o.y - hy) < 100)) continue;
        this.herbGarden = { x: hx, y: hy, plantedDay: -1 };
      }
      taken.push(this.herbGarden);
      for (let k = 0; k < 300 && !this.lotusPond; k++) {
        const a = k * 2.3 + 0.9;
        const px = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const py = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(px, py) > 0 || delta.inHouse(px, py, 130) || delta.inHouse(px, py + 120, 60) || delta.onPath(px, py, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - px, o.y - py) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - px, o.y - py) < 100)) continue;
        this.lotusPond = { x: px, y: py, plantedDay: -1 };
      }
      taken.push(this.lotusPond);
      for (let k = 0; k < 300 && !this.mamJar; k++) {
        const a = k * 2.5 + 0.5;
        const mx = delta.village.x + Math.cos(a) * (160 + k * 2.5);
        const my = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(mx, my) > 0 || delta.inHouse(mx, my, 130) || delta.inHouse(mx, my + 120, 60) || delta.onPath(mx, my, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - mx, o.y - my) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - mx, o.y - my) < 100)) continue;
        this.mamJar = { x: mx, y: my, startedDay: -1 };
      }
      taken.push(this.mamJar);
      for (let k = 0; k < 300 && !this.saltField; k++) {
        const a = k * 2.7 + 1.3;
        const sx = delta.village.x + Math.cos(a) * (175 + k * 2.5);
        const sy = delta.village.y + Math.sin(a) * (128 + k * 1.8);
        const el = delta.elevationAt(sx, sy);
        if (delta.depthAt(sx, sy) > 0 || el < 0.32 || el > 0.5 || delta.inHouse(sx, sy, 130) || delta.inHouse(sx, sy + 120, 60) || delta.onPath(sx, sy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - sx, o.y - sy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - sx, o.y - sy) < 100)) continue;
        this.saltField = { x: sx, y: sy };
      }
      taken.push(this.saltField);
      for (let k = 0; k < 300 && !this.mulberry; k++) {
        const a = k * 2.1 + 2.2;
        const mx = delta.village.x + Math.cos(a) * (165 + k * 2.5);
        const my = delta.village.y + Math.sin(a) * (122 + k * 1.8);
        if (delta.depthAt(mx, my) > 0 || delta.inHouse(mx, my, 130) || delta.inHouse(mx, my + 120, 60) || delta.onPath(mx, my, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - mx, o.y - my) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - mx, o.y - my) < 100)) continue;
        this.mulberry = { x: mx, y: my, leaves: 2 };
      }
      taken.push(this.mulberry);
      for (let k = 0; k < 300 && !this.silkBasket; k++) {
        const a = k * 2.9 + 0.4;
        const bx = delta.village.x + Math.cos(a) * (160 + k * 2.5);
        const by = delta.village.y + Math.sin(a) * (118 + k * 1.8);
        if (delta.depthAt(bx, by) > 0 || delta.inHouse(bx, by, 130) || delta.inHouse(bx, by + 120, 60) || delta.onPath(bx, by, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - bx, o.y - by) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - bx, o.y - by) < 100)) continue;
        this.silkBasket = { x: bx, y: by, fedDay: -1, feedCount: 0, cocoons: 0 };
      }
      taken.push(this.silkBasket);
      for (let k = 0; k < 300 && !this.mangoTree; k++) {
        const a = k * 2.9 + 2.0;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.mangoTree = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.mangoTree);
      for (let k = 0; k < 300 && !this.papaya; k++) {
        const a = k * 3.1 + 0.6;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.papaya = { x: gx, y: gy, plantedDay: -1, fruits: 0, total: 0 };
      }
      taken.push(this.papaya);
      for (let k = 0; k < 300 && !this.bananaBush; k++) {
        const a = k * 2.3 + 1.4;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.bananaBush = { x: gx, y: gy, pickedDay: -1 };
      }
      taken.push(this.bananaBush);
      for (let k = 0; k < 300 && !this.soDuaTree; k++) {
        const a = k * 1.9 + 2.2;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.soDuaTree = { x: gx, y: gy, flowers: 2 };
      }
      taken.push(this.soDuaTree);
      for (let k = 0; k < 300 && !this.sugarcane; k++) {
        const a = k * 2.5 + 1.1;
        const gx = delta.village.x + Math.cos(a) * (175 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (128 + k * 1.8);
        const el = delta.elevationAt(gx, gy);
        if (delta.depthAt(gx, gy) > 0 || el < 0.4 || el > 0.55 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.sugarcane = { x: gx, y: gy, stalks: 2 };
      }
      taken.push(this.sugarcane);
      for (let k = 0; k < 300 && !this.betel; k++) {
        const a = k * 2.9 + 1.7;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.betel = { x: gx, y: gy, leaves: 2, nuts: 2 };
      }
      taken.push(this.betel);
      for (let k = 0; k < 300 && !this.sweetPotato; k++) {
        const a = k * 2.7 + 0.9;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.sweetPotato = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.sweetPotato);
      for (let k = 0; k < 300 && !this.turmeric; k++) {
        const a = k * 2.7 + 2.2;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.turmeric = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.turmeric);
      for (let k = 0; k < 300 && !this.durian; k++) {
        const a = k * 2.7 + 1.9;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.durian = { x: gx, y: gy, plantedDay: -1, fruits: 0, total: 0 };
      }
      taken.push(this.durian);
      for (let k = 0; k < 300 && !this.pandan; k++) {
        const a = k * 2.3 + 2.6;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.pandan = { x: gx, y: gy, leaves: 2 };
      }
      taken.push(this.pandan);
      for (let k = 0; k < 300 && !this.bitterHerb; k++) {
        const a = k * 2.5 + 6.2;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.bitterHerb = { x: gx, y: gy, leaves: 2 };
      }
      taken.push(this.bitterHerb);
      for (let k = 0; k < 300 && !this.ramie; k++) {
        const a = k * 2.5 + 5.1;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.ramie = { x: gx, y: gy, leaves: 2 };
      }
      taken.push(this.ramie);
      for (let k = 0; k < 300 && !this.lemongrass; k++) {
        const a = k * 2.5 + 1.2;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.lemongrass = { x: gx, y: gy, stalks: 2 };
      }
      taken.push(this.lemongrass);
      for (let k = 0; k < 300 && !this.crabHerb; k++) {
        const a = k * 2.7 + 0.9;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.crabHerb = { x: gx, y: gy, leaves: 2 };
      }
      taken.push(this.crabHerb);
      for (let k = 0; k < 200 && !this.tugRope; k++) {
        const a = k * 2.1 + 4.4;
        const gx = delta.village.x + Math.cos(a) * (60 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (45 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.tugRope = { x: gx, y: gy, day: -1 };
      }
      if (!this.tugRope) this.tugRope = { x: delta.village.x - 70, y: delta.village.y - 50, day: -1 };
      taken.push(this.tugRope);
      for (let k = 0; k < 200 && !this.cockRing; k++) {
        const a = k * 2.1 + 1.9;
        const gx = delta.village.x + Math.cos(a) * (60 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (45 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.cockRing = { x: gx, y: gy, day: -1 };
      }
      if (!this.cockRing) this.cockRing = { x: delta.village.x + 70, y: delta.village.y + 50, day: -1 };
      taken.push(this.cockRing);
      for (let k = 0; k < 200 && !this.tuSac; k++) {
        const a = k * 2.1 + 3.6;
        const gx = delta.village.x + Math.cos(a) * (60 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (45 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.tuSac = { x: gx, y: gy, day: -1 };
      }
      if (!this.tuSac) this.tuSac = { x: delta.village.x - 70, y: delta.village.y + 50, day: -1 };
      taken.push(this.tuSac);
      for (let k = 0; k < 200 && !this.oAnQuan; k++) {
        const a = k * 2.1 + 5.2;
        const gx = delta.village.x + Math.cos(a) * (60 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (45 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.oAnQuan = { x: gx, y: gy, day: -1 };
      }
      if (!this.oAnQuan) this.oAnQuan = { x: delta.village.x + 70, y: delta.village.y - 50, day: -1 };
      taken.push(this.oAnQuan);
      for (let k = 0; k < 200 && !this.horseChess; k++) {
        const a = k * 2.1 + 1.4;
        const gx = delta.village.x + Math.cos(a) * (60 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (45 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.horseChess = { x: gx, y: gy, day: -1 };
      }
      if (!this.horseChess) this.horseChess = { x: delta.village.x - 70, y: delta.village.y - 50, day: -1 };
      taken.push(this.horseChess);
      for (let k = 0; k < 300 && !this.chili; k++) {
        const a = k * 2.5 + 3.3;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.chili = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.chili);
      for (let k = 0; k < 300 && !this.gac; k++) {
        const a = k * 2.5 + 0.4;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.gac = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.gac);
      for (let k = 0; k < 300 && !this.gourd; k++) {
        const a = k * 2.5 + 2.0;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.gourd = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.gourd);
      for (let k = 0; k < 300 && !this.starfruit; k++) {
        const a = k * 2.5 + 5.1;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.starfruit = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.starfruit);
      for (let k = 0; k < 300 && !this.hogPlum; k++) {
        const a = k * 2.7 + 4.3;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.hogPlum = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.hogPlum);
      for (let k = 0; k < 300 && !this.tamarind; k++) {
        const a = k * 2.7 + 5.1;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.tamarind = { x: gx, y: gy, plantedDay: -1 };
      }
      taken.push(this.tamarind);
      for (let k = 0; k < 300 && !this.starApple; k++) {
        const a = k * 2.9 + 0.4;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.starApple = { x: gx, y: gy, fruits: 1 };
      }
      taken.push(this.starApple);
      for (let k = 0; k < 300 && !this.jackfruit; k++) {
        const a = k * 2.7 + 3.1;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.jackfruit = { x: gx, y: gy, plantedDay: -1, fruits: 0, total: 0 };
      }
      taken.push(this.jackfruit);
      for (let k = 0; k < 300 && !this.rambutan; k++) {
        const a = k * 2.7 + 4.4;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.rambutan = { x: gx, y: gy, plantedDay: -1, fruits: 0, total: 0 };
      }
      taken.push(this.rambutan);
      for (let k = 0; k < 300 && !this.longan; k++) {
        const a = k * 2.9 + 1.2;
        const gx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (125 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.longan = { x: gx, y: gy, fruits: 1 };
      }
      taken.push(this.longan);
      // Vong 24 — ba Tu ngoi o san lang an trau: dat gan giua san, cho kho, cach cac do khac 80
      for (let k = 0; k < 200 && !this.granny; k++) {
        const a = k * 2.3 + 0.8;
        const gx = delta.village.x + Math.cos(a) * (70 + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (55 + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 90) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        this.granny = { x: gx, y: gy };
      }
      if (!this.granny) this.granny = { x: delta.village.x + 40, y: delta.village.y + 30 };
      taken.push(this.granny);
      for (let k = 0; k < 300 && !this.granary; k++) {
        const a = k * 2.4 + 1.1;
        const gx = delta.village.x + Math.cos(a) * (180 + k * 2.5);
        const gy = delta.village.y + Math.sin(a) * (130 + k * 1.8);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.inHouse(gx, gy + 120, 60) || delta.onPath(gx, gy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 100)) continue;
        this.granary = { x: gx, y: gy, rice: 0 };
      }
      taken.push(this.granary);
      for (let k = 0; k < 300 && !this.riceCart; k++) {
        const a = k * 2.1 + 1.7;
        const cx = delta.village.x + Math.cos(a) * (180 + k * 2.5);
        const cy = delta.village.y + Math.sin(a) * (130 + k * 1.8);
        if (delta.depthAt(cx, cy) > 0 || delta.inHouse(cx, cy, 130) || delta.inHouse(cx, cy + 120, 60) || delta.onPath(cx, cy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - cx, o.y - cy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - cx, o.y - cy) < 100)) continue;
        this.riceCart = { x: cx, y: cy };
      }
      taken.push(this.riceCart);
      for (let k = 0; k < 300 && !this.kiteSpot; k++) {
        const a = k * 2.3 + 0.4;
        const kx = delta.village.x + Math.cos(a) * (180 + k * 2.5);
        const ky = delta.village.y + Math.sin(a) * (130 + k * 1.8);
        if (delta.depthAt(kx, ky) > 0 || delta.inHouse(kx, ky, 130) || delta.inHouse(kx, ky + 120, 60) || delta.onPath(kx, ky, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - kx, o.y - ky) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - kx, o.y - ky) < 100)) continue;
        this.kiteSpot = { x: kx, y: ky };
      }
      for (let k = 0; k < 300 && !this.hatWeave; k++) {
        const a = k * 2.9 + 2.2;
        const hx = delta.village.x + Math.cos(a) * (160 + k * 2.5);
        const hy = delta.village.y + Math.sin(a) * (115 + k * 1.8);
        if (delta.depthAt(hx, hy) > 0 || delta.inHouse(hx, hy, 130) || delta.inHouse(hx, hy + 120, 60) || delta.onPath(hx, hy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - hx, o.y - hy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - hx, o.y - hy) < 100)) continue;
        this.hatWeave = { x: hx, y: hy };
      }
      taken.push(this.hatWeave);
      for (let k = 0; k < 300 && !this.wildHive; k++) {
        const a = k * 2.5 + 0.9;
        const hx = delta.village.x + Math.cos(a) * (170 + k * 2.5);
        const hy = delta.village.y + Math.sin(a) * (120 + k * 1.8);
        if (delta.depthAt(hx, hy) > 0 || delta.inHouse(hx, hy, 130) || delta.inHouse(hx, hy + 120, 60) || delta.onPath(hx, hy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - hx, o.y - hy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - hx, o.y - hy) < 100)) continue;
        this.wildHive = { x: hx, y: hy };
        this.hiveHoney = 1;
      }
      taken.push(this.wildHive);
      for (let k = 0; k < 260 && !this.cafe; k++) {
        const a = k * 2.3 + 1.1;
        const cx = delta.village.x + Math.cos(a) * (120 + k * 3);
        const cy = delta.village.y + Math.sin(a) * (90 + k * 2.2);
        if (delta.depthAt(cx, cy) > 0 || delta.inHouse(cx, cy, 130) || delta.inHouse(cx, cy + 120, 60) || delta.onPath(cx, cy, 20)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - cx, o.y - cy) < 150)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - cx, o.y - cy) < 100)) continue;
        if ([...this.figs, ...this.tombs, ...this.liftNets].some((o) => Math.hypot(o.x - cx, o.y - cy) < 200)) continue;
        this.cafe = { x: cx, y: cy, day: -1 };
      }
      const trees = delta.palms.filter((t) => (t.kind === 'MANGROVE' || t.kind === 'BANANA') && Math.hypot(t.x - delta.village.x, t.y - delta.village.y) > 450);
      for (let i = 0; i < 5 && trees.length; i++) {
        const t = trees.splice(Math.floor(Math.random() * trees.length), 1)[0];
        if (this.hornetNests.some((n) => Math.hypot(n.x - t.x, n.y - t.y) < 600)) continue;
        this.hornetNests.push({ x: t.x + 12, y: t.y + 6, h: t.kind === 'MANGROVE' ? 70 : 52, state: 'HANG' });
      }
      this.wildlife.placeHens(delta.village.x, delta.village.y + 60, 5);
      this.wildlife.placeHyacinths(26, delta.worldW, delta.worldH, (x, y) => delta.depthAt(x, y));
      this.particles.riverBlood = true;
      this.particles.casingSinks = (x, y) => {
        if (delta.depthAt(x, y) <= 0.01) return false;
        this.wildlife.splash(x, y, false);
        return true;
      };
      Zombie.chapterSkin = delta.layout.id === 'RUNG_DUOC' ? 'MANGROVE' : delta.layout.id === 'DAU_NGUON' ? 'BLACK' : 'NONE';
      this.nests = placeNests(3, seed + 99, delta.worldW, delta.worldH, delta.village, (x, y) => delta.elevationAt(x, y));
      this.paddies = placePaddies(7, delta.worldW, delta.worldH, (x, y) => delta.elevationAt(x, y), (x, y, w, h) => {
        const cx = x + w / 2;
        const cy = y + h / 2;
        if (Math.hypot(cx - delta.village.x, cy - delta.village.y) < 380) return true;
        if (delta.houses.some((hs) => x < hs.x + hs.w + 80 && x + w + 80 > hs.x && y < hs.y + hs.h + 80 && y + h + 80 > hs.y)) return true;
        if (delta.layout.boardwalks.some((b) => x < b.x + b.w + 20 && x + w + 20 > b.x && y < b.y + b.h + 20 && y + h + 20 > b.y)) return true;
        if (delta.palms.some((t) => t.x > x - 30 && t.x < x + w + 30 && t.y > y - 20 && t.y < y + h + 60)) return true;
        if (delta.pois.some((q) => q.x > x - 60 && q.x < x + w + 60 && q.y > y - 60 && q.y < y + h + 60)) return true;
        for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (delta.onPath(x + (w * i) / 4, y + (h * j) / 4, 30)) return true;
        return this.nests.some((n) => Math.hypot(n.x - cx, n.y - cy) < 200);
      });
      this.tombs = placeTombs(4, delta.worldW, delta.worldH, (x, y) => delta.elevationAt(x, y), (x, y) =>
        Math.hypot(x - delta.village.x, y - delta.village.y) < 300 ||
        delta.onPath(x, y, 40) ||
        delta.houses.some((hs) => x > hs.x - 60 && x < hs.x + hs.w + 60 && y > hs.y - 60 && y < hs.y + hs.h + 60) ||
        delta.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 50) ||
        this.paddies.some((pd) => x > pd.x - 40 && x < pd.x + pd.w + 40 && y > pd.y - 40 && y < pd.y + pd.h + 70));
      this.sluices = placeSluices(2, delta.worldW, delta.worldH, (x, y) => delta.elevationAt(x, y), (x, y) => delta.depthAt(x, y), (x, y) =>
        Math.hypot(x - delta.village.x, y - delta.village.y) < 300 || delta.houses.some((hs) => x > hs.x - 60 && x < hs.x + hs.w + 60 && y > hs.y - 60 && y < hs.y + hs.h + 60));
      delta.floodZones = this.sluices.map((s) => s.zone);
      {
        let px = delta.village.x + 200;
        let py = delta.village.y + 140;
        for (let i = 0; i < 400; i++) {
          // on the ring round the square, clear of the campfire in its middle
          const a = Math.random() * Math.PI * 2;
          const rr = delta.village.r * (0.45 + Math.random() * 0.45);
          const x = delta.village.x + Math.cos(a) * rr - 100;
          const y = delta.village.y + Math.sin(a) * rr * 0.8 - 65;
          let ok = Math.hypot(x + 100 - delta.village.x, y + 65 - (delta.village.y - 70)) > 260;
          for (let k = 0; k < 9 && ok; k++) if (delta.depthAt(x + (k % 3) * 100, y + Math.floor(k / 3) * 65) > 0) ok = false;
          for (let k = 0; k < 16 && ok; k++) if (delta.onPath(x + (k % 4) * 66, y + Math.floor(k / 4) * 44, 30) || delta.inHouse(x + (k % 4) * 66, y + Math.floor(k / 4) * 44, 40)) ok = false;
          if (ok && !delta.houses.some((h) => x + 200 > h.x - 30 && x < h.x + h.w + 30 && y + 130 > h.y - 170 && y < h.y + h.h + 40)) {
            px = x;
            py = y;
            break;
          }
        }
        this.pen = { x: Math.round(px / 2) * 2, y: Math.round(py / 2) * 2, w: 200, h: 130, gateOpen: true, bash: 0 };
        const field = this.paddies[0] ? { x: this.paddies[0].x + this.paddies[0].w / 2, y: this.paddies[0].y + this.paddies[0].h + 50 } : { x: px + 300, y: py };
        this.ducks = placeFlock(7, field.x, field.y);
      }
      this.requests = rollRequests((k) => this.requestAvailable(k));
      this.narrator.reset();
      this.nightKillsTold = 0;
      this.narrator.say('START', true);
      {
        const ch = this.chemistry;
        const cs = ch.cellSize;
        for (let r = 0; r < ch.rows; r++) {
          for (let col = 0; col < ch.cols; col++) {
            const x = (col + 0.5) * cs;
            const y = (r + 0.5) * cs;
            const e = delta.elevationAt(x, y);
            const nearVillage = Math.hypot(x - delta.village.x, y - delta.village.y) < delta.village.r;
            const inside = x > 140 && x < delta.worldW - 140 && y > 260 && y < delta.worldH - 140;
            ch.grass[r * ch.cols + col] = e > 0.5 && !nearVillage && inside ? 1 : 0;
          }
        }
        // tall grass only on open dry ground: never over houses, fields, paths or anything built or placed
        const clear = (x: number, y: number) =>
          !delta.inHouse(x, y, 34) &&
          !delta.onPath(x, y, 30) &&
          !this.paddies.some((pd) => x > pd.x - 18 && x < pd.x + pd.w + 18 && y > pd.y - 18 && y < pd.y + pd.h + 24) &&
          !delta.layout.boardwalks.some((b) => x > b.x - 24 && x < b.x + b.w + 24 && y > b.y - 24 && y < b.y + b.h + 24) &&
          !delta.pois.some((q) => Math.hypot(q.x - x, q.y - y) < 56) &&
          !delta.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 28) &&
          !this.tombs.some((t) => Math.hypot(t.x - x, t.y - y) < 60) &&
          !this.sluices.some((s) => Math.hypot(s.x - x, s.y - y) < 70) &&
          !this.nests.some((n) => Math.hypot(n.x - x, n.y - y) < 60) &&
          !(this.pen && x > this.pen.x - 24 && x < this.pen.x + this.pen.w + 24 && y > this.pen.y - 24 && y < this.pen.y + this.pen.h + 24);
        this.tallGrass = new TallGrass(delta.worldW, delta.worldH, (x, y) => !!ch.grass[Math.floor(y / cs) * ch.cols + Math.floor(x / cs)] && delta.elevationAt(x, y) > 0.54 && clear(x, y));
        const v = delta.village;
        // A fishing spot on the bank near home, on the same piece of land: the old
        // bank() spiralled round the village, so it could pick the far bank of the
        // river and send the fisher straight across the water every morning
        const bankNear = (hx: number, hy: number, i: number) => {
          for (let k = 0; k < 200; k++) {
            const a = (i * 2.4 + k * 0.7) % (Math.PI * 2);
            const d = 120 + k * 6;
            const x = hx + Math.cos(a) * d;
            const y = hy + Math.sin(a) * d;
            if (delta.depthAt(x, y) === 0 && delta.depthAt(x + Math.cos(a) * 50, y + Math.sin(a) * 50) > 0.02 && delta.sameLand(hx, hy, x, y)) return { x, y };
          }
          return { x: v.x, y: v.y + 60 };
        };
        const squareSpot = (i: number) => {
          const a = i * 1.7;
          return { x: v.x + Math.cos(a) * v.r * 0.22, y: v.y + Math.sin(a) * v.r * 0.16 };
        };
        const spot = (job: Job, i: number, house: { x: number; y: number; w: number; h: number }) => {
          const hx = house.x + house.w / 2;
          const hy = house.y + house.h / 2;
          // Work stays on the same piece of land as home: nobody has to cross the river
          // to get to work (that straight walk across the water was the bug)
          if (job === 'FARM' && this.paddies.length) {
            const same = this.paddies.filter((pd) => delta.sameLand(hx, hy, pd.x + pd.w / 2, pd.y + pd.h / 2));
            if (same.length) {
              const pd = same[i % same.length];
              return { x: pd.x + 20 + ((i * 37) % Math.max(20, pd.w - 40)), y: pd.y + 20 + ((i * 23) % Math.max(20, pd.h - 40)) };
            }
            return squareSpot(i);
          }
          if (job === 'FISH') return bankNear(hx, hy, i);
          return squareSpot(i);
        };
        ({ people: this.people, doors: this.doors } = placeVillagers(delta.houses, spot, delta.village));
        for (let i = 0; i < 4; i++) this.kids.push({ x: v.x + (Math.random() - 0.5) * 160, y: v.y + 60 + (Math.random() - 0.5) * 100, vx: 0, vy: 0, seed: Math.random() * 100 });
        for (let i = 0; i < 6000 && this.wrecks.length < 3; i++) {
          const x = 300 + Math.random() * (delta.worldW - 600);
          const y = 500 + Math.random() * (delta.worldH - 700);
          const e = delta.elevationAt(x, y);
          if (e < 0.124 || e > 0.138 || this.wrecks.some((w) => Math.hypot(w.x - x, w.y - y) < 700)) continue;
          if (delta.palms.some((t) => Math.hypot(t.x - x, t.y - y) < 220)) continue;
          this.wrecks.push({ x, y, e, looted: false, seed: Math.floor(Math.random() * 100) });
        }
        for (let i = 0; i < 400 && this.banyans.length < 2; i++) {
          const x = 300 + Math.random() * (delta.worldW - 600);
          const y = 500 + Math.random() * (delta.worldH - 700);
          if (delta.elevationAt(x, y) < 0.6 || Math.hypot(x - v.x, y - v.y) < v.r * 1.3) continue;
          if (delta.onPath(x, y, 160) || delta.inHouse(x, y, 260) || this.banyans.some((b) => Math.hypot(b.x - x, b.y - y) < 900)) continue;
          if (this.paddies.some((pd) => x > pd.x - 200 && x < pd.x + pd.w + 200 && y > pd.y - 200 && y < pd.y + pd.h + 200)) continue;
          this.banyans.push({ x, y, seed: Math.floor(Math.random() * 100), cutDay: -1 });
        }
      }
      this.gear = placeGear(delta.worldW, delta.worldH, (x, y) => delta.depthAt(x, y), (x, y) => Math.hypot(x - delta.village.x, y - delta.village.y) < delta.village.r || this.nests.some((n) => Math.hypot(n.x - x, n.y - y) < 160));
      this.dog.petToday = false;
      this.spawner.isIntermission = true;
      document.body.classList.add('river-hud');
      this.sound.setAmbience(delta.layout.water === 'BLACK' ? 'BLACK' : delta.layout.ground === 'MANGROVE' ? 'MANGROVE' : 'RIVER');
      this.spawner.currentWave = delta.layout.waveOffset;
      this.spawner.nightBossVariant = delta.layout.finalBoss;
      this.spawner.spawnPicker = (p) => delta.pickNightSpawn(p.x, p.y);
      this.ui.showEventBanner(`🌅 ${getMapMeta(mapId).name} · Ngày 1 — nước ròng thì đi dò bí mật, đêm xuống thì giữ làng.`, 5200);
    } else {
      this.dayCycle = new DayCycle();
      this.sound.setAmbience(null);
      document.body.classList.remove('river-hud');
      this.spawner.startNextWave();
    }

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
    this.ui.announce('Đợt 1 ập tới');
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

  /** J/K/L: fire the active skill in that slot */
  private useSkill(slot: number) {
    const ch = this.character;
    const p = this.player;
    if (!ch || p.isDead) return;
    const k = ch.slots[slot];
    if (!k) {
      this.particles.spawnFloatingText(`Chưa học kỹ năng phím ${SKILL_KEYS[slot]} · bấm B`, p.x, p.y - 50, '#c8b890', 10);
      return;
    }
    if ((ch.cds[k] ?? 0) > 0) {
      this.particles.spawnFloatingText(`${SKILLS[k].name} còn ${Math.ceil(ch.cds[k]!)} giây`, p.x, p.y - 50, '#c8b890', 10);
      return;
    }
    const r = ch.rank(k);
    ch.cds[k] = ch.cooldownOf(k);
    this.particles.spawnFloatingText(SKILLS[k].name.toUpperCase() + '!', p.x, p.y - 64, '#ffe0a0', 13);
    switch (k) {
      case 'HO_XUNG':
        if (this.cryT <= 0) {
          this.cryBoost = { dmg: 0.2 + r * 0.1, rof: 0.1 + r * 0.05 };
          p.modifiers.damageMult += this.cryBoost.dmg;
          p.modifiers.fireRateMult += this.cryBoost.rof;
        }
        this.cryT = 4 + r * 2;
        this.fear = 0;
        this.sound.playBossRoar();
        this.addShake(4, 0.3);
        break;
      case 'LUOT_SONG':
        p.dashCharges = p.maxDashCharges;
        p.ghostT = 0.8 + r * 0.4;
        this.sound.playPickup();
        break;
      case 'MUA_LUA': {
        const m = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
        const cx = m.x;
        const cy = m.y + AIM_HEIGHT;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          this.chemistry.igniteAt(cx + Math.cos(a) * 70, cy + Math.sin(a) * 45, 40, 4);
        }
        this.chemistry.igniteAt(cx, cy, 50, 4);
        for (const z of this.zombieGrid.queryInto(cx, cy, 140, this.scratchTrap)) {
          if (z.isDead || z.untargetable) continue;
          z.takeDamage(50 + r * 30, Math.atan2(z.y - cy, z.x - cx), 120);
          z.isBurning = true;
          z.burnFlashTimer = 3;
          if (z.isDead) this.onZombieKilled(z);
        }
        this.addShake(5, 0.4);
        this.sound.playExplosion?.();
        break;
      }
      case 'DAM_DAT':
        for (const z of this.zombieGrid.queryInto(p.x, p.y, 180, this.scratchTrap)) {
          if (z.isDead || z.untargetable) continue;
          z.takeDamage(50 + r * 25, Math.atan2(z.y - p.y, z.x - p.x), 260);
          if (!z.isDead && z.type !== ZombieType.BOSS) z.applyStun(1 + r * 0.5);
          if (z.isDead) this.onZombieKilled(z);
        }
        this.glCompositor.addShockwave?.(p.x, p.y);
        this.addShake(9, 0.4);
        this.wildlife.splash(p.x, p.y, false);
        break;
      case 'THUOC_NAM':
        this.healT = 5;
        this.healRate = (p.maxHealth * (0.25 + r * 0.15)) / 5;
        this.sound.playPickup();
        break;
      case 'BUA_DINH':
        for (const z of this.zombieGrid.queryInto(p.x, p.y, 520, this.scratchTrap)) {
          if (z.isDead || z.type === ZombieType.BOSS) continue;
          z.applyFreeze(1.5 + r);
          z.applyStun(1.5 + r);
        }
        this.sound.playWhisper();
        break;
    }
  }

  private updateSkills(dt: number) {
    const ch = this.character;
    if (!ch) return;
    for (const k of Object.keys(ch.cds) as SkillId[]) ch.cds[k] = Math.max(0, (ch.cds[k] ?? 0) - dt);
    const p = this.player;
    if (this.cryT > 0) {
      this.cryT -= dt;
      if (this.cryT <= 0) {
        p.modifiers.damageMult -= this.cryBoost.dmg;
        p.modifiers.fireRateMult -= this.cryBoost.rof;
      }
    }
    if (this.healT > 0 && !p.isDead) {
      this.healT -= dt;
      p.health = Math.min(p.maxHealth, p.health + this.healRate * dt);
    }
  }

  private gainXp(n: number) {
    const c = this.character;
    if (!c) return;
    const up = c.gain(Math.round(n));
    if (up) {
      this.sound.playAchievement();
      this.particles.spawnFloatingText(`LÊN CẤP ${c.level}! +${up * 3} điểm · bấm B`, this.player.x, this.player.y - 70, '#ffd070', 14);
    }
  }

  /** Each point takes effect at once */
  private raiseAttr(k: Attr) {
    const c = this.character;
    const p = this.player;
    if (!c || !c.raise(k)) return;
    const m = p.modifiers;
    if (k === 'THE') {
      p.maxHealth += 12;
      p.health += 12;
    } else if (k === 'BEN') p.maxArmor += 10;
    else if (k === 'NHANH') {
      m.moveSpeedMult += 0.03;
      m.dashCooldownMult *= 0.96;
    } else if (k === 'MANH') m.damageMult += 0.05;
    else if (k === 'NGAM') p.accMult *= 0.94;
    else if (k === 'LANH') {
      m.reloadSpeedMult += 0.06;
      m.fireRateMult += 0.03;
    } else if (k === 'HIEM') {
      m.critChance += 0.03;
      m.critMult += 0.08;
    } else if (k === 'HUT') m.lifeOnKill += 1;
    this.sound.playPickup();
  }

  /** What you are carrying, for the Túi đồ tab */
  private bagContents() {
    const p = this.player;
    const v = this.village;
    const RES_COLOR: Record<string, string> = { TRE: '#a8c060', DAU: '#3a3428', SAT: '#8a8a90', DUA: '#7a5a2a' };
    const RES_DESC: Record<string, string> = { TRE: 'Dựng rào, đóng xuồng, làm đuốc', DAU: 'Thắp đèn, làm đuốc, lu dầu', SAT: 'Tháp súng, bẫy chông', DUA: 'Uống giải khát [X], cúng mộ' };
    const ATT: Record<string, [string, string]> = {
      SILENCER: ['Ống tre giảm thanh', 'Bắn không đánh thức tổ, sát thương ×0.9'],
      BAYONET: ['Lưỡi lê', 'Lướt xuyên bầy là đâm mỗi con 60'],
      LAMP: ['Đèn pin buộc nòng', 'Đỡ sợ một nửa, nhưng hết núp được'],
    };
    return [
      { title: 'Vật liệu', items: RES_ORDER.map((r) => ({ name: RES_NAME[r], count: String(v.res[r]), desc: RES_DESC[r] ?? '', color: RES_COLOR[r] })) },
      {
        title: 'Gian bếp',
        items: [
          { name: 'Cá', count: String(this.pantry.CA), desc: 'Nấu ở bếp làng, hoặc cho Mực ăn', color: '#7fb8c8' },
          { name: 'Gạo', count: String(this.pantry.GAO), desc: 'Nấu cơm, nấu cháo', color: '#f0e8d0' },
          { name: 'Trứng', count: String(this.pantry.TRUNG), desc: 'Luộc, nấu cháo trứng', color: '#f0d8a0' },
          { name: 'Rau muống', count: String(this.pantry.RAU), desc: 'Xào tỏi, luộc chấm mắm', color: '#7ac85a' },
        ],
      },
      {
        title: 'Đồ phòng thân',
        items: [
          { name: 'Lựu đạn', count: `${p.grenades}/${p.maxGrenades}`, desc: 'Phím G', color: '#5a6a3a' },
          { name: 'Mìn giẫm', count: String(p.landmines), desc: 'Phím Q', color: '#6a5a4a' },
          { name: 'Tháp súng', count: String(p.turrets), desc: 'Phím T', color: '#8a7a5a' },
        ],
      },
      { title: 'Đồ gắn súng', items: [...p.attachments].map((a) => ({ name: ATT[a][0], count: '', desc: ATT[a][1], color: '#c8b07a' })) },
      { title: 'Bùa hộ mệnh', items: v.charms.map((c) => ({ name: CHARMS[c].name, count: '', desc: CHARMS[c].desc, color: CHARMS[c].color })) },
      {
        title: 'Mực',
        items: [{ name: 'Thân thiết', count: `${Math.round(this.dog.bond)}/10`, desc: `Cắn ${this.dog.biteDamage} mỗi nhát. Vuốt ve, cho ăn cá để thân hơn.`, color: '#c8913c' }],
      },
    ];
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
          this.particles.spawnFloatingText(`CÓ SÚNG MỚI: ${w.config.name}`, this.player.x, this.player.y - 34, w.config.color, 15);
          if (slotIdx >= 6) this.tryUnlockAchievement('HEAVY_ARSENAL');
        },
        upgradeWeapon: (slotIdx, stat) => {
          const w = this.player.weapons[slotIdx];
          if (!w || !w.isUnlocked) return;
          const cost = w.statCost(stat);
          const before = w.upgradeLevel;
          if (this.player.cash < cost || !w.upgradeStat(stat)) return;
          this.player.cash -= cost;
          this.sound.playPickup();
          if (w.upgradeLevel > before) this.particles.spawnFloatingText(`${w.config.shortName} · BẬC ${w.upgradeLevel}!`, this.player.x, this.player.y - 34, '#38bdf8', 15);
        },
        bag: () => this.bagContents(),
        hasRattan: () => this.rattan,
        hasKit: (id) => this.kit.has(id),
        buyKit: (id) => {
          const cost = id === 'QUAT' ? 20 : id === 'NON' ? 30 : id === 'SAO' ? 60 : id === 'AO_TOI' ? 35 : id === 'BA_BA' ? 70 : 120;
          if (this.kit.has(id) || this.player.cash < cost) return;
          this.player.cash -= cost;
          this.kit.add(id);
          if (id === 'GIAY') {
            this.player.maxDashCharges += 1;
            this.player.dashCharges += 1;
          }
          if (id === 'BA_BA') {
            this.player.maxHealth += 20;
            this.player.health += 20;
          }
          this.sound.playPickup();
        },
        buyLiquor: () => {
          if (this.player.cash < 25) return;
          this.player.cash -= 25;
          this.liquorT = 90;
          this.player.aimShake = 0.6;
          this.fear = 0;
          this.sound.playPickup();
        },
        buyRattan: () => {
          if (this.rattan || this.player.cash < 140) return;
          this.player.cash -= 140;
          this.rattan = true;
          this.player.maxArmor += 60;
          this.player.restoreArmor(60);
          this.sound.playPickup();
        },
        melee: () => MELEE_ORDER.map((id) => ({ id, def: MELEE[id], owned: this.meleeOwned.has(id), lv: this.meleeLv[id], equipped: this.meleeEquip === id, upCost: meleeCost(id, this.meleeLv[id]), maxLv: MELEE_MAX_LV })),
        buyMelee: (id) => {
          const m = MELEE[id];
          if (this.meleeOwned.has(id) || this.player.cash < m.cost) return;
          this.player.cash -= m.cost;
          this.meleeOwned.add(id);
          this.meleeEquip = id;
          this.sound.playPickup();
        },
        upgradeMelee: (id) => {
          const c = meleeCost(id, this.meleeLv[id]);
          if (!this.meleeOwned.has(id) || this.meleeLv[id] >= MELEE_MAX_LV || this.player.cash < c) return;
          this.player.cash -= c;
          this.meleeLv[id]++;
          this.sound.playPickup();
        },
        equipMelee: (id) => {
          if (this.meleeOwned.has(id)) this.meleeEquip = id;
        },
        character: this.character,
        raiseAttr: (k) => this.raiseAttr(k),
        learnSkill: (k) => {
          const ch = this.character;
          if (!ch || !ch.learn(k)) return;
          const r = ch.rank(k);
          if (k === 'DAN_NOI') this.player.ammoSave = r * 0.1;
          if (k === 'NE_DON') this.player.dodgeChance = r * 0.07;
          this.sound.playAchievement();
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
      this.particles.spawnFloatingText('ĐÃ NÂNG SÚNG!', this.player.x, this.player.y - 36, '#4ade80', 16);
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

    // Dem FPS that: EMA khoang cach khung theo performance.now() (xem fps_counter.ts).
    // Bo dem cu dem khung/0,5 s: mot khung giat 400 ms chiem tron cua so nen hien
    // 10-14 FPS du logic + ve chi ~7 ms; timestamp rAF lai la luc vsync bat dau
    // khung nen khi trinh duyet don khung thi so do la toc do present, khong phai game.
    this.fpsCounter.tick(performance.now());
    this.currentFps = this.fpsCounter.fps;
    this.perfFrameMs = this.fpsCounter.frameMs;

    if (this.state === GameState.PLAYING) {
      this.glCompositor.update(dt, this.player.bulletTimeTimer > 0);
      this.cinemaT = Math.max(0, this.cinemaT - dt);
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        const t0 = performance.now();
        this.updatePlaying(dt);
        this.perfUpdateMs += (performance.now() - t0 - this.perfUpdateMs) * 0.05;
      }
    } else if (this.state === GameState.GAME_OVER) {
      this.glCompositor.update(dt, false);
      this.particles.update(dt);
      this.lighting.update(dt, this.camera.virtualWidth, this.camera.virtualHeight);
      this.camera.update(dt);
    }

    const r0 = performance.now();
    this.render();
    this.perfRenderMs += (performance.now() - r0 - this.perfRenderMs) * 0.05;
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
        wave: this.terrain.delta ? this.nightNumber : this.spawner.currentWave,
        kills: this.totalKills,
        score: this.score,
        bioEarned: totalBio,
        isNewRecord,
        isVictory: true,
        alive: this.terrain.delta ? this.people.filter((v) => v.state !== 'TAKEN').length : undefined,
        deeds: this.terrain.delta ? this.deeds : undefined,
        story: this.pendingStory ?? undefined,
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

  /**
   * Bến Đầu Nguồn: death is not a wipe. The villagers drag you back at dawn; you keep the world
   * and your discoveries but take a scar (-max HP) and lose half your cash. The third fall is final.
   */
  /** What you did for others this run: rescued people, lanterns lit, favours done, strangers taken in */
  private fareWorth(): number {
    const d = this.terrain.delta;
    const rescued = d ? d.pois.filter((p) => p.kind === 'SURVIVOR' && p.done).length : 0;
    const lit = d ? d.builtLanterns.length : 0;
    return rescued * 2 + lit + this.deeds;
  }

  private reviveAtDawn() {
    const p = this.player;
    const need = 4 + this.scars * 3;
    const paid = this.fareWorth() >= need;
    this.narrator.say('REVIVE', true);
    p.isDead = false;
    let lost = 0;
    if (paid) {
      // the ferryman takes your good deeds as the fare and rows you back whole
      this.deeds = Math.max(0, this.deeds - need);
    } else {
      this.scars++;
      p.maxHealth = Math.max(40, p.maxHealth - 15);
      lost = Math.floor(p.cash / 2);
      p.cash -= lost;
    }
    p.health = p.maxHealth;
    // The villagers burn lantern oil to find you: up to two lit lanterns go dark
    const doused = this.terrain.delta ? this.terrain.delta.builtLanterns.slice(0, 2) : [];
    for (const l of doused) l.done = false;
    this.rebuildLightPoints();
    const home = this.terrain.delta?.village ?? { x: p.x, y: p.y - 40 };
    p.x = home.x;
    p.y = home.y + 40;
    this.camera.snapTo(p.x, p.y);
    for (const z of this.zombies) z.isDead = true;
    this.spawner.zombiesRemainingToSpawn = 0;
    this.spawner.isIntermission = true;
    // Wake just before dawn so the normal dawn transition runs next frame (adaptation, healer, chapter end)
    this.dayCycle.time01 = 0.945;
    this.prevDayTime = 0.945;
    this.dayCycle.update(0);
    this.combo = 1;
    this.updateMusicState();
    this.ui.showNoteCard(
      paid ? `Ông lái đò nhận tiền đò — bạn ngã xuống vì ${this.lastHitBy}` : `Vết sẹo ${this.scars}/2 — bạn ngã xuống vì ${this.lastHitBy}`,
      paid ? `Bao nhiêu việc tốt bạn làm cho xóm đủ trả tiền đò. Ông chèo bạn ngược về bến lúc rạng sáng, lành lặn như cũ${doused.length ? `, chỉ ${doused.length} đèn lồng đã tắt` : ''}.` : `Không đủ tiền đò (cần ${need} việc tốt). Dân làng kéo bạn về bến lúc rạng sáng. Mất $${lost}, 15 máu tối đa${doused.length ? ` và ${doused.length} đèn lồng đã tắt` : ''}. ${
        this.scars >= 2 ? 'Lần ngã tới sẽ không ai cứu nổi nữa.' : 'Đêm nay nhớ thắp đèn, đứng gần chỗ sáng.'
      }`,
      false,
      this.meta.data.journal.length,
      JOURNAL_PAGES.length,
      'Rạng sáng · bạn đã ngã xuống'
    );
  }

  private updatePlaying(dt: number) {
    if (this.talisman) {
      this.updateTalisman(dt);
      return;
    }
    if (this.player.isDead && this.terrain.delta && this.dinhLv >= 5 && this.dinhSaveNight !== this.nightNumber) {
      this.dinhSaveNight = this.nightNumber;
      const p = this.player;
      p.isDead = false;
      p.health = Math.round(p.maxHealth * 0.5);
      p.ghostT = 2.5;
      this.addShake(6, 0.5);
      this.sound.playBell();
      this.ui.showEventBanner('🏮 Thành hoàng làng phù hộ: bạn gượng đứng dậy được. Đêm nay chỉ một lần thôi.', 4500);
    }
    if (this.player.isDead && this.terrain.delta && this.scars < 2) {
      if (this.ferryT <= 0) {
        this.ferryT = 6.5;
        this.input.clearAll();
        this.narrator.say('FERRY', true);
      }
      this.ferryT -= dt;
      this.narrator.update(dt);
      const syl = this.narrator.takeSyllable();
      if (syl) this.sound.playVoice(syl);
      if (this.ferryT <= 0) {
        this.ferryT = 0;
        this.reviveAtDawn();
      }
      return;
    }
    if (this.player.isDead) {
      this.state = GameState.GAME_OVER;
      this.input.clearAll();
      this.sound.setMusicIntensity('OFF');

      if (this.endless) {
        const runs = this.meta.data.endlessRuns;
        runs.push({ nights: this.nightNumber, kills: this.totalKills, level: this.character?.level ?? 1, date: new Date().toLocaleDateString('vi-VN') });
        runs.sort((a, b) => b.nights - a.nights || b.kills - a.kills);
        this.meta.data.endlessRuns = runs.slice(0, 5);
        this.meta.save();
      }
      const waveBonus = this.spawner.currentWave * 3 + (this.endless ? this.nightNumber * 12 + (this.character?.level ?? 1) * 4 : 0);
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
          wave: this.terrain.delta ? this.nightNumber : this.spawner.currentWave,
          kills: this.totalKills,
          score: this.score,
          bioEarned: totalBio,
          isNewRecord,
          alive: this.terrain.delta ? this.people.filter((v) => v.state !== 'TAKEN').length : undefined,
          deeds: this.terrain.delta ? this.deeds : undefined,
          story: this.terrain.delta
            ? {
                badge: 'MÙA NƯỚC ĐEN · CHÌM',
                title: 'BẠN ĐÃ CHÌM XUỐNG SÔNG',
                text: `Lần ngã thứ ba, vì ${this.lastHitBy}, không còn ai kéo bạn về. Sổ tay vẫn giữ mọi điều bạn đã biết — lần sau sẽ khác.

${this.diary.summary(this.people.filter((v) => v.state !== 'TAKEN').length, this.player.cash)}`,
                waveLabel: 'ĐÊM ĐÃ QUA',
                killsLabel: 'NGƯỜI CHÌM ĐÃ HẠ',
                playLabel: 'THỬ LẠI CHƯƠNG NÀY',
              }
            : undefined,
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
    this.dayCycle.update(dt);
    // A storm dims the day toward slate grey; a lightning flash lights everything for an instant
    const storm = this.terrain.delta ? this.weather.intensity : 0;
    const darkness = Math.min(0.85, this.dayCycle.state.darkness + storm * 0.16);
    this.lighting.ambientDarkness = darkness * (1 - this.weather.flash * 0.75);
    const amb = this.dayCycle.state;
    const grey = storm * 0.6;
    this.lighting.ambientColor[0] = Math.round(amb.ambR + (18 - amb.ambR) * grey);
    this.lighting.ambientColor[1] = Math.round(amb.ambG + (24 - amb.ambG) * grey);
    this.lighting.ambientColor[2] = Math.round(amb.ambB + (34 - amb.ambB) * grey);
    this.glCompositor.nightAmount = Math.min(1, darkness / 0.62);
    this.chemistry.rain = storm;
    this.sound.rainLevel = storm;
    if (this.terrain.delta && this.dayCycle.isNight) {
      if (this.nightOmens.event === 'SUONG') this.lighting.ambientDarkness = Math.min(0.9, this.lighting.ambientDarkness + 0.12);
      if (this.nightOmens.event === 'KHONG_TRANG' && this.dayCycle.isNight) this.lighting.ambientDarkness = Math.min(0.96, this.lighting.ambientDarkness + 0.16);
      if (this.nightOmens.event === 'TRANG_RAM' && this.dayCycle.isNight) this.lighting.ambientDarkness = Math.max(0.3, this.lighting.ambientDarkness - 0.18);
      if (this.nightOmens.event === 'TRANG_MAU') {
        const c = this.lighting.ambientColor;
        c[0] = Math.round(c[0] + (70 - c[0]) * 0.6);
        c[1] = Math.round(c[1] * 0.5);
        c[2] = Math.round(c[2] * 0.55);
      }
    }
    this.updateDeltaCycle(dt);
    if (this.state !== GameState.PLAYING) return;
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
    this.ultFx.update(dt);
    this.updateVillage(worldDt);
    this.updateDrifts(worldDt);
    if (this.player.bulletTimeTimer > 0.3) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.75;
        this.sound.playHeartbeat();
      }
    }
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

    // where the player stood before this frame moved them (input, current, update): fences and deep water test against it
    const stepX0 = this.player.x;
    const stepY0 = this.player.y;
    this.handleInput(dt);

    const pChem = this.chemistry.sampleAt(this.player.x, this.player.y);
    this.player.slippingOnIce = pChem.slippery;
    this.player.speedMultiplier = Math.min(this.terrain.getMudSlowFactor(this.player.x, this.player.y), pChem.speedMult);
    const pDepth = this.terrain.delta ? this.terrain.delta.depthAt(this.player.x, this.player.y) : 0;
    // With the skiff (chapter 2 find) the player paddles across deep water instead of wading
    this.player.inSkiff = (this.hasSkiff || this.raftT > 0) && pDepth > 0.04;
    this.player.raftWear = !this.hasSkiff && this.raftT > 0 ? 1 - this.raftT / 50 : -1;
    if (this.player.raftWear >= 0 && this.player.inSkiff) {
      this.raftT -= dt;
      if (this.raftT <= 0) {
        this.sound.playSplashBig();
        this.particles.spawnFloatingText('Bè chuối rã ra, lội vô bờ thôi!', this.player.x, this.player.y - 60, '#c8d090', 12);
      }
    }
    this.player.wadeDepth = this.player.inSkiff ? 0 : Math.min(26, pDepth * 130);
    if (this.player.inSkiff) this.player.speedMultiplier = this.player.raftWear >= 0 ? 0.6 : Math.max(this.player.speedMultiplier, 0.9);
    else if (this.buffalo.riding) this.player.speedMultiplier = Math.max(this.player.speedMultiplier, 0.95) * 1.35;
    // Anh Tư Ghe grew up on the river: wading doesn't slow him
    else if (pDepth > 0 && this.player.operator.id === 'VANGUARD') this.player.speedMultiplier = Math.max(this.player.speedMultiplier, 0.95);
    if (pDepth > 0 && !this.player.inSkiff && this.character?.attrs.SONG) this.player.speedMultiplier = Math.min(1, this.player.speedMultiplier * (1 + this.character.attrs.SONG * 0.05));
    this.coffeeT = Math.max(0, this.coffeeT - dt);
    if (this.coffeeT > 0) this.player.speedMultiplier *= 1.15;
    if (this.silkShirt) this.player.speedMultiplier *= 1.05;
    this.player.rooted = this.maDa > 0 || this.folkRootT > 0;
    {
      const p = this.player;
      const qs = !p.inSkiff && !this.buffalo.riding && this.terrain.delta && this.terrain.delta.depthAt(p.x, p.y) === 0 ? this.quicksand.find((q) => Math.hypot(q.x - p.x, (q.y - p.y) * 1.4) < q.r) : null;
      if (qs && !p.isDashing) {
        this.sinkT += dt;
        p.speedMultiplier *= Math.max(0.15, 0.5 - this.sinkT * 0.12);
        p.grime.mud = Math.min(1, p.grime.mud + dt * 0.4);
        if (this.sinkT > 2.5) {
          p.rooted = true;
          this.fear = Math.min(100, this.fear + dt * 6);
          if (this.sinkT - dt <= 2.5) this.particles.spawnFloatingText('Lún bùn non tới gối! Lướt (Space) mà thoát ra', p.x, p.y - 60, '#e0b070', 11);
        }
      } else this.sinkT = Math.max(0, this.sinkT - dt * 3);
    }
    // Wading through a flooded rice field: shin-deep mud slows you and soaks your feet
    if (!this.player.inSkiff && this.paddies.length) {
      const pd = paddyAt(this.paddies, this.player.x, this.player.y);
      if (pd && !pd.burnt) {
        this.player.speedMultiplier = Math.min(this.player.speedMultiplier, 0.62);
        this.player.wadeDepth = Math.max(this.player.wadeDepth, 5);
      }
    }
    if (this.terrain.delta) this.updateGrime(dt, pDepth);
    // Chapter 3: the black water burns at night
    if (this.terrain.delta?.layout.blackWaterHurts && this.dayCycle.isNight && pDepth > 0.02 && !this.player.inSkiff) {
      this.blackWaterTick += dt;
      if (this.blackWaterTick >= 0.5) {
        this.blackWaterTick = 0;
        if (this.player.takeDamage(7)) {
          this.lastHitBy = 'Nước Đen';
          this.particles.spawnFloatingText('-7 BỎNG NƯỚC ĐEN', this.player.x, this.player.y - 30, '#b08ad0', 11);
        }
      }
    }
    if (!this.player.inSkiff && !this.player.isDead && this.maDa <= 0 && this.player.operator.id !== 'VANGUARD') {
      const cur = this.riverCurrent(this.player.x, this.player.y);
      if (cur > 0) this.player.x += cur * dt;
    }
    this.player.update(dt, () => this.terrain.resolveCollisions(this.player, true));
    this.terrain.resolveCollisions(this.player, true);
    this.keepOutOfDeepWater(stepX0, stepY0, dt);
    if (this.pen && fenceBlocks(this.pen, stepX0, stepY0, this.player.x, this.player.y, 10)) {
      if (!fenceBlocks(this.pen, stepX0, stepY0, this.player.x, stepY0, 10)) this.player.y = stepY0;
      else if (!fenceBlocks(this.pen, stepX0, stepY0, stepX0, this.player.y, 10)) this.player.x = stepX0;
      else {
        this.player.x = stepX0;
        this.player.y = stepY0;
      }
    }

    this.playerChemTick += dt;
    if (this.playerChemTick >= 0.35) {
      this.playerChemTick = 0;
      if (pChem.onFire && !this.player.modifiers.fireImmune) {
        if (this.player.takeDamage(6)) {
          this.particles.spawnFloatingText('-6 🔥', this.player.x, this.player.y - 24, '#f97316', 11);
        }
      } else if (pChem.surface === CHEM_ACID) {
        if (this.player.takeDamage(5)) {
          this.particles.spawnFloatingText('-5 ĐỘC', this.player.x, this.player.y - 24, '#a3e635', 11);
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
      // The cursor sits on bodies, not feet: aim at the ground point under it (see AIM_HEIGHT)
      this.player.aimAngle = MathUtils.angle(this.player.x, this.player.y, mouseWorld.x, mouseWorld.y + AIM_HEIGHT);
      if (this.terrain.delta && this.hunger < 25) this.player.aimAngle += Math.sin(this.runClock * 3.1) * 0.05 * ((25 - this.hunger) / 25);
      if (this.resolve === 'HOANG') this.player.aimAngle += Math.sin(this.runClock * 17) * Math.cos(this.runClock * 5.7) * 0.16;
      if (this.fear > 65) this.player.aimAngle += Math.sin(this.runClock * 11) * Math.cos(this.runClock * 7.3) * 0.12 * ((this.fear - 65) / 35);
    }

    const prevWave = this.spawner.currentWave;
    this.spawner.update(
      worldDt,
      this.zombies.length,
      { x: this.player.x, y: this.player.y },
      (newZombie) => {
        this.zombies.push(newZombie);
        if (this.terrain.delta && this.nightNumber >= 4 && newZombie.type !== ZombieType.BOSS && Math.random() < 0.04) {
          newZombie.drummer = true;
          newZombie.maxHealth = Math.round(newZombie.maxHealth * 1.4);
          newZombie.health = newZombie.maxHealth;
        } else if (this.terrain.delta && this.nightNumber >= 3 && newZombie.type !== ZombieType.BOSS && Math.random() < 0.05) {
          newZombie.healer = true;
          newZombie.maxHealth = Math.round(newZombie.maxHealth * 1.5);
          newZombie.health = newZombie.maxHealth;
        }
        if (this.terrain.delta && this.dayCycle.isNight && !this.packWarn.some((w) => Math.hypot(w.x - newZombie.x, w.y - newZombie.y) < 450)) {
          this.packWarn.push({ x: newZombie.x, y: newZombie.y, t: 4 });
        }
        if (this.terrain.delta) newZombie.adaptation = this.hordeAdaptation;
        if (this.terrain.delta?.isWet(newZombie.x, newZombie.y)) {
          newZombie.emergeTimer = 1.2;
          this.particles.spawnSplash(newZombie.x, newZombie.y);
          this.wildlife.splash(newZombie.x, newZombie.y, true);
        }
        if (newZombie.type === ZombieType.BOSS) {
          this.sound.playBossRoar();
          this.addShake(12, 0.5);
          this.ui.showEventBanner(`⚠️ ${newZombie.getDisplayName()} TRỒI LÊN TỪ ĐÁY SÔNG!`, 4200);
          this.updateMusicState();
        } else if (Math.random() < 0.2) {
          this.sound.playZombieGroan();
        }
      },
      () => {
        this.terrain.spawnSupplyCrate({ x: this.player.x, y: this.player.y });
        this.sound.playPickup();
        this.ui.showEventBanner('📦 CÓ THÙNG TIẾP TẾ — ĐI THEO MŨI TÊN VÀNG!', 3600);
      },
      () => {
        this.terrain.spawnUplinkZone({ x: this.player.x, y: this.player.y });
        this.sound.playPickup();
        this.ui.showEventBanner('📡 CÓ SÓNG ĐÀI LẠ — ĐỨNG TRONG VÙNG XANH ĐỂ NHẬN $180 VÀ 8 NGỌC TRAI!', 4200);
      }
    );

    if (this.spawner.currentWave > prevWave) {
      this.updateMusicState();
      this.ui.showEventBanner(`⚔️ ĐỢT ${this.spawner.currentWave} ẬP TỚI!`, 2600);
    }

    if (this.spawner.justFinishedWave) {
      this.spawner.justFinishedWave = false;
      if (this.spawner.currentWave >= 5) this.tryUnlockAchievement('WAVE_5');
      if (this.spawner.currentWave >= 10) this.tryUnlockAchievement('WAVE_10');
      if (this.spawner.extractionWindowOpen) {
        this.ui.showEventBanner('🚁 ĐÃ HẠ TRÙM! GIỮ [E] Ở CỘT HIỆU ĐỂ RÚT, HOẶC [Enter] Ở LẠI LIỀU THÊM!', 5500);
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
    if (this.terrain.delta) {
      this.atmosphere.update(dt, this.camera.virtualWidth, this.camera.virtualHeight, this.camera, this.daylight() * (1 - this.weather.intensity), Math.min(1, this.dayCycle.state.darkness / 0.7), this.nightOmens.event === 'KHONG_TRANG', this.weather.wind, leafCountFor(this.graphicsQuality, 26), qualityGates(this.graphicsQuality).kitchenSmoke ? this.parallax.campfires : []);
      if (this.lighting.weatherEnabled) {
        const ev = this.weather.update(dt, this.camera, this.camera.virtualWidth, this.camera.virtualHeight);
        if (ev === 'START') this.ui.showEventBanner('Trời kéo mây giông, mưa sắp đổ xuống sông', 3200);
        else if (ev === 'BOLT') {
          this.sound.playThunder();
          this.addShake(3, 0.3);
          if (this.state === GameState.PLAYING) this.lightningStrike();
        }
      } else if (this.weather.intensity > 0) this.weather.reset();
    }

    this.syncAllUI();
    // Ban do nho DOM chi dung cho map arena: map song da co ban do nho ve trong
    // canvas (renderMiniMap, co cham dinh/rua/kho bau), con #minimapCanvas tren
    // map song von da bi body.river-hud an nen khoi ve vao canvas dang an.
    this.minimapTick += dt;
    const minimapInterval = this.zombies.length > 40 ? 0.1 : 0.05;
    if (!this.terrain.delta && this.minimapTick >= minimapInterval) {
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
      this.silverAmmo
    );
  }

  private handleInput(dt: number) {
    this.dryFireT = Math.max(0, this.dryFireT - dt);
    if (this.input.consumePauseToggle()) {
      this.openPauseMenu();
      return;
    }

    if (this.input.consumeShopToggle()) {
      this.openArmory();
      return;
    }

    if (this.input.consumeControlsToggle()) this.ui.toggleControlsHelp();
    const skipPressed = this.input.consumeSkipIntermission();
    if (skipPressed && this.terrain.delta) {
      if (!this.dayCycle.isNight) this.skipToDusk();
    } else if (skipPressed && this.spawner.isIntermission) {
      if (this.spawner.extractionWindowOpen) {
        this.triggerOverstayProtocol();
      } else {
        this.spawner.skipIntermission();
      }
    }

    const moveDir = this.input.getMovementVector();
    this.player.move(moveDir, dt);
    this.fishing.update(dt, moveDir.x !== 0 || moveDir.y !== 0, this.fishingCtx());

    if (this.input.consumeDash() && this.player.triggerDash(moveDir)) {
      this.addShake(4, 0.14);
    }

    if (this.input.consumeBuildToggle() && this.terrain.delta) {
      this.village.buildMode = !this.village.buildMode;
      this.sound.playReload();
    }
    if (!this.terrain.delta) this.village.buildMode = false;
    if (this.input.consumeDrink()) this.tryDrinkCoconut();
    if (this.input.consumeHook()) this.throwHook();
    if (this.input.consumeTorch() && this.terrain.delta) this.torches.throwTorch(this.torchCtx());
    if (this.input.consumeMap() && this.terrain.delta) this.bigMap = !this.bigMap;
    if (this.input.consumeMark() && this.terrain.delta) {
      const near = this.marks.findIndex((m) => Math.hypot(m.x - this.player.x, m.y - this.player.y) < 60);
      if (near >= 0) {
        this.marks.splice(near, 1);
        this.particles.spawnFloatingText('Nhổ cọc đánh dấu', this.player.x, this.player.y - 60, '#e8dcc0', 11);
      } else {
        if (this.marks.length >= 3) this.marks.shift();
        this.marks.push({ x: this.player.x, y: this.player.y, n: ++this.markN });
        this.sound.playMinePlace();
        this.particles.spawnFloatingText(`Cắm cọc dấu số ${this.markN} (N chỗ cọc để nhổ)`, this.player.x, this.player.y - 60, '#ffb0a0', 11);
      }
    }
    const sk = this.input.consumeSkill();
    if (sk >= 0) this.useSkill(sk);
    if (this.input.consumeDog() && this.terrain.delta) {
      const stay = this.dog.toggleStay();
      this.sound.playBark();
      this.particles.spawnFloatingText(stay ? 'Mực, ngồi đây giữ chỗ!' : 'Mực, lại đây!', this.player.x, this.player.y - 50, '#f0d8a0', 12);
    }
    const clicked = this.input.consumeClick();
    if (this.input.consumeUltimate()) this.tryUseUltimate();
    if (this.input.consumeGrenade()) {
      if (this.village.buildMode) this.village.buildMode = false;
      else this.tryThrowGrenade();
    }
    if (this.input.consumeRightClick()) {
      if (this.village.buildMode) this.village.buildMode = false;
      else if (this.terrain.delta) this.swingMachete();
      else this.tryThrowGrenade();
    }
    if (this.input.consumeMine()) this.tryPlaceLandmine();
    if (this.input.consumeTurret()) this.tryDeployTurret();
    if (this.input.consumeInteract()) this.tryContextInteract();
    if (this.input.consumeExecute()) this.tryGloryExecution();

    let reqWeapon = this.input.consumeWeaponSwitch();
    if (reqWeapon !== null && this.village.buildMode) {
      if (reqWeapon < BUILD_ORDER.length) this.village.selected = BUILD_ORDER[reqWeapon];
      reqWeapon = null;
    }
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
        this.particles.spawnFloatingText('Mua ở ghe hàng rong [B]!', this.player.x, this.player.y - 32, '#94a3b8', 12);
      }
    }

    const cycle = this.input.consumeWeaponCycle();
    if (cycle !== 0 && this.village.buildMode) {
      const i = BUILD_ORDER.indexOf(this.village.selected);
      this.village.selected = BUILD_ORDER[(i + cycle + BUILD_ORDER.length * 4) % BUILD_ORDER.length];
    } else if (cycle !== 0 && this.player.cycleWeapon(cycle)) this.sound.playReload();

    const reloadPressed = this.input.consumeReload();
    if (reloadPressed && this.village.buildMode) {
      this.village.rotated = !this.village.rotated;
    } else if (reloadPressed) {
      const ar = this.player.activeWeapon.tryActiveReload();
      if (ar === 'SUCCESS') {
        this.sound.playActiveReloadSuccess();
        this.particles.spawnFloatingText('⚡ ACTIVE RELOAD! (+35% DMG)', this.player.x, this.player.y - 32, '#2de2e6', 14);
        this.glCompositor.triggerImpulse(0.28);
      } else if (ar === 'FAIL') {
        this.sound.playActiveReloadJam();
        this.particles.spawnFloatingText('KẸT ĐẠN!', this.player.x, this.player.y - 32, '#ef4444', 13);
      } else if (this.player.reload()) {
        this.sound.playReload();
      }
    }

    if (this.village.buildMode) {
      if (clicked) {
        const slot = this.buildBarSlots.find(
          (sl) => this.input.mouseX >= sl.x && this.input.mouseX < sl.x + sl.w && this.input.mouseY >= sl.y && this.input.mouseY < sl.y + sl.h
        );
        if (slot) {
          if (slot.kind !== this.village.selected) {
            this.village.selected = slot.kind;
            this.sound.playReload();
          }
        } else this.tryBuild();
      }
    } else if (this.input.isMouseDown) {
      const shot = this.player.shoot();
      // Vong 19 — cai thien B: het dan hoan toan thi bao ro, khoi bam co vo ich
      if (!shot && this.player.activeWeapon.currentAmmo === 0 && this.player.activeWeapon.reserveAmmo === 0 && !this.player.activeWeapon.isReloading && this.dryFireT <= 0) {
        this.dryFireT = 8;
        this.particles.spawnFloatingText('Hết đạn rồi! Về lò rèn đúc thêm, hoặc rút dao rựa (chuột phải)', this.player.x, this.player.y - 60, '#f87171', 12);
      }
      const quiet = this.player.attachments.has('SILENCER');
      if (shot && this.nests.length && !quiet) this.alertNests(this.player.x, this.player.y, 340);
      if (shot) this.casings++;
      if (shot) {
        this.shootPalm();
        this.shootNest();
      }
      if (shot && !quiet) this.noiseT = 2.2;
      if (shot) {
        if (shot.isRailgunShot) {
          this.fireRailgunBeam(shot.barrelPos.x, shot.barrelPos.y, this.player.aimAngle, shot.damage, shot.isCrit, shot.isAwakened);
        } else if (shot.bullets.length > 0) {
          const inf = this.player.activeWeapon.infusion;
          for (const b of shot.bullets) {
            b.infusion = inf;
            if (this.silverAmmo > 0) {
              this.silverAmmo--;
              b.isSilver = true;
              b.color = '#e8ecf4';
              if (this.silverAmmo === 0) this.particles.spawnFloatingText('Hết đạn bạc rồi, về lò rèn đúc thêm', this.player.x, this.player.y - 60, '#e8ecf4', 11);
            }
            if (this.onTower) {
              b.range *= 1.35;
              b.z += 62;
            }
            this.bullets.push(b);
          }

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
        if (qualityGates(this.graphicsQuality).combatSparks) this.particles.spawnSparks(z.x, z.y, 6);
        this.particles.spawnFloatingText(
          isCrit ? `TRÚNG HIỂM -${damage}!` : `-${damage}`,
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
          this.particles.spawnFloatingText(`TÁCH -${splitDmg}`, z2.x, z2.y - 14, '#2de2e6', 12);
          if (z2.isDead) this.onZombieKilled(z2);
          if (++prisms >= 2) break;
        }
      }
    }

    this.particles.spawnBeam(startX, startY - AIM_HEIGHT, endX, endY - AIM_HEIGHT, isCrit ? '#fde047' : '#e879f9', isCrit ? 11 : 8);
  }

  private tryUseUltimate() {
    if (this.player.ultimateCooldownTimer > 0) {
      this.particles.spawnFloatingText(`Chưa lấy lại sức (${Math.ceil(this.player.ultimateCooldownTimer)} giây)`, this.player.x, this.player.y - 30, '#94a3b8', 12);
      return;
    }

    const op = this.player.operator;
    this.player.ultimateCooldownTimer = op.ultimateCooldown;

    if (op.id === 'VANGUARD') {
      const target = this.input.hasMouseMoved
        ? this.camera.screenToWorld(this.input.mouseX, this.input.mouseY)
        : { x: this.player.x + Math.cos(this.player.aimAngle) * 200, y: this.player.y + Math.sin(this.player.aimAngle) * 200 };
      this.ui.showEventBanner('🎆 PHÁO CỨU HỘ — TRÁNH XA VÒNG ĐỎ!', 2400);
      this.sound.playGrenadeThump();
      this.ultFx.flaresFrom(this.player.x, this.player.y, 3);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const ox = target.x + (i === 0 ? 0 : Math.cos(ang) * 95);
        const oy = target.y + (i === 0 ? 0 : Math.sin(ang) * 95);
        this.terrain.addOrbitalStrike(ox, oy, 0.8 + i * 0.35, 520, 185);
      }
    } else if (op.id === 'TECHNICIAN') {
      this.ui.showEventBanner('⚡ CHẬP ẮC QUY GHE!', 2200);
      this.sound.playTeslaZap();
      this.addShake(11, 0.3);
      this.lighting.addFlash(this.player.x, this.player.y, 440);
      this.ultFx.shortBattery(this.player.x, this.player.y, 380);
      const targets = this.zombieGrid.query(this.player.x, this.player.y, 380);
      for (const z of targets) {
        if (z.isDead) continue;
        if (MathUtils.distance(this.player.x, this.player.y, z.x, z.y) <= 380) {
          this.particles.spawnLightningArc(this.player.x, this.player.y, z.x, z.y, '#bde8ff');
          z.applyStun(2.8);
          z.takeDamage(210, MathUtils.angle(this.player.x, this.player.y, z.x, z.y), 250);
          if (z.isDead) this.onZombieKilled(z);
        }
      }
    } else if (op.id === 'PYRO') {
      this.ui.showEventBanner('🔥 VÒNG LỬA ĐỐT ĐỒNG!', 2400);
      this.sound.playExplosion();
      this.addShake(11, 0.3);
      this.ultFx.fireRing(this.player.x, this.player.y, 170);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const fx = this.player.x + Math.cos(a) * 125;
        const fy = this.player.y + Math.sin(a) * 125;
        this.terrain.addFireZone(fx, fy, 105, 7.0, 68);
      }
    } else {
      // PHANTOM: Út Bóng holds her breath and the world slows around her heartbeat
      this.ui.showEventBanner('🫁 NÍN THỞ — THỜI GIAN CHẬM LẠI', 2600);
      this.heartbeatTimer = 0;
      this.sound.playBulletTime();
      this.player.bulletTimeTimer = 4.5;
    }
  }

  private tryThrowGrenade() {
    if (this.player.grenades <= 0) {
      this.particles.spawnFloatingText('Hết lựu đạn, chờ chút sẽ có lại', this.player.x, this.player.y - 28, '#f87171', 12);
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
      this.particles.spawnFloatingText('Hết mìn! Mua ở ghe hàng rong [B]', this.player.x, this.player.y - 28, '#f87171', 12);
      return;
    }
    this.player.landmines--;
    this.terrain.addLandmine(this.player.x, this.player.y);
    this.sound.playMinePlace();
    this.particles.spawnFloatingText('ĐÃ ĐẶT MÌN!', this.player.x, this.player.y - 28, '#fbbf24', 13);
  }

  private tryDeployTurret() {
    if (this.player.turrets <= 0) {
      this.particles.spawnFloatingText('Hết tháp súng! Mua ở ghe hàng rong [B]', this.player.x, this.player.y - 28, '#f87171', 12);
      return;
    }
    this.player.turrets--;
    this.terrain.addTurret(this.player.x, this.player.y, this.player.modifiers.turretPowerMult);
    this.sound.playMinePlace();
    this.particles.spawnFloatingText('ĐÃ DỰNG THÁP SÚNG!', this.player.x, this.player.y - 30, '#38bdf8', 13);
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
    this.particles.spawnFloatingText('⚔️ KẾT LIỄU! +20 ÁO TƠI · ĐẦY BĂNG', best.x, best.y - 34, '#ffb800', 14);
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


  // ------------------------------------------------------------------ village kit, the dog, storms and night events

  private nodeUsable(n: ResNode): boolean {
    const d = this.terrain.delta;
    return !!d && d.depthAt(n.x, n.y) < 0.012;
  }

  /** Point on the ground under the cursor, snapped, for build placement */
  private buildPoint(): { x: number; y: number } {
    const w = this.input.hasMouseMoved
      ? this.camera.screenToWorld(this.input.mouseX, this.input.mouseY)
      : { x: this.player.x + Math.cos(this.player.aimAngle) * 80, y: this.player.y + Math.sin(this.player.aimAngle) * 80 };
    return { x: Math.round(w.x / 8) * 8, y: Math.round(w.y / 8) * 8 };
  }

  /** Vong 19 — cai thien D: tam tac dung cua cong trinh co vong pham vi (de ve vong xem truoc khi dung) */
  private buildRange(k: BuildKind): number {
    if (k === 'THAP') return 430;
    if (k === 'BU_NHIN') return 300;
    if (k === 'HO_PHAP') return 260;
    if (k === 'DEN') return 120;
    return 0;
  }

  private placeFree(x: number, y: number, pad: number = 14): boolean {
    if (x < 60 || y < 150 || x > this.terrain.worldWidth - 60 || y > this.terrain.worldHeight - 60) return false;
    for (const w of this.terrain.walls) {
      if (w.isParapet) continue;
      if (x > w.x - pad && x < w.x + w.width + pad && y > w.y - pad && y < w.y + w.height + pad) return false;
    }
    for (const b of this.terrain.barricades) {
      if (!b.isDestroyed && x > b.x - pad && x < b.x + b.width + pad && y > b.y - pad && y < b.y + b.height + pad) return false;
    }
    return true;
  }

  private canPlaceAt(k: BuildKind, x: number, y: number): boolean {
    return this.placeProblem(k, x, y) === null;
  }

  /** Why a blueprint can't go at (x, y), or null when it can */
  private placeProblem(k: BuildKind, x: number, y: number): string | null {
    const d = this.terrain.delta;
    if (!d) return 'Không dựng được ở đây';
    if (Math.hypot(x - this.player.x, y - this.player.y) > 280) return 'Xa quá, lại gần hơn';
    if (!this.placeFree(x, y)) return 'Vướng nhà hoặc rào';
    if (k === 'HOA_DANG') return d.depthAt(x, y) > 0.03 ? null : 'Hoa đăng phải thả xuống nước';
    if (d.depthAt(x, y) > (BLUEPRINTS[k].wet ? 0.12 : 0.01)) return 'Chỗ này ngập nước';
    if (this.village.traps.some((t) => Math.hypot(t.x - x, t.y - y) < 40)) return 'Sát công trình khác quá';
    if (this.terrain.turrets.some((t) => Math.hypot(t.x - x, t.y - y) < 40)) return 'Sát công trình khác quá';
    if (k === 'RAO' || k === 'TUONG') {
      const b = this.village.fenceBox(x, y);
      for (const [cx, cy] of [
        [b.x, b.y],
        [b.x + b.w, b.y],
        [b.x, b.y + b.h],
        [b.x + b.w, b.y + b.h],
      ]) {
        if (!this.placeFree(cx, cy, 4)) return 'Rào vướng nhà hoặc rào khác';
        if (d.depthAt(cx, cy) > 0.01) return 'Rào không cắm được dưới nước';
      }
      const p = this.player;
      if (p.x > b.x - 16 && p.x < b.x + b.w + 16 && p.y > b.y - 16 && p.y < b.y + b.h + 16) return 'Đang đứng chắn chỗ rào';
    }
    return null;
  }

  private costText(k: BuildKind): string {
    const c = BLUEPRINTS[k].cost;
    return RES_ORDER.filter((r) => c[r])
      .map((r) => `${c[r]} ${RES_NAME[r].toLowerCase()}`)
      .join(', ');
  }

  private tryBuild() {
    const k = this.village.selected;
    const bp = BLUEPRINTS[k];
    const p = this.buildPoint();
    if (!this.village.canAfford(k)) {
      this.particles.spawnFloatingText(`Thiếu đồ: cần ${this.costText(k)}`, this.player.x, this.player.y - 40, '#f8a070', 12);
      return;
    }
    const problem = this.placeProblem(k, p.x, p.y);
    if (problem) {
      this.particles.spawnFloatingText(problem, p.x, p.y - 30, '#f8a070', 12);
      return;
    }
    if (k === 'CAU_KHI') {
      const span = this.findBridgeSpan(p.x, p.y);
      if (!span) {
        this.particles.spawnFloatingText('Không thấy bờ bên kia trong tầm bắc cầu', p.x, p.y - 30, '#f8a070', 12);
        return;
      }
      this.village.pay(k);
      this.monkeyBridges.push(span);
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('Bắc xong cây cầu khỉ', p.x, p.y - 34, '#e8d07a', 12);
      return;
    }
    this.village.pay(k);
    if (k === 'RAO') {
      const b = this.village.fenceBox(p.x, p.y);
      const bar = this.terrain.addBarricade(b.x, b.y, b.w, b.h, 320);
      bar.bamboo = true;
      this.flowField.markDirty();
    } else if (k === 'TUONG') {
      const b = this.village.fenceBox(p.x, p.y);
      const bar = this.terrain.addBarricade(b.x, b.y, b.w, b.h, 960);
      bar.mud = true;
      this.flowField.markDirty();
    } else if (k === 'THAP') {
      this.terrain.addTurret(p.x, p.y, this.player.modifiers.turretPowerMult);
    } else if (k === 'HOA_DANG') {
      this.drifts.push({ id: this.driftId++, kind: 'LANTERN', x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * 12, life: 90, beached: false });
      this.rebuildLightPoints();
    } else {
      this.village.addTrap(k, p.x, p.y);
      if (k === 'LU_DAU') this.chemistry.paintDisc(p.x, p.y, 95, CHEM_OIL, 600);
      if (k === 'DEN' || k === 'LUA') this.rebuildLightPoints();
      if (k === 'SUNG_BAY') this.village.traps[this.village.traps.length - 1].blood = this.player.aimAngle;
      if (k === 'MUOI') this.village.traps[this.village.traps.length - 1].blood = this.village.rotated ? 1 : 0;
    }
    this.sound.playMinePlace();
    this.addShake(2, 0.08);
    this.particles.spawnFloatingText(`Dựng ${bp.name.toLowerCase()}`, p.x, p.y - 34, '#e8d07a', 12);
  }

  private tryDrinkCoconut() {
    if (!this.terrain.delta) return;
    if (this.village.res.DUA <= 0) {
      this.particles.spawnFloatingText('Hết dừa rồi', this.player.x, this.player.y - 36, '#94a3b8', 12);
      return;
    }
    if (this.player.health >= this.player.maxHealth && this.hunger > 70 && this.heat < 40) {
      this.particles.spawnFloatingText('Còn khỏe, để dành trái dừa', this.player.x, this.player.y - 36, '#94a3b8', 12);
      return;
    }
    this.village.res.DUA--;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
    this.eat(30);
    this.heat = Math.max(0, this.heat - 45);
    this.sound.playPickup();
    this.particles.spawnFloatingText('Uống nước dừa, ăn cơm dừa · +25 máu, đỡ đói', this.player.x, this.player.y - 36, '#9fe8a8', 13);
  }

  private nodeVerb(n: ResNode): string {
    return n.kind === 'TRE' ? 'CHẶT TRE' : n.kind === 'DAU' ? 'LẤY DẦU' : n.kind === 'SAT' ? 'NHẶT SẮT VỤN' : 'HÁI DỪA';
  }

  /** Water just ahead of the player on the bank, where a line can be cast (day only) */
  /** Vong 14 — bay ca thoi loi: dang dung tren bai bun lo ra luc nuoc rong, gan mep nuoc rut */
  private onMudFlat(): boolean {
    const d = this.terrain.delta;
    if (!d) return false;
    const p = this.player;
    if (d.depthAt(p.x, p.y) > 0.01) return false;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (d.depthAt(p.x + Math.cos(a) * 180, p.y + Math.sin(a) * 180) > 0.04) return true;
    }
    return false;
  }

  /** Vong 14 — ngay cung Ong Tao: ngay 7, 14, 21... cua chuyen di */
  private taoDay(): boolean { return (this.nightNumber + 1) % 7 === 0; }

  /** Đêm rằm: đốt đèn trời ở sân đình, ma lai đang lảng vảng thì bay đi, cả làng hết sợ đêm đó */
  private lightFullMoonLantern() {
    const res = this.village.res;
    if (res.DAU < 1 || res.TRE < 1) {
      this.particles.spawnFloatingText('Đốt đèn trời cần 1 dầu và 1 tre', this.player.x, this.player.y - 60, '#f87171', 11);
      return;
    }
    res.DAU--;
    res.TRE--;
    this.fullMoonLanterns++;
    this.fullMoonDay = this.nightNumber;
    this.maLai = [];
    this.fear = 0;
    if (this.dinh) this.skyLanterns.push({ x: this.dinh.x, y: this.dinh.y - 40, h: 30, t: 0 });
    this.sound.playAchievement();
    this.ui.showEventBanner(
      `🏮 Đèn trời bay lên giữa trăng rằm (${this.fullMoonLanterns}/3). Ma lai tránh xa, cả làng thở phào nhẹ nhõm.`,
      4500
    );
  }

  /** Prompt E khi nhiều vật gần nhau: bấm O đổi ưu tiên giữa điểm truyện và đồ gần */
  private updatePromptCycle() {
    if (!this.input.consumePromptCycle()) return;
    if (this.promptNearbyCount <= 1) {
      this.promptCycle = 0;
      return;
    }
    this.promptCycle = (this.promptCycle + 1) % 2;
    this.particles.spawnFloatingText(
      this.promptCycle === 1 ? 'Đổi vật: ưu tiên đồ gần (nguyên liệu, lờ, tổ)' : 'Đổi vật: ưu tiên điểm truyện',
      this.player.x,
      this.player.y - 60,
      '#e8d07a',
      11
    );
  }

  /** Bến đò đưa dân: 14 s chèo qua sông, Người Chìm tới gần xuồng là mất một người, tới bờ thì thưởng theo số người còn lại */
  private updateFerryTrip(dt: number) {
    const trip = this.ferryTrip;
    if (!trip || this.player.isDead) return;
    trip.t -= dt;
    const near = this.zombies.find((z) => !z.isDead && z.emergeTimer <= 0 && Math.hypot(z.x - this.player.x, z.y - this.player.y) < 90);
    if (near) {
      trip.count--;
      this.ferryDamaged = true;
      near.x += (near.x - this.player.x) * 0.5;
      this.particles.spawnFloatingText('Người Chìm níu xuồng, một bà con bị kéo xuống nước! Xuồng bị thủng, sáng mai vá 1 tre mới chở được.', this.player.x, this.player.y - 60, '#ff9a7a', 12);
      this.sound.playSplashBig();
      if (trip.count <= 0) {
        this.ferryTrip = null;
        this.ui.showEventBanner('🛶 Chuyến đò hỏng rồi, không ai qua được sông hôm nay.', 4000);
        return;
      }
    }
    if (trip.t <= 0) {
      this.ferryTrip = null;
      const pay = trip.count * 25;
      this.player.cash += pay;
      this.deeds += trip.count;
      this.fear = Math.max(0, this.fear - 10);
      this.sound.playAchievement();
      this.particles.spawnFloatingText(`Đưa ${trip.count} bà con qua sông an toàn: +$${pay}`, this.player.x, this.player.y - 60, '#f0d890', 12);
    }
  }

  /** E with no point of interest near: gather from a node, or pet the dog */
  private tryVillageInteract(): boolean {
    if (!this.terrain.delta) return false;
    const p = this.player;
    const pond = this.village.traps.find((t) => t.kind === 'AO_CA' && !t.fed && Math.hypot(t.x - p.x, t.y - p.y) < 56);
    if (pond && !this.dayCycle.isNight) {
      if (this.pantry.GAO < 1) {
        this.particles.spawnFloatingText('Cho cá ăn cần 1 lon gạo', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.pantry.GAO--;
      pond.fed = true;
      this.sound.playClickSplash();
      this.particles.spawnFloatingText('Rải cám, cá đớp lốp bốp · sáng mai tát được nhiều', pond.x, pond.y - 40, '#e8d07a', 11);
      return true;
    }
    const wreck = this.nearWreck();
    if (wreck) {
      this.lootWreck(wreck);
      return true;
    }
    // Dân kể chuyện bên bếp lửa: chiều tối (0.45–0.52) ngồi nghe một lúc thì bớt sợ và biết trước điềm đêm
    if (this.atHearth() && this.dayCycle.isNight && this.firesideDay !== this.nightNumber && this.people.some((v) => v.state !== 'TAKEN')) {
      this.firesideDay = this.nightNumber;
      this.fear = Math.max(0, this.fear - 20);
      this.sound.playPickup();
      // Nghe chuyen ma xong biet diem dem mai: gieo som diem cua dem sau, de sang mai crossed(0.4) khong gieo de len
      if (!this.nightOmens.foreEvent) {
        const pool: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM'];
        if (this.lighting.weatherEnabled) pool.push('GIONG');
        const pick = pool.filter((e) => e !== this.nightOmens.lastEvent);
        this.nightOmens.foreEvent = pick[Math.floor(Math.random() * pick.length)];
      }
      const stories = [
        'Bà Tư kể: hồi đó có con ma da dưới bến, cứ đêm rằm là nó ngồi chải tóc trên cầu, ai đi ngang mà chào nó là nó cười theo về tới nhà.',
        'Ông Sáu kể: cây đa đầu làng có ông thần giữ, đêm nào nghe tiếng ru con dưới gốc đa thì đừng có lại gần, cứ đi thẳng về nhà mà ngủ.',
        'Cô Hai kể: có con ma trơi lạc đường, nó cứ đi theo ánh đèn dầu, nhà nào quên tắt đèn là sáng ra thấy dấu chân ướt trước cửa.',
      ];
      const omenLabel: Record<string, string> = { NONE: 'trời yên, sông lặng', SUONG: 'SƯƠNG MÙ — sương trắng xóa bờ sông', TRANG_MAU: 'TRĂNG MÁU — chúng kéo lên đông gấp bội', TRIEU_CUONG: 'TRIỀU CƯỜNG — nước tràn vô tới sân', GIONG: 'GIÔNG SÉT — sấm sét đầy trời', KHONG_TRANG: 'KHÔNG TRĂNG — tối đen như mực', TRANG_RAM: 'TRĂNG RẰM — sáng vằng vặc, núp bụi cũng không qua mắt tụi nó' };
      const story = stories[Math.floor(Math.random() * stories.length)];
      this.ui.showNoteCard('Chuyện ma bên bếp lửa', story + '\n\nĐêm mai: ' + (omenLabel[this.nightOmens.foreEvent ?? 'NONE'] ?? 'trời yên, sông lặng') + '.', true, 1, 1, 'Nghe kể');
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
      this.particles.spawnFloatingText('Ngồi quây quần bên bếp lửa nghe chuyện ma: bớt 20 sợ, +10 máu, biết điềm đêm mai', this.player.x, this.player.y - 70, '#ffb04a', 12);
      return true;
    }
    if (this.atHearth() && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.45 && this.dayCycle.time01 < 0.52 && this.storyDay !== this.nightNumber && this.people.some((v) => v.state !== 'TAKEN')) {
      this.storyDay = this.nightNumber;
      this.fear = Math.max(0, this.fear - 25);
      const omenLabel: Record<string, string> = { NONE: 'trời yên, sông lặng', SUONG: 'SƯƠNG MÙ — sương trắng xóa bờ sông', TRANG_MAU: 'TRĂNG MÁU — chúng kéo lên đông gấp bội', TRIEU_CUONG: 'TRIỀU CƯỜNG — nước tràn vô tới sân', GIONG: 'GIÔNG SÉT — sấm sét đầy trời', KHONG_TRANG: 'KHÔNG TRĂNG — tối đen như mực', TRANG_RAM: 'TRĂNG RẰM — sáng vằng vặc, núp bụi cũng không qua mắt tụi nó' };
      const story = ['Ngày xưa, bà ngoại tui kể: nước đen lên là ma trơi bay thành hàng, ai đi theo mà không cầm đèn thì về không được.', 'Ông Sáu kể hồi trẻ đi ghe đêm, nghe tiếng ai gọi tên mình dưới sông — không trả lời thì sống, trả lời thì chìm.', 'Bà Tư kể đêm trăng máu, cả làng phải đốt đuốc quanh sân, không thì Người Chìm bò vô tới cửa.'][Math.floor(Math.random() * 3)];
      const folkLine = this.foreFolk ? `\n\nCòn có thứ trong truyện sắp trồi lên đêm nay, ráng nhớ lời ông thầy bói dặn.` : '';
      this.ui.showNoteCard('Chuyện bên bếp lửa', `${story}\n\nĐêm nay: ${omenLabel[this.nightOmens.foreEvent ?? 'NONE'] ?? 'trời yên, sông lặng'}.${folkLine}`, true, 1, 1, 'Nghe kể');
      this.particles.spawnFloatingText('Ngồi nghe chuyện bên bếp lửa: bớt sợ, biết trước điềm đêm nay', p.x, p.y - 60, '#ffd27a', 12);
      return true;
    }
    if (this.atHearth() && (this.bestDish() || this.hunger < 60)) return this.cook();
    const tree = this.banyans.find((b) => Math.hypot(b.x - p.x, (b.y - p.y) * 1.3) < BANYAN_REACH + 20);
    if (tree && !this.dayCycle.isNight) {
      if (tree.cutDay === this.nightNumber) {
        this.particles.spawnFloatingText('Rễ mới chặt hôm nay, mai quay lại', p.x, p.y - 40, '#94a3b8', 11);
      } else {
        tree.cutDay = this.nightNumber;
        this.village.res.TRE += 2;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Chặt mấy sợi rễ đa: +2 tre (khấn xin ông đa trước)', p.x, p.y - 40, '#e8d07a', 11);
      }
      return true;
    }
    if (!this.hasSkiff && this.raftT <= 0 && this.nearBanana()) {
      if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Kết bè cần 1 tre làm nẹp', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.village.res.TRE--;
      this.raftT = 50;
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('Đốn mấy thân chuối kết bè: thả trôi qua sông được chừng một lát', p.x, p.y - 50, '#c8d090', 12);
      return true;
    }
    // Vong 19 — va xuong ben do: xuong bi niu thung thi sang sau E va 1 tre moi cho do duoc
    if (this.hasSkiff && this.atPierEnd() && !this.dayCycle.isNight && this.ferryDamaged) {
      if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Vá xuồng thủng cần 1 tre', p.x, p.y - 40, '#f87171', 11);
      } else {
        this.village.res.TRE -= 1;
        this.ferryDamaged = false;
        this.sound.playMinePlace();
        this.particles.spawnFloatingText('Vá kín đáy xuồng rồi, hôm nay chở đò được lại', p.x, p.y - 40, '#e8dcc0', 11);
      }
      return true;
    }
    if (this.hasSkiff && this.atPierEnd() && !this.dayCycle.isNight && this.ferryTripDay !== this.nightNumber && !this.ferryTrip) {
      const alive = this.people.filter((v) => v.state !== 'TAKEN').length;
      if (alive < 2) {
        this.particles.spawnFloatingText('Làng còn ít người quá, hôm nay không ai cần qua sông', p.x, p.y - 40, '#c8b890', 11);
        return true;
      }
      const count = Math.min(3, alive);
      this.ferryTrip = { count, t: 14 };
      this.ferryTripDay = this.nightNumber;
      this.sound.playMinePlace();
      this.particles.spawnFloatingText(`Đưa ${count} bà con qua sông: chèo lẹ, coi chừng Người Chìm níu xuồng!`, p.x, p.y - 50, '#e8d07a', 12);
      return true;
    }
    if (!this.hasSkiff && this.atPierEnd()) {
      const res = this.village.res;
      const boatTre = this.crafts.has('GHE') ? 2 : 4;
      const boatDau = this.crafts.has('GHE') ? 0 : 1;
      if (res.TRE < boatTre || res.DAU < boatDau) {
        this.particles.spawnFloatingText('Đóng ghe cần 4 tre và 1 dầu trét', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      res.TRE -= boatTre;
      res.DAU -= boatDau;
      this.hasSkiff = true;
      this.sound.playAchievement();
      this.ui.showEventBanner('🛶 Đóng xong chiếc xuồng ba lá, trét dầu kín đáy. Giờ chèo qua sông được rồi (coi chừng ban đêm).', 4500);
      return true;
    }
    const door = this.nearDoor();
    // ghé nhà hàng xóm: by daylight, when someone is home, drop in once a day for a bite or a gift
    const di = door ? this.doors.indexOf(door) : -1;
    if (door && !this.dayCycle.isNight && this.visitDay !== this.nightNumber && this.people.some((v) => v.house === di && v.state === 'HOME')) {
      this.visitDay = this.nightNumber;
      const r = Math.random();
      if (r < 0.4) {
        this.eat(20);
        this.particles.spawnFloatingText('Ghé chơi, chủ nhà dọn chén cơm với cá kho mời ăn: +20 bụng', door.x, door.y - 70, '#f0e0b0', 11);
      } else if (r < 0.7) {
        this.player.cash += 8;
        this.particles.spawnFloatingText('Bà chủ nhà dúi cho mấy đồng mua thuốc lá: +$8', door.x, door.y - 70, '#f0e0b0', 11);
      } else if (r < 0.85) {
        this.village.res.DUA++;
        this.particles.spawnFloatingText('Ông chủ nhà cho trái dừa xiêm: +1 dừa', door.x, door.y - 70, '#f0e0b0', 11);
      } else {
        this.fear = 0;
        this.particles.spawnFloatingText('Ngồi uống ly trà, nghe kể chuyện xưa: lòng nhẹ tênh', door.x, door.y - 70, '#f0e0b0', 11);
      }
      this.sound.playPickup();
      return true;
    }
    // Vong 11 — lop mai nha dot mua mua: E o cua nha dot, lop 1 tre truoc toi
    if (door && !this.dayCycle.isNight && this.leakyHouses.has(di)) {
      // Vong 14 — trong dua nuoc: lop bang la dua thi khong ton tre, mai la dua khong dot mua mua sau nua
      if (this.nipaLeaves >= 1) {
        this.nipaLeaves--;
        this.leakyHouses.delete(di);
        this.nipaRoofed.add(di);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Lợp lá dừa nước kín mái dột (còn ' + this.nipaLeaves + ' tàu lá) · mái lá dừa không dột mùa mưa sau nữa', door.x, door.y - 60, '#a8d8a0', 11);
        return true;
      }
      if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Lợp mái dột cần 1 tre', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.village.res.TRE--;
      this.leakyHouses.delete(di);
      this.sound.playPickup();
      this.particles.spawnFloatingText('Lợp tre kín mái dột · đêm nay nhà này khô ráo, dân trong nhà không ốm', door.x, door.y - 60, '#a8d8f0', 11);
      return true;
    }
    if (door && door.hp < 20) {
      if (this.village.res.TRE < 1) {
        this.particles.spawnFloatingText('Chèn cửa cần 1 tre', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.village.res.TRE--;
      door.hp = Math.min(20, door.hp + 6);
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Chèn cửa bằng cây tre · cửa chịu được ${Math.round(door.hp)} giây`, door.x, door.y - 60, '#f0e0b0', 11);
      return true;
    }
    if (door && !this.dayCycle.isNight && !this.floodedHouses.has(di) && !this.brickHouses.has(di) && this.bricks >= 2) {
      // Nhà gạch: ốp gạch quanh chân nhà, từ nay không ngập khi triều cường, không bén lửa khi cháy lan
      this.bricks -= 2;
      this.brickHouses.add(di);
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('Ốp gạch quanh chân nhà · từ nay nhà này không ngập, không bén lửa', door.x, door.y - 60, '#e08a5a', 11);
      return true;
    }
    if (door && !this.dayCycle.isNight && !this.coupletDoors.includes(di) && !this.ghostLanternDoors.includes(di) && this.couplets > 0) {
      // Cau doi Tet dan cua: dem nay Nguoi Chim ne cua nay nhu den long ma, ma khong ton dau
      this.couplets--;
      this.coupletDoors.push(di);
      this.deeds++;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Dán câu đối đỏ trước cửa · đêm nay Người Chìm né cửa này, dân đi ngang khen "nhà này có chữ" (+1 công đức)', door.x, door.y - 60, '#e84a3a', 12);
      return true;
    }
    if (door && !this.dayCycle.isNight && !this.ghostLanternDoors.includes(di)) {
      // Den long ma o cho dem: treo truoc cua nha, mot dem duoi Nguoi Chim khoi cua do
      if (this.village.res.DAU < 1) {
        this.particles.spawnFloatingText('Treo den long ma can 1 dau', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.village.res.DAU--;
      this.ghostLanternDoors.push(di);
      this.rebuildLightPoints();
      this.sound.playPickup();
      this.particles.spawnFloatingText('Treo den long ma truoc cua · dem nay Nguoi Chim ne cua nay', door.x, door.y - 60, '#ffb84d', 12);
      return true;
    }
    if (door && !this.dayCycle.isNight && !this.floodedHouses.has(di) && !this.dikes.has(di)) {
      // Đê bao chống lũ: đắp đất quanh nhà thấp, đêm lũ tới thì đê vỡ thay cho nhà ngập
      const broken = this.dikeBroken.has(di);
      const cost = broken ? 1 : 2;
      if (this.village.res.TRE < cost) {
        this.particles.spawnFloatingText(broken ? 'Sửa đê cần 1 tre' : 'Đắp đê bao cần 2 tre', p.x, p.y - 40, '#f87171', 12);
        return true;
      }
      this.village.res.TRE -= cost;
      this.dikes.add(di);
      this.dikeBroken.delete(di);
      this.sound.playPickup();
      this.particles.spawnFloatingText(broken ? 'Sửa lại đê bao quanh nhà · đêm lũ tới đê sẽ vỡ thay nhà' : 'Đắp đê bao quanh nhà · đêm lũ tới đê sẽ vỡ thay nhà', door.x, door.y - 60, '#d8b078', 11);
      return true;
    }
    // the coop gate: open to herd the ducks in, shut to keep the drowned out
    if (this.pen && this.nearGate()) {
      const pen = this.pen;
      pen.gateOpen = !pen.gateOpen;
      pen.bash = 0;
      this.sound.playPickup();
      this.particles.spawnFloatingText(pen.gateOpen ? 'Mở cổng chuồng' : 'Cài cổng chuồng lại', pen.x + pen.w / 2, pen.y + pen.h - 44, '#f0e0b0', 11);
      return true;
    }
    const fb = this.morningFish.find((b) => !b.sold && Math.hypot(b.x - p.x, b.y - p.y) < 190);
    if (fb) {
      if (p.cash < 5) {
        this.particles.spawnFloatingText('Không đủ $5 mua cá tươi', fb.x, fb.y - 80, '#f87171', 12);
        return true;
      }
      p.cash -= 5;
      fb.sold = true;
      this.pantry.CA += 1;
      this.eat(25);
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Mua cá tươi buổi sáng: -$5, +1 cá vô bếp, no bụng (còn ${this.morningFish.filter((b) => !b.sold).length} ghe chưa ghé mua)`, fb.x, fb.y - 80, '#e8d07a', 12);
      this.bumpRequest('MARKET');
      return true;
    }
    const mb = this.market.find((b) => !b.sold && Math.hypot(b.x - p.x, b.y - p.y) < 190);
    if (mb) {
      // Vong 14 — dan gio tre ban cho: ghe cho mua gio tre $12/gio, ban xong roi moi mua do nhu thuong
      if (this.baskets > 0) {
        const n = this.baskets;
        const per = this.nightMarketNight === this.nightNumber ? 18 : 12;
        this.baskets = 0;
        this.player.cash += n * per;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bán ' + n + ' giỏ tre ở chợ nổi: +$' + (n * per) + (per > 12 ? ' (phiên rằm, giỏ tre bán đắt hơn)' : ''), mb.x, mb.y - 80, '#e8d07a', 12);
        this.bumpRequest('MARKET');
        return true;
      }
      const good = MARKET_GOODS[mb.kind];
      const price = this.nightMarketNight === this.nightNumber ? good.price * 2 : this.festival === 'CHO_HOA' ? Math.ceil(good.price / 2) : good.price;
      if (p.cash < price) {
        this.particles.spawnFloatingText(`Không đủ $${price}`, mb.x, mb.y - 80, '#f87171', 12);
        return true;
      }
      if (mb.kind === 'GEAR' && !this.giveAttachment('Mua ở chợ nổi')) {
        this.particles.spawnFloatingText('Súng đủ đồ chế rồi', mb.x, mb.y - 80, '#c8b890', 11);
        return true;
      }
      if (mb.kind === 'PHAO' && this.firecrackers >= 5) {
        this.particles.spawnFloatingText('Mang đủ 5 pháo rồi, đốt bớt đi đã', mb.x, mb.y - 80, '#c8b890', 11);
        return true;
      }
      p.cash -= price;
      mb.sold = true;
      this.sound.playPickup();
      if (mb.kind === 'FOOD') this.eat(45);
      else if (mb.kind === 'TRE') this.village.res.TRE += 3;
      else if (mb.kind === 'DAU') this.village.res.DAU += 2;
      else if (mb.kind === 'SAT') this.village.res.SAT += 2;
      else if (mb.kind === 'CHARM') this.giveCharm('Mua ở chợ nổi');
      else if (mb.kind === 'DAN') for (const w of p.weapons) w.addReserveAmmo(w.config.magazineSize);
      else if (mb.kind === 'HIEM') {
        this.village.res.SAT += 2;
        this.village.res.DAU += 2;
        this.village.res.TRE += 1;
      } else if (mb.kind === 'CAU_DOI') this.couplets++;
      else if (mb.kind === 'PHAO') this.firecrackers++;
      this.particles.spawnFloatingText(`Mua ${good.name.toLowerCase()}: -$${price}`, mb.x, mb.y - 80, '#e8d07a', 12);
      this.bumpRequest('MARKET');
      return true;
    }
    const sluice = this.sluices.find((s) => Math.hypot(s.x - p.x, s.y - p.y) < 56);
    if (sluice) {
      sluice.open = !sluice.open;
      this.sound.playReload();
      this.addShake(3, 0.3);
      this.particles.spawnFloatingText(sluice.open ? 'Quay mở cống · nước sông ào vô ruộng' : 'Đóng cống · nước rút dần', sluice.x, sluice.y - 80, sluice.open ? '#9fd8e8' : '#c8b890', 12);
      return true;
    }
    const tomb = this.tombs.find((t) => Math.hypot(t.x - p.x, t.y - p.y) < 50);
    if (tomb) {
      if (this.dayCycle.isNight) this.particles.spawnFloatingText('Đêm hôm, để sáng mai hãy thắp nhang', tomb.x, tomb.y - 60, '#c8b890', 11);
      else if (tomb.tendedDay === this.nightNumber) this.particles.spawnFloatingText('Hôm nay thắp nhang rồi', tomb.x, tomb.y - 60, '#c8b890', 11);
      else if (this.village.res.DUA <= 0) this.particles.spawnFloatingText('Cần một trái dừa làm lễ', tomb.x, tomb.y - 60, '#f87171', 11);
      else {
        this.village.res.DUA--;
        tomb.tendedDay = this.nightNumber;
        this.blessedNight = this.nightNumber + 1;
        this.fear = Math.max(0, this.fear - 20);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Thắp nhang khấn ông bà · đêm nay được phù hộ, bớt sợ', tomb.x, tomb.y - 60, '#ffd27a', 12);
        this.bumpRequest('TOMB');
      }
      return true;
    }
    const vendor = this.boats.find((b) => b.vendor && !b.sold && Math.hypot(b.x - p.x, b.y - p.y) < 190);
    if (vendor) {
      if (p.cash < 10) {
        this.particles.spawnFloatingText('Không đủ $10 mua đồ ăn', vendor.x, vendor.y - 50, '#f87171', 12);
        return true;
      }
      // about one floating vendor in three deals in cartridges instead of food (seed decides)
      if (Math.floor(vendor.seed) % 3 === 0) {
        if (p.cash < 15) {
          this.particles.spawnFloatingText('Hộp đạn 15 đồng', vendor.x, vendor.y - 50, '#f87171', 12);
          return true;
        }
        p.cash -= 15;
        vendor.sold = true;
        for (const w of p.weapons) w.addReserveAmmo(Math.max(4, Math.round(w.config.magazineSize / 2)));
        this.sound.playReload();
        this.particles.spawnFloatingText('Ghe bán đạn lén: mỗi súng thêm nửa băng (-$15)', vendor.x, vendor.y - 50, '#e8d07a', 12);
        return true;
      }
      // Vong 22 — cai thien A: ghe hang rong thu ba ban dau len
      else if (Math.floor(vendor.seed) % 3 === 2) {
        if (p.cash < 20) {
          this.particles.spawnFloatingText('Dầu 20 đồng', vendor.x, vendor.y - 50, '#f87171', 12);
          return true;
        }
        p.cash -= 20;
        vendor.sold = true;
        this.village.res.DAU += 1;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Ghe bán dầu lén: +1 dầu (-$20)', vendor.x, vendor.y - 50, '#e8d07a', 12);
        return true;
      }
      p.cash -= 10;
      vendor.sold = true;
      this.eat(40);
      p.health = Math.min(p.maxHealth, p.health + 10);
      this.sound.playPickup();
      const dish = ['tô cháo cá nóng hổi', 'ổ bánh mì', 'gói xôi bắp', 'bịch chuối nướng'][Math.floor(Math.random() * 4)];
      this.particles.spawnFloatingText(`Mua ${dish}: -$10, no bụng`, vendor.x, vendor.y - 50, '#e8d07a', 12);
      return true;
    }
    if (this.stranger && Math.hypot(this.stranger.x - p.x, this.stranger.y - p.y) < 50) {
      this.resolveStranger(false);
      return true;
    }
    const lf = this.stunFish.find((f) => f.loc && Math.hypot(f.x - p.x, f.y - p.y) < 44);
    if (lf) {
      this.stunFish.splice(this.stunFish.indexOf(lf), 1);
      this.sound.playPickup();
      if (this.rainJar && this.rainJar.fill >= 0.25 && this.locInJar < 3) {
        this.locInJar++;
        this.locJarDay = this.nightNumber;
        this.particles.spawnFloatingText('Thả cá lóc vô lu nước mưa nuôi — 3 ngày sau bán $25 một con (đang nuôi ' + this.locInJar + '/3)', lf.x, lf.y - 30, '#a0d8ff', 12);
        this.bumpRequest('FISH');
        return true;
      }
      if (p.health < p.maxHealth * 0.7) {
        p.health = Math.min(p.maxHealth, p.health + 15);
        this.particles.spawnFloatingText('Nướng vội cá lóc ăn tại chỗ: +15 máu', lf.x, lf.y - 30, '#ffb04a', 12);
      } else {
        p.cash += 10;
        this.particles.spawnFloatingText('Nhặt cá lóc nhảy lên bờ bán được $10', lf.x, lf.y - 30, '#e8d07a', 12);
      }
      this.bumpRequest('FISH');
      return true;
    }
    const pd = !this.dayCycle.isNight ? paddyAt(this.paddies, p.x, p.y) : null;
    if (pd && !pd.burnt && !pd.harvested) {
      pd.harvested = true;
      const ripe = this.nightNumber >= 2 && !pd.pecked;
      pd.pecked = false;
      const fedBonus = pd.fed && !pd.plowed;
      const plow = pd.plowed || pd.fed ? 2 : 1;
      pd.plowed = false;
      pd.fed = false;
      const moon = this.nightOmens.bountiful ? 3 : 1;
      // Vong 15 — le khai ha: ca tuan dau nam gat gap doi
      const khai = this.khaiHaUntil >= this.nightNumber ? 2 : 1;
      p.cash += (ripe ? 30 : 10) * plow * moon * khai;
      this.pantry.GAO += (ripe ? 6 : 2) * plow * moon * khai;
      if (fedBonus) this.particles.spawnFloatingText('Ruộng bón phân lục bình, được gấp đôi!', p.x, p.y - 70, '#ffe0a0', 11);
      else if (plow > 1) this.particles.spawnFloatingText('Ruộng có trâu cày, được gấp đôi!', p.x, p.y - 70, '#ffe0a0', 11);
      this.sound.playPickup();
      if (khai > 1) this.particles.spawnFloatingText('Lễ khai hạ phù hộ: gặt gấp đôi! +$' + (ripe ? 30 : 10) * plow * moon * khai + ', ' + (ripe ? 6 : 2) * plow * moon * khai + ' lon gạo', p.x, p.y - 50, '#e8d07a', 12);
      else this.particles.spawnFloatingText(this.nightOmens.bountiful ? 'Vụ mùa bội thu đêm rằm: gặt gấp 3! +$' + (ripe ? 30 : 10) * plow * 3 + ', ' + (ripe ? 6 : 2) * plow * 3 + ' lon gạo' : ripe ? 'Lúa chín vàng, gặt được mùa: +$30, 6 lon gạo' : 'Gặt một ô lúa: +$10, 2 lon gạo đem về bếp', p.x, p.y - 50, '#e8d07a', 12);
      this.bumpRequest('HARVEST');
      if (this.haystacks.length < 12) this.haystacks.push({ x: p.x + 30, y: p.y });
      return true;
    }
    // mò cá lóc: once the plot is cut, grope the mud along the dike for snakehead
    // Vong 13 — cai thien B: o da dot dong thi tro bon ruong, ca tu ve nhieu — de dinh hon
    if (pd && pd.harvested && pd.fishDay !== this.nightNumber) {
      pd.fishDay = this.nightNumber;
      const n = Math.random() < (pd.burnt ? 0.8 : 0.55) ? 1 + Math.floor(Math.random() * 2) : 0;
      p.grime.mud = Math.min(1, p.grime.mud + 0.3);
      if (n) {
        this.pantry.CA += n;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Mò được ${n} con cá lóc dưới bùn ruộng, đem về nướng trui` + (pd.burnt ? ' (tro đồng bón ruộng, cá tụ về nhiều)' : ''), p.x, p.y - 50, '#c8e0a0', 11);
      } else this.particles.spawnFloatingText('Mò cả buổi, cá lóc trơn tuột mất', p.x, p.y - 50, '#c8b890', 11);
      return true;
    }
    const gr = this.gear.find((x) => Math.hypot(x.x - p.x, x.y - p.y) < 44);
    if (gr) {
      if (gr.kind === 'LO') {
        if (gr.submerged) this.particles.spawnFloatingText('Nước còn lớn, đợi ròng mới dỡ lờ', gr.x, gr.y - 50, '#c8d8e8', 11);
        else if (gr.fill < 0.15) this.particles.spawnFloatingText('Lờ trống trơn', gr.x, gr.y - 50, '#c8b890', 11);
        else {
          const cash = Math.round(gr.fill * 30);
          p.cash += cash;
          p.health = Math.min(p.maxHealth, p.health + Math.round(gr.fill * 20));
          let fish = Math.max(1, Math.round(gr.fill * 3)) * (this.crafts.has('LO') ? 2 : 1);
          let basketNote = '';
          if (this.baskets > 0) { this.baskets--; fish++; basketNote = ' (giỏ tre đựng thêm 1 cá)'; }
          this.pantry.CA += fish;
          this.sound.playPickup();
          this.particles.spawnFloatingText(`Dỡ lờ được ${fish} con cá: +$${cash}, đem về bếp${basketNote}`, gr.x, gr.y - 50, '#e8d07a', 12);
          this.bumpRequest('FISH');
          gr.fill = 0;
        }
      } else if (gr.bite < 0) {
        p.cash += 12;
        this.pantry.CA += 1;
        this.sound.playClickSplash();
        this.particles.spawnFloatingText('Giật trúng con cá lóc! +$12, đem về bếp', gr.x, gr.y - 50, '#e8d07a', 12);
        this.bumpRequest('FISH');
        if (Math.random() < 0.12) this.giveCharm('Trong bụng cá có');
        gr.bite = 15 + Math.random() * 45;
      } else this.particles.spawnFloatingText('Phao chưa động...', gr.x, gr.y - 50, '#c8b890', 11);
      return true;
    }
    const n = this.village.nearestNode(p.x, p.y, 52, (m) => this.nodeUsable(m));
    if (n) {
      let got = this.village.harvest(n);
      // Chú Bảy Máy is handy: one more out of every pile
      if (this.player.operator.id === 'TECHNICIAN') {
        this.village.res[n.kind]++;
        got++;
      }
      if (n.kind === 'SAT' && Math.random() < 0.12) this.giveCharm('Lẫn trong đống sắt vụn');
      this.sound.playPickup();
      this.particles.spawnFloatingText(`+${got} ${RES_NAME[n.kind].toLowerCase()}`, n.x, n.y - 40, '#e8d07a', 13);
      if (n.left <= 0) this.particles.spawnFloatingText('Hết rồi, mai quay lại', n.x, n.y - 22, '#94a3b8', 11);
      return true;
    }
    const nest = this.nests.find((n) => !n.looted && Math.hypot(n.x - p.x, n.y - p.y) < 46);
    if (nest) {
      nest.looted = true;
      const got: string[] = [];
      for (let k = 0; k < 4; k++) {
        const r = RES_ORDER[Math.floor(Math.random() * RES_ORDER.length)];
        this.village.res[r]++;
        got.push(RES_NAME[r].toLowerCase());
      }
      this.player.cash += 40;
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Rương ổ: $40, ${got.join(', ')}`, nest.x, nest.y - 40, '#e8d07a', 13);
      if (Math.random() < 0.45) this.giveCharm('Đáy rương có');
      if (Math.random() < 0.6) this.giveAttachment('Trong rương ổ có');
      if (!nest.awake && Math.random() < 0.4) this.wakeNest(nest, 'Lạch cạch... cả ổ mở mắt!');
      return true;
    }
    const near = !this.dayCycle.isNight ? this.village.traps.find((t) => Math.hypot(t.x - p.x, t.y - p.y) < 40) : undefined;
    if (near) {
      const bp = BLUEPRINTS[near.kind as BuildKind];
      for (const r of RES_ORDER) this.village.res[r] += Math.floor((bp.cost[r] ?? 0) / 2);
      this.village.traps.splice(this.village.traps.indexOf(near), 1);
      if (near.kind === 'DEN') this.rebuildLightPoints();
      this.sound.playReload();
      this.particles.spawnFloatingText(`Tháo ${bp.name.toLowerCase()}, lấy lại nửa đồ`, near.x, near.y - 40, '#e8d07a', 12);
      return true;
    }
    if (this.fishing.isFishing) {
      this.fishing.reelIn(this.fishingCtx());
      return true;
    }
    const spot = this.fishing.castSpot(this.player, this.terrain.delta);
    if (spot) {
      this.fishing.startCast(spot, this.atPierEnd(), this.dayCycle.isNight);
      this.sound.playReload();
      return true;
    }
    // Night by a mangrove: pry a chip of glowing rotten wood off the roots
    if (this.dayCycle.isNight && this.foxT <= 0 && this.terrain.delta.palms.some((t) => t.kind === 'MANGROVE' && Math.abs(t.x - p.x) < 40 && Math.abs(t.y - p.y) < 30)) {
      this.foxT = 60;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Cạy miếng củi mục lân tinh dưới gốc bần: ánh xanh lạnh, đỡ sợ mà không lộ chỗ núp', p.x, p.y - 60, '#9af0c8', 11);
      return true;
    }
    const fs = this.dayCycle.isNight && this.nightOmens.event === 'KHONG_TRANG' ? this.fireflySpots.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50) : undefined;
    if (fs) {
      this.fireflySpots.splice(this.fireflySpots.indexOf(fs), 1);
      this.fireflies++;
      this.sound.playPickup();
      if (this.fireflies >= 3) {
        this.fireflies = 0;
        this.fireflyJars++;
        this.particles.spawnFloatingText('Đủ 3 con đom đóm, bỏ lọ thành đèn — sáng cả đêm, ma lai không dám sà xuống', fs.x, fs.y - 40, '#e8ff8a', 12);
      } else {
        this.particles.spawnFloatingText('Bắt được 1 con đom đóm bỏ lọ (' + this.fireflies + '/3 con thành đèn)', fs.x, fs.y - 40, '#d8f08a', 11);
      }
      return true;
    }
    // Night meadow, nothing else to do here: cup your hands and fill a jar with fireflies
    if (this.dayCycle.isNight && this.jarT <= 0 && (this.dog.petToday || Math.hypot(this.dog.x - p.x, this.dog.y - p.y) >= 56) && this.terrain.delta.elevationAt(p.x, p.y) > 0.55) {
      this.jarT = 90;
      this.sound.playPickup();
      this.particles.spawnFloatingText('Bắt được hũ đom đóm: sáng, đỡ sợ, mà hết núp được', p.x, p.y - 60, '#d8f08a', 11);
      return true;
    }
    // Night mud flat: smear yourself in mud; standing still you pass for a lump of the bank
    if (this.dayCycle.isNight && p.grime.mud < 0.95 && this.terrain.delta.depthAt(p.x, p.y) === 0 && this.terrain.delta.elevationAt(p.x, p.y) < 0.56) {
      p.grime.mud = 1;
      this.particles.spawnFloatingText('Trát bùn kín người: đứng im là tụi nó tưởng cục đất', p.x, p.y - 60, '#b8a070', 11);
      return true;
    }
    if (Math.hypot(this.dog.x - p.x, this.dog.y - p.y) < 56) {
      this.fear = Math.max(0, this.fear - 30);
      if (this.dog.petToday && !this.dog.fedToday && this.pantry.CA > 0) {
        this.pantry.CA--;
        this.dog.feed();
        this.particles.spawnFloatingText(`Cho Mực ăn một con cá · thân thiết ${Math.round(this.dog.bond)}/10`, this.dog.x, this.dog.y - 40, '#ffb0c0', 12);
        return true;
      }
      if (this.dog.pet()) {
        p.health = Math.min(p.maxHealth, p.health + 15);
        this.particles.spawnFloatingText('Mực vẫy đuôi mừng rỡ · +15 máu', this.dog.x, this.dog.y - 40, '#ffb0c0', 13);
      } else {
        this.particles.spawnFloatingText('Mực liếm tay bạn', this.dog.x, this.dog.y - 40, '#ffb0c0', 12);
      }
      return true;
    }
    return false;
  }

  private updateVillage(dt: number) {
    const delta = this.terrain.delta;
    if (!delta) return;
    const t01 = this.dayCycle.time01;
    const night = t01 >= 0.52 && t01 < 0.95;
    // Oil clings to whatever wades through a slick; set one alight and it drags a trail of fire
    // behind it, which can torch the horde behind it or your own bamboo fences
    this.oilDripT -= dt;
    const drip = this.oilDripT <= 0;
    if (drip) this.oilDripT = 0.35;
    for (const z of this.zombies) {
      if (z.isDead) continue;
      if (z.oilTimer > 0) z.oilTimer -= dt;
      if (!drip) continue;
      const cell = this.chemistry.sampleAt(z.x, z.y);
      if (cell.surface === CHEM_OIL) z.oilTimer = 8;
      if (z.oilTimer > 0 && (z.isBurning || cell.onFire)) {
        z.isBurning = true;
        z.burnFlashTimer = Math.max(z.burnFlashTimer, 0.5);
        z.takeDamage(6);
        if (z.isDead) this.onZombieKilled(z);
        else this.chemistry.igniteAt(z.x, z.y, 22, 2.2);
      }
    }
    const traps = this.village.traps;
    for (let i = traps.length - 1; i >= 0; i--) {
      const t = traps[i];
      t.blood = Math.max(0, t.blood - dt * 0.15);
      t.snap = Math.max(0, t.snap - dt * 2.2);
      t.timer = Math.max(0, t.timer - dt);
      if (t.kind === 'CHONG') {
        const wet = delta.depthAt(t.x, t.y) > 0.02;
        for (const z of this.zombieGrid.queryInto(t.x, t.y, 70, this.scratchTrap)) {
          if (z.isDead || z.emergeTimer > 0) continue;
          const dx = z.x - t.x;
          const dy = (z.y - t.y) * 1.6;
          if (dx * dx + dy * dy > (26 + z.radius * 0.6) ** 2) continue;
          z.trapSlow = 0.3;
          t.life -= dt;
          t.blood = 1;
          z.takeDamage(dt * (wet ? 75 : 50));
          if (z.isDead) this.onZombieKilled(z);
        }
        if (t.life <= 0) {
          traps.splice(i, 1);
          this.particles.spawnFloatingText('Hố chông gãy nát', t.x, t.y - 20, '#94a3b8', 11);
        }
      } else if (t.kind === 'LUOI') {
        if (t.life <= 0) {
          if (t.snap <= 0) traps.splice(i, 1);
          continue;
        }
        if (t.timer > 0) continue;
        const near = this.zombieGrid.queryInto(t.x, t.y, 90, this.scratchTrap);
        if (near.some((z) => !z.isDead && z.emergeTimer <= 0 && Math.hypot(z.x - t.x, z.y - t.y) < 30)) {
          let caught = 0;
          for (const z of near) {
            if (z.isDead || Math.hypot(z.x - t.x, z.y - t.y) > 70) continue;
            const boss = z.type === ZombieType.BOSS;
            z.applyStun(boss ? 0.6 : 2.8);
            z.trapSlow = boss ? 1 : 3.2;
            caught++;
          }
          t.life--;
          t.snap = 1;
          t.timer = 3;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText(caught > 1 ? `TRÙM LƯỚI ${caught} CON!` : 'TRÙM LƯỚI!', t.x, t.y - 40, '#e8d07a', 13);
          // A net soaked in burning oil throws fire over the whole catch
          if (this.chemistry.sampleAt(t.x, t.y).onFire) this.chemistry.igniteAt(t.x, t.y, 80, 4);
        }
      } else if (t.kind === 'LUOI_SONG') {
        if (t.timer > 0) continue;
        if (t.life <= 0) {
          traps.splice(i, 1);
          continue;
        }
        for (const z of this.zombieGrid.queryInto(t.x, t.y - 10, 40, this.scratchTrap)) {
          if (z.isDead || z.emergeTimer > 0 || z.type === ZombieType.BOSS) continue;
          z.applyStun(3);
          z.trapSlow = 4;
          t.timer = 4;
          t.life--;
          this.particles.spawnFloatingText('Vướng lưới!', t.x, t.y - 40, '#e8d07a', 11);
          break;
        }
      } else if (t.kind === 'LON') {
        // tin cans on a cord: a drowned brushing it at night sets them jangling
        if (!this.dayCycle.isNight || t.timer > 0) continue;
        const z = this.zombieGrid.queryInto(t.x, t.y, 50, this.scratchTrap).find((q) => !q.isDead && q.emergeTimer <= 0 && Math.abs(q.y - t.y) < 24);
        if (!z) continue;
        t.timer = 20;
        if (z.type !== ZombieType.BOSS) z.applyStun(0.8);
        this.packWarn.push({ x: t.x, y: t.y, t: 4 });
        this.sound.playPickup();
        this.particles.spawnFloatingText('Lon khua leng keng!', t.x, t.y - 40, '#e8e0c0', 11);
      } else if (t.kind === 'HO_PHAP') {
        // once a night, the first drowned to come near the guardian is struck down
        if (!this.dayCycle.isNight || t.timer > 0) continue;
        const z = this.zombieGrid.queryInto(t.x, t.y, 260, this.scratchTrap).find((q) => !q.isDead && q.emergeTimer <= 0 && !q.untargetable);
        if (!z) continue;
        z.takeDamage(z.type === ZombieType.BOSS ? 300 : 9999, Math.atan2(z.y - t.y, z.x - t.x), 400);
        if (z.isDead) this.onZombieKilled(z);
        this.particles.spawnBeam(t.x, t.y - 70, z.x, z.y - 20, '#ffe060', 10);
        this.addShake(7, 0.4);
        this.sound.playThunder();
        this.particles.spawnFloatingText('HỘ PHÁP GIÁNG ĐÒN!', t.x, t.y - 90, '#ffe060', 13);
        t.timer = 600;
      } else if (t.kind === 'MUOI') {
        if (t.life <= 0) {
          traps.splice(i, 1);
          continue;
        }
        const rot = t.blood === 1;
        const hw = (rot ? 8 : 40) + 14;
        const hh = (rot ? 36 : 8) + 14;
        for (const z of this.zombieGrid.queryInto(t.x, t.y, 70, this.scratchTrap)) {
          if (z.isDead || z.type === ZombieType.BOSS || z.emergeTimer > 0) continue;
          if (Math.abs(z.x - t.x) > hw || Math.abs(z.y - t.y) > hh) continue;
          // shove it back to the side it came from
          if (rot) z.x = t.x + (z.x < t.x ? -hw - 2 : hw + 2);
          else z.y = t.y + (z.y < t.y ? -hh - 2 : hh + 2);
          z.applyStun(0.5);
          t.life -= 1;
          if (Math.random() < 0.15) this.particles.spawnFloatingText('Xì xì...', z.x, z.y - 30, '#e8e8e0', 10);
        }
      } else if (t.kind === 'PHAO') {
        if (t.life <= 0) {
          t.timer -= 0;
          if (t.snap <= 0) traps.splice(i, 1);
          continue;
        }
        const near = this.zombieGrid.queryInto(t.x, t.y, 140, this.scratchTrap).filter((z) => !z.isDead && z.emergeTimer <= 0);
        if (near.some((z) => Math.hypot(z.x - t.x, z.y - t.y) < 50)) {
          t.life = 0;
          t.snap = 3;
          for (const z of near) {
            const ang = Math.atan2(z.y - t.y, z.x - t.x);
            z.takeDamage(z.type === ZombieType.BOSS ? 20 : 45, ang, 380);
            if (!z.isDead && z.type !== ZombieType.BOSS) z.applyStun(1.2);
            if (z.isDead) this.onZombieKilled(z);
          }
          for (let k = 0; k < 6; k++) setTimeout(() => this.sound.playPistol(), k * 70);
          this.addShake(4, 0.3);
          this.particles.spawnFloatingText('ĐÌ ĐÙNG!', t.x, t.y - 50, '#ff6040', 14);
        }
      } else if (t.kind === 'SUNG_BAY') {
        if (t.timer > 0) continue;
        if (t.life <= 0) {
          traps.splice(i, 1);
          continue;
        }
        const ca = Math.cos(t.blood);
        const sa = Math.sin(t.blood);
        for (const z of this.zombieGrid.queryInto(t.x + ca * 200, t.y + sa * 200, 220, this.scratchTrap)) {
          if (z.isDead || z.untargetable || z.emergeTimer > 0) continue;
          const dx = z.x - t.x;
          const dy = z.y - t.y;
          const along = dx * ca + dy * sa;
          if (along < 0 || along > 420 || Math.abs(-dx * sa + dy * ca) > 34) continue;
          z.takeDamage(55, t.blood, 200);
          if (z.isDead) this.onZombieKilled(z);
          this.particles.spawnBeam(t.x, t.y - 24, z.x, z.y - 24, '#ffe0a0', 2);
          this.sound.playRifle();
          t.life--;
          t.timer = 0.9;
          t.snap = 0.12;
          break;
        }
      } else if (t.kind === 'HO') {
        if (t.timer > 0) continue;
        if (t.life <= 0) {
          traps.splice(i, 1);
          continue;
        }
        for (const z of this.zombieGrid.queryInto(t.x, t.y, 30, this.scratchTrap)) {
          if (z.isDead || z.emergeTimer > 0 || z.type === ZombieType.BOSS || Math.hypot(z.x - t.x, z.y - t.y) > 20) continue;
          z.x = t.x;
          z.y = t.y;
          z.applyStun(6);
          z.trapSlow = 6;
          z.takeDamage(15);
          if (z.isDead) this.onZombieKilled(z);
          t.timer = 6;
          t.life--;
          this.sound.playZombieHit();
          this.particles.spawnFloatingText('RỚT HỐ!', t.x, t.y - 30, '#e8d07a', 12);
          break;
        }
      } else if (t.kind === 'TO_ONG') {
        if (!this.dayCycle.isNight) continue;
        for (const z of this.zombieGrid.queryInto(t.x, t.y, 90, this.scratchTrap)) {
          if (z.isDead || z.untargetable || z.emergeTimer > 0) continue;
          z.trapSlow = Math.max(z.trapSlow, 0.5);
          z.takeDamage(6 * dt);
          if (z.isDead) this.onZombieKilled(z);
        }
      } else if (t.kind === 'CHUONG') {
        if (t.timer > 0) continue;
        const near = this.zombieGrid.queryInto(t.x, t.y, 160, this.scratchTrap);
        if (near.some((z) => !z.isDead && z.emergeTimer <= 0 && Math.abs(z.x - t.x) < 28 && Math.abs(z.y - t.y) < 16)) {
          for (const z of near) {
            if (z.isDead || Math.hypot(z.x - t.x, z.y - t.y) > 150) continue;
            z.applyStun(z.type === ZombieType.BOSS ? 0.4 : 1.3);
          }
          t.timer = 6;
          this.sound.playBell();
          this.particles.spawnFloatingText('LENG KENG!', t.x, t.y - 40, '#e8e0c8', 13);
          if (Math.hypot(t.x - this.player.x, t.y - this.player.y) > 500) this.particles.spawnFloatingText('Chuông lon kêu đằng kia!', this.player.x, this.player.y - 70, '#e8e0c8', 11);
        }
      } else if (t.kind === 'NOM') {
        // Holding a catch: pin it under the basket until the time runs out
        const held = this.nomHeld.get(t.id);
        if (t.timer > 0) {
          if (held && !held.isDead) {
            held.x = t.x;
            held.y = t.y;
            held.stunTimer = Math.max(held.stunTimer, 0.2);
          }
          continue;
        }
        if (held) {
          this.nomHeld.delete(t.id);
          t.snap = 4; // re-arming: the catch gets a moment to stumble out
        }
        if (t.snap > 0) continue;
        if (t.life <= 0) {
          traps.splice(i, 1);
          continue;
        }
        for (const z of this.zombieGrid.queryInto(t.x, t.y, 40, this.scratchTrap)) {
          if (z.isDead || z.emergeTimer > 0 || z.type === ZombieType.BOSS || z.type === ZombieType.TANK || Math.hypot(z.x - t.x, z.y - t.y) > 22) continue;
          this.nomHeld.set(t.id, z);
          t.timer = 8;
          t.life--;
          this.sound.playMinePlace();
          this.particles.spawnFloatingText('ÚP NƠM!', t.x, t.y - 50, '#e8d07a', 13);
          break;
        }
      } else if (t.kind === 'LU_DAU') {
        t.life -= dt;
        if (t.life <= 0) traps.splice(i, 1);
      } else if (t.kind === 'BU_NHIN') {
        if (t.life <= 0) {
          traps.splice(i, 1);
          this.particles.spawnFloatingText('Bù nhìn bị xé tan', t.x, t.y - 50, '#d8c48a', 12);
        }
      }
    }

    this.player.gear.bamboo = this.village.res.TRE >= 3;
    this.player.gear.oil = this.village.res.DAU >= 1;
    this.player.gear.hat = this.wearingHat;
    if (this.player.gear.charms.length !== this.village.charms.length) this.player.gear.charms = this.village.charms.slice(0, 4).map((c) => CHARMS[c].color);
    // Fire eats bamboo: fences standing in flames burn down
    for (const b of this.terrain.barricades) {
      if (!b.bamboo || b.isDestroyed) continue;
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const burning = this.chemistry.sampleAt(cx, cy).onFire || this.terrain.fireZones.some((f) => Math.hypot(f.x - cx, f.y - cy) < f.radius * 0.8);
      if (!burning) continue;
      b.health -= dt * 45;
      if (Math.random() < dt * 6) this.particles.spawnExplosion(cx + (Math.random() - 0.5) * b.width, cy, 18, false);
      if (b.health <= 0) {
        b.isDestroyed = true;
        this.flowField.markDirty();
        this.particles.spawnFloatingText('Rào tre cháy rụi', cx, cy - 30, '#ffb04a', 12);
      }
    }

    // Charms
    const charms = this.village.charms;
    if (this.fireflyLights.length) {
      for (const f of this.fireflyLights) f.life -= dt;
      const before = this.fireflyLights.length;
      this.fireflyLights = this.fireflyLights.filter((f) => f.life > 0);
      if (this.fireflyLights.length !== before) this.rebuildLightPoints();
    }
    if (charms.includes('NOI_DONG') && delta.depthAt(this.player.x, this.player.y) > 0.02 && !this.player.isDead) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + dt * 3);
    }
    if (charms.includes('RANG_CA_SAU')) {
      if (this.player.isDashing) {
        for (const z of this.zombieGrid.queryInto(this.player.x, this.player.y, 40, this.scratchTrap)) {
          if (z.isDead || this.dashBitten.has(z.id) || Math.hypot(z.x - this.player.x, z.y - this.player.y) > 34) continue;
          this.dashBitten.add(z.id);
          z.takeDamage(60, this.player.moveAngle, 160);
          this.particles.spawnBloodSpurt(z.x, z.y, this.player.moveAngle, 6, false);
          if (z.isDead) this.onZombieKilled(z);
        }
      } else if (this.dashBitten.size) this.dashBitten.clear();
    }

    // Mực the dog
    const crowd = this.zombieGrid.queryInto(this.dog.x, this.dog.y, 46, this.scratchTrap).filter((z) => !z.isDead).length;
    const dogX0 = this.dog.x;
    const dogY0 = this.dog.y;
    this.dog.update(
      dt,
      this.player.x,
      this.player.y,
      night,
      (x, y, r) => {
        let best: Zombie | null = null;
        let bd = r * r;
        for (const z of this.zombies) {
          if (z.isDead || z.emergeTimer > 0) continue;
          const d = (z.x - x) ** 2 + (z.y - y) ** 2;
          if (d < bd) {
            bd = d;
            best = z;
          }
        }
        return best;
      },
      crowd,
      (x, y) => {
        // Mực đánh hơi đồ chìm dưới bùn trước mọi thứ khác, lúc nước ròng, tối đa 4 món/ngày
        if (!night && this.sunkFound < 3) {
          const sunk = this.sunkSpots.find((s) => Math.hypot(s.x - x, s.y - y) < 900);
          if (sunk) return sunk;
        }
        // Mực noses out a turtle nest on the mud before any scrap
        const tn = this.turtleNest;
        if (tn && Math.hypot(tn.x - x, tn.y - y) < 900) return tn;
        return this.village.nearestNode(x, y, 460, (n) => this.nodeUsable(n));
      },
      {
        wading: !!this.terrain.delta && this.terrain.delta.depthAt(this.dog.x, this.dog.y) > 0.01,
        hot: this.heat > 40,
        lostKid: this.lostKid && this.lostKid.state === 'LOST' ? this.lostKid : null,
        hen: this.wildlife.hens.length ? this.wildlife.hens[Math.floor(Math.random() * this.wildlife.hens.length)] : null,
      }
    );
    if (this.dog.gift) {
      const r = Math.random();
      const p = this.player;
      if (r < 0.4) {
        const c = 8 + Math.floor(Math.random() * 18);
        p.cash += c;
        this.particles.spawnFloatingText(`Mực tha về cái bóp rách · +$${c}`, p.x, p.y - 50, '#f0d8a0', 12);
      } else if (r < 0.7) {
        this.village.res.DUA++;
        this.particles.spawnFloatingText('Mực lăn về một trái dừa · +1 dừa', p.x, p.y - 50, '#f0d8a0', 12);
      } else if (r < 0.85) {
        this.village.res.TRE++;
        this.particles.spawnFloatingText('Mực tha về khúc tre · +1 tre', p.x, p.y - 50, '#f0d8a0', 12);
      } else {
        this.particles.spawnFloatingText('Mực tha về... một khúc xương. Nó khoái lắm.', p.x, p.y - 50, '#f0d8a0', 12);
      }
    }
    // a dog wades the shallows but will not swim out after you: it waits on the bank
    if (this.terrain.delta && this.terrain.delta.depthAt(this.dog.x, this.dog.y) > 0.1) {
      this.dog.x = dogX0;
      this.dog.y = dogY0;
    }

    if (this.dog.bit) {
      const z = this.dog.bit as Zombie;
      if (!z.isDead) {
        const ang = Math.atan2(z.y - this.dog.y, z.x - this.dog.x);
        z.takeDamage(this.dog.biteDamage * (this.vow === 'CANH_CHUNG' ? 2 : 1), ang, 140);
        z.applyStun(0.25);
        this.particles.spawnBloodSpurt(z.x, z.y, ang, 5, false);
        if (z.isDead) this.onZombieKilled(z);
      }
    }
    // Vong 19 — cai thien A: Muc sua bao truoc khi Nguoi Chim toi gan lang ban dem
    this.warnBarkT = Math.max(0, this.warnBarkT - dt);
    if (night && this.warnBarkT <= 0 && !this.dog.barked && this.terrain.delta) {
      const v = this.terrain.delta.village;
      const near = this.zombies.find((z) => !z.isDead && z.emergeTimer <= 0 && Math.hypot(z.x - v.x, z.y - v.y) < 450);
      if (near) {
        this.dog.barked = 'Gâu gâu! Có ma mò tới làng!';
        this.warnBarkT = 25;
      }
    }
    if (this.dog.barked) {
      this.sound.playBark();
      this.particles.spawnFloatingText(this.dog.barked, this.dog.x, this.dog.y - 34, '#f0d8a0', 11);
    }
  }

  /** A storm bolt hits the ground: Người Chìm caught in it fry, water carries the shock, palms catch fire */
  private lightningStrike() {
    const delta = this.terrain.delta;
    if (!delta) return;
    this.noiseT = Math.max(this.noiseT, 1.5);
    const p = this.player;
    const vis = this.zombies.filter((z) => !z.isDead && this.camera.isVisible(z.x, z.y, 0));
    let x: number;
    let y: number;
    // A cột thu lôi within reach takes the bolt: the storm becomes your weapon
    const rods = this.village.traps.filter((t) => t.kind === 'COT_SET' && Math.hypot(t.x - p.x, t.y - p.y) < 800);
    const rod = rods.length && Math.random() < 0.85 ? rods[Math.floor(Math.random() * rods.length)] : null;
    if (rod) {
      x = rod.x;
      y = rod.y;
      rod.timer = 0.8;
    } else if (vis.length && Math.random() < 0.65) {
      const z = vis[Math.floor(Math.random() * vis.length)];
      x = z.x;
      y = z.y;
    } else {
      const a = Math.random() * Math.PI * 2;
      const d = 160 + Math.random() * 260;
      x = p.x + Math.cos(a) * d;
      y = p.y + Math.sin(a) * d * 0.7;
    }
    this.ultFx.boltAt(x, y);
    this.lighting.addFlash(x, y, 320);
    if (delta.depthAt(x, y) > 0.02) {
      for (let k = 0; k < 3 + Math.floor(Math.random() * 3); k++) {
        const fx = x + (Math.random() - 0.5) * 120;
        const fy = y + (Math.random() - 0.5) * 80;
        if (delta.depthAt(fx, fy) > 0) this.stunFish.push({ x: fx, y: fy, t: 25 });
      }
    }
    this.particles.spawnExplosion(x, y, 70, false);
    for (const z of this.zombieGrid.queryInto(x, y, 110, this.scratchTrap)) {
      if (z.isDead || Math.hypot(z.x - x, z.y - y) > 90) continue;
      z.takeDamage(170, Math.atan2(z.y - y, z.x - x), 260);
      z.applyStun(1);
      if (z.isDead) this.onZombieKilled(z);
    }
    this.chemistry.electrifyAt(x, y, 160, 1.6);
    this.chemistry.igniteAt(x, y, 40, 3);
    const pd = Math.hypot(p.x - x, p.y - y);
    if (!this.village.charms.includes('VAY_CA_TRE') && (pd < 80 || (pd < 170 && delta.depthAt(p.x, p.y) > 0.02 && delta.depthAt(x, y) > 0.02))) {
      if (p.takeDamage(pd < 80 ? 24 : 12)) this.lastHitBy = 'sét đánh';
      this.particles.spawnFloatingText('BỊ SÉT GIẬT!', p.x, p.y - 40, '#bde8ff', 14);
    }
    for (const palm of delta.palms) {
      if (palm.kind === 'PALM' && Math.hypot(palm.x - x, palm.y - y) < 90) {
        this.terrain.addFireZone(palm.x, palm.y - 10, 70, 7, 45);
        this.particles.spawnFloatingText('Sét đánh cháy cây dừa!', palm.x, palm.y - 120, '#ffb04a', 12);
        break;
      }
    }
  }

  /** Dusk: choose tonight's vow, a boon paid for with something (Frostpunk-style trade-off) */
  /** Hội đồng làng: every morning the village meets and you pick what it puts its hands to today */
  private offerCouncil() {
    if (!this.terrain.delta || !this.people.some((v) => v.state !== 'TAKEN')) return;
    const all = [
      { id: 'DE', name: 'Đắp đê', tag: 'Đêm nay nước dâng ít hơn', description: 'Cả xóm ra đắp bờ bao. Đổi lại hôm nay không ai ra chợ nổi.' },
      { id: 'DEN', name: 'Làm thêm đèn', tag: 'Thắp thêm 2 cột đèn', description: 'Chú Sáu dán lồng đèn cả buổi. Tốn 2 dầu.' },
      { id: 'RUONG', name: 'Mở rộng ruộng', tag: 'Ruộng gặt lại được', description: 'Cấy dặm lại mấy ô ruộng, cứu một ô bị úng. Tốn 3 tre làm bờ.' },
      { id: 'TUAN', name: 'Lập đội tuần', tag: 'Người canh bắn nhanh gấp đôi', description: 'Thanh niên trong xóm thay phiên canh đêm. Phải góp $40 mua đạn.' },
      { id: 'CHO_XA', name: 'Đi chợ xa', tag: '+3 vật liệu', description: 'Chèo ghe ra chợ huyện mua đồ. Đi cả buổi, về tới nơi bụng đói meo.' },
      ...(this.crafts.has('LO') ? [] : [{ id: 'NGHE_LO', name: 'Học nghề đan lờ', tag: 'Lờ được gấp đôi cá', description: 'Ông Năm chỉ cách đan lờ hom kín. Học phí $30, nhớ suốt đời.' }]),
      ...(this.crafts.has('GHE') ? [] : [{ id: 'NGHE_GHE', name: 'Học nghề đóng ghe', tag: 'Xuồng rẻ, khó lật', description: 'Chú Tám thợ ghe chỉ cách ghép ván. Đóng xuồng chỉ tốn 2 tre, Thuồng Luồng hết lật nổi. Học phí $30.' }]),
      ...(this.crafts.has('MAM') ? [] : [{ id: 'NGHE_MAM', name: 'Học làm nước mắm', tag: 'Món nào cũng no hơn', description: 'Bà Sáu chỉ cách ủ mắm cá linh. Nấu món gì cũng đậm đà, no thêm. Học phí $30.' }]),
    ];
    const cards = all.sort(() => Math.random() - 0.5).slice(0, 3).map((c) => ({ ...c, icon: '' }));
    this.state = GameState.PAUSED;
    this.input.clearAll();
    const title = document.getElementById('perkTitle');
    const card = title?.parentElement;
    const badge = card?.querySelector('.modal-badge');
    const sub = card?.querySelector('.modal-subtitle');
    const old = [title?.textContent, badge?.textContent, sub?.textContent];
    const diaryEl = document.getElementById('perkDiary');
    const oldDiaryHidden = diaryEl?.hidden ?? true;
    if (title) title.textContent = 'HỘI ĐỒNG LÀNG';
    if (badge) badge.textContent = 'SÁNG SỚM';
    const lastPage = this.diary.lastPage();
    if (diaryEl) {
      if (lastPage) { diaryEl.textContent = `Nhật ký — trang ${this.diary.pages.length}: ${lastPage}`; diaryEl.hidden = false; }
      else diaryEl.hidden = true;
    }
    if (sub) sub.textContent = 'Cả xóm tụ lại dưới gốc me. Hôm nay mình lo việc gì trước?';
    this.ui.openPerkDialog(cards as unknown as Parameters<UIController['openPerkDialog']>[0], (id) => {
      if (title) title.textContent = old[0] ?? '';
      if (badge) badge.textContent = old[1] ?? '';
      if (sub) sub.textContent = old[2] ?? '';
      if (diaryEl) diaryEl.hidden = oldDiaryHidden;
      this.applyCouncil(id as unknown as string);
      this.state = GameState.PLAYING;
    });
  }

  private applyCouncil(id: string) {
    const d = this.terrain.delta!;
    const res = this.village.res;
    const p = this.player;
    if (id === 'DE') {
      this.dikeNight = this.nightNumber + 1;
      this.market = [];
    } else if (id === 'DEN') {
      res.DAU = Math.max(0, res.DAU - 2);
      let n = 0;
      for (const q of d.pois) if (q.kind === 'LANTERN' && !q.done && n < 2) {
        q.done = true;
        n++;
      }
      this.rebuildLightPoints();
    } else if (id === 'RUONG') {
      res.TRE = Math.max(0, res.TRE - 3);
      for (const pd of this.paddies) pd.harvested = false;
      const rotten = this.paddies.find((pd) => pd.burnt);
      if (rotten) rotten.burnt = false;
    } else if (id === 'TUAN') {
      p.cash = Math.max(0, p.cash - 40);
      for (const t of this.terrain.turrets) if (t.villager) t.fireRate *= 2;
    } else if (id.startsWith('NGHE_')) {
      p.cash = Math.max(0, p.cash - 30);
      this.crafts.add(id.slice(5));
      this.ui.showEventBanner('📜 Học được một nghề của ông bà để lại. Nghề này theo mình suốt mùa nước.', 4000);
    } else if (id === 'CHO_XA') {
      const keys = ['TRE', 'DAU', 'SAT', 'DUA'] as const;
      for (let i = 0; i < 3; i++) res[keys[Math.floor(Math.random() * 4)]]++;
      this.hunger = Math.max(0, this.hunger - 25);
    }
    this.sound.playPickup();
  }

  private offerVow() {
    const ids = Object.keys(VOWS) as Vow[];
    const pick = ids.sort(() => Math.random() - 0.5).slice(0, 3);
    const cards = pick.map((id) => ({ id, name: VOWS[id].name, tag: VOWS[id].tag, description: VOWS[id].desc, icon: '' }));
    this.state = GameState.PAUSED;
    this.input.clearAll();
    const title = document.getElementById('perkTitle');
    const card = title?.parentElement;
    const badge = card?.querySelector('.modal-badge');
    const sub = card?.querySelector('.modal-subtitle');
    const old = [title?.textContent, badge?.textContent, sub?.textContent];
    if (title) title.textContent = 'LỜI KHẤN ĐẦU HÔM';
    if (badge) badge.textContent = 'TRỜI SẬP TỐI';
    if (sub) sub.textContent = 'Thắp nén nhang, khấn một lời cho đêm nay. Được gì thì cũng phải mất gì:';
    this.ui.openPerkDialog(cards as unknown as Parameters<UIController['openPerkDialog']>[0], (id) => {
      if (title) title.textContent = old[0] ?? '';
      if (badge) badge.textContent = old[1] ?? '';
      if (sub) sub.textContent = old[2] ?? '';
      this.applyVow(id as unknown as Vow);
      this.state = GameState.PLAYING;
    });
  }

  private applyVow(v: Vow) {
    this.vow = v;
    const p = this.player;
    if (this.vowHpTaken > 0) {
      p.maxHealth += this.vowHpTaken;
      this.vowHpTaken = 0;
    }
    if (v === 'LIEU_MANG') {
      this.vowHpTaken = Math.floor(p.maxHealth / 2);
      p.maxHealth -= this.vowHpTaken;
      p.health = Math.min(p.health, p.maxHealth);
    } else if (v === 'CUNG_SONG') {
      p.cash = Math.max(0, p.cash - 60);
      const cut = Math.round(this.spawner.zombiesRemainingToSpawn * 0.33);
      this.spawner.zombiesRemainingToSpawn -= cut;
      this.spawner.totalZombiesInWave -= cut;
    } else if (v === 'CANH_CHUNG') {
      for (const t of this.terrain.turrets) if (t.villager) t.fireRate *= 2;
    }
    this.particles.spawnFloatingText(`Đã khấn: ${VOWS[v].name}`, p.x, p.y - 60, '#ffd27a', 14);
  }

  /** Đốt Đồng vow at midnight: a ring of fire around the village, scorching whatever stands in it */
  private burnTheFields() {
    const d = this.terrain.delta;
    if (!d) return;
    const cx = d.village.x;
    const cy = d.village.y + 30;
    const R = 380;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const x = cx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R * 0.75;
      if (d.depthAt(x, y) > 0.02) continue;
      this.terrain.addFireZone(x, y, 90, 9, 70);
    }
    const inRing = (x: number, y: number) => {
      const r = Math.hypot(x - cx, (y - cy) / 0.75);
      return r > R - 90 && r < R + 90;
    };
    this.village.traps = this.village.traps.filter((t) => !inRing(t.x, t.y));
    for (const b of this.terrain.barricades) if (b.bamboo && inRing(b.x + b.width / 2, b.y + b.height / 2)) b.isDestroyed = true;
    this.flowField.markDirty();
    this.rebuildLightPoints();
    this.sound.playExplosion();
    this.addShake(10, 0.5);
    this.ui.showEventBanner('🔥 Nửa đêm — lửa đồng bùng lên quanh làng!', 3500);
  }

  /** Dusk: every villager you rescued stands guard around the village yard with an old musket */
  private postVillageGuards() {
    const d = this.terrain.delta;
    if (!d) return;
    this.terrain.turrets = this.terrain.turrets.filter((t) => !t.villager);
    const rescued = d.pois.filter((p) => p.kind === 'SURVIVOR' && p.done);
    const looks = [
      { shirt: '#6a4a8a', hat: '#e2cf96' },
      { shirt: '#3a5a8a', hat: '#c8b27a' },
      { shirt: '#7a5a2a', hat: '#d8c48a' },
    ];
    rescued.forEach((p, i) => {
      const a = (i / Math.max(1, rescued.length)) * Math.PI * 2 + 0.6;
      const t = this.terrain.addTurret(d.village.x + Math.cos(a) * 110, d.village.y + 30 + Math.sin(a) * 70, 0.55);
      t.range = 330;
      const boosted = this.medBoostNight === this.nightNumber || this.cheerNight === this.nightNumber;
      t.fireRate = boosted ? 2.4 : 1.6;
      t.damage = boosted ? 55 : 34;
      t.lifeTime = t.maxLifeTime = 9999;
      t.villager = { name: p.name ?? 'Dân làng', ...looks[i % looks.length] };
    });
    if (rescued.length) {
      this.particles.spawnFloatingText(`${rescued.length} người làng ra đứng gác`, d.village.x, d.village.y - 40, '#e8d07a', 13);
    }
    // Vong 10 — cai thien D: dam cuoi da mung thi co dau chu re ra gac dem cuoi
    if (this.weddingGiftNight === this.nightNumber - 1) {
      const pair = [
        { name: 'Cô dâu', shirt: '#c83a2a', hat: '#e2cf96' },
        { name: 'Chú rể', shirt: '#3a5a8a', hat: '#c8b27a' },
      ];
      pair.forEach((look, i) => {
        const t = this.terrain.addTurret(d.village.x + (i === 0 ? -90 : 90), d.village.y + 30, 0.55);
        t.range = 330;
        t.fireRate = 2.4;
        t.damage = 55;
        t.lifeTime = t.maxLifeTime = 9999;
        t.villager = { name: look.name, shirt: look.shirt, hat: look.hat };
      });
      this.particles.spawnFloatingText('Cô dâu chú rể ra đứng gác đêm cưới', d.village.x, d.village.y - 40, '#ffd890', 13);
    }
  }

  /** Dawn: the village patches up broken bamboo fences and chips in for every structure still standing */
  private dawnRebuild() {
    // ve chai: the night's spent casings are swept up and sold to the scrap woman
    if (this.terrain.delta && this.casings >= 20) {
      const cash = Math.min(40, Math.floor(this.casings / 20) * 2);
      this.player.cash += cash;
      this.particles.spawnFloatingText(`Lượm ${this.casings} vỏ đạn bán ve chai: +$${cash}`, this.player.x, this.player.y - 110, '#d8c890', 11);
    }
    this.casings = 0;
    // a hen left brooding on spare eggs hatches a chick that grows into the flock
    if (this.terrain.delta && this.pantry.TRUNG >= 3 && Math.random() < 0.3 && this.wildlife.hatch()) {
      this.pantry.TRUNG -= 2;
      this.particles.spawnFloatingText('Gà mái ấp mấy trứng dư, nở ra gà con: bầy gà thêm một con', this.player.x, this.player.y - 95, '#f0d890', 11);
    }
    if (this.kiln?.loaded) {
      this.kiln.loaded = false;
      this.village.res.DAU++;
      this.particles.spawnFloatingText('Lò than nguội, cào ra một bao than: +1 dầu đốt', this.kiln.x, this.kiln.y - 60, '#c8c0b0', 11);
    }
    if (this.brickKiln?.firing) {
      this.brickKiln.firing = false;
      this.bricks += 3;
      this.particles.spawnFloatingText('Lò gạch nguội, dỡ ra 3 viên gạch đỏ au (đang có ' + this.bricks + ' viên)', this.brickKiln.x, this.brickKiln.y - 60, '#e08a5a', 11);
    }
    // mắm cá linh: in the flood season spare fish in the pantry go into a jar of mắm that a market boat buys
    if (this.terrain.delta && this.nightNumber >= 2 && this.pantry.CA >= 4) {
      this.pantry.CA -= 3;
      this.player.cash += 30;
      this.particles.spawnFloatingText('Cá dư đem ủ mắm cá linh, ghe chợ ghé mua hũ mắm: -3 cá, +$30', this.player.x, this.player.y - 80, '#e8c890', 11);
    }
    // a family fleeing the flood upriver poles in at dawn and takes an empty dry house
    const d = this.terrain.delta;
    if (d && this.nightNumber >= 2 && this.doors.length && Math.random() < 0.35) {
      const empty = this.doors.map((_, i) => i).filter((i) => !this.floodedHouses.has(i) && !this.people.some((v) => v.house === i && v.state !== 'TAKEN'));
      if (empty.length) {
        const hi = empty[Math.floor(Math.random() * empty.length)];
        const v = d.village;
        for (const job of ['FISH', 'FARM'] as Job[]) this.people.push(newVillager(hi, this.doors[hi], job, this.drySpotNear(v.x + (Math.random() - 0.5) * 200, v.y + 40 + Math.random() * 80, this.doors[hi].x, this.doors[hi].y)));
        this.ui.showEventBanner('🛶 Một nhà chạy lũ trên thượng nguồn chống xuồng tới xin ở. Căn nhà trống có chủ mới.', 5000);
      }
    }
    let fixed = 0;
    for (const b of this.terrain.barricades) {
      if (!b.bamboo) continue;
      if (b.isDestroyed || b.health < b.maxHealth) fixed++;
      b.isDestroyed = false;
      b.health = b.maxHealth;
    }
    if (fixed) this.flowField.markDirty();
    const standing =
      this.village.traps.length + this.terrain.barricades.filter((b) => b.bamboo).length + this.terrain.turrets.filter((t) => !t.villager).length;
    if (standing > 0) {
      const pay = standing * 6;
      this.player.cash += pay;
      this.particles.spawnFloatingText(
        `Dân làng góp $${pay} cho ${standing} công trình${fixed ? `, vá lại ${fixed} rào` : ''}`,
        this.player.x,
        this.player.y - 70,
        '#e8d07a',
        13
      );
    }
  }

  /** River current: crates to fish out, oil drums to shoot */
  /** From night 2, a king tide always wakes the Thuồng Luồng; other nights, sometimes */
  private maybeSpawnSerpent() {
    const d = this.terrain.delta;
    if (!d || this.nightNumber < 2 || this.caOngNight === this.nightNumber || (this.nightOmens.event !== 'TRIEU_CUONG' && Math.random() > 0.4)) return;
    for (let i = 0; i < 600; i++) {
      const x = d.village.x + (Math.random() - 0.5) * 1400;
      const y = d.village.y + (Math.random() - 0.5) * 1000;
      if (d.depthAt(x, y) > 0.12) {
        this.serpent = new Serpent(x, y);
        this.ui.showEventBanner('🐉 Có tiếng quẫy nước thật lớn ngoài sông... Thuồng Luồng thức dậy. Tránh xa mép nước!', 5000);
        return;
      }
    }
  }

  private updateSerpent(dt: number) {
    const sp = this.serpent;
    const d = this.terrain.delta;
    if (!sp || !d) return;
    const p = this.player;
    const struck = sp.update(dt, p.x, p.y, (x, y) => d.depthAt(x, y) > 0.06);
    if (struck) {
      this.addShake(8, 0.3);
      this.sound.playExplosion();
      if (Math.abs(p.x - sp.strikeX) < 40 && Math.abs(p.y - sp.strikeY) < 22 && !p.isDashing && p.takeDamage(28)) {
        this.lastHitBy = 'Thuồng Luồng';
        this.particles.spawnFloatingText('-28 THUỒNG LUỒNG TÁP', p.x, p.y - 40, '#ff6a5a', 13);
      }
      if (p.inSkiff && !this.crafts.has('GHE') && Math.hypot(p.x - sp.strikeX, p.y - sp.strikeY) < 140) {
        this.hasSkiff = false;
        this.ui.showEventBanner('🌊 Thuồng Luồng quẫy một cái, lật úp chiếc ghe! Lóp ngóp bơi vô bờ đi...', 4200);
        this.particles.spawnFloatingText('Mất ghe rồi', p.x, p.y - 50, '#9fd0e8', 12);
      }
      // It bites whatever stands there: drowned ones in the way get torn apart too
      for (const z of this.zombieGrid.queryInto(sp.strikeX, sp.strikeY, 60, this.scratchTrap)) {
        if (z.isDead || Math.abs(z.x - sp.strikeX) > 44 || Math.abs(z.y - sp.strikeY) > 26) continue;
        z.takeDamage(160);
        if (z.isDead) this.onZombieKilled(z);
      }
    }
    if (sp.state === 'DEAD' && sp.t > 1.6) {
      this.serpent = null;
      p.cash += 150;
      this.giveCharm('Bụng Thuồng Luồng nhả ra');
      this.ui.showEventBanner('🐉 Thuồng Luồng chìm hẳn xuống đáy sông. Làng mình còn kể chuyện này lâu.', 4500);
    }
  }

  private spawnStranger() {
    const d = this.terrain.delta;
    if (!d) return;
    for (let i = 0; i < 200; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 280 + Math.random() * 120;
      const x = d.village.x + Math.cos(a) * r;
      const y = d.village.y + Math.sin(a) * r * 0.7;
      if (d.depthAt(x, y) > 0.005) continue;
      // Later nights, the river gets cleverer at wearing faces
      this.stranger = { x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2, fake: Math.random() < 0.4 + this.nightNumber * 0.08, growlT: 0, callT: 0 };
      this.ui.showEventBanner('🏮 Ngoài rìa làng có ai cầm đèn đứng kêu: "Cứu tui với... cho tui vô với!"', 4200);
      return;
    }
  }

  private updateStranger(dt: number) {
    const s = this.stranger;
    if (!s) return;
    s.callT -= dt;
    if (s.callT <= 0) {
      s.callT = 7 + Math.random() * 4;
      this.particles.spawnFloatingText(Math.random() < 0.5 ? 'Cứu tui với...' : 'Cho tui vô với bà con ơi...', s.x, s.y - 56, '#e8dcc0', 10);
    }
    // Mực knows a drowned one by its smell
    s.growlT -= dt;
    if (s.fake && s.growlT <= 0 && Math.hypot(this.dog.x - s.x, this.dog.y - s.y) < 170) {
      s.growlT = 4;
      this.sound.playBark();
      this.particles.spawnFloatingText('Mực gầm gừ, lông dựng đứng...', this.dog.x, this.dog.y - 34, '#f0d8a0', 11);
    }
  }

  /** Eat something: fills the belly and says so */
  private eat(amount: number) {
    this.hunger = Math.min(100, this.hunger + amount);
    if (this.hunger > 30) this.hungerWarned = false;
  }

  private updateHunger(dt: number) {
    const p = this.player;
    if (p.isDead) return;
    this.hunger = Math.max(0, this.hunger - ((dt * 100) / 420) * (this.character ? 1 - this.character.attrs.BEN * 0.04 : 1));
    if (this.character?.attrs.HOI && !this.player.isDead) this.player.health = Math.min(this.player.maxHealth, this.player.health + dt * 0.2 * this.character.attrs.HOI);
    if (this.hunger < 25 && !this.hungerWarned) {
      this.hungerWarned = true;
      this.particles.spawnFloatingText('Bụng đói cồn cào... kiếm cá, lúa hay dừa mà ăn', p.x, p.y - 60, '#f0c080', 12);
    }
    if (this.hunger <= 0) {
      this.hungerTick -= dt;
      if (this.hungerTick <= 0) {
        this.hungerTick = 2;
        if (p.takeDamage(2)) this.lastHitBy = 'đói lả';
      }
    }
  }

  /** Hand the player an improvised attachment they don't have yet; false if they already have all three */
  /** A random dry spot between minD and maxD from (x, y), inside the playable area */
  private dryPointNear(x: number, y: number, minD: number, maxD: number): { x: number; y: number } | null {
    const d = this.terrain.delta;
    if (!d) return null;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = minD + Math.random() * (maxD - minD);
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (px < 200 || py < 200 || px > d.worldW - 200 || py > d.worldH - 200) continue;
      if (d.depthAt(px, py) <= 0 && d.elevationAt(px, py) > d.waterLine + 0.04) return { x: px, y: py };
    }
    return null;
  }

  /** U: bind a bamboo torch (1 tre + 1 dầu) and throw it toward the cursor */
  /** Quầng sáng mềm quanh đèn lồng cột tre, hoa đăng và đèn lồng lễ hội: cùng kiểu
   * đuốc (renderTorches) — sprite radial gradient bake sẵn một lần, vẽ additive
   * sau lớp sáng, chỉ khi trời tối; đèn nào đã mềm (đuốc, ma trơi, đèn trời) không vẽ lại */
  private renderLanternHalos(ctx: CanvasRenderingContext2D) {
    const dark = this.dayCycle.state.darkness;
    if (dark <= 0.15) return;
    if (!this.lanternHalo) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,190,90,0.55)');
        grad.addColorStop(0.5, 'rgba(255,120,50,0.22)');
        grad.addColorStop(1, 'rgba(255,90,20,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
      }
      this.lanternHalo = c;
    }
    const halo = this.lanternHalo;
    if (!halo) return;
    const pts: { x: number; y: number; r: number }[] = [];
    for (const t of this.village.traps) {
      if (t.kind === 'DEN') pts.push({ x: t.x, y: t.y - 32, r: 46 });
      else if (t.kind === 'HOA_DANG') pts.push({ x: t.x, y: t.y - 12, r: 40 });
    }
    if (this.terrain.delta) for (const p of this.terrain.delta.builtLanterns) pts.push({ x: p.x + 22, y: p.y - 62, r: 46 });
    for (const d of this.drifts) if (d.kind === 'LANTERN') pts.push({ x: d.x, y: d.y - 16, r: 40 });
    if (!pts.length) return;
    const glow = Math.min(1, dark * 1.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of pts) {
      if (!this.camera.isVisible(p.x, p.y, p.r)) continue;
      const fl = 0.85 + 0.15 * Math.sin(this.runClock * 9 + p.x) * Math.sin(this.runClock * 5.7 + p.y);
      ctx.globalAlpha = 0.5 * fl * glow;
      ctx.drawImage(halo, Math.round(p.x - p.r), Math.round(p.y - p.r), p.r * 2, p.r * 2);
    }
    ctx.restore();
  }

  /** Watches for the situations Bà Ngoại likes to comment on */
  private updateNarrator(dt: number) {
    const n = this.narrator;
    const p = this.player;
    n.update(dt);
    const syl = n.takeSyllable();
    if (syl) this.sound.playVoice(syl);
    if (p.isDead) return;
    const night = this.dayCycle.isNight;
    if (night && p.wadeDepth > 12) n.say('WADE');
    if (this.fear > 78) n.say('FEAR');
    if (p.health < p.maxHealth * 0.3) n.say('LOWHP');
    if (this.hunger < 25) n.say('HUNGRY');
    // standing still in the open for a long while
    const moving = Math.hypot(p.x - this.idleX, p.y - this.idleY) > 0.5;
    this.idleX = p.x;
    this.idleY = p.y;
    this.idleT = moving || this.input.isMouseDown ? 0 : this.idleT + dt;
    if (this.idleT > 25) {
      this.idleT = 0;
      n.say('IDLE');
    }
  }

  /** Burnt-off ground (ash from a grass fire) */
  private grassBurnt(x: number, y: number): boolean {
    const ch = this.chemistry;
    const c = Math.floor(x / ch.cellSize);
    const r = Math.floor(y / ch.cellSize);
    if (c < 0 || r < 0 || c >= ch.cols || r >= ch.rows) return false;
    const i = r * ch.cols + c;
    return ch.scorch[i] > 0 || ch.fireTimer[i] > 0;
  }

  /** Mud, river-blood and soot build up on you as you go, and water or rain wash them off */
  private updateGrime(dt: number, depth: number) {
    const p = this.player;
    const g = p.grime;
    const d = this.terrain.delta!;
    const moving = Math.hypot(p.x - this.idleX, p.y - this.idleY) > 0.5;
    if (depth > 0.03 && !p.inSkiff) {
      g.mud = Math.max(0, g.mud - dt * 0.3);
      g.blood = Math.max(0, g.blood - dt * 0.15);
      g.soot = Math.max(0, g.soot - dt * 0.25);
    } else if (moving && d.elevationAt(p.x, p.y) < 0.5) g.mud = Math.min(1, g.mud + dt * 0.07);
    else if (moving && this.chemistry.sampleAt(p.x, p.y).surface === CHEM_OIL) g.soot = Math.min(1, g.soot + dt * 0.05);
    const rain = this.weather.intensity;
    if (rain > 0.4) {
      if (!this.kit.has('AO_TOI')) g.mud = Math.max(0, g.mud - dt * 0.02 * rain);
      g.blood = Math.max(0, g.blood - dt * 0.03 * rain);
      g.soot = Math.max(0, g.soot - dt * 0.03 * rain);
    }
    // standing by flames blackens you
    const ch = this.chemistry;
    const c = Math.floor(p.x / ch.cellSize);
    const r = Math.floor(p.y / ch.cellSize);
    let fire = false;
    for (let dr = -1; dr <= 1 && !fire; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr >= 0 && cc >= 0 && rr < ch.rows && cc < ch.cols && ch.fireTimer[rr * ch.cols + cc] > 0) {
          fire = true;
          break;
        }
      }
    if (fire) g.soot = Math.min(1, g.soot + dt * 0.12);
  }

  /**
   * You can wade near the bank but not swim: a step that takes you deeper than shin-and-thigh water
   * is refused (sliding along the shore when one axis is still shallow), so the way across is a bridge,
   * the sandbar at low tide, or the skiff. A rising tide never traps you: stepping toward shallower
   * water is always allowed.
   */
  private keepOutOfDeepWater(x0: number, y0: number, dt: number) {
    const d = this.terrain.delta;
    const p = this.player;
    this.deepWarnT = Math.max(0, this.deepWarnT - dt);
    if (!d || this.hasSkiff || this.raftT > 0 || p.isDead || this.onMonkeyBridge(p.x, p.y)) return;
    const MAX = 0.12;
    const lim = Math.max(MAX, d.depthAt(x0, y0));
    if (d.depthAt(p.x, p.y) <= lim + 0.001) return;
    if (d.depthAt(p.x, y0) <= lim) p.y = y0;
    else if (d.depthAt(x0, p.y) <= lim) p.x = x0;
    else {
      p.x = x0;
      p.y = y0;
    }
    if (this.deepWarnT <= 0) {
      this.deepWarnT = 6;
      this.particles.spawnFloatingText('Nước sâu quá, lội không nổi. Phải tìm cầu mà qua', p.x, p.y - 60, '#9fd0e8', 11);
    }
  }

  /** Puddles, the duck pen, footprints, rice fields, hyacinth rafts and grass stubble: flat on the ground */
  private renderGroundLayer(ctx: CanvasRenderingContext2D) {
    this.renderMonkeyBridges(ctx);
    if (this.riverNet && this.camera.isVisible(this.riverNet.x, this.riverNet.y, 80)) TR.drawRiverNet(ctx, this.riverNet.x, this.riverNet.y);
    if (this.fishTrap && this.camera.isVisible(this.fishTrap.x, this.fishTrap.y, 80)) TR.drawFishTrap(ctx, this.fishTrap.x, this.fishTrap.y, true);
    if (this.fishTrap && this.camera.isVisible(this.fishTrap.x, this.fishTrap.y, 80)) TR.drawFishTrap(ctx, this.fishTrap.x, this.fishTrap.y, true);
    for (const t of this.mudTraps) if (this.camera.isVisible(t.x, t.y, 80)) TR.drawFishTrap(ctx, t.x, t.y, true);
    for (const tb of this.eelTubes) if (this.camera.isVisible(tb.x, tb.y, 80)) TR.drawEelTube(ctx, tb.x, tb.y);
    if (this.mirrorSpot && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.camera.isVisible(this.mirrorSpot.x, this.mirrorSpot.y, 80)) {
      const mx0 = Math.round(this.mirrorSpot.x / 2) * 2;
      const my0 = Math.round(this.mirrorSpot.y / 2) * 2;
      ctx.fillStyle = 'rgba(200, 215, 240, 0.55)';
      for (let yy = -10; yy <= 10; yy += 2) {
        const w = Math.round(Math.sqrt(Math.max(0, 1 - (yy * yy) / 100)) * 34 / 2) * 2;
        if (w < 2) continue;
        ctx.fillRect(mx0 - w, my0 + yy, w * 2, 2);
      }
      ctx.fillStyle = '#fff8d8';
      ctx.fillRect(mx0 - 6, my0 - 4, 12, 2);
      ctx.fillRect(mx0 - 2, my0 - 6, 4, 2);
      // Vong 24 — mua roi nuoc: hai con roi go nhay mua tren mat vung nuoc lang dem ram
      if (this.puppetNight === this.nightNumber && this.puppetWatchedNight !== this.nightNumber) {
        VP.drawWaterPuppet(ctx, mx0 - 16, my0 + 4, Math.floor(this.runClock * 2) % 2);
        VP.drawWaterPuppet(ctx, mx0 + 16, my0 + 2, (Math.floor(this.runClock * 2) + 1) % 2);
      }
    }
    if (this.bridgeSite && !this.bridgeBuilt && this.camera.isVisible(this.bridgeSite.x, this.bridgeSite.y, 80)) VP.drawMarkStake(ctx, this.bridgeSite.x, this.bridgeSite.y, this.bridgeFund, this.runClock);
    const dw0 = this.terrain.delta;
    if (dw0) {
      for (const h of dw0.houses) {
        const hi = dw0.houses.indexOf(h);
        if (!this.dikes.has(hi) && !this.dikeBroken.has(hi)) continue;
        if (!this.camera.isVisible(h.x + h.w / 2, h.y + h.h / 2, h.w + 60)) continue;
        const broken = this.dikeBroken.has(hi);
        ctx.fillStyle = broken ? 'rgba(90, 66, 40, 0.8)' : '#6a4a2a';
        const x0 = Math.round((h.x - 14) / 2) * 2;
        const y0 = Math.round((h.y - 14) / 2) * 2;
        const w0 = Math.round((h.w + 28) / 2) * 2;
        const h0 = Math.round((h.h + 28) / 2) * 2;
        ctx.fillRect(x0, y0, w0, 6);
        ctx.fillRect(x0, y0 + h0 - 6, broken ? w0 / 2 : w0, 6);
        ctx.fillRect(x0, y0, 6, h0);
        ctx.fillRect(x0 + w0 - 6, y0, 6, h0);
        ctx.fillStyle = '#8a6a3a';
        ctx.fillRect(x0, y0, w0, 2);
      }
    }
    if (dw0) {
      for (const h of dw0.houses) {
        const hi = dw0.houses.indexOf(h);
        if (!this.brickHouses.has(hi)) continue;
        if (!this.camera.isVisible(h.x + h.w / 2, h.y + h.h / 2, h.w + 60)) continue;
        ctx.fillStyle = '#9a4a30';
        const x0 = Math.round((h.x - 10) / 2) * 2;
        const y0 = Math.round((h.y + h.h - 12) / 2) * 2;
        const w0 = Math.round((h.w + 20) / 2) * 2;
        ctx.fillRect(x0, y0, w0, 10);
        ctx.fillStyle = '#c86a48';
        ctx.fillRect(x0, y0, w0, 2);
        ctx.fillStyle = '#7a3620';
        for (let bx = x0 + 8; bx < x0 + w0 - 4; bx += 16) ctx.fillRect(bx, y0 + 4, 2, 6);
      }
    }
    const dw = this.terrain.delta;
    for (const w of this.wrecks) {
      if (!dw || w.e <= dw.waterLine || !this.camera.isVisible(w.x, w.y, 80)) continue;
      PO.drawWreckBoat(ctx, Math.round(w.x / 2) * 2, Math.round(w.y / 2) * 2, w.seed, w.looted);
    }
    this.renderCritters(ctx);
    for (const pd of this.puddles) {
      if (!this.camera.isVisible(pd.x, pd.y, pd.r + 20)) continue;
      // Shrinks as it dries; a dark wet rim, sky-coloured water, a sheen line and rain rings
      const k = Math.min(1, pd.life / 8) * Math.min(1, (pd.max - pd.life) / 2 + 0.3);
      const rx = Math.round((pd.r * k) / 2) * 2;
      const ry = Math.round((pd.r * k * 0.55) / 2) * 2;
      if (rx < 4) continue;
      const cx = Math.round(pd.x / 2) * 2;
      const cy = Math.round(pd.y / 2) * 2;
      const night = this.dayCycle.isNight;
      for (let yy = -ry - 2; yy <= ry + 2; yy += 2) {
        const f = 1 - (yy * yy) / ((ry + 2) * (ry + 2));
        if (f <= 0) continue;
        const half = Math.round((rx + 2) * Math.sqrt(f) / 2) * 2 + (Math.round(Math.sin(pd.seed + yy * 0.7) * 1) * 2);
        ctx.fillStyle = 'rgba(30, 22, 14, 0.5)';
        ctx.fillRect(cx - half, cy + yy, half * 2, 2);
        const inner = half - 4;
        if (inner > 0 && Math.abs(yy) <= ry) {
          ctx.fillStyle = night ? 'rgba(26, 42, 56, 0.85)' : yy < 0 ? 'rgba(84, 118, 128, 0.8)' : 'rgba(62, 92, 104, 0.8)';
          ctx.fillRect(cx - inner, cy + yy, inner * 2, 2);
        }
      }
      ctx.fillStyle = night ? 'rgba(58, 84, 104, 0.8)' : 'rgba(184, 214, 224, 0.7)';
      ctx.fillRect(cx - Math.round(rx * 0.5 / 2) * 2, cy - Math.round(ry * 0.5 / 2) * 2, Math.round(rx * 0.6 / 2) * 2, 2);
      if (this.weather.intensity > 0.2) {
        const t = (this.runClock * 1.3 + pd.seed) % 1;
        const rr = Math.round((2 + t * 8) / 2) * 2;
        ctx.globalAlpha = 0.6 * (1 - t);
        ctx.fillStyle = '#e8f4f8';
        const ox = Math.round(Math.sin(pd.seed * 3) * rx * 0.4 / 2) * 2;
        ctx.fillRect(cx + ox - rr, cy, 2, 2);
        ctx.fillRect(cx + ox + rr, cy, 2, 2);
        ctx.fillRect(cx + ox, cy - Math.round(rr * 0.5 / 2) * 2, 2, 2);
        ctx.fillRect(cx + ox, cy + Math.round(rr * 0.5 / 2) * 2, 2, 2);
        ctx.globalAlpha = 1;
      }
    }
    if (this.pen) renderPen(ctx, this.pen, this.dayCycle.isNight);
    this.wildlife.renderPrints(ctx);
    for (const pd of this.paddies) {
      if (this.camera.isVisible(pd.x + pd.w / 2, pd.y + pd.h / 2, Math.max(pd.w, pd.h))) renderPaddy(ctx, pd, this.runClock, this.weather.wind, this.dayCycle.isNight, this.nightNumber >= 2);
    }
    this.wildlife.renderHyacinths(ctx, this.runClock, this.camera.x, this.camera.y, this.camera.virtualWidth / this.camera.getVirtualScale() / 2, this.camera.virtualHeight / this.camera.getVirtualScale() / 2);
    if (this.tallGrass) {
      const sc = this.camera.getVirtualScale();
      const hw = this.camera.virtualWidth / sc / 2;
      const hh = this.camera.virtualHeight / sc / 2;
      this.tallGrass.renderGround(ctx, this.camera.x - hw, this.camera.y - hh, this.camera.x + hw, this.camera.y + hh, (x, y) => this.grassBurnt(x, y));
    }
  }

  /** Close enough to the coop gate to work it (from either side) */
  private nearGate(): boolean {
    const pen = this.pen;
    if (!pen) return false;
    return Math.abs(this.player.x - (pen.x + pen.w / 2)) < 40 && Math.abs(this.player.y - (pen.y + pen.h)) < 36;
  }

  /** Is (x, y) in shade: under a palm crown, a mangrove, a house's eaves, or in the water? */
  private inShade(x: number, y: number): boolean {
    const d = this.terrain.delta;
    if (!d) return true;
    if (d.depthAt(x, y) > 0.02) return true;
    for (let i = 0; i < d.palms.length; i++) {
      const t = d.palms[i];
      if (t.kind === 'PALM') {
        const sh = palmShape(i + 1);
        if (Math.hypot(x - (t.x + sh.crownDx), (y - t.y) * 1.4) < 80) return true;
      } else if (t.kind === 'MANGROVE' && Math.hypot(x - t.x, (y - t.y) * 1.4) < 70) return true;
    }
    return d.houses.some((h) => x > h.x - 16 && x < h.x + h.w + 16 && y > h.y + h.h - 10 && y < h.y + h.h + 34);
  }

  /**
   * Nắng trưa (after Night is Coming's noon spirit, in Mekong form): around noon the open fields
   * bake you. Shade, water and coconuts cool you; past 60 you slow, past 85 Ma Nắng appears in the
   * heat haze, beckoning, and you start to suffer sunstroke.
   */
  private updateHeat(dt: number) {
    const p = this.player;
    const t = this.dayCycle.time01;
    const sun = Math.max(0, 1 - Math.abs(t - 0.27) / 0.08) * (1 - Math.min(1, this.weather.intensity * 1.5));
    const shade = this.inShade(p.x, p.y);
    if (sun > 0 && !shade && !p.isDead) this.heat = Math.min(100, this.heat + dt * 3 * sun * (this.kit.has('QUAT') ? 0.7 : 1) * (this.kit.has('NON') ? 0.7 : 1) * (this.wearingHat ? 0.5 : 1) * (this.weather.gust > 0 ? 0.5 : 1));
    else this.heat = Math.max(0, this.heat - dt * (p.wadeDepth > 0 ? 25 : shade ? 9 : 4));
    if (this.heat > 60) p.speedMultiplier = Math.min(p.speedMultiplier, 1 - (this.heat - 60) / 160);
    if (this.dazeT > 0) {
      this.dazeT -= dt;
      p.speedMultiplier = Math.min(p.speedMultiplier, 0.2);
    }
    if (this.heat > 85 && !p.isDead) {
      if (!this.maNang) {
        // out in the open field, on dry ground
        let mx = p.x + 220;
        let my = p.y;
        for (let k = 0; k < 24; k++) {
          const a = Math.random() * Math.PI * 2;
          const x = p.x + Math.cos(a) * 220;
          const y = p.y + Math.sin(a) * 160;
          if ((this.terrain.delta?.depthAt(x, y) ?? 0) === 0) {
            mx = x;
            my = y;
            break;
          }
        }
        this.maNang = { x: mx, y: my, t: 0 };
        this.particles.spawnFloatingText('Nắng chói đầu... ngoài đồng có bóng ai mặc áo trắng đứng vẫy', p.x, p.y - 60, '#fff0b0', 11);
        this.narrator.say('HEAT', true);
      }
      this.heatTick = (this.heatTick ?? 0) + dt;
      if (this.heatTick > 1) {
        this.heatTick = 0;
        if (p.takeDamage(2)) this.lastHitBy = 'say nắng';
      }
    }
    const m = this.maNang;
    if (m) {
      m.t += dt;
      // she drifts toward you through the haze; reach her (or cool down) and she is gone
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dd = Math.hypot(dx, dy) || 1;
      m.x += (dx / dd) * 18 * dt;
      m.y += (dy / dd) * 18 * dt;
      if (dd < 40) {
        this.dazeT = 1.4;
        this.particles.spawnFloatingText('Choáng váng, trời đất quay cuồng', p.x, p.y - 50, '#ffd27a', 12);
        this.heat = Math.max(0, this.heat - 30);
        this.maNang = null;
      } else if (this.heat < 50 || sun <= 0) this.maNang = null;
    }
  }
  private heatTick = 0;
  private dazeT = 0;

  /** Villagers go about their day; at night the drowned batter the doors of houses with people inside */
  private updatePeople(dt: number) {
    if (!this.people.length) return;
    updateVillagers(this.people, this.doors, dt, this.dayCycle.time01, this.player.x, this.player.y, (v, text) => this.particles.spawnFloatingText(text, v.x, v.y - 60, '#f4ead0', 11), (x, y) => this.zombieGrid.queryInto(x, y, 130, this.scratchTrap).some((z) => !z.isDead && z.emergeTimer <= 0), (x, y, fx, fy) => {
      const d = this.terrain.delta;
      if (!d) return true;
      if (d.depthAt(x, y) <= 0.12) return true;
      // like the player: always allowed to climb toward shallower ground
      return d.elevationAt(x, y) > d.elevationAt(fx, fy);
    });
    if (!this.dayCycle.isNight) return;
    this.doors.forEach((door, i) => {
      const inside = this.people.filter((v) => v.house === i && v.state === 'HOME');
      if (!inside.length) return;
      if (this.ghostLanternDoors.includes(i) || this.coupletDoors.includes(i)) return;
      let banging = false;
      for (const z of this.zombieGrid.queryInto(door.x, door.y, 34, this.scratchTrap)) if (!z.isDead && z.emergeTimer <= 0 && z.type !== ZombieType.BOSS) banging = true;
      if (!banging) return;
      if (door.hp > 7.9 && door.hp - dt <= 7.9) this.particles.spawnFloatingText('Có tiếng đập cửa! Người trong nhà la cầu cứu', door.x, door.y - 90, '#ff9a7a', 11);
      // the owl on the roof hoots three times when the door is about to give way
      if (door.hp > 3 && door.hp - dt <= 3) {
        this.packWarn.push({ x: door.x, y: door.y, t: 5 });
        this.sound.playCrow();
        this.particles.spawnFloatingText('Cú kêu ba tiếng trên nóc nhà... cửa sắp bể rồi!', door.x, door.y - 110, '#ffb0a0', 12);
      }
      // a lamp or fire burning by the door makes them shy of it
      door.hp -= dt * (this.village.traps.some((t) => (t.kind === 'DEN' || t.kind === 'LUA') && Math.hypot(t.x - door.x, t.y - door.y) < 120) ? 0.5 : 1);
      if (door.hp <= 0) {
        const v = inside[0];
        v.state = 'TAKEN';
        this.diary.noteTaken();
        if (this.terrain.delta && this.graves.length < 12) {
          // a row of markers on the high ground at the village's edge
          const dl = this.terrain.delta;
          const vg = dl.village;
          const last = this.graves[this.graves.length - 1];
          for (let k = 0; k < 80; k++) {
            const a = k * 0.7 + 2.2;
            const gx = last && k < 6 ? last.x + 26 + k * 6 : vg.x + Math.cos(a) * vg.r * (0.5 + k * 0.01);
            const gy = last && k < 6 ? last.y : vg.y + Math.sin(a) * vg.r * (0.4 + k * 0.01);
            if (dl.depthAt(gx, gy) > 0 || dl.elevationAt(gx, gy) < 0.53 || dl.inHouse(gx, gy, 50) || dl.onPath(gx, gy, 12)) continue;
            this.graves.push({ x: gx, y: gy, day: -1 });
            break;
          }
        }
        if (this.dare?.kind === 'NO_TAKEN') this.dare.failed = true;
        door.hp = 8;
        this.fear = Math.min(100, this.fear + 25);
        this.sound.playBossRoar();
        this.ui.showEventBanner('💔 Cửa nhà vỡ toang. Người Chìm lôi một người trong làng xuống sông...', 4500);
        this.narrator.say('TAKEN', true);
      }
    });
  }

  /** The door of a house you are standing at, if any */
  private nearDoor(): Door | null {
    const p = this.player;
    return this.doors.find((d) => Math.abs(d.x - p.x) < 30 && Math.abs(d.y - p.y) < 26) ?? null;
  }

  /** Standing on the village pier, close to its far end */
  private atPierEnd(): boolean {
    const d = this.terrain.delta;
    const pier = d?.layout.boardwalks[0];
    if (!pier) return false;
    const p = this.player;
    return p.x > pier.x - 30 && p.x < pier.x + pier.w + 30 && p.y > pier.y - 30 && p.y < pier.y + pier.h + 30 && d!.depthAt(p.x, p.y + 60) + d!.depthAt(p.x, p.y - 60) + d!.depthAt(p.x + 60, p.y) + d!.depthAt(p.x - 60, p.y) > 0.05;
  }

  /**
   * Mùa nước nổi: at the top of each night's tide, low houses whose door is under water are given
   * up (their people move in with the nearest dry neighbour) and flooded rice fields rot.
   */
  /** Fire reaching a house sets its roof alight; unless doused with well water it burns down in 35 s */
  private updateHouseFires(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    this.fireScanT -= dt;
    if (this.fireScanT <= 0) {
      this.fireScanT = 0.5;
      d.houses.forEach((h, i) => {
        if (this.houseFire.has(i) || this.floodedHouses.has(i) || this.brickHouses.has(i)) return;
        for (const [fx, fy] of [[0.5, 1], [0, 1], [1, 1], [0.5, 0.5]]) {
          if (this.chemistry.sampleAt(h.x + h.w * fx, h.y + h.h * fy).onFire) {
            this.houseFire.set(i, 0);
            this.ui.showEventBanner('🔥 Cháy nhà! Lửa bén lên mái lá. Ra giếng xách nước (E) mà dập!', 4500);
            break;
          }
        }
      });
    }
    for (const [i, t] of this.houseFire) {
      // heavy rain puts it out on its own
      if (this.weather.intensity > 0.6) {
        this.houseFire.delete(i);
        continue;
      }
      const nt = t + dt;
      if (nt < 35) {
        this.houseFire.set(i, nt);
        continue;
      }
      this.houseFire.delete(i);
      this.floodedHouses.add(i);
      const h = d.houses[i];
      const dry = d.houses.map((o, j) => ({ j, dist: Math.hypot(o.x - h.x, o.y - h.y) })).filter((o) => o.j !== i && !this.floodedHouses.has(o.j)).sort((a, b) => a.dist - b.dist)[0];
      for (const v of this.people) {
        if (v.house !== i || v.state === 'TAKEN' || !dry) continue;
        v.house = dry.j;
        v.x = this.doors[dry.j].x;
        v.y = this.doors[dry.j].y;
      }
      this.ui.showEventBanner('🏚 Một căn nhà cháy rụi. Người trong nhà dọn qua ở nhờ hàng xóm.', 4500);
    }
  }

  private updateFloodSeason() {
    const d = this.terrain.delta;
    if (!d || !this.dayCycle.isNight || d.tide < 0.97 || this.floodChecked === this.nightNumber) return;
    this.floodChecked = this.nightNumber;
    // Vong 22 — de bao lang: da xay xong thi chan het nuoc lu dem nay
    if (this.villageDikeBuilt) {
      this.ui.showEventBanner('🌊 Đê bao làng chặn nước lũ — nhà cửa, ruộng lúa đều khô ráo!', 4000);
      return;
    }
    let moved = 0;
    d.houses.forEach((h, i) => {
      if (this.floodedHouses.has(i) || !d.isWet(h.x + h.w / 2, h.y + h.h + 10)) return;
      // Vong 21 — cay ban chan song: nha trong 350 cua cay ban lon thi khong ngap
      if (this.banTrees.some((b) => this.nightNumber - b.day >= 2 && Math.hypot(b.x - (h.x + h.w / 2), b.y - (h.y + h.h / 2)) < 350)) {
        this.particles.spawnFloatingText('Cây bần chắn sóng, nhà này không ngập!', h.x + h.w / 2, h.y - 40, '#9ac078', 12);
        return;
      }
      if (this.brickHouses.has(i)) {
        this.particles.spawnFloatingText('Nhà gạch đứng vững giữa nước lũ!', h.x + h.w / 2, h.y - 40, '#e08a5a', 12);
        return;
      }
      if (this.dikes.has(i)) {
        this.dikes.delete(i);
        this.dikeBroken.add(i);
        this.particles.spawnFloatingText('Đê bao vỡ rồi, mà nhà còn nguyên! Sáng mai sửa lại bằng 1 tre', h.x + h.w / 2, h.y - 40, '#d8b078', 12);
        return;
      }
      this.floodedHouses.add(i);
      this.diary.noteFlooded();
      this.salvage.push({ x: h.x + h.w / 2 + 30, y: h.y + h.h + 16 });
      const dry = d.houses
        .map((o, j) => ({ j, dist: Math.hypot(o.x - h.x, o.y - h.y) }))
        .filter((o) => o.j !== i && !this.floodedHouses.has(o.j))
        .sort((a, b) => a.dist - b.dist)[0];
      for (const v of this.people) {
        if (v.house !== i || v.state === 'TAKEN') continue;
        if (dry) {
          v.house = dry.j;
          v.x = this.doors[dry.j].x;
          v.y = this.doors[dry.j].y;
        }
        moved++;
      }
    });
    let rotted = 0;
    for (const pd of this.paddies) {
      if (!pd.burnt && d.isWet(pd.x + pd.w / 2, pd.y + pd.h / 2)) {
        pd.burnt = true;
        rotted++;
      }
    }
    if (moved || rotted) {
      const parts = [moved ? `${moved} người phải bỏ nhà ngập lên ở nhờ hàng xóm` : '', rotted ? `${rotted} ô ruộng chìm, lúa chết úng` : ''].filter(Boolean);
      this.ui.showEventBanner(`🌊 Mùa nước nổi: nước lên tới thềm. ${parts.join(', ')}.`, 5000);
      this.narrator.say('FLOOD', true);
    }
  }
  private floodChecked = 0;
  private floodedHouses = new Set<number>();
  /** Đê bao chống lũ: nhà đã đắp đê (chỉ số nhà) và đê đã vỡ chờ sửa lại */
  private dikes = new Set<number>();
  private dikeBroken = new Set<number>();
  /** Vong 11 — lop mai nha dot mua mua: mua lon lam dot 2 mai nha; E lop 1 tre truoc toi; nha nao con dot toi dem thi dan trong nha om, khong gop dan sang sau */
  private leakyHouses = new Set<number>();
  private sickHouses = new Set<number>();
  private sickDay = -1;
  /** Vong 19 — ganh nuoc cho nha om: ton 1 gau gieng, 1 nha om khoi ngay + 1 cong duc, 1 lan/ngay */
  private waterDay = -1;
  /** Houses on fire (index -> seconds burning) and whether you are carrying a bucket of well water */
  private houseFire = new Map<number, number>();
  private bucket = false;
  private fireScanT = 0;

  /**
   * Kingdom-style light on water and land: at night a shimmering silver moon path lies across the
   * river (only where there is water); at dawn low mist rolls over the rice fields and burns off.
   */
  private renderMoonAndMist(ctx: CanvasRenderingContext2D) {
    const d = this.terrain.delta!;
    const t = this.dayCycle.time01;
    const dark = this.dayCycle.state.darkness;
    const sc = this.camera.getVirtualScale();
    const hw = this.camera.virtualWidth / sc / 2;
    const hh = this.camera.virtualHeight / sc / 2;
    this.camera.applyTransform(ctx);
    if (dark > 0.35) {
      // the moon hangs to the south-west: its path runs diagonally across the view
      const k = Math.min(1, (dark - 0.35) * 2.5);
      const cx = this.camera.x - hw * 0.2;
      // Bước 9: mặt nước chỉ đổi khi mực nước đổi (thủy triều/sóng/lũ/cống mở) hoặc camera đi xa,
      // nên cache lưới ướt/khô của khung hình thay vì gọi depthAt cho từng điểm lấp lánh.
      const waterKey = Math.round(d.waterLine * 100) + ':' + Math.round(d.floodZones.reduce((a, z) => a + z.amount, 0) * 50);
      const moved = Math.abs(this.camera.x - this.moonWetCamX) > 200 || Math.abs(this.camera.y - this.moonWetCamY) > 200;
      if (waterKey !== this.moonWetKey || moved || !this.moonWetGrid.length) {
        this.moonWetKey = waterKey;
        this.moonWetCamX = this.camera.x;
        this.moonWetCamY = this.camera.y;
        const x0 = Math.floor((this.camera.x - hw - 120) / 24) * 24;
        const y0 = Math.floor((this.camera.y - hh - 24) / 12) * 12;
        const cols = Math.ceil((hw * 2 + 240) / 24);
        const rows = Math.ceil((hh * 2 + 48) / 12);
        const grid = new Uint8Array(cols * rows);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (d.depthAt(x0 + c * 24 + 12, y0 + r * 12 + 6) >= 0.03) grid[r * cols + c] = 1;
          }
        }
        this.moonWetX0 = x0;
        this.moonWetY0 = y0;
        this.moonWetCols = cols;
        this.moonWetRows = rows;
        this.moonWetGrid = grid;
      }
      ctx.fillStyle = '#dfe8f0';
      for (let y = this.camera.y - hh; y < this.camera.y + hh; y += 12) {
        const bandX = cx + (y - this.camera.y) * 0.35;
        for (let i = 0; i < 6; i++) {
          const x = bandX + Math.sin(y * 0.07 + i * 2.1 + this.runClock * 1.3) * 46 + (i - 2.5) * 10;
          const gc = Math.floor((x - this.moonWetX0) / 24);
          const gr = Math.floor((y - this.moonWetY0) / 12);
          if (gc < 0 || gr < 0 || gc >= this.moonWetCols || gr >= this.moonWetRows) continue;
          if (!this.moonWetGrid[gr * this.moonWetCols + gc]) continue;
          const tw = Math.sin(this.runClock * 4 + x * 0.3 + y * 0.11);
          if (tw < 0.1) continue;
          ctx.globalAlpha = k * 0.55 * tw;
          ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, tw > 0.7 ? 6 : 4, 2);
        }
      }
      ctx.globalAlpha = 1;
    }
    const dawn = t < 0.12 ? 1 - t / 0.12 : t > 0.96 ? (t - 0.96) / 0.04 : 0;
    if (dawn > 0 && this.paddies.length) {
      ctx.fillStyle = '#eef2ee';
      for (const pd of this.paddies) {
        if (!this.camera.isVisible(pd.x + pd.w / 2, pd.y + pd.h / 2, pd.w)) continue;
        for (let row = 0; row < pd.h + 30; row += 6) {
          const drift = Math.sin(this.runClock * 0.4 + row * 0.2 + pd.seed) * 24;
          const w = pd.w * (0.5 + 0.5 * Math.sin(row * 0.31 + pd.seed));
          ctx.globalAlpha = dawn * 0.16 * (0.6 + 0.4 * Math.sin(row * 0.5 + this.runClock));
          ctx.fillRect(Math.round((pd.x + (pd.w - w) / 2 + drift) / 2) * 2, Math.round((pd.y - 20 + row) / 2) * 2, Math.round(w / 2) * 2, 4);
        }
      }
      ctx.globalAlpha = 1;
    }
    this.camera.restoreTransform(ctx);
  }

  /** A festival day: each one bends the rules until the next dawn */
  private startFestival(kind: 'RAM' | 'GIO' | 'CHO_HOA' | 'TRUNG_THU' | 'TET') {
    const d = this.terrain.delta;
    if (!d) return;
    this.festival = kind;
    if (kind === 'RAM') {
      // Rằm: the whole village lights its lanterns, and the coming night is a little less frightening
      for (const p of d.pois) if (p.kind === 'LANTERN') p.done = true;
      this.rebuildLightPoints();
      this.blessedNight = this.nightNumber + 1;
      this.ui.showEventBanner('🌕 Rằm tháng Bảy. Cả xóm cúng cô hồn, thắp hết đèn lồng. Đêm nay bớt sợ.', 5500);
    } else if (kind === 'GIO') {
      // Đám giỗ: a neighbour's death anniversary, a feast for all, and more strangers at the gate tonight
      this.eat(60);
      this.player.cash += 20;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 20);
      this.ui.showEventBanner('🍲 Nhà bên có đám giỗ, mời cả xóm ăn. No bụng, được lì xì $20. Tối nay chắc lắm khách lạ ghé...', 5500);
    } else if (kind === 'TET') {
      // Tết: bánh tét from every kitchen, lì xì in red envelopes, and firecrackers that keep the drowned back at dusk
      this.pantry.GAO += 4;
      this.eat(50);
      this.player.cash += 40;
      this.blessedNight = this.nightNumber + 1;
      this.lucky = true;
      this.ui.showEventBanner('🧧 Tết tới! Nhà nào cũng gói bánh tét, cho bạn 4 đòn bánh, lì xì $40. Pháo nổ đì đùng, cả ngày hên, tối nay bớt sợ.', 6000);
      // Vong 12 — ong do viet so cau an dem Tet: ngay Tet ong do ngoi o dinh viet so
      if (this.dinh) {
        this.scholar = { x: this.dinh.x + 90, y: this.dinh.y + 60 };
        this.particles.spawnFloatingText('🧧 Ông đồ ngồi ở đình viết sớ cầu an! Mua sớ $10, dán trước cửa đình thì đêm nay Người Chìm kéo lên ít hơn', this.player.x, this.player.y - 110, '#ffd27a', 12);
      }
    } else if (kind === 'TRUNG_THU') {
      // Trung Thu: mooncakes for everyone, and tonight the children carry star lanterns round the square
      this.eat(40);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 20);
      this.blessedNight = this.nightNumber + 1;
      this.paradeNight = this.nightNumber + 1;
      this.ui.showEventBanner('🥮 Tết Trung Thu! Cả xóm chia bánh nướng bánh dẻo. Tối nay tụi nhỏ rước đèn ông sao quanh làng, ai cũng bớt sợ.', 5500);
    } else {
      this.ui.showEventBanner('🌸 Chợ hoa trên sông! Ghe bầu chở hoa về, đồ ở chợ nổi bán nửa giá cả ngày hôm nay.', 5500);
    }
    this.sound.playAchievement();
  }

  /** Before a storm, storks fly hurriedly home across the sky: a reader of the sky gets a warning */
  private updateStorks(dt: number) {
    const soon = !!this.terrain.delta && this.weather.stormSoon && !this.dayCycle.isNight;
    if (soon && !this.stormWarned) {
      this.stormWarned = true;
      const n = 7 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) this.storks.push({ x: -30 - (i % 4) * 26 - Math.random() * 20, y: 30 + i * 9 + Math.random() * 10, s: 70 + Math.random() * 20 });
      this.particles.spawnFloatingText('Cò bay về tổ dáo dác... sắp có giông', this.player.x, this.player.y - 70, '#e0ecf4', 11);
      this.narrator.say('STORKS', true);
    }
    if (!this.weather.stormSoon) this.stormWarned = false;
    for (const b of this.storks) b.x += b.s * dt;
    this.storks = this.storks.filter((b) => b.x < this.camera.virtualWidth + 40);
  }

  /** By the village campfire, the kitchen */
  private atHearth(): boolean {
    const c = this.parallax.campfires[0];
    if (this.village.traps.some((t) => t.kind === 'LUA' && Math.hypot(t.x - this.player.x, t.y - this.player.y) < 60)) return true;
    return !!c && !!this.terrain.delta && Math.hypot(c.x - this.player.x, c.y - this.player.y) < 70;
  }

  /** The best dish the pantry can make, or null */
  private bestDish(): { name: string; use: Partial<Record<'CA' | 'GAO' | 'TRUNG' | 'RAU' | 'DUA' | 'SEN' | 'LEN' | 'TOM' | 'LA' | 'SD' | 'MIA' | 'DU' | 'OT' | 'KHE' | 'RD' | 'GAI' | 'COC' | 'SA' | 'GAC' | 'BAU' | 'ME' | 'CC' | 'NGH', number>>; belly: number; hp: number; cool: number; calm: number } | null {
    const k = this.pantry;
    const dua = this.village.res.DUA;
    if (this.lotusPods >= 1 && dua >= 1) return { name: 'Chè hạt sen nước cốt dừa', use: { SEN: 1, DUA: 1 }, belly: 40, hp: 30, cool: 20, calm: 20 };
    if (k.CA >= 2 && k.GAO >= 1 && dua >= 1) return { name: 'Canh chua cá lóc với cơm', use: { CA: 2, GAO: 1, DUA: 1 }, belly: 100, hp: 60, cool: 50, calm: 40 };
    if (k.GAO >= 2 && k.TRUNG >= 2 && dua >= 1) return { name: 'Bánh xèo nước cốt dừa, giòn rụm', use: { GAO: 2, TRUNG: 2, DUA: 1 }, belly: 90, hp: 45, cool: 0, calm: 35 };
    if (k.CA >= 1 && k.GAO >= 1) return { name: 'Cá kho tộ với cơm trắng', use: { CA: 1, GAO: 1 }, belly: 75, hp: 25, cool: 0, calm: 25 };
    if (k.CA >= 1 && this.bitterLeaves >= 2) return { name: 'Lẩu cá kèo rau đắng', use: { CA: 1, RD: 2 }, belly: 60, hp: 20, cool: 0, calm: 10 };
    if (k.CA >= 1 && this.chiliPods >= 1) return { name: 'Cá kho ớt hiểm', use: { CA: 1, OT: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 };
    if (k.CA >= 1 && this.lemongrassStalks >= 1) return { name: 'Cá kho sả ớt', use: { CA: 1, SA: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 };
    if (k.CA >= 1 && this.turmericRoots >= 1) return { name: 'Cá kho nghệ', use: { CA: 1, NGH: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 };
    if (this.crabHerbLeaves >= 2 && k.TRUNG >= 1) return { name: 'Gỏi rau càng cua', use: { CC: 2, TRUNG: 1 }, belly: 50, hp: 15, cool: 0, calm: 5 };
    if (k.CA >= 1 && this.bauPods >= 1) return { name: 'Canh bầu nấu cá', use: { CA: 1, BAU: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 };
    if (k.CA >= 1 && this.hogPlumPods >= 1) return { name: 'Canh chua cá cóc', use: { CA: 1, COC: 1 }, belly: 55, hp: 15, cool: 0, calm: 10 };
    if (k.CA >= 1 && this.tamarindPods >= 1) return { name: 'Canh chua cá nấu me', use: { CA: 1, ME: 1 }, belly: 55, hp: 15, cool: 0, calm: 10 };
    if (k.CA >= 1 && this.soDua >= 2) return { name: 'Canh chua bông so đũa', use: { CA: 1, SD: 2 }, belly: 50, hp: 20, cool: 0, calm: 10 };
    if (k.CA >= 1 && this.starfruitPods >= 2) return { name: 'Cá kho khế', use: { CA: 1, KHE: 2 }, belly: 50, hp: 15, cool: 0, calm: 5 };
    if (this.ramieLeaves >= 2 && k.GAO >= 1) return { name: 'Bánh ít lá gai', use: { GAI: 2, GAO: 1 }, belly: 50, hp: 10, cool: 0, calm: 5 };
    if (this.gacPods >= 1 && k.GAO >= 1) return { name: 'Xôi gấc', use: { GAC: 1, GAO: 1 }, belly: 50, hp: 15, cool: 0, calm: 5 };
    if (k.CA >= 2) return { name: 'Chả cá thác lác chiên giòn', use: { CA: 2 }, belly: 45, hp: 20, cool: 0, calm: 15 };
    if (this.bananaLeaves >= 4 && k.GAO >= 1) return { name: 'Bánh tét lá chuối', use: { LA: 4, GAO: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 };
    if (this.ocLen >= 2 && dua >= 1) return { name: 'Ốc len xào dừa', use: { LEN: 2, DUA: 1 }, belly: 40, hp: 15, cool: 0, calm: 10 };
    if (this.tomCang >= 2) return { name: 'Tôm càng nướng muối ớt', use: { TOM: 2 }, belly: 50, hp: 20, cool: 0, calm: 10 };
    if (this.pandanLeaves >= 2 && k.GAO >= 1) return { name: 'Chè lá dứa', use: { DU: 2, GAO: 1 }, belly: 45, hp: 10, cool: 10, calm: 5 };
    if (this.mia >= 2) return { name: 'Nước mía đá', use: { MIA: 2 }, belly: 35, hp: 10, cool: 15, calm: 5 };
    if (k.RAU >= 2 && k.GAO >= 1) return { name: 'Rau muống xào tỏi với cơm', use: { RAU: 2, GAO: 1 }, belly: 60, hp: 20, cool: 30, calm: 10 };
    if (k.TRUNG >= 1 && k.GAO >= 1) return { name: 'Cháo trứng nóng', use: { TRUNG: 1, GAO: 1 }, belly: 55, hp: 40, cool: 40, calm: 0 };
    if (k.GAO >= 1 && dua >= 1) return { name: 'Cơm nấu nước dừa', use: { GAO: 1, DUA: 1 }, belly: 50, hp: 10, cool: 70, calm: 0 };
    if (dua >= 2) return { name: 'Chè chuối chưng nước cốt dừa', use: { DUA: 2 }, belly: 30, hp: 10, cool: 20, calm: 45 };
    if (k.CA >= 1) return { name: 'Cá nướng trui', use: { CA: 1 }, belly: 35, hp: 10, cool: 0, calm: 0 };
    if (k.RAU >= 1) return { name: 'Rau muống luộc chấm mắm', use: { RAU: 1 }, belly: 15, hp: 5, cool: 20, calm: 0 };
    if (k.TRUNG >= 1) return { name: 'Trứng luộc', use: { TRUNG: 1 }, belly: 20, hp: 5, cool: 0, calm: 0 };
    return null;
  }

  /** Vong 20 — cai thien D: mon nau duoc thu hai (sau mon ngon nhat), de prompt bep hien them */
  private secondDish(): string | null {
    const k = this.pantry;
    const dua = this.village.res.DUA;
    const names: string[] = [];
    if (this.lotusPods >= 1 && dua >= 1) names.push('Chè hạt sen nước cốt dừa');
    if (k.CA >= 2 && k.GAO >= 1 && dua >= 1) names.push('Canh chua cá lóc với cơm');
    if (k.GAO >= 2 && k.TRUNG >= 2 && dua >= 1) names.push('Bánh xèo nước cốt dừa, giòn rụm');
    if (k.CA >= 1 && k.GAO >= 1) names.push('Cá kho tộ với cơm trắng');
    if (k.CA >= 1 && this.bitterLeaves >= 2) names.push('Lẩu cá kèo rau đắng');
    if (k.CA >= 1 && this.chiliPods >= 1) names.push('Cá kho ớt hiểm');
    if (k.CA >= 1 && this.lemongrassStalks >= 1) names.push('Cá kho sả ớt');
    if (k.CA >= 1 && this.turmericRoots >= 1) names.push('Cá kho nghệ');
    if (this.crabHerbLeaves >= 2 && k.TRUNG >= 1) names.push('Gỏi rau càng cua');
    if (k.CA >= 1 && this.bauPods >= 1) names.push('Canh bầu nấu cá');
    if (k.CA >= 1 && this.hogPlumPods >= 1) names.push('Canh chua cá cóc');
    if (k.CA >= 1 && this.tamarindPods >= 1) names.push('Canh chua cá nấu me');
    if (k.CA >= 1 && this.soDua >= 2) names.push('Canh chua bông so đũa');
    if (k.CA >= 1 && this.starfruitPods >= 2) names.push('Cá kho khế');
    if (this.ramieLeaves >= 2 && k.GAO >= 1) names.push('Bánh ít lá gai');
    if (this.gacPods >= 1 && k.GAO >= 1) names.push('Xôi gấc');
    if (k.CA >= 2) names.push('Chả cá thác lác chiên giòn');
    if (this.bananaLeaves >= 4 && k.GAO >= 1) names.push('Bánh tét lá chuối');
    if (this.ocLen >= 2 && dua >= 1) names.push('Ốc len xào dừa');
    if (this.tomCang >= 2) names.push('Tôm càng nướng muối ớt');
    if (this.pandanLeaves >= 2 && k.GAO >= 1) names.push('Chè lá dứa');
    if (this.mia >= 2) names.push('Nước mía đá');
    if (k.RAU >= 2 && k.GAO >= 1) names.push('Rau muống xào tỏi với cơm');
    if (k.TRUNG >= 1 && k.GAO >= 1) names.push('Cháo trứng nóng');
    if (k.GAO >= 1 && dua >= 1) names.push('Cơm nấu nước dừa');
    if (dua >= 2) names.push('Chè chuối chưng nước cốt dừa');
    if (k.CA >= 1) names.push('Cá nướng trui');
    if (k.RAU >= 1) names.push('Rau muống luộc chấm mắm');
    if (k.TRUNG >= 1) names.push('Trứng luộc');
    return names[1] ?? null;
  }

  /** Vong 21 — cai thien C: mon dang chon nau duoc toi da may lan voi nguyen lieu dang co */
  private dishCount(dish: { use: Partial<Record<string, number>> }): number {
    let n = Infinity;
    for (const [key, need] of Object.entries(dish.use)) {
      const have = key === 'DUA' ? this.village.res.DUA : key === 'SEN' ? this.lotusPods : key === 'LEN' ? this.ocLen : key === 'TOM' ? this.tomCang : key === 'LA' ? this.bananaLeaves : key === 'SD' ? this.soDua : key === 'MIA' ? this.mia : key === 'DU' ? this.pandanLeaves : key === 'OT' ? this.chiliPods : key === 'KHE' ? this.starfruitPods : key === 'RD' ? this.bitterLeaves : key === 'GAI' ? this.ramieLeaves : key === 'COC' ? this.hogPlumPods : key === 'ME' ? this.tamarindPods : key === 'SA' ? this.lemongrassStalks : key === 'CC' ? this.crabHerbLeaves : key === 'NGH' ? this.turmericRoots : key === 'GAC' ? this.gacPods : key === 'BAU' ? this.bauPods : this.pantry[key as 'CA' | 'GAO' | 'TRUNG' | 'RAU'];
      n = Math.min(n, Math.floor(have / (need ?? 1)));
    }
    return n === Infinity ? 0 : n;
  }

  /** Vòng 16 — món gần đủ nguyên liệu nhất khi bếp trống: tên + món thiếu, để prompt chỉ đường */
  private closestDish(): { name: string; missing: string } | null {
    const k = this.pantry;
    const have: Record<string, number> = { CA: k.CA, GAO: k.GAO, TRUNG: k.TRUNG, RAU: k.RAU, DUA: this.village.res.DUA, SEN: this.lotusPods, LEN: this.ocLen, TOM: this.tomCang, LA: this.bananaLeaves, SD: this.soDua, MIA: this.mia, DU: this.pandanLeaves, OT: this.chiliPods, KHE: this.starfruitPods, RD: this.bitterLeaves, GAI: this.ramieLeaves, COC: this.hogPlumPods, ME: this.tamarindPods, SA: this.lemongrassStalks, CC: this.crabHerbLeaves, GAC: this.gacPods, BAU: this.bauPods, NGH: this.turmericRoots };
    const label: Record<string, string> = { CA: 'cá', GAO: 'gạo', TRUNG: 'trứng', RAU: 'rau', DUA: 'dừa', SEN: 'gương sen', LEN: 'ốc len', TOM: 'tôm càng', LA: 'lá chuối', SD: 'bông so đũa', MIA: 'mía', DU: 'lá dứa', OT: 'ớt hiểm', KHE: 'khế chua', RD: 'rau đắng', GAI: 'lá gai', COC: 'cóc', ME: 'me', SA: 'sả', CC: 'rau càng cua', GAC: 'gấc', BAU: 'bầu', NGH: 'nghệ' };
    const recipes: { name: string; use: Partial<Record<string, number>> }[] = [
      { name: 'Chè hạt sen nước cốt dừa', use: { SEN: 1, DUA: 1 } },
      { name: 'Canh chua cá lóc với cơm', use: { CA: 2, GAO: 1, DUA: 1 } },
      { name: 'Bánh xèo nước cốt dừa, giòn rụm', use: { GAO: 2, TRUNG: 2, DUA: 1 } },
      { name: 'Cá kho tộ với cơm trắng', use: { CA: 1, GAO: 1 } },
      { name: 'Canh chua bông so đũa', use: { CA: 1, SD: 2 } },
      { name: 'Chả cá thác lác chiên giòn', use: { CA: 2 } },
      { name: 'Bánh tét lá chuối', use: { LA: 4, GAO: 1 } },
      { name: 'Ốc len xào dừa', use: { LEN: 2, DUA: 1 } },
      { name: 'Tôm càng nướng muối ớt', use: { TOM: 2 } },
      { name: 'Nước mía đá', use: { MIA: 2 } },
      { name: 'Chè lá dứa', use: { DU: 2, GAO: 1 } },
      { name: 'Cá kho ớt hiểm', use: { CA: 1, OT: 1 } },
      { name: 'Cá kho sả ớt', use: { CA: 1, SA: 1 } },
      { name: 'Gỏi rau càng cua', use: { CC: 2, TRUNG: 1 } },
      { name: 'Canh chua cá cóc', use: { CA: 1, COC: 1 } },
      { name: 'Canh chua cá nấu me', use: { CA: 1, ME: 1 } },
      { name: 'Cá kho khế', use: { CA: 1, KHE: 2 } },
      { name: 'Bánh ít lá gai', use: { GAI: 2, GAO: 1 } },
      { name: 'Xôi gấc', use: { GAC: 1, GAO: 1 } },
      { name: 'Canh bầu nấu cá', use: { CA: 1, BAU: 1 } },
      { name: 'Cá kho nghệ', use: { CA: 1, NGH: 1 } },
      { name: 'Lẩu cá kèo rau đắng', use: { CA: 1, RD: 2 } },
      { name: 'Rau muống xào tỏi với cơm', use: { RAU: 2, GAO: 1 } },
      { name: 'Cháo trứng nóng', use: { TRUNG: 1, GAO: 1 } },
      { name: 'Cơm nấu nước dừa', use: { GAO: 1, DUA: 1 } },
      { name: 'Chè chuối chưng nước cốt dừa', use: { DUA: 2 } },
      { name: 'Cá nướng trui', use: { CA: 1 } },
      { name: 'Rau muống luộc chấm mắm', use: { RAU: 1 } },
      { name: 'Trứng luộc', use: { TRUNG: 1 } },
    ];
    let best: { name: string; missing: string } | null = null;
    let bestMiss = Infinity;
    for (const r of recipes) {
      let miss = 0;
      const parts: string[] = [];
      for (const [key, n] of Object.entries(r.use)) {
        const short = Math.max(0, (n ?? 0) - (have[key] ?? 0));
        miss += short;
        if (short > 0) parts.push(`${short} ${label[key]}`);
      }
      if (miss > 0 && miss < bestMiss) {
        bestMiss = miss;
        best = { name: r.name, missing: parts.join(', ') };
      }
    }
    return best;
  }

  private cook(): boolean {
    const dish = this.bestDish();
    const p = this.player;
    if (!dish) {
      const close = this.closestDish();
      this.particles.spawnFloatingText(close ? `Bếp trống trơn — thiếu ${close.missing} là nấu được ${close.name}` : 'Bếp trống trơn. Đi gặt lúa, câu cá, lượm trứng đem về', p.x, p.y - 50, '#94a3b8', 11);
      return true;
    }
    for (const [key, n] of Object.entries(dish.use)) {
      if (key === 'DUA') this.village.res.DUA -= n!;
      else if (key === 'SEN') this.lotusPods -= n!;
      else if (key === 'LEN') this.ocLen -= n!;
      else if (key === 'TOM') this.tomCang -= n!;
      else if (key === 'LA') this.bananaLeaves -= n!;
      else if (key === 'SD') this.soDua -= n!;
      else if (key === 'MIA') this.mia -= n!;
      else if (key === 'DU') this.pandanLeaves -= n!;
      else if (key === 'OT') this.chiliPods -= n!;
      else if (key === 'KHE') this.starfruitPods -= n!;
      else if (key === 'RD') this.bitterLeaves -= n!;
      else if (key === 'GAI') this.ramieLeaves -= n!;
      else if (key === 'COC') this.hogPlumPods -= n!;
      else if (key === 'ME') this.tamarindPods -= n!;
      else if (key === 'SA') this.lemongrassStalks -= n!;
      else if (key === 'CC') this.crabHerbLeaves -= n!;
      else if (key === 'GAC') this.gacPods -= n!;
      else if (key === 'BAU') this.bauPods -= n!;
      else if (key === 'NGH') this.turmericRoots -= n!;
      else this.pantry[key as 'CA' | 'GAO' | 'TRUNG' | 'RAU'] -= n!;
    }
    this.eat(dish.belly + (this.crafts.has('MAM') ? 20 : 0));
    p.health = Math.min(p.maxHealth, p.health + dish.hp);
    this.heat = Math.max(0, this.heat - dish.cool);
    this.fear = Math.max(0, this.fear - dish.calm);
    this.sound.playAchievement();
    this.particles.spawnFloatingText(`🍲 ${dish.name}: no bụng${dish.hp ? `, +${dish.hp} máu` : ''}${dish.cool ? ', mát người' : ''}${dish.calm ? ', yên dạ' : ''}`, p.x, p.y - 56, '#ffe0a0', 12);
    return true;
  }

  /** Bến đò âm phủ: grey mist, a still black river, the ferryman poling his boat, drifting lotus lights */
  private renderFerry(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const k = Math.min(1, (6.5 - this.ferryT) / 1.2);
    ctx.globalAlpha = k;
    ctx.fillStyle = '#2a2e34';
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 2) {
      const m = 0.5 + 0.5 * Math.sin(y * 0.07 + this.runClock * 0.6);
      ctx.fillStyle = `rgba(190, 196, 204, ${(0.05 + 0.08 * m).toFixed(3)})`;
      ctx.fillRect(0, y, W, 2);
    }
    const ry = Math.round(H * 0.58);
    ctx.fillStyle = '#12161c';
    ctx.fillRect(0, ry, W, H - ry);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(160, 176, 196, 0.25)';
      ctx.fillRect(((i * 53 + this.runClock * 12) % W) | 0, ry + 6 + ((i * 17) % (H - ry - 10)), 6, 1);
    }
    // the boat drifts in from the left
    const bx = Math.round(W * 0.2 + (6.5 - this.ferryT) * 14);
    const by = ry + 10 + Math.round(Math.sin(this.runClock * 1.5) * 1);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(bx - 30, by, 60, 6);
    ctx.fillRect(bx - 34, by - 2, 6, 4);
    ctx.fillRect(bx + 28, by - 2, 6, 4);
    // the ferryman: nón lá, dark robe, a long pole into the water
    ctx.fillStyle = '#1a1a20';
    ctx.fillRect(bx + 10, by - 18, 6, 18);
    ctx.fillStyle = '#c8b480';
    ctx.fillRect(bx + 6, by - 22, 14, 3);
    ctx.fillRect(bx + 9, by - 24, 8, 2);
    ctx.fillStyle = '#5a4a32';
    for (let t = 0; t < 26; t++) ctx.fillRect(bx + 22 + Math.round(t * 0.4), by - 22 + t * 2, 1, 2);
    // you, sitting in the bow
    ctx.fillStyle = '#3a5a8a';
    ctx.fillRect(bx - 16, by - 10, 6, 10);
    ctx.fillStyle = '#d8c890';
    ctx.fillRect(bx - 18, by - 13, 10, 3);
    // lotus lanterns drifting past
    for (let i = 0; i < 6; i++) {
      const lx = Math.round((W * 0.9 - i * 70 - (6.5 - this.ferryT) * 10 + W) % W);
      const ly = ry + 20 + ((i * 13) % 30);
      ctx.fillStyle = '#e8a0b0';
      ctx.fillRect(lx - 3, ly, 6, 2);
      ctx.fillStyle = '#ffd27a';
      ctx.fillRect(lx - 1, ly - 2, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Đờn ca tài tử: on a night with no drowned near the square, sit by the village fire for a few
   * seconds and the villagers bring out the đàn tranh. The music eases fear and Bà Ngoại tells a story.
   */
  private updateSong(dt: number) {
    const c = this.parallax.campfires[0];
    const p = this.player;
    let quiet = !!c && !!this.terrain.delta && this.dayCycle.isNight && Math.hypot(c.x - p.x, c.y - p.y) < 130;
    if (quiet && c) for (const z of this.zombies) if (!z.isDead && Math.hypot(z.x - c.x, z.y - c.y) < 400) quiet = false;
    this.songT = quiet ? this.songT + dt : 0;
    if (this.songT < 3) return;
    if (this.songT - dt < 3) {
      this.particles.spawnFloatingText('Có người ôm đàn tranh ra ngồi bên đống lửa...', c!.x, c!.y - 60, '#ffe0a0', 11);
      this.narrator.say('SONG', true);
    }
    this.fear = Math.max(0, this.fear - dt * 8);
    this.songNote -= dt;
    if (this.songNote <= 0) {
      // a wandering phrase: mostly steps, now and then a leap, a held note at each phrase end
      this.songStep = Math.max(0, Math.min(9, this.songStep + [-1, 1, 1, -1, 2, -2, 0][Math.floor(Math.random() * 7)]));
      this.sound.playZither(this.songStep);
      this.songNote = Math.random() < 0.18 ? 1.1 : 0.38;
    }
  }

  /** At night the banyan roots grab anyone near: you are held and hurt, the drowned are held fast */
  private updateBanyans(dt: number) {
    if (!this.banyans.length || !this.dayCycle.isNight) return;
    const p = this.player;
    this.banyanGrabT = Math.max(0, this.banyanGrabT - dt);
    for (const b of this.banyans) {
      if (!p.isDead && Math.hypot(p.x - b.x, (p.y - b.y) * 1.3) < BANYAN_REACH) {
        if (this.banyanGrabT <= 0) {
          this.banyanGrabT = 2.2;
          this.dazeT = Math.max(this.dazeT, 1.4);
          if (p.takeDamage(6)) this.lastHitBy = 'rễ cây đa';
          this.fear = Math.min(100, this.fear + 10);
          this.particles.spawnFloatingText('Rễ cây đa quấn lấy chân!', p.x, p.y - 50, '#c8a878', 12);
        }
      }
      for (const z of this.zombieGrid.queryInto(b.x, b.y, BANYAN_REACH + 20, this.scratchTrap)) {
        if (z.isDead || z.type === ZombieType.BOSS) continue;
        if (Math.hypot(z.x - b.x, (z.y - b.y) * 1.3) < BANYAN_REACH) z.stunTimer = Math.max(z.stunTimer, 0.5);
      }
    }
  }

  /**
   * Bắt cua bắt lươn: at night the mud flats come alive with ba khía crabs and eels. Walk over one
   * to catch it for the pantry (and a little cash). The best hunting is out in the dark, by the water.
   */
  private updateCritters(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    const p = this.player;
    // by day the mud belongs to cá kèo (mudskippers) hopping about; by night to crabs and eels
    const day = !this.dayCycle.isNight;
    for (let i = this.critters.length - 1; i >= 0; i--) if (!!this.critters[i].keo !== day) this.critters.splice(i, 1);
    const mud = (x: number, y: number) => d.depthAt(x, y) === 0 && d.elevationAt(x, y) < 0.5;
    this.critterT -= dt;
    if (this.critterT <= 0 && this.critters.length < 7 && mud(p.x, p.y)) {
      this.critterT = 2.5;
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 80 + Math.random() * 140;
        const x = p.x + Math.cos(a) * rr;
        const y = p.y + Math.sin(a) * rr * 0.7;
        if (!mud(x, y)) continue;
        this.critters.push({ x, y, vx: 0, vy: 0, eel: !day && Math.random() < 0.3, t: 0, keo: day });
        break;
      }
    }
    for (const c of this.critters) {
      c.t += dt;
      // crabs scuttle sideways in bursts, eels wriggle; both flee when you come close
      const dx = c.x - p.x;
      const dy = c.y - p.y;
      const dd = Math.hypot(dx, dy) || 1;
      if (c.keo) {
        // a hop every so often, a long skip away when you come near
        if (dd < 90 && Math.random() < dt * 3) {
          c.vx = (dx / dd) * 160;
          c.vy = (dy / dd) * 110;
        } else if (Math.random() < dt * 0.6) {
          c.vx = (Math.random() - 0.5) * 120;
          c.vy = (Math.random() - 0.5) * 60;
        }
      } else if (dd < 70) {
        c.vx = (dx / dd) * (c.eel ? 60 : 80);
        c.vy = (dy / dd) * (c.eel ? 60 : 40);
      } else if (Math.random() < dt * 0.8) {
        c.vx = (Math.random() - 0.5) * (c.eel ? 50 : 90);
        c.vy = (Math.random() - 0.5) * 20;
      }
      const nx = c.x + c.vx * dt;
      const ny = c.y + c.vy * dt;
      if (mud(nx, ny) || d.depthAt(nx, ny) > 0) {
        c.x = nx;
        c.y = ny;
      }
      c.vx *= c.keo ? 0.9 : 0.96;
      c.vy *= c.keo ? 0.9 : 0.96;
    }
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i];
      if (d.depthAt(c.x, c.y) > 0.04 || c.t > 30) {
        this.critters.splice(i, 1);
        continue;
      }
      if (!p.isDead && Math.hypot(c.x - p.x, c.y - p.y) < 20) {
        this.critters.splice(i, 1);
        this.pantry.CA += 1;
        p.cash += c.keo ? 3 : c.eel ? 6 : 4;
        this.sound.playPickup();
        this.particles.spawnFloatingText(c.keo ? 'Chụp được con cá kèo nhảy lóc chóc +$3' : c.eel ? 'Chụp được con lươn! +$6' : 'Bắt được con ba khía +$4', c.x, c.y - 24, '#e8d07a', 11);
      }
    }
  }

  private renderCritters(ctx: CanvasRenderingContext2D) {
    for (const c of this.critters) {
      if (!this.camera.isVisible(c.x, c.y, 20)) continue;
      if (c.keo) CS.drawMudskipper(ctx, c.x, c.y, c.vx >= 0 ? 1 : -1, Math.hypot(c.vx, c.vy) > 20);
      else if (c.eel) CS.drawEel(ctx, c.x, c.y, c.t);
      else CS.drawCrab(ctx, c.x, c.y, c.t);
    }
  }

  /** A wreck you can reach: bared by the ebb and close by */
  private nearWreck() {
    const d = this.terrain.delta;
    if (!d) return null;
    const p = this.player;
    return this.wrecks.find((w) => !w.looted && w.e > d.waterLine + 0.002 && Math.hypot(w.x - p.x, w.y - p.y) < 50) ?? null;
  }

  private lootWreck(w: { x: number; y: number; looted: boolean; seed: number }) {
    w.looted = true;
    const p = this.player;
    const cash = 30 + Math.floor(Math.random() * 50);
    p.cash += cash;
    const roll = Math.random();
    if (roll < 0.35) this.giveCharm('Trong khoang ghe đắm');
    else if (roll < 0.6) this.giveAttachment('Trong khoang ghe đắm');
    const tales = [
      'Một tấm ván có khắc tên ghe: "Phước Lộc". Chắc là ghe buôn lúa đi Sài Gòn bị lật hồi lũ năm nào.',
      'Hũ sành còn nút sáp. Bên trong mấy đồng bạc cắc đời Pháp, ai đó giấu tiền về quê cưới vợ.',
      'Cái mõ nhỏ buộc dây. Ghe hàng rong hồi đó gõ mõ cho người ta biết mà ra mua.',
    ];
    this.sound.playAchievement();
    this.ui.showEventBanner(`⚓ Lục xác ghe đắm: +$${cash}. ${tales[w.seed % tales.length]}`, 6000);
  }

  private updateHoMay(dt: number) {
    const h = this.hoMay;
    const d = this.terrain.delta;
    if (!h || !d) return;
    if (h.dead) {
      if (h.hp > -9999) {
        h.hp = -99999;
        this.player.cash += 120;
        this.player.armor = Math.min(this.player.maxArmor + 40, this.player.armor + 40);
        this.player.maxArmor += 40;
        this.sound.playAchievement();
        this.ui.showEventBanner('🐍 Hạ được rắn hổ mây! Lột vảy làm áo giáp (+40 giáp) và bán da được $120.', 5500);
        this.hoMay = null;
      }
      return;
    }
    const p = this.player;
    if (h.update(dt, p.x, p.y, (x, y) => d.depthAt(x, y) < 0.06) && !p.isDead && !p.isDashing) {
      if (p.takeDamage(22)) this.lastHitBy = 'rắn hổ mây';
      this.fear = Math.min(100, this.fear + 12);
      this.addShake(6, 0.25);
      this.particles.spawnFloatingText('-22 RẮN HỔ MÂY ĐỚP', p.x, p.y - 40, '#ff6a5a', 13);
    }
  }

  private updateWanderer(dt: number) {
    const w = this.wanderer;
    if (!w) return;
    const d = this.terrain.delta;
    if (!d) return;
    const v = d.village;
    const p = this.player;
    const noon = this.dayCycle.time01 >= 0.27;
    if (w.state === 'LOST') {
      if (Math.hypot(w.x - p.x, w.y - p.y) < 40) {
        w.state = 'FOLLOW';
        this.particles.spawnFloatingText(`${w.name} mừng quá: "Sương dày quá tui lạc đường! Dắt tui về làng giùm!"`, w.x, w.y - 50, '#9fe8a8', 12);
      }
    } else {
      const tx = p.x - 24;
      const ty = p.y - 24;
      const dd = Math.hypot(tx - w.x, ty - w.y);
      if (dd > 30) {
        const step = this.stepDry(w.x, w.y, tx, ty, 230 * dt);
        if (step) {
          w.x = step.x;
          w.y = step.y;
        } else if (dd > 700) {
          // cut off by the river: catch up off-screen, the way the militia does
          w.x = p.x - 24;
          w.y = p.y - 24;
        }
      }
      if (Math.hypot(w.x - v.x, w.y - v.y) < v.r * 0.35) {
        this.wanderer = null;
        p.cash += 40;
        this.deeds += 2;
        this.particles.spawnFloatingText(`${w.name} về tới làng rồi, cảm ơn rối rít: +$40, +2 công đức`, w.x, w.y - 50, '#f0d8a0', 12);
        return;
      }
    }
    if (noon) {
      this.wanderer = null;
      this.particles.spawnFloatingText('Trưa rồi, người đi lạc tự mò đường về, không kịp thưởng', p.x, p.y - 70, '#c8b890', 11);
    }
  }

  /** Nearest dry point to (x, y) on the same piece of land as (fx, fy): a rescued
   *  family's work spot must never land them in the river (a random offset can) */
  private drySpotNear(x: number, y: number, fx: number, fy: number): { x: number; y: number } {
    const d = this.terrain.delta;
    if (!d) return { x, y };
    if (d.depthAt(x, y) === 0 && d.sameLand(fx, fy, x, y)) return { x, y };
    for (let r = 40; r <= 280; r += 40) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (d.depthAt(px, py) === 0 && d.sameLand(fx, fy, px, py)) return { x: px, y: py };
      }
    }
    return { x: fx, y: fy + 40 };
  }

  /** One step toward (tx, ty) that never wades into deep water: try straight, then slide
   *  along the bank at wider angles; null when no step along the bank works */
  private stepDry(x: number, y: number, tx: number, ty: number, sp: number): { x: number; y: number } | null {
    const d = this.terrain.delta;
    const dx = tx - x;
    const dy = ty - y;
    const dd = Math.hypot(dx, dy);
    if (dd < 1) return null;
    const ux = dx / dd;
    const uy = dy / dd;
    const ok = (nx: number, ny: number) => !d || d.depthAt(nx, ny) <= 0.12 || d.elevationAt(nx, ny) > d.elevationAt(x, y);
    const tryStep = (ang: number) => {
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      const nx = x + (ux * c - uy * sn) * sp;
      const ny = y + (ux * sn + uy * c) * sp;
      if (!ok(nx, ny)) return null;
      if (Math.hypot(tx - nx, ty - ny) > dd + 6) return null;
      return { x: nx, y: ny };
    };
    return tryStep(0) ?? tryStep(0.6) ?? tryStep(-0.6) ?? tryStep(1.2) ?? tryStep(-1.2) ?? tryStep(1.9) ?? tryStep(-1.9);
  }

  private updateKids(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    this.updateWanderer(dt);
    const v = d.village;
    // tag in the square by day: chase the one ahead, scatter, giggle
    if (!this.dayCycle.isNight) {
      this.kids.forEach((k, i) => {
        const tgt = this.kids[(i + 1) % this.kids.length];
        const tx = i === 0 ? v.x + Math.cos(this.runClock * 0.6 + k.seed) * v.r * 0.18 : tgt.x;
        const ty = i === 0 ? v.y + Math.sin(this.runClock * 0.8 + k.seed) * v.r * 0.12 : tgt.y;
        const dx = tx - k.x;
        const dy = ty - k.y;
        const dd = Math.hypot(dx, dy) || 1;
        if (dd > 24) {
          k.x += (dx / dd) * 70 * dt;
          k.y += (dy / dd) * 70 * dt;
        }
      });
    }
    const lk = this.lostKid;
    if (!lk) return;
    const p = this.player;
    if (lk.state === 'LOST' && Math.hypot(lk.x - p.x, lk.y - p.y) < 40) {
      lk.state = 'FOLLOW';
      this.particles.spawnFloatingText(`Kiếm được ${lk.name} rồi! Theo chú về nè`, lk.x, lk.y - 40, '#9fe8a8', 12);
    }
    if (lk.state === 'FOLLOW') {
      const tx = p.x - 24;
      const ty = p.y + 10;
      const dd = Math.hypot(tx - lk.x, ty - lk.y);
      if (dd > 20) {
        const step = this.stepDry(lk.x, lk.y, tx, ty, Math.min(dd * 3, 230) * dt);
        if (step) {
          lk.x = step.x;
          lk.y = step.y;
        } else if (dd > 700) {
          lk.x = tx;
          lk.y = ty;
        }
      }
      if (Math.hypot(lk.x - v.x, lk.y - v.y) < v.r * 0.35) {
        this.deeds += 2;
        p.cash += 30;
        this.sound.playAchievement();
        this.diary.noteKidSaved();
        this.ui.showEventBanner(`🤗 Đem ${lk.name} về tới nhà. Má nó mừng quýnh, dúi cho $30.`, 4500);
        this.lostKid = null;
        return;
      }
    }
    for (const z of this.zombieGrid.queryInto(lk.x, lk.y, 30, this.scratchTrap)) {
      if (z.isDead || z.emergeTimer > 0) continue;
      this.fear = Math.min(100, this.fear + 30);
      this.sound.playBossRoar();
      this.diary.noteKidLost();
      this.ui.showEventBanner(`💔 Người Chìm tới trước... ${lk.name} không bao giờ về nữa.`, 5000);
      this.lostKid = null;
      return;
    }
  }

  private drawKid(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, lost: boolean) {
    const step = Math.floor(t * 8) % 2;
    drawKidSprite(ctx, Math.round(x / 2) * 2, Math.round(y / 2) * 2, step, lost);
  }

  private startTalisman() {
    const p = this.player;
    if (this.talismanDay === this.nightNumber) {
      this.particles.spawnFloatingText('Hôm nay vẽ rồi. Mai quay lại', p.x, p.y - 40, '#94a3b8', 11);
      return;
    }
    if (p.cash < 15) {
      this.particles.spawnFloatingText('Mua giấy vàng mực đỏ cần $15', p.x, p.y - 40, '#f87171', 12);
      return;
    }
    p.cash -= 15;
    this.talismanDay = this.nightNumber;
    const dirs = ['U', 'D', 'L', 'R'];
    const n = 4 + Math.floor(Math.random() * 2);
    this.talisman = { seq: Array.from({ length: n }, () => dirs[Math.floor(Math.random() * 4)]), done: 0, t: 7, failed: false, end: 0 };
    this.keysPrev = new Set(this.input.codes);
  }

  /** Read fresh direction presses (WASD or arrows) and check them against the strokes */
  private updateTalisman(dt: number) {
    const tl = this.talisman!;
    const now = this.input.codes;
    const fresh = (codes: string[]) => codes.some((c) => now.has(c) && !this.keysPrev.has(c));
    if (tl.end > 0) {
      tl.end -= dt;
      if (tl.end <= 0) this.talisman = null;
    } else {
      tl.t -= dt;
      const pressed = fresh(['KeyW', 'ArrowUp']) ? 'U' : fresh(['KeyS', 'ArrowDown']) ? 'D' : fresh(['KeyA', 'ArrowLeft']) ? 'L' : fresh(['KeyD', 'ArrowRight']) ? 'R' : null;
      if (pressed) {
        if (pressed === tl.seq[tl.done]) {
          tl.done++;
          this.sound.playZither(tl.done + 3);
        } else tl.failed = true;
      }
      if (tl.t <= 0) tl.failed = true;
      if (tl.failed) {
        tl.end = 1.6;
        this.sound.playWhisper();
        this.particles.spawnFloatingText('Lỡ tay một nét... tờ bùa cháy thành tro', this.player.x, this.player.y - 50, '#ff9a7a', 12);
      } else if (tl.done >= tl.seq.length) {
        tl.end = 1.6;
        this.sound.playAchievement();
        this.giveCharm('Lá bùa tự tay vẽ');
      }
    }
    this.keysPrev = new Set(now);
  }

  /** The yellow paper with its red strokes drawn so far, and the pattern to copy */
  private renderTalisman(ctx: CanvasRenderingContext2D, W: number, H: number) {
    const tl = this.talisman!;
    ctx.fillStyle = 'rgba(10, 8, 6, 0.6)';
    ctx.fillRect(0, 0, W, H);
    const pw = 70;
    const ph = 110;
    const x0 = Math.round(W / 2 - pw / 2);
    const y0 = Math.round(H / 2 - ph / 2);
    ctx.fillStyle = tl.failed && tl.end > 0 ? '#5a4030' : '#e8c860';
    ctx.fillRect(x0, y0, pw, ph);
    ctx.fillStyle = '#c8a040';
    ctx.fillRect(x0, y0, pw, 3);
    ctx.fillRect(x0, y0 + ph - 3, pw, 3);
    // the strokes: a brush path that moves by each direction drawn so far
    let cx = x0 + pw / 2;
    let cy = y0 + ph / 2;
    ctx.fillStyle = '#c8281e';
    for (let i = 0; i < tl.done; i++) {
      const d = tl.seq[i];
      const dx = d === 'L' ? -1 : d === 'R' ? 1 : 0;
      const dy = d === 'U' ? -1 : d === 'D' ? 1 : 0;
      for (let k = 0; k < 14; k++) {
        cx = Math.max(x0 + 6, Math.min(x0 + pw - 8, cx + dx));
        cy = Math.max(y0 + 6, Math.min(y0 + ph - 8, cy + dy * 1.4 + (dx ? 0.5 : 0)));
        ctx.fillRect(Math.round(cx), Math.round(cy), 2, 2);
      }
    }
  }

  /** About one drowned in fifteen carries a purse of coins it took from the river: kill it for more */
  private hasPurse(z: Zombie): boolean {
    return !!this.terrain.delta && z.type !== ZombieType.BOSS && !z.decoy && z.id % 15 === 7;
  }

  /** Index of a mangrove (cây bần) within reach by day, or -1 */
  private nearBan(): number {
    const d = this.terrain.delta;
    if (!d || this.dayCycle.isNight) return -1;
    const p = this.player;
    return d.palms.findIndex((t) => t.kind === 'MANGROVE' && Math.abs(t.x - p.x) < 40 && Math.abs(t.y - p.y) < 30);
  }

  /** From a bank point, the shortest straight run over deep water to dry land in one of four directions */
  private findBridgeSpan(x: number, y: number) {
    const d = this.terrain.delta;
    if (!d || d.depthAt(x, y) > 0.12) return null;
    let best: { x0: number; y0: number; x1: number; y1: number } | null = null;
    let bestLen = Infinity;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let sawWater = false;
      for (let k = 8; k <= 420; k += 8) {
        const px = x + dx * k;
        const py = y + dy * k;
        const dep = d.depthAt(px, py);
        if (dep > 0.1) sawWater = true;
        else if (sawWater && dep <= 0.02) {
          if (k < bestLen) {
            bestLen = k;
            best = { x0: x, y0: y, x1: px, y1: py };
          }
          break;
        }
      }
    }
    return best;
  }

  /** Standing on one of your bamboo bridges */
  private onMonkeyBridge(x: number, y: number): boolean {
    return this.monkeyBridges.some((b) => x > Math.min(b.x0, b.x1) - 14 && x < Math.max(b.x0, b.x1) + 14 && y > Math.min(b.y0, b.y1) - 14 && y < Math.max(b.y0, b.y1) + 14);
  }

  private renderMonkeyBridges(ctx: CanvasRenderingContext2D) {
    const snap = (q: number) => Math.round(q / 2) * 2;
    for (const b of this.monkeyBridges) {
      const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      const horiz = Math.abs(b.x1 - b.x0) > Math.abs(b.y1 - b.y0);
      for (let t = 0; t <= len; t += 4) {
        const k = t / len;
        const x = b.x0 + (b.x1 - b.x0) * k;
        const y = b.y0 + (b.y1 - b.y0) * k;
        const sag = Math.sin(k * Math.PI) * 6;
        // the single walking pole and a second lashed beside it
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(snap(x - (horiz ? 0 : 4)), snap(y + (horiz ? sag : 0) - (horiz ? 2 : 0)), horiz ? 4 : 4, horiz ? 4 : 4);
        ctx.fillStyle = '#c8a050';
        ctx.fillRect(snap(x - (horiz ? 0 : 4)), snap(y + (horiz ? sag : 0) - (horiz ? 2 : 0)), 2, 2);
        // the hand rail above
        ctx.fillStyle = '#6a5028';
        ctx.fillRect(snap(x + (horiz ? 0 : 10)), snap(y + (horiz ? sag * 0.6 - 18 : 0) - (horiz ? 0 : 18)), 2, 2);
      }
      // X-legs every so often, standing in the water
      for (let t = 0; t <= len; t += 48) {
        const k = t / len;
        const x = snap(b.x0 + (b.x1 - b.x0) * k);
        const y = snap(b.y0 + (b.y1 - b.y0) * k);
        ctx.fillStyle = '#5a4424';
        for (let j = 0; j < 18; j += 2) {
          ctx.fillRect(x - 8 + j, y - 18 + j * 1.6, 2, 2);
          ctx.fillRect(x + 8 - j, y - 18 + j * 1.6, 2, 2);
        }
      }
    }
  }

  /** A big storm may throw down a waterspout that crosses the view, flinging whatever it meets */
  /** Bong trang dem trang mau: khong giet duoc; go mo dinh thi no quay lung troi ra khoi lang */
  private updateMoonShadow(dt: number) {
    const z = this.moonShadow;
    if (!z) return;
    if (z.isDead) {
      this.moonShadow = null;
      return;
    }
    if (!this.moonShadowLured) return;
    const d = this.terrain.delta;
    if (!d) return;
    const vg = d.village;
    const dx = z.x - vg.x;
    const dy = z.y - vg.y;
    const dist = Math.hypot(dx, dy) || 1;
    z.x += (dx / dist) * 95 * dt;
    z.y += (dy / dist) * 95 * dt;
    if (dist > 1100) {
      this.zombies = this.zombies.filter((q) => q !== z);
      this.moonShadow = null;
      this.ui.showEventBanner('🌕 Bóng trăng khổng lồ trôi ra khỏi làng, chìm dần vào sương sông...', 5000);
    }
  }

  /** Turn the night boss into a monster from a folk tale, and run its trick */
  private updateFolk(dt: number) {
    const delta = this.terrain.delta;
    if (!delta) return;
    const p = this.player;
    this.folkRootT = Math.max(0, this.folkRootT - dt);
    const z = this.getActiveBoss();
    if (z && this.ghostKingNight === this.nightNumber && this.ghostKingId === -1) {
      this.ghostKingId = z.id;
      this.ui.showEventBanner('👑 Vua hội ma đã trồi lên giữa đêm hội! Nó đội vương miện san hô — hạ nó được gấp 5 tiền + 1 bùa hiếm.', 5000);
    }
    if (z && !z.folk && z.bossVariant === 'TYRANT') {
      const left = FOLK_ORDER.filter((f) => !this.folkSeen.includes(f));
      const id = this.foreFolk ?? (left.length ? left : FOLK_ORDER)[Math.floor(Math.random() * (left.length || FOLK_ORDER.length))];
      this.foreFolk = null;
      this.folkSeen.push(id);
      const def = FOLK[id];
      z.folk = { id, t: 0, cd: 3, phase: id === 'NGU_TINH' ? 'UNDER' : 'GROUND', tx: z.x, ty: z.y, alt: 0 };
      z.maxHealth = Math.round(z.maxHealth * def.hp);
      z.health = z.maxHealth;
      z.baseSpeed *= def.speed;
      if (id === 'THUY_TINH') {
        this.folkFlood = 0.1;
        delta.floodBoost += 0.1;
      }
      this.sound.playBossRoar();
      this.addShake(8, 0.8);
      this.ui.showNoteCard(`${def.name} · truyện ${def.tale}`, `${def.story}\n\n${def.hint}`, true, this.folkSeen.length, FOLK_ORDER.length, 'Quái vật cổ tích');
      this.ui.showEventBanner(`📜 ${def.name} trồi lên từ truyện ${def.tale}!`, 4500);
    }
    // the fox's false copies fade after a while
    for (const d of this.zombies) if (d.decoy && !d.isDead && (d.decoyT -= dt) <= 0) d.isDead = true;
    this.updateFolkShots(dt);
    if (!z || !z.folk || z.decoy) return;
    const s = z.folk;
    s.t += dt;
    s.cd -= dt;
    const d = Math.hypot(p.x - z.x, p.y - z.y);
    const hold = () => {
      z.stunTimer = Math.max(z.stunTimer, 0.05);
      z.bossState = 'CHASE';
    };
    z.untargetable = false;
    z.dmgTakenMult = 1;
    switch (s.id) {
      case 'CHAN_TINH':
        if (s.cd <= 0 && d < 620 && d > 90) {
          s.cd = 4.2;
          this.folkShots.push({ kind: 'ROCK', sx: z.x, sy: z.y - 100, x: p.x, y: p.y, t: 0, T: 1.1 });
          this.particles.spawnFloatingText('Bẻ đá ném!', z.x, z.y - 130, '#e8c080', 12);
        }
        break;
      case 'DAI_BANG':
        if (s.phase === 'GROUND') {
          s.alt = Math.max(0, s.alt - dt * 300);
          if (s.cd <= 0) {
            s.phase = 'AIR';
            s.cd = 3;
          }
        } else if (s.phase === 'AIR') {
          hold();
          z.untargetable = true;
          s.alt = Math.min(170, s.alt + dt * 220);
          // circle above you
          const a = s.t * 1.4;
          z.x += (p.x + Math.cos(a) * 160 - z.x) * Math.min(1, dt * 1.5);
          z.y += (p.y + Math.sin(a) * 90 - z.y) * Math.min(1, dt * 1.5);
          if (s.cd <= 0) {
            s.phase = 'DIVE';
            s.tx = p.x;
            s.ty = p.y;
            s.cd = 0.8;
            this.particles.spawnFloatingText('Nó lao xuống!', p.x, p.y - 60, '#ff8a6a', 12);
          }
        } else if (s.phase === 'DIVE') {
          hold();
          z.untargetable = s.alt > 40;
          s.alt = Math.max(0, s.alt - dt * 260);
          z.x += (s.tx - z.x) * Math.min(1, dt * 5);
          z.y += (s.ty - z.y) * Math.min(1, dt * 5);
          if (s.cd <= 0) {
            s.phase = 'GROUND';
            s.alt = 0;
            s.cd = 3.5;
            this.addShake(6, 0.4);
            this.wildlife.splash(z.x, z.y, false);
            if (Math.hypot(p.x - z.x, p.y - z.y) < 80 && !p.isDead && p.takeDamage(30)) this.lastHitBy = 'Đại Bàng Tinh';
          }
        }
        break;
      case 'THUY_TINH':
        z.dmgTakenMult = delta.elevationAt(p.x, p.y) > 0.6 ? 1.5 : 1;
        if (s.cd <= 0 && this.zombies.length < 160) {
          s.cd = 7;
          for (let m = 0; m < 3; m++) this.zombies.push(this.spawner.spawnMinionNear(z.x, z.y));
          this.particles.spawnFloatingText('Gọi lính thủy!', z.x, z.y - 130, '#8ac8e0', 12);
        }
        break;
      case 'HO_TINH':
        if (s.cd <= 0 && d < 700) {
          s.cd = 5.5;
          // vanish and reappear beside you, leaving false copies around
          for (let k = 0; k < 8; k++) {
            const a = Math.random() * Math.PI * 2;
            const nx = p.x + Math.cos(a) * 200;
            const ny = p.y + Math.sin(a) * 140;
            if (delta.depthAt(nx, ny) > 0.02) continue;
            this.particles.spawnFloatingText('✦', z.x, z.y - 30, '#f0e0f0', 14);
            z.x = nx;
            z.y = ny;
            break;
          }
          const copies = this.zombies.filter((q) => q.decoy && !q.isDead).length;
          for (let k = 0; k < Math.min(2, 4 - copies); k++) {
            const a = Math.random() * Math.PI * 2;
            const c = new Zombie(this.spawner.nextZombieId++, p.x + Math.cos(a) * 220, p.y + Math.sin(a) * 160, ZombieType.RUNNER, 0.05);
            c.folk = { ...s };
            c.decoy = true;
            c.decoyT = 10;
            this.zombies.push(c);
          }
        }
        if (Math.floor(s.t * 1.2) !== Math.floor((s.t - dt) * 1.2) && Math.hypot(this.dog.x - z.x, this.dog.y - z.y) < 600) {
          this.particles.spawnFloatingText('Gâu! (con này thiệt nè)', z.x, z.y - 70, '#f0d8a0', 10);
        }
        break;
      case 'NGU_TINH': {
        // find the water nearest you
        let wx = 0;
        let wy = 0;
        let best = Infinity;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          for (let r = 30; r <= 240; r += 30) {
            const x = p.x + Math.cos(a) * r;
            const y = p.y + Math.sin(a) * r;
            if (delta.depthAt(x, y) > 0.08) {
              if (r < best) {
                best = r;
                wx = x;
                wy = y;
              }
              break;
            }
          }
        }
        if (s.phase === 'UNDER') {
          hold();
          z.untargetable = true;
          if (best < Infinity) {
            const dx = wx - z.x;
            const dy = wy - z.y;
            const dd = Math.hypot(dx, dy);
            if (dd > 6) {
              z.x += (dx / dd) * Math.min(dd, 240 * dt);
              z.y += (dy / dd) * Math.min(dd, 240 * dt);
              z.angle = Math.atan2(dy, dx);
            }
            if (dd < 30 && best < 160 && s.cd <= 0) {
              s.phase = 'UP';
              s.cd = 4;
              this.wildlife.splash(z.x, z.y, true);
              this.addShake(5, 0.4);
            }
          } else if (s.cd <= -6) {
            // you went far from any water: it drags itself onto the land
            s.phase = 'UP';
            s.cd = 999;
          }
        } else {
          z.speedMultiplier = delta.depthAt(z.x, z.y) > 0.02 ? 1.2 : 0.55;
          if (s.cd <= 0 && delta.depthAt(z.x, z.y) > 0.05) {
            s.phase = 'UNDER';
            s.cd = 2.5;
          } else if (s.cd > 100 && best < 160) s.cd = 3;
        }
        break;
      }
      case 'MOC_TINH':
        z.dmgTakenMult = z.isBurning ? 2 : 1;
        if (s.cd <= 0 && d < 600) {
          s.cd = 3.8;
          this.folkShots.push({ kind: 'ROOT', sx: p.x, sy: p.y, x: p.x, y: p.y, t: 0, T: 1.0 });
        }
        break;
      case 'BA_HOA': {
        const wet = this.weather.intensity > 0.45 || p.wadeDepth > 2;
        z.dmgTakenMult = wet ? 2 : 1;
        z.isBurning = false;
        // she sets the ground alight wherever she walks, and flings embers at you
        if (s.cd <= 0) {
          s.cd = 0.6;
          if (delta.depthAt(z.x, z.y) < 0.02) this.chemistry.igniteAt(z.x, z.y + 10, 30, 3);
          if (Math.random() < 0.25 && d < 500) this.folkShots.push({ kind: 'ROCK', sx: z.x, sy: z.y - 60, x: p.x, y: p.y, t: 0, T: 0.9 });
        }
        break;
      }
      case 'ONG_BA_MUOI': {
        const lit = this.lightPoints.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < 220) || this.torches.near(p.x, p.y, 220) || this.jarT > 0 || this.fireflyJars > 0;
        z.dmgTakenMult = lit ? 1.4 : 1;
        if (z.bossState === 'TELEGRAPH') {
          if (lit) {
            z.bossState = 'CHASE';
            z.bossStateTimer = 2;
            this.particles.spawnFloatingText('Cọp chùn bước trước ánh lửa', z.x, z.y - 80, '#f0c080', 11);
          } else if (z.bossStateTimer > 0.5) z.bossStateTimer = 0.5;
        }
        if (s.cd <= 0 && d < 500) {
          s.cd = 9;
          this.fear = Math.min(100, this.fear + 15);
          this.addShake(6, 0.6);
          this.sound.playBossRoar();
          this.particles.spawnFloatingText('GẦMMMM!', z.x, z.y - 80, '#ff9a5a', 14);
        }
        break;
      }
    }
  }

  private updateFolkShots(dt: number) {
    const p = this.player;
    for (const s of this.folkShots) {
      s.t += dt;
      if (s.t < s.T) continue;
      const R = s.kind === 'ROCK' ? 64 : 52;
      if (s.kind === 'ROCK') {
        this.addShake(5, 0.35);
        this.particles.spawnFloatingText('RẦM', s.x, s.y - 20, '#c8b090', 11);
      }
      if (Math.hypot(p.x - s.x, p.y - s.y) < R && !p.isDead) {
        if (p.takeDamage(s.kind === 'ROCK' ? 26 : 12)) this.lastHitBy = s.kind === 'ROCK' ? 'Chằn Tinh' : 'Mộc Tinh';
        if (s.kind === 'ROOT') this.folkRootT = 1.3;
      }
      for (const z of this.zombieGrid.queryInto(s.x, s.y, R, this.scratchTrap)) {
        if (z.isDead || z.type === ZombieType.BOSS) continue;
        if (s.kind === 'ROCK') {
          z.takeDamage(60, Math.atan2(z.y - s.y, z.x - s.x), 200);
          if (z.isDead) this.onZombieKilled(z);
        } else z.applyStun(2);
      }
    }
    this.folkShots = this.folkShots.filter((s) => s.t < s.T + (s.kind === 'ROOT' ? 0.8 : 0));
  }

  private renderFolkShots(ctx: CanvasRenderingContext2D) {
    const snap = (q: number) => Math.round(q / 2) * 2;
    for (const s of this.folkShots) {
      const k = Math.min(1, s.t / s.T);
      // where it will land: a ring that closes in
      if (k < 1) {
        const rr = (s.kind === 'ROCK' ? 64 : 52) * (1.3 - k * 0.3);
        ctx.fillStyle = s.kind === 'ROCK' ? 'rgba(200, 80, 50, 0.22)' : 'rgba(120, 200, 80, 0.22)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rr, rr * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (s.kind === 'ROCK' && k < 1) {
        const x = s.sx + (s.x - s.sx) * k;
        const y = s.sy + (s.y - s.sy) * k - Math.sin(k * Math.PI) * 160;
        ctx.fillStyle = '#3a3028';
        ctx.fillRect(snap(x - 14), snap(y - 14), 28, 28);
        ctx.fillStyle = '#7a6a58';
        ctx.fillRect(snap(x - 12), snap(y - 12), 22, 22);
        ctx.fillStyle = '#9a8a72';
        ctx.fillRect(snap(x - 12), snap(y - 12), 8, 8);
      } else if (s.kind === 'ROOT' && k >= 1) {
        // roots burst out of the ground
        const up = Math.min(1, (s.t - s.T) * 6);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const x = snap(s.x + Math.cos(a) * 30);
          const y = snap(s.y + Math.sin(a) * 15);
          ctx.fillStyle = '#3a2818';
          ctx.fillRect(x - 3, y - Math.round(40 * up), 6, Math.round(40 * up));
          ctx.fillStyle = '#5a4028';
          ctx.fillRect(x - 3, y - Math.round(40 * up), 2, Math.round(40 * up));
        }
      }
    }
  }

  private giveAttachment(where: string): boolean {
    const all: { id: 'SILENCER' | 'BAYONET' | 'LAMP'; name: string }[] = [
      { id: 'SILENCER', name: 'ống tre giảm thanh (bắn không đánh động)' },
      { id: 'BAYONET', name: 'lưỡi lê (lướt qua là đâm)' },
      { id: 'LAMP', name: 'đèn pin buộc nòng (đỡ sợ ban đêm)' },
    ];
    const left = all.filter((a) => !this.player.attachments.has(a.id));
    if (!left.length) return false;
    const a = left[Math.floor(Math.random() * left.length)];
    this.player.attachments.add(a.id);
    this.sound.playAchievement();
    this.ui.showEventBanner(`🔧 ${where} một món đồ chế cho súng: ${a.name}. Đã buộc lên nòng.`, 4200);
    return true;
  }

  /**
   * The river runs east (the way the lục bình drift). In deep water it carries whoever is wading:
   * stronger at high tide, stronger still in a storm. 0 on land and in the shallows.
   */
  private riverCurrent(x: number, y: number): number {
    const d = this.terrain.delta;
    if (!d) return 0;
    const depth = d.depthAt(x, y);
    if (depth < 0.07) return 0;
    return Math.min(1, (depth - 0.07) / 0.08) * 26 * (0.5 + d.tide) * (1 + this.weather.intensity);
  }

  private updateFlood(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    const p = this.player;
    if (!this.flood && !this.floodDone && this.nightNumber === 1 && !this.dayCycle.isNight && this.dayCycle.time01 > this.floodAt) {
      this.flood = { phase: 'DRAIN', t: 0, front: -200 };
      this.floodDone = true;
      // Bãi bồi sau lũ: ngày hôm sau (nightNumber + 1) bùn mới lộ ra nhiều đồ chìm hơn
      this.mudflatDay = this.nightNumber + 1;
      this.sound.playThunder();
      this.ui.showEventBanner('🌊 Nước sông rút cạn bất thường, lộ cả đáy... Ông bà nói: nước rút kiểu này là lũ sắp về. Vơ lẹ rồi lên chỗ cao!', 6000);
      // Things the river had swallowed lie on the bared bed
      for (let i = 0, n = 0; i < 1500 && n < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 140 + Math.random() * 900;
        const x = p.x + Math.cos(a) * r;
        const y = p.y + Math.sin(a) * r * 0.7;
        const e = d.elevationAt(x, y);
        if (e > d.waterLine - 0.02 || e < d.waterLine - 0.1) continue;
        this.drifts.push({ id: this.driftId++, kind: 'CRATE', x, y, vx: 0, life: 40, beached: true });
        n++;
      }
    }
    const f = this.flood;
    if (!f) return;
    f.t += dt;
    if (f.phase === 'DRAIN') {
      d.surge = -0.1 * Math.min(1, f.t / 3);
      if (f.t > 12) {
        f.phase = 'WAVE';
        f.t = 0;
        this.sound.playBossRoar();
        this.addShake(10, 1.2);
        this.ui.showEventBanner('🌊 LŨ VỀ! Chạy lên chỗ cao!', 3000);
      }
    } else if (f.phase === 'WAVE') {
      d.surge = 0.12 * Math.min(1, f.t / 2);
      f.front += 420 * dt;
      const inBand = (x: number, y: number) => x > f.front - 90 && x < f.front && d.elevationAt(x, y) < 0.58;
      for (const z of this.zombies) {
        if (z.isDead || z.type === ZombieType.BOSS || !inBand(z.x, z.y)) continue;
        z.x += 300 * dt;
        z.takeDamage(45 * dt);
        z.wetTimer = 8;
        if (z.isDead) this.onZombieKilled(z);
      }
      if (!p.isDead && inBand(p.x, p.y)) {
        p.x += 260 * dt;
        p.soakT = 7;
        if (Math.random() < dt * 2 && p.takeDamage(6)) this.lastHitBy = 'lũ quét';
      }
      for (const t of this.village.traps) if (inBand(t.x, t.y) && t.kind !== 'COT_SET') t.life -= dt * 30;
      for (const pd of this.paddies) if (pd.x < f.front && pd.x + pd.w > f.front - 90) pd.harvested = true;
      if (f.front > d.worldW + 120) {
        f.phase = 'AFTER';
        f.t = 0;
      }
    } else {
      // The flood water slowly drains back to the normal tide
      d.surge = 0.12 * Math.max(0, 1 - f.t / 25);
      if (f.t > 25) {
        d.surge = 0;
        this.flood = null;
      }
    }
  }

  private updateMaDa(dt: number) {
    const p = this.player;
    if (this.maDa > 0) {
      this.maDa -= dt;
      if (p.isDashing) {
        this.maDa = 0;
        this.particles.spawnFloatingText('Vùng thoát được!', p.x, p.y - 50, '#c8e8f0', 12);
        return;
      }
      this.maDaTick -= dt;
      if (this.maDaTick <= 0) {
        this.maDaTick = 0.5;
        if (p.takeDamage(4)) this.lastHitBy = 'ma da';
      }
      return;
    }
    if (!this.dayCycle.isNight || p.wadeDepth < 6 || p.inSkiff || p.isDead) {
      this.maDaT = Math.max(this.maDaT, 4);
      return;
    }
    this.maDaT -= dt;
    if (this.maDaT > 0) return;
    this.maDaT = 8 + Math.random() * 8;
    this.maDa = 1.8 * (this.character ? 1 - this.character.attrs.SONG * 0.08 : 1);
    this.maDaTick = 0.3;
    this.fear = Math.min(100, this.fear + 10);
    this.sound.playWhisper();
    this.wildlife.splash(p.x, p.y, true);
    this.particles.spawnFloatingText('Ma da níu chân! Lướt (Space) để vùng ra', p.x, p.y - 60, '#c8e8f0', 12);
  }

  /** Let the stranger in (E) or shoot them; the river decides whether you were right */
  private resolveStranger(shot: boolean) {
    const s = this.stranger;
    if (!s) return;
    this.stranger = null;
    const p = this.player;
    if (!shot && !s.fake) {
      p.cash += 40;
      p.health = Math.min(p.maxHealth, p.health + 20);
      this.fear = Math.max(0, this.fear - 25);
      this.particles.spawnFloatingText('Người thật! Họ dúi cho mình ít tiền, cảm ơn rối rít (+$40)', s.x, s.y - 50, '#9fe8a8', 12);
      this.deeds++;
      this.bumpRequest('STRANGER');
      if (Math.random() < 0.5) this.giveCharm('Khách lạ để lại');
      else this.giveAttachment('Khách lạ tặng');
    } else if (!shot && s.fake) {
      this.fear = Math.min(100, this.fear + 30);
      this.addShake(8, 0.4);
      this.sound.playBossRoar();
      this.particles.spawnFloatingText('Nó không phải người!', s.x, s.y - 50, '#ff6a5a', 14);
      this.narrator.say('STRANGER_FAKE_IN', true);
      const kinds = [ZombieType.RUNNER, ZombieType.WALKER, ZombieType.WALKER];
      kinds.forEach((k, i) => {
        const z = new Zombie(this.spawner.nextZombieId++, s.x + (i - 1) * 20, s.y + 6, k, 1);
        z.emergeTimer = 0.3;
        this.zombies.push(z);
      });
    } else if (shot && s.fake) {
      p.cash += 25;
      this.particles.spawnFloatingText('Bóng người rã ra thành nước sông. Đúng là Người Chìm đội lốt (+$25)', s.x, s.y - 50, '#9fd8e8', 12);
      this.narrator.say('STRANGER_FAKE_SHOT', true);
      this.bumpRequest('STRANGER');
      this.wildlife.splash(s.x, s.y, true);
    } else {
      this.fear = Math.min(100, this.fear + 40);
      p.cash = Math.max(0, p.cash - 30);
      this.particles.spawnFloatingText('Bắn nhầm người sống rồi... ($-30)', s.x, s.y - 50, '#ff8a9a', 13);
      this.narrator.say('STRANGER_REAL_SHOT', true);
      this.sound.playWhisper();
    }
  }

  private hitSerpent(dmg: number, x: number, y: number) {
    const sp = this.serpent;
    if (!sp || !sp.hit(dmg)) return;
    this.particles.spawnFloatingText(`-${Math.round(sp.state === 'BEACHED' ? dmg * 2 : dmg)}`, x, y - 30, sp.state === 'BEACHED' ? '#ffd27a' : '#e8e0c8', 11);
    if (sp.state === 'DEAD') {
      this.sound.playBossRoar();
      this.addShake(10, 0.5);
    }
  }

  private ringBell(x: number, y: number) {
    if (!this.dayCycle.isNight || this.bellRung) {
      this.particles.spawnFloatingText(this.bellRung ? 'Đêm nay chuông đánh rồi' : 'Ban ngày đánh chuông chi', x, y - 60, '#c8b890', 11);
      return;
    }
    this.bellRung = true;
    this.bellT = 14;
    this.bellX = x;
    this.bellY = y;
    this.sound.playBell();
    this.addShake(3, 0.4);
    this.lighting.addFlash(x, y, 200);
    // Vong 17 — cai thien E: vong song lan ra cho thay tam chuong du Nguoi Chim (900)
    this.particles.spawnSplash(x, y, 900);
    for (const z of this.zombies) {
      if (z.isDead || z.type === ZombieType.BOSS || Math.hypot(z.x - x, z.y - y) > 900) continue;
      z.applyStun(2.5);
    }
    this.ui.showEventBanner('🔔 Boong... tiếng chuông miếu ngân dài. Người Chìm đứng sững, rồi lũ lượt kéo về phía miếu.', 4200);
  }

  /** Only ask for favours this map can actually provide */
  private requestAvailable(k: RequestKind): boolean {
    if (k === 'HARVEST') return this.paddies.length >= 2;
    if (k === 'TOMB') return this.tombs.length > 0;
    if (k === 'DUCKS') return !!this.pen && this.ducks.length > 0;
    if (k === 'FISH') return this.gear.length > 0;
    return true;
  }

  /** Something a villager asked for just happened */
  private bumpRequest(k: RequestKind, n = 1) {
    for (const r of this.requests) {
      if (r.done || r.kind !== k) continue;
      r.progress = Math.min(r.goal, r.progress + n);
      if (r.progress < r.goal) continue;
      r.done = true;
      this.deeds++;
      this.player.cash += r.reward.cash;
      if (r.reward.res) this.village.res[r.reward.res] += r.reward.resN ?? 1;
      this.sound.playAchievement();
      this.ui.showEventBanner(`🤝 ${r.who} cảm ơn rối rít: +$${r.reward.cash}${r.reward.res ? ` và ${r.reward.resN} ${r.reward.res === 'TRE' ? 'tre' : r.reward.res === 'DAU' ? 'dầu' : r.reward.res === 'SAT' ? 'sắt' : 'dừa'}` : ''}${r.reward.charm ? ', kèm một lá bùa' : ''}.`, 4000);
      if (r.reward.charm) this.giveCharm(`${r.who} tặng`);
    }
  }

  private swingMachete() {
    const p = this.player;
    if (this.macheteCd > 0 || p.isDead) return;
    const id = this.meleeEquip;
    const m = MELEE[id];
    const lv = this.meleeLv[id];
    this.macheteCd = m.cd * (1 - lv * 0.05);
    this.macheteT = id === 'BUA' ? 0.28 : 0.18;
    this.macheteAng = p.aimAngle;
    this.meleeCombo = this.meleeComboT > 0 ? this.meleeCombo + 1 : 1;
    this.meleeComboT = m.cd + 0.5;
    const finisher = id === 'MA_TAU' && this.meleeCombo % 3 === 0;
    let hits = 0;
    const ca = Math.cos(p.aimAngle);
    const sa = Math.sin(p.aimAngle);
    for (const z of this.zombieGrid.queryInto(p.x, p.y, m.reach + 50, this.scratchTrap)) {
      if (z.isDead || z.emergeTimer > 0) continue;
      const dx = z.x - p.x;
      const dy = z.y - p.y;
      const d = Math.hypot(dx, dy);
      if (m.shape === 'THRUST') {
        const along = dx * ca + dy * sa;
        const perp = Math.abs(-dx * sa + dy * ca);
        if (along < 0 || along > m.reach + z.radius * 0.5 || perp > 16 + z.radius * 0.6) continue;
      } else {
        if (d > m.reach + z.radius * 0.5) continue;
        let da = Math.atan2(dy, dx) - p.aimAngle;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > m.arc) continue;
      }
      // A held or tangled drowned can't dodge the blade
      const helpless = z.stunTimer > 0 || z.trapSlow > 0 || [...this.nomHeld.values()].includes(z);
      const op = p.operator.id;
      const helplessMult = (1 + this.meta.data.upgrades.meleeRank * 0.06 + (this.dinhLv >= 3 ? 0.2 : 0) + (this.sharp ? 0.3 : 0)) * (!helpless ? 1 : id === 'LIEM' ? 3 : id === 'DAO_RUA' ? 2 : 1.5);
      z.takeDamage(
        Math.round(m.dmg * (1 + lv * 0.15) * helplessMult * (finisher ? 2 : 1) * (op === 'PHANTOM' ? 1.5 : 1) * (z.folk?.id === 'CHAN_TINH' ? 2 : 1) * (this.character ? 1 + this.character.attrs.MANH * 0.1 : 1)),
        Math.atan2(dy, dx),
        m.knock
      );
      if (m.stun && !z.isDead && z.type !== ZombieType.BOSS) z.applyStun(m.stun);
      // Cô Ba Lửa's blade is smeared with burning oil (and any blade forged with fire)
      if ((op === 'PYRO' || this.meleeFire) && !z.isDead) {
        z.isBurning = true;
        z.burnFlashTimer = 0.35;
        this.chemistry.igniteAt(z.x, z.y, 30, 2.5);
      }
      hits++;
      if (this.character?.rank('PHAN_DON')) p.health = Math.min(p.maxHealth, p.health + this.character.rank('PHAN_DON') * 2);
      p.grime.blood = Math.min(1, p.grime.blood + 0.08);
      if (z.isDead) {
        if (this.dare?.kind === 'MELEE' && this.dayCycle.isNight) this.dare.n++;
        this.onZombieKilled(z);
        this.narrator.say('MACHETE');
      } else this.particles.spawnBloodSpurt(z.x, z.y - 10, Math.atan2(dy, dx), 5, false);
    }
    // The same sweep mows tall grass
    this.tallGrass?.mow(p.x, p.y, p.aimAngle, 64);
    // A blade swing is quiet: no noiseT, nests sleep on
    this.sound.playSwing(id === 'BUA' || id === 'GAY');
    for (const n of this.hornetNests) if (n.state === 'HANG' && Math.hypot(n.x - p.x, n.y - p.y) < m.reach + 20) this.dropNest(n);
    if (hits) {
      this.sound.playSlash(id === 'BUA' || finisher);
      this.addShake(id === 'BUA' || finisher ? 6 : 2, id === 'BUA' ? 0.2 : 0.06);
      if (finisher) this.particles.spawnFloatingText('BỔ!', p.x + ca * 50, p.y - 50, '#ffe0a0', 12);
    }
  }

  private throwHook() {
    if (!this.terrain.delta || this.hook || this.player.isDead) return;
    if (this.hookCd > 0) {
      this.particles.spawnFloatingText('Lao móc chưa cuộn xong', this.player.x, this.player.y - 60, '#c8b890', 10);
      return;
    }
    const m = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    const tx = m.x - this.player.x;
    const ty = m.y + AIM_HEIGHT - this.player.y;
    const len = Math.hypot(tx, ty) || 1;
    this.hook = { x: this.player.x, y: this.player.y, dx: tx / len, dy: ty / len, phase: 'OUT', zombie: null, drift: null, heavy: false, travelled: 0 };
    this.hookCd = 3;
    this.sound.playReload();
  }

  private updateHook(dt: number) {
    this.hookCd = Math.max(0, this.hookCd - dt);
    this.macheteCd = Math.max(0, this.macheteCd - dt);
    this.meleeComboT = Math.max(0, this.meleeComboT - dt);
    this.macheteT = Math.max(0, this.macheteT - dt);
    this.bellT = Math.max(0, this.bellT - dt);
    const h = this.hook;
    if (!h) return;
    const p = this.player;
    if (h.phase === 'OUT') {
      const step = 960 * dt;
      h.x += h.dx * step;
      h.y += h.dy * step;
      h.travelled += step;
      for (const z of this.zombieGrid.queryInto(h.x, h.y, 40, this.scratchTrap)) {
        if (z.isDead || z.emergeTimer > 0 || Math.hypot(z.x - h.x, z.y - h.y) > 16 + z.radius) continue;
        h.zombie = z;
        h.heavy = z.type === ZombieType.TANK || z.type === ZombieType.BOSS;
        h.phase = 'PULL';
        z.takeDamage(10);
        if (z.isDead) {
          this.onZombieKilled(z);
          h.phase = 'BACK';
        } else this.particles.spawnFloatingText(h.heavy ? 'Nặng quá — bị kéo theo!' : 'Móc dính!', z.x, z.y - 50, '#e8d07a', 11);
        this.sound.playPickup();
        break;
      }
      const sp = this.serpent;
      if (h.phase === 'OUT' && sp && sp.exposed && sp.state !== 'BEACHED' && Math.hypot(sp.x - h.x, sp.y - h.y) < 40) {
        sp.beach(p.x, p.y);
        this.hook = null;
        this.addShake(7, 0.3);
        this.particles.spawnFloatingText('Lôi được Thuồng Luồng lên bờ! Bắn lẹ!', sp.x, sp.y - 70, '#ffd27a', 14);
        return;
      }
      if (h.phase === 'OUT') {
        const d = this.drifts.find((d) => Math.hypot(d.x - h.x, d.y - h.y) < 22);
        if (d) {
          h.drift = d;
          h.phase = 'PULL';
        } else if (h.travelled > 340) h.phase = 'BACK';
      }
    } else if (h.phase === 'PULL') {
      const z = h.zombie;
      const obj = z ?? h.drift;
      if (!obj || (z && z.isDead)) {
        h.phase = 'BACK';
        return;
      }
      const dx = p.x - obj.x;
      const dy = p.y - obj.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 44) {
        if (h.drift) h.drift.beached = true;
        this.hook = null;
        return;
      }
      const sp = 560 * dt;
      if (h.heavy) {
        // You can't move a Tank: the rope hauls you to it instead (a grapple across water or a fence)
        p.x -= (dx / d) * sp;
        p.y -= (dy / d) * sp;
        if (z) z.stunTimer = Math.max(z.stunTimer, 0.2);
      } else {
        obj.x += (dx / d) * sp;
        obj.y += (dy / d) * sp;
        if (z) z.stunTimer = Math.max(z.stunTimer, 0.5);
      }
      h.x = obj.x;
      h.y = obj.y;
    } else {
      const dx = p.x - h.x;
      const dy = p.y - h.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 30) this.hook = null;
      else {
        h.x += (dx / d) * 1100 * dt;
        h.y += (dy / d) * 1100 * dt;
      }
    }
  }

  /** Vong 6 — han muc cay ruong moi ngay: 2 o, them 1 o khi nghe da lon */
  private plowCap(): number {
    return (this.hasCalf && this.calfAge >= 2 ? 3 : 2) + (this.buffaloRoof ? 1 : 0);
  }

  /** Aiming at a palm's crown when you fire knocks a coconut loose: a weapon from the trees, or a drink */
  private buffaloPrompt(): string {
    if (this.buffaloJob) return 'CƯỠI TRÂU';
    if (!this.buffaloRoof && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.2 && this.dayCycle.time01 <= 0.35) return 'LỢP MÁI LÁ CHE NẮNG CHO TRÂU (2 tre, trâu khỏe cày thêm 1 ô/ngày)';
    if (this.dayCycle.isNight) return 'CƯỠI TRÂU';
    const pd = paddyAt(this.paddies, this.player.x, this.player.y);
    if (pd && !pd.burnt && !pd.harvested && !pd.plowed) {
      const done = this.buffaloPlowedDay === this.nightNumber ? this.buffaloPlowedCount : 0;
      if (done >= this.plowCap()) return 'TRÂU MỆT — CHO ĂN 1 RAU';
      return `THUÊ TRÂU CÀY Ô NÀY ($15 + 2 GẠO · ĐÃ CÀY ${done}/${this.plowCap()} HÔM NAY)`;
    }
    return 'CƯỠI TRÂU';
  }

  /** The buffalo follows its day, carries you when ridden, and gores the drowned in its way */
  private updateBuffalo(dt: number) {
    const d = this.terrain.delta;
    if (!this.hasBuffalo || !d) return;
    const b = this.buffalo;
    const p = this.player;
    // Thuê cày: trâu lội tới ô ruộng đã thuê, cày xong thì về; trời tối thì bỏ việc
    if (this.buffaloJob) {
      const job = this.buffaloJob;
      if (this.dayCycle.isNight || job.pd.harvested || job.pd.burnt) {
        this.buffaloJob = null;
      } else if (job.pd.plowed) {
        this.buffaloJob = null;
        this.particles.spawnFloatingText('Ô ruộng đó cày xong rồi', b.x, b.y - 90, '#e8dcc0', 11);
      } else {
        b.tx = job.x;
        b.ty = job.y;
        b.waitT = 5;
        if (Math.hypot(b.x - job.x, b.y - job.y) < 50) {
          job.pd.plowed = true;
          this.buffaloJob = null;
          this.sound.playMoo();
          this.particles.spawnFloatingText('Trâu cày xong ô ruộng: vụ tới gặt gấp đôi!', b.x, b.y - 90, '#e8d07a', 12);
        }
      }
    }
    if (b.riding) {
      if (p.isDead) b.riding = false;
      else {
        const dx = p.x - b.x;
        b.moving = Math.hypot(dx, p.y - b.y) > 0.5;
        if (Math.abs(dx) > 0.5) b.face = dx > 0 ? 1 : -1;
        if (b.moving) b.walkT += dt * 6;
        b.x = p.x;
        b.y = p.y;
      }
    }
    b.update(dt, this.dayCycle.isNight, (x, y) => d.depthAt(x, y) <= 0.02 && !d.inHouse(x, y, 40));
    // Vong 12 — lop mai la che nang cho trau: trua nang trau ve nam duoi mai la
    if (this.buffaloRoof && !this.buffaloJob && !b.riding && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.2 && this.dayCycle.time01 <= 0.35) {
      b.tx = this.buffaloRoof.x;
      b.ty = this.buffaloRoof.y;
      b.waitT = 5;
    }
    // Vong 6 — nghe con leu deo theo trau me
    if (this.hasCalf) {
      const c = this.calf;
      c.tx = b.x - 44 * b.face;
      c.ty = b.y + 18;
      c.waitT = 5;
      c.update(dt, this.dayCycle.isNight, (x, y) => d.depthAt(x, y) <= 0.02 && !d.inHouse(x, y, 40));
    }
    // ridden through a paddy by day, the buffalo ploughs it
    if (b.riding && b.moving && !this.dayCycle.isNight) {
      const pd = paddyAt(this.paddies, b.x, b.y);
      if (pd && !pd.plowed && !pd.burnt) {
        pd.plowed = true;
        this.particles.spawnFloatingText('Trâu cày xới ô ruộng: vụ tới gặt gấp đôi', b.x, b.y - 90, '#e8d07a', 11);
      }
    }
    // gore: ridden at speed, or tied up at night
    const guard = !b.riding && this.dayCycle.isNight;
    if ((b.riding && b.moving) || guard) {
      if (b.buttCd > 0) return;
      for (const z of this.zombieGrid.queryInto(b.x + b.face * 30, b.y, guard ? 70 : 50, this.scratchTrap)) {
        if (z.isDead || z.untargetable || z.emergeTimer > 0) continue;
        const ang = Math.atan2(z.y - b.y, z.x - b.x);
        z.takeDamage(z.type === ZombieType.BOSS ? 20 : 40, ang, 340);
        if (!z.isDead && z.type !== ZombieType.BOSS) z.applyStun(0.8);
        if (z.isDead) this.onZombieKilled(z);
        b.buttCd = guard ? 1.6 : 0.45;
        b.goreT = 0.3;
        b.face = z.x > b.x ? 1 : -1;
        this.addShake(3, 0.12);
        this.sound.playZombieHit();
        if (guard && Math.random() < 0.3) this.sound.playMoo();
        break;
      }
    }
  }

  /** Crocodiles: bask on bared mud, lurk in the shallows, lunge at whatever comes close */
  private updateCrocs(dt: number) {
    const d = this.terrain.delta;
    if (!d || !this.crocs.length) return;
    const p = this.player;
    for (const c of this.crocs) {
      if (c.state === 'DEAD') continue;
      c.t += dt;
      c.cd = Math.max(0, c.cd - dt);
      c.hurt = Math.max(0, c.hurt - dt);
      c.churn = Math.max(0, c.churn - dt);
      const dep = d.depthAt(c.x, c.y);
      const pd = Math.hypot(p.x - c.x, p.y - c.y);
      const pWet = d.depthAt(p.x, p.y) > 0.02;
      if (c.state === 'LUNGE') {
        // a short burst forward, snapping at the end
        c.x += (c.lx - c.x) * Math.min(1, dt * 9);
        c.y += (c.ly - c.y) * Math.min(1, dt * 9);
        if (c.t > 0.45) {
          if (Math.hypot(p.x - c.x, p.y - c.y) < 50 && !p.isDead) {
            if (p.takeDamage(pWet ? 20 : 25)) this.lastHitBy = 'cá sấu';
            if (pWet) this.folkRootT = Math.max(this.folkRootT, 1);
            this.addShake(5, 0.25);
            this.particles.spawnFloatingText('Cá sấu đớp!', p.x, p.y - 60, '#ff8a6a', 13);
          }
          c.state = d.depthAt(c.x, c.y) > 0.02 ? 'LURK' : 'BASK';
          c.cd = 3;
          c.t = 0;
        }
        continue;
      }
      // the tide decides: bared mud, it hauls out to bask; under water, it lurks
      c.state = dep > 0.02 ? 'LURK' : 'BASK';
      const reach = c.state === 'LURK' ? (pWet ? 170 : 90) : 80;
      if (pd < reach && c.cd <= 0 && !p.isDead && !this.buffalo.riding) {
        c.state = 'LUNGE';
        c.t = 0;
        c.lx = p.x;
        c.ly = p.y;
        c.face = p.x > c.x ? 1 : -1;
        this.sound.playSplashBig();
        continue;
      }
      // takes any drowned wading close by under
      if (c.cd <= 0) {
        for (const z of this.zombieGrid.queryInto(c.x, c.y, 120, this.scratchTrap)) {
          if (z.isDead || z.type === ZombieType.BOSS || z.untargetable || d.depthAt(z.x, z.y) < 0.02) continue;
          z.takeDamage(999);
          if (z.isDead) this.onZombieKilled(z);
          c.cd = 5;
          c.churn = 1.5;
          c.x = z.x;
          c.y = z.y;
          this.sound.playSplashBig();
          if (pd < 600) this.particles.spawnFloatingText('Cá sấu lôi một đứa xuống nước', z.x, z.y - 40, '#9fc8b0', 10);
          break;
        }
      }
      // shot while it is out of the water or lunging
      if (c.state !== 'LURK') {
        for (const b of this.bullets) {
          if (b.isDead || Math.hypot(b.x - (c.x + c.face * 10), b.y - c.y) > 34) continue;
          b.isDead = true;
          c.hp -= b.damage;
          c.hurt = 0.08;
          if (c.cd <= 0 && pd < 400) {
            c.state = 'LUNGE';
            c.t = 0;
            c.lx = c.x + (p.x - c.x) * 0.6;
            c.ly = c.y + (p.y - c.y) * 0.6;
            c.face = p.x > c.x ? 1 : -1;
          }
          if (c.hp <= 0) {
            c.state = 'DEAD';
            p.cash += 80;
            this.particles.spawnFloatingText('Hạ cá sấu · bán da được $80', c.x, c.y - 40, '#f0d070', 13);
            if (!this.crocTeethGiven && !this.village.charms.includes('RANG_CA_SAU')) {
              this.crocTeethGiven = true;
              this.village.charms.push('RANG_CA_SAU');
              this.ui.showNoteCard(`Cá sấu: ${CHARMS.RANG_CA_SAU.name}`, CHARMS.RANG_CA_SAU.desc, true, this.village.charms.length, CHARM_ORDER.length, `Bùa · ${this.village.charms.length}/${CHARM_ORDER.length}`);
            }
            break;
          }
        }
      }
    }
  }

  /** Ông thầy bói casts the coins: he names the coming night's omen and the monster that will rise, and so it will be */
  private consultTeller() {
    const p = this.player;
    if (this.tellerDay === this.nightNumber) {
      this.particles.spawnFloatingText('"Quẻ hôm nay xem rồi con. Mai ghé."', p.x, p.y - 60, '#e8dcc0', 11);
      return;
    }
    if (p.cash < 20) {
      this.particles.spawnFloatingText('"Tiền quẻ hai chục, con à."', p.x, p.y - 60, '#e8dcc0', 11);
      return;
    }
    p.cash -= 20;
    this.tellerDay = this.nightNumber;
    this.sound.playBell();
    const n = this.nightNumber + 1;
    const lines: string[] = [];
    if (n < 2) {
      this.nightOmens.foreEvent = null;
      lines.push('Đêm nay trời yên, sông lặng. Chỉ lũ Người Chìm thường thôi.');
    } else {
      const pool: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM'];
      if (this.lighting.weatherEnabled) pool.push('GIONG');
      const pick = pool.filter((e) => e !== this.nightOmens.lastEvent);
      this.nightOmens.foreEvent = pick[Math.floor(Math.random() * pick.length)];
      const say: Record<string, string> = {
        SUONG: 'Quẻ Khảm: sương mù dày đặc, đứng gần lửa mà nghe ngóng.',
        TRANG_RAM: 'Quẻ Càn: trăng rằm sáng tỏ, lòng người yên. Mà đừng mong núp bụi, tụi nó thấy hết.',
        KHONG_TRANG: 'Quẻ Khôn: trời không trăng, tối như hũ nút. Thắp đèn, đốt lửa trại cho nhiều.',
        TRANG_MAU: 'Quẻ Ly: trăng đỏ như máu, chúng lên đông gấp bội. Chuẩn bị đạn cho đủ.',
        TRIEU_CUONG: 'Quẻ Đoài: triều cường, nước tràn vô tới sân. Kê đồ lên cao.',
        GIONG: 'Quẻ Chấn: sấm sét đầy trời. Tránh xa chỗ nước, dựng cột thu lôi.',
      };
      lines.push(say[this.nightOmens.foreEvent]);
    }
    const bossNight = this.endless ? n % 3 === 0 : n === 2;
    if (bossNight) {
      const left = FOLK_ORDER.filter((f) => !this.folkSeen.includes(f));
      this.foreFolk = (left.length ? left : FOLK_ORDER)[Math.floor(Math.random() * (left.length || FOLK_ORDER.length))];
      const def = FOLK[this.foreFolk];
      lines.push(`Có thứ trong truyện ${def.tale} trồi lên: ${def.name}. ${def.hint}`);
    } else lines.push('Đêm nay chưa có quái lớn.');
    this.ui.showNoteCard(`Ông thầy bói · quẻ đêm ${n}`, lines.join('\n\n'), true, 1, 1, 'Gieo quẻ');
  }

  private drawTeller(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2;
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(X + rx, Y + ry, w, h);
    };
    // a reed mat, a low table with three coins and an incense stick, an old man in a black áo dài and khăn đóng
    r('rgba(10, 8, 6, 0.35)', -30, -2, 64, 6);
    r('#b89858', -28, -6, 60, 8);
    for (let k = 0; k < 7; k++) r('#9a7a40', -26 + k * 9, -6, 2, 8);
    r('#5a3a1e', 12, -16, 22, 4);
    r('#3a2410', 14, -12, 2, 8);
    r('#3a2410', 30, -12, 2, 8);
    for (let k = 0; k < 3; k++) r('#e8c050', 16 + k * 6, -18, 4, 2);
    r('#c8402a', 30, -28, 2, 12);
    const smoke = Math.floor(time * 3) % 3;
    r('rgba(220, 220, 210, 0.6)', 30 + (smoke - 1) * 2, -34 - smoke * 2, 2, 4);
    // the man, sitting cross-legged
    r('#14100c', -14, -16, 24, 12);
    r('#1e1a22', -12, -14, 20, 8);
    r('#14100c', -10, -38, 18, 24);
    r('#2a2632', -8, -36, 14, 22);
    r('#3a3644', -8, -36, 4, 22);
    r('#14100c', -8, -50, 14, 14);
    r('#d8a878', -6, -48, 10, 10);
    r('#1a1008', 0, -44, 2, 2);
    r('#e8e8e0', -6, -40, 10, 6);
    r('#e8e8e0', -2, -34, 4, 6);
    r('#1e1a22', -8, -54, 14, 6);
    r('#3a3644', -8, -54, 14, 2);
    // hand shaking the coins now and then
    const shake = Math.floor(time * 2) % 4 === 0 ? Math.round(Math.sin(time * 30)) * 2 : 0;
    r('#d8a878', 6 + shake, -24, 4, 4);
  }

  /** Put the ghost junk on deep water upstream of you, heading downstream past the village */
  private spawnGhostBoat() {
    const d = this.terrain.delta;
    if (!d) return;
    const p = this.player;
    for (let k = 0; k < 3000; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = 700 + Math.random() * 900;
      const x = p.x + Math.cos(a) * rr;
      const y = p.y + Math.sin(a) * rr * 0.7;
      if (x < 150 || x > d.worldW - 150 || y < 100 || y > d.worldH - 100 || d.depthAt(x, y) < 0.12) continue;
      this.ghostBoat = new GhostBoat(x, y, x < p.x ? 1 : -1);
      this.ui.showEventBanner('👻 Thuyền ma! Chiếc ghe đèn xanh trôi xuôi dòng, thả Người Chìm lên dọc hai bờ. Bắn chìm nó đi!', 5500);
      this.sound.playBossRoar();
      return;
    }
  }

  private updateGhostBoat(dt: number) {
    const b = this.ghostBoat;
    const d = this.terrain.delta;
    if (!b || !d) return;
    b.t += dt;
    b.hurt = Math.max(0, b.hurt - dt);
    if (b.sunk > 0) {
      b.sunk += dt * 0.5;
      if (b.sunk >= 1.2) this.ghostBoat = null;
      return;
    }
    // drift with the river: try a few headings and take the deepest
    let best = -1;
    let ba = 0;
    for (const a of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const dep = d.depthAt(b.x + Math.cos(a) * 80 * b.dir, b.y + Math.sin(a) * 80);
      if (dep > best) {
        best = dep;
        ba = a;
      }
    }
    b.x += Math.cos(ba) * 46 * dt * b.dir;
    b.y += Math.sin(ba) * 46 * dt;
    if (b.x > d.worldW - 80 || b.x < 80) {
      this.ghostBoat = null;
      return;
    }
    // let drowned off onto the nearest bank
    b.dropT -= dt;
    if (b.dropT <= 0 && this.zombies.length < 170) {
      b.dropT = 4.5;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        for (let rr = 60; rr < 640; rr += 30) {
          const x = b.x + Math.cos(a) * rr;
          const y = b.y + Math.sin(a) * rr;
          if (d.depthAt(x, y) > 0.03) continue;
          for (let m = 0; m < 2; m++) {
            const z = new Zombie(this.spawner.nextZombieId++, x + (m - 0.5) * 30, y, ZombieType.WALKER, 1 + this.nightNumber * 0.1);
            z.emergeTimer = 1.2;
            this.zombies.push(z);
          }
          k = 99;
          break;
        }
      }
    }
    // bullets splinter it
    for (const bl of this.bullets) {
      if (bl.isDead || Math.abs(bl.x - b.x) > 72 || bl.y < b.y - 60 || bl.y > b.y + 12) continue;
      bl.isDead = true;
      b.hp -= bl.isSilver ? bl.damage * 2 : bl.damage;
      b.hurt = 0.06;
      if (b.hp <= 0) {
        b.sunk = 0.01;
        this.player.cash += 120;
        this.village.res.TRE += 2;
        this.village.res.SAT += 1;
        this.sound.playExplosion();
        this.sound.playSplashBig();
        this.addShake(8, 0.6);
        this.ui.showEventBanner('🔥 Thuyền ma vỡ toang, chìm xuống đáy sông. Vớt được $120, 2 tre, 1 sắt.', 4500);
        break;
      }
    }
  }

  /** A dare for the coming night, called out by the village youth at dusk */
  private rollDare() {
    if (!this.terrain.delta) return;
    const n = this.nightNumber;
    const kinds = ['MELEE', 'NO_TAKEN', 'DRY', 'KILLS'] as const;
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const goal = kind === 'MELEE' ? 8 + n * 2 : kind === 'KILLS' ? 30 + n * 8 : 1;
    this.dare = { kind, goal, n: 0, failed: false };
    this.particles.spawnFloatingText(`Thử thách đêm nay: ${this.dareText()}`, this.player.x, this.player.y - 90, '#ffe0a0', 12);
  }

  private dareText(): string {
    const d = this.dare;
    if (!d) return '';
    switch (d.kind) {
      case 'MELEE':
        return `hạ ${d.goal} con bằng đồ cận chiến (${Math.min(d.n, d.goal)}/${d.goal})`;
      case 'KILLS':
        return `hạ ${d.goal} con Người Chìm (${Math.min(d.n, d.goal)}/${d.goal})`;
      case 'NO_TAKEN':
        return d.failed ? 'giữ không để làng mất ai (hỏng)' : 'giữ không để làng mất ai';
      case 'DRY':
        return d.failed ? 'không lội xuống nước suốt đêm (hỏng)' : 'không lội xuống nước suốt đêm';
    }
  }

  private settleDare() {
    const d = this.dare;
    if (!d) return;
    this.dare = null;
    const won = !d.failed && d.n >= (d.kind === 'MELEE' || d.kind === 'KILLS' ? d.goal : 0);
    if (!won) {
      this.particles.spawnFloatingText('Thử thách đêm qua không thành', this.player.x, this.player.y - 110, '#c8b8a0', 11);
      return;
    }
    const cash = 50 + this.nightNumber * 15;
    this.player.cash += cash;
    this.village.res.TRE += 2;
    this.village.res.SAT += 1;
    this.gainXp(60 + this.nightNumber * 10);
    this.sound.playAchievement();
    this.ui.showEventBanner(`🏅 Giữ trọn thử thách đêm qua! Tụi nhỏ trong xóm góp lại: $${cash}, 2 tre, 1 sắt.`, 4500);
  }

  /** The communal house, level by level: drum, granary, martial hall, forge, guardian spirit */
  private static readonly DINH_LEVELS: { name: string; desc: string; cost: { TRE?: number; DAU?: number; SAT?: number }; cash: number }[] = [
    { name: 'Trống đình', desc: 'Súng mạnh thêm 8% (tiếng trống giục lòng)', cost: { TRE: 3 }, cash: 30 },
    { name: 'Kho thóc', desc: 'Mỗi sáng thêm 2 gạo vô bếp', cost: { TRE: 4, DAU: 1 }, cash: 60 },
    { name: 'Võ đường', desc: 'Cận chiến mạnh thêm 20%', cost: { TRE: 5, SAT: 2 }, cash: 90 },
    { name: 'Lò rèn', desc: 'Mỗi sáng thêm 1 sắt, 1 tre', cost: { TRE: 6, SAT: 3 }, cash: 130 },
    { name: 'Thành hoàng phù hộ', desc: 'Mỗi đêm một lần, gục xuống thì gượng dậy được nửa máu', cost: { TRE: 8, SAT: 4, DAU: 2 }, cash: 200 },
  ];

  private upgradeDinh() {
    const p = this.player;
    // Vong 6 — sao bang uoc: 1 manh sao doi luan phien dan / bua o lo ren (can dinh cap 4 tro len)
    if (this.dinhLv >= 4 && this.starHeld > 0) {
      this.starHeld--;
      if (this.starTrade % 2 === 0) {
        for (const w of p.weapons) w.addReserveAmmo(Math.max(3, Math.round(w.config.magazineSize / 2)));
        this.sound.playReload();
        this.particles.spawnFloatingText(`Mảnh sao hóa thành đạn: mỗi súng thêm nửa băng (còn ${this.starHeld} mảnh)`, p.x, p.y - 60, '#ffe8a0', 11);
      } else {
        this.giveCharm('Đổi mảnh sao ở lò rèn');
        this.particles.spawnFloatingText(`Mảnh sao hóa thành bùa hộ mệnh (còn ${this.starHeld} mảnh)`, p.x, p.y - 60, '#ffd27a', 11);
      }
      this.starTrade++;
      return;
    }
    // with the forge built and the hall still growing, the forge comes first only if you can't afford the next hall
    if (this.dinhLv >= 4 && !this.meleeFire) {
      const res = this.village.res;
      if (res.SAT >= 2 && res.DAU >= 1) {
        res.SAT -= 2;
        res.DAU -= 1;
        this.meleeFire = true;
        this.sound.playAchievement();
        this.ui.showEventBanner('🔥 Lò rèn đình làng tôi lửa cho lưỡi dao: từ giờ chém trúng là Người Chìm bốc cháy.', 5000);
        return;
      }
    }
    const next = Game.DINH_LEVELS[this.dinhLv];
    if (this.forgeAmmoReady()) {
      // Lò rèn đúc đạn theo ngày: 1 sắt + 1 than mỗi mẻ, tối đa 3 mẻ, đúc xong nòng súng nguội hẳn
      if (this.forgeMadeDay !== this.nightNumber) {
        this.forgeMadeDay = this.nightNumber;
        this.forgeMade = 0;
      }
      if (this.forgeMade >= 3) {
        // Hết 3 mẻ thường: lò còn đúc được đạn bạc — 1 sắt + 1 dầu + 1 bùa = 1 băng đạn bạc
        if (this.village.res.SAT < 1 || this.village.res.DAU < 1 || !this.village.charms.length) {
          this.particles.spawnFloatingText('Đúc đạn bạc cần 1 sắt + 1 dầu + 1 bùa', p.x, p.y - 60, '#f87171', 11);
          return;
        }
        const spent = this.village.charms.pop()!;
        this.village.res.SAT--;
        this.village.res.DAU--;
        if (spent === 'HAT_SEN') {
          this.player.maxHealth = Math.max(50, this.player.maxHealth - 30);
          this.player.health = Math.min(this.player.health, this.player.maxHealth);
        }
        const mag = this.player.activeWeapon.config.magazineSize;
        this.silverAmmo += mag;
        this.sound.playReload();
        this.particles.spawnFloatingText(`Lò rèn đúc đạn bạc (${mag} viên): gấp đôi với ma, bằng một nửa với Người Chìm thường`, p.x, p.y - 60, '#e8ecf4', 11);
        return;
      }
      if (this.village.res.DAU < 1) {
        this.particles.spawnFloatingText('Đúc đạn cần thêm 1 than (hầm ở lò than cạnh giếng)', p.x, p.y - 60, '#f87171', 11);
        return;
      }
      this.village.res.SAT--;
      this.village.res.DAU--;
      this.forgeMade++;
      this.player.barrelHeat = 0;
      for (const w of p.weapons) w.addReserveAmmo(Math.max(3, Math.round(w.config.magazineSize / 2)));
      this.sound.playReload();
      this.particles.spawnFloatingText(
        `Lò rèn đúc đạn (${this.forgeMade}/3 hôm nay): mỗi súng thêm nửa băng, nòng súng nguội hẳn`,
        p.x,
        p.y - 60,
        '#f0d890',
        11
      );
      return;
    }
    if (!next) {
      this.particles.spawnFloatingText('Đình làng đã đủ năm gian, khang trang lắm rồi', p.x, p.y - 60, '#e8dcc0', 11);
      return;
    }
    const res = this.village.res;
    const lack = (['TRE', 'DAU', 'SAT'] as const).filter((k) => res[k] < (next.cost[k] ?? 0));
    if (lack.length || p.cash < next.cash) {
      const need = [next.cost.TRE ? `${next.cost.TRE} tre` : '', next.cost.DAU ? `${next.cost.DAU} dầu` : '', next.cost.SAT ? `${next.cost.SAT} sắt` : '', `$${next.cash}`].filter(Boolean).join(', ');
      this.particles.spawnFloatingText(`${next.name} cần ${need}`, p.x, p.y - 60, '#f87171', 11);
      return;
    }
    for (const k of ['TRE', 'DAU', 'SAT'] as const) res[k] -= next.cost[k] ?? 0;
    p.cash -= next.cash;
    this.dinhLv++;
    if (this.dinhLv === 1) p.modifiers.damageMult += 0.08;
    this.sound.playAchievement();
    this.ui.showEventBanner(`🏯 Đình làng dựng thêm gian: ${next.name}. ${next.desc}.`, 5000);
  }

  /** With the forge built and the fire blade done, scrap goes into bullets whenever the next hall is out of reach */
  private forgeAmmoReady(): boolean {
    if (this.dinhLv < 4 || !this.meleeFire || this.village.res.SAT < 1) return false;
    const next = Game.DINH_LEVELS[this.dinhLv];
    if (!next) return true;
    const res = this.village.res;
    return (['TRE', 'DAU', 'SAT'] as const).some((k) => res[k] < (next.cost[k] ?? 0)) || this.player.cash < next.cash;
  }

  private dinhPrompt(): string {
    const next = Game.DINH_LEVELS[this.dinhLv];
    if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45) return this.chessDay === this.nightNumber ? 'ĐÁNH CỜ TƯỚNG (hôm nay đánh rồi)' : 'ĐÁNH CỜ TƯỚNG VỚI ÔNG ĐỒ (thắng +$15, bớt 15 sợ)';
    if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.45) return this.drumNight === this.nightNumber + 1 ? 'TRỐNG CHẦU ĐÃ ĐÁNH' : 'ĐÁNH TRỐNG CHẦU (2 dầu, Người Chìm chậm 20% đêm nay)';
    if (this.dinhLv >= 4 && !this.meleeFire) return 'RÈN DAO LỬA (2 sắt 1 dầu)';
    if (this.dinhLv >= 4 && this.starHeld > 0) return `ĐỔI MẢNH SAO LẤY ${this.starTrade % 2 === 0 ? 'ĐẠN' : 'BÙA'} (còn ${this.starHeld} mảnh)`;
    if (this.forgeAmmoReady()) {
      if (this.forgeMadeDay === this.nightNumber && this.forgeMade >= 3) return `ĐÚC ĐẠN BẠC (1 sắt 1 dầu 1 bùa, đang có ${this.silverAmmo} viên)`;
      return `ĐÚC ĐẠN (1 sắt 1 than, ${this.forgeMadeDay === this.nightNumber ? this.forgeMade : 0}/3 hôm nay)`;
    }
    if (!next) return 'ĐÌNH LÀNG (đủ 5 gian)';
    const need = [next.cost.TRE ? `${next.cost.TRE} tre` : '', next.cost.DAU ? `${next.cost.DAU} dầu` : '', next.cost.SAT ? `${next.cost.SAT} sắt` : '', `$${next.cash}`].filter(Boolean).join(' ');
    return `DỰNG ${next.name.toUpperCase()} (${need})`;
  }

  /** The đình: a tiled roof with upturned corners and a dragon ridge, red columns; it grows with each level */
  private drawDinh(ctx: CanvasRenderingContext2D, x: number, y: number, prayer = false) {
    const lv = this.dinhLv;
    drawDinhSprite(ctx, x, y, lv, this.dayCycle.isNight, prayer, !!this.swallowNest && !this.swallowNest.harvested);
    if (lv >= 2) {
      // shadow figures circling in the lantern window, live because they spin
      const dm = dinhMetrics(lv);
      const X = Math.round(x / 2) * 2;
      const Y = Math.round(y / 2) * 2;
      const spin = (this.runClock * 0.8) % 1;
      const bw = Math.max(2, Math.round(4 * dm.sx));
      const bh = Math.max(2, Math.round(8 * dm.sy));
      const hh = Math.max(2, Math.round(4 * dm.sy));
      const by = Math.round((dm.winY - 2 * dm.sy) / 2) * 2;
      const hy = Math.round((dm.winY - 6 * dm.sy) / 2) * 2;
      for (let k = 0; k < 2; k++) {
        const ph = (spin + k * 0.5) % 1;
        const fx = Math.round(((-10 + ph * 18) * dm.sx) / 2) * 2;
        const hx = (k ? 1 : -1) * Math.max(2, Math.round(2 * dm.sx));
        ctx.fillStyle = '#5a2a14';
        ctx.fillRect(X + fx, Y + by, bw, bh);
        ctx.fillRect(X + fx + hx, Y + hy, bw, hh);
      }
    }
  }

  /** Three pieces put together: an X on dry ground some way off, to be dug by day */
  private revealTreasure() {
    const d = this.terrain.delta;
    if (!d) return;
    const p = this.player;
    for (let k = 0; k < 2000; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 800 + Math.random() * 900;
      const x = p.x + Math.cos(a) * r;
      const y = p.y + Math.sin(a) * r * 0.7;
      if (x < 200 || y < 200 || x > d.worldW - 200 || y > d.worldH - 200) continue;
      if (d.elevationAt(x, y) < 0.56 || d.inHouse(x, y, 60)) continue;
      this.treasure = { x, y };
      this.mapPieces = 0;
      this.ui.showNoteCard('Bản đồ kho báu', 'Ráp đủ ba mảnh: có dấu X trên gò cao, cách làng một quãng. Ban ngày ra đó bấm E mà đào. Mũi tên vàng ở mép màn hình chỉ đường.', true, 1, 1, 'Kho báu');
      return;
    }
  }

  private digTreasure() {
    const t = this.treasure;
    if (!t) return;
    this.treasure = null;
    const p = this.player;
    const cash = 150 + Math.floor(Math.random() * 120);
    p.cash += cash;
    this.village.res.SAT += 2;
    this.village.res.DAU += 2;
    this.sound.playAchievement();
    this.addShake(3, 0.3);
    let extra = '';
    if (Math.random() < 0.5) {
      this.giveCharm('Hũ vàng chôn');
      extra = ', một lá bùa';
    } else {
      this.giveAttachment?.('Hũ vàng chôn');
      extra = ', một món đồ gắn súng';
    }
    this.ui.showEventBanner(`⚱️ Đào trúng hũ vàng chôn! $${cash}, 2 sắt, 2 dầu${extra}.`, 5000);
  }

  private spawnBlackBoat() {
    const d = this.terrain.delta;
    if (!d) return;
    const v = d.village;
    for (let k = 0; k < 3000; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 250 + Math.random() * (k < 1500 ? 600 : 1300);
      const x = v.x + Math.cos(a) * r;
      const y = v.y + Math.sin(a) * r * 0.8;
      if (d.depthAt(x, y) < 0.08) continue;
      this.blackBoat = { x, y, bought: false };
      this.ui.showEventBanner('🏮 Nửa đêm có chiếc ghe treo đèn đỏ ghé sát bờ gần làng: ghe chợ đen, đồ hiếm mà giá chát. Lại gần bấm E.', 5000);
      return;
    }
  }

  private static readonly BLACK_GOODS: { id: string; name: string; tag: string; description: string; cost: number }[] = [
    { id: 'THUOC_TIEN', name: 'Thuốc tiên', tag: '+40 máu tối đa', description: 'Một vò rượu thuốc ngâm đủ thứ rễ cây lạ. Uống vô thấy người khỏe hẳn.', cost: 220 },
    { id: 'DAN_BAC', name: 'Đạn đúc bạc', tag: '+15% sát thương súng', description: 'Hộp đạn đầu bạc, nghe nói Người Chìm sợ lắm.', cost: 200 },
    { id: 'BUA_NGAI', name: 'Bùa ngải', tag: 'Một lá bùa', description: 'Lá bùa của ông thầy trên núi xuống. Hên xui.', cost: 130 },
    { id: 'MIN', name: 'Mìn hẹn giờ', tag: '+5 mìn giẫm', description: 'Năm trái mìn tự chế, gói kỹ trong giấy dầu.', cost: 100 },
    { id: 'DO_GAN', name: 'Đồ gắn súng', tag: 'Một món đồ gắn', description: 'Ống giảm thanh, lưỡi lê hay đèn pin, mở bao ra mới biết.', cost: 140 },
    { id: 'VANG', name: 'Thỏi vàng giả', tag: '+6 sắt, +3 dầu', description: 'Không phải vàng, mà đổi được cả mớ vật liệu.', cost: 90 },
  ];

  private offerBlackMarket() {
    const goods = [...Game.BLACK_GOODS].sort(() => Math.random() - 0.5).slice(0, 3);
    const cards = [
      ...goods.map((g) => ({ id: g.id, name: `${g.name} · $${g.cost}`, tag: g.tag, description: g.description, icon: '' })),
      { id: 'SKIP', name: 'Thôi, không mua', tag: 'Giữ tiền', description: 'Ghe chợ đen nhổ neo đi luôn.', icon: '' },
    ];
    this.state = GameState.PAUSED;
    this.input.clearAll();
    const title = document.getElementById('perkTitle');
    const card = title?.parentElement;
    const badge = card?.querySelector('.modal-badge');
    const sub = card?.querySelector('.modal-subtitle');
    const old = [title?.textContent, badge?.textContent, sub?.textContent];
    if (title) title.textContent = 'GHE CHỢ ĐEN';
    if (badge) badge.textContent = 'NỬA ĐÊM';
    if (sub) sub.textContent = `Người bán trùm khăn kín mặt, chỉ bán một món. Bạn có $${this.player.cash}:`;
    this.ui.openPerkDialog(cards as unknown as Parameters<UIController['openPerkDialog']>[0], (id) => {
      if (title) title.textContent = old[0] ?? '';
      if (badge) badge.textContent = old[1] ?? '';
      if (sub) sub.textContent = old[2] ?? '';
      this.state = GameState.PLAYING;
      const g = Game.BLACK_GOODS.find((x) => x.id === (id as unknown as string));
      const p = this.player;
      if (!g || !this.blackBoat) return;
      if (p.cash < g.cost) {
        this.particles.spawnFloatingText('Không đủ tiền, người bán lắc đầu', p.x, p.y - 60, '#ff9a7a', 12);
        return;
      }
      p.cash -= g.cost;
      this.blackBoat.bought = true;
      this.sound.playPickup();
      if (g.id === 'THUOC_TIEN') {
        p.maxHealth += 40;
        p.health += 40;
      } else if (g.id === 'DAN_BAC') p.modifiers.damageMult += 0.15;
      else if (g.id === 'BUA_NGAI') this.giveCharm('Ghe chợ đen');
      else if (g.id === 'MIN') p.landmines += 5;
      else if (g.id === 'DO_GAN') this.giveAttachment('Ghe chợ đen');
      else if (g.id === 'VANG') {
        this.village.res.SAT += 6;
        this.village.res.DAU += 3;
      }
      this.particles.spawnFloatingText(`Mua được ${g.name}`, p.x, p.y - 60, '#ffd070', 12);
    });
  }

  private drawBlackBoat(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
    const X = Math.round(x / 2) * 2;
    const Y = Math.round(y / 2) * 2 + Math.round(Math.sin(time * 1.4) * 2);
    const sw = Math.round(Math.sin(time * 2) * 2) > 0 ? 1 : 0;
    drawBlackBoatSprite(ctx, X, Y, sw);
  }

  private updateMilitia(dt: number) {
    const m = this.militia;
    const d = this.terrain.delta;
    if (!m || !d) return;
    m.cd -= dt;
    m.shotT = Math.max(0, m.shotT - dt);
    const p = this.player;
    // where he wants to be: beside you when hired, at his post otherwise
    const tx = m.hired ? p.x + 46 : m.postX;
    const ty = m.hired ? p.y + 18 : m.postY;
    const dx = tx - m.x;
    const dy = ty - m.y;
    const dd = Math.hypot(dx, dy);
    if (dd > 20) {
      const sp = Math.min(dd - 18, (m.hired ? 230 : 60) * dt);
      const step = this.stepDry(m.x, m.y, tx, ty, sp);
      if (step) {
        m.x = step.x;
        m.y = step.y;
      }
      if (Math.abs(dx) > 2) m.face = dx > 0 ? 1 : -1;
    }
    if (m.hired && dd > 700) {
      m.x = p.x + 46;
      m.y = p.y + 18;
    }
    if (!m.hired || !this.dayCycle.isNight) return;
    // the drowned crowding him wear him down; badly hurt, he limps home
    let near = 0;
    for (const z of this.zombieGrid.queryInto(m.x, m.y, 32, this.scratchTrap)) if (!z.isDead && z.emergeTimer <= 0) near++;
    if (near) {
      m.hp -= near * 6 * dt;
      if (m.hp <= 0) {
        m.hp = 1;
        m.hired = false;
        this.particles.spawnFloatingText('Anh Sáu bị thương, rút về làng!', m.x, m.y - 60, '#ff9a7a', 12);
        return;
      }
    }
    // shoot the nearest drowned in range
    if (m.cd > 0) return;
    let best: Zombie | null = null;
    let bd = 320;
    for (const z of this.zombieGrid.queryInto(m.x, m.y, 320, this.scratchTrap)) {
      if (z.isDead || z.untargetable || z.emergeTimer > 0) continue;
      const zd = Math.hypot(z.x - m.x, z.y - m.y);
      if (zd < bd) {
        bd = zd;
        best = z;
      }
    }
    if (!best) return;
    // Vong 10 — cai thien E: dem vui (don ca / dam cuoi) thi Anh Sau cung hung, ban manh va nhanh hon
    const cheer = this.cheerNight === this.nightNumber;
    m.cd = cheer ? 0.8 : 1.1;
    m.shotT = 0.12;
    m.face = best.x > m.x ? 1 : -1;
    const ang = Math.atan2(best.y - m.y, best.x - m.x);
    best.takeDamage(cheer ? 55 : 34, ang, 160);
    this.particles.spawnBeam(m.x + m.face * 14, m.y - 30, best.x, best.y - 24, '#ffe0a0', 2);
    this.sound.playRifle();
    if (best.isDead) this.onZombieKilled(best);
  }

  /** A villager in a khaki shirt and helmet with a rifle over the shoulder (or levelled when firing) */
  private drawMilitia(ctx: CanvasRenderingContext2D) {
    const m = this.militia!;
    drawMilitiaSprite(
      ctx,
      Math.round(m.x / 2) * 2,
      Math.round(m.y / 2) * 2,
      m.face,
      m.shotT > 0 || (m.hired && this.dayCycle.isNight),
      m.hp,
    );
  }

  /** Rebuild the shrunk land+water picture (cheap: two downscaled blits) */
  private buildMiniBase(w: number, h: number) {
    const d = this.terrain.delta;
    const floor = this.terrain.floorCache;
    if (!d || !floor) return;
    if (!this.miniBase) this.miniBase = document.createElement('canvas');
    const c = this.miniBase;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true;
    g.drawImage(floor, 0, 0, w, h);
    if (d.waterCanvas) g.drawImage(d.waterCanvas, 0, 0, w, h);
    // the houses as little roofs
    g.fillStyle = '#8a4632';
    for (const hs of d.houses) g.fillRect((hs.x / d.worldW) * w, (hs.y / d.worldH) * h, Math.max(2, (hs.w / d.worldW) * w), Math.max(2, (hs.h / d.worldH) * h));
  }

  /** Top-right corner map (M: big map in the middle of the screen) */
  private renderMiniMap(o: TextOverlay) {
    const d = this.terrain.delta;
    if (!d) return;
    this.miniT -= 1 / 60;
    o.draw((ctx, u) => {
      const big = this.bigMap;
      const W = Math.round(big ? Math.min(this.viewWidth * 0.7, u * 300) : u * 72);
      const Hm = Math.round((W * d.worldH) / d.worldW);
      const x0 = big ? Math.round(this.viewWidth / 2 - W / 2) : this.viewWidth - W - Math.round(u * 6);
      const y0 = big ? Math.round(this.viewHeight / 2 - Hm / 2) : Math.round(u * 26);
      if (!this.miniBase || this.miniT <= 0 || (big && this.miniBase.width < W)) {
        this.miniT = 5;
        this.buildMiniBase(big ? W : Math.max(W, 200), big ? Hm : Math.max(Hm, 150));
      }
      if (!this.miniBase) return;
      ctx.save();
      ctx.fillStyle = 'rgba(10, 8, 6, 0.75)';
      ctx.fillRect(x0 - 3, y0 - 3, W + 6, Hm + 6);
      ctx.globalAlpha = 0.95;
      ctx.drawImage(this.miniBase, x0, y0, W, Hm);
      ctx.globalAlpha = 1;
      const sx = W / d.worldW;
      const sy = Hm / d.worldH;
      const dot = (x: number, y: number, c: string, r: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(Math.round(x0 + x * sx - r / 2), Math.round(y0 + y * sy - r / 2), r, r);
      };
      const s = Math.max(2, Math.round(u * (big ? 1.6 : 1.2)));
      // the view rectangle
      const cam = this.camera;
      const tl = cam.screenToWorld(0, 0);
      const br = cam.screenToWorld(this.viewWidth, this.viewHeight);
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + tl.x * sx, y0 + tl.y * sy, (br.x - tl.x) * sx, (br.y - tl.y) * sy);
      if (this.dinh) dot(this.dinh.x, this.dinh.y, '#e8c050', s + 2);
      // Vong 17 — cai thien A: ban do hien them lao ngu phu o ben va thay lang ghe lang, khoi phai nho mo
      if (this.fisherman) dot(this.fisherman.x, this.fisherman.y, '#a8d8f0', s);
      if (this.healer) dot(this.healer.x, this.healer.y, '#7ac85a', s + 1);
      if (this.stranded) dot(this.stranded.x, this.stranded.y, '#5ad0ff', s + 2);
      if (this.turtle) dot(this.turtle.x, this.turtle.y, '#ffd040', s + 3);
      if (this.treasure) dot(this.treasure.x, this.treasure.y, '#ffd040', s + 2);
      if (this.blackBoat) dot(this.blackBoat.x, this.blackBoat.y, '#c8281e', s + 1);
      if (this.ghostBoat) dot(this.ghostBoat.x, this.ghostBoat.y, '#7aff9a', s + 2);
      if (this.hasBuffalo) dot(this.buffalo.x, this.buffalo.y, '#9a9aa2', s);
      for (const z of this.zombies) {
        if (z.isDead) continue;
        if (z.type === ZombieType.BOSS) dot(z.x, z.y, '#ff3020', s + 3);
        else dot(z.x, z.y, '#e85a4a', Math.max(1, s - 1));
      }
      const blink = Math.floor(performance.now() / 400) % 2 === 0;
      // Vong 18 — ban do hien cham vang cho Muc dang chi do chim (ban ngay, Muc chay toi trong 900)
      if (!this.dayCycle.isNight && this.sunkFound < 3) {
        const spot = this.sunkSpots.find((s2) => Math.hypot(s2.x - this.dog.x, s2.y - this.dog.y) < 900);
        if (spot) dot(spot.x, spot.y, blink ? '#ffd040' : '#fff0a0', s + 2);
      }
      if (this.rainbowFoot) dot(this.rainbowFoot.x, this.rainbowFoot.y, blink ? '#ffe080' : '#ff80c0', s + 3);
      // Vong 22 — cai thien C: ban do hien them ruong muoi, gio tam, con cat
      if (this.saltField) dot(this.saltField.x, this.saltField.y, '#f2f0e8', s);
      // Vong 23 — cai thien E: ban do hien them du du, bui chuoi, cay so dua, cay du, ghe thu mua rau
      if (this.papaya) dot(this.papaya.x, this.papaya.y, '#ffd23a', s);
      if (this.bananaBush) dot(this.bananaBush.x, this.bananaBush.y, '#4a9a3a', s);
      if (this.soDuaTree) dot(this.soDuaTree.x, this.soDuaTree.y, '#f0f0e0', s);
      if (this.swing) dot(this.swing.x, this.swing.y, '#e8b060', s);
      if (this.produceBoat) dot(this.produceBoat.x, this.produceBoat.y, '#3a9ad8', s);
      // Vong 24 — cai thien E: ban do hien them mia, trau cau, luong khoai, vung roi nuoc dem ram
      if (this.sugarcane) dot(this.sugarcane.x, this.sugarcane.y, '#7ac85a', s);
      if (this.betel) dot(this.betel.x, this.betel.y, '#e86a8a', s);
      if (this.sweetPotato) dot(this.sweetPotato.x, this.sweetPotato.y, '#c89050', s);
      if (this.turmeric) dot(this.turmeric.x, this.turmeric.y, '#e8a820', s);
      // Vong 25 — cai thien A: ban do hien them sau rieng, la dua, ot hiem, vu sua, day keo co
      if (this.durian) dot(this.durian.x, this.durian.y, '#d8b25a', s);
      if (this.pandan) dot(this.pandan.x, this.pandan.y, '#8ad88a', s);
      if (this.chili) dot(this.chili.x, this.chili.y, '#e83828', s);
      if (this.starApple) dot(this.starApple.x, this.starApple.y, '#b08ad8', s);
      if (this.tugRope) dot(this.tugRope.x, this.tugRope.y, '#e8b060', s);
      // Vong 26 — cai thien A: ban do hien them khe chua, ga choi, tu sac, ran nuoc, rau dang
      if (this.starfruit) dot(this.starfruit.x, this.starfruit.y, '#c8e85a', s);
      if (this.cockRing) dot(this.cockRing.x, this.cockRing.y, '#e83828', s);
      if (this.tuSac) dot(this.tuSac.x, this.tuSac.y, '#f08a20', s);
      if (this.bitterHerb) dot(this.bitterHerb.x, this.bitterHerb.y, '#3a7a4a', s);
      // Vong 27 — cai thien A: ban do hien them mit, la gai, coc, nhan, o an quan
      if (this.jackfruit) dot(this.jackfruit.x, this.jackfruit.y, '#e8c832', s);
      // Vong 28 — cai thien A: ban do hien them chom chom, sa, ca ngua, gac, bau
      if (this.rambutan) dot(this.rambutan.x, this.rambutan.y, '#e8503a', s);
      if (this.lemongrass) dot(this.lemongrass.x, this.lemongrass.y, '#8ad88a', s);
      if (this.crabHerb) dot(this.crabHerb.x, this.crabHerb.y, '#7ac85a', s);
      if (this.horseChess) dot(this.horseChess.x, this.horseChess.y, '#f08a20', s);
      if (this.gac) dot(this.gac.x, this.gac.y, '#f07030', s);
      if (this.gourd) dot(this.gourd.x, this.gourd.y, '#a8d878', s);
      if (this.ramie) dot(this.ramie.x, this.ramie.y, '#2a6a2a', s);
      if (this.hogPlum) dot(this.hogPlum.x, this.hogPlum.y, '#a8d85a', s);
      if (this.tamarind) dot(this.tamarind.x, this.tamarind.y, '#a85a2a', s);
      if (this.longan) dot(this.longan.x, this.longan.y, '#f0d060', s);
      if (this.oAnQuan) dot(this.oAnQuan.x, this.oAnQuan.y, '#e8a040', s);
      if (this.dayCycle.isNight) for (const q of this.snakes) dot(q.x, q.y, blink ? '#7ae85a' : '#c8f0a0', s);
      if (this.mirrorSpot && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.puppetNight === this.nightNumber) dot(this.mirrorSpot.x, this.mirrorSpot.y, blink ? '#c08aff' : '#e8d8ff', s + 1);
      if (this.silkBasket) dot(this.silkBasket.x, this.silkBasket.y, '#f0a0c0', s);
      for (const spt of this.sandbarSpots) dot(spt.x, spt.y, blink ? '#ffd27a' : '#fff0a0', s + 1);
      if (this.turtleNest) dot(this.turtleNest.x, this.turtleNest.y, '#c8a070', s + 1);
      if (this.locusts) dot(this.locusts.x, this.locusts.y, blink ? '#e8d070' : '#6a6a2a', s + 3);
      for (const m of this.marks) {
        dot(m.x, m.y, '#1a0a08', s + 4);
        dot(m.x, m.y, blink ? '#ff6a5a' : '#ffd0c0', s + 2);
      }
      dot(this.dog.x, this.dog.y, '#e8b060', s);
      dot(this.player.x, this.player.y, '#ffffff', s + 2);
      ctx.restore();
    });
    if (this.bigMap) o.text('BẢN ĐỒ · M để đóng', this.viewWidth / 2, Math.round(this.viewHeight / 2 + (Math.min(this.viewWidth * 0.7, o.unit * 300) * d.worldH) / d.worldW / 2 + o.unit * 8), '#f0e0c0', 7);
    // Vong 19 — cai thien C: ban do lon hien ten khu vuc, khoi mo duong
    if (this.bigMap) {
      const W = Math.round(Math.min(this.viewWidth * 0.7, o.unit * 300));
      const Hm = Math.round((W * d.worldH) / d.worldW);
      const x0 = Math.round(this.viewWidth / 2 - W / 2);
      const y0 = Math.round(this.viewHeight / 2 - Hm / 2);
      const sx = W / d.worldW;
      const sy = Hm / d.worldH;
      const label = (x: number, y: number, text: string) => {
        o.text(text, Math.round(x0 + x * sx), Math.round(y0 + y * sy - o.unit * 5), '#ffe9b0', 6);
      };
      label(d.village.x, d.village.y, 'LÀNG');
      const pier = d.layout.boardwalks[0];
      if (pier) label(pier.x + pier.w / 2, pier.y + pier.h / 2, 'BẾN');
      if (this.dinh) label(this.dinh.x, this.dinh.y, 'ĐÌNH');
      if (this.temple) label(this.temple.x, this.temple.y, 'ĐỀN');
    }
  }

  private updateTower(dt: number) {
    const t = this.onTower;
    const p = this.player;
    if (!t) return;
    if (!this.village.traps.includes(t) || p.isDead) {
      this.leaveTower(true);
      return;
    }
    // pinned up top, out of reach
    p.x = t.x;
    p.y = t.y;
    p.ghostT = Math.max(p.ghostT, 0.1);
    // drowned at the foot hack at the legs
    let n = 0;
    for (const z of this.zombieGrid.queryInto(t.x, t.y, 40, this.scratchTrap)) if (!z.isDead && z.emergeTimer <= 0) n++;
    if (n) {
      t.life -= n * dt;
      t.timer = 0.2;
      if (t.life <= 0) {
        this.village.traps.splice(this.village.traps.indexOf(t), 1);
        this.leaveTower(true);
      }
    }
  }

  private leaveTower(fell: boolean) {
    const p = this.player;
    this.onTower = null;
    p.perch = 0;
    p.y += 30;
    if (fell) {
      if (!p.isDead) p.takeDamage(15);
      this.addShake(6, 0.4);
      this.particles.spawnFloatingText('Chòi sập! Té cái rầm', p.x, p.y - 60, '#ff9a7a', 12);
    }
  }

  /** A round stone well with a bamboo sweep pole and a bucket */
  private drawWell(ctx: CanvasRenderingContext2D) {
    const w = this.well!;
    VP.drawWell(ctx, w.x, w.y, this.wellCovered, w.cd > 57);
    VP.drawMedCabinet(ctx, w.x, w.y + 56);
  }


  /** Beat the wooden alarm drum: doors get braced, the guard posts fire twice as fast, fear lifts */
  private ringAlarm() {
    const p = this.player;
    if (this.alarmNight === this.nightNumber) {
      this.particles.spawnFloatingText('Mõ đã gõ đêm nay rồi', p.x, p.y - 60, '#c8b890', 11);
      return;
    }
    this.alarmNight = this.nightNumber;
    this.alarmT = 20;
    for (const d of this.doors) d.hp = Math.min(20, d.hp + 10);
    for (const t of this.terrain.turrets) t.fireRate *= 2;
    // Vong 17 — cai thien E: vong song mo dinh lan ra
    if (this.dinh) this.particles.spawnSplash(this.dinh.x, this.dinh.y, 700);
    this.fear = Math.max(0, this.fear - 25);
    if (this.moonShadow && !this.moonShadow.isDead && !this.moonShadowLured) {
      this.moonShadowLured = true;
      this.ui.showEventBanner('🌕 Tiếng mõ dội xa — bóng trăng khổng lồ khựng lại, rồi quay lưng trôi ra khỏi làng...', 5000);
    }
    for (let i = 0; i < 3; i++) setTimeout(() => this.sound.playBell(), i * 260);
    this.ui.showEventBanner('🥁 Cốc! Cốc! Cốc! Mõ đình báo động: nhà nhà chèn cửa, chòi gác bắn dồn dập!', 4500);
  }

  /** Bão lớn: gõ mõ ở đình ban ngày thì dân làng đang ngoài đồng chạy vào đình trú bão */
  private gatherStormShelter() {
    if (!this.dinh) return;
    this.stormSheltered = true;
    let n = 0;
    for (const v of this.people) {
      if (v.state !== 'OUT') continue;
      v.x = this.dinh.x + (Math.random() - 0.5) * 120;
      v.y = this.dinh.y + 20 + Math.random() * 40;
      n++;
    }
    for (let i = 0; i < 3; i++) setTimeout(() => this.sound.playBell(), i * 260);
    this.fear = Math.max(0, this.fear - 15);
    this.ui.showEventBanner(`🥁 Cốc! Cốc! Cốc! Mõ đình vang lên, ${n} bà con đang ngoài đồng chạy vô đình trú bão. Chiều nay bão tới thì ở trong đình là an toàn nhất.`, 5500);
  }

  private makeOffering() {
    const p = this.player;
    const next = this.nightNumber + 1;
    if (this.offeredNight === next) {
      this.particles.spawnFloatingText('Mâm đã bày cho đêm nay rồi', p.x, p.y - 60, '#c8b890', 11);
      return;
    }
    const k = this.pantry;
    const food = k.CA + k.GAO + k.TRUNG;
    if (food < 2 || p.cash < 10) {
      this.particles.spawnFloatingText('Bày mâm cần 2 món trong bếp và $10 tiền vàng mã', p.x, p.y - 60, '#f87171', 11);
      return;
    }
    for (let n = 0; n < 2; n++) {
      if (k.GAO > 0) k.GAO--;
      else if (k.CA > 0) k.CA--;
      else k.TRUNG--;
    }
    p.cash -= 10;
    this.offeredNight = next;
    this.sound.playBell();
    this.ui.showEventBanner('🕯 Bày mâm cúng cô hồn: cháo trắng, gạo muối, nhang đèn, vàng mã. Đêm nay chắc bớt đứa mò lên.', 4500);
  }

  /** A little red-roofed shrine with the round-bellied earth god inside, laughing */
  /** A fig tree: a short gnarled trunk, a broad crown, figs clustered on the trunk (ripe ones reddish) */
  /** Where the two night watchmen are: walking opposite ways round the village */
  private patrolPos(): { x: number; y: number }[] {
    const d = this.terrain.delta;
    if (!d || !this.dayCycle.isNight) return [];
    const v = d.village;
    return [0, 1].map((k) => {
      const a = this.runClock * 0.12 * (k ? -1 : 1) + k * Math.PI;
      return { x: v.x + Math.cos(a) * 320, y: v.y + Math.sin(a) * 230 };
    });
  }

  private patrolLights(): { x: number; y: number }[] {
    const extra = this.dinh && this.dinhLv >= 2 && this.dayCycle.isNight ? [{ x: this.dinh.x, y: this.dinh.y - 20 }] : [];
    return [...extra, ...this.patrolPos().map((p) => ({ x: p.x + 8, y: p.y - 34 }))];
  }

  private drawFig(ctx: CanvasRenderingContext2D, f: { x: number; y: number; day: number }) {
    VP.drawFigTree(ctx, f.x, f.y, f.day !== this.nightNumber && !this.dayCycle.isNight, Math.floor(f.x));
  }


  private drawOngDia(ctx: CanvasRenderingContext2D) {
    VP.drawOngDia(ctx, this.ongDia!.x, this.ongDia!.y, this.lucky, this.runClock);
  }


  private drawAltar(ctx: CanvasRenderingContext2D) {
    const set = this.offeredNight === this.nightNumber + 1 || (this.dayCycle.isNight && this.offeredNight === this.nightNumber);
    VP.drawAltar(ctx, this.altar!.x, this.altar!.y, set, this.runClock);
  }


  /** Wading deep at night, buffalo leeches latch on and drink; on dry land they let go one by one */
  /** A few drowned lie in the bank shallows near the village paths, waiting */
  /** Teach the controls as they become useful, once each, a few seconds apart */
  /** Near two or more villagers working the fields by day, they sing call and answer; it cools and calms you */
  /** After a flood night, a family is cut off on a low hummock out in the water */
  /** A village wedding: the procession comes in from the pier, a feast for all, and the couple settles here */
  /** A wooden stage under a red cloth with two masked players, banner flags on their backs, swinging */
  private drawStage(ctx: CanvasRenderingContext2D) {
    const st = this.stage!;
    const sw = Math.round(Math.sin(this.runClock * 3)) * 4;
    drawStageSprite(ctx, Math.round(st.x / 2) * 2, Math.round(st.y / 2) * 2, sw);
  }

  private startWedding() {
    const d = this.terrain.delta;
    if (!d) return;
    const v = d.village;
    const pier = d.pois.find((p) => p.kind === 'GAUGE') ?? { x: v.x + 500, y: v.y + 200 };
    this.procession = { t: 0, x0: pier.x, y0: pier.y, x1: v.x, y1: v.y + 30 };
    this.eat(50);
    this.player.cash += 30;
    this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
    if (this.doors.length) {
      const hi = Math.floor(Math.random() * this.doors.length);
      for (let k = 0; k < 2; k++) this.people.push(newVillager(hi, this.doors[hi], (['FARM', 'SQUARE'] as Job[])[k], this.drySpotNear(v.x + (Math.random() - 0.5) * 160, v.y + 50 + Math.random() * 60, this.doors[hi].x, this.doors[hi].y)));
    }
    this.sound.playAchievement();
    this.ui.showEventBanner('💍 Hôm nay làng có đám cưới! Rước dâu bằng ghe về, cả xóm ăn cỗ, bạn được lì xì $30. Đôi vợ chồng mới về ở luôn trong làng.', 6500);
  }

  private strandFamily() {
    const d = this.terrain.delta;
    if (!d) return;
    for (let k = 0; k < 4000; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 600 + Math.random() * 900;
      const x = d.village.x + Math.cos(a) * r;
      const y = d.village.y + Math.sin(a) * r * 0.8;
      if (x < 150 || y < 150 || x > d.worldW - 150 || y > d.worldH - 150) continue;
      if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) > 0.56) continue;
      // water on at least two sides: really cut off
      let wet = 0;
      for (const [dx, dy] of [[90, 0], [-90, 0], [0, 70], [0, -70]]) if (d.depthAt(x + dx, y + dy) > 0.03) wet++;
      if (wet < 2) continue;
      this.stranded = { x, y };
      this.ui.showEventBanner('🆘 Có gia đình bị nước vây trên gò, đang vẫy kêu cứu! Tới trước khi trời tối (mũi tên xanh chỉ hướng).', 6000);
      return;
    }
  }

  private updateWorkSong(dt: number) {
    if (this.dayCycle.isNight || !this.terrain.delta) return;
    const p = this.player;
    const singers = this.people.filter((v) => v.state === 'OUT' && v.act === 'WORK' && Math.hypot(v.x - p.x, v.y - p.y) < 170);
    if (singers.length < 2) return;
    this.heat = Math.max(0, this.heat - 2 * dt);
    this.fear = Math.max(0, this.fear - 2 * dt);
    this.hoT -= dt;
    if (this.hoT > 0) return;
    this.hoT = 0.42;
    // a slow pentatonic phrase, four notes then a rest, alternating singers
    const phrase = [0, 2, 4, 3, -1, 4, 5, 3, 2, -1, 1, 2, 0, -1, -1, -1];
    const n = phrase[this.hoStep % phrase.length];
    this.hoStep++;
    if (n >= 0) this.sound.playZither(n + 2);
    if (this.hoStep % 16 === 1) {
      const lines = ['Hò ơ... ví dầu cầu ván đóng đinh...', 'Hò ơ... ruộng sâu trâu nái không bằng con gái đầu lòng...', 'Hò ơ... gió đưa cây cải về trời...', 'Hò ơ... chiều chiều ra đứng bờ sông...'];
      const v = singers[Math.floor(this.hoStep / 16) % singers.length];
      this.particles.spawnFloatingText('♪ ' + lines[Math.floor(this.hoStep / 16) % lines.length], v.x, v.y - 70, '#f8ecd0', 10);
    }
  }

  private updateTips(dt: number) {
    this.tipT -= dt;
    if (this.tipT > 0 || !this.terrain.delta) return;
    const seen = this.meta.data.seenTips;
    const p = this.player;
    const night = this.dayCycle.isNight;
    const tips: [string, boolean, string, string][] = [
      ['move', true, 'Đi lại', 'WASD để đi, chuột để ngắm, chuột trái bắn, Space lướt né. Chuột phải là đồ cận chiến, chém không gây tiếng động.'],
      ['hook', true, 'Lao móc (Z)', 'Bấm Z ném lao móc: kéo Người Chìm lại gần mình, hoặc kéo bạn tới chỗ con to. Hồi 3 giây, dùng khéo thì cứu được cả chuyến.'],
      ['interact', !night, 'Bấm E', 'Đứng gần thứ gì có khung chữ thì bấm E: vuốt ve Mực, gặt lúa, múc giếng, xem quẻ, nói chuyện...'],
      ['build', this.village.res.TRE >= 3, 'Dựng làng (C)', 'Bấm C mở chế độ dựng: rào tre, tường đất, bẫy, đèn, chòi canh... Lăn chuột chọn, chuột trái đặt.'],
      ['bag', p.cash >= 60, 'Túi đồ (B)', 'Bấm B mở túi đồ: mua súng, nâng chỉ số súng, đồ cận chiến, đồ nghề, xem vật liệu và nhân vật.'],
      ['map', true, 'Bản đồ (M)', 'Bản đồ nhỏ ở góc phải trên. Bấm M để mở bản đồ lớn.'],
      ['night', night, 'Đêm xuống', 'Người Chìm lên theo con nước. Đứng gần đèn, lửa cho đỡ sợ. Mũi tên đỏ ở mép màn hình chỉ hướng bầy mới lên bờ.'],
      ['skills', !!this.character && this.character.skillPoints > 0, 'Kỹ năng (J K L)', 'Có điểm kỹ năng: bấm B, tab Nhân vật để học. Kỹ năng chủ động bấm J, K, L.'],
      ['dog', true, 'Mực (Y)', 'Bấm Y để bảo Mực ngồi giữ một chỗ, bấm lại để gọi về. Cho Mực ăn cá cho thân, nó cắn mạnh hơn.'],
    ];
    for (const [id, when, title, text] of tips) {
      if (!when || seen.includes(id)) continue;
      seen.push(id);
      this.meta.save();
      this.ui.showNoteCard(title, text, true, seen.length, tips.length, 'Mẹo');
      // Mấy mẹo đầu hiện nhanh, 12 s một cái, để người mới nắm hết trong phút đầu; sau đó thưa ra 25 s
      this.tipT = seen.length <= 5 ? 12 : 25;
      return;
    }
    this.tipT = 10;
  }

  private updateClamsAndBombs(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    // clam beds bubble up on the bared mud flats while the tide is out
    this.clamT -= dt;
    if (this.clamT <= 0) {
      this.clamT = 6;
      this.clams = this.clams.filter((c) => d.depthAt(c.x, c.y) <= 0.005);
      if (!this.dayCycle.isNight && d.tide < 0.45 && this.clams.length < 8) {
        const p = this.player;
        for (let k = 0; k < 200; k++) {
          const x = p.x + (Math.random() - 0.5) * 1400;
          const y = p.y + (Math.random() - 0.5) * 1000;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) > 0.48) continue;
          this.clams.push({ x, y });
          break;
        }
      }
    }
    // a bullet that strikes an old bomb sets it off
    for (const b of this.bombs) {
      for (const bl of this.bullets) {
        if (bl.isDead || Math.hypot(bl.x - b.x, bl.y - b.y) > 22) continue;
        bl.isDead = true;
        b.x = -99999;
        this.sound.playExplosion();
        this.addShake(10, 0.7);
        this.chemistry.igniteAt(bl.x, bl.y, 60, 4);
        const bx = bl.x;
        const by = bl.y;
        for (const z of this.zombieGrid.queryInto(bx, by, 220, this.scratchTrap)) {
          if (z.isDead) continue;
          z.takeDamage(z.type === ZombieType.BOSS ? 250 : 400, Math.atan2(z.y - by, z.x - bx), 500);
          if (z.isDead) this.onZombieKilled(z);
        }
        const p = this.player;
        if (Math.hypot(p.x - bx, p.y - by) < 200 && !p.isDead && p.takeDamage(40)) this.lastHitBy = 'bom cũ';
        this.particles.spawnFloatingText('BÙM! Bom cũ nổ tung', bx, by - 60, '#ff8040', 14);
        break;
      }
    }
    this.bombs = this.bombs.filter((b) => b.x > -9999);
  }

  private updateSparrows(dt: number) {
    const sp = this.sparrows;
    if (sp) {
      if (sp.fly > 0) {
        sp.fly -= dt;
        if (sp.fly <= 0) this.sparrows = null;
        return;
      }
      sp.t -= dt;
      const pd = sp.pd;
      if (Math.hypot(pd.x + pd.w / 2 - this.player.x, pd.y + pd.h / 2 - this.player.y) < Math.max(pd.w, pd.h) * 0.6 + 40) {
        sp.fly = 1.5;
        this.particles.spawnFloatingText('Xùy xùy! Chim bay tán loạn', this.player.x, this.player.y - 60, '#e8dcc0', 11);
        return;
      }
      if (sp.t <= 0) {
        pd.pecked = true;
        sp.fly = 1.5;
        this.particles.spawnFloatingText('Chim sẻ ăn sạch hạt chín trên một ô ruộng!', this.player.x, this.player.y - 70, '#f0a080', 11);
      }
      return;
    }
    if (this.dayCycle.isNight || this.nightNumber < 2) return;
    this.sparrowT -= dt;
    if (this.sparrowT > 0) return;
    this.sparrowT = 45 + Math.random() * 40;
    const open = this.paddies.filter((p) => !p.burnt && !p.harvested && !p.pecked);
    if (!open.length) return;
    this.sparrows = { pd: open[Math.floor(Math.random() * open.length)], t: 25, fly: 0 };
    this.particles.spawnFloatingText('Bầy chim sẻ sà xuống ruộng lúa chín! Ra đuổi lẹ', this.player.x, this.player.y - 70, '#f0d8a0', 11);
    // Vong 25 — cai thien E: Muc sua bao bay chim se sa xuong ruong + banner nhac duoi, keo mat lua ma khong de y
    this.dog.barked = 'Gâu gâu! Chim sẻ sà xuống ruộng lúa — ra đuổi lẹ kẻo mất lúa!';
    this.ui.showEventBanner('🐦 Bầy chim sẻ sà xuống ruộng lúa chín! Mực sủa báo — chạy ra đuổi lẹ kẻo chúng ăn sạch hạt.', 5000);
  }

  private updateShoal(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    if (this.shoal) {
      this.shoal.t -= dt;
      if (this.shoal.t <= 0 || this.dayCycle.isNight) this.shoal = null;
      return;
    }
    if (this.dayCycle.isNight) return;
    this.shoalT -= dt;
    if (this.shoalT > 0) return;
    this.shoalT = 60 + Math.random() * 60;
    const p = this.player;
    for (let k = 0; k < 600; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 200 + Math.random() * 900;
      const x = p.x + Math.cos(a) * r;
      const y = p.y + Math.sin(a) * r * 0.7;
      const dep = d.depthAt(x, y);
      if (dep < 0.04 || dep > 0.2) continue;
      this.shoal = { x, y, t: 28 };
      this.particles.spawnFloatingText('Có đàn cá nổi gần bờ! Ra quăng lưới (E)', p.x, p.y - 70, '#a8d8f0', 11);
      return;
    }
  }

  private placeLurkers() {
    const d = this.terrain.delta;
    if (!d) return;
    const n = Math.min(8, 2 + this.nightNumber);
    for (let k = 0; k < 4000 && this.lurkers.length < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 300 + Math.random() * 1200;
      const x = d.village.x + Math.cos(a) * r;
      const y = d.village.y + Math.sin(a) * r * 0.8;
      const dep = d.depthAt(x, y);
      if (dep < 0.03 || dep > 0.1) continue;
      if (this.lurkers.some((l) => Math.hypot(l.x - x, l.y - y) < 250)) continue;
      this.lurkers.push({ x, y, s: Math.random() * 10 });
    }
  }

  private updateLeeches(dt: number) {
    const p = this.player;
    if (p.isDead) return;
    const deep = p.wadeDepth > 6 && !p.inSkiff;
    if (deep && this.dayCycle.isNight) {
      this.dryT = 0;
      this.leechT -= dt;
      if (this.leechT <= 0) {
        this.leechT = 2.5;
        if (Math.random() < 0.4 && this.leeches < 5) {
          this.leeches++;
          this.particles.spawnFloatingText('Đỉa trâu bám vô chân!', p.x, p.y - 50, '#c86a6a', 11);
        }
      }
    } else if (this.leeches > 0 && !deep) {
      this.dryT += dt;
      if (this.dryT > 3) {
        this.dryT = 0;
        this.leeches--;
        this.particles.spawnFloatingText('Gỡ được một con đỉa', p.x, p.y - 50, '#c8b8a0', 10);
      }
    }
    if (this.leeches > 0) {
      p.health = Math.max(1, p.health - this.leeches * 0.8 * dt);
      // a torch close by makes them drop at once
      if (this.torches.near(p.x, p.y, 60)) this.leeches = 0;
    }
  }

  private updateRats(dt: number) {
    const d = this.terrain.delta;
    if (!d) return;
    // Vong 12 — dot rom hun chuot dong: chuot dong chay tron khoi dong rom dang chay, 25 s thi chui mat
    for (let i = this.fieldRats.length - 1; i >= 0; i--) {
      const r = this.fieldRats[i];
      r.t -= dt;
      if (r.t <= 0) {
        this.fieldRats.splice(i, 1);
        continue;
      }
      const dx = r.x - this.player.x;
      const dy = r.y - this.player.y;
      const dd = Math.hypot(dx, dy) || 1;
      const sp = 120;
      r.x += (dx / dd) * sp * dt + Math.sin(r.t * 14) * 14 * dt;
      r.y += (dy / dd) * sp * dt * 0.7;
      if (Math.abs(dx) > 2) r.face = dx > 0 ? 1 : -1;
    }
    const home = d.village;
    const p = this.player;
    const night = this.dayCycle.isNight;
    // field rats creep in after dark while there is food to steal
    this.ratT -= dt;
    if (night && this.ratT <= 0 && this.rats.length < 6 && this.pantry.GAO + this.pantry.CA > 0) {
      this.ratT = 18 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      for (let k = 0; k < 3; k++) this.rats.push({ x: home.x + Math.cos(a) * 520 + k * 8, y: home.y + Math.sin(a) * 400, t: Math.random() * 5, fed: false });
    }
    if (!night) this.rats = [];
    for (const r of this.rats) {
      r.t += dt;
      const tx = r.fed ? home.x + (r.x - home.x) * 4 : home.x + Math.sin(r.t) * 20;
      const ty = r.fed ? home.y + (r.y - home.y) * 4 : home.y + 20;
      const dx = tx - r.x;
      const dy = ty - r.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 3) {
        r.x += (dx / dd) * Math.min(dd, 95 * dt) + Math.sin(r.t * 14) * 12 * dt;
        r.y += (dy / dd) * Math.min(dd, 95 * dt);
      }
      if (!r.fed && Math.hypot(home.x - r.x, home.y + 20 - r.y) < 26) {
        r.fed = true;
        if (this.pantry.GAO > 0) this.pantry.GAO--;
        else if (this.pantry.CA > 0) this.pantry.CA--;
        this.particles.spawnFloatingText('Chuột gặm mất đồ trong bếp!', r.x, r.y - 30, '#c8b8a0', 10);
      }
      // stamp on one
      if (Math.hypot(p.x - r.x, p.y - r.y) < 16) {
        r.t = -1;
        this.particles.spawnFloatingText('Chít!', r.x, r.y - 20, '#e8dcc0', 10);
      }
    }
    this.rats = this.rats.filter((r) => r.t >= 0 && (!r.fed || Math.hypot(r.x - home.x, r.y - home.y) < 600));
    // the cat: dozes by its basket by day, hunts by night
    const basket = this.village.traps.find((t) => t.kind === 'MEO');
    if (basket && !this.cat) this.cat = { x: basket.x, y: basket.y, t: 0, face: 1, pounce: 0 };
    if (!basket) this.cat = null;
    const c = this.cat;
    if (!c || !basket) return;
    c.t += dt;
    c.pounce = Math.max(0, c.pounce - dt);
    let prey: { x: number; y: number; t: number } | null = null;
    let pd = 420;
    for (const r of this.rats) {
      const rd = Math.hypot(r.x - c.x, r.y - c.y);
      if (rd < pd) {
        pd = rd;
        prey = r;
      }
    }
    // Vong 12 — cai thien B: meo cung vo chuot dong chay ra tu dong rom (chuot bi vo thi mat $5, nhanh tay hon meo thi duoc)
    for (const r of this.fieldRats) {
      const rd = Math.hypot(r.x - c.x, r.y - c.y);
      if (rd < pd) {
        pd = rd;
        prey = r;
      }
    }
    const tx = prey ? prey.x : basket.x + 12;
    const ty = prey ? prey.y : basket.y + 4;
    const dx = tx - c.x;
    const dy = ty - c.y;
    const dd = Math.hypot(dx, dy);
    if (dd > 3) {
      const sp = (prey ? 190 : 50) * dt;
      c.x += (dx / dd) * Math.min(dd, sp);
      c.y += (dy / dd) * Math.min(dd, sp);
      if (Math.abs(dx) > 1) c.face = dx > 0 ? 1 : -1;
    }
    if (prey && pd < 12) {
      prey.t = -1;
      c.pounce = 0.4;
      this.particles.spawnFloatingText('Meo! Mèo vồ được chuột', c.x, c.y - 24, '#f0d8a0', 10);
    }
  }

  private drawRatsAndCat(ctx: CanvasRenderingContext2D) {
    const vx = this.terrain.delta?.village.x ?? this.player.x;
    for (const r of this.fieldRats) {
      if (!this.camera.isVisible(r.x, r.y, 20)) continue;
      CS.drawRat(ctx, r.x, r.y, r.face, false, Math.floor(r.t * 10) % 2);
    }
    for (const r of this.rats) {
      if (!this.camera.isVisible(r.x, r.y, 20)) continue;
      const toward = vx > r.x ? 1 : -1;
      CS.drawRat(ctx, r.x, r.y, r.fed ? -toward : toward, r.fed, Math.floor(r.t * 10) % 2);
    }
    const c = this.cat;
    if (!c || !this.camera.isVisible(c.x, c.y, 30)) return;
    const asleep = !this.dayCycle.isNight && c.pounce <= 0;
    CS.drawCat(ctx, c.x, c.y, c.face, asleep, Math.floor(c.t * 10) % 2, Math.round(Math.sin(c.t * 4)));
  }

  private spawnMaXo() {
    const d = this.terrain.delta;
    if (!d) return;
    const n = this.nightNumber >= 5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 400; k++) {
        const a = Math.random() * Math.PI * 2;
        const x = d.village.x + Math.cos(a) * 900;
        const y = d.village.y + Math.sin(a) * 700;
        if (d.depthAt(x, y) > 0.05) continue;
        this.maXo.push({ x, y, hp: 40, loot: null, t: 0, hurt: 0, ex: x, ey: y });
        break;
      }
    }
    if (this.maXo.length) this.particles.spawnFloatingText('Nghe sột soạt... có ma xó mò vô làng!', this.player.x, this.player.y - 80, '#c8b8e8', 12);
  }

  private updateMaXo(dt: number) {
    const d = this.terrain.delta;
    if (!d || !this.maXo.length) return;
    const home = d.village;
    for (const m of this.maXo) {
      m.t += dt;
      m.hurt = Math.max(0, m.hurt - dt);
      // to the village fire to rob it, then away to where it came from
      const tx = m.loot ? m.ex : home.x;
      const ty = m.loot ? m.ey : home.y;
      const dx = tx - m.x;
      const dy = ty - m.y;
      const dd = Math.hypot(dx, dy);
      const sp = (m.loot ? 150 : 120) * dt;
      if (dd > 4) {
        m.x += (dx / dd) * Math.min(sp, dd) + Math.sin(m.t * 9) * 30 * dt;
        m.y += (dy / dd) * Math.min(sp, dd);
      }
      if (!m.loot && dd < 30) {
        // steal what it can find
        const pick = this.pantry.CA > 0 ? 'CA' : this.pantry.GAO > 0 ? 'GAO' : this.pantry.TRUNG > 0 ? 'TRUNG' : this.player.cash >= 20 ? 'CASH' : null;
        if (pick === 'CASH') this.player.cash -= 20;
        else if (pick) this.pantry[pick as 'CA' | 'GAO' | 'TRUNG']--;
        m.loot = pick ?? 'NONE';
        const name: Record<string, string> = { CA: 'một con cá', GAO: 'một bao gạo', TRUNG: 'một quả trứng', CASH: '$20', NONE: 'không được gì' };
        this.particles.spawnFloatingText(`Ma xó lấy mất ${name[m.loot]}!`, m.x, m.y - 40, '#c8b8e8', 12);
      }
      if (m.loot && dd < 10) m.hp = -999; // got away
      // bullets
      for (const b of this.bullets) {
        if (b.isDead || Math.hypot(b.x - m.x, b.y - (m.y - 16)) > 20) continue;
        b.isDead = true;
        m.hp -= b.damage;
        m.hurt = 0.08;
      }
    }
    for (const m of this.maXo) {
      if (m.hp > 0 || m.hp === -999) continue;
      // shot down: whatever it carried falls back, and a little something of its own
      if (m.loot && m.loot !== 'NONE') {
        if (m.loot === 'CASH') this.player.cash += 20;
        else this.pantry[m.loot as 'CA' | 'GAO' | 'TRUNG']++;
      }
      this.player.cash += 15;
      this.particles.spawnFloatingText('Bắn trúng ma xó! Đồ rơi lại, +$15', m.x, m.y - 40, '#e8dcc0', 12);
      this.wildlife.splash(m.x, m.y, false);
    }
    this.maXo = this.maXo.filter((m) => m.hp > 0);
  }

  /** A little dark imp with big pale eyes, a sack over its shoulder once it has stolen */
  private drawMaXo(ctx: CanvasRenderingContext2D) {
    for (const m of this.maXo) {
      if (this.camera.isVisible(m.x, m.y, 40)) SP.drawMaXo(ctx, m.x, m.y, m.t, m.hurt > 0, !!m.loot && m.loot !== 'NONE');
    }
  }

  private nearBanana(): boolean {
    const d = this.terrain.delta;
    if (!d) return false;
    const p = this.player;
    return d.palms.some((t) => t.kind === 'BANANA' && Math.hypot(t.x - p.x, t.y - p.y) < 60);
  }

  private shootNest() {
    const m = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    for (const n of this.hornetNests) {
      if (n.state !== 'HANG') continue;
      if (Math.abs(m.x - n.x) > 20 || Math.abs(m.y - (n.y - n.h + 16)) > 26) continue;
      if (Math.hypot(n.x - this.player.x, n.y - this.player.y) > 520) return;
      this.dropNest(n);
      return;
    }
  }

  private dropNest(n: WaspNest) {
    n.state = 'DOWN';
    this.swarms.push({ x: n.x, y: n.y, t: 0, tx: n.x, ty: n.y, nest: n });
    this.sound.playBuzz();
    this.particles.spawnFloatingText('Ong vò vẽ vỡ tổ!', n.x, n.y - 60, '#f0c040', 13);
  }

  /** Swarms chase whatever is nearest; they sting the drowned to a crawl and you just the same */
  private updateHornets(dt: number) {
    if (!this.swarms.length) return;
    const p = this.player;
    const d = this.terrain.delta;
    this.stingT -= dt;
    for (const s of this.swarms) {
      s.t += dt;
      // pick the nearest: you (unless you are under water) or a drowned
      let best = Infinity;
      let tx = s.nest.x;
      let ty = s.nest.y;
      const pd = Math.hypot(p.x - s.x, p.y - s.y);
      const ducked = !!d && d.depthAt(p.x, p.y) > 0.12;
      if (!p.isDead && !ducked && pd < 340) {
        best = pd;
        tx = p.x;
        ty = p.y;
      }
      for (const z of this.zombieGrid.queryInto(s.x, s.y, 340, this.scratchTrap)) {
        if (z.isDead || z.untargetable) continue;
        const zd = Math.hypot(z.x - s.x, z.y - s.y);
        if (zd < best) {
          best = zd;
          tx = z.x;
          ty = z.y;
        }
      }
      const dx = tx - s.x;
      const dy = ty - s.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 4) {
        s.x += (dx / dd) * Math.min(dd, 165 * dt) + (Math.random() - 0.5) * 40 * dt;
        s.y += (dy / dd) * Math.min(dd, 165 * dt) + (Math.random() - 0.5) * 40 * dt;
      }
      // stings
      for (const z of this.zombieGrid.queryInto(s.x, s.y, 46, this.scratchTrap)) {
        if (z.isDead || z.untargetable) continue;
        z.trapSlow = Math.max(z.trapSlow, 0.4);
        z.takeDamage(14 * dt);
        if (z.isDead) this.onZombieKilled(z);
      }
      if (pd < 46 && !ducked && !p.isDead && this.stingT <= 0) {
        this.stingT = 0.5;
        if (p.takeDamage(3)) this.lastHitBy = 'ong vò vẽ';
        this.fear = Math.min(100, this.fear + 3);
        if (Math.random() < 0.3) this.particles.spawnFloatingText('Ui da!', p.x, p.y - 50, '#f0c040', 10);
      }
      if (Math.floor(s.t * 1.5) !== Math.floor((s.t - dt) * 1.5) && pd < 500) this.sound.playBuzz();
      // smoke from a torch drives them off
      if (this.torches.near(s.x, s.y, 90)) {
        s.t = 99;
        this.particles.spawnFloatingText('Khói xua ong tan', s.x, s.y - 40, '#c8c0b0', 11);
      }
    }
    this.swarms = this.swarms.filter((s) => s.t < 16);
  }

  private shootPalm() {
    const d = this.terrain.delta;
    if (!d) return;
    const m = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    for (let i = 0; i < d.palms.length; i++) {
      const p = d.palms[i];
      if (p.kind !== 'PALM') continue;
      const shape = palmShape(i + 1);
      if (Math.abs(m.x - (p.x + shape.crownDx)) > 50 || Math.abs(m.y - (p.y - shape.height)) > 36) continue;
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) > 460) return;
      const left = this.palmNuts.get(i) ?? 3;
      if (left <= 0) return;
      this.palmNuts.set(i, left - 1);
      this.coconuts.push({ x: p.x + shape.crownDx + (Math.random() - 0.5) * 30, y: p.y + 4, h: shape.height - 6, v: 0 });
      // now and then a bird's nest tucked in the fronds comes down with it
      if (Math.random() < 0.12) {
        this.pantry.TRUNG += 2;
        this.particles.spawnFloatingText('Rớt theo một ổ chim trong tàu dừa: +2 trứng', p.x, p.y - 40, '#f0e0b0', 11);
      }
      return;
    }
  }

  private updateCoconuts(dt: number) {
    for (let i = this.coconuts.length - 1; i >= 0; i--) {
      const c = this.coconuts[i];
      if (c.h > 0) {
        c.v += 900 * dt;
        c.h -= c.v * dt;
        if (c.h <= 0) {
          c.h = 0;
          this.sound.playClickSplash();
          let bonked = 0;
          for (const z of this.zombieGrid.queryInto(c.x, c.y, 40, this.scratchTrap)) {
            if (z.isDead || z.emergeTimer > 0 || Math.hypot(z.x - c.x, z.y - c.y) > 28 + z.radius * 0.5) continue;
            z.stunTimer = Math.max(z.stunTimer, 1.6);
            z.takeDamage(70);
            bonked++;
            if (z.isDead) this.onZombieKilled(z);
          }
          if (bonked) {
            this.addShake(3, 0.12);
            this.particles.spawnFloatingText('CỐC!', c.x, c.y - 50, '#f8e08a', 14);
          }
        }
      } else if (Math.hypot(c.x - this.player.x, c.y - this.player.y) < 26) {
        this.coconuts.splice(i, 1);
        this.village.res.DUA++;
        this.sound.playPickup();
        this.particles.spawnFloatingText('+1 dừa', c.x, c.y - 30, '#cfe89a', 12);
      }
    }
  }

  private updateDrifts(dt: number) {
    const delta = this.terrain.delta;
    if (!delta) return;
    if (this.coconuts.length) this.updateCoconuts(dt);
    // Barrel heat: water and rain cool it; a jam is announced once, with a hiss
    const pl = this.player;
    pl.heatJams = true;
    const wading = pl.wadeDepth > 0;
    pl.coolMult = 1 + (wading ? 3 : 0) + this.weather.intensity * 1.5;
    if (wading && pl.barrelHeat > 0.2 && Math.random() < dt * 8) this.wildlife.splash(pl.x + (Math.random() - 0.5) * 10, pl.y - 2, false);
    if (pl.jamTimer > 0 && !this.jamShown) {
      this.jamShown = true;
      this.sound.playActiveReloadJam();
      this.particles.spawnFloatingText(wading ? 'Nòng nóng quá! Nhúng nước cho nguội...' : 'Nòng nóng quá, kẹt rồi! Xuống nước cho nguội', pl.x, pl.y - 60, '#ff8a5a', 12);
    } else if (pl.jamTimer <= 0) this.jamShown = false;
    this.updateHook(dt);
    this.updateSerpent(dt);
    this.updateStranger(dt);
    if (this.maLai.length) {
      const p = this.player;
      const lit = this.jarT > 0 || this.fireflyJars > 0 || this.player.attachments.has('LAMP') || this.isInLanternLight(p.x, p.y) || this.parallax.campfires.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < 190);
      // a singing kite nearby keeps them off as surely as light does
      // two or more singing kites over the village keep the ma lai off the whole village
      const kites = this.village.traps.filter((t) => t.kind === 'DIEU').length;
      const vil = this.terrain.delta?.village;
      const kite = this.skyLanterns.length > 0 || (kites >= 2 && !!vil && Math.hypot(vil.x - p.x, vil.y - p.y) < 1500) || this.village.traps.some((t) => t.kind === 'DIEU' && Math.hypot(t.x - p.x, t.y - p.y) < 600);
      const snag = (x: number, y: number) =>
        this.village.traps.some((t) => t.kind === 'CHONG' && Math.hypot(t.x - x, t.y - y) < 30) ||
        this.terrain.barricades.some((b) => b.bamboo && !b.isDestroyed && x > b.x - 10 && x < b.x + b.width + 10 && y > b.y - 10 && y < b.y + b.height + 10);
      for (const m of this.maLai) {
        const was = m.state;
        if (m.update(dt, p.x, p.y, lit || kite, snag) && !p.isDead && !p.isDashing) {
          if (p.takeDamage(9)) this.lastHitBy = 'ma lai';
          this.fear = Math.min(100, this.fear + 8);
          this.particles.spawnFloatingText('Ma lai cắn!', p.x, p.y - 50, '#ff7a6a', 12);
        }
        if (was !== 'SNAGGED' && m.state === 'SNAGGED') this.particles.spawnFloatingText('Ruột ma lai vướng gai!', m.x, m.y - 70, '#ffd27a', 12);
      }
      for (const m of this.maLai) {
        if (m.state === 'DEAD' && m.t > 0.8) {
          p.cash += 30;
          this.particles.spawnFloatingText('Ma lai tan thành khói (+$30)', m.x, m.y - 60, '#9affb0', 12);
        }
      }
      this.maLai = this.maLai.filter((m) => !(m.state === 'DEAD' && m.t > 0.8));
    }
    this.updateMaDa(dt);
    this.wisps.update(dt, this.wispCtx());
    this.updateMoonShadow(dt);
    this.torches.update(dt, this.torchCtx());
    this.updatePeople(dt);
    this.spout.update(dt, this.skyCtx());
    this.updateFolk(dt);
    this.updateSkills(dt);
    this.updateHornets(dt);
    this.updateBuffalo(dt);
    this.updateMilitia(dt);
    this.updateTower(dt);
    this.updateMaXo(dt);
    this.updateRats(dt);
    this.meteors.update(dt, this.skyCtx());
    this.updateLeeches(dt);
    for (const w of this.packWarn) w.t -= dt;
    this.updateShoal(dt);
    this.updateSparrows(dt);
    this.updateClamsAndBombs(dt);
    // the kites' bamboo flutes hum over the village at night
    if (this.dayCycle.isNight && this.village.traps.some((t) => t.kind === 'DIEU') && Math.random() < dt * 0.25) this.sound.playZither(Math.floor(Math.random() * 3));
    // after a downpour, frogs come out on the paddy dikes
    const raining = this.weather.intensity > 0.5;
    if (this.wasRaining && !raining && this.paddies.length) {
      for (let k = 0; k < 8; k++) {
        const pd = this.paddies[Math.floor(Math.random() * this.paddies.length)];
        this.frogs.push({ x: pd.x + Math.random() * pd.w, y: pd.y + Math.random() * pd.h, t: 90 });
      }
      this.particles.spawnFloatingText(this.dayCycle.isNight ? 'Mưa tạnh, ếch kêu râm ran ngoài ruộng — soi đèn bắt ếch đi' : 'Mưa tạnh, ếch nhái kêu inh ỏi ngoài ruộng', this.player.x, this.player.y - 80, '#a8d890', 11);
      // Vong 15 — bat oc buou vang sau mua: mua lon xong oc bo len bo ruong, beo hon oc sang (+$4)
      for (let k = 0; k < 6; k++) {
        const pd = this.paddies[Math.floor(Math.random() * this.paddies.length)];
        const top = Math.random() < 0.5;
        this.snails.push({ x: pd.x + Math.random() * pd.w, y: top ? pd.y - 4 : pd.y + pd.h + 4, vx: (Math.random() - 0.5) * 6, fat: true });
      }
      this.particles.spawnFloatingText('Mưa lớn xong, ốc bươu vàng bò lên bờ ruộng lổm ngổm!', this.player.x, this.player.y - 95, '#f0c860', 11);
      // cá rô leo cạn: after the rain climbing perch wriggle out of the paddies across the wet ground
      if (Math.random() < 0.5) {
        for (let k = 0; k < 6; k++) {
          const pd = this.paddies[Math.floor(Math.random() * this.paddies.length)];
          const a = Math.random() * Math.PI * 2;
          this.stunFish.push({ x: pd.x + pd.w / 2 + Math.cos(a) * (pd.w / 2 + 10), y: pd.y + pd.h / 2 + Math.sin(a) * (pd.h / 2 + 10), t: 60, land: true, vx: Math.cos(a) * 14, vy: Math.sin(a) * 10 });
        }
        this.particles.spawnFloatingText('Cá rô leo cạn bò lổm ngổm quanh bờ ruộng!', this.player.x, this.player.y - 95, '#c8e0a0', 11);
      }
    }
    // Vong 15 — cai thien E: mua dem vua do xuong thi bao de kip ra ruong soi ech
    if (!this.wasRaining && raining && this.dayCycle.isNight && this.paddies.length) {
      this.particles.spawnFloatingText('Trời đổ mưa đêm — ếch ra bờ ruộng, soi đèn bắt đi!', this.player.x, this.player.y - 80, '#a8d890', 11);
    }
    this.wasRaining = raining;
    // Vong 15 — soi ech dem mua: dem mua ech ra bo ruong, soi den bat
    if (this.dayCycle.isNight && raining && this.paddies.length) {
      this.frogSpawnT -= dt;
      if (this.frogSpawnT <= 0 && this.frogs.length < 6) {
        this.frogSpawnT = 2.5;
        const pd = this.paddies[Math.floor(Math.random() * this.paddies.length)];
        this.frogs.push({ x: pd.x + Math.random() * pd.w, y: pd.y + Math.random() * pd.h, t: 60 });
      }
    }
    for (const f of this.frogs) f.t -= dt;
    this.frogs = this.frogs.filter((f) => f.t > 0);
    // Vong 21 — choi de: ban ngay nang rao, de ra bai co gan lang, di ngang cham la bat duoc
    if (!this.dayCycle.isNight && this.weather.intensity < 0.3 && this.terrain.delta) {
      this.cricketT -= dt;
      if (this.cricketT <= 0 && this.crickets.length < 3 && this.cricketsCaught < 3) {
        this.cricketT = 3;
        const d = this.terrain.delta;
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 100 + Math.random() * 220;
          const x = d.village.x + Math.cos(a) * rr;
          const y = d.village.y + Math.sin(a) * rr * 0.7;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.55) continue;
          this.crickets.push({ x, y, t: 60 });
          break;
        }
      }
    }
    for (const c of this.crickets) c.t -= dt;
    this.crickets = this.crickets.filter((c) => c.t > 0);
    for (let i = this.crickets.length - 1; i >= 0; i--) {
      const c = this.crickets[i];
      if (!this.player.isDead && Math.hypot(c.x - this.player.x, c.y - this.player.y) < 22) {
        this.crickets.splice(i, 1);
        this.cricketsCaught++;
        this.sound.playPickup();
        this.particles.spawnFloatingText('Bắt được con dế cơm (' + this.cricketsCaught + '/3 — tối ra đình đá dế)', c.x, c.y - 24, '#c8b060', 11);
      }
    }
    // Vong 21 — tom cang xanh dem: ban dem tom cang len bo song gan lang
    if (this.dayCycle.isNight && this.terrain.delta) {
      this.prawnT -= dt;
      if (this.prawnT <= 0 && this.prawns.length < 3) {
        this.prawnT = 4;
        const d = this.terrain.delta;
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 120 + Math.random() * 200;
          const x = this.player.x + Math.cos(a) * rr;
          const y = this.player.y + Math.sin(a) * rr * 0.7;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.5) continue;
          this.prawns.push({ x, y, t: 60 });
          // Vong 28 — cai thien D: Muc sua bao tom cang xanh moi len bo + banner nhac di bat, nhu bao ran nuoc/con cat
          if (this.prawns.length === 1 && this.prawnBarkDay !== this.nightNumber) {
            this.prawnBarkDay = this.nightNumber;
            this.dog.barked = 'Gâu gâu! Tôm càng xanh bò lên bờ sông — ra bắt đi, đói thì nướng ăn, đủ 2 con thì nướng muối ớt!';
            this.ui.showEventBanner('🦐 Tôm càng xanh bò lên bờ sông! Mực sủa báo — ra bắt, đủ 2 con thì nướng muối ớt ở bếp.', 5000);
          }
          break;
        }
      }
    }
    // Vong 26 — ran nuoc dem: ban dem ran nuoc bo len bo song gan lang
    if (this.dayCycle.isNight && this.terrain.delta) {
      this.snakeT -= dt;
      if (this.snakeT <= 0 && this.snakes.length < 2) {
        this.snakeT = 6;
        const d = this.terrain.delta;
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 120 + Math.random() * 200;
          const x = this.player.x + Math.cos(a) * rr;
          const y = this.player.y + Math.sin(a) * rr * 0.7;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) < 0.5) continue;
          this.snakes.push({ x, y, t: 60 });
          // Vong 27 — cai thien E: Muc sua bao ran nuoc moi bo len bo + banner nhac di bat, nhu bao se/con cat
          if (this.snakes.length === 1 && this.snakeBarkDay !== this.nightNumber) {
            this.snakeBarkDay = this.nightNumber;
            this.dog.barked = 'Gâu gâu! Rắn nước bò lên bờ sông — ra bắt bán $12 đi, coi chừng nó cắn!';
            this.ui.showEventBanner('🐍 Rắn nước bò lên bờ sông! Mực sủa báo — ra bắt bán $12/con, coi chừng bị cắn.', 5000);
          }
          break;
        }
      }
    }
    for (const q of this.snakes) q.t -= dt;
    this.snakes = this.snakes.filter((q) => q.t > 0);
    for (const q of this.prawns) q.t -= dt;
    this.prawns = this.prawns.filter((q) => q.t > 0);
    for (const q of this.squids) q.t -= dt;
    this.squids = this.squids.filter((q) => q.t > 0);
    // Vong 18 — dau chan bun: dem Nguoi Chim loi qua dat kho de lai vet bun, lan dau lan theo
    this.mudPrintT -= dt;
    if (this.mudPrintT <= 0) {
      this.mudPrintT = 0.5;
      if (this.dayCycle.isNight && this.terrain.delta) {
        for (const z of this.zombies) {
          if (z.isDead || !this.camera.isVisible(z.x, z.y, 60)) continue;
          if (this.terrain.delta.depthAt(z.x, z.y) <= 0.01) {
            this.particles.addBloodDecal(z.x + (Math.random() - 0.5) * 8, z.y + 8, 3, 'rgba(74, 54, 28, 0.4)');
          }
        }
      }
    }
    // Vong 18 — bat cua dong dem: dem cua bo len bo ruong/bai bun, toi da 4 con
    if (this.dayCycle.isNight && this.paddies.length) {
      this.crabSpawnT -= dt;
      if (this.crabSpawnT <= 0 && this.crabs.length < 4) {
        this.crabSpawnT = 4;
        const pd = this.paddies[Math.floor(Math.random() * this.paddies.length)];
        this.crabs.push({ x: pd.x + Math.random() * pd.w, y: pd.y + Math.random() * pd.h, t: 60 });
      }
    }
    for (const c of this.crabs) c.t -= dt;
    this.crabs = this.crabs.filter((c) => c.t > 0);
    if (this.turtle) {
      const tu = this.turtle;
      tu.t -= dt;
      const p = this.player;
      if (Math.hypot(tu.x - p.x, tu.y - p.y) < 130) {
        this.turtle = null;
        this.turtleDone = true;
        p.health = p.maxHealth;
        this.fear = 0;
        this.sound.playAchievement();
        this.giveCharm('Rùa Vàng ban');
        this.ui.showEventBanner('🐢 Rùa Vàng gật đầu ban phúc rồi lặn mất. Bạn khỏe như mới, được thêm một lá bùa.', 5500);
      } else if (tu.t <= 0) {
        this.turtle = null;
        this.particles.spawnFloatingText('Rùa Vàng lặn mất rồi...', p.x, p.y - 70, '#e8d070', 11);
      }
    }
    // the watchmen call out when a drowned comes near them
    this.patrolShoutT -= dt;
    if (this.patrolShoutT <= 0) {
      for (const w of this.patrolPos()) {
        if (!this.zombieGrid.queryInto(w.x, w.y, 160, this.scratchTrap).some((z) => !z.isDead && z.emergeTimer <= 0)) continue;
        this.patrolShoutT = 10;
        this.packWarn.push({ x: w.x, y: w.y, t: 4 });
        if (Math.hypot(w.x - this.player.x, w.y - this.player.y) < 800) this.particles.spawnFloatingText('Người Chìm! Người Chìm tới!', w.x, w.y - 60, '#ffe0a0', 11);
        break;
      }
    }
    if (this.bottle && Math.hypot(this.bottle.x - this.player.x, this.bottle.y - this.player.y) < 30) {
      const [title, text] = Game.LETTERS[this.lettersRead];
      this.lettersRead++;
      this.bottle = null;
      this.sound.playPickup();
      this.ui.showNoteCard(title, text, true, this.lettersRead, Game.LETTERS.length, 'Chai thư trôi sông');
    }
    if (this.stage && Math.hypot(this.stage.x - this.player.x, this.stage.y + 40 - this.player.y) < 180 && !this.player.isDead) {
      const p = this.player;
      this.fear = Math.max(0, this.fear - 10 * dt);
      p.health = Math.min(p.maxHealth, p.health + 1.5 * dt);
      this.operaT -= dt;
      if (this.operaT <= 0) {
        this.operaT = 0.5;
        this.sound.playDrum();
        if (Math.random() < 0.15) {
          const lines = ['Thần trung không sợ chết, chết là hiếu trung...', 'Ngựa truy phong vó câu vun vút...', 'Hỡi tướng quân, giặc tới rồi...', 'Ha ha ha! Ta là Quan Công đây!'];
          this.particles.spawnFloatingText('♪ ' + lines[Math.floor(Math.random() * lines.length)], this.stage.x, this.stage.y - 110, '#ffe0a0', 10);
        }
      }
    }
    this.updateHouseFires(dt);
    this.updateFerryTrip(dt);
    this.updatePromptCycle();
    this.updateTips(dt);
    if (this.liquorT > 0) {
      this.liquorT -= dt;
      this.fear = 0;
      if (this.liquorT <= 0) {
        this.player.aimShake = 0;
        this.particles.spawnFloatingText('Hết say, tỉnh rồi', this.player.x, this.player.y - 60, '#c8b890', 11);
      }
    }
    this.updateWorkSong(dt);
    // the ducks raise a racket when the drowned come near them at night
    this.quackT -= dt;
    if (this.dayCycle.isNight && this.quackT <= 0 && this.ducks.length) {
      for (const d of this.ducks) {
        const z = this.zombieGrid.queryInto(d.x, d.y, 160, this.scratchTrap).find((q) => !q.isDead && q.emergeTimer <= 0);
        if (!z) continue;
        this.quackT = 8;
        this.sound.playQuack();
        this.packWarn.push({ x: d.x, y: d.y, t: 4 });
        if (Math.hypot(d.x - this.player.x, d.y - this.player.y) < 700) this.particles.spawnFloatingText('Cạp cạp cạp!', d.x, d.y - 30, '#f0e8c0', 11);
        break;
      }
    }
    // drummers hurry every drowned near them
    let drumming = false;
    for (const h of this.zombies) {
      if (!h.drummer || h.isDead || h.stunTimer > 0) continue;
      drumming = drumming || Math.hypot(h.x - this.player.x, h.y - this.player.y) < 700;
      for (const z of this.zombieGrid.queryInto(h.x, h.y, 180, this.scratchTrap)) {
        if (z.isDead || z.type === ZombieType.BOSS) continue;
        z.x += (z.currentSpeed || z.baseSpeed) * 0.35 * dt * Math.cos(Math.atan2(this.player.y - z.y, this.player.x - z.x));
        z.y += (z.currentSpeed || z.baseSpeed) * 0.35 * dt * Math.sin(Math.atan2(this.player.y - z.y, this.player.x - z.x));
      }
    }
    this.drumT -= dt;
    if (drumming && this.drumT <= 0) {
      this.drumT = 0.5;
      this.sound.playDrum();
    }
    // healers mend every drowned near them
    for (const h of this.zombies) {
      if (!h.healer || h.isDead || h.stunTimer > 0) continue;
      for (const z of this.zombieGrid.queryInto(h.x, h.y, 130, this.scratchTrap)) {
        if (z.isDead || z === h || z.health >= z.maxHealth) continue;
        z.health = Math.min(z.maxHealth, z.health + z.maxHealth * 0.08 * dt);
      }
    }
    // a lurker springs at whoever comes near the water's edge
    for (const l of this.lurkers) {
      const p = this.player;
      if (l.s < 0 || Math.hypot(p.x - l.x, p.y - l.y) > 110 || p.isDead) continue;
      l.s = -1;
      const z = new Zombie(this.spawner.nextZombieId++, l.x, l.y, ZombieType.RUNNER, 1 + this.nightNumber * 0.08);
      z.emergeTimer = 0;
      this.zombies.push(z);
      this.wildlife.splash(l.x, l.y, true);
      this.sound.playSplashBig();
      this.addShake(4, 0.25);
      if (Math.hypot(p.x - l.x, p.y - l.y) < 70 && p.takeDamage(12)) this.lastHitBy = 'thủy quỷ';
      this.particles.spawnFloatingText('Thủy quỷ phóng lên!', l.x, l.y - 40, '#9fe8c8', 12);
    }
    this.lurkers = this.lurkers.filter((l) => l.s >= 0);
    if (this.crows.length && Math.random() < dt * 0.4) this.sound.playCaw();
    for (const l of this.skyLanterns) {
      l.t += dt;
      l.h += 22 * dt;
      l.x += Math.sin(l.t * 0.4 + l.y) * 6 * dt + 4 * dt;
    }
    this.skyLanterns = this.skyLanterns.filter((l) => l.t < 60);
    this.packWarn = this.packWarn.filter((w) => w.t > 0);
    if (this.alarmT > 0) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) for (const t of this.terrain.turrets) t.fireRate /= 2;
    }
    if (this.well) this.well.cd = Math.max(0, this.well.cd - dt);
    // from night 5, an open well lets the drowned climb out right in the village
    if (this.well && !this.wellCovered && this.dayCycle.isNight && this.nightNumber >= 5) {
      this.wellT -= dt;
      if (this.wellT <= 0) {
        this.wellT = 40;
        if (Math.random() < 0.4) {
          const z = new Zombie(this.spawner.nextZombieId++, this.well.x, this.well.y + 10, ZombieType.WALKER, 1 + this.nightNumber * 0.1);
          z.emergeTimer = 1.2;
          this.zombies.push(z);
          this.wildlife.splash(this.well.x, this.well.y, true);
          this.packWarn.push({ x: this.well.x, y: this.well.y, t: 4 });
          this.particles.spawnFloatingText('Có thứ bò lên từ giếng làng!', this.well.x, this.well.y - 50, '#ff9a7a', 12);
        }
      }
    }
    this.updateCrocs(dt);
    this.updateGhostBoat(dt);
    // footsteps: dry thuds, or a splash while wading
    if (this.player.isMoving && !this.player.isDead && !this.player.inSkiff) {
      this.stepT -= dt * (this.player.isDashing ? 2 : 1);
      if (this.stepT <= 0) {
        this.stepT = 0.34;
        this.sound.playStep(this.player.wadeDepth > 2);
        if (this.player.wadeDepth > 2 && this.dare?.kind === 'DRY' && this.dayCycle.isNight && !this.dare.failed) {
          this.dare.failed = true;
          this.particles.spawnFloatingText('Lỡ chân xuống nước, hỏng thử thách rồi', this.player.x, this.player.y - 60, '#ff9a7a', 11);
        }
      }
    }
    this.updateKids(dt);
    if (this.councilPending > 0) {
      this.councilPending -= dt;
      if (this.councilPending <= 0 && this.state === GameState.PLAYING) this.offerCouncil();
    }
    this.updateHoMay(dt);
    this.updateCritters(dt);
    this.updateBanyans(dt);
    this.updateSong(dt);
    this.updateStorks(dt);
    this.updateFloodSeason();
    this.tallGrass?.update(dt);
    this.updateNarrator(dt);
    this.updateHunger(dt);
    this.updateHeat(dt);
    if (this.pen && this.ducks.length) updateDucks(this.ducks, dt, this.player.x, this.player.y, this.pen, (x, y) => delta.depthAt(x, y) < 0.03, this.dayCycle.isNight);
    {
      const eggs = this.wildlife.eggs;
      for (let i = eggs.length - 1; i >= 0; i--) {
        if (Math.hypot(eggs[i].x - this.player.x, eggs[i].y - this.player.y) > 18) continue;
        if (eggs[i].gold) {
          this.player.cash += 50;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Trứng vàng! Bán được $50', eggs[i].x, eggs[i].y - 24, '#ffd24a', 12);
        } else {
          this.pantry.TRUNG += 1;
          this.sound.playPickup();
          this.particles.spawnFloatingText('Lượm một trứng, cất vô bếp', eggs[i].x, eggs[i].y - 24, '#f0e8d8', 11);
        }
        eggs.splice(i, 1);
      }
    }
    this.updateFlood(dt);
    {
      const stormy = this.weather.intensity > 0.5;
      if (this.wasStormy && this.weather.intensity < 0.15 && !this.dayCycle.isNight) {
        this.rainbowT = 60;
        this.wasStormy = false;
        this.rainbowFoot = this.dryPointNear(this.player.x, this.player.y, 450, 800);
        if (this.rainbowFoot) {
          this.packWarn.push({ x: this.rainbowFoot.x, y: this.rainbowFoot.y, t: 6 });
          this.particles.spawnFloatingText('Chân cầu vồng chạm đất đằng kia! Chạy tới trước khi tan', this.player.x, this.player.y - 70, '#ffe080', 12);
        }
        // Vòng 16 — nấm mối sau mưa: mưa tạnh thì nấm mọc trắng bãi cỏ khô gần làng, đi ngang lượm
        if (!this.mushrooms.length) {
          let n = 0;
          for (let k = 0; k < 40 && n < 5; k++) {
            const sp = this.dryPointNear(this.player.x, this.player.y, 150, 500);
            if (!sp) break;
            if (this.mushrooms.some((m) => Math.hypot(m.x - sp.x, m.y - sp.y) < 60)) continue;
            this.mushrooms.push({ x: sp.x, y: sp.y });
            n++;
          }
          if (n) this.particles.spawnFloatingText('Mưa tạnh, nấm mối mọc trắng bãi cỏ khô! Đi ngang lượm: đói thì ăn +20 bụng, không thì bán $8', this.player.x, this.player.y - 85, '#e8dcc0', 12);
        }
      }
      if (stormy && !this.wasStormy) {
        this.fishRain = Math.random() < 0.3;
        this.branchDrop = true;
        this.hail = Math.random() < 0.25;
        if (this.hail) this.particles.spawnFloatingText('Mưa đá! Núp vô hiên nhà hay dưới tán cây', this.player.x, this.player.y - 70, '#e0f0ff', 12);
      }
      if (!stormy && this.weather.intensity < 0.3) this.hail = false;
      if (this.branchDrop && this.weather.intensity < 0.3 && this.terrain.delta) {
        this.branchDrop = false;
        const trees = this.terrain.delta.palms.filter((t) => Math.hypot(t.x - this.player.x, t.y - this.player.y) < 700);
        let n = 0;
        for (let k = 0; k < 4 && trees.length; k++) {
          const t = trees.splice(Math.floor(Math.random() * trees.length), 1)[0];
          this.village.addNode('TRE', t.x + 30 + Math.random() * 20, t.y + 10, 2);
          n++;
        }
        if (n) this.particles.spawnFloatingText('Bão quật gãy cành cây ngã ngổn ngang, lượm về làm tre', this.player.x, this.player.y - 85, '#c8d8a0', 11);
      }
      // Mưa lớn có cá lóc nhảy lên bờ: mưa to ban ngày thì cá lóc nhảy lên bờ khô, E nhặt (yếu thì nướng ăn, không thì bán $10)
      this.locRainT = Math.max(0, this.locRainT - dt);
      if (stormy && this.weather.intensity > 0.7 && this.locRainT <= 0 && !this.dayCycle.isNight && this.terrain.delta) {
        this.locRainT = 45;
        let n = 0;
        for (let k = 0; k < 40 && n < 4; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 120 + Math.random() * 380;
          const fx = this.player.x + Math.cos(a) * r;
          const fy = this.player.y + Math.sin(a) * r * 0.7;
          if (this.terrain.delta.depthAt(fx, fy) > 0) continue;
          this.stunFish.push({ x: fx, y: fy, t: 60, land: true, loc: true });
          n++;
        }
        if (n) this.particles.spawnFloatingText('Mưa lớn, cá lóc nhảy lên bờ! E nhặt: yếu thì nướng ăn, không thì bán $10', this.player.x, this.player.y - 70, '#c8e0f0', 12);
      }
      // Vong 13 — nuoi ca ro trong lu: mua lon ca ro trong lu nhay ra ngoai, phai bat lai tha vo lu
      this.roEscapeT = Math.max(0, this.roEscapeT - dt);
      if (this.roInJar > 0 && this.weather.intensity > 0.7 && this.roEscapeT <= 0 && !this.dayCycle.isNight && this.rainJar) {
        this.roEscapeT = 40;
        this.roInJar--;
        const a = Math.random() * Math.PI * 2;
        this.roLoose.push({ x: this.rainJar.x + Math.cos(a) * 70, y: this.rainJar.y + Math.sin(a) * 50, t: 45 });
        this.particles.spawnFloatingText('Mưa lớn, cá rô trong lu nhảy ra ngoài! Chạy lại bắt thả vô lu kẻo mất', this.player.x, this.player.y - 70, '#c8e0f0', 12);
      }
      if (this.fishRain && this.weather.intensity < 0.3) {
        // mưa cá: the waterspout drops what it sucked out of the river all over the land
        this.fishRain = false;
        let n = 0;
        for (let k = 0; k < 60 && n < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 120 + Math.random() * 380;
          const fx = this.player.x + Math.cos(a) * r;
          const fy = this.player.y + Math.sin(a) * r * 0.7;
          if (this.terrain.delta!.depthAt(fx, fy) > 0) continue;
          this.stunFish.push({ x: fx, y: fy, t: 60, land: true });
          n++;
        }
        if (n) this.particles.spawnFloatingText('Trời đổ mưa cá! Cá lóc cá rô rớt lốp bốp đầy sân', this.player.x, this.player.y - 70, '#c8e0f0', 12);
      }
      if (this.hail && this.weather.intensity > 0.6) {
        this.hailTick -= dt;
        if (this.hailTick <= 0) {
          this.hailTick = 2;
          if (!this.player.isDead && !this.player.inSkiff && !this.kit.has('AO_TOI') && !this.inShade(this.player.x, this.player.y) && this.player.takeDamage(2)) {
            this.particles.spawnFloatingText('-2 đá', this.player.x, this.player.y - 30, '#e0f0ff', 10);
          }
          for (const z of this.zombies) {
            if (z.isDead || z.type === ZombieType.BOSS || !this.camera.isVisible(z.x, z.y, 200)) continue;
            z.takeDamage(4);
          }
        }
      }
      if (stormy) this.wasStormy = true;
      this.rainbowT = Math.max(0, this.rainbowT - dt);
      const rf = this.rainbowFoot;
      if (rf && this.rainbowT <= 0) this.rainbowFoot = null;
      else if (rf && Math.hypot(rf.x - this.player.x, rf.y - this.player.y) < 50) {
        this.rainbowFoot = null;
        const cash = 60 + Math.floor(Math.random() * 60);
        this.player.cash += cash;
        this.fear = 0;
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Dưới chân cầu vồng có hũ bạc cắc: +$${cash}`, rf.x, rf.y - 50, '#ffe080', 13);
        if (Math.random() < 0.5) this.giveCharm('Chôn dưới chân cầu vồng');
      }
    }
    this.chemistry.windX = Math.max(-1, Math.min(1, this.weather.wind * 1.2 + 0.15));
    if (this.sluices.length && updateSluices(this.sluices, dt)) {
      // Redraw the water mask a few times a second while a sluice is filling or draining
      this.sluiceRedrawT -= dt;
      if (this.sluiceRedrawT <= 0) {
        this.sluiceRedrawT = 0.4;
        delta.waterDirty = true;
        this.chemistry.applyTide((x, y) => delta.depthAt(x, y));
      }
    }
    for (const pd of this.puddles) pd.life -= dt;
    if (this.puddles.length && this.puddles[0].life <= 0) this.puddles = this.puddles.filter((pd) => pd.life > 0);
    // Rain pools in the hollows: puddles are real water cells, so they carry shock, douse fire and
    // freeze like any other water, and dry out a while after the storm passes
    if (this.weather.intensity > 0.35) {
      this.puddleT -= dt * this.weather.intensity;
      if (this.puddleT <= 0 && this.puddles.length < 14) {
        this.puddleT = 1.6;
        const sc = this.camera.getVirtualScale();
        const hw = this.camera.virtualWidth / sc / 2 + 120;
        const hh = this.camera.virtualHeight / sc / 2 + 80;
        for (let i = 0; i < 12; i++) {
          const x = this.camera.x + (Math.random() * 2 - 1) * hw;
          const y = this.camera.y + (Math.random() * 2 - 1) * hh;
          if (delta.depthAt(x, y) > 0.003 || this.chemistry.sampleAt(x, y).surface !== 0) continue;
          // Puddles gather in low ground first
          if (delta.elevationAt(x, y) > 0.45 + this.weather.intensity * 0.3) continue;
          const r = 12 + Math.random() * 16;
          const life = 40 + this.weather.intensity * 50;
          this.chemistry.paintPuddle(x, y, r, life);
          this.puddles.push({ x, y, r, life, max: life, seed: Math.random() * 100 });
          break;
        }
      }
    }
    this.player.mood.fear = this.fear;
    this.player.mood.hungry = this.hunger < 25;
    this.player.mood.cold = this.dayCycle.isNight && (this.player.soakT > 0 || this.player.wadeDepth > 0);
    if (this.player.isDashing && this.player.attachments.has('BAYONET')) {
      for (const z of this.zombieGrid.queryInto(this.player.x, this.player.y, 40, this.scratchTrap)) {
        if (z.isDead || this.bayonetHit.has(z.id) || Math.hypot(z.x - this.player.x, z.y - this.player.y) > 22 + z.radius) continue;
        this.bayonetHit.add(z.id);
        z.takeDamage(60, Math.atan2(z.y - this.player.y, z.x - this.player.x), 120);
        this.particles.spawnFloatingText('Đâm!', z.x, z.y - 40, '#e8e8f0', 11);
        if (z.isDead) this.onZombieKilled(z);
      }
    } else if (this.bayonetHit.size) this.bayonetHit.clear();
    {
      const deep = (x: number, y: number) => delta.depthAt(x, y) > 0.08;
      const night = this.dayCycle.isNight;
      this.boatT -= dt;
      if (!night && this.boatT <= 0 && this.boats.length < 2) {
        this.boatT = 18 + Math.random() * 18;
        const sc = this.camera.getVirtualScale();
        const b = spawnBoat(this.camera.x, this.camera.y, this.camera.virtualWidth / sc / 2, this.camera.virtualHeight / sc / 2, deep);
        if (b) this.boats.push(b);
      }
      // Boats head home at dusk
      if (night) for (const b of this.boats) b.life = Math.min(b.life, 3);
      updateBoats(this.boats, dt, deep, this.player.x, this.player.y);
      this.boats = this.boats.filter((b) => b.life > 0);
    }
    this.paddyFireT -= dt;
    if (this.paddyFireT <= 0 && this.paddies.length) {
      this.paddyFireT = 0.5;
      for (const pd of this.paddies) {
        if (pd.burnt) continue;
        const hit = [0.2, 0.5, 0.8].some((fx) => [0.3, 0.7].some((fy) => this.chemistry.sampleAt(pd.x + pd.w * fx, pd.y + pd.h * fy).onFire));
        if (!hit) continue;
        pd.burnt = true;
        this.terrain.addFireZone(pd.x + pd.w / 2, pd.y + pd.h / 2, Math.max(pd.w, pd.h) * 0.6, 6, 50);
        this.particles.spawnFloatingText('Cháy ruộng!', pd.x + pd.w / 2, pd.y, '#ffb04a', 13);
      }
    }
    if (this.gear.length) {
      updateGear(this.gear, dt, (x, y) => delta.depthAt(x, y));
      // A sunk lờ clamps the leg of whatever wades into it at night
      if (this.dayCycle.isNight) {
        for (const gr of this.gear) {
          if (gr.kind !== 'LO' || !gr.submerged || gr.snapCd > 0) continue;
          for (const z of this.zombieGrid.queryInto(gr.x, gr.y, 30, this.scratchTrap)) {
            if (z.isDead || z.type === ZombieType.BOSS || Math.hypot(z.x - gr.x, z.y - gr.y) > 22) continue;
            z.trapSlow = 2.5;
            gr.snapCd = 8;
            this.particles.spawnFloatingText('Kẹt chân trong lờ!', z.x, z.y - 50, '#c8a860', 10);
            break;
          }
        }
      }
    }
    if (this.drifts.some((d) => d.kind === 'LANTERN')) {
      this.lanternRefresh -= dt;
      if (this.lanternRefresh <= 0) {
        this.lanternRefresh = 0.2;
        this.rebuildLightPoints();
      }
    }
    const sc = this.camera.getVirtualScale();
    this.wildlife.update(
      dt,
      this.camera.x,
      this.camera.y,
      this.camera.virtualWidth / sc / 2,
      this.camera.virtualHeight / sc / 2,
      (x, y) => delta.depthAt(x, y),
      this.dayCycle.isNight,
      this.daylight()
    );
    const coop = this.pen;
    this.wildlife.updateHens(dt, this.player.x, this.player.y, this.dayCycle.isNight, coop ? { ...coop, roost: (i: number) => roostSpot(coop, i) } : undefined);
    this.wildlife.updateHyacinths(dt, this.weather.wind, (x, y) => delta.depthAt(x, y), delta.worldW);
    // Fire on the water burns a raft away
    const hy = this.wildlife.hyacinths;
    for (let i = hy.length - 1; i >= 0; i--) {
      if (this.chemistry.sampleAt(hy[i].x, hy[i].y).onFire) {
        this.particles.spawnFloatingText('Lục bình cháy xèo xèo', hy[i].x, hy[i].y - 30, '#ffb04a', 10);
        hy.splice(i, 1);
      }
    }
    // rắn nước: wading through a hyacinth raft can stir up a snake
    this.snakeCd = Math.max(0, this.snakeCd - dt);
    if (this.foxT > 0) {
      this.foxT -= dt;
      if (Math.random() < dt * 4) this.particles.particles.push({ x: this.player.x + (Math.random() - 0.5) * 10, y: this.player.y - 20, vx: 0, vy: -12, radius: 1.6, color: '#7af0b8', alpha: 0.8, decay: 1.4, isDead: false });
    }
    if (this.locusts) {
      const lc = this.locusts;
      lc.t -= dt;
      const pd = this.paddies[lc.pd];
      if (Math.hypot(lc.x - this.player.x, lc.y - this.player.y) < 90 && !this.player.isDead) {
        this.locusts = null;
        this.player.cash += 10;
        this.sound.playCaw();
        this.particles.spawnFloatingText('Khua tay la hét, bầy châu chấu bay tán loạn! Chủ ruộng cảm ơn +$10', lc.x, lc.y - 60, '#e8e0a0', 11);
      } else if (lc.t <= 0 || !pd || pd.harvested) {
        this.locusts = null;
        if (pd && !pd.harvested) {
          pd.harvested = true;
          pd.pecked = true;
          this.particles.spawnFloatingText('Châu chấu ăn trụi cả ô lúa...', lc.x, lc.y - 60, '#c8a070', 12);
        }
      }
    }
    // ầu ơ: at dusk a mother sings her child to sleep; standing by the house eases your fear before the night
    {
      const t = this.dayCycle.time01;
      if (t > 0.47 && t < 0.54 && !this.player.isDead) {
        const door = this.doors.find((d, i) => Math.hypot(d.x - this.player.x, d.y - this.player.y) < 140 && this.people.some((v) => v.house === i && v.state !== 'TAKEN'));
        if (door) {
          this.fear = Math.max(0, this.fear - dt * 15);
          this.lullabyT -= dt;
          if (this.lullabyT <= 0) {
            this.lullabyT = 1.6;
            this.sound.playZither(Math.floor(Math.random() * 3));
          }
          if (this.lullabyDay !== this.nightNumber) {
            this.lullabyDay = this.nightNumber;
            this.particles.spawnFloatingText('Trong nhà có tiếng mẹ ru con: "Ầu ơ... ví dầu cầu ván đóng đinh..."', door.x, door.y - 100, '#f0e0c8', 11);
          }
        }
      }
    }
    for (let i = this.snails.length - 1; i >= 0; i--) {
      const sn = this.snails[i];
      sn.x += sn.vx * dt;
      if (!this.player.isDead && Math.hypot(sn.x - this.player.x, sn.y - this.player.y) < 22) {
        this.snails.splice(i, 1);
        this.player.cash += sn.fat ? 4 : 2;
        this.sound.playPickup();
        this.snailsCaught++;
        if (this.snailsCaught >= 10) {
          this.snailsCaught = 0;
          this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
          this.sound.playAchievement();
          this.ui.showEventBanner('🐌 Gom đủ 10 con ốc bươu vàng! Bà bán ốc luộc cả nồi, cả làng xúm lại ăn — +10 máu.', 5000);
        } else {
          this.particles.spawnFloatingText(sn.fat ? 'Lượm ốc bươu vàng sau mưa +$4 (đã gom ' + this.snailsCaught + '/10)' : this.snails.length ? 'Lượm con ốc bươu vàng +$2 (đã gom ' + this.snailsCaught + '/10)' : 'Bờ ruộng sạch ốc! Bán cho trại vịt +$2', sn.x, sn.y - 24, '#f0c860', 10);
        }
      }
    }
    // Vong 21 — oc len xao dua: ban ngay nuoc rong, oc len bo tren bai bun ven rach, luom du 2 con + 1 dua thi xao dua o bep
    if (!this.dayCycle.isNight && this.terrain.delta) {
      const d = this.terrain.delta;
      this.lenSnailT -= dt;
      if (this.lenSnailT <= 0 && this.lenSnails.length < 4 && d.depthAt(this.player.x, this.player.y) === 0 && d.elevationAt(this.player.x, this.player.y) < 0.5) {
        this.lenSnailT = 3;
        for (let k = 0; k < 10; k++) {
          const a = Math.random() * Math.PI * 2;
          const rr = 80 + Math.random() * 140;
          const x = this.player.x + Math.cos(a) * rr;
          const y = this.player.y + Math.sin(a) * rr * 0.7;
          if (d.depthAt(x, y) > 0 || d.elevationAt(x, y) >= 0.5) continue;
          this.lenSnails.push({ x, y, vx: (Math.random() - 0.5) * 4 });
          break;
        }
      }
    }
    for (let i = this.lenSnails.length - 1; i >= 0; i--) {
      const sn = this.lenSnails[i];
      sn.x += sn.vx * dt;
      if (!this.player.isDead && Math.hypot(sn.x - this.player.x, sn.y - this.player.y) < 22) {
        this.lenSnails.splice(i, 1);
        this.sound.playPickup();
        if (this.ocLen >= 6) {
          this.player.cash += 5;
          this.particles.spawnFloatingText('Giỏ ốc len đầy rồi (6 con), con này bán luôn $5', sn.x, sn.y - 24, '#f0c860', 10);
        } else {
          this.ocLen++;
          this.particles.spawnFloatingText('Lượm ốc len (đang có ' + this.ocLen + ' con — đủ 2 con + 1 dừa thì xào dừa ở bếp)', sn.x, sn.y - 24, '#f0c860', 10);
        }
      }
    }
    for (let i = this.mushrooms.length - 1; i >= 0; i--) {
      const mu = this.mushrooms[i];
      if (!this.player.isDead && Math.hypot(mu.x - this.player.x, mu.y - this.player.y) < 40) {
        this.mushrooms.splice(i, 1);
        this.sound.playPickup();
        if (this.hunger < 50) {
          this.eat(20);
          this.particles.spawnFloatingText('Hái nấm mối nướng ăn tại chỗ +20 bụng', mu.x, mu.y - 24, '#e8dcc0', 10);
        } else {
          this.player.cash += 8;
          this.particles.spawnFloatingText('Lượm nấm mối bán $8', mu.x, mu.y - 24, '#e8dcc0', 10);
        }
      }
    }
    // the caged myna in the square squawks when a drowned creeps up on the village
    this.mynaCd = Math.max(0, this.mynaCd - dt);
    if (this.kit.has('SAO') && this.mynaCd <= 0 && this.dayCycle.isNight && this.terrain.delta) {
      const v = this.terrain.delta.village;
      const z = this.zombies.find((q) => !q.isDead && q.emergeTimer <= 0 && Math.hypot(q.x - v.x, q.y - v.y) < v.r * 0.7);
      if (z) {
        this.mynaCd = 25;
        this.packWarn.push({ x: z.x, y: z.y, t: 4 });
        this.particles.spawnFloatingText('Chim sáo la: "Có ma! Có ma!"', v.x, v.y - 80, '#ffe080', 12);
        this.sound.playCaw();
      }
    }
    for (const n of this.liftNets) if (n.down && this.terrain.delta && this.terrain.delta.depthAt(n.x + n.dir * 70, n.y) > 0.02) n.t += dt;
    for (let i = this.haystacks.length - 1; i >= 0; i--) {
      const h = this.haystacks[i];
      if (this.chemistry.sampleAt(h.x, h.y).onFire) {
        this.haystacks.splice(i, 1);
        this.particles.spawnFloatingText('Đống rơm bắt lửa cháy rụi', h.x, h.y - 40, '#ffb04a', 10);
      }
    }
    if (this.castNetFx) {
      this.castNetFx.t -= dt;
      if (this.castNetFx.t <= 0) this.castNetFx = null;
    }
    for (let i = this.stunFish.length - 1; i >= 0; i--) {
      const f = this.stunFish[i];
      f.t -= dt;
      if (!f.land) f.x += 12 * dt;
      else if (f.vx) {
        f.x += f.vx * dt;
        f.y += (f.vy ?? 0) * dt;
      }
      if (f.t <= 0) this.stunFish.splice(i, 1);
      else if (!f.loc && !this.player.isDead && Math.hypot(f.x - this.player.x, f.y - this.player.y) < 44) {
        this.stunFish.splice(i, 1);
        this.pantry.CA++;
        this.sound.playPickup();
        this.particles.spawnFloatingText(f.land ? 'Lượm con cá còn giãy đành đạch: +1 cá' : 'Vớt con cá bị sét đánh ngửa bụng: +1 cá', f.x, f.y - 30, '#c8e0f0', 10);
      }
    }
    // Vong 13 — nuoi ca ro trong lu: ca ro nhay ra ngoai ma khong bat lai trong 45 s thi quat chet mat
    for (let i = this.roLoose.length - 1; i >= 0; i--) {
      const rf = this.roLoose[i];
      rf.t -= dt;
      if (rf.t <= 0) {
        this.roLoose.splice(i, 1);
        this.particles.spawnFloatingText('Cá rô nhảy ra ngoài quẫy một hồi rồi chết mất...', rf.x, rf.y - 30, '#c8b8a0', 10);
      }
    }
    const dph = this.dolphin;
    if (dph) {
      dph.t -= dt;
      dph.x += 30 * dt;
      if (dph.t <= 0) this.dolphin = null;
      else if (!dph.seen && Math.hypot(dph.x - this.player.x, dph.y - this.player.y) < 480) {
        dph.seen = true;
        this.lucky = true;
        this.particles.spawnFloatingText('Cá nược trồi lên thở! Ông bà nói thấy cá nược là hên cả ngày', this.player.x, this.player.y - 70, '#c8e0f0', 12);
      }
    }
    if (this.rainJar) this.rainJar.fill = Math.min(1, this.rainJar.fill + dt * this.weather.intensity / 20);
    if (this.well && this.well.level < 1) {
      const wasDry = this.well.level <= 0;
      this.well.level = Math.min(1, this.well.level + dt * this.weather.intensity / 20);
      if (wasDry && this.well.level > 0) this.particles.spawnFloatingText('Trời mưa, giếng làng đầy nước lại rồi', this.well.x, this.well.y - 50, '#a8d8f0', 12);
    }
    if (this.snakeCd <= 0 && this.player.wadeDepth > 0 && !this.player.isDead && hy.length && this.wildlife.tangled(this.player.x, this.player.y)) {
      this.snakeCd = 25;
      const px = this.player.x;
      const py = this.player.y;
      this.particles.spawnSplash(px + 14, py, 10);
      if (Math.random() < 0.5) {
        this.eat(12);
        this.sound.playPickup();
        this.particles.spawnFloatingText('Chụp được con rắn nước trong đám lục bình: +12 bụng', px, py - 50, '#c8e0a0', 11);
      } else if (this.player.takeDamage(6)) {
        this.fear = Math.min(100, this.fear + 6);
        this.addShake(4, 0.15);
        this.particles.spawnFloatingText('Rắn nước trong lục bình đớp chân! -6', px, py - 50, '#f87171', 11);
      }
    }
    this.updateFear(dt);
    if (this.player.isMoving && !this.player.isDead) {
      this.stepClock -= dt;
      if (this.stepClock <= 0) {
        this.stepClock = 0.26;
        const inPuddle = this.chemistry.sampleAt(this.player.x, this.player.y).surface === CHEM_WATER;
        if (inPuddle) this.player.soakT = Math.max(this.player.soakT, 3);
        this.wildlife.step(this.player.x, this.player.y, this.player.wadeDepth > 0 || inPuddle);
        // Mud flats (or wet feet on any ground) take a footprint
        if (this.player.wadeDepth <= 0 && (delta.elevationAt(this.player.x, this.player.y) < 0.5 || this.player.soakT > 0)) this.wildlife.footprint(this.player.x, this.player.y, false);
        if (Math.hypot(this.dog.x - this.dog.prevX, this.dog.y - this.dog.prevY) > 2 && delta.depthAt(this.dog.x, this.dog.y) < 0.01 && delta.elevationAt(this.dog.x, this.dog.y) < 0.5) this.wildlife.footprint(this.dog.x, this.dog.y, true);
        this.dog.prevX = this.dog.x;
        this.dog.prevY = this.dog.y;
      }
    }
    this.driftTimer -= dt;
    if (this.driftTimer <= 0 && this.drifts.length < 6) {
      this.driftTimer = 14 + Math.random() * 16;
      const night = this.dayCycle.isNight;
      for (let tries = 0; tries < 30; tries++) {
        const x = this.camera.x + (Math.random() - 0.5) * 900;
        const y = this.camera.y + (Math.random() - 0.5) * 600;
        if (delta.depthAt(x, y) < 0.08) continue;
        this.drifts.push({
          id: this.driftId++,
          kind: Math.random() < (night ? 0.7 : 0.35) ? 'DRUM' : 'CRATE',
          x,
          y,
          vx: (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 10),
          life: 90,
          beached: false,
        });
        break;
      }
    }
    const p = this.player;
    for (let i = this.drifts.length - 1; i >= 0; i--) {
      const d = this.drifts[i];
      d.life -= dt;
      if (!d.beached) {
        const nx = d.x + d.vx * dt;
        if (delta.depthAt(nx, d.y) > 0.02) d.x = nx;
        else d.beached = true;
      }
      if (d.kind === 'CRATE' && Math.hypot(d.x - p.x, d.y - p.y) < 38) {
        const got: string[] = [];
        for (let k = 0; k < 2; k++) {
          const r = RES_ORDER[Math.floor(Math.random() * RES_ORDER.length)];
          this.village.res[r]++;
          got.push(RES_NAME[r].toLowerCase());
        }
        this.sound.playPickup();
        this.particles.spawnFloatingText(`Vớt thùng hàng: ${got.join(', ')}`, d.x, d.y - 30, '#e8d07a', 12);
        this.bumpRequest('CRATE');
        if (Math.random() < 0.2) this.giveAttachment('Trong thùng hàng trôi sông có');
        this.drifts.splice(i, 1);
        continue;
      }
      if (d.life <= 0) {
        this.drifts.splice(i, 1);
        if (d.kind === 'LANTERN') this.rebuildLightPoints();
      }
    }
  }

  private updateFear(dt: number) {
    const p = this.player;
    for (const n of this.nests) {
      // Running right up to them is enough to stir them; walking is quiet
      if (!n.awake && Math.hypot(n.x - p.x, n.y - p.y) < 70 && p.isDashing) this.wakeNest(n, 'Bước chân rầm rập đánh thức cả ổ!');
    }
    const night = this.dayCycle.isNight;
    this.jarT = Math.max(0, this.jarT - dt);
    this.player.gear.jar = this.jarT > 0 ? this.jarT : this.fireflyJars > 0 ? 1 : 0;
    const lit = this.jarT > 0 || this.fireflyJars > 0 || this.isInLanternLight(p.x, p.y) || this.parallax.campfires.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < 190);
    // Hiding: thick cover, no light on you, no noise lately. A lightning flash lights you up too.
    if (p.isDashing) this.noiseT = Math.max(this.noiseT, 1.2);
    this.noiseT = Math.max(0, this.noiseT - dt);
    const d = this.terrain.delta;
    // Út Bóng hides in any dark corner; everyone else needs a bush
    const cover =
      p.operator.id === 'PHANTOM' ||
      (!!d && d.palms.some((t) => t.kind !== 'PALM' && Math.abs(t.x - p.x) < 34 && Math.abs(t.y - p.y) < 24)) ||
      !!this.tallGrass?.coverAt(p.x, p.y, (x, y) => this.grassBurnt(x, y)) ||
      this.haystacks.some((h) => Math.abs(h.x - p.x) < 26 && Math.abs(h.y - p.y) < 18) ||
      // caked in mud from head to toe and standing stock still, you pass for a lump of the bank
      (p.grime.mud > 0.7 && !p.isMoving && !!d && d.elevationAt(p.x, p.y) < 0.6);
    const wasHidden = this.hidden;
    this.hidden = night && cover && !lit && this.nightOmens.event !== 'TRANG_RAM' && !this.player.attachments.has('LAMP') && this.noiseT <= 0 && !p.isDead;
    if (!this.hidden) {
      this.lastSeenX = p.x;
      this.lastSeenY = p.y;
    } else if (!wasHidden) {
      this.particles.spawnFloatingText('Núp kỹ...', p.x, p.y - 60, '#a8c8a0', 11);
      this.narrator.say('HIDE');
    }
    let rate: number;
    if (!night) rate = -12;
    if (this.stormActive && !night) {
      const inDinh = !!this.dinh && Math.hypot(this.dinh.x - p.x, this.dinh.y - p.y) < 220;
      rate = inDinh ? -12 : 6;
      if (!inDinh && this.fear > 60 && Math.random() < dt * 0.2) this.particles.spawnFloatingText('Gió quật ngã cây, mưa xối xả — mau vô đình!', p.x, p.y - 70, '#c8d8e8', 11);
    }
    else if (this.atHearth() && night) rate = -12;
    else if (this.songBoat && night && Math.hypot(this.songBoat.x - p.x, this.songBoat.y - p.y) < 220) rate = -8;
    else if (lit) rate = -5;
    else {
      rate = 1.5;
      let near = 0;
      for (const z of this.zombieGrid.queryInto(p.x, p.y, 160, this.scratchTrap)) if (!z.isDead) near++;
      rate += Math.min(6, near * 1.5);
      if (this.nightOmens.event === 'SUONG' || this.nightOmens.event === 'KHONG_TRANG') rate += 1.5;
      if (this.nightOmens.event === 'TRANG_RAM') rate *= 0.5;
      if (this.foxT > 0) rate *= 0.5;
      if (this.player.attachments.has('LAMP')) rate *= 0.5;
      if (this.silkShirt) rate *= 0.85;
      if (this.blessedNight === this.nightNumber) rate *= 0.5;
      if (this.taoBlessNight === this.nightNumber) rate *= 0.5;
      if (this.starBlessNight === this.nightNumber) rate *= 0.5;
      if (this.drumNight === this.nightNumber) rate *= 0.75;
      if (this.cheerNight === this.nightNumber) rate *= 0.5;
      if (this.village.traps.some((t) => t.kind === 'CHUONG_GIO' && Math.hypot(t.x - p.x, t.y - p.y) < 220)) rate *= 0.5;
      if (this.dinh && this.dinhLv >= 2 && Math.hypot(this.dinh.x - p.x, this.dinh.y - p.y) < 320) rate *= 0.5;
      if (Math.hypot(this.dog.x - p.x, this.dog.y - p.y) < 90 && this.dog.state !== 'DAZED') rate *= 0.55;
    }
    if (rate > 0 && this.character) rate *= 1 - this.character.attrs.GAN * 0.07;
    if (this.resolve === 'GAN') rate = Math.min(rate, 0) - 5;
    this.fear = Math.max(this.resolve === 'HOANG' ? 60 : 0, Math.min(100, this.fear + rate * dt));
    if (this.resolve === 'NONE' && night && this.fear >= 99.5 && !p.isDead) {
      if (Math.random() < 0.25) {
        this.resolve = 'GAN';
        this.fear = 0;
        this.sound.playAchievement();
        this.addShake(4, 0.3);
        this.ui.showEventBanner('🔥 GAN LÌ! Sợ tới tận cùng thì hết biết sợ. Tới sáng: bắn mạnh hơn, máu tự hồi.', 4500);
      } else {
        this.resolve = 'HOANG';
        this.sound.playWhisper();
        this.addShake(8, 0.6);
        this.ui.showEventBanner('😱 HOẢNG LOẠN! Tay run bần bật, tim đập loạn. Tới sáng: ngắm lệch, bắn yếu đi.', 4500);
      }
    }
    if (this.resolve === 'GAN' && !p.isDead) p.health = Math.min(p.maxHealth, p.health + dt * 1.5);
    // Hallucinations: drowned silhouettes at the edge of sight that are gone when you look closer
    if (this.fear > 78 && this.starBlessNight !== this.nightNumber && this.ghosts.length < 3 && Math.random() < dt * 0.6) {
      const a = Math.random() * Math.PI * 2;
      this.ghosts.push({ x: p.x + Math.cos(a) * 220, y: p.y + Math.sin(a) * 150, t: 0, life: 2.5 });
    }
    for (const g of this.ghosts) {
      g.t += dt;
      if (Math.hypot(g.x - p.x, g.y - p.y) < 90) g.life = Math.min(g.life, g.t + 0.15);
    }
    this.ghosts = this.ghosts.filter((g) => g.t < g.life && this.fear > 40);
    this.whisperT -= dt;
    if (this.fear > 60 && this.whisperT <= 0) {
      this.whisperT = 4 + Math.random() * 5;
      this.sound.playWhisper();
    }
  }

  /** Smoke from kitchen fires at dawn and dusk, and laundry lines by day */
  private renderVillageLife(ctx: CanvasRenderingContext2D) {
    const d = this.terrain.delta;
    if (!d) return;
    const t = this.dayCycle.time01;
    const cooking = t < 0.12 || (t > 0.4 && t < 0.56);
    const wind = this.weather.wind;
    for (const h of d.houses) {
      if (!this.camera.isVisible(h.x + h.w / 2, h.y, h.w + 100)) continue;
      if (cooking) {
        const cx = h.x + h.w * 0.72;
        const cy = h.y - 70;
        for (let i = 0; i < 6; i++) {
          const k = (this.runClock * 0.35 + i / 6 + h.x * 0.001) % 1;
          const s = 4 + Math.round(k * 5) * 2;
          ctx.globalAlpha = 0.35 * (1 - k);
          ctx.fillStyle = '#c8c4bc';
          ctx.fillRect(Math.round((cx + k * 40 * (0.4 + wind) + Math.sin(k * 6 + i) * 4) / 2) * 2 - s / 2, Math.round((cy - k * 90) / 2) * 2, s, s);
        }
        ctx.globalAlpha = 1;
      }
      if (!this.dayCycle.isNight) {
        // Clothesline between two bamboo poles beside the house
        const lx = h.x + h.w + 10;
        const ly = h.y + h.h - 6;
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(lx, ly - 34, 2, 34);
        ctx.fillRect(lx + 60, ly - 34, 2, 34);
        ctx.fillStyle = 'rgba(220, 210, 190, 0.8)';
        for (let x = 0; x < 60; x += 2) ctx.fillRect(lx + x, ly - 32 + Math.round(Math.sin((x / 60) * Math.PI) * 2) * 2, 2, 1);
        const cloth = ['#3d5488', '#c84a3a', '#e8e0c8'];
        cloth.forEach((c, i) => {
          const sway = Math.round(Math.sin(this.runClock * 2 + i + h.x) * (1 + wind)) * 2;
          ctx.fillStyle = c;
          ctx.fillRect(lx + 8 + i * 16 + sway, ly - 30, 10, i === 2 ? 8 : 12);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
          ctx.fillRect(lx + 8 + i * 16 + sway + 8, ly - 30, 2, i === 2 ? 8 : 12);
        });
        // Chim se dau tren noc mai, nhay qua nhay lai (0-2 con, co dinh theo nha)
        const F = houseFacadeH(h.style ?? 0);
        const ridgeY = h.y - F - 8 + Math.round((h.h + 16) * 0.38);
        const nBird = (h.x * 7 + h.w) % 3;
        for (let bi = 0; bi < nBird; bi++) {
          const bx = Math.round((h.x + h.w * (0.3 + bi * 0.35)) / 2) * 2;
          const hop = Math.floor(this.runClock * 2 + bi + h.x) % 5 === 0 ? 4 : 0;
          const by = Math.round((ridgeY - hop) / 2) * 2;
          CS.drawSparrow(ctx, bx, by, bi % 2 ? 1 : -1, hop > 0 ? 1 : 0);
        }
      }
    }
    // Ba nau an ben bep lua luc nau com (sang som / chieu toi), ba giat do ben bo gan ben
    const fire = this.parallax.campfires[0];
    if (cooking && fire && !this.dayCycle.isNight && this.camera.isVisible(fire.x, fire.y, 120)) {
      drawVillager(ctx, fire.x - 46, fire.y + 30, 'COOK', this.runClock, true);
    }
    if (!this.dayCycle.isNight) {
      const pier = d.layout.boardwalks[0];
      if (pier && this.camera.isVisible(pier.x + pier.w / 2, pier.y + pier.h, 160)) {
        // Tim cho kho ven bo gan dau ben: di tu dau ben ve phia lang cho toi khi het nuoc
        let wx = pier.x + pier.w / 2 + 30;
        let wy = pier.y + pier.h - 10;
        for (let k = 0; k < 12; k++) {
          if (d.depthAt(wx, wy) < 0.05) break;
          wx += (d.village.x - wx) * 0.15;
          wy += (d.village.y - wy) * 0.15;
        }
        if (d.depthAt(wx, wy) < 0.05) drawVillager(ctx, Math.round(wx / 2) * 2, Math.round(wy / 2) * 2, 'WASH', this.runClock, true);
      }
    }
    // Tre choi da cau o san lang ban ngay: qua cau bay vong giua hai dua tre
    if (!this.dayCycle.isNight && this.kids.length >= 2) {
      const k0 = this.kids[0];
      const k1 = this.kids[1];
      if (this.camera.isVisible(k0.x, k0.y, 120) && this.camera.isVisible(k1.x, k1.y, 120)) {
        const kk = (this.runClock * 0.45 + k0.seed) % 1;
        const sx = Math.round((k0.x + (k1.x - k0.x) * kk) / 2) * 2;
        const sy = Math.round((k0.y + (k1.y - k0.y) * kk - Math.sin(kk * Math.PI) * 44) / 2) * 2;
        const gy = Math.round((k0.y + (k1.y - k0.y) * kk) / 2) * 2;
        ctx.fillStyle = 'rgba(10, 14, 8, 0.3)';
        ctx.fillRect(sx - 4, gy, 8, 2); // bong qua cau tren san
        ctx.fillStyle = '#f0ead8';
        ctx.fillRect(sx - 2, sy - 6, 4, 4); // long vu trang
        ctx.fillStyle = '#c8281e';
        ctx.fillRect(sx - 2, sy - 2, 4, 2); // de cau do
      }
    }
    for (const c of this.coconuts) {
      const x = Math.round(c.x / 2) * 2;
      const y = Math.round(c.y / 2) * 2;
      const hy = y - Math.round(c.h / 2) * 2;
      ctx.fillStyle = 'rgba(10, 14, 8, 0.35)';
      ctx.fillRect(x - 6, y, 12, 2);
      ctx.fillStyle = '#2a1e0e';
      ctx.fillRect(x - 6, hy - 10, 12, 10);
      ctx.fillStyle = '#6a8a2a';
      ctx.fillRect(x - 4, hy - 10, 8, 8);
      ctx.fillStyle = '#9ac25a';
      ctx.fillRect(x - 4, hy - 10, 4, 2);
    }
    if (this.hook) {
      // Rope from the hand to the hook, a barbed iron head at the end
      const h = this.hook;
      const hx = h.x;
      const hy = h.y - (h.zombie ? 24 : h.drift ? 8 : AIM_HEIGHT);
      drawPixelLine(ctx, this.player.x, this.player.y - AIM_HEIGHT, hx, hy, '#c8b07a', 2);
      ctx.fillStyle = '#1a1612';
      ctx.fillRect(Math.round(hx / 2) * 2 - 4, Math.round(hy / 2) * 2 - 4, 8, 8);
      ctx.fillStyle = '#b8bcc0';
      ctx.fillRect(Math.round(hx / 2) * 2 - 2, Math.round(hy / 2) * 2 - 2, 4, 4);
    }
    if (this.maDa > 0) {
      // Pale drowned arms breaking the surface around the ankles: forearm, wrist, clawing fingers
      const p = this.player;
      const k = Math.min(1, (1.8 - this.maDa) / 0.25);
      const grip = Math.floor(this.runClock * 6) % 2;
      const arms = [
        [-22, 4, 1],
        [-10, 10, -1],
        [10, 8, 1],
        [20, 2, -1],
      ];
      for (const [ox, oy, lean] of arms) {
        const hx = Math.round((p.x + ox) / 2) * 2;
        const hy = Math.round((p.y + oy) / 2) * 2;
        const up = Math.round((k * 18) / 2) * 2;
        // dark ring of disturbed water
        ctx.fillStyle = 'rgba(10, 20, 22, 0.55)';
        ctx.fillRect(hx - 6, hy - 2, 14, 4);
        // forearm, leaning in toward the legs
        for (let s = 0; s < up; s += 2) {
          const ax = hx + Math.round(((s / 18) * lean * 4) / 2) * 2;
          ctx.fillStyle = '#121a18';
          ctx.fillRect(ax - 2, hy - s - 2, 8, 2);
          ctx.fillStyle = s % 6 === 4 ? '#8a9e90' : '#a8bcae';
          ctx.fillRect(ax, hy - s - 2, 4, 2);
        }
        // hand and fingers, clenching
        const tx = hx + lean * 4;
        const ty = hy - up - 2;
        ctx.fillStyle = '#121a18';
        ctx.fillRect(tx - 4, ty - 6, 12, 6);
        ctx.fillStyle = '#c8d8cc';
        ctx.fillRect(tx - 2, ty - 4, 8, 4);
        ctx.fillStyle = '#d8e8dc';
        for (let f = 0; f < 3; f++) ctx.fillRect(tx - 2 + f * 3, ty - (grip ? 8 : 6), 2, 2);
        ctx.fillStyle = '#5a2a2a';
        ctx.fillRect(tx - 2, ty - 4, 2, 2);
      }
    }
    if (this.flood && this.flood.phase === 'WAVE' && this.terrain.delta) {
      const d = this.terrain.delta;
      const fx = Math.round(this.flood.front / 2) * 2;
      if (Math.abs(fx - this.camera.x) < this.camera.virtualWidth * 2 + 260) {
        const top = Math.round((this.camera.y - this.camera.virtualHeight * 1.2) / 4) * 4;
        const bot = top + Math.round(this.camera.virtualHeight * 2.4);
        const t = this.runClock;
        for (let y = top; y < bot; y += 4) {
          if (d.elevationAt(fx, y) >= 0.58) continue;
          const j = Math.round(Math.sin(y * 0.09 + t * 7) * 3) * 2;
          const h = 34 + Math.round(Math.sin(y * 0.05 + t * 3) * 4) * 2; // height of the wall at this row
          // A wide churn of brown flood water behind the wall, streaked with foam
          ctx.fillStyle = 'rgba(84, 74, 50, 0.9)';
          ctx.fillRect(fx - 170 + j, y, 140, 4);
          if ((y / 4 + Math.floor(t * 8)) % 3 === 0) {
            ctx.fillStyle = 'rgba(200, 214, 210, 0.55)';
            ctx.fillRect(fx - 160 + j + ((y * 13) % 90), y, 18, 2);
          }
          // The wall itself, standing up out of the 3/4 ground: dark body, lighter face, a curling white crest
          ctx.fillStyle = '#3a4a3e';
          ctx.fillRect(fx - 34 + j, y - h, 26, h + 4);
          ctx.fillStyle = '#5a7468';
          ctx.fillRect(fx - 12 + j, y - h + 6, 10, h - 2);
          ctx.fillStyle = '#9ab8b0';
          ctx.fillRect(fx - 6 + j, y - h + 4, 6, h - 4);
          ctx.fillStyle = '#e8f4f4';
          ctx.fillRect(fx - 20 + j, y - h - 4, 20, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(fx + j, y - h - 2, 8, 6); // the lip curling forward
          ctx.fillRect(fx + 6 + j, y - h + 4, 4, 4);
          // Spray thrown ahead and up off the crest
          if ((y / 4 + Math.floor(t * 14)) % 4 === 0) {
            ctx.fillStyle = 'rgba(240, 250, 255, 0.85)';
            const k = (t * 1.7 + y * 0.013) % 1;
            ctx.fillRect(fx + 8 + j + Math.round(k * 20) * 2, y - h - 8 - Math.round(k * 10) * 2, 4, 4);
          }
          // Foam boiling at the foot of the wall
          ctx.fillStyle = 'rgba(230, 242, 244, 0.9)';
          ctx.fillRect(fx - 8 + j, y, 18, 4);
        }
      }
    }
    if (this.macheteT > 0) {
      // A bright crescent sweeping across the aim, fading as it finishes
      const p = this.player;
      const k = 1 - this.macheteT / (this.meleeEquip === 'BUA' ? 0.28 : 0.18);
      renderSwing(ctx, this.meleeEquip, p.x, p.y, this.macheteAng, k);
    }
    // Fear hallucinations
    for (const g of this.ghosts) {
      const a = Math.min(1, g.t / 0.4) * Math.max(0, 1 - (g.t - (g.life - 0.5)) / 0.5) * 0.45;
      SP.drawHallucination(ctx, Math.round(g.x / 2) * 2, Math.round(g.y / 2) * 2, a);
    }
  }

  /** Noise (a gunshot, an explosion) wakes any sleeping nest within earshot */
  private alertNests(x: number, y: number, radius: number) {
    for (const n of this.nests) if (!n.awake && Math.hypot(n.x - x, n.y - y) < radius) this.wakeNest(n, 'Tiếng động đánh thức cả ổ Người Chìm!');
  }

  private wakeNest(n: Nest, why: string) {
    n.awake = true;
    for (let i = 0; i < n.sleepers; i++) {
      const a = (i / n.sleepers) * Math.PI * 2 + n.seed;
      const z = new Zombie(this.spawner.nextZombieId++, n.x + Math.cos(a) * 44, n.y + Math.sin(a) * 18, i === 0 ? ZombieType.TANK : i % 3 === 0 ? ZombieType.RUNNER : ZombieType.WALKER, 1);
      z.emergeTimer = 0.6 + i * 0.1;
      this.zombies.push(z);
    }
    this.sound.playBossRoar();
    this.addShake(6, 0.3);
    this.particles.spawnFloatingText(why, n.x, n.y - 60, '#ff8a7a', 14);
  }

  private explodeDrum(d: Drift) {
    this.drifts.splice(this.drifts.indexOf(d), 1);
    this.triggerExplosion(d.x, d.y, 120, 180, false, false, false);
    this.particles.spawnFloatingText('THÙNG DẦU NỔ!', d.x, d.y - 40, '#ffb04a', 14);
  }

  private charmsOnKill(z: Zombie) {
    const charms = this.village.charms;
    if (!charms.length) return;
    if (charms.includes('DOM_DOM') && this.fireflyLights.length < 12) {
      this.fireflyLights.push({ x: z.x, y: z.y - 10, life: 7 });
      this.rebuildLightPoints();
    }
    if (charms.includes('LUOI_CAU') && Math.random() < 0.18) {
      const r = Math.random();
      const k = r < 0.45 ? 'TRE' : r < 0.85 ? 'SAT' : 'DUA';
      this.village.res[k]++;
      this.particles.spawnFloatingText(`+1 ${RES_NAME[k].toLowerCase()}`, z.x, z.y - 30, '#e8d07a', 11);
    }
    if (charms.includes('CHUONG_DONG')) {
      this.charmKillCount++;
      if (this.charmKillCount % 12 === 0) {
        this.sound.playAchievement();
        this.addShake(5, 0.2);
        for (const o of this.zombieGrid.queryInto(this.player.x, this.player.y, 220, this.scratchTrap)) if (!o.isDead) o.applyStun(1.6);
        const scr = this.camera.worldToScreen(this.player.x, this.player.y);
        this.glCompositor.addShockwave(scr.x, scr.y, 200, 0.6, 0.3);
        this.particles.spawnFloatingText('🔔 CHUÔNG NGÂN!', this.player.x, this.player.y - 50, '#e8c04a', 15);
      }
    }
  }

  /** Hand the player a charm they don't have yet */
  private giveCharm(source: string) {
    const left = CHARM_ORDER.filter((c) => !this.village.charms.includes(c));
    if (!left.length) return;
    const id: CharmId = left[Math.floor(Math.random() * left.length)];
    this.village.charms.push(id);
    if (id === 'HAT_SEN') {
      this.player.maxHealth += 30;
      this.player.health += 30;
    }
    this.ui.showNoteCard(`${source}: ${CHARMS[id].name}`, CHARMS[id].desc, true, this.village.charms.length, CHARM_ORDER.length, `Bùa · ${this.village.charms.length}/${CHARM_ORDER.length}`);
  }

  private tryContextInteract() {
    if (this.tryDeltaInteract()) return;
    if (this.tryVillageInteract()) return;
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
          this.particles.spawnFloatingText(inMud ? `⚡${dmg} DÍNH NƯỚC!` : `⚡${dmg}`, z.x, z.y - 16, '#38bdf8', 13);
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
        this.particles.spawnFloatingText(`Cổng laser hồi ${Math.ceil(laser.cooldown)} giây`, laser.switchX, laser.switchY - 26, '#94a3b8', 12);
        return;
      }
      laser.activeTimer = laser.maxActiveTime;
      laser.cooldown = laser.maxCooldown;
      this.sound.playTeslaZap();
      this.particles.spawnFloatingText('CỔNG LASER ĐÃ BẬT!', laser.switchX, laser.switchY - 26, '#e879f9', 13);
      return;
    }

    const door = this.terrain.findNearestBlastDoor(this.player.x, this.player.y, 90);
    if (door) {
      if (door.closedTimer > 0 || door.cooldown > 0) {
        this.particles.spawnFloatingText(`Cửa thép hồi ${Math.ceil(door.cooldown)} giây`, door.switchX, door.switchY - 26, '#94a3b8', 12);
        return;
      }
      door.closedTimer = door.maxClosedTime;
      door.cooldown = door.maxCooldown;
      this.flowField.markDirty();
      this.sound.playMinePlace();
      this.particles.spawnFloatingText('CỬA THÉP ĐÃ ĐÓNG!', door.switchX, door.switchY - 26, '#2de2e6', 13);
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
          this.particles.spawnFloatingText('📡 GIẢI MÃ XONG! +$180 · +1 THÁP · +8 NGỌC TRAI', u.x, u.y - 25, '#22d3ee', 15);
          this.ui.showEventBanner('📡 ĐÃ GIẢI MÃ SÓNG ĐÀI! +$180 · +8 NGỌC TRAI', 3200);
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
            this.lastHitBy = 'axit phun';
            this.addShake(4, 0.15);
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
        b.z = this.terrain.delta ? 34 : 14;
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
    const scarecrows = this.village.traps.filter((t) => t.kind === 'BU_NHIN' && t.life > 0);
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
      const wadeDelta = this.terrain.delta;
      z.wadeDepth = wadeDelta ? Math.min(z.radius * 1.4, wadeDelta.depthAt(z.x, z.y) * 130) : 0;
      if (wadeDelta && z.type !== ZombieType.BOSS && z.wadeDepth > 8) z.x += this.riverCurrent(z.x, z.y) * dt;
      // Người Chìm are at home in the river: deep water barely slows them, unlike the player
      if (z.wadeDepth > 0) z.speedMultiplier = Math.max(z.speedMultiplier, 0.75);
      if (z.emergeTimer > 0) {
        z.emergeTimer -= dt;
        z.speedMultiplier *= 0.15;
      }
      // Người Chìm shy away from lantern light
      if (this.lanternLights.length > 0 && this.isInLanternLight(z.x, z.y)) z.speedMultiplier *= 0.6;
      if (z.wadeDepth > 0) {
        z.wetTimer = 4;
        if (z.isBurning) {
          z.isBurning = false;
          z.burnFlashTimer = 0;
          this.particles.spawnFloatingText('xèo', z.x, z.y - 24, '#c8d8e0', 10);
        }
      } else if (z.wetTimer > 0) z.wetTimer -= dt;
      if (z.trapSlow > 0) {
        z.trapSlow -= dt;
        z.speedMultiplier *= 0.3;
      }
      if (z.wadeDepth > 0 && this.wildlife.hyacinths.length && this.wildlife.tangled(z.x, z.y)) z.speedMultiplier *= 0.5;
      if (z.type !== ZombieType.BOSS && this.quicksand.some((q) => Math.hypot(q.x - z.x, (q.y - z.y) * 1.4) < q.r)) z.speedMultiplier *= 0.35;
      if (this.paddies.length && paddyAt(this.paddies, z.x, z.y)?.burnt === false) z.speedMultiplier *= 0.65;
      if (this.dayCycle.isNight && this.riverNet && z.type !== ZombieType.BOSS && Math.hypot(z.x - this.riverNet.x, z.y - this.riverNet.y) < 70) z.speedMultiplier *= 0.4;
      if (this.drumNight === this.nightNumber) z.speedMultiplier *= 0.8;

      if (doChemTick) {
        if (zChem.onFire) {
          z.isBurning = true;
          z.burnFlashTimer = 0.35;
          z.takeDamage(Math.round(14 * this.adaptMult(z, 'FIRE')));
          if (z.isDead) {
            this.onZombieKilled(z);
            continue;
          }
        } else if (zChem.electrified) {
          z.applyStun(0.32);
          z.takeDamage(Math.round(18 * this.adaptMult(z, 'SHOCK')));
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
      let crow: Trap | null = null;
      let hen: (typeof this.wildlife.hens)[number] | undefined;
      let duck: Duck | undefined;
      if (scarecrows.length && z.type !== ZombieType.BOSS && distToPlayer > 90) {
        let bd = 300 * 300;
        for (const s of scarecrows) {
          const d = (s.x - z.x) ** 2 + (s.y - z.y) ** 2;
          if (d < bd) {
            bd = d;
            crow = s;
          }
        }
      }
      if (crow) {
        const dc = Math.hypot(crow.x - z.x, crow.y - z.y) || 1;
        seekDir = dc < 22 ? { x: 0, y: 0 } : { x: (crow.x - z.x) / dc, y: (crow.y - z.y) / dc };
        if (dc < 30) {
          crow.life -= dt * 9;
          crow.timer = 0.2;
        }
      } else if (hasLure && z.type !== ZombieType.BOSS && MathUtils.distance(z.x, z.y, lureX, lureY) < 520) {
        const dLure = MathUtils.distance(z.x, z.y, lureX, lureY) || 1;
        seekDir = { x: (lureX - z.x) / dLure, y: (lureY - z.y) / dLure };
      } else if (this.dayCycle.isNight && distToPlayer > 160 && z.type !== ZombieType.BOSS && this.pen && (duck = this.ducks.find((d) => Math.abs(d.x - z.x) < 150 && Math.abs(d.y - z.y) < 150 && !(this.pen!.gateOpen === false && inPen(this.pen!, d.x, d.y))))) {
        const dd = Math.hypot(duck.x - z.x, duck.y - z.y) || 1;
        seekDir = { x: (duck.x - z.x) / dd, y: (duck.y - z.y) / dd };
        if (dd < 16) {
          this.ducks.splice(this.ducks.indexOf(duck), 1);
          z.stunTimer = Math.max(z.stunTimer, 3);
          this.particles.spawnFloatingText('Mất một con vịt!', duck.x, duck.y - 30, '#ff9a7a', 11);
        }
      } else if (this.dayCycle.isNight && distToPlayer > 160 && z.type !== ZombieType.BOSS && this.wildlife.hens.length && (hen = this.wildlife.hens.find((h) => Math.abs(h.x - z.x) < 150 && Math.abs(h.y - z.y) < 150 && !(this.pen && !this.pen.gateOpen && inPen(this.pen, h.x, h.y))))) {
        const dh = Math.hypot(hen.x - z.x, hen.y - z.y) || 1;
        seekDir = { x: (hen.x - z.x) / dh, y: (hen.y - z.y) / dh };
        if (dh < 16) {
          this.wildlife.killHen(hen);
          z.stunTimer = Math.max(z.stunTimer, 3); // stops to feed
          this.particles.spawnFloatingText('Người Chìm bắt mất một con gà!', hen.x, hen.y - 30, '#ff9a7a', 11);
        }
      } else if (this.bellT > 0 && z.type !== ZombieType.BOSS && distToPlayer > 80 && Math.hypot(this.bellX - z.x, this.bellY - z.y) < 1100) {
        const db = Math.hypot(this.bellX - z.x, this.bellY - z.y) || 1;
        seekDir = db < 40 ? { x: 0, y: 0 } : { x: (this.bellX - z.x) / db, y: (this.bellY - z.y) / db };
      } else if (this.hidden && z.type !== ZombieType.BOSS && distToPlayer > 60) {
        // Lost you: shamble to where you were last seen, then mill about sniffing
        const dl = Math.hypot(this.lastSeenX - z.x, this.lastSeenY - z.y) || 1;
        if (dl > 40) seekDir = { x: (this.lastSeenX - z.x) / dl, y: (this.lastSeenY - z.y) / dl };
        else {
          const a = z.id * 2.3 + this.runClock * 0.7;
          seekDir = { x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.4 };
        }
      } else if (distToPlayer < 105 && hasLOS) {
        const len = distToPlayer || 1;
        seekDir = { x: (px - z.x) / len, y: (py - z.y) / len };
      } else {
        seekDir = this.flowField.sampleDirection(z.x, z.y, px, py);
      }

      const neighbors = this.zombieGrid.queryInto(z.x, z.y, 75, this.scratchNeighbors);
      const zx0 = z.x;
      const zy0 = z.y;
      const action = z.update(dt, seekDir, neighbors, this.playerPosScratch, distToPlayer, hasLOS);
      if (this.pen && fenceBlocks(this.pen, zx0, zy0, z.x, z.y, z.radius * 0.6)) {
        const pen = this.pen;
        const [g0, g1] = gateSpan(pen);
        if (!pen.gateOpen && z.x > g0 - 10 && z.x < g1 + 10 && Math.abs(z.y - (pen.y + pen.h)) < 30) {
          pen.bash += dt;
          if (pen.bash > 4) {
            pen.gateOpen = true;
            pen.bash = 0;
            this.sound.playExplosion();
            this.particles.spawnFloatingText('Người Chìm phá tung cổng chuồng!', pen.x + pen.w / 2, pen.y + pen.h - 40, '#ff8a6a', 12);
          }
        }
        z.x = zx0;
        z.y = zy0;
      }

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
        this.particles.spawnFloatingText('GỌI HỒN!', z.x, z.y - 26, '#e879f9', 12);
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
          this.particles.spawnFloatingText('⚡ ĐỠ ĐÒN!', this.player.x, this.player.y - 34, '#2de2e6', 15);
          if (z.isDead) this.onZombieKilled(z);
        } else if (z.canAttack()) {
          z.onAttack();
          if (this.player.takeDamage(z.config.damage)) {
            this.lastHitBy = z.config.name;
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
          const dmg = Math.round(fire.dps * 0.25 * this.adaptMult(z, 'FIRE'));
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
          this.particles.spawnFloatingText(`-${Math.round(pool.dps * 0.35)} ĐỘC`, this.player.x, this.player.y - 24, '#a3e635', 11);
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
        } else if (!b.isFlame && this.terrain.delta && this.terrain.delta.depthAt(b.x, b.y) > 0.02) this.wildlife.splash(b.x, b.y, false);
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

      if (this.village.charms.includes('ONG_THOI_LUA') && !b.isFlame && this.chemistry.sampleAt(b.x, b.y).surface === CHEM_OIL) {
        this.chemistry.igniteAt(b.x, b.y, 40, 4);
      }
      // Tools, not keys: a lantern post shot down spills burning oil where it falls
      if (this.village.traps.length) {
        const post = this.village.traps.find((t) => t.kind === 'DEN' && MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, t.x, t.y - 34, 12));
        if (post) {
          b.isDead = true;
          this.village.traps.splice(this.village.traps.indexOf(post), 1);
          this.rebuildLightPoints();
          this.chemistry.igniteAt(post.x, post.y, 70, 6);
          this.terrain.addFireZone(post.x, post.y, 70, 6, 55);
          this.sound.playExplosion();
          this.particles.spawnFloatingText('Đèn đổ, dầu bốc cháy!', post.x, post.y - 50, '#ffb04a', 13);
          continue;
        }
      }
      if (this.maLai.length) {
        const m = this.maLai.find((q) => q.state !== 'DEAD' && MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, q.x, q.y, 16));
        if (m) {
          b.isDead = true;
          m.hit(b.isSilver ? b.damage * 2 : b.damage);
          this.particles.spawnFloatingText(b.isSilver ? `ĐẠN BẠC -${Math.round(b.damage * 2)}` : `-${Math.round(b.damage)}`, m.x, m.y - 60, b.isSilver ? '#e8ecf4' : '#e8e0c8', 10);
          continue;
        }
      }
      // Đạn bạc xua tan ma trơi (đạn thường thì bay xuyên qua, ma trơi chỉ là lửa)
      if (this.wisps.count) {
        const mt = this.wisps.list.find((q) => q.state !== 'GONE' && !q.guide && MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, q.x, q.y, 14));
        if (mt && b.isSilver) {
          b.isDead = true;
          mt.state = 'GONE';
          this.particles.spawnFloatingText('Đạn bạc xua tan ma trơi!', mt.x, mt.y - 40, '#e8ecf4', 12);
          continue;
        }
      }
      if (this.hoMay && !this.hoMay.dead && this.hoMay.hitBy(b.prevX, b.prevY, b.x, b.y, MathUtils.segmentIntersectsCircle)) {
        b.isDead = true;
        this.hoMay.hit(b.damage);
        this.particles.spawnFloatingText(`-${Math.round(b.damage)}`, this.hoMay.x, this.hoMay.y - 30, '#e8e0c8', 10);
        continue;
      }
      if (this.stranger && MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, this.stranger.x, this.stranger.y, 14)) {
        b.isDead = true;
        this.resolveStranger(true);
        continue;
      }
      if (this.serpent && this.serpent.exposed) {
        const sp = this.serpent;
        const tx = sp.state === 'STRIKE' && sp.t < 0.6 ? sp.strikeX : sp.x;
        const ty = sp.state === 'STRIKE' && sp.t < 0.6 ? sp.strikeY : sp.y;
        if (MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, tx, ty, 30)) {
          b.isDead = true;
          this.hitSerpent(b.damage, tx, ty);
          continue;
        }
      }
      if (this.drifts.length) {
        const drum = this.drifts.find((d) => d.kind === 'DRUM' && MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, d.x, d.y - 6, 18));
        if (drum) {
          b.isDead = true;
          this.explodeDrum(drum);
          continue;
        }
      }
      const midX = (b.prevX + b.x) * 0.5;
      const midY = (b.prevY + b.y) * 0.5;
      const segHalfLen = MathUtils.distance(b.prevX, b.prevY, b.x, b.y) * 0.5;
      const potentialZombies = this.zombieGrid.queryInto(midX, midY, segHalfLen + b.radius + 42, this.scratchQuery);

      const zombieHits: { z: Zombie; t: number; x: number; y: number }[] = [];
      for (const z of potentialZombies) {
        if (z.isDead || z.untargetable || b.hitZombieIds.has(z.id)) continue;
        // Body capsule: the feet circle plus one a little "behind" it on the ground, matching the
        // tall sprite the cursor actually points at (see AIM_HEIGHT)
        const r = z.radius + b.radius;
        const hit =
          MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, z.x, z.y, r) ??
          MathUtils.segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, z.x, z.y - z.radius * 1.2, r);
        if (hit && hit.t <= minSolidT) {
          zombieHits.push({ z, t: hit.t, x: hit.x, y: hit.y });
        }
      }

      zombieHits.sort((a, c) => a.t - c.t);

      for (const zh of zombieHits) {
        b.hitZombieIds.add(zh.z.id);
        const hitKind: AdaptKind = b.infusion ?? (b.isFlame || b.isDragonBreath ? 'FIRE' : b.isTesla ? 'SHOCK' : b.isExplosive ? 'BLAST' : 'LEAD');
        // Point-blank buckshot throws them off their feet (into the river, if that's behind them)
        const blast = this.terrain.delta && b.distanceTraveled < 110 && this.player.activeWeapon.config.type === WeaponType.SHOTGUN ? 2.6 : 1;
        const muffled = (this.terrain.delta && this.player.attachments.has('SILENCER') ? 0.9 : 1) * (this.resolve === 'GAN' ? 1.3 : this.resolve === 'HOANG' ? 0.8 : 1);
        const silverMult = b.isSilver ? (zh.z.type === ZombieType.BOSS ? 2 : 0.5) : 1;
        zh.z.takeDamage(Math.round(b.damage * muffled * this.adaptMult(zh.z, hitKind) * silverMult * (this.vow === 'LIEU_MANG' ? 1.5 : 1)), b.angle, b.knockback * blast);
        if (blast > 1 && !zh.z.isDead) {
          const lx = zh.z.x + Math.cos(b.angle) * 50;
          const ly = zh.z.y + Math.sin(b.angle) * 50;
          if (this.terrain.delta!.depthAt(lx, ly) > 0.02) {
            zh.z.wetTimer = 8;
            this.wildlife.splash(lx, ly, true);
          }
        }
        if (zh.z.wadeDepth > 0 && this.village.charms.includes('VAY_CA_TRE') && Math.random() < 0.35) {
          this.chemistry.electrifyAt(zh.x, zh.y, 80, 0.7);
          this.particles.spawnLightningArc(zh.x, zh.y - 10, zh.x + (Math.random() - 0.5) * 80, zh.y + (Math.random() - 0.5) * 40, '#bde8ff');
        }

        // Workbench infusions
        if (b.infusion === 'FIRE') {
          zh.z.isBurning = true;
          zh.z.burnFlashTimer = 0.4;
          this.chemistry.igniteAt(zh.x, zh.y, 30, 2.4);
        } else if (b.infusion === 'SHOCK' && !zh.z.isDead) {
          this.triggerTeslaChain(zh.z, Math.round(b.damage * 0.4), 2);
          this.chemistry.electrifyAt(zh.x, zh.y, 40, 0.8);
        } else if (b.infusion === 'BLAST') {
          this.triggerExplosion(zh.x, zh.y, 55, Math.round(b.damage * 0.5), false, false, false);
        }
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
          b.isCrit ? `TRÚNG HIỂM -${b.damage}!` : `-${b.damage}`,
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
      const dmg = Math.round((inMud ? chainDamage * 1.45 : chainDamage) * this.adaptMult(nextTarget, 'SHOCK'));

      this.particles.spawnLightningArc(curr.x, curr.y, nextTarget.x, nextTarget.y, '#22d3ee');
      nextTarget.takeDamage(dmg, MathUtils.angle(curr.x, curr.y, nextTarget.x, nextTarget.y), 70);
      this.particles.spawnFloatingText(inMud ? `⚡${dmg}!` : `⚡${dmg}`, nextTarget.x, nextTarget.y - 14, '#22d3ee', 12);
      if (nextTarget.isDead) this.onZombieKilled(nextTarget);

      curr = nextTarget;
    }
  }

  private onZombieKilled(z: Zombie, fromBarrel: boolean = false) {
    if (z.folk && !z.decoy) {
      const def = FOLK[z.folk.id];
      this.ui.showEventBanner(`📜 ${def.moral}`, 6000);
      for (const d of this.zombies) if (d.decoy) d.isDead = true;
      if (this.folkFlood && this.terrain.delta) {
        this.terrain.delta.floodBoost = Math.max(0, this.terrain.delta.floodBoost - this.folkFlood);
        this.folkFlood = 0;
      }
      this.folkShots = [];
    }
    this.totalKills++;
    if (this.terrain.delta && this.dayCycle.isNight && !this.treasure && z.type !== ZombieType.BOSS && Math.random() < 0.03) {
      this.mapPieces++;
      this.sound.playPickup();
      this.particles.spawnFloatingText(`Nhặt được mảnh bản đồ rách (${this.mapPieces}/3)`, z.x, z.y - 40, '#f0c040', 12);
      if (this.mapPieces >= 3) this.revealTreasure();
    }
    if (this.character) this.gainXp(Math.max(2, z.config.cashValue * 0.6) * (1 + this.meta.data.upgrades.xpRank * 0.1));
    if (this.terrain.delta && Math.hypot(z.x - this.player.x, z.y - this.player.y) < 80) this.player.grime.blood = Math.min(1, this.player.grime.blood + 0.04);
    this.events.emit('zombie-killed', { zombie: z, fromBarrel });
    if (this.terrain.delta && this.dayCycle.isNight) {
      this.diary.noteKill();
      if (this.dare?.kind === 'KILLS') this.dare.n++;
      this.bumpRequest('KILLS');
      if (++this.nightKillsTold % 40 === 0) this.narrator.say('KILLS');
    }
    if (this.terrain.delta && z.type !== ZombieType.BOSS) {
      // The drowned come apart into the river water they were made of: a gush and a dark wet stain
      this.wildlife.splash(z.x, z.y, true);
      this.particles.addBloodDecal(z.x, z.y + 2, 10 + z.radius * 0.4, '#1e2418');
      this.particles.addBloodDecal(z.x + 8, z.y + 4, 6, '#2a3424');
    }
    if (this.terrain.delta) {
      const w = this.player.activeWeapon.config.type;
      const inf = this.player.activeWeapon.infusion;
      const kind: Exclude<AdaptKind, 'NONE'> = inf
        ? inf
        : fromBarrel || w === WeaponType.GRENADE_LAUNCHER
        ? 'BLAST'
        : z.isBurning || w === WeaponType.FLAMETHROWER
          ? 'FIRE'
          : w === WeaponType.TESLA_CANNON
            ? 'SHOCK'
            : 'LEAD';
      this.nightKills[kind]++;
    }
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
    if (qualityGates(this.graphicsQuality).combatSparks) {
      const boss = z.type === ZombieType.BOSS || (z.folk && !z.decoy);
      this.particles.spawnSparks(z.x, z.y, boss ? 16 : 6);
      this.particles.spawnSmokePuff(z.x, z.y, boss ? 10 : 3);
    }
    // Giet trum: slow-motion nhe 1 s (bulletTime co san) + hit-stop + song xung —
    // khoanh khac ha trum phai cam duoc nhu dien anh, khong chi them so diem.
    if (z.type === ZombieType.BOSS || (z.folk && !z.decoy)) {
      this.player.bulletTimeTimer = Math.max(this.player.bulletTimeTimer, 1.0);
      this.hitStopTimer = 0.08;
      this.glCompositor.triggerImpulse(0.6);
      const scr = this.camera.worldToScreen(z.x, z.y);
      this.glCompositor.addShockwave(scr.x, scr.y, 220, 0.9, 0.4);
    }

    if (fromBarrel) {
      this.meta.data.totalBarrelKills++;
      if (this.meta.data.totalBarrelKills >= 25) this.tryUnlockAchievement('BARREL_BOOM');
    }

    this.combo = Math.min(35, this.combo + 1);
    this.comboTimer = this.comboMaxTime;

    if (this.combo >= 12 && !this.player.isOverdrive) {
      this.player.isOverdrive = true;
      this.ui.showEventBanner('🔥 MÁU NÓNG LÊN ĐẦU! Bắn nhanh hơn, chạy lẹ hơn', 2500);
    }
    if (this.combo >= 15) this.tryUnlockAchievement('COMBO_15');
    if (this.combo >= 30) this.tryUnlockAchievement('COMBO_30');

    const eliteMult = z.affix !== 'NONE' ? 2 : 1;
    const points = z.config.scoreValue * eliteMult * this.combo;
    this.score += points;
    if (this.hasPurse(z)) {
      const bag = 20 + Math.floor(Math.random() * 20);
      this.player.cash += bag;
      this.particles.spawnFloatingText(`Túi bạc của nó rơi ra: +$${bag}`, z.x, z.y - 60, '#ffe080', 12);
    }
    this.player.cash += (this.lucky ? 1.15 : 1) * (this.feastNight === this.nightNumber && this.dayCycle.isNight ? 2 : 1) * (this.character ? 1 + this.character.attrs.LOC * 0.06 : 1) * z.config.cashValue * eliteMult * (this.nightOmens.event === 'TRANG_MAU' ? 2 : 1) * (this.vow === 'CANH_CHUNG' ? 0 : 1);
    this.bioShardsEarnedRun += z.config.bioValue * eliteMult;

    if (this.player.modifiers.lifeOnKill > 0) {
      this.player.heal(this.player.modifiers.lifeOnKill);
    }

    const scoreColor = this.combo >= 5 ? '#fbbf24' : '#e2e8f0';
    const text = this.combo > 1 ? `+${points} (x${this.combo})` : `+${points}`;
    this.particles.spawnFloatingText(text, z.x, z.y - 22, scoreColor, 13);

    if (z.type === ZombieType.EXPLODER && this.isWet(z)) {
      // A soaked gas bloater only fizzles
      this.particles.spawnFloatingText('Xì hơi...', z.x, z.y - 30, '#9fc4c8', 12);
      this.particles.spawnSplash(z.x, z.y, 50);
    } else if (z.type === ZombieType.EXPLODER || z.affix === 'BLAZING') {
      this.triggerExplosion(z.x, z.y, 140, 100, z.type === ZombieType.EXPLODER, z.affix === 'BLAZING');
    } else if (z.type === ZombieType.BOSS) {
      this.meta.data.totalBossKills++;
      this.tryUnlockAchievement('BOSS_SLAYER');
      if (z.id === this.ghostKingId) {
        const kingBonus = 3 * z.config.cashValue;
        this.player.cash += kingBonus;
        this.ghostKingId = -1;
        this.giveCharm('Vua hội ma');
        this.ui.showEventBanner(`👑 HẠ VUA HỘI MA! Gấp 5 tiền (+$${kingBonus}) + 1 bùa hiếm. Đêm hội tàn rồi.`, 5000);
      } else {
        this.ui.showEventBanner('🏆 ĐÃ HẠ TRÙM! +$240 · +18 NGỌC TRAI', 3500);
      }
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
    if (this.nests.length) this.alertNests(x, y, 420);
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
        const finalDmg = Math.floor(damage * falloff * this.adaptMult(z, 'BLAST'));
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
          this.addShake(5, 0.2);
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
          this.particles.spawnFloatingText('+35 MÁU', this.player.x, this.player.y - 30, '#4ade80', 15);
        } else if (drop.type === DropType.ARMOR) {
          this.player.restoreArmor(35);
          this.particles.spawnFloatingText('+35 ÁO TƠI', this.player.x, this.player.y - 30, '#38bdf8', 15);
        } else if (drop.type === DropType.AMMO) {
          for (let w = 1; w < this.player.weapons.length; w++) {
            this.player.weapons[w].addReserveAmmo(Math.ceil(this.player.weapons[w].config.ammoPackAmount * 0.65));
          }
          this.particles.spawnFloatingText('+ĐẠN', this.player.x, this.player.y - 30, '#fbbf24', 14);
        } else if (drop.type === DropType.CASH) {
          this.player.cash += 35;
          this.particles.spawnFloatingText('+$35', this.player.x, this.player.y - 30, '#facc15', 15);
        } else if (drop.type === DropType.WEAPON_SHOTGUN) {
          this.player.weapons[1].isUnlocked = true;
          this.player.switchWeapon(1);
          this.particles.spawnFloatingText(`CÓ SÚNG MỚI: ${WEAPON_DEFINITIONS[WeaponType.SHOTGUN].name}`, this.player.x, this.player.y - 34, '#fb923c', 16);
        } else if (drop.type === DropType.WEAPON_RIFLE) {
          this.player.weapons[2].isUnlocked = true;
          this.player.switchWeapon(2);
          this.particles.spawnFloatingText(`CÓ SÚNG MỚI: ${WEAPON_DEFINITIONS[WeaponType.RIFLE].name}`, this.player.x, this.player.y - 34, '#38bdf8', 16);
        } else if (drop.type === DropType.WEAPON_GRENADE) {
          this.player.weapons[3].isUnlocked = true;
          this.player.switchWeapon(3);
          this.particles.spawnFloatingText(`CÓ SÚNG MỚI: ${WEAPON_DEFINITIONS[WeaponType.GRENADE_LAUNCHER].name}`, this.player.x, this.player.y - 34, '#f87171', 16);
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
        this.particles.spawnFloatingText('THÙNG TIẾP TẾ! +$120 · +30 ÁO TƠI · +1 THÁP · +6 NGỌC', c.x, c.y - 26, '#facc15', 15);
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
    if (this.terrain.delta) {
      renderRiverBackdrop(ctx, virtW, virtH, this.camera.x, this.camera.y, sc, this.dayCycle.time01, this.weather.intensity, this.runClock, this.nightOmens.event === 'TRANG_MAU');
    } else {
      this.parallax.renderDeepBackdrop(ctx, virtW, virtH, this.camera.x, this.camera.y, this.selectedMap, this.runClock);
    }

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
    // Phan chieu mo cho nha san, ghe, dinh, trau, dan lang: chi vat dung gan
    // mat nuoc (co nuoc ngay duoi chan, trong tam soi cua bong), toi da 12
    // vat/khung, uu tien dinh, ghe roi nha gan nguoi choi nhat. Alpha 0.55
    // trong buffer (hieu luc ~0.29 sau khi ghep o 0.52) de bong mo hon vat that.
    const dw = this.terrain.delta;
    if (dw) {
      let refl = 0;
      const REFL_MAX = 12;
      rctx.globalAlpha = 0.55;
      const flipRefl = (footY: number, draw: () => void): void => {
        rctx.save();
        rctx.translate(0, footY * 2 + 4);
        rctx.scale(1, -1);
        draw();
        rctx.restore();
      };
      const waterBelow = (x: number, footY: number, reach: number): boolean => {
        for (let dy = 24; dy <= reach; dy += 48) if (dw.depthAt(x, footY + dy) > 0) return true;
        return false;
      };
      // Dinh: cao nhat lang, soi bong xuong nuoc neu co nuoc ngay duoi san dinh
      if (this.dinh) {
        const dm = dinhMetrics(this.dinhLv);
        if (this.camera.isVisible(this.dinh.x, this.dinh.y - dm.h / 2, Math.max(dm.w, dm.h) / 2 + 20) && waterBelow(this.dinh.x, this.dinh.y, 240)) {
          refl++;
          const dx = this.dinh.x;
          const dy = this.dinh.y;
          const prayer = this.prayerNight === this.nightNumber || this.prayerNight === this.nightNumber + 1;
          flipRefl(dy, () => this.drawDinh(rctx, dx, dy, prayer));
        }
      }
      // Ghe: xuong ba la, ghe cho, ghe ca sang, ghe don ca, ghe ma — luc nao cung tren nuoc
      for (const b of this.boats) {
        if (refl >= REFL_MAX) break;
        if (!this.camera.isVisible(b.x, b.y, 80)) continue;
        refl++;
        renderBoatReflection(rctx, b, this.runClock);
      }
      for (const b of this.market) {
        if (refl >= REFL_MAX) break;
        if (!this.camera.isVisible(b.x, b.y, 100)) continue;
        refl++;
        renderMarketBoatReflection(rctx, b, this.runClock);
      }
      for (const b of this.morningFish) {
        if (refl >= REFL_MAX) break;
        if (!this.camera.isVisible(b.x, b.y, 100)) continue;
        refl++;
        renderMarketBoatReflection(rctx, b, this.runClock);
      }
      if (this.songBoat && refl < REFL_MAX && this.camera.isVisible(this.songBoat.x, this.songBoat.y, 100)) {
        refl++;
        const sbx = this.songBoat.x;
        const sby = this.songBoat.y;
        const sway = Math.round(Math.sin(this.runClock) * 1);
        flipRefl(sby, () => drawSongBoatSprite(rctx, sbx, sby, sway, this.runClock));
      }
      if (this.ghostBoat && this.ghostBoat.sunk <= 0.6 && refl < REFL_MAX && this.camera.isVisible(this.ghostBoat.x, this.ghostBoat.y, 140)) {
        refl++;
        this.ghostBoat.renderReflection(rctx, this.runClock);
      }
      // Nha san: chi nha co nuoc ngay duoi chan truoc, uu tien nha gan nguoi choi (2 vong)
      for (let pass = 0; pass < 2 && refl < REFL_MAX; pass++) {
        for (const w of this.terrain.walls) {
          if (refl >= REFL_MAX) break;
          if (!w.isStiltHouse) continue;
          const footX = w.x + w.width / 2;
          const footY = w.y + w.height;
          const near = Math.hypot(footX - this.player.x, footY - this.player.y) <= 700;
          if (pass === 0 ? !near : near) continue;
          if (!this.camera.isVisible(footX, footY - 100, Math.max(w.width, 220))) continue;
          if (!waterBelow(footX, footY, 200)) continue;
          refl++;
          renderStiltHouseReflection(rctx, w, this.dayCycle.isNight);
        }
      }
      // Trau va nghe con: chi khi dung gan me nuoc
      if (this.hasBuffalo && refl < REFL_MAX && this.camera.isVisible(this.buffalo.x, this.buffalo.y, 90) && waterBelow(this.buffalo.x, this.buffalo.y, 80)) {
        refl++;
        this.buffalo.renderReflection(rctx, this.runClock, !this.buffalo.riding && !this.dayCycle.isNight && !this.buffalo.isCalf);
      }
      if (this.hasCalf && refl < REFL_MAX && this.camera.isVisible(this.calf.x, this.calf.y, 60) && waterBelow(this.calf.x, this.calf.y, 80)) {
        refl++;
        this.calf.renderReflection(rctx, this.runClock, false);
      }
      // Dan lang dang o ngoai: re, chi lay phan ngan sach con lai
      for (const v of this.people) {
        if (refl >= REFL_MAX) break;
        if (v.state !== 'OUT') continue;
        if (!this.camera.isVisible(v.x, v.y, 60)) continue;
        if (!waterBelow(v.x, v.y, 60)) continue;
        refl++;
        drawPersonReflection(rctx, v, this.runClock);
      }
      rctx.globalAlpha = 1;
    }
    if (this.chemistry.beginWaterReflectionClip(ctx, vLeft, vTop, vW, vH)) {
      const reflGates = qualityGates(this.graphicsQuality);
      this.waterRenderer.compositeRippledScanlines(ctx, 0, virtH, this.runClock, reflGates.softReflections, !reflGates.softReflections);
      this.chemistry.endWaterReflectionClip(ctx, vLeft, vTop, vW, vH, this.runClock);
    }

    this.particles.renderDecals(ctx, vLeft, vTop, vW, vH);
    this.spawner.renderDrops(ctx, this.assets);

    // Layer 2.5: Directional cast shadows from the sun/moon
    const skyState = this.dayCycle.state;
    // Storm clouds soften the sun's cast shadows
    const shadowAlpha = skyState.shadowAlpha * (1 - (this.terrain.delta ? this.weather.intensity : 0) * 0.75);
    if (shadowAlpha > 0.02) {
      const sp = this.shadowPass;
      sp.begin(this.camera, virtW, virtH, skyState.shadowDirX, skyState.shadowDirY, skyState.shadowLength);
      // He bong do chung: nha/dinh/cay/nguoi/Muc/trau/cot den cung do theo huong
      // mat troi (ngay) / mat trang (dem) lay tu dayCycle; Thap tat nhom phu de nhe may yeu.
      const fullShadow = qualityGates(this.graphicsQuality).fullShadows;
      for (const w of this.terrain.walls) {
        if (w.isParapet) continue;
        if (this.camera.isVisible(w.x + w.width * 0.5, w.y + w.height * 0.5, Math.max(w.width, w.height) * 0.6 + 120)) {
          // Nhà đổ bóng đúng chiều cao mặt tiền thật (96-124) thay vì 44 chung:
          // lúc bình minh/hoàng hôn nắng xiên (shadowLength 1.6-1.8) bóng nhà mới dài ra thấy rõ
          sp.castBox(w.x, w.y, w.width, w.height, w.houseStyle === undefined ? WALL_FACADE_H : houseFacadeH(w.houseStyle));
        }
      }
      if (fullShadow) for (const car of this.terrain.carWrecks) {
        if (this.camera.isVisible(car.x + car.width * 0.5, car.y + car.height * 0.5, car.width + 60)) {
          sp.castBox(car.x, car.y, car.width, car.height, 22);
        }
      }
      if (fullShadow) for (const b of this.terrain.barrels) {
        if (!b.isExploded && this.camera.isVisible(b.x, b.y, 80)) sp.castBlob(b.x, b.y, b.radius, 30);
      }
      if (fullShadow) for (const v of this.terrain.cryoVats) {
        if (!v.isShattered && this.camera.isVisible(v.x, v.y, 90)) sp.castBlob(v.x, v.y, v.radius, 44);
      }
      if (fullShadow) for (const t of this.parallax.trees) {
        if (!this.camera.isVisible(t.x, t.y, 300)) continue;
        if (t.kind === 'PALM') sp.castPalm(t.x, t.y, palmShape(t.id).height, 70);
        else sp.castBlob(t.x, t.y, t.kind === 'MANGROVE' ? 40 : 18, t.kind === 'MANGROVE' ? 140 : 40);
      }
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (!z.isDead && this.camera.isVisible(z.x, z.y, z.radius + 80)) sp.castBlob(z.x, z.y, z.radius, z.radius * 2.2);
      }
      if (!this.player.isDead) sp.castBlob(this.player.x, this.player.y, this.player.radius, 40);
      if (fullShadow && this.terrain.delta) {
        for (const v of this.people) {
          if (v.state === 'OUT' && this.camera.isVisible(v.x, v.y, 80)) sp.castBlob(v.x, v.y, 10, 52);
        }
        if (this.camera.isVisible(this.dog.x, this.dog.y, 60)) sp.castBlob(this.dog.x, this.dog.y, 8, 18);
        if (this.hasBuffalo && this.camera.isVisible(this.buffalo.x, this.buffalo.y, 90)) sp.castBlob(this.buffalo.x, this.buffalo.y, 26, 46);
        if (this.hasCalf && this.camera.isVisible(this.calf.x, this.calf.y, 60)) sp.castBlob(this.calf.x, this.calf.y, 14, 26);
        for (const t of this.village.traps) {
          if (t.kind === 'DEN' && this.camera.isVisible(t.x, t.y, 90)) sp.castBlob(t.x, t.y, 6, 64);
        }
        // Vòng 16 — ghe/xuồng dọc sông cũng đổ bóng theo nắng/mặt trăng như dân làng và trâu
        for (const b of this.boats) {
          if (this.camera.isVisible(b.x, b.y, 140)) sp.castBlob(b.x, b.y, 34, 22);
        }
        // Vong 22 — cai thien D: cay trong moi (xoai, ban, dua xiem, dua nuoc, dau) cung do bong theo nang/mat trang
        if (this.mangoTree && this.camera.isVisible(this.mangoTree.x, this.mangoTree.y, 120)) sp.castBlob(this.mangoTree.x, this.mangoTree.y, 18, 90);
        for (const btree of this.banTrees) if (this.nightNumber - btree.day >= 2 && this.camera.isVisible(btree.x, btree.y, 120)) sp.castBlob(btree.x, btree.y, 16, 70);
        if (this.coconutPalm && this.camera.isVisible(this.coconutPalm.x, this.coconutPalm.y, 120)) sp.castPalm(this.coconutPalm.x, this.coconutPalm.y, 200, 70);
        for (const np of this.nipa) if (this.camera.isVisible(np.x, np.y, 120)) sp.castBlob(np.x, np.y, 14, 40);
        if (this.mulberry && this.camera.isVisible(this.mulberry.x, this.mulberry.y, 120)) sp.castBlob(this.mulberry.x, this.mulberry.y, 10, 30);
      }
      // Đình là nhà cao nhất làng: đổ bóng dài theo nắng xiên (chiều cao giới hạn
      // để bóng không nuốt cả làng lúc mặt trời sát chân trời)
      if (this.dinh) {
        const dm = dinhMetrics(this.dinhLv);
        if (this.camera.isVisible(this.dinh.x, this.dinh.y - dm.h / 2, Math.max(dm.w, dm.h) / 2 + 120)) {
          sp.castBox(this.dinh.x - dm.w / 2, this.dinh.y - 40, dm.w, 40, Math.min(dm.h, 170));
        }
      }
      sp.end(ctx, shadowAlpha);
    }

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
      if (this.camera.isVisible(door.x + door.width * 0.5, door.y + door.height * 0.5, Math.max(door.width, door.height) * 0.6 + 40)) {
        this.depthQueue.push(door.y + door.height, 2, door);
      }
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
      if (this.camera.isVisible(t.x, t.y, 80)) this.depthQueue.push(t.y + 4, 7, t);
    }
    for (const gate of this.terrain.laserGates) {
      if (this.camera.isVisible(gate.x + gate.width * 0.5, gate.y + gate.height * 0.5, Math.max(gate.width, gate.height) * 0.6 + 40)) {
        this.depthQueue.push(gate.y + gate.height, 12, gate);
      }
    }
    for (const c of this.parallax.campfires) {
      if (this.camera.isVisible(c.x, c.y, 40)) {
        this.depthQueue.push(c.y, 13, c);
      }
    }
    for (const t of this.parallax.trees) {
      // tall palms reach far above their base: keep drawing them while the crown is on screen
      if (this.camera.isVisible(t.x, t.y, t.kind === 'PALM' ? 320 : t.kind === 'MANGROVE' ? 180 : 60)) {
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
    const deltaWorld = this.terrain.delta;
    const promptPoi = deltaWorld && !this.player.isDead ? deltaWorld.findInteractable(this.player.x, this.player.y, 80) : null;
    if (deltaWorld) {
      for (const poi of deltaWorld.pois) {
        if ((deltaWorld.isExposed(poi) || poi.done) && this.camera.isVisible(poi.x, poi.y, 80)) {
          this.depthQueue.push(poi.y, 15, poi);
        }
      }
    }

    let promptNode: ResNode | null = null;
    if (deltaWorld && !this.player.isDead) {
      if (!promptPoi) promptNode = this.village.nearestNode(this.player.x, this.player.y, 52, (n) => this.nodeUsable(n));
      for (const n of this.village.nodes) if (this.camera.isVisible(n.x, n.y, 60)) this.depthQueue.push(n.y, 16, n);
      for (const t of this.village.traps) if (this.camera.isVisible(t.x, t.y, 60)) this.depthQueue.push(t.kind === 'DEN' ? t.y : t.y - 20, 17, t);
      this.depthQueue.push(this.dog.y, 18, this.dog);
      for (const d of this.drifts) if (this.camera.isVisible(d.x, d.y, 40)) this.depthQueue.push(d.y, 19, d);
      for (const n of this.nests) if (this.camera.isVisible(n.x, n.y, 80)) this.depthQueue.push(n.y, 20, n);
      if (this.serpent && this.camera.isVisible(this.serpent.x, this.serpent.y, 200)) this.depthQueue.push(this.serpent.y, 21, this.serpent);
      for (const gr of this.gear) if (this.camera.isVisible(gr.x, gr.y, 60)) this.depthQueue.push(gr.y, 22, gr);
      if (this.stranger && this.camera.isVisible(this.stranger.x, this.stranger.y, 60)) this.depthQueue.push(this.stranger.y, 23, this.stranger);
      if (this.healer && this.camera.isVisible(this.healer.x, this.healer.y, 80)) this.depthQueue.push(this.healer.y, 50, this.healer);
      if (this.cakeSeller && this.camera.isVisible(this.cakeSeller.x, this.cakeSeller.y, 80)) this.depthQueue.push(this.cakeSeller.y, 51, this.cakeSeller);
      if (this.cheVendor && this.camera.isVisible(this.cheVendor.x, this.cheVendor.y, 80)) this.depthQueue.push(this.cheVendor.y, 52, this.cheVendor);
      if (this.keoVendor && this.camera.isVisible(this.keoVendor.x, this.keoVendor.y, 80)) this.depthQueue.push(this.keoVendor.y, 53, this.keoVendor);
      if (this.granny && this.camera.isVisible(this.granny.x, this.granny.y, 80)) this.depthQueue.push(this.granny.y, 54, this.granny);
      if (this.scholar && this.camera.isVisible(this.scholar.x, this.scholar.y, 80)) this.depthQueue.push(this.scholar.y, 54, this.scholar);
      if (this.starPriestess && this.camera.isVisible(this.starPriestess.x, this.starPriestess.y, 80)) this.depthQueue.push(this.starPriestess.y, 55, this.starPriestess);
      for (const b of this.boats) if (this.camera.isVisible(b.x, b.y, 80)) this.depthQueue.push(b.y, 24, b);
      for (const t of this.tombs) if (this.camera.isVisible(t.x, t.y, 70)) this.depthQueue.push(t.y, 25, t);
      for (const s of this.sluices) if (this.camera.isVisible(s.x, s.y, 80)) this.depthQueue.push(s.y, 26, s);
      for (const b of this.market) if (this.camera.isVisible(b.x, b.y, 100)) this.depthQueue.push(b.y, 27, b);
      for (const b of this.morningFish) if (this.camera.isVisible(b.x, b.y, 100)) this.depthQueue.push(b.y, 27, b);
      if (this.songBoat && this.camera.isVisible(this.songBoat.x, this.songBoat.y, 100)) this.depthQueue.push(this.songBoat.y, 48, this.songBoat);
      if (this.scrapBoat && this.camera.isVisible(this.scrapBoat.x, this.scrapBoat.y, 100)) this.depthQueue.push(this.scrapBoat.y, 59, this.scrapBoat);
      if (this.produceBoat && this.camera.isVisible(this.produceBoat.x, this.produceBoat.y, 100)) this.depthQueue.push(this.produceBoat.y, 59, this.produceBoat);
      if (this.raceStart && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.dayCycle.time01 >= 0.52 && this.dayCycle.time01 < 0.78) {
        const prog = (this.dayCycle.time01 - 0.52) / 0.26;
        const lead = this.raceWon ? 70 : -70;
        this.depthQueue.push(this.raceStart.y, 49, { x: this.raceStart.x + prog * 420 + lead * prog, y: this.raceStart.y, ours: true });
        this.depthQueue.push(this.raceStart.y + 46, 49, { x: this.raceStart.x + prog * 420 - lead * prog, y: this.raceStart.y + 46, ours: false });
      }
      for (const m of this.maLai) if (this.camera.isVisible(m.x, m.y, 80)) this.depthQueue.push(m.y, 28, m);
      for (const d of this.ducks) if (this.camera.isVisible(d.x, d.y, 30)) this.depthQueue.push(d.y, 29, d);
      // Ga (va trung) sort theo chan trong DepthQueue nhu vit/dan lang: truoc day
      // renderHens ve sau ca depth queue nen ga luon nam tren moi thu, ke ca mai nha.
      for (const h of this.wildlife.hens) if (this.camera.isVisible(h.x, h.y, 30)) this.depthQueue.push(h.y, 56, h);
      for (const e of this.wildlife.eggs) if (this.camera.isVisible(e.x, e.y, 20)) this.depthQueue.push(e.y, 57, e);
      const cast = !promptPoi && !promptNode ? (this.fishing.isFishing ? null : this.fishing.castSpot(this.player, this.terrain.delta)) : null;
      const promptPaddy = !promptPoi && !this.dayCycle.isNight ? paddyAt(this.paddies, this.player.x, this.player.y) : null;
      const promptGear = !promptPoi ? this.gear.find((x) => Math.hypot(x.x - this.player.x, x.y - this.player.y) < 44) : undefined;
      const promptNest = !promptPoi && !promptGear ? this.nests.find((n) => !n.looted && Math.hypot(n.x - this.player.x, n.y - this.player.y) < 46) : undefined;
      const promptTomb = !promptPoi && !this.dayCycle.isNight ? this.tombs.find((t) => t.tendedDay !== this.nightNumber && Math.hypot(t.x - this.player.x, t.y - this.player.y) < 50) : undefined;
      const promptVendor = this.boats.find((b) => b.vendor && !b.sold && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 190);
      const promptSluice = !promptPoi ? this.sluices.find((s) => Math.hypot(s.x - this.player.x, s.y - this.player.y) < 56) : undefined;
      const promptMarket = !promptPoi ? this.market.find((b) => !b.sold && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 190) : undefined;
      const promptFish = !promptPoi ? this.morningFish.find((b) => !b.sold && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 190) : undefined;
      const promptNet = !promptPoi && !this.riverNet && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.35 && this.dayCycle.time01 < 0.52 ? this.fishing.castSpot(this.player, this.terrain.delta) : null;
      const racePier0 = this.terrain.delta?.layout.boardwalks[0];
      const promptRace = !promptPoi && racePier0 && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.4 && this.dayCycle.time01 < 0.52 && this.nightOmens.foreEvent === 'TRANG_RAM' && this.raceBetNight !== this.nightNumber + 1 && Math.hypot(racePier0.x + racePier0.w / 2 - this.player.x, racePier0.y + racePier0.h / 2 - this.player.y) < 130;
      const promptTrap = !promptPoi && !this.fishTrap && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.28 && this.dayCycle.time01 < 0.35 ? this.fishing.castSpot(this.player, this.terrain.delta) : null;
      const promptCaOng = !promptPoi && !this.dayCycle.isNight && this.dayCycle.time01 < 0.35 && this.caOngDoneDay !== this.nightNumber && this.atPierEnd();
      if (promptTrap) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐẶT ĐÓ BẮT CÁ (1 tre, sáng thu cá)', x: s.x, y: s.y };
      } else if (this.fishTrap && Math.hypot(this.fishTrap.x - this.player.x, this.fishTrap.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'CÁI ĐÓ ĐANG ĐẶT (sáng ra thu cá)', x: s.x, y: s.y };      } else if (this.fishTrap && Math.hypot(this.fishTrap.x - this.player.x, this.fishTrap.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'CÁI ĐÓ ĐANG ĐẶT (sáng ra thu cá)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.35 && this.mudTraps.some((t) => Math.hypot(t.x - this.player.x, t.y - this.player.y) < 60)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'THU BẪY THÒI LÒI (2–3 con — nướng ăn +20 bụng, bán $8/con)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.15 && this.dayCycle.time01 < 0.35 && this.mudTraps.length < 3 && this.onMudFlat()) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐẶT BẪY THÒI LÒI (1 tre, chiều thu 2–3 con · đã đặt ' + this.mudTraps.length + '/3)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.nipa.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const nq = this.nipa.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)!;
        const grown = this.nightNumber > nq.plantedNight + 2;
        this.promptScreen = { label: grown ? 'HÁI LÁ DỪA NƯỚC (2 tàu lá — lợp mái dột không tốn tre)' : 'DỪA NƯỚC ĐANG LỚN (còn ' + (nq.plantedNight + 3 - this.nightNumber) + ' đêm nữa hái lá)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.dayCycle.time01 < 0.28 && this.nipa.length < 4 && this.village.res.DUA >= 1 && this.fishing.castSpot(this.player, this.terrain.delta)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'TRỒNG DỪA NƯỚC (1 dừa làm giống, 3 đêm sau hái 2 tàu lá lợp nhà)', x: s.x, y: s.y };
      } else if (promptCaOng) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.pantry.CA >= 2 && this.player.cash >= 10 ? 'CÚNG CÁ ÔNG (2 cá + $10 — đêm nay Thuồng Luồng không trồi lên, ghe hàng ghé thêm)' : 'CÚNG CÁ ÔNG CẦN 2 CÁ + $10', x: s.x, y: s.y };
      } else if (promptNet) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'GIĂNG LƯỚI QUA ĐÊM (1 tre, sáng thu cá)', x: s.x, y: s.y };
      } else if (this.riverNet && Math.hypot(this.riverNet.x - this.player.x, this.riverNet.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.riverNet.nights >= 2 && !this.riverNet.patched ? 'LƯỚI SẮP MỤC — E VÁ 1 TRE (giữ lưới thêm 2 đêm)' : `LƯỚI ĐANG GIĂNG (còn ${3 - this.riverNet.nights} đêm, sáng thu cá${this.riverNet.patched ? ', đã vá' : ''})`, x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.weather.intensity > 0.5 && this.frogs.some((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'SOI ẾCH (đói thì nướng ăn +15 bụng, không thì bán $6)', x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.firecrackers > 0 && this.zombies.some((z) => !z.isDead && Math.hypot(z.x - this.player.x, z.y - this.player.y) < 500)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: `ĐỐT PHÁO XUA MA (còn ${this.firecrackers} pháo, choáng Người Chìm trong 500)`, x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.prawns.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT TÔM CÀNG XANH (đói thì nướng ăn +20 bụng, không thì để dành nướng muối ớt)', x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.snakes.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT RẮN NƯỚC (bán $12/con — coi chừng bị cắn -8 máu)', x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.squids.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'VỚT MỰC ỐNG (bán $15/con)', x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.crabs.some((c) => Math.hypot(c.x - this.player.x, c.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT CUA ĐỒNG (bán $5/con, coi chừng kẹp càng)', x: s.x, y: s.y };
      } else if (this.dayCycle.isNight && this.squidLitDay !== this.nightNumber && this.nearDeepWater(70)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'SOI ĐÈN DỤ MỰC (sông sâu, 1 lần/đêm)', x: s.x, y: s.y };
      } else if (promptRace) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐẶT CƯỢC ĐUA GHE NGO $20 (đêm rằm, ghe làng thắng được $50)', x: s.x, y: s.y };
      } else if (this.songBoat && this.dayCycle.isNight && this.songHeardNight !== this.nightNumber && Math.hypot(this.songBoat.x - this.player.x, this.songBoat.y - this.player.y) < 130) {
        const s = this.camera.worldToScreen(this.songBoat.x, this.songBoat.y - 90);
        this.promptScreen = { label: 'NGỒI NGHE ĐỜN CA TÀI TỬ (cả làng bớt sợ, dân quân bắn chuẩn hơn)', x: s.x, y: s.y };
      } else if (this.produceBoat && !this.dayCycle.isNight && Math.hypot(this.produceBoat.x - this.player.x, this.produceBoat.y - this.player.y) < 130) {
        const s = this.camera.worldToScreen(this.produceBoat.x, this.produceBoat.y - 90);
        this.promptScreen = { label: this.produceSoldDay === this.nightNumber ? 'GHE THU MUA RAU (hôm nay bán rồi)' : this.pantry.RAU < 3 ? 'GHE THU MUA RAU (đang có ' + this.pantry.RAU + '/3 rau — bán $14)' : 'BÁN 3 RAU CHO GHE THU MUA (+$14)', x: s.x, y: s.y };
      } else if (this.scrapBoat && !this.dayCycle.isNight && Math.hypot(this.scrapBoat.x - this.player.x, this.scrapBoat.y - this.player.y) < 130) {
        const s = this.camera.worldToScreen(this.scrapBoat.x, this.scrapBoat.y - 90);
        this.promptScreen = { label: this.salt >= 1 ? `BÁN MUỐI TRẮNG CHO GHE VE CHAI ($8, đang có ${this.salt} muối)` : this.potatoes >= 1 ? `BÁN KHOAI LANG CHO GHE VE CHAI ($8/củ, đang có ${this.potatoes} củ)` : this.scrapSoldDay === this.nightNumber && this.scrapSold >= 3 ? 'GHE VE CHAI (hôm nay bán đủ 3 sắt rồi)' : this.village.res.SAT < 1 ? 'GHE VE CHAI (bán 1 sắt lấy $18 — đang không có sắt/muối/khoai)' : `BÁN SẮT VỤN CHO GHE VE CHAI ($18/sắt, hôm nay đã bán ${this.scrapSoldDay === this.nightNumber ? this.scrapSold : 0}/3)`, x: s.x, y: s.y };
      } else if (this.wildHive && Math.hypot(this.wildHive.x - this.player.x, this.wildHive.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.wildHive.x, this.wildHive.y - 70);
        this.promptScreen = { label: this.hiveHoney > 0 ? (this.hiveSmokedDay === this.nightNumber ? `LẤY MẬT ONG (ong đã hiền, lấy không tốn dầu, còn ${this.hiveHoney} mật)` : this.village.res.DAU >= 1 ? `LẤY MẬT ONG (hun khói 1 dầu, trong tổ còn ${this.hiveHoney} mật)` : `LẤY MẬT ONG (không có dầu hun khói, ong đốt -5 máu, còn ${this.hiveHoney} mật)`) : 'TỔ ONG RỪNG (chưa có mật, mai lại)', x: s.x, y: s.y };
      } else if (this.mirrorSpot && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.mirrorNight !== this.nightNumber && Math.hypot(this.mirrorSpot.x - this.player.x, this.mirrorSpot.y - this.player.y) < 56) {
        const s = this.camera.worldToScreen(this.mirrorSpot.x, this.mirrorSpot.y - 70);
        this.promptScreen = { label: 'SOI GƯƠNG NƯỚC (thấy điềm: chỗ đồ chìm nhiều nhất)', x: s.x, y: s.y };
      } else if (this.healer && Math.hypot(this.healer.x - this.player.x, this.healer.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.healer.x, this.healer.y - 70);
        this.promptScreen = { label: this.sickHouses.size > 0 ? `THẦY LANG CHỮA DÂN ỐM $20 (${this.sickHouses.size} nhà đang ốm)` : 'MUA THANG THUỐC $30 (hồi đầy máu)', x: s.x, y: s.y };
      } else if (this.cakeSeller && Math.hypot(this.cakeSeller.x - this.player.x, this.cakeSeller.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.cakeSeller.x, this.cakeSeller.y - 70);
        this.promptScreen = { label: this.cakesHeld > 0 ? (this.cakeStale ? 'ĂN BÁNH BÒ HÔM QUA (thiu rồi, -10 máu)' : 'ĂN BÁNH BÒ THỐT NỐT (no bụng, +10 máu)') : 'MUA BÁNH BÒ THỐT NỐT $5 (mang về ăn trong đêm)', x: s.x, y: s.y };
      } else if (this.cheVendor && Math.hypot(this.cheVendor.x - this.player.x, this.cheVendor.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.cheVendor.x, this.cheVendor.y - 70);
        this.promptScreen = { label: this.cheBoughtNight === this.nightNumber ? 'MUA CHÈ ĐẬU XANH $5 (chén thứ hai trong đêm, bà bán quen mặt giảm giá)' : 'MUA CHÈ ĐẬU XANH $8 (no bụng, +15 máu, bớt 20 sợ)', x: s.x, y: s.y };
      } else if (this.keoVendor && Math.hypot(this.keoVendor.x - this.player.x, this.keoVendor.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.keoVendor.x, this.keoVendor.y - 70);
        this.promptScreen = { label: this.keoBoughtNight === this.nightNumber ? 'MUA KẸO KÉO $2 (cây thứ hai trong đêm, bà bán quen mặt giảm giá)' : 'MUA KẸO KÉO $3 (ngọt lịm, no bụng chút, bớt 10 sợ — trẻ con đang bu lại xem)', x: s.x, y: s.y };
      } else if (this.scholar && !this.dayCycle.isNight && Math.hypot(this.scholar.x - this.player.x, this.scholar.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.scholar.x, this.scholar.y - 70);
        this.promptScreen = { label: this.scrollsHeld > 0 ? 'ĐÃ CÓ SỚ CẦU AN (ra cửa đình mà dán)' : 'MUA SỚ CẦU AN $10 (dán trước cửa đình, đêm nay Người Chìm kéo lên ít hơn)', x: s.x, y: s.y };
      } else if (this.starPriestess && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && Math.hypot(this.starPriestess.x - this.player.x, this.starPriestess.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.starPriestess.x, this.starPriestess.y - 70);
        this.promptScreen = { label: this.starBlessNight === this.nightNumber ? 'ĐÃ CÚNG SAO GIẢI HẠN (đêm nay đỡ sợ, không bị ma ám)' : 'CÚNG SAO GIẢI HẠN $15 (đêm nay sợ tăng chậm một nửa, không bị ma ám)', x: s.x, y: s.y };
      } else if (this.dinh && !this.dayCycle.isNight && this.nightNumber === 0 && this.khaiHaUntil < 0 && Math.hypot(this.dinh.x - this.player.x, this.dinh.y + 10 - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.dinh.x, this.dinh.y - 70);
        this.promptScreen = { label: 'LỄ KHAI HẠ ĐẦU NĂM (1 gà + $15 — gặt gấp đôi, Người Chìm lên ít hơn)', x: s.x, y: s.y };
      } else if (this.dinh && !this.dayCycle.isNight && this.scrollsHeld > 0 && Math.hypot(this.dinh.x - this.player.x, this.dinh.y + 10 - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.dinh.x, this.dinh.y - 70);
        this.promptScreen = { label: 'DÁN SỚ CẦU AN TRƯỚC CỬA ĐÌNH (đêm nay Người Chìm kéo lên ít hơn 20%)', x: s.x, y: s.y };
      } else if (this.terrain.delta && !this.dayCycle.isNight && this.nightNumber === this.weddingDay && this.dayCycle.time01 >= 0.12 && this.weddingGiftNight !== this.nightNumber && Math.hypot(this.terrain.delta.village.x - this.player.x, this.terrain.delta.village.y - this.player.y) < 160) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'MỪNG CƯỚI $20 (cả làng vui, đêm nay đỡ sợ, dân quân bắn mạnh hơn)', x: s.x, y: s.y };
      } else if (promptFish) {
        const s = this.camera.worldToScreen(promptFish.x + 25, promptFish.y - 96);
        this.promptScreen = { label: `MUA CÁ TƯƠI $5 (CHỢ SÁNG · CÒN ${this.morningFish.filter((b) => !b.sold).length} GHE)`, x: s.x, y: s.y };
      } else if (promptMarket) {
        const g2 = MARKET_GOODS[promptMarket.kind];
        const s = this.camera.worldToScreen(promptMarket.x + 25, promptMarket.y - 96);
        // Giá hiện trong prompt phải khớp giá lúc mua: phiên rằm gấp đôi, lễ chợ hoa giảm nửa
        const p2 = this.nightMarketNight === this.nightNumber ? g2.price * 2 : this.festival === 'CHO_HOA' ? Math.ceil(g2.price / 2) : g2.price;
        const fairTag = this.nightMarketNight === this.nightNumber ? ' (PHIÊN RẰM)' : this.festival === 'CHO_HOA' ? ' (GIẢM NỬA)' : this.morningFairDay === this.nightNumber + 1 && (promptMarket.kind === 'DAN' || promptMarket.kind === 'HIEM') ? ' (PHIÊN SÁNG)' : '';
        this.promptScreen = { label: this.baskets > 0 ? 'BÁN GIỎ TRE (' + this.baskets + ' giỏ, $' + (this.nightMarketNight === this.nightNumber ? 18 : 12) + '/giỏ)' : `MUA ${g2.name.toUpperCase()} $${p2}${fairTag}`, x: s.x, y: s.y };
      } else if (promptSluice) {
        const s = this.camera.worldToScreen(promptSluice.x, promptSluice.y - 84);
        this.promptScreen = { label: promptSluice.open ? 'ĐÓNG CỐNG' : 'MỞ CỐNG (xả nước vô)', x: s.x, y: s.y };
      } else if (promptTomb) {
        const s = this.camera.worldToScreen(promptTomb.x, promptTomb.y - 70);
        this.promptScreen = { label: 'THẮP NHANG (1 dừa)', x: s.x, y: s.y };
      } else if (promptVendor) {
        const s = this.camera.worldToScreen(promptVendor.x, promptVendor.y - 60);
        this.promptScreen = { label: Math.floor(promptVendor.seed) % 3 === 0 ? 'MUA ĐẠN $15' : Math.floor(promptVendor.seed) % 3 === 2 ? 'MUA DẦU $20' : 'MUA ĐỒ ĂN $10', x: s.x, y: s.y };
      } else if (this.stranger && Math.hypot(this.stranger.x - this.player.x, this.stranger.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.stranger.x, this.stranger.y - 70);
        this.promptScreen = { label: 'CHO VÔ LÀNG (hay bắn?)', x: s.x, y: s.y };
      } else if (!this.dayCycle.isNight && this.banyans.some((b) => b.cutDay !== this.nightNumber && Math.hypot(b.x - this.player.x, (b.y - this.player.y) * 1.3) < BANYAN_REACH + 20)) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'CHẶT RỄ ĐA', x: sc.x, y: sc.y };
      } else if (this.nearWreck()) {
        const w = this.nearWreck()!;
        const sc = this.camera.worldToScreen(w.x, w.y - 50);
        this.promptScreen = { label: 'LỤC XÁC GHE', x: sc.x, y: sc.y };
      } else if (this.atHearth() && this.dayCycle.isNight && this.firesideDay !== this.nightNumber && this.people.some((v) => v.state !== 'TAKEN')) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'NGỒI QUÂY QUẦN BÊN BẾP LỬA (nghe chuyện ma, biết điềm đêm mai)', x: sc.x, y: sc.y };
      } else if (this.atHearth() && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.45 && this.dayCycle.time01 < 0.52 && this.storyDay !== this.nightNumber && this.people.some((v) => v.state !== 'TAKEN')) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'NGHE KỂ CHUYỆN BÊN BẾP LỬA', x: sc.x, y: sc.y };
      } else if (this.atHearth() && (this.bestDish() || this.hunger < 60)) {
        const dish = this.bestDish();
        const dish2 = dish ? this.secondDish() : null;
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const close = dish ? null : this.closestDish();
        this.promptScreen = { label: dish ? `NẤU: ${dish.name.toUpperCase()} (×${this.dishCount(dish)})${dish2 ? ` · KẾ ĐÓ: ${dish2.toUpperCase()}` : ''}` : close ? `BẾP TRỐNG (thiếu ${close.missing} là có ${close.name.toUpperCase()})` : 'BẾP TRỐNG', x: sc.x, y: sc.y };
      } else if (this.hasSkiff && this.atPierEnd() && !this.dayCycle.isNight && this.ferryTripDay !== this.nightNumber && !this.ferryTrip) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.ferryDamaged ? 'VÁ XUỒNG THỦNG (1 tre, không vá thì hôm nay mất chuyến đò)' : 'ĐƯA DÂN QUA SÔNG', x: sc.x, y: sc.y };
      } else if (!this.hasSkiff && this.atPierEnd()) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐÓNG XUỒNG (4 tre, 1 dầu)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && this.leakyHouses.has(this.doors.indexOf(this.nearDoor()!))) {
        const sc = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.nipaLeaves >= 1 ? 'LỢP MÁI DỘT (1 lá dừa nước, không tốn tre — mái lá dừa không dột nữa)' : 'LỢP MÁI DỘT (1 tre, không lợp thì dân trong nhà ốm)', x: sc.x, y: sc.y };
      } else if (this.nearDoor() && this.sickHouses.has(this.doors.indexOf(this.nearDoor()!))) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: this.healer ? 'NHÀ CÓ NGƯỜI ỐM — RA THẦY LANG CHỮA $20' : `NHÀ CÓ NGƯỜI ỐM (tự khỏi sau ${Math.max(0, 2 - (this.nightNumber - this.sickDay))} đêm, thầy lang ghé thì chữa $20)`, x: sc.x, y: sc.y };
      } else if (this.nearDoor() && this.nearDoor()!.hp < 20) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: 'CHÈN CỬA (1 tre, cửa còn ' + Math.floor(dr.hp) + '/20)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && !this.floodedHouses.has(this.doors.indexOf(this.nearDoor()!)) && !this.brickHouses.has(this.doors.indexOf(this.nearDoor()!)) && this.bricks >= 2) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: `ỐP GẠCH CHO NHÀ (2 gạch, đang có ${this.bricks} viên)`, x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && this.brickHouses.has(this.doors.indexOf(this.nearDoor()!))) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: 'NHÀ GẠCH (không ngập, không cháy)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && !this.coupletDoors.includes(this.doors.indexOf(this.nearDoor()!)) && !this.ghostLanternDoors.includes(this.doors.indexOf(this.nearDoor()!)) && this.couplets > 0) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: 'DÁN CÂU ĐỐI TẾT (còn ' + this.couplets + ' tờ, ma né cửa này)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && this.coupletDoors.includes(this.doors.indexOf(this.nearDoor()!))) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: 'CỬA ĐÃ DÁN CÂU ĐỐI (ma né cửa này)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && !this.ghostLanternDoors.includes(this.doors.indexOf(this.nearDoor()!))) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: this.village.res.DAU < 1 ? 'TREO DEN LONG MA (can 1 dau)' : 'TREO DEN LONG MA (1 dau)', x: sc.x, y: sc.y };
      } else if (!this.dayCycle.isNight && this.nearDoor() && !this.floodedHouses.has(this.doors.indexOf(this.nearDoor()!)) && !this.brickHouses.has(this.doors.indexOf(this.nearDoor()!)) && !this.dikes.has(this.doors.indexOf(this.nearDoor()!))) {
        const dr = this.nearDoor()!;
        const sc = this.camera.worldToScreen(dr.x, dr.y - 70);
        this.promptScreen = { label: this.dikeBroken.has(this.doors.indexOf(dr)) ? 'SỬA ĐÊ BAO (1 tre)' : 'ĐẮP ĐÊ BAO (2 tre)', x: sc.x, y: sc.y };
      } else if (this.pen && this.nearGate()) {
        const s = this.camera.worldToScreen(this.pen.x + this.pen.w / 2, this.pen.y + this.pen.h - 50);
        this.promptScreen = { label: this.pen.gateOpen ? 'ĐÓNG CỔNG CHUỒNG' : 'MỞ CỔNG CHUỒNG', x: s.x, y: s.y };
      } else if (promptPaddy && !promptPaddy.burnt && !promptPaddy.harvested) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: promptPaddy.fed ? 'GẶT LÚA (ĐÃ BÓN PHÂN ×2)' : promptPaddy.plowed ? 'GẶT LÚA (ĐÃ CÀY ×2)' : this.nightOmens.bountiful ? 'GẶT LÚA (BỘI THU ×3)' : 'GẶT LÚA', x: s.x, y: s.y };
      } else if (this.stunFish.some((f) => f.loc && Math.hypot(f.x - this.player.x, f.y - this.player.y) < 44)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.rainJar && this.rainJar.fill >= 0.25 && this.locInJar < 3 ? 'NHẶT CÁ LÓC (thả vô lu nuôi, 3 ngày bán $25)' : 'NHẶT CÁ LÓC', x: s.x, y: s.y };
      } else if (!this.dayCycle.isNight && this.compostDay !== this.nightNumber && this.wildlife.hyacinths.length && this.wildlife.hyacinths.some((h) => Math.hypot(h.x - this.player.x, h.y - this.player.y) < 90)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'VỚT LỤC BÌNH Ủ PHÂN (bón ruộng, gặt gấp đôi)', x: s.x, y: s.y };
      } else if (!this.dayCycle.isNight && this.dayCycle.time01 >= 0.28 && this.dayCycle.time01 < 0.52 && this.terrain.delta && this.eelTubes.length < 2 && this.terrain.delta.depthAt(this.player.x, this.player.y) > 0.05 && this.terrain.delta.depthAt(this.player.x, this.player.y) <= 0.25) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐẶT ỐNG TRE BẮT LƯƠN (1 tre — sáng thu lươn bán $12/con)', x: s.x, y: s.y };
      } else if (!this.dayCycle.isNight && this.terrain.delta && this.castNetDay !== this.nightNumber && this.terrain.delta.depthAt(this.player.x, this.player.y) > 0.02 && this.terrain.delta.depthAt(this.player.x, this.player.y) <= 0.12) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'QUĂNG CHÀI BẮT CÁ (1 lần/ngày)', x: s.x, y: s.y };
      } else if (promptPaddy && promptPaddy.harvested && !promptPaddy.burnt && promptPaddy.replantDay !== this.nightNumber && this.pantry.RAU >= 1) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'CẤY DẶM LÚA CHÉT (1 rau — gặt lại được hôm nay)', x: s.x, y: s.y };
      } else if (promptPaddy && promptPaddy.harvested && !promptPaddy.burnt) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'ĐỐT ĐỒNG HUN CHUỘT (1 dầu, 5 chuột — bán $5/con, nướng ăn +20 bụng)', x: s.x, y: s.y };
      } else if (promptPaddy && promptPaddy.harvested && promptPaddy.fishDay !== this.nightNumber) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: promptPaddy.burnt ? 'MÒ CÁ LÓC (tro đồng bón ruộng, cá tụ về nhiều)' : 'MÒ CÁ LÓC', x: s.x, y: s.y };
      } else if (promptGear) {
        const s = this.camera.worldToScreen(promptGear.x, promptGear.y - 70);
        this.promptScreen = { label: promptGear.kind === 'LO' ? (promptGear.submerged ? 'LỜ CÁ (đợi nước ròng)' : this.baskets > 0 ? 'DỠ LỜ (có giỏ tre, đựng thêm 1 cá)' : 'DỠ LỜ') : promptGear.bite < 0 ? 'GIẬT CẦN! (còn ' + Math.max(1, Math.ceil(6 + promptGear.bite)) + 's)' : 'CẦN CÂU CẮM', x: s.x, y: s.y };
      } else if (promptNest) {
        const s = this.camera.worldToScreen(promptNest.x, promptNest.y - 50);
        this.promptScreen = { label: promptNest.awake ? 'LỤC RƯƠNG' : 'LỤC RƯƠNG (khẽ thôi)', x: s.x, y: s.y };
      } else if (promptNode) {
        const s = this.camera.worldToScreen(promptNode.x, promptNode.y - 58);
        this.promptScreen = { label: this.nodeVerb(promptNode), x: s.x, y: s.y };
      } else if (this.fishing.isFishing) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.fishing.bite ? 'GIẬT CẦN!' : 'THU CẦN', x: s.x, y: s.y };
      } else if (cast) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const baited = this.nightNumber < this.baitUntil;
        const deep = !!this.terrain.delta && this.terrain.delta.depthAt(cast.x, cast.y) > 0.3;
        this.promptScreen = { label: this.dayCycle.isNight && this.atPierEnd() ? 'CÂU CÁ ĐÊM Ở BẾN' : this.dayCycle.isNight && baited && deep ? `CÂU ĐÊM SÔNG SÂU — MỒI LÃO NGƯ PHỦ, CÁ TRA DẦU (mồi còn ${this.baitUntil - this.nightNumber} đêm)` : this.dayCycle.isNight && baited ? `CÂU ĐÊM — CÓ MỒI, RA SÔNG SÂU MÀ CÂU (mồi còn ${this.baitUntil - this.nightNumber} đêm)` : this.raft && Math.hypot(cast.x - this.raft.x, cast.y - this.raft.y) < 260 ? 'THẢ CÂU (gần bè rau — cá tụ nhiều)' : 'THẢ CÂU', x: s.x, y: s.y };
      } else if (!promptPoi && !this.hasSkiff && this.raftT <= 0 && this.nearBanana()) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'KẾT BÈ CHUỐI (1 tre)', x: s.x, y: s.y };
      } else if (!promptPoi && this.bridgeSite && !this.bridgeBuilt && !this.dayCycle.isNight && Math.hypot(this.bridgeSite.x - this.player.x, this.bridgeSite.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.bridgeSite.x, this.bridgeSite.y - 70);
        this.promptScreen = { label: `GÓP TRE DỰNG CẦU KHỈ RA BÃI BỒI (1 tre, đã góp ${this.bridgeFund}/6)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.temple && !this.dayCycle.isNight && Math.hypot(this.temple.x - this.player.x, this.temple.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.temple.x, this.temple.y - 70);
        this.promptScreen = { label: this.calmNight === this.nightNumber + 1 ? 'ĐÃ CÚNG MẸ NƯỚC ĐEN' : `CÚNG MẸ NƯỚC ĐEN — XIN NƯỚC LẶNG (3 CÔNG ĐỨC, ĐANG CÓ ${this.deeds})`, x: s.x, y: s.y };
      } else if (!promptPoi && this.ongDia && !this.dayCycle.isNight && Math.hypot(this.ongDia.x - this.player.x, this.ongDia.y - this.player.y) < 45) {
        const s = this.camera.worldToScreen(this.ongDia.x, this.ongDia.y - 56);
        this.promptScreen = { label: this.luckDay === this.nightNumber ? 'ĐÃ CÚNG ÔNG ĐỊA' : 'CÚNG ÔNG ĐỊA (1 dừa)', x: s.x, y: s.y };
      } else if (!promptPoi && this.altar && !this.dayCycle.isNight && Math.hypot(this.altar.x - this.player.x, this.altar.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.altar.x, this.altar.y - 50);
        this.promptScreen = { label: this.offeredNight === this.nightNumber + 1 ? 'MÂM ĐÃ BÀY' : 'CÚNG CÔ HỒN (2 món + $10)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.figs.some((f) => f.day !== this.nightNumber && Math.hypot(f.x - this.player.x, f.y + 10 - this.player.y) < 60)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'HÁI SUNG', x: s.x, y: s.y };
      } else if (!promptPoi && this.nightNumber >= 2 && !this.dayCycle.isNight && this.dienDien.some((q) => q.day !== this.nightNumber && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'HÁI BÔNG ĐIÊN ĐIỂN', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.banTrees.some((q) => this.nightNumber - q.day >= 2 && q.fruitDay !== this.nightNumber && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'HÁI TRÁI BẦN (+15 BỤNG)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.banTrees.some((q) => this.nightNumber - q.day < 2 && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const bt2 = this.banTrees.find((q) => this.nightNumber - q.day < 2 && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)!;
        const s = this.camera.worldToScreen(bt2.x, bt2.y - 70);
        this.promptScreen = { label: 'CÂY BẦN ĐANG LỚN (còn ' + Math.max(1, bt2.day + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.terrain.delta && this.banTrees.length < 4 && this.village.res.TRE >= 1 && !this.fishing.castSpot(this.player, this.terrain.delta) && this.terrain.delta.depthAt(this.player.x, this.player.y) === 0 && this.terrain.delta.elevationAt(this.player.x, this.player.y) >= 0.4 && this.terrain.delta.elevationAt(this.player.x, this.player.y) < 0.55 && Math.hypot(this.player.x - this.terrain.delta.village.x, this.player.y - this.terrain.delta.village.y) < 1200 && !this.banTrees.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 200)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'TRỒNG CÂY BẦN CHẮN SÓNG (1 tre, lớn sau 2 đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.dayCycle.time01 < 0.25 && this.lilies.some((q) => !q.taken && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.hunger < 60 ? 'HÁI BÔNG SÚNG (đói, ăn +15 bụng)' : 'HÁI BÔNG SÚNG (bán $4/bông)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.raft && Math.hypot(this.raft.x - this.player.x, this.raft.y - this.player.y) < 80) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.raft.day === this.nightNumber ? 'BÈ RAU MUỐNG (hái rồi, mai đọt mới lên — cá tụ dưới bè, câu gần đây dễ dính)' : 'HÁI RAU MUỐNG TRÊN BÈ (cá tụ dưới bè, câu gần đây dễ dính)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.frogs.some((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT ẾCH (vô bếp như cá)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.rauMuong.some((q) => q.day !== this.nightNumber && Math.hypot(q.x - this.player.x, q.y - this.player.y) < 60)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'HÁI RAU MUỐNG', x: s.x, y: s.y };
      } else if (!promptPoi && this.nearBan() >= 0 && this.banPicked.get(this.nearBan()) !== this.nightNumber) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'HÁI TRÁI BẦN', x: s.x, y: s.y };
      } else if (!promptPoi && this.kiln && !this.dayCycle.isNight && Math.hypot(this.kiln.x - this.player.x, this.kiln.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.kiln.loaded ? 'LÒ ĐANG HẦM THAN' : 'HẦM THAN (2 tre)', x: s.x, y: s.y };
      } else if (!promptPoi && this.brickKiln && !this.dayCycle.isNight && Math.hypot(this.brickKiln.x - this.player.x, this.brickKiln.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.brickKiln.x, this.brickKiln.y - 70);
        this.promptScreen = { label: this.brickKiln.firing ? 'LÒ GẠCH ĐANG NUNG' : `NUNG GẠCH (2 tre → 3 viên, đang có ${this.bricks} viên)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.herbGarden && !this.dayCycle.isNight && Math.hypot(this.herbGarden.x - this.player.x, this.herbGarden.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.herbGarden.x, this.herbGarden.y - 70);
        const ready = this.herbGarden.plantedDay >= 0 && this.nightNumber > this.herbGarden.plantedDay;
        this.promptScreen = { label: ready ? 'HÁI LÁ THUỐC NAM' : this.herbGarden.plantedDay < 0 && this.herbs > 0 && this.player.health < this.player.maxHealth ? `SẮC THUỐC NAM UỐNG (+30 máu, còn ${this.herbs} lá)` : this.herbGarden.plantedDay < 0 ? 'GIEO THUỐC NAM (1 rau làm giống)' : 'THUỐC NAM ĐANG MỌC', x: s.x, y: s.y };
      } else if (!promptPoi && this.mulberry && !this.dayCycle.isNight && Math.hypot(this.mulberry.x - this.player.x, this.mulberry.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.mulberry.x, this.mulberry.y - 70);
        this.promptScreen = { label: this.mulberry.leaves > 0 ? `HÁI LÁ DÂU (còn ${this.mulberry.leaves} lá, đang mang ${this.silkLeaves} lá)` : 'CÂY DÂU (mai lại ra lá non)', x: s.x, y: s.y };
      } else if (!promptPoi && this.sweetPotato && !this.dayCycle.isNight && Math.hypot(this.sweetPotato.x - this.player.x, this.sweetPotato.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.sweetPotato.x, this.sweetPotato.y - 70);
        const spReady2 = this.sweetPotato.plantedDay >= 0 && this.nightNumber > this.sweetPotato.plantedDay + 1;
        this.promptScreen = { label: spReady2 ? 'ĐÀO KHOAI LANG (3 củ)' : this.potatoes > 0 && this.hunger < 60 ? 'NƯỚNG KHOAI LANG ĂN (+25 bụng)' : this.sweetPotato.plantedDay < 0 ? (this.pantry.RAU >= 1 ? 'GIEO KHOAI LANG (1 rau làm giống)' : 'LUỐNG KHOAI (cần 1 rau làm giống)') : 'KHOAI LANG ĐANG LỚN (còn ' + (this.sweetPotato.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.turmeric && !this.dayCycle.isNight && Math.hypot(this.turmeric.x - this.player.x, this.turmeric.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.turmeric.x, this.turmeric.y - 70);
        const tmReady2 = this.turmeric.plantedDay >= 0 && this.nightNumber > this.turmeric.plantedDay + 1;
        this.promptScreen = { label: tmReady2 ? (this.turmericRoots >= 6 ? 'NGHỆ CHÍN (đầy giỏ 6 củ rồi)' : 'ĐÀO NGHỆ (đang có ' + this.turmericRoots + '/6 củ — 1 cá + 1 nghệ kho nghệ)') : this.turmeric.plantedDay < 0 ? 'GIEO NGHỆ (1 rau làm giống)' : 'NGHỆ ĐANG LỚN (còn ' + Math.max(1, this.turmeric.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.betel && !this.dayCycle.isNight && Math.hypot(this.betel.x - this.player.x, this.betel.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.betel.x, this.betel.y - 70);
        this.promptScreen = { label: this.betel.leaves > 0 && this.betel.nuts > 0 ? (this.betelSets >= 2 ? 'GIÀN TRẦU CAU (mang đủ 2 bộ rồi)' : 'HÁI TRẦU CAU (đang mang ' + this.betelSets + ' bộ)') : 'GIÀN TRẦU CAU (mai lại ra lá mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.sugarcane && !this.dayCycle.isNight && Math.hypot(this.sugarcane.x - this.player.x, this.sugarcane.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.sugarcane.x, this.sugarcane.y - 70);
        this.promptScreen = { label: this.sugarcane.stalks > 0 ? (this.hunger < 60 ? 'CHẶT MÍA ĂN SỐNG (+15 bụng)' : this.mia >= 4 ? 'BỤI MÍA (mang đủ 4 cây rồi)' : 'CHẶT MÍA (đang mang ' + this.mia + ' cây, 2 cây ép nước mía)') : 'BỤI MÍA (mai lại mọc cây mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.silkBasket && !this.dayCycle.isNight && Math.hypot(this.silkBasket.x - this.player.x, this.silkBasket.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.silkBasket.x, this.silkBasket.y - 70);
        this.promptScreen = { label: !this.silkShirt && this.silkBasket.cocoons >= 2 ? 'MAY ÁO BÀ BA BẰNG TƠ (2 kén — bớt sợ, đi nhanh hơn)' : this.silkBasket.cocoons > 0 ? `THU KÉN TẰM (${this.silkBasket.cocoons} kén, $25/kén — đã cho ăn ${this.silkBasket.feedCount}/2 lần)` : this.silkBasket.fedDay === this.nightNumber ? `GIỎ TẰM (hôm nay cho ăn rồi — đã cho ăn ${this.silkBasket.feedCount}/2 lần)` : this.silkLeaves >= 1 ? `CHO TẰM ĂN LÁ DÂU (đang mang ${this.silkLeaves} lá, đã cho ăn ${this.silkBasket.feedCount}/2 lần)` : `GIỎ TẰM (tằm đói — hái lá dâu cho nó ăn, đã cho ăn ${this.silkBasket.feedCount}/2 lần)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.saltField && !this.dayCycle.isNight && Math.hypot(this.saltField.x - this.player.x, this.saltField.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.saltField.x, this.saltField.y - 70);
        this.promptScreen = { label: this.saltPiles > 0 ? (this.salt >= 5 ? 'BAO MUỐI ĐẦY (5) — Ủ MẮM HOẶC BÁN VE CHAI' : `LƯỢM MUỐI TRẮNG (còn ${this.saltPiles} đống, đang có ${this.salt} muối)`) : 'RUỘNG MUỐI (mai nắng mới kết tinh)', x: s.x, y: s.y };
      } else if (!promptPoi && this.mamJar && !this.dayCycle.isNight && Math.hypot(this.mamJar.x - this.player.x, this.mamJar.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.mamJar.x, this.mamJar.y - 70);
        const ready = this.mamJar.startedDay >= 0 && this.nightNumber > this.mamJar.startedDay + (this.mamSalted ? 0 : 1);
        this.promptScreen = { label: ready ? 'LẤY HŨ MẮM CÁ LINH' : this.mamJar.startedDay < 0 ? (this.salt >= 1 ? 'Ủ MẮM CÁ LINH (3 cá + 1 muối, mai chín)' : 'Ủ MẮM CÁ LINH (3 cá trong bếp)') : (this.mamSalted ? 'MẮM ĐANG Ủ (mai chín)' : 'MẮM ĐANG Ủ (2 đêm mới chín)'), x: s.x, y: s.y };
      } else if (!promptPoi && this.pandan && !this.dayCycle.isNight && Math.hypot(this.pandan.x - this.player.x, this.pandan.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.pandan.x, this.pandan.y - 70);
        this.promptScreen = { label: this.pandan.leaves > 0 ? (this.pandanLeaves >= 6 ? 'BỤI LÁ DỨA (đầy giỏ 6 lá rồi)' : 'HÁI LÁ DỨA (đang có ' + this.pandanLeaves + '/6 lá — 2 lá + 1 gạo nấu chè lá dứa)') : 'BỤI LÁ DỨA (mai lại ra lá mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.durian && !this.dayCycle.isNight && Math.hypot(this.durian.x - this.player.x, this.durian.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.durian.x, this.durian.y - 70);
        this.promptScreen = { label: this.durian.fruits > 0 ? 'HÁI SẦU RIÊNG (còn ' + this.durian.fruits + ' quả — ăn +35 bụng, no thì bán $20)' : this.durian.plantedDay < 0 ? 'TRỒNG SẦU RIÊNG (1 rau làm giống)' : 'SẦU RIÊNG ĐANG LỚN (còn ' + Math.max(1, this.durian.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.jackfruit && !this.dayCycle.isNight && Math.hypot(this.jackfruit.x - this.player.x, this.jackfruit.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.jackfruit.x, this.jackfruit.y - 70);
        this.promptScreen = { label: this.jackfruit.fruits > 0 ? 'HÁI MÍT (còn ' + this.jackfruit.fruits + ' quả — ăn +40 bụng, no thì bán $25)' : this.jackfruit.plantedDay < 0 ? 'TRỒNG MÍT (1 rau làm giống)' : 'MÍT ĐANG LỚN (còn ' + Math.max(1, this.jackfruit.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.rambutan && !this.dayCycle.isNight && Math.hypot(this.rambutan.x - this.player.x, this.rambutan.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.rambutan.x, this.rambutan.y - 70);
        this.promptScreen = { label: this.rambutan.fruits > 0 ? 'HÁI CHÔM CHÔM (còn ' + this.rambutan.fruits + ' quả — ăn +30 bụng, no thì bán $18)' : this.rambutan.plantedDay < 0 ? 'TRỒNG CHÔM CHÔM (1 rau làm giống)' : 'CHÔM CHÔM ĐANG LỚN (còn ' + Math.max(1, this.rambutan.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.mangoTree && !this.dayCycle.isNight && Math.hypot(this.mangoTree.x - this.player.x, this.mangoTree.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.mangoTree.x, this.mangoTree.y - 70);
        const ready = this.mangoTree.plantedDay >= 0 && this.nightNumber > this.mangoTree.plantedDay + 1;
        this.promptScreen = { label: ready ? 'HÁI XOÀI CÁT (ăn 1 +25 bụng, bán 2 +$20)' : this.mangoTree.plantedDay < 0 ? 'TRỒNG XOÀI (1 rau làm giống)' : 'XOÀI ĐANG LỚN (còn ' + (this.mangoTree.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.bitterHerb && !this.dayCycle.isNight && Math.hypot(this.bitterHerb.x - this.player.x, this.bitterHerb.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.bitterHerb.x, this.bitterHerb.y - 70);
        this.promptScreen = { label: this.bitterHerb.leaves > 0 ? (this.bitterLeaves >= 6 ? 'BỤI RAU ĐẮNG (đầy giỏ 6 nắm rồi)' : 'HÁI RAU ĐẮNG (đang có ' + this.bitterLeaves + '/6 nắm — 1 cá + 2 nắm nấu lẩu cá kèo)') : 'BỤI RAU ĐẮNG (mai lại ra nắm mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.ramie && !this.dayCycle.isNight && Math.hypot(this.ramie.x - this.player.x, this.ramie.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.ramie.x, this.ramie.y - 70);
        this.promptScreen = { label: this.ramie.leaves > 0 ? (this.ramieLeaves >= 6 ? 'BỤI LÁ GAI (đầy giỏ 6 lá rồi)' : 'HÁI LÁ GAI (đang có ' + this.ramieLeaves + '/6 lá — 2 lá + 1 gạo gói bánh ít)') : 'BỤI LÁ GAI (mai lại ra lá mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.lemongrass && !this.dayCycle.isNight && Math.hypot(this.lemongrass.x - this.player.x, this.lemongrass.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.lemongrass.x, this.lemongrass.y - 70);
        this.promptScreen = { label: this.lemongrass.stalks > 0 ? (this.lemongrassStalks >= 6 ? 'BỤI SẢ (đầy giỏ 6 tép rồi)' : 'NHỔ SẢ (đang có ' + this.lemongrassStalks + '/6 tép — 1 cá + 1 sả kho sả ớt)') : 'BỤI SẢ (mai lại ra tép mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.crabHerb && !this.dayCycle.isNight && Math.hypot(this.crabHerb.x - this.player.x, this.crabHerb.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.crabHerb.x, this.crabHerb.y - 70);
        this.promptScreen = { label: this.crabHerb.leaves > 0 ? (this.crabHerbLeaves >= 6 ? 'BỤI RAU CÀNG CUA (đầy giỏ 6 nắm rồi)' : 'HÁI RAU CÀNG CUA (đang có ' + this.crabHerbLeaves + '/6 nắm — 2 nắm + 1 trứng nấu gỏi)') : 'BỤI RAU CÀNG CUA (mai lại ra nắm mới)', x: s.x, y: s.y };
      } else if (!promptPoi && this.soDuaTree && !this.dayCycle.isNight && Math.hypot(this.soDuaTree.x - this.player.x, this.soDuaTree.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.soDuaTree.x, this.soDuaTree.y - 70);
        this.promptScreen = { label: this.soDuaTree.flowers > 0 ? `HÁI BÔNG SO ĐŨA (đang có ${this.soDua}/6 bông)` : 'CÂY SO ĐŨA (hôm nay hái hết rồi)', x: s.x, y: s.y };
      } else if (!promptPoi && this.bananaBush && !this.dayCycle.isNight && Math.hypot(this.bananaBush.x - this.player.x, this.bananaBush.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.bananaBush.x, this.bananaBush.y - 70);
        this.promptScreen = { label: this.bananaBush.pickedDay === this.nightNumber ? 'BỤI CHUỐI (hôm nay hái đủ rồi)' : this.bananaLeaves >= 6 ? 'BỤI CHUỐI (lá đầy giỏ — gói bánh tét đi)' : `HÁI LÁ CHUỐI (đang có ${this.bananaLeaves}/6 lá)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.papaya && !this.dayCycle.isNight && Math.hypot(this.papaya.x - this.player.x, this.papaya.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.papaya.x, this.papaya.y - 70);
        this.promptScreen = { label: this.papaya.fruits > 0 ? `HÁI ĐU ĐỦ CHÍN (còn ${this.papaya.fruits} quả — ăn +20 bụng, no thì bán $8)` : this.papaya.plantedDay < 0 ? 'TRỒNG ĐU ĐỦ (1 rau làm giống)' : 'ĐU ĐỦ ĐANG MỌC (còn ' + (this.papaya.plantedDay + 1 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.granary && !this.dayCycle.isNight && Math.hypot(this.granary.x - this.player.x, this.granary.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.granary.x, this.granary.y - 70);
        this.promptScreen = { label: `GỬI KHO LÚA CHUNG (5 lon gạo, kho đang có ${this.granary.rice}/20)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.fieldRats.some((r) => Math.hypot(r.x - this.player.x, r.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT CHUỘT ĐỒNG (bán $5/con)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.haystacks.some((h) => Math.hypot(h.x - this.player.x, h.y - this.player.y) < 60)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.village.res.DAU >= 1 ? 'ĐỐT RƠM HUN CHUỘT (1 dầu, chuột chạy ra bắt bán $5/con)' : 'ĐỐT RƠM HUN CHUỘT (cần 1 dầu)', x: s.x, y: s.y };
      } else if (!promptPoi && this.lotusPond && !this.dayCycle.isNight && this.carpCount > 0 && this.nightNumber > this.carpDay + 2 && this.terrain.delta && this.terrain.delta.depthAt(this.player.x, this.player.y) > 0.02 && Math.hypot(this.lotusPond.x - this.player.x, this.lotusPond.y - this.player.y) < 300) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'THẢ CÁ CHÉP PHÓNG SINH (+2 công đức)', x: s.x, y: s.y };
      } else if (!promptPoi && this.lotusPond && !this.dayCycle.isNight && Math.hypot(this.lotusPond.x - this.player.x, this.lotusPond.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.lotusPond.x, this.lotusPond.y - 70);
        const ready = this.lotusPond.plantedDay >= 0 && this.nightNumber > this.lotusPond.plantedDay + 1;
        const carpGrown = this.carpCount > 0 && this.nightNumber > this.carpDay + 2;
        this.promptScreen = { label: this.taoDay() && this.taoDoneDay !== this.nightNumber ? (this.pantry.CA >= 1 ? 'THẢ CÁ CHÉP TIỄN ÔNG TÁO (1 cá — được 1 bùa hộ mệnh, đêm nay bớt sợ' + (this.carpCount > 0 ? ' · thả luôn cá trong ao +1 công đức' : '') + ')' : 'CÚNG ÔNG TÁO CẦN 1 CÁ CHÉP (bếp đang hết cá)') : carpGrown ? 'BÁN CÁ CHÉP $60 (2 con lớn — hoặc ra sông thả phóng sinh lấy công đức)' : ready ? 'HÁI GƯƠNG SEN (được 2 gương)' : this.lotusPond.plantedDay < 0 && this.lotusPods > 0 ? `BÁN GƯƠNG SEN $15 (còn ${this.lotusPods} gương, nấu chè sen ở bếp lửa)` : this.lotusPond.plantedDay < 0 ? 'GIEO HẠT SEN (1 rau làm giống)' : this.carpCount === 0 ? 'THẢ 2 CÁ CHÉP $20 (nuôi trong ao sen, 3 đêm nữa lớn)' : 'CÁ CHÉP ĐANG LỚN (' + (this.carpDay + 3 - this.nightNumber) + ' đêm nữa)', x: s.x, y: s.y };
      } else if (!promptPoi && this.hatWeave && !this.dayCycle.isNight && Math.hypot(this.hatWeave.x - this.player.x, this.hatWeave.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.hatWeave.x, this.hatWeave.y - 70);
        this.promptScreen = { label: !this.wearingHat ? 'ĐAN NÓN LÁ (1 tre, đang có ' + this.village.res.TRE + ' tre, đội lên đỡ nắng trưa)' : this.baskets < 3 ? 'ĐAN GIỎ TRE (1 tre, đang có ' + this.baskets + '/3 giỏ — bán chợ $12/giỏ)' : 'ĐAN NÓN LÁ (1 tre, đang có ' + this.village.res.TRE + ' tre → bán $8)', x: s.x, y: s.y };
      } else if (!promptPoi && this.kiteSpot && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.52 && Math.hypot(this.kiteSpot.x - this.player.x, this.kiteSpot.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.kiteSpot.x, this.kiteSpot.y - 110);
        this.promptScreen = { label: this.kiteReadDay === this.nightNumber ? 'ĐÃ XEM DIỀU CHIỀU NAY' : 'XEM DIỀU ĐOÁN GIÓ (báo bão hay trời yên)', x: s.x, y: s.y };
      } else if (!promptPoi && !this.dayCycle.isNight && this.graves.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.graves.some((q) => q.day === this.nightNumber) ? 'NHANG ĐÃ THẮP' : 'THẮP NHANG ($2)', x: s.x, y: s.y };
      } else if (!promptPoi && this.sty && !this.dayCycle.isNight && Math.hypot(this.sty.x - this.player.x, this.sty.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.sty.fed >= 3 ? 'BÁN HEO ($90)' : this.sty.day === this.nightNumber ? 'HEO ĂN RỒI' : 'CHO HEO ĂN (1 gạo/cá)', x: s.x, y: s.y };
      } else if (!promptPoi && this.pigeonCoop && !this.dayCycle.isNight && Math.hypot(this.pigeonCoop.x - this.player.x, this.pigeonCoop.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.pigeonCoop.x, this.pigeonCoop.y - 70);
        this.promptScreen = { label: this.pigeonCoop.sentDay === this.nightNumber ? 'THƯ ĐÃ GỬI — MAI BỒ CÂU VỀ' : 'GỬI THƯ BỒ CÂU QUA XÓM BÊN ($5, MAI NHẬN QUÀ)', x: s.x, y: s.y };
      } else if (!promptPoi && this.henCoop && !this.dayCycle.isNight && Math.hypot(this.henCoop.x - this.player.x, this.henCoop.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.henCoop.x, this.henCoop.y - 70);
        this.promptScreen = { label: this.henCoop.eggs > 0 ? `THU TRỨNG GÀ (${this.henCoop.eggs} quả vô bếp)` : this.henCoop.fedDay === this.nightNumber ? 'GÀ ĐÃ ĂN — MAI ĐẺ TRỨNG' : 'CHO GÀ ĂN (1 rau, mai gà đẻ trứng)', x: s.x, y: s.y };
      } else if (!promptPoi && this.coconutPalm && !this.dayCycle.isNight && Math.hypot(this.coconutPalm.x - this.player.x, this.coconutPalm.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.coconutPalm.x, this.coconutPalm.y - 70);
        this.promptScreen = { label: this.coconutPalm.pickedDay === this.nightNumber ? 'DỪA HÁI RỒI — MAI TRÈO LẠI' : 'TRÈO DỪA HÁI DỪA (2 trái vô kho)', x: s.x, y: s.y };
      } else if (!promptPoi && this.mangrove && !this.dayCycle.isNight && Math.hypot(this.mangrove.x - this.player.x, this.mangrove.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.mangrove.x, this.mangrove.y - 70);
        this.promptScreen = { label: this.mangrove.day === this.nightNumber ? 'ĐÃ CHẶT CỦI HÔM NAY' : 'CHẶT CỦI ĐƯỚC (2 TRE)', x: s.x, y: s.y };
      } else if (!promptPoi && this.fishRack && !this.dayCycle.isNight && Math.hypot(this.fishRack.x - this.player.x, this.fishRack.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.fishRack.x, this.fishRack.y - 70);
        this.promptScreen = { label: this.fishRack.drying > 0 && this.nightNumber > this.fishRack.day ? (this.fishRack.spoiled ? 'THU CÁ KHÔ (ƯƠN MẤT RỒI)' : 'THU CÁ KHÔ BÁN $30') : this.fishRack.drying > 0 ? 'CÁ ĐANG PHƠI (MAI THU)' : 'PHƠI CÁ KHÔ (2 CÁ TRONG BẾP)', x: s.x, y: s.y };
      } else if (!promptPoi && this.well && !this.sharp && !this.dayCycle.isNight && Math.hypot(this.well.x - 84 - this.player.x, this.well.y + 6 - this.player.y) < 36) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'MÀI DAO', x: s.x, y: s.y };
      } else if (!promptPoi && this.cafe && !this.dayCycle.isNight && this.dayCycle.time01 <= 0.2 && Math.hypot(this.cafe.x - this.player.x, this.cafe.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.cafe.day === this.nightNumber ? 'ĐÃ UỐNG CÀ PHÊ' : 'UỐNG CÀ PHÊ ($5)', x: s.x, y: s.y };
      } else if (!promptPoi && this.salvage.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50 && !this.terrain.delta!.isWet(q.x, q.y))) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'DỌN ĐỒ NHÀ NGẬP', x: s.x, y: s.y };
      } else if (!promptPoi && this.driftwood.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50 && !this.terrain.delta!.isWet(q.x, q.y))) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'LƯỢM CỦI TRÔI (+1 tre)', x: s.x, y: s.y };
      } else if (!promptPoi && this.sandbarSpots.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const spot = this.sandbarSpots.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)!;
        const s = this.camera.worldToScreen(spot.x, spot.y - 70);
        this.promptScreen = { label: spot.kind === 'PEARL' ? 'LƯỢM NGỌC TRAI TRÊN CỒN CÁT' : spot.kind === 'EGG' ? 'LƯỢM TRỨNG RÙA TRÊN CỒN CÁT' : spot.kind === 'CHARM' ? 'LƯỢM BÙA TRÊN CỒN CÁT' : 'LƯỢM TIỀN RƠI TRÊN CỒN CÁT', x: s.x, y: s.y };
      } else if (!promptPoi && this.sunkSpots.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50 && !this.terrain.delta!.isWet(q.x, q.y))) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const goldSpot = this.sunkSpots.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50 && !this.terrain.delta!.isWet(q.x, q.y));
        const duckNear = goldSpot?.gold && this.ducks.some((d) => Math.hypot(d.x - this.player.x, d.y - this.player.y) < 400);
        this.promptScreen = { label: goldSpot?.gold ? (duckNear ? 'ĐÀO NGỌC TRAI (VỊT GẦN ĐÂY SẼ ĂN, MAI ĐẺ TRỨNG VÀNG)' : 'ĐÀO ĐỒ CHÌM (BÃI VÀNG · VÀNG VỤN / NGỌC TRAI, còn ' + this.sunkSpots.length + ' điểm)') : 'ĐÀO ĐỒ CHÌM (Mực đánh hơi thấy, còn ' + this.sunkSpots.length + ' điểm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.starShards.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'NHẶT MẢNH SAO BĂNG (ước một điều)', x: s.x, y: s.y };
      } else if (!promptPoi && this.liftNets.some((n) => Math.hypot(n.x - this.player.x, n.y - this.player.y) < 60)) {
        const n = this.liftNets.find((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 60)!;
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: n.down ? 'KÉO VÓ LÊN' : 'HẠ VÓ', x: s.x, y: s.y };
      } else if (!promptPoi && this.starApple && !this.dayCycle.isNight && Math.hypot(this.starApple.x - this.player.x, this.starApple.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.starApple.x, this.starApple.y - 70);
        this.promptScreen = { label: this.starApple.fruits > 0 ? 'HÁI VÚ SỮA (còn ' + this.starApple.fruits + ' quả — ăn +25 bụng, no thì bán $10)' : 'CÂY VÚ SỮA (mai lại có quả)', x: s.x, y: s.y };
      } else if (!promptPoi && this.longan && !this.dayCycle.isNight && Math.hypot(this.longan.x - this.player.x, this.longan.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.longan.x, this.longan.y - 70);
        this.promptScreen = { label: this.longan.fruits > 0 ? 'HÁI NHÃN (còn ' + this.longan.fruits + ' chùm — ăn +20 bụng, no thì bán $12)' : 'CÂY NHÃN (mai lại có chùm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.starfruit && !this.dayCycle.isNight && Math.hypot(this.starfruit.x - this.player.x, this.starfruit.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.starfruit.x, this.starfruit.y - 70);
        const sfReady2 = this.starfruit.plantedDay >= 0 && this.nightNumber > this.starfruit.plantedDay;
        this.promptScreen = { label: sfReady2 ? (this.starfruitPods >= 6 ? 'KHẾ CHUA CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI KHẾ CHUA (đang có ' + this.starfruitPods + '/6 trái — 1 cá + 2 khế kho khế)') : this.starfruit.plantedDay < 0 ? 'TRỒNG KHẾ CHUA (1 rau làm giống)' : 'KHẾ CHUA ĐANG LỚN (còn ' + Math.max(1, this.starfruit.plantedDay + 1 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.hogPlum && !this.dayCycle.isNight && Math.hypot(this.hogPlum.x - this.player.x, this.hogPlum.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.hogPlum.x, this.hogPlum.y - 70);
        const hpReady2 = this.hogPlum.plantedDay >= 0 && this.nightNumber > this.hogPlum.plantedDay;
        this.promptScreen = { label: hpReady2 ? (this.hogPlumPods >= 6 ? 'CÓC CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI CÓC (đang có ' + this.hogPlumPods + '/6 trái — 1 cá + 1 cóc nấu canh chua)') : this.hogPlum.plantedDay < 0 ? 'TRỒNG CÓC (1 rau làm giống)' : 'CÓC ĐANG LỚN (còn ' + Math.max(1, this.hogPlum.plantedDay + 1 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.tamarind && !this.dayCycle.isNight && Math.hypot(this.tamarind.x - this.player.x, this.tamarind.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.tamarind.x, this.tamarind.y - 70);
        const tmReady2 = this.tamarind.plantedDay >= 0 && this.nightNumber > this.tamarind.plantedDay;
        this.promptScreen = { label: tmReady2 ? (this.tamarindPods >= 6 ? 'ME CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI ME (đang có ' + this.tamarindPods + '/6 trái — 1 cá + 1 me nấu canh chua)') : this.tamarind.plantedDay < 0 ? 'TRỒNG ME (1 rau làm giống)' : 'ME ĐANG LỚN (còn ' + Math.max(1, this.tamarind.plantedDay + 1 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.chili && !this.dayCycle.isNight && Math.hypot(this.chili.x - this.player.x, this.chili.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.chili.x, this.chili.y - 70);
        const chReady2 = this.chili.plantedDay >= 0 && this.nightNumber > this.chili.plantedDay;
        this.promptScreen = { label: chReady2 ? (this.chiliPods >= 6 ? 'ỚT HIỂM CHÍN (đầy giỏ 6 trái rồi)' : 'HÁI ỚT HIỂM (đang có ' + this.chiliPods + '/6 trái — 1 cá + 1 ớt kho ớt hiểm)') : this.chili.plantedDay < 0 ? 'TRỒNG ỚT HIỂM (1 rau làm giống)' : 'ỚT HIỂM ĐANG LỚN (còn ' + Math.max(1, this.chili.plantedDay + 1 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.gac && !this.dayCycle.isNight && Math.hypot(this.gac.x - this.player.x, this.gac.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.gac.x, this.gac.y - 70);
        const gcReady2 = this.gac.plantedDay >= 0 && this.nightNumber > this.gac.plantedDay + 1;
        this.promptScreen = { label: gcReady2 ? (this.gacPods >= 4 ? 'GẤC CHÍN (đầy giỏ 4 quả rồi)' : 'HÁI GẤC (đang có ' + this.gacPods + '/4 quả — 1 gấc + 1 gạo nấu xôi gấc)') : this.gac.plantedDay < 0 ? 'TRỒNG GẤC (1 rau làm giống)' : 'GẤC ĐANG LỚN (còn ' + Math.max(1, this.gac.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.gourd && !this.dayCycle.isNight && Math.hypot(this.gourd.x - this.player.x, this.gourd.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.gourd.x, this.gourd.y - 70);
        const bdReady2 = this.gourd.plantedDay >= 0 && this.nightNumber > this.gourd.plantedDay + 1;
        this.promptScreen = { label: bdReady2 ? (this.bauPods >= 6 ? 'BẦU CHÍN (đầy giỏ 6 quả rồi)' : 'HÁI BẦU (đang có ' + this.bauPods + '/6 quả — 1 cá + 1 bầu nấu canh bầu)') : this.gourd.plantedDay < 0 ? 'TRỒNG BẦU (1 rau làm giống)' : 'BẦU ĐANG LỚN (còn ' + Math.max(1, this.gourd.plantedDay + 2 - this.nightNumber) + ' đêm)', x: s.x, y: s.y };
      } else if (!promptPoi && this.tuSac && !this.dayCycle.isNight && Math.hypot(this.tuSac.x - this.player.x, this.tuSac.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.tuSac.x, this.tuSac.y - 70);
        this.promptScreen = { label: this.tuSac.day === this.nightNumber ? 'TỨ SẮC (hôm nay đánh rồi)' : this.dayCycle.time01 >= 0.45 && this.dayCycle.time01 < 0.6 ? 'ĐÁNH BÀI TỨ SẮC (cược $5, thắng +$12, bớt 10 sợ — 1 ván/ngày)' : 'CHIẾU TỨ SẮC (chiều tối mới đánh được)', x: s.x, y: s.y };
      } else if (!promptPoi && this.oAnQuan && !this.dayCycle.isNight && Math.hypot(this.oAnQuan.x - this.player.x, this.oAnQuan.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.oAnQuan.x, this.oAnQuan.y - 70);
        this.promptScreen = { label: this.oAnQuan.day === this.nightNumber ? 'Ô ĂN QUAN (hôm nay chơi rồi)' : this.dayCycle.time01 >= 0.05 && this.dayCycle.time01 < 0.3 ? 'CHƠI Ô ĂN QUAN VỚI TRẺ CON (cược $3, thắng +$10, bớt 10 sợ — 1 ván/ngày)' : 'BÀN Ô ĂN QUAN (buổi sáng mới chơi được)', x: s.x, y: s.y };
      } else if (!promptPoi && this.horseChess && !this.dayCycle.isNight && Math.hypot(this.horseChess.x - this.player.x, this.horseChess.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.horseChess.x, this.horseChess.y - 70);
        this.promptScreen = { label: this.horseChess.day === this.nightNumber ? 'CỜ CÁ NGỰA (hôm nay chơi rồi)' : this.dayCycle.time01 >= 0.6 && this.dayCycle.time01 < 0.75 ? 'CHƠI CỜ CÁ NGỰA (cược $4, thắng +$12, bớt 10 sợ — 1 ván/ngày)' : 'BÀN CỜ CÁ NGỰA (chập tối mới chơi được)', x: s.x, y: s.y };
      } else if (!promptPoi && this.cockRing && !this.dayCycle.isNight && Math.hypot(this.cockRing.x - this.player.x, this.cockRing.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.cockRing.x, this.cockRing.y - 70);
        this.promptScreen = { label: this.cockRing.day === this.nightNumber ? 'ĐÁ GÀ (hôm nay đá rồi)' : 'ĐÁ GÀ VỚI DÂN LÀNG (cược $5, thắng +$15, bớt 10 sợ — 1 trận/ngày)', x: s.x, y: s.y };
      } else if (!promptPoi && this.tugRope && !this.dayCycle.isNight && Math.hypot(this.tugRope.x - this.player.x, this.tugRope.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.tugRope.x, this.tugRope.y - 70);
        this.promptScreen = { label: this.tugRope.day === this.nightNumber ? 'KÉO CO (hôm nay kéo rồi)' : this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45 ? 'KÉO CO VỚI DÂN LÀNG (thắng +$10, bớt 10 sợ — 1 ván/ngày)' : 'DÂY KÉO CO (chiều mới kéo được)', x: s.x, y: s.y };
      } else if (!promptPoi && this.swing && !this.dayCycle.isNight && Math.hypot(this.swing.x - this.player.x, this.swing.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.swing.x, this.swing.y - 70);
        this.promptScreen = { label: this.swing.day === this.nightNumber ? 'ĐÁNH ĐU (hôm nay đu rồi)' : 'ĐÁNH ĐU (bớt 20 sợ, +5 máu — 1 lần/ngày)', x: s.x, y: s.y };
      } else if (!promptPoi && this.hammock && !this.dayCycle.isNight && Math.hypot(this.hammock.x - this.player.x, this.hammock.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'NẰM VÕNG NGỦ TRƯA', x: s.x, y: s.y };
      } else if (!promptPoi && this.riceCart && !this.dayCycle.isNight && Math.hypot(this.riceCart.x - this.player.x, this.riceCart.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const done = this.cartTripDay === this.nightNumber ? this.cartTripCount : 0;
        this.promptScreen = { label: !this.paddies.some((pd) => pd.harvested) ? 'XE CHỞ LÚA (chưa gặt ô nào hôm nay)' : done >= 2 ? 'TRÂU KÉO XE MỆT — CHO ĂN 1 RAU' : 'THUÊ TRÂU KÉO XE CHỞ LÚA (chở 4 lon gạo về kho · đã chở ' + done + '/2 hôm nay' + (done === 1 ? ' · chuyến này xong +1 công đức' : '') + ')', x: s.x, y: s.y };
      } else if (!promptPoi && this.roLoose.some((f) => Math.hypot(f.x - this.player.x, f.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT CÁ RÔ NHẢY RA NGOÀI (thả lại vô lu)', x: s.x, y: s.y };
      } else if (!promptPoi && this.rainJar && Math.hypot(this.rainJar.x - this.player.x, this.rainJar.y - this.player.y) < 40) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        const jarLabel = this.locInJar > 0 && this.nightNumber - this.locJarDay >= 3 ? 'BÁN CÁ LÓC TRONG LU ($25/con, có ' + this.locInJar + ' con)' : this.locInJar > 0 ? 'LU CÓ CÁ LÓC ĐANG LỚN (' + this.locInJar + ' con, còn ' + (3 - (this.nightNumber - this.locJarDay)) + ' ngày)' + (this.locFedDay !== this.nightNumber && this.pantry.RAU >= 1 ? ' · CHO ĂN 1 RAU' : '') : this.roInJar > 0 && this.nightNumber - this.roJarDay >= 2 ? 'BẮT CÁ RÔ TRONG LU (lớn rồi — đói thì nướng ăn +25 bụng, không thì bán $25)' : this.roInJar > 0 ? 'LU CÓ CÁ RÔ ĐANG LỚN (' + this.roInJar + ' con, còn ' + (2 - (this.nightNumber - this.roJarDay)) + ' ngày)' + (this.roFedDay !== this.nightNumber && this.pantry.RAU >= 1 ? ' · CHO ĂN 1 RAU' : '') : this.rainJar.fill >= 0.25 && this.heat <= 0 && this.player.health >= this.player.maxHealth ? 'THẢ CÁ RÔ VÔ LU NUÔI ($10, 3 con, 2 đêm sau lớn)' : this.rainJar.fill >= 0.25 ? 'MÚC NƯỚC MƯA' : 'LU CẠN';
        this.promptScreen = { label: jarLabel, x: s.x, y: s.y };
      } else if (!promptPoi && this.turtleNest && Math.hypot(this.turtleNest.x - this.player.x, this.turtleNest.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BỚI TRỨNG RÙA', x: s.x, y: s.y };
      } else if (!promptPoi && this.clams.some((c) => Math.hypot(c.x - this.player.x, c.y - this.player.y) < 40)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'MÓC NGHÊU SÒ', x: s.x, y: s.y };
      } else if (!promptPoi && this.shoal && Math.hypot(this.shoal.x - this.player.x, this.shoal.y - this.player.y) < 100) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'QUĂNG LƯỚI BẮT CÁ', x: s.x, y: s.y };
      } else if (!promptPoi && this.well && Math.hypot(this.well.x - this.player.x, this.well.y + 56 - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.well.x, this.well.y - 4);
        this.promptScreen = { label: this.medUsedDay === this.nightNumber ? 'ĐÃ CHẾ THUỐC HÔM NAY' : 'CHẾ THUỐC (1 rau 1 cá)', x: s.x, y: s.y };
      } else if (!promptPoi && this.well && Math.hypot(this.well.x - this.player.x, this.well.y - this.player.y) < 50) {
        const s = this.camera.worldToScreen(this.well.x, this.well.y - 60);
        this.promptScreen = { label: !this.dayCycle.isNight && this.sickHouses.size > 0 && this.waterDay !== this.nightNumber && this.well.level >= 0.25 ? 'GÁNH NƯỚC CHO NHÀ ỐM (1 gàu giếng, khỏi ngay +1 công đức)' : !this.wellCovered && this.nightNumber >= 3 && !this.dayCycle.isNight ? 'ĐẬY NẮP GIẾNG (1 tre)' : this.well.level <= 0 ? 'GIẾNG CẠN — ĐỢI MƯA' : this.well.cd > 0 ? `GIẾNG (${Math.ceil(this.well.cd)}s)` : `MÚC NƯỚC GIẾNG (${Math.ceil(this.well.level * 4)}/4)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.militia && !this.militia.hired && Math.hypot(this.militia.x - this.player.x, this.militia.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.militia.x, this.militia.y - 60);
        this.promptScreen = { label: this.militia.hp < 100 ? 'ANH SÁU ĐANG BĂNG BÓ' : 'THUÊ DÂN QUÂN ĐÊM NAY ($60)', x: s.x, y: s.y };
      } else if (!promptPoi && this.blackBoat && !this.blackBoat.bought && Math.hypot(this.blackBoat.x - this.player.x, this.blackBoat.y - this.player.y) < 190) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'GHE CHỢ ĐEN', x: s.x, y: s.y };
      } else if (!promptPoi && this.dinh && this.dayCycle.isNight && Math.hypot(this.dinh.x - this.player.x, this.dinh.y + 10 - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.dinh.x, this.dinh.y - 150);
        this.promptScreen = {
          label:
            this.moonShadow && !this.moonShadow.isDead && !this.moonShadowLured
              ? 'GÕ MÕ DỤ BÓNG TRĂNG'
              : this.nightOmens.event === 'TRANG_RAM' && this.fullMoonLanterns < 3
                ? `ĐỐT ĐÈN TRỜI (${this.fullMoonLanterns}/3, 1 dầu 1 tre)`
                : this.alarmNight === this.nightNumber
                  ? this.meritReady && this.deeds >= 10
                    ? 'ĐỔI 10 CÔNG ĐỨC LẤY BÙA VÀNG'
                    : this.meritReady && this.deeds >= 5
                      ? 'ĐỔI 5 CÔNG ĐỨC LẤY BÙA'
                      : 'XEM SỔ CÔNG ĐỨC (' + this.deeds + '/5 ĐỔI BÙA)'
                  : this.cricketsCaught > 0 && this.cricketFightDay !== this.nightNumber
                    ? 'ĐÁ DẾ (còn ' + this.cricketsCaught + ' con dế — thắng được $10)'
                    : 'GÕ MÕ BÁO ĐỘNG',
          x: s.x,
          y: s.y,
        };
      } else if (!promptPoi && this.swallowNest && !this.swallowNest.harvested && !this.dayCycle.isNight && this.dayCycle.time01 < 0.3 && Math.hypot(this.swallowNest.x - this.player.x, this.swallowNest.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.swallowNest.x, this.swallowNest.y - 60);
        this.promptScreen = { label: this.deeds < 1 ? 'TỔ YẾN (CẦN 1 CÔNG ĐỨC MỚI HÁI ĐƯỢC)' : 'HÁI TỔ YẾN BÁN $100 (MẤT 1 CÔNG ĐỨC)', x: s.x, y: s.y };
      } else if (!promptPoi && this.kids.length >= 2 && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.45 && this.terrain.delta && Math.hypot(this.terrain.delta.village.x - this.player.x, this.terrain.delta.village.y - this.player.y) < 130) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: this.teachDay === this.nightNumber ? 'HÔM NAY DẠY RỒI' : 'DẠY TRẺ HỌC CHỮ (+1 CÔNG ĐỨC, BỚT 10 SỢ)', x: s.x, y: s.y };
      } else if (!promptPoi && this.granny && !this.dayCycle.isNight && Math.hypot(this.granny.x - this.player.x, this.granny.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.granny.x, this.granny.y - 60);
        this.promptScreen = { label: this.betelSets > 0 ? (this.betelGiftDay === this.nightNumber ? 'BÀ TƯ (hôm nay biếu rồi)' : 'BIẾU TRẦU CAU CHO BÀ TƯ (+1 công đức, bớt 10 sợ)') : 'BÀ TƯ (có trầu cau thì biếu bà một bộ)', x: s.x, y: s.y };
      } else if (!promptPoi && this.dikePost && !this.dayCycle.isNight && Math.hypot(this.dikePost.x - this.player.x, this.dikePost.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.dikePost.x, this.dikePost.y - 60);
        this.promptScreen = { label: this.villageDikeBuilt ? 'ĐÊ BAO LÀNG ĐÃ XONG (nước lũ không vô làng)' : `GÓP TRE XÂY ĐÊ BAO LÀNG (${this.villageDike}/8, 1 tre)`, x: s.x, y: s.y };
      } else if (!promptPoi && this.radioSpot && !this.dayCycle.isNight && Math.hypot(this.radioSpot.x - this.player.x, this.radioSpot.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.radioSpot.x, this.radioSpot.y - 60);
        this.promptScreen = { label: this.radioDay === this.nightNumber ? 'ĐÀI PHÁT THANH (HÔM NAY NGHE RỒI)' : 'NGHE ĐÀI DỰ BÁO (biết điềm đêm nay)', x: s.x, y: s.y };
      } else if (!promptPoi && this.dinh && !this.dayCycle.isNight && Math.hypot(this.dinh.x - this.player.x, this.dinh.y + 10 - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.dinh.x, this.dinh.y - 150);
        this.promptScreen = { label: this.dinhPrompt(), x: s.x, y: s.y };
      } else if (!promptPoi && this.stage && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.operaNight === this.nightNumber && this.operaWatchedNight !== this.nightNumber && Math.hypot(this.stage.x - this.player.x, this.stage.y + 40 - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.stage.x, this.stage.y - 110);
        this.promptScreen = { label: 'NGỒI COI HÁT BỘI ĐÊM RẰM (cả làng bớt sợ, dân quân bắn mạnh hơn)', x: s.x, y: s.y };
      } else if (!promptPoi && this.lionPos && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.lionNight === this.nightNumber && this.lionTippedNight !== this.nightNumber && Math.hypot(this.lionPos.x - this.player.x, this.lionPos.y - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.lionPos.x, this.lionPos.y - 70);
        this.promptScreen = { label: this.player.cash < 10 ? 'MÚA LÂN ĐÊM RẰM (cần $10 để mừng lân)' : 'MỪNG LÂN $10 (cả làng vui, dân quân bắn mạnh hơn)', x: s.x, y: s.y };
      } else if (!promptPoi && this.mirrorSpot && this.dayCycle.isNight && this.nightOmens.event === 'TRANG_RAM' && this.puppetNight === this.nightNumber && this.puppetWatchedNight !== this.nightNumber && Math.hypot(this.mirrorSpot.x - this.player.x, this.mirrorSpot.y - this.player.y) < 90) {
        const s = this.camera.worldToScreen(this.mirrorSpot.x, this.mirrorSpot.y - 70);
        this.promptScreen = { label: 'COI MÚA RỐI NƯỚC ĐÊM RẰM (bớt 15 sợ, lì xì $5)', x: s.x, y: s.y };
      } else if (!promptPoi && this.fisherman && !this.dayCycle.isNight && this.dayCycle.time01 <= 0.2 && Math.hypot(this.fisherman.x - this.player.x, this.fisherman.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.fisherman.x, this.fisherman.y - 70);
        this.promptScreen = { label: this.baitWeek === Math.floor(this.nightNumber / 7) ? `MỒI CÂU TUẦN NÀY CÒN HIỆU NGHIỆM (còn ${this.baitUntil - this.nightNumber} đêm)` : 'NGHE LÃO NGƯ PHỦ DẠY CÂU (miễn phí, mỗi tuần 1 lần)', x: s.x, y: s.y };
      } else if (!promptPoi && this.teller && !this.dayCycle.isNight && Math.hypot(this.teller.x - this.player.x, this.teller.y - this.player.y) < 60) {
        const s = this.camera.worldToScreen(this.teller.x, this.teller.y - 60);
        this.promptScreen = { label: this.tellerDay === this.nightNumber ? 'ĐÃ XEM QUẺ' : 'XEM QUẺ ($20)', x: s.x, y: s.y };
      } else if (!promptPoi && this.hasBuffalo && !this.buffalo.riding && Math.hypot(this.buffalo.x - this.player.x, this.buffalo.y - this.player.y) < 70) {
        const s = this.camera.worldToScreen(this.buffalo.x, this.buffalo.y - 90);
        this.promptScreen = { label: this.buffaloPrompt(), x: s.x, y: s.y };
      } else if (!promptPoi && !this.dog.petToday && Math.hypot(this.dog.x - this.player.x, this.dog.y - this.player.y) < 56) {
        const s = this.camera.worldToScreen(this.dog.x, this.dog.y - 40);
        this.promptScreen = { label: 'VUỐT VE MỰC', x: s.x, y: s.y };
      } else if (!promptPoi && this.dayCycle.isNight && this.nightOmens.event === 'KHONG_TRANG' && this.fireflySpots.some((q) => Math.hypot(q.x - this.player.x, q.y - this.player.y) < 50)) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT ĐOM ĐÓM BỎ LỌ (' + this.fireflies + '/3 con, đã có ' + this.fireflyJars + ' lọ)', x: s.x, y: s.y };
      } else if (!promptPoi && this.dayCycle.isNight && this.jarT <= 0 && this.terrain.delta!.elevationAt(this.player.x, this.player.y) > 0.55) {
        const s = this.camera.worldToScreen(this.player.x, this.player.y - 70);
        this.promptScreen = { label: 'BẮT ĐOM ĐÓM', x: s.x, y: s.y };
      }
    }
    // things lying on the ground go under everyone standing on it
    if (this.terrain.delta) this.renderGroundLayer(ctx);
    // standing tall grass is depth-sorted with the people, trees and houses around it
    if (this.tallGrass) {
      const sc = this.camera.getVirtualScale();
      const hw = this.camera.virtualWidth / sc / 2;
      const hh = this.camera.virtualHeight / sc / 2;
      this.grassMovers.length = 0;
      this.grassMovers.push(this.player, this.dog);
      for (const z of this.zombies) if (!z.isDead && Math.abs(z.x - this.camera.x) < hw + 40 && Math.abs(z.y - this.camera.y) < hh + 40) this.grassMovers.push(z);
      this.grassStanding.length = 0;
      this.tallGrass.collectStanding(this.camera.x - hw, this.camera.y - hh, this.camera.x + hw, this.camera.y + hh, (x, y) => this.grassBurnt(x, y), this.grassStanding);
      for (const k of this.grassStanding) this.depthQueue.push(k.y, 30, k);
    }
    for (const b of this.banyans) if (this.camera.isVisible(b.x, b.y, 260)) this.depthQueue.push(b.y, 32, b);
    if (!this.dayCycle.isNight) for (const k of this.kids) if (this.camera.isVisible(k.x, k.y, 30)) this.depthQueue.push(k.y, 34, k);
    if (this.lostKid && this.camera.isVisible(this.lostKid.x, this.lostKid.y, 30)) this.depthQueue.push(this.lostKid.y, 35, this.lostKid);
    if (this.wanderer && this.camera.isVisible(this.wanderer.x, this.wanderer.y, 30)) this.depthQueue.push(this.wanderer.y, 46, this.wanderer);
    if (this.fisherman && this.camera.isVisible(this.fisherman.x, this.fisherman.y, 60)) this.depthQueue.push(this.fisherman.y, 46, this.fisherman);
    for (const c of this.crocs) if (this.camera.isVisible(c.x, c.y, 90)) this.depthQueue.push(c.y, 37, c);
    if (this.dinh) { const dm = dinhMetrics(this.dinhLv); if (this.camera.isVisible(this.dinh.x, this.dinh.y - dm.h / 2, Math.max(dm.w, dm.h) / 2 + 20)) this.depthQueue.push(this.dinh.y, 39, this.dinh); }
    if (this.well && this.camera.isVisible(this.well.x, this.well.y, 60)) this.depthQueue.push(this.well.y, 41, this.well);
    // Lu nuoc mua dung canh gieng, sort theo chan nhu gieng: truoc day no ve sau
    // ca depth queue nen cu nam tren mai nha khi dat trung hinh nha.
    if (this.rainJar && this.camera.isVisible(this.rainJar.x, this.rainJar.y, 60)) this.depthQueue.push(this.rainJar.y, 58, this.rainJar);
    if (this.altar && this.camera.isVisible(this.altar.x, this.altar.y, 60)) this.depthQueue.push(this.altar.y, 42, this.altar);
    if (this.temple && this.camera.isVisible(this.temple.x, this.temple.y, 60)) this.depthQueue.push(this.temple.y, 47, this.temple);
    if (this.ongDia && this.camera.isVisible(this.ongDia.x, this.ongDia.y, 60)) this.depthQueue.push(this.ongDia.y, 43, this.ongDia);
    if (this.stage && this.camera.isVisible(this.stage.x, this.stage.y - 50, 140)) this.depthQueue.push(this.stage.y, 44, this.stage);
    for (const f of this.figs) if (this.camera.isVisible(f.x, f.y - 60, 120)) this.depthQueue.push(f.y, 45, f);
    if (this.militia && this.camera.isVisible(this.militia.x, this.militia.y, 60)) this.depthQueue.push(this.militia.y, 40, this.militia);
    if (this.teller && !this.dayCycle.isNight && this.camera.isVisible(this.teller.x, this.teller.y, 60)) this.depthQueue.push(this.teller.y, 38, this.teller);
    if (this.hasBuffalo && this.camera.isVisible(this.buffalo.x, this.buffalo.y, 90)) this.depthQueue.push(this.buffalo.riding ? this.player.y - 1 : this.buffalo.y, 36, this.buffalo);
    if (this.hasCalf && this.camera.isVisible(this.calf.x, this.calf.y, 60)) this.depthQueue.push(this.calf.y, 36, this.calf);
    if (this.hoMay && !this.hoMay.dead && this.camera.isVisible(this.hoMay.x, this.hoMay.y, 300)) this.depthQueue.push(this.hoMay.y, 33, this.hoMay);
    for (const v of this.people) {
      if (v.state === 'OUT' && this.camera.isVisible(v.x, v.y, 40)) this.depthQueue.push(v.y, 31, v);
    }
    this.depthQueue.sortAndIterate((item) => {
      switch (item.kind) {
        case 0:
          this.terrain.renderWall34(ctx, item.ref as WallProp, this.assets, this.player.isDead ? undefined : this.playerPosScratch);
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
          if (this.hidden) ctx.globalAlpha = 0.55;
          this.player.render(ctx, this.assets);
          ctx.globalAlpha = 1;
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
        case 15: {
          const poi = item.ref as DeltaPoi;
          if (poi.kind === 'BENCH') renderBench(ctx, poi.x, poi.y, this.dayCycle.isNight);
          if (poi.kind === 'GAUGE') renderGauge(ctx, poi.x, poi.y, this.terrain.delta?.tide ?? 0, poi.done);
          const near = poi === promptPoi;
          renderPoi(ctx, poi, this.runClock, this.dayCycle.isNight, near, '');
          if (near) {
            const s = this.camera.worldToScreen(poi.x, poi.y - 62);
            this.promptScreen = { label: this.deltaPrompt(poi).replace(/^E:\s*/, ''), x: s.x, y: s.y };
          }
          break;
        }
        case 16: {
          const n = item.ref as ResNode;
          this.village.renderNode(ctx, n, this.runClock, n === promptNode || n === this.dog.pointAt, this.nodeUsable(n));
          break;
        }
        case 17:
          this.village.renderTrap(ctx, item.ref as Trap, this.runClock, this.dayCycle.isNight);
          break;
        case 19:
          renderDrift(ctx, item.ref as Drift, this.runClock);
          break;
        case 34: {
          const k = item.ref as { x: number; y: number; seed: number };
          this.drawKid(ctx, k.x, k.y, this.runClock + k.seed, false);
          break;
        }
        case 45:
          this.drawFig(ctx, item.ref as { x: number; y: number; day: number });
          break;
        case 44:
          this.drawStage(ctx);
          break;
        case 43:
          this.drawOngDia(ctx);
          break;
        case 42:
          this.drawAltar(ctx);
          break;
        case 47: {
          const t = item.ref as { x: number; y: number };
          VP.drawWaterTemple(ctx, t.x, t.y, this.calmNight === this.nightNumber + 1 || this.calmNight === this.nightNumber, this.runClock);
          break;
        }
        case 48: {
          const sb2 = item.ref as { x: number; y: number };
          drawSongBoatSprite(ctx, sb2.x, sb2.y, Math.round(Math.sin(this.runClock) * 1), this.runClock);
          break;
        }
        case 49: {
          const rb = item.ref as { x: number; y: number; ours: boolean };
          drawRaceBoatSprite(ctx, rb.x, rb.y, rb.ours, Math.floor(this.runClock * 3) % 2);
          break;
        }
        case 50: {
          const hl2 = item.ref as { x: number; y: number };
          VP.drawHealer(ctx, hl2.x, hl2.y, this.runClock);
          break;
        }
        case 51: {
          const cs2 = item.ref as { x: number; y: number };
          VP.drawCakeSeller(ctx, cs2.x, cs2.y, this.runClock);
          break;
        }
        case 52: {
          const cv2 = item.ref as { x: number; y: number };
          VP.drawCheVendor(ctx, cv2.x, cv2.y, this.runClock);
          break;
        }
        case 53: {
          const kv2 = item.ref as { x: number; y: number };
          VP.drawKeoVendor(ctx, kv2.x, kv2.y, this.runClock);
          break;
        }
        case 54: {
          const gn = item.ref as { x: number; y: number };
          VP.drawGranny(ctx, gn.x, gn.y, this.runClock);
          break;
        }
        case 54: {
          const sc2 = item.ref as { x: number; y: number };
          VP.drawScholar(ctx, sc2.x, sc2.y, this.runClock);
          break;
        }
        case 55: {
          const sp2 = item.ref as { x: number; y: number };
          VP.drawStarPriestess(ctx, sp2.x, sp2.y, this.runClock);
          break;
        }
        case 41:
          this.drawWell(ctx);
          break;
        case 40:
          this.drawMilitia(ctx);
          break;
        case 39: {
          const d = item.ref as { x: number; y: number };
          this.drawDinh(ctx, d.x, d.y, this.prayerNight === this.nightNumber || this.prayerNight === this.nightNumber + 1);
          break;
        }
        case 38: {
          const t = item.ref as { x: number; y: number };
          this.drawTeller(ctx, t.x, t.y, this.runClock);
          break;
        }
        case 37:
          (item.ref as Croc).render(ctx, this.runClock);
          break;
        case 36: {
          const b = item.ref as Buffalo;
          b.render(ctx, this.runClock, !b.riding && !this.dayCycle.isNight && !b.isCalf, this.terrain.delta ? this.terrain.delta.depthAt(b.x, b.y) : 0);
          break;
        }
        case 35: {
          const k = item.ref as { x: number; y: number };
          this.drawKid(ctx, k.x, k.y, this.runClock, true);
          break;
        }
        case 46: {
          const w = item.ref as { x: number; y: number; state: string };
          drawVillager(ctx, w.x, w.y, 'FISHER', this.runClock, false);
          if (w.state === 'LOST') {
            ctx.fillStyle = '#f0d8a0';
            ctx.font = 'bold 16px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('?', w.x, w.y - 66);
          }
          break;
        }
        case 33:
          (item.ref as HoMay).render(ctx);
          break;
        case 32:
          renderBanyan(ctx, item.ref as Banyan, this.runClock, this.dayCycle.isNight);
          break;
        case 31: {
          drawPerson(ctx, item.ref as Villager, this.runClock);
          break;
        }
        case 30:
          this.tallGrass?.drawClump(ctx, item.ref as Clump, this.runClock, this.weather.wind, this.grassMovers);
          break;
        case 29:
          renderDuck(ctx, item.ref as Duck, this.runClock, this.dayCycle.isNight);
          break;
        case 56: {
          const h = item.ref as (typeof this.wildlife.hens)[number];
          if (this.dayCycle.isNight) CS.drawRoostingHen(ctx, h.x, h.y, h.brown);
          else CS.drawHen(ctx, h.x, h.y, h.face, h.brown, h.peck > 0 && Math.floor(h.peck * 4) % 3 === 0, Math.floor((h.x + h.y) / 10) % 2);
          break;
        }
        case 57: {
          const e = item.ref as (typeof this.wildlife.eggs)[number];
          CS.drawEgg(ctx, e.x, e.y, e.gold);
          break;
        }
        case 58: {
          const rj = item.ref as { x: number; y: number; fill: number };
          VP.drawRainJar(ctx, rj.x, rj.y, rj.fill, this.kit.has('SAO'), this.runClock, this.locInJar, this.roInJar);
          break;
        }
        case 59: {
          const sb3 = item.ref as { x: number; y: number };
          drawRowBoatSprite(ctx, sb3.x, sb3.y, 1, true, Math.floor(this.runClock * 2) % 2);
          break;
        }
        case 28:
          (item.ref as MaLai).render(ctx, this.runClock);
          break;
        case 27: {
          const b = item.ref as MarketBoat;
          renderMarketBoat(ctx, b, this.runClock, !b.sold && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 190);
          break;
        }
        case 26: {
          const s = item.ref as Sluice;
          renderSluice(ctx, s, this.runClock, Math.hypot(s.x - this.player.x, s.y - this.player.y) < 56);
          break;
        }
        case 25: {
          const t = item.ref as Tomb;
          const tended = t.tendedDay === this.nightNumber || (this.dayCycle.isNight && t.tendedDay === this.nightNumber - 1);
          renderTomb(ctx, t, this.runClock, this.dayCycle.isNight, tended, Math.hypot(t.x - this.player.x, t.y - this.player.y) < 50);
          break;
        }
        case 24:
          renderBoat(ctx, item.ref as Boat, this.runClock);
          break;
        case 23: {
          const st = item.ref as { x: number; y: number; fake: boolean };
          drawStranger(ctx, st.x, st.y, this.runClock, st.fake);
          break;
        }
        case 22: {
          const gr = item.ref as Gear;
          renderGear(ctx, gr, this.runClock, Math.hypot(gr.x - this.player.x, gr.y - this.player.y) < 44);
          break;
        }
        case 21:
          (item.ref as Serpent).render(ctx, this.runClock);
          break;
        case 20: {
          const n = item.ref as Nest;
          renderNest(ctx, n, this.runClock, !n.looted && Math.hypot(n.x - this.player.x, n.y - this.player.y) < 46);
          break;
        }
        case 18: {
          const wade = deltaWorld ? deltaWorld.depthAt(this.dog.x, this.dog.y) : 0;
          this.dog.render(ctx, wade);
          break;
        }
      }
    });

    this.terrain.renderProjectilesOverlay(ctx);

    for (const a of this.acidProjectiles) {
      const t = Math.min(1, a.elapsed / a.flightTime);
      const h = Math.round(Math.sin(t * Math.PI) * 19) * 2;
      ctx.fillStyle = '#b8e36b';
      ctx.fillRect(Math.round(a.x * 0.5) * 2 - 4, Math.round(a.y * 0.5) * 2 - h - 4, 8, 8);
    }

    this.wildlife.render(ctx, this.runClock);
    this.renderVillageLife(ctx);
    this.fishing.renderLine(ctx, this.player, this.runClock);
    if (this.village.buildMode && this.state === GameState.PLAYING) {
      const bp = this.buildPoint();
      const k = this.village.selected;
      // Vong 19 — cai thien D: hien vong pham vi khi chon cong trinh co tam tac dung
      const br = this.buildRange(k);
      if (br > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(242, 179, 90, 0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(242, 179, 90, 0.06)';
        ctx.fill();
        ctx.restore();
      }
      this.village.renderGhost(ctx, bp.x, bp.y, this.village.canAfford(k) && this.canPlaceAt(k, bp.x, bp.y), this.runClock);
    }
    for (const b of this.bullets) b.render(ctx);
    this.particles.renderParticles(ctx, this.assets);

    this.camera.restoreTransform(ctx);

    // Time-of-day colour grade (before lighting so lamps stay warm; works for both the WebGL and 2D presentation paths)
    const sky = this.dayCycle.state;
    if (this.hail && this.weather.intensity > 0.6 && this.terrain.delta) {
      // hailstones: white pellets streaking down, bouncing off the ground
      const t = this.runClock;
      ctx.fillStyle = 'rgba(235, 245, 255, 0.85)';
      for (let k = 0; k < 90; k++) {
        const hx = (k * 97.3 + t * 40) % virtW;
        const hy = (k * 53.7 + t * (260 + (k % 5) * 30)) % virtH;
        ctx.fillRect(Math.floor(hx), Math.floor(hy), 1, 2);
      }
    }
    if (this.rainbowT > 0 && this.terrain.delta) {
      // A rainbow over the river: seven pixel bands on a wide arc, fading in and out
      const a = Math.min(1, (60 - this.rainbowT) / 4) * Math.min(1, this.rainbowT / 10) * 0.22 * this.daylight();
      if (a > 0.01) {
        const cols = ['#e84a3a', '#f08a3a', '#f0d040', '#6ac04a', '#3a9ad8', '#4a5ac8', '#8a4ac8'];
        const cx = Math.round(virtW * 0.62);
        const cy = Math.round(virtH * 0.95);
        const R = Math.round(virtH * 0.85);
        ctx.globalAlpha = a;
        for (let b = 0; b < cols.length; b++) {
          ctx.fillStyle = cols[b];
          const rr = R - b * 2;
          for (let deg = 200; deg <= 340; deg += 0.6) {
            const th = (deg * Math.PI) / 180;
            ctx.fillRect(Math.round(cx + Math.cos(th) * rr), Math.round(cy + Math.sin(th) * rr * 0.75), 2, 2);
          }
        }
        // Cau vong doi (muc Cao): vong phu mo hon, lech ra ngoai 16px
        if (qualityGates(this.graphicsQuality).extraSky) {
          ctx.globalAlpha = a * 0.45;
          for (let b = 0; b < cols.length; b++) {
            ctx.fillStyle = cols[b];
            const rr = R + 16 - b * 2;
            for (let deg = 200; deg <= 340; deg += 0.6) {
              const th = (deg * Math.PI) / 180;
              ctx.fillRect(Math.round(cx + Math.cos(th) * rr), Math.round(cy + Math.sin(th) * rr * 0.75), 2, 2);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
    }
    // Cloud shadows sliding over land, water and everyone on it by day, with the wind
    if (this.terrain.delta) {
      const day = this.daylight();
      if (day > 0.25) {
        const d = this.terrain.delta;
        const strength = 0.16 * day * (1 + this.weather.intensity * 1.2);
        const drift = this.runClock * (14 + this.weather.wind * 30);
        const span = d.worldW + 900;
        // Bước 9: bake 1 đám mây mờ (4 lobe chồng nhau, cùng hình với trước) 1 lần rồi kéo ngang
        // bằng drawImage, thay vì vẽ ~1000 fillRect mỗi khung. 1 px sprite = 2 world.
        if (!this.cloudSprite) {
          const cv = document.createElement('canvas');
          cv.width = 320;
          cv.height = 140;
          const c2 = cv.getContext('2d')!;
          c2.fillStyle = '#0e141e';
          for (let k = 0; k < 4; k++) {
            const lx = 160 + Math.sin(3 * 3.1 + k * 1.7) * 60;
            const ly = 70 + Math.cos(3 * 2.3 + k * 2.9) * 25;
            const rx = 55 + ((3 * 41 + k * 67) % 45);
            const ry = Math.round(rx * 0.45);
            for (let yy = -ry; yy <= ry; yy += 2) {
              const f = 1 - (yy * yy) / (ry * ry);
              const half = Math.round((rx * Math.sqrt(f)) / 2) * 2;
              c2.fillRect(Math.round((lx - half) / 2) * 2, Math.round((ly + yy) / 2) * 2, half * 2, 2);
            }
          }
          this.cloudSprite = cv;
        }
        this.camera.applyTransform(ctx);
        ctx.globalAlpha = strength;
        for (let i = 0; i < 9; i++) {
          const cx = ((((i * 523.7) % span) + drift) % span) - 450;
          const cy = 200 + ((i * 337.1) % (d.worldH - 300));
          if (!this.camera.isVisible(cx, cy, 420)) continue;
          const s = (140 + ((i * 37) % 90)) / 160;
          ctx.drawImage(this.cloudSprite, Math.round((cx - 320 * s) / 2) * 2, Math.round((cy - 140 * s) / 2) * 2, Math.round((640 * s) / 2) * 2, Math.round((280 * s) / 2) * 2);
        }
        ctx.globalAlpha = 1;
        this.camera.restoreTransform(ctx);
      }
    }
        if (sky.gradeR + sky.gradeG + sky.gradeB < 762) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${sky.gradeR}, ${sky.gradeG}, ${sky.gradeB})`;
      ctx.fillRect(0, 0, virtW, virtH);
      ctx.restore();
    }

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
      [...this.lightPoints, ...((this.jarT > 0 || this.fireflyJars > 0) ? [{ x: this.player.x, y: this.player.y - 10 }] : []), ...this.patrolLights()],
      this.terrain.isNight ? this.windowLights : []
    );

    if (this.terrain.delta) {
      // Lantern, window and campfire light shimmering in the water (Kingdom-style signature)
      this.camera.applyTransform(ctx);
      const glow = Math.min(1, this.dayCycle.state.darkness * 1.8);
      // Reflections are the night's biggest draw cost (34 depthAt calls per light): only reflect
      // lights actually on screen — window lights off screen were the bulk of it
      const visLights = this.lightPoints.filter((l) => this.camera.isVisible(l.x, l.y, 200));
      this.terrain.delta.renderLightReflections(ctx, visLights, this.runClock, glow);
      if (this.terrain.isNight) {
        const visWindows = this.windowLights.filter((l) => this.camera.isVisible(l.x, l.y, 200));
        this.terrain.delta.renderLightReflections(ctx, visWindows, this.runClock, glow * 0.6);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.terrain.delta && this.terrain.isNight) {
      this.camera.applyTransform(ctx);
      renderFireflies(ctx, vLeft, vTop, vW, vH, this.runClock, (x, y) => this.terrain.delta!.elevationAt(x, y));
      this.serpent?.renderGlow(ctx, this.runClock);
      if (this.stranger) drawStrangerGlow(ctx, this.stranger.x, this.stranger.y, this.runClock, this.stranger.fake);
      for (const m of this.wisps.list) m.renderGlow(ctx, this.runClock);
      for (const m of this.maLai) m.renderGlow(ctx, this.runClock);
      // drowned with a silver purse at the belt glint in the dark
      const tw = Math.floor(this.runClock * 4) % 3;
      for (const z of this.zombies) {
        if (z.isDead || !this.hasPurse(z) || !this.camera.isVisible(z.x, z.y, 30)) continue;
        const x = Math.round(z.x / 2) * 2 + 6;
        const y = Math.round(z.y / 2) * 2 - 22;
        ctx.fillStyle = '#c8a040';
        ctx.fillRect(x - 2, y, 6, 6);
        ctx.fillStyle = '#fff0a0';
        if (tw === 0) {
          ctx.fillRect(x, y - 4, 2, 2);
          ctx.fillRect(x - 4, y + 2, 2, 2);
          ctx.fillRect(x + 4, y + 2, 2, 2);
        } else ctx.fillRect(x, y + 2, 2, 2);
      }
      // Người Chìm ban đêm: rim-light mờ + mắt phát sáng nhẹ để thấy địch mà không mất không khí kinh dị
      for (const z of this.zombies) {
        if (z.isDead || !this.camera.isVisible(z.x, z.y, 60)) continue;
        z.renderNightGlow(ctx, this.assets, this.player, this.nightOmens.event === 'TRANG_MAU');
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.torches.count) {
      this.camera.applyTransform(ctx);
      this.torches.render(ctx, this.dayCycle.state.darkness, this.runClock, (x, y, r) => this.camera.isVisible(x, y, r));
      this.camera.restoreTransform(ctx);
    }
    if (this.terrain.delta) {
      this.camera.applyTransform(ctx);
      this.renderLanternHalos(ctx);
      this.camera.restoreTransform(ctx);
    }
    if (this.treasure && this.camera.isVisible(this.treasure.x, this.treasure.y, 40)) {
      this.camera.applyTransform(ctx);
      const X = Math.round(this.treasure.x / 2) * 2;
      const Y = Math.round(this.treasure.y / 2) * 2;
      for (let k = -10; k <= 10; k += 2) {
        ctx.fillStyle = '#c8281e';
        ctx.fillRect(X + k, Y + k / 2, 4, 2);
        ctx.fillRect(X + k, Y - k / 2, 4, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.bucket && !this.player.isDead) {
      this.camera.applyTransform(ctx);
      const X = Math.round(this.player.x / 2) * 2 + 10;
      const Y = Math.round(this.player.y / 2) * 2 - 20;
      ctx.fillStyle = '#5a3a1e';
      ctx.fillRect(X, Y, 10, 8);
      ctx.fillStyle = '#6ab0e0';
      ctx.fillRect(X + 2, Y, 6, 2);
      this.camera.restoreTransform(ctx);
    }
    if (this.leeches > 0 && !this.player.isDead) {
      this.camera.applyTransform(ctx);
      const X = Math.round(this.player.x / 2) * 2;
      const Y = Math.round(this.player.y / 2) * 2 - Math.min(10, Math.round(this.player.wadeDepth / 2) * 2);
      for (let k = 0; k < this.leeches; k++) {
        const wob = Math.round(Math.sin(this.runClock * 6 + k)) * 2;
        ctx.fillStyle = '#1a120e';
        ctx.fillRect(X - 6 + k * 3, Y - 10 - (k % 2) * 4 + wob, 4, 6);
        ctx.fillStyle = '#6a2a2a';
        ctx.fillRect(X - 6 + k * 3, Y - 10 - (k % 2) * 4 + wob, 2, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.procession) {
      const pr = this.procession;
      const k = Math.min(1, pr.t / 30);
      this.camera.applyTransform(ctx);
      for (let i = 0; i < 5; i++) {
        const kk = Math.max(0, k - i * 0.03);
        const X = Math.round((pr.x0 + (pr.x1 - pr.x0) * kk) / 2) * 2 - i * 4;
        const Y = Math.round((pr.y0 + (pr.y1 - pr.y0) * kk) / 2) * 2 + i * 14;
        const bob = Math.floor(this.runClock * 6 + i) % 2 ? -2 : 0;
        const coat = i === 0 ? '#c8281e' : i === 1 ? '#2a4a8a' : '#8a6a3a';
        ctx.fillStyle = '#14100c';
        ctx.fillRect(X - 5, Y - 34 + bob, 10, 34);
        ctx.fillStyle = coat;
        ctx.fillRect(X - 3, Y - 26 + bob, 6, 22);
        ctx.fillStyle = '#d8a878';
        ctx.fillRect(X - 3, Y - 32 + bob, 6, 6);
        if (i === 0) {
          // khăn vấn of the bride and a red parasol held over her
          ctx.fillStyle = '#e8c050';
          ctx.fillRect(X - 4, Y - 36 + bob, 8, 4);
          ctx.fillStyle = '#c8281e';
          ctx.fillRect(X - 14, Y - 52 + bob, 28, 4);
          ctx.fillRect(X - 10, Y - 56 + bob, 20, 4);
          ctx.fillStyle = '#5a3a1e';
          ctx.fillRect(X, Y - 48 + bob, 2, 14);
        } else if (i === 1) {
          ctx.fillStyle = '#1a2a4a';
          ctx.fillRect(X - 4, Y - 36 + bob, 8, 4);
        } else {
          // a covered tray of betel and wedding cakes
          ctx.fillStyle = '#c8281e';
          ctx.fillRect(X - 6, Y - 40 + bob, 12, 4);
          ctx.fillStyle = '#e8c050';
          ctx.fillRect(X - 4, Y - 42 + bob, 8, 2);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.stranded && this.camera.isVisible(this.stranded.x, this.stranded.y, 60)) {
      this.camera.applyTransform(ctx);
      const sf = this.stranded;
      for (let k = 0; k < 3; k++) {
        const X = Math.round((sf.x - 18 + k * 18) / 2) * 2;
        const Y = Math.round(sf.y / 2) * 2;
        const kid = k === 2;
        const h = kid ? 22 : 34;
        const wave = Math.floor(this.runClock * 5 + k) % 2;
        ctx.fillStyle = '#14100c';
        ctx.fillRect(X - 5, Y - h, 10, h);
        ctx.fillStyle = k === 0 ? '#3a5a8a' : k === 1 ? '#9a3a32' : '#e8e0d0';
        ctx.fillRect(X - 3, Y - h + 8, 6, h - 12);
        ctx.fillStyle = '#d8a878';
        ctx.fillRect(X - 3, Y - h + 2, 6, 6);
        if (!kid) {
          ctx.fillStyle = '#d8a878';
          ctx.fillRect(X + 4, Y - h - 6 + wave * 2, 2, 10);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.paradeNight === this.nightNumber && this.dayCycle.isNight && this.dayCycle.time01 < 0.75 && this.terrain.delta) {
      this.camera.applyTransform(ctx);
      const v = this.terrain.delta.village;
      for (let k = 0; k < 7; k++) {
        const a = this.runClock * 0.25 + (k / 7) * Math.PI * 2;
        const X = Math.round((v.x + Math.cos(a) * 170) / 2) * 2;
        const Y = Math.round((v.y + Math.sin(a) * 110) / 2) * 2;
        const bob = Math.floor(this.runClock * 6 + k) % 2 ? -2 : 0;
        // the child
        ctx.fillStyle = '#14100c';
        ctx.fillRect(X - 4, Y - 20 + bob, 8, 20);
        ctx.fillStyle = k % 2 ? '#c8402a' : '#3a6aa8';
        ctx.fillRect(X - 2, Y - 16 + bob, 4, 10);
        ctx.fillStyle = '#d8a878';
        ctx.fillRect(X - 2, Y - 24 + bob, 4, 4);
        // the pole and the five-pointed star lantern, glowing
        ctx.fillStyle = '#8a6a34';
        ctx.fillRect(X + 4, Y - 40 + bob, 2, 22);
        const sy = Y - 46 + bob;
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ff8a3a';
        ctx.fillRect(X - 8, sy - 10, 26, 22);
        ctx.globalAlpha = 1;
        ctx.fillStyle = k % 3 === 0 ? '#ffd040' : '#ff5a3a';
        ctx.fillRect(X + 2, sy - 6, 6, 12);
        ctx.fillRect(X - 2, sy - 2, 14, 4);
        ctx.fillRect(X, sy + 4, 2, 4);
        ctx.fillRect(X + 8, sy + 4, 2, 4);
        ctx.fillStyle = '#fff0c0';
        ctx.fillRect(X + 4, sy - 2, 2, 4);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.zombies.some((z) => z.drummer && !z.isDead)) {
      this.camera.applyTransform(ctx);
      for (const z of this.zombies) {
        if (!z.drummer || z.isDead || !this.camera.isVisible(z.x, z.y, 200)) continue;
        const beat = Math.floor(this.runClock * 4) % 2;
        ctx.strokeStyle = `rgba(255, 150, 60, ${beat ? 0.4 : 0.2})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, 180, 95, 0, 0, Math.PI * 2);
        ctx.stroke();
        const X = Math.round(z.x / 2) * 2;
        const Y = Math.round(z.y / 2) * 2;
        ctx.fillStyle = '#8a2a1e';
        ctx.fillRect(X - 8, Y - 30, 16, 12);
        ctx.fillStyle = '#e8d0a0';
        ctx.fillRect(X - 6, Y - 30, 12, 2);
        ctx.fillStyle = '#5a3a1e';
        ctx.fillRect(X + 8, Y - 38 + beat * 4, 2, 10);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.zombies.some((z) => z.healer && !z.isDead)) {
      this.camera.applyTransform(ctx);
      for (const z of this.zombies) {
        if (!z.healer || z.isDead || !this.camera.isVisible(z.x, z.y, 140)) continue;
        const pulse = 0.25 + 0.15 * Math.sin(this.runClock * 4);
        ctx.strokeStyle = `rgba(120, 255, 150, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, 130, 70, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#9fffb0';
        for (let i = 0; i < 4; i++) {
          const k = (this.runClock * 0.8 + i * 0.25) % 1;
          ctx.fillRect(Math.round((z.x - 10 + i * 6) / 2) * 2, Math.round((z.y - 30 - k * 30) / 2) * 2, 2, 2);
        }
        ctx.fillStyle = '#9fffb0';
        ctx.fillRect(Math.round(z.x / 2) * 2 - 2, Math.round((z.y - 62) / 2) * 2, 4, 8);
        ctx.fillRect(Math.round(z.x / 2) * 2 - 6, Math.round((z.y - 58) / 2) * 2, 12, 4);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.houseFire.size && this.terrain.delta) {
      this.camera.applyTransform(ctx);
      for (const [i, t] of this.houseFire) {
        const h = this.terrain.delta.houses[i];
        if (!this.camera.isVisible(h.x + h.w / 2, h.y, h.w)) continue;
        const n = Math.round(4 + (t / 35) * 10);
        for (let k = 0; k < n; k++) {
          const x = h.x + 10 + ((k * 37) % Math.max(20, h.w - 20));
          const fl = Math.floor(this.runClock * 10 + k) % 3;
          const y = h.y + 10 + ((k * 13) % Math.max(10, h.h / 2)) - fl * 2;
          ctx.fillStyle = '#c8401a';
          ctx.fillRect(Math.round(x / 2) * 2 - 6, Math.round(y / 2) * 2 - 10, 12, 10);
          ctx.fillStyle = '#f08a2a';
          ctx.fillRect(Math.round(x / 2) * 2 - 4, Math.round(y / 2) * 2 - 16 + fl, 8, 8);
          ctx.fillStyle = '#ffd060';
          ctx.fillRect(Math.round(x / 2) * 2 - 2, Math.round(y / 2) * 2 - 20, 4, 6);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.dayCycle.isNight && this.terrain.delta) {
      this.camera.applyTransform(ctx);
      for (const w of this.patrolPos()) {
        if (!this.camera.isVisible(w.x, w.y, 60)) continue;
        const X = Math.round(w.x / 2) * 2;
        const Y = Math.round(w.y / 2) * 2;
        const bob = Math.floor(this.runClock * 6) % 2 ? -2 : 0;
        ctx.fillStyle = '#14100c';
        ctx.fillRect(X - 5, Y - 34 + bob, 10, 34);
        ctx.fillStyle = '#4a5a3a';
        ctx.fillRect(X - 3, Y - 26 + bob, 6, 18);
        ctx.fillStyle = '#d8a878';
        ctx.fillRect(X - 3, Y - 32 + bob, 6, 6);
        ctx.fillStyle = '#a88a52';
        ctx.fillRect(X - 7, Y - 34 + bob, 14, 2);
        // the torch
        ctx.fillStyle = '#5a3a1e';
        ctx.fillRect(X + 6, Y - 36 + bob, 2, 16);
        const fl = Math.floor(this.runClock * 10) % 3;
        ctx.fillStyle = '#f08a2a';
        ctx.fillRect(X + 4, Y - 44 + bob - fl, 6, 8);
        ctx.fillStyle = '#ffd060';
        ctx.fillRect(X + 6, Y - 46 + bob, 2, 4);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.locusts && this.camera.isVisible(this.locusts.x, this.locusts.y, 140)) {
      const lc = this.locusts;
      this.camera.applyTransform(ctx);
      for (let k = 0; k < 70; k++) {
        const a = k * 2.399 + this.runClock * (1.5 + (k % 5) * 0.3);
        const r = 20 + ((k * 37) % 90);
        VP.drawLocust(ctx, lc.x + Math.cos(a) * r, lc.y - 20 + Math.sin(a * 1.3) * r * 0.45, Math.floor(this.runClock * 18 + k) % 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.snails.length) {
      this.camera.applyTransform(ctx);
      for (const sn of this.snails) if (this.camera.isVisible(sn.x, sn.y, 20)) CS.drawSnail(ctx, sn.x, sn.y, sn.vx >= 0 ? 1 : -1);
      this.camera.restoreTransform(ctx);
    }
    if (this.lenSnails.length) {
      this.camera.applyTransform(ctx);
      for (const sn of this.lenSnails) if (this.camera.isVisible(sn.x, sn.y, 20)) CS.drawSnail(ctx, sn.x, sn.y, sn.vx >= 0 ? 1 : -1);
      this.camera.restoreTransform(ctx);
    }
    if (this.mushrooms.length) {
      this.camera.applyTransform(ctx);
      for (const mu of this.mushrooms) if (this.camera.isVisible(mu.x, mu.y, 20)) PS.drawMushroom(ctx, mu.x, mu.y, Math.floor(mu.x + mu.y));
      this.camera.restoreTransform(ctx);
    }
    if (this.kiln && this.camera.isVisible(this.kiln.x, this.kiln.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawKiln(ctx, this.kiln.x, this.kiln.y, this.kiln.loaded, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.brickKiln && this.camera.isVisible(this.brickKiln.x, this.brickKiln.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawBrickKiln(ctx, this.brickKiln.x, this.brickKiln.y, this.brickKiln.firing, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.herbGarden && this.camera.isVisible(this.herbGarden.x, this.herbGarden.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawHerbGarden(ctx, this.herbGarden.x, this.herbGarden.y, this.herbGarden.plantedDay >= 0 && this.nightNumber > this.herbGarden.plantedDay, this.herbGarden.plantedDay >= 0);
      this.camera.restoreTransform(ctx);
    }
    if (this.mamJar && this.camera.isVisible(this.mamJar.x, this.mamJar.y, 60)) {
      this.camera.applyTransform(ctx);
      VP.drawMamJar(ctx, this.mamJar.x, this.mamJar.y, this.mamJar.startedDay >= 0 && this.nightNumber <= this.mamJar.startedDay + 1, this.mamJar.startedDay >= 0 && this.nightNumber > this.mamJar.startedDay + 1);
      this.camera.restoreTransform(ctx);
    }
    if (this.saltField && this.camera.isVisible(this.saltField.x, this.saltField.y, 60)) {
      this.camera.applyTransform(ctx);
      VP.drawSaltField(ctx, this.saltField.x, this.saltField.y, this.saltPiles);
      this.camera.restoreTransform(ctx);
    }
    // Vong 23 — cai thien C: vet trang tren song ban dem — anh trang lap lanh tren mat nuoc (muc Vua/Cao, khong co dem khong trang)
    if (this.dayCycle.isNight && this.nightOmens.event !== 'KHONG_TRANG' && qualityGates(this.graphicsQuality).softReflections) {
      const d = this.terrain.delta;
      if (d) {
        this.camera.applyTransform(ctx);
        for (let i = 0; i < 22; i++) {
          const mx = this.player.x + ((i * 197) % 1400) - 700;
          const my = this.player.y + ((i * 131) % 900) - 450;
          if (!this.camera.isVisible(mx, my, 10)) continue;
          if (d.depthAt(mx, my) < 0.15) continue;
          const a = 0.10 + 0.10 * (0.5 + 0.5 * Math.sin(this.runClock * 2 + i * 1.7));
          ctx.fillStyle = `rgba(220, 235, 255, ${a.toFixed(3)})`;
          ctx.fillRect(mx - 8, my, 16, 2);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    // Vong 25 — cai thien D: vet sao phan chieu tren song dem khong trang — sao lap lanh tren mat nuoc (muc Vua/Cao)
    if (this.dayCycle.isNight && this.nightOmens.event === 'KHONG_TRANG' && qualityGates(this.graphicsQuality).softReflections) {
      const d = this.terrain.delta;
      if (d) {
        this.camera.applyTransform(ctx);
        for (let i = 0; i < 12; i++) {
          const sx = this.player.x + ((i * 211) % 1200) - 600;
          const sy = this.player.y + ((i * 167) % 800) - 400;
          if (!this.camera.isVisible(sx, sy, 10)) continue;
          if (d.depthAt(sx, sy) < 0.15) continue;
          const a = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(this.runClock * 3 + i * 2.7));
          ctx.fillStyle = `rgba(200, 220, 255, ${a.toFixed(3)})`;
          ctx.fillRect(sx - 5, sy, 10, 2);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    // Vong 24 — cai thien C: vet nang tren song ban ngay — anh nang lap lanh tren mat nuoc (muc Vua/Cao)
    if (!this.dayCycle.isNight && qualityGates(this.graphicsQuality).softReflections) {
      const d = this.terrain.delta;
      if (d) {
        this.camera.applyTransform(ctx);
        for (let i = 0; i < 18; i++) {
          const sx = this.player.x + ((i * 173) % 1300) - 650;
          const sy = this.player.y + ((i * 149) % 850) - 425;
          if (!this.camera.isVisible(sx, sy, 10)) continue;
          if (d.depthAt(sx, sy) < 0.15) continue;
          const a = 0.08 + 0.09 * (0.5 + 0.5 * Math.sin(this.runClock * 1.6 + i * 2.1));
          ctx.fillStyle = 'rgba(255, 228, 160, ' + a.toFixed(3) + ')';
          ctx.fillRect(sx - 7, sy, 14, 2);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    if (this.mulberry && this.camera.isVisible(this.mulberry.x, this.mulberry.y, 60)) {
      this.camera.applyTransform(ctx);
      VP.drawMulberry(ctx, this.mulberry.x, this.mulberry.y, this.mulberry.leaves);
      this.camera.restoreTransform(ctx);
    }
    if (this.silkBasket && this.camera.isVisible(this.silkBasket.x, this.silkBasket.y, 60)) {
      this.camera.applyTransform(ctx);
      VP.drawSilkBasket(ctx, this.silkBasket.x, this.silkBasket.y, this.silkBasket.cocoons, this.silkBasket.fedDay === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.mangoTree && this.camera.isVisible(this.mangoTree.x, this.mangoTree.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawMango(ctx, this.mangoTree.x, this.mangoTree.y, this.mangoTree.plantedDay >= 0 && this.nightNumber > this.mangoTree.plantedDay + 1, this.mangoTree.plantedDay >= 0);
      this.camera.restoreTransform(ctx);
    }
    if (this.papaya && this.camera.isVisible(this.papaya.x, this.papaya.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawPapaya(ctx, this.papaya.x, this.papaya.y, this.papaya.plantedDay >= 0, this.papaya.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.starApple && this.camera.isVisible(this.starApple.x, this.starApple.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawStarApple(ctx, this.starApple.x, this.starApple.y, this.starApple.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.longan && this.camera.isVisible(this.longan.x, this.longan.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawLongan(ctx, this.longan.x, this.longan.y, this.longan.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.chili && this.camera.isVisible(this.chili.x, this.chili.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawChili(ctx, this.chili.x, this.chili.y, this.chili.plantedDay >= 0, this.chili.plantedDay >= 0 && this.nightNumber > this.chili.plantedDay);
      this.camera.restoreTransform(ctx);
    }
    if (this.gac && this.camera.isVisible(this.gac.x, this.gac.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawGac(ctx, this.gac.x, this.gac.y, this.gac.plantedDay >= 0, this.gac.plantedDay >= 0 && this.nightNumber > this.gac.plantedDay + 1);
      this.camera.restoreTransform(ctx);
    }
    if (this.gourd && this.camera.isVisible(this.gourd.x, this.gourd.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawGourd(ctx, this.gourd.x, this.gourd.y, this.gourd.plantedDay >= 0, this.gourd.plantedDay >= 0 && this.nightNumber > this.gourd.plantedDay + 1);
      this.camera.restoreTransform(ctx);
    }
    if (this.starfruit && this.camera.isVisible(this.starfruit.x, this.starfruit.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawStarfruit(ctx, this.starfruit.x, this.starfruit.y, this.starfruit.plantedDay >= 0, this.starfruit.plantedDay >= 0 && this.nightNumber > this.starfruit.plantedDay);
      this.camera.restoreTransform(ctx);
    }
    if (this.hogPlum && this.camera.isVisible(this.hogPlum.x, this.hogPlum.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawHogPlum(ctx, this.hogPlum.x, this.hogPlum.y, this.hogPlum.plantedDay >= 0, this.hogPlum.plantedDay >= 0 && this.nightNumber > this.hogPlum.plantedDay);
      this.camera.restoreTransform(ctx);
    }
    if (this.tamarind && this.camera.isVisible(this.tamarind.x, this.tamarind.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawTamarind(ctx, this.tamarind.x, this.tamarind.y, this.tamarind.plantedDay >= 0, this.tamarind.plantedDay >= 0 && this.nightNumber > this.tamarind.plantedDay);
      this.camera.restoreTransform(ctx);
    }
    if (this.pandan && this.camera.isVisible(this.pandan.x, this.pandan.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawPandan(ctx, this.pandan.x, this.pandan.y, this.pandan.leaves);
      this.camera.restoreTransform(ctx);
    }
    if (this.bitterHerb && this.camera.isVisible(this.bitterHerb.x, this.bitterHerb.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawBitterHerb(ctx, this.bitterHerb.x, this.bitterHerb.y, this.bitterHerb.leaves);
      this.camera.restoreTransform(ctx);
    }
    if (this.ramie && this.camera.isVisible(this.ramie.x, this.ramie.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawRamie(ctx, this.ramie.x, this.ramie.y, this.ramie.leaves);
      this.camera.restoreTransform(ctx);
    }
    if (this.lemongrass && this.camera.isVisible(this.lemongrass.x, this.lemongrass.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawLemongrass(ctx, this.lemongrass.x, this.lemongrass.y, this.lemongrass.stalks);
      this.camera.restoreTransform(ctx);
    }
    if (this.crabHerb && this.camera.isVisible(this.crabHerb.x, this.crabHerb.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawCrabHerb(ctx, this.crabHerb.x, this.crabHerb.y, this.crabHerb.leaves);
      this.camera.restoreTransform(ctx);
    }
    if (this.durian && this.camera.isVisible(this.durian.x, this.durian.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawDurian(ctx, this.durian.x, this.durian.y, this.durian.plantedDay >= 0, this.durian.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.jackfruit && this.camera.isVisible(this.jackfruit.x, this.jackfruit.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawJackfruit(ctx, this.jackfruit.x, this.jackfruit.y, this.jackfruit.plantedDay >= 0, this.jackfruit.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.rambutan && this.camera.isVisible(this.rambutan.x, this.rambutan.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawRambutan(ctx, this.rambutan.x, this.rambutan.y, this.rambutan.plantedDay >= 0, this.rambutan.fruits);
      this.camera.restoreTransform(ctx);
    }
    if (this.bananaBush && this.camera.isVisible(this.bananaBush.x, this.bananaBush.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawBananaBush(ctx, this.bananaBush.x, this.bananaBush.y, this.bananaBush.pickedDay === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.soDuaTree && this.camera.isVisible(this.soDuaTree.x, this.soDuaTree.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawSoDua(ctx, this.soDuaTree.x, this.soDuaTree.y, this.soDuaTree.flowers);
      this.camera.restoreTransform(ctx);
    }
    if (this.sugarcane && this.camera.isVisible(this.sugarcane.x, this.sugarcane.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawSugarcane(ctx, this.sugarcane.x, this.sugarcane.y, this.sugarcane.stalks);
      this.camera.restoreTransform(ctx);
    }
    if (this.betel && this.camera.isVisible(this.betel.x, this.betel.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawBetel(ctx, this.betel.x, this.betel.y, this.betel.leaves, this.betel.nuts);
      this.camera.restoreTransform(ctx);
    }
    if (this.sweetPotato && this.camera.isVisible(this.sweetPotato.x, this.sweetPotato.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawSweetPotato(ctx, this.sweetPotato.x, this.sweetPotato.y, this.sweetPotato.plantedDay, this.nightNumber > this.sweetPotato.plantedDay + 1);
      this.camera.restoreTransform(ctx);
    }
    if (this.turmeric && this.camera.isVisible(this.turmeric.x, this.turmeric.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawTurmeric(ctx, this.turmeric.x, this.turmeric.y, this.turmeric.plantedDay, this.nightNumber > this.turmeric.plantedDay + 1);
      this.camera.restoreTransform(ctx);
    }
    if (this.granary && this.camera.isVisible(this.granary.x, this.granary.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawGranary(ctx, this.granary.x, this.granary.y, this.granary.rice);
      this.camera.restoreTransform(ctx);
    }
    if (this.lotusPond && this.camera.isVisible(this.lotusPond.x, this.lotusPond.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawLotusPond(ctx, this.lotusPond.x, this.lotusPond.y, this.lotusPond.plantedDay >= 0 && this.nightNumber > this.lotusPond.plantedDay + 1, this.lotusPond.plantedDay >= 0, this.runClock, this.carpCount > 0 ? (this.nightNumber > this.carpDay + 2 ? 2 : 1) : 0);
      this.camera.restoreTransform(ctx);
    }
    for (const nq of this.nipa) if (this.camera.isVisible(nq.x, nq.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawNipa(ctx, nq.x, nq.y, this.nightNumber > nq.plantedNight + 2, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.buffaloRoof && this.camera.isVisible(this.buffaloRoof.x, this.buffaloRoof.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawBuffaloRoof(ctx, this.buffaloRoof.x, this.buffaloRoof.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.leakyHouses.size) {
      for (const hi of this.leakyHouses) {
        const dr = this.doors[hi];
        if (!dr || !this.camera.isVisible(dr.x, dr.y, 100)) continue;
        this.camera.applyTransform(ctx);
        // rain dripping through the torn thatch above the door
        for (let k = 0; k < 3; k++) {
          const dx = dr.x - 24 + k * 24;
          const drop = (this.runClock * 30 + k * 17) % 26;
          ctx.fillStyle = 'rgba(140, 190, 230, 0.85)';
          ctx.fillRect(Math.round(dx / 2) * 2, Math.round((dr.y - 44 + drop) / 2) * 2, 2, 6);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    if (this.hatWeave && this.camera.isVisible(this.hatWeave.x, this.hatWeave.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawHatWeave(ctx, this.hatWeave.x, this.hatWeave.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.wildHive && this.camera.isVisible(this.wildHive.x, this.wildHive.y, 80)) {
      this.camera.applyTransform(ctx);
      TR.drawBeehive(ctx, this.wildHive.x, this.wildHive.y);
      ctx.fillStyle = '#e8c040';
      for (let k = 0; k < 3; k++) {
        const bx = this.wildHive.x + Math.cos(this.runClock * 2 + k * 2.1) * 18;
        const by = this.wildHive.y - 30 + Math.sin(this.runClock * 3 + k * 1.7) * 8;
        ctx.fillRect(Math.round(bx / 2) * 2, Math.round(by / 2) * 2, 2, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.radioSpot && this.camera.isVisible(this.radioSpot.x, this.radioSpot.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawRadio(ctx, this.radioSpot.x, this.radioSpot.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.dikePost && this.camera.isVisible(this.dikePost.x, this.dikePost.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawDikePost(ctx, this.dikePost.x, this.dikePost.y, this.villageDike, this.villageDikeBuilt);
      this.camera.restoreTransform(ctx);
    }
    if (this.dinh && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.55 && this.camera.isVisible(this.dinh.x + 40, this.dinh.y + 80, 60)) {
      this.camera.applyTransform(ctx);
      VP.drawChessBoard(ctx, this.dinh.x + 40, this.dinh.y + 80);
      this.camera.restoreTransform(ctx);
    }
    if (this.terrain.delta && !this.dayCycle.isNight && this.nightNumber === this.weddingDay && this.dayCycle.time01 >= 0.12) {
      const v = this.terrain.delta.village;
      if (this.camera.isVisible(v.x, v.y, 200)) {
        this.camera.applyTransform(ctx);
        for (const dx of [-70, 70]) {
          const lx = Math.round((v.x + dx) / 2) * 2;
          ctx.fillStyle = '#3a2410';
          ctx.fillRect(lx, Math.round((v.y - 52) / 2) * 2, 2, 12);
          ctx.fillStyle = '#c8281e';
          ctx.fillRect(lx - 4, Math.round((v.y - 40) / 2) * 2, 8, 10);
          ctx.fillStyle = '#ffd070';
          ctx.fillRect(lx - 2, Math.round((v.y - 38) / 2) * 2, 4, 6);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    if (this.kiteSpot && !this.dayCycle.isNight && this.dayCycle.time01 >= 0.3 && this.dayCycle.time01 < 0.52 && this.camera.isVisible(this.kiteSpot.x, this.kiteSpot.y - 110, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawPaperKite(ctx, this.kiteSpot.x, this.kiteSpot.y - 110, this.runClock, this.weather.wind);
      this.camera.restoreTransform(ctx);
    }
    if (this.graves.length) {
      this.camera.applyTransform(ctx);
      this.graves.forEach((q, i) => {
        if (this.camera.isVisible(q.x, q.y, 40)) VP.drawGrave(ctx, q.x, q.y, q.day === this.nightNumber || q.day === this.nightNumber - 1, i, this.runClock);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.sty && this.camera.isVisible(this.sty.x, this.sty.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawSty(ctx, this.sty.x, this.sty.y, this.sty.fed, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.pigeonCoop && this.camera.isVisible(this.pigeonCoop.x, this.pigeonCoop.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawPigeonCoop(ctx, this.pigeonCoop.x, this.pigeonCoop.y, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.lionPos && this.camera.isVisible(this.lionPos.x, this.lionPos.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawLionDance(ctx, this.lionPos.x, this.lionPos.y, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.henCoop && this.camera.isVisible(this.henCoop.x, this.henCoop.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawHenCoop(ctx, this.henCoop.x, this.henCoop.y, this.henCoop.eggs, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.coconutPalm && this.camera.isVisible(this.coconutPalm.x, this.coconutPalm.y, 100)) {
      this.camera.applyTransform(ctx);
      VP.drawCoconutPalm(ctx, this.coconutPalm.x, this.coconutPalm.y, this.coconutPalm.pickedDay === this.nightNumber, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.mangrove && this.camera.isVisible(this.mangrove.x, this.mangrove.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawMangroveClump(ctx, this.mangrove.x, this.mangrove.y, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.fishRack && this.camera.isVisible(this.fishRack.x, this.fishRack.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawFishRack(ctx, this.fishRack.x, this.fishRack.y, this.fishRack.drying, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.dienDien.length) {
      this.camera.applyTransform(ctx);
      const bloom = this.nightNumber >= 2;
      this.dienDien.forEach((q, i) => {
        if (this.camera.isVisible(q.x, q.y, 50)) PS.drawDienDien(ctx, q.x, q.y, i, bloom && q.day !== this.nightNumber, this.weather.wind, this.runClock);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.banTrees.length) {
      this.camera.applyTransform(ctx);
      for (const b of this.banTrees) {
        if (this.camera.isVisible(b.x, b.y, 60)) PS.drawBanTree(ctx, b.x, b.y, this.nightNumber - b.day >= 2, this.nightNumber - b.day >= 2 && b.fruitDay !== this.nightNumber, Math.floor(b.x));
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.lilies.length) {
      this.camera.applyTransform(ctx);
      this.lilies.forEach((q, i) => {
        if (!q.taken && this.camera.isVisible(q.x, q.y, 40)) PS.drawWaterLily(ctx, q.x, q.y, i, this.runClock);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.well && this.camera.isVisible(this.well.x - 84, this.well.y, 40)) {
      this.camera.applyTransform(ctx);
      VP.drawWhetstone(ctx, this.well.x - 84, this.well.y + 6, this.sharp);
      this.camera.restoreTransform(ctx);
    }
    if (this.cafe && this.camera.isVisible(this.cafe.x, this.cafe.y, 80)) {
      this.camera.applyTransform(ctx);
      VP.drawCafe(ctx, this.cafe.x, this.cafe.y, !this.dayCycle.isNight && this.dayCycle.time01 <= 0.2, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.quicksand.length && this.terrain.delta) {
      const d = this.terrain.delta;
      this.camera.applyTransform(ctx);
      for (const q of this.quicksand) {
        if (!this.camera.isVisible(q.x, q.y, q.r + 10) || d.depthAt(q.x, q.y) > 0) continue;
        // a glossy darker sheet of mud, ringed lighter, with a bubble now and then
        for (let k = -q.r; k <= q.r; k += 4) {
          const w = Math.round(Math.sqrt(q.r * q.r - k * k) / 2) * 2;
          const y = Math.round((q.y + k / 1.4) / 2) * 2;
          ctx.fillStyle = Math.abs(k) > q.r - 6 ? 'rgba(90, 70, 44, 0.5)' : 'rgba(42, 32, 22, 0.55)';
          ctx.fillRect(Math.round(q.x / 2) * 2 - w, y, w * 2, 4);
        }
        ctx.fillStyle = 'rgba(200, 190, 160, 0.35)';
        ctx.fillRect(Math.round(q.x / 2) * 2 - 10, Math.round(q.y / 2) * 2 - 6, 14, 2);
        const b = (this.runClock * 0.7 + q.x) % 3;
        if (b < 0.4) {
          ctx.fillStyle = 'rgba(120, 100, 70, 0.8)';
          ctx.fillRect(Math.round((q.x + Math.sin(q.y) * q.r * 0.5) / 2) * 2, Math.round(q.y / 2) * 2 + 4, 4, 4);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.salvage.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.salvage) if (this.camera.isVisible(q.x, q.y, 40)) VP.drawSalvage(ctx, q.x, q.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.starShards.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.starShards) {
        if (!this.camera.isVisible(q.x, q.y, 40)) continue;
        const X = Math.round(q.x / 2) * 2;
        const Y = Math.round(q.y / 2) * 2;
        ctx.fillStyle = '#ffe8a0';
        ctx.fillRect(X - 2, Y - 8, 4, 16);
        ctx.fillRect(X - 8, Y - 2, 16, 4);
        if (Math.floor(this.runClock * 4) % 2 === 0) {
          ctx.fillStyle = '#fff8d0';
          ctx.fillRect(X + 6, Y - 10, 2, 2);
          ctx.fillRect(X - 8, Y + 6, 2, 2);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.fireflySpots.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.fireflySpots) {
        if (!this.camera.isVisible(q.x, q.y, 40)) continue;
        for (let k = 0; k < 3; k++) {
          if (Math.sin(this.runClock * 3 + k * 2.1 + q.x) < 0) continue;
          ctx.fillStyle = '#e8ff8a';
          ctx.fillRect(Math.round((q.x + Math.cos(k * 2.1 + this.runClock) * 10) / 2) * 2, Math.round((q.y - 20 + Math.sin(k * 1.7 + this.runClock * 1.3) * 6) / 2) * 2, 2, 2);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.sunkSpots.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.sunkSpots) {
        if (!this.camera.isVisible(q.x, q.y, 40)) continue;
        // Điểm đồ chìm luôn hiện gò bùn + ánh lấp lánh khi trong tầm nhìn — trước đây chỉ hiện khi Mực chỉ điểm hoặc bạn tới gần 260, nên đi ngang bãi bùn cũng không thấy
        ctx.fillStyle = '#2a1e10';
        ctx.fillRect(Math.round(q.x / 2) * 2 - 8, Math.round(q.y / 2) * 2 - 2, 16, 4);
        ctx.fillStyle = '#6a4a2a';
        ctx.fillRect(Math.round(q.x / 2) * 2 - 6, Math.round(q.y / 2) * 2 - 4, 12, 4);
        if (Math.floor(this.runClock * 4) % 2 === 0) {
          ctx.fillStyle = q.gold ? '#ffd27a' : '#ffe8a0';
          ctx.fillRect(Math.round(q.x / 2) * 2 + 4, Math.round(q.y / 2) * 2 - 6, 2, 2);
          if (q.gold) ctx.fillRect(Math.round(q.x / 2) * 2 - 6, Math.round(q.y / 2) * 2 - 6, 2, 2);
        }
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.sandbarSpots.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.sandbarSpots) {
        if (this.camera.isVisible(q.x, q.y, 40)) VP.drawSandbar(ctx, q.x, q.y, q.kind);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.driftwood.length) {
      this.camera.applyTransform(ctx);
      for (const q of this.driftwood) {
        if (this.camera.isVisible(q.x, q.y, 40)) TR.drawDriftwood(ctx, q.x, q.y);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.dayCycle.isNight && this.people.some((v) => v.state !== 'TAKEN') && this.parallax.campfires[0] && this.camera.isVisible(this.parallax.campfires[0].x, this.parallax.campfires[0].y, 120)) {
      this.camera.applyTransform(ctx);
      VP.drawFiresideFolk(ctx, this.parallax.campfires[0].x, this.parallax.campfires[0].y + 26, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.liftNets.length) {
      this.camera.applyTransform(ctx);
      for (const n of this.liftNets) if (this.camera.isVisible(n.x + n.dir * 50, n.y, 130)) VP.drawLiftNet(ctx, n.x, n.y, n.dir, n.down, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.haystacks.length) {
      this.camera.applyTransform(ctx);
      this.haystacks.forEach((h, i) => {
        if (this.camera.isVisible(h.x, h.y, 50)) VP.drawHaystack(ctx, h.x, h.y, i);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.hammock && this.camera.isVisible(this.hammock.x, this.hammock.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawHammock(ctx, this.hammock.x, this.hammock.y, this.runClock, this.hammock.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.swing && this.camera.isVisible(this.swing.x, this.swing.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawSwing(ctx, this.swing.x, this.swing.y, this.runClock, this.swing.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.tugRope && this.camera.isVisible(this.tugRope.x, this.tugRope.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawTugRope(ctx, this.tugRope.x, this.tugRope.y, this.runClock, this.tugRope.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.cockRing && this.camera.isVisible(this.cockRing.x, this.cockRing.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawCockRing(ctx, this.cockRing.x, this.cockRing.y, this.runClock, this.cockRing.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.tuSac && this.camera.isVisible(this.tuSac.x, this.tuSac.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawTuSacMat(ctx, this.tuSac.x, this.tuSac.y, this.runClock, this.tuSac.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.oAnQuan && this.camera.isVisible(this.oAnQuan.x, this.oAnQuan.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawOAnQuan(ctx, this.oAnQuan.x, this.oAnQuan.y, this.runClock, this.oAnQuan.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.horseChess && this.camera.isVisible(this.horseChess.x, this.horseChess.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawHorseChess(ctx, this.horseChess.x, this.horseChess.y, this.runClock, this.horseChess.day === this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.riceCart && this.camera.isVisible(this.riceCart.x, this.riceCart.y, 90)) {
      this.camera.applyTransform(ctx);
      VP.drawRiceCart(ctx, this.riceCart.x, this.riceCart.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.stunFish.length) {
      this.camera.applyTransform(ctx);
      for (const f of this.stunFish) {
        if (this.camera.isVisible(f.x, f.y, 20)) CS.drawStunFish(ctx, f.x, f.y + Math.sin(this.runClock * 3 + f.x) * 2, Math.floor(this.runClock * 6 + f.x), !!f.land);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.castNetFx) {
      const fx = this.castNetFx;
      const k = 1 - fx.t / 0.9;
      this.camera.applyTransform(ctx);
      ctx.strokeStyle = 'rgba(220, 230, 200, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 10 + k * 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 6 + k * 46, 0, Math.PI * 2);
      ctx.stroke();
      this.camera.restoreTransform(ctx);
    }
    if (this.roLoose.length) {
      this.camera.applyTransform(ctx);
      for (const f of this.roLoose) {
        if (this.camera.isVisible(f.x, f.y, 20)) CS.drawStunFish(ctx, f.x, f.y + Math.sin(this.runClock * 3 + f.x) * 2, Math.floor(this.runClock * 6 + f.x), true);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.dolphin && this.camera.isVisible(this.dolphin.x, this.dolphin.y, 80)) {
      const dph = this.dolphin;
      // surfaces every 3.5 s in a slow arc
      const ph = (dph.t % 3.5) / 3.5;
      if (ph < 0.45) {
        this.camera.applyTransform(ctx);
        const k = ph / 0.45;
        CS.drawDolphin(ctx, dph.x + k * 30, dph.y, Math.sin(k * Math.PI) * 8);
        this.camera.restoreTransform(ctx);
      }
    }
    if (this.turtleNest && this.camera.isVisible(this.turtleNest.x, this.turtleNest.y, 80)) {
      this.camera.applyTransform(ctx);
      PS.drawTurtleNest(ctx, this.turtleNest.x, this.turtleNest.y);
      this.camera.restoreTransform(ctx);
    }
    if (this.rainbowFoot) {
      const rf = this.rainbowFoot;
      this.camera.applyTransform(ctx);
      const cols = ['#ff5a5a', '#ffa04a', '#ffe060', '#7ae07a', '#5ab0ff', '#7a7aff', '#c07aff'];
      const a = Math.min(1, this.rainbowT / 10) * 0.55;
      ctx.globalAlpha = a;
      for (let k = 0; k < 7; k++) {
        ctx.fillStyle = cols[k];
        ctx.fillRect(Math.round(rf.x / 2) * 2 - 14 + k * 4, Math.round(rf.y / 2) * 2 - 400, 4, 400);
      }
      ctx.globalAlpha = 1;
      if (Math.floor(this.runClock * 5) % 2) {
        ctx.fillStyle = '#fff0a0';
        ctx.fillRect(Math.round(rf.x / 2) * 2 - 2, Math.round(rf.y / 2) * 2 - 8, 4, 4);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.marks.length) {
      this.camera.applyTransform(ctx);
      for (const m of this.marks) if (this.camera.isVisible(m.x, m.y, 60)) VP.drawMarkStake(ctx, m.x, m.y, m.n, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.rauMuong.length) {
      this.camera.applyTransform(ctx);
      this.rauMuong.forEach((q, i) => {
        if (this.camera.isVisible(q.x, q.y, 60)) PS.drawRauMuong(ctx, q.x, q.y, i, q.day !== this.nightNumber);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.raft) {
      this.camera.applyTransform(ctx);
      if (this.camera.isVisible(this.raft.x, this.raft.y, 80)) PS.drawRaftRau(ctx, this.raft.x, this.raft.y, this.raft.day !== this.nightNumber);
      this.camera.restoreTransform(ctx);
    }
    if (this.lotus.length) {
      this.camera.applyTransform(ctx);
      this.lotus.forEach((l, i) => {
        if (this.camera.isVisible(l.x, l.y, 70)) PS.drawLotus(ctx, l.x, l.y, i, l.day !== this.nightNumber, this.runClock);
      });
      this.camera.restoreTransform(ctx);
    }
    if (this.frogs.length || this.crickets.length || this.prawns.length || this.snakes.length || this.turtle) {
      this.camera.applyTransform(ctx);
      for (const f of this.frogs) {
        if (this.camera.isVisible(f.x, f.y, 20)) CS.drawFrog(ctx, f.x, f.y, Math.floor(this.runClock * 2 + f.x) % 5 === 0);
      }
      for (const c of this.crickets) {
        if (this.camera.isVisible(c.x, c.y, 20)) CS.drawCricket(ctx, c.x, c.y, Math.floor(this.runClock * 2 + c.x) % 4 === 0);
      }
      for (const q of this.prawns) {
        if (this.camera.isVisible(q.x, q.y, 20)) CS.drawPrawn(ctx, q.x, q.y, this.runClock + q.x);
      }
      for (const q of this.snakes) {
        if (this.camera.isVisible(q.x, q.y, 20)) CS.drawWaterSnake(ctx, q.x, q.y, this.runClock + q.x);
      }
      for (const q of this.squids) {
        if (this.camera.isVisible(q.x, q.y, 20)) CS.drawSquid(ctx, q.x, q.y, this.runClock + q.x);
      }
      for (const c of this.crabs) {
        if (this.camera.isVisible(c.x, c.y, 20)) CS.drawCrab(ctx, c.x, c.y, this.runClock + c.x);
      }
      if (this.turtle && this.camera.isVisible(this.turtle.x, this.turtle.y, 80)) {
        const X = Math.round(this.turtle.x / 2) * 2;
        const Y = Math.round(this.turtle.y / 2) * 2 + Math.round(Math.sin(this.runClock * 1.5)) * 2;
        CS.drawGoldenTurtle(ctx, X, Y);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.bottle && this.camera.isVisible(this.bottle.x, this.bottle.y, 30)) {
      this.camera.applyTransform(ctx);
      const X = Math.round(this.bottle.x / 2) * 2;
      const Y = Math.round(this.bottle.y / 2) * 2;
      PO.drawBottle(ctx, X, Y);
      if (Math.floor(this.runClock * 2) % 3 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(X - 6, Y - 6, 2, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.clams.length || this.bombs.length) {
      this.camera.applyTransform(ctx);
      for (const c of this.clams) {
        if (!this.camera.isVisible(c.x, c.y, 20)) continue;
        const X = Math.round(c.x / 2) * 2;
        const Y = Math.round(c.y / 2) * 2;
        CS.drawClam(ctx, X, Y, Math.floor(this.runClock * 3 + c.x) % 3);
      }
      for (const b of this.bombs) {
        if (!this.camera.isVisible(b.x, b.y, 30)) continue;
        TR.drawOldBomb(ctx, Math.round(b.x / 2) * 2, Math.round(b.y / 2) * 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.sparrows) {
      const sp = this.sparrows;
      const pd = sp.pd;
      if (this.camera.isVisible(pd.x + pd.w / 2, pd.y + pd.h / 2, Math.max(pd.w, pd.h))) {
        this.camera.applyTransform(ctx);
        const up = sp.fly > 0 ? (1.5 - sp.fly) * 160 : 0;
        for (let i = 0; i < 18; i++) {
          const x = pd.x + 10 + ((i * 53) % Math.max(20, pd.w - 20)) + (sp.fly > 0 ? (i % 2 ? 1 : -1) * up * 0.6 : 0);
          const hop = sp.fly > 0 ? up : Math.floor(this.runClock * 6 + i) % 4 === 0 ? 4 : 0;
          const y = pd.y + 10 + ((i * 31) % Math.max(20, pd.h - 20)) - hop;
          CS.drawSparrow(ctx, x, y, i % 2 ? 1 : -1, sp.fly > 0 ? 2 : hop > 0 ? 1 : 0);
        }
        this.camera.restoreTransform(ctx);
      }
    }
    if (this.shoal && this.camera.isVisible(this.shoal.x, this.shoal.y, 60)) {
      this.camera.applyTransform(ctx);
      const sh = this.shoal;
      for (let i = 0; i < 16; i++) {
        const a = this.runClock * 3 + i * 0.9;
        const x = Math.round((sh.x + Math.cos(a) * (10 + (i % 5) * 7)) / 2) * 2;
        const y = Math.round((sh.y + Math.sin(a * 1.3) * (6 + (i % 4) * 3)) / 2) * 2;
        ctx.fillStyle = (Math.floor(this.runClock * 8) + i) % 3 === 0 ? '#ffffff' : '#c8dce8';
        ctx.fillRect(x, y, 4, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.lurkers.length) {
      this.camera.applyTransform(ctx);
      for (const l of this.lurkers) {
        if (!this.camera.isVisible(l.x, l.y, 30)) continue;
        const X = Math.round(l.x / 2) * 2;
        const Y = Math.round(l.y / 2) * 2;
        const blink = Math.floor(this.runClock * 0.8 + l.s) % 6 === 0;
        // a widening ripple on the water, then the watching eyes
        ctx.fillStyle = 'rgba(200, 230, 240, 0.35)';
        const rr = 8 + ((this.runClock * 6 + l.s) % 10);
        ctx.fillRect(X - rr, Y + 2, rr * 2, 2);
        SP.drawLurkerEyes(ctx, X, Y - 2, blink);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.crows.length) {
      this.camera.applyTransform(ctx);
      for (const c of this.crows) {
        if (this.camera.isVisible(c.x, c.y, 20)) CS.drawCrow(ctx, c.x, c.y, Math.floor(c.s) % 2 ? 1 : -1, Math.floor(this.runClock * 2 + c.s) % 7 === 0);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.skyLanterns.length) {
      this.camera.applyTransform(ctx);
      for (const l of this.skyLanterns) {
        const X = Math.round(l.x / 2) * 2;
        const Y = Math.round((l.y - l.h) / 2) * 2;
        const a = Math.min(1, (60 - l.t) / 8);
        // quang den troi bay tron mem (radial gradient, kieu matroi.ts renderGlow),
        // thay cho rect vuong, roi moi ve den long da bake
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(X, Y - 2, 0, X, Y - 2, 30);
        lg.addColorStop(0, 'rgba(255, 176, 64, ' + (0.32 * a).toFixed(3) + ')');
        lg.addColorStop(1, 'rgba(255, 176, 64, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(X - 30, Y - 32, 60, 60);
        ctx.restore();
        TR.drawFlyingSkyLantern(ctx, X, Y, a);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.ghostLanternDoors.length) {
      this.camera.applyTransform(ctx);
      for (const di of this.ghostLanternDoors) {
        const dr = this.doors[di];
        if (!dr || !this.camera.isVisible(dr.x, dr.y - 44, 30)) continue;
        const X = Math.round(dr.x / 2) * 2;
        const Y = Math.round((dr.y - 44) / 2) * 2;
        const flick = Math.floor(this.runClock * 6) % 2;
        // quang den long ma tron mem (radial gradient) thay cho rect vuong
        const lg = ctx.createRadialGradient(X, Y, 0, X, Y, 8);
        lg.addColorStop(0, 'rgba(255, 176, 72, 0.25)');
        lg.addColorStop(1, 'rgba(255, 176, 72, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(X - 8, Y - 8, 16, 16);
        ctx.fillStyle = '#ffb848';
        ctx.fillRect(X - 4, Y - 6, 8, 10);
        ctx.fillStyle = '#ffe8b0';
        ctx.fillRect(X - 2, Y - 4, 4, 6);
        ctx.fillStyle = flick ? '#ffd27a' : '#ffb04a';
        ctx.fillRect(X - 1, Y - 2, 2, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.coupletDoors.length) {
      this.camera.applyTransform(ctx);
      for (const di of this.coupletDoors) {
        const dr = this.doors[di];
        if (!dr || !this.camera.isVisible(dr.x, dr.y - 44, 30)) continue;
        const X = Math.round(dr.x / 2) * 2;
        const Y = Math.round((dr.y - 44) / 2) * 2;
        // two red couplet strips flanking the door, gold characters
        ctx.fillStyle = '#c83a2a';
        ctx.fillRect(X - 12, Y - 14, 4, 22);
        ctx.fillRect(X + 8, Y - 14, 4, 22);
        ctx.fillStyle = '#e8c050';
        ctx.fillRect(X - 11, Y - 10, 2, 2);
        ctx.fillRect(X - 11, Y - 4, 2, 2);
        ctx.fillRect(X + 9, Y - 10, 2, 2);
        ctx.fillRect(X + 9, Y - 4, 2, 2);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.meteors.hasVisible) {
      this.camera.applyTransform(ctx);
      this.meteors.render(ctx, (x, y, r) => this.camera.isVisible(x, y, r));
      this.camera.restoreTransform(ctx);
    }
    if (this.rats.length || this.cat) {
      this.camera.applyTransform(ctx);
      this.drawRatsAndCat(ctx);
      this.camera.restoreTransform(ctx);
    }
    if (this.maXo.length) {
      this.camera.applyTransform(ctx);
      this.drawMaXo(ctx);
      this.camera.restoreTransform(ctx);
    }
    if (this.blackBoat && this.camera.isVisible(this.blackBoat.x, this.blackBoat.y, 120)) {
      this.camera.applyTransform(ctx);
      this.drawBlackBoat(ctx, this.blackBoat.x, this.blackBoat.y, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.ghostBoat) {
      this.camera.applyTransform(ctx);
      if (this.camera.isVisible(this.ghostBoat.x, this.ghostBoat.y, 200)) {
        this.ghostBoat.render(ctx, this.runClock);
        this.ghostBoat.renderGlow(ctx, this.runClock);
      }
      this.camera.restoreTransform(ctx);
    }
    if (this.hornetNests.length) {
      this.camera.applyTransform(ctx);
      for (const n of this.hornetNests) if (this.camera.isVisible(n.x, n.y, 120)) renderWaspNest(ctx, n, this.runClock);
      for (const s of this.swarms) renderSwarm(ctx, s, this.runClock);
      this.camera.restoreTransform(ctx);
    }
    if (this.folkShots.length) {
      this.camera.applyTransform(ctx);
      this.renderFolkShots(ctx);
      this.camera.restoreTransform(ctx);
    }
    if (this.spout.active) {
      this.camera.applyTransform(ctx);
      this.spout.render(ctx, (x, y, r) => this.camera.isVisible(x, y, r));
      this.camera.restoreTransform(ctx);
    }
    if (this.terrain.delta) this.renderMoonAndMist(ctx);
    for (const b of this.storks) {
      // a white stork, wings flapping
      const flap = Math.sin(this.runClock * 9 + b.y) > 0;
      CS.drawStork(ctx, Math.round(b.x), Math.round(b.y), flap);
    }
    if (this.maNang) {
      // Ma Nắng: a pale woman in a white áo bà ba and nón lá, wavering in the heat, beckoning
      const m = this.maNang;
      this.camera.applyTransform(ctx);
      SP.drawMaNang(ctx, m.x, m.y, this.runClock, Math.min(1, m.t / 1.5));
      this.camera.restoreTransform(ctx);
    }
    if (this.heat > 60) {
      // heat haze: thin bright ripples rising across the view
      const k = (this.heat - 60) / 40;
      ctx.fillStyle = 'rgba(255, 240, 200, 0.06)';
      for (let i = 0; i < 18; i++) {
        const yy = ((i * 37 + this.runClock * 22) % virtH) | 0;
        const xx = Math.round(Math.sin(this.runClock * 2 + i) * 20);
        ctx.globalAlpha = k;
        ctx.fillRect(xx, virtH - yy, virtW, 1);
      }
      ctx.globalAlpha = 1;
    }
    if (this.terrain.delta) {
      const delta = this.terrain.delta;
      const t = this.dayCycle.time01;
      const dark = this.dayCycle.state.darkness / 0.7;
      const rain = this.weather.intensity;
      const mist = Math.max(dark * 0.8, t < 0.1 ? 1 - t / 0.1 : 0, rain * 0.7, this.nightOmens.event === 'SUONG' ? 1.6 : 0);
      // Slanted sun shafts swell around sunrise and late afternoon (clouds hide them in a storm)
      const shaft = (Math.max(0, 1 - Math.abs(t - 0.05) / 0.06) + Math.max(0, 1 - Math.abs(t - 0.45) / 0.07)) * (1 - rain);
      this.camera.applyTransform(ctx);
      this.ultFx.render(ctx, this.runClock);
      this.atmosphere.renderWorld(ctx, vLeft, vTop, vW, vH, this.runClock, mist, (x, y) => delta.depthAt(x, y));
      this.weather.renderWorld(ctx, (x, y) => delta.depthAt(x, y));
      this.camera.restoreTransform(ctx);
      const dawnVeil = t < 0.12 ? (1 - t / 0.12) * (this.nightOmens.event === 'SUONG' ? 1 : 0.7) : 0;
      this.atmosphere.renderScreen(ctx, virtW, virtH, this.camera, this.runClock, shaft, this.daylight() * (1 - rain), Math.min(1, this.dayCycle.state.darkness / 0.7) * (1 - rain), dawnVeil);
      this.weather.renderScreen(ctx, virtW, virtH);
    }

    if (this.spawner.activeMutator === 'CRYO_BLACKOUT') {
      ctx.fillStyle = 'rgba(4, 12, 26, 0.34)';
      ctx.fillRect(0, 0, virtW, virtH);
    }

    // Layer 4: Fast Foreground Silhouette Parallax Girders & Hanging Cables (1.24x)
    if (!this.terrain.delta) this.parallax.renderForegroundParallax(ctx, virtW, virtH, this.camera.x);

    if (this.state === GameState.PLAYING) {
      this.renderOffscreenIndicators(ctx, virtW, virtH);
      if (this.input.hasMouseMoved) this.renderCrosshair(ctx, virtW, virtH);
    }

    if (this.ferryT > 0) this.renderFerry(ctx, virtW, virtH);
    if (this.talisman) this.renderTalisman(ctx, virtW, virtH);
    this.renderTextOverlay();

    // Hau ky kieu dien anh (chi Vua/Cao): vignette khi khong co WebGL, vien den
    // tren/duoi mo dan trong 2,5 s luc dem xuong / binh minh.
    if (qualityGates(this.graphicsQuality).cinema) {
      if (!useGl) {
        if (!this.vignetteCanvas) {
          const vc = document.createElement('canvas');
          vc.width = 480;
          vc.height = 270;
          const g = vc.getContext('2d');
          if (g) {
            const grad = g.createRadialGradient(240, 135, 90, 240, 135, 300);
            grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
            g.fillStyle = grad;
            g.fillRect(0, 0, 480, 270);
          }
          this.vignetteCanvas = vc;
        }
        ctx.drawImage(this.vignetteCanvas, 0, 0, virtW, virtH);
      }
      if (this.cinemaT > 0) {
        const barH = Math.round(virtH * 0.07 * (this.cinemaT / 2.5));
        if (barH > 0) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, virtW, barH);
          ctx.fillRect(0, virtH - barH, virtW, barH);
        }
      }
    }

    if (useGl) {
      this.glCompositor.compositeAndPresent(
        this.viewWidth,
        this.viewHeight,
        this.camera.x,
        this.camera.y,
        this.camera.zoom,
        this.selectedMap,
        this.camera.subX,
        this.camera.subY
      );
    } else {
      // Nearest-neighbor Canvas 2D pixel upscale fallback
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      // shifted by the camera's sub-pixel remainder (one texel cropped to make room)
      const sc = this.glCompositor.sceneCanvas;
      this.ctx.drawImage(sc, 0.5 + this.camera.subX, 0.5 + this.camera.subY, sc.width - 1, sc.height - 1, 0, 0, this.canvas.width, this.canvas.height);
    }
  }

  /** Prompts and floating text at screen resolution: sharp, with Vietnamese diacritics */
  private renderTextOverlay() {
    const o = this.textOverlay;
    o.begin(this.viewWidth, this.viewHeight, this.camera.virtualHeight);
    if (this.state === GameState.PLAYING || this.state === GameState.GAME_OVER) {
      for (const t of this.particles.floatingTexts) {
        const s = this.camera.worldToScreen(t.x, t.y);
        o.text(t.text, s.x, s.y, t.color, Math.max(8, t.fontSize * 0.75), Math.min(1, t.alpha * 1.4));
      }
      if (this.promptScreen && this.state === GameState.PLAYING) {
        // Đếm vật tương tác gần nhau để hiện rõ: tên vật đang chọn + còn bao nhiêu thứ, bấm O để đổi
        const p = this.player;
        const d = this.terrain.delta;
        let nearby = 0;
        if (d) {
          if (d.findInteractable(p.x, p.y, 80)) nearby++;
          if (this.village.nearestNode(p.x, p.y, 52, (n) => this.nodeUsable(n))) nearby++;
          if (this.gear.some((g) => Math.hypot(g.x - p.x, g.y - p.y) < 44)) nearby++;
          if (this.nests.some((n) => !n.looted && Math.hypot(n.x - p.x, n.y - p.y) < 46)) nearby++;
          if (this.tombs.some((t) => t.tendedDay !== this.nightNumber && Math.hypot(t.x - p.x, t.y - p.y) < 50)) nearby++;
          if (this.well && Math.hypot(this.well.x - p.x, this.well.y - p.y) < 50) nearby++;
          if (this.dinh && Math.hypot(this.dinh.x - p.x, this.dinh.y - p.y) < 90) nearby++;
          if (this.market.some((b) => !b.sold && Math.hypot(b.x - p.x, b.y - p.y) < 190)) nearby++;
        }
        this.promptNearbyCount = nearby;
        const label = nearby > 1 ? `${this.promptScreen.label} · còn ${nearby - 1} thứ (O đổi)` : this.promptScreen.label;
        o.prompt(label, 'E', this.promptScreen.x, this.promptScreen.y);
      }
      if (this.terrain.delta && this.state === GameState.PLAYING) this.renderVillageHud(o);
      else if (!this.terrain.delta && this.state === GameState.PLAYING) this.renderFpsLine(o);
    }
    this.promptScreen = null;
  }

  /** Mot cho duy nhat hien FPS tren man hinh: goc duoi phai cua canvas, kem ms
    logic/ve. Map song ve qua renderVillageHud, map arena ve qua renderTextOverlay. */
  private renderFpsLine(o: TextOverlay) {
    const fps = this.currentFps;
    o.text(`${fps} FPS · logic ${this.perfUpdateMs.toFixed(1)}ms · vẽ ${this.perfRenderMs.toFixed(1)}ms · khung ${this.perfFrameMs.toFixed(1)}ms`, this.viewWidth - 10, this.viewHeight - Math.round(o.unit * 46), fps >= 50 ? '#9fe8a8' : fps >= 30 ? '#f0c060' : '#ff8a7a', 5, 0.85, 'right');
  }

  /** Materials strip (bottom left) and, in build mode, the blueprint bar */
  private renderVillageHud(o: TextOverlay) {
    const v = this.village;
    const H = this.viewHeight;
    this.renderMiniMap(o);
    // dusk: bats pour out across the sky, flitting and dipping, before the night falls
    const tt = this.dayCycle.time01;
    if (tt > 0.46 && tt < 0.56) {
      const fade = Math.min(1, (tt - 0.46) / 0.02, (0.56 - tt) / 0.02);
      o.draw((ctx, u) => {
        ctx.save();
        ctx.globalAlpha = fade * 0.9;
        ctx.fillStyle = '#120c10';
        for (let i = 0; i < 22; i++) {
          const sp = 0.05 + (i % 5) * 0.012;
          const x = ((i * 137.5 + this.runClock * this.viewWidth * sp) % (this.viewWidth + 80)) - 40;
          const y = this.viewHeight * (0.08 + ((i * 0.37) % 0.4)) + Math.sin(this.runClock * 3 + i) * u * 8;
          const flap = Math.floor(this.runClock * 14 + i) % 2;
          const w = Math.round(u * (2 + (i % 3)));
          ctx.fillRect(Math.round(x), Math.round(y), w, w);
          ctx.fillRect(Math.round(x - w * 2), Math.round(y - (flap ? w : -w / 2)), w * 2, Math.max(1, Math.round(w / 2)));
          ctx.fillRect(Math.round(x + w), Math.round(y - (flap ? w : -w / 2)), w * 2, Math.max(1, Math.round(w / 2)));
        }
        ctx.restore();
      });
    }
    // red chevrons at the screen edge toward packs that just came ashore off screen
    if (this.packWarn.length) {
      o.draw((ctx, u) => {
        const W = this.viewWidth;
        const Hh = this.viewHeight;
        for (const w of this.packWarn) {
          const sp = this.camera.worldToScreen(w.x, w.y);
          if (sp.x > 0 && sp.x < W && sp.y > 0 && sp.y < Hh) continue;
          const ang = Math.atan2(sp.y - Hh / 2, sp.x - W / 2);
          const m = u * 18;
          const k = Math.min((W / 2 - m) / Math.max(0.001, Math.abs(Math.cos(ang))), (Hh / 2 - m) / Math.max(0.001, Math.abs(Math.sin(ang))));
          const x = W / 2 + Math.cos(ang) * k;
          const y = Hh / 2 + Math.sin(ang) * k;
          const blink = Math.floor(w.t * 4) % 2 === 0;
          ctx.save();
          ctx.translate(Math.round(x), Math.round(y));
          ctx.rotate(ang);
          ctx.globalAlpha = Math.min(1, w.t) * (blink ? 1 : 0.6);
          ctx.fillStyle = '#ff4a3a';
          const s2 = Math.round(u * 3);
          for (let i = 0; i < 4; i++) {
            ctx.fillRect(-i * s2, -i * s2, s2, s2);
            ctx.fillRect(-i * s2, i * s2, s2, s2);
          }
          ctx.fillRect(-s2 * 6, -s2 / 2, s2 * 3, s2);
          ctx.restore();
        }
      });
    }
    this.renderFpsLine(o);
    const ch = this.character;
    if (ch) {
      o.draw((ctx, u) => {
        const w = Math.round(u * 44);
        const x = Math.round(this.viewWidth / 2 - w / 2);
        hudBar(ctx, x, H - Math.round(u * 44), w, u * 7, x, w, ch.xp / ch.need, DELTA_PALETTE.leaf, u);
      });
      const pts = ch.points + ch.skillPoints;
      o.text(pts ? `CẤP ${ch.level} · +${pts} điểm · bấm B` : `CẤP ${ch.level}`, this.viewWidth / 2, H - Math.round(o.unit * 52), pts ? (Math.floor(this.runClock * 2) % 2 ? '#ffd070' : '#f0b040') : '#e8f0c8', 6);
      ch.slots.forEach((k, i) => {
        const cd = ch.cds[k] ?? 0;
        const x = this.viewWidth / 2 + (i - 1) * o.unit * 46;
        o.text(`[${SKILL_KEYS[i]}] ${SKILLS[k].name}${cd > 0 ? ` ${Math.ceil(cd)}s` : ''}`, x, H - Math.round(o.unit * 30), cd > 0 ? '#8f8068' : '#ffe0a0', 5.5);
      });
    }
    if (this.ferryT > 0) {
      const need = 4 + this.scars * 3;
      const have = this.fareWorth();
      o.text('BẾN ĐÒ ÂM PHỦ', this.viewWidth / 2, Math.round(o.unit * 40), '#d8dce4', 12);
      o.text(`Tiền đò: ${have}/${need} việc tốt${have >= need ? ' · đủ, ông lái đò chèo bạn về' : ' · không đủ, về thì mang sẹo'}`, this.viewWidth / 2, Math.round(o.unit * 54), have >= need ? '#9fe8a8' : '#f0a0a0', 7);
    }
    if (this.talisman) {
      const tl = this.talisman;
      const arrow: Record<string, string> = { U: '↑', D: '↓', L: '←', R: '→' };
      const pattern = tl.seq.map((d, i) => (i < tl.done ? '·' : arrow[d])).join(' ');
      o.text('VẼ BÙA', this.viewWidth / 2, Math.round(o.unit * 28), '#ffe0a0', 10);
      o.text(tl.end > 0 ? (tl.failed ? 'Hỏng rồi' : 'Bùa linh nghiệm!') : `Vẽ theo nét: ${pattern}   (${Math.ceil(tl.t)} giây)`, this.viewWidth / 2, Math.round(o.unit * 222), '#f8ecd0', 8);
    }
    const say = this.narrator.current();
    if (say) {
      let y = H - Math.round(o.unit * 70);
      const ps = this.promptScreen;
      if (v.buildMode) y = H - Math.round(o.unit * 102);
      else if (ps && ps.y > this.viewHeight * 0.55) y = ps.y - Math.round(o.unit * 30);
      o.draw((ctx, u) => {
        const fs = Math.max(15, Math.round(8 * u));
        ctx.font = `${fs}px VT323, monospace`;
        const tw = ctx.measureText(`“${say.text}”`).width;
        const bw = Math.min(this.viewWidth * 0.8, tw + u * 24);
        const bx = (this.viewWidth - bw) / 2;
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, 'rgba(8, 6, 4, 0)');
        g.addColorStop(0.15, `rgba(8, 6, 4, ${(0.7 * say.alpha).toFixed(2)})`);
        g.addColorStop(0.85, `rgba(8, 6, 4, ${(0.7 * say.alpha).toFixed(2)})`);
        g.addColorStop(1, 'rgba(8, 6, 4, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx, y - u * 10, bw, u * 18);
      });
      o.text('— Bà Ngoại —', this.viewWidth / 2, y - Math.round(o.unit * 5), '#d8b888', 5.5, say.alpha * 0.85);
      o.text(`“${say.text}${say.done ? '”' : ''}`, this.viewWidth / 2, y + Math.round(o.unit * 2), '#f8ecd0', 8, say.alpha);
    }
    // Cum sinh ton (SO/NANG + BUNG) chung mot khung pixel (huong E, mon 3)
    o.draw((ctx, u) => {
      const px = Math.max(2, Math.round(u));
      const x0 = 8;
      const y0 = Math.round(u * 34);
      const w0 = Math.round(u * 60) + 14;
      const h0 = Math.round(u * 24);
      ctx.fillStyle = 'rgba(8, 7, 6, 0.5)';
      ctx.fillRect(x0, y0, w0, h0);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(x0, y0, w0, px);
      ctx.fillRect(x0, y0 + h0 - px, w0, px);
      ctx.fillRect(x0, y0, px, h0);
      ctx.fillRect(x0 + w0 - px, y0, px, h0);
    });
    if (this.fear > 1) {
      const f = this.fear / 100;
      o.draw((ctx, u) => {
        if (f > 0.4) {
          const g = ctx.createRadialGradient(this.viewWidth / 2, H / 2, H * 0.25, this.viewWidth / 2, H / 2, H * 0.8);
          g.addColorStop(0, 'rgba(0, 0, 0, 0)');
          g.addColorStop(1, `rgba(4, 6, 10, ${((f - 0.4) * 1.2).toFixed(2)})`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, this.viewWidth, H);
        }
        const x = 14;
        const y = Math.round(u * 40);
        const w = Math.round(u * 40);
        hudBar(ctx, x, y, w + u * 14, u * 7, x + u * 12, w, f, f > 0.65 ? DELTA_PALETTE.brick : DELTA_PALETTE.drownedFlesh, u);
      });
      o.text('SỢ', 14 + o.unit * 6, Math.round(o.unit * 43.5), this.fear > 65 ? '#ff8a9a' : '#d8c8e8', 6);
      if (this.resolve !== 'NONE') o.text(this.resolve === 'GAN' ? 'GAN LÌ' : 'HOẢNG LOẠN', 14 + o.unit * 66, Math.round(o.unit * 43.5), this.resolve === 'GAN' ? '#ffd27a' : '#ff6a7a', 6);
    }
    if (this.heat > 1 && this.fear <= 1) {
      const f = this.heat / 100;
      o.draw((ctx, u) => {
        const x = 14;
        const y = Math.round(u * 40);
        const w = Math.round(u * 40);
        hudBar(ctx, x, y, w + u * 20, u * 7, x + u * 18, w, f, f > 0.85 ? (Math.floor(this.runClock * 4) % 2 ? DELTA_PALETTE.brick : DELTA_PALETTE.lanternSoft) : DELTA_PALETTE.lantern, u);
      });
      o.text('NẮNG', 14 + o.unit * 9, Math.round(o.unit * 43.5), this.heat > 85 ? '#ff9a6a' : '#ffe0a0', 6);
    }
    {
      const f = this.hunger / 100;
      o.draw((ctx, u) => {
        const x = 14;
        const y = Math.round(u * 49);
        const w = Math.round(u * 40);
        hudBar(ctx, x, y, w + u * 20, u * 7, x + u * 18, w, f, f < 0.25 ? (Math.floor(this.runClock * 3) % 2 ? DELTA_PALETTE.lanternSoft : DELTA_PALETTE.brick) : DELTA_PALETTE.lantern, u);
      });
      const hideY = this.hidden ? 7 : 0;
      this.requests.forEach((r, i) => {
        const line = `${r.done ? '✓' : '•'} ${r.who}: ${r.text}${r.goal > 1 ? ` (${r.progress}/${r.goal})` : ''}`;
        o.text(line, 14, Math.round(o.unit * (62 + hideY + i * 7)), r.done ? '#9fe8a8' : '#f0e0b8', 5.5, 1, 'left');
      });
      o.text('BỤNG', 14 + o.unit * 9, Math.round(o.unit * 52.5), this.hunger < 25 ? '#ff9a7a' : '#f0d8a8', 6);
      if (this.leeches > 0) o.text(`🩸 Đỉa bám: ${this.leeches} con · lên bờ hoặc hơ đuốc để gỡ`, this.viewWidth / 2, Math.round(o.unit * 40), '#ff9a8a', 6);
      if (this.dare) {
        const d = this.dare;
        const done = !d.failed && (d.kind === 'NO_TAKEN' || d.kind === 'DRY' ? false : d.n >= d.goal);
        o.text(`⚑ Thử thách: ${this.dareText()}`, 14, Math.round(o.unit * (62 + hideY + this.requests.length * 7)), d.failed ? '#ff9a7a' : done ? '#9fe8a8' : '#ffe0a0', 5.5, 1, 'left');
      }
      const k = this.pantry;
      if (k.CA + k.GAO + k.TRUNG + k.RAU > 0) o.text(`Bếp: ${k.CA} cá · ${k.GAO} gạo · ${k.TRUNG} trứng${k.RAU ? ` · ${k.RAU} rau` : ''}`, 14, Math.round(o.unit * (62 + hideY + this.requests.length * 7 + (this.dare ? 7 : 0))), '#f0d8a8', 5.5, 0.9, 'left');
    }
    const sp = this.serpent;
    if (sp && sp.state !== 'DEAD') {
      const W = this.viewWidth;
      o.draw((ctx, u) => {
        const w = Math.round(u * 120);
        const x = Math.round(W / 2 - w / 2);
        const y = Math.round(u * 64);
        hudBar(ctx, x - u, y - u * 2, w + u * 2, u * 7, x, w, sp.hp / sp.maxHp, sp.state === 'BEACHED' ? DELTA_PALETTE.lanternSoft : DELTA_PALETTE.riverDeep, u);
      });
      o.text(sp.state === 'BEACHED' ? 'THUỒNG LUỒNG — mắc cạn, bắn lẹ!' : sp.exposed ? 'THUỒNG LUỒNG' : 'THUỒNG LUỒNG — đang lặn', this.viewWidth / 2, Math.round(o.unit * 61), '#d8e8c8', 6);
    }
    if (this.hidden) {
      o.text('ĐANG NÚP — tụi nó mất dấu', 14, Math.round(o.unit * 62), '#b8e0a8', 6, 1, 'left');
    }
    o.draw((ctx, u) => {
      const px = Math.max(2, Math.round(u));
      const cell = px * 8;
      const slotW = cell + px * 16;
      const x0 = 14;
      const y0 = H - 14 - cell - px * 4;
      ctx.fillStyle = 'rgba(8, 7, 6, 0.55)';
      ctx.beginPath();
      ctx.roundRect(x0 - px * 3, y0 - px * 2, slotW * 4 + px * 4, cell + px * 4, (cell + px * 4) / 2);
      ctx.fill();
      RES_ORDER.forEach((r, i) => drawResIcon(ctx, r, x0 + i * slotW, y0, px));
    });
    const px = Math.max(2, Math.round(o.unit));
    const cell = px * 8;
    const slotW = cell + px * 16;
    const y0 = H - 14 - cell - px * 4;
    RES_ORDER.forEach((r, i) => o.text(String(v.res[r]), 14 + i * slotW + cell + px * 6, y0 + cell / 2, '#fff3d0', 9));
    if (v.charms.length) {
      const cy = y0 - px * 22;
      o.draw((ctx) => {
        v.charms.forEach((c, i) => {
          ctx.fillStyle = 'rgba(8, 7, 6, 0.55)';
          ctx.beginPath();
          ctx.roundRect(12 + i * px * 9, cy - px, px * 8, px * 8, px * 2);
          ctx.fill();
          drawCharmIcon(ctx, c, 13 + i * px * 9, cy, px);
        });
      });
      o.text(v.charms.map((c) => CHARMS[c].name).join(' · '), 14 + v.charms.length * px * 9 + 6, cy + px * 3, '#f0e0b0', 6, 1, 'left');
    }
    if (!v.buildMode) {
      o.text('C: dựng · X: dừa · Z: lao · U: đuốc', this.viewWidth - 14, Math.round(o.unit * 88), '#e8dcc0', 6, 0.55, 'right');
      o.text(`Y: gọi Mực · M: bản đồ · N: cắm cọc · chuột phải: ${MELEE[this.meleeEquip].name.toLowerCase()}`, this.viewWidth - 14, Math.round(o.unit * 95), '#e8dcc0', 6, 0.55, 'right');
    }
    if (!v.buildMode) return;

    // Build bar: cua so truot tren 28 ban ve — chi hien vua man hinh, o nao cung
    // co hinh mini + gia tung mon (du thi xanh, thieu thi do), bam chuot la chon
    const n = BUILD_ORDER.length;
    const selIdx = BUILD_ORDER.indexOf(v.selected);
    const sw = Math.round(o.unit * 26);
    const sh = Math.round(o.unit * 34);
    const cols = Math.max(4, Math.min(10, Math.floor((this.viewWidth - 32) / sw)));
    const start = Math.max(0, Math.min(n - cols, selIdx - Math.floor(cols / 2)));
    const bx = Math.round((this.viewWidth - cols * sw) / 2);
    const by = H - Math.round(o.unit * 66);
    this.buildBarSlots = [];
    for (let j = 0; j < cols; j++) {
      const i = start + j;
      this.buildBarSlots.push({ x: bx + j * sw, y: by, w: sw, h: sh, kind: BUILD_ORDER[i] });
    }
    o.draw((ctx, u) => {
      // mui ten hai dau khi cua so chua toi bien
      ctx.fillStyle = '#e8b45a';
      if (start > 0) {
        ctx.beginPath();
        ctx.moveTo(bx - 6, by + sh / 2 - u * 3);
        ctx.lineTo(bx - 6, by + sh / 2 + u * 3);
        ctx.lineTo(bx - 6 - u * 3, by + sh / 2);
        ctx.closePath();
        ctx.fill();
      }
      if (start + cols < n) {
        ctx.beginPath();
        ctx.moveTo(bx + cols * sw + 6, by + sh / 2 - u * 3);
        ctx.lineTo(bx + cols * sw + 6, by + sh / 2 + u * 3);
        ctx.lineTo(bx + cols * sw + 6 + u * 3, by + sh / 2);
        ctx.closePath();
        ctx.fill();
      }
      for (let j = 0; j < cols; j++) {
        const i = start + j;
        const k = BUILD_ORDER[i];
        const x = bx + j * sw;
        const sel = k === v.selected;
        const ok = v.canAfford(k);
        ctx.fillStyle = sel ? 'rgba(242, 179, 90, 0.22)' : 'rgba(8, 7, 6, 0.6)';
        ctx.beginPath();
        ctx.roundRect(x + 3, by, sw - 6, sh, u * 3);
        ctx.fill();
        if (sel) {
          ctx.strokeStyle = 'rgba(242, 179, 90, 0.85)';
          ctx.lineWidth = 2;
          ctx.shadowColor = 'rgba(242, 179, 90, 0.6)';
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        ctx.save();
        ctx.translate(x + sw / 2, by + sh * 0.52);
        ctx.scale(u / 3.4, u / 3.4);
        ctx.globalAlpha = ok ? 1 : 0.4;
        if (k === 'RAO') Village.renderFence(ctx, -40, -8, 80, 16, 1);
        else if (k === 'TUONG') Village.renderMudWall(ctx, -40, -8, 80, 16, 1);
        else if (k === 'THAP') {
          ctx.fillStyle = '#5a5a62';
          ctx.fillRect(-12, -24, 24, 24);
          ctx.fillStyle = '#8a6a34';
          ctx.fillRect(-2, -34, 20, 6);
        } else v.renderTrap(ctx, { id: 1, kind: k, x: 0, y: 0, life: 3, maxLife: 3, timer: 0, snap: 0, blood: 0 }, this.runClock, false);
        ctx.restore();
        // gia tung mon: icon + so luong, du thi xanh, thieu thi do
        const cost = BLUEPRINTS[k].cost;
        const parts = RES_ORDER.filter((r) => cost[r]);
        const ipx = Math.max(2, Math.round(u));
        const tw = Math.max(11, Math.round(u * 4.5));
        ctx.font = `${tw}px VT323, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const rowW = parts.reduce((w) => w + 8 * ipx + tw * 0.7 + u * 2, -u * 2);
        let cx = x + sw / 2 - rowW / 2;
        for (const r of parts) {
          const need = cost[r] ?? 0;
          const have = v.res[r];
          drawResIcon(ctx, r, cx, by + sh - u * 7, ipx);
          ctx.fillStyle = have >= need ? '#c8e0a0' : '#f8a070';
          ctx.fillText(String(need), cx + 8 * ipx + tw * 0.35, by + sh - u * 7 + 4 * ipx);
          cx += 8 * ipx + tw * 0.7 + u * 2;
        }
      }
    });
    for (let j = 0; j < cols; j++) {
      const i = start + j;
      if (i >= 8) continue;
      const x = bx + j * sw;
      o.text(String(i + 1), x + 12, by + 10, '#e8b45a', 6);
    }
    const k = v.selected;
    const afford = v.canAfford(k);
    const bp = this.buildPoint();
    const problem = this.placeProblem(k, bp.x, bp.y);
    const br2 = this.buildRange(k);
    o.text(`${BLUEPRINTS[k].name} (${selIdx + 1}/${n}) · Cần ${this.costText(k)}${br2 ? ` · Tầm ${br2}` : ''}`, this.viewWidth / 2, by - o.unit * 22, afford ? '#fff3d0' : '#f8a070', 7.5);
    if (!afford) o.text(`Thiếu đồ: cần ${this.costText(k)}`, this.viewWidth / 2, by - o.unit * 14, '#f8a070', 7);
    else if (problem) o.text(problem, this.viewWidth / 2, by - o.unit * 14, '#f8a070', 7);
    else o.text(BLUEPRINTS[k].hint, this.viewWidth / 2, by - o.unit * 14, '#fff3d0', 7);
    o.text(
      `Chuột trái: dựng · bấm vào ô: chọn · 1-8: 8 món đầu · lăn chuột: duyệt hết${k === 'RAO' ? ' · R: xoay' : ''} · C hoặc chuột phải: thôi`,
      this.viewWidth / 2,
      by - o.unit * 6,
      '#e8dcc0',
      6
    );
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
    if (this.treasure) drawMarker(this.treasure.x, this.treasure.y, '#f0c040');
    if (this.stranded) drawMarker(this.stranded.x, this.stranded.y, '#5ad0ff');
  }

  private renderCrosshair(ctx: CanvasRenderingContext2D, virtW: number, virtH: number) {
    const mx = Math.round((this.input.mouseX / this.viewWidth) * virtW);
    const my = Math.round((this.input.mouseY / this.viewHeight) * virtH);
    const w = this.player.activeWeapon;

    ctx.save();
    ctx.translate(mx, my);

    // the gap is the real cone at the cursor's distance, so you can see when a shot will land
    const mw = this.camera.screenToWorld(this.input.mouseX, this.input.mouseY);
    const dist = Math.hypot(mw.x - this.player.x, mw.y + AIM_HEIGHT - this.player.y);
    const cone = w.config.bulletsPerShot > 1 ? w.config.spread : w.config.spread * this.player.spreadMult();
    const gap = Math.round(Math.min(26, 1 + dist * Math.tan(cone) * 0.5 + this.player.recoilOffset * 0.4));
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

/** Khung pixel chung cho moi thanh HUD (huong E, mon 3): nen toi + vien go goc vuong,
 *  rach hieu trong, do day theo mau DELTA_PALETTE truyen vao (khong con tron pill rieng le) */
function hudBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tx: number, tw: number, f: number, color: string, u: number) {
  ctx.fillStyle = 'rgba(8, 7, 6, 0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2b1d12';
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillRect(x + w - 2, y, 2, h);
  const ty = y + h / 2 - u * 1.2;
  const th = u * 2.4;
  ctx.fillStyle = 'rgba(239, 230, 210, 0.12)';
  ctx.fillRect(tx, ty, tw, th);
  const fw = Math.max(0, Math.min(1, f)) * tw;
  if (fw > 0.5) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.fillRect(tx, ty, Math.max(th, fw), th);
    ctx.restore();
  }
}
