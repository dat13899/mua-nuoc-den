import { BossVariant, EliteAffix, MapId, OperatorId, WeaponType, ZombieType } from './types';
import { buildFolkSheets, buildHeldGuns, drownedThumbs, folkPortraits } from './sprite_gen';

export interface SpriteSheetMeta {
  /** PNG sheet, or a canvas drawn in code (sprite_gen.ts) */
  img: HTMLImageElement | HTMLCanvasElement;
  frameW: number;
  frameH: number;
  cols: number;
  rows: number;
  /** Hand mount + neck row (sheet px, goc tren-trai); mac dinh = FOLK_FRAME — hero 64 co gia tri rieng */
  handX?: number;
  handY?: number;
  neckY?: number;
  /** Diem neo cua hieu ung trong khung (sheet px, goc tren-trai) — dung cho
      drawSheetFramePivot: muzzle (dau nong), poof/dirt (chan), beam (goc trai).
      Mac dinh = tam khung. Lay tu pixelfx pivot trong fx_manifest.json. */
  pivotX?: number;
  pivotY?: number;
  /** Hero v11 sheet (30 rows x 8 cols, S/E/N x 10 anims): resolver o player.ts
      dung bang anim rieng thay vi layout 2 hang cu; hand theo huong. */
  heroV11?: boolean;
  /** Diem tay cam sung theo huong (sheet px, goc tren-trai) — tu hero_v11.json points.hand */
  handByDir?: { S: { x: number; y: number }; E: { x: number; y: number }; N: { x: number; y: number } };
  /** Solid-colour silhouettes of the whole sheet (code-drawn sheets only) for hit flash and status tints */
  tints?: Partial<Record<'white' | 'ice' | 'fire' | 'mud' | 'blood' | 'soot', HTMLCanvasElement>>;
}

/** 21 loai duoc spawn affix tinh anh (spawner.ts) — dot 2 nhom A them 5 loai,
 * nhom B them 4 loai (SHIELDER/DRUMMER/BLOATER/SHELLBACK), dot 3 them 3 loai
 * (REGROWER/MUDDY/TRAPPER). WISP/THROWER/MIMIC/MISTLING + 6 trum mini
 * khong nhan affix (MIMIC gia thung/dan keu cuu, MISTLING da nua trong suot,
 * affix se lam lo hinh / roi mat). */
const ZOMBIE_AFFIX_TYPES: ZombieType[] = [
  ZombieType.WALKER, ZombieType.RUNNER, ZombieType.TANK, ZombieType.SWIMMER, ZombieType.GRABBER,
  ZombieType.DIVER, ZombieType.CLIMBER, ZombieType.BURROWER, ZombieType.CHARGER,
  ZombieType.LEECHER, ZombieType.SLAMMER, ZombieType.BLINDER, ZombieType.SCREAMER, ZombieType.MENDER,
  ZombieType.SHIELDER, ZombieType.DRUMMER, ZombieType.BLOATER, ZombieType.SHELLBACK,
  ZombieType.REGROWER, ZombieType.MUDDY, ZombieType.TRAPPER,
];
const ZOMBIE_AFFIXES: EliteAffix[] = ['SHOCK', 'BLAZING', 'ARMORED', 'VAMPIRIC'];

function loadImage(src: string, onLoad?: () => void): HTMLImageElement {
  const img = new Image();
  if (onLoad) {
    img.addEventListener('load', onLoad, { once: true });
  }
  img.src = src;
  return img;
}

function loadSheet(src: string, frameW: number, frameH: number, cols: number, rows: number, onLoad?: () => void, pivot?: [number, number]): SpriteSheetMeta {
  const meta: SpriteSheetMeta = { img: loadImage(src, onLoad), frameW, frameH, cols, rows };
  if (pivot) {
    meta.pivotX = pivot[0];
    meta.pivotY = pivot[1];
  }
  return meta;
}

/** Silhouette dac mau cua ca sheet (nhu makeSheet trong sprite_gen) — cho hit flash + grime.
    Mau dung lai literal da co trong src, khong them mau moi. */
function buildSheetTints(img: HTMLImageElement | HTMLCanvasElement): SpriteSheetMeta['tints'] {
  const w = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width;
  const h = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height;
  const tints: SpriteSheetMeta['tints'] = {};
  for (const [k, c] of [
    ['white', '#fff6e0'],
    ['ice', '#8fe8f4'],
    ['fire', '#ff8a3a'],
    ['mud', '#5e4222'],
    ['blood', '#3e4a26'],
    ['soot', '#16120e'],
  ] as const) {
    const t = document.createElement('canvas');
    t.width = w;
    t.height = h;
    const tctx = t.getContext('2d');
    if (!tctx) continue;
    tctx.drawImage(img, 0, 0);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = c;
    tctx.fillRect(0, 0, t.width, t.height);
    tints[k] = t;
  }
  return tints;
}

export class GameAssets {
  props: {
    mine: HTMLImageElement;
  };

