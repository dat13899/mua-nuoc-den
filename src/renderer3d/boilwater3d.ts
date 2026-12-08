// Đun sôi nước bẩn + nước nhiễm bẩn cho bản 3D (đợt 4-boilwater) —
// pure module, no DOM, no three.js, so node checks can bundle it
// directly (same pattern as cold3d.ts / fire3d.ts).
//
// Số liệu theo Zomboid vanilla B42 (ghi rõ chỗ nào khác 3D):
// - Nước mưa hứng trong thùng là nước NHIỄM BẨN (tainted) — uống
//   thẳng có nguy cơ ngộ độc thực phẩm, phải đun sôi (hoặc lấy qua
//   vòi chậu đã nối ống) mới sạch. Trước tính năng này, 3D lệch
//   vanilla có chủ ý (xem rainbarrel3d.ts): nước mưa uống được ngay
//   vì 3D chưa có hệ đun sôi; giờ hệ đã có nên bỏ lệch đó — nước
//   thùng mưa giờ nhiễm bẩn như vanilla.
// - Đun sôi: vanilla cần nồi (cooking pot) + lửa/bếp; 3D KHÔNG có
//   item nồi trong catalog nên bỏ điều kiện nồi (lệch có chủ ý, ghi
//   rõ): đun sôi là 1 công thức [K] ở lửa trại/bếp điện, 1 chai
//   nước bẩn -> 1 chai nước suối sạch, 10 phút game như mọi món
//   nấu khác, +15 XP Sinh tồn (ít hơn món ăn vì chỉ là việc vặt).
// - KHÔNG có item lọc (vải than...): vanilla cũng không lọc nước
//   bẩn bằng vải — chỉ có đun sôi (và viên khử trùng, 3D chưa có).
//   Đừng bịa thêm item lọc.
// - Ngộ độc: dùng đúng hệ deep.poison đã có (tự hết dần 1,2/giờ,
//   rút 1,8 Máu/giờ khi còn độc — xem survival3d.ts). Số roll lấy
//   theo thang đồ ôi trong cooking3d.ts (ôi 25-50% +25-30, thiu
//   chắc chắn +50): nước hơi bẩn 25% +20, nước rất bẩn 50% +30 —
//   nhẹ hơn thịt ôi vì nước uống thường xuyên, không thể phạt
//   nặng như đồ thiu.
// - Độ bẩn của thùng (taint 0..100): mưa mới vào ở mức 30 (hơi
//   bẩn — bụi mái nhà; nước mưa trực tiếp là nguồn bẩn NHẸ nhất,
//   sạch hơn nước ao/hồ nhiều); nước để lâu bẩn dần +0,25/giờ
//   (+6/ngày) vì ứ đọng; mưa thêm vào thì trộn theo tỉ lệ nước
//   (trung bình có trọng số) nên mưa to pha loãng nước cũ bẩn.
// - Nước hồ/ao: bẩn nặng (taint 80) — múc bằng Shift... không,
//   bằng [E] ở bờ hồ khi không mang Giun (mang Giun thì [E] ưu
//   tiên câu cá, xem dưới).
// - Chai nước bẩn (dirty_water): 1 item duy nhất, tính là bẩn
//   nặng (taint 60) bất kể nguồn — nước múc ra chai lẫn cặn đáy
//   nên không giữ được mức "hơi bẩn" của thùng; stack chai không
//   mang được độ bẩn riêng từng chai. Uống sống: 50% ngộ độc +30.
// - Múc chai từ thùng (Shift+[E]): 10 đơn vị nước -> 1 chai;
//   thùng sạch (taint < 25, nước mưa mới hứng chưa kịp bẩn) thì
//   ra chai nước suối sạch, thùng bẩn thì ra chai nước bẩn.
// - Save: độ bẩn mỗi thùng lưu TRONG payload rainBarrels sẵn có
//   (mỗi thùng thêm field `taint`) — không cần fragment save mới
//   vì không còn state nào khác để lưu; save cũ thiếu field thì
//   thùng đó tính là sạch (taint 0, đúng luật cũ).

import { registerInteract, type InteractCtx } from './interact3d';
import type { RainBarrel3D } from './rainbarrel3d';

export const BOILWATER3D = {
  /** Taint of freshly collected rain (lightly tainted — roof dust).
   *  Rain is the CLEANEST dirty source: cleaner than pond water. */
  rainTaint: 30,
  /** Taint of lake/pond water (heavily tainted). */
  lakeTaint: 80,
  /** Taint of a bottled dirty water (heavy tier — scooped water
   *  stirs up bottom sediment; stacks can't carry per-bottle taint). */
  bottledTaint: 60,
  /** Taint gained per game-hour by water sitting in a barrel
   *  (+6/day — stagnant water gets dirty). */
  stagnantPerHour: 0.25,
  /** Below this taint, water counts as clean (safe to drink). */
  cleanBelow: 25,
  /** At/above this taint, water counts as heavily tainted. */
  heavyAt: 60,
  /** Light taint (25..59): poison chance + amount. */
  lightChance: 0.25,
  lightPoison: 20,
  /** Heavy taint (>= 60): poison chance + amount. */
  heavyChance: 0.5,
  heavyPoison: 30,
  /** Water units per bottle (must equal RAINBARREL3D.unitsPerBottle). */
  unitsPerBottle: 10,
  /** Survival XP for boiling one bottle. */
  boilXp: 15,
} as const;

