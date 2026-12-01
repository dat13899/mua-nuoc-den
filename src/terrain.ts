import { DeltaWorld } from './delta_world';
import { renderFlames } from './ult_fx';
import { Village } from './village';
import { CHAPTERS, ChapterLayout, isRiverMap } from './delta_chapters';
import { generateChapter } from './delta_gen';

/** Size of the generated river world (twice the old arenas on each side) */
export const RIVER_WORLD_W = 4800;
export const RIVER_WORLD_H = 3600;
import { renderStiltHouse, renderPalm, renderMangrove, renderBanana, renderBush, treeReflectionSprite } from './delta_render';
import {
  WALL_FACADE_H,
  WallProp,
  BarrelProp,
  BarricadeProp,
  MudProp,
  PropType,
  Landmine,
  FireZone,
  ShockPylon,
  SentryTurret,
  ThrownGrenade,
  OrbitalStrike,
  UplinkZone,
  AcidPool,
  SupplyCrate,
  LaserGate,
  CryoStasisVat,
  CarWreck,
  BlastDoor,
  SubwayTrainState,
  MapId,
  MapMeta,
} from './types';
import { MathUtils } from './math';
import { GameAssets } from './assets';
import { turretStatsForPower } from './tower_stats';
import { drawPixelText, snapWorldPx } from './palette';
import { CampfireProp, TreeProp } from './depth_renderer';

export const MAP_CATALOG: MapMeta[] = [
  {
    id: 'BEN_DAU_NGUON',
    name: 'Bến Đầu Nguồn',
    subtitle: 'Mùa Nước Đen · Chương 1',
    weather: 'SPORES',
    description: 'Ngôi làng bên sông. Ngày nước ròng đi tìm những gì bị chôn vùi, đêm nước lên thì giữ lấy làng. Trụ qua ba đêm.',
  },
  {
    id: 'RUNG_DUOC',
    name: 'Rừng Đước',
    subtitle: 'Mùa Nước Đen · Chương 2',
    weather: 'SPORES',
    description: 'Chợ nổi bỏ hoang giữa rừng đước. Nước lên là ngập gần hết, lạch sâu cắt đôi bờ. Tìm chiếc xuồng, cứu ông lão câu cá.',
  },
  {
    id: 'DAU_NGUON',
    name: 'Đầu Nguồn',
    subtitle: 'Mùa Nước Đen · Chương 3 (cuối)',
    weather: 'ASH',
    description: 'Hồ Đen, nơi Nước Đen sinh ra. Đêm xuống, nước hồ bỏng rát da thịt. Tới đêm thứ ba, Mẹ Nước Đen trồi lên.',
  },
  {
    id: 'SECTOR_04',
    name: 'Sector 04: Bunker',
    subtitle: '4 Cửa Ngã Tư · Tro Tàn',
    weather: 'ASH',
    description: 'Boongke trung tâm 4 cửa thoát, mê cung kho bãi phía Tây & bãi cột phía Đông.',
  },
  {
    id: 'BIO_LAB',
    name: 'Bio-Lab Courtyard',
    subtitle: 'Cầu Hẹp & Đầm Lầy · Bào Tử',
    weather: 'SPORES',
    description: 'Hai phòng thí nghiệm đối xứng nối qua cầu trung tâm, hào bùn & cột điện.',
  },
  {
    id: 'HIGHWAY',
    name: 'Deadlock Highway',
    subtitle: 'Xa Lộ Tử Thần · Mưa Bão',
    weather: 'RAIN',
    description: 'Cao tốc chia làn bê tông dài, cụm thùng dầu + bình Nitơ Cryo dày đặc.',
  },
  {
    id: 'SUBWAY_RUINS',
    name: 'Metro Station 09',
    subtitle: 'Ga Tàu Ngầm · Tia Lửa',
    weather: 'SPARKS',
    description: 'Các toa tàu điện bỏ hoang, cổng soát vé hẹp, vũng nước nhiễm điện & 3 cột sét.',
  },
];

export function getMapMeta(id: MapId): MapMeta {
  return MAP_CATALOG.find((m) => m.id === id) ?? MAP_CATALOG[0];
}

export class TerrainManager {
  /** Present only on the Bến Đầu Nguồn map */
  delta: DeltaWorld | null = null;
  /** Set by the game each frame so houses can light their windows */
  isNight: boolean = false;

  worldWidth: number = 2400;
  worldHeight: number = 1800;
  currentMap: MapId = 'SECTOR_04';

  walls: WallProp[] = [];
  barrels: BarrelProp[] = [];
  barricades: BarricadeProp[] = [];
  mudPits: MudProp[] = [];
  shockPylons: ShockPylon[] = [];
  landmines: Landmine[] = [];
  fireZones: FireZone[] = [];
  acidPools: AcidPool[] = [];
  turrets: SentryTurret[] = [];
  thrownGrenades: ThrownGrenade[] = [];
  orbitalStrikes: OrbitalStrike[] = [];
  uplinkZones: UplinkZone[] = [];
  supplyCrates: SupplyCrate[] = [];

  // Biome-specific event props
  laserGates: LaserGate[] = [];
  cryoVats: CryoStasisVat[] = [];
  carWrecks: CarWreck[] = [];
  blastDoors: BlastDoor[] = [];
  subwayTrain: SubwayTrainState = {
    enabled: false, active: false, warningTimer: 0,
    trainX: -800, trainY: 0, trainWidth: 800, trainHeight: 85,
    speed: 1950, direction: 1, cycleTimer: 0, cycleInterval: 28,
  };

  private nextId: number = 1;
  floorCache: HTMLCanvasElement | null = null;
  private floorBakedWithAsset: boolean = false;
  private animTime: number = 0;

  constructor(mapId: MapId = 'SECTOR_04') {
    this.generateMap(mapId);
  }

  invalidateFloorCache() {
    this.floorBakedWithAsset = false;
    this.floorCache = null;
  }

  generateMap(mapId: MapId = this.currentMap) {
    this.currentMap = mapId;
    this.walls = [];
    this.barrels = [];
    this.barricades = [];
    this.mudPits = [];
    this.shockPylons = [];
    this.landmines = [];
    this.fireZones = [];
    this.acidPools = [];
    this.turrets = [];
    this.thrownGrenades = [];
    this.orbitalStrikes = [];
    this.uplinkZones = [];
    this.supplyCrates = [];
    this.laserGates = [];
    this.cryoVats = [];
    this.carWrecks = [];
    this.blastDoors = [];

    // River chapters are a big generated world; the old arenas keep their size
    this.worldWidth = isRiverMap(mapId) ? RIVER_WORLD_W : 2400;
    this.worldHeight = isRiverMap(mapId) ? RIVER_WORLD_H : 1800;
    const W = this.worldWidth;
    const H = this.worldHeight;
    const wallThick = 40;

    this.subwayTrain = {
      enabled: mapId === 'SUBWAY_RUINS',
      active: false,
      warningTimer: 0,
      trainX: -900,
      trainY: H / 2 - 285,
      trainWidth: 840,
      trainHeight: 82,
      speed: 1950,
      direction: 1,
      cycleTimer: 16,
      cycleInterval: 28,
    };

    // Open North Horizon Parapet (leaves y = 0..120 transparent so Kingdom sky, moon & skyline show behind)
    this.walls.push({
      id: this.nextId++,
      type: PropType.WALL,
      x: 0,
      y: 120,
      width: W,
      height: 16,
      isParapet: true,
    });
    this.addWall(0, H - wallThick, W, wallThick);
    this.addWall(0, 120, wallThick, H - 120);
    this.addWall(W - wallThick, 120, wallThick, H - 120);

    this.delta = null;
    if (isRiverMap(mapId)) {
      // The three border walls become bamboo fences (drawn by the parapet path, no facade or shadow)
      for (const w of this.walls.slice(1, 4)) w.isParapet = true;
      this.buildDeltaMap(generateChapter(CHAPTERS[mapId], W, H));
    } else if (mapId === 'BIO_LAB') {
      this.buildBioLabMap();
    } else if (mapId === 'HIGHWAY') {
      this.buildHighwayMap();
    } else if (mapId === 'SUBWAY_RUINS') {
      this.buildSubwayMap();
    } else {
      this.buildSector04Map();
    }

    this.floorBakedWithAsset = false;
    this.buildFloorCache();
  }

  private buildDeltaMap(layout: ChapterLayout) {
    this.delta = new DeltaWorld(this.worldWidth, this.worldHeight, layout);
    for (const h of this.delta.houses) {
      const wall = this.addWall(h.x, h.y, h.w, h.h);
      wall.isStiltHouse = true;
      wall.houseStyle = h.style ?? 0;
    }
    // Fuel and nitrogen (cryo) drums: freezing the water is a route to secrets
    layout.barrels.forEach((b) => this.addBarrel(b.x, b.y, 18, b.v));
  }

  private buildSector04Map() {
    const W = this.worldWidth;
    const H = this.worldHeight;
    const cx = W / 2;
    const cy = H / 2;
    const bunkerW = 560;
    const bunkerH = 420;
    const doorSize = 140;

    this.addWall(cx - bunkerW / 2, cy - bunkerH / 2, (bunkerW - doorSize) / 2, 32);
    this.addWall(cx + doorSize / 2, cy - bunkerH / 2, (bunkerW - doorSize) / 2, 32);
    this.addWall(cx - bunkerW / 2, cy + bunkerH / 2 - 32, (bunkerW - doorSize) / 2, 32);
    this.addWall(cx + doorSize / 2, cy + bunkerH / 2 - 32, (bunkerW - doorSize) / 2, 32);
    this.addWall(cx - bunkerW / 2, cy - bunkerH / 2, 32, (bunkerH - doorSize) / 2);
    this.addWall(cx - bunkerW / 2, cy + doorSize / 2, 32, (bunkerH - doorSize) / 2);
    this.addWall(cx + bunkerW / 2 - 32, cy - bunkerH / 2, 32, (bunkerH - doorSize) / 2);
    this.addWall(cx + bunkerW / 2 - 32, cy + doorSize / 2, 32, (bunkerH - doorSize) / 2);

    this.addBarricade(cx - 195, cy - 105, 80, 26, 260);
    this.addBarricade(cx + 115, cy - 105, 80, 26, 260);
    this.addBarricade(cx - 195, cy + 80, 80, 26, 260);
    this.addBarricade(cx + 115, cy + 80, 80, 26, 260);

    this.addWall(260, 240, 440, 36);
    this.addWall(260, 460, 340, 36);
    this.addWall(420, 680, 380, 36);
    this.addWall(260, 900, 460, 36);
    this.addWall(260, 240, 36, 480);

    for (let x = W - 740; x < W - 200; x += 180) {
      for (let y = 280; y < 840; y += 180) {
        this.addWall(x, y, 54, 54);
      }
    }

    this.addWall(300, H - 560, 36, 360);
    this.addWall(540, H - 430, 36, 290);
    this.addWall(300, H - 560, 330, 36);
    this.addWall(W - 660, H - 480, 420, 36);
    this.addWall(W - 660, H - 480, 36, 300);
    this.addBarricade(W - 420, H - 480, 110, 36, 240);

    this.addMud(740, 340, 240, 180, 0.42);
    this.addMud(W - 860, H - 440, 220, 200, 0.42);
    this.addMud(cx - 110, 180, 220, 150, 0.45);
    this.addMud(cx - 110, H - 340, 220, 150, 0.45);

    this.addShockPylon(cx + 150, cy - 310);
    this.addShockPylon(cx - 150, cy + 310);

    const barrels: { x: number; y: number; v: 'FUEL' | 'CRYO' }[] = [
      { x: cx - bunkerW / 2 - 85, y: cy - bunkerH / 2 - 85, v: 'FUEL' },
      { x: cx + bunkerW / 2 + 85, y: cy - bunkerH / 2 - 85, v: 'CRYO' },
      { x: cx - bunkerW / 2 - 85, y: cy + bunkerH / 2 + 85, v: 'CRYO' },
      { x: cx + bunkerW / 2 + 85, y: cy + bunkerH / 2 + 85, v: 'FUEL' },
      { x: cx - 210, y: cy - 145, v: 'FUEL' },
      { x: cx + 210, y: cy + 145, v: 'CRYO' },
      { x: 340, y: 375, v: 'FUEL' },
      { x: 670, y: 580, v: 'CRYO' },
      { x: 340, y: 800, v: 'FUEL' },
      { x: W - 650, y: 370, v: 'FUEL' },
      { x: W - 470, y: 550, v: 'CRYO' },
      { x: W - 290, y: 730, v: 'FUEL' },
      { x: W - 650, y: 730, v: 'FUEL' },
      { x: 420, y: H - 360, v: 'CRYO' },
      { x: 620, y: H - 280, v: 'FUEL' },
      { x: W - 510, y: H - 310, v: 'FUEL' },
    ];
    barrels.forEach((b) => this.addBarrel(b.x, b.y, 18, b.v));

    // Blast Doors on West & East Bunker Thresholds
    this.addBlastDoor(cx - bunkerW / 2, cy - doorSize / 2, 32, doorSize, cx - bunkerW / 2 + 58, cy);
    this.addBlastDoor(cx + bunkerW / 2 - 32, cy - doorSize / 2, 32, doorSize, cx + bunkerW / 2 - 58, cy);
  }

