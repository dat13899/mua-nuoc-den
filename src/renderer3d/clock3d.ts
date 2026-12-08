// Hourly registry (S7): runHourlyTick dispatcher.
// Thuần (không THREE/DOM). Registry là LIST CÓ THỨ TỰ (array),
// KHÔNG phải Map — thứ tự block có ý nghĩa: trực thăng trước thả
// hàng; escape trước radio vì radio báo tin escape; zombiePop
// gần cuối (di cư/hồi sinh lặng sau mọi block, chỉ còn block
// 'carparts' rò xăng đứng sau).
// Mẫu theo interact3d.ts (S4–S6): mỗi block cũ thành 1 hàm
// register*Hourly() trong module của nó, đăng ký ở boot trong
// main3d.ts (registerHourlyCallbacks); runHourlyTick chỉ còn gọi
// runHourlyCallbacks(buildHourlyCtx(...)).
import type { SkyHourlyHost } from './weather3d';
import type { SiegeHourlyHost } from './siege3d';
import type { HeliHourlyHost } from './world3d';
import type { EscapeHourlyHost } from './escape3d';
import type { DogHourlyHost } from './dog3d';
import type { CatHourlyHost } from './cat3d';
import type { ChickenHourlyHost } from './chicken3d';
import type { RadioHourlyHost } from './radio3d';
import type { ZombiePopHourlyHost } from './zombiePop3d';
import type { PowerHourlyHost } from './power3d';
import type { ColdHourlyHost } from './cold3d';
import type { SurvivorHourlyHost } from './survivor3d';
import type { FireHourlyHost } from './fire3d';
import type { TreeFireHourlyHost } from './lightningfire3d';
import type { MarketHourlyHost } from './market3d';
import type { BlackMarketHourlyHost } from './blackmarket3d';
import type { PreserveHourlyHost } from './preserve3d';
import type { CarPartsHourlyHost } from './carparts3d';/** Những gì 1 block theo giờ cần từ thế giới game. Các host là
 *  optional theo mẫu S5/S6: block nào không có host thì bỏ qua
 *  (cho phép test mock từng block riêng lẻ). Getter phải đọc state
 *  sống lúc gọi (escape/quest/radio được block trước cập nhật rồi
 *  block sau mới đọc — vd radio đọc escape sau block escape). */
export interface HourlyCtx {
  day: number;
  hour: number;
  prevAbsMin: number;
  nowAbsMin: number;
  zoneSlug: string;
  px: number;
  pz: number;
  countItem(id: string): number;
  removeItem(id: string, qty: number): void;
  itemName(id: string): string | undefined;
  toast(msg: string): void;
  save(): void;
  /** Block 1+2: trời/bão/sét (weather3d). */
  sky?: SkyHourlyHost;
  /** Block 3: đêm công thành (siege3d). */
  siege?: SiegeHourlyHost;
  /** Block 4: trực thăng + thả hàng (world3d). */
  heli?: HeliHourlyHost;
  /** Block 5: chiến dịch thoát (escape3d). */
  escape?: EscapeHourlyHost;
  /** Block 6: chó thuần đói (dog3d). */
  dog?: DogHourlyHost;
  /** Block 6b: mèo thuần đói (cat3d) — ngay sau chó. */
  cat?: CatHourlyHost;
  /** Block 6c: gà thuần đói/khát/đẻ/bệnh (chicken3d) — ngay sau mèo. */
  chicken?: ChickenHourlyHost;
  /** Block 7: radio + quest/escape broadcast (radio3d). */
  radio?: RadioHourlyHost;
  /** Block 8 (S9): di cư + hồi sinh meta (zombiePop3d). */
  zombiePop?: ZombiePopHourlyHost;
  /** Block Power (lưới điện theo quận): báo mất điện 1 lần/quận. */
  power?: PowerHourlyHost;
  /** Block cảm lạnh (cold3d): phơi nhiễm / ho / sốt theo giờ. */
  cold?: ColdHourlyHost;
  /** Block đài người sống sót (survivor3d): phát sóng 09/15/21. */
  survivor?: SurvivorHourlyHost;
  /** Block lửa lan + cháy nhà (fire3d): bén/lan/cháy rụi theo giờ. */
  fire?: FireHourlyHost;
  /** Block cây cháy do sét (lightningfire3d): cháy/lan/tắt theo giờ. */
  treefire?: TreeFireHourlyHost;
  /** Block chợ phiên (market3d): 07:00 mở / 17:00 đóng chợ. */
  market?: MarketHourlyHost;
  /** Block chợ đen (blackmarket3d): 22:00 mở / 04:00 đóng chợ +
   *  nhịp ồn mỗi giờ chợ mở. */
  blackmarket?: BlackMarketHourlyHost;
  /** Block phơi khô (preserve3d): khô/ướt lại theo nắng mưa +
   *  03:00 roll thú/zombie phá giá. */
  preserve?: PreserveHourlyHost;
  /** Block phụ tùng xe (carparts3d): bình xăng nứt rò xăng theo giờ. */
  carparts?: CarPartsHourlyHost;
}
export type HourlyCallback = (ctx: HourlyCtx) => void;

