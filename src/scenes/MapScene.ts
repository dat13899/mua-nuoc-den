import Phaser from 'phaser';
import type { GameMap, MapBuilding } from '../mapData';
import { SURVIVAL, clockLabel, clockParts, darknessAt, isNight } from '../survival';
import {
  distToSegment,
  mulberry32,
  pointInPoly,
  polyBBox,
  polyCentroid,
  screenToWorld,
  worldToScreen,
} from '../iso';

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
interface Zombie {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number; // wander speed (chase = speed * 2.2)
  state: 'wander' | 'chase' | 'dying';
  targetX: number;
  targetY: number;
  retarget: number; // s until a new wander target
  attackCd: number; // s until it can bite again
  stuck: number; // s spent blocked while chasing
  lastDist: number;
  phase: number; // walk-cycle phase (shamble sway)
  shirt: number; // tattered shirt colour
  pants: number;
  seed: number;
  deathT: number; // s since death (corpse fade)
}

interface Pickup {
  x: number;
  y: number;
  kind: 'food' | 'water';
  taken: boolean;
}

interface SegRef {
  road: number;
  seg: number;
}

export class MapScene extends Phaser.Scene {
  private map!: GameMap;
  private gfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;
  private statsHud!: Phaser.GameObjects.Text;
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
  private foodCount = 0;
  private waterCount = 0;
  private kills = 0;
  private attackCd = 0;
  private swingT = 0; // s left of the slash-arc effect
  private flashA = 0; // red damage-flash alpha (decays)
  private gameOver = false;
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
    this.foodCount = 0;
    this.waterCount = 0;
    this.kills = 0;
    this.attackCd = 0;
    this.swingT = 0;
    this.flashA = 0;
    this.gameOver = false;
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
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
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
      this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,ZERO,SHIFT,J,ONE,TWO') as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
    }
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown[], _dx: number, dy: number) => {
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
    // GĐ1: survival bars (top-right) — updated with the HUD
    this.statsHud = this.add
      .text(0, 10, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: { x: 8, y: 6 },
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(1000);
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

  // --- GĐ1: zombies + pickups ----------------------------------------------
  private spawnZombies(): void {
    const rnd = mulberry32((Date.now() % 2147483647) >>> 0);
    const shirts = [0x5a5a4a, 0x6a4a3a, 0x4a5a6a, 0x7a6a5a, 0x3a4a3a];
    const pants = [0x2e2e38, 0x3a3230, 0x2a2a30];
    let placed = 0;
    let guard = 0;
    while (placed < SURVIVAL.zombieCount && guard < SURVIVAL.zombieCount * 40) {
      guard++;
      const r = this.map.roads[Math.floor(rnd() * this.map.roads.length)];
      const seg = Math.floor(rnd() * (r.pts.length - 1));
      const t = rnd();
      const x = r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * t;
      const y = r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * t;
      const dx = x - this.player.x;
      const dy = y - this.player.y;
      if (Math.hypot(dx, dy) < SURVIVAL.zombieSpawnMinDist) continue;
      if (this.isBlocked(x, y)) continue;
      const variance = 0.9 + rnd() * 0.2; // ±10% speed/HP
      this.zombies.push({
        x,
        y,
        hp: SURVIVAL.zombieHp * variance,
        maxHp: SURVIVAL.zombieHp * variance,
        speed: SURVIVAL.zombieWalkSpeed * variance,
        state: 'wander',
        targetX: x,
        targetY: y,
        retarget: rnd() * 4,
        attackCd: 0,
        stuck: 0,
        lastDist: Infinity,
        phase: rnd() * Math.PI * 2,
        shirt: shirts[Math.floor(rnd() * shirts.length)],
        pants: pants[Math.floor(rnd() * pants.length)],
        seed: rnd() * 1000,
        deathT: 0,
      });
      placed++;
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
      if (this.attackCd > 0) this.attackCd -= dt;
      if (this.swingT > 0) this.swingT -= dt;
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

  // 1 real second = 1 in-game minute
  private tickClock(dt: number): void {
    this.clockMin += dt;
  }

  private tickStats(dt: number): void {
    this.hunger = Math.max(0, this.hunger - SURVIVAL.hungerDrain * dt);
    this.thirst = Math.max(0, this.thirst - SURVIVAL.thirstDrain * dt);
    if (this.player.moving) {
      this.fatigue = Math.max(0, this.fatigue - SURVIVAL.fatigueDrain * dt);
      if (this.player.running) {
        this.fatigue = Math.max(0, this.fatigue - SURVIVAL.runFatigueDrain * dt);
      }
    } else {
      // standing still rests: fatigue slowly comes back
      this.fatigue = Math.min(
        SURVIVAL.maxFatigue,
        this.fatigue + SURVIVAL.idleFatigueRegen * dt,
      );
    }
    // starving / dehydrated: health drains
    let drain = 0;
    if (this.hunger <= 0) drain += SURVIVAL.starveHealthDrain;
    if (this.thirst <= 0) drain += SURVIVAL.starveHealthDrain;
    if (drain > 0) this.damagePlayer(drain * dt, false);
  }

  // 1 = eat canned food, 2 = drink water (J or click = katana attack)
  private handleUseKeys(): void {
    if (this.keys.J.isDown) this.attack();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ONE) && this.foodCount > 0) {
      this.foodCount--;
      this.hunger = Math.min(SURVIVAL.maxHunger, this.hunger + SURVIVAL.foodRestore);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.TWO) && this.waterCount > 0) {
      this.waterCount--;
      this.thirst = Math.min(SURVIVAL.maxThirst, this.thirst + SURVIVAL.waterRestore);
    }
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
    this.player.running = this.player.moving && k.SHIFT.isDown && this.fatigue > 0;
    if (!this.player.moving) return;
    dx /= len;
    dy /= len;
    if (dx !== 0) this.player.facing = dx > 0 ? 1 : -1;
    this.faceDir.x = dx;
    this.faceDir.y = dy;
    this.player.walkPhase += dt * (this.player.running ? 15 : 11);
    let speed = this.player.running ? SURVIVAL.runSpeed : PLAYER_SPEED;
    if (this.fatigue <= 0) speed *= SURVIVAL.fatigueSlowMult;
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

  // --- GĐ1: combat + damage + death -----------------------------------------
  /** Katana swing: 120-degree arc in front, 2m range, 25 dmg, knockback. */
  private attack(): void {
    if (this.gameOver || this.attackCd > 0) return;
    this.attackCd = SURVIVAL.attackCooldown;
    this.swingT = SURVIVAL.swingTime;
    const fx = this.faceDir.x;
    const fy = this.faceDir.y;
    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      const dx = z.x - this.player.x;
      const dy = z.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d > SURVIVAL.attackRange) continue;
      const dot = d < 0.01 ? 1 : (dx * fx + dy * fy) / d;
      if (dot < SURVIVAL.attackArcCos) continue;
      z.hp -= SURVIVAL.attackDamage;
      // knockback away from the player (blocked by walls/water)
      const kx = dx / (d || 1);
      const ky = dy / (d || 1);
      const nx = z.x + kx * SURVIVAL.attackKnockback;
      if (!this.isBlocked(nx, z.y)) z.x = nx;
      const ny = z.y + ky * SURVIVAL.attackKnockback;
      if (!this.isBlocked(z.x, ny)) z.y = ny;
      if (z.hp <= 0) {
        z.state = 'dying';
        z.deathT = 0;
        this.kills++;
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

  // --- GĐ1: zombie AI ---------------------------------------------------------
  private updateZombies(dt: number): void {
    const hour = (this.clockMin % SURVIVAL.minutesPerDay) / 60;
    const night = isNight(hour);
    const sight = night ? SURVIVAL.zombieSightNight : SURVIVAL.zombieSight;
    const speedMult = night ? SURVIVAL.zombieNightSpeedMult : 1;
    const px = this.player.x;
    const py = this.player.y;
    const hearR = this.player.running ? SURVIVAL.zombieHearRun : SURVIVAL.zombieHearWalk;

    for (const z of this.zombies) {
      if (z.state === 'dying') {
        z.deathT += dt;
        continue;
      }
      if (z.attackCd > 0) z.attackCd -= dt;
      const dx = px - z.x;
      const dy = py - z.y;
      const d = Math.hypot(dx, dy);

      // senses: sight (distance only in GĐ1, no line-of-sight) or hearing
      if (z.state !== 'chase' && (d < sight || (this.player.moving && d < hearR))) {
        z.state = 'chase';
        z.stuck = 0;
        z.lastDist = d;
      } else if (z.state === 'chase' && d > sight * 1.6) {
        z.state = 'wander';
        z.retarget = 0;
      }

      let mx = 0;
      let my = 0;
      let speed = 0;
      if (z.state === 'chase') {
        // attack when close enough
        if (d < SURVIVAL.zombieAttackRange && z.attackCd <= 0) {
          z.attackCd = SURVIVAL.zombieAttackCooldown;
          this.damagePlayer(SURVIVAL.zombieAttackDamage, true);
        }
        speed = SURVIVAL.zombieChaseSpeed * speedMult * (z.speed / SURVIVAL.zombieWalkSpeed);
        mx = dx / (d || 1);
        my = dy / (d || 1);
        // anti-stuck: not getting closer while chasing -> wander a while
        if (d > z.lastDist - 0.05) z.stuck += dt;
        else z.stuck = 0;
        z.lastDist = d;
        if (z.stuck > 1.5) {
          z.state = 'wander';
          z.retarget = 0;
          z.stuck = 0;
        }
      } else {
        // wander: drift to a random nearby point, retarget every few seconds
        z.retarget -= dt;
        if (z.retarget <= 0) {
          const a = Math.random() * Math.PI * 2;
          const r = 8 + Math.random() * 20;
          z.targetX = z.x + Math.cos(a) * r;
          z.targetY = z.y + Math.sin(a) * r;
          z.retarget = 3 + Math.random() * 4;
        }
        const tx = z.targetX - z.x;
        const ty = z.targetY - z.y;
        const td = Math.hypot(tx, ty);
        if (td > 1) {
          speed = z.speed * speedMult;
          mx = tx / td;
          my = ty / td;
        }
      }

      if (speed > 0) {
        z.phase += dt * (z.state === 'chase' ? 7 : 4);
        const step = speed * dt;
        const nx = z.x + mx * step;
        if (!this.isBlocked(nx, z.y)) z.x = nx;
        const ny = z.y + my * step;
        if (!this.isBlocked(z.x, ny)) z.y = ny;
        z.x = Phaser.Math.Clamp(z.x, this.mapBBox.minX, this.mapBBox.maxX);
        z.y = Phaser.Math.Clamp(z.y, this.mapBBox.minY, this.mapBBox.maxY);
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
    for (const p of this.pickups) {
      if (p.taken) continue;
      const d = Math.hypot(p.x - this.player.x, p.y - this.player.y);
      if (d < SURVIVAL.pickupRadius) {
        p.taken = true;
        if (p.kind === 'food') this.foodCount++;
        else this.waterCount++;
      }
    }
  }

  private isBlocked(x: number, y: number): boolean {
    // buildings near the point
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = this.buildingGrid.get(this.gridKey(gx, gy));
        if (!list) continue;
        for (const i of list) {
          if (pointInPoly(x, y, this.map.buildings[i].poly)) return true;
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
    const pScreen = worldToScreen(this.player.x, this.player.y, 0);
    const pDepth = this.player.x + this.player.y;
    const items: { depth: number; b?: MapBuilding; z?: Zombie; p?: Pickup; alpha: number }[] = [];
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
      items.push({ depth, b, alpha });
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
    items.sort((a, b2) => a.depth - b2.depth);
    for (const it of items) {
      if (it.b) this.drawBuilding(g, it.b, it.alpha);
      else if (it.z) this.drawZombie(g, it.z, it.alpha);
      else if (it.p) this.drawPickup(g, it.p);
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

  private drawBuilding(g: Phaser.GameObjects.Graphics, b: MapBuilding, alpha: number): void {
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
    // HP bar when hurt
    if (z.hp < z.maxHp) {
      const w = 14;
      const frac = Math.max(0, z.hp / z.maxHp);
      g.fillStyle(0x1a1a1a, 0.8 * alpha);
      g.fillRect(sx - w / 2, sy - 33, w, 3);
      g.fillStyle(0xcc2222, alpha);
      g.fillRect(sx - w / 2, sy - 33, w * frac, 3);
    }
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
  private bar(label: string, value: number, max: number): string {
    const filled = Math.max(0, Math.min(10, Math.round((value / max) * 10)));
    return `${label} [${'█'.repeat(filled)}${'░'.repeat(10 - filled)}] ${Math.round(value)}`;
  }

  private updateHud(): void {
    if (!this.hud || !this.map) return;
    const { lat, lon } = this.toLatLon(this.player.x, this.player.y);
    const fps = Math.round(this.game.loop.actualFps);
    this.streetName = this.findStreet();
    this.hud.setText(
      [
        `Ho Hoang Cau, Ha Noi  |  1:1 (1m = 1m)  |  FPS ${fps}`,
        `${clockLabel(this.clockMin)}`,
        `Vi tri: ${lat.toFixed(5)}, ${lon.toFixed(5)}  (x ${this.player.x.toFixed(0)}m, y ${this.player.y.toFixed(0)}m)`,
        `Duong: ${this.streetName || '—'}`,
        `Nha: ${this.map.meta.counts.buildings}  Duong: ${this.map.meta.counts.roads}  Ho: ${this.map.meta.counts.water}  POI: ${this.map.meta.counts.pois}`,
        `WASD: di chuyen  |  Shift: chay  |  J / click: chem  |  1: an  2: uong`,
        `Keo chuot: xem xung quanh  |  Lan chuot: zoom  |  0: reset zoom`,
      ].join('\n'),
    );
    // GĐ1: survival bars + inventory + kills (top-right)
    this.statsHud.setPosition(this.scale.width - 10, 10);
    this.statsHud.setText(
      [
        this.bar('Máu  ', this.health, SURVIVAL.maxHealth),
        this.bar('Đói  ', this.hunger, SURVIVAL.maxHunger),
        this.bar('Khát ', this.thirst, SURVIVAL.maxThirst),
        this.bar('Mệt  ', this.fatigue, SURVIVAL.maxFatigue),
        `Đồ ăn: ${this.foodCount}   Nước: ${this.waterCount}`,
        `Zombie giết: ${this.kills}`,
      ].join('\n'),
    );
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