/** Taint of a barrel (old saves omit the field: clean, per the old
 *  law that rain water was safe). */
export function barrelTaint(b: RainBarrel3D): number {
  return typeof b.taint === 'number' && Number.isFinite(b.taint)
    ? Math.max(0, Math.min(100, b.taint))
    : 0;
}

export type TaintTier = 'clean' | 'light' | 'heavy';

/** Which tier a taint value falls in. */
export function taintTier(taint: number): TaintTier {
  if (taint < BOILWATER3D.cleanBelow) return 'clean';
  if (taint < BOILWATER3D.heavyAt) return 'light';
  return 'heavy';
}

/** Short Vietnamese label for a taint value (HUD / prompts). */
export function taintLabel(taint: number): string {
  const t = taintTier(taint);
  if (t === 'clean') return 'sạch';
  if (t === 'light') return `hơi bẩn (${Math.round(taint)}%)`;
  return `rất bẩn (${Math.round(taint)}%)`;
}

export interface TaintedDrink3D {
  /** did this sip poison the player? */
  poisoned: boolean;
  /** poison added to deep.poison (0 when the roll says safe) */
  poison: number;
}

/** Poison roll for drinking raw tainted water. Clean water never
 *  poisons; light taint 25% +20; heavy taint 50% +30. `rng` is
 *  injected so checks stay deterministic. */
export function taintedDrinkPoison3D(
  taint: number,
  rng: () => number = Math.random,
): TaintedDrink3D {
  const t = taintTier(taint);
  if (t === 'clean') return { poisoned: false, poison: 0 };
  if (t === 'light') {
    const poisoned = rng() < BOILWATER3D.lightChance;
    return { poisoned, poison: poisoned ? BOILWATER3D.lightPoison : 0 };
  }
  const poisoned = rng() < BOILWATER3D.heavyChance;
  return { poisoned, poison: poisoned ? BOILWATER3D.heavyPoison : 0 };
}

/** Mix fresh rain into a barrel: rain enters at rainTaint, so the
 *  barrel's taint moves toward it weighted by water volume. Returns
 *  the new taint (0 when the barrel holds no water). Pure helper —
 *  fillBarrelRain in rainbarrel3d.ts calls this. */
export function mixRainTaint(oldWater: number, oldTaint: number, addedWater: number): number {
  const total = oldWater + addedWater;
  if (total <= 0) return 0;
  return (oldWater * oldTaint + addedWater * BOILWATER3D.rainTaint) / total;
}

/** Age the water in one barrel: stagnant water gains taint over
 *  time. Empty barrels stay clean (no water to go dirty). */
export function ageBarrelTaint(b: RainBarrel3D, gameHours: number): void {
  if (b.water <= 0 || gameHours <= 0) return;
  b.taint = Math.min(100, barrelTaint(b) + BOILWATER3D.stagnantPerHour * gameHours);
}

/** Age every barrel in a list (worldSim tick calls this even when
 *  it is not raining — stagnation does not need rain). */
export function ageBarrelTaints(barrels: RainBarrel3D[], gameHours: number): void {
  for (const b of barrels) ageBarrelTaint(b, gameHours);
}

/** Fill one bottle (10 units) from a barrel. Returns the bottle
 *  kind it becomes — clean water when the barrel is still clean,
 *  dirty water otherwise — or null when the barrel holds less than
 *  a bottle's worth (nothing is spent then). */
export function fillBottleFromBarrel(
  b: RainBarrel3D,
): { kind: 'water_bottle' | 'dirty_water'; taint: number } | null {
  if (b.water < BOILWATER3D.unitsPerBottle) return null;
  b.water = Math.max(0, b.water - BOILWATER3D.unitsPerBottle);
  const t = barrelTaint(b);
  return t < BOILWATER3D.cleanBelow
    ? { kind: 'water_bottle', taint: t }
    : { kind: 'dirty_water', taint: BOILWATER3D.bottledTaint };
}

// --- [E] entries (S6c2 pattern) ---------------------------------------------

export interface BoilWaterInteractHost {
  /** Nearest rain barrel in [E] reach, null if none. */
  nearestBarrel(): RainBarrel3D | null;
  /** Is the player standing close enough to scoop lake water
   *  (same near-water test the fishing entry uses)? */
  isNearWater(): boolean;
  /** Add an item to the bag (false = bag too heavy, nothing taken). */
  addItem(id: string, qty: number): boolean;
  /** Barrel state changed: bump barrelVersion + refresh visual. */
  barrelChanged(): void;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) after a state-changing action. */
  persist(): void;
  /** [E] blocked outright: no map / dead / driving. */
  blocked(): boolean;
}

