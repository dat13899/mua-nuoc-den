// feat-carparts (đợt 5): sửa xe bằng phụ tùng thật, theo chuẩn Project
// Zomboid. Xe hỏng từng bộ phận (lốp, ắc-quy, bình xăng, động cơ, phanh,
// đèn) — mỗi bộ phận có độ bền riêng 0–100; hỏng thì xe chạy kém /
// không chạy / không nổ máy. Sửa bằng phụ tùng thật lục được (lốp xe,
// ắc-quy, bugi, má phanh, bóng đèn pha, bình xăng) + dụng cụ (cờ-lê /
// tua-vít) + kỹ năng Cơ khí đủ cấp; tháo/lắp theo kỹ năng, tháo kém
// thì phụ tùng trên xe bị mẻ (có thể hỏng hẳn).
//
// Thiết kế (chốt, không hỏi lại — theo Zomboid):
// - Thân xe KHÔNG phải phụ tùng tháo/lắp được: thân là tôn vỏ, chỉ
//   sửa bằng Phế liệu (+10) như cũ. 6 bộ phận tháo/lắp được là
//   engine/battery/tires/tank/brakes/lights.
// - Lắp chỉ khi khe đã TRỐNG (bộ phận cũ = 0%): muốn thay lốp 40% bằng
//   lốp 75% thì tháo cái cũ ra trước — đúng luật Zomboid (phải tháo
//   rồi mới lắp). Sửa lẻ bằng Phế liệu vẫn là cách nâng bộ phận còn
//   trên xe.
// - Động cơ: bugi là bộ phận thay thế (đơn giản hóa có chủ ý — Zomboid
//   thật có động cơ rời, game này không có item "động cơ" nặng chục
//   kg; lắp bugi mới vào động cơ chết (0%) thì máy sống lại ở độ bền
//   của bugi).
// - Tình trạng phụ tùng RỜI (trong túi) không lưu trong InvStack (túi
//   không có độ bền theo món — xem inventory3d) nên dùng sổ riêng
//   PartCondLedger: tháo ra / lục được thì push độ bền vào sổ, lắp
//   thì lấy món tốt nhất ra. Sổ lưu save qua fragment 'carParts'.
//   Edge case đã biết: phụ tùng rời túi qua barter/chế tạo/cất cốp
//   thì sổ thừa entry cũ — lắp món cùng id sau đó có thể lấy nhầm
//   độ bền cũ cao hơn (hào phóng một chút, không phá game); entry
//   thừa không hiển thị ở đâu, chỉ dùng khi lắp lại món cùng id.
// - Phụ tùng lục được (tủ/cốp) lắp vào ở 75% cố định ("dùng được").
// - Bình xăng < 50% thì rò xăng theo giờ (bình 0% rò 4%/giờ) qua
//   block giờ 'carparts' — xe đỗ cũng rò, đúng Zomboid.
// - Phanh < 50% thì xe khó dừng (giảm tốc trôi ×0,4 ở phanh 0) +
//   mòn nhẹ 0,5/km khi lái.
// - Đèn pha hỏng thì tắt / mờ cụm đèn phát sáng trên mesh ô tô
//   (glow material riêng từng xe — refreshLights).
import { onHour, type HourlyCtx } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** 6 bộ phận tháo/lắp được (thân xe không nằm trong danh sách này). */
export type CarPart = 'engine' | 'battery' | 'tires' | 'tank' | 'brakes' | 'lights';

/** Xe ở dạng tối thiểu mà module này cần (Vehicle3D khớp cấu trúc). */
export interface CarPartVehicle {
  engine: number;
  battery: number;
  tires: number;
  tank: number;
  brakes: number;
  lights: number;
  fuel: number;
}

