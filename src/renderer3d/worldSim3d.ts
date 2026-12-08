// World sim 3D (S10d — bước con cuối của S10 Sim context).
// Thuần (không THREE/DOM): các tick thế giới chạy mỗi frame trong
// `animate` — dời nguyên vẹn từ main3d.ts. Mọi thứ thuộc về thế
// giới game (mảng, store, manager, đồng hồ ngày) đi qua `Sim`
// (sim3d.ts); mọi thứ chạm THREE/DOM/sfx/modal/save đi qua
// `WorldSimHost` — module không import main3d, main3d giữ 1
// instance `worldSim` + host nối vào. Render (mesh lửa trại,
// prompt, vòng zombie, camera, HUD) Ở LẠI main3d — S11 dọn sau.
// Accumulator chỉ tick này dùng (trickle thú, kéo trực thăng)
// sống trong class, reset qua reset() khi chơi mới.
/** Q16 (áp lại sau rebase lên master Q16): scratch tái dùng cho
 *  queryRadius NPC bắn — 1 mảng riêng cho callback này, không
 *  lồng với query khác nên không sợ ghi đè. */
const npcQueryScratch: number[] = [];
import { polyBBox } from '../iso';
import { absoluteGameMinutes } from './medical3d';
import {
  ANIMALS3D, ANIMAL_NAME_3D, isAnimalNightHour3D,
  pickAnimalSpawn3D, rabbitCountForDay3D,
  type AnimalKind3D,
} from './animals3d';
import { DOG3D, cancelFetch3D, tickDog3D, tickDogFetch3D, type DogState, type TickDogEvents3D } from './dog3d';
import { CAT3D, tickCat3D, type CatState, type TickCatEvents3D } from './cat3d';
import { CHICKEN3D, tickChicken3D, type ChickenState3D, type TickChickenEvents3D } from './chicken3d';
import { advancePlots, isMature3D, type Plot3D } from './farming3d';
import {
  advanceTraps, tickTrapDay, TRAP_KIND_NAME_3D,
  trapAnimalById3D, type Trap3D,
} from './forage3d';
import { tickRainBarrels } from './rainbarrel3d';
import { ageBarrelTaints } from './boilwater3d';
import { RADIO3D } from './radio3d';
import { stormBarrelFillMult, stormWillHappen } from './siege3d';
import type { Sim } from './sim3d';

