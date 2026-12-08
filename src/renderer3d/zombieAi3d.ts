// Zombie AI sâu cho bản 3D — nghe, điều tra, đập cửa/cửa sổ, bầy đàn.
// Pure TypeScript (không THREE, không DOM) để node-check được.
//
// Số liệu tham chiếu (Zomboid vanilla; gốc từ bản 2D cũ):
// - Bán kính tiếng ồn NOISE_RADIUS: swing 8, door 15, gunshot 60,
//   dismantle 20, break 25, car 25, crash 30, alarm 100 (m).
// - Nghe bước chân: shambler đi 8 / chạy 20m (SURVIVAL.zombieHearWalk/Run).
// - Ngửi máu: 5m thường, 12m khi người chơi chảy máu (không bị tường chặn).
// - Mất dấu sau 3s, đứng ngó 2.5s sau khi tới điểm điều tra, tới nơi < 2m.
// - Bầy di cư: 0.5 m/s, đổi đích mỗi 60–120s, đích mới trong 250m.
// - Cửa: ván 30 HP, cửa 100 HP (BARRICADE); 1 cú đập walker = 10 dmg
//   (3 cú vỡ 1 ván, 10 cú vỡ cửa); cửa sổ: 3 cú đập vỡ kính (12 dmg/cú).
// - Tầm nhìn 3D giữ nguyên như main3d cũ: 28m ngày / 16m đêm, cộng thêm
//   nón nhìn 120° + nhìn sau lưng 4m (theo 2D canSee/inSightCone).
// - Tốc độ đuổi giữ nguyên tốc độ spawn 3D (walker 3.0 / runner 5.2 /
//   brute 2.5 m/s), đêm ×1.18 (SURVIVAL.zombieNightSpeedMult); tốc độ
//   lang thang = 40% tốc độ đuổi, tốc độ điều tra = 80%.

import { footstepNoiseRadius3d, sightRange3d } from './stealth3d';
import type { SpatialIndex } from './spatial3d';

export type AiKind = 'walker' | 'runner' | 'brute';
export type AiState = 'wander' | 'chase' | 'investigate' | 'bangDoor' | 'bangWindow';

export interface AiZombieLike {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number; // tốc độ đuổi (m/s) — lấy từ tốc độ spawn 3D
  kind: AiKind;
  alive: boolean;
}

/** Bán kính tiếng ồn (m) — lấy từ NOISE_RADIUS 2D (src/zombies.ts). */
export const NOISE_RADIUS_3D = {
  swing: 8,
  door: 15,
  gunshot: 60,
  dismantle: 20,
  break: 25,
  car: 25,
  crash: 30,
  alarm: 100,
} as const;
export type NoiseKind3D = keyof typeof NOISE_RADIUS_3D;

export const ZAI = {
  /** Tầm nhìn 3D cũ, giữ nguyên: 28m ngày / 16m đêm. */
  sightDay: 28,
  sightNight: 16,
  /** Nón nhìn 120° (cos nửa góc = 0.5) + nhìn sau lưng 4m (2D). */
  sightConeCos: 0.5,
  rearSight: 4,
  /** Nghe bước chân người chơi (m) — 2D: đi 8 / chạy 20. */
  hearWalk: { walker: 8, runner: 10, brute: 8 } as Record<AiKind, number>,
  hearRun: { walker: 20, runner: 22, brute: 18 } as Record<AiKind, number>,
  /** Ngửi máu: 5m thường, 12m khi chảy máu (2D, xuyên tường). */
  smell: 5,
  smellBleeding: 12,
  /** Đêm nhanh hơn ×1.18 (2D SURVIVAL.zombieNightSpeedMult). */
  nightSpeedMult: 1.18,
  /** Mất dấu sau 3s không thấy/nghe/ngửi (2D POP.loseSightAfter). */
  loseSightAfter: 3,
  /** Đứng ngó 2.5s sau khi tới điểm điều tra (2D POP.investigateLook). */
  investigateLook: 2.5,
  /** Tới điểm điều tra khi còn < 2m (2D POP.investigateArrive). */
  investigateArrive: 2,
  /** Tốc độ lang thang / điều tra theo tỉ lệ tốc độ đuổi. */
  wanderSpeedFrac: 0.4,
  investigateSpeedFrac: 0.8,
  /** Đập cửa: 1 cú mỗi 1.1s (khớp atkCd cắn 1.1s của main3d). */
  bangInterval: 1.1,
  /** Sát thương 1 cú đập theo loại (walker = cắn 10 dmg 2D). */
  bangDmg: { walker: 10, runner: 10, brute: 20 } as Record<AiKind, number>,
  /** Ván 30 HP, cửa 100 HP (2D BARRICADE). */
  plankHp: 30,
  doorHp: 100,
  /** Cửa sổ: 36 HP, 12 dmg/cú → 3 cú vỡ kính (2D zombieAttackWindow). */
  windowHp: 36,
  windowBangDmg: 12,
  /** Tiếng đập cửa/kính vang xa 25m / 28m (2D break / smashed_glass). */
  bangNoise: 25,
  windowSmashNoise: 28,
  /** Bầy: 6 bầy, di cư 0.5 m/s, đổi đích mỗi 60–120s (2D POP). */
  herdCount: 6,
  herdSpeed: 0.5,
  herdRetargetMin: 60,
  herdRetargetMax: 120,
  /** Bầy nghe tiếng động trong 120m thì kéo đích về phía tiếng động. */
  herdHearNoise: 120,
  /** Bán kính tụ bầy quanh tâm bầy (m). */
  herdRadius: 25,
} as const;