export const CARPARTS3D = {
  /** Phụ tùng lục được (tủ/cốp) lắp vào ở độ bền này. */
  lootInstallCond: 75,
  /** Tháo: 50% ở đúng cấp yêu cầu, +10%/cấp thừa, +10% nghề thợ cơ khí, trần 95%. */
  removeBaseChance: 0.5,
  /** Lắp: 60% ở đúng cấp yêu cầu (lắp dễ hơn tháo), còn lại như tháo. */
  installBaseChance: 0.6,
  chancePerLevel: 0.1,
  mechanicBonus: 0.1,
  maxChance: 0.95,
  /** Tháo trượt: bộ phận trên xe −25 (về 0 = hỏng hẳn, không lấy được). */
  removeFailDamage: 25,
  /** Lắp trượt: phụ tùng trong túi −20 (vẫn giữ lại, thử lại được). */
  installFailDamage: 20,
  removeXp: 20,
  installXp: 25,
  /** Thử mà trượt vẫn học được chút ít. */
  failXp: 5,
  /** Bình xăng 0% rò 4% xăng/giờ; tỉ lệ tuyến tính tới 0 ở 50%. */
  tankLeakPerHourAtZero: 4,
  /** Phanh mòn khi lái: 0,5 điểm/km. */
  brakeWearPerKm: 0.5,
} as const;

export interface CarPartDef {
  /** id item phụ tùng tương ứng (ITEMS trong main3d). */
  itemId: string;
  label: string;
  /** Dụng cụ bắt buộc phải có trong túi để tháo/lắp. */
  tool: 'wrench' | 'screwdriver';
  /** Cấp Cơ khí tối thiểu để tháo/lắp. */
  minLevel: number;
}

export const PART_DEFS: Record<CarPart, CarPartDef> = {
  tires: { itemId: 'car_tire', label: 'Lốp xe', tool: 'wrench', minLevel: 1 },
  battery: { itemId: 'car_battery', label: 'Ắc-quy xe', tool: 'wrench', minLevel: 1 },
  lights: { itemId: 'headlight_bulb', label: 'Đèn pha', tool: 'screwdriver', minLevel: 1 },
  brakes: { itemId: 'brake_pads', label: 'Má phanh', tool: 'wrench', minLevel: 2 },
  tank: { itemId: 'gas_tank', label: 'Bình xăng', tool: 'wrench', minLevel: 2 },
  engine: { itemId: 'spark_plug', label: 'Động cơ (Bugi)', tool: 'wrench', minLevel: 2 },
};

export const CAR_PART_TOOL_LABEL: Record<CarPartDef['tool'], string> = {
  wrench: 'Cờ-lê',
  screwdriver: 'Tua-vít',
};

const clamp100 = (n: number): number => Math.max(0, Math.min(100, n));

/** id item -> bộ phận nó lắp vào (undefined nếu không phải phụ tùng xe). */
export function partForItemId(itemId: string): CarPart | undefined {
  for (const [part, def] of Object.entries(PART_DEFS) as [CarPart, CarPartDef][]) {
    if (def.itemId === itemId) return part;
  }
  return undefined;
}

export function isCarPartItem(itemId: string): boolean {
  return partForItemId(itemId) !== undefined;
}

/** Tỉ lệ tháo thành công (Zomboid: theo cấp Cơ khí so với yêu cầu). */
export function removeChance(mechLevel: number, reqLevel: number, isMechanic: boolean): number {
  return Math.min(
    CARPARTS3D.maxChance,
    CARPARTS3D.removeBaseChance
      + CARPARTS3D.chancePerLevel * Math.max(0, mechLevel - reqLevel)
      + (isMechanic ? CARPARTS3D.mechanicBonus : 0),
  );
}

/** Tỉ lệ lắp thành công (lắp dễ hơn tháo 10 điểm). */
export function installChance(mechLevel: number, reqLevel: number, isMechanic: boolean): number {
  return Math.min(
    CARPARTS3D.maxChance,
    CARPARTS3D.installBaseChance
      + CARPARTS3D.chancePerLevel * Math.max(0, mechLevel - reqLevel)
      + (isMechanic ? CARPARTS3D.mechanicBonus : 0),
  );
}

export interface PartWorkResult {
  ok: boolean;
  reason?: string;
  /** Tháo thành công: độ bền bộ phận vừa tháo (để bỏ vào sổ). */
  cond?: number;
  /** Tháo trượt mà bộ phận về 0: hỏng hẳn, không lấy được gì. */
  destroyed?: boolean;
  /** Lắp trượt: độ bền còn lại của phụ tùng trong túi (đã trừ mẻ). */
  damagedCond?: number;
  xp: number;
}

/** Tháo bộ phận khỏi xe (Zomboid: cần dụng cụ + cấp Cơ khí, có tỉ lệ
 *  trượt; trượt thì bộ phận trên xe bị mẻ −25, về 0 là hỏng hẳn). */