  // G3 asset sweep: pixelfx bake — explosion/toxic/cryo/bless/curse đều 16 khung
  // (xem scripts/bake_g3.py trong assetsweep-scripts/g3).
  // G1 fx-pixelfx: muzzle theo họ súng + hit spark / crit (bake_fx.py, fx_manifest.json).
  vfxSheets: {
    explosion: SpriteSheetMeta;
    toxic: SpriteSheetMeta;
    cryo: SpriteSheetMeta;
    bless: SpriteSheetMeta;
    curse: SpriteSheetMeta;
    muzzlePistol: SpriteSheetMeta;
    muzzleShotgun: SpriteSheetMeta;
    muzzleSmg: SpriteSheetMeta;
    muzzleCannon: SpriteSheetMeta;
    muzzleZap: SpriteSheetMeta;
    hitSpark: SpriteSheetMeta;
    critHit: SpriteSheetMeta;
    // G3 fx-pixelfx: poof (quai chet tan bien) + dirt (quai troi len)
    poof: SpriteSheetMeta;
    dirt: SpriteSheetMeta;
    // G5 fx-pixelfx: ripples (vong gon nuoc nho)
    ripples: SpriteSheetMeta;
    // G6 fx-pixelfx: meteor roi + cham dat, ngon lua duoc
    meteorFall: SpriteSheetMeta;
    meteorImpact: SpriteSheetMeta;
    torchFlame: SpriteSheetMeta;
    // G7 fx-pixelfx: beam railgun (tim/vang)
    beam: SpriteSheetMeta;
    beamGold: SpriteSheetMeta;
    // G8 fx-pixelfx: nhat do lap lanh
    collect: SpriteSheetMeta;
  };

  pickups: {
    medkit: HTMLImageElement;
    armor: HTMLImageElement;
    ammo: HTMLImageElement;
    bioshard: HTMLImageElement;
  };

  // 1:1 True Pixel Art Asset Pack (480x270 native grid)
  /** Procedural maps (Bến Đầu Nguồn) have no tile atlas */
  pixelTiles: Partial<Record<MapId, HTMLImageElement>>;
  pixelWalls: Partial<Record<MapId, HTMLImageElement>>;
  pixelOperatorSheets: Record<OperatorId, SpriteSheetMeta>;
  /** Sprite 64x64 nhan vat chinh ve tay v10 (dau+non v8, than v9) — ghi de VANGUARD trong useRiverFolkArt */
  pixelHeroV10: SpriteSheetMeta;
  /** Hero v11: sheet PNG 64x64 (30 hang x 8 cot, 10 anim x 3 huong S/E/N) —
      thay v10 lam sheet VANGUARD; v10 GIU LAI de co duong ve. */
  pixelHeroV11: SpriteSheetMeta;
  /** Hero v12 (redraw-chars): sheet moi ve theo README muc 13, CUNG layout
      30 hang x 8 cot / bang anim nhu v11 nen dung chung co `heroV11` + bang
      HERO_V11_* o player.ts; chi khac diem tay (handByDir) + chan dung. */
  pixelHeroV12: SpriteSheetMeta;
  /** Hero forge (agent-sprite-forge PixelSpec): CUNG layout 30 hang x 8 cot /
      bang anim nhu v11/v12 nen dung chung co `heroV11` + bang HERO_V11_* o
      player.ts; diem tay giong he v12 (handByDir S(32,48) E(45,41) N(38,40)). */
  pixelHeroForge: SpriteSheetMeta;
  /** Dam dong + Nguoi la v12 (redraw-chars): sheet 64x64 luoi 5x4, ve moi
      (mat 0-7, toc roi x4, kid x2, militia x2, stranger x3) — giu nguyen
      layout + CROWD_* o villagers.ts de drawCrowdFace dung duoc. */
  pixelCrowdSheet: SpriteSheetMeta;
  /** Ba Ngoai v12 (redraw-chars): sheet 12 hang x 8 cot nhu 10 sheet ten
      rieng khac; chi dung chan dung cho khung thoai — o (col 2, row 0) ve
      rieng chan dung bust nen game.ts (drawImage(gImg, 128, 0, 64, 64, …))
      khong can sua. */
  pixelGrandmaSheet: SpriteSheetMeta;
  pixelZombieSheets: Record<ZombieType, SpriteSheetMeta>;
  pixelBossTyrantSheet: SpriteSheetMeta;
  pixelBossOverlordSheet: SpriteSheetMeta;
  /** Overlay tinh anh v2 ve tay (2 khung idle/attack), key `${type}_${affix}` — blit rieng tren base */
  pixelAffixSheets: Partial<Record<string, SpriteSheetMeta>>;
  private zombieTintsDone = false;
  pixelWeaponsRot: Record<WeaponType, SpriteSheetMeta>;
  pixelCampfireSheet: SpriteSheetMeta;
  pixelProps: {
    barrelFuel: HTMLImageElement;
    barricade: HTMLImageElement;
    carWreck: HTMLImageElement;
  };