/** Trạng thái 1 cánh cửa (theo bIdx nhà). */
export interface DoorAiState {
  planks: number;
  plankHp: number;
  doorHp: number;
  broken: boolean;
}

export type AiEventType = 'plankBroken' | 'doorBroken' | 'windowSmashed' | 'windowPlankBroken' | 'heardNoise';

/**
 * loop3-bite-wall: đoạn thẳng zombie→người chơi có đi qua điểm bị
 * chặn không — lấy mẫu mỗi 0.1m (nhỏ hơn nửa bề dày tường WALL_HALF
 * 0.25m nên không nhảy qua tường được). main3d truyền isZombieBlocked
 * làm isBlocked, tức đúng hàm va chạm zombie đang dùng (tường nhà +
 * cửa đóng/ván chắn + tường dựng + nước), cộng thêm vách trong nhà.
 * Cắn chỉ cho phép khi đoạn này sạch: zombie ngoài tường/cửa đóng
 * không cắn xuyên được, phải đập vỡ cửa mà vào (vanilla Zomboid);
 * cửa mở/vỡ thì lối đi sạch nên cắn được như thường.
 */
export function segmentCrossesBlocked(
  ax: number, az: number, bx: number, bz: number,
  isBlocked: (x: number, z: number) => boolean,
): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(d / 0.1));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (isBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return true;
  }
  return false;
}
export interface AiEvent {
  type: AiEventType;
  bIdx?: number;
  x: number;
  z: number;
}

export interface AiStepResult {
  /** Độ dời đã kiểm va chạm (main3d áp thẳng vào zb.x/z). */
  dx: number;
  dz: number;
  events: AiEvent[];
  /** Trạng thái AI hiện tại (để main3d/debug đọc). */
  state: AiState;
}

export interface AiWorld {
  playerX: number;
  playerZ: number;
  night: boolean;
  bleeding: boolean;
  /** loop7-siege: hệ số nghe trong bão = 0,5 (gió + mưa át tiếng);
   *  mặc định 1 (không bão). */
  hearingMult?: number;
  /** Người chơi đang di chuyển / đang chạy (nghe bước chân). */
  playerMoving: boolean;
  playerRunning: boolean;
  /** Pillar A1: người chơi đang lén lút [Ctrl] — tầm nhìn zombie
   *  ×0.55, bước chân ồn 8m → 3m (xem stealth3d.ts). */
  playerSneaking?: boolean;
  /** Đang lái xe (zombie không đuổi xe, chỉ nghe tiếng máy). */
  playerInVehicle: boolean;
  /** Chặn di chuyển: nước, tường nhà (cửa đóng/ván chắn), tường dựng. */
  isBlocked(x: number, z: number): boolean;
  /** Cửa ĐÓNG gần nhất trong 2.2m (zombie đứng sát cửa mới đập). */
  doorNear(x: number, z: number): { bIdx: number; dist: number } | null;
  /** Số ván đang chắn cửa bIdx (để zombie biết phải đập mấy ván trước). */
  doorPlanks(bIdx: number): number;
  /** Số ván đang chắn cửa sổ nhà bIdx (loop7-build: zombie đập vỡ
   *  từng ván cửa sổ — 30 HP/ván, như ván cửa — rồi mới tới kính). */
  windowPlanks(bIdx: number): number;
  /** Vị trí mở cửa của nhà bIdx (để zombie tìm cửa sau khi vỡ kính). */
  doorPos(bIdx: number): { x: number; z: number } | null;
  /** Nhà mà zombie đang đập tường ngoài + người chơi đang ở trong đó
   *  (đập cửa sổ); null khi không có — zombie chỉ đập kính khi ngửi/
   *  thấy người chơi ở trong nhà đó. */
  wallTarget(x: number, z: number): { bIdx: number } | null;
}

interface AiSlot {
  state: AiState;
  tx: number;
  tz: number;
  faceX: number;
  faceZ: number;
  loseTimer: number;
  lookTimer: number;
  wanderTimer: number;
  wanderAngle: number;
  bangBIdx: number;
  bangCd: number;
  windowHpLeft: number;
  herdId: number;
  /** Đang đi vòng ra cửa nhà bIdx (sau khi vỡ kính / bị tường chặn mà
   *  người chơi ở trong nhà): giác quan không kéo về đuổi thẳng. */
  detourBIdx: number;
  /** Đứng kẹt không tiến được bao lâu (s) — quá 3s thì bỏ cuộc, đi lang thang. */
  stuckTimer: number;
}