interface HourlyEntry { id: string; at?: number; cb: HourlyCallback; }
interface DayEntry { id: string; cb: HourlyCallback; }

const hourlyEntries: HourlyEntry[] = [];
const dayEntries: DayEntry[] = [];
let hourlySeq = 0;

/** Đăng ký 1 block chạy mỗi giờ game. `at` (giờ 0–23, optional)
 *  chỉ chạy đúng giờ đó; không có `at` thì chạy mọi giờ và block
 *  tự kiểm giờ bên trong (các block S7 đều giữ điều kiện giờ cũ).
 *  `id` bắt buộc phải duy nhất — trùng thì throw (như registry [E]). */
export function onHour(cb: HourlyCallback, opts?: { at?: number; id?: string }): void {
  const id = opts?.id ?? `hourly-${++hourlySeq}`;
  if (hourlyEntries.some((e) => e.id === id)) throw new Error(`duplicate hourly entry id: ${id}`);
  hourlyEntries.push({ id, at: opts?.at, cb });
}

/** Đăng ký 1 callback chạy 1 lần khi tick qua nửa đêm
 *  (prevAbsMin -> nowAbsMin vượt mốc 00:00). Chạy SAU các block
 *  giờ của tick đó. Hiện chưa có block nào dùng — để cho tính
 *  năng theo ngày sau này (vd lịch chợ/trader đổi ngày). */
export function onDay(cb: HourlyCallback, opts?: { id?: string }): void {
  const id = opts?.id ?? `daily-${++hourlySeq}`;
  if (dayEntries.some((e) => e.id === id)) throw new Error(`duplicate daily entry id: ${id}`);
  dayEntries.push({ id, cb });
}

/** Id các block giờ theo đúng thứ tự đăng ký — hợp đồng S7,
 *  check_clock3d pin thứ tự này (không được đổi thứ tự). */
export function hourlyEntryIds(): string[] { return hourlyEntries.map((e) => e.id); }
export function dailyEntryIds(): string[] { return dayEntries.map((e) => e.id); }

/** Dispatcher: chạy các block giờ theo đúng thứ tự đăng ký
 *  (bỏ qua block có `at` khác giờ hiện tại), rồi chạy các
 *  callback ngày nếu tick này qua nửa đêm. */
export function runHourlyCallbacks(ctx: HourlyCtx): void {
  for (const e of hourlyEntries) {
    if (e.at !== undefined && e.at !== ctx.hour) continue;
    e.cb(ctx);
  }
  if (Math.floor(ctx.nowAbsMin / 1440) > Math.floor(ctx.prevAbsMin / 1440)) {
    for (const e of dayEntries) e.cb(ctx);
  }
}
