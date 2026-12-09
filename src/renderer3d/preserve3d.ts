// Phơi khô / muối thực phẩm 3D — đợt 5 vòng lặp tính năng.
// Thịt/cá/rau củ tươi hỏng nhanh — ướp muối rồi phơi khô trên giá
// ngoài trời nắng thì thành đồ khô để được lâu (không hỏng nữa),
// ăn được ngay, no ít hơn đồ tươi một chút.
//
// LỆCH VANILLA CÓ CHỦ Ý (ghi rõ như mọi lệch khác): vanilla B42
// chỉ có giá phơi cây/thảo mộc/ngũ cốc (drying rack) — KHÔNG có
// công thức phơi/khói/muối thịt cá; thịt khô bò (beef jerky) chỉ
// loot được, không chế được; muối trong vanilla là nguyên liệu đóng
// lọ (jarring), không phải để ướp thịt. Tính năng này theo hướng
// mod "Food Drying [B42]" phổ biến: thịt/cá BẮT BUỘC ướp muối trước
// khi phơi; muối nhân đôi hạn dùng của thịt/cá tươi (2 -> 4 ngày);
// thời gian phơi tính theo giờ nắng: rau/quả/nấm 24 giờ nắng, cá
// đã muối 48, thịt đã muối 72; đồ khô giữ được vài tháng (trong 3D:
// không hỏng hẳn, như jerky/mứt Tết). Mưa làm ướt lại (-5%/giờ),
// ban đêm không khô (không có nắng).
//
// Thuần (không THREE/DOM). Mẫu: rainbarrel3d.ts (đặt đồ ngoài
// trời) + boilwater3d.ts (entry [E] + save qua registry S8).
import { registerInteract, type InteractCtx } from './interact3d';
import { onHour, type HourlyCtx } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import type { SpoilStage, SpoiledEat3D } from './cooking3d';

export const PRESERVE3D = {
  // Giá phơi [C]: 4 ván + 2 dây thừng, cần Chế tạo 1, +25 XP.
  craftPlanks: 4,
  craftRope: 2,
  craftLevel: 1,
  craftXp: 25,
  /** Số món tối đa phơi cùng lúc trên 1 giá. */
  rackSlots: 4,
  /** Tầm [E] của giá (như thùng mưa). */
  rackReach: 2.8,
  /** Khoảng cách tối thiểu giữa 2 giá (và với thùng mưa). */
  rackSpacing: 2,
  /** Giờ có nắng: 06:00–19:59 (khớp debugModeForHour: ngày 06–17,
   *  hoàng hôn 17–20 — nắng phơi tính tới 20:00). */
  sunStartHour: 6,
  sunEndHour: 20,
  /** Mưa 1 giờ làm đồ đang phơi ướt lại. */
  rewetPerHour: 5,
  /** Giờ roll thú/zombie phá đồ đang phơi (nửa đêm). */
  raidHour: 3,
  /** Tỉ lệ 1 giá bị phá mỗi đêm (có đồ đang phơi). */
  raidChance: 0.08,
  /** Tỉ lệ khi có zombie trong 30m quanh giá. */
  raidChanceNearZombie: 0.16,
  raidZombieRadius: 30,
  /** Ướp muối [C]: +15 XP Chế tạo, không cần cấp. */
  saltXp: 15,
} as const;

/** Món phơi được: món treo -> món khô + số giờ nắng cần để khô.
 *  Thịt/cá CHỈ phơi được sau khi ướp muối (salted_meat /
 *  salted_fish) — thịt/cá tươi treo thẳng lên giá sẽ không có trong
 *  bảng này (đúng luật mod: muối trước, phơi sau). */
export const DRYABLE3D: Record<string, { out: string; sunnyHours: number }> = {
  salted_meat: { out: 'dried_meat', sunnyHours: 72 },
  salted_fish: { out: 'dried_fish', sunnyHours: 48 },
  cabbage: { out: 'dried_veg', sunnyHours: 24 },
  carrot: { out: 'dried_veg', sunnyHours: 24 },
  potato: { out: 'dried_veg', sunnyHours: 24 },
  tomato: { out: 'dried_veg', sunnyHours: 24 },
  berries: { out: 'dried_berries', sunnyHours: 24 },
  mushroom: { out: 'dried_mushroom', sunnyHours: 24 },
};

/** Thứ tự ưu tiên khi [E] treo đồ lên giá: thịt muối trước, cá
 *  muối sau, rồi rau củ/quả/nấm theo thứ tự túi. */
