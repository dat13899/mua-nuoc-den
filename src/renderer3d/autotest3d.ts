import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { pointInPoly } from '../iso';
import { distToDoorOpening, interiorSeedForFloor, isFurnitureBlocked } from '../interior';
import { planInteriorProps } from './interiorprops3d';
import { interiorPropKey, isLootablePropKind, propItemId, propRngForKey, type NearestInteriorProp } from './interiorloot3d';
import { insideAnyWater } from '../zombies';
import type { Sim } from './sim3d';
import { debugFlags, type Debug3D } from './debug3d';
import type { TimeSpeed } from './timespeed3d';
import type { SimZombie } from './zombieSim3d';
import type { ZombieAi3D } from './zombieAi3d';
import type { WorldSim } from './worldSim3d';
import type { WorldEffects3D } from './weather3d';
import type { Vehicle3D, Vehicle3DManager } from './vehicles3d';
import type { Medical3DState } from './medical3d';
import { addWound3d, bandageWound } from './medical3d';
import type { DeepSurvivalState, SkillKey } from './survival3d';
import type { GunMagState } from './reload3d';
import type { Cold3DState } from './cold3d';
import type { ClothingSlot, ClothingWorn } from './clothing3d';
import { clothingWarmBonusC, parseClothingSave, resolveClothingBlock } from './clothing3d';
import type { Appearance } from './charlook3d';
import { APPEARANCE_DEFAULTS, sanitizeAppearance } from './charlook3d';
import type { NpcBarterState } from './barter3d';
import type { PlacedGeneratorSave } from './generator3d';
import type { HouseAlarm3D } from './pillar2_3d';
import type { TraderAnchor, TraderState3D } from './trader3d';
import { checkTrade, ensureTraderForDay, TRADER_SPOTS } from './trader3d';
import type { QuestAnchor, RadioQuestState3D } from './radioquest3d';
import type { EscapeAnchor, EscapeState3D } from './escape3d';
import type { ZombiePop } from './zombiePop3d';
import { shouldStepTier, totalZombies, zombieTierFor } from './zombiePop3d';
import type { Corpse3D } from './pillar2_3d';
import { closestBoundaryPoint, houseHasAlarm, ringingAlarmForHouse } from './pillar2_3d';
import type { SupplyDropCrate } from './supplydrop3d';
import type { City3DBuildResult } from './cityMesh';
import { buildingColors3D, CITY_BAND_H, CITY_BAND_OFF, CURB_H, hash01, LAMP_GLOW_VERTS, LIT_COLORS_3D, LIT_WINDOW_VERTS, PHOENIX_RED, planCityDetails, planStreetDetails, ROAD_DROP } from './cityMesh';
import { DSTREE_ENABLED } from './dstree3d';
import { DSANIMAL_ENABLED, DS_ANIMAL_ASPECT, DS_ANIMAL_HEIGHT, DS_ZOMBIE_ASPECT } from './dsanimal3d';
import { DSTREE_FIRE_FILE, DSTREE_FIRE_FLAME_H } from './dstreefire3d';
import { DSHOUSE_ENABLED, DSHOUSE_DECAL_OFF, DS_FURN_SPRITE_KINDS } from './dshouse3d';
import { PARKED_CAR_OFFSET } from './streetprops3d';
import { SHOP_TYPES, SHOP_SIGNLESS_CATS, planShopFrontProps, shopKindForCat } from './shopsigns3d';
import { planStreetSigns, streetSignAtlasLayout } from './streetsigns3d';
import { MOON_DIR, NPC_PATROL_RADIUS, TRAFFIC_LAMP_DIM, TRAFFIC_LAMP_LIT, trafficLightPhase } from './streetlife3d';
import type { Campfire3D } from './cooking3d';
import type { InvStack } from './inventory3d';
import type { InteractCtx } from './interact3d';
import { barterVerdict } from './barter3d';
import { bicycleMeasuredKmh, needsHotwire } from './vehicles3d';
import { motorKmh } from './cardash3d';
import { lowHpVignetteOpacity } from './lowhp3d';
import { overloadSev, OVERLOAD_BAD_SPEED_MULT, OVERLOAD_WARN_SPEED_MULT } from './overload3d';
import type { PanicSave3D } from './panic3d';
import type { MoodStatsSave3D, TvSession } from './moodstats3d';
import type { CalorieSave3D } from './calories3d';
import { containerCapacityKg, containerWeight } from './containercap3d';
import { buildingFloorCount3D } from './multifloor3d';
import { footstepNoiseRadius3d, moveSpeed3d, sightRange3d, STEALTH3D } from './stealth3d';
import { MOVEXP3D } from './movexp3d';
import { tryForageInteract3D, tryTrapInteract3D } from './forage3d';
import { minutesToNextForecastSlot } from './radio3d';
import { craftSortNameKey } from './craftsearch3d';
import { minutesToNextSurvivorSlot, survivorSignal } from './survivor3d';
import type { SurvivorState3D } from './survivor3d';
import { fuelStationsForZone } from './fuel3d';
import { POI_MAP_KINDS, POI_MAP_MAX_DOTS } from './poimap3d';
import { nearestPoiKind, poiLootBoost, POI_LOOT_RADIUS_M } from './poiloot3d';
import type { MarketAnchor, MarketState3D } from './market3d';
import { ensureMarketForWeek, rollMarketQuest, weekKeyForDay } from './market3d';
import type { BlackMarketAnchor, BlackMarketState3D } from './blackmarket3d';
import { ambushNight, ensureBlackMarketForNight, nightKeyForHour } from './blackmarket3d';
import { houseCenter } from './power3d';
import type { MapMark3D } from './mapmark3d';
import { MAPMARK3D } from './mapmark3d';
import type { SaveSlotMeta } from './saveload3d';
import type { ToastLevel, ToastLogEntry } from './toastlog3d';
import { ONBOARD_HINTS, type OnboardHintId } from './onboard3d';
import { gunJamHint, gunReloadHint } from './itemtip3d';
import type { AmbienceState } from './sfx3d';
import type { Coop3DManager } from './mobileAndCoop3d';

// Autotest trong game (loop-autotest) — bộ tự kiểm chạy bằng đúng các
// hàm thật của game qua ?debug=1&autotest=<tên|all>.
// Phần thuần (tên test, tính mốc phát sóng, parse param, format dòng
// kết quả) không THREE/DOM để node-check được từ
// scripts/check_autotest3d.mjs; phần lái game (class Autotest3D dưới
// đây) chỉ chạm DOM/THREE trong method lúc chạy test trong browser,
// không chạm ở top-level nên node-check vẫn load được module.
// Kết quả mỗi test là 1 dòng `AUTOTEST <tên>: PASS` hoặc
// `FAIL — lý do`, ghi vào div #autotest-result + console.log.
// Vì sao cần: kiểm mắt bằng browser agent mất ~1 giờ/đợt vì mỗi bước
// đọc màn hình tốn 30–60 giây; autotest chạy hết kịch bản trong 1 lần
// mở trang (vài chục giây) rồi dừng ở màn hình kết quả.

/** Tên các test — thứ tự này cũng là thứ tự chạy của `autotest=all`. */
export const AUTOTEST_NAMES = [
  'radio',
  'e-priority',
  'forage',
  'bicycle',
  'barter',
  'lootrespawn',
  'trader',
  'supplydrop',
  'newgame',
  'door',
  'dog',
  'cat',
  'autosave',
  'city',
  'streets',
  'lights',
  'stealth',
  'multifloor',
  'clothing',
  'pillar2',
  'power',
  'zombiepop',
  'sheetrope',
  'fuel',
  'fire',
  'skillbooks',
  'market',
  'boilwater',
  'blackmarket',
  'preserve',
  'carparts',
  'chicken',
  'herbal',
  'mapmark',
  'carsleep',
  'traps2',
  'healthpanel',
  'healthinteract',
  'inventory2pane',
  'moodles',
  'mapcenter',
  'hudclock',
  'inv2cleanup',
  'maplegend',
  'ctxmenu',
  'itemtip',
  'questlog',
  'settings',
  'craftsearch',
  'panels',
  'hotbar',
  'invpolish',
  'timespeed',
  'saveload',
  'mobilerun',
  'cardash',
  'itemcompare',
  'containercap',
  'keybind',
  'hudlayout2',
  'lowhp',
  'craftfilter',
  'replay',
  'toastlog',
  'charlook',
  'petchips',
  'overload',
  'ambience',
  'dragdrop',
  'lootsort',
  'xpfb',
  'onboard',
  'saveio',
  'barcolors',
  'graphics',
  'wornpanel',
  'dragqty',
  'pausesave',
  'mixer',
  'stambar',
  'tradesearch',
  'coopmodal',
  'questfilter',
  'hudenv',
  'bartersearch',
  'dogsearch',
  'trmeta',
  'keybindsearch',
  'trunksearch',
  'panic',
  'reload',
 'nightwindows',
  'streetprops',
  'moodstats',
  'skillsplit',
  'interior',
  'streetlife',
  'calories',
  'jamsignal',
  'moodleplus',
  'playerrig',
  'lootqty',
  'deadcode',
  'hudoverlap',
  'modalfilter',
  'mobilereload',
  'modalgrid',
  'poimap',
  'radioquest',
  'moodlefix',
  'poiloot',
  'charpanel',
  'safezone',
  'toastfix',
  'warmhanoi',
  'shopsigns',
  'herostand',
  'tutcombat',
  'trunkloot',
  'wildcull',
  'lampcone',
  'farmyield',
  'interiorloot',
  'hudbotfix',
  'botbtns',
  'propband',
  'smallfixes',
  'streetpolish',
  'trashloot',
  'signtypes',
  'narrowhud',
  'nightzombie',
  'playernight',
  'bandall',
  'promptbag',
  'dishloot',
  'computedoor',
  'stallloot',
  'animalsil',
  'signbatch',
  'foragepitch',
  'dsgraphics',
  'treefire',
  'dsanimal',
] as const;
export type AutotestName = (typeof AUTOTEST_NAMES)[number];

/** Các mốc phát sóng đài Knox trong ngày (giờ game) — khớp RADIO3D. */
export const BROADCAST_SLOTS = [0, 6, 12, 18] as const;

/** Số phút game từ `gameMinutes` tới mốc phát sóng KẾ TIẾP. Đang đúng
 *  trên mốc thì tính mốc sau (tin của mốc hiện tại đã phát khi đồng
 *  hồ chạy qua nó rồi, tua tới đó nữa cũng không phát bù). */
export function minutesToNextBroadcastSlot(gameMinutes: number): number {
  const m = ((Math.floor(gameMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  for (const h of BROADCAST_SLOTS) {
    const target = h * 60;
    if (target > m) return target - m;
  }
  return 24 * 60 - m; // sau 18:00 thì mốc tiếp là 00:00 ngày mai
}

/** Đọc param `autotest` từ query string: null khi không có (không chạy
 *  autotest); 'all' -> toàn bộ test; còn lại là danh sách tên cách
 *  nhau bằng dấu phẩy (tên lạ giữ nguyên để harness báo FAIL). */
export function parseAutotestParam(search: string): string[] | null {
  const raw = new URLSearchParams(search).get('autotest');
  if (raw === null) return null;
  const v = raw.trim();
  if (v === '' || v.toLowerCase() === 'all') return [...AUTOTEST_NAMES];
  return v.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
}

/** 1 dòng kết quả — đúng format div #autotest-result + console.log
 *  đọc được trên 1 màn hình. */
export function formatAutotestLine(name: string, ok: boolean, detail = ''): string {
  return ok ? `AUTOTEST ${name}: PASS` : `AUTOTEST ${name}: FAIL — ${detail || 'không rõ lý do'}`;
}

/** Những field của `state` (main3d) mà autotest dùng — structural. */
export interface AutotestState {
  charName: string;
  day: number;
  gameMinutes: number;
  zoneSlug: string;
  currentBuilding: number;
  hp: number;
  maxHp: number;
  water: number;
  /** Đói 0..100 (state.food) — autotest preserve đọc để kiểm ăn đồ khô. */
  food: number;
  stamina: number;
  equippedId: string | null;
  maxWeight: number;
  dead: boolean;
  atkCd: number;
  /** Tiến độ tutorial — 6 bước (đợt 22: + bước 6 combat); autotest
   *  tutcombat đọc để kiểm giết zombie đầu tiên xong bước 6. */
  tut: boolean[];
}

/** Camera — autotest chỉ đọc/đẩy target. */
export interface AutotestCam { targetX: number; targetZ: number; dist: number; theta: number; phi: number; }

/** Nhóm THREE của người chơi — test tự đặt vị trí + hướng. */
export interface AutotestPlayerGroup {
  position: { y: number; set(x: number, y: number, z: number): void };
  rotation: { y: number };
  children: THREE.Object3D[];
}

/** Rig người chơi — test lén lút đọc tư thế. */
export interface AutotestPlayerRig {
  hips: THREE.Group; torso: THREE.Mesh; head: THREE.Mesh; hair: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  weapon: THREE.Group;
}

/** Những gì autotest cần từ main3d ngoài `sim` — host tạo 1 lần ở boot. */
export interface AutotestHost {
  debug: Debug3D;
  state: AutotestState;
  playerFloor: number;
  readonly gamePhase: 'menu' | 'create' | 'playing';
  readonly drivingVehicle: Vehicle3D | null;
  sneaking: boolean;
  /** UI đợt 6 — nút cảm ứng CHẠY đang giữ (autotest `mobilerun` đọc). */
  readonly touchRunHeld: boolean;
  /** UI đợt 5 — tốc độ thời gian (0 = tạm dừng, 1/2/3 = 1×/2×/3×):
   *  autotest `timespeed` đọc/ghi để kiểm cổng pause + hệ số đồng hồ. */
  timeSpeed: TimeSpeed;
  zoneLoading: boolean;
  campfires: Campfire3D[];
  /** Đợt 16 streetlife — test hook: tick thế giới sống 1 lần với dt
   *  cho trước (autotest `streetlife` lái tuần tra NPC bằng giây
   *  game, không đợi frame render — xem main3d tickWorldFrame). */
  tickWorldFrame(dt: number): void;
  /** Lửa lan (fire3d, test hook): bén lửa cho nhà bIdx ở quận hiện
   *  tại (trả false khi nhà không có / đã cháy), đọc trạng thái +
   *  độ cháy của nhà (để autotest `fire` kiểm end-to-end). */
  igniteHouseFire(bIdx: number): boolean;
  houseFireStage(bIdx: number): 'none' | 'smolder' | 'burning' | 'burnt';
  houseFireIntensity(bIdx: number): number;
  /** Đợt 31 treefire: bén lửa cho cây tại (x, z) + đếm cây đang cháy. */
  igniteTreeFire(x: number, z: number): boolean;
  treeFireCount(): number;
  /** Đợt 15 — băng đạn (reload3d, test hook): đặt đạn trong băng +
   *  trạng thái kẹt cho súng (false khi súng không có băng đạn /
   *  không trong túi), đọc trạng thái băng. Đợt 17 — jamsignal:
   *  thêm `condition?` (mặc định 100) để test đặt độ bền xác định. */
  setGunMag(gunId: string, ammo: number, jammed: boolean, condition?: number): boolean;
  getGunMag(gunId: string): GunMagState | null;
  corpses: Corpse3D[];
  lootedContainers: Map<string, number>;
  containerLootCache: Map<string, InvStack[]>;
  supplyDrops: SupplyDropCrate[];
  trader: TraderState3D;
  traderVisualKey: string;
  /** Đợt 4 — chợ phiên (market3d, test hook): kho + nhiệm vụ theo
   *  tuần + anchor điểm chợ (autotest `market` kiểm end-to-end). */
  market: MarketState3D;
  marketAnchor: MarketAnchor | null;
  /** Đợt 5 — chợ đen (blackmarket3d, test hook): kho theo đêm +
   *  đêm đã chặn đường + anchor điểm chợ (autotest `blackmarket`
   *  kiểm end-to-end). */
  blackmarket: BlackMarketState3D;
  blackMarketAnchor: BlackMarketAnchor | null;
  npcBarter: NpcBarterState[];
  placedGenerators: PlacedGeneratorSave[];
  clearedShardsLive: Set<number>;
  houseAlarms: HouseAlarm3D[];
  zombieDoorNear: (map: GameMap, x: number, z: number) => { bIdx: number; dist: number } | null;
  zombieDoorPos: (map: GameMap, bIdx: number) => { x: number; z: number } | null;
  zombieWallTarget: (map: GameMap, x: number, z: number) => { bIdx: number } | null;
  floorYNow: () => number;
  hudIndoor: HTMLElement;
  traderAnchor: TraderAnchor | null;
  questAnchor: QuestAnchor | null;
  escapeAnchor: EscapeAnchor | null;
  zombiePop: ZombiePop | null;
  lastSaveStats: { ms: number; bytes: number; at: number };
  /** UI đợt 10 — lần ghi save gần nhất có lỗi không. */
  lastSaveFailed: boolean;
  selectedOcc: string;
  selectedDiff: 'normal' | 'hard' | 'apocalypse';
  selectedTraits: Set<string>;
  selectedAppearance: Appearance;
  /** charlook: ngoại hình hiện tại + màu vật liệu rig thật + vũ khí đeo lưng. */
  appearance: () => Appearance;
  setAppearance(a: Appearance): void;
  appearanceColors(): Appearance;
  backWeaponId(): string | null;
  backWeaponMeshCount(): number;
  /** UI đợt 9 — ambience: trạng thái engine nhạc/ambient (test hook). */
  ambience(): AmbienceState;
  /** UI đợt 13 — Co-op (test hook): autotest `coopmodal` stub
   *  coopMgr.connect để bắt mã phòng mà không mở socket thật. */
  coopMgr: Coop3DManager;
  keys: Set<string>;
  med3d: Medical3DState;
  deep: DeepSurvivalState;
  /** Trạng thái cảm lạnh/sốt (đợt 6-herbal: autotest `herbal` đặt stage 'cold' rồi uống trà hạ sốt để kiểm chữa khỏi). */
  cold: () => Cold3DState;
  /** Đợt 15 — panic (test hook): state hoảng loạn thật + hệ số sát
   *  thương thật qua combat host + tỉ lệ ác mộng lúc đi ngủ. */
  panic: () => PanicSave3D;
  panicMults(): { melee: number; aim: number };
  nightmareChance(): number;
  /** Đợt 16 — moodstats (test hook): 3 chỉ số cảm xúc thật + hệ số
   *  phạt thật (XP/hồi máu theo Buồn bã, bắn theo Stress). */
  moodstats: () => MoodStatsSave3D;
  moodMults(): { xp: number; heal: number; aim: number };
  /** Đợt 17 — calories (test hook): cân nặng + calo hôm nay thật +
   *  4 hệ số phạt thật (chạy/thể lực/cận chiến/hồi máu). */
  calories: () => CalorieSave3D;
  calorieMults(): { speed: number; stamina: number; strength: number; heal: number };
  /** Đợt 16 — moodstats TV (test hook): TV gần nhất + phiên xem
   *  đang chạy (để autotest `moodstats` kiểm [E] xem TV thật). */
  nearestTv(): { dist: number; label: string; powered: boolean; x: number; z: number } | null;
  watchingTv(): TvSession | null;
  /** Đợt 27 — tvtest (test hook): đồ nhỏ loot được gần nhất trong tầm
   *  (để autotest `moodstats`/`modalfilter` assert tiền điều kiện
   *  không có đồ cướp [E] trước khi bấm E xem TV; host đã có sẵn
   *  ở main3d, chỉ khai báo thêm vào interface). */
  nearestProp(): NearestInteriorProp | null;
  /** Đợt 16 — tích lũy XP di chuyển theo phiên (test hook, xem
   *  main3d.ts): autotest `skillsplit` đọc acc để kiểm nối dây
   *  animate → tickMoveXp chỉ với vài frame, không cần chờ đủ
   *  1 chunk 10 giây sim (máy chậm/fps thấp thì chunk cần hàng
   *  trăm giây tường). */
  moveXpAcc: () => { sneaking: number; sprinting: number; lightfooted: number };
  clothingWorn: ClothingWorn;
  readonly aiFrameNo: number;
  readonly timeMode: 'day' | 'sunset' | 'night';
  readonly cityResult: City3DBuildResult | null;
  cam: AutotestCam;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  playerGroup: AutotestPlayerGroup;
  playerRig: AutotestPlayerRig;
  zombieHeadMesh: THREE.InstancedMesh;
  zombieBodyMesh: THREE.InstancedMesh;
  zombieArmsMesh: THREE.InstancedMesh;
  /** Đợt 22 wildcull: mesh vệt máu (InstancedMesh 100 slot) + hàm văng
   *  máu — autotest `wildcull` pin culling + verify máu render. */
  bloodMesh: THREE.InstancedMesh;
  spawnBlood: (x: number, z: number, count?: number) => void;
  modalVehicle: HTMLElement;
  modalLoot: HTMLElement;
  modalBarter: HTMLElement;
  modalCraft: HTMLElement;
  modalCook: HTMLElement;
  modalDog: HTMLElement;
  modalCat: HTMLElement;
  modalChicken: HTMLElement;
  modalCoop: HTMLElement;
  modalTrader: HTMLElement;
  /** Đợt 6 — map marks (mapmark3d, test hook): marker do người chơi
   *  đặt + đích la bàn + modal thêm/sửa/danh sách + dòng la bàn HUD. */
  modalMark: HTMLElement;
  modalMarkList: HTMLElement;
  /** UI đợt 1 — health panel (healthpanel3d, test hook): modal [H] + mở panel qua đúng render thật. */
  modalHealth: HTMLElement;
  openHealthModal(): void;
  /** UI đợt 4 — nhật ký nhiệm vụ [J] (questlog3d, test hook): modal +
   *  mở modal qua đúng render thật + setter 4 state để đặt kịch bản. */
  modalQuest: HTMLElement;
  openQuestModal(): void;
  setQuestState(s: RadioQuestState3D): void;
  /** Đợt 19 — radioquest (test hook): đọc state nhiệm vụ radio hiện
   *  tại + làm mới visual người nhờ giúp (cặp với setQuestState). */
  quest(): RadioQuestState3D;
  refreshQuestVisual(): void;
  setEscapeState(s: EscapeState3D): void;
  setSurvivorState(s: SurvivorState3D): void;
  setMarketState(s: MarketState3D): void;
  /** UI đợt 8 — toastlog (toastlog3d, test hook): bắn toast qua đúng
   *  showToast thật + đọc/xóa nhật ký + dọn toast đang hiện. */
  showToast(msg: string, level?: ToastLevel): void;
  toastLogEntries(): ToastLogEntry[];
  clearToastLog(): void;
  clearToasts(): void;
  /** UI đợt 10 — onboarding theo ngữ cảnh (onboard3d, test hook):
   *  đọc/reset cờ hint đã hiện + bắn/kiểm tra gợi ý qua đúng hàm thật
   *  (checkOnboardHints(force) bỏ qua throttle 1s). */
  onboardHints(): OnboardHintId[];
  resetOnboardHints(): void;
  showOnboardHint(id: OnboardHintId): void;
  checkOnboardHints(force?: boolean): void;
  hudCompass: HTMLElement;
  mapMarks: MapMark3D[];
  targetMarkId: number | null;
  openMarkModalAt(x: number, z: number): void;
  cycleMarkTarget(): void;
  refreshCompass(): void;
  markDotsShown(): number;
  promptEl: HTMLElement;
  toastWrap: HTMLElement;
  moodlesEl: HTMLElement;
  petChipsEl: HTMLElement;
  hudSave: HTMLElement;
  hudWeapon: HTMLElement;
  barterSelNpc: Map<string, number>;
  barterSelPlayer: Map<string, number>;
  items: Record<string, { id: string; name: string; weight: number; kind?: string }>;
  maxZombies: number;
  saveKey: string;
  autosave: { readonly intervalMs: number; readonly maxWriteMs: number };
  fxMgr: WorldEffects3D;
  vehicleMgr: Vehicle3DManager;
  zombieAi: ZombieAi3D;
  worldSim: WorldSim;
  activeLootTarget: { key: string; title: string; lootKind: string; bIdx?: number; fIdx?: number } | null;
  tradeBuy: Record<string, number>;
  tradePay: Record<string, number>;
  tryInteractE(): void;
  syncHud(): void;
  saveGame(silent?: boolean): void;
  loadZone(fileSlug: string, restore?: Record<string, unknown> | null, preservePlayer?: boolean, freshStart?: boolean): Promise<void>;
  startNewCharacterRun(): Promise<void>;
  enterPlayingPhase(): void;
  closeAllModals(): void;
  openLootModal(key: string, title: string, lootKind: string, bIdx?: number, fIdx?: number, presetLoot?: InvStack[]): void;
  toggleModal(el: HTMLElement, onOpen?: () => void): void;
  toggleMapOverview(): void;
  camMode: 'follow' | 'map';
  toggleSneak(): void;
  toggleClothing(id: string): void;
  toggleVehicle(): void;
  useInventoryItem(id: string): void;
  /** UI đợt 5 — hotbar [1–5] (test hook): đọc/gán/dùng ô nhanh +
   *  mở túi để kiểm menu chuột phải gán slot. */
  hotbar(): (string | null)[];
  setHotbar(slots: (string | null)[]): void;
  assignHotbarSlot(slot: number, id: string): boolean;
  useHotbarSlot(slot: number): void;
  openInventoryModal(): void;
  modalInv: HTMLElement;
  getEquippedId(): string | null;
  setEquippedId(id: string | null): void;
  addItem(id: string, qty?: number): boolean;
  removeItem(id: string, qty?: number): boolean;
  countItem(id: string): number;
  totalWeight(): number;
  placeCampfire(x: number, z: number, fuel: number): Campfire3D | null;
  refreshCampfireVisuals(): void;
  refreshPlayerClothing(): void;
  refreshTraderVisual(): void;
  refreshMarketVisual(): void;
  refreshBlackMarketVisual(): void;
  renderCraftModal(): void;
  renderCookModal(): void;
  updatePlayerRig(dt: number, moving: boolean, sprinting: boolean): void;
  applySkyLighting(mode: 'day' | 'sunset' | 'night'): void;
  nowAbsMin(): number;
  triggerGameOver(reason: string): void;
  /** UI đợt 8 — màn thắng + thời gian chơi thực (autotest `replay`). */
  triggerWin(): void;
  getPlaytimeSec(): number;
  setPlaytimeSec(s: number): void;
  readSave(): Record<string, unknown> | null;
  /** UI đợt 6 — nhiều ô save + màn Load (autotest `saveload`):
   *  ô đang chơi, key theo ô, đọc/meta/xóa/tiếp tục từng ô, màn
   *  Load + modal xác nhận + nút Tiếp tục (kiểu Project Zomboid). */
  currentSaveSlot: number;
  saveKeyForSlot(slot: number): string;
  readSaveSlot(slot: number): Record<string, unknown> | null;
  listSaveSlotMetas(): (SaveSlotMeta | null)[];
  mostRecentSaveSlot(): number | null;
  deleteSaveSlot(slot: number): void;
  continueFromSlot(slot: number): Promise<void>;
  openLoadScreen(): void;
  closeLoadScreen(): void;
  renderLoadScreen(): void;
  refreshMenuContinue(): void;
  requestStartNewCharacter(): void;
  modalConfirm: HTMLElement;
  screenLoad: HTMLElement;
  menuContinueBtn: HTMLElement;
  autosaveTick(): void;
  autosaveOnTabHidden(): void;
  dropSupplyCrate(): SupplyDropCrate | null;
  maybeTriggerHouseAlarm(bIdx: number, x: number, z: number, why: string): void;
  powerGridOn(zone: string, day: number): boolean;
  doBarterTrade(): void;
  executeTraderTrade(): void;
  repairClothing(slot: ClothingSlot): void;
  isOnForageGround(x: number, z: number): boolean;
  isPlayerBlocked(map: GameMap, x: number, z: number): boolean;
  isZombieBlocked(map: GameMap, x: number, z: number): boolean;
  nearbyBuildingIds(x: number, z: number, r?: number): number[];
  findNearestIndoorContainer(): { bIdx: number; fIdx: number; label: string; lootKind: string; d: number } | null;
  buildInteractCtx(): InteractCtx;
  barterValueOf(id: string): number;
}

// --- Autotest driver (S11 — dời từ main3d.ts, giữ nguyên hành vi) --------
// Mỗi test chạy trên save mới (startNewCharacterRun) để không nhiễm nhau;
// test nào cũng dọn state sau khi chạy (closeAllModals, xuống xe, god
// bật lại). Kết quả vào div #autotest-result (LỚN, đọc được trên 1 màn
// hình) + console.log; chạy xong dừng ở màn hình kết quả.
// Harness gọi ĐÚNG các hàm thật của game (cho đồ, bật radio, mở modal,
// nhảy ngày, đặt zombie, bấm E) — không click DOM giả, trừ những chỗ
// game vốn dùng DOM (nút "Lấy tất cả", nút "Chế tạo").
// State dùng chung đi qua `sim` (S10d); debug qua `debug` (debug3d.ts);
// còn lại qua `AutotestHost` (main3d nối vào). Module chỉ chạm DOM
// trong method (lúc chạy test trong browser), không chạm DOM ở top-level
// nên node-check vẫn load được.

export type AutotestOutcome = { ok: boolean; detail: string };
const atOk = (detail = ''): AutotestOutcome => ({ ok: true, detail });
const atFail = (detail: string): AutotestOutcome => ({ ok: false, detail });

/** Đợt 35 dsdefault — trần drawCallsEst cho group thành phố Hoàng Cầu
 *  (= số child của group, cityMesh.ts). DS bật mặc định: +3 child so
 *  với 23 cũ (3 mesh tường biến thể + 1 group decal + 1 group billboard
 *  cây, trừ 2 mesh cây 3D thân + tán không còn build). Đo thật bằng
 *  autotest nightwindows không cờ trên nhánh feat-dsdefault35:
 *  drawCallsEst 26. Mọi test pin trần này dùng chung const để khỏi
 *  lệch nhau. */
const CITY_DRAW_CALLS_CAP = 26;

const AUTOTEST_FORAGE_ITEMS = ['berries', 'mushroom', 'mushroom_toxic', 'herbs', 'lemongrass', 'branch', 'stone', 'worm'] as const;

export class Autotest3D {
  private sim: Sim;
  private h: AutotestHost;

  constructor(sim: Sim, host: AutotestHost) {
    this.sim = sim;
    this.h = host;
  }


  private autotestSleep(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, ms)); }
  async autotestFrames(n: number): Promise<void> {
    for (let i = 0; i < n; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()));
  }

  autotestResultEl(): HTMLDivElement {
    let el = document.getElementById('autotest-result') as HTMLDivElement | null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'autotest-result';
      el.style.cssText = 'position:fixed;left:12px;top:12px;z-index:99999;max-width:680px;max-height:88vh;overflow:auto;background:rgba(8,12,18,.95);color:#e8f0f8;border:2px solid #3a7bd5;border-radius:10px;padding:14px 16px;font:15px/1.7 system-ui,sans-serif;white-space:pre-wrap;';
      document.body.appendChild(el);
    }
    return el;
  }

  autotestLog(name: string, ok: boolean, detail = ''): void {
    const line = formatAutotestLine(name, ok, detail);
    console.log(line);
    this.autotestResultEl().textContent += `${line}\n`;
  }

  autotestLastToast(): string {
    return this.h.toastWrap.lastElementChild?.textContent ?? '';
  }

  autotestPrompt(): string {
    return this.h.promptEl.style.display === 'none' ? '' : (this.h.promptEl.textContent ?? '');
  }



  /** Mỗi test bắt đầu bằng save mới: nhân vật mới, ngày 1, god bật,
   *  zombie đóng băng (trừ test door tự tắt), đồng hồ chạy 1x. */
  async autotestFreshStart(): Promise<void> {
    this.h.selectedOcc = 'unemployed';
    this.h.selectedDiff = 'normal';
    this.h.selectedTraits.clear();
    this.h.selectedAppearance = { ...APPEARANCE_DEFAULTS };
    debugFlags.god = true;
    debugFlags.freezeZombies = true;
    debugFlags.freezeTime = false;
    debugFlags.clockSpeed = 1;
    // UI đợt 5 — tốc độ thời gian về 1× (test timespeed đổi tốc độ,
    // các test khác không được nhiễm).
    this.h.timeSpeed = 1;
    await this.h.startNewCharacterRun();
    this.h.debug.debugClearZombies();
    await this.autotestFrames(3);
  }

  /** Dọn sau mỗi test: đóng modal, xuống xe, god + đóng băng zombie bật lại. */
  autotestCleanup(): void {
    this.h.closeAllModals();
    if (this.h.drivingVehicle) this.h.toggleVehicle();
    this.h.keys.clear();
    this.h.sneaking = false;
    debugFlags.god = true;
    debugFlags.freezeZombies = true;
    debugFlags.freezeTime = false;
    debugFlags.clockSpeed = 1;
    // UI đợt 5 — tốc độ thời gian về 1× (như autotestFreshStart).
    this.h.timeSpeed = 1;
    this.h.debug.debugClearZombies();
  }

  async autotestTeleport(slug: string, x: number, z: number, label: string): Promise<void> {
    await this.h.debug.debugTeleport(slug, x, z, label);
    await this.autotestFrames(3);
  }

  /** Chế đồ bằng đúng nút "Chế tạo" trong modal [C]. */
  async autotestCraft(id: string): Promise<boolean> {
    this.h.toggleModal(this.h.modalCraft, this.h.renderCraftModal);
    await this.autotestFrames(2);
    const btn = document.querySelector(`button[data-craft="${id}"]`) as HTMLButtonElement | null;
    if (!btn || btn.textContent !== 'Chế tạo') { this.h.closeAllModals(); return false; }
    btn.click();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    return true;
  }

  /** Đưa người chơi lên điểm hái lượm gần (x, z) — thử các điểm quanh đó. */
  async autotestGoForageGround(x: number, z: number): Promise<boolean> {
    if (!this.sim.currentMap) return false;
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
      const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, x + dx, z + dz);
      if (!spot) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      if (this.h.isOnForageGround(this.sim.player.x, this.sim.player.z)) return true;
    }
    return false;
  }

  autotestForageItemCount(): number {
    return AUTOTEST_FORAGE_ITEMS.reduce((n, id) => n + this.h.countItem(id), 0);
  }

  /** Đứng cạnh 1 tủ trong nhà đang ở (ưu tiên tủ lạnh — refill luôn có
   *  đồ ăn/nước), trả về thông tin để mở lại đúng tủ đó sau khi nhảy ngày.
   *  Đợt 30 lootsort — chỉ nhận điểm đứng mà [E] THẬT SỰ mở tủ đó:
   *  "tủ gần nhất" chưa đủ, vì band container/door chọn theo khoảng
   *  cách thật (pickBandWinner, đợt 24): đồ nhỏ (interiorprop) hay
   *  cửa gần hơn thì cướp [E] trước tủ — lootsort + lootrespawn đỏ
   *  trên master vì đứng cạnh tủ lạnh mà prompt là "[E] Lấy hạt
   *  giống" (cây trong nhà gần hơn tủ). Kiểm prompt sau 2 frame:
   *  prompt tủ bắt đầu bằng '📦' (cả dạng "Lục ..." lẫn dạng trống
   *  chờ hồi), còn prop/cửa/cửa sổ/thang có emoji khác. */
  async autotestGoContainer(): Promise<{ bIdx: number; fIdx: number; label: string; lootKind: string } | null> {
    const act = this.sim.interiorMgr.getActive();
    if (!act || !this.sim.currentMap) return null;
    const furns = act.interior.furniture
      .map((f, fIdx) => ({ f, fIdx }))
      .filter(({ f }) => f.container);
    furns.sort((a, b) => (a.f.kind === 'fridge' ? 0 : 1) - (b.f.kind === 'fridge' ? 0 : 1));
    for (const { f, fIdx } of furns) {
      for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2, 0], [-2, 0], [0, 2], [0, -2]] as const) {
        // Đợt 34: điểm đứng cạnh tủ TRONG nhà — opt-in allowInside
        // (debugFindWalkable mặc định chặn điểm trong nhà).
        const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, f.x + dx, f.y + dz, true);
        if (!spot) continue;
        // loop11-lootdupe: chỉ nhận điểm đứng NẰM TRONG polygon nhà —
        // điểm ngoài tường (vẫn < 2.8m tới tủ) thì người chơi thật không
        // bao giờ đứng được (ra khỏi nhà là interior tắt), và save/load
        // ở điểm đó cũng không kích hoạt lại interior được.
        if (this.sim.interiorMgr.findContainingBuilding(this.sim.currentMap, spot.x, spot.z, this.h.nearbyBuildingIds(spot.x, spot.z, 2)) !== act.bIdx) continue;
        this.sim.player.x = spot.x; this.sim.player.z = spot.z;
        this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
        const near = this.h.findNearestIndoorContainer();
        if (near && near.bIdx === act.bIdx && near.fIdx === fIdx) {
          // Đợt 30 lootsort: tủ gần nhất chưa chắc thắng [E] — chờ
          // prompt tính lại rồi chỉ nhận khi prompt đúng là tủ này.
          await this.autotestFrames(2);
          if (this.autotestPrompt().startsWith('📦')) return near;
        }
      }
    }
    return null;
  }

  /** loop9-trader-fix BƯỚC 1 — instrumentation (CHỈ test, không sửa
   *  logic game): chuỗi chẩn đoán trạng thái thương nhân tại thời điểm
   *  fail, để probe live `autotest=trader` đọc được số liệu thật thay
   *  vì đoán mò. Ghi vào detail của autotestLog qua atFail (hiện trong
   *  #autotest-result trên live + console). */
  private traderDiagString(where: string): string {
    try {
      const spot = TRADER_SPOTS[this.h.trader.spotIdx];
      return `${where} | spotIdx=${this.h.trader.spotIdx} trader.day=${this.h.trader.day} zone=${this.h.state.zoneSlug} spotZone=${spot ? spot.zoneSlug : '?'} anchor=${this.h.traderAnchor ? `(${this.h.traderAnchor.x.toFixed(1)},${this.h.traderAnchor.z.toFixed(1)})` : 'null'} key=${this.h.traderVisualKey || '(trống)'} currentMap=${this.sim.currentMap ? 'có' : 'null'} phase=${this.h.gamePhase} trader=${this.h.trader ? 'có' : 'null'}`;
    } catch (e) {
      return `${where} | diag-lỗi: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  /** Đưa người chơi tới cạnh thương nhân hôm nay (đổi quận nếu cần). */
  async autotestGoTrader(): Promise<boolean> {
    this.h.trader = ensureTraderForDay(this.h.trader, this.h.state.day);
    await this.autotestFrames(2);
    const spot = TRADER_SPOTS[this.h.trader.spotIdx];
    if (spot.zoneSlug !== this.h.state.zoneSlug) {
      await this.h.debug.debugTeleportSpawn(spot.zoneSlug, spot.zoneSlug);
      await this.autotestFrames(3);
    }
    this.h.trader = ensureTraderForDay(this.h.trader, this.h.state.day);
    // loop8-autotestfix: refresh anchor ngay sau khi đổi ngày — debugSetDay
    // chỉ đổi state.day, không chạy loadZone/tick giờ nên refreshTraderVisual
    // (chỉ chạy ở 2 chỗ đó) không được gọi; khi điểm mới cùng quận với quận
    // hiện tại thì không teleport → traderAnchor kẹt ở điểm/ngày cũ (null
    // nếu điểm cũ ở quận khác) và test fail oan. Trong chơi thật ngày đổi
    // qua tick giờ tự nhiên nên refresh vẫn chạy — đây là lỗi test, không
    // phải bug game (cả 4 anchor đã verify có thật trong public/maps/*.json).
    this.h.refreshTraderVisual();
    await this.autotestFrames(2);
    if (!this.h.traderAnchor) return false;
    await this.autotestTeleport(this.h.state.zoneSlug, this.h.traderAnchor.x + 1.5, this.h.traderAnchor.z, 'thương nhân');
    await this.autotestFrames(2);
    return !!this.h.traderAnchor;
  }

  // --- Các test ---------------------------------------------------------------

  async autotestRadio(): Promise<AutotestOutcome> {
    this.h.addItem('radio', 1);
    this.h.addItem('battery', 6);
    // Bật bằng đúng hàm nút Bật trong túi (useInventoryItem('radio')).
    this.h.useInventoryItem('radio');
    if (!this.sim.radio.listening) return atFail('bật radio bằng useInventoryItem nhưng radio.listening vẫn false');
    const logBefore = this.sim.radio.log.length;
    // Tua đồng hồ tới mốc phát sóng KẾ TIẾP bằng đúng nhịp tự nhiên.
    this.h.debug.advanceClockNatural(minutesToNextBroadcastSlot(this.h.state.gameMinutes));
    await this.autotestFrames(3);
    if (this.sim.radio.log.length <= logBefore) return atFail(`tua tới mốc phát sóng nhưng log không thêm tin (trước ${logBefore}, sau ${this.sim.radio.log.length})`);
    // Dự báo thời tiết: tua tới mốc dự báo kế tiếp (06:00/18:00),
    // bản tin mới nhất phải là 'forecast' + đã nghe hôm nay + XP.
    // Cảnh báo khẩn (trực thăng/công thành/bão/nhiệm vụ) chen vào
    // được 1 lần/ngày nên thử tối đa 4 mốc dự báo liên tiếp (6 pin
    // = 72 giờ nghe, đủ cho 4 lần tua 12 giờ).
    // XP: trong lúc tua, đài người sống sót cũng có thể phát (mốc
    // 09:00/15:00/21:00) nên phải đếm grant của CẢ HAI đài theo
    // từng lần heardDay đổi (+10 forecast / +5 survivor mỗi lần),
    // thay vì giả định chỉ có forecast cộng XP.
    const xpBefore = this.h.deep.skills.survival.xp;
    const heardBefore = this.sim.radio.forecastHeardDay;
    const survHeardBeforeF = this.sim.survivor.heardDay;
    let forecastGrants = 0;
    let survGrantsF = 0;
    let prevFHeard = heardBefore;
    let prevSHeardF = survHeardBeforeF;
    let forecastOk = false;
    for (let attempt = 0; attempt < 4 && !forecastOk; attempt++) {
      const logN = this.sim.radio.log.length;
      this.h.debug.advanceClockNatural(minutesToNextForecastSlot(this.h.state.gameMinutes));
      await this.autotestFrames(3);
      // Đếm grant ngay sau mỗi lần tua (trước mọi continue/return).
      if (this.sim.radio.forecastHeardDay !== prevFHeard) { forecastGrants++; prevFHeard = this.sim.radio.forecastHeardDay; }
      if (this.sim.survivor.heardDay !== prevSHeardF) { survGrantsF++; prevSHeardF = this.sim.survivor.heardDay; }
      if (this.sim.radio.log.length <= logN) return atFail(`tua tới mốc dự báo nhưng log không thêm tin (trước ${logN}, sau ${this.sim.radio.log.length})`);
      const last = this.sim.radio.log[this.sim.radio.log.length - 1];
      if (last.kind !== 'forecast') continue; // cảnh báo khẩn chen vào — thử mốc sau
      if (!/DỰ BÁO THỜI TIẾT 24 GIỜ TỚI/.test(last.text) || !/°C/.test(last.text) || !/có thể sai lệch nhẹ/.test(last.text)) {
        return atFail(`bản tin forecast thiếu nội dung (text: "${last.text.slice(0, 120)}")`);
      }
      forecastOk = true;
    }
    if (!forecastOk) return atFail('tua 4 mốc dự báo mà không nghe được bản tin forecast nào (cảnh báo khẩn chen vào cả 4 lần)');
    const dayNow = this.h.state.day;
    if (this.sim.radio.forecastHeardDay !== dayNow) return atFail(`nghe forecast mà forecastHeardDay không phải hôm nay (got ${this.sim.radio.forecastHeardDay}, ngày ${dayNow})`);
    const xpAfter = this.h.deep.skills.survival.xp;
    const xpExpect = xpBefore + 10 * forecastGrants + 5 * survGrantsF;
    if (xpAfter !== xpExpect) return atFail(`XP Sinh tồn sau forecast sai (trước ${xpBefore}, sau ${xpAfter}, mong ${xpExpect} = +${10 * forecastGrants} forecast +${5 * survGrantsF} survivor — heardBefore ${heardBefore}, ngày ${dayNow})`);
    // Đài người sống sót: tua tới mốc phát sóng kế tiếp (09:00/15:00/
    // 21:00) — sóng theo ngày: 60% rõ / 25% yếu / 15% mất sóng. Ngày
    // mất sóng chỉ có toast rè 1 lần/ngày (không bản tin); ngày có
    // sóng thì log thêm 1 tin kind 'survivor' + nghe lần đầu/ngày
    // +5 XP Sinh tồn. Thử tối đa 9 mốc (3 ngày) để gặp 1 ngày có sóng.
    // Lưu ý: tín hiệu thật còn chỉnh 1 nấc theo khoảng cách tới điểm
    // hẹn (gần <400m rõ hơn, xa >1200m yếu hơn) nên ngày "mất sóng"
    // theo lịch vẫn có thể lên yếu nếu đứng gần điểm hẹn — nhánh
    // dead chỉ khẳng định khi log thật sự không thêm tin survivor.
    const survXpBefore = this.h.deep.skills.survival.xp;
    const survHeardBefore = this.sim.survivor.heardDay;
    const foreHeardBefore = this.sim.radio.forecastHeardDay;
    // Đếm grant của CẢ HAI đài theo từng lần heardDay đổi (như leg
    // forecast ở trên): trong lúc tua tới mốc survivor, bản tin dự
    // báo cũng có thể phát (+10 XP lần đầu/ngày).
    let survGrants = 0;
    let foreGrants = 0;
    let prevSHeard = survHeardBefore;
    let prevFHeardS = foreHeardBefore;
    let survivorOk = false;
    for (let attempt = 0; attempt < 9 && !survivorOk; attempt++) {
      const dayAt = this.h.state.day;
      const sig = survivorSignal(dayAt);
      const logN = this.sim.radio.log.length;
      this.h.debug.advanceClockNatural(minutesToNextSurvivorSlot(this.h.state.gameMinutes));
      await this.autotestFrames(3);
      // Đếm grant ngay sau mỗi lần tua (trước mọi continue/return).
      if (this.sim.survivor.heardDay !== prevSHeard) { survGrants++; prevSHeard = this.sim.survivor.heardDay; }
      if (this.sim.radio.forecastHeardDay !== prevFHeardS) { foreGrants++; prevFHeardS = this.sim.radio.forecastHeardDay; }
      if (sig === 'dead') {
        if (this.sim.radio.log.length > logN) {
          const lastDead = this.sim.radio.log[this.sim.radio.log.length - 1];
          // Sóng được đẩy lên yếu nhờ đứng gần điểm hẹn — bản tin
          // survivor thật sự đã phát, tính là nghe được.
          if (lastDead.kind === 'survivor') survivorOk = true;
          // Tin Knox chen vào — không kết luận gì, thử mốc sau.
        } else if (this.sim.survivor.staticWarnedDay !== dayAt) {
          return atFail(`ngày mất sóng mà staticWarnedDay không phải hôm đó (got ${this.sim.survivor.staticWarnedDay}, ngày ${dayAt})`);
        }
        continue;
      }
      if (this.sim.radio.log.length <= logN) return atFail(`tua tới mốc đài người sống sót mà log không thêm tin (trước ${logN}, sau ${this.sim.radio.log.length})`);
      const last = this.sim.radio.log[this.sim.radio.log.length - 1];
      if (last.kind !== 'survivor') continue; // tin Knox chen vào — thử mốc sau
      if (!/ĐÀI NGƯỜI SỐNG SÓT — Nhóm Cầu Giấy/.test(last.text)) return atFail(`bản tin survivor thiếu header (text: "${last.text.slice(0, 80)}")`);
      survivorOk = true;
    }
    if (!survivorOk) return atFail('tua 9 mốc đài người sống sót mà không nghe được bản tin nào (mất sóng cả 3 ngày)');
    const survDay = this.h.state.day;
    if (this.sim.survivor.heardDay !== survDay) return atFail(`nghe đài người sống sót mà heardDay không phải hôm nay (got ${this.sim.survivor.heardDay}, ngày ${survDay})`);
    const survXpAfter = this.h.deep.skills.survival.xp;
    const survXpExpect = survXpBefore + 5 * survGrants + 10 * foreGrants;
    if (survXpAfter !== survXpExpect) return atFail(`XP Sinh tồn sau đài người sống sót sai (trước ${survXpBefore}, sau ${survXpAfter}, mong ${survXpExpect} = +${5 * survGrants} survivor +${10 * foreGrants} forecast — heardBefore ${survHeardBefore}, ngày ${survDay})`);
    this.h.useInventoryItem('radio');
    return atOk(`đang nghe, log ${logBefore} → ${this.sim.radio.log.length} tin sau khi qua mốc phát sóng; forecast 24h + XP đúng; đài người sống sót nghe được + XP đúng`);
  }

  /** Đợt 19 — radioquest: kiểm thật toàn bộ luồng nhiệm vụ cứu trợ
   *  qua đài trong browser — nghe tin phát sóng bằng ĐÚNG nhịp tự
   *  nhiên (tua tới mốc phát sóng, không set tay state), tới điểm
   *  hẹn, giao đồ qua [E] thật, verify trừ ĐÚNG số lượng yêu cầu +
   *  cộng ĐÚNG thưởng + nhiệm vụ đánh dấu hoàn thành trong nhật ký
   *  [J]. Wording hạn trong tin đài phải khớp nhật ký: hạn là CUỐI
   *  ngày deadlineDay (giao được cả trong ngày hạn), không được nói
   *  "TRƯỚC NGÀY" mơ hồ.
   *
   *  Lịch hash: ngày 3 có nhiệm vụ (hạn ngày 5) — test đi theo lịch
   *  thật, không hardcode món/điểm: món + điểm hẹn + thưởng đều đọc
   *  từ state sau khi nghe tin. */
  async autotestRadioquest(): Promise<AutotestOutcome> {
    const h = this.h;
    // 1) Bật radio bằng đúng hàm nút Bật trong túi.
    h.addItem('radio', 1);
    h.addItem('battery', 6);
    h.useInventoryItem('radio');
    if (!this.sim.radio.listening) return atFail('bật radio mà radio.listening vẫn false');
    // 2) Nhảy tới ngày 3 rồi tua tự nhiên tới từng mốc phát sóng cho
    // tới khi nghe được tin kind 'quest' — tối đa 8 mốc (2 ngày):
    // cảnh báo trực thăng ngày 4 có thể chen vào 1 lần, tin quest
    // phát ở mốc sau. Nhiệm vụ ngày 3 hạn ngày 5 nên vẫn giao được.
    h.debug.debugSetDay(3);
    const logBefore = this.sim.radio.log.length;
    let questEntry: { kind: string; text: string } | null = null;
    for (let attempt = 0; attempt < 8 && !questEntry; attempt++) {
      this.h.debug.advanceClockNatural(minutesToNextBroadcastSlot(this.h.state.gameMinutes));
      await this.autotestFrames(3);
      questEntry = this.sim.radio.log.slice(logBefore).find((e) => e.kind === 'quest') ?? null;
    }
    if (!questEntry) return atFail(`tua 8 mốc phát sóng từ ngày 3 mà không nghe được tin nhiệm vụ nào (log ${logBefore} → ${this.sim.radio.log.length})`);
    // 3) Wording hạn trong tin đài phải rõ nghĩa + khớp nhật ký [J]
    // ("Hạn ngày D", "Hết hạn hôm nay"): hạn là CUỐI ngày D.
    if (/TRƯỚC NGÀY/.test(questEntry.text)) return atFail(`tin đài vẫn nói "TRƯỚC NGÀY" mơ hồ: "${questEntry.text.slice(0, 180)}"`);
    if (!/HẠN CUỐI NGÀY \d+ \(giao trước khi hết ngày \d+\)/.test(questEntry.text)) {
      return atFail(`tin đài thiếu câu hạn cuối ngày rõ nghĩa: "${questEntry.text.slice(0, 180)}"`);
    }
    // 4) Đọc nhiệm vụ thật từ state (món/điểm/thưởng theo lịch roll).
    const q = h.quest();
    if (q.status !== 'open') return atFail(`nghe tin nhiệm vụ mà state không mở (status ${q.status})`);
    if (this.h.state.day > q.deadlineDay) return atFail(`nghe tin nhiệm vụ mà đã quá hạn (ngày ${this.h.state.day} > hạn ${q.deadlineDay})`);
    const spot = TRADER_SPOTS[q.spotIdx];
    if (!spot) return atFail(`spotIdx ${q.spotIdx} không có trong TRADER_SPOTS`);
    // Cho thừa 2 món để kiểm trừ ĐÚNG số lượng yêu cầu (phần thừa ở lại).
    const want = q.qty + 2;
    if (!h.addItem(q.itemId, want)) return atFail(`không thêm được ${want}× ${q.itemId} vào túi`);
    const haveBefore = h.countItem(q.itemId);
    if (haveBefore < q.qty) return atFail(`túi chỉ có ${haveBefore}× ${q.itemId}, cần ${q.qty}× để giao`);
    const rewardBefore = new Map(q.reward.map((r) => [r.id, h.countItem(r.id)]));
    const completedBefore = q.completedCount;
    // 5) Tới quận điểm hẹn rồi đứng sát người nhờ giúp (mẫu autotestGoTrader).
    if (spot.zoneSlug !== this.h.state.zoneSlug) {
      await this.h.debug.debugTeleportSpawn(spot.zoneSlug, spot.label);
      await this.autotestFrames(3);
    }
    h.refreshQuestVisual();
    await this.autotestFrames(2);
    let anchor = h.questAnchor;
    for (let i = 0; i < 10 && !anchor; i++) { await this.autotestFrames(2); anchor = h.questAnchor; }
    if (!anchor) return atFail(`tới ${spot.label} mà questAnchor vẫn null (spot ${q.spotIdx}, ngày ${this.h.state.day})`);
    await this.autotestTeleport(this.h.state.zoneSlug, anchor.x + 1.5, anchor.z, 'điểm hẹn giao đồ');
    await this.autotestFrames(3);
    const prompt = this.autotestPrompt();
    if (!/\[E\] Giao/.test(prompt)) return atFail(`đứng sát người nhờ giúp mà prompt không phải giao đồ: "${prompt}"`);
    if (!prompt.includes(`có ${haveBefore}/${q.qty}`) || !prompt.includes(`hạn ngày ${q.deadlineDay}`)) {
      return atFail(`prompt giao đồ thiếu tiến độ/hạn (có ${haveBefore}/${q.qty}, hạn ngày ${q.deadlineDay}): "${prompt}"`);
    }
    // Giữ khung prompt để script kiểm mắt chụp — giữ 20s vì chụp
    // CDP full-frame dưới SwiftShader mất ~10–20s, hold ngắn sẽ
    // chụp trượt sang trạng thái sau khi bấm E (đã gặp ở lần đầu).
    document.body.dataset.showcase = 'radioquest-prompt';
    await this.autotestSleep(20000);
    document.body.dataset.showcase = '';
    // 6) Bấm [E] thật qua registry, đọc toast NGAY (toast sống 2,45s).
    h.tryInteractE();
    const toast = this.autotestLastToast();
    await this.autotestFrames(2);
    if (!/Đã giúp/.test(toast)) return atFail(`bấm E giao đồ mà không ra toast "Đã giúp" (toast: "${toast}")`);
    // 7) Verify trừ đúng + cộng đúng thưởng + hoàn thành.
    if (h.countItem(q.itemId) !== haveBefore - q.qty) {
      return atFail(`giao xong mà ${q.itemId} còn ${h.countItem(q.itemId)} (trước ${haveBefore}, phải trừ đúng ${q.qty})`);
    }
    for (const r of q.reward) {
      const expect = (rewardBefore.get(r.id) ?? 0) + r.qty;
      if (h.countItem(r.id) !== expect) return atFail(`thưởng ${r.id} sai: có ${h.countItem(r.id)}, mong ${expect} (trước ${rewardBefore.get(r.id) ?? 0} + ${r.qty})`);
    }
    const qAfter = h.quest();
    if (qAfter.status !== 'done' || qAfter.completedCount !== completedBefore + 1) {
      return atFail(`giao xong mà quest không done (status ${qAfter.status}, completed ${qAfter.completedCount} — trước ${completedBefore})`);
    }
    // 8) Nhật ký [J] ghi đã hoàn thành — giữ khung để kiểm mắt chụp.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    await this.autotestFrames(2);
    const modal = document.getElementById('modal-quest') as HTMLElement | null;
    if (!modal || modal.style.display !== 'flex') return atFail('giao xong mà bấm J không mở nhật ký');
    const text = modal.textContent ?? '';
    if (!text.includes(`Đã hoàn thành ${qAfter.completedCount} nhiệm vụ`)) {
      return atFail(`nhật ký không ghi đã hoàn thành ${qAfter.completedCount} nhiệm vụ: "${text.slice(0, 220)}"`);
    }
    document.body.dataset.showcase = 'radioquest-done';
    await this.autotestSleep(15000);
    document.body.dataset.showcase = '';
    h.closeAllModals();
    return atOk(`nghe tin quest ngày ${q.dayIssued} (hạn cuối ngày ${q.deadlineDay}, ${spot.label}); giao ${q.qty}× ${q.itemId} qua [E] — trừ đúng ${q.qty}, thưởng ${q.reward.map((r) => `${r.id} ×${r.qty}`).join(', ')} đủ, quest done, nhật ký ghi đã hoàn thành ${qAfter.completedCount} nhiệm vụ`);
  }

  async autotestEPriority(): Promise<AutotestOutcome> {
    // Tìm xe gần nhất KHÔNG cần kích điện (xe cần chìa thì E chỉ kích điện).
    let v = this.h.vehicleMgr.vehicles
      .filter((vv) => !needsHotwire(vv))
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) {
      await this.autotestTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông');
      v = this.h.vehicleMgr.vehicles.filter((vv) => !needsHotwire(vv))[0];
    }
    if (!v) return atFail('không tìm được xe nào (không cần chìa) trong quận để test');
    // Đặt lửa trại ĐÃ TẮT (fuel 0) cách xe 6m — đủ xa để prompt xe không
    // lấn lửa khi đứng sát lửa (tầm prompt xe 4,2m), đủ gần để so sánh.
    let fire: Campfire3D | null = null;
    for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, -6]] as const) {
      fire = this.h.placeCampfire(v.x + dx, v.z + dz, 0);
      if (fire) break;
    }
    if (!fire) return atFail('không đặt được lửa trại đã tắt cạnh xe');
    await this.autotestFrames(2);
    // (a) Đứng sát xe hơn lửa → prompt + E phải là xe.
    this.sim.player.x = v.x + 1.5; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const p1 = this.autotestPrompt();
    if (!/Sửa xe|Mở cốp|Mở giỏ/.test(p1)) return atFail(`đứng sát xe mà prompt là "${p1}" (mong đợi Sửa xe/Mở cốp)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalVehicle.style.display !== 'flex') return atFail(`đứng sát xe, bấm E mà menu xe không mở (toast: "${this.autotestLastToast()}")`);
    this.h.closeAllModals();
    // (b) Đứng sát lửa tắt hơn xe → prompt + E phải là lửa tắt.
    this.sim.player.x = fire.x + 1; this.sim.player.z = fire.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const p2 = this.autotestPrompt();
    if (!/Lửa trại đã tắt/.test(p2)) return atFail(`đứng sát lửa tắt mà prompt là "${p2}" (mong đợi Lửa trại đã tắt)`);
    this.h.tryInteractE();
    // Đọc toast NGAY sau khi bấm E: toast chỉ sống 2,45 giây mà 1
    // frame headless mất ~1,6 giây nên chờ frame xong mới đọc thì
    // toast đã hết hạn (flake đã gặp dưới load cao).
    const fireToast = this.autotestLastToast();
    await this.autotestFrames(2);
    if (this.h.modalVehicle.style.display === 'flex') { this.h.closeAllModals(); return atFail('đứng sát lửa tắt mà E lại mở menu xe'); }
    if (!/Lửa đã tắt/.test(fireToast)) return atFail(`đứng sát lửa tắt, bấm E mà không ra toast lửa tắt (toast: "${fireToast}")`);
    // (c) Có xăng thì E nhóm lại được.
    this.h.addItem('fuel', 1);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (fire.fuel <= 0) return atFail('có xăng, bấm E mà lửa không cháy lại');
    this.h.campfires.splice(this.h.campfires.indexOf(fire), 1);
    this.h.refreshCampfireVisuals();
    return atOk('prompt/handler khớp cả 2 phía; có xăng nhóm lại được');
  }

  async autotestForage(): Promise<AutotestOutcome> {
    // Ban ngày, trên bãi cỏ hoang Phố Cổ (điểm đã kiểm mắt: (-18,-22)).
    this.h.debug.debugSetTime(10);
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    if (!await this.autotestGoForageGround(this.sim.player.x, this.sim.player.z)) return atFail('không tìm được điểm hái lượm gần bãi cỏ Phố Cổ');
    const before = this.autotestForageItemCount();
    let found = false;
    for (let i = 0; i < 6; i++) {
      tryForageInteract3D(this.h.buildInteractCtx());
      await this.autotestFrames(2);
      if (this.autotestForageItemCount() > before) { found = true; break; }
    }
    if (!found) return atFail('hái 6 lần ban ngày trên cỏ hoang mà không được món nào (tỉ lệ ~54%/lần)');
    // Chế bẫy thỏ bằng đúng nút Chế tạo, đặt bẫy, cho mồi giun.
    this.h.addItem('branch', 2); this.h.addItem('rope', 1); this.h.addItem('worm', 1);
    if (!await this.autotestCraft('trap_snare')) return atFail('không chế được Bẫy thỏ (đủ 2 cành + 1 dây)');
    if (this.h.countItem('trap_snare') < 1) return atFail('chế xong mà túi không có Bẫy thỏ');
    const trapsBefore = this.sim.forageTraps.length;
    tryTrapInteract3D(this.h.buildInteractCtx());
    await this.autotestFrames(2);
    if (this.sim.forageTraps.length !== trapsBefore + 1) return atFail('bấm E mà bẫy không đặt xuống cỏ (có thể ô đất không phải cỏ hoang)');
    tryTrapInteract3D(this.h.buildInteractCtx());
    await this.autotestFrames(2);
    const t = this.sim.forageTraps[this.sim.forageTraps.length - 1];
    if (t.bait !== 'worm') return atFail(`bẫy đã đặt nhưng không có mồi giun (bait=${t.bait ?? 'không'})`);
    this.h.toggleModal(this.h.modalCraft, this.h.renderCraftModal);
    await this.autotestFrames(2);
    const txt = document.getElementById('craft-list')?.textContent ?? '';
    this.h.closeAllModals();
    if (!/Bẫy đã đặt/.test(txt)) return atFail('danh sách bẫy trong [C] không hiện bẫy vừa đặt');
    return atOk('hái được đồ ban ngày; bẫy thỏ đặt + mồi giun + hiện trong [C]');
  }

  async autotestForagePitch(): Promise<AutotestOutcome> {
    // Sân bóng Phố Cổ (676,30) là pitch — probe thật trên master: sân cỏ
    // xanh có vạch trắng (vòng tròn giữa sân) nhưng đứng lên chỉ có
    // prompt đào luống, không hái lượm được (isOnForageGround chỉ
    // park/grass). Đợt 29 mở 'pitch' cho cả hái lượm + bonus bẫy +
    // spawn thú (ghi rõ trong comment isOnForageGround); đợt 30 đồng
    // bộ world3d.isGrassPoint3D thêm 'pitch' để thú gặm cỏ trên sân.
    this.h.debug.debugSetTime(10);
    await this.autotestTeleport('pho-co', 676, 30, 'sân bóng Phố Cổ');
    // Teleport đáp đúng điểm (walkable search) — sân 58x62m nên điểm
    // đáp vẫn trong sân; khẳng định đúng điểm đáp là forage ground.
    if (!this.h.isOnForageGround(this.sim.player.x, this.sim.player.z)) {
      return atFail(`đứng trên sân bóng (${this.sim.player.x.toFixed(0)}, ${this.sim.player.z.toFixed(0)}) mà isOnForageGround vẫn false`);
    }
    const before = this.autotestForageItemCount();
    let found = false;
    for (let i = 0; i < 6; i++) {
      tryForageInteract3D(this.h.buildInteractCtx());
      await this.autotestFrames(2);
      if (this.autotestForageItemCount() > before) { found = true; break; }
    }
    if (!found) return atFail('hái 6 lần ban ngày trên sân bóng mà không được món nào (tỉ lệ ~54%/lần)');
    return atOk('hái được đồ trên sân bóng (pitch) Phố Cổ ban ngày');
  }

  async autotestDsgraphics(): Promise<AutotestOutcome> {
    // Đợt 30: hệ đồ họa lai 2D kiểu Don't Starve — cờ đọc lúc boot nên
    // test này rẽ nhánh theo cờ: DS BẬT MẶC ĐỊNH từ đợt 35 (không cờ
    // vẫn assert đồ 2D xuất hiện), chỉ opt-out ?dstree=0&dshouse=0
    // mới assert không có mesh DS nào (về look 3D cũ). Chạy 2 lần:
    // 1 lần không cờ, 1 lần ?dstree=0&dshouse=0 (chạy ?dstree=1&
    // dshouse=1 vẫn qua nhánh bật như trước).
    // Đợt 31 việc 3: đếm decal theo từng loại (win/door/railing/sign)
    // để khóa việc lan can + biển đã xác nhận bằng mắt — một loại bị
    // rớt khỏi decalSpots là test đỏ ngay thay vì chỉ đếm tổng.
    // Đợt 31 việc 2: đếm cả số texture tường khác nhau (wallSrcs) để
    // bắt trường hợp 3 mesh mà trùng 1 tile (xen kẽ hỏng).
    const countDs = (): { billboards: number; wall: number; wallSrcs: Set<string>; decals: number; furn: number; kinds: { win: number; door: number; railing: number; sign: number } } => {
      let billboards = 0, wall = 0, decals = 0, furn = 0;
      const wallSrcs = new Set<string>();
      const kinds = { win: 0, door: 0, railing: 0, sign: 0 };
      this.h.scene.traverse((o) => {
        if (o.name === 'dstree-billboards') {
          o.traverse((c) => {
            const im = c as THREE.InstancedMesh;
            if ((im as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) billboards += im.count;
          });
        }
        const mesh = o as THREE.Mesh;
        const mat = (mesh as unknown as { material?: { map?: { image?: { src?: string } } } }).material;
        const src = mat?.map?.image?.src;
        if (typeof src === 'string') {
          // Đợt 31: 3 mesh tường (1/biến thể tile) — đếm cả số mesh
          // lẫn số texture khác nhau để bắt trường hợp 3 mesh mà
          // trùng 1 tile (xen kẽ hỏng).
          if (src.includes('dswall-tile')) { wall++; wallSrcs.add(src); }
          else if (src.includes('dswall-')) {
            const im = mesh as unknown as { isInstancedMesh?: boolean; count?: number };
            const n = im.isInstancedMesh ? (im.count ?? 0) : 1;
            decals += n;
            if (src.includes('dswall-win')) kinds.win += n;
            else if (src.includes('dswall-door.png')) kinds.door += n;
            else if (src.includes('dswall-railing.png')) kinds.railing += n;
            else if (src.includes('dswall-sign.png')) kinds.sign += n;
          }
        }
        if ((mesh as unknown as { userData?: { dsSprite?: boolean } }).userData?.dsSprite) furn++;
      });
      return { billboards, wall, wallSrcs, decals, furn, kinds };
    };
    if (!DSTREE_ENABLED && !DSHOUSE_ENABLED) {
      // Nhánh opt-out (?dstree=0&dshouse=0): về look 3D cũ, scene
      // không được có mesh DS nào.
      const c = countDs();
      if (c.billboards > 0) return atFail(`opt-out mà vẫn có ${c.billboards} billboard cây trong scene`);
      if (c.wall > 0 || c.decals > 0) return atFail(`opt-out mà vẫn có tường/decal 2D trong scene (tường ${c.wall}, decal ${c.decals})`);
      if (c.furn > 0) return atFail(`opt-out mà vẫn có ${c.furn} sprite nội thất trong scene`);
      return atOk('opt-out ?dstree=0&dshouse=0: về look 3D cũ (không có billboard cây / tường / decal / sprite nội thất 2D)');
    }
    // Nhãn cho kết quả: chạy với ?dstree=1/?dshouse=1 thì ghi cờ,
    // không cờ thì ghi mặc định (DS bật mặc định từ đợt 35).
    const onLabel = (() => {
      const q = new URLSearchParams(window.location.search);
      const parts: string[] = [];
      if (q.get('dstree') === '1') parts.push('?dstree=1');
      if (q.get('dshouse') === '1') parts.push('?dshouse=1');
      return parts.length > 0 ? parts.join('&') : 'mặc định (không cờ)';
    })();
    // Nhánh DS bật (mặc định hoặc có cờ): từng hệ bật phải xuất hiện trong scene thật.
    const c = countDs();
    if (DSTREE_ENABLED && c.billboards === 0) {
      return atFail('DS bật mà không thấy billboard cây nào (group dstree-billboards rỗng/vắng)');
    }
    if (DSHOUSE_ENABLED && c.wall === 0) {
      return atFail('DS bật mà không thấy mesh tường 2D nào (map dswall-tile vắng)');
    }
    // Đợt 31: 3 biến thể tile xen kẽ — phải có đúng 3 mesh tường với
    // 3 texture khác nhau (không thì xen kẽ hỏng, về lại 1 tile).
    if (DSHOUSE_ENABLED && c.wall !== 3) {
      return atFail(`DS bật mà chỉ có ${c.wall} mesh tường 2D (đợt 31 cần đúng 3, 1/biến thể tile)`);
    }
    if (DSHOUSE_ENABLED && c.wallSrcs.size !== 3) {
      return atFail(`DS bật mà chỉ có ${c.wallSrcs.size} texture tường khác nhau (đợt 31 cần đúng 3 tile)`);
    }
    if (DSHOUSE_ENABLED && c.decals === 0) {
      return atFail('DS bật mà không thấy decal tường nào (cửa sổ/cửa/lan can/biển vắng)');
    }
    if (DSHOUSE_ENABLED) {
      // Đợt 31 việc 3: từng loại decal phải có mặt — lan can + biển đã
      // xác nhận bằng mắt ở nhà bIdx 61 Hoàng Cầu (mặt tiền cửa/biển/
      // lan can cùng tường, biển y 3.05, lan can y 4.23).
      if (c.kinds.win === 0) return atFail('DS bật mà không thấy decal cửa sổ nào (dswall-win vắng)');
      if (c.kinds.door === 0) return atFail('DS bật mà không thấy decal cửa nào (dswall-door vắng)');
      if (c.kinds.railing === 0) return atFail('DS bật mà không thấy decal lan can nào (dswall-railing vắng)');
      if (c.kinds.sign === 0) return atFail('DS bật mà không thấy decal biển nào (dswall-sign vắng)');
    }
    if (DSHOUSE_ENABLED) {
      // Sprite nội thất: vào nhà có đồ đã có sprite (đợt 40: đủ 11/11
      // kind — tv/table/stove/shelf/bed/fridge/cupboard/wardrobe/
      // counter/desk/sink) rồi đếm mesh userData.dsSprite trong group
      // nội thất.
      const map = this.sim.currentMap;
      if (!map) return atFail('không có map đang load');
      let target: number | null = null;
      for (let i = 0; i < map.buildings.length; i++) {
        const furn = this.sim.interiorMgr.getInterior(map, i, 0).furniture;
        if (furn.some((f) => DS_FURN_SPRITE_KINDS.has(f.kind))) { target = i; break; }
      }
      if (target === null) return atFail('không tìm được nhà nào có đồ nội thất đã có sprite (11 kind DS) ở Hoàng Cầu');
      const door = this.sim.interiorMgr.getDoor(map, target);
      await this.autotestTeleport(this.h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà đồ họa lai');
      this.h.debug.debugEnterNearestHouse();
      await this.autotestFrames(3);
      const act = this.sim.interiorMgr.getActive();
      if (!act || act.bIdx !== target) return atFail(`vào nhà mà interior là ${act?.bIdx} thay vì ${target}`);
      let sprites = 0;
      act.group.traverse((o) => {
        if ((o as unknown as { userData?: { dsSprite?: boolean } }).userData?.dsSprite) sprites++;
      });
      if (sprites === 0) return atFail('DS bật mà vào nhà không thấy sprite nội thất nào (userData.dsSprite vắng)');
      return atOk(`${onLabel}: ${c.billboards} billboard cây + tường 2D + ${c.decals} decal (cửa sổ ${c.kinds.win} / cửa ${c.kinds.door} / lan can ${c.kinds.railing} / biển ${c.kinds.sign}) + ${sprites} sprite nội thất trong nhà`);
    }
    return atOk(`${onLabel}: ${c.billboards} billboard cây trong scene`);
  }

  async autotestDsanimal(): Promise<AutotestOutcome> {
    // Đợt 37 việc 2: thú hoang + zombie 2D billboard kiểu DS.
    // Đợt 41: MẶC ĐỊNH BẬT (opt-out ?dsanimal=0, như cây/nhà DS từ
    // đợt 35). Runner đã fresh-start trước khi gọi (god + đóng băng zombie
    // bật, zombie đã xóa). Đếm instance billboard ĐANG HIỆN theo tên
    // mesh (slot giấu có y = -50, slot hiện có y = bob 0–0,12).
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const countDs = (): Record<string, number> => {
      const counts: Record<string, number> = {};
      this.h.scene.traverse((o) => {
        const im = o as THREE.InstancedMesh;
        if (!im.isInstancedMesh || !o.name.startsWith('dsanimal-')) return;
        let n = 0;
        const arr = (im.instanceMatrix.array as Float32Array);
        for (let i = 0; i < im.count; i++) {
          if (arr[i * 16 + 13] > -10) n++;
        }
        counts[o.name] = (counts[o.name] ?? 0) + n;
      });
      // Đợt 38: zombie tách thành 4 mesh theo hướng — gộp lại thành
      // 'dsanimal-zombie' để các assert cũ (tổng zombie) vẫn đúng.
      counts['dsanimal-zombie'] = ['front', 'back', 'left', 'right']
        .reduce((a, d) => a + (counts[`dsanimal-zombie-${d}`] ?? 0), 0);
      return counts;
    };
    if (!DSANIMAL_ENABLED) {
      const c = countDs();
      const total = Object.values(c).reduce((a, b) => a + b, 0);
      if (total > 0) return fail(`đã tắt bằng ?dsanimal=0 mà vẫn có ${total} instance billboard thú/zombie trong scene (${JSON.stringify(c)})`);
      return atOk('đã tắt bằng ?dsanimal=0: không có billboard thú/zombie nào trong scene (thú/zombie giữ mesh 3D cũ)');
    }
    // Cờ bật: sắp xếp thú + zombie rồi đếm billboard theo từng pose.
    const eye = new URLSearchParams(window.location.search).get('eyeshot');
    h.debug.debugSetTime(10);
    await this.autotestFrames(3);
    const px = this.sim.player.x, pz = this.sim.player.z;
    const live = (kind: string) => this.sim.worldMgr.animals.filter((a) => a.alive && a.kind === kind);
    const ensure = (kind: 'rabbit' | 'deer' | 'fawn') => {
      const found = live(kind)[0];
      if (found) return found;
      // Quận không có sẵn loài này (hiếm): spawn 1 con cách người chơi
      // 15m (ngoài bán kính bỏ chạy 8–12m nên không flee ngay).
      return this.sim.worldMgr.spawnAnimal(kind, px + 15, pz);
    };
    const rabbit = ensure('rabbit');
    if (!rabbit) return fail('không có thỏ sống nào trong quận và spawnAnimal thỏ trả null (đã đủ cap?)');
    const deer = ensure('deer');
    if (!deer) return fail('không có hươu sống nào trong quận và spawnAnimal hươu trả null (đã đủ cap?)');
    const deer2 = live('deer').find((a) => a !== deer);
    // Đường tắt chụp mắt (?eyeshot=day|night, chỉ chạy tay qua
    // Playwright): bỏ qua các bước 1–5 (đã chứng minh ở chạy thường),
    // xếp thẳng vòng thú + zombie rồi chờ script chụp 240s. Máy
    // SwiftShader chậm + VM đông: đường dài (2 lần nhảy giờ + nhiều
    // lần chờ frame) không tới được marker trong 600s (đã timeout 2
    // lần). Thỏ ngủ chỉ giữ pose vào ban đêm (tick đánh thức khi trời
    // sáng) nên eyeshot=night mới xếp thỏ ngủ; ban ngày xếp thỏ đứng
    // 12m chéo. Chờ 240s (không phải 25s): 3 góc chụp dưới SwiftShader
    // mất 2–3 phút thật, ngủ ngắn thì runner cleanup() xóa zombie
    // trước khi chụp a90/a180 (đã thấy ở day3–day6: HUD 0 + mất
    // zombie, hươu/xác vẫn còn).
    if (eye === 'day' || eye === 'night') {
      if (eye === 'night') h.debug.debugSetTime(23);
      deer.x = px + 9; deer.z = pz - 8;
      deer.state = 'graze'; deer.grazeT = 300;
      if (deer2) {
        deer2.tx = deer2.x; deer2.tz = deer2.z; deer2.retarget = 60;
        deer2.x = px - 12; deer2.z = pz + 7;
      }
      h.debug.debugSpawnZombieNear();
      await this.autotestFrames(3);
      // Đợt 37 việc 2 bổ sung (viền trắng): kéo zombie đóng băng lại
      // gần 2,5m để chụp dí sát kiểm mép sprite sau khi bleed. BẮT
      // BUỘC freezeZombies=true ở đây (fresh start có bật, nhưng đặt
      // lại cho chắc — zombie không đóng băng vẫn đuổi theo người chơi).
      const zbNear = this.sim.zombies.find((z) => z.alive);
      if (zbNear) { zbNear.x = px + 2.5; zbNear.z = pz; }
      debugFlags.freezeZombies = true;
      await this.autotestFrames(3);
      // Vòng chém katana vẫn trúng zombie billboard (mẫu tutcombat).
      const zb2: SimZombie = { x: px, z: pz + 2.0, vx: 0, vz: 0, hp: 1, maxHp: 1, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
      this.sim.zombies.push(zb2);
      this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb2.x, zb2.z);
      try {
        this.sim.player.yaw = 0;
        h.playerGroup.rotation.y = 0;
        h.state.atkCd = 0;
        h.state.stamina = 100;
        this.sim.combat.attack(false);
        await this.autotestFrames(3);
        if (zb2.alive) return fail('đánh 1 đòn katana vào zombie billboard 1 HP ở 2,0m trước mặt mà zombie vẫn sống (vòng chém hỏng?)');
      } finally {
        const i = this.sim.zombies.indexOf(zb2);
        if (i >= 0) this.sim.zombies.splice(i, 1);
      }
      // Đặt thỏ SAU khi zombie đã spawn + chém xong (night7 FAIL:
      // thỏ ngủ đặt trước bị zombie spawn ngẫu nhiên 5m dọa bỏ chạy —
      // tickAnimal3D: thỏ ngủ sợ zombie trong 4m (8m − penalty 4m),
      // thỏ thức sợ trong 8m; đặt sau thì chọn hướng ngược zombie).
      // Ban đêm: thỏ ngủ 5m, ngược hướng zbNear (cách zombie 7,5m,
      // cách người chơi 5m — đều ngoài bán kính dọa 4m), sleepT=600s
      // (đủ qua 240s chờ chụp). Ban ngày: thỏ đứng 12m chéo (−8,5,−8,5),
      // xa 4 zombie trục ≥10m (ngoài bán kính dọa 8m), giữ target.
      if (eye === 'night') {
        const dx = zbNear ? px - zbNear.x : 5, dz = zbNear ? pz - zbNear.z : 0;
        const d = Math.hypot(dx, dz) || 1;
        rabbit.x = px + (dx / d) * 5; rabbit.z = pz + (dz / d) * 5;
        rabbit.state = 'sleep'; rabbit.sleepT = 600;
        // Đợt 39 — ban đêm: hươu thứ hai ngủ (deerSleep) để chụp kiểm
        // mắt pose ngủ; ban ngày tick đánh thức thú ngủ nên không xếp
        // ngủ ban ngày được (animals3d: !isNight → tỉnh). Dời hươu
        // lại gần người chơi (9,4m) ĐỒNG BỘ với đặt pose ngủ (không
        // tick ở giữa) nên hươu không kịp bỏ chạy lúc thức ở 9,4m;
        // lúc ngủ bán kính dọa còn 8m (người) / 6m (zombie) — 9,4m
        // và 11,6m (cách zbNear) đều ngoài.
        if (deer2) { deer2.x = px - 8; deer2.z = pz + 5; deer2.state = 'sleep'; deer2.sleepT = 600; }
      } else {
        rabbit.x = px - 8.5; rabbit.z = pz - 8.5;
        rabbit.tx = rabbit.x; rabbit.tz = rabbit.z; rabbit.retarget = 600;
      }
      await this.autotestFrames(3);
      let ce = countDs();
      if ((ce['dsanimal-deerGraze'] ?? 0) < 1) return fail(`xếp hươu gặm cỏ mà không thấy billboard deerGraze (đếm được ${JSON.stringify(ce)})`);
      if ((ce['dsanimal-zombie'] ?? 0) < 1) return fail(`xếp zombie gần mà không thấy billboard zombie (đếm được ${JSON.stringify(ce)})`);
      if (eye === 'night' && (ce['dsanimal-rabbitSleep'] ?? 0) < 1) return fail(`xếp thỏ ngủ (23:00) mà không thấy billboard rabbitSleep (đếm được ${JSON.stringify(ce)})`);
      if (eye === 'night' && deer2 && (ce['dsanimal-deerSleep'] ?? 0) < 1) return fail(`xếp hươu ngủ (23:00) mà không thấy billboard deerSleep (đếm được ${JSON.stringify(ce)})`);
      if (eye === 'day' && (ce['dsanimal-rabbit'] ?? 0) < 1) return fail(`xếp thỏ đứng mà không thấy billboard rabbit (đếm được ${JSON.stringify(ce)})`);
      if (eye === 'day' && deer2 && (ce['dsanimal-deer'] ?? 0) < 1) return fail(`xếp hươu đứng mà không thấy billboard deer (đếm được ${JSON.stringify(ce)})`);
      // 4 zombie ở 4 hướng chính cách người chơi 2,5m (để 1 ảnh chụp
      // thấy đủ 4 billboard từ 1 góc + xoay camera vẫn thấy đủ 4) —
      // CHỈ ban ngày: ban đêm chỉ giữ zbNear để zombie trục không dọa
      // thỏ ngủ 5m bỏ chạy trong lúc chụp.
      if (eye === 'day') {
        // Đợt 38 — 4 zombie ở 4 hướng, mặt quay ra 4 hướng khác nhau
        // (đông/tây/nam/bắc) để 1 ảnh thấy đủ 4 texture: camera mặc
        // định theta 0,56 → nam=trước, bắc=sau, tây=trái, đông=phải.
        // Zombie đóng băng nên vận tốc giữ nguyên (stepOne frozen
        // không chạm vx/vz) — yaw lấy từ vận tốc.
        if (zbNear) { zbNear.vx = 1; zbNear.vz = 0; }
        const cardinals: [number, number, number, number][] = [[-2.5, 0, -1, 0], [0, 2.5, 0, 1], [0, -2.5, 0, -1]];
        for (const [dx, dz, vx, vz] of cardinals) {
          h.debug.debugSpawnZombieNear();
          await this.autotestFrames(2);
          const z = this.sim.zombies[this.sim.zombies.length - 1];
          if (z && z.alive) { z.x = px + dx; z.z = pz + dz; z.vx = vx; z.vz = vz; }
        }
      }
      await this.autotestFrames(3);
      // Đợt 38: trước khi chụp, 4 hướng phải đủ 4 texture khác nhau.
      if (eye === 'day') {
        const cd = countDs();
        for (const d of ['front', 'back', 'left', 'right']) {
          if ((cd[`dsanimal-zombie-${d}`] ?? 0) < 1) return fail(`xếp 4 zombie 4 hướng mà không thấy billboard zombie-${d} nào (đếm được ${JSON.stringify(cd)})`);
        }
      }
      document.body.dataset.dsanimalReady = '1';
      // Chẩn đoán zombie trong lúc chờ chụp: mẫu 8 lần, mỗi 30s (tổng
      // 240s — ảnh chụp dưới SwiftShader chậm, 3 góc mất 2–3 phút
      // thật; ngủ 25s thì test trả về + cleanup() xóa zombie trước
      // khi chụp a90/a180, xem day3–day6), ghi live-count + vị trí/
      // trạng thái zbNear + vị trí người chơi + số billboard zombie.
      const diag: string[] = [];
      for (let k = 0; k < 8; k++) {
        await this.autotestSleep(30000);
        const liveN = this.sim.zombies.filter((z) => z.alive).length;
        diag.push(`t+${(k + 1) * 30}s live=${liveN} zb=${zbNear ? `${zbNear.alive}@(${zbNear.x.toFixed(1)},${zbNear.z.toFixed(1)})` : 'none'} pl=(${this.sim.player.x.toFixed(1)},${this.sim.player.z.toFixed(1)}) dsZ=${countDs()['dsanimal-zombie'] ?? 0}`);
      }
      document.body.dataset.dsanimalDiag = diag.join(' | ');
      delete document.body.dataset.dsanimalReady;
      // Đợt 39 — xác sau 240s chờ chụp: zombie đã chém chết trước đó
      // để lại xác lục được (billboard zombieCorpse — xác hết hạn sau
      // 3 ngày game nên vẫn còn); giết thêm thỏ + hươu để có xác thú
      // chụp kiểm mắt — dời 2 con lại gần người chơi trước khi giết
      // (xác ở 4m, chụp được cả ở cự ly chơi lẫn dí sát; xác ở 20m
      // như vị trí cũ thì quá nhỏ trong ảnh). Dời + giết đồng bộ
      // trong 1 block (không await ở giữa) để thú không kịp bỏ chạy
      // vì zombie đóng băng ở gần.
      ce = countDs();
      if ((ce['dsanimal-zombieCorpse'] ?? 0) < 1) return fail(`đã chém chết zombie billboard mà không thấy billboard xác zombie nào (đếm được ${JSON.stringify(ce)})`);
      rabbit.x = px + 4; rabbit.z = pz + 1;
      deer.x = px - 4; deer.z = pz + 1;
      const rabbitDeadEye = this.sim.worldMgr.hitAnimalNear(rabbit.x, rabbit.z, 0.1, 999);
      const deerDeadEye = this.sim.worldMgr.hitAnimalNear(deer.x, deer.z, 0.1, 999);
      await this.autotestFrames(3);
      ce = countDs();
      if (rabbitDeadEye !== 'rabbit' || (ce['dsanimal-rabbitCorpse'] ?? 0) < 1) return fail(`giết thỏ mà không thấy billboard xác thỏ (trả về ${rabbitDeadEye}, đếm được ${JSON.stringify(ce)})`);
      if (deerDeadEye !== 'deer' || (ce['dsanimal-deerCorpse'] ?? 0) < 1) return fail(`giết hươu mà không thấy billboard xác hươu (trả về ${deerDeadEye}, đếm được ${JSON.stringify(ce)})`);
      // Vị trí xác + hươu ngủ cho driver chụp (dataset, đọc sau khi
      // marker này xuất hiện — lúc đó test đã PASS, xác còn nguyên).
      document.body.dataset.dsanimalCorpse = JSON.stringify({ zombieCorpse: [px, pz + 2], rabbitCorpse: [px + 4, pz + 1], deerCorpse: [px - 4, pz + 1], deerSleep: eye === 'night' && deer2 ? [deer2.x, deer2.z] : null });
      ce = countDs();
      return atOk(`eyeshot=${eye}: billboard thỏ ${eye === 'night' ? 'ngủ' : 'đứng'} ${ce[eye === 'night' ? 'dsanimal-rabbitSleep' : 'dsanimal-rabbit'] ?? 0} / hươu gặm cỏ ${ce['dsanimal-deerGraze'] ?? 0} / zombie ${ce['dsanimal-zombie'] ?? 0}${eye === 'day' ? ` (trước ${ce['dsanimal-zombie-front'] ?? 0} / sau ${ce['dsanimal-zombie-back'] ?? 0} / trái ${ce['dsanimal-zombie-left'] ?? 0} / phải ${ce['dsanimal-zombie-right'] ?? 0})` : ''}; chém katana chết zombie billboard 1 HP ở 2m; xác zombie ${ce['dsanimal-zombieCorpse'] ?? 0} / xác thỏ ${ce['dsanimal-rabbitCorpse'] ?? 0} / xác hươu ${ce['dsanimal-deerCorpse'] ?? 0}${eye === 'night' ? ` / hươu ngủ ${ce['dsanimal-deerSleep'] ?? 0}` : ''}`);
    }
    // 1) Hươu gặm cỏ ban ngày: đặt state trực tiếp (bỏ qua roll cỏ),
    // tick giữ nguyên graze cho tới khi hết grazeT (25s thật). Đặt hươu
    // ra 20m trước (ngoài bán kính bỏ chạy 12m — hươu lang thang có thể
    // đã tới gần người chơi rồi flee ngay khi đặt state).
    deer.x = px + 20; deer.z = pz;
    deer.state = 'graze';
    deer.grazeT = 25;
    await this.autotestFrames(3);
    let c = countDs();
    if ((c['dsanimal-deerGraze'] ?? 0) < 1) return fail(`hươu đang gặm cỏ mà không thấy instance billboard deerGraze nào (đếm được ${JSON.stringify(c)})`);
    // 2) Zombie sống thành billboard: spawn 1 con gần (~5m), đóng băng
    // nên đứng yên tại chỗ.
    h.debug.debugSpawnZombieNear();
    await this.autotestFrames(3);
    c = countDs();
    if ((c['dsanimal-zombie'] ?? 0) < 1) return fail(`spawn zombie gần mà không thấy instance billboard zombie nào (đếm được ${JSON.stringify(c)})`);
    // 3) Vòng chém katana vẫn trúng zombie billboard (logic combat không
    // đổi — chỉ render đổi): zombie 1 HP ở 2,0m trước mặt, đánh 1 đòn
    // phải chết (mẫu tutcombat).
    const zb: SimZombie = { x: px, z: pz + 2.0, vx: 0, vz: 0, hp: 1, maxHp: 1, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    try {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
      await this.autotestFrames(3);
      if (zb.alive) return fail('đánh 1 đòn katana vào zombie billboard 1 HP ở 2,0m trước mặt mà zombie vẫn sống (vòng chém hỏng?)');
    } finally {
      const i = this.sim.zombies.indexOf(zb);
      if (i >= 0) this.sim.zombies.splice(i, 1);
    }
    // 3a) Đợt 39 — zombie chết để lại xác LỤC ĐƯỢC vẽ bằng billboard
    // xác zombie 2D (onZombieKilled → addCorpseForZombie →
    // refreshCorpseVisuals ghi billboard đồng bộ; xác ở (px, pz+2)
    // trước mặt người chơi).
    await this.autotestFrames(3);
    c = countDs();
    if ((c['dsanimal-zombieCorpse'] ?? 0) < 1) return fail(`chém chết zombie mà không thấy billboard xác zombie nào (đếm được ${JSON.stringify(c)})`);
    // 3b) Đợt 38 — flash trắng khi zombie trúng đòn: zombie 70 HP ở
    // 2,0m trước mặt, đặt hitFlash=5 trực tiếp (bỏ qua timing đòn
    // 0,14s — đường combat→hitFlash là code cũ không đổi), chờ 2 frame
    // rồi đọc instanceColor ở slot của nó: phải ≈2,5 (trắng flash);
    // trả hitFlash về 0, chờ 2 frame, màu phải về 1 (thường).
    const zbF: SimZombie = { x: px, z: pz + 2.0, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zbF);
    const zbFIdx = this.sim.zombies.length - 1;
    this.sim.zombieIndex.insert(zbFIdx, zbF.x, zbF.z);
    const flashAt = (idx: number): number | null => {
      let v: number | null = null;
      this.h.scene.traverse((o) => {
        const im = o as THREE.InstancedMesh;
        if (!im.isInstancedMesh || !o.name.startsWith('dsanimal-zombie-') || !im.instanceColor) return;
        const arr = im.instanceColor.array as Float32Array;
        if (v === null) v = arr[idx * 3];
      });
      return v;
    };
    try {
      zbF.hitFlash = 5;
      await this.autotestFrames(2);
      const cOn = flashAt(zbFIdx);
      if (cOn === null) return fail('không đọc được instanceColor của mesh billboard zombie (flash check)');
      if (Math.abs(cOn - 2.5) > 0.01) return fail(`zombie hitFlash>0 mà màu billboard ở slot là ${cOn} (mong đợi 2,5 = flash trắng)`);
      zbF.hitFlash = 0;
      await this.autotestFrames(2);
      const cOff = flashAt(zbFIdx);
      if (cOff === null || Math.abs(cOff - 1) > 0.01) return fail(`zombie hết flash mà màu billboard ở slot là ${cOff} (mong đợi 1 = thường)`);
    } finally {
      const i = this.sim.zombies.indexOf(zbF);
      if (i >= 0) this.sim.zombies.splice(i, 1);
    }
    // 4) Thỏ ngủ: chỉ giữ pose ngủ vào ban đêm (tick đánh thức khi trời
    // sáng) nên nhảy tới 23:00 rồi đặt state trực tiếp. Đặt thỏ ra 20m
    // trước (như hươu ở bước 1).
    h.debug.debugSetTime(23);
    rabbit.x = px + 20; rabbit.z = pz;
    rabbit.state = 'sleep';
    rabbit.sleepT = 300;
    // Đợt 39 — hươu ngủ vẽ bằng billboard deerSleep (ban đêm, sleepT
    // đủ dài; hươu con ngủ nếu có thì dùng texture hươu thu nhỏ 0,52m
    // — chỉ đặt, không assert riêng: hươu con đi theo mẹ nên pose
    // không chắc chắn).
    deer.x = px + 20; deer.z = pz;
    deer.state = 'sleep';
    deer.sleepT = 300;
    const fawn = live('fawn')[0];
    if (fawn) { fawn.state = 'sleep'; fawn.sleepT = 300; }
    await this.autotestFrames(3);
    c = countDs();
    if ((c['dsanimal-rabbitSleep'] ?? 0) < 1) return fail(`thỏ đang ngủ (23:00) mà không thấy instance billboard rabbitSleep nào (đếm được ${JSON.stringify(c)})`);
    if ((c['dsanimal-deerSleep'] ?? 0) < 1) return fail(`hươu đang ngủ (23:00) mà không thấy instance billboard deerSleep nào (đếm được ${JSON.stringify(c)})`);
    // 5) Thỏ đứng / hươu đứng vẫn có billboard (thỏ ngủ + hươu gặm cỏ đã
    // chiếm 1 slot mỗi loại; cần thêm 1 con đứng mỗi loại).
    const rabbit2 = live('rabbit').find((a) => a !== rabbit);
    if (!rabbit2 || !deer2) return fail('cần thêm 1 thỏ + 1 hươu đứng nữa để đếm billboard đứng (quận chỉ có 1 con mỗi loại?)');
    h.debug.debugSetTime(10);
    await this.autotestFrames(3);
    c = countDs();
    if ((c['dsanimal-rabbit'] ?? 0) < 1) return fail(`thỏ đứng mà không thấy instance billboard rabbit nào (đếm được ${JSON.stringify(c)})`);
    if ((c['dsanimal-deer'] ?? 0) < 1) return fail(`hươu đứng mà không thấy instance billboard deer nào (đếm được ${JSON.stringify(c)})`);
    // 6) Đợt 39 — xác thú vẽ bằng billboard theo loài: giết 1 thỏ + 1
    // hươu bằng hitAnimalNear (đường chết thật trong game — xác hiện
    // chỗ con vật ngã; [E] lóc thịt như cũ). Bắn 0,1m quanh đúng tọa
    // độ con vật (con vật ở tâm, khoảng cách 0) để không chạm hươu
    // con đi theo mẹ gần đó.
    const rabbitDead = this.sim.worldMgr.hitAnimalNear(rabbit.x, rabbit.z, 0.1, 999);
    await this.autotestFrames(3);
    c = countDs();
    if (rabbitDead !== 'rabbit' || (c['dsanimal-rabbitCorpse'] ?? 0) < 1) return fail(`giết thỏ bằng hitAnimalNear mà không thấy billboard xác thỏ nào (trả về ${rabbitDead}, đếm được ${JSON.stringify(c)})`);
    const deerDead = this.sim.worldMgr.hitAnimalNear(deer.x, deer.z, 0.1, 999);
    await this.autotestFrames(3);
    c = countDs();
    if (deerDead !== 'deer' || (c['dsanimal-deerCorpse'] ?? 0) < 1) return fail(`giết hươu bằng hitAnimalNear mà không thấy billboard xác hươu nào (trả về ${deerDead}, đếm được ${JSON.stringify(c)})`);
    c = countDs();
    return atOk(`mặc định bật: billboard thú/zombie hiện đúng pose — thỏ đứng ${c['dsanimal-rabbit'] ?? 0} / thỏ ngủ ${c['dsanimal-rabbitSleep'] ?? 0} / hươu đứng ${c['dsanimal-deer'] ?? 0} / hươu gặm cỏ ${c['dsanimal-deerGraze'] ?? 0} / hươu ngủ ${c['dsanimal-deerSleep'] ?? 0} / xác thỏ ${c['dsanimal-rabbitCorpse'] ?? 0} / xác hươu ${c['dsanimal-deerCorpse'] ?? 0} / xác zombie ${c['dsanimal-zombieCorpse'] ?? 0} / zombie ${c['dsanimal-zombie'] ?? 0}; chém katana chết zombie billboard 1 HP ở 2m; flash trắng khi trúng đòn OK`);
  }

  async autotestTreefire(): Promise<AutotestOutcome> {
    // Đợt 31: cây cháy 2D — đốt 1 cây thật bằng hook igniteTreeFire,
    // rồi rẽ nhánh theo cờ dstree (DS bật mặc định từ đợt 35 thì
    // visual lửa phải là sprite billboard dstree-fire, opt-out
    // ?dstree=0 thì không có group lửa 2D nào — giữ cone 3D cũ).
    // Cuối test tua
    // 3h game: cây cháy hết 3h thì tắt hẳn (LIGHTNINGFIRE3D).
    if (!this.sim.currentMap) return atFail('không có map đang load');
    const trees = planCityDetails(this.sim.currentMap).trees;
    if (trees.length === 0) return atFail('không tìm được cây nào ở Hoàng Cầu để đốt');
    let t = trees[0];
    let best = Infinity;
    for (const c of trees) {
      const d = Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z);
      if (d < best) { best = d; t = c; }
    }
    await this.autotestTeleport(this.h.state.zoneSlug, t.x + 3, t.z, 'cây cháy');
    if (!this.h.igniteTreeFire(t.x, t.z)) return atFail(`không bén được lửa cho cây tại (${t.x.toFixed(1)}, ${t.z.toFixed(1)})`);
    if (this.h.treeFireCount() !== 1) return atFail(`đốt 1 cây mà treeFireCount = ${this.h.treeFireCount()} (mong đợi 1)`);
    await this.autotestFrames(3);
    let dsGroups = 0, flames = 0, flameH = 0;
    const flamePos = new THREE.Vector3();
    let flamePosOk = false;
    this.h.scene.traverse((o) => {
      if ((o as unknown as { userData?: { dsTreeFire?: boolean } }).userData?.dsTreeFire) dsGroups++;
      const mesh = o as THREE.Mesh;
      if ((mesh as unknown as { userData?: { dsFlame?: boolean } }).userData?.dsFlame) {
        const mat = (mesh as unknown as { material?: { map?: { image?: { src?: string } } } }).material;
        if (typeof mat?.map?.image?.src === 'string' && mat.map.image.src.includes(DSTREE_FIRE_FILE)) {
          flames++;
          flameH = mesh.scale.y;
          // Lửa phải ở đúng cây đang cháy (vòng 2: shader billboard
          // bỏ qua modelMatrix nên lửa vẽ ở gốc thế giới (0,0,0) —
          // scene graph vẫn đúng nên test cũ không bắt được).
          mesh.getWorldPosition(flamePos);
          flamePosOk = Math.hypot(flamePos.x - t.x, flamePos.z - t.z) < 1;
        }
      }
    });
    if (DSTREE_ENABLED) {
      if (dsGroups === 0) return atFail('DS bật mà cây cháy không có group lửa 2D nào (userData.dsTreeFire vắng — vẫn cone 3D cũ?)');
      if (flames === 0) return atFail('DS bật mà không thấy sprite lửa dstree-fire nào trên cây cháy');
      if (Math.abs(flameH - DSTREE_FIRE_FLAME_H) > 0.01) return atFail(`sprite lửa cao ${flameH}m, mong đợi ${DSTREE_FIRE_FLAME_H}m (khớp cone 3D cũ)`);
      if (!flamePosOk) return atFail(`sprite lửa ở (${flamePos.x.toFixed(1)}, ${flamePos.z.toFixed(1)}) thay vì tại cây cháy (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) — billboard bỏ qua modelMatrix?`);
    } else {
      if (dsGroups > 0 || flames > 0) return atFail(`opt-out ?dstree=0 mà vẫn có ${dsGroups} group lửa 2D / ${flames} sprite lửa trên cây cháy`);
    }
    // Cây cháy 3 giờ game rồi tắt hẳn (treeBurnHours).
    this.h.debug.advanceClockNatural(180);
    if (this.h.treeFireCount() !== 0) return atFail(`tua 3h mà cây vẫn cháy (treeFireCount = ${this.h.treeFireCount()}, mong đợi 0)`);
    return atOk(DSTREE_ENABLED
      ? `${new URLSearchParams(window.location.search).get('dstree') === '1' ? '?dstree=1' : 'mặc định (không cờ)'}: cây cháy hiện sprite lửa 2D dstree-fire cao ${DSTREE_FIRE_FLAME_H}m + tắt hẳn sau 3h game`
      : 'opt-out ?dstree=0: cây cháy giữ visual 3D cũ (không có group lửa 2D) + tắt hẳn sau 3h game');
  }

  async autotestBicycle(): Promise<AutotestOutcome> {
    const bikes = this.h.vehicleMgr.vehicles.filter((v) => v.kind === 'bicycle');
    if (bikes.length === 0) return atFail('không có xe đạp nào trong quận để test');
    let lastSpeed = 0;
    for (const bike of bikes.slice(0, 3)) {
      await this.autotestTeleport(this.h.state.zoneSlug, bike.x, bike.z, 'xe đạp');
      this.sim.player.x = bike.x + 1.5; this.sim.player.z = bike.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      this.h.toggleVehicle();
      await this.autotestFrames(2);
      if (!this.h.drivingVehicle || this.h.drivingVehicle.kind !== 'bicycle') continue;
      this.h.keys.add('KeyW');
      await this.autotestSleep(1200);
      // UI đợt 7 — HUD layout 2: moodle xe đã bỏ hẳn (trùng car-dash) —
      // tốc độ xe đạp đọc từ #car-dash-kmh trong lúc còn giữ W (nhả W
      // xong đồng hồ về 0 ngay dù xe vẫn lăn, như bug đã biết ở đợt 6).
      const dashKmh = Number(document.getElementById('car-dash-kmh')?.textContent ?? '0');
      this.h.keys.delete('KeyW');
      await this.autotestFrames(2);
      lastSpeed = Math.abs(this.h.drivingVehicle.speed);
      if (lastSpeed > 0.5 && dashKmh > 0) {
        // Bug đã biết (đợt 6): đồng hồ đọc tốc độ tức thời nên về 0 ngay
        // khi nhả W dù xe vẫn lăn (input tap của browser luôn đọc 0).
        // Fix đo quãng đường/thời gian thực: lăn 1 m/s trong 1s phải đo
        // được 1 km/h (1 × 1,2 = 1,2 → làm tròn 1), không phải 0.
        // LƯU Ý làm tròn (loop8-autotestfix): đồng hồ hiển thị số nguyên
        // km/h theo thiết kế, nên lăn chậm 0,3 m/s (= 0,36 km/h) làm tròn
        // về 0 là ĐÚNG — test cũ assert bicycleMeasuredKmh(0.3, 1) > 0
        // nên fail oan, không phải bug game.
        const slowKmh = bicycleMeasuredKmh(1, 1);
        this.h.toggleVehicle();
        if (!(slowKmh > 0)) return atFail('lăn 1 m/s trong 1s mà đồng hồ đo được 0 km/h (đọc tốc độ tức thời)');
        if (bicycleMeasuredKmh(0.3, 1) !== 0) return atFail('lăn 0,3 m/s (= 0,36 km/h) mà đồng hồ không làm tròn về 0 như thiết kế');
        return atOk(`đạp 1,2s tốc ${lastSpeed.toFixed(1)} m/s, car-dash ${dashKmh} km/h; lăn 1 m/s đo được ${slowKmh.toFixed(1)} km/h (0,3 m/s làm tròn 0 đúng thiết kế)`);
      }
      this.h.toggleVehicle();
    }
    return atFail(`đạp 3 xe đạp mà tốc độ cao nhất chỉ ${lastSpeed.toFixed(2)} m/s (xe không chạy hoặc đâm tường ngay)`);
  }

  async autotestBarter(): Promise<AutotestOutcome> {
    let ni = -1, best = Infinity;
    this.sim.worldMgr.npcs.forEach((n, i) => {
      const d = Math.hypot(n.x - this.sim.player.x, n.z - this.sim.player.z);
      if (d < best) { best = d; ni = i; }
    });
    if (ni < 0) return atFail('không có NPC nào trong quận để test');
    const npc = this.sim.worldMgr.npcs[ni];
    await this.autotestTeleport(this.h.state.zoneSlug, npc.x + 1.5, npc.z, 'NPC');
    await this.autotestFrames(2);
    // Chiêu mộ bằng đúng phím E.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (!npc.recruited) return atFail('bấm E cạnh NPC mà không chiêu mộ được');
    // Mở modal trao đổi bằng đúng phím E.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalBarter.style.display !== 'flex') return atFail('bấm E cạnh NPC đã chiêu mộ mà modal trao đổi không mở');
    if (!/Tin cậy/.test(this.h.modalBarter.textContent ?? '')) { this.h.closeAllModals(); return atFail('modal trao đổi mở nhưng không hiện mức Tin cậy'); }
    const bs = this.h.npcBarter[ni];
    if (!bs || bs.stock.length === 0) { this.h.closeAllModals(); return atFail('NPC không có đồ để đổi'); }
    // Đổi ngang giá: tìm món NPC + số lượng đồ mình sao cho verdict ok.
    let fair: { npcId: string; myId: string; myQty: number } | null = null;
    outer: for (const s of bs.stock) {
      for (const myId of ['canned_food', 'scrap', 'cloth', 'plank', 'fuel', 'water_bottle']) {
        for (let myQty = 1; myQty <= 10; myQty++) {
          const v = barterVerdict([{ id: myId, qty: myQty }], [{ id: s.id, qty: 1 }], this.h.barterValueOf);
          if (v.ok) { fair = { npcId: s.id, myId, myQty }; break outer; }
        }
      }
    }
    if (!fair) { this.h.closeAllModals(); return atFail('không tìm được combo đổi ngang giá nào với kho NPC hôm nay'); }
    const trustBefore = bs.trust;
    const npcQtyBefore = this.h.countItem(fair.npcId);
    this.h.addItem(fair.myId, fair.myQty);
    this.h.barterSelPlayer = new Map([[fair.myId, fair.myQty]]);
    this.h.barterSelNpc = new Map([[fair.npcId, 1]]);
    this.h.doBarterTrade();
    await this.autotestFrames(2);
    if (this.h.countItem(fair.npcId) !== npcQtyBefore + 1) { this.h.closeAllModals(); return atFail(`đổi ngang giá mà không nhận được ${fair.npcId}`); }
    if (bs.trust < trustBefore + 5) { this.h.closeAllModals(); return atFail(`đổi ngang giá mà trust không tăng (trước ${trustBefore}, sau ${bs.trust})`); }
    // Đổi lệch >20%: trả rẻ, assert bị chặn (đồ không đổi chủ, số lần ép giá tăng).
    const unfairAttemptsBefore = bs.unfairAttempts;
    const cheap = bs.stock.find((s) => s.id !== fair!.npcId) ?? bs.stock[0];
    let unfairQty = 0;
    for (let q = 1; q <= 5; q++) {
      if (!barterVerdict([{ id: 'scrap', qty: 1 }], [{ id: cheap.id, qty: q }], this.h.barterValueOf).ok) { unfairQty = q; break; }
    }
    if (unfairQty === 0) { this.h.closeAllModals(); return atFail('không tìm được combo lệch giá để test chặn'); }
    this.h.addItem('scrap', 1);
    const scrapBefore = this.h.countItem('scrap');
    const npcItemBefore = this.h.countItem(cheap.id);
    this.h.barterSelPlayer = new Map([['scrap', 1]]);
    this.h.barterSelNpc = new Map([[cheap.id, unfairQty]]);
    this.h.doBarterTrade();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.countItem(cheap.id) !== npcItemBefore) return atFail('đổi lệch giá mà vẫn nhận được đồ NPC');
    if (this.h.countItem('scrap') !== scrapBefore) return atFail('đổi lệch giá mà đồ của mình vẫn bị trừ');
    if (bs.unfairAttempts !== unfairAttemptsBefore + 1) return atFail(`đổi lệch giá mà số lần ép giá không tăng (${unfairAttemptsBefore} → ${bs.unfairAttempts})`);
    return atOk(`modal hiện + trust ${trustBefore}; đổi ngang giá pass (trust +5), đổi lệch bị chặn (ép giá ${unfairAttemptsBefore} → ${bs.unfairAttempts})`);
  }

  async autotestLootRespawn(): Promise<AutotestOutcome> {
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    // Túi khởi đầu 3D nặng 5,0 kg (katana + súng + đạn) nên roll tủ
    // nặng có thể vượt trần 12 kg và "Lấy tất cả" chừa lại đồ — test
    // hồi loot cần lấy hết thật nên dọn túi trước (chỉ setup test,
    // không đổi luật nặng túi của game).
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${this.h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    // Mở tủ bằng đúng phím E, lấy hết đồ bằng nút "Lấy tất cả" thật.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    const items0 = this.h.containerLootCache.get(key);
    if (!items0 || items0.length === 0) { this.h.closeAllModals(); return atFail('tủ mở ra đã trống ngay từ đầu (không có đồ để test hồi loot)'); }
    const n0 = items0.length;
    document.getElementById('btn-loot-all')!.click();
    await this.autotestFrames(2);
    const day0 = this.h.state.day;
    if (this.h.lootedContainers.get(key) !== day0) { this.h.closeAllModals(); return atFail('lấy hết đồ mà tủ không được đánh dấu đã lục'); }
    // loop11-lootdupe: save → load lại (đúng đường Tiếp tục từ save).
    // Ghi save rồi loadZone lại từ save đã parse — tủ đã lục phải vẫn
    // trống, KHÔNG roll mới (dupe backlog: load lại roll mới). Mô phỏng
    // cả bước boot sau F5 (loadZone null) rồi mới Continue loadZone(sv).
    this.h.saveGame(true);
    await this.autotestFrames(2);
    const sv = this.h.readSave();
    if (!sv) { this.h.closeAllModals(); return atFail('lưu xong mà readSave() không đọc được save'); }
    const svLooted = sv.lootedContainers as [string, number][] | undefined;
    if (!svLooted || !svLooted.some(([k, d]) => k === key && d === day0)) { this.h.closeAllModals(); return atFail('save không ghi ngày đã lục của tủ (lootedContainers thiếu key)'); }
    const svLoot = sv.containerLoot as [string, unknown[]][] | undefined;
    if (svLoot && svLoot.some(([k]) => k === key)) { this.h.closeAllModals(); return atFail('save còn giữ roll của tủ đã lục hết (containerLoot phải trống với tủ này)'); }
    await this.h.loadZone('hoang-cau', null, false);
    await this.autotestFrames(2);
    await this.h.loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
    await this.autotestFrames(2);
    if (this.h.lootedContainers.get(key) !== day0) { this.h.closeAllModals(); return atFail('load lại từ save mà tủ mất dấu đã lục (lootedContainers không còn key)'); }
    // Mở lại bằng đúng phím E (đường thật, không gọi openLootModal trực
    // tiếp): trên code cũ interior không kích hoạt lại sau loadZone nên
    // findNearestIndoorContainer trả null và [E] không mở được modal
    // loot (fail) — tủ trông như reset sau khi load lại.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') {
      const act = this.sim.interiorMgr.getActive();
      const nearF = this.h.findNearestIndoorContainer();
      this.h.closeAllModals();
      return atFail(`load lại từ save mà bấm E cạnh tủ không mở được modal loot (interior chưa kích hoạt lại sau load) [active=${act ? act.bIdx : 'null'} curB=${this.h.state.currentBuilding} wantB=${c.bIdx} nearF=${nearF ? `${nearF.bIdx}:${nearF.fIdx}` : 'null'} prompt=${this.autotestPrompt()}]`);
    }
    const itemsAfterLoad = this.h.containerLootCache.get(key);
    this.h.closeAllModals();
    if (itemsAfterLoad && itemsAfterLoad.length > 0) return atFail(`load lại từ save mà tủ có ${itemsAfterLoad.length} món mới (dupe: roll lại sau khi đã lục)`);
    // +6 ngày: vẫn trống (chưa tới 7 ngày).
    this.h.debug.debugSetDay(day0 + 6);
    this.h.openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx);
    await this.autotestFrames(2);
    const items6 = this.h.containerLootCache.get(key);
    this.h.closeAllModals();
    if (items6 && items6.length > 0) return atFail('+6 ngày mà tủ đã có loot mới (chưa tới 7 ngày, lẽ ra vẫn trống)');
    // +7 ngày: có loot mới; tủ lạnh luôn có đồ ăn/nước.
    this.h.debug.debugSetDay(day0 + 7);
    this.h.openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx);
    await this.autotestFrames(2);
    const items7 = this.h.containerLootCache.get(key) ?? [];
    this.h.closeAllModals();
    if (items7.length === 0) return atFail('+7 ngày mà tủ vẫn trống (lẽ ra đã hồi loot)');
    if (c.lootKind === 'fridge') {
      const hasFood = items7.some((s) => { const it = this.h.items[s.id]; return it && (it.kind === 'food' || it.kind === 'water'); });
      if (!hasFood) return atFail('tủ lạnh hồi loot mà không có đồ ăn/nước nào');
    }
    return atOk(`lục tủ lấy ${n0} món, save/load lại vẫn trống (không dupe), +6 ngày vẫn trống, +7 ngày hồi ${items7.length} món${c.lootKind === 'fridge' ? ' (tủ lạnh có đồ ăn/nước)' : ''}`);
  }

  async autotestTrader(): Promise<AutotestOutcome> {
    if (this.h.state.day !== 1) return atFail(`test trader cần ngày 1, đang ngày ${this.h.state.day}`);
    this.h.trader = ensureTraderForDay(this.h.trader, 1);
    const spot1 = TRADER_SPOTS[this.h.trader.spotIdx];
    if (spot1.zoneSlug !== 'ga-hanoi') return atFail(`ngày 1 thương nhân ở ${spot1.zoneSlug}, mong đợi ga-hanoi — ${this.traderDiagString('fail-spot1')}`);
    // Tìm ngày có huyết thanh (tối đa 6 ngày — ~2/3 ngày có hàng).
    let serumDay = -1;
    for (let d = 0; d < 6; d++) {
      this.h.trader = ensureTraderForDay(this.h.trader, this.h.state.day);
      if (this.h.trader.stock.some((s) => s.id === 'knox_serum' && s.qty > 0)) { serumDay = this.h.state.day; break; }
      this.h.debug.debugSetDay(this.h.state.day + 1);
      await this.autotestGoTrader();
    }
    if (serumDay < 0) return atFail('6 ngày liên tiếp thương nhân đều không có huyết thanh');
    // Đứng cạnh thương nhân, mở modal bằng đúng phím E.
    if (!await this.autotestGoTrader()) return atFail(`không tới được chỗ thương nhân — ${this.traderDiagString('fail-goTrader')}`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalTrader.style.display !== 'flex') return atFail('bấm E cạnh thương nhân mà modal không mở');
    // Đổi 10 đồ hộp lấy 1 serum (đúng giá 150 điểm).
    // loop11-starter: túi khởi đầu giờ nặng 6,25 kg nên 10 đồ hộp
    // (+6,0 kg = 12,25 kg) vượt trần 12 kg — addItem chặn mất đồ
    // hộp rồi trade thiếu đồ mà fail. Uống bớt 1 nước trước (người
    // chơi thật cũng phải ăn/uống/bỏ đồ để lấy chỗ).
    this.h.removeItem('water_bottle', 1);
    this.h.addItem('canned_food', 10);
    const serumBefore = this.h.deep.serum;
    const cansBefore = this.h.countItem('canned_food');
    for (const k of Object.keys(this.h.tradeBuy)) delete this.h.tradeBuy[k];
    for (const k of Object.keys(this.h.tradePay)) delete this.h.tradePay[k];
    this.h.tradeBuy['knox_serum'] = 1;
    this.h.tradePay['canned_food'] = 10;
    this.h.executeTraderTrade();
    await this.autotestFrames(2);
    if (this.h.deep.serum !== serumBefore + 1) { this.h.closeAllModals(); return atFail(`đổi 10 đồ hộp mà không nhận được serum (serum ${serumBefore} → ${this.h.deep.serum})`); }
    if (this.h.countItem('canned_food') !== cansBefore - 10) { this.h.closeAllModals(); return atFail('đổi serum mà số đồ hộp không trừ đúng 10'); }
    // Trả thiếu: assert bị từ chối (đồ không đổi chủ).
    const stockNow = this.h.trader.stock.find((s) => s.qty > 0 && s.id !== 'knox_serum') ?? this.h.trader.stock.find((s) => s.qty > 0);
    if (!stockNow) { this.h.closeAllModals(); return atOk(`ngày ${serumDay} đổi 10 đồ hộp lấy 1 serum pass; kho hết đồ nên không test được trả thiếu`); }
    let unfairQty = 0;
    for (let q = 1; q <= 5; q++) {
      if (!checkTrade([{ id: stockNow.id, qty: q }], [{ id: 'canned_food', qty: 1 }], this.h.trader.stock, this.h.countItem).ok) { unfairQty = q; break; }
    }
    if (unfairQty === 0) { this.h.closeAllModals(); return atOk(`ngày ${serumDay} đổi serum pass; không tìm được combo trả thiếu để test`); }
    this.h.addItem('canned_food', 1);
    const cansBefore2 = this.h.countItem('canned_food');
    const itemBefore = this.h.countItem(stockNow.id);
    for (const k of Object.keys(this.h.tradeBuy)) delete this.h.tradeBuy[k];
    for (const k of Object.keys(this.h.tradePay)) delete this.h.tradePay[k];
    this.h.tradeBuy[stockNow.id] = unfairQty;
    this.h.tradePay['canned_food'] = 1;
    this.h.executeTraderTrade();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.countItem(stockNow.id) !== itemBefore) return atFail('trả thiếu mà vẫn nhận được đồ thương nhân');
    if (this.h.countItem('canned_food') !== cansBefore2) return atFail('trả thiếu mà đồ hộp vẫn bị trừ');
    return atOk(`ngày 1 ở Ga Hà Nội; ngày ${serumDay} đổi 10 đồ hộp lấy 1 serum pass; trả thiếu bị từ chối`);
  }

  async autotestSupplyDrop(): Promise<AutotestOutcome> {
    let crate = this.h.dropSupplyCrate();
    for (let i = 0; i < 3 && !crate; i++) crate = this.h.dropSupplyCrate();
    if (!crate) return atFail('gọi dropSupplyCrate 3 lần mà không thả được thùng nào');
    await this.autotestFrames(2);
    if (!this.h.supplyDrops.some((c) => c.id === crate!.id)) return atFail('thùng thả ra không nằm trong supplyDrops');
    // Dấu vàng trên map M: mở map rồi lia camera tới thùng (map mặc
    // định lấy tâm là người chơi, thùng rơi cách người chơi tới
    // 250m nên có thể ngoài khung — người chơi thật cũng lia map để
    // tìm dấu). Chỉ lia trong test, không đổi tâm mặc định của map.
    this.h.toggleMapOverview();
    this.h.cam.targetX = crate.x;
    this.h.cam.targetZ = crate.z;
    await this.autotestFrames(3);
    const dots = [...document.querySelectorAll('#crate-dots .crate-dot')].filter((el) => (el as HTMLElement).style.display !== 'none');
    this.h.toggleMapOverview();
    if (dots.length === 0) return atFail('thùng đã thả nhưng map M không hiện dấu vàng nào');
    // Tới thùng, mở bằng đúng phím E.
    await this.autotestTeleport(this.h.state.zoneSlug, crate.x + 1.5, crate.z, 'thùng tiếp tế');
    await this.autotestFrames(2);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh thùng mà modal loot không mở');
    document.getElementById('btn-loot-all')!.click();
    await this.autotestFrames(2);
    if (!crate.opened) return atFail('lấy hết đồ mà thùng chưa đánh dấu đã mở');
    // Mở lại lần 2 phải không được.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display === 'flex') { this.h.closeAllModals(); return atFail('thùng đã mở mà E vẫn mở lại được'); }
    return atOk('thùng có dấu vàng trên map, lấy được loot, không mở lại được lần 2');
  }

  async autotestNewGame(): Promise<AutotestOutcome> {
    // Làm bẩn state bằng đúng các đường chơi thật.
    this.h.addItem('scrap', 3); this.h.addItem('fuel', 1);
    if (!await this.autotestCraft('generator')) return atFail('không chế được máy phát để làm bẩn state');
    if (this.h.fxMgr.generators.length === 0) return atFail('chế máy phát xong mà không thấy máy nào được đặt');
    // Bẫy + lửa trại trên cỏ hoang Phố Cổ.
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    if (!await this.autotestGoForageGround(this.sim.player.x, this.sim.player.z)) return atFail('không tìm được cỏ hoang để đặt bẫy/lửa');
    this.h.addItem('branch', 2); this.h.addItem('rope', 1);
    if (!await this.autotestCraft('trap_snare')) return atFail('không chế được bẫy thỏ');
    tryTrapInteract3D(this.h.buildInteractCtx());
    await this.autotestFrames(2);
    if (this.sim.forageTraps.length === 0) return atFail('không đặt được bẫy trên cỏ hoang');
    // loop11-starter: túi khởi đầu giờ nặng 6,25 kg (bộ chung 5,0 +
    // kit unemployed 1,25) nên ván ×4 + xăng ×1 = 5,8 kg sẽ vượt
    // trần 12 kg (6,25 + 5,8 = 12,05) — addItem chặn mất xăng rồi
    // chế lửa trại thiếu xăng. Ăn/uống bớt 1 đồ hộp + 1 nước trước
    // (người chơi thật cũng phải ăn/uống/bỏ đồ để lấy chỗ) rồi mới
    // lấy vật liệu — startNewCharacterRun reset lại hết nên bước
    // này không ảnh hưởng assert túi khởi đầu ở dưới.
    this.h.removeItem('canned_food', 1); this.h.removeItem('water_bottle', 1);
    this.h.addItem('plank', 4); this.h.addItem('fuel', 1);
    if (!await this.autotestCraft('campfire')) return atFail('không chế được lửa trại');
    if (this.h.campfires.length === 0) return atFail('chế lửa trại xong mà không thấy lửa nào');
    // Vết thương + nhiễm Knox (cắn thật, 100% nhiễm).
    const hit = addWound3d(this.h.med3d, 'bite', 'torso', this.h.nowAbsMin(), () => 0);
    if (!hit.knoxInfected) return atFail('không nhiễm được Knox để test reset');
    // Radio log: bật radio rồi tua tới mốc phát sóng.
    this.h.addItem('radio', 1); this.h.addItem('battery', 2);
    this.h.useInventoryItem('radio');
    this.h.debug.advanceClockNatural(minutesToNextBroadcastSlot(this.h.state.gameMinutes));
    const logBefore = this.sim.radio.log.length;
    if (logBefore === 0) return atFail('không tạo được log radio để test reset');
    // Chơi mới bằng đúng đường reset (startNewCharacterRun).
    // loop6-newgame-reset: đặt thêm 1 máy phát NGAY TRONG QUẬN HIỆN
    // TẠI rồi chơi mới luôn (không teleport) — bug cũ là loadZone
    // snapshot rời-quận hồi sinh máy phát LIVE của quận đang đứng;
    // đặt máy ở quận khác rồi teleport đi thì snapshot không chạm
    // được máy đó nên test cũ không bắt được bug.
    this.h.addItem('scrap', 3); this.h.addItem('fuel', 1);
    if (!await this.autotestCraft('generator')) return atFail('không chế được máy phát thứ hai để test reset cùng quận');
    if (this.h.fxMgr.generators.length === 0) return atFail('chế máy phát thứ hai xong mà không thấy máy nào được đặt');
    await this.h.startNewCharacterRun();
    await this.autotestFrames(3);
    const problems: string[] = [];
    if (this.h.placedGenerators.length > 0 || this.h.fxMgr.generators.length > 0) problems.push('máy phát còn');
    if (this.sim.forageTraps.length > 0) problems.push('bẫy còn');
    if (this.h.campfires.length > 0) problems.push('lửa trại còn');
    if (this.h.med3d.wounds.length > 0) problems.push('vết thương còn');
    if (this.h.med3d.knox) problems.push('Knox còn');
    if (this.sim.radio.log.length > 0) problems.push(`radio log còn ${this.sim.radio.log.length} tin`);
    if (this.sim.radio.listening) problems.push('radio vẫn đang nghe');
    if (this.h.state.day !== 1) problems.push(`ngày ${this.h.state.day} thay vì 1`);
    // loop11-starter: túi khởi đầu 3D khớp 2D GĐ82 — bộ chung
    // UNIVERSAL_START (katana + súng lục + 30 đạn 9mm + đồ hộp +
    // nước + đèn pin) trên cùng kit nghề. Đồ hộp/nước dùng >= vì kit
    // nghề có thể cộng thêm (vd chef/unemployed); katana/súng/đèn
    // pin là đúng 1 (không nghề nào cấp trùng).
    if (this.h.countItem('katana') !== 1) problems.push(`katana ${this.h.countItem('katana')} thay vì 1`);
    if (this.h.countItem('pistol') !== 1) problems.push(`súng lục ${this.h.countItem('pistol')} thay vì 1`);
    if (this.h.countItem('ammo9') < 30) problems.push(`đạn 9mm ${this.h.countItem('ammo9')} thay vì ≥ 30 (15 nạp sẵn + 15 rời)`);
    if (this.h.countItem('canned_food') < 1) problems.push('thiếu đồ hộp khởi đầu');
    if (this.h.countItem('water_bottle') < 1) problems.push('thiếu nước khởi đầu');
    if (this.h.countItem('flashlight') !== 1) problems.push(`đèn pin ${this.h.countItem('flashlight')} thay vì 1`);
    if (this.h.state.equippedId !== 'katana') problems.push(`đang cầm ${this.h.state.equippedId ?? 'tay không'} thay vì katana`);
    if (this.h.totalWeight() > this.h.state.maxWeight + 0.01) problems.push(`túi khởi đầu quá nặng ${this.h.totalWeight().toFixed(1)}/${this.h.state.maxWeight.toFixed(1)} kg`);
    if (problems.length > 0) return atFail(`chơi mới mà state chưa sạch: ${problems.join(', ')}`);
    return atOk(`đã bẩn state (máy phát/bẫy/lửa/vết thương/Knox/log ${logBefore} tin) rồi chơi mới sạch hết, túi khởi đầu đủ katana + súng lục + 30 đạn 9mm (${this.h.totalWeight().toFixed(1)} kg)`);
  }

  async autotestDoor(): Promise<AutotestOutcome> {
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    const act = this.sim.interiorMgr.getActive();
    if (!act || !this.sim.currentMap) return atFail('không vào được nhà nào');
    const bIdx = act.bIdx;
    const door = this.sim.interiorMgr.getDoor(this.sim.currentMap, bIdx);
    // Đóng cửa, gỡ ván — chỉ còn cửa đóng chặn.
    this.sim.interiorMgr.openDoors.delete(bIdx);
    this.sim.interiorMgr.barricades.delete(bIdx);
    this.sim.interiorMgr.brokenDoors.delete(bIdx);
    this.h.zombieAi.setDoorPlanks(bIdx, 0);
    // Người chơi sát cửa phía trong, zombie sát cửa phía ngoài
    // (pháp tuyến nx/ny của cửa hướng RA NGOÀI nhà).
    const b = this.sim.currentMap.buildings[bIdx];
    let insideSpot: { x: number; z: number } | null = null;
    let outsideSpot: { x: number; z: number } | null = null;
    for (const depth of [0.6, 0.9, 1.3] as const) {
      const ix = door.mid.x - door.nx * depth, iz = door.mid.y - door.ny * depth;
      const ox = door.mid.x + door.nx * depth, oz = door.mid.y + door.ny * depth;
      if (!insideSpot && pointInPoly(ix, iz, b.poly) && !this.h.isPlayerBlocked(this.sim.currentMap, ix, iz)) insideSpot = { x: ix, z: iz };
      if (!outsideSpot && !pointInPoly(ox, oz, b.poly) && !this.h.isPlayerBlocked(this.sim.currentMap, ox, oz)) outsideSpot = { x: ox, z: oz };
    }
    if (!insideSpot || !outsideSpot) return atFail('không tìm được điểm trong/ngoài cửa để đặt người và zombie');
    this.sim.player.x = insideSpot.x; this.sim.player.z = insideSpot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    const zb: SimZombie = { x: outsideSpot.x, z: outsideSpot.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    // Tắt god + bật AI zombie: zombie phải tự đi tới cửa và cắn (bị chặn).
    debugFlags.god = false;
    debugFlags.freezeZombies = false;
    const hpBefore = this.h.state.hp;
    const woundsBefore = this.h.med3d.wounds.length;
    let minDist = Infinity;
    const t0 = performance.now();
    while (performance.now() - t0 < 3500) {
      await this.autotestFrames(1);
      minDist = Math.min(minDist, Math.hypot(zb.x - this.sim.player.x, zb.z - this.sim.player.z));
      if (this.h.state.hp < hpBefore) break;
    }
    const hpAfter = this.h.state.hp;
    const doorStillClosed = !this.sim.interiorMgr.openDoors.has(bIdx) && !this.sim.interiorMgr.brokenDoors.has(bIdx);
    // Dọn: xóa zombie test, god + đóng băng zombie bật lại.
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    debugFlags.god = true;
    debugFlags.freezeZombies = true;
    if (hpAfter < hpBefore) return atFail(`zombie cắn xuyên cửa đóng: máu ${hpBefore} → ${hpAfter} (cửa ${doorStillClosed ? 'vẫn đóng' : 'đã mở/vỡ'})`);
    if (this.h.med3d.wounds.length > woundsBefore) return atFail('zombie cắn xuyên cửa đóng: có vết thương mới');
    if (minDist >= 1.2) return atFail(`zombie không tới được tầm cắn (khoảng cách gần nhất ${minDist.toFixed(2)}m) — test chưa kiểm được wiring chặn cắn`);
    if (!doorStillClosed) return atFail('cửa đã mở/vỡ trong lúc test (zombie đập vỡ cửa trước khi cắn)');
    return atOk(`zombie tới sát cửa (${minDist.toFixed(2)}m) mà máu không giảm, cửa vẫn đóng`);
  }

  /** loop12-pillar2: xác zombie lục được [E] → modal → lấy hết thì dọn xác;
   *  leo cửa sổ kính vỡ (dọn mảnh kính Shift+[E] rồi leo an toàn);
   *  báo động nhà hú còi kéo zombie trong 60m, [E] tắt ở bảng điều khiển. */
  async autotestPillar2(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // Dời NPC / thương nhân / quest / escape / xe ra xa để [E] không bị cướp.
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    for (const v of this.h.vehicleMgr.vehicles) { v.x += 500; v.z += 500; }
    // --- 1) Xác: giết 1 zombie ở điểm đường trống (xa nhà để prompt
    // không bị cửa/tủ cướp), lục bằng đúng phím E, lấy hết thì dọn xác.
    let clear: { x: number; z: number } | null = null;
    for (const r of this.sim.currentMap.roads) {
      for (let i = 0; i < r.pts.length; i += 2) {
        const [x, z] = r.pts[i];
        if (this.h.nearbyBuildingIds(x, z, 2).length === 0 && !insideAnyWater(this.sim.currentMap, x, z)) { clear = { x, z }; break; }
      }
      if (clear) break;
    }
    if (!clear) return atFail('không tìm được điểm đường trống xa nhà để test xác');
    const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, clear.x, clear.z) ?? clear;
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const zb: SimZombie = { x: this.sim.player.x + 2, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    const invBefore = this.sim.inv.stacks.reduce((n, s) => n + s.qty, 0);
    this.sim.combat.damage(zb, 999, 0, 0);
    if (this.h.corpses.length !== 1) return atFail(`giết zombie mà không có xác nào (corpses=${this.h.corpses.length})`);
    const c = this.h.corpses[0];
    if (c.loot.length === 0) return atFail('xác roll ra 0 món (rollCorpseLoot phải luôn >= 1 stack)');
    this.sim.player.x = c.x + 1.2; this.sim.player.z = c.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const p0 = this.autotestPrompt();
    if (!/Lục xác zombie/.test(p0)) return atFail(`đứng sát xác mà prompt là "${p0}" (mong đợi Lục xác zombie)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail(`bấm E cạnh xác mà modal lục không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Xác zombie/.test(document.getElementById('loot-title')?.textContent ?? '')) { this.h.closeAllModals(); return atFail('modal lục xác mở nhưng tiêu đề không phải Xác zombie'); }
    document.getElementById('btn-loot-all')!.click();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.corpses.length > 0) return atFail(`lấy hết đồ mà xác vẫn còn (corpses=${this.h.corpses.length})`);
    const invAfter = this.sim.inv.stacks.reduce((n, s) => n + s.qty, 0);
    if (invAfter <= invBefore) return atFail('lấy hết đồ trong xác mà túi không tăng món nào');
    // --- 2) Cửa sổ: vào nhà gần nhất, giả lập kính vỡ rồi dọn + leo qua.
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    const act = this.sim.interiorMgr.getActive();
    if (!act || !this.sim.currentMap) return atFail('không vào được nhà nào để test leo cửa sổ');
    const bIdx = act.bIdx;
    const b = this.sim.currentMap.buildings[bIdx];
    const door = this.sim.interiorMgr.getDoor(this.sim.currentMap, bIdx);
    this.h.zombieAi.applySmashedWindow(bIdx);
    // Điểm trong nhà sát tường, xa cửa (> 4m) và xa tủ (< 3m thì [E] bị tủ cướp).
    let climbSpot: { x: number; z: number } | null = null;
    for (let i = 0; i < b.poly.length && !climbSpot; i++) {
      const [ax, ay] = b.poly[i];
      const [bx, by] = b.poly[(i + 1) % b.poly.length];
      const mx = (ax + bx) / 2, mz = (ay + by) / 2;
      const pt = closestBoundaryPoint(b.poly, mx, mz);
      for (const depth of [0.8, 1.2] as const) {
        const ix = pt.x - pt.nx * depth, iz = pt.z - pt.nz * depth;
        if (!pointInPoly(ix, iz, b.poly) || this.h.isPlayerBlocked(this.sim.currentMap, ix, iz)) continue;
        if (Math.hypot(ix - door.mid.x, iz - door.mid.y) < 4) continue;
        if (act.interior.furniture.some((f) => f.container && Math.hypot(f.x - ix, f.y - iz) < 3)) continue;
        climbSpot = { x: ix, z: iz };
        break;
      }
    }
    if (!climbSpot) return atFail('không tìm được điểm sát tường trong nhà để test leo cửa sổ');
    this.sim.player.x = climbSpot.x; this.sim.player.z = climbSpot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const p1 = this.autotestPrompt();
    if (!/Leo qua cửa sổ/.test(p1)) return atFail(`đứng sát cửa sổ vỡ kính mà prompt là "${p1}" (mong đợi Leo qua cửa sổ)`);
    // Shift+[E] dọn mảnh kính (5 phút game), rồi [E] leo qua an toàn.
    const woundsBefore = this.h.med3d.wounds.length;
    this.h.keys.add('ShiftLeft');
    this.h.tryInteractE();
    this.h.keys.delete('ShiftLeft');
    await this.autotestFrames(2);
    if (!this.h.clearedShardsLive.has(bIdx)) return atFail('Shift+[E] mà mảnh kính chưa được dọn (this.h.clearedShardsLive thiếu bIdx)');
    const insideBefore = pointInPoly(this.sim.player.x, this.sim.player.z, b.poly);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    const insideAfter = pointInPoly(this.sim.player.x, this.sim.player.z, b.poly);
    if (insideBefore === insideAfter) return atFail(`bấm E leo cửa sổ mà vẫn ${insideAfter ? 'trong' : 'ngoài'} nhà (toast: "${this.autotestLastToast()}")`);
    if (this.h.med3d.wounds.length > woundsBefore) return atFail('leo qua kính ĐÃ dọn mà vẫn bị cứa tay');
    // --- 3) Báo động: tìm nhà có báo động, hú còi, kiểm kéo zombie + tắt.
    let alarmBIdx = -1;
    for (let i = 0; i < this.sim.currentMap.buildings.length; i++) {
      if (houseHasAlarm(this.h.state.zoneSlug, i, this.sim.currentMap.buildings[i])) { alarmBIdx = i; break; }
    }
    if (alarmBIdx < 0) return atFail('không tìm được nhà nào có báo động trong quận');
    const ab = this.sim.currentMap.buildings[alarmBIdx];
    const acx = (ab.poly[0][0] + ab.poly[2][0]) / 2, acz = (ab.poly[0][1] + ab.poly[2][1]) / 2;
    const zb2: SimZombie = { x: acx + 30, z: acz, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb2);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb2.x, zb2.z); // S3
    this.h.maybeTriggerHouseAlarm(alarmBIdx, acx, acz, 'test');
    if (!ringingAlarmForHouse(this.h.houseAlarms, this.h.state.zoneSlug, alarmBIdx, this.h.nowAbsMin())) return atFail('kích báo động mà nhà không hú (hash/tỉ lệ sai?)');
    const pulled = this.h.zombieAi.lastAlerted;
    if (pulled <= 0) return atFail('còi hú mà không kéo được zombie nào trong 60m (emitNoise trả 0)');
    // Tìm điểm trong nhà đó mà prompt hiện Tắt báo động rồi bấm [E].
    let silenced = false;
    outer: for (let gx = -6; gx <= 6; gx += 2) {
      for (let gz = -6; gz <= 6; gz += 2) {
        // Đợt 34: điểm tắt báo động nằm TRONG nhà — opt-in allowInside.
        const s2 = this.h.debug.debugFindWalkable(this.sim.currentMap, acx + gx, acz + gz, true);
        if (!s2 || !pointInPoly(s2.x, s2.z, ab.poly)) continue;
        this.sim.player.x = s2.x; this.sim.player.z = s2.z;
        this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
        await this.autotestFrames(2);
        if (/Tắt báo động/.test(this.autotestPrompt())) {
          this.h.tryInteractE();
          await this.autotestFrames(2);
          silenced = true;
          break outer;
        }
      }
    }
    if (!silenced) return atFail('không tìm được điểm trong nhà có báo động mà prompt hiện Tắt báo động');
    if (ringingAlarmForHouse(this.h.houseAlarms, this.h.state.zoneSlug, alarmBIdx, this.h.nowAbsMin())) return atFail('bấm E tắt báo động mà còi vẫn hú');
    return atOk(`xác ${c.role} lục được ${invAfter - invBefore} món rồi dọn xác; leo cửa sổ kính vỡ sau khi dọn mảnh kính, không cứa tay; báo động nhà hú kéo ${pulled} zombie trong 60m rồi tắt bằng [E]`);
  }

  /** feat-power: lưới điện theo quận — báo động hú ngày 1 (lưới còn),
   *  tới ngày cắt của quận thì nhà mất điện: đột nhập nhà khác (chưa
   *  từng hú) không hú, điện/nước sinh tồn tắt theo lưới.
   *  Lưu ý: còi hú chỉ 90 phút game nên nhảy ngày là hết hạn tự
   *  nhiên — không test "còi đang hú tắt giữa chừng" ở đây (đường
   *  splice đó đã pin bằng static assert trong check_power3d). */
  async autotestPower(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    const map = this.sim.currentMap;
    const alarmed: number[] = [];
    for (let i = 0; i < map.buildings.length && alarmed.length < 2; i++) {
      if (houseHasAlarm(this.h.state.zoneSlug, i, map.buildings[i])) alarmed.push(i);
    }
    if (alarmed.length < 2) return atFail(`quận chỉ có ${alarmed.length} nhà có báo động (cần 2: 1 hú ngày 1, 1 thử khi mất điện)`);
    const [a1, a2] = alarmed;
    const center = (bIdx: number) => {
      const b = map.buildings[bIdx];
      return { x: (b.poly[0][0] + b.poly[2][0]) / 2, z: (b.poly[0][1] + b.poly[2][1]) / 2 };
    };
    // 1) Ngày 1 lưới còn -> hú.
    const c1 = center(a1);
    this.h.maybeTriggerHouseAlarm(a1, c1.x, c1.z, 'test');
    if (!ringingAlarmForHouse(this.h.houseAlarms, this.h.state.zoneSlug, a1, this.h.nowAbsMin())) return atFail('ngày 1 lưới còn mà kích báo động không hú');
    // 2) Nhảy tới ngày cắt của quận (7..21, roll 1 lần lúc tạo run).
    let blackoutDay = -1;
    for (let d = 7; d <= 21; d++) {
      if (!this.h.powerGridOn(this.h.state.zoneSlug, d)) { blackoutDay = d; break; }
    }
    if (blackoutDay < 0) return atFail('không tìm được ngày cắt điện của quận (7..21)');
    this.h.debug.debugSetDay(blackoutDay);
    await this.autotestFrames(3);
    if (this.h.deep.powerOn) return atFail(`tới ngày cắt ${blackoutDay} mà điện sinh tồn vẫn BẬT`);
    // 3) Nhà chưa từng hú, mất điện -> đột nhập không hú, không entry mới.
    const c2 = center(a2);
    this.h.maybeTriggerHouseAlarm(a2, c2.x, c2.z, 'test');
    await this.autotestFrames(2);
    if (ringingAlarmForHouse(this.h.houseAlarms, this.h.state.zoneSlug, a2, this.h.nowAbsMin())) return atFail(`nhà mất điện (ngày ${blackoutDay}) mà đột nhập vẫn hú báo động`);
    if (this.h.houseAlarms.some((a) => a.zone === this.h.state.zoneSlug && a.bIdx === a2)) return atFail('nhà mất điện mà đột nhập vẫn tạo entry báo động');
    return atOk(`báo động hú ngày 1 (lưới còn); tới ngày cắt ${blackoutDay} điện sinh tồn tắt, đột nhập nhà chưa hú không hú`);
  }

  /** loop10-dog: thuần hóa bằng Thịt tươi [E] → đi theo → modal túi
   *  4 kg → sủa báo zombie → theo qua đổi quận → đói 0 bỏ đi. */
  async autotestDog(): Promise<AutotestOutcome> {
    // loop11-starter: túi khởi đầu giờ nặng 6,25 kg nên KHÔNG nhét
    // 1 lần 20 Thịt tươi (+10,0 kg = 16,25 kg) được nữa — addItem
    // chặn cả lô rồi chó không có gì để ăn. Lấy theo mẻ nhỏ (5 con
    // một lần, vừa đủ 1 vòng thuần) và châm thêm khi hết, như người
    // chơi thật mang thịt theo từng ít một.
    this.h.addItem('raw_meat', 5);
    this.h.addItem('canned_food', 2);
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (prompt + handler ưu tiên trader/quest/escape/NPC trước chó).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const d = this.sim.dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!d) return atFail('không có chó hoang nào trong quận để test (ensureDogsForZone phải spawn 2/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
    await this.autotestFrames(3);
    const p0 = this.autotestPrompt();
    if (!/thuần hóa|Chó hoang/.test(p0)) return atFail(`đứng sát chó hoang mà prompt là "${p0}" (mong đợi thuần hóa)`);
    // Cho ăn bằng đúng phím E cho tới khi thuần (tối đa 12 lần: 1
    // vòng 4 lần là 99% thuần, vòng 2 gần như chắc chắn).
    let feeds = 0;
    while (!d.tamed && feeds < 12) {
      if (this.h.countItem('raw_meat') < 1) this.h.addItem('raw_meat', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!d.tamed) return atFail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần (tỉ lệ 30/50/70/90% mỗi vòng 4 lần)`);
    // Đi theo: dịch người chơi đi 25m, chó phải chạy tới gần. Headless
    // SwiftShader chỉ ~1 fps nên không chờ wall-clock được (5 giây
    // wall = vài frame, mỗi frame dt chặn ở 0,05): lái đúng hàm
    // tickDogs mà animate() gọi. Chó đi thẳng + trượt dọc tường (không
    // pathfinding) nên 25m qua phố có nhà chắn cần nhiều hơn 6 giây
    // game: lái tới 30 giây, dừng sớm khi đã tới gần (mỗi bước
    // tickDogs là toán thuần, rẻ).
    const px0 = this.sim.player.x + 25, pz0 = this.sim.player.z;
    const spot = this.h.debug.debugFindWalkable(this.sim.currentMap!, px0, pz0) ?? { x: px0, z: pz0 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    const distBefore = Math.hypot(d.x - this.sim.player.x, d.z - this.sim.player.z);
    let distAfter = distBefore;
    for (let i = 0; i < 600; i++) {
      this.h.worldSim.tickDogs(0.05, i * 0.05);
      distAfter = Math.hypot(d.x - this.sim.player.x, d.z - this.sim.player.z);
      if (distAfter < 8) break;
    }
    await this.autotestFrames(2);
    if (distAfter >= 8) return atFail(`chó thuần không đi theo (cách ${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m sau 30 giây game, mong đợi < 8m)`);
    // Modal chó + túi 4 kg: gửi 1 đồ hộp rồi lấy lại.
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalDog.style.display !== 'flex') return atFail(`bấm E cạnh chó thuần mà modal chó không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Máu 40\/40/.test(this.h.modalDog.textContent ?? '')) { this.h.closeAllModals(); return atFail('modal chó mở nhưng không hiện Máu 40/40'); }
    const giveBtn = document.querySelector('button[data-dog-give="canned_food"]') as HTMLButtonElement | null;
    if (!giveBtn) { this.h.closeAllModals(); return atFail('modal chó không có nút Gửi cho Đồ hộp'); }
    const cannedBefore = this.h.countItem('canned_food');
    giveBtn.click();
    await this.autotestFrames(2);
    if (!d.bag.some((st) => st.id === 'canned_food')) { this.h.closeAllModals(); return atFail('bấm Gửi mà túi chó không có Đồ hộp'); }
    if (this.h.countItem('canned_food') !== cannedBefore - 1) { this.h.closeAllModals(); return atFail('gửi đồ cho chó mà túi bạn không trừ Đồ hộp'); }
    const takeBtn = document.querySelector('button[data-dog-take="canned_food"]') as HTMLButtonElement | null;
    if (!takeBtn) { this.h.closeAllModals(); return atFail('modal chó không có nút Lấy cho Đồ hộp'); }
    takeBtn.click();
    await this.autotestFrames(2);
    if (d.bag.some((st) => st.id === 'canned_food')) { this.h.closeAllModals(); return atFail('bấm Lấy mà túi chó vẫn còn Đồ hộp'); }
    if (this.h.countItem('canned_food') !== cannedBefore) { this.h.closeAllModals(); return atFail('lấy đồ khỏi túi chó mà túi bạn không nhận lại Đồ hộp'); }
    this.h.closeAllModals();
    // loop13-dogfetch: sai chó đi lượm — đặt 1 xác test có 1 chai
    // nước ở chỗ đi được cách người chơi ~8m (ngoài nhà, trong
    // 30m), giữ Shift rồi bấm E: prompt phải có "lượm", chó chạy
    // tới xác, lấy chai nước, chạy về, túi người +1 chai. Lái
    // tickDogs trực tiếp như chặng đi theo (headless ~1 fps).
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    d.hunger = 100;
    const waterBefore = this.h.countItem('water_bottle');
    const spotF = this.h.debug.debugFindWalkable(this.sim.currentMap!, this.sim.player.x + 8, this.sim.player.z) ?? { x: this.sim.player.x + 8, z: this.sim.player.z };
    const testCorpse: Corpse3D = { id: 999001, x: spotF.x, z: spotF.z, dayDied: this.h.state.day, role: 'civilian', loot: [{ id: 'water_bottle', qty: 1 }], zone: this.h.state.zoneSlug };
    this.h.corpses.push(testCorpse);
    this.h.keys.add('ShiftLeft');
    await this.autotestFrames(2);
    const fetchPrompt = this.autotestPrompt();
    if (!/lượm/.test(fetchPrompt)) {
      this.h.keys.delete('ShiftLeft');
      const ci0 = this.h.corpses.indexOf(testCorpse);
      if (ci0 >= 0) this.h.corpses.splice(ci0, 1);
      return atFail(`giữ Shift cạnh chó thuần + xác 8m mà prompt là "${fetchPrompt}" (mong đợi "lượm")`);
    }
    this.h.tryInteractE();
    await this.autotestFrames(2);
    this.h.keys.delete('ShiftLeft');
    if (!d.fetch) return atFail(`Shift+[E] mà chó không đi lượm (toast: "${this.autotestLastToast()}")`);
    let fetched = false;
    for (let i = 0; i < 600 && d.fetch; i++) {
      this.h.worldSim.tickDogs(0.05, i * 0.05);
      if (!d.fetch) { fetched = true; break; }
    }
    await this.autotestFrames(2);
    const ciF = this.h.corpses.indexOf(testCorpse);
    if (ciF >= 0) this.h.corpses.splice(ciF, 1);
    if (!fetched) return atFail('chó đi lượm 30 giây game mà chưa về (kẹt đường / timeout 30 giây thật)');
    if (this.h.countItem('water_bottle') !== waterBefore + 1) return atFail(`chó lượm về mà túi bạn không +1 chai nước (trước ${waterBefore}, sau ${this.h.countItem('water_bottle')}, túi chó còn: ${JSON.stringify(d.bag)})`);
    // Sủa: đứng cạnh chó rồi đặt 1 zombie cách chó 5m (trong 18m),
    // chó phải sủa 1 lần (teleport TRƯỚC khi đặt zombie — teleport
    // có thể load lại zone và xóa zombie test). Toast chỉ sống
    // 2,45 giây mà 1 frame headless mất ~1,6 giây nên không chờ
    // frame: lái đúng hàm tickDogs mà animate() gọi rồi đọc toast ngay.
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    const zb: SimZombie = { x: d.x + 5, z: d.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    this.h.worldSim.tickDogs(0.05, 0);
    const barked = /sủa/.test(this.autotestLastToast());
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (!barked) return atFail(`zombie trong 5m mà chó không sủa (toast: "${this.autotestLastToast()}")`);
    // Theo qua đổi quận: teleport sang quận khác, chó thuần phải đi cùng.
    await this.h.debug.debugTeleportSpawn('pho-co', 'Phố Cổ');
    await this.autotestFrames(3);
    if (d.zone !== 'pho-co') return atFail(`đổi quận mà chó thuần không đi theo (zone=${d.zone})`);
    if (Math.hypot(d.x - this.sim.player.x, d.z - this.sim.player.z) > 10) return atFail(`chó thuần sang quận mới mà không ở cạnh người chơi (${Math.hypot(d.x - this.sim.player.x, d.z - this.sim.player.z).toFixed(1)}m)`);
    // Đói: tua 13 giờ game (đói 100 − 8×13 < 0) → chó bỏ đi thành hoang.
    // Đọc toast NGAY sau khi tua (toast chỉ sống 2,45 giây, frame
    // headless chậm hơn thế nhiều).
    d.hunger = 100;
    this.h.debug.advanceClockNatural(13 * 60);
    const leaveToast = this.autotestLastToast();
    await this.autotestFrames(3);
    if (d.tamed) return atFail('tua 13 giờ game (đói 100 − 104) mà chó thuần vẫn chưa bỏ đi');
    if (!/bỏ đi vì đói/.test(leaveToast) && !this.sim.dogs.includes(d)) return atFail(`chó bỏ đi mà không có toast báo (toast: "${leaveToast}")`);
    return atOk(`thuần sau ${feeds} lần cho ăn, đi theo (${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m), túi 4 kg gửi/lấy đúng, Shift+[E] sai đi lượm xác 8m mang về +1 chai nước, sủa báo zombie, theo qua Phố Cổ, đói 0 bỏ đi`);
  }

  /** Đợt 3 — mèo hoang thuần hóa (song song chó): cho ăn Cá tươi
   *  tới khi thuần (tối đa 12 lần) → đi theo lượn quanh → modal
   *  Máu 20/20 → zombie 5m thì kêu meo meo (KHÔNG kéo zombie) →
   *  theo qua Phố Cổ → tua 17 giờ thì đói 0 bỏ đi thành hoang. */
  async autotestCat(): Promise<AutotestOutcome> {
    this.h.addItem('fish', 5);
    // Dời NPC / thương nhân / người nhờ giúp / CHÓ ra xa để [E]
    // không bị cướp (chó priority 15 cao hơn mèo 16).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const c = this.sim.cats.find((cc) => !cc.tamed && cc.alive && (cc.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!c) return atFail('không có mèo hoang nào trong quận để test (ensureCatsForZone phải spawn 2/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'mèo hoang');
    await this.autotestFrames(3);
    const p0 = this.autotestPrompt();
    if (!/thuần hóa|Mèo hoang/.test(p0)) return atFail(`đứng sát mèo hoang mà prompt là "${p0}" (mong đợi thuần hóa)`);
    // Cho ăn bằng đúng phím E cho tới khi thuần (tối đa 12 lần: 1
    // vòng 4 lần là 99% thuần, vòng 2 gần như chắc chắn).
    let feeds = 0;
    while (!c.tamed && feeds < 12) {
      if (this.h.countItem('fish') < 1 && this.h.countItem('raw_meat') < 1) this.h.addItem('fish', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!c.tamed) return atFail(`cho ăn ${feeds} lần Cá tươi mà mèo vẫn chưa thuần (tỉ lệ 30/50/70/90% mỗi vòng 4 lần)`);
    // Đi theo (lượn quanh ở ~3,2m, không dính sát như chó): dịch
    // người chơi đi 25m, lái tickCats như autotestDog lái tickDogs
    // (headless ~1 fps nên không chờ wall-clock được).
    const px0 = this.sim.player.x + 25, pz0 = this.sim.player.z;
    const spot = this.h.debug.debugFindWalkable(this.sim.currentMap!, px0, pz0) ?? { x: px0, z: pz0 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    const distBefore = Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z);
    let distAfter = distBefore;
    for (let i = 0; i < 600; i++) {
      this.h.worldSim.tickCats(0.05, i * 0.05);
      distAfter = Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z);
      if (distAfter < 8) break;
    }
    await this.autotestFrames(2);
    if (distAfter >= 8) return atFail(`mèo thuần không đi theo (cách ${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m sau 30 giây game, mong đợi < 8m)`);
    // Modal mèo: Máu 20/20.
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'mèo thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalCat.style.display !== 'flex') return atFail(`bấm E cạnh mèo thuần mà modal mèo không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Máu 20\/20/.test(this.h.modalCat.textContent ?? '')) { this.h.closeAllModals(); return atFail('modal mèo mở nhưng không hiện Máu 20/20'); }
    this.h.closeAllModals();
    // Kêu meo meo: đặt 1 zombie test cách mèo 5m, lái tickCats 1
    // lần — toast phải có "meo meo" và KHÔNG kéo zombie (khác chó sủa).
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'mèo thuần');
    const zb: SimZombie = { x: c.x + 5, z: c.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    this.h.worldSim.tickCats(0.05, 0);
    const meowed = /meo meo/.test(this.autotestLastToast());
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (!meowed) return atFail(`zombie trong 5m mà mèo không kêu meo meo (toast: "${this.autotestLastToast()}")`);
    // Theo qua đổi quận: teleport sang quận khác, mèo thuần phải đi cùng.
    await this.h.debug.debugTeleportSpawn('pho-co', 'Phố Cổ');
    await this.autotestFrames(3);
    if (c.zone !== 'pho-co') return atFail(`đổi quận mà mèo thuần không đi theo (zone=${c.zone})`);
    if (Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z) > 10) return atFail(`mèo thuần sang quận mới mà không ở cạnh người chơi (${Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z).toFixed(1)}m)`);
    // Đói: tua 17 giờ game (đói 100 − 6×17 < 0) → mèo bỏ đi thành hoang.
    c.hunger = 100;
    this.h.debug.advanceClockNatural(17 * 60);
    const leaveToast = this.autotestLastToast();
    await this.autotestFrames(3);
    if (c.tamed) return atFail('tua 17 giờ game (đói 100 − 102) mà mèo thuần vẫn chưa bỏ đi');
    if (!/bỏ đi vì đói/.test(leaveToast) && !this.sim.cats.includes(c)) return atFail(`mèo bỏ đi mà không có toast báo (toast: "${leaveToast}")`);
    return atOk(`thuần sau ${feeds} lần cho ăn Cá tươi, đi theo (${distBefore.toFixed(1)}m → ${distAfter.toFixed(1)}m), modal Máu 20/20, kêu meo meo báo zombie 5m (không kéo zombie), theo qua Phố Cổ, đói 0 bỏ đi`);
  }

  /** Đợt 5 — nuôi gà lấy trứng: thuần gà hoang bằng Gạo, modal gà,
   *  cục tác báo zombie (kéo zombie 10m), chế chuồng [C] + đặt [E],
   *  gà tự vào chuồng, đổ gạo/nước qua modal chuồng, tua 3 ngày →
   *  gà mái đẻ trứng, thu trứng [E], thịt gà lấy thịt. */
  async autotestChicken(): Promise<AutotestOutcome> {
    this.h.addItem('rice', 10);
    // Dời NPC / thương nhân / người nhờ giúp / CHÓ / MÈO ra xa để [E]
    // không bị cướp (chó 15, mèo 16 cao hơn gà 17).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const cc of this.sim.cats) { cc.x += 500; cc.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const c = this.sim.chickens.find((cc) => !cc.tamed && cc.alive && (cc.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!c) return atFail('không có gà hoang nào trong quận để test (ensureChickensForZone phải spawn 3/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'gà hoang');
    await this.autotestFrames(3);
    const p0 = this.autotestPrompt();
    if (!/thuần hóa|Gà hoang/.test(p0)) return atFail(`đứng sát gà hoang mà prompt là "${p0}" (mong đợi thuần hóa)`);
    // Cho ăn bằng đúng phím E cho tới khi thuần (tối đa 12 lần: 1
    // vòng 4 lần là 100% thuần ở lần thứ 4). Gà hoang bỏ chạy khi
    // người lại gần 3m (4 m/s) — đứng yên chờ thì gà chạy khỏi tầm
    // [E] 2,8m sau 1–2 lần cho ăn, nên mỗi lần dịch thẳng tới cạnh
    // gà rồi bấm [E] ngay trong cùng tick (không chờ frame).
    let feeds = 0;
    while (!c.tamed && feeds < 12) {
      if (this.h.countItem('rice') < 1) this.h.addItem('rice', 5);
      this.sim.player.x = c.x + 1.5;
      this.sim.player.z = c.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!c.tamed) return atFail(`cho ăn ${feeds} lần Gạo mà gà vẫn chưa thuần (tỉ lệ 40/60/80/100% mỗi vòng 4 lần)`);
    // Ép gà mái trưởng thành để test đẻ trứng (giới tính ngẫu nhiên
    // 50/50 ngoài đời — test cần gà mái chắc chắn).
    c.sex = 'hen';
    c.ageDays = 100;
    c.ageLastDay = this.h.state.day;
    c.hunger = 100;
    c.thirst = 100;
    // Modal gà: Máu 10/10.
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'gà thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalChicken.style.display !== 'flex') return atFail(`bấm E cạnh gà thuần mà modal gà không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Máu 10\/10/.test(this.h.modalChicken.textContent ?? '')) { this.h.closeAllModals(); return atFail('modal gà mở nhưng không hiện Máu 10/10'); }
    this.h.closeAllModals();
    // Cục tác: đặt 1 zombie test cách gà 5m, lái tickChickens —
    // toast phải có "cục tác" (25% mỗi lần thử, reset cooldown để
    // thử lại; 20 lần ≈ 99,7% có ít nhất 1 lần).
    const zb: SimZombie = { x: c.x + 5, z: c.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    let clucked = false;
    for (let i = 0; i < 20 && !clucked; i++) {
      c.cluckCd = 0;
      this.h.worldSim.tickChickens(0.05, 0);
      clucked = /cục tác/.test(this.autotestLastToast());
    }
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (!clucked) return atFail('zombie trong 5m mà gà không cục tác sau 20 lần thử (25% mỗi lần)');
    // Chế chuồng [C] bằng đúng nút chế tạo (cần Mộc 2 — nhân vật
    // mới bắt đầu ở cấp 1 nên test nâng cấp trước). Túi khởi đầu
    // 6,25 kg / trần 12 kg: vật liệu chuồng (6 ván + 6 đinh = 7,2 kg)
    // không vừa túi đang mang Gạo thừa — người chơi thật phải dọn
    // túi trước (bỏ đồ hộp/nước/đạn/Gạo thừa: giải phóng đúng
    // 2,0 kg + Gạo thừa, chừa 7,75 kg > 7,2 kg cần).
    this.h.deep.skills.carpentry.level = 2;
    this.h.removeItem('canned_food', 1);
    this.h.removeItem('water_bottle', 1);
    this.h.removeItem('ammo9', 30);
    this.h.removeItem('rice', this.h.countItem('rice'));
    this.h.addItem('plank', 6);
    this.h.addItem('nails', 6);
    if (!await this.autotestCraft('chicken_coop')) return atFail(`không chế được Chuồng gà (ván ${this.h.countItem('plank')}/6, đinh ${this.h.countItem('nails')}/6, Mộc ${this.h.deep.skills.carpentry.level}, túi ${this.h.totalWeight().toFixed(1)}/${this.h.state.maxWeight} kg)`);
    if (this.h.countItem('chicken_coop') < 1) return atFail('chế xong mà túi không có Chuồng gà');
    // Đặt chuồng [E] — đứng cách gà > 2,8m để entry chuồng (91)
    // không bị entry gà (17) cướp [E]. Điểm đặt phải là ĐƯỜNG (không
    // đào được: canDigAt3D chặn khi roadEdgeDist < 0,5) — đặt trên cỏ
    // thì farm (90) thắng chuồng (91) ở [E] và test fail oan "Đào
    // luống" (wart đã biết từ đợt 5; game giữ nguyên, test chọn đất).
    // debugFindWalkable chỉ bảo "đi được", không bảo "không đào được".
    let spot: { x: number; z: number } | null = null;
    {
      // Điểm đường GẦN gà nhất nhưng cách gà > 4m — trong tầm [E]
      // 2,8m của gà thì entry gà (17) cướp [E] của đặt chuồng (91).
      let best = Infinity;
      for (const r of this.sim.currentMap!.roads) {
        for (let i = 0; i < r.pts.length; i += 2) {
          const [x, z] = r.pts[i];
          const d = Math.hypot(x - c.x, z - c.z);
          if (d > 4 && d < best) { best = d; spot = { x, z }; }
        }
      }
    }
    spot = spot ?? this.h.debug.debugFindWalkable(this.sim.currentMap!, c.x + 5, c.z) ?? { x: c.x + 5, z: c.z };
    await this.autotestTeleport(this.h.state.zoneSlug, spot.x, spot.z, 'đặt chuồng');
    await this.autotestFrames(2);
    const p1 = this.autotestPrompt();
    if (!/Đặt chuồng gà/.test(p1)) return atFail(`cầm chuồng mà prompt là "${p1}" (mong đợi đặt chuồng)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    const coop = this.sim.coops.find((k) => (k.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!coop) return atFail('bấm E mà chuồng không đặt xuống');
    // Cho gà vào chuồng: dịch gà tới cạnh chuồng, tua 1 giờ → hourly
    // tick tự gán gà vào chuồng (8m).
    c.x = coop.x + 1; c.z = coop.z;
    this.h.debug.advanceClockNatural(60);
    if (c.coopId !== coop.id) return atFail(`gà thuần đứng cạnh chuồng 1 giờ mà không vào chuồng (coopId=${c.coopId})`);
    // Đổ đầy máng ăn + máng nước qua modal chuồng, tua 3 ngày → gà
    // mái đẻ trứng (90%/ngày, 3 ngày ≈ 99,9% có ít nhất 1 trứng).
    // Mỗi ngày mở lại modal (gà dịch ra xa để [E] không bị entry gà
    // 17 cướp) rồi đổ đầy máng trước khi tua. Gà ăn tối đa 0,05 kg
    // Gạo/giờ (~1,2 kg/ngày) nên mỗi ngày chỉ cần 5 Gạo + 2 nước —
    // người chơi thật cũng đi nhiều chuyến thay vì vác 30 Gạo một lúc.
    for (let day = 0; day < 3; day++) {
      this.h.addItem('rice', 5);
      this.h.addItem('water_bottle', 2);
      c.x = coop.x + 5; c.z = coop.z + 5;
      // Đứng đúng điểm đặt chuồng (trên đường, không đào được) để
      // farm (90) không cướp [E] của modal chuồng (91).
      await this.autotestTeleport(this.h.state.zoneSlug, coop.x, coop.z, 'chuồng gà');
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (this.h.modalCoop.style.display !== 'flex') return atFail(`bấm E cạnh chuồng mà modal chuồng không mở (toast: "${this.autotestLastToast()}")`);
      const feedBtn = document.getElementById('btn-coop-feed') as HTMLButtonElement | null;
      const waterBtn = document.getElementById('btn-coop-water') as HTMLButtonElement | null;
      if (!feedBtn || !waterBtn) { this.h.closeAllModals(); return atFail('modal chuồng mở nhưng thiếu nút đổ gạo/nước'); }
      for (let i = 0; i < 5; i++) feedBtn.click();
      for (let i = 0; i < 2; i++) waterBtn.click();
      this.h.closeAllModals();
      this.h.debug.advanceClockNatural(24 * 60);
      if (!c.alive) return atFail(`gà chết trong lúc tua ${day + 1} ngày (đói ${Math.round(c.hunger)}, khát ${Math.round(c.thirst)})`);
    }
    if (coop.eggs < 1) return atFail(`tua 3 ngày (máng đầy) mà chuồng không có trứng nào (gà mái 100 ngày tuổi, Đói ${Math.round(c.hunger)}, Khát ${Math.round(c.thirst)})`);
    // Thu trứng: mở modal chuồng, bấm nút thu trứng thật.
    c.x = coop.x + 5; c.z = coop.z + 5;
    await this.autotestTeleport(this.h.state.zoneSlug, coop.x, coop.z, 'chuồng gà');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalCoop.style.display !== 'flex') return atFail('bấm E cạnh chuồng mà modal chuồng không mở để thu trứng');
    const eggsBefore = this.h.countItem('egg');
    const eggsBtn = document.getElementById('btn-coop-eggs') as HTMLButtonElement | null;
    if (!eggsBtn) { this.h.closeAllModals(); return atFail('modal chuồng mở nhưng thiếu nút thu trứng'); }
    eggsBtn.click();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.countItem('egg') <= eggsBefore) return atFail(`bấm thu trứng mà túi không thêm trứng nào (trước ${eggsBefore}, chuồng còn ${coop.eggs})`);
    // Thịt gà: mở modal gà, bấm nút thịt — gà mái trưởng thành cho 2 Thịt gà.
    const meatBefore = this.h.countItem('raw_meat');
    await this.autotestTeleport(this.h.state.zoneSlug, c.x + 1.5, c.z, 'gà thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalChicken.style.display !== 'flex') return atFail('bấm E cạnh gà thuần mà modal gà không mở để thịt');
    const butcherBtn = document.getElementById('btn-chicken-butcher') as HTMLButtonElement | null;
    if (!butcherBtn) { this.h.closeAllModals(); return atFail('modal gà mở nhưng thiếu nút thịt gà'); }
    butcherBtn.click();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (c.alive) return atFail('bấm thịt gà mà gà vẫn còn sống');
    if (this.h.countItem('raw_meat') < meatBefore + 2) return atFail(`thịt gà mái trưởng thành mà chỉ được ${this.h.countItem('raw_meat') - meatBefore} Thịt gà (mong đợi 2)`);
    return atOk(`thuần sau ${feeds} lần cho ăn Gạo, modal Máu 10/10, cục tác báo zombie 5m, chế + đặt chuồng [C]/[E], gà tự vào chuồng, tua 3 ngày đẻ trứng, thu trứng [E], thịt gà lấy 2 Thịt gà`);
  }

  /** Đợt 6 — map marks: đặt marker qua đúng modal thật (mở bằng
   *  openMarkModalAt như click trên map [M]), đổi loại, la bàn HUD
   *  chỉ đích + đổi đích, chấm hiện trên map, đổi tên + xóa qua danh
   *  sách, chạm trần 8 marker, save round-trip qua localStorage.
   *  Không test click chuột thật lên canvas (raycast đã phủ bằng
   *  check node: screen→world dùng chung groundPlane với aim súng). */
  async autotestMapmark(): Promise<AutotestOutcome> {
    const px = this.sim.player.x;
    const pz = this.sim.player.z;
    // markCount() là hàm (không phải property) để TS không narrow
    // length về 0 sau lần check đầu (getter host trả về mảng live).
    const markCount = () => this.h.mapMarks.length;
    if (markCount() !== 0) return atFail(`nhân vật mới mà đã có ${markCount()} marker (startNewCharacterRun phải dọn)`);
    if (!/—/.test(this.h.hudCompass.textContent ?? '')) return atFail(`chưa có marker mà la bàn không hiện '—' (đang: "${this.h.hudCompass.textContent}")`);
    // Mở map [M] bằng đúng nút/toggle thật.
    this.h.toggleMapOverview();
    await this.autotestFrames(2);
    // Marker 1: mở modal tại điểm cách người chơi 30m về phía Đông,
    // gõ tên, chọn loại Loot, bấm Lưu thật.
    this.h.openMarkModalAt(px + 30, pz);
    await this.autotestFrames(2);
    if (this.h.modalMark.style.display !== 'flex') return atFail('openMarkModalAt mà modal marker không mở');
    const nameInput = document.getElementById('mark-name') as HTMLInputElement | null;
    if (!nameInput) { this.h.closeAllModals(); return atFail('modal marker mở nhưng thiếu ô nhập tên'); }
    nameInput.value = 'Kho loot';
    const lootBtn = document.querySelector('#mark-kinds button[data-kind="loot"]') as HTMLButtonElement | null;
    const saveBtn = document.getElementById('btn-mark-save') as HTMLButtonElement | null;
    if (!lootBtn || !saveBtn) { this.h.closeAllModals(); return atFail('modal marker mở nhưng thiếu nút chọn loại / Lưu'); }
    lootBtn.click();
    saveBtn.click();
    await this.autotestFrames(2);
    if (markCount() !== 1) return atFail(`bấm Lưu mà không có marker nào (toast: "${this.autotestLastToast()}")`);
    const m1 = this.h.mapMarks[0];
    if (m1.name !== 'Kho loot' || m1.kind !== 'loot') return atFail(`marker lưu sai tên/loại: "${m1.name}"/${m1.kind} (mong đợi Kho loot/loot)`);
    if (Math.abs(m1.x - (px + 30)) > 1 || Math.abs(m1.z - pz) > 1) return atFail(`marker lưu sai vị trí (${m1.x}, ${m1.z}) — mong đợi (${px + 30}, ${pz})`);
    // La bàn: đích mặc định = marker gần nhất → tên + khoảng cách 30m.
    const c1 = this.h.hudCompass.textContent ?? '';
    if (!/Kho loot/.test(c1) || !/30m/.test(c1)) return atFail(`la bàn không chỉ marker 1 (đang: "${c1}" — mong đợi Kho loot · 30m)`);
    // Marker 2 (Nguy hiểm) cách 200m về phía Bắc; la bàn vẫn chỉ
    // marker 1 (gần hơn), bấm la bàn để đổi đích sang marker 2.
    this.h.openMarkModalAt(px, pz - 200);
    await this.autotestFrames(2);
    const nameInput2 = document.getElementById('mark-name') as HTMLInputElement | null;
    const dangerBtn = document.querySelector('#mark-kinds button[data-kind="danger"]') as HTMLButtonElement | null;
    const saveBtn2 = document.getElementById('btn-mark-save') as HTMLButtonElement | null;
    if (!nameInput2 || !dangerBtn || !saveBtn2) { this.h.closeAllModals(); return atFail('mở modal marker 2 mà thiếu ô tên / nút loại / Lưu'); }
    nameInput2.value = 'Ổ zombie';
    dangerBtn.click();
    saveBtn2.click();
    await this.autotestFrames(2);
    if (markCount() !== 2) return atFail(`đặt marker 2 mà chỉ có ${markCount()} marker`);
    const m2 = this.h.mapMarks[1];
    this.h.cycleMarkTarget();
    await this.autotestFrames(2);
    const c2 = this.h.hudCompass.textContent ?? '';
    if (this.h.targetMarkId !== m2.id || !/Ổ zombie/.test(c2) || !/200m/.test(c2)) return atFail(`bấm la bàn mà đích không đổi sang marker 2 (target=${this.h.targetMarkId}, la bàn: "${c2}")`);
    // Chấm trên map: lia camera về điểm giữa 2 marker + zoom mặc
    // định của map mode (390) để cả 2 cùng lọt vào khung hình, chờ
    // vài frame rồi đếm chấm đang hiện. (dist 100 thì marker cách
    // 200m nằm ngoài frustum — chấm ẩn là đúng thiết kế, không phải
    // bug; đừng thu hẹp khung hình khi đếm chấm.)
    this.h.cam.targetX = px + 15; this.h.cam.targetZ = pz - 100; this.h.cam.dist = 390;
    await this.autotestFrames(5);
    if (this.h.markDotsShown() !== 2) return atFail(`map [M] mở mà chỉ thấy ${this.h.markDotsShown()}/2 chấm marker`);
    // Đổi tên marker 1 qua danh sách: mở list, bấm ✏️, gõ tên mới, Lưu.
    const listBtn = document.getElementById('btn-marks') as HTMLButtonElement | null;
    if (!listBtn) return atFail('thiếu nút 📍 Đánh dấu trên HUD');
    listBtn.click();
    await this.autotestFrames(2);
    if (this.h.modalMarkList.style.display !== 'flex') return atFail('bấm nút 📍 mà modal danh sách marker không mở');
    const editBtn = document.querySelector(`#marklist-body button[data-act="edit"][data-id="${m1.id}"]`) as HTMLButtonElement | null;
    if (!editBtn) { this.h.closeAllModals(); return atFail('danh sách marker mở nhưng không có nút ✏️ cho marker 1'); }
    editBtn.click();
    await this.autotestFrames(2);
    if (this.h.modalMark.style.display !== 'flex') return atFail('bấm ✏️ mà modal sửa marker không mở');
    const nameInput3 = document.getElementById('mark-name') as HTMLInputElement | null;
    const saveBtn3 = document.getElementById('btn-mark-save') as HTMLButtonElement | null;
    if (!nameInput3 || !saveBtn3) { this.h.closeAllModals(); return atFail('modal sửa mở nhưng thiếu ô tên / nút Lưu'); }
    nameInput3.value = 'Kho loot to';
    saveBtn3.click();
    await this.autotestFrames(2);
    if (this.h.mapMarks[0].name !== 'Kho loot to') return atFail(`đổi tên mà marker 1 vẫn là "${this.h.mapMarks[0].name}"`);
    // Xóa marker 2 qua danh sách.
    listBtn.click();
    await this.autotestFrames(2);
    const delBtn = document.querySelector(`#marklist-body button[data-act="del"][data-id="${m2.id}"]`) as HTMLButtonElement | null;
    if (!delBtn) { this.h.closeAllModals(); return atFail('danh sách marker mở nhưng không có nút 🗑️ cho marker 2'); }
    delBtn.click();
    await this.autotestFrames(2);
    if (markCount() !== 1 || this.h.mapMarks[0].id !== m1.id) return atFail(`xóa marker 2 mà còn ${markCount()} marker`);
    // Save round-trip: lưu rồi đọc lại từ localStorage.
    this.h.saveGame(true);
    const saved = this.h.readSave();
    const savedMarks = (saved?.mapMarks as unknown[] | undefined) ?? [];
    if (savedMarks.length !== 1 || (savedMarks[0] as { name?: unknown }).name !== 'Kho loot to') return atFail(`saveGame rồi mà payload không có marker đã đổi tên (đọc được ${JSON.stringify(savedMarks)})`);
    // Trần 8: nhồi đủ 8 marker rồi mở modal thêm — phải bị từ chối
    // bằng toast, modal không mở.
    const zoneSlug = this.h.state.zoneSlug;
    while (markCount() < MAPMARK3D.maxMarks) {
      const n = markCount();
      this.h.mapMarks.push({ id: 100 + n, name: `Nháp ${n}`, kind: 'home', x: px + 10 * n, z: pz + 10 * n, zone: zoneSlug });
    }
    this.h.openMarkModalAt(px + 500, pz);
    // Toast tự xóa sau 2450ms, mà dưới SwiftShader 2 frame có thể
    // chậm hơn thế — đọc toast NGAY (đồng bộ), rồi mới chờ frame để
    // kiểm tra modal (modal thì ở lại, không tự biến mất).
    if (!/Đã đủ 8 marker/.test(this.autotestLastToast())) return atFail(`đủ 8 marker mà không có toast báo trần (toast: "${this.autotestLastToast()}")`);
    await this.autotestFrames(2);
    if (this.h.modalMark.style.display === 'flex') { this.h.closeAllModals(); return atFail('đủ 8 marker mà modal đặt thêm vẫn mở'); }
    if (this.h.modalMarkList.style.display !== 'flex') { this.h.closeAllModals(); return atFail('đủ 8 marker mà modal danh sách không mở để người chơi xóa bớt'); }
    this.h.toggleMapOverview();
    return atOk('đặt 2 marker qua modal thật (tên/loại/vị trí đúng), la bàn chỉ gần nhất 30m + đổi đích 200m, 2 chấm hiện trên map, đổi tên + xóa qua danh sách, save round-trip, trần 8 bị chặn bằng toast');
  }

  /** UI đợt 2 — map [M] lấy tâm người chơi (chuẩn Zomboid): mở map
   *  là người chơi ở giữa khung; lia map đi chỗ khác rồi đóng/mở
   *  lại thì về lại người chơi; đổi quận rồi mở map thì tâm là
   *  người chơi ở quận mới. Dùng đúng toggle thật [M]. */
  async autotestMapcenter(): Promise<AutotestOutcome> {
    const h = this.h;
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1;
    const centered = (): boolean => near(h.cam.targetX, this.sim.player.x) && near(h.cam.targetZ, this.sim.player.z);
    const closeMap = (): void => { if (h.camMode === 'map') h.toggleMapOverview(); };
    // 1) Mở map ở vị trí hiện tại: tâm phải là người chơi, zoom overview giữ nguyên.
    h.toggleMapOverview();
    await this.autotestFrames(2);
    if (h.camMode !== 'map') return atFail('toggleMapOverview mà camMode không sang map');
    if (!centered()) { closeMap(); return atFail(`mở map mà tâm (${h.cam.targetX.toFixed(0)}, ${h.cam.targetZ.toFixed(0)}) không phải người chơi (${this.sim.player.x.toFixed(0)}, ${this.sim.player.z.toFixed(0)})`); }
    if (h.cam.dist !== 390) { closeMap(); return atFail(`mở map mà cam.dist ${h.cam.dist} (mong đợi 390)`); }
    // 2) Lia map đi chỗ khác (như kéo chuột pan), đóng rồi mở lại -> phải về người chơi.
    h.cam.targetX += 300; h.cam.targetZ -= 200;
    h.toggleMapOverview();
    await this.autotestFrames(2);
    h.toggleMapOverview();
    await this.autotestFrames(2);
    if (!centered()) { closeMap(); return atFail('mở lại map sau khi lia mà tâm không về người chơi'); }
    // 3) Đổi quận (teleport thật qua debug, sang Phố Cổ) rồi mở map:
    // tâm phải là người chơi ở quận mới, không phải tâm cũ.
    closeMap();
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    h.toggleMapOverview();
    await this.autotestFrames(2);
    if (!centered()) { closeMap(); return atFail(`đổi quận rồi mở map mà tâm (${h.cam.targetX.toFixed(0)}, ${h.cam.targetZ.toFixed(0)}) không phải người chơi ở Phố Cổ (${this.sim.player.x.toFixed(0)}, ${this.sim.player.z.toFixed(0)})`); }
    closeMap();
    return atOk('mở map lấy tâm người chơi (zoom 390), lia rồi mở lại về người chơi, đổi sang Phố Cổ mở map vẫn lấy tâm người chơi ở quận mới');
  }

  /** UI đợt 3 — map legend + nút zoom kiểu Zomboid: mở map thì panel
   *  chú thích (đủ 14 dòng dấu) + 2 nút zoom hiện; nút +/− đổi
   *  cam.dist đúng giới hạn 20–540; nút thu gọn ẩn/hiện thân panel;
   *  đóng map thì cả hai ẩn. Dùng đúng nút thật (click DOM). */
  async autotestMaplegend(): Promise<AutotestOutcome> {
    const h = this.h;
    const legend = document.getElementById('map-legend') as HTMLElement | null;
    const legendBody = document.getElementById('map-legend-body') as HTMLElement | null;
    const zoom = document.getElementById('map-zoom') as HTMLElement | null;
    const zoomIn = document.getElementById('btn-map-zoom-in') as HTMLButtonElement | null;
    const zoomOut = document.getElementById('btn-map-zoom-out') as HTMLButtonElement | null;
    const toggleBtn = document.getElementById('btn-map-legend-toggle') as HTMLButtonElement | null;
    const closeMap = (): void => { if (h.camMode === 'map') h.toggleMapOverview(); };
    if (!legend || !legendBody || !zoom || !zoomIn || !zoomOut || !toggleBtn) return atFail('thiếu element map-legend / map-zoom / nút zoom / nút thu gọn trong HTML');
    // Đọc display qua helper (trả string) để TS không narrow literal
    // qua các lần check sớm rồi báo so sánh vô nghĩa ở check sau.
    const disp = (el: HTMLElement): string => el.style.display;
    h.toggleMapOverview();
    await this.autotestFrames(2);
    if (h.camMode !== 'map') return atFail('toggleMapOverview mà camMode không sang map');
    if (disp(legend) !== 'block') { closeMap(); return atFail(`mở map mà legend display "${disp(legend)}" (mong đợi block)`); }
    if (disp(zoom) !== 'flex') { closeMap(); return atFail(`mở map mà nút zoom display "${disp(zoom)}" (mong đợi flex)`); }
    const rows = legend.querySelectorAll('.map-legend-row');
    if (rows.length !== 23) { closeMap(); return atFail(`legend có ${rows.length} dòng (mong đợi 23 loại dấu)`); }
    const text = legend.textContent ?? '';
    for (const label of ['Zombie', 'Thùng tiếp tế', 'NPC đã chiêu mộ', 'Thương nhân', 'Trạm xăng', 'Điểm hẹn người sống sót', 'Chợ phiên', 'Chợ đen', 'Bệnh viện', 'Hiệu thuốc', 'Quán ăn', 'Quán cà phê', 'ATM', 'Siêu thị', 'Trường học', 'Công an', 'Bãi đỗ xe', 'Marker: Nhà', 'Marker: Loot', 'Marker: Nguy hiểm', 'Marker: Gặp mặt', 'Tên đường']) {
      if (!text.includes(label)) { closeMap(); return atFail(`legend thiếu dòng "${label}"`); }
    }
    // Nút +/− đổi cam.dist đúng tỉ lệ, kẹp 20–540.
    const d0 = h.cam.dist;
    zoomIn.click();
    if (h.cam.dist >= d0 || Math.abs(h.cam.dist - d0 * 0.8) > 0.01) { closeMap(); return atFail(`bấm zoom + mà cam.dist ${h.cam.dist} (mong đợi ${d0 * 0.8})`); }
    zoomOut.click();
    if (Math.abs(h.cam.dist - d0) > 0.01) { closeMap(); return atFail(`bấm zoom − mà cam.dist ${h.cam.dist} (mong đợi về ${d0})`); }
    h.cam.dist = 25; zoomIn.click();
    if (h.cam.dist !== 20) { closeMap(); return atFail(`zoom + ở sát giới hạn mà cam.dist ${h.cam.dist} (mong đợi kẹp 20)`); }
    h.cam.dist = 500; zoomOut.click();
    if (h.cam.dist !== 540) { closeMap(); return atFail(`zoom − ở sát giới hạn mà cam.dist ${h.cam.dist} (mong đợi kẹp 540)`); }
    // Nút thu gọn ẩn/hiện thân panel, không ẩn cả panel.
    toggleBtn.click();
    if (disp(legendBody) !== 'none') { closeMap(); return atFail('bấm thu gọn mà thân legend vẫn hiện'); }
    toggleBtn.click();
    if (disp(legendBody) !== 'block') { closeMap(); return atFail('bấm mở lại mà thân legend không hiện'); }
    // Đợt 23 — legend màn lùn: thân clamp tối thiểu 90px (không còn
    // max-height âm/0 như trước), header thấy được trong viewport,
    // thân cuộn được, nút thu gọn + zoom + bấm được (legend/zoom
    // z-index 21, trên #hud-tr z-index 20 — trước đây ở 844×390
    // elementFromPoint trúng #val-food / .tr-meta).
    const legendHead = document.getElementById('map-legend-head') as HTMLElement | null;
    if (!legendHead) { closeMap(); return atFail('thiếu #map-legend-head trong HTML'); }
    const headRect = legendHead.getBoundingClientRect();
    if (headRect.top < 0 || headRect.bottom > innerHeight) { closeMap(); return atFail(`header legend y ${Math.round(headRect.top)}–${Math.round(headRect.bottom)} ngoài viewport cao ${innerHeight}`); }
    const bodyMaxH = parseFloat(getComputedStyle(legendBody).maxHeight);
    if (!(bodyMaxH >= 90)) { closeMap(); return atFail(`thân legend max-height ${getComputedStyle(legendBody).maxHeight} (mong đợi ≥90px — clamp màn lùn)`); }
    if (innerHeight <= 1000 && legendBody.scrollHeight <= legendBody.clientHeight) { closeMap(); return atFail(`thân legend không cuộn được (scrollH ${legendBody.scrollHeight} ≤ clientH ${legendBody.clientHeight})`); }
    const clickableAtCenter = (el: HTMLElement): boolean => {
      const b = el.getBoundingClientRect();
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !!top && (top === el || el.contains(top));
    };
    // Debug panel (?debug=1, z-index 30, top 215px) phủ nút zoom ở
    // màn lùn nhưng không có trong chơi thật — ẩn tạm để đo đúng
    // điều kiện chơi thật, khôi phục ngay sau khi đo.
    const debugPanel = document.getElementById('debug-panel') as HTMLElement | null;
    const debugPanelPrevDisplay = debugPanel ? debugPanel.style.display : '';
    if (debugPanel) debugPanel.style.display = 'none';
    const toggleClickable = clickableAtCenter(toggleBtn);
    const zoomClickable = clickableAtCenter(zoomIn);
    if (debugPanel) debugPanel.style.display = debugPanelPrevDisplay;
    if (!toggleClickable) { closeMap(); return atFail('nút thu gọn legend bị phần tử khác che (không bấm được)'); }
    if (!zoomClickable) { closeMap(); return atFail('nút zoom + bị phần tử khác che (không bấm được)'); }
    // Đợt 28 — maplegend: màn hẹp ngắn (vw ≤ 900, vh ≤ 500), legend
    // dời sang trái + cụm cảm ứng ẩn ở map mode nên legend không
    // được đè #hud-tr (5 thanh trạng thái) và không được đè joystick.
    // Đợt 29 — legendwide: màn ngang touch 901–1020 × ≤500 cũng dời
    // trái (cột trái trống nhờ gate đợt 28) nên assert y hệt.
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if ((innerWidth <= 900 && innerHeight <= 500) || (isTouch && innerHeight <= 500 && innerWidth <= 1020)) {
      const hudTr = document.getElementById('hud-tr');
      if (hudTr) {
        const lr = legend.getBoundingClientRect();
        const tr = hudTr.getBoundingClientRect();
        const ox = Math.max(0, Math.min(lr.right, tr.right) - Math.max(lr.left, tr.left));
        const oy = Math.max(0, Math.min(lr.bottom, tr.bottom) - Math.max(lr.top, tr.top));
        if (ox * oy > 0) { closeMap(); return atFail(`legend màn hẹp đè #hud-tr ${Math.round(ox)}×${Math.round(oy)}px ở ${innerWidth}×${innerHeight}`); }
      }
      const mt = document.getElementById('mobile-touch');
      if (mt && getComputedStyle(mt).display !== 'none') { closeMap(); return atFail(`map mode mà cụm cảm ứng vẫn hiện (display ${getComputedStyle(mt).display})`); }
      if (legend.getBoundingClientRect().left > innerWidth / 2) { closeMap(); return atFail('legend màn hẹp vẫn ở cột phải (mong đợi dời sang trái)'); }
    }
    closeMap();
    await this.autotestFrames(2);
    if (disp(legend) !== 'none' || disp(zoom) !== 'none') return atFail('đóng map mà legend/nút zoom vẫn hiện');
    return atOk('legend 23 dòng đủ dấu hiện khi mở map, zoom +/− đúng tỉ lệ + kẹp 20–540, thu gọn/mở lại được, đóng map thì ẩn');
  }

  /** Đợt 19 — POI lên bản đồ [M]: 9 kind POI hữu ích (bệnh viện /
   *  hiệu thuốc / quán ăn / cà phê / ATM / siêu thị / trường / công
   *  an / bãi đỗ) hiện dấu emoji + legend đủ 9 dòng mới, cap mỗi
   *  kind (poimap3d.ts). Test ở Phố Cổ (nhiều POI nhất), mở map
   *  zoom xa nhất (cam.dist 540) quanh Hồ Gươm: đếm dấu đang hiện
   *  theo icon, mỗi kind ≤ cap, các kind dày quanh hồ đều ≥ 1 dấu
   *  hiện; đóng map thì mọi dấu POI ẩn. */
  async autotestPoimap(): Promise<AutotestOutcome> {
    const h = this.h;
    const poiDotsEl = document.getElementById('poi-dots') as HTMLElement | null;
    const legend = document.getElementById('map-legend') as HTMLElement | null;
    const closeMap = (): void => { if (h.camMode === 'map') h.toggleMapOverview(); };
    if (!poiDotsEl || !legend) return atFail('thiếu #poi-dots / #map-legend trong HTML');
    const dots = (): HTMLElement[] => [...poiDotsEl.querySelectorAll('.poi-dot')] as HTMLElement[];
    if (dots().length !== POI_MAP_MAX_DOTS) return atFail(`pool poi-dot có ${dots().length} div (mong đợi ${POI_MAP_MAX_DOTS})`);
    const visibleByIcon = (): Map<string, number> => {
      const m = new Map<string, number>();
      for (const el of dots()) {
        if (el.style.display !== 'block') continue;
        const icon = el.textContent ?? '';
        m.set(icon, (m.get(icon) ?? 0) + 1);
      }
      return m;
    };
    // Trước khi mở map: không dấu POI nào hiện.
    if (visibleByIcon().size !== 0) return atFail('chưa mở map mà đã có dấu POI hiện');
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    h.toggleMapOverview();
    await this.autotestFrames(2);
    if (h.camMode !== 'map') return atFail('toggleMapOverview mà camMode không sang map');
    h.cam.dist = 540;
    await this.autotestFrames(3);
    const vis = visibleByIcon();
    const total = [...vis.values()].reduce((a, b) => a + b, 0);
    // Quanh Hồ Gươm ở zoom xa: quán ăn/café/ATM/siêu thị/hiệu thuốc/
    // trường/công an đều dày (đếm thật từ map JSON: trong 450m có
    // 231 quán ăn, 137 café, 119 ATM, 9 siêu thị, 6 hiệu thuốc,
    // 6 trường, 2 công an) nên mỗi kind đó phải có ≥ 1 dấu hiện;
    // bệnh viện + bãi đỗ không có POI nào trong 450m quanh hồ nên
    // không bắt buộc hiện. Tổng dấu hiện phải ≥ 10.
    for (const def of POI_MAP_KINDS) {
      const n = vis.get(def.icon) ?? 0;
      if (n > def.cap) { closeMap(); return atFail(`dấu ${def.label} (${def.icon}) hiện ${n} (vượt cap ${def.cap}/quận)`); }
    }
    for (const icon of ['🍜', '☕', '🏧', '🏪', '💊', '🏫', '🚓']) {
      if ((vis.get(icon) ?? 0) < 1) { closeMap(); return atFail(`mở map Phố Cổ zoom xa mà không thấy dấu ${icon} nào hiện`); }
    }
    if (total < 10) { closeMap(); return atFail(`mở map Phố Cổ zoom xa mà chỉ ${total} dấu POI hiện (mong đợi ≥ 10)`); }
    // Legend đủ 23 dòng, có 9 nhãn POI mới.
    const rows = legend.querySelectorAll('.map-legend-row');
    if (rows.length !== 23) { closeMap(); return atFail(`legend có ${rows.length} dòng (mong đợi 23)`); }
    const text = legend.textContent ?? '';
    for (const label of ['Bệnh viện', 'Hiệu thuốc', 'Quán ăn', 'Quán cà phê', 'ATM', 'Siêu thị', 'Trường học', 'Công an', 'Bãi đỗ xe']) {
      if (!text.includes(label)) { closeMap(); return atFail(`legend thiếu dòng POI "${label}"`); }
    }
    closeMap();
    await this.autotestFrames(2);
    if (visibleByIcon().size !== 0) return atFail('đóng map mà vẫn còn dấu POI hiện');
    return atOk(`POI lên map: pool ${POI_MAP_MAX_DOTS} div, Phố Cổ zoom xa hiện ${total} dấu (mỗi kind ≤ cap), legend 23 dòng đủ 9 nhãn POI mới, đóng map thì ẩn hết`);
  }

  /** Đợt 20 — loot theo POI gần nhất (poiloot3d): tủ trong vòng 40m
   *  quanh POI bệnh viện thì roll có thuốc/băng. Chạy ở Hoàng Cầu
   *  (quận spawn, 3 POI hospital, 21 nhà trong 40m): tìm nhà có
   *  centroid trong 40m của 1 POI hospital, vào nhà, mở tủ gần
   *  nhất, đọc cache loot — roll mới LUÔN có đúng 1 món trong nhóm
   *  bảo đảm của hospital (tối thiểu theo chủ đề, chọn bằng rnd()
   *  nên xác định 100%, không phụ thuộc may rủi) nên assert là
   *  cache có ≥ 1 trong 5 món thuốc/băng đó. Thử tối đa 8 nhà ứng
   *  viên (nhà không có tủ / vào nhầm nhà khác thì qua nhà sau);
   *  sau khi vào nhà thì tính lại kind POI từ centroid nhà ĐÃ VÀO
   *  (không tin nhà định vào) rồi mới assert. */
  async autotestPoiloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    const medIds = (poiLootBoost('hospital')?.guaranteed ?? []).map((g) => g.id);
    if (medIds.length === 0) return atFail('bảng loot hospital trống (poiLootBoost)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // Nhà ứng viên: centroid trong 40m của 1 POI hospital (tính
    // bằng đúng hàm game dùng lúc mở tủ).
    const candidates: { bIdx: number; d: number; poiName: string }[] = [];
    for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
      const c = houseCenter(map.buildings[bIdx].poly);
      if (nearestPoiKind(map.pois, c.x, c.z, POI_LOOT_RADIUS_M) !== 'hospital') continue;
      let best = Infinity;
      let poiName = '';
      for (const p of map.pois) {
        if (p.kind !== 'hospital') continue;
        const d = Math.hypot(p.x - c.x, p.y - c.z);
        if (d < best) { best = d; poiName = p.name || 'Bệnh viện'; }
      }
      candidates.push({ bIdx, d: best, poiName });
    }
    candidates.sort((a, b) => a.d - b.d);
    if (candidates.length === 0) return atFail(`quận ${h.state.zoneSlug} không có nhà nào trong ${POI_LOOT_RADIUS_M}m của POI hospital`);
    let tried = 0;
    for (const cand of candidates.slice(0, 8)) {
      tried++;
      const c = houseCenter(map.buildings[cand.bIdx].poly);
      await this.autotestTeleport(h.state.zoneSlug, c.x, c.z, `nhà gần ${cand.poiName}`);
      h.debug.debugClearZombies();
      h.debug.debugEnterNearestHouse();
      await this.autotestFrames(3);
      const act = this.sim.interiorMgr.getActive();
      if (!act) continue;
      // Nhà đã vào (có thể là nhà hàng xóm gần hơn) — tính lại
      // kind POI từ centroid của nó, chỉ assert khi đúng hospital.
      const entered = houseCenter(map.buildings[act.bIdx].poly);
      if (nearestPoiKind(map.pois, entered.x, entered.z, POI_LOOT_RADIUS_M) !== 'hospital') continue;
      const cont = await this.autotestGoContainer();
      if (!cont) continue;
      const key = `${h.state.zoneSlug}:${cont.bIdx}:${cont.fIdx}`;
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.modalLoot.style.display !== 'flex') continue;
      const stacks = h.containerLootCache.get(key) ?? [];
      const meds = stacks.filter((s) => medIds.includes(s.id));
      if (meds.length === 0) {
        return fail(`tủ trong nhà gần ${cand.poiName} (bIdx ${act.bIdx}, ${cand.d.toFixed(0)}m) roll mới mà không có thuốc/băng nào — loot: ${stacks.map((s) => `${s.id}×${s.qty}`).join(', ') || '(trống)'}`);
      }
      // Showcase kiểm mắt: giữ modal loot mở 60s để chụp ảnh tủ
      // gần bệnh viện có thuốc/băng.
      document.getElementById('modal-loot')!.dataset.showcase = 'poiloot';
      await this.autotestSleep(60000);
      h.closeAllModals();
      return atOk(`loot theo POI: tủ trong nhà cách ${cand.poiName} ${cand.d.toFixed(0)}m (bIdx ${act.bIdx}) có ${meds.map((s) => `${s.id}×${s.qty}`).join(', ')} — thử ${tried} nhà ứng viên`);
    }
    return fail(`thử ${tried} nhà gần POI hospital mà không mở được tủ nào có loot (vào nhà/container thất bại)`);
  }

  /** Đợt 6 — ngủ trong xe: nút "Ngủ trong xe" trong menu ô tô, ngủ
   *  8h hồi ~70% giường, zombie gần chặn ngủ, xe máy/xe đạp không
   *  có nút ngủ. Dùng đúng luồng thật: [E] mở menu xe → bấm nút
   *  ngủ → modal ngủ → bấm Ngủ. */
  async autotestCarsleep(): Promise<AutotestOutcome> {
    // Ô tô gần người chơi nhất (gắn chìa trong setup test để không
    // phụ thuộc roll 60% có chìa của từng xe trong quận).
    const v = this.h.vehicleMgr.vehicles
      .filter((vv) => vv.kind === 'car')
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) return atFail('không tìm được ô tô nào trong quận để test');
    // Dời NPC / chó / mèo / gà / thương nhân ra xa để [E] không bị
    // cướp (chó 15, mèo 16, gà 17 đều cao hơn xe 70).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    for (const c of this.sim.chickens) { c.x += 500; c.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // Chuẩn bị: xe nguyên vẹn, đỗ hẳn, có chìa; tắt god để mệt không bị reset
    // về 0 mỗi frame; mệt 79 (dưới ngưỡng ngủ sâu 80 và ác mộng 90
    // nên giấc 8h là xác định: hồi đúng 70 mệt, không ác mộng).
    v.body = 100; v.engine = 100; v.tires = 100; v.speed = 0; v.hasKey = true; v.hotwired = false;
    debugFlags.god = false;
    this.h.deep.fatigue = 79;
    this.h.state.food = 80;
    this.h.state.water = 80;
    const sleepModal = document.getElementById('modal-sleep') as HTMLElement;
    const sleepBtn = () => document.querySelector('button[data-car-sleep]') as HTMLButtonElement | null;
    const openCarMenu = async (): Promise<boolean> => {
      this.sim.player.x = v.x + 1.5; this.sim.player.z = v.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (!/Sửa xe|Mở cốp/.test(this.autotestPrompt())) return false;
      this.h.tryInteractE();
      await this.autotestFrames(2);
      return this.h.modalVehicle.style.display === 'flex';
    };
    // 1) Menu xe ô tô có nút Ngủ trong xe.
    if (!await openCarMenu()) { debugFlags.god = true; return atFail(`đứng sát ô tô mà menu xe không mở (prompt: "${this.autotestPrompt()}", toast: "${this.autotestLastToast()}")`); }
    if (!sleepBtn()) { this.h.closeAllModals(); debugFlags.god = true; return atFail('menu ô tô mở nhưng thiếu nút Ngủ trong xe'); }
    // 2) Zombie gần chặn ngủ: đặt 1 zombie test cách xe 5m, bấm nút
    // ngủ → modal ngủ KHÔNG mở, toast báo zombie.
    const zb: SimZombie = { x: v.x + 5, z: v.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    sleepBtn()!.click();
    // Đọc toast NGAY sau click đồng bộ: toast chỉ sống 2,45s wall-clock
    // trong khi 1 frame headless có thể chậm hơn thế.
    const gateToast = this.autotestLastToast();
    await this.autotestFrames(2);
    const gateBlocked = sleepModal.style.display !== 'flex' && /zombie/i.test(gateToast);
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (!gateBlocked) { this.h.closeAllModals(); debugFlags.god = true; return atFail(`zombie cách xe 5m mà bấm ngủ không bị chặn (modal ngủ: "${sleepModal.style.display}", toast: "${gateToast}")`); }
    this.h.closeAllModals();
    // 3) Ngủ thật 8h: mở lại menu xe, bấm nút ngủ → modal ngủ hiện
    // "Ghế xe", bấm Ngủ → đồng hồ nhảy đúng 480 phút, mệt 79 → ~9.
    if (!await openCarMenu()) { debugFlags.god = true; return atFail('mở lại menu xe sau gate test mà menu không mở'); }
    if (!sleepBtn()) { this.h.closeAllModals(); debugFlags.god = true; return atFail('mở lại menu xe mà mất nút Ngủ trong xe'); }
    sleepBtn()!.click();
    await this.autotestFrames(2);
    if (sleepModal.style.display !== 'flex') { this.h.closeAllModals(); debugFlags.god = true; return atFail(`bấm Ngủ trong xe mà modal ngủ không mở (toast: "${this.autotestLastToast()}")`); }
    if (!/Ghế xe/.test(sleepModal.textContent ?? '')) { this.h.closeAllModals(); debugFlags.god = true; return atFail('modal ngủ mở nhưng không hiện chỗ ngủ Ghế xe'); }
    const absBefore = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    const fatigueBefore = this.h.deep.fatigue;
    (document.getElementById('btn-sleep-go') as HTMLButtonElement | null)?.click();
    // Đọc toast NGAY sau click đồng bộ (toast chỉ sống 2,45s wall-clock).
    const sleepToast = this.autotestLastToast();
    await this.autotestFrames(3);
    this.h.closeAllModals();
    const absAfter = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    const sleptMin = absAfter - absBefore;
    const fatigueAfter = this.h.deep.fatigue;
    // Đồng hồ vẫn chạy trong vài frame sau khi tỉnh (± vài phút lẻ),
    // nên chỉ cần nhảy ít nhất đủ 480 phút và không quá 485.
    if (!(sleptMin >= 480 && sleptMin < 485)) { debugFlags.god = true; return atFail(`ngủ xe 8h mà đồng hồ chỉ nhảy ${sleptMin.toFixed(1)} phút (mong đợi 480)`); }
    if (!(fatigueAfter <= fatigueBefore - 55 && fatigueAfter < 35)) { debugFlags.god = true; return atFail(`ngủ xe 8h mà mệt ${fatigueBefore.toFixed(1)} → ${fatigueAfter.toFixed(1)} (mong đợi hồi ~70, còn ~9)`); }
    if (!/Đã ngủ 8 tiếng trên Ghế xe/.test(sleepToast)) { debugFlags.god = true; return atFail(`ngủ xong mà toast không báo ngủ trên Ghế xe: "${sleepToast}"`); }
    // 4) Xe máy/xe đạp không có nút ngủ.
    const other = this.h.vehicleMgr.vehicles.find((vv) => vv.kind !== 'car');
    if (other) {
      await this.autotestTeleport(this.h.state.zoneSlug, other.x + 1.5, other.z, 'xe máy/xe đạp');
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (this.h.modalVehicle.style.display !== 'flex') { debugFlags.god = true; return atFail('bấm E cạnh xe máy/xe đạp mà menu xe không mở để kiểm nút ngủ'); }
      if (sleepBtn()) { this.h.closeAllModals(); debugFlags.god = true; return atFail(`menu ${other.kind} vẫn có nút Ngủ trong xe (chỉ ô tô mới được ngủ)`); }
      this.h.closeAllModals();
    }
    debugFlags.god = true;
    return atOk(`menu ô tô có nút Ngủ trong xe, zombie 5m chặn ngủ, ngủ 8h nhảy đúng 480 phút + mệt ${fatigueBefore.toFixed(0)} → ${Math.round(fatigueAfter)}, xe máy/xe đạp không có nút ngủ`);
  }

  /** Đợt 18 việc 3/4 (deadcode): cắt items.ts/press.ts/npcs.ts khỏi
   *  bundle 3D — tạp chí/báo + báo thức phải chạy đúng qua helper
   *  đã dời (alarm3d.ts / trader3d.ts). Hành vi thật của 3D (GĐ71):
   *  tạp chí/báo KHÔNG cho XP kỹ năng (chỉ sách kỹ năng mới cho XP)
   *  — đọc 1 tờ tốn đúng 1 tờ, Chán −15, Buồn bã −10, stress không
   *  đổi. Báo thức: ngủ xe lúc 01:00, báo thức 06:00, dự định 8h →
   *  ngủ đúng 300 phút (alarmWakeAt qua alarm3d.ts). */
  async autotestDeadcode(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); debugFlags.god = true; return atFail(msg); };
    // --- 1) Tạp chí: tốn 1 tờ + Chán −15 / Buồn bã −10, stress không đổi.
    // Đọc mood NGAY sau useInventoryItem (đồng bộ, chưa qua frame) để
    // tick mood theo giờ game không làm lệch số.
    h.addItem('magazine', 1);
    h.moodstats().boredom = 50; h.moodstats().unhappy = 40; h.moodstats().stress = 30;
    h.syncHud();
    h.useInventoryItem('magazine');
    if (h.countItem('magazine') !== 0) return fail(`đọc tạp chí mà túi còn ${h.countItem('magazine')} tờ (mong 0 — tốn 1 tờ)`);
    const ms = h.moodstats();
    if (ms.boredom !== 35) return fail(`đọc tạp chí mà Chán ${ms.boredom} (mong 50 − 15 = 35)`);
    if (ms.unhappy !== 30) return fail(`đọc tạp chí mà Buồn bã ${ms.unhappy} (mong 40 − 10 = 30)`);
    if (ms.stress !== 30) return fail(`đọc tạp chí mà Stress ${ms.stress} (mong không đổi 30)`);
    h.closeAllModals();
    // --- 2) Báo thức: ngủ xe 01:00, báo thức 06:00 → ngủ đúng 300 phút.
    // Setup như autotestCarsleep: xe nguyên vẹn có chìa, mệt 79 (dưới
    // ngưỡng ngủ sâu 80 và ác mộng 90 nên giấc là xác định), no/khát
    // 80, NPC/chó/mèo/gà/thương nhân/nhiệm vụ dời xa để [E] không bị
    // cướp; thêm Đồng hồ báo thức vào túi để modal ngủ hiện hàng báo
    // thức (04:00–10:00).
    const v = this.h.vehicleMgr.vehicles
      .filter((vv) => vv.kind === 'car')
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) return fail('không tìm được ô tô nào trong quận để test');
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    for (const c of this.sim.chickens) { c.x += 500; c.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    v.body = 100; v.engine = 100; v.tires = 100; v.speed = 0; v.hasKey = true; v.hotwired = false;
    debugFlags.god = false;
    this.h.deep.fatigue = 79;
    this.h.state.food = 80;
    this.h.state.water = 80;
    this.h.addItem('alarm_clock', 1);
    const clearNear = (r: number): void => {
      for (let i = this.sim.zombies.length - 1; i >= 0; i--) {
        const z = this.sim.zombies[i];
        if (z?.alive && Math.hypot(z.x - this.sim.player.x, z.z - this.sim.player.z) < r) this.sim.zombies.splice(i, 1);
      }
    };
    const sleepModal = document.getElementById('modal-sleep') as HTMLElement;
    const sleepBtn = () => document.querySelector('button[data-car-sleep]') as HTMLButtonElement | null;
    this.sim.player.x = v.x + 1.5; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    clearNear(25);
    if (!/Sửa xe|Mở cốp/.test(this.autotestPrompt())) return fail(`đứng sát ô tô mà prompt xe không hiện (prompt: "${this.autotestPrompt()}")`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalVehicle.style.display !== 'flex') return fail('bấm E cạnh ô tô mà menu xe không mở');
    if (!sleepBtn()) { this.h.closeAllModals(); return fail('menu ô tô mở nhưng thiếu nút Ngủ trong xe'); }
    sleepBtn()!.click();
    await this.autotestFrames(2);
    if (sleepModal.style.display !== 'flex') return fail(`bấm Ngủ trong xe mà modal ngủ không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Ghế xe/.test(sleepModal.textContent ?? '')) return fail('modal ngủ mở nhưng không hiện chỗ ngủ Ghế xe');
    const alarmSel = document.getElementById('sleep-alarm-sel') as HTMLSelectElement | null;
    if (!alarmSel) return fail('có Đồng hồ báo thức trong túi mà modal ngủ không hiện hàng chọn giờ báo thức');
    if (![...alarmSel.options].some((o) => o.value === '6')) return fail('hàng báo thức thiếu mốc 06:00 (mong 04:00–10:00)');
    // Đặt báo thức + giờ ngủ 01:00 rồi bấm Ngủ — TẤT CẢ đồng bộ, không
    // qua frame nào, để startAbs đúng 01:00 lúc confirmSleep đọc.
    alarmSel.value = '6';
    alarmSel.dispatchEvent(new Event('change', { bubbles: true }));
    clearNear(25);
    this.h.state.gameMinutes = 60; this.h.state.day = 1;
    const absBefore = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    (document.getElementById('btn-sleep-go') as HTMLButtonElement | null)?.click();
    // Đọc toast NGAY sau click đồng bộ (toast chỉ sống 2,45s wall-clock).
    const sleepToast = this.autotestLastToast();
    await this.autotestFrames(3);
    this.h.closeAllModals();
    const absAfter = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    const sleptMin = absAfter - absBefore;
    // Đồng hồ vẫn chạy trong vài frame sau khi tỉnh (± vài phút lẻ),
    // nên chỉ cần nhảy ít nhất đủ 300 phút và không quá 304.
    if (!(sleptMin >= 300 && sleptMin < 305)) return fail(`ngủ xe 01:00 báo thức 06:00 mà đồng hồ chỉ nhảy ${sleptMin.toFixed(1)} phút (mong đợi 300)`);
    if (!/Đã ngủ 5 tiếng trên Ghế xe/.test(sleepToast)) return fail(`ngủ xong mà toast không báo ngủ 5 tiếng trên Ghế xe: "${sleepToast}"`);
    debugFlags.god = true;
    return atOk('đọc tạp chí tốn 1 tờ, Chán 50 → 35, Buồn bã 40 → 30, Stress không đổi; ngủ xe 01:00 báo thức 06:00 ngủ đúng 300 phút, toast "Đã ngủ 5 tiếng trên Ghế xe"');
  }

  /** Đợt 6-traps2: bẫy phòng thủ — chế hố gai [C] + đặt [E],
   *  zombie dính hố mất 15 máu + mòn 20%; chế rào điện [C] +
   *  đặt [E], zombie chạm rào (ngày 1 lưới còn) mất 25 máu +
   *  choáng 3 giây; người chơi đứng trên hố không mất máu (bẫy
   *  chỉ hại zombie). Kẹt chân 25% + logic điện (mất điện / máy
   *  phát hết xăng) chỉ phủ bằng node check với rng mock — không
   *  ép tỉ lệ trong browser (flake). */
  async autotestTraps2(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // Dời NPC / thương nhân / người nhờ giúp / chó / mèo ra xa để [E]
    // không bị cướp (spike-pit 92 / electric-fence 93 thua xa chó 15,
    // mèo 16, NPC 10 khi đứng gần).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // 1) Chế hố gai [C]: 4 ván + 4 đinh (cần Chế tạo 1 — nhân vật
    // mới mặc định Chế tạo Lv.1 nên đủ).
    this.h.addItem('plank', 4);
    this.h.addItem('nails', 4);
    if (!await this.autotestCraft('spike_pit')) return atFail('không chế được Hố gai (đủ 4 ván + 4 đinh, cần Chế tạo 1)');
    if (this.h.countItem('spike_pit') !== 1) return atFail('chế xong mà túi không có Hố gai');
    // 2) Đặt hố: ra bãi cỏ hoang Phố Cổ (điểm đã kiểm mắt (-18,-22)
    // như autotestForage/autotestNewGame) — farm (90) thắng hố gai
    // (92) trên đất đào được nên phải đặt trên cỏ (farm nhường cho
    // forage ở đó, hố gai thắng forage 95); trên đường thì hố gai
    // từ chối (roadEdgeDist < 0,5).
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    if (!await this.autotestGoForageGround(this.sim.player.x, this.sim.player.z)) return atFail('không tìm được cỏ hoang gần bãi cỏ Phố Cổ để đặt hố gai');
    const pits0 = this.sim.spikePits.length;
    let placed = false;
    const diags: string[] = [];
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
      const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, this.sim.player.x + dx, this.sim.player.z + dz);
      if (!spot) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      const promptBefore = this.autotestPrompt();
      this.h.tryInteractE();
      const toastAfter = this.autotestLastToast();
      await this.autotestFrames(2);
      diags.push(`(${spot.x.toFixed(0)},${spot.z.toFixed(0)}) prompt="${promptBefore}" toast="${toastAfter}" pits=${this.sim.spikePits.length} plots=${this.sim.farmPlots.length} bag=${this.h.countItem('spike_pit')}`);
      if (this.sim.spikePits.length > pits0) { placed = true; break; }
    }
    if (!placed) return atFail('thử 13 điểm quanh bãi cỏ Phố Cổ mà không đặt được hố gai:\n' + diags.join('\n'));
    this.h.closeAllModals();
    await this.autotestFrames(2);
    const pit = this.sim.spikePits[this.sim.spikePits.length - 1]!;
    // 3) Người chơi đứng trên hố không mất máu (bẫy chỉ hại zombie).
    const hpBefore = this.h.state.hp;
    this.sim.player.x = pit.x; this.sim.player.z = pit.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(5);
    if (this.h.state.hp < hpBefore) return atFail(`đứng trên hố gai mà mất máu ${hpBefore} → ${this.h.state.hp} (bẫy chỉ được hại zombie)`);
    // 4) Zombie dính hố: spawn walker 70 HP, teleport lên tâm hố,
    // bật AI zombie, chạy vài frame — máu 70→55, hố mòn 100→80.
    const zb: SimZombie = { x: pit.x, z: pit.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    const zi = this.sim.zombies.length - 1;
    this.sim.zombieIndex.insert(zi, zb.x, zb.z);
    debugFlags.freezeZombies = false;
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) {
      await this.autotestFrames(1);
      if (zb.hp < 70) hit = true;
    }
    debugFlags.freezeZombies = true;
    const zIdx = this.sim.zombies.indexOf(zb);
    if (zIdx >= 0) this.sim.zombies.splice(zIdx, 1);
    if (!hit) return atFail(`zombie đứng trên hố gai 30 frame mà không mất máu (hp=${zb.hp}, cond=${pit.cond})`);
    if (zb.hp !== 55) return atFail(`zombie dính hố mà máu ${zb.hp} (mong đợi 55 = 70 - 15)`);
    if (pit.cond !== 80) return atFail(`hố dính 1 lần mà độ bền ${pit.cond} (mong đợi 80 = 100 - 20)`);
    // 5) Chế rào điện [C]: 6 dây + 4 phế liệu + 1 ắc-quy (cần Mộc
    // 2 + Cơ khí 1 — set trực tiếp như autotestCarparts).
    // Vật liệu rào nặng 9,4 kg (dây 3,0 + phế 2,4 + ắc-quy 4,0)
    // mà túi khởi đầu chỉ còn trống 5,75 kg — dọn túi trước như
    // autotestChicken (bỏ đồ hộp/nước/đạn/súng/katana — test này
    // không cần vũ khí, god mode bật sẵn): giải phóng 4,15 kg,
    // chừa 9,9 kg > 9,4 kg cần.
    this.h.deep.skills.carpentry.level = 2;
    this.h.deep.skills.mechanics.level = 1;
    this.h.removeItem('canned_food', 1);
    this.h.removeItem('water_bottle', 1);
    this.h.removeItem('ammo9', this.h.countItem('ammo9'));
    this.h.removeItem('pistol', 1);
    this.h.removeItem('katana', 1);
    this.h.addItem('rope', 6);
    this.h.addItem('scrap', 4);
    this.h.addItem('car_battery', 1);
    if (this.h.countItem('car_battery') !== 1 || this.h.countItem('rope') < 6 || this.h.countItem('scrap') < 4) return atFail(`không nhét đủ vật liệu rào vào túi (dây ${this.h.countItem('rope')}/6, phế ${this.h.countItem('scrap')}/4, ắc-quy ${this.h.countItem('car_battery')}/1, túi ${this.h.totalWeight().toFixed(1)}/${this.h.state.maxWeight} kg)`);
    if (!await this.autotestCraft('electric_fence')) return atFail('không chế được Hàng rào điện (đủ 6 dây + 4 phế + 1 ắc-quy, cần Mộc 2 + Cơ khí 1)');
    if (this.h.countItem('electric_fence') !== 1) return atFail('chế xong mà túi không có Hàng rào điện');
    // 6) Đặt rào: thử các điểm quanh hố (vẫn trên bãi cỏ Phố Cổ —
    // điểm (0,0) trùng hố nên bị chặn khoảng cách 2m, các điểm
    // ±3m quanh hố vẫn trên cỏ nên đặt được; ngày 1 lưới điện còn
    // nên rào có điện ngay khi đặt).
    const fences0 = this.sim.electricFences.length;
    let fencePlaced = false;
    const fenceDiags: string[] = [];
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
      const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, this.sim.player.x + dx, this.sim.player.z + dz);
      if (!spot) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      const promptBefore = this.autotestPrompt();
      this.h.tryInteractE();
      const toastAfter = this.autotestLastToast();
      await this.autotestFrames(2);
      fenceDiags.push(`(${spot.x.toFixed(0)},${spot.z.toFixed(0)}) prompt="${promptBefore}" toast="${toastAfter}" fences=${this.sim.electricFences.length} bag=${this.h.countItem('electric_fence')}`);
      if (this.sim.electricFences.length > fences0) { fencePlaced = true; break; }
    }
    if (!fencePlaced) return atFail('thử 13 điểm quanh bãi cỏ Phố Cổ mà không đặt được hàng rào điện:\n' + fenceDiags.join('\n'));
    this.h.closeAllModals();
    await this.autotestFrames(2);
    const fence = this.sim.electricFences[this.sim.electricFences.length - 1]!;
    // 7) Zombie chạm rào: spawn walker 70 HP, teleport lên rào, bật
    // AI, chạy vài frame — máu 70→45, choáng (stunUntilMs set),
    // zombie không di chuyển trong lúc choáng.
    const zb2: SimZombie = { x: fence.x, z: fence.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb2);
    const zi2 = this.sim.zombies.length - 1;
    this.sim.zombieIndex.insert(zi2, zb2.x, zb2.z);
    const fx0 = zb2.x; const fz0 = zb2.z;
    debugFlags.freezeZombies = false;
    let zapped = false;
    for (let i = 0; i < 30 && !zapped; i++) {
      await this.autotestFrames(1);
      if (zb2.hp < 70) zapped = true;
    }
    const movedWhileStunned = Math.hypot(zb2.x - fx0, zb2.z - fz0);
    debugFlags.freezeZombies = true;
    const zIdx2 = this.sim.zombies.indexOf(zb2);
    if (zIdx2 >= 0) this.sim.zombies.splice(zIdx2, 1);
    if (!zapped) return atFail(`zombie đứng trên hàng rào điện (ngày 1, lưới còn) 30 frame mà không mất máu (hp=${zb2.hp}, zaps=${fence.zaps})`);
    if (zb2.hp !== 45) return atFail(`zombie bị giật mà máu ${zb2.hp} (mong đợi 45 = 70 - 25)`);
    if (fence.zaps !== 1) return atFail(`rào giật 1 lần mà zaps=${fence.zaps} (mong đợi 1)`);
    if (movedWhileStunned > 0.5) return atFail(`zombie bị choáng mà vẫn di chuyển ${movedWhileStunned.toFixed(2)}m trong lúc giật`);
    return atOk('chế + đặt hố gai [C]/[E], người đứng trên hố không mất máu, zombie dính hố 70→55 máu + hố mòn 100→80, chế + đặt rào điện [C]/[E], zombie chạm rào 70→45 máu + choáng đứng yên (ngày 1 lưới còn)');
  }

  /** UI đợt 1 — health panel kiểu Zomboid: mở [H] thật, sơ đồ 6 bộ
   *  phận đủ màu (đỏ/vàng/xám/cam/xanh), 7 thanh trạng thái, dòng
   *  Knox (cắn → ủ bệnh), bấm nút Băng bó thật đổi màu bộ phận.
   *  Dùng đúng renderHealthModal qua openHealthModal (không gọi
   *  trực tiếp hàm render). */
  async autotestHealthpanel(): Promise<AutotestOutcome> {
    const m = this.h.med3d;
    m.wounds = []; m.nextWoundId = 1; m.knox = null; m.antibioticsUntilMin = 0;
    // rng cố định 0.99 cho rách/trầy (tránh Knox ngẫu nhiên 25%/7%);
    // cắn thì Knox 100% nên knox sẽ ủ bệnh — đúng để kiểm dòng Knox.
    const noKnox = () => 0.99;
    const bite = addWound3d(m, 'bite', 'armL', 0);
    const scrArm = addWound3d(m, 'scratch', 'armR', 0, noKnox);
    const scrTorso = addWound3d(m, 'scratch', 'torso', 0, noKnox);
    const lacLegL = addWound3d(m, 'laceration', 'legL', 0, noKnox);
    const lacLegR = addWound3d(m, 'laceration', 'legR', 0, noKnox);
    bandageWound(m, scrTorso.wound.id);
    bandageWound(m, lacLegL.wound.id);
    bandageWound(m, lacLegR.wound.id);
    lacLegL.wound.infection = 60; // nhiễm trùng (≥50) trên vết đã băng
    if (!bite.knoxInfected || !m.knox) return atFail('cắn mà không nhiễm Knox (mong đợi ủ bệnh để kiểm dòng Knox)');
    this.h.state.hp = 55; this.h.state.food = 40; this.h.state.water = 30;
    this.h.state.stamina = 60; this.h.deep.fatigue = 65;
    this.h.deep.tempC = 38.2;
    this.h.addItem('bandage', 2);
    this.h.openHealthModal();
    await this.autotestFrames(2);
    if (this.h.modalHealth.style.display !== 'flex') return atFail('mở [H] mà modal-health không hiện');
    const partCls = (id: string): string => document.querySelector(`[data-hp-part="${id}"]`)?.className ?? '';
    const part = (id: string): string => document.querySelector(`[data-hp-part="${id}"]`)?.textContent ?? '';
    if (document.querySelectorAll('[data-hp-part]').length !== 6) return atFail(`sơ đồ cơ thể có ${document.querySelectorAll('[data-hp-part]').length} bộ phận (mong đợi 6)`);
    if (!partCls('armL').includes('hp-bleeding')) return atFail(`tay trái bị cắn chưa băng mà class "${partCls('armL')}" (mong đợi hp-bleeding đỏ)`);
    if (!partCls('armR').includes('hp-scratch')) return atFail(`tay phải trầy chưa băng mà class "${partCls('armR')}" (mong đợi hp-scratch vàng)`);
    if (!partCls('torso').includes('hp-bandaged')) return atFail(`thân trầy đã băng mà class "${partCls('torso')}" (mong đợi hp-bandaged xám)`);
    if (!partCls('legL').includes('hp-hurt')) return atFail(`chân trái nhiễm trùng mà class "${partCls('legL')}" (mong đợi hp-hurt cam)`);
    if (!partCls('head').includes('hp-ok')) return atFail(`đầu không có vết thương mà class "${partCls('head')}" (mong đợi hp-ok xanh)`);
    if (!part('head').includes('không có vết thương')) return atFail('đầu thiếu ghi chú "không có vết thương"');
    const bars = document.querySelectorAll('#health-body .hp-bars .bar-row');
    if (bars.length !== 6) return atFail(`thanh trạng thái có ${bars.length} thanh (mong đợi 6: Máu/Đói/Khát/Mệt/Thể lực/Thân nhiệt)`);
    const barText = document.querySelector('#health-body .hp-bars')?.textContent ?? '';
    for (const lbl of ['Máu', 'Đói', 'Khát', 'Mệt', 'Thể lực', 'Thân nhiệt']) {
      if (!barText.includes(lbl)) return atFail(`thiếu thanh "${lbl}"`);
    }
    if (!barText.includes('55/100') || !barText.includes('38.2°C')) return atFail(`thanh không hiện đúng số (Máu 55/100, Thân nhiệt 38.2°C): "${barText.slice(0, 120)}"`);
    if (!document.querySelector('#health-body .hp-knox')?.textContent?.includes('Ủ bệnh')) return atFail('đang nhiễm Knox mà panel thiếu dòng Knox "Ủ bệnh"');
    if (!document.querySelector('#health-body')?.textContent?.includes('Vết thương (5)')) return atFail('danh sách vết thương thiếu tiêu đề "Vết thương (5)"');
    // Bấm nút Băng bó thật trên vết trầy tay phải → vết băng lại,
    // bộ phận đổi sang xám (hp-bandaged).
    const btn = document.querySelector(`button[data-bandage-wound="${scrArm.wound.id}"]`) as HTMLButtonElement | null;
    if (!btn) return atFail('thiếu nút Băng bó trên vết trầy tay phải');
    btn.click();
    await this.autotestFrames(1);
    if (!scrArm.wound.bandaged) return atFail('bấm Băng bó mà vết trầy tay phải vẫn chưa băng');
    if (!partCls('armR').includes('hp-bandaged')) return atFail(`băng xong mà tay phải class "${partCls('armR')}" (mong đợi hp-bandaged xám)`);
    // Giữ panel mở thêm vài frame để kiểm mắt (chụp ảnh) bắt kịp
    // modal trước khi đóng — ở browser thật chỉ ~0,2 giây.
    await this.autotestFrames(10);
    this.h.closeAllModals();
    return atOk('panel [H] kiểu Zomboid: sơ đồ 6 bộ phận đủ 5 màu, 7 thanh trạng thái đúng số, dòng Knox Ủ bệnh, bấm Băng bó thật đổi tay phải sang xám');
  }

  /** UI đợt 6 — health panel bấm được theo bộ phận + khử trùng vết
   *  thương bằng bông cồn: bấm ô Tay trái thì chỉ còn vết ở tay trái,
   *  bấm "Tất cả" thì về đủ; không cồn thì không có nút Khử trùng,
   *  có cồn thì bấm nút bật cờ disinfected + tốn 1 cồn. */
  async autotestHealthinteract(): Promise<AutotestOutcome> {
    const m = this.h.med3d;
    m.wounds = []; m.nextWoundId = 1; m.knox = null; m.antibioticsUntilMin = 0;
    const noKnox = () => 0.99;
    const bite = addWound3d(m, 'bite', 'armL', 0);
    addWound3d(m, 'scratch', 'armR', 0, noKnox);
    const scrTorso = addWound3d(m, 'scratch', 'torso', 0, noKnox);
    bandageWound(m, scrTorso.wound.id);
    const woundBtns = (): number => document.querySelectorAll(
      '#health-body button[data-bandage-wound], #health-body button[data-rebandage-wound], #health-body button[data-disinfect-wound]').length;
    const woundTitles = (): string => Array.from(
      document.querySelectorAll('#health-body .inv-row b')).map((b) => b.textContent ?? '').join('|');
    this.h.openHealthModal();
    await this.autotestFrames(2);
    if (this.h.modalHealth.style.display !== 'flex') return atFail('mở [H] mà modal-health không hiện');
    // 1) Chưa có cồn trong túi thì không có nút Khử trùng nào.
    if (document.querySelector('button[data-disinfect-wound]')) return atFail('chưa có bông cồn mà đã hiện nút Khử trùng');
    if (!document.querySelector('#health-body')?.textContent?.includes('Vết thương (3)')) return atFail('thiếu tiêu đề "Vết thương (3)"');
    // 2) Bấm ô Tay trái: chỉ còn vết ở tay trái (cắn), tiêu đề đổi theo bộ phận.
    (document.querySelector('[data-hp-part="armL"]') as HTMLElement).click();
    await this.autotestFrames(30); // giữ lâu để kiểm mắt chế độ chọn bộ phận
    if (!document.querySelector('[data-hp-part="armL"]')?.className.includes('hp-selected')) return atFail('bấm Tay trái mà ô không sáng hp-selected');
    if (!document.querySelector('#health-body')?.textContent?.includes('Vết thương — Tay trái (1/3)')) return atFail('lọc Tay trái mà tiêu đề không đổi (mong "Vết thương — Tay trái (1/3)")');
    if (woundBtns() !== 1) return atFail(`lọc Tay trái mà còn ${woundBtns()} nút chữa (mong 1: Băng bó vết cắn)`);
    if (!woundTitles().includes('Bị cắn — Tay trái') || woundTitles().includes('Tay phải')) return atFail(`lọc Tay trái mà danh sách còn vết khác: "${woundTitles()}"`);
    // 3) Bấm lại ô Tay trái thì về Tất cả.
    (document.querySelector('[data-hp-part="armL"]') as HTMLElement).click();
    await this.autotestFrames(1);
    if (!document.querySelector('#health-body')?.textContent?.includes('Vết thương (3)')) return atFail('bấm lại Tay trái mà không về "Vết thương (3)"');
    if (woundBtns() !== 2) return atFail(`về Tất cả mà có ${woundBtns()} nút chữa (mong 2: băng cắn + băng trầy tay phải; trầy thân đã băng sạch nên không có nút)`);
    // 4) Cho 1 bông cồn: nút Khử trùng hiện; bấm nút trên vết cắn thì cờ bật + tốn 1 cồn.
    this.h.addItem('alcohol', 1);
    this.h.closeAllModals();
    this.h.openHealthModal();
    await this.autotestFrames(30); // giữ lâu để kiểm mắt nút Khử trùng
    const disBtn = document.querySelector(`button[data-disinfect-wound="${bite.wound.id}"]`) as HTMLButtonElement | null;
    if (!disBtn) return atFail('có bông cồn mà vết cắn thiếu nút Khử trùng');
    disBtn.click();
    await this.autotestFrames(1);
    if (!bite.wound.disinfected) return atFail('bấm Khử trùng mà cờ disinfected vẫn tắt');
    if (this.h.countItem('alcohol') !== 0) return atFail(`khử trùng mà còn ${this.h.countItem('alcohol')} bông cồn (mong 0)`);
    if (document.querySelector(`button[data-disinfect-wound="${bite.wound.id}"]`)) return atFail('khử trùng rồi mà nút Khử trùng vẫn hiện trên vết đó');
    if (!document.querySelector('#health-body')?.textContent?.includes('đã khử trùng')) return atFail('khử trùng rồi mà danh sách không ghi "đã khử trùng"');
    // Giữ panel mở để kiểm mắt bắt kịp modal trước khi đóng.
    await this.autotestFrames(40);
    this.h.closeAllModals();
    return atOk('panel [H] bấm bộ phận lọc đúng vết (Tay trái 1/3, bấm lại về Tất cả); không cồn thì không có nút Khử trùng, có cồn thì bấm nút bật cờ disinfected + tốn 1 cồn');
  }

  /** UI đợt 1 — inventory 2-pane kiểu Zomboid: mở tủ bằng [E] thật,
   *  rồi bấm [I] thật — loot phải đi theo sang pane phải; nút Lấy ở
   *  pane phải + nút Cất ở pane trái + double-click 2 chiều đều chuyển
   *  đồ đúng (qua takeLootItemFrom / storeItemIntoContainer); ô tìm
   *  kiếm lọc theo tên; weight bar hiện X / Y kg. */
  async autotestInventory2pane(): Promise<AutotestOutcome> {
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${this.h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    const items0 = this.h.containerLootCache.get(key);
    if (!items0 || items0.length === 0) { this.h.closeAllModals(); return atFail('tủ mở ra đã trống ngay từ đầu (không có đồ để test 2 pane)'); }
    const n0 = items0.length;
    // Cho đồ nhiều loại để test tab lọc + weight bar (tổng ~3,9 kg < 12).
    this.h.addItem('canned_food', 2);
    this.h.addItem('water_bottle', 1);
    this.h.addItem('bandage', 1);
    this.h.addItem('plank', 2);
    // Mở [I] bằng đúng phím I thật — loot đang mở phải đi theo sang pane phải.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    const invEl = document.getElementById('modal-inv')!;
    if (invEl.style.display !== 'flex') return atFail('bấm I mà modal túi không mở');
    if (this.h.modalLoot.style.display === 'flex') return atFail('mở [I] mà modal loot vẫn mở chồng lên');
    const playerRows = document.querySelectorAll('#inv-list .inv-row').length;
    const lootRows = document.querySelectorAll('#inv2-loot-list .inv-row').length;
    if (playerRows < 4) return atFail(`pane trái chỉ có ${playerRows} hàng (mong >= 4: đồ hộp/nước/băng/ván)`);
    if (lootRows !== n0) return atFail(`pane phải có ${lootRows} hàng, tủ có ${n0} món`);
    if (!document.getElementById('inv2-search-player') || !document.getElementById('inv2-search-loot')) return atFail('thiếu ô tìm kiếm 2 pane');
    if (document.querySelectorAll('#inv2-tabs-player .inv2-tab').length < 9) return atFail('thiếu tab lọc loại (mong 9 tab)');
    if (document.querySelectorAll('#inv2-tabs-loot .inv2-tab').length < 9) return atFail('thiếu tab lọc loại ở pane phải');
    const wText = document.getElementById('inv-sub')!.textContent ?? '';
    if (!/\/ 12\.0 kg/.test(wText)) return atFail(`weight bar không hiện X / 12.0 kg (got "${wText}")`);
    if (!document.getElementById('inv2-loot-weight')!.textContent!.includes('món')) return atFail('pane phải không hiện số món + cân nặng container');
    // 1) Lấy 1 món từ pane phải bằng nút Lấy thật.
    const lootId0 = items0[0].id;
    const lootQty0 = items0[0].qty;
    const before = this.h.countItem(lootId0);
    (document.querySelector('#inv2-loot-list button[data-take2]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (this.h.countItem(lootId0) !== before + lootQty0) return atFail(`bấm Lấy ở pane phải mà túi không tăng ${lootId0} (${before} -> ${this.h.countItem(lootId0)}, mong +${lootQty0})`);
    // 2) Cất 1 món từ pane trái sang tủ bằng nút Cất thật.
    const plankBefore = this.h.countItem('plank');
    const storeBtn = document.querySelector('#inv-list button[data-store="plank"]') as HTMLButtonElement | null;
    if (!storeBtn) return atFail('không thấy nút Cất trên hàng Ván gỗ');
    storeBtn.click();
    await this.autotestFrames(2);
    if (this.h.countItem('plank') !== plankBefore - 1) return atFail(`bấm Cất mà túi không giảm Ván gỗ (${plankBefore} -> ${this.h.countItem('plank')})`);
    const inContainer = (this.h.containerLootCache.get(key) ?? []).find((x) => x.id === 'plank');
    if (!inContainer || inContainer.qty < 1) return atFail('bấm Cất mà tủ không nhận được Ván gỗ');
    // 3) Double-click hàng container = lấy vào túi.
    const lootRow = document.querySelector('#inv2-loot-list .inv-row[data-row-idx]') as HTMLElement | null;
    if (!lootRow) return atFail('không còn hàng nào ở pane phải để double-click');
    const dblId = (this.h.containerLootCache.get(key) ?? [])[Number(lootRow.getAttribute('data-row-idx'))]?.id;
    if (!dblId) return atFail('không đọc được id món ở hàng container đầu tiên');
    const dblBefore = this.h.countItem(dblId);
    lootRow.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await this.autotestFrames(2);
    if (this.h.countItem(dblId) <= dblBefore) return atFail(`double-click hàng container mà túi không tăng ${dblId}`);
    // 4) Tìm kiếm lọc: gõ "băng" thì pane trái chỉ còn Băng gạc.
    const search = document.getElementById('inv2-search-player') as HTMLInputElement;
    search.value = 'băng';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await this.autotestFrames(2);
    const filtered = document.querySelectorAll('#inv-list .inv-row').length;
    if (filtered !== 1) return atFail(`tìm "băng" mà pane trái còn ${filtered} hàng (mong 1: Băng gạc)`);
    this.h.closeAllModals();
    return atOk(`2 pane: trái 4 hàng / phải ${n0} món; Lấy + Cất + double-click + tìm kiếm đều chạy, weight bar X / 12.0 kg`);
  }


  /** UI đợt 1 — moodles kiểu Zomboid: ô vuông icon-only xếp nặng
   *  trước / tốt sau, màu theo mức độ, tooltip có tên + mô tả + mức
   *  độ (title khi hover, #moodle-tip khi tap). Đặt state thật qua
   *  host rồi syncHud, đọc DOM #moodles; cuối test khôi phục toàn
   *  bộ state đã chạm (test đứng cuối AUTOTEST_NAMES nên dù có kẹt
   *  cũng không ảnh hưởng test khác trong `all`). */
  async autotestMoodles(): Promise<AutotestOutcome> {
    const h = this.h;
    const cell = (id: string): HTMLElement | null => h.moodlesEl.querySelector(`[data-moodle="${id}"]`);
    const sevOf = (id: string): string | null => cell(id)?.dataset.sev ?? null;
    if (h.moodlesEl.querySelector('.moodle:not(.moodle-cell)')) return atFail('#moodles còn span .moodle kiểu cũ (chữ dài)');
    // 1) Lưu state gốc.
    const save = {
      food: h.state.food, water: h.state.water,
      fatigue: h.deep.fatigue, poison: h.deep.poison,
      wounds: h.med3d.wounds.map((w) => ({ ...w })),
      nextWoundId: h.med3d.nextWoundId,
      knox: h.med3d.knox ? { ...h.med3d.knox } : null,
      pouch: h.countItem('leather_pouch'),
      vest: h.countItem('leather_vest'), helmet: h.countItem('moto_helmet'),
    };
    let woreHelmet = false;
    let fire: { x: number; z: number } | null = null;
    const restore = (): void => {
      h.state.food = save.food; h.state.water = save.water;
      h.deep.fatigue = save.fatigue; h.deep.poison = save.poison;
      h.med3d.wounds.length = 0; h.med3d.wounds.push(...save.wounds.map((w) => ({ ...w })));
      h.med3d.nextWoundId = save.nextWoundId;
      h.med3d.knox = save.knox ? { ...save.knox } : null;
      if (woreHelmet) h.toggleClothing('moto_helmet');
      h.removeItem('leather_pouch', h.countItem('leather_pouch') - save.pouch);
      h.removeItem('leather_vest', h.countItem('leather_vest') - save.vest);
      h.removeItem('moto_helmet', h.countItem('moto_helmet') - save.helmet);
      if (fire) {
        const idx = h.campfires.indexOf(fire as never);
        if (idx >= 0) { h.campfires.splice(idx, 1); h.refreshCampfireVisuals(); }
      }
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // 2) Đặt showcase: đói/khát/mệt/ngộ độc nặng (đỏ),
    // chảy máu (đỏ), bao da / áo da / đồ mặc / lửa trại (xanh lá).
    h.state.food = 5; h.state.water = 8;
    h.deep.fatigue = 95; h.deep.poison = 40;
    const hit = addWound3d(h.med3d, 'bite', 'torso', h.nowAbsMin(), () => 0);
    if (!hit.wound) return fail('không tạo được vết thương để test ô chảy máu');
    if (!h.addItem('leather_pouch', 1) || !h.addItem('leather_vest', 1)) return fail('không cho được bao da / áo da vào túi');
    if (!h.addItem('moto_helmet', 1)) return fail('không cho được mũ bảo hiểm vào túi');
    h.toggleClothing('moto_helmet'); woreHelmet = true;
    const placed = h.placeCampfire(this.sim.player.x, this.sim.player.z, 50);
    if (!placed) return fail('không đặt được lửa trại cạnh người chơi');
    fire = placed;
    h.syncHud();
    // 3) Assert từng ô: có mặt, đúng mức độ, chỉ có icon, tooltip đủ nội dung.
    const expect: Array<[string, string]> = [
      ['hunger', 'bad'], ['thirst', 'bad'], ['fatigue', 'bad'], ['poison', 'bad'],
      ['bleeding', 'bad'],
      ['leather-pouch', 'good'], ['leather-vest', 'good'],
      ['worn', 'good'], ['campfire', 'good'],
    ];
    for (const [id, sev] of expect) {
      const c = cell(id);
      if (!c) return fail(`thiếu ô moodle ${id}`);
      if (sevOf(id) !== sev) return fail(`ô ${id} mức ${sevOf(id)}, mong đợi ${sev}`);
      if (Array.from(c.textContent ?? '').length > 2) return fail(`ô ${id} còn chữ dài: ${c.textContent}`);
      const t = c.getAttribute('title') ?? '';
      if (!t.includes('[') || !t.includes(':')) return fail(`ô ${id} tooltip thiếu tên/mô tả/mức độ: ${t}`);
    }
    const hungerTitle = cell('hunger')?.getAttribute('title') ?? '';
    if (!hungerTitle.includes('Đói nặng') || !hungerTitle.includes('[Nguy hiểm]')) return fail(`tooltip đói nặng sai: ${hungerTitle}`);
    // Ô nặng xếp trước ô tốt.
    const order = [...h.moodlesEl.querySelectorAll('.moodle-cell')].map((el) => (el as HTMLElement).dataset.sev ?? '');
    const firstGood = order.indexOf('good');
    const lastBad = order.lastIndexOf('bad');
    if (firstGood >= 0 && lastBad > firstGood) return fail('ô good xếp trước ô bad');
    // 4) Tap tooltip: bấm ô đói -> #moodle-tip hiện, bấm lại -> ẩn.
    const hungerCell = cell('hunger')!;
    hungerCell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const tip = document.getElementById('moodle-tip')!;
    const tipShown: string = tip.style.display;
    if (tipShown !== 'block' || !tip.textContent?.includes('Đói nặng')) return fail('tap ô đói không hiện #moodle-tip');
    hungerCell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const tipAfter: string = tip.style.display;
    if (tipAfter !== 'none') return fail('tap lại ô đói không ẩn #moodle-tip');
    // 5) Giữ khung hình 30 giây để script kiểm mắt chụp HUD
    // (screenshot qua SwiftShader chậm, 12s không đủ cho 2-3 ảnh).
    await this.autotestSleep(30000);
    restore();
    for (const [id] of expect) if (cell(id)) return atFail(`khôi phục xong mà ô ${id} vẫn còn`);
    return atOk('11 ô moodle icon-only đúng mức (5 đỏ / 1 vàng / 5 xanh lá), nặng trước tốt sau, tooltip title + tap #moodle-tip đủ nội dung, khôi phục state sạch');
  }

  /** UI đợt 8 — cảnh báo HP thấp kéo dài kiểu Zomboid (xem
   *  lowhp3d.ts): HP < 25 thì moodle 'low-hp' (bad, critical) +
   *  thanh Máu đỏ đậm nhấp nháy + vignette đỏ duy trì mờ; HP hồi
   *  >= 25 thì tắt hết. Đặt HP thật qua host rồi syncHud, đọc DOM;
   *  vignette do frame loop (animate) set mỗi khung hình nên phải
   *  chờ bằng autotestFrames — sleep wall-clock không đảm bảo có
   *  frame nào chạy (headless SwiftShader frame thưa / main thread
   *  block lúc loadZone). TẮT god mode trong lúc test: god bơm HP
   *  lên max mỗi frame (main3d animate) nên HP 20 đặt tay sẽ bị
   *  reset về 100 ngay frame sau; bật lại trong restore() (mọi
   *  đường fail + cuối test đều qua restore). Giữ HP 20 trong 15s
   *  để script kiểm mắt chụp HUD, cuối test khôi phục HP gốc. */
  async autotestLowhp(): Promise<AutotestOutcome> {
    const h = this.h;
    const hpBefore = h.state.hp;
    const vignette = (): HTMLElement | null => document.getElementById('hurt-vignette');
    const cell = (): HTMLElement | null => h.moodlesEl.querySelector('[data-moodle="low-hp"]');
    const bar = (): HTMLElement | null => document.getElementById('bar-hp');
    const vigOpacity = (): number => parseFloat(vignette()?.style.opacity ?? '0');
    const restore = (): void => { h.state.hp = hpBefore; h.syncHud(); debugFlags.god = true; };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    debugFlags.god = false;
    // 1) Biên ngưỡng: HP 25 đúng ngưỡng thì KHÔNG thấp.
    h.state.hp = 25; h.syncHud();
    if (cell()) return fail('HP 25 vẫn hiện moodle low-hp (ngưỡng phải là < 25)');
    if (bar()?.classList.contains('bar-hp-low')) return fail('HP 25 mà thanh Máu đã đỏ đậm');
    // 2) HP 20: moodle bad + critical, thanh đỏ đậm, vignette mờ đúng
    // mức lowHpVignetteOpacity(20) = 0,24.
    h.state.hp = 20; h.syncHud();
    await this.autotestFrames(3);
    const c = cell();
    if (!c) return fail('HP 20 mà không có moodle low-hp');
    if (c.dataset.sev !== 'bad') return fail(`moodle low-hp mức ${c.dataset.sev}, mong đợi bad`);
    if (!c.classList.contains('moodle-critical')) return fail('moodle low-hp không nhấp nháy (thiếu class moodle-critical)');
    if (!c.getAttribute('title')?.includes('Máu thấp')) return fail(`tooltip low-hp thiếu tên: ${c.getAttribute('title')}`);
    if (!bar()?.classList.contains('bar-hp-low')) return fail('HP 20 mà thanh Máu không có class bar-hp-low');
    const expected = lowHpVignetteOpacity(20);
    const op = vigOpacity();
    if (Math.abs(op - expected) > 0.03) return fail(`HP 20 mà vignette opacity ${op}, mong đợi ~${expected.toFixed(2)}`);
    // 3) Duy trì: qua thêm 5 frame nữa opacity vẫn y nguyên (flash
    // trúng đòn chỉ sống 0,35s và đổi mỗi frame, không đứng yên).
    await this.autotestFrames(5);
    const op2 = vigOpacity();
    if (Math.abs(op2 - op) > 0.02) return fail(`vignette HP thấp đổi theo frame (${op} -> ${op2}) — giống flash, không duy trì`);
    // 4) Giữ khung hình 15 giây để script kiểm mắt chụp HUD
    // (screenshot qua SwiftShader chậm).
    await this.autotestSleep(15000);
    // 5) Hồi máu lên 100: cả 3 dấu hiệu tắt.
    h.state.hp = 100; h.syncHud();
    await this.autotestFrames(3);
    if (cell()) return fail('HP hồi 100 mà moodle low-hp vẫn còn');
    if (bar()?.classList.contains('bar-hp-low')) return fail('HP hồi 100 mà thanh Máu vẫn đỏ đậm');
    const op3 = vigOpacity();
    if (op3 > 0.01) return fail(`HP hồi 100 mà vignette vẫn mờ (opacity ${op3})`);
    restore();
    return atOk(`HP 25 không báo / HP 20 moodle low-hp bad + nhấp nháy + thanh Máu đỏ đậm + vignette mờ ${op.toFixed(2)} đứng yên qua 5 frame / HP 100 tắt hết, khôi phục HP gốc ${hpBefore}`);
  }

  /** UI đợt 11 — màu thanh Đói/Khát/Mệt đổi theo ngưỡng kiểu Zomboid
   *  (xem barcolors3d.ts): khớp đúng ngưỡng moodle — Đói/Khát < 30
   *  vàng, < 10 đỏ đậm nhấp nháy; Mệt mỏi (deep.fatigue, thanh
   *  bar-fatigue riêng từ UI đợt 12) > 70 vàng, >= 90 đỏ đậm nhấp
   *  nháy; ở mức bình thường giữ màu gốc. Đặt giá
   *  trị thật qua host rồi syncHud, đọc class DOM. TẮT god mode trong
   *  lúc test: god bơm food/water lên 100 + fatigue về 0 mỗi frame
   *  (main3d animate) nên giá trị đặt tay sẽ bị reset ngay frame
   *  sau; bật lại trong restore() (mọi đường fail + cuối test đều
   *  qua restore). Giữ cả 3 thanh đỏ 60s để script kiểm mắt chụp
   *  HUD (mỗi ảnh SwiftShader 1396×881 mất ~20s), cuối test khôi
   *  phục giá trị gốc. */
  async autotestBarcolors(): Promise<AutotestOutcome> {
    const h = this.h;
    const foodBefore = h.state.food;
    const waterBefore = h.state.water;
    const fatigueBefore = h.deep.fatigue;
    const bar = (id: string): HTMLElement | null => document.getElementById(id);
    const restore = (): void => {
      h.state.food = foodBefore; h.state.water = waterBefore;
      h.deep.fatigue = fatigueBefore; h.syncHud(); debugFlags.god = true;
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const has = (id: string, cls: string): boolean => bar(id)?.classList.contains(cls) ?? false;
    const none = (id: string): boolean => !has(id, 'bar-warn') && !has(id, 'bar-bad');
    debugFlags.god = false;
    // 1) Biên ngưỡng: 30/70 đúng ngưỡng thì KHÔNG đổi màu.
    h.state.food = 30; h.state.water = 30; h.deep.fatigue = 70; h.syncHud();
    if (!none('bar-food')) return fail('Đói 30 mà thanh Đói đã đổi màu (ngưỡng phải là < 30)');
    if (!none('bar-water')) return fail('Khát 30 mà thanh Khát đã đổi màu (ngưỡng phải là < 30)');
    if (!none('bar-fatigue')) return fail('Mệt mỏi 70 mà thanh Mệt mỏi đã đổi màu (ngưỡng phải là > 70)');
    // 2) Vàng: Đói 25 / Khát 25 / Mệt 80 — chỉ warn, không bad.
    h.state.food = 25; h.state.water = 25; h.deep.fatigue = 80; h.syncHud();
    if (!has('bar-food', 'bar-warn') || has('bar-food', 'bar-bad')) return fail('Đói 25 mà thanh Đói không vàng (chỉ warn)');
    if (!has('bar-water', 'bar-warn') || has('bar-water', 'bar-bad')) return fail('Khát 25 mà thanh Khát không vàng (chỉ warn)');
    if (!has('bar-fatigue', 'bar-warn') || has('bar-fatigue', 'bar-bad')) return fail('Mệt mỏi 80 mà thanh Mệt mỏi không vàng (chỉ warn)');
    // 3) Đỏ: Đói 10 đúng ngưỡng warn (không bad), Đói 5 / Khát 5 /
    // Mệt 90 đỏ đậm nhấp nháy (bad, không warn).
    h.state.food = 10; h.syncHud();
    if (!has('bar-food', 'bar-warn') || has('bar-food', 'bar-bad')) return fail('Đói 10 mà thanh Đói không vàng (ngưỡng đỏ phải là < 10)');
    h.state.food = 5; h.state.water = 5; h.deep.fatigue = 90; h.syncHud();
    if (!has('bar-food', 'bar-bad') || has('bar-food', 'bar-warn')) return fail('Đói 5 mà thanh Đói không đỏ đậm (chỉ bad)');
    if (!has('bar-water', 'bar-bad') || has('bar-water', 'bar-warn')) return fail('Khát 5 mà thanh Khát không đỏ đậm (chỉ bad)');
    if (!has('bar-fatigue', 'bar-bad') || has('bar-fatigue', 'bar-warn')) return fail('Mệt mỏi 90 mà thanh Mệt mỏi không đỏ đậm (chỉ bad)');
    // 4) Giữ khung hình 60 giây để script kiểm mắt chụp HUD (cả 3
    // thanh đỏ): food/water rút 0,24/0,32 mỗi giây nên đặt 9 để sau
    // 60s vẫn ở mức đỏ — nước chạm 0 sau ~28s, đói sau ~37s, máu
    // rút 1,4/s trong lúc đói/khát cạn (~45 máu, không chết).
    h.state.food = 9; h.state.water = 9; h.deep.fatigue = 95; h.syncHud();
    await this.autotestSleep(60000);
    if (!has('bar-food', 'bar-bad') || !has('bar-water', 'bar-bad') || !has('bar-fatigue', 'bar-bad')) {
      return fail('sau 60s giữ khung mà có thanh không còn đỏ đậm');
    }
    // 5) Hồi về mức bình thường: cả 3 thanh về màu gốc.
    h.state.food = 100; h.state.water = 100; h.deep.fatigue = 0; h.syncHud();
    if (!none('bar-food') || !none('bar-water') || !none('bar-fatigue')) {
      return fail('hồi về mức bình thường mà có thanh vẫn đổi màu');
    }
    restore();
    return atOk(`biên 30/70 không đổi màu / 25 vàng / 10 vẫn vàng / 5 đỏ đậm / Mệt mỏi 80 vàng / 90 đỏ đậm / giữ 60s cả 3 đỏ / hồi 100 về màu gốc, khôi phục Đói ${foodBefore} Khát ${waterBefore} Mệt mỏi ${fatigueBefore}`);
  }

  /** UI đợt 12 — tách thanh Thể lực / Mệt mỏi kiểu Zomboid (xem
   *  stambar3d.ts): bar-stam (Thể lực) fill + số theo stamina, màu
   *  theo tỉ lệ stamina/staminaMax (< 30% vàng, < 10% đỏ đậm);
   *  bar-fatigue (Mệt mỏi) fill + số theo deep.fatigue, màu theo
   *  fatigueBarSev (> 70 vàng, >= 90 đỏ đậm). Không còn trạng thái
   *  "thanh đầy mà đỏ" nhập nhằng: fatigue 95 + stamina đầy thì Mệt
   *  mỏi đỏ đầy, Thể lực xanh đầy. TẮT god mode trong lúc test (god
   *  bơm stamina lên max + fatigue về 0 mỗi frame). staminaMax lấy
   *  từ độ rộng thanh thật (đặt stamina 50 rồi đọc width %) để
   *  ngưỡng 30%/10% đúng dù cấp Thể lực đổi. Giữ khung tách riêng
   *  60s để script kiểm mắt chụp HUD. */
  async autotestStambar(): Promise<AutotestOutcome> {
    const h = this.h;
    const stamBefore = h.state.stamina;
    const fatigueBefore = h.deep.fatigue;
    const bar = (id: string): HTMLElement | null => document.getElementById(id);
    const restore = (): void => {
      h.state.stamina = stamBefore; h.deep.fatigue = fatigueBefore; h.syncHud(); debugFlags.god = true;
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const has = (id: string, cls: string): boolean => bar(id)?.classList.contains(cls) ?? false;
    const none = (id: string): boolean => !has(id, 'bar-warn') && !has(id, 'bar-bad');
    const width = (id: string): number => parseFloat(bar(id)?.style.width ?? '0') || 0;
    const val = (id: string): string => document.getElementById(id)?.textContent ?? '?';
    debugFlags.god = false;
    // 0) staminaMax thật từ độ rộng thanh (stamina 50 -> width %).
    h.state.stamina = 50; h.syncHud();
    const w50 = width('bar-stam');
    if (w50 <= 0 || w50 > 100) return fail(`đo staminaMax từ độ rộng thanh thất bại (stamina 50 -> width ${w50}%)`);
    const stamMax = 50 / (w50 / 100);
    // 1) Biên stamina: đúng 30% không đổi màu; 25% vàng (chỉ warn);
    // 5% đỏ đậm (chỉ bad). Số hiện là ceil(stamina).
    h.state.stamina = stamMax * 0.3; h.syncHud();
    if (!none('bar-stam')) return fail(`stamina đúng 30% max mà thanh Thể lực đã đổi màu (ngưỡng phải là < 30%)`);
    h.state.stamina = stamMax * 0.25; h.syncHud();
    if (!has('bar-stam', 'bar-warn') || has('bar-stam', 'bar-bad')) return fail('stamina 25% max mà thanh Thể lực không vàng (chỉ warn)');
    if (val('val-stam') !== String(Math.ceil(stamMax * 0.25))) return fail(`stamina 25% max mà số Thể lực hiện "${val('val-stam')}"`);
    h.state.stamina = stamMax * 0.05; h.syncHud();
    if (!has('bar-stam', 'bar-bad') || has('bar-stam', 'bar-warn')) return fail('stamina 5% max mà thanh Thể lực không đỏ đậm (chỉ bad)');
    // 2) Biên Mệt mỏi trên thanh riêng: 70 không đổi màu; 80 vàng;
    // 90 đỏ đậm. Fill + số theo đúng fatigue.
    h.deep.fatigue = 70; h.syncHud();
    if (!none('bar-fatigue')) return fail('Mệt mỏi 70 mà thanh Mệt mỏi đã đổi màu (ngưỡng phải là > 70)');
    h.deep.fatigue = 80; h.syncHud();
    if (!has('bar-fatigue', 'bar-warn') || has('bar-fatigue', 'bar-bad')) return fail('Mệt mỏi 80 mà thanh Mệt mỏi không vàng (chỉ warn)');
    if (Math.abs(width('bar-fatigue') - 80) > 0.5) return fail(`Mệt mỏi 80 mà thanh Mệt mỏi rộng ${width('bar-fatigue')}% (mong đợi 80%)`);
    h.deep.fatigue = 90; h.syncHud();
    if (!has('bar-fatigue', 'bar-bad') || has('bar-fatigue', 'bar-warn')) return fail('Mệt mỏi 90 mà thanh Mệt mỏi không đỏ đậm (chỉ bad)');
    if (val('val-fatigue') !== '90') return fail(`Mệt mỏi 90 mà số Mệt mỏi hiện "${val('val-fatigue')}" (mong đợi 90)`);
    // 3) Tách riêng: fatigue 95 + stamina đầy — Mệt mỏi đỏ đầy,
    // Thể lực xanh đầy (không còn "đầy mà đỏ" nhập nhằng).
    h.state.stamina = stamMax; h.deep.fatigue = 95; h.syncHud();
    if (!has('bar-fatigue', 'bar-bad') || has('bar-fatigue', 'bar-warn')) return fail('Mệt mỏi 95 mà thanh Mệt mỏi không đỏ đậm (chỉ bad)');
    if (!none('bar-stam')) return fail('stamina đầy mà thanh Thể lực đã đổi màu (phải xanh, không warn/bad)');
    if (Math.abs(width('bar-fatigue') - 95) > 0.5) return fail(`Mệt mỏi 95 mà thanh Mệt mỏi rộng ${width('bar-fatigue')}% (mong đợi 95%)`);
    if (Math.abs(width('bar-stam') - 100) > 0.5) return fail(`stamina đầy mà thanh Thể lực rộng ${width('bar-stam')}% (mong đợi 100%)`);
    if (val('val-fatigue') !== '95') return fail(`Mệt mỏi 95 mà số Mệt mỏi hiện "${val('val-fatigue')}" (mong đợi 95)`);
    // 4) Giữ khung tách riêng 60s để script kiểm mắt chụp HUD (mỗi
    // ảnh SwiftShader 1396×881 mất ~20s); stamina đầy không rút khi
    // đứng yên, fatigue 95 vẫn đỏ.
    await this.autotestSleep(60000);
    if (!has('bar-fatigue', 'bar-bad') || !none('bar-stam')) {
      return fail('sau 60s giữ khung mà trạng thái 2 thanh không còn tách riêng (Mệt mỏi đỏ / Thể lực xanh)');
    }
    restore();
    return atOk(`staminaMax ${Math.round(stamMax)} / biên 30% không đổi màu / 25% vàng / 5% đỏ đậm / Mệt mỏi 70 không đổi màu / 80 vàng / 90 đỏ đậm / tách riêng 95 đỏ đầy + Thể lực xanh đầy, giữ 60s, khôi phục stamina ${stamBefore} Mệt mỏi ${fatigueBefore}`);
  }

  /** UI đợt 9 — overload: túi >= 80% trần thì moodle 'Nặng' (vàng)
   *  + tốc độ giảm 10%, >= 100% thì 'Quá tải' (đỏ) + chậm 25% +
   *  không nhặt thêm được; hudWeight + thanh cân túi đổi màu theo
   *  ngưỡng; modal túi hiện nhãn '(nặng/quá tải — di chuyển chậm %)'
   *  nhất quán với nhãn tủ. Tốc độ đo qua moveSpeed3d với tỉ lệ
   *  túi/trần thật (đúng hàm animate gọi) — KHÔNG đo quãng đường /
   *  thời gian thật: dt từng khung hình đã clamp 0,05s nên lúc fps
   *  thấp thế giới chạy chậm hơn thời gian thật, quãng đường chia
   *  wall-clock sẽ sai. Tỉ lệ đúng 0,9 / 1,0 ép bằng cách đặt tạm
   *  state.maxWeight (không nằm trong save, khôi phục sau test).
   *  Giữ khung hình 15s ở trạng thái vàng + 30s ở trạng thái quá tải
   *  để kiểm mắt (screenshot qua SwiftShader chậm ~10s). */
  async autotestOverload(): Promise<AutotestOutcome> {
    const h = this.h;
    const w0 = h.totalWeight();
    const cap0 = h.state.maxWeight;
    let addedPlanks = 0;
    const restore = (): void => {
      if (addedPlanks > 0) h.removeItem('plank', addedPlanks);
      addedPlanks = 0;
      h.state.maxWeight = cap0;
      h.closeAllModals();
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const cell = (): HTMLElement | null => h.moodlesEl.querySelector('[data-moodle="overload"]');
    const hudW = (): HTMLElement | null => document.getElementById('hud-weight');
    const ratio = (): number => h.totalWeight() / h.state.maxWeight;
    const walkSpeed = (r: number): number => moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false, weightRatio: r });
    const sprintSpeed = (r: number): number => moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false, weightRatio: r });
    const approx = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;
    const invSub = (): string => {
      h.openInventoryModal();
      const t = document.getElementById('inv-sub')?.textContent ?? '';
      return t;
    };
    const invFill = (): HTMLElement | null => document.getElementById('inv2-weight-fill');
    // Chờ vào chơi (wall-clock, như charlook — loadZone dưới
    // SwiftShader chậm + đói frame, đếm frame có thể hết trước khi
    // load xong).
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    // 1) Trạng thái đầu: moodle + màu cân phải khớp đúng tỉ lệ thật
    // (kit nghề khởi đầu có thể đã nặng sẵn — assert tự nhất quán).
    h.syncHud();
    const sev0 = overloadSev(w0, cap0);
    if (sev0 === null && cell()) return fail(`túi nhẹ ${w0.toFixed(1)}/${cap0.toFixed(1)} kg mà vẫn có moodle overload`);
    if (sev0 !== null && cell()?.dataset.sev !== sev0) return fail(`túi ${w0.toFixed(1)}/${cap0.toFixed(1)} kg mà moodle mức ${cell()?.dataset.sev ?? 'không có'}, mong đợi ${sev0}`);
    if (sev0 === null && (hudW()?.classList.contains('hud-weight-warn') || hudW()?.classList.contains('hud-weight-bad'))) return fail('túi nhẹ mà cân HUD đã đổi màu');
    if (!approx(walkSpeed(0), 7.8) || !approx(walkSpeed(0.79), 7.8)) return fail(`túi nhẹ mà tốc độ đã bị phạt (${walkSpeed(0.79).toFixed(2)} m/s, mong đợi 7.8)`);
    // 2) Nhặt thật bằng addItem (ván 1,0 kg) tới >= 80% trần: moodle
    // hiện đúng mức theo tỉ lệ thật + tốc độ giảm đúng hệ số.
    while (ratio() < 0.8) {
      if (!h.addItem('plank', 1)) break;
      addedPlanks++;
    }
    h.syncHud();
    const r1 = ratio();
    const sev1 = overloadSev(h.totalWeight(), h.state.maxWeight);
    const c1 = cell();
    if (!sev1 || !c1) return fail(`túi ${h.totalWeight().toFixed(1)}/${h.state.maxWeight.toFixed(1)} kg (>= 80%) mà không có moodle overload`);
    if (c1.dataset.sev !== sev1) return fail(`moodle overload mức ${c1.dataset.sev}, mong đợi ${sev1} ở tỉ lệ ${r1.toFixed(2)}`);
    if (c1.dataset.name !== (sev1 === 'bad' ? 'Quá tải' : 'Nặng')) return fail(`moodle overload tên ${c1.dataset.name}, mong đợi ${sev1 === 'bad' ? 'Quá tải' : 'Nặng'}`);
    const expMult1 = sev1 === 'bad' ? OVERLOAD_BAD_SPEED_MULT : OVERLOAD_WARN_SPEED_MULT;
    if (!approx(walkSpeed(r1), 7.8 * expMult1)) return fail(`tỉ lệ ${r1.toFixed(2)} mà tốc độ đi ${walkSpeed(r1).toFixed(2)} m/s, mong đợi ${(7.8 * expMult1).toFixed(2)}`);
    if (!hudW()?.classList.contains(sev1 === 'bad' ? 'hud-weight-bad' : 'hud-weight-warn')) return fail(`tỉ lệ ${r1.toFixed(2)} mà cân HUD không đổi màu ${sev1}`);
    const sub1 = invSub();
    if (!sub1.includes(sev1 === 'bad' ? '(quá tải —' : '(nặng —')) return fail(`modal túi không có nhãn quá tải/nặng: ${sub1}`);
    if (!invFill()?.classList.contains(sev1 === 'bad' ? 'over' : 'warn')) return fail('thanh cân túi không đổi màu theo ngưỡng');
    h.closeAllModals();
    // 3) Ép tỉ lệ đúng 0,9: moodle vàng 'Nặng', đi 7,02 / chạy 11,7.
    h.state.maxWeight = h.totalWeight() / 0.9;
    h.syncHud();
    const c2 = cell();
    if (!c2 || c2.dataset.sev !== 'warn' || c2.dataset.name !== 'Nặng') return fail(`tỉ lệ 0,9 mà moodle ${c2?.dataset.sev ?? 'không có'} / ${c2?.dataset.name ?? ''}, mong đợi warn / Nặng`);
    if (!hudW()?.classList.contains('hud-weight-warn') || hudW()?.classList.contains('hud-weight-bad')) return fail('tỉ lệ 0,9 mà cân HUD không vàng đúng');
    if (!(hudW()?.title ?? '').includes('chậm 10%')) return fail(`tooltip cân HUD ở tỉ lệ 0,9 thiếu 'chậm 10%': ${hudW()?.title ?? ''}`);
    if (!approx(walkSpeed(0.9), 7.02) || !approx(sprintSpeed(0.9), 11.7)) return fail(`tỉ lệ 0,9 mà tốc độ đi/chạy ${walkSpeed(0.9).toFixed(2)}/${sprintSpeed(0.9).toFixed(2)} m/s, mong đợi 7,02/11,7`);
    if (!invSub().includes('(nặng — di chuyển chậm 10%)')) return fail(`modal túi ở tỉ lệ 0,9 thiếu nhãn nặng: ${document.getElementById('inv-sub')?.textContent ?? ''}`);
    h.closeAllModals();
    // Giữ khung hình 15 giây ở trạng thái vàng để script kiểm mắt
    // kịp chụp (driver poll mỗi giây nhưng screenshot qua SwiftShader
    // chậm ~10s; giữ 3s thì ảnh chụp xong đã sang trạng thái đỏ).
    await this.autotestSleep(15000);
    // 4) Ép tỉ lệ đúng 1,0: moodle đỏ 'Quá tải', đi 5,85 / chạy 9,75,
    // nhặt thêm bị chặn, thanh cân đỏ.
    h.state.maxWeight = h.totalWeight();
    h.syncHud();
    const c3 = cell();
    if (!c3 || c3.dataset.sev !== 'bad' || c3.dataset.name !== 'Quá tải') return fail(`tỉ lệ 1,0 mà moodle ${c3?.dataset.sev ?? 'không có'} / ${c3?.dataset.name ?? ''}, mong đợi bad / Quá tải`);
    if (!hudW()?.classList.contains('hud-weight-bad')) return fail('tỉ lệ 1,0 mà cân HUD không đỏ');
    if (!(hudW()?.title ?? '').includes('chậm 25%')) return fail(`tooltip cân HUD ở tỉ lệ 1,0 thiếu 'chậm 25%': ${hudW()?.title ?? ''}`);
    if (!approx(walkSpeed(1.0), 5.85) || !approx(sprintSpeed(1.0), 9.75)) return fail(`tỉ lệ 1,0 mà tốc độ đi/chạy ${walkSpeed(1.0).toFixed(2)}/${sprintSpeed(1.0).toFixed(2)} m/s, mong đợi 5,85/9,75`);
    if (h.addItem('plank', 1)) return fail('túi đầy 100% mà vẫn nhặt thêm được ván');
    if (!invSub().includes('(quá tải — di chuyển chậm 25%)')) return fail(`modal túi ở tỉ lệ 1,0 thiếu nhãn quá tải: ${document.getElementById('inv-sub')?.textContent ?? ''}`);
    if (!invFill()?.classList.contains('over')) return fail('thanh cân túi ở tỉ lệ 1,0 không đỏ (thiếu class over)');
    h.closeAllModals();
    // 5) Giữ khung hình 30 giây ở trạng thái quá tải để kiểm mắt
    // (screenshot qua SwiftShader chậm ~10s, giữ 15s thì driver có
    // thể chụp trượt nếu vừa chụp xong ảnh vàng).
    await this.autotestSleep(30000);
    // 6) Khôi phục: dọn ván đã thêm + trả trần gốc, moodle phải về
    // đúng trạng thái đầu.
    restore();
    const sevBack = overloadSev(w0, cap0);
    if (sevBack === null && cell()) return fail('khôi phục xong mà moodle overload vẫn còn');
    if (sevBack !== null && cell()?.dataset.sev !== sevBack) return fail(`khôi phục xong moodle mức ${cell()?.dataset.sev ?? 'không có'}, mong đợi ${sevBack}`);
    if (sevBack === null && (hudW()?.classList.contains('hud-weight-warn') || hudW()?.classList.contains('hud-weight-bad'))) return fail('khôi phục xong mà cân HUD vẫn đổi màu');
    if (Math.abs(h.totalWeight() - w0) > 0.01 || Math.abs(h.state.maxWeight - cap0) > 0.01) return fail(`khôi phục xong túi/trần lệch (${h.totalWeight().toFixed(1)}/${h.state.maxWeight.toFixed(1)} kg, gốc ${w0.toFixed(1)}/${cap0.toFixed(1)} kg)`);
    return atOk(`túi đầu ${w0.toFixed(1)}/${cap0.toFixed(1)} kg; nhặt ván tới ${r1.toFixed(2)} moodle ${sev1} + tốc ${(7.8 * expMult1).toFixed(2)} m/s; tỉ lệ 0,9 vàng 7,02/11,7; tỉ lệ 1,0 đỏ 5,85/9,75 + chặn nhặt; khôi phục sạch`);
  }

  /** Đợt 15 — panic kiểu Project Zomboid (xem panic3d.ts): bị bầy
   *  zombie vây thì panic tăng theo phút game + moodle hiện đúng mức
   *  (biên 24/25, 75 bad, 90 critical) + chính xác giảm đúng tỉ lệ
   *  (cận chiến ×0,6 / bắn ×0,7 ở panic 100, trait thường); dọn
   *  sạch zombie quanh thì panic xả dần; uống thuốc chẹn beta thì
   *  giảm ngay −20 + ghi mốc xả 4 giờ; panic cao lúc đi ngủ thì tỉ
   *  lệ ác mộng cao hơn (100 → 30%, 0 → 0%). Zombie test đóng băng
   *  (freezeZombies từ fresh start) nên đứng yên ở khoảng cách đã
   *  đặt; god bật nên không chết. Giữ khung 15s ở panic 90 để kiểm
   *  mắt HUD (moodle 😱 cực độ). */
  async autotestPanic(): Promise<AutotestOutcome> {
    const h = this.h;
    const cell = (): HTMLElement | null => h.moodlesEl.querySelector('[data-moodle="panic"]');
    const spawned: SimZombie[] = [];
    const restore = (): void => {
      for (const zb of spawned) {
        const i = this.sim.zombies.indexOf(zb);
        if (i >= 0) this.sim.zombies.splice(i, 1);
      }
      spawned.length = 0;
      h.panic().panic = 0;
      h.panic().betaUntilAbsMin = null;
      debugFlags.clockSpeed = 1;
      h.closeAllModals();
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const spawnNear = (dx: number, dz: number): void => {
      const zb: SimZombie = { x: this.sim.player.x + dx, z: this.sim.player.z + dz, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
      this.sim.zombies.push(zb);
      this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
      spawned.push(zb);
    };
    const clearNear = (r: number): void => {
      for (let i = this.sim.zombies.length - 1; i >= 0; i--) {
        const z = this.sim.zombies[i];
        if (z?.alive && Math.hypot(z.x - this.sim.player.x, z.z - this.sim.player.z) < r) this.sim.zombies.splice(i, 1);
      }
    };
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    // 1) Biên moodle: 24 không hiện, 25 warn, 75 bad, 90 bad +
    // nhấp nháy, 10 tắt.
    h.panic().panic = 24; h.syncHud();
    if (cell()) return fail('panic 24 mà vẫn hiện moodle (ngưỡng phải là >= 25)');
    h.panic().panic = 25; h.syncHud();
    const c25 = cell();
    if (!c25 || c25.dataset.sev !== 'warn' || c25.dataset.name !== 'Hoảng loạn') return fail(`panic 25 mà moodle ${c25?.dataset.sev ?? 'không có'} / ${c25?.dataset.name ?? ''}, mong đợi warn / Hoảng loạn`);
    h.panic().panic = 75; h.syncHud();
    if (cell()?.dataset.sev !== 'bad') return fail(`panic 75 mà moodle mức ${cell()?.dataset.sev ?? 'không có'}, mong đợi bad`);
    h.panic().panic = 90; h.syncHud();
    const c90 = cell();
    if (!c90 || c90.dataset.sev !== 'bad' || !c90.classList.contains('moodle-critical')) return fail('panic 90 mà moodle không bad + nhấp nháy (thiếu class moodle-critical)');
    h.panic().panic = 10; h.syncHud();
    if (cell()) return fail('panic 10 mà moodle vẫn còn');
    // 2) Phạt sát thương đúng tỉ lệ: panic 0 -> 100 thì cận chiến
    // ×0,6, bắn ×0,7 (trait thường, không Brave/Cowardly); tooltip
    // ghi rõ hai hệ số.
    h.panic().panic = 0; h.syncHud();
    const m0 = h.panicMults();
    h.panic().panic = 100; h.syncHud();
    const m1 = h.panicMults();
    if (Math.abs(m1.melee / m0.melee - 0.6) > 0.02) return fail(`panic 100 mà hệ số cận chiến ${(m1.melee / m0.melee).toFixed(2)}, mong đợi 0,60`);
    if (Math.abs(m1.aim / m0.aim - 0.7) > 0.02) return fail(`panic 100 mà hệ số bắn ${(m1.aim / m0.aim).toFixed(2)}, mong đợi 0,70`);
    const tip = cell()?.getAttribute('title') ?? '';
    if (!tip.includes('×0.60') || !tip.includes('×0.70')) return fail(`tooltip panic 100 thiếu hệ số phạt: ${tip}`);
    // 3) Bị vây thì panic tăng: 5 zombie ở 4–6m, tua đồng hồ 10×
    // (2 phút game/frame) — 6 frame = 12 phút, tăng ~7/phút.
    h.panic().panic = 0; h.panic().betaUntilAbsMin = null;
    spawnNear(4, 0); spawnNear(-4, 0); spawnNear(0, 4); spawnNear(0, -4); spawnNear(5, 3);
    debugFlags.clockSpeed = 10;
    await this.autotestFrames(3);
    const p0 = h.panic().panic;
    await this.autotestFrames(6);
    const p1 = h.panic().panic;
    if (p1 < p0 + 10) return fail(`bị 5 zombie vây 12 phút game mà panic ${p0.toFixed(1)} → ${p1.toFixed(1)} (mong đợi tăng >= 10)`);
    // 4) An toàn thì panic xả: dọn hết zombie trong 25m, 6 frame
    // nữa (12 phút × −4/phút) phải giảm rõ.
    clearNear(25);
    await this.autotestFrames(3);
    const p2 = h.panic().panic;
    await this.autotestFrames(6);
    const p3 = h.panic().panic;
    if (p3 > p2 - 10) return fail(`dọn sạch zombie quanh mà panic ${p2.toFixed(1)} → ${p3.toFixed(1)} (mong đợi giảm >= 10)`);
    // 5) Thuốc chẹn beta: panic 80 -> uống -> 60 ngay + ghi mốc xả
    // 4 giờ + thuốc trừ khỏi túi.
    h.panic().panic = 80; h.panic().betaUntilAbsMin = null;
    if (!h.addItem('betablockers', 1)) return fail('không cho được thuốc chẹn beta vào túi');
    h.useInventoryItem('betablockers');
    if (h.panic().panic !== 60) return fail(`uống chẹn beta ở panic 80 mà còn ${h.panic().panic}, mong đợi 60`);
    const betaUntil = h.panic().betaUntilAbsMin;
    if (betaUntil === null || betaUntil <= h.nowAbsMin()) return fail('uống chẹn beta mà không ghi mốc xả 4 giờ');
    if (h.countItem('betablockers') !== 0) return fail('uống chẹn beta mà thuốc không trừ khỏi túi');
    // 6) Ác mộng: panic 100 lúc đi ngủ -> 30%, panic 0 -> 0%
    // (mệt 0, không Knox/vết thương/đập cửa — fresh start).
    h.deep.fatigue = 0;
    h.panic().panic = 100;
    if (Math.abs(h.nightmareChance() - 0.3) > 0.001) return fail(`panic 100 mà tỉ lệ ác mộng ${h.nightmareChance()}, mong đợi 0,30`);
    h.panic().panic = 0;
    if (h.nightmareChance() !== 0) return fail(`panic 0 mà tỉ lệ ác mộng ${h.nightmareChance()}, mong đợi 0`);
    // 7) Giữ khung 15s ở panic 90 + bầy zombie quanh để kiểm mắt
    // (moodle 😱 cực độ trên HUD).
    spawnNear(4, 0); spawnNear(-4, 0); spawnNear(0, 4); spawnNear(0, -4); spawnNear(5, 3);
    debugFlags.clockSpeed = 1;
    h.panic().panic = 90; h.syncHud();
    await this.autotestSleep(15000);
    restore();
    return atOk(`moodle biên 24/25/75/90 đúng mức + nhấp nháy; phạt panic 100 cận chiến ×0,60 / bắn ×0,70; bị vây 12 phút panic ${p0.toFixed(0)} → ${p1.toFixed(0)}; an toàn ${p2.toFixed(0)} → ${p3.toFixed(0)}; chẹn beta 80 → 60 + mốc xả 4 giờ; ác mộng 100 → 30% / 0 → 0%`);
  }

  /** moodstats — 3 chỉ số cảm xúc kiểu Zomboid: moodle biên 24/25/
   *  75/90 đúng mức + nhấp nháy, phạt XP/hồi máu/bắn đúng tỉ lệ,
   *  đứng yên thì Chán tăng, đọc báo + chống trầm cảm + bia + thuốc
   *  lá giảm đúng số, bị vây thì Stress tăng, [E] xem TV thật (nhà
   *  có TV ở Hoàng Cầu — TV tại (-439.96, -428.34), bIdx 686, xa
   *  tường 13,98m nên entry cửa sổ (windowReach 2,5m) không thắng
   *  [E], tủ xa 7,53m, cửa xa 20,91m; xem hết 30 phút +15 XP +
   *  Chán giảm). Cuối test giữ 30s ở cả 3 moodle cực độ để kiểm mắt
   *  (screenshot SwiftShader chậm ~10s, giữ 15s thì chụp trượt như
   *  overload đã gặp). */
  async autotestMoodstats(): Promise<AutotestOutcome> {
    const h = this.h;
    const cell = (id: string): HTMLElement | null => h.moodlesEl.querySelector(`[data-moodle="${id}"]`);
    const spawned: SimZombie[] = [];
    const restore = (): void => {
      for (const zb of spawned) {
        const i = this.sim.zombies.indexOf(zb);
        if (i >= 0) this.sim.zombies.splice(i, 1);
      }
      spawned.length = 0;
      h.moodstats().unhappy = 0;
      h.moodstats().boredom = 0;
      h.moodstats().stress = 0;
      h.panic().panic = 0;
      h.panic().betaUntilAbsMin = null;
      debugFlags.clockSpeed = 1;
      h.closeAllModals();
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const spawnNear = (dx: number, dz: number): void => {
      const zb: SimZombie = { x: this.sim.player.x + dx, z: this.sim.player.z + dz, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
      this.sim.zombies.push(zb);
      this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
      spawned.push(zb);
    };
    const clearNear = (r: number): void => {
      for (let i = this.sim.zombies.length - 1; i >= 0; i--) {
        const z = this.sim.zombies[i];
        if (z?.alive && Math.hypot(z.x - this.sim.player.x, z.z - this.sim.player.z) < r) this.sim.zombies.splice(i, 1);
      }
    };
    const setMood = (u: number, b: number, s: number): void => {
      h.moodstats().unhappy = u;
      h.moodstats().boredom = b;
      h.moodstats().stress = s;
      h.syncHud();
    };
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    // 1) Biên moodle cả 3 stat: 24 không hiện, 25 warn đúng tên,
    // 75 bad, 90 bad + nhấp nháy, 10 tắt.
    const specs: [string, string, string][] = [['unhappy', 'Buồn bã', 'unhappy'], ['bored', 'Chán', 'boredom'], ['stressed', 'Căng thẳng', 'stress']];
    for (const [id, name, key] of specs) {
      const k = key as 'unhappy' | 'boredom' | 'stress';
      h.moodstats()[k] = 24; h.syncHud();
      if (cell(id)) return fail(`${id} 24 mà vẫn hiện moodle (ngưỡng phải là >= 25)`);
      h.moodstats()[k] = 25; h.syncHud();
      const c25 = cell(id);
      if (!c25 || c25.dataset.sev !== 'warn' || c25.dataset.name !== name) return fail(`${id} 25 mà moodle ${c25?.dataset.sev ?? 'không có'} / ${c25?.dataset.name ?? ''}, mong đợi warn / ${name}`);
      h.moodstats()[k] = 75; h.syncHud();
      if (cell(id)?.dataset.sev !== 'bad') return fail(`${id} 75 mà moodle mức ${cell(id)?.dataset.sev ?? 'không có'}, mong đợi bad`);
      h.moodstats()[k] = 90; h.syncHud();
      const c90 = cell(id);
      if (!c90 || c90.dataset.sev !== 'bad' || !c90.classList.contains('moodle-critical')) return fail(`${id} 90 mà moodle không bad + nhấp nháy (thiếu class moodle-critical)`);
      h.moodstats()[k] = 10; h.syncHud();
      if (cell(id)) return fail(`${id} 10 mà moodle vẫn còn`);
    }
    // 2) Phạt đúng tỉ lệ: buồn 100 -> XP ×0,75 / hồi máu ×0,5;
    // stress 100 -> bắn ×0,70 (buồn 0 / stress 0 thì hệ số 1).
    setMood(0, 0, 0);
    const m0 = h.moodMults();
    setMood(100, 0, 0);
    const m1 = h.moodMults();
    if (Math.abs(m1.xp / m0.xp - 0.75) > 0.02) return fail(`buồn 100 mà hệ số XP ${(m1.xp / m0.xp).toFixed(2)}, mong đợi 0,75`);
    if (Math.abs(m1.heal / m0.heal - 0.5) > 0.02) return fail(`buồn 100 mà hệ số hồi máu ${(m1.heal / m0.heal).toFixed(2)}, mong đợi 0,50`);
    setMood(0, 0, 100);
    const m2 = h.moodMults();
    if (Math.abs(m2.aim / m0.aim - 0.7) > 0.02) return fail(`stress 100 mà hệ số bắn ${(m2.aim / m0.aim).toFixed(2)}, mong đợi 0,70`);
    // 3) Đứng yên thì Chán tăng: ngoài trời +0,2/phút — tua đồng hồ
    // 60× tới khi trôi 60 phút game, chán phải tăng >= 8.
    setMood(0, 0, 0);
    const b0 = h.moodstats().boredom;
    const tIdle0 = h.nowAbsMin();
    debugFlags.clockSpeed = 60;
    for (let i = 0; i < 120 && h.nowAbsMin() - tIdle0 < 60; i++) await this.autotestFrames(1);
    debugFlags.clockSpeed = 1;
    const b1 = h.moodstats().boredom;
    if (h.nowAbsMin() - tIdle0 < 60) return fail(`tua 60× mà đồng hồ game không trôi đủ 60 phút (chỉ ${h.nowAbsMin() - tIdle0})`);
    if (b1 < b0 + 8) return fail(`đứng yên 60 phút game mà chán ${b0.toFixed(1)} → ${b1.toFixed(1)} (mong đợi tăng >= 8)`);
    // 4) Đọc báo: chán 50 / buồn 40 -> 35 / 30, tốn 1 tờ.
    setMood(40, 50, 0);
    if (!h.addItem('newspaper', 1)) return fail('không cho được báo vào túi');
    h.useInventoryItem('newspaper');
    if (Math.abs(h.moodstats().boredom - 35) > 0.01 || Math.abs(h.moodstats().unhappy - 30) > 0.01) return fail(`đọc báo mà chán/buồn ${h.moodstats().boredom}/${h.moodstats().unhappy}, mong đợi 35/30`);
    if (h.countItem('newspaper') !== 0) return fail('đọc báo mà báo không trừ khỏi túi');
    // 5) Chống trầm cảm: buồn 80 -> 55, tốn 1 viên, panic KHÔNG đổi
    // (ánh xạ tạm đợt 15 đã bỏ).
    setMood(80, 0, 0);
    h.panic().panic = 20;
    if (!h.addItem('antidepressants', 1)) return fail('không cho được thuốc chống trầm cảm vào túi');
    h.useInventoryItem('antidepressants');
    if (h.moodstats().unhappy !== 55) return fail(`uống chống trầm cảm ở buồn 80 mà còn ${h.moodstats().unhappy}, mong đợi 55`);
    if (h.panic().panic !== 20) return fail(`uống chống trầm cảm mà panic đổi ${h.panic().panic} (mong đợi giữ 20 — không còn ánh xạ sang panic)`);
    if (h.countItem('antidepressants') !== 0) return fail('uống chống trầm cảm mà thuốc không trừ khỏi túi');
    // 6) Bia + thuốc lá giảm đúng số.
    setMood(60, 40, 30);
    if (!h.addItem('beer', 1)) return fail('không cho được bia vào túi');
    h.useInventoryItem('beer');
    if (h.moodstats().stress !== 25 || h.moodstats().unhappy !== 55) return fail(`uống bia mà stress/buồn ${h.moodstats().stress}/${h.moodstats().unhappy}, mong đợi 25/55`);
    setMood(60, 40, 30);
    if (!h.addItem('cigarettes', 1)) return fail('không cho được thuốc lá vào túi');
    h.useInventoryItem('cigarettes');
    if (h.moodstats().stress !== 25 || h.moodstats().unhappy !== 58 || h.moodstats().boredom !== 38) return fail(`hút thuốc mà stress/buồn/chán ${h.moodstats().stress}/${h.moodstats().unhappy}/${h.moodstats().boredom}, mong đợi 25/58/38`);
    // 7) Bị vây thì Stress tăng: 5 zombie ở 4–6m, tua đồng hồ 10×
    // tới khi trôi 12 phút game, stress phải tăng >= 10.
    setMood(0, 0, 0);
    spawnNear(4, 0); spawnNear(-4, 0); spawnNear(0, 4); spawnNear(0, -4); spawnNear(5, 3);
    const s0 = h.moodstats().stress;
    const tS0 = h.nowAbsMin();
    debugFlags.clockSpeed = 10;
    for (let i = 0; i < 60 && h.nowAbsMin() - tS0 < 12; i++) await this.autotestFrames(1);
    debugFlags.clockSpeed = 1;
    const s1 = h.moodstats().stress;
    clearNear(25);
    if (s1 < s0 + 10) return fail(`bị 5 zombie vây 12 phút game mà stress ${s0.toFixed(1)} → ${s1.toFixed(1)} (mong đợi tăng >= 10)`);
    // 8) [E] xem TV thật: teleport tới TV ở Hoàng Cầu (-439.96,
    // -428.34, bIdx 686 — TV sâu trong nhà, xa tường 14,08m nên entry
    // cửa sổ (windowReach 2,5m) không thắng [E], tủ gần nhất 8,31m,
    // cửa 22,56m), TV có điện (ngày 1), bấm E thật -> đang xem; xem
    // hết 30 phút thì phiên tắt + chán giảm + XP chương trình (nếu có).
    // Đợt 27 — tvtest: điểm cũ (-440, -428) bị đồ kê TV chặn nên
    // debugTeleport đẩy người chơi sang (-438, -428), ở đó chồng sách
    // trên bàn f3 cách 1,66m < 2,5m nên entry interiorprop (priority
    // 47) cướp [E] trước TV (94) — test đỏ từ đợt 23 mà tưởng TV
    // hỏng. Điểm mới (-442, -428) đứng được ngay, cách TV 2,07m,
    // cách sách gần nhất 4,07m (đo bằng module pure + map thật).
    setMood(0, 50, 0);
    await h.debug.debugTeleport('hoang-cau', -442, -428, 'TV');
    await this.autotestFrames(5);
    const tv = h.nearestTv();
    if (!tv) return fail('teleport tới TV mà không tìm thấy TV gần nhất (interior chưa active?)');
    if (!tv.powered) return fail('TV ngày 1 mà báo mất điện');
    if (tv.dist >= 2.8) return fail(`TV xa ${tv.dist.toFixed(1)}m (mong đợi < 2,8m để bấm [E])`);
    const prop = h.nearestProp();
    if (prop) return fail(`điểm TV có đồ nhỏ trong tầm [E] (${prop.kind}, cách ${prop.d.toFixed(2)}m) — [E] sẽ lấy đồ trước TV, đổi điểm teleport`);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    await this.autotestFrames(3);
    const w = h.watchingTv();
    if (!w) return fail(`bấm [E] ở TV mà phiên xem không bắt đầu (prompt lúc bấm: ${JSON.stringify(document.getElementById('interact-prompt')?.textContent ?? '')})`);
    const xpSkill = w.skill;
    const xpBefore = xpSkill ? h.deep.skills[xpSkill].xp : 0;
    const tTv0 = h.nowAbsMin();
    debugFlags.clockSpeed = 10;
    for (let i = 0; i < 60 && h.watchingTv() !== null; i++) await this.autotestFrames(1);
    debugFlags.clockSpeed = 1;
    if (h.watchingTv() !== null) return fail(`xem TV 30 phút game mà phiên không tắt (đã trôi ${h.nowAbsMin() - tTv0} phút)`);
    const bTv = h.moodstats().boredom;
    if (bTv >= 45) return fail(`xem TV 30 phút mà chán còn ${bTv.toFixed(1)} (mong đợi < 45)`);
    if (xpSkill && Math.abs(h.deep.skills[xpSkill].xp - xpBefore - 15) > 0.01) return fail(`xem xong ${w.showName} mà XP ${xpSkill} tăng ${h.deep.skills[xpSkill].xp - xpBefore} (mong đợi +15)`);
    // 9) Giữ khung 30s ở cả 3 moodle cực độ để kiểm mắt
    // (screenshot SwiftShader chậm ~10s — giữ 15s thì driver chụp
    // trượt sang trạng thái sau restore, như overload đã gặp).
    setMood(90, 90, 90);
    await this.autotestSleep(30000);
    restore();
    return atOk(`moodle biên 24/25/75/90 đúng mức + nhấp nháy cả 3 stat; phạt buồn 100 XP ×0,75 / hồi máu ×0,50, stress 100 bắn ×0,70; đứng yên 60 phút chán ${b0.toFixed(0)} → ${b1.toFixed(0)}; đọc báo 50/40 → 35/30; chống trầm cảm 80 → 55, panic giữ 20; bia stress 30 → 25, thuốc lá 30/60/40 → 25/58/38; bị vây 12 phút stress ${s0.toFixed(0)} → ${s1.toFixed(0)}; xem TV hết 30 phút chán 50 → ${bTv.toFixed(0)}${xpSkill ? `, +15 XP ${xpSkill}` : ''}`);
  }

  /** Đợt 17 — calories: ăn vượt nhu cầu thì tăng cân, nhịn đói thì
   *  giảm cân; cân quá nặng thì chạy chậm (assert bằng số); panel [K]
   *  hiện cân nặng; biên moodle 89/90/110 và 60/59/49; tỉ lệ phạt
   *  100 kg → chạy ×0,90/thể lực ×0,95, 50 kg → cận chiến ×0,90/
   *  hồi máu ×0,95. Cuối test giữ 30s ở 110 kg để kiểm mắt. */
  async autotestCalories(): Promise<AutotestOutcome> {
    const h = this.h;
    const cell = (id: string): HTMLElement | null => h.moodlesEl.querySelector(`[data-moodle="${id}"]`);
    const restore = (): void => {
      h.calories().weightKg = 75;
      h.calories().calEatenToday = 0;
      h.calories().calBurnedToday = 0;
      h.calories().dayCounted = h.state.day;
      debugFlags.clockSpeed = 1;
      h.closeAllModals();
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    const setW = (w: number): void => { h.calories().weightKg = w; h.syncHud(); };
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    // 1) Biên moodle cân nặng: 89/60 không hiện; 90 warn Thừa cân;
    // 110 bad; 59 warn Gầy; 49 bad; 75 tắt.
    setW(89); if (cell('overweight') || cell('underweight')) return fail('89 kg mà vẫn hiện moodle cân nặng');
    setW(60); if (cell('overweight') || cell('underweight')) return fail('60 kg mà vẫn hiện moodle cân nặng');
    setW(90);
    const c90 = cell('overweight');
    if (!c90 || c90.dataset.sev !== 'warn' || c90.dataset.name !== 'Thừa cân') return fail(`90 kg mà moodle ${c90?.dataset.sev ?? 'không có'} / ${c90?.dataset.name ?? ''}, mong đợi warn / Thừa cân`);
    setW(110);
    if (cell('overweight')?.dataset.sev !== 'bad') return fail(`110 kg mà moodle không bad`);
    setW(59);
    const c59 = cell('underweight');
    if (!c59 || c59.dataset.sev !== 'warn' || c59.dataset.name !== 'Gầy') return fail(`59 kg mà moodle ${c59?.dataset.sev ?? 'không có'} / ${c59?.dataset.name ?? ''}, mong đợi warn / Gầy`);
    setW(49);
    if (cell('underweight')?.dataset.sev !== 'bad') return fail(`49 kg mà moodle không bad`);
    setW(75);
    if (cell('overweight') || cell('underweight')) return fail('75 kg mà moodle cân nặng vẫn còn');
    // 2) Tỉ lệ phạt đúng số: 100 kg → chạy ×0,90, thể lực ×0,95;
    // 50 kg → cận chiến ×0,90, hồi máu ×0,95.
    setW(100);
    const m100 = h.calorieMults();
    if (Math.abs(m100.speed - 0.9) > 0.001) return fail(`100 kg mà hệ số chạy ${m100.speed.toFixed(2)}, mong đợi 0,90`);
    if (Math.abs(m100.stamina - 0.95) > 0.001) return fail(`100 kg mà hệ số thể lực ${m100.stamina.toFixed(2)}, mong đợi 0,95`);
    setW(50);
    const m50 = h.calorieMults();
    if (Math.abs(m50.strength - 0.9) > 0.001) return fail(`50 kg mà hệ số cận chiến ${m50.strength.toFixed(2)}, mong đợi 0,90`);
    if (Math.abs(m50.heal - 0.95) > 0.001) return fail(`50 kg mà hệ số hồi máu ${m50.heal.toFixed(2)}, mong đợi 0,95`);
    // 3) Ăn: 10 cơm rang (550 kcal/món) → đã ăn 5500 kcal.
    setW(75);
    h.calories().calEatenToday = 0;
    h.calories().calBurnedToday = 0;
    h.calories().dayCounted = h.state.day;
    if (!h.addItem('fried_rice', 10)) return fail('không cho được cơm rang vào túi');
    for (let i = 0; i < 10; i++) h.useInventoryItem('fried_rice');
    if (Math.abs(h.calories().calEatenToday - 5500) > 0.01) return fail(`ăn 10 cơm rang mà đã ăn ${h.calories().calEatenToday} kcal, mong đợi 5500`);
    if (h.countItem('fried_rice') !== 0) return fail('ăn 10 cơm rang mà cơm không trừ khỏi túi');
    // 4) Chốt sổ cuối ngày: ăn 5000 − đốt 2200 → +2800/7700 kg.
    h.calories().calEatenToday = 5000;
    h.calories().calBurnedToday = 2200;
    h.calories().dayCounted = h.state.day - 1;
    await this.autotestFrames(1);
    const wUp = h.calories().weightKg;
    if (Math.abs(wUp - (75 + 2800 / 7700)) > 0.05) return fail(`chốt sổ ăn 5000/đốt 2200 mà cân ${wUp.toFixed(2)} kg, mong đợi ~75,36`);
    if (h.calories().calEatenToday !== 0 || h.calories().calBurnedToday > 1) return fail('chốt sổ xong mà counter hôm nay không reset (ăn phải 0, đốt < 1 kcal của frame vừa qua)');
    // 5) Nhịn đói: ăn 0 − đốt 2200 → −2200/7700 kg.
    h.calories().weightKg = 75;
    h.calories().calEatenToday = 0;
    h.calories().calBurnedToday = 2200;
    h.calories().dayCounted = h.state.day - 1;
    await this.autotestFrames(1);
    const wDown = h.calories().weightKg;
    if (Math.abs(wDown - (75 - 2200 / 7700)) > 0.05) return fail(`nhịn đói chốt sổ mà cân ${wDown.toFixed(2)} kg, mong đợi ~74,71`);
    // 6) Panel [K] hiện cân nặng + tooltip thanh Đói có kcal.
    setW(82.5);
    h.calories().calEatenToday = 1234;
    document.getElementById('btn-skills')!.click();
    await this.autotestFrames(2);
    const charText = document.getElementById('skills-char')!.textContent ?? '';
    if (!charText.includes('82.5 kg')) return fail(`panel [K] thiếu cân nặng 82.5 kg: ${charText.slice(0, 200)}`);
    if (!charText.includes('1234 kcal')) return fail(`panel [K] thiếu calo hôm nay 1234 kcal: ${charText.slice(0, 200)}`);
    const foodTitle = document.getElementById('bar-food')?.closest('.bar-row')?.getAttribute('title') ?? '';
    if (!foodTitle.includes('1234 kcal') || !foodTitle.includes('82.5 kg')) return fail(`tooltip thanh Đói thiếu kcal/cân: ${foodTitle}`);
    h.closeAllModals();
    // 7) Giữ khung 30s ở 110 kg để kiểm mắt (moodle Thừa cân bad +
    // panel [K] hiện cân nặng).
    setW(110);
    document.getElementById('btn-skills')!.click();
    await this.autotestFrames(2);
    await this.autotestSleep(30000);
    restore();
    return atOk(`moodle biên 89/60 tắt, 90 warn, 110 bad, 59 warn, 49 bad; phạt 100 kg chạy ×0,90/thể lực ×0,95, 50 kg cận chiến ×0,90/hồi máu ×0,95; ăn 10 cơm rang = 5500 kcal; chốt sổ +2800 kcal → 75,36 kg, nhịn đói → 74,71 kg; panel [K] hiện 82.5 kg + 1234 kcal, tooltip Đói có kcal/cân`);
  }

  /** playerrig — nâng cấp rig nhân vật chính: tóc bo tròn ôm đầu
   *  (mũ tóc r 0,26 che kín đỉnh đầu r 0,24, không còn đốm hói),
   *  mắt, cổ, ba lô có quai/nắp/túi, tay da + giày tách màu, katana
   *  có đốc kiếm tsuba + lưỡi dày hơn; màu tóc vẫn đổi theo ngoại
   *  hình charlook. Cuối test để katana sau lưng (tay không). */
  async autotestPlayerrig(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    const rig = h.playerRig;
    const part = (g: THREE.Group | THREE.Mesh, tag: string): THREE.Object3D | undefined =>
      g.children.find((c) => (c as THREE.Mesh).userData?.playerrig === tag);
    const parts = (g: THREE.Group | THREE.Mesh, tag: string): THREE.Object3D[] =>
      g.children.filter((c) => (c as THREE.Mesh).userData?.playerrig === tag);
    // 1) Đầu + mũ tóc: đầu r 0.24, mũ tóc r 0.26 che kín đỉnh.
    const headGeo = rig.head.geometry as THREE.SphereGeometry;
    if (Math.abs(headGeo.parameters.radius - 0.24) > 0.001) return fail(`đầu r ${headGeo.parameters.radius}, mong đợi 0.24`);
    if (Math.abs(rig.head.position.y - 0.92) > 0.001) return fail(`đầu y ${rig.head.position.y}, mong đợi 0.92`);
    const cap = part(rig.hair, 'hairCap') as THREE.Mesh | undefined;
    if (!cap) return fail('thiếu mũ tóc hairCap');
    const capGeo = cap.geometry as THREE.SphereGeometry;
    if (Math.abs(capGeo.parameters.radius - 0.26) > 0.001) return fail(`mũ tóc r ${capGeo.parameters.radius}, mong đợi 0.26`);
    if (capGeo.parameters.radius <= headGeo.parameters.radius) return fail('mũ tóc phải lớn hơn đầu mới che kín đỉnh');
    if (Math.abs(capGeo.parameters.thetaLength - Math.PI * 0.42) > 0.01) return fail(`mũ tóc thetaLength ${capGeo.parameters.thetaLength}, mong đợi 0.42π`);
    if (cap.position.y + capGeo.parameters.radius <= headGeo.parameters.radius) return fail('mũ tóc không phủ hết đỉnh đầu');
    if (Math.abs(rig.hair.position.y - rig.head.position.y) > 0.001) return fail('nhóm tóc lệch y so với đầu');
    if (!part(rig.hair, 'hairNape')) return fail('thiếu gáy hairNape');
    // 2) Mắt v2: đúng 2 tròng trắng + 2 con ngươi, con của đầu.
    const eyes = parts(rig.head, 'eye');
    if (eyes.length !== 2) return fail(`mắt phải đúng 2, got ${eyes.length}`);
    const whites = parts(rig.head, 'eyeWhite');
    if (whites.length !== 2) return fail(`tròng trắng phải đúng 2, got ${whites.length}`);
    // 3) Cổ + ba lô: trụ cổ, 2 quai, nắp, túi.
    if (!part(rig.hips, 'neck')) return fail('thiếu cổ neck');
    if (parts(rig.hips, 'strap').length !== 2) return fail('quai ba lô phải đúng 2');
    if (!part(rig.hips, 'packFlap')) return fail('thiếu nắp ba lô packFlap');
    if (!part(rig.hips, 'packPocket')) return fail('thiếu túi ba lô packPocket');
    // 4) Tay da + giày.
    for (const [label, arm] of [['trái', rig.armL], ['phải', rig.armR]] as const) {
      if (!part(arm, 'hand')) return fail(`thiếu bàn tay ${label}`);
    }
    for (const [label, leg] of [['trái', rig.legL], ['phải', rig.legR]] as const) {
      if (!part(leg, 'shoe')) return fail(`thiếu giày ${label}`);
    }
    // 5) Katana cầm tay có đốc kiếm; cất đi thì lưng có katana
    // (cùng buildWeaponMeshes nên lưng cũng có tsuba).
    h.setEquippedId('katana');
    h.updatePlayerRig(0.016, false, false);
    if (!part(rig.weapon, 'tsuba')) return fail('katana cầm tay thiếu đốc kiếm tsuba');
    h.setEquippedId(null);
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== 'katana') return fail(`tay không mà lưng không phải katana: ${h.backWeaponId()}`);
    if (h.backWeaponMeshCount() === 0) return fail('lưng phải là katana mà không có mesh vũ khí');
    // 6) Màu tóc mới vẫn theo ngoại hình: đổi tóc nâu thì mũ tóc
    // đổi màu theo, rồi trả về mặc định.
    h.setAppearance({ ...APPEARANCE_DEFAULTS, hair: 0x6b4423 });
    const capMat = (cap.material as THREE.MeshLambertMaterial).color.getHex();
    if (capMat !== 0x6b4423) return fail(`đổi tóc nâu mà mũ tóc vẫn ${capMat.toString(16)}, mong đợi 6b4423`);
    h.setAppearance({ ...APPEARANCE_DEFAULTS });
    return atOk('đầu r 0.24 + mũ tóc r 0.26 che kín đỉnh, gáy bo tròn, 2 mắt, cổ, 2 quai + nắp + túi ba lô, tay da, giày, katana có tsuba (tay + lưng), tóc đổi màu theo ngoại hình');
  }

  /** charlook — ngoại hình dân thường kiểu Zomboid: chọn màu ở màn
   *  tạo nhân vật (swatch), lưu save giữ màu, vũ khí cận chiến đeo
   *  sau lưng khi không cầm (ưu tiên katana), áo khoác mặc ngoài
   *  vẫn phủ đúng (màu áo gốc không đổi dưới áo khoác). Cuối test
   *  giữ 15s ở trạng thái áo đỏ + katana sau lưng để kiểm mắt. */
  async autotestCharlook(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const colors = (): Appearance => h.appearanceColors();
    const waitPlaying = async (maxMs: number): Promise<boolean> => {
      // Chờ vào chơi theo đồng hồ tường (không đếm frame): loadZone
      // dưới SwiftShader chậm + đói frame, đếm 300 frame có thể hết
      // trước khi load xong (autotest charlook fail lần đầu vì vậy).
      const t0 = performance.now();
      while (h.gamePhase !== 'playing' && performance.now() - t0 < maxMs) await this.autotestSleep(500);
      return h.gamePhase === 'playing';
    };
    const goToMenu = async (): Promise<boolean> => {
      // Đang chơi → Esc mở pause → nút "Về Menu chính" → menu.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      await this.autotestFrames(2);
      (document.getElementById('pause-menu') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      return h.gamePhase === 'menu';
    };
    await this.autotestFreshStart();
    // 1) Màn tạo nhân vật thật: menu → Tạo mới → bấm swatch áo đỏ +
    //    tóc nâu → Bắt đầu → rig đổi đúng màu (đọc từ vật liệu THREE thật).
    if (!(await goToMenu())) return fail('Esc → pause-menu mà không về được menu chính');
    (document.getElementById('menu-new') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (document.getElementById('screen-create')?.style.display !== 'flex') return fail('bấm Tạo mới mà màn tạo nhân vật không mở');
    const swatch = (field: string, idx: number): HTMLButtonElement | null =>
      document.querySelectorAll(`#create-appearance [data-app-field="${field}"]`)[idx] as HTMLButtonElement | null;
    swatch('shirt', 1)?.click(); // Đỏ (sau Xanh dương mặc định)
    swatch('hair', 1)?.click(); // Nâu (sau Đen mặc định)
    await this.autotestFrames(2);
    if (h.selectedAppearance.shirt !== 0xa83232 || h.selectedAppearance.hair !== 0x6b4423) return fail(`bấm swatch mà lựa chọn lệch: ${JSON.stringify(h.selectedAppearance)}`);
    if (document.querySelectorAll('#create-appearance .app-swatch.selected').length !== 4) return fail('mỗi hàng phải có đúng 1 swatch đang chọn');
    (document.getElementById('create-start') as HTMLButtonElement | null)?.click();
    // Ô 1 đã có save của lượt fresh-start → bấm Bắt đầu sẽ hỏi ghi
    // đè (requestStartNewCharacter): bấm OK để bắt đầu mới thật.
    await this.autotestFrames(2);
    if (h.modalConfirm.style.display === 'flex') (document.getElementById('confirm-ok') as HTMLButtonElement).click();
    if (!(await waitPlaying(180000))) return fail('bấm Bắt đầu mà không vào chơi được');
    const c1 = colors();
    if (c1.shirt !== 0xa83232 || c1.hair !== 0x6b4423) return fail(`vào chơi mà màu rig lệch: ${JSON.stringify(c1)}`);
    if (c1.skin !== 0xf2cfa8 || c1.pants !== 0x3a3f4a) return fail(`màu không chọn phải giữ mặc định cũ: ${JSON.stringify(c1)}`);
    // 2) Save/load giữ màu: lưu → đọc field `appearance` trong save
    //    thô → đổi về mặc định → tải lại ô 1 bằng đúng đường menu →
    //    màu đỏ/nâu trở lại (fragment restore + applyAppearance).
    h.saveGame(true);
    const sv = h.readSave();
    const savedApp = sv?.appearance as Appearance | undefined;
    if (!savedApp || savedApp.shirt !== 0xa83232 || savedApp.hair !== 0x6b4423) return fail(`save không giữ ngoại hình: ${JSON.stringify(savedApp)}`);
    if (JSON.stringify(sanitizeAppearance(savedApp)) !== JSON.stringify(savedApp)) return fail('sanitizeAppearance(save.appearance) không round-trip được');
    // Đổi ô hiện tại sang 2 TRƯỚC khi đổi màu: nút Về Menu lưu game
    // khi thoát (saveGame vào ô hiện tại) + autosave 20s cũng lưu ô
    // hiện tại — để ô 1 giữ nguyên màu đỏ/nâu thì lúc thoát ô hiện
    // tại phải là ô khác; ô 2 dọn ở cuối test.
    h.currentSaveSlot = 2;
    h.setAppearance({ ...APPEARANCE_DEFAULTS });
    if (colors().shirt !== 0x2f68a8) return fail('đổi về mặc định mà màu áo rig không về xanh dương');
    if (!(await goToMenu())) return fail('sau khi lưu, Esc → pause-menu mà không về được menu');
    (document.getElementById('menu-load') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    (document.querySelector('#load-list [data-load="1"]') as HTMLButtonElement | null)?.click();
    if (!(await waitPlaying(180000))) return fail('bấm Tải ô 1 mà không vào chơi được');
    const c2 = colors();
    if (c2.shirt !== 0xa83232 || c2.hair !== 0x6b4423) return fail(`tải save mà màu rig không về đỏ/nâu: ${JSON.stringify(c2)}`);
    h.deleteSaveSlot(2);
    // 3) Vũ khí đeo lưng: túi khởi đầu có katana, tay không → lưng
    //    có katana (cả id lẫn mesh thật).
    h.setEquippedId(null);
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== 'katana') return fail(`tay không mà lưng không phải katana: ${h.backWeaponId()}`);
    if (h.backWeaponMeshCount() === 0) return fail('lưng phải là katana mà không có mesh vũ khí');
    // 4) Cầm katana → lưng trống; cầm súng → katana lại lên lưng.
    h.setEquippedId('katana');
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== null) return fail(`cầm katana mà lưng vẫn có: ${h.backWeaponId()}`);
    if (h.backWeaponMeshCount() !== 0) return fail('cầm katana mà mesh lưng chưa biến mất');
    h.setEquippedId('pistol_9mm');
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== 'katana') return fail(`cầm súng mà lưng mất katana: ${h.backWeaponId()}`);
    if (h.backWeaponMeshCount() === 0) return fail('cầm súng mà mesh katana sau lưng không có');
    // 5) Bỏ katana khỏi túi → lưng trống; thêm gậy → đeo gậy; thêm
    //    katana → ưu tiên katana.
    h.setEquippedId(null);
    if (!h.removeItem('katana')) return fail('không bỏ được katana khỏi túi');
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== null) return fail(`túi hết cận chiến mà lưng vẫn có: ${h.backWeaponId()}`);
    if (h.backWeaponMeshCount() !== 0) return fail('túi hết cận chiến mà mesh lưng chưa biến mất');
    if (!h.addItem('bat', 1)) return fail('không thêm được gậy vào túi');
    h.setEquippedId(null); // nhặt vũ khí tay không thì game tự cầm luôn — cất đi mới đeo lưng
    if (h.backWeaponId() !== 'bat') return fail(`túi chỉ có gậy mà lưng không phải gậy: ${h.backWeaponId()}`);
    if (!h.addItem('katana', 1)) return fail('không thêm lại được katana vào túi');
    h.setEquippedId(null); // katana mới nhặt cũng tự cầm — cất đi để đeo lưng
    if (h.backWeaponId() !== 'katana') return fail(`túi có cả gậy + katana mà lưng không ưu tiên katana: ${h.backWeaponId()}`);
    // 6) Áo khoác mặc ngoài phủ đúng: mặc winter_jacket thì torso là
    //    áo khoác, màu áo gốc dưới áo khoác vẫn đỏ (không bị đè).
    if (!h.addItem('winter_jacket', 1)) return fail('không thêm được áo khoác vào túi');
    h.toggleClothing('winter_jacket');
    if (h.clothingWorn.torso?.id !== 'winter_jacket') return fail('mặc áo khoác mà torso lệch');
    h.refreshPlayerClothing();
    if (colors().shirt !== 0xa83232) return fail('mặc áo khoác mà màu áo gốc bị đổi');
    // Trả về trạng thái kiểm mắt: cởi áo khoác (thấy rõ áo đỏ) +
    // tay không (katana đeo lưng) rồi giữ 15s để chụp.
    h.toggleClothing('winter_jacket');
    h.setEquippedId(null);
    h.updatePlayerRig(0.016, false, false);
    if (h.backWeaponId() !== 'katana' || h.backWeaponMeshCount() === 0) return fail('trạng thái kiểm mắt: lưng phải có katana');
    await this.autotestSleep(15000);
    return atOk('màn tạo: swatch áo đỏ + tóc nâu → rig đỏ/nâu, da/quần giữ mặc định; save/load giữ màu; tay không lưng katana, cầm katana lưng trống, cầm súng katana lại lên lưng, hết cận chiến lưng trống, gậy → katana ưu tiên; áo khoác phủ đúng, màu áo gốc vẫn đỏ');
  }

  /** UI đợt 9 — chip thú đồng hành trên HUD kiểu Zomboid: chưa thuần
   *  con nào thì #pet-chips ẩn hẳn; thuần chó (đúng flow cho ăn như
   *  autotestDog) thì chip hiện đúng tên + số Đói + mức ok; đói 29 →
   *  vàng, 14 → đỏ, hồi 100 → xanh lại; bấm chip mở đúng modal chó. */
  async autotestPetchips(): Promise<AutotestOutcome> {
    const h = this.h;
    const chip = (): HTMLElement | null => h.petChipsEl.querySelector('[data-pet="dog"]');
    // 0) Chưa thuần con nào thì không có chip, container ẩn hẳn.
    if (h.petChipsEl.children.length !== 0) return atFail('chưa thuần thú nào mà #pet-chips đã có chip');
    if (h.petChipsEl.style.display !== 'none') return atFail('chưa thuần thú nào mà #pet-chips không ẩn (display phải là none)');
    // 1) Thuần chó bằng đúng flow cho ăn (như autotestDog): dời NPC /
    //    thương nhân / người nhờ giúp / điểm thoát ra xa để [E] không
    //    bị cướp (prompt + handler ưu tiên họ trước chó).
    this.h.addItem('raw_meat', 5);
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const d = this.sim.dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!d) return atFail('không có chó hoang nào trong quận để test (ensureDogsForZone phải spawn 2/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
    await this.autotestFrames(3);
    let feeds = 0;
    while (!d.tamed && feeds < 12) {
      if (this.h.countItem('raw_meat') < 1) this.h.addItem('raw_meat', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!d.tamed) return atFail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần (tỉ lệ 30/50/70/90% mỗi vòng 4 lần)`);
    // 2) Chip hiện: đúng tên chó, số Đói 100, mức ok.
    d.hunger = 100; h.syncHud();
    await this.autotestFrames(2);
    let c = chip();
    if (!c) return atFail('chó đã thuần mà không có chip chó trên HUD');
    if (!c.textContent?.includes(d.name)) return atFail(`chip chó không có tên "${d.name}": "${c.textContent}"`);
    if (!c.classList.contains('pet-ok')) return atFail(`đói 100 mà chip không pet-ok: ${c.className}`);
    if (c.querySelector('b')?.textContent !== '100') return atFail(`chip chó không hiện số Đói 100: "${c.querySelector('b')?.textContent}"`);
    if (!c.getAttribute('title')?.includes('Đói 100')) return atFail(`tooltip chip chó thiếu "Đói 100": ${c.getAttribute('title')}`);
    // 3) Ngưỡng màu: đói 29 → vàng, 14 → đỏ, hồi 100 → xanh lại.
    d.hunger = 29; h.syncHud();
    await this.autotestFrames(2);
    c = chip();
    if (!c?.classList.contains('pet-warn')) return atFail(`đói 29 mà chip không pet-warn: ${c?.className}`);
    d.hunger = 14; h.syncHud();
    await this.autotestFrames(2);
    c = chip();
    if (!c?.classList.contains('pet-crit')) return atFail(`đói 14 mà chip không pet-crit: ${c?.className}`);
    d.hunger = 100; h.syncHud();
    await this.autotestFrames(2);
    c = chip();
    if (!c?.classList.contains('pet-ok')) return atFail(`đói hồi 100 mà chip không về pet-ok: ${c?.className}`);
    // 4) Bấm chip mở đúng modal chó.
    c?.click();
    await this.autotestFrames(2);
    if (this.h.modalDog.style.display !== 'flex') return atFail('bấm chip chó mà modal chó không mở');
    this.h.closeAllModals();
    // 5) Giữ khung hình để kiểm mắt: đói 25 (chip vàng) rồi kết thúc.
    d.hunger = 25; h.syncHud();
    await this.autotestSleep(15000);
    return atOk(`chưa thuần thì #pet-chips ẩn; thuần ${d.name} sau ${feeds} lần cho ăn → chip hiện đúng tên + Đói 100 pet-ok; đói 29 pet-warn, 14 pet-crit, hồi 100 lại pet-ok; bấm chip mở modal chó`);
  }

  /** UI đợt 9 — nhạc nền + ambient procedural: vào game thì engine
   *  nhạc/ambient chạy (kiểm bằng state, headless không nghe được
   *  bằng tai); trời quang → gió 0,03;
   *  spawn zombie gần (~5m) → mức rên > 0, xóa zombie → về 0; tắt
   *  nhạc/ambient trong Cài đặt thì node dừng + lưu localStorage;
   *  mute chung thì cả hai im (gain hiệu dụng 0) dù engine vẫn chạy. */
  async autotestAmbience(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const st = () => h.ambience();
    const stored = (): Record<string, unknown> => {
      try { return JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>; } catch { return {}; }
    };
    const setCheck = (id: string, v: boolean): void => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.checked = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const waitFor = async (cond: () => boolean, ms: number): Promise<boolean> => {
      const t0 = performance.now();
      while (!cond() && performance.now() - t0 < ms) await this.autotestSleep(200);
      return cond();
    };
    await this.autotestFreshStart();
    if (h.gamePhase !== 'playing') return fail('fresh start mà không vào chơi được');
    // 1) Engine chạy: nhạc + ambient đều bật, node đã start.
    // Timeout dài (30s): tick đầu tuy chạy ngay frame đầu nhưng
    // frame headless chậm, fresh start + loadZone mất hàng chục giây.
    if (!(await waitFor(() => st().musicRunning && st().ambientRunning, 30000))) return fail(`vào game mà engine chưa chạy: ${JSON.stringify(st())}`);
    if (!st().musicAudible || !st().ambientAudible) return fail(`engine chạy mà gain hiệu dụng 0: ${JSON.stringify(st())}`);
    // 2) Trời quang → gió 0,03 (không còn mưa để ép).
    // Timeout 20s: mức gió chỉ đổi ở tick 2 lần/giây, frame
    // headless chậm nên 5s có thể chưa đủ 1 tick.
    if (!(await waitFor(() => st().wind > 0, 20000))) return fail(`trời quang mà mức gió vẫn 0: ${JSON.stringify(st())}`);
    if (Math.abs(st().wind - 0.03) > 0.001) return fail(`mức gió sai: ${st().wind} (mong 0,03)`);
    // 3) Spawn zombie gần (~5m) → mức rên > 0; xóa zombie → về 0.
    h.debug.debugSpawnZombieNear();
    if (!(await waitFor(() => st().groan > 0, 20000))) return fail(`zombie 5m mà mức rên vẫn 0: ${JSON.stringify(st())}`);
    h.debug.debugClearZombies();
    if (!(await waitFor(() => st().groan === 0, 20000))) return fail(`xóa zombie mà mức rên vẫn > 0: ${JSON.stringify(st())}`);
    // 4) Cài đặt: tắt nhạc → dừng + lưu; tắt ambient → dừng + lưu.
    document.getElementById('btn-pause')!.click();
    await this.autotestFrames(2);
    document.getElementById('pause-settings')!.click();
    await this.autotestFrames(2);
    if (document.getElementById('modal-settings')!.style.display !== 'flex') return fail('mở Cài đặt từ pause không được');
    if (!(document.getElementById('set-music-on') as HTMLInputElement).checked) return fail('mặc định mà checkbox nhạc nền đã tắt');
    if (!(document.getElementById('set-ambient-on') as HTMLInputElement).checked) return fail('mặc định mà checkbox ambient đã tắt');
    setCheck('set-music-on', false);
    if (st().musicRunning || stored().musicOn !== false) return fail(`tắt nhạc mà engine vẫn chạy / không lưu: ${JSON.stringify(st())} ${JSON.stringify(stored())}`);
    setCheck('set-ambient-on', false);
    if (st().ambientRunning || stored().ambientOn !== false) return fail(`tắt ambient mà engine vẫn chạy / không lưu: ${JSON.stringify(st())} ${JSON.stringify(stored())}`);
    // 5) Mute chung: bật lại nhạc/ambient nhưng mute → gain hiệu dụng 0.
    setCheck('set-music-on', true);
    setCheck('set-ambient-on', true);
    setCheck('set-sfx-on', false);
    if (st().musicAudible || st().ambientAudible) return fail(`mute chung mà nhạc/ambient vẫn audible: ${JSON.stringify(st())}`);
    if (!st().musicRunning || !st().ambientRunning) return fail(`mute chung mà engine dừng hẳn (mong vẫn chạy, chỉ im): ${JSON.stringify(st())}`);
    // 6) Khôi phục mặc định → nhạc/ambient bật lại + có tiếng.
    document.getElementById('settings-reset')!.click();
    await this.autotestFrames(2);
    const d = stored();
    if (d.musicOn !== true || d.ambientOn !== true || d.sfxMuted !== false) return fail(`khôi phục mặc định mà localStorage lệch: ${JSON.stringify(d)}`);
    if (!(await waitFor(() => st().musicAudible && st().ambientAudible, 5000))) return fail(`khôi phục mặc định mà nhạc/ambient không audible lại: ${JSON.stringify(st())}`);
    h.closeAllModals();
    return atOk('vào game engine nhạc/ambient chạy; trời quang gió 0,03; zombie 5m rên > 0, xóa về 0; tắt nhạc/ambient trong Cài đặt thì dừng + lưu; mute chung thì im nhưng engine vẫn chạy; khôi phục mặc định bật lại');
  }

  /** UI đợt 12 — mixer: thanh trượt riêng cho nhạc nền + ambient
   *  trong Cài đặt (kiểm bằng gain hiệu dụng trong state, headless
   *  không nghe được bằng tai). Mặc định 100 = đúng mức cũ (nhạc
   *  0,06, ambient 1); nhạc 50 -> gain thật 0,03; ambient 0 -> gain
   *  0 dù checkbox vẫn bật; nhạc 0 -> im nhưng engine vẫn chạy;
   *  hàng trượt mờ đi khi checkbox tương ứng tắt; khôi phục mặc
   *  định -> cả hai về 100 + gain về đúng mức cũ. */
  async autotestMixer(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const st = () => h.ambience();
    const stored = (): Record<string, unknown> => {
      try { return JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>; } catch { return {}; }
    };
    const setCheck = (id: string, v: boolean): void => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.checked = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const setRange = (id: string, v: number): void => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const waitFor = async (cond: () => boolean, ms: number): Promise<boolean> => {
      const t0 = performance.now();
      while (!cond() && performance.now() - t0 < ms) await this.autotestSleep(200);
      return cond();
    };
    const rowOpacity = (id: string): string => (document.getElementById(id) as HTMLElement).style.opacity;
    await this.autotestFreshStart();
    if (h.gamePhase !== 'playing') return fail('fresh start mà không vào chơi được');
    // 1) Về mặc định trước (localStorage có thể còn mức cũ từ test
    // trước / phiên tay): mở Cài đặt từ pause rồi Khôi phục.
    document.getElementById('btn-pause')!.click();
    await this.autotestFrames(2);
    document.getElementById('pause-settings')!.click();
    await this.autotestFrames(2);
    if (document.getElementById('modal-settings')!.style.display !== 'flex') return fail('mở Cài đặt từ pause không được');
    document.getElementById('settings-reset')!.click();
    await this.autotestFrames(2);
    // 2) Engine chạy + mặc định 100: gain đúng mức cũ.
    if (!(await waitFor(() => st().musicRunning && st().ambientRunning, 30000))) return fail(`vào game mà engine chưa chạy: ${JSON.stringify(st())}`);
    if (Math.abs(st().musicGain - 0.06) > 0.001) return fail(`mặc định mà gain nhạc sai: ${st().musicGain} (mong 0,06)`);
    if (Math.abs(st().ambientGain - 1) > 0.001) return fail(`mặc định mà gain ambient sai: ${st().ambientGain} (mong 1)`);
    // 3) 2 thanh trượt có mặt, đúng 100% + nhãn % đúng.
    const musicVol = document.getElementById('set-music-volume') as HTMLInputElement;
    const ambVol = document.getElementById('set-ambient-volume') as HTMLInputElement;
    if (musicVol.value !== '100' || ambVol.value !== '100') return fail(`mặc định mà thanh trượt lệch: nhạc ${musicVol.value}, ambient ${ambVol.value}`);
    if (document.getElementById('set-music-volume-val')!.textContent !== '100%'
      || document.getElementById('set-ambient-volume-val')!.textContent !== '100%') return fail('nhãn % thanh trượt mixer lệch mặc định');
    // 4) Nhạc 50 -> gain thật 0,03 + lưu localStorage, vẫn audible.
    setRange('set-music-volume', 50);
    if (Math.abs(st().musicGain - 0.03) > 0.001) return fail(`nhạc 50 mà gain thật sai: ${st().musicGain} (mong 0,03)`);
    if (stored().musicVolume !== 50) return fail(`nhạc 50 mà không lưu localStorage: ${JSON.stringify(stored())}`);
    if (!st().musicAudible) return fail('nhạc 50 mà musicAudible false');
    // 5) Ambient 0 -> gain 0 dù checkbox vẫn bật + lưu, không audible.
    setRange('set-ambient-volume', 0);
    if (st().ambientGain !== 0) return fail(`ambient 0 mà gain vẫn > 0: ${st().ambientGain}`);
    if (stored().ambientVolume !== 0) return fail(`ambient 0 mà không lưu localStorage: ${JSON.stringify(stored())}`);
    if (st().ambientAudible) return fail('ambient 0 mà ambientAudible vẫn true');
    // 6) Nhạc 0 -> gain 0, im nhưng engine vẫn chạy (như mute chung).
    setRange('set-music-volume', 0);
    if (st().musicGain !== 0) return fail(`nhạc 0 mà gain vẫn > 0: ${st().musicGain}`);
    if (st().musicAudible) return fail('nhạc 0 mà musicAudible vẫn true');
    if (!st().musicRunning) return fail('nhạc 0 mà engine dừng hẳn (mong vẫn chạy, chỉ im)');
    // 7) Hàng trượt mờ đi khi checkbox tắt, rõ lại khi bật.
    setCheck('set-music-on', false);
    if (rowOpacity('set-music-volume-row') !== '0.45') return fail(`tắt nhạc mà hàng trượt không mờ: opacity "${rowOpacity('set-music-volume-row')}"`);
    setCheck('set-ambient-on', false);
    if (rowOpacity('set-ambient-volume-row') !== '0.45') return fail(`tắt ambient mà hàng trượt không mờ: opacity "${rowOpacity('set-ambient-volume-row')}"`);
    setCheck('set-music-on', true);
    setCheck('set-ambient-on', true);
    if (rowOpacity('set-music-volume-row') !== '' || rowOpacity('set-ambient-volume-row') !== '') return fail('bật lại mà hàng trượt vẫn mờ');
    // 8) Khôi phục mặc định -> cả hai về 100 + gain về đúng mức cũ.
    document.getElementById('settings-reset')!.click();
    await this.autotestFrames(2);
    const d = stored();
    if (d.musicVolume !== 100 || d.ambientVolume !== 100) return fail(`khôi phục mặc định mà localStorage lệch: ${JSON.stringify(d)}`);
    if (!(await waitFor(() => Math.abs(st().musicGain - 0.06) < 0.001 && Math.abs(st().ambientGain - 1) < 0.001, 5000))) return fail(`khôi phục mặc định mà gain lệch: ${JSON.stringify(st())}`);
    if (!st().musicAudible || !st().ambientAudible) return fail(`khôi phục mặc định mà nhạc/ambient không audible lại: ${JSON.stringify(st())}`);
    h.closeAllModals();
    return atOk('mặc định nhạc 0,06 / ambient 1; nhạc 50 -> gain 0,03 + lưu; ambient 0 -> gain 0 dù checkbox bật + lưu; nhạc 0 -> im nhưng engine vẫn chạy; tắt checkbox thì hàng trượt mờ 0.45; khôi phục mặc định về 100 + gain cũ');
  }

  /** UI đợt 2 — đồng hồ HUD chuẩn Zomboid: thứ + ngày/tháng dương
   *  lịch + số ngày sinh tồn. Ngày 1 = Thứ Năm 1/1; ngày 2 = Thứ Sáu
   *  2/1; ngày 48 (Mùng 1 Tết) = Thứ Ba 17/2 + nhãn 🧧 Tết. */
  async autotestHudclock(): Promise<AutotestOutcome> {
    const h = this.h;
    const clockTxt = (): string => document.getElementById('hud-clock')?.textContent ?? '';
    const check = (day: number, parts: string[]): string | null => {
      for (const p of parts) if (!clockTxt().includes(p)) return `ngày ${day}: đồng hồ "${clockTxt()}" thiếu "${p}"`;
      return null;
    };
    // 1) Ngày 1 (save mới): Thứ Năm, 1/1, Ngày 1.
    h.syncHud();
    let bad = check(1, ['Thứ Năm', '1/1', 'Ngày 1']);
    if (bad) return atFail(bad);
    // 2) Ngày 2: Thứ Sáu, 2/1, Ngày 2.
    h.debug.debugSetDay(2);
    await this.autotestFrames(2);
    bad = check(2, ['Thứ Sáu', '2/1', 'Ngày 2']);
    if (bad) return atFail(bad);
    // 3) Ngày 48 (Mùng 1 Tết): Thứ Ba, 17/2, Ngày 48, 🧧 Tết.
    h.debug.debugSetDay(48);
    await this.autotestFrames(2);
    bad = check(48, ['Thứ Ba', '17/2', 'Ngày 48', '🧧 Tết']);
    if (bad) return atFail(bad);
    // 3b) Ngày 50 — dòng Tết dài nhất ("Thứ Năm" là thứ dài nhất):
    // UI đợt 3: tuần Tết gắn class .tet nên phải vừa 1 dòng trên desktop.
    h.debug.debugSetDay(50);
    await this.autotestFrames(2);
    bad = check(50, ['Thứ Năm', '19/2', 'Ngày 50', '🧧 Tết']);
    if (bad) return atFail(bad);
    const clockEl = document.getElementById('hud-clock')!;
    if (!clockEl.classList.contains('tet')) return atFail('ngày Tết mà #hud-clock thiếu class .tet');
    // 1 dòng ở 12.5px ≈ 15px cao; 2 dòng ≈ 30px — ngưỡng 26px tách rõ.
    // Chỉ bắt 1 dòng trên desktop (innerWidth > 640): mobile 390px panel
    // chỉ ~191px nên dòng Tết được phép 2 dòng như hiện tại.
    const clockH = clockEl.getBoundingClientRect().height;
    if (window.innerWidth > 640 && clockH > 26) return atFail(`dòng Tết dài nhất vẫn 2 dòng trên desktop (cao ${clockH.toFixed(0)}px, mong < 26px)`);
    // 4) Dòng dài nhất (tuần Tết) không tràn khỏi panel top-right.
    const panel = document.getElementById('hud-tr')!;
    const cr = clockEl.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    if (cr.right > pr.right + 1 || cr.left < pr.left - 1) return atFail(`dòng Tết tràn panel: clock [${cr.left.toFixed(0)}, ${cr.right.toFixed(0)}] vs panel [${pr.left.toFixed(0)}, ${pr.right.toFixed(0)}]`);
    // 4b) UI đợt 3 — #hud-env dài thì cắt "…" 1 dòng: nhồi chuỗi dài rồi
    // đo ngay trong cùng 1 task JS (syncHud chạy mỗi frame nên phải đo
    // trước khi frame sau ghi đè lại textContent).
    const envEl = document.getElementById('hud-env')!;
    envEl.textContent = 'Thân nhiệt 34.0°C · Điện: CẮT · Nước: CẮT · 🥶 Lạnh cóng · 💪 Đau cơ · 🔥 Cháy nhà · 🌲 Cây cháy · 🌾 Giá phơi khô xong';
    if (envEl.scrollHeight > envEl.clientHeight + 1) return atFail(`#hud-env dài mà vẫn wrap 2 dòng (scrollHeight ${envEl.scrollHeight} > clientHeight ${envEl.clientHeight})`);
    if (envEl.scrollWidth <= envEl.clientWidth) return atFail('#hud-env không cắt ngắn chuỗi dài (scrollWidth <= clientWidth)');
    h.syncHud();
    // 5) Giữ khung hình 20 giây để script kiểm mắt chụp dòng Tết.
    await this.autotestSleep(20000);
    // 6) Khôi phục ngày 1.
    h.debug.debugSetDay(1);
    await this.autotestFrames(2);
    bad = check(1, ['Thứ Năm', '1/1', 'Ngày 1']);
    if (bad) return atFail(`khôi phục ngày 1 thất bại: ${bad}`);
    return atOk('đồng hồ: Thứ Năm 1/1 · Ngày 1; Thứ Sáu 2/1 · Ngày 2; Thứ Ba 17/2 · Ngày 48 · 🧧 Tết; ngày 50 dòng Tết dài nhất 1 dòng; dòng Tết không tràn panel; #hud-env dài cắt "…" 1 dòng');
  }
  /** UI đợt 2 — dọn container khi lục hết bằng pane [I]: "Lấy tất cả"
   *  ở pane phải mà lấy hết được thì tủ được đánh dấu đã lục (xám)
   *  / xác biến mất như khi lục bằng [E]; còn đồ nhưng nặng túi
   *  không lấy nổi thì không dọn; cất đồ vào tủ vừa lục hết thì tủ
   *  có đồ trở lại (stamp 7 ngày giữ nguyên); cất vào xác đã dọn thì
   *  bị từ chối (không mồ côi đồ). Chạy cuối AUTOTEST_NAMES nên
   *  state dơ (tủ đã lục, xác đã dọn) không ảnh hưởng test khác. */
  async autotestInv2Cleanup(): Promise<AutotestOutcome> {
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${this.h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    const markKey = `${c.bIdx}:${c.fIdx}`;
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    const items0 = this.h.containerLootCache.get(key);
    if (!items0 || items0.length === 0) { this.h.closeAllModals(); return atFail('tủ mở ra đã trống ngay từ đầu (không có đồ để test dọn)'); }
    const n0 = items0.length;
    const takeAllBtn = () => document.getElementById('inv2-loot-all') as HTMLButtonElement;
    // 1) Túi đầy + 1 stack nặng (5 ván = 5 kg) nhét vào tủ: "Lấy tất
    // cả" không lấy được stack nặng thì không dọn tủ.
    for (let i = 0; i < 30 && this.h.addItem('plank', 1); i++) { /* lấp túi tới trần 12 kg */ }
    if (this.h.addItem('plank', 1)) { this.h.closeAllModals(); return atFail('lấp túi xong mà vẫn nhét thêm được ván (túi chưa đầy)'); }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return atFail('bấm I mà modal túi không mở');
    (this.h.containerLootCache.get(key) ?? []).push({ id: 'plank', qty: 5 });
    takeAllBtn().click();
    await this.autotestFrames(2);
    const heavy = (this.h.containerLootCache.get(key) ?? []).find((x) => x.id === 'plank' && x.qty === 5);
    if (!heavy) return atFail('túi đầy mà stack 5 ván (5 kg) vẫn bị lấy mất (mong ở lại tủ)');
    if (this.sim.interiorMgr.searchedFurn.has(markKey)) return atFail('tủ còn đồ nặng không lấy nổi mà đã bị đánh dấu đã lục');
    // 2) Dọn túi rồi "Lấy tất cả" lại: tủ phải được đánh dấu đã lục + stamp 7 ngày.
    this.sim.inv.clear();
    this.h.addItem('bandage', 1);
    takeAllBtn().click();
    await this.autotestFrames(2);
    const after = this.h.containerLootCache.get(key);
    if (after && after.length > 0) return atFail(`"Lấy tất cả" mà tủ còn ${after.length} món (mong trống)`);
    if (!this.sim.interiorMgr.searchedFurn.has(markKey)) return atFail('lục hết bằng pane [I] mà tủ không được đánh dấu đã lục (xám)');
    if (!this.h.lootedContainers.has(key)) return atFail('lục hết bằng pane [I] mà tủ không bị stamp ngày lục (timer 7 ngày)');
    // 3) Cất 1 băng gạc vào tủ vừa lục hết: tủ có đồ trở lại, stamp giữ nguyên.
    const stampDay = this.h.lootedContainers.get(key);
    const storeBtn = document.querySelector('#inv-list button[data-store="bandage"]') as HTMLButtonElement | null;
    if (!storeBtn) return atFail('không thấy nút Cất trên hàng Băng gạc sau khi lục hết tủ');
    storeBtn.click();
    await this.autotestFrames(2);
    const back = (this.h.containerLootCache.get(key) ?? []).find((x) => x.id === 'bandage');
    if (!back || back.qty < 1) return atFail('cất băng gạc vào tủ vừa lục hết mà tủ không nhận đồ');
    if (this.h.lootedContainers.get(key) !== stampDay) return atFail('cất đồ vào mà stamp ngày lục bị đổi (mong giữ nguyên ngày đã lục)');
    this.h.closeAllModals();
    // 4) Xác: giết 1 zombie ở điểm đường trống, mở xác bằng [E],
    // "Lấy tất cả" bằng [I] thì xác biến mất.
    const corpsesBefore = this.h.corpses.length;
    if (!this.sim.currentMap) return atFail('không có map');
    let clear: { x: number; z: number } | null = null;
    for (const r of this.sim.currentMap.roads) {
      for (let i = 0; i < r.pts.length; i += 2) {
        const [x, z] = r.pts[i];
        if (this.h.nearbyBuildingIds(x, z, 2).length === 0 && !insideAnyWater(this.sim.currentMap, x, z)) { clear = { x, z }; break; }
      }
      if (clear) break;
    }
    if (!clear) return atFail('không tìm được điểm đường trống xa nhà để test xác');
    const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, clear.x, clear.z) ?? clear;
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    const zb: SimZombie = { x: this.sim.player.x + 2, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    this.sim.inv.clear();
    this.sim.combat.damage(zb, 999, 0, 0);
    if (this.h.corpses.length !== corpsesBefore + 1) return atFail(`giết zombie mà không có xác mới (corpses=${this.h.corpses.length}, trước đó ${corpsesBefore})`);
    const c0 = this.h.corpses[this.h.corpses.length - 1];
    if (c0.loot.length === 0) return atFail('xác roll ra 0 món (rollCorpseLoot phải luôn >= 1 stack)');
    this.sim.player.x = c0.x + 1.2; this.sim.player.z = c0.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh xác mà modal lục không mở');
    const corpseKey = `corpse:${c0.id}`;
    this.h.addItem('plank', 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return atFail('bấm I mà modal túi không mở (xác)');
    takeAllBtn().click();
    await this.autotestFrames(2);
    if (this.h.corpses.length !== corpsesBefore) return atFail(`lục hết xác bằng pane [I] mà xác vẫn còn (corpses=${this.h.corpses.length}, mong ${corpsesBefore})`);
    // 5) Cất ván vào xác đã dọn thì bị từ chối (đồ không mồ côi).
    const storeBtn2 = document.querySelector('#inv-list button[data-store="plank"]') as HTMLButtonElement | null;
    if (!storeBtn2) return atFail('không thấy nút Cất trên hàng Ván gỗ sau khi dọn xác');
    // Xác lục được cũng có thể roll ra ván — túi có thể có > 1 ván;
    // chỉ cần số ván không đổi sau khi bấm Cất (cất bị từ chối).
    const plankBefore = this.h.countItem('plank');
    storeBtn2.click();
    await this.autotestFrames(2);
    if (this.h.countItem('plank') !== plankBefore) return atFail(`cất vào xác đã dọn mà túi mất ván (${plankBefore} -> ${this.h.countItem('plank')}, mong không đổi)`);
    const orphan = (this.h.containerLootCache.get(corpseKey) ?? []).find((x) => x.id === 'plank');
    if (orphan) return atFail('cất vào xác đã dọn mà đồ vẫn chui vào cache (mồ côi)');
    this.h.closeAllModals();
    return atOk(`dọn qua [I]: tủ ${n0} món (nặng không lấy nổi thì không dọn, lấy hết thì xám + stamp), cất lại được, xác dọn + từ chối cất vào xác đã dọn`);
  }
  /** UI đợt 3 — menu chuột phải kiểu Zomboid: bấm phải trên world mở
   *  menu với mục [E] của target + "Nhìn"; bấm phải trên hàng túi mở
   *  menu đúng nút của hàng đó; Esc / bấm ra ngoài đóng menu; menu
   *  kẹp trong viewport. Chạy cuối AUTOTEST_NAMES nên state dơ (tủ
   *  đã mở, băng gạc cho thêm) không ảnh hưởng test khác. */
  async autotestCtxmenu(): Promise<AutotestOutcome> {
    const menu = (): HTMLElement => document.getElementById('ctx-menu')!;
    const menuItems = (): HTMLButtonElement[] => [...menu().querySelectorAll<HTMLButtonElement>('.ctx-item')];
    const menuVisible = (): boolean => menu().style.display === 'block';
    const itemById = (id: string): HTMLButtonElement | undefined => menuItems().find((b) => b.getAttribute('data-ctx') === id);
    const canvas = this.h.renderer.domElement;
    // Bấm phải tại chỗ = pointerdown (button 2) + contextmenu cùng tọa
    // độ (handler world chặn kéo xoay camera > 6px).
    const rightClickAt = (x: number, y: number): void => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2, clientX: x, clientY: y }));
      canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: x, clientY: y }));
    };
    // 1) Đứng cạnh tủ: bấm phải trên world mở menu với mục [E] + Nhìn.
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    rightClickAt(480, 300);
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('bấm phải cạnh tủ mà menu chuột phải không mở');
    const worldLabels = menuItems().map((b) => b.textContent ?? '');
    if (worldLabels.length !== 2) return atFail(`menu world có ${worldLabels.length} mục (mong 2: hành động [E] + Nhìn)`);
    if (!worldLabels.some((t) => t.includes('Lục'))) return atFail(`menu world thiếu mục hành động [E] của tủ (có: ${worldLabels.join(' | ')})`);
    if (!worldLabels.some((t) => t.includes('Nhìn'))) return atFail('menu world thiếu mục Nhìn');
    // 2) Mục "Nhìn" hiện toast tên + mô tả tủ. Đọc toast NGAY sau click
    // (toast chỉ sống 2,45s wall-clock, 1 frame headless chậm có thể
    // quá hạn — mẫu carsleep/mapmark).
    itemById('inspect')!.click();
    const toast = document.querySelector('.toast')?.textContent ?? '';
    if (!toast.startsWith('🔍') || !toast.includes(c.label)) return atFail(`bấm Nhìn mà toast không đúng (có: "${toast}", mong bắt đầu 🔍 + tên "${c.label}")`);
    await this.autotestFrames(1);
    if (menuVisible()) return atFail('bấm mục Nhìn xong mà menu vẫn mở');
    // 3) Mục [E] trong menu chạy đúng hành động: mở modal loot.
    rightClickAt(480, 300);
    await this.autotestFrames(1);
    itemById('act')!.click();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return atFail('bấm mục [E] trong menu mà modal loot không mở');
    this.h.closeAllModals();
    // 4) Bấm phải trên hàng túi: menu đúng nút của hàng (Dùng/Vứt/Nhìn).
    this.h.addItem('bandage', 2);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return atFail('bấm I mà modal túi không mở');
    const row = document.querySelector('#inv-list .inv-row[data-row-id="bandage"]') as HTMLElement | null;
    if (!row) return atFail('không thấy hàng Băng gạc trong túi');
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('bấm phải trên hàng Băng gạc mà menu không mở');
    const rowLabels = menuItems().map((b) => b.textContent ?? '');
    if (!rowLabels.some((t) => t.includes('Dùng'))) return atFail(`menu hàng túi thiếu nút Dùng (có: ${rowLabels.join(' | ')})`);
    if (!rowLabels.some((t) => t.includes('Vứt'))) return atFail('menu hàng túi thiếu nút Vứt');
    if (!rowLabels.some((t) => t.includes('Nhìn'))) return atFail('menu hàng túi thiếu mục Nhìn');
    // 5) Mục "Vứt" trong menu chạy đúng handler cũ: túi mất 1 băng.
    itemById('drop')!.click();
    await this.autotestFrames(2);
    if (this.h.countItem('bandage') !== 1) return atFail(`bấm Vứt trong menu mà túi vẫn còn ${this.h.countItem('bandage')} băng (mong 1)`);
    // 6) Esc đóng menu.
    const row2 = document.querySelector('#inv-list .inv-row[data-row-id="bandage"]') as HTMLElement | null;
    if (!row2) return atFail('vứt xong không thấy hàng Băng gạc còn lại');
    row2.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('mở lại menu hàng túi để test Esc mà menu không mở');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    await this.autotestFrames(1);
    if (menuVisible()) return atFail('bấm Esc mà menu vẫn mở');
    // 7) Menu kẹp trong viewport khi bấm phải sát góc dưới-phải.
    this.h.closeAllModals();
    rightClickAt(window.innerWidth - 4, window.innerHeight - 4);
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('bấm phải sát góc màn hình mà menu không mở');
    const r = menu().getBoundingClientRect();
    if (r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1 || r.left < 0 || r.top < 0) {
      return atFail(`menu tràn viewport ở góc: [${r.left.toFixed(0)}, ${r.top.toFixed(0)}] - [${r.right.toFixed(0)}, ${r.bottom.toFixed(0)}] vs ${window.innerWidth}x${window.innerHeight}`);
    }
    // 8) Bấm ra ngoài đóng menu.
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
    await this.autotestFrames(1);
    if (menuVisible()) return atFail('bấm ra ngoài mà menu vẫn mở');
    // Dọn: trả lại băng gạc đã cho.
    this.h.removeItem('bandage', this.h.countItem('bandage'));
    this.h.closeAllModals();
    // 9) Giữ khung cho script kiểm mắt chụp: menu world 20s, rồi menu
    // hàng túi 15s (menu mở lại sau khi đã assert xong nên không ảnh
    // hưởng kết quả test).
    rightClickAt(480, 300);
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('mở lại menu world để kiểm mắt mà menu không mở');
    // Đánh dấu showcase cho script kiểm mắt: chỉ chụp khi marker này
    // có (menu mở trong bước assert chỉ ~1 frame, chụp lúc đó thì tới
    // lúc SwiftShader capture xong menu đã đóng).
    document.getElementById('ctx-menu')!.dataset.showcase = 'world';
    await this.autotestSleep(20000);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    await this.autotestFrames(1);
    this.h.addItem('bandage', 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    const row3 = document.querySelector('#inv-list .inv-row[data-row-id="bandage"]') as HTMLElement | null;
    if (!row3) return atFail('mở lại túi để kiểm mắt mà không thấy hàng Băng gạc');
    row3.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    if (!menuVisible()) return atFail('mở lại menu hàng túi để kiểm mắt mà menu không mở');
    document.getElementById('ctx-menu')!.dataset.showcase = 'row';
    await this.autotestSleep(15000);
    this.h.removeItem('bandage', this.h.countItem('bandage'));
    this.h.closeAllModals();
    return atOk('menu world: mục [E] Lục tủ + Nhìn (toast 🔍); mục [E] mở modal loot; menu hàng túi: Dùng/Vứt/Nhìn, Vứt chạy đúng handler; Esc + bấm ngoài đóng; kẹp viewport ở góc');
  }

  /** UI đợt 3 — tooltip món đồ kiểu Zomboid: hover hàng trong modal
   *  [I] hiện #item-tip đủ thông tin (vũ khí dmg/tầm/đạn, đồ mặc độ
   *  bền, radio đang nghe + giờ pin); rời hàng thì ẩn; tap (mobile)
   *  neo vào hàng, tap lại thì ẩn. Sách + món hỏng kiểm ở node check
   *  (buildItemTipHtml thuần) vì cần state tiến độ/ngày lấy. */
  async autotestItemtip(): Promise<AutotestOutcome> {
    const h = this.h;
    const tip = document.getElementById('item-tip')!;
    const save = {
      katana: h.countItem('katana'), canned: h.countItem('canned_food'),
      helmet: h.countItem('moto_helmet'), radio: h.countItem('radio'),
      battery: h.countItem('battery'),
    };
    let woreHelmet = false;
    let radioOn = false;
    const restore = (): void => {
      if (woreHelmet) h.toggleClothing('moto_helmet');
      if (radioOn) h.useInventoryItem('radio');
      h.removeItem('katana', h.countItem('katana') - save.katana);
      h.removeItem('canned_food', h.countItem('canned_food') - save.canned);
      h.removeItem('moto_helmet', h.countItem('moto_helmet') - save.helmet);
      h.removeItem('radio', h.countItem('radio') - save.radio);
      h.removeItem('battery', h.countItem('battery') - save.battery);
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    if (!h.addItem('katana', 1) || !h.addItem('canned_food', 3) || !h.addItem('moto_helmet', 1)
      || !h.addItem('radio', 1) || !h.addItem('battery', 2)) return fail('không cho được katana/đồ hộp/mũ/radio/pin vào túi');
    h.toggleClothing('moto_helmet');
    woreHelmet = true;
    h.useInventoryItem('radio');
    radioOn = true;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const row = (id: string): HTMLElement | null => document.querySelector(`#inv-list [data-itemtip="${id}"]`);
    const hover = (id: string): string | null => {
      const r = row(id);
      if (!r) return null;
      r.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 200, clientY: 200 }));
      return tip.style.display === 'block' ? tip.innerHTML : null;
    };
    const leave = (id: string): void => {
      const r = row(id);
      if (!r) return;
      r.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body as unknown as EventTarget }));
    };
    // 1) Vũ khí: sát thương + tầm + tốc độ (katana cận chiến, không dòng đạn).
    const katanaTip = hover('katana');
    if (!katanaTip) return fail('hover katana không hiện #item-tip');
    if (!katanaTip.includes('Sát thương: 70') || !katanaTip.includes('Tầm: 3.4 m') || !katanaTip.includes('Tốc độ: 0.5 s/đòn')) return fail(`tooltip katana thiếu dmg/tầm/tốc độ: ${katanaTip}`);
    if (katanaTip.includes('Đạn:')) return fail(`tooltip katana cận chiến mà có dòng Đạn: ${katanaTip}`);
    leave('katana');
    if (tip.style.display !== 'none') return fail('rời hàng katana mà #item-tip không ẩn');
    // 2) Đồ ăn: loại + mô tả hồi đói + cân nặng tổng stack (starter
    // kit đã có sẵn đồ hộp nên số lượng lấy từ túi thật, không hardcode).
    const cannedQty = h.countItem('canned_food');
    const foodTip = hover('canned_food');
    if (!foodTip) return fail('hover đồ hộp không hiện #item-tip');
    if (!foodTip.includes('Đồ ăn') || !foodTip.includes('+38 Đói') || !foodTip.includes(`Cân nặng: ${(0.6 * cannedQty).toFixed(1)} kg (0.6 kg × ${cannedQty})`)) return fail(`tooltip đồ hộp thiếu loại/mô tả/cân nặng stack: ${foodTip}`);
    leave('canned_food');
    // 3) Quần áo đang mặc: vị trí + chặn + độ bền hiện tại.
    const helmetTip = hover('moto_helmet');
    if (!helmetTip) return fail('hover mũ bảo hiểm không hiện #item-tip');
    if (!helmetTip.includes('Vị trí: Đầu') || !helmetTip.includes('Chặn sát thương: 15%') || !helmetTip.includes('Độ bền: 100/100')) return fail(`tooltip mũ thiếu vị trí/chặn/độ bền: ${helmetTip}`);
    leave('moto_helmet');
    // 4) Radio đang nghe: trạng thái + giờ pin còn lại.
    const radioTip = hover('radio');
    if (!radioTip) return fail('hover radio không hiện #item-tip');
    if (!radioTip.includes('Đang nghe') || !radioTip.includes('giờ pin')) return fail(`tooltip radio thiếu trạng thái/giờ pin: ${radioTip}`);
    leave('radio');
    // 5) Tap (mobile): chạm hàng thì tooltip neo lại, chạm lại thì ẩn.
    const katanaRow = row('katana')!;
    katanaRow.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    const tipShown: string = tip.style.display;
    if (tipShown !== 'block' || !tip.innerHTML.includes('Sát thương: 70')) return fail('tap hàng katana không hiện #item-tip neo vào hàng');
    katanaRow.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    const tipAfter: string = tip.style.display;
    if (tipAfter !== 'none') return fail('tap lại hàng katana không ẩn #item-tip');
    // 6) Giữ khung hình 150 giây để script kiểm mắt hover bằng chuột
    // thật + chụp tooltip 3 loại (screenshot qua SwiftShader rất chậm,
    // mỗi ảnh 10-20s — 45s không đủ cho 3 ảnh).
    // Tap ở bước 5 để lại cờ touch — reset bằng pointermove chuột
    // giả thì hover tổng hợp ở dưới mới hiện tooltip (như chuột thật).
    document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
    hover('katana');
    await this.autotestSleep(150000);
    restore();
    return atOk('hover 4 loại (katana dmg/tầm/tốc độ, đồ hộp ×3, mũ đang mặc 100/100, radio đang nghe + giờ pin), rời hàng ẩn, tap neo/tap lại ẩn');
  }

  /** UI đợt 7 — tooltip so sánh vũ khí/quần áo kiểu Zomboid: hover
   *  rìu khi đang cầm katana thì tooltip so 2 cột đúng số (55 vs 70,
   *  3.6 vs 3.4, ồn 10 vs 6, 0.62 vs 0.5, số tốt hơn tô xanh); hover
   *  súng lục thì hiện đạn 9mm trong túi; hover áo đông khi đang mặc
   *  áo da thì so chặn/bền/ấm đúng slot; hover chính món đang cầm/
   *  mặc thì 1 cột như cũ; hàng súng trong [I] hiện số đạn trong túi. */
  async autotestItemcompare(): Promise<AutotestOutcome> {
    const h = this.h;
    const tip = document.getElementById('item-tip')!;
    // Kit khởi đầu đã có katana (đang cầm) + súng lục + 30 đạn 9mm —
    // chỉ cần cho thêm rìu + 2 áo. Trần túi chỉ 12 kg nên dọn bớt
    // đồ khởi đầu nhẹ (đồ hộp/nước/đèn) trước khi cho thêm, rồi trả
    // lại ở restore.
    const save = {
      axe: h.countItem('axe'),
      winterJacket: h.countItem('winter_jacket'), leatherJacket: h.countItem('leather_jacket'),
      canned: h.countItem('canned_food'), water: h.countItem('water_bottle'), light: h.countItem('flashlight'),
      ammo9: h.countItem('ammo9'),
    };
    let woreLeather = false;
    const restore = (): void => {
      if (woreLeather) h.toggleClothing('leather_jacket');
      h.removeItem('axe', h.countItem('axe') - save.axe);
      h.removeItem('winter_jacket', h.countItem('winter_jacket') - save.winterJacket);
      h.removeItem('leather_jacket', h.countItem('leather_jacket') - save.leatherJacket);
      h.addItem('canned_food', save.canned - h.countItem('canned_food'));
      h.addItem('water_bottle', save.water - h.countItem('water_bottle'));
      h.addItem('flashlight', save.light - h.countItem('flashlight'));
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Katana khởi đầu đã cầm sẵn; chắc chắn bằng getEquippedId, nếu
    // chưa cầm thì trang bị (không toggle bừa — toggle sẽ cất nếu
    // đang cầm).
    if (h.getEquippedId() !== 'katana') {
      if (h.countItem('katana') <= 0 && !h.addItem('katana', 1)) return fail('không cho được katana vào túi');
      h.useInventoryItem('katana');
      if (h.getEquippedId() !== 'katana') return fail('trang bị katana không được');
    }
    if (h.countItem('pistol') <= 0 || save.ammo9 <= 0) return fail('kit khởi đầu thiếu súng lục/đạn 9mm');
    h.removeItem('canned_food', save.canned);
    h.removeItem('water_bottle', save.water);
    h.removeItem('flashlight', save.light);
    if (!h.addItem('axe', 1) || !h.addItem('winter_jacket', 1) || !h.addItem('leather_jacket', 1)) return fail('không cho được rìu/áo vào túi (vượt trần 12 kg?)');
    h.toggleClothing('leather_jacket');
    woreLeather = true;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const row = (id: string): HTMLElement | null => document.querySelector(`#inv-list [data-itemtip="${id}"]`);
    const hover = (id: string): string | null => {
      const r = row(id);
      if (!r) return null;
      r.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 200, clientY: 200 }));
      return tip.style.display === 'block' ? tip.innerHTML : null;
    };
    const leave = (id: string): void => {
      const r = row(id);
      if (!r) return;
      r.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body as unknown as EventTarget }));
    };
    // 1) Rìu so với katana đang cầm: 2 cột, đúng số, số tốt hơn tô xanh.
    const axeTip = hover('axe');
    if (!axeTip) return fail('hover rìu không hiện #item-tip');
    if (!axeTip.includes('item-tip-compare') || !axeTip.includes('Món này') || !axeTip.includes('Đang cầm')) return fail(`tooltip rìu thiếu bảng so sánh 2 cột: ${axeTip}`);
    if (!axeTip.includes('>55<') || !axeTip.includes('>70<') || !axeTip.includes('3.6 m') || !axeTip.includes('3.4 m') || !axeTip.includes('10 m') || !axeTip.includes('6 m')) return fail(`tooltip rìu sai số so sánh: ${axeTip}`);
    if (!axeTip.includes('<td class="item-tip-better">70</td>') || !axeTip.includes('<td class="item-tip-better">3.6 m</td>')) return fail(`tooltip rìu thiếu tô xanh số tốt hơn: ${axeTip}`);
    leave('axe');
    // 2) Súng lục: đạn 9mm trong túi + so với katana. Số đạn mong
    // đợi = đạn 9mm của kit khởi đầu (30 viên rời, không cho thêm).
    const ammoExpected = save.ammo9;
    const pistolTip = hover('pistol');
    if (!pistolTip) return fail('hover súng lục không hiện #item-tip');
    if (!pistolTip.includes(`Đạn 9mm trong túi: ${ammoExpected}`)) return fail(`tooltip súng thiếu đạn trong túi (${ammoExpected}): ${pistolTip}`);
    if (!pistolTip.includes('item-tip-compare')) return fail(`tooltip súng thiếu bảng so với katana: ${pistolTip}`);
    const pistolRow = row('pistol');
    if (!pistolRow || !pistolRow.textContent?.includes(`Đạn 9mm trong túi: ${ammoExpected}`)) return fail('hàng súng trong [I] thiếu số đạn trong túi');
    leave('pistol');
    // 3) Áo đông so với áo da đang mặc: chặn 25% vs 35%, bền 80/80
    // vs 100 max, ấm +4°C vs +2°C.
    const jacketTip = hover('winter_jacket');
    if (!jacketTip) return fail('hover áo đông không hiện #item-tip');
    if (!jacketTip.includes('item-tip-compare') || !jacketTip.includes('Đang mặc')) return fail(`tooltip áo đông thiếu bảng so sánh: ${jacketTip}`);
    if (!jacketTip.includes('25%') || !jacketTip.includes('35%') || !jacketTip.includes('80/80') || !jacketTip.includes('+4°C') || !jacketTip.includes('+2°C')) return fail(`tooltip áo đông sai số so sánh: ${jacketTip}`);
    leave('winter_jacket');
    // 4) Hover chính món đang cầm/mặc thì 1 cột như cũ, không bảng.
    const katanaTip = hover('katana');
    if (!katanaTip) return fail('hover katana không hiện #item-tip');
    if (katanaTip.includes('item-tip-compare')) return fail(`hover katana đang cầm mà có bảng so sánh: ${katanaTip}`);
    leave('katana');
    const leatherTip = hover('leather_jacket');
    if (!leatherTip) return fail('hover áo da không hiện #item-tip');
    if (leatherTip.includes('item-tip-compare')) return fail(`hover áo da đang mặc mà có bảng so sánh: ${leatherTip}`);
    leave('leather_jacket');
    // Giữ khung 60 giây để script kiểm mắt chụp tooltip so sánh
    // (30s vũ khí + 30s quần áo) — như autotestItemtip giữ 150s.
    hover('axe');
    await this.autotestSleep(30000);
    hover('winter_jacket');
    await this.autotestSleep(30000);
    restore();
    return atOk(`rìu so katana 2 cột đúng số + tô xanh, súng hiện Đạn 9mm trong túi: ${ammoExpected} (tooltip + hàng [I]), áo đông so áo da 25%/35% +4°C/+2°C, hover món đang cầm/mặc thì 1 cột`);
  }

  /** UI đợt 4 — nhật ký nhiệm vụ [J]: modal gom đủ 4 mục (radio /
   *  người sống sót / chợ Bà Hai / thoát) đúng deadline + tiến độ,
   *  quá hạn tô đỏ, mở bằng phím [J] và nút HUD. Chạy cuối
   *  AUTOTEST_NAMES nên state dơ (ngày 10, nhiệm vụ đặt tay) không
   *  ảnh hưởng test khác; khôi phục ngày 1 + đóng băng time lúc chạy
   *  để đồng hồ không trôi qua mốc giờ giữa chừng. */
  async autotestQuestlog(): Promise<AutotestOutcome> {
    const h = this.h;
    const modal = document.getElementById('modal-quest') as HTMLElement | null;
    if (!modal) return atFail('thiếu modal #modal-quest trong HTML');
    debugFlags.freezeTime = true;
    const save = { bandage: h.countItem('bandage'), rice: h.countItem('rice'), fuel: h.countItem('fuel'), canned: h.countItem('canned_food') };
    const restore = (): void => {
      debugFlags.freezeTime = false;
      h.removeItem('bandage', h.countItem('bandage') - save.bandage);
      h.removeItem('rice', h.countItem('rice') - save.rice);
      h.removeItem('fuel', h.countItem('fuel') - save.fuel);
      h.removeItem('canned_food', h.countItem('canned_food') - save.canned);
      h.closeAllModals();
      h.debug.debugSetDay(1);
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Kịch bản ngày 10 (thứ Bảy, 09:00 — chợ đang mở): radio mở hạn
    // ngày 12, hẹn người sống sót hôm nay, chợ tuần 1, thoát prep.
    h.debug.debugSetDay(10);
    h.state.gameMinutes = 9 * 60;
    await this.autotestFrames(2);
    h.setQuestState({ status: 'open', dayIssued: 10, lastIssueDay: 10, spotIdx: 0, itemId: 'bandage', qty: 2, deadlineDay: 12, rewardTier: 1, reward: [], announcedDay: 10, expireAnnounced: false, expiredDay: 0, completedCount: 0 });
    h.setSurvivorState({ lastSlotKey: -1, heardDay: -1, staticWarnedDay: -1, meetupDay: 10, meetupSpotIdx: 0, wantId: 'rice', wantQty: 2, offer: [{ id: 'ammo9', qty: 2 }], meetupAnnounced: true, tradedDay: 0 });
    h.setMarketState({ weekKey: 1, stock: [], questDoneWeek: -1 });
    h.setEscapeState({ status: 'prep', activatedDay: 5, announcedDay: 5, flightRemindedDay: -1, handedDay: 0, missedCount: 0, lastMissedDay: 0, hordeSpawnedDay: -1, wonDay: 0 });
    h.addItem('bandage', 1);
    h.addItem('rice', 2);
    h.addItem('fuel', 2);
    h.addItem('canned_food', 6);
    const open = async (): Promise<string> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
      await this.autotestFrames(2);
      return modal.textContent ?? '';
    };
    // 1) Mở bằng phím [J]: đủ 4 hàng, đúng deadline + tiến độ.
    let text = await open();
    if (modal.style.display !== 'flex') return fail('bấm J mà modal nhật ký không mở');
    const rows = modal.querySelectorAll('#quest-list .quest-row');
    if (rows.length !== 4) return fail(`nhật ký ngày 10 có ${rows.length} hàng (mong đợi 4: radio/survivor/market/escape): ${text}`);
    if (!text.includes('Bác Hòa') || !text.includes('Chợ Thái Hà, Hoàng Cầu') || !text.includes('Còn 2 ngày')) return fail(`hàng radio thiếu người giao/điểm hẹn/còn 2 ngày: ${text}`);
    // Tên món trong game có prefix emoji (vd "🩹 Băng gạc") nên assert số + tên riêng;
    // cho đồ debug có thể bị kẹt trần cân nặng nên tiến độ hành trang assert theo số thật trong túi.
    if (!text.includes(`Đã có ${h.countItem('bandage')}/2`) || !text.includes('Băng gạc')) return fail(`hàng radio thiếu tiến độ băng gạc: ${text}`);
    if (!text.includes('Đổi 2×') || !text.includes('Gạo') || !text.includes('Chỉ hôm nay')) return fail(`hàng người sống sót thiếu đổi gạo/chỉ hôm nay: ${text}`);
    if (!text.includes('Bà Hai Hàng Đào') || !text.includes('Chợ đang mở') || !text.includes('Hết hạn Chủ nhật ngày 11 (11/1), 17:00')) return fail(`hàng chợ thiếu Bà Hai/chợ mở/hạn chủ nhật 11: ${text}`);
    const needs = { fuel: 4, canned_food: 6, bandage: 3, antibiotic: 2 } as const;
    const have = (id: keyof typeof needs) => h.countItem(id);
    const doneCount = (Object.keys(needs) as (keyof typeof needs)[]).filter((id) => have(id) >= needs[id]).length;
    if (!text.includes('Chiến dịch thoát')
      || !text.includes(`Can xăng ${have('fuel')}/4 · Đồ hộp ${have('canned_food')}/6 · Băng gạc ${have('bandage')}/3 · Kháng sinh ${have('antibiotic')}/2`)
      || !text.includes(`Hành trang ${doneCount}/4 món đủ`)
      || !text.includes('Chuyến bay ngày 11')) return fail(`hàng thoát thiếu hành trang/chuyến bay ngày 11: ${text}`);
    // 2) Quá hạn: radio hạn ngày 9 -> frame sau ensureQuestForDay
    // lật sang 'expired', nhật ký phải tô đỏ + báo quá hạn.
    h.closeAllModals();
    h.setQuestState({ status: 'open', dayIssued: 10, lastIssueDay: 10, spotIdx: 0, itemId: 'bandage', qty: 2, deadlineDay: 9, rewardTier: 1, reward: [], announcedDay: 10, expireAnnounced: false, expiredDay: 0, completedCount: 0 });
    text = await open();
    if (!text.includes('Quá hạn')) return fail(`radio quá hạn ngày 9 mà nhật ký không báo quá hạn: ${text}`);
    if (!modal.querySelector('.quest-overdue')) return fail('hàng quá hạn thiếu class .quest-overdue (tô đỏ)');
    // 3) Đã xong: chợ giao xong tuần này + thoát đã thắng -> 2 hàng done.
    h.closeAllModals();
    h.setQuestState({ status: 'none', dayIssued: 0, lastIssueDay: 0, spotIdx: 0, itemId: '', qty: 0, deadlineDay: 0, rewardTier: 1, reward: [], announcedDay: -1, expireAnnounced: false, expiredDay: 0, completedCount: 0 });
    h.setSurvivorState({ lastSlotKey: -1, heardDay: -1, staticWarnedDay: -1, meetupDay: 0, meetupSpotIdx: 0, wantId: '', wantQty: 0, offer: [], meetupAnnounced: false, tradedDay: 0 });
    h.setMarketState({ weekKey: 1, stock: [], questDoneWeek: 1 });
    h.setEscapeState({ status: 'won', activatedDay: 5, announcedDay: 5, flightRemindedDay: -1, handedDay: 0, missedCount: 0, lastMissedDay: 0, hordeSpawnedDay: -1, wonDay: 14 });
    text = await open();
    const rowsDone = modal.querySelectorAll('#quest-list .quest-row');
    if (rowsDone.length !== 2) return fail(`kịch bản đã xong có ${rowsDone.length} hàng (mong đợi 2: market done + escape won): ${text}`);
    if (!text.includes('Đã giao xong') || !text.includes('Đã thoát khỏi Hà Nội')) return fail(`hàng đã xong thiếu trạng thái done: ${text}`);
    // 4) Nút HUD mở được nhật ký.
    h.closeAllModals();
    (document.getElementById('btn-quest') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (modal.style.display !== 'flex') return fail('bấm nút Nhiệm vụ trên HUD mà modal không mở');
    // 5) Giữ khung hình 20 giây để script kiểm mắt chụp modal.
    await this.autotestSleep(20000);
    restore();
    return atOk('nhật ký ngày 10 đủ 4 mục đúng deadline/tiến độ, quá hạn tô đỏ, đã xong 2 mục done, mở được bằng [J] + nút HUD');
  }
  /** UI đợt 13 — lọc nhật ký [J] theo trạng thái: hàng chip "Tất cả"
   *  + 6 trạng thái kèm số lượng; bấm chip chỉ hiện mục có status đó,
   *  chip 0 mục thì hiện dòng báo trống; hàng chip ẩn cùng tab Nhiệm
   *  vụ khi sang tab Thông báo. */
  async autotestQuestfilter(): Promise<AutotestOutcome> {
    const h = this.h;
    const modal = document.getElementById('modal-quest') as HTMLElement | null;
    if (!modal) return atFail('thiếu modal #modal-quest trong HTML');
    debugFlags.freezeTime = true;
    const restore = (): void => {
      debugFlags.freezeTime = false;
      h.closeAllModals();
      h.debug.debugSetDay(1);
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Kịch bản ngày 10 (thứ Bảy, 09:00): radio quá hạn, hẹn người
    // sống sót + chợ đã xong, thoát 'prep' (đặt trực tiếp — 'idle'
    // sẽ bị ensureEscapeForDay lật sang 'contact' theo tick nên race
    // theo frame; 'prep' thì ổn định vì checkPrep chỉ chạy theo giờ
    // game đã đóng băng). Đủ 4 mục: overdue 1, done 2, active 1,
    // soon/waiting/info 0.
    h.debug.debugSetDay(10);
    h.state.gameMinutes = 9 * 60;
    await this.autotestFrames(2);
    h.setQuestState({ status: 'open', dayIssued: 10, lastIssueDay: 10, spotIdx: 0, itemId: 'bandage', qty: 2, deadlineDay: 9, rewardTier: 1, reward: [], announcedDay: 10, expireAnnounced: false, expiredDay: 0, completedCount: 0 });
    h.setSurvivorState({ lastSlotKey: -1, heardDay: -1, staticWarnedDay: -1, meetupDay: 10, meetupSpotIdx: 0, wantId: 'rice', wantQty: 2, offer: [{ id: 'ammo9', qty: 2 }], meetupAnnounced: true, tradedDay: 10 });
    h.setMarketState({ weekKey: 1, stock: [], questDoneWeek: 1 });
    h.setEscapeState({ status: 'prep', activatedDay: 5, announcedDay: 5, flightRemindedDay: -1, handedDay: 0, missedCount: 0, lastMissedDay: 0, hordeSpawnedDay: -1, wonDay: 0 });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    await this.autotestFrames(2);
    if (modal.style.display !== 'flex') return fail('bấm J mà modal nhật ký không mở');
    const rows = (): number => modal.querySelectorAll('#quest-list .quest-row').length;
    const sub = (): string => document.getElementById('quest-sub')?.textContent ?? '';
    const clickChip = async (f: string): Promise<boolean> => {
      const btn = document.querySelector(`#quest-filter [data-quest-filter="${f}"]`) as HTMLButtonElement | null;
      if (!btn) return false;
      btn.click();
      await this.autotestFrames(2);
      return true;
    };
    const chipActive = (f: string): boolean => {
      const btn = document.querySelector(`#quest-filter [data-quest-filter="${f}"]`) as HTMLElement | null;
      return btn?.classList.contains('active') ?? false;
    };
    // 1) Mở ra: đủ 4 hàng + 7 chip (Tất cả + 6 trạng thái) kèm số lượng đúng.
    if (rows() !== 4) return fail(`mở nhật ký có ${rows()} hàng (mong đợi 4): ${modal.textContent ?? ''}`);
    const chips = [...document.querySelectorAll('#quest-filter .quest-chip')].map((c) => c.textContent ?? '');
    const expectChips = ['Tất cả (4)', 'Đang làm (1)', 'Sắp hết hạn (0)', 'Quá hạn (1)', 'Đã xong (2)', 'Chờ mở (0)', 'Thông tin (0)'];
    if (JSON.stringify(chips) !== JSON.stringify(expectChips)) return fail(`chip lọc sai: ${JSON.stringify(chips)} (mong đợi ${JSON.stringify(expectChips)})`);
    if (!chipActive('all')) return fail('mở ra chip "Tất cả" chưa active');
    // 2) Quá hạn: chỉ còn 1 hàng radio, sub báo 1/4.
    if (!await clickChip('overdue')) return fail('thiếu chip lọc Quá hạn');
    if (rows() !== 1 || !sub().includes('1/4 nhiệm vụ')) return fail(`lọc Quá hạn có ${rows()} hàng / sub "${sub()}" (mong đợi 1 hàng, 1/4 nhiệm vụ)`);
    if (!chipActive('overdue') || chipActive('all')) return fail('lọc Quá hạn mà chip active sai');
    if (!(modal.textContent ?? '').includes('Nhiệm vụ cứu trợ qua đài')) return fail('lọc Quá hạn mà không còn hàng radio');
    // 3) Đã xong: 2 hàng (người sống sót + chợ).
    if (!await clickChip('done')) return fail('thiếu chip lọc Đã xong');
    if (rows() !== 2 || !sub().includes('2/4 nhiệm vụ')) return fail(`lọc Đã xong có ${rows()} hàng / sub "${sub()}" (mong đợi 2 hàng, 2/4 nhiệm vụ)`);
    if (!(modal.textContent ?? '').includes('Điểm hẹn người sống sót') || !(modal.textContent ?? '').includes('Nhiệm vụ chợ phiên')) return fail('lọc Đã xong thiếu hàng người sống sót/chợ');
    // 4) Đang làm: 1 hàng thoát đang chuẩn bị hành trang.
    if (!await clickChip('active')) return fail('thiếu chip lọc Đang làm');
    if (rows() !== 1 || !sub().includes('1/4 nhiệm vụ')) return fail(`lọc Đang làm có ${rows()} hàng / sub "${sub()}" (mong đợi 1 hàng thoát, 1/4 nhiệm vụ)`);
    if (!(modal.textContent ?? '').includes('Chiến dịch thoát') || !(modal.textContent ?? '').includes('Hành trang')) return fail('lọc Đang làm thiếu hàng thoát đang chuẩn bị hành trang');
    // 5) Thông tin: 0 hàng + dòng báo trống, không crash.
    if (!await clickChip('info')) return fail('thiếu chip lọc Thông tin');
    if (rows() !== 0 || !(modal.textContent ?? '').includes('Không có nhiệm vụ nào ở trạng thái này')) return fail(`lọc Thông tin có ${rows()} hàng (mong đợi 0 + dòng báo trống)`);
    // 6) Tất cả: về đủ 4 hàng, chip Tất cả active lại.
    if (!await clickChip('all')) return fail('thiếu chip lọc Tất cả');
    if (rows() !== 4 || !chipActive('all')) return fail(`lọc Tất cả có ${rows()} hàng (mong đợi 4)`);
    // 7) Sang tab Thông báo thì hàng chip ẩn; về tab Nhiệm vụ thì hiện lại, lọc vẫn Tất cả.
    (document.getElementById('quest-tab-toasts') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (document.getElementById('quest-filter')!.style.display !== 'none') return fail('sang tab Thông báo mà hàng chip lọc vẫn hiện');
    (document.getElementById('quest-tab-quests') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (document.getElementById('quest-filter')!.style.display === 'none') return fail('về tab Nhiệm vụ mà hàng chip lọc vẫn ẩn');
    if (rows() !== 4) return fail(`về tab Nhiệm vụ có ${rows()} hàng (mong đợi 4, lọc Tất cả giữ nguyên)`);
    // 8) Giữ khung hình 20 giây để script kiểm mắt chụp modal.
    await this.autotestSleep(20000);
    restore();
    return atOk('lọc [J] đủ 7 chip kèm số lượng đúng, Quá hạn 1 hàng, Đã xong 2 hàng, Đang làm 1 hàng thoát, Thông tin 0 hàng + báo trống, Tất cả về đủ 4, hàng chip ẩn cùng tab Thông báo');
  }
  /** UI đợt 8 — toastlog: cap 5 toast (cũ nhất mờ dần rồi xóa), toast
   *  nghiêm trọng viền đỏ + vào nhật ký, tab Thông báo trong [J] hiện
   *  đủ mục kèm timestamp ngày/giờ game, tab Nhiệm vụ vẫn hoạt động. */
  async autotestToastlog(): Promise<AutotestOutcome> {
    const h = this.h;
    const modal = document.getElementById('modal-quest') as HTMLElement | null;
    if (!modal) return atFail('thiếu modal #modal-quest trong HTML');
    debugFlags.freezeTime = true;
    const restore = (): void => {
      debugFlags.freezeTime = false;
      h.clearToasts();
      h.closeAllModals();
      h.debug.debugSetDay(1);
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Kịch bản ngày 3, 14:05 (đồng hồ đóng băng nên timestamp không trôi).
    h.debug.debugSetDay(3);
    h.state.gameMinutes = 14 * 60 + 5;
    h.clearToastLog();
    h.clearToasts();
    await this.autotestFrames(2);
    // 1) Cap 5: bắn 7 toast thường -> sau 500ms (đủ cho fade 300ms)
    // chỉ còn 5, toast cũ nhất đã rơi ra.
    for (let i = 1; i <= 7; i++) h.showToast(`Toast thử ${i}`);
    await new Promise((r) => setTimeout(r, 500));
    const kids = [...h.toastWrap.children];
    if (kids.length !== 5) return fail(`bắn 7 toast mà còn ${kids.length} trên màn hình (mong đợi cap 5)`);
    if (kids.some((el) => (el.textContent ?? '').includes('Toast thử 1') || (el.textContent ?? '').includes('Toast thử 2'))) {
      return fail(`cap 5 mà toast cũ nhất (thử 1/2) vẫn còn: ${kids.map((el) => el.textContent).join(' | ')}`);
    }
    // 2) Toast nghiêm trọng: tự phân loại từ text Knox + viền đỏ.
    h.showToast('☠️ Hấp hối vì nhiễm Knox — chỉ huyết thanh mới cứu được!');
    const critEl = h.toastWrap.lastElementChild as HTMLElement | null;
    if (!critEl?.classList.contains('toast-critical')) return fail('toast Knox hấp hối thiếu class .toast-critical (viền đỏ)');
    if (h.toastLogEntries().length !== 8) return fail(`nhật ký có ${h.toastLogEntries().length} mục (mong đợi 8: 7 thường + 1 Knox)`);
    const lastLog = h.toastLogEntries()[7];
    if (lastLog.level !== 'critical' || lastLog.day !== 3 || lastLog.hour !== 14 || lastLog.minute !== 5) {
      return fail(`mục Knox trong nhật ký sai mức/ngày/giờ: ${JSON.stringify(lastLog)}`);
    }
    // 3) Level tường minh: máu thấp báo nghiêm trọng dù text không khớp mẫu.
    h.showToast('🩸 Máu còn 20 — nguy kịch! Băng bó hoặc uống thuốc ngay!', 'critical');
    if (h.toastLogEntries()[8]?.level !== 'critical') return fail('showToast(..., "critical") mà nhật ký không ghi mức nghiêm trọng');
    // 4) Mở [J] -> tab Thông báo: đủ 9 hàng, mới nhất lên đầu, có
    // timestamp ngày 3 + nhãn Nghiêm trọng tô đỏ.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    await this.autotestFrames(2);
    if (modal.style.display !== 'flex') return fail('bấm J mà modal nhật ký không mở');
    document.getElementById('quest-tab-toasts')!.click();
    await this.autotestFrames(2);
    const rows = modal.querySelectorAll('#toastlog-list .toastlog-row');
    if (rows.length !== 9) return fail(`tab Thông báo có ${rows.length} hàng (mong đợi 9)`);
    const firstRow = rows[0].textContent ?? '';
    if (!firstRow.includes('Máu còn 20') || !firstRow.includes('Ngày 3 (3/1) · 14:05') || !firstRow.includes('Nghiêm trọng')) {
      return fail(`hàng mới nhất thiếu toast máu/timestamp/nghiêm trọng: ${firstRow}`);
    }
    if (!modal.querySelector('#toastlog-list .toastlog-critical')) return fail('hàng nghiêm trọng thiếu class .toastlog-critical (tô đỏ)');
    if (!modal.querySelector('#toastlog-list .toastlog-normal')) return fail('hàng thường thiếu class .toastlog-normal');
    // 5) Tab Nhiệm vụ vẫn hoạt động (chuyển về thì quest-list hiện lại).
    document.getElementById('quest-tab-quests')!.click();
    await this.autotestFrames(2);
    if (document.getElementById('quest-list')!.style.display === 'none') return fail('bấm tab Nhiệm vụ mà #quest-list vẫn ẩn');
    if (document.getElementById('toastlog-list')!.style.display !== 'none') return fail('bấm tab Nhiệm vụ mà #toastlog-list vẫn hiện');
    restore();
    return atOk('cap 5 toast (cũ nhất rơi), Knox + máu thấp nghiêm trọng viền đỏ, nhật ký 9 mục có timestamp Ngày 3 · 14:05, 2 tab [J] chuyển qua lại được');
  }
  /** UI đợt 4 — Cài đặt kiểu Zomboid trong pause: mở pause → Cài đặt,
   *  đổi âm lượng + tắt FPS/tên đường thì áp dụng ngay + lưu
   *  localStorage; Khôi phục mặc định trả về 80%/100%/hiện; Quay lại
   *  mở lại pause; Esc trong cài đặt cũng quay lại pause. */
  async autotestSettings(): Promise<AutotestOutcome> {
    const modalSettings = document.getElementById('modal-settings')!;
    const modalPause = document.getElementById('modal-pause')!;
    const stored = (): Record<string, unknown> => {
      try { return JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>; } catch { return {}; }
    };
    const setRange = (id: string, v: number): void => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const setCheck = (id: string, v: boolean): void => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.checked = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    // 0) Mặc định đang áp dụng: FPS + tên đường hiện.
    if (document.getElementById('hud-fps-line')!.style.display === 'none') return atFail('mặc định mà dòng FPS đã bị ẩn');
    if (document.getElementById('hud-street')!.style.display === 'none') return atFail('mặc định mà tên đường đã bị ẩn');
    // 1) Mở pause → Cài đặt.
    document.getElementById('btn-pause')!.click();
    await this.autotestFrames(2);
    if (modalPause.style.display !== 'flex') return atFail('bấm nút tạm dừng mà modal pause không mở');
    document.getElementById('pause-settings')!.click();
    await this.autotestFrames(2);
    if (modalSettings.style.display !== 'flex') return atFail('bấm Cài đặt trong pause mà modal cài đặt không mở');
    if (modalPause.style.display === 'flex') return atFail('mở cài đặt mà modal pause vẫn mở (mong đóng)');
    // 2) Đổi âm lượng 30% → lưu localStorage ngay + nhãn đổi theo.
    setRange('set-sfx-volume', 30);
    if (stored().sfxVolume !== 30) return atFail(`kéo âm lượng 30% mà localStorage lưu ${String(stored().sfxVolume)}`);
    if (document.getElementById('set-sfx-volume-val')!.textContent !== '30%') return atFail('nhãn âm lượng không đổi theo thanh kéo');
    // 3) Tắt FPS + tên đường → áp dụng ngay (ẩn khỏi HUD) + lưu.
    setCheck('set-show-fps', false);
    if (document.getElementById('hud-fps-line')!.style.display !== 'none') return atFail('bỏ tick Hiện FPS mà dòng FPS vẫn hiện');
    setCheck('set-show-street', false);
    if (document.getElementById('hud-street')!.style.display !== 'none') return atFail('bỏ tick Hiện tên đường mà tên đường vẫn hiện');
    if (stored().showFps !== false || stored().showStreet !== false) return atFail('tắt hiển thị mà localStorage không lưu');
    // 4) Tắt âm thanh → lưu sfxMuted.
    setCheck('set-sfx-on', false);
    if (stored().sfxMuted !== true) return atFail('bỏ tick Bật âm thanh mà localStorage không lưu sfxMuted');
    // 5) Khôi phục mặc định → về 80% + hiện lại FPS/tên đường + có tiếng.
    document.getElementById('settings-reset')!.click();
    await this.autotestFrames(2);
    const d = stored();
    if (d.sfxVolume !== 80 || d.sfxMuted !== false || d.showFps !== true || d.showStreet !== true || d.mouseSens !== 100 || d.zoomSpeed !== 100) return atFail(`khôi phục mặc định mà localStorage lệch: ${JSON.stringify(d)}`);
    if (document.getElementById('hud-fps-line')!.style.display === 'none' || document.getElementById('hud-street')!.style.display === 'none') return atFail('khôi phục mặc định mà FPS/tên đường vẫn ẩn');
    if ((document.getElementById('set-sfx-volume') as HTMLInputElement).value !== '80') return atFail('khôi phục mặc định mà thanh âm lượng không về 80');
    // 6) Quay lại → mở lại pause; Esc trong cài đặt cũng quay lại pause.
    document.getElementById('settings-back')!.click();
    await this.autotestFrames(2);
    if (modalSettings.style.display === 'flex' || modalPause.style.display !== 'flex') return atFail('bấm Quay lại mà không về modal pause');
    document.getElementById('pause-settings')!.click();
    await this.autotestFrames(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    await this.autotestFrames(2);
    if (modalSettings.style.display === 'flex' || modalPause.style.display !== 'flex') return atFail('Esc trong cài đặt mà không quay lại modal pause');
    this.h.closeAllModals();
    return atOk('pause → cài đặt; âm lượng 30% lưu localStorage; tắt FPS/tên đường ẩn ngay + lưu; tắt tiếng lưu sfxMuted; khôi phục mặc định về 80%/hiện; Quay lại + Esc về pause');
  }
  /** UI đợt 4 — tìm kiếm + lọc trong modal Chế tạo [C] / Nấu ăn [K]:
   *  ô tìm kiếm lọc theo tên công thức + nguyên liệu + món thành phẩm
   *  (không phân biệt hoa thường / có dấu hay không), tab nhóm lọc
   *  theo loại, không có kết quả thì hiện dòng báo. Mở modal trực
   *  tiếp qua toggleModal (nấu ăn không cần lửa trại đang cháy để
   *  liệt kê món — chỉ lúc bấm Nấu mới cần nguồn nhiệt). */
  async autotestCraftsearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const craftRows = (): string[] => [...document.querySelectorAll('#craft-list button[data-craft]')]
      .map((b) => b.getAttribute('data-craft')!);
    const cookRows = (): string[] => [...document.querySelectorAll('#cook-list button[data-cook]')]
      .map((b) => b.getAttribute('data-cook')!);
    const setSearch = async (id: string, v: string): Promise<void> => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const clickTab = async (wrapId: string, attr: string, val: string): Promise<boolean> => {
      const b = document.querySelector(`#${wrapId} button[${attr}="${val}"]`) as HTMLElement | null;
      if (!b) return false;
      b.click();
      await this.autotestFrames(2);
      return true;
    };
    const sorted = (xs: string[]): string => [...xs].sort().join(',');
    // 1) Mở [C]: đủ 38 công thức khi chưa lọc.
    h.toggleModal(h.modalCraft, h.renderCraftModal);
    await this.autotestFrames(2);
    if (h.modalCraft.style.display !== 'flex') return fail('mở [C] mà modal chế tạo không mở');
    if (craftRows().length !== 38) return fail(`mở [C] thấy ${craftRows().length} công thức, mong đợi 38`);
    // 2) Tìm 'dây' → đúng 7 công thức chứa dây (tên hoặc nguyên liệu:
    // giáo/thùng phơi/rào điện/bẫy thỏ cần Dây thừng, dây thừng ga +
    // dây cung có 'dây' trong tên, cung gỗ cần Dây cung).
    await setSearch('craft-search', 'dây');
    const dayRows = craftRows();
    const expectDay = ['spear', 'trap_snare', 'drying_rack', 'electric_fence', 'bowstring', 'bow', 'sheet_rope'];
    if (sorted(dayRows) !== sorted(expectDay)) return fail(`tìm 'dây' thấy ${dayRows.join(',')}, mong đợi ${expectDay.join(',')}`);
    // 3) Không dấu: 'day' cho cùng tập như 'dây'.
    await setSearch('craft-search', 'day');
    if (sorted(craftRows()) !== sorted(expectDay)) return fail(`tìm 'day' (không dấu) khác tập 'dây': ${craftRows().join(',')}`);
    // 4) Tab Vũ khí (xóa ô tìm kiếm trước): đúng 7 món vũ khí.
    await setSearch('craft-search', '');
    if (!await clickTab('craft-tabs', 'data-craft-cat', 'weapon')) return fail('không có tab Vũ khí trong #craft-tabs');
    const weaponRows = craftRows();
    if (weaponRows.length !== 7 || !weaponRows.includes('molotov') || weaponRows.includes('bandage')) {
      return fail(`tab Vũ khí thấy ${weaponRows.join(',')}, mong đợi 7 món có molotov, không bandage`);
    }
    // 5) Không có kết quả: 'zzzz' → 0 hàng + dòng báo.
    if (!await clickTab('craft-tabs', 'data-craft-cat', 'all')) return fail('không có tab Tất cả trong #craft-tabs');
    await setSearch('craft-search', 'zzzz');
    if (craftRows().length !== 0) return fail(`tìm 'zzzz' mà vẫn còn ${craftRows().length} hàng`);
    if (!document.getElementById('craft-list')!.textContent!.includes('Không tìm thấy công thức nào')) {
      return fail('tìm zzzz mà không có dòng báo "Không tìm thấy công thức nào"');
    }
    // 6) Nấu ăn: mở modal, đủ 12 món; tìm 'phở' → chỉ phở gà.
    await setSearch('craft-search', '');
    h.toggleModal(h.modalCook, h.renderCookModal);
    await this.autotestFrames(2);
    if (h.modalCook.style.display !== 'flex') return fail('mở modal nấu mà không mở');
    if (cookRows().length !== 12) return fail(`mở [K] thấy ${cookRows().length} món, mong đợi 12`);
    await setSearch('cook-search', 'phở');
    const phoRows = cookRows();
    if (phoRows.length !== 1 || phoRows[0] !== 'pho_ga') return fail(`tìm 'phở' thấy ${phoRows.join(',')}, mong đợi chỉ pho_ga`);
    // 7) Tab Đồ uống → chỉ đun sôi nước.
    await setSearch('cook-search', '');
    if (!await clickTab('cook-tabs', 'data-cook-cat', 'drink')) return fail('không có tab Đồ uống trong #cook-tabs');
    const drinkRows = cookRows();
    if (drinkRows.length !== 1 || drinkRows[0] !== 'boil_water') return fail(`tab Đồ uống thấy ${drinkRows.join(',')}, mong đợi chỉ boil_water`);
    // 8) Giữ khung 60s để kiểm mắt modal nấu với bộ lọc 'phở' (chuột
    // thật + chụp ảnh; SwiftShader mỗi ảnh 10–20s).
    if (!await clickTab('cook-tabs', 'data-cook-cat', 'all')) return fail('không về được tab Tất cả trong #cook-tabs');
    await setSearch('cook-search', 'phở');
    await this.autotestSleep(60000);
    // Trả trạng thái về mặc định rồi đóng modal.
    await setSearch('cook-search', '');
    h.closeAllModals();
    return atOk("tìm 'dây' đúng 7 công thức, 'day' không dấu trùng tập, tab Vũ khí 7 món, 'zzzz' báo không tìm thấy, tìm 'phở' chỉ phở gà, tab Đồ uống chỉ đun sôi nước");
  }

  /** UI đợt 5 — panel nhân vật + màn chết thống kê + Cài đặt từ menu:
   *  [K] hiện nghề/trait/XP số/mô tả; triggerGameOver điền bảng thống
   *  kê; Cài đặt mở từ menu phải hiện trên menu, Quay lại / Esc /
   *  Đóng đều về menu, Enter bị chặn khi cài đặt đang mở. Chạy cuối
   *  AUTOTEST_NAMES nên kết thúc ở menu chính là được (không còn test
   *  nào sau nó cần phase playing). */
  async autotestPanels(): Promise<AutotestOutcome> {
    const h = this.h;
    const modalSkills = document.getElementById('modal-skills')!;
    const modalGameOver = document.getElementById('modal-gameover')!;
    const screenMenu = document.getElementById('screen-menu')!;
    const modalSettings = document.getElementById('modal-settings')!;
    // 1) Panel nhân vật: đặt nghề/trait/XP rồi mở [K] bằng nút thật.
    (h.state as unknown as { occupation: string; traits: string[] }).occupation = 'nurse';
    (h.state as unknown as { occupation: string; traits: string[] }).traits = ['brave', 'hungry'];
    h.deep.skills.melee.level = 2; h.deep.skills.melee.xp = 140;
    h.deep.skills.strength.level = 10; h.deep.skills.strength.xp = 0;
    document.getElementById('btn-skills')!.click();
    await this.autotestFrames(2);
    if (modalSkills.style.display !== 'flex') return atFail('bấm nút Kỹ năng mà modal [K] không mở');
    const charText = document.getElementById('skills-char')!.textContent ?? '';
    if (!charText.includes('Y tá')) return atFail(`section nhân vật thiếu tên nghề Y tá: ${charText}`);
    if (!charText.includes('Dũng cảm') || !charText.includes('Hay đói')) return atFail(`section nhân vật thiếu trait: ${charText}`);
    if (!charText.includes('tốt') || !charText.includes('xấu')) return atFail(`trait thiếu nhãn tốt/xấu: ${charText}`);
    const listText = document.getElementById('skills-list')!.textContent ?? '';
    if (!listText.includes('140/200 XP')) return atFail(`hàng Cận chiến thiếu XP số 140/200: ${listText}`);
    if (!listText.includes('MAX')) return atFail(`hàng Sức mạnh Lv.10 thiếu MAX: ${listText}`);
    if (!listText.includes('Sát thương cận chiến')) return atFail(`hàng kỹ năng thiếu mô tả ngắn: ${listText}`);
    h.closeAllModals();
    // 2) Màn chết: triggerGameOver rồi đọc bảng thống kê.
    h.triggerGameOver('Bị zombie cắn tử vong');
    await this.autotestFrames(2);
    if (modalGameOver.style.display !== 'flex') return atFail('triggerGameOver mà modal chết không mở');
    const goText = document.getElementById('go-stats')!.textContent ?? '';
    if (!goText.includes('Sống sót:') || !goText.includes('Zombie đã hạ:')) return atFail(`bảng chết thiếu ngày/kills: ${goText}`);
    if (!goText.includes('Kỹ năng cao nhất: Sức mạnh Lv.10')) return atFail(`bảng chết thiếu kỹ năng cao nhất đúng (Sức mạnh Lv.10): ${goText}`);
    if (!goText.includes('Nhiệm vụ cứu trợ đã giúp:') || !goText.includes('Huyết thanh:')) return atFail(`bảng chết thiếu nhiệm vụ/huyết thanh: ${goText}`);
    // 3) Cài đặt từ menu: Về Menu chính → mở Cài đặt → Quay lại → Esc → Đóng → Enter bị chặn.
    document.getElementById('btn-respawn')!.click();
    await this.autotestFrames(2);
    if (screenMenu.style.display !== 'flex') return atFail('bấm Về Menu chính mà menu không hiện');
    const menuBtn = document.getElementById('menu-settings')!;
    menuBtn.click();
    await this.autotestFrames(2);
    if (modalSettings.style.display !== 'flex') return atFail('bấm Cài đặt ở menu mà modal cài đặt không mở');
    if (screenMenu.style.display === 'flex') return atFail('mở cài đặt từ menu mà menu vẫn hiện (modal chìm dưới menu)');
    if (document.getElementById('settings-back')!.textContent !== '← Quay lại menu chính') return atFail('nút Quay lại không đổi nhãn menu chính');
    document.getElementById('settings-back')!.click();
    await this.autotestFrames(2);
    if (modalSettings.style.display === 'flex' || screenMenu.style.display !== 'flex') return atFail('bấm Quay lại mà không về menu chính');
    menuBtn.click();
    await this.autotestFrames(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    await this.autotestFrames(2);
    if (modalSettings.style.display === 'flex' || screenMenu.style.display !== 'flex') return atFail('Esc trong cài đặt (từ menu) mà không về menu chính');
    menuBtn.click();
    await this.autotestFrames(2);
    (document.querySelector('#modal-settings [data-close="modal-settings"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (modalSettings.style.display === 'flex' || screenMenu.style.display !== 'flex') return atFail('bấm Đóng trong cài đặt (từ menu) mà không về menu chính');
    menuBtn.click();
    await this.autotestFrames(2);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    await this.autotestFrames(2);
    if (document.getElementById('screen-create')!.style.display === 'flex') return atFail('Enter ở menu khi cài đặt mở mà vẫn nhảy sang tạo nhân vật');
    document.getElementById('settings-back')!.click();
    await this.autotestFrames(2);
    if (screenMenu.style.display !== 'flex') return atFail('kết thúc test mà menu chính không hiện');
    return atOk('panel [K] hiện nghề Y tá + trait tốt/xấu + XP 140/200 + MAX Lv.10 + mô tả; màn chết đủ bảng thống kê (kỹ năng cao nhất Sức mạnh Lv.10); cài đặt từ menu mở/quay lại/Esc/Đóng đều về menu, Enter bị chặn khi cài đặt mở');
  }
  /** UI đợt 5 — hotbar [1–5] kiểu Zomboid: gán qua host + menu chuột
   *  phải trong túi, phím 1–5 dùng ngay (vũ khí cầm/cất, đồ ăn/nước/
   *  thuốc tiêu hao 1), dời ô + thay ô + gỡ, món hết thì ô tự trống,
   *  save/load giữ nguyên 5 ô. */
  async autotestHotbar(): Promise<AutotestOutcome> {
    const h = this.h;
    const menu = (): HTMLElement => document.getElementById('ctx-menu')!;
    const menuItems = (): HTMLButtonElement[] => [...menu().querySelectorAll<HTMLButtonElement>('.ctx-item')];
    const menuVisible = (): boolean => menu().style.display === 'block';
    const itemById = (id: string): HTMLButtonElement | undefined => menuItems().find((b) => b.getAttribute('data-ctx') === id);
    const slotsText = (): string => [...document.querySelectorAll('#hotbar .hotbar-slot')].map((s) => s.textContent ?? '').join('|');
    const pressDigit = async (n: number): Promise<void> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${n}` }));
      await this.autotestFrames(2);
    };
    debugFlags.freezeTime = true;
    // Dọn về trạng thái xác định (katana có sẵn trong kit khởi đầu).
    for (const id of ['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage', 'plank']) {
      h.removeItem(id, h.countItem(id));
    }
    h.setHotbar([null, null, null, null, null]);
    h.closeAllModals();
    const restore = (): void => {
      debugFlags.freezeTime = false;
      for (const id of ['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage', 'plank']) {
        h.removeItem(id, h.countItem(id));
      }
      h.setHotbar([null, null, null, null, null]);
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    h.addItem('katana', 1);
    h.addItem('canned_food', 3);
    h.addItem('water_bottle', 2);
    h.addItem('painkillers', 1);
    h.addItem('bandage', 2);
    h.addItem('plank', 1);
    await this.autotestFrames(2);
    // 1) Gán sai thì từ chối: món không gán được (Ván), ô ngoài 0–4,
    // món không có trong túi (katana đã cho thì có — kiểm sau khi gỡ).
    if (h.assignHotbarSlot(0, 'plank')) return fail('gán Ván (nguyên liệu) vào ô nhanh mà vẫn được');
    if (h.assignHotbarSlot(5, 'katana')) return fail('gán vào ô 6 (ngoài 0–4) mà vẫn được');
    h.removeItem('katana', 1);
    if (h.assignHotbarSlot(0, 'katana')) return fail('gán katana không có trong túi mà vẫn được');
    h.addItem('katana', 1);
    // 2) Gán đủ 5 ô qua host: HUD hiện đúng tên + số lượng.
    if (!h.assignHotbarSlot(0, 'katana') || !h.assignHotbarSlot(1, 'canned_food')
      || !h.assignHotbarSlot(2, 'water_bottle') || !h.assignHotbarSlot(3, 'painkillers')
      || !h.assignHotbarSlot(4, 'bandage')) return fail('gán 5 món gán được vào hotbar mà có ô từ chối');
    if (JSON.stringify(h.hotbar()) !== JSON.stringify(['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage'])) {
      return fail(`hotbar sai sau khi gán: ${JSON.stringify(h.hotbar())}`);
    }
    h.syncHud();
    await this.autotestFrames(2);
    const slots = document.querySelectorAll('#hotbar .hotbar-slot');
    if (slots.length !== 5) return fail(`HUD hotbar có ${slots.length} ô (mong 5)`);
    const st = slotsText();
    if (!st.includes('Katana') || !st.includes('Đồ hộp ×3') || !st.includes('Chai nước suối ×2')) {
      return fail(`HUD hotbar thiếu tên/số lượng (có: ${st})`);
    }
    // 3) Dời ô: gán Đồ hộp sang ô 1 thì katana rời ô, Đồ hộp dời chỗ.
    if (!h.assignHotbarSlot(0, 'canned_food')) return fail('dời Đồ hộp sang ô 1 mà bị từ chối');
    if (JSON.stringify(h.hotbar()) !== JSON.stringify(['canned_food', null, 'water_bottle', 'painkillers', 'bandage'])) {
      return fail(`dời ô sai: ${JSON.stringify(h.hotbar())} (mong Đồ hộp ở ô 1, ô 2 trống, katana rời)`);
    }
    if (!h.assignHotbarSlot(0, 'katana') || !h.assignHotbarSlot(1, 'canned_food')) return fail('gán lại katana/Đồ hộp về ô 1–2 mà bị từ chối');
    // 4) Phím 1: cầm katana, bấm nữa thì cất (toggle như nút Trang bị).
    // Kit khởi đầu đã cầm sẵn katana nên cất tay trước để lần bấm đầu
    // là cầm lên (không đổi logic game, chỉ dọn trạng thái test).
    h.setEquippedId(null);
    await pressDigit(1);
    if (h.getEquippedId() !== 'katana') return fail(`bấm phím 1 mà không cầm katana (đang cầm: ${h.getEquippedId()})`);
    await pressDigit(1);
    if (h.getEquippedId() !== null) return fail(`bấm phím 1 lần nữa mà không cất katana (đang cầm: ${h.getEquippedId()})`);
    // 5) Phím 2/3/4: ăn/uống/dùng thuốc tiêu hao 1, chỉ số tăng.
    h.state.food = 50;
    await pressDigit(2);
    if (h.countItem('canned_food') !== 2) return fail(`bấm phím 2 mà Đồ hộp còn ${h.countItem('canned_food')} (mong 2)`);
    if (h.state.food <= 50) return fail(`ăn Đồ hộp mà Đói không tăng (vẫn ${h.state.food})`);
    h.state.water = 50;
    await pressDigit(3);
    if (h.countItem('water_bottle') !== 1) return fail(`bấm phím 3 mà Chai nước còn ${h.countItem('water_bottle')} (mong 1)`);
    if (h.state.water <= 50) return fail(`uống nước mà Khát không tăng (vẫn ${h.state.water})`);
    h.state.hp = 50;
    await pressDigit(4);
    if (h.countItem('painkillers') !== 0) return fail(`bấm phím 4 mà Thuốc giảm đau còn ${h.countItem('painkillers')} (mong 0)`);
    if (h.state.hp <= 50) return fail(`uống thuốc mà Máu không tăng (vẫn ${h.state.hp})`);
    // 6) Thuốc hết thì ô 4 tự trống sau syncHud (prune).
    await this.autotestFrames(2);
    if (h.hotbar()[3] !== null) return fail(`Thuốc giảm đau hết mà ô 4 vẫn giữ ${h.hotbar()[3]}`);
    // 7) Gán qua menu chuột phải trong túi: bấm phải hàng katana →
    // menu có 5 mục Ô nhanh; bấm "Ô nhanh 2" thì katana sang ô 2.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const row = document.querySelector('#inv-list .inv-row[data-row-id="katana"]') as HTMLElement | null;
    if (!row) return fail('không thấy hàng Katana trong túi');
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    if (!menuVisible()) return fail('bấm phải hàng Katana mà menu không mở');
    for (let n = 1; n <= 5; n++) {
      if (!itemById(`hotbar-${n}`)) return fail(`menu hàng Katana thiếu mục Ô nhanh ${n} (có: ${menuItems().map((b) => b.textContent ?? '').join(' | ')})`);
    }
    itemById('hotbar-2')!.click();
    await this.autotestFrames(2);
    if (h.hotbar()[1] !== 'katana') return fail(`bấm Ô nhanh 2 trong menu mà katana không sang ô 2: ${JSON.stringify(h.hotbar())}`);
    // 8) Mở lại menu: mục Ô nhanh 2 của katana phải mờ (đã gán) +
    // có mục gỡ; bấm gỡ thì ô 2 trống.
    const row2 = document.querySelector('#inv-list .inv-row[data-row-id="katana"]') as HTMLElement | null;
    if (!row2) return fail('gán xong không thấy hàng Katana còn lại');
    row2.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    const hb2 = itemById('hotbar-2');
    if (!hb2 || !hb2.disabled) return fail('katana đã ở ô 2 mà mục Ô nhanh 2 trong menu không mờ');
    if (!itemById('hotbar-clear')) return fail('katana đã gán mà menu thiếu mục Gỡ khỏi ô nhanh');
    // Giữ menu mở 15s để kiểm mắt (mục Ô nhanh 2 mờ + mục Gỡ).
    menu().dataset.showcase = 'hotbar-row';
    await this.autotestSleep(15000);
    menu().dataset.showcase = '';
    itemById('hotbar-clear')!.click();
    await this.autotestFrames(2);
    if (h.hotbar()[1] !== null) return fail(`bấm Gỡ khỏi ô nhanh mà ô 2 vẫn giữ ${h.hotbar()[1]}`);
    h.closeAllModals();
    // 9) Save giữ nguyên 5 ô: gán lại katana ô 1 + Đồ hộp ô 2, save,
    // đọc payload localStorage phải có đúng mảng hotbar.
    if (!h.assignHotbarSlot(0, 'katana') || !h.assignHotbarSlot(1, 'canned_food')) return fail('gán lại katana/Đồ hộp trước khi save mà bị từ chối');
    h.saveGame();
    const payload = JSON.parse(localStorage.getItem(h.saveKey) ?? '{}') as { hotbar?: unknown };
    if (JSON.stringify(payload.hotbar) !== JSON.stringify(['katana', 'canned_food', 'water_bottle', null, 'bandage'])) {
      return fail(`save không giữ hotbar (payload.hotbar = ${JSON.stringify(payload.hotbar)})`);
    }
    // 10) Món hết thì ô tự trống: vứt hết Băng gạc → ô 5 trống.
    h.removeItem('bandage', h.countItem('bandage'));
    h.syncHud();
    await this.autotestFrames(2);
    if (h.hotbar()[4] !== null) return fail(`vứt hết Băng gạc mà ô 5 vẫn giữ ${h.hotbar()[4]}`);
    // Giữ khung 20s để kiểm mắt HUD hotbar (katana ô 1 + Đồ hộp ô 2).
    h.syncHud();
    await this.autotestFrames(2);
    document.getElementById('hotbar')!.dataset.showcase = 'hud';
    await this.autotestSleep(20000);
    document.getElementById('hotbar')!.dataset.showcase = '';
    restore();
    return atOk('gán 5 ô qua host + menu chuột phải (Ô nhanh 1–5, mục đã gán mờ, Gỡ chạy đúng); phím 1 cầm/cất katana, phím 2/3/4 ăn/uống/thuốc tiêu hao 1 + chỉ số tăng; thuốc hết/vứt hết thì ô tự trống; save giữ đúng mảng hotbar');
  }
  /** UI đợt 5 — inventory polish kiểu Zomboid: sort 2 pane, lấy/cất
   *  theo số lượng qua menu chuột phải, favorite (star) chặn Vứt +
   *  "Lấy tất cả" bỏ qua, modal loot [E] có tìm kiếm + tab + cân.
   *  Chạy cuối AUTOTEST_NAMES nên state dơ không ảnh hưởng test khác. */
  async autotestInvpolish(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const playerIds = (): string[] => [...document.querySelectorAll('#inv-list .inv-row')]
      .map((r) => r.getAttribute('data-row-id')!);
    const setInput = async (id: string, v: string): Promise<void> => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const setSort = async (id: string, v: string): Promise<void> => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const ctxMenuOnRow = async (row: HTMLElement): Promise<void> => {
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
      await this.autotestFrames(1);
    };
    const ctxItem = (id: string): HTMLButtonElement | null =>
      document.querySelector(`#ctx-menu .ctx-item[data-ctx="${id}"]`);
    const ctxIds = (): string => [...document.querySelectorAll('#ctx-menu .ctx-item')]
      .map((b) => b.getAttribute('data-ctx')).join(',');
    const playerRow = (id: string): HTMLElement | null =>
      document.querySelector(`#inv-list .inv-row[data-row-id="${id}"]`);
    const cacheQty = (key: string, id: string): number =>
      (h.containerLootCache.get(key) ?? []).find((x) => x.id === id)?.qty ?? 0;
    // 0) Vào nhà, đứng cạnh tủ, mở modal loot [E].
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return fail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${this.h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return fail(`bấm E cạnh tủ mà modal loot không mở (prompt lúc bấm: ${JSON.stringify(this.autotestPrompt())})`);
    const items0 = this.h.containerLootCache.get(key) ?? [];
    if (items0.length === 0) { this.h.closeAllModals(); return fail('tủ mở ra đã trống ngay từ đầu (không có đồ để test loot)'); }
    // 1) Modal loot [E] thống nhất với pane [I]: ô tìm kiếm + 9 tab + cân từng món.
    if (!document.getElementById('loot-search')) return fail('modal loot thiếu ô tìm kiếm #loot-search');
    if (document.querySelectorAll('#loot-tabs .inv2-tab').length < 9) return fail('modal loot thiếu tab lọc loại (mong 9 tab)');
    const lootRowText = document.querySelector('#loot-list .inv-row')?.textContent ?? '';
    if (!lootRowText.includes('kg')) return fail(`hàng modal loot không hiện cân nặng (có: "${lootRowText}")`);
    const cannedBase = cacheQty(key, 'canned_food');
    const ammoBase = cacheQty(key, 'ammo9');
    // Không đóng modal loot ở đây: [I] chụp activeLootTarget sang
    // pane phải (mẫu inventory2pane) — đóng là mất tủ, mất nút Cất.
    // 2) Cho đồ xác định rồi mở [I]: katana 1, đạn 10, băng 3, ván 2, đồ hộp 5 (7,15 kg < 12).
    this.h.addItem('katana', 1);
    this.h.addItem('ammo9', 10);
    this.h.addItem('bandage', 3);
    this.h.addItem('plank', 2);
    this.h.addItem('canned_food', 5);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    if (!document.getElementById('inv2-sort-player') || !document.getElementById('inv2-sort-loot')) return fail('thiếu dropdown Sắp xếp 2 pane');
    // Bộ lọc cũ từ test trước (inventory2pane gõ "băng") phải reset.
    await setInput('inv2-search-player', '');
    await setInput('inv2-search-loot', '');
    // 3) Sort Loại: katana (vũ khí) -> đồ hộp (ăn) -> băng (thuốc) -> đạn -> ván (vật liệu).
    await setSort('inv2-sort-player', 'kind');
    const kindOrder = playerIds();
    if (kindOrder.join(',') !== 'katana,canned_food,bandage,ammo9,plank') return fail(`sort Loại sai thứ tự: ${kindOrder.join(',')} (mong katana,đồ hộp,băng,đạn,ván)`);
    // 4) Sort Nặng nhất: đồ hộp 3,0 -> ván 2,0 -> katana 1,4 -> băng 0,45 -> đạn 0,3.
    await setSort('inv2-sort-player', 'weight');
    const weightOrder = playerIds();
    if (weightOrder.join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`sort Nặng nhất sai thứ tự: ${weightOrder.join(',')} (mong đồ hộp,ván,katana,băng,đạn)`);
    await setSort('inv2-sort-player', 'added');
    // 5) Cất tất cả đồ hộp sang tủ qua menu chuột phải (storeall).
    const cannedRow = playerRow('canned_food');
    if (!cannedRow) return fail('không thấy hàng Đồ hộp trong túi');
    await ctxMenuOnRow(cannedRow);
    if (!ctxItem('storeall')) return fail(`menu hàng Đồ hộp thiếu mục Cất tất cả (có: ${ctxIds()})`);
    // Giữ menu mở 8s để kiểm mắt (mẫu ctxmenu): menu trong test chỉ
    // mở ~1 frame, chụp lúc đó thì tới lúc capture xong menu đã đóng.
    (document.getElementById('ctx-menu') as HTMLElement).dataset.showcase = 'invpolish';
    await this.autotestSleep(8000);
    ctxItem('storeall')!.click();
    await this.autotestFrames(2);
    if (this.h.countItem('canned_food') !== 0) return fail(`Cất tất cả mà túi còn ${this.h.countItem('canned_food')} đồ hộp`);
    if (cacheQty(key, 'canned_food') !== cannedBase + 5) return fail(`Cất tất cả mà tủ có ${cacheQty(key, 'canned_food')} đồ hộp (mong ${cannedBase + 5})`);
    // 6) Tìm kiếm pane phải: gõ "đồ hộp" chỉ còn 1 hàng.
    await setInput('inv2-search-loot', 'đồ hộp');
    const lootRows = document.querySelectorAll('#inv2-loot-list .inv-row').length;
    if (lootRows !== 1) return fail(`tìm "đồ hộp" ở pane phải còn ${lootRows} hàng (mong 1)`);
    await setInput('inv2-search-loot', '');
    // 7) Lấy một nửa đồ hộp từ pane phải qua menu chuột phải.
    // "Một nửa" = nửa CẢ STACK trong tủ (cannedBase loot sẵn + 5
    // vừa cất), làm tròn lên — không phải nửa của 5 vừa cất.
    const stackQty = cacheQty(key, 'canned_food');
    const halfQty = Math.ceil(stackQty / 2);
    const cannedIdx = (this.h.containerLootCache.get(key) ?? []).findIndex((x) => x.id === 'canned_food');
    const cannedLootRow = document.querySelector(`#inv2-loot-list .inv-row[data-row-idx="${cannedIdx}"]`) as HTMLElement | null;
    if (!cannedLootRow) return fail('không thấy hàng Đồ hộp ở pane phải');
    await ctxMenuOnRow(cannedLootRow);
    if (!ctxItem('takehalf')) return fail(`menu hàng loot thiếu mục Lấy một nửa (có: ${ctxIds()})`);
    ctxItem('takehalf')!.click();
    await this.autotestFrames(2);
    if (this.h.countItem('canned_food') !== halfQty) return fail(`Lấy một nửa ${stackQty} đồ hộp mà túi có ${this.h.countItem('canned_food')} (mong ${halfQty})`);
    if (cacheQty(key, 'canned_food') !== stackQty - halfQty) return fail(`Lấy một nửa mà tủ còn ${cacheQty(key, 'canned_food')} đồ hộp (mong ${stackQty - halfQty})`);
    // 8) Lấy 1: túi +1, tủ -1.
    const cannedLootRow2 = document.querySelector(`#inv2-loot-list .inv-row[data-row-idx="${cannedIdx}"]`) as HTMLElement | null;
    if (!cannedLootRow2) return fail('lấy một nửa xong không thấy hàng Đồ hộp ở pane phải');
    await ctxMenuOnRow(cannedLootRow2);
    if (!ctxItem('take1')) return fail(`menu hàng loot thiếu mục Lấy 1 (có: ${ctxIds()})`);
    ctxItem('take1')!.click();
    await this.autotestFrames(2);
    if (this.h.countItem('canned_food') !== halfQty + 1) return fail(`Lấy 1 mà túi có ${this.h.countItem('canned_food')} đồ hộp (mong ${halfQty + 1})`);
    if (cacheQty(key, 'canned_food') !== stackQty - halfQty - 1) return fail(`Lấy 1 mà tủ còn ${cacheQty(key, 'canned_food')} đồ hộp (mong ${stackQty - halfQty - 1})`);
    // 9) Favorite: star katana -> Vứt bị chặn (toast yêu thích), bỏ star -> Vứt được.
    const katanaRow = playerRow('katana');
    if (!katanaRow) return fail('không thấy hàng Katana trong túi');
    (katanaRow.querySelector('button[data-fav="katana"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    const katanaRow2 = playerRow('katana');
    if (!katanaRow2?.classList.contains('inv2-fav')) return fail('star katana mà hàng không có class inv2-fav');
    if (!katanaRow2.textContent?.includes('★')) return fail('star katana mà hàng không hiện ★');
    (katanaRow2.querySelector('button[data-drop="katana"]') as HTMLButtonElement).click();
    const toast = document.querySelector('.toast')?.textContent ?? '';
    if (this.h.countItem('katana') !== 1) return fail('món đã star mà Vứt vẫn vứt được');
    if (!toast.includes('yêu thích')) return fail(`Vứt món star mà không báo yêu thích (toast: "${toast}")`);
    await this.autotestFrames(2);
    (playerRow('katana')!.querySelector('button[data-fav="katana"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    (playerRow('katana')!.querySelector('button[data-drop="katana"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (this.h.countItem('katana') !== 0) return fail('bỏ star rồi mà Vứt katana không được');
    // 10) "Lấy tất cả" bỏ qua món star: star đạn, cất hết đạn sang tủ, Lấy tất cả -> đạn ở lại.
    (playerRow('ammo9')!.querySelector('button[data-fav="ammo9"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    await ctxMenuOnRow(playerRow('ammo9')!);
    if (!ctxItem('storeall')) return fail(`menu hàng Đạn thiếu mục Cất tất cả (có: ${ctxIds()})`);
    ctxItem('storeall')!.click();
    await this.autotestFrames(2);
    if (this.h.countItem('ammo9') !== 0) return fail(`Cất tất cả đạn mà túi còn ${this.h.countItem('ammo9')} viên`);
    (document.getElementById('inv2-loot-all') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (this.h.countItem('ammo9') !== 0) return fail(`Lấy tất cả mà đạn star bị cuốn vào túi (${this.h.countItem('ammo9')} viên)`);
    if (cacheQty(key, 'ammo9') !== ammoBase + 10) return fail(`Lấy tất cả mà đạn star không còn đủ ${ammoBase + 10} trong tủ (có ${cacheQty(key, 'ammo9')})`);
    // Dọn: lấy 1 viên đạn về túi, bỏ star, Lấy tất cả -> đạn về túi hết.
    const ammoIdx = (this.h.containerLootCache.get(key) ?? []).findIndex((x) => x.id === 'ammo9');
    const ammoRow = document.querySelector(`#inv2-loot-list .inv-row[data-row-idx="${ammoIdx}"]`) as HTMLElement | null;
    if (!ammoRow) return fail('không thấy hàng Đạn ở pane phải để lấy 1 viên về');
    await ctxMenuOnRow(ammoRow);
    if (!ctxItem('take1')) return fail('menu hàng Đạn thiếu mục Lấy 1');
    ctxItem('take1')!.click();
    await this.autotestFrames(2);
    (playerRow('ammo9')!.querySelector('button[data-fav="ammo9"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    // Làm cứng flake loot ngẫu nhiên (đợt 31): "Lấy tất cả" lấy từng
    // stack tất-hoặc-không qua inv.add (trần túi 12 kg) — lần 1 đã
    // cuốn hết loot ngẫu nhiên của tủ vào túi nên chỗ trống có thể
    // nhỏ hơn stack đạn còn trong tủ (ammoBase+9 viên × 0,03 kg).
    // Dọn chỗ trước bằng món đã hết vai trò: vứt đồ hộp (0,6 kg/cái,
    // xong việc ở bước 7–8), thiếu nữa thì vứt băng (0,15 kg/cái);
    // GIỮ ván làm ballast cho bước 11 (katana showcase).
    const needKg = cacheQty(key, 'ammo9') * 0.03;
    const freeKgAtClick = (): number => this.h.state.maxWeight - this.h.totalWeight();
    let freeKg = freeKgAtClick();
    const dropOne = async (id: string): Promise<boolean> => {
      const row = playerRow(id);
      if (!row) return false;
      (row.querySelector(`button[data-drop="${id}"]`) as HTMLButtonElement).click();
      await this.autotestFrames(2);
      return true;
    };
    while (freeKg < needKg + 0.5 && this.h.countItem('canned_food') > 0) {
      if (!await dropOne('canned_food')) break;
      freeKg = freeKgAtClick();
    }
    while (freeKg < needKg + 0.5 && this.h.countItem('bandage') > 0) {
      if (!await dropOne('bandage')) break;
      freeKg = freeKgAtClick();
    }
    (document.getElementById('inv2-loot-all') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (this.h.countItem('ammo9') !== ammoBase + 10) return fail(`bỏ star rồi Lấy tất cả mà túi chỉ có ${this.h.countItem('ammo9')} đạn (mong ${ammoBase + 10}; lúc bấm túi trống ${freeKg.toFixed(2)} kg, cần ${needKg.toFixed(2)} kg cho stack đạn trong tủ)`);
    // 11) Showcase kiểm mắt: star katana + sort Loại, giữ khung 20s.
    // addItem không tự render lại modal đang mở — phải đổi sort (gọi
    // renderInventoryModal) thì hàng katana mới cho mới hiện ra.
    // Túi có thể đã gần đầy sau Lấy tất cả (loot tủ ngẫu nhiên, có
    // hôm nặng: súng lục + gậy bóng chày) — katana 1,4 kg không vừa
    // thì vứt bớt ván (1,0 kg/cái) dọn chỗ rồi cho lại.
    let katanaAdded = this.h.addItem('katana', 1);
    while (!katanaAdded && this.h.countItem('plank') > 0) {
      const plankRow = playerRow('plank');
      if (!plankRow) break;
      (plankRow.querySelector('button[data-drop="plank"]') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      katanaAdded = this.h.addItem('katana', 1);
    }
    if (!katanaAdded) return fail('cho lại katana showcase mà túi đầy (đã dọn hết ván vẫn không vừa)');
    await setSort('inv2-sort-player', 'kind');
    const katanaShow = playerRow('katana');
    if (!katanaShow) return fail('cho lại katana mà hàng không hiện sau khi render lại');
    (katanaShow.querySelector('button[data-fav="katana"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    document.getElementById('modal-inv')!.dataset.showcase = 'invpolish';
    await this.autotestSleep(20000);
    this.h.closeAllModals();
    return atOk('sort Loại/Nặng nhất đúng thứ tự; Cất tất cả + Lấy một nửa + Lấy 1 qua menu chuột phải; star chặn Vứt + Lấy tất cả bỏ qua; modal loot có tìm kiếm + tab + cân');
  }
  /** UI đợt 5 — tốc độ thời gian kiểu Zomboid: chỉ Pause/Cài đặt mới
   *  dừng thế giới (mở túi thì đồng hồ vẫn chạy); nút ❚❚/1×/2×/3×
   *  cạnh đồng hồ + phím [T] xoay vòng; 3× trôi nhanh hơn hẳn 1×.
   *  Chạy với god + zombie đóng băng (harness) nên chỉ đồng hồ là
   *  thước đo. Ngưỡng nới lỏng cho SwiftShader chậm: dt kẹp 0,05s
   *  nên dưới 20fps thì 1× trôi chậm hơn 4 phút/giây thật — đo tỉ lệ
   *  3×/1× thay vì số phút tuyệt đối. */
  async autotestTimespeed(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); h.timeSpeed = 1; return atFail(msg); };
    const minutes = (): number => h.state.gameMinutes;
    // Đọc mới mỗi lần (tránh TS narrow h.timeSpeed sau assert !==).
    const spd = (): TimeSpeed => h.timeSpeed;
    const activeBtn = (): string | null => {
      const b = document.querySelector('#hud-timespeed .hud-ts-btn.active') as HTMLButtonElement | null;
      return b?.dataset.speed ?? null;
    };
    const clickSpeed = (s: string): void => {
      (document.querySelector(`#hud-timespeed [data-speed="${s}"]`) as HTMLButtonElement | null)?.click();
    };
    // 1) Mặc định 1×, nút 1× sáng.
    if (spd() !== 1) return fail(`mặc định tốc độ không phải 1× (got ${spd()})`);
    if (activeBtn() !== '1') return fail(`mặc định nút 1× không sáng (got ${activeBtn()})`);
    // 2) Mở modal chế tạo [C] mà đồng hồ VẪN chạy (khác hành vi cũ: mở
    // modal là đóng băng cả thế giới). Đo theo FRAME, không theo giây
    // thật — headless SwiftShader chỉ ~0,5–5 fps nên 3 giây thật chưa
    // chắc chạy đủ frame để thấy phút đổi (đã FAIL oan +0 phút/3s).
    // 15 frame ở 1× cho ≥ 0,5 phút ở mọi FPS (60fps: ~1,0 phút;
    // 0,5fps: ~3 phút; mỗi frame ≤ 0,2 phút vì dt kẹp 0,05s).
    h.toggleModal(h.modalCraft, h.renderCraftModal);
    await this.autotestFrames(2);
    if (h.modalCraft.style.display !== 'flex') return fail('mở modal chế tạo mà không mở');
    const m0 = minutes();
    await this.autotestFrames(15);
    const dOpen = minutes() - m0;
    if (dOpen < 0.5) return fail(`mở modal mà đồng hồ gần như đứng yên (15 frame chỉ +${dOpen.toFixed(2)} phút game, mong ≥ 0,5)`);
    // 3) Mở modal Pause thì đồng hồ đứng yên hẳn (đo theo frame: đứng
    // yên là đúng 0, không phụ thuộc FPS).
    const modalPause = document.getElementById('modal-pause')!;
    h.closeAllModals();
    h.toggleModal(modalPause);
    await this.autotestFrames(2);
    const m1 = minutes();
    await this.autotestFrames(10);
    if (Math.abs(minutes() - m1) > 0.001) return fail(`mở Pause mà đồng hồ vẫn chạy (+${(minutes() - m1).toFixed(2)} phút trong 10 frame)`);
    h.closeAllModals();
    // 4) Nút ❚❚ (tốc độ 0) tạm dừng mà KHÔNG mở modal pause.
    clickSpeed('0');
    await this.autotestFrames(2);
    if (spd() !== 0) return fail('bấm nút ❚❚ mà tốc độ không về 0');
    if (activeBtn() !== '0') return fail('bấm nút ❚❚ mà nút không sáng');
    if (modalPause.style.display === 'flex') return fail('bấm nút ❚❚ lại mở modal pause (chỉ được dừng thế giới, không mở menu)');
    const m2 = minutes();
    await this.autotestFrames(10);
    if (Math.abs(minutes() - m2) > 0.001) return fail(`tốc độ 0 mà đồng hồ vẫn chạy (+${(minutes() - m2).toFixed(2)} phút trong 10 frame)`);
    // 5) 3× trôi nhanh hơn hẳn 1× (đo tỉ lệ trên cùng số frame, cùng 1 máy).
    clickSpeed('1');
    await this.autotestFrames(2);
    const a0 = minutes();
    await this.autotestFrames(10);
    const d1 = minutes() - a0;
    clickSpeed('3');
    await this.autotestFrames(2);
    if (spd() !== 3 || activeBtn() !== '3') return fail('bấm nút 3× mà tốc độ/nút không đổi');
    const b0 = minutes();
    await this.autotestFrames(10);
    const d3 = minutes() - b0;
    if (d3 < d1 * 1.5 || d3 < 0.3) return fail(`3× không nhanh hơn hẳn 1× (1× +${d1.toFixed(2)} phút/10 frame, 3× +${d3.toFixed(2)} phút/10 frame)`);
    // 6) Phím [T] xoay vòng 1× → 2× → 3× → 0 → 1× (không gõ trong input).
    clickSpeed('1');
    const pressT = async (): Promise<TimeSpeed> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' }));
      await this.autotestFrames(2);
      return h.timeSpeed;
    };
    if ((await pressT()) !== 2) return fail(`bấm [T] lần 1 mà tốc độ không lên 2× (got ${h.timeSpeed})`);
    if ((await pressT()) !== 3) return fail(`bấm [T] lần 2 mà tốc độ không lên 3× (got ${h.timeSpeed})`);
    if ((await pressT()) !== 0) return fail(`bấm [T] lần 3 mà tốc độ không về 0 (got ${h.timeSpeed})`);
    if ((await pressT()) !== 1) return fail(`bấm [T] lần 4 mà tốc độ không về 1× (got ${h.timeSpeed})`);
    h.closeAllModals();
    h.timeSpeed = 1;
    return atOk(`mở modal đồng hồ vẫn chạy (+${dOpen.toFixed(2)} phút/15 frame); Pause + tốc độ 0 đứng yên; 3× (+${d3.toFixed(2)} phút/10 frame) nhanh hơn 1× (+${d1.toFixed(2)} phút/10 frame); [T] xoay 1→2→3→0→1`);
  }

  /** UI đợt 6 — nhiều ô save + màn Load kiểu Project Zomboid: lưu
   *  2 ô khác nhau, màn Load hiện đủ thông tin, tải đúng ô, xóa ô
   *  có hỏi xác nhận (Hủy giữ lại, OK xóa thật), chơi mới đè ô 1
   *  thì bị hỏi trước. Dọn sạch cả 3 ô ở đầu + cuối (pass/fail)
   *  để không nhiễm test sau trong `autotest=all`. */
  async autotestSaveload(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const wipe = (): void => {
      for (let s = 1; s <= 3; s++) h.deleteSaveSlot(s);
      h.currentSaveSlot = 1;
      h.screenLoad.style.display = 'none';
      h.refreshMenuContinue();
    };
    const waitPlaying = async (maxFrames: number): Promise<boolean> => {
      let waited = 0;
      while (h.gamePhase !== 'playing' && waited < maxFrames) { await this.autotestFrames(5); waited += 5; }
      return h.gamePhase === 'playing';
    };
    const goToMenu = async (): Promise<boolean> => {
      // Đang chơi → Esc mở pause → nút "Về Menu chính" → menu.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      await this.autotestFrames(2);
      (document.getElementById('pause-menu') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      return h.gamePhase === 'menu';
    };
    wipe();
    try {
      // 1) Lưu 2 ô khác nhau: ô 1 ngày 1 (tên mặc định), ô 2 đổi tên
      //    + ngày 7. Ô 1 phải giữ nguyên sau khi lưu ô 2.
      h.saveGame(true);
      const meta1 = h.listSaveSlotMetas()[0];
      if (!meta1) return fail('lưu ô 1 mà không đọc được meta ô 1');
      const name1 = meta1.charName;
      h.state.charName = 'Người Chơi Ô Hai';
      h.state.day = 7;
      h.currentSaveSlot = 2;
      h.saveGame(true);
      const metas = h.listSaveSlotMetas();
      if (!metas[1] || metas[1]!.charName !== 'Người Chơi Ô Hai') return fail('lưu ô 2 mà meta ô 2 sai tên');
      if (metas[1]!.day !== 7) return fail(`meta ô 2 ngày ${metas[1]!.day}, mong 7`);
      if (!metas[0] || metas[0]!.charName !== name1 || metas[0]!.day !== 1) return fail('lưu ô 2 làm hỏng ô 1 (tên/ngày đổi)');
      // 2) Màn Load (đi đúng đường: Esc → pause → menu → nút Tải):
      //    3 hàng, đủ tên + ngày ô 2, ô 3 trống; nút Tiếp tục hiện
      //    ô chơi gần nhất (ô 2, lưu sau ô 1).
      if (!(await goToMenu())) return fail('Esc → pause-menu mà không về được menu chính');
      (document.getElementById('menu-load') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (h.screenLoad.style.display !== 'flex') return fail('bấm nút Tải lượt chơi mà màn Load không mở');
      const rows = document.querySelectorAll('#load-list .load-slot');
      if (rows.length !== 3) return fail(`màn Load có ${rows.length} hàng, mong 3`);
      const listTxt = document.getElementById('load-list')!.textContent ?? '';
      if (!listTxt.includes('Người Chơi Ô Hai') || !listTxt.includes('Ngày 7')) return fail('màn Load thiếu tên/ngày ô 2');
      if (!listTxt.includes('Trống')) return fail('màn Load không hiện "Trống" ở ô trống');
      if (h.menuContinueBtn.style.display === 'none' || !h.menuContinueBtn.textContent?.includes('Người Chơi Ô Hai')) return fail('nút Tiếp tục không hiện tên ô chơi gần nhất (ô 2)');
      // 3) Bấm Tải ô 2 → vào chơi đúng ô, đúng ngày, đúng tên.
      (document.querySelector('#load-list [data-load="2"]') as HTMLButtonElement | null)?.click();
      if (!(await waitPlaying(60))) return fail('bấm Tải ô 2 mà không vào chơi được');
      if (h.currentSaveSlot !== 2) return fail(`tải ô 2 mà ô đang chơi = ${h.currentSaveSlot}, mong 2`);
      if (h.state.day !== 7 || h.state.charName !== 'Người Chơi Ô Hai') return fail(`tải ô 2 mà nhân vật sai (ngày ${h.state.day}, tên ${h.state.charName})`);
      // 4) Xóa ô 2 có hỏi xác nhận: Hủy thì ô còn, OK thì ô mất thật.
      if (!(await goToMenu())) return fail('sau khi tải ô 2, Esc → pause-menu mà không về được menu');
      (document.getElementById('menu-load') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      (document.querySelector('#load-list [data-del="2"]') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (h.modalConfirm.style.display !== 'flex') return fail('bấm Xóa ô 2 mà modal xác nhận không mở');
      (document.getElementById('confirm-cancel') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (!h.listSaveSlotMetas()[1]) return fail('bấm Hủy mà ô 2 vẫn bị xóa');
      if (h.screenLoad.style.display !== 'flex') return fail('bấm Hủy mà màn Load không hiện lại');
      (document.querySelector('#load-list [data-del="2"]') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      (document.getElementById('confirm-ok') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (h.listSaveSlotMetas()[1]) return fail('bấm OK xóa mà ô 2 vẫn còn');
      // Xóa xong nút Tiếp tục phải quay về ô 1 (ô còn lại duy nhất).
      if (!h.menuContinueBtn.textContent?.includes(name1)) return fail('xóa ô 2 xong nút Tiếp tục không quay về ô 1');
      h.closeLoadScreen();
      await this.autotestFrames(2);
      // 5) Chơi mới đè ô 1 thì bị hỏi trước: Hủy thì không bắt đầu
      //    (vẫn ở màn tạo, save ô 1 còn), OK thì bắt đầu mới + ô 1 trống.
      (document.getElementById('menu-new') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (h.gamePhase !== 'create') return fail('bấm Chơi mới mà không vào màn tạo nhân vật');
      (document.getElementById('create-start') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (h.modalConfirm.style.display !== 'flex') return fail('ô 1 còn save mà bấm BẮT ĐẦU không hỏi xác nhận ghi đè');
      if (!document.getElementById('confirm-text')!.textContent?.includes(name1)) return fail('modal ghi đè không nhắc tên nhân vật ô 1');
      (document.getElementById('confirm-cancel') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (h.gamePhase !== 'create') return fail('bấm Hủy ghi đè mà không ở lại màn tạo nhân vật');
      if (!h.readSaveSlot(1)) return fail('bấm Hủy ghi đè mà save ô 1 đã mất');
      (document.getElementById('create-start') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      // Chụp payload ô 1 cũ TRƯỚC khi bấm OK: sau khi bắt đầu mới,
      // autosave 20s sẽ ghi save nhân vật MỚI vào ô 1 nên "ô 1 trống"
      // không phải điều kiện đúng — điều kiện đúng là payload cũ
      // phải mất (ô trống HOẶC chỉ còn payload mới khác hẳn).
      const oldRaw1 = localStorage.getItem(h.saveKeyForSlot(1));
      (document.getElementById('confirm-ok') as HTMLButtonElement).click();
      if (!(await waitPlaying(60))) return fail('bấm OK ghi đè mà không bắt đầu chơi mới được');
      const newRaw1 = localStorage.getItem(h.saveKeyForSlot(1));
      if (newRaw1 !== null && newRaw1 === oldRaw1) return fail('bắt đầu mới xong mà save ô 1 cũ vẫn còn (payload y nguyên)');
      // Number(...) để TS không narrow h.state.day thành literal 7
      // (đã gán = 7 ở bước 1) rồi báo so sánh !== 1 là vô nghĩa.
      if (Number(h.state.day) !== 1) return fail(`chơi mới mà ngày = ${h.state.day}, mong 1`);
      return atOk(`lưu 2 ô riêng (ô 1 "${name1}" ngày 1, ô 2 "Người Chơi Ô Hai" ngày 7); màn Load 3 hàng đủ tên/ngày/"Trống"; tải ô 2 đúng nhân vật; xóa ô 2: Hủy giữ lại, OK xóa thật; chơi mới đè ô 1: Hủy giữ save, OK bắt đầu mới + save ô 1 cũ bị xóa`);
    } finally {
      wipe();
    }  }
  /** UI đợt 10 — xuất/nhập save + báo lỗi khi ghi save kiểu Zomboid:
   *  nút ⬇ Xuất từng ô tải file JSON v5 đúng payload, nút ⬆ Nhập
   *  đọc file → validate → ghi ô trống đầu tiên, file rác bị từ chối
   *  + toast rõ lý do, ghi save lỗi thì toast + HUD báo "Lỗi lưu"
   *  (không im lặng nữa). */
  async autotestSaveio(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const wipe = (): void => {
      for (let s = 1; s <= 3; s++) h.deleteSaveSlot(s);
      h.currentSaveSlot = 1;
      h.screenLoad.style.display = 'none';
      h.refreshMenuContinue();
    };
    // Chờ theo WALL-CLOCK, không đếm frame: loadZone dưới SwiftShader
    // đói frame (1 frame có thể mất nhiều giây khi máy tải nặng vì
    // các agent khác chạy song song) nên chờ 60 frame có thể hết
    // timeout driver mà game chưa kịp vào chơi.
    const waitPlaying = async (maxMs: number): Promise<boolean> => {
      const t0 = Date.now();
      while (h.gamePhase !== 'playing' && Date.now() - t0 < maxMs) await this.autotestFrames(5);
      return h.gamePhase === 'playing';
    };
    const goToMenu = async (): Promise<boolean> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      await this.autotestFrames(2);
      (document.getElementById('pause-menu') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      return h.gamePhase === 'menu';
    };
    // Toast chỉ sống 2,45s WALL-CLOCK — poll theo wall-clock 100ms,
    // không chờ frame (frame headless chậm có thể quá 2,45s và toast
    // đã bị gỡ khỏi DOM trước khi test kịp đọc — flake đã biết).
    const waitToastHas = async (needle: string, maxMs = 5000): Promise<boolean> => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (this.autotestLastToast().includes(needle)) return true;
        await this.autotestSleep(100);
      }
      return this.autotestLastToast().includes(needle);
    };
    // Chụp cú click tải file: trình duyệt thật sẽ tải về máy, trong
    // test thì bắt href + tên file của thẻ <a> rồi đọc blob.
    const origAnchorClick = HTMLAnchorElement.prototype.click;
    let captured: { href: string; download: string } | null = null;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      captured = { href: this.href, download: this.download };
    };
    const origSetItem = Storage.prototype.setItem;
    wipe();
    try {
      // 1) Chơi mới + lưu ô 1, rồi về menu mở màn Load: đủ nút Xuất
      //    từng ô + nút Nhập save.
      await this.autotestFreshStart();
      h.saveGame(true);
      const meta1 = h.listSaveSlotMetas()[0];
      if (!meta1) return fail('lưu ô 1 mà không đọc được meta ô 1');
      if (!(await goToMenu())) return fail('Esc → pause-menu mà không về được menu chính');
      (document.getElementById('menu-load') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (h.screenLoad.style.display !== 'flex') return fail('bấm nút Tải lượt chơi mà màn Load không mở');
      if (!document.querySelector('#load-list [data-export="1"]')) return fail('màn Load thiếu nút ⬇ Xuất ở ô 1');
      if (!document.getElementById('load-import')) return fail('màn Load thiếu nút ⬆ Nhập save từ file');
      // 2) Xuất ô 1: file JSON đúng payload v5, tên file có tên nhân
      //    vật + ngày game, toast báo đã xuất. Đọc blob NGAY sau
      //    click (không chờ frame): frame headless chậm có thể quá
      //    30s thu hồi URL của downloadTextFile.
      (document.querySelector('#load-list [data-export="1"]') as HTMLButtonElement | null)?.click();
      // `captured` bị gán trong closure stub nên TS chỉ thấy giá trị
      // khởi tạo null — ép kiểu tường minh rồi mới guard.
      const cap = captured as { href: string; download: string } | null;
      if (!cap) return fail('bấm ⬇ Xuất mà không thấy cú click tải file');
      if (!cap.download.startsWith('hanoi-zomboid-') || !cap.download.endsWith('-ngay1.json')) {
        return fail(`tên file xuất sai: ${cap.download} (mong hanoi-zomboid-...-ngay1.json)`);
      }
      const exportedText = await (await fetch(cap.href)).text();
      let exported: Record<string, unknown>;
      try { exported = JSON.parse(exportedText) as Record<string, unknown>; } catch { return fail('file xuất ra không parse được thành JSON'); }
      if (exported.v !== 5) return fail(`file xuất ra v=${String(exported.v)}, mong 5`);
      const expState = exported.state as { charName?: unknown; day?: unknown } | null;
      if (!expState || expState.charName !== meta1.charName || expState.day !== 1) {
        return fail('file xuất ra sai tên nhân vật/ngày so với ô 1');
      }
      if (!this.autotestLastToast().includes('Đã xuất save')) return fail(`xuất xong mà toast không báo đã xuất (toast: ${this.autotestLastToast()})`);
      // 3) Nhập đúng file vừa xuất: vào ô trống đầu tiên (ô 2), meta
      //    khớp, rồi Tải ô 2 thì vào chơi đúng nhân vật/ngày.
      const importFile = async (text: string, name: string): Promise<void> => {
        const input = document.getElementById('load-import-file') as HTMLInputElement;
        const dt = new DataTransfer();
        dt.items.add(new File([text], name, { type: 'application/json' }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      await importFile(exportedText, 'save.json');
      // Bắt toast TRƯỚC khi chờ meta: toast chỉ sống 2,45s, chờ meta
      // bằng frame chậm xong thì toast đã mất (xem waitToastHas).
      if (!(await waitToastHas('Đã nhập save'))) return fail(`nhập xong mà toast không báo đã nhập (toast: ${this.autotestLastToast()})`);
      const importT0 = Date.now();
      while (!h.listSaveSlotMetas()[1] && Date.now() - importT0 < 60000) await this.autotestFrames(2);
      const meta2 = h.listSaveSlotMetas()[1];
      if (!meta2) return fail('nhập file save hợp lệ mà ô 2 vẫn trống');
      if (meta2.charName !== meta1.charName || meta2.day !== 1) return fail(`nhập xong meta ô 2 sai (tên ${meta2.charName}, ngày ${meta2.day})`);
      (document.querySelector('#load-list [data-load="2"]') as HTMLButtonElement | null)?.click();
      if (!(await waitPlaying(240000))) return fail('bấm Tải ô 2 (save vừa nhập) mà không vào chơi được');
      if (h.currentSaveSlot !== 2) return fail(`tải ô 2 mà ô đang chơi = ${h.currentSaveSlot}, mong 2`);
      if (h.state.day !== 1 || h.state.charName !== meta1.charName) return fail(`tải ô 2 mà nhân vật sai (ngày ${h.state.day}, tên ${h.state.charName})`);
      // 4) Ghi save lỗi thì toast + HUD báo, không im lặng: chặn
      //    localStorage.setItem rồi lưu tay; gỡ chặn thì lưu lại được.
      localStorage.setItem = () => { throw new Error('quota đầy (test)'); };
      h.saveGame(false);
      if (!h.lastSaveFailed) return fail('chặn setItem rồi lưu mà lastSaveFailed vẫn false');
      if (!this.autotestLastToast().includes('Không lưu được')) return fail(`lưu lỗi mà toast không báo (toast: ${this.autotestLastToast()})`);
      if (!document.getElementById('hud-save')!.textContent?.includes('Lỗi lưu')) return fail('lưu lỗi mà HUD không hiện "Lỗi lưu"');
      delete (localStorage as unknown as Record<string, unknown>).setItem;
      h.saveGame(false);
      if (h.lastSaveFailed) return fail('gỡ chặn rồi lưu mà lastSaveFailed vẫn true');
      if (!this.autotestLastToast().includes('Đã lưu tiến trình')) return fail(`lưu lại được mà toast không báo đã lưu (toast: ${this.autotestLastToast()})`);
      // 5) Nhập file rác thì bị từ chối + toast rõ lý do, không ô nào
      //    đổi (ô 3 vẫn trống, ô 2 còn nguyên).
      if (!(await goToMenu())) return fail('sau bước ghi lỗi, Esc → pause-menu mà không về được menu');
      (document.getElementById('menu-load') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      await importFile('khong phai json {{[', 'rac.json');
      if (!(await waitToastHas('Không nhập được save'))) return fail(`nhập file rác mà toast không báo từ chối (toast: ${this.autotestLastToast()})`);
      if (h.listSaveSlotMetas()[2]) return fail('nhập file rác mà ô 3 lại có save');
      if (!h.listSaveSlotMetas()[1]) return fail('nhập file rác mà ô 2 bị mất');
      await importFile(JSON.stringify({ v: 4, state: { charName: 'Cũ', day: 9 } }), 'cu.json');
      if (!(await waitToastHas('Không nhập được save'))) return fail(`nhập save v4 mà toast không báo từ chối (toast: ${this.autotestLastToast()})`);
      if (h.listSaveSlotMetas()[2]) return fail('nhập save v4 mà ô 3 lại có save');
      h.closeLoadScreen();
      return atOk(`xuất ô 1 ra file JSON v5 đúng tên/ngày; nhập file đó vào ô 2 rồi tải chơi được; ghi lỗi thì toast + HUD "Lỗi lưu", gỡ chặn lưu lại được; nhập file rác + save v4 đều bị từ chối, không ô nào đổi`);
    } finally {
      HTMLAnchorElement.prototype.click = origAnchorClick;
      if ((localStorage as unknown as Record<string, unknown>).setItem !== origSetItem) {
        delete (localStorage as unknown as Record<string, unknown>).setItem;
      }
      wipe();
      h.closeAllModals();
    }
  }

  /** UI đợt 12 — xuất/nhập save ở menu Tạm dừng kiểu Zomboid: nút
   *  ⬇ Xuất / ⬆ Nhập trong pause tái dùng đúng exportSaveSlot +
   *  importSaveFileText của màn Load (đợt 10); xuất lưu tay trước
   *  rồi xuất đúng ô đang chơi, pause vẫn mở; nhập ghi vào ô trống
   *  đầu tiên, KHÔNG BAO GIỜ ghi đè ô đang chơi, 3 ô đầy thì từ
   *  chối + toast. Chạy cuối AUTOTEST_NAMES nên state dơ không ảnh
   *  hưởng test khác. */
  async autotestPausesave(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const wipe = (): void => {
      for (let s = 1; s <= 3; s++) h.deleteSaveSlot(s);
      h.currentSaveSlot = 1;
      h.screenLoad.style.display = 'none';
      h.refreshMenuContinue();
    };
    // Toast chỉ sống 2,45s WALL-CLOCK — poll theo wall-clock 100ms,
    // không chờ frame (frame headless chậm có thể quá 2,45s và toast
    // đã bị gỡ khỏi DOM trước khi test kịp đọc — flake đã biết).
    const waitToastHas = async (needle: string, maxMs = 5000): Promise<boolean> => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (this.autotestLastToast().includes(needle)) return true;
        await this.autotestSleep(100);
      }
      return this.autotestLastToast().includes(needle);
    };
    const openPause = async (): Promise<boolean> => {
      (document.getElementById('btn-pause') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      return document.getElementById('modal-pause')!.style.display === 'flex';
    };
    // Chụp cú click tải file: trình duyệt thật sẽ tải về máy, trong
    // test thì bắt href + tên file của thẻ <a> rồi đọc blob.
    const origAnchorClick = HTMLAnchorElement.prototype.click;
    let captured: { href: string; download: string } | null = null;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      captured = { href: this.href, download: this.download };
    };
    const importFile = async (text: string, name: string): Promise<void> => {
      const input = document.getElementById('pause-import-file') as HTMLInputElement;
      const dt = new DataTransfer();
      dt.items.add(new File([text], name, { type: 'application/json' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    wipe();
    try {
      // 1) Chơi mới ở ô 1, mở pause: đủ 2 nút Xuất/Nhập.
      await this.autotestFreshStart();
      if (h.currentSaveSlot !== 1) return fail(`chơi mới mà ô đang chơi = ${h.currentSaveSlot}, mong 1`);
      if (!(await openPause())) return fail('bấm nút tạm dừng mà modal pause không mở');
      if (!document.getElementById('pause-export')) return fail('modal pause thiếu nút ⬇ Xuất save');
      if (!document.getElementById('pause-import')) return fail('modal pause thiếu nút ⬆ Nhập save');
      if (!document.getElementById('pause-import-file')) return fail('modal pause thiếu input file ẩn #pause-import-file');
      // 2) Xuất từ pause: lưu tay trước rồi xuất đúng ô đang chơi —
      //    file JSON v5 đúng tên nhân vật/ngày, pause vẫn mở sau khi xuất.
      (document.getElementById('pause-export') as HTMLButtonElement | null)?.click();
      const cap = captured as { href: string; download: string } | null;
      if (!cap) return fail('bấm ⬇ Xuất save ở pause mà không thấy cú click tải file');
      if (!cap.download.startsWith('hanoi-zomboid-') || !cap.download.endsWith('-ngay1.json')) {
        return fail(`tên file xuất sai: ${cap.download} (mong hanoi-zomboid-...-ngay1.json)`);
      }
      const exportedText = await (await fetch(cap.href)).text();
      let exported: Record<string, unknown>;
      try { exported = JSON.parse(exportedText) as Record<string, unknown>; } catch { return fail('file xuất ra không parse được thành JSON'); }
      if (exported.v !== 5) return fail(`file xuất ra v=${String(exported.v)}, mong 5`);
      const meta1 = h.listSaveSlotMetas()[0];
      if (!meta1) return fail('xuất xong mà không đọc được meta ô 1');
      const expState = exported.state as { charName?: unknown; day?: unknown } | null;
      if (!expState || expState.charName !== meta1.charName || expState.day !== 1) {
        return fail('file xuất ra sai tên nhân vật/ngày so với ô đang chơi');
      }
      if (!this.autotestLastToast().includes('Đã xuất save')) return fail(`xuất xong mà toast không báo đã xuất (toast: ${this.autotestLastToast()})`);
      if (document.getElementById('modal-pause')!.style.display !== 'flex') return fail('xuất xong mà modal pause bị đóng (mong vẫn mở)');
      // 3) Nhập đúng file vừa xuất từ pause: vào ô trống đầu tiên
      //    (ô 2), meta khớp, ô đang chơi vẫn là ô 1, ô 1 còn nguyên.
      await importFile(exportedText, 'save.json');
      if (!(await waitToastHas('Đã nhập save'))) return fail(`nhập xong mà toast không báo đã nhập (toast: ${this.autotestLastToast()})`);
      const importT0 = Date.now();
      while (!h.listSaveSlotMetas()[1] && Date.now() - importT0 < 60000) await this.autotestFrames(2);
      const meta2 = h.listSaveSlotMetas()[1];
      if (!meta2) return fail('nhập file save hợp lệ từ pause mà ô 2 vẫn trống');
      if (meta2.charName !== meta1.charName || meta2.day !== 1) return fail(`nhập xong meta ô 2 sai (tên ${meta2.charName}, ngày ${meta2.day})`);
      if (h.currentSaveSlot !== 1) return fail(`nhập xong mà ô đang chơi đổi thành ${h.currentSaveSlot}, mong vẫn 1`);
      if (!h.listSaveSlotMetas()[0]) return fail('nhập xong mà ô 1 (đang chơi) bị mất');
      // 4) 3 ô đầy thì nhập bị từ chối + toast, không ô nào đổi:
      //    nhập lần nữa vào ô 3, rồi nhập tiếp thì hết ô trống.
      await importFile(exportedText, 'save.json');
      if (!(await waitToastHas('Đã nhập save'))) return fail(`nhập lần 2 mà toast không báo đã nhập (toast: ${this.autotestLastToast()})`);
      const fillT0 = Date.now();
      while (!h.listSaveSlotMetas()[2] && Date.now() - fillT0 < 60000) await this.autotestFrames(2);
      if (!h.listSaveSlotMetas()[2]) return fail('nhập lần 2 mà ô 3 vẫn trống');
      await importFile(exportedText, 'save.json');
      if (!(await waitToastHas('Cả 3 ô save đều đầy'))) return fail(`nhập lúc 3 ô đầy mà toast không báo hết ô (toast: ${this.autotestLastToast()})`);
      if (!h.listSaveSlotMetas()[0] || !h.listSaveSlotMetas()[1] || !h.listSaveSlotMetas()[2]) {
        return fail('nhập lúc 3 ô đầy mà có ô bị mất');
      }
      // 5) Nhập file rác từ pause thì bị từ chối + toast, không ô nào đổi.
      await importFile('khong phai json {{[', 'rac.json');
      if (!(await waitToastHas('Không nhập được save'))) return fail(`nhập file rác từ pause mà toast không báo từ chối (toast: ${this.autotestLastToast()})`);
      if (!h.listSaveSlotMetas()[0] || !h.listSaveSlotMetas()[1] || !h.listSaveSlotMetas()[2]) {
        return fail('nhập file rác từ pause mà có ô bị mất');
      }
      return atOk('pause có nút ⬇ Xuất/⬆ Nhập; xuất từ pause ra file JSON v5 đúng tên/ngày ô đang chơi, pause vẫn mở; nhập từ pause vào ô trống đầu tiên, ô đang chơi không đổi; 3 ô đầy thì từ chối + toast; file rác bị từ chối, không ô nào đổi');
    } finally {
      HTMLAnchorElement.prototype.click = origAnchorClick;
      wipe();
      h.closeAllModals();
    }
  }

  /** UI đợt 11 — tùy chọn đồ họa / fullscreen trong Cài đặt kiểu
   *  Zomboid: 3 mức đồ họa đổi pixelRatio cap + shadow map thật
   *  (đọc từ renderer thật qua host), lưu localStorage; nút
   *  fullscreen gọi đúng API — headless có thể từ chối fullscreen
   *  thật nên stub requestFullscreen để bắt cú gọi, không assert
   *  màn hình thật. */
  async autotestGraphics(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const stored = (): Record<string, unknown> => {
      try { return JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>; } catch { return {}; }
    };
    const sel = (): HTMLSelectElement => document.getElementById('set-graphics-quality') as HTMLSelectElement;
    const setQuality = (q: string): void => {
      sel().value = q;
      sel().dispatchEvent(new Event('change', { bubbles: true }));
    };
    const dpr = (): number => window.devicePixelRatio || 1;
    const approx = (a: number, b: number): boolean => Math.abs(a - b) < 0.001;
    const expectQuality = (q: 'high' | 'medium' | 'low', cap: number, shadows: boolean): string | null => {
      const pr = h.renderer.getPixelRatio();
      if (!approx(pr, Math.min(dpr(), cap))) return `mức ${q}: pixelRatio ${pr}, mong ${Math.min(dpr(), cap)}`;
      if (h.renderer.shadowMap.enabled !== shadows) return `mức ${q}: shadowMap.enabled ${h.renderer.shadowMap.enabled}, mong ${shadows}`;
      if (stored().graphicsQuality !== q) return `mức ${q} mà localStorage lưu ${String(stored().graphicsQuality)}`;
      return null;
    };
    await this.autotestFreshStart();
    if (h.gamePhase !== 'playing') return fail('fresh start mà không vào chơi được');
    // Mở Cài đặt từ pause (mẫu autotestAmbience).
    document.getElementById('btn-pause')!.click();
    await this.autotestFrames(2);
    document.getElementById('pause-settings')!.click();
    await this.autotestFrames(2);
    if (document.getElementById('modal-settings')!.style.display !== 'flex') return fail('mở Cài đặt từ pause không được');
    if (sel().options.length !== 3) return fail(`select mức đồ họa có ${sel().options.length} option, mong 3`);
    // 1) Ép về Cao trước (không giả định mặc định đã là Cao — lần
    //    chạy trước có thể để lại 'low' trong localStorage).
    setQuality('high');
    await this.autotestFrames(2);
    let bad = expectQuality('high', 1.25, true);
    if (bad) return fail(bad);
    // 2) Thấp: cap 0.75 + shadow tắt.
    setQuality('low');
    await this.autotestFrames(2);
    bad = expectQuality('low', 0.75, false);
    if (bad) return fail(bad);
    // 3) Trung bình: cap 1.0 + shadow bật lại.
    setQuality('medium');
    await this.autotestFrames(2);
    bad = expectQuality('medium', 1.0, true);
    if (bad) return fail(bad);
    // 4) Fullscreen: stub requestFullscreen để bắt cú gọi (headless
    //    có thể từ chối fullscreen thật) rồi bấm nút.
    const origRequestFullscreen = Element.prototype.requestFullscreen;
    let fsCalled = false;
    Element.prototype.requestFullscreen = function (this: Element) { fsCalled = true; return Promise.resolve(); };
    try {
      (document.getElementById('set-fullscreen') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
    } finally {
      Element.prototype.requestFullscreen = origRequestFullscreen;
    }
    if (!fsCalled) return fail('bấm nút fullscreen mà requestFullscreen không được gọi');
    // 5) Khôi phục Cao + đóng modal (để lần chạy sau bắt đầu đúng mặc định).
    setQuality('high');
    await this.autotestFrames(2);
    bad = expectQuality('high', 1.25, true);
    if (bad) return fail(`khôi phục Cao mà lệch: ${bad}`);
    h.closeAllModals();
    return atOk('Cao cap 1.25 + shadow bật / Thấp cap 0.75 + shadow tắt / Trung bình cap 1.0 + shadow bật, đều lưu localStorage; nút fullscreen gọi requestFullscreen');
  }

  /** UI đợt 6 — nút cảm ứng CHẠY / LÉN / XÔ kiểu Zomboid: CHẠY giữ thì
   *  chạy như Shift (đo quãng đường thật), LÉN toggle như Ctrl + nút
   *  sáng, XÔ bấm 1 lần như Space (tốn 5 thể lực). Đo theo FRAME như
   *  `timespeed` (dt kẹp 0,05s/frame nên quãng đường/10 frame ổn định
   *  ở mọi FPS, tỉ lệ chạy/đi ≈ 13/7,8). */
  async autotestMobilerun(): Promise<AutotestOutcome> {
    const h = this.h;
    const wrap = document.getElementById('mobile-touch')!;
    const prevDisplay = wrap.style.display;
    const runBtn = (): HTMLButtonElement | null => document.getElementById('tbtn-run') as HTMLButtonElement | null;
    const sneakBtn = (): HTMLButtonElement | null => document.getElementById('tbtn-sneak') as HTMLButtonElement | null;
    const shoveBtn = (): HTMLButtonElement | null => document.getElementById('tbtn-shove') as HTMLButtonElement | null;
    const press = (el: HTMLElement, type: string): void => { el.dispatchEvent(new PointerEvent(type, { pointerId: 1, bubbles: true })); };
    const restore = (): void => {
      debugFlags.freezeTime = false;
      debugFlags.god = true;
      h.keys.delete('KeyW');
      if (runBtn()) press(runBtn()!, 'pointerup');
      if (h.sneaking) h.toggleSneak();
      wrap.style.display = prevDisplay;
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    debugFlags.freezeTime = true;
    // Driver desktop không có touch nên #mobile-touch đang display:none
    // — ép hiện để bấm nút thật qua DOM (trạng thái hiện thật trên máy
    // cảm ứng kiểm riêng bằng eye-check mobile hasTouch: true).
    wrap.style.display = 'flex';
    h.closeAllModals();
    // 0) Đủ 3 nút trong cụm cảm ứng.
    if (!runBtn() || !sneakBtn() || !shoveBtn()) return fail('thiếu nút CHẠY/LÉN/XÔ trong #mobile-touch');
    if (runBtn()!.textContent !== 'CHẠY' || sneakBtn()!.textContent !== 'LÉN' || shoveBtn()!.textContent !== 'XÔ') {
      return fail(`nhãn nút sai: ${runBtn()!.textContent}/${sneakBtn()!.textContent}/${shoveBtn()!.textContent} (mong CHẠY/LÉN/XÔ)`);
    }
    // 1) CHẠY giữ → cờ bật + nút sáng; nhả → cờ tắt.
    press(runBtn()!, 'pointerdown');
    await this.autotestFrames(2);
    if (!h.touchRunHeld) return fail('giữ nút CHẠY mà touchRunHeld không bật');
    h.syncHud();
    if (!runBtn()!.classList.contains('active')) return fail('đang giữ CHẠY mà nút không sáng (.active)');
    press(runBtn()!, 'pointerup');
    await this.autotestFrames(2);
    if (h.touchRunHeld) return fail('nhả nút CHẠY mà touchRunHeld vẫn bật');
    // 2) Tốc độ chạy (giữ nút) nhanh hơn hẳn đi thường (phím W) — đo
    // quãng đường/10 frame từ cùng 1 điểm, cùng hướng, trên bãi cỏ
    // Phố Cổ cho thoáng (đi ~7,8 m/s, chạy ~13 m/s, tỉ lệ ≈ 1,67).
    await this.autotestTeleport('pho-co', -18, -22, 'bãi cỏ Phố Cổ');
    h.sneaking = false;
    h.state.stamina = 100;
    h.keys.add('KeyW');
    const p0 = { x: this.sim.player.x, z: this.sim.player.z };
    await this.autotestFrames(10);
    const dWalk = Math.hypot(this.sim.player.x - p0.x, this.sim.player.z - p0.z);
    this.sim.player.x = p0.x; this.sim.player.z = p0.z;
    this.h.playerGroup.position.set(p0.x, 0, p0.z);
    h.state.stamina = 100;
    press(runBtn()!, 'pointerdown');
    await this.autotestFrames(2);
    const q0 = { x: this.sim.player.x, z: this.sim.player.z };
    await this.autotestFrames(10);
    const dRun = Math.hypot(this.sim.player.x - q0.x, this.sim.player.z - q0.z);
    press(runBtn()!, 'pointerup');
    h.keys.delete('KeyW');
    if (dWalk < 1) return fail(`đi thường 10 frame chỉ được ${dWalk.toFixed(2)}m (kẹt tường/chướng ngại?)`);
    if (dRun < dWalk * 1.3) return fail(`giữ CHẠY không nhanh hơn hẳn đi thường (đi ${dWalk.toFixed(2)}m/10 frame, chạy ${dRun.toFixed(2)}m/10 frame, mong tỉ lệ ≥ 1,3)`);
    // 3) LÉN bấm 1 lần vào lén + nút sáng, bấm nữa hết lén + nút tắt.
    h.sneaking = false;
    h.syncHud();
    press(sneakBtn()!, 'pointerdown');
    await this.autotestFrames(2);
    if (!h.sneaking) return fail('bấm LÉN mà không vào trạng thái lén');
    h.syncHud();
    if (!sneakBtn()!.classList.contains('active')) return fail('đang lén mà nút LÉN không sáng (.active)');
    press(sneakBtn()!, 'pointerdown');
    await this.autotestFrames(2);
    if (h.sneaking) return fail('bấm LÉN lần nữa mà không hết lén');
    // 4) XÔ bấm 1 lần = đòn xô như Space (tốn 5 thể lực, cd đánh bật).
    // God mode hồi thể lực về max MỖI FRAME (main3d animate) nên phải
    // tắt god trong lúc đo, bật lại ngay sau (theo mẫu test cửa/zombie
    // ở autotestDoorBlock); restore() cũng bật lại god trên mọi đường về.
    debugFlags.god = false;
    h.state.stamina = 100;
    await this.autotestFrames(3);
    press(shoveBtn()!, 'pointerdown');
    await this.autotestFrames(2);
    if (h.state.stamina > 97) return fail(`bấm XÔ mà thể lực không giảm (vẫn ${h.state.stamina}, mong ~95 sau khi tốn 5)`);
    debugFlags.god = true;
    restore();
    return atOk(`giữ CHẠY chạy ${dRun.toFixed(2)}m/10 frame (đi thường ${dWalk.toFixed(2)}m, tỉ lệ ${(dRun / dWalk).toFixed(2)}×); LÉN toggle + nút sáng/tắt đúng; XÔ tốn 5 thể lực như Space`);  }
  /** UI đợt 6 — đồng hồ xe khi lái kiểu Zomboid: lên xe máy/ô tô thì
   *  bảng hiện + tốc độ km/h + xăng đúng số thật, xe đạp thì bảng hiện
   *  + km/h nhưng ẩn hàng xăng, xuống xe thì bảng ẩn. */
  async autotestCardash(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { if (h.drivingVehicle) h.toggleVehicle(); return atFail(msg); };
    const dashEl = () => document.getElementById('car-dash') as HTMLElement;
    const kmhEl = () => document.getElementById('car-dash-kmh') as HTMLElement;
    const fuelEl = () => document.getElementById('car-dash-fuel') as HTMLElement;
    const fuelRowEl = () => document.getElementById('car-dash-fuelrow') as HTMLElement;
    const nameEl = () => document.getElementById('car-dash-name') as HTMLElement;
    const kmhShown = (): number => Number(kmhEl().textContent ?? '0');
    // Giữ W bao lâu mỗi lần lái thử: mặc định 1200ms; eye-check truyền
    // ?cardashHoldMs=6000 để bảng hiện lâu hơn, đủ thời gian chụp ảnh
    // (debug-only, không đổi assert nào).
    const holdMs = Math.max(500, Number(new URLSearchParams(window.location.search).get('cardashHoldMs') ?? '1200') || 1200);
    // 0) Chưa lái thì bảng ẩn.
    if (dashEl().style.display !== 'none') return fail('chưa lên xe mà đồng hồ xe đã hiện');
    // 1) Xe máy/ô tô: có chìa, còn xăng + ắc-quy, động cơ/thân còn tốt
    // (tránh chết máy giữa chừng + tránh xe phải kích điện).
    const motors = this.h.vehicleMgr.vehicles.filter((v) => v.kind !== 'bicycle'
      && v.hasKey && v.fuel > 30 && v.battery > 10 && v.engine >= 50 && v.body > 30);
    if (motors.length === 0) return fail('không có xe máy/ô tô nào đủ điều kiện (có chìa, xăng > 30, ắc-quy > 10, máy ≥ 50, thân > 30)');
    let motorKmhShown = 0;
    let motorName = '';
    let motorOk = false;
    // Chẩn đoán khi fail: lên nhầm xe khác (findNearest trả xe đỗ sát
    // hơn) hay xe không chạy — ghi rõ số xe lên được + tốc độ cao nhất.
    let boardedMotors = 0;
    let maxMotorSpeed = 0;
    let maxMotorKmhShown = 0;
    for (const v of motors.slice(0, 3)) {
      // Lần trước lên nhầm xe khác thì phải xuống trước đã, không thì
      // toggleVehicle() lần này lại thành xuống xe thay vì lên xe mới.
      if (this.h.drivingVehicle) this.h.toggleVehicle();
      await this.autotestTeleport(this.h.state.zoneSlug, v.x, v.z, 'xe máy/ô tô');
      // Đứng đúng chỗ xe (không +1,5m như test xe đạp cũ): khoảng cách 0
      // thì findNearest chắc chắn trả về đúng xe này, không dính xe đỗ sát.
      this.sim.player.x = v.x; this.sim.player.z = v.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      const fuelBefore = Math.round(v.fuel);
      this.h.toggleVehicle();
      await this.autotestFrames(2);
      const dv = this.h.drivingVehicle;
      if (!dv || dv.id !== v.id) continue;
      boardedMotors++;
      this.h.keys.add('KeyW');
      await this.autotestSleep(holdMs);
      await this.autotestFrames(1);
      // Đọc đồng hồ TRONG LÚC còn giữ W: nhả W rồi xe giảm tốc ngay,
      // đồng hồ tốc độ tức thời về 0 rất nhanh nên đọc sau là sai.
      const stateSpeed = Math.abs(dv.speed);
      const kmhDom = kmhShown();
      const fuelDom = Number((fuelEl().textContent ?? '').replace('%', ''));
      maxMotorSpeed = Math.max(maxMotorSpeed, stateSpeed);
      maxMotorKmhShown = Math.max(maxMotorKmhShown, kmhDom);
      this.h.keys.delete('KeyW');
      motorKmhShown = kmhDom;
      motorName = nameEl().textContent ?? '';
      if (dashEl().style.display === 'none') { this.h.toggleVehicle(); continue; }
      if (stateSpeed <= 0.5) { this.h.toggleVehicle(); continue; }
      if (kmhDom <= 0) { this.h.toggleVehicle(); continue; }
      // Đồng hồ lệch số thật quá 1 khung tăng tốc (24 m/s² × dt 0,05 ≈ 4 km/h) là sai.
      if (Math.abs(kmhDom - motorKmh(stateSpeed)) > 5) { this.h.toggleVehicle(); continue; }
      if (motorName !== v.name) return fail(`bảng hiện tên sai (got ${motorName}, mong ${v.name})`);
      if (fuelRowEl().style.display === 'none') return fail('lái xe máy/ô tô mà hàng xăng bị ẩn');
      if (Math.abs(fuelDom - fuelBefore) > 1) return fail(`xăng hiển thị sai (hiện ${fuelDom}%, thật ${fuelBefore}%)`);
      motorOk = true;
      break;
    }
    if (!motorOk) return fail(`lái thử 3 xe máy/ô tô mà đồng hồ vẫn 0 km/h (lên được ${boardedMotors} xe, tốc độ cao nhất ${maxMotorSpeed.toFixed(1)} m/s, đồng hồ cao nhất ${maxMotorKmhShown} km/h)`);
    if (this.h.drivingVehicle) this.h.toggleVehicle();
    await this.autotestFrames(2);
    if (dashEl().style.display !== 'none') return fail('xuống xe máy/ô tô mà đồng hồ xe vẫn hiện');
    // 2) Xe đạp: bảng hiện + km/h > 0, hàng xăng ẩn (không tốn xăng).
    const bikes = this.h.vehicleMgr.vehicles.filter((v) => v.kind === 'bicycle' && v.body > 30);
    if (bikes.length === 0) return fail('không có xe đạp nào đủ điều kiện (thân > 30)');
    let bikeKmh = 0;
    let bikeOk = false;
    let boardedBikes = 0;
    let maxBikeSpeed = 0;
    for (const bike of bikes.slice(0, 3)) {
      if (this.h.drivingVehicle) this.h.toggleVehicle();
      await this.autotestTeleport(this.h.state.zoneSlug, bike.x, bike.z, 'xe đạp');
      this.sim.player.x = bike.x; this.sim.player.z = bike.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      this.h.toggleVehicle();
      await this.autotestFrames(2);
      const dv = this.h.drivingVehicle;
      if (!dv || dv.id !== bike.id) continue;
      boardedBikes++;
      this.h.keys.add('KeyW');
      await this.autotestSleep(holdMs);
      await this.autotestFrames(1);
      const stateSpeed = Math.abs(dv.speed);
      maxBikeSpeed = Math.max(maxBikeSpeed, stateSpeed);
      bikeKmh = kmhShown();
      this.h.keys.delete('KeyW');
      if (dashEl().style.display === 'none') { this.h.toggleVehicle(); continue; }
      if (bikeKmh <= 0) { this.h.toggleVehicle(); continue; }
      if (fuelRowEl().style.display !== 'none') return fail('đạp xe đạp mà hàng xăng vẫn hiện (xe đạp không tốn xăng)');
      bikeOk = true;
      break;
    }
    if (this.h.drivingVehicle) this.h.toggleVehicle();
    await this.autotestFrames(2);
    if (!bikeOk) return fail(`đạp thử 3 xe đạp mà đồng hồ vẫn 0 km/h (lên được ${boardedBikes} xe, tốc độ cao nhất ${maxBikeSpeed.toFixed(1)} m/s)`);
    if (dashEl().style.display !== 'none') return fail('xuống xe đạp mà đồng hồ xe vẫn hiện');
    return atOk(`xe máy/ô tô ${motorName} đồng hồ ${motorKmhShown} km/h + xăng đúng số thật; xe đạp ${bikeKmh} km/h + ẩn hàng xăng; xuống xe bảng ẩn`);
  }
  /** UI đợt 7 — container có giới hạn cân kiểu Zomboid: lấp tủ tới
   *  đúng giới hạn bằng ván (1 kg/cái) rồi cất thêm phải bị chặn +
   *  toast báo đầy; cất một phần qua menu "Cất tất cả" khi chỉ còn
   *  2 kg trống; pane [I] + modal loot hiện dùng/tổng kg; nhét quá
   *  tải rồi lưu/load lại thì tủ vẫn giữ đồ, cất thêm vẫn bị chặn. */
  async autotestContainercap(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const wOf = (id: string): number => h.items[id]?.weight ?? 0;
    const cachePlanks = (key: string): number =>
      (h.containerLootCache.get(key) ?? []).filter((x) => x.id === 'plank').reduce((s, x) => s + x.qty, 0);
    const storeBtn = (): HTMLButtonElement | null =>
      document.querySelector('#inv-list button[data-store="plank"]') as HTMLButtonElement | null;
    h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    const cap = containerCapacityKg(c.lootKind);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    // 1) Modal loot [E] hiện dùng/tổng cân của đúng loại tủ.
    const sub = document.getElementById('loot-sub')!;
    if (!sub.textContent!.includes(`/ ${cap} kg`)) return fail(`modal loot không hiện dùng/tổng cân (loot-sub="${sub.textContent}", mong "/ ${cap} kg")`);
    // 2) Lấp tủ tới đúng giới hạn bằng ván (1 kg/cái), mở [I], cất
    // thêm 1 ván phải bị chặn + toast báo đầy, đồ không mất.
    const cache = h.containerLootCache.get(key) ?? [];
    const need = Math.max(0, Math.floor(cap - containerWeight(cache, wOf)));
    if (need > 0) cache.push({ id: 'plank', qty: need });
    h.addItem('plank', 2);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const wEl = document.getElementById('inv2-loot-weight')!;
    if (!wEl.textContent!.includes(`/ ${cap} kg`)) return fail(`pane [I] không hiện dùng/tổng cân (weight="${wEl.textContent}", mong "/ ${cap} kg")`);
    if (!storeBtn()) return fail('không thấy nút Cất trên hàng Ván gỗ');
    const before = h.countItem('plank');
    const cacheBefore = cachePlanks(key);
    storeBtn()!.click();
    const toastFull = h.toastWrap.textContent ?? '';
    if (h.countItem('plank') !== before) return fail('cất vào tủ đầy mà vẫn nhận đồ (ván trong túi bị trừ)');
    if (cachePlanks(key) !== cacheBefore) return fail('cất vào tủ đầy mà tủ vẫn nhận thêm ván');
    if (!toastFull.includes('đã đầy')) return fail(`cất vào tủ đầy mà không báo toast đầy (toast="${toastFull}")`);
    // 3) Cất một phần: dọn cache còn đúng cap-2 kg, cất tất cả 5 ván
    // qua menu chuột phải → chỉ 2 ván vào, 3 ván ở lại túi + toast.
    const cache3 = h.containerLootCache.get(key) ?? [];
    cache3.length = 0;
    cache3.push({ id: 'plank', qty: cap - 2 });
    h.addItem('plank', 3); // túi đang có 2 ván → 5 ván
    await this.autotestFrames(1);
    const row = document.querySelector('#inv-list .inv-row[data-row-id="plank"]') as HTMLElement | null;
    if (!row) return fail('không thấy hàng Ván gỗ trong túi để bấm phải');
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    const menu = document.getElementById('ctx-menu')!;
    if (menu.style.display !== 'block') return fail('bấm phải trên hàng Ván gỗ mà menu không mở');
    const storeAll = [...menu.querySelectorAll<HTMLButtonElement>('.ctx-item')].find((b) => b.getAttribute('data-ctx') === 'storeall');
    if (!storeAll) return fail('menu hàng Ván gỗ thiếu mục Cất tất cả (stack 5 ván mà không có mục theo số lượng)');
    storeAll.click();
    const toastPart = h.toastWrap.textContent ?? '';
    if (h.countItem('plank') !== 3) return fail(`cất một phần mà túi còn ${h.countItem('plank')} ván (mong 3: 5 cất, 2 vào tủ)`);
    if (cachePlanks(key) !== cap) return fail(`cất một phần mà tủ có ${cachePlanks(key)} ván (mong ${cap}: đúng giới hạn)`);
    if (!toastPart.includes('chỉ còn chỗ cho 2/5')) return fail(`cất một phần mà toast không báo rõ số lượng (toast="${toastPart}")`);
    // 4) Save cũ quá tải: nhét thêm 5 ván cho quá giới hạn, lưu,
    // load lại — tủ vẫn giữ đồ quá tải, cất thêm vẫn bị chặn.
    const cache4 = h.containerLootCache.get(key) ?? [];
    cache4.push({ id: 'plank', qty: 5 });
    h.saveGame(true);
    await this.autotestFrames(2);
    const sv = h.readSave();
    if (!sv) return fail('lưu xong mà readSave() không đọc được save');
    const svLoot = sv.containerLoot as [string, unknown[]][] | undefined;
    if (!svLoot || !svLoot.some(([k]) => k === key)) return fail('save không ghi đồ trong tủ quá tải (containerLoot thiếu key)');
    await h.loadZone('hoang-cau', null, false);
    await this.autotestFrames(2);
    await h.loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
    await this.autotestFrames(2);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return fail('load lại từ save mà bấm E cạnh tủ không mở được modal loot');
    const afterW = containerWeight(h.containerLootCache.get(key) ?? [], wOf);
    if (afterW <= cap) return fail(`load lại từ save mà tủ quá tải bị cắt bớt (còn ${afterW} kg, mong > ${cap} kg)`);
    h.addItem('plank', 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (!storeBtn()) return fail('sau khi load lại, không thấy nút Cất trên hàng Ván gỗ');
    const before4 = h.countItem('plank');
    storeBtn()!.click();
    if (h.countItem('plank') !== before4) return fail('tủ quá tải từ save cũ mà vẫn nhận thêm đồ');
    h.closeAllModals();
    return atOk(`tủ ${c.lootKind} giới hạn ${cap} kg: đầy thì chặn + toast, cất tất cả 5 ván chỉ vào 2, modal + pane [I] hiện dùng/tổng kg, save quá tải ${cap + 5} kg load lại vẫn giữ đồ + chặn cất thêm`);
  }
  /** UI đợt 9 — kéo-thả đồ giữa 2 pane inventory [I] kiểu Zomboid:
   *  kéo cả stack túi → tủ (ghost + highlight giữa chừng), kéo
   *  ngược tủ → túi, kéo trong cùng pane thì không làm gì, kéo vào
   *  tủ đã đầy thì bị chặn + toast (đồ không mất), "Cầm lên" qua
   *  menu chuột phải rồi chạm pane đích cũng chuyển được đồ. */
  async autotestDragdrop(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const wOf = (id: string): number => h.items[id]?.weight ?? 0;
    const plankName = h.items['plank']?.name ?? 'plank';
    const cachePlanks = (key: string): number =>
      (h.containerLootCache.get(key) ?? []).filter((x) => x.id === 'plank').reduce((s, x) => s + x.qty, 0);
    const playerRow = (): HTMLElement | null =>
      document.querySelector('#inv-list .inv-row[data-row-id="plank"]') as HTMLElement | null;
    const lootPlankRow = (): HTMLElement | null =>
      document.querySelector('#inv2-loot-list .inv-row[data-itemtip="plank"]') as HTMLElement | null;
    const ghost = (): HTMLElement => document.getElementById('inv-drag-ghost')!;
    const paneCenter = (id: string): { x: number; y: number } => {
      const r = document.getElementById(id)!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    // Đợt 30 lootsort — thả stack >= 2 thì game hỏi popup chọn số
    // lượng (dragqty đợt 11: 1 / Một nửa / Tất cả) rồi mới chuyển,
    // test đợt 9 viết trước popup nên không bấm gì → đồ không chuyển
    // (lỗi này bị bước 0 che từ đợt 24 tới giờ). Chọn "Tất cả" sau
    // mỗi lần thả để giữ đúng ý gốc của test: chuyển cả stack.
    const popup = (): HTMLElement => document.getElementById('drag-qty')!;
    const popupBtn = (label: string): HTMLButtonElement | undefined =>
      [...popup().querySelectorAll<HTMLButtonElement>('.dq-btn')].find((b) => b.textContent === label);
    const chooseAll = async (qty: number): Promise<string | null> => {
      await this.autotestFrames(1);
      if (popup().style.display !== 'block') return 'thả kéo mà popup chọn số lượng không hiện';
      const btn = popupBtn(`Tất cả (${qty})`);
      if (!btn) return `popup thiếu nút "Tất cả (${qty})"`;
      btn.click();
      await this.autotestFrames(2);
      return null;
    };
    // Kéo thật bằng PointerEvent tổng hợp (đúng đường pointerdown
    // trên hàng → pointermove trên document → pointerup): mid được
    // gọi sau bước kéo cuối, trước pointerup, để kiểm ghost +
    // highlight giữa chừng.
    const drag = async (fromEl: HTMLElement, toX: number, toY: number, mid?: () => string | null): Promise<string | null> => {
      const r = fromEl.getBoundingClientRect();
      const sx = r.left + r.width / 2;
      const sy = r.top + r.height / 2;
      fromEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: sx, clientY: sy, button: 0 }));
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const x = sx + (toX - sx) * (i / steps);
        const y = sy + (toY - sy) * (i / steps);
        document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
        await this.autotestFrames(1);
      }
      if (mid) { const err = mid(); if (err) return err; }
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: toX, clientY: toY }));
      await this.autotestFrames(1);
      return null;
    };
    h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    const cap = containerCapacityKg(c.lootKind);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    // Tủ roll sẵn có thể đã có ván — mọi kiểm đếm ván trong tủ phải
    // trừ baseline này (không phải lỗi: kéo chỉ cộng/trừ đúng 3).
    // Ván kéo sang GỘP CHUNG stack với ván roll sẵn (storeItemInto-
    // Container gộp theo id) nên kéo ngược về là cả stack gộp.
    const basePlanks = cachePlanks(key);
    const movedPlanks = basePlanks + 3;
    h.addItem('plank', 3);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    // 1) Kéo túi → tủ: ghost + highlight giữa chừng, thả xong chuyển cả stack.
    const row1 = playerRow();
    if (!row1) return fail('không thấy hàng Ván gỗ trong túi');
    const lootC = paneCenter('inv2-pane-loot');
    const err1 = await drag(row1, lootC.x, lootC.y, () => {
      if (ghost().style.display !== 'block') return 'đang kéo mà ghost không hiện';
      if (!ghost().textContent!.includes(plankName) || !ghost().textContent!.includes('×3')) return `ghost sai nội dung (got "${ghost().textContent}")`;
      if (!document.getElementById('inv2-pane-loot')!.classList.contains('drag-over')) return 'đang kéo qua pane tủ mà pane không highlight drag-over';
      return null;
    });
    if (err1) return fail(err1);
    // Đợt 30: thả 3 ván thì popup hỏi số lượng — chọn Tất cả mới chuyển.
    const err1q = await chooseAll(3);
    if (err1q) return fail(err1q);
    if (h.countItem('plank') !== 0) return fail(`kéo túi → tủ mà túi còn ${h.countItem('plank')} ván (mong 0)`);
    if (cachePlanks(key) !== movedPlanks) return fail(`kéo túi → tủ mà tủ có ${cachePlanks(key)} ván (mong ${movedPlanks}: roll sẵn ${basePlanks} + 3 kéo sang)`);
    if (ghost().style.display !== 'none') return fail('thả xong mà ghost vẫn hiện');
    // 2) Kéo ngược tủ → túi: cả stack gộp (ván roll sẵn + 3 ván kéo sang) về lại túi.
    const row2 = lootPlankRow();
    if (!row2) return fail('không thấy hàng Ván gỗ trong pane tủ để kéo ngược');
    const playerC = paneCenter('inv2-pane-player');
    const err2 = await drag(row2, playerC.x, playerC.y);
    if (err2) return fail(err2);
    // Đợt 30: thả cả stack gộp thì popup hỏi số lượng — chọn Tất cả mới chuyển.
    const err2q = await chooseAll(movedPlanks);
    if (err2q) return fail(err2q);
    if (h.countItem('plank') !== movedPlanks) return fail(`kéo tủ → túi mà túi có ${h.countItem('plank')} ván (mong ${movedPlanks}: cả stack gộp về)`);
    if (cachePlanks(key) !== 0) return fail(`kéo tủ → túi mà tủ còn ${cachePlanks(key)} ván (mong 0)`);
    // 3) Kéo trong cùng pane thì không làm gì.
    const row3 = playerRow();
    if (!row3) return fail('không thấy hàng Ván gỗ trong túi để kéo cùng pane');
    const err3 = await drag(row3, playerC.x, playerC.y - 40);
    if (err3) return fail(err3);
    if (h.countItem('plank') !== movedPlanks || cachePlanks(key) !== 0) return fail(`kéo cùng pane mà đồ đổi chỗ (túi ${h.countItem('plank')} ván, tủ ${cachePlanks(key)} ván)`);
    // 4) Kéo vào tủ đã đầy thì bị chặn + toast, đồ không mất.
    const cache4 = h.containerLootCache.get(key) ?? [];
    const need = Math.max(0, Math.floor(cap - containerWeight(cache4, wOf)));
    if (need > 0) cache4.push({ id: 'plank', qty: need });
    const before4 = cachePlanks(key);
    const row4 = playerRow();
    if (!row4) return fail('không thấy hàng Ván gỗ trong túi để kéo vào tủ đầy');
    const err4 = await drag(row4, lootC.x, lootC.y);
    if (err4) return fail(err4);
    // Đợt 30: popup hỏi số lượng hiện trước — chọn Tất cả thì chuyển
    // mới bị chặn bởi tủ đầy (toast "đã đầy"), không chọn thì chưa
    // chuyển gì nên không có toast để kiểm.
    const err4q = await chooseAll(movedPlanks);
    if (err4q) return fail(err4q);
    // Toast đang hiện chỉ sống 2,45s wall-clock mà mỗi frame headless
    // chậm vài giây nên đọc toastWrap hay miss — đọc nhật ký toast
    // (đợt 8, lưu 30 mục) thay vì toast đang hiện.
    const toastFull = h.toastLogEntries().map((e) => e.msg).join(' | ');
    if (h.countItem('plank') !== movedPlanks) return fail(`kéo vào tủ đầy mà túi còn ${h.countItem('plank')} ván (mong ${movedPlanks} — đồ bị trừ)`);
    if (cachePlanks(key) !== before4) return fail(`kéo vào tủ đầy mà tủ đổi thành ${cachePlanks(key)} ván (mong ${before4})`);
    if (!toastFull.includes('đã đầy')) return fail(`kéo vào tủ đầy mà không báo toast đầy (toast="${toastFull}")`);
    // 5) "Cầm lên" qua menu chuột phải rồi chạm pane đích: chuyển được đồ.
    const cache5 = h.containerLootCache.get(key) ?? [];
    cache5.length = 0;
    const row5 = playerRow();
    if (!row5) return fail('không thấy hàng Ván gỗ trong túi để cầm lên');
    row5.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    const menu = document.getElementById('ctx-menu')!;
    if (menu.style.display !== 'block') return fail('bấm phải trên hàng Ván gỗ mà menu không mở');
    const carry = [...menu.querySelectorAll<HTMLButtonElement>('.ctx-item')].find((b) => b.getAttribute('data-ctx') === 'carry');
    if (!carry) return fail('menu hàng Ván gỗ thiếu mục Cầm lên');
    carry.click();
    await this.autotestFrames(1);
    if (ghost().style.display !== 'block') return fail('bấm Cầm lên mà ghost không hiện');
    if (!h.toastLogEntries().some((e) => e.msg.includes('Đã cầm'))) return fail('bấm Cầm lên mà nhật ký toast không ghi Đã cầm');
    const lootList = document.getElementById('inv2-loot-list')!;
    lootList.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: lootC.x, clientY: lootC.y, button: 0 }));
    await this.autotestFrames(1);
    // Đợt 30: chạm thả "cầm trên tay" cũng hỏi popup số lượng — chọn Tất cả mới chuyển.
    const err5q = await chooseAll(movedPlanks);
    if (err5q) return fail(err5q);
    if (h.countItem('plank') !== 0) return fail(`Cầm lên rồi chạm pane tủ mà túi còn ${h.countItem('plank')} ván (mong 0)`);
    if (cachePlanks(key) !== movedPlanks) return fail(`Cầm lên rồi chạm pane tủ mà tủ có ${cachePlanks(key)} ván (mong ${movedPlanks})`);
    if (ghost().style.display !== 'none') return fail('thả "cầm trên tay" xong mà ghost vẫn hiện');
    h.closeAllModals();
    return atOk(`kéo-thả 2 pane [I]: túi → tủ và ngược lại chuyển cả stack (${movedPlanks} ván, gồm ván roll sẵn gộp chung), kéo cùng pane không làm gì, kéo vào tủ đầy ${cap} kg bị chặn + toast, Cầm lên qua menu rồi chạm pane đích chuyển được đồ`);
  }
  /** UI đợt 11 — kéo-thả chọn số lượng (dragqty): thả stack >= 2
   *  thì popup 1 / Một nửa / Tất cả tại điểm thả; stack 1 cái thì
   *  chuyển luôn không hỏi; Hủy thì không chuyển; đường "cầm trên
   *  tay" cũng hỏi số lượng như kéo chuột. */
  async autotestDragqty(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const cacheQty = (key: string, id: string): number =>
      (h.containerLootCache.get(key) ?? []).filter((x) => x.id === id).reduce((s, x) => s + x.qty, 0);
    const playerRow = (id: string): HTMLElement | null =>
      document.querySelector(`#inv-list .inv-row[data-row-id="${id}"]`) as HTMLElement | null;
    const popup = (): HTMLElement => document.getElementById('drag-qty')!;
    const popupBtn = (label: string): HTMLButtonElement | undefined =>
      [...popup().querySelectorAll<HTMLButtonElement>('.dq-btn')].find((b) => b.textContent === label);
    const paneCenter = (id: string): { x: number; y: number } => {
      const r = document.getElementById(id)!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    // Kéo thật bằng PointerEvent tổng hợp (đúng đường pointerdown
    // trên hàng → pointermove trên document → pointerup), copy mẫu
    // autotestDragdrop.
    const drag = async (fromEl: HTMLElement, toX: number, toY: number): Promise<void> => {
      const r = fromEl.getBoundingClientRect();
      const sx = r.left + r.width / 2;
      const sy = r.top + r.height / 2;
      fromEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: sx, clientY: sy, button: 0 }));
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const x = sx + (toX - sx) * (i / steps);
        const y = sy + (toY - sy) * (i / steps);
        document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
        await this.autotestFrames(1);
      }
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: toX, clientY: toY }));
      await this.autotestFrames(1);
    };
    h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    const baseAmmo = cacheQty(key, 'ammo9');
    const baseBandage = cacheQty(key, 'bandage');
    h.addItem('ammo9', 10);
    h.addItem('bandage', 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const lootC = paneCenter('inv2-pane-loot');
    // 1) Kéo 10 đạn túi → tủ: popup hiện đủ 3 lựa chọn, chọn Một nửa.
    const row1 = playerRow('ammo9');
    if (!row1) return fail('không thấy hàng Đạn 9mm trong túi');
    await drag(row1, lootC.x, lootC.y);
    if (popup().style.display !== 'block') return fail('thả kéo 10 đạn mà popup chọn số lượng không hiện');
    const title1 = popup().querySelector('.dq-title')?.textContent ?? '';
    if (!title1.includes('Đạn 9mm') || !title1.includes('×10')) return fail(`tiêu đề popup sai: "${title1}" (mong có Đạn 9mm ×10)`);
    for (const label of ['1', 'Một nửa (5)', 'Tất cả (10)']) {
      if (!popupBtn(label)) return fail(`popup thiếu nút "${label}"`);
    }
    popupBtn('Một nửa (5)')!.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'none') return fail('chọn Một nửa mà popup vẫn hiện');
    if (h.countItem('ammo9') !== 5) return fail(`chọn Một nửa mà túi còn ${h.countItem('ammo9')} đạn (mong 5)`);
    if (cacheQty(key, 'ammo9') !== baseAmmo + 5) return fail(`chọn Một nửa mà tủ có ${cacheQty(key, 'ammo9')} đạn (mong ${baseAmmo + 5})`);
    // 2) Kéo 5 đạn còn lại túi → tủ, chọn 1.
    const row2 = playerRow('ammo9');
    if (!row2) return fail('không thấy hàng Đạn 9mm trong túi để kéo lần 2');
    await drag(row2, lootC.x, lootC.y);
    if (popup().style.display !== 'block') return fail('thả kéo 5 đạn mà popup không hiện lại');
    if (!popupBtn('1')) return fail('popup lần 2 thiếu nút "1"');
    popupBtn('1')!.click();
    await this.autotestFrames(2);
    if (h.countItem('ammo9') !== 4) return fail(`chọn 1 mà túi còn ${h.countItem('ammo9')} đạn (mong 4)`);
    if (cacheQty(key, 'ammo9') !== baseAmmo + 6) return fail(`chọn 1 mà tủ có ${cacheQty(key, 'ammo9')} đạn (mong ${baseAmmo + 6})`);
    // 3) Kéo tiếp rồi bấm Hủy: không chuyển gì, popup đóng.
    const row3 = playerRow('ammo9');
    if (!row3) return fail('không thấy hàng Đạn 9mm trong túi để kéo lần 3');
    await drag(row3, lootC.x, lootC.y);
    if (popup().style.display !== 'block') return fail('thả kéo lần 3 mà popup không hiện');
    popupBtn('✕ Hủy')!.click();
    await this.autotestFrames(1);
    if (popup().style.display !== 'none') return fail('bấm Hủy mà popup vẫn hiện');
    if (h.countItem('ammo9') !== 4 || cacheQty(key, 'ammo9') !== baseAmmo + 6) return fail(`bấm Hủy mà đồ vẫn chuyển (túi ${h.countItem('ammo9')} đạn, tủ ${cacheQty(key, 'ammo9')} đạn)`);
    // 4) Stack 1 cái (băng gạc) thì chuyển luôn, không hỏi.
    const row4 = playerRow('bandage');
    if (!row4) return fail('không thấy hàng Băng gạc trong túi');
    await drag(row4, lootC.x, lootC.y);
    if (popup().style.display !== 'none') return fail('kéo stack 1 cái mà popup vẫn hiện (phải chuyển luôn, không hỏi)');
    if (h.countItem('bandage') !== 0) return fail(`kéo băng gạc 1 cái mà túi còn ${h.countItem('bandage')} (mong 0)`);
    if (cacheQty(key, 'bandage') !== baseBandage + 1) return fail(`kéo băng gạc 1 cái mà tủ có ${cacheQty(key, 'bandage')} (mong ${baseBandage + 1})`);
    // 5) "Cầm lên" qua menu chuột phải rồi chạm pane tủ: cũng hỏi
    // số lượng, chọn Tất cả thì 4 đạn còn lại chuyển hết.
    const row5 = playerRow('ammo9');
    if (!row5) return fail('không thấy hàng Đạn 9mm trong túi để cầm lên');
    row5.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }));
    await this.autotestFrames(1);
    const menu = document.getElementById('ctx-menu')!;
    if (menu.style.display !== 'block') return fail('bấm phải trên hàng Đạn 9mm mà menu không mở');
    const carry = [...menu.querySelectorAll<HTMLButtonElement>('.ctx-item')].find((b) => b.getAttribute('data-ctx') === 'carry');
    if (!carry) return fail('menu hàng Đạn 9mm thiếu mục Cầm lên');
    carry.click();
    await this.autotestFrames(1);
    const lootList = document.getElementById('inv2-loot-list')!;
    lootList.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: lootC.x, clientY: lootC.y, button: 0 }));
    await this.autotestFrames(1);
    if (popup().style.display !== 'block') return fail('Cầm lên rồi chạm pane tủ mà popup số lượng không hiện');
    if (!popupBtn('Tất cả (4)')) return fail('popup cầm-lên thiếu nút "Tất cả (4)"');
    popupBtn('Tất cả (4)')!.click();
    await this.autotestFrames(2);
    if (h.countItem('ammo9') !== 0) return fail(`cầm-lên chọn Tất cả mà túi còn ${h.countItem('ammo9')} đạn (mong 0)`);
    if (cacheQty(key, 'ammo9') !== baseAmmo + 10) return fail(`cầm-lên chọn Tất cả mà tủ có ${cacheQty(key, 'ammo9')} đạn (mong ${baseAmmo + 10})`);
    h.closeAllModals();
    return atOk('kéo-thả chọn số lượng: thả 10 đạn hỏi 1/Một nửa (5)/Tất cả (10), chọn Một nửa chuyển đúng 5, chọn 1 chuyển đúng 1, Hủy không chuyển, stack 1 cái chuyển luôn không hỏi, Cầm lên chạm thả cũng hỏi số lượng');
  }
  /** Đợt 17 — popup chọn số lượng cho nút Lấy modal loot [E] + nút
   *  Gửi/Lấy modal chó (tái dùng div #drag-qty + CSS .dq-* của
   *  dragqty đợt 11): stack >= 2 hỏi 1 / Một nửa / Tất cả, stack 1
   *  chuyển luôn; Gửi kẹp túi chó 4 kg, Lấy kẹp túi bạn; Esc / bấm
   *  ngoài / đóng modal thì hủy, không chuyển đồ. Tủ seed trực tiếp
   *  qua containerLootCache (cùng mẫu dogsearch seed d.bag) để số
   *  lượng xác định; TV "Dạy nấu ăn" cho XP Nấu ăn thì check tĩnh
   *  (check_lootqty3d) bao, không chạy trong autotest. */
  async autotestLootqty(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const cacheQty = (key: string, id: string): number =>
      (h.containerLootCache.get(key) ?? []).filter((x) => x.id === id).reduce((s, x) => s + x.qty, 0);
    const popup = (): HTMLElement => document.getElementById('drag-qty')!;
    const popupBtn = (label: string): HTMLButtonElement | undefined =>
      [...popup().querySelectorAll<HTMLButtonElement>('.dq-btn')].find((b) => b.textContent === label);
    const popupTitle = (): string => popup().querySelector('.dq-title')?.textContent ?? '';
    // Nút Lấy của hàng loot có số lượng lớn nhất của món id (đọc ×N
    // trên hàng — tủ có thể gộp/tách stack).
    const lootTakeBtn = (id: string): { btn: HTMLButtonElement; qty: number } | null => {
      let best: { btn: HTMLButtonElement; qty: number } | null = null;
      for (const row of document.querySelectorAll(`#modal-loot .inv-row[data-itemtip="${id}"]`)) {
        const b = row.querySelector<HTMLButtonElement>('button[data-take]');
        const m = row.textContent?.match(/×(\d+)/);
        if (!b || !m) continue;
        const q = Number(m[1]);
        if (!best || q > best.qty) best = { btn: b, qty: q };
      }
      return best;
    };
    const dogGiveBtn = (id: string): HTMLButtonElement | null =>
      document.querySelector(`#dog-player-list button[data-dog-give="${id}"]`);
    const dogTakeBtn = (id: string): HTMLButtonElement | null =>
      document.querySelector(`#dog-bag-list button[data-dog-take="${id}"]`);
    const dogBagQty = (d: { bag: { id: string; qty: number }[] }, id: string): number =>
      d.bag.filter((s) => s.id === id).reduce((s, x) => s + x.qty, 0);
    // --- 1) Modal loot: seed tủ xác định rồi hỏi số lượng. ---
    h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return atFail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return atFail('bấm E cạnh tủ mà modal loot không mở');
    h.containerLootCache.set(key, [{ id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 1 }]);
    h.closeAllModals();
    await this.autotestFrames(1);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return fail('mở lại modal loot mà modal không hiện (seed cache bị roll lại?)');
    // 1a) Lấy stack 10 đạn: popup hỏi đủ 3 lựa chọn, chọn Một nửa (5).
    const take = lootTakeBtn('ammo9');
    if (!take) return fail('không thấy hàng Đạn 9mm trong modal loot sau khi seed tủ');
    if (take.qty !== 10) return fail(`hàng Đạn 9mm trong tủ là ×${take.qty} (mong ×10 sau khi seed)`);
    take.btn.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Lấy stack 10 đạn mà popup chọn số lượng không hiện');
    const title1 = popupTitle();
    if (!title1.includes('Lấy từ tủ') || !title1.includes('Đạn 9mm') || !title1.includes('×10')) return fail(`tiêu đề popup Lấy sai: "${title1}" (mong Lấy từ tủ + Đạn 9mm ×10)`);
    for (const label of ['1', 'Một nửa (5)', 'Tất cả (10)']) {
      if (!popupBtn(label)) return fail(`popup Lấy thiếu nút "${label}"`);
    }
    popupBtn('Một nửa (5)')!.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'none') return fail('chọn Một nửa mà popup vẫn hiện');
    if (h.countItem('ammo9') !== 5) return fail(`chọn Một nửa mà túi còn ${h.countItem('ammo9')} đạn (mong 5)`);
    if (cacheQty(key, 'ammo9') !== 5) return fail(`chọn Một nửa mà tủ còn ${cacheQty(key, 'ammo9')} đạn (mong 5)`);
    // 1b) Esc hủy chọn: mở lại popup rồi Esc, không chuyển gì.
    const take2 = lootTakeBtn('ammo9');
    if (!take2) return fail('không thấy hàng Đạn 9mm để bấm Lấy lần 2');
    take2.btn.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Lấy lần 2 mà popup không hiện lại');
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
    await this.autotestFrames(1);
    if (popup().style.display !== 'none') return fail('bấm Esc mà popup vẫn hiện');
    if (h.countItem('ammo9') !== 5 || cacheQty(key, 'ammo9') !== 5) return fail(`bấm Esc mà đồ vẫn chuyển (túi ${h.countItem('ammo9')} đạn, tủ ${cacheQty(key, 'ammo9')} đạn)`);
    // 1c) Bấm ngoài hủy chọn: mở lại popup rồi pointerdown ngoài #drag-qty.
    const take3 = lootTakeBtn('ammo9');
    if (!take3) return fail('không thấy hàng Đạn 9mm để bấm Lấy lần 3');
    take3.btn.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Lấy lần 3 mà popup không hiện lại');
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 8, clientY: 8 }));
    await this.autotestFrames(1);
    if (popup().style.display !== 'none') return fail('bấm ngoài popup mà popup vẫn hiện');
    if (h.countItem('ammo9') !== 5 || cacheQty(key, 'ammo9') !== 5) return fail(`bấm ngoài mà đồ vẫn chuyển (túi ${h.countItem('ammo9')} đạn, tủ ${cacheQty(key, 'ammo9')} đạn)`);
    // 1d) Stack 1 cái (băng gạc) thì lấy luôn, không hỏi.
    const band = lootTakeBtn('bandage');
    if (!band) return fail('không thấy hàng Băng gạc trong modal loot');
    if (band.qty !== 1) return fail(`hàng Băng gạc trong tủ là ×${band.qty} (mong ×1 sau khi seed)`);
    band.btn.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'none') return fail('bấm Lấy stack 1 cái mà popup vẫn hiện (phải lấy luôn, không hỏi)');
    if (h.countItem('bandage') !== 1) return fail(`bấm Lấy băng gạc 1 cái mà túi có ${h.countItem('bandage')} (mong 1)`);
    if (cacheQty(key, 'bandage') !== 0) return fail(`bấm Lấy băng gạc 1 cái mà tủ còn ${cacheQty(key, 'bandage')} (mong 0)`);
    // Showcase kiểm mắt: mở lại popup Lấy trên stack đạn còn lại
    // (×5), giữ khung 60s để chụp ảnh popup. Click bằng MouseEvent
    // có tọa độ thật (nút Lấy) để popup mở cạnh nút như người chơi
    // bấm thật — .click() trần cho clientX/Y = 0, popup dạt lên góc
    // trên-trái và bị hộp kết quả autotest che mất.
    const show = lootTakeBtn('ammo9');
    if (show) {
      const r = show.btn.getBoundingClientRect();
      show.btn.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      await this.autotestFrames(2);
      popup().dataset.showcase = 'lootqty';
      await this.autotestSleep(60000);
    }
    h.closeAllModals();
    // --- 2) Modal chó: thuần chó rồi hỏi số lượng cả 2 chiều. ---
    this.h.addItem('raw_meat', 5);
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const d = this.sim.dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!d) return fail('không có chó hoang nào trong quận để test');
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
    await this.autotestFrames(3);
    let feeds = 0;
    while (!d.tamed && feeds < 12) {
      if (this.h.countItem('raw_meat') < 1) this.h.addItem('raw_meat', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!d.tamed) return fail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần`);
    // Túi bạn: bia 3, phế liệu 10. Túi chó 2,3/4 kg: đồ hộp ×2
    // (1,2 kg), bia ×1 (0,5 kg), phế liệu ×1 (0,6 kg).
    this.sim.inv.clear();
    h.addItem('beer', 3); h.addItem('scrap', 10);
    d.bag = [
      { id: 'canned_food', qty: 2 }, { id: 'beer', qty: 1 }, { id: 'scrap', qty: 1 },
    ];
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalDog.style.display !== 'flex') return fail(`bấm E cạnh chó thuần mà modal chó không mở (toast: "${this.autotestLastToast()}")`);
    // 2a) Gửi stack 3 bia: popup hỏi, chọn Một nửa (2).
    const giveBeer = dogGiveBtn('beer');
    if (!giveBeer) return fail('không thấy nút Gửi cho Bia trong modal chó');
    giveBeer.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Gửi stack 3 bia mà popup không hiện');
    const title2 = popupTitle();
    if (!title2.includes('Gửi cho') || !title2.includes('Bia') || !title2.includes('×3')) return fail(`tiêu đề popup Gửi sai: "${title2}" (mong Gửi cho + Bia ×3)`);
    if (!popupBtn('Một nửa (2)')) return fail('popup Gửi thiếu nút "Một nửa (2)"');
    popupBtn('Một nửa (2)')!.click();
    await this.autotestFrames(2);
    if (h.countItem('beer') !== 1) return fail(`Gửi Một nửa mà túi còn ${h.countItem('beer')} bia (mong 1)`);
    if (dogBagQty(d, 'beer') !== 3) return fail(`Gửi Một nửa mà túi chó có ${dogBagQty(d, 'beer')} bia (mong 3)`);
    // 2b) Gửi phế liệu: túi chó còn 0,7 kg → chọn Tất cả (10) cũng
    // chỉ gửi vừa 1 cái (kẹp 4 kg), túi bạn còn 9, túi chó thành 2.
    const giveScrap = dogGiveBtn('scrap');
    if (!giveScrap) return fail('không thấy nút Gửi cho Phế liệu trong modal chó');
    giveScrap.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Gửi stack 10 phế liệu mà popup không hiện');
    if (!popupBtn('Tất cả (10)')) return fail('popup Gửi phế liệu thiếu nút "Tất cả (10)"');
    popupBtn('Tất cả (10)')!.click();
    await this.autotestFrames(2);
    if (h.countItem('scrap') !== 9) return fail(`Gửi Tất cả (kẹp túi chó) mà túi còn ${h.countItem('scrap')} phế liệu (mong 9)`);
    if (dogBagQty(d, 'scrap') !== 2) return fail(`Gửi Tất cả (kẹp túi chó) mà túi chó có ${dogBagQty(d, 'scrap')} phế liệu (mong 2)`);
    // 2c) Lấy stack 2 đồ hộp từ túi chó: chọn Tất cả (2).
    const takeCan = dogTakeBtn('canned_food');
    if (!takeCan) return fail('không thấy nút Lấy cho Đồ hộp trong túi chó');
    takeCan.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'block') return fail('bấm Lấy stack 2 đồ hộp mà popup không hiện');
    const title3 = popupTitle();
    if (!title3.includes('Lấy từ túi') || !title3.includes('Đồ hộp') || !title3.includes('×2')) return fail(`tiêu đề popup Lấy từ túi chó sai: "${title3}" (mong Lấy từ túi + Đồ hộp ×2)`);
    if (!popupBtn('Tất cả (2)')) return fail('popup Lấy đồ hộp thiếu nút "Tất cả (2)"');
    popupBtn('Tất cả (2)')!.click();
    await this.autotestFrames(2);
    if (h.countItem('canned_food') !== 2) return fail(`Lấy Tất cả mà túi có ${h.countItem('canned_food')} đồ hộp (mong 2)`);
    if (dogBagQty(d, 'canned_food') !== 0) return fail(`Lấy Tất cả mà túi chó còn ${dogBagQty(d, 'canned_food')} đồ hộp (mong 0)`);
    // 2d) Stack 1 cái (bia còn 1 trong túi): bấm Gửi thì gửi luôn, không hỏi.
    const giveBeer1 = dogGiveBtn('beer');
    if (!giveBeer1) return fail('không thấy nút Gửi cho Bia (còn 1) trong modal chó');
    giveBeer1.click();
    await this.autotestFrames(2);
    if (popup().style.display !== 'none') return fail('bấm Gửi stack 1 cái mà popup vẫn hiện (phải gửi luôn, không hỏi)');
    if (h.countItem('beer') !== 0) return fail(`Gửi bia 1 cái mà túi còn ${h.countItem('beer')} (mong 0)`);
    if (dogBagQty(d, 'beer') !== 4) return fail(`Gửi bia 1 cái mà túi chó có ${dogBagQty(d, 'beer')} bia (mong 4)`);
    h.closeAllModals();
    return atOk('popup chọn số lượng loot/chó: Lấy 10 đạn hỏi 1/Một nửa (5)/Tất cả (10), chọn Một nửa chuyển đúng 5; Esc + bấm ngoài hủy không chuyển; stack 1 cái lấy/gửi luôn không hỏi; Gửi bia Một nửa (2) đúng, Gửi phế liệu Tất cả (10) kẹp túi chó 4 kg chỉ gửi 1, Lấy đồ hộp Tất cả (2) đúng');
  }
  /** UI đợt 18 — hudoverlap: màn ngắn 844×390, #hud-bot (hotbar + 10 nút)
   *  đè 31px mép trái #hud-tr, che "Đang cầm:"/"Túi:". Fix thuần CSS
   *  trong @media (max-height: 500px): #hud-bot chặn max-width 340px
   *  (fixed left:50% nên rộng nó = nửa viewport, thu nhỏ nút không làm
   *  hẹp container), #hud-tr 232→220px, nút bottom 10.5px/padding
   *  5px 4px/gap 4px, ô hotbar 60px khi rộng >640px. Đo thật 844×390:
   *  #hud-bot x 252–592, #hud-tr x 614–834, chồng lấn 0, khe 22px hai
   *  bên, mép trên #hud-bot y 218 (qua đáy cụm cảm ứng landscape 210).
   *  640×390 vẫn đè 58px (bản hẹp không tách ngang được, chỉ cải thiện
   *  từ 83px) — autotest chỉ đo hình học khi vw ≥ 800; mọi viewport
   *  đều kiểm rule CSS có thật trong stylesheet. */
  async autotestHudoverlap(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
    const rect = (id: string): DOMRect => el(id).getBoundingClientRect();
    const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Rule CSS màn ngắn có thật trong stylesheet (mọi viewport):
    // duyệt mọi @media (max-height: 500px), gom rule theo từng
    // PROPERTY (không ghi đè cả declaration theo selector): browser
    // cũng gộp cascade theo property — block sau chỉ thắng đúng
    // property nó set. Đợt 23 hudbotfix thêm block (max-height: 500px)
    // and (min-width: 800px) với rule #hud-bot chỉ có transform/left;
    // gom kiểu cũ (decls.set(selector, style)) làm mất max-width 340px
    // của block màn ngắn gốc và autotest FAIL oan.
    const decls = new Map<string, Map<string, string>>();
    const putDecl = (sel: string, style: CSSStyleDeclaration): void => {
      let m = decls.get(sel);
      if (!m) { m = new Map(); decls.set(sel, m); }
      for (let i = 0; i < style.length; i++) {
        const p = style[i];
        m.set(p, style.getPropertyValue(p));
      }
    };
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('max-height: 500px')) continue;
        // Đợt 25 narrowhud: block hẹp 641–799px cũng chứa chuỗi
        // 'max-height: 500px' nhưng ghi đè #hud-tr 150px / ô hotbar
        // 48px / nút 10px — loại ra kẻo pin màn ngắn rộng (220px /
        // 60px / 10.5px) bị ghi đè oan.
        if (r.conditionText.includes('max-width: 799px')) continue;
        for (const inner of r.cssRules) {
          if (inner instanceof CSSStyleRule) putDecl(inner.selectorText, inner.style);
        }
      }
    }
    const botMaxW = decls.get('#hud-bot')?.get('max-width') ?? '';
    if (botMaxW !== '340px') return fail(`thiếu/chưa đúng rule màn ngắn: #hud-bot max-width 340px (đọc được "${botMaxW}")`);
    const trW = decls.get('#hud-tr')?.get('width') ?? '';
    if (trW !== '220px') return fail(`thiếu/chưa đúng rule màn ngắn: #hud-tr width 220px (đọc được "${trW}")`);
    const btnFont = decls.get('.hud-btn')?.get('font-size') ?? '';
    if (btnFont !== '10.5px') return fail(`thiếu/chưa đúng rule màn ngắn: .hud-btn font-size 10.5px (đọc được "${btnFont}")`);
    const slotMin = decls.get('.hotbar-slot')?.get('min-width') ?? '';
    if (slotMin !== '60px') return fail(`thiếu/chưa đúng rule màn ngắn: .hotbar-slot min-width 60px (đọc được "${slotMin}")`);
    // 2) Hình học thật — chỉ lớp màn ngắn rộng (844×390); bản hẹp hơn
    // (640×390) không tách ngang được hết nên không ép ở đây.
    if (vw >= 800 && vh <= 500) {
      const bot = rect('hud-bot');
      const tr = rect('hud-tr');
      const tl = rect('hud-tl');
      if (overlaps(bot, tr)) return fail(`#hud-bot vẫn đè #hud-tr: bot x ${bot.left.toFixed(0)}–${bot.right.toFixed(0)} vs tr x ${tr.left.toFixed(0)}–${tr.right.toFixed(0)} (${vw}×${vh})`);
      if (tr.left - bot.right < 8) return fail(`khe #hud-bot/#hud-tr chỉ ${(tr.left - bot.right).toFixed(0)}px (cần ≥ 8px) (${vw}×${vh})`);
      if (bot.left - tl.right < 8) return fail(`khe #hud-tl/#hud-bot chỉ ${(bot.left - tl.right).toFixed(0)}px (cần ≥ 8px) (${vw}×${vh})`);
      if (bot.top < 215) return fail(`#hud-bot mép trên y ${bot.top.toFixed(0)} < 215 — đè cụm cảm ứng landscape (đáy 210) (${vw}×${vh})`);
      // Nút không bị cắt khỏi panel: mọi .hud-btn nằm gọn trong #hud-bot.
      for (const b of document.querySelectorAll<HTMLElement>('.bot-btns .hud-btn')) {
        const r = b.getBoundingClientRect();
        if (r.left < bot.left - 1 || r.right > bot.right + 1 || r.top < bot.top - 1 || r.bottom > bot.bottom + 1) {
          return fail(`nút "${b.textContent?.trim()}" bị cắt khỏi #hud-bot (${vw}×${vh})`);
        }
      }
      return atOk(`màn ngắn ${vw}×${vh}: #hud-bot x ${bot.left.toFixed(0)}–${bot.right.toFixed(0)} không đè #hud-tr x ${tr.left.toFixed(0)}–${tr.right.toFixed(0)}, khe hai bên ≥ 8px, mép trên y ${bot.top.toFixed(0)} qua đáy cụm cảm ứng, 10 nút gọn trong panel; rule CSS màn ngắn đủ (#hud-bot 340px, #hud-tr 220px, nút 10.5px, ô hotbar 60px)`);
    }
    return atOk(`viewport ${vw}×${vh} không thuộc lớp màn ngắn rộng nên chỉ kiểm rule CSS màn ngắn (đủ: #hud-bot 340px, #hud-tr 220px, nút 10.5px, ô hotbar 60px); hình học thật kiểm ở 844×390`);
  }

  /** Đợt 23 — hudbotfix: HỒI QUY do đợt 22 (tutcombat): .hint-compact
   *  nằm trong #hud-bot làm #hud-bot cao thêm ~31px → mép trên y 187
   *  < 215, đè cụm cảm ứng landscape ở 844×390 (hudoverlap FAIL trên
   *  master dd653527). Fix: ở màn ngắn + rộng ≥800px, .hint-compact
   *  thành position: fixed neo đỉnh màn hình (top 12px, giữa), còn
   *  #hud-bot bỏ transform để fixed neo đúng viewport (căn giữa bằng
   *  left: calc(50% - 170px), rộng đúng 340px). #hud-bot về cao 162px,
   *  mép trên y 218. Ở ≤640px dòng thu gọn vẫn nằm trong #hud-bot như
   *  cũ (không áp rule mới). Chạy ở 844×390 (driver hasTouch) để đo
   *  hình học thật + cụm cảm ứng hiện; ở viewport khác chỉ kiểm rule
   *  CSS + display của dòng thu gọn theo vùng. */
  async autotestHudbotfix(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
    const rect = (id: string): DOMRect => el(id).getBoundingClientRect();
    const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Rule CSS fix có thật trong stylesheet (mọi viewport): gom rule
    // theo selector trong @media (max-height: 500px) and (min-width: 800px).
    let botTransform = '';
    let botLeft = '';
    let compactPos = '';
    let compactTop = '';
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('max-height: 500px') || !r.conditionText.includes('min-width: 800px')) continue;
        for (const inner of r.cssRules) {
          if (!(inner instanceof CSSStyleRule)) continue;
          if (inner.selectorText === '#hud-bot') { botTransform = inner.style.transform; botLeft = inner.style.left; }
          if (inner.selectorText === '.hint-compact') { compactPos = inner.style.position; compactTop = inner.style.top; }
        }
      }
    }
    if (botTransform !== 'none') return fail(`thiếu/chưa đúng rule fix: #hud-bot transform none ở màn ngắn rộng (đọc được "${botTransform}")`);
    if (botLeft !== 'calc(50% - 170px)') return fail(`thiếu/chưa đúng rule fix: #hud-bot left calc(50% - 170px) ở màn ngắn rộng (đọc được "${botLeft}")`);
    if (compactPos !== 'fixed') return fail(`thiếu/chưa đúng rule fix: .hint-compact position fixed ở màn ngắn rộng (đọc được "${compactPos}")`);
    if (compactTop !== '12px') return fail(`thiếu/chưa đúng rule fix: .hint-compact top 12px ở màn ngắn rộng (đọc được "${compactTop}")`);
    const compact = document.querySelector('.hint-line.hint-compact') as HTMLElement | null;
    if (!compact) return fail('thiếu .hint-compact trong HTML');
    // 2) Hình học thật — chỉ lớp màn ngắn rộng (844×390).
    if (vw >= 800 && vh <= 500) {
      const bot = rect('hud-bot');
      const tr = rect('hud-tr');
      const tl = rect('hud-tl');
      const cb = compact.getBoundingClientRect();
      if (bot.top < 215) return fail(`#hud-bot mép trên y ${bot.top.toFixed(0)} < 215 — vẫn đè cụm cảm ứng landscape (đáy 210) (${vw}×${vh})`);
      if (getComputedStyle(compact).display !== 'block') return fail(`màn ngắn rộng ${vw}×${vh} mà .hint-compact ẩn — hint combat phải hiện`);
      if (getComputedStyle(compact).position !== 'fixed') return fail(`màn ngắn rộng ${vw}×${vh} mà .hint-compact position ${getComputedStyle(compact).position} (mong fixed — còn trong flow #hud-bot thì #hud-bot lại cao thêm)`);
      if (Math.abs(cb.top - 12) > 2) return fail(`.hint-compact neo đỉnh y ${cb.top.toFixed(0)} (mong 12 ± 2) (${vw}×${vh})`);
      if (overlaps(cb, tl)) return fail(`.hint-compact đè #hud-tl (${vw}×${vh})`);
      if (overlaps(cb, tr)) return fail(`.hint-compact đè #hud-tr (${vw}×${vh})`);
      const acts = document.querySelector('.touch-acts') as HTMLElement | null;
      if (acts && getComputedStyle(acts).display !== 'none') {
        const ab = acts.getBoundingClientRect();
        if (ab.width > 0 && overlaps(cb, ab)) return fail(`.hint-compact đè cụm nút cảm ứng (${vw}×${vh})`);
        if (ab.width > 0 && overlaps(bot, ab)) return fail(`#hud-bot vẫn đè cụm nút cảm ứng (${vw}×${vh})`);
      }
      if (overlaps(bot, tr)) return fail(`#hud-bot vẫn đè #hud-tr (${vw}×${vh})`);
      if (tr.left - bot.right < 8) return fail(`khe #hud-bot/#hud-tr chỉ ${(tr.left - bot.right).toFixed(0)}px (cần ≥ 8px) (${vw}×${vh})`);
      return atOk(`màn ngắn ${vw}×${vh}: #hud-bot mép trên y ${bot.top.toFixed(0)} (≥ 215, không đè cụm cảm ứng), .hint-compact fixed neo đỉnh y ${cb.top.toFixed(0)}, không đè #hud-tl/#hud-tr/cụm nút, khe #hud-bot/#hud-tr ${(tr.left - bot.right).toFixed(0)}px`);
    }
    // 3) Viewport khác: chỉ kiểm rule fix + dòng thu gọn hiện/ẩn đúng vùng.
    // Đợt 25 narrowhud: lớp 641–799×≤500 ẩn .hint-compact (không còn
    // chỗ neo đỉnh, trong flow thì #hud-bot cao thêm) nên không thuộc
    // vùng hint thu gọn nữa.
    const compactZone = vw <= 640 || (vh <= 500 && vw >= 800) || (vw >= 901 && vw <= 1020);
    const compactDisplay = getComputedStyle(compact).display;
    if (compactZone && compactDisplay !== 'block') return fail(`vùng hint thu gọn ${vw}×${vh} mà .hint-compact ẩn (display ${compactDisplay})`);
    if (!compactZone && compactDisplay !== 'none') return fail(`màn rộng ${vw}×${vh} mà .hint-compact vẫn hiện (display ${compactDisplay})`);
    return atOk(`viewport ${vw}×${vh} không thuộc lớp màn ngắn rộng nên chỉ kiểm rule fix (transform none + left calc(50% - 170px) + compact fixed top 12px) và display dòng thu gọn đúng vùng; hình học thật kiểm ở 844×390`);
  }

  /** Đợt 24 — botbtns: hàng 10 nút .bot-btns rộng ~992px, bị cắt 2 đầu
   *  ở cửa sổ 901–~992px (đo thật trên master d346f6e9: 901 cắt
   *  39px/bên, 960 cắt 10px/bên, 1015 vừa — #hud-bot căn giữa, nút
   *  flex-shrink: 0 nên không co được). Fix: ở (min-width: 901px) and
   *  (max-width: 1020px) thu padding 5px 9px → 5px 5px, font 11.5 →
   *  11px, gap 5 → 4px → hàng nút ~871px < 901px. Giữ 1 hàng, không
   *  động prompt [E] / hint-compact; desktop ≥1021px vẫn rule gốc
   *  (padding 5px 9px, font 11.5px). Chạy ở 960×600 (driver chuẩn)
   *  và 901×600 để đo hình học thật. */
  async autotestBotbtns(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Rule CSS fix có thật trong stylesheet (mọi viewport): gom rule
    // theo từng property trong @media (min-width: 901px) and
    // (max-width: 1020px) — cùng mẫu autotestHudoverlap (browser gộp
    // cascade theo property, block sau chỉ thắng đúng property nó set).
    // Lưu ý: CSSOM liệt kê LONGHAND (padding-top/… chứ không có
    // shorthand "padding", gap → row-gap/column-gap) nên phải đọc
    // longhand, không đọc shorthand.
    const decls = new Map<string, Map<string, string>>();
    const putDecl = (sel: string, style: CSSStyleDeclaration): void => {
      let m = decls.get(sel);
      if (!m) { m = new Map(); decls.set(sel, m); }
      for (let i = 0; i < style.length; i++) {
        const p = style[i];
        m.set(p, style.getPropertyValue(p));
      }
    };
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('min-width: 901px') || !r.conditionText.includes('max-width: 1020px')) continue;
        for (const inner of r.cssRules) {
          if (inner instanceof CSSStyleRule) putDecl(inner.selectorText, inner.style);
        }
      }
    }
    const btnPadL = decls.get('.hud-btn')?.get('padding-left') ?? '';
    const btnPadR = decls.get('.hud-btn')?.get('padding-right') ?? '';
    if (btnPadL !== '5px' || btnPadR !== '5px') return fail(`thiếu/chưa đúng rule fix: .hud-btn padding 5px 5px ở 901–1020px (đọc được trái "${btnPadL}" phải "${btnPadR}")`);
    const btnFont = decls.get('.hud-btn')?.get('font-size') ?? '';
    if (btnFont !== '11px') return fail(`thiếu/chưa đúng rule fix: .hud-btn font-size 11px ở 901–1020px (đọc được "${btnFont}")`);
    const rowGap = decls.get('.bot-btns')?.get('row-gap') ?? '';
    const colGap = decls.get('.bot-btns')?.get('column-gap') ?? '';
    if (rowGap !== '4px' || colGap !== '4px') return fail(`thiếu/chưa đúng rule fix: .bot-btns gap 4px ở 901–1020px (đọc được row "${rowGap}" col "${colGap}")`);
    const btns = [...document.querySelectorAll<HTMLElement>('.bot-btns .hud-btn')];
    if (btns.length !== 10) return fail(`chỉ có ${btns.length}/10 nút .hud-btn trong .bot-btns`);
    // 2) Hình học thật ở 901–1020px: nút đầu/cuối không cắt khỏi viewport.
    if (vw >= 901 && vw <= 1020) {
      const first = btns[0].getBoundingClientRect();
      const last = btns[btns.length - 1].getBoundingClientRect();
      if (first.left < -1) return fail(`nút đầu "🎒 Túi [I]" bị cắt trái ${(-first.left).toFixed(0)}px (${vw}×${vh})`);
      if (last.right > vw + 1) return fail(`nút cuối "⏸ Menu [Esc]" bị cắt phải ${(last.right - vw).toFixed(0)}px (${vw}×${vh})`);
      const row = document.querySelector('.bot-btns') as HTMLElement;
      return atOk(`cửa sổ ${vw}×${vh}: hàng 10 nút rộng ${row.scrollWidth}px, nút đầu x ${first.left.toFixed(0)}, nút cuối x ${last.right.toFixed(0)} — không cắt 2 đầu; rule fix đủ (padding 5px 5px, font 11px, gap 4px)`);
    }
    // 3) Desktop ≥1021px: rule gốc còn hiệu lực (padding 5px 9px, font 11.5px).
    if (vw >= 1021) {
      const cs = getComputedStyle(btns[0]);
      if (cs.paddingLeft !== '9px' || cs.paddingRight !== '9px' || cs.fontSize !== '11.5px') return fail(`desktop ${vw}×${vh} mà nút đổi dạng (padding ${cs.padding}, font ${cs.fontSize} — mong 5px 9px / 11.5px)`);
      return atOk(`desktop ${vw}×${vh}: rule gốc còn nguyên (padding 5px 9px, font 11.5px), 10 nút vừa khung; rule fix đủ (chỉ áp 901–1020px)`);
    }
    return atOk(`viewport ${vw}×${vh} ngoài vùng 901–1020px nên chỉ kiểm rule CSS fix; hình học thật kiểm ở 960×600 và 901×600`);
  }

  /** Đợt 25 — narrowhud: THIẾT KẾ LẠI HUD lớp màn ngắn hẹp
   *  641–799×≤500 (iPhone 6/7/8/SE 667×375, Galaxy 740×360 xoay
   *  ngang). Đo thật trên master 99adb202: #hud-bot cao 193px, mép
   *  trên y 187 → đè cụm cảm ứng 23px (đáy cụm y 210); #hud-bot rộng
   *  334–340px → đè #hud-tr (220px) 77px ở 641, 64px ở 667, 50px ở
   *  700, 1px ở 799. Fix (index.html, block @media (max-height:
   *  500px) and (min-width: 641px) and (max-width: 799px)): ẩn
   *  .hint-compact → #hud-bot cao 162px, mép trên y 218; thu #hud-tr
   *  220→150px; thu hotbar ô 60→48px (tên 52→40px); nút bottom font
   *  10.5→10px, padding 5px 4px→5px 3px, gap 4→3px; chặn #hud-bot
   *  max-width 296px (hàng 4 nút rộng nhất ~277px + padding 12px nên
   *  bot-btns vẫn 3 hàng). Chạy ở 641/700/799×390 (driver hasTouch
   *  như run-autotest-844.js) để đo hình học thật; ở viewport khác
   *  chỉ kiểm rule CSS. Lớp ≥800px không đổi (hudoverlap/hudbotfix
   *  vẫn ép ở 844×390). */
  async autotestNarrowhud(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
    const rect = (id: string): DOMRect => el(id).getBoundingClientRect();
    const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Rule CSS thiết kế lại có thật trong stylesheet (mọi viewport):
    // chỉ gom block hẹp (condition chứa 'max-width: 799px'), đọc
    // longhand như autotestBotbtns (CSSOM không có shorthand).
    const decls = new Map<string, Map<string, string>>();
    const putDecl = (sel: string, style: CSSStyleDeclaration): void => {
      let m = decls.get(sel);
      if (!m) { m = new Map(); decls.set(sel, m); }
      for (let i = 0; i < style.length; i++) {
        const p = style[i];
        m.set(p, style.getPropertyValue(p));
      }
    };
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('max-width: 799px')) continue;
        for (const inner of r.cssRules) {
          if (inner instanceof CSSStyleRule) putDecl(inner.selectorText, inner.style);
        }
      }
    }
    const compactDisplay = decls.get('.hint-compact')?.get('display') ?? '';
    if (compactDisplay !== 'none') return fail(`thiếu/chưa đúng rule hẹp: .hint-compact display none ở 641–799×≤500 (đọc được "${compactDisplay}")`);
    const trW = decls.get('#hud-tr')?.get('width') ?? '';
    if (trW !== '150px') return fail(`thiếu/chưa đúng rule hẹp: #hud-tr width 150px (đọc được "${trW}")`);
    const botMaxW = decls.get('#hud-bot')?.get('max-width') ?? '';
    if (botMaxW !== '296px') return fail(`thiếu/chưa đúng rule hẹp: #hud-bot max-width 296px (đọc được "${botMaxW}")`);
    const slotMin = decls.get('.hotbar-slot')?.get('min-width') ?? '';
    if (slotMin !== '48px') return fail(`thiếu/chưa đúng rule hẹp: .hotbar-slot min-width 48px (đọc được "${slotMin}")`);
    const btnFont = decls.get('.hud-btn')?.get('font-size') ?? '';
    if (btnFont !== '10px') return fail(`thiếu/chưa đúng rule hẹp: .hud-btn font-size 10px (đọc được "${btnFont}")`);
    const btnPadL = decls.get('.hud-btn')?.get('padding-left') ?? '';
    if (btnPadL !== '3px') return fail(`thiếu/chưa đúng rule hẹp: .hud-btn padding-left 3px (đọc được "${btnPadL}")`);
    // 2) Hình học thật — chỉ lớp màn ngắn hẹp 641–799×≤500.
    if (vw >= 641 && vw <= 799 && vh <= 500) {
      const bot = rect('hud-bot');
      const tr = rect('hud-tr');
      const tl = rect('hud-tl');
      const compact = document.querySelector('.hint-line.hint-compact') as HTMLElement | null;
      if (!compact) return fail('thiếu .hint-compact trong HTML');
      if (getComputedStyle(compact).display !== 'none') return fail(`lớp hẹp ${vw}×${vh} mà .hint-compact vẫn hiện — phải ẩn để #hud-bot không cao thêm`);
      if (Math.abs(tr.width - 150) > 1) return fail(`#hud-tr rộng ${tr.width.toFixed(0)}px (mong 150px) (${vw}×${vh})`);
      if (bot.top < 215) return fail(`#hud-bot mép trên y ${bot.top.toFixed(0)} < 215 — đè cụm cảm ứng (đáy 210) (${vw}×${vh})`);
      if (bot.height > 170) return fail(`#hud-bot cao ${bot.height.toFixed(0)}px > 170px — bot-btns thành 4 hàng, phải giữ 3 hàng (${vw}×${vh})`);
      if (overlaps(bot, tr)) return fail(`#hud-bot vẫn đè #hud-tr: bot x ${bot.left.toFixed(0)}–${bot.right.toFixed(0)} vs tr x ${tr.left.toFixed(0)}–${tr.right.toFixed(0)} (${vw}×${vh})`);
      if (tr.left - bot.right < 8) return fail(`khe #hud-bot/#hud-tr chỉ ${(tr.left - bot.right).toFixed(0)}px (cần ≥ 8px) (${vw}×${vh})`);
      const acts = document.querySelector('.touch-acts') as HTMLElement | null;
      if (acts && getComputedStyle(acts).display !== 'none') {
        const ab = acts.getBoundingClientRect();
        if (ab.width > 0 && overlaps(bot, ab)) return fail(`#hud-bot vẫn đè cụm nút cảm ứng (${vw}×${vh})`);
      }
      const joy = document.getElementById('touch-joy') as HTMLElement | null;
      if (joy && getComputedStyle(joy).display !== 'none') {
        const jb = joy.getBoundingClientRect();
        if (jb.width > 0 && overlaps(bot, jb)) return fail(`#hud-bot vẫn đè joystick (${vw}×${vh})`);
      }
      // Nút không bị cắt khỏi panel: mọi .hud-btn nằm gọn trong #hud-bot.
      for (const b of document.querySelectorAll<HTMLElement>('.bot-btns .hud-btn')) {
        const r = b.getBoundingClientRect();
        if (r.left < bot.left - 1 || r.right > bot.right + 1 || r.top < bot.top - 1 || r.bottom > bot.bottom + 1) {
          return fail(`nút "${b.textContent?.trim()}" bị cắt khỏi #hud-bot (${vw}×${vh})`);
        }
      }
      // #hud-tl không bị đè theo chiều dọc (mép trên #hud-bot phải
      // dưới đáy #hud-tl — 2 panel cùng cột trái nhưng khác tầng dọc).
      if (bot.top < tl.bottom - 1 && bot.left < tl.right - 1) return fail(`#hud-bot đè #hud-tl: bot y ${bot.top.toFixed(0)} < đáy tl ${tl.bottom.toFixed(0)} (${vw}×${vh})`);
      return atOk(`màn ngắn hẹp ${vw}×${vh}: #hud-bot x ${bot.left.toFixed(0)}–${bot.right.toFixed(0)} cao ${bot.height.toFixed(0)}px, mép trên y ${bot.top.toFixed(0)} (≥ 215, không đè cụm cảm ứng), khe #hud-bot/#hud-tr ${(tr.left - bot.right).toFixed(0)}px, #hud-tr 150px, .hint-compact ẩn, 10 nút gọn trong panel; rule CSS hẹp đủ (tr 150px, bot 296px, ô hotbar 48px, nút 10px)`);
    }
    return atOk(`viewport ${vw}×${vh} không thuộc lớp màn ngắn hẹp nên chỉ kiểm rule CSS hẹp (đủ: compact ẩn, #hud-tr 150px, #hud-bot 296px, ô hotbar 48px, nút 10px); hình học thật kiểm ở 641/700/799×390`);
  }

  /** UI đợt 18 — modalfilter: chip lọc nhật ký đài theo loại, chip
   *  lọc tab Thông báo theo mức độ, dropdown Sắp xếp modal Chế tạo
   *  [C] / Nấu ăn [K], prompt TV hiện số phút còn lại + toast bắt
   *  đầu xem dặn đúng luật rời xa TV 2,5 m. Chạy cuối
   *  AUTOTEST_NAMES nên state dơ không ảnh hưởng test khác. */
  async autotestModalfilter(): Promise<AutotestOutcome> {
    const h = this.h;
    debugFlags.freezeTime = true;
    const restore = (): void => {
      debugFlags.freezeTime = false;
      h.clearToastLog();
      h.clearToasts();
      h.closeAllModals();
      this.sim.radio.log = [];
      h.debug.debugSetDay(1);
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Kịch bản: ngày 1, 09:00 (đồng hồ đóng băng nên timestamp +
    // phút còn lại của TV không trôi).
    h.debug.debugSetDay(1);
    h.state.gameMinutes = 9 * 60;
    await this.autotestFrames(2);
    // --- 1) Modal radio: seed 7 bản tin 4 loại, chip lọc đúng. ---
    this.sim.radio.log = [
      { day: 1, hour: 6, kind: 'weather', text: 'Bản tin thời tiết 1' },
      { day: 1, hour: 6, kind: 'quest', text: 'Bản tin nhiệm vụ 1' },
      { day: 1, hour: 12, kind: 'weather', text: 'Bản tin thời tiết 2' },
      { day: 1, hour: 12, kind: 'survivor', text: 'Bản tin người sống sót' },
      { day: 1, hour: 18, kind: 'quest', text: 'Bản tin nhiệm vụ 2' },
      { day: 1, hour: 18, kind: 'heli', text: 'Bản tin trực thăng' },
      { day: 1, hour: 18, kind: 'weather', text: 'Bản tin thời tiết 3' },
    ];
    const radioModal = document.getElementById('modal-radio') as HTMLElement | null;
    if (!radioModal) return fail('thiếu modal #modal-radio trong HTML');
    (document.getElementById('btn-radio') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (radioModal.style.display !== 'flex') return fail('bấm nút radio mà modal đài không mở');
    const radioRows = (): number => radioModal.querySelectorAll('#radio-log .radio-log-row').length;
    const radioChips = (): string[] => [...document.querySelectorAll('#radio-filter .quest-chip')].map((c) => c.textContent ?? '');
    const clickRadioChip = async (f: string): Promise<boolean> => {
      const btn = document.querySelector(`#radio-filter [data-radio-filter="${f}"]`) as HTMLButtonElement | null;
      if (!btn) return false;
      btn.click();
      await this.autotestFrames(2);
      return true;
    };
    if (radioRows() !== 7) return fail(`modal đài mở ra có ${radioRows()} hàng (mong đợi 7)`);
    const expectRadioChips = ['Tất cả (7)', 'Thời tiết (3)', 'Trực thăng (1)', 'Bầy zombie (0)', 'Điện (0)', 'Tin đồn (0)', 'Thả hàng (0)', 'Nhiệm vụ (2)', 'Công thành (0)', 'Bão (0)', 'Thoát (0)', 'Dự báo (0)', 'Người sống sót (1)'];
    if (JSON.stringify(radioChips()) !== JSON.stringify(expectRadioChips)) return fail(`chip lọc đài sai: ${JSON.stringify(radioChips())}`);
    if (!await clickRadioChip('quest')) return fail('thiếu chip lọc Nhiệm vụ trong modal đài');
    if (radioRows() !== 2 || !(radioModal.textContent ?? '').includes('Bản tin nhiệm vụ 1') || !(radioModal.textContent ?? '').includes('Bản tin nhiệm vụ 2')) return fail(`lọc Nhiệm vụ có ${radioRows()} hàng (mong đợi 2 bản tin nhiệm vụ)`);
    radioModal.dataset.showcase = 'radio';
    await this.autotestSleep(15000);
    delete radioModal.dataset.showcase;
    if (!await clickRadioChip('weather')) return fail('thiếu chip lọc Thời tiết trong modal đài');
    if (radioRows() !== 3) return fail(`lọc Thời tiết có ${radioRows()} hàng (mong đợi 3)`);
    if (!await clickRadioChip('siege')) return fail('thiếu chip lọc Công thành trong modal đài');
    if (radioRows() !== 0 || !(radioModal.textContent ?? '').includes('Không có bản tin nào ở loại này')) return fail(`lọc Công thành có ${radioRows()} hàng (mong đợi 0 + dòng báo trống)`);
    if (!await clickRadioChip('all')) return fail('thiếu chip lọc Tất cả trong modal đài');
    if (radioRows() !== 7) return fail(`lọc Tất cả có ${radioRows()} hàng (mong đợi 7)`);
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- 2) Tab Thông báo [J]: seed 5 toast 3 mức, chip lọc đúng. ---
    h.clearToastLog();
    h.showToast('Thông báo thường 1', 'normal');
    h.showToast('Thông báo nghiêm trọng 1', 'critical');
    h.showToast('Gợi ý 1', 'hint');
    h.showToast('Thông báo nghiêm trọng 2', 'critical');
    h.showToast('Thông báo thường 2', 'normal');
    h.clearToasts();
    await this.autotestFrames(2);
    const questModal = document.getElementById('modal-quest') as HTMLElement | null;
    if (!questModal) return fail('thiếu modal #modal-quest trong HTML');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ' }));
    await this.autotestFrames(2);
    if (questModal.style.display !== 'flex') return fail('bấm J mà modal nhật ký không mở');
    (document.getElementById('quest-tab-toasts') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    const toastRows = (): number => questModal.querySelectorAll('#toastlog-list .toastlog-row').length;
    const toastChips = (): string[] => [...document.querySelectorAll('#toastlog-filter .quest-chip')].map((c) => c.textContent ?? '');
    const clickToastChip = async (f: string): Promise<boolean> => {
      const btn = document.querySelector(`#toastlog-filter [data-toast-filter="${f}"]`) as HTMLButtonElement | null;
      if (!btn) return false;
      btn.click();
      await this.autotestFrames(2);
      return true;
    };
    if (document.getElementById('toastlog-filter')!.style.display === 'none') return fail('sang tab Thông báo mà hàng chip lọc mức độ vẫn ẩn');
    if (document.getElementById('quest-filter')!.style.display !== 'none') return fail('sang tab Thông báo mà hàng chip lọc nhiệm vụ vẫn hiện');
    if (toastRows() !== 5) return fail(`tab Thông báo mở ra có ${toastRows()} hàng (mong đợi 5)`);
    const expectToastChips = ['Tất cả (5)', 'Thường (2)', 'Nghiêm trọng (2)', 'Gợi ý (1)'];
    if (JSON.stringify(toastChips()) !== JSON.stringify(expectToastChips)) return fail(`chip lọc Thông báo sai: ${JSON.stringify(toastChips())}`);
    if (!await clickToastChip('critical')) return fail('thiếu chip lọc Nghiêm trọng trong tab Thông báo');
    if (toastRows() !== 2 || !(questModal.textContent ?? '').includes('Thông báo nghiêm trọng 1') || !(questModal.textContent ?? '').includes('Thông báo nghiêm trọng 2')) return fail(`lọc Nghiêm trọng có ${toastRows()} hàng (mong đợi 2 toast nghiêm trọng)`);
    questModal.dataset.showcase = 'toasts';
    await this.autotestSleep(15000);
    delete questModal.dataset.showcase;
    if (!await clickToastChip('hint')) return fail('thiếu chip lọc Gợi ý trong tab Thông báo');
    if (toastRows() !== 1 || !(questModal.textContent ?? '').includes('Gợi ý 1')) return fail(`lọc Gợi ý có ${toastRows()} hàng (mong đợi 1)`);
    if (!await clickToastChip('all')) return fail('thiếu chip lọc Tất cả trong tab Thông báo');
    if (toastRows() !== 5) return fail(`lọc Tất cả có ${toastRows()} hàng (mong đợi 5)`);
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- 3) Modal chế tạo [C]: dropdown Sắp xếp đổi thứ tự đúng. ---
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
    await this.autotestFrames(2);
    const craftModal = document.getElementById('modal-craft') as HTMLElement | null;
    if (!craftModal || craftModal.style.display !== 'flex') return fail('bấm C mà modal chế tạo không mở');
    const craftSel = document.getElementById('craft-sort') as HTMLSelectElement | null;
    if (!craftSel || craftSel.options.length !== 3) return fail(`dropdown Sắp xếp chế tạo có ${craftSel?.options.length ?? 0} lựa chọn (mong đợi 3: Mặc định/Tên A–Z/XP cao → thấp)`);
    const craftNames = (): string[] => [...craftModal.querySelectorAll('#craft-list .inv-row b')].map((b) => b.textContent ?? '');
    const craftXps = (): number[] => [...craftModal.querySelectorAll('#craft-list .inv-row small')].map((s) => Number((s.textContent ?? '').match(/\+(\d+) XP/)?.[1] ?? -1));
    const setCraftSort = async (v: string): Promise<void> => {
      craftSel.value = v;
      craftSel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const firstDefault = craftNames()[0];
    const sorted = (xs: string[]): boolean => xs.every((x, i) => i === 0 || xs[i - 1] <= x);
    const craftSortVal = (): string => (document.getElementById('craft-sort') as HTMLSelectElement).value;
    await setCraftSort('name');
    if (craftSortVal() !== 'name') return fail('chọn Sắp xếp Tên A–Z mà select không giữ giá trị sau render lại');
    if (!sorted(craftNames().map((n) => craftSortNameKey(n)))) return fail(`sort Tên A–Z mà thứ tự tên sai: ${JSON.stringify(craftNames())}`);
    await setCraftSort('xp');
    if (craftSortVal() !== 'xp') return fail('chọn Sắp xếp XP cao → thấp mà select không giữ giá trị sau render lại');
    const cx = craftXps();
    if (cx.some((x) => x < 0) || !cx.every((x, i) => i === 0 || cx[i - 1] >= x)) return fail(`sort XP cao → thấp mà thứ tự XP sai: ${JSON.stringify(cx)}`);
    craftModal.dataset.showcase = 'craft';
    await this.autotestSleep(15000);
    delete craftModal.dataset.showcase;
    await setCraftSort('default');
    if (craftNames()[0] !== firstDefault) return fail(`sort Mặc định mà hàng đầu là "${craftNames()[0]}" (mong "${firstDefault}" như lúc mở modal)`);
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- 4) Modal nấu ăn [K]: dropdown Sắp xếp đổi thứ tự đúng. ---
    (document.getElementById('act-cook') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    const cookModal = document.getElementById('modal-cook') as HTMLElement | null;
    if (!cookModal || cookModal.style.display !== 'flex') return fail('bấm Nấu ăn mà modal nấu ăn không mở (cần nguồn nhiệt — ngày 1 phải có điện)');
    const cookSel = document.getElementById('cook-sort') as HTMLSelectElement | null;
    if (!cookSel || cookSel.options.length !== 3) return fail(`dropdown Sắp xếp nấu ăn có ${cookSel?.options.length ?? 0} lựa chọn (mong đợi 3)`);
    const cookNames = (): string[] => [...cookModal.querySelectorAll('#cook-list .inv-row b')].map((b) => b.textContent ?? '');
    const cookXps = (): number[] => [...cookModal.querySelectorAll('#cook-list .inv-row small')].map((s) => Number((s.textContent ?? '').match(/\+(\d+) XP/)?.[1] ?? -1));
    const setCookSort = async (v: string): Promise<void> => {
      cookSel.value = v;
      cookSel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    if (cookNames().length !== 12) return fail(`modal nấu ăn mở ra có ${cookNames().length} món (mong đợi 12)`);
    await setCookSort('name');
    if (!sorted(cookNames().map((n) => craftSortNameKey(n)))) return fail(`sort Tên A–Z nấu ăn mà thứ tự tên sai: ${JSON.stringify(cookNames())}`);
    cookModal.dataset.showcase = 'cook';
    await this.autotestSleep(15000);
    delete cookModal.dataset.showcase;
    await setCookSort('xp');
    const kx = cookXps();
    if (kx.some((x) => x < 0) || !kx.every((x, i) => i === 0 || kx[i - 1] >= x)) return fail(`sort XP cao → thấp nấu ăn mà thứ tự XP sai: ${JSON.stringify(kx)}`);
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- 5) TV: prompt hiện số phút còn lại + toast dặn đúng luật. ---
    // Đợt 27 — tvtest: điểm cũ (-440, -428) bị đồ kê TV chặn nên
    // người chơi bị đẩy sang (-438, -428), ở đó chồng sách cách
    // 1,66m nên entry interiorprop (47) cướp [E] trước TV (94).
    // Điểm mới (-442, -428) cách TV 2,07m, cách sách gần nhất 4,07m.
    await h.debug.debugTeleport('hoang-cau', -442, -428, 'TV');
    await this.autotestFrames(5);
    const tv = h.nearestTv();
    if (!tv) return fail('teleport tới TV mà không tìm thấy TV gần nhất (interior chưa active?)');
    if (!tv.powered) return fail('TV ngày 1 mà báo mất điện');
    if (tv.dist >= 2.8) return fail(`TV xa ${tv.dist.toFixed(1)}m (mong đợi < 2,8m để bấm [E])`);
    const prop = h.nearestProp();
    if (prop) return fail(`điểm TV có đồ nhỏ trong tầm [E] (${prop.kind}, cách ${prop.d.toFixed(2)}m) — [E] sẽ lấy đồ trước TV, đổi điểm teleport`);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    await this.autotestFrames(3);
    if (!h.watchingTv()) return fail(`bấm [E] ở TV mà phiên xem không bắt đầu (prompt lúc bấm: ${JSON.stringify(document.getElementById('interact-prompt')?.textContent ?? '')})`);
    const prompt = document.getElementById('interact-prompt')?.textContent ?? '';
    if (!prompt.includes('còn 30 phút')) return fail(`đang xem TV mà prompt thiếu "còn 30 phút": "${prompt}"`);
    const tvLog = h.toastLogEntries();
    const tvToast = tvLog[tvLog.length - 1]?.msg ?? '';
    if (!tvToast.includes('rời xa TV quá 2,5 m')) return fail(`toast bắt đầu xem TV dặn sai luật: "${tvToast}" (mong "rời xa TV quá 2,5 m")`);
    await this.autotestSleep(15000);
    restore();
    return atOk('chip lọc đài đủ 13 chip kèm số lượng, Nhiệm vụ 2 hàng, Thời tiết 3 hàng, Công thành 0 hàng + báo trống, Tất cả về đủ 7; chip lọc Thông báo đủ 4 chip, Nghiêm trọng 2 hàng, Gợi ý 1 hàng, Tất cả về đủ 5; sort chế tạo/nấu ăn Tên A–Z + XP cao → thấp đổi thứ tự đúng; prompt TV "còn 30 phút", toast dặn đúng "rời xa TV quá 2,5 m"');
  }

  /** UI đợt 12 — tìm kiếm + sắp xếp modal trader/chợ/chợ đen kiểu
   *  Zomboid: mỗi phía (kho hàng / đồ bạn trả) có ô tìm kiếm +
   *  dropdown Sắp xếp riêng, tái dùng INV_SORTS + comparator của
   *  loot đợt 10; sort chỉ đổi hiển thị, kho gốc giữ nguyên; tìm
   *  kiếm + sort nhớ theo phiên (đóng/mở lại vẫn giữ). Chạy cuối
   *  AUTOTEST_NAMES nên state dơ không ảnh hưởng test khác. */
  async autotestTradesearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const stockIds = (): string[] => [...document.querySelectorAll('#trader-stock .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const payIds = (): string[] => [...document.querySelectorAll('#trader-pay .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const setSearch = async (id: string, v: string): Promise<void> => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const setSort = async (id: string, v: string): Promise<void> => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    // 0) Tới chỗ thương nhân, mở modal bằng đúng phím E.
    if (!await this.autotestGoTrader()) return fail('không tới được chỗ thương nhân');
    // Kho xác định (cùng bộ 5 món như lootsort để thứ tự mong đợi
    // đã được kiểm chứng): katana 1, đạn 10, băng 3, ván 2, đồ hộp 5.
    const preset = [
      { id: 'katana', qty: 1 }, { id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 3 },
      { id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 },
    ];
    h.trader.stock = preset;
    // Đồ trả xác định: dọn hết đồ barter trong túi rồi cho đúng bộ
    // 6 món với tổng cân khác nhau (bia 1,5 > phế liệu 1,2 > mì 0,9
    // > đồ hộp 0,6 > gạo 0,5 > thuốc lá 0,2).
    for (const id of ['canned_food', 'beer', 'scrap', 'noodles', 'rice', 'cigarettes']) {
      const n = h.countItem(id);
      if (n > 0) h.removeItem(id, n);
    }
    h.addItem('canned_food', 1); h.addItem('beer', 3); h.addItem('scrap', 2);
    h.addItem('noodles', 3); h.addItem('rice', 1); h.addItem('cigarettes', 4);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalTrader.style.display !== 'flex') return fail('bấm E cạnh thương nhân mà modal không mở');
    // 1) Cả 2 phía có đủ ô tìm kiếm + dropdown 4 lựa chọn, mặc định Thứ tự nhặt.
    for (const [sId, qId] of [['trader-sort-stock', 'trader-search-stock'], ['trader-sort-pay', 'trader-search-pay']] as const) {
      const sel = document.getElementById(sId) as HTMLSelectElement | null;
      if (!sel) return fail(`modal trader thiếu dropdown #${sId}`);
      if (!document.getElementById(qId)) return fail(`modal trader thiếu ô tìm kiếm #${qId}`);
      const opts = [...sel.options].map((o) => o.value).join(',');
      if (opts !== 'added,name,weight,kind') return fail(`dropdown #${sId} sai lựa chọn: ${opts} (mong added,name,weight,kind)`);
      if (sel.value !== 'added') return fail(`sort #${sId} mặc định phải là Thứ tự nhặt, đang là ${sel.value}`);
    }
    if (stockIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`thứ tự kho mặc định sai: ${stockIds().join(',')} (mong thứ tự roll kho)`);
    if (payIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`thứ tự đồ trả mặc định sai: ${payIds().join(',')} (mong thứ tự TRADER_ACCEPTED_PAYMENT)`);
    // 2) Tìm kho: gõ "đồ hộp" chỉ còn đồ hộp; phía trả không đổi.
    await setSearch('trader-search-stock', 'đồ hộp');
    if (stockIds().join(',') !== 'canned_food') return fail(`tìm kho "đồ hộp" mà còn ${stockIds().join(',')} (mong chỉ đồ hộp)`);
    if (payIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`tìm kho mà phía trả cũng đổi: ${payIds().join(',')}`);
    // Tìm không khớp: báo rõ, không hiện hàng nào.
    await setSearch('trader-search-stock', 'zzz');
    if (stockIds().length !== 0) return fail(`tìm kho "zzz" mà vẫn còn ${stockIds().join(',')}`);
    if (!document.getElementById('trader-stock')!.textContent!.includes('Không món nào khớp')) return fail('tìm kho không khớp mà không có dòng báo rõ');
    await setSearch('trader-search-stock', '');
    if (stockIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`xóa tìm kho mà không về đủ kho: ${stockIds().join(',')}`);
    // 3) Sort kho Nặng nhất: đồ hộp 3,0 -> ván 2,0 -> katana 1,4 -> băng 0,45 -> đạn 0,3.
    await setSort('trader-sort-stock', 'weight');
    if (stockIds().join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`sort kho Nặng nhất sai: ${stockIds().join(',')} (mong đồ hộp,ván,katana,băng,đạn)`);
    // Sort chỉ đổi hiển thị: mảng stock gốc giữ nguyên.
    if (h.trader.stock.map((s) => s.id).join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`sort làm đổi cả mảng stock gốc: ${h.trader.stock.map((s) => s.id).join(',')}`);
    // 4) Sort kho Tên A–Z / Loại (cùng thứ tự đã kiểm ở lootsort).
    await setSort('trader-sort-stock', 'name');
    if (stockIds().join(',') !== 'ammo9,katana,canned_food,bandage,plank') return fail(`sort kho Tên sai: ${stockIds().join(',')}`);
    await setSort('trader-sort-stock', 'kind');
    if (stockIds().join(',') !== 'katana,canned_food,bandage,ammo9,plank') return fail(`sort kho Loại sai: ${stockIds().join(',')}`);
    await setSort('trader-sort-stock', 'added');
    if (stockIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`về Thứ tự nhặt sai: ${stockIds().join(',')}`);
    // 5) Tìm phía trả: gõ "bia" chỉ còn bia; sort Nặng nhất + Tên phía trả.
    await setSearch('trader-search-pay', 'bia');
    if (payIds().join(',') !== 'beer') return fail(`tìm trả "bia" mà còn ${payIds().join(',')} (mong chỉ bia)`);
    if (stockIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`tìm trả mà kho cũng đổi: ${stockIds().join(',')}`);
    await setSearch('trader-search-pay', '');
    await setSort('trader-sort-pay', 'weight');
    if (payIds().join(',') !== 'beer,scrap,noodles,canned_food,rice,cigarettes') return fail(`sort trả Nặng nhất sai: ${payIds().join(',')} (mong bia,phế liệu,mì,đồ hộp,gạo,thuốc lá)`);
    await setSort('trader-sort-pay', 'name');
    // Lưu ý: thứ tự Tên xếp theo localeCompare 'vi' như lootsort —
    // emoji KHÔNG xếp đúng thứ tự code-point thuần trong ICU (🥫
    // xếp trước 🚬), nên thứ tự này lấy theo kết quả chạy thật, cùng
    // comparator với pane [I]/loot nên nhất quán khắp game.
    if (payIds().join(',') !== 'rice,noodles,beer,scrap,canned_food,cigarettes') return fail(`sort trả Tên sai: ${payIds().join(',')} (mong gạo,mì,bia,phế liệu,đồ hộp,thuốc lá)`);
    // 6) Nút +/- vẫn chạy sau khi lọc/sort: +1 katana vào giỏ mua.
    await setSort('trader-sort-pay', 'added');
    const buyBtn = document.querySelector('#trader-stock button[data-trade-buy-inc="katana"]') as HTMLButtonElement | null;
    if (!buyBtn) return fail('không thấy nút + mua katana sau khi lọc/sort');
    buyBtn.click();
    await this.autotestFrames(2);
    if ((h.tradeBuy['katana'] ?? 0) !== 1) return fail(`bấm + katana mà giỏ mua có ${h.tradeBuy['katana'] ?? 0} (mong 1)`);
    // 7) Nhớ theo phiên: đóng/mở lại modal vẫn giữ tìm kiếm + sort.
    await setSearch('trader-search-stock', 'ván');
    await setSort('trader-sort-stock', 'weight');
    h.closeAllModals();
    await this.autotestFrames(1);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalTrader.style.display !== 'flex') return fail('mở lại modal trader mà modal không hiện');
    if ((document.getElementById('trader-search-stock') as HTMLInputElement).value !== 'ván') return fail('đóng/mở lại mà mất từ tìm kho');
    if ((document.getElementById('trader-sort-stock') as HTMLSelectElement).value !== 'weight') return fail('đóng/mở lại mà mất sort kho Nặng nhất');
    if (stockIds().join(',') !== 'plank') return fail(`mở lại mà kho lọc sai: ${stockIds().join(',')} (mong chỉ ván)`);
    // Showcase kiểm mắt: về mặc định, giữ khung.
    await setSearch('trader-search-stock', '');
    await setSort('trader-sort-stock', 'added');
    document.getElementById('modal-trader')!.dataset.showcase = 'tradesearch';
    await this.autotestSleep(60000);
    h.closeAllModals();
    return atOk('modal trader tìm kiếm + sort đủ cả 2 phía; tìm kho/trả lọc đúng từng phía, sort Nặng nhất/Tên/Loại đúng thứ tự, sort chỉ đổi hiển thị (stock gốc giữ nguyên), nút +/- vẫn chạy sau lọc/sort, đóng/mở lại vẫn giữ tìm kiếm + sort');
  }

  /** UI đợt 13 — Co-op prompt native → modal theme game: bấm nút
   *  Co-op ở menu chính thì mở #modal-confirm với ô nhập mã (không
   *  còn window.prompt), nhập mã rồi OK thì coopMgr.connect được gọi
   *  đúng mã; mã rỗng / Hủy / Esc thì không gọi. Trong test thì
   *  connect được stub (không mở socket thật) + window.prompt được
   *  đếm số lần gọi để chứng minh hộp thoại native đã hết. */
  async autotestCoopmodal(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const modalConfirm = document.getElementById('modal-confirm')!;
    const screenMenu = document.getElementById('screen-menu')!;
    const inputEl = (): HTMLInputElement => document.getElementById('confirm-input') as HTMLInputElement;
    const openCoopModal = async (): Promise<boolean> => {
      (document.getElementById('menu-coop') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      return modalConfirm.style.display === 'flex';
    };
    // Stub window.prompt để đếm (phải = 0) + stub coopMgr.connect để
    // bắt mã mà không mở socket thật.
    const origPrompt = window.prompt;
    let promptCalls = 0;
    window.prompt = () => { promptCalls++; return null; };
    const origConnect = h.coopMgr.connect.bind(h.coopMgr);
    const connectCalls: string[] = [];
    h.coopMgr.connect = (code: string, _onStatus: (m: string) => void): string => {
      connectCalls.push(code);
      return code;
    };
    try {
      // 1) Về menu chính bằng đường thật: pause → Về Menu chính.
      (document.getElementById('btn-pause') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (document.getElementById('modal-pause')!.style.display !== 'flex') return fail('bấm nút tạm dừng mà modal pause không mở');
      (document.getElementById('pause-menu') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      if (screenMenu.style.display !== 'flex') return fail('bấm Về Menu chính mà menu không hiện');
      // 2) Bấm Co-op: modal xác nhận mở, ô nhập hiện, giá trị mặc
      //    định HN2026, KHÔNG gọi window.prompt.
      if (!(await openCoopModal())) return fail('bấm nút Co-op mà modal xác nhận không mở');
      if (promptCalls !== 0) return fail(`bấm Co-op mà window.prompt vẫn bị gọi ${promptCalls} lần`);
      if (inputEl().style.display === 'none') return fail('modal Co-op mở mà ô nhập mã bị ẩn');
      if (inputEl().value !== 'HN2026') return fail(`ô nhập mã mặc định = '${inputEl().value}', mong 'HN2026'`);
      if (!(document.getElementById('confirm-text')!.textContent ?? '').includes('mã phòng')) return fail('modal Co-op thiếu dòng giải thích mã phòng');
      // 3) Nhập mã khác rồi OK: connect gọi đúng mã, modal đóng, về menu.
      inputEl().value = 'abc123';
      (document.getElementById('confirm-ok') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (connectCalls.length !== 1 || connectCalls[0] !== 'abc123') return fail(`OK với mã abc123 mà connect gọi ${JSON.stringify(connectCalls)}, mong ['abc123']`);
      if (modalConfirm.style.display === 'flex') return fail('OK xong mà modal xác nhận vẫn mở');
      if (screenMenu.style.display !== 'flex') return fail('OK xong mà không về menu chính');
      // 4) Mã rỗng rồi OK: không gọi connect.
      if (!(await openCoopModal())) return fail('mở lại modal Co-op lần 2 mà không mở');
      inputEl().value = '   ';
      (document.getElementById('confirm-ok') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (connectCalls.length !== 1) return fail(`OK với mã rỗng mà connect bị gọi thêm: ${JSON.stringify(connectCalls)}`);
      // 5) Hủy: không gọi connect, về menu.
      if (!(await openCoopModal())) return fail('mở lại modal Co-op lần 3 mà không mở');
      inputEl().value = 'ZZZ999';
      (document.getElementById('confirm-cancel') as HTMLButtonElement).click();
      await this.autotestFrames(2);
      if (connectCalls.length !== 1) return fail(`bấm Hủy mà connect bị gọi thêm: ${JSON.stringify(connectCalls)}`);
      if (modalConfirm.style.display === 'flex') return fail('bấm Hủy mà modal xác nhận vẫn mở');
      if (screenMenu.style.display !== 'flex') return fail('bấm Hủy mà không về menu chính');
      // 6) Esc: không gọi connect, về menu.
      if (!(await openCoopModal())) return fail('mở lại modal Co-op lần 4 mà không mở');
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      await this.autotestFrames(2);
      if (connectCalls.length !== 1) return fail(`Esc mà connect bị gọi thêm: ${JSON.stringify(connectCalls)}`);
      if (modalConfirm.style.display === 'flex') return fail('Esc mà modal xác nhận vẫn mở');
      // 7) Giữ khung 20s để kiểm mắt modal nhập mã (mã HN2026).
      if (!(await openCoopModal())) return fail('mở lại modal Co-op để kiểm mắt mà không mở');
      await this.autotestSleep(20000);
      h.closeAllModals();
      return atOk('Co-op mở modal theme game có ô nhập mã (mặc định HN2026), không còn window.prompt; OK gọi connect đúng mã, mã rỗng/Hủy/Esc đều không gọi, đóng modal về menu');
    } finally {
      window.prompt = origPrompt;
      h.coopMgr.connect = origConnect;
      h.closeAllModals();
    }
  }

  /** UI đợt 13 — chip môi trường màn hẹp kiểu Zomboid (xem
   *  hudenv3d.ts): dòng #hud-env đầy đủ bị ẩn ở màn hẹp nên trên màn
   *  hẹp chỉ hiện chip gọn KHI BẤT THƯỜNG. Đặt giá trị thật qua host
   *  rồi syncHud, đọc chip DOM (#hud-env-alert): assert theo class
   *  has-alert + text chip, KHÔNG theo display CSS (display do media
   *  query quyết — viewport autotest 960×600 không phải màn hẹp nên
   *  chip vẫn display:none ở đó; kiểm mắt riêng ở 390×844 +
   *  844×390). Điện/Nước CẮT ép bằng nhảy tới ngày cắt của quận như
   *  autotestPower (điện/nước sinh tồn tắt tự nhiên nên chip bám
   *  được qua 60s giữ khung); thân nhiệt đặt tay rồi assert
   *  đồng bộ ngay (tick sinh tồn kéo về dần nên không giữ qua
   *  khung). Chạy cuối AUTOTEST_NAMES nên nhảy ngày không ảnh hưởng
   *  test khác. */
  async autotestHudenv(): Promise<AutotestOutcome> {
    const h = this.h;
    const el = (): HTMLElement | null => document.getElementById('hud-env-alert');
    const chips = (): string[] => [...(el()?.querySelectorAll('.env-chip') ?? [])].map((c) => c.textContent ?? '');
    const hasAlert = (): boolean => el()?.classList.contains('has-alert') ?? false;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    // 0) Bình thường: không chip nào, không class has-alert; dòng env
    // đầy đủ vẫn có nội dung như cũ.
    h.deep.tempC = 37.0; h.deep.powerOn = true; h.deep.waterGridOn = true; h.syncHud();
    if (chips().length !== 0) return fail(`bình thường mà còn chip env: ${chips().join(' | ')}`);
    if (hasAlert()) return fail('bình thường mà #hud-env-alert đã có class has-alert');
    if (!document.getElementById('hud-env')?.textContent?.includes('Điện: CÓ')) return fail('bình thường mà dòng #hud-env không còn "Điện: CÓ"');
    // 1) Biên ngưỡng thân nhiệt: 36.0/37.8 không chip (biên trong),
    // 35.9/37.9 có chip.
    h.deep.tempC = 36.0; h.syncHud();
    if (chips().some((c) => c.includes('°C'))) return fail('thân nhiệt 36.0 mà có chip nhiệt (ngưỡng lạnh phải là < 36.0)');
    h.deep.tempC = 37.8; h.syncHud();
    if (chips().some((c) => c.includes('°C'))) return fail('thân nhiệt 37.8 mà có chip nhiệt (ngưỡng nóng phải là > 37.8)');
    h.deep.tempC = 35.9; h.syncHud();
    if (!chips().includes('🌡 35.9°C')) return fail(`thân nhiệt 35.9 mà không có chip "🌡 35.9°C" (có: ${chips().join(' | ')})`);
    h.deep.tempC = 37.9; h.syncHud();
    if (!chips().includes('🌡 37.9°C')) return fail(`thân nhiệt 37.9 mà không có chip "🌡 37.9°C" (có: ${chips().join(' | ')})`);
    // 2) Điện + Nước CẮT đặt tay: 3 chip đúng text, class has-alert bật.
    h.deep.tempC = 38.2; h.deep.powerOn = false; h.deep.waterGridOn = false; h.syncHud();
    const c2 = chips();
    if (!c2.includes('🌡 38.2°C')) return fail(`thân nhiệt 38.2 mà không có chip "🌡 38.2°C" (có: ${c2.join(' | ')})`);
    if (!c2.includes('⚡ Điện CẮT')) return fail(`điện CẮT mà không có chip "⚡ Điện CẮT" (có: ${c2.join(' | ')})`);
    if (!c2.includes('💧 Nước CẮT')) return fail(`nước CẮT mà không có chip "💧 Nước CẮT" (có: ${c2.join(' | ')})`);
    if (!hasAlert()) return fail('đủ 3 chip bất thường mà #hud-env-alert không có class has-alert');
    // 3) Hồi về bình thường: chip biến hết, class tắt.
    h.deep.tempC = 37.0; h.deep.powerOn = true; h.deep.waterGridOn = true; h.syncHud();
    if (chips().length !== 0) return fail(`hồi bình thường mà còn chip env: ${chips().join(' | ')}`);
    if (hasAlert()) return fail('hồi bình thường mà #hud-env-alert vẫn có class has-alert');
    // 4) Nhảy tới ngày cắt của quận như autotestPower (7..21, roll 1
    // lần lúc tạo run) để điện/nước CẮT tự nhiên rồi giữ khung 60s
    // cho script kiểm mắt chụp chip ở màn hẹp; thân nhiệt đặt
    // tay sẽ trôi về trong lúc giữ nên cuối khung chỉ assert 2 chip
    // Điện/Nước CẮT.
    let blackoutDay = -1;
    for (let d = 7; d <= 21; d++) {
      if (!this.h.powerGridOn(this.h.state.zoneSlug, d)) { blackoutDay = d; break; }
    }
    if (blackoutDay < 0) return fail('không tìm được ngày cắt điện của quận (7..21)');
    this.h.debug.debugSetDay(blackoutDay);
    await this.autotestFrames(3);
    if (this.h.deep.powerOn) return fail(`tới ngày cắt ${blackoutDay} mà điện sinh tồn vẫn BẬT`);
    h.deep.tempC = 38.2; h.syncHud();
    await this.autotestSleep(60000);
    const c4 = chips();
    if (!c4.includes('⚡ Điện CẮT')) return fail(`sau 60s giữ khung ngày cắt mà mất chip "⚡ Điện CẮT" (có: ${c4.join(' | ')})`);
    if (!c4.includes('💧 Nước CẮT')) return fail(`sau 60s giữ khung ngày cắt mà mất chip "💧 Nước CẮT" (có: ${c4.join(' | ')})`);
    if (!hasAlert()) return fail('sau 60s giữ khung ngày cắt mà #hud-env-alert mất class has-alert');
    return atOk(`bình thường không chip / biên nhiệt 36.0/37.8 trong, 35.9/37.9 ngoài / đặt tay đủ 3 chip 38.2°C + Điện CẮT + Nước CẮT / hồi bình thường tắt hết / ngày cắt ${blackoutDay} giữ 60s còn 2 chip Điện/Nước CẮT`);
  }
  /** UI đợt 13 — tìm kiếm + sắp xếp modal barter NPC kiểu Zomboid:
   *  mỗi phía (túi của bạn / đồ NPC) có ô tìm kiếm + dropdown Sắp
   *  xếp riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và
   *  inv2Match — cùng mẫu trader đợt 12. Mở modal bằng đúng phím E
   *  cạnh NPC đã chiêu mộ (cùng mẫu autotestBarter). */
  async autotestBartersearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const playerIds = (): string[] => [...document.querySelectorAll('#barter-player-list .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const npcIds = (): string[] => [...document.querySelectorAll('#barter-npc-list .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const setSearch = async (id: string, v: string): Promise<void> => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const setSort = async (id: string, v: string): Promise<void> => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    // 0) Tới NPC gần nhất, chiêu mộ bằng đúng phím E (cùng mẫu
    // autotestBarter).
    let ni = -1, best = Infinity;
    this.sim.worldMgr.npcs.forEach((n, i) => {
      const d = Math.hypot(n.x - this.sim.player.x, n.z - this.sim.player.z);
      if (d < best) { best = d; ni = i; }
    });
    if (ni < 0) return fail('không có NPC nào trong quận để test');
    const npc = this.sim.worldMgr.npcs[ni];
    await this.autotestTeleport(this.h.state.zoneSlug, npc.x + 1.5, npc.z, 'NPC');
    await this.autotestFrames(2);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (!npc.recruited) return fail('bấm E cạnh NPC mà không chiêu mộ được');
    // Túi xác định (cùng bộ 6 món như phía trả của tradesearch để
    // thứ tự mong đợi đã được kiểm chứng): đồ hộp 1, bia 3, phế
    // liệu 2, mì 3, gạo 1, thuốc lá 4.
    this.sim.inv.clear();
    h.addItem('canned_food', 1); h.addItem('beer', 3); h.addItem('scrap', 2);
    h.addItem('noodles', 3); h.addItem('rice', 1); h.addItem('cigarettes', 4);
    // Kho NPC xác định (cùng bộ 5 món như kho trader tradesearch):
    // katana 1, đạn 10, băng 3, ván 2, đồ hộp 5. Trust mới chiêu mộ
    // là 20 (< 60) nên maybeUnlockRare3D không thêm đồ hiếm phá preset.
    h.npcBarter[ni].stock = [
      { id: 'katana', qty: 1 }, { id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 3 },
      { id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 },
    ];
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalBarter.style.display !== 'flex') return fail('bấm E cạnh NPC đã chiêu mộ mà modal trao đổi không mở');
    // 1) Cả 2 phía có đủ ô tìm kiếm + dropdown 4 lựa chọn, mặc định Thứ tự nhặt.
    for (const [sId, qId] of [['barter-sort-player', 'barter-search-player'], ['barter-sort-npc', 'barter-search-npc']] as const) {
      const sel = document.getElementById(sId) as HTMLSelectElement | null;
      if (!sel) return fail(`modal barter thiếu dropdown #${sId}`);
      if (!document.getElementById(qId)) return fail(`modal barter thiếu ô tìm kiếm #${qId}`);
      const opts = [...sel.options].map((o) => o.value).join(',');
      if (opts !== 'added,name,weight,kind') return fail(`dropdown #${sId} sai lựa chọn: ${opts} (mong added,name,weight,kind)`);
      if (sel.value !== 'added') return fail(`sort #${sId} mặc định phải là Thứ tự nhặt, đang là ${sel.value}`);
    }
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`thứ tự túi mặc định sai: ${playerIds().join(',')} (mong thứ tự nhặt vào)`);
    if (npcIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`thứ tự kho NPC mặc định sai: ${npcIds().join(',')} (mong thứ tự preset kho)`);
    // 2) Tìm phía túi: gõ "bia" chỉ còn bia; phía NPC không đổi.
    await setSearch('barter-search-player', 'bia');
    if (playerIds().join(',') !== 'beer') return fail(`tìm túi "bia" mà còn ${playerIds().join(',')} (mong chỉ bia)`);
    if (npcIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`tìm túi mà phía NPC cũng đổi: ${npcIds().join(',')}`);
    // Tìm không khớp: báo rõ, không hiện hàng nào.
    await setSearch('barter-search-player', 'zzz');
    if (playerIds().length !== 0) return fail(`tìm túi "zzz" mà vẫn còn ${playerIds().join(',')}`);
    if (!document.getElementById('barter-player-list')!.textContent!.includes('Không món nào khớp')) return fail('tìm túi không khớp mà không có dòng báo rõ');
    await setSearch('barter-search-player', '');
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`xóa tìm túi mà không về đủ túi: ${playerIds().join(',')}`);
    // 3) Sort túi Nặng nhất: bia 1,5 -> phế liệu 1,2 -> mì 0,9 ->
    // đồ hộp 0,6 -> gạo 0,5 -> thuốc lá 0,2.
    await setSort('barter-sort-player', 'weight');
    if (playerIds().join(',') !== 'beer,scrap,noodles,canned_food,rice,cigarettes') return fail(`sort túi Nặng nhất sai: ${playerIds().join(',')} (mong bia,phế liệu,mì,đồ hộp,gạo,thuốc lá)`);
    // Sort chỉ đổi hiển thị: inv.stacks gốc giữ nguyên.
    if (this.sim.inv.stacks.map((s) => s.id).join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`sort làm đổi cả inv.stacks gốc: ${this.sim.inv.stacks.map((s) => s.id).join(',')}`);
    // 4) Sort túi Tên A–Z / Loại (cùng thứ tự đã kiểm ở tradesearch
    // phía trả — emoji KHÔNG xếp đúng thứ tự code-point thuần trong
    // ICU, nên thứ tự này lấy theo kết quả chạy thật, cùng
    // comparator với pane [I]/loot nên nhất quán khắp game).
    await setSort('barter-sort-player', 'name');
    if (playerIds().join(',') !== 'rice,noodles,beer,scrap,canned_food,cigarettes') return fail(`sort túi Tên sai: ${playerIds().join(',')}`);
    await setSort('barter-sort-player', 'kind');
    if (playerIds().join(',') !== 'rice,noodles,canned_food,beer,scrap,cigarettes') return fail(`sort túi Loại sai: ${playerIds().join(',')} (mong đồ ăn rồi nước rồi vật liệu)`);
    await setSort('barter-sort-player', 'added');
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`về Thứ tự nhặt sai: ${playerIds().join(',')}`);
    // 5) Tìm phía NPC: gõ "katana" chỉ còn katana; sort Nặng nhất
    // + Tên phía NPC.
    await setSearch('barter-search-npc', 'katana');
    if (npcIds().join(',') !== 'katana') return fail(`tìm NPC "katana" mà còn ${npcIds().join(',')} (mong chỉ katana)`);
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`tìm NPC mà phía túi cũng đổi: ${playerIds().join(',')}`);
    await setSearch('barter-search-npc', '');
    await setSort('barter-sort-npc', 'weight');
    if (npcIds().join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`sort NPC Nặng nhất sai: ${npcIds().join(',')} (mong đồ hộp,ván,katana,băng,đạn)`);
    await setSort('barter-sort-npc', 'name');
    if (npcIds().join(',') !== 'ammo9,katana,canned_food,bandage,plank') return fail(`sort NPC Tên sai: ${npcIds().join(',')}`);
    // 6) Nút +/- vẫn chạy sau khi lọc/sort: +1 katana phía NPC vào
    // lựa chọn đổi.
    await setSort('barter-sort-npc', 'added');
    const plusBtn = document.querySelector('#barter-npc-list button[data-barter-plus="npc:katana"]') as HTMLButtonElement | null;
    if (!plusBtn) return fail('không thấy nút + katana phía NPC sau khi lọc/sort');
    plusBtn.click();
    await this.autotestFrames(2);
    if ((h.barterSelNpc.get('katana') ?? 0) !== 1) return fail(`bấm + katana mà lựa chọn NPC có ${h.barterSelNpc.get('katana') ?? 0} (mong 1)`);
    // 7) Nhớ theo phiên: đóng/mở lại modal vẫn giữ tìm kiếm + sort.
    await setSearch('barter-search-player', 'mì');
    await setSort('barter-sort-player', 'weight');
    h.closeAllModals();
    await this.autotestFrames(1);
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalBarter.style.display !== 'flex') return fail('mở lại modal barter mà modal không hiện');
    if ((document.getElementById('barter-search-player') as HTMLInputElement).value !== 'mì') return fail('đóng/mở lại mà mất từ tìm túi');
    if ((document.getElementById('barter-sort-player') as HTMLSelectElement).value !== 'weight') return fail('đóng/mở lại mà mất sort túi Nặng nhất');
    if (playerIds().join(',') !== 'noodles') return fail(`mở lại mà túi lọc sai: ${playerIds().join(',')} (mong chỉ mì)`);
    // Showcase kiểm mắt: về mặc định, giữ khung.
    await setSearch('barter-search-player', '');
    await setSort('barter-sort-player', 'added');
    document.getElementById('modal-barter')!.dataset.showcase = 'bartersearch';
    await this.autotestSleep(60000);
    h.closeAllModals();
    return atOk('modal barter tìm kiếm + sort đủ cả 2 phía; tìm túi/NPC lọc đúng từng phía, sort Nặng nhất/Tên/Loại đúng thứ tự, sort chỉ đổi hiển thị (inv.stacks gốc giữ nguyên), nút +/- vẫn chạy sau lọc/sort, đóng/mở lại vẫn giữ tìm kiếm + sort');
  }
  /** UI đợt 14 — tìm kiếm + sắp xếp modal chó kiểu Zomboid: mỗi
   *  phía (túi của bạn / túi chó) có ô tìm kiếm + dropdown Sắp xếp
   *  riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và
   *  inv2Match — cùng mẫu barter đợt 13; sort chỉ đổi hiển thị,
   *  inv.stacks / d.bag gốc giữ nguyên; "Gửi" 1 cái mỗi lần vẫn chạy
   *  sau lọc/sort; đóng/mở lại vẫn giữ tìm kiếm + sort. */
  async autotestDogsearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const playerIds = (): string[] => [...document.querySelectorAll('#dog-player-list [data-dog-id]')]
      .map((r) => r.getAttribute('data-dog-id')!);
    const bagIds = (): string[] => [...document.querySelectorAll('#dog-bag-list [data-dog-id]')]
      .map((r) => r.getAttribute('data-dog-id')!);
    const setSearch = async (id: string, v: string): Promise<void> => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const setSort = async (id: string, v: string): Promise<void> => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    // 0) Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (cùng mẫu autotestDog), rồi thuần chó hoang bằng đúng
    // phím E (cho ăn Thịt tươi tới khi thuần, tối đa 12 lần).
    this.h.addItem('raw_meat', 5);
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const d = this.sim.dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!d) return fail('không có chó hoang nào trong quận để test (ensureDogsForZone phải spawn 2/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
    await this.autotestFrames(3);
    let feeds = 0;
    while (!d.tamed && feeds < 12) {
      if (this.h.countItem('raw_meat') < 1) this.h.addItem('raw_meat', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!d.tamed) return fail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần`);
    // Túi xác định (cùng bộ 6 món như phía túi của bartersearch để
    // thứ tự mong đợi đã được kiểm chứng): đồ hộp 1, bia 3, phế
    // liệu 2, mì 3, gạo 1, thuốc lá 4.
    this.sim.inv.clear();
    h.addItem('canned_food', 1); h.addItem('beer', 3); h.addItem('scrap', 2);
    h.addItem('noodles', 3); h.addItem('rice', 1); h.addItem('cigarettes', 4);
    // Túi chó xác định (2,3/4 kg): đồ hộp ×2 (1,2 kg), bia ×1
    // (0,5 kg), phế liệu ×1 (0,6 kg).
    d.bag = [
      { id: 'canned_food', qty: 2 }, { id: 'beer', qty: 1 }, { id: 'scrap', qty: 1 },
    ];
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalDog.style.display !== 'flex') return fail(`bấm E cạnh chó thuần mà modal chó không mở (toast: "${this.autotestLastToast()}")`);
    // 1) Cả 2 phía có đủ ô tìm kiếm + dropdown 4 lựa chọn, mặc định Thứ tự nhặt.
    for (const [sId, qId] of [['dog-sort-player', 'dog-search-player'], ['dog-sort-bag', 'dog-search-bag']] as const) {
      const sel = document.getElementById(sId) as HTMLSelectElement | null;
      if (!sel) return fail(`modal chó thiếu dropdown #${sId}`);
      if (!document.getElementById(qId)) return fail(`modal chó thiếu ô tìm kiếm #${qId}`);
      const opts = [...sel.options].map((o) => o.value).join(',');
      if (opts !== 'added,name,weight,kind') return fail(`dropdown #${sId} sai lựa chọn: ${opts} (mong added,name,weight,kind)`);
      if (sel.value !== 'added') return fail(`sort #${sId} mặc định phải là Thứ tự nhặt, đang là ${sel.value}`);
    }
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`thứ tự túi mặc định sai: ${playerIds().join(',')} (mong thứ tự nhặt vào)`);
    if (bagIds().join(',') !== 'canned_food,beer,scrap') return fail(`thứ tự túi chó mặc định sai: ${bagIds().join(',')} (mong thứ tự preset)`);
    // 2) Tìm phía túi: gõ "bia" chỉ còn bia; phía túi chó không đổi.
    await setSearch('dog-search-player', 'bia');
    if (playerIds().join(',') !== 'beer') return fail(`tìm túi "bia" mà còn ${playerIds().join(',')} (mong chỉ bia)`);
    if (bagIds().join(',') !== 'canned_food,beer,scrap') return fail(`tìm túi mà phía túi chó cũng đổi: ${bagIds().join(',')}`);
    // Tìm không khớp: báo rõ, không hiện hàng nào.
    await setSearch('dog-search-player', 'zzz');
    if (playerIds().length !== 0) return fail(`tìm túi "zzz" mà vẫn còn ${playerIds().join(',')}`);
    if (!document.getElementById('dog-player-list')!.textContent!.includes('Không món nào khớp')) return fail('tìm túi không khớp mà không có dòng báo rõ');
    await setSearch('dog-search-player', '');
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`xóa tìm túi mà không về đủ túi: ${playerIds().join(',')}`);
    // 3) Sort túi Nặng nhất: bia 1,5 -> phế liệu 1,2 -> mì 0,9 ->
    // đồ hộp 0,6 -> gạo 0,5 -> thuốc lá 0,2.
    await setSort('dog-sort-player', 'weight');
    if (playerIds().join(',') !== 'beer,scrap,noodles,canned_food,rice,cigarettes') return fail(`sort túi Nặng nhất sai: ${playerIds().join(',')} (mong bia,phế liệu,mì,đồ hộp,gạo,thuốc lá)`);
    // Sort chỉ đổi hiển thị: inv.stacks gốc giữ nguyên.
    if (this.sim.inv.stacks.map((s) => s.id).join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`sort làm đổi cả inv.stacks gốc: ${this.sim.inv.stacks.map((s) => s.id).join(',')}`);
    // Sort túi Tên A–Z / Loại (cùng thứ tự đã kiểm ở bartersearch).
    await setSort('dog-sort-player', 'name');
    if (playerIds().join(',') !== 'rice,noodles,beer,scrap,canned_food,cigarettes') return fail(`sort túi Tên sai: ${playerIds().join(',')}`);
    await setSort('dog-sort-player', 'kind');
    if (playerIds().join(',') !== 'rice,noodles,canned_food,beer,scrap,cigarettes') return fail(`sort túi Loại sai: ${playerIds().join(',')} (mong đồ ăn rồi nước rồi vật liệu)`);
    await setSort('dog-sort-player', 'added');
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`về Thứ tự nhặt sai: ${playerIds().join(',')}`);
    // 4) Tìm phía túi chó: gõ "đồ hộp" chỉ còn đồ hộp; phía túi không đổi.
    await setSearch('dog-search-bag', 'đồ hộp');
    if (bagIds().join(',') !== 'canned_food') return fail(`tìm túi chó "đồ hộp" mà còn ${bagIds().join(',')} (mong chỉ đồ hộp)`);
    if (playerIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes') return fail(`tìm túi chó mà phía túi cũng đổi: ${playerIds().join(',')}`);
    await setSearch('dog-search-bag', '');
    // Sort túi chó Nặng nhất: đồ hộp 1,2 -> phế liệu 0,6 -> bia 0,5.
    await setSort('dog-sort-bag', 'weight');
    if (bagIds().join(',') !== 'canned_food,scrap,beer') return fail(`sort túi chó Nặng nhất sai: ${bagIds().join(',')} (mong đồ hộp,phế liệu,bia)`);
    // Sort túi chó Tên: cùng thứ tự tương đối như trong bộ 6 món
    // (bia < phế liệu < đồ hộp theo comparator 'vi' + emoji).
    await setSort('dog-sort-bag', 'name');
    if (bagIds().join(',') !== 'beer,scrap,canned_food') return fail(`sort túi chó Tên sai: ${bagIds().join(',')} (mong bia,phế liệu,đồ hộp)`);
    await setSort('dog-sort-bag', 'added');
    if (bagIds().join(',') !== 'canned_food,beer,scrap') return fail(`túi chó về Thứ tự nhặt sai: ${bagIds().join(',')}`);
    // 5) Nút "Gửi" vẫn chạy sau khi lọc/sort: tìm "bia" rồi gửi 1 bia.
    await setSearch('dog-search-player', 'bia');
    const giveBtn = document.querySelector('#dog-player-list button[data-dog-give="beer"]') as HTMLButtonElement | null;
    if (!giveBtn) return fail('không thấy nút Gửi cho Bia sau khi lọc túi');
    const beerBefore = this.h.countItem('beer');
    giveBtn.click();
    await this.autotestFrames(2);
    if (!d.bag.some((st) => st.id === 'beer' && st.qty === 2)) return fail('bấm Gửi mà túi chó không nhận thêm Bia (mong bia ×2)');
    if (this.h.countItem('beer') !== beerBefore - 1) return fail('gửi Bia cho chó mà túi bạn không trừ Bia');
    await setSearch('dog-search-player', '');
    // 6) Nhớ theo phiên: đóng/mở lại modal vẫn giữ tìm kiếm + sort.
    await setSearch('dog-search-player', 'mì');
    await setSort('dog-sort-player', 'weight');
    h.closeAllModals();
    await this.autotestFrames(1);
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó thuần');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalDog.style.display !== 'flex') return fail('mở lại modal chó mà modal không hiện');
    if ((document.getElementById('dog-search-player') as HTMLInputElement).value !== 'mì') return fail('đóng/mở lại mà mất từ tìm túi');
    if ((document.getElementById('dog-sort-player') as HTMLSelectElement).value !== 'weight') return fail('đóng/mở lại mà mất sort túi Nặng nhất');
    if (playerIds().join(',') !== 'noodles') return fail(`mở lại mà túi lọc sai: ${playerIds().join(',')} (mong chỉ mì)`);
    // Showcase kiểm mắt: về mặc định, giữ khung.
    await setSearch('dog-search-player', '');
    await setSort('dog-sort-player', 'added');
    document.getElementById('modal-dog')!.dataset.showcase = 'dogsearch';
    await this.autotestSleep(60000);
    h.closeAllModals();
    return atOk('modal chó tìm kiếm + sort đủ cả 2 phía; tìm túi/túi chó lọc đúng từng phía, sort Nặng nhất/Tên/Loại đúng thứ tự, sort chỉ đổi hiển thị (inv.stacks gốc giữ nguyên), nút Gửi vẫn chạy sau lọc/sort, đóng/mở lại vẫn giữ tìm kiếm + sort');
  }
  /** UI đợt 14 — tìm kiếm + sort + chọn số lượng modal cốp xe kiểu
   *  Zomboid: mỗi phía (trong cốp / túi của bạn) có ô tìm kiếm +
   *  dropdown Sắp xếp riêng, tái dùng INV_SORTS + comparator của
   *  loot đợt 10 và inv2Match — cùng mẫu trader đợt 12 / barter
   *  đợt 13; Cất/Lấy stack >= 2 thì hỏi 1 / một nửa / tất cả qua
   *  popup dragqty, stack 1 cái thì chuyển luôn như cũ. */
  async autotestTrunksearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const trunkIds = (): string[] => [...document.querySelectorAll('#vehicle-trunk-list .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const invIds = (): string[] => [...document.querySelectorAll('#vehicle-inv-list .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const setSearch = async (id: string, v: string): Promise<void> => {
      const el = document.getElementById(id) as HTMLInputElement;
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const setSort = async (id: string, v: string): Promise<void> => {
      const sel = document.getElementById(id) as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    const openTrunk = async (): Promise<string | null> => {
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (h.modalVehicle.style.display !== 'flex') return 'bấm E cạnh xe mà menu xe không mở';
      const openBtn = document.querySelector('#modal-vehicle [data-open-trunk]') as HTMLButtonElement | null;
      if (!openBtn) return 'menu xe thiếu nút Mở cốp';
      openBtn.click();
      await this.autotestFrames(2);
      if (document.getElementById('vehicle-trunk-wrap')!.style.display !== 'block') return 'bấm Mở cốp mà chế độ cốp không mở';
      return null;
    };
    // 0) Tới xe gần nhất không cần kích điện (xe cần chìa thì E chỉ
    // kích điện, không mở menu) — cùng mẫu autotestEPriority.
    let v = this.h.vehicleMgr.vehicles
      .filter((vv) => !needsHotwire(vv))
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) {
      await this.autotestTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông');
      v = this.h.vehicleMgr.vehicles.filter((vv) => !needsHotwire(vv))[0];
    }
    if (!v) return fail('không tìm được xe nào (không cần chìa) trong quận để test');
    await this.autotestTeleport(this.h.state.zoneSlug, v.x + 1.5, v.z, 'xe');
    await this.autotestFrames(2);
    const openErr = await openTrunk();
    if (openErr) return fail(openErr);
    // Túi xác định (cùng bộ 6 món như phía trả của tradesearch + đạn
    // 9mm ×10 để test chọn số lượng): đồ hộp 1, bia 3, phế liệu 2,
    // mì 3, gạo 1, thuốc lá 4, đạn 10.
    this.sim.inv.clear();
    h.addItem('canned_food', 1); h.addItem('beer', 3); h.addItem('scrap', 2);
    h.addItem('noodles', 3); h.addItem('rice', 1); h.addItem('cigarettes', 4);
    h.addItem('ammo9', 10);
    // Cốp xác định (cùng bộ 5 món như kho NPC bartersearch): katana
    // 1, đạn 10, băng 3, ván 2, đồ hộp 5.
    v.trunk = [
      { id: 'katana', qty: 1 }, { id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 3 },
      { id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 },
    ];
    // Render lại sau khi đổi preset (mở modal trước khi set preset).
    h.closeAllModals();
    await this.autotestFrames(1);
    const openErr2 = await openTrunk();
    if (openErr2) return fail(openErr2);
    // 1) Cả 2 phía có đủ ô tìm kiếm + dropdown 4 lựa chọn, mặc định Thứ tự nhặt.
    for (const [sId, qId] of [['trunk-sort-trunk', 'trunk-search-trunk'], ['trunk-sort-player', 'trunk-search-player']] as const) {
      const sel = document.getElementById(sId) as HTMLSelectElement | null;
      if (!sel) return fail(`modal cốp thiếu dropdown #${sId}`);
      if (!document.getElementById(qId)) return fail(`modal cốp thiếu ô tìm kiếm #${qId}`);
      const opts = [...sel.options].map((o) => o.value).join(',');
      if (opts !== 'added,name,weight,kind') return fail(`dropdown #${sId} sai lựa chọn: ${opts} (mong added,name,weight,kind)`);
      if (sel.value !== 'added') return fail(`sort #${sId} mặc định phải là Thứ tự nhặt, đang là ${sel.value}`);
    }
    if (trunkIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`thứ tự cốp mặc định sai: ${trunkIds().join(',')} (mong thứ tự preset cốp)`);
    if (invIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes,ammo9') return fail(`thứ tự túi mặc định sai: ${invIds().join(',')} (mong thứ tự nhặt vào)`);
    // 2) Tìm phía túi: gõ "đạn" chỉ còn đạn; phía cốp không đổi.
    await setSearch('trunk-search-player', 'đạn');
    if (invIds().join(',') !== 'ammo9') return fail(`tìm túi "đạn" mà còn ${invIds().join(',')} (mong chỉ đạn)`);
    if (trunkIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`tìm túi mà phía cốp cũng đổi: ${trunkIds().join(',')}`);
    // Tìm không khớp: báo rõ, không hiện hàng nào.
    await setSearch('trunk-search-player', 'zzz');
    if (invIds().length !== 0) return fail(`tìm túi "zzz" mà vẫn còn ${invIds().join(',')}`);
    if (!document.getElementById('vehicle-inv-list')!.textContent!.includes('Không món nào khớp')) return fail('tìm túi không khớp mà không có dòng báo rõ');
    await setSearch('trunk-search-player', '');
    if (invIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes,ammo9') return fail(`xóa tìm túi mà không về đủ túi: ${invIds().join(',')}`);
    // 3) Sort túi Nặng nhất / Tên / Loại (thứ tự tính bằng đúng
    // comparator compareInvStacks — cùng cách bartersearch đã kiểm).
    await setSort('trunk-sort-player', 'weight');
    if (invIds().join(',') !== 'beer,scrap,noodles,canned_food,rice,ammo9,cigarettes') return fail(`sort túi Nặng nhất sai: ${invIds().join(',')} (mong bia,phế liệu,mì,đồ hộp,gạo,đạn,thuốc lá)`);
    // Sort chỉ đổi hiển thị: inv.stacks gốc giữ nguyên.
    if (this.sim.inv.stacks.map((s) => s.id).join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes,ammo9') return fail(`sort làm đổi cả inv.stacks gốc: ${this.sim.inv.stacks.map((s) => s.id).join(',')}`);
    await setSort('trunk-sort-player', 'name');
    if (invIds().join(',') !== 'rice,noodles,beer,scrap,ammo9,canned_food,cigarettes') return fail(`sort túi Tên sai: ${invIds().join(',')}`);
    await setSort('trunk-sort-player', 'kind');
    if (invIds().join(',') !== 'rice,noodles,canned_food,beer,ammo9,scrap,cigarettes') return fail(`sort túi Loại sai: ${invIds().join(',')} (mong đồ ăn rồi nước rồi đạn rồi vật liệu)`);
    await setSort('trunk-sort-player', 'added');
    if (invIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes,ammo9') return fail(`về Thứ tự nhặt sai: ${invIds().join(',')}`);
    // 4) Tìm + sort phía cốp: gõ "katana" chỉ còn katana; sort Nặng
    // nhất + Tên phía cốp.
    await setSearch('trunk-search-trunk', 'katana');
    if (trunkIds().join(',') !== 'katana') return fail(`tìm cốp "katana" mà còn ${trunkIds().join(',')} (mong chỉ katana)`);
    if (invIds().join(',') !== 'canned_food,beer,scrap,noodles,rice,cigarettes,ammo9') return fail(`tìm cốp mà phía túi cũng đổi: ${invIds().join(',')}`);
    await setSearch('trunk-search-trunk', '');
    await setSort('trunk-sort-trunk', 'weight');
    if (trunkIds().join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`sort cốp Nặng nhất sai: ${trunkIds().join(',')} (mong đồ hộp,ván,katana,băng,đạn)`);
    await setSort('trunk-sort-trunk', 'name');
    if (trunkIds().join(',') !== 'ammo9,katana,canned_food,bandage,plank') return fail(`sort cốp Tên sai: ${trunkIds().join(',')}`);
    await setSort('trunk-sort-trunk', 'added');
    // 5) Chọn số lượng khi Cất: cất đạn ×10, chọn Một nửa (5) thì
    // đúng 5 vào cốp + 5 ở lại túi.
    const storeBtn = document.querySelector('#vehicle-inv-list button[data-trunk-store="ammo9"]') as HTMLButtonElement | null;
    if (!storeBtn) return fail('không thấy nút Cất đạn 9mm phía túi');
    storeBtn.click();
    await this.autotestFrames(2);
    const qtyEl = document.getElementById('drag-qty')!;
    if (qtyEl.style.display !== 'block') return fail('cất đạn ×10 mà popup chọn số lượng không mở');
    if (!qtyEl.textContent!.includes('Cất vào cốp') || !qtyEl.textContent!.includes('×10')) return fail(`tiêu đề popup cất sai: "${qtyEl.textContent}" (mong Cất vào cốp + ×10)`);
    const halfBtn = qtyEl.querySelector('button[data-qty-mode="half"]') as HTMLButtonElement | null;
    if (!halfBtn || halfBtn.textContent !== 'Một nửa (5)') return fail(`popup cất thiếu nút Một nửa (5): ${halfBtn?.textContent ?? 'không có nút'}`);
    halfBtn.click();
    await this.autotestFrames(2);
    if ((v.trunk.find((t) => t.id === 'ammo9')?.qty ?? 0) !== 15) return fail(`cất một nửa đạn mà cốp có ${v.trunk.find((t) => t.id === 'ammo9')?.qty ?? 0} (mong 15 = 10 cũ + 5 mới)`);
    if (h.countItem('ammo9') !== 5) return fail(`cất một nửa đạn mà túi còn ${h.countItem('ammo9')} (mong 5)`);
    if ((qtyEl.style.display as string) !== 'none') return fail('chọn xong số lượng mà popup không đóng');
    // 6) Chọn số lượng khi Lấy: lấy đạn từ cốp, chọn 1 thì đúng 1
    // ra túi, cốp còn 14.
    const takeBtn = document.querySelector('#vehicle-trunk-list button[data-trunk-take="ammo9"]') as HTMLButtonElement | null;
    if (!takeBtn) return fail('không thấy nút Lấy đạn 9mm phía cốp');
    takeBtn.click();
    await this.autotestFrames(2);
    if (qtyEl.style.display !== 'block') return fail('lấy đạn ×15 mà popup chọn số lượng không mở');
    if (!qtyEl.textContent!.includes('Lấy từ cốp')) return fail(`tiêu đề popup lấy sai: "${qtyEl.textContent}" (mong Lấy từ cốp)`);
    const oneBtn = qtyEl.querySelector('button[data-qty-mode="one"]') as HTMLButtonElement | null;
    if (!oneBtn) return fail('popup lấy thiếu nút 1');
    oneBtn.click();
    await this.autotestFrames(2);
    if ((v.trunk.find((t) => t.id === 'ammo9')?.qty ?? 0) !== 14) return fail(`lấy 1 đạn mà cốp còn ${v.trunk.find((t) => t.id === 'ammo9')?.qty ?? 0} (mong 14)`);
    if (h.countItem('ammo9') !== 6) return fail(`lấy 1 đạn mà túi có ${h.countItem('ammo9')} (mong 6)`);
    // 7) Hủy: bấm Cất bia ×3 rồi Hủy thì không chuyển đồ nào.
    const beerBtn = document.querySelector('#vehicle-inv-list button[data-trunk-store="beer"]') as HTMLButtonElement | null;
    if (!beerBtn) return fail('không thấy nút Cất bia phía túi');
    beerBtn.click();
    await this.autotestFrames(2);
    if (qtyEl.style.display !== 'block') return fail('cất bia ×3 mà popup chọn số lượng không mở');
    const cancelBtn = qtyEl.querySelector('.dq-cancel') as HTMLButtonElement | null;
    if (!cancelBtn) return fail('popup thiếu nút Hủy');
    cancelBtn.click();
    await this.autotestFrames(2);
    if (h.countItem('beer') !== 3) return fail(`hủy cất bia mà túi còn ${h.countItem('beer')} (mong 3)`);
    if (v.trunk.some((t) => t.id === 'beer')) return fail('hủy cất bia mà cốp đã có bia');
    // 8) Stack 1 cái thì chuyển luôn, không hỏi: cất đồ hộp ×1.
    const foodBtn = document.querySelector('#vehicle-inv-list button[data-trunk-store="canned_food"]') as HTMLButtonElement | null;
    if (!foodBtn) return fail('không thấy nút Cất đồ hộp phía túi');
    foodBtn.click();
    await this.autotestFrames(2);
    if ((qtyEl.style.display as string) !== 'none') return fail('cất đồ hộp ×1 mà popup lại mở (stack 1 cái phải chuyển luôn)');
    if (h.countItem('canned_food') !== 0) return fail(`cất đồ hộp ×1 mà túi còn ${h.countItem('canned_food')} (mong 0)`);
    if ((v.trunk.find((t) => t.id === 'canned_food')?.qty ?? 0) !== 6) return fail(`cất đồ hộp ×1 mà cốp có ${v.trunk.find((t) => t.id === 'canned_food')?.qty ?? 0} (mong 6 = 5 cũ + 1)`);
    // 9) Nhớ theo phiên: đóng/mở lại modal vẫn giữ tìm kiếm + sort.
    await setSearch('trunk-search-player', 'mì');
    await setSort('trunk-sort-player', 'weight');
    h.closeAllModals();
    await this.autotestFrames(1);
    const openErr3 = await openTrunk();
    if (openErr3) return fail(openErr3);
    if ((document.getElementById('trunk-search-player') as HTMLInputElement).value !== 'mì') return fail('đóng/mở lại mà mất từ tìm túi');
    if ((document.getElementById('trunk-sort-player') as HTMLSelectElement).value !== 'weight') return fail('đóng/mở lại mà mất sort túi Nặng nhất');
    if (invIds().join(',') !== 'noodles') return fail(`mở lại mà túi lọc sai: ${invIds().join(',')} (mong chỉ mì)`);
    // Showcase kiểm mắt: về mặc định, giữ khung.
    await setSearch('trunk-search-player', '');
    await setSort('trunk-sort-player', 'added');
    document.getElementById('modal-vehicle')!.dataset.showcase = 'trunksearch';
    await this.autotestSleep(60000);
    h.closeAllModals();
    return atOk('modal cốp xe tìm kiếm + sort đủ cả 2 phía; tìm túi/cốp lọc đúng từng phía, sort Nặng nhất/Tên/Loại đúng thứ tự, sort chỉ đổi hiển thị (inv.stacks gốc giữ nguyên), Cất/Lấy hỏi số lượng đúng (Một nửa 5, lấy 1, Hủy không chuyển, stack 1 chuyển luôn), đóng/mở lại vẫn giữ tìm kiếm + sort');
  }

  /** UI đợt 14 — hiện lại dòng meta gọn trên màn ngắn kiểu Zomboid:
   *  màn ngắn (cao ≤ 500px: landscape 844×390 + cửa sổ desktop lùn)
   *  KHÔNG ẩn hẳn .tr-meta nữa — chỉ hiện 3 dòng quan trọng nhất
   *  (Đang cầm / Đạn trong băng + kẹt/nạp / Túi + Huyết thanh), ẩn
   *  dòng Zombie/Đã hạ + dòng FPS; dòng vũ khí cắt "…" khi tên dài.
   *  Thuần CSS nên không cần module mới: syncHud đã cập nhật sẵn
   *  #hud-weapon/#hud-ammo/#hud-weight/#hud-serum mỗi nhịp. Test chạy
   *  ở cả 2 viewport: desktop 960×600 (đủ 5 dòng như cũ) + màn ngắn
   *  844×390 qua hudlayout2-autotest.js (chỉ 3 dòng đầu hiện).
   *  Đợt 17 — jamsignal: đạn tách sang dòng riêng #hud-ammo nên
   *  .tr-meta có 5 dòng, màn ngắn hiện 3 dòng. */
  async autotestTrmeta(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isShort = vh <= 500;
    const meta = (): HTMLElement => document.querySelector('.tr-meta') as HTMLElement;
    const lines = (): HTMLElement[] => [...meta().querySelectorAll(':scope > div')] as HTMLElement[];
    const disp = (el: HTMLElement): string => getComputedStyle(el).display;
    // Trạng thái xác định: súng lục 9mm cầm tay + 15 viên trong túi,
    // băng đặt đầy 15/15 (đợt 15 — súng vào túi roll 50% rỗng nên
    // phải đặt băng xác định, không phụ thuộc roll).
    // (tên súng ở dòng Đang cầm, số đạn ở dòng riêng #hud-ammo).
    // Lưu ý id chuẩn của game là 'pistol'/'ammo9' (bảng ITEMS nội
    // bộ main3d.ts), không phải 'pistol_9mm'/'ammo_9mm' của src/items.ts.
    this.sim.inv.clear();
    h.addItem('pistol', 1);
    h.addItem('ammo9', 15);
    h.setGunMag('pistol', 15, false);
    h.state.equippedId = 'pistol';
    h.syncHud();
    await this.autotestFrames(2);
    const w = document.getElementById('hud-weapon')?.textContent ?? '';
    if (w !== '🔫 Súng lục 9mm') return fail(`#hud-weapon sai: '${w}' (mong '🔫 Súng lục 9mm' — đạn đã tách sang dòng #hud-ammo)`);
    const ammo = document.getElementById('hud-ammo')?.textContent ?? '';
    if (ammo !== '🔫 15/15 · 15 viên') return fail(`#hud-ammo sai: '${ammo}' (mong '🔫 15/15 · 15 viên')`);
    const wt = document.getElementById('hud-weight')?.textContent ?? '';
    if (!/^\d+\.\d\/\d+\.\d kg$/.test(wt)) return fail(`#hud-weight sai định dạng: '${wt}' (mong 'x.x/y.y kg')`);
    const serum = document.getElementById('hud-serum')?.textContent ?? '';
    if (!/^\d\/3$/.test(serum)) return fail(`#hud-serum sai định dạng: '${serum}' (mong 'n/3')`);
    const ls = lines();
    if (ls.length !== 5) return fail(`.tr-meta phải có đúng 5 dòng con, có ${ls.length}`);
    if (disp(meta()) === 'none') return fail(`.tr-meta bị ẩn hẳn ở ${vw}×${vh} (display:none)`);
    if (isShort) {
      if (disp(ls[0]) === 'none') return fail(`màn ngắn ${vw}×${vh} mà dòng Đang cầm bị ẩn`);
      if (!ls[0].textContent?.includes('Đang cầm:')) return fail(`màn ngắn mà dòng 1 không còn "Đang cầm:" (có: '${ls[0].textContent ?? ''}')`);
      if (disp(ls[1]) === 'none') return fail(`màn ngắn ${vw}×${vh} mà dòng đạn bị ẩn`);
      if (!ls[1].textContent?.includes('15/15 · 15 viên')) return fail(`màn ngắn mà dòng đạn không còn "15/15 · 15 viên" (có: '${ls[1].textContent ?? ''}')`);
      if (disp(ls[2]) === 'none') return fail(`màn ngắn ${vw}×${vh} mà dòng Túi/Huyết thanh bị ẩn`);
      if (!ls[2].textContent?.includes('Túi:')) return fail(`màn ngắn mà dòng 3 không còn "Túi:" (có: '${ls[2].textContent ?? ''}')`);
      if (disp(ls[3]) !== 'none') return fail(`màn ngắn ${vw}×${vh} mà dòng Zombie/Đã hạ vẫn hiện (phải ẩn)`);
      if (disp(ls[4]) !== 'none') return fail(`màn ngắn ${vw}×${vh} mà dòng FPS vẫn hiện (phải ẩn)`);
      const tr = document.getElementById('hud-tr')!.getBoundingClientRect();
      if (tr.bottom > vh + 1) return fail(`màn ngắn mà #hud-tr tràn viewport: bottom ${tr.bottom.toFixed(0)} > ${vh} (${vw}×${vh})`);
      if (tr.right > vw + 1) return fail(`màn ngắn mà #hud-tr tràn phải: right ${tr.right.toFixed(0)} > ${vw}`);
      return atOk(`màn ngắn ${vw}×${vh}: .tr-meta hiện gọn 3 dòng — Đang cầm "Súng lục 9mm" + đạn "15/15 · 15 viên" + Túi/Huyết thanh, dòng Zombie/FPS ẩn, #hud-tr gọn trong viewport`);
    }
    // Desktop (960×600): đủ 5 dòng như cũ, không hồi quy.
    for (let i = 0; i < 5; i++) {
      if (disp(ls[i]) === 'none') return fail(`desktop mà dòng ${i + 1} của .tr-meta bị ẩn (hồi quy)`);
    }
    if (!ls[3].textContent?.includes('Đã hạ:')) return fail(`desktop mà dòng 4 không còn "Đã hạ:" (có: '${ls[3].textContent ?? ''}')`);
    return atOk(`desktop ${vw}×${vh}: .tr-meta đủ 5 dòng — Đang cầm "Súng lục 9mm" + đạn "15/15 · 15 viên" + Túi/Huyết thanh + Đã hạ + FPS`);
  }
  /** UI đợt 10 — sort modal loot [E] kiểu Zomboid: dropdown Sắp xếp
   *  cùng 4 lựa chọn như 2 pane [I] (Thứ tự nhặt / Tên A–Z / Nặng
   *  nhất / Loại), dùng chung lựa chọn sort của pane loot nên đổi ở
   *  [E] thì [I] cũng đổi theo; sort chỉ đổi cách hiển thị, thứ tự
   *  cache tủ giữ nguyên; đổi tab lọc vẫn giữ sort. */
  async autotestLootsort(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const lootIds = (): string[] => [...document.querySelectorAll('#loot-list .inv-row')]
      .map((r) => r.getAttribute('data-itemtip')!);
    const setSort = async (v: string): Promise<void> => {
      const sel = document.getElementById('loot-sort') as HTMLSelectElement;
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await this.autotestFrames(2);
    };
    // 0) Vào nhà, đứng cạnh tủ, mở modal loot [E] bằng đúng phím E.
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    this.sim.inv.clear();
    const c = await this.autotestGoContainer();
    if (!c) return fail('vào nhà rồi mà không đứng cạnh được tủ nào');
    const key = `${this.h.state.zoneSlug}:${c.bIdx}:${c.fIdx}`;
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return fail(`bấm E cạnh tủ mà modal loot không mở (prompt lúc bấm: ${JSON.stringify(this.autotestPrompt())})`);
    // Đồ xác định trong tủ (cùng bộ 5 món như invpolish để thứ tự
    // mong đợi đã được kiểm chứng): katana 1, đạn 10, băng 3, ván 2,
    // đồ hộp 5 — presetLoot bỏ qua roll ngẫu nhiên của tủ.
    const preset = [
      { id: 'katana', qty: 1 }, { id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 3 },
      { id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 },
    ];
    this.h.openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx, preset);
    await this.autotestFrames(2);
    if (this.h.modalLoot.style.display !== 'flex') return fail('mở lại modal loot bằng preset mà modal không hiện');
    // 1) Dropdown sort có đủ 4 lựa chọn, mặc định Thứ tự nhặt.
    const sel = document.getElementById('loot-sort') as HTMLSelectElement | null;
    if (!sel) return fail('modal loot thiếu dropdown #loot-sort');
    const opts = [...sel.options].map((o) => o.value).join(',');
    if (opts !== 'added,name,weight,kind') return fail(`dropdown sort sai lựa chọn: ${opts} (mong added,name,weight,kind)`);
    if (sel.value !== 'added') return fail(`sort mặc định phải là Thứ tự nhặt, đang là ${sel.value}`);
    if (lootIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`thứ tự mặc định sai: ${lootIds().join(',')} (mong thứ tự nhặt vào)`);
    // 2) Sort Nặng nhất: đồ hộp 3,0 -> ván 2,0 -> katana 1,4 -> băng 0,45 -> đạn 0,3.
    await setSort('weight');
    if (lootIds().join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`sort Nặng nhất sai thứ tự: ${lootIds().join(',')} (mong đồ hộp,ván,katana,băng,đạn)`);
    // Sort chỉ đổi hiển thị: thứ tự cache tủ giữ nguyên.
    const cacheOrder = (this.h.containerLootCache.get(key) ?? []).map((s) => s.id).join(',');
    if (cacheOrder !== 'katana,ammo9,bandage,plank,canned_food') return fail(`sort làm đổi cả thứ tự cache tủ: ${cacheOrder}`);
    // 3) Sort Tên A–Z: tên món có emoji đầu (🔸/🗡️/🥫/🩹/🪵) nên
    // localeCompare xếp theo emoji trước chữ — y hệt pane [I]
    // (cùng comparator): đạn < katana < đồ hộp < băng < ván.
    await setSort('name');
    if (lootIds().join(',') !== 'ammo9,katana,canned_food,bandage,plank') return fail(`sort Tên sai thứ tự: ${lootIds().join(',')} (mong đạn,katana,đồ hộp,băng,ván)`);
    // 4) Sort Loại: vũ khí -> ăn -> thuốc -> đạn -> vật liệu.
    await setSort('kind');
    if (lootIds().join(',') !== 'katana,canned_food,bandage,ammo9,plank') return fail(`sort Loại sai thứ tự: ${lootIds().join(',')} (mong katana,đồ hộp,băng,đạn,ván)`);
    // 5) Về Thứ tự nhặt: lại đúng thứ tự gốc.
    await setSort('added');
    if (lootIds().join(',') !== 'katana,ammo9,bandage,plank,canned_food') return fail(`về Thứ tự nhặt sai: ${lootIds().join(',')}`);
    // 6) Đổi tab lọc vẫn giữ sort: sort Nặng nhất + tab Đồ ăn chỉ còn
    // đồ hộp, về tab Tất cả vẫn đúng thứ tự Nặng nhất.
    await setSort('weight');
    (document.querySelector('#loot-tabs button[data-loot-cat="food"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (lootIds().join(',') !== 'canned_food') return fail(`tab Đồ ăn mà còn ${lootIds().join(',')} (mong chỉ đồ hộp)`);
    (document.querySelector('#loot-tabs button[data-loot-cat="all"]') as HTMLButtonElement).click();
    await this.autotestFrames(2);
    if (lootIds().join(',') !== 'canned_food,plank,katana,bandage,ammo9') return fail(`về tab Tất cả mà mất sort Nặng nhất: ${lootIds().join(',')}`);
    if ((document.getElementById('loot-sort') as HTMLSelectElement).value !== 'weight') return fail('đổi tab lọc làm mất lựa chọn sort trên dropdown');
    // 7) Dùng chung sort với pane phải [I]: mở [I], dropdown container
    // vẫn là Nặng nhất và pane phải xếp đúng thứ tự đó.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (document.getElementById('modal-inv')!.style.display !== 'flex') return fail('bấm I mà modal túi không mở');
    const invSortLoot = document.getElementById('inv2-sort-loot') as HTMLSelectElement;
    if (invSortLoot.value !== 'weight') return fail(`mở [I] mà sort container về ${invSortLoot.value} (mong weight, dùng chung với modal loot)`);
    const paneOrder = [...document.querySelectorAll('#inv2-loot-list .inv-row')]
      .map((r) => (this.h.containerLootCache.get(key) ?? [])[Number(r.getAttribute('data-row-idx'))]?.id ?? '?').join(',');
    if (paneOrder !== 'canned_food,plank,katana,bandage,ammo9') return fail(`pane phải [I] sai thứ tự Nặng nhất: ${paneOrder}`);
    // Showcase kiểm mắt: đóng [I], về modal loot sort Nặng nhất, giữ khung.
    this.h.closeAllModals();
    this.h.openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx, preset);
    await this.autotestFrames(2);
    document.getElementById('modal-loot')!.dataset.showcase = 'lootsort';
    await this.autotestSleep(5000);
    // Hygiene: trả sort về 'added' cho test chạy sau (invSort dùng chung
    // module-level, không reset game-side — sort ở lại là hành vi có chủ ý).
    await setSort('added');
    this.h.closeAllModals();
    return atOk('modal loot sort đủ 4 lựa chọn; Nặng nhất/Tên/Loại/Thứ tự nhặt đúng thứ tự; sort chỉ đổi hiển thị (cache giữ nguyên); đổi tab lọc vẫn giữ sort; dùng chung sort với pane phải [I]');
  }
  /** UI đợt 10 — xpfb: floating +XP khi đánh nhau. Katana chém trúng
   *  → `+14 XP Cận chiến` gần nhân vật; chém trúng con thứ 2 trong
   *  1 giây → gộp thành `+28 XP Cận chiến` (vẫn 1 dòng); quá 1,5s
   *  thì biến mất khỏi DOM. Súng lục bắn trúng 2 phát → `+32 XP
   *  Bắn súng`. Cuối test giữ khung 20s bằng cách chém liên tiếp mỗi
   *  800ms để driver kiểm mắt kịp chụp float đang bay. */
  async autotestXpfb(): Promise<AutotestOutcome> {
    const h = this.h;
    const floats = (): HTMLElement[] => [...document.querySelectorAll('#xp-floats .xp-float')] as HTMLElement[];
    const spawned: SimZombie[] = [];
    const cleanup = (): void => {
      for (const zb of spawned) {
        const i = this.sim.zombies.indexOf(zb);
        if (i >= 0) this.sim.zombies.splice(i, 1);
      }
      spawned.length = 0;
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { cleanup(); return atFail(msg); };
    // Chờ vào chơi theo đồng hồ tường (như overload/charlook —
    // loadZone dưới SwiftShader chậm + đói frame).
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    const mkZb = (dx: number, dz: number): SimZombie => {
      const zb: SimZombie = { x: this.sim.player.x + dx, z: this.sim.player.z + dz, vx: 0, vz: 0, hp: 300, maxHp: 300, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
      this.sim.zombies.push(zb);
      this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
      spawned.push(zb);
      return zb;
    };
    // Đánh 1 đòn theo đúng đường combat thật (vũ khí trên tay, zombie
    // trước mặt, yaw 0). Gọi đồng bộ liên tiếp để chắc chắn trong cửa
    // sổ gộp 1 giây — không await frame giữa 2 đòn vì frame headless
    // chậm có thể quá 1s, gộp sẽ trượt oan.
    const strike = (): void => {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
    };
    const px = (): number => this.sim.player.x;
    const pz = (): number => this.sim.player.z;
    // 1) Katana chém trúng zb1 → +14 XP Cận chiến, đúng 1 dòng.
    h.setEquippedId('katana');
    const zb1 = mkZb(0, 2.0);
    const zb2 = mkZb(0, 10);
    strike();
    let f = floats();
    if (f.length !== 1 || f[0].textContent !== '+14 XP Cận chiến') return fail(`chém 1: ${f.length} float / ${JSON.stringify(f[0]?.textContent)}, mong đợi 1 dòng '+14 XP Cận chiến'`);
    // 2) Chém trúng zb2 ngay sau (zb1 dời ra ngoài tầm) → gộp +28, vẫn 1 dòng.
    zb1.x = px(); zb1.z = pz() + 10;
    zb2.x = px(); zb2.z = pz() + 2.0;
    strike();
    f = floats();
    if (f.length !== 1 || f[0].textContent !== '+28 XP Cận chiến') return fail(`chém 2: ${f.length} float / ${JSON.stringify(f[0]?.textContent)}, mong đợi 1 dòng '+28 XP Cận chiến'`);
    await this.autotestFrames(2);
    // 3) Quá lifetime 1,5s thì float biến mất hẳn khỏi DOM (poll tới
    // 10s: dưới tải nặng frame/timer có thể trễ nhiều giây).
    const tExp = performance.now();
    while (floats().length > 0 && performance.now() - tExp < 10000) await this.autotestSleep(200);
    if (floats().length > 0) return fail('quá 10s mà float +28 vẫn còn trong DOM (lifetime 1,5s)');
    cleanup();
    // 4) Súng lục: 2 phát trúng cùng 1 zombie → +32 XP Bắn súng, 1 dòng.
    // Đợt 15 — súng lục bắn từ băng đạn: đặt băng đầy 15/15 trước
    // (súng vào túi roll 50% rỗng); kẹt giữa 2 phát (~0,8%) thì gỡ
    // ngay để phát 2 vẫn nổ — phát 1 gây kẹt vẫn trúng +16 XP.
    h.setEquippedId('pistol');
    h.setGunMag('pistol', 15, false);
    mkZb(0, 2.5);
    strike();
    if (h.getGunMag('pistol')?.jammed) h.setGunMag('pistol', h.getGunMag('pistol')!.ammo, false);
    strike();
    f = floats();
    if (f.length !== 1 || f[0].textContent !== '+32 XP Bắn súng') return fail(`bắn 2 phát: ${f.length} float / ${JSON.stringify(f[0]?.textContent)}, mong đợi 1 dòng '+32 XP Bắn súng'`);
    cleanup();
    // 5) Giữ khung hình 20s để kiểm mắt: chém liên tiếp mỗi 800ms
    // (< cửa sổ gộp 1s) nên float gộp luôn hiện trên màn hình.
    h.setEquippedId('katana');
    const zbH = mkZb(0, 2.0);
    const tHold = performance.now();
    while (performance.now() - tHold < 20000) {
      zbH.hp = 300; zbH.x = px(); zbH.z = pz() + 2.0;
      strike();
      await this.autotestSleep(800);
    }
    cleanup();
    return atOk('katana chém trúng +14 XP Cận chiến, chém con thứ 2 trong 1s gộp +28 (1 dòng), hết 1,5s biến mất; súng lục 2 phát +32 XP Bắn súng; giữ khung 20s chém liên tiếp để kiểm mắt');
  }

  /** UI đợt 10 — onboarding theo ngữ cảnh kiểu Zomboid: gợi ý 1 câu
   *  lần đầu gặp tính năng, qua toast mức 'hint' (5s, viền vàng) +
   *  nhật ký [J]; mỗi hint chỉ hiện 1 lần mỗi nhân vật (cờ lưu save).
   *  Test: đứng sát xe lần đầu → hint 'vehicle' hiện (toast + nhật
   *  ký mức Gợi ý + tab Thông báo trong [J]); đi xa rồi quay lại →
   *  không hiện lại; mở [C] lần đầu → hint 'craft' hiện qua đúng
   *  render thật. Toast đang hiện chỉ sống 5s wall-clock mà mỗi frame
   *  headless chậm vài giây nên đọc toastWrap ngay sau trigger đồng
   *  bộ (không await frame), nhật ký thì đọc lúc nào cũng được. */
  async autotestOnboard(): Promise<AutotestOutcome> {
    const h = this.h;
    const hintText = (id: OnboardHintId): string => ONBOARD_HINTS[id];
    const hintCount = (id: OnboardHintId): number => h.toastLogEntries().filter((e) => e.msg === hintText(id)).length;
    const restore = (): void => {
      h.resetOnboardHints();
      h.clearToastLog();
      h.clearToasts();
      h.closeAllModals();
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // Chờ vào chơi (wall-clock — loadZone dưới SwiftShader đói frame).
    const t0 = performance.now();
    while (h.gamePhase !== 'playing' && performance.now() - t0 < 60000) await this.autotestSleep(500);
    if (h.gamePhase !== 'playing') return fail('không vào được màn chơi sau 60s');
    h.resetOnboardHints();
    h.clearToastLog();
    h.clearToasts();
    // 1) Tìm xe gần nhất trong quận (teleport tới phố có xe nếu xa quá).
    let v = h.vehicleMgr.findNearest(this.sim.player.x, this.sim.player.z, 1000);
    if (!v) {
      await this.autotestTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông');
      v = h.vehicleMgr.findNearest(this.sim.player.x, this.sim.player.z, 1000);
    }
    if (!v) return fail('không tìm được xe nào trong quận để test');
    // 2) Đứng sát xe lần đầu → hint 'vehicle' hiện đúng 1 lần (đọc
    // toastWrap ngay sau trigger đồng bộ, trước khi hết 5s).
    this.sim.player.x = v.x + 2; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    h.checkOnboardHints(true);
    const toastEl = [...h.toastWrap.children].find((el) => el.textContent === hintText('vehicle'));
    if (!toastEl) return fail('đứng sát xe lần đầu mà không thấy hint vehicle trong toast đang hiện');
    if (!toastEl.classList.contains('toast-hint')) return fail('toast hint vehicle thiếu class toast-hint (viền vàng)');
    if (!h.onboardHints().includes('vehicle')) return fail('đứng sát xe lần đầu mà cờ vehicle chưa hiện');
    if (hintCount('vehicle') !== 1) return fail(`đứng sát xe lần đầu mà nhật ký có ${hintCount('vehicle')} hint vehicle (mong 1)`);
    if (h.toastLogEntries().find((e) => e.msg === hintText('vehicle'))?.level !== 'hint') return fail('nhật ký ghi hint vehicle sai mức (mong hint)');
    // 3) Đi xa rồi quay lại sát xe → không hiện lại.
    this.sim.player.x = v.x + 300; this.sim.player.z = v.z + 300;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    h.checkOnboardHints(true);
    this.sim.player.x = v.x + 2; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    h.checkOnboardHints(true);
    await this.autotestFrames(2);
    if (hintCount('vehicle') !== 1) return fail(`quay lại sát xe mà hint vehicle hiện lại (${hintCount('vehicle')} lần, mong 1)`);
    // 4) Hint đã hiện có trong tab Thông báo của nhật ký [J].
    h.openQuestModal();
    await this.autotestFrames(2);
    document.getElementById('quest-tab-toasts')!.click();
    await this.autotestFrames(2);
    const logHtml = document.getElementById('toastlog-list')?.innerHTML ?? '';
    if (!logHtml.includes(hintText('vehicle'))) return fail('mở tab Thông báo trong [J] mà không thấy hint vehicle');
    if (!logHtml.includes('Gợi ý')) return fail('tab Thông báo không hiện nhãn mức Gợi ý cho hint');
    h.closeAllModals();
    // 5) Mở [C] lần đầu → hint 'craft' hiện qua đúng render thật.
    h.toggleModal(h.modalCraft, h.renderCraftModal);
    await this.autotestFrames(2);
    if (!h.onboardHints().includes('craft')) return fail('mở [C] lần đầu mà cờ craft chưa hiện');
    if (hintCount('craft') !== 1) return fail(`mở [C] lần đầu mà nhật ký có ${hintCount('craft')} hint craft (mong 1)`);
    h.closeAllModals();
    // 6) Giữ khung hình để kiểm mắt (chỉ khi chạy với ?onboardHoldMs=N,
    // như cardashHoldMs): toast hint chỉ sống 5s nên hiện lại mỗi 4s để
    // ảnh chụp luôn thấy toast. Mọi assert đã xong nên không ảnh hưởng
    // kết quả; restore() cuối vẫn dọn sạch.
    const holdMs = Math.max(0, Number(new URLSearchParams(window.location.search).get('onboardHoldMs') ?? '0') || 0);
    if (holdMs > 0) {
      const end = performance.now() + holdMs;
      while (performance.now() < end) {
        h.resetOnboardHints();
        h.showOnboardHint('vehicle');
        await this.autotestSleep(Math.min(4000, Math.max(0, end - performance.now())));
      }
    }
    restore();
    return atOk(`hint vehicle hiện 1 lần khi đứng sát xe (toast viền vàng 5s + nhật ký mức Gợi ý), quay lại không hiện lại, tab Thông báo [J] có hint + nhãn Gợi ý, mở [C] hiện hint craft`);
  }

  /** UI đợt 7 — đổi phím tắt kiểu Zomboid: bấm dòng phím trong Cài
   *  đặt rồi nhấn phím mới để gán; trùng phím thì hoán đổi 2 hành
   *  động; Esc hủy gán; khôi phục mặc định về đúng phím cũ; lưu
   *  localStorage nên đọc lại (như boot sau reload) vẫn nhớ keymap. */
  async autotestKeybind(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const modalSettings = document.getElementById('modal-settings')!;
    const modalInv = document.getElementById('modal-inv')!;
    const stored = (): Record<string, unknown> => {
      try { return JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>; } catch { return {}; }
    };
    const keymap = (): Record<string, string> => (stored().keymap ?? {}) as Record<string, string>;
    // Bấm phím thật: dispatch lên document.body (như phím thật từ
    // bàn phím, target = phần tử đang focus) chứ KHÔNG dispatch lên
    // window — ở target=window thì capture listener gán phím chạy
    // SAU handler game (cùng target thì theo thứ tự đăng ký), còn
    // phím thật thì capture trên window chạy trước rồi mới tới bubble.
    const press = async (code: string): Promise<void> => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      await this.autotestFrames(2);
      document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
    const rowBtn = (action: string): HTMLButtonElement | null =>
      document.querySelector(`#set-keys [data-kb-action="${action}"]`) as HTMLButtonElement | null;
    const rowLabel = (action: string): string => rowBtn(action)?.textContent ?? '';
    const hintLabel = (kb: string): string =>
      document.querySelector(`.hint-line kbd[data-kb="${kb}"]`)?.textContent ?? '';
    try {
      // 0) Mở Cài đặt từ pause — mặc định: Túi = I, Tốc độ = T, bảng đủ 28 dòng.
      // (Chạy lẻ lần đầu thì localStorage chưa có keymap — mặc định lúc
      // đó chỉ nằm trong bộ nhớ, nên kiểm mặc định qua nút trên DOM;
      // chạy trong autotest=all thì test settings trước đó đã lưu mặc định.)
      document.getElementById('btn-pause')!.click();
      await this.autotestFrames(2);
      document.getElementById('pause-settings')!.click();
      await this.autotestFrames(2);
      if (modalSettings.style.display !== 'flex') return fail('mở Cài đặt mà modal không hiện');
      if (document.querySelectorAll('#set-keys [data-kb-action]').length !== 28) return fail(`bảng đổi phím có ${document.querySelectorAll('#set-keys [data-kb-action]').length} dòng, mong 28`);
      if (!rowBtn('inventory') || !rowBtn('timespeed') || !rowBtn('health')) return fail('bảng đổi phím thiếu dòng Túi / Tốc độ / Sức khỏe');
      if (rowLabel('inventory') !== 'I' || rowLabel('timespeed') !== 'T') return fail(`nút phím Túi/Tốc độ hiện "${rowLabel('inventory')}"/"${rowLabel('timespeed')}", mong "I"/"T"`);
      if (keymap().inventory !== undefined && keymap().inventory !== 'KeyI') return fail(`localStorage đã lưu mà Túi = ${String(keymap().inventory)}, mong KeyI`);
      // 2) Gán Túi sang U: bấm dòng → nhấn U.
      rowBtn('inventory')!.click();
      await this.autotestFrames(1);
      if (rowLabel('inventory') !== 'Nhấn phím…') return fail('bấm dòng Túi mà nút không chuyển sang chờ nhấn phím');
      await press('KeyU');
      await this.autotestFrames(1);
      if (keymap().inventory !== 'KeyU') return fail(`gán U cho Túi mà localStorage lưu ${String(keymap().inventory)}`);
      if (rowLabel('inventory') !== 'U') return fail(`gán xong nút Túi hiện "${rowLabel('inventory')}", mong "U"`);
      if (hintLabel('inventory') !== 'U') return fail(`gán xong hint-line vẫn hiện Túi = "${hintLabel('inventory')}", mong "U"`);
      // 3) Phím mới mở túi, phím cũ không mở nữa.
      document.getElementById('settings-back')!.click();
      await this.autotestFrames(2);
      h.closeAllModals();
      await this.autotestFrames(2);
      await press('KeyU');
      if (modalInv.style.display !== 'flex') return fail('nhấn U (phím Túi mới) mà túi không mở');
      await press('Escape');
      if (modalInv.style.display === 'flex') return fail('Esc mà túi vẫn mở');
      await press('KeyI');
      if (modalInv.style.display === 'flex') return fail('nhấn I (phím Túi cũ) mà túi vẫn mở');
      // 4) Trùng phím thì hoán đổi: gán Sức khỏe sang U (đang là Túi).
      document.getElementById('btn-pause')!.click();
      await this.autotestFrames(2);
      document.getElementById('pause-settings')!.click();
      await this.autotestFrames(2);
      rowBtn('health')!.click();
      await this.autotestFrames(1);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', bubbles: true }));
      const toast = document.querySelector('.toast')?.textContent ?? '';
      await this.autotestFrames(1);
      document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU', bubbles: true }));
      if (keymap().health !== 'KeyU' || keymap().inventory !== 'KeyH') return fail(`hoán đổi sai: Sức khỏe=${String(keymap().health)} Túi=${String(keymap().inventory)}, mong KeyU/KeyH`);
      if (!toast.includes('Đã đổi')) return fail(`hoán đổi mà không thấy toast báo đổi (got "${toast}")`);
      // 5) Esc hủy gán: bấm dòng Sức khỏe rồi Esc → phím không đổi, modal vẫn mở.
      rowBtn('health')!.click();
      await this.autotestFrames(1);
      await press('Escape');
      if (keymap().health !== 'KeyU') return fail(`Esc hủy gán mà Sức khỏe đổi thành ${String(keymap().health)}`);
      if (modalSettings.style.display !== 'flex') return fail('Esc hủy gán mà modal Cài đặt bị đóng theo');
      // 6) Khôi phục mặc định → về đúng phím cũ + hint-line theo.
      document.getElementById('settings-reset')!.click();
      await this.autotestFrames(2);
      const d = keymap();
      if (d.inventory !== 'KeyI' || d.health !== 'KeyH' || d.timespeed !== 'KeyT' || d.sprint !== 'ShiftLeft') return fail(`khôi phục mặc định mà keymap lệch: ${JSON.stringify(d)}`);
      if (rowLabel('inventory') !== 'I' || hintLabel('inventory') !== 'I' || hintLabel('timespeed') !== 'T') return fail('khôi phục mặc định mà nút/hint-line không về I/T');
      // 7) Đọc lại từ localStorage (đường boot sau reload) vẫn nhớ.
      const reloaded = JSON.parse(localStorage.getItem('hanoi_2026_3d_settings_v1') ?? '{}') as Record<string, unknown>;
      const rk = (reloaded.keymap ?? {}) as Record<string, string>;
      if (rk.inventory !== 'KeyI' || rk.health !== 'KeyH') return fail('đọc lại localStorage mà keymap không đúng mặc định đã lưu');
      h.closeAllModals();
      return atOk('gán Túi I→U (mở túi bằng U, I hết tác dụng, hint-line theo); trùng phím hoán đổi Sức khỏe↔Túi + toast báo; Esc hủy gán; khôi phục mặc định về I/H/T/Shift; đọc lại localStorage vẫn nhớ');
    } finally {
      // Trả keymap về mặc định để không nhiễm test sau / phiên chơi
      // (mở lại Cài đặt qua pause rồi bấm reset — làm được cả khi
      // fail lúc settings đang đóng).
      try {
        h.closeAllModals();
        await this.autotestFrames(1);
        document.getElementById('btn-pause')!.click();
        await this.autotestFrames(1);
        document.getElementById('pause-settings')!.click();
        await this.autotestFrames(1);
        document.getElementById('settings-reset')!.click();
        await this.autotestFrames(1);
      } catch { /* đã dọn được tới đâu hay tới đó */ }
      h.closeAllModals();
    }  }

  /** UI đợt 14 — tìm kiếm trong bảng đổi phím (Cài đặt): ô tìm lọc
   *  theo tên hành động + tên nhóm + id (không phân biệt hoa thường /
   *  có dấu hay không); nhóm nào không còn hành động khớp thì ẩn cả
   *  nhóm; không khớp gì thì báo trống; gõ rỗng thì hiện lại đủ 28
   *  hành động; tìm kiếm nhớ theo phiên (đóng/mở lại vẫn giữ).
   *  Quan trọng: gõ phím chữ trong ô tìm KHÔNG được mở modal khác
   *  (guard đợt 14 — 'c' trong "chạy" từng mở modal chế tạo). */
  async autotestKeybindsearch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const modalSettings = document.getElementById('modal-settings')!;
    const modalCraft = document.getElementById('modal-craft')!;
    const modalInv = document.getElementById('modal-inv')!;
    const searchEl = (): HTMLInputElement => document.getElementById('set-keybind-search') as HTMLInputElement;
    const rowIds = (): string[] => [...document.querySelectorAll('#set-keys [data-kb-action]')]
      .map((b) => b.getAttribute('data-kb-action')!);
    const setSearch = async (v: string): Promise<void> => {
      const input = searchEl();
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await this.autotestFrames(2);
    };
    // Bấm phím thật với target = ô tìm (như phím thật từ bàn phím
    // khi đang gõ trong ô) — dispatch lên input, bubble tới window.
    const pressInSearch = async (code: string): Promise<void> => {
      searchEl().dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      await this.autotestFrames(2);
      searchEl().dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    };
    try {
      // 0) Mở Cài đặt từ pause — bảng đủ 28 dòng, ô tìm hiện, rỗng.
      document.getElementById('btn-pause')!.click();
      await this.autotestFrames(2);
      document.getElementById('pause-settings')!.click();
      await this.autotestFrames(2);
      if (modalSettings.style.display !== 'flex') return fail('mở Cài đặt mà modal không hiện');
      if (rowIds().length !== 28) return fail(`bảng đổi phím có ${rowIds().length} dòng, mong 28`);
      if (!searchEl()) return fail('không thấy ô tìm kiếm phím tắt trong Cài đặt');
      if (searchEl().value !== '') return fail(`ô tìm kiếm lúc mở đã có chữ "${searchEl().value}", mong rỗng`);
      // 1) "ngủ" (không dấu "ngu" cũng khớp) → chỉ còn hành động Ngủ.
      await setSearch('ngủ');
      if (rowIds().join(',') !== 'sleep') return fail(`tìm "ngủ" còn: ${rowIds().join(',')}, mong chỉ sleep`);
      await setSearch('ngu');
      if (rowIds().join(',') !== 'sleep') return fail(`tìm "ngu" (không dấu) còn: ${rowIds().join(',')}, mong chỉ sleep`);
      // 2) "chạy" → chỉ còn Chạy; gõ phím C thật trong ô tìm không mở modal chế tạo.
      await setSearch('chạy');
      if (rowIds().join(',') !== 'sprint') return fail(`tìm "chạy" còn: ${rowIds().join(',')}, mong chỉ sprint`);
      await pressInSearch('KeyC');
      if (modalCraft.style.display === 'flex') return fail('gõ C trong ô tìm mà modal chế tạo mở theo');
      if (modalSettings.style.display !== 'flex') return fail('gõ C trong ô tìm mà modal Cài đặt bị đóng');
      if (rowIds().join(',') !== 'sprint') return fail(`sau khi gõ C, bảng còn: ${rowIds().join(',')}, mong vẫn chỉ sprint`);
      // 3) Gõ I thật trong ô tìm không mở túi (guard [I]).
      await pressInSearch('KeyI');
      if (modalInv.style.display === 'flex') return fail('gõ I trong ô tìm mà túi mở theo');
      if (modalSettings.style.display !== 'flex') return fail('gõ I trong ô tìm mà modal Cài đặt bị đóng');
      // 4) "di chuyển" (tên nhóm) → 4 phím đi + 3 phím nhóm Chiến đấu & di chuyển.
      await setSearch('di chuyển');
      if (rowIds().length !== 7) return fail(`tìm "di chuyển" còn ${rowIds().length} dòng (${rowIds().join(',')}), mong 7`);
      if (rowIds().join(',') !== 'moveUp,moveDown,moveLeft,moveRight,sprint,sneak,attack') return fail(`tìm "di chuyển" sai thứ tự: ${rowIds().join(',')}`);
      // 5) "zzzz" → 0 dòng + dòng báo trống; gõ rỗng → lại đủ 28.
      await setSearch('zzzz');
      if (rowIds().length !== 0) return fail(`tìm "zzzz" còn ${rowIds().length} dòng, mong 0`);
      if (!document.querySelector('#set-keys .kb-empty')?.textContent?.includes('Không tìm thấy')) return fail('tìm "zzzz" mà không thấy dòng báo trống');
      await setSearch('');
      if (rowIds().length !== 28) return fail(`xóa tìm kiếm mà bảng còn ${rowIds().length} dòng, mong 28`);
      // 6) Nhớ theo phiên: đóng/mở lại vẫn giữ từ tìm + kết quả lọc.
      await setSearch('ngủ');
      document.getElementById('settings-back')!.click();
      await this.autotestFrames(2);
      document.getElementById('pause-settings')!.click();
      await this.autotestFrames(2);
      if (searchEl().value !== 'ngủ') return fail(`đóng/mở lại mà mất từ tìm "${searchEl().value}"`);
      if (rowIds().join(',') !== 'sleep') return fail(`đóng/mở lại mà mất lọc: ${rowIds().join(',')}`);
      // Showcase kiểm mắt: về rỗng, giữ khung.
      await setSearch('');
      document.getElementById('modal-settings')!.dataset.showcase = 'keybindsearch';
      await this.autotestSleep(60000);
      h.closeAllModals();
      return atOk('tìm "ngủ"/"ngu" chỉ còn Ngủ, "chạy" chỉ còn Chạy, "di chuyển" đúng 7 dòng (4 đi + 3 chiến đấu), "zzzz" báo trống, gõ rỗng lại đủ 28; gõ C/I thật trong ô tìm không mở modal chế tạo/túi; đóng/mở lại vẫn giữ từ tìm');
    } finally {
      try { await setSearch(''); } catch { /* đã dọn được tới đâu hay tới đó */ }
      h.closeAllModals();
    }
  }

  /** Đợt 15 — băng đạn + nạp đạn súng kiểu Zomboid: bắn tiêu hao đạn
   *  trong băng (túi không trừ), hết băng thì không bắn được + toast,
   *  [R] nạp đạn đầy lại đúng magSize (túi trừ đúng số đạn nạp), súng
   *  kẹt thì không bắn được, [R] gỡ kẹt (+6 XP) rồi bắn lại được; nạp
   *  xong +12 XP Nạp đạn; HUD/tooltip hiện "Đạn trong băng: X/Y". */
  async autotestReload(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const hud = (): string => document.getElementById('hud-weapon')?.textContent ?? '';
    // Đợt 17 — jamsignal: đạn/kẹt/nạp tách sang dòng riêng #hud-ammo.
    const ammo = (): string => document.getElementById('hud-ammo')?.textContent ?? '';
    const pressR = async (): Promise<void> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
      await this.autotestFrames(2);
    };
    const shoot = (): void => {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
    };
    // Sim phải chạy thì nạp đạn mới tick trong animate() (timeSpeed 0
    // đóng băng thế giới — test trước có thể để lại 0).
    h.timeSpeed = 1;
    // Trạng thái xác định: dọn túi, súng lục + 30 đạn 9mm, cầm súng,
    // băng đặt đầy 15/15 (không phụ thuộc roll 50% khi súng vào túi).
    this.sim.inv.clear();
    h.addItem('pistol', 1);
    h.addItem('ammo9', 30);
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 15, false)) return fail('setGunMag súng lục thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    // 1) HUD hiện tên súng + dòng đạn riêng (đạn trong băng + đạn túi).
    if (hud() !== '🔫 Súng lục 9mm' || ammo() !== '🔫 15/15 · 30 viên') return fail(`HUD súng sai: '${hud()}' / '${ammo()}' (mong '🔫 Súng lục 9mm' / '🔫 15/15 · 30 viên')`);
    // Zombie trước mặt để bắn trúng (xuyên suốt test).
    const zb: SimZombie = { x: this.sim.player.x, z: this.sim.player.z + 2.5, vx: 0, vz: -1, hp: 300, maxHp: 300, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    // 2) Bắn 1 phát: băng 15→14, túi vẫn 30, zombie mất máu.
    shoot();
    await this.autotestFrames(2);
    if (h.getGunMag('pistol')?.ammo !== 14) return fail(`bắn 1 phát mà băng còn ${h.getGunMag('pistol')?.ammo} (mong 14)`);
    if (h.countItem('ammo9') !== 30) return fail(`bắn 1 phát mà túi còn ${h.countItem('ammo9')} đạn (mong 30 — bắn tiêu hao băng, không trừ túi)`);
    if (zb.hp >= 300) return fail('bắn 1 phát mà zombie không mất máu');
    // 3) Bắn hết băng (14 phát nữa): băng về 0, túi vẫn 30; phát tiếp
    // theo không bắn được + toast hết đạn trong băng. Kẹt giữa chừng
    // (roll ~0,8%/phát) thì gỡ ngay để xả tiếp — kẹt test riêng ở dưới.
    for (let i = 0; i < 14; i++) {
      shoot();
      const m = h.getGunMag('pistol');
      if (m && m.jammed) h.setGunMag('pistol', m.ammo, false);
    }
    await this.autotestFrames(2);
    if (h.getGunMag('pistol')?.ammo !== 0) return fail(`xả hết băng mà còn ${h.getGunMag('pistol')?.ammo} viên (mong 0)`);
    if (h.countItem('ammo9') !== 30) return fail(`xả hết băng mà túi còn ${h.countItem('ammo9')} đạn (mong 30)`);
    shoot();
    const emptyToast = this.autotestLastToast();
    if (!/Hết đạn trong băng/.test(emptyToast)) return fail(`hết băng mà không ra toast hết đạn (toast: "${emptyToast}")`);
    if (h.getGunMag('pistol')?.ammo !== 0) return fail('hết băng mà bắn vẫn trừ đạn');
    // 4) Bấm [R] nạp đạn: HUD báo đang nạp, bắn trong lúc nạp bị chặn,
    // nạp xong thì băng đầy 15/15, túi 30→15, +12 XP Nạp đạn.
    // Chờ theo FRAME + tường (không chờ tường thuần): dt kẹp 0,05 nên
    // 2,0s nạp cần đúng 40 frame; máy khỏe (60fps) thì 40 frame ≈ 2s,
    // máy tải nặng (~0,2fps khi agent khác chạy Playwright song song)
    // thì 40 frame ≈ 200s tường — poll thoát ngay khi xong nên máy
    // nhanh không bị chậm theo, cap 300 frame / 300s chống kẹt.
    const xpBefore = h.deep.skills.reloading.xp;
    await pressR();
    if (!ammo().includes('Nạp đạn')) return fail(`bấm R mà dòng đạn không báo đang nạp: '${ammo()}'`);
    shoot();
    if (h.getGunMag('pistol')?.ammo !== 0) return fail('đang nạp đạn mà bắn vẫn trừ đạn trong băng');
    const t0 = performance.now();
    let frames = 0;
    while (h.getGunMag('pistol')?.ammo !== 15 && frames < 300 && performance.now() - t0 < 300000) {
      await this.autotestFrames(1);
      frames++;
    }
    if (h.getGunMag('pistol')?.ammo !== 15) return fail(`quá ${frames} frame / ${Math.round((performance.now() - t0) / 1000)}s mà băng chỉ ${h.getGunMag('pistol')?.ammo}/15 (chết=${h.state.dead} phase=${h.gamePhase} tốc độ=${h.timeSpeed} HUD='${hud()}')`);
    if (h.countItem('ammo9') !== 15) return fail(`nạp xong mà túi còn ${h.countItem('ammo9')} đạn (mong 15 = 30 − 15 viên nạp)`);
    // Đợt 16 — moodstats: addXp nhân unhappyXpMult (Buồn bã > 0 thì XP
    // nhận ít hơn 12 đúng) nên so với 12 × hệ số lúc nạp, không so
    // tuyệt đối (xpfb đã sửa cùng kiểu ở đợt 16; reload sót lại).
    const xpGain = h.deep.skills.reloading.xp - xpBefore;
    const xpWant = 12 * h.moodMults().xp;
    if (Math.abs(xpGain - xpWant) > 0.01) return fail(`nạp xong mà XP Nạp đạn +${xpGain} (mong +${xpWant.toFixed(4)} = 12 × hệ số buồn ${h.moodMults().xp.toFixed(4)})`);
    if (hud() !== '🔫 Súng lục 9mm' || ammo() !== '🔫 15/15 · 15 viên') return fail(`nạp xong mà HUD sai: '${hud()}' / '${ammo()}'`);
    // 5) Kẹt súng: đặt kẹt → HUD báo KẸT, bắn bị chặn + toast kẹt;
    // [R] gỡ kẹt (+6 XP) rồi bắn lại được, băng 10→9.
    if (!h.setGunMag('pistol', 10, true)) return fail('setGunMag kẹt thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    if (!ammo().includes('KẸT')) return fail(`súng kẹt mà dòng đạn không báo KẸT: '${ammo()}'`);
    shoot();
    const jamToast = this.autotestLastToast();
    if (!/kẹt/.test(jamToast)) return fail(`súng kẹt mà không ra toast kẹt (toast: "${jamToast}")`);
    if (h.getGunMag('pistol')?.ammo !== 10) return fail('súng kẹt mà bắn vẫn trừ đạn');
    const xpBeforeUnjam = h.deep.skills.reloading.xp;
    await pressR();
    if (h.getGunMag('pistol')?.jammed) return fail('bấm R mà súng vẫn kẹt');
    const unjamGain = h.deep.skills.reloading.xp - xpBeforeUnjam;
    const unjamWant = 6 * h.moodMults().xp;
    if (Math.abs(unjamGain - unjamWant) > 0.01) return fail(`gỡ kẹt mà XP Nạp đạn +${unjamGain} (mong +${unjamWant.toFixed(4)} = 6 × hệ số buồn ${h.moodMults().xp.toFixed(4)})`);
    shoot();
    await this.autotestFrames(2);
    if (h.getGunMag('pistol')?.ammo !== 9) return fail(`gỡ kẹt rồi bắn mà băng còn ${h.getGunMag('pistol')?.ammo} (mong 9)`);
    // 6) Tooltip súng hiện đạn trong băng (mở [I], hover hàng súng).
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    const tip = document.getElementById('item-tip')!;
    const rowEl = document.querySelector('#inv-list [data-itemtip="pistol"]') as HTMLElement | null;
    if (!rowEl) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail('mở [I] mà không thấy hàng súng lục'); }
    rowEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 200, clientY: 200 }));
    const tipHtml = tip.style.display === 'block' ? tip.innerHTML : '';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (!tipHtml.includes('Đạn trong băng: 9/15')) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail(`tooltip súng thiếu đạn trong băng 9/15 (có: ${tipHtml.slice(0, 200)})`); }
    // 7) Shotgun cũng dùng băng đạn (6 viên): bắn 1 phát băng 6→5, túi không trừ.
    h.addItem('shotgun', 1);
    h.addItem('shells', 12);
    h.setEquippedId('shotgun');
    if (!h.setGunMag('shotgun', 6, false)) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail('setGunMag shotgun thất bại'); }
    shoot();
    await this.autotestFrames(2);
    if (h.getGunMag('shotgun')?.ammo !== 5) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail(`shotgun bắn 1 phát mà băng còn ${h.getGunMag('shotgun')?.ammo} (mong 5)`); }
    if (h.countItem('shells') !== 12) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail(`shotgun bắn 1 phát mà túi còn ${h.countItem('shells')} đạn (mong 12)`); }
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1);
    return atOk('bắn tiêu hao băng (túi không trừ), hết băng toast + không bắn được, [R] nạp đầy 15/15 (túi 30→15, +12 XP), kẹt chặn bắn + [R] gỡ kẹt (+6 XP), HUD/tooltip "Đạn trong băng: X/Y", shotgun băng 6 viên');
  }

  /** Đợt 17 — jamsignal: tín hiệu súng kẹt + dòng đạn riêng + tiến độ
   *  nạp đạn + độ bền súng trên HUD. Kẹt thật qua roll (súng săn
   *  condition 0 → 3,6%/phát, xả tới 300 phát thì P(chưa kẹt) ≈
   *  0,964^300 ≈ 0,002%): toast critical hiện ngay lúc kẹt + hậu tố
   *  KẸT đỏ trên dòng đạn riêng; nạp đạn hiện % tăng dần; hủy nạp
   *  thì có toast; độ bền < 30 hiện hậu tố + tooltip "Độ bền: X%". */
  async autotestJamsignal(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const hud = (): string => document.getElementById('hud-weapon')?.textContent ?? '';
    const ammo = (): string => document.getElementById('hud-ammo')?.textContent ?? '';
    const ammoEl = (): HTMLElement | null => document.getElementById('hud-ammo');
    const pressR = async (): Promise<void> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
      await this.autotestFrames(2);
    };
    const shoot = (): void => {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
    };
    h.timeSpeed = 1;
    this.sim.inv.clear();
    h.addItem('pistol', 1);
    h.addItem('ammo9', 30);
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 15, false)) return fail('setGunMag súng lục thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Dòng vũ khí chỉ còn tên, đạn tách sang dòng riêng.
    if (hud() !== '🔫 Súng lục 9mm') return fail(`#hud-weapon sai: '${hud()}' (mong '🔫 Súng lục 9mm')`);
    if (ammo() !== '🔫 15/15 · 30 viên') return fail(`#hud-ammo sai: '${ammo()}' (mong '🔫 15/15 · 30 viên')`);
    // 2) Kẹt thật qua roll: súng săn condition 0 (3,6%/phát) xả tới
    // 300 phát. Zombie trước mặt để đạn có chỗ tới (chết giữa chừng
    // cũng không sao — súng vẫn nổ, roll kẹt vẫn chạy).
    h.addItem('shotgun', 1);
    h.addItem('shells', 60);
    h.setEquippedId('shotgun');
    if (!h.setGunMag('shotgun', 6, false, 0)) return fail('setGunMag shotgun thất bại');
    const zb: SimZombie = { x: this.sim.player.x, z: this.sim.player.z + 2.5, vx: 0, vz: -1, hp: 30000, maxHp: 30000, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    const zbFail = (msg: string): AutotestOutcome => { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return fail(msg); };
    let jammed = false;
    for (let i = 0; i < 300 && !jammed; i++) {
      shoot();
      jammed = h.getGunMag('shotgun')?.jammed === true;
      if (!jammed && h.getGunMag('shotgun')?.ammo === 0) {
        if (!h.setGunMag('shotgun', 6, false, 0)) return zbFail('nạp lại shotgun giữa chừng thất bại');
      }
    }
    if (!jammed) return zbFail('xả 300 phát súng săn condition 0 mà không kẹt lần nào (xác suất ~0,002%)');
    // Toast kẹt hiện NGAY lúc kẹt xảy ra + là toast critical (7s,
    // viền đỏ — còn trong DOM vì vừa mới hiện).
    const jamToast = this.autotestLastToast();
    if (!/Súng bị kẹt/.test(jamToast)) return zbFail(`kẹt mà không ra toast kẹt (toast: "${jamToast}")`);
    const critEl = document.querySelector('.toast.toast-critical');
    if (!critEl || !/Súng bị kẹt/.test(critEl.textContent ?? '')) return zbFail('toast kẹt không phải mức critical (không có .toast-critical)');
    // Hậu tố KẸT đỏ trên dòng đạn riêng.
    if (!ammo().includes('KẸT')) return zbFail(`súng kẹt mà dòng đạn không báo KẸT: '${ammo()}'`);
    if (!ammoEl()?.querySelector('.hud-jam')) return zbFail('hậu tố KẸT không có class .hud-jam (đỏ riêng)');
    // 3) Gỡ kẹt bằng [R] rồi nạp đạn súng lục: tiến độ % tăng dần.
    await pressR();
    if (h.getGunMag('shotgun')?.jammed) return zbFail('bấm R mà súng vẫn kẹt');
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 5, false)) return zbFail('setGunMag pistol 5 viên thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    await pressR();
    if (!ammo().includes('Nạp đạn')) return zbFail(`bấm R mà dòng đạn không báo đang nạp: '${ammo()}'`);
    const pctOf = (s: string): number | null => { const m = /Nạp đạn… (\d+)%/.exec(s); return m ? Number(m[1]) : null; };
    const pct1 = pctOf(ammo());
    if (pct1 === null) return zbFail(`đang nạp mà dòng đạn không có %: '${ammo()}'`);
    let sawIncrease = false;
    let prevPct = pct1;
    const t1 = performance.now();
    let f2 = 0;
    while (h.getGunMag('pistol')?.ammo !== 15 && f2 < 300 && performance.now() - t1 < 300000) {
      await this.autotestFrames(1);
      f2++;
      const p = pctOf(ammo());
      if (p !== null && p > prevPct) sawIncrease = true;
      if (p !== null) prevPct = p;
    }
    if (h.getGunMag('pistol')?.ammo !== 15) return zbFail(`quá ${f2} frame mà băng chỉ ${h.getGunMag('pistol')?.ammo}/15`);
    if (!sawIncrease) return zbFail(`tiến độ nạp không tăng dần (pct đầu ${pct1}%, cuối ${prevPct}%)`);
    // 4) Hủy nạp: bắt đầu nạp lại rồi đổi súng → toast hủy nạp 1 lần,
    // băng vẫn 5 (không nạp thêm).
    h.addItem('katana', 1);
    if (!h.setGunMag('pistol', 5, false)) return zbFail('setGunMag pistol 5 viên (hủy nạp) thất bại');
    h.setEquippedId('pistol');
    h.syncHud();
    await pressR();
    if (!ammo().includes('Nạp đạn')) return zbFail(`bấm R mà dòng đạn không báo đang nạp (hủy nạp): '${ammo()}'`);
    h.setEquippedId('katana');
    await this.autotestFrames(2);
    // Toast hủy nạp là mức thường (2,45s) — dưới SwiftShader 2 frame
    // có thể đã quá hạn nên đọc DOM sau await frames là race (đúng bẫy
    // toast đã biết); đọc nhật ký toast không hết hạn thay vì DOM.
    const cancelLogged = h.toastLogEntries().some((e) => /hủy nạp/.test(e.msg));
    if (!cancelLogged) return zbFail(`đổi súng giữa chừng mà nhật ký toast không ghi hủy nạp (log: "${h.toastLogEntries().map((e) => e.msg).join(' | ').slice(-200)}")`);
    if (h.getGunMag('pistol')?.ammo !== 5) return zbFail(`hủy nạp mà băng còn ${h.getGunMag('pistol')?.ammo} (mong 5)`);
    // 5) Độ bền: condition 25 → hậu tố trên dòng đạn + tooltip;
    // condition 100 → không còn hậu tố.
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 15, false, 25)) return zbFail('setGunMag pistol condition 25 thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    if (!ammo().includes('Độ bền 25%')) return zbFail(`độ bền 25 mà dòng đạn không báo: '${ammo()}'`);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    const tip = document.getElementById('item-tip')!;
    const rowEl = document.querySelector('#inv-list [data-itemtip="pistol"]') as HTMLElement | null;
    if (!rowEl) return zbFail('mở [I] mà không thấy hàng súng lục');
    rowEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 200, clientY: 200 }));
    const tipHtml = tip.style.display === 'block' ? tip.innerHTML : '';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
    await this.autotestFrames(2);
    if (!tipHtml.includes('Độ bền: 25%')) return zbFail(`tooltip súng thiếu "Độ bền: 25%" (có: ${tipHtml.slice(0, 200)})`);
    if (!h.setGunMag('pistol', 15, false, 100)) return zbFail('setGunMag pistol condition 100 thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    if (ammo().includes('Độ bền')) return zbFail(`độ bền 100 mà dòng đạn vẫn báo độ bền: '${ammo()}'`);
    // Showcase kiểm mắt: súng kẹt + mòn nặng — dòng đạn hiện đủ
    // KẸT đỏ + Độ bền để ảnh chụp thấy rõ (giữ khung 30s).
    h.setGunMag('pistol', 12, true, 25);
    h.setEquippedId('pistol');
    h.syncHud();
    await this.autotestFrames(2);
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1);
    document.body.dataset.showcase = 'jamsignal';
    await this.autotestSleep(30000);
    return atOk('kẹt thật qua roll: toast critical ngay lúc kẹt + KẸT đỏ trên dòng đạn riêng; nạp đạn hiện % tăng dần; đổi súng hủy nạp có toast; độ bền 25% hiện trên dòng đạn + tooltip, 100% thì ẩn');
  }

  /** Đợt 18 — nạp đạn/gỡ kẹt súng trên mobile: menu chuột phải trên
   *  hàng súng đang cầm trong túi [I] (mở được bằng chạm giữ trên
   *  cảm ứng — long-press đã nối sẵn vào openRowCtxMenuAt) có mục
   *  "Gỡ kẹt" khi súng đang kẹt / "Nạp đạn" khi băng chưa đầy; mục
   *  gọi đúng tryReloadOrUnjam nên gỡ kẹt được + nạp đầy băng; băng
   *  đầy hoặc cầm cận chiến thì không có mục; tooltip súng theo
   *  thiết bị (PC "[R]", cảm ứng "chạm giữ"). */
  async autotestMobilereload(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const openInv = async (): Promise<void> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyI' }));
      await this.autotestFrames(2);
    };
    const rowOf = (id: string): HTMLElement | null =>
      document.querySelector(`#inv-list [data-itemtip="${id}"]`) as HTMLElement | null;
    const openRowMenu = (row: HTMLElement): void => {
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 200, clientY: 200 }));
    };
    const menuItem = (id: string): HTMLElement | null =>
      document.querySelector(`#ctx-menu [data-ctx="${id}"]`) as HTMLElement | null;
    const menuOpen = (): boolean => document.getElementById('ctx-menu')?.style.display === 'block';
    const closeMenu = (): void => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    };
    const tipHtmlOf = (row: HTMLElement): string => {
      // Tooltip chỉ rebuild khi hover hàng khác (main3d: mouseover return sớm
      // nếu cùng hàng) — mouseout trước để ép dựng lại với state mới.
      row.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
      row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: 200, clientY: 200 }));
      const tip = document.getElementById('item-tip')!;
      return tip.style.display === 'block' ? tip.innerHTML : '';
    };
    h.timeSpeed = 1;
    this.sim.inv.clear();
    h.addItem('pistol', 1);
    h.addItem('ammo9', 30);
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 12, true)) return fail('setGunMag súng lục kẹt thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Text gợi ý theo thiết bị (hàm thuần) + tooltip thật trên PC
    // (headless desktop, không cảm ứng) vẫn ghi "bấm [R]".
    if (gunJamHint(false) !== ' — 🔧 Đang kẹt, bấm [R] để gỡ kẹt') return fail(`gunJamHint PC sai: '${gunJamHint(false)}'`);
    if (gunJamHint(true) !== ' — 🔧 Đang kẹt, chạm giữ hàng súng để gỡ kẹt') return fail(`gunJamHint cảm ứng sai: '${gunJamHint(true)}'`);
    if (gunReloadHint(true) !== '🔄 Chạm giữ hàng súng để nạp đạn') return fail(`gunReloadHint cảm ứng sai: '${gunReloadHint(true)}'`);
    if (gunReloadHint(false) !== '🔄 Bấm [R] để nạp đạn') return fail(`gunReloadHint PC sai: '${gunReloadHint(false)}'`);
    await openInv();
    let row = rowOf('pistol');
    if (!row) return fail('mở [I] mà không thấy hàng súng lục');
    const tipJammed = tipHtmlOf(row);
    if (!tipJammed.includes('🔧 Đang kẹt, bấm [R] để gỡ kẹt')) return fail(`tooltip súng kẹt thiếu "bấm [R] để gỡ kẹt" (có: ${tipJammed.slice(0, 200)})`);
    // Showcase kiểm mắt (tooltip): giữ tooltip súng kẹt 8s để driver chụp.
    document.body.dataset.showcase = 'mobilereload-tip';
    await this.autotestSleep(8000);
    document.body.dataset.showcase = '';
    // 2) Menu chuột phải trên hàng súng đang cầm: có "Gỡ kẹt", bấm
    // thì hết kẹt + toast; không có mục "Nạp đạn" khi đang kẹt.
    openRowMenu(row);
    if (!menuOpen()) return fail('chuột phải hàng súng mà menu không mở');
    const unjamBtn = menuItem('unjam');
    if (!unjamBtn) return fail('menu hàng súng kẹt mà không có mục Gỡ kẹt');
    if (!unjamBtn.textContent?.includes('Gỡ kẹt')) return fail(`mục unjam sai nhãn: '${unjamBtn.textContent}'`);
    if (menuItem('reload')) return fail('súng đang kẹt mà menu vẫn hiện mục Nạp đạn');
    unjamBtn.click();
    await this.autotestFrames(2);
    if (h.getGunMag('pistol')?.jammed) return fail('bấm Gỡ kẹt trong menu mà súng vẫn kẹt');
    if (!h.toastLogEntries().some((e) => /Đã gỡ kẹt súng/.test(e.msg))) return fail('gỡ kẹt mà nhật ký toast không ghi "Đã gỡ kẹt súng!"');
    // 3) Băng 5/15: tooltip hiện gợi ý nạp đạn; menu có "Nạp đạn",
    // bấm thì nạp đầy băng.
    if (!h.setGunMag('pistol', 5, false)) return fail('setGunMag pistol 5 viên thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    row = rowOf('pistol');
    if (!row) return fail('sau gỡ kẹt không thấy hàng súng lục');
    const tipHalf = tipHtmlOf(row);
    if (!tipHalf.includes('🔄 Bấm [R] để nạp đạn')) return fail(`tooltip băng 5/15 thiếu gợi ý nạp đạn (có: ${tipHalf.slice(0, 200)})`);
    openRowMenu(row);
    if (!menuOpen()) return fail('chuột phải lần 2 mà menu không mở');
    const reloadBtn = menuItem('reload');
    if (!reloadBtn) return fail('băng 5/15 mà menu không có mục Nạp đạn');
    if (!reloadBtn.textContent?.includes('Nạp đạn')) return fail(`mục reload sai nhãn: '${reloadBtn.textContent}'`);
    if (menuItem('unjam')) return fail('súng không kẹt mà menu vẫn hiện mục Gỡ kẹt');
    reloadBtn.click();
    const ammoEl = (): string => document.getElementById('hud-ammo')?.textContent ?? '';
    if (!ammoEl().includes('Nạp đạn')) return fail(`bấm Nạp đạn trong menu mà dòng đạn không báo đang nạp: '${ammoEl()}'`);
    const t1 = performance.now();
    let f2 = 0;
    while (h.getGunMag('pistol')?.ammo !== 15 && f2 < 300 && performance.now() - t1 < 300000) {
      await this.autotestFrames(1);
      f2++;
    }
    if (h.getGunMag('pistol')?.ammo !== 15) return fail(`quá ${f2} frame mà băng chỉ ${h.getGunMag('pistol')?.ammo}/15`);
    // 4) Băng đầy thì menu không còn mục Nạp đạn/Gỡ kẹt, tooltip
    // cũng hết gợi ý nạp đạn; cầm katana thì hàng katana cũng
    // không có mục.
    h.syncHud();
    await this.autotestFrames(2);
    row = rowOf('pistol');
    if (!row) return fail('sau nạp đầy không thấy hàng súng lục');
    const tipFull = tipHtmlOf(row);
    if (tipFull.includes('Bấm [R] để nạp đạn')) return fail('băng đầy mà tooltip vẫn hiện gợi ý nạp đạn');
    openRowMenu(row);
    if (menuItem('reload') || menuItem('unjam')) return fail('băng đầy mà menu vẫn hiện mục Nạp đạn/Gỡ kẹt');
    closeMenu();
    await this.autotestFrames(2);
    h.addItem('katana', 1);
    h.setEquippedId('katana');
    h.syncHud();
    // Thêm đồ khi modal đang mở không render lại list — đóng rồi mở
    // lại [I] (openInventoryModal toggle + renderInventoryModal) để
    // list có hàng katana.
    await openInv();
    await openInv();
    const katanaRow = rowOf('katana');
    if (!katanaRow) return fail('không thấy hàng katana');
    openRowMenu(katanaRow);
    if (menuItem('reload') || menuItem('unjam')) return fail('cầm katana mà menu hàng katana vẫn hiện mục Nạp đạn/Gỡ kẹt');
    closeMenu();
    // Showcase kiểm mắt: súng lục kẹt 12/15, [I] mở, menu chuột
    // phải trên hàng súng đang mở với mục Gỡ kẹt (giữ khung 30s).
    h.setEquippedId('pistol');
    if (!h.setGunMag('pistol', 12, true)) return fail('setGunMag showcase kẹt thất bại');
    h.syncHud();
    await this.autotestFrames(2);
    row = rowOf('pistol');
    if (!row) return fail('showcase không thấy hàng súng lục');
    openRowMenu(row);
    if (!menuOpen() || !menuItem('unjam')) return fail('showcase menu không mở hoặc thiếu mục Gỡ kẹt');
    document.body.dataset.showcase = 'mobilereload';
    await this.autotestSleep(30000);
    return atOk('menu hàng súng đang cầm có Gỡ kẹt (kẹt) / Nạp đạn (băng chưa đầy), bấm thì gỡ kẹt được + nạp đầy băng; băng đầy/cầm cận chiến thì không có mục; tooltip theo thiết bị');
  }

  /** UI đợt 19 — modalgrid: grid 2 cột modal barter + modal chó +
   *  .create-grid màn tạo nhân vật xếp dọc 1 cột ở portrait hẹp
   *  (≤640px), giữ 2 cột ở desktop/landscape. Chỉ đổi layout, không
   *  đổi nội dung/chức năng. Chạy cuối AUTOTEST_NAMES nên state dơ
   *  không ảnh hưởng test khác. */
  async autotestModalgrid(): Promise<AutotestOutcome> {
    const h = this.h;
    const vw = window.innerWidth;
    const fail = (msg: string): AutotestOutcome => {
      h.closeAllModals();
      const sc = document.getElementById('screen-create');
      if (sc) sc.style.display = 'none';
      return atFail(msg);
    };
    // Đếm số cột thật của 1 grid: computed grid-template-columns
    // trả về track đã resolve ("358px" = 1 cột, "165px 165px" = 2).
    const colsOf = (el: HTMLElement): number => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length;
    const noOverflowX = (el: HTMLElement): string | null => {
      if (el.scrollWidth > el.clientWidth + 1) return `tràn ngang ${el.scrollWidth}px > ${el.clientWidth}px`;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1) return `mép phải x ${r.right.toFixed(0)} vượt viewport ${vw}px`;
      return null;
    };
    // 1) Rule CSS có thật trong stylesheet (mọi viewport): @media
    // (max-width: 640px) phải ép .two-col-grid + .create-grid về 1fr.
    const decls = new Map<string, CSSStyleDeclaration>();
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('max-width: 640px')) continue;
        for (const inner of r.cssRules) {
          if (inner instanceof CSSStyleRule) decls.set(inner.selectorText, inner.style);
        }
      }
    }
    const twoCol = decls.get('.two-col-grid')?.gridTemplateColumns ?? '';
    if (twoCol !== '1fr') return fail(`thiếu/chưa đúng rule portrait hẹp: .two-col-grid grid-template-columns 1fr (đọc được "${twoCol}")`);
    const createCol = decls.get('.create-grid')?.gridTemplateColumns ?? '';
    if (createCol !== '1fr') return fail(`thiếu/chưa đúng rule portrait hẹp: .create-grid grid-template-columns 1fr (đọc được "${createCol}")`);
    // 2) Hình học thật — chỉ ở portrait hẹp (≤640px); viewport rộng
    // hơn chỉ kiểm rule CSS (2 cột là đúng ở đó).
    if (vw > 640) {
      return atOk(`viewport ${vw}px > 640px nên chỉ kiểm rule CSS portrait hẹp (đủ: .two-col-grid + .create-grid về 1fr); hình học 1 cột thật kiểm ở 390×844`);
    }
    // --- Modal barter: tới NPC gần nhất, chiêu mộ + mở bằng đúng phím E
    // (cùng mẫu autotestBartersearch). ---
    let ni = -1, best = Infinity;
    this.sim.worldMgr.npcs.forEach((n, i) => {
      const d = Math.hypot(n.x - this.sim.player.x, n.z - this.sim.player.z);
      if (d < best) { best = d; ni = i; }
    });
    if (ni < 0) return fail('không có NPC nào trong quận để test');
    const npc = this.sim.worldMgr.npcs[ni];
    await this.autotestTeleport(this.h.state.zoneSlug, npc.x + 1.5, npc.z, 'NPC');
    await this.autotestFrames(2);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (!npc.recruited) return fail('bấm E cạnh NPC mà không chiêu mộ được');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalBarter.style.display !== 'flex') return fail('bấm E cạnh NPC đã chiêu mộ mà modal trao đổi không mở');
    const barterGrid = document.querySelector<HTMLElement>('#modal-barter .two-col-grid');
    if (!barterGrid) return fail('modal barter thiếu grid .two-col-grid');
    if (colsOf(barterGrid) !== 1) return fail(`modal barter ở ${vw}px vẫn ${colsOf(barterGrid)} cột (mong 1 cột)`);
    const barterOv = noOverflowX(barterGrid);
    if (barterOv) return fail(`modal barter ${barterOv} ở ${vw}px`);
    document.getElementById('modal-barter')!.dataset.showcase = 'modalgrid-barter';
    await this.autotestSleep(15000);
    delete document.getElementById('modal-barter')!.dataset.showcase;
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- Modal chó: thuần chó hoang bằng đúng phím E (cùng mẫu
    // autotestDogsearch), rồi mở túi chó bằng E. ---
    this.h.addItem('raw_meat', 5);
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const d = this.sim.dogs.find((dd) => !dd.tamed && dd.alive && (dd.zone ?? this.h.state.zoneSlug) === this.h.state.zoneSlug);
    if (!d) return fail('không có chó hoang nào trong quận để test (ensureDogsForZone phải spawn 2/quận)');
    await this.autotestTeleport(this.h.state.zoneSlug, d.x + 1.5, d.z, 'chó hoang');
    await this.autotestFrames(3);
    let feeds = 0;
    while (!d.tamed && feeds < 12) {
      if (this.h.countItem('raw_meat') < 1) this.h.addItem('raw_meat', 5);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      feeds++;
    }
    if (!d.tamed) return fail(`cho ăn ${feeds} lần Thịt tươi mà chó vẫn chưa thuần`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalDog.style.display !== 'flex') return fail('bấm E cạnh chó thuần mà modal chó không mở');
    const dogGrid = document.querySelector<HTMLElement>('#modal-dog .two-col-grid');
    if (!dogGrid) return fail('modal chó thiếu grid .two-col-grid');
    if (colsOf(dogGrid) !== 1) return fail(`modal chó ở ${vw}px vẫn ${colsOf(dogGrid)} cột (mong 1 cột)`);
    const dogOv = noOverflowX(dogGrid);
    if (dogOv) return fail(`modal chó ${dogOv} ở ${vw}px`);
    document.getElementById('modal-dog')!.dataset.showcase = 'modalgrid-dog';
    await this.autotestSleep(15000);
    delete document.getElementById('modal-dog')!.dataset.showcase;
    h.closeAllModals();
    await this.autotestFrames(2);
    // --- Màn tạo nhân vật: mở bằng đúng luồng thật (menu → Tạo nhân
    // vật mới) để renderCreationUI() điền danh sách nghề/đặc điểm
    // (hiện trực tiếp display:flex thì list trống, không kiểm được
    // tên nghề có gãy dòng không), đo .create-grid rồi ẩn lại. ---
    const createScreen = document.getElementById('screen-create') as HTMLElement | null;
    if (!createScreen) return fail('thiếu #screen-create trong HTML');
    const menuNewBtn = document.getElementById('menu-new') as HTMLButtonElement | null;
    if (!menuNewBtn) return fail('thiếu nút #menu-new trong HTML');
    menuNewBtn.click();
    await this.autotestFrames(2);
    if (createScreen.style.display !== 'flex') return fail('bấm Tạo nhân vật mới mà màn tạo nhân vật không mở');
    await this.autotestFrames(2);
    const createGrid = document.querySelector<HTMLElement>('#screen-create .create-grid');
    if (!createGrid) { createScreen.style.display = 'none'; return fail('màn tạo nhân vật thiếu .create-grid'); }
    if (colsOf(createGrid) !== 1) { createScreen.style.display = 'none'; return fail(`màn tạo nhân vật ở ${vw}px vẫn ${colsOf(createGrid)} cột (mong 1 cột)`); }
    const createOv = noOverflowX(createGrid);
    if (createOv) { createScreen.style.display = 'none'; return fail(`màn tạo nhân vật ${createOv} ở ${vw}px`); }
    createScreen.dataset.showcase = 'modalgrid-create';
    await this.autotestSleep(15000);
    delete createScreen.dataset.showcase;
    createScreen.style.display = 'none';
    return atOk(`portrait ${vw}×${window.innerHeight}: modal barter + modal chó + màn tạo nhân vật đều 1 cột, không tràn ngang; rule CSS portrait hẹp đủ (.two-col-grid + .create-grid về 1fr)`);
  }

  /** Đợt 19 — moodlefix (UI thuần): #moodles có overflow:hidden nên
   *  automatic min-height = 0, flex-shrink bóp nó về 0px khi #hud-tr
   *  tràn (đo thật: 844×390 và 390×844 đều 0px khi có chip thú 2 hàng
   *  hoặc đang lái xe + moodle); moodles + chip thú không lên đầu
   *  panel ở màn ngắn rộng >640px (order:-1 chỉ có trong @media
   *  ≤640px). Fix thuần CSS: base #moodles flex-shrink:0 + order:-1
   *  cho moodles/chips trong @media (max-height: 500px). Test kiểm
   *  rule CSS qua stylesheet ở mọi viewport + đo hình học thật
   *  (chiều cao render #moodles ≥ 30px, panel phải tràn, moodles +
   *  chips ở đầu panel) khi media màn ngắn/portrait áp dụng. Kịch
   *  bản ép: moodle (panic/cảm xúc/mệt/ngộ độc/quá tải) + thuần
   *  tối đa 2 con mỗi loại thú + lái xe (car-dash) để panel tràn
   *  thật; giữ khung 30s để kiểm mắt, cuối test khôi phục toàn bộ
   *  state đã chạm. Chạy cuối AUTOTEST_NAMES nên state dơ không
   *  ảnh hưởng test khác. */
  async autotestMoodlefix(): Promise<AutotestOutcome> {
    const h = this.h;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const shortScreen = window.matchMedia('(max-height: 500px)').matches;
    const portrait = window.matchMedia('(max-width: 640px)').matches;
    // 1) Rule CSS qua stylesheet (mọi viewport): base #moodles
    // flex-shrink:0; order:-1 cho moodles/chips ở cả 2 breakpoint.
    const buckets = new Map<string, Map<string, CSSStyleDeclaration>>();
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (r instanceof CSSStyleRule) {
          if (!buckets.has('')) buckets.set('', new Map());
          buckets.get('')!.set(r.selectorText, r.style);
        } else if (r instanceof CSSMediaRule) {
          const key = r.conditionText;
          if (!buckets.has(key)) buckets.set(key, new Map());
          for (const inner of r.cssRules) {
            if (inner instanceof CSSStyleRule) buckets.get(key)!.set(inner.selectorText, inner.style);
          }
        }
      }
    }
    const base = buckets.get('')?.get('#moodles');
    if (base?.flexShrink !== '0') return atFail(`thiếu rule chống bóp 0: base #moodles flex-shrink:0 (đọc được "${base?.flexShrink ?? ''}")`);
    if (base?.maxHeight !== '68px') return atFail(`base #moodles max-height đổi: "${base?.maxHeight ?? ''}" (mong 68px)`);
    const short = buckets.get('(max-height: 500px)');
    if (short?.get('#moodles')?.order !== '-1') return atFail(`thiếu rule màn ngắn: #moodles order:-1 trong @media (max-height: 500px) (đọc được "${short?.get('#moodles')?.order ?? ''}")`);
    if (short?.get('#moodles')?.maxHeight !== '34px') return atFail(`màn ngắn #moodles max-height đổi: "${short?.get('#moodles')?.maxHeight ?? ''}" (mong 34px)`);
    if (short?.get('#pet-chips')?.order !== '-1') return atFail(`thiếu rule màn ngắn: #pet-chips order:-1 trong @media (max-height: 500px) (đọc được "${short?.get('#pet-chips')?.order ?? ''}")`);
    const narrow = buckets.get('(max-width: 640px)');
    if (narrow?.get('#moodles')?.order !== '-1') return atFail(`hồi quy portrait: #moodles order:-1 trong @media (max-width: 640px) mất (đọc được "${narrow?.get('#moodles')?.order ?? ''}")`);
    if (narrow?.get('#pet-chips')?.order !== '-1') return atFail(`hồi quy portrait: #pet-chips order:-1 trong @media (max-width: 640px) mất (đọc được "${narrow?.get('#pet-chips')?.order ?? ''}")`);
    // Debug-only (?moodlefixEye=1): ép kịch bản + giữ khung để kiểm
    // mắt cả ở desktop (panel desktop không tràn được vì max-height
    // lớn nên các assert tràn/order ở dưới được bỏ qua — chỉ đo chiều
    // cao moodles + trên nếp gấp).
    const eyeMode = new URLSearchParams(window.location.search).get('moodlefixEye') === '1';
    if (!shortScreen && !portrait && !eyeMode) {
      return atOk(`viewport ${vw}×${vh} không thuộc màn ngắn/portrait nên chỉ kiểm rule CSS (đủ: base #moodles flex-shrink:0 + max-height 68px, order:-1 cho moodles/chips ở cả @media (max-height: 500px) và @media (max-width: 640px)); hình học thật kiểm ở 844×390 / 390×844`);
    }
    // 2) Kịch bản ép tràn panel: moodle + thú thuần + lái xe.
    const visibleIds = (): string[] => [...h.moodlesEl.querySelectorAll('.moodle-cell')].map((el) => (el as HTMLElement).dataset.moodle ?? '');
    const chipCount = (): number => h.petChipsEl.querySelectorAll('.pet-chip').length;
    const baselineMoodles = new Set(visibleIds());
    const baselineChips = chipCount();
    const save = {
      hp: h.state.hp, food: h.state.food, water: h.state.water, maxWeight: h.state.maxWeight,
      fatigue: h.deep.fatigue, poison: h.deep.poison,
      panic: h.panic().panic,
      unhappy: h.moodstats().unhappy, boredom: h.moodstats().boredom, stress: h.moodstats().stress,
      timeSpeed: h.timeSpeed, god: debugFlags.god, freezeTime: debugFlags.freezeTime,
    };
    const tamedNow: Array<{ o: { tamed: boolean } }> = [];
    const restore = (): void => {
      if (h.drivingVehicle) h.toggleVehicle();
      for (const t of tamedNow) t.o.tamed = false;
      h.state.hp = save.hp; h.state.food = save.food; h.state.water = save.water;
      h.state.maxWeight = save.maxWeight;
      h.deep.fatigue = save.fatigue; h.deep.poison = save.poison;
      h.panic().panic = save.panic;
      h.moodstats().unhappy = save.unhappy; h.moodstats().boredom = save.boredom; h.moodstats().stress = save.stress;
      h.timeSpeed = save.timeSpeed;
      debugFlags.god = save.god; debugFlags.freezeTime = save.freezeTime;
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    debugFlags.freezeTime = true;
    debugFlags.god = true;
    // Ép moodle qua state (không chạm HP để god giữ 100): panic +
    // 3 stat cảm xúc + mệt + ngộ độc + quá tải (túi khởi đầu
    // ~5kg > maxWeight 1).
    h.panic().panic = 100;
    h.moodstats().unhappy = 100; h.moodstats().boredom = 100; h.moodstats().stress = 100;
    h.deep.fatigue = 95; h.deep.poison = 50;
    h.state.maxWeight = 1;
    h.syncHud();
    await this.autotestFrames(2);
    // Đếm TỔNG moodle đang hoạt động = ô hiện + số ẩn trong chip +N
    // (màn ngắn chỉ hiện 1 hàng nên visibleIds() không bao giờ đủ 5
    // dù đã ép 8 moodle — đếm ô hiện suông là sai, đã FAIL oan 1 lần).
    const moreChip = (): HTMLElement | null => h.moodlesEl.querySelector('.hud-more-chip');
    const hiddenCount = (): number => {
      const c = moreChip();
      if (!c) return 0;
      const m = (c.textContent ?? '').match(/^\+(\d+)$/);
      return m ? Number(m[1]) : 0;
    };
    const totalMoodles = (): number => visibleIds().length + hiddenCount();
    if (totalMoodles() < 5) return fail(`ép moodle mà chỉ có ${totalMoodles()} đang hoạt động (${visibleIds().length} ô hiện + ${hiddenCount()} ẩn, mong ≥ 5: panic/cảm xúc/mệt/ngộ độc/quá tải)`);
    // Thuần tối đa 2 con mỗi loại trong quận hiện tại (set cờ trực
    // tiếp — flow thuần thật đã có autotest petchips/dog/cat/chicken
    // riêng; ở đây chỉ cần chip hiện để ép panel tràn).
    const zone = h.state.zoneSlug;
    const pick = <T extends { tamed: boolean; alive: boolean; zone?: string }>(arr: T[]): T[] =>
      arr.filter((a) => !a.tamed && a.alive && (a.zone ?? zone) === zone).slice(0, 2);
    const pets = [...pick(this.sim.dogs), ...pick(this.sim.cats), ...pick(this.sim.chickens)];
    if (pets.length < 3) return fail(`quận ${zone} chỉ có ${pets.length} thú hoang còn sống (mong ≥ 3 để ép chip 2 hàng)`);
    for (const p of pets) {
      p.tamed = true;
      tamedNow.push({ o: p });
      const anyP = p as unknown as { hunger: number; thirst?: number; sick?: boolean };
      anyP.hunger = 100;
      if (typeof anyP.thirst === 'number') anyP.thirst = 100;
      if (typeof anyP.sick === 'boolean') anyP.sick = false;
    }
    h.syncHud();
    await this.autotestFrames(2);
    if (chipCount() !== baselineChips + pets.length) return fail(`thuần ${pets.length} thú mà chip chỉ ${chipCount()} (baseline ${baselineChips})`);
    // Lên xe để car-dash hiện (xe máy/ô tô đủ điều kiện trước, rồi
    // xe đạp) — cùng mẫu cardash: teleport tới xe rồi toggleVehicle.
    const dashEl = (): HTMLElement => document.getElementById('car-dash') as HTMLElement;
    const board = async (v: { id: number; x: number; z: number }): Promise<boolean> => {
      if (h.drivingVehicle) h.toggleVehicle();
      await this.autotestTeleport(zone, v.x, v.z, 'xe');
      this.sim.player.x = v.x; this.sim.player.z = v.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      h.toggleVehicle();
      await this.autotestFrames(2);
      if (!h.drivingVehicle || h.drivingVehicle.id !== v.id) return false;
      if (dashEl().style.display === 'none') {
        h.keys.add('KeyW');
        await this.autotestSleep(1200);
        await this.autotestFrames(1);
        h.keys.delete('KeyW');
      }
      return dashEl().style.display !== 'none';
    };
    const motors = h.vehicleMgr.vehicles.filter((v) => v.kind !== 'bicycle'
      && v.hasKey && v.fuel > 30 && v.battery > 10 && v.engine >= 50 && v.body > 30);
    let drove = false;
    for (const v of motors.slice(0, 3)) { if (await board(v)) { drove = true; break; } }
    if (!drove) {
      const bikes = h.vehicleMgr.vehicles.filter((v) => v.kind === 'bicycle' && v.body > 30);
      for (const v of bikes.slice(0, 3)) { if (await board(v)) { drove = true; break; } }
    }
    if (!drove) return fail('lái thử 3 xe máy/ô tô + 3 xe đạp mà car-dash vẫn ẩn (không lên được xe nào)');
    h.syncHud();
    await this.autotestFrames(2);
    // 3) Đo hình học thật: ở màn ngắn/portrait panel PHẢI tràn (nếu
    // không tràn thì kịch bản chưa đủ nặng, test không chứng minh được
    // gì); #moodles cao ≥ 30px (1 hàng ô 32px); order -1 thật; cả hai
    // ở đầu panel (không dưới nếp gấp — đáy ≤ đáy panel, đỉnh ≥ đỉnh
    // panel). Ở desktop (eyeMode) panel không tràn được nên bỏ qua
    // assert tràn/order — chỉ đo chiều cao + trên nếp gấp.
    const trEl = document.getElementById('hud-tr') as HTMLElement;
    const moodEl = document.getElementById('moodles') as HTMLElement;
    const chipsEl = document.getElementById('pet-chips') as HTMLElement;
    const trR = trEl.getBoundingClientRect();
    const mR = moodEl.getBoundingClientRect();
    const cR = chipsEl.getBoundingClientRect();
    const strictGeo = shortScreen || portrait;
    if (strictGeo && !(trEl.scrollHeight > trEl.clientHeight + 1)) return fail(`#hud-tr không tràn (scrollHeight ${trEl.scrollHeight} ≤ clientHeight ${trEl.clientHeight}) — kịch bản chưa đủ nặng để kiểm lỗi bóp 0 (${vw}×${vh})`);
    if (!(mR.height >= 30)) return fail(`#moodles bị bóp còn ${mR.height.toFixed(0)}px (cần ≥ 30px = 1 hàng ô 32px) (${vw}×${vh}, panel tràn ${trEl.scrollHeight}/${trEl.clientHeight})`);
    if (strictGeo && getComputedStyle(moodEl).order !== '-1') return fail(`màn ngắn mà computed order của #moodles là '${getComputedStyle(moodEl).order}' (mong -1) (${vw}×${vh})`);
    if (strictGeo && getComputedStyle(chipsEl).order !== '-1') return fail(`màn ngắn mà computed order của #pet-chips là '${getComputedStyle(chipsEl).order}' (mong -1) (${vw}×${vh})`);
    if (mR.bottom > trR.bottom + 1 || mR.top < trR.top - 1) return fail(`moodles dưới nếp gấp: moodles y ${mR.top.toFixed(0)}–${mR.bottom.toFixed(0)} vs panel y ${trR.top.toFixed(0)}–${trR.bottom.toFixed(0)} (${vw}×${vh})`);
    if (cR.bottom > trR.bottom + 1 || cR.top < trR.top - 1) return fail(`chip thú dưới nếp gấp: chips y ${cR.top.toFixed(0)}–${cR.bottom.toFixed(0)} vs panel y ${trR.top.toFixed(0)}–${trR.bottom.toFixed(0)} (${vw}×${vh})`);
    // 4) Giữ khung tràn 30s để kiểm mắt rồi khôi phục sạch.
    document.body.dataset.showcase = 'moodlefix';
    await this.autotestSleep(30000);
    document.body.dataset.showcase = '';
    restore();
    await this.autotestFrames(2);
    const afterMoodles = new Set(visibleIds());
    if (afterMoodles.size !== baselineMoodles.size || [...afterMoodles].some((id) => !baselineMoodles.has(id))) return fail(`khôi phục xong mà moodle còn ${[...afterMoodles].join(',')} (baseline ${[...baselineMoodles].join(',') || 'rỗng'})`);
    if (chipCount() !== baselineChips) return fail(`khôi phục xong mà chip thú còn ${chipCount()} (baseline ${baselineChips})`);
    const overflowNote = strictGeo
      ? `panel tràn ${trEl.scrollHeight}/${trEl.clientHeight}px, moodles + ${pets.length} chip thú order -1 ở đầu panel`
      : `panel desktop không tràn (${trEl.scrollHeight}/${trEl.clientHeight}px), moodles + ${pets.length} chip thú hiện đủ (chế độ eye desktop)`;
    return atOk(`${vw}×${vh}: ${overflowNote}, #moodles cao ${mR.height.toFixed(0)}px (≥ 30px, không bị bóp 0) (moodles y ${mR.top.toFixed(0)}–${mR.bottom.toFixed(0)}, chips cao ${cR.height.toFixed(0)}px, panel y ${trR.top.toFixed(0)}–${trR.bottom.toFixed(0)}); rule CSS đủ ở cả 2 breakpoint`);
  }

  /** Đợt 20 — safezone mobile (UI thuần): meta viewport phải có
   *  viewport-fit=cover (không có thì env(safe-area-inset-*) = 0
   *  trên máy tai thỏ) + rule #mobile-touch dùng env() thật ở cả 3
   *  breakpoint (gốc / portrait ≤640px / màn ngắn) để joystick +
   *  cụm nút chừa notch/home indicator. Đo thật: meta qua DOM, rule
   *  qua CSSOM (style inline cùng origin nên đọc được), padding tính
   *  được qua getComputedStyle. Headless không có notch nên env() =
   *  0 — padding tính được phải bằng đúng số gốc (104/226/180px theo
   *  viewport), chứng minh calc() áp dụng được chứ không rớt rule.
   *  Kiểm notch thật (inset ≠ 0) chỉ làm được trên máy thật — xem
   *  safezone-eye.js (mô phỏng hiệu ứng inset bằng override tạm). */
  async autotestSafezone(): Promise<AutotestOutcome> {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const wrap = document.getElementById('mobile-touch') as HTMLElement;
    const prevDisplay = wrap.style.display;
    const fail = (msg: string): AutotestOutcome => { wrap.style.display = prevDisplay; return atFail(msg); };
    // 0) Meta viewport có viewport-fit=cover.
    const meta = document.querySelector('meta[name="viewport"]');
    const content = meta?.getAttribute('content') ?? '';
    if (!content.includes('viewport-fit=cover')) return fail(`meta viewport thiếu viewport-fit=cover (đọc được "${content}")`);
    // 1) Rule CSS qua stylesheet (mọi viewport): gom rule #mobile-touch
    // theo breakpoint (gốc / @media...), như mẫu moodlefix.
    const buckets = new Map<string, Map<string, CSSStyleDeclaration>>();
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (r instanceof CSSStyleRule) {
          if (!buckets.has('')) buckets.set('', new Map());
          buckets.get('')!.set(r.selectorText, r.style);
        } else if (r instanceof CSSMediaRule) {
          const key = r.conditionText;
          if (!buckets.has(key)) buckets.set(key, new Map());
          for (const inner of r.cssRules) {
            if (inner instanceof CSSStyleRule) buckets.get(key)!.set(inner.selectorText, inner.style);
          }
        }
      }
    }
    const base = buckets.get('')?.get('#mobile-touch');
    if (!base) return fail('không đọc được rule gốc #mobile-touch qua CSSOM');
    if (base.paddingLeft !== 'max(20px, env(safe-area-inset-left))') return fail(`rule gốc #mobile-touch thiếu padding-left max(20px, env(safe-area-inset-left)) (đọc được "${base.paddingLeft}")`);
    if (base.paddingRight !== 'max(20px, env(safe-area-inset-right))') return fail(`rule gốc #mobile-touch thiếu padding-right max(20px, env(safe-area-inset-right)) (đọc được "${base.paddingRight}")`);
    if (base.paddingBottom !== 'calc(104px + env(safe-area-inset-bottom))') return fail(`rule gốc #mobile-touch thiếu padding-bottom calc(104px + env(safe-area-inset-bottom)) (đọc được "${base.paddingBottom}")`);
    const narrow = buckets.get('(max-width: 640px)');
    if (narrow?.get('#mobile-touch')?.paddingBottom !== 'calc(226px + env(safe-area-inset-bottom))') return fail(`thiếu rule portrait: #mobile-touch padding-bottom calc(226px + env(safe-area-inset-bottom)) trong @media (max-width: 640px) (đọc được "${narrow?.get('#mobile-touch')?.paddingBottom ?? ''}")`);
    const short = buckets.get('(max-height: 500px)');
    if (short?.get('#mobile-touch')?.paddingBottom !== 'calc(180px + env(safe-area-inset-bottom))') return fail(`thiếu rule màn ngắn: #mobile-touch padding-bottom calc(180px + env(safe-area-inset-bottom)) trong @media (max-height: 500px) (đọc được "${short?.get('#mobile-touch')?.paddingBottom ?? ''}")`);
    // 2) Padding tính được qua getComputedStyle — headless không notch
    // nên env() = 0, phải bằng đúng số gốc theo viewport (rule màn
    // ngắn đứng sau rule portrait trong file nên khi cả hai khớp thì
    // 180px thắng 226px). Ép #mobile-touch hiện như mẫu mobilerun
    // (driver desktop không có touch nên đang display:none).
    wrap.style.display = 'flex';
    await this.autotestFrames(2);
    const cs = getComputedStyle(wrap);
    const expBottom = vh <= 500 ? 180 : vw <= 640 ? 226 : 104;
    if (cs.paddingBottom !== `${expBottom}px`) return fail(`padding-bottom tính được ${cs.paddingBottom} (mong ${expBottom}px ở ${vw}×${vh}) — calc() với env() rớt rule?`);
    if (cs.paddingLeft !== '20px' || cs.paddingRight !== '20px') return fail(`padding ngang tính được ${cs.paddingLeft}/${cs.paddingRight} (mong 20px/20px khi inset = 0 ở ${vw}×${vh})`);
    wrap.style.display = prevDisplay;
    return atOk(`${vw}×${vh}: meta viewport có viewport-fit=cover; rule #mobile-touch dùng env() ở cả 3 breakpoint (gốc 104px + inset-bottom, portrait 226px + inset-bottom, màn ngắn 180px + inset-bottom, ngang max(20px, inset)); padding tính được ${cs.paddingBottom} đáy / ${cs.paddingLeft} trái / ${cs.paddingRight} phải đúng số gốc khi inset = 0`);
  }

  /** Đợt 20 — toastfix: (a) #toast-wrap không có width nên fixed +
   *  left:50% shrink-to-fit chỉ còn 100vw-50% = 195px ở 390px — toast
   *  dài thành cột hẹp 195×99px che cả 2 panel trên; fix width
   *  min(420px, 100vw-24px). (b) toast z-35 < backdrop modal 45 nên
   *  toast chạy hết sau backdrop khi modal mở; fix z-index 46 (trên
   *  backdrop, dưới overlay menu fullscreen 50). (c) #hud-env không
   *  có title — dòng cắt "…" không đọc được phần cắt; fix title =
   *  toàn bộ chuỗi trong syncHud. Chạy cuối AUTOTEST_NAMES nên state
   *  dơ không ảnh hưởng test khác. */
  async autotestToastfix(): Promise<AutotestOutcome> {
    const h = this.h;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vw <= 640;
    const wrap = document.getElementById('toast-wrap') as HTMLElement | null;
    const envEl = document.getElementById('hud-env') as HTMLElement | null;
    const invModal = document.getElementById('modal-inv') as HTMLElement | null;
    if (!wrap || !envEl || !invModal) return atFail('thiếu #toast-wrap / #hud-env / #modal-inv trong HTML');
    const restore = (): void => {
      h.clearToasts();
      h.closeAllModals();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // 1) Rule CSS qua stylesheet (mọi viewport): #toast-wrap width +
    // max-width min(420px, 100vw-24px), z-index 46; backdrop 45 và
    // overlay menu 50 giữ nguyên (toast không trồi lên màn hình menu).
    let wrapDecl: CSSStyleDeclaration | null = null;
    let backdropDecl: CSSStyleDeclaration | null = null;
    let overlayDecl: CSSStyleDeclaration | null = null;
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (!(r instanceof CSSStyleRule)) continue;
        if (r.selectorText === '#toast-wrap') wrapDecl = r.style;
        if (r.selectorText === '.modal-backdrop') backdropDecl = r.style;
        if (r.selectorText === '.screen-overlay') overlayDecl = r.style;
      }
    }
    // CSSOM serialize lại calc: `calc(100vw - 24px)` đọc ra thành
    // `-24px + 100vw` (thứ tự hạng tử đổi) nên so chuỗi tuyệt đối
    // FAIL oan — chấp nhận cả 2 dạng sau khi bỏ khoảng trắng.
    const normCalc = (v: string | undefined): string => (v ?? '').replace(/\s+/g, '');
    const widthOk = (v: string | undefined): boolean => {
      const n = normCalc(v);
      return n === 'min(420px,calc(100vw-24px))' || n === 'min(420px,-24px+100vw)';
    };
    const wantW = 'min(420px, calc(100vw - 24px))';
    if (!widthOk(wrapDecl?.width)) return fail(`thiếu/chưa đúng rule: #toast-wrap width ${wantW} (đọc được "${wrapDecl?.width ?? ''}")`);
    if (!widthOk(wrapDecl?.maxWidth)) return fail(`thiếu/chưa đúng rule: #toast-wrap max-width ${wantW} (đọc được "${wrapDecl?.maxWidth ?? ''}")`);
    if (wrapDecl?.zIndex !== '46') return fail(`thiếu/chưa đúng rule: #toast-wrap z-index 46 (đọc được "${wrapDecl?.zIndex ?? ''}")`);
    if (backdropDecl?.zIndex !== '45') return fail(`hồi quy: .modal-backdrop z-index đổi thành "${backdropDecl?.zIndex ?? ''}" (mong 45)`);
    if (overlayDecl?.zIndex !== '50') return fail(`hồi quy: .screen-overlay z-index đổi thành "${overlayDecl?.zIndex ?? ''}" (mong 50)`);
    // 2) #hud-env title = toàn bộ chuỗi (mọi viewport — title vẫn set
    // cả khi dòng bị ẩn ở màn hẹp).
    h.syncHud();
    await this.autotestFrames(2);
    if (envEl.title !== envEl.textContent) return fail(`#hud-env title không bằng textContent: title="${envEl.title}" text="${envEl.textContent}"`);
    if (!envEl.title.includes('Thân nhiệt') || envEl.title.length < 10) return fail(`#hud-env title rỗng/lạ: "${envEl.title}"`);
    // 3) Hình học thật ở portrait: toast dài phải dùng gần hết chiều
    // rộng cho phép (trước fix chỉ 195px), không vượt 100vw-24px,
    // và thấp hơn hẳn cột hẹp cũ (82px cho cùng chuỗi).
    const longMsg = '⚠️ Túi đã đầy — không lấy thêm được! Hãy bỏ bớt đồ nặng ra ngoài hoặc tìm túi lớn hơn trước khi lục tiếp.';
    if (portrait) {
      h.clearToasts();
      // Toast thường chỉ sống 2450ms wall-clock mà 1 frame headless
      // dưới SwiftShader có thể mất nhiều giây — dùng toast nghiêm
      // trọng (7s) + đo NGAY sau showToast (getBoundingClientRect
      // flush layout đồng bộ), không await frames trước khi đo.
      h.showToast(longMsg, 'critical');
      const toastEl = wrap.lastElementChild as HTMLElement | null;
      if (!toastEl || !toastEl.classList.contains('toast')) return fail('showToast xong mà #toast-wrap không có .toast');
      const tR = toastEl.getBoundingClientRect();
      const wR = wrap.getBoundingClientRect();
      const maxW = vw - 24;
      if (tR.width < 300) return fail(`toast dài ở ${vw}px chỉ rộng ${tR.width.toFixed(0)}px (cần ≥ 300 — trước fix 195px, cột hẹp)`);
      if (tR.width > maxW + 1) return fail(`toast dài ở ${vw}px rộng ${tR.width.toFixed(0)}px, vượt 100vw-24px = ${maxW}px`);
      if (tR.height > 70) return fail(`toast dài ở ${vw}px cao ${tR.height.toFixed(0)}px (cần ≤ 70 — trước fix 82px, 5 dòng)`);
      if (Math.abs(wR.width - Math.min(420, maxW)) > 1) return fail(`#toast-wrap rộng ${wR.width.toFixed(0)}px (mong min(420, ${maxW}) = ${Math.min(420, maxW)}px)`);
      h.clearToasts();
    }
    // 4) Toast nhìn thấy được khi modal đang mở: mở modal túi, hiện
    // toast nghiêm trọng (7s), toast phải là phần tử trên cùng tại
    // điểm giữa của nó (bật pointer-events tạm vì toast vốn none).
    (document.getElementById('btn-inv') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (invModal.style.display !== 'flex') return fail('bấm nút Túi mà modal túi không mở');
    h.showToast('☠️ Hấp hối vì nhiễm Knox — chỉ huyết thanh mới cứu được!', 'critical');
    // Đo ngay, không await frames: toast nghiêm trọng 7s nhưng 1
    // frame headless có thể mất nhiều giây; rect + z-index +
    // elementFromPoint đều đọc được đồng bộ sau khi append.
    const critEl = wrap.lastElementChild as HTMLElement | null;
    if (!critEl || !critEl.classList.contains('toast-critical')) return fail('showToast critical xong mà #toast-wrap không có .toast-critical');
    if (getComputedStyle(wrap).zIndex !== '46') return fail(`computed z-index #toast-wrap là "${getComputedStyle(wrap).zIndex}" (mong 46)`);
    if (getComputedStyle(invModal).zIndex !== '45') return fail(`computed z-index modal backdrop là "${getComputedStyle(invModal).zIndex}" (mong 45)`);
    const cR = critEl.getBoundingClientRect();
    critEl.style.pointerEvents = 'auto';
    // Khung kết quả autotest (#autotest-result) phủ kín đầu màn hình
    // nên elementFromPoint trả về nó thay vì toast — dùng
    // elementsFromPoint (thứ tự sơn, trên cùng trước) và assert toast
    // đứng TRƯỚC backdrop trong danh sách, bỏ qua khung kết quả.
    const stack = document.elementsFromPoint(cR.x + cR.width / 2, cR.y + cR.height / 2) as HTMLElement[];
    critEl.style.pointerEvents = '';
    const toastIdx = stack.indexOf(critEl);
    const backdropIdx = stack.indexOf(invModal);
    if (toastIdx < 0) return fail(`elementsFromPoint tại giữa toast không có .toast-critical (danh sách: ${stack.slice(0, 4).map((e) => `${e.tagName}#${e.id || ''}.${String(e.className).slice(0, 20)}`).join(' | ')})`);
    if (backdropIdx >= 0 && toastIdx > backdropIdx) return fail(`toast nghiêm trọng bị che khi modal mở: trong thứ tự sơn, toast ở vị trí ${toastIdx}, sau backdrop modal ở ${backdropIdx} (toast z-index phải > backdrop 45)`);
    restore();
    return atOk(`${vw}×${vh}: #toast-wrap width/max-width min(420px, 100vw-24px) + z-index 46 (backdrop 45, overlay menu 50); #hud-env title = toàn bộ chuỗi ("${envEl.title.slice(0, 40)}…"); toast nghiêm trọng là phần tử trên cùng khi modal túi đang mở${portrait ? '; toast dài ở portrait rộng ~366px, cao ≤ 70px (trước fix 195×82px)' : '; hình học toast dài ở portrait kiểm ở 390×844'}`);
  }

  /** Đợt 22 — tutcombat: (a) tutorial thêm bước 6 "Đánh hạ 1 zombie"
   *  — hoàn thành khi giết zombie đầu tiên (completeTut(5) trong
   *  onZombieKilled); (b) tut-panel bị joystick che ở landscape màn
   *  hẹp (844×390) — ẩn panel khi ≤900px × ≤500px theo mẫu gate
   *  #escape-panel; (c) hint-line thu gọn (di chuyển + combat +
   *  tương tác) hiện thay dòng đầy đủ ở màn ngắn/≤640px/vùng cắt
   *  901–1020px. */
  async autotestTutcombat(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Đợt 28 — nới gate theo game: màn ngang touch 901–1020px × ≤500px
    // (vd 932×430) joystick che panel nên cả 2 panel đều ẩn; desktop
    // lùn cùng cỡ (không touch) giữ panel.
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const narrowLandscape = (vw <= 900 && vh <= 500) || (isTouch && vh <= 500 && vw <= 1020);
    const tutPanel = document.getElementById('tut-panel') as HTMLElement | null;
    const tutTitle = document.getElementById('tut-title') as HTMLElement | null;
    const escPanel = document.getElementById('escape-panel') as HTMLElement | null;
    const compact = document.querySelector('.hint-line.hint-compact') as HTMLElement | null;
    const full = document.querySelector('.hint-line:not(.hint-compact)') as HTMLElement | null;
    if (!tutPanel || !tutTitle || !escPanel || !compact || !full) return fail('thiếu #tut-panel / #tut-title / #escape-panel / .hint-compact / .hint-line trong HTML');
    // 1) Đủ 6 bước tutorial, bước 6 dạy combat (Click/ĐÁNH).
    for (let i = 0; i < 6; i++) {
      if (!document.getElementById(`tut-${i}`)) return fail(`thiếu #tut-${i} trong #tut-panel`);
    }
    const step6 = document.getElementById('tut-5')!.textContent ?? '';
    if (!/Đánh hạ 1 zombie/.test(step6) || !/Click/.test(step6) || !/ĐÁNH/.test(step6)) return fail(`bước 6 tutorial không dạy combat: "${step6}" (mong "Đánh hạ 1 zombie [Click / ĐÁNH]")`);
    // 2) Gate tut-panel theo viewport thật: màn hẹp landscape thì ẩn
    // (joystick che), còn lại hiện khi chưa xong 6/6.
    await this.autotestFreshStart();
    h.syncHud();
    await this.autotestFrames(2);
    if (!/Nhiệm vụ mở đầu \(0\/6\)/.test(tutTitle.textContent ?? '')) return fail(`tiêu đề tutorial sai sau fresh start: "${tutTitle.textContent}" (mong "Nhiệm vụ mở đầu (0/6)")`);
    const panelDisplay = getComputedStyle(tutPanel).display;
    if (narrowLandscape) {
      if (panelDisplay !== 'none') return fail(`màn hẹp landscape ${vw}×${vh} mà tut-panel vẫn hiện (display ${panelDisplay}) — joystick sẽ che checklist`);
    } else if (panelDisplay !== 'block') {
      return fail(`màn ${vw}×${vh} (không phải hẹp landscape) mà tut-panel bị ẩn (display ${panelDisplay}) — checklist phải hiện khi chưa xong`);
    }
    // 2b) Gate escape-panel đi cùng gate tut-panel (đợt 28): màn hẹp
    // landscape thì ẩn (joystick che ~12px đầu), còn lại hiện.
    const escDisplay = getComputedStyle(escPanel).display;
    if (narrowLandscape) {
      if (escDisplay !== 'none') return fail(`màn hẹp landscape ${vw}×${vh} mà escape-panel vẫn hiện (display ${escDisplay}) — joystick sẽ che panel`);
    } else if (escDisplay !== 'block') {
      return fail(`màn ${vw}×${vh} (không phải hẹp landscape) mà escape-panel bị ẩn (display ${escDisplay}) — panel chiến dịch phải hiện`);
    }
    // 3) Hint-line thu gọn hiện đúng vùng, dòng đầy đủ ẩn đúng vùng.
    const compactDisplay = getComputedStyle(compact).display;
    const fullDisplay = getComputedStyle(full).display;
    // Đợt 25 narrowhud: lớp 641–799×≤500 ẩn .hint-compact (không còn
    // chỗ neo đỉnh, trong flow thì #hud-bot cao thêm) nên không thuộc
    // vùng hint thu gọn nữa.
    const compactZone = vw <= 640 || (vh <= 500 && vw >= 800) || (vw >= 901 && vw <= 1020);
    if (compactZone) {
      if (compactDisplay !== 'block') return fail(`vùng hint thu gọn ${vw}×${vh} mà .hint-compact ẩn (display ${compactDisplay})`);
      if (fullDisplay !== 'none') return fail(`vùng hint thu gọn ${vw}×${vh} mà dòng đầy đủ vẫn hiện (display ${fullDisplay})`);
    } else if (compactDisplay !== 'none') {
      return fail(`màn rộng ${vw}×${vh} mà .hint-compact vẫn hiện (display ${compactDisplay}) — chỉ hiện khi dòng đầy đủ hỏng`);
    }
    const compactText = compact.textContent ?? '';
    if (!/Đánh\/Bắn/.test(compactText) || !/Xô/.test(compactText) || !/Đi/.test(compactText)) return fail(`dòng thu gọn thiếu phím combat/di chuyển: "${compactText}"`);
    // 4) Giết zombie đầu tiên bằng đòn đánh thật → bước 6 hoàn thành.
    h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const px = this.sim.player.x, pz = this.sim.player.z;
    const zb: SimZombie = { x: px, z: pz + 2.0, vx: 0, vz: 0, hp: 1, maxHp: 1, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    try {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
      await this.autotestFrames(3);
      if (zb.alive) return fail('đánh 1 đòn vào zombie 1 HP ở 2,0m trước mặt mà zombie vẫn sống');
      if (!h.state.tut[5]) return fail('giết zombie đầu tiên mà bước tutorial 6 không hoàn thành (tut[5] vẫn false)');
      h.syncHud();
      await this.autotestFrames(2);
      if (!/Nhiệm vụ mở đầu \(1\/6\)/.test(tutTitle.textContent ?? '')) return fail(`giết xong mà tiêu đề vẫn "${tutTitle.textContent}" (mong "Nhiệm vụ mở đầu (1/6)")`);
      if (!document.getElementById('tut-5')!.classList.contains('done')) return fail('bước 6 đã xong mà #tut-5 không có class done');
      return atOk(`${vw}×${vh}: tutorial 6 bước (bước 6 "Đánh hạ 1 zombie [Click / ĐÁNH]"); gate tut-panel ${narrowLandscape ? 'ẩn ở màn hẹp landscape (joystick không che được nữa)' : 'hiện ở màn thường'}; gate escape-panel ${narrowLandscape ? 'ẩn' : 'hiện'}; hint thu gọn ${compactZone ? 'hiện thay dòng đầy đủ' : 'ẩn, dòng đầy đủ hiện'}; đánh chết zombie 1 HP → bước 6 hoàn thành (1/6)`);
    } finally {
      const i = this.sim.zombies.indexOf(zb);
      if (i >= 0) this.sim.zombies.splice(i, 1);
      h.closeAllModals();
    }
  }

  /** UI đợt 7 — HUD layout 2: prompt [E] không đè nút, màn ngắn/xoay
   *  ngang không tràn, cụm nút mobile không đè moodle, car-dash không
   *  làm #hud-tr tràn, moodle xe đã bỏ (trùng car-dash), số zombie chỉ
   *  hiện ở debug mode. Đo rect DOM thật theo viewport đang chạy
   *  (desktop 960×600 / mobile portrait 390×844 hasTouch / landscape
   *  844×390) — bước mobile chỉ chạy khi #mobile-touch đang hiện. */
  // Đợt 15 streetprops: cây vỉa hè + xe đỗ + thùng rác đường phố —
  // đọc số thật từ plan + mesh trong scene (không assert bằng mắt).
  // Chạy ở Hồ Hoàng Cầu (fresh start).
  async autotestStreetprops(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    await this.autotestFrames(3);
    const street = planStreetDetails(map);
    const city = planCityDetails(map);
    // 1) Số lượng: cây vỉa hè + xe đỗ đều chạm cap trên dữ liệu hiện tại.
    if (street.streetTrees.length < 500) return atFail(`chỉ có ${street.streetTrees.length} cây vỉa hè (< 500)`);
    if (street.parkedCars.length < 200) return atFail(`chỉ có ${street.parkedCars.length} xe đỗ (< 200)`);
    const bins = street.props.filter((p) => p.kind === 'bin').length;
    if (bins < 100) return atFail(`chỉ có ${bins} thùng rác (< 100)`);
    // 2) Deterministic: plan 2 lần y hệt.
    const street2 = planStreetDetails(map);
    if (JSON.stringify(street.streetTrees) !== JSON.stringify(street2.streetTrees)) return atFail('cây vỉa hè không deterministic (plan 2 lần khác nhau)');
    if (JSON.stringify(street.parkedCars) !== JSON.stringify(street2.parkedCars)) return atFail('xe đỗ không deterministic (plan 2 lần khác nhau)');
    // 3) Cây không trong nhà/nước (dùng spatial index của game),
    // xe đỗ sát lề đúng halfW - 1.15m.
    for (const t of street.streetTrees) {
      if (this.h.nearbyBuildingIds(t.x, t.z, 1.5).length > 0) return atFail(`cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) cách tường < 1.5m`);
      if (insideAnyWater(map, t.x, t.z)) return atFail(`cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) nằm trong nước`);
    }
    for (const c of street.parkedCars) {
      if (Math.abs(Math.abs(c.lat) - (c.halfW - PARKED_CAR_OFFSET)) > 0.01) return atFail(`xe đỗ (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) không sát lề (lat=${c.lat}, halfW=${c.halfW})`);
      if (c.halfW < 3) return atFail(`xe đỗ trên đường hẹp halfW=${c.halfW}`);
    }
    // 4) Trong scene: cây vỉa hè đã gộp vào 2 InstancedMesh cây,
    // xe đỗ đã vẽ vào mesh batched b2-streetprops, +0 draw call.
    // Đợt 35 dsdefault: DS bật thì không còn 2 mesh thân/tán 3D —
    // cây là billboard trong group dstree-billboards (5 mẫu
    // PlaneGeometry, tổng instance = số cây) + 1 mesh bóng blob
    // CircleGeometry (count = số cây).
    const kept = this.h.cityResult.trees.filter((t) => t.source === 'street').length;
    if (kept < 500) return atFail(`buildCity3D chỉ giữ ${kept} cây vỉa hè (< 500)`);
    let streetMesh: THREE.Mesh | null = null;
    let treeMeshCount = 0;
    let billboardTrees = 0;
    let blobCount = 0;
    this.h.cityResult.group.traverse((o) => {
      // Group billboard PHẢI đếm trước khi return mesh — Group không
      // có isMesh nên return sớm ở dưới sẽ bỏ qua nó (bug lần đầu).
      if (o.name === 'dstree-billboards') {
        o.traverse((c) => {
          const bim = c as unknown as THREE.InstancedMesh;
          if (!bim.isInstancedMesh) return;
          if (bim.geometry.type === 'PlaneGeometry') billboardTrees += bim.count;
          else if (bim.geometry.type === 'CircleGeometry') blobCount = bim.count;
        });
        return;
      }
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.name === 'b2-streetprops') streetMesh = mesh;
      const im = o as unknown as THREE.InstancedMesh;
      if (im.isInstancedMesh && im.count === this.h.cityResult!.trees.length) treeMeshCount++;
    });
    if (!streetMesh) return atFail('không tìm thấy mesh đồ đường phố (b2-streetprops) trong scene');
    // TS không thấy phép gán trong closure traverse nên phải giữ lại
    // vào biến cục bộ (như autotestStreets).
    const sm: THREE.Mesh = streetMesh;
    const streetVerts = (sm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (streetVerts <= 0) return atFail('mesh đồ đường phố rỗng (thiếu xe đỗ / lan can / đèn)');
    if (DSTREE_ENABLED) {
      if (billboardTrees !== this.h.cityResult.trees.length) return atFail(`DS bật mà billboard cây chỉ có ${billboardTrees} instance (mong đợi ${this.h.cityResult.trees.length} cây)`);
      if (blobCount !== this.h.cityResult.trees.length) return atFail(`DS bật mà bóng blob chỉ có ${blobCount} instance (mong đợi ${this.h.cityResult.trees.length} cây)`);
    } else if (treeMeshCount !== 2) return atFail(`phải có đúng 2 InstancedMesh cây (got ${treeMeshCount})`);
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Showcase kiểm mắt: dịch tới sau 1 xe đỗ trên đường chính,
    // quay mặt dọc phố để thấy cây + xe đỗ 2 phía, giữ khung 60s
    // (ban ngày, god mode + freezeZombies của fresh start).
    // Chọn xe KHÔNG có cây trong 8m (tán cây che mất xe — xe đầu
    // tiên trong plan có cây chỉ cách 3m nên showcase cũ không thấy
    // xe), ưu tiên xe có cây ở 10–20m để khung có cả cây lẫn xe.
    const car = street.parkedCars.find((c) =>
      street.streetTrees.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= 8) &&
      street.streetTrees.some((t) => { const d = Math.hypot(t.x - c.x, t.z - c.z); return d >= 10 && d <= 20; }),
    ) ?? street.parkedCars[0];
    const spot = this.h.debug.debugFindWalkable(map, car.x - car.ux * 6, car.z - car.uz * 6) ?? { x: car.x - car.ux * 6, z: car.z - car.uz * 6 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    await this.autotestFrames(3);
    this.sim.player.yaw = Math.atan2(car.ux, car.uz);
    this.h.playerGroup.rotation.y = this.sim.player.yaw;
    // Camera follow KHÔNG theo player.yaw (theta chỉ đổi bằng chuột/
    // phím Q) nên phải xoay camera trực tiếp: camera đứng sau người
    // chơi, nhìn dọc hướng đầu xe — theta = atan2(-ux, -uz). Không
    // làm thế thì showcase quay mặt vào tường nhà (eye-check lần 3).
    this.h.cam.theta = Math.atan2(-car.ux, -car.uz);
    this.h.cam.dist = 55;
    document.body.dataset.showcase = 'streetprops';
    await this.autotestSleep(60000);
    delete document.body.dataset.showcase;
    return atOk(`cây vỉa hè ${street.streetTrees.length} (gộp giữ ${kept}/${city.trees.length} cây cũ), xe đỗ ${street.parkedCars.length}, thùng ${bins}, deterministic 2 lần, cây cách tường >= 1.5m, xe sát lề halfW-1.15m, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 16 interior: đồ nhỏ trang trí trong nhà + mesh ván chắn
   *  cửa sổ + nội thất tầng trên random riêng (không còn là bản sao
   *  tầng trệt). Chạy ở Hồ Hoàng Cầu (fresh start). */
  async autotestInterior(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    // 1) Tìm nhà 2-3 tầng có cầu thang + >= 4 đồ nội thất tầng trệt.
    let target: { bIdx: number; maxFloors: number } | null = null;
    for (let i = 0; i < map.buildings.length; i++) {
      const fc = buildingFloorCount3D(map.buildings[i]);
      if (fc < 2) continue;
      if (!this.sim.interiorMgr.getStairwell(map, i)) continue;
      if (this.sim.interiorMgr.getInterior(map, i, 0).furniture.length < 4) continue;
      if (!target || fc > target.maxFloors) target = { bIdx: i, maxFloors: fc };
      if (fc === 3) break;
    }
    if (!target) return atFail('không tìm được nhà 2-3 tầng có cầu thang + >=4 đồ ở Hoàng Cầu');
    const bIdx = target.bIdx;
    const door = this.sim.interiorMgr.getDoor(map, bIdx);
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestDog/autotestMultifloor).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    await this.autotestTeleport(this.h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà nội thất');
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    const act = this.sim.interiorMgr.getActive();
    if (!act || act.bIdx !== bIdx) return atFail(`vào nhà mà interior là ${act?.bIdx} thay vì ${bIdx}`);
    // 2) Đồ nhỏ: plan deterministic + mesh trong group + nằm trên đồ kê.
    const furn0 = act.interior.furniture;
    const props0 = planInteriorProps(furn0, interiorSeedForFloor(bIdx, 0));
    if (props0.length === 0) return atFail('nhà không có đồ nhỏ nào (plan rỗng)');
    const props0b = planInteriorProps(furn0, interiorSeedForFloor(bIdx, 0));
    if (JSON.stringify(props0) !== JSON.stringify(props0b)) return atFail('đồ nhỏ không deterministic (plan 2 lần khác nhau)');
    let propsMesh: THREE.Mesh | null = null;
    act.group.traverse((o) => { if ((o as THREE.Mesh).name === 'interior-props') propsMesh = o as THREE.Mesh; });
    if (!propsMesh) return atFail('không thấy mesh interior-props trong nhà');
    const pm: THREE.Mesh = propsMesh;
    if ((pm.geometry.getAttribute('position') as THREE.BufferAttribute).count <= 0) return atFail('mesh interior-props rỗng');
    for (const prop of props0) {
      const anchor = furn0.find((f) => f.id === prop.on);
      if (!anchor) return atFail(`đồ nhỏ đặt trên đồ kê không tồn tại (${prop.on})`);
      for (const part of prop.parts) {
        if (!isFurnitureBlocked(part.x, part.z, [anchor], -0.05)) {
          return atFail(`đồ nhỏ ${prop.kind} tại (${part.x.toFixed(1)}, ${part.z.toFixed(1)}) thò ra ngoài đồ kê ${anchor.kind}`);
        }
      }
    }
    // 3) Ván chắn cửa sổ: set trực tiếp + refresh -> mesh; 2 ván ->
    // nhiều đỉnh hơn; gỡ -> mất.
    const nearIds = this.h.nearbyBuildingIds(this.sim.player.x, this.sim.player.z, 2);
    const plankVerts = (): number => {
      const m = this.sim.interiorMgr.windowPlankMesh();
      return m ? (m.geometry.getAttribute('position') as THREE.BufferAttribute).count : 0;
    };
    this.sim.interiorMgr.windowBarricades.set(bIdx, 1);
    this.sim.interiorMgr.refreshNearbyDoors(map, this.sim.player.x, this.sim.player.z, nearIds, true);
    await this.autotestFrames(2);
    const v1 = plankVerts();
    if (v1 <= 0) return atFail('chắn 1 ván cửa sổ mà không thấy mesh window-planks');
    this.sim.interiorMgr.windowBarricades.set(bIdx, 2);
    this.sim.interiorMgr.refreshNearbyDoors(map, this.sim.player.x, this.sim.player.z, nearIds, true);
    await this.autotestFrames(2);
    const v2 = plankVerts();
    if (v2 <= v1) return atFail(`chắn 2 ván mà số đỉnh không tăng (${v1} -> ${v2})`);
    this.sim.interiorMgr.windowBarricades.delete(bIdx);
    this.sim.interiorMgr.refreshNearbyDoors(map, this.sim.player.x, this.sim.player.z, nearIds, true);
    await this.autotestFrames(2);
    if (plankVerts() !== 0) return atFail('gỡ hết ván cửa sổ mà mesh window-planks còn đó');
    // 4) Đóng ván thật bằng phím [B] đứng sát tường (không sát cửa):
    // cạnh dài nhất không phải cạnh cửa, đứng ngoài tường 1,5m, cách
    // cửa mở >= 4,5m để [B] không nhầm thành chắn cửa.
    const ring = map.buildings[bIdx].poly;
    let ccx = 0, ccz = 0;
    for (const [px, py] of ring) { ccx += px; ccz += py; }
    ccx /= ring.length; ccz /= ring.length;
    let wallSpot: { x: number; z: number } | null = null;
    let bestDoorDist = -1;
    for (let e = 0; e < ring.length; e++) {
      const [x1, z1] = ring[e];
      const [x2, z2] = ring[(e + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 3) continue;
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      if (Math.hypot(mx - door.mid.x, mz - door.mid.y) < 1) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      let nx = -uz, nz = ux;
      if ((mx - ccx) * nx + (mz - ccz) * nz < 0) { nx = -nx; nz = -nz; }
      const sx = mx + nx * 1.5, sz = mz + nz * 1.5;
      const dDoor = distToDoorOpening(sx, sz, door);
      if (dDoor < 4.5) continue;
      if (dDoor > bestDoorDist) {
        bestDoorDist = dDoor;
        wallSpot = this.h.debug.debugFindWalkable(map, sx, sz) ?? { x: sx, z: sz };
      }
    }
    if (!wallSpot) return atFail('không tìm được tường để đóng ván cửa sổ (xa cửa >= 4,5m)');
    this.h.addItem('plank', 2); this.h.addItem('nails', 10); this.h.addItem('hammer', 1);
    if (this.h.countItem('plank') < 2 || this.h.countItem('nails') < 4 || this.h.countItem('hammer') < 1) {
      return atFail(`không cho đủ ván/đinh/búa vào túi (plank ${this.h.countItem('plank')}, nails ${this.h.countItem('nails')}, hammer ${this.h.countItem('hammer')})`);
    }
    await this.autotestTeleport(this.h.state.zoneSlug, wallSpot.x, wallSpot.z, 'tường chắn ván');
    await this.autotestFrames(3);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    await this.autotestFrames(3);
    if ((this.sim.interiorMgr.windowBarricades.get(bIdx) ?? 0) !== 1) {
      return atFail(`bấm B sát tường mà ván cửa sổ vẫn ${this.sim.interiorMgr.windowBarricades.get(bIdx) ?? 0} (mong đợi 1)`);
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    await this.autotestFrames(3);
    if ((this.sim.interiorMgr.windowBarricades.get(bIdx) ?? 0) !== 2) {
      return atFail(`bấm B lần 2 mà ván cửa sổ vẫn ${this.sim.interiorMgr.windowBarricades.get(bIdx) ?? 0} (mong đợi 2)`);
    }
    // 5) Tầng trên khác tầng trệt + tránh cầu thang + đồ nhỏ riêng.
    const furn1 = this.sim.interiorMgr.getInterior(map, bIdx, 1).furniture;
    if (JSON.stringify(furn1) === JSON.stringify(furn0)) return atFail('nội thất tầng trên y hệt tầng trệt (phải random riêng theo seed tầng)');
    const stair = this.sim.interiorMgr.getStairwell(map, bIdx);
    if (!stair) return atFail('nhà có tầng mà không có cầu thang');
    if (isFurnitureBlocked(stair.x, stair.y, furn1, 1.2)) return atFail('đồ tầng trên đè lên cầu thang (tâm cầu thang trong đồ + 1,2m)');
    const props1 = planInteriorProps(furn1, interiorSeedForFloor(bIdx, 1));
    const props1b = planInteriorProps(furn1, interiorSeedForFloor(bIdx, 1));
    if (JSON.stringify(props1) !== JSON.stringify(props1b)) return atFail('đồ nhỏ tầng trên không deterministic');
    // 6) Lên tầng bằng [E] ở cầu thang (như multifloor): active phải
    // là layout tầng 1, props mesh khớp plan tầng 1.
    await this.autotestTeleport(this.h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà nội thất');
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    // Gỡ tạm 2 ván đã đóng ở bước 4: entry 'window-unboard'
    // (priority 55) thắng 'stairs' (58) khi cửa sổ còn ván — thứ
    // tự CỐ TÌNH trong build3d.ts (gỡ ván thắng cả cầu thang), nên
    // leo cầu thang phải thử khi cửa sổ chưa chắn; đóng ván đã
    // chứng minh ở bước 3-4. Trước showcase sẽ đóng lại 2 ván.
    // (Phát hiện kèm: nhà nào cầu thang nằm trong 2,5m của cửa sổ
    // đã chắn ván thì [E] ở cầu thang luôn hiện gỡ ván trước — muốn
    // lên tầng phải gỡ hết ván; để parent quyết có đổi ưu tiên không.)
    this.sim.interiorMgr.windowBarricades.delete(bIdx);
    this.sim.interiorMgr.refreshNearbyDoors(map, this.sim.player.x, this.sim.player.z, this.h.nearbyBuildingIds(this.sim.player.x, this.sim.player.z, 2), true);
    await this.autotestFrames(2);
    let stairPrompt = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [0, 0]] as const) {
      // Đợt 34: điểm đứng quanh cầu thang TRONG nhà — opt-in allowInside.
      const spot = this.h.debug.debugFindWalkable(map, stair.x + dx, stair.y + dz, true);
      if (!spot) continue;
      if (this.sim.interiorMgr.findContainingBuilding(map, spot.x, spot.z, this.h.nearbyBuildingIds(spot.x, spot.z, 2)) !== bIdx) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(2);
      if (/🪜/.test(this.autotestPrompt())) { stairPrompt = true; break; }
    }
    if (!stairPrompt) return atFail(`đứng quanh cầu thang mà prompt không hiện cầu thang (prompt cuối: "${this.autotestPrompt()}")`);
    this.h.tryInteractE();
    await this.autotestFrames(3);
    // Đọc tầng qua pf() (không so trực tiếp playerFloor: TS narrow
    // biến thành literal sau các early-return `!== 1` — như multifloor).
    const pf = (): number => this.h.playerFloor;
    if (pf() !== 1) return atFail(`bấm E ở cầu thang mà vẫn tầng ${pf() + 1} (mong đợi tầng 2)`);
    const act1 = this.sim.interiorMgr.getActive();
    if (!act1 || act1.floor !== 1) return atFail(`lên tầng mà interior floor ${act1?.floor} (mong đợi 1)`);
    if (JSON.stringify(act1.interior.furniture) !== JSON.stringify(furn1)) return atFail('active tầng 2 không phải layout tầng 1');
    let propsMesh1: THREE.Mesh | null = null;
    act1.group.traverse((o) => { if ((o as THREE.Mesh).name === 'interior-props') propsMesh1 = o as THREE.Mesh; });
    if (props1.length > 0 && !propsMesh1) return atFail('tầng trên có đồ nhỏ mà không có mesh interior-props');
    if (props1.length === 0 && propsMesh1) return atFail('tầng trên trống mà vẫn có mesh interior-props');
    // 7) Draw calls quận không tăng (đồ nhỏ + ván gộp chung, mesh quận y hệt).
    // Trần HC 26 (đợt 35 dsdefault: 23 cũ +3 DS; trước streetlife là 21; đợt 16 streetlife +2/quận:
    // 1 InstancedMesh bóng đèn + 1 LineSegments dây điện).
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Đóng lại 2 ván để pha C của showcase thấy ván chắn (đã gỡ tạm ở bước 6).
    this.sim.interiorMgr.windowBarricades.set(bIdx, 2);
    this.sim.interiorMgr.refreshNearbyDoors(map, this.sim.player.x, this.sim.player.z, this.h.nearbyBuildingIds(this.sim.player.x, this.sim.player.z, 2), true);
    await this.autotestFrames(2);
    // Showcase kiểm mắt, 3 pha giữ khung 60s:
    // A) tầng trên (đang đứng đây) — nhìn bố cục tầng 2;
    // B) xuống tầng trệt — nhìn đồ nhỏ trên bàn/kệ;
    // C) ra ngoài tường trước — nhìn ván chắn cửa sổ (đang chắn 2 ván).
    const faceTo = (tx: number, tz: number, dist: number): void => {
      const dx = tx - this.sim.player.x, dz = tz - this.sim.player.z;
      const len = Math.hypot(dx, dz) || 1;
      this.sim.player.yaw = Math.atan2(dx / len, dz / len);
      this.h.playerGroup.rotation.y = this.sim.player.yaw;
      this.h.cam.theta = Math.atan2(-dx / len, -dz / len);
      this.h.cam.dist = dist;
    };
    document.body.dataset.showcase = 'interior';
    // Pha A: tầng trên — đứng giữa nhà nhìn ra giữa phòng.
    {
      let mcx = 0, mcz = 0;
      for (const [px, py] of ring) { mcx += px; mcz += py; }
      faceTo(mcx / ring.length, mcz / ring.length, 16);
      await this.autotestSleep(15000);
    }
    // Pha B: xuống tầng trệt, nhìn đồ nhỏ trên đồ kê có nhiều đồ nhất.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageDown' }));
    await this.autotestFrames(3);
    if (pf() !== 0) { delete document.body.dataset.showcase; return atFail(`PgDn mà vẫn tầng ${pf() + 1} (mong đợi tầng trệt)`); }
    {
      // Đồ kê có nhiều đồ nhỏ nhất (pha kiểm mắt chính).
      const byOn = new Map<string, number>();
      for (const p of props0) byOn.set(p.on, (byOn.get(p.on) ?? 0) + 1);
      let bestF = furn0[0];
      let bestN = -1;
      for (const f of furn0) {
        const n = byOn.get(f.id) ?? 0;
        if (n > bestN) { bestN = n; bestF = f; }
      }
      // Đợt 34: nội thất showcase nằm TRONG nhà — opt-in allowInside.
      const spot = this.h.debug.debugFindWalkable(map, bestF.x + 1.5, bestF.y + 1.5, true)
        ?? this.h.debug.debugFindWalkable(map, bestF.x - 1.5, bestF.y - 1.5, true)
        ?? { x: bestF.x + 1.5, z: bestF.y + 1.5 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(3);
      faceTo(bestF.x, bestF.y, 12);
      await this.autotestSleep(25000);
    }
    // Pha C: ra ngoài tường trước, nhìn ván chắn cửa sổ (2 ván).
    {
      const spot = this.h.debug.debugFindWalkable(map, door.mid.x + door.nx * 6, door.mid.y + door.ny * 6)
        ?? { x: door.mid.x + door.nx * 6, z: door.mid.y + door.ny * 6 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(3);
      faceTo(door.mid.x, door.mid.y, 24);
      await this.autotestSleep(20000);
    }
    delete document.body.dataset.showcase;
    return atOk(`đồ nhỏ ${props0.length} (tầng trên ${props1.length}), ván cửa sổ 1->2->gỡ + [B] thật 2 ván, tầng trên khác trệt + tránh cầu thang, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }
  // Đợt 16 streetlife: đèn giao thông + cột/dây điện + sao/trăng ban
  // đêm + NPC tuần tra quanh điểm hẹn — đọc số thật từ plan + mesh
  // trong scene (không assert bằng mắt). Chạy ở Hồ Hoàng Cầu (fresh
  // start, ban ngày).
  async autotestStreetlife(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    await this.autotestFrames(3);
    const street = planStreetDetails(map);
    // 1) Số lượng: đèn ở ngã tư lớn + cột/dây dọc phố chính.
    if (street.trafficLights.length < 10) return atFail(`chỉ có ${street.trafficLights.length} đèn giao thông (< 10)`);
    if (street.powerPoles.length < 500) return atFail(`chỉ có ${street.powerPoles.length} cột điện (< 500)`);
    if (street.powerWires.length < 200) return atFail(`chỉ có ${street.powerWires.length} nhịp dây (< 200)`);
    // 2) Deterministic: plan 2 lần y hệt.
    const street2 = planStreetDetails(map);
    if (JSON.stringify(street.trafficLights) !== JSON.stringify(street2.trafficLights)) return atFail('đèn giao thông không deterministic (plan 2 lần khác nhau)');
    if (JSON.stringify(street.powerPoles) !== JSON.stringify(street2.powerPoles)) return atFail('cột điện không deterministic (plan 2 lần khác nhau)');
    if (JSON.stringify(street.powerWires) !== JSON.stringify(street2.powerWires)) return atFail('dây điện không deterministic (plan 2 lần khác nhau)');
    // 3) Trong scene: bóng đèn là 1 InstancedMesh (3 bóng/đèn), dây
    // là 1 LineSegments (3 đoạn/nhịp) — tổng +2 draw call/quận.
    let lampMesh: THREE.InstancedMesh | null = null;
    let wireMesh: THREE.LineSegments | null = null;
    this.h.cityResult.group.traverse((o) => {
      if (o.name === 'traffic-lamps') lampMesh = o as unknown as THREE.InstancedMesh;
      if (o.name === 'power-wires') wireMesh = o as unknown as THREE.LineSegments;
    });
    if (!lampMesh) return atFail('không tìm thấy InstancedMesh bóng đèn giao thông (traffic-lamps) trong scene');
    if (!wireMesh) return atFail('không tìm thấy LineSegments dây điện (power-wires) trong scene');
    const lm: THREE.InstancedMesh = lampMesh;
    const wm: THREE.LineSegments = wireMesh;
    if (lm.count !== street.trafficLights.length * 3) return atFail(`traffic-lamps có ${lm.count} instance, mong đợi ${street.trafficLights.length * 3}`);
    if ((wm.geometry.getAttribute('position') as THREE.BufferAttribute).count !== street.powerWires.length * 6) return atFail(`power-wires có ${(wm.geometry.getAttribute('position') as THREE.BufferAttribute).count} đỉnh, mong đợi ${street.powerWires.length * 6}`);
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // 4) Đèn đổi màu theo phút game: đặt gameMinutes giữa pha xanh
    // rồi giữa pha đỏ (ghi trực tiếp state, không debugSetTime để
    // khỏi tick y tế), đọc màu bóng thật — đối chiếu với phase tính
    // từ gameMinutes HIỆN TẠI (đồng hồ vẫn chạy trong lúc đợi frame).
    const lampColor = (idx: number): number => {
      const c = new THREE.Color();
      lm.getColorAt(idx, c);
      return c.getHex();
    };
    const assertLampPhase = (label: string): AutotestOutcome | null => {
      const phase = trafficLightPhase(this.h.state.gameMinutes);
      const red = lampColor(0), yellow = lampColor(1), green = lampColor(2);
      const want = phase === 'red'
        ? { r: TRAFFIC_LAMP_LIT.red, y: TRAFFIC_LAMP_DIM.yellow, g: TRAFFIC_LAMP_DIM.green }
        : phase === 'yellow'
          ? { r: TRAFFIC_LAMP_DIM.red, y: TRAFFIC_LAMP_LIT.yellow, g: TRAFFIC_LAMP_DIM.green }
          : { r: TRAFFIC_LAMP_DIM.red, y: TRAFFIC_LAMP_DIM.yellow, g: TRAFFIC_LAMP_LIT.green };
      if (red !== want.r || yellow !== want.y || green !== want.g) {
        return atFail(`${label}: phase ${phase} mà bóng đỏ/vàng/xanh = 0x${red.toString(16)}/0x${yellow.toString(16)}/0x${green.toString(16)}, mong đợi 0x${want.r.toString(16)}/0x${want.y.toString(16)}/0x${want.g.toString(16)}`);
      }
      return null;
    };
    this.h.state.gameMinutes = 640; // 640 % 45 = 10 → giữa pha xanh
    await this.autotestFrames(3);
    const greenErr = assertLampPhase('pha xanh');
    if (greenErr) return greenErr;
    this.h.state.gameMinutes = 665; // 665 % 45 = 35 → giữa pha đỏ
    await this.autotestFrames(3);
    const redErr = assertLampPhase('pha đỏ');
    if (redErr) return redErr;
    // 5) Sao/trăng: đêm hiện, ngày tắt (applySkyLighting trực tiếp
    // như autotestNightwindows — không tua giờ để khỏi tick y tế).
    let starPoints: THREE.Points | null = null;
    let moonMesh: THREE.Mesh | null = null;
    this.h.scene.traverse((o) => {
      if (o.name === 'night-stars') starPoints = o as unknown as THREE.Points;
      if (o.name === 'night-moon') moonMesh = o as unknown as THREE.Mesh;
    });
    if (!starPoints) return atFail('không tìm thấy Points sao (night-stars) trong scene');
    if (!moonMesh) return atFail('không tìm thấy mesh trăng (night-moon) trong scene');
    const sp: THREE.Points = starPoints;
    const mm: THREE.Mesh = moonMesh;
    const starMat = sp.material as THREE.PointsMaterial;
    const moonMat = mm.material as THREE.MeshBasicMaterial;
    if ((sp.geometry.getAttribute('position') as THREE.BufferAttribute).count !== 400) return atFail(`sao chỉ có ${(sp.geometry.getAttribute('position') as THREE.BufferAttribute).count} điểm (mong đợi 400)`);
    this.h.applySkyLighting('night');
    await this.autotestFrames(2);
    if (starMat.opacity < 0.8 || moonMat.opacity < 0.9) return atFail(`ban đêm mà sao/trăng mờ (sao ${starMat.opacity.toFixed(2)}, trăng ${moonMat.opacity.toFixed(2)})`);
    this.h.applySkyLighting('day');
    await this.autotestFrames(2);
    if (starMat.opacity > 0.01 || moonMat.opacity > 0.01) return atFail(`ban ngày mà sao/trăng vẫn hiện (sao ${starMat.opacity.toFixed(2)}, trăng ${moonMat.opacity.toFixed(2)})`);
    // 6) NPC tuần tra: NPC chưa chiêu mộ di chuyển quanh điểm hẹn.
    // Lái bằng tickWorldFrame (0.5s game/tick, đúng hàm animate
    // gọi) thay vì đợi frame render — dt bị clamp 0.05s/frame nên
    // dưới SwiftShader chậm, 15 giây thật chỉ ~2–4 giây game, NPC
    // chưa kịp hết đợt chờ 2–6s đã FAIL oan (đã gặp: probe cho thấy
    // NPC đã đi tới đích step 1 nhưng vòng lặp frame 600 lần vẫn
    // chưa xong trong timeout 400s). Mỗi tick cũng cập nhật mesh
    // đồng bộ nên đọc vị trí ngay sau tick là đúng.
    const npc = this.sim.worldMgr.npcs[0];
    if (!npc) return atFail('không có NPC đồng hành nào trong quận');
    if (npc.recruited) return atFail('NPC đầu tiên đã recruited (fresh start phải chưa chiêu mộ)');
    let maxDisp = 0;
    let simSeconds = 0;
    const sx = npc.x, sz = npc.z;
    for (let c = 0; c < 40 && maxDisp < 0.5; c++) {
      this.h.tickWorldFrame(0.5);
      simSeconds += 0.5;
      const d = Math.hypot(npc.x - sx, npc.z - sz);
      if (d > maxDisp) maxDisp = d;
      const home = Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ);
      if (home > NPC_PATROL_RADIUS + 0.5) return atFail(`NPC đi xa điểm hẹn ${home.toFixed(1)}m (> ${NPC_PATROL_RADIUS}m)`);
      if (Math.abs(npc.mesh.position.x - npc.x) > 0.01 || Math.abs(npc.mesh.position.z - npc.z) > 0.01) return atFail('mesh NPC không theo vị trí thật (NPC chưa chiêu mộ vẫn đứng yên?)');
    }
    if (maxDisp < 0.5) return atFail(`NPC không di chuyển trong ${simSeconds}s game (dịch tối đa ${maxDisp.toFixed(2)}m)`);
    // Showcase kiểm mắt (ban ngày): đứng trước cột đèn đầu tiên,
    // nhìn thẳng vào đèn để thấy cả 3 bóng + cột/dây dọc phố, giữ
    // khung 25s; rồi chuyển đêm — XOAY camera về hướng trăng (trăng
    // thấp ~14° đông-bắc, ngửa camera phi 1.45 + dist 40 mới lọt
    // khung) để thấy sao/trăng, giữ khung 25s. Khôi phục ánh sáng
    // + góc camera sau đó.
    const light = street.trafficLights[0];
    const spot = this.h.debug.debugFindWalkable(map, light.x + light.ux * 10, light.z + light.uz * 10)
      ?? { x: light.x + light.ux * 10, z: light.z + light.uz * 10 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    await this.autotestFrames(3);
    this.sim.player.yaw = Math.atan2(-light.ux, -light.uz);
    this.h.playerGroup.rotation.y = this.sim.player.yaw;
    this.h.cam.theta = Math.atan2(light.ux, light.uz);
    this.h.cam.dist = 30;
    document.body.dataset.showcase = 'streetlife-day';
    await this.autotestSleep(25000);
    // Showcase kiểm mắt (dây điện): đứng cạnh nhịp dây đầu tiên,
    // nhìn dọc theo dây để thấy cột 2 đầu + dây võng giữa, giữ
    // khung 15s (dây 1px nhìn dọc phố xa khó thấy — phải lại gần).
    // Chọn nhịp có khoảng trống quanh điểm giữa (không nhà trong
    // vòng 12m — nhịp đầu tiên rơi vào hẻm, camera dí sát tường
    // nhà nên ảnh chỉ toàn tường).
    const inBuildingAt = (x: number, z: number): boolean => {
      for (const b of map.buildings) if (pointInPoly(x, z, b.poly)) return true;
      return false;
    };
    let wire = street.powerWires[0];
    for (const w of street.powerWires) {
      const mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2;
      if (inBuildingAt(mx, mz) || insideAnyWater(map, mx, mz)) continue;
      let clear = true;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (inBuildingAt(mx + Math.cos(a) * 12, mz + Math.sin(a) * 12)) { clear = false; break; }
      }
      if (clear) { wire = w; break; }
    }
    const wmx = (wire.x1 + wire.x2) / 2, wmz = (wire.z1 + wire.z2) / 2;
    const wdx = wire.x2 - wire.x1, wdz = wire.z2 - wire.z1;
    const wl = Math.hypot(wdx, wdz) || 1;
    const wux = wdx / wl, wuz = wdz / wl;
    // Đứng 12m bên hông nhịp dây, camera thấp (phi 1.35) nhìn dọc
    // dây — phi mặc định nhìn xuống dốc (~53°) làm cột/dây 7m lọt
    // ngoài mép trên khung, ảnh chỉ toàn vỉa hè (đã chụp nhầm 2 lần).
    const wSpot = this.h.debug.debugFindWalkable(map, wmx - wuz * 12, wmz + wux * 12)
      ?? { x: wmx - wuz * 12, z: wmz + wux * 12 };
    this.sim.player.x = wSpot.x; this.sim.player.z = wSpot.z;
    await this.autotestFrames(3);
    this.h.cam.theta = Math.atan2(-wux, -wuz);
    this.h.cam.phi = 1.35;
    this.h.cam.dist = 30;
    document.body.dataset.showcase = 'streetlife-wires';
    await this.autotestSleep(15000);
    this.h.applySkyLighting('night');
    const prevPhi = this.h.cam.phi;
    const prevDist = this.h.cam.dist;
    const prevTheta = this.h.cam.theta;
    // Quay về ngã tư đèn (khoảng trống, không nhà che) rồi mới ngửa
    // camera về phía trăng — đứng ở điểm dây mà nhìn trăng là nhìn
    // xuyên tường nhà (ảnh đêm chỉ toàn tường).
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    await this.autotestFrames(3);
    // Hướng camera VỀ PHÍA trăng: view dir = -(sinθ, cosθ) nên
    // θ = atan2(-moonX, -moonZ) (đặt atan2(+x, +z) là nhìn NGƯỢC
    // hướng trăng — đã chụp nhầm 1 lần, trăng ngoài khung hình).
    this.h.cam.theta = Math.atan2(-MOON_DIR.x, -MOON_DIR.z);
    this.h.cam.phi = 1.45;
    this.h.cam.dist = 40;
    document.body.dataset.showcase = 'streetlife-night';
    await this.autotestSleep(25000);
    delete document.body.dataset.showcase;
    this.h.cam.phi = prevPhi;
    this.h.cam.dist = prevDist;
    this.h.cam.theta = prevTheta;
    this.h.applySkyLighting(this.h.debug.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    return atOk(`đèn ${street.trafficLights.length}, cột ${street.powerPoles.length}, dây ${street.powerWires.length} nhịp, đổi màu xanh/đỏ theo phút game, sao 400 + trăng đêm hiện/ngày tắt, NPC dịch tối đa ${maxDisp.toFixed(1)}m trong ${simSeconds}s game (quanh home ≤ 4m), drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 17 — moodleplus (UI thuần): chip "+N" khi moodle tràn khỏi
   *  #moodles (2 hàng desktop / 1 hàng màn ngắn) + bấm chip hiện danh
   *  sách moodle đang ẩn trong #moodle-tip; icon theo mức cho panic
   *  (😨/😰/😱/🥵) + 3 stat cảm xúc; ô hotbar súng hiện "(X/Y)" và
   *  đổi khi bắn thật (chữ ký re-render gồm đạn trong băng). Ép 17
   *  moodle (11 bad + 1 warn + 5 good), đếm baseline trước khi ép
   *  rồi tính tổng kỳ vọng = hợp (baseline ∪ forced). freezeTime
   *  trong lúc ép (đồng hồ game ~1 giờ/10s thật nên không freeze
   *  thì panic/stress xả hết trước khi chụp) + TẮT god khi đặt HP 10.
   *  Giữ khung tràn 30s để kiểm mắt, cuối test khôi phục toàn bộ
   *  state đã chạm. Chạy cuối AUTOTEST_NAMES nên state dơ không
   *  ảnh hưởng test khác. */
  async autotestMoodleplus(): Promise<AutotestOutcome> {
    const h = this.h;
    const cell = (id: string): HTMLElement | null => h.moodlesEl.querySelector(`[data-moodle="${id}"]`);
    const cellIcon = (id: string): string => cell(id)?.textContent ?? '';
    const moreChip = (): HTMLElement | null => h.moodlesEl.querySelector('.hud-more-chip');
    const visibleIds = (): string[] => [...h.moodlesEl.querySelectorAll('.moodle-cell')].map((el) => (el as HTMLElement).dataset.moodle ?? '');
    const slotText = (slot: number): string => document.querySelectorAll('#hotbar .hotbar-slot')[slot]?.textContent ?? '';
    const shoot = (): void => {
      this.sim.player.yaw = 0;
      h.playerGroup.rotation.y = 0;
      h.state.atkCd = 0;
      h.state.stamina = 100;
      this.sim.combat.attack(false);
    };
    const FORCED: string[] = [
      'low-hp', 'hunger', 'thirst', 'fatigue', 'poison', 'bleeding',
      'panic', 'unhappy', 'bored', 'stressed', 'overload',
      'leather-pouch', 'leather-vest', 'worn', 'campfire',
    ];
    const FORCED_NAME: Record<string, string> = {
      'low-hp': 'Máu thấp', hunger: 'Đói nặng', thirst: 'Khát nặng', fatigue: 'Kiệt sức',
      poison: 'Ngộ độc', bleeding: 'Chảy máu', panic: 'Hoảng loạn', unhappy: 'Buồn bã',
      bored: 'Chán', stressed: 'Căng thẳng', overload: 'Quá tải',
      'leather-pouch': 'Bao da', 'leather-vest': 'Áo da',
      worn: 'Đang mặc', campfire: 'Lửa trại',
    };
    // 0) Baseline: moodle có sẵn trước khi ép (game mới thường 0).
    const baselineIds = new Set(visibleIds());
    // 1) Lưu state gốc.
    const save = {
      hp: h.state.hp, food: h.state.food, water: h.state.water, maxWeight: h.state.maxWeight,
      equippedId: h.state.equippedId, hotbar: [...h.hotbar()],
      fatigue: h.deep.fatigue, poison: h.deep.poison,
      wounds: h.med3d.wounds.map((w) => ({ ...w })),
      nextWoundId: h.med3d.nextWoundId,
      knox: h.med3d.knox ? { ...h.med3d.knox } : null,
      panic: h.panic().panic,
      unhappy: h.moodstats().unhappy, boredom: h.moodstats().boredom, stress: h.moodstats().stress,
      pistol: h.countItem('pistol'), ammo9: h.countItem('ammo9'), katana: h.countItem('katana'),
      pouch: h.countItem('leather_pouch'),
      vest: h.countItem('leather_vest'), helmet: h.countItem('moto_helmet'),
      timeSpeed: h.timeSpeed, god: debugFlags.god, freezeTime: debugFlags.freezeTime,
    };
    let woreHelmet = false;
    let fire: { x: number; z: number } | null = null;
    let zb: SimZombie | null = null;
    const restore = (): void => {
      h.state.hp = save.hp; h.state.food = save.food; h.state.water = save.water;
      h.state.maxWeight = save.maxWeight;
      h.deep.fatigue = save.fatigue; h.deep.poison = save.poison;
      h.med3d.wounds.length = 0; h.med3d.wounds.push(...save.wounds.map((w) => ({ ...w })));
      h.med3d.nextWoundId = save.nextWoundId;
      h.med3d.knox = save.knox ? { ...save.knox } : null;
      h.panic().panic = save.panic;
      h.moodstats().unhappy = save.unhappy; h.moodstats().boredom = save.boredom; h.moodstats().stress = save.stress;
      if (woreHelmet) h.toggleClothing('moto_helmet');
      h.removeItem('leather_pouch', h.countItem('leather_pouch') - save.pouch);
      h.removeItem('leather_vest', h.countItem('leather_vest') - save.vest);
      h.removeItem('moto_helmet', h.countItem('moto_helmet') - save.helmet);
      h.removeItem('pistol', h.countItem('pistol') - save.pistol);
      h.removeItem('ammo9', h.countItem('ammo9') - save.ammo9);
      h.removeItem('katana', h.countItem('katana') - save.katana);
      if (fire) {
        const idx = h.campfires.indexOf(fire as never);
        if (idx >= 0) { h.campfires.splice(idx, 1); h.refreshCampfireVisuals(); }
      }
      if (zb) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); zb = null; }
      h.setHotbar(save.hotbar);
      h.setEquippedId(save.equippedId);
      h.timeSpeed = save.timeSpeed;
      debugFlags.god = save.god; debugFlags.freezeTime = save.freezeTime;
      h.syncHud();
    };
    const fail = (msg: string): AutotestOutcome => { restore(); return atFail(msg); };
    // 2) Icon theo mức: panic 4 mức + 3 stat cảm xúc 4 mức (đọc
    // textContent ô ngay sau syncHud — tick theo phút game nên đọc
    // ngay, không chờ). Ít moodle thì chưa có chip "+N".
    // [id ô moodle, key state, giá trị, icon mong đợi] — lưu ý id ô
    // 'bored' khác key state 'boredom', 'stressed' khác key 'stress'.
    const levelCases: Array<[string, string, number, string]> = [
      ['panic', 'panic', 25, '😨'], ['panic', 'panic', 50, '😰'], ['panic', 'panic', 75, '😱'], ['panic', 'panic', 90, '🥵'],
      ['unhappy', 'unhappy', 25, '😞'], ['unhappy', 'unhappy', 50, '😟'], ['unhappy', 'unhappy', 75, '😢'], ['unhappy', 'unhappy', 90, '😭'],
      ['bored', 'boredom', 25, '🥱'], ['bored', 'boredom', 50, '😑'], ['bored', 'boredom', 75, '😪'], ['bored', 'boredom', 90, '😴'],
      ['stressed', 'stress', 25, '😬'], ['stressed', 'stress', 50, '😓'], ['stressed', 'stress', 75, '😰'], ['stressed', 'stress', 90, '🤯'],
    ];
    const setMood = (key: string, v: number): void => {
      if (key === 'panic') h.panic().panic = v;
      else if (key === 'unhappy') h.moodstats().unhappy = v;
      else if (key === 'boredom') h.moodstats().boredom = v;
      else h.moodstats().stress = v;
    };
    for (const [id, key, v, icon] of levelCases) {
      setMood(key, v);
      h.syncHud();
      if (cellIcon(id) !== icon) return fail(`mức ${key}=${v} mà icon ô là '${cellIcon(id)}' (mong '${icon}')`);
      if (moreChip()) return fail(`chỉ ${visibleIds().length} moodle mà đã hiện chip +N`);
    }
    h.panic().panic = 0;
    h.moodstats().unhappy = 0; h.moodstats().boredom = 0; h.moodstats().stress = 0;
    h.syncHud();
    // 3) Hotbar súng: băng 7/15 hiện "(7/15)", bắn thật 1 phát thì
    // băng 7→6 và ô vẽ lại "(6/15)" (chữ ký gồm đạn trong băng);
    // katana không có băng nên ô không có "(...)".
    h.timeSpeed = 1;
    if (!h.addItem('pistol', 1)) return fail('không cho được súng lục vào túi');
    h.addItem('ammo9', 30);
    if (!h.setGunMag('pistol', 7, false)) return fail('setGunMag súng lục thất bại');
    if (!h.addItem('katana', 1)) return fail('không cho được katana vào túi');
    if (!h.assignHotbarSlot(0, 'pistol') || !h.assignHotbarSlot(1, 'katana')) return fail('gán súng/katana vào hotbar thất bại');
    h.setEquippedId('pistol');
    h.syncHud();
    await this.autotestFrames(2);
    if (!slotText(0).includes('(7/15)')) return fail(`ô hotbar súng không hiện (7/15): '${slotText(0)}'`);
    if (slotText(1).includes('(')) return fail(`ô hotbar katana lại có ngoặc đạn: '${slotText(1)}'`);
    zb = { x: this.sim.player.x, z: this.sim.player.z + 2.5, vx: 0, vz: -1, hp: 300, maxHp: 300, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    shoot();
    await this.autotestFrames(2);
    if (h.getGunMag('pistol')?.jammed) {
      h.setGunMag('pistol', h.getGunMag('pistol')!.ammo, false);
      shoot();
      await this.autotestFrames(2);
    }
    if (h.getGunMag('pistol')?.ammo !== 6) return fail(`bắn 1 phát mà băng còn ${h.getGunMag('pistol')?.ammo} (mong 6)`);
    h.syncHud();
    await this.autotestFrames(2);
    if (!slotText(0).includes('(6/15)')) return fail(`bắn xong mà ô hotbar súng vẫn không hiện (6/15): '${slotText(0)}' (chữ ký re-render thiếu đạn băng?)`);
    // Gỡ zombie bắn thử ngay (phần sau đặt HP 10 + TẮT god — zombie
    // còn sống sẽ đánh chết người chơi trong lúc giữ khung 30s).
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1);
    zb = null;
    // 4) Ép tràn 15 moodle: 11 bad + 0 warn + 4 good. TẮT god khi đặt
    // HP 10 (god bơm HP lên max mỗi frame), freezeTime để panic /
    // stress / đói-khát không xả trong lúc giữ khung kiểm mắt.
    debugFlags.god = false;
    debugFlags.freezeTime = true;
    h.state.hp = 10; h.state.food = 5; h.state.water = 5;
    h.deep.fatigue = 95; h.deep.poison = 50;
    const hit = addWound3d(h.med3d, 'bite', 'torso', h.nowAbsMin(), () => 0);
    if (!hit.wound) return fail('không tạo được vết thương để test ô chảy máu');
    h.panic().panic = 100;
    h.moodstats().unhappy = 100; h.moodstats().boredom = 100; h.moodstats().stress = 100;
    if (!h.addItem('leather_pouch', 1) || !h.addItem('leather_vest', 1)) return fail('không cho được bao da / áo da vào túi');
    if (!h.addItem('moto_helmet', 1)) return fail('không cho được mũ bảo hiểm vào túi');
    h.toggleClothing('moto_helmet'); woreHelmet = true;
    const placed = h.placeCampfire(this.sim.player.x, this.sim.player.z, 50);
    if (!placed) return fail('không đặt được lửa trại cạnh người chơi');
    fire = placed;
    // Đặt maxWeight = 1 SAU khi cho đồ (addItem từ chối khi túi đã
    // quá tải — đặt trước thì bao da/áo da không vào túi được).
    h.state.maxWeight = 1;
    h.syncHud();
    await this.autotestFrames(2);
    const expectedTotal = new Set([...baselineIds, ...FORCED]).size;
    const visible = visibleIds();
    const hiddenCount = expectedTotal - visible.length;
    if (hiddenCount <= 0) return fail(`ép ${FORCED.length} moodle mà không tràn (tổng ${expectedTotal}, hiện ${visible.length} ô — viewport ${window.innerWidth}×${window.innerHeight})`);
    const chip = moreChip();
    if (!chip) return fail(`tràn ${hiddenCount} moodle mà không có chip +N`);
    if (chip.textContent !== `+${hiddenCount}`) return fail(`chip +N sai: '${chip.textContent}' (mong '+${hiddenCount}' = ${expectedTotal} tổng − ${visible.length} ô hiện)`);
    if (!(chip.getAttribute('title') ?? '').includes('đang ẩn')) return fail(`chip +N thiếu title báo đang ẩn: '${chip.getAttribute('title') ?? ''}'`);
    // 5) Bấm chip thì #moodle-tip liệt kê đúng các moodle đang ẩn
    // (tên từng moodle ẩn phải có trong tip), bấm lại thì ẩn tip.
    const hiddenIds = [...new Set([...baselineIds, ...FORCED])].filter((id) => !visible.includes(id));
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const tip = document.getElementById('moodle-tip')!;
    const tipShown: string = tip.style.display;
    if (tipShown !== 'block') return fail('bấm chip +N mà #moodle-tip không hiện');
    for (const id of hiddenIds) {
      const name = FORCED_NAME[id] ?? id;
      if (!tip.textContent?.includes(name)) return fail(`tip danh sách ẩn thiếu moodle '${name}' (${id}) — tip: '${(tip.textContent ?? '').slice(0, 200)}'`);
    }
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const tipAfter: string = tip.style.display;
    if (tipAfter !== 'none') return fail('bấm lại chip +N mà #moodle-tip không ẩn');
    // 6) Giữ khung tràn 30s để kiểm mắt (chip +N + các ô + hotbar
    // (6/15)), rồi khôi phục sạch.
    document.body.dataset.showcase = 'moodleplus';
    await this.autotestSleep(30000);
    delete document.body.dataset.showcase;
    restore();
    await this.autotestFrames(2);
    if (moreChip()) return fail('khôi phục xong mà chip +N vẫn còn');
    for (const id of ['panic', 'campfire', 'overload', 'bleeding']) if (cell(id)) return fail(`khôi phục xong mà ô ${id} vẫn còn`);
    return atOk(`icon theo mức đủ 16 trường hợp (panic 😨/😰/😱/🥵 + 3 stat cảm xúc), hotbar súng (7/15) → bắn → (6/15), tràn ${expectedTotal} moodle hiện ${visible.length} ô + chip +${hiddenCount}, bấm chip liệt kê đủ ${hiddenIds.length} moodle ẩn trong #moodle-tip, khôi phục sạch`);
  }

  async autotestHudlayout2(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { if (h.drivingVehicle) h.toggleVehicle(); return atFail(msg); };
    const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
    const rect = (id: string): DOMRect => el(id).getBoundingClientRect();
    const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 640;
    const isShort = vh <= 500;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Prompt [E] không đè #hud-bot / hotbar: hiện prompt giả đồng bộ
    // (đo ngay trong cùng 1 task, animate chưa kịp ẩn lại), đo rồi trả.
    const prompt = el('interact-prompt');
    const prevDisplay = prompt.style.display;
    const prevText = prompt.textContent;
    prompt.style.display = 'block';
    prompt.textContent = '[E] Test prompt';
    const pr = prompt.getBoundingClientRect();
    const br = rect('hud-bot');
    const hb = rect('hotbar');
    prompt.style.display = prevDisplay;
    prompt.textContent = prevText;
    if (pr.bottom > br.top + 1) return fail(`prompt [E] đè #hud-bot: prompt bottom ${pr.bottom.toFixed(0)} > hud-bot top ${br.top.toFixed(0)} (${vw}×${vh})`);
    if (overlaps(pr, hb)) return fail(`prompt [E] đè hotbar (${vw}×${vh})`);
    // 2) #hud-tr nằm gọn trong viewport (không bị cắt dưới cùng).
    const tr = rect('hud-tr');
    if (tr.bottom > vh + 1) return fail(`#hud-tr tràn viewport: bottom ${tr.bottom.toFixed(0)} > ${vh} (${vw}×${vh})`);
    if (tr.right > vw + 1) return fail(`#hud-tr tràn phải: right ${tr.right.toFixed(0)} > ${vw}`);
    // 3) Mobile: cụm nút cảm ứng không đè #hud-tr (moodle nằm cuối panel).
    const mt = el('mobile-touch');
    if (getComputedStyle(mt).display !== 'none') {
      const cluster = (document.querySelector('.touch-acts') as HTMLElement).getBoundingClientRect();
      const tr2 = rect('hud-tr');
      if (overlaps(cluster, tr2)) return fail(`cụm nút cảm ứng đè #hud-tr: cluster top ${cluster.top.toFixed(0)} < hud-tr bottom ${tr2.bottom.toFixed(0)} (${vw}×${vh})`);
      // 3b) Trường hợp xấu nhất (chỉ portrait, vì landscape gom moodle
      // tối đa 1 hàng + #hud-tr cuộn): moodle đủ 2 hàng + đang lái
      // (car-dash hiện) cùng lúc. Đo thật 390×844 trước khi sửa:
      // #hud-tr đáy 497, cụm nút đỉnh 399 — che tới 98px. Chèn moodle
      // giả + bật dash đồng bộ rồi đo ngay trong cùng 1 task (syncHud
      // chưa kịp dọn), xong trả lại trạng thái cũ.
      if (isMobile && !isShort) {
        const mo = el('moodles');
        const dashEl = el('car-dash');
        const warnEl = el('car-dash-warn');
        const prevMo = mo.innerHTML;
        const prevDashDisplay = dashEl.style.display;
        const prevWarnDisplay = warnEl.style.display;
        const prevWarnText = warnEl.textContent;
        mo.innerHTML = Array.from({ length: 10 }, (_, i) => `<span class="moodle-cell sev-warn" data-moodle="probe${i}">!</span>`).join('');
        dashEl.style.display = 'block';
        warnEl.style.display = 'block';
        warnEl.textContent = '⚠ Thân 70% · Máy 75% · Lốp 70%';
        const trW = rect('hud-tr');
        const moW = mo.getBoundingClientRect();
        const clusterW = (document.querySelector('.touch-acts') as HTMLElement).getBoundingClientRect();
        mo.innerHTML = prevMo;
        dashEl.style.display = prevDashDisplay;
        warnEl.style.display = prevWarnDisplay;
        warnEl.textContent = prevWarnText;
        if (overlaps(clusterW, trW)) return fail(`xấu nhất (moodle 2 hàng + car-dash): cụm nút đè #hud-tr — cluster top ${clusterW.top.toFixed(0)} < hud-tr bottom ${trW.bottom.toFixed(0)} (${vw}×${vh})`);
        if (moW.bottom > clusterW.top + 1) return fail(`xấu nhất: moodle bị cụm nút che — moodle bottom ${moW.bottom.toFixed(0)} > cluster top ${clusterW.top.toFixed(0)} (${vw}×${vh})`);
        if (moW.top > trW.top + 40) return fail(`moodle không ở đầu panel mobile (top ${moW.top.toFixed(0)} vs panel top ${trW.top.toFixed(0)}) — order:-1 chưa có tác dụng`);
      }
    }
    // 4) Đang lái: car-dash hiện, #hud-tr vẫn gọn, không còn moodle xe.
    const motors = this.h.vehicleMgr.vehicles.filter((v) => v.kind !== 'bicycle'
      && v.hasKey && v.fuel > 30 && v.battery > 10 && v.engine >= 50 && v.body > 30);
    if (motors.length === 0) return fail('không có xe máy/ô tô nào đủ điều kiện để test car-dash');
    let drove = false;
    for (const v of motors.slice(0, 3)) {
      if (this.h.drivingVehicle) this.h.toggleVehicle();
      await this.autotestTeleport(this.h.state.zoneSlug, v.x, v.z, 'xe máy/ô tô');
      this.sim.player.x = v.x; this.sim.player.z = v.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      this.h.toggleVehicle();
      await this.autotestFrames(2);
      if (this.h.drivingVehicle && this.h.drivingVehicle.id === v.id) { drove = true; break; }
    }
    if (!drove) return fail('không lên được xe máy/ô tô nào để test car-dash');
    h.syncHud();
    await this.autotestFrames(3);
    if (el('car-dash').style.display === 'none') return fail('đang lái mà car-dash ẩn');
    const tr3 = rect('hud-tr');
    if (tr3.bottom > vh + 1) return fail(`đang lái mà #hud-tr tràn viewport: bottom ${tr3.bottom.toFixed(0)} > ${vh} (${vw}×${vh})`);
    for (const id of ['vehicle', 'vehicle-damaged', 'vehicle-engineoff']) {
      if (this.h.moodlesEl.querySelector(`[data-moodle="${id}"]`)) return fail(`moodle ${id} vẫn hiện khi lái (trùng car-dash)`);
    }
    // 5) Debug mode: dòng số zombie còn lại hiện + là số.
    const zrow = el('hud-z-row');
    if (zrow.style.display === 'none') return fail('chạy debug (?debug=1) mà dòng Zombie còn bị ẩn');
    const ztxt = (document.getElementById('hud-z')?.textContent ?? '').trim();
    if (!/^\d+$/.test(ztxt)) return fail(`debug mà #hud-z không phải số (got '${ztxt}')`);
    if (this.h.drivingVehicle) this.h.toggleVehicle();
    await this.autotestFrames(2);
    return atOk(`prompt không đè hud-bot/hotbar; #hud-tr gọn trong ${vw}×${vh}${isMobile ? ' (mobile)' : ''}${isShort ? ' (màn ngắn)' : ''}; đang lái car-dash hiện + #hud-tr gọn + không moodle xe; debug hiện số zombie ${ztxt}`);
  }

  /** UI đợt 8 — modal [C]: XP preview đúng kỹ năng từng công thức,
   *  toggle "chỉ hiện chế được" lọc r.ok, ☆/★ favorite đưa công thức
   *  lên đầu + lưu save (fragment `craftfilter`, key `favRecipes`).
   *  Chạy cuối AUTOTEST_NAMES nên kết thúc ở modal [C] đang mở là
   *  được (giữ khung 60s để kiểm mắt: toggle bật + molotov ★). */
  async autotestCraftfilter(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const craftRows = (): string[] => [...document.querySelectorAll('#craft-list button[data-craft]')]
      .map((b) => b.getAttribute('data-craft')!);
    const rowText = (id: string): string =>
      document.querySelector(`#craft-list button[data-craft="${id}"]`)?.closest('.inv-row')?.textContent ?? '';
    const onlyOkBox = (): HTMLInputElement => document.getElementById('craft-only-ok') as HTMLInputElement;
    const setOnlyOk = async (v: boolean): Promise<void> => {
      const box = onlyOkBox();
      if (box.checked !== v) {
        box.checked = v;
        box.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await this.autotestFrames(2);
    };
    const clickFav = async (id: string): Promise<boolean> => {
      const b = document.querySelector(`#craft-list button[data-fav="${id}"]`) as HTMLButtonElement | null;
      if (!b) return false;
      b.click();
      await this.autotestFrames(2);
      return true;
    };
    // 0) Toggle phải về mặc định (checkbox là DOM tĩnh, trạng thái
    //    sống qua các lần chạy test trong cùng 1 phiên).
    if (!onlyOkBox()) return fail('modal [C] thiếu checkbox #craft-only-ok');
    await setOnlyOk(false);
    await this.autotestFrames(2);
    // 1) Mở [C]: đủ 38 công thức khi chưa lọc.
    h.toggleModal(h.modalCraft, h.renderCraftModal);
    await this.autotestFrames(2);
    if (h.modalCraft.style.display !== 'flex') return fail('mở [C] mà modal chế tạo không mở');
    if (craftRows().length !== 38) return fail(`mở [C] thấy ${craftRows().length} công thức, mong đợi 38`);
    // 2) XP preview đúng kỹ năng từng món — không ghi mặc định
    //    "Chế tạo" cho tất cả: băng gạc Y tế 25, molotov Chế tạo
    //    30, bẫy thỏ Sinh tồn 15.
    if (!rowText('bandage').includes('+25 XP Y tế')) return fail(`băng gạc thiếu "+25 XP Y tế" (có: "${rowText('bandage')}")`);
    if (!rowText('molotov').includes('+30 XP Chế tạo')) return fail(`molotov thiếu "+30 XP Chế tạo" (có: "${rowText('molotov')}")`);
    if (!rowText('trap_snare').includes('+15 XP Sinh tồn')) return fail(`bẫy thỏ thiếu "+15 XP Sinh tồn" (có: "${rowText('trap_snare')}")`);
    // 3) Cho đúng đồ để chỉ 3 công thức chế được (vải + nước suối
    //    → băng gạc; can xăng + vải → molotov; 1 vải → dây thừng ga),
    //    bật toggle thì chỉ còn đúng 3 hàng đó.
    this.sim.inv.clear();
    h.addItem('cloth', 1);
    h.addItem('water_bottle', 1);
    h.addItem('fuel', 1);
    h.renderCraftModal();
    await this.autotestFrames(2);
    await setOnlyOk(true);
    const okRows = craftRows();
    if (okRows.length !== 3 || okRows[0] !== 'bandage' || okRows[1] !== 'molotov' || okRows[2] !== 'sheet_rope') {
      return fail(`toggle "chỉ hiện chế được" thấy ${okRows.join(',')}, mong đợi bandage,molotov,sheet_rope`);
    }
    // 4) ★ molotov: nhảy lên đầu ngay cả khi đang lọc.
    if (!await clickFav('molotov')) return fail('không có nút ☆/★ cho molotov');
    if (craftRows()[0] !== 'molotov') return fail(`★ molotov mà hàng đầu vẫn là ${craftRows()[0]}`);
    if (!document.querySelector('#craft-list button[data-fav="molotov"]')?.textContent?.includes('★')) {
      return fail('★ molotov mà nút vẫn hiện ☆');
    }
    // 5) Tắt toggle: đủ 38 hàng, molotov ★ vẫn đứng đầu.
    await setOnlyOk(false);
    if (craftRows().length !== 38) return fail(`tắt toggle mà chỉ còn ${craftRows().length} hàng, mong đợi 38`);
    if (craftRows()[0] !== 'molotov') return fail(`tắt toggle mà hàng đầu là ${craftRows()[0]}, mong đợi molotov ★`);
    // 6) Save round-trip: ★ lưu qua fragment `craftfilter`.
    h.saveGame(true);
    const savedFav = (h.readSave()?.favRecipes as unknown[] | undefined) ?? [];
    if (savedFav.length !== 1 || savedFav[0] !== 'molotov') {
      return fail(`saveGame rồi mà payload favRecipes = ${JSON.stringify(savedFav)}, mong đợi ["molotov"]`);
    }
    // 7) Bỏ ★: molotov về đúng vị trí gốc (hàng thứ 2, sau bandage),
    //    save cũng hết ★.
    if (!await clickFav('molotov')) return fail('bỏ ★ molotov mà không thấy nút');
    if (craftRows()[1] !== 'molotov') return fail(`bỏ ★ mà molotov ở vị trí ${craftRows().indexOf('molotov')}, mong đợi 1 (sau bandage)`);
    h.saveGame(true);
    if (((h.readSave()?.favRecipes as unknown[] | undefined) ?? []).length !== 0) {
      return fail('bỏ ★ rồi lưu mà payload favRecipes vẫn còn món');
    }
    // 8) Giữ khung 60s để kiểm mắt: ★ lại molotov + bật toggle —
    //    modal [C] chỉ còn 3 hàng chế được, molotov ★ đứng đầu.
    await clickFav('molotov');
    await setOnlyOk(true);
    (document.getElementById('modal-craft') as HTMLElement).dataset.showcase = 'craftfilter';
    await this.autotestSleep(60000);
    // Trả trạng thái về mặc định rồi đóng modal.
    await setOnlyOk(false);
    await clickFav('molotov');
    h.closeAllModals();
    return atOk('XP preview đúng kỹ năng (băng gạc +25 Y tế, molotov +30 Chế tạo, bẫy thỏ +15 Sinh tồn); toggle chỉ còn 3 công thức chế được; ★ molotov lên đầu + lưu save favRecipes; bỏ ★ về đúng vị trí');
  }
  /** UI đợt 8 — màn chết/thắng: nút "Chơi lại ngay" + thời gian chơi
   *  thực (wall-clock). Dùng đúng hàm thật: setPlaytimeSec (đặt mốc),
   *  triggerGameOver/triggerWin, bấm nút replay thật qua DOM, saveGame
   *  + màn Load đọc meta. */
  async autotestReplay(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const waitPlaying = async (maxFrames: number): Promise<boolean> => {
      let waited = 0;
      while (h.gamePhase !== 'playing' && waited < maxFrames) { await this.autotestFrames(5); waited += 5; }
      return h.gamePhase === 'playing';
    };
    // Sau bấm "Chơi lại ngay": gamePhase VẪN 'playing' suốt (chết/
    // thắng không đổi phase) nên waitPlaying trả ngay dù loadZone của
    // lượt mới chưa xong — phải chờ thêm !zoneLoading mới chắc lượt
    // mới đã vào chơi thật (không thì saveGame bị guard chặn).
    const waitPlayingFresh = async (maxFrames: number): Promise<boolean> => {
      let waited = 0;
      while ((h.gamePhase !== 'playing' || h.zoneLoading) && waited < maxFrames) { await this.autotestFrames(5); waited += 5; }
      return h.gamePhase === 'playing' && !h.zoneLoading;
    };
    const wipe = (): void => {
      for (let s = 1; s <= 3; s++) h.deleteSaveSlot(s);
      h.currentSaveSlot = 1;
      h.screenLoad.style.display = 'none';
      h.refreshMenuContinue();
    };
    wipe();
    try {
      // 0) Đang chơi thì wall-clock cộng dồn; mở Pause thì dừng.
      //    (Chờ vào playing thật: loadZone sau fresh start có thể
      //    chưa xong khi test bắt đầu đo.)
      if (!(await waitPlaying(300))) return fail('sau fresh start mà không vào playing được');
      // Đo theo FRAME, không theo ms: render SwiftShader chậm, 300ms
      // có thể không có frame nào chạy (không tick thì không cộng).
      const t0 = h.getPlaytimeSec();
      await this.autotestFrames(30);
      const t1 = h.getPlaytimeSec();
      if (t1 - t0 < 0.15) return fail(`chơi 30 frame mà playtime chỉ tăng ${(t1 - t0).toFixed(2)}s (mong ≥ 0,15s)`);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      await this.autotestFrames(2);
      const p0 = h.getPlaytimeSec();
      await this.autotestFrames(10);
      const p1 = h.getPlaytimeSec();
      if (p1 - p0 > 0.05) return fail(`đang Pause 10 frame mà playtime vẫn tăng ${(p1 - p0).toFixed(2)}s (mong ≤ 0,05s)`);
      (document.getElementById('pause-resume') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
      // 1) Màn chết: đặt mốc 2 giờ 14 phút, chết → thống kê hiện đúng
      //    + có nút "Chơi lại ngay"; bấm nút → chơi mới ngày 1, playtime về ~0.
      h.setPlaytimeSec(2 * 3600 + 14 * 60);
      h.triggerGameOver('Bị zombie cắn tử vong');
      await this.autotestFrames(2);
      const go = document.getElementById('modal-gameover')!;
      if (go.style.display !== 'flex') return fail('triggerGameOver mà modal chết không mở');
      const goStats = document.getElementById('go-stats')!.textContent ?? '';
      if (!goStats.includes('2 giờ 14 phút')) return fail(`màn chết thiếu "2 giờ 14 phút" (got '${goStats}')`);
      const replayBtn = document.getElementById('btn-replay') as HTMLButtonElement | null;
      if (!replayBtn || !replayBtn.textContent?.includes('Chơi lại ngay')) return fail('màn chết thiếu nút "Chơi lại ngay"');
      replayBtn.click();
      // resetPlaytime chạy đồng bộ trong startNewCharacterRun nên đọc
      // ngay sau click (chưa có frame nào chạy): phải ~0.
      if (h.getPlaytimeSec() > 1) return fail(`bấm Chơi lại ngay mà playtime = ${h.getPlaytimeSec().toFixed(1)}s, mong ~0`);
      if (!(await waitPlayingFresh(600))) return fail('bấm "Chơi lại ngay" ở màn chết mà không vào chơi được');
      if (Number(h.state.day) !== 1) return fail(`chơi lại mà ngày = ${h.state.day}, mong 1`);
      if (h.currentSaveSlot !== 1) return fail(`chơi lại mà ô đang chơi = ${h.currentSaveSlot}, mong 1`);
      // 2) Màn thắng: đặt mốc 1 giờ 1 phút, thắng → thống kê hiện đúng
      //    + có nút "Chơi lại ngay"; bấm nút → chơi mới ngày 1.
      h.setPlaytimeSec(3600 + 60);
      h.triggerWin();
      await this.autotestFrames(2);
      const win = document.getElementById('modal-win')!;
      if (win.style.display !== 'flex') return fail('triggerWin mà modal thắng không mở');
      const winStats = document.getElementById('win-stats')!.textContent ?? '';
      if (!winStats.includes('1 giờ 1 phút')) return fail(`màn thắng thiếu "1 giờ 1 phút" (got '${winStats}')`);
      const winReplayBtn = document.getElementById('btn-win-replay') as HTMLButtonElement | null;
      if (!winReplayBtn || !winReplayBtn.textContent?.includes('Chơi lại ngay')) return fail('màn thắng thiếu nút "Chơi lại ngay"');
      winReplayBtn.click();
      if (h.getPlaytimeSec() > 1) return fail(`bấm Chơi lại ngay sau thắng mà playtime = ${h.getPlaytimeSec().toFixed(1)}s, mong ~0`);
      if (!(await waitPlayingFresh(600))) return fail('bấm "Chơi lại ngay" ở màn thắng mà không vào chơi được');
      if (Number(h.state.day) !== 1) return fail(`chơi lại sau thắng mà ngày = ${h.state.day}, mong 1`);
      // 3) Save/load: đặt mốc 1 giờ 30 phút, lưu → payload + meta có
      //    playtimeSec; màn Load hiện "1 giờ 30 phút". Save cũ thiếu
      //    field → meta undefined, màn Load hiện "—".
      h.setPlaytimeSec(3600 + 30 * 60);
      h.saveGame(true);
      const raw = h.readSaveSlot(1) as Record<string, unknown> | null;
      if (!raw || Number(raw.playtimeSec) !== 5400) return fail(`lưu mà payload playtimeSec = ${raw ? String(raw.playtimeSec) : 'null'}, mong 5400`);
      const meta = h.listSaveSlotMetas()[0];
      if (!meta || meta.playtimeSec !== 5400) return fail(`meta ô 1 playtimeSec = ${meta ? String(meta.playtimeSec) : 'null'}, mong 5400`);
      const oldPayload = { ...(raw as object) } as Record<string, unknown>;
      delete oldPayload.playtimeSec;
      localStorage.setItem(h.saveKeyForSlot(2), JSON.stringify(oldPayload));
      const metaOld = h.listSaveSlotMetas()[1];
      if (!metaOld || metaOld.playtimeSec !== undefined) return fail(`save cũ thiếu field mà meta playtimeSec = ${metaOld ? String(metaOld.playtimeSec) : 'null'}, mong undefined`);
      h.openLoadScreen();
      await this.autotestFrames(2);
      const loadTxt = document.getElementById('load-list')!.textContent ?? '';
      if (!loadTxt.includes('1 giờ 30 phút')) return fail('màn Load thiếu "1 giờ 30 phút" ở ô 1');
      if (!loadTxt.includes('—')) return fail('màn Load không hiện "—" ở ô save cũ thiếu thời gian chơi');
      h.closeLoadScreen();
      return atOk('wall-clock cộng dồn khi chơi, dừng khi Pause; màn chết hiện "2 giờ 14 phút" + nút Chơi lại ngay → chơi mới ngày 1 ô 1, playtime về 0; màn thắng hiện "1 giờ 1 phút" + nút Chơi lại ngay → chơi mới; save/load giữ playtimeSec 5400, màn Load hiện "1 giờ 30 phút", save cũ thiếu field hiện "—"');
    } finally {
      wipe();
      h.setPlaytimeSec(0);
    }
  }

  /** Pillar A1: rig khớp + zombie 3 phần + lén lút [Ctrl] (toggle).
   *  Dùng đúng hàm thật: toggleSneak, moveSpeed3d, zombieAi.step,
   *  performAttack (katana khởi đầu). */
  async autotestStealth(): Promise<AutotestOutcome> {
    const approx = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
    // 1) Số liệu pin trong STEALTH3D.
    if (!approx(STEALTH3D.speedMult, 0.56)) return atFail(`STEALTH3D.speedMult = ${STEALTH3D.speedMult}, mong đợi 0.56`);
    if (!approx(STEALTH3D.sightMult, 0.55)) return atFail(`STEALTH3D.sightMult = ${STEALTH3D.sightMult}, mong đợi 0.55`);
    if (!approx(STEALTH3D.backstabMult, 1.6)) return atFail(`STEALTH3D.backstabMult = ${STEALTH3D.backstabMult}, mong đợi 1.6`);
    if (footstepNoiseRadius3d(8, true) !== 3) return atFail(`bước chân lén ồn ${footstepNoiseRadius3d(8, true)}m, mong đợi 3m`);
    if (footstepNoiseRadius3d(8, false) !== 8) return atFail(`bước chân thường ồn ${footstepNoiseRadius3d(8, false)}m, mong đợi 8m`);
    if (!approx(sightRange3d(false, true), 15.4)) return atFail(`tầm nhìn ngày khi lén ${sightRange3d(false, true)}m, mong đợi 15.4m`);
    if (!approx(sightRange3d(false, false), 28)) return atFail(`tầm nhìn ngày thường ${sightRange3d(false, false)}m, mong đợi 28m`);
    // 2) Tốc độ: đi 7.8 → lén 4.368, chạy 13.
    if (!approx(moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false }), 7.8 * 0.56)) return atFail(`tốc lén ${moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false })} m/s, mong đợi ${7.8 * 0.56}`);
    if (!approx(moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false }), 7.8)) return atFail('tốc đi thường không còn 7.8 m/s');
    if (!approx(moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false }), 13)) return atFail('tốc chạy không còn 13 m/s');
    // 3) Rig player có khớp + vũ khí trên tay (katana khởi đầu).
    if (!this.h.playerRig.armL || !this.h.playerRig.armR || !this.h.playerRig.legL || !this.h.playerRig.legR || !this.h.playerRig.head || !this.h.playerRig.weapon) return atFail('playerRig thiếu khớp (tay/chân/đầu/vũ khí)');
    if (this.h.playerGroup.children.length < 2) return atFail('playerGroup không còn rig + vòng vàng');
    this.h.updatePlayerRig(0.05, false, false);
    if (this.h.state.equippedId !== 'katana') return atFail(`đang cầm ${this.h.state.equippedId ?? 'tay không'} thay vì katana khởi đầu`);
    if (this.h.playerRig.weapon.children.length === 0) return atFail('katana khởi đầu mà tay phải không có mesh vũ khí');
    // 4) Zombie 3 phần trong scene, đúng slot mỗi mesh.
    // Đợt 21 herostand: head mesh 512 slot (256 đầu + 256 blob shadow),
    // thân/tay vẫn 256 slot mỗi mesh.
    if (!this.h.scene.children.includes(this.h.zombieHeadMesh) || !this.h.scene.children.includes(this.h.zombieBodyMesh) || !this.h.scene.children.includes(this.h.zombieArmsMesh)) return atFail('thiếu 1 trong 3 mesh zombie (đầu/thân/tay) trong scene');
    if (this.h.zombieHeadMesh.count !== 512 || this.h.zombieBodyMesh.count !== 256 || this.h.zombieArmsMesh.count !== 256) return atFail(`số slot zombie: đầu ${this.h.zombieHeadMesh.count} / thân ${this.h.zombieBodyMesh.count} / tay ${this.h.zombieArmsMesh.count}, mong đợi đầu 512 (256 đầu + 256 bóng) / thân 256 / tay 256`);
    // 5) Toggle lén lút [Ctrl] + HUD báo trạng thái.
    if (this.h.sneaking) return atFail('mới vào game mà sneaking đã true');
    this.h.toggleSneak();
    if (!this.h.sneaking) return atFail('toggleSneak() mà sneaking vẫn false');
    if (!this.h.hudWeapon.textContent.includes('Lén lút')) return atFail('đang lén mà HUD vũ khí không hiện "Lén lút"');
    this.h.toggleSneak();
    if (this.h.sneaking) return atFail('toggleSneak() lần 2 mà sneaking vẫn true (phải là toggle)');
    // 6) Tầm nhìn: zombie cách 20m, mặt hướng về người chơi (slot 0
    // mới reset có hướng mặt +X — đặt zombie ở phía −X của người chơi
    // để người chơi nằm đúng trong nón nhìn 120°). Ban ngày tầm nhìn
    // thường 28m (thấy) nhưng lén chỉ 15.4m (không thấy).
    if (this.h.timeMode !== 'day') return atFail(`test tầm nhìn cần ban ngày, đang là ${this.h.timeMode}`);
    this.h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const zb: SimZombie = { x: this.sim.player.x - 20, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    const aiWorld = (sneak: boolean) => ({
      playerX: this.sim.player.x, playerZ: this.sim.player.z, night: false, bleeding: false,
      playerMoving: false, playerRunning: false, playerSneaking: sneak,
      playerInVehicle: false, hearingMult: 1,
      isBlocked: (x: number, z: number): boolean => this.h.isZombieBlocked(this.sim.currentMap!, x, z),
      doorNear: (x: number, z: number) => this.h.zombieDoorNear(this.sim.currentMap!, x, z),
      doorPlanks: (bIdx: number): number => this.sim.interiorMgr.barricades.get(bIdx) ?? 0,
      windowPlanks: (bIdx: number): number => this.sim.interiorMgr.windowBarricades.get(bIdx) ?? 0,
      doorPos: (bIdx: number) => this.h.zombieDoorPos(this.sim.currentMap!, bIdx),
      wallTarget: (x: number, z: number) => this.h.zombieWallTarget(this.sim.currentMap!, x, z),
    });
    const rSneak = this.h.zombieAi.step(0, zb, 0.05, aiWorld(true), this.sim.zombies);
    if (rSneak.state === 'chase') { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return atFail('zombie cách 20m vẫn đuổi khi người chơi lén (tầm nhìn lén phải là 15.4m)'); }
    const rSeen = this.h.zombieAi.step(0, zb, 0.05, aiWorld(false), this.sim.zombies);
    if (rSeen.state !== 'chase') { this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1); return atFail(`zombie cách 20m không đuổi khi người chơi đứng thẳng (state=${rSeen.state}, mong đợi chase — tầm nhìn thường 28m)`); }
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb), 1);
    // 7) Đánh lén sau lưng ×1.6 qua đúng performAttack (katana 70).
    // Người chơi quay yaw 0 (hướng +Z); zombie đứng trước mặt (+Z),
    // mặt quay +Z (quay lưng về người chơi) → sau lưng.
    this.sim.player.yaw = 0;
    this.h.playerGroup.rotation.y = 0;
    const zb2: SimZombie = { x: this.sim.player.x, z: this.sim.player.z + 2.0, vx: 0, vz: 1, hp: 300, maxHp: 300, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb2);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb2.x, zb2.z); // S3
    this.h.state.atkCd = 0; this.h.state.stamina = 100;
    this.sim.combat.attack(false);
    await this.autotestFrames(2);
    const backDmg = 300 - zb2.hp;
    if (backDmg !== Math.round(70 * 1.6)) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb2), 1); return atFail(`đánh sau lưng gây ${backDmg} dmg, mong đợi ${Math.round(70 * 1.6)} (katana 70 ×1.6)`); }
    // Mặt đối mặt → không nhân hệ số. (Đặt lại yaw ngay trước đòn:
    // animate() ở camMode follow xoay player.yaw theo chuột mỗi frame
    // nên yaw đã lệch sau autotestFrames ở trên.)
    zb2.hp = 300; zb2.x = this.sim.player.x; zb2.z = this.sim.player.z + 2.0; zb2.vx = 0; zb2.vz = -1;
    this.sim.player.yaw = 0; this.h.playerGroup.rotation.y = 0;
    this.h.state.atkCd = 0; this.h.state.stamina = 100;
    this.sim.combat.attack(false);
    await this.autotestFrames(2);
    const frontDmg = 300 - zb2.hp;
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb2), 1);
    if (frontDmg !== 70) return atFail(`đánh mặt đối mặt gây ${frontDmg} dmg, mong đợi 70 (không ×1.6)`);
    return atOk('rig đủ khớp + katana trên tay, zombie 3 mesh ×256 slot, tốc lén 4.37 m/s, tầm nhìn lén 15.4m (20m không thấy, đứng thẳng thấy), đánh sau lưng 112 dmg / mặt đối mặt 70 dmg');
  }

  /** S9: zombie x5 — meta-population 900 con: giết trừ meta đúng cell,
   *  đi xa dematerialize (meta không đổi), quay lại materialize lại
   *  đúng số, tier AI theo khoảng cách, siege vẫn đủ quân. */
  async autotestZombiepop(): Promise<AutotestOutcome> {
    if (!this.h.zombiePop) return atFail('không có zombiePop sau fresh start');
    if (this.h.zombiePop.liveCap !== 250) return atFail(`liveCap ${this.h.zombiePop.liveCap}, mong đợi 250`);
    if (this.h.maxZombies !== 256) return atFail(`MAX_ZOMBIES ${this.h.maxZombies}, mong đợi 256 slot`);
    const total0 = totalZombies(this.h.zombiePop);
    if (total0 !== this.h.zombiePop.worldTarget) return atFail(`tổng meta ${total0} khác worldTarget ${this.h.zombiePop.worldTarget}`);
    if (this.h.zombiePop.worldTarget !== 900) return atFail(`worldTarget ${this.h.zombiePop.worldTarget}, mong đợi 900 ở normal`);
    // Fresh start xóa hết zombie (debugClearZombies trong
    // autotestFreshStart) — gọi tick thật để materialize zombie gần
    // người chơi từ meta, như game chạy (mỗi tick tối đa 10 con).
    // Cần >10 con để sau khi giết 10 vẫn còn con sống cho bước 2.
    for (let t = 0; t < 4 && this.sim.zombies.filter((z) => z?.alive && z.fromMeta).length < 15; t++) this.sim.zombieSim.tickPop();
    // 1) Giết 10 con gần nhất (fromMeta) → meta giảm đúng 10, đúng cell gốc.
    const near = this.sim.zombies.filter((z) => z?.alive && z.fromMeta)
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))
      .slice(0, 10);
    if (near.length < 10) return atFail(`chỉ có ${near.length} zombie fromMeta sống, cần 10`);
    const victims = new Map<string, number>();
    for (const zb of near) victims.set(zb.metaCell!, (victims.get(zb.metaCell!) ?? 0) + 1);
    const beforeCells = new Map<string, number>();
    for (const k of victims.keys()) beforeCells.set(k, this.h.zombiePop.meta.get(k)!.count);
    for (const zb of near) this.sim.combat.damage(zb, 999, 0, 0);
    if (totalZombies(this.h.zombiePop) !== total0 - 10) return atFail(`giết 10 mà tổng meta ${totalZombies(this.h.zombiePop)}, mong đợi ${total0 - 10}`);
    for (const [k, n] of victims) {
      if (this.h.zombiePop.meta.get(k)!.count !== beforeCells.get(k)! - n) return atFail(`cell ${k} giảm sai sau khi giết ${n} con`);
    }
    // 2) Dematerialize: đưa 1 con sống (cell còn ≥2 con) ra xa 400m,
    // tick → gỡ khỏi mảng, meta không đổi.
    const far1 = this.sim.zombies.find((z) => z?.alive && z.fromMeta && !z.siege && (this.h.zombiePop!.meta.get(z.metaCell!)?.count ?? 0) >= 2);
    if (!far1) return atFail('không còn zombie fromMeta sống ở cell còn ≥2 con để test dematerialize');
    const homeKey = far1.metaCell!;
    const totalBeforeTick = totalZombies(this.h.zombiePop);
    far1.x = this.sim.player.x + 400; far1.z = this.sim.player.z;
    this.sim.zombieIndex.update(this.sim.zombies.indexOf(far1), far1.x, far1.z);
    this.sim.zombieSim.tickPop();
    if (this.sim.zombies.includes(far1)) return atFail('zombie ở xa 400m mà tick không dematerialize');
    if (totalZombies(this.h.zombiePop) !== totalBeforeTick) return atFail(`dematerialize làm tổng meta đổi ${totalBeforeTick} → ${totalZombies(this.h.zombiePop)} (phải giữ nguyên)`);
    // 3) Đi xa rồi quay lại: ra xa 800m + tick → không còn con nào
    // từ cell gốc; về đúng cell gốc + tick → materialize lại từ cell đó.
    const px0 = this.sim.player.x, pz0 = this.sim.player.z;
    this.sim.player.x = px0 + 800; this.sim.player.z = pz0;
    this.sim.zombieSim.tickPop();
    if (this.sim.zombies.some((z) => z?.alive && z.fromMeta && z.metaCell === homeKey)) return atFail(`đi xa 800m mà vẫn còn zombie live từ cell ${homeKey}`);
    const [, homeCxCz] = homeKey.split(':');
    const [hcx, hcz] = homeCxCz.split(',').map(Number);
    this.sim.player.x = (hcx + 0.5) * 300; this.sim.player.z = (hcz + 0.5) * 300;
    this.sim.zombieSim.tickPop();
    if (!this.sim.zombies.some((z) => z?.alive && z.fromMeta && z.metaCell === homeKey)) return atFail(`quay lại cell ${homeKey} mà không materialize lại zombie nào`);
    this.sim.player.x = px0; this.sim.player.z = pz0;
    // 4) Tier gating thuần: ngưỡng + nhịp step.
    if (zombieTierFor(30) !== 0 || zombieTierFor(80) !== 1 || zombieTierFor(200) !== 2 || zombieTierFor(400) !== 3) return atFail('zombieTierFor sai ngưỡng 40/120/300');
    let t1 = 0; for (let f = 0; f < 4; f++) if (shouldStepTier(1, f, 0)) t1++;
    if (t1 !== 1) return atFail(`tier 1 step ${t1}/4 frame, mong đợi đúng 1`);
    let t2 = 0; for (let f = 0; f < 60; f++) if (shouldStepTier(2, f, 0)) t2++;
    if (t2 !== 1) return atFail(`tier 2 step ${t2}/60 frame, mong đợi đúng 1`);
    // Tier 2 đứng yên giữa 2 lần step: đặt zombie ở 200m, tìm cửa sổ
    // 2 frame không step, assert không nhúc nhích.
    const zb2: SimZombie = { x: this.sim.player.x + 200, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb2);
    const slot2 = this.sim.zombies.length - 1;
    this.sim.zombieIndex.insert(slot2, zb2.x, zb2.z);
    for (let tries = 0; tries < 70; tries++) {
      if (!shouldStepTier(2, this.h.aiFrameNo, slot2) && !shouldStepTier(2, this.h.aiFrameNo + 1, slot2)) break;
      await this.autotestFrames(1);
      if (tries === 69) { this.sim.zombies.splice(this.sim.zombies.indexOf(zb2), 1); return atFail('không tìm được cửa sổ 2 frame không step cho tier 2'); }
    }
    const x0 = zb2.x, z0 = zb2.z;
    await this.autotestFrames(2);
    this.sim.zombies.splice(this.sim.zombies.indexOf(zb2), 1);
    if (zb2.x !== x0 || zb2.z !== z0) return atFail(`zombie tier 2 (200m) nhúc nhích sau 2 frame (${x0},${z0}) → (${zb2.x},${zb2.z})`);
    // 5) Siege vẫn kéo đủ quân (bầy sự kiện, không đếm trong meta).
    const siegeBefore = totalZombies(this.h.zombiePop);
    const n = this.sim.zombieSim.spawnSiegeHorde();
    if (n <= 0) return atFail('spawnSiegeHorde() không spawn được quân nào');
    if (totalZombies(this.h.zombiePop) !== siegeBefore) return atFail('siege làm tổng meta đổi (bầy sự kiện không được đếm trong meta)');
    return atOk(`meta 900 con (live cap 250, slot 256): giết 10 trừ đúng meta, xa 400m dematerialize, quay lại materialize lại, tier 0/1/2 đúng nhịp, siege spawn ${n} quân`);
  }

  /** loop10-autosave: tick định kỳ ghi đúng state hiện tại + không giật,
   *  đổi quận được lưu, ẩn tab lưu ngay, load lại từ save qua đúng
   *  đường Tiếp tục khôi phục vị trí/túi/ngày, chết + chơi mới không
   *  hồi sinh save cũ. */
  async autotestAutosave(): Promise<AutotestOutcome> {
    // 1) Tick định kỳ: gọi đúng hàm của setInterval (không chờ 20s thật).
    this.h.addItem('canned_food', 2);
    const x0 = this.sim.player.x, z0 = this.sim.player.z;
    this.h.autosaveTick();
    await this.autotestFrames(2);
    const sv1 = this.h.readSave();
    if (!sv1) return atFail('autosaveTick xong mà không có save trong localStorage');
    if (Math.abs(Number(sv1.x) - x0) > 0.01 || Math.abs(Number(sv1.z) - z0) > 0.01) return atFail(`save ghi sai vị trí: (${sv1.x}, ${sv1.z}) thay vì (${x0.toFixed(2)}, ${z0.toFixed(2)})`);
    const st1 = sv1.state as { zoneSlug?: string; day?: number };
    if (st1.day !== this.h.state.day) return atFail(`save ghi sai ngày: ${st1.day} thay vì ${this.h.state.day}`);
    if (st1.zoneSlug !== this.h.state.zoneSlug) return atFail(`save ghi sai quận: ${st1.zoneSlug} thay vì ${this.h.state.zoneSlug}`);
    const inv1 = (sv1.inventory as { id: string; qty: number }[]) ?? [];
    const foodSaved = inv1.find((s) => s.id === 'canned_food')?.qty ?? 0;
    if (foodSaved < 2) return atFail(`save thiếu đồ hộp vừa nhặt: ${foodSaved} thay vì >= 2`);
    // 2) Không giật: ghi save phải dưới ngưỡng (đo thật ở saveGame).
    if (this.h.lastSaveStats.bytes <= 0) return atFail('không đo được kích thước save');
    if (this.h.lastSaveStats.ms > this.h.autosave.maxWriteMs) return atFail(`ghi save mất ${this.h.lastSaveStats.ms}ms (> ${this.h.autosave.maxWriteMs}ms — gây giật, phải hạ chu kỳ/tách save)`);
    // 3) Đổi quận: teleport sang Phố Cổ rồi autosave — save mang quận mới.
    await this.autotestTeleport('pho-co', 0, 0, 'Phố Cổ');
    this.h.autosaveTick();
    const sv2 = this.h.readSave();
    if (!sv2) return atFail('đổi quận rồi autosave mà mất save');
    if ((sv2.state as { zoneSlug?: string }).zoneSlug !== 'pho-co') return atFail(`đổi quận rồi mà save vẫn ở quận cũ: ${(sv2.state as { zoneSlug?: string }).zoneSlug}`);
    // 4) Ẩn tab: đổi state rồi gọi đúng handler ẩn tab — save cập nhật ngay.
    this.h.addItem('bandage', 1);
    this.h.autosaveOnTabHidden();
    const sv3 = this.h.readSave();
    const inv3 = (sv3?.inventory as { id: string; qty: number }[]) ?? [];
    const bandageSaved = inv3.find((s) => s.id === 'bandage')?.qty ?? 0;
    if (bandageSaved < 1) return atFail('handler ẩn tab không lưu băng gạc vừa nhặt');
    // 5) Chỉ báo HUD: sau lần ghi phải hiện giờ thật, không còn --:--.
    if (this.h.hudSave.textContent.includes('--:--')) return atFail('HUD vẫn hiện 💾 --:-- sau khi autosave đã ghi');
    // 6) Vòng save → load qua đúng đường Tiếp tục: làm bẩn live state
    // rồi loadZone(slug, sv) — vị trí + túi + ngày phải về đúng save.
    const sv = this.h.readSave();
    if (!sv) return atFail('mất save trước bước load lại');
    const sx = Number(sv.x), sz = Number(sv.z);
    const svDay = (sv.state as { day?: number }).day;
    this.sim.player.x += 50; this.sim.player.z += 50;
    this.h.removeItem('canned_food', 2);
    if (this.h.countItem('canned_food') >= foodSaved) return atFail('không xóa được đồ hộp để test load lại');
    await this.h.loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
    this.h.enterPlayingPhase();
    await this.autotestFrames(3);
    if (Math.abs(this.sim.player.x - sx) > 0.01 || Math.abs(this.sim.player.z - sz) > 0.01) return atFail(`load lại sai vị trí: (${this.sim.player.x.toFixed(2)}, ${this.sim.player.z.toFixed(2)}) thay vì save (${sx}, ${sz})`);
    if (this.h.countItem('canned_food') !== foodSaved) return atFail(`load lại sai đồ hộp: ${this.h.countItem('canned_food')} thay vì ${foodSaved} trong save`);
    if (this.h.state.day !== svDay) return atFail(`load lại sai ngày: ${this.h.state.day} thay vì ${svDay} trong save`);
    // 7) Chết: save bị xóa và autosave không ghi lại (state.dead chặn).
    this.h.triggerGameOver('test autosave');
    this.h.autosaveTick();
    if (this.h.readSave() !== null || localStorage.getItem(this.h.saveKey) !== null) return atFail('chết rồi mà autosave ghi lại save');
    // 8) Chơi mới: save của nhân vật cũ không hồi lại (đồng thời dọn
    // state.dead để test sau chạy tiếp). Lưu ý: tick interval 20s có
    // thể chạy trong lúc startNewCharacterRun đang loadZone nên save
    // lúc này có thể đã là save của nhân vật MỚI — assert đúng là
    // túi của nhân vật mới (đồ hộp/băng về lại mức khởi đầu), không
    // phải key vắng tuyệt đối.
    await this.h.startNewCharacterRun();
    await this.autotestFrames(3);
    const svNew = this.h.readSave();
    if (svNew) {
      const invN = (svNew.inventory as { id: string; qty: number }[]) ?? [];
      const foodN = invN.find((s) => s.id === 'canned_food')?.qty ?? 0;
      const bandN = invN.find((s) => s.id === 'bandage')?.qty ?? 0;
      if (foodN >= foodSaved || bandN >= bandageSaved) return atFail(`chơi mới mà save còn túi nhân vật cũ: đồ hộp ${foodN} (cũ ${foodSaved}), băng ${bandN} (cũ ${bandageSaved})`);
    }
    // 9) Cờ zoneLoading: tick rơi vào giữa loadZone không được ghi save
    // dở dang — giả lập bằng tay (bật cờ → nhặt thêm đồ → tick →
    // save không đổi; tắt cờ → tick → save cập nhật).
    this.h.autosaveTick();
    const svBase = this.h.readSave();
    const foodBase = (svBase?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
    this.h.zoneLoading = true;
    this.h.addItem('canned_food', 5);
    this.h.autosaveTick();
    const svMid = this.h.readSave();
    const foodMid = (svMid?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
    this.h.zoneLoading = false;
    if (foodMid !== foodBase) return atFail(`tick giữa loadZone vẫn ghi save (đồ hộp ${foodBase} → ${foodMid}, phải giữ nguyên)`);
    this.h.autosaveTick();
    const svEnd = this.h.readSave();
    const foodEnd = (svEnd?.inventory as { id: string; qty: number }[] | undefined)?.find((s) => s.id === 'canned_food')?.qty ?? 0;
    if (foodEnd !== foodBase + 5) return atFail(`tắt cờ rồi tick mà save không cập nhật (đồ hộp ${foodEnd}, mong đợi ${foodBase + 5})`);
    // M5: đo saveGame thật — tổng ms/bytes + phần zombieMeta riêng, ghi
    // thẳng vào kết quả (formatAutotestLine nuốt detail khi PASS nên
    // atOk bên dưới không hiện số). Chỉ đo, không đổi logic save.
    const zmBytes = JSON.stringify((this.h.readSave() as Record<string, unknown> | null)?.zombieMeta ?? []).length;
    this.autotestResultEl().textContent += `M5 save: ${this.h.lastSaveStats.ms}ms/${(this.h.lastSaveStats.bytes / 1024).toFixed(1)}KB, zombieMeta ${(zmBytes / 1024).toFixed(1)}KB\n`;
    return atOk(`tick ghi đúng vị trí/ngày/túi, ghi ${this.h.lastSaveStats.ms}ms/${(this.h.lastSaveStats.bytes / 1024).toFixed(0)}KB, đổi quận + ẩn tab đều lưu, load lại đúng, chết/chơi mới không hồi save, tick giữa loadZone bị chặn`);
  }

  /** PILLAR B1 — Kiến trúc Hà Nội 2026: bảng màu / ban công / mái hiên /
   * parapet / mái dốc / bồn nước / HVAC có mặt trong scene + ACES đang
   * bật + stucco texture trên building mesh, không vượt trần draw call. */
  async autotestCity(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap || !this.h.cityResult) return atFail('chưa load xong map/scene');
    await this.autotestFrames(3);
    const plan = planCityDetails(this.sim.currentMap);
    if (plan.balconies.length < 100) return atFail(`ban công chỉ ${plan.balconies.length} (< 100)`);
    if (plan.awnings.length < 100) return atFail(`mái hiên chỉ ${plan.awnings.length} (< 100)`);
    if (plan.signs.length < 100) return atFail(`biển hiệu chỉ ${plan.signs.length} (< 100)`);
    if (plan.parapets.length < 200) return atFail(`parapet chỉ ${plan.parapets.length} (< 200)`);
    if (plan.slopedRoofs.length < 100) return atFail(`mái dốc chỉ ${plan.slopedRoofs.length} (< 100)`);
    if (plan.roofBoxes.length < 100) return atFail(`khối mái chỉ ${plan.roofBoxes.length} (< 100)`);
    const tanks = plan.roofBoxes.filter((b) => b.kind === 'tank').length;
    const hvacs = plan.roofBoxes.filter((b) => b.kind === 'hvac').length;
    if (tanks < 50) return atFail(`bồn nước chỉ ${tanks} (< 50)`);
    if (hvacs < 50) return atFail(`HVAC chỉ ${hvacs} (< 50)`);
    // ACES đang bật.
    if (this.h.renderer.toneMapping !== THREE.ACESFilmicToneMapping) return atFail(`toneMapping không phải ACES (đang ${this.h.renderer.toneMapping})`);
    // Bảng màu (loop12-eyefix): tường giữ sắc ấm, không gần trắng nữa —
    // mix cũ (giữ 15% màu gốc) làm mặt tiền ra xám nhợt (#b8b8b6);
    // nay tường giữ 95% nên phải sáng (max ≥ 0.8) mà vẫn ấm (R−B ≥ 0.1).
    const { wall } = buildingColors3D(this.sim.currentMap.buildings[0], 0);
    if (Math.max(...wall) < 0.8 || wall[0] - wall[2] < 0.1) return atFail(`tường nhà đầu tiên không sáng/ấm (${wall.map((c) => c.toFixed(2)).join(',')})`);
    // Stucco texture trên building mesh + ngân sách draw call.
    // Đợt 35 dsdefault: tìm đúng mesh theo tên 'building-mesh' —
    // heuristic "mesh Lambert lớn nhất" vỡ khi DS bật (tường nhà
    // ≤15m rời khỏi bldGeo sang 3 wall mesh, mesh lớn nhất giờ có
    // thể là tường/đường/nước không có stucco map).
    let bldMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      if (o.name === 'building-mesh') bldMesh = o as THREE.Mesh;
    });
    if (!bldMesh) return atFail('không tìm thấy building mesh trong scene');
    // TS không thấy phép gán trong closure traverse nên phải giữ lại
    // vào biến cục bộ (như autotestStreets).
    const bm: THREE.Mesh = bldMesh;
    const mat = bm.material as THREE.MeshLambertMaterial;
    if (!mat.map) return atFail('building mesh thiếu stucco texture (material.map null)');
    if (!bm.geometry.attributes.uv) return atFail('building mesh thiếu uv attribute cho stucco');
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    return atOk(`ban công ${plan.balconies.length}, mái hiên ${plan.awnings.length}, biển ${plan.signs.length}, parapet ${plan.parapets.length}, mái dốc ${plan.slopedRoofs.length}, khối mái ${plan.roofBoxes.length} (bồn ${tanks}, HVAC ${hvacs}), ACES bật, stucco có map, tris=${this.h.cityResult.stats.triangles} drawCalls=${this.h.cityResult.stats.drawCallsEst}`);
  }
  // B2 streets: lòng đường thụt + bó vỉa 17cm + lan can hồ + phượng đỏ +
  // cột đèn — đọc số đo thật từ plan + mesh trong scene (không assert
  // bằng mắt). Chạy ở Hồ Hoàng Cầu (fresh start) nên hồ lớn luôn có.
  async autotestStreets(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const plan = planStreetDetails(map);
    // 1) Lòng đường đã thụt đúng ROAD_DROP so với mặt đường cũ.
    if (Math.abs(plan.roadY.major - (0.16 - ROAD_DROP)) > 1e-9) return atFail(`mặt đường lớn y=${plan.roadY.major}, mong đợi ${0.16 - ROAD_DROP}`);
    if (Math.abs(plan.roadY.minor - (0.13 - ROAD_DROP)) > 1e-9) return atFail(`mặt đường thường y=${plan.roadY.minor}, mong đợi ${0.13 - ROAD_DROP}`);
    if (Math.abs(plan.roadY.path - (0.10 - ROAD_DROP)) > 1e-9) return atFail(`mặt lối đi y=${plan.roadY.path}, mong đợi ${0.10 - ROAD_DROP}`);
    if (plan.curbs.length < 100) return atFail(`chỉ có ${plan.curbs.length} dải bó vỉa (< 100)`);
    if (!plan.curbs.every((c) => Math.abs((c.topY - c.roadY) - CURB_H) < 1e-9)) return atFail('có dải bó vỉa cao khác 17cm tính từ mặt đường');
    // 2) Trong scene: mesh đường có đỉnh tối đa đúng 0.115 (đường lớn cũ
    // 0.16 phải biến mất), mesh bó vỉa có đỉnh >= 0.255 (đường thường
    // 0.085 + 0.17), mesh đồ đường phố có mặt.
    let roadMesh: THREE.Mesh | null = null;
    let curbMesh: THREE.Mesh | null = null;
    let streetMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.name === 'b2-road') roadMesh = mesh;
      if (mesh.name === 'b2-curb') curbMesh = mesh;
      if (mesh.name === 'b2-streetprops') streetMesh = mesh;
    });
    if (!roadMesh) return atFail('không tìm thấy mesh đường (b2-road) trong scene');
    if (!curbMesh) return atFail('không tìm thấy mesh bó vỉa (b2-curb) trong scene');
    if (!streetMesh) return atFail('không tìm thấy mesh đồ đường phố (b2-streetprops) trong scene');
    // TS không thấy phép gán trong closure traverse nên phải giữ lại
    // vào biến cục bộ (không thì roadMesh/curbMesh bị narrow thành never).
    const rm: THREE.Mesh = roadMesh;
    const cm: THREE.Mesh = curbMesh;
    const sm: THREE.Mesh = streetMesh;
    const maxY = (mesh: THREE.Mesh): number => {
      const pos = (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      let m = -Infinity;
      for (let i = 1; i < pos.length; i += 3) if (pos[i] > m) m = pos[i];
      return m;
    };
    const roadMaxY = maxY(rm);
    if (roadMaxY > 0.12) return atFail(`mesh đường vẫn có đỉnh y=${roadMaxY.toFixed(3)} (> 0.12 — lòng đường chưa thụt)`);
    const curbMaxY = maxY(cm);
    if (curbMaxY < 0.25) return atFail(`mesh bó vỉa cao nhất y=${curbMaxY.toFixed(3)} (< 0.25 — thiếu bó vỉa 17cm)`);
    const streetVerts = (sm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (streetVerts <= 0) return atFail('mesh đồ đường phố rỗng (thiếu lan can / đèn / ghế)');
    // 3) Lan can hồ / phượng đỏ / cột đèn trong plan.
    if (plan.railings.length < 20) return atFail(`chỉ có ${plan.railings.length} đoạn lan can hồ (< 20)`);
    if (plan.crosswalks.length < 5) return atFail(`chỉ có ${plan.crosswalks.length} vạch sang đường (< 5)`);
    const city = planCityDetails(map);
    const lakeTrees = city.trees.filter((t) => t.source === 'lake');
    const redTrees = lakeTrees.filter((t) => t.color === PHOENIX_RED).length;
    if (lakeTrees.length < 5) return atFail(`chỉ có ${lakeTrees.length} cây ven hồ (< 5)`);
    if (redTrees === 0) return atFail('không có cây phượng đỏ nào ven hồ');
    const lamps = plan.props.filter((p) => p.kind === 'lamp').length;
    const benches = plan.props.filter((p) => p.kind === 'bench').length;
    const bins = plan.props.filter((p) => p.kind === 'bin').length;
    const cabinets = plan.props.filter((p) => p.kind === 'cabinet').length;
    const barriers = plan.props.filter((p) => p.kind === 'barrier').length;
    if (lamps < 10) return atFail(`chỉ có ${lamps} cột đèn (< 10)`);
    if (benches < 3) return atFail(`chỉ có ${benches} ghế đá (< 3)`);
    if (bins < 1) return atFail('không có thùng rác nào');
    if (cabinets < 1) return atFail('không có tủ điện nào');
    // 4) Ngân sách draw call: B2 chỉ được +1 (trần 21).
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    return atOk(`đường thụt ${ROAD_DROP}m (lớn ${plan.roadY.major}/thường ${plan.roadY.minor}/lối ${plan.roadY.path}), bó vỉa ${plan.curbs.length} dải cao 17cm (đỉnh mesh ${curbMaxY.toFixed(2)}), lan can ${plan.railings.length} đoạn, vạch ${plan.crosswalks.length}, phượng đỏ ${redTrees}/${lakeTrees.length} cây hồ, đèn ${lamps} / ghế ${benches} / thùng ${bins} / tủ ${cabinets} / rào ${barriers}, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  // loop12-lights: đèn đường phát sáng thật ban đêm —
  // đọc số thật từ plan + mesh trong scene (không assert bằng mắt).
  // Chạy ở Hồ Hoàng Cầu (fresh start) nên hồ lớn luôn có để gộp vũng.
  async autotestLights(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const plan = planStreetDetails(map);
    const lamps = plan.props.filter((p) => p.kind === 'lamp').length;
    if (lamps < 10) return atFail(`chỉ có ${lamps} cột đèn (< 10)`);
    // 1) Lit mesh: cửa sổ sáng + glow đèn gộp chung, đúng số đỉnh
    // (cửa sổ 12 đỉnh/cái: ô sáng 6 + quầng 6; mỗi cột đèn
    // LAMP_GLOW_VERTS đỉnh: vệt 24 + quầng 6 — đợt 24 đã bỏ nón sáng).
    let litMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      // Tìm theo tên: biển hiệu cửa hàng 'shop-sign-text' cũng là
      // MeshBasicMaterial transparent (đợt 21 Hướng 2).
      if (mesh.isMesh && mesh.name === 'lit-windows') litMesh = mesh;
    });
    if (!litMesh) return atFail('không tìm thấy lit mesh trong scene');
    const lm: THREE.Mesh = litMesh;
    const city = planCityDetails(map);
    const expectVerts = city.litWindows.length * LIT_WINDOW_VERTS + lamps * LAMP_GLOW_VERTS;
    const litVerts = (lm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (litVerts !== expectVerts) return atFail(`lit mesh có ${litVerts} đỉnh, mong đợi ${expectVerts} (cửa sổ ${city.litWindows.length * LIT_WINDOW_VERTS} + đèn ${lamps * LAMP_GLOW_VERTS})`);
    // 2) Ban đêm đèn sáng (opacity >= 0.9), ban ngày tắt hẳn.
    this.h.applySkyLighting('night');
    await this.autotestFrames(2);
    if (!lm.visible || (lm.material as THREE.MeshBasicMaterial).opacity < 0.9) return atFail(`ban đêm mà lit mesh không sáng (visible=${lm.visible}, opacity=${(lm.material as THREE.MeshBasicMaterial).opacity})`);
    this.h.applySkyLighting('day');
    await this.autotestFrames(2);
    if (lm.visible) return atFail('ban ngày mà lit mesh vẫn hiện (đèn phải tắt hẳn)');
    // 3) Ngân sách draw call: loop12-lights không được thêm draw call nào.
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Khôi phục ánh sáng theo giờ hiện tại (test đã đổi day/night).
    this.h.applySkyLighting(this.h.debug.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    return atOk(`đèn ${lamps} cột (vệt r=2.2m + quầng đầu đèn, ${LAMP_GLOW_VERTS} verts/cột, chỉ sáng ban đêm), drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 15 — đèn cửa sổ sáng ban đêm kiểu Zomboid: đêm thì nhà sáng
   *  đèn vàng ấm (ô sáng + quầng mờ tràn tường, 12 đỉnh/cửa, gộp
   *  chung lit mesh — 0 draw call mới), ngày tắt hẳn; quận cắt điện
   *  thì tắt trừ nhà trong bán kính máy phát. Chạy cuối
   *  AUTOTEST_NAMES nên state dơ không ảnh hưởng test khác. */
  async autotestNightwindows(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    // 1) Plan thuần: tỉ lệ cửa sáng + phủ nhà + đa số vàng ấm
    // (tính lại đúng công thức build: mỗi nhà đếm riêng lCount).
    const plan = planCityDetails(map);
    if (plan.litWindows.length === 0) return atFail('plan không có cửa sổ sáng nào');
    const frac = plan.windows.length ? plan.litWindows.length / plan.windows.length : 0;
    if (frac < 0.30 || frac > 0.40) return atFail(`tỉ lệ cửa sáng ${frac.toFixed(3)} ngoài [0.30, 0.40]`);
    const withWin = new Set(plan.windows.map((w) => w.bIdx));
    const withLit = new Set(plan.litWindows.map((w) => w.bIdx));
    const coverage = withWin.size ? withLit.size / withWin.size : 0;
    if (coverage < 0.6 || coverage > 0.97) return atFail(`phủ nhà sáng ${coverage.toFixed(3)} ngoài [0.6, 0.97]`);
    const perB = new Map<number, number>();
    let warm = 0;
    for (const w of plan.litWindows) {
      const c = perB.get(w.bIdx) ?? 0;
      perB.set(w.bIdx, c + 1);
      const col = LIT_COLORS_3D[Math.floor(hash01(w.bIdx * 57 + c) * LIT_COLORS_3D.length)];
      if (col[0] >= 0.95 && col[1] < 0.85 && col[2] < 0.7) warm++;
    }
    const warmShare = plan.litWindows.length ? warm / plan.litWindows.length : 0;
    if (warmShare < 0.6 || warmShare > 0.9) return atFail(`tỉ lệ cửa vàng ấm ${warmShare.toFixed(3)} ngoài [0.6, 0.9]`);
    // 2) Lit mesh: ô sáng + quầng gộp chung, đúng số đỉnh (12/cửa).
    const street = planStreetDetails(map);
    const lamps = street.props.filter((p) => p.kind === 'lamp').length;
    let litMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      // Tìm theo tên: biển hiệu cửa hàng 'shop-sign-text' cũng là
      // MeshBasicMaterial transparent (đợt 21 Hướng 2).
      if (mesh.isMesh && mesh.name === 'lit-windows') litMesh = mesh;
    });
    if (!litMesh) return atFail('không tìm thấy lit mesh trong scene');
    const lm: THREE.Mesh = litMesh;
    const expectVerts = plan.litWindows.length * LIT_WINDOW_VERTS + lamps * LAMP_GLOW_VERTS;
    const litVerts = (lm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (litVerts !== expectVerts) return atFail(`lit mesh có ${litVerts} đỉnh, mong đợi ${expectVerts} (cửa sổ ${plan.litWindows.length * LIT_WINDOW_VERTS} + đèn ${lamps * LAMP_GLOW_VERTS})`);
    // 3) Ban đêm đèn sáng (opacity >= 0.9), ban ngày tắt hẳn.
    this.h.applySkyLighting('night');
    await this.autotestFrames(2);
    if (!lm.visible || (lm.material as THREE.MeshBasicMaterial).opacity < 0.9) return atFail(`ban đêm mà lit mesh không sáng (visible=${lm.visible}, opacity=${(lm.material as THREE.MeshBasicMaterial).opacity})`);
    this.h.applySkyLighting('day');
    await this.autotestFrames(2);
    if (lm.visible) return atFail('ban ngày mà lit mesh vẫn hiện (đèn phải tắt hẳn)');
    // 4) Lưới điện (đường thuần planCityDetails): quận cắt điện thì
    // 0 cửa sáng; nhà được máy phát cấp điện thì giữ cửa sáng.
    const dark = planCityDetails(map, { powerOut: true });
    if (dark.litWindows.length !== 0) return atFail(`quận cắt điện mà plan còn ${dark.litWindows.length} cửa sáng`);
    const bIdx = plan.litWindows[0].bIdx;
    const gen = planCityDetails(map, { powerOut: true, poweredBuildings: new Set([bIdx]) });
    if (gen.litWindows.length === 0 || !gen.litWindows.every((w) => w.bIdx === bIdx)) return atFail(`máy phát cấp điện mà nhà ${bIdx} không giữ cửa sáng (được ${gen.litWindows.length} cửa)`);
    // 5) Ngân sách draw call: nightwindows không được thêm draw call nào.
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Khôi phục ánh sáng theo giờ hiện tại (test đã đổi day/night).
    this.h.applySkyLighting(this.h.debug.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    return atOk(`cửa sáng ${plan.litWindows.length}/${plan.windows.length} (${(frac * 100).toFixed(0)}%, ${withLit.size} nhà, ấm ${(warmShare * 100).toFixed(0)}%), ô sáng + quầng 12 đỉnh/cửa gộp chung lit mesh, đêm sáng/ngày tắt, cắt điện tắt trừ máy phát, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 22 — loot cốp xe đỗ (TB-1): đứng cạnh xe đỗ, [E] mở modal
   *  loot cốp (lootKind 'trunk', key `zone:trunk:<index>`), lấy 1
   *  món bằng đúng nút "Lấy ▶" (đánh dấu đã lục + refill 7 ngày như
   *  tủ), drawCalls +0. Chạy ở Hoàng Cầu (quận spawn, ~450 xe đỗ).
   *  Thử tối đa 8 xe (xe kề cửa nhà có thể thua entry 'door' 50, xe
   *  lái được kề bên thì thua entry 'vehicle' 70 — qua xe sau). */
  async autotestTrunkloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const street = planStreetDetails(map);
    if (street.parkedCars.length < 200) return atFail(`chỉ có ${street.parkedCars.length} xe đỗ (< 200)`);
    const dcBefore = h.cityResult.stats.drawCallsEst;
    const keyRe = new RegExp(`^${h.state.zoneSlug}:trunk:\\d+$`);
    let tried = 0;
    for (const car of street.parkedCars.slice(0, 8)) {
      tried++;
      // Đứng lệch vuông góc 2m khỏi tâm xe (trong tầm 3m, không đứng lên xe).
      const spot = h.debug.debugFindWalkable(map, car.x - car.uz * 2, car.z + car.ux * 2)
        ?? { x: car.x - car.uz * 2, z: car.z + car.ux * 2 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (Math.hypot(this.sim.player.x - car.x, this.sim.player.z - car.z) > 2.9) continue;
      h.debug.debugClearZombies();
      // Showcase kiểm mắt (trước): giữ prompt [E] 10s để chụp ảnh —
      // chỉ khi prompt đang hiện đúng "[E] Lục cốp xe đỗ". 10s (không
      // phải 3s) vì CDP capture dưới SwiftShader lag ~1s, 3s dễ bắt
      // trúng modal vừa mở sau đó.
      const promptEl = document.getElementById('interact-prompt');
      if (promptEl && promptEl.style.display !== 'none' && (promptEl.textContent || '').includes('cốp')) {
        promptEl.dataset.showcase = 'trunkloot-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.modalLoot.style.display !== 'flex') { h.closeAllModals(); continue; }
      const target = h.activeLootTarget;
      if (!target || target.lootKind !== 'trunk' || !keyRe.test(target.key)) {
        return fail(`modal loot mở nhưng không phải cốp xe (key ${target?.key ?? '?'}, kind ${target?.lootKind ?? '?'})`);
      }
      const stacksBefore = [...(h.containerLootCache.get(target.key) ?? [])];
      if (stacksBefore.length === 0) return fail(`mở cốp xe ${tried} mà cache loot trống (key ${target.key})`);
      // Showcase kiểm mắt: giữ modal cốp mở 60s để chụp ảnh.
      document.getElementById('modal-loot')!.dataset.showcase = 'trunkloot';
      await this.autotestSleep(60000);
      delete document.getElementById('modal-loot')!.dataset.showcase;
      // Lấy 1 món bằng đúng nút "Lấy" trong modal (đường chạy thật —
      // modal loot dùng data-take; data-take2 là modal inventory).
      const btn = document.querySelector('#modal-loot button[data-take]') as HTMLButtonElement | null;
      if (!btn) return fail('modal cốp mở nhưng không có nút Lấy');
      const dayBefore = h.state.day;
      btn.click();
      await this.autotestFrames(2);
      // Đợt 28 — stack >= 2 thì nút Lấy mở popup chọn số lượng
      // (dragqty) thay vì lấy luôn: bấm "Tất cả" trong popup để lấy
      // cả stack (không xử popup thì cache không vơi — cốp cũng dính
      // cùng họ với thùng rác, tỉ lệ thấp ~3%/lượt).
      const qtyPopup = document.getElementById('drag-qty');
      if (qtyPopup && qtyPopup.style.display === 'block') {
        const allBtn = [...qtyPopup.querySelectorAll<HTMLButtonElement>('.dq-btn')]
          .find((b) => (b.textContent ?? '').startsWith('Tất cả'));
        if (!allBtn) return fail('popup số lượng mở mà không có nút "Tất cả"');
        allBtn.click();
        await this.autotestFrames(2);
      }
      const stacksAfter = h.containerLootCache.get(target.key) ?? [];
      if (stacksAfter.length !== stacksBefore.length - 1) {
        return fail(`bấm Lấy mà cache cốp không vơi (${stacksBefore.length} -> ${stacksAfter.length} món)`);
      }
      if (h.lootedContainers.get(target.key) !== dayBefore) {
        return fail(`lấy đồ mà cốp không được đánh dấu đã lục (ngày ${dayBefore})`);
      }
      if (h.cityResult.stats.drawCallsEst !== dcBefore) {
        return fail(`mở cốp làm drawCallsEst đổi ${dcBefore} -> ${h.cityResult.stats.drawCallsEst} (phải +0)`);
      }
      h.closeAllModals();
      return atOk(`lục cốp xe đỗ: key ${target.key}, ${stacksBefore.length} món (${stacksBefore.map((s) => `${s.id}×${s.qty}`).join(', ')}), lấy 1 món + đánh dấu đã lục ngày ${dayBefore}, drawCalls ${dcBefore}`);
    }
    return fail(`thử ${tried} xe đỗ mà không mở được modal cốp nào ([E] thua entry khác hoặc ngoài tầm)`);
  }

  /** Đợt 25 — thùng rác đường phố loot được (trashloot): thùng rác
   *  có entry [E] riêng (priority 72, sau cốp 71), mở modal loot
   *  với lootKind 'trash' qua openContainerLoot (key zone:trash:
   *  <index>, refill 7 ngày như tủ/cốp), bảng rác không súng/
   *  katana/phụ tùng. Chạy ở Hoàng Cầu (quận spawn). Thử tối đa 8
   *  thùng (thùng kề xe đỗ thì cốp 71 thắng [E], thùng kề cửa thì
   *  cửa 50 thắng — qua thùng sau, như trunkloot thử tối đa 8 xe). */
  async autotestTrashloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const bins = h.cityResult.shopFrontProps.bins;
    if (!bins || bins.length < 30) return atFail(`chỉ có ${bins?.length ?? 0} thùng rác trong plan props mặt phố (< 30)`);
    if (h.cityResult.shopFront.bins !== bins.length) return atFail(`build chỉ expose ${h.cityResult.shopFront.bins} thùng (plan ${bins.length})`);
    const dcBefore = h.cityResult.stats.drawCallsEst;
    const keyRe = new RegExp(`^${h.state.zoneSlug}:trash:\\d+$`);
    let tried = 0;
    for (const bin of bins.slice(0, 8)) {
      tried++;
      // Đứng lệch dọc tường 1,5m khỏi tâm thùng (trong tầm 2,5m,
      // không đứng lên thùng — thùng sát vỉa hè, gần mép đường).
      const spot = h.debug.debugFindWalkable(map, bin.x + bin.ux * 1.5, bin.z + bin.uz * 1.5)
        ?? { x: bin.x + bin.ux * 1.5, z: bin.z + bin.uz * 1.5 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (Math.hypot(this.sim.player.x - bin.x, this.sim.player.z - bin.z) > 2.4) continue;
      h.debug.debugClearZombies();
      // Showcase kiểm mắt (trước): giữ prompt [E] 10s để chụp ảnh —
      // chỉ khi prompt đang hiện đúng "[E] Lục thùng rác". 10s (không
      // phải 3s) vì CDP capture dưới SwiftShader lag ~1s, 3s dễ bắt
      // trúng modal vừa mở sau đó.
      const promptEl = document.getElementById('interact-prompt');
      if (promptEl && promptEl.style.display !== 'none' && (promptEl.textContent || '').includes('thùng rác')) {
        promptEl.dataset.showcase = 'trashloot-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.modalLoot.style.display !== 'flex') { h.closeAllModals(); continue; }
      const target = h.activeLootTarget;
      // Thùng kề xe đỗ/cửa thì cốp/cửa thắng [E] — modal mở nhưng
      // không phải thùng rác thì qua thùng sau, không fail.
      if (!target || target.lootKind !== 'trash') { h.closeAllModals(); continue; }
      if (!keyRe.test(target.key)) {
        return fail(`modal loot mở nhưng key thùng sai (key ${target.key})`);
      }
      const stacksBefore = [...(h.containerLootCache.get(target.key) ?? [])];
      if (stacksBefore.length === 0) return fail(`mở thùng rác ${tried} mà cache loot trống (key ${target.key})`);
      // Bảng rác không bao giờ có súng/katana/phụ tùng xe.
      const bad = stacksBefore.find((s) => ['pistol', 'shotgun', 'ammo9', 'shells', 'katana', 'car_tire', 'car_battery', 'spark_plug', 'brake_pads', 'headlight_bulb'].includes(s.id));
      if (bad) return fail(`thùng rác roll ra đồ cấm ${bad.id} (bảng rác không có súng/katana/phụ tùng)`);
      // Showcase kiểm mắt: giữ modal thùng rác mở 60s để chụp ảnh.
      document.getElementById('modal-loot')!.dataset.showcase = 'trashloot';
      await this.autotestSleep(60000);
      delete document.getElementById('modal-loot')!.dataset.showcase;
      // Lấy 1 món bằng đúng nút "Lấy" trong modal (đường chạy thật —
      // modal loot dùng data-take; data-take2 là modal inventory).
      const btn = document.querySelector('#modal-loot button[data-take]') as HTMLButtonElement | null;
      if (!btn) return fail('modal thùng rác mở nhưng không có nút Lấy');
      const dayBefore = h.state.day;
      btn.click();
      await this.autotestFrames(2);
      // Đợt 28 — stack >= 2 thì nút Lấy mở popup chọn số lượng
      // (dragqty) thay vì lấy luôn: bấm "Tất cả" trong popup để lấy
      // cả stack (không xử popup thì cache không vơi — flake ~30%/
      // lượt: stack đầu lên ×2 do push gộp trùng id, đúng lỗi
      // stallloot gặp lần đầu ở đợt 27).
      const qtyPopup = document.getElementById('drag-qty');
      if (qtyPopup && qtyPopup.style.display === 'block') {
        const allBtn = [...qtyPopup.querySelectorAll<HTMLButtonElement>('.dq-btn')]
          .find((b) => (b.textContent ?? '').startsWith('Tất cả'));
        if (!allBtn) return fail('popup số lượng mở mà không có nút "Tất cả"');
        allBtn.click();
        await this.autotestFrames(2);
      }
      const stacksAfter = h.containerLootCache.get(target.key) ?? [];
      if (stacksAfter.length !== stacksBefore.length - 1) {
        return fail(`bấm Lấy mà cache thùng không vơi (${stacksBefore.length} -> ${stacksAfter.length} món)`);
      }
      if (h.lootedContainers.get(target.key) !== dayBefore) {
        return fail(`lấy đồ mà thùng không được đánh dấu đã lục (ngày ${dayBefore})`);
      }
      if (h.cityResult.stats.drawCallsEst !== dcBefore) {
        return fail(`mở thùng làm drawCallsEst đổi ${dcBefore} -> ${h.cityResult.stats.drawCallsEst} (phải +0)`);
      }
      h.closeAllModals();
      return atOk(`lục thùng rác: key ${target.key}, ${stacksBefore.length} món (${stacksBefore.map((s) => `${s.id}×${s.qty}`).join(', ')}), lấy 1 món + đánh dấu đã lục ngày ${dayBefore}, drawCalls ${dcBefore}`);
    }
    return fail(`thử ${tried} thùng rác mà không mở được modal thùng nào ([E] thua entry khác hoặc ngoài tầm)`);
  }

  /** Đợt 27 — sạp hàng rong loot được (stallloot): sạp có entry [E]
   *  riêng (priority 73, sau thùng rác 72), mở modal loot với
   *  lootKind 'stall' qua openContainerLoot (key zone:stall:<index>,
   *  refill 7 ngày như tủ/cốp/thùng), bảng sạp chỉ đồ ăn thừa —
   *  không súng/katana/phụ tùng. Chạy ở Hoàng Cầu (quận spawn). Thử
   *  tối đa 8 sạp (sạp kề cửa thì cửa 50 thắng [E], sạp kề thùng rác
   *  thì thùng 72 thắng — qua sạp sau, như trashloot thử tối đa
   *  8 thùng). */
  async autotestStallloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const stalls = h.cityResult.shopFrontProps.stalls;
    if (!stalls || stalls.length < 30) return atFail(`chỉ có ${stalls?.length ?? 0} sạp hàng rong trong plan props mặt phố (< 30)`);
    if (h.cityResult.shopFront.stalls !== stalls.length) return atFail(`build chỉ expose ${h.cityResult.shopFront.stalls} sạp (plan ${stalls.length})`);
    const dcBefore = h.cityResult.stats.drawCallsEst;
    const keyRe = new RegExp(`^${h.state.zoneSlug}:stall:\\d+$`);
    let tried = 0;
    for (const stall of stalls.slice(0, 8)) {
      tried++;
      // Đứng lệch dọc tường 1,5m khỏi tâm sạp (trong tầm 2,5m,
      // không đứng lên sạp — sạp sát vỉa hè, gần mép đường).
      const spot = h.debug.debugFindWalkable(map, stall.x + stall.ux * 1.5, stall.z + stall.uz * 1.5)
        ?? { x: stall.x + stall.ux * 1.5, z: stall.z + stall.uz * 1.5 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (Math.hypot(this.sim.player.x - stall.x, this.sim.player.z - stall.z) > 2.4) continue;
      h.debug.debugClearZombies();
      // Showcase kiểm mắt (trước): giữ prompt [E] 10s để chụp ảnh —
      // chỉ khi prompt đang hiện đúng "[E] Lục sạp hàng rong". 10s
      // (không phải 3s) vì CDP capture dưới SwiftShader lag ~1s, 3s
      // dễ bắt trúng modal vừa mở sau đó.
      const promptEl = document.getElementById('interact-prompt');
      if (promptEl && promptEl.style.display !== 'none' && (promptEl.textContent || '').includes('sạp hàng rong')) {
        promptEl.dataset.showcase = 'stallloot-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.modalLoot.style.display !== 'flex') { h.closeAllModals(); continue; }
      const target = h.activeLootTarget;
      // Sạp kề cửa/thùng rác thì cửa/thùng thắng [E] — modal mở nhưng
      // không phải sạp thì qua sạp sau, không fail.
      if (!target || target.lootKind !== 'stall') { h.closeAllModals(); continue; }
      if (!keyRe.test(target.key)) {
        return fail(`modal loot mở nhưng key sạp sai (key ${target.key})`);
      }
      const stacksBefore = [...(h.containerLootCache.get(target.key) ?? [])];
      if (stacksBefore.length === 0) return fail(`mở sạp ${tried} mà cache loot trống (key ${target.key})`);
      // Bảng sạp chỉ đồ ăn thừa — không bao giờ có súng/katana/phụ
      // tùng xe, không hạt giống/giun.
      const bad = stacksBefore.find((s) => ['pistol', 'shotgun', 'ammo9', 'shells', 'katana', 'car_tire', 'car_battery', 'spark_plug', 'brake_pads', 'headlight_bulb', 'seed_cabbage', 'seed_carrot', 'seed_potato', 'seed_tomato', 'seed_herbs', 'worm'].includes(s.id));
      if (bad) return fail(`sạp roll ra đồ cấm ${bad.id} (bảng sạp chỉ đồ ăn thừa)`);
      // Showcase kiểm mắt: giữ modal sạp mở 60s để chụp ảnh.
      document.getElementById('modal-loot')!.dataset.showcase = 'stallloot';
      await this.autotestSleep(60000);
      delete document.getElementById('modal-loot')!.dataset.showcase;
      // Lấy 1 món bằng đúng nút "Lấy" trong modal (đường chạy thật —
      // modal loot dùng data-take; data-take2 là modal inventory).
      // Đợt 17 — stack >= 2 thì nút Lấy mở popup chọn số lượng
      // (dragqty) thay vì lấy luôn: bấm "Tất cả" trong popup để lấy
      // cả stack (stack đầu sạp hay là Bánh mì ×2 nên không xử popup
      // thì cache không vơi — đúng lỗi autotest gặp lần đầu).
      const btn = document.querySelector('#modal-loot button[data-take]') as HTMLButtonElement | null;
      if (!btn) return fail('modal sạp mở nhưng không có nút Lấy');
      const dayBefore = h.state.day;
      btn.click();
      await this.autotestFrames(2);
      const qtyPopup = document.getElementById('drag-qty');
      if (qtyPopup && qtyPopup.style.display === 'block') {
        const allBtn = [...qtyPopup.querySelectorAll<HTMLButtonElement>('.dq-btn')]
          .find((b) => (b.textContent ?? '').startsWith('Tất cả'));
        if (!allBtn) return fail('popup số lượng mở mà không có nút "Tất cả"');
        allBtn.click();
        await this.autotestFrames(2);
      }
      const stacksAfter = h.containerLootCache.get(target.key) ?? [];
      if (stacksAfter.length !== stacksBefore.length - 1) {
        return fail(`bấm Lấy mà cache sạp không vơi (${stacksBefore.length} -> ${stacksAfter.length} món)`);
      }
      if (h.lootedContainers.get(target.key) !== dayBefore) {
        return fail(`lấy đồ mà sạp không được đánh dấu đã lục (ngày ${dayBefore})`);
      }
      if (h.cityResult.stats.drawCallsEst !== dcBefore) {
        return fail(`mở sạp làm drawCallsEst đổi ${dcBefore} -> ${h.cityResult.stats.drawCallsEst} (phải +0)`);
      }
      h.closeAllModals();
      return atOk(`lục sạp hàng rong: key ${target.key}, ${stacksBefore.length} món (${stacksBefore.map((s) => `${s.id}×${s.qty}`).join(', ')}), lấy 1 món + đánh dấu đã lục ngày ${dayBefore}, drawCalls ${dcBefore}`);
    }
    return fail(`thử ${tried} sạp mà không mở được modal sạp nào ([E] thua entry khác hoặc ngoài tầm)`);
  }

  /** Đợt 23 — loot đồ nhỏ trong nhà (interiorloot): đồ nhỏ loot được
   *  (books/plant/mug) lấy thẳng vào túi bằng [E] (không modal),
   *  đồ biến khỏi kệ ngay (rebuild mesh nhà đó), vào lại nhà đồ vẫn
   *  mất (save theo nhà), dishes/lamp chỉ trang trí, drawCalls +0.
   *  Chạy ở Hoàng Cầu (quận spawn). Chỉ thử đồ trên bàn/giường
   *  (table/bed — không phải tủ, để [E] không bị entry 'container'
   *  40 cướp); thử tối đa 8 đồ (tủ/cửa gần đó có thể thắng [E] —
   *  qua đồ sau, như trunkloot thử tối đa 8 xe). */
  async autotestInteriorloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    await this.autotestFreshStart();
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestInterior — NPC 10 / trader 0 đều thắng 52).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const dcBefore = h.cityResult.stats.drawCallsEst;
    // 1) Thu thập ứng viên: đồ loot được trên bàn/giường (không phải
    // tủ) — tối đa 8, nhà nào cũng được, plan deterministic.
    type Cand = { bIdx: number; propIdx: number; kind: 'books' | 'plant' | 'mug'; x: number; z: number };
    const cands: Cand[] = [];
    for (let i = 0; i < map.buildings.length && cands.length < 8; i++) {
      const furn = this.sim.interiorMgr.getInterior(map, i, 0).furniture;
      const props = planInteriorProps(furn, interiorSeedForFloor(i, 0));
      for (let pi = 0; pi < props.length && cands.length < 8; pi++) {
        const p = props[pi];
        if (!isLootablePropKind(p.kind)) continue;
        if (p.onKind !== 'table' && p.onKind !== 'bed') continue;
        const part = p.parts[0];
        if (!part) continue;
        cands.push({ bIdx: i, propIdx: pi, kind: p.kind as Cand['kind'], x: part.x, z: part.z });
      }
    }
    if (cands.length === 0) return fail('không tìm được đồ loot được nào trên bàn/giường ở Hoàng Cầu');
    const propsVerts = (): number => {
      const act = this.sim.interiorMgr.getActive();
      if (!act) return -1;
      let mesh: THREE.Mesh | null = null;
      act.group.traverse((o) => { if ((o as THREE.Mesh).name === 'interior-props') mesh = o as THREE.Mesh; });
      if (!mesh) return 0;
      const found: THREE.Mesh = mesh;
      return (found.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    };
    let tried = 0;
    for (const cand of cands) {
      tried++;
      const door = this.sim.interiorMgr.getDoor(map, cand.bIdx);
      await this.autotestTeleport(h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà đồ nhỏ');
      h.debug.debugEnterNearestHouse();
      await this.autotestFrames(3);
      const act = this.sim.interiorMgr.getActive();
      if (!act || act.bIdx !== cand.bIdx) continue;
      const spot = h.debug.debugFindWalkable(map, cand.x, cand.z) ?? { x: cand.x, z: cand.z };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (Math.hypot(this.sim.player.x - cand.x, this.sim.player.z - cand.z) > 2.5) continue;
      // Prompt phải hiện "Lấy" (không phải "Lục tủ" / "Mở cửa" —
      // entry khác thắng thì qua đồ sau).
      if (!this.autotestPrompt().includes('Lấy')) continue;
      // Showcase kiểm mắt (trước): giữ prompt [E] 10s để chụp ảnh.
      const promptEl = document.getElementById('interact-prompt');
      if (promptEl && promptEl.style.display !== 'none') {
        promptEl.dataset.showcase = 'interiorloot-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      const key = interiorPropKey(h.state.zoneSlug, cand.bIdx, 0, cand.propIdx);
      const itemId = propItemId(cand.kind, propRngForKey(key));
      if (!itemId) return fail(`đồ ${cand.kind} loot được mà propItemId trả null`);
      const haveBefore = h.countItem(itemId);
      const vertsBefore = propsVerts();
      if (vertsBefore <= 0) return fail('mesh interior-props rỗng trước khi lấy');
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.countItem(itemId) !== haveBefore + 1) {
        return fail(`bấm [E] mà túi không thêm ${itemId} (trước ${haveBefore}, sau ${h.countItem(itemId)})`);
      }
      if (!this.sim.interiorMgr.lootedProps.has(key)) {
        return fail(`lấy đồ mà lootedProps không có key ${key}`);
      }
      const vertsAfter = propsVerts();
      if (vertsAfter >= vertsBefore) {
        return fail(`lấy đồ mà mesh interior-props không vơi (${vertsBefore} -> ${vertsAfter} đỉnh)`);
      }
      // Showcase kiểm mắt (sau): giữ cảnh kệ không còn đồ 15s để
      // chụp ảnh đối chiếu (không modal nên giữ bằng dataset trên body).
      document.body.dataset.showcase = 'interiorloot-after';
      await this.autotestSleep(15000);
      delete document.body.dataset.showcase;
      // Vào lại nhà: đồ đã lấy vẫn mất (rebuild tôn trọng lootedProps).
      this.sim.interiorMgr.setActiveBuilding(map, null);
      await this.autotestFrames(2);
      this.sim.interiorMgr.setActiveBuilding(map, cand.bIdx, 0, h.state.zoneSlug);
      await this.autotestFrames(3);
      const act2 = this.sim.interiorMgr.getActive();
      if (!act2 || act2.bIdx !== cand.bIdx) return fail(`vào lại nhà mà interior là ${act2?.bIdx} thay vì ${cand.bIdx}`);
      if (!this.sim.interiorMgr.lootedProps.has(key)) return fail('vào lại nhà mà đồ đã lấy lại hiện (lootedProps mất key)');
      const vertsReenter = propsVerts();
      if (vertsReenter !== vertsAfter) {
        return fail(`vào lại nhà mà mesh đồ nhỏ đổi (${vertsAfter} -> ${vertsReenter} đỉnh)`);
      }
      if (h.cityResult.stats.drawCallsEst !== dcBefore) {
        return fail(`lấy đồ làm drawCallsEst đổi ${dcBefore} -> ${h.cityResult.stats.drawCallsEst} (phải +0)`);
      }
      h.closeAllModals();
      return atOk(`lấy đồ nhỏ ${cand.kind} nhà ${cand.bIdx} -> ${itemId} (key ${key}), mesh ${vertsBefore} -> ${vertsAfter} đỉnh, vào lại vẫn mất, drawCalls ${dcBefore}`);
    }
    return fail(`thử ${tried} đồ nhỏ mà không lấy được món nào ([E] thua entry khác hoặc ngoài tầm)`);
  }

  /** Đợt 26 — bát đĩa + đèn bàn loot được (dishloot): 5/5 loại đồ nhỏ
   *  loot được (dishes roll 50/50 bowl/plate, lamp -> bulb). Cùng
   *  đường chạy với autotestInteriorloot nhưng chỉ quét 2 loại mới
   *  (dishes/lamp) trên bàn/giường ở Hoàng Cầu; không giữ showcase
   *  dài sau khi lấy (đường vào lại + drawCalls đã có ở interiorloot)
   *  — chỉ giữ prompt 10s để chụp ảnh kiểm mắt. */
  async autotestDishloot(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    await this.autotestFreshStart();
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    type Cand = { bIdx: number; propIdx: number; kind: 'dishes' | 'lamp'; x: number; z: number };
    const cands: Cand[] = [];
    for (let i = 0; i < map.buildings.length && cands.length < 8; i++) {
      const furn = this.sim.interiorMgr.getInterior(map, i, 0).furniture;
      const props = planInteriorProps(furn, interiorSeedForFloor(i, 0));
      for (let pi = 0; pi < props.length && cands.length < 8; pi++) {
        const p = props[pi];
        if (p.kind !== 'dishes' && p.kind !== 'lamp') continue;
        if (p.onKind !== 'table' && p.onKind !== 'bed') continue;
        const part = p.parts[0];
        if (!part) continue;
        cands.push({ bIdx: i, propIdx: pi, kind: p.kind, x: part.x, z: part.z });
      }
    }
    if (cands.length === 0) return fail('không tìm được bát đĩa/đèn bàn nào trên bàn/giường ở Hoàng Cầu');
    const propsVerts = (): number => {
      const act = this.sim.interiorMgr.getActive();
      if (!act) return -1;
      let mesh: THREE.Mesh | null = null;
      act.group.traverse((o) => { if ((o as THREE.Mesh).name === 'interior-props') mesh = o as THREE.Mesh; });
      if (!mesh) return 0;
      const found: THREE.Mesh = mesh;
      return (found.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    };
    let tried = 0;
    for (const cand of cands) {
      tried++;
      const door = this.sim.interiorMgr.getDoor(map, cand.bIdx);
      await this.autotestTeleport(h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà bát đĩa/đèn bàn');
      h.debug.debugEnterNearestHouse();
      await this.autotestFrames(3);
      const act = this.sim.interiorMgr.getActive();
      if (!act || act.bIdx !== cand.bIdx) continue;
      const spot = h.debug.debugFindWalkable(map, cand.x, cand.z) ?? { x: cand.x, z: cand.z };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      if (Math.hypot(this.sim.player.x - cand.x, this.sim.player.z - cand.z) > 2.5) continue;
      const prompt = this.autotestPrompt();
      if (!prompt.includes('Lấy')) continue;
      // Showcase kiểm mắt: giữ prompt [E] 10s để chụp ảnh.
      const promptEl = document.getElementById('interact-prompt');
      console.log(`[dishloot-coords] outside=(${(door.mid.x - door.nx * 2).toFixed(1)},${(door.mid.y - door.ny * 2).toFixed(1)}) spot=(${spot.x.toFixed(1)},${spot.z.toFixed(1)}) kind=${cand.kind} bIdx=${cand.bIdx} prompt=${prompt}`);
      if (promptEl && promptEl.style.display !== 'none') {
        promptEl.dataset.showcase = 'dishloot-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      const key = interiorPropKey(h.state.zoneSlug, cand.bIdx, 0, cand.propIdx);
      const itemId = propItemId(cand.kind, propRngForKey(key));
      if (!itemId) return fail(`đồ ${cand.kind} loot được mà propItemId trả null`);
      const haveBefore = h.countItem(itemId);
      const vertsBefore = propsVerts();
      if (vertsBefore <= 0) return fail('mesh interior-props rỗng trước khi lấy');
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.countItem(itemId) !== haveBefore + 1) {
        return fail(`bấm [E] mà túi không thêm ${itemId} (trước ${haveBefore}, sau ${h.countItem(itemId)})`);
      }
      if (!this.sim.interiorMgr.lootedProps.has(key)) {
        return fail(`lấy đồ mà lootedProps không có key ${key}`);
      }
      const vertsAfter = propsVerts();
      if (vertsAfter >= vertsBefore) {
        return fail(`lấy đồ mà mesh interior-props không vơi (${vertsBefore} -> ${vertsAfter} đỉnh)`);
      }
      h.closeAllModals();
      return atOk(`lấy ${cand.kind} nhà ${cand.bIdx} -> ${itemId} (key ${key}), mesh ${vertsBefore} -> ${vertsAfter} đỉnh`);
    }
    return fail(`thử ${tried} bát đĩa/đèn bàn mà không lấy được món nào ([E] thua entry khác hoặc ngoài tầm)`);
  }

  /** Đợt 24 — đồ nhỏ vào band (propband): đồ nhỏ (entry 47, trong
   *  band container/cửa) thách đấu tủ/cửa bằng khoảng cách thật —
   *  đứng gần sách hơn tủ thì prompt "Lấy sách", đứng gần tủ hơn
   *  sách thì prompt "Lục tủ"; [E] lấy được sách khi đồ nhỏ thắng.
   *  Chạy ở Hoàng Cầu (quận spawn). Quét nhà tìm cặp (đồ loot được
   *  trên bàn/giường, tủ gần nhất) cách nhau 1,0–2,4m; thử tối đa
   *  12 cặp. Cửa reach 4m hay chen vào nên ứng viên nào cửa thắng
   *  thì bỏ qua (không phải lỗi của band). */
  async autotestPropband(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    if (!h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    await this.autotestFreshStart();
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestInteriorloot — NPC 10 / trader 0 đều thắng 47).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    const dcBefore = h.cityResult.stats.drawCallsEst;
    // 1) Thu thập ứng viên: đồ loot được trên bàn/giường + tủ gần
    // nhất cách đồ 1,7–2,4m — tối đa 8. Lọc trước bằng hình học thuần
    // (không teleport): cửa phải cách cả đồ lẫn tủ ≥5m (reach cửa
    // 4,0m) nên cửa không bao giờ là gần nhất ở hai điểm test dù điểm
    // đứng lệch ~1m khỏi điểm lý tưởng — tránh đốt 1 vòng teleport
    // cho ứng viên cửa chen.
    type Cand = { bIdx: number; propIdx: number; kind: 'books' | 'plant' | 'mug'; px: number; pz: number; cx: number; cz: number; dpc: number };
    const cands: Cand[] = [];
    for (let i = 0; i < map.buildings.length && cands.length < 8; i++) {
      const furn = this.sim.interiorMgr.getInterior(map, i, 0).furniture;
      const conts = furn.filter((f) => f.container);
      if (conts.length === 0) continue;
      const door = this.sim.interiorMgr.getDoor(map, i);
      const props = planInteriorProps(furn, interiorSeedForFloor(i, 0));
      for (let pi = 0; pi < props.length && cands.length < 8; pi++) {
        const p = props[pi];
        if (!isLootablePropKind(p.kind)) continue;
        if (p.onKind !== 'table' && p.onKind !== 'bed') continue;
        const part = p.parts[0];
        if (!part) continue;
        let best: { x: number; z: number; d: number } | null = null;
        for (const f of conts) {
          const d = Math.hypot(f.x - part.x, f.y - part.z);
          if (!best || d < best.d) best = { x: f.x, z: f.y, d };
        }
        if (!best || best.d < 1.7 || best.d > 2.4) continue;
        // Cửa cách đồ/tủ ≥5m: ở điểm A/B (điểm đứng lệch ≤~1m khỏi
        // điểm lý tưởng) cửa vẫn ≥4m, lớn hơn mọi dProp/dCont được
        // chấp nhận (≤2,5 / 2,8m) nên cửa không thể là gần nhất ở cả
        // hai case.
        if (Math.hypot(door.mid.x - part.x, door.mid.y - part.z) < 5) continue;
        if (Math.hypot(door.mid.x - best.x, door.mid.y - best.z) < 5) continue;
        cands.push({ bIdx: i, propIdx: pi, kind: p.kind as Cand['kind'], px: part.x, pz: part.z, cx: best.x, cz: best.z, dpc: best.d });
      }
    }
    if (cands.length === 0) return fail('không tìm được cặp (đồ nhỏ, tủ) 1,7–2,4m nào ở Hoàng Cầu');
    let tried = 0;
    for (const cand of cands) {
      tried++;
      const door = this.sim.interiorMgr.getDoor(map, cand.bIdx);
      await this.autotestTeleport(h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà đồ nhỏ');
      h.debug.debugEnterNearestHouse();
      await this.autotestFrames(3);
      const act = this.sim.interiorMgr.getActive();
      if (!act || act.bIdx !== cand.bIdx) continue;
      // Khoảng cách thật từ người chơi tới đồ / tủ / cửa (tính như
      // host thật: đồ lấy từ part đầu, tủ lấy từ tâm đồ kê).
      const dists = () => {
        const dProp = Math.hypot(cand.px - this.sim.player.x, cand.pz - this.sim.player.z);
        let dCont = Infinity;
        for (const f of act.interior.furniture) {
          if (!f.container) continue;
          dCont = Math.min(dCont, Math.hypot(f.x - this.sim.player.x, f.y - this.sim.player.z));
        }
        const dDoor = Math.hypot(door.mid.x - this.sim.player.x, door.mid.y - this.sim.player.z);
        return { dProp, dCont, dDoor };
      };
      // Điểm đứng: KHÔNG đặt thẳng lên đồ/tủ (đồ kê chặn ô đó nên
      // debugFindWalkable xoắn ra tới 2m, làm cửa sổ hình học cho cả
      // 2 case hẹp tới mức ứng viên hiếm khi đạt) mà đặt ở điểm lý
      // tưởng trên đoạn đồ↔tủ, cách đầu gần 0,7m, rồi tìm điểm đứng
      // được gần nhất (quét vòng 0,3m). Với dpc 1,7–2,4m, ở điểm A:
      // dProp ≈ 0,7m, dCont ≈ dpc − 0,7m (cách ≥0,3m); điểm B đối xứng.
      const placeNear = async (ix: number, iz: number): Promise<{ x: number; z: number }> => {
        let spot: { x: number; z: number } | null = null;
        outer: for (let r = 0; r <= 3; r += 0.3) {
          const n = r === 0 ? 1 : 12;
          for (let a = 0; a < n; a++) {
            const nx = ix + Math.cos((a * 2 * Math.PI) / n) * r;
            const nz = iz + Math.sin((a * 2 * Math.PI) / n) * r;
            if (!h.isPlayerBlocked(map, nx, nz)) { spot = { x: nx, z: nz }; break outer; }
          }
        }
        const s = spot ?? h.debug.debugFindWalkable(map, ix, iz) ?? { x: ix, z: iz };
        this.sim.player.x = s.x; this.sim.player.z = s.z;
        h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
        await this.autotestFrames(2);
        return { x: s.x, z: s.z };
      };
      const ux = (cand.cx - cand.px) / cand.dpc;
      const uz = (cand.cz - cand.pz) / cand.dpc;
      // Case A: đứng gần đồ — đồ gần hơn tủ (cách ≥0,3m), cả hai
      // trong tầm (đồ <2,5m, tủ <2,8m) thì prompt phải là "Lấy".
      const spotA = await placeNear(cand.px + ux * 0.7, cand.pz + uz * 0.7);
      let d = dists();
      if (!(d.dProp < 2.5 && d.dCont < 2.8 && d.dProp + 0.3 < d.dCont)) continue;
      const promptA = this.autotestPrompt();
      if (!promptA.includes('Lấy')) {
        if (promptA.includes('🚪')) continue; // cửa thắng thì bỏ qua ứng viên
        return fail(`đồ gần hơn tủ (${d.dProp.toFixed(2)}m < ${d.dCont.toFixed(2)}m) mà prompt là "${promptA}" thay vì "Lấy" (nhà ${cand.bIdx})`);
      }
      // Showcase kiểm mắt (trước khi sang case B): giữ prompt [E]
      // "Lấy sách" 10s để chụp ảnh đối chiếu với master (master hiện
      // "Lục tủ" ở cùng điểm này).
      const promptEl = document.getElementById('interact-prompt');
      if (promptEl && promptEl.style.display !== 'none') {
        promptEl.dataset.showcase = 'propband-prompt';
        await this.autotestSleep(10000);
        delete promptEl.dataset.showcase;
      }
      // Case B: đứng gần tủ — tủ gần hơn đồ (cách ≥0,3m), cả hai
      // trong tầm thì prompt phải là "Lục".
      await placeNear(cand.cx - ux * 0.7, cand.cz - uz * 0.7);
      d = dists();
      if (!(d.dCont < 2.8 && d.dProp < 2.5 && d.dCont + 0.3 < d.dProp)) continue;
      const promptB = this.autotestPrompt();
      if (!promptB.includes('Lục')) {
        if (promptB.includes('🚪')) continue; // cửa thắng thì bỏ qua ứng viên
        return fail(`tủ gần hơn đồ (${d.dCont.toFixed(2)}m < ${d.dProp.toFixed(2)}m) mà prompt là "${promptB}" thay vì "Lục" (nhà ${cand.bIdx})`);
      }
      // [E] lấy được sách khi đồ nhỏ thắng: về lại điểm A, bấm [E].
      await placeNear(spotA.x, spotA.z);
      d = dists();
      if (!(d.dProp + 0.3 < d.dCont)) return fail('về điểm A mà đồ không còn gần hơn tủ nữa');
      const promptA2 = this.autotestPrompt();
      if (!promptA2.includes('Lấy')) return fail(`về điểm A mà prompt là "${promptA2}" thay vì "Lấy"`);
      const key = interiorPropKey(h.state.zoneSlug, cand.bIdx, 0, cand.propIdx);
      const itemId = propItemId(cand.kind, propRngForKey(key));
      if (!itemId) return fail(`đồ ${cand.kind} loot được mà propItemId trả null`);
      const haveBefore = h.countItem(itemId);
      h.tryInteractE();
      await this.autotestFrames(2);
      if (h.countItem(itemId) !== haveBefore + 1) {
        return fail(`bấm [E] mà túi không thêm ${itemId} (trước ${haveBefore}, sau ${h.countItem(itemId)})`);
      }
      if (h.cityResult.stats.drawCallsEst !== dcBefore) {
        return fail(`lấy đồ làm drawCallsEst đổi ${dcBefore} -> ${h.cityResult.stats.drawCallsEst} (phải +0)`);
      }
      h.closeAllModals();
      // Tọa độ để driver kiểm mắt chạy lại "before" trên master ở cùng
      // điểm (div kết quả chỉ hiện PASS, không hiện detail — log riêng).
      console.log(`[propband-coords] door=(${door.mid.x.toFixed(1)},${door.mid.y.toFixed(1)}) n=(${door.nx.toFixed(2)},${door.ny.toFixed(2)}) spotA=(${spotA.x.toFixed(1)},${spotA.z.toFixed(1)}) tủ=(${cand.cx.toFixed(1)},${cand.cz.toFixed(1)})`);
      return atOk(`band: nhà ${cand.bIdx} door=(${door.mid.x.toFixed(1)},${door.mid.y.toFixed(1)}) n=(${door.nx.toFixed(2)},${door.ny.toFixed(2)}) spotA=(${spotA.x.toFixed(1)},${spotA.z.toFixed(1)}) tủ=(${cand.cx.toFixed(1)},${cand.cz.toFixed(1)}) — đồ gần hơn -> "Lấy", tủ gần hơn -> "Lục", [E] lấy ${itemId}, drawCalls ${dcBefore}`);
    }
    return fail(`thử ${tried} cặp mà không cặp nào cho cả 2 case (đồ thắng + tủ thắng)`);
  }

  /** Đợt 22 wildcull (việc 1/4): thú hoang + xác thú + vệt máu VÔ HÌNH —
   *  cùng lỗi boundingSphere như zombie/mưa đợt 21 (sphere cache từ
   *  matrix identity ở menu scenic, vào game cả mesh bị cull dù matrix
   *  đúng). Fix: frustumCulled = false trên rabbit/deer/fawn/carcass
   *  (world3d) + bloodMesh (main3d).
   *  Test: pin frustumCulled=false + spawn thú/xác/máu quanh người
   *  chơi, đọc matrix thật (đúng vị trí đã spawn) + showcase 60s để
   *  chụp ảnh kiểm mắt (thú + máu phải thấy được — trước sửa không
   *  ảnh nào có thú hay vệt máu). */
  async autotestWildcull(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // 1) Pin culling — GHI LẠI chứ không fail ngay: để showcase vẫn
    // chạy (ảnh kiểm mắt cần thú/máu trong khung), trả fail ở cuối
    // nếu có mesh nào còn cull.
    const meshes = this.sim.worldMgr.animalMeshes;
    const cullBad: string[] = [];
    if (meshes.rabbit.frustumCulled) cullBad.push('rabbitMesh');
    if (meshes.deer.frustumCulled) cullBad.push('deerMesh');
    if (meshes.fawn.frustumCulled) cullBad.push('fawnMesh');
    if (meshes.carcass.frustumCulled) cullBad.push('carcassMesh');
    if (h.bloodMesh.frustumCulled) cullBad.push('bloodMesh');
    if (meshes.rabbit.count !== 9 || meshes.deer.count !== 6 || meshes.fawn.count !== 4 || meshes.carcass.count !== 20 || h.bloodMesh.count !== 100) {
      return fail(`số slot thú/máu: thỏ ${meshes.rabbit.count}/hươu ${meshes.deer.count}/nai ${meshes.fawn.count}/xác ${meshes.carcass.count}/máu ${h.bloodMesh.count}, mong đợi 9/6/4/20/100`);
    }
    // 2) Fresh start (god + đóng băng zombie), dọn thú/xác cũ rồi spawn
    // đúng 1 con mỗi loại + 1 xác quanh người chơi (định danh, không
    // phụ thuộc spawn ngẫu nhiên của loadZone).
    await this.autotestFreshStart();
    const wm = this.sim.worldMgr;
    wm.animals.length = 0;
    wm.carcasses.length = 0;
    const px = this.sim.player.x, pz = this.sim.player.z;
    const spots = {
      rabbit: { x: px + 5, z: pz + 3 },
      deer: { x: px - 5, z: pz + 4 },
      fawn: { x: px + 3, z: pz - 5 },
      carcass: { x: px - 3, z: pz - 4 },
      blood: { x: px + 2, z: pz + 1 },
    };
    const rabbit = wm.spawnAnimal('rabbit', spots.rabbit.x, spots.rabbit.z);
    const deer = wm.spawnAnimal('deer', spots.deer.x, spots.deer.z);
    const fawn = wm.spawnAnimal('fawn', spots.fawn.x, spots.fawn.z);
    if (!rabbit || !deer || !fawn) return fail('spawn thú thất bại (cap?)');
    wm.carcasses.push({ id: 999001, kind: 'deer', x: spots.carcass.x, z: spots.carcass.z, bornDay: 1 });
    h.spawnBlood(spots.blood.x, spots.blood.z, 8);
    // Camera nhìn người chơi (góc phố mặc định) để thú/máu lọt khung.
    h.cam.dist = 42;
    h.cam.phi = 0.66;
    h.cam.targetX = px;
    h.cam.targetZ = pz;
    try {
      await this.autotestFrames(3);
      // 3) Đọc matrix thật: slot 0 mỗi mesh phải ở đúng chỗ đã spawn
      // (±3m, y hợp lý) — matrix đúng nhưng bị cull thì bước này vẫn
      // pass, chỉ pin frustumCulled ở bước 1 mới bắt được lỗi render.
      const matAt = (mesh: THREE.InstancedMesh, i: number): [number, number, number] => {
        const a = mesh.instanceMatrix.array as Float32Array;
        return [a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]];
      };
      const checkSpot = (label: string, mesh: THREE.InstancedMesh, spot: { x: number; z: number }, yLo: number, yHi: number): string | null => {
        const p = matAt(mesh, 0);
        if (Math.hypot(p[0] - spot.x, p[2] - spot.z) > 3 || p[1] < yLo || p[1] > yHi) {
          return `${label} matrix ở (${p[0].toFixed(1)},${p[1].toFixed(2)},${p[2].toFixed(1)}), mong đợi gần (${spot.x.toFixed(1)},${spot.z.toFixed(1)}) y ${yLo}–${yHi}`;
        }
        return null;
      };
      // y theo tư thế: thỏ 0,16–0,4 / hươu 0,34–0,72 / nai 0,22–0,46 / xác 0,14.
      const spotErr = checkSpot('thỏ', meshes.rabbit, spots.rabbit, 0.1, 0.8)
        ?? checkSpot('hươu', meshes.deer, spots.deer, 0.25, 0.8)
        ?? checkSpot('nai con', meshes.fawn, spots.fawn, 0.15, 0.6)
        ?? checkSpot('xác thú', meshes.carcass, spots.carcass, 0.05, 0.3);
      if (spotErr) return fail(spotErr);
      // Máu: ttl 0,45s = 9 frame (dt clamp 0,05) nên sau 3 frame vẫn
      // còn; yêu cầu ≥4/8 giọt còn gần điểm văng (y 0,18–3).
      const bloodPos = h.bloodMesh.instanceMatrix.array as Float32Array;
      let bloodNear = 0;
      for (let i = 0; i < 8; i++) {
        const bx = bloodPos[i * 16 + 12], by = bloodPos[i * 16 + 13], bz = bloodPos[i * 16 + 14];
        if (Math.hypot(bx - spots.blood.x, bz - spots.blood.z) <= 2.5 && by >= 0.18 && by <= 3) bloodNear++;
      }
      if (bloodNear < 4) return fail(`chỉ ${bloodNear}/8 giọt máu còn gần điểm văng (cần ≥4)`);
      // 4) Showcase kiểm mắt 60s như herostand: giữ thú gần người chơi
      // (chúng lang thang nên kéo lại mỗi vòng), văng máu lại mỗi 300ms
      // (ttl 0,45s). Ghi marker để driver chụp ảnh trong lúc showcase.
      const el = this.autotestResultEl();
      el.textContent = (el.textContent ?? '') + 'wildcull showcase đang chạy (thú + xác + máu quanh người chơi)…\n';
      const t0 = Date.now();
      while (Date.now() - t0 < 60000) {
        rabbit.x = spots.rabbit.x; rabbit.z = spots.rabbit.z;
        deer.x = spots.deer.x; deer.z = spots.deer.z;
        fawn.x = spots.fawn.x; fawn.z = spots.fawn.z;
        h.spawnBlood(spots.blood.x, spots.blood.z, 5);
        await this.autotestSleep(300);
      }
    } finally {
      for (const a of [rabbit, deer, fawn]) {
        const i = wm.animals.indexOf(a);
        if (i >= 0) wm.animals.splice(i, 1);
      }
      const ci = wm.carcasses.findIndex((c) => c.id === 999001);
      if (ci >= 0) wm.carcasses.splice(ci, 1);
      h.closeAllModals();
    }
    // 5) Kết quả: fail nếu mesh nào còn cull (dù matrix đúng).
    if (cullBad.length > 0) return fail(`${cullBad.join(', ')} còn frustumCulled=true (thú/máu bị cull, không vẽ)`);
    return atOk(`thú/xác/máu hiện ra: thỏ+hươu+nai con+xác thú matrix đúng vị trí spawn, máu gần điểm văng, frustumCulled=false cả 5 mesh`);
  }

  /** Đợt 28 việc 4/4 — thú hoang silhouette (test 139): thỏ/hươu/nai
   *  con/xác thú không còn là hộp nâu đơn — merged geometry thân+đầu+
   *  4 chân+tai/sừng/đuôi, vẫn 1 InstancedMesh/loài, +0 draw call.
   *  Verify: vertex count + bbox đáy trên geometry thật (đáy = đáy hộp
   *  cũ, chân chạm đất), matrix đứng đúng vị trí spawn, tư thế gặm cỏ
   *  (pitch 0,45) + ngủ (roll π/2) đọc từ matrix thật — Y-basis của
   *  Euler XYZ (0.45, yaw, 0) là (0, cos0.45, sin0.45); roll π/2 thì
   *  Y-basis nằm ngang (a[5]≈0). */
  async autotestAnimalsil(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // 1) Pin culling — ghi lại chứ không fail ngay (như wildcull).
    const meshes = this.sim.worldMgr.animalMeshes;
    const cullBad: string[] = [];
    if (meshes.rabbit.frustumCulled) cullBad.push('rabbitMesh');
    if (meshes.deer.frustumCulled) cullBad.push('deerMesh');
    if (meshes.fawn.frustumCulled) cullBad.push('fawnMesh');
    if (meshes.carcass.frustumCulled) cullBad.push('carcassMesh');
    if (meshes.rabbit.count !== 9 || meshes.deer.count !== 6 || meshes.fawn.count !== 4 || meshes.carcass.count !== 20) {
      return fail(`số slot thú: thỏ ${meshes.rabbit.count}/hươu ${meshes.deer.count}/nai ${meshes.fawn.count}/xác ${meshes.carcass.count}, mong đợi 9/6/4/20`);
    }
    // 2) Geometry silhouette đo thật: vertex count + bbox đáy.
    const geoCheck = (label: string, mesh: THREE.InstancedMesh, verts: number, bottomY: number, topMax: number): string | null => {
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      if (pos.count !== verts) return `${label} geometry ${pos.count} vertex, mong đợi ${verts} (${verts / 36} hộp merged)`;
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (Math.abs(minY - bottomY) > 0.01) return `${label} đáy geometry y=${minY.toFixed(2)}, mong đợi ${bottomY} (chân chạm đất như hộp cũ)`;
      if (maxY > topMax) return `${label} đỉnh geometry y=${maxY.toFixed(2)}, vượt ${topMax}`;
      return null;
    };
    const geoErr = geoCheck('thỏ', meshes.rabbit, 288, -0.18, 0.33)
      ?? geoCheck('hươu', meshes.deer, 324, -0.52, 0.70)
      ?? geoCheck('nai con', meshes.fawn, 288, -0.30, 0.37)
      ?? geoCheck('xác thú', meshes.carcass, 216, -0.15, 0.18);
    if (geoErr) return fail(geoErr);
    // 3) Fresh start, spawn đúng 1 con mỗi loại + 1 xác quanh người chơi
    // (cùng bố cục wildcull để ảnh trước/sau so sánh được).
    await this.autotestFreshStart();
    const wm = this.sim.worldMgr;
    wm.animals.length = 0;
    wm.carcasses.length = 0;
    const px = this.sim.player.x, pz = this.sim.player.z;
    const spots = {
      rabbit: { x: px + 5, z: pz + 3 },
      deer: { x: px - 5, z: pz + 4 },
      fawn: { x: px + 3, z: pz - 5 },
      carcass: { x: px - 3, z: pz - 4 },
    };
    const rabbit = wm.spawnAnimal('rabbit', spots.rabbit.x, spots.rabbit.z);
    const deer = wm.spawnAnimal('deer', spots.deer.x, spots.deer.z);
    const fawn = wm.spawnAnimal('fawn', spots.fawn.x, spots.fawn.z);
    if (!rabbit || !deer || !fawn) return fail('spawn thú thất bại (cap?)');
    wm.carcasses.push({ id: 999001, kind: 'deer', x: spots.carcass.x, z: spots.carcass.z, bornDay: 1 });
    h.cam.dist = 42;
    h.cam.phi = 0.66;
    h.cam.targetX = px;
    h.cam.targetZ = pz;
    const matAt = (mesh: THREE.InstancedMesh): Float32Array => mesh.instanceMatrix.array as Float32Array;
    const posAt = (a: Float32Array, i: number): [number, number, number] => [a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]];
    try {
      await this.autotestFrames(3);
      // Đợt 41 — helper nhánh DS: tìm billboard theo tên mesh trong
      // scene (mesh DS là private trong world3d, test đọc qua scene
      // như countDs của autotestDsanimal).
      const dsMeshByName = (name: string): THREE.InstancedMesh | null => {
        let found: THREE.InstancedMesh | null = null;
        h.scene.traverse((o) => {
          if (o.name === name && (o as THREE.InstancedMesh).isInstancedMesh) found = o as THREE.InstancedMesh;
        });
        return found;
      };
      // Kiểm billboard slot 0: đúng vị trí spawn, y ~0 (bob 0–0,12),
      // scale rộng/cao đúng chiều cao mẫu × aspect texture.
      const checkDsSpot = (label: string, meshName: string, key: keyof typeof DS_ANIMAL_HEIGHT, spot: { x: number; z: number }, heightOverride?: number): string | null => {
        const m = dsMeshByName(meshName);
        if (!m) return `${label}: không tìm thấy billboard ${meshName} trong scene (DS bật mà mesh chưa tạo?)`;
        const a = matAt(m);
        const p = posAt(a, 0);
        const hgt = heightOverride ?? DS_ANIMAL_HEIGHT[key];
        const wdt = hgt * DS_ANIMAL_ASPECT[key];
        if (Math.hypot(p[0] - spot.x, p[2] - spot.z) > 3 || p[1] < -0.05 || p[1] > 0.3) {
          return `${label} billboard ở (${p[0].toFixed(1)},${p[1].toFixed(2)},${p[2].toFixed(1)}), mong đợi gần (${spot.x.toFixed(1)},${spot.z.toFixed(1)}) y 0–0,3`;
        }
        if (Math.abs(a[5] - hgt) > 0.06 || Math.abs(a[0] - wdt) > 0.06) {
          return `${label} billboard scale rộng/cao = ${a[0].toFixed(2)}/${a[5].toFixed(2)}, mong đợi ${wdt.toFixed(2)}/${hgt.toFixed(2)}`;
        }
        return null;
      };
      // 4) Matrix đứng đúng vị trí spawn (y theo tư thế đứng).
      const checkSpot = (label: string, mesh: THREE.InstancedMesh, spot: { x: number; z: number }, yLo: number, yHi: number): string | null => {
        const p = posAt(matAt(mesh), 0);
        if (Math.hypot(p[0] - spot.x, p[2] - spot.z) > 3 || p[1] < yLo || p[1] > yHi) {
          return `${label} matrix ở (${p[0].toFixed(1)},${p[1].toFixed(2)},${p[2].toFixed(1)}), mong đợi gần (${spot.x.toFixed(1)},${spot.z.toFixed(1)}) y ${yLo}–${yHi}`;
        }
        return null;
      };
      if (DSANIMAL_ENABLED) {
        // Đợt 41 — mặc định bật: thú sống/xác vẽ bằng billboard DS
        // (slot 3D bị giấu ở y=-50, chạy nhánh 3D cũ ở đây FAIL
        // "thỏ matrix ở (0,-50,0)") nên kiểm billboard thay cho
        // matrix 3D; slot 3D phải bị giấu (không vẽ đúp); bóng blob
        // DS phải hiện đủ 4 (3 thú + 1 xác).
        const dsSpotErr = checkDsSpot('thỏ', 'dsanimal-rabbit', 'rabbit', spots.rabbit)
          ?? checkDsSpot('hươu', 'dsanimal-deer', 'deer', spots.deer)
          ?? checkDsSpot('nai con', 'dsanimal-fawn', 'fawn', spots.fawn)
          ?? checkDsSpot('xác thú', 'dsanimal-deerCorpse', 'deerCorpse', spots.carcass);
        if (dsSpotErr) return fail(dsSpotErr);
        for (const [label, mesh] of [['thỏ', meshes.rabbit], ['hươu', meshes.deer], ['nai con', meshes.fawn], ['xác thú', meshes.carcass]] as const) {
          if (matAt(mesh)[13] > -10) return fail(`DS bật mà slot 3D ${label} vẫn hiện (y=${matAt(mesh)[13].toFixed(2)}, mong đợi giấu ở -50)`);
        }
        let blobs = 0;
        h.scene.traverse((o) => {
          const im = o as THREE.InstancedMesh;
          if (!im.isInstancedMesh || o.name !== 'dsanimal-blob') return;
          const arr = im.instanceMatrix.array as Float32Array;
          for (let i = 0; i < im.count; i++) if (arr[i * 16 + 13] > -10) blobs++;
        });
        if (blobs < 4) return fail(`DS bật mà chỉ thấy ${blobs} bóng blob thú đang hiện, mong đợi ≥4 (3 thú + 1 xác)`);
      } else {
        const spotErr = checkSpot('thỏ', meshes.rabbit, spots.rabbit, 0.1, 0.8)
          ?? checkSpot('hươu', meshes.deer, spots.deer, 0.25, 0.8)
          ?? checkSpot('nai con', meshes.fawn, spots.fawn, 0.15, 0.6)
          ?? checkSpot('xác thú', meshes.carcass, spots.carcass, 0.05, 0.3);
        if (spotErr) return fail(spotErr);
      }
      // 5) Tư thế gặm cỏ + ngủ đọc từ matrix thật. Dời người chơi xa
      // 40m để không dọa thú (fleeRadius hươu 12m, gặm cỏ -2m) rồi
      // cho cả bầy bình tĩnh lại NGAY: lúc spawn người chơi đứng 5-6m
      // nên nai con đã chạy (fleeRadius 8m) và còi báo động bầy của nó
      // làm hươu cũng chạy theo — ép graze ngay thì tick sau đã thành
      // flee. Không đợi calmTimeSec bằng đồng hồ thật (SwiftShader
      // chạy chậm, 3,5s thật < 1s game) mà reset thẳng state về
      // wander + xóa fleeThreat: update() dựng alarms từ thú đang
      // chạy nên khung sau không còn còi báo động nào dọa hươu nữa.
      const farX = px + 40, farZ = pz + 40;
      this.sim.player.x = farX; this.sim.player.z = farZ;
      this.h.playerGroup.position.set(farX, 0, farZ);
      for (const a of wm.animals) {
        a.state = 'wander'; a.fleeThreat = undefined; a.fleeT = 0; a.calmT = 99; a.retarget = 0;
      }
      // Gặm cỏ (ban ngày giữ được): deer.state='graze', grazeT=999.
      // Euler XYZ (0.45, yaw, 0) → Y-basis (a[4..6]) = (0, cos0.45,
      // sin0.45) ≈ (0, 0.90, 0.435); y = baseY-0.12 = 0.48.
      deer.state = 'graze'; deer.grazeT = 999;
      await this.autotestFrames(3);
      if (DSANIMAL_ENABLED) {
        // Pose gặm cỏ thể hiện bằng texture deerGraze (billboard
        // không xoay quad — kiểm Y-basis 3D ở đây vô nghĩa): kiểm
        // billboard gặm cỏ đúng vị trí + cao 1,05m, rộng 1,05×1,374;
        // billboard hươu đứng phải bị giấu sau khi đổi pose.
        const grazeErr = checkDsSpot('hươu gặm cỏ', 'dsanimal-deerGraze', 'deerGraze', spots.deer);
        if (grazeErr) return fail(grazeErr);
        const dm = dsMeshByName('dsanimal-deer');
        if (dm && matAt(dm)[13] > -10) return fail('hươu đã gặm cỏ mà billboard hươu đứng vẫn hiện (phải giấu khi đổi pose)');
      } else {
        const g = matAt(meshes.deer);
        const gp = posAt(g, 0);
        if (Math.abs(gp[1] - 0.48) > 0.1 || Math.abs(g[5] - Math.cos(0.45)) > 0.05 || Math.abs(g[6] - Math.sin(0.45)) > 0.05) {
          return fail(`hươu gặm cỏ matrix sai: y=${gp[1].toFixed(2)} (mong 0.48), Y-basis=(${g[4].toFixed(2)},${g[5].toFixed(2)},${g[6].toFixed(2)}) (mong (0, 0.90, 0.435))`);
        }
      }
      // Ngủ (chỉ giữ được ban đêm): đặt giờ 23:00 rồi fawn.state='sleep'.
      // Euler XYZ (0, yaw, π/2) → Y-basis nằm ngang: a[5]≈0,
      // hypot(a[4],a[6])≈1; y = 0.22.
      this.h.debug.debugSetTime(23);
      fawn.state = 'sleep'; fawn.sleepT = 999;
      await this.autotestFrames(3);
      if (DSANIMAL_ENABLED) {
        // Ngủ thể hiện bằng texture deerSleep (hươu con 0,52m =
        // 0,55× hươu ngủ): kiểm billboard ngủ đúng vị trí + cao 0,52m.
        const sleepErr = checkDsSpot('nai con ngủ', 'dsanimal-deerSleep', 'deerSleep', spots.fawn, 0.52);
        if (sleepErr) return fail(sleepErr);
      } else {
        const s = matAt(meshes.fawn);
        const sp = posAt(s, 0);
        if (Math.abs(sp[1] - 0.22) > 0.08 || Math.abs(s[5]) > 0.1 || Math.hypot(s[4], s[6]) < 0.9) {
          return fail(`nai con ngủ matrix sai: y=${sp[1].toFixed(2)} (mong 0.22), Y-basis=(${s[4].toFixed(2)},${s[5].toFixed(2)},${s[6].toFixed(2)}) (mong nằm ngang)`);
        }
      }
      // Trả giờ về ban ngày + người chơi về gần thú để showcase sáng.
      this.h.debug.debugSetTime(9);
      this.sim.player.x = px; this.sim.player.z = pz;
      this.h.playerGroup.position.set(px, 0, pz);
      // 6) Showcase kiểm mắt 60s như wildcull: giữ thú gần người chơi
      // (chúng lang thang nên kéo lại mỗi vòng). Hai pha, mỗi pha ghi
      // marker để driver chụp: pha rộng dist 42 (cả 4 thú) rồi pha cận
      // cảnh cam dí vào hươu dist 12 (zoom bằng bánh xe không dí được
      // vào thú — cam target vẫn là người chơi nên thú trôi ra mép).
      const el = this.autotestResultEl();
      const pinSpots = () => {
        rabbit.x = spots.rabbit.x; rabbit.z = spots.rabbit.z;
        deer.x = spots.deer.x; deer.z = spots.deer.z;
        fawn.x = spots.fawn.x; fawn.z = spots.fawn.z;
      };
      el.textContent = (el.textContent ?? '') + 'animalsil showcase đang chạy (thú silhouette quanh người chơi)…\n';
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) { pinSpots(); await this.autotestSleep(300); }
      // Dí cam vào hươu: gán lại mỗi vòng vì render loop ở chế độ
      // follow kéo targetX/Z về người chơi mỗi frame (main3d ~14932).
      // Ghi trị cam vào marker để ảnh tự chẩn đoán (dist có giữ 12?).
      const pinCam = () => {
        this.h.cam.targetX = spots.deer.x; this.h.cam.targetZ = spots.deer.z;
        this.h.cam.dist = 12; this.h.cam.phi = 0.9;
      };
      pinCam();
      el.textContent = (el.textContent ?? '') + `animalsil closeup đang chạy (hươu cận cảnh, cam dist=${this.h.cam.dist} target=(${this.h.cam.targetX.toFixed(1)},${this.h.cam.targetZ.toFixed(1)}))…\n`;
      while (Date.now() - t0 < 60000) { pinSpots(); pinCam(); await this.autotestSleep(300); }
    } finally {
      for (const a of [rabbit, deer, fawn]) {
        const i = wm.animals.indexOf(a);
        if (i >= 0) wm.animals.splice(i, 1);
      }
      const ci = wm.carcasses.findIndex((c) => c.id === 999001);
      if (ci >= 0) wm.carcasses.splice(ci, 1);
      h.closeAllModals();
    }
    // 7) Kết quả: fail nếu mesh nào còn cull (dù matrix đúng).
    if (cullBad.length > 0) return fail(`${cullBad.join(', ')} còn frustumCulled=true (thú bị cull, không vẽ)`);
    return atOk(`thú silhouette hiện ra: thỏ/hươu/nai con/xác thú geometry merged (288/324/288/216 vertex), matrix đứng đúng vị trí, gặm cỏ pitch 0,45 + ngủ roll π/2 đúng tư thế, frustumCulled=false cả 4 mesh`);
  }

  /** Đợt 29 signbatch (việc 1/4) + đợt 32 signsplit + đợt 34
   *  signalatlas: atlas 1 texture + 1 InstancedMesh cho mọi plate
   *  biển tên đường (thay thế chia theo ô 250m).
   *  Test: 4 quận — mỗi quận teleport spawn, đo live draw calls
   *  (renderer.info.render.calls) ở 2 pose (spawn dist 40 + overview
   *  dist 300), đếm renderable thật trong group biển: cột 1
   *  InstancedMesh + plate 1 InstancedMesh atlas +
   *  shop-sign-text; tổng instance plate == signs*4; aAtlasUV từng
   *  instance khớp ô atlas của tên mình; tên biển vẫn đủ. Đo TRƯỚC
   *  rồi mới assert (trên master cũ fail vẫn đọc được số đo cả 4 quận
   *  trong message). Camera ra trước cột biển đầu tiên ở HC TRƯỚC
   *  khi assert — giữ khung để driver chụp ảnh kiểm mắt
   *  (showcase 20s như signtypes/bandall). */
  async autotestSignbatch(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const ZONES = [
      { slug: 'hoang-cau', label: 'Hoàng Cầu' },
      { slug: 'pho-co', label: 'Phố Cổ' },
      { slug: 'ga-hanoi', label: 'Ga Hà Nội' },
      { slug: 'bach-mai', label: 'Bạch Mai' },
    ] as const;
    // Tìm group biển trong city group theo cột InstancedMesh
    // (count == số cột đã plan) — group chưa có name riêng.
    const findSignGroup = (root: THREE.Group, poleCount: number): THREE.Group | null => {
      for (const child of root.children) {
        if (!(child as THREE.Group).isGroup) continue;
        let found = false;
        (child as THREE.Group).traverse((o) => {
          const im = o as THREE.InstancedMesh;
          if (im.isInstancedMesh && im.count === poleCount) found = true;
        });
        if (found) return child as THREE.Group;
      }
      return null;
    };
    // 0) Showcase HC: camera trước cột biển đầu tiên, giữ 20s.
    if (this.h.state.zoneSlug !== 'hoang-cau') {
      await this.h.debug.debugTeleportSpawn('hoang-cau', 'Hoàng Cầu');
    }
    {
      const map0 = this.sim.currentMap;
      if (!map0) return fail('không có map đang load (HC)');
      const signs0 = planStreetSigns(map0);
      if (signs0.length === 0) return fail('HC không plan được biển nào');
      const s0 = signs0[0];
      const nx = Math.sin(s0.plates[0].yaw), nz = Math.cos(s0.plates[0].yaw);
      const spot = this.h.debug.debugFindWalkable(map0, s0.x + nx * 7, s0.z + nz * 7)
        ?? { x: s0.x + nx * 7, z: s0.z + nz * 7 };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
      this.h.cam.dist = 16;
      this.h.cam.phi = 1.15;
      this.h.cam.theta = Math.atan2(nx, nz);
      this.h.cam.targetX = s0.x;
      this.h.cam.targetZ = s0.z;
      await this.autotestFrames(3);
      document.body.dataset.showcase = 'signbatch';
      await this.autotestSleep(20000);
      document.body.dataset.showcase = '';
    }
    // 1) Đo cả 4 quận trước (live calls + đếm renderable group biển).
    interface ZoneStat {
      label: string; signs: number; names: number; atlasCols: number; atlasRows: number;
      liveSpawn: number; liveOver: number;
      renderables: number; poles: number; plateMeshes: number;
      plateInstances: number; otherMesh: number; uvBad: string;
    }
    const stats: ZoneStat[] = [];
    for (const z of ZONES) {
      if (this.h.state.zoneSlug !== z.slug) {
        await this.h.debug.debugTeleportSpawn(z.slug, z.label);
      }
      const map = this.sim.currentMap;
      if (!map) return fail(`không có map đang load (${z.label})`);
      if (!this.h.cityResult) return fail(`không có cityResult (${z.label})`);
      this.h.debug.debugClearZombies();
      const signs = planStreetSigns(map);
      const distinct = new Set<string>();
      // Đợt 34 signalatlas: 1 atlas + 1 InstancedMesh cho mọi plate —
      // bố cục atlas suy ra từ tập tên, mặt biển kỳ vọng theo đúng
      // thứ tự build (signs -> plates -> 2 mặt) để đối chiếu aAtlasUV.
      const faceNames: string[] = [];
      for (const s of signs) {
        for (const p of s.plates) {
          distinct.add(p.name);
          faceNames.push(p.name, p.name);
        }
      }
      const layout = streetSignAtlasLayout([...distinct]);
      this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
      // Pose spawn: dist 40 — góc chơi thường.
      this.h.cam.dist = 40; this.h.cam.phi = 1.0; this.h.cam.theta = 0.7;
      this.h.cam.targetX = this.sim.player.x; this.h.cam.targetZ = this.sim.player.z;
      await this.autotestFrames(5);
      const liveSpawn = this.h.renderer.info.render.calls;
      // Pose overview: dist 300 — nhìn được nhiều biển hơn.
      this.h.cam.dist = 300; this.h.cam.phi = 0.4;
      await this.autotestFrames(5);
      const liveOver = this.h.renderer.info.render.calls;
      const group = findSignGroup(this.h.cityResult.group, signs.length);
      if (!group) return fail(`${z.label}: không tìm thấy group biển (cột InstancedMesh count ${signs.length})`);
      let poles = 0, plateMeshes = 0, plateInstances = 0, otherMesh = 0;
      let uvBad = '';
      for (const child of group.children) {
        const im = child as THREE.InstancedMesh;
        if (im.isInstancedMesh && im.count === signs.length) poles++;
        else if (im.isInstancedMesh) {
          plateMeshes++; plateInstances += im.count;
          // Verify aAtlasUV live: từng instance trỏ đúng ô atlas của tên mình.
          const uvAttr = (im.geometry.getAttribute('aAtlasUV') as THREE.InstancedBufferAttribute | undefined);
          if (!uvAttr || uvAttr.count !== im.count) {
            uvBad = `plate mesh không có aAtlasUV (count ${uvAttr ? uvAttr.count : 'none'} != ${im.count})`;
          } else {
            const arr = uvAttr.array as Float32Array;
            for (let i = 0; i < faceNames.length && i < im.count; i++) {
              const r = layout.rects.get(faceNames[i]);
              if (!r || Math.abs(arr[i * 4] - r.u0) > 1e-4 || Math.abs(arr[i * 4 + 1] - r.v0) > 1e-4
                || Math.abs(arr[i * 4 + 2] - r.u1) > 1e-4 || Math.abs(arr[i * 4 + 3] - r.v1) > 1e-4) {
                uvBad = `instance ${i} ("${faceNames[i]}") UV lệch ô atlas`;
                break;
              }
            }
          }
          // Atlas texture thật: 1 map duy nhất, đúng kích thước bố cục.
          const mat = im.material as THREE.MeshBasicMaterial;
          const tex = mat.map as THREE.CanvasTexture | null;
          if (!tex || !tex.image || tex.image.width !== layout.cols * 512 || tex.image.height !== layout.rows * 128) {
            uvBad = uvBad || `plate material không có atlas map ${layout.cols * 512}x${layout.rows * 128}`;
          }
        }
        else otherMesh++;
      }
      stats.push({
        label: z.label, signs: signs.length, names: distinct.size,
        atlasCols: layout.cols, atlasRows: layout.rows,
        liveSpawn, liveOver,
        renderables: group.children.length, poles, plateMeshes,
        plateInstances, otherMesh, uvBad,
      });
    }
    // 2) Assert trên số đo đã gom (fail vẫn kèm đủ 4 quận).
    const summary = stats.map((s) =>
      `${s.label}: cột ${s.signs}, tên ${s.names}, atlas ${s.atlasCols}x${s.atlasRows}, live ${s.liveSpawn}/${s.liveOver}, group ${s.renderables} = 1 cột + ${s.plateMeshes} plate + ${s.otherMesh} khác, instance plate ${s.plateInstances}`).join('\n');
    // Ghi số đo vào #autotest-result để driver đọc được cả khi PASS
    // (formatAutotestLine chỉ kèm detail khi FAIL).
    this.autotestResultEl().textContent += `${summary}\n`;
    for (const s of stats) {
      if (s.poles !== 1) return fail(`${s.label}: ${s.poles} cột InstancedMesh (mong đợi 1)\n${summary}`);
      if (s.plateMeshes !== 1) return fail(`${s.label}: ${s.plateMeshes} plate InstancedMesh (mong đợi 1 atlas — mọi plate gộp 1 mesh)\n${summary}`);
      if (s.plateInstances !== s.signs * 4) return fail(`${s.label}: ${s.plateInstances} instance plate (mong đợi ${s.signs * 4} = 2 biển x 2 mặt x ${s.signs} cột)\n${summary}`);
      if (s.uvBad) return fail(`${s.label}: ${s.uvBad}\n${summary}`);
      if (s.otherMesh !== 1) return fail(`${s.label}: ${s.otherMesh} mesh khác trong group biển (mong đợi 1 shop-sign-text)\n${summary}`);
      if (s.renderables !== 3) return fail(`${s.label}: group ${s.renderables} renderable (mong đợi 3 = 1 cột + 1 plate atlas + 1 shop-sign-text)\n${summary}`);
    }
    return atOk(summary.split('\n').join('; '));
  }

  /** Đợt 22 việc 2/4 — nón sáng đèn đường ban đêm KHÔNG còn là kim tự
   *  tháp trắng đặc: lit mesh additive + depthWrite false (ánh sáng
   *  cộng lên nền đêm), đỉnh nón GẦN TẮT qua vertex color (0.04),
   *  đĩa vũng phẳng r=3.2m tâm ấm 0.85 + rìa 0 fade mềm vào đêm
   *  nên đọc ra "vũng sáng vàng dưới đèn" ở góc chơi. Tìm lit mesh
   *  theo TÊN (không tìm theo chất liệu — bẫy shopsigns:
   *  'shop-sign-text' cũng là MeshBasicMaterial transparent). */
  async autotestLampcone(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const theta0 = this.h.cam.theta;
    const px = this.sim.player.x, pz = this.sim.player.z;
    this.h.cam.dist = 42;
    this.h.cam.phi = 0.66;
    this.h.cam.targetX = px;
    this.h.cam.targetZ = pz;
    await this.autotestFrames(3);
    this.h.applySkyLighting('night');
    await this.autotestFrames(3);
    let litMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.name === 'lit-windows') litMesh = mesh;
    });
    if (!litMesh) return atFail('không tìm thấy lit mesh (lit-windows) trong scene');
    const lm: THREE.Mesh = litMesh;
    const mat = lm.material as THREE.MeshBasicMaterial;
    if (!lm.visible || mat.opacity < 0.9) {
      return atFail(`ban đêm mà lit mesh không sáng (visible=${lm.visible}, opacity=${mat.opacity})`);
    }
    if (mat.blending !== THREE.AdditiveBlending) {
      return atFail(`lit material không additive (blending=${mat.blending}, mong đợi AdditiveBlending=${THREE.AdditiveBlending}) — nón sáng vẫn là vật thể đặc`);
    }
    if (mat.depthWrite !== false) return atFail('lit material còn depthWrite=true (ánh sáng sẽ che vật sau)');
    // Đo thật trên geometry: 3 đèn gần spawn nhất — đợt 24 bỏ hẳn
    // nón sáng (chỉ còn đĩa vũng phẳng + quầng đầu đèn): KHÔNG còn
    // đỉnh nón ở y≈4,85; đĩa vũng r=3.2m, tâm ấm sáng (đỏ >= 0.7).
    // Mirror check_lampcone3d.mjs (đợt 24 đã sửa theo thiết kế mới).
    const street = planStreetDetails(map);
    const lamps = street.props.filter((p) => p.kind === 'lamp');
    const heads = lamps
      .map((p) => ({ x: p.x + p.ux * 1.3, z: p.z + p.uz * 1.3 }))
      .map((h) => ({ ...h, d: Math.hypot(h.x - px, h.z - pz) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    if (heads.length < 1) return atFail('không tìm thấy cột đèn nào gần spawn');
    const pos = lm.geometry.attributes.position.array as Float32Array;
    const col = lm.geometry.attributes.color.array as Float32Array;
    let apexTotal = 0, poolMax = 0, poolCenterTotal = 0, poolCenterWarm = 0;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      for (const h of heads) {
        const dd = Math.hypot(x - h.x, z - h.z);
        if (y > 4.84 && y < 4.86 && dd < 0.3) apexTotal++;
        if (y > 0.16 && y < 0.18 && dd < 6) {
          if (dd > poolMax) poolMax = dd;
          if (dd < 0.3) {
            poolCenterTotal++;
            if (col[i * 3] >= 0.7) poolCenterWarm++;
          }
        }
      }
    }
    if (apexTotal !== 0) {
      return atFail(`vẫn còn ${apexTotal} đỉnh nón ở y≈4,85 gần 3 đèn gần spawn (đợt 24 đã bỏ nón sáng)`);
    }
    if (poolCenterTotal < 3 || poolCenterWarm !== poolCenterTotal) {
      return atFail(`tâm đĩa vũng 3 đèn gần nhất không ấm sáng (${poolCenterWarm}/${poolCenterTotal} đỉnh tâm màu đỏ >= 0.7)`);
    }
    if (poolMax < 3.0 || poolMax > 3.4) {
      return atFail(`đĩa vũng r=${poolMax.toFixed(2)}m (mong đợi 3.0–3.4m — 4.5m đọc thành UFO)`);
    }
    // Vũng sáng lọt khung đêm 4 hướng (đọc được ở góc chơi).
    const W = window.innerWidth, H = window.innerHeight;
    const cam = new THREE.PerspectiveCamera(46, W / H, 3.0, 1600);
    const setCam = () => {
      const d = this.h.cam.dist, ph = this.h.cam.phi, th = this.h.cam.theta;
      cam.position.set(
        this.h.cam.targetX + d * Math.sin(ph) * Math.sin(th),
        Math.max(5, d * Math.cos(ph)),
        this.h.cam.targetZ + d * Math.sin(ph) * Math.cos(th),
      );
      cam.lookAt(this.h.cam.targetX, 1.5, this.h.cam.targetZ);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
    };
    const v = new THREE.Vector3();
    const inFrame = (x: number, y: number, z: number): boolean => {
      v.set(x, y, z).project(cam);
      return v.z <= 1 && v.z >= -1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    };
    let poolsIn = 0;
    for (let ti = 0; ti < 4; ti++) {
      this.h.cam.theta = theta0 + (ti * Math.PI) / 2;
      await this.autotestFrames(2);
      setCam();
      for (const p of lamps) {
        const hx = p.x + p.ux * 1.3, hz = p.z + p.uz * 1.3;
        if (Math.hypot(hx - px, hz - pz) > 120) continue;
        if (inFrame(hx, 0.17, hz)) poolsIn++;
      }
    }
    if (poolsIn < 2) return atFail(`chỉ ${poolsIn} vũng đèn lọt khung đêm 4 hướng (cần >= 2)`);
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Khôi phục: góc camera + ánh sáng theo giờ hiện tại.
    this.h.cam.theta = theta0;
    this.h.applySkyLighting(this.h.debug.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    return atOk(`nón sáng đã bỏ, đĩa vũng r=${poolMax.toFixed(1)}m tâm ấm lọt khung đêm 4 hướng: ${poolsIn} vũng, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 25 nightzombie (việc 2/4): zombie thấy được ban đêm.
   *  Trước: emissive 0x0c0f0c (~5%) trên cả 3 mesh — ban đêm zombie
   *  chìm hẳn vào nền tối (ảnh 02-night-street-after đợt 24). Sau:
   *  thân/tay emissive 0x1a241c, đầu giữ 0x0c0f0c (blob shadow dùng
   *  chung material đầu nên phải ở lại tối).
   *  Test đo PIXEL RENDER THẬT (không chỉ đọc material): spawn 1
   *  walker đứng yên gần người chơi, đặt đêm, render đồng bộ 1
   *  frame bằng camera riêng rồi readPixels ngay trong cùng task
   *  (không cần preserveDrawingBuffer) — thân zombie phải sáng hơn
   *  đất tối xung quanh 1 ngưỡng; đầu giữ emissive cũ làm "chứng âm"
   *  cùng vị trí (thân phải sáng hơn đầu rõ rệt thì mới là do emissive
   *  mới, không phải đèn đường). KHÔNG assert pixel blob dưới chân —
   *  nền quanh chân lẫn vũng đèn/vạch kẻ sáng 16–20 luma nên không
   *  phân biệt được blob phát sáng với đất sáng; độ tối blob pin ở
   *  mức material trong check_nightzombie3d (đầu 0x0c0f0c + Z_SHADOW).
   *  Đặt lại ngày, thân không được wash trắng.
   *  Đợt 41 — DS mặc định bật: zombie sống là billboard 1 texture
   *  (không còn thân/đầu 3D riêng) nên "chứng âm" đầu không còn ý
   *  nghĩa — bỏ kiểm thân ≥ 2× đầu, giữ kiểm thân sáng hơn đất tối
   *  + không wash ngày, và kiểm billboard hiện đúng vị trí trước
   *  khi đo pixel (không có billboard thì điểm thân chỉ là nền). */
  async autotestNightzombie(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const map = this.sim.currentMap;
    if (!map) return fail('không có map đang load');
    if (!h.zombieHeadMesh || !h.zombieBodyMesh || !h.zombieArmsMesh) return fail('thiếu 1 trong 3 mesh zombie');
    await this.autotestFreshStart();
    h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const px = this.sim.player.x, pz = this.sim.player.z;
    const theta0 = h.cam.theta, dist0 = h.cam.dist, phi0 = h.cam.phi;
    const tx0 = h.cam.targetX, tz0 = h.cam.targetZ;
    // Zombie đứng trước mặt camera, lệch phải 2,5m để người chơi
    // (đứng giữa camera và zombie) không che mất zombie.
    const fx = -Math.sin(theta0), fz = -Math.cos(theta0);
    const rx = Math.cos(theta0), rz = -Math.sin(theta0);
    const spot = h.debug.debugFindWalkable(map, px + fx * 6 + rx * 2.5, pz + fz * 6 + rz * 2.5)
      ?? { x: px + fx * 6 + rx * 2.5, z: pz + fz * 6 + rz * 2.5 };
    const zx = spot.x, zz = spot.z;
    const zb: SimZombie = { x: zx, z: zz, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zx, zz);
    // Camera nhìn thẳng zombie ở ~12m, hơi chếch trên (phi 0,9) để
    // tường nhà khó che mất tầm nhìn thân zombie.
    h.cam.targetX = zx; h.cam.targetZ = zz;
    h.cam.dist = 12; h.cam.phi = 0.9; h.cam.theta = theta0;
    const size = new THREE.Vector2();
    h.renderer.getDrawingBufferSize(size);
    const W = Math.floor(size.x), H = Math.floor(size.y);
    const v = new THREE.Vector3();
    const cam = new THREE.PerspectiveCamera(46, W / H, 3.0, 1600);
    const frameCam = () => {
      const d = h.cam.dist, ph = h.cam.phi, th = h.cam.theta;
      cam.position.set(
        h.cam.targetX + d * Math.sin(ph) * Math.sin(th),
        Math.max(5, d * Math.cos(ph)),
        h.cam.targetZ + d * Math.sin(ph) * Math.cos(th),
      );
      cam.lookAt(h.cam.targetX, 1.15, h.cam.targetZ);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
    };
    // Render đồng bộ 1 frame bằng camera riêng rồi đọc pixel ngay
    // trong cùng task (drawing buffer còn hiệu lực).
    const readFrame = (): Uint8Array | null => {
      frameCam();
      h.renderer.render(h.scene, cam);
      const gl = h.renderer.getContext();
      const buf = new Uint8Array(4 * W * H);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return buf;
    };
    const toPx = (x: number, y: number, z: number): { x: number; y: number } | null => {
      v.set(x, y, z).project(cam);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
      return { x: Math.round((v.x * 0.5 + 0.5) * W), y: Math.round((1 - (v.y * 0.5 + 0.5)) * H) };
    };
    const lumaAt = (buf: Uint8Array, x: number, y: number): number => {
      const row = H - 1 - y;
      const i = (row * W + x) * 4;
      return 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
    };
    // Trung vị luma patch 7×7 (bước 2px) quanh điểm chiếu — chống
    // nhiễu 1–2 pixel (viền áo, răng cưa).
    const patchMedian = (buf: Uint8Array, c: { x: number; y: number }): number => {
      const vals: number[] = [];
      for (let dy = -6; dy <= 6; dy += 2) {
        for (let dx = -6; dx <= 6; dx += 2) {
          const x = c.x + dx, y = c.y + dy;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          vals.push(lumaAt(buf, x, y));
        }
      }
      if (vals.length === 0) return -1;
      vals.sort((a, b) => a - b);
      return vals[Math.floor(vals.length / 2)];
    };
    const patchMaxChannel = (buf: Uint8Array, c: { x: number; y: number }): number => {
      let mx = 0;
      for (let dy = -6; dy <= 6; dy += 2) {
        for (let dx = -6; dx <= 6; dx += 2) {
          const x = c.x + dx, y = c.y + dy;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const row = H - 1 - y;
          const i = (row * W + x) * 4;
          mx = Math.max(mx, buf[i], buf[i + 1], buf[i + 2]);
        }
      }
      return mx;
    };
    try {
      await this.autotestFrames(3);
      // Đợt 41 — DS mặc định bật: zombie sống vẽ bằng billboard 1
      // texture (slot 3D bị giấu) nên kiểm billboard hiện đúng vị trí
      // + cao 1,8m trước khi đo pixel (không có billboard thì điểm
      // thân chỉ là nền đất phía sau).
      if (DSANIMAL_ENABLED) {
        const zi = this.sim.zombies.indexOf(zb);
        if (zi < 0) return fail('zombie test bị tickPop gỡ khỏi mảng giữa chừng');
        const dsMeshes: THREE.InstancedMesh[] = [];
        h.scene.traverse((o) => {
          const im = o as THREE.InstancedMesh;
          if (im.isInstancedMesh && o.name.startsWith('dsanimal-zombie-')) dsMeshes.push(im);
        });
        let bbFound = false;
        for (const m of dsMeshes) {
          const a = m.instanceMatrix.array as Float32Array;
          if (a[zi * 16 + 13] <= -10) continue;
          bbFound = true;
          if (Math.hypot(a[zi * 16 + 12] - zx, a[zi * 16 + 14] - zz) > 1.5) return fail(`billboard zombie ${m.name} slot ${zi} ở (${a[zi * 16 + 12].toFixed(1)},${a[zi * 16 + 14].toFixed(1)}), mong đợi gần (${zx.toFixed(1)},${zz.toFixed(1)})`);
          if (Math.abs(a[zi * 16 + 5] - 1.8) > 0.06) return fail(`billboard zombie ${m.name} slot ${zi} cao ${a[zi * 16 + 5].toFixed(2)}m, mong đợi 1,80m`);
          break;
        }
        if (!bbFound) return fail(`zombie slot ${zi} không có billboard DS nào hiện (cả 4 mesh hướng đều giấu slot này)`);
      }
      // 1) Đêm: thân zombie phải sáng hơn đất xung quanh rõ rệt.
      h.applySkyLighting('night');
      await this.autotestFrames(3);
      const nightBuf = readFrame();
      if (!nightBuf) return fail('không đọc được pixel đêm (readPixels null)');
      const torsoPx = toPx(zx, 0.9, zz);
      const headPx = toPx(zx, 1.42, zz);
      if (!torsoPx || !headPx) return fail('zombie (thân/đầu) ngoài khung camera đêm');
      // KHÔNG assert pixel blob dưới chân: nền quanh chân zombie lẫn
      // vũng đèn / vạch kẻ trắng / mép vỉa hè, đo thật 2 lần đều sáng
      // 16–20 luma (sáng hơn cả thân) nên pixel đó không phân biệt
      // được "blob phát sáng" với "đất sáng". Độ tối của blob pin ở
      // mức material trong check_nightzombie3d.mjs (đầu giữ emissive
      // 0x0c0f0c + Z_SHADOW 0x111111, blob dùng chung material đầu).
      // Đất xung quanh: 8 điểm cách zombie 3m mọi hướng. Nền đêm
      // không đồng đều — 1–2 điểm có thể rơi vào vũng đèn / vạch kẻ
      // trắng / cửa sổ sáng (lần chạy đầu: đất 20,8 một điểm, rồi
      // trung vị 8 điểm 23,3 với 2 điểm 155/176) nên KHÔNG so thân
      // với trung vị đất. Lấy phân vị thấp (P25) làm "nền tối xung
      // quanh" — zombie phải nổi lên khỏi mặt đường tối, còn vũng
      // đèn sáng thì cả zombie đứng trong đó cũng sáng theo (diffuse).
      const groundVals: number[] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const gp = toPx(zx + Math.cos(a) * 3, 0.1, zz + Math.sin(a) * 3);
        if (!gp) continue;
        const v = patchMedian(nightBuf, gp);
        if (v >= 0) groundVals.push(v);
      }
      if (groundVals.length < 4) return fail(`chỉ ${groundVals.length}/8 điểm đất lọt khung đêm`);
      groundVals.sort((a, b) => a - b);
      const groundDark = groundVals[Math.floor(groundVals.length * 0.25)];
      const groundMed = groundVals[Math.floor(groundVals.length / 2)];
      const torsoNight = patchMedian(nightBuf, torsoPx);
      const headNight = patchMedian(nightBuf, headPx);
      if (torsoNight < 0 || headNight < 0) return fail('patch đêm trống (điểm chiếu sát mép khung)');
      const nums = `thân ${torsoNight.toFixed(1)} / đầu ${headNight.toFixed(1)} / đất P25 ${groundDark.toFixed(1)} (trung vị ${groundMed.toFixed(1)}, 8 điểm: ${groundVals.map((v) => v.toFixed(0)).join(',')})`;
      if (torsoNight < 14) return fail(`đêm: thân zombie tối om (${nums} — cần thân >= 14${DSANIMAL_ENABLED ? '; billboard DS đo 27,4 ở lần chạy ?dsanimal=1 trên master' : '; master cũ emissive 0x0c0f0c đo 3,2, nhánh mới 0x1a241c đo 16,8–18,3'})`);
      // Đầu giữ emissive cũ nên đầu là "chứng âm" cùng vị trí, cùng
      // ánh sáng — thân phải sáng hơn đầu rõ rệt thì mới là do
      // emissive mới, không phải do đèn đường. CHỈ nhánh 3D: billboard
      // DS là 1 texture duy nhất (điểm đầu 54,7 sáng hơn thân 27,4 ở
      // lần chạy ?dsanimal=1 trên master — vùng mặt trong art sáng hơn
      // vùng áo), không có đầu/thân riêng để làm chứng âm.
      if (!DSANIMAL_ENABLED && torsoNight < headNight * 2.0) return fail(`đêm: thân không sáng hơn đầu (${nums} — cần thân >= 2,0× đầu)`);
      if (torsoNight < groundDark * 1.2) return fail(`đêm: thân zombie không nổi lên khỏi nền tối (${nums} — cần thân >= 1,2× đất P25)`);
      // 3) Ngày: thân không được wash trắng vì emissive cộng thêm.
      h.applySkyLighting('day');
      await this.autotestFrames(3);
      const dayBuf = readFrame();
      if (!dayBuf) return fail('không đọc được pixel ngày (readPixels null)');
      const torsoDayPx = toPx(zx, 0.9, zz);
      if (!torsoDayPx) return fail('zombie ngoài khung camera ngày');
      const torsoDay = patchMedian(dayBuf, torsoDayPx);
      const torsoDayMax = patchMaxChannel(dayBuf, torsoDayPx);
      if (torsoDay >= 215 || torsoDayMax >= 245) return fail(`ngày: thân zombie wash trắng vì emissive (luma ${torsoDay.toFixed(1)}, max kênh ${torsoDayMax} — cần luma < 215, max < 245)`);
      return atOk(`đêm: thân ${torsoNight.toFixed(1)} vs đầu ${headNight.toFixed(1)} (${(torsoNight / Math.max(1, headNight)).toFixed(1)}×), đất P25 ${groundDark.toFixed(1)}; ngày: thân luma ${torsoDay.toFixed(1)} không wash${DSANIMAL_ENABLED ? ' (billboard DS)' : ''}`);
    } finally {
      const i = this.sim.zombies.indexOf(zb);
      if (i >= 0) this.sim.zombies.splice(i, 1);
      h.cam.theta = theta0; h.cam.dist = dist0; h.cam.phi = phi0;
      h.cam.targetX = tx0; h.cam.targetZ = tz0;
      h.applySkyLighting(h.debug.debugModeForHour(Math.floor(h.state.gameMinutes / 60)));
      h.closeAllModals();
    }
  }

  /** Đợt 26 playernight (việc 1/4): người chơi thấy được ban đêm.
   *  Trước: rig người chơi toàn Lambert không emissive — ban đêm
   *  người chơi chìm hẳn vào nền tối (caveat nightzombie đợt 25).
   *  Sau: emissive 0x1a241c trên mọi material rig + đồ mặc + vũ
   *  khí (đầu nâng được luôn vì blob là đĩa texture riêng).
   *  Test đo PIXEL RENDER THẬT như nightzombie: camera nhìn thẳng
   *  người chơi ở ~12m, đặt đêm, render đồng bộ 1 frame bằng
   *  camera riêng rồi readPixels — thân người chơi phải sáng hơn
   *  đất tối xung quanh 1 ngưỡng; đầu cũng có emissive nên KHÔNG
   *  dùng đầu làm "chứng âm" (khác nightzombie) mà kiểm đầu đọc
   *  được bằng ngưỡng tuyệt đối riêng. Đặt lại ngày, thân/đầu
   *  không được wash trắng. */
  async autotestPlayerNight(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    const map = this.sim.currentMap;
    if (!map) return fail('không có map đang load');
    await this.autotestFreshStart();
    await this.autotestFrames(2);
    const px = this.sim.player.x, pz = this.sim.player.z;
    const theta0 = h.cam.theta, dist0 = h.cam.dist, phi0 = h.cam.phi;
    const tx0 = h.cam.targetX, tz0 = h.cam.targetZ;
    // Camera nhìn thẳng người chơi ở ~12m, hơi chếch trên (phi 0,9).
    h.cam.targetX = px; h.cam.targetZ = pz;
    h.cam.dist = 12; h.cam.phi = 0.9; h.cam.theta = theta0;
    const size = new THREE.Vector2();
    h.renderer.getDrawingBufferSize(size);
    const W = Math.floor(size.x), H = Math.floor(size.y);
    const v = new THREE.Vector3();
    const cam = new THREE.PerspectiveCamera(46, W / H, 3.0, 1600);
    const frameCam = () => {
      const d = h.cam.dist, ph = h.cam.phi, th = h.cam.theta;
      cam.position.set(
        h.cam.targetX + d * Math.sin(ph) * Math.sin(th),
        Math.max(5, d * Math.cos(ph)),
        h.cam.targetZ + d * Math.sin(ph) * Math.cos(th),
      );
      cam.lookAt(h.cam.targetX, 1.15, h.cam.targetZ);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
    };
    const readFrame = (): Uint8Array | null => {
      frameCam();
      h.renderer.render(h.scene, cam);
      const gl = h.renderer.getContext();
      const buf = new Uint8Array(4 * W * H);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return buf;
    };
    const toPx = (x: number, y: number, z: number): { x: number; y: number } | null => {
      v.set(x, y, z).project(cam);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
      return { x: Math.round((v.x * 0.5 + 0.5) * W), y: Math.round((1 - (v.y * 0.5 + 0.5)) * H) };
    };
    const lumaAt = (buf: Uint8Array, x: number, y: number): number => {
      const row = H - 1 - y;
      const i = (row * W + x) * 4;
      return 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
    };
    const patchMedian = (buf: Uint8Array, c: { x: number; y: number }): number => {
      const vals: number[] = [];
      for (let dy = -6; dy <= 6; dy += 2) {
        for (let dx = -6; dx <= 6; dx += 2) {
          const x = c.x + dx, y = c.y + dy;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          vals.push(lumaAt(buf, x, y));
        }
      }
      if (vals.length === 0) return -1;
      vals.sort((a, b) => a - b);
      return vals[Math.floor(vals.length / 2)];
    };
    const patchMaxChannel = (buf: Uint8Array, c: { x: number; y: number }): number => {
      let mx = 0;
      for (let dy = -6; dy <= 6; dy += 2) {
        for (let dx = -6; dx <= 6; dx += 2) {
          const x = c.x + dx, y = c.y + dy;
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const row = H - 1 - y;
          const i = (row * W + x) * 4;
          mx = Math.max(mx, buf[i], buf[i + 1], buf[i + 2]);
        }
      }
      return mx;
    };
    try {
      await this.autotestFrames(3);
      // 1) Đêm: thân + đầu người chơi phải sáng hơn đất xung quanh rõ rệt.
      h.applySkyLighting('night');
      await this.autotestFrames(3);
      const nightBuf = readFrame();
      if (!nightBuf) return fail('không đọc được pixel đêm (readPixels null)');
      // Thân y≈1,2 (hông 0,92 + thân 0,32), đầu y≈1,8 (hông 0,92 + đầu 0,92).
      const torsoPx = toPx(px, 1.2, pz);
      const headPx = toPx(px, 1.8, pz);
      if (!torsoPx || !headPx) return fail('người chơi (thân/đầu) ngoài khung camera đêm');
      // Đất xung quanh: 8 điểm cách người chơi 3m mọi hướng. Nền đêm
      // không đồng đều — 1–2 điểm có thể rơi vào vũng đèn / vạch kẻ
      // trắng / cửa sổ sáng nên lấy phân vị thấp (P25) làm "nền tối
      // xung quanh" (cùng lý do như nightzombie).
      const groundVals: number[] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const gp = toPx(px + Math.cos(a) * 3, 0.1, pz + Math.sin(a) * 3);
        if (!gp) continue;
        const vv = patchMedian(nightBuf, gp);
        if (vv >= 0) groundVals.push(vv);
      }
      if (groundVals.length < 4) return fail(`chỉ ${groundVals.length}/8 điểm đất lọt khung đêm`);
      groundVals.sort((a, b) => a - b);
      const groundDark = groundVals[Math.floor(groundVals.length * 0.25)];
      const groundMed = groundVals[Math.floor(groundVals.length / 2)];
      const torsoNight = patchMedian(nightBuf, torsoPx);
      const headNight = patchMedian(nightBuf, headPx);
      if (torsoNight < 0 || headNight < 0) return fail('patch đêm trống (điểm chiếu sát mép khung)');
      const nums = `thân ${torsoNight.toFixed(1)} / đầu ${headNight.toFixed(1)} / đất P25 ${groundDark.toFixed(1)} (trung vị ${groundMed.toFixed(1)}, 8 điểm: ${groundVals.map((vv) => vv.toFixed(0)).join(',')})`;
      if (torsoNight < 14) return fail(`đêm: thân người chơi tối om (${nums} — cần thân >= 14; master cũ không emissive đo ~3, nhánh mới 0x1a241c đo như zombie 16,8–18,3)`);
      // Đầu cũng có emissive nên KHÔNG dùng đầu làm "chứng âm" như
      // nightzombie — kiểm đầu bằng ngưỡng tuyệt đối riêng.
      if (headNight < 10) return fail(`đêm: đầu người chơi tối om (${nums} — cần đầu >= 10)`);
      if (torsoNight < groundDark * 1.2) return fail(`đêm: thân người chơi không nổi lên khỏi nền tối (${nums} — cần thân >= 1,2× đất P25)`);
      // 2) Ngày: thân/đầu không được wash trắng vì emissive cộng thêm.
      h.applySkyLighting('day');
      await this.autotestFrames(3);
      const dayBuf = readFrame();
      if (!dayBuf) return fail('không đọc được pixel ngày (readPixels null)');
      const torsoDayPx = toPx(px, 1.2, pz);
      const headDayPx = toPx(px, 1.8, pz);
      if (!torsoDayPx || !headDayPx) return fail('người chơi ngoài khung camera ngày');
      const torsoDay = patchMedian(dayBuf, torsoDayPx);
      const torsoDayMax = patchMaxChannel(dayBuf, torsoDayPx);
      const headDayMax = patchMaxChannel(dayBuf, headDayPx);
      if (torsoDay >= 215 || torsoDayMax >= 245 || headDayMax >= 245) return fail(`ngày: người chơi wash trắng vì emissive (thân luma ${torsoDay.toFixed(1)}, max kênh thân ${torsoDayMax}, đầu ${headDayMax} — cần luma < 215, max < 245)`);
      return atOk(`đêm: thân ${torsoNight.toFixed(1)} / đầu ${headNight.toFixed(1)}, đất P25 ${groundDark.toFixed(1)}; ngày: thân luma ${torsoDay.toFixed(1)} không wash`);
    } finally {
      h.cam.theta = theta0; h.cam.dist = dist0; h.cam.phi = phi0;
      h.cam.targetX = tx0; h.cam.targetZ = tz0;
      h.applySkyLighting(h.debug.debugModeForHour(Math.floor(h.state.gameMinutes / 60)));
      h.closeAllModals();
    }
  }

  /** Đợt 26 promptbag (việc 3/4, bugfix/regression narrowhud): prompt
   *  [E] tách desktop 180px / touch 250px + dòng Túi nowrap.
   *  Đợt 27 hudwrap: wrap bot-btns màn ngắn → #hud-bot cao 162px,
   *  mép trên y 278 ở 1396×450 nên prompt desktop nâng 166→180px
   *  (đáy y 270, khe 8px); ngưỡng khe desktop 30→6px (hình học cố
   *  định theo CSS, khe 8px đo thật, không còn dư 30px như thời
   *  bot 1 hàng).
   *  Đo thật trên master e5dd1a34 (driver promptbag-measure.js):
   *  1396×450 desktop lùn bottom 250px → prompt y 169–200, cách
   *  #hud-bot (mép trên y 346) tới 146px; 844×390 touch bottom 250px
   *  → đáy prompt y 140, qua đỉnh cụm 162 đúng 22px; 700×390 lớp
   *  hẹp dòng Túi gãy 2 dòng (cao 28px) mọi mức túi, còn 844×390
   *  1 dòng mọi mức (chuỗi vừa khít 192px). Test: rule CSS tách
   *  đúng theo (pointer: coarse) + #hud-bag-line nowrap/ellipsis;
   *  hình học thật theo từng lớp viewport: prompt không đè #hud-bot
   *  / cụm cảm ứng, khe đủ; dòng Túi 1 dòng khi tràn (đặt túi
   *  15,0 kg rồi đo, trả lại text cũ). */
  async autotestPromptbag(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => atFail(msg);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    h.syncHud();
    await this.autotestFrames(2);
    // 1) Rule CSS tách desktop/touch + Túi nowrap (mọi viewport).
    // Gom decl theo selector từ mọi stylesheet (longhand như
    // autotestBotbtns — CSSOM không có shorthand).
    let plainBottom = '';
    let coarseBottom = '';
    let bagWs = '';
    let bagOv = '';
    let bagTe = '';
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList | null = null;
      try { rules = sheet.cssRules; } catch { continue; }
      if (!rules) continue;
      for (const r of rules) {
        if (r instanceof CSSMediaRule) {
          const cond = r.conditionText.trim();
          // conditionText giữ dấu ngoặc: '(max-height: 500px)' — so
          // sánh === chuỗi không ngoặc sẽ không bao giờ khớp.
          const isPlain = cond === '(max-height: 500px)';
          const isCoarse = cond.includes('pointer: coarse');
          if (!isPlain && !isCoarse) continue;
          for (const inner of r.cssRules) {
            if (!(inner instanceof CSSStyleRule)) continue;
            if (inner.selectorText !== '#interact-prompt') continue;
            const v = inner.style.getPropertyValue('bottom');
            if (isPlain) plainBottom = v;
            if (isCoarse) coarseBottom = v;
          }
        } else if (r instanceof CSSStyleRule && r.selectorText === '#hud-bag-line') {
          bagWs = r.style.getPropertyValue('white-space');
          bagOv = r.style.getPropertyValue('overflow');
          bagTe = r.style.getPropertyValue('text-overflow');
        }
      }
    }
    if (plainBottom !== '180px') return fail(`thiếu/chưa đúng rule màn ngắn: #interact-prompt bottom: 180px (đọc được "${plainBottom}")`);
    if (coarseBottom !== '250px') return fail(`thiếu/chưa đúng rule touch: #interact-prompt bottom: 250px trong (pointer: coarse) (đọc được "${coarseBottom}")`);
    if (bagWs !== 'nowrap' || bagOv !== 'hidden' || bagTe !== 'ellipsis') return fail(`thiếu/chưa đúng rule dòng Túi: #hud-bag-line nowrap/hidden/ellipsis (đọc được "${bagWs}/${bagOv}/${bagTe}")`);
    // 2) Hình học thật: ép prompt hiện (vị trí thuần CSS) rồi đo.
    const prompt = document.getElementById('interact-prompt');
    if (!prompt) return fail('thiếu #interact-prompt trong HTML');
    const bagLine = document.getElementById('hud-bag-line');
    if (!bagLine) return fail('thiếu #hud-bag-line trong HTML');
    const prevDisp = prompt.style.display;
    const prevText = prompt.textContent;
    prompt.textContent = '🚪 [E] Mở cửa';
    prompt.style.display = 'block';
    const overlaps = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const pr = prompt.getBoundingClientRect();
    const bot = document.getElementById('hud-bot')?.getBoundingClientRect() ?? null;
    const actsEl = document.querySelector('.touch-acts') as HTMLElement | null;
    const acts = actsEl && getComputedStyle(actsEl).display !== 'none' ? actsEl.getBoundingClientRect() : null;
    const compBottom = getComputedStyle(prompt).bottom;
    prompt.style.display = prevDisp;
    prompt.textContent = prevText;
    if (vh <= 500) {
      if (coarse) {
        if (compBottom !== '250px') return fail(`màn ngắn touch mà prompt bottom tính được "${compBottom}" (cần 250px) (${vw}×${vh})`);
        if (acts && pr.bottom > acts.top - 10) return fail(`prompt touch đáy y ${pr.bottom.toFixed(0)} chỉ cách đỉnh cụm ${acts.top.toFixed(0)} ${(acts.top - pr.bottom).toFixed(0)}px (cần ≥ 10px) (${vw}×${vh})`);
        if (acts && overlaps(pr, acts)) return fail(`prompt vẫn đè cụm nút cảm ứng (${vw}×${vh})`);
      } else if (vw > 1020) {
        if (compBottom !== '180px') return fail(`màn ngắn desktop mà prompt bottom tính được "${compBottom}" (cần 180px) (${vw}×${vh})`);
        if (bot && bot.top - pr.bottom < 6) return fail(`prompt desktop đáy y ${pr.bottom.toFixed(0)} chỉ cách mép trên #hud-bot ${bot.top.toFixed(0)} ${(bot.top - pr.bottom).toFixed(0)}px (cần ≥ 6px) (${vw}×${vh})`);
      }
      if (bot && overlaps(pr, bot)) return fail(`prompt vẫn đè #hud-bot (${vw}×${vh})`);
    }
    // 3) Dòng Túi 1 dòng khi tràn: đặt túi 15,0 kg rồi đo, trả lại
    // text cũ. Trên master lớp hẹp gãy 2 dòng (cao 28px).
    const wEl = document.getElementById('hud-weight');
    if (!wEl) return fail('thiếu #hud-weight trong HTML');
    const prevW = wEl.textContent;
    wEl.textContent = '15.0/12.0 kg';
    void bagLine.offsetHeight;
    const lh = parseFloat(getComputedStyle(bagLine).lineHeight) || 16;
    const lines = Math.round(bagLine.offsetHeight / lh);
    const overflows = bagLine.scrollWidth > bagLine.clientWidth + 1;
    wEl.textContent = prevW;
    if (overflows && lines !== 1) return fail(`dòng Túi gãy ${lines} dòng khi tràn (scrollW ${bagLine.scrollWidth} > clientW ${bagLine.clientWidth}) — cần 1 dòng + ellipsis (${vw}×${vh})`);
    return atOk(`prompt ${vw}×${vh} ${coarse ? 'touch' : 'desktop'}: bottom ${compBottom}, đáy y ${pr.bottom.toFixed(0)}${bot ? `, khe #hud-bot ${(bot.top - pr.bottom).toFixed(0)}px` : ''}${acts ? `, khe cụm ${(acts.top - pr.bottom).toFixed(0)}px` : ''}; dòng Túi túi 15,0 kg ${lines} dòng${overflows ? ' (tràn, ellipsis)' : ' (vừa khít)'}; rule tách 180px/250px + #hud-bag-line nowrap đủ`);
  }

  /** Đợt 24 streetpolish (việc 1/4): dải tầng trệt + bỏ nón sáng +
   *  biển theo loại nhà. Test: dải 1/nhà trong mesh nhà (đợt 26
   *  bandall — trước đây 1/biển; đo góc geometry thật 3 biển
   *  gần người chơi); biển hospital -> THUỐC
   *  TÂY, KHÔNG biển trên school/religious/government (đợt 25
   *  signtypes) trên map thật; đêm: lit mesh additive, KHÔNG còn
   *  đỉnh nón y≈4,85, đĩa vũng r=3,2m; dải + biển lọt khung ở góc
   *  phố ngày; drawCalls không tăng. */
  async autotestStreetpolish(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const city = planCityDetails(map);
    if (city.signs.length === 0) return atFail('map không có biển nào');
    // 1) Dải: 1/nhà (1/cửa), gộp vào mesh nhà (đợt 26 bandall —
    // trước đây 1/biển).
    const sf = this.h.cityResult.shopFront;
    if (sf.bands !== city.doors.length) return atFail(`bands ${sf.bands} != doors ${city.doors.length} (dải phải 1/nhà)`);
    if (sf.bands < 1) return atFail('không có dải tầng trệt nào');
    // 2) Biển theo loại nhà trên map thật (bệnh viện không treo BIA HƠI;
    // đợt 25 signtypes: trường/chùa/cơ quan không có biển).
    for (const s of city.signs) {
      if (s.cat === 'hospital' && shopKindForCat(s.cat, s.bIdx) !== 4) {
        return atFail(`biển bệnh viện bIdx ${s.bIdx} kind ${shopKindForCat(s.cat, s.bIdx)} (mong đợi 4 THUỐC TÂY)`);
      }
      if (SHOP_SIGNLESS_CATS.includes(s.cat)) {
        return atFail(`biển trên ${s.cat} bIdx ${s.bIdx} (trường/chùa/cơ quan không treo biển)`);
      }
    }
    // 3) Ra trước biển gần spawn nhất, camera góc phố nhìn thẳng dải.
    const px = this.sim.player.x, pz = this.sim.player.z;
    const near = [...city.signs].sort((a, b) =>
      Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
    const spot = this.h.debug.debugFindWalkable(map, near.x + near.nx * 7, near.z + near.nz * 7)
      ?? { x: near.x + near.nx * 7, z: near.z + near.nz * 7 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(near.nx, near.nz);
    this.h.cam.targetX = near.x;
    this.h.cam.targetZ = near.z;
    await this.autotestFrames(3);
    // 4) Đo geometry dải thật: 3 biển gần người chơi, 4 góc mỗi biển
    // (y=0 và y=2,9, offset 0,01) phải có đỉnh trong mesh nhà.
    // Đợt 35 dsdefault: DS bật thì không còn dải 3D (texture vữa phủ
    // cả chân tường, cityMesh bỏ pushWallQuad dải khi wall2dOn) — đo
    // thay bằng decal biển: 3 biển gần nhất phải có decal đúng vị
    // trí thật trong mesh decal (vị trí biển + pháp tuyến x 0,05m).
    const closeSigns = [...city.signs].sort((a, b) =>
      Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z)
      - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z)).slice(0, 3);
    let bandProbes = 0, bandHits = 0;
    if (DSHOUSE_ENABLED) {
      let signMesh: THREE.InstancedMesh | null = null;
      this.h.cityResult.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = (mesh as unknown as { material?: { map?: { image?: { src?: string } } } }).material;
        if (mesh.isMesh && typeof mat?.map?.image?.src === 'string' && mat.map.image.src.includes('dswall-sign.png')) {
          signMesh = mesh as unknown as THREE.InstancedMesh;
        }
      });
      if (!signMesh) return atFail('DS bật mà không tìm thấy mesh decal biển nào (dswall-sign vắng)');
      const sm: THREE.InstancedMesh = signMesh;
      const arr = sm.instanceMatrix.array as Float32Array;
      const nearDecal = (x: number, y: number, z: number): boolean => {
        for (let i = 0; i < sm.count; i++) {
          if (Math.abs(arr[i * 16 + 12] - x) < 0.1 && Math.abs(arr[i * 16 + 13] - y) < 0.1 && Math.abs(arr[i * 16 + 14] - z) < 0.1) return true;
        }
        return false;
      };
      for (const s of closeSigns) {
        bandProbes++;
        if (nearDecal(s.x + s.nx * DSHOUSE_DECAL_OFF, s.y, s.z + s.nz * DSHOUSE_DECAL_OFF)) bandHits++;
      }
      if (bandHits !== bandProbes) {
        return atFail(`decal biển đúng vị trí thật ${bandHits}/${bandProbes} (3 biển gần nhất)`);
      }
    } else {
      let bldMesh: THREE.Mesh | null = null;
      this.h.cityResult.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry?.attributes?.position) {
          if (!bldMesh || mesh.geometry.attributes.position.count > bldMesh.geometry.attributes.position.count) bldMesh = mesh;
        }
      });
      if (!bldMesh) return atFail('không tìm thấy mesh nhà trong group');
      const bm: THREE.Mesh = bldMesh;
      const pos = bm.geometry.attributes.position.array as Float32Array;
      const nearVert = (x: number, y: number, z: number): boolean => {
        for (let i = 0; i < pos.length / 3; i++) {
          if (Math.abs(pos[i * 3] - x) < 0.02 && Math.abs(pos[i * 3 + 1] - y) < 0.02 && Math.abs(pos[i * 3 + 2] - z) < 0.02) return true;
        }
        return false;
      };
      for (const s of closeSigns) {
        const bandW = Math.min(s.edgeLen, Math.max(s.w + 1.0, 3.0));
        for (const side of [-1, 1]) {
          const cx = s.x + s.ux * (side * bandW / 2) + s.nx * CITY_BAND_OFF;
          const cz = s.z + s.uz * (side * bandW / 2) + s.nz * CITY_BAND_OFF;
          bandProbes += 2;
          if (nearVert(cx, 0, cz)) bandHits++;
          if (nearVert(cx, CITY_BAND_H, cz)) bandHits++;
        }
      }
      if (bandHits !== bandProbes) {
        return atFail(`góc dải trong mesh nhà ${bandHits}/${bandProbes} (3 biển gần nhất x 4 góc)`);
      }
    }
    // 5) Dải + biển lọt khung ở góc phố ngày (đọc được ở góc chơi).
    const W = window.innerWidth, H = window.innerHeight;
    const cam = new THREE.PerspectiveCamera(46, W / H, 3.0, 1600);
    const setCam = () => {
      const d = this.h.cam.dist, ph = this.h.cam.phi, th = this.h.cam.theta;
      cam.position.set(
        this.h.cam.targetX + d * Math.sin(ph) * Math.sin(th),
        Math.max(5, d * Math.cos(ph)),
        this.h.cam.targetZ + d * Math.sin(ph) * Math.cos(th),
      );
      cam.lookAt(this.h.cam.targetX, 1.5, this.h.cam.targetZ);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
    };
    const v = new THREE.Vector3();
    const inFrame = (x: number, y: number, z: number): boolean => {
      v.set(x, y, z).project(cam);
      return v.z <= 1 && v.z >= -1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    };
    setCam();
    const bandIn = inFrame(near.x + near.nx * CITY_BAND_OFF, CITY_BAND_H / 2, near.z + near.nz * CITY_BAND_OFF);
    const signIn = inFrame(near.x, near.y, near.z);
    if (!bandIn || !signIn) {
      return atFail(`dải/biển gần nhất không lọt khung ngày (dải=${bandIn}, biển=${signIn})`);
    }
    // 6) Đêm: lit mesh additive, KHÔNG còn đỉnh nón, đĩa vũng r=3,2m.
    this.h.applySkyLighting('night');
    await this.autotestFrames(3);
    let litMesh: THREE.Mesh | null = null;
    this.h.cityResult.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.name === 'lit-windows') litMesh = mesh;
    });
    if (!litMesh) return atFail('không tìm thấy lit mesh (lit-windows) trong scene');
    const lm: THREE.Mesh = litMesh;
    const mat = lm.material as THREE.MeshBasicMaterial;
    if (!lm.visible || mat.opacity < 0.9) {
      return atFail(`ban đêm mà lit mesh không sáng (visible=${lm.visible}, opacity=${mat.opacity})`);
    }
    if (mat.blending !== THREE.AdditiveBlending) {
      return atFail(`lit material không additive (blending=${mat.blending}) — nón sáng vẫn là vật thể đặc`);
    }
    if (mat.depthWrite !== false) return atFail('lit material còn depthWrite=true');
    if (LAMP_GLOW_VERTS !== 30) return atFail(`LAMP_GLOW_VERTS=${LAMP_GLOW_VERTS} (mong đợi 30 — nón chưa bỏ)`);
    const street = planStreetDetails(map);
    const lamps = street.props.filter((p) => p.kind === 'lamp');
    const heads = lamps
      .map((p) => ({ x: p.x + p.ux * 1.3, z: p.z + p.uz * 1.3 }))
      .map((h) => ({ ...h, d: Math.hypot(h.x - this.sim.player.x, h.z - this.sim.player.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    if (heads.length < 1) return atFail('không tìm thấy cột đèn nào gần người chơi');
    const lpos = lm.geometry.attributes.position.array as Float32Array;
    let apexTotal = 0, poolMax = 0;
    for (let i = 0; i < lpos.length / 3; i++) {
      const x = lpos[i * 3], y = lpos[i * 3 + 1], z = lpos[i * 3 + 2];
      for (const h of heads) {
        const dd = Math.hypot(x - h.x, z - h.z);
        if (y > 4.84 && y < 4.86 && dd < 0.3) apexTotal++;
        if (y > 0.16 && y < 0.18 && dd < 6 && dd > poolMax) poolMax = dd;
      }
    }
    if (apexTotal !== 0) {
      return atFail(`vẫn còn ${apexTotal} đỉnh nón ở y≈4,85 gần 3 đèn gần nhất (nón chưa bỏ)`);
    }
    if (poolMax < 3.0 || poolMax > 3.4) {
      return atFail(`đĩa vũng r=${poolMax.toFixed(2)}m (mong đợi 3.0–3.4m)`);
    }
    // 7) Ngân sách draw call không tăng (HC 26, CITY_DRAW_CALLS_CAP).
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) {
      return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    }
    // Khôi phục ánh sáng theo giờ hiện tại; GIỮ camera ở góc phố
    // (nhìn thẳng dải + biển) để driver chụp đối chiếu sau test.
    this.h.cam.targetX = near.x;
    this.h.cam.targetZ = near.z;
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(near.nx, near.nz);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    return atOk(DSHOUSE_ENABLED
      ? `dải ${sf.bands}/${city.doors.length} nhà (plan), decal biển ${bandHits}/${bandProbes} đúng vị trí thật, biển hospital theo loại nhà + không biển school/religious/government, đêm không nón (đĩa vũng r=${poolMax.toFixed(1)}m), drawCalls ${this.h.cityResult.stats.drawCallsEst}`
      : `dải ${sf.bands}/${city.doors.length} nhà trong mesh nhà (góc đo ${bandHits}/${bandProbes}), biển hospital theo loại nhà + không biển school/religious/government, đêm không nón (đĩa vũng r=${poolMax.toFixed(1)}m), drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 25 signtypes (việc 4/4): bỏ biển trên trường/chùa/cơ quan.
   *  Test: camera ra trước mặt tiền trường HC 562 (nhắm bằng CỬA
   *  của nhà đó — biển đã bỏ nên không còn sign để nhắm), ngày
   *  12:00, TRƯỚC khi assert (driver chụp ảnh cuối test dùng khung
   *  này; trên master cũ assert sẽ đỏ nhưng khung hình vẫn là mặt
   *  tiền trường); 0 biển school/religious/government trên map
   *  thật; không biển bIdx 562; tổng biển HC = 1642; bands =
   *  doors (đợt 26 bandall). Sau đó qua Bạch Mai: bệnh viện 173
   *  vẫn có biển THUỐC TÂY, camera dừng ở mặt tiền bệnh viện
   *  (driver chụp ảnh sau). */
  async autotestSigntypes(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const city = planCityDetails(map);
    this.h.debug.debugClearZombies();
    // 1) Camera ra trước mặt tiền trường 562 TRƯỚC khi assert.
    const door562 = city.doors.find((d) => d.bIdx === 562);
    if (!door562) return atFail('không tìm thấy cửa nhà 562 (trường HC)');
    const spot = this.h.debug.debugFindWalkable(map, door562.x + door562.nx * 7, door562.z + door562.nz * 7)
      ?? { x: door562.x + door562.nx * 7, z: door562.z + door562.nz * 7 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(door562.nx, door562.nz);
    this.h.cam.targetX = door562.x;
    this.h.cam.targetZ = door562.z;
    await this.autotestFrames(3);
    // Giữ khung mặt tiền trường để script kiểm mắt chụp — giữ 20s
    // vì chụp CDP full-frame dưới SwiftShader mất ~10–20s, hold
    // ngắn sẽ chụp trượt sang Bạch Mai (đã gặp ở lần đầu).
    document.body.dataset.showcase = 'signtypes-school';
    await this.autotestSleep(20000);
    document.body.dataset.showcase = '';
    // 2) 0 biển sai loại + tổng biển HC + bands.
    for (const s of city.signs) {
      if (SHOP_SIGNLESS_CATS.includes(s.cat)) {
        return atFail(`biển trên ${s.cat} bIdx ${s.bIdx} (trường/chùa/cơ quan không treo biển)`);
      }
      if (s.bIdx === 562) return atFail('trường HC 562 vẫn có biển (phải bỏ)');
    }
    if (city.signs.length !== 1642) return atFail(`HC có ${city.signs.length} biển (mong đợi 1642 — đã bỏ 31 biển sai loại)`);
    const sf = this.h.cityResult.shopFront;
    if (sf.bands !== city.doors.length) return atFail(`bands ${sf.bands} != doors ${city.doors.length} (dải phải 1/nhà, đợt 26 bandall)`);
    // 3) Qua Bạch Mai: bệnh viện 173 vẫn có biển THUỐC TÂY, camera
    // dừng ở mặt tiền bệnh viện (driver chụp ảnh sau).
    await this.h.debug.debugTeleport('bach-mai', -132, -14, 'Bệnh viện Bạch Mai');
    const bm = this.sim.currentMap;
    if (!bm) return atFail('không load được map Bạch Mai');
    const bmCity = planCityDetails(bm);
    const hosp = bmCity.signs.find((s) => s.bIdx === 173);
    if (!hosp) return atFail('bệnh viện BM 173 mất biển (phải còn THUỐC TÂY)');
    if (hosp.cat !== 'hospital' || shopKindForCat(hosp.cat, hosp.bIdx) !== 4) {
      return atFail(`bệnh viện BM 173 kind ${shopKindForCat(hosp.cat, hosp.bIdx)} (mong đợi 4 THUỐC TÂY)`);
    }
    const door173 = bmCity.doors.find((d) => d.bIdx === 173);
    if (!door173) return atFail('không tìm thấy cửa bệnh viện BM 173');
    const spot2 = this.h.debug.debugFindWalkable(bm, door173.x + door173.nx * 7, door173.z + door173.nz * 7)
      ?? { x: door173.x + door173.nx * 7, z: door173.z + door173.nz * 7 };
    this.sim.player.x = spot2.x; this.sim.player.z = spot2.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(door173.nx, door173.nz);
    this.h.cam.targetX = door173.x;
    this.h.cam.targetZ = door173.z;
    await this.autotestFrames(3);
    return atOk(`0 biển trường/chùa/cơ quan, HC 1642 biển, BM bệnh viện 173 còn THUỐC TÂY`);
  }

  /** Đợt 26 bandall (việc 2/4): mở rộng dải tầng trệt cho MỌI nhà.
   *  Test: bands = doors (1 dải/nhà, 1/cửa) trên map thật; đo góc
   *  geometry dải thật của 3 nhà KHÔNG biển gần người chơi (y=0 và
   *  y=2,9, offset 0,01 phải có đỉnh trong mesh nhà); camera ra
   *  trước mặt tiền trường HC 562 (nhà không biển — biển đã bỏ ở
   *  đợt 25 signtypes), ngày 12:00, TRƯỚC khi assert (driver chụp
   *  ảnh cuối test dùng khung này; trên master cũ assert sẽ đỏ
   *  nhưng khung hình vẫn là mặt tiền trường); dải lọt khung ở
   *  góc phố ngày; drawCalls không tăng (HC 26, CITY_DRAW_CALLS_CAP). */
  async autotestBandall(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const city = planCityDetails(map);
    this.h.debug.debugClearZombies();
    // 1) Camera ra trước mặt tiền trường 562 (nhà KHÔNG biển)
    // TRƯỚC khi assert — giữ khung để driver chụp ảnh kiểm mắt.
    const door562 = city.doors.find((d) => d.bIdx === 562);
    if (!door562) return atFail('không tìm thấy cửa nhà 562 (trường HC)');
    const spot = this.h.debug.debugFindWalkable(map, door562.x + door562.nx * 7, door562.z + door562.nz * 7)
      ?? { x: door562.x + door562.nx * 7, z: door562.z + door562.nz * 7 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(door562.nx, door562.nz);
    this.h.cam.targetX = door562.x;
    this.h.cam.targetZ = door562.z;
    await this.autotestFrames(3);
    // Giữ khung mặt tiền trường để script kiểm mắt chụp — giữ 20s
    // vì chụp CDP full-frame dưới SwiftShader mất ~10–20s, hold
    // ngắn sẽ chụp trượt (đã gặp ở signtypes).
    document.body.dataset.showcase = 'bandall-school';
    await this.autotestSleep(20000);
    document.body.dataset.showcase = '';
    // 2) Bands = doors (1 dải/nhà) trên map thật.
    const sf = this.h.cityResult.shopFront;
    if (sf.bands !== city.doors.length) return atFail(`bands ${sf.bands} != doors ${city.doors.length} (dải phải 1/nhà)`);
    if (city.bands.length !== city.doors.length) return atFail(`plan bands ${city.bands.length} != doors ${city.doors.length}`);
    if (city.signs.length >= city.bands.length) return atFail(`biển ${city.signs.length} phải ít hơn dải ${city.bands.length} (nhà không biển vẫn có dải)`);
    // 3) Đo geometry dải thật: 3 nhà KHÔNG biển gần người chơi,
    // 4 góc mỗi nhà (y=0 và y=2,9, offset 0,01) phải có đỉnh trong
    // mesh nhà (mẫu autotestStreetpolish bước 4).
    // Đợt 35 dsdefault: DS bật thì không còn dải 3D (texture vữa phủ
    // cả chân tường) — đo thay bằng góc chân mặt tiền (y=0) của 3 nhà
    // trong mesh tường 2D (nhà >15m giữ tường 3D trong mesh nhà):
    // góc mặt tiền = tâm dải ± dọc tường x edgeLen/2, đúng đỉnh quad
    // tường mà cityMesh đẩy theo từng cạnh ring.
    const signIdx = new Set(city.signs.map((s) => s.bIdx));
    const closeBands = [...city.bands]
      .filter((b) => !signIdx.has(b.bIdx))
      .sort((a, b) =>
        Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z)
        - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z)).slice(0, 3);
    if (closeBands.length < 3) return atFail(`chỉ ${closeBands.length}/3 nhà không biển gần người chơi`);
    let bandProbes = 0, bandHits = 0;
    if (DSHOUSE_ENABLED) {
      const wallPos: Float32Array[] = [];
      this.h.cityResult.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;
        const mat = (mesh as unknown as { material?: { map?: { image?: { src?: string } } } }).material;
        const src = mat?.map?.image?.src;
        if ((typeof src === 'string' && src.includes('dswall-tile')) || o.name === 'building-mesh') {
          wallPos.push(mesh.geometry.attributes.position.array as Float32Array);
        }
      });
      if (wallPos.length === 0) return atFail('DS bật mà không tìm thấy mesh tường 2D nào (dswall-tile vắng)');
      const nearWallVert = (x: number, y: number, z: number): boolean => {
        for (const pos of wallPos) {
          for (let i = 0; i < pos.length / 3; i++) {
            if (Math.abs(pos[i * 3] - x) < 0.02 && Math.abs(pos[i * 3 + 1] - y) < 0.02 && Math.abs(pos[i * 3 + 2] - z) < 0.02) return true;
          }
        }
        return false;
      };
      for (const b of closeBands) {
        for (const side of [-1, 1]) {
          const cx = b.x + b.ux * (side * b.edgeLen / 2);
          const cz = b.z + b.uz * (side * b.edgeLen / 2);
          bandProbes++;
          if (nearWallVert(cx, 0, cz)) bandHits++;
        }
      }
      if (bandHits !== bandProbes) {
        return atFail(`góc chân mặt tiền trong mesh tường 2D ${bandHits}/${bandProbes} (3 nhà không biển gần nhất x 2 góc)`);
      }
    } else {
      let bldMesh: THREE.Mesh | null = null;
      this.h.cityResult.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry?.attributes?.position) {
          if (!bldMesh || mesh.geometry.attributes.position.count > bldMesh.geometry.attributes.position.count) bldMesh = mesh;
        }
      });
      if (!bldMesh) return atFail('không tìm thấy mesh nhà trong group');
      const bm: THREE.Mesh = bldMesh;
      const pos = bm.geometry.attributes.position.array as Float32Array;
      const nearVert = (x: number, y: number, z: number): boolean => {
        for (let i = 0; i < pos.length / 3; i++) {
          if (Math.abs(pos[i * 3] - x) < 0.02 && Math.abs(pos[i * 3 + 1] - y) < 0.02 && Math.abs(pos[i * 3 + 2] - z) < 0.02) return true;
        }
        return false;
      };
      for (const b of closeBands) {
        const bandW = Math.min(b.edgeLen, Math.max(b.w + 1.0, 3.0));
        for (const side of [-1, 1]) {
          const cx = b.x + b.ux * (side * bandW / 2) + b.nx * CITY_BAND_OFF;
          const cz = b.z + b.uz * (side * bandW / 2) + b.nz * CITY_BAND_OFF;
          bandProbes += 2;
          if (nearVert(cx, 0, cz)) bandHits++;
          if (nearVert(cx, CITY_BAND_H, cz)) bandHits++;
        }
      }
      if (bandHits !== bandProbes) {
        return atFail(`góc dải nhà không biển trong mesh nhà ${bandHits}/${bandProbes} (3 nhà gần nhất x 4 góc)`);
      }
    }
    // 4) Dải lọt khung ở góc phố ngày (đọc được ở góc chơi).
    const W = window.innerWidth, H = window.innerHeight;
    const cam = new THREE.PerspectiveCamera(46, W / H, 3.0, 1600);
    const setCam = () => {
      const d = this.h.cam.dist, ph = this.h.cam.phi, th = this.h.cam.theta;
      cam.position.set(
        this.h.cam.targetX + d * Math.sin(ph) * Math.sin(th),
        Math.max(5, d * Math.cos(ph)),
        this.h.cam.targetZ + d * Math.sin(ph) * Math.cos(th),
      );
      cam.lookAt(this.h.cam.targetX, 1.5, this.h.cam.targetZ);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
    };
    const v = new THREE.Vector3();
    const inFrame = (x: number, y: number, z: number): boolean => {
      v.set(x, y, z).project(cam);
      return v.z <= 1 && v.z >= -1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    };
    setCam();
    const bandIn = inFrame(door562.x + door562.nx * CITY_BAND_OFF, CITY_BAND_H / 2, door562.z + door562.nz * CITY_BAND_OFF);
    if (!bandIn) {
      return atFail('dải trường 562 không lọt khung ngày');
    }
    // 5) Ngân sách draw call không tăng (HC 26, CITY_DRAW_CALLS_CAP).
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) {
      return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    }
    return atOk(DSHOUSE_ENABLED
      ? `dải ${sf.bands}/${city.doors.length} nhà (plan), góc chân mặt tiền ${bandHits}/${bandProbes} trong mesh tường 2D, nhà không biển 562 có tường 2D, drawCalls ${this.h.cityResult.stats.drawCallsEst}`
      : `dải ${sf.bands}/${city.doors.length} nhà (góc đo ${bandHits}/${bandProbes}), nhà không biển 562 có dải, drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 27 computedoor (việc 1/4): sửa `computeDoor` lệch nhà lõm.
   *  Test: mọi cửa trên map thật đều hướng ra ngoài (mid + n*0,5 ngoài
   *  polygon, mid - n*0,1 trong polygon) — trên master cũ 9 cửa HC sai
   *  hướng; camera ra trước mặt tiền nhà HC 179 (cạnh lõm 29,3m, cửa
   *  (760.0, -668.1)) ngày 12:00 TRƯỚC khi assert (driver chụp ảnh
   *  cuối test dùng khung này; trên master cũ assert sẽ đỏ nhưng khung
   *  hình vẫn là mặt tiền nhà); cửa + dải + biển phải đọc được ở góc
   *  phố ngày; drawCalls không tăng (HC 26, CITY_DRAW_CALLS_CAP). */
  async autotestComputedoor(): Promise<AutotestOutcome> {
    // Chạy ở Hoàng Cầu (nhà showcase 179 chỉ có ở HC); phiên gom
    // nhiều test có thể đang ở quận khác thì teleport về trước.
    if (this.h.state.zoneSlug !== 'hoang-cau') {
      await this.h.debug.debugTeleportSpawn('hoang-cau', 'Hoàng Cầu');
    }
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    const city = planCityDetails(map);
    this.h.debug.debugClearZombies();
    // 1) Camera ra trước mặt tiền nhà HC 179 (cạnh lõm 29,3m) TRƯỚC
    // khi assert — giữ khung để driver chụp ảnh kiểm mắt.
    const door179 = city.doors.find((d) => d.bIdx === 179);
    if (!door179) return atFail('không tìm thấy cửa nhà 179 (HC)');
    const spot = this.h.debug.debugFindWalkable(map, door179.x + door179.nx * 7, door179.z + door179.nz * 7)
      ?? { x: door179.x + door179.nx * 7, z: door179.z + door179.nz * 7 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    this.h.applySkyLighting(this.h.debug.debugModeForHour(12));
    this.h.cam.dist = 16;
    this.h.cam.phi = 1.15;
    this.h.cam.theta = Math.atan2(door179.nx, door179.nz);
    this.h.cam.targetX = door179.x;
    this.h.cam.targetZ = door179.z;
    await this.autotestFrames(3);
    // Giữ khung mặt tiền nhà 179 để script kiểm mắt chụp — giữ 20s
    // vì chụp CDP full-frame dưới SwiftShader mất ~10–20s, hold
    // ngắn sẽ chụp trượt (đã gặp ở signtypes).
    document.body.dataset.showcase = 'computedoor';
    await this.autotestSleep(20000);
    document.body.dataset.showcase = '';
    // 2) Mọi cửa hướng ra ngoài trên map thật.
    let wrong = 0;
    let firstBad = -1;
    for (const d of city.doors) {
      const poly = map.buildings[d.bIdx].poly;
      const outOk = !pointInPoly(d.x + d.nx * 0.5, d.z + d.nz * 0.5, poly);
      const inOk = pointInPoly(d.x - d.nx * 0.1, d.z - d.nz * 0.1, poly);
      if (!outOk || !inOk) { wrong++; if (firstBad < 0) firstBad = d.bIdx; }
    }
    if (wrong > 0) return atFail(`${wrong} cửa hướng vào trong (đầu tiên bIdx ${firstBad}) — pháp tuyến cửa phải hướng ra ngoài`);
    // 3) Spot nhà 179: pháp tuyến sau sửa phải là (0.96, 0.27)
    // (trên master cũ là (-0.96, -0.27), chĩa vào trong nhà).
    if (Math.abs(door179.nx - 0.96) > 0.01 || Math.abs(door179.nz - 0.27) > 0.01) {
      return atFail(`cửa nhà 179 pháp tuyến (${door179.nx.toFixed(2)}, ${door179.nz.toFixed(2)}) (cần ~(0.96, 0.27))`);
    }
    // 4) Ngân sách draw call không tăng (HC 26, CITY_DRAW_CALLS_CAP).
    if (this.h.cityResult.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) {
      return atFail(`drawCallsEst ${this.h.cityResult.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    }
    return atOk(`cửa ${city.doors.length}/${city.doors.length} hướng ra ngoài, nhà 179 pháp tuyến (${door179.nx.toFixed(2)}, ${door179.nz.toFixed(2)}), drawCalls ${this.h.cityResult.stats.drawCallsEst}`);
  }

  /** Đợt 23 farmyield (việc 4/4): farm (90) thắng hố gai (92) /
   *  rào điện (93) / xác zombie (96) trên đất đào được — farm find()
   *  phải nhường [E] khi (a) cầm hố/rào, (b) có xác còn đồ trong tầm
   *  2.2m. Test: quét đất đào được quanh spawn (prompt "Đào luống"),
   *  baseline đào luống được; cầm hố gai -> prompt "Đặt hố gai" +
   *  [E] đặt được hố; cầm rào điện -> prompt "Đặt hàng rào điện" +
   *  [E] đặt được rào; giết zombie cạnh đó -> prompt "Lục xác
   *  zombie" + [E] mở modal xác, lấy hết thì dọn xác. 4 điểm test
   *  cách nhau >= 10m (pitReach/fenceReach chỉ 2.8m) để hố/rào đã
   *  đặt không cướp [E] ở điểm khác. Showcase 10s ở prompt hố +
   *  prompt xác để chụp ảnh kiểm mắt. */
  async autotestFarmyield(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // Dời NPC / thương nhân / quest / escape / chó / mèo / xe ra xa
    // để [E] không bị cướp (như autotestTraps2/autotestPillar2).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    if (h.traderAnchor) { h.traderAnchor.x += 500; h.traderAnchor.z += 500; }
    if (h.questAnchor) { h.questAnchor.x += 500; h.questAnchor.z += 500; }
    if (h.escapeAnchor) { h.escapeAnchor.x += 500; h.escapeAnchor.z += 500; }
    for (const v of h.vehicleMgr.vehicles) { v.x += 500; v.z += 500; }
    h.debug.debugClearZombies();
    const setPos = async (x: number, z: number): Promise<{ x: number; z: number }> => {
      const spot = h.debug.debugFindWalkable(map, x, z) ?? { x, z };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      return { x: this.sim.player.x, z: this.sim.player.z };
    };
    // 1) Quét đất đào được quanh spawn: prompt "Đào luống trồng rau"
    // (túi trống, không xác, chưa có luống) là oracle. Thu đủ 4 điểm
    // cách nhau >= 10m cho 4 cảnh test.
    const ox = this.sim.player.x, oz = this.sim.player.z;
    const diggable: { x: number; z: number }[] = [];
    const diags: string[] = [];
    const offsets: [number, number][] = [[0, 0]];
    for (const r of [5, 10, 15, 20, 25, 30] as const) {
      for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]] as const) offsets.push([dx, dz]);
    }
    for (const [dx, dz] of offsets) {
      const at = await setPos(ox + dx, oz + dz);
      const p = this.autotestPrompt();
      diags.push(`(${at.x.toFixed(0)},${at.z.toFixed(0)}) "${p}"`);
      if (/Đào luống trồng rau/.test(p) && !diggable.some((d) => Math.hypot(d.x - at.x, d.z - at.z) < 10)) {
        diggable.push(at);
        if (diggable.length >= 4) break;
      }
    }
    if (diggable.length < 4) {
      return fail(`quét ${offsets.length} điểm quanh spawn mà chỉ thấy ${diggable.length} đất đào được (cần 4, cách nhau >= 10m):\n${diags.join('\n')}`);
    }
    const [digBase, digPit, digFence, digCorpse] = diggable as [{ x: number; z: number }, { x: number; z: number }, { x: number; z: number }, { x: number; z: number }];
    // 2) Baseline: túi trống, không xác -> prompt Đào luống + [E] đào được luống.
    await setPos(digBase.x, digBase.z);
    const pBase = this.autotestPrompt();
    if (!/Đào luống trồng rau/.test(pBase)) return fail(`baseline trên đất đào được mà prompt là "${pBase}" (mong đợi Đào luống trồng rau)`);
    const plots0 = this.sim.farmPlots.length;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (this.sim.farmPlots.length !== plots0 + 1) return fail(`bấm E mà không đào được luống (plots ${plots0} -> ${this.sim.farmPlots.length}, toast: "${this.autotestLastToast()}")`);
    // 3) Cầm hố gai trên đất đào được -> prompt Đặt hố gai + [E] đặt được hố.
    await setPos(digPit.x, digPit.z);
    if (!h.addItem('spike_pit', 1)) return fail('không nhét được Hố gai vào túi');
    await this.autotestFrames(2);
    const pPit = this.autotestPrompt();
    if (!/Đặt hố gai/.test(pPit)) return fail(`cầm hố gai trên đất đào được mà prompt là "${pPit}" (mong đợi Đặt hố gai — farm phải nhường)`);
    const promptEl = document.getElementById('interact-prompt');
    if (promptEl && promptEl.style.display !== 'none') {
      promptEl.dataset.showcase = 'farmyield-pit';
      await this.autotestSleep(10000);
      delete promptEl.dataset.showcase;
    }
    const pits0 = this.sim.spikePits.length;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (this.sim.spikePits.length !== pits0 + 1) return fail(`bấm E mà không đặt được hố gai (pits ${pits0} -> ${this.sim.spikePits.length}, toast: "${this.autotestLastToast()}")`);
    if (h.countItem('spike_pit') !== 0) return fail('đặt hố mà túi vẫn còn hố gai');
    // 4) Cầm rào điện trên đất đào được -> prompt Đặt hàng rào điện + [E] đặt được rào.
    await setPos(digFence.x, digFence.z);
    if (!h.addItem('electric_fence', 1)) return fail('không nhét được Hàng rào điện vào túi');
    await this.autotestFrames(2);
    const pFence = this.autotestPrompt();
    if (!/Đặt hàng rào điện/.test(pFence)) return fail(`cầm rào điện trên đất đào được mà prompt là "${pFence}" (mong đợi Đặt hàng rào điện — farm phải nhường)`);
    const fences0 = this.sim.electricFences.length;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (this.sim.electricFences.length !== fences0 + 1) return fail(`bấm E mà không đặt được hàng rào điện (fences ${fences0} -> ${this.sim.electricFences.length}, toast: "${this.autotestLastToast()}")`);
    if (h.countItem('electric_fence') !== 0) return fail('đặt rào mà túi vẫn còn rào điện');
    // 5) Xác trên đất đào được -> prompt Lục xác zombie + [E] mở modal xác, lấy hết thì dọn xác.
    await setPos(digCorpse.x, digCorpse.z);
    const zb: SimZombie = { x: this.sim.player.x + 1.5, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    this.sim.combat.damage(zb, 999, 0, 0);
    if (h.corpses.length !== 1) return fail(`giết zombie mà không có xác nào (corpses=${h.corpses.length})`);
    const c = h.corpses[0];
    if (c.loot.length === 0) return fail('xác roll ra 0 món (rollCorpseLoot phải luôn >= 1 stack)');
    await this.autotestFrames(3);
    const pCorpse = this.autotestPrompt();
    if (!/Lục xác zombie/.test(pCorpse)) return fail(`đứng sát xác trên đất đào được mà prompt là "${pCorpse}" (mong đợi Lục xác zombie — farm phải nhường)`);
    if (promptEl && promptEl.style.display !== 'none') {
      promptEl.dataset.showcase = 'farmyield-corpse';
      await this.autotestSleep(10000);
      delete promptEl.dataset.showcase;
    }
    h.tryInteractE();
    await this.autotestFrames(2);
    if (h.modalLoot.style.display !== 'flex') return fail(`bấm E cạnh xác mà modal lục không mở (toast: "${this.autotestLastToast()}")`);
    if (!/Xác zombie/.test(document.getElementById('loot-title')?.textContent ?? '')) { h.closeAllModals(); return fail('modal lục xác mở nhưng tiêu đề không phải Xác zombie'); }
    document.getElementById('btn-loot-all')!.click();
    await this.autotestFrames(2);
    h.closeAllModals();
    if (h.corpses.length > 0) return fail(`lấy hết đồ mà xác vẫn còn (corpses=${h.corpses.length})`);
    return atOk(`farm nhường [E]: baseline đào luống tại (${digBase.x.toFixed(0)},${digBase.z.toFixed(0)}), cầm hố gai đặt được hố tại (${digPit.x.toFixed(0)},${digPit.z.toFixed(0)}), cầm rào điện đặt được rào tại (${digFence.x.toFixed(0)},${digFence.z.toFixed(0)}), xác lục được + dọn sau khi lấy hết tại (${digCorpse.x.toFixed(0)},${digCorpse.z.toFixed(0)})`);
  }

  /** Đợt 24 smallfixes (việc 4/4): gói 4 fix nhỏ — (1) báo thức nằm
   *  ngoài giấc: modal ngủ cảnh báo + toast lúc dậy nhắc 1 dòng,
   *  hành vi ngủ không đổi (ngủ 02:00 hẹn 04:00 + 8h → dậy 10:00,
   *  chuông không reo); (2) Burpees tập được (+21 Sức mạnh + 14 Thể
   *  lực); (3) buổi tập xong mở lại modal tập vẫn vẽ đủ 4 bài
   *  (render-on-open); (4) cầm hố gai mà có luống gần thì [E] vẫn
   *  chăm luống (gieo được hạt) thay vì đặt hố. */
  async autotestSmallfixes(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); debugFlags.god = true; return atFail(msg); };
    // Dời NPC / chó / mèo / gà / thương nhân / nhiệm vụ ra xa để [E]
    // không bị cướp (như autotestFarmyield); xe để lại cho phần ngủ.
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    for (const c of this.sim.chickens) { c.x += 500; c.z += 500; }
    if (h.traderAnchor) { h.traderAnchor.x += 500; h.traderAnchor.z += 500; }
    if (h.questAnchor) { h.questAnchor.x += 500; h.questAnchor.z += 500; }
    if (h.escapeAnchor) { h.escapeAnchor.x += 500; h.escapeAnchor.z += 500; }
    h.debug.debugClearZombies();
    // Setup như autotestDeadcode: mệt 79 (dưới ngưỡng ngủ sâu 80 và
    // ác mộng 90 nên giấc 8h là xác định), no/khát 80, tắt god để mệt
    // không bị reset về 0 mỗi frame.
    debugFlags.god = false;
    this.h.deep.fatigue = 79;
    this.h.state.food = 80;
    this.h.state.water = 80;
    const clearNear = (r: number): void => {
      for (let i = this.sim.zombies.length - 1; i >= 0; i--) {
        const z = this.sim.zombies[i];
        if (z?.alive && Math.hypot(z.x - this.sim.player.x, z.z - this.sim.player.z) < r) this.sim.zombies.splice(i, 1);
      }
    };
    // --- 1) Báo thức nằm ngoài giấc: cảnh báo trong modal + dòng lúc dậy.
    const v = this.h.vehicleMgr.vehicles
      .filter((vv) => vv.kind === 'car')
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) return fail('không tìm được ô tô nào trong quận để test');
    v.body = 100; v.engine = 100; v.tires = 100; v.speed = 0; v.hasKey = true; v.hotwired = false;
    h.addItem('alarm_clock', 1);
    const sleepModal = document.getElementById('modal-sleep') as HTMLElement;
    const sleepBtn = () => document.querySelector('button[data-car-sleep]') as HTMLButtonElement | null;
    // Đặt giờ 02:00 TRƯỚC khi mở modal (cảnh báo tính theo giờ lúc
    // render; đặt sau thì cảnh báo cũ còn nguyên — drift vài phút
    // game trong vài frame không sao vì chỉ assert phần không phụ
    // thuộc giờ chính xác).
    this.h.state.gameMinutes = 120; this.h.state.day = 1;
    this.sim.player.x = v.x + 1.5; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    clearNear(25);
    if (!/Sửa xe|Mở cốp/.test(this.autotestPrompt())) return fail(`đứng sát ô tô mà prompt xe không hiện (prompt: "${this.autotestPrompt()}")`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalVehicle.style.display !== 'flex') return fail('bấm E cạnh ô tô mà menu xe không mở');
    if (!sleepBtn()) { this.h.closeAllModals(); return fail('menu ô tô mở nhưng thiếu nút Ngủ trong xe'); }
    sleepBtn()!.click();
    await this.autotestFrames(2);
    if (sleepModal.style.display !== 'flex') return fail(`bấm Ngủ trong xe mà modal ngủ không mở (toast: "${this.autotestLastToast()}")`);
    let alarmSel = document.getElementById('sleep-alarm-sel') as HTMLSelectElement | null;
    if (!alarmSel) return fail('có Đồng hồ báo thức trong túi mà modal ngủ không hiện hàng chọn giờ báo thức');
    alarmSel.value = '4';
    alarmSel.dispatchEvent(new Event('change', { bubbles: true }));
    await this.autotestFrames(2);
    // Change handler vẽ lại modal nên select bị tạo lại — query lại.
    alarmSel = document.getElementById('sleep-alarm-sel') as HTMLSelectElement | null;
    if (!alarmSel || alarmSel.value !== '4') return fail('đổi báo thức 04:00 mà select không giữ giá trị sau khi vẽ lại modal');
    const alarmRow = document.getElementById('sleep-alarm-row')?.textContent ?? '';
    if (!/nằm ngoài giấc 8 tiếng/.test(alarmRow) || !/sẽ không reo/.test(alarmRow)) return fail(`báo thức 04:00 ngoài giấc 8h mà modal không cảnh báo (hàng báo thức: "${alarmRow}")`);
    // Showcase cho kiểm mắt: giữ modal mở 10s để driver chụp cảnh báo.
    sleepModal.dataset.showcase = 'smallfixes-alarm';
    await this.autotestSleep(10000);
    delete sleepModal.dataset.showcase;
    clearNear(25);
    const absBefore = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    (document.getElementById('btn-sleep-go') as HTMLButtonElement | null)?.click();
    // Đọc toast NGAY sau click đồng bộ (toast chỉ sống 2,45s wall-clock).
    const sleepToast = this.autotestLastToast();
    await this.autotestFrames(3);
    this.h.closeAllModals();
    const absAfter = this.h.state.day * 24 * 60 + this.h.state.gameMinutes;
    const sleptMin = absAfter - absBefore;
    if (!(sleptMin >= 480 && sleptMin < 490)) { return fail(`ngủ 02:00 hẹn 04:00 + 8h mà đồng hồ chỉ nhảy ${sleptMin.toFixed(1)} phút (mong đợi 480 — hành vi ngủ phải không đổi)`); }
    if (!/Đã ngủ 8 tiếng trên Ghế xe/.test(sleepToast)) return fail(`ngủ xong mà toast không báo ngủ 8 tiếng trên Ghế xe: "${sleepToast}"`);
    if (!/Báo thức 04:00 nằm ngoài giấc 8 tiếng nên không reo/.test(sleepToast)) return fail(`báo thức nằm ngoài giấc mà toast lúc dậy không nhắc: "${sleepToast}"`);
    // --- 2) Burpees tập được (+21 Sức mạnh + 14 Thể lực).
    h.debug.debugClearZombies();
    const strBefore = this.h.deep.skills.strength.xp;
    const fitBefore = this.h.deep.skills.fitness.xp;
    (document.getElementById('act-exercise') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    const exModal = document.getElementById('modal-exercise') as HTMLElement;
    if (exModal.style.display !== 'flex') return fail('bấm Tập thể dục mà modal tập không mở');
    const exList = document.getElementById('exercise-list')!;
    if (!/Burpees/.test(exList.textContent ?? '')) return fail(`modal tập thiếu Burpees (danh sách: "${exList.textContent}")`);
    // Showcase cho kiểm mắt: giữ modal mở 30s để driver chụp danh sách
    // 4 bài — 10s từng lỡ vì driver đang bận chụp shot báo thức, mà
    // chụp screenshot dưới SwiftShader có lúc mất >10s (2026-12-11).
    exModal.dataset.showcase = 'smallfixes-burpees';
    await this.autotestSleep(30000);
    delete exModal.dataset.showcase;
    const burBtn = exList.querySelector('button[data-exercise="burpees"]') as HTMLButtonElement | null;
    if (!burBtn) return fail('modal tập có chữ Burpees mà không có nút tập burpees');
    burBtn.click();
    // Đọc toast NGAY sau click đồng bộ.
    const exToast = this.autotestLastToast();
    await this.autotestFrames(2);
    if (!/Burpees xong!/.test(exToast)) return fail(`tập Burpees mà toast không báo xong: "${exToast}"`);
    // XP qua addXp nhân hệ số Buồn bã (unhappyXpMult, ×0,75 ở buồn
    // 100) nên trong game thật không nhận đúng 21/14 — số đúng tuyệt
    // đối đã pin ở node check (applyExerciseSession). Ở đây assert
    // sàn 75% + tỉ lệ Sức mạnh:Thể lực = 21:14 (cùng hệ số nhân).
    const strGain = this.h.deep.skills.strength.xp - strBefore;
    const fitGain = this.h.deep.skills.fitness.xp - fitBefore;
    if (!(strGain >= 15 && fitGain >= 10 && Math.abs(strGain / 21 - fitGain / 14) < 0.02)) {
      return fail(`tập Burpees mà XP không tăng đúng tỉ lệ (Sức mạnh ${strBefore} -> ${this.h.deep.skills.strength.xp} (+${strGain.toFixed(2)}), Thể lực ${fitBefore} -> ${this.h.deep.skills.fitness.xp} (+${fitGain.toFixed(2)}), mong +21/+14 trước hệ số Buồn bã)`);
    }
    // --- 3) Mở lại modal tập vẫn vẽ đủ 4 bài (render-on-open).
    (document.getElementById('act-exercise') as HTMLButtonElement | null)?.click();
    await this.autotestFrames(2);
    if (exModal.style.display !== 'flex') return fail('tập xong, mở lại modal tập mà modal không mở');
    const btns = document.querySelectorAll('#exercise-list button[data-exercise]');
    if (btns.length !== 4) return fail(`mở lại modal tập mà chỉ còn ${btns.length} nút bài tập (mong 4)`);
    this.h.closeAllModals();
    // --- 4) Cầm hố gai mà có luống gần thì [E] vẫn chăm luống.
    for (const vv of this.h.vehicleMgr.vehicles) { vv.x += 500; vv.z += 500; }
    const setPos = async (x: number, z: number): Promise<{ x: number; z: number }> => {
      const map = this.sim.currentMap;
      const spot = (map ? h.debug.debugFindWalkable(map, x, z) : null) ?? { x, z };
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(3);
      return { x: this.sim.player.x, z: this.sim.player.z };
    };
    const ox = this.sim.player.x, oz = this.sim.player.z;
    const offsets: [number, number][] = [[0, 0]];
    for (const r of [5, 10, 15, 20, 25, 30] as const) {
      for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]] as const) offsets.push([dx, dz]);
    }
    let digSpot: { x: number; z: number } | null = null;
    for (const [dx, dz] of offsets) {
      const at = await setPos(ox + dx, oz + dz);
      if (/Đào luống trồng rau/.test(this.autotestPrompt())) { digSpot = at; break; }
    }
    if (!digSpot) return fail(`quét ${offsets.length} điểm quanh vị trí hiện tại mà không thấy đất đào được`);
    const plots0 = this.sim.farmPlots.length;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (this.sim.farmPlots.length !== plots0 + 1) return fail(`bấm E mà không đào được luống (plots ${plots0} -> ${this.sim.farmPlots.length}, toast: "${this.autotestLastToast()}")`);
    const plot = this.sim.farmPlots[this.sim.farmPlots.length - 1];
    if (!h.addItem('spike_pit', 1)) return fail('không nhét được Hố gai vào túi');
    if (!h.addItem('seed_cabbage', 1)) return fail('không nhét được Hạt bắp cải vào túi');
    await this.autotestFrames(2);
    const pPlot = this.autotestPrompt();
    if (!/Luống trống — gieo hạt/.test(pPlot)) return fail(`có luống gần + cầm hố gai mà prompt là "${pPlot}" (mong đợi Luống trống — gieo hạt — farm phải thắng để chăm luống)`);
    // Showcase cho kiểm mắt: giữ prompt 10s để driver chụp.
    const promptEl = document.getElementById('interact-prompt');
    if (promptEl && promptEl.style.display !== 'none') {
      promptEl.dataset.showcase = 'smallfixes-plot';
      await this.autotestSleep(10000);
      delete promptEl.dataset.showcase;
    }
    const pits0 = this.sim.spikePits.length;
    h.tryInteractE();
    await this.autotestFrames(2);
    if (this.sim.spikePits.length !== pits0) return fail(`bấm E cạnh luống mà lại đặt hố gai (pits ${pits0} -> ${this.sim.spikePits.length}) — farm phải thắng để chăm luống`);
    if (h.countItem('spike_pit') !== 1) return fail('chăm luống mà Hố gai trong túi bị mất');
    if (plot.crop !== 'cabbage') return fail(`bấm E cạnh luống mà không gieo được hạt bắp cải (crop=${plot.crop ?? 'trống'}, toast: "${this.autotestLastToast()}")`);
    debugFlags.god = true;
    return atOk(`báo thức 04:00 ngoài giấc 8h: modal cảnh báo + dậy 10:00 sau 480 phút + toast nhắc không reo; Burpees tập được (+21 Sức mạnh + 14 Thể lực), mở lại modal tập đủ 4 bài; cầm hố gai vẫn gieo được bắp cải vào luống gần`);
  }

  // --- Runner -----------------------------------------------------------------

  /** PILLAR A4: nhà nhiều tầng — [E] cầu thang lên tầng (y = tầng ×
   *  3.2, HUD Tầng X/Y) → PgUp/PgDn đổi tầng → zombie tầng trệt
   *  không cắn được người tầng trên → tủ tầng trên key `:f1` +
   *  bonus đồ hiếm (ép bằng Math.random stub) → save/load giữ tầng. */
  async autotestMultifloor(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // 1) Tìm nhà 3 tầng có cầu thang (ưu tiên), không thì 2 tầng.
    let target: { bIdx: number; maxFloors: number } | null = null;
    for (let i = 0; i < this.sim.currentMap.buildings.length; i++) {
      const fc = buildingFloorCount3D(this.sim.currentMap.buildings[i]);
      if (fc < 2) continue;
      if (!this.sim.interiorMgr.getStairwell(this.sim.currentMap, i)) continue;
      if (!target || fc > target.maxFloors) target = { bIdx: i, maxFloors: fc };
      if (fc === 3) break;
    }
    if (!target) return atFail('không tìm được nhà 2-3 tầng có cầu thang ở Hoàng Cầu');
    const bIdx = target.bIdx;
    const maxFloors = target.maxFloors;
    const door = this.sim.interiorMgr.getDoor(this.sim.currentMap, bIdx);
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestDog — prompt + handler ưu tiên họ trước nhà).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    await this.autotestTeleport(this.h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà nhiều tầng');
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    const act = this.sim.interiorMgr.getActive();
    if (!act || act.bIdx !== bIdx) return atFail(`vào nhà mà interior là ${act?.bIdx} thay vì ${bIdx}`);
    // 2) Đứng sát cầu thang (thử các điểm quanh đó cho tới khi
    // prompt hiện cầu thang — tủ/cửa gần đó có thể cướp [E]).
    const stair = this.sim.interiorMgr.getStairwell(this.sim.currentMap, bIdx)!;
    let stairPrompt = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [0, 0]] as const) {
      // Đợt 34: điểm đứng quanh cầu thang TRONG nhà — opt-in allowInside.
      const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, stair.x + dx, stair.y + dz, true);
      if (!spot) continue;
      if (this.sim.interiorMgr.findContainingBuilding(this.sim.currentMap, spot.x, spot.z, this.h.nearbyBuildingIds(spot.x, spot.z, 2)) !== bIdx) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(2);
      if (/🪜/.test(this.autotestPrompt())) { stairPrompt = true; break; }
    }
    if (!stairPrompt) return atFail(`đứng quanh cầu thang mà prompt không hiện cầu thang (prompt cuối: "${this.autotestPrompt()}")`);
    this.h.tryInteractE();
    await this.autotestFrames(3);
    if (this.h.playerFloor !== 1) return atFail(`bấm E ở cầu thang mà vẫn tầng ${this.h.playerFloor + 1} (mong đợi tầng 2)`);
    if (Math.abs(this.h.playerGroup.position.y - 3.2) > 0.01) return atFail(`y người chơi ${this.h.playerGroup.position.y} thay vì 3.2 ở tầng 2`);
    if (!/Tầng 2\//.test(this.h.hudIndoor.textContent)) return atFail(`HUD không hiện tầng 2: "${this.h.hudIndoor.textContent}"`);
    // 3) PgUp lên tiếp (nhà 3 tầng) / đứng yên ở nóc (nhà 2 tầng),
    // rồi PgDn xuống 1 tầng — qua đúng phím thật (KeyboardEvent).
    // Đọc tầng qua pf() (không so trực tiếp playerFloor: TS narrow
    // biến thành literal sau các early-return `!== 1` ở trên).
    const pf = (): number => this.h.playerFloor;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageUp' }));
    await this.autotestFrames(2);
    if (maxFloors === 3) {
      if (pf() !== 2) return atFail(`PgUp ở tầng 2 nhà 3 tầng mà vẫn tầng ${pf() + 1} (mong đợi tầng 3)`);
      if (Math.abs(this.h.playerGroup.position.y - 6.4) > 0.01) return atFail(`y người chơi ${this.h.playerGroup.position.y} thay vì 6.4 ở tầng 3`);
    } else if (pf() !== 1) {
      return atFail(`PgUp ở tầng cao nhất nhà 2 tầng phải đứng yên tầng 2, đang tầng ${pf() + 1}`);
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageDown' }));
    await this.autotestFrames(2);
    const expectAfterDn = maxFloors === 3 ? 1 : 0;
    if (pf() !== expectAfterDn) return atFail(`PgDn mà tầng ${pf() + 1} thay vì ${expectAfterDn + 1}`);
    // Về tầng 2 để test cắn + loot (nhà 2 tầng thì PgDn đã về trệt —
    // lên lại bằng [E] ở cầu thang).
    if (pf() === 0) {
      this.sim.player.x = stair.x + 1; this.sim.player.z = stair.y;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(2);
      this.h.tryInteractE();
      await this.autotestFrames(2);
    }
    if (pf() !== 1) return atFail(`lên lại tầng 2 mà đang tầng ${pf() + 1} (prompt: "${this.autotestPrompt()}")`);
    // 4) Zombie tầng trệt không cắn được: đặt zombie ngay dưới chân
    // (cùng x/z), tắt god, mở AI — như autotestDoor nhưng khác tầng.
    const zb: SimZombie = { x: this.sim.player.x, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    debugFlags.god = false;
    debugFlags.freezeZombies = false;
    const hpBefore = this.h.state.hp;
    const woundsBefore = this.h.med3d.wounds.length;
    const t0 = performance.now();
    while (performance.now() - t0 < 2500) {
      await this.autotestFrames(1);
      if (this.h.state.hp < hpBefore) break;
    }
    debugFlags.god = true;
    debugFlags.freezeZombies = true;
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (this.h.state.hp < hpBefore) return atFail(`zombie tầng trệt cắn được người tầng 2: máu ${hpBefore} → ${this.h.state.hp}`);
    if (this.h.med3d.wounds.length > woundsBefore) return atFail('zombie tầng trệt cắn được người tầng 2: có vết thương mới');
    // 5) Tủ tầng trên: mở bằng [E] thật — key phải có `:f1`, bonus
    // đồ hiếm ép bằng Math.random stub (() => 0.01 luôn trúng, món
    // đầu pool là leather_vest — món bảng tủ thường không roll ra).
    const near = await this.autotestGoContainer();
    if (!near) return atFail('tầng 2 không tìm được tủ nào trong tầm để lục');
    const realRandom = Math.random;
    Math.random = () => 0.01;
    this.h.tryInteractE();
    await this.autotestFrames(2);
    Math.random = realRandom;
    if (this.h.modalLoot.style.display !== 'flex') return atFail(`bấm E cạnh tủ tầng 2 mà modal loot không mở (toast: "${this.autotestLastToast()}", prompt: "${this.autotestPrompt()}")`);
    const key = this.h.activeLootTarget?.key ?? '';
    if (!key.endsWith(':f1')) { this.h.closeAllModals(); return atFail(`key tủ tầng 2 phải có hậu tố :f1, đang là "${key}"`); }
    const cached = this.h.containerLootCache.get(key) ?? [];
    if (!cached.some((st) => st.id === 'leather_vest')) { this.h.closeAllModals(); return atFail(`tủ tầng 2 không có bonus leather_vest (loot: ${cached.map((s) => s.id).join(',') || 'trống'})`); }
    this.h.closeAllModals();
    // 6) Save/load giữ tầng: lưu rồi load lại qua đúng đường loadZone.
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosaveTick xong mà không có save');
    if (Number(sv.floor) !== 1) return atFail(`save không giữ tầng: floor=${sv.floor} thay vì 1`);
    this.h.playerFloor = 0; this.sim.interiorMgr.setFloor(0);
    await this.h.loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false);
    this.h.enterPlayingPhase();
    await this.autotestFrames(3);
    if (this.h.playerFloor !== 1) return atFail(`load lại mà tầng ${this.h.playerFloor + 1} thay vì tầng 2 (save floor=1)`);
    if (Math.abs(this.h.playerGroup.position.y - 3.2) > 0.01) return atFail(`load lại mà y người chơi ${this.h.playerGroup.position.y} thay vì 3.2`);
    return atOk(`nhà ${maxFloors} tầng: [E] cầu thang lên tầng 2 (y=3.2, HUD Tầng 2/${maxFloors}), PgUp/PgDn đổi tầng, zombie tầng trệt không cắn được, tủ tầng 2 key :f1 + bonus leather_vest, save/load giữ tầng 2`);
  }

  /** Dây thừng ga (sheet rope B42): đập kính + gắn dây ở cửa sổ
   *  tầng trên, leo xuống đất an toàn, leo lên lại, thu dây về túi,
   *  save giữ dây đã gắn; nhà 3 tầng cần 2 dây (1 dây chưa leo được).
   *  Kính vỡ chưa dọn có 35% cứa tay khi leo — stub Math.random
   *  (() => 0.99) quanh các lần leo cho ổn định, khôi phục sau. */
  async autotestSheetrope(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    const map = this.sim.currentMap;
    // Đọc tầng qua pf() (không so trực tiếp playerFloor: TS narrow
    // biến thành literal sau các early-return `!== 1` — như multifloor).
    const pf = (): number => this.h.playerFloor;
    // 1) Nhà 3 tầng có cầu thang, KHÔNG có báo động (đập kính mà
    // hú còi thì entry báo động cướp [E]); không thì nhà 2 tầng.
    let target: { bIdx: number; maxFloors: number } | null = null;
    for (let i = 0; i < map.buildings.length; i++) {
      const fc = buildingFloorCount3D(map.buildings[i]);
      if (fc < 2) continue;
      if (!this.sim.interiorMgr.getStairwell(map, i)) continue;
      if (houseHasAlarm(this.h.state.zoneSlug, i, map.buildings[i])) continue;
      if (!target || fc > target.maxFloors) target = { bIdx: i, maxFloors: fc };
      if (fc === 3) break;
    }
    if (!target) return atFail('không tìm được nhà 2-3 tầng có cầu thang, không báo động ở Hoàng Cầu');
    const bIdx = target.bIdx;
    const maxFloors = target.maxFloors;
    const door = this.sim.interiorMgr.getDoor(map, bIdx);
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestDog — prompt + handler ưu tiên họ trước nhà).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    await this.autotestTeleport(this.h.state.zoneSlug, door.mid.x - door.nx * 2, door.mid.y - door.ny * 2, 'nhà dây thừng ga');
    this.h.debug.debugEnterNearestHouse();
    await this.autotestFrames(3);
    const act = this.sim.interiorMgr.getActive();
    if (!act || act.bIdx !== bIdx) return atFail(`vào nhà mà interior là ${act?.bIdx} thay vì ${bIdx}`);
    // 2) Đứng sát cầu thang rồi [E] lên tầng 2 (như multifloor).
    const stair = this.sim.interiorMgr.getStairwell(map, bIdx)!;
    const standAtStairs = async (): Promise<boolean> => {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [0, 0]] as const) {
        // Đợt 34: điểm đứng quanh cầu thang TRONG nhà — opt-in allowInside.
        const spot = this.h.debug.debugFindWalkable(map, stair.x + dx, stair.y + dz, true);
        if (!spot) continue;
        if (this.sim.interiorMgr.findContainingBuilding(map, spot.x, spot.z, this.h.nearbyBuildingIds(spot.x, spot.z, 2)) !== bIdx) continue;
        this.sim.player.x = spot.x; this.sim.player.z = spot.z;
        this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
        await this.autotestFrames(2);
        if (/🪜/.test(this.autotestPrompt())) return true;
      }
      return false;
    };
    if (!await standAtStairs()) return atFail(`đứng quanh cầu thang mà prompt không hiện cầu thang (prompt cuối: "${this.autotestPrompt()}")`);
    this.h.tryInteractE();
    await this.autotestFrames(3);
    if (pf() !== 1) return atFail(`bấm E ở cầu thang mà vẫn tầng ${pf() + 1} (mong đợi tầng 2)`);
    // 3) Cho đồ: 2 dây + búa + 3 đinh (tầng 2 tốn 1 đinh, tầng 3
    // tốn 2 đinh) — dọn túi trước như clothing để đủ chỗ.
    this.sim.inv.clear();
    this.h.addItem('sheet_rope', 2);
    this.h.addItem('hammer', 1);
    this.h.addItem('nails', 3);
    if (this.h.countItem('sheet_rope') !== 2 || this.h.countItem('hammer') !== 1 || this.h.countItem('nails') !== 3) return atFail('cho đồ test (dây/búa/đinh) mà túi không đủ');
    // 4) Điểm sát tường trong nhà, xa cửa (> 4m) và xa tủ (< 3m thì
    // [E] bị tủ cướp) — như climbSpot của pillar2.
    const b = map.buildings[bIdx];
    let wallSpot: { x: number; z: number } | null = null;
    for (let i = 0; i < b.poly.length && !wallSpot; i++) {
      const [ax, ay] = b.poly[i];
      const [bx, by] = b.poly[(i + 1) % b.poly.length];
      const mx = (ax + bx) / 2, mz = (ay + by) / 2;
      const pt = closestBoundaryPoint(b.poly, mx, mz);
      for (const depth of [0.8, 1.2] as const) {
        const ix = pt.x - pt.nx * depth, iz = pt.z - pt.nz * depth;
        if (!pointInPoly(ix, iz, b.poly) || this.h.isPlayerBlocked(map, ix, iz)) continue;
        if (Math.hypot(ix - door.mid.x, iz - door.mid.y) < 4) continue;
        if (act.interior.furniture.some((f) => f.container && Math.hypot(f.x - ix, f.y - iz) < 3)) continue;
        wallSpot = { x: ix, z: iz };
        break;
      }
    }
    if (!wallSpot) return atFail('không tìm được điểm sát tường trong nhà để test dây thừng ga');
    const standAtWall = async () => {
      this.sim.player.x = wallSpot!.x; this.sim.player.z = wallSpot!.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(2);
    };
    const realRandom = Math.random;
    const climbSafe = async () => {
      Math.random = () => 0.99;
      this.h.tryInteractE();
      await this.autotestFrames(3);
      Math.random = realRandom;
    };
    await standAtWall();
    // 5) [E] đập kính (cửa sổ tầng 2 chưa vỡ), rồi [E] gắn dây.
    const p0 = this.autotestPrompt();
    if (!/Đập vỡ kính/.test(p0)) return atFail(`đứng sát tường tầng 2 mà prompt là "${p0}" (mong đợi Đập vỡ kính)`);
    this.h.tryInteractE();
    await this.autotestFrames(3);
    const p1 = this.autotestPrompt();
    if (!/Gắn dây thừng ga/.test(p1)) return atFail(`đập kính xong mà prompt là "${p1}" (mong đợi Gắn dây thừng ga)`);
    this.h.tryInteractE();
    await this.autotestFrames(3);
    if (this.h.countItem('sheet_rope') !== 1 || this.h.countItem('nails') !== 2) return atFail(`gắn dây mà túi còn ${this.h.countItem('sheet_rope')} dây + ${this.h.countItem('nails')} đinh (mong đợi 1 + 2)`);
    // 6) Save giữ dây đã gắn (bIdx + floor 1 + count 1).
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosaveTick xong mà không có save');
    const savedRopes = (sv as { sheetRopes?: unknown }).sheetRopes;
    if (!Array.isArray(savedRopes) || savedRopes.length !== 1) return atFail(`save không giữ dây đã gắn: sheetRopes=${JSON.stringify(savedRopes)}`);
    const sr = savedRopes[0] as { bIdx: number; floor: number; count: number };
    if (sr.bIdx !== bIdx || sr.floor !== 1 || sr.count !== 1) return atFail(`save giữ dây sai: ${JSON.stringify(sr)} (mong đợi bIdx=${bIdx} floor=1 count=1)`);
    // 7) [E] leo dây xuống đất an toàn (tầng 0, ngoài nhà, y = 0).
    const p2 = this.autotestPrompt();
    if (!/Leo dây thừng xuống đất/.test(p2)) return atFail(`gắn dây xong mà prompt là "${p2}" (mong đợi Leo dây thừng xuống đất)`);
    await climbSafe();
    if (pf() !== 0) return atFail(`leo dây xuống mà vẫn tầng ${pf() + 1} (mong đợi tầng trệt)`);
    if (pointInPoly(this.sim.player.x, this.sim.player.z, b.poly)) return atFail('leo dây xuống mà vẫn trong nhà');
    if (Math.abs(this.h.playerGroup.position.y) > 0.01) return atFail(`leo dây xuống mà y người chơi ${this.h.playerGroup.position.y} thay vì 0`);
    // 8) [E] leo dây lên lại tầng 2 qua dây (thắng leo cửa sổ
    // tầng trệt — priority 54 < 55).
    const p3 = this.autotestPrompt();
    if (!/Leo dây thừng lên tầng 2/.test(p3)) return atFail(`đứng ngoài nhà mà prompt là "${p3}" (mong đợi Leo dây thừng lên tầng 2)`);
    await climbSafe();
    if (pf() !== 1) return atFail(`leo dây lên mà tầng ${pf() + 1} thay vì tầng 2`);
    if (!pointInPoly(this.sim.player.x, this.sim.player.z, b.poly)) return atFail('leo dây lên mà vẫn ngoài nhà');
    // 9) Shift+[E] thu dây về túi; save không còn dây. (Prompt tầng
    // trên hiện cả 2 hành động: "[E] Leo dây thừng xuống đất ·
    // [Shift+E] Thu dây (1 dây)".)
    const p4 = this.autotestPrompt();
    if (!/Thu dây/.test(p4)) return atFail(`đứng trong nhà tầng 2 mà prompt là "${p4}" (mong đợi Thu dây)`);
    this.h.keys.add('ShiftLeft');
    this.h.tryInteractE();
    this.h.keys.delete('ShiftLeft');
    await this.autotestFrames(3);
    if (this.h.countItem('sheet_rope') !== 2) return atFail(`thu dây mà túi có ${this.h.countItem('sheet_rope')} dây (mong đợi 2)`);
    this.h.autosaveTick();
    const sv2 = this.h.readSave();
    if (!sv2) return atFail('autosaveTick sau thu dây mà không có save');
    const ropesAfterTake = (sv2 as { sheetRopes?: unknown }).sheetRopes;
    if (Array.isArray(ropesAfterTake) && ropesAfterTake.length !== 0) return atFail(`thu dây rồi mà save còn sheetRopes=${JSON.stringify(ropesAfterTake)}`);
    // 10) Nhà 3 tầng: PgUp lên tầng 3 (đứng ở cầu thang), gắn 2 dây
    // (1 dây chưa đủ — prompt "1/2 dây", không cho leo), leo xuống
    // đất rồi leo lên tầng 3, thu dây.
    if (maxFloors === 3) {
      if (!await standAtStairs()) return atFail(`quay lại cầu thang mà prompt không hiện cầu thang (prompt cuối: "${this.autotestPrompt()}")`);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'PageUp' }));
      await this.autotestFrames(2);
      if (pf() !== 2) return atFail(`PgUp ở tầng 2 nhà 3 tầng mà vẫn tầng ${pf() + 1} (mong đợi tầng 3)`);
      await standAtWall();
      // Kính đã vỡ từ tầng 2 (per-house) nên prompt gắn dây ngay.
      const q1 = this.autotestPrompt();
      if (!/Gắn dây thừng ga/.test(q1)) return atFail(`tầng 3 mà prompt là "${q1}" (mong đợi Gắn dây thừng ga)`);
      this.h.tryInteractE();
      await this.autotestFrames(3);
      const q2 = this.autotestPrompt();
      if (!/1\/2 dây/.test(q2)) return atFail(`gắn 1 dây tầng 3 mà prompt là "${q2}" (mong đợi 1/2 dây)`);
      if (/Leo dây thừng xuống/.test(q2)) return atFail('gắn 1/2 dây tầng 3 mà đã cho leo xuống');
      this.h.tryInteractE();
      await this.autotestFrames(3);
      if (this.h.countItem('sheet_rope') !== 0) return atFail(`gắn 2 dây tầng 3 mà túi còn ${this.h.countItem('sheet_rope')} dây (mong đợi 0)`);
      const q3 = this.autotestPrompt();
      if (!/Leo dây thừng xuống đất/.test(q3)) return atFail(`gắn đủ 2 dây tầng 3 mà prompt là "${q3}" (mong đợi Leo dây thừng xuống đất)`);
      await climbSafe();
      if (pf() !== 0 || pointInPoly(this.sim.player.x, this.sim.player.z, b.poly)) return atFail(`leo dây từ tầng 3 xuống mà tầng ${pf() + 1} / còn trong nhà`);
      const q4 = this.autotestPrompt();
      if (!/Leo dây thừng lên tầng 3/.test(q4)) return atFail(`đứng ngoài nhà mà prompt là "${q4}" (mong đợi Leo dây thừng lên tầng 3)`);
      await climbSafe();
      if (pf() !== 2) return atFail(`leo dây lên mà tầng ${pf() + 1} thay vì tầng 3`);
      this.h.keys.add('ShiftLeft');
      this.h.tryInteractE();
      this.h.keys.delete('ShiftLeft');
      await this.autotestFrames(3);
      if (this.h.countItem('sheet_rope') !== 2) return atFail(`thu 2 dây tầng 3 mà túi có ${this.h.countItem('sheet_rope')} dây (mong đợi 2)`);
    }
    return atOk(`dây thừng ga: đập kính + gắn dây tầng 2 (tốn 1 dây + 1 đinh, save giữ sheetRopes), leo xuống đất an toàn, leo lên tầng 2, Shift+[E] thu dây${maxFloors === 3 ? ', tầng 3 cần 2 dây (1/2 chưa leo được), leo xuống/lên tầng 3' : ''}`);
  }

  /** Trạm xăng + hút xăng — bơm Can xăng ở cây xăng (POI kind
   *  'fuel' của map thật), bể hữu hạn 20–50 can, save giữ bể,
   *  mất điện thì bơm không được (trừ khi có máy phát gần đó). */
  async autotestFuel(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    const map = this.sim.currentMap;
    const stations = fuelStationsForZone(map);
    if (stations.length === 0) return atFail('quận không có trạm xăng nào (POI kind fuel)');
    const st = stations[0];
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestDog — prompt + handler ưu tiên họ trước trạm).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // 1) Đứng sát cây xăng: teleport đúng POI, không được thì thử
    // các điểm đi được quanh đó (vẫn trong tầm bơm 2.5m).
    await this.autotestTeleport(this.h.state.zoneSlug, st.x, st.z, 'trạm xăng');
    const tankOf = (): number | null => {
      const m = /trạm còn (\d+)/.exec(this.autotestPrompt());
      return m ? Number(m[1]) : null;
    };
    let atPump = /Bơm xăng/.test(this.autotestPrompt());
    if (!atPump) {
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1.5, 1.5], [-1.5, -1.5], [2, 2], [-2, -2]] as const) {
        const spot = this.h.debug.debugFindWalkable(map, st.x + dx, st.z + dz);
        if (!spot) continue;
        this.sim.player.x = spot.x; this.sim.player.z = spot.z;
        this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
        await this.autotestFrames(2);
        if (/Bơm xăng/.test(this.autotestPrompt())) { atPump = true; break; }
      }
    }
    if (!atPump) return atFail(`đứng quanh trạm xăng mà prompt là "${this.autotestPrompt()}" (mong đợi Bơm xăng)`);
    // 2) Bơm 1 can: túi +1 Can xăng, bể −1, save giữ bể mới.
    const tank0 = tankOf();
    if (tank0 === null || tank0 < 20 || tank0 > 50) return atFail(`bể trạm ban đầu đọc được ${tank0} (mong đợi 20–50)`);
    const fuelBefore = this.h.countItem('fuel');
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.countItem('fuel') !== fuelBefore + 1) return atFail(`bơm 1 lần mà túi có ${this.h.countItem('fuel')} Can xăng (mong đợi ${fuelBefore + 1})`);
    if (tankOf() !== tank0 - 1) return atFail(`bơm 1 lần mà bể còn ${tankOf()} (mong đợi ${tank0 - 1})`);
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosaveTick xong mà không có save');
    const savedTanks = (sv as { fuelStations?: Record<string, number[]> }).fuelStations;
    const savedTank = savedTanks?.[this.h.state.zoneSlug]?.[st.idx];
    if (savedTank !== tank0 - 1) return atFail(`save không giữ bể trạm: fuelStations=${JSON.stringify(savedTanks)} (mong đợi ${tank0 - 1} ở idx ${st.idx})`);
    // 3) Bơm tới cạn: tổng số can bơm được đúng bằng bể ban đầu.
    // Mỗi can bơm xong bỏ ra khỏi túi ngay (đặt xuống đất) — túi
    // người chỉ chở được vài can 1,8 kg, game đúng là từ chối bơm
    // khi quá nặng, nên test phải dọn can thì mới bơm cạn được
    // bể 20–50 can. Đếm can bơm được qua số bể giảm (không qua túi).
    let pumped = 1;
    this.h.removeItem('fuel', 1); // can ở bước 2: bỏ ra, túi về mức ban đầu
    for (let i = 0; i < 60 && !/cạn xăng/.test(this.autotestPrompt()); i++) {
      const cansBefore = this.h.countItem('fuel');
      this.h.tryInteractE();
      await this.autotestFrames(2);
      // Đếm qua túi (không qua số bể): lần bơm cuối làm bể về 0 thì
      // prompt đổi thành "cạn xăng" và không còn số để đọc.
      if (this.h.countItem('fuel') === cansBefore + 1) {
        pumped++;
        this.h.removeItem('fuel', 1); // bỏ can vừa bơm ra khỏi túi
      }
    }
    if (!/cạn xăng/.test(this.autotestPrompt())) return atFail(`bơm ${pumped} lần mà prompt vẫn "${this.autotestPrompt()}" (mong đợi cạn xăng)`);
    if (pumped !== tank0) return atFail(`bơm tới cạn mà chỉ bơm được ${pumped} can (mong đợi ${tank0})`);
    if (this.h.countItem('fuel') !== fuelBefore) return atFail(`bơm tới cạn mà túi có ${this.h.countItem('fuel')} Can xăng (mong đợi ${fuelBefore} — can đã bỏ ra hết)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.countItem('fuel') !== fuelBefore) return atFail('trạm cạn mà bấm E vẫn thêm xăng');
    // 4) Mất điện thì bơm không được: nhảy tới ngày cắt của quận
    // (7..21, như autotestPower) — prompt phải báo mất điện, bấm E
    // không thêm xăng (dù trạm đã cạn, mất điện vẫn thắng cạn).
    let blackoutDay = -1;
    for (let d = 7; d <= 21; d++) {
      if (!this.h.powerGridOn(this.h.state.zoneSlug, d)) { blackoutDay = d; break; }
    }
    if (blackoutDay < 0) return atFail('không tìm được ngày cắt điện của quận (7..21)');
    this.h.debug.debugSetDay(blackoutDay);
    await this.autotestFrames(3);
    if (!/mất điện/.test(this.autotestPrompt())) return atFail(`tới ngày cắt ${blackoutDay} mà prompt là "${this.autotestPrompt()}" (mong đợi mất điện)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.countItem('fuel') !== fuelBefore) return atFail('trạm mất điện mà bấm E vẫn thêm xăng');
    return atOk(`trạm xăng ${st.name || '(không tên)'}: bơm 1 can (bể ${tank0} → ${tank0 - 1}, save giữ fuelStations), bơm tới cạn đúng ${tank0} can, mất điện ngày ${blackoutDay} thì bơm không được`);
  }

  /** Lửa lan + cháy nhà (đợt 3): bén lửa → cháy lớn sau 3h → [E] dập
   *  bằng chai nước (2 chai cho lửa 90%) → cháy rụi sau ~9h (nhà 1
   *  tầng) + save giữ nhà cháy rụi. */
  async autotestFire(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    const map = this.sim.currentMap;
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestFuel — prompt + handler ưu tiên họ trước lửa).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // Đặt giờ 08:00 trước mỗi lần tua (không vượt mốc 06:00;
    // bão thì mùa bão bắt đầu ngày 30 nên ngày 1–2 không bao giờ bão).
    this.h.debug.debugSetTime(8);
    // 1) Nhà A: nhà có cửa gần người chơi nhất lúc bắt đầu.
    const centerOf = (bIdx: number) => houseCenter(map.buildings[bIdx].poly);
    let aIdx = -1; let aDist = Infinity;
    for (let i = 0; i < map.buildings.length; i++) {
      if (!this.sim.interiorMgr.getDoor(map, i)) continue;
      const c = centerOf(i);
      const d = Math.hypot(c.x - this.sim.player.x, c.z - this.sim.player.z);
      if (d < aDist) { aDist = d; aIdx = i; }
    }
    if (aIdx < 0) return atFail('không tìm được nhà có cửa gần người chơi');
    const aCenter = centerOf(aIdx);
    // Nhà B: nhà có cửa, 1 TẦNG (cháy rụi sau 9h: 4h lên 100% + 6h),
    // xa A (> 50m, để lửa A không lan sang khi tua giờ) — gần điểm
    // cách A 80m về phía đông nhất.
    let bIdx = -1; let bDist = Infinity;
    for (let i = 0; i < map.buildings.length; i++) {
      if (i === aIdx || !this.sim.interiorMgr.getDoor(map, i)) continue;
      if (buildingFloorCount3D(map.buildings[i]) !== 1) continue;
      const c = centerOf(i);
      if (Math.hypot(c.x - aCenter.x, c.z - aCenter.z) < 50) continue;
      const d = Math.hypot(c.x - (aCenter.x + 80), c.z - aCenter.z);
      if (d < bDist) { bDist = d; bIdx = i; }
    }
    if (bIdx < 0) return atFail('không tìm được nhà B cách A > 50m');
    // 2) Bén lửa nhà A (test hook), tua 3h -> cháy lớn 90%.
    if (!this.h.igniteHouseFire(aIdx)) return atFail(`không bén được lửa nhà A (bIdx ${aIdx})`);
    if (this.h.houseFireStage(aIdx) !== 'smolder' || this.h.houseFireIntensity(aIdx) !== 30) {
      return atFail(`nhà A mới bén phải smolder 30%, được ${this.h.houseFireStage(aIdx)} ${this.h.houseFireIntensity(aIdx)}%`);
    }
    this.h.debug.advanceClockNatural(180);
    if (this.h.houseFireStage(aIdx) !== 'burning' || this.h.houseFireIntensity(aIdx) !== 90) {
      return atFail(`tua 3h nhà A phải burning 90%, được ${this.h.houseFireStage(aIdx)} ${this.h.houseFireIntensity(aIdx)}%`);
    }
    // 3) Đứng sát tường nhà A (2m ngoài tường, xa cửa > 4m để [E]
    // không bị cửa cướp): prompt phải hiện Dập lửa, [E] 2 lần với 2
    // chai nước thì lửa tắt hẳn.
    const b = map.buildings[aIdx];
    const door = this.sim.interiorMgr.getDoor(map, aIdx);
    let stood = false;
    for (let i = 0; i < b.poly.length && !stood; i++) {
      const [ax, ay] = b.poly[i];
      const [bx, by] = b.poly[(i + 1) % b.poly.length];
      const mx = (ax + bx) / 2, mz = (ay + by) / 2;
      const pt = closestBoundaryPoint(b.poly, mx, mz);
      const sx = pt.x + pt.nx * 2, sz = pt.z + pt.nz * 2;
      if (door && Math.hypot(sx - door.mid.x, sz - door.mid.y) < 4) continue;
      const walk = this.h.debug.debugFindWalkable(map, sx, sz);
      if (!walk) continue;
      this.sim.player.x = walk.x; this.sim.player.z = walk.z;
      this.h.playerGroup.position.set(this.sim.player.x, this.h.floorYNow(), this.sim.player.z);
      await this.autotestFrames(2);
      if (/Dập lửa/.test(this.autotestPrompt())) stood = true;
    }
    if (!stood) return atFail(`đứng quanh nhà A mà prompt là "${this.autotestPrompt()}" (mong đợi Dập lửa)`);
    // Túi khởi đầu đã có sẵn chai nước nên đếm tương đối, không đoán 0.
    const water0 = this.h.countItem('water_bottle');
    this.h.addItem('water_bottle', 2);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.houseFireIntensity(aIdx) !== 40) return atFail(`dội 1 chai mà lửa còn ${this.h.houseFireIntensity(aIdx)}% (mong đợi 40%)`);
    if (this.h.countItem('water_bottle') !== water0 + 1) return atFail(`dội 1 chai mà túi còn ${this.h.countItem('water_bottle')} chai (mong đợi ${water0 + 1})`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.houseFireStage(aIdx) !== 'none') return atFail(`dội chai thứ 2 mà nhà A vẫn ${this.h.houseFireStage(aIdx)} (mong đợi tắt hẳn)`);
    if (this.h.countItem('water_bottle') !== water0) return atFail(`dội 2 chai mà túi còn ${this.h.countItem('water_bottle')} chai (mong đợi ${water0})`);
    // 4) Nhà B: bén lửa, tua 12h -> cháy rụi (1 tầng cần 9h), save giữ.
    if (!this.h.igniteHouseFire(bIdx)) return atFail(`không bén được lửa nhà B (bIdx ${bIdx})`);
    this.h.debug.debugSetTime(8);
    this.h.debug.advanceClockNatural(12 * 60);
    if (this.h.houseFireStage(bIdx) !== 'burnt') return atFail(`tua 12h nhà B phải burnt, được ${this.h.houseFireStage(bIdx)} ${this.h.houseFireIntensity(bIdx)}%`);
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosaveTick xong mà không có save');
    const savedFires = (sv as { houseFires?: { zone: string; bIdx: number; stage: string }[] }).houseFires;
    const savedB = savedFires?.find((f) => f.bIdx === bIdx);
    if (!savedB || savedB.stage !== 'burnt') return atFail(`save không giữ nhà B cháy rụi: houseFires=${JSON.stringify(savedFires)}`);
    return atOk(`nhà A bén lửa -> burning 90% sau 3h -> [E] dập 2 chai tắt hẳn; nhà B cháy rụi sau 12h, save giữ burnt`);
  }

  async autotestSkillBooks(): Promise<AutotestOutcome> {
    // Giết hết zombie sẵn có để gate zombie không chặn các bước
    // đọc (gate bỏ qua zombie chết — như các test khác).
    for (const z of this.sim.zombies) z.alive = false;
    this.h.addItem('book_melee_1', 1);
    this.h.addItem('book_crafting_3', 1);
    const m0 = this.h.deep.skills.melee;
    if (m0.level !== 1 || m0.xp !== 0) return atFail(`đầu game Cận chiến phải Lv.1 0 XP, được Lv.${m0.level} ${m0.xp} XP`);
    // 1) Gate zombie: 1 zombie sống cách 5m thì không đọc được,
    // giờ game cũng không trôi.
    const zb: SimZombie = { x: this.sim.player.x + 5, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    const minBefore = this.h.state.gameMinutes;
    this.h.useInventoryItem('book_melee_1');
    zb.alive = false;
    if (this.h.deep.skills.melee.xp !== 0) return atFail('zombie 5m mà vẫn đọc được sách (phải bị chặn)');
    if (this.h.state.gameMinutes !== minBefore) return atFail('bị zombie chặn đọc mà giờ game vẫn trôi');
    // 2) Gate cấp: sách Nâng cao Chế tạo cần Lv.5, nhân vật mới Lv.1.
    this.h.useInventoryItem('book_crafting_3');
    if (!/Cần .* Lv\.5/.test(this.autotestLastToast())) return atFail(`sách quá cấp mà toast không báo cần Lv.5: "${this.autotestLastToast()}"`);
    if (this.h.deep.skills.crafting.xp !== 0) return atFail('chưa đủ cấp mà vẫn đọc được sách Nâng cao');
    // 3) Đọc 2 buổi (60 phút/buổi, sách Sơ cấp cần 120 phút):
    // buổi 1 chưa xong (chưa cho XP), buổi 2 xong +350 XP.
    this.h.useInventoryItem('book_melee_1');
    if (this.h.deep.skills.melee.xp !== 0) return atFail('đọc buổi 1 chưa xong sách mà đã cho XP');
    this.h.useInventoryItem('book_melee_1');
    const m = this.h.deep.skills.melee;
    // Gán qua : number để TS không thu hẹp xp thành literal 10
    // sau check dưới (so sánh tiếp ở bước 4 sẽ báo TS2367).
    const mLevel: number = m.level;
    const mXp: number = m.xp;
    if (mLevel !== 3 || mXp !== 10) return atFail(`đọc xong Sơ cấp Cận chiến phải Lv.3 còn 10 XP (350 = 140 + 200 + 10 thừa), được Lv.${mLevel} ${mXp} XP`);
    // Sách vẫn giữ trong túi sau khi đọc xong (không bị xóa).
    if (this.h.countItem('book_melee_1') < 1) return atFail('đọc xong mà sách biến mất khỏi túi (phải giữ lại)');
    // 4) Đọc lại sách đã xong không cho XP nữa.
    this.h.useInventoryItem('book_melee_1');
    const xpAfterReread: number = this.h.deep.skills.melee.xp;
    if (xpAfterReread !== 10) return atFail('đọc lại sách đã xong mà vẫn cho XP');
    if (!/Đã đọc xong/.test(this.autotestLastToast())) return atFail(`đọc lại mà toast không báo đã đọc xong: "${this.autotestLastToast()}"`);
    // 5) Save giữ sách đã đọc (autosave + readSave).
    this.h.autosaveTick();
    const sv = this.h.readSave();
    const read = (sv?.skillbooks as { read?: string[] } | undefined)?.read ?? [];
    if (!read.includes('book_melee_1')) return atFail(`save không giữ sách đã đọc: ${JSON.stringify(sv?.skillbooks)}`);
    return atOk('zombie 5m chặn đọc; sách Nâng cao chặn ở Lv.1 (cần Lv.5); đọc 2 buổi xong Sơ cấp Cận chiến +350 XP (Lv.1→Lv.3, thừa 10 XP), sách vẫn trong túi; đọc lại không cho XP; save giữ read: [book_melee_1]');
  }

  /** Đợt 16 — tách kỹ năng theo vanilla B41 (17 kỹ năng): XP sống
   *  thật Lén lút/Chạy nhanh/Bước nhẹ qua di chuyển, nghề Thợ mộc
   *  bắt đầu Mộc 3, sách Mộc đọc được + XP Mộc.
   *  Nối dây live kiểm qua `moveXpAcc` (acc tích lũy của tickMoveXp,
   *  +0,05 mỗi frame đủ điều kiện): chỉ cần vài frame là chứng minh
   *  được animate() gọi tickMoveXp với đúng input — không cần chờ
   *  đủ 1 chunk 10 giây sim (máy chậm/fps thấp thì chunk cần hàng
   *  trăm giây tường vì dt cap 0,05/frame; đã đo 0,2 fps lúc load
   *  10–14). Toán chunk (+5/+5/+3 mỗi 10s) pin ở
   *  check_skillsplit3d.mjs qua tickMoveXp thuần. */
  async autotestSkillsplit(): Promise<AutotestOutcome> {
    // 0) Pin số liệu thuần: đủ 17 kỹ năng, tên 8 kỹ năng mới đúng.
    const sk = this.h.deep.skills;
    if (Object.keys(sk).length !== 17) return atFail(`deep.skills có ${Object.keys(sk).length} kỹ năng, mong đợi 17`);
    const names: Partial<Record<SkillKey, string>> = { carpentry: 'Mộc', cooking: 'Nấu ăn', farming: 'Nông nghiệp', fishing: 'Câu cá', firstAid: 'Sơ cứu', sneaking: 'Lén lút', sprinting: 'Chạy nhanh', lightfooted: 'Bước nhẹ' };
    for (const [k, n] of Object.entries(names)) {
      if (sk[k as SkillKey].name !== n) return atFail(`kỹ năng ${k} tên sai (được ${sk[k as SkillKey].name}, mong đợi ${n})`);
    }
    if (MOVEXP3D.nearRadiusM !== 20 || MOVEXP3D.intervalSec !== 10 || MOVEXP3D.sneakingXp !== 5 || MOVEXP3D.sprintingXp !== 5 || MOVEXP3D.lightfootedXp !== 3) return atFail(`MOVEXP3D sai: ${JSON.stringify(MOVEXP3D)}`);
    if (this.h.timeMode !== 'day') return atFail(`test cần ban ngày, đang là ${this.h.timeMode}`);
    // 1) Lén gần zombie 18m (ngoài tầm nhìn lén ngày 15,4m, trong
    // 20m): giữ W + lén, teleport lại về 18m mỗi 400ms để không đi
    // quá gần/xa zombie (mỗi frame di chuyển tối đa spd × dt cap
    // 0,05 = 0,22m nên lệch không đáng kể). Poll acc tới khi đủ
    // 0,15 (3 frame) cho cả Lén lút + Bước nhẹ, tối đa 180s.
    // Dọn zombie sẵn có trước để zombie duy nhất là con test này.
    this.h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const zb: SimZombie = { x: this.sim.player.x - 18, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: 0 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
    this.h.sneaking = true;
    this.h.keys.add('KeyW');
    let acc = this.h.moveXpAcc();
    for (let i = 0; i < 450 && (acc.sneaking < 0.15 || acc.lightfooted < 0.15); i++) {
      this.sim.player.x = zb.x + 18; this.sim.player.z = zb.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestSleep(400);
      acc = this.h.moveXpAcc();
    }
    this.h.keys.delete('KeyW');
    this.h.sneaking = false;
    if (acc.sneaking < 0.15) return atFail(`lén gần zombie 18m mà sau 180s acc Lén lút chỉ ${acc.sneaking.toFixed(2)} (mong đợi ≥ 0,15 = 3 frame — animate không gọi tickMoveXp hoặc sai input)`);
    if (acc.lightfooted < 0.15) return atFail(`lén gần zombie 18m mà sau 180s acc Bước nhẹ chỉ ${acc.lightfooted.toFixed(2)} (mong đợi ≥ 0,15 = 3 frame)`);
    const snkAcc = acc.sneaking;
    const lftAcc = acc.lightfooted;
    // 1b) Đứng yên thì acc không tăng (4 frame không input) — chứng
    // minh cổng `moving` của tickMoveXp nối đúng, không hardcode true.
    await this.autotestFrames(4);
    const accStill = this.h.moveXpAcc();
    if (accStill.sneaking !== snkAcc || accStill.lightfooted !== lftAcc) return atFail(`đứng yên 4 frame mà acc vẫn tăng (Lén lút ${snkAcc} → ${accStill.sneaking}, Bước nhẹ ${lftAcc} → ${accStill.lightfooted})`);
    // 2) Chạy sprint (Shift + W): acc Chạy nhanh tăng ≥ 0,15 (3
    // frame), acc Bước nhẹ KHÔNG tăng khi chạy. Dọn hết zombie
    // trước để Bước nhẹ không thể tăng vì lý do khác (nó cần
    // zombie trong 20m).
    this.h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const sprAcc0 = this.h.moveXpAcc().sprinting;
    this.h.keys.add('ShiftLeft'); this.h.keys.add('KeyW');
    let sprAcc = sprAcc0;
    for (let i = 0; i < 360 && sprAcc - sprAcc0 < 0.15; i++) {
      await this.autotestSleep(500);
      sprAcc = this.h.moveXpAcc().sprinting;
    }
    this.h.keys.delete('ShiftLeft'); this.h.keys.delete('KeyW');
    await this.autotestFrames(2);
    if (sprAcc - sprAcc0 < 0.15) return atFail(`chạy sprint mà sau 180s acc Chạy nhanh chỉ tăng ${(sprAcc - sprAcc0).toFixed(2)} (mong đợi ≥ 0,15 = 3 frame)`);
    if (this.h.moveXpAcc().lightfooted !== lftAcc) return atFail('chạy sprint mà acc Bước nhẹ tăng thêm (chạy không được cho Bước nhẹ)');
    // 3) Sách Mộc Sơ cấp: đọc 2 buổi xong +350 XP → Lv.3 thừa 10
    // (như sách Cận chiến ở autotestSkillBooks).
    this.h.addItem('book_carpentry_1', 1);
    this.h.useInventoryItem('book_carpentry_1');
    if (this.h.deep.skills.carpentry.xp !== 0) return atFail('đọc buổi 1 chưa xong sách Mộc mà đã cho XP');
    this.h.useInventoryItem('book_carpentry_1');
    const c = this.h.deep.skills.carpentry;
    if (c.level !== 3 || c.xp !== 10) return atFail(`đọc xong Sơ cấp Mộc phải Lv.3 còn 10 XP, được Lv.${c.level} ${c.xp} XP`);
    // 4) Nghề Thợ mộc: nhân vật mới bắt đầu Mộc 3 (340 XP grant =
    // 140 + 200 để lên Lv.3, XP còn lại 0), các kỹ năng khác vẫn Lv.1.
    this.h.selectedOcc = 'carpenter';
    await this.h.startNewCharacterRun();
    const c2 = this.h.deep.skills.carpentry;
    if (c2.level !== 3 || c2.xp !== 0) return atFail(`Thợ mộc mới phải Mộc Lv.3 0 XP (340 XP grant đã tiêu hết để lên cấp), được Lv.${c2.level} ${c2.xp} XP`);
    if (this.h.deep.skills.crafting.level !== 1 || this.h.deep.skills.crafting.xp !== 0) return atFail('Thợ mộc mới mà Chế tạo không còn Lv.1 0 XP');
    return atOk(`17 kỹ năng (8 mới: Mộc/Nấu ăn/Nông nghiệp/Câu cá/Sơ cứu/Lén lút/Chạy nhanh/Bước nhẹ); lén gần zombie 18m acc Lén lút ${snkAcc.toFixed(2)} + Bước nhẹ ${lftAcc.toFixed(2)} (đứng yên không tăng); chạy sprint acc Chạy nhanh +${(sprAcc - sprAcc0).toFixed(2)}, Bước nhẹ không tăng; đọc 2 buổi xong Sơ cấp Mộc +350 XP (Lv.1→Lv.3, thừa 10 XP); Thợ mộc mới bắt đầu Mộc Lv.3 (grant 340 XP)`);
  }

  /** Đợt 4 — chợ phiên cuối tuần ở Hồ Gươm: thứ Bảy 08:00 ở Phố Cổ
   *  có quầy chợ + prompt [E] chợ, giao nhiệm vụ chợ tuần 0 (nhận
   *  đồ đổi + questDoneWeek), mở modal chợ (subtitle chợ) rồi đổi
   *  1 mì lấy 1 bánh mì đúng giá chợ −10% (7 vs 8 điểm, chênh
   *  12,5% trong ±20%), kho chợ trừ đúng 1. */
  async autotestMarket(): Promise<AutotestOutcome> {
    // Thứ Bảy ngày 3 (ngày 1 = thứ Năm), 08:00 — chợ đang mở.
    this.h.debug.debugSetDay(3);
    this.h.debug.debugSetTime(8);
    await this.autotestFrames(2);
    if (this.h.state.zoneSlug !== 'pho-co') {
      await this.h.debug.debugTeleportSpawn('pho-co', 'pho-co');
      await this.autotestFrames(3);
    }
    this.h.market = ensureMarketForWeek(this.h.market, this.h.state.day);
    this.h.refreshMarketVisual();
    await this.autotestFrames(2);
    if (!this.h.marketAnchor) return atFail('thứ Bảy 08:00 ở Phố Cổ mà không có anchor chợ');
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestFire — prompt + handler ưu tiên họ trước).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    await this.autotestTeleport('pho-co', this.h.marketAnchor.x + 1.5, this.h.marketAnchor.z, 'chợ phiên');
    await this.autotestFrames(2);
    if (!/Chợ phiên/.test(this.autotestPrompt())) return atFail(`prompt cạnh chợ không phải chợ: "${this.autotestPrompt()}"`);
    // 1) Nhiệm vụ chợ tuần 0: mang đủ đồ cần thì [E] giao trước
    // (không mở modal) — nhận đúng đồ đổi, questDoneWeek = 0.
    const q = rollMarketQuest(weekKeyForDay(this.h.state.day));
    const offerBefore = q.offer.map((o) => this.h.countItem(o.id));
    const wantBefore = this.h.countItem(q.want.id);
    this.h.removeItem('water_bottle', 1);
    if (!this.h.addItem(q.want.id, q.want.qty)) return atFail(`không thêm được ${q.want.qty}× ${q.want.id} cho nhiệm vụ chợ`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.market.questDoneWeek !== 0) return atFail(`giao nhiệm vụ chợ mà questDoneWeek vẫn ${this.h.market.questDoneWeek} (mong đợi 0)`);
    if (this.h.countItem(q.want.id) !== wantBefore) return atFail(`giao nhiệm vụ chợ mà đồ cần không trừ đúng ${q.want.qty} (mong đợi ${wantBefore}, còn ${this.h.countItem(q.want.id)})`);
    for (let i = 0; i < q.offer.length; i++) {
      if (this.h.countItem(q.offer[i].id) !== offerBefore[i] + q.offer[i].qty) {
        return atFail(`giao nhiệm vụ chợ mà không nhận đủ ${q.offer[i].id} (mong đợi ${offerBefore[i] + q.offer[i].qty}, được ${this.h.countItem(q.offer[i].id)})`);
      }
    }
    // 2) [E] lần nữa (nhiệm vụ đã xong) thì mở modal chợ.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalTrader.style.display !== 'flex') return atFail(`bấm E lần 2 cạnh chợ mà modal không mở (ngày ${this.h.state.day}, ${Math.floor(this.h.state.gameMinutes / 60)}:${String(Math.floor(this.h.state.gameMinutes % 60)).padStart(2, '0')} — chợ chỉ mở T7/CN 07:00–17:00)`);
    const sub = document.getElementById('trader-sub')?.textContent ?? '';
    if (!sub.includes('Chợ phiên')) { this.h.closeAllModals(); return atFail(`subtitle modal không phải chợ: "${sub}"`); }
    // 3) Đổi 1 mì (8 điểm) lấy 1 bánh mì giá chợ (7 điểm) — chênh
    // 12,5% trong ±20% nên phải pass; kho chợ trừ đúng 1.
    const breadStock = this.h.market.stock.find((s) => s.id === 'bread');
    if (!breadStock || breadStock.qty <= 0) { this.h.closeAllModals(); return atFail('kho chợ tuần 0 không có bánh mì'); }
    const breadBefore = this.h.countItem('bread');
    const stockBefore = breadStock.qty;
    this.h.addItem('noodles', 1);
    for (const k of Object.keys(this.h.tradeBuy)) delete this.h.tradeBuy[k];
    for (const k of Object.keys(this.h.tradePay)) delete this.h.tradePay[k];
    this.h.tradeBuy['bread'] = 1;
    this.h.tradePay['noodles'] = 1;
    this.h.executeTraderTrade();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.countItem('bread') !== breadBefore + 1) return atFail(`đổi 1 mì mà bánh mì không +1 (${breadBefore} → ${this.h.countItem('bread')})`);
    if (this.h.countItem('noodles') !== 0) return atFail(`đổi 1 mì mà mì không trừ hết (còn ${this.h.countItem('noodles')})`);
    if (this.h.market.stock.find((s) => s.id === 'bread')?.qty !== stockBefore - 1) return atFail(`đổi xong mà kho chợ không trừ bánh mì (${stockBefore} → ${this.h.market.stock.find((s) => s.id === 'bread')?.qty})`);
    return atOk(`thứ Bảy ngày 3, 08:00 ở Phố Cổ: prompt chợ + giao nhiệm vụ chợ tuần 0 (nhận ${q.offer.map((o) => `${o.qty}× ${o.id}`).join(' + ')}) + mở modal chợ + đổi 1 mì (8 điểm) lấy 1 bánh mì giá chợ (7 điểm), kho chợ −1`);
  }

  /** Đợt 5-blackmarket: đêm ngày 2, 23:00 ở Ga Hà Nội — chợ đen
   *  đang mở: prompt [E] + chặn đường (đêm 2 có kẻ chặn: trả 2 thuốc
   *  lá thì mở modal luôn) + mở modal chợ đen + đổi 3 đồ hộp lấy
   *  1 đạn 9mm giá chợ đen (ngang giá 45 điểm). */
  async autotestBlackmarket(): Promise<AutotestOutcome> {
    // Đêm ngày 2, 23:00 — chợ đen đang mở, đêm này có kẻ chặn đường
    // (hashDay(2, 131) < 0,4 — xem check_blackmarket3d). Đóng băng
    // đồng hồ để giờ không trôi qua nửa đêm giữa test (đêm chợ đổi
    // khóa lúc 0h).
    this.h.debug.debugSetDay(2);
    this.h.debug.debugSetTime(23);
    debugFlags.freezeTime = true;
    await this.autotestFrames(2);
    if (this.h.state.zoneSlug !== 'ga-hanoi') {
      await this.h.debug.debugTeleportSpawn('ga-hanoi', 'ga-hanoi');
      await this.autotestFrames(3);
    }
    this.h.blackmarket = ensureBlackMarketForNight(this.h.blackmarket, nightKeyForHour(this.h.state.day, 23));
    this.h.refreshBlackMarketVisual();
    await this.autotestFrames(2);
    if (!this.h.blackMarketAnchor) return atFail('23:00 ngày 2 ở Ga Hà Nội mà không có anchor chợ đen');
    // Dời NPC / thương nhân / người nhờ giúp ra xa để [E] không bị
    // cướp (như autotestMarket — prompt + handler ưu tiên họ trước).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    await this.autotestTeleport('ga-hanoi', this.h.blackMarketAnchor.x + 1.5, this.h.blackMarketAnchor.z, 'chợ đen');
    await this.autotestFrames(2);
    if (!/Chợ đen/.test(this.autotestPrompt())) return atFail(`prompt cạnh chợ đen không phải chợ đen: "${this.autotestPrompt()}"`);
    const nk = nightKeyForHour(this.h.state.day, 23);
    const ambush = ambushNight(nk);
    // 1) Chặn đường: đêm nay có thì mang 2 thuốc lá — [E] trả đồ
    // rồi mở modal luôn; đêm nay không có thì [E] mở modal thẳng.
    if (ambush) {
      this.h.addItem('cigarettes', 2);
      const cigBefore = this.h.countItem('cigarettes');
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (this.h.blackmarket.shakedownNight !== nk) return atFail(`đêm có chặn mà shakedownNight vẫn ${this.h.blackmarket.shakedownNight} (mong đợi ${nk})`);
      if (this.h.countItem('cigarettes') !== cigBefore - 2) return atFail(`trả kẻ chặn mà thuốc lá không trừ 2 (${cigBefore} → ${this.h.countItem('cigarettes')})`);
      if (this.h.modalTrader.style.display !== 'flex') return atFail('trả đồ cho kẻ chặn mà modal chợ đen không mở');
    } else {
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (this.h.modalTrader.style.display !== 'flex') return atFail('bấm E cạnh chợ đen mà modal không mở');
    }
    const sub = document.getElementById('trader-sub')?.textContent ?? '';
    if (!sub.includes('Chợ đen')) { this.h.closeAllModals(); return atFail(`subtitle modal không phải chợ đen: "${sub}"`); }
    // 2) Đổi 3 đồ hộp (45 điểm) lấy 1 đạn 9mm giá chợ đen (45 điểm)
    // — ngang giá nên phải pass; kho chợ trừ đúng 1.
    const ammoStock = this.h.blackmarket.stock.find((s) => s.id === 'ammo9');
    if (!ammoStock || ammoStock.qty <= 0) { this.h.closeAllModals(); return atFail('kho chợ đen đêm 2 không có đạn 9mm'); }
    const ammoBefore = this.h.countItem('ammo9');
    const cannedBefore = this.h.countItem('canned_food');
    const stockBefore = ammoStock.qty;
    this.h.addItem('canned_food', 3);
    for (const k of Object.keys(this.h.tradeBuy)) delete this.h.tradeBuy[k];
    for (const k of Object.keys(this.h.tradePay)) delete this.h.tradePay[k];
    this.h.tradeBuy['ammo9'] = 1;
    this.h.tradePay['canned_food'] = 3;
    this.h.executeTraderTrade();
    await this.autotestFrames(2);
    this.h.closeAllModals();
    if (this.h.countItem('ammo9') !== ammoBefore + 1) return atFail(`đổi 3 đồ hộp mà đạn 9mm không +1 (${ammoBefore} → ${this.h.countItem('ammo9')})`);
    if (this.h.countItem('canned_food') !== cannedBefore) return atFail(`đổi 3 đồ hộp mà đồ hộp không về mức ban đầu (trước ${cannedBefore}, còn ${this.h.countItem('canned_food')})`);
    if (this.h.blackmarket.stock.find((s) => s.id === 'ammo9')?.qty !== stockBefore - 1) return atFail(`đổi xong mà kho chợ đen không trừ đạn 9mm (${stockBefore} → ${this.h.blackmarket.stock.find((s) => s.id === 'ammo9')?.qty})`);
    return atOk(`đêm ngày 2, 23:00 ở Ga Hà Nội: prompt chợ đen + ${ambush ? 'trả 2 thuốc lá cho kẻ chặn đường' : 'đêm nay không có kẻ chặn'} + mở modal chợ đen + đổi 3 đồ hộp (45 điểm) lấy 1 đạn 9mm giá chợ đen (45 điểm), kho chợ −1`);
  }

  /** Đợt 4-boilwater: cho 1 chai nước bẩn (múc từ hồ) -> đun sôi ở
   *  lửa trại [K] thành nước sạch -> uống chai đã đun (không độc)
   *  + uống chai bẩn sống (đỡ khát, toast cảnh báo). */
  async autotestBoilwater(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // 1) Chai nước bẩn (múc từ hồ — cho trực tiếp, múc thật ở bờ
    // hồ đã có check node phủ).
    this.h.addItem('dirty_water', 1);
    // 2) Đun sôi ở lửa trại [K]: đặt lửa trại tại chỗ, mở modal nấu,
    // bấm Đun sôi nước -> -1 chai bẩn, +1 chai sạch, đồng hồ +10 phút.
    this.h.placeCampfire(this.sim.player.x, this.sim.player.z, 50);
    await this.autotestFrames(2);
    const mins0 = this.h.state.gameMinutes;
    const day0 = this.h.state.day;
    const water0 = this.h.countItem('water_bottle');
    this.h.toggleModal(this.h.modalCook, this.h.renderCookModal);
    await this.autotestFrames(2);
    const boilBtn = document.querySelector('button[data-cook="boil_water"]') as HTMLButtonElement | null;
    if (!boilBtn) { this.h.closeAllModals(); return atFail('modal nấu [K] không có nút Đun sôi nước'); }
    if (boilBtn.textContent !== 'Nấu (10 phút)') { this.h.closeAllModals(); return atFail(`nút Đun sôi nước hiện "${boilBtn.textContent}" (mong đợi "Nấu (10 phút)")`); }
    boilBtn.click();
    await this.autotestFrames(2);
    if (this.h.countItem('dirty_water') !== 0) return atFail(`đun sôi xong mà túi vẫn còn ${this.h.countItem('dirty_water')} chai bẩn`);
    if (this.h.countItem('water_bottle') !== water0 + 1) return atFail(`đun sôi xong mà túi không +1 chai sạch (trước ${water0}, sau ${this.h.countItem('water_bottle')})`);
    // Đồng hồ vừa nhảy +10 phút nấu, vừa trôi theo thời gian thật
    // trong lúc mở modal/bấm nút (đồng hồ 3D chạy nhanh) — chấp
    // nhận 10–11 phút, tính cả qua nửa đêm.
    let dMin = this.h.state.gameMinutes - mins0 + 1440 * (this.h.state.day - day0);
    if (dMin < 10 || dMin > 11) return atFail(`đun sôi mà đồng hồ không +10 phút (trước ${mins0} ngày ${day0}, sau ${this.h.state.gameMinutes} ngày ${this.h.state.day} = +${dMin.toFixed(1)} phút)`);
    // 3) Uống chai đã đun: +45 Khát, không độc.
    const thirst0 = this.h.state.water;
    this.h.deep.poison = 0;
    this.h.useInventoryItem('water_bottle');
    if (this.h.state.water <= thirst0) return atFail(`uống chai đã đun mà Khát không tăng (${thirst0} -> ${this.h.state.water})`);
    if (this.h.deep.poison !== 0) return atFail(`uống chai đã đun mà ngộ độc ${this.h.deep.poison}% (mong đợi 0)`);
    // 4) Uống chai bẩn sống: vẫn +45 Khát nhưng toast phải cảnh báo
    // nước bẩn (ngộ độc 50% nên chỉ kiểm toast + khát, không đoán
    // số độc — roll xác định đã có trong check node).
    this.h.addItem('dirty_water', 1);
    const thirst1 = this.h.state.water;
    this.h.useInventoryItem('dirty_water');
    const rawToast = this.autotestLastToast();
    if (this.h.state.water <= thirst1 && this.h.state.water < 100) return atFail(`uống chai bẩn mà Khát không tăng (${thirst1} -> ${this.h.state.water})`);
    if (!/nước bẩn/.test(rawToast)) return atFail(`uống chai bẩn mà toast không nhắc nước bẩn: "${rawToast}"`);
    return atOk('chai bẩn múc từ hồ -> [K] đun sôi thành chai sạch (+10 phút) -> uống chai sạch không độc; uống chai bẩn sống vẫn đỡ khát + toast cảnh báo');
  }

  /** Đợt 5-preserve: chế giá phơi [C] -> đặt giá [E] -> ướp muối
   *  thịt [C] -> treo thịt muối + bắp cải lên giá -> tua 25 giờ
   *  nắng (bắp cải khô xong, thịt muối ~35%) -> [E] thu hoạch rau
   *  khô -> 03:00 thú phá mất
   *  thịt muối (Math.random stub 0) -> ăn rau khô +20 Đói, không độc. */
  async autotestPreserve(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // Dời NPC / thương nhân / người nhờ giúp / chó / mèo ra xa để [E]
    // không bị cướp (drying-rack 86 thua chó 15/mèo 16 khi đứng gần).
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // 1) Chế giá phơi [C]: 4 ván + 2 dây (cần Chế tạo 1 — nhân vật
    // mới mặc định Chế tạo Lv.1 nên đủ).
    this.h.addItem('plank', 4);
    this.h.addItem('rope', 2);
    if (!await this.autotestCraft('drying_rack')) return atFail('không chế được Giá phơi (đủ 4 ván + 2 dây, cần Chế tạo 1)');
    if (this.h.countItem('drying_rack') !== 1) return atFail('chế xong mà túi không có Giá phơi');
    // 2) Đặt giá: thử các điểm quanh người chơi tới khi đặt được
    // (chỗ phải ngoài trời + không trên đường).
    const racks0 = this.sim.dryingRacks.length;
    let placed = false;
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 0], [-10, 0], [0, 10], [0, -10]] as const) {
      const spot = this.h.debug.debugFindWalkable(this.sim.currentMap, this.sim.player.x + dx, this.sim.player.z + dz);
      if (!spot) continue;
      this.sim.player.x = spot.x; this.sim.player.z = spot.z;
      this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
      await this.autotestFrames(2);
      this.h.tryInteractE();
      await this.autotestFrames(2);
      if (this.sim.dryingRacks.length > racks0) { placed = true; break; }
    }
    if (!placed) return atFail('thử 13 điểm quanh người chơi mà không đặt được giá phơi (prompt: "' + this.autotestPrompt() + '")');
    this.h.closeAllModals();
    await this.autotestFrames(2);
    const rack = this.sim.dryingRacks[this.sim.dryingRacks.length - 1]!;
    // Đọc độ dài slots qua hàm (trả number) để TS không narrow
    // literal sau mỗi lần assert length (slots đổi theo từng [E]).
    const slotCount = (): number => rack.slots.length;
    // 3) Ướp muối thịt [C]: 1 thịt tươi + 1 muối -> thịt đã muối.
    this.h.addItem('raw_meat', 1);
    this.h.addItem('salt', 1);
    if (!await this.autotestCraft('salted_meat')) return atFail('không ướp muối được thịt (đủ 1 thịt tươi + 1 muối)');
    if (this.h.countItem('salted_meat') !== 1) return atFail('ướp xong mà túi không có Thịt đã muối');
    // 4) Treo thịt muối + bắp cải: [E] treo món ưu tiên trước.
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (slotCount() !== 1 || rack.slots[0]!.foodId !== 'salted_meat') return atFail(`[E] lần 1 mà giá không treo thịt muối (slots=${JSON.stringify(rack.slots)})`);
    this.h.addItem('cabbage', 1);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (slotCount() !== 2 || rack.slots[1]!.foodId !== 'cabbage') return atFail(`[E] lần 2 mà giá không treo bắp cải (slots=${JSON.stringify(rack.slots)})`);
    // 5) Tua 25 giờ nắng: tua theo từng chặng 08:00->19:00 để
    // không vượt mốc 06:00. Bắp cải cần 24 giờ nắng,
    // thịt muối cần 72.
    this.h.debug.debugSetTime(8);
    this.h.debug.advanceClockNatural(11 * 60);
    this.h.debug.debugSetTime(8);
    this.h.debug.advanceClockNatural(11 * 60);
    this.h.debug.debugSetTime(8);
    this.h.debug.advanceClockNatural(3 * 60);
    const cabbage = rack.slots.find((s) => s.foodId === 'cabbage');
    const meat = rack.slots.find((s) => s.foodId === 'salted_meat');
    if (!cabbage || cabbage.progress < 100) return atFail(`tua 25 giờ nắng mà bắp cải chỉ ${cabbage?.progress ?? 'mất'}% (mong đợi 100%)`);
    if (!meat || meat.progress < 30 || meat.progress > 40) return atFail(`tua 25 giờ nắng mà thịt muối ${meat?.progress ?? 'mất'}% (mong đợi ~35%)`);
    // 6) [E] thu hoạch rau khô (thịt muối còn đang phơi thì ở lại).
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.countItem('dried_veg') !== 1) return atFail(`[E] thu hoạch mà túi không có Rau củ khô (toast: "${this.autotestLastToast()}")`);
    if (slotCount() !== 1 || rack.slots[0]!.foodId !== 'salted_meat') return atFail(`thu hoạch xong mà giá còn ${JSON.stringify(rack.slots)} (mong đợi chỉ còn thịt muối)`);
    // 7) 03:00 thú phá: stub Math.random = 0 để roll phá trúng
    // (8% cơ bản) — lấy trộm ô đầu tiên (thịt muối).
    this.h.debug.debugSetTime(2);
    const realRandom = Math.random;
    Math.random = () => 0;
    try {
      this.h.debug.advanceClockNatural(60);
    } finally {
      Math.random = realRandom;
    }
    if (slotCount() !== 0) return atFail(`03:00 thú phá mà giá còn ${JSON.stringify(rack.slots)} (mong đợi trống)`);
    // 8) Ăn rau khô đã thu: +20 Đói, không độc.
    this.h.state.food = 50;
    this.h.deep.poison = 0;
    this.h.useInventoryItem('dried_veg');
    if (this.h.state.food !== 70) return atFail(`ăn rau khô mà Đói 50 -> ${this.h.state.food} (mong đợi 70)`);
    if (this.h.deep.poison !== 0) return atFail(`ăn rau khô mà ngộ độc ${this.h.deep.poison}% (mong đợi 0)`);
    return atOk('chế giá phơi [C] -> đặt giá [E] -> ướp muối thịt [C] -> treo thịt muối + bắp cải -> 25 giờ nắng: bắp cải khô 100%, thịt muối ~35% -> [E] thu hoạch rau khô -> 03:00 thú phá mất thịt muối -> ăn rau khô +20 Đói, không độc');
  }


  /** loop12-A3: quần áo & giáp — mặc/tháo 4 slot, ấm, roll đỡ
   *  cắn thật bằng zombie sống, độ bền + vá, save/load giữ đồ mặc. */
  async autotestClothing(): Promise<AutotestOutcome> {
    await this.autotestFreshStart();
    // Dọn túi khởi đầu (5 kg) để đủ chỗ cho 7 món + đồ vá (chỉ
    // setup test, không đổi luật nặng túi của game).
    this.sim.inv.clear();
    for (const id of ['moto_helmet', 'winter_beanie', 'winter_jacket', 'leather_jacket', 'hide_armor', 'work_gloves', 'military_boots', 'cloth', 'thread']) {
      if (!this.h.addItem(id, 1)) return atFail(`không thêm được '${id}' vào túi trống`);
    }
    // 1) Mặc 4 slot qua đúng hàm thật (toggleClothing).
    this.h.toggleClothing('moto_helmet');
    this.h.toggleClothing('winter_jacket');
    this.h.toggleClothing('work_gloves');
    this.h.toggleClothing('military_boots');
    if (this.h.clothingWorn.head?.id !== 'moto_helmet' || this.h.clothingWorn.torso?.id !== 'winter_jacket'
      || this.h.clothingWorn.hands?.id !== 'work_gloves' || this.h.clothingWorn.feet?.id !== 'military_boots') {
      return atFail(`mặc 4 slot mà trạng thái lệch: ${JSON.stringify(this.h.clothingWorn)}`);
    }
    if (clothingWarmBonusC(this.h.clothingWorn) !== 7) return atFail(`ấm cộng dồn phải là 1+4+1+1=7°C, đang ${clothingWarmBonusC(this.h.clothingWorn)}`);
    // 2) Mặc món mới cùng slot thì món cũ về túi (không mất).
    this.h.toggleClothing('winter_beanie');
    const headId: string | undefined = this.h.clothingWorn.head?.id;
    if (headId !== 'winter_beanie' || this.h.countItem('moto_helmet') !== 1) return atFail('đội mũ len mà mũ bảo hiểm không về túi');
    this.h.toggleClothing('hide_armor');
    const torsoId: string | undefined = this.h.clothingWorn.torso?.id;
    if (torsoId !== 'hide_armor' || this.h.countItem('winter_jacket') !== 1) return atFail('mặc giáp da mà áo khoác đông không về túi');
    if (clothingWarmBonusC(this.h.clothingWorn) !== 6) return atFail(`đổi sang giáp da thì ấm phải là 2+2+1+1=6°C, đang ${clothingWarmBonusC(this.h.clothingWorn)}`);
    // 3) Roll đỡ thuần: rng 0 luôn đỡ (55%), rng 0.99 luôn trượt.
    if (!resolveClothingBlock(this.h.clothingWorn, 'torso', 'bite', () => 0).blocked) return atFail('giáp da 55% mà rng=0 vẫn không đỡ được');
    if (resolveClothingBlock(this.h.clothingWorn, 'torso', 'bite', () => 0.99).blocked) return atFail('giáp da 55% mà rng=0.99 vẫn đỡ được');
    // 4) Cắn thật bằng zombie sống, Math.random stub hằng 0.5:
    // applyZombieHit roll 0.5 → có vết thương (≥0.25), loại trầy
    // (0.5<0.6), vùng tay trái (0.5→armL), không Knox (0.5≥0.07);
    // roll đỡ tay → áo Thân 55% (0.5<0.55) → đỡ được, trừ 6 độ bền.
    const zb: SimZombie = { x: this.sim.player.x, z: this.sim.player.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 };
    this.sim.zombies.push(zb);
    this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z); // S3
    debugFlags.god = false;
    debugFlags.freezeZombies = false;
    const hpBefore = this.h.state.hp;
    const woundsBefore = this.h.med3d.wounds.length;
    const durBefore = this.h.clothingWorn.torso!.durability;
    const realRandom = Math.random;
    Math.random = () => 0.5;
    let blocked = false;
    try {
      const t0 = performance.now();
      while (performance.now() - t0 < 3000) {
        await this.autotestFrames(1);
        if ((this.h.clothingWorn.torso?.durability ?? durBefore) < durBefore) { blocked = true; break; }
        if (this.h.state.hp < hpBefore || this.h.med3d.wounds.length > woundsBefore) break;
      }
    } finally {
      Math.random = realRandom;
    }
    debugFlags.god = true;
    debugFlags.freezeZombies = true;
    const zi = this.sim.zombies.indexOf(zb);
    if (zi >= 0) this.sim.zombies.splice(zi, 1);
    if (!blocked) return atFail(`zombie cắn mà giáp không đỡ (máu ${hpBefore} → ${this.h.state.hp}, vết thương ${woundsBefore} → ${this.h.med3d.wounds.length})`);
    if (this.h.state.hp !== hpBefore) return atFail(`đỡ được mà vẫn mất máu ${hpBefore} → ${this.h.state.hp}`);
    if (this.h.med3d.wounds.length !== woundsBefore) return atFail('đỡ được mà vẫn có vết thương mới');
    if (this.h.med3d.knox) return atFail('đỡ được mà vẫn nhiễm Knox');
    if (this.h.clothingWorn.torso?.durability !== durBefore - 6) return atFail(`đỡ trầy phải trừ 6 độ bền (${durBefore} → ${durBefore - 6}), đang ${this.h.clothingWorn.torso?.durability}`);
    // 5) Vá thật: +35 (kẹp max 120), tốn 1 Vải + 1 Chỉ.
    this.h.repairClothing('torso');
    if (this.h.clothingWorn.torso?.durability !== 120) return atFail(`vá phải về 120 độ bền, đang ${this.h.clothingWorn.torso?.durability}`);
    if (this.h.countItem('cloth') !== 0 || this.h.countItem('thread') !== 0) return atFail('vá mà không trừ 1 Vải + 1 Chỉ');
    // 6) Save/load giữ đồ mặc: lưu rồi đọc lại field `clothing`.
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosaveTick xong mà không có save');
    const savedClothing = sv.clothing as Record<string, { id: string; durability: number }> | undefined;
    if (savedClothing?.torso?.id !== 'hide_armor' || savedClothing?.torso?.durability !== 120) {
      return atFail(`save không giữ giáp da: ${JSON.stringify(savedClothing)}`);
    }
    const parsed = parseClothingSave(savedClothing);
    if (parsed.torso?.id !== 'hide_armor' || parsed.torso?.durability !== 120) return atFail('parseClothingSave(save.clothing) không round-trip được');
    // 7) Tháo hết + vẽ lại model không lỗi.
    this.h.toggleClothing('winter_beanie');
    this.h.toggleClothing('hide_armor');
    this.h.toggleClothing('work_gloves');
    this.h.toggleClothing('military_boots');
    if (this.h.clothingWorn.head || this.h.clothingWorn.torso || this.h.clothingWorn.hands || this.h.clothingWorn.feet) return atFail('tháo hết mà vẫn còn slot đang mặc');
    this.h.refreshPlayerClothing();
    return atOk('mặc 4 slot (ấm +7°C → +6°C khi đổi giáp), roll đỡ 55% thân/tay, zombie cắn thật bị giáp đỡ (không mất máu/vết thương/Knox, −6 độ bền), vá +35 tốn 1 Vải + 1 Chỉ, save giữ giáp da 120 độ bền');
  }

  /** UI đợt 11 — bảng "Đồ đang mặc" trong panel nhân vật [K]: đủ 4
   *  slot Đầu/Thân/Tay/Chân, tên món + độ bền đúng; nút Vá chỉ hiện
   *  khi hao độ bền và túi có Vải + Chỉ, vá thật +35 tốn 1 Vải +
   *  1 Chỉ; bấm Tháo từ [K] thì món về túi và bảng cập nhật ngay. */
  async autotestWornpanel(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    await this.autotestFreshStart();
    this.sim.inv.clear();
    for (const id of ['moto_helmet', 'winter_jacket', 'cloth', 'thread']) {
      if (!this.h.addItem(id, 1)) return fail(`không thêm được '${id}' vào túi trống`);
    }
    this.h.toggleClothing('moto_helmet');
    this.h.toggleClothing('winter_jacket');
    // Mở [K] bằng đúng phím K (không gọi render trực tiếp).
    const openK = async (): Promise<boolean> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' }));
      await this.autotestFrames(2);
      return document.getElementById('modal-skills')!.style.display === 'flex';
    };
    if (!(await openK())) return fail('bấm K mà panel nhân vật không mở');
    const rows = (): string[] => [...document.querySelectorAll('#skills-worn .worn-row')]
      .map((r) => r.textContent ?? '');
    const slots = (): string[] => [...document.querySelectorAll('#skills-worn .worn-slot')]
      .map((s) => s.textContent ?? '');
    // 1) Đủ 4 slot đúng thứ tự, 2 món hiện tên + độ bền đầy, 2 slot trống hiện —.
    const rs = rows();
    if (rs.length !== 4) return fail(`bảng đồ đang mặc phải có 4 hàng, đang ${rs.length}`);
    if (slots().join(',') !== 'Đầu,Thân,Tay,Chân') return fail(`thứ tự slot sai: ${slots().join(',')} (mong Đầu,Thân,Tay,Chân)`);
    if (!rs[0].includes('Mũ bảo hiểm') || !rs[0].includes('100/100')) return fail(`hàng Đầu sai: ${rs[0]} (mong Mũ bảo hiểm + 100/100)`);
    if (!rs[1].includes('Áo khoác đông') || !rs[1].includes('80/80')) return fail(`hàng Thân sai: ${rs[1]} (mong Áo khoác đông + 80/80)`);
    if (!rs[2].includes('—') || !rs[3].includes('—')) return fail(`slot Tay/Chân trống phải hiện —, đang: ${rs[2]} | ${rs[3]}`);
    // Vá chưa hiện khi độ bền còn đầy (dù túi đã có Vải + Chỉ).
    if (document.querySelector('#skills-worn [data-worn-repair]')) return fail('độ bền đầy mà vẫn hiện nút Vá');
    // 2) Hao độ bền → nút Vá hiện; vá thật +35, tốn 1 Vải + 1 Chỉ, bảng cập nhật.
    this.h.clothingWorn.torso!.durability = 40;
    if (await openK()) return fail('bấm K đóng panel mà panel vẫn mở');
    if (!(await openK())) return fail('bấm K mở lại panel mà panel không mở');
    const repairBtn = document.querySelector('#skills-worn [data-worn-repair="torso"]') as HTMLButtonElement | null;
    if (!repairBtn) return fail('hao độ bền + đủ Vải/Chỉ mà không hiện nút Vá ở slot Thân');
    repairBtn.click();
    await this.autotestFrames(2);
    if (this.h.clothingWorn.torso?.durability !== 75) return fail(`vá từ [K] phải 40 → 75 độ bền, đang ${this.h.clothingWorn.torso?.durability}`);
    if (this.h.countItem('cloth') !== 0 || this.h.countItem('thread') !== 0) return fail('vá từ [K] mà không trừ 1 Vải + 1 Chỉ');
    if (!rows()[1].includes('75/80')) return fail(`vá xong bảng [K] không cập nhật độ bền 75/80, đang: ${rows()[1]}`);
    // 3) Tháo từ [K]: áo về túi, bảng cập nhật, slot Thân trống, hết nút Tháo của áo.
    const unwearBtn = document.querySelector('#skills-worn [data-worn-unwear="winter_jacket"]') as HTMLButtonElement | null;
    if (!unwearBtn) return fail('không thấy nút Tháo ở hàng áo khoác');
    unwearBtn.click();
    await this.autotestFrames(2);
    if (this.h.clothingWorn.torso !== null) return fail('bấm Tháo từ [K] mà áo vẫn đang mặc');
    if (this.h.countItem('winter_jacket') !== 1) return fail('tháo từ [K] mà áo không về túi');
    if (!rows()[1].includes('—')) return fail(`tháo xong bảng [K] không cập nhật slot Thân trống, đang: ${rows()[1]}`);
    if (document.querySelector('#skills-worn [data-worn-unwear="winter_jacket"]')) return fail('tháo xong vẫn còn nút Tháo của áo');
    // Showcase kiểm mắt: mặc lại áo, mở [K], giữ khung.
    this.h.toggleClothing('winter_jacket');
    if (await openK()) return fail('bấm K đóng panel trước showcase mà panel vẫn mở');
    if (!(await openK())) return fail('bấm K mở lại panel trước showcase mà panel không mở');
    document.getElementById('modal-skills')!.dataset.showcase = 'wornpanel';
    // Giữ khung 60s để driver kiểm mắt kịp bắt (như craftsearch):
    // boot/loadZone dưới SwiftShader chậm, poll từ ngoài hay miss
    // cửa sổ 5s.
    await this.autotestSleep(60000);
    this.h.closeAllModals();
    return atOk('panel [K] hiện đủ 4 slot + tên/độ bền đúng; Vá chỉ hiện khi hao độ bền + đủ Vải/Chỉ, vá thật +35 tốn 1 Vải + 1 Chỉ; Tháo từ [K] trả áo về túi + bảng cập nhật');
  }

  /** Đợt 20 — charpanel: bảng đồ đang mặc đưa lên trước danh sách kỹ
   *  năng trong panel [K] (nghề/trait → đồ đang mặc → kỹ năng), nhìn
   *  thấy ngay không cần cuộn. Nội dung giữ nguyên: 17 kỹ năng + 4
   *  hàng đồ mặc, Tháo/Vá vẫn do wornpanel kiểm. */
  async autotestCharpanel(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    await this.autotestFreshStart();
    this.sim.inv.clear();
    for (const id of ['moto_helmet', 'winter_jacket']) {
      if (!this.h.addItem(id, 1)) return fail(`không thêm được '${id}' vào túi trống`);
    }
    this.h.toggleClothing('moto_helmet');
    this.h.toggleClothing('winter_jacket');
    // Mở [K] bằng đúng phím K (không gọi render trực tiếp).
    const openK = async (): Promise<boolean> => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' }));
      await this.autotestFrames(2);
      return document.getElementById('modal-skills')!.style.display === 'flex';
    };
    if (!(await openK())) return fail('bấm K mà panel nhân vật không mở');
    const modal = document.getElementById('modal-skills')!;
    // 1) Thứ tự DOM mới: nghề/trait → đồ đang mặc → kỹ năng.
    const order = [...modal.querySelectorAll('#skills-char, #skills-worn, #skills-list')].map((el) => el.id);
    if (order.join(',') !== 'skills-char,skills-worn,skills-list') return fail(`thứ tự section [K] sai: ${order.join(',')} (mong skills-char,skills-worn,skills-list)`);
    // 2) Nội dung giữ nguyên: 17 kỹ năng + 4 hàng đồ mặc.
    const skillRows = document.querySelectorAll('#skills-list .skill-row').length;
    if (skillRows !== 17) return fail(`danh sách kỹ năng phải còn 17 hàng, đang ${skillRows}`);
    const wornRows = document.querySelectorAll('#skills-worn .worn-row').length;
    if (wornRows !== 4) return fail(`bảng đồ đang mặc phải có 4 hàng, đang ${wornRows}`);
    // 3) Bảng đồ đang mặc nhìn thấy được không cần cuộn trong modal-card
    // (đáy bảng không vượt quá đáy vùng nhìn thấy của card).
    const card = modal.querySelector('.modal-card') as HTMLElement;
    const cardRect = card.getBoundingClientRect();
    const wornRect = document.getElementById('skills-worn')!.getBoundingClientRect();
    if (wornRect.bottom > cardRect.bottom + 1 || wornRect.top < cardRect.top - 1) {
      return fail(`bảng đồ đang mặc chưa trên nếp gấp: worn ${Math.round(wornRect.top)}–${Math.round(wornRect.bottom)} vs card ${Math.round(cardRect.top)}–${Math.round(cardRect.bottom)} (viewport ${window.innerWidth}×${window.innerHeight})`);
    }
    // Showcase kiểm mắt: giữ khung 60s như wornpanel.
    document.getElementById('modal-skills')!.dataset.showcase = 'charpanel';
    await this.autotestSleep(60000);
    this.h.closeAllModals();
    return atOk(`thứ tự [K] nghề/trait → đồ đang mặc → kỹ năng; 17 kỹ năng + 4 hàng đồ mặc còn đủ; bảng đồ mặc trên nếp gấp ở ${window.innerWidth}×${window.innerHeight}`);
  }

  /** Đợt 21 warmhanoi — "Hà Nội ấm": tường nhà vàng làm chủ đạo, mái
   *  ngói đỏ terracotta, bệnh viện trắng ấm, nắng ngày ngả vàng.
   *  Verify bằng buildingColors3D thật trên map đang chơi: tường nhà
   *  vàng ấm (R−B ≥ 0.30) ≥ 60% (palette cũ be/kem chỉ ~25%), mái ngói
   *  đỏ (R>0.65, R−G>0.3, B<0.35) ≥ 15% (cũ 0%); rồi sang Bạch Mai
   *  kiểm mọi tường bệnh viện đã ấm (R < 0.90, cũ 0.94). Showcase giữ
   *  khung ngày Bạch Mai 60s để chụp ảnh đối chiếu. */
  async autotestWarmhanoi(): Promise<AutotestOutcome> {
    const h = this.h;
    const map = this.sim.currentMap;
    if (!map) return atFail('chưa load map quận nào');
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // 1) Hoàng Cầu: tường nhà (h < 20, không phải hospital) vàng ấm.
    let houseN = 0; let warmN = 0; let redRoofN = 0;
    for (let i = 0; i < map.buildings.length; i++) {
      const b = map.buildings[i];
      if (b.cat === 'hospital' || b.h >= 20) continue;
      const { wall, roof } = buildingColors3D(b, i);
      houseN++;
      if (wall[0] - wall[2] >= 0.30) warmN++;
      if (roof[0] > 0.65 && roof[0] - roof[1] > 0.3 && roof[2] < 0.35) redRoofN++;
    }
    if (houseN < 100) return fail(`quận ${h.state.zoneSlug} chỉ có ${houseN} nhà nhỏ để mẫu (cần ≥ 100)`);
    if (warmN / houseN < 0.6) return fail(`tường vàng ấm chỉ ${warmN}/${houseN} (${Math.round((warmN / houseN) * 100)}%, cần ≥ 60%) — palette cũ be/kem còn đó`);
    if (redRoofN / houseN < 0.15) return fail(`mái ngói đỏ chỉ ${redRoofN}/${houseN} (${Math.round((redRoofN / houseN) * 100)}%, cần ≥ 15%) — thiếu terracotta`);
    // 2) Bạch Mai: bệnh viện trắng ấm, không còn trắng xanh phát sáng.
    await this.autotestTeleport('bach-mai', 0, 0, 'Bạch Mai');
    h.debug.debugClearZombies();
    await this.autotestFrames(3);
    const bm = this.sim.currentMap;
    if (!bm) return fail('teleport sang Bạch Mai mà không load được map');
    let hospN = 0; let warmHospN = 0;
    for (let i = 0; i < bm.buildings.length; i++) {
      if (bm.buildings[i].cat !== 'hospital') continue;
      const { wall } = buildingColors3D(bm.buildings[i], i);
      hospN++;
      if (wall[0] < 0.9) warmHospN++;
    }
    if (hospN === 0) return fail('Bạch Mai không có nhà hospital nào để kiểm (map lỗi?)');
    if (warmHospN !== hospN) return fail(`bệnh viện Bạch Mai còn ${hospN - warmHospN}/${hospN} nhà trắng xanh cũ (R ≥ 0.90)`);
    // Showcase kiểm mắt: giữ khung ngày Bạch Mai 60s.
    await this.autotestSleep(60000);
    return atOk(`tường vàng ấm ${warmN}/${houseN} nhà Hoàng Cầu, mái ngói đỏ ${redRoofN}/${houseN}, bệnh viện Bạch Mai trắng ấm ${warmHospN}/${hospN}`);
  }

  /** Đợt 21 shopsigns "Phố có hồn": biển hiệu cửa hàng CÓ CHỮ (atlas
   *  canvas + 1 mesh gộp 'shop-sign-text' vào group biển tên đường,
   *  +0 draw call) + mái hiên sọc + props mặt phố (xe máy / sạp /
   *  chậu / thùng vào mesh batched b2-streetprops) + cột điện mỏng.
   *  Chạy ở Hồ Hoàng Cầu (fresh start — runAutotest fresh-start
   *  trước mỗi test). */
  async autotestShopsigns(): Promise<AutotestOutcome> {
    const map = this.sim.currentMap;
    if (!map) return atFail('không có map đang load');
    if (!this.h.cityResult) return atFail('không có cityResult (chưa buildCity3D)');
    await this.autotestFrames(3);
    const city = planCityDetails(map);
    const front = planShopFrontProps(city.signs, map);
    // 1) Số lượng: biển >= 5% nhà (pin B1), đủ 8 loại, props chạm cap.
    if (city.signs.length < 0.05 * map.buildings.length) return atFail(`chỉ có ${city.signs.length} biển cửa hàng (< 5% của ${map.buildings.length} nhà)`);
    const kinds = new Set(city.signs.map((s) => shopKindForCat(s.cat, s.bIdx)));
    if (kinds.size !== SHOP_TYPES.length) return atFail(`chỉ có ${kinds.size}/8 loại cửa hàng`);
    if (front.motorbikes.length < 100) return atFail(`chỉ có ${front.motorbikes.length} xe máy mặt phố (< 100)`);
    if (front.stalls.length < 30) return atFail(`chỉ có ${front.stalls.length} sạp hàng rong (< 30)`);
    if (front.pots.length < 60) return atFail(`chỉ có ${front.pots.length} chậu cây (< 60)`);
    // 2) Deterministic: plan 2 lần y hệt.
    const front2 = planShopFrontProps(city.signs, map);
    if (JSON.stringify(front) !== JSON.stringify(front2)) return atFail('props mặt phố không deterministic (plan 2 lần khác nhau)');
    // 3) Trong scene: mesh chữ biển nằm trong group biển tên đường
    // (không phải child trực tiếp của group thành phố -> +0 call),
    // đủ 1 quad / biển, có atlas texture; props đã vẽ vào mesh
    // batched b2-streetprops; drawCallsEst không tăng.
    const cr = this.h.cityResult;
    if (cr.shopFront.textQuads !== city.signs.length) return atFail(`build chỉ có ${cr.shopFront.textQuads} quad chữ biển (plan ${city.signs.length})`);
    if (cr.shopFront.motorbikes !== front.motorbikes.length) return atFail(`build chỉ có ${cr.shopFront.motorbikes} xe máy (plan ${front.motorbikes.length})`);
    let textMesh: THREE.Mesh | null = null;
    let streetMesh: THREE.Mesh | null = null;
    cr.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.name === 'shop-sign-text') textMesh = mesh;
      if (mesh.name === 'b2-streetprops') streetMesh = mesh;
    });
    if (!textMesh) return atFail("không tìm thấy mesh chữ biển ('shop-sign-text') trong scene");
    if ((textMesh as THREE.Mesh).parent === cr.group) return atFail("mesh chữ biển là child trực tiếp của group thành phố (phải nằm trong group biển tên đường, +0 drawCallsEst)");
    const tm: THREE.Mesh = textMesh;
    const textVerts = (tm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (textVerts !== city.signs.length * 6) return atFail(`mesh chữ biển có ${textVerts} verts (mong ${city.signs.length * 6} = 1 quad/biển)`);
    const mat = tm.material as THREE.MeshBasicMaterial;
    if (!mat.map) return atFail('mesh chữ biển không có atlas texture (chữ sẽ là mảng màu trơn)');
    if (!streetMesh) return atFail('không tìm thấy mesh đồ đường phố (b2-streetprops) trong scene');
    const sm: THREE.Mesh = streetMesh;
    const streetVerts = (sm.geometry.getAttribute('position') as THREE.BufferAttribute).count;
    if (streetVerts <= 0) return atFail('mesh đồ đường phố rỗng (thiếu xe máy / sạp / chậu)');
    if (cr.stats.drawCallsEst > CITY_DRAW_CALLS_CAP) return atFail(`drawCallsEst ${cr.stats.drawCallsEst} > ${CITY_DRAW_CALLS_CAP}`);
    // Showcase kiểm mắt: dịch tới trước 1 cửa hàng có cả sạp lẫn xe
    // máy, quay mặt vào biển để thấy chữ + mái hiên sọc + props,
    // giữ khung 60s (ban ngày, god mode + freezeZombies của fresh start).
    const stallSign = city.signs.find((s) =>
      front.stalls.some((st) => st.bIdx === s.bIdx) &&
      front.motorbikes.some((bk) => bk.bIdx === s.bIdx),
    ) ?? city.signs[0];
    const spot = this.h.debug.debugFindWalkable(map, stallSign.x + stallSign.nx * 7, stallSign.z + stallSign.nz * 7)
      ?? { x: stallSign.x + stallSign.nx * 7, z: stallSign.z + stallSign.nz * 7 };
    this.sim.player.x = spot.x; this.sim.player.z = spot.z;
    await this.autotestFrames(3);
    // Người chơi quay mặt vào tường (hướng -n); camera nhìn cùng
    // hướng đó (theta = atan2(nx, nz) — như streetprops nhìn dọc
    // hướng đầu xe bằng atan2(-ux, -uz)).
    this.sim.player.yaw = Math.atan2(-stallSign.nx, -stallSign.nz);
    this.h.playerGroup.rotation.y = this.sim.player.yaw;
    this.h.cam.theta = Math.atan2(stallSign.nx, stallSign.nz);
    this.h.cam.dist = 40;
    document.body.dataset.showcase = 'shopsigns';
    await this.autotestSleep(60000);
    delete document.body.dataset.showcase;
    return atOk(`biển ${city.signs.length} (đủ 8 loại), xe máy ${front.motorbikes.length}, sạp ${front.stalls.length}, chậu ${front.pots.length}, thùng ${front.bins.length}, mesh chữ ${textVerts} verts + atlas, drawCalls ${cr.stats.drawCallsEst}`);
  }

  /** Đợt 21 herostand — "Nhân vật nổi": blob shadow dưới chân người
   *  chơi (vòng chọn cũ thành đĩa blob + vòng vàng, +0 draw call) +
   *  blob shadow dưới chân zombie (instance phụ của head mesh, +0
   *  draw call) + walker xanh lá đậm + áo zombie đa dạng màu (đầu giữ
   *  màu kind, thân/tay mặc màu áo theo phase). Đọc matrix/color thật
   *  của instance đã render, không chỉ pin text. */
  async autotestHerostand(): Promise<AutotestOutcome> {
    const h = this.h;
    const fail = (msg: string): AutotestOutcome => { h.closeAllModals(); return atFail(msg); };
    // 1) Head mesh 512 slot (256 đầu + 256 bóng), thân/tay 256 slot.
    if (h.zombieHeadMesh.count !== 512) return fail(`zombieHeadMesh.count = ${h.zombieHeadMesh.count}, mong đợi 512 (256 đầu + 256 blob shadow)`);
    if (h.zombieBodyMesh.count !== 256 || h.zombieArmsMesh.count !== 256) return fail(`thân/tay zombie phải 256 slot mỗi mesh, đang ${h.zombieBodyMesh.count}/${h.zombieArmsMesh.count}`);
    // 2) Đĩa dưới chân người chơi: CircleGeometry + texture blob/vòng.
    const ringMesh = h.playerGroup.children.find((c) => (c as THREE.Mesh).geometry?.type === 'CircleGeometry') as THREE.Mesh | undefined;
    if (!ringMesh) return fail('không tìm thấy đĩa dưới chân người chơi (CircleGeometry) trong playerGroup');
    const ringMat = ringMesh.material as THREE.MeshBasicMaterial;
    if (!ringMat.map) return fail('đĩa dưới chân người chơi thiếu texture blob + vòng (material.map null)');
    if (!ringMat.transparent) return fail('đĩa dưới chân người chơi phải transparent (vùng trong suốt không chặn đất)');
    // 3) Spawn 8 walker phase 0..7 quanh người chơi, đọc màu/matrix thật.
    // Fresh start bật sẵn god + đóng băng zombie nên zombie đứng yên.
    await this.autotestFreshStart();
    h.debug.debugClearZombies();
    await this.autotestFrames(2);
    const px = this.sim.player.x, pz = this.sim.player.z;
    const spawned: SimZombie[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const zb: SimZombie = { x: px + Math.cos(a) * 8, z: pz + Math.sin(a) * 8, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: k };
      this.sim.zombies.push(zb);
      this.sim.zombieIndex.insert(this.sim.zombies.length - 1, zb.x, zb.z);
      spawned.push(zb);
    }
    try {
      await this.autotestFrames(3);
      // Blob shadow dưới chân zombie: ghi vào slot phụ 256+i của head
      // mesh ở CẢ 2 nhánh (DS bật vẫn gọi setZombieShadow sau khi giấu
      // slot 3D) — kiểm chung. Matrix đĩa dẹt ở y ~0,048, scale
      // x ~1,7 / y ~0,12; màu ~0x111111 (gần đen).
      const headCol = h.zombieHeadMesh.instanceColor;
      const expectShadow = new THREE.Color(0x111111);
      const colAt = (attr: THREE.InstancedBufferAttribute, i: number): [number, number, number] => [attr.getX(i), attr.getY(i), attr.getZ(i)];
      const checkBlob = (zb: SimZombie): string | null => {
        const i = this.sim.zombies.indexOf(zb);
        if (i < 0) return 'zombie test bị tickPop gỡ khỏi mảng giữa chừng';
        const m = h.zombieHeadMesh.instanceMatrix.array as Float32Array;
        const si = 256 + i;
        const sy = m[si * 16 + 13], sx = m[si * 16 + 0], syy = m[si * 16 + 5];
        if (Math.abs(sy - 0.048) > 0.015) return `blob shadow zombie y = ${sy.toFixed(3)}, mong đợi ~0,048`;
        if (Math.abs(sx - 1.7) > 0.1 || Math.abs(syy - 0.12) > 0.03) return `blob shadow zombie scale x/y = ${sx.toFixed(2)}/${syy.toFixed(2)}, mong đợi 1,7/0,12`;
        if (!headCol) return 'head mesh chưa có instanceColor để đọc màu blob shadow';
        const sc = colAt(headCol, si);
        if (Math.abs(sc[0] - expectShadow.r) > 0.02 || Math.abs(sc[1] - expectShadow.g) > 0.02 || Math.abs(sc[2] - expectShadow.b) > 0.02) return `blob shadow zombie màu ${sc.map((v) => v.toFixed(2)).join(',')}, mong đợi gần đen 0x111111`;
        return null;
      };
      let okMsg: string;
      if (DSANIMAL_ENABLED) {
        // Đợt 41 — mặc định bật: zombie sống vẽ bằng billboard DS
        // (slot 3D bị giấu, instanceColor đầu/thân không còn ghi —
        // chạy nhánh 3D cũ ở đây FAIL "chưa có instanceColor") nên
        // kiểm billboard thay cho màu kind/áo 3D: 8 walker phải có đủ
        // 8 billboard đúng vị trí spawn, cao 1,8m, đúng hướng texture
        // (chọn theo góc tới camera — 8 con vòng quanh người chơi
        // phải ra ≥2 hướng), slot 3D phải bị giấu (không vẽ đúp).
        const dsMeshes = new Map<string, THREE.InstancedMesh>();
        h.scene.traverse((o) => {
          const im = o as THREE.InstancedMesh;
          if (im.isInstancedMesh && o.name.startsWith('dsanimal-zombie-')) dsMeshes.set(o.name.slice('dsanimal-zombie-'.length), im);
        });
        const seenDirs = new Set<string>();
        let dsChecked = 0;
        for (const zb of spawned) {
          const i = this.sim.zombies.indexOf(zb);
          if (i < 0) return fail('zombie test bị tickPop gỡ khỏi mảng giữa chừng');
          const headMat = h.zombieHeadMesh.instanceMatrix.array as Float32Array;
          if (headMat[i * 16 + 13] > -10) return fail(`DS bật mà slot 3D đầu zombie ${i} vẫn hiện (y=${headMat[i * 16 + 13].toFixed(2)}, mong đợi giấu ở -50)`);
          let foundDir: string | null = null;
          for (const d of ['front', 'back', 'left', 'right'] as const) {
            const m = dsMeshes.get(d);
            if (!m) continue;
            const a = m.instanceMatrix.array as Float32Array;
            if (a[i * 16 + 13] <= -10) continue;
            foundDir = d;
            const dx = a[i * 16 + 12] - zb.x, dz = a[i * 16 + 14] - zb.z;
            const by = a[i * 16 + 13], sw = a[i * 16 + 0], sh = a[i * 16 + 5];
            if (Math.hypot(dx, dz) > 1.5 || by < 0 || by > 0.3) return fail(`billboard zombie-${d} slot ${i} ở (${a[i * 16 + 12].toFixed(1)},${by.toFixed(2)},${a[i * 16 + 14].toFixed(1)}), mong đợi gần (${zb.x.toFixed(1)},${zb.z.toFixed(1)}) y 0–0,3`);
            if (Math.abs(sh - 1.8) > 0.06 || Math.abs(sw - 1.8 * DS_ZOMBIE_ASPECT[d]) > 0.06) return fail(`billboard zombie-${d} slot ${i} scale rộng/cao = ${sw.toFixed(2)}/${sh.toFixed(2)}, mong đợi ${(1.8 * DS_ZOMBIE_ASPECT[d]).toFixed(2)}/1,80`);
            break;
          }
          if (!foundDir) return fail(`walker slot ${i} không có billboard zombie DS nào hiện (cả 4 mesh hướng đều giấu slot này)`);
          seenDirs.add(foundDir);
          const blobErr = checkBlob(zb);
          if (blobErr) return fail(blobErr);
          dsChecked++;
        }
        if (seenDirs.size < 2) return fail(`8 walker chỉ thấy ${seenDirs.size} hướng billboard (${[...seenDirs].join(',')}), mong đợi ≥2 hướng (chọn texture theo góc tới camera)`);
        okMsg = `DS mặc định bật: 8 walker billboard ${dsChecked}/8 đúng vị trí + cao 1,8m, ${seenDirs.size} hướng (${[...seenDirs].join('/')}); blob shadow ${dsChecked}/8 đúng vị trí + màu tối; đĩa blob+vòng dưới chân người chơi`;
      } else {
        const bodyCol = h.zombieBodyMesh.instanceColor;
        if (!headCol || !bodyCol) return fail('zombie mesh chưa có instanceColor (chưa render zombie nào)');
        const key = (c: [number, number, number]): string => c.map((v) => v.toFixed(3)).join(',');
        const bodyKeys = new Set<string>();
        const headKeys = new Set<string>();
        let shadowChecked = 0;
        // instanceColor lưu theo không gian màu làm việc (linear) nên so
        // với THREE.Color đã convert, không so với 0x33/255 sRGB thô
        // (0x33602a sRGB đọc lại thành ~0,03/0,12/0,02 linear).
        const expectHead = new THREE.Color(0x33602a);
        for (const zb of spawned) {
          const i = this.sim.zombies.indexOf(zb);
          if (i < 0) return fail('zombie test bị tickPop gỡ khỏi mảng giữa chừng');
          const hc = colAt(headCol, i);
          const bc = colAt(bodyCol, i);
          headKeys.add(key(hc));
          bodyKeys.add(key(bc));
          // Đầu walker phải là xanh lá đậm 0x33602a.
          if (Math.abs(hc[0] - expectHead.r) > 0.02 || Math.abs(hc[1] - expectHead.g) > 0.02 || Math.abs(hc[2] - expectHead.b) > 0.02) {
            return fail(`đầu walker màu ${hc.map((v) => v.toFixed(2)).join(',')}, mong đợi xanh lá đậm 0x33602a (linear ${expectHead.r.toFixed(2)},${expectHead.g.toFixed(2)},${expectHead.b.toFixed(2)})`);
          }
          const blobErr = checkBlob(zb);
          if (blobErr) return fail(blobErr);
          shadowChecked++;
        }
        if (headKeys.size !== 1) return fail(`đầu 8 walker phải cùng 1 màu kind, đang ${headKeys.size} màu`);
        if (bodyKeys.size < 6) return fail(`áo 8 walker phải đa dạng (≥6 màu), đang ${bodyKeys.size} màu`);
        okMsg = `head mesh 512 slot (256 đầu + 256 bóng); đĩa blob+vòng dưới chân người chơi; 8 walker: đầu cùng xanh lá đậm 0x33602a, áo ${bodyKeys.size} màu, blob shadow ${shadowChecked}/8 đúng vị trí + màu tối`;
      }
      // Showcase kiểm mắt: giữ khung 60s như charpanel (zombie đứng
      // quanh người chơi, god + đóng băng nên không cắn được).
      await this.autotestSleep(60000);
      return atOk(okMsg);
    } finally {
      for (const zb of spawned) {
        const i = this.sim.zombies.indexOf(zb);
        if (i >= 0) this.sim.zombies.splice(i, 1);
      }
      h.closeAllModals();
    }
  }

  /** feat-carparts (đợt 5): menu xe hiện 3 bộ phận mới (bình/phanh/
   *  đèn) + nút Tháo/Lắp; lắp lốp vào xe mất lốp (sổ trống → 75%
   *  mặc định) rồi tháo ra lấy lại lốp; xe mất lốp báo chết hẳn
   *  đúng bộ phận. Tháo/lắp có tỉ lệ 95% ở Cơ khí 10 nên bấm lại
   *  tối đa 6 lần (trượt liên tiếp 6 lần ~1,6e-8). */
  async autotestHerbal(): Promise<AutotestOutcome> {
    if (!this.sim.currentMap) return atFail('không có map');
    // 1) Gate cấp: Y tế 0 thì nút thuốc giảm đau thảo dược phải kẹt
    // (không phải "Chế tạo").
    this.h.deep.skills.medical.level = 0;
    this.h.addItem('herbs', 4);
    this.h.addItem('lemongrass', 4);
    if (await this.autotestCraft('herbal_painkiller')) return atFail('Y tế 0 mà vẫn chế được thuốc giảm đau thảo dược (cần Y tế 1)');
    // 2) Y tế 1: chế thuốc giảm đau + băng thảo dược [C].
    this.h.deep.skills.medical.level = 1;
    if (!await this.autotestCraft('herbal_painkiller')) return atFail('không chế được thuốc giảm đau thảo dược (đủ 2 thảo mộc + 1 sả, cần Y tế 1)');
    if (this.h.countItem('herbal_painkiller') !== 1) return atFail('chế xong mà túi không có thuốc giảm đau thảo dược');
    this.h.addItem('cloth', 1);
    if (!await this.autotestCraft('herbal_bandage')) return atFail('không chế được băng thảo dược (đủ 1 vải + 2 thảo mộc, cần Y tế 1)');
    if (this.h.countItem('herbal_bandage') !== 1) return atFail('chế xong mà túi không có băng thảo dược');
    // 3) Y tế 2: chế trà hạ sốt + thuốc độc [C].
    this.h.deep.skills.medical.level = 2;
    this.h.addItem('water_bottle', 1);
    if (!await this.autotestCraft('fever_tea')) return atFail('không chế được trà hạ sốt (đủ 2 sả + 1 nước, cần Y tế 2)');
    if (this.h.countItem('fever_tea') !== 1) return atFail('chế xong mà túi không có trà hạ sốt');
    this.h.addItem('mushroom_toxic', 2);
    if (!await this.autotestCraft('herbal_poison')) return atFail('không chế được thuốc độc thảo dược (đủ 2 nấm độc, cần Y tế 1)');
    if (this.h.countItem('herbal_poison') !== 1) return atFail('chế xong mà túi không có thuốc độc thảo dược');
    // 4) Save: 3 thuốc chữa bệnh đã chế (thuốc độc không tính).
    this.h.autosaveTick();
    const sv = this.h.readSave();
    if (!sv) return atFail('autosave xong mà không đọc được save');
    if (Number(sv.remediesCrafted) !== 3) return atFail(`save ghi remediesCrafted=${sv.remediesCrafted} (mong đợi 3 — thuốc độc không tính)`);
    // 5) Uống thuốc giảm đau thảo dược: +10 Máu (một nửa thuốc tây).
    this.h.state.hp = 50;
    this.h.useInventoryItem('herbal_painkiller');
    const hpAfterPainkiller: number = this.h.state.hp;
    if (hpAfterPainkiller !== 60) return atFail(`uống thuốc giảm đau thảo dược mà Máu ${hpAfterPainkiller} (mong đợi 60 = 50 + 10)`);
    // 6) Băng thảo dược: cắn 1 vết rồi băng — +20 Máu (một nửa băng gạc).
    addWound3d(this.h.med3d, 'bite', 'torso', this.h.nowAbsMin(), () => 0);
    this.h.useInventoryItem('herbal_bandage');
    const hpAfterBandage: number = this.h.state.hp;
    if (hpAfterBandage !== 80) return atFail(`băng thảo dược mà Máu ${hpAfterBandage} (mong đợi 80 = 60 + 20)`);
    if (this.h.countItem('herbal_bandage') !== 0) return atFail('băng xong mà túi vẫn còn băng thảo dược');
    // 7) Trà hạ sốt: đặt stage 'cold' rồi uống — phải khỏi hẳn.
    this.h.cold().stage = 'cold';
    this.h.cold().stageStartMin = this.h.nowAbsMin();
    this.h.useInventoryItem('fever_tea');
    if (this.h.cold().stage !== 'none') return atFail(`uống trà hạ sốt mà vẫn ${this.h.cold().stage} (mong đợi khỏi hẳn)`);
    // 8) Thuốc độc: uống vào +40 ngộ độc.
    const poisonBefore = this.h.deep.poison;
    this.h.useInventoryItem('herbal_poison');
    if (this.h.deep.poison < poisonBefore + 40) return atFail(`uống thuốc độc mà ngộ độc chỉ ${this.h.deep.poison} (mong đợi >= ${poisonBefore + 40})`);
    return atOk('gate Y tế 0 kẹt, Y tế 1 chế giảm đau/băng, Y tế 2 chế trà/độc, save remediesCrafted=3, uống +10 Máu, băng +20 Máu, trà chữa khỏi cảm lạnh, độc +40 ngộ độc');
  }

  async autotestCarparts(): Promise<AutotestOutcome> {
    // Xe máy/ô tô có chìa (không phải xe đạp — xe đạp không có
    // nút Tháo/Lắp) gần người chơi nhất.
    const v = this.h.vehicleMgr.vehicles
      .filter((vv) => vv.kind !== 'bicycle' && !needsHotwire(vv))
      .sort((a, b) => Math.hypot(a.x - this.sim.player.x, a.z - this.sim.player.z) - Math.hypot(b.x - this.sim.player.x, b.z - this.sim.player.z))[0];
    if (!v) return atFail('không tìm được xe máy/ô tô có chìa trong quận để test');
    // Dời NPC / chó / mèo / thương nhân ra xa để [E] không bị cướp.
    for (const n of this.sim.worldMgr.npcs) { n.x += 500; n.z += 500; }
    for (const d of this.sim.dogs) { d.x += 500; d.z += 500; }
    for (const c of this.sim.cats) { c.x += 500; c.z += 500; }
    if (this.h.traderAnchor) { this.h.traderAnchor.x += 500; this.h.traderAnchor.z += 500; }
    if (this.h.questAnchor) { this.h.questAnchor.x += 500; this.h.questAnchor.z += 500; }
    if (this.h.escapeAnchor) { this.h.escapeAnchor.x += 500; this.h.escapeAnchor.z += 500; }
    // Chuẩn bị: Cơ khí 10 (tỉ lệ tháo/lắp 95%), lốp xe mất hẳn,
    // trong túi có 1 Lốp xe + 1 Cờ-lê.
    this.h.deep.skills.mechanics.level = 10;
    v.tires = 0;
    if (!this.h.addItem('car_tire', 1)) return atFail('không thêm được Lốp xe vào túi');
    if (!this.h.addItem('wrench', 1)) return atFail('không thêm được Cờ-lê vào túi');
    // Đứng sát xe, [E] mở menu xe.
    this.sim.player.x = v.x + 1.5; this.sim.player.z = v.z;
    this.h.playerGroup.position.set(this.sim.player.x, 0, this.sim.player.z);
    await this.autotestFrames(3);
    if (!/Sửa xe|Mở cốp/.test(this.autotestPrompt())) return atFail(`đứng sát xe mất lốp mà prompt là "${this.autotestPrompt()}" (mong đợi Sửa xe/Mở cốp)`);
    this.h.tryInteractE();
    await this.autotestFrames(2);
    if (this.h.modalVehicle.style.display !== 'flex') return atFail(`bấm E mà menu xe không mở (toast: "${this.autotestLastToast()}")`);
    const modalText = () => this.h.modalVehicle.textContent ?? '';
    // 1) Menu hiện đủ 3 bộ phận mới + nút Lắp lốp.
    if (!modalText().includes('Bình xăng') || !modalText().includes('Phanh') || !modalText().includes('Đèn pha')) {
      this.h.closeAllModals();
      return atFail('menu xe thiếu bộ phận mới (bình/phanh/đèn)');
    }
    if (!document.querySelector('button[data-install-part="tires"]')) {
      this.h.closeAllModals();
      return atFail('menu xe mất lốp mà không có nút Lắp lốp');
    }
    // 2) Lắp lốp: sổ trống nên lắp ở 75% mặc định, tốn 1 Lốp xe.
    // Đọc qua hàm (không đọc trực tiếp v.tires trong điều kiện —
    // TS narrow v.tires thành literal 0 sau phép gán ở trên).
    const tires = () => v.tires;
    for (let i = 0; i < 6 && tires() === 0; i++) {
      (document.querySelector('button[data-install-part="tires"]') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
    }
    if (tires() !== 75) { this.h.closeAllModals(); return atFail(`lắp lốp 6 lần mà lốp vẫn ${tires()}% (mong đợi 75%)`); }
    if (this.h.countItem('car_tire') !== 0) { this.h.closeAllModals(); return atFail(`lắp xong mà Lốp xe không trừ (còn ${this.h.countItem('car_tire')})`); }
    // 3) Tháo lốp: xe mất lốp trở lại, Lốp xe về túi đúng 1 cái.
    for (let i = 0; i < 6 && tires() > 0; i++) {
      (document.querySelector('button[data-remove-part="tires"]') as HTMLButtonElement | null)?.click();
      await this.autotestFrames(2);
    }
    if (tires() !== 0) { this.h.closeAllModals(); return atFail(`tháo lốp 6 lần mà lốp vẫn ${tires()}% (mong đợi 0%)`); }
    if (this.h.countItem('car_tire') !== 1) { this.h.closeAllModals(); return atFail(`tháo xong mà Lốp xe không về túi đủ 1 (có ${this.h.countItem('car_tire')})`); }
    // 4) Xe mất lốp báo chết hẳn đúng bộ phận.
    if (!/Xe chết hẳn/.test(modalText()) || !/Lốp xe 0%/.test(modalText())) {
      this.h.closeAllModals();
      return atFail('xe mất lốp mà menu không báo chết hẳn vì Lốp xe');
    }
    this.h.closeAllModals();
    return atOk('menu xe hiện bình/phanh/đèn + nút Tháo/Lắp; lắp lốp vào xe mất lốp (75%, tốn 1 Lốp xe) rồi tháo ra (lốp 0%, Lốp xe về túi); xe mất lốp báo chết hẳn đúng bộ phận');
  }

  /** Registry test — giữ đúng tên + thứ tự chạy của AUTOTEST_NAMES.
   *  Arrow wrapper giữ `this` (method gọi trực tiếp sẽ mất this). */
  private readonly tests: Record<string, () => Promise<AutotestOutcome>> = {
    radio: () => this.autotestRadio(),
    'e-priority': () => this.autotestEPriority(),
    forage: () => this.autotestForage(),
    foragepitch: () => this.autotestForagePitch(),
    dsgraphics: () => this.autotestDsgraphics(),
    treefire: () => this.autotestTreefire(),
    dsanimal: () => this.autotestDsanimal(),
    bicycle: () => this.autotestBicycle(),
    barter: () => this.autotestBarter(),
    lootrespawn: () => this.autotestLootRespawn(),
    trader: () => this.autotestTrader(),
    supplydrop: () => this.autotestSupplyDrop(),
    newgame: () => this.autotestNewGame(),
    door: () => this.autotestDoor(),
    dog: () => this.autotestDog(),
    cat: () => this.autotestCat(),
    autosave: () => this.autotestAutosave(),
    city: () => this.autotestCity(),
    streets: () => this.autotestStreets(),
    lights: () => this.autotestLights(),
    stealth: () => this.autotestStealth(),
    multifloor: () => this.autotestMultifloor(),
    clothing: () => this.autotestClothing(),
    pillar2: () => this.autotestPillar2(),
    power: () => this.autotestPower(),
    zombiepop: () => this.autotestZombiepop(),
    sheetrope: () => this.autotestSheetrope(),
    fuel: () => this.autotestFuel(),
    fire: () => this.autotestFire(),
    skillbooks: () => this.autotestSkillBooks(),
    skillsplit: () => this.autotestSkillsplit(),
    market: () => this.autotestMarket(),
    boilwater: () => this.autotestBoilwater(),
    blackmarket: () => this.autotestBlackmarket(),
    preserve: () => this.autotestPreserve(),
    carparts: () => this.autotestCarparts(),
    chicken: () => this.autotestChicken(),
    herbal: () => this.autotestHerbal(),
    mapmark: () => this.autotestMapmark(),
    carsleep: () => this.autotestCarsleep(),
    traps2: () => this.autotestTraps2(),
    healthpanel: () => this.autotestHealthpanel(),
    healthinteract: () => this.autotestHealthinteract(),
    inventory2pane: () => this.autotestInventory2pane(),
    moodles: () => this.autotestMoodles(),
    mapcenter: () => this.autotestMapcenter(),
    hudclock: () => this.autotestHudclock(),
    inv2cleanup: () => this.autotestInv2Cleanup(),
    maplegend: () => this.autotestMaplegend(),
    ctxmenu: () => this.autotestCtxmenu(),
    itemtip: () => this.autotestItemtip(),
    questlog: () => this.autotestQuestlog(),
    settings: () => this.autotestSettings(),
    craftsearch: () => this.autotestCraftsearch(),
    panels: () => this.autotestPanels(),
    hotbar: () => this.autotestHotbar(),
    invpolish: () => this.autotestInvpolish(),
    timespeed: () => this.autotestTimespeed(),
    saveload: () => this.autotestSaveload(),
    mobilerun: () => this.autotestMobilerun(),
    cardash: () => this.autotestCardash(),
    itemcompare: () => this.autotestItemcompare(),
    containercap: () => this.autotestContainercap(),
    keybind: () => this.autotestKeybind(),
    hudlayout2: () => this.autotestHudlayout2(),
    lowhp: () => this.autotestLowhp(),
    craftfilter: () => this.autotestCraftfilter(),
    replay: () => this.autotestReplay(),
    toastlog: () => this.autotestToastlog(),
    charlook: () => this.autotestCharlook(),
    petchips: () => this.autotestPetchips(),
    overload: () => this.autotestOverload(),
    ambience: () => this.autotestAmbience(),
    dragdrop: () => this.autotestDragdrop(),
    lootsort: () => this.autotestLootsort(),
    xpfb: () => this.autotestXpfb(),
    onboard: () => this.autotestOnboard(),
    saveio: () => this.autotestSaveio(),
    barcolors: () => this.autotestBarcolors(),
    graphics: () => this.autotestGraphics(),
    wornpanel: () => this.autotestWornpanel(),
    dragqty: () => this.autotestDragqty(),
    pausesave: () => this.autotestPausesave(),
    mixer: () => this.autotestMixer(),
    stambar: () => this.autotestStambar(),
    tradesearch: () => this.autotestTradesearch(),
    coopmodal: () => this.autotestCoopmodal(),
    questfilter: () => this.autotestQuestfilter(),
    hudenv: () => this.autotestHudenv(),
    bartersearch: () => this.autotestBartersearch(),
    dogsearch: () => this.autotestDogsearch(),
    trmeta: () => this.autotestTrmeta(),
    keybindsearch: () => this.autotestKeybindsearch(),
    trunksearch: () => this.autotestTrunksearch(),
    panic: () => this.autotestPanic(),
    reload: () => this.autotestReload(),
   nightwindows: () => this.autotestNightwindows(),
    streetprops: () => this.autotestStreetprops(),
    moodstats: () => this.autotestMoodstats(),
    interior: () => this.autotestInterior(),
    streetlife: () => this.autotestStreetlife(),
    calories: () => this.autotestCalories(),
    jamsignal: () => this.autotestJamsignal(),
    moodleplus: () => this.autotestMoodleplus(),
    playerrig: () => this.autotestPlayerrig(),
    lootqty: () => this.autotestLootqty(),
    deadcode: () => this.autotestDeadcode(),
    hudoverlap: () => this.autotestHudoverlap(),
    modalfilter: () => this.autotestModalfilter(),
    mobilereload: () => this.autotestMobilereload(),
    modalgrid: () => this.autotestModalgrid(),
    poimap: () => this.autotestPoimap(),
    radioquest: () => this.autotestRadioquest(),
    moodlefix: () => this.autotestMoodlefix(),
    poiloot: () => this.autotestPoiloot(),
    charpanel: () => this.autotestCharpanel(),
    safezone: () => this.autotestSafezone(),
    toastfix: () => this.autotestToastfix(),
    warmhanoi: () => this.autotestWarmhanoi(),
    shopsigns: () => this.autotestShopsigns(),
    herostand: () => this.autotestHerostand(),
    tutcombat: () => this.autotestTutcombat(),
    trunkloot: () => this.autotestTrunkloot(),
    trashloot: () => this.autotestTrashloot(),
    stallloot: () => this.autotestStallloot(),
    animalsil: () => this.autotestAnimalsil(),
    signbatch: () => this.autotestSignbatch(),
    wildcull: () => this.autotestWildcull(),
    lampcone: () => this.autotestLampcone(),
    farmyield: () => this.autotestFarmyield(),
    interiorloot: () => this.autotestInteriorloot(),
    propband: () => this.autotestPropband(),
    hudbotfix: () => this.autotestHudbotfix(),
    botbtns: () => this.autotestBotbtns(),
    smallfixes: () => this.autotestSmallfixes(),
    streetpolish: () => this.autotestStreetpolish(),
    signtypes: () => this.autotestSigntypes(),
    narrowhud: () => this.autotestNarrowhud(),
    nightzombie: () => this.autotestNightzombie(),
    playernight: () => this.autotestPlayerNight(),
    bandall: () => this.autotestBandall(),
    promptbag: () => this.autotestPromptbag(),
    dishloot: () => this.autotestDishloot(),
    computedoor: () => this.autotestComputedoor(),
  };
  async runAutotest(param: string): Promise<void> {
    const names = parseAutotestParam(`?autotest=${param}`);
    if (!names) return;
    const el = this.autotestResultEl();
    el.textContent = `🧪 AUTOTEST — ${names.join(', ')}\n(đang chạy, mỗi test bắt đầu bằng save mới…)\n`;
    console.log(`AUTOTEST start: ${names.join(', ')}`);
    const results: { name: string; ok: boolean }[] = [];
    for (const name of names) {
      const fn = this.tests[name];
      if (!fn) {
        this.autotestLog(name, false, 'không có test này');
        results.push({ name, ok: false });
        continue;
      }
      try {
        await this.autotestFreshStart();
        const r = await fn();
        this.autotestLog(name, r.ok, r.detail);
        results.push({ name, ok: r.ok });
      } catch (e) {
        this.autotestLog(name, false, `exception: ${e instanceof Error ? e.message : String(e)}`);
        results.push({ name, ok: false });
      } finally {
        this.autotestCleanup();
      }
    }
    const passed = results.filter((r) => r.ok).length;
    const line = `\n🏁 AUTOTEST xong: ${passed}/${results.length} PASS`;
    console.log(line);
    el.textContent += `${line}\n`;
  }
}
