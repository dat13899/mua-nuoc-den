// Sim context 3D (S10d — bước con cuối của S10).
// Thuần (không THREE/DOM): 1 struct gom mọi state dùng chung mà các
// system nhận thay vì đọc ~100 `let` toàn cục rải rác trong main3d.
// - Object ổn định (state, player, inv, combat, zombieSim, manager)
//   giữ tham chiếu trực tiếp — cùng 1 object, không copy.
// - Binding bị gán lại (currentMap, zombies, dogs, farmPlots,
//   forageTraps, rainBarrels, radio, noiseEvents) đọc qua getter —
//   main3d dựng literal với `get`, loadZone gán lại mảng mới thì sim
//   vẫn thấy đúng (mẫu host S8: getter đọc state sống lúc gọi).
// - Số vô hướng chia sẻ với save/load (farmLastDay, version...) đọc
//   và ghi qua get/set trên cùng `let` của main3d.
// - main3d là nơi duy nhất dựng Sim (sau khi mọi system đã có); các
//   system mới nhận `sim` thay vì từng getter riêng lẻ.
import type { GameMap } from '../mapData';
import type { Combat3D } from './combat3d';
import type { DogState } from './dog3d';
import type { CatState } from './cat3d';
import type { ChickenState3D, CoopState3D } from './chicken3d';
import type { Plot3D } from './farming3d';
import type { Trap3D } from './forage3d';
import type { Inventory3D } from './inventory3d';
import type { Coop3DManager } from './mobileAndCoop3d';
import type { Interior3DManager } from './interior3d';
import type { RadioState3D } from './radio3d';
import type { SurvivorState3D } from './survivor3d';
import type { RainBarrel3D } from './rainbarrel3d';
import type { DryingRack3D } from './preserve3d';
import type { ElectricFence3D, SpikePit3D } from './traps23d';
import type { SpatialIndex } from './spatial3d';
import type { LivingWorld3D } from './world3d';
import type { SimZombie, ZombieSim3D } from './zombieSim3d';

/** Những field của `state` (main3d) mà các system đọc — structural,
// main3d.state thỏa interface này mà không cần import main3d. */
export interface SimState {
  day: number;
  gameMinutes: number;
  zoneSlug: string;
  currentBuilding: number;
  hp: number;
  kills: number;
}

/** Vị trí người chơi — `player` trong main3d (object const, mutate
 *  tại chỗ nên tham chiếu không bao giờ stale). */
export interface SimPlayer {
  x: number;
  z: number;
  yaw: number;
}

/** 1 tiếng động lớn trong frame (súng, nổ...) — thú hoang nghe rồi
 *  worldSim xóa sau worldMgr.update. */
export interface SimNoiseEvent {
  x: number;
  z: number;
  radius: number;
}

/** FX manager — world tick chỉ cần cờ mưa live (không roll mới). */
export interface SimFx {
  raining: boolean;
}

/** Toàn bộ state dùng chung của 1 ván chơi. Getter/setter trỏ về
 *  `let` trong main3d nên save fragment (S8) và system cùng đọc
 *  1 nguồn sự thật — không có bản copy thứ hai để lệch nhau. */
export interface Sim {
  readonly state: SimState;
  readonly player: SimPlayer;
  /** Map quận hiện tại (null trong lúc loadZone đổi quận). */
  readonly currentMap: GameMap | null;
  /** Tầng hiện tại của người chơi (0 = mặt đất). */
  readonly playerFloor: number;
  /** Mảng zombie sống (loadZone gán lại mảng mới — đọc qua getter). */
  readonly zombies: SimZombie[];
  /** Chó (thuần + hoang) trong thế giới. */
  readonly dogs: DogState[];
  /** Mèo (thuần + hoang) trong thế giới. */
  readonly cats: CatState[];
  /** Gà (thuần + hoang) trong thế giới — gà thuần KHÔNG đi theo
   *  qua quận (ở lại chuồng/quận của nó, khác chó/mèo). */
  readonly chickens: ChickenState3D[];
  /** Chuồng gà đã đặt (theo quận). */
  readonly coops: CoopState3D[];
  /** Luống rau theo quận. */
  readonly farmPlots: Plot3D[];
  /** Bẫy theo quận. */
  readonly forageTraps: Trap3D[];
  /** Thùng mưa theo quận. */
  readonly rainBarrels: RainBarrel3D[];
  /** Giá phơi theo quận (đợt 5-preserve; loadZone gán lại). */
  readonly dryingRacks: DryingRack3D[];
  /** Hố gai theo quận (đợt 6-traps2; loadZone gán lại). */
  readonly spikePits: SpikePit3D[];
  /** Hàng rào điện theo quận (đợt 6-traps2; loadZone gán lại). */
  readonly electricFences: ElectricFence3D[];
  /** Radio (trạng thái sóng/trực thăng; loadZone gán lại). */
  readonly radio: RadioState3D;
  /** Đài người sống sót (đợt 3 loop3-survivor; loadZone gán lại). */
  readonly survivor: SurvivorState3D;
  /** Tiếng động lớn trong frame này (worldMgr.update tiêu thụ). */
  readonly noiseEvents: SimNoiseEvent[];
  /** Xóa tiếng động sau worldMgr.update (1 phát súng không đánh
   *  thức thú mãi). */
  clearNoiseEvents(): void;
  /** Túi đồ người chơi (S10a). */
  readonly inv: Inventory3D;
  /** Combat (S10b): đánh/chém/cắn/báo động. */
  readonly combat: Combat3D;
  /** Sim zombie (S10c): tier AI + meta-population tick. */
  readonly zombieSim: ZombieSim3D;
  /** Index zombie sống (S3) — query theo ô thay vì quét mảng. */
  readonly zombieIndex: SpatialIndex;
  /** Thế giới sống: NPC/thú/trực thăng (ôm THREE, giữ tham chiếu). */
  readonly worldMgr: LivingWorld3D;
  /** Hiệu ứng thế giới: mưa/lửa/máy phát (chỉ đọc cờ mưa ở đây). */
  readonly fxMgr: SimFx;
  /** Nội thất: cửa/ván/cầu thang. */
  readonly interiorMgr: Interior3DManager;
  /** Co-op: tick đồng đội. */
  readonly coopMgr: Coop3DManager;
  /** Ngày cuối luống đã tick (save field farmLastDay, S8). */
  farmLastDay: number;
  /** Ngày cuối bẫy đã tick (save field, qua host forage). */
  trapLastDay: number;
  /** Mốc phút game cuối thùng mưa đã hứng (save/load + reset). */
  barrelLastAbsMin: number;
  /** Version tăng khi luống/bẫy/thùng/chó đổi (refresh mesh). */
  farmVersion: number;
  trapVersion: number;
  barrelVersion: number;
  /** Version tăng khi giá phơi đổi (refresh mesh). */
  rackVersion: number;
  /** Version tăng khi hố gai / hàng rào điện đổi (refresh mesh). */
  trap2Version: number;
  dogVersion: number;
  catVersion: number;
  chickenVersion: number;
  /** Chó đang mở modal (null khi không mở). */
  activeDog: DogState | null;
  /** Mèo đang mở modal (null khi không mở). */
  activeCat: CatState | null;
  /** Gà đang mở modal (null khi không mở). */
  activeChicken: ChickenState3D | null;
  /** Chuồng đang mở modal (null khi không mở). */
  activeCoop: CoopState3D | null;
}
