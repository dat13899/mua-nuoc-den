// Zombie sim 3D (S10c — bước con thứ ba của S10 Sim context).
// Thuần (không THREE/DOM, không Math.random ngoài roll game):
// vòng step zombie mỗi frame (tier AI 0–3 theo khoảng cách +
// separation qua zombieIndex), tick meta 1 lần/giây (dematerialize /
// materialize), spawn đầu quận từ meta, spawn bầy công thành / bầy
// cuối + tan bầy — dời nguyên vẹn từ main3d.ts.
// Mọi thứ thuộc về thế giới game (mảng zombie, zombieIndex,
// zombiePop, map, player, combat.alert) đi qua ZombieSimHost —
// module không import main3d, main3d giữ 1 instance `zombieSim` +
// host nối vào. Render (InstancedMesh, vòng máu) và cổng cắn ở lại
// vòng zombie trong main3d; handleZombieAiEvent cũng ở lại main3d
// (side effect interior/toast/báo động) — sim chỉ trả events về.
import { ESCAPE3D, escapeHordeSize } from './escape3d';
import { SIEGE3D, pickSiegeSpots, siegeSize } from './siege3d';
import type { SpatialIndex } from './spatial3d';
import type { AiEvent, AiWorld, ZombieAi3D } from './zombieAi3d';
import {
  LIVE_CAP, NEAR_TARGET, PER_TICK_CAP, SEPARATION_DIST, TIER2_DIST_SQ, ZOMBIE_SLOTS,
  dematerialize, materialize, metaCellKey, separationPush, shouldStepTier,
  touchCellsNear, zombieTierForSq,
  type LiveCellCount, type PlannedSpawn, type ZombiePop,
} from './zombiePop3d';

/** Zombie tối thiểu sim cần — Zombie3D trong main3d.ts thỏa
 *  interface này (structural typing), module không import main3d. */
export interface SimZombie {
  x: number; z: number; vx: number; vz: number;
  hp: number; maxHp: number; speed: number; kind: 'walker' | 'runner' | 'brute';
  scale: number; alive: boolean; hitFlash: number; atkCd: number; phase: number;
  buried?: boolean; siege?: boolean; fromMeta?: boolean; metaCell?: string;
}

/** Trạng thái theo frame cho stepOne — hằng số trong 1 frame (đêm /
 *  bão / lén / lái xe + 6 closure world), chỉ slot i đổi theo từng
 *  zombie. main3d dựng 1 lần trước vòng zombie (Q7: closure world
 *  hoist ra ngoài vòng). */
export interface ZombieStepFrame {
  dt: number;
  frameNo: number; // aiFrameNo — lệch pha tier 1 (mỗi 4 frame) / tier 2 (mỗi 60 frame)
  frozen: boolean; // debugFreezeZombies — không đuổi/di chuyển/cắn, matrix vẫn ghi
  night: boolean;
  bleeding: boolean;
  sneaking: boolean;
  inVehicle: boolean;
  hearingMult: number; // bão: zombie nghe bước chân giảm một nửa
  world: Pick<AiWorld, 'isBlocked' | 'doorNear' | 'doorPlanks' | 'windowPlanks' | 'doorPos' | 'wallTarget'>;
}

export interface ZombieStepResult {
  tier: 0 | 1 | 2 | 3;
  distSq: number; // dùng chung cho tier + cắn + ẩn mesh tier 2 xa
  stepped: boolean; // tier này có chạy AI frame này không
  events: AiEvent[]; // main3d dispatch qua handleZombieAiEvent
}

/** Những gì sim zombie cần từ thế giới game. Getter phải đọc state
 *  sống lúc gọi (host tạo 1 lần ở boot, gọi xuyên suốt ván chơi).
 *  Mảng zombies luôn lấy qua zombies() — loadZone gán lại mảng mới,
 *  không cache. */
export interface ZombieSimHost {
  ai(): ZombieAi3D;
  index(): SpatialIndex; // zombieIndex — chỉ chứa zombie sống
  zombies(): SimZombie[];
  pop(): ZombiePop | null;
  zoneSlug(): string;
  hasMap(): boolean;
  isPlaying(): boolean;
  isDead(): boolean;
  day(): number;
  nowAbsMin(): number;
  difficultyMult(): number; // 1.0 / 1.2 hard / 1.4 apocalypse
  player(): { x: number; z: number };
  hitBuilding(x: number, z: number): boolean; // false khi chưa có map
  inWater(x: number, z: number): boolean; // false khi chưa có map
  roads(): { pts: [number, number][] }[];
  /** Đồng bộ zombieIndexLen sau khi tickPop splice mảng (animate
   *  rebuild index khi thấy zombies.length < zombieIndexLen). */
  noteIndexLen(len: number): void;
  alert(x: number, z: number, r: number, ignoreStorm?: boolean): void; // combat.alert
  /** Người chơi đang di chuyển / đang chạy — tính đúng biểu thức cũ
   *  trong vòng zombie (phím di chuyển / chạm, lén, Shift + stamina). */
  playerMotion(): { moving: boolean; running: boolean };
}

