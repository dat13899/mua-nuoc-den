// Debug 3D (S11 — dời từ main3d.ts, giữ nguyên hành vi).
// Panel debug (?debug=1) + các helper debug: teleport, đặt giờ/ngày,
// thời tiết, spawn/xóa zombie, vào nhà gần nhất, cho đồ, tua đồng hồ.
// Cờ debug sống trong `debugFlags` (export) để main3d đọc trực tiếp ở
// animate/hourly tick/cổng cắn; mọi thao tác game đi qua `DebugHost`
// (main3d nối vào). Module chạm DOM (panel) nên chỉ chạy trong browser.
import type { GameMap } from '../mapData';
import { distToDoorOpening } from '../interior';
import { pointInPoly } from '../iso';
import { updatePuddleWetness } from './cityMesh';
import type { City3DBuildResult } from './cityMesh';
import { LEATHER_POUCH_BONUS_KG } from './hidecraft3d';
import { debugGiveOverweightText, fitsWeight } from './craftFeedback3d';
import type { Interior3DManager } from './interior3d';
import { buildingDisplayName } from './interior3d';
import type { Campfire3D } from './cooking3d';
import type { SpatialIndex } from './spatial3d';
import type { SimZombie } from './zombieSim3d';
import type { ZombieAi3D } from './zombieAi3d';
import type { Vehicle3D } from './vehicles3d';
import type { WorldSim } from './worldSim3d';

/** Cờ debug dùng chung — main3d đọc trực tiếp (animate, hourly tick,
 *  cổng cắn, autotest) thay cho 4 `let` cũ; panel + autotest ghi qua
 *  object này. OFF by default — URL param ?debug=1 mới mở panel. */
export const debugFlags = { god: false, freezeZombies: false, freezeTime: false, clockSpeed: 1 };

/** Những field của `state` (main3d) mà debug dùng — structural. */
export interface DebugState {
  day: number;
  gameMinutes: number;
  zoneSlug: string;
  maxWeight: number;
}

/** Vị trí người chơi — `player` trong main3d (object const, mutate tại chỗ). */
export interface DebugPlayer { x: number; z: number; }

/** Nhóm THREE của người chơi — chỉ cần position.set để teleport. */
export interface DebugPlayerGroup { position: { set(x: number, y: number, z: number): void }; }

/** Camera — debug chỉ đẩy target theo người chơi khi teleport. */
export interface DebugCam { targetX: number; targetZ: number; }

/** FX manager — debug chỉ cần cờ mưa + set mưa/nắng. */
export interface DebugFxMgr { raining: boolean; setRaining(raining: boolean): void; }

/** Những gì debug cần từ main3d — host tạo 1 lần ở boot, gọi xuyên suốt. */
export interface DebugHost {
  state: DebugState;
  player: DebugPlayer;
  playerGroup: DebugPlayerGroup;
  cam: DebugCam;
  readonly currentMap: GameMap | null;
  readonly gamePhase: 'menu' | 'create' | 'playing';
  drivingVehicle: Vehicle3D | null;
  campfires: Campfire3D[];
  zombies: SimZombie[];
  zombieIndex: SpatialIndex;
  zombieIndexLen: number;
  zombieAi: ZombieAi3D;
  fxMgr: DebugFxMgr;
  interiorMgr: Interior3DManager;
  worldSim: WorldSim;
  readonly cityResult: City3DBuildResult | null;
  puddleWet: number;
  streetAcc: number;
  items: Record<string, { id: string; name: string; weight: number }>;
  maxZombies: number;
  zoneName(slug: string): string;
  /** Lưới điện quận còn không (power3d.gridOn) — debugSetDay báo đúng. */
  powerGridOn(zone: string, day: number): boolean;
  loadZone(slug: string, restore: Record<string, unknown> | null, preservePlayer: boolean): Promise<void>;
  applySkyLighting(mode: 'day' | 'sunset' | 'night'): void;
  advanceMedical(dtMin: number): boolean;
  nowAbsMin(): number;
  syncHud(): void;
  showToast(msg: string): void;
  triggerGameOver(reason: string): void;
  runHourlyTick(prevAbsMin: number, curHr: number): void;
  refreshCampfireVisuals(): void;
  refreshStreetLabel(): void;
  nearbyBuildingIds(x: number, z: number, r?: number): number[];
  isPlayerBlocked(map: GameMap, x: number, z: number): boolean;
  addItem(id: string, qty?: number): boolean;
  countItem(id: string): number;
  totalWeight(): number;
  minutesToNextBroadcastSlot(gameMinutes: number): number;
}