interface Herd {
  x: number;
  z: number;
  tx: number;
  tz: number;
  retargetIn: number;
  seeded: boolean;
}

function freshSlot(x: number, z: number, slot: number): AiSlot {
  const a = (slot * 2.39996) % (Math.PI * 2);
  return {
    state: 'wander',
    tx: x,
    tz: z,
    faceX: Math.cos(a),
    faceZ: Math.sin(a),
    loseTimer: 0,
    lookTimer: 0,
    wanderTimer: 1 + ((slot * 37) % 10) / 10,
    wanderAngle: a,
    bangBIdx: -1,
    bangCd: 0,
    windowHpLeft: ZAI.windowHp,
    herdId: slot % ZAI.herdCount,
    detourBIdx: -1,
    stuckTimer: 0,
  };
}

export class ZombieAi3D {
  private slots: AiSlot[] = [];
  private doors = new Map<number, DoorAiState>();
  /** Ván chắn cửa sổ theo nhà (loop7-build): bIdx -> {planks,
   *  plankHp} — trạng thái CHUNG của nhà (không phải mỗi zombie
   *  một bản như windowHpLeft trong slot): 2 zombie cùng đập 1
   *  cửa sổ phải cùng bào mòn 1 ván, như ván cửa trong `doors`. */
  private windows = new Map<number, { planks: number; plankHp: number }>();
  private smashedWindows = new Set<number>();
  private herds: Herd[] = [];
  /** Q16: scratch tái dùng cho queryRadius trong emitNoise — emitNoise
   *  chỉ set state slot, không callback nên không gọi lồng được. */
  private emitScratch: number[] = [];
  /** Số zombie được đánh động bởi tiếng ồn gần nhất (debug/test). */
  public lastAlerted = 0;

  constructor() {
    for (let i = 0; i < ZAI.herdCount; i++) {
      this.herds.push({ x: 0, z: 0, tx: 0, tz: 0, retargetIn: 60 + i * 10, seeded: false });
    }
  }

  /** Xóa trạng thái AI của zombie (spawn lại / xóa hết zombie debug). */
  resetZombieStates(): void {
    this.slots = [];
  }

  /** Xóa trạng thái cửa (sang quận/map mới — bIdx đổi theo map). */
  resetDoors(): void {
    this.doors.clear();
    this.windows.clear();
    this.smashedWindows.clear();
  }

  private slot(i: number, z: AiZombieLike): AiSlot {
    let s = this.slots[i];
    if (!s) {
      s = freshSlot(z.x, z.z, i);
      this.slots[i] = s;
      const h = this.herds[s.herdId];
      if (!h.seeded) {
        h.x = z.x;
        h.z = z.z;
        h.tx = z.x;
        h.tz = z.z;
        h.seeded = true;
      }
    }
    return s;
  }

  /** Đồng bộ số ván từ người chơi đóng/gỡ ván (main3d gọi). */
  setDoorPlanks(bIdx: number, planks: number): void {
    const d = this.doors.get(bIdx);
    if (d) {
      d.planks = planks;
      if (planks > 0) d.plankHp = ZAI.plankHp;
    } else if (planks > 0) {
      this.doors.set(bIdx, { planks, plankHp: ZAI.plankHp, doorHp: ZAI.doorHp, broken: false });
    }
  }

  doorState(bIdx: number): DoorAiState | null {
    return this.doors.get(bIdx) ?? null;
  }

  /** Đồng bộ số ván cửa sổ từ người chơi đóng/gỡ ván (main3d gọi)
   *  — như setDoorPlanks, nhưng cho cửa sổ (loop7-build). */
  setWindowPlanks(bIdx: number, planks: number): void {
    const w = this.windows.get(bIdx);
    if (w) {
      w.planks = planks;
      if (planks > 0) w.plankHp = ZAI.plankHp;
    } else if (planks > 0) {
      this.windows.set(bIdx, { planks, plankHp: ZAI.plankHp });
    }
  }

  windowState(bIdx: number): { planks: number; plankHp: number } | null {
    return this.windows.get(bIdx) ?? null;
  }

  /** Đặt lại trạng thái AI 1 cửa theo store per-zone (loop9):
   *  loadZone đặt lại đúng quận đang vào sau resetDoors() — KHÔNG
   *  clear các quận khác (chúng nằm trong store, không nằm trong map
   *  AI này). Không còn gì để ghi (0 ván + cửa nguyên) thì xóa
   *  entry; cửa vỡ (doorHp <= 0) thì broken = true. */
  applyDoorState(bIdx: number, planks: number, plankHp: number, doorHp: number): void {
    const p = Number.isFinite(planks) ? Math.max(0, Math.floor(planks)) : 0;
    const dh = Number.isFinite(doorHp) ? Math.max(0, Math.min(ZAI.doorHp, Math.floor(doorHp))) : ZAI.doorHp;
    if (p <= 0 && dh >= ZAI.doorHp) { this.doors.delete(bIdx); return; }
    this.doors.set(bIdx, {
      planks: p,
      plankHp: p > 0 ? (Number.isFinite(plankHp) ? Math.max(0, Math.min(ZAI.plankHp, Math.floor(plankHp))) : ZAI.plankHp) : 0,
      doorHp: dh,
      broken: dh <= 0,
    });
  }

