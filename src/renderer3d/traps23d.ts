// Bẫy phòng thủ 3D — hố gai + hàng rào điện quanh căn cứ (đợt 6).
// Zombie trong Project Zomboid không tự né bẫy — nhưng người chơi
// xây phòng thủ quanh căn cứ là lối chơi chuẩn (barricade +
// generator + hàng rào điện là trụ cột của base defense B42): hố
// gai là bẫy thụ động rẻ tiền, hàng rào điện là bẫy chủ động đắt
// đỏ nhưng mạnh, đổi lại bằng điện + ắc-quy.
//
// LỆCH VANILLA CÓ CHỦ Ý (ghi rõ như mọi lệch khác): vanilla B42
// KHÔNG có hố gai hay hàng rào điện chế được — chỉ có bẫy thú nhỏ
// (đã có ở forage3d.ts), ván chắn cửa/cửa sổ và máy phát điện.
// Tính năng này là ý tưởng mới theo tinh thần defense của Zomboid:
// hố gai gây sát thương + kẹt chân (như bẫy gai của mod phòng thủ),
// hàng rào điện giật + choáng khi có điện (như hàng rào điện của
// mod "Electric Fences" — đổi lại bằng xăng máy phát / lưới điện).
// Zombie "né" hố đã thấy (50% lần 2) là luật riêng của game này để
// bẫy không thành tường sát thương vĩnh viễn.
//
// Thuần (không THREE/DOM). Mẫu: preserve3d.ts (đặt đồ ngoài trời
// [E] + save qua registry S8) + fire3d.ts (sát thương zombie theo
// khung qua zombieIndex) + power3d.ts (luật có điện: lưới / máy
// phát 22m) + generator3d.ts (xăng máy phát).
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { GENERATOR3D } from './generator3d';
import { gridOn, housePowered, type PowerGrid } from './power3d';

export const TRAPS2 = {
  // Hố gai [C]: 4 ván + 4 đinh, cần Chế tạo 1, +25 XP (ngang giá
  // phơi — cùng họ đồ gỗ đặt ngoài trời).
  pitCraftPlanks: 4,
  pitCraftNails: 4,
  pitCraftLevel: 1,
  pitCraftXp: 25,
  // Hàng rào điện [C]: 6 dây thừng + 4 phế liệu + 1 ắc-quy xe,
  // cần Chế tạo 2 + Cơ khí 1, +40 XP (đắt vì mạnh + cần điện).
  fenceCraftRope: 6,
  fenceCraftScrap: 4,
  fenceCraftBattery: 1,
  fenceCraftLevel: 2,
  fenceMechanicsLevel: 1,
  fenceCraftXp: 40,
  /** Số hố gai tối đa trong toàn thế giới (không phải mỗi quận —
   *  6 hố là đủ vây 1 căn cứ, nhiều hơn thành tường sát thương). */
  maxPits: 6,
  /** Bán kính kích hoạt của hố gai / hàng rào (m). */
  pitRadius: 1.5,
  fenceRadius: 1.5,
  /** Sát thương hố gai mỗi lần dính (walker 70 HP = 5 lần dính). */
  pitDamage: 15,
  /** Tỉ lệ kẹt chân 1 giờ game khi dính hố gai. */
  pitSnareChance: 0.25,
  /** Kẹt chân bao lâu (phút game). */
  pitSnareMinutes: 60,
  /** Độ bền hố gai mất mỗi lần dính (5 lần dính thì vỡ). */
  pitWearPerHit: 20,
  /** Sát thương hàng rào điện mỗi lần giật (walker = 3 lần giật). */
  fenceDamage: 25,
  /** Choáng sau khi bị giật (ms thật — zombie đứng yên, không
   *  cắn được trong lúc choáng). */
  fenceStunMs: 3000,
  /** Xăng máy phát tốn thêm mỗi lần giật (chỉ khi rào ăn điện
   *  máy phát; ăn lưới thì miễn phí). */
  fenceZapFuel: 1,
  /** Sau khi dính bẫy 1 lần, zombie không dính lại trong 5 giây
   *  thật (khỏi zombie đứng trên hố bị tính sát thương mỗi frame). */
  trapCooldownMs: 5000,
  /** Tỉ lệ zombie né hố gai ĐÃ thấy (đã dính 1 lần) khi đi qua
   *  lần nữa. */
  dodgeChance: 0.5,
  /** Tầm [E] của hố gai / hàng rào (như thùng mưa / giá phơi). */
  pitReach: 2.8,
  fenceReach: 2.8,
  /** Khoảng cách tối thiểu giữa 2 bẫy / với đồ đã dựng. */
  placeSpacing: 2,
  /** XP Sinh tồn khi đặt xong 1 bẫy (ngang bẫy thú 10 XP). */
  placeXp: 10,
} as const;