/** Những gì tick thế giới cần từ main3d (THREE/DOM/sfx/modal/
// save) — host tạo 1 lần ở boot, gọi xuyên suốt ván chơi. */
export interface WorldSimHost {
  showToast(msg: string): void;
  /** Cấp Sinh tồn hiệu dụng (skill + trait Dân dã) cho roll bẫy/luống. */
  survivalLevel(): number;
  /** Bonus vị trí bẫy: bonus điểm đặt + mật độ thú sống quanh đó. */
  trapSite(t: Trap3D): { siteBonus: number; animalBonus: number };
  /** Bẫy gần người chơi nhất trong tầm (để roll khi tới gần). */
  nearestTrap(maxD: number): Trap3D | null;
  /** Có nhà chắn tại (x, z) — grid nhà trong main3d. */
  hitBuilding(x: number, z: number): boolean;
  /** Có nước tại (x, z) — cho isBlocked của chó. */
  inWater(x: number, z: number): boolean;
  /** Điểm spawn thú có hợp lệ: cỏ + không nước + không nhà. */
  animalSpawnOk(x: number, z: number): boolean;
  /** Vệt đạn NPC bắn (THREE line) — render ở main3d. */
  spawnTracer(ax: number, az: number, bx: number, bz: number): void;
  /** Vẽ lại mesh luống / bẫy / thùng sau khi tick đổi store. */
  refreshPlotMeshes(): void;
  refreshTrapVisuals(): void;
  refreshBarrelVisuals(): void;
  /** Âm thanh chó sủa / chó bị cắn. */
  playBark(): void;
  playHurt(): void;
  /** Âm thanh mèo kêu meo meo (cảnh báo lặng, không kéo zombie). */
  playMeow(): void;
  /** Âm thanh gà cục tác (kéo zombie 10m — nhỏ hơn chó sủa). */
  playCluck(): void;
  /** Xóa mesh chó (chết / đổi quận) + đồng bộ mesh chó mỗi frame. */
  removeDogMesh(id: number): void;
  syncDogMesh(d: DogState, elapsed: number): void;
  /** Xóa mesh mèo (chết / đổi quận) + đồng bộ mesh mèo mỗi frame. */
  removeCatMesh(id: number): void;
  syncCatMesh(c: CatState, elapsed: number): void;
  /** Xóa mesh gà (chết / đổi quận) + đồng bộ mesh gà mỗi frame. */
  removeChickenMesh(id: number): void;
  syncChickenMesh(c: ChickenState3D, elapsed: number): void;
  /** Mèo bắt được chuột: giao 1 Thịt tươi cho người chơi ('player')
   *  hoặc túi đầy nên mèo tự ăn ('full'). */
  deliverCatch(c: CatState): 'player' | 'full';
  /** Tên hiển thị của món đồ (catalog ITEMS trong main3d). */
  itemName(id: string): string;
  /** loop13-dogfetch: chó lấy 1 món nhẹ từ nguồn loot ngoài trời
   *  (xác/thùng): host roll + trừ khỏi nguồn + cho vào túi chó +
   *  lưu save. Trả id món đã lấy, null khi không lấy được. */
  fetchTake(d: DogState, key: string): string | null;
  /** loop13-dogfetch: giao món chó mang về cho người chơi:
   *  'player' = vào túi người (host trừ khỏi túi chó), 'bag' =
   *  túi người đầy, món ở lại túi chó. */
  deliverFetch(d: DogState, itemId: string): 'player' | 'bag';
  closeAllModals(): void;
  syncHud(): void;
  saveGame(silent?: boolean): void;
}

export class WorldSim {
  /** Giây thực kể từ lần trickle thú trước (respawn 1 con/30s). */
  private animalTrickleT = 0;
  /** Tích lũy kéo trực thăng (~1s/kéo) + trực thăng vừa bay đi. */
  private heliPullAcc = 0;
  private heliWasActive = false;

  constructor(
    private readonly sim: Sim,
    private readonly host: WorldSimHost,
  ) {}

  /** Chơi mới: accumulator tick về 0 (trực thăng/thú không thừa
   *  hưởng nhịp của nhân vật cũ). */
  reset(): void {
    this.animalTrickleT = 0;
    this.heliPullAcc = 0;
    this.heliWasActive = false;
  }

  /** Phút game tuyệt đối (ngày × 1440 + phút trong ngày). */
  private nowAbsMin(): number {
    return absoluteGameMinutes(this.sim.state.day, this.sim.state.gameMinutes);
  }

  /** Luống trong quận hiện tại (save cũ thiếu zone = quận hiện tại). */
  private plotsHere(): Plot3D[] {
    return this.sim.farmPlots.filter((p) => (p.zone ?? this.sim.state.zoneSlug) === this.sim.state.zoneSlug);
  }

  /** loop1-farming: crops grow by whole days; catches natural
   *  rollover, sleep +4h and debug day jumps alike. */
  tickFarmDays(): void {
    if (!this.sim.currentMap || this.sim.state.day <= this.sim.farmLastDay) return;
    const days = this.sim.state.day - this.sim.farmLastDay;
    advancePlots(this.sim.farmPlots, days, this.sim.fxMgr.raining, this.host.survivalLevel());
    this.sim.farmLastDay = this.sim.state.day;
    this.sim.farmVersion++;
    this.host.refreshPlotMeshes();
    const ripe = this.plotsHere().filter(isMature3D).length;
    if (ripe > 0) this.host.showToast(`🌱 Có ${ripe} luống rau đã chín — về thu hoạch!`);
  }