export function removePart(
  v: CarPartVehicle,
  part: CarPart,
  mechLevel: number,
  hasTool: boolean,
  isMechanic: boolean,
  rand: () => number = Math.random,
): PartWorkResult {
  const def = PART_DEFS[part];
  if (!hasTool) return { ok: false, reason: `Cần ${CAR_PART_TOOL_LABEL[def.tool]} trong túi để tháo ${def.label}.`, xp: 0 };
  if (mechLevel < def.minLevel) return { ok: false, reason: `Cần Cơ khí ${def.minLevel} để tháo ${def.label} (đang cấp ${mechLevel}).`, xp: 0 };
  const cur = v[part];
  if (cur <= 0) return { ok: false, reason: `${def.label} trên xe đã tháo rồi / không còn gì để tháo.`, xp: 0 };
  if (rand() < removeChance(mechLevel, def.minLevel, isMechanic)) {
    v[part] = 0;
    return { ok: true, cond: cur, xp: CARPARTS3D.removeXp };
  }
  v[part] = Math.max(0, cur - CARPARTS3D.removeFailDamage);
  return {
    ok: false,
    reason: v[part] <= 0
      ? `Tháo trượt — ${def.label} vỡ hẳn, không lấy được gì!`
      : `Tháo trượt — ${def.label} mẻ thêm, còn ${Math.round(v[part])}%. Thử lại được.`,
    destroyed: v[part] <= 0,
    xp: CARPARTS3D.failXp,
  };
}

/** Lắp phụ tùng vào khe đã trống (Zomboid: khe phải trống trước —
 *  muốn thay bộ phận còn trên xe thì tháo nó ra trước). Lắp trượt
 *  thì phụ tùng trong túi bị mẻ −20 nhưng vẫn giữ lại để thử lại. */
export function installPart(
  v: CarPartVehicle,
  part: CarPart,
  partCond: number,
  mechLevel: number,
  hasTool: boolean,
  isMechanic: boolean,
  rand: () => number = Math.random,
): PartWorkResult {
  const def = PART_DEFS[part];
  if (!hasTool) return { ok: false, reason: `Cần ${CAR_PART_TOOL_LABEL[def.tool]} trong túi để lắp ${def.label}.`, xp: 0 };
  if (mechLevel < def.minLevel) return { ok: false, reason: `Cần Cơ khí ${def.minLevel} để lắp ${def.label} (đang cấp ${mechLevel}).`, xp: 0 };
  if (v[part] > 0) return { ok: false, reason: `${def.label} trên xe còn ${Math.round(v[part])}% — tháo bộ phận cũ ra trước đã.`, xp: 0 };
  if (rand() < installChance(mechLevel, def.minLevel, isMechanic)) {
    v[part] = clamp100(partCond);
    return { ok: true, xp: CARPARTS3D.installXp };
  }
  const left = Math.max(0, partCond - CARPARTS3D.installFailDamage);
  return {
    ok: false,
    reason: `Lắp trượt — phụ tùng mẻ, còn ${Math.round(left)}%. Thử lại được.`,
    damagedCond: left,
    xp: CARPARTS3D.failXp,
  };
}

/** Xăng rò theo giờ từ bình nứt (% xăng / giờ): 0 ở bình ≥ 50%,
 *  tăng tuyến tính tới 4%/giờ ở bình 0%. */
export function tankLeakPerHour(tank: number): number {
  if (tank >= 50) return 0;
  return ((50 - tank) / 50) * CARPARTS3D.tankLeakPerHourAtZero;
}

/** Tick rò xăng cho mọi xe trong zone (gọi 1 lần/giờ game). Trả về
 *  tổng % xăng đã rò (để check; game không toast — người chơi thấy
 *  xăng tụt khi mở menu xe). */
export function tickCarPartLeaks(vehicles: CarPartVehicle[], hours: number): number {
  let leaked = 0;
  for (const v of vehicles) {
    const rate = tankLeakPerHour(v.tank);
    if (rate <= 0 || v.fuel <= 0) continue;
    const loss = Math.min(v.fuel, rate * hours);
    v.fuel -= loss;
    leaked += loss;
  }
  return leaked;
}

/** Hệ số giảm tốc khi trôi / không ga: phanh ≥ 50% thì 1 (bình
 *  thường), phanh 0% thì 0,4 — xe khó dừng hẳn. */