export interface SpikePit3D {
  /** id ổn định (sống qua save/load — zombie nhớ hố theo id). */
  id: number;
  x: number;
  z: number;
  zone: string;
  /** Độ bền 0..100 — mỗi lần dính −20, về 0 thì vỡ (tự dỡ). */
  cond: number;
}

export interface ElectricFence3D {
  /** id ổn định (sống qua save/load). */
  id: number;
  x: number;
  z: number;
  zone: string;
  /** Số lần đã giật (hiển thị ở prompt [E]). */
  zaps: number;
}

export function newSpikePit3D(id: number, x: number, z: number, zone: string): SpikePit3D {
  return { id, x, z, zone, cond: 100 };
}

export function newElectricFence3D(id: number, x: number, z: number, zone: string): ElectricFence3D {
  return { id, x, z, zone, zaps: 0 };
}

/** Hố gai trong quận hiện tại (bẫy theo quận như thùng mưa/giá). */
export function pitsHere(pits: readonly SpikePit3D[], zone: string): SpikePit3D[] {
  return pits.filter((p) => (p.zone ?? zone) === zone);
}

/** Hàng rào điện trong quận hiện tại. */
export function fencesHere(fences: readonly ElectricFence3D[], zone: string): ElectricFence3D[] {
  return fences.filter((f) => (f.zone ?? zone) === zone);
}

/** Zombie tối thiểu bẫy cần — Zombie3D trong main3d.ts thỏa
 *  interface này (structural typing), module không import main3d.
 *  `seenPits` chỉ sống trong phiên chơi (zombie không lưu save). */
export interface TrapZombie {
  x: number; z: number; hp: number; alive: boolean;
  /** Phút game tuyệt đối tới khi hết kẹt chân (hố gai). */
  snareUntilAbsMin?: number;
  /** Mốc ms thật (performance.now) tới khi hết choáng (rào điện). */
  stunUntilMs?: number;
  /** Mốc ms thật tới khi dính bẫy lại được (chống spam/frame). */
  trapCdUntilMs?: number;
  /** Id các hố gai zombie này đã dính (đã "thấy") — lần sau
   *  đi qua có 50% né. */
  seenPits?: Set<number>;
}

/** Zombie có đang bị kẹt chân (hố gai) hoặc choáng (rào điện)
 *  không — main3d bỏ qua step AI + cổng cắn khi bị giữ. */
export function isZombieHeld(zb: TrapZombie, nowAbsMin: number, nowMs: number): boolean {
  return (zb.snareUntilAbsMin ?? 0) > nowAbsMin || (zb.stunUntilMs ?? 0) > nowMs;
}

// --- Chế tạo [C] -------------------------------------------------------------

export function canCraftSpikePit(planks: number, nails: number, carpentryLevel: number): { ok: boolean; reason: string } {
  if (carpentryLevel < TRAPS2.pitCraftLevel) return { ok: false, reason: `Cần Mộc ${TRAPS2.pitCraftLevel} (đang ${carpentryLevel})` };
  if (planks < TRAPS2.pitCraftPlanks) return { ok: false, reason: `Thiếu ${TRAPS2.pitCraftPlanks - planks} Ván gỗ` };
  if (nails < TRAPS2.pitCraftNails) return { ok: false, reason: `Thiếu ${TRAPS2.pitCraftNails - nails} Đinh` };
  return { ok: true, reason: '' };
}

export function spikePitCraftBlocker(planks: number, nails: number, carpentryLevel: number): string {
  return canCraftSpikePit(planks, nails, carpentryLevel).reason || 'Thiếu đồ';
}