export const HANG_PRIORITY_3D: readonly string[] = [
  'salted_meat', 'salted_fish', 'cabbage', 'carrot', 'potato', 'tomato', 'berries', 'mushroom',
];

/** Ướp muối [C]: nguyên liệu tươi -> món đã muối (hạn dùng ×2,
 *  xem SPOIL_DAYS_3D trong cooking3d.ts). */
export const SALTED_FROM_3D: Record<string, string> = {
  raw_meat: 'salted_meat',
  fish: 'salted_fish',
};

/** Ăn đồ khô (không hỏng, ăn sống an toàn — không lăn ngộ độc):
 *  no ít hơn đồ tươi một chút (thịt tươi nấu +55, thịt khô +30). */
export const DRIED_EAT_3D: Record<string, { food: number; hp: number }> = {
  dried_meat: { food: 30, hp: 4 },
  dried_fish: { food: 30, hp: 4 },
  dried_veg: { food: 20, hp: 3 },
  dried_berries: { food: 12, hp: 2 },
  dried_mushroom: { food: 15, hp: 3 },
};

/** Ăn đồ đã muối sống (tươi): an toàn nhờ muối, +15 Đói/+2 Máu. */
export const SALTED_EAT_3D = { food: 15, hp: 2 } as const;

/** Ăn đồ đã muối theo tầng hỏng (qua spoilStage3D như đồ tươi):
 *  tươi an toàn; ôi nửa đói + 25% ngộ độc +25; thiu +5 và ngộ độc
 *  chắc chắn +50 (như rau ôi/thiu trong spoiledEat3D). */
export function saltedEat3D(stage: SpoilStage, rng: () => number = Math.random): SpoiledEat3D {
  if (stage === 'fresh') return { food: SALTED_EAT_3D.food, hp: SALTED_EAT_3D.hp, poison: 0, poisoned: false };
  if (stage === 'stale') {
    const poisoned = rng() < 0.25;
    return { food: Math.round(SALTED_EAT_3D.food / 2), hp: 0, poison: poisoned ? 25 : 0, poisoned };
  }
  return { food: 5, hp: 0, poison: 50, poisoned: true };
}

export interface DryingSlot3D {
  /** Món đang phơi (key của DRYABLE3D). */
  foodId: string;
  /** Độ khô 0..100 — đủ 100 là khô xong, chờ thu hoạch. */
  progress: number;
}

export interface DryingRack3D {
  x: number;
  z: number;
  zone: string;
  slots: DryingSlot3D[];
}

export function newDryingRack3D(x: number, z: number, zone: string): DryingRack3D {
  return { x, z, zone, slots: [] };
}

/** Giá trong quận hiện tại (giá theo quận như thùng mưa/bẫy). */
export function racksHere(racks: readonly DryingRack3D[], zone: string): DryingRack3D[] {
  return racks.filter((r) => (r.zone ?? zone) === zone);
}

/** Giờ này có nắng để phơi không: ban ngày (06:00–19:59) và
 *  không mưa. Ban đêm / mưa thì không khô thêm. */
export function isSunnyHour(hour: number, raining: boolean): boolean {
  return !raining && hour >= PRESERVE3D.sunStartHour && hour < PRESERVE3D.sunEndHour;
}

/** % khô thêm trong 1 giờ nắng của món này. */
export function dryRatePerHour(foodId: string): number {
  const d = DRYABLE3D[foodId];
  return d ? 100 / d.sunnyHours : 0;
}

/** Màu treo trên giá theo món (visual main3d). */
export function rackSlotColor(foodId: string): number {
  switch (foodId) {
    case 'salted_meat': return 0x9a4a3a;
    case 'salted_fish': return 0x8a9aa8;
    case 'cabbage': return 0x6aa84f;
    case 'carrot': return 0xd87828;
    case 'potato': return 0xc8a878;
    case 'tomato': return 0xc83a2a;
    case 'berries': return 0x7a4a8a;
    case 'mushroom': return 0xd8c8a8;
    default: return 0xcccccc;
  }
}

/** Tick 1 giờ cho 1 giá: giờ nắng thì mỗi món +tiến độ, giờ mưa
 *  thì mỗi món ướt lại −5% (kể cả ban đêm — đồ phơi ngoài mưa vẫn
 *  ướt). Trả về món VỪA khô xong trong giờ này (để toast 1 lần). */