/** Mảng events rỗng tái dùng khi zombie không step (đóng băng /
 *  không tới lượt tier) — main3d chỉ duyệt, không sửa. */
const NO_EVENTS: AiEvent[] = [];

export class ZombieSim3D {
  /** Q12 + S9: scratch tái dùng cho separation (không alloc mỗi
   *  frame / mỗi neighbour). */
  private readonly sepScratch: number[] = [];
  private readonly sepPushScratch = { dx: 0, dz: 0 };
  /** Chỉ sống trong phiên chơi, KHÔNG lưu save (như trước ở main3d). */
  private siegeZombieIdx: number[] = [];
  private escapeZombieIdx: number[] = [];

  constructor(private readonly host: ZombieSimHost) {}

  /** Một zombie trong 1 frame: decay timer, xếp tier theo bình
   *  phương khoảng cách (Q6: khỏi Math.hypot), step AI nếu tới lượt
   *  tier + không đóng băng, separation tier 0–1 qua zombieIndex.
   *  Trả tier/distSq/events để main3d render + cổng cắn + dispatch
   *  event. Giữ nguyên y hệt logic cũ trong vòng zombie animate. */
  stepOne(i: number, zb: SimZombie, f: ZombieStepFrame): ZombieStepResult {
    const h = this.host;
    if (zb.hitFlash > 0) zb.hitFlash -= f.dt;
    if (zb.atkCd > 0) zb.atkCd -= f.dt;
    // S9: tier AI theo khoảng cách (0: 0–40m full, 1: 40–120m mỗi
    // 4 frame, 2: 120–300m 1 lần/giây, 3: >300m chỉ là số meta —
    // tick 1 giây dematerialize). Q6: xếp tier bằng bình phương
    // khoảng cách, khỏi Math.hypot (250 con/frame); distSq dùng
    // chung cho tier + cắn + ẩn mesh tier 2 xa.
    const p = h.player();
    const dx = p.x - zb.x, dz = p.z - zb.z;
    const distSq = dx * dx + dz * dz;
    const tier = zombieTierForSq(distSq);
    const stepped = shouldStepTier(tier, f.frameNo, i);
    // Debug: freeze zombies — no chase, no movement, no attack (the
    // matrix update below still runs so they render standing still).
    if (!f.frozen && stepped) {
      const motion = h.playerMotion();
      const step = h.ai().step(i, zb, f.dt, {
        playerX: p.x,
        playerZ: p.z,
        night: f.night,
        bleeding: f.bleeding,
        playerMoving: motion.moving,
        playerRunning: motion.running,
        // Pillar A1: lén lút — tầm nhìn ×0.55, bước chân 8m → 3m.
        playerSneaking: f.sneaking,
        playerInVehicle: f.inVehicle,
        // loop7-siege: bão thì zombie nghe bước chân giảm một nửa.
        hearingMult: f.hearingMult,
        // Q7: 6 closure world hoist ra ngoài vòng (zombieStepWorld).
        ...f.world,
      }, h.zombies(), h.index(), tier === 0);
      zb.x += step.dx;
      zb.z += step.dz;
      if (step.dx !== 0 || step.dz !== 0) {
        const len = Math.hypot(step.dx, step.dz) || 1;
        zb.vx = (step.dx / len) * zb.speed;
        zb.vz = (step.dz / len) * zb.speed;
      }
      // S9: separation tier 0–1 qua zombieIndex — zombie gần nhau
      // hơn 0.8m thì đẩy nhau ra (mỗi bên chịu một nửa qua
      // separationPush; chỉ đẩy zb này, bên kia tới lượt nó).
      // Đẩy có thể lấn nhẹ vào mép tường (≤0.4m) — step sau có va
      // chạm sẽ chặn lại, chấp nhận được.
      if (tier <= 1) {
        const near = h.index().queryRadius(zb.x, zb.z, SEPARATION_DIST, this.sepScratch);
        for (const j of near) {
          if (j === i) continue;
          const o = h.zombies()[j];
          if (!o?.alive) continue;
          // Q12: separationPush ghi vào sepPushScratch tái dùng.
          separationPush(zb.x, zb.z, o.x, o.z, this.sepPushScratch, SEPARATION_DIST);
          zb.x += this.sepPushScratch.dx;
          zb.z += this.sepPushScratch.dz;
        }
      }
      return { tier, distSq, stepped, events: step.events };
    }
    return { tier, distSq, stepped, events: NO_EVENTS };
  }