export function canCraftElectricFence(
  rope: number, scrap: number, battery: number, carpentryLevel: number, mechanicsLevel: number,
): { ok: boolean; reason: string } {
  if (carpentryLevel < TRAPS2.fenceCraftLevel) return { ok: false, reason: `Cần Mộc ${TRAPS2.fenceCraftLevel} (đang ${carpentryLevel})` };
  if (mechanicsLevel < TRAPS2.fenceMechanicsLevel) return { ok: false, reason: `Cần Cơ khí ${TRAPS2.fenceMechanicsLevel} (đang ${mechanicsLevel})` };
  if (rope < TRAPS2.fenceCraftRope) return { ok: false, reason: `Thiếu ${TRAPS2.fenceCraftRope - rope} Dây thừng` };
  if (scrap < TRAPS2.fenceCraftScrap) return { ok: false, reason: `Thiếu ${TRAPS2.fenceCraftScrap - scrap} Phế liệu` };
  if (battery < TRAPS2.fenceCraftBattery) return { ok: false, reason: `Thiếu ${TRAPS2.fenceCraftBattery - battery} Ắc-quy xe` };
  return { ok: true, reason: '' };
}

export function electricFenceCraftBlocker(
  rope: number, scrap: number, battery: number, carpentryLevel: number, mechanicsLevel: number,
): string {
  return canCraftElectricFence(rope, scrap, battery, carpentryLevel, mechanicsLevel).reason || 'Thiếu đồ';
}

// --- Đặt bẫy -----------------------------------------------------------------

export interface Trap2World3D {
  inBounds(x: number, z: number): boolean;
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
  roadEdgeDist(x: number, z: number): number;
  builtNear(x: number, z: number, r: number): boolean;
  barrelNear(x: number, z: number, r: number): boolean;
  rackNear(x: number, z: number, r: number): boolean;
  pitNear(x: number, z: number, r: number): boolean;
  fenceNear(x: number, z: number, r: number): boolean;
}

/** Đặt hố gai ở (x, z) có hợp lệ không — cùng luật với giá phơi /
 *  thùng mưa (chỉ ngoài trời, không trên đường/nước, không sát đồ
 *  đã dựng) + tối đa 6 hố toàn thế giới. */