  /** Đặt lại trạng thái AI 1 bộ cửa sổ theo store per-zone (loop9)
   *  — như applyDoorState, nhưng cho cửa sổ. */
  applyWindowState(bIdx: number, planks: number, plankHp: number): void {
    const p = Number.isFinite(planks) ? Math.max(0, Math.floor(planks)) : 0;
    if (p <= 0) { this.windows.delete(bIdx); return; }
    this.windows.set(bIdx, {
      planks: p,
      plankHp: Number.isFinite(plankHp) ? Math.max(0, Math.min(ZAI.plankHp, Math.floor(plankHp))) : ZAI.plankHp,
    });
  }

  /** Kính nhà bIdx đã vỡ chưa (live view của quận hiện tại). */
  isWindowSmashed(bIdx: number): boolean {
    return this.smashedWindows.has(bIdx);
  }

  /** Mọi nhà có kính vỡ trong quận hiện tại (cho snapshot
   *  per-zone ở main3d — như doorEntries/windowEntries). */
  smashedWindowEntries(): number[] {
    return [...this.smashedWindows];
  }

  /** Đặt lại 1 kính vỡ theo store per-zone (loop10): loadZone đặt
   *  lại đúng quận đang vào sau resetDoors() — như applyDoorState /
   *  applyWindowState. Kính vỡ rồi thì zombie không đập lại nữa
   *  (step kiểm `!smashedWindows.has(...)` trước khi vào
   *  bangWindow) mà đi vòng ra cửa. */
  applySmashedWindow(bIdx: number): void {
    if (!Number.isFinite(bIdx) || (bIdx as number) < 0) return;
    this.smashedWindows.add(Math.floor(bIdx as number));
  }

  /** Mọi trạng thái cửa AI hiện tại (cho snapshot per-zone ở main3d:
   *  cả cửa zombie đập dở chưa có ván — doorHp < 100 — cũng phải
   *  sống qua đổi quận, không chỉ cửa có ván). */
  doorEntries(): [number, DoorAiState][] {
    return [...this.doors.entries()];
  }

  /** Mọi trạng thái cửa sổ AI hiện tại (cho snapshot per-zone). */
  windowEntries(): [number, { planks: number; plankHp: number }][] {
    return [...this.windows.entries()];
  }

