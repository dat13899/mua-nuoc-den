import { Player } from './player';
import { TerrainManager, getMapMeta } from './terrain';
import { WaveSpawner } from './spawner';
import { Zombie, ZOMBIE_DEFINITIONS } from './zombie';
import { ATTRS, SKILLS, SKILL_ORDER, SKILL_MAX, SKILL_KEYS, type Attr, type Character, type SkillId } from './character';
import { WEAPON_DEFINITIONS } from './weapons';
import {
  WeaponType,
  WeaponConfig,
  WeaponFrameId,
  AdaptKind,
  PerkConfig,
  PerkId,
  DifficultyMode,
  OperatorId,
  AchievementDef,
  GameSettings,
  VillagerRole,
  PoiPlotKind,
  FarmKind,
} from './types';
import { FOLK_ROLE_NAMES, FOLK_ROLE_DESCS } from './folk_roles';
import { VILLAGER_ROLES, ROGUE_GUN_IDS, ROGUE_CHARM_IDS, ROGUE_DOG_IDS, ROGUE_CAT_IDS, ROGUE_GUN_COSTS, ROGUE_CHARM_DEFS, ROGUE_DOG_DEFS, ROGUE_CAT_DEFS, ROGUE_GUN_TO_WEAPON, MERCHANT_ONLY_ROGUE_GUNS, rogueGunIdForWeapon, MAX_EQUIPPED_CHARMS, OFFERING_HON_COST, endlessDmgCost, endlessDmgMult, ENDLESS_DMG_PER_STEP, PERMANENT_MOD_IDS, PERMANENT_MOD_DEFS, type PermanentModId } from './bigupdate';
import { NIGHT_BLESSING_IDS, NIGHT_BLESSING_DEFS, blessingDpsMult } from './rogue_night';
import type { RogueGunId, RogueCharmId, RogueDogId, RogueCatId, RogueMetaData } from './types';
import { MetaManager, META_UPGRADE_DEFS } from './meta';
import { JOURNAL_PAGES, DELTA_MAP } from './delta_world';
import { folkPortraits, weaponIcons, buildWeaponIcons, drownedThumbs } from './sprite_gen';
import { OPERATOR_CATALOG, getOperatorById } from './operators';
import { ACHIEVEMENTS } from './achievements';
import { TACTICAL_ICONS } from './icons';
import { classifyChatKind, type ChatKind, type ChatTab } from './chat_kind';
import { findOwnedFrame, ADAPT_KIND_LABEL, AMMO_COMMON_PACK } from './weapon_frames';
import { frameXpProgress, WEAPON_TO_FRAME, weaponIndexForFrame, computeFrameStats, frameBaseLine } from './frame_effects';

/** 1 la trong dialog chon khung/len cap (Huong C phase 2) — dung chung cho
 *  ca draft hoang hon va dialog len cap sung. */
export interface FramePickCard {
  /** Id tra ve onPick: frameId (draft) hoac nhanh 'A'|'B'|'C' (len cap). */
  id: string;
  icon: string;
  tag: string;
  name: string;
  description: string;
  /** Dong phu duoi mo ta (vd "Đã mở bằng Hồn — không tốn thêm"). */
  foot?: string;
  /** Canh bao (vd nhanh crowd: "Mạnh vs bầy, yếu vs boss."). */
  warn?: string;
  /** Huong C phase 3: la draft KHONG thuoc loai bay dang khang — ui to
   *  sang vien xanh (goi y nen chon). */
  good?: boolean;
}

export interface FramePickDialogOptions {
  title: string;
  badge: string;
  subtitle: string;
  cards: FramePickCard[];
}

/** GĐ3: 1 hang trong bang dan lang. */
export interface FolkRow {
  id: number;
  name: string;
  role: VillagerRole;
  level: number;
  /** Tien do xp dang hien, vd "4/6 xp" hoac "TỐI ĐA" */
  xpText: string;
  /** Ten cho lam viec (thap/vuon), null neu chua co */
  post: string | null;
  /** false neu dan da bi bat (khong giao viec duoc nua) */
  alive: boolean;
  /** NPC/POI P2: o grid dang dung, vd "Ô 12", null neu chua dat */
  placeLabel: string | null;
  /** NPC/POI P3: vai tro khoa (role -> goi y), undefined neu mo het */
  locked?: Partial<Record<VillagerRole, string>>;
  /** NPC/POI P4: dong bonus vi tri hien tai, null neu ngoai vung */
  bonusText?: string | null;
}

/** GĐ3: 1 hang POI dat duoc trong bang dan (Ba Tu/Chu Sau/sap). */
export interface FolkPoiRow {
  /** POI cu (HEALER/LAMPWRIGHT/STALL); null neu hang nay la thuc the farm. */
  poi: PoiPlotKind | null;
  /** FARM P4: hang ao ca thi dat farmKind thay vi poi (mo placeMode 'farm'). */
  farmKind?: FarmKind;
  name: string;
  status: string;
  placeLabel: string | null;
  available: boolean;
  hint?: string;
  /** NPC/POI P4: dong bonus vi tri hien tai, null neu ngoai vung */
  bonusText?: string | null;
}

/** P3 farm chan nuoi: 1 hang chuong dat duoc trong bang dan (ga/vit/trau). */
export interface FolkFarmRow {
  kind: FarmKind;
  name: string;
  status: string;
  placeLabel: string | null;
  available: boolean;
  hint?: string;
}

/** P6 farm: 1 dong trong tab NONG TRAI cua bang Dan (ruong/chuong/ao/bep/mon). */
export interface FolkFarmTabLine {
  title: string;
  detail: string;
  /** Canh bao (can tuoi / chin / doi / hong) — hien dam hon. */
  warn?: boolean;
  /** Chua mo — hien o khoa. */
  locked?: boolean;
}

/** P6 farm: du lieu tab NONG TRAI (game.ts xay, ui.ts chi ve). placeRows la
 *  cac hang DAT CHO (gia + khoa nhu muc NONG TRAI cu o tab Dan). */
export interface FolkFarmTabData {
  summary: string;
  questLine: string;
  storeLine: string;
  plots: FolkFarmTabLine[];
  coops: FolkFarmTabLine[];
  ponds: FolkFarmTabLine[];
  kitchen: FolkFarmTabLine;
  recipes: FolkFarmTabLine[];
  placeRows: FolkFarmRow[];
}

/** GĐ3: toan bo du lieu bang dan lang (game.ts xay, ui.ts chi ve). */
export interface FolkPanelData {
  countLine: string;
  storeLine: string;
  rows: FolkRow[];
  /** NPC/POI P3: POI dat duoc (Ba Tu/Chu Sau/sap). */
  poiRows?: FolkPoiRow[];
  /** P3 farm chan nuoi: chuong dat duoc (ga/vit/trau). */
  farmRows?: FolkFarmRow[];
  /** P6 farm: du lieu tab NONG TRAI (undefined = farm chua co gi de hien). */
  farmTab?: FolkFarmTabData;
}

/** FARM P4: 1 hang trong menu chon chung cua farm (tha giong / ban o sap).
 *  Dung lai kieu hang .rogue-row cua dialog mo khoa — game truyen getRows
 *  de render lai so luong sau moi lan bam (nhu rogue dialog). */
export interface FarmChoiceRow {
  name: string;
  desc: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}

export interface ArmoryActions {
  // Huong C phase 3: shop thu hep — KHONG con mua sung $ (buyWeapon) hay
  // nang cap 6 chi so (upgradeWeapon); sung lay qua draft/nhat roi, chi so
  // tang qua nhanh len cap theo run. Chi con dan chung + do nghe.
  /** Loai bay dang khang dem nay (NONE = chua khang) — hien o kho dan. */
  hordeAdaptation: AdaptKind;
  character: Character | null;
  raiseAttr: (k: Attr) => void;
  learnSkill: (k: SkillId) => void;
  bag: () => { title: string; items: { name: string; count: string; desc: string; color?: string }[] }[];
  buyAmmo: () => void;
  /** Huong C phase 3: gia 1 goi dan chung — co dinh $40/100 vien, khong
   *  leo theo dem, khong phu thuoc sung. */
  ammoPackPrice: () => number;
  buyMedkit: () => void;
  buyArmor: () => void;
  buyTurret: () => void;
  buyMine: () => void;
  buyGrenadePack: () => void;
  buyRattan: () => void;
  buyLiquor: () => void;
  buyKit: (id: string) => void;
  hasKit: (id: string) => boolean;
  hasRattan: () => boolean;
}

export class UIController {
  private canvas: HTMLCanvasElement;
  /** C#5: hook tieng UI — game gan sau khi tao UI (ui.ts khong giu SoundManager). */
  uiSfx?: { click(): void; confirm(): void; error(): void };

  private damageVignette: HTMLElement;
  private overdriveVignette: HTMLElement;
  private bulletTimeVignette: HTMLElement;
  // P0: giam chop sang (set tu game.applySettings) + moc giu flash do khi
  // bi thuong. hurtFlashTimer cua player chi 0.16s (pose nhan vat) nen UI
  // giu flash rieng ~0.28s ke tu lan trung don cuoi de mat thuong nhin
  // thay; opacity nhay len ngay (khong fade-in) roi mo dan.
  private reduceFlash = false;
  private hurtFlashUntil = 0;
  private chapterCard: HTMLElement;
  private chapterTimerId: number | null = null;
  private liveAnnouncer: HTMLElement;
  // Fix text chat box: o chat thong bao ben trai (thay banner su kien + toast
  // thanh tich). Mac dinh mo tren desktop khong cam ung, thu gon tren cam
  // ung/man hep; trang thai mo/dong + tab dang chon giu nguyen trong run.
  private chatBox: HTMLElement;
  private chatToggle: HTMLElement;
  private chatToggleCaret: HTMLElement;
  private chatUnreadBadge: HTMLElement;
  private chatTabsEl: HTMLElement;
  private chatLogEl: HTMLElement;
  private chatTabBtns: HTMLButtonElement[] = [];
  private chatOpen: boolean;
  private chatTab: ChatTab = 'all';
  private chatUnread: Record<ChatTab, number> = { all: 0, event: 0, reward: 0, system: 0 };
  private chatMessages: { text: string; kind: ChatKind }[] = [];
  private lastChatAt = 0;
  // Audit2 4.1: quy tac lop duy nhat cho vung giua-tren — dialog/panel mo thi
  // an panel muc tieu + prompt E (o chat la HUD nen van hien).
  private overlayOpen = false;
  private buildModeOpen = false;
  private promptNearby = false;
  private narratorShowing = false;
  private noteTimerId: number | null = null;
  private questToastTimerId: number | null = null;
  private stateFadeTimerId: number | null = null;
  /** When set (day/night maps), replaces the WAVE title and remaining-count line */
  clockLabel: string | null = null;
  /** Pass HUD: chuoi su kien day du (chua gom +N), hien o man tam dung */
  clockLabelFull: string | null = null;
  clockSub: string | null = null;
  /** H3: pill ngay/gio ngan (NGÀY n · hh:mm · thoi tiet) + pill dot ngan
   *  (DEM n · CON X QUAI / NUOC t% / arena fallback o syncHUD). */
  dayPill: string | null = null;
  wavePill: string | null = null;
  /** H3: ten vung + dong phu (nguon getMapMeta, game set moi khung). */
  locName: string | null = null;
  locSub: string | null = null;
  /** Day/night maps: text for the rest bar (null hides it) and its button label (null hides the button) */
  restHint: string | null = null;
  restButton: string | null = null;

  private hudOpBadge: HTMLElement;
  private armorFill: HTMLElement;
  private armorValue: HTMLElement;
  private heartsEl: HTMLElement;
  private locNameEl: HTMLElement;
  private locSubEl: HTMLElement;
  private fearRow: HTMLElement;
  private fearFill: HTMLElement;
  private fearLabel: HTMLElement;
  private resolveLabel: HTMLElement;
  private heatRow: HTMLElement;
  private heatFill: HTMLElement;
  private heatLabel: HTMLElement;
  private hungerRow: HTMLElement;
  private hungerFill: HTMLElement;
  private hungerLabel: HTMLElement;
  /** P1-tooltip: bong bong giai thich duy nhat + phan tu dang hover. */
  private tooltipEl: HTMLElement;
  private tooltipTarget: HTMLElement | null = null;
  private tooltipTimer: number | null = null;
  private heartsRowEl: HTMLElement;
  private armorIcoEl: HTMLElement;
  private weaponCapEl: HTMLElement;
  private pantryLine: HTMLElement;
  private leechLine: HTMLElement;
  private hiddenLine: HTMLElement;
  private dashLabel: HTMLElement;
  private ultLabel: HTMLElement;
  private cashValue: HTMLElement;
  private bioRunValue: HTMLElement;
  private honValue: HTMLElement;
  private villageLevelValue: HTMLElement;

  private waveTitle: HTMLElement;
  private waveRemaining: HTMLElement;
  private waveFill: HTMLElement;
  private intermissionBar: HTMLElement;
  private intermissionText: HTMLElement;

  private objectivePanel: HTMLElement;
  private questMenuPanel: HTMLElement;
  private questMenuHeader: HTMLElement;
  private questPips: HTMLElement;
  private questPipCount: HTMLElement;
  private questPipEls: HTMLElement[];
  private questSideLine: HTMLElement;
  private questMenuBody: HTMLElement;
  private questScrollHint: HTMLElement;
  private questMainToggle: HTMLElement;
  private questMainCount: HTMLElement;
  private questMainBody: HTMLElement;
  private questMainSummary: HTMLElement;
  private questMainList: HTMLElement;
  private questSideToggle: HTMLElement;
  private questSideCount: HTMLElement;
  private questSideBody: HTMLElement;
  private questSideList: HTMLElement;
  // Fix text quest menu: trang thai mo/dong giu nguyen trong luc choi — chi
  // doi khi nguoi choi an (khong tu dong khi co thong bao moi hay sync HUD).
  private questMenuOpen = false;
  private questMainOpen = true;
  private questSideOpen = true;
  private objectiveText: HTMLElement;

  private bossPanel: HTMLElement;
  private bossName: HTMLElement;
  private bossHpText: HTMLElement;
  private bossFill: HTMLElement;


  /** H1: thanh EXP full-width (mep duoi) — chi phan hien thi; D2 noi du
   *  lieu that o H6. setExpBar() co gia tri mac dinh nen goi som cung an toan. */
  private expFill: HTMLElement;
  private expLabel: HTMLElement;

  private activeWeaponName: HTMLElement;
  private activeAmmoText: HTMLElement;
  private skillMineCount: HTMLElement;
  private skillCharms: HTMLElement;
  private skillDiaNames: HTMLElement[];
  private skillDias: HTMLButtonElement[];
  private skillDiaNums: (Text | null)[];
  private controlsPanel: HTMLElement;
  private controlsList: HTMLElement;

  private weaponSlots: HTMLElement[];
  private slotNames: HTMLElement[];
  private slotAmmos: HTMLElement[];
  private slotXps: HTMLElement[];
  private slotKeys: HTMLElement[];
  /** Huy hieu Lv goc tren-phai o sung (slot-name bi river-hud an). */
  private slotLvs: HTMLElement[];
  /** Thanh XP + chu XP cua sung dang cam (trong .cap, desktop). */
  private frameXpFill: HTMLElement;
  private frameXpText: HTMLElement;

  private startDialog: HTMLDialogElement;
  private labDialog: HTMLDialogElement;
  private codexDialog: HTMLDialogElement;
  private settingsDialog: HTMLDialogElement;
  private perkDialog: HTMLDialogElement;
  /** Huong C phase 2: dialog dung chung cho draft hoang hon + len cap sung. */
  private framePickDialog: HTMLDialogElement;
  private framePickGrid: HTMLElement;
  private framePickTitle: HTMLElement;
  private framePickBadge: HTMLElement;
  private framePickSubtitle: HTMLElement;
  private armoryDialog: HTMLDialogElement;
  private folkDialog: HTMLDialogElement;
  // NPC/POI P5: muc POI trong bang Dan gap duoc — mac dinh gap o man hinh
  // thap (<=500px cao) de hang dan cuoi van toi duoc khi cuon toi day
  // (muc POI 183px > cua so list 129px o 844x390 nen hang cuoi bi day
  // ra khoi tam cuon). null = chua chon (tinh theo chieu cao luc mo).
  private folkPoiCollapsed: boolean | null = null;
  /** P3 farm chan nuoi: muc chuong trong bang dan co dang gap khong. */
  private folkFarmCollapsed: boolean | null = null;
  /** P6 farm: tab dang chon trong bang Dan ('folk' = dan lang, 'farm' = nong trai). */
  private folkTab: 'folk' | 'farm' = 'folk';
  private rogueDialog: HTMLDialogElement;
  /** FARM P4: dialog menu chon chung (tha giong / ban o sap). */
  private farmDialog: HTMLDialogElement;
  private pauseDialog: HTMLDialogElement;
  private gameOverDialog: HTMLDialogElement;
  private milestoneDialog: HTMLDialogElement;
  private howtoDialog: HTMLDialogElement;

  lightBtn: HTMLButtonElement;
  bgmBtn: HTMLButtonElement;
  muteBtn: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  helpBtn: HTMLButtonElement;
  pauseBtn: HTMLButtonElement;
  hotbarBuildBtn: HTMLButtonElement;
  hotbarShopBtn: HTMLButtonElement;
  hotbarFolkBtn: HTMLButtonElement;
  hotbarRogueBtn: HTMLButtonElement;
  hotbarControlsBtn: HTMLButtonElement;
  hotbarPauseBtn: HTMLButtonElement;
  skipWaveBtn: HTMLButtonElement;
  skillMineBtn: HTMLButtonElement;

  private lastHudCache: Record<string, string> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.damageVignette = this.el('damageVignette');
    this.overdriveVignette = this.el('overdriveVignette');
    this.bulletTimeVignette = this.el('bulletTimeVignette');
    this.chapterCard = this.el('chapterCard');
    this.liveAnnouncer = this.el('liveAnnouncer');
    this.chatBox = this.el('chatBox');
    this.chatToggle = this.el('chatToggle');
    this.chatToggleCaret = this.el('chatToggleCaret');
    this.chatUnreadBadge = this.el('chatUnread');
    this.chatTabsEl = this.el('chatTabs');
    this.chatLogEl = this.el('chatLog');
    this.chatTabBtns = Array.from(this.chatTabsEl.querySelectorAll('.chat-tab'));
    this.chatOpen = window.innerWidth >= 900;
    // H0: cong portrait (C1) — tren thiet bi chi-cam ung hien them dong can
    // ban phim/chuot trong man chan xoay ngang.
    if (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches) {
      document.getElementById('portraitGateTouch')?.removeAttribute('hidden');
    }
    this.chatToggle.addEventListener('click', () => this.toggleChat());
    for (const btn of this.chatTabBtns) {
      btn.addEventListener('click', () => this.setChatTab(btn.dataset.chatTab as ChatTab));
    }
    this.applyChatState();

    this.hudOpBadge = this.el('hudOpBadge');
    this.armorFill = this.el('armorFill');
    this.armorValue = this.el('armorValue');
    this.heartsEl = this.el('hearts');
    this.locNameEl = this.el('locName');
    this.locSubEl = this.el('locSub');
    this.fearRow = this.el('fearRow');
    this.fearFill = this.el('fearFill');
    this.fearLabel = this.el('fearLabel');
    this.resolveLabel = this.el('resolveLabel');
    this.heatRow = this.el('heatRow');
    this.heatFill = this.el('heatFill');
    this.heatLabel = this.el('heatLabel');
    this.hungerFill = this.el('hungerFill');
    this.hungerLabel = this.el('hungerLabel');
    this.pantryLine = this.el('pantryLine');
    this.leechLine = this.el('leechLine');
    this.hiddenLine = this.el('hiddenLine');
    this.dashLabel = this.el('dashLabel');
    this.ultLabel = this.el('ultLabel');
    this.cashValue = this.el('cashValue');
    this.bioRunValue = this.el('bioRunValue');
    this.honValue = this.el('honValue');
    this.villageLevelValue = this.el('villageLevelValue');

    this.waveTitle = this.el('waveTitle');
    this.waveRemaining = this.el('waveRemaining');
    this.waveFill = this.el('waveFill');
    this.intermissionBar = this.el('intermissionBar');
    this.intermissionText = this.el('intermissionText');