export function tickRackHour(rack: DryingRack3D, hour: number, raining: boolean): string[] {
  const finished: string[] = [];
  for (const s of rack.slots) {
    const before = s.progress;
    if (raining) s.progress = Math.max(0, s.progress - PRESERVE3D.rewetPerHour);
    else if (isSunnyHour(hour, false)) s.progress = Math.min(100, s.progress + dryRatePerHour(s.foodId));
    if (before < 100 && s.progress >= 100) finished.push(s.foodId);
  }
  return finished;
}

/** Tick 1 giờ cho mọi giá trong quận: gom món vừa khô xong. */
export function tickRacksHour(
  racks: readonly DryingRack3D[], zone: string, hour: number, raining: boolean,
): { finished: string[] } {
  const finished: string[] = [];
  for (const r of racksHere(racks, zone)) finished.push(...tickRackHour(r, hour, raining));
  return { finished };
}

/** Món đầu tiên trong túi treo được lên giá (theo thứ tự ưu
 *  tiên), null khi túi không có món nào phơi được. */
export function pickHangable(countItem: (id: string) => number): string | null {
  for (const id of HANG_PRIORITY_3D) if (countItem(id) > 0) return id;
  return null;
}

/** Treo 1 món vào ô trống đầu tiên; false khi giá đã đầy 4 món. */
export function hangItem(rack: DryingRack3D, foodId: string): boolean {
  if (!DRYABLE3D[foodId] || rack.slots.length >= PRESERVE3D.rackSlots) return false;
  rack.slots.push({ foodId, progress: 0 });
  return true;
}

/** Thu hoạch mọi món đã khô xong: trả về món khô thành phẩm, xóa
 *  các ô đã thu khỏi giá. Túi đầy thì main3d hoàn lại (xem
 *  tryRackInteract3D). */
export function collectFinished(rack: DryingRack3D): string[] {
  const out: string[] = [];
  rack.slots = rack.slots.filter((s) => {
    if (s.progress >= 100) { out.push(DRYABLE3D[s.foodId]!.out); return false; }
    return true;
  });
  return out;
}

/** Thú/zombie phá giá: lấy trộm 1 món đang phơi ngẫu nhiên (kể cả
 *  món đã khô xong nhưng chưa thu), trả về món bị lấy trộm. */
export function raidRack(rack: DryingRack3D, rng: () => number = Math.random): string | null {
  if (rack.slots.length === 0) return null;
  const i = Math.floor(rng() * rack.slots.length);
  const stolen = rack.slots[i]!;
  rack.slots.splice(i, 1);
  return stolen.foodId;
}

// --- Đặt giá ---------------------------------------------------------------

export interface RackWorld3D {
  inBounds(x: number, z: number): boolean;
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
  roadEdgeDist(x: number, z: number): number;
  builtNear(x: number, z: number, r: number): boolean;
  barrelNear(x: number, z: number, r: number): boolean;
  rackNear(x: number, z: number, r: number): boolean;
}

/** Đặt giá ở (x, z) có hợp lệ không — cùng luật với thùng mưa
 *  (chỉ ngoài trời, không trên đường/nước, không sát đồ đã dựng)
 *  + không sát giá phơi khác. */
export function canPlaceRackAt3D(x: number, z: number, world: RackWorld3D): { ok: boolean; reason: string } {
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đặt giá phơi được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Giá phơi phải đặt ngoài trời mới có nắng!' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đặt giá phơi được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.barrelNear(x, z, PRESERVE3D.rackSpacing)) return { ok: false, reason: 'Chỗ này đã có thùng rồi' };
  if (world.rackNear(x, z, PRESERVE3D.rackSpacing)) return { ok: false, reason: 'Chỗ này đã có giá phơi rồi' };
  return { ok: true, reason: '' };
}

/** Chế giá phơi [C]: đủ 4 ván + 2 dây + Chế tạo 1. */
export function canCraftDryingRack(planks: number, rope: number, carpentryLevel: number): { ok: boolean; reason: string } {
  if (carpentryLevel < PRESERVE3D.craftLevel) return { ok: false, reason: `Cần Mộc ${PRESERVE3D.craftLevel} (đang ${carpentryLevel})` };
  if (planks < PRESERVE3D.craftPlanks) return { ok: false, reason: `Thiếu ${PRESERVE3D.craftPlanks - planks} Ván gỗ` };
  if (rope < PRESERVE3D.craftRope) return { ok: false, reason: `Thiếu ${PRESERVE3D.craftRope - rope} Dây thừng` };
  return { ok: true, reason: '' };
}