export function canPlaceSpikePitAt3D(
  x: number, z: number, world: Trap2World3D, pitCount: number,
): { ok: boolean; reason: string } {
  if (pitCount >= TRAPS2.maxPits) return { ok: false, reason: `Đã đặt tối đa ${TRAPS2.maxPits} hố gai!` };
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đặt hố gai được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Hố gai phải đặt ngoài trời!' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đặt hố gai được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.barrelNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có thùng rồi' };
  if (world.rackNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có giá phơi rồi' };
  if (world.pitNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có hố gai rồi' };
  if (world.fenceNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có hàng rào điện rồi' };
  return { ok: true, reason: '' };
}

/** Đặt hàng rào điện ở (x, z) có hợp lệ không — cùng luật hố gai,
 *  trừ không có giới hạn số lượng (ắc-quy là giới hạn thật). */
export function canPlaceFenceAt3D(
  x: number, z: number, world: Trap2World3D,
): { ok: boolean; reason: string } {
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đặt hàng rào điện được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Hàng rào điện phải đặt ngoài trời!' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đặt hàng rào điện được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.barrelNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có thùng rồi' };
  if (world.rackNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có giá phơi rồi' };
  if (world.pitNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có hố gai rồi' };
  if (world.fenceNear(x, z, TRAPS2.placeSpacing)) return { ok: false, reason: 'Chỗ này đã có hàng rào điện rồi' };
  return { ok: true, reason: '' };
}

// --- Kích hoạt bẫy -----------------------------------------------------------

export interface PitTriggerResult {
  triggered: boolean;
  /** Zombie né (đã thấy hố, lăn 50% trúng) — không mất máu/mòn. */
  dodged: boolean;
  /** Kẹt chân 1 giờ game. */
  snared: boolean;
  /** Hố vỡ sau lần dính này (độ bền về 0). */
  broke: boolean;
  /** Sát thương gây ra (0 khi không dính). */
  damage: number;
}

const PIT_NO_TRIGGER: PitTriggerResult = { triggered: false, dodged: false, snared: false, broke: false, damage: 0 };

/** Zombie (x, z) có dính hố gai này không — gọi 1 lần mỗi frame
 *  cho mỗi zombie trong bán kính hố (tick khung trong main3d).
 *  Đổi state trực tiếp: seenPits / trapCdUntilMs / snareUntilAbsMin
 *  trên zombie, cond trên hố. Sát thương do caller áp qua
 *  combat.damage (như lửa) — hàm này chỉ quyết định + ghi state. */
export function pitTrigger(
  zb: TrapZombie, pit: SpikePit3D, nowAbsMin: number, nowMs: number,
  rng: () => number = Math.random,
): PitTriggerResult {
  if (!zb.alive) return PIT_NO_TRIGGER;
  if (nowMs < (zb.trapCdUntilMs ?? 0)) return PIT_NO_TRIGGER;
  if (Math.hypot(zb.x - pit.x, zb.z - pit.z) >= TRAPS2.pitRadius) return PIT_NO_TRIGGER;
  // Zombie ĐÃ thấy hố này (đã dính 1 lần): 50% né — bước vòng
  // qua không mất máu, không mòn hố; vẫn khóa cooldown 5 giây để
  // khỏi lăn lại mỗi frame trong lúc đi ngang.
  if (zb.seenPits?.has(pit.id)) {
    zb.trapCdUntilMs = nowMs + TRAPS2.trapCooldownMs;
    if (rng() < TRAPS2.dodgeChance) return { triggered: false, dodged: true, snared: false, broke: false, damage: 0 };
  }
  if (!zb.seenPits) zb.seenPits = new Set();
  zb.seenPits.add(pit.id);
  zb.trapCdUntilMs = nowMs + TRAPS2.trapCooldownMs;
  pit.cond = Math.max(0, pit.cond - TRAPS2.pitWearPerHit);
  const snared = rng() < TRAPS2.pitSnareChance;
  if (snared) zb.snareUntilAbsMin = nowAbsMin + TRAPS2.pitSnareMinutes;
  return { triggered: true, dodged: false, snared, broke: pit.cond <= 0, damage: TRAPS2.pitDamage };
}

export interface FenceTriggerResult {
  triggered: boolean;
  /** Sát thương gây ra (0 khi không giật — mất điện / cooldown). */
  damage: number;
}

/** Zombie (x, z) có bị hàng rào này giật không — chỉ giật khi rào
 *  có điện (caller đã kiểm tra power). Đổi state trực tiếp:
 *  stunUntilMs / trapCdUntilMs trên zombie, zaps trên rào. */
export function fenceTrigger(
  zb: TrapZombie, fence: ElectricFence3D, powered: boolean, nowMs: number,
): FenceTriggerResult {
  if (!zb.alive || !powered) return { triggered: false, damage: 0 };
  if (nowMs < (zb.trapCdUntilMs ?? 0)) return { triggered: false, damage: 0 };
  if (Math.hypot(zb.x - fence.x, zb.z - fence.z) >= TRAPS2.fenceRadius) return { triggered: false, damage: 0 };
  zb.trapCdUntilMs = nowMs + TRAPS2.trapCooldownMs;
  zb.stunUntilMs = nowMs + TRAPS2.fenceStunMs;
  fence.zaps += 1;
  return { triggered: true, damage: TRAPS2.fenceDamage };
}

// --- Điện cho hàng rào -------------------------------------------------------

export interface ZapGenerator {
  x: number;
  z: number;
  fuel: { fuel: number; running: boolean };
}

/** Hàng rào ở (x, z) có điện không: lưới quận còn, hoặc máy phát
 *  đang chạy trong 22m (đúng luật housePowered của power3d). */
export function fencePoweredAt(
  grid: PowerGrid | null | undefined,
  zone: string,
  day: number,
  x: number,
  z: number,
  generators: { x: number; z: number; running: boolean }[],
): boolean {
  return housePowered(grid, zone, day, x, z, generators);
}

/** Trừ xăng máy phát cho 1 lần giật: lưới đang có thì miễn phí
 *  (không tốn xăng); không lưới thì trừ máy phát đang chạy gần
 *  nhất trong 22m, hết xăng thì tắt máy (trả wentDry để toast). */
export function drainZapFuel(
  generators: ZapGenerator[],
  x: number,
  z: number,
  amount: number,
  gridOnNow: boolean,
): { source: 'grid' | 'generator' | 'none'; wentDry: boolean } {
  if (gridOnNow) return { source: 'grid', wentDry: false };
  let best: ZapGenerator | null = null;
  let bestD = Infinity;
  for (const g of generators) {
    if (!g.fuel.running) continue;
    const d = Math.hypot(g.x - x, g.z - z);
    if (d < GENERATOR3D.powerRadius && d < bestD) { best = g; bestD = d; }
  }
  if (!best) return { source: 'none', wentDry: false };
  best.fuel.fuel = Math.max(0, best.fuel.fuel - amount);
  if (best.fuel.fuel <= 0) {
    best.fuel.fuel = 0;
    best.fuel.running = false;
    return { source: 'generator', wentDry: true };
  }
  return { source: 'generator', wentDry: false };
}

// --- Tick khung (gọi trong animate, sau vòng lửa) ----------------------------

export interface Traps2FrameHost {
  pits: () => SpikePit3D[];
  fences: () => ElectricFence3D[];
  zone: () => string;
  day: () => number;
  nowAbsMin: () => number;
  nowMs: () => number;
  grid: () => PowerGrid | null | undefined;
  /** Máy phát sống trong quận (fuel sống — drain trực tiếp). */
  generators: () => ZapGenerator[];
  /** Zombie sống trong bán kính r quanh (x, z) — tra zombieIndex
   *  (như lửa), trả id slot trong zombies(). */
  queryZombies(x: number, z: number, r: number, out: number[]): number[];
  zombies: () => TrapZombie[];
  damageZombie(i: number, dmg: number): void;
  /** Gỡ hố đã vỡ khỏi danh sách + refresh visual. */
  removePit(id: number): void;
  /** Toast khi hố vỡ (chỉ khi người chơi ở gần — caller quyết). */
  onPitBroke?(pit: SpikePit3D): void;
  /** Toast khi máy phát bị giật cạn xăng mà tắt (caller quyết). */
  onGeneratorDry?(): void;
  rng?: () => number;
}

export interface Traps2FrameResult {
  pitHits: number;
  dodges: number;
  snares: number;
  broke: number;
  zaps: number;
}

/** Tick 1 frame cho mọi bẫy trong quận: hố gai dính zombie trong
 *  1,5m (mòn + kẹt + vỡ), hàng rào giật zombie trong 1,5m khi có
 *  điện (choáng + tốn xăng máy phát). Bẫy CHỈ chạm zombie — người
 *  chơi / chó / mèo / gà không bao giờ dính (tick chỉ duyệt
 *  zombie). */
export function tickTrapsFrame(host: Traps2FrameHost): Traps2FrameResult {
  const rng = host.rng ?? Math.random;
  const zone = host.zone();
  const day = host.day();
  const nowAbsMin = host.nowAbsMin();
  const nowMs = host.nowMs();
  const grid = host.grid();
  const zombies = host.zombies();
  const out: number[] = [];
  const res: Traps2FrameResult = { pitHits: 0, dodges: 0, snares: 0, broke: 0, zaps: 0 };
  for (const pit of pitsHere(host.pits(), zone)) {
    const ids = host.queryZombies(pit.x, pit.z, TRAPS2.pitRadius, out);
    for (const i of ids) {
      const zb = zombies[i];
      if (!zb) continue;
      const r = pitTrigger(zb, pit, nowAbsMin, nowMs, rng);
      if (r.dodged) res.dodges++;
      if (!r.triggered) continue;
      res.pitHits++;
      host.damageZombie(i, r.damage);
      if (r.snared) res.snares++;
      if (r.broke) {
        res.broke++;
        host.removePit(pit.id);
        host.onPitBroke?.(pit);
        break;
      }
    }
  }
  for (const fence of fencesHere(host.fences(), zone)) {
    const gens = host.generators();
    const powered = fencePoweredAt(grid, zone, day, fence.x, fence.z,
      gens.map((g) => ({ x: g.x, z: g.z, running: g.fuel.running })));
    if (!powered) continue;
    const ids = host.queryZombies(fence.x, fence.z, TRAPS2.fenceRadius, out);
    for (const i of ids) {
      const zb = zombies[i];
      if (!zb) continue;
      const r = fenceTrigger(zb, fence, true, nowMs);
      if (!r.triggered) continue;
      res.zaps++;
      host.damageZombie(i, r.damage);
      const d = drainZapFuel(gens, fence.x, fence.z, TRAPS2.fenceZapFuel, gridOn(grid, zone, day));
      if (d.wentDry) host.onGeneratorDry?.();
    }
  }
  return res;
}

// --- Nhãn / HUD --------------------------------------------------------------

/** Nhãn prompt [E] của hố gai: độ bền còn lại. */
export function pitLabel(pit: SpikePit3D): string {
  return `🕳️ [E] Hố gai — độ bền ${Math.round(pit.cond)}% (zombie dính mất 15 máu, 25% kẹt chân 1 giờ)`;
}

/** Nhãn prompt [E] của hàng rào: có điện hay không + số lần giật. */
export function fenceLabel(fence: ElectricFence3D, powered: boolean): string {
  return powered
    ? `⚡ [E] Hàng rào điện — ĐANG CÓ ĐIỆN · đã giật ${fence.zaps} lần (zombie chạm mất 25 máu + choáng 3 giây)`
    : `⚡ [E] Hàng rào điện — MẤT ĐIỆN (cần lưới điện hoặc máy phát trong 22m) · đã giật ${fence.zaps} lần`;
}

/** Dòng trạng thái bẫy trong modal chế tạo [C]. */
export function pitListLine(pit: SpikePit3D, px: number, pz: number, zoneSlug: string): string {
  const here = (pit.zone ?? zoneSlug) === zoneSlug;
  const dist = here ? `cách ~${Math.round(Math.hypot(pit.x - px, pit.z - pz))} m` : `ở quận ${pit.zone}`;
  return `🕳️ Hố gai — độ bền ${Math.round(pit.cond)}% · ${dist}`;
}

export function fenceListLine(fence: ElectricFence3D, px: number, pz: number, zoneSlug: string, powered: boolean): string {
  const here = (fence.zone ?? zoneSlug) === zoneSlug;
  const dist = here ? `cách ~${Math.round(Math.hypot(fence.x - px, fence.z - pz))} m` : `ở quận ${fence.zone}`;
  return `⚡ Hàng rào điện — ${powered ? 'có điện' : 'MẤT ĐIỆN'} · đã giật ${fence.zaps} lần · ${dist}`;
}

// --- Save (S8) ---------------------------------------------------------------

export interface Traps2SaveHost {
  pits: () => SpikePit3D[];
  setPits: (pits: SpikePit3D[]) => void;
  fences: () => ElectricFence3D[];
  setFences: (fences: ElectricFence3D[]) => void;
  nextId: () => number;
  setNextId: (n: number) => void;
}

export function serializeSpikePits(pits: readonly SpikePit3D[]): SpikePit3D[] {
  return pits.map((p) => ({ id: p.id, x: +p.x.toFixed(1), z: +p.z.toFixed(1), zone: p.zone, cond: Math.round(p.cond) }));
}

export function serializeElectricFences(fences: readonly ElectricFence3D[]): ElectricFence3D[] {
  return fences.map((f) => ({ id: f.id, x: +f.x.toFixed(1), z: +f.z.toFixed(1), zone: f.zone, zaps: Math.max(0, Math.floor(f.zaps)) }));
}

export function deserializeSpikePits(raw: unknown): SpikePit3D[] {
  if (!Array.isArray(raw)) return [];
  const out: SpikePit3D[] = [];
  for (const e of raw as Partial<SpikePit3D>[]) {
    if (!e || typeof e.id !== 'number' || typeof e.x !== 'number' || typeof e.z !== 'number' || typeof e.zone !== 'string') continue;
    out.push({ id: Math.floor(e.id), x: e.x, z: e.z, zone: e.zone, cond: Math.max(1, Math.min(100, typeof e.cond === 'number' ? e.cond : 100)) });
  }
  return out;
}

export function deserializeElectricFences(raw: unknown): ElectricFence3D[] {
  if (!Array.isArray(raw)) return [];
  const out: ElectricFence3D[] = [];
  for (const e of raw as Partial<ElectricFence3D>[]) {
    if (!e || typeof e.id !== 'number' || typeof e.x !== 'number' || typeof e.z !== 'number' || typeof e.zone !== 'string') continue;
    out.push({ id: Math.floor(e.id), x: e.x, z: e.z, zone: e.zone, zaps: Math.max(0, Math.floor(typeof e.zaps === 'number' ? e.zaps : 0)) });
  }
  return out;
}

/** Merge save bẫy: entry hợp lệ thì nhận (dedupe < 0.6 m như
 *  generator/coop), rác thì bỏ; save cũ thiếu field thì giữ list
 *  hiện tại + nextId tự tăng theo id lớn nhất. */
export function mergeTraps2Save(
  pits: SpikePit3D[], fences: ElectricFence3D[], nextId: number,
  data: { spikePits?: unknown; electricFences?: unknown; nextTrap2Id?: unknown },
): { pits: SpikePit3D[]; fences: ElectricFence3D[]; nextId: number } {
  const newPits = deserializeSpikePits(data.spikePits);
  const newFences = deserializeElectricFences(data.electricFences);
  const outPits = [...pits];
  for (const p of newPits) {
    if (outPits.some((q) => q.zone === p.zone && Math.hypot(q.x - p.x, q.z - p.z) < 0.6)) continue;
    outPits.push(p);
  }
  const outFences = [...fences];
  for (const f of newFences) {
    if (outFences.some((q) => q.zone === f.zone && Math.hypot(q.x - f.x, q.z - f.z) < 0.6)) continue;
    outFences.push(f);
  }
  let nid = typeof data.nextTrap2Id === 'number' && Number.isFinite(data.nextTrap2Id)
    ? Math.max(1, Math.floor(data.nextTrap2Id)) : nextId;
  for (const p of outPits) nid = Math.max(nid, p.id + 1);
  for (const f of outFences) nid = Math.max(nid, f.id + 1);
  return { pits: outPits, fences: outFences, nextId: nid };
}

export function registerTraps2Save(): void {
  registerSaveFragment({
    id: 'traps2', keys: ['spikePits', 'electricFences', 'nextTrap2Id'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.traps2!;
      return {
        spikePits: serializeSpikePits(h.pits()),
        electricFences: serializeElectricFences(h.fences()),
        nextTrap2Id: h.nextId(),
      };
    },
    restore: (data, ctx) => {
      const h = ctx.traps2!;
      const m = mergeTraps2Save(h.pits(), h.fences(), h.nextId(), data as { spikePits?: unknown; electricFences?: unknown; nextTrap2Id?: unknown });
      h.setPits(m.pits);
      h.setFences(m.fences);
      h.setNextId(m.nextId);
    },
  });
}

// --- Entry [E] ---------------------------------------------------------------

export interface Traps2InteractHost {
  /** Hố gai gần nhất trong tầm [E], null nếu không có. */
  nearestPit(): SpikePit3D | null;
  /** Hàng rào gần nhất trong tầm [E], null nếu không có. */
  nearestFence(): ElectricFence3D | null;
  /** Điểm đặt đồ trước mặt người chơi (chân người chơi). */
  digSpot(): { x: number; z: number };
  /** Số hố gai đã đặt toàn thế giới (tối đa 6). */
  pitCount(): number;
  /** Đặt hố / rào ở (x, z) có hợp lệ không (chỉ ngoài trời)? */
  placePitCheck(x: number, z: number): { ok: boolean; reason: string };
  placeFenceCheck(x: number, z: number): { ok: boolean; reason: string };
  /** Đặt hố / rào mới vào danh sách live + refresh visual. */
  placePit(x: number, z: number): void;
  placeFence(x: number, z: number): void;
  /** Bẫy đổi trạng thái: bump trap2Version + refresh visual. */
  trapsChanged(): void;
  /** Hàng rào ở (x, z) có điện không (lưới / máy phát 22m). */
  poweredAt(x: number, z: number): boolean;
  /** Tên hiển thị của món (ITEMS[id]?.name) cho prompt/toast. */
  itemName(id: string): string | undefined;
  removeItem(id: string, qty: number): boolean;
  addItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
  zoneSlug(): string;
}

/** [E] ở hố gai: báo độ bền; không có hố gần thì đặt hố đang
 *  cầm (chỉ ngoài trời — placeCheck từ chối điểm trong nhà). */
export function tryPitInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.traps2;
  if (!host || host.blocked()) return false;
  const p = host.nearestPit();
  if (p) {
    host.toast(`${pitLabel(p)} — zombie dính 5 lần thì hố vỡ.`);
    return true;
  }
  if (ctx.countItem('spike_pit') <= 0) return false;
  const spot = host.digSpot();
  const chk = host.placePitCheck(spot.x, spot.z);
  if (!chk.ok) { host.toast(`🕳️ ${chk.reason}`); return true; }
  host.removeItem('spike_pit', 1);
  host.placePit(spot.x, spot.z);
  host.addSurvivalXp(TRAPS2.placeXp);
  host.chime();
  host.toast('🕳️ Đã đặt Hố gai! Zombie bước qua mất 15 máu, 25% kẹt chân 1 giờ — hố mòn dần, 5 lần dính thì vỡ.');
  host.persist();
  return true;
}

/** [E] ở hàng rào: báo có điện hay không; không có rào gần thì
 *  đặt rào đang cầm (chỉ ngoài trời). */
export function tryFenceInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.traps2;
  if (!host || host.blocked()) return false;
  const f = host.nearestFence();
  if (f) {
    host.toast(fenceLabel(f, host.poweredAt(f.x, f.z)));
    return true;
  }
  if (ctx.countItem('electric_fence') <= 0) return false;
  const spot = host.digSpot();
  const chk = host.placeFenceCheck(spot.x, spot.z);
  if (!chk.ok) { host.toast(`⚡ ${chk.reason}`); return true; }
  host.removeItem('electric_fence', 1);
  host.placeFence(spot.x, spot.z);
  host.addSurvivalXp(TRAPS2.placeXp);
  host.chime();
  host.toast('⚡ Đã đặt Hàng rào điện! Zombie chạm vào mất 25 máu + choáng 3 giây — rào chỉ giật khi có điện (lưới hoặc máy phát trong 22m), mỗi lần giật tốn 1 xăng máy phát.');
  host.persist();
  return true;
}

export function registerTraps2Interacts(): void {
  registerInteract({
    id: 'spike-pit', priority: 92, group: 'placed', radius: TRAPS2.pitReach,
    find: (ctx) => {
      const host = ctx.traps2;
      if (!host) return null;
      const p = host.nearestPit();
      if (p) return { id: `spike-pit:${p.x},${p.z}`, dist: Math.hypot(p.x - ctx.px, p.z - ctx.pz), data: p };
      // Đặt hố đang cầm (chỉ ngoài trời — canPlaceSpikePitAt3D từ
      // chối điểm trong nhà); đặt hỏng thì vẫn chiếm [E] để báo
      // lý do (tryPitInteract3D toast + return true).
      if (ctx.countItem('spike_pit') <= 0) return null;
      return { id: 'spike-pit-place', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.traps2;
      if (!host) return null;
      const p = host.nearestPit();
      if (p) return pitLabel(p);
      if (ctx.countItem('spike_pit') > 0) {
        const spot = host.digSpot();
        if (host.placePitCheck(spot.x, spot.z).ok) return '🕳️ [E] Đặt hố gai ở đây (tối đa 6 hố, chỉ ngoài trời)';
      }
      return null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryPitInteract3D(ctx); },
  });
  registerInteract({
    id: 'electric-fence', priority: 93, group: 'placed', radius: TRAPS2.fenceReach,
    find: (ctx) => {
      const host = ctx.traps2;
      if (!host) return null;
      const f = host.nearestFence();
      if (f) return { id: `electric-fence:${f.x},${f.z}`, dist: Math.hypot(f.x - ctx.px, f.z - ctx.pz), data: f };
      if (ctx.countItem('electric_fence') <= 0) return null;
      return { id: 'electric-fence-place', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.traps2;
      if (!host) return null;
      const f = host.nearestFence();
      if (f) return fenceLabel(f, host.poweredAt(f.x, f.z));
      if (ctx.countItem('electric_fence') > 0) {
        const spot = host.digSpot();
        if (host.placeFenceCheck(spot.x, spot.z).ok) return '⚡ [E] Đặt hàng rào điện ở đây (chỉ ngoài trời, cần điện mới giật)';
      }
      return null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryFenceInteract3D(ctx); },
  });
}