  constructor() {
    this.props = {
      mine: loadImage('/assets/sprites/prop_mine.png'),
    };

    this.vfxSheets = {
      explosion: loadSheet('/assets/sheets/fx_explosion_sheet.png', 128, 128, 8, 2),
      toxic: loadSheet('/assets/sheets/fx_explosion_toxic_sheet.png', 128, 128, 8, 2),
      cryo: loadSheet('/assets/sheets/fx_cryo_sheet.png', 128, 128, 8, 2),
      bless: loadSheet('/assets/sheets/fx_bless_sheet.png', 128, 68, 8, 2),
      curse: loadSheet('/assets/sheets/fx_curse_sheet.png', 168, 128, 8, 2),
      // G1 fx-pixelfx: pivot = pixelfx pivot (dau nong) tu fx_manifest.json
      muzzlePistol: loadSheet('/assets/sheets/fx_muzzle_pistol_sheet.png', 96, 72, 2, 1, undefined, [44, 66]),
      muzzleShotgun: loadSheet('/assets/sheets/fx_muzzle_shotgun_sheet.png', 160, 88, 3, 1, undefined, [44, 82]),
      muzzleSmg: loadSheet('/assets/sheets/fx_muzzle_smg_sheet.png', 112, 72, 6, 1, undefined, [56, 66]),
      muzzleCannon: loadSheet('/assets/sheets/fx_muzzle_cannon_sheet.png', 208, 116, 2, 1, undefined, [48, 102]),
      muzzleZap: loadSheet('/assets/sheets/fx_muzzle_zap_sheet.png', 144, 112, 8, 1, undefined, [76, 56]),
      hitSpark: loadSheet('/assets/sheets/fx_hit_spark_sheet.png', 136, 80, 8, 2, undefined, [44, 64]),
      critHit: loadSheet('/assets/sheets/fx_crit_hit_sheet.png', 216, 136, 7, 2, undefined, [84, 106]),
      // G3 fx-pixelfx: poof (quai chet tan bien) + dirt (quai troi len khoi dat)
      poof: loadSheet('/assets/sheets/fx_poof_sheet.png', 112, 92, 5, 2, undefined, [56, 80]),
      dirt: loadSheet('/assets/sheets/fx_dirt_sheet.png', 260, 240, 3, 3, undefined, [130, 206]),
      // G5 fx-pixelfx: ripples (vong gon nuoc, 6 khung, pivot tam)
      ripples: loadSheet('/assets/sheets/fx_ripples_sheet.png', 136, 52, 6, 1, undefined, [68, 30]),
      // G6 fx-pixelfx: meteor (fire/meteor, pivot = diem cham dat) + duoc (fire/torch)
      meteorFall: loadSheet('/assets/sheets/fx_meteor_fall_sheet.png', 272, 232, 3, 2, undefined, [122, 208]),
      meteorImpact: loadSheet('/assets/sheets/fx_meteor_impact_sheet.png', 272, 232, 5, 2, undefined, [122, 208]),
      torchFlame: loadSheet('/assets/sheets/fx_torch_flame_sheet.png', 40, 78, 8, 1, undefined, [18, 80]),
      // G7 fx-pixelfx: beam railgun (arcane-beam tim/vang, pivot dau trai)
      beam: loadSheet('/assets/sheets/fx_arcane_beam_sheet.png', 214, 70, 6, 1, undefined, [0, 52]),
      beamGold: loadSheet('/assets/sheets/fx_arcane_beam_gold_sheet.png', 214, 70, 6, 1, undefined, [0, 52]),
      // G8 fx-pixelfx: nhat do (pickups/collect-burst, 10 khung, pivot tam duoi)
      collect: loadSheet('/assets/sheets/fx_collect_sheet.png', 112, 108, 5, 2, undefined, [56, 94]),
    };

    this.pickups = {
      medkit: loadImage('/assets/sprites/pickup_medkit.png'),
      armor: loadImage('/assets/sprites/pickup_armor.png'),
      ammo: loadImage('/assets/sprites/pickup_ammo.png'),
      bioshard: loadImage('/assets/sprites/pickup_bioshard.png'),
    };

    this.pixelTiles = {};
    this.pixelWalls = {};
    this.pixelOperatorSheets = {
      VANGUARD: loadSheet('/assets/pixel/op_vanguard.png', 28, 28, 8, 1),
      TECHNICIAN: loadSheet('/assets/pixel/op_technician.png', 28, 28, 8, 1),
      PYRO: loadSheet('/assets/pixel/op_pyro.png', 28, 28, 12, 1),
      PHANTOM: loadSheet('/assets/pixel/op_phantom.png', 28, 28, 12, 1),
    };
    // Zombie redraw-chars: sheet 64x64, 6 cot x 8 hang (idle x2, walk x4,
    // attack x4 hitFrame 2, hurt x1, stun x2, die x5, emerge x4, special x4).
    // Boss redraw-chars: sheet 128x128, 8 cot x 21 hang (H3: S/E/N x 7 hang).
    const zombieV3 = (src: string): SpriteSheetMeta => loadSheet(src, 64, 64, 6, 8, () => this.finishZombieSheets());
    const zombieV2 = (src: string): SpriteSheetMeta => loadSheet(src, 64, 64, 5, 1, () => this.finishZombieSheets());
    const bossV3 = (src: string): SpriteSheetMeta => loadSheet(src, 128, 128, 8, 21, () => this.finishZombieSheets());
    this.pixelZombieSheets = {
      [ZombieType.WALKER]: zombieV3('/assets/pixel/zom_walker.png'),
      [ZombieType.RUNNER]: zombieV3('/assets/pixel/zom_runner.png'),
      [ZombieType.TANK]: zombieV3('/assets/pixel/zom_tank.png'),
      [ZombieType.EXPLODER]: zombieV3('/assets/pixel/zom_exploder.png'),
      [ZombieType.SPITTER]: zombieV3('/assets/pixel/zom_spitter.png'),
      [ZombieType.STALKER]: zombieV3('/assets/pixel/zom_stalker.png'),
      [ZombieType.SUMMONER]: zombieV3('/assets/pixel/zom_summoner.png'),
      [ZombieType.SWIMMER]: zombieV3('/assets/pixel/zom_swimmer.png'),
      [ZombieType.GRABBER]: zombieV3('/assets/pixel/zom_grabber.png'),
      [ZombieType.DIVER]: zombieV3('/assets/pixel/zom_diver.png'),
      [ZombieType.CLIMBER]: zombieV3('/assets/pixel/zom_climber.png'),
      [ZombieType.BURROWER]: zombieV3('/assets/pixel/zom_burrower.png'),
      [ZombieType.WISP]: zombieV3('/assets/pixel/zom_wisp.png'),
      [ZombieType.CHARGER]: zombieV3('/assets/pixel/zom_charger.png'),
      [ZombieType.THROWER]: zombieV3('/assets/pixel/zom_thrower.png'),
      [ZombieType.LEECHER]: zombieV3('/assets/pixel/zom_leecher.png'),
      [ZombieType.SLAMMER]: zombieV3('/assets/pixel/zom_slammer.png'),
      [ZombieType.BLINDER]: zombieV3('/assets/pixel/zom_blinder.png'),
      [ZombieType.SCREAMER]: zombieV3('/assets/pixel/zom_screamer.png'),
      [ZombieType.MENDER]: zombieV3('/assets/pixel/zom_mender.png'),
      [ZombieType.BLOATER]: zombieV2('/assets/pixel/zom_bloater.png'),
      [ZombieType.SHIELDER]: zombieV2('/assets/pixel/zom_shielder.png'),
      [ZombieType.DRUMMER]: zombieV2('/assets/pixel/zom_drummer.png'),
      [ZombieType.SHELLBACK]: zombieV2('/assets/pixel/zom_shellback.png'),
      [ZombieType.MIMIC]: zombieV2('/assets/pixel/zom_mimic.png'),
      // Roster 3 (27-30): sheet V2 5 khung nhu nhom B (idle/walk/attack/die/hurt
      // qua zombieFrameIndex() modulo tong khung).
      [ZombieType.REGROWER]: zombieV2('/assets/pixel/zom_regrower.png'),
      [ZombieType.MISTLING]: zombieV2('/assets/pixel/zom_mistling.png'),
      [ZombieType.MUDDY]: zombieV2('/assets/pixel/zom_muddy.png'),
      [ZombieType.TRAPPER]: zombieV2('/assets/pixel/zom_trapper.png'),
      // Roster 3 (31-36): trum mini, sheet bossV3 128x128 8x21 nhu BOSS
      // (file Vua Nuoc Den co dau gach duoi: zom_blackwater_king.png).
      [ZombieType.MUD_TYRANT]: bossV3('/assets/pixel/zom_mudtyrant.png'),
      [ZombieType.RIVER_WITCH]: bossV3('/assets/pixel/zom_riverwitch.png'),
      [ZombieType.DROWNED_CROC]: bossV3('/assets/pixel/zom_drownedcroc.png'),
      [ZombieType.GIANT]: bossV3('/assets/pixel/zom_giant.png'),
      [ZombieType.WAILING_MAIDEN]: bossV3('/assets/pixel/zom_wailing_maiden.png'),
      [ZombieType.BLACKWATER_KING]: bossV3('/assets/pixel/zom_blackwater_king.png'),
      [ZombieType.BOSS]: bossV3('/assets/pixel/boss_tyrant.png'),
    };
    this.pixelBossTyrantSheet = this.pixelZombieSheets[ZombieType.BOSS];
    this.pixelBossOverlordSheet = bossV3('/assets/pixel/boss_overlord.png');
    // Overlay affix v2 (2 khung idle/attack) — chi 14 loai duoc spawn affix
    this.pixelAffixSheets = {};
    for (const t of ZOMBIE_AFFIX_TYPES) {
      for (const a of ZOMBIE_AFFIXES) {
        this.pixelAffixSheets[`${t}_${a}`] = loadSheet(`/assets/pixel/affix_${t.toLowerCase()}_${a.toLowerCase()}.png`, 64, 64, 2, 1);
      }
    }

    this.pixelWeaponsRot = {
      [WeaponType.PISTOL]: loadSheet('/assets/pixel/wp_pistol_rot.png', 24, 24, 16, 1),
      [WeaponType.SHOTGUN]: loadSheet('/assets/pixel/wp_shotgun_rot.png', 24, 24, 16, 1),
      [WeaponType.RIFLE]: loadSheet('/assets/pixel/wp_rifle_rot.png', 24, 24, 16, 1),
      [WeaponType.GRENADE_LAUNCHER]: loadSheet('/assets/pixel/wp_grenade_launcher_rot.png', 24, 24, 16, 1),
      [WeaponType.FLAMETHROWER]: loadSheet('/assets/pixel/wp_flamethrower_rot.png', 24, 24, 16, 1),
      [WeaponType.TESLA_CANNON]: loadSheet('/assets/pixel/wp_tesla_cannon_rot.png', 24, 24, 16, 1),
      [WeaponType.RAILGUN]: loadSheet('/assets/pixel/wp_railgun_rot.png', 24, 24, 16, 1),
      [WeaponType.MINIGUN]: loadSheet('/assets/pixel/wp_minigun_rot.png', 24, 24, 16, 1),
      // GĐ4: tam dung sheet cua sung cu gan nhat (map nay hien chua dung o dau;
      // hinh sung cam tay that dung buildHeldGuns trong useRiverFolkArt).
      [WeaponType.ROGUE_SHOTGUN]: loadSheet('/assets/pixel/wp_shotgun_rot.png', 24, 24, 16, 1),
      [WeaponType.ROGUE_RIFLE]: loadSheet('/assets/pixel/wp_rifle_rot.png', 24, 24, 16, 1),
      [WeaponType.ROGUE_DUAL]: loadSheet('/assets/pixel/wp_pistol_rot.png', 24, 24, 16, 1),
      [WeaponType.ROGUE_CROSSBOW]: loadSheet('/assets/pixel/wp_railgun_rot.png', 24, 24, 16, 1),
      // Y tuong 3: coi gan nhat voi sung no (grenade launcher), voi gan
      // nhat voi sung phun (flamethrower) — map nay hien chua dung o dau.
      [WeaponType.ROGUE_MORTAR]: loadSheet('/assets/pixel/wp_grenade_launcher_rot.png', 24, 24, 16, 1),
      [WeaponType.ROGUE_WATER_CANNON]: loadSheet('/assets/pixel/wp_flamethrower_rot.png', 24, 24, 16, 1),
      // Y tuong 7: luoi gan nhat voi sung truong (rifle) — map nay hien
      // chua dung o dau; hinh sung cam tay that dung buildHeldGuns.
      [WeaponType.ROGUE_NET_GUN]: loadSheet('/assets/pixel/wp_rifle_rot.png', 24, 24, 16, 1),
    };
    // G3: lửa trại pixelfx fire/campfire bake 8 khung 64x64 (thay PNG rời cũ 32x26x6)
    this.pixelCampfireSheet = loadSheet('/assets/sheets/fx_campfire_sheet.png', 64, 64, 8, 1);

    // Hero v10 ve tay: sheet 64x64 (8x2: row0 di x8, row1 idle x4 + dash + ban + hit) — tints + portrait build khi anh load xong
    this.pixelHeroV10 = loadSheet('/assets/pixel/hero_v10.png', 64, 64, 8, 2, () => this.finishHeroSheet());
    // Hero v11: sheet PNG 64x64 (8x30: 10 anim x 3 huong) — tints + portrait + hand theo huong khi anh load xong
    this.pixelHeroV11 = loadSheet('/assets/pixel/hero_v11.png', 64, 64, 8, 30, () => this.finishHeroV11Sheet());
    // Hero v12 (redraw-chars): cung layout 8x30, thay v11 lam sheet VANGUARD; v11 GIU LAI de co duong ve.
    this.pixelHeroV12 = loadSheet('/assets/pixel/hero_v12.png', 64, 64, 8, 30, () => this.finishHeroV12Sheet());
    // Hero forge (agent-sprite-forge PixelSpec): cung layout 8x30, thay v12 lam sheet VANGUARD; v12 GIU LAI de co duong ve.
    this.pixelHeroForge = loadSheet('/assets/pixel/hero_forge.png', 64, 64, 8, 30, () => this.finishHeroForgeSheet());

    // Dam dong + Nguoi la v12 (redraw-chars): ve moi, giu layout 5x4 cu.
    this.pixelCrowdSheet = loadSheet('/assets/pixel/npc_crowd_v12.png', 64, 64, 5, 4);
    // Ba Ngoai v12 (redraw-chars): 12 hang x 8 cot; chan dung thoai o (2, 0).
    this.pixelGrandmaSheet = loadSheet('/assets/pixel/npc_ba_ngoai_v12.png', 64, 64, 8, 12);
    // NPC ten rieng v12 (8 dan + Ba Tu/Chu Sau): 12 hang x 8 cot, load luoi
    // trong villagers.ts (folkSheet) nhu npc_girl/npc_roles cu; khong load
    // o day de tranh load doi. npc_roles/girl v12 cung doi duong dan o do.

    this.pixelProps = {
      barrelFuel: loadImage('/assets/pixel/prop_barrel_fuel.png'),
      barricade: loadImage('/assets/pixel/prop_barricade.png'),
      carWreck: loadImage('/assets/pixel/prop_car_wreck.png'),
    };
  }