  /** loop4-forage: traps roll their daily check on day change.
   *  Traps in other zones roll too — a trap keeps working while
   *  the player is away. */
  tickTrapDays(): void {
    if (!this.sim.currentMap || this.sim.state.day <= this.sim.trapLastDay) return;
    const days = this.sim.state.day - this.sim.trapLastDay;
    const caught = advanceTraps(this.sim.forageTraps, days, this.sim.state.day, this.host.survivalLevel(), (t) => this.host.trapSite(t), Math.random);
    this.sim.trapLastDay = this.sim.state.day;
    if (caught.length > 0) {
      this.sim.trapVersion++;
      this.host.refreshTrapVisuals();
      for (const t of caught) this.host.showToast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã dính ${trapAnimalById3D(t.caught!).name}! Quay lại thu hoạch [E].`);
    }
  }

  /** A trap whose daily check is due rolls the moment the player
   *  walks up to it (so a trap placed yesterday catches when you
   *  come back to check it, not only at midnight). */
  checkTrapOnApproach(t: Trap3D): void {
    if (t.caught || !t.bait || t.lastCheckDay >= this.sim.state.day) return;
    const caught = tickTrapDay([t], this.sim.state.day, this.host.survivalLevel(), (tt) => this.host.trapSite(tt), Math.random);
    if (caught.length > 0) {
      this.sim.trapVersion++;
      this.host.refreshTrapVisuals();
      this.host.showToast(`🪤 ${TRAP_KIND_NAME_3D[t.kind]} đã dính ${trapAnimalById3D(t.caught!).name}! Bấm [E] thu hoạch.`);
    }
  }

  /** loop6-rainbarrel: barrels fill from the elapsed game time
   *  while it rains (live fxMgr.raining — no fresh roll). Đợt 4-
   *  boilwater: nước trong thùng bẩn dần theo thời gian NGAY CẢ
   *  KHI KHÔNG MƯA (ứ đọng), nên lão hóa taint chạy trước và
   *  không phụ thuộc mưa; chỉ phần hứng nước mới cần mưa. */
  tickRainBarrelsHere(): void {
    if (!this.sim.currentMap) return;
    const now = this.nowAbsMin();
    if (this.sim.barrelLastAbsMin <= 0) { this.sim.barrelLastAbsMin = now; return; }
    const elapsedMin = Math.max(0, Math.min(now - this.sim.barrelLastAbsMin, 2 * 24 * 60));
    this.sim.barrelLastAbsMin = now;
    if (elapsedMin <= 0) return;
    ageBarrelTaints(this.sim.rainBarrels, elapsedMin / 60);
    if (!this.sim.fxMgr.raining) return;
    const before = this.sim.rainBarrels.reduce((s, b) => s + Math.floor(b.water), 0);
    // loop7-siege: thùng mưa hứng nhanh gấp đôi trong siêu bão (+8/giờ).
    tickRainBarrels(this.sim.rainBarrels, elapsedMin / 60, true, stormBarrelFillMult(stormWillHappen(this.sim.state.day)));
    const after = this.sim.rainBarrels.reduce((s, b) => s + Math.floor(b.water), 0);
    if (after !== before) {
      this.sim.barrelVersion++;
      this.host.refreshBarrelVisuals();
    }
  }

  /** Respawn trickle (loop6-animals): every 30 real seconds, top
   *  the population back up — one rabbit when below the day's
   *  target, or one lone doe when the herd is entirely gone
   *  (wiped out by the player). New animals appear on grass at
   *  least 60 m from the player (out of sight, like the zombie
   *  respawn trickle's 60 m). */
  private trickleAnimals(): void {
    const map = this.sim.currentMap;
    if (!map) return;
    const live = this.sim.worldMgr.animals.filter((a) => a.alive);
    const rabbits = live.filter((a) => a.kind === 'rabbit').length;
    const deer = live.filter((a) => a.kind !== 'rabbit').length;
    const wantRabbit = rabbits < rabbitCountForDay3D(this.sim.state.day);
    const wantDoe = deer === 0;
    if (!wantRabbit && !wantDoe) return;
    const grassPolys = (map.landuse ?? []).filter((lu) => lu.kind === 'park' || lu.kind === 'grass');
    if (grassPolys.length === 0) return;
    const spot = pickAnimalSpawn3D(() => {
      const lu = grassPolys[Math.floor(Math.random() * grassPolys.length)];
      const bb = polyBBox(lu.poly);
      return { x: bb.minX + Math.random() * (bb.maxX - bb.minX), z: bb.minY + Math.random() * (bb.maxY - bb.minY) };
    }, (x, z) => this.host.animalSpawnOk(x, z),
    this.sim.player.x, this.sim.player.z, ANIMALS3D.respawnMinPlayerDist);
    if (!spot) return;
    if (wantRabbit) this.sim.worldMgr.spawnAnimal('rabbit', spot.x, spot.z);
    else this.sim.worldMgr.spawnAnimal('deer', spot.x, spot.z, { sex: 'doe' });
  }

  /** 1 frame thế giới sống: NPC/thú/trực thăng (worldMgr) +
   *  trickle thú + trực thăng kéo zombie + tick co-op. Gọi trong
   *  animate, đúng vị trí worldMgr.update cũ (sau lửa trại, trước
   *  lái xe/đi bộ). */
  tickFrame(dt: number, elapsed: number): void {
    const map = this.sim.currentMap;
    if (!map) return;
    this.sim.worldMgr.update(
      dt, elapsed, this.sim.player.x, this.sim.player.z, map,
      (x, z) => this.host.hitBuilding(x, z),
      (nx, nz, maxD) => {
        // S3: NPC bắn zombie gần nhất — tra index thay vì quét toàn
        // mảng; giữ `d < bd` (query trả `<= maxD`) nên zombie được
        // chọn giống hệt, kể cả biên (đúng maxD vẫn loại).
        let best: { x: number; z: number; hit: (dmg: number) => void } | null = null;
        let bd = maxD;
        for (const id of this.sim.zombieIndex.queryRadius(nx, nz, maxD, npcQueryScratch)) {
          const z = this.sim.zombies[id];
          if (!z?.alive) continue;
          const d = Math.hypot(z.x - nx, z.z - nz);
          if (d < bd) { bd = d; best = { x: z.x, z: z.z, hit: (dmg) => this.sim.combat.damage(z, dmg, 0, 0) }; }
        }
        return best;
      },
      (ax, az, bx, bz) => this.host.spawnTracer(ax, az, bx, bz),
      (x: number, z: number, r: number) => this.sim.combat.alert(x, z, r),
      // loop6-animals: night window + this frame's loud noises +
      // live zombies (animals flee zombies that wander close; a
      // gunshot wakes sleepers). Noises are consumed here, then
      // cleared so one shot does not wake animals forever.
      {
        isNight: isAnimalNightHour3D(Math.floor(this.sim.state.gameMinutes / 60) % 24),
        noises: this.sim.noiseEvents,
        zombies: this.sim.zombies,
        zombieIndex: this.sim.zombieIndex, // O1a: thú tra zombie đe dọa qua index, không quét toàn mảng
        day: this.sim.state.day,
        onFled: (kind: AnimalKind3D) => this.host.showToast(`👀 Có ${ANIMAL_NAME_3D[kind]} hoang gần đây!`),
      },
    );
    this.sim.clearNoiseEvents();
    // loop6-animals: respawn trickle (rabbits back to the day's
    // target, one doe when the herd is gone).
    this.animalTrickleT += dt;
    if (this.animalTrickleT >= ANIMALS3D.respawnIntervalSec) {
      this.animalTrickleT = 0;
      this.trickleAnimals();
    }
    // loop2-radio: trực thăng sâu — đang bay thì mỗi ~1s kéo zombie
    // trong 40m về phía người chơi (tiếng ồn 130m đã kéo xa hơn
    // trong world3d); vừa bay đi thì để lại nhóm nhỏ lảng vảng
    // quanh người chơi trong 6 giờ game (kéo nhẹ mỗi giờ ở trên).
    if (this.sim.worldMgr.heliActive) {
      this.heliPullAcc += dt;
      if (this.heliPullAcc >= 1) { this.heliPullAcc = 0; this.sim.combat.alert(this.sim.player.x, this.sim.player.z, RADIO3D.heliPullRadius); }
      this.heliWasActive = true;
    } else if (this.heliWasActive) {
      this.heliWasActive = false;
      this.sim.radio.heliLingerUntilAbsMin = this.nowAbsMin() + RADIO3D.heliLingerMin;
      for (let i = 0; i < 3; i++) {
        const a = (i * 2.39996) % (Math.PI * 2);
        this.sim.combat.alert(this.sim.player.x + Math.cos(a) * 10, this.sim.player.z + Math.sin(a) * 10, 60);
      }
      this.host.showToast('🚁 Trực thăng đã bay xa — nhưng vài con zombie vẫn lảng vảng quanh đây, cẩn thận!');
    }
    this.sim.coopMgr.tick(dt, this.sim.player.x, this.sim.player.z, this.sim.state.hp, this.sim.state.kills);
  }

  /** loop10-dog: chó đi theo / lang thang / bỏ chạy + sủa báo
   *  zombie + zombie cắn chó (chạy sau vòng zombie để alert của
   *  tiếng sủa tính trên vị trí zombie mới nhất). */
  tickDogs(dt: number, elapsed: number): void {
    const map = this.sim.currentMap;
    if (!map) return;
    const sim = this.sim;
    for (let i = sim.dogs.length - 1; i >= 0; i--) {
      const d = sim.dogs[i];
      if (!d.alive) {
        this.host.removeDogMesh(d.id);
        sim.dogs.splice(i, 1);
        sim.dogVersion++;
        continue;
      }
      if ((d.zone ?? sim.state.zoneSlug) !== sim.state.zoneSlug) continue;
      // PILLAR A4: chó KHÔNG leo cầu thang gỗ — người lên tầng thì
      // chó thuần CHỜ Ở CHÂN CẦU THANG tầng trệt (đi theo điểm chờ,
      // không theo lên); về tầng trệt thì đi theo lại như cũ. Chó
      // hoang không đi theo ai nên không bị ảnh hưởng.
      let followX = sim.player.x, followZ = sim.player.z;
      if (sim.playerFloor > 0 && d.tamed && sim.state.currentBuilding >= 0 && map) {
        const st = sim.interiorMgr.getStairwell(map, sim.state.currentBuilding);
        if (st) { followX = st.x; followZ = st.y; }
      }
      // loop13-dogfetch: chó đang đi lượm thì tickDogFetch3D lái
      // (đi tới nguồn → lấy đồ → mang về); sủa/cắn/chết vẫn chạy
      // như chó đi theo thường (bark/died xử lý chung dưới đây).
      // Lượm chỉ chạy khi chó còn thuần + người ở tầng trệt + cùng
      // quận với nguồn — không thì hủy lượm, về đi theo bình thường
      // (đồ đã lấy vẫn ở trong túi chó, không mất).
      let ev: TickDogEvents3D;
      let fetchEnded = false;
      if (d.fetch && d.tamed && sim.playerFloor === 0 && d.fetch.zone === sim.state.zoneSlug) {
        const fev = tickDogFetch3D(d, dt, {
          px: sim.player.x,
          pz: sim.player.z,
          zombies: sim.zombies,
          zombieIndex: sim.zombieIndex,
          isBlocked: (x, z) => this.host.hitBuilding(x, z) || this.host.inWater(x, z),
          takeFromSource: (dd, key) => this.host.fetchTake(dd, key),
          deliverToPlayer: (dd, itemId) => this.host.deliverFetch(dd, itemId),
          toast: (m) => this.host.showToast(m),
          itemName: (id) => this.host.itemName(id),
        });
        ev = fev;
        fetchEnded = fev.fetchEnded;
      } else {
        if (d.fetch) {
          const why = !d.tamed
            ? ''
            : sim.playerFloor > 0
              ? `🐕 ${d.name} không leo cầu thang được — hủy lượm.`
              : `🐕 ${d.name} đổi quận giữa chừng — hủy lượm.`;
          cancelFetch3D(d);
          if (why) this.host.showToast(why);
        }
        ev = tickDog3D(d, dt, {
          px: followX,
          pz: followZ,
          zombies: sim.zombies,
          zombieIndex: sim.zombieIndex, // O2a: chó tìm zombie gần nhất qua index, không quét toàn mảng
          isBlocked: (x, z) => this.host.hitBuilding(x, z) || this.host.inWater(x, z),
        });
      }
      if (ev.bark) {
        this.host.playBark();
        sim.combat.alert(d.x, d.z, DOG3D.barkPullRadius);
        this.host.showToast(`🐕 ${d.name} sủa! Có zombie trong ${DOG3D.barkRadius}m — tiếng sủa kéo zombie trong ${DOG3D.barkPullRadius}m tới!`);
      }
      if (ev.died) {
        const lost: string[] = [];
        for (const st of [...d.bag]) {
          let kept = 0;
          for (let k = 0; k < st.qty; k++) {
            if (sim.inv.add(st.id, 1)) kept++;
            else break;
          }
          if (kept < st.qty) lost.push(`${st.qty - kept}× ${this.host.itemName(st.id)}`);
        }
        this.host.showToast(`💀 ${d.name} đã chết — zombie cắn chết chó của bạn!${lost.length > 0 ? ` Đồ trong túi chó không mang hết được, mất: ${lost.join(', ')}.` : d.bag.length > 0 ? ' Đồ trong túi chó đã trả lại vào túi bạn.' : ''}`);
        this.host.playHurt();
        this.host.removeDogMesh(d.id);
        sim.dogs.splice(i, 1);
        sim.dogVersion++;
        if (sim.activeDog === d) {
          sim.activeDog = null;
          this.host.closeAllModals();
        }
        this.host.syncHud();
        this.host.saveGame(true);
        continue;
      }
      this.host.syncDogMesh(d, elapsed);
      // loop13-dogfetch: lần lượm vừa kết thúc (thành công / hủy /
      // hết giờ) thì lưu ngay — trạng thái fetch + cooldown không
      // chờ kỳ autosave 20s (lấy/giao đồ đã tự lưu trong host).
      if (fetchEnded) {
        sim.dogVersion++;
        this.host.saveGame(true);
      }
    }
  }

  /** Đợt 3 — mèo: mèo đi theo (lượn quanh người, LEO ĐƯỢC TẦNG
   *  TRÊN — khác chó chờ ở chân cầu thang) / lang thang / bỏ chạy
   *  + kêu meo meo báo zombie (KHÔNG kéo zombie tới, khác chó sủa)
   *  + bắt chuột mang về + zombie cắn mèo (chạy sau vòng zombie). */
  tickCats(dt: number, elapsed: number): void {
    const map = this.sim.currentMap;
    if (!map) return;
    const sim = this.sim;
    for (let i = sim.cats.length - 1; i >= 0; i--) {
      const c = sim.cats[i];
      if (!c.alive) {
        this.host.removeCatMesh(c.id);
        sim.cats.splice(i, 1);
        sim.catVersion++;
        continue;
      }
      if ((c.zone ?? sim.state.zoneSlug) !== sim.state.zoneSlug) continue;
      const ev: TickCatEvents3D = tickCat3D(c, dt, {
        px: sim.player.x,
        pz: sim.player.z,
        zombies: sim.zombies,
        zombieIndex: sim.zombieIndex, // O2a: mèo tìm zombie gần nhất qua index, không quét toàn mảng
        isBlocked: (x, z) => this.host.hitBuilding(x, z) || this.host.inWater(x, z),
        nowAbsMin: this.nowAbsMin(),
        rand: Math.random,
        deliverCatch: (cc) => this.host.deliverCatch(cc),
        toast: (m) => this.host.showToast(m),
      });
      if (ev.meow) {
        this.host.playMeow();
        this.host.showToast(`🐱 ${c.name} kêu meo meo! Có zombie trong ${CAT3D.meowRadius}m — nhưng tiếng mèo KHÔNG kéo zombie tới.`);
      }
      if (ev.died) {
        this.host.showToast(`💀 ${c.name} đã chết — zombie cắn chết mèo của bạn!`);
        this.host.playHurt();
        this.host.removeCatMesh(c.id);
        sim.cats.splice(i, 1);
        sim.catVersion++;
        if (sim.activeCat === c) {
          sim.activeCat = null;
          this.host.closeAllModals();
        }
        this.host.syncHud();
        this.host.saveGame(true);
        continue;
      }
      this.host.syncCatMesh(c, elapsed);
      // Mèo vừa bắt được chuột mang về thì lưu ngay (đồ đã vào
      // túi người qua host, không chờ kỳ autosave 20s).
      if (ev.caught) {
        sim.catVersion++;
        this.host.saveGame(true);
      }
    }
  }

  /** Đợt 5 — gà: gà ở chuồng / đi theo lỏng (không có chuồng) /
   *  lang thang / bỏ chạy + cục tác báo zombie (KÉO zombie 10m,
   *  nhỏ hơn chó sủa 30m) + zombie cắn gà (1 phát là chết). */
  tickChickens(dt: number, elapsed: number): void {
    const map = this.sim.currentMap;
    if (!map) return;
    const sim = this.sim;
    for (let i = sim.chickens.length - 1; i >= 0; i--) {
      const c = sim.chickens[i];
      if (!c.alive) {
        this.host.removeChickenMesh(c.id);
        sim.chickens.splice(i, 1);
        sim.chickenVersion++;
        continue;
      }
      if ((c.zone ?? sim.state.zoneSlug) !== sim.state.zoneSlug) continue;
      const ev: TickChickenEvents3D = tickChicken3D(c, dt, {
        px: sim.player.x,
        pz: sim.player.z,
        zombies: sim.zombies,
        zombieIndex: sim.zombieIndex, // O2a: gà tìm zombie gần nhất qua index, không quét toàn mảng
        isBlocked: (x, z) => this.host.hitBuilding(x, z) || this.host.inWater(x, z),
        nowAbsMin: this.nowAbsMin(),
        rand: Math.random,
        coopFor: (cc) => {
          if (cc.coopId == null) return null;
          const coop = sim.coops.find((k) => k.id === cc.coopId);
          return coop && coop.zone === sim.state.zoneSlug ? { x: coop.x, z: coop.z } : null;
        },
        toast: (m) => this.host.showToast(m),
      });
      if (ev.cluck) {
        this.host.playCluck();
        sim.combat.alert(c.x, c.z, CHICKEN3D.cluckPullRadius);
        this.host.showToast(`🐔 ${c.name} cục tác! Có zombie trong ${CHICKEN3D.cluckRadius}m — tiếng gà KÉO zombie trong ${CHICKEN3D.cluckPullRadius}m tới (nhỏ hơn chó sủa)!`);
      }
      if (ev.died) {
        this.host.showToast(`💀 ${c.name} đã chết — zombie cắn chết gà của bạn!`);
        this.host.playHurt();
        this.host.removeChickenMesh(c.id);
        sim.chickens.splice(i, 1);
        sim.chickenVersion++;
        if (sim.activeChicken === c) {
          sim.activeChicken = null;
          this.host.closeAllModals();
        }
        this.host.syncHud();
        this.host.saveGame(true);
        continue;
      }
      this.host.syncChickenMesh(c, elapsed);
    }
  }
}