const DEBUG_TIMES = [6, 12, 17, 20, 0];

// Teleport presets — coordinates verified against the real map data:
// Đặng Tiến Đông road point near the Hoàng Cầu spawn; Hồ Linh Quang
// (-760, -83) is IN the lake, so the walkable search lands on its east
// shore edge (~-747) instead of dry land 60 m east; Cổng Bạch Mai =
// (-80, 200), on Đường Giải Phóng at the mouth of the hospital's own
// driveway (w=3.5, (-238, 199) → (-81, 200)) — the real main gate
// (78 Giải Phóng). loop11-eyefix6 (a): the OLD (-262, 238) was NOT
// the gate — it is the "Bệnh viện Bạch Mai" POI node (-262.3, 237.6),
// the hospital centroid deep inside the grounds (nhà A9/A10/A11
// around it, ~205 m east of Giải Phóng), so the walkable search
// landed inside the complex, 318 m from the zone spawn (-55.5, -3.7)
// on Giải Phóng that the eye-check cited as the hospital.
const DEBUG_PRESETS: { label: string; run: (d: Debug3D) => void }[] = [
  { label: '🏠 Spawn Hoàng Cầu', run: (d) => { void d.debugTeleportSpawn('hoang-cau', 'Hoàng Cầu'); } },
  { label: '🛣️ Đặng Tiến Đông', run: (d) => { void d.debugTeleport('hoang-cau', 16, -23, 'Đặng Tiến Đông'); } },
  { label: '🏞️ Hồ Linh Quang', run: (d) => { void d.debugTeleport('ga-hanoi', -760, -83, 'Hồ Linh Quang'); } },
  { label: '🏮 Phố Cổ', run: (d) => { void d.debugTeleportSpawn('pho-co', 'Phố Cổ'); } },
  { label: '🏥 Bạch Mai', run: (d) => { void d.debugTeleportSpawn('bach-mai', 'Bạch Mai'); } },
  { label: '🚪 Cổng Bạch Mai', run: (d) => { void d.debugTeleport('bach-mai', -80, 200, 'Cổng Bạch Mai'); } },
];

export class Debug3D {
  private h: DebugHost;
  private panelEl: HTMLDivElement | null = null;

  constructor(host: DebugHost) {
    this.h = host;
  }


  debugModeForHour(h: number): 'day' | 'sunset' | 'night' {
    return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'sunset' : 'night';
  }