/** Shift+[E] at a barrel: scoop 1 bottle of water out of it. Clean
 *  barrel water comes out as a clean bottle; dirty barrel water as
 *  a dirty bottle (boil it at a campfire/stove first). Returns true
 *  when a barrel was in reach (the action ran). */
export function tryFillBottleInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.boilWater;
  if (!host || host.blocked() || !ctx.shiftHeld) return false;
  const b = host.nearestBarrel();
  if (!b) return false;
  if (b.water <= 0) { host.toast('🛢️ Thùng đang trống — chờ trời mưa mới có nước!'); return true; }
  if (b.water < BOILWATER3D.unitsPerBottle) {
    host.toast(`🛢️ Thùng chỉ còn ${Math.floor(b.water)} đơn vị nước — chưa đủ 1 chai (cần 10 đơn vị)!`);
    return true;
  }
  const t = barrelTaint(b);
  const filled = fillBottleFromBarrel(b);
  if (!filled) return true;
  if (!host.addItem(filled.kind, 1)) {
    // Bag too heavy: put the water back, nothing is lost.
    b.water += BOILWATER3D.unitsPerBottle;
    host.toast('⚠️ Túi quá nặng — không cầm nổi chai nước! Dọn chỗ rồi múc lại.');
    return true;
  }
  host.barrelChanged();
  host.addSurvivalXp(5);
  host.chime();
  host.toast(filled.kind === 'water_bottle'
    ? `💧 Múc được 1 chai nước sạch từ thùng (thùng còn ${Math.floor(b.water)} đơn vị)!`
    : `💧 Múc được 1 chai nước bẩn từ thùng (độ bẩn ${Math.round(t)}% — đun sôi ở lửa trại/bếp [K] mới uống được · thùng còn ${Math.floor(b.water)} đơn vị)!`);
  host.persist();
  return true;
}

/** [E] at a lakeshore: scoop 1 bottle of lake water (heavily
 *  tainted — boil before drinking). Returns true when the action
 *  ran. Gated on NOT carrying a worm: with bait, [E] belongs to
 *  fishing (priority 100) — without bait, fishing would only toast
 *  "cần Giun", so scooping costs nothing. */
export function tryScoopLakeInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.boilWater;
  if (!host || host.blocked()) return false;
  if (!host.isNearWater()) return false;
  if (ctx.countItem('worm') > 0) return false;
  if (!host.addItem('dirty_water', 1)) {
    host.toast('⚠️ Túi quá nặng — không cầm nổi chai nước hồ! Dọn chỗ rồi múc lại.');
    return true;
  }
  host.addSurvivalXp(5);
  host.chime();
  host.toast('💧 Múc được 1 chai nước hồ (nước bẩn nặng — đun sôi ở lửa trại/bếp [K] mới uống được, uống sống 50% ngộ độc)!');
  host.persist();
  return true;
}

/** Register the two entries (called once at boot in main3d.ts).
 *  'barrel-fill' priority 84 — just before 'rain-barrel' (85), so
 *  Shift+[E] near a barrel fills a bottle instead of drinking;
 *  without Shift it never matches and drinking works as before.
 *  'scoop-water' priority 99 — just before 'fishing-cast' (100),
 *  terrain group; only matches near water without a worm, so
 *  fishing keeps [E] whenever the player actually has bait. */
export function registerBoilWaterInteracts(): void {
  registerInteract({
    id: 'barrel-fill', priority: 84, group: 'placed', radius: 2.8,
    find: (ctx) => {
      const host = ctx.boilWater;
      if (!host || !ctx.shiftHeld) return null;
      const b = host.nearestBarrel();
      if (!b || b.water <= 0) return null;
      return { id: `barrel-fill:${b.x},${b.z}`, dist: Math.hypot(b.x - ctx.px, b.z - ctx.pz), data: b };
    },
    prompt: (_t, ctx) => {
      const host = ctx.boilWater;
      if (!host) return null;
      const b = host.nearestBarrel();
      if (!b || b.water <= 0) return null;
      const t = barrelTaint(b);
      return t < BOILWATER3D.cleanBelow
        ? `🛢️ [E] Múc 1 chai nước sạch từ thùng (còn ${Math.floor(b.water)} đơn vị)`
        : `🛢️ [E] Múc 1 chai nước bẩn từ thùng (độ bẩn ${Math.round(t)}% — đun sôi mới uống được)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryFillBottleInteract3D(ctx); },
  });
  registerInteract({
    id: 'scoop-water', priority: 99, group: 'terrain', radius: 0,
    find: (ctx) => {
      const host = ctx.boilWater;
      if (!host || !host.isNearWater() || ctx.countItem('worm') > 0) return null;
      return { id: 'scoop-water', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.boilWater;
      if (!host || !host.isNearWater() || ctx.countItem('worm') > 0) return null;
      return '💧 [E] Múc nước hồ (nước bẩn — đun sôi mới uống được)';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryScoopLakeInteract3D(ctx); },
  });
}
