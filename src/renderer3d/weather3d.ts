// 3D Rain Storm, Molotov Fire Pools, Placed Wooden Walls, Generators & Zone Portals.

import * as THREE from 'three';
import type { ZoneId } from '../zones';
import {
  GENERATOR3D,
  burnFuel,
  lowFuelDue,
  newGeneratorFuel,
  noiseDue,
  type GeneratorFuelState,
} from './generator3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { onHour } from './clock3d';
import { rainWillFall } from './radio3d';
import { STORM3D, lightningFleeTarget, lightningIsCloseStrike, lightningStrikesThisHour, stormWillHappen } from './siege3d';
import { LIGHTNINGFIRE3D, lightningCloseToast, lightningHouseToast, lightningKillToast, lightningShockToast, lightningTreeToast, type LightningStrikeResult } from './lightningfire3d';

export interface FirePool3D {
  x: number;
  z: number;
  radius: number;
  ttl: number;
  mesh: THREE.Mesh;
  light: THREE.PointLight;
}

/** Đợt 21 nightrain — hạt mưa đọc được cả trong ảnh tĩnh: hộp mưa
 *  dày gấp đôi (0.04 -> 0.09m, ~2-3px ở góc phố), cao hơn (1.3 ->
 *  1.9m), nhiều hạt hơn (750 -> 1200) gom hẹp quanh camera (±47.5
 *  -> ±35m), đục hơn (0.48 -> 0.62, bão 0.75 -> 0.85). Probe đo
 *  thật: mưa cũ 81 hạt lọt khung, vệt cao TB 29px nhưng rộng chỉ
 *  ~1.5px + mờ 0.48 nên ảnh tĩnh không thấy mưa. */
export const RAIN_COUNT_3D = 1200;
export const RAIN_DROP_W_3D = 0.09;
export const RAIN_DROP_H_3D = 1.9;
export const RAIN_SPREAD_3D = 35;
export const RAIN_OPACITY_3D = 0.62;
export const RAIN_OPACITY_STORM_3D = 0.85;
export const RAIN_COLOR_3D = 0xd6e9ff;

export interface PlacedWall3D {
  x: number;
  z: number;
  yaw: number;
  mesh: THREE.Mesh;
}

export interface Generator3D {
  x: number;
  z: number;
  mesh: THREE.Group;
  light: THREE.PointLight;
  beacon: THREE.Mesh;
  /** Fuel / running state — burns while running, dry = switched off. */
  fuel: GeneratorFuelState;
}

export interface ZonePortal3D {
  to: ZoneId;
  slug: string;
  label: string;
  x: number;
  z: number;
  mesh: THREE.Group;
}

export class WorldEffects3D {
  private rainMesh: THREE.InstancedMesh;
  private rainData: { ox: number; oy: number; oz: number; sp: number }[] = [];
  private readonly RAIN_COUNT = RAIN_COUNT_3D;
  public raining = false;

  public fires: FirePool3D[] = [];
  public walls: PlacedWall3D[] = [];
  public generators: Generator3D[] = [];
  public portals: ZonePortal3D[] = [];

