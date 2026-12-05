import Phaser from 'phaser';
import type { GameMap, MapBuilding } from '../mapData';
import { SURVIVAL, barFrac, clockLabel, clockParts, darknessAt, isNight } from '../survival';
import {
  BARE_HANDS,
  CONTAINER_NAME,
  Inventory,
  isBroken,
  itemDef,
  makeItem,
  rollLoot,
  wearPerHit,
  type ContainerType,
  type ItemInstance,
} from '../items';
import {
  computeDoor,
  distToBoundary,
  generateInterior,
  isFurnitureBlocked,
  isInteriorWallBlocked,
  pointInDoorPassage,
  type DoorInfo,
  type Furniture,
  type Interior,
} from '../interior';
import {
  distToSegment,
  mulberry32,
  pointInPoly,
  polyBBox,
  polyCentroid,
  screenToWorld,
  worldToScreen,
} from '../iso';
import {
  canHear,
  canSee,
  canSmell,
  densityAt,
  driftTowards,
  buildDensityGrid,
  DENSITY_CELL,
  inSightCone,
  nextHordeTarget,
  pickHordeCenters,
  pickRespawnPoint,
  respawnBatch,
  rollZombieType,
  segmentBlockedByPolys,
  segmentBlockedByWalls,
  sightRangeOf,
  spawnAcceptProb,
  hordeCenterCandidates,
  NOISE_RADIUS,
  POP,
  ZOMBIE_TYPES,
  type HordeCandidate,
  type NoiseKind,
  type ZombieType,
} from '../zombies';

// --- palette (muted pixel-art, Zomboid-ish) -------------------------------
const C = {
  grass: 0x6a8f4f,
  grassDark: 0x5d8347,
  grassLight: 0x74945a,
  water: 0x2f6a8a,
  waterEdge: 0x3a7a9e,
  road: 0x3a3a3e,
  roadSmall: 0x44443e,
  footway: 0x8a8578,
  centreLine: 0xc8b860,
  roofHouse: 0xa85a40,
  roofApart: 0x6a6a72,
  roofCom: 0x4a6a8a,
  roofSchool: 0x8a4a4a,
  roofInd: 0x5a5a5a,
  wallHouseE: 0xd8c8a8,
  wallHouseS: 0xb09a7e,
  wallApartE: 0xc8b8a0,
  wallApartS: 0xa08a76,
  wallComE: 0xd0d0c8,
  wallComS: 0xa8a8a0,
  wallSchoolE: 0xd8c8b0,
  wallSchoolS: 0xb09a82,
  wallIndE: 0xb0b0a8,
  wallIndS: 0x888880,
  roofEdge: 0x000000,
  shadow: 0x000000,
};

const ROOF: Record<string, number> = {
  house: C.roofHouse,
  apartments: C.roofApart,
  commercial: C.roofCom,
  school: C.roofSchool,
  industrial: C.roofInd,
};
const WALL_E: Record<string, number> = {
  house: C.wallHouseE,
  apartments: C.wallApartE,
  commercial: C.wallComE,
  school: C.wallSchoolE,
  industrial: C.wallIndE,
};
const WALL_S: Record<string, number> = {
  house: C.wallHouseS,
  apartments: C.wallApartS,
  commercial: C.wallComS,
  school: C.wallSchoolS,
  industrial: C.wallIndS,
};

const CELL = 100; // spatial grid cell, meters
const PLAYER_SPEED = SURVIVAL.walkSpeed; // m/s (brisk walk; real 1.4 m/s is too slow to play)

// GĐ1 — zombie shambler (code-drawn pixel zombie, greenish skin, arms out)
// GĐ3 — three types (shambler / runner / crawler), hordes, senses with
// line-of-sight, investigate state (noise / last-seen).
interface Zombie {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  type: ZombieType;
  walk: number; // wander speed (type walk * ±10% variance)
  chase: number; // chase speed (type chase * ±10% variance)
  horde: number; // horde index, -1 = scattered (no horde)
  state: 'wander' | 'chase' | 'investigate' | 'dying';
  targetX: number;
  targetY: number;
  retarget: number; // s until a new wander target
  attackCd: number; // s until it can bite again
  stuck: number; // s accumulated while barely moving (blocked by a wall)
  stuckX: number; // position at the last anti-stuck window check
  stuckY: number;
  stuckT: number; // s since the last anti-stuck window check
  phase: number; // walk-cycle phase (shamble sway)
  shirt: number; // tattered shirt colour
  pants: number;
  seed: number;
  deathT: number; // s since death (corpse fade)
  // GĐ3: senses
  faceX: number; // facing unit vector (sight cone)
  faceY: number;
  losT: number; // s until the cached LOS result is re-tested
  los: boolean; // cached: is the sight line to the player blocked?
  lastSeenX: number; // where the player was last seen/heard/smelled
  lastSeenY: number;
  loseT: number; // s the player has been unperceived while chasing
  invX: number; // investigate target (noise / last seen)
  invY: number;
  invT: number; // s spent looking around at the investigate target
}

// GĐ3: a horde — a group of zombies anchored to a busy place, slowly
// migrating across the map (Zomboid: hordes wander between areas).
interface Horde {
  cx: number; // current centre (drifts toward the target)
  cy: number;
  tx: number; // migration target
  ty: number;
  retarget: number; // s until a new migration target is picked
  radius: number; // wander radius around the centre
}

// GĐ3: a noise event — zombies that hear it investigate the location.
interface NoiseEvent {
  x: number;
  y: number;
  radius: number;
  t: number; // s left before the event expires
}

interface Pickup {
  x: number;
  y: number;
  kind: 'food' | 'water';
  taken: boolean;
}

// GĐ2: an item dropped on the ground (X = drop, or a road pickup not taken)
interface GroundItem {
  x: number;
  y: number;
  item: ItemInstance;
}

type InteractKind = 'door' | 'container' | 'ground';

interface Interactable {
  kind: InteractKind;
  label: string;
  dist: number;
  // door
  building?: number;
  // container (furniture index inside the building's interior)
  furn?: number;
  // ground item
  ground?: GroundItem;
}

interface OpenContainer {
  building: number;
  furn: number;
}

interface SegRef {
  road: number;
  seg: number;
}

export class MapScene extends Phaser.Scene {
  private map!: GameMap;
  private gfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private statsGfx!: Phaser.GameObjects.Graphics;
  private statsLabels: Phaser.GameObjects.Text[] = [];
  private statsValues: Phaser.GameObjects.Text[] = [];
  private statsInfo!: Phaser.GameObjects.Text;
  private noticeText!: Phaser.GameObjects.Text;
  private nightRect!: Phaser.GameObjects.Rectangle;
  private flashRect!: Phaser.GameObjects.Rectangle;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private player = { x: 0, y: 0, moving: false, running: false, walkPhase: 0, facing: 1 };
  // attack facing in world coords (unit vector); updated from movement
  private faceDir = { x: 1, y: 0 };
  private zoom = 0.55; // default: city-readable (1m ~ 9px); wheel to zoom
  // --- GĐ1: survival stats / clock / combat ---
  private health: number = SURVIVAL.maxHealth;
  private hunger: number = SURVIVAL.maxHunger;
  private thirst: number = SURVIVAL.maxThirst;
  private fatigue: number = SURVIVAL.maxFatigue;
  private clockMin: number = SURVIVAL.startMinutes; // Day 1, 09:00
  private zombies: Zombie[] = [];
  private pickups: Pickup[] = [];
  private kills = 0;
  private attackCd = 0;
  private swingT = 0; // s left of the slash-arc effect
  private flashA = 0; // red damage-flash alpha (decays)
  private gameOver = false;
  // --- GĐ3: hordes / noise / population ---
  private hordes: Horde[] = [];
  private noises: NoiseEvent[] = [];
  private density = new Map<string, number>();
  private hordeCandidates: HordeCandidate[] = [];
  private respawnT = 0; // s until the next respawn check
  private bleeding = false; // GĐ6 will set this (wounds extend smell range)
  // --- GĐ2: inventory / doors / interiors / loot ---
  private inventory = new Inventory();
  private equippedWeapon: ItemInstance | null = null; // null = bare hands
  private runSeed = 0;
  private interiors = new Map<number, Interior>();
  private doorCache = new Map<number, DoorInfo>();
  private doorOpen = new Map<number, boolean>();
  private containerLoot = new Map<string, ItemInstance[]>();
  private groundItems: GroundItem[] = [];
  private currentBuilding = -1; // building the player is standing inside (-1 = outside)
  private invOpen = false;
  private openContainer: OpenContainer | null = null;
  private selPanel: 'inv' | 'cont' = 'inv';
  private selIndex = 0;
  private scrollOffset = 0;
  private panel: Phaser.GameObjects.Container | null = null;
  private panelRect = { x: 0, y: 0, w: 0, h: 0 };
  private nearestInteract: Interactable | null = null;
  private notice = '';
  private noticeT = 0; // s left to show the notice
  private pointerDownAt = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownButton = false;
  // drag-to-pan: camera target in iso screen coords; freeCam = camera panned
  // away from the player (stays until the player moves with WASD/arrows)
  private camTarget = { x: 0, y: 0 };
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragCamStart = { x: 0, y: 0 };
  private freeCam = false;
  private hudTimer = 0;
  private streetName = '';
  private mapBBox = { minX: -800, minY: -850, maxX: 800, maxY: 850 };
  private grassPatches: { x: number; y: number; w: number; h: number; c: number }[] = [];

  private buildingGrid = new Map<string, number[]>();
  private roadGrid = new Map<string, SegRef[]>();

  constructor() {
    super('MapScene');
  }

  preload(): void {
    this.load.json('map', 'maps/hoang-cau.json'); // real OSM data, Ho Hoang Cau
  }

