// Zombie meta-population kiểu Zomboid (refactor S9) — module THUẦN,
// không import three, không chạm DOM. Thế giới 900 zombie (x5 so với
// cap 180 cũ), chỉ ~250 con gần người chơi là entity thật; còn lại
// chỉ là con số theo cell 300×300m — đúng mẫu Zomboid: vùng chưa load
// chỉ tính bằng con số theo cell, chỉ cell người chơi + xung quanh
// mới mô phỏng đầy đủ.
//
// MÔ HÌNH ĐẾM (đọc kỹ trước khi sửa — sai là phố đã dọn đầy lại):
// meta.count = TỔNG dân số thế giới, BAO GỒM cả zombie đang sống
// (live). materialize KHÔNG trừ meta (nó chỉ "hiện hình" số đã có);
// giết zombie sống (fromMeta) thì noteKill trừ meta; dematerialize
// (đi xa >300m) KHÔNG đổi meta — con đó vẫn còn trong cell, quay
// lại là materialize lại đúng số. Respawn/migrate chỉ đổi meta.
// Hệ quả: giết 10 con gần → meta cell giảm đúng 10; khu đã dọn
// không tự đầy lại trừ khi respawn 72h (10%, cell unseen ≥16h)
// hoặc di cư từ cell kề về phía tiếng động lớn.

import { onHour } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export type ZombieDifficulty = 'normal' | 'hard' | 'apocalypse';
export type PopKind = 'walker' | 'runner' | 'brute';

/** Kích thước 1 cell meta = 1 cell Zomboid (300×300m). */
export const META_CELL_SIZE = 300;
/** Số zombie thật tối đa cùng lúc (live cap). */
export const LIVE_CAP = 250;
/** Số slot InstancedMesh zombie (live cap + 6 slot dự phòng cho
 *  siege/debug/autotest spawn trực tiếp, vẫn 3 draw call). */
export const ZOMBIE_SLOTS = 256;
/** Mục tiêu dân số mỗi quận ở độ khó normal (900 toàn thế giới). */
export const WORLD_PER_ZONE = 225;
/** Đích số live gần người chơi (≤300m) mà materialize bù tới —
 *  đủ đông để thấy x5 (trước đây ~18 con trong 300m), vẫn nhẹ cho
 *  tier AI. LiveCap 250 là trần cứng cho đợt bùng (siege + dồn). */
export const NEAR_TARGET = 60;
/** Tối đa zombie materialize thêm mỗi tick (1 giây) — tránh cả
 *  đám hiện ra cùng 1 frame. */
export const PER_TICK_CAP = 10;
/** Ngưỡng tier AI theo khoảng cách từ người chơi (m). */
export const TIER0_DIST = 40;
export const TIER1_DIST = 120;
export const TIER2_DIST = 300;
/** Bình phương các ngưỡng trên — so sánh dx*dx+dz*dz thẳng, khỏi
 *  Math.hypot mỗi zombie mỗi frame (Q6). */
export const TIER0_DIST_SQ = TIER0_DIST * TIER0_DIST;
export const TIER1_DIST_SQ = TIER1_DIST * TIER1_DIST;
export const TIER2_DIST_SQ = TIER2_DIST * TIER2_DIST;
/** Tier 2 xa hơn mức này thì giấu mesh (ngoài tầm camera). */
export const RENDER_HIDE_DIST = 150;
/** Bình phương RENDER_HIDE_DIST (Q6). */
export const RENDER_HIDE_DIST_SQ = RENDER_HIDE_DIST * RENDER_HIDE_DIST;
/** Separation: đẩy nhau ra khi gần hơn mức này (m). */
export const SEPARATION_DIST = 0.8;
/** Luật Zomboid B42: respawn 10% mục tiêu cell / 72 giờ game,
 *  chỉ khi cell không có người nhìn ≥16 giờ. */
export const RESPAWN_HOURS = 72;
export const RESPAWN_UNSEEN_HOURS = 16;
export const RESPAWN_MULT = 0.1;

export function difficultyMult(d: ZombieDifficulty): number {
  return d === 'apocalypse' ? 1.4 : d === 'hard' ? 1.2 : 1.0;
}