  private buildBioLabMap() {
    const W = this.worldWidth;
    const H = this.worldHeight;
    const cx = W / 2;
    const cy = H / 2;

    this.addWall(cx - 240, cy - 190, 190, 32);
    this.addWall(cx + 50, cy - 190, 190, 32);
    this.addWall(cx - 240, cy + 158, 190, 32);
    this.addWall(cx + 50, cy + 158, 190, 32);

    for (const side of [-1, 1]) {
      const lx = cx + side * 520;
      this.addWall(lx - 150, cy - 260, 300, 32);
      this.addWall(lx - 150, cy + 228, 300, 32);
      this.addWall(lx + side * 120, cy - 260, 32, 180);
      this.addWall(lx + side * 120, cy + 80, 32, 180);
      this.addBarricade(lx - 45, cy - 260, 90, 32, 260);
      this.addBarricade(lx - 45, cy + 228, 90, 32, 260);
    }

    this.addMud(cx - 320, 210, 640, 220, 0.4);
    this.addMud(cx - 320, H - 430, 640, 220, 0.4);
    this.addMud(260, cy - 120, 220, 240, 0.44);
    this.addMud(W - 480, cy - 120, 220, 240, 0.44);

    this.addShockPylon(cx, cy - 290);
    this.addShockPylon(cx, cy + 290);
    this.addShockPylon(cx - 350, cy);

    const barrels: { x: number; y: number; v: 'FUEL' | 'CRYO' }[] = [
      { x: cx - 120, y: cy - 85, v: 'CRYO' },
      { x: cx + 120, y: cy + 85, v: 'CRYO' },
      { x: cx - 360, y: cy - 200, v: 'FUEL' },
      { x: cx + 360, y: cy - 200, v: 'FUEL' },
      { x: cx - 360, y: cy + 200, v: 'FUEL' },
      { x: cx + 360, y: cy + 200, v: 'FUEL' },
      { x: cx - 520, y: cy, v: 'CRYO' },
      { x: cx + 520, y: cy, v: 'CRYO' },
      { x: cx, y: 150, v: 'FUEL' },
      { x: cx, y: H - 150, v: 'FUEL' },
    ];
    barrels.forEach((b) => this.addBarrel(b.x, b.y, 18, b.v));

    // Laser Gates in North & South lab corridors
    this.addLaserGate(cx - 50, cy - 182, 100, 16, cx - 80, cy - 135);
    this.addLaserGate(cx - 50, cy + 166, 100, 16, cx + 80, cy + 135);

    // Shootable Cryo Stasis Vats in West & East lab wings
    this.addCryoVat(cx - 520, cy - 115);
    this.addCryoVat(cx - 520, cy + 115);
    this.addCryoVat(cx + 520, cy - 115);
    this.addCryoVat(cx + 520, cy + 115);
  }

  private buildHighwayMap() {
    const W = this.worldWidth;
    const H = this.worldHeight;
    const cx = W / 2;
    const cy = H / 2;

    const dividerXs = [240, 640, 1080, 1480, 1880];
    for (const dx of dividerXs) {
      this.addWall(dx, cy - 220, 250, 34);
      this.addWall(dx + 80, cy + 186, 250, 34);
    }

    this.addWall(cx - 420, cy - 18, 220, 36);
    this.addWall(cx + 200, cy - 18, 220, 36);
    this.addBarricade(cx - 120, cy - 160, 100, 26, 250);
    this.addBarricade(cx + 20, cy + 135, 100, 26, 250);

    for (let x = 350; x < W - 300; x += 420) {
      this.addWall(x, 220, 70, 70);
      this.addWall(x, H - 290, 70, 70);
    }

    this.addMud(480, cy - 140, 210, 120, 0.44);
    this.addMud(W - 720, cy + 30, 210, 120, 0.44);
    this.addMud(cx - 130, 240, 260, 140, 0.44);
    this.addMud(cx - 130, H - 380, 260, 140, 0.44);

    this.addShockPylon(cx - 320, cy);
    this.addShockPylon(cx + 320, cy);

    const barrels: { x: number; y: number; v: 'FUEL' | 'CRYO' }[] = [
      { x: cx - 220, y: cy - 100, v: 'FUEL' },
      { x: cx + 220, y: cy + 100, v: 'CRYO' },
      { x: 450, y: cy, v: 'FUEL' },
      { x: 780, y: cy - 90, v: 'CRYO' },
      { x: 780, y: cy + 90, v: 'FUEL' },
      { x: W - 450, y: cy, v: 'FUEL' },
      { x: W - 780, y: cy - 90, v: 'FUEL' },
      { x: W - 780, y: cy + 90, v: 'CRYO' },
      { x: 580, y: 310, v: 'FUEL' },
      { x: W - 580, y: H - 310, v: 'CRYO' },
    ];
    barrels.forEach((b) => this.addBarrel(b.x, b.y, 18, b.v));

    // Alarm-equipped Car Wrecks along the highway lanes (sized to match 1:1 64x22 pixel car sprite)
    this.addCarWreck(cx - 320, cy - 125, 64, 26);
    this.addCarWreck(cx + 220, cy - 125, 64, 26);
    this.addCarWreck(cx - 260, cy + 75, 64, 26);
    this.addCarWreck(cx + 310, cy + 75, 64, 26);
  }

  private buildSubwayMap() {
    const W = this.worldWidth;
    const H = this.worldHeight;
    const cx = W / 2;
    const cy = H / 2;

    // Bottom track abandoned Subway Train Cars creating tactical cover alleys (North track cy-285 is active express line!)
    const cars = [
      { x: 340, y: cy + 235, w: 460, h: 95 },
      { x: 1020, y: cy + 235, w: 360, h: 95 },
      { x: 1600, y: cy + 235, w: 460, h: 95 },
    ];
    for (const c of cars) {
      this.walls.push({ id: this.nextId++, type: PropType.WALL, x: c.x, y: c.y, width: c.w, height: c.h, isSubwayCar: true });
    }

    // Ticket-gate concrete pillars down the central concourse (keeping spawn cx,cy clear!)
    for (const ox of [-380, -180, 180, 380]) {
      this.addWall(cx + ox - 25, cy - 110, 50, 50);
      this.addWall(cx + ox - 25, cy + 60, 50, 50);
    }

    this.addBarricade(cx - 260, cy - 35, 28, 70, 260);
    this.addBarricade(cx + 232, cy - 35, 28, 70, 260);

    // Flooded electrified track puddles (Mud)
    this.addMud(520, cy - 110, 240, 220, 0.42);
    this.addMud(W - 760, cy - 110, 240, 220, 0.42);
    this.addMud(cx - 140, 180, 280, 130, 0.44);
    this.addMud(cx - 140, H - 310, 280, 130, 0.44);

    // 3 Shock Pylons in flooded concourse
    this.addShockPylon(640, cy);
    this.addShockPylon(W - 640, cy);
    this.addShockPylon(cx, cy - 180);

    const barrels: { x: number; y: number; v: 'FUEL' | 'CRYO' }[] = [
      { x: 890, y: cy - 200, v: 'CRYO' },
      { x: 1490, y: cy - 200, v: 'FUEL' },
      { x: 890, y: cy + 205, v: 'FUEL' },
      { x: 1490, y: cy + 205, v: 'CRYO' },
      { x: cx - 280, y: cy + 120, v: 'CRYO' },
      { x: cx + 280, y: cy - 120, v: 'FUEL' },
      { x: 260, y: cy, v: 'FUEL' },
      { x: W - 260, y: cy, v: 'CRYO' },
    ];
    barrels.forEach((b) => this.addBarrel(b.x, b.y, 18, b.v));
  }