  private fxGroup = new THREE.Group();
  private dummy = new THREE.Object3D();
  /** loop7-siege: bão thì mưa nặng hạt hơn (tốc độ rơi ×1,6, mờ
   *  hơn) — setStorm bật/tắt cùng setRaining lúc 06:00. */
  private stormMode = false;
  private flashLight: THREE.PointLight;
  private flashT = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.fxGroup);
    const rainGeo = new THREE.BoxGeometry(RAIN_DROP_W_3D, RAIN_DROP_H_3D, RAIN_DROP_W_3D);
    const rainMat = new THREE.MeshBasicMaterial({ color: RAIN_COLOR_3D, transparent: true, opacity: RAIN_OPACITY_3D });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, this.RAIN_COUNT);
    this.rainMesh.visible = false;
    // Đợt 21 nightrain — KHÔNG cull mesh mưa: đám mây mưa bám
    // camera (tâm = vị trí người chơi, cập nhật mỗi frame) nên
    // frustum culling vô nghĩa với nó. Ngược lại, boundingSphere
    // của InstancedMesh chỉ tính 1 lần rồi cache — lần đầu mesh
    // hiện mà ma trận instance còn là 0 (trước update() đầu tiên)
    // thì sphere = sphere của geometry (r≈2m tại gốc tọa độ);
    // sphere 2m đó ra khỏi khung nhìn là cả 1200 hạt bị cull hết
    // (probe đo thật: renderer.info calls/tris BẬT mưa = TẮT mưa,
    // ảnh chụp 0 vệt mưa dù ma trận hạt đúng + 216 hạt lọt khung).
    this.rainMesh.frustumCulled = false;
    this.scene.add(this.rainMesh);
    // loop7-siege: chớp sét — đèn trắng mạnh, tắt dần trong 0,5s.
    this.flashLight = new THREE.PointLight(0xdfeaff, 0, 120);
    this.flashLight.position.set(0, 40, 0);
    this.scene.add(this.flashLight);

    for (let i = 0; i < this.RAIN_COUNT; i++) {
      this.rainData.push({
        ox: (Math.random() - 0.5) * RAIN_SPREAD_3D * 2,
        oy: Math.random() * 38,
        oz: (Math.random() - 0.5) * RAIN_SPREAD_3D * 2,
        sp: 26 + Math.random() * 12,
      });
    }
  }

  setRaining(on: boolean): void {
    this.raining = on;
    this.rainMesh.visible = on;
  }

  /** loop7-siege: bật/tắt chế độ bão (mưa xối xả: rơi nhanh ×1,6,
   *  hạt mưa đục hơn). Chỉ có ý nghĩa khi đang mưa. */
  setStorm(on: boolean): void {
    this.stormMode = on;
    (this.rainMesh.material as THREE.MeshBasicMaterial).opacity = on ? RAIN_OPACITY_STORM_3D : RAIN_OPACITY_3D;
  }

  get isStorm(): boolean {
    return this.stormMode;
  }

  /** loop7-siege: chớp sáng màn hình khi sét đánh gần. */
  flashLightning(focusX: number, focusZ: number): void {
    this.flashLight.position.set(focusX, 40, focusZ);
    this.flashT = 0.5;
    this.flashLight.intensity = 500;
  }

  spawnFirePool(x: number, z: number, radius = 3.6, ttl = 9.0): void {
    const geo = new THREE.CircleGeometry(radius, 18);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.72 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.25, z);
    const light = new THREE.PointLight(0xff7222, 14, 18);
    light.position.set(x, 1.8, z);
    this.fxGroup.add(mesh, light);
    this.fires.push({ x, z, radius, ttl, mesh, light });
  }

  placeWall(x: number, z: number, yaw: number): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 1.85, 0.35),
      new THREE.MeshLambertMaterial({ color: 0xb68b4c }),
    );
    mesh.position.set(x, 0.95, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.fxGroup.add(mesh);
    this.walls.push({ x, z, yaw, mesh });
  }

  /** Place a generator. `fuel` is its starting tank (55 = the can
   *  that built it); a loaded save restores its saved level. A dry
   *  generator is placed switched off. */
  placeGenerator(x: number, z: number, fuel: number = GENERATOR3D.canFuel, nowAbsMin = 0): void {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, 0.75),
      new THREE.MeshLambertMaterial({ color: 0xd43b2c }),
    );
    box.position.y = 0.52;
    box.castShadow = true;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe066 }),
    );
    beacon.position.y = 1.25;
    g.add(box, beacon);
    g.position.set(x, 0.14, z);
    const light = new THREE.PointLight(0xfff0b8, 22, 34);
    light.position.set(x, 3.2, z);
    this.fxGroup.add(g, light);
    const gen: Generator3D = { x, z, mesh: g, light, beacon, fuel: newGeneratorFuel(fuel, nowAbsMin) };
    this.applyGeneratorVisual(gen);
    this.generators.push(gen);
  }

  /** Gỡ 1 máy phát khỏi thế giới (lửa cháy nổ — fire3d): gỡ cả
   *  mesh + đèn khỏi fxGroup, không chỉ tắt. Trả true khi gỡ được. */
  removeGeneratorAt(x: number, z: number): boolean {
    const i = this.generators.findIndex((g) => g.x === x && g.z === z);
    if (i < 0) return false;
    const g = this.generators[i];
    this.fxGroup.remove(g.mesh, g.light);
    this.generators.splice(i, 1);
    return true;
  }

  /** Light + beacon follow the running state: a dry generator goes
   *  dark (no more free power). Call after any refuel. */
  applyGeneratorVisual(g: Generator3D): void {
    g.light.visible = g.fuel.running;
    (g.beacon.material as THREE.MeshBasicMaterial).color.set(g.fuel.running ? 0xffe066 : 0x4a4a3a);
  }

  /** True when a RUNNING generator powers this spot (within
   *  powerRadius). A dry generator gives no power. */
  isPoweredAt(x: number, z: number): boolean {
    return this.generators.some(
      (g) => g.fuel.running && Math.hypot(g.x - x, g.z - z) < GENERATOR3D.powerRadius,
    );
  }

  /** Burn fuel for every generator for `gameHours` of runtime and
   *  fire the callbacks: a noise pulse every 30 game-minutes per
   *  running generator (caller alerts zombies), a one-shot toast
   *  when a tank runs dry, and a one-shot low-fuel warning. */
  updateGenerators(
    gameHours: number,
    nowAbsMin: number,
    onNoise: (x: number, z: number) => void,
    onRanDry: (g: Generator3D) => void,
    onLowFuel: (g: Generator3D) => void,
  ): void {
    for (const g of this.generators) {
      if (burnFuel(g.fuel, gameHours)) {
        this.applyGeneratorVisual(g);
        onRanDry(g);
      }
      if (lowFuelDue(g.fuel)) onLowFuel(g);
      if (noiseDue(g.fuel, nowAbsMin)) onNoise(g.x, g.z);
    }
  }

  setZonePortals(items: { to: ZoneId; slug: string; label: string; x: number; z: number }[]): void {
    for (const p of this.portals) this.fxGroup.remove(p.mesh);
    this.portals = [];
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38d9a9, side: THREE.DoubleSide, transparent: true, opacity: 0.78 });
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0x38d9a9, transparent: true, opacity: 0.28 });
    for (const it of items) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.6, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.28;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 14, 16, 1, true), pillarMat);
      beam.position.y = 7;
      g.add(ring, beam);
      g.position.set(it.x, 0, it.z);
      this.fxGroup.add(g);
      this.portals.push({ ...it, mesh: g });
    }
  }

  update(dt: number, elapsed: number, focusX: number, focusZ: number): void {
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      this.flashLight.intensity = 500 * (this.flashT / 0.5);
    }
    if (this.raining) {
      for (let i = 0; i < this.RAIN_COUNT; i++) {
        const r = this.rainData[i];
        r.oy -= r.sp * (this.stormMode ? 1.6 : 1) * dt;
        if (r.oy < 0.2) r.oy = 36 + Math.random() * 6;
        this.dummy.position.set(focusX + r.ox, r.oy, focusZ + r.oz);
        this.dummy.rotation.set(0, 0, 0.14);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate fire pools
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.ttl -= dt;
      if (f.ttl <= 0) {
        this.fxGroup.remove(f.mesh, f.light);
        f.mesh.geometry.dispose();
        this.fires.splice(i, 1);
        continue;
      }
      const pulse = 0.85 + Math.sin(elapsed * 16 + i) * 0.15;
      f.mesh.scale.setScalar(pulse * Math.min(1, f.ttl));
      f.light.intensity = 12 * pulse * Math.min(1, f.ttl);
    }

    // Pulse zone portals
    for (let i = 0; i < this.portals.length; i++) {
      this.portals[i].mesh.rotation.y = elapsed * 0.8 + i;
    }
  }

  clearAll(): void {
    while (this.fxGroup.children.length > 0) this.fxGroup.remove(this.fxGroup.children[0]);
    this.fires = [];
    this.walls = [];
    this.generators = [];
    this.portals = [];
  }
}