export function rackCraftBlocker(planks: number, rope: number, carpentryLevel: number): string {
  return canCraftDryingRack(planks, rope, carpentryLevel).reason || 'Thiếu đồ';
}

// --- Nhãn / HUD ------------------------------------------------------------

/** Nhãn prompt [E] của giá: liệt kê món đang phơi + % khô, món
 *  đã khô xong, gợi ý treo tiếp. */
export function rackLabel(
  rack: DryingRack3D,
  countItem: (id: string) => number,
  itemName?: (id: string) => string | undefined,
): string {
  const nm = (id: string) => itemName?.(id) ?? id;
  const parts: string[] = [];
  for (const s of rack.slots) {
    const d = DRYABLE3D[s.foodId];
    parts.push(s.progress >= 100 ? `${nm(d.out)} đã khô xong` : `${nm(s.foodId)} ${Math.floor(s.progress)}%`);
  }
  const done = rack.slots.filter((s) => s.progress >= 100).length;
  const hangable = pickHangable(countItem);
  if (rack.slots.length === 0) return hangable ? '☀️ [E] Treo đồ lên giá phơi (cần nắng — mưa thì ướt lại)' : '☀️ Giá phơi trống — cần Thịt/Cá đã muối, rau củ, quả dại hoặc nấm trong túi';
  const hangHint = done > 0 ? 'thu hoạch đồ khô' : hangable && rack.slots.length < PRESERVE3D.rackSlots ? 'treo thêm đồ' : '';
  return `☀️ [E] Giá phơi (${parts.join(' · ')})${hangHint ? ` — ${hangHint}` : ''}`;
}

/** Dòng trạng thái giá trong modal chế tạo [C]. */
export function rackListLine(
  rack: DryingRack3D, px: number, pz: number, zoneSlug: string,
  itemName?: (id: string) => string | undefined,
): string {
  const nm = (id: string) => itemName?.(id) ?? id;
  const here = (rack.zone ?? zoneSlug) === zoneSlug;
  const dist = here ? `cách ~${Math.round(Math.hypot(rack.x - px, rack.z - pz))} m` : `ở quận ${rack.zone}`;
  const status = rack.slots.length === 0
    ? '⚪ trống'
    : rack.slots.map((s) => (s.progress >= 100 ? `✅ ${nm(DRYABLE3D[s.foodId]!.out)} khô xong` : `🌞 ${nm(s.foodId)} ${Math.floor(s.progress)}%`)).join(' · ');
  return `${status} · ${dist}`;
}

/** Dòng môi trường trên HUD khi có giá đang phơi trong quận. */
export function preserveHudText(racks: readonly DryingRack3D[], zoneSlug: string): string {
  let drying = 0, done = 0;
  for (const r of racksHere(racks, zoneSlug)) {
    for (const s of r.slots) (s.progress >= 100 ? done++ : drying++);
  }
  if (drying === 0 && done === 0) return '';
  return `🌞 Giá phơi: ${drying} món đang khô${done > 0 ? ` · ${done} món khô xong` : ''}`;
}

// --- Tick theo giờ + phá phách ------------------------------------------------

export interface PreserveHourlyHost {
  racks: () => DryingRack3D[];
  zone: () => string;
  raining: () => boolean;
  /** Số zombie sống trong bán kính r quanh (x, z). */
  zombiesNear: (x: number, z: number, r: number) => number;
  rng?: () => number;
  afterTick?: () => void;
}

export interface PreserveHourlyResult {
  /** Món vừa khô xong trong giờ này (id món đang phơi). */
  finished: string[];
  /** Món bị thú/zombie lấy trộm trong giờ này. */
  raided: string[];
}

/** Tick 1 giờ cho mọi giá trong quận: khô/ướt lại theo nắng mưa,
 *  rồi 03:00 roll phá phách từng giá có đồ đang phơi. */
export function tickPreserveHourly(host: PreserveHourlyHost, _day: number, hour: number): PreserveHourlyResult {
  const rng = host.rng ?? Math.random;
  const zone = host.zone();
  const { finished } = tickRacksHour(host.racks(), zone, hour, host.raining());
  const raided: string[] = [];
  if (hour === PRESERVE3D.raidHour) {
    for (const r of racksHere(host.racks(), zone)) {
      if (r.slots.length === 0) continue;
      const chance = host.zombiesNear(r.x, r.z, PRESERVE3D.raidZombieRadius) > 0
        ? PRESERVE3D.raidChanceNearZombie : PRESERVE3D.raidChance;
      if (rng() < chance) {
        const stolen = raidRack(r, rng);
        if (stolen) raided.push(stolen);
      }
    }
  }
  return { finished, raided };
}