export function brakeFactor(v: Pick<CarPartVehicle, 'brakes'>): number {
  if (v.brakes >= 50) return 1;
  return 0.4 + 0.6 * (v.brakes / 50);
}

/** Phanh mòn theo quãng đường lái (chỉ xe máy — xe đạp không có
 *  phanh trong hệ này, brakes của nó luôn 100). */
export function wearBrakesByDistance(v: CarPartVehicle, meters: number): void {
  if (meters <= 0) return;
  v.brakes = Math.max(0, v.brakes - (meters / 1000) * CARPARTS3D.brakeWearPerKm);
}

/** Độ sáng cụm đèn pha trên mesh: 0 = tắt hẳn, < 50% = mờ 0,45,
 *  ≥ 50% = sáng đủ. */
export function glowOpacity(lights: number): number {
  if (lights <= 0) return 0;
  return lights < 50 ? 0.45 : 1;
}

// --- Sổ tình trạng phụ tùng rời (PartCondLedger) ---------------------------
// InvStack không lưu độ bền theo món nên phụ tùng tháo ra / lục được
// giữ độ bền trong sổ này: key = id item phụ tùng, value = danh sách
// độ bền của từng món đang trong túi. Lắp thì lấy món tốt nhất ra.

export type PartCondLedger = Record<string, number[]>;

export function ledgerPush(ledger: PartCondLedger, itemId: string, cond: number): void {
  (ledger[itemId] ??= []).push(clamp100(cond));
}

/** Lấy (và xóa khỏi sổ) độ bền cao nhất của món đó; null nếu sổ trống. */
export function ledgerPopBest(ledger: PartCondLedger, itemId: string): number | null {
  const arr = ledger[itemId];
  if (!arr || arr.length === 0) return null;
  let best = 0;
  for (let i = 1; i < arr.length; i++) if (arr[i] > arr[best]) best = i;
  return arr.splice(best, 1)[0];
}

/** Đặt lại độ bền của 1 món trong sổ (lắp trượt: phụ tùng mẻ −20 —
 *  món vẫn trong túi nên sổ giữ 1 entry ở độ bền mới). */
export function ledgerSetOne(ledger: PartCondLedger, itemId: string, cond: number): void {
  ledger[itemId] = [clamp100(cond)];
}

/** Chỉ giữ entry hợp lệ khi load save (id phụ tùng thật, số 0–100). */
export function sanitizeLedger(raw: unknown): PartCondLedger {
  const out: PartCondLedger = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, arr] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCarPartItem(id) || !Array.isArray(arr)) continue;
    const kept = arr.filter((n) => typeof n === 'number' && Number.isFinite(n)).map((n) => clamp100(n));
    if (kept.length > 0) out[id] = kept;
  }
  return out;
}

// --- Loot: roll id phụ tùng ------------------------------------------------
// Tỉ lệ trong 1 lần roll phụ tùng (gara roll 50%, cửa hàng 25%,
// cốp xe hỏng roll riêng từng món — xem loot3d.ts).
export function rollCarPartId(rand: () => number = Math.random): string {
  const r = rand();
  if (r < 0.25) return 'car_tire';
  if (r < 0.45) return 'car_battery';
  if (r < 0.65) return 'spark_plug';
  if (r < 0.8) return 'brake_pads';
  if (r < 0.92) return 'headlight_bulb';
  return 'gas_tank';
}

// --- Save (S8) --------------------------------------------------------------
export interface CarPartsSaveHost {
  ledger(): PartCondLedger;
  setLedger(l: PartCondLedger): void;
}

export function registerCarPartsSave(): void {
  registerSaveFragment({
    id: 'carParts', keys: ['carPartConds'], phase: 'main',
    save: (ctx: SaveCtx) => ({ carPartConds: ctx.carParts!.ledger() }),
    restore: (data, ctx) => { ctx.carParts!.setLedger(sanitizeLedger(data.carPartConds)); },
  });
}

// --- Hourly (S7) ------------------------------------------------------------
// Block giờ 'carparts': bình xăng nứt rò xăng theo giờ (xe đỗ cũng rò).
export interface CarPartsHourlyHost {
  vehicles(): CarPartVehicle[];
}

export function registerCarPartsHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const h = ctx.carparts;
    if (!h) return;
    tickCarPartLeaks(h.vehicles(), 1);
  }, { id: 'carparts' });
}
