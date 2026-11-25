import { BossVariant, MapId, OperatorId, WeaponType, ZombieType } from './types';

export interface SpriteSheetMeta {
  img: HTMLImageElement;
  frameW: number;
  frameH: number;
  cols: number;
  rows: number;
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
  tiles: Record<MapId, HTMLImageElement>;
  wallBunker: HTMLImageElement;
  subwayCar: HTMLImageElement;

  operators: Record<OperatorId, HTMLImageElement>;
  operatorSheets: Record<OperatorId, SpriteSheetMeta>;

  zombies: Record<ZombieType, HTMLImageElement>;
  zombieSheets: Record<ZombieType, SpriteSheetMeta>;
  bossTyrant: HTMLImageElement;
  bossOverlord: HTMLImageElement;
  bossTyrantSheet: SpriteSheetMeta;
  bossOverlordSheet: SpriteSheetMeta;

  props: {
    barrelFuel: HTMLImageElement;
    barrelCryo: HTMLImageElement;
    turret: HTMLImageElement;
    crate: HTMLImageElement;
    barricade: HTMLImageElement;
    pylon: HTMLImageElement;
    mine: HTMLImageElement;
  };
  propSheets: {
    turret: SpriteSheetMeta;
    pylon: SpriteSheetMeta;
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
  pixelTiles: Record<MapId, HTMLImageElement>;
  pixelWalls: Record<MapId, HTMLImageElement>;
  pixelOperatorSheets: Record<OperatorId, SpriteSheetMeta>;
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
    this.tiles = {
      SECTOR_04: loadImage('/assets/tiles/floor_bunker.png', onTileLoaded),
      BIO_LAB: loadImage('/assets/tiles/floor_biolab.png', onTileLoaded),
      HIGHWAY: loadImage('/assets/tiles/floor_highway.png', onTileLoaded),
      SUBWAY_RUINS: loadImage('/assets/tiles/floor_subway.png', onTileLoaded),
    };
    this.wallBunker = loadImage('/assets/tiles/wall_bunker.png');
    this.subwayCar = loadImage('/assets/sprites/subway_car.png');

    this.operators = {
      VANGUARD: loadImage('/assets/sprites/op_vanguard.png'),
      TECHNICIAN: loadImage('/assets/sprites/op_technician.png'),
      PYRO: loadImage('/assets/sprites/op_pyro.png'),
      PHANTOM: loadImage('/assets/sprites/op_phantom.png'),
    };
    this.operatorSheets = {
      VANGUARD: loadSheet('/assets/sheets/op_vanguard_sheet.png', 128, 128, 8, 3),
      TECHNICIAN: loadSheet('/assets/sheets/op_technician_sheet.png', 128, 128, 8, 3),
      PYRO: loadSheet('/assets/sheets/op_pyro_sheet.png', 128, 128, 8, 3),
      PHANTOM: loadSheet('/assets/sheets/op_phantom_sheet.png', 128, 128, 8, 3),
    };

    this.zombies = {
      [ZombieType.WALKER]: loadImage('/assets/sprites/zom_walker.png'),
      [ZombieType.RUNNER]: loadImage('/assets/sprites/zom_runner.png'),
      [ZombieType.TANK]: loadImage('/assets/sprites/zom_tank.png'),
      [ZombieType.EXPLODER]: loadImage('/assets/sprites/zom_exploder.png'),
      [ZombieType.SPITTER]: loadImage('/assets/sprites/zom_spitter.png'),
      [ZombieType.STALKER]: loadImage('/assets/sprites/zom_stalker.png'),
      [ZombieType.SUMMONER]: loadImage('/assets/sprites/zom_summoner.png'),
      [ZombieType.BOSS]: loadImage('/assets/sprites/boss_tyrant.png'),
    };
    this.zombieSheets = {
      [ZombieType.WALKER]: loadSheet('/assets/sheets/zom_walker_sheet.png', 128, 128, 8, 3),
      [ZombieType.RUNNER]: loadSheet('/assets/sheets/zom_runner_sheet.png', 128, 128, 8, 3),
      [ZombieType.TANK]: loadSheet('/assets/sheets/zom_tank_sheet.png', 128, 128, 8, 3),
      [ZombieType.EXPLODER]: loadSheet('/assets/sheets/zom_exploder_sheet.png', 128, 128, 8, 3),
      [ZombieType.SPITTER]: loadSheet('/assets/sheets/zom_spitter_sheet.png', 128, 128, 8, 3),
      [ZombieType.STALKER]: loadSheet('/assets/sheets/zom_stalker_sheet.png', 128, 128, 8, 3),
      [ZombieType.SUMMONER]: loadSheet('/assets/sheets/zom_summoner_sheet.png', 128, 128, 8, 3),
      [ZombieType.BOSS]: loadSheet('/assets/sheets/boss_tyrant_sheet.png', 160, 160, 8, 3),
    };
    this.bossTyrant = loadImage('/assets/sprites/boss_tyrant.png');
    this.bossOverlord = loadImage('/assets/sprites/boss_overlord.png');
    this.bossTyrantSheet = this.zombieSheets[ZombieType.BOSS];
    this.bossOverlordSheet = loadSheet('/assets/sheets/boss_overlord_sheet.png', 160, 160, 8, 3);

    this.props = {
      barrelFuel: loadImage('/assets/sprites/prop_barrel_fuel.png'),
      barrelCryo: loadImage('/assets/sprites/prop_barrel_cryo.png'),
      turret: loadImage('/assets/sprites/prop_turret.png'),
      crate: loadImage('/assets/sprites/prop_crate.png'),
      barricade: loadImage('/assets/sprites/prop_barricade.png'),
      pylon: loadImage('/assets/sprites/prop_pylon.png'),
      mine: loadImage('/assets/sprites/prop_mine.png'),
    };
    this.propSheets = {
      turret: loadSheet('/assets/sheets/prop_turret_sheet.png', 128, 128, 8, 2),
      pylon: loadSheet('/assets/sheets/prop_pylon_sheet.png', 128, 128, 8, 2),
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

  static isReady(img?: HTMLImageElement | null): img is HTMLImageElement {
    return Boolean(img && img.complete && img.naturalWidth > 0);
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

  getZombieSprite(type: ZombieType, bossVariant: BossVariant = 'TYRANT'): HTMLImageElement {
    if (type === ZombieType.BOSS) {
      return bossVariant === 'OVERLORD' ? this.bossOverlord : this.bossTyrant;
    }
    return this.zombies[type];
  }

  getZombieSheet(type: ZombieType, bossVariant: BossVariant = 'TYRANT'): SpriteSheetMeta {
    if (type === ZombieType.BOSS) {
      return bossVariant === 'OVERLORD' ? this.bossOverlordSheet : this.bossTyrantSheet;
    }
    return this.zombieSheets[type];
  }

  getPixelZombieSheet(type: ZombieType, bossVariant: BossVariant = 'TYRANT'): SpriteSheetMeta {
    if (type === ZombieType.BOSS) {
      return bossVariant === 'OVERLORD' ? this.pixelBossOverlordSheet : this.pixelBossTyrantSheet;
    }
    return this.pixelZombieSheets[type];
  }
}