export function preserveFinishedToast(finished: string[], itemName?: (id: string) => string | undefined): string {
  const nm = (id: string) => itemName?.(id) ?? id;
  return `☀️ Đồ phơi đã khô xong: ${finished.map((f) => nm(DRYABLE3D[f]?.out ?? f)).join(', ')} — về giá [E] thu hoạch!`;
}

export function preserveRaidToast(raided: string[], itemName?: (id: string) => string | undefined): string {
  const nm = (id: string) => itemName?.(id) ?? id;
  return `🦝 Đêm qua thú hoang/zombie đã phá giá phơi, lấy mất: ${raided.map(nm).join(', ')} — đồ phơi ngoài trời cần canh chừng!`;
}

export function registerPreserveHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const h = ctx.preserve;
    if (!h) return;
    const r = tickPreserveHourly(h, ctx.day, ctx.hour);
    if (r.finished.length > 0) ctx.toast(preserveFinishedToast(r.finished, ctx.itemName));
    if (r.raided.length > 0) ctx.toast(preserveRaidToast(r.raided, ctx.itemName));
    h.afterTick?.();
  }, { id: 'preserve' });
}

// --- Save (S8) ---------------------------------------------------------------

export interface PreserveSaveHost {
  racks: () => DryingRack3D[];
  setRacks: (racks: DryingRack3D[]) => void;
}

export function serializeDryingRacks(racks: readonly DryingRack3D[]): DryingRack3D[] {
  return racks.map((r) => ({
    x: r.x, z: r.z, zone: r.zone,
    slots: r.slots.map((s) => ({ foodId: s.foodId, progress: Math.round(s.progress * 10) / 10 })),
  }));
}

export function deserializeDryingRacks(raw: unknown): DryingRack3D[] {
  if (!Array.isArray(raw)) return [];
  const out: DryingRack3D[] = [];
  for (const e of raw as Partial<DryingRack3D>[]) {
    if (!e || typeof e.x !== 'number' || typeof e.z !== 'number' || typeof e.zone !== 'string') continue;
    const slots: DryingSlot3D[] = [];
    if (Array.isArray(e.slots)) {
      for (const s of e.slots as Partial<DryingSlot3D>[]) {
        if (!s || typeof s.foodId !== 'string' || !DRYABLE3D[s.foodId]) continue;
        slots.push({ foodId: s.foodId, progress: typeof s.progress === 'number' ? Math.max(0, Math.min(100, s.progress)) : 0 });
        if (slots.length >= PRESERVE3D.rackSlots) break;
      }
    }
    out.push({ x: e.x, z: e.z, zone: e.zone, slots });
  }
  return out;
}

export function registerPreserveSave(): void {
  registerSaveFragment({
    id: 'preserve', keys: ['dryingRacks'], phase: 'main',
    save: (ctx: SaveCtx) => ({ dryingRacks: serializeDryingRacks(ctx.preserve!.racks()) }),
    restore: (data, ctx) => { ctx.preserve!.setRacks(deserializeDryingRacks(data.dryingRacks)); },
  });
}

// --- Entry [E] -----------------------------------------------------------------