  /** Debug: set the in-game clock. Sky/lighting follow the hour (day 06-17,
   *  sunset 17-20, night otherwise) via the same applySkyLighting the
   *  natural clock uses. Nhảy TỚI (giờ mới > giờ hiện tại) thì tick y tế
   *  theo đúng số phút đã nhảy — Knox / lành vết thương / băng bẩn chạy
   *  theo giờ game, không theo frame; quay NGƯỢC giờ thì không tick
   *  (không tua ngược được thời gian y tế, chỉ tua tới). */
  debugSetTime(hour: number): void {
    const prevAbs = this.h.nowAbsMin();
    this.h.state.gameMinutes = hour * 60;
    this.h.applySkyLighting(this.debugModeForHour(hour));
    if (this.h.advanceMedical(this.h.nowAbsMin() - prevAbs)) { this.h.triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
    this.h.syncHud();
    this.h.showToast(`🕐 Debug: đặt giờ ${String(hour).padStart(2, '0')}:00`);
  }

  /** Debug: nearest walkable spot to (x, z) — not in water, not inside a
   *  building wall. Spiral search out to 60 m; null when nothing is found. */
  debugFindWalkable(map: GameMap, x: number, z: number): { x: number; z: number } | null {
    if (!this.h.isPlayerBlocked(map, x, z)) return { x, z };
    for (let r = 2; r <= 60; r += 2) {
      for (let a = 0; a < 12; a++) {
        const nx = x + Math.cos((a * Math.PI) / 6) * r;
        const nz = z + Math.sin((a * Math.PI) / 6) * r;
        if (!this.h.isPlayerBlocked(map, nx, nz)) return { x: nx, z: nz };
      }
    }
    return null;
  }

  /** Debug: teleport to (x, z) in zone `slug`. Loads the zone first when it
   *  differs from the current one, then places the player on walkable ground
   *  near the target (never inside a house or in water). */
  async debugTeleport(slug: string, x: number, z: number, label: string): Promise<void> {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới teleport!'); return; }
    if (slug !== this.h.state.zoneSlug) await this.h.loadZone(slug, null, true);
    const map = this.h.currentMap!;
    const spot = this.debugFindWalkable(map, x, z);
    if (!spot) { this.h.showToast(`⚠️ Debug: không tìm được chỗ đứng gần (${x}, ${z})`); return; }
    this.h.drivingVehicle = null;
    this.h.player.x = spot.x; this.h.player.z = spot.z;
    this.h.playerGroup.position.set(this.h.player.x, 0, this.h.player.z);
    this.h.cam.targetX = this.h.player.x; this.h.cam.targetZ = this.h.player.z;
    this.h.interiorMgr.refreshNearbyDoors(map, this.h.player.x, this.h.player.z, this.h.nearbyBuildingIds(this.h.player.x, this.h.player.z, 2), true);
    this.h.syncHud();
    // loop11-eyefix6 (b): same-zone teleport has no loadZone, so refresh
    // the street label here for the new position (and restart the
    // throttle); without this the old street stayed until the next
    // 1.2 s tick — the stale label the eye-check saw.
    this.h.refreshStreetLabel();
    this.h.streetAcc = 0;
    this.h.showToast(`📍 Debug: tới ${label} (${Math.round(spot.x)}, ${Math.round(spot.z)})`);
  }

  /** Debug: reload a zone and leave the player at its normal spawn point. */
  async debugTeleportSpawn(slug: string, label: string): Promise<void> {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới teleport!'); return; }
    await this.h.loadZone(slug, null, false);
    this.h.syncHud();
    this.h.showToast(`📍 Debug: tới ${label} (điểm spawn)`);
  }

  /** Debug: jump to a day number (power/water cut on the zone's own
   *  blackout day — power3d —, helicopter from day >= 2 at 14:00).
   *  Time-of-day is kept; only the day changes.
   *  BUG CŨ (loop3-med-tick): chỉ đổi state.day, không tick y tế —
   *  nhảy +2 ngày mà đồng hồ Knox chỉ nhích ~1 giờ (phần chạy theo
   *  frame sau đó), vết thương gần như không lành, băng không bẩn.
   *  Nay tick y tế theo đúng (ngày mới − ngày cũ) × 1440 phút; nhảy
   *  NGƯỢC ngày thì không tick (không tua ngược được thời gian y tế). */
  debugSetDay(day: number): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới đặt ngày!'); return; }
    if (!Number.isFinite(day) || day < 1) { this.h.showToast('⚠️ Debug: nhập số ngày >= 1!'); return; }
    const prevAbs = this.h.nowAbsMin();
    this.h.state.day = Math.floor(day);
    if (this.h.advanceMedical(this.h.nowAbsMin() - prevAbs)) { this.h.triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
    this.h.syncHud();
    this.h.showToast(`📅 Debug: nhảy tới ngày ${this.h.state.day}${!this.h.powerGridOn(this.h.state.zoneSlug, this.h.state.day) ? ' (điện/nước quận này đã cắt)' : this.h.state.day >= 2 ? ' (trực thăng có thể xuất hiện lúc 14:00)' : ''}`);
  }

  /** loop-autotest: tua đồng hồ tới trước `minutes` phút bằng ĐÚNG nhịp
   *  tự nhiên — bước từng mốc giờ, mỗi mốc chạy runHourlyTick (phát
   *  sóng radio, trực thăng, mưa) như khi đồng hồ chạy thật; không dùng
   *  debugSetTime thô (nó bỏ qua mốc). Cuối cùng tick y tế theo tổng
   *  phút đã tua + cập nhật ánh sáng/HUD. */
  advanceClockNatural(minutes: number): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới tua đồng hồ!'); return; }
    const startAbs = this.h.nowAbsMin();
    let remaining = Math.max(0, Math.floor(minutes));
    while (remaining > 0) {
      const prevAbs = this.h.nowAbsMin();
      const prevHr = Math.floor(this.h.state.gameMinutes / 60);
      const toNextHour = 60 - (this.h.state.gameMinutes % 60);
      const step = Math.min(remaining, toNextHour);
      this.h.state.gameMinutes += step;
      if (this.h.state.gameMinutes >= 24 * 60) { this.h.state.gameMinutes -= 24 * 60; this.h.state.day++; this.h.showToast(`🌅 Ngày ${this.h.state.day} tại Hà Nội 2026`); }
      remaining -= step;
      this.h.worldSim.tickFarmDays();
      this.h.worldSim.tickTrapDays();
      const curHr = Math.floor(this.h.state.gameMinutes / 60);
      if (curHr !== prevHr) this.h.runHourlyTick(prevAbs, curHr);
    }
    if (this.h.advanceMedical(this.h.nowAbsMin() - startAbs)) { this.h.triggerGameOver('☣️ Chết vì nhiễm Knox'); return; }
    // loop12-lights: tua giờ cũng làm vũng đầy/khô theo đúng số phút
    // đã tua (mưa lấy trạng thái hiện tại — mưa đổi theo ngày ở mốc 06:00).
    // Đợt 21 nightrain: tua giờ phải tối màu đường theo cùng độ ướt
    // (setRainFactor) — trước đây chỉ setPuddleWetness nên vũng đầy
    // mà nhựa vẫn màu khô cho tới khi tick tiếp theo đổi độ ướt (mà
    // độ ướt đã bằng nhau nên tick không bao giờ gọi lại).
    {
      const w = updatePuddleWetness(this.h.puddleWet, this.h.fxMgr.raining, this.h.nowAbsMin() - startAbs);
      if (w !== this.h.puddleWet) {
        this.h.puddleWet = w;
        if (this.h.cityResult) this.h.cityResult.setPuddleWetness(w);
        if (this.h.cityResult) this.h.cityResult.setRainFactor(w);
      }
    }
    this.h.applySkyLighting(this.debugModeForHour(Math.floor(this.h.state.gameMinutes / 60)));
    this.h.syncHud();
  }