/** Cell meta: dân số + thành phần + mục tiêu + đồng hồ respawn.
 *  `target` là mục tiêu ban đầu của cell (respawn không vượt quá);
 *  `lastSeenAbsMin`/`lastRespawnAbsMin` tính theo phút game tuyệt
 *  đối (nowAbsMin); -1 nghĩa là chưa bao giờ thấy/hồi sinh. */
export interface MetaCell {
  count: number;
  runners: number;
  brutes: number;
  target: number;
  lastSeenAbsMin: number;
  lastRespawnAbsMin: number;
}

export interface ZombiePop {
  meta: Map<string, MetaCell>;
  liveCap: number;
  worldTarget: number;
  difficulty: ZombieDifficulty;
}

export interface PlannedSpawn {
  key: string;
  kind: PopKind;
}

export interface LiveCellCount {
  count: number;
  runners: number;
  brutes: number;
}

/** Key cell meta: `${zone}:${cx},${cz}` (cx = floor(x/300)). */
export function metaCellKey(zone: string, x: number, z: number): string {
  return `${zone}:${Math.floor(x / META_CELL_SIZE)},${Math.floor(z / META_CELL_SIZE)}`;
}

// --- Lưới cell có người ở theo quận ---------------------------------------
// Sinh từ public/maps/*.json (điểm đường + đỉnh nhà rơi vào cell nào
// thì cell đó có người ở) — xem check_zombiepop3d.mjs: check tự tính
// lại từ map JSON và đối chiếu đúng tập này, map regen thì check fail
// để nhắc cập nhật list. Bach-mai dài vì hành lang đường sắt lên tới
// z≈5254 vẫn có đường.
const ZONE_CELLS: Record<string, string[]> = {
  'hoang-cau': ['-1,-1', '-1,-2', '-1,-3', '-1,-4', '-1,-5', '-1,-6', '-1,0', '-1,1', '-1,2', '-2,-1', '-2,-2', '-2,-3', '-2,0', '-2,1', '-2,2', '-2,3', '-3,-1', '-3,-2', '-3,-3', '-3,-4', '-3,0', '-3,1', '-3,2', '-4,-1', '-4,-2', '-4,0', '0,-1', '0,-2', '0,-3', '0,-4', '0,0', '0,1', '0,2', '0,3', '0,4', '1,-1', '1,-2', '1,-3', '1,-4', '1,0', '1,1', '1,2', '1,3', '1,4', '2,-1', '2,-2', '2,-3', '2,-4', '2,-5', '2,0', '2,1', '2,2', '3,-1', '3,-2', '3,0', '3,2', '3,3'], // 57 cell
  'pho-co': ['-1,-1', '-1,-2', '-1,-3', '-1,-4', '-1,0', '-1,1', '-1,2', '-1,3', '-2,-1', '-2,-2', '-2,-3', '-2,-4', '-2,0', '-2,1', '-2,2', '-2,3', '-3,-1', '-3,-2', '-3,-3', '-3,-4', '-3,0', '-3,1', '-3,2', '-3,3', '-4,-1', '-4,-2', '-4,-3', '-4,0', '-4,1', '-4,2', '0,-1', '0,-2', '0,-3', '0,-4', '0,0', '0,1', '0,2', '0,3', '1,-1', '1,-2', '1,-3', '1,0', '1,1', '1,2', '1,3', '2,-1', '2,-2', '2,-3', '2,-4', '2,0', '2,1', '2,2', '2,3', '3,-2', '3,0', '3,1', '3,2', '3,3', '3,4', '4,-3', '4,-4', '4,4'], // 62 cell
  'ga-hanoi': ['-1,-1', '-1,-2', '-1,-3', '-1,-4', '-1,0', '-1,1', '-1,2', '-1,3', '-1,4', '-2,-1', '-2,-2', '-2,-3', '-2,-4', '-2,0', '-2,1', '-2,2', '-2,3', '-2,4', '-3,-1', '-3,-2', '-3,-3', '-3,-4', '-3,0', '-3,1', '-3,2', '-3,3', '-4,-1', '-4,-2', '-4,-3', '-4,0', '-4,1', '-4,2', '-4,3', '-5,0', '-6,0', '-6,1', '0,-1', '0,-2', '0,-3', '0,-4', '0,0', '0,1', '0,2', '0,3', '1,-1', '1,-2', '1,-3', '1,-4', '1,0', '1,1', '1,2', '1,3', '1,4', '2,-1', '2,-2', '2,-3', '2,-4', '2,0', '2,1', '2,2', '3,-1', '3,-2', '3,-3', '3,-4', '3,0', '3,1', '3,2'], // 67 cell
  'bach-mai': ['-1,-1', '-1,-2', '-1,-3', '-1,-4', '-1,-5', '-1,-6', '-1,0', '-1,1', '-1,10', '-1,11', '-1,12', '-1,13', '-1,14', '-1,15', '-1,16', '-1,2', '-1,3', '-1,4', '-1,6', '-1,8', '-2,-1', '-2,-2', '-2,-3', '-2,0', '-2,1', '-2,2', '-2,3', '-3,-1', '-3,-2', '-3,-3', '-3,-4', '-3,0', '-3,1', '-3,2', '-3,3', '-4,-1', '-4,-2', '-4,-3', '-4,0', '-4,1', '-5,0', '-5,1', '-6,0', '0,-1', '0,-2', '0,-3', '0,-5', '0,-6', '0,0', '0,1', '0,13', '0,14', '0,15', '0,17', '0,2', '0,3', '1,-1', '1,-2', '1,-3', '1,-4', '1,-5', '1,0', '1,1', '1,2', '1,3', '1,4', '2,-1', '2,-2', '2,-3', '2,-4', '2,-5', '2,0', '2,1', '2,2', '2,3', '3,-2', '3,-3', '3,0', '3,2', '4,2', '5,3', '6,2', '6,3', '7,2', '8,2'], // 85 cell
};