  /** Serialize trạng thái ván cửa sổ đang bị đập dở (lưu save,
   *  optional — như serializeDoors). */
  serializeWindows(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const [bIdx, w] of this.windows) {
      if (w.planks > 0 || w.plankHp < ZAI.plankHp) {
        out.push([bIdx, w.planks, w.plankHp]);
      }
    }
    return out;
  }

  loadWindows(entries: unknown): void {
    this.windows.clear();
    if (!Array.isArray(entries)) return;
    for (const e of entries) {
      if (!Array.isArray(e) || e.length < 3) continue;
      const [bIdx, planks, plankHp] = e.map(Number);
      if (!Number.isFinite(bIdx) || !Number.isFinite(planks)) continue;
      this.windows.set(bIdx, {
        planks: planks || 0,
        plankHp: plankHp || 0,
      });
    }
  }

  isDoorBroken(bIdx: number): boolean {
    return this.doors.get(bIdx)?.broken ?? false;
  }

  /** Trạng thái AI hiện tại của slot (cho debug/HUD). */
  aiStateOf(i: number): AiState | null {
    return this.slots[i]?.state ?? null;
  }

  /** Serialize trạng thái cửa đã hỏng/đang bị đập (lưu save, optional). */
  serializeDoors(): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    for (const [bIdx, d] of this.doors) {
      if (d.broken || d.planks > 0 || d.doorHp < ZAI.doorHp) {
        out.push([bIdx, d.planks, d.plankHp, d.doorHp]);
      }
    }
    return out;
  }

  loadDoors(entries: unknown): void {
    this.doors.clear();
    if (!Array.isArray(entries)) return;
    for (const e of entries) {
      if (!Array.isArray(e) || e.length < 4) continue;
      const [bIdx, planks, plankHp, doorHp] = e.map(Number);
      if (!Number.isFinite(bIdx) || !Number.isFinite(doorHp)) continue;
      this.doors.set(bIdx, {
        planks: planks || 0,
        plankHp: plankHp || 0,
        doorHp: Math.max(0, doorHp),
        broken: doorHp <= 0,
      });
    }
  }

  /**
   * Một tiếng động vang lên: mọi zombie sống trong bán kính nghe được
   * chuyển sang điều tra điểm phát tiếng; bầy trong 120m kéo đích di cư
   * về phía tiếng động. Trả về số zombie bị đánh động.
   * `radius` có thể là bán kính trực tiếp (tiếng súng lấy từ noise của
   * vũ khí 3D: lục 48 / shotgun 72) hoặc tra bảng theo NoiseKind3D.
   */
  emitNoise(
    x: number,
    z: number,
    radius: number,
    zombies: readonly AiZombieLike[],
    opts?: { herdPull?: boolean; zombieIndex?: SpatialIndex | null },
  ): number {
    let n = 0;
    // S3: có index thì chỉ duyệt zombie trong bán kính (query đã lọc
    // dist <= radius) thay vì quét toàn mảng; không có index (test cũ
    // / caller chưa nối) thì quét như trước. Giữ nguyên check
    // `>= radius` nên ngữ nghĩa biên giống hệt cả hai đường.
    const ids: Iterable<number> = opts?.zombieIndex
      ? opts.zombieIndex.queryRadius(x, z, radius, this.emitScratch)
      : zombies.keys();
    for (const i of ids) {
      const zb = zombies[i];
      if (!zb || !zb.alive) continue;
      if (Math.hypot(zb.x - x, zb.z - z) >= radius) continue;
      const s = this.slot(i, zb);
      // Đang đuổi người thì ưu tiên người; đang đập cửa/kính thì đã
      // committed — tiếng động không được kéo nó khỏi cánh cửa.
      if (s.state === 'chase' || s.state === 'bangDoor' || s.state === 'bangWindow') continue;
      s.state = 'investigate';
      s.tx = x;
      s.tz = z;
      s.lookTimer = 0;
      n++;
    }
    if (opts?.herdPull !== false) {
      for (const h of this.herds) {
        if (!h.seeded) continue;
        if (Math.hypot(h.x - x, h.z - z) < ZAI.herdHearNoise) {
          h.tx = x;
          h.tz = z;
          h.retargetIn = ZAI.herdRetargetMin + Math.random() * (ZAI.herdRetargetMax - ZAI.herdRetargetMin);
        }
      }
    }
    this.lastAlerted = n;
    return n;
  }

  /** Đích di cư hiện tại của bầy (cho test/debug). */
  herdTarget(herdId: number): { x: number; z: number } | null {
    const h = this.herds[herdId];
    return h && h.seeded ? { x: h.tx, z: h.tz } : null;
  }

  /** loop7-siege: buộc zombie slot `i` điều tra điểm (x, z) — dùng
   *  cho bầy công thành tan (đi xa dần) và sét đánh (bỏ chạy khỏi
   *  điểm sét). emitNoise không làm được việc này: nó chỉ kéo
   *  zombie ĐANG Ở GẦN điểm ồn, còn zombie công thành thì ở xa
   *  điểm tan. Zombie đang đập cửa/kính thì đã committed với cánh
   *  cửa nên không bị kéo đi. */
  redirectZombie(i: number, z: AiZombieLike, x: number, zz: number): void {
    const s = this.slot(i, z);
    if (s.state === 'bangDoor' || s.state === 'bangWindow') return;
    s.state = 'investigate';
    s.tx = x;
    s.tz = zz;
    s.lookTimer = 0;
    s.detourBIdx = -1;
  }

  /** Cập nhật di cư bầy — gọi ĐÚNG 1 lần/frame từ main3d (không gọi
   *  trong step: step chạy mỗi zombie nên bộ đếm sẽ trừ nhanh gấp ~130 lần). */
  tickHerds(dt: number): void {
    for (const herd of this.herds) {
      if (!herd.seeded) continue;
      herd.retargetIn -= dt;
      if (herd.retargetIn <= 0) {
        const a = Math.random() * Math.PI * 2;
        const r = 50 + Math.random() * 200;
        herd.tx = herd.x + Math.cos(a) * r;
        herd.tz = herd.z + Math.sin(a) * r;
        herd.retargetIn = ZAI.herdRetargetMin + Math.random() * (ZAI.herdRetargetMax - ZAI.herdRetargetMin);
      }
      const hd = Math.hypot(herd.tx - herd.x, herd.tz - herd.z);
      if (hd > 0.01) {
        const step = Math.min(hd, ZAI.herdSpeed * dt);
        herd.x += ((herd.tx - herd.x) / hd) * step;
        herd.z += ((herd.tz - herd.z) / hd) * step;
      }
    }
  }

  private canSee(s: AiSlot, z: AiZombieLike, world: AiWorld): boolean {
    const dx = world.playerX - z.x;
    const dz = world.playerZ - z.z;
    const dist = Math.hypot(dx, dz);
    // Pillar A1: lén lút thì tầm nhìn zombie ×0.55 (ngày 28 →
    // 15.4m, đêm 16 → 8.8m); nhìn sau lưng 4m không đổi.
    const range = sightRange3d(world.night, !!world.playerSneaking);
    if (dist > range) return false;
    if (dist <= ZAI.rearSight) return true;
    if (dist < 0.01) return true;
    const dot = (dx * s.faceX + dz * s.faceZ) / dist;
    return dot >= ZAI.sightConeCos;
  }

  private canHear(z: AiZombieLike, world: AiWorld): boolean {
    if (!world.playerMoving || world.playerInVehicle) return false;
    const dist = Math.hypot(world.playerX - z.x, world.playerZ - z.z);
    const base = world.playerRunning ? ZAI.hearRun[z.kind] : ZAI.hearWalk[z.kind];
    // Pillar A1: bước chân lén ồn 8m → 3m (×3/8); bão vẫn nhân
    // thêm hearingMult như cũ.
    const r = footstepNoiseRadius3d(base, !!world.playerSneaking) * (world.hearingMult ?? 1);
    return dist < r;
  }

  private canSmell(z: AiZombieLike, world: AiWorld): boolean {
    const dist = Math.hypot(world.playerX - z.x, world.playerZ - z.z);
    return dist < (world.bleeding ? ZAI.smellBleeding : ZAI.smell);
  }

  private moveTowards(
    s: AiSlot,
    z: AiZombieLike,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
    world: AiWorld,
  ): { dx: number; dz: number; blocked: boolean } {
    const dx = tx - z.x;
    const dz = tz - z.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.01) return { dx: 0, dz: 0, blocked: false };
    const step = speed * dt;
    const ux = dx / d;
    const uz = dz / d;
    s.faceX = ux;
    s.faceZ = uz;
    const nx = z.x + ux * step;
    const nz = z.z + uz * step;
    if (!world.isBlocked(nx, nz)) return { dx: ux * step, dz: uz * step, blocked: false };
    // Trượt dọc tường: thử từng trục (giống moveAxisSeparated của player).
    // Chỉ thử trục có thành phần chuyển động thật — trục 0 cho "đi được"
    // giả (độ dời 0 nhưng blocked=false) khiến zombie đứng im trước
    // cửa mà không bao giờ chuyển sang đập cửa.
    if (Math.abs(ux) > 1e-6 && !world.isBlocked(nx, z.z)) return { dx: ux * step, dz: 0, blocked: false };
    if (Math.abs(uz) > 1e-6 && !world.isBlocked(z.x, nz)) return { dx: 0, dz: uz * step, blocked: false };
    return { dx: 0, dz: 0, blocked: true };
  }

  /** Một cú đập vào cửa: ván → cửa → vỡ. Trả về event khi có lớp vỡ. */
  private bangDoorHit(z: AiZombieLike, bIdx: number, world: AiWorld, events: AiEvent[]): void {
    let d = this.doors.get(bIdx);
    if (!d) {
      const planks = world.doorPlanks(bIdx);
      d = { planks, plankHp: planks > 0 ? ZAI.plankHp : 0, doorHp: ZAI.doorHp, broken: false };
      this.doors.set(bIdx, d);
    }
    if (d.broken) return;
    const dmg = ZAI.bangDmg[z.kind];
    if (d.planks > 0) {
      d.plankHp -= dmg;
      if (d.plankHp <= 0) {
        d.planks--;
        d.plankHp = d.planks > 0 ? ZAI.plankHp : 0;
        events.push({ type: 'plankBroken', bIdx, x: z.x, z: z.z });
      }
      return;
    }
    d.doorHp = Math.max(0, d.doorHp - dmg);
    if (d.doorHp <= 0) {
      d.broken = true;
      events.push({ type: 'doorBroken', bIdx, x: z.x, z: z.z });
    }
  }

  /**
   * Một cú đập vào cửa sổ (loop7-build): ván chắn (nếu có) chịu
   * đòn TRƯỚC kính — mỗi ván 30 HP như ván cửa (walker 3 cú/ván),
   * vỡ từng ván một rồi mới tới kính 36 HP. Trả về true khi cú này
   * đánh vào kính (không còn ván), false khi đánh vào ván.
   */
  private bangWindowHit(z: AiZombieLike, bIdx: number, world: AiWorld, events: AiEvent[]): boolean {
    let w = this.windows.get(bIdx);
    if (!w) {
      const planks = world.windowPlanks(bIdx);
      w = { planks, plankHp: planks > 0 ? ZAI.plankHp : 0 };
      this.windows.set(bIdx, w);
    }
    if (w.planks <= 0) return true;
    w.plankHp -= ZAI.bangDmg[z.kind];
    if (w.plankHp <= 0) {
      w.planks--;
      w.plankHp = w.planks > 0 ? ZAI.plankHp : 0;
      events.push({ type: 'windowPlankBroken', bIdx, x: z.x, z: z.z });
    }
    return false;
  }

  /**
   * Một frame AI cho 1 zombie. Trả về độ dời đã kiểm va chạm + event
   * (ván/cửa/kính vỡ) để main3d đồng bộ cửa, toast, lưu save.
   * LƯU Ý: không chạm tới sát thương/cắn — phần đó vẫn ở main3d.
   * S9: allowBang=false (tier 1/2, xa người chơi) thì zombie không
   * vào/trụ ở trạng thái đập cửa/kính — chỉ đuổi/điều tra/lang thang.
   */
  step(i: number, z: AiZombieLike, dt: number, world: AiWorld, zombies: readonly AiZombieLike[], zombieIndex?: SpatialIndex | null, allowBang = true): AiStepResult {
    const s = this.slot(i, z);
    const events: AiEvent[] = [];
    const speed = z.speed * (world.night ? ZAI.nightSpeedMult : 1);
    const sees = !world.playerInVehicle && this.canSee(s, z, world);
    const hears = this.canHear(z, world);
    const smells = !world.playerInVehicle && this.canSmell(z, world);

    // --- giác quan: thấy / nghe / ngửi → đuổi hoặc điều tra -----------
    // Zombie đang đập cửa/kính thì KHÔNG bị giác quan kéo khỏi cánh cửa
    // (nếu không, mỗi frame state bị ghi đè về chase và không cú đập nào
    // được tính — bangCd reset liên tục).
    const banging = s.state === 'bangDoor' || s.state === 'bangWindow';
    // Đang đi vòng ra cửa thì giữ hướng đi — thấy người xuyên tường
    // cũng không được kéo về đẩy tường (nếu không zombie kẹt ở tường
    // mãi dù đã biết cửa ở đâu).
    const detouring = s.detourBIdx >= 0;
    if (!banging && !detouring && sees) {
      s.state = 'chase';
      s.tx = world.playerX;
      s.tz = world.playerZ;
      s.loseTimer = ZAI.loseSightAfter;
    } else if (!banging && !detouring && smells) {
      // Ngửi máu xuyên tường (vanilla): điều tra vị trí người chơi,
      // cập nhật liên tục khi còn trong tầm ngửi — ban đêm rất nguy hiểm.
      s.state = 'investigate';
      s.tx = world.playerX;
      s.tz = world.playerZ;
      s.lookTimer = 0;
    } else if (!banging && !detouring && hears) {
      if (s.state !== 'chase') {
        s.state = 'investigate';
        s.tx = world.playerX;
        s.tz = world.playerZ;
        s.lookTimer = 0;
      }
    } else if (s.state === 'chase') {
      s.loseTimer -= dt;
      if (s.loseTimer <= 0) {
        // Mất dấu → điều tra điểm nhìn thấy người lần cuối.
        s.state = 'investigate';
        s.lookTimer = 0;
      }
    }

    // --- bầy di cư: đích đổi mỗi 60–120s, trôi 0.5 m/s (tickHerds) ---
    const herd = this.herds[s.herdId];

    // S9: tier 1/2 không đập cửa/kính — zombie đang đập mà ra khỏi
    // tầm gần thì bỏ cửa, quay lại điều tra vị trí người chơi.
    if (!allowBang && (s.state === 'bangDoor' || s.state === 'bangWindow')) {
      s.state = 'investigate';
      s.tx = world.playerX;
      s.tz = world.playerZ;
      s.lookTimer = 0;
      s.bangBIdx = -1;
    }

    // --- hành vi theo trạng thái ----------------------------------------
    switch (s.state) {
      case 'chase':
      case 'investigate': {
        const spd = s.state === 'chase' ? speed : speed * ZAI.investigateSpeedFrac;
        const mv = this.moveTowards(s, z, s.tx, s.tz, spd, dt, world);
        if (!mv.blocked) {
          s.stuckTimer = 0;
          if (s.state === 'investigate' && Math.hypot(s.tx - z.x, s.tz - z.z) < ZAI.investigateArrive) {
            // Tới nơi: hết đi vòng ra cửa, đứng ngó 2.5s rồi lang thang.
            s.detourBIdx = -1;
            s.lookTimer += dt;
            if (s.lookTimer >= ZAI.investigateLook) {
              s.state = 'wander';
              s.wanderTimer = 0;
            }
          }
          return { dx: mv.dx, dz: mv.dz, events, state: s.state };
        }
        // Bị chặn: cửa đóng ngay trước mặt → đập cửa; tường nhà mà
        // người chơi ở trong → đập cửa sổ (rồi đi vòng ra cửa); còn
        // lại thì đứng lại — kẹt quá 3s thì bỏ cuộc, đi lang thang
        // (tránh dí tường mãi khi thấy người xuyên tường).
        const door = world.doorNear(z.x, z.z);
        if (allowBang && door && !this.isDoorBroken(door.bIdx)) {
          s.state = 'bangDoor';
          s.bangBIdx = door.bIdx;
          s.bangCd = 0;
          break;
        }
        const wall = world.wallTarget(z.x, z.z);
        if (allowBang && wall && !this.smashedWindows.has(wall.bIdx)) {
          s.state = 'bangWindow';
          s.bangBIdx = wall.bIdx;
          s.bangCd = 0;
          s.windowHpLeft = ZAI.windowHp;
          break;
        }
        if (wall) {
          const dp = world.doorPos(wall.bIdx);
          if (dp) {
            s.state = 'investigate';
            s.detourBIdx = wall.bIdx;
            s.tx = dp.x;
            s.tz = dp.z;
            s.lookTimer = 0;
            break;
          }
        }
        s.stuckTimer += dt;
        if (s.stuckTimer > 3) {
          s.state = 'wander';
          s.wanderTimer = 0;
          s.stuckTimer = 0;
        }
        return { dx: 0, dz: 0, events, state: s.state };
      }
      case 'bangDoor': {
        const door = world.doorNear(z.x, z.z);
        if (!door || door.bIdx !== s.bangBIdx || this.isDoorBroken(s.bangBIdx)) {
          // Cửa đã mở/vỡ (người chơi mở, zombie khác đập vỡ) → tràn vào.
          s.state = sees ? 'chase' : 'investigate';
          s.bangBIdx = -1;
          break;
        }
        s.bangCd -= dt;
        if (s.bangCd <= 0) {
          s.bangCd = ZAI.bangInterval;
          this.bangDoorHit(z, s.bangBIdx, world, events);
          // Tiếng đập vang 25m: kéo zombie gần đó tới cùng đập cửa.
          this.emitNoise(z.x, z.z, ZAI.bangNoise, zombies, { herdPull: false, zombieIndex });
        }
        return { dx: 0, dz: 0, events, state: s.state };
      }
      case 'bangWindow': {
        if (this.smashedWindows.has(s.bangBIdx)) {
          s.state = 'investigate';
          s.detourBIdx = s.bangBIdx;
          const dp = world.doorPos(s.bangBIdx);
          if (dp) {
            s.tx = dp.x;
            s.tz = dp.z;
          }
          s.bangBIdx = -1;
          break;
        }
        const wall = world.wallTarget(z.x, z.z);
        if (!wall || wall.bIdx !== s.bangBIdx) {
          s.state = 'wander';
          s.bangBIdx = -1;
          break;
        }
        s.bangCd -= dt;
        if (s.bangCd <= 0) {
          s.bangCd = ZAI.bangInterval;
          // loop7-build: ván cửa sổ (nếu có) chịu đòn trước kính —
          // mỗi ván 30 HP, walker 3 cú/ván; hết ván mới tới kính.
          if (!this.bangWindowHit(z, s.bangBIdx, world, events)) {
            return { dx: 0, dz: 0, events, state: s.state };
          }
          s.windowHpLeft -= ZAI.windowBangDmg;
          if (s.windowHpLeft <= 0) {
            this.smashedWindows.add(s.bangBIdx);
            events.push({ type: 'windowSmashed', bIdx: s.bangBIdx, x: z.x, z: z.z });
            this.emitNoise(z.x, z.z, ZAI.windowSmashNoise, zombies, { herdPull: false, zombieIndex });
            // Vỡ kính xong → tìm cửa mà vào thay vì đập tường tiếp.
            s.state = 'investigate';
            s.detourBIdx = s.bangBIdx;
            const dp = world.doorPos(s.bangBIdx);
            if (dp) {
              s.tx = dp.x;
              s.tz = dp.z;
            }
            s.bangBIdx = -1;
          }
        }
        return { dx: 0, dz: 0, events, state: s.state };
      }
      case 'wander':
      default: {
        // Lang thang: trôi chậm về phía tâm bầy (bầy đang di cư) +
        // đổi hướng ngẫu nhiên mỗi 1–3s.
        s.wanderTimer -= dt;
        if (s.wanderTimer <= 0) {
          s.wanderTimer = 1 + Math.random() * 2;
          s.wanderAngle = Math.random() * Math.PI * 2;
        }
        let tx = z.x + Math.cos(s.wanderAngle) * 6;
        let tz = z.z + Math.sin(s.wanderAngle) * 6;
        if (herd.seeded) {
          const hd = Math.hypot(herd.x - z.x, herd.z - z.z);
          if (hd > ZAI.herdRadius) {
            tx = herd.x;
            tz = herd.z;
          }
        }
        const mv = this.moveTowards(s, z, tx, tz, speed * ZAI.wanderSpeedFrac, dt, world);
        // Lang thang mà vướng cửa đóng thì không đập — chỉ zombie đang
        // đuổi/điều tra mới đập cửa (tránh cả map tự đập cửa vô cớ).
        return { dx: mv.dx, dz: mv.dz, events, state: s.state };
      }
    }
    // Rơi khỏi bangDoor/bangWindow giữa chừng: chạy lại 1 bước thường.
    return { dx: 0, dz: 0, events, state: s.state };
  }
}