    this.objectivePanel = this.el('objectivePanel');
    this.questMenuPanel = this.el('questMenuPanel');
    this.questMenuHeader = this.el('questMenuHeader');
    this.questPips = this.el('questPips');
    this.questPipCount = this.el('questPipCount');
    this.questPipEls = Array.from(this.questPips.querySelectorAll('.quest-pip'));
    this.questSideLine = this.el('questSideLine');
    this.questMenuBody = this.el('questMenuBody');
    this.questScrollHint = this.el('questScrollHint');
    this.questMenuBody.addEventListener('scroll', () => this.updateQuestScrollHint(), { passive: true });
    this.questMainToggle = this.el('questMainToggle');
    this.questMainCount = this.el('questMainCount');
    this.questMainBody = this.el('questMainBody');
    this.questMainSummary = this.el('questMainSummary');
    this.questMainList = this.el('questMainList');
    this.questSideToggle = this.el('questSideToggle');
    this.questSideCount = this.el('questSideCount');
    this.questSideBody = this.el('questSideBody');
    this.questSideList = this.el('questSideList');
    this.questMenuHeader.addEventListener('click', () => this.toggleQuestMenu());
    this.questMainToggle.addEventListener('click', () => this.toggleQuestGroup('main'));
    this.questSideToggle.addEventListener('click', () => this.toggleQuestGroup('side'));
    this.objectiveText = this.el('objectiveText');

    this.bossPanel = this.el('bossPanel');
    this.bossName = this.el('bossName');
    this.bossHpText = this.el('bossHpText');
    this.bossFill = this.el('bossFill');


    this.expFill = this.el('expFill');
    this.expLabel = this.el('expLabel');
    this.setExpBar(1, 0, 150);
    this.activeWeaponName = this.el('activeWeaponName');
    this.activeAmmoText = this.el('activeAmmoText');
    this.skillMineCount = this.el('skillMineCount');
    this.skillCharms = this.el('skillCharms');
    this.skillDiaNames = [0, 1, 2, 3].map((i) => this.el('skillDiaName' + i));
    this.skillDias = Array.from(document.querySelectorAll('.dia[data-slot]')) as HTMLButtonElement[];
    // Huong C phase 2: so thu tu tren o kim cuong (text node dau tien trong
    // <span>) — doi theo phim cua sung dang hien (sung dang cam + 3 ke).
    this.skillDiaNums = this.skillDias.map((d) => d.querySelector('span')?.firstChild as Text | null);
    this.controlsPanel = this.el('controlsPanel');
    // Audit6-fix-ui (R-D#4): vung cuon that la .controls-list (panel gio la
    // flex column, overflow hidden) — lang nghe scroll tren list.
    this.controlsList = this.controlsPanel.querySelector('.controls-list') as HTMLElement;
    this.controlsList.addEventListener('scroll', () => this.updateControlsScrollHint(), { passive: true });
    // Audit2 1.5: nut dong trong panel — tren cam ung, nut cham (ke ca "?")
    // an khi panel mo nen can nut dong rieng de thoat.
    this.el('controlsCloseBtn').addEventListener('click', () => {
      if (!this.controlsPanel.hasAttribute('hidden')) this.toggleControlsHelp();
    });