/** Mọi key cell theo quận, đã sắp xếp (để chia remainder ổn định). */
export function zoneCellKeys(zone: string): string[] {
  return ZONE_CELLS[zone] ? [...ZONE_CELLS[zone]] : [];
}

/** Tier AI theo bình phương khoảng cách (dx*dx+dz*dz) — cùng ngưỡng
 *  với zombieTierFor nhưng không cần Math.hypot (Q6: vòng zombie
 *  250 con/frame chỉ cần biết tier, không cần số mét thật). */
export function zombieTierForSq(distSq: number): 0 | 1 | 2 | 3 {
  if (distSq <= TIER0_DIST_SQ) return 0;
  if (distSq <= TIER1_DIST_SQ) return 1;
  if (distSq <= TIER2_DIST_SQ) return 2;
  return 3;
}

/** Tier AI theo khoảng cách từ người chơi (m). */
export function zombieTierFor(dist: number): 0 | 1 | 2 | 3 {
  return zombieTierForSq(dist * dist);
}

/** Tier này có chạy step ở frame này không (frameNo tăng mỗi frame
 *  render; slot = vị trí zombie trong mảng — lệch pha để không dồn
 *  tất cả vào cùng 1 frame). Tier 0 mỗi frame, tier 1 mỗi 4 frame,
 *  tier 2 mỗi 60 frame (~1 lần/giây ở 60fps), tier 3 không chạy. */
export function shouldStepTier(tier: 0 | 1 | 2 | 3, frameNo: number, slot: number): boolean {
  if (tier === 0) return true;
  if (tier === 1) return (frameNo + slot) % 4 === 0;
  if (tier === 2) return frameNo % 60 === ((slot % 60) + 60) % 60;
  return false;
}

/** Vector đẩy a ra khỏi b khi gần hơn minDist (separation tier 0–1).
 *  Ghi vào `out` tái dùng (không cấp phát object mới mỗi neighbour);
 *  {dx, dz} = nửa khoảng thiếu (mỗi bên chịu một nửa khi cả hai
 *  cùng chạy); 0 khi đã đủ xa hoặc trùng vị trí (trùng thì đẩy +X). */