  create(): void {
    const data = this.cache.json.get('map') as GameMap | null;
    if (!data || !data.buildings) {
      this.add
        .text(20, 20, 'Khong tai duoc maps/hoang-cau.json', { fontSize: '20px', color: '#ff5555' })
        .setScrollFactor(0);
      return;
    }
    this.map = data;
    this.buildGrids();
    this.buildGrassPatches();
    this.spawnOnRoad();
    // GĐ1: fresh run state (scene.restart() re-runs create, so this resets)
    this.health = SURVIVAL.maxHealth;
    this.hunger = SURVIVAL.maxHunger;
    this.thirst = SURVIVAL.maxThirst;
    this.fatigue = SURVIVAL.maxFatigue;
    this.clockMin = SURVIVAL.startMinutes;
    this.zombies = [];
    this.pickups = [];
    this.kills = 0;
    this.attackCd = 0;
    this.swingT = 0;
    this.flashA = 0;
    this.gameOver = false;
    // GĐ2: fresh run state — new run seed (loot differs per run),
    // empty inventory except the starting katana, all doors closed,
    // no interiors generated yet, no panel open
    this.runSeed = (Date.now() % 2147483647) >>> 0;
    this.inventory = new Inventory();
    const katana = makeItem('katana');
    this.inventory.add(katana);
    this.equippedWeapon = katana;
    this.interiors = new Map();
    this.doorCache = new Map();
    this.doorOpen = new Map();
    this.containerLoot = new Map();
    this.groundItems = [];
    this.currentBuilding = -1;
    this.invOpen = false;
    this.openContainer = null;
    this.selPanel = 'inv';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.panel = null;
    this.nearestInteract = null;
    this.notice = '';
    this.noticeT = 0;
    // GĐ3: fresh horde / noise / population state
    this.hordes = [];
    this.noises = [];
    this.respawnT = POP.respawnInterval;
    this.bleeding = false;
    // area density + horde-centre candidates are pure functions of the
    // map: compute once per run (cheap, ~5k ops) for spawn weighting,
    // horde placement and migration targets
    this.density = buildDensityGrid(this.map);
    this.hordeCandidates = hordeCenterCandidates(this.map);
    this.spawnZombies();
    this.spawnPickups();

    this.gfx = this.add.graphics();
    const cam = this.cameras.main;
    cam.setZoom(this.zoom);
    cam.setBackgroundColor('#20241f');
    // snap the camera onto the player immediately (no startFollow lerp drift)
    const spawn = worldToScreen(this.player.x, this.player.y, 0);
    cam.centerOn(spawn.x, spawn.y);
    this.camTarget.x = spawn.x;
    this.camTarget.y = spawn.y;

    // drag-to-pan: grab the map and drag to look around (mouse + touch).
    // While dragging (or after, until the player moves) the camera stays
    // where it was dragged instead of snapping back to the player.
    // GĐ2: clicks on the inventory panel are NOT drags / attacks.
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.invOpen && this.pointerOnPanel(pointer.x, pointer.y)) return;
      if (!pointer.leftButtonDown() && !pointer.wasTouch) return;
      this.dragging = true;
      this.freeCam = true;
      this.dragStart.x = pointer.x;
      this.dragStart.y = pointer.y;
      this.dragCamStart.x = this.camTarget.x;
      this.dragCamStart.y = this.camTarget.y;
      // remember the press for click-vs-drag (a quick tap = katana attack)
      this.pointerDownAt = this.time.now;
      this.pointerDownX = pointer.x;
      this.pointerDownY = pointer.y;
      this.pointerDownButton = true;
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragging) return;
      const z = this.cameras.main.zoom;
      this.camTarget.x = this.dragCamStart.x - (pointer.x - this.dragStart.x) / z;
      this.camTarget.y = this.dragCamStart.y - (pointer.y - this.dragStart.y) / z;
    });
    const endDrag = (pointer: Phaser.Input.Pointer): void => {
      // quick tap without dragging = attack (mouse left-click or touch tap)
      // GĐ2: taps on the inventory panel never attack
      if (this.invOpen && this.pointerOnPanel(pointer.x, pointer.y)) {
        this.pointerDownButton = false;
        this.dragging = false;
        return;
      }
      if (this.pointerDownButton && this.time.now - this.pointerDownAt < 350) {
        const moved = Math.hypot(pointer.x - this.pointerDownX, pointer.y - this.pointerDownY);
        if (moved < 8) this.attack();
      }
      this.pointerDownButton = false;
      this.dragging = false;
    };
    this.input.on('pointerup', endDrag);
    this.input.on('pointerupoutside', endDrag);

    const kb = this.input.keyboard;
    if (kb) {
      this.keys = kb.addKeys(
        'W,A,S,D,UP,DOWN,LEFT,RIGHT,ZERO,SHIFT,J,ONE,TWO,E,I,TAB,ESC,U,Q,X,ENTER',
      ) as Record<string, Phaser.Input.Keyboard.Key>;
    }
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown[], _dx: number, dy: number) => {
      // GĐ2: wheel scrolls the inventory panel while it is open
      if (this.invOpen) {
        this.scrollOffset = Math.max(0, this.scrollOffset + (dy > 0 ? 1 : -1));
        this.buildPanel();
        return;
      }
      this.zoom = Phaser.Math.Clamp(this.zoom * (dy > 0 ? 0.9 : 1.11), 0.4, 2.5);
      cam.setZoom(this.zoom);
    });

    this.hud = this.add
      .text(10, 10, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 8, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(1000);
    // GĐ2: survival bars drawn as rectangles (GĐ1 used █/░ text, which
    // renders as boxes on some fonts). Bars live in statsGfx; labels and
    // numbers are small Text objects aligned to the bars.
    this.statsGfx = this.add.graphics().setScrollFactor(0).setDepth(1000);
    const statNames = ['Máu', 'Đói', 'Khát', 'Mệt'];
    this.statsLabels = [];
    this.statsValues = [];
    for (const name of statNames) {
      this.statsLabels.push(
        this.add
          .text(0, 0, name, { fontFamily: 'monospace', fontSize: '13px', color: '#ffffff' })
          .setScrollFactor(0)
          .setDepth(1001),
      );
      this.statsValues.push(
        this.add
          .text(0, 0, '', { fontFamily: 'monospace', fontSize: '13px', color: '#ffffff' })
          .setScrollFactor(0)
          .setDepth(1001),
      );
    }
    this.statsInfo = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ffffff',
        align: 'right',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(1001);
    // GĐ2: transient notice line (e.g. "Túi đã đầy", "Katana đã hỏng!")
    this.noticeText = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#ffd75e',
        backgroundColor: 'rgba(0,0,0,0.6)',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(1002)
      .setVisible(false);
    // GĐ1: night darkness overlay (screen-fixed, below the HUD)
    this.nightRect = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a20)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(500)
      .setAlpha(0);
    // GĐ1: red damage flash (screen-fixed, above the night overlay)
    this.flashRect = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0xcc0000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(600)
      .setAlpha(0);
    // resize listener lives on the global Scale Manager: remove it on
    // scene shutdown, or a restart would stack a stale listener per run
    const onResize = (size: Phaser.Structs.Size): void => {
      this.nightRect.setSize(size.width, size.height);
      this.flashRect.setSize(size.width, size.height);
      // GĐ2: re-centre the inventory panel on resize
      if (this.invOpen) this.buildPanel();
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
    this.updateHud();
  }

  // --- setup ---------------------------------------------------------------
  private gridKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  private buildGrids(): void {
    const put = <T>(grid: Map<string, T[]>, minX: number, minY: number, maxX: number, maxY: number, v: T) => {
      const x0 = Math.floor(minX / CELL);
      const x1 = Math.floor(maxX / CELL);
      const y0 = Math.floor(minY / CELL);
      const y1 = Math.floor(maxY / CELL);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const k = this.gridKey(cx, cy);
          const arr = grid.get(k);
          if (arr) arr.push(v);
          else grid.set(k, [v]);
        }
      }
    };
    let bMinX = Infinity;
    let bMinY = Infinity;
    let bMaxX = -Infinity;
    let bMaxY = -Infinity;
    this.map.buildings.forEach((b, i) => {
      const bb = polyBBox(b.poly);
      put(this.buildingGrid, bb.minX, bb.minY, bb.maxX, bb.maxY, i);
      bMinX = Math.min(bMinX, bb.minX);
      bMinY = Math.min(bMinY, bb.minY);
      bMaxX = Math.max(bMaxX, bb.maxX);
      bMaxY = Math.max(bMaxY, bb.maxY);
    });
    this.map.roads.forEach((r, ri) => {
      for (let s = 0; s < r.pts.length - 1; s++) {
        const [x1, y1] = r.pts[s];
        const [x2, y2] = r.pts[s + 1];
        put(this.roadGrid, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), {
          road: ri,
          seg: s,
        });
        bMinX = Math.min(bMinX, x1, x2);
        bMinY = Math.min(bMinY, y1, y2);
        bMaxX = Math.max(bMaxX, x1, x2);
        bMaxY = Math.max(bMaxY, y1, y2);
      }
    });
    this.mapBBox = { minX: bMinX - 60, minY: bMinY - 60, maxX: bMaxX + 60, maxY: bMaxY + 60 };
  }

  private buildGrassPatches(): void {
    const rnd = mulberry32(20261205);
    const { minX, minY, maxX, maxY } = this.mapBBox;
    for (let i = 0; i < 90; i++) {
      this.grassPatches.push({
        x: minX + rnd() * (maxX - minX),
        y: minY + rnd() * (maxY - minY),
        w: 12 + rnd() * 40,
        h: 8 + rnd() * 26,
        c: rnd() < 0.5 ? C.grassDark : C.grassLight,
      });
    }
  }

  private spawnOnRoad(): void {
    // spawn on the road point closest to the map centre (the lake is at 0,0)
    let best = { d: Infinity, x: 0, y: 0 };
    for (const r of this.map.roads) {
      for (const [x, y] of r.pts) {
        const d = x * x + y * y;
        if (d < best.d) best = { d, x, y };
      }
    }
    this.player.x = best.x;
    this.player.y = best.y;
  }

  // --- GĐ3: zombies — hordes + density-weighted spawns -----------------------
  /** One zombie of a rolled type, with ±10% speed/HP variance. */
  private makeZombie(
    x: number,
    y: number,
    horde: number,
    rng: () => number,
    night: boolean,
  ): Zombie {
    const type = rollZombieType(rng, night);
    const stats = ZOMBIE_TYPES[type];
    const variance = 0.9 + rng() * 0.2;
    const shirts = [0x5a5a4a, 0x6a4a3a, 0x4a5a6a, 0x7a6a5a, 0x3a4a3a];
    const pants = [0x2e2e38, 0x3a3230, 0x2a2a30];
    const a = rng() * Math.PI * 2;
    return {
      x,
      y,
      hp: stats.hp * variance,
      maxHp: stats.hp * variance,
      type,
      walk: stats.walkSpeed * variance,
      chase: stats.chaseSpeed * variance,
      horde,
      state: 'wander',
      targetX: x,
      targetY: y,
      retarget: rng() * 4,
      attackCd: 0,
      stuck: 0,
      stuckX: x,
      stuckY: y,
      stuckT: 0,
      phase: rng() * Math.PI * 2,
      shirt: shirts[Math.floor(rng() * shirts.length)],
      pants: pants[Math.floor(rng() * pants.length)],
      seed: rng() * 1000,
      deathT: 0,
      faceX: Math.cos(a),
      faceY: Math.sin(a),
      losT: 0,
      los: false,
      lastSeenX: x,
      lastSeenY: y,
      loseT: 0,
      invX: x,
      invY: y,
      invT: 0,
    };
  }

  /** A walkable point within `radius` of (cx, cy), or null after `tries`. */
  private pointNear(
    cx: number,
    cy: number,
    radius: number,
    rng: () => number,
    tries = 20,
  ): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2;
      const r = radius * (0.3 + rng() * 0.7);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (Math.hypot(x - this.player.x, y - this.player.y) < POP.spawnMinPlayerDist) continue;
      if (this.isBlocked(x, y)) continue;
      if (this.insideBuilding(x, y) >= 0) continue;
      return { x, y };
    }
    return null;
  }

  /** A road point (GĐ1 style), or null after `tries`. */
  private roadPoint(rng: () => number, tries = 40): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const r = this.map.roads[Math.floor(rng() * this.map.roads.length)];
      const seg = Math.floor(rng() * (r.pts.length - 1));
      const t = rng();
      const x = r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * t;
      const y = r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * t;
      if (Math.hypot(x - this.player.x, y - this.player.y) < POP.spawnMinPlayerDist) continue;
      if (this.isBlocked(x, y)) continue;
      if (this.insideBuilding(x, y) >= 0) continue;
      return { x, y };
    }
    return null;
  }

  private spawnZombies(): void {
    const rng = mulberry32((Date.now() % 2147483647) >>> 0);
    const night = false; // spawn is at 09:00, day one
    // --- hordes: clustered at busy places (shops, schools, restaurants)
    const centres = pickHordeCenters(this.map, rng);
    for (const c of centres) {
      const h: Horde = {
        cx: c.x,
        cy: c.y,
        tx: c.x,
        ty: c.y,
        retarget: POP.migrateMin + rng() * (POP.migrateMax - POP.migrateMin),
        radius: POP.hordeRadius,
      };
      const hi = this.hordes.length;
      this.hordes.push(h);
      const n = POP.hordeMin + Math.floor(rng() * (POP.hordeMax - POP.hordeMin + 1));
      for (let i = 0; i < n; i++) {
        const p = this.pointNear(c.x, c.y, POP.hordeRadius, rng) ?? this.roadPoint(rng);
        if (!p) continue; // map corner with nowhere walkable: skip, respawn fills in
        this.zombies.push(this.makeZombie(p.x, p.y, hi, rng, night));
      }
    }
    // --- scattered: density-weighted road points up to the initial count.
    // Busy areas accept readily; quiet streets still get some zombies
    // (accept floor 0.15) so no area is ever completely empty.
    let guard = 0;
    while (this.zombies.length < POP.initial && guard < POP.initial * 40) {
      guard++;
      const p = this.roadPoint(rng);
      if (!p) continue;
      const d = densityAt(this.density, DENSITY_CELL, p.x, p.y);
      if (rng() > spawnAcceptProb(d)) continue;
      this.zombies.push(this.makeZombie(p.x, p.y, -1, rng, night));
    }
  }

  private spawnPickups(): void {
    const rnd = mulberry32(((Date.now() % 2147483647) >>> 0) ^ 0x9e3779b9);
    const kinds: ('food' | 'water')[] = [];
    for (let i = 0; i < SURVIVAL.foodCount; i++) kinds.push('food');
    for (let i = 0; i < SURVIVAL.waterCount; i++) kinds.push('water');
    for (const kind of kinds) {
      let placed = false;
      for (let tries = 0; tries < 30 && !placed; tries++) {
        const r = this.map.roads[Math.floor(rnd() * this.map.roads.length)];
        const seg = Math.floor(rnd() * (r.pts.length - 1));
        const t = rnd();
        const bx = r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * t;
        const by = r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * t;
        // offset a few meters off the road centre (sidewalk / grass edge)
        const a = rnd() * Math.PI * 2;
        const off = 1.5 + rnd() * 3;
        const x = bx + Math.cos(a) * off;
        const y = by + Math.sin(a) * off;
        if (this.isBlocked(x, y)) continue;
        // GĐ2: keep road pickups outside buildings (they are walk-over items)
        if (this.insideBuilding(x, y) >= 0) continue;
        this.pickups.push({ x, y, kind, taken: false });
        placed = true;
      }
    }
  }

  // --- per-frame -------------------------------------------------------------
  update(_time: number, delta: number): void {
    if (!this.map || !this.keys) return;
    const dt = Math.min(delta / 1000, 0.05);
    if (!this.gameOver) {
      this.movePlayer(dt);
      this.handleUseKeys();
      this.tickClock(dt);
      this.tickStats(dt);
      this.updateZombies(dt);
      this.updatePickups();
      this.updateInteract();
      // GĐ2: walking away from an open container closes the loot panel
      if (this.openContainer) {
        const it = this.interiors.get(this.openContainer.building);
        const furn = it?.furniture[this.openContainer.furn];
        if (furn) {
          const d = Math.hypot(furn.x - this.player.x, furn.y - this.player.y);
          if (d > 3.5) this.closeInventory();
        } else {
          this.closeInventory();
        }
      }
      if (this.attackCd > 0) this.attackCd -= dt;
      if (this.swingT > 0) this.swingT -= dt;
    }
    if (this.noticeT > 0) {
      this.noticeT -= dt;
      if (this.noticeT <= 0) this.notice = '';
    }
    // moving with WASD/arrows snaps the camera back to the player
    if (this.player.moving) this.freeCam = false;
    if (!this.freeCam && !this.dragging) {
      const p = worldToScreen(this.player.x, this.player.y, 0);
      this.camTarget.x = p.x;
      this.camTarget.y = p.y;
    }
    this.clampCamTarget();
    // camera: centre on the target every frame via the official API
    // (manual scrollX/scrollY assignment did not move the render)
    this.cameras.main.centerOn(this.camTarget.x, this.camTarget.y);
    // GĐ1: night darkness + damage flash decay
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    this.nightRect.setAlpha(this.gameOver ? 0.6 : darknessAt(hour));
    if (this.flashA > 0) {
      this.flashA = Math.max(0, this.flashA - dt * 1.8);
      this.flashRect.setAlpha(this.flashA);
    }
    this.draw();
    this.hudTimer += delta;
    if (this.hudTimer > 150) {
      this.hudTimer = 0;
      this.updateHud();
    }
  }

  // GĐ2: 1 real second = 0.4 in-game minutes (Zomboid: 1 real hour = 1 day)
  private tickClock(dt: number): void {
    this.clockMin += dt * SURVIVAL.minPerRealSec;
  }

  private tickStats(dt: number): void {
    // drains are per GAME minute (so they last the same game-hours
    // whatever the day length is)
    const gmin = dt * SURVIVAL.minPerRealSec;
    this.hunger = Math.max(0, this.hunger - SURVIVAL.hungerDrainPerMin * gmin);
    this.thirst = Math.max(0, this.thirst - SURVIVAL.thirstDrainPerMin * gmin);
    if (this.player.moving) {
      this.fatigue = Math.max(0, this.fatigue - SURVIVAL.fatigueDrainPerMin * gmin);
      if (this.player.running) {
        this.fatigue = Math.max(0, this.fatigue - SURVIVAL.runFatigueDrainPerMin * gmin);
      }
    } else {
      // standing still rests: fatigue slowly comes back
      this.fatigue = Math.min(
        SURVIVAL.maxFatigue,
        this.fatigue + SURVIVAL.idleFatigueRegenPerMin * gmin,
      );
    }
    // starving / dehydrated: health drains (3 HP per game-hour per empty stat)
    let drain = 0;
    if (this.hunger <= 0) drain += SURVIVAL.starveHpPerHour;
    if (this.thirst <= 0) drain += SURVIVAL.starveHpPerHour;
    if (drain > 0) this.damagePlayer((drain / 60) * gmin, false);
  }

  // GĐ2: J = attack with the equipped weapon; 1/2 = quick eat/drink from
  // the inventory; E = interact (door / container / ground item);
  // I/Tab = inventory; Esc = close panel; U/Q/X/Enter = panel actions.
  // The game does NOT pause while the inventory is open (Zomboid-style:
  // zombies keep coming — opening your bag mid-fight is a real risk).
  private handleUseKeys(): void {
    if (this.keys.J.isDown) this.attack();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.quickUse('food');
    if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.quickUse('drink');
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) {
      if (this.invOpen) this.closeInventory();
      else this.interact();
    }
    if (
      Phaser.Input.Keyboard.JustDown(this.keys.I) ||
      Phaser.Input.Keyboard.JustDown(this.keys.TAB)
    ) {
      if (this.invOpen) this.closeInventory();
      else this.openInventory();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC) && this.invOpen) this.closeInventory();
    if (this.invOpen) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.U)) this.useSelected();
      if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) this.equipSelected();
      if (Phaser.Input.Keyboard.JustDown(this.keys.X)) this.dropSelected();
      if (Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) this.transferSelected();
    }
  }

  /** Eat the first food / drink the first water in the inventory. */
  private quickUse(kind: 'food' | 'drink'): void {
    const inst = this.inventory.firstOf(kind);
    if (!inst) {
      this.showNotice(kind === 'food' ? 'Không có đồ ăn trong túi' : 'Không có nước trong túi');
      return;
    }
    this.useItem(inst);
  }

  /** Apply an item's effect and remove it from the inventory. */
  private useItem(inst: ItemInstance): void {
    const def = itemDef(inst);
    if (def.kind === 'food' || def.kind === 'drink') {
      if (def.hunger) this.hunger = Math.min(SURVIVAL.maxHunger, this.hunger + def.hunger);
      if (def.thirst) this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + def.thirst);
      this.inventory.removeItem(inst);
      this.showNotice(`Đã ăn: ${def.name}`);
    } else if (def.kind === 'medical') {
      if (def.heal) this.health = Math.min(SURVIVAL.maxHealth, this.health + def.heal);
      this.inventory.removeItem(inst);
      this.showNotice(`Đã dùng: ${def.name} (+${def.heal} máu)`);
    } else {
      this.showNotice(`${def.name} không dùng trực tiếp được`);
      return;
    }
    if (this.invOpen) this.buildPanel();
  }

  private showNotice(text: string): void {
    this.notice = text;
    this.noticeT = 3;
  }

  // keep the camera centre inside the map (expanded by half the viewport)
  // so dragging cannot pan into the void outside the city
  private clampCamTarget(): void {
    const { minX, minY, maxX, maxY } = this.mapBBox;
    const corners = [
      worldToScreen(minX, minY, 0),
      worldToScreen(maxX, minY, 0),
      worldToScreen(minX, maxY, 0),
      worldToScreen(maxX, maxY, 0),
    ];
    const sx0 = Math.min(...corners.map((c) => c.x));
    const sx1 = Math.max(...corners.map((c) => c.x));
    const sy0 = Math.min(...corners.map((c) => c.y));
    const sy1 = Math.max(...corners.map((c) => c.y));
    const cam = this.cameras.main;
    const hw = this.scale.width / 2 / cam.zoom;
    const hh = this.scale.height / 2 / cam.zoom;
    this.camTarget.x = Phaser.Math.Clamp(this.camTarget.x, sx0 - hw, sx1 + hw);
    this.camTarget.y = Phaser.Math.Clamp(this.camTarget.y, sy0 - hh, sy1 + hh);
  }

  private movePlayer(dt: number): void {
    const k = this.keys;
    let dx = 0;
    let dy = 0;
    if (k.A.isDown || k.LEFT.isDown) dx -= 1;
    if (k.D.isDown || k.RIGHT.isDown) dx += 1;
    if (k.W.isDown || k.UP.isDown) dy -= 1;
    if (k.S.isDown || k.DOWN.isDown) dy += 1;
    if (k.ZERO.isDown) {
      this.zoom = 0.55;
      this.cameras.main.setZoom(0.55);
    }
    const len = Math.hypot(dx, dy);
    this.player.moving = len > 0;
    // GĐ1: Shift = run (6.5 m/s, louder); no fatigue left = slow (x0.6)
    // GĐ2: cannot run at >=90% load; heavy loads slow the walk (Zomboid)
    this.player.running =
      this.player.moving && k.SHIFT.isDown && this.fatigue > 0 && this.inventory.canRun();
    if (!this.player.moving) return;
    dx /= len;
    dy /= len;
    if (dx !== 0) this.player.facing = dx > 0 ? 1 : -1;
    this.faceDir.x = dx;
    this.faceDir.y = dy;
    this.player.walkPhase += dt * (this.player.running ? 15 : 11);
    let speed = this.player.running ? SURVIVAL.runSpeed : PLAYER_SPEED;
    if (this.fatigue <= 0) speed *= SURVIVAL.fatigueSlowMult;
    speed *= this.inventory.speedMult();
    const step = speed * dt;
    // axis-separated movement so the player slides along walls
    const nx = this.player.x + dx * step;
    if (!this.isBlocked(nx, this.player.y)) this.player.x = nx;
    const ny = this.player.y + dy * step;
    if (!this.isBlocked(this.player.x, ny)) this.player.y = ny;
    // clamp to map bounds
    this.player.x = Phaser.Math.Clamp(this.player.x, this.mapBBox.minX, this.mapBBox.maxX);
    this.player.y = Phaser.Math.Clamp(this.player.y, this.mapBBox.minY, this.mapBBox.maxY);
  }

  // --- GĐ1+GĐ2: combat -------------------------------------------------------
  /** Current weapon stats: equipped weapon, or bare hands if none / broken. */
  private weaponStats(): { damage: number; range: number; cooldown: number; knockback: number } {
    const w = this.equippedWeapon;
    if (w) {
      const def = itemDef(w);
      if (def.kind === 'weapon' && !isBroken(w)) {
        return {
          damage: def.damage ?? BARE_HANDS.damage,
          range: def.range ?? BARE_HANDS.range,
          cooldown: def.cooldown ?? BARE_HANDS.cooldown,
          knockback: def.knockback ?? BARE_HANDS.knockback,
        };
      }
    }
    return BARE_HANDS;
  }

  /** Swing the equipped weapon: 120-degree arc in front, durability wears. */
  private attack(): void {
    if (this.gameOver || this.attackCd > 0) return;
    const ws = this.weaponStats();
    this.attackCd = ws.cooldown;
    this.swingT = SURVIVAL.swingTime;
    // GĐ3: swinging a weapon makes noise (8m) — zombies nearby investigate
    this.emitNoise('swing', this.player.x, this.player.y);
    const fx = this.faceDir.x;
    const fy = this.faceDir.y;
    let hitSomething = false;
    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      const dx = z.x - this.player.x;
      const dy = z.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > ws.range) continue;
      const dot = d < 0.01 ? 1 : (dx * fx + dy * fy) / d;
      if (dot < SURVIVAL.attackArcCos) continue;
      z.hp -= ws.damage;
      hitSomething = true;
      // knockback away from the player (blocked by walls/water)
      const kx = dx / (d || 1);
      const ky = dy / (d || 1);
      const nx = z.x + kx * ws.knockback;
      if (!this.isBlocked(nx, z.y)) z.x = nx;
      const ny = z.y + ky * ws.knockback;
      if (!this.isBlocked(z.x, ny)) z.y = ny;
      if (z.hp <= 0) {
        z.state = 'dying';
        z.deathT = 0;
        this.kills++;
      }
    }
    // GĐ2: durability — a landed hit wears the weapon down; at 0 it breaks
    // mid-fight and the player drops to bare hands until they equip another.
    const w = this.equippedWeapon;
    if (w && hitSomething) {
      const def = itemDef(w);
      if (def.kind === 'weapon') {
        w.condition = Math.max(0, w.condition - wearPerHit(def));
        if (w.condition <= 0) {
          this.showNotice(`${def.name} đã hỏng!`);
          this.equippedWeapon = null;
          if (this.invOpen) this.buildPanel();
        }
      }
    }
  }

  private damagePlayer(amount: number, flash: boolean): void {
    if (this.gameOver) return;
    this.health -= amount;
    if (flash) {
      this.flashA = 0.35;
      this.cameras.main.shake(120, 0.01);
    }
    if (this.health <= 0) {
      this.health = 0;
      this.die();
    }
  }

  private die(): void {
    this.gameOver = true;
    this.closeInventory(); // GĐ2: the loot panel must not stay open over death
    const w = this.scale.width;
    const h = this.scale.height;
    const { day, hour, minute } = clockParts(this.clockMin);
    const panel = this.add
      .rectangle(0, 0, w, h, 0x0a0a0a, 0.78)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(2000);
    void panel;
    this.add
      .text(w / 2, h / 2 - 70, 'BẠN ĐÃ CHẾT', {
        fontFamily: 'monospace',
        fontSize: '42px',
        color: '#ff4444',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001);
    this.add
      .text(
        w / 2,
        h / 2,
        [
          `Sống sót: ${day} ngày — chết lúc ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
          `Zombie đã giết: ${this.kills}`,
          `Đói: ${Math.round(this.hunger)}   Khát: ${Math.round(this.thirst)}`,
        ].join('\n'),
        { fontFamily: 'monospace', fontSize: '18px', color: '#ffffff', align: 'center' },
      )
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001);
    const btn = this.add
      .text(w / 2, h / 2 + 90, '▶  Chơi lại  (R)', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#ffffff',
        backgroundColor: '#8a3a26',
        padding: { x: 18, y: 10 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(2001)
      .setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => this.scene.restart());
    // R also restarts
    this.input.keyboard?.once('keydown-R', () => this.scene.restart());
  }

  // --- GĐ3: zombie AI — senses (sight cone + LOS, hearing, smell),
  // noise investigation, hordes that migrate, respawn trickle --------------
  /** Emit a noise event (swing / door slam / gunshot): zombies in range
   * investigate the location. Kept short-lived (5s) and capped. */
  private emitNoise(kind: NoiseKind, x: number, y: number): void {
    this.noises.push({ x, y, radius: NOISE_RADIUS[kind], t: 5 });
    if (this.noises.length > 12) this.noises.shift();
  }

  /** Buildings whose bbox overlaps the segment's bbox (broad phase). */
  private buildingsNearSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): MapBuilding[] {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const out: MapBuilding[] = [];
    const seen = new Set<number>();
    const cx0 = Math.floor(minX / CELL);
    const cx1 = Math.floor(maxX / CELL);
    const cy0 = Math.floor(minY / CELL);
    const cy1 = Math.floor(maxY / CELL);
    for (let gx = cx0; gx <= cx1; gx++) {
      for (let gy = cy0; gy <= cy1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          if (seen.has(i)) continue;
          seen.add(i);
          const bb = polyBBox(this.map.buildings[i].poly);
          if (bb.maxX < minX || bb.minX > maxX || bb.maxY < minY || bb.minY > maxY) continue;
          out.push(this.map.buildings[i]);
        }
      }
    }
    return out;
  }

  /**
   * True if the sight line between two points is blocked by a building.
   * Both endpoints inside the SAME building see each other unless an
   * interior divider wall crosses the line (same-room visibility).
   */
  private losBlocked(x1: number, y1: number, x2: number, y2: number): boolean {
    const near = this.buildingsNearSegment(x1, y1, x2, y2);
    if (near.length === 0) return false;
    // both inside the same building: only interior walls can block
    const b1 = this.insideBuilding(x1, y1);
    const b2 = this.insideBuilding(x2, y2);
    if (b1 >= 0 && b1 === b2) {
      const it = this.interiors.get(b1);
      if (it && segmentBlockedByWalls(x1, y1, x2, y2, it.walls)) return true;
      return false;
    }
    return segmentBlockedByPolys(
      x1,
      y1,
      x2,
      y2,
      near.map((b) => b.poly),
    );
  }

  /** True if a world point is inside the camera's current view (+margin). */
  private isPlayerInView(x: number, y: number): boolean {
    const view = this.cameras.main.worldView;
    const s = worldToScreen(x, y, 0);
    const m = 20; // px margin: never spawn just off-screen either
    return s.x >= view.left - m && s.x <= view.right + m && s.y >= view.top - m && s.y <= view.bottom + m;
  }

  /** Respawn trickle: refill toward the population cap, never in view. */
  private respawnZombies(dt: number, night: boolean): void {
    this.respawnT -= dt;
    if (this.respawnT > 0) return;
    this.respawnT = POP.respawnInterval;
    const alive = this.zombies.filter((z) => z.state !== 'dying').length;
    const n = respawnBatch(alive, POP.cap);
    if (n === 0) return;
    const rng = Math.random;
    for (let i = 0; i < n; i++) {
      // candidates: rings around the horde centres (they migrate in from
      // the neighbourhood) + a few random road points as a fallback
      const cands: { x: number; y: number }[] = [];
      const shuffled = [...this.hordes].sort(() => rng() - 0.5);
      for (const h of shuffled.slice(0, 3)) {
        for (let t = 0; t < 4; t++) {
          const a = rng() * Math.PI * 2;
          const r = POP.hordeRadius + 5 + rng() * 25;
          const x = h.cx + Math.cos(a) * r;
          const y = h.cy + Math.sin(a) * r;
          if (!this.isBlocked(x, y) && this.insideBuilding(x, y) < 0) cands.push({ x, y });
        }
      }
      for (let t = 0; t < 4; t++) {
        const p = this.roadPoint(rng);
        if (p) cands.push(p);
      }
      const p = pickRespawnPoint(rng, cands, this.player.x, this.player.y, (x, y) =>
        this.isPlayerInView(x, y),
      );
      if (!p) continue; // player can see everything nearby: try next tick
      // the respawned zombie joins the nearest horde (or stays scattered)
      let hi = -1;
      let best = Infinity;
      this.hordes.forEach((h, idx) => {
        const d = Math.hypot(h.cx - p.x, h.cy - p.y);
        if (d < best) {
          best = d;
          hi = idx;
        }
      });
      if (best > 120) hi = -1;
      this.zombies.push(this.makeZombie(p.x, p.y, hi, rng, night));
    }
  }

  /** Switch a zombie to investigate a point (noise / last seen spot),
   * resetting all the timers that belong to the new target. */
  private startInvestigate(z: Zombie, x: number, y: number): void {
    z.state = 'investigate';
    z.invX = x;
    z.invY = y;
    z.invT = 0;
    z.loseT = 0;
    z.stuck = 0;
    z.stuckX = z.x;
    z.stuckY = z.y;
    z.stuckT = 0;
  }

  private updateZombies(dt: number): void {
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    const night = isNight(hour);
    const px = this.player.x;
    const py = this.player.y;

    // GĐ3: respawn trickle first (before iterating the array)
    this.respawnZombies(dt, night);

    // GĐ3: noise events expire
    for (const n of this.noises) n.t -= dt;
    this.noises = this.noises.filter((n) => n.t > 0);

    // GĐ3: horde migration — centres drift toward their target; on
    // arrival (or timer expiry) pick a new nearby busy target
    for (const h of this.hordes) {
      h.retarget -= dt;
      const arrived = Math.hypot(h.tx - h.cx, h.ty - h.cy) < 2;
      if (h.retarget <= 0 || arrived) {
        const t = nextHordeTarget(Math.random, h.cx, h.cy, this.hordeCandidates);
        // don't migrate into a wall or a lake: retry a few times, else stay
        let ok = false;
        for (let tries = 0; tries < 3 && !ok; tries++) {
          const cand =
            tries === 0
              ? t
              : nextHordeTarget(Math.random, h.cx, h.cy, this.hordeCandidates);
          if (!this.isBlocked(cand.x, cand.y) && this.insideBuilding(cand.x, cand.y) < 0) {
            h.tx = cand.x;
            h.ty = cand.y;
            ok = true;
          }
        }
        h.retarget = POP.migrateMin + Math.random() * (POP.migrateMax - POP.migrateMin);
      }
      const moved = driftTowards(h.cx, h.cy, h.tx, h.ty, POP.migrateSpeed, dt);
      h.cx = moved.x;
      h.cy = moved.y;
    }

    for (const z of this.zombies) {
      if (z.state === 'dying') {
        z.deathT += dt;
        continue;
      }
      if (z.attackCd > 0) z.attackCd -= dt;
      if (z.losT > 0) z.losT -= dt;
      const stats = ZOMBIE_TYPES[z.type];
      const dx = px - z.x;
      const dy = py - z.y;
      const d = Math.hypot(dx, dy);
      const sight = sightRangeOf(z.type, night);

      // --- senses: smell and hearing are NOT blocked by walls (Zomboid);
      // sight needs the cone AND a clear line (LOS cached 0.25s).
      let perceived = false;
      if (canSmell(z.type, d, this.bleeding)) {
        perceived = true;
      } else if (canHear(z.type, d, this.player.moving, this.player.running)) {
        perceived = true;
      } else if (d < sight) {
        const inCone = inSightCone(dx, dy, z.faceX, z.faceY, z.type);
        if (inCone || d < stats.rearSight) {
          if (z.losT <= 0) {
            z.los = this.losBlocked(z.x, z.y, px, py);
            z.losT = POP.losCacheTime;
          }
          if (canSee(z.type, night, d, inCone, z.los)) perceived = true;
        }
      }
      if (perceived) {
        z.lastSeenX = px;
        z.lastSeenY = py;
        z.loseT = 0;
        if (z.state !== 'chase') {
          z.state = 'chase';
          z.stuck = 0;
          z.stuckX = z.x;
          z.stuckY = z.y;
          z.stuckT = 0;
        }
      } else if (z.state === 'chase') {
        // lost the player: keep hunting the last seen spot for a while
        z.loseT += dt;
        if (z.loseT > POP.loseSightAfter) {
          this.startInvestigate(z, z.lastSeenX, z.lastSeenY);
        }
      } else if (z.state !== 'investigate') {
        // wandering zombie hears a noise: go look at it
        for (const n of this.noises) {
          if (Math.hypot(n.x - z.x, n.y - z.y) < n.radius) {
            this.startInvestigate(z, n.x, n.y);
            break;
          }
        }
      } else {
        // already investigating: a closer noise re-targets it
        for (const n of this.noises) {
          const nd = Math.hypot(n.x - z.x, n.y - z.y);
          const cur = Math.hypot(z.invX - z.x, z.invY - z.y);
          if (nd < n.radius && nd < cur) {
            this.startInvestigate(z, n.x, n.y);
            break;
          }
        }
      }

      // --- movement ---
      let mx = 0;
      let my = 0;
      let speed = 0;
      if (z.state === 'chase') {
        // attack when close enough (per-type damage / cooldown / range)
        if (d < stats.attackRange && z.attackCd <= 0) {
          z.attackCd = stats.attackCooldown;
          this.damagePlayer(stats.attackDamage, true);
        }
        speed = z.chase * (night ? SURVIVAL.zombieNightSpeedMult : 1);
        mx = dx / (d || 1);
        my = dy / (d || 1);
      } else if (z.state === 'investigate') {
        const ix = z.invX - z.x;
        const iy = z.invY - z.y;
        const id = Math.hypot(ix, iy);
        if (id > POP.investigateArrive) {
          // walk to the noise / last-seen spot
          speed = z.walk * (night ? SURVIVAL.zombieNightSpeedMult : 1);
          mx = ix / id;
          my = iy / id;
        } else {
          // arrived: stand and look around, then give up and wander
          z.invT += dt;
          const look = z.phase + z.invT * 0.8;
          z.faceX = Math.cos(look);
          z.faceY = Math.sin(look);
          if (z.invT > POP.investigateLook) {
            z.state = 'wander';
            z.retarget = 0;
          }
        }
      } else {
        // wander: horde members stay near their (migrating) centre,
        // scattered zombies drift to random nearby points (GĐ1)
        z.retarget -= dt;
        if (z.retarget <= 0) {
          const h = z.horde >= 0 ? this.hordes[z.horde] : null;
          if (h) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * h.radius;
            z.targetX = h.cx + Math.cos(a) * r;
            z.targetY = h.cy + Math.sin(a) * r;
          } else {
            const a = Math.random() * Math.PI * 2;
            const r = 8 + Math.random() * 20;
            z.targetX = z.x + Math.cos(a) * r;
            z.targetY = z.y + Math.sin(a) * r;
          }
          z.retarget = 3 + Math.random() * 4;
        }
        const tx = z.targetX - z.x;
        const ty = z.targetY - z.y;
        const td = Math.hypot(tx, ty);
        if (td > 1) {
          speed = z.walk * (night ? SURVIVAL.zombieNightSpeedMult : 1);
          mx = tx / td;
          my = ty / td;
        }
      }

      if (speed > 0) {
        z.phase += dt * (z.state === 'chase' ? 7 : 4);
        z.faceX = mx;
        z.faceY = my;
        const step = speed * dt;
        const nx = z.x + mx * step;
        if (!this.isBlocked(nx, z.y)) z.x = nx;
        const ny = z.y + my * step;
        if (!this.isBlocked(z.x, ny)) z.y = ny;
        z.x = Phaser.Math.Clamp(z.x, this.mapBBox.minX, this.mapBBox.maxX);
        z.y = Phaser.Math.Clamp(z.y, this.mapBBox.minY, this.mapBBox.maxY);
        // anti-stuck (chase + investigate): measure ACTUAL displacement
        // over 0.5s windows. A zombie outrun by the player still moves
        // (no false trigger); a zombie pressed against a wall does not.
        // (A crawler moves 0.45 m/s = 0.22m per window, so the 0.1m
        // threshold never trips on a slow-but-moving zombie.)
        // Chase -> investigate the last seen spot; investigate -> give
        // up and wander (the target is unreachable, e.g. inside a house).
        if (z.state === 'chase' || z.state === 'investigate') {
          z.stuckT += dt;
          if (z.stuckT >= 0.5) {
            const moved = Math.hypot(z.x - z.stuckX, z.y - z.stuckY);
            if (moved < 0.1) z.stuck += 0.5;
            else z.stuck = 0;
            z.stuckX = z.x;
            z.stuckY = z.y;
            z.stuckT = 0;
          }
          // never give up while in biting range (it is attacking, not stuck)
          if (z.stuck > 1.5 && z.state === 'chase' && d >= stats.attackRange) {
            this.startInvestigate(z, z.lastSeenX, z.lastSeenY);
          } else if (z.stuck > 6 && z.state === 'investigate') {
            z.state = 'wander';
            z.retarget = 0;
            z.stuck = 0;
          }
        }
      }
    }

    // separation: zombies shove each other apart so they don't stack
    const alive = this.zombies.filter((z) => z.state !== 'dying');
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < 1.0 && d > 0.001) {
          const push = (1.0 - d) * 0.5;
          const ux = dx / d;
          const uy = dy / d;
          if (!this.isBlocked(a.x - ux * push, a.y - uy * push)) {
            a.x -= ux * push;
            a.y -= uy * push;
          }
          if (!this.isBlocked(b.x + ux * push, b.y + uy * push)) {
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }
    // drop finished corpses
    this.zombies = this.zombies.filter(
      (z) => z.state !== 'dying' || z.deathT < SURVIVAL.zombieDeathFade,
    );
  }

  private updatePickups(): void {
    // GĐ2: road pickups go straight into the inventory (weight-checked);
    // if the bag is full the item stays on the ground.
    for (const p of this.pickups) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - this.player.x, p.y - this.player.y);
      if (d < SURVIVAL.pickupRadius) {
        const inst = makeItem(p.kind === 'food' ? 'canned_food' : 'water');
        if (this.inventory.add(inst)) {
          p.taken = true;
        } else if (this.noticeT <= 0) {
          this.showNotice('Túi đã đầy — không nhặt được');
        }
      }
    }
    // GĐ2: dropped items are picked up with E (see updateInteract);
    // nothing to do here for them.
  }

  // --- GĐ2: interaction (E) --------------------------------------------------
  /** Recompute the building the player is inside + the nearest E-target. */
  private updateInteract(): void {
    const bIdx = this.insideBuilding(this.player.x, this.player.y);
    if (bIdx !== this.currentBuilding) {
      this.currentBuilding = bIdx;
      if (bIdx >= 0) this.getInterior(bIdx); // generate on first entry
    }
    const px = this.player.x;
    const py = this.player.y;
    let best: Interactable | null = null;
    const consider = (c: Interactable): void => {
      if (!best || c.dist < best.dist) best = c;
    };
    // doors of nearby buildings (within 2.2m of the door)
    const cx = Math.floor(px / CELL);
    const cy = Math.floor(py / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          const door = this.getDoor(i);
          const d = Math.hypot(door.mid.x - px, door.mid.y - py);
          if (d < 2.2) {
            consider({
              kind: 'door',
              label: this.isDoorOpen(i) ? 'Đóng cửa' : 'Mở cửa',
              dist: d,
              building: i,
            });
          }
        }
      }
    }
    // containers in the building the player is inside (within 2m)
    if (this.currentBuilding >= 0) {
      const it = this.getInterior(this.currentBuilding);
      it.furniture.forEach((f, fi) => {
        if (!f.container) return;
        const d = Math.hypot(f.x - px, f.y - py);
        if (d < 2) {
          consider({
            kind: 'container',
            label: `Lục ${CONTAINER_NAME[f.container]}`,
            dist: d,
            building: this.currentBuilding,
            furn: fi,
          });
        }
      });
    }
    // dropped items on the ground (within 1.5m)
    for (const g of this.groundItems) {
      const d = Math.hypot(g.x - px, g.y - py);
      if (d < 1.5) {
        consider({ kind: 'ground', label: `Nhặt ${itemDef(g.item).name}`, dist: d, ground: g });
      }
    }
    this.nearestInteract = best;
  }

  /** Press E: door / container / ground item (nearest wins). */
  private interact(): void {
    const t = this.nearestInteract;
    if (!t) return;
    if (t.kind === 'door' && t.building !== undefined) {
      this.toggleDoor(t.building);
    } else if (t.kind === 'container' && t.building !== undefined && t.furn !== undefined) {
      this.openContainerAt(t.building, t.furn);
    } else if (t.kind === 'ground' && t.ground) {
      const g = t.ground;
      if (this.inventory.add(g.item)) {
        this.groundItems = this.groundItems.filter((x) => x !== g);
        this.showNotice(`Nhặt: ${itemDef(g.item).name}`);
      } else {
        this.showNotice('Túi đã đầy — không nhặt được');
      }
    }
  }

  private toggleDoor(bIdx: number): void {
    if (this.isDoorOpen(bIdx)) {
      // cannot shut a door on someone standing in the doorway
      // (player or zombie) — Zomboid doors need a clear swing
      if (!this.doorPassageClear(bIdx)) {
        this.showNotice('Cửa bị chặn!');
        return;
      }
      this.doorOpen.set(bIdx, false);
      // GĐ3: slamming a door shut is loud (15m)
      const door = this.getDoor(bIdx);
      this.emitNoise('door', door.mid.x, door.mid.y);
      this.showNotice('Đã đóng cửa');
    } else {
      this.doorOpen.set(bIdx, true);
      // GĐ3: opening a door (creak + thud) also carries (15m)
      const door = this.getDoor(bIdx);
      this.emitNoise('door', door.mid.x, door.mid.y);
      this.showNotice('Đã mở cửa');
    }
  }

  /** Loot for a container: rolled once per run (seeded), then kept. */
  private lootFor(bIdx: number, furnIdx: number): ItemInstance[] {
    const key = `${bIdx}:${furnIdx}`;
    let items = this.containerLoot.get(key);
    if (!items) {
      const it = this.getInterior(bIdx);
      const f = it.furniture[furnIdx];
      const type: ContainerType = f.container ?? 'desk';
      const seed = (this.runSeed ^ (bIdx * 7919) ^ (furnIdx * 104729)) >>> 0;
      items = rollLoot(type, mulberry32(seed));
      this.containerLoot.set(key, items);
    }
    return items;
  }

  private openContainerAt(bIdx: number, furnIdx: number): void {
    this.lootFor(bIdx, furnIdx); // roll now (first open)
    this.openContainer = { building: bIdx, furn: furnIdx };
    this.invOpen = true;
    this.selPanel = 'cont';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.buildPanel();
  }

  private openInventory(): void {
    this.openContainer = null;
    this.invOpen = true;
    this.selPanel = 'inv';
    this.selIndex = 0;
    this.scrollOffset = 0;
    this.buildPanel();
  }

  private closeInventory(): void {
    this.invOpen = false;
    this.openContainer = null;
    if (this.panel) {
      this.panel.destroy();
      this.panel = null;
    }
    this.panelRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  private pointerOnPanel(x: number, y: number): boolean {
    const r = this.panelRect;
    return r.w > 0 && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // --- GĐ2: inventory panel --------------------------------------------------
  private useSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (inst) this.useItem(inst);
  }

  private equipSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    const def = itemDef(inst);
    if (def.kind === 'weapon') {
      if (isBroken(inst)) {
        this.showNotice(`${def.name} đã hỏng, không dùng được`);
        return;
      }
      this.equippedWeapon = inst;
      this.showNotice(`Đã cầm: ${def.name}`);
    } else if (def.kind === 'backpack') {
      this.inventory.equipBackpack(inst);
      this.showNotice(`Đã đeo: ${def.name} (+${def.capacity} kg)`);
    } else {
      this.showNotice(`${def.name} không trang bị được`);
      return;
    }
    this.buildPanel();
  }

  private dropSelected(): void {
    if (this.selPanel !== 'inv') return;
    const inst = this.inventory.items[this.selIndex];
    if (!inst) return;
    if (this.equippedWeapon === inst) this.equippedWeapon = null;
    this.inventory.removeItem(inst);
    // drop at the player's feet, slightly towards the facing direction
    this.groundItems.push({
      x: this.player.x + this.faceDir.x * 0.8,
      y: this.player.y + this.faceDir.y * 0.8,
      item: inst,
    });
    this.showNotice(`Đã bỏ: ${itemDef(inst).name}`);
    this.selIndex = Math.max(0, Math.min(this.selIndex, this.inventory.items.length - 1));
    this.buildPanel();
  }

  /** Enter: move the selected item to the other panel (or use it). */
  private transferSelected(): void {
    if (this.selPanel === 'cont' && this.openContainer) {
      const items = this.lootFor(this.openContainer.building, this.openContainer.furn);
      const inst = items[this.selIndex];
      if (!inst) return;
      if (!this.inventory.add(inst)) {
        this.showNotice('Túi đã đầy — không lấy được');
        return;
      }
      items.splice(this.selIndex, 1);
      this.showNotice(`Đã lấy: ${itemDef(inst).name}`);
      this.selIndex = Math.max(0, Math.min(this.selIndex, items.length - 1));
      this.buildPanel();
    } else if (this.selPanel === 'inv' && this.openContainer) {
      const inst = this.inventory.items[this.selIndex];
      if (!inst) return;
      if (this.equippedWeapon === inst) this.equippedWeapon = null;
      this.inventory.removeItem(inst);
      this.lootFor(this.openContainer.building, this.openContainer.furn).push(inst);
      this.showNotice(`Đã cất: ${itemDef(inst).name}`);
      this.selIndex = Math.max(0, Math.min(this.selIndex, this.inventory.items.length - 1));
      this.buildPanel();
    } else if (this.selPanel === 'inv') {
      this.useSelected();
    }
  }

  private itemLabel(inst: ItemInstance): string {
    const def = itemDef(inst);
    let s = `${def.name}  ${def.weight.toFixed(1)}kg`;
    if (def.kind === 'weapon') {
      s += isBroken(inst) ? '  (Hỏng)' : `  (${Math.round(inst.condition)}%)`;
    }
    if (this.equippedWeapon === inst) s += '  [Đang dùng]';
    if (this.inventory.wornBackpack === inst) s += '  [Đang đeo]';
    return s;
  }

  /** (Re)build the whole inventory panel from current state. */
  private buildPanel(): void {
    if (this.panel) this.panel.destroy();
    const W = 620;
    const H = 440;
    const px = Math.round((this.scale.width - W) / 2);
    const py = Math.round((this.scale.height - H) / 2);
    this.panelRect = { x: px, y: py, w: W, h: H };
    const c = this.add.container(px, py).setScrollFactor(0).setDepth(1500);
    this.panel = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: 'monospace',
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    // background + frame
    c.add(this.add.rectangle(0, 0, W, H, 0x141414, 0.96).setOrigin(0, 0));
    c.add(this.add.rectangle(0, 0, W, H).setOrigin(0, 0).setStrokeStyle(2, 0x8a8a8a));
    // title + close
    const inv = this.inventory;
    c.add(
      mkText(16, 12, `Túi đồ — ${inv.weight.toFixed(1)}/${inv.capacity.toFixed(1)} kg`, {
        fontSize: '16px',
        color: '#ffd75e',
      }),
    );
    const closeBtn = mkText(W - 110, 12, 'Đóng [I]', { fontSize: '14px', backgroundColor: '#8a3a26' });
    closeBtn.setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.closeInventory());
    c.add(closeBtn);
    // columns
    const ROW_H = 22;
    const VISIBLE = 13;
    const rowsY = 66;
    const colW = 280;
    const leftX = 16;
    const rightX = 330;
    const drawRows = (
      x0: number,
      title: string,
      rows: string[],
      panel: 'inv' | 'cont',
    ): void => {
      c.add(mkText(x0, 40, title, { fontSize: '14px', color: '#9ac8e0' }));
      const start =
        this.selPanel === panel ? Math.max(0, Math.min(this.scrollOffset, Math.max(0, rows.length - VISIBLE))) : 0;
      const shown = rows.slice(start, start + VISIBLE);
      shown.forEach((row, i) => {
        const idx = start + i;
        const y = rowsY + i * ROW_H;
        if (this.selPanel === panel && idx === this.selIndex) {
          c.add(this.add.rectangle(x0 - 4, y - 2, colW + 8, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const t = mkText(x0, y, row, { fontSize: '13px' });
        t.setInteractive({ useHandCursor: true });
        t.on('pointerdown', () => {
          this.selPanel = panel;
          // clamp the selection to this column's rows
          const maxIdx = panel === 'inv' ? this.inventory.items.length - 1 : this.openContainer ? this.lootFor(this.openContainer.building, this.openContainer.furn).length - 1 : -1;
          this.selIndex = Math.max(0, Math.min(idx, Math.max(0, maxIdx)));
          this.buildPanel();
        });
        c.add(t);
      });
      if (rows.length === 0) {
        c.add(mkText(x0, rowsY, '(Trống)', { fontSize: '13px', color: '#888888' }));
      } else if (rows.length - start > VISIBLE) {
        c.add(
          mkText(x0, rowsY + VISIBLE * ROW_H, `... ${rows.length - start - VISIBLE} món nữa (lăn chuột)`, {
            fontSize: '12px',
            color: '#888888',
          }),
        );
      }
    };
    drawRows(leftX, 'Đồ mang theo', inv.items.map((it) => this.itemLabel(it)), 'inv');
    if (this.openContainer) {
      const it = this.getInterior(this.openContainer.building);
      const f = it.furniture[this.openContainer.furn];
      const items = this.lootFor(this.openContainer.building, this.openContainer.furn);
      drawRows(
        rightX,
        f.container ? CONTAINER_NAME[f.container] : 'Container',
        items.map((item) => this.itemLabel(item)),
        'cont',
      );
    } else {
      c.add(mkText(rightX, 40, 'Container', { fontSize: '14px', color: '#9ac8e0' }));
      c.add(mkText(rightX, rowsY, '(Mở bằng phím E khi đứng\ngần tủ / kệ trong nhà)', { fontSize: '13px', color: '#888888' }));
    }
    // action buttons for the selected inventory row
    const btnY = rowsY + VISIBLE * ROW_H + 8;
    const mkBtn = (x: number, label: string, cb: () => void): void => {
      const b = mkText(x, btnY, label, { fontSize: '13px', backgroundColor: '#4a6a8a' });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
    };
    if (this.selPanel === 'inv') {
      const inst = inv.items[this.selIndex];
      if (inst) {
        const def = itemDef(inst);
        let bx = leftX;
        if (def.kind === 'food' || def.kind === 'drink' || def.kind === 'medical') {
          mkBtn(bx, 'Dùng [U]', () => this.useSelected());
          bx += 92;
        }
        if (def.kind === 'weapon' || def.kind === 'backpack') {
          mkBtn(bx, 'Trang bị [Q]', () => this.equipSelected());
          bx += 116;
        }
        mkBtn(bx, 'Bỏ [X]', () => this.dropSelected());
        bx += 76;
        if (this.openContainer) mkBtn(bx, 'Cất [Enter]', () => this.transferSelected());
      }
    } else if (this.selPanel === 'cont' && this.openContainer) {
      mkBtn(leftX, 'Lấy [Enter]', () => this.transferSelected());
    }
    c.add(
      mkText(16, H - 26, 'Chuột: chọn  |  Lăn chuột: cuộn  |  U dùng, Q trang bị, X bỏ, Enter lấy/cất', {
        fontSize: '12px',
        color: '#aaaaaa',
      }),
    );
  }

  // --- GĐ2: doors / interiors / collision -----------------------------------
  /** Distance from a point to the nearest road segment (via the road grid). */
  private nearestRoadDist(x: number, y: number): number {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = Infinity;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.roadGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const s of list) {
          const r = this.map.roads[s.road];
          const [x1, y1] = r.pts[s.seg];
          const [x2, y2] = r.pts[s.seg + 1];
          best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2));
        }
      }
    }
    return best;
  }

  /** Cached door for a building (deterministic: front edge = nearest road). */
  private getDoor(bIdx: number): DoorInfo {
    let d = this.doorCache.get(bIdx);
    if (!d) {
      d = computeDoor(this.map.buildings[bIdx], (x, y) => this.nearestRoadDist(x, y));
      this.doorCache.set(bIdx, d);
    }
    return d;
  }

  private isDoorOpen(bIdx: number): boolean {
    return this.doorOpen.get(bIdx) ?? false;
  }

  /** Lazy interior generation (first time the player enters the building). */
  private getInterior(bIdx: number): Interior {
    let it = this.interiors.get(bIdx);
    if (!it) {
      // seed = building index: same layout every run (Zomboid's map is fixed)
      it = generateInterior(this.map.buildings[bIdx], 1000003 + bIdx * 7919, this.getDoor(bIdx));
      this.interiors.set(bIdx, it);
    }
    return it;
  }

  /** Is the point inside any building footprint (ignoring walls)? */
  private insideBuilding(x: number, y: number): number {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          if (pointInPoly(x, y, this.map.buildings[i].poly)) return i;
        }
      }
    }
    return -1;
  }

  /** True if nothing (player or zombie) is standing in the door passage. */
  private doorPassageClear(bIdx: number): boolean {
    const door = this.getDoor(bIdx);
    if (pointInDoorPassage(this.player.x, this.player.y, door)) return false;
    for (const z of this.zombies) {
      if (z.state !== 'dying' && pointInDoorPassage(z.x, z.y, door)) return false;
    }
    return true;
  }

  private isBlocked(x: number, y: number): boolean {
    // GĐ2: buildings are hollow shells — only their walls block, plus
    // interior walls/furniture of generated interiors. A door that is
    // open leaves a gap in the wall band (players AND zombies can pass).
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          const b = this.map.buildings[i];
          // quick reject: further than the wall band from the bbox
          const bb = polyBBox(b.poly);
          if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
          // wall band (one distance computation; the door passage is the
          // only gap, and only while the door is open)
          if (distToBoundary(x, y, b) < 0.25) {
            const door = this.getDoor(i);
            if (!(this.isDoorOpen(i) && pointInDoorPassage(x, y, door))) return true;
          }
          // interior walls + furniture (only for generated interiors)
          const it = this.interiors.get(i);
          if (it) {
            if (isInteriorWallBlocked(x, y, it.walls)) return true;
            if (isFurnitureBlocked(x, y, it.furniture)) return true;
          }
        }
      }
    }
    // water (few polygons: check all)
    for (const w of this.map.water) {
      if (pointInPoly(x, y, w.poly)) return true;
    }
    return false;
  }

  // --- rendering ---------------------------------------------------------------
  private draw(): void {
    const g = this.gfx;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const m = 80; // cull margin, px
    g.clear();

    // world bbox of the view (invert iso at the 4 corners)
    const c1 = screenToWorld(view.left - m, view.top - m);
    const c2 = screenToWorld(view.right + m, view.top - m);
    const c3 = screenToWorld(view.left - m, view.bottom + m);
    const c4 = screenToWorld(view.right + m, view.bottom + m);
    const wMinX = Math.min(c1.x, c2.x, c3.x, c4.x);
    const wMaxX = Math.max(c1.x, c2.x, c3.x, c4.x);
    const wMinY = Math.min(c1.y, c2.y, c3.y, c4.y);
    const wMaxY = Math.max(c1.y, c2.y, c3.y, c4.y);

    // ground: grass base over the whole map bbox
    this.fillWorldPoly(g, [
      [this.mapBBox.minX, this.mapBBox.minY],
      [this.mapBBox.maxX, this.mapBBox.minY],
      [this.mapBBox.maxX, this.mapBBox.maxY],
      [this.mapBBox.minX, this.mapBBox.maxY],
    ], C.grass, 0);

    // grass patches in view
    for (const p of this.grassPatches) {
      if (p.x < wMinX || p.x > wMaxX || p.y < wMinY || p.y > wMaxY) continue;
      this.fillWorldPoly(g, [
        [p.x, p.y],
        [p.x + p.w, p.y],
        [p.x + p.w, p.y + p.h],
        [p.x, p.y + p.h],
      ], p.c, 0);
    }

    // water
    for (const w of this.map.water) {
      const bb = polyBBox(w.poly);
      if (bb.maxX < wMinX || bb.minX > wMaxX || bb.maxY < wMinY || bb.minY > wMaxY) continue;
      this.fillWorldPoly(g, w.poly, C.water, 0);
      g.lineStyle(1, C.waterEdge, 0.8);
      this.strokeWorldPoly(g, w.poly, 0);
    }

    // roads (segments in view, via grid)
    const segs = new Set<string>();
    const x0 = Math.floor(wMinX / CELL);
    const x1 = Math.floor(wMaxX / CELL);
    const y0 = Math.floor(wMinY / CELL);
    const y1 = Math.floor(wMaxY / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const list = this.roadGrid.get(this.gridKey(cx, cy));
        if (!list) continue;
        for (const s of list) segs.add(`${s.road}:${s.seg}`);
      }
    }
    const roadColor = (t: string): number =>
      t === 'footway' || t === 'path' || t === 'steps' || t === 'cycleway'
        ? C.footway
        : t === 'service'
          ? C.roadSmall
          : C.road;
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = this.map.roads[ri];
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      this.fillRoadSegment(g, ax, ay, bx, by, r.w, roadColor(r.type));
    }
    // centre lines on major roads
    g.lineStyle(1, C.centreLine, 0.85);
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = this.map.roads[ri];
      if (r.type !== 'primary' && r.type !== 'secondary' && r.type !== 'tertiary') continue;
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      // dashed: draw only the middle 55% of each segment
      const mx1 = ax + (bx - ax) * 0.22;
      const my1 = ay + (by - ay) * 0.22;
      const mx2 = ax + (bx - ax) * 0.78;
      const my2 = ay + (by - ay) * 0.78;
      const s1 = worldToScreen(mx1, my1, 0);
      const s2 = worldToScreen(mx2, my2, 0);
      g.lineBetween(s1.x, s1.y, s2.x, s2.y);
    }

    // buildings + player + zombies + pickups, depth-sorted by (x + y).
    // A building in front of the player that covers the player's screen
    // position is drawn faded (Zomboid-style roof fade) so the player
    // is never hidden behind a wall/roof.
    // GĐ2: the building the player is inside is drawn WITHOUT its roof
    // (cut walls + floor + furniture visible), and its furniture joins
    // the depth-sorted draw list.
    const pScreen = worldToScreen(this.player.x, this.player.y, 0);
    const pDepth = this.player.x + this.player.y;
    const items: {
      depth: number;
      b?: MapBuilding;
      bi?: number;
      /** GĐ2: inside a building — 'floor' draws first, 'walls' last */
      part?: 'floor' | 'walls';
      z?: Zombie;
      p?: Pickup;
      f?: Furniture;
      gi?: GroundItem;
      alpha: number;
    }[] = [];
    const seen = new Set<number>();
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const list = this.buildingGrid.get(this.gridKey(cx, cy));
        if (!list) continue;
        for (const i of list) seen.add(i);
      }
    }
    for (const i of seen) {
      const b = this.map.buildings[i];
      const bb = polyBBox(b.poly);
      // quick screen-bbox cull: project the front-most base corner
      const front = worldToScreen(bb.maxX, bb.maxY, 0);
      const back = worldToScreen(bb.minX, bb.minY, b.h);
      if (
        front.x < view.left - m - 200 || back.x > view.right + m + 200 ||
        front.y < view.top - m - 200 || back.y > view.bottom + m + 200
      ) {
        continue;
      }
      let depth = -Infinity;
      for (const [x, y] of b.poly) depth = Math.max(depth, x + y);
      // does this building (in front of the player) cover the player?
      let alpha = 1;
      if (i === this.currentBuilding) {
        // GĐ2: inside this building — split it into TWO draw items:
        // the floor draws FIRST (smallest depth) so it never covers the
        // furniture/player, and the cut walls + door draw LAST (largest
        // depth) so they correctly occlude things behind them.
        let minD = Infinity;
        for (const [x, y] of b.poly) minD = Math.min(minD, x + y);
        items.push({ depth: minD, b, bi: i, alpha: 1, part: 'floor' });
        items.push({ depth, b, bi: i, alpha: 1, part: 'walls' });
        continue;
      }
      if (depth > pDepth) {
        let sMinX = Infinity;
        let sMinY = Infinity;
        let sMaxX = -Infinity;
        let sMaxY = -Infinity;
        for (const [x, y] of b.poly) {
          for (const z of [0, b.h]) {
            const s = worldToScreen(x, y, z);
            sMinX = Math.min(sMinX, s.x);
            sMinY = Math.min(sMinY, s.y);
            sMaxX = Math.max(sMaxX, s.x);
            sMaxY = Math.max(sMaxY, s.y);
          }
        }
        if (pScreen.x >= sMinX && pScreen.x <= sMaxX && pScreen.y >= sMinY - 30 && pScreen.y <= sMaxY) {
          alpha = 0.35;
        }
      }
      items.push({ depth, b, bi: i, alpha });
    }
    items.push({ depth: pDepth, alpha: 1 });
    // GĐ1: zombies + pickups in view (depth-sorted with the rest)
    for (const z of this.zombies) {
      if (z.x < wMinX - 5 || z.x > wMaxX + 5 || z.y < wMinY - 5 || z.y > wMaxY + 5) continue;
      const a =
        z.state === 'dying'
          ? Math.max(0, 1 - z.deathT / SURVIVAL.zombieDeathFade)
          : 1;
      items.push({ depth: z.x + z.y, z, alpha: a });
    }
    for (const p of this.pickups) {
      if (p.taken) continue;
      if (p.x < wMinX || p.x > wMaxX || p.y < wMinY || p.y > wMaxY) continue;
      items.push({ depth: p.x + p.y, p, alpha: 1 });
    }
    // GĐ2: furniture of the building the player is inside + dropped items
    if (this.currentBuilding >= 0) {
      const it = this.interiors.get(this.currentBuilding);
      if (it) {
        for (const f of it.furniture) {
          if (f.x < wMinX || f.x > wMaxX || f.y < wMinY || f.y > wMaxY) continue;
          items.push({ depth: f.x + f.y, f, alpha: 1 });
        }
      }
    }
    for (const gi of this.groundItems) {
      if (gi.x < wMinX || gi.x > wMaxX || gi.y < wMinY || gi.y > wMaxY) continue;
      items.push({ depth: gi.x + gi.y, gi, alpha: 1 });
    }
    items.sort((a, b2) => a.depth - b2.depth);
    for (const it of items) {
      if (it.b && it.part === 'floor') this.drawInteriorFloor(g, it.b, it.bi ?? -1);
      else if (it.b && it.part === 'walls') this.drawInteriorWalls(g, it.b, it.bi ?? -1, it.alpha);
      else if (it.b) this.drawBuilding(g, it.b, it.bi ?? -1, it.alpha);
      else if (it.z) this.drawZombie(g, it.z, it.alpha);
      else if (it.p) this.drawPickup(g, it.p);
      else if (it.f) this.drawFurniture(g, it.f);
      else if (it.gi) this.drawGroundItem(g, it.gi);
      else this.drawPlayer(g);
    }
    // GĐ1: katana slash arc, drawn on top while the swing lasts
    if (this.swingT > 0) this.drawSlash(g);
  }

  private fillWorldPoly(
    g: Phaser.GameObjects.Graphics,
    poly: [number, number][],
    color: number,
    z: number,
  ): void {
    g.fillStyle(color, 1);
    g.fillPoints(poly.map(([x, y]) => worldToScreen(x, y, z)), true);
  }

  private strokeWorldPoly(g: Phaser.GameObjects.Graphics, poly: [number, number][], z: number): void {
    const pts = poly.map(([x, y]) => worldToScreen(x, y, z));
    g.strokePoints(pts, true);
  }

  private fillRoadSegment(
    g: Phaser.GameObjects.Graphics,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    w: number,
    color: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const nx = (-dy / len) * (w / 2);
    const ny = (dx / len) * (w / 2);
    const p1 = worldToScreen(ax + nx, ay + ny, 0);
    const p2 = worldToScreen(bx + nx, by + ny, 0);
    const p3 = worldToScreen(bx - nx, by - ny, 0);
    const p4 = worldToScreen(ax - nx, ay - ny, 0);
    g.fillStyle(color, 1);
    g.fillPoints([p1, p2, p3, p4], true);
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number, alpha: number): void {
    const h = b.h;
    const c = polyCentroid(b.poly);
    // walls: for each edge, if its outward normal faces the viewer (+x/+y), draw the quad
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const mx = (x1 + x2) / 2 - c.x;
      const my = (y1 + y2) / 2 - c.y;
      const nLen = Math.hypot(mx, my);
      if (nLen < 0.01) continue;
      const nx = mx / nLen;
      const ny = my / nLen;
      if (nx + ny <= 0.05) continue; // faces away from the viewer
      const color = Math.abs(nx) >= Math.abs(ny) ? WALL_E[b.cat] ?? WALL_E.house : WALL_S[b.cat] ?? WALL_S.house;
      const a = worldToScreen(x1, y1, 0);
      const b2 = worldToScreen(x2, y2, 0);
      const c2 = worldToScreen(x2, y2, h);
      const d2 = worldToScreen(x1, y1, h);
      g.fillStyle(color, alpha);
      g.fillPoints([a, b2, c2, d2], true);
    }
    // roof (top face) + darker edge
    const roofColor = ROOF[b.cat] ?? ROOF.house;
    g.fillStyle(roofColor, alpha);
    g.fillPoints(b.poly.map(([x, y]) => worldToScreen(x, y, h)), true);
    g.lineStyle(1, C.roofEdge, 0.45 * alpha);
    this.strokeWorldPoly(g, b.poly, h);
    if (bIdx >= 0) this.drawDoor(g, bIdx);
  }

  /** GĐ2: interior floor (drawn FIRST, smallest depth) + room dividers. */
  private drawInteriorFloor(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number): void {
    this.fillWorldPoly(g, b.poly, 0xa89880, 0);
    const it = this.interiors.get(bIdx);
    if (it) {
      g.lineStyle(2, 0x4a3a2a, 0.9);
      for (const [x1, y1, x2, y2] of it.walls) {
        const s1 = worldToScreen(x1, y1, 0);
        const s2 = worldToScreen(x2, y2, 0);
        g.lineBetween(s1.x, s1.y, s2.x, s2.y);
      }
    }
  }

  /** GĐ2: interior cut walls (1.2m, Zomboid cutaway) + door (drawn LAST). */
  private drawInteriorWalls(g: Phaser.GameObjects.Graphics, b: MapBuilding, bIdx: number, alpha: number): void {
    const c = polyCentroid(b.poly);
    const wallH = 1.2;
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const mx = (x1 + x2) / 2 - c.x;
      const my = (y1 + y2) / 2 - c.y;
      const nLen = Math.hypot(mx, my);
      if (nLen < 0.01) continue;
      const nx = mx / nLen;
      const ny = my / nLen;
      if (nx + ny <= 0.05) continue; // faces away from the viewer
      const color = Math.abs(nx) >= Math.abs(ny) ? WALL_E[b.cat] ?? WALL_E.house : WALL_S[b.cat] ?? WALL_S.house;
      const a = worldToScreen(x1, y1, 0);
      const b2 = worldToScreen(x2, y2, 0);
      const c2 = worldToScreen(x2, y2, wallH);
      const d2 = worldToScreen(x1, y1, wallH);
      g.fillStyle(color, alpha);
      g.fillPoints([a, b2, c2, d2], true);
    }
    this.drawDoor(g, bIdx, 1.2);
  }

  /** Door on the front wall: brown panel; swung outward when open.
   * If the door's wall faces away from the viewer, draw a floor
   * threshold instead (a wall panel there would float on the roof). */
  private drawDoor(g: Phaser.GameObjects.Graphics, bIdx: number, doorH = 2.1): void {
    const door = this.getDoor(bIdx);
    const open = this.isDoorOpen(bIdx);
    if (door.nx + door.ny <= 0.05) {
      // far wall: threshold on the floor at the passage (always visible)
      const ax = door.mid.x - door.ux * 0.7 - door.nx * 0.6;
      const ay = door.mid.y - door.uy * 0.7 - door.ny * 0.6;
      const bx = door.mid.x + door.ux * 0.7 - door.nx * 0.6;
      const by = door.mid.y + door.uy * 0.7 - door.ny * 0.6;
      const cx = door.mid.x + door.ux * 0.7 + door.nx * 0.6;
      const cy = door.mid.y + door.uy * 0.7 + door.ny * 0.6;
      const dx = door.mid.x - door.ux * 0.7 + door.nx * 0.6;
      const dy = door.mid.y - door.uy * 0.7 + door.ny * 0.6;
      g.fillStyle(open ? 0x8a6a3a : 0x5a3a22, 1);
      g.fillPoints(
        [worldToScreen(ax, ay, 0), worldToScreen(bx, by, 0), worldToScreen(cx, cy, 0), worldToScreen(dx, dy, 0)],
        true,
      );
      return;
    }
    if (!open) {
      // closed: panel on the wall face (1.4m wide, 2.1m high)
      const ax = door.mid.x - door.ux * 0.7;
      const ay = door.mid.y - door.uy * 0.7;
      const bx = door.mid.x + door.ux * 0.7;
      const by = door.mid.y + door.uy * 0.7;
      const p1 = worldToScreen(ax, ay, 0);
      const p2 = worldToScreen(bx, by, 0);
      const p3 = worldToScreen(bx, by, doorH);
      const p4 = worldToScreen(ax, ay, doorH);
      g.fillStyle(0x5a3a22, 1);
      g.fillPoints([p1, p2, p3, p4], true);
      g.lineStyle(1, 0x2a1a0a, 0.8);
      g.strokePoints([p1, p2, p3, p4], true);
    } else {
      // open: panel swung outward from the hinge (perpendicular to the wall)
      const hx = door.mid.x - door.ux * 0.7;
      const hy = door.mid.y - door.uy * 0.7;
      const ex = hx + door.nx * 1.4;
      const ey = hy + door.ny * 1.4;
      const p1 = worldToScreen(hx, hy, 0);
      const p2 = worldToScreen(ex, ey, 0);
      const p3 = worldToScreen(ex, ey, doorH);
      const p4 = worldToScreen(hx, hy, doorH);
      g.fillStyle(0x6a4526, 1);
      g.fillPoints([p1, p2, p3, p4], true);
      g.lineStyle(1, 0x2a1a0a, 0.8);
      g.strokePoints([p1, p2, p3, p4], true);
    }
  }

  /** Small extruded box for a piece of furniture (top + 2 viewer-facing sides). */
  private drawBox(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    height: number,
    topColor: number,
    sideColor: number,
  ): void {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y0 = cy - h / 2;
    const y1 = cy + h / 2;
    // top face
    g.fillStyle(topColor, 1);
    g.fillPoints(
      [worldToScreen(x0, y0, height), worldToScreen(x1, y0, height), worldToScreen(x1, y1, height), worldToScreen(x0, y1, height)],
      true,
    );
    // +x face
    g.fillStyle(sideColor, 1);
    g.fillPoints(
      [worldToScreen(x1, y0, 0), worldToScreen(x1, y1, 0), worldToScreen(x1, y1, height), worldToScreen(x1, y0, height)],
      true,
    );
    // +y face
    g.fillStyle(sideColor, 0.85);
    g.fillPoints(
      [worldToScreen(x0, y1, 0), worldToScreen(x1, y1, 0), worldToScreen(x1, y1, height), worldToScreen(x0, y1, height)],
      true,
    );
  }

  private drawFurniture(g: Phaser.GameObjects.Graphics, f: Furniture): void {
    switch (f.kind) {
      case 'bed':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.5, 0xd8d0c0, 0x6a4a3a);
        break;
      case 'table':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.8, 0x8a6a4a, 0x5a3a2a);
        break;
      case 'fridge':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.8, 0xd8e0e8, 0x9ab0c0);
        break;
      case 'cupboard':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.6, 0x7a5a3a, 0x5a3a2a);
        break;
      case 'wardrobe':
        this.drawBox(g, f.x, f.y, f.w, f.h, 2.0, 0x5a3a2a, 0x3a2418);
        break;
      case 'shelf':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.6, 0x8a8a7a, 0x5a5a4a);
        break;
      case 'counter':
        this.drawBox(g, f.x, f.y, f.w, f.h, 1.0, 0xc0b090, 0x8a7a60);
        break;
      case 'desk':
        this.drawBox(g, f.x, f.y, f.w, f.h, 0.8, 0x9a7a5a, 0x6a4a3a);
        break;
    }
  }

  private drawGroundItem(g: Phaser.GameObjects.Graphics, gi: GroundItem): void {
    const def = itemDef(gi.item);
    const color =
      def.kind === 'food'
        ? 0x8a3a26
        : def.kind === 'drink'
          ? 0x2f6a8a
          : def.kind === 'weapon'
            ? 0xc0c0c0
            : def.kind === 'medical'
              ? 0xe0e0e0
              : def.kind === 'backpack'
                ? 0x4a6a3a
                : def.kind === 'clothing'
                  ? 0x7a6a8a
                  : 0xa89880;
    this.drawBox(g, gi.x, gi.y, 0.5, 0.4, 0.25, color, color);
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics): void {
    const p = worldToScreen(this.player.x, this.player.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const f = this.player.facing;
    const swing = this.player.moving ? Math.sin(this.player.walkPhase) * 2 : 0;
    const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 1 : 0;
    // shadow
    g.fillStyle(C.shadow, 0.25);
    g.fillEllipse(sx, sy - 1, 13, 4);
    // legs (alternate while walking)
    g.fillStyle(0x2e2e38, 1);
    g.fillRect(sx - 4 + swing * 0.5, sy - 9, 3, 8);
    g.fillRect(sx + 1 - swing * 0.5, sy - 9, 3, 8);
    // body
    g.fillStyle(0x3a3a44, 1);
    g.fillRect(sx - 5, sy - 19 - bob, 10, 11);
    // red sash
    g.fillStyle(0xc02828, 1);
    g.fillRect(sx - 5, sy - 12 - bob, 10, 2);
    // head (hood)
    g.fillStyle(0x2e2e38, 1);
    g.fillRect(sx - 5, sy - 28 - bob, 10, 9);
    // face
    g.fillStyle(0xe0a878, 1);
    g.fillRect(sx - 3 + f, sy - 25 - bob, 6, 4);
    // red headband + tail (trails behind)
    g.fillStyle(0xc02828, 1);
    g.fillRect(sx - 5, sy - 28 - bob, 10, 2);
    g.fillRect(sx - 5 - f * 3, sy - 27 - bob, 3, 2);
    // katana at the hip
    g.fillStyle(0x1a1a22, 1);
    g.fillRect(sx + f * 5, sy - 15 - bob, 2, 8);
  }

  // --- GĐ1: zombie / pickup / slash drawing ----------------------------------
  // GĐ3: three types, each with its own silhouette:
  // shambler — hunched, arms reaching out (GĐ1 look);
  // runner — leaning forward, arms pumping at its sides, wide stride;
  // crawler — flat on the ground, pulling itself forward with its arms.
  private drawZombie(g: Phaser.GameObjects.Graphics, z: Zombie, alpha: number): void {
    const p = worldToScreen(z.x, z.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y);
    const sway = Math.sin(z.phase) * 2;
    if (z.state === 'dying') {
      // fallen corpse: flat on the ground, fading out
      g.fillStyle(0x000000, 0.2 * alpha);
      g.fillEllipse(sx, sy - 1, 16, 5);
      g.fillStyle(z.shirt, alpha);
      g.fillRect(sx - 8, sy - 6, 16, 5);
      g.fillStyle(z.pants, alpha);
      g.fillRect(sx - 8, sy - 1, 16, 3);
      g.fillStyle(0x8ea592, alpha); // dead grey-green skin
      g.fillRect(sx + 8, sy - 5, 5, 4);
      return;
    }
    if (z.type === 'crawler') {
      this.drawCrawler(g, z, alpha, sx, sy, sway);
    } else if (z.type === 'runner') {
      this.drawRunner(g, z, alpha, sx, sy, sway);
    } else {
      this.drawShambler(g, z, alpha, sx, sy, sway);
    }
    // HP bar when hurt (all types)
    if (z.hp < z.maxHp) {
      const w = 14;
      const frac = Math.max(0, z.hp / z.maxHp);
      const barY = z.type === 'crawler' ? sy - 15 : sy - 33;
      g.fillStyle(0x1a1a1a, 0.8 * alpha);
      g.fillRect(sx - w / 2, barY, w, 3);
      g.fillStyle(0xcc2222, alpha);
      g.fillRect(sx - w / 2, barY, w * frac, 3);
    }
  }

  private drawShambler(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 13, 4);
    // legs (shamble: slow alternating shuffle)
    g.fillStyle(z.pants, alpha);
    g.fillRect(sx - 4 + sway * 0.4, sy - 9, 3, 8);
    g.fillRect(sx + 1 - sway * 0.4, sy - 9, 3, 8);
    // body: tattered shirt, hunched forward
    g.fillStyle(z.shirt, alpha);
    g.fillRect(sx - 5, sy - 19, 10, 11);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(sx - 5, sy - 12, 10, 1); // tear
    // arms stretched out in front (reaching for the player)
    const reach = z.state === 'chase' ? 5 : 3;
    g.fillStyle(0x8ea592, alpha); // sickly green-grey skin
    g.fillRect(sx - 8, sy - 17 + sway * 0.3, reach + 3, 3);
    g.fillRect(sx + 3, sy - 17 - sway * 0.3, reach + 3, 3);
    // head: pale green-grey, sunken dark eyes
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 5, sy - 28, 10, 9);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(sx - 4, sy - 25, 2, 2);
    g.fillRect(sx + 2, sy - 25, 2, 2);
    g.fillRect(sx - 3, sy - 21, 6, 1); // dark mouth
  }

  private drawRunner(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 14, 4);
    // legs: wide running stride (bigger swing than the shambler)
    g.fillStyle(z.pants, alpha);
    g.fillRect(sx - 5 + sway, sy - 9, 3, 8);
    g.fillRect(sx + 2 - sway, sy - 9, 3, 8);
    // body: leaning forward (drawn 2px toward the facing direction)
    const lean = Math.sign(z.faceX) || 1;
    g.fillStyle(z.shirt, alpha);
    g.fillRect(sx - 5 + lean, sy - 19, 10, 11);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(sx - 5 + lean, sy - 12, 10, 1); // tear
    // arms pumping at the sides (not reaching out — it is running)
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 8 + lean, sy - 18 + sway * 0.5, 3, 6);
    g.fillRect(sx + 5 + lean, sy - 18 - sway * 0.5, 3, 6);
    // head: pale green-grey, sunken dark eyes, mouth open
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(sx - 5 + lean, sy - 28, 10, 9);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(sx - 4 + lean, sy - 25, 2, 2);
    g.fillRect(sx + 2 + lean, sy - 25, 2, 2);
    g.fillRect(sx - 3 + lean, sy - 21, 6, 2); // open mouth
  }

  private drawCrawler(
    g: Phaser.GameObjects.Graphics,
    z: Zombie,
    alpha: number,
    sx: number,
    sy: number,
    sway: number,
  ): void {
    // low profile: ~10px tall, easy to miss in grass / at night.
    // Parts are defined in "forward" coords (head toward +x) and mirrored
    // around sx when the crawler moves the other way: the mirror of a
    // rect at forward offset o with width w is at (-o - w).
    const dir = z.faceX < 0 ? -1 : 1;
    const rx = (o: number, w: number): number => (dir === 1 ? sx + o : sx - o - w);
    // shadow
    g.fillStyle(C.shadow, 0.25 * alpha);
    g.fillEllipse(sx, sy - 1, 16, 4);
    // trailing legs (dragging behind, one bent)
    g.fillStyle(z.pants, alpha);
    g.fillRect(rx(-10, 8), sy - 4, 8, 3);
    g.fillRect(rx(-8, 7), sy - 1, 7, 3);
    // body flat on the ground, shirt torn
    g.fillStyle(z.shirt, alpha);
    g.fillRect(rx(-4, 12), sy - 6, 12, 5);
    g.fillStyle(0x2a2a2a, 0.6 * alpha);
    g.fillRect(rx(-2, 8), sy - 4, 8, 1); // tear
    // arms pulling forward (alternating with the crawl cycle)
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(rx(6, 6), sy - 7 + sway * 0.3, 6, 2);
    g.fillRect(rx(6, 6), sy - 4 - sway * 0.3, 6, 2);
    // head low at the front, eyes forward
    g.fillStyle(0x8ea592, alpha);
    g.fillRect(rx(10, 6), sy - 8, 6, 5);
    g.fillStyle(0x1a1a1a, alpha);
    g.fillRect(rx(14, 1), sy - 7, 1, 1);
    g.fillRect(rx(14, 1), sy - 5, 1, 1);
  }

  private drawPickup(g: Phaser.GameObjects.Graphics, p: Pickup): void {
    const s = worldToScreen(p.x, p.y, 0);
    const sx = Math.round(s.x);
    const sy = Math.round(s.y);
    g.fillStyle(C.shadow, 0.2);
    g.fillEllipse(sx, sy - 1, 8, 3);
    if (p.kind === 'food') {
      // canned food: brown-red can with a light lid
      g.fillStyle(0x8a3a26, 1);
      g.fillRect(sx - 3, sy - 6, 6, 5);
      g.fillStyle(0xd8c8a8, 1);
      g.fillRect(sx - 3, sy - 6, 6, 1);
    } else {
      // water bottle: blue body + white cap
      g.fillStyle(0x2f6a8a, 1);
      g.fillRect(sx - 2, sy - 7, 4, 6);
      g.fillStyle(0xe8e8e8, 1);
      g.fillRect(sx - 1, sy - 9, 2, 2);
    }
  }

  // white slash arc in front of the player, in the facing direction
  private drawSlash(g: Phaser.GameObjects.Graphics): void {
    const p = worldToScreen(this.player.x, this.player.y, 0);
    const sx = Math.round(p.x);
    const sy = Math.round(p.y) - 14;
    // facing (world) -> screen direction
    const d0 = worldToScreen(0, 0, 0);
    const d1 = worldToScreen(this.faceDir.x, this.faceDir.y, 0);
    const ang = Math.atan2(d1.y - d0.y, d1.x - d0.x);
    const a = Math.max(0.15, this.swingT / SURVIVAL.swingTime);
    g.lineStyle(3, 0xffffff, 0.9 * a);
    g.beginPath();
    g.arc(sx, sy, 22, ang - 1.1, ang + 1.1);
    g.strokePath();
    g.lineStyle(1, 0xd8e2f0, 0.7 * a);
    g.beginPath();
    g.arc(sx, sy, 16, ang - 0.9, ang + 0.9);
    g.strokePath();
  }

  // --- HUD ---------------------------------------------------------------
  private updateHud(): void {
    if (!this.hud || !this.map) return;
    const { lat, lon } = this.toLatLon(this.player.x, this.player.y);
    const fps = Math.round(this.game.loop.actualFps);
    this.streetName = this.findStreet();
    const lines = [
      `Ho Hoang Cau, Ha Noi  |  1:1 (1m = 1m)  |  FPS ${fps}`,
      `${clockLabel(this.clockMin)}`,
      `Vi tri: ${lat.toFixed(5)}, ${lon.toFixed(5)}  (x ${this.player.x.toFixed(0)}m, y ${this.player.y.toFixed(0)}m)`,
      `Duong: ${this.streetName || '—'}`,
      `Nha: ${this.map.meta.counts.buildings}  Duong: ${this.map.meta.counts.roads}  Ho: ${this.map.meta.counts.water}  POI: ${this.map.meta.counts.pois}`,
      `WASD: di chuyen  |  Shift: chay  |  J / click: chem  |  1: an  2: uong`,
      `E: mo cua / luc do / nhat do  |  I: tui do  |  Keo chuot: xem xung quanh`,
      `Lan chuot: zoom  |  0: reset zoom`,
    ];
    // GĐ2: prompt for the nearest interactable
    if (this.nearestInteract) lines.push(`> E: ${this.nearestInteract.label}`);
    if (this.currentBuilding >= 0) lines.push('Dang o trong nha');
    this.hud.setText(lines.join('\n'));
    // GĐ2: survival bars as drawn rectangles (top-right panel)
    const px = this.scale.width - 240;
    const py = 10;
    const barX = px + 56;
    const barW = 118;
    const stats: [string, number, number, number][] = [
      ['Máu', this.health, SURVIVAL.maxHealth, 0xe04a3a],
      ['Đói', this.hunger, SURVIVAL.maxHunger, 0xe08a2a],
      ['Khát', this.thirst, SURVIVAL.maxThirst, 0x3a8ad0],
      ['Mệt', this.fatigue, SURVIVAL.maxFatigue, 0x8a7ad0],
    ];
    const infoLines = 4;
    const g = this.statsGfx;
    g.clear();
    g.fillStyle(0x000000, 0.55);
    g.fillRect(px, py, 230, 12 + stats.length * 22 + infoLines * 19 + 8);
    stats.forEach(([_label, value, max, color], i) => {
      const y = py + 12 + i * 22;
      this.statsLabels[i].setPosition(px + 8, y);
      this.statsValues[i].setPosition(px + 180, y);
      this.statsValues[i].setText(String(Math.round(value)));
      g.fillStyle(0x222222, 0.9);
      g.fillRect(barX, y + 2, barW, 12);
      g.fillStyle(color, 1);
      g.fillRect(barX, y + 2, Math.round(barW * barFrac(value, max)), 12);
    });
    const foodN = this.inventory.countOf('food');
    const waterN = this.inventory.countOf('drink');
    const w = this.inventory.weight;
    const cap = this.inventory.capacity;
    const aliveN = this.zombies.filter((z) => z.state !== 'dying').length;
    this.statsInfo.setPosition(this.scale.width - 10, py + 12 + stats.length * 22);
    this.statsInfo.setText(
      [
        `Đồ ăn: ${foodN}   Nước: ${waterN}`,
        `Túi: ${w.toFixed(1)}/${cap.toFixed(1)} kg${w / cap >= 0.9 ? '  (NẶNG)' : ''}`,
        `Zombie giết: ${this.kills}`,
        `Zombie còn: ${aliveN}/${POP.cap}`,
      ].join('\n'),
    );
    // GĐ2: transient notice line (centred at the top)
    if (this.noticeT > 0 && this.notice) {
      this.noticeText.setPosition(this.scale.width / 2, 8);
      this.noticeText.setText(this.notice);
      this.noticeText.setVisible(true);
    } else {
      this.noticeText.setVisible(false);
    }
  }

  private toLatLon(x: number, y: number): { lat: number; lon: number } {
    const { lat: lat0, lon: lon0 } = this.map.meta.centre;
    return {
      lat: lat0 - y / 110540,
      lon: lon0 + x / (111320 * Math.cos((lat0 * Math.PI) / 180)),
    };
  }

  private findStreet(): string {
    const { x, y } = this.player;
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = { d: Infinity, name: '' };
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.roadGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const s of list) {
          const r = this.map.roads[s.road];
          if (!r.name) continue;
          const [x1, y1] = r.pts[s.seg];
          const [x2, y2] = r.pts[s.seg + 1];
          const d = distToSegment(x, y, x1, y1, x2, y2) - r.w / 2;
          if (d < best.d) best = { d, name: r.name };
        }
      }
    }
    return best.d < 4 ? best.name : '';
  }
}