export interface PreserveInteractHost {
  /** Giá gần nhất trong tầm [E], null nếu không có. */
  nearestRack(): DryingRack3D | null;
  /** Điểm đặt đồ trước mặt người chơi (chân người chơi). */
  digSpot(): { x: number; z: number };
  /** Đặt giá ở (x, z) có hợp lệ không (chỉ ngoài trời)? */
  placeCheck(x: number, z: number): { ok: boolean; reason: string };
  /** Đặt giá mới vào danh sách live + refresh visual. */
  placeRack(x: number, z: number): void;
  /** Giá đổi trạng thái: bump rackVersion + refresh visual. */
  rackChanged(): void;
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

/** [E] ở giá phơi: thu hoạch đồ khô xong trước, rồi treo thêm 1
 *  món trong túi nếu còn ô trống. Không có giá gần thì đặt giá
 *  đang cầm (chỉ ngoài trời — placeCheck từ chối điểm trong nhà).
 *  Túi đầy khi thu hoạch thì hoàn món khô lại giá (không mất). */
export function tryRackInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.preserve;
  if (!host || host.blocked()) return false;
  const r = host.nearestRack();
  if (r) {
    const done = collectFinished(r);
    const collected: string[] = [];
    for (const outId of done) {
      if (host.addItem(outId, 1)) collected.push(outId);
    }
    if (collected.length < done.length) {
      // Túi đầy giữa chừng: hoàn món chưa thu được lại giá (khô
      // xong, chờ thu sau) — không mất đồ.
      for (const outId of done.slice(collected.length)) {
        const inputId = Object.keys(DRYABLE3D).find((k) => DRYABLE3D[k]!.out === outId);
        if (inputId) r.slots.push({ foodId: inputId, progress: 100 });
      }
    }
    let hung: string | null = null;
    const hangable = pickHangable(ctx.countItem);
    if (hangable && r.slots.length < PRESERVE3D.rackSlots) {
      host.removeItem(hangable, 1);
      if (hangItem(r, hangable)) hung = hangable;
      else host.addItem(hangable, 1);
    }
    // Túi đầy nên không thu hoạch được gì (đồ khô đã hoàn lại giá).
    if (done.length > 0 && collected.length === 0 && !hung) {
      host.toast('⚠️ Túi quá nặng — không thu hoạch được đồ khô! Dọn chỗ rồi [E] lại (đồ khô vẫn còn trên giá).');
      return true;
    }
    if (collected.length === 0 && !hung) {
      host.toast(r.slots.length >= PRESERVE3D.rackSlots
        ? '☀️ Giá đã đầy 4 món — chờ khô xong rồi [E] thu hoạch!'
        : '☀️ Giá đang phơi — cần Thịt/Cá đã muối, rau củ, quả dại hoặc nấm trong túi để treo thêm.');
      return true;
    }
    host.rackChanged();
    host.chime();
    const nm = (id: string) => host.itemName(id) ?? id;
    const bits: string[] = [];
    if (collected.length > 0) bits.push(`thu hoạch ${collected.map(nm).join(', ')}`);
    if (done.length > collected.length) bits.push(`chưa thu được ${done.length - collected.length} món khô (túi đầy)`);
    if (hung) bits.push(`treo ${nm(hung)} lên phơi`);
    host.toast(`☀️ Giá phơi: ${bits.join(' · ')}!`);
    host.persist();
    return true;
  }
  // Đặt giá đang cầm (chỉ ngoài trời — nắng mới phơi được).
  if (ctx.countItem('drying_rack') <= 0) return false;
  const spot = host.digSpot();
  const chk = host.placeCheck(spot.x, spot.z);
  if (!chk.ok) { host.toast(`☀️ ${chk.reason}`); return true; }
  host.removeItem('drying_rack', 1);
  host.placeRack(spot.x, spot.z);
  host.addSurvivalXp(10);
  host.chime();
  host.toast('☀️ Đã đặt Giá phơi! Treo Thịt/Cá đã muối, rau củ, quả dại hoặc nấm lên [E] — cần nắng, mưa thì ướt lại, coi chừng thú phá ban đêm.');
  host.persist();
  return true;
}

export function registerPreserveInteracts(): void {
  registerInteract({
    id: 'drying-rack', priority: 86, group: 'placed', radius: PRESERVE3D.rackReach,
    find: (ctx) => {
      const host = ctx.preserve;
      if (!host) return null;
      const r = host.nearestRack();
      if (r) return { id: `drying-rack:${r.x},${r.z}`, dist: Math.hypot(r.x - ctx.px, r.z - ctx.pz), data: r };
      // Đặt giá đang cầm (chỉ ngoài trời — canPlaceRackAt3D từ
      // chối điểm trong nhà); đặt hỏng thì vẫn chiếm [E] để báo
      // lý do (tryRackInteract3D toast + return true).
      if (ctx.countItem('drying_rack') <= 0) return null;
      return { id: 'drying-rack-place', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.preserve;
      if (!host) return null;
      const r = host.nearestRack();
      if (r) return rackLabel(r, ctx.countItem, host.itemName);
      if (ctx.countItem('drying_rack') > 0) {
        const spot = host.digSpot();
        if (host.placeCheck(spot.x, spot.z).ok) return '☀️ [E] Đặt giá phơi ở đây (chỉ ngoài trời mới có nắng)';
      }
      return null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryRackInteract3D(ctx); },
  });
}