export function separationPush(ax: number, az: number, bx: number, bz: number, out: { dx: number; dz: number }, minDist = SEPARATION_DIST): void {
  const dx = ax - bx;
  const dz = az - bz;
  const d = Math.hypot(dx, dz);
  if (d >= minDist) { out.dx = 0; out.dz = 0; return; }
  if (d < 1e-6) { out.dx = minDist / 2; out.dz = 0; return; }
  const push = (minDist - d) / 2;
  out.dx = (dx / d) * push;
  out.dz = (dz / d) * push;
}

/** Loại zombie thứ j trong 1 cell (chu kỳ 12 như spawn cũ:
 *  0 brute, 1–2 runner, còn lại walker). */
function kindAt(j: number): PopKind {
  const r = ((j % 12) + 12) % 12;
  return r === 0 ? 'brute' : r <= 2 ? 'runner' : 'walker';
}

function makeCell(count: number, target: number): MetaCell {
  let runners = 0;
  let brutes = 0;
  for (let j = 0; j < count; j++) {
    const k = kindAt(j);
    if (k === 'runner') runners++;
    else if (k === 'brute') brutes++;
  }
  return { count, runners, brutes, target, lastSeenAbsMin: 0, lastRespawnAbsMin: 0 };
}

/** Khởi tạo dân số toàn thế giới: mỗi quận WORLD_PER_ZONE × zMult,
 *  chia đều cho các cell có người ở của quận (remainder rải cho các
 *  cell đầu theo thứ tự key đã sắp — tổng đúng tuyệt đối). */
export function initZombiePop(difficulty: ZombieDifficulty): ZombiePop {
  const meta = new Map<string, MetaCell>();
  let worldTarget = 0;
  for (const zone of Object.keys(ZONE_CELLS)) {
    const keys = zoneCellKeys(zone);
    const zoneTarget = Math.round(WORLD_PER_ZONE * difficultyMult(difficulty));
    worldTarget += zoneTarget;
    const base = Math.floor(zoneTarget / keys.length);
    const rem = zoneTarget - base * keys.length;
    keys.forEach((ck, idx) => {
      const count = base + (idx < rem ? 1 : 0);
      meta.set(`${zone}:${ck}`, makeCell(count, count));
    });
  }
  return { meta, liveCap: LIVE_CAP, worldTarget, difficulty };
}

export function totalZombies(pop: ZombiePop): number {
  let n = 0;
  for (const c of pop.meta.values()) n += c.count;
  return n;
}

export function zoneTotal(pop: ZombiePop, zone: string): number {
  let n = 0;
  for (const [k, c] of pop.meta.entries()) if (k.startsWith(`${zone}:`)) n += c.count;
  return n;
}

/** Chọn loại cho 1 spawn từ phần còn lại của cell (ưu tiên theo
 *  chu kỳ 12, hết loại nào thì lấy loại còn). */
function pickKind(rem: LiveCellCount, n: number): PopKind {
  const k = kindAt(n);
  if (k === 'brute' && rem.brutes > 0) return 'brute';
  if (k === 'runner' && rem.runners > 0) return 'runner';
  if (k === 'walker' && rem.count - rem.runners - rem.brutes > 0) return 'walker';
  if (rem.brutes > 0) return 'brute';
  if (rem.runners > 0) return 'runner';
  return 'walker';
}

/**
 * Lên kế hoạch materialize: zombie từ các cell trong 300m quanh
 * người chơi, tối đa `budget` con. Mỗi cell chỉ cho tới mức
 * `cell.count - liveByCell` (live đã có KHÔNG spawn lại) — meta
 * KHÔNG bị trừ ở đây (xem mô hình đếm ở đầu file). Rải đều: mỗi
 * vòng lấy tối đa 1 con/cell để không dồn cả đám từ 1 cell.
 * `liveByCell` do main3d đếm từ mảng zombie sống (chỉ fromMeta,
 * theo metaCell gốc của chúng). Trả danh sách {key, kind}; main3d
 * tự chọn vị trí trên đường trong cell, đặt thất bại thì bỏ qua
 * (tick sau lên kế hoạch lại — không mất zombie).
 */
