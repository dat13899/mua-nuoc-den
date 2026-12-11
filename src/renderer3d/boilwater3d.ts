// Đun sôi nước bẩn + nước nhiễm bẩn cho bản 3D (đợt 4-boilwater) —
// pure module, no DOM, no three.js, so node checks can bundle it
// directly (same pattern as cold3d.ts / fire3d.ts).
//
// Số liệu theo Zomboid vanilla B42 (ghi rõ chỗ nào khác 3D):
// - Nước bẩn phải đun sôi mới uống được (uống sống có nguy cơ ngộ
//   độc thực phẩm) — như vanilla.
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
// - Nước hồ/ao: bẩn nặng (taint 80) — múc bằng [E] ở bờ hồ khi
//   không mang Giun (mang Giun thì [E] ưu tiên câu cá, xem dưới).
// - Chai nước bẩn (dirty_water): 1 item duy nhất, tính là bẩn
//   nặng (taint 60) — nước múc từ hồ lẫn cặn đáy nên không giữ
//   được mức "hơi bẩn"; stack chai không mang được độ bẩn riêng
//   từng chai. Uống sống: 50% ngộ độc +30.

import { registerInteract, type InteractCtx } from './interact3d';

export const BOILWATER3D = {
  /** Taint of lake/pond water (heavily tainted). */
  lakeTaint: 80,
  /** Taint of a bottled dirty water (heavy tier — scooped water
   *  stirs up bottom sediment; stacks can't carry per-bottle taint). */
  bottledTaint: 60,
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
  /** Survival XP for boiling one bottle. */
  boilXp: 15,
} as const;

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

// --- [E] entries (S6c2 pattern) ---------------------------------------------

export interface BoilWaterInteractHost {
  /** Is the player standing close enough to scoop lake water
   *  (same near-water test the fishing entry uses)? */
  isNearWater(): boolean;
  /** Add an item to the bag (false = bag too heavy, nothing taken). */
  addItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) after a state-changing action. */
  persist(): void;
  /** [E] blocked outright: no map / dead / driving. */
  blocked(): boolean;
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

/** Register the entry (called once at boot in main3d.ts).
 *  'scoop-water' priority 99 — just before 'fishing-cast' (100),
 *  terrain group; only matches near water without a worm, so
 *  fishing keeps [E] whenever the player actually has bait. */
export function registerBoilWaterInteracts(): void {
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