// --- Portal [E] entry (S6c1) -------------------------------------------------
// S6c1: entry 'portal' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerPortalInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryPortalInteract() cũ ở main3d.ts.
// Logic giữ nguyên: cổng chuyển quận gần nhất trong 5.5m thì [E]
// chuyển quận (lưu game trước khi load quận mới, kẻo mất trạng
// thái quận cũ). Danh sách cổng sống trong WorldEffects3D này;
// việc lưu/load quận đi qua PortalInteractHost gắn trên
// InteractCtx — entry không import main3d.

/** Những gì logic cổng chuyển quận cần từ thế giới game — main3d
 *  bind 1 lần ở boot (portalHost) và gắn vào InteractCtx; check
 *  node dùng mock host để chạy tryPortalInteract3D mà không cần
 *  browser. */
export interface PortalInteractHost {
  /** Cổng chuyển quận gần nhất trong 5.5m (fxMgr.portals). */
  nearestPortal(x: number, z: number): ZonePortal3D | null;
  /** Chuyển quận: lưu game trước rồi load quận mới (main3d). */
  travel(p: ZonePortal3D): void;
}

/** Hành động [E] của cổng chuyển quận — dùng chung cho entry
 *  registry và autotest (đường chạy thật). Trả true khi chuyển
 *  quận; false khi không có cổng ở đây. */