export function materialize(
  pop: ZombiePop,
  zone: string,
  px: number,
  pz: number,
  budget: number,
  liveByCell: Map<string, LiveCellCount>,
): PlannedSpawn[] {
  const out: PlannedSpawn[] = [];
  if (budget <= 0) return out;
  const pcx = Math.floor(px / META_CELL_SIZE);
  const pcz = Math.floor(pz / META_CELL_SIZE);
  // 3×3 cell quanh người chơi; cell nào còn trống mới cho spawn.
  const cands: { key: string; rem: LiveCellCount }[] = [];
  for (let cx = pcx - 1; cx <= pcx + 1; cx++) {
    for (let cz = pcz - 1; cz <= pcz + 1; cz++) {
      const key = `${zone}:${cx},${cz}`;
      const cell = pop.meta.get(key);
      if (!cell) continue;
      const live = liveByCell.get(key) ?? { count: 0, runners: 0, brutes: 0 };
      const rem: LiveCellCount = {
        count: Math.max(0, cell.count - live.count),
        runners: Math.max(0, cell.runners - live.runners),
        brutes: Math.max(0, cell.brutes - live.brutes),
      };
      if (rem.count > 0) cands.push({ key, rem });
    }
  }
  // Rải đều theo vòng: mỗi lượt 1 con/cell.
  let n = 0;
  while (out.length < budget) {
    let progressed = false;
    for (const c of cands) {
      if (out.length >= budget) break;
      if (c.rem.count <= 0) continue;
      const kind = pickKind(c.rem, n);
      n++;
      c.rem.count--;
      if (kind === 'runner') c.rem.runners--;
      else if (kind === 'brute') c.rem.brutes--;
      out.push({ key: c.key, kind });
      progressed = true;
    }
    if (!progressed) break;
  }
  return out;
}

/**
 * Dematerialize: zombie sống đi xa >300m thì gỡ entity khỏi mảng
 * live (main3d splice). Meta KHÔNG đổi — con đó vẫn là 1 số trong
 * cell gốc, quay lại là materialize lại đúng số. Trả key cell của
 * zombie (để log/test); không tìm thấy cell thì trả key tính từ vị
 * trí (cell đó có thể chưa có trong meta — không tạo mới).
 */
export function dematerialize(pop: ZombiePop, zone: string, z: { x: number; z: number; kind: PopKind }): string {
  void pop;
  return metaCellKey(zone, z.x, z.z);
}

/**
 * Ghi nhận 1 zombie fromMeta bị giết: trừ meta cell gốc của nó
 * (originCell nếu có, không thì cell tại vị trí chết) — cả count
 * lẫn bộ đếm theo loại, kẹp ở 0. Trả true nếu trừ được (cell có
 * số để trừ); zombie không-fromMeta (siege/debug/autotest) không
 * gọi hàm này.
 */
export function noteKill(
  pop: ZombiePop,
  zone: string,
  x: number,
  z: number,
  kind: PopKind,
  originCell?: string,
): boolean {
  const key = originCell ?? metaCellKey(zone, x, z);
  const cell = pop.meta.get(key);
  if (!cell || cell.count <= 0) return false;
  cell.count--;
  if (kind === 'runner' && cell.runners > 0) cell.runners--;
  else if (kind === 'brute' && cell.brutes > 0) cell.brutes--;
  return true;
}

/** Đánh dấu các cell trong 300m quanh người chơi là "vừa thấy" ở
 *  thời điểm nowAbsMin (phục vụ luật respawn unseen ≥16h). */
export function touchCellsNear(pop: ZombiePop, zone: string, px: number, pz: number, nowAbsMin: number): void {
  const pcx = Math.floor(px / META_CELL_SIZE);
  const pcz = Math.floor(pz / META_CELL_SIZE);
  for (let cx = pcx - 1; cx <= pcx + 1; cx++) {
    for (let cz = pcz - 1; cz <= pcz + 1; cz++) {
      const cell = pop.meta.get(`${zone}:${cx},${cz}`);
      if (cell) cell.lastSeenAbsMin = nowAbsMin;
    }
  }
}

/**
 * Hồi sinh theo giờ (Zomboid B42): mỗi cell thiếu người (count <
 * target), không ai nhìn ≥16 giờ, và đã ≥72 giờ kể từ lần hồi
 * sinh trước thì hồi thêm tối đa 10% mục tiêu (ít nhất 1 con,
 * toàn walker — bầy mới kéo tới). Trả số zombie đã hồi.
 */