  /** Chọn điểm spawn cho 1 zombie materialize từ cell `key`: điểm
   *  giữa đường trong cell đó (không trong nhà/nước, cách người chơi
   *  ≥28m như spawn loadZone); không có đường trong cell thì thử vài
   *  điểm ngẫu nhiên trong cell, vẫn không được thì trả null (tick
   *  sau lên kế hoạch lại — không mất zombie vì materialize không
   *  trừ meta). */
  private pickMetaSpawnSpot(key: string): { x: number; z: number } | null {
    const h = this.host;
    const [, cxcz] = key.split(':');
    const [cx, cz] = cxcz.split(',').map(Number);
    const p = h.player();
    const inCell = (x: number, z: number): boolean =>
      Math.floor(x / 300) === cx && Math.floor(z / 300) === cz;
    const okSpot = (x: number, z: number): boolean =>
      inCell(x, z) && !h.hitBuilding(x, z) && !h.inWater(x, z)
      && Math.hypot(x - p.x, z - p.z) >= 28;
    const cands: { x: number; z: number }[] = [];
    for (const r of h.roads()) {
      for (const [rx, rz] of r.pts) if (okSpot(rx, rz)) cands.push({ x: rx, z: rz });
    }
    if (cands.length > 0) return cands[Math.floor(Math.random() * cands.length)];
    for (let t = 0; t < 5; t++) {
      const x = (cx + Math.random()) * 300;
      const z = (cz + Math.random()) * 300;
      if (okSpot(x, z)) return { x, z };
    }
    return null;
  }

  /** Tick meta 1 lần/giây (gọi từ animate + trực tiếp trong autotest
   *  zombiepop): dematerialize zombie fromMeta sống đi xa >300m (gỡ
   *  khỏi mảng live — meta giữ nguyên), đánh dấu cell gần là vừa
   *  thấy, rồi materialize bù live gần người chơi tới NEAR_TARGET
   *  (tối đa PER_TICK_CAP con/tick, không vượt LIVE_CAP / slot mesh).
   *  Zombie sự kiện/debug/autotest (không fromMeta) không đụng tới. */
  tickPop(): void {
    const h = this.host;
    const zombiePop = h.pop();
    if (!zombiePop || !h.hasMap() || !h.isPlaying() || h.isDead()) return;
    const zombies = h.zombies();
    const p = h.player();
    // Q13: 1 lần duyệt duy nhất — tính distSq 1 lần/con, vừa gom con
    // cần dematerialize vừa đếm live. Con sắp gỡ KHÔNG lọt số đếm
    // (khớp mảng sau splice: liveCount/liveNear/liveByCell đều đếm
    // trên tập còn lại; con xa >300m vốn không lọt liveNear).
    const far: number[] = [];
    const liveByCell = new Map<string, LiveCellCount>();
    let liveNear = 0;
    let liveCount = 0;
    for (let i = 0; i < zombies.length; i++) {
      const zb = zombies[i];
      if (!zb?.alive) continue;
      const dx = p.x - zb.x, dz = p.z - zb.z;
      const distSq = dx * dx + dz * dz;
      if (zb.fromMeta && !zb.siege && distSq > TIER2_DIST_SQ) { far.push(i); continue; }
      liveCount++;
      if (distSq <= TIER2_DIST_SQ) liveNear++;
      if (!zb.fromMeta || !zb.metaCell) continue;
      const e = liveByCell.get(zb.metaCell) ?? { count: 0, runners: 0, brutes: 0 };
      e.count++;
      if (zb.kind === 'runner') e.runners++;
      else if (zb.kind === 'brute') e.brutes++;
      liveByCell.set(zb.metaCell, e);
    }
    if (far.length > 0) {
      for (let k = far.length - 1; k >= 0; k--) {
        const zb = zombies[far[k]];
        dematerialize(zombiePop, h.zoneSlug(), zb);
        zombies.splice(far[k], 1);
      }
      h.index().clear();
      for (let i = 0; i < zombies.length; i++) if (zombies[i].alive) h.index().insert(i, zombies[i].x, zombies[i].z);
      // S3: mảng co lại — animate rebuild khi thấy zombies.length <
      // zombieIndexLen; ghi đè độ dài đồng bộ để lần rebuild sau
      // không lệch (main3d giữ zombieIndexLen, sim không sở hữu).
      h.noteIndexLen(zombies.length);
    }
    // 2) Cell gần người chơi là vừa thấy (luật respawn unseen 16h).
    touchCellsNear(zombiePop, h.zoneSlug(), p.x, p.z, h.nowAbsMin());
    // 3) Materialize: đếm live fromMeta theo cell gốc + live trong 300m
    // (đã đếm ở vòng duy nhất phía trên, trên tập còn lại sau khi gỡ
    // con xa) — bù live gần người chơi tới NEAR_TARGET.
    const budget = Math.max(0, Math.min(LIVE_CAP - liveCount, NEAR_TARGET - liveNear, PER_TICK_CAP));
    if (budget <= 0) return;
    const zMult = h.difficultyMult();
    const planned: PlannedSpawn[] = materialize(zombiePop, h.zoneSlug(), p.x, p.z, budget, liveByCell);
    for (const p of planned) {
      if (zombies.length >= ZOMBIE_SLOTS) break;
      const spot = this.pickMetaSpawnSpot(p.key);
      if (!spot) continue;
      const idx = zombies.length;
      const maxHp = Math.round((p.kind === 'brute' ? 150 : p.kind === 'runner' ? 50 : 70) * zMult);
      const speed = p.kind === 'brute' ? 2.5 : p.kind === 'runner' ? 5.2 : 3.0;
      const a = (idx * 2.39996) % (Math.PI * 2);
      zombies.push({ x: spot.x, z: spot.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind: p.kind, scale: p.kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: idx, fromMeta: true, metaCell: p.key });
      h.index().insert(idx, spot.x, spot.z);
    }
  }