export function tryPortalInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.portal;
  if (!host) return false;
  const p = host.nearestPortal(ctx.px, ctx.pz);
  if (!p) return false;
  host.travel(p);
  return true;
}

/** Đăng ký entry 'portal' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 30, radius 5.5, group 'outdoor-spot' — giữ nguyên thứ
 *  tự thật (sau radio đồn 25, trước máy phát 35). */
export function registerPortalInteracts(): void {
  registerInteract({
    id: 'portal', priority: 30, group: 'outdoor-spot', radius: 5.5,
    find: (ctx) => {
      const host = ctx.portal;
      if (!host) return null;
      const p = host.nearestPortal(ctx.px, ctx.pz);
      if (!p) return null;
      return { id: `portal:${p.slug}`, dist: Math.hypot(p.x - ctx.px, p.z - ctx.pz), data: p };
    },
    prompt: (_t, ctx) => {
      const p = ctx.portal?.nearestPortal(ctx.px, ctx.pz);
      return p ? `🚦 [E] ${p.label}` : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryPortalInteract3D(ctx); },
  });
}

// --- Hourly (S7): trời/bão/sét — block 1+2 của runHourlyTick --------
// Thứ tự: 'sky' (06:00/17:00/20:00 đổi sáng + mưa/bão theo lịch
// hash) trước 'lightning' (sét giờ bão). Cả hai dùng chung host
// SkyHourlyHost (ánh sáng + fxMgr + zombie sống để sét dọa chạy).
export interface SkyHourlyHost {
  setSky(mode: 'day' | 'sunset' | 'night'): void;
  setRaining(b: boolean): void;
  setStorm(b: boolean): void;
  flashLightning(x: number, z: number): void;
  /** Zombie sống lúc gọi (host trả mảng live của main3d). */
  zombies(): ReadonlyArray<{ alive: boolean; x: number; z: number }>;
  redirectZombie(i: number, x: number, z: number): void;
  /** Sét đánh bén lửa (lightningfire3d): giải quyết hậu quả ngay
   *  lúc sét giáng xuống (giết zombie gần điểm sét, giật người
   *  chơi ngoài trời, bén nhà/cây) — gọi sau chớp sáng, trước vòng
   *  zombie hoảng loạn (zombie chết rồi thì không chạy). Optional:
   *  host cũ/mock không có thì sét chỉ chớp + dọa như trước. */
  onLightningStrike?(x: number, z: number): LightningStrikeResult | void;
}

/** Block 1: 06:00 sáng + mưa/bão theo lịch hash; 17:00 hoàng hôn;
 *  20:00 đêm. Giữ nguyên văn logic + toast cũ trong runHourlyTick. */