    this.weaponSlots = Array.from(document.querySelectorAll('.weapon-slot'));
    // Pixel weapon icons drawn in code replace the old vector ones in the HUD slots (same order as the player's weapons)
    buildWeaponIcons();
    const slotOrder = ['PISTOL', 'SHOTGUN', 'RIFLE', 'GRENADE_LAUNCHER', 'FLAMETHROWER', 'TESLA_CANNON', 'RAILGUN', 'MINIGUN', 'ROGUE_SHOTGUN', 'ROGUE_RIFLE', 'ROGUE_DUAL', 'ROGUE_CROSSBOW'];
    this.weaponSlots.forEach((slot, i) => {
      const img = slot.querySelector('img.gun-img') as HTMLImageElement | null;
      const url = weaponIcons[slotOrder[i]];
      if (img && url) {
        img.src = url;
        img.style.imageRendering = 'pixelated';
      }
    });
    this.slotNames = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => this.el(`slotName${i}`));
    this.slotAmmos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => this.el(`slotAmmo${i}`));
    this.slotXps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => this.el(`slotXp${i}`));
    this.slotLvs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => this.el(`slotLv${i}`));
    this.slotKeys = Array.from(document.querySelectorAll('.weapon-slot .slot-key')) as HTMLElement[];
    this.frameXpFill = this.el('frameXpFill');
    this.frameXpText = this.el('frameXpText');
    // P1-tooltip: bong bong duy nhat + cac vung hover tinh (tim/giap/cap
    // sung dang cam); cac vung dong (SỢ/NẮNG/BỤNG, o sung, o kim cuong,
    // bua) gan data-tip trong syncHUD / setSkillCharms.
    this.tooltipEl = this.el('hudTooltip');
    this.hungerRow = this.el('hungerRow');
    this.heartsRowEl = this.heartsEl.closest('.hearts-row') as HTMLElement;
    this.armorIcoEl = document.querySelector('.armor-ico') as HTMLElement;
    this.weaponCapEl = document.querySelector('#skills .cap') as HTMLElement;
    this.bindTooltips();

    this.startDialog = this.el('startDialog') as HTMLDialogElement;
    this.labDialog = this.el('labDialog') as HTMLDialogElement;
    this.codexDialog = this.el('codexDialog') as HTMLDialogElement;
    this.settingsDialog = this.el('settingsDialog') as HTMLDialogElement;
    this.perkDialog = this.el('perkDialog') as HTMLDialogElement;
    this.framePickDialog = this.el('framePickDialog') as HTMLDialogElement;
    this.framePickGrid = this.el('framePickGrid');
    this.framePickTitle = this.el('framePickTitle');
    this.framePickBadge = this.el('framePickBadge');
    this.framePickSubtitle = this.el('framePickSubtitle');
    this.armoryDialog = this.el('armoryDialog') as HTMLDialogElement;
    this.folkDialog = this.el('folkDialog') as HTMLDialogElement;
    this.rogueDialog = this.el('rogueDialog') as HTMLDialogElement;
    this.farmDialog = this.el('farmDialog') as HTMLDialogElement;
    this.pauseDialog = this.el('pauseDialog') as HTMLDialogElement;
    this.gameOverDialog = this.el('gameOverDialog') as HTMLDialogElement;
    this.milestoneDialog = this.el('milestoneDialog') as HTMLDialogElement;
    this.howtoDialog = this.el('howtoDialog') as HTMLDialogElement;

    this.lightBtn = this.el('lightBtn') as HTMLButtonElement;
    this.bgmBtn = this.el('bgmBtn') as HTMLButtonElement;
    this.muteBtn = this.el('muteBtn') as HTMLButtonElement;
    this.settingsBtn = this.el('settingsBtn') as HTMLButtonElement;
    this.helpBtn = this.el('helpBtn') as HTMLButtonElement;
    this.pauseBtn = this.el('pauseBtn') as HTMLButtonElement;
    this.hotbarBuildBtn = this.el('hotbarBuildBtn') as HTMLButtonElement;
    this.hotbarShopBtn = this.el('hotbarShopBtn') as HTMLButtonElement;
    this.hotbarFolkBtn = this.el('hotbarFolkBtn') as HTMLButtonElement;
    this.hotbarRogueBtn = this.el('hotbarRogueBtn') as HTMLButtonElement;
    this.hotbarControlsBtn = this.el('hotbarControlsBtn') as HTMLButtonElement;
    this.hotbarPauseBtn = this.el('hotbarPauseBtn') as HTMLButtonElement;
    this.skipWaveBtn = this.el('skipWaveBtn') as HTMLButtonElement;
    this.skillMineBtn = this.el('skillMineBtn') as HTMLButtonElement;

    this.setupDialogSafety();
    this.setupHudFocusHygiene();
    // Audit2 4.1: bat moi lan dialog mo/dong (thuoc tinh open) hay panel phim
    // an/hien (thuoc tinh hidden) de cap nhat lop phu — khong can sua tung
    // cho mo dialog.
    const overlayObserver = new MutationObserver(() => this.refreshOverlayLayer());
    overlayObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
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
      for (const dlg of [this.armoryDialog, this.folkDialog, this.rogueDialog, this.farmDialog, this.labDialog, this.codexDialog, this.settingsDialog]) {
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

  /** Fix text chat box: khong con banner hien tam thoi nua — giu ngu nghia
   *  "vua co thong bao" (trong 3s) de game.ts:1644 van chong spam tin Me
   *  Nuoc Den khi boss cuoi chua chet. */
  isBannerShowing(): boolean {
    return Date.now() - this.lastChatAt < 3000;
  }

  /** Menu nhiem vu: header hien dem tong tien do; body mo rong hien 2 nhom
   *  (CHINH = muc tieu chuong bat buoc truoc, PHU = nho viec + thu thach
   *  tuy chon sau). Chi render lai danh sach khi key thay doi (cache nhu
   *  checklist cu); trang thai mo/dong khong bi reset khi sync. */
  private renderQuestMenu(
    main: { text: string; checklist?: { label: string; done: boolean }[]; pips: { done: number; total: number } },
    side: { label: string; done: boolean; failed?: boolean }[]
  ): void {
    const ck = main.checklist ?? [];
    const mainDone = ck.filter((c) => c.done).length;
    const sideDone = side.filter((s) => s.done).length;
    // H4: pip tracker — 3 o vang theo pips (checklist hoac dem da qua).
    const pipKey = `${main.pips.done}/${main.pips.total}`;
    if (this.lastHudCache['questPips'] !== pipKey) {
      this.lastHudCache['questPips'] = pipKey;
      this.questPipEls.forEach((el, i) => el.classList.toggle('done', i < main.pips.done));
      this.setCachedText('questPipCount', this.questPipCount, pipKey);
    }
    this.setCachedText('questMainSummary', this.questMainSummary, main.text);
    // H4: dong PHU duoi tracker chinh.
    const sideTxt = side.length > 0 ? `PHỤ: ${sideDone}/${side.length} việc` : '';
    this.setCachedText('questSideLine', this.questSideLine, sideTxt);
    this.questSideLine.toggleAttribute('hidden', !sideTxt);
    const mainKey = ck.map((c) => `${c.done ? '1' : '0'}:${c.label}`).join('|');
    if (this.lastHudCache['questMain'] !== mainKey) {
      this.lastHudCache['questMain'] = mainKey;
      this.questMainList.innerHTML = ck
        .map((c) => `<div class="quest-item${c.done ? ' done' : ''}">${c.done ? '☑' : '☐'} ${c.label}</div>`)
        .join('');
    }
    if (ck.length > 0) {
      this.questMainCount.removeAttribute('hidden');
      this.setCachedText('questMainCount', this.questMainCount, `${mainDone}/${ck.length}`);
    } else {
      this.questMainCount.setAttribute('hidden', '');
    }
    const sideKey = side.map((s) => `${s.failed ? 'F' : s.done ? '1' : '0'}:${s.label}`).join('|');
    if (this.lastHudCache['questSide'] !== sideKey) {
      this.lastHudCache['questSide'] = sideKey;
      this.questSideList.innerHTML = side.length > 0
        ? side.map((s) => `<div class="quest-item${s.done ? ' done' : ''}${s.failed ? ' failed' : ''}">${s.done ? '☑' : s.failed ? '✗' : '•'} ${s.label}</div>`).join('')
        : '<div class="quest-item empty">Chưa có việc phụ — sáng mai dân làng sẽ nhờ.</div>';
    }
    if (side.length > 0) {
      this.questSideCount.removeAttribute('hidden');
      this.setCachedText('questSideCount', this.questSideCount, `${sideDone}/${side.length}`);
    } else {
      this.questSideCount.setAttribute('hidden', '');
    }
    this.applyQuestMenuState();
  }

  private applyQuestMenuState(): void {
    this.questMenuHeader.setAttribute('aria-expanded', String(this.questMenuOpen));
    this.questMenuBody.hidden = !this.questMenuOpen;
    this.questMainToggle.setAttribute('aria-expanded', String(this.questMainOpen));
    this.questMainBody.hidden = !this.questMainOpen;
    this.questSideToggle.setAttribute('aria-expanded', String(this.questSideOpen));
    this.questSideBody.hidden = !this.questSideOpen;
    // Audit5-fix-ui (D#1): menu mo rong thi danh dau body de CSS an banh
    // skill + cap ten sung (de len day panel o ca 2 co).
    document.body.classList.toggle('quest-open', this.questMenuOpen);
    this.updateQuestScrollHint();
  }

  /** Audit5-fix-ui (D#1): hint cuon cho body menu nhiem vu — hien khi
   *  menu mo ma body con noi dung phia duoi (nhom PHU duoi fold). */
  private updateQuestScrollHint(): void {
    const b = this.questMenuBody;
    const moreBelow = this.questMenuOpen && b.scrollHeight > b.clientHeight + 4 && b.scrollTop + b.clientHeight < b.scrollHeight - 4;
    this.questScrollHint.hidden = !moreBelow;
  }

  toggleQuestMenu(): void {
    this.questMenuOpen = !this.questMenuOpen;
    this.applyQuestMenuState();
  }

  toggleQuestGroup(which: 'main' | 'side'): void {
    if (which === 'main') this.questMainOpen = !this.questMainOpen;
    else this.questSideOpen = !this.questSideOpen;
    this.applyQuestMenuState();
  }

  /** H5: icon an da deo duoi banh skill (bi dong, khong bam) — ten ngan.
   *  P1-tooltip: moi an co data-tip ten + tac dung (lay tu CHARMS o game.ts). */
  setSkillCharms(charms: { name: string; desc: string }[]): void {
    const key = charms.map((c) => c.name).join('|');
    if (this.lastHudCache['skillCharms'] === key) return;
    this.lastHudCache['skillCharms'] = key;
    this.skillCharms.textContent = '';
    for (const c of charms) {
      const s = document.createElement('span');
      s.className = 'skill-charm';
      s.textContent = c.name;
      s.dataset.tip = `${c.name}\n${c.desc}`;
      this.skillCharms.appendChild(s);
    }
  }

  /** O chat thong bao: them 1 tin vao lich su (toi da 60 tin). Tin moi chi
   *  tu cuon xuong day khi dang hien (o chat mo + tab dang chon khop loai);
   *  neu khong thi tang so chua doc tren tab cua loai do + tab TAT CA. */
  /** BetaUI (loi 1): pin log xuong day roi can lai de tin tren cung khong
   *  bi cat nua o mep tren. scroll-snap CSS khong can duoc o day toi da
   *  (vi tri max tu no la 1 diem snap) nen can bang tay: tim tin dau tien
   *  nhin thay, neu dau tin nam tren mep tren vung cuon thi cuon len cho
   *  dau tin trung mep tren (tin moi nhat co the bi cat o day toi da
   *  (cut - 6)px — muc do chuan cua log cuon, cuon xuong 1 nac la doc du).
   *  Can trung MEP TREN cua log (sr.top), KHONG phai mep co padding
   *  (sr.top + 6): padding 6px > gap 3px giua cac tin nen can theo mep
   *  padding luon lo 3px cua tin truoc thanh "tin tren cung bi cat". */
  private pinChatLog(): void {
    const log = this.chatLogEl;
    log.scrollTop = log.scrollHeight;
    const top = log.scrollTop;
    if (top <= 0) return;
    const sr = log.getBoundingClientRect();
    const edge = sr.top;
    for (const child of Array.from(log.children)) {
      const el = child as HTMLElement;
      if (el.classList.contains('chat-empty')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom <= edge) continue;
      if (r.top >= edge) break;
      log.scrollTop = top - (edge - r.top);
      break;
    }
  }

  chatLog(text: string, kind?: ChatKind): void {
    const k = kind ?? classifyChatKind(text);
    this.chatMessages.push({ text, kind: k });
    if (this.chatMessages.length > 60) this.chatMessages.shift();
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const div = document.createElement('div');
    div.className = `chat-msg chat-msg-${k}`;
    div.dataset.kind = k;
    div.textContent = `[${time}] ${text}`;
    this.chatLogEl.appendChild(div);
    // A4-HUD (A13): trim 60 tin nhung giu lai dong trang thai trong.
    while (this.chatLogEl.children.length > 60) {
      const first = this.chatLogEl.firstElementChild as HTMLElement | null;
      if (!first) break;
      if (first.classList.contains('chat-empty') && first.nextElementSibling) {
        this.chatLogEl.removeChild(first.nextElementSibling);
      } else {
        this.chatLogEl.removeChild(first);
      }
    }
    this.lastChatAt = Date.now();
    const seen = this.chatOpen && (this.chatTab === 'all' || this.chatTab === k);
    if (!seen) {
      this.chatUnread[k]++;
      this.chatUnread.all++;
    }
    this.applyChatFilter();
    this.updateChatBadges();
    if (seen) this.pinChatLog();
  }

  private applyChatFilter(): void {
    const tab = this.chatTab;
    let visible = 0;
    for (const child of Array.from(this.chatLogEl.children)) {
      const el = child as HTMLElement;
      // A4-HUD (A13): dong trang thai trong khong dem vao so tin hien.
      if (el.classList.contains('chat-empty')) continue;
      const show = tab === 'all' || el.dataset.kind === tab;
      el.style.display = show ? '' : 'none';
      if (show) visible++;
    }
    // A4-HUD (A13): tab khong co tin nao thi hien dong trang thai trong
    // thay vi de log trong tron (nhat la tab THUONG dau run).
    let empty = this.chatLogEl.querySelector('.chat-empty') as HTMLElement | null;
    if (visible === 0) {
      if (!empty) {
        empty = document.createElement('div');
        empty.className = 'chat-empty';
        this.chatLogEl.appendChild(empty);
      }
      empty.textContent =
        tab === 'all'
          ? 'Chưa có tin nhắn nào.'
          : tab === 'reward'
            ? 'Chưa có tin thưởng nào.'
            : tab === 'event'
              ? 'Chưa có tin sự kiện nào.'
              : 'Chưa có tin hệ thống nào.';
      empty.style.display = '';
    } else if (empty) {
      empty.remove();
    }
  }

  private updateChatBadges(): void {
    const total = this.chatUnread.all;
    this.chatUnreadBadge.hidden = total === 0;
    this.chatUnreadBadge.textContent = total > 99 ? '99+' : String(total);
    for (const btn of this.chatTabBtns) {
      const tab = btn.dataset.chatTab as ChatTab;
      const badge = btn.querySelector('.chat-tab-badge') as HTMLElement | null;
      if (!badge) continue;
      const n = this.chatUnread[tab];
      badge.hidden = n === 0;
      badge.textContent = n > 99 ? '99+' : String(n);
    }
  }

  private applyChatState(): void {
    this.chatToggle.setAttribute('aria-expanded', String(this.chatOpen));
    this.chatToggleCaret.textContent = this.chatOpen ? '▾' : '▸';
    this.chatBox.classList.toggle('chat-open', this.chatOpen);
    // Rescan-fix-ui (R-D#2/R-D#3): danh dau body de CSS xu ly chong lan
    // khi chat mo — an the Meo (R-D#2) + doi hop nghi sang phai o man
    // thap (R-D#3). Moi doi chatOpen deu qua applyChatState nen class
    // luon dong bo (ke ca mo chat tu showEventBanner luc chap toi).
    document.body.classList.toggle('chat-open', this.chatOpen);
    this.chatTabsEl.hidden = !this.chatOpen;
    this.chatLogEl.hidden = !this.chatOpen;
    if (this.chatOpen) {
      // Mo ra la da xem het (log hien truoc mat) — xoa so chua doc.
      this.chatUnread = { all: 0, event: 0, reward: 0, system: 0 };
      this.updateChatBadges();
      // A4-HUD (A13): mo chat tren tab trong thi hien dong trang thai.
      this.applyChatFilter();
      this.pinChatLog();
    }
  }

  toggleChat(): void {
    this.chatOpen = !this.chatOpen;
    this.applyChatState();
  }

  setChatTab(tab: ChatTab): void {
    if (tab === this.chatTab) return;
    this.chatTab = tab;
    for (const btn of this.chatTabBtns) {
      const active = btn.dataset.chatTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    // Chuyen sang tab la da xem tin cua tab do (tab TAT CA xem het).
    this.chatUnread[tab] = 0;
    if (tab === 'all') this.chatUnread = { all: 0, event: 0, reward: 0, system: 0 };
    this.applyChatFilter();
    this.updateChatBadges();
    this.pinChatLog();
  }

  /** Run moi: lich su chat bat dau lai tu dau (nhu banner cu). */
  clearChat(): void {
    this.chatMessages = [];
    this.chatLogEl.replaceChildren();
    this.chatUnread = { all: 0, event: 0, reward: 0, system: 0 };
    this.updateChatBadges();
    // A4-HUD (A13): run moi log trong — hien dong trang thai neu tab dang trong.
    this.applyChatFilter();
  }

  // Fix text chat box: banner su kien cu chi hien vai giay roi mat — gio moi
  // thong bao deu vao lich su chat ben trai (giu nguyen chu ky de 153 caller
  // + callback showBanner khong doi). durationMs khong con y nghia (tin o
  // lai trong lich su toi da 60 tin) nhung giu tham so de khoi sua call site.
  showEventBanner(text: string, durationMs: number = 3200, openChat = false): void {
    void durationMs;
    // Audit4-fix-menu (loi B17): tin chap toi/diem dem o 844 de bi bo lo vi
    // chat mac dinh thu gon — mo chat 1 lan khi tin nay toi (chi call site
    // chap toi truyen true). Neu phu de dang hien thi CSS H9 van an chat
    // tam thoi; dong dialog phuoc xong chat hien lai.
    if (openChat && !this.chatOpen) {
      this.chatOpen = true;
      this.applyChatState();
    }
    this.chatLog(text);
  }

  /** Fix text chat box: khong con timer banner de tam dung — tin o lai trong
   *  lich su chat nen dialog phuoc mo khong lam mat thong bao. Giu phuong
   *  thuc de game.ts (dialog phuoc) khong doi. */
  pauseEventBanner(): void {}

  /** Fix text chat box: xem pauseEventBanner — khong con gi de tiep tuc. */
  resumeEventBanner(): void {}

  /** Audit2 4.1: co panel/dialog nao dang mo khong — dialog (dialog[open]),
   *  bang phim tat (aside, khong phai dialog) hay menu xay (game bao qua
   *  setBuildModeOpen). Dung gia tri cache de goi moi khung (renderTextOverlay)
   *  khong ton querySelector; cache duoc cap nhat boi refreshOverlayLayer. */
  isOverlayOpen(): boolean {
    return this.overlayOpen;
  }

  /** Audit2 4.1: 1 quy tac lop duy nhat cho vung giua-tren — dialog/panel mo
   *  thi an panel muc tieu (CSS body.overlay-open) + prompt E (game kiem tra
   *  isOverlayOpen truoc khi ve). O chat la HUD nen van hien (lich su khong
   *  mat khi panel mo — khac banner cu phai tam dung timer). */
  refreshOverlayLayer(): void {
    // Fix verify3 wart3: the chuong (mo dau run/binh minh/chap toi) cung la
    // panel — tinh vao overlay-open de panel muc tieu an trong luc the hien,
    // tranh chong len nhau o dau man hinh portrait.
    const open = this.isAnyModalOpen() || !this.controlsPanel.hasAttribute('hidden') || this.buildModeOpen || !this.chapterCard.hasAttribute('hidden');
    if (open === this.overlayOpen) return;
    this.overlayOpen = open;
    document.body.classList.toggle('overlay-open', open);
  }

  /** Audit2 4.1: game bao khi menu xay (C) bat/tat — buildMode khong phai
   *  dialog nen UI khong tu biet duoc. */
  setBuildModeOpen(open: boolean): void {
    if (open === this.buildModeOpen) return;
    this.buildModeOpen = open;
    // Audit2 1.6: danh dau body de CSS an nut cham phu khi dang xay.
    document.body.classList.toggle('build-mode', open);
    this.refreshOverlayLayer();
  }

  /** Audit2 4.1 (Fix text quest menu): co prompt E gan do thi chi danh dau
   *  body (de CSS khac dung neu can); menu nhiem vu do user an mo thi KHONG
   *  tu thu lai — trang thai mo/dong giu nguyen. */
  setPromptNearby(nearby: boolean): void {
    if (nearby === this.promptNearby) return;
    this.promptNearby = nearby;
    document.body.classList.toggle('prompt-nearby', nearby);
  }

  /** Fix text: thoai Ba Ngoai dang hien thi danh dau body (de CSS an pill
   *  chat thu gon tren portrait) — game set moi khung o ca 2 map de class
   *  khong ket khi roi lang (arena khong co thoai). */
  setNarratorShowing(showing: boolean): void {
    if (showing === this.narratorShowing) return;
    this.narratorShowing = showing;
    document.body.classList.toggle('narrator-showing', showing);
    // BetaUI (loi 1): tin toi luc phu de dang che chat (display:none) thi
    // lenh pin scrollTop = scrollHeight khong co tac dung, scrollTop ket
    // o gia tri cu — tin moi nhat bi cat o day (do duoc: ket 92px, tin
    // moi chi thay 3px). Phu de tat thi pin lai xuong day (snap can dong
    // tren cung theo tin).
    if (!showing && this.chatOpen) this.pinChatLog();
  }

  /** The chuyen chuong/ngay kieu truyen tranh: khung pixel, chu to, mo vao/ra nhe. */
  /** Man loading khi xuong ghe / choi lai: hien truoc khi sinh map (dong bo) de
   *  nguoi choi thay game dang lam viec chu khong phai dung hinh. */
  showRunLoading(label: string) {
    const el = this.el('runLoading');
    const t = el.querySelector('.run-loading-label');
    if (t) t.textContent = label;
    el.removeAttribute('hidden');
    // P1 polish: fade menu→game — den len ngay (the loading z-index cao
    // hon nen van thay chu loading tren nen den), mo ra o hideRunLoading.
    this.showStateFade();
  }

  hideRunLoading() {
    this.el('runLoading').setAttribute('hidden', '');
    // P1 polish: mo fade ra de lo game (0,4s, khong chan input).
    this.hideStateFade();
  }

  // A434: the chuong dem 4,5 -> 3,5s (che giua man hinh dung luc combat dem bat dau).
  showChapterCard(kicker: string, title: string, sub: string, durationMs: number = 3500) {    const card = this.chapterCard;
    // Audit2 1.2: dung doc thi the chuong chi hien 2,2s (mac dinh 3,5s che 1/4
    // man hinh 390px); man ngang/desktop giu nguyen.
    if (window.innerWidth <= 480 && window.innerHeight > window.innerWidth) durationMs = Math.min(durationMs, 2200);
    this.el('chapterCardKicker').textContent = kicker;
    this.el('chapterCardTitle').textContent = title;
    this.el('chapterCardSub').textContent = sub;
    card.classList.remove('leaving');
    card.removeAttribute('hidden');
    // Fix verify3 wart3: the hien la overlay mo — an banner + panel muc tieu.
    this.refreshOverlayLayer();
    this.announce(title + '. ' + sub);
    if (this.chapterTimerId !== null) window.clearTimeout(this.chapterTimerId);
    this.chapterTimerId = window.setTimeout(() => {
      card.classList.add('leaving');
      this.chapterTimerId = window.setTimeout(() => {
        card.setAttribute('hidden', '');
        card.classList.remove('leaving');
        // Fix verify3 wart3: the an han la overlay dong — banner hien lai + dem gio tiep.
        this.refreshOverlayLayer();
      }, 450);
    }, durationMs);
  }

  /** Journal page card; stays longer for new discoveries so it can actually be read. */
  showNoteCard(title: string, text: string, isNew: boolean, found: number, total: number, metaLabel?: string) {
    this.el('noteCardMeta').textContent = (metaLabel ?? (isNew ? `Sổ tay · trang mới ${found}/${total}` : 'Sổ tay · đã đọc')) + ' · bấm để tắt';
    this.el('noteCardTitle').textContent = title;
    this.el('noteCardText').textContent = text;
    const card = this.el('noteCard');
    card.removeAttribute('hidden');
    this.announce(`${title}. ${text}`);
    if (this.noteTimerId !== null) window.clearTimeout(this.noteTimerId);
    // A#16: 9s -> 4,5s (the tung che 1/3 man hinh luc boss fight) + bam de tat.
    this.noteTimerId = window.setTimeout(() => card.setAttribute('hidden', ''), isNew ? 4500 : 3500);
    card.onclick = () => {
      if (this.noteTimerId !== null) window.clearTimeout(this.noteTimerId);
      card.setAttribute('hidden', '');
    };
  }

  showAchievementToast(ach: AchievementDef): void {
    // Huy hieu la phan thuong (ngoc trai) — vao tab THUONG cua o chat.
    this.chatLog(`🏅 HUY HIỆU MỚI: ${ach.name} · +${ach.rewardShards} NGỌC TRAI`, 'reward');
  }

  /** P1 polish: toast nhiem vu moi — the vang noi giua-tren, tu tat sau
   *  4,5s, bam de tat (mau showNoteCard). Chi them phan hoi thi giac,
   *  khong doi noi dung quest. */
  showQuestToast(title: string, text: string): void {
    this.el('questToastMeta').textContent = 'Nhiệm vụ mới · bấm để tắt';
    this.el('questToastTitle').textContent = title;
    this.el('questToastText').textContent = text;
    const card = this.el('questToast');
    card.removeAttribute('hidden');
    this.announce(`Nhiệm vụ mới: ${title}. ${text}`);
    if (this.questToastTimerId !== null) window.clearTimeout(this.questToastTimerId);
    this.questToastTimerId = window.setTimeout(() => card.setAttribute('hidden', ''), 4500);
    card.onclick = () => {
      if (this.questToastTimerId !== null) window.clearTimeout(this.questToastTimerId);
      card.setAttribute('hidden', '');
    };
  }

  /** P1 polish: fade menu→game — lop den phu man hinh. showRunLoading goi
   *  showStateFade (den len ngay lap tuc, truoc khi sinh map dong bo —
   *  khong the animate mo vao vi gen map chan main thread), hideRunLoading
   *  goi hideStateFade (mo ra 0,4s). Lop khong bao gio chan input
   *  (pointer-events:none). Ton trong prefers-reduced-motion. */
  showStateFade(): void {
    const el = this.el('stateFade');
    if (this.stateFadeTimerId !== null) window.clearTimeout(this.stateFadeTimerId);
    el.classList.add('no-anim');
    el.classList.add('on');
    el.removeAttribute('hidden');
    void el.offsetWidth; // reflow de class no-anim co hieu luc truoc khi go
    el.classList.remove('no-anim');
  }

  hideStateFade(): void {
    const el = this.el('stateFade');
    if (el.hasAttribute('hidden')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.classList.remove('on');
      el.setAttribute('hidden', '');
      return;
    }
    el.classList.remove('on');
    if (this.stateFadeTimerId !== null) window.clearTimeout(this.stateFadeTimerId);
    this.stateFadeTimerId = window.setTimeout(() => el.setAttribute('hidden', ''), 450);
  }

  /** H8 2.3: bang phim tat (H) co dang mo khong — game dung de an thoai
   *  Ba Ngoai trong luc panel mo (thoai khong bi panel che/de vien). */
  isControlsHelpOpen(): boolean {
    return !this.controlsPanel.hasAttribute('hidden');
  }

  toggleControlsHelp(): boolean {
    const isHidden = this.controlsPanel.hasAttribute('hidden');
    let opened: boolean;
    if (isHidden) {
      this.controlsPanel.removeAttribute('hidden');
      this.helpBtn.setAttribute('aria-expanded', 'true');
      opened = true;
    } else {
      this.controlsPanel.setAttribute('hidden', '');
      this.helpBtn.setAttribute('aria-expanded', 'false');
      opened = false;
    }
    // Audit2 4.1: panel phim mo thi an banner + checklist + prompt.
    this.refreshOverlayLayer();
    this.updateControlsScrollHint();
    return opened;
  }

  /** Audit5-fix-ui (D#6): hint cuon cho bang phim — hien khi panel mo ma
   *  con hang phia duoi (o 844 H/Esc duoi fold), an khi cuon toi day. */
  private updateControlsScrollHint(): void {
    // Audit6-fix-ui (R-D#4): do tren .controls-list (vung cuon that) thay
    // vi panel — panel gio la flex column khong cuon nua.
    const p = this.controlsList;
    const hint = this.el('controlsScrollHint');
    const open = !this.controlsPanel.hasAttribute('hidden');
    const moreBelow = open && p.scrollHeight > p.clientHeight + 4 && p.scrollTop + p.clientHeight < p.scrollHeight - 4;
    hint.hidden = !moreBelow;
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

  // P0: game.applySettings goi moi khi doi cai dat — flash do khi bi thuong
  // mo hon (khong tat han de van biet minh vua trung don), pulse mau thap
  // chi giu mo nhe khong nhap.
  setReduceFlash(b: boolean) {
    this.reduceFlash = b;
  }

  private setCachedText(key: string, el: HTMLElement, text: string) {
    if (this.lastHudCache[key] !== text) {
      this.lastHudCache[key] = text;
      el.textContent = text;
    }
  }

  /** P1-tooltip: dat data-tip co cache (nhu setCachedText) — dong 1 la
   *  tieu de, cac dong sau la giai thich, tach nhau bang '\n'. */
  private setTip(key: string, el: HTMLElement, tip: string) {
    if (this.lastHudCache[key] !== tip) {
      this.lastHudCache[key] = tip;
      el.dataset.tip = tip;
    }
  }

  /** P1-tooltip: lang nghe hover toan cuc (uy quyen) — bat ca phan tu
   *  render dong (o sung, bua, vat pham kho) ma khong can gan rieng
   *  tung cho. Hien cham 350ms nhu title goc de khong nhap nhay khi
   *  lia chuot ngang HUD. */
  private bindTooltips() {
    document.addEventListener('mouseover', (e) => {
      const t = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (!t) return;
      if (this.tooltipTarget === t && this.tooltipEl.classList.contains('show')) return;
      this.showTooltip(t);
    });
    document.addEventListener('mouseout', (e) => {
      const cur = this.tooltipTarget;
      if (!cur) return;
      const rel = e.relatedTarget as Node | null;
      if (!rel || !cur.contains(rel)) this.hideTooltip();
    });
    // An khi cuon / bam / doi co man hinh — vi tri neo theo rect cu se sai.
    // Chi an khi vung cuon CHUA phan tu dang hover (vd cuon kho lam hang
    // sung troi khoi cho) hoac cuon ca trang; log chat tu cuon khi co tin
    // moi khong duoc an tooltip HUD.
    document.addEventListener(
      'scroll',
      (e) => {
        const cur = this.tooltipTarget;
        if (!cur) return;
        const scroller = e.target as Node;
        if (scroller === document || (scroller instanceof Node && scroller.contains(cur))) this.hideTooltip();
      },
      true
    );
    document.addEventListener('pointerdown', () => this.hideTooltip(), true);
    window.addEventListener('resize', () => this.hideTooltip());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.hideTooltip();
    });
  }

  private showTooltip(el: HTMLElement) {
    this.tooltipTarget = el;
    // Dialog showModal() nam o top layer — tooltip o body se bi ve duoi
    // dialog. Chuyen tooltip vao dialog dang mo khi hover noi dung dialog.
    const dlg = el.closest('dialog');
    if (dlg) {
      if (this.tooltipEl.parentElement !== dlg) dlg.appendChild(this.tooltipEl);
    } else if (this.tooltipEl.parentElement !== document.body) {
      document.body.appendChild(this.tooltipEl);
    }
    if (this.tooltipTimer !== null) window.clearTimeout(this.tooltipTimer);
    this.tooltipTimer = window.setTimeout(() => {
      this.tooltipTimer = null;
      if (this.tooltipTarget !== el) return;
      const tip = el.dataset.tip;
      if (!tip) return;
      const lines = tip.split('\n');
      this.tooltipEl.textContent = '';
      const title = document.createElement('span');
      title.className = 'tip-title';
      title.textContent = lines[0] ?? '';
      this.tooltipEl.appendChild(title);
      for (const line of lines.slice(1)) {
        const s = document.createElement('span');
        s.className = 'tip-line';
        s.textContent = line;
        this.tooltipEl.appendChild(s);
      }
      this.tooltipEl.classList.add('show');
      this.positionTooltip(el);
    }, 350);
  }

  private hideTooltip() {
    if (this.tooltipTimer !== null) {
      window.clearTimeout(this.tooltipTimer);
      this.tooltipTimer = null;
    }
    this.tooltipTarget = null;
    this.tooltipEl.classList.remove('show');
  }

  /** P1-tooltip: dat bong bong duoi phan tu hover; neu khong du cho
   *  duoi thi lat len tren; kep trai/phai trong viewport 8px. */
  private positionTooltip(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const tip = this.tooltipEl;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let top = r.bottom + 8;
    if (top + th > vh - 8) top = r.top - 8 - th;
    if (top < 8) top = 8;
    let left = r.left;
    if (left + tw > vw - 8) left = Math.max(8, r.right - tw);
    if (left < 8) left = 8;
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
  }

  /** P1-tooltip: noi dung tooltip cho 1 khung sung — ten + cap + chi so
   *  goc (frameBaseLine, cung dinh dang voi la draft) + sat thuong thuc
   *  sau nhanh (chi khi nhanh doi dmg) + mo ta goc cua sung. */
  private frameTipText(frameId: WeaponFrameId, level: number, picks: readonly string[], cfg: WeaponConfig): string {
    const lines = [`${cfg.name} · Lv.${level}${level >= 5 ? ' · THỨC TỈNH' : ''}`, frameBaseLine(frameId)];
    const stats = computeFrameStats(frameId, picks);
    if (stats.dmgMult !== 1) {
      const pellets = cfg.bulletsPerShot > 1 ? `×${cfg.bulletsPerShot}` : '';
      lines.push(`Sát thương thực: ${Math.round(cfg.damage * stats.dmgMult)}${pellets} dmg/viên (nhánh đã chọn)`);
    }
    lines.push(cfg.description);
    return lines.join('\n');
  }

  syncHUD(
    player: Player,
    terrain: TerrainManager,
    spawner: WaveSpawner,
    activeZombiesCount: number,
    activeBoss: Zombie | null,
    bioEarnedRun: number,
    hon = 0,
    villageLevel = 1,
    riverObjective?: { text: string; checklist?: { label: string; done: boolean }[]; pips: { done: number; total: number } } | null,
    sideQuests?: { label: string; done: boolean; failed?: boolean }[],
    survival?: { fear: number; heat: number; hunger: number; resolve: string; leeches: number; hidden: boolean; pantry: { CA: number; GAO: number; TRUNG: number; RAU: number } } | null
  ) {
    this.setCachedText('opBadge', this.hudOpBadge, player.operator.name);
    // P1-tooltip: muc dang hover bi an giua chung (vd SỢ tut xuong 0) thi
    // an bong bong theo — khong doi mouseout.
    if (this.tooltipTarget) {
      const t = this.tooltipTarget;
      if (!t.isConnected || t.hasAttribute('hidden') || getComputedStyle(t).display === 'none') this.hideTooltip();
    }
    const portraitKey = `portrait_${player.operator.id}`;
    if (this.lastHudCache['opPortrait'] !== portraitKey) {
      this.lastHudCache['opPortrait'] = portraitKey;
      const pImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (pImg) pImg.src = folkPortraits[player.operator.id] ?? `/assets/ui/portrait_${player.operator.id.toLowerCase()}.png`;
    }

    const armorPctStr = `${(player.maxArmor > 0 ? Math.max(0, Math.min(100, (player.armor / player.maxArmor) * 100)) : 0).toFixed(1)}%`;
    if (this.lastHudCache['armorW'] !== armorPctStr) {
      this.lastHudCache['armorW'] = armorPctStr;
      this.armorFill.style.width = armorPctStr;
    }
    this.setCachedText('armor', this.armorValue, `${Math.ceil(player.armor)} / ${player.maxArmor}`);
    // P1-tooltip: ao toi — giap hien tai + cach va lai.
    this.setTip(
      'tipArmor',
      this.armorIcoEl,
      `Áo tơi\n${Math.ceil(player.armor)} / ${player.maxArmor} giáp — hứng đòn thay cho máu.\nVá lại ở ghe hàng: Áo tơi chắn đòn $65 (vá thêm 50 giáp).`
    );

    const hpPct = Math.max(0, Math.min(100, (player.health / player.maxHealth) * 100));
    // H2: tim mau DOM — 8 tim co dinh, 1 tim = 1/8 mau toi da; tim le la
    // nua tim khi HP le (phan HP con lai trong o tim > 0 nhung chua day).
    // So HP chinh xac khong hien nua (mockup v5 chi co tim).
    const heartV = player.maxHealth / 8;
    let fullHearts = 0;
    let halfHearts = 0;
    for (let i = 0; i < 8; i++) {
      const slot = player.health - i * heartV;
      if (slot >= heartV) fullHearts++;
      else if (slot > 0) halfHearts++;
    }
    const heartKey = `${fullHearts}/${halfHearts}`;
    if (this.lastHudCache['hearts'] !== heartKey) {
      this.lastHudCache['hearts'] = heartKey;
      let heartsHtml = '';
      for (let i = 0; i < 8; i++) {
        heartsHtml += `<span class="heart ${i < fullHearts ? 'full' : i < fullHearts + halfHearts ? 'half' : 'empty'}">♥</span>`;
      }
      this.heartsEl.innerHTML = heartsHtml;
    }
    // P0: mau thap (<=30%, cung nguong tieng tim dap + pulse vignette) thi
    // tim day/nua tim nhap nhay 0.75s/nhip; dat ngoai cache heartKey vi
    // hpPct qua nguong 30% chua chac doi so tim day/nua.
    this.heartsEl.classList.toggle('blink', hpPct <= 30 && !player.isDead);
    // P1-tooltip: tim mau — so mau chinh xac (HUD chi hien tim).
    this.setTip('tipHearts', this.heartsRowEl, `Sinh lực\n${Math.ceil(player.health)} / ${player.maxHealth} máu`);

    // H2: 3 chi so sinh ton DOM (SỢ/NẮNG/BỤNG) — giu logic hien/an +
    // nguong mau cua canvas cu: SỢ chi hien khi fear > 1; NẮNG chi hien
    // khi heat > 1 && fear <= 1; BỤNG luon hien. Nhip mau (hunger < 25,
    // heat > 85) bang animation CSS thay vi runClock.
    if (survival) {
      const fearW = `${Math.max(0, Math.min(100, survival.fear)).toFixed(1)}%`;
      if (this.lastHudCache['fearW'] !== fearW) {
        this.lastHudCache['fearW'] = fearW;
        this.fearFill.style.width = fearW;
      }
      this.fearRow.toggleAttribute('hidden', survival.fear <= 1);
      this.fearFill.classList.toggle('high', survival.fear > 65);
      this.fearLabel.classList.toggle('danger', survival.fear > 65);
      // A#17: so hien ro khi so cao — truoc day chi co thanh khong so, An Lang
      // vo hinh. Nhan mac dinh "SỢ" (trong HTML) giu nguyen khi so thap.
      this.setCachedText('fearLabel', this.fearLabel, survival.fear > 65 ? `SỢ ${Math.round(survival.fear)}` : 'SỢ');
      const resolveTxt = survival.resolve === 'GAN' ? 'GAN LÌ' : survival.resolve === 'HOANG' ? 'HOẢNG LOẠN' : '';
      this.setCachedText('resolve', this.resolveLabel, resolveTxt);
      this.resolveLabel.hidden = !resolveTxt;
      this.resolveLabel.classList.toggle('calm', survival.resolve === 'GAN');
      // P1-tooltip: SỢ — tang/giam + nguong run tay + thu y chi o 100.
      const resolveTip =
        survival.resolve === 'HOANG'
          ? 'Đang HOẢNG LOẠN tới sáng: ngắm run, bắn yếu.'
          : survival.resolve === 'GAN'
            ? 'Đang GAN LÌ tới sáng: không còn sợ, bắn mạnh hơn, hồi máu chậm.'
            : '';
      this.setTip(
        'tipFear',
        this.fearRow,
        [
          'SỢ — Nỗi sợ',
          `Đang sợ ${Math.round(survival.fear)}/100.`,
          'Tăng trong bóng tối, giảm dưới ánh sáng và khi ở gần chó Mực.',
          'Trên 65: tay run, ngắm lệch.',
          'Đạt 100: thử ý chí — HOẢNG LOẠN (ngắm run, bắn yếu) hoặc GAN LÌ (hết sợ, bắn mạnh, hồi máu chậm) tới sáng.',
          resolveTip,
        ]
          .filter(Boolean)
          .join('\n')
      );
      const heatW = `${Math.max(0, Math.min(100, survival.heat)).toFixed(1)}%`;
      if (this.lastHudCache['heatW'] !== heatW) {
        this.lastHudCache['heatW'] = heatW;
        this.heatFill.style.width = heatW;
      }
      this.heatRow.toggleAttribute('hidden', !(survival.heat > 1 && survival.fear <= 1));
      this.heatFill.classList.toggle('blink', survival.heat > 85);
      this.heatLabel.classList.toggle('danger', survival.heat > 85);
      // P1-tooltip: NẮNG — cach ha nhiet + nguong cham dan / say nang.
      this.setTip(
        'tipHeat',
        this.heatRow,
        [
          'NẮNG — Say nắng',
          `Đang nóng ${Math.round(survival.heat)}/100.`,
          'Phơi nắng trưa thì nóng dần; vào bóng râm hoặc xuống nước để hạ nhiệt.',
          'Trên 60: chạy chậm dần. Trên 85: say nắng, mất 2 máu mỗi giây, Ma Nắng hiện ra.',
        ].join('\n')
      );
      const hungerW = `${Math.max(0, Math.min(100, survival.hunger)).toFixed(1)}%`;
      if (this.lastHudCache['hungerW'] !== hungerW) {
        this.lastHudCache['hungerW'] = hungerW;
        this.hungerFill.style.width = hungerW;
      }
      this.hungerFill.classList.toggle('blink', survival.hunger < 25);
      this.hungerLabel.classList.toggle('danger', survival.hunger < 25);
      // P1-tooltip: BỤNG — nguong doi / doi la + cach an no lai.
      this.setTip(
        'tipHunger',
        this.hungerRow,
        [
          'BỤNG — Đói',
          `Đang no ${Math.round(survival.hunger)}/100.`,
          'Dưới 25: bụng cồn cào. Hết sạch: đói lả, mất 2 máu mỗi 2 giây.',
          'Ăn cá, gạo, trứng, rau, dừa để no lại.',
        ].join('\n')
      );
      const p = survival.pantry;
      const pantryTxt = p.CA + p.GAO + p.TRUNG + p.RAU > 0 ? `Bếp: ${p.CA} cá · ${p.GAO} gạo · ${p.TRUNG} trứng${p.RAU ? ` · ${p.RAU} rau` : ''}` : '';
      this.setCachedText('pantry', this.pantryLine, pantryTxt);
      this.pantryLine.toggleAttribute('hidden', !pantryTxt);
      const leechTxt = survival.leeches > 0 ? `🩸 Đỉa bám: ${survival.leeches} con · lên bờ hoặc hơ đuốc để gỡ` : '';
      this.setCachedText('leech', this.leechLine, leechTxt);
      this.leechLine.toggleAttribute('hidden', !leechTxt);
      this.hiddenLine.toggleAttribute('hidden', !survival.hidden);
    }

    // P0: flash do khi bi thuong + pulse do khi mau thap (<=30%, cung
    // nguong tieng tim dap o game.ts). Thu tu uu tien: flash bi thuong >
    // pulse mau thap > tat. Flash uu tien trung don moi nhat: hurtFlashTimer
    // chi 0.16s nen giu them 280ms, opacity nhay len ngay roi mo dan (truoc
    // day transition 0.16s ease-out lam flash chua kip len da tat — goc anh
    // chi do hon nen ~1 diem). Pulse 0.75s/nhip, dong bo nhip tim dap.
    // reduceFlash: flash mo hon, pulse chi giu mo nhe khong nhap.
    const nowMs = performance.now();
    if (player.hurtFlashTimer > 0) this.hurtFlashUntil = nowMs + 280;
    if (!player.isDead && this.hurtFlashUntil > nowMs) {
      const k = (this.hurtFlashUntil - nowMs) / 280; // 1 -> 0
      const peak = this.reduceFlash ? 0.4 : 0.95;
      this.damageVignette.style.transition = 'none';
      this.damageVignette.style.opacity = String(peak * (0.35 + 0.65 * k));
    } else if (hpPct <= 30 && !player.isDead) {
      if (this.reduceFlash) {
        this.damageVignette.style.transition = 'opacity 0.3s ease-out';
        this.damageVignette.style.opacity = '0.18';
      } else {
        const pulse = 0.5 + 0.5 * Math.sin((nowMs / 750) * Math.PI * 2);
        this.damageVignette.style.transition = 'opacity 0.12s linear';
        this.damageVignette.style.opacity = String(0.28 + 0.22 * pulse);
      }
    } else {
      this.damageVignette.style.transition = 'opacity 0.3s ease-out';
      this.damageVignette.style.opacity = '0';
    }

    this.overdriveVignette.style.opacity = player.isOverdrive && !player.isDead ? '0.85' : '0';
    this.bulletTimeVignette.style.opacity = player.bulletTimeTimer > 0 && !player.isDead ? '0.9' : '0';

    const dashReady = player.dashCharges > 0;
    this.dashLabel.classList.toggle('ready', dashReady);
    const dashTxt =
      player.maxDashCharges > 1
        ? `LƯỚT x${player.dashCharges}${player.dashCharges < player.maxDashCharges ? ` (${player.dashCooldownTimer.toFixed(1)}s)` : ''}`
        : dashReady
          ? 'LƯỚT SẴN'
          : `${player.dashCooldownTimer.toFixed(1)}s`;
    this.setCachedText('dash', this.dashLabel, dashTxt);

    const ultReady = player.ultimateCooldownTimer <= 0;
    this.ultLabel.classList.toggle('ready', ultReady);
    const ultTxt = ultReady ? 'TUYỆT CHIÊU' : `${Math.ceil(player.ultimateCooldownTimer)}s`;
    this.setCachedText('ult', this.ultLabel, ultTxt);
    this.setCachedText('cash', this.cashValue, `${player.cash}`);
    this.setCachedText('hon', this.honValue, `${hon}`);
    this.setCachedText('villageLevel', this.villageLevelValue, `CẤP ${villageLevel}`);
    this.setCachedText('bioRun', this.bioRunValue, `${bioEarnedRun}`);
    // H5: so min hien tren o Q cua banh skill (luu/thap chi con phim).
    this.setCachedText('mines', this.skillMineCount, String(player.landmines));

    const waveNum = Math.max(1, spawner.currentWave);
    // Fix text: tieu de dong ho khong tach cum tu — doi khoang trang trong moi
    // doan (giua cac dau " · ") thanh nbsp de "LÒ CÒ" khong tach thanh "LÒ /
    // CÒ" (text-wrap: balance van co the ngat o dau " · ").
    const waveTitle = (this.dayPill ?? this.clockLabel ?? `ĐÊM ${waveNum}`)
      .split(' · ')
      .map((s) => s.replace(/ /g, '\u00A0'))
      .join(' · ');
    this.setCachedText('waveTitle', this.waveTitle, waveTitle);
    // H3: ten vung/chuong o goc phai-tren (duoi minimap).
    if (this.locName) this.setCachedText('locName', this.locNameEl, this.locName);
    if (this.locSub) this.setCachedText('locSub', this.locSubEl, this.locSub);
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
      this.wavePill ??
        (this.clockLabel && this.clockSub
          ? this.clockSub
          : spawner.isIntermission
            ? 'CHUẨN BỊ ĐÊM MỚI'
            : `ĐÊM ${waveNum} · CÒN ${remaining}`)
    );

    if (this.clockLabel) {
      if (this.restHint) {
        this.intermissionBar.removeAttribute('hidden');
        this.setCachedText('inter', this.intermissionText, this.restHint);
        this.skipWaveBtn.hidden = !this.restButton;
        if (this.restButton) this.setCachedText('skipBtn', this.skipWaveBtn, this.restButton);
      } else {
        this.intermissionBar.setAttribute('hidden', '');
      }
    } else if (spawner.isIntermission) {
      this.skipWaveBtn.hidden = false;
      this.intermissionBar.removeAttribute('hidden');
      this.setCachedText(
        'inter',
        this.intermissionText,
        `Đêm mới sau ${Math.ceil(spawner.intermissionTimer)} giây`
      );
      this.setCachedText('skipBtn', this.skipWaveBtn, 'VÀO ĐÊM NGAY [Enter]');
    } else {
      this.intermissionBar.setAttribute('hidden', '');
    }

    if (terrain.subwayTrain.enabled && terrain.subwayTrain.warningTimer > 0) {
      this.objectivePanel.removeAttribute('hidden');
      this.setCachedText('obj', this.objectiveText, `⚠ TÀU TỐC HÀNH (${terrain.subwayTrain.warningTimer.toFixed(1)}s) — TRÁNH RAY TRÊN!`);
    } else {
      this.objectivePanel.setAttribute('hidden', '');
    }

    // Fix text quest menu (Audit 5.2 cu): muc tieu thuong truc o map song
    // thanh menu an mo rong (arena: null -> an). Chi cap nhat noi dung +
    // dem tien do; trang thai mo/dong giu nguyen khi sync.
    if (riverObjective) {
      this.questMenuPanel.removeAttribute('hidden');
      this.renderQuestMenu(riverObjective, sideQuests ?? []);
    } else {
      this.questMenuPanel.setAttribute('hidden', '');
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

    // Huong C phase 2: HUD sung chi hien sung DA CO (theo runFrames, toi
    // da 6 o) — cap khung (Lv) + thanh XP cua sung dang cam.
    const owned = player.runFrames.ownedFrames;
    const activeFrameId = WEAPON_TO_FRAME[player.activeWeapon.config.type];
    const activeOwned = activeFrameId ? findOwnedFrame(player.runFrames, activeFrameId) : undefined;
    const activeLv = activeOwned?.level ?? 1;
    const activeW = player.activeWeapon;
    const lvTag = activeLv >= 5 ? ' ★ THỨC TỈNH' : activeLv > 1 ? ` · Lv.${activeLv}` : '';
    this.setCachedText('wName', this.activeWeaponName, `${activeW.config.name}${lvTag}`);
    // Thanh XP khung dang cam (trong .cap, desktop; man thap .cap an).
    if (activeOwned) {
      const xp = frameXpProgress(activeOwned.level, activeOwned.xpKills);
      const pctStr = `${xp.pct.toFixed(1)}%`;
      if (this.lastHudCache['frameXpW'] !== pctStr) {
        this.lastHudCache['frameXpW'] = pctStr;
        this.frameXpFill.style.width = pctStr;
      }
      this.setCachedText('frameXpText', this.frameXpText, xp.maxed ? 'Lv.5 · TỐI ĐA' : `Lv.${activeOwned.level} · ${xp.cur}/${xp.need} XP`);
    }
    const reserveStr = activeW.reserveAmmo === Infinity ? '∞' : String(activeW.reserveAmmo);
    // Đạn / độ bền súng rõ hơn trên HUD: đạn còn ít hoặc nòng sắp kẹt vì nóng thì hiện cảnh báo ngay cạnh số đạn
    // Huong C phase 3: 1 so dan chung duy nhat (cur / kho chung); Luc Cu
    // + No hien ∞ (dan vo han). Khong con tag dan bac (da bo duc dan bac).
    const totalAmmo = activeW.currentAmmo + (activeW.reserveAmmo === Infinity ? 9999 : activeW.reserveAmmo);
    const lowAmmo = totalAmmo <= activeW.config.magazineSize;
    const hotBarrel = player.barrelHeat >= 0.7;
    const ammoWarn = `${lowAmmo ? ' · ⚠ ĐẠN SẮP HẾT' : ''}${hotBarrel ? ' · 🔥 NÒNG NÓNG' : ''}`;
    const ammoText = activeW.isReloading
      ? 'RELOADING [R]'
      : activeW.activeReloadBonus
        ? `⚡ ${activeW.currentAmmo} / ${reserveStr}${ammoWarn}`
        : `${activeW.currentAmmo} / ${reserveStr}${ammoWarn}`;
    this.setCachedText('ammo', this.activeAmmoText, ammoText);

    // Dock sung: o i = khung da co thu i (theo thu tu draft); an cac o
    // thua — chi toi da 6 o, khong hien 12 o co dinh nhu cu.
    const curPos = Math.max(0, owned.findIndex((f) => f.frameId === activeFrameId));
    for (let i = 0; i < this.weaponSlots.length; i++) {
      const slotEl = this.weaponSlots[i];
      if (!slotEl) continue;
      const ownedFrame = owned[i];
      if (!ownedFrame) {
        slotEl.style.display = 'none';
        continue;
      }
      slotEl.style.display = '';
      const w = player.weapons[weaponIndexForFrame(ownedFrame.frameId)];
      const rogueId = rogueGunIdForWeapon(w.config.type);
      slotEl.classList.toggle('active', i === curPos);
      slotEl.classList.toggle('locked', false);
      slotEl.classList.toggle('awakened', ownedFrame.level >= 5);
      // Audit2 3.3: o sung Hon co vien tim de phan biet voi sung thuong
      // (truoc day icon giong het, chi khac nhan gia Hon).
      slotEl.classList.toggle('rogue', rogueId !== undefined);

      const keyEl = this.slotKeys[i];
      if (keyEl) this.setCachedText(`slotKey${i}`, keyEl, String(i + 1).padStart(2, '0'));
      // Huy hieu Lv goc tren-phai (chi hien khi Lv>1; rong thi CSS :empty an).
      const lvEl = this.slotLvs[i];
      if (lvEl) this.setCachedText(`slotLv${i}`, lvEl, ownedFrame.level > 1 ? `Lv${ownedFrame.level}` : '');
      // Icon theo khung that o vi tri nay (thu tu draft doi theo run).
      if (this.lastHudCache[`slotIcon${i}`] !== ownedFrame.frameId) {
        this.lastHudCache[`slotIcon${i}`] = ownedFrame.frameId;
        const img = slotEl.querySelector('img.gun-img') as HTMLImageElement | null;
        const url = weaponIcons[w.config.type];
        if (img && url) img.src = url;
      }
      const nameEl = this.slotNames[i];
      if (nameEl) {
        const short = w.config.shortName;
        this.setCachedText(`slotName${i}`, nameEl, ownedFrame.level > 1 ? `${short}·Lv${ownedFrame.level}` : short);
      }
      const ammoEl = this.slotAmmos[i];
      if (ammoEl) {
        // Huong C phase 3: bo o dan du tru tung sung — o chi hien so dan
        // trong bang (dan chung hien 1 so o dong dan chinh); Luc Cu/No hien ∞.
        this.setCachedText(`slot${i}`, ammoEl, w.reserveAmmo === Infinity ? '∞' : String(w.currentAmmo));
      }
      const xpEl = this.slotXps[i];
      if (xpEl) {
        const xp = frameXpProgress(ownedFrame.level, ownedFrame.xpKills);
        const pctStr = `${xp.pct.toFixed(1)}%`;
        if (this.lastHudCache[`slotXpW${i}`] !== pctStr) {
          this.lastHudCache[`slotXpW${i}`] = pctStr;
          xpEl.style.width = pctStr;
        }
      }
      // P1-tooltip: ten + cap + sat thuong + mo ta khung.
      this.setTip(`slotTip${i}`, slotEl, this.frameTipText(ownedFrame.frameId, ownedFrame.level, ownedFrame.picks, w.config));
    }

    // P1-tooltip: cap ten sung dang cam — cung noi dung voi o sung dang cam.
    const activeFrame = owned[curPos];
    if (activeFrame) {
      const aw = player.weapons[weaponIndexForFrame(activeFrame.frameId)];
      this.setTip('tipWeaponCap', this.weaponCapEl, this.frameTipText(activeFrame.frameId, activeFrame.level, activeFrame.picks, aw.config));
    }

    // H5: o thoi banh skill — Huong C phase 2: o j = sung dang cam + 3
    // sung ke (xoay vong theo thu tu draft); so tren o = phim 1-6 cua sung
    // do (khong phai 1-4 co dinh nhu cu).
    const n = owned.length;
    for (let j = 0; j < 4; j++) {
      const dia = this.skillDias[j];
      if (!dia) continue;
      const diaName = this.skillDiaNames[j];
      if (j >= n) {
        dia.classList.toggle('active', false);
        dia.classList.toggle('locked', true);
        if (diaName) this.setCachedText(`diaName${j}`, diaName, '—');
        // P1-tooltip: o kim cuong trong.
        this.setTip(`diaTip${j}`, dia, 'Ô trống\nChưa có súng ở ô này.\nLấy thêm súng ở draft hoàng hôn (tối đa 6 khung).');
        continue;
      }
      const pos = (curPos + j) % n;
      const of = owned[pos];
      const w = player.weapons[weaponIndexForFrame(of.frameId)];
      dia.classList.toggle('active', j === 0);
      dia.classList.toggle('locked', false);
      const num = this.skillDiaNums[j];
      if (num && num.textContent !== String(pos + 1)) num.textContent = String(pos + 1);
      // P1-tooltip: o kim cuong — ten + cap + chi so khung + phim doi sung.
      this.setTip(`diaTip${j}`, dia, `${this.frameTipText(of.frameId, of.level, of.picks, w.config)}\nĐổi súng [${pos + 1}]`);
      if (diaName) this.setCachedText(`diaName${j}`, diaName, w.config.shortName);
    }
  }

  /** H1: cap nhat thanh EXP full-width. An toan khi du lieu chua co (gia
   *  tri mac dinh C1/0/150); D2 goi lai voi du lieu that o H6. */
  setExpBar(level = 1, xp = 0, need = 150): void {
    const lv = Math.max(1, Math.floor(level) || 1);
    const nd = need > 0 ? Math.floor(need) : 150;
    const cur = Math.max(0, Math.floor(xp) || 0);
    const pctStr = `${Math.max(0, Math.min(100, (cur / nd) * 100)).toFixed(1)}%`;
    if (this.lastHudCache['expW'] !== pctStr) {
      this.lastHudCache['expW'] = pctStr;
      this.expFill.style.width = pctStr;
    }
    this.setCachedText('expLabel', this.expLabel, `CẤP ${lv} · EXP ${cur}/${nd}`);
  }

  /**
   * Audit 10.8: 1 cho mo/dong dialog — showModal goi 2 lan se throw nen mo
   * phai kiem tra .open; close() tren dialog dong la no-op nhung giu guard
   * cho ro. Truoc day 11 cho mo + 15 cho dong lap lai 2 dong nay.
   * Luu y: game.ts/bigupdate.ts/folk_roles.ts khong he mo dialog truc tiep
   * (chi goi ui.openXDialog) — trung lap that nam o day, trong UIController.
   */
  private openDialog(d: HTMLDialogElement): void {
    // C#5: mo dialog — click ngan (game gan hook sau khi tao UI).
    this.uiSfx?.click();
    if (!d.open) d.showModal();
    // Fix text: dialog mo luon tu dau — autofocus o nut dong tung cuon
    // xuong cat tieu de (GĐ6 chi bo o man mo khoa). Reset scrollTop + cap
    // nhat hint cuon khi mo; lang nghe scroll (capture de bat ca vung cuon
    // con ben trong) de an hint khi cuon toi day.
    const card = d.querySelector<HTMLElement>('.modal-card');
    if (card) {
      card.scrollTop = 0;
      for (const el of this.scrollableDescendants(card)) el.scrollTop = 0;
      this.refreshScrollHint(d);
      if (!d.dataset.scrollHintBound) {
        d.dataset.scrollHintBound = '1';
        // Scroll khong bubble — dung capture de bat scroll cua ca the lan
        // cac vung cuon con (.armory-grid, .bag-body, .settings-scroll...).
        d.addEventListener('scroll', () => this.refreshScrollHint(d), { capture: true, passive: true });
      }
    }
  }

  /** Audit4-fix-menu: 1 vung cuon con noi dung phia duoi khong (the hoac
   *  vung cuon con ben trong)? Dung nguong 4px nhu cu. */
  private hasMoreBelow(el: HTMLElement): boolean {
    return el.scrollHeight > el.clientHeight + 4 && el.scrollTop + el.clientHeight < el.scrollHeight - 4;
  }

  /** Audit4-fix-menu: cac vung cuon that ben trong 1 the (overflow-y auto/
   *  scroll va that su tran) — .armory-grid, .bag-body, .folk-list,
   *  .rogue-tabpane, .settings-scroll... Chi xet phan tu tran roi moi doc
   *  computed style de tranh goi getComputedStyle vo toi. */
  private scrollableDescendants(root: HTMLElement): HTMLElement[] {
    const out: HTMLElement[] = [];
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
      if (el.scrollHeight <= el.clientHeight + 4) continue;
      const oy = getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll') out.push(el);
    }
    return out;
  }

  /** Fix text + Audit4-fix-menu: cap nhat hint cuon cua 1 dialog — hien
   *  pill "CUON XUONG" khi the HOAC bat ky vung cuon con nao ben trong con
   *  noi dung phia duoi va chua cuon toi day. Truoc day chi do .modal-card
   *  nen codex/lab/armory tran o luoi con ma hint khong bao gio hien. */
  /** BetaUI (loi 3): can chieu cao luoi codex theo so hang the TRON — the
   *  cuoi nhin thay khong bi cat nua o day vung cuon khi chua cuon (truoc
   *  day o 720 hang 3 cat 58px, o 800 hang 3 cat 15px, hang 4 nam han duoi
   *  fold). Hang cao khac nhau theo tab/noi dung nen do that tung hang
   *  (gom theo offsetTop) thay vi gia su hang deu. Chi can khi vua >= 2
   *  hang tron; it hon thi giu nguyen cap 54vh. */
  private alignCodexGridToWholeRows(): void {
    if (!this.codexDialog.open) return;
    const grid = this.el('codexContent');
    const cards = Array.from(grid.children) as HTMLElement[];
    if (cards.length === 0) return;
    // Xoa maxHeight inline truoc khi do: neu khong chieu cao doc duoc la
    // chieu cao da bi bop cua tab truoc, chi thu hep chu khong bao gio no
    // lai duoc (do that: o 800 luoi ket 283px thay vi 429px). Do bang rect
    // (phan so) + ceil de het lech 1px lam tron.
    grid.style.maxHeight = '';
    const avail = grid.getBoundingClientRect().height;
    if (avail <= 0) return;
    const rows: { top: number; h: number }[] = [];
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      const g = rows.find((x) => Math.abs(x.top - r.top) <= 2);
      if (g) { if (r.height > g.h) g.h = r.height; } else rows.push({ top: r.top, h: r.height });
    }
    rows.sort((a, b) => a.top - b.top);
    const gap = parseFloat(getComputedStyle(grid).rowGap) || 9;
    let sum = 0;
    let n = 0;
    for (const r of rows) {
      const need = sum + (n > 0 ? gap : 0) + r.h;
      if (need > avail) break;
      sum = need;
      n++;
    }
    // n >= 2: can theo hang tron. n < 2: de nguyen cap 54vh (maxHeight
    // da xoa o tren) chu khong giu gia tri cu cua tab truoc.
    if (n >= 2) grid.style.maxHeight = String(Math.ceil(sum)) + 'px';
  }

  private refreshScrollHint(d: HTMLDialogElement): void {
    const card = d.querySelector<HTMLElement>('.modal-card');
    if (!card) return;
    const moreBelow = this.hasMoreBelow(card) || this.scrollableDescendants(card).some((el) => this.hasMoreBelow(el));
    card.classList.toggle('show-scroll-hint', moreBelow);
  }

  private closeDialog(d: HTMLDialogElement, returnValue: string): void {
    // C#5: dong dialog — click ngan.
    this.uiSfx?.click();
    if (d.open) d.close(returnValue);
  }

  openStartDialog(
    meta: MetaManager,
    selectedOperator: OperatorId,
    // Audit5-fix-ui (F#9): seed thu 3 — so user nhap o lobby, undefined
    // thi ngau nhien.
    onDeploy: (opId: OperatorId, difficulty: DifficultyMode, seed?: number) => void,
    onOpenLab: () => void,
    onOpenRogue: () => void,
    onOpenCodex: () => void,
    onOpenSettings: () => void
  ) {
    const refreshHeader = () => {
      this.el('startBestScore').textContent = meta.data.highScore.toLocaleString('en-US');
      this.el('startBioShards').textContent = meta.data.bioShards.toLocaleString('en-US');
      this.el('startMedals').textContent = `${meta.data.unlockedAchievements.length}/${ACHIEVEMENTS.length}`;
      // Dai tien trinh da choi: doc ngay tu du lieu meta san co, khong can choi them
      this.el('progBestScore').textContent = meta.data.highScore.toLocaleString('en-US');
      this.el('progEndlessBest').textContent = `${meta.data.endlessBest} đêm`;
      this.el('progKills').textContent = meta.data.totalKillsAllTime.toLocaleString('en-US');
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
          <img class="dossier-portrait" src="${folkPortraits[op.id] ?? `/assets/ui/portrait_${op.id.toLowerCase()}.png`}" style="image-rendering: pixelated" alt="${op.name}" width="74" height="74" />
          <div class="dossier-id">
            <div class="dossier-role">${op.codename}</div>
            <h2>${op.name}</h2>
          </div>
        </div>
        <div class="dossier-stats">
          ${meter('MÁU', `${hpTotal}`, (hpTotal / 210) * 100)}
          ${meter('GIÁP', `${armorTotal}`, (armorTotal / 140) * 100)}
          ${meter('SỨC CHẠY', `${spdPct}%`, (spdPct / 135) * 100)}
          ${meter('ĐÒN HIỂM', `${critPct}%`, (critPct / 50) * 100)}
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
          <img class="op-card-portrait" src="${folkPortraits[op.id] ?? `/assets/ui/portrait_${op.id.toLowerCase()}.png`}" style="image-rendering: pixelated" alt="" width="38" height="38" />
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

    // M7: chi con 1 map — the duy nhat hien thi, khong chon; bang song sot luon hien.
    const mapGrid = this.el('mapCardsGrid');
    mapGrid.innerHTML = '';
    const m = getMapMeta(DELTA_MAP);
    const card = document.createElement('div');
    card.className = 'map-card-label';
    card.innerHTML = `
      <div class="map-card-top">
        <span class="map-tile-thumb" style="background:linear-gradient(160deg, #6f9a4a 0 45%, #8a6a44 45% 60%, #2f6f86 60%); image-rendering: pixelated"></span>
        <span>${m.name}</span>
      </div>
      <span class="map-card-sub">${TACTICAL_ICONS.weather} ${m.subtitle}</span>
      <span class="map-card-desc">${m.description}</span>
    `;
    mapGrid.appendChild(card);
    // the five longest endless runs, always shown under the map card
    const board = document.createElement('div');
    board.className = 'endless-board';
    const runs = meta.data.endlessRuns ?? [];
    board.innerHTML = runs.length
      ? `<b>Bảng sống sót</b>` + runs.map((r, i) => `<div><span>${i + 1}.</span><em>${r.nights} đêm</em><small>${r.kills} con · cấp ${r.level} · ${r.date}</small></div>`).join('')
      : '<b>Bảng sống sót</b><small>Chưa có ván nào. Xuống ghe đi!</small>';
    mapGrid.appendChild(board);

    this.el('openLabFromStartBtn').onclick = () => onOpenLab();
    this.el('openRogueFromStartBtn').onclick = () => onOpenRogue();
    this.el('openCodexFromStartBtn').onclick = () => onOpenCodex();
    this.el('openSettingsFromStartBtn').onclick = () => onOpenSettings();
    this.el('openHowtoFromStartBtn').onclick = () => this.openHowtoDialog();

    this.el('deployBtn').onclick = async () => {
      const diffEl = document.querySelector('input[name="difficulty"]:checked') as HTMLInputElement | null;
      const opEl = document.querySelector('input[name="operatorSelect"]:checked') as HTMLInputElement | null;
      const diff: DifficultyMode = (diffEl?.value as DifficultyMode) || 'STANDARD';
      const opId: OperatorId = (opEl?.value as OperatorId) || 'VANGUARD';
      // Audit5-fix-ui (F#9): seed user nhap (de trong = ngau nhien).
      const seedEl = document.querySelector('#seedInput') as HTMLInputElement | null;
      const seed = this.parseSeedInput(seedEl?.value ?? '');
      // Fix text loading: dong menu TRUOC khi hien loading. Dialog mo bang
      // showModal nam o top layer, tren moi z-index, nen loading hien truoc se
      // bi menu che/dim (chu loading chong len giua man hinh). Dong truoc thi
      // khi loading chay chi man loading hien. Cho 2 frame de loading ve xong
      // roi moi sinh map dong bo trong onDeploy.
      this.closeDialog(this.startDialog, 'deploy');
      this.startDialog.returnValue = '';
      this.showRunLoading('Đang dọn làng...');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      this.focusCanvas();
      onDeploy(opId, diff, seed);
      await new Promise((r) => requestAnimationFrame(r));
      this.hideRunLoading();
    };

    this.openDialog(this.startDialog);
    // Audit4-fix-menu (loi B13): lobby 844 an 770px duoi fold ma khong co
    // dau hieu cuon — vung cuon that la .lobby-shell (khong phai .modal-card
    // nen refreshScrollHint khong thay). Do lai sau khi dialog da mo (luc
    // dong clientHeight = 0, khong do duoc).
    const lobbyShell = document.querySelector<HTMLElement>('.lobby-shell');
    if (lobbyShell) {
      lobbyShell.scrollTop = 0;
      const updateLobbyHint = () => {
        // Audit6-fix-ui (A6-D#1): chi hien hint khi thua HON 1 dong (~28px).
        // O 1280 lobby chi thua 20px — hint gan nhu vo nghia ma van hien va
        // de nut HUONG DAN 143x25px (nhan mat dau thanh). O 844 thua ~900px
        // nen hint van hien binh thuong.
        const overflow = lobbyShell.scrollHeight - lobbyShell.clientHeight;
        const more = overflow > 28 && lobbyShell.scrollTop + lobbyShell.clientHeight < lobbyShell.scrollHeight - 4;
        this.startDialog.classList.toggle('show-lobby-scroll-hint', more);
      };
      if (!lobbyShell.dataset.lobbyHintBound) {
        lobbyShell.dataset.lobbyHintBound = '1';
        lobbyShell.addEventListener('scroll', updateLobbyHint, { passive: true });
      }
      requestAnimationFrame(() => { updateLobbyHint(); requestAnimationFrame(updateLobbyHint); });
    }
  }

  openHowtoDialog() {
    this.el('closeHowtoBtn').onclick = () => this.closeDialog(this.howtoDialog, 'done');
    this.howtoDialog.onclose = () => {
      this.howtoDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };
    this.openDialog(this.howtoDialog);
  }

  openLabDialog(meta: MetaManager, onUpdate?: () => void) {
    // grouped like a family's inheritance: body, fighting, what you carry, what you learned
    const groups: { title: string; note: string; keys: string[] }[] = [
      { title: 'Sức vóc', note: 'Khỏe hơn, chạy lẹ hơn', keys: ['hpRank', 'armorRank', 'speedRank'] },
      { title: 'Võ nghệ', note: 'Đánh đau hơn', keys: ['dmgRank', 'meleeRank', 'critRank', 'gearRank'] },
      { title: 'Hành trang', note: 'Mang theo khi xuống ghe', keys: ['cashRank', 'resRank', 'foodRank', 'dogRank'] },
      { title: 'Tu luyện', note: 'Lên cấp nhanh, vào trận mạnh sẵn', keys: ['xpRank', 'pointRank'] },
    ];
    const renderLab = () => {
      this.el('labBioBalance').textContent = `${meta.data.bioShards}`;
      const list = this.el('labUpgradesList');
      list.innerHTML = '';
      list.className = 'heir';
      for (const gr of groups) {
        const head = document.createElement('div');
        head.className = 'heir-head';
        head.innerHTML = `<b>${gr.title}</b><span>${gr.note}</span>`;
        list.appendChild(head);
        const grid = document.createElement('div');
        grid.className = 'heir-grid';
        for (const key of gr.keys) {
          const def = META_UPGRADE_DEFS.find((d) => d.key === key);
          if (!def) continue;
          const rank = meta.data.upgrades[def.key];
          const isMax = rank >= def.maxRank;
          const cost = meta.getUpgradeCost(def);
          const afford = meta.data.bioShards >= cost;
          const [now, next] = def.description(rank).split(/Bậc sau: |Bậc 1: /);
          const card = document.createElement('div');
          card.className = `heir-card${isMax ? ' max' : afford ? ' can' : ''}`;
          const bars = Array.from({ length: def.maxRank }, (_, i) => `<i class="${i < rank ? 'on' : ''}"></i>`).join('');
          card.innerHTML = `
            <div class="heir-top"><span class="heir-icon">${def.icon}</span><div><b>${def.name}</b><small>Bậc ${rank}/${def.maxRank}</small></div></div>
            <div class="heir-bars">${bars}</div>
            <p class="heir-now">${rank ? (now ?? '').replace('Đang có: ', '').replace(/\.\s*$/, '') : 'Chưa học'}</p>
            ${isMax ? '' : `<p class="heir-next">→ ${(next ?? now ?? '').replace(/\.\s*$/, '')}</p>`}`;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'heir-btn';
          btn.disabled = isMax || !afford;
          btn.innerHTML = isMax ? 'Đã học hết' : `Học · <b>${cost}</b> ngọc`;
          btn.addEventListener('click', () => {
            if (meta.buyUpgrade(def)) {
              renderLab();
              if (onUpdate) onUpdate();
            }
          });
          card.appendChild(btn);
          grid.appendChild(card);
        }
        list.appendChild(grid);
      }
    };

    renderLab();

    this.el('closeLabBtn').onclick = () => this.closeDialog(this.labDialog, 'done');
    this.labDialog.onclose = () => {
      this.labDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };

    this.openDialog(this.labDialog);
  }

  openCodexDialog(meta: MetaManager) {
    this.el('medalCountTab').textContent = `${meta.data.unlockedAchievements.length}/${ACHIEVEMENTS.length}`;
    this.el('codexCareerStats').innerHTML = `<span>${TACTICAL_ICONS.skull} Đã hạ ${meta.data.totalKillsAllTime}</span><span>${TACTICAL_ICONS.trophy} Xa nhất: ${meta.data.endlessBest} đêm</span>`;

    this.el('journalCountTab').textContent = `${meta.data.journal.length}/${JOURNAL_PAGES.length}`;
    const renderTab = (tab: 'medals' | 'weapons' | 'enemies' | 'journal') => {
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-codex') === tab);
      });
      const content = this.el('codexContent');
      content.innerHTML = '';

      if (tab === 'journal') {
        for (const p of JOURNAL_PAGES) {
          const known = meta.data.journal.includes(p.id);
          const card = document.createElement('div');
          card.className = `armory-item ${known ? 'journal-page' : 'locked-medal'}`;
          card.innerHTML = known
            ? `<div class="armory-info"><h2>${p.title}</h2><p>${p.text}</p></div>`
            : `<div class="armory-info"><h2>${TACTICAL_ICONS.lock} Trang còn trống</h2><p>Đâu đó dọc bờ sông, vẫn còn thứ chưa ai đọc tới.</p></div>`;
          content.appendChild(card);
        }
      } else if (tab === 'medals') {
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
              <img class="codex-thumb weapon" src="${weaponIcons[w.type] ?? `/assets/weapons/${w.type.toLowerCase()}.svg`}" style="image-rendering: pixelated" alt="" width="56" height="28" />
              <div class="armory-info">
                <h2 style="color:${w.color}">${w.name} (${w.cost === 0 ? 'Có sẵn' : `$${w.cost}`})</h2>
                <p>${w.description}<br/>Sức: ${w.damage}×${w.bulletsPerShot} · ${(w.fireRate * 60).toFixed(0)} phát/phút · Băng ${w.magazineSize}</p>
              </div>
            </div>
          `;
          content.appendChild(card);
        }
      } else {
        // First frame of each redraw-chars pixel sheet (idle0, 6 cols x 8 rows)
        const spriteMap: Record<string, string> = {
          WALKER: 'zom_walker.png',
          RUNNER: 'zom_runner.png',
          TANK: 'zom_tank.png',
          EXPLODER: 'zom_exploder.png',
          SPITTER: 'zom_spitter.png',
          STALKER: 'zom_stalker.png',
          SUMMONER: 'zom_summoner.png',
          SWIMMER: 'zom_swimmer.png',
          GRABBER: 'zom_grabber.png',
          DIVER: 'zom_diver.png',
          CLIMBER: 'zom_climber.png',
          BURROWER: 'zom_burrower.png',
          WISP: 'zom_wisp.png',
          CHARGER: 'zom_charger.png',
          THROWER: 'zom_thrower.png',
          LEECHER: 'zom_leecher.png',
          SLAMMER: 'zom_slammer.png',
          BLINDER: 'zom_blinder.png',
          SCREAMER: 'zom_screamer.png',
          MENDER: 'zom_mender.png',
          BLOATER: 'zom_bloater.png',
          SHIELDER: 'zom_shielder.png',
          DRUMMER: 'zom_drummer.png',
          SHELLBACK: 'zom_shellback.png',
          MIMIC: 'zom_mimic.png',
          // Roster 3 (27-36): khong co thi codex roi ve zom_walker.png.
          REGROWER: 'zom_regrower.png',
          MISTLING: 'zom_mistling.png',
          MUDDY: 'zom_muddy.png',
          TRAPPER: 'zom_trapper.png',
          MUD_TYRANT: 'zom_mudtyrant.png',
          RIVER_WITCH: 'zom_riverwitch.png',
          DROWNED_CROC: 'zom_drownedcroc.png',
          GIANT: 'zom_giant.png',
          WAILING_MAIDEN: 'zom_wailing_maiden.png',
          BLACKWATER_KING: 'zom_blackwater_king.png',
          BOSS: 'boss_tyrant.png',
        };
        for (const z of Object.values(ZOMBIE_DEFINITIONS)) {
          const card = document.createElement('div');
          card.className = 'armory-item';
          card.innerHTML = `
            <div class="armory-lead">
              ${drownedThumbs[z.type] ? `<img class="codex-thumb sprite" src="${drownedThumbs[z.type]}" alt="" width="48" height="48" style="image-rendering: pixelated; object-fit: contain" />` : `<span class="codex-thumb sprite" style="background: url('/assets/pixel/${spriteMap[z.type] ?? 'zom_walker.png'}') 0 0 / ${z.type === 'BOSS' ? '800%' : '600%'} auto no-repeat content-box; image-rendering: pixelated"></span>`}
              <div class="armory-info">
                <h2>${z.name}</h2>
                <p>${z.description}<br/>Máu ${z.maxHealth} · Tốc độ ${z.speed} · Thưởng $${z.cashValue} và ${z.bioValue} ngọc</p>
              </div>
            </div>
          `;
          content.appendChild(card);
        }
      }
      // Fix text: doi tab doi chieu cao noi dung — cap nhat lai hint cuon.
      this.refreshScrollHint(this.codexDialog);
      // BetaUI (loi 3): doi tab thi can lai luoi theo hang tron.
      this.alignCodexGridToWholeRows();
    };

    document.querySelectorAll('.tab-btn').forEach((b) => {
      (b as HTMLButtonElement).onclick = () => {
        renderTab((b.getAttribute('data-codex') as 'medals' | 'weapons' | 'enemies' | 'journal') || 'medals');
      };
    });

    renderTab('medals');
    this.el('closeCodexBtn').onclick = () => this.closeDialog(this.codexDialog, 'done');
    this.codexDialog.onclose = () => {
      this.codexDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };

    this.openDialog(this.codexDialog);
    // BetaUI (loi 3): renderTab chay truoc khi dialog mo (do duoc 0) nen
    // can lai sau khi mo — theo mau rAF cua bang dan.
    requestAnimationFrame(() => {
      this.alignCodexGridToWholeRows();
      this.refreshScrollHint(this.codexDialog);
    });
  }

  openSettingsDialog(settings: GameSettings, onChange: (next: GameSettings) => void, onClose?: () => void, saveIO?: { onExport: () => void; onImport: (text: string) => void }) {
    const sh = this.el('setShadows') as HTMLInputElement;
    const we = this.el('setWeather') as HTMLInputElement;
    const bgm = this.el('setBgm') as HTMLInputElement;
    const mu = this.el('setMute') as HTMLInputElement;
    const vol = this.el('setVolume') as HTMLInputElement | null;
    const volLabel = this.el('setVolumeValue') as HTMLElement | null;
    // C#19: 2 slider rieng nhac / hieu ung.
    const musVol = this.el('setMusicVolume') as HTMLInputElement | null;
    const musVolLabel = this.el('setMusicVolumeValue') as HTMLElement | null;
    const sfxVol = this.el('setSfxVolume') as HTMLInputElement | null;
    const sfxVolLabel = this.el('setSfxVolumeValue') as HTMLElement | null;
    const sk = this.el('setShake') as HTMLSelectElement;
    const zm = this.el('setZoom') as HTMLSelectElement;
    const ql = this.el('setQuality') as HTMLSelectElement | null;

    if (ql) ql.value = settings.graphicsQuality;
    we.checked = settings.weatherEnabled;
    bgm.checked = settings.bgmEnabled;
    mu.checked = settings.muted;
    if (vol) vol.value = String(Math.round((settings.volume ?? 0.85) * 100));
    if (volLabel) volLabel.textContent = `${Math.round((settings.volume ?? 0.85) * 100)}%`;
    if (musVol) musVol.value = String(Math.round((settings.musicVolume ?? 1) * 100));
    if (musVolLabel) musVolLabel.textContent = `${Math.round((settings.musicVolume ?? 1) * 100)}%`;
    if (sfxVol) sfxVol.value = String(Math.round((settings.sfxVolume ?? 1) * 100));
    if (sfxVolLabel) sfxVolLabel.textContent = `${Math.round((settings.sfxVolume ?? 1) * 100)}%`;
    sk.value = String(settings.shakeScale);
    zm.value = String(settings.viewHeight);

    const glFx = this.el('setGlPostFx') as HTMLInputElement | null;
    if (glFx) glFx.checked = settings.glPostFxEnabled;
    const crt = this.el('setCrt') as HTMLInputElement | null;
    if (crt) crt.checked = settings.crtEnabled;
    // A#15: toggle giam chop sang.
    const rf = this.el('setReduceFlash') as HTMLInputElement | null;
    if (rf) rf.checked = settings.reduceFlash ?? false;

    const emit = () => {
      onChange({
        graphicsQuality: ql ? (ql.value as 'THAP' | 'VUA' | 'CAO') : settings.graphicsQuality,
        shadowsEnabled: sh.checked,
        weatherEnabled: we.checked,
        bgmEnabled: bgm.checked,
        muted: mu.checked,
        volume: vol ? parseInt(vol.value, 10) / 100 : settings.volume,
        musicVolume: musVol ? parseInt(musVol.value, 10) / 100 : (settings.musicVolume ?? 1),
        sfxVolume: sfxVol ? parseInt(sfxVol.value, 10) / 100 : (settings.sfxVolume ?? 1),
        shakeScale: parseFloat(sk.value) || 0,
        reduceFlash: rf ? rf.checked : (settings.reduceFlash ?? false),
        viewHeight: parseInt(zm.value, 10) || 270,
        glPostFxEnabled: glFx ? glFx.checked : settings.glPostFxEnabled,
        crtEnabled: crt ? crt.checked : settings.crtEnabled,
      });
    };
    if (glFx) glFx.onchange = emit;
    if (crt) crt.onchange = emit;
    if (rf) rf.onchange = emit;

    if (ql) ql.onchange = emit;
    sh.onchange = emit;
    we.onchange = emit;
    bgm.onchange = emit;
    mu.onchange = emit;
    // Slider keo toi dau am luong doi toi do (oninput, khong doi tha chuot).
    if (vol) vol.oninput = () => {
      if (volLabel) volLabel.textContent = `${vol.value}%`;
      emit();
    };
    // C#19: 2 slider moi cung doi ngay khi keo (oninput) nhu slider tong.
    if (musVol) musVol.oninput = () => {
      if (musVolLabel) musVolLabel.textContent = `${musVol.value}%`;
      emit();
    };
    if (sfxVol) sfxVol.oninput = () => {
      if (sfxVolLabel) sfxVolLabel.textContent = `${sfxVol.value}%`;
      emit();
    };
    zm.onchange = emit;
    sk.onchange = emit;

    // Audit 9.1: nut Xuat / Nhap save JSON trong man cai dat.
    const exBtn = this.el('exportSaveBtn') as HTMLButtonElement | null;
    const imBtn = this.el('importSaveBtn') as HTMLButtonElement | null;
    const imFile = this.el('importSaveFile') as HTMLInputElement | null;
    if (exBtn && saveIO) exBtn.onclick = () => saveIO.onExport();
    if (imBtn && saveIO && imFile) {
      imBtn.onclick = () => imFile.click();
      imFile.onchange = async () => {
        const f = imFile.files?.[0];
        imFile.value = '';
        if (!f) return;
        saveIO.onImport(await f.text());
      };
    }

    this.el('closeSettingsBtn').onclick = () => this.closeDialog(this.settingsDialog, 'done');
    this.settingsDialog.onclose = () => {
      this.settingsDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
      if (onClose) onClose();
    };

    this.openDialog(this.settingsDialog);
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
          <span class="tac-ico teal">${perk.icon || TACTICAL_ICONS.ult}</span>
          <span class="perk-tag">${perk.tag}</span>
        </div>
        <div class="perk-name">${perk.name}</div>
        <div class="perk-desc">${perk.description}</div>
      `;
      btn.addEventListener('click', () => {
        this.closeDialog(this.perkDialog, 'picked');
        this.perkDialog.returnValue = '';
        this.focusCanvas();
        onPick(perk.id);
      });
      grid.appendChild(btn);
    }

    this.openDialog(this.perkDialog);
  }

  /**
   * Huong C phase 2: dialog chon 1 trong 3 la — dung chung cho draft hoang
   * hon (onPick nhan frameId) va len cap sung (onPick nhan nhanh A/B/C).
   * Tai dung kieu the perk (perk-grid / perk-option-btn) de khoi them CSS.
   */
  openFramePickDialog(opts: FramePickDialogOptions, onPick: (id: string) => void) {
    this.setCachedText('framePickTitle', this.framePickTitle, opts.title);
    this.setCachedText('framePickBadge', this.framePickBadge, opts.badge);
    this.setCachedText('framePickSubtitle', this.framePickSubtitle, opts.subtitle);
    const grid = this.framePickGrid;
    grid.innerHTML = '';

    for (const card of opts.cards) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'perk-option-btn';
      // Huong C phase 3: la draft hop dem nay (bay khong khang loai nay)
      // thi vien xanh + dong goi y; la bi khang da co dong warn do.
      if (card.good) {
        btn.style.outline = '2px solid #4ade80';
        btn.style.outlineOffset = '2px';
      }
      btn.innerHTML = `
        <div class="perk-top">
          <span class="tac-ico teal">${card.icon || TACTICAL_ICONS.ult}</span>
          <span class="perk-tag">${card.tag}</span>
        </div>
        <div class="perk-name">${card.name}</div>
        <div class="perk-desc">${card.description}</div>
        ${card.good ? `<div class="perk-desc" style="color:#4ade80">✓ Hợp đêm nay — bầy không kháng loại này</div>` : ''}
        ${card.warn ? `<div class="perk-desc" style="color:#f87171">⚠ ${card.warn}</div>` : ''}
        ${card.foot ? `<div class="perk-desc">${card.foot}</div>` : ''}
      `;
      btn.addEventListener('click', () => {
        this.closeDialog(this.framePickDialog, 'picked');
        this.framePickDialog.returnValue = '';
        this.focusCanvas();
        onPick(card.id);
      });
      grid.appendChild(btn);
    }

    this.openDialog(this.framePickDialog);
  }

  private armoryTab: 'AMMO' | 'GEAR' | 'BAG' | 'CHAR' = 'AMMO';

  openArmoryDialog(player: Player, actions: ArmoryActions, onClose: () => void) {
    // Huong C phase 3: tab "Sung" cu (mua sung $ + nang cap 6 chi so) DA BO
    // — sung lay qua draft hoang hon / nhat roi, chi so tang qua nhanh len
    // cap theo run. Tab nay chi con: mua Dan Thuong (1 loai duy nhat) +
    // xem sung dang mang (chi doc) + dong goi y thich nghi bay.
    const icon = (t: WeaponType) => weaponIcons[t] ?? `/assets/weapons/${t.toLowerCase()}.svg`;
    const btn = (label: string, disabled: boolean, onClick: () => void, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `bag-btn ${cls}`;
      b.disabled = disabled;
      b.textContent = label;
      b.addEventListener('click', () => {
        onClick();
        render();
      });
      return b;
    };

    const renderAmmo = (body: HTMLElement) => {
      const wrap = document.createElement('div');
      wrap.className = 'bag-guns';
      const det = document.createElement('div');
      det.className = 'bag-detail';
      const common = player.commonAmmo;
      const adapt = actions.hordeAdaptation;
      const adaptLine =
        adapt === 'NONE'
          ? 'Bầy chưa kháng loại nào — bắn gì cũng nguyên sức.'
          : `Bầy kháng: ${ADAPT_KIND_LABEL[adapt]} ×0,45 — súng bắn ${ADAPT_KIND_LABEL[adapt].toLowerCase()} yếu đi, nên đổi loại khác đêm nay.`;
      const owned = player.runFrames.ownedFrames;
      const ownedLines = owned
        .map((of) => {
          const w = player.weapons[weaponIndexForFrame(of.frameId)];
          const inf = w.reserveAmmo === Infinity ? 'đạn vô hạn' : `${w.currentAmmo} trong băng`;
          // P1-tooltip: ten + cap + chi so + mo ta khung (&#10; = xuong
          // dong trong thuoc tinh HTML).
          const tip = this.frameTipText(of.frameId, of.level, of.picks, w.config)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/\n/g, '&#10;');
          return `<div class="bag-gunrow on" data-tip="${tip}"><img src="${icon(w.config.type)}" alt="" /><span><b>${w.config.name}${of.level > 1 ? ` · Lv.${of.level}` : ''}</b><small>${inf}${player.currentWeaponIndex === weaponIndexForFrame(of.frameId) ? ' · đang cầm' : ''}</small></span></div>`;
        })
        .join('');
      det.innerHTML = `
        <div class="bag-hero">
          <div>
            <h2>Đạn Thường — kho chung ${common} viên</h2>
            <p>Một loại đạn duy nhất cho mọi khẩu súng (trừ Lục Cũ và Nỏ — đạn vô hạn). Súng lấy ở hoàng hôn qua draft, hoặc nhặt ngoài đồng; lên cấp súng bằng nhánh A/B/C trong đêm.</p>
            <p class="bag-tags">${adaptLine}</p>
          </div>
        </div>
        <div class="bag-gunlist">${ownedLines || '<div class="bag-empty">Chưa có súng nào ngoài Lục Cũ</div>'}</div>`;
      const foot = document.createElement('div');
      foot.className = 'bag-foot';
      const price = actions.ammoPackPrice();
      foot.appendChild(
        btn(`Mua ${AMMO_COMMON_PACK} đạn thường · $${price} (giá cố định)`, player.cash < price, () => actions.buyAmmo(), 'main')
      );
      det.appendChild(foot);
      wrap.appendChild(det);
      body.appendChild(wrap);
    };

    // Huong C phase 4: tab Can chien DA BO — dao lay qua draft dau run
    // (game.ts openMeleeDraft), khong ban / khong nang cap trong shop nua.

    const renderGear = (body: HTMLElement) => {
      const items = [
        { title: 'Quạt mo cau', desc: 'Phe phẩy dưới nắng trưa: nóng lên chậm hơn 30%', cost: 20, full: actions.hasKit('QUAT'), fullLabel: 'Đang cầm', onBuy: () => actions.buyKit('QUAT') },
        { title: 'Nón lá lành', desc: 'Nón lá mới chằm, vành rộng: nóng lên chậm thêm 30%', cost: 30, full: actions.hasKit('NON'), fullLabel: 'Đang đội', onBuy: () => actions.buyKit('NON') },
        { title: 'Áo bà ba vải dày', desc: 'Áo bà ba may vải ú dày dặn: thêm 20 máu tối đa', cost: 70, full: actions.hasKit('BA_BA'), fullLabel: 'Đang mặc', onBuy: () => actions.buyKit('BA_BA') },
        { title: 'Áo tơi lá', desc: 'Áo tơi kết bằng lá: mưa đá không xước da, mưa lớn không rửa trôi lớp bùn ngụy trang', cost: 35, full: actions.hasKit('AO_TOI'), fullLabel: 'Đang khoác', onBuy: () => actions.buyKit('AO_TOI') },
        { title: 'Chim sáo trong lồng', desc: 'Treo ở sân làng: đêm có Người Chìm mò tới gần xóm là nó la "có ma, có ma" chỉ hướng', cost: 60, full: actions.hasKit('SAO'), fullLabel: 'Đang treo', onBuy: () => actions.buyKit('SAO') },
        { title: 'Giày cỏ bện', desc: 'Đôi giày cỏ bện chắc: thêm một lượt lướt né', cost: 120, full: actions.hasKit('GIAY'), fullLabel: 'Đang mang', onBuy: () => actions.buyKit('GIAY') },
        { title: 'Rượu đế', desc: 'Một xị đế nhà nấu: 90 giây gan cùng mình, hết biết sợ, mà tay run bắn kém chụm', cost: 25, full: false, fullLabel: '', onBuy: actions.buyLiquor },
        { title: 'Áo giáp mây đan', desc: 'Áo đan bằng mây già, dày ba lớp: +60 giáp tối đa cho cả ván', cost: 140, full: actions.hasRattan(), fullLabel: 'Đang mặc', onBuy: actions.buyRattan },
        { title: 'Áo tơi chắn đòn', desc: `Vá thêm 50 áo (${Math.ceil(player.armor)}/${player.maxArmor})`, cost: 65, full: player.armor >= player.maxArmor, fullLabel: 'Áo còn lành', onBuy: actions.buyArmor },
        { title: 'Túi thuốc nam', desc: `Hồi ngay 55 máu (${Math.ceil(player.health)}/${player.maxHealth})`, cost: 50, full: player.health >= player.maxHealth, fullLabel: 'Còn khỏe re', onBuy: actions.buyMedkit },
        { title: 'Tháp súng tự chế [T]', desc: `Tự bắn Người Chìm (đang có ${player.turrets})`, cost: 120, full: false, fullLabel: '', onBuy: actions.buyTurret },
        { title: 'Lựu đạn [G]', desc: `Ném nổ tung cả đám (${player.grenades}/${player.maxGrenades})`, cost: 35, full: player.grenades >= player.maxGrenades, fullLabel: 'Đã đầy', onBuy: actions.buyGrenadePack },
        { title: 'Mìn giẫm [Q]', desc: `Gài ở lối hẹp (đang có ${player.landmines})`, cost: 40, full: false, fullLabel: '', onBuy: actions.buyMine },
      ];
      const grid = document.createElement('div');
      grid.className = 'bag-cards';
      for (const g of items) {
        const card = document.createElement('div');
        card.className = 'bag-card';
        card.innerHTML = `<b>${g.title}</b><small>${g.desc}</small>`;
        card.appendChild(btn(g.full ? g.fullLabel : `Mua $${g.cost}`, g.full || player.cash < g.cost, g.onBuy));
        grid.appendChild(card);
      }
      body.appendChild(grid);
    };

    const renderBag = (body: HTMLElement) => {
      for (const sec of actions.bag()) {
        const h = document.createElement('h3');
        h.className = 'bag-sec';
        h.textContent = sec.title;
        body.appendChild(h);
        const grid = document.createElement('div');
        grid.className = 'bag-cards slots';
        if (!sec.items.length) grid.innerHTML = '<div class="bag-empty">Chưa có gì</div>';
        for (const it of sec.items) {
          const c = document.createElement('div');
          c.className = 'bag-slot';
          // P1-tooltip: ten + so luong + tac dung (thay title goc).
          c.dataset.tip = `${it.name}${it.count !== '' && it.count != null ? ` ×${it.count}` : ''}\n${it.desc}`;
          c.innerHTML = `<i style="background:${it.color ?? '#a89070'}"></i><b>${it.name}</b><span>${it.count}</span><small>${it.desc}</small>`;
          grid.appendChild(c);
        }
        body.appendChild(grid);
      }
    };

    const renderChar = (body: HTMLElement) => {
      const c = actions.character!;
      const head = document.createElement('div');
      head.className = 'bag-charhead';
      head.innerHTML = `<b>Cấp ${c.level}</b><div class="bag-xp"><i style="width:${Math.round((c.xp / c.need) * 100)}%"></i></div><span>${c.xp}/${c.need} kinh nghiệm</span><em>${c.points} điểm chưa cộng</em>`;
      body.appendChild(head);
      const note = document.createElement('p');
      note.className = 'bag-note';
      note.textContent = 'Hạ Người Chìm, qua mỗi đêm là lên kinh nghiệm. Mỗi cấp được 3 điểm, cộng vô chỗ nào tùy mình.';
      body.appendChild(note);
      const stats = document.createElement('div');
      stats.className = 'bag-stats';
      for (const a of ATTRS) {
        const lv = c.attrs[a.key];
        const row = document.createElement('div');
        row.className = 'bag-stat attr';
        const pct = Math.round((lv / a.max) * 100);
        row.innerHTML = `<div class="bag-stat-name"><b>${a.name}</b><small>${a.per}</small></div><div class="bag-meter"><i style="width:${pct}%"></i></div><div class="bag-val">${lv}/${a.max}</div>`;
        row.appendChild(btn('+1', !c.canRaise(a.key), () => actions.raiseAttr(a.key), 'up'));
        stats.appendChild(row);
      }
      body.appendChild(stats);
      const sh = document.createElement('h3');
      sh.className = 'bag-sec';
      sh.textContent = `Kỹ năng · ${c.skillPoints} điểm kỹ năng (cứ 2 cấp được 1)`;
      body.appendChild(sh);
      const grid = document.createElement('div');
      grid.className = 'bag-cards melee';
      for (const k of SKILL_ORDER) {
        const d = SKILLS[k];
        const r = c.rank(k);
        const slot = c.slots.indexOf(k);
        const card = document.createElement('div');
        card.className = `bag-card${r ? ' on' : ' locked'}`;
        const pips = Array.from({ length: SKILL_MAX }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('');
        card.innerHTML = `<b>${d.name}${d.active ? (slot >= 0 ? ` · phím ${SKILL_KEYS[slot]}` : ' · chủ động') : ' · nội tại'}</b><small>${d.desc(Math.max(1, r))}</small>${d.active ? `<small>Hồi chiêu ${Math.round(SKILLS[k].cd * Math.pow(0.85, Math.max(0, r - 1)))} giây</small>` : ''}<div class="bag-pips">${pips}</div>`;
        const f = document.createElement('div');
        f.className = 'bag-foot';
        f.appendChild(btn(r >= SKILL_MAX ? 'Thuần thục' : r ? 'Luyện thêm' : 'Học', !c.canLearn(k), () => actions.learnSkill(k), 'up'));
        card.appendChild(f);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    };

    const render = () => {
      this.el('armoryCash').textContent = `$${player.cash}`;
      const list = this.el('armoryItemsList');
      list.innerHTML = '';
      list.className = 'bag';
      const tabs = document.createElement('div');
      tabs.className = 'bag-tabs';
      for (const [id, label] of [
        ['AMMO', 'Đạn'],
        ['GEAR', 'Đồ nghề'],
        ['BAG', 'Túi đồ'],
        ['CHAR', actions.character ? `Nhân vật${actions.character.points + actions.character.skillPoints ? ` (+${actions.character.points + actions.character.skillPoints})` : ''}` : ''],
      ] as const) {
        if (id === 'CHAR' && !actions.character) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `bag-tab${this.armoryTab === id ? ' on' : ''}`;
        b.textContent = label;
        b.addEventListener('click', () => {
          this.armoryTab = id;
          render();
        });
        tabs.appendChild(b);
      }
      list.appendChild(tabs);
      const body = document.createElement('div');
      body.className = 'bag-body';
      if (this.armoryTab === 'AMMO') renderAmmo(body);
      else if (this.armoryTab === 'GEAR') renderGear(body);
      else if (this.armoryTab === 'CHAR' && actions.character) renderChar(body);
      else renderBag(body);
      list.appendChild(body);
      // Audit4-fix-menu: doi tab render lai noi dung — cap nhat hint cuon
      // (vung cuon that la .bag-body ben trong, the khong tran).
      this.refreshScrollHint(this.armoryDialog);
    };

    render();
    this.el('closeArmoryBtn').onclick = () => this.closeDialog(this.armoryDialog, 'done');
    this.armoryDialog.onclose = () => {
      this.armoryDialog.returnValue = '';
      this.focusCanvas();
      onClose();
    };

    this.openDialog(this.armoryDialog);
  }


  closeArmoryDialog() {
    this.closeDialog(this.armoryDialog, 'toggle');
  }

  /** GĐ3: bang dan lang (phim I) — 1 hang/dan, bam nut de giao/doi vai tro. */
  openFolkDialog(getData: () => FolkPanelData, onAssign: (folkId: number, role: VillagerRole) => void, onClose: () => void, onPlace?: (folkId: number) => void, onPlacePoi?: (poi: PoiPlotKind) => void, onPlaceFarm?: (kind: FarmKind) => void) {
    // NPC/POI P3: dong goi y khi bam nut vai tro khoa / POI chua mo (tao 1 lan, nam ngoai #folkList).
    let folkHintEl = document.getElementById('folkLockHint') as HTMLParagraphElement | null;
    if (!folkHintEl) {
      folkHintEl = document.createElement('p');
      folkHintEl.id = 'folkLockHint';
      folkHintEl.className = 'folk-lock-hint';
      const listEl = this.el('folkList');
      listEl.parentNode?.insertBefore(folkHintEl, listEl.nextSibling);
    }
    folkHintEl.hidden = true;
    folkHintEl.textContent = '';
    const setFolkHint = (text: string) => {
      if (!folkHintEl) return;
      folkHintEl.textContent = text;
      folkHintEl.hidden = false;
    };
    // P6 farm: thanh tab DAN LANG / NONG TRAI (tao 1 lan, nam truoc #folkList).
    this.folkTab = 'folk';
    const listEl0 = this.el('folkList');
    let folkTabsEl = document.getElementById('folkTabs') as HTMLDivElement | null;
    if (!folkTabsEl) {
      folkTabsEl = document.createElement('div');
      folkTabsEl.id = 'folkTabs';
      folkTabsEl.className = 'folk-tabs';
      listEl0.parentNode?.insertBefore(folkTabsEl, listEl0);
    }
    const subtitleEl = document.querySelector('#folkDialog .modal-subtitle') as HTMLParagraphElement | null;
    const render = () => {
      const data = getData();
      // P6 farm: doi nhan tab + phu de + dong kho theo tab dang chon.
      const tabBtns = folkTabsEl!.querySelectorAll<HTMLButtonElement>('.folk-tab');
      tabBtns.forEach((b) => b.classList.toggle('on', b.dataset.tab === this.folkTab));
      if (subtitleEl) {
        subtitleEl.textContent = this.folkTab === 'farm'
          ? 'Toàn cảnh nông trại — ruộng, chuồng, ao cá, bếp nấu, kho làng và quest farm đang làm.'
          : 'Bấm chọn vai trò cho từng dân — dân đi tới chỗ làm ngay. Vai trò và cấp giữ lại qua các lần chơi.';
      }
      this.el('folkStoreLine').textContent = this.folkTab === 'farm' && data.farmTab ? data.farmTab.storeLine : data.storeLine;
      const list = this.el('folkList');
      list.innerHTML = '';
      // P6 farm: tab NONG TRAI — ve toan canh farm roi ve som (khong ve hang dan).
      if (this.folkTab === 'farm' && data.farmTab) {
        renderFarmTab(list, data.farmTab);
        updateScrollCue();
        return;
      }
      this.el('folkCountLine').textContent = data.countLine;
      this.el('folkStoreLine').textContent = data.storeLine;
      for (const row of data.rows) {
        const wrap = document.createElement('div');
        wrap.className = 'folk-row';
        const head = document.createElement('div');
        head.className = 'folk-head';
        const pic = document.createElement('span');
        pic.className = 'folk-portrait';
        pic.style.backgroundImage = "url('/assets/pixel/npc_role_portraits.png')";
        pic.style.backgroundPosition = `${-32 * VILLAGER_ROLES.indexOf(row.role)}px 0`;
        pic.title = FOLK_ROLE_NAMES[row.role];
        head.appendChild(pic);
        const name = document.createElement('div');
        name.className = 'folk-name';
        const b = document.createElement('b');
        b.textContent = row.name;
        const small = document.createElement('small');
        small.textContent = 'Cấp ' + row.level + ' · ' + row.xpText + (row.post ? ' · ' + row.post : '') + (row.alive ? '' : ' · ĐÃ MẤT');
        name.appendChild(b);
        name.appendChild(small);
        head.appendChild(name);
        wrap.appendChild(head);
        const roles = document.createElement('div');
        roles.className = 'folk-roles';
        for (const r of VILLAGER_ROLES) {
          const btn = document.createElement('button');
          btn.type = 'button';
          // NPC/POI P3: vai tro khoa hien o khoa; bam chi hien goi y, khong giao.
          const lockHint = row.locked?.[r];
          btn.className = 'folk-role-btn' + (row.role === r ? ' on' : '') + (lockHint ? ' locked' : '');
          btn.textContent = (lockHint ? '🔒 ' : '') + FOLK_ROLE_NAMES[r];
          btn.title = lockHint ?? FOLK_ROLE_DESCS[r];
          btn.disabled = !row.alive;
          btn.addEventListener('click', () => {
            if (lockHint) {
              setFolkHint(lockHint);
              return;
            }
            onAssign(row.id, r);
            render();
          });
          roles.appendChild(btn);
        }
        wrap.appendChild(roles);
        // NPC/POI P2: nut DAT CHO — dat cung hang vai tro (flex-wrap) de
        // khong tang chieu cao hang (o 844 list chi ~110px, them 1 hang
        // rieng se cat nut cua hang dau).
        const placeBtn = document.createElement('button');
        placeBtn.type = 'button';
        placeBtn.className = 'folk-place-btn';
        placeBtn.textContent = 'ĐẶT CHỖ';
        placeBtn.disabled = !row.alive || !onPlace;
        placeBtn.title = 'Mở chế độ đặt chỗ trong sân làng (chỉ ban ngày)';
        placeBtn.addEventListener('click', () => {
          onPlace?.(row.id);
        });
        roles.appendChild(placeBtn);
        if (row.placeLabel) {
          const pl = document.createElement('span');
          pl.className = 'folk-place-label';
          pl.textContent = row.placeLabel;
          roles.appendChild(pl);
        }
        if (row.bonusText) {
          const bn = document.createElement('span');
          bn.className = 'folk-bonus-label';
          bn.textContent = row.bonusText;
          roles.appendChild(bn);
        }
        list.appendChild(wrap);
      }
      // NPC/POI P3: muc POI dat duoc (Ba Tu/Chu Sau/sap) + nut DAT CHO.
      // NPC/POI P5: tieu de la nut gap/mo — mac dinh gap o man hinh thap
      // (xem field folkPoiCollapsed) de hang dan cuoi toi duoc o max scroll.
      if (data.poiRows?.length) {
        if (this.folkPoiCollapsed === null) this.folkPoiCollapsed = window.innerHeight <= 500;
        const collapsed = this.folkPoiCollapsed;
        const sec = document.createElement('div');
        sec.className = 'folk-poi-section' + (collapsed ? ' collapsed' : '');
        const h = document.createElement('button');
        h.type = 'button';
        h.className = 'folk-poi-head';
        h.textContent = `POI TRONG SÂN (${data.poiRows.length}) ${collapsed ? '▸' : '▾'}`;
        h.title = collapsed ? 'Bấm để mở mục POI trong sân' : 'Bấm để gấp mục POI trong sân lại';
        h.addEventListener('click', () => {
          this.folkPoiCollapsed = !this.folkPoiCollapsed;
          render();
        });
        sec.appendChild(h);
        for (const p of data.poiRows) {
          const prow = document.createElement('div');
          prow.className = 'folk-poi-row';
          const nm = document.createElement('div');
          nm.className = 'folk-poi-name';
          const b = document.createElement('b');
          b.textContent = p.name;
          const small = document.createElement('small');
          small.textContent = p.status + (p.placeLabel ? ' · ' + p.placeLabel : '');
          nm.appendChild(b);
          nm.appendChild(small);
          if (p.bonusText) {
            const bn = document.createElement('small');
            bn.className = 'folk-bonus-label';
            bn.textContent = p.bonusText;
            nm.appendChild(bn);
          }
          prow.appendChild(nm);
          const pb = document.createElement('button');
          pb.type = 'button';
          pb.className = 'folk-place-btn' + (p.available ? '' : ' locked');
          pb.textContent = p.available ? 'ĐẶT CHỖ' : '🔒 ĐẶT CHỖ';
          pb.disabled = !onPlacePoi && !onPlaceFarm;
          pb.title = p.available ? 'Mở chế độ đặt chỗ trong sân làng (chỉ ban ngày)' : (p.hint ?? 'Chưa mở');
          pb.addEventListener('click', () => {
            if (!p.available) {
              if (p.hint) setFolkHint(p.hint);
              return;
            }
            // FARM P4: hang ao ca mo placeMode 'farm' thay vi 'poi'.
            if (p.farmKind) {
              onPlaceFarm?.(p.farmKind);
              return;
            }
            if (p.poi) onPlacePoi?.(p.poi);
          });
          prow.appendChild(pb);
          sec.appendChild(prow);
        }
        list.appendChild(sec);
      }
      // P3 farm chan nuoi: muc chuong (ga/vit/trau) — cung mau hang POI.
      if (data.farmRows?.length) {
        if (this.folkFarmCollapsed === null) this.folkFarmCollapsed = window.innerHeight <= 500;
        const collapsed = this.folkFarmCollapsed;
        const sec = document.createElement('div');
        sec.className = 'folk-poi-section' + (collapsed ? ' collapsed' : '');
        const h = document.createElement('button');
        h.type = 'button';
        h.className = 'folk-poi-head';
        h.textContent = `NÔNG TRẠI (${data.farmRows.length}) ${collapsed ? '▸' : '▾'}`;
        h.title = collapsed ? 'Bấm để mở mục nông trại' : 'Bấm để gấp mục nông trại lại';
        h.addEventListener('click', () => {
          this.folkFarmCollapsed = !this.folkFarmCollapsed;
          render();
        });
        sec.appendChild(h);
        for (const p of data.farmRows) {
          const prow = document.createElement('div');
          prow.className = 'folk-poi-row';
          const nm = document.createElement('div');
          nm.className = 'folk-poi-name';
          const b = document.createElement('b');
          b.textContent = p.name;
          const small = document.createElement('small');
          small.textContent = p.status + (p.placeLabel ? ' · ' + p.placeLabel : '');
          nm.appendChild(b);
          nm.appendChild(small);
          prow.appendChild(nm);
          const pb = document.createElement('button');
          pb.type = 'button';
          pb.className = 'folk-place-btn' + (p.available ? '' : ' locked');
          pb.textContent = p.available ? 'ĐẶT CHỖ' : '🔒 ĐẶT CHỖ';
          pb.disabled = !onPlaceFarm;
          pb.title = p.available ? 'Mở chế độ đặt đồ farm trong sân làng (chỉ ban ngày)' : (p.hint ?? 'Chưa mở');
          pb.addEventListener('click', () => {
            if (!p.available) {
              if (p.hint) setFolkHint(p.hint);
              return;
            }
            onPlaceFarm?.(p.kind);
          });
          prow.appendChild(pb);
          sec.appendChild(prow);
        }
        list.appendChild(sec);
      }
      // Audit 4.5: chi hien mo + goi y cuon khi list that su tran khung.
      updateScrollCue();
    };
    // Round2-C: nhu updateRogueScrollCue — mo + hint chi hien khi CON dan
    // phia duoi (tinh theo scrollTop), tat khi cuon toi day. Truoc day chi
    // tinh scrollable 1 lan luc mo nen hang cuoi van bi mo + pill van hien
    // du da het 8/8 dan.
    const updateFolkScrollCue = () => {
      const el = this.el('folkList');
      const moreBelow = el.scrollHeight > el.clientHeight + 4 && el.scrollTop < el.scrollHeight - el.clientHeight - 4;
      el.classList.toggle('can-scroll', moreBelow);
      this.el('folkScrollHint').hidden = !moreBelow;
    };
    const updateScrollCue = () => {
      const el = this.el('folkList');
      // BetaUI (loi 2): can chieu cao list theo so hang TRON — hang cuoi
      // nhin thay khong bi cat nua o mep duoi khi chua cuon (truoc day o
      // 720 hang 5 cat 17px, o 800 hang 6 cat 29px). Chi can khi vua
      // >= 2 hang tron; it hon thi giu nguyen chieu cao tu nhien.
      // Do bang rect (phan so) + ceil de het lech 1px lam tron; phai xoa
      // maxHeight inline truoc khi do — neu khong chieu cao doc duoc la
      // chieu cao da bi bop cua lan can truoc, chi thu hep chu khong bao
      // gio no lai duoc (loi gap o codex khi doi tab).
      const rows = el.querySelectorAll<HTMLElement>('.folk-row');
      if (rows.length > 0) {
        el.style.maxHeight = '';
        const avail = el.getBoundingClientRect().height;
        const rowH = rows[0].getBoundingClientRect().height;
        const gap = parseFloat(getComputedStyle(el).rowGap) || 8;
        const n = Math.max(1, Math.floor((avail + gap) / (rowH + gap)));
        if (n >= 2) el.style.maxHeight = String(Math.ceil(n * rowH + (n - 1) * gap)) + 'px';
      }
      updateFolkScrollCue();
    };
    // P6 farm: 2 nut tab (tao 1 lan, dung lai qua cac lan mo dialog).
    const tabsEl = folkTabsEl!;
    if (!tabsEl.querySelector('.folk-tab')) {
      for (const [tab, label] of [['folk', 'DÂN LÀNG'], ['farm', 'NÔNG TRẠI']] as const) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'folk-tab';
        b.dataset.tab = tab;
        b.textContent = label;
        b.addEventListener('click', () => {
          this.folkTab = tab;
          folkHintEl.hidden = true;
          render();
        });
        tabsEl.appendChild(b);
      }
    }
    // P6 farm: ve tab NONG TRAI vao #folkList (tai dung kieu hang .folk-poi-row).
    function renderFarmTab(list: HTMLElement, tab: FolkFarmTabData): void {
      const sec = (title: string): HTMLElement => {
        const s = document.createElement('div');
        s.className = 'folk-poi-section';
        const h = document.createElement('div');
        h.className = 'folk-poi-head';
        h.textContent = title;
        s.appendChild(h);
        list.appendChild(s);
        return s;
      };
      const line = (parent: HTMLElement, l: FolkFarmTabLine): void => {
        const row = document.createElement('div');
        row.className = 'folk-poi-row folk-farm-line' + (l.warn ? ' warn' : '');
        const nm = document.createElement('div');
        nm.className = 'folk-poi-name';
        const b = document.createElement('b');
        b.textContent = (l.locked ? '🔒 ' : '') + l.title;
        const small = document.createElement('small');
        small.textContent = l.detail;
        nm.appendChild(b);
        nm.appendChild(small);
        row.appendChild(nm);
        parent.appendChild(row);
      };
      const linesOrEmpty = (parent: HTMLElement, lines: FolkFarmTabLine[], emptyText: string): void => {
        if (!lines.length) {
          const row = document.createElement('div');
          row.className = 'folk-poi-row';
          const nm = document.createElement('div');
          nm.className = 'folk-poi-name';
          const small = document.createElement('small');
          small.textContent = emptyText;
          nm.appendChild(small);
          row.appendChild(nm);
          parent.appendChild(row);
          return;
        }
        for (const l of lines) line(parent, l);
      };
      const sum = document.createElement('p');
      sum.className = 'folk-farm-summary';
      sum.textContent = tab.summary;
      list.appendChild(sum);
      const q = document.createElement('p');
      q.className = 'folk-farm-quest';
      q.textContent = '🔓 ' + tab.questLine;
      list.appendChild(q);
      linesOrEmpty(sec(`RUỘNG (${tab.plots.length} ô)`), tab.plots, 'Chưa đặt ô ruộng nào — vào mục ĐẶT CHỖ bên dưới để đặt ô đầu tiên.');
      linesOrEmpty(sec('CHUỒNG'), tab.coops, 'Chưa dựng chuồng nào.');
      linesOrEmpty(sec('AO CÁ'), tab.ponds, 'Chưa đào ao nào.');
      line(sec('BẾP NẤU'), tab.kitchen);
      linesOrEmpty(sec('CÔNG THỨC NẤU ĂN'), tab.recipes, 'Chưa mở món nào — làm quest N4 để mở bếp nấu.');
      const placeSec = sec('ĐẶT CHỖ — CÔNG TRÌNH FARM');
      for (const p of tab.placeRows) {
        const row = document.createElement('div');
        row.className = 'folk-poi-row';
        const nm = document.createElement('div');
        nm.className = 'folk-poi-name';
        const b = document.createElement('b');
        b.textContent = p.name;
        const small = document.createElement('small');
        small.textContent = p.status + (p.placeLabel ? ' · ' + p.placeLabel : '');
        nm.appendChild(b);
        nm.appendChild(small);
        row.appendChild(nm);
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'folk-place-btn' + (p.available ? '' : ' locked');
        pb.textContent = p.available ? 'ĐẶT CHỖ' : '🔒 ĐẶT CHỖ';
        pb.disabled = !onPlaceFarm;
        pb.title = p.available ? 'Mở chế độ đặt đồ farm trong sân làng (chỉ ban ngày)' : (p.hint ?? 'Chưa mở');
        pb.addEventListener('click', () => {
          if (!p.available) {
            if (p.hint) setFolkHint(p.hint);
            return;
          }
          onPlaceFarm?.(p.kind);
        });
        row.appendChild(pb);
        placeSec.appendChild(row);
      }
    }
    render();
    // Round2-C: cap nhat mo + hint khi nguoi choi cuon (chi gan 1 lan —
    // list ton tai qua cac lan mo dialog; updateFolkScrollCue chi doi
    // class/hint, khong do lai maxHeight nen khong danh nhau voi scroll).
    const folkListEl = this.el('folkList');
    if (!folkListEl.dataset.scrollCueBound) {
      folkListEl.dataset.scrollCueBound = '1';
      folkListEl.addEventListener('scroll', updateFolkScrollCue, { passive: true });
    }
    // Round3-C: cue phai la ham LIVE cua trang thai cuon, khong phai anh
    // chup theo su kien scroll (xem ghi chu o dau file patch). Vong rAF
    // hoi lai moi khung khi dialog mo; ResizeObserver can lai maxHeight
    // khi list doi co (font load xong, hang cao them...). Ca hai deu
    // hoi tu (cung gia tri -> khong doi DOM) nen khong lap vo han.
    let folkCueRaf = 0;
    const folkCueTick = () => {
      if (!this.folkDialog.open) return;
      updateFolkScrollCue();
      folkCueRaf = requestAnimationFrame(folkCueTick);
    };
    folkCueRaf = requestAnimationFrame(folkCueTick);
    let folkListRO: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      folkListRO = new ResizeObserver(() => { if (this.folkDialog.open) updateScrollCue(); });
      folkListRO.observe(folkListEl);
    }
    this.el('closeFolkBtn').onclick = () => this.closeDialog(this.folkDialog, 'done');
    this.folkDialog.onclose = () => {
      cancelAnimationFrame(folkCueRaf);
      folkListRO?.disconnect();
      this.folkDialog.returnValue = '';
      this.focusCanvas();
      onClose();
    };
    this.openDialog(this.folkDialog);
    // Do lai sau khi dialog da mo (luc render() chay dialog con dong nen
    // clientHeight = 0, khong do duoc); + them 1 nhip nua cho chac.
    requestAnimationFrame(() => {
      updateScrollCue();
      requestAnimationFrame(updateScrollCue);
    });
  }

  closeFolkDialog() {
    this.closeDialog(this.folkDialog, 'toggle');
  }

  isFolkOpen(): boolean {
    return this.folkDialog.open;
  }

  /** GĐ4: màn Mở khóa bằng Hồn (giữa các lần chơi). Mua/đeo xong lưu ngay ở phía game. */
  openRogueDialog(
    getMeta: () => RogueMetaData,
    onBuyGun: (id: RogueGunId) => boolean,
    onBuyCharm: (id: RogueCharmId) => boolean,
    onToggleCharm: (id: RogueCharmId) => boolean,
    onBuyDog: (id: RogueDogId) => boolean,
    // Y tuong 9 — mua nang cap meo Mun bang Hon (cung tab CHO MUC).
    onBuyCat: (id: RogueCatId) => boolean,
    onOfferBlessing: (id: string) => boolean,
    onBuyDmg: () => boolean,
    // Huong C phase 4: mua mod vinh vien mo dau bang Hon.
    onBuyMod: (id: PermanentModId) => boolean,
    onResetVillage: () => void,
    // Audit2 2.13: callback khi dialog dong (de game mo giua run tiep tuc choi).
    onClose?: () => void,
  ) {
    const row = (
      name: string,
      desc: string,
      owned: boolean,
      action: { label: string; disabled: boolean; equipped?: boolean; onClick: () => void } | null,
      ownedLabel: string = 'ĐÃ MỞ',
    ) => {
      const wrap = document.createElement('div');
      wrap.className = 'rogue-row' + (owned ? ' owned' : '');
      const nm = document.createElement('div');
      nm.className = 'rogue-name';
      const b = document.createElement('b');
      b.textContent = name;
      const small = document.createElement('small');
      small.textContent = desc;
      nm.appendChild(b);
      nm.appendChild(small);
      wrap.appendChild(nm);
      if (action) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rogue-buy' + (action.equipped ? ' equipped' : '');
        btn.textContent = action.label;
        btn.disabled = action.disabled;
        btn.addEventListener('click', () => {
          action.onClick();
          render();
        });
        wrap.appendChild(btn);
      } else {
        const badge = document.createElement('span');
        badge.className = 'rogue-badge';
        badge.textContent = ownedLabel;
        wrap.appendChild(badge);
      }
      return wrap;
    };
    const render = () => {
      const meta = getMeta();
      this.el('rogueHonValue').textContent = `${meta.hon}`;
      this.el('rogueRecords').textContent = `ĐÊM CAO NHẤT ${meta.bestNight} · CẤP HIỂM ${meta.danger}${meta.titles.length ? ` · TƯỚC HIỆU: ${meta.titles.join(', ')}` : ''}`;
      const guns = this.el('rogueGuns');
      guns.innerHTML = '';
      for (const id of ROGUE_GUN_IDS) {
        // Y tuong 7: khung HIEM chi ban o ghe Chu Tu — khong hien o man
        // Mo khoa (nguoi choi chi gap o menu ghe, dem thuong nhan ghe).
        if (MERCHANT_ONLY_ROGUE_GUNS.has(id)) continue;
        const def = WEAPON_DEFINITIONS[ROGUE_GUN_TO_WEAPON[id]];
        const owned = meta.guns.includes(id);
        guns.appendChild(row(
          def.name,
          def.description,
          owned,
          owned ? null : { label: `MỞ · ${ROGUE_GUN_COSTS[id]} HỒN`, disabled: meta.hon < ROGUE_GUN_COSTS[id], onClick: () => onBuyGun(id) },
        ));
      }
      const charms = this.el('rogueCharms');
      charms.innerHTML = '';
      for (const id of ROGUE_CHARM_IDS) {
        const def = ROGUE_CHARM_DEFS[id];
        const owned = meta.charms.includes(id);
        const equipped = meta.equippedCharms.includes(id);
        charms.appendChild(row(
          def.name,
          def.desc,
          owned,
          owned
            ? { label: equipped ? 'ĐANG ĐEO ✓' : 'ĐEO', disabled: !equipped && meta.equippedCharms.length >= MAX_EQUIPPED_CHARMS, equipped, onClick: () => onToggleCharm(id) }
            : { label: `MỞ · ${def.cost} HỒN`, disabled: meta.hon < def.cost, onClick: () => onBuyCharm(id) },
        ));
      }
      const dogs = this.el('rogueDogs');
      dogs.innerHTML = '';
      for (const id of ROGUE_DOG_IDS) {
        const def = ROGUE_DOG_DEFS[id];
        const owned = meta.dog.includes(id);
        dogs.appendChild(row(
          def.name,
          def.desc,
          owned,
          owned ? null : { label: `MỞ · ${def.cost} HỒN`, disabled: meta.hon < def.cost, onClick: () => onBuyDog(id) },
        ));
      }
      // Y tuong 9 — MÈO MUN: 2 nang cap Hon, cung tab CHO MUC (meo la ban
      // dong hanh thu 2, khong tach tab rieng).
      const cats = this.el('rogueCats');
      cats.innerHTML = '';
      for (const id of ROGUE_CAT_IDS) {
        const def = ROGUE_CAT_DEFS[id];
        const owned = meta.cat.includes(id);
        cats.appendChild(row(
          def.name,
          def.desc,
          owned,
          owned ? null : { label: `MỞ · ${def.cost} HỒN`, disabled: meta.hon < def.cost, onClick: () => onBuyCat(id) },
        ));
      }
      // H7 3.3: ren suc manh vo tan — moi lan +8% sat thuong vinh vien (lay tu hang so).
      const dmgNote = document.getElementById('rogueDmgNote');
      if (dmgNote) dmgNote.textContent = `· +${Math.round(ENDLESS_DMG_PER_STEP * 100)}% sát thương mỗi lần, giá tăng dần`;
      const dmg = this.el('rogueDmg');
      dmg.innerHTML = '';
      dmg.appendChild(row(
        `Rèn sức mạnh (đã rèn ${meta.dmgBonus} lần)`,
        `Sát thương hiện tại +${Math.round((endlessDmgMult(meta) - 1) * 100)}% — mỗi lần rèn +${Math.round(ENDLESS_DMG_PER_STEP * 100)}% vĩnh viễn, giá tăng dần`,
        meta.dmgBonus > 0,
        { label: `RÈN · ${endlessDmgCost(meta)} HỒN`, disabled: meta.hon < endlessDmgCost(meta), onClick: () => onBuyDmg() },
      ));
      // Audit 2.5: hien 100 Hon chon truoc 1 phuoc cho dem sau (lap lai duoc).
      const offering = this.el('rogueOffering');
      offering.innerHTML = '';
      for (const id of NIGHT_BLESSING_IDS) {
        const def = NIGHT_BLESSING_DEFS[id];
        const chosen = meta.offeredBlessing === id;
        const dpsM = blessingDpsMult(id);
        const dpsNote = dpsM === 1 ? '' : ` DPS ròng ${Math.round((dpsM - 1) * 100) >= 0 ? '+' : ''}${Math.round((dpsM - 1) * 100)}%.`;
        offering.appendChild(row(
          def.name,
          chosen ? `${def.desc}${dpsNote} — đã hiến, đêm sau tự áp, phần lợi mạnh hơn 25%` : def.desc + dpsNote + ' Hiến: phần lợi của phước mạnh hơn 25% đêm đó.',
          chosen,
          chosen ? null : { label: `HIẾN · ${OFFERING_HON_COST} HỒN`, disabled: meta.hon < OFFERING_HON_COST || !!meta.offeredBlessing, onClick: () => onOfferBlessing(id) },
        ));
      }
      // Huong C phase 4: MOD VINH VIEN o lo ren — mua 1 lan bang Hon, ap
      // moi run tu dau (khong mua lai, khong mua trung). Hien trong tab
      // HIEN & REN, duoi muc Ren suc manh.
      const mods = this.el('rogueMods');
      mods.innerHTML = '';
      for (const id of PERMANENT_MOD_IDS) {
        const def = PERMANENT_MOD_DEFS[id];
        const owned = (meta.permanentMods ?? []).includes(id);
        mods.appendChild(row(
          def.name,
          `${def.desc} — mua 1 lần, áp mọi run từ đầu.`,
          owned,
          owned ? null : { label: `MỞ · ${def.cost} HỒN`, disabled: meta.hon < def.cost, onClick: () => onBuyMod(id) },
          'ĐÃ MUA',
        ));
      }
    };
    render();
    // Audit 4.6: tab SUNG/BUA/CHO/HIEN&REN — chi hien 1 nhom 1 luc.
    const tabs = Array.from(this.rogueDialog.querySelectorAll<HTMLButtonElement>('.rogue-tab'));
    const panes = Array.from(this.rogueDialog.querySelectorAll<HTMLElement>('.rogue-tabpane'));
    // Audit2 2.2: hint cuon + fade mep duoi khi tab dang mo con noi dung ben
    // duoi (mau updateScrollCue o bang dan); an khi da cuon toi day.
    const updateRogueScrollCue = () => {
      const pane = panes.find((p) => !p.hidden);
      if (!pane) return;
      const moreBelow = pane.scrollHeight > pane.clientHeight + 4 && pane.scrollTop < pane.scrollHeight - pane.clientHeight - 4;
      pane.classList.toggle('can-scroll', moreBelow);
      this.el('rogueScrollHint').hidden = !moreBelow;
    };
    for (const p of panes) p.addEventListener('scroll', updateRogueScrollCue, { passive: true });
    const selectTab = (tab: string) => {
      for (const t of tabs) t.classList.toggle('on', t.dataset.tab === tab);
      for (const p of panes) p.hidden = p.dataset.pane !== tab;
      const pane = panes.find((p) => !p.hidden);
      pane?.scrollTo({ top: 0 });
      updateRogueScrollCue();
    };
    for (const t of tabs) t.addEventListener('click', () => selectTab(t.dataset.tab ?? 'guns'));
    selectTab('guns');
    // GĐ6: xây lại làng từ đầu — bấm 2 lần để xác nhận (không có hộp xác nhận riêng)
    const resetBtn = this.el('resetVillageBtn') as HTMLButtonElement;
    const RESET_LABEL = 'XÂY LẠI LÀNG TỪ ĐẦU';
    const RESET_ARM_LABEL = 'BẤM LẠI ĐỂ XÓA LÀNG + HỒN';
    let resetArmed = false;
    let resetArmTimer: number | null = null;
    const disarmReset = () => {
      resetArmed = false;
      if (resetArmTimer !== null) { window.clearTimeout(resetArmTimer); resetArmTimer = null; }
      resetBtn.textContent = RESET_LABEL;
    };
    resetBtn.textContent = RESET_LABEL;
    resetBtn.onclick = () => {
      if (!resetArmed) {
        resetArmed = true;
        resetBtn.textContent = RESET_ARM_LABEL;
        if (resetArmTimer !== null) window.clearTimeout(resetArmTimer);
        resetArmTimer = window.setTimeout(() => disarmReset(), 5000);
        return;
      }
      disarmReset();
      onResetVillage();
      render();
    };
    this.el('closeRogueBtn').onclick = () => this.closeDialog(this.rogueDialog, 'done');
    this.rogueDialog.onclose = () => {
      this.rogueDialog.returnValue = '';
      disarmReset();
      this.focusCanvas();
      onClose?.();
    };
    this.openDialog(this.rogueDialog);
    // Audit2 2.2: do lai sau khi dialog da mo (luc render chay dialog con
    // dong nen clientHeight = 0, khong do duoc).
    requestAnimationFrame(() => {
      updateRogueScrollCue();
      requestAnimationFrame(updateRogueScrollCue);
    });
  }

  /** FARM P4: menu chon chung cho farm (tha giong o ao / ban o sap / chon
   *  mon o bep — P5 dung lai). Moi hang 1 nut hanh dong; bam xong render
   *  lai (so luong/gia cap nhat) nhu rogue dialog. Dong dialog thi choi
   *  tiep (game dang PAUSED luc mo thi ve PLAYING qua onClose). */
  // IDEA-MERCHANT: subtitle cho phep la ham — menu thuong nhan hien $/Hon
  // hien tai, mua xong render() lai phai cap nhat so (chuoi tinh se cu).
  // Cac caller cu truyen chuoi van chay nhu truoc.
  openFarmChoiceDialog(
    title: string,
    subtitle: string | (() => string),
    getRows: () => FarmChoiceRow[],
    onClose?: () => void,
  ) {
    const render = () => {
      this.el('farmTitle').textContent = title;
      this.el('farmSubtitle').textContent = typeof subtitle === 'function' ? subtitle() : subtitle;
      const list = this.el('farmRows');
      list.innerHTML = '';
      for (const row of getRows()) {
        const wrap = document.createElement('div');
        wrap.className = 'rogue-row';
        const nm = document.createElement('div');
        nm.className = 'rogue-name';
        const b = document.createElement('b');
        b.textContent = row.name;
        const small = document.createElement('small');
        small.textContent = row.desc;
        nm.appendChild(b);
        nm.appendChild(small);
        wrap.appendChild(nm);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rogue-buy';
        btn.textContent = row.label;
        btn.disabled = row.disabled;
        btn.addEventListener('click', () => {
          row.onClick();
          render();
        });
        wrap.appendChild(btn);
        list.appendChild(wrap);
      }
    };
    render();
    this.el('closeFarmBtn').onclick = () => this.closeDialog(this.farmDialog, 'done');
    this.farmDialog.onclose = () => {
      this.farmDialog.returnValue = '';
      this.focusCanvas();
      onClose?.();
    };
    this.openDialog(this.farmDialog);
  }

  /** FARM P4: dong menu farm (vd khi het ngay / vao che do dat). */
  closeFarmDialog(): void {
    if (this.farmDialog.open) this.closeDialog(this.farmDialog, 'done');
  }

  /** Audit5-fix-ui (F#9): doi chuoi seed o lobby thanh so uint32 — rong
   *  thi undefined (ngau nhien), chu so thi dung so do, chu thi hash
   *  FNV-1a de chu cung cho ra 1 ban do on dinh. */
  private parseSeedInput(raw: string): number | undefined {
    const t = raw.trim();
    if (!t) return undefined;
    if (/^\d+$/.test(t)) return Number(t) >>> 0;
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  openPauseDialog(onResume: () => void, onOpenSettings: () => void, onBackToMenu: () => void, seed?: number, permanentMods?: readonly string[]) {
    this.el('resumeBtn').onclick = () => this.closeDialog(this.pauseDialog, 'resume');
    this.el('pauseSettingsBtn').onclick = () => onOpenSettings();
    this.el('pauseRestartBtn').onclick = () => this.closeDialog(this.pauseDialog, 'menu');

    this.pauseDialog.onclose = () => {
      const val = this.pauseDialog.returnValue;
      this.pauseDialog.returnValue = '';
      this.focusCanvas();
      if (val === 'menu') onBackToMenu();
      else onResume();
    };

    const pauseEvents = this.el('pauseEvents');
    // Audit5-fix-ui (F#9): hien seed ban do cua run nay de user ghi lai /
    // nhap lai o lobby.
    const pauseSeed = this.el('pauseSeedLine');
    if (seed !== undefined) {
      pauseSeed.textContent = `SEED BẢN ĐỒ: ${seed}`;
      pauseSeed.removeAttribute('hidden');
    } else {
      pauseSeed.setAttribute('hidden', '');
    }
    // Huong C phase 5: tom tat mod vinh vien dang co trong run (1 dong,
    // dung lai class .pause-seed — khong them mau moi). An khi chua mua mod nao.
    const pauseMods = this.el('pauseModsLine');
    const ownedMods = (permanentMods ?? []).filter((id) => id in PERMANENT_MOD_DEFS);
    if (ownedMods.length > 0) {
      pauseMods.textContent = `MOD VĨNH VIỄN: ${ownedMods.map((id) => PERMANENT_MOD_DEFS[id as PermanentModId].name).join(' · ')}`;
      pauseMods.removeAttribute('hidden');
    } else {
      pauseMods.setAttribute('hidden', '');
    }
    if (this.clockLabelFull) {
      pauseEvents.removeAttribute('hidden');
      // Audit 4.14: 14 muc su kien khong con la 1 doan dac — tach thanh danh
      // sach 2 cot, moi muc 1 dong de quet nhanh; muc dau (NGAY/DEM n) len tieu de.
      const parts = this.clockLabelFull.split(' · ').filter((p) => p.trim().length > 0);
      const titleEl = pauseEvents.querySelector('.pause-events-title');
      if (titleEl) titleEl.textContent = parts.length > 0 ? `SỰ KIỆN HÔM NAY — ${parts[0]}` : 'SỰ KIỆN HÔM NAY';
      const listEl = pauseEvents.querySelector('.pause-events-list');
      if (listEl) {
        listEl.innerHTML = '';
        for (const part of parts.slice(1)) {
          const li = document.createElement('li');
          li.textContent = part;
          listEl.appendChild(li);
        }
      }
    } else {
      pauseEvents.setAttribute('hidden', '');
    }
    this.openDialog(this.pauseDialog);
  }

  openGameOverDialog(
    stats: {
      wave: number;
      kills: number;
      score: number;
      bioEarned: number;
    honEarned?: number;
    cashKept?: number;
      isNewRecord: boolean;
      isVictory?: boolean;
      /** Vong 19 — cai thien E: dan con lai + cong duc (chi co o map song) */
      alive?: number;
      deeds?: number;
      /** Mùa Nước Đen chapters: story framing instead of the arena wording */
      story?: { badge: string; title: string; text: string; waveLabel: string; killsLabel: string; playLabel: string };
    },
    onPlayAgain: () => void,
    onOpenLab: () => void,
    onOpenRogue: () => void,
    onBackToMenu: () => void
  ) {
    const card = this.gameOverDialog.querySelector('.gameover-card');
    const badge = card?.querySelector('.modal-badge');
    const title = this.el('gameOverTitle');
    if (stats.isVictory) {
      card?.classList.add('victory');
      if (badge) {
        badge.className = 'modal-badge';
        badge.textContent = 'RÚT AN TOÀN';
      }
      title.textContent = 'ĐÃ RÚT KHỎI ĐẤU TRƯỜNG!';
    } else {
      card?.classList.remove('victory');
      if (badge) {
        badge.className = 'modal-badge danger';
        badge.textContent = 'HẾT MÙA NƯỚC';
      }
      title.textContent = 'BẠN ĐÃ NGÃ XUỐNG';
    }

    const storyEl = this.el('gameOverStory');
    if (stats.story) {
      if (badge) badge.textContent = stats.story.badge;
      title.textContent = stats.story.title;
      storyEl.textContent = stats.story.text;
      storyEl.toggleAttribute('hidden', !stats.story.text);
    } else {
      storyEl.setAttribute('hidden', '');
    }
    this.el('finalWaveLbl').textContent = stats.story?.waveLabel ?? 'ĐÊM ĐÃ QUA';
    this.el('finalKillsLbl').textContent = stats.story?.killsLabel ?? 'NGƯỜI CHÌM ĐÃ HẠ';
    this.el('playAgainBtn').textContent = stats.story?.playLabel ?? 'ĐI LẠI TỪ ĐẦU';

    this.el('finalWave').textContent = String(stats.wave);
    this.el('finalKills').textContent = String(stats.kills);
    this.el('finalScore').textContent = stats.score.toLocaleString('en-US');
    this.el('finalBioEarned').textContent = `+${stats.bioEarned} NGỌC TRAI`;
    this.el('finalHonEarned').textContent = `+${stats.honEarned ?? 0} HỒN`;
    this.el('finalCashKept').textContent = `+${stats.cashKept ?? 0}`;
    // Vong 19 — cai thien E: dan con lai + cong duc (an o khi map dau truong khong co du lieu)
    this.el('finalAliveBox').toggleAttribute('hidden', stats.alive === undefined);
    this.el('finalDeedsBox').toggleAttribute('hidden', stats.deeds === undefined);
    this.el('finalAlive').textContent = String(stats.alive ?? 0);
    this.el('finalDeeds').textContent = String(stats.deeds ?? 0);

    const rec = this.el('newRecordBanner');
    if (stats.isNewRecord) rec.removeAttribute('hidden');
    else rec.setAttribute('hidden', '');

    this.el('openLabFromOverBtn').onclick = () => onOpenLab();
    this.el('openRogueFromOverBtn').onclick = () => onOpenRogue();
    this.el('backToMenuBtn').onclick = () => {
      this.closeDialog(this.gameOverDialog, 'menu');
      this.gameOverDialog.returnValue = '';
      onBackToMenu();
    };
    this.el('playAgainBtn').onclick = async () => {
      this.closeDialog(this.gameOverDialog, 'replay');
      this.gameOverDialog.returnValue = '';
      this.focusCanvas();
      this.showRunLoading('Đang dọn lại làng...');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      onPlayAgain();
      await new Promise((r) => requestAnimationFrame(r));
      this.hideRunLoading();
    };

    this.openDialog(this.gameOverDialog);
  }

  /** M5: man chuc mung moc dem 30 — dialog kieu ending nhung cho choi tiep. */
  openMilestoneDialog(title: string, text: string, onContinue: () => void, badge?: string) {
    this.el('milestoneTitle').textContent = title;
    if (badge) this.el('milestoneBadge').textContent = badge;
    this.el('milestoneStory').textContent = text;
    this.el('milestoneContinueBtn').onclick = () => {
      this.closeDialog(this.milestoneDialog, 'continue');
      this.milestoneDialog.returnValue = '';
      onContinue();
    };
    this.milestoneDialog.onclose = () => {
      this.milestoneDialog.returnValue = '';
      if (!this.isAnyModalOpen()) this.focusCanvas();
    };
    this.openDialog(this.milestoneDialog);
  }
}