  static isReady<T extends HTMLImageElement | HTMLCanvasElement>(img?: T | null): img is T {
    if (!img) return false;
    if (img instanceof HTMLCanvasElement) return img.width > 0;
    return img.complete && img.naturalWidth > 0;
  }

  /** Replace the operator and enemy sheets with the code-drawn Mùa Nước Đen characters. */
  /** Build tints + chan dung VANGUARD cho sheet hero 64 (goi khi anh load xong / khi dung). */
  finishHeroSheet() {
    const sheet = this.pixelHeroV10;
    if (!sheet || !GameAssets.isReady(sheet.img)) return;
    if (!sheet.tints) {
      sheet.tints = buildSheetTints(sheet.img);
      // Tay cam sung (nam dam o khung ban) + hang co, do tu sprite v10: tay phai (50,41)
      // -> handX = 50-32 = 18 (lech tu tam frame), co y=40 (cam y38, co ao y40)
      sheet.handX = 18;
      sheet.handY = 41;
      sheet.neckY = 40;
    }
    // Audit-scene2x 3a: v11 thang chay dua chan dung — neu v11/v12/forge da xong
    // (pixelHeroV11.heroV11 / pixelHeroV12.heroV11 / pixelHeroForge.heroV11) thi v10 KHONG ghi de chan dung VANGUARD nua.
    // Thu tu nao forge cung thang: v10 truoc -> forge ghi de sau; forge truoc ->
    // v10 bo qua. forge khong bao gio load thi v12 van la fallback, roi moi den v11/v10.
    if (this.pixelHeroV11?.heroV11 || this.pixelHeroV12?.heroV11 || this.pixelHeroForge?.heroV11) return;
    const pc = document.createElement('canvas');
    pc.width = 16;
    pc.height = 16;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#6f9a4a';
      pctx.fillRect(0, 0, 16, 16);
      // Idle frame o row 1 col 0: (0,64); crop dau+vai 52x52
      pctx.drawImage(sheet.img, 6, 64, 52, 52, 0, 1, 16, 16);
      const url = pc.toDataURL();
      folkPortraits['VANGUARD'] = url;
      // HUD cache chi set src 1 lan (ui.ts) — neu HUD da ve chan dung cu thi cap nhat truc tiep
      const hudImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (hudImg) hudImg.src = url;
    }
  }

  /** Build tints + chan dung VANGUARD + tay cam sung theo huong cho sheet hero v11
      (goi khi anh load xong / khi dung). So tay/hand/neck tu hero_v11.json:
      anchor (32,61), hand S(28,47) E(44,40) N(44,40), co y~34. */
  finishHeroV11Sheet() {
    const sheet = this.pixelHeroV11;
    if (!sheet || !GameAssets.isReady(sheet.img)) return;
    if (!sheet.tints) {
      sheet.tints = buildSheetTints(sheet.img);
      sheet.heroV11 = true;
      sheet.handByDir = { S: { x: 28, y: 47 }, E: { x: 44, y: 40 }, N: { x: 44, y: 40 } };
      // Mac dinh = tay huong S (handX lech tu tam frame, nhu finishHeroSheet)
      sheet.handX = 28 - 32;
      sheet.handY = 47;
      sheet.neckY = 34;
    }
    // Neu v12/forge da xong thi KHONG ghi de chan dung (v12/forge thang chay dua).
    if (this.pixelHeroV12?.heroV11 || this.pixelHeroForge?.heroV11) return;
    const pc = document.createElement('canvas');
    pc.width = 16;
    pc.height = 16;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#6f9a4a';
      pctx.fillRect(0, 0, 16, 16);
      // Idle S frame o row 0 col 0: (0,0); crop dau+vai 52x52
      pctx.drawImage(sheet.img, 6, 0, 52, 52, 0, 1, 16, 16);
      const url = pc.toDataURL();
      folkPortraits['VANGUARD'] = url;
      const hudImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (hudImg) hudImg.src = url;
    }
  }

  /** Build tints + chan dung VANGUARD + tay cam sung theo huong cho sheet hero v12
      (goi khi anh load xong / khi dung). Cung layout 30 hang nhu v11 nen dat co
      `heroV11` de player.ts dung chung bang anim; so tay tu hero_v12.json:
      anchor (32,61), hand S(32,48) E(45,41) N(38,40), co y~34. */
  finishHeroV12Sheet() {
    const sheet = this.pixelHeroV12;
    if (!sheet || !GameAssets.isReady(sheet.img)) return;
    if (!sheet.tints) {
      sheet.tints = buildSheetTints(sheet.img);
      sheet.heroV11 = true;
      sheet.handByDir = { S: { x: 32, y: 48 }, E: { x: 45, y: 41 }, N: { x: 38, y: 40 } };
      sheet.handX = 32 - 32;
      sheet.handY = 48;
      sheet.neckY = 34;
    }
    // Neu forge da xong thi KHONG ghi de chan dung (forge thang chay dua).
    if (this.pixelHeroForge?.heroV11) return;
    const pc = document.createElement('canvas');
    pc.width = 16;
    pc.height = 16;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#6f9a4a';
      pctx.fillRect(0, 0, 16, 16);
      // Idle S frame o row 0 col 0: (0,0); crop dau+vai 52x52
      pctx.drawImage(sheet.img, 6, 0, 52, 52, 0, 1, 16, 16);
      const url = pc.toDataURL();
      folkPortraits['VANGUARD'] = url;
      const hudImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (hudImg) hudImg.src = url;
    }
  }

  /** Build tints + chan dung VANGUARD + tay cam sung theo huong cho sheet hero forge
      (goi khi anh load xong / khi dung). Cung layout 30 hang nhu v11/v12 nen dat co
      `heroV11` de player.ts dung chung bang anim; so tay tu hero_forge.json:
      anchor (32,61), hand S(32,48) E(45,41) N(38,40) — giong he v12, co y~34. */
  finishHeroForgeSheet() {
    const sheet = this.pixelHeroForge;
    if (!sheet || !GameAssets.isReady(sheet.img)) return;
    if (!sheet.tints) {
      sheet.tints = buildSheetTints(sheet.img);
      sheet.heroV11 = true;
      sheet.handByDir = { S: { x: 32, y: 48 }, E: { x: 45, y: 41 }, N: { x: 38, y: 40 } };
      sheet.handX = 32 - 32;
      sheet.handY = 48;
      sheet.neckY = 34;
    }
    const pc = document.createElement('canvas');
    pc.width = 16;
    pc.height = 16;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#6f9a4a';
      pctx.fillRect(0, 0, 16, 16);
      // Idle S frame o row 0 col 0: (0,0); crop dau+vai 52x52
      pctx.drawImage(sheet.img, 6, 0, 52, 52, 0, 1, 16, 16);
      const url = pc.toDataURL();
      folkPortraits['VANGUARD'] = url;
      const hudImg = document.getElementById('hudOpPortrait') as HTMLImageElement | null;
      if (hudImg) hudImg.src = url;
    }
  }

  /** Build tints (hit flash / dong bang / chay) + thumbnail codex cho sheet zombie v2 khi anh load xong — nhu finishHeroSheet. */
  finishZombieSheets() {
    if (this.zombieTintsDone) return;
    let done = true;
    for (const [type, sheet] of Object.entries(this.pixelZombieSheets) as [ZombieType, SpriteSheetMeta][]) {
      if (!sheet.tints) {
        if (GameAssets.isReady(sheet.img)) sheet.tints = buildSheetTints(sheet.img);
        else done = false;
      }
      if (!drownedThumbs[type] && GameAssets.isReady(sheet.img)) {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        // Redraw-chars: thumbnail lay tron khung dau (boss 128, zombie 64)
        c.getContext('2d')?.drawImage(sheet.img, 0, 0, sheet.frameW, sheet.frameH, 0, 0, 64, 64);
        drownedThumbs[type] = c.toDataURL();
      }
    }
    if (!this.pixelBossOverlordSheet.tints) {
      if (GameAssets.isReady(this.pixelBossOverlordSheet.img)) this.pixelBossOverlordSheet.tints = buildSheetTints(this.pixelBossOverlordSheet.img);
      else done = false;
    }
    this.zombieTintsDone = done;
  }

  useRiverFolkArt() {
    this.pixelOperatorSheets = buildFolkSheets();
    // Hero forge (ghi de sheet v12 cua VANGUARD); v12 giu lai trong
    // pixelHeroV12 de co duong ve (chi can doi 2 dong nay lai).
    this.pixelOperatorSheets['VANGUARD'] = this.pixelHeroForge;
    this.finishHeroForgeSheet();
    this.finishHeroV12Sheet();
    this.finishHeroV11Sheet();
    buildHeldGuns(['PISTOL', 'SHOTGUN', 'RIFLE', 'GRENADE_LAUNCHER', 'FLAMETHROWER', 'TESLA_CANNON', 'RAILGUN', 'MINIGUN', 'ROGUE_SHOTGUN', 'ROGUE_RIFLE', 'ROGUE_DUAL', 'ROGUE_CROSSBOW', 'ROGUE_MORTAR', 'ROGUE_WATER_CANNON']);
    // Zombie v2 ve tay: sheet PNG 64x64 da load o constructor (khong dung buildDrownedSheets ve bang code nua)
    this.finishZombieSheets();
  }

  static drawSheetFrame(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheetMeta | undefined,
    frameIndex: number,
    drawW: number,
    drawH: number
  ): boolean {
    if (!sheet || !GameAssets.isReady(sheet.img)) return false;
    const total = sheet.cols * sheet.rows;
    const clamped = ((frameIndex % total) + total) % total;
    const col = clamped % sheet.cols;
    const row = Math.floor(clamped / sheet.cols);
    ctx.drawImage(
      sheet.img,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      -drawW / 2,
      -drawH / 2,
      drawW,
      drawH
    );
    return true;
  }

  /** Ve 1 khung sheet neo theo pivot (sheet px) tai (x, y), xoay theo angle.
      Dung cho hieu ung co huong: muzzle flash (pivot = dau nong), beam.
      drawH suy tu ti le khung; pivot mac dinh = tam khung. */
  static drawSheetFramePivot(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheetMeta | undefined,
    frameIndex: number,
    x: number,
    y: number,
    angle: number,
    drawW: number
  ): boolean {
    if (!sheet || !GameAssets.isReady(sheet.img)) return false;
    const total = sheet.cols * sheet.rows;
    const clamped = ((frameIndex % total) + total) % total;
    const col = clamped % sheet.cols;
    const row = Math.floor(clamped / sheet.cols);
    const drawH = (drawW * sheet.frameH) / sheet.frameW;
    const s = drawW / sheet.frameW;
    const px = (sheet.pivotX ?? sheet.frameW / 2) * s;
    const py = (sheet.pivotY ?? sheet.frameH / 2) * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(
      sheet.img,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      -px,
      -py,
      drawW,
      drawH
    );
    ctx.restore();
    return true;
  }

  /** Ve 1 khung sheet neo theo pivot, keo dan rieng theo W x H (khong giu ti le).
      Dung cho beam: keo dai theo do dai tia, cao theo do rong tia. */
  static drawSheetFramePivotWH(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheetMeta | undefined,
    frameIndex: number,
    x: number,
    y: number,
    angle: number,
    drawW: number,
    drawH: number
  ): boolean {
    if (!sheet || !GameAssets.isReady(sheet.img)) return false;
    const total = sheet.cols * sheet.rows;
    const clamped = ((frameIndex % total) + total) % total;
    const col = clamped % sheet.cols;
    const row = Math.floor(clamped / sheet.cols);
    const sW = drawW / sheet.frameW;
    const sH = drawH / sheet.frameH;
    const px = (sheet.pivotX ?? sheet.frameW / 2) * sW;
    const py = (sheet.pivotY ?? sheet.frameH / 2) * sH;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(
      sheet.img,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      -px,
      -py,
      drawW,
      drawH
    );
    ctx.restore();
    return true;
  }

  /** Overlay one of the sheet's baked silhouettes on the frame just drawn; false if the sheet has none */
  static drawTint(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheetMeta,
    tint: 'white' | 'ice' | 'fire' | 'mud' | 'blood' | 'soot',
    frameIndex: number,
    drawW: number,
    drawH: number,
    footOffsetY: number,
    alpha: number
  ): boolean {
    const img = sheet.tints?.[tint];
    if (!img) return false;
    ctx.save();
    ctx.globalAlpha *= alpha;
    GameAssets.drawSheetFrameBottomAnchored(ctx, { ...sheet, img }, frameIndex, drawW, drawH, footOffsetY);
    ctx.restore();
    return true;
  }

  static drawSheetFrameBottomAnchored(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheetMeta | undefined,
    frameIndex: number,
    drawW: number,
    drawH: number,
    footOffsetY: number = 4
  ): boolean {
    if (!sheet || !GameAssets.isReady(sheet.img)) return false;
    const total = sheet.cols * sheet.rows;
    const clamped = ((frameIndex % total) + total) % total;
    const col = clamped % sheet.cols;
    const row = Math.floor(clamped / sheet.cols);
    ctx.drawImage(
      sheet.img,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      Math.round(-drawW * 0.5),
      Math.round(-drawH + footOffsetY),
      Math.round(drawW),
      Math.round(drawH)
    );
    return true;
  }

  getPixelZombieSheet(type: ZombieType, bossVariant: BossVariant = 'TYRANT'): SpriteSheetMeta {
    this.finishZombieSheets();
    if (type === ZombieType.BOSS) {
      return bossVariant === 'OVERLORD' ? this.pixelBossOverlordSheet : this.pixelBossTyrantSheet;
    }
    return this.pixelZombieSheets[type];
  }

  /** Overlay affix v2 cua 1 loai (undefined neu loai khong nhan affix hoac affix NONE) */
  getPixelAffixSheet(type: ZombieType, affix: EliteAffix): SpriteSheetMeta | undefined {
    if (affix === 'NONE') return undefined;
    return this.pixelAffixSheets[`${type}_${affix}`];
  }
}