  private buildFloorCache(assets?: GameAssets) {
    const canvas = document.createElement('canvas');
    canvas.width = this.worldWidth;
    canvas.height = this.worldHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = this.worldWidth;
    const H = this.worldHeight;
    const cx = W / 2;
    const cy = H / 2;
    const horizonY = 120;

    // Keep y = 0..120 strictly transparent so Layer 0 Kingdom Sky, Moon & Mountain Parallax shine through!
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;

    const tileImg = assets?.pixelTiles[this.currentMap];
    if (this.delta) {
      this.delta.paintFloor(ctx, horizonY);
      this.floorBakedWithAsset = true;
    } else if (GameAssets.isReady(tileImg)) {
      const variants = Math.max(1, Math.floor(tileImg.width / 16));
      const ts = 32; // 16px source * 2 world units = exact 1:1 texel on 480x270 buffer
      for (let ty = horizonY; ty < H; ty += ts) {
        const gy = ty >> 5;
        for (let tx = 0; tx < W; tx += ts) {
          const gx = tx >> 5;
          const v = (((gx * 73856093) ^ (gy * 19349663) ^ (this.currentMap.length * 83492791)) >>> 0) % variants;
          ctx.drawImage(tileImg, v * 16, 0, 16, 16, tx, ty, ts, ts);
        }
      }
      this.floorBakedWithAsset = true;
    }

    if (!this.floorBakedWithAsset) {
      const bgPalette: Record<MapId, string> = {
        BEN_DAU_NGUON: '#4f7d3b',
        RUNG_DUOC: '#3b6436',
        DAU_NGUON: '#45443a',
        SECTOR_04: '#131b33',
        BIO_LAB: '#0d2424',
        HIGHWAY: '#141c2e',
        SUBWAY_RUINS: '#0c1021',
      };
      ctx.fillStyle = bgPalette[this.currentMap];
      ctx.fillRect(0, horizonY, W, H - horizonY);

      for (let i = 0; i < 1600; i++) {
        const gx = ((i * 7919) % W) & ~1;
        const gy = (horizonY + ((i * 6271) % (H - horizonY))) & ~1;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(6, 8, 18, 0.25)';
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    if (!this.delta) this.paintArenaMarkings(ctx, W, H, cx, cy, horizonY);

    for (const mud of this.mudPits) {
      this.bakeMudPit(ctx, mud);
    }

    // Crisp pixel ambient occlusion shadow around solid walls (skip thin open parapet)
    for (const wall of this.walls) {
      if (wall.isParapet) continue;
      ctx.fillStyle = 'rgba(6, 8, 18, 0.36)';
      ctx.fillRect(wall.x - 8, wall.y - 6, wall.width + 16, wall.height + 16);
      ctx.fillStyle = 'rgba(6, 8, 18, 0.22)';
      ctx.fillRect(wall.x - 14, wall.y - 10, wall.width + 28, wall.height + 26);
    }

    this.floorCache = canvas;
  }

  /** Grid, road stripes and map-specific floor decals for the original arena maps */
  private paintArenaMarkings(ctx: CanvasRenderingContext2D, W: number, H: number, cx: number, cy: number, horizonY: number) {
    // Crisp 2px tile grid accent
    const tileSize = 64;
    ctx.fillStyle = 'rgba(114, 140, 181, 0.06)';
    for (let x = 0; x <= W; x += tileSize) {
      ctx.fillRect(x, horizonY, 2, H - horizonY);
    }
    for (let y = horizonY; y <= H; y += tileSize) {
      ctx.fillRect(0, y, W, 2);
    }

    if (this.currentMap === 'SECTOR_04') {
      ctx.fillStyle = 'rgba(30, 43, 74, 0.28)';
      ctx.fillRect(cx - 74, horizonY + 16, 148, H - horizonY - 56);
      ctx.fillRect(40, cy - 74, W - 80, 148);

      // Dashed yellow pixel road stripes
      ctx.fillStyle = 'rgba(255, 184, 77, 0.22)';
      for (let y = horizonY + 24; y < cy - 230; y += 36) ctx.fillRect(cx - 2, y, 4, 18);
      for (let y = cy + 230; y < H - 56; y += 36) ctx.fillRect(cx - 2, y, 4, 18);
      for (let x = 64; x < cx - 300; x += 36) ctx.fillRect(x, cy - 2, 18, 4);
      for (let x = cx + 300; x < W - 64; x += 36) ctx.fillRect(x, cy - 2, 18, 4);

      ctx.fillStyle = 'rgba(12, 16, 33, 0.42)';
      ctx.fillRect(cx - 264, cy - 194, 528, 388);
      ctx.strokeStyle = 'rgba(95, 168, 201, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 264, cy - 194, 528, 388);

      this.drawExitThreshold(ctx, cx, cy - 194, 130, 34, true);
      this.drawExitThreshold(ctx, cx, cy + 194, 130, 34, true);
      this.drawExitThreshold(ctx, cx - 264, cy, 34, 130, false);
      this.drawExitThreshold(ctx, cx + 264, cy, 34, 130, false);

      // Audit2 3.2: bien the san arena (vet dau, vach mon, mang sang/toi,
      // vung nuoc phan chieu, vet banh xe, day cap) — decal phang, bake 1 lan
      // vao floor cache nen khong anh huong collision/gameplay.
      let s32 = 0x9e3779b9;
      const rnd32 = () => {
        s32 = (s32 * 1664525 + 1013904223) >>> 0;
        return s32 / 4294967296;
      };
      const inCenter = (x: number, y: number) => Math.abs(x - cx) < 300 && Math.abs(y - cy) < 230;
      // Mang sang/toi lon (10 mang, alpha thap) — pha vo su dong deu cua luoi o
      for (let i = 0; i < 10; i++) {
        const px = 60 + rnd32() * (W - 120);
        const py = horizonY + 30 + rnd32() * (H - horizonY - 60);
        const pw = 120 + rnd32() * 260;
        const ph = 80 + rnd32() * 160;
        ctx.fillStyle = rnd32() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(4,6,14,0.20)';
        ctx.fillRect(px, py, pw, ph);
      }
      // Vet dau (8 vet, cum ellipse toi bong + vien xanh nhat)
      for (let i = 0; i < 8; i++) {
        const px = 80 + rnd32() * (W - 160);
        const py = horizonY + 40 + rnd32() * (H - horizonY - 80);
        if (inCenter(px, py)) continue;
        const r = 14 + rnd32() * 26;
        ctx.fillStyle = 'rgba(4,6,12,0.68)';
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * (0.5 + rnd32() * 0.4), rnd32() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(90,140,190,0.28)';
        ctx.beginPath();
        ctx.ellipse(px - r * 0.25, py - r * 0.2, r * 0.45, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Vung nuoc phan chieu (4 vung, xanh nhat + vien sang tren)
      for (let i = 0; i < 4; i++) {
        const px = 100 + rnd32() * (W - 200);
        const py = horizonY + 60 + rnd32() * (H - horizonY - 120);
        if (inCenter(px, py)) continue;
        const pw = 34 + rnd32() * 40;
        const ph = 16 + rnd32() * 14;
        ctx.fillStyle = 'rgba(96,148,190,0.38)';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = 'rgba(190,225,255,0.55)';
        ctx.fillRect(px + 2, py, pw - 4, 2);
        ctx.fillStyle = 'rgba(10,16,30,0.35)';
        ctx.fillRect(px, py + ph - 2, pw, 2);
      }
      // Vet banh xe mon (3 cung toi, di ngang san)
      ctx.strokeStyle = 'rgba(4,6,12,0.40)';
      ctx.lineWidth = 10;
      for (let i = 0; i < 3; i++) {
        const py = horizonY + 80 + rnd32() * (H - horizonY - 160);
        ctx.beginPath();
        ctx.moveTo(40, py);
        ctx.bezierCurveTo(W * 0.3, py + (rnd32() - 0.5) * 60, W * 0.7, py + (rnd32() - 0.5) * 60, W - 40, py + (rnd32() - 0.5) * 40);
        ctx.stroke();
      }
      // Day cap chay doc san (2 duong, toi + soi vang)
      for (let i = 0; i < 2; i++) {
        const py = horizonY + 100 + rnd32() * (H - horizonY - 200);
        ctx.strokeStyle = 'rgba(8,10,18,0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(60, py);
        ctx.bezierCurveTo(W * 0.35, py + 26, W * 0.65, py - 26, W - 60, py + 10);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,184,77,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(60, py - 1);
        ctx.bezierCurveTo(W * 0.35, py + 25, W * 0.65, py - 27, W - 60, py + 9);
        ctx.stroke();
      }
      // Manh vo lon (12 manh, xen ke sang/toi, pha vo o vuong)
      for (let i = 0; i < 12; i++) {
        const px = 60 + rnd32() * (W - 120);
        const py = horizonY + 30 + rnd32() * (H - horizonY - 60);
        ctx.fillStyle = rnd32() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(4,6,14,0.3)';
        ctx.fillRect(px, py, 18 + rnd32() * 40, 3 + rnd32() * 6);
      }
    } else if (this.currentMap === 'BIO_LAB') {
      ctx.fillStyle = 'rgba(22, 59, 56, 0.24)';
      ctx.fillRect(cx - 220, cy - 170, 440, 340);
      ctx.strokeStyle = 'rgba(100, 196, 150, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 220, cy - 170, 440, 340);
    } else if (this.currentMap === 'HIGHWAY') {
      ctx.fillStyle = 'rgba(20, 28, 46, 0.56)';
      ctx.fillRect(40, cy - 200, W - 80, 400);
      ctx.fillStyle = 'rgba(255, 184, 77, 0.38)';
      for (let x = 60; x < W - 60; x += 48) {
        ctx.fillRect(x, cy - 102, 26, 4);
        ctx.fillRect(x, cy + 98, 26, 4);
      }
    } else {
      for (const trackY of [cy - 285, cy + 285]) {
        ctx.fillStyle = '#060812';
        ctx.fillRect(40, trackY - 62, W - 80, 124);
        ctx.fillStyle = '#364459';
        ctx.fillRect(40, trackY - 28, W - 80, 4);
        ctx.fillRect(40, trackY + 24, W - 80, 4);
        ctx.fillStyle = 'rgba(86, 100, 128, 0.38)';
        for (let tx = 60; tx < W - 60; tx += 36) {
          ctx.fillRect(tx, trackY - 36, 10, 72);
        }
      }
      ctx.fillStyle = 'rgba(255, 184, 77, 0.35)';
      ctx.fillRect(40, cy - 210, W - 80, 6);
      ctx.fillRect(40, cy + 204, W - 80, 6);
    }

    // Diegetic pixel drop-zone reticle
    ctx.strokeStyle = 'rgba(255, 184, 77, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 56, cy - 56, 112, 112);
    ctx.strokeStyle = 'rgba(95, 168, 201, 0.24)';
    ctx.strokeRect(cx - 38, cy - 38, 76, 76);
  }

  private drawExitThreshold(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, horizontal: boolean) {
    ctx.save();
    ctx.fillStyle = 'rgba(45, 226, 230, 0.08)';
    ctx.fillRect(x - w / 2, y - h / 2, w, h);

    // Hazard caution chevron stripes along threshold
    ctx.beginPath();
    ctx.rect(x - w / 2, y - h / 2, w, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 184, 0, 0.24)';
    ctx.lineWidth = 6;
    const span = Math.max(w, h) + 40;
    for (let offset = -span; offset < span; offset += 22) {
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + offset, y - h / 2 - 8);
      ctx.lineTo(x - w / 2 + offset - 20, y + h / 2 + 8);
      ctx.stroke();
    }

    // Twin floor LED guide strips
    ctx.fillStyle = 'rgba(45, 226, 230, 0.72)';
    if (horizontal) {
      ctx.fillRect(x - w / 2 + 6, y - h / 2 + 2, 16, 3);
      ctx.fillRect(x + w / 2 - 22, y - h / 2 + 2, 16, 3);
    } else {
      ctx.fillRect(x - w / 2 + 2, y - h / 2 + 6, 3, 16);
      ctx.fillRect(x - w / 2 + 2, y + h / 2 - 22, 3, 16);
    }
    ctx.restore();
  }

  private bakeMudPit(ctx: CanvasRenderingContext2D, mud: MudProp) {
    const mx = Math.round(mud.x * 0.5) * 2;
    const my = Math.round(mud.y * 0.5) * 2;
    const mw = Math.round(mud.width * 0.5) * 2;
    const mh = Math.round(mud.height * 0.5) * 2;

    ctx.fillStyle = '#18100a';
    ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = '#291c12';
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = '#38281c';
    ctx.fillRect(mx + 6, my + 6, mw - 12, mh - 12);

    // Pixel water slick highlights
    ctx.fillStyle = '#4f3826';
    ctx.fillRect(mx + Math.round(mw * 0.22), my + Math.round(mh * 0.26), 24, 10);
    ctx.fillRect(mx + Math.round(mw * 0.65), my + Math.round(mh * 0.58), 28, 12);
    ctx.fillStyle = '#566480';
    ctx.fillRect(mx + Math.round(mw * 0.26), my + Math.round(mh * 0.28), 10, 2);
    ctx.fillRect(mx + Math.round(mw * 0.68), my + Math.round(mh * 0.60), 12, 2);
  }

  addWall(x: number, y: number, width: number, height: number): WallProp {
    const wall: WallProp = { id: this.nextId++, type: PropType.WALL, x, y, width, height };
    this.walls.push(wall);
    return wall;
  }

  addBarrel(x: number, y: number, radius: number = 18, variant: 'FUEL' | 'CRYO' = 'FUEL'): BarrelProp {
    const barrel: BarrelProp = {
      id: this.nextId++,
      type: PropType.BARREL,
      variant,
      x,
      y,
      spawnX: x,
      spawnY: y,
      radius,
      health: 40,
      maxHealth: 40,
      isExploded: false,
      explosionRadius: 195,
      damage: variant === 'CRYO' ? 95 : 320,
    };
    this.barrels.push(barrel);
    return barrel;
  }

  addBarricade(x: number, y: number, width: number, height: number, health: number = 240): BarricadeProp {
    const bar: BarricadeProp = {
      id: this.nextId++,
      type: PropType.BARRICADE,
      x,
      y,
      width,
      height,
      health,
      maxHealth: health,
      isDestroyed: false,
    };
    this.barricades.push(bar);
    return bar;
  }

  addMud(x: number, y: number, width: number, height: number, slowFactor: number = 0.45): MudProp {
    const mud: MudProp = { id: this.nextId++, type: PropType.MUD, x, y, width, height, slowFactor };
    this.mudPits.push(mud);
    return mud;
  }

  addShockPylon(x: number, y: number): ShockPylon {
    const pylon: ShockPylon = {
      id: this.nextId++,
      x,
      y,
      radius: 20,
      shockRadius: 270,
      damage: 220,
      cost: 25,
      cooldown: 0,
      maxCooldown: 14,
      flashTimer: 0,
    };
    this.shockPylons.push(pylon);
    return pylon;
  }

  addLandmine(x: number, y: number): Landmine {
    const mine: Landmine = {
      id: this.nextId++,
      x,
      y,
      radius: 10,
      triggerRadius: 34,
      explosionRadius: 165,
      damage: 300,
      armTimer: 0.4,
      isDetonated: false,
      pulseTimer: 0,
    };
    this.landmines.push(mine);
    return mine;
  }

  addTurret(x: number, y: number, powerMult: number = 1.0): SentryTurret {
    // Audit 10.7: stats thap doc tu TOWER_STATS, khong ghi literal rieng.
    const st = turretStatsForPower(powerMult);
    const turret: SentryTurret = {
      id: this.nextId++,
      x,
      y,
      radius: 16,
      angle: 0,
      range: st.range,
      fireRate: st.fireRate,
      fireCooldown: 0,
      damage: st.damage,
      lifeTime: st.lifeSeconds,
      maxLifeTime: st.lifeSeconds,
      muzzleFlashTimer: 0,
    };
    this.turrets.push(turret);
    return turret;
  }

  addThrownGrenade(startX: number, startY: number, targetX: number, targetY: number, damage: number = 300): ThrownGrenade {
    const dist = MathUtils.distance(startX, startY, targetX, targetY);
    const clampedDist = Math.min(dist, 460);
    const angle = MathUtils.angle(startX, startY, targetX, targetY);
    const tx = startX + Math.cos(angle) * clampedDist;
    const ty = startY + Math.sin(angle) * clampedDist;

    const g: ThrownGrenade = {
      id: this.nextId++,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: tx,
      targetY: ty,
      elapsed: 0,
      flightTime: Math.max(0.28, clampedDist / 650),
      explosionRadius: 175,
      damage,
    };
    this.thrownGrenades.push(g);
    return g;
  }

  addOrbitalStrike(x: number, y: number, delay: number = 1.0, damage: number = 480, radius: number = 175): OrbitalStrike {
    const strike: OrbitalStrike = {
      id: this.nextId++,
      x,
      y,
      delay,
      maxDelay: delay,
      radius,
      damage,
      detonated: false,
    };
    this.orbitalStrikes.push(strike);
    return strike;
  }

  spawnUplinkZone(playerPos: { x: number; y: number }): UplinkZone {
    let sx = this.worldWidth / 2;
    let sy = this.worldHeight / 2;

    for (let i = 0; i < 20; i++) {
      const rx = MathUtils.randomRange(220, this.worldWidth - 220);
      const ry = MathUtils.randomRange(220, this.worldHeight - 220);
      if (MathUtils.distance(rx, ry, playerPos.x, playerPos.y) < 320) continue;
      let blocked = false;
      for (const w of this.walls) {
        if (MathUtils.pointInRect(rx, ry, w.x - 55, w.y - 55, w.width + 110, w.height + 110)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        sx = rx;
        sy = ry;
        break;
      }
    }

    const zone: UplinkZone = {
      id: this.nextId++,
      x: sx,
      y: sy,
      radius: 85,
      progress: 0,
      lifeTime: 40,
      completed: false,
    };
    this.uplinkZones.push(zone);
    return zone;
  }

  addFireZone(x: number, y: number, radius: number = 95, duration: number = 5.5, dps: number = 48): FireZone {
    const fire: FireZone = {
      id: this.nextId++,
      x,
      y,
      radius,
      duration,
      maxDuration: duration,
      dps,
      tickTimer: 0,
    };
    this.fireZones.push(fire);
    return fire;
  }

  addAcidPool(x: number, y: number, radius: number = 68, duration: number = 5.0, dps: number = 14): AcidPool {
    const pool: AcidPool = {
      id: this.nextId++,
      x,
      y,
      radius,
      duration,
      dps,
      tickTimer: 0,
    };
    this.acidPools.push(pool);
    return pool;
  }

  spawnSupplyCrate(playerPos: { x: number; y: number }): SupplyCrate {
    let sx = this.worldWidth / 2;
    let sy = this.worldHeight / 2;

    for (let i = 0; i < 20; i++) {
      const rx = MathUtils.randomRange(160, this.worldWidth - 160);
      const ry = MathUtils.randomRange(160, this.worldHeight - 160);
      if (MathUtils.distance(rx, ry, playerPos.x, playerPos.y) < 350) continue;
      let blocked = false;
      for (const w of this.walls) {
        if (MathUtils.pointInRect(rx, ry, w.x - 28, w.y - 28, w.width + 56, w.height + 56)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        sx = rx;
        sy = ry;
        break;
      }
    }

    const crate: SupplyCrate = {
      id: this.nextId++,
      x: sx,
      y: sy,
      radius: 20,
      lifeTime: 35,
      bobTimer: 0,
    };
    this.supplyCrates.push(crate);
    return crate;
  }

  respawnBarrels(maxToRespawn: number = 6) {
    let count = 0;
    for (const b of this.barrels) {
      if (b.isExploded && count < maxToRespawn) {
        b.isExploded = false;
        b.health = b.maxHealth;
        b.x = b.spawnX;
        b.y = b.spawnY;
        count++;
      }
    }
  }

  findNearestRepairableBarricade(x: number, y: number, maxRange: number = 95): BarricadeProp | null {
    let nearest: BarricadeProp | null = null;
    let bestDist = maxRange;

    for (const bar of this.barricades) {
      if (!bar.isDestroyed && bar.health >= bar.maxHealth) continue;
      const cx = bar.x + bar.width / 2;
      const cy = bar.y + bar.height / 2;
      const d = MathUtils.distance(x, y, cx, cy);
      if (d <= bestDist) {
        bestDist = d;
        nearest = bar;
      }
    }
    return nearest;
  }

  /** Rào/tường/nhà/kho/giếng vĩnh viễn còn đầy HP gần nhất — E tháo dỡ (GĐ2 B9b) */
  findNearestFullHpPersistentBarricade(x: number, y: number, maxRange: number = 95): BarricadeProp | null {
    let nearest: BarricadeProp | null = null;
    let bestDist = maxRange;
    for (const bar of this.barricades) {
      if (!bar.persistent || bar.isDestroyed || bar.health < bar.maxHealth) continue;
      const cx = bar.x + bar.width / 2;
      const cy = bar.y + bar.height / 2;
      const d = MathUtils.distance(x, y, cx, cy);
      if (d <= bestDist) {
        bestDist = d;
        nearest = bar;
      }
    }
    return nearest;
  }

  /** Tháp canh vĩnh viễn gần nhất — E tháo dỡ (GĐ2 B9b) */
  findNearestPersistentTurret(x: number, y: number, maxRange: number = 95): SentryTurret | null {
    let nearest: SentryTurret | null = null;
    let bestDist = maxRange;
    for (const t of this.turrets) {
      if (!t.persistent) continue;
      const d = MathUtils.distance(x, y, t.x, t.y);
      if (d <= bestDist) {
        bestDist = d;
        nearest = t;
      }
    }
    return nearest;
  }

  addLaserGate(x: number, y: number, width: number, height: number, switchX: number, switchY: number): LaserGate {
    const gate: LaserGate = {
      id: this.nextId++,
      x,
      y,
      width,
      height,
      switchX,
      switchY,
      activeTimer: 0,
      maxActiveTime: 6.0,
      cooldown: 0,
      maxCooldown: 18.0,
    };
    this.laserGates.push(gate);
    return gate;
  }

  addCryoVat(x: number, y: number): CryoStasisVat {
    const vat: CryoStasisVat = {
      id: this.nextId++,
      x,
      y,
      radius: 24,
      health: 80,
      maxHealth: 80,
      isShattered: false,
    };
    this.cryoVats.push(vat);
    return vat;
  }

  addCarWreck(x: number, y: number, width: number = 96, height: number = 52): CarWreck {
    const car: CarWreck = {
      id: this.nextId++,
      x,
      y,
      width,
      height,
      alarmTimer: 0,
      maxAlarmTime: 4.5,
      triggered: false,
      exploded: false,
      pulseTimer: 0,
    };
    this.carWrecks.push(car);
    return car;
  }

  addBlastDoor(x: number, y: number, width: number, height: number, switchX: number, switchY: number): BlastDoor {
    const door: BlastDoor = {
      id: this.nextId++,
      x,
      y,
      width,
      height,
      switchX,
      switchY,
      closedTimer: 0,
      maxClosedTime: 7.0,
      cooldown: 0,
      maxCooldown: 18.0,
    };
    this.blastDoors.push(door);
    return door;
  }

  findNearestShockPylon(x: number, y: number, maxRange: number = 95): ShockPylon | null {
    let nearest: ShockPylon | null = null;
    let bestDist = maxRange;
    for (const p of this.shockPylons) {
      const d = MathUtils.distance(x, y, p.x, p.y);
      if (d <= bestDist) {
        bestDist = d;
        nearest = p;
      }
    }
    return nearest;
  }

  findNearestLaserSwitch(x: number, y: number, maxRange: number = 90): LaserGate | null {
    let nearest: LaserGate | null = null;
    let bestDist = maxRange;
    for (const g of this.laserGates) {
      const d = MathUtils.distance(x, y, g.switchX, g.switchY);
      if (d <= bestDist) {
        bestDist = d;
        nearest = g;
      }
    }
    return nearest;
  }

  findNearestBlastDoor(x: number, y: number, maxRange: number = 90): BlastDoor | null {
    let nearest: BlastDoor | null = null;
    let bestDist = maxRange;
    for (const d of this.blastDoors) {
      const dist = MathUtils.distance(x, y, d.switchX, d.switchY);
      if (dist <= bestDist) {
        bestDist = dist;
        nearest = d;
      }
    }
    return nearest;
  }

  findNearestCarWreck(x: number, y: number, maxRange: number = 105): CarWreck | null {
    let nearest: CarWreck | null = null;
    let bestDist = maxRange;
    for (const c of this.carWrecks) {
      if (c.triggered || c.exploded) continue;
      const dist = MathUtils.distance(x, y, c.x + c.width * 0.5, c.y + c.height * 0.5);
      if (dist <= bestDist) {
        bestDist = dist;
        nearest = c;
      }
    }
    return nearest;
  }

  getMudSlowFactor(x: number, y: number): number {
    for (const mud of this.mudPits) {
      if (MathUtils.pointInRect(x, y, mud.x, mud.y, mud.width, mud.height)) {
        return mud.slowFactor;
      }
    }
    return 1.0;
  }

  resolveCollisions(entity: { x: number; y: number; radius: number }, isPlayer: boolean = false): boolean {
    let collided = false;
    if (entity.y - entity.radius < 136) {
      entity.y = 136 + entity.radius;
      collided = true;
    }
    const ex = entity.x;
    const ey = entity.y;
    const er = entity.radius + 4;

    for (let i = 0; i < this.walls.length; i++) {
      const wall = this.walls[i];
      if (ex + er < wall.x || ex - er > wall.x + wall.width || ey + er < wall.y || ey - er > wall.y + wall.height) {
        continue;
      }
      if (MathUtils.resolveCircleRect(entity, wall)) collided = true;
    }

    if (!isPlayer) {
      for (let i = 0; i < this.barricades.length; i++) {
        const bar = this.barricades[i];
        if (bar.isDestroyed) continue;
        if (ex + er < bar.x || ex - er > bar.x + bar.width || ey + er < bar.y || ey - er > bar.y + bar.height) {
          continue;
        }
        if (MathUtils.resolveCircleRect(entity, bar)) collided = true;
      }
      for (let i = 0; i < this.blastDoors.length; i++) {
        const door = this.blastDoors[i];
        if (door.closedTimer <= 0) continue;
        if (ex + er < door.x || ex - er > door.x + door.width || ey + er < door.y || ey - er > door.y + door.height) {
          continue;
        }
        if (MathUtils.resolveCircleRect(entity, door)) collided = true;
      }
    }

    for (let i = 0; i < this.carWrecks.length; i++) {
      const car = this.carWrecks[i];
      if (ex + er < car.x || ex - er > car.x + car.width || ey + er < car.y || ey - er > car.y + car.height) {
        continue;
      }
      if (MathUtils.resolveCircleRect(entity, car)) collided = true;
    }

    for (let i = 0; i < this.cryoVats.length; i++) {
      const vat = this.cryoVats[i];
      if (vat.isShattered) continue;
      if (Math.abs(ex - vat.x) > er + vat.radius || Math.abs(ey - vat.y) > er + vat.radius) continue;
      if (MathUtils.resolveCircleStaticCircle(entity, vat)) collided = true;
    }

    for (let i = 0; i < this.barrels.length; i++) {
      const barrel = this.barrels[i];
      if (barrel.isExploded) continue;
      if (Math.abs(ex - barrel.x) > er + barrel.radius || Math.abs(ey - barrel.y) > er + barrel.radius) continue;
      if (MathUtils.resolveCircleStaticCircle(entity, barrel)) collided = true;
    }

    for (let i = 0; i < this.shockPylons.length; i++) {
      const pylon = this.shockPylons[i];
      if (Math.abs(ex - pylon.x) > er + pylon.radius || Math.abs(ey - pylon.y) > er + pylon.radius) continue;
      if (MathUtils.resolveCircleStaticCircle(entity, pylon)) collided = true;
    }

    return collided;
  }

  checkLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const minX = x1 < x2 ? x1 : x2;
    const maxX = x1 > x2 ? x1 : x2;
    const minY = y1 < y2 ? y1 : y2;
    const maxY = y1 > y2 ? y1 : y2;
    for (let i = 0; i < this.walls.length; i++) {
      const wall = this.walls[i];
      if (maxX < wall.x || minX > wall.x + wall.width || maxY < wall.y || minY > wall.y + wall.height) {
        continue;
      }
      if (MathUtils.segmentIntersectsRect(x1, y1, x2, y2, wall.x, wall.y, wall.width, wall.height)) {
        return false;
      }
    }
    return true;
  }

  update(dt: number) {
    this.animTime += dt;

    for (const mine of this.landmines) {
      if (mine.armTimer > 0) mine.armTimer -= dt;
      mine.pulseTimer += dt * 6;
    }

    for (const p of this.shockPylons) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      if (p.flashTimer > 0) p.flashTimer -= dt;
    }

    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.lifeTime -= dt;
      if (t.fireCooldown > 0) t.fireCooldown -= dt;
      if (t.muzzleFlashTimer > 0) t.muzzleFlashTimer -= dt;
      if (t.lifeTime <= 0) this.turrets.splice(i, 1);
    }

    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const f = this.fireZones[i];
      f.duration -= dt;
      f.tickTimer -= dt;
      if (f.duration <= 0) this.fireZones.splice(i, 1);
    }

    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const a = this.acidPools[i];
      a.duration -= dt;
      a.tickTimer -= dt;
      if (a.duration <= 0) this.acidPools.splice(i, 1);
    }

    for (let i = this.supplyCrates.length - 1; i >= 0; i--) {
      const c = this.supplyCrates[i];
      c.lifeTime -= dt;
      c.bobTimer += dt * 4;
      if (c.lifeTime <= 0) this.supplyCrates.splice(i, 1);
    }

    for (let i = this.uplinkZones.length - 1; i >= 0; i--) {
      const u = this.uplinkZones[i];
      u.lifeTime -= dt;
      if (u.lifeTime <= 0 && !u.completed) {
        this.uplinkZones.splice(i, 1);
      }
    }

    for (const g of this.laserGates) {
      if (g.activeTimer > 0) g.activeTimer = Math.max(0, g.activeTimer - dt);
      if (g.cooldown > 0) g.cooldown = Math.max(0, g.cooldown - dt);
    }

    for (const d of this.blastDoors) {
      if (d.closedTimer > 0) d.closedTimer = Math.max(0, d.closedTimer - dt);
      if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - dt);
    }