export function respawnMeta(pop: ZombiePop, zone: string, nowAbsMin: number): number {
  let added = 0;
  for (const [k, cell] of pop.meta.entries()) {
    if (!k.startsWith(`${zone}:`)) continue;
    if (cell.count >= cell.target) continue;
    if (nowAbsMin - cell.lastSeenAbsMin < RESPAWN_UNSEEN_HOURS * 60) continue;
    if (nowAbsMin - cell.lastRespawnAbsMin < RESPAWN_HOURS * 60) continue;
    const add = Math.min(Math.max(1, Math.floor(cell.target * RESPAWN_MULT)), cell.target - cell.count);
    if (add <= 0) continue;
    cell.count += add;
    cell.lastRespawnAbsMin = nowAbsMin;
    added += add;
  }
  return added;
}

/**
 * Di cư meta theo giờ về phía tiếng động lớn: mỗi cell trong bán
 * kính gửi tối đa 10% dân số (ít nhất 1 con nếu cell còn zombie —
 * mật độ normal chỉ 3–4 con/cell nên floor(10%) = 0 sẽ làm di cư
 * chết hẳn) sang cell kề gần nguồn hơn (thử chéo → ngang → dọc,
 * chỉ sang cell có người ở). Tổng toàn thế giới giữ nguyên (chỉ
 * chuyển số, không sinh thêm). `rng` mặc định Math.random — check
 * truyền RNG seed cố định.
 */
export function migrateMeta(
  pop: ZombiePop,
  zone: string,
  noise: { x: number; z: number; r: number }[],
): number {
  let moved = 0;
  for (const n of noise) {
    const scx = Math.floor(n.x / META_CELL_SIZE);
    const scz = Math.floor(n.z / META_CELL_SIZE);
    for (const [k, cell] of pop.meta.entries()) {
      if (!k.startsWith(`${zone}:`)) continue;
      if (cell.count <= 0) continue;
      const [, cxcz] = k.split(':');
      const [cx, cz] = cxcz.split(',').map(Number);
      const ccx = (cx + 0.5) * META_CELL_SIZE;
      const ccz = (cz + 0.5) * META_CELL_SIZE;
      if (Math.hypot(ccx - n.x, ccz - n.z) > n.r) continue;
      if (cx === scx && cz === scz) continue;
      const step = Math.max(1, Math.floor(cell.count * 0.1));
      if (step <= 0) continue;
      const dx = Math.sign(scx - cx);
      const dz = Math.sign(scz - cz);
      const tries = [`${dx},${dz}`, `${dx},0`, `0,${dz}`];
      let dest: string | null = null;
      for (const t of tries) {
        if (t === '0,0') continue;
        const [ox, oz] = t.split(',').map(Number);
        const dk = `${zone}:${cx + ox},${cz + oz}`;
        if (pop.meta.has(dk)) { dest = dk; break; }
      }
      if (!dest) continue;
      const dcell = pop.meta.get(dest)!;
      // Chuyển theo tỉ lệ loại (walker trước, giữ tỉ lệ bầy).
      let left = step;
      const mvWalkers = Math.min(left, cell.count - cell.runners - cell.brutes);
      left -= mvWalkers;
      const mvRunners = Math.min(left, cell.runners);
      left -= mvRunners;
      const mvBrutes = Math.min(left, cell.brutes);
      const total = mvWalkers + mvRunners + mvBrutes;
      if (total <= 0) continue;
      cell.count -= total;
      cell.runners -= mvRunners;
      cell.brutes -= mvBrutes;
      dcell.count += total;
      dcell.runners += mvRunners;
      dcell.brutes += mvBrutes;
      moved += total;
    }
  }
  return moved;
}

/** Serialize toàn bộ meta (271 cell — vài KB, ghi vào save v5). */
export function serializeZombiePop(pop: ZombiePop): [string, MetaCell][] {
  return [...pop.meta.entries()].map(([k, c]) => [k, { ...c }]);
}