  /** loop-autotest: đốt hết lửa trại ngay (fuel về 0) — để test lửa tắt
   *  mà không chờ ~1–2 giờ game. */
  debugBurnOutCampfires(): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới đốt lửa!'); return; }
    for (const f of this.h.campfires) f.fuel = 0;
    this.h.refreshCampfireVisuals();
    this.h.syncHud();
    this.h.showToast(`🔥 Debug: đã đốt hết ${this.h.campfires.length} lửa trại (fuel về 0)`);
  }

  /** loop-autotest: qua 1 ngày — nhảy +1 ngày kèm tick y tế/bẫy/luống
   *  theo đúng luật nhảy ngày hiện có (debugSetDay đã tick y tế). */
  debugNextDay(): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới qua ngày!'); return; }
    this.debugSetDay(this.h.state.day + 1);
    this.h.worldSim.tickTrapDays();
    this.h.worldSim.tickFarmDays();
  }

  /** Debug: set the weather right now (sun or rain — the game has no storm
   *  system). The 06:00 hourly roll can still change it later, unless time
   *  is frozen (then no hour change ever fires). */
  debugSetWeather(raining: boolean): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới đổi thời tiết!'); return; }
    this.h.fxMgr.setRaining(raining);
    this.h.syncHud();
    this.h.showToast(raining ? '🌧️ Debug: trời mưa ngay bây giờ' : '☀️ Debug: trời quang ngay bây giờ');
  }

  /** Debug: spawn one walker ~5 m from the player, on walkable ground.
   *  Uses the same object shape as the zone spawn loop; the per-frame
   *  InstancedMesh update picks it up, so map dots see it too. */
  debugSpawnZombieNear(): void {
    if (this.h.gamePhase !== 'playing' || !this.h.currentMap) { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới spawn zombie!'); return; }
    if (this.h.zombies.length >= this.h.maxZombies) { this.h.showToast(`⚠️ Debug: đã đủ ${this.h.maxZombies} zombie rồi!`); return; }
    const a = Math.random() * Math.PI * 2;
    const spot = this.debugFindWalkable(this.h.currentMap, this.h.player.x + Math.cos(a) * 5, this.h.player.z + Math.sin(a) * 5)
      ?? this.debugFindWalkable(this.h.currentMap, this.h.player.x, this.h.player.z);
    if (!spot) { this.h.showToast('⚠️ Debug: không tìm được chỗ spawn zombie gần đây!'); return; }
    this.h.zombies.push({ x: spot.x, z: spot.z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3.0, kind: 'walker', scale: 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: Math.random() * Math.PI * 2 });
    this.h.zombieIndex.insert(this.h.zombies.length - 1, spot.x, spot.z); // S3
    this.h.syncHud();
    this.h.showToast(`🧟 Debug: spawn zombie ở (${Math.round(spot.x)}, ${Math.round(spot.z)})`);
  }

  /** Debug: remove every zombie (clean slate for map-dot / combat tests).
   *  Removes them from the array outright — no corpses left lying around.
   *  They only come back on the next zone load. */
  debugClearZombies(): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới xóa zombie!'); return; }
    const n = this.h.zombies.length;
    this.h.zombies.length = 0;
    // S3: mảng bị xóa sạch → index cũ bỏ hết.
    this.h.zombieIndex.clear();
    this.h.zombieIndexLen = 0;
    this.h.zombieAi.resetZombieStates();
    this.h.syncHud();
    this.h.showToast(`🧟 Debug: đã xóa ${n} zombie`);
  }

  /** Debug: step into the nearest house — opens its door (and clears any
   *  planks on it) then places the player just inside the doorway, so the
   *  cutaway/interior can be checked without steering through the door by
   *  hand. The door normal is centroid-based, so on concave houses it can
   *  point inward: try both sides and keep the first spot that is both
   *  unblocked and inside the house polygon. */
  debugEnterNearestHouse(): void {
    if (this.h.gamePhase !== 'playing' || !this.h.currentMap) { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới vào nhà!'); return; }
    const map = this.h.currentMap;
    let best: { bIdx: number; dist: number } | null = null;
    for (const r of [2, 4, 8]) {
      for (const bIdx of this.h.nearbyBuildingIds(this.h.player.x, this.h.player.z, r)) {
        const d = distToDoorOpening(this.h.player.x, this.h.player.z, this.h.interiorMgr.getDoor(map, bIdx));
        if (!best || d < best.dist) best = { bIdx, dist: d };
      }
      if (best) break;
    }
    if (!best) { this.h.showToast('⚠️ Debug: không có nhà nào gần đây!'); return; }
    const bIdx = best.bIdx;
    const door = this.h.interiorMgr.getDoor(map, bIdx);
    this.h.interiorMgr.openDoors.add(bIdx);
    this.h.interiorMgr.barricades.delete(bIdx);
    this.h.zombieAi.setDoorPlanks(bIdx, 0);
    const b = map.buildings[bIdx];
    let spot: { x: number; z: number } | null = null;
    outer: for (const depth of [1.5, 1.0, 2.2, 2.8]) {
      for (const sign of [-1, 1]) {
        const x = door.mid.x + door.nx * sign * depth;
        const z = door.mid.y + door.ny * sign * depth;
        if (pointInPoly(x, z, b.poly) && !this.h.isPlayerBlocked(map, x, z)) { spot = { x, z }; break outer; }
      }
    }
    if (!spot) { this.h.showToast('⚠️ Debug: cửa đã mở nhưng không tìm được chỗ đứng trong nhà!'); return; }
    this.h.drivingVehicle = null;
    this.h.player.x = spot.x; this.h.player.z = spot.z;
    this.h.playerGroup.position.set(this.h.player.x, 0, this.h.player.z);
    this.h.cam.targetX = this.h.player.x; this.h.cam.targetZ = this.h.player.z;
    this.h.interiorMgr.refreshNearbyDoors(map, this.h.player.x, this.h.player.z, this.h.nearbyBuildingIds(this.h.player.x, this.h.player.z, 2), true);
    this.h.syncHud();
    this.h.showToast(`🏠 Debug: vào ${buildingDisplayName(b)} (cửa đã mở)`);
  }

  /** Debug: give an item from the 3D catalog. The id comes from a <select>
   *  built from ITEMS, so it always exists; the guard is for safety.
   *  addItem() still enforces the carry-weight cap as a backstop, but
   *  loop10-feedback (d): the pre-check below toasts the EXACT reason
   *  first (which item + how heavy + how much room is left) — before,
   *  an overweight give failed silently inside addItem's generic
   *  toast (and the old toast even showed the current weight, which
   *  looked under the cap). The pouch cap rule mirrors addItem: a
   *  first leather pouch raises the cap BEFORE the fit check. */
  debugGiveItem(id: string, qty: number): void {
    if (this.h.gamePhase !== 'playing') { this.h.showToast('⚠️ Debug: bắt đầu chơi rồi mới cho đồ!'); return; }
    const def = this.h.items[id];
    if (!def) { this.h.showToast(`⚠️ Debug: không có item '${id}' trong catalog 3D!`); return; }
    if (!Number.isFinite(qty) || qty < 1) { this.h.showToast('⚠️ Debug: nhập số lượng >= 1!'); return; }
    const n = Math.floor(qty);
    const cap = id === 'leather_pouch' && this.h.countItem('leather_pouch') === 0
      ? this.h.state.maxWeight + LEATHER_POUCH_BONUS_KG : this.h.state.maxWeight;
    if (!fitsWeight(this.h.totalWeight(), def.weight * n, cap)) {
      this.h.showToast(debugGiveOverweightText(def.name, n, def.weight, this.h.totalWeight(), cap));
      return;
    }
    if (!this.h.addItem(id, Math.floor(qty))) return; // backstop: addItem toasts the reason (overweight)
    this.h.syncHud();
    this.h.showToast(`🎒 Debug: cho ${n}× ${def.name}`);
  }


  debugBuildPanel(): void {
    const panel = document.createElement('div');
    panel.id = 'debug-panel';
    panel.innerHTML = `
      <div class="dbg-head"><span>🐛 DEBUG <small>?debug=1</small></span><button type="button" id="debug-collapse" title="Thu gọn">–</button></div>
      <div class="dbg-body" id="debug-body">
        <div class="dbg-sec">📍 Teleport</div>
        <div class="dbg-row">
          <input id="debug-tp-x" type="number" placeholder="X" />
          <input id="debug-tp-z" type="number" placeholder="Z" />
          <button type="button" class="dbg-btn" id="debug-tp-go">Đi →</button>
        </div>
        <div class="dbg-grid" id="debug-presets"></div>
        <div class="dbg-sec">🕐 Đặt giờ</div>
        <div class="dbg-row" id="debug-times"></div>
        <div class="dbg-sec">🧊 Đóng băng time</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-freeze-time">Đóng băng time: TẮT</button>
        </div>
        <div class="dbg-sec">📅 Đặt ngày</div>
        <div class="dbg-row">
          <input id="debug-day" type="number" placeholder="Ngày" min="1" />
          <button type="button" class="dbg-btn" id="debug-day-go">Nhảy tới</button>
        </div>
        <div class="dbg-sec">🌦️ Thời tiết</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-weather-sun">☀️ Nắng</button>
          <button type="button" class="dbg-btn" id="debug-weather-rain">🌧️ Mưa</button>
        </div>
        <div class="dbg-sec">🏠 Vào nhà</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-enter-house">Vào nhà gần nhất</button>
        </div>
        <div class="dbg-sec">🧟 Zombie</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-spawn-zombie">Spawn zombie gần</button>
          <button type="button" class="dbg-btn" id="debug-clear-zombies">Xóa hết zombie</button>
        </div>
        <div class="dbg-sec">🎒 Cho đồ</div>
        <div class="dbg-row">
          <select id="debug-item"></select>
          <input id="debug-item-qty" type="number" value="1" min="1" />
          <button type="button" class="dbg-btn" id="debug-item-give">Cho</button>
        </div>
        <div class="dbg-sec">🛡️ Chế độ</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-god">God mode: TẮT</button>
          <button type="button" class="dbg-btn" id="debug-freeze">Đóng băng zombie: TẮT</button>
        </div>
        <div class="dbg-sec">⏩ Tua nhanh</div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-speed-1">⏱️ 1x</button>
          <button type="button" class="dbg-btn" id="debug-speed-10">⏱️ 10x</button>
          <button type="button" class="dbg-btn" id="debug-speed-60">⏱️ 60x</button>
        </div>
        <div class="dbg-row">
          <button type="button" class="dbg-btn" id="debug-next-broadcast">📻 Tới mốc phát sóng</button>
          <button type="button" class="dbg-btn" id="debug-burn-fires">🔥 Đốt hết lửa trại</button>
          <button type="button" class="dbg-btn" id="debug-next-day">📅 Qua 1 ngày</button>
        </div>
        <div class="dbg-pos" id="debug-pos"></div>
        <button type="button" class="dbg-close" id="debug-close">❌ Tắt debug (mở lại bằng ?debug=1)</button>
      </div>`;
    document.body.appendChild(panel);
    this.panelEl = panel;

    const body = panel.querySelector<HTMLElement>('#debug-body')!;
    panel.querySelector('#debug-collapse')!.addEventListener('click', () => {
      const hidden = body.style.display === 'none';
      body.style.display = hidden ? 'block' : 'none';
      (panel.querySelector('#debug-collapse') as HTMLButtonElement).textContent = hidden ? '–' : '+';
    });
    panel.querySelector('#debug-close')!.addEventListener('click', () => {
      panel.style.display = 'none';
      this.h.showToast('🐛 Đã tắt panel debug — tải lại trang với ?debug=1 để mở lại.');
    });

    const presetsEl = panel.querySelector('#debug-presets')!;
    for (const p of DEBUG_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'dbg-btn'; b.textContent = p.label;
      b.addEventListener('click', () => p.run(this));
      presetsEl.appendChild(b);
    }
    const timesEl = panel.querySelector('#debug-times')!;
    for (const h of DEBUG_TIMES) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'dbg-btn'; b.textContent = `${String(h).padStart(2, '0')}:00`;
      b.addEventListener('click', () => this.debugSetTime(h));
      timesEl.appendChild(b);
    }
    panel.querySelector('#debug-tp-go')!.addEventListener('click', () => {
      const x = Number((panel.querySelector('#debug-tp-x') as HTMLInputElement).value);
      const z = Number((panel.querySelector('#debug-tp-z') as HTMLInputElement).value);
      if (!Number.isFinite(x) || !Number.isFinite(z)) { this.h.showToast('⚠️ Debug: nhập số X và Z!'); return; }
      void this.debugTeleport(this.h.state.zoneSlug, x, z, `(${x}, ${z})`);
    });
    const godBtn = panel.querySelector('#debug-god') as HTMLButtonElement;
    godBtn.addEventListener('click', () => {
      debugFlags.god = !debugFlags.god;
      godBtn.textContent = `God mode: ${debugFlags.god ? 'BẬT' : 'TẮT'}`;
      godBtn.classList.toggle('on', debugFlags.god);
      this.h.showToast(debugFlags.god ? '🛡️ Debug: God mode BẬT (không mất máu/đói/khát/mệt)' : '🛡️ Debug: God mode TẮT');
    });
    const freezeBtn = panel.querySelector('#debug-freeze') as HTMLButtonElement;
    freezeBtn.addEventListener('click', () => {
      debugFlags.freezeZombies = !debugFlags.freezeZombies;
      freezeBtn.textContent = `Đóng băng zombie: ${debugFlags.freezeZombies ? 'BẬT' : 'TẮT'}`;
      freezeBtn.classList.toggle('on', debugFlags.freezeZombies);
      this.h.showToast(debugFlags.freezeZombies ? '🧊 Debug: zombie đóng băng' : '🧊 Debug: zombie hoạt động lại');
    });
    const freezeTimeBtn = panel.querySelector('#debug-freeze-time') as HTMLButtonElement;
    freezeTimeBtn.addEventListener('click', () => {
      debugFlags.freezeTime = !debugFlags.freezeTime;
      freezeTimeBtn.textContent = `Đóng băng time: ${debugFlags.freezeTime ? 'BẬT' : 'TẮT'}`;
      freezeTimeBtn.classList.toggle('on', debugFlags.freezeTime);
      this.h.showToast(debugFlags.freezeTime ? '⏸️ Debug: đồng hồ đóng băng (kết hợp đặt giờ để giữ ánh sáng)' : '▶️ Debug: đồng hồ chạy lại');
    });
    panel.querySelector('#debug-day-go')!.addEventListener('click', () => {
      const n = Number((panel.querySelector('#debug-day') as HTMLInputElement).value);
      this.debugSetDay(n);
    });
    panel.querySelector('#debug-weather-sun')!.addEventListener('click', () => this.debugSetWeather(false));
    panel.querySelector('#debug-weather-rain')!.addEventListener('click', () => this.debugSetWeather(true));
    panel.querySelector('#debug-enter-house')!.addEventListener('click', () => this.debugEnterNearestHouse());
    panel.querySelector('#debug-spawn-zombie')!.addEventListener('click', () => this.debugSpawnZombieNear());
    panel.querySelector('#debug-clear-zombies')!.addEventListener('click', () => this.debugClearZombies());
    const speedBtns: [number, string][] = [[1, '#debug-speed-1'], [10, '#debug-speed-10'], [60, '#debug-speed-60']];
    for (const [spd, sel] of speedBtns) {
      const b = panel.querySelector(sel) as HTMLButtonElement;
      b.classList.toggle('on', debugFlags.clockSpeed === spd);
      b.addEventListener('click', () => {
        debugFlags.clockSpeed = spd;
        for (const [s2, sel2] of speedBtns) (panel.querySelector(sel2) as HTMLButtonElement).classList.toggle('on', s2 === spd);
        this.h.showToast(`⏩ Debug: tốc độ đồng hồ ${spd}x`);
        this.debugRefreshPos();
      });
    }
    panel.querySelector('#debug-next-broadcast')!.addEventListener('click', () => {
      this.advanceClockNatural(this.h.minutesToNextBroadcastSlot(this.h.state.gameMinutes));
      this.h.showToast('📻 Debug: đã tới mốc phát sóng kế tiếp');
    });
    panel.querySelector('#debug-burn-fires')!.addEventListener('click', () => this.debugBurnOutCampfires());
    panel.querySelector('#debug-next-day')!.addEventListener('click', () => this.debugNextDay());
    const itemSel = panel.querySelector('#debug-item') as HTMLSelectElement;
    for (const def of Object.values(this.h.items)) {
      const opt = document.createElement('option');
      opt.value = def.id; opt.textContent = def.name;
      itemSel.appendChild(opt);
    }
    panel.querySelector('#debug-item-give')!.addEventListener('click', () => {
      const id = itemSel.value;
      const qty = Number((panel.querySelector('#debug-item-qty') as HTMLInputElement).value);
      this.debugGiveItem(id, qty);
    });
  }

  /** Debug: position readout in the panel (called from syncHud). */
  debugRefreshPos(): void {
    if (!this.panelEl) return;
    const el = this.panelEl.querySelector('#debug-pos');
    if (!el) return;
    const hh = String(Math.floor(this.h.state.gameMinutes / 60) % 24).padStart(2, '0');
    const mm = String(Math.floor(this.h.state.gameMinutes % 60)).padStart(2, '0');
    el.textContent = `${this.h.zoneName(this.h.state.zoneSlug)} · (${Math.round(this.h.player.x)}, ${Math.round(this.h.player.z)}) · Ngày ${this.h.state.day} ${hh}:${mm} · Time ${debugFlags.freezeTime ? '🧊 ĐÓNG BĂNG' : '▶️ chạy'} · ${this.h.fxMgr.raining ? '🌧️ Mưa' : '☀️ Nắng'} · God ${debugFlags.god ? 'BẬT' : 'TẮT'} · Freeze ${debugFlags.freezeZombies ? 'BẬT' : 'TẮT'}`;
    }
}