  /** Spawn đầu quận từ meta (gọi trong loadZone sau khi mảng zombie
   *  đã xóa + pop đã có): mỗi điểm ứng cử chỉ spawn khi cell của nó
   *  còn chỗ (live trong cell < meta count); zombie ghi metaCell +
   *  fromMeta để giết trừ đúng cell gốc, khu đã dọn không spawn lại.
   *  Trả số zombie đã spawn. */
  spawnInitial(): number {
    const h = this.host;
    if (!h.hasMap()) return 0;
    const zombiePop = h.pop();
    if (!zombiePop) return 0;
    const zombies = h.zombies();
    const p = h.player();
    const roads = h.roads();
    if (roads.length === 0) return 0;
    const zMult = h.difficultyMult();
    const targetZ = Math.min(ZOMBIE_SLOTS, Math.round(130 * zMult));
    const liveInCell = new Map<string, number>();
    for (let i = 0; i < targetZ; i++) {
      const r = roads[(i * 19 + 7) % roads.length];
      const pt = r.pts[Math.floor(r.pts.length / 2)];
      if (Math.hypot(pt[0] - p.x, pt[1] - p.z) < 28) continue;
      const key = metaCellKey(h.zoneSlug(), pt[0], pt[1]);
      const cell = zombiePop.meta.get(key);
      const live = liveInCell.get(key) ?? 0;
      if (!cell || live >= cell.count) continue;
      liveInCell.set(key, live + 1);
      const roll = i % 12;
      const kind: 'walker' | 'runner' | 'brute' = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
      const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
      const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
      const a = (i * 2.39996) % (Math.PI * 2);
      zombies.push({ x: pt[0], z: pt[1], vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, fromMeta: true, metaCell: key });
      h.index().insert(zombies.length - 1, pt[0], pt[1]); // S3 (i là vòng lặp, có `continue` nên slot = length - 1)
    }
    return zombies.length;
  }