/**
 * Deserialize từ save (save cũ không có field → khởi tạo mới theo
 * độ khó). Chỉ nhận key cell đã biết, kẹp số hợp lệ (count ≥ 0,
 * runners/brutes ≤ count, target ≥ count... target giữ nguyên theo
 * init — save chỉ ghi đè count/loại/đồng hồ, không đổi target).
 */
export function deserializeZombiePop(
  rows: [string, MetaCell][] | undefined,
  difficulty: ZombieDifficulty = 'normal',
): ZombiePop {
  const pop = initZombiePop(difficulty);
  if (!Array.isArray(rows)) return pop;
  for (const [k, c] of rows) {
    const cell = pop.meta.get(k);
    if (!cell || !c || typeof c !== 'object') continue;
    const count = Math.max(0, Math.floor(Number(c.count) || 0));
    const runners = Math.max(0, Math.min(count, Math.floor(Number(c.runners) || 0)));
    const brutes = Math.max(0, Math.min(count - runners, Math.floor(Number(c.brutes) || 0)));
    cell.count = count;
    cell.runners = runners;
    cell.brutes = brutes;
    const ls = Number(c.lastSeenAbsMin);
    if (Number.isFinite(ls)) cell.lastSeenAbsMin = ls;
    const lr = Number(c.lastRespawnAbsMin);
    if (Number.isFinite(lr)) cell.lastRespawnAbsMin = lr;
  }
  return pop;
}

// --- Hourly (S7): di cư + hồi sinh meta — block 8 của runHourlyTick ---
// Zomboid B42: di cư về phía tiếng động lớn trong giờ, hồi sinh 10%
// mục tiêu cell / 72 giờ, chỉ cell không ai nhìn ≥16 giờ. Diễn ra
// lặng, không toast. Block này không có trong plan §2.2(b) (viết
// trước S9) — đăng ký cuối cùng, sau block radio, giữ đúng thứ tự cũ.
export interface ZombiePopHourlyHost {
  /** Meta-population sống trong main3d (null trước khi loadZone tạo). */
  pop(): ZombiePop | null;
  /** Lấy + xóa sạch tiếng động lớn tích lũy trong giờ (main3d giữ). */
  drainLoudNoises(): { x: number; z: number; r: number }[];
}

export function registerZombiePopHourly(): void {
  onHour((ctx) => {
    const h = ctx.zombiePop; if (!h) return;
    const pop = h.pop(); if (!pop) return;
    const noises = h.drainLoudNoises();
    if (noises.length > 0) migrateMeta(pop, ctx.zoneSlug, noises);
    respawnMeta(pop, ctx.zoneSlug, ctx.nowAbsMin);
  }, { id: 'zombiepop' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `zombieMeta` (dân số zombie meta toàn thế giới) sống ở
// đây, đăng ký ở boot trong main3d.ts (registerZombiePopSave) — thay
// cho payload inline trong saveGame + khối restore trong loadZone.
// Đây là fragment DUY NHẤT phase 'pre-spawn': dân số meta phải có
// TRƯỚC khi loadZone spawn zombie — lần đầu của session thì restore
// từ save (nếu có), không thì khởi tạo mới theo độ khó; nhân vật mới
// đã init ở startNewCharacterRun, đổi quận trong session thì giữ bản
// trong bộ nhớ (không tua lại theo save).
export interface ZombiePopSaveHost {
  pop(): ZombiePop | null;
  setPop(p: ZombiePop | null): void;
  /** Độ khó hiện tại của session (state.difficulty). */
  difficulty(): ZombieDifficulty;
}
export function registerZombiePopSave(): void {
  registerSaveFragment({
    id: 'zombieMeta', keys: ['zombieMeta'], phase: 'pre-spawn',
    save: (ctx: SaveCtx) => {
      const p = ctx.zombiePop!.pop();
      return { zombieMeta: p ? serializeZombiePop(p) : undefined };
    },
    restore: (data, ctx) => {
      const h = ctx.zombiePop!;
      if (h.pop()) return;
      const saveDiff = (data.state as { difficulty?: string } | undefined)?.difficulty;
      const diff = saveDiff === 'hard' || saveDiff === 'apocalypse' ? saveDiff : h.difficulty();
      h.setPop(deserializeZombiePop(data.zombieMeta as [string, MetaCell][] | undefined, diff));
    },
  });
}