export function registerSkyHourly(): void {
  onHour((ctx) => {
    const h = ctx.sky; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (curHr === 6) {
      h.setSky('day');
      // loop2-radio: mưa theo lịch hash theo ngày (vẫn 25%/ngày)
      // để đài Knox dự báo trước được — thay Math.random() cũ.
      // loop7-siege: ngày siêu bão thì mưa xối xả CẢ NGÀY (mưa
      // thường + bão), kèm toast báo bão đầu ngày.
      const stormToday = stormWillHappen(day);
      h.setRaining(rainWillFall(day) || stormToday);
      h.setStorm(stormToday);
      if (stormToday) ctx.toast('🌪️ SIÊU BÃO BẮC BỘ hôm nay! Mưa xối xả cả ngày, gió át hết tiếng động — zombie nghe kém đi một nửa, thùng mưa hứng nhanh gấp đôi. Tránh đứng ngoài trời trống khi có sấm sét!');
    } else if (curHr === 17) h.setSky('sunset');
    else if (curHr === 20) h.setSky('night');
  }, { id: 'sky' });
}

/** Block 2: sấm sét trong ngày bão (35%/giờ) — chớp sáng màn hình;
 *  sét đánh cách người chơi 40–90m, 8% số cú là sét đánh GẦN
 *  (6–15m, xác định theo hash ngày-giờ); zombie trong 25m quanh
 *  điểm sét hoảng loạn bỏ chạy ra xa điểm sét. Sét còn để lại hậu
 *  quả thật qua hook onLightningStrike (giết zombie gần điểm sét,
 *  giật người chơi ngoài trời, bén nhà/cây — lightningfire3d). */
export function registerLightningHourly(): void {
  onHour((ctx) => {
    const h = ctx.sky; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (stormWillHappen(day) && lightningStrikesThisHour(day, curHr)) {
      const close = lightningIsCloseStrike(day, curHr);
      const a = Math.random() * Math.PI * 2;
      const d = close
        ? STORM3D.lightningCloseDistMin + Math.random() * (STORM3D.lightningCloseDistMax - STORM3D.lightningCloseDistMin)
        : STORM3D.lightningDistMin + Math.random() * (STORM3D.lightningDistMax - STORM3D.lightningDistMin);
      const sx = ctx.px + Math.cos(a) * d;
      const sz = ctx.pz + Math.sin(a) * d;
      h.flashLightning(sx, sz);
      // Hậu quả sét (giết zombie gần điểm sét / giật người chơi /
      // bén nhà/cây) — TRƯỚC vòng bỏ chạy để zombie chết không chạy.
      const strike = h.onLightningStrike?.(sx, sz);
      const killed = strike?.zombiesKilled ?? 0;
      let fled = 0;
      const zombies = h.zombies();
      for (let i = 0; i < zombies.length; i++) {
        const zb = zombies[i];
        if (!zb?.alive) continue;
        if (Math.hypot(zb.x - sx, zb.z - sz) > STORM3D.lightningPanicRadius) continue;
        const t = lightningFleeTarget(sx, sz, zb.x, zb.z);
        h.redirectZombie(i, t.x, t.z);
        fled++;
      }
      // Toast theo mức độ: người bị giật > bén lửa gần > chết/chạy > sét gần.
      if (strike?.playerHit) ctx.toast(lightningShockToast());
      else if (close) ctx.toast(lightningCloseToast());
      if (strike?.houseIgnited !== null && strike?.houseIgnited !== undefined
        && Math.hypot(ctx.px - sx, ctx.pz - sz) <= LIGHTNINGFIRE3D.nearToastDist) ctx.toast(lightningHouseToast());
      if (strike?.treeIgnited
        && Math.hypot(ctx.px - sx, ctx.pz - sz) <= LIGHTNINGFIRE3D.nearToastDist) ctx.toast(lightningTreeToast());
      if (killed > 0 || fled > 0) ctx.toast(lightningKillToast(killed, fled));
    }
  }, { id: 'lightning' });
}