  /** Spawn bầy công thành đêm nay: quân số siegeSize(ngày) — 15 +
   *  1/ngày (trần 40) — ở điểm trống ngoài trời vòng 60–110m
   *  quanh người chơi (pickSiegeSpots: không trong nhà/nước), rồi kéo
   *  cả bầy về phía người chơi bằng tiếng động 200m (SIEGE3D).
   *  Trả số zombie đã spawn (0 khi hết chỗ trong slot mesh /
   *  không tìm được điểm). */
  spawnSiegeHorde(): number {
    const h = this.host;
    if (!h.hasMap()) return 0;
    const n = siegeSize(h.day());
    const p = h.player();
    const spots = pickSiegeSpots(n, Math.random, p.x, p.z,
      (x, z) => h.hitBuilding(x, z),
      (x, z) => h.inWater(x, z));
    const zMult = h.difficultyMult();
    this.siegeZombieIdx = [];
    let spawned = 0;
    const zombies = h.zombies();
    for (const s of spots) {
      if (zombies.length >= ZOMBIE_SLOTS) break;
      const i = zombies.length;
      const roll = i % 12;
      const kind: 'walker' | 'runner' | 'brute' = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
      const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
      const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
      const a = (i * 2.39996) % (Math.PI * 2);
      zombies.push({ x: s.x, z: s.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, siege: true });
      h.index().insert(i, s.x, s.z); // S3: zombie mới vào index ngay (combat.alert ngay sau đó phải thấy nó)
      this.siegeZombieIdx.push(i);
      spawned++;
    }
    if (spawned > 0) h.alert(p.x, p.z, SIEGE3D.alertRadius, true);
    return spawned;
  }

  /** Bầy tan sau 05:00: mỗi zombie công thành còn sống được điều
   *  hướng tới 1 điểm cách người chơi 250m (đi xa dần như bầy di cư
   *  thường — không xóa zombie, không hồi sinh). Zombie đang đập
   *  cửa thì ở lại với cánh cửa (redirectZombie bỏ qua chúng). */
  disperseSiegeHorde(): void {
    const h = this.host;
    const a = Math.random() * Math.PI * 2;
    const p = h.player();
    const tx = p.x + Math.cos(a) * SIEGE3D.disperseDist;
    const tz = p.z + Math.sin(a) * SIEGE3D.disperseDist;
    const zombies = h.zombies();
    for (const i of this.siegeZombieIdx) {
      const zb = zombies[i];
      if (zb?.alive) h.ai().redirectZombie(i, zb, tx, tz);
    }
    this.siegeZombieIdx = [];
  }

  /** Nhân vật mới: dọn state đêm công thành đang diễn ra của nhân
   *  vật cũ (lịch là hàm hash theo ngày nên tự reset theo ngày 1). */
  clearSiegeIdx(): void {
    this.siegeZombieIdx = [];
  }

  /** Nhân vật mới: dọn chỉ số bầy cuối của nhân vật cũ (chỉ là sổ
   *  sách trong phiên chơi, không lưu save). */
  clearEscapeIdx(): void {
    this.escapeZombieIdx = [];
  }

  /** loop9-escape: spawn bầy cuối lúc 14:00 ngày bay — quân số
   *  escapeHordeSize(ngày) (10 + 2×stage xói mòn, trần 30), ở điểm
   *  trống ngoài trời vòng 60–110m quanh người chơi (pickSiegeSpots
   *  như bầy công thành), rồi kéo cả bầy về phía người chơi bằng
   *  tiếng động 200m. Bầy KHÔNG tan sau 15:00 — lỡ chuyến thì chúng
   *  ở lại như zombie thường. Trả số zombie đã spawn. */
  spawnEscapeHorde(): number {
    const h = this.host;
    if (!h.hasMap()) return 0;
    const n = escapeHordeSize(h.day());
    const p = h.player();
    const spots = pickSiegeSpots(n, Math.random, p.x, p.z,
      (x, z) => h.hitBuilding(x, z),
      (x, z) => h.inWater(x, z));
    const zMult = h.difficultyMult();
    this.escapeZombieIdx = [];
    let spawned = 0;
    const zombies = h.zombies();
    for (const s of spots) {
      if (zombies.length >= ZOMBIE_SLOTS) break;
      const i = zombies.length;
      const roll = i % 12;
      const kind: 'walker' | 'runner' | 'brute' = roll === 0 ? 'brute' : roll <= 2 ? 'runner' : 'walker';
      const maxHp = Math.round((kind === 'brute' ? 150 : kind === 'runner' ? 50 : 70) * zMult);
      const speed = kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0;
      const a = (i * 2.39996) % (Math.PI * 2);
      zombies.push({ x: s.x, z: s.z, vx: Math.cos(a), vz: Math.sin(a), hp: maxHp, maxHp, speed, kind, scale: kind === 'brute' ? 1.4 : 1.0, alive: true, hitFlash: 0, atkCd: 0, phase: i, siege: true });
      h.index().insert(i, s.x, s.z); // S3: zombie mới vào index ngay (combat.alert ngay sau đó phải thấy nó)
      this.escapeZombieIdx.push(i);
      spawned++;
    }
    if (spawned > 0) h.alert(p.x, p.z, ESCAPE3D.hordeAlertRadius, true);
    return spawned;
  }
}
