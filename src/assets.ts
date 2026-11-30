import { BossVariant, MapId, OperatorId, WeaponType, ZombieType } from './types';
import { buildDrownedSheets, buildHeldGuns, attachPlayerWalkArt } from './sprite_gen';

export interface SpriteSheetMeta {
  /** PNG sheet, or a canvas drawn in code (sprite_gen.ts) */
  img: HTMLImageElement | HTMLCanvasElement;
  frameW: number;
  frameH: number;
  cols: number;
  rows: number;
  /** Solid-colour silhouettes of the whole sheet (code-drawn sheets only) for hit flash and status tints */
  tints?: Partial<Record<'white' | 'ice' | 'fire' | 'mud' | 'blood' | 'soot', HTMLCanvasElement>>;
}

function loadImage(src: string, onLoad?: () => void): HTMLImageElement {
  const img = new Image();
  if (onLoad) {
    img.addEventListener('load', onLoad, { once: true });
  }
  img.src = src;
  return img;
}

function loadSheet(src: string, frameW: number, frameH: number, cols: number, rows: number): SpriteSheetMeta {
  return { img: loadImage(src), frameW, frameH, cols, rows };
}

export class GameAssets {
  props: {
    mine: HTMLImageElement;
  };

  vfxSheets: {
    explosion: SpriteSheetMeta;
    cryo: SpriteSheetMeta;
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
  /** Approved player walk sheet (4 directions x 4 frames, 40x64 each) */
  pixelPlayerWalkSheet: SpriteSheetMeta;
  pixelZombieSheets: Record<ZombieType, SpriteSheetMeta>;
  pixelBossTyrantSheet: SpriteSheetMeta;
  pixelBossOverlordSheet: SpriteSheetMeta;
  pixelWeaponsRot: Record<WeaponType, SpriteSheetMeta>;
  pixelCampfireSheet: SpriteSheetMeta;
  pixelTree: HTMLImageElement;
  pixelProps: {
    barrelFuel: HTMLImageElement;
    barrelCryo: HTMLImageElement;
    cryoVat: HTMLImageElement;
    pylon: HTMLImageElement;
    turret: HTMLImageElement;
    crate: HTMLImageElement;
    barricade: HTMLImageElement;
    carWreck: HTMLImageElement;
  };

  constructor(onTileLoaded?: () => void) {
    this.props = {
      mine: loadImage('/assets/sprites/prop_mine.png'),
    };

    this.vfxSheets = {
      explosion: loadSheet('/assets/sheets/fx_explosion_sheet.png', 128, 128, 8, 2),
      cryo: loadSheet('/assets/sheets/fx_cryo_sheet.png', 128, 128, 8, 2),
    };

    this.pickups = {
      medkit: loadImage('/assets/sprites/pickup_medkit.png'),
      armor: loadImage('/assets/sprites/pickup_armor.png'),
      ammo: loadImage('/assets/sprites/pickup_ammo.png'),
      bioshard: loadImage('/assets/sprites/pickup_bioshard.png'),
    };

    this.pixelTiles = {
      SECTOR_04: loadImage('/assets/pixel/atlas_sector_04.png', onTileLoaded),
      BIO_LAB: loadImage('/assets/pixel/atlas_bio_lab.png', onTileLoaded),
      HIGHWAY: loadImage('/assets/pixel/atlas_highway.png', onTileLoaded),
      SUBWAY_RUINS: loadImage('/assets/pixel/atlas_subway_ruins.png', onTileLoaded),
    };
    this.pixelWalls = {
      SECTOR_04: loadImage('/assets/pixel/wall_sector_04.png'),
      BIO_LAB: loadImage('/assets/pixel/wall_bio_lab.png'),
      HIGHWAY: loadImage('/assets/pixel/wall_highway.png'),
      SUBWAY_RUINS: loadImage('/assets/pixel/wall_subway_ruins.png'),
    };
    this.pixelOperatorSheets = {
      VANGUARD: loadSheet('/assets/pixel/op_vanguard.png', 28, 28, 8, 1),
      TECHNICIAN: loadSheet('/assets/pixel/op_technician.png', 28, 28, 8, 1),
      PYRO: loadSheet('/assets/pixel/op_pyro.png', 28, 28, 12, 1),
      PHANTOM: loadSheet('/assets/pixel/op_phantom.png', 28, 28, 12, 1),
    };
    this.pixelZombieSheets = {
      [ZombieType.WALKER]: loadSheet('/assets/pixel/zom_walker.png', 28, 28, 4, 1),
      [ZombieType.RUNNER]: loadSheet('/assets/pixel/zom_runner.png', 28, 28, 4, 1),
      [ZombieType.TANK]: loadSheet('/assets/pixel/zom_tank.png', 34, 34, 4, 1),
      [ZombieType.EXPLODER]: loadSheet('/assets/pixel/zom_exploder.png', 28, 28, 4, 1),
      [ZombieType.SPITTER]: loadSheet('/assets/pixel/zom_spitter.png', 24, 19, 4, 1),
      [ZombieType.STALKER]: loadSheet('/assets/pixel/zom_stalker.png', 24, 17, 4, 1),
      [ZombieType.SUMMONER]: loadSheet('/assets/pixel/zom_summoner.png', 24, 18, 4, 1),
      [ZombieType.BOSS]: loadSheet('/assets/pixel/boss_tyrant.png', 38, 22, 4, 1),
    };
    this.pixelBossTyrantSheet = this.pixelZombieSheets[ZombieType.BOSS];
    this.pixelBossOverlordSheet = loadSheet('/assets/pixel/boss_overlord.png', 38, 15, 4, 1);

    // Approved player walk sheet. Tints start empty so the player draws at
    // 1 world unit per sheet pixel from the first frame; attachPlayerWalkArt
    // fills them (and the portraits) once the PNG loads.
    this.pixelPlayerWalkSheet = {
      ...loadSheet('/assets/pixel/player_walk.png', 40, 64, 4, 4),
      tints: {},
    };
    this.pixelWeaponsRot = {
      [WeaponType.PISTOL]: loadSheet('/assets/pixel/wp_pistol_rot.png', 24, 24, 16, 1),
      [WeaponType.SHOTGUN]: loadSheet('/assets/pixel/wp_shotgun_rot.png', 24, 24, 16, 1),
      [WeaponType.RIFLE]: loadSheet('/assets/pixel/wp_rifle_rot.png', 24, 24, 16, 1),
      [WeaponType.GRENADE_LAUNCHER]: loadSheet('/assets/pixel/wp_grenade_launcher_rot.png', 24, 24, 16, 1),
      [WeaponType.FLAMETHROWER]: loadSheet('/assets/pixel/wp_flamethrower_rot.png', 24, 24, 16, 1),
      [WeaponType.TESLA_CANNON]: loadSheet('/assets/pixel/wp_tesla_cannon_rot.png', 24, 24, 16, 1),
      [WeaponType.RAILGUN]: loadSheet('/assets/pixel/wp_railgun_rot.png', 24, 24, 16, 1),
      [WeaponType.MINIGUN]: loadSheet('/assets/pixel/wp_minigun_rot.png', 24, 24, 16, 1),
    };
    this.pixelCampfireSheet = loadSheet('/assets/pixel/prop_campfire.png', 16, 13, 6, 1);
    this.pixelTree = loadImage('/assets/pixel/prop_tree.png');

    this.pixelProps = {
      barrelFuel: loadImage('/assets/pixel/prop_barrel_fuel.png'),
      barrelCryo: loadImage('/assets/pixel/prop_barrel_cryo.png'),
      cryoVat: loadImage('/assets/pixel/prop_cryo_vat.png'),
      pylon: loadImage('/assets/pixel/prop_pylon.png'),
      turret: loadImage('/assets/pixel/prop_turret.png'),
      crate: loadImage('/assets/pixel/prop_crate.png'),
      barricade: loadImage('/assets/pixel/prop_barricade.png'),
      carWreck: loadImage('/assets/pixel/prop_car_wreck.png'),
    };
  }

  static isReady<T extends HTMLImageElement | HTMLCanvasElement>(img?: T | null): img is T {
    if (!img) return false;
    if (img instanceof HTMLCanvasElement) return img.width > 0;
    return img.complete && img.naturalWidth > 0;
  }

  /** Replace the operator and enemy sheets with the Mùa Nước Đen characters. */
  useRiverFolkArt() {
    // The approved PNG walk sheet replaces the code-drawn folk bodies (Stardew
    // pilot): one design for all four operators, 4 directions x 4 frames.
    this.pixelOperatorSheets = {
      VANGUARD: this.pixelPlayerWalkSheet,
      TECHNICIAN: this.pixelPlayerWalkSheet,
      PYRO: this.pixelPlayerWalkSheet,
      PHANTOM: this.pixelPlayerWalkSheet,
    };
    attachPlayerWalkArt(this.pixelPlayerWalkSheet);
    buildHeldGuns(['PISTOL', 'SHOTGUN', 'RIFLE', 'GRENADE_LAUNCHER', 'FLAMETHROWER', 'TESLA_CANNON', 'RAILGUN', 'MINIGUN']);
    const drowned = buildDrownedSheets();
    this.pixelZombieSheets = drowned.zombies;
    this.pixelBossTyrantSheet = drowned.zombies[ZombieType.BOSS];
    this.pixelBossOverlordSheet = drowned.overlord;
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
    if (type === ZombieType.BOSS) {
      return bossVariant === 'OVERLORD' ? this.pixelBossOverlordSheet : this.pixelBossTyrantSheet;
    }
    return this.pixelZombieSheets[type];
  }
}