    for (const c of this.carWrecks) {
      if (c.triggered && !c.exploded) {
        c.alarmTimer = Math.max(0, c.alarmTimer - dt);
        c.pulseTimer += dt * 16;
      }
    }
  }

  /** Updates Subway express train cycle; returns event status for Game audio/warning/damage */
  updateSubwayTrain(dt: number): 'NONE' | 'WARNING_STARTED' | 'ARRIVED' {
    const tr = this.subwayTrain;
    if (!tr.enabled) return 'NONE';

    if (tr.active) {
      tr.trainX += tr.direction * tr.speed * dt;
      if (
        (tr.direction === 1 && tr.trainX > this.worldWidth + 120) ||
        (tr.direction === -1 && tr.trainX + tr.trainWidth < -120)
      ) {
        tr.active = false;
        tr.cycleTimer = tr.cycleInterval;
      }
      return 'NONE';
    }

    if (tr.warningTimer > 0) {
      tr.warningTimer -= dt;
      if (tr.warningTimer <= 0) {
        tr.warningTimer = 0;
        tr.active = true;
        tr.direction = Math.random() < 0.5 ? 1 : -1;
        tr.trainX = tr.direction === 1 ? -tr.trainWidth - 80 : this.worldWidth + 80;
        return 'ARRIVED';
      }
      return 'NONE';
    }

    tr.cycleTimer -= dt;
    if (tr.cycleTimer <= 0) {
      tr.warningTimer = 4.0;
      return 'WARNING_STARTED';
    }
    return 'NONE';
  }

  renderFloorLayer(
    ctx: CanvasRenderingContext2D,
    assets?: GameAssets,
    viewLeft?: number,
    viewTop?: number,
    viewW?: number,
    viewH?: number
  ) {
    const targetTile = assets?.pixelTiles[this.currentMap];
    if (!this.floorCache || (!this.floorBakedWithAsset && GameAssets.isReady(targetTile))) {
      this.buildFloorCache(assets);
    }
    if (this.floorCache) {
      if (viewLeft !== undefined && viewTop !== undefined && viewW !== undefined && viewH !== undefined) {
        const sx = Math.max(0, Math.floor(viewLeft));
        const sy = Math.max(0, Math.floor(viewTop));
        const sw = Math.min(this.floorCache.width - sx, Math.ceil(viewW + 4));
        const sh = Math.min(this.floorCache.height - sy, Math.ceil(viewH + 4));
        if (sw > 0 && sh > 0) {
          ctx.drawImage(this.floorCache, sx, sy, sw, sh, sx, sy, sw, sh);
        }
      } else {
        ctx.drawImage(this.floorCache, 0, 0);
      }
    }
    if (this.delta && viewLeft !== undefined && viewTop !== undefined && viewW !== undefined && viewH !== undefined) {
      this.delta.renderWater(ctx, viewLeft, viewTop, viewW, viewH, performance.now() / 1000);
    }

    for (let i = 0; i < this.mudPits.length; i++) {
      const mud = this.mudPits[i];
      const phase = this.animTime * 2 + i;
      const r1 = 4 + Math.sin(phase) * 2.5;
      const r2 = 4 + Math.cos(phase * 1.3) * 2.5;
      ctx.fillStyle = 'rgba(160, 120, 70, 0.35)';
      ctx.beginPath();
      ctx.arc(mud.x + mud.width * 0.35, mud.y + mud.height * 0.45, Math.max(1.5, r1), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mud.x + mud.width * 0.65, mud.y + mud.height * 0.62, Math.max(1.5, r2), 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.subwayTrain.enabled) {
      this.renderSubwayTrackWarning(ctx);
    }
    for (const u of this.uplinkZones) this.renderUplinkZone(ctx, u);
    for (const a of this.acidPools) this.renderAcidPool(ctx, a);
    for (const f of this.fireZones) this.renderFireZone(ctx, f);
    for (const mine of this.landmines) {
      if (!mine.isDetonated) this.renderLandmine(ctx, mine, assets);
    }
    for (const c of this.supplyCrates) this.renderSupplyCrate(ctx, c, assets);
  }

  renderPropsLayer(
    ctx: CanvasRenderingContext2D,
    playerPos?: { x: number; y: number },
    assets?: GameAssets,
    isVisible?: (x: number, y: number, pad: number) => boolean
  ) {
    for (const bar of this.barricades) {
      if (!isVisible || isVisible(bar.x + bar.width * 0.5, bar.y + bar.height * 0.5, Math.max(bar.width, bar.height) * 0.6)) {
        this.renderBarricade(ctx, bar, playerPos, assets);
      }
    }
    for (const barrel of this.barrels) {
      if (!isVisible || isVisible(barrel.x, barrel.y, barrel.radius + 20)) {
        this.renderBarrel(ctx, barrel, assets);
      }
    }
    for (const pylon of this.shockPylons) {
      if (!isVisible || isVisible(pylon.x, pylon.y, pylon.shockRadius + 20)) {
        this.renderShockPylon(ctx, pylon, playerPos, assets);
      }
    }
    for (const turret of this.turrets) this.renderTurret(ctx, turret, assets);
    for (const wall of this.walls) {
      if (!isVisible || isVisible(wall.x + wall.width * 0.5, wall.y + wall.height * 0.5, Math.max(wall.width, wall.height) * 0.6 + 24)) {
        this.renderWall25D(ctx, wall, assets);
      }
    }
    for (const vat of this.cryoVats) {
      if (!isVisible || isVisible(vat.x, vat.y, vat.radius + 20)) {
        this.renderCryoVat(ctx, vat);
      }
    }
    for (const car of this.carWrecks) {
      if (!isVisible || isVisible(car.x + car.width * 0.5, car.y + car.height * 0.5, Math.max(car.width, car.height) * 0.6 + 20)) {
        this.renderCarWreck(ctx, car, playerPos);
      }
    }
    for (const door of this.blastDoors) {
      this.renderBlastDoor(ctx, door, playerPos);
    }
    for (const gate of this.laserGates) {
      this.renderLaserGate(ctx, gate, playerPos);
    }
    if (this.subwayTrain.enabled && this.subwayTrain.active) {
      this.renderSubwayTrain(ctx);
    }
    for (const g of this.thrownGrenades) this.renderThrownGrenade(ctx, g);
    for (const s of this.orbitalStrikes) this.renderOrbitalStrike(ctx, s);
  }

  private renderUplinkZone(ctx: CanvasRenderingContext2D, u: UplinkZone) {
    const ux = snapWorldPx(u.x);
    const uy = snapWorldPx(u.y);
    const r = snapWorldPx(u.radius);
    const pulse = 0.2 + 0.08 * Math.sin(this.animTime * 5);

    ctx.save();
    ctx.translate(ux, uy);
    ctx.fillStyle = `rgba(45, 226, 230, ${pulse.toFixed(2)})`;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#5fa8c9';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r, -r, r * 2, r * 2);

    if (u.progress > 0) {
      ctx.fillStyle = '#060812';
      ctx.fillRect(-38, -24, 76, 6);
      ctx.fillStyle = '#6ba644';
      ctx.fillRect(-36, -22, Math.round(72 * (u.progress / 100)), 2);
    }

    drawPixelText(ctx, `UPLINK ${Math.floor(u.progress)}%`, 0, -10, '#d0e4f7', 2, 'center', true);
    drawPixelText(ctx, `HOLD ZONE ${Math.ceil(u.lifeTime)}S`, 0, 8, '#728cb5', 2, 'center', true);
    ctx.restore();
  }

  private renderOrbitalStrike(ctx: CanvasRenderingContext2D, s: OrbitalStrike) {
    const progress = 1 - Math.max(0, s.delay / s.maxDelay);
    const sx = snapWorldPx(s.x);
    const sy = snapWorldPx(s.y);
    const r = snapWorldPx(s.radius);
    const inner = Math.max(6, snapWorldPx(s.radius * (1 - progress)));

    if (this.delta) {
      // Pháo Cứu Hộ: a burning red flare marks the spot, a dotted ring closes in, the shell whistles down
      ctx.save();
      ctx.translate(sx, sy);
      const n = 32;
      ctx.fillStyle = '#ff5a3a';
      ctx.globalAlpha = 0.35 + progress * 0.55;
      for (let i = 0; i < n; i += 2) {
        const a = (i / n) * Math.PI * 2 + this.animTime * 0.8;
        ctx.fillRect(snapWorldPx(Math.cos(a) * r) - 2, snapWorldPx(Math.sin(a) * r * 0.6) - 2, 4, 4);
      }
      ctx.fillStyle = '#ffe2a0';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 - this.animTime;
        ctx.fillRect(snapWorldPx(Math.cos(a) * inner) - 1, snapWorldPx(Math.sin(a) * inner * 0.6) - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#5a3a2a';
      ctx.fillRect(-2, -8, 4, 8);
      ctx.fillStyle = Math.floor(this.animTime * 16) % 2 ? '#ff3a1a' : '#ffd080';
      ctx.fillRect(-4, -14, 8, 6);
      for (let i = 1; i < 5; i++) {
        ctx.globalAlpha = 0.4 - i * 0.07;
        ctx.fillStyle = '#e0a0a0';
        ctx.fillRect(snapWorldPx(Math.sin(this.animTime * 2 + i) * 4) - i, -14 - i * 10, i * 2 + 2, i * 2 + 2);
      }
      if (progress > 0.45) {
        const fall = (progress - 0.45) / 0.55;
        const y = snapWorldPx(-560 * (1 - fall));
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffb04a';
        ctx.fillRect(-2, y - 30, 4, 22);
        ctx.fillStyle = '#ff6a2a';
        ctx.fillRect(-4, y - 12, 8, 6);
        ctx.fillStyle = '#26262a';
        ctx.fillRect(-4, y - 6, 8, 12);
        ctx.fillStyle = '#4a4a50';
        ctx.fillRect(-4, y - 6, 2, 10);
      }
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = `rgba(217, 74, 56, ${(0.14 + progress * 0.26).toFixed(2)})`;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#d94a38';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#fff099';
    ctx.strokeRect(-inner, -inner, inner * 2, inner * 2);

    const beamW = Math.max(2, snapWorldPx(4 + progress * 6));
    ctx.fillStyle = `rgba(95, 168, 201, ${(0.4 + progress * 0.5).toFixed(2)})`;
    ctx.fillRect(-Math.round(beamW * 0.5), -600, beamW, 600);
    ctx.restore();
  }

  private renderAcidPool(ctx: CanvasRenderingContext2D, a: AcidPool) {
    const fade = Math.min(1, a.duration / 1.0);
    const ax = snapWorldPx(a.x);
    const ay = snapWorldPx(a.y);
    const r = snapWorldPx(a.radius);
    ctx.save();
    ctx.globalAlpha = fade * 0.72;
    ctx.fillStyle = '#163b38';
    ctx.fillRect(ax - r, ay - Math.round(r * 0.6), r * 2, Math.round(r * 1.2));
    ctx.fillStyle = '#6ba644';
    ctx.fillRect(ax - Math.round(r * 0.75), ay - Math.round(r * 0.42), Math.round(r * 1.5), Math.round(r * 0.84));
    ctx.restore();
  }

  private renderFireZone(ctx: CanvasRenderingContext2D, f: FireZone) {
    renderFlames(ctx, f.x, f.y, f.radius * 0.75, Math.min(1, f.duration / 1.2), this.animTime, f.id);
  }

  private renderLandmine(ctx: CanvasRenderingContext2D, m: Landmine, assets?: GameAssets) {
    const mx = snapWorldPx(m.x);
    const my = snapWorldPx(m.y);
    const armed = m.armTimer <= 0;
    const blink = armed && Math.sin(m.pulseTimer) > 0;

    ctx.save();
    ctx.translate(mx, my);

    if (GameAssets.isReady(assets?.props.mine)) {
      ctx.drawImage(assets.props.mine, -10, -10, 20, 20);
    } else {
      ctx.fillStyle = '#060812';
      ctx.fillRect(-10, -8, 20, 16);
      ctx.fillStyle = '#364459';
      ctx.fillRect(-8, -6, 16, 12);
    }

    ctx.fillStyle = armed ? (blink ? '#d94a38' : '#7a2520') : '#ffb84d';
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }

  private renderSupplyCrate(ctx: CanvasRenderingContext2D, c: SupplyCrate, assets?: GameAssets) {
    const cx = snapWorldPx(c.x);
    const cy = snapWorldPx(c.y);
    ctx.save();
    ctx.translate(cx, cy);

    // Ground shadow
    ctx.fillStyle = 'rgba(6, 8, 18, 0.58)';
    ctx.fillRect(-16, -2, 32, 6);

    const crateImg = assets?.pixelProps.crate;
    if (GameAssets.isReady(crateImg)) {
      // prop_crate is 36x20 native -> 36x20 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(crateImg, -18, -20, 36, 20);
    } else {
      ctx.fillStyle = '#060812';
      ctx.fillRect(-18, -20, 36, 20);
      ctx.fillStyle = '#d99a32';
      ctx.fillRect(-16, -18, 32, 16);
    }

    ctx.restore();
  }

  renderCampfire34(ctx: CanvasRenderingContext2D, c: CampfireProp, assets?: GameAssets) {
    const cx = snapWorldPx(c.x);
    const cy = snapWorldPx(c.y);
    const sheet = assets?.pixelCampfireSheet;
    ctx.save();
    ctx.translate(cx, cy);
    // Warm hearth stone shadow
    ctx.fillStyle = 'rgba(6, 8, 18, 0.62)';
    ctx.fillRect(-14, -2, 28, 6);
    if (sheet && GameAssets.isReady(sheet.img)) {
      const frame = Math.floor((this.animTime * 10 + c.id) % sheet.cols);
      // 32x26 native -> 32x26 world units (1 texel = 1 world unit, x2)
      GameAssets.drawSheetFrameBottomAnchored(ctx, sheet, frame, 32, 26, 2);
    } else {
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(-8, -16, 16, 14);
      ctx.fillStyle = '#fff099';
      ctx.fillRect(-4, -12, 8, 8);
    }
    ctx.restore();
  }

  renderCampfireReflection(ctx: CanvasRenderingContext2D, c: CampfireProp, assets?: GameAssets) {
    const sheet = assets?.pixelCampfireSheet;
    if (!sheet || !GameAssets.isReady(sheet.img)) return;
    const frame = Math.floor((this.animTime * 10 + c.id) % sheet.cols);
    ctx.save();
    ctx.translate(snapWorldPx(c.x), snapWorldPx(c.y + 4));
    ctx.scale(1, -1);
    GameAssets.drawSheetFrameBottomAnchored(ctx, sheet, frame, 32, 26, 2);
    ctx.restore();
  }

  renderTree34(ctx: CanvasRenderingContext2D, t: TreeProp, assets?: GameAssets) {
    if (t.kind === 'PALM') return renderPalm(ctx, t.x, t.y, t.id, performance.now() / 1000);
    if (t.kind === 'MANGROVE') return renderMangrove(ctx, t.x, t.y, t.id, performance.now() / 1000); // P8: tan sway theo gio
    if (t.kind === 'BANANA') return renderBanana(ctx, t.x, t.y, t.id, performance.now() / 1000);
    if (t.kind === 'BUSH') return renderBush(ctx, t.x, t.y, t.id);
    const tx = snapWorldPx(t.x);
    const ty = snapWorldPx(t.y);
    const treeImg = assets?.pixelTree;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.fillStyle = 'rgba(6, 8, 18, 0.55)';
    ctx.fillRect(-16, -2, 32, 6);
    if (GameAssets.isReady(treeImg)) {
      // 48x40 native -> 48x40 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(treeImg, -24, -40, 48, 40);
    } else {
      ctx.fillStyle = '#38281c';
      ctx.fillRect(-4, -14, 8, 14);
      ctx.fillStyle = '#163b38';
      ctx.fillRect(-14, -34, 28, 22);
    }
    ctx.restore();
  }

  renderTreeReflection(ctx: CanvasRenderingContext2D, t: TreeProp, assets?: GameAssets) {
    if (t.kind) {
      // P2: bong soi = sprite cay da bake (lat doc + nen 0.38 + 3 tone), chi
      // 1 drawImage/cay; cung time (performance.now) voi renderTree34 tren
      // man hinh nen bong lay dung khung sway dang ve.
      const refl = treeReflectionSprite(t.kind, t.id, performance.now() / 1000);
      if (refl) {
        ctx.drawImage(refl.c, snapWorldPx(t.x) - refl.dx, snapWorldPx(t.y) + 2, refl.w, refl.h);
        return;
      }
      ctx.save();
      ctx.translate(0, t.y * 2 + 4);
      ctx.scale(1, -1);
      this.renderTree34(ctx, t, assets);
      ctx.restore();
      return;
    }
    const treeImg = assets?.pixelTree;
    if (!GameAssets.isReady(treeImg)) return;
    ctx.save();
    ctx.translate(snapWorldPx(t.x), snapWorldPx(t.y + 4));
    ctx.scale(1, -1);
    ctx.drawImage(treeImg, -24, -40, 48, 40);
    ctx.restore();
  }

  renderWall34(ctx: CanvasRenderingContext2D, wall: WallProp, assets?: GameAssets, fadeFor?: { x: number; y: number }) {
    this.renderWall25D(ctx, wall, assets, fadeFor);
  }

  renderBarricade34(ctx: CanvasRenderingContext2D, bar: BarricadeProp, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    this.renderBarricade(ctx, bar, playerPos, assets);
  }

  renderBlastDoor34(ctx: CanvasRenderingContext2D, door: BlastDoor, playerPos?: { x: number; y: number }) {
    this.renderBlastDoor(ctx, door, playerPos);
  }

  renderCarWreck34(ctx: CanvasRenderingContext2D, car: CarWreck, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    this.renderCarWreck(ctx, car, playerPos, assets);
  }

  renderBarrel34(ctx: CanvasRenderingContext2D, b: BarrelProp, assets?: GameAssets) {
    this.renderBarrel(ctx, b, assets);
  }

  renderCryoVat34(ctx: CanvasRenderingContext2D, v: CryoStasisVat, assets?: GameAssets) {
    this.renderCryoVat(ctx, v, assets);
  }

  renderShockPylon34(ctx: CanvasRenderingContext2D, p: ShockPylon, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    this.renderShockPylon(ctx, p, playerPos, assets);
  }

  renderTurret34(ctx: CanvasRenderingContext2D, t: SentryTurret, assets?: GameAssets) {
    this.renderTurret(ctx, t, assets);
  }

  renderLaserGate34(ctx: CanvasRenderingContext2D, g: LaserGate, playerPos?: { x: number; y: number }) {
    this.renderLaserGate(ctx, g, playerPos);
  }

  renderProjectilesOverlay(ctx: CanvasRenderingContext2D) {
    if (this.subwayTrain.enabled && this.subwayTrain.active) {
      this.renderSubwayTrain(ctx);
    }
    for (const g of this.thrownGrenades) this.renderThrownGrenade(ctx, g);
    for (const s of this.orbitalStrikes) this.renderOrbitalStrike(ctx, s);
  }

  private renderShockPylon(ctx: CanvasRenderingContext2D, p: ShockPylon, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    const ready = p.cooldown <= 0;
    const px = snapWorldPx(p.x);
    const py = snapWorldPx(p.y);
    ctx.save();
    ctx.translate(px, py);

    const sr = snapWorldPx(p.shockRadius);
    ctx.strokeStyle = ready ? 'rgba(95, 168, 201, 0.25)' : 'rgba(86, 100, 128, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-sr, -Math.round(sr * 0.55), sr * 2, Math.round(sr * 1.1));

    ctx.fillStyle = 'rgba(6, 8, 18, 0.62)';
    ctx.fillRect(-16, -2, 32, 8);

    const pixPylon = assets?.pixelProps.pylon;
    if (GameAssets.isReady(pixPylon)) {
      // 36x28 native -> 36x28 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(pixPylon, -18, -28, 36, 28);
    } else {
      ctx.fillStyle = '#1e2b4a';
      ctx.fillRect(-12, -28, 24, 28);
    }

    const pulse = ready ? 0.75 + 0.25 * Math.sin(this.animTime * 8 + p.id) : 0.25;
    ctx.fillStyle = p.flashTimer > 0 ? '#ffffff' : `rgba(95, 168, 201, ${pulse})`;
    ctx.fillRect(-4, -26, 8, 4);
    ctx.restore();

    if (playerPos && MathUtils.distance(playerPos.x, playerPos.y, p.x, p.y) <= 95) {
      drawPixelText(
        ctx,
        ready ? `[E] SHOCK $${p.cost}` : `CD ${Math.ceil(p.cooldown)}S`,
        px,
        py - 46,
        ready ? '#5fa8c9' : '#728cb5',
        2,
        'center',
        true
      );
    }
  }

  private renderTurret(ctx: CanvasRenderingContext2D, t: SentryTurret, assets?: GameAssets) {
    const tx = snapWorldPx(t.x);
    const ty = snapWorldPx(t.y);
    ctx.save();
    ctx.translate(tx, ty);

    ctx.fillStyle = 'rgba(6, 8, 18, 0.58)';
    ctx.fillRect(-16, -2, 32, 6);

    if (this.delta && t.villager) {
      // Rescued villager on guard: a small figure with an old musket that follows its target
      const v = t.villager;
      const face = Math.cos(t.angle) < 0 ? -1 : 1;
      const r = (c: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(face * x - (face < 0 ? w : 0), y, w, h);
      };
      const bob = Math.floor(this.animTime * 3 + t.id) % 2 ? 0 : 2;
      r('#2b2620', -4, -12, 3, 12);
      r('#2b2620', 1, -12, 3, 12);
      r(v.shirt, -6, -26 + bob, 12, 14);
      r('#d8a878', -4, -34 + bob, 8, 8);
      r('#1a1410', 2, -31 + bob, 2, 2);
      r(v.hat, -10, -36 + bob, 20, 2);
      r(v.hat, -6, -38 + bob, 12, 2);
      r(v.hat, -2, -40 + bob, 4, 2);
      ctx.save();
      ctx.translate(0, -20 + bob);
      ctx.rotate(face > 0 ? t.angle : Math.PI - t.angle);
      ctx.scale(face, 1);
      ctx.fillStyle = '#8a5a30';
      ctx.fillRect(-4, -2, 10, 4);
      ctx.fillStyle = '#45454e';
      ctx.fillRect(6, -2, 16, 2);
      if (t.muzzleFlashTimer > 0) {
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(22, -4, 6, 6);
      }
      ctx.restore();
      ctx.restore();
      return;
    }
    if (this.delta) {
      // Home-made gun tower: bamboo tripod, a plank seat and an old rifle on a swivel
      const r = (c: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      };
      for (const [x0, x1] of [[-14, -4], [14, 4], [0, 0]] as const) {
        for (let k = 0; k <= 28; k += 2) r(k % 10 === 8 ? '#d8c88a' : '#9a8448', Math.round((x0 + ((x1 - x0) * k) / 28) / 2) * 2 - 2, -k - 2, 4, 2);
      }
      r('#5a3a1e', -10, -32, 20, 6);
      r('#8a5a2e', -10, -32, 20, 2);
      const fade = t.lifeTime / t.maxLifeTime;
      r('#3a2a14', -12, -34, 4, 2);
      r(fade > 0.25 ? '#6aa84a' : '#d8a040', -12, -38, Math.max(2, Math.round(fade * 12) * 2), 2);
      const ax = Math.cos(t.angle);
      const ay = Math.sin(t.angle) * 0.6;
      for (let k = 0; k <= 22; k += 2) r(k < 8 ? '#8a5f3a' : '#3e3e46', Math.round((ax * k) / 2) * 2 - 1, Math.round((-34 + ay * k) / 2) * 2, 4, k < 8 ? 4 : 2);
      if (t.muzzleFlashTimer > 0) {
        r('#ffd27a', Math.round((ax * 26) / 2) * 2 - 4, Math.round((-36 + ay * 26) / 2) * 2, 8, 8);
        r('#fff6d0', Math.round((ax * 26) / 2) * 2 - 2, Math.round((-34 + ay * 26) / 2) * 2, 4, 4);
      }
      ctx.restore();
      return;
    }

    const pixTurret = assets?.pixelProps.turret;
    if (GameAssets.isReady(pixTurret)) {
      if (Math.cos(t.angle) < 0) ctx.scale(-1, 1);
      // 36x22 native -> 36x22 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(pixTurret, -18, -22, 36, 22);
    } else {
      ctx.fillStyle = '#364459';
      ctx.fillRect(-12, -22, 24, 22);
    }

    if (t.muzzleFlashTimer > 0) {
      ctx.fillStyle = '#fff099';
      ctx.fillRect(14, -18, 6, 6);
    }
    ctx.restore();

    const ratio = t.lifeTime / t.maxLifeTime;
    ctx.fillStyle = '#060812';
    ctx.fillRect(tx - 16, ty - 30, 32, 4);
    ctx.fillStyle = '#5fa8c9';
    ctx.fillRect(tx - 16, ty - 30, Math.round(16 * ratio) * 2, 4);
  }

  private renderThrownGrenade(ctx: CanvasRenderingContext2D, g: ThrownGrenade) {
    const t = Math.min(1, g.elapsed / g.flightTime);
    const arcHeight = snapWorldPx(Math.sin(t * Math.PI) * 46);
    const gx = snapWorldPx(g.x);
    const gy = snapWorldPx(g.y);
    const tx = snapWorldPx(g.targetX);
    const ty = snapWorldPx(g.targetY);
    const r = snapWorldPx(g.explosionRadius * 0.35);

    ctx.save();
    ctx.fillStyle = 'rgba(6, 8, 18, 0.55)';
    ctx.fillRect(gx - 4, gy + 2, 8, 4);

    ctx.strokeStyle = `rgba(217, 74, 56, ${(0.25 + t * 0.45).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - r, ty - Math.round(r * 0.55), r * 2, Math.round(r * 1.1));

    ctx.fillStyle = '#060812';
    ctx.fillRect(gx - 4, gy - arcHeight - 4, 8, 8);
    ctx.fillStyle = '#388f79';
    ctx.fillRect(gx - 2, gy - arcHeight - 2, 4, 4);
    ctx.fillStyle = '#d94a38';
    ctx.fillRect(gx, gy - arcHeight - 4, 2, 2);
    ctx.restore();
  }

  private renderWall25D(ctx: CanvasRenderingContext2D, wall: WallProp, assets?: GameAssets, fadeFor?: { x: number; y: number }) {
    const wx = snapWorldPx(wall.x);
    const wy = snapWorldPx(wall.y);
    const ww = snapWorldPx(wall.width);
    const wh = snapWorldPx(wall.height);

    // North Horizon Open Kingdom Iron Railing Parapet — lets sky, moon & distant mountains breathe behind!
    if (wall.isParapet && this.delta) {
      // River chapters: bamboo fences along the map's borders instead of the iron railing / walls
      ctx.save();
      if (wh > ww) {
        const fx = wall.x < this.worldWidth / 2 ? wx + ww - 8 : wx + 4;
        ctx.fillStyle = '#3a2c18';
        ctx.fillRect(fx - 2, wy, 4, wh);
        ctx.fillStyle = '#b8a060';
        ctx.fillRect(fx, wy, 2, wh);
        for (let py = wy + 24; py < wy + wh; py += 24) {
          ctx.fillStyle = '#3a2c18';
          ctx.fillRect(fx - 4, py - 22, 8, 24);
          ctx.fillStyle = '#c8b070';
          ctx.fillRect(fx - 2, py - 22, 2, 20);
          ctx.fillStyle = '#6a5a30';
          ctx.fillRect(fx - 4, py - 10, 8, 2);
        }
        ctx.restore();
        return;
      }
      ctx.fillStyle = '#3a2c18';
      ctx.fillRect(wx, wy - 6, ww, 4);
      ctx.fillRect(wx, wy + 4, ww, 4);
      ctx.fillStyle = '#b8a060';
      ctx.fillRect(wx, wy - 6, ww, 2);
      ctx.fillRect(wx, wy + 4, ww, 2);
      for (let px = wx + 6; px < wx + ww - 4; px += 24) {
        const hgt = 20 + ((px >> 3) % 3) * 2;
        ctx.fillStyle = '#3a2c18';
        ctx.fillRect(px - 2, wy + 12 - hgt, 6, hgt);
        ctx.fillStyle = '#c8b070';
        ctx.fillRect(px, wy + 12 - hgt, 2, hgt - 2);
        ctx.fillStyle = '#6a5a30';
        ctx.fillRect(px - 2, wy + 2, 6, 2); // node
      }
      ctx.restore();
      return;
    }
    if (wall.isParapet) {
      ctx.save();
      // Stone curb strip along floor boundary
      ctx.fillStyle = '#141c2e';
      ctx.fillRect(wx, wy + 8, ww, 8);
      ctx.fillStyle = '#364459';
      ctx.fillRect(wx, wy + 8, ww, 2);
      // Thin iron rail bar + spaced vertical posts
      ctx.fillStyle = '#060812';
      ctx.fillRect(wx, wy - 8, ww, 4);
      ctx.fillStyle = '#566480';
      ctx.fillRect(wx, wy - 8, ww, 2);
      for (let px = wx + 8; px < wx + ww - 8; px += 32) {
        ctx.fillStyle = '#060812';
        ctx.fillRect(px - 2, wy - 12, 6, 22);
        ctx.fillStyle = '#566480';
        ctx.fillRect(px, wy - 10, 2, 18);
      }
      ctx.restore();
      return;
    }

    if (wall.isStiltHouse) {
      ctx.save();
      if (fadeFor && fadeFor.x > wx - 12 && fadeFor.x < wx + ww + 12 && fadeFor.y < wy + wh && fadeFor.y > wy + wh - 44) ctx.globalAlpha = 0.42;
      renderStiltHouse(ctx, wall, this.isNight);
      ctx.restore();
      return;
    }

    ctx.save();
    const facadeH = WALL_FACADE_H;
    // Foreground occlusion: see-through when the wall's raised body hides the player behind it.
    if (
      fadeFor &&
      fadeFor.x > wx - 12 &&
      fadeFor.x < wx + ww + 12 &&
      fadeFor.y < wy + wh &&
      fadeFor.y > wy - facadeH - 24
    ) {
      ctx.globalAlpha = 0.42;
    }

    ctx.fillStyle = 'rgba(6, 8, 18, 0.56)';
    ctx.fillRect(wx + 4, wy + wh, ww, 8);

    if (wall.isSubwayCar) {
      ctx.fillStyle = '#060812';
      ctx.fillRect(wx, wy - facadeH + 8, ww, wh + facadeH - 8);
      ctx.fillStyle = '#141c2e';
      ctx.fillRect(wx + 2, wy - facadeH + 10, ww - 4, wh - 2);
      ctx.fillStyle = '#364459';
      ctx.fillRect(wx + 2, wy + wh - facadeH + 2, ww - 4, facadeH - 4);
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(wx + 2, wy + wh - 16, ww - 4, 4);
      ctx.fillStyle = '#5fa8c9';
      ctx.fillRect(wx + 2, wy + wh - 10, ww - 4, 2);
      ctx.fillStyle = '#566480';
      for (let vx = wx + 22; vx < wx + ww - 26; vx += 44) {
        ctx.fillRect(vx, wy - facadeH + 14, 18, 8);
      }
      ctx.restore();
      return;
    }

    const roofY = wy - facadeH;
    ctx.fillStyle = this.currentMap === 'BIO_LAB' ? '#071414' : '#0c1021';
    ctx.fillRect(wx, roofY, ww, wh);
    ctx.fillStyle = this.currentMap === 'BIO_LAB' ? '#235c54' : '#364459';
    ctx.fillRect(wx, roofY, ww, 2);

    const wallTex = assets?.pixelWalls[this.currentMap];
    const faceY = wy + wh - facadeH;
    if (GameAssets.isReady(wallTex)) {
      for (let rx = 0; rx < ww; rx += 64) {
        const sliceW = Math.min(64, ww - rx);
        ctx.drawImage(wallTex, 0, 16, sliceW, 32, wx + rx, faceY, sliceW, facadeH);
      }
    } else {
      ctx.fillStyle = '#1e2b4a';
      ctx.fillRect(wx, faceY, ww, facadeH);
    }

    ctx.strokeStyle = '#060812';
    ctx.lineWidth = 2;
    ctx.strokeRect(wx, roofY, ww, wh + facadeH);
    ctx.restore();
  }

  private renderBarricade(ctx: CanvasRenderingContext2D, bar: BarricadeProp, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    const bx = snapWorldPx(bar.x);
    const by = snapWorldPx(bar.y);
    const bw = snapWorldPx(bar.width);
    const bh = snapWorldPx(bar.height);
    // Đỉnh sprite để đặt thanh HP + nhãn sửa: tường/nhà/kho/giếng vẽ cao hơn hộp va chạm
    const spriteTop = bar.house ? by - 92 : bar.shed ? by - 70 : bar.well ? by - 40 : bar.mud || bar.bamboo || bar.stone ? by - 32 : by;
    if (bar.isDestroyed) {
      // vết tích mờ để người chơi tìm được chỗ mà sửa lại
      ctx.save();
      ctx.fillStyle = 'rgba(115, 79, 44, 0.28)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(255, 184, 77, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
    } else if (bar.mud) {
      Village.renderMudWall(ctx, bar.x, bar.y, bar.width, bar.height, bar.health / bar.maxHealth);
    } else if (bar.bamboo) {
      Village.renderFence(ctx, bar.x, bar.y, bar.width, bar.height, bar.health / bar.maxHealth);
    } else if (bar.stone) {
      Village.renderStoneWall(ctx, bar.x, bar.y, bar.width, bar.height, bar.health / bar.maxHealth);
    } else if (bar.house) {
      Village.renderHouse(ctx, bar.x, bar.y, bar.width, bar.height, bar.health / bar.maxHealth);
    } else if (bar.shed) {
      Village.renderShed(ctx, bar.x, bar.y, bar.width, bar.height, bar.health / bar.maxHealth);
    } else if (bar.well) {
      Village.renderWell(ctx, bar.x + bar.width / 2, bar.y + bar.height, bar.health / bar.maxHealth);
    } else {
      ctx.save();
      const hpRatio = bar.health / bar.maxHealth;
      ctx.fillStyle = 'rgba(6, 8, 18, 0.5)';
      ctx.fillRect(bx + 2, by + bh, bw, 4);
      const pixBar = assets?.pixelProps.barricade;
      if (GameAssets.isReady(pixBar)) {
        // 48x14 native -> 48x14 world units (tile cleanly if bw > 48!, x2)
        ctx.drawImage(pixBar, bx + Math.round((bw - 48) * 0.5), by + Math.round((bh - 14) * 0.5), 48, 14);
      } else {
        ctx.fillStyle = hpRatio > 0.45 ? '#734f2c' : '#4f3826';
        ctx.fillRect(bx, by - 6, bw, bh + 6);
      }
      ctx.restore();
    }
    // Thanh HP + nhãn sửa cho mọi rào/tường bị hư (trước đây chỉ rào thường mới có)
    if (!bar.isDestroyed && bar.health < bar.maxHealth) {
      const hpRatio = bar.health / bar.maxHealth;
      ctx.save();
      ctx.fillStyle = '#060812';
      ctx.fillRect(bx, spriteTop - 8, bw, 4);
      ctx.fillStyle = hpRatio > 0.4 ? '#6ba644' : '#d94a38';
      ctx.fillRect(bx, spriteTop - 8, Math.round(bw * hpRatio * 0.5) * 2, 4);
      ctx.restore();
    }
    if (playerPos && (bar.isDestroyed || bar.health < bar.maxHealth)) {
      const cx = snapWorldPx(bx + bw / 2);
      const cy = snapWorldPx(by + bh / 2);
      if (MathUtils.distance(playerPos.x, playerPos.y, cx, cy) <= 95) {
        drawPixelText(ctx, `[E] SỬA ${bar.repairCost ?? 30}`, cx, spriteTop - 20, '#ffb84d', 2, 'center', true);
      }
    }
    // GĐ2 B9b: công trình vĩnh viễn còn đầy HP thì E tháo dỡ, lấy lại một nửa
    // chi phí — phần $ bằng đúng repairCost (50% giá xây), gỗ/đá hiện trong chữ nổi
    if (playerPos && bar.persistent && !bar.isDestroyed && bar.health >= bar.maxHealth) {
      const cx = snapWorldPx(bx + bw / 2);
      const cy = snapWorldPx(by + bh / 2);
      if (MathUtils.distance(playerPos.x, playerPos.y, cx, cy) <= 95) {
        drawPixelText(ctx, `[E] THÁO +${bar.repairCost ?? 0}`, cx, spriteTop - 20, '#e8b45a', 2, 'center', true);
      }
    }
  }

  private renderBarrel(ctx: CanvasRenderingContext2D, b: BarrelProp, assets?: GameAssets) {
    const isCryo = b.variant === 'CRYO';
    const bx = snapWorldPx(b.x);
    const by = snapWorldPx(b.y);
    if (b.isExploded) {
      ctx.save();
      ctx.fillStyle = isCryo ? 'rgba(95, 168, 201, 0.25)' : 'rgba(6, 8, 18, 0.65)';
      ctx.fillRect(bx - 16, by - 8, 32, 14);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = 'rgba(6, 8, 18, 0.56)';
    ctx.fillRect(-14, -2, 28, 6);

    const barrelImg = isCryo ? assets?.pixelProps.barrelCryo : assets?.pixelProps.barrelFuel;
    if (this.delta) {
      // River chapters: a rusted oil drum, or a dented old gas cylinder
      const r = (c: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      };
      if (isCryo) {
        r('#2c3a40', -10, -30, 20, 30);
        r('#4f6a72', -8, -30, 14, 30);
        r('#7d9aa0', -6, -28, 2, 24);
        r('#22302a', -10, -16, 20, 2);
        r('#3a2a20', -4, -36, 8, 6);
        r('#8a7a5a', -2, -38, 4, 2);
        r('#c8b48a', -6, -24, 6, 4); // faded label
      } else {
        r('#2a1e14', -14, -28, 28, 28);
        r('#5a3c22', -12, -28, 24, 28);
        r('#7a5030', -10, -28, 4, 28);
        r('#9a6a3c', -8, -26, 2, 20);
        r('#3a2616', -14, -20, 28, 2);
        r('#3a2616', -14, -8, 28, 2);
        r('#8a3a1e', 4, -18, 4, 8); // rust bloom
        r('#a8481e', 6, -16, 2, 4);
        r('#4a3220', -12, -30, 24, 4);
        r('#6e4c30', -10, -30, 18, 2);
        r('#1a120c', 2, -30, 4, 2); // bung
        r('#d8b050', -6, -16, 2, 6); // hand-painted mark
        r('#d8b050', -4, -16, 4, 2);
      }
    } else if (GameAssets.isReady(barrelImg)) {
      // 32x28 native -> 32x28 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(barrelImg, -16, -28, 32, 28);
    } else {
      ctx.fillStyle = isCryo ? '#1b7394' : '#992b2b';
      ctx.fillRect(-14, -26, 28, 26);
    }

    if (b.health < b.maxHealth) {
      ctx.fillStyle = '#060812';
      ctx.fillRect(-14, -34, 28, 4);
      ctx.fillStyle = isCryo ? '#5fa8c9' : '#d94a38';
      ctx.fillRect(-14, -34, Math.round(14 * (b.health / b.maxHealth)) * 2, 4);
    }
    ctx.restore();
  }

  private renderSubwayTrackWarning(ctx: CanvasRenderingContext2D) {
    const tr = this.subwayTrain;
    if (tr.warningTimer <= 0 && !tr.active) return;

    const flash = Math.sin(this.animTime * 22) > 0;
    const ty = snapWorldPx(tr.trainY - tr.trainHeight * 0.54);
    const th = snapWorldPx(tr.trainHeight * 1.08);
    ctx.save();
    ctx.fillStyle = tr.active
      ? 'rgba(217, 74, 56, 0.25)'
      : flash
        ? 'rgba(255, 184, 77, 0.24)'
        : 'rgba(217, 74, 56, 0.08)';
    ctx.fillRect(40, ty, this.worldWidth - 80, th);

    ctx.strokeStyle = flash ? '#d94a38' : '#ffb84d';
    ctx.lineWidth = 2;
    ctx.strokeRect(44, ty + 2, this.worldWidth - 88, th - 4);

    if (tr.warningTimer > 0) {
      drawPixelText(
        ctx,
        `EXPRESS TRAIN (${tr.warningTimer.toFixed(1)}S) CLEAR TRACK!`,
        snapWorldPx(this.worldWidth * 0.5),
        snapWorldPx(tr.trainY - 6),
        flash ? '#fff099' : '#d94a38',
        2,
        'center',
        true
      );
    }
    ctx.restore();
  }

  private renderSubwayTrain(ctx: CanvasRenderingContext2D) {
    const tr = this.subwayTrain;
    const x = snapWorldPx(tr.trainX);
    const y = snapWorldPx(tr.trainY - tr.trainHeight * 0.5);
    const w = snapWorldPx(tr.trainWidth);
    const h = snapWorldPx(tr.trainHeight);

    ctx.save();
    ctx.fillStyle = 'rgba(6, 8, 18, 0.65)';
    ctx.fillRect(x + 6, y + 8, w, h);

    const gap = 14;
    const carW = snapWorldPx((w - gap * 2) / 3);
    for (let c = 0; c < 3; c++) {
      const cx = x + c * (carW + gap);
      ctx.fillStyle = '#1e2b4a';
      ctx.fillRect(cx, y, carW, h);
      ctx.fillStyle = '#364459';
      ctx.fillRect(cx + 2, y + 2, carW - 4, Math.round(h * 0.45));
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(cx, y + 10, carW, 4);
      ctx.fillStyle = '#5fa8c9';
      ctx.fillRect(cx, y + h - 14, carW, 4);
      ctx.strokeStyle = '#728cb5';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, y, carW, h);
    }

    const frontX = tr.direction === 1 ? x + w : x;
    ctx.fillStyle = 'rgba(255, 240, 153, 0.32)';
    ctx.fillRect(tr.direction === 1 ? frontX : frontX - 240, snapWorldPx(tr.trainY - h * 0.45), 240, snapWorldPx(h * 0.9));
    ctx.restore();
  }

  private renderLaserGate(ctx: CanvasRenderingContext2D, g: LaserGate, playerPos?: { x: number; y: number }) {
    const active = g.activeTimer > 0;
    const ready = g.cooldown <= 0 && !active;
    const gx = snapWorldPx(g.x);
    const gy = snapWorldPx(g.y);
    const gw = snapWorldPx(g.width);
    const gh = snapWorldPx(g.height);
    const sx = snapWorldPx(g.switchX);
    const sy = snapWorldPx(g.switchY);

    ctx.save();
    ctx.fillStyle = '#1e2b4a';
    ctx.strokeStyle = active ? '#725699' : ready ? '#5fa8c9' : '#566480';
    ctx.lineWidth = 2;
    ctx.fillRect(gx - 8, gy - 4, 10, gh + 8);
    ctx.strokeRect(gx - 8, gy - 4, 10, gh + 8);
    ctx.fillRect(gx + gw - 2, gy - 4, 10, gh + 8);
    ctx.strokeRect(gx + gw - 2, gy - 4, 10, gh + 8);

    // Pixel switch console box
    ctx.fillStyle = '#0c1021';
    ctx.fillRect(sx - 10, sy - 10, 20, 20);
    ctx.strokeStyle = active ? '#725699' : ready ? '#6ba644' : '#566480';
    ctx.strokeRect(sx - 10, sy - 10, 20, 20);

    if (active) {
      const flicker = Math.sin(this.animTime * 35) > 0;
      ctx.fillStyle = flicker ? '#b8e36b' : '#725699';
      for (let i = 0; i < 3; i++) {
        const ly = snapWorldPx(gy + 2 + (i * (gh - 6)) / 2);
        ctx.fillRect(gx, ly, gw, 4);
      }
    }

    if (playerPos && MathUtils.distance(playerPos.x, playerPos.y, g.switchX, g.switchY) <= 90) {
      drawPixelText(
        ctx,
        active ? `LASER ON ${g.activeTimer.toFixed(1)}S` : ready ? '[E] LASER GATE' : `CD ${Math.ceil(g.cooldown)}S`,
        sx,
        sy - 26,
        ready ? '#d0e4f7' : '#728cb5',
        2,
        'center',
        true
      );
    }
    ctx.restore();
  }

  private renderCryoVat(ctx: CanvasRenderingContext2D, v: CryoStasisVat, assets?: GameAssets) {
    const vx = snapWorldPx(v.x);
    const vy = snapWorldPx(v.y);
    ctx.save();
    ctx.translate(vx, vy);
    if (v.isShattered) {
      ctx.fillStyle = 'rgba(95, 168, 201, 0.22)';
      ctx.fillRect(-18, -10, 36, 18);
      ctx.restore();
      return;
    }

    ctx.fillStyle = 'rgba(6, 8, 18, 0.55)';
    ctx.fillRect(-16, -2, 32, 6);

    const pixVat = assets?.pixelProps.cryoVat;
    if (GameAssets.isReady(pixVat)) {
      // 36x28 native -> 36x28 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(pixVat, -18, -28, 36, 28);
    } else {
      ctx.fillStyle = '#1b7394';
      ctx.fillRect(-16, -26, 32, 26);
    }

    if (v.health < v.maxHealth) {
      ctx.fillStyle = '#060812';
      ctx.fillRect(-16, -34, 32, 4);
      ctx.fillStyle = '#5fa8c9';
      ctx.fillRect(-16, -34, Math.round(16 * (v.health / v.maxHealth)) * 2, 4);
    }
    ctx.restore();
  }

  private renderCarWreck(ctx: CanvasRenderingContext2D, c: CarWreck, playerPos?: { x: number; y: number }, assets?: GameAssets) {
    const cx = snapWorldPx(c.x);
    const cy = snapWorldPx(c.y);
    const cw = snapWorldPx(c.width);
    const ch = snapWorldPx(c.height);
    ctx.save();
    ctx.fillStyle = 'rgba(6, 8, 18, 0.6)';
    ctx.fillRect(cx + 4, cy + ch - 4, cw, 6);

    const pixCar = assets?.pixelProps.carWreck;
    if (GameAssets.isReady(pixCar) && !c.exploded) {
      // 64x22 native -> 64x22 world units (1 texel = 1 world unit, x2)
      ctx.drawImage(pixCar, cx + Math.round((cw - 64) * 0.5), cy + ch - 22, 64, 22);
    } else {
      ctx.fillStyle = c.exploded ? '#141c2e' : '#364459';
      ctx.fillRect(cx, cy - 4, cw, ch + 4);
      ctx.strokeStyle = '#060812';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy - 4, cw, ch + 4);
    }

    if (c.triggered && !c.exploded) {
      const flash = Math.sin(c.pulseTimer) > 0;
      ctx.fillStyle = flash ? '#fff099' : '#d94a38';
      ctx.fillRect(cx + cw - 8, cy + 4, 6, 6);
      ctx.fillRect(cx + cw - 8, cy + ch - 10, 6, 6);

      drawPixelText(ctx, `ALARM ${c.alarmTimer.toFixed(1)}S`, snapWorldPx(cx + cw * 0.5), cy - 18, '#fff099', 2, 'center', true);
    } else if (!c.exploded && playerPos && MathUtils.distance(playerPos.x, playerPos.y, c.x + c.width * 0.5, c.y + c.height * 0.5) <= 105) {
      drawPixelText(ctx, '[E] CAR ALARM', snapWorldPx(cx + cw * 0.5), cy - 22, '#ffb84d', 2, 'center', true);
    }
    ctx.restore();
  }

  private renderBlastDoor(ctx: CanvasRenderingContext2D, d: BlastDoor, playerPos?: { x: number; y: number }) {
    const closed = d.closedTimer > 0;
    const ready = d.cooldown <= 0 && !closed;
    const dx = snapWorldPx(d.x);
    const dy = snapWorldPx(d.y);
    const dw = snapWorldPx(d.width);
    const dh = snapWorldPx(d.height);
    const sx = snapWorldPx(d.switchX);
    const sy = snapWorldPx(d.switchY);

    ctx.save();
    if (closed) {
      ctx.fillStyle = '#364459';
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#ffb84d';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
    } else {
      ctx.strokeStyle = 'rgba(95, 168, 201, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, dy, dw, dh);
    }

    ctx.fillStyle = '#0c1021';
    ctx.fillRect(sx - 10, sy - 10, 20, 20);
    ctx.strokeStyle = closed ? '#ffb84d' : ready ? '#5fa8c9' : '#566480';
    ctx.strokeRect(sx - 10, sy - 10, 20, 20);

    if (playerPos && MathUtils.distance(playerPos.x, playerPos.y, d.switchX, d.switchY) <= 90) {
      drawPixelText(
        ctx,
        closed ? `SEALED ${d.closedTimer.toFixed(1)}S` : ready ? '[E] BLAST DOOR' : `CD ${Math.ceil(d.cooldown)}S`,
        sx,
        sy - 26,
        ready ? '#5fa8c9' : '#728cb5',
        2,
        'center',
        true
      );
    }
    ctx.restore();
  }
}
