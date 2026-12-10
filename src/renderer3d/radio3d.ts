// Đợt 2 loop2-radio — Radio cầm tay + phát sóng Knox + trực thăng sâu (3D).
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_radio3d.mjs.
//
// Zomboid spirit: radio là tai mắt duy nhất của người sống sót — đài
// Knox phát dự báo thời tiết, cảnh báo trực thăng, tin bầy zombie và
// cảnh báo cắt điện/nước, còn trực thăng thì ồn ào, kéo cả đàn zombie
// về phía người chơi và để lại một nhóm nhỏ lảng vảng sau khi bay đi.
// Số liệu neo theo game hiện có (không bịa thêm):
// - Trực thăng cũ: ngày >= 2, 14:00, 35%/ngày, bay ~16s, ồn 95m
//   (world3d.ts triggerHelicopter / main3d.ts). Bản sâu giữ nguyên
//   xác suất/ngày/giờ đó nhưng kéo dài 30s, ồn 130m.
// - Mưa cũ: 25% mỗi sáng 06:00 (main3d.ts). Bản radio giữ nguyên
//   xác suất đó.
// - Cắt điện/nước ngày 14 (debug jump-to-day + survival3d).
// - Bầy di cư 0.5 m/s, 6 bầy (zombieAi3d.ts ZAI).
//
// Để radio CẢNH BÁO TRƯỚC được 1 ngày, lịch trực thăng + lịch mưa
// phải là hàm xác định theo ngày (hash ngày) thay vì Math.random()
// tại chỗ: cùng 35% / 25% xác suất, nhưng đài biết trước ngày mai
// có trực thăng / có mưa hay không — đúng như đài Knox trong Zomboid.

import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';
import { advanceContact, markEscapeBroadcast, pendingEscapeBroadcast, type EscapeState3D } from './escape3d';
import type { SkillKey } from './survival3d';

/** Hằng số radio / phát sóng / trực thăng sâu. */
export const RADIO3D = {
  /** 1 bản tin mỗi 6 giờ game (00 / 06 / 12 / 18). */
  broadcastEveryMin: 360,
  /** 1 pin nuôi radio ~12 giờ game bật nghe. */
  batteryMinutes: 720,
  /** Trực thăng bay lúc 14:00, từ ngày 2, 35%/ngày (giữ nguyên cũ). */
  heliHour: 14,
  heliMinDay: 2,
  heliChance: 0.35,
  /** Trực thăng sâu: bay lâu hơn (16s -> 30s), ồn hơn (95m -> 130m). */
  heliDurationSec: 30,
  heliNoiseRadius: 130,
  /** Trong lúc trực thăng bay, zombie trong 40m bị kéo về phía người chơi. */
  heliPullRadius: 40,
  /** Sau khi trực thăng đi, nhóm nhỏ còn lảng vảng gần người chơi 6 giờ game. */
  heliLingerMin: 360,
  /** loop5-supplydrop: trong các ngày có trực thăng, ~50% trực thăng
   *  thả 1 thùng tiếp tế (xem supplyDropWillHappen). */
  supplyDropChance: 0.5,
  /** Mưa: 25% mỗi ngày, quyết lúc 06:00 (giữ nguyên cũ). */
  rainChance: 0.25,
  /** Nhật ký radio giữ tối đa 30 bản tin gần nhất. */
  maxLog: 30,
  /** Ngày cảnh báo cắt điện/nước (cắt thật ngày 14). */
  powerWarnDays: [12, 13],
  powerCutDay: 14,
  /** Bản tin dự báo thời tiết: phát ở slot 06:00 (slot%4=1) và
   *  18:00 (slot%4=3) khi không có cảnh báo khẩn chen vào. */
  forecastHours: [6, 18],
  /** Độ chính xác dự báo mưa: 85% — 15% đài báo sai mưa/nắng
   *  (kiểu Zomboid: dự báo có thể sai). Bão + công thành thì đài
   *  báo chắc chắn, không bao giờ sai. */
  forecastRainAccuracy: 0.85,
  /** Muối hash độ chính xác mưa + dao động nhiệt (riêng). */
  forecastSalt: 43,
  forecastTempSalt: 53,
  /** XP Sinh tồn khi nghe dự báo lần đầu trong ngày. */
  forecastXp: 10,
} as const;

/** Item radio + pin — main3d.ts merge bằng
 *  `Object.assign(ITEMS, RADIO_ITEMS)` ngay sau literal TRAITS
 *  (không sửa literal ITEMS). kind 'mat' để không đụng vũ khí/đồ ăn. */
export const RADIO_ITEMS: Record<string, {
  id: string; name: string; weight: number; kind: 'mat'; desc: string;
}> = {
  radio: {
    id: 'radio', name: '📻 Radio cầm tay', weight: 0.8, kind: 'mat',
    desc: 'Nghe đài Knox: dự báo thời tiết, cảnh báo trực thăng, tin bầy zombie. Dùng trong túi để bật/tắt (tốn 1 pin / 12 giờ nghe)',
  },
  battery: {
    id: 'battery', name: '🔋 Pin AA', weight: 0.1, kind: 'mat',
    desc: 'Pin cho radio cầm tay (1 pin ~ 12 giờ nghe)',
  },
};

/** Hash xác định [0,1) theo (ngày, muối) — lịch trực thăng/mưa là
 *  hàm của ngày nên đài phát sóng biết trước, còn người chơi thì
 *  chỉ biết khi nghe đài. Mulberry32 rút gọn, đủ đều cho 35%/25%. */
export function hashDay(day: number, salt: number): number {
  let h = (Math.floor(day) * 2654435761 + salt * 40503) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Trực thăng có bay vào ngày `day` không (ngày >= 2, 35%/ngày). */
export function heliWillFly(day: number): boolean {
  return day >= RADIO3D.heliMinDay && hashDay(day, 7) < RADIO3D.heliChance;
}

/** loop5-supplydrop: trực thăng ngày `day` có thả hàng tiếp tế
 *  không — chỉ khi trực thăng bay, và ~50% trong số đó (hash muối
 *  riêng 21, ổn định cùng ngày nên đài cảnh báo trước được). */
export function supplyDropWillHappen(day: number): boolean {
  return heliWillFly(day) && hashDay(day, 21) < RADIO3D.supplyDropChance;
}

/** Hôm nay có mưa không (25%/ngày, quyết lúc 06:00). */
export function rainWillFall(day: number): boolean {
  return hashDay(day, 13) < RADIO3D.rainChance;
}

// --- Dự báo thời tiết 24 giờ tới (đài Knox) ---------------------------
// Bản tin 'forecast' phát ở slot 06:00/18:00. Dữ liệu lấy từ lịch
// thật của game (mưa theo hash ngày, bão/công thành theo lịch đã
// chốt) nên đài nói đúng lịch; chỉ có mưa là có thể sai 15% kiểu
// Zomboid — text luôn ghi rõ "dự báo có thể sai lệch nhẹ".

/** Slot phát sóng có phải khung dự báo (06:00 / 18:00) không — slot
 *  6 giờ: slot%4 = 0 (00:00), 1 (06:00), 2 (12:00), 3 (18:00). */
export function isForecastSlot(slot: number): boolean {
  const r = ((slot % 4) + 4) % 4;
  return r === 1 || r === 3;
}

/** Số phút game từ `gameMinutes` (phút trong ngày) tới mốc dự báo
 *  kế tiếp (06:00 / 18:00). Đang đúng trên mốc thì tính mốc sau. */
export function minutesToNextForecastSlot(gameMinutes: number): number {
  const m = ((Math.floor(gameMinutes) % 1440) + 1440) % 1440;
  for (const h of RADIO3D.forecastHours) {
    const t = h * 60;
    if (t > m) return t - m;
  }
  return 1440 - m + RADIO3D.forecastHours[0] * 60;
}

/** Nhiệt độ cảm giác (°C) ngày `day`: trung bình tháng Hà Nội +
 *  dao động xác định ±2°C + mưa −3°C + bão −2°C (ngày bão cũng
 *  mưa nên tổng −5°C). */
export function feelsLikeC(day: number, raining: boolean, storm: boolean): number {
  const base = ambientCForMonth(gameDateForDay(day).month);
  const wobble = Math.round((hashDay(day, RADIO3D.forecastTempSalt) - 0.5) * 4);
  return base + wobble - (raining ? 3 : 0) - (storm ? 2 : 0);
}

/** Nhãn cảm giác theo nhiệt độ (°C) — ngưỡng kiểu Hà Nội: dưới
 *  18°C là lạnh, trên 32°C là nóng bức. */
export function tempBandForC(c: number): string {
  if (c < 18) return 'lạnh';
  if (c <= 24) return 'mát mẻ';
  if (c <= 28) return 'ấm áp';
  if (c <= 32) return 'nóng';
  return 'nóng bức';
}

/** Dự báo mưa ngày `day` (đã tính sai lệch): đúng 85% (hash
 *  riêng), sai thì đảo ngược mưa/nắng. Ngày bão thì mưa chắc chắn
 *  — không bao giờ báo sai (tránh mâu thuẫn với cảnh báo bão). */
export function forecastRainWillFall(day: number, stormToday: boolean): boolean {
  const raining = rainWillFall(day) || stormToday;
  if (stormToday) return true;
  const accurate = hashDay(day, RADIO3D.forecastSalt) < RADIO3D.forecastRainAccuracy;
  return accurate ? raining : !raining;
}

/** Dự báo mưa ngày `day` có bị đảo ngược không (để check verify
 *  tỉ lệ sai lệch — text chỉ nói "có thể sai", không lộ ngày nào). */
export function forecastRainFlipped(day: number, stormToday: boolean): boolean {
  if (stormToday) return false;
  return hashDay(day, RADIO3D.forecastSalt) >= RADIO3D.forecastRainAccuracy;
}

/** 1 bản dự báo 24 giờ tới — mọi field đều tính từ lịch thật. */
export interface Forecast3D {
  /** Mưa hôm nay / ngày mai THEO DỰ BÁO (có thể sai 15%). */
  rainToday: boolean;
  rainTomorrow: boolean;
  /** 2 field trên có bị đảo ngược không (chỉ để check verify). */
  rainFlipToday: boolean;
  rainFlipTomorrow: boolean;
  /** Bão hôm nay / ngày mai + công thành đêm nay (luôn đúng). */
  stormToday: boolean;
  stormTomorrow: boolean;
  siegeTonight: boolean;
  /** Nhiệt độ cảm giác hôm nay / ngày mai (°C). */
  tempTodayC: number;
  tempTomorrowC: number;
  /** Đang mùa nồm ẩm (tháng 2–4). */
  humid: boolean;
}

/** Dự báo 24 giờ tới cho ngày `day`. `stormToday`/`stormTomorrow`/
 *  `siegeTonight` do main3d truyền vào (radio3d không import ngược
 *  siege3d để tránh vòng import). */
export function buildForecast(day: number, stormToday: boolean, stormTomorrow: boolean, siegeTonight: boolean): Forecast3D {
  const rainTodayTrue = rainWillFall(day) || stormToday;
  const rainTomorrowTrue = rainWillFall(day + 1) || stormTomorrow;
  return {
    rainToday: forecastRainWillFall(day, stormToday),
    rainTomorrow: forecastRainWillFall(day + 1, stormTomorrow),
    rainFlipToday: forecastRainFlipped(day, stormToday),
    rainFlipTomorrow: forecastRainFlipped(day + 1, stormTomorrow),
    stormToday,
    stormTomorrow,
    siegeTonight,
    tempTodayC: feelsLikeC(day, rainTodayTrue, stormToday),
    tempTomorrowC: feelsLikeC(day + 1, rainTomorrowTrue, stormTomorrow),
    humid: isHumidSeasonDay(day),
  };
}

export type BroadcastKind = 'weather' | 'heli' | 'herd' | 'power' | 'rumor' | 'supplydrop' | 'quest' | 'siege' | 'storm' | 'escape' | 'forecast' | 'survivor';

export interface RadioLogEntry {
  day: number;
  hour: number;
  kind: BroadcastKind;
  text: string;
}

/** Lọc nhật ký đài theo loại (UI đợt 18): 'all' = tất cả. */
export type RadioLogFilter = 'all' | BroadcastKind;

/** Nhãn tiếng Việt cho từng loại bản tin (hiện trên chip lọc). */
export const RADIO_KIND_LABEL: Record<BroadcastKind, string> = {
  weather: 'Thời tiết',
  heli: 'Trực thăng',
  herd: 'Bầy zombie',
  power: 'Điện',
  rumor: 'Tin đồn',
  supplydrop: 'Thả hàng',
  quest: 'Nhiệm vụ',
  siege: 'Công thành',
  storm: 'Bão',
  escape: 'Thoát',
  forecast: 'Dự báo',
  survivor: 'Người sống sót',
};

/** Thứ tự chip lọc trong modal đài (Tất cả trước, rồi 12 loại theo
 *  thứ tự union BroadcastKind). */
export const RADIO_FILTER_ORDER: RadioLogFilter[] = [
  'all', 'weather', 'heli', 'herd', 'power', 'rumor', 'supplydrop',
  'quest', 'siege', 'storm', 'escape', 'forecast', 'survivor',
];

/** Lọc nhật ký đài theo loại — 'all' trả nguyên danh sách (cùng
 *  tham chiếu, không copy); lọc khác trả mảng mới, giữ nguyên thứ
 *  tự log (cũ → mới; render đảo ngược để mới nhất lên đầu). Không
 *  đổi gốc. */
export function filterRadioLogEntries(
  log: RadioLogEntry[],
  filter: RadioLogFilter,
): RadioLogEntry[] {
  return filter === 'all' ? log : log.filter((e) => e.kind === filter);
}

/** Trạng thái radio — lưu save với tiền tố `radio` (xem
 *  serializeRadio / deserializeRadio). */
export interface RadioState3D {
  /** Radio đang bật nghe (dùng radio trong túi để bật/tắt). */
  listening: boolean;
  /** Slot phát sóng cuối cùng (floor(absMin / 360)) đã phát. */
  lastSlot: number;
  /** Phút đã nghe trên viên pin hiện tại (đủ 720 -> tốn 1 pin). */
  listenedMin: number;
  /** Ngày đã cảnh báo trực thăng ngày mai (tránh cảnh báo 2 lần/ngày). */
  heliWarnedDay: number;
  /** loop7-siege: ngày đã cảnh báo công thành / bão ngày mai (mỗi
   *  loại 1 lần/ngày — như heliWarnedDay). */
  siegeWarnedDay: number;
  stormWarnedDay: number;
  /** Đã cảnh báo cắt điện/nước chưa (chỉ 1 lần vào ngày 12–13). */
  powerWarned: boolean;
  /** Ngày đã nghe bản tin dự báo thời tiết (để +XP 1 lần/ngày).
   *  -1 = chưa nghe ngày nào. */
  forecastHeardDay: number;
  /** Radio cố định đã nhặt: đồn công an / hầm trú (mỗi chỗ 1 cái). */
  policeTaken: boolean;
  bunkerTaken: boolean;
  /** Hết giờ game (absMin) nhóm zombie lảng vảng sau trực thăng tan. */
  heliLingerUntilAbsMin: number;
  /** Nhật ký bản tin đã nghe (mới nhất cuối mảng). */
  log: RadioLogEntry[];
}

export function freshRadio3d(): RadioState3D {
  return {
    listening: false,
    lastSlot: -1,
    listenedMin: 0,
    heliWarnedDay: -1,
    siegeWarnedDay: -1,
    stormWarnedDay: -1,
    powerWarned: false,
    forecastHeardDay: -1,
    policeTaken: false,
    bunkerTaken: false,
    heliLingerUntilAbsMin: 0,
    log: [],
  };
}

/** Serialize để nhét vào save game (field `radio`). */
export function serializeRadio(s: RadioState3D): Record<string, unknown> {
  return {
    listening: s.listening,
    lastSlot: s.lastSlot,
    listenedMin: Math.round(s.listenedMin),
    heliWarnedDay: s.heliWarnedDay,
    siegeWarnedDay: s.siegeWarnedDay,
    stormWarnedDay: s.stormWarnedDay,
    powerWarned: s.powerWarned,
    forecastHeardDay: s.forecastHeardDay,
    policeTaken: s.policeTaken,
    bunkerTaken: s.bunkerTaken,
    heliLingerUntilAbsMin: s.heliLingerUntilAbsMin,
    log: s.log.slice(-RADIO3D.maxLog),
  };
}

/** Load save cũ (không có field radio) -> trạng thái mới an toàn. */
export function deserializeRadio(raw: unknown): RadioState3D {
  const s = freshRadio3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.listening === 'boolean') s.listening = r.listening;
  if (typeof r.lastSlot === 'number' && Number.isFinite(r.lastSlot)) s.lastSlot = Math.floor(r.lastSlot);
  if (typeof r.listenedMin === 'number' && Number.isFinite(r.listenedMin)) s.listenedMin = Math.max(0, r.listenedMin);
  if (typeof r.heliWarnedDay === 'number' && Number.isFinite(r.heliWarnedDay)) s.heliWarnedDay = Math.floor(r.heliWarnedDay);
  if (typeof r.siegeWarnedDay === 'number' && Number.isFinite(r.siegeWarnedDay)) s.siegeWarnedDay = Math.floor(r.siegeWarnedDay);
  if (typeof r.stormWarnedDay === 'number' && Number.isFinite(r.stormWarnedDay)) s.stormWarnedDay = Math.floor(r.stormWarnedDay);
  if (typeof r.powerWarned === 'boolean') s.powerWarned = r.powerWarned;
  if (typeof r.forecastHeardDay === 'number' && Number.isFinite(r.forecastHeardDay)) s.forecastHeardDay = Math.floor(r.forecastHeardDay);
  if (typeof r.policeTaken === 'boolean') s.policeTaken = r.policeTaken;
  if (typeof r.bunkerTaken === 'boolean') s.bunkerTaken = r.bunkerTaken;
  if (typeof r.heliLingerUntilAbsMin === 'number' && Number.isFinite(r.heliLingerUntilAbsMin)) {
    s.heliLingerUntilAbsMin = Math.max(0, r.heliLingerUntilAbsMin);
  }
  if (Array.isArray(r.log)) {
    s.log = r.log
      .filter((e): e is RadioLogEntry => !!e && typeof e === 'object'
        && typeof (e as RadioLogEntry).text === 'string'
        && typeof (e as RadioLogEntry).day === 'number')
      .slice(-RADIO3D.maxLog);
  }
  return s;
}

/** Bầy gần người chơi nhất — hướng + khoảng cách để đài đọc tin di cư.
 *  `herds` là đích di cư hiện tại của các bầy (zombieAi.herdTarget).
 *  Trả null khi chưa có bầy nào gieo hạt (đầu game). */
export function nearestHerd(
  playerX: number, playerZ: number,
  herds: readonly ({ x: number; z: number } | null)[],
): { dir: string; dist: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const h of herds) {
    if (!h) continue;
    const d = Math.hypot(h.x - playerX, h.z - playerZ);
    if (d < bestD) { bestD = d; best = h; }
  }
  if (!best) return null;
  return { dir: directionName(best.x - playerX, best.z - playerZ), dist: Math.round(bestD) };
}

/** Tên hướng 8 phương (bản đồ: +x = Đông, +z = Nam). */
export function directionName(dx: number, dz: number): string {
  const dirs = ['Đông', 'Đông-Nam', 'Nam', 'Tây-Nam', 'Tây', 'Tây-Bắc', 'Bắc', 'Đông-Bắc'];
  const ang = Math.atan2(dz, dx); // 0 = Đông, tăng theo chiều kim đồng hồ (z = Nam)
  const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[idx];
}

/** Tin đồn "khu an toàn" — flavor xoay theo ngày, đài nói rõ là
 *  tin CHƯA xác thực, không hứa hẹn gameplay. */
export const SAFE_ZONE_RUMORS = [
  'khu an toàn ở sân vận động Mỹ Đình',
  'khu an toàn ở khu đô thị Văn Quán',
  'điểm tập kết ở bến xe Nước Ngầm',
  'khu an toàn ở khu công nghiệp Thăng Long',
  'điểm sơ tán ở cầu Nhật Tân',
] as const;

/** Ngữ cảnh 1 lần phát sóng — main3d gom từ trạng thái thật của game
 *  (thời tiết, bầy zombie, ngày) rồi đưa vào tickRadio. */
export interface RadioCtx {
  /** Người chơi đang có radio trong túi. */
  hasRadio: boolean;
  /** Số pin AA đang có trong túi. */
  batteryCount: number;
  day: number;
  hour: number;
  /** Đang mưa thật lúc này (fxMgr.raining). */
  raining: boolean;
  /** Hôm nay / ngày mai có mưa (lịch hash theo ngày). */
  rainToday: boolean;
  rainTomorrow: boolean;
  /** Bầy gần nhất (nearestHerd) — null thì đài đọc theo mật độ. */
  herd: { dir: string; dist: number } | null;
  /** Số zombie sống trong 100m quanh người chơi (fallback khi chưa có bầy). */
  zombiesNear100: number;
  /** loop5-supplydrop: tên khu vực sẽ thả hàng ngày mai (tên quận) —
   *  đài chỉ biết khu vực, điểm rơi chính xác chỉ rõ khi thả. */
  supplyDropArea?: string;
  /** loop6-radioquest: có tin nhiệm vụ cứu trợ đang chờ phát không
   *  (nhiệm vụ mới / vừa quá hạn) + nội dung tin do radioquest3d
   *  soạn sẵn (main3d truyền vào). */
  questPending?: boolean;
  questText?: string;
  /** loop9-escape: có tin chiến dịch thoát đang chờ phát không
   *  (kích hoạt đoàn cứu hộ / nhắc chuyến bay ngày mai) + nội dung
   *  do escape3d soạn sẵn (main3d truyền vào — cùng mẫu quest). */
  escapePending?: boolean;
  escapeText?: string;
  /** loop7-siege: ngày mai có đêm công thành / siêu bão không
   *  (main3d truyền siegeWillHappen(day+1) / stormWillHappen(day+1)
   *  — radio3d không import ngược siege3d để tránh vòng import). */
  siegeTomorrow?: boolean;
  stormTomorrow?: boolean;
  /** Dự báo 24 giờ tới (main3d tính qua buildForecast + host) —
   *  bản tin 'forecast' đọc từ đây; mock cũ không có thì fallback
   *  dự báo chỉ-mưa trong buildBroadcastText. */
  forecast?: Forecast3D;
  /** Đợt 4 — chợ phiên: câu nhắc chợ cuối tuần gắn vào bản tin
   *  'forecast' (main3d tính qua marketForecastLine + host, cùng
   *  mẫu questText/escapeText); null khi không có chợ để nhắc. */
  marketLine?: string | null;
}

export interface RadioBroadcast {
  kind: BroadcastKind;
  text: string;
}

export interface RadioTickResult {
  /** Các bản tin vừa phát (thường 0–1; nhảy giờ debug có thể 2). */
  broadcasts: RadioBroadcast[];
  /** Số pin vừa tốn (main3d trừ khỏi túi). */
  batteriesUsed: number;
  /** true khi vừa hết pin cuối cùng -> radio im, tự tắt. */
  wentSilent: boolean;
}

// loop7-seasonal: đài Knox nhắc mùa/Tết trong tin thời tiết —
// câu nhắc chỉ là flavor (không hứa hẹn gameplay ngoài loot theo
// mùa đã có trong tủ), tính từ lịch thật (ngày 1 = 1/1/2026).
import { ambientCForMonth, gameDateForDay, isHumidSeasonDay, isTetDay } from './seasonal3d';

/** Câu nhắc mùa/Tết gắn cuối mỗi bản tin thời tiết. */
export function seasonalWeatherSuffix(day: number): string {
  if (isTetDay(day)) {
    return ' 🧧 Tết đang về — nhà dân khắp Hà Nội có bánh chưng, mứt Tết trong tủ, ra đường nhớ để ý đèn lồng đỏ.';
  }
  const gd = gameDateForDay(day);
  if (gd.humid) {
    return ' Đang mùa nồm ẩm Hà Nội — trời ẩm, đồ ăn trong tủ nhanh ôi hơn, thuốc cảm trong tủ thuốc cũng nhiều hơn thường lệ.';
  }
  if (gd.season === 'rainy') {
    return ' Đang mùa mưa Hà Nội — áo mưa trong tủ nhà dân nhiều hơn thường lệ, đồ khô thì ít hơn một chút.';
  }
  return ' Đang mùa lạnh/khô Hà Nội — tủ quần áo nhà dân có nhiều vải ấm, cà-phê nóng cũng nhiều hơn thường lệ.';
}

/** Soạn 1 bản tin theo loại. `day`/`hour` là thời điểm phát. */
export function buildBroadcastText(kind: BroadcastKind, ctx: RadioCtx, day: number, hour: number): string {
  switch (kind) {
    case 'quest':
      // loop6-radioquest: nội dung do radioquest3d soạn (main3d đưa
      // qua ctx.questText) — radio3d không import ngược radioquest.
      return ctx.questText ?? '📻 NHIỆM VỤ CỨU TRỢ: Có người sống sót vừa gọi về đài nhờ giúp đỡ — mở nhật ký đài để đọc chi tiết.';
    case 'escape':
      // loop9-escape: nội dung do escape3d soạn (main3d đưa qua
      // ctx.escapeText) — radio3d không import ngược escape3d.
      return ctx.escapeText ?? '🚁 ĐOÀN CỨU HỘ: Đài vừa nhận tin đoàn cứu hộ sẽ đón người sống sót bằng trực thăng ở Sân ga Hà Nội — nghe kỹ bản tin tới để biết lịch bay và hành trang cần chuẩn bị.';
    case 'siege':
      return `🧟 CẢNH BÁO CÔNG THÀNH: Đài vừa nhận tin — một bầy zombie LỚN sẽ kéo về khu vực của bạn vào ĐÊM MAI, từ 22:00 tới 05:00 sáng! Chúng sẽ đập cửa nhà bạn đang trú — gia cố cửa bằng ván ngay, chuẩn bị vũ khí và đừng ra ngoài sau 22:00!`;
    case 'storm':
      return `🌪️ CẢNH BÁO SIÊU BÃO: Đài dự báo NGÀY MAI sẽ có SIÊU BÃO BẮC BỘ đổ bộ Hà Nội — mưa xối xả cả ngày, gió mạnh át hết tiếng động (zombie nghe kém đi một nửa) nhưng tầm nhìn của bạn cũng giảm. Sấm sét có thể đánh gần — tránh đứng ngoài trời trống trải, và tranh thủ hứng nước mưa (thùng mưa hứng nhanh gấp đôi trong bão)!`;
    case 'supplydrop': {
      const area = ctx.supplyDropArea ?? 'khu vực của bạn';
      return `📦 TIẾP TẾ TRỰC THĂNG: Đài vừa nhận tin — trực thăng cứu hộ sẽ bay qua và THẢ 1 THÙNG TIẾP TẾ ở ${area} vào NGÀY MAI lúc 14:00! Trong thùng có đạn, thuốc, đồ hộp và pin — tới lấy nhanh khi nó vừa rơi, vì tiếng trực thăng và thùng rơi sẽ kéo zombie tới đó!`;
    }
    case 'heli':
      return `🚁 CẢNH BÁO TRỰC THĂNG: Đài vừa nhận tin — trực thăng cứu hộ sẽ bay qua khu vực Hà Nội vào NGÀY MAI lúc 14:00. Tiếng động cơ rất lớn, sẽ kéo zombie từ xa về phía bạn. Hãy tìm chỗ ẩn nấp kín đáo trước 14:00!`;
    case 'power':
      return `⚡ CẢNH BÁO LƯỚI ĐIỆN: Đài thông báo lưới điện và nước sạch toàn thành phố sẽ BỊ CẮT vào ngày ${RADIO3D.powerCutDay}. Hãy tích trữ nước uống ngay và chuẩn bị máy phát điện nếu có!`;
    case 'weather': {
      // loop7-seasonal: mọi bản tin thời tiết đều gắn câu nhắc mùa/Tết.
      const suffix = seasonalWeatherSuffix(day);
      if (ctx.raining) {
        return `🌦️ DỰ BÁO THỜI TIẾT (ngày ${day} ${hour}h): Trời đang mưa ở Hà Nội — mưa làm zombie chậm lại đôi chút nhưng tầm nhìn của bạn cũng kém đi. ${ctx.rainTomorrow ? 'Ngày mai trời vẫn có mưa.' : 'Ngày mai trời sẽ tạnh.'}${suffix}`;
      }
      if (ctx.rainToday && hour < 6) {
        return `🌦️ DỰ BÁO THỜI TIẾT (ngày ${day} ${hour}h): Đài dự báo sáng nay sẽ có mưa ở Hà Nội. Hãy tranh thủ làm việc ngoài trời trước khi mưa tới.${suffix}`;
      }
      if (ctx.rainTomorrow) {
        return `🌦️ DỰ BÁO THỜI TIẾT (ngày ${day} ${hour}h): Hôm nay trời quang, nhưng đài dự báo NGÀY MAI sẽ có mưa. Chuẩn bị chỗ trú và đồ khô từ bây giờ.${suffix}`;
      }
      return `🌦️ DỰ BÁO THỜI TIẾT (ngày ${day} ${hour}h): Trời quang, không mưa trong 12 giờ tới. Thời tiết thuận lợi để ra ngoài tìm đồ.${suffix}`;
    }
    case 'forecast': {
      // Bản tin dự báo 24 giờ tới — chỉ phát ở slot 06:00/18:00.
      // Dữ liệu do main3d tính qua host (ctx.forecast); mock cũ
      // không có thì fallback dự báo chỉ-mưa (không bão/công thành).
      const f = ctx.forecast ?? buildForecast(day, false, false, false);
      const suffix = seasonalWeatherSuffix(day);
      const todayRain = f.rainToday ? 'có mưa' : 'khô ráo';
      const tomorrowRain = f.rainTomorrow ? 'có mưa' : 'không mưa';
      let text = `🌤️ DỰ BÁO THỜI TIẾT 24 GIỜ TỚI (ngày ${day} ${hour}h): Hôm nay cảm giác ${f.tempTodayC}°C (${tempBandForC(f.tempTodayC)}), trời ${todayRain}; ngày mai ${f.tempTomorrowC}°C (${tempBandForC(f.tempTomorrowC)}), ${tomorrowRain}.`;
      if (f.stormToday) text += ' Hôm nay đang có SIÊU BÃO BẮC BỘ — mưa xối xả cả ngày, gió át hết tiếng động, sấm sét có thể đánh gần. Tránh đứng ngoài trời trống!';
      if (f.stormTomorrow) text += ' ⚠️ NGÀY MAI CÓ SIÊU BÃO BẮC BỘ — mưa xối xả cả ngày, thùng mưa hứng nhanh gấp đôi, zombie nghe kém đi một nửa nhưng tầm nhìn của bạn cũng giảm.';
      if (f.siegeTonight) text += ' 🧟 ĐÊM NAY (22:00–05:00) CÓ CÔNG THÀNH — bầy zombie lớn sẽ kéo về nhà bạn, gia cố cửa bằng ván ngay!';
      if (f.humid) text += ' Trời đang mùa nồm ẩm — đồ ăn nhanh ôi, coi chừng cảm cúm.';
      // Đợt 4 — chợ phiên: câu nhắc chợ cuối tuần (null khi không có).
      if (ctx.marketLine) text += ' ' + ctx.marketLine;
      text += ' Đài lưu ý: dự báo có thể sai lệch nhẹ, nhất là chuyện mưa nắng; riêng bão và công thành thì đài báo chắc chắn.';
      return text + suffix;
    }
    case 'herd': {
      if (ctx.herd) {
        return `🧟 TIN BẦY ZOMBIE: Một bầy zombie lớn đang di cư về hướng ${ctx.herd.dir}, hiện cách bạn khoảng ${ctx.herd.dist}m. Tránh xa hướng đó — bầy di chuyển chậm (0,5 m/s) nhưng rất đông.`;
      }
      if (ctx.zombiesNear100 > 15) {
        return `🧟 TIN BẦY ZOMBIE: Mật độ zombie quanh bạn đang RẤT CAO (${ctx.zombiesNear100} con trong 100m). Đài khuyên không nên gây tiếng động lớn lúc này.`;
      }
      if (ctx.zombiesNear100 > 5) {
        return `🧟 TIN BẦY ZOMBIE: Quanh bạn có khoảng ${ctx.zombiesNear100} zombie trong 100m — mật độ trung bình, vẫn đi lại được nếu cẩn thận.`;
      }
      return `🧟 TIN BẦY ZOMBIE: Khu vực quanh bạn hiện khá vắng zombie — thời điểm tốt để di chuyển, nhưng đừng chủ quan, bầy có thể kéo tới bất cứ lúc nào.`;
    }
    case 'rumor': {
      const rumor = SAFE_ZONE_RUMORS[((day % SAFE_ZONE_RUMORS.length) + SAFE_ZONE_RUMORS.length) % SAFE_ZONE_RUMORS.length];
      return `📻 TIN ĐỒN: Có người gọi về đài nói có ${rumor}. Đài CHƯA XÁC THỰC được tin này — đừng vội vàng lên đường khi chưa chuẩn bị kỹ.`;
    }
    case 'survivor':
      // Đài người sống sót (survivor3d.ts) tự soạn bản tin của nó
      // rồi đẩy thẳng vào log — không đi qua switch này (tránh vòng
      // import survivor3d -> radio3d). Case này chỉ để switch đủ
      // exhaustive theo union BroadcastKind, không bao giờ chạy thật.
      return `📻 ĐÀI NGƯỜI SỐNG SÓT: Nhóm Cầu Giấy vừa phát tin — mở nhật ký đài để đọc lại bản tin.`;
  }
}

/** Chọn loại tin ưu tiên cho slot phát sóng này: cảnh báo thả hàng
 *  (1 lần/ngày, khi ngày mai có trực thăng thả hàng — tin này đã bao
 *  gồm cả cảnh báo trực thăng) > cảnh báo trực thăng (1 lần/ngày,
 *  khi ngày mai có trực thăng) > cảnh báo công thành (loop7-siege:
 *  1 lần/ngày, khi ngày mai có đêm công thành) > cảnh báo siêu bão
 *  (loop7-siege: 1 lần/ngày, khi ngày mai có bão) > cảnh báo cắt điện
 *  (1 lần, ngày 12–13) > tin nhiệm vụ cứu trợ (loop6-radioquest:
 *  nhiệm vụ mới / vừa quá hạn, chỉ 1 lần cho tới khi phát xong) >
 *  bản tin dự báo thời tiết (slot 06:00/18:00 — sau tin khẩn vì tin
 *  khẩn chỉ 1 lần/ngày, dự báo thì ngày nào cũng có) > xoay thời
 *  tiết / bầy / tin đồn. Tin chiến dịch thoát (loop9-escape) đứng
 *  SAU tin nhiệm vụ cứu trợ (cùng họ tin theo yêu cầu) và trước
 *  bản tin dự báo — chỉ phát 1 lần cho tới khi phát xong. */
export function pickBroadcastKind(s: RadioState3D, day: number, slot: number, questPending = false, extra?: { siegeTomorrow?: boolean; stormTomorrow?: boolean; escapePending?: boolean }): BroadcastKind {
  if (supplyDropWillHappen(day + 1) && s.heliWarnedDay !== day) return 'supplydrop';
  if (heliWillFly(day + 1) && s.heliWarnedDay !== day) return 'heli';
  if (extra?.siegeTomorrow && s.siegeWarnedDay !== day) return 'siege';
  if (extra?.stormTomorrow && s.stormWarnedDay !== day) return 'storm';
  if ((day === 12 || day === 13) && !s.powerWarned) return 'power';
  if (questPending) return 'quest';
  if (extra?.escapePending) return 'escape';
  if (isForecastSlot(slot)) return 'forecast';
  const rot: BroadcastKind[] = ['weather', 'herd', 'rumor'];
  return rot[((slot % rot.length) + rot.length) % rot.length];
}

/** Tick radio theo phút game đã trôi qua. Gọi 1 lần mỗi giờ game
 *  (main3d gọi trong block đổi giờ) với `listenedMin` = số phút
 *  game đã nghe kể từ lần gọi trước. Chỉ phát khi radio bật + có
 *  radio + còn pin; hết pin thì im và tự tắt. */
export function tickRadio(
  s: RadioState3D,
  nowAbsMin: number,
  listenedMin: number,
  ctx: RadioCtx,
): RadioTickResult {
  const res: RadioTickResult = { broadcasts: [], batteriesUsed: 0, wentSilent: false };
  if (!s.listening || !ctx.hasRadio) return res;
  // Không còn pin trong túi: radio im ngay, tự tắt.
  if (ctx.batteryCount <= 0) {
    s.listening = false;
    s.listenedMin = 0;
    res.wentSilent = true;
    return res;
  }

  // Hao pin: mỗi 720 phút nghe tốn 1 pin trong túi.
  if (listenedMin > 0) {
    s.listenedMin += listenedMin;
    let avail = ctx.batteryCount;
    while (s.listenedMin >= RADIO3D.batteryMinutes && avail > 0) {
      s.listenedMin -= RADIO3D.batteryMinutes;
      avail--;
      res.batteriesUsed++;
    }
    if (avail <= 0) {
      // Vừa tốn viên pin cuối cùng: không còn pin nuôi radio ->
      // im bặt, tự tắt; số phút nghe "chùa" không pin được xóa để
      // pin mới vào không bị trừ oan.
      s.listenedMin = 0;
      s.listening = false;
      res.wentSilent = true;
      return res;
    }
  }

  // Lịch phát sóng: 1 bản tin mỗi slot 6 giờ game.
  const slot = Math.floor(nowAbsMin / RADIO3D.broadcastEveryMin);
  if (s.lastSlot < 0) {
    // Lần bật đầu tiên: chốt slot hiện tại, không phát bù tin cũ.
    s.lastSlot = slot;
    return res;
  }
  if (slot === s.lastSlot) return res;
  // Nhảy giờ (debug) có thể qua nhiều slot: phát tối đa 2 tin bù.
  const missed = Math.min(slot - s.lastSlot, 2);
  // loop6-radioquest: tin nhiệm vụ chỉ phát 1 lần trong 1 lần tick
  // (không phát trùng 2 slot bù liên tiếp).
  let questPending = ctx.questPending ?? false;
  // loop9-escape: tin chiến dịch cũng chỉ phát 1 lần trong 1 lần
  // tick (cùng lý do — nhảy giờ debug qua 2 slot không được phát
  // trùng tin đón / tin nhắc chuyến bay).
  let escapePending = ctx.escapePending ?? false;
  for (let i = 0; i < missed; i++) {
    const kind = pickBroadcastKind(s, ctx.day, s.lastSlot + 1 + i, questPending, { siegeTomorrow: ctx.siegeTomorrow, stormTomorrow: ctx.stormTomorrow, escapePending });
    if (kind === 'quest') questPending = false;
    if (kind === 'escape') escapePending = false;
    if (kind === 'heli' || kind === 'supplydrop') s.heliWarnedDay = ctx.day;
    if (kind === 'siege') s.siegeWarnedDay = ctx.day;
    if (kind === 'storm') s.stormWarnedDay = ctx.day;
    if (kind === 'power') s.powerWarned = true;
    const text = buildBroadcastText(kind, ctx, ctx.day, ctx.hour);
    const entry: RadioLogEntry = { day: ctx.day, hour: ctx.hour, kind, text };
    s.log.push(entry);
    if (s.log.length > RADIO3D.maxLog) s.log.splice(0, s.log.length - RADIO3D.maxLog);
    res.broadcasts.push({ kind, text });
  }
  s.lastSlot = slot;
  return res;
}

// --- Police-radio [E] entry (S6c1) -------------------------------------------
// S6c1: entry 'police-radio' sống ở đây, đăng ký ở boot trong
// main3d.ts (registerPoliceRadioInteracts) — thay cho entry inline
// trong registerAllInteracts() + tryPoliceRadioInteract() cũ ở
// main3d.ts. Logic giữ nguyên: đồn công an gần nhất còn radio
// chưa lấy trong 4.5m thì [E] lấy Radio cầm tay + 2 Pin AA. Mọi
// thứ main3d sở hữu (điểm radio đồn, cờ đã lấy, túi đồ) đi qua
// PoliceRadioInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Điểm radio cố định trên bàn đồn công an gần nhất (main3d tính
 *  lại mỗi lần loadZone từ map.pois kind 'police'); null khi quận
 *  không có đồn công an nào. */
export interface PoliceRadioSpot {
  x: number;
  z: number;
  name: string;
}

/** Những gì logic lấy radio đồn cần từ thế giới game — main3d
 *  bind 1 lần ở boot (policeRadioHost) và gắn vào InteractCtx;
 *  check node dùng mock host để chạy tryPoliceRadioInteract3D mà
 *  không cần browser. */
export interface PoliceRadioInteractHost {
  /** Điểm radio cố định của quận hiện tại (null khi không có đồn). */
  spot(): PoliceRadioSpot | null;
  /** Đã lấy radio ở đồn này chưa (radio.policeTaken). */
  policeTaken(): boolean;
  setPoliceTaken(): void;
  addItem(id: string, qty: number): void;
  chime(): void;
  toast(msg: string): void;
  /** Đồng bộ HUD + lưu game sau khi lấy radio. */
  persist(): void;
}

/** Hành động [E] của radio đồn công an — dùng chung cho entry
 *  registry và autotest (đường chạy thật). Trả true khi lấy radio;
 *  false khi không có radio chưa lấy ở đây. */
export function tryPoliceRadioInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.policeRadio;
  if (!host) return false;
  const spot = host.spot();
  if (!spot || host.policeTaken()) return false;
  if (Math.hypot(spot.x - ctx.px, spot.z - ctx.pz) >= 4.5) return false;
  host.setPoliceTaken();
  host.addItem('radio', 1);
  host.addItem('battery', 2);
  host.chime();
  host.toast('📻 Nhặt được Radio cầm tay + 2 Pin AA! Mở túi [I], dùng radio để bật nghe đài Knox.');
  host.persist();
  return true;
}

/** Đăng ký entry 'police-radio' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 25, radius 4.5, group 'shelter'
 *  — giữ nguyên thứ tự thật (sau hầm 20, trước cổng 30). */
export function registerPoliceRadioInteracts(): void {
  registerInteract({
    id: 'police-radio', priority: 25, group: 'shelter', radius: 4.5,
    find: (ctx) => {
      const host = ctx.policeRadio;
      if (!host) return null;
      const spot = host.spot();
      if (!spot || host.policeTaken()) return null;
      const d = Math.hypot(spot.x - ctx.px, spot.z - ctx.pz);
      return d < 4.5 ? { id: 'police-radio', dist: d, data: spot } : null;
    },
    prompt: (_t, ctx) => {
      const spot = ctx.policeRadio?.spot();
      return spot ? `📻 [E] Lấy Radio cầm tay (trên bàn ${spot.name})` : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryPoliceRadioInteract3D(ctx); },
  });
}

// --- Hourly (S7): radio — block 7 của runHourlyTick ---------------------
// Phát sóng mỗi 6 giờ game khi radio bật + còn pin; nhóm zombie
// lảng vảng sau trực thăng cũng kéo nhẹ mỗi giờ. Nhiệm vụ theo
// lịch ngày (quá hạn / mới phát) + tin chiến dịch thoát được đài
// báo ở slot tới. Tin vừa phát xong thì đánh dấu đã báo (không
// phát lại) + lưu ngay. Nghe được BẤT KỲ bản tin nào trong lúc
// đang ở bước contact cũng là đã liên lạc được với đoàn cứu hộ.
// Quest đi qua HOST (không import radioquest3d.ts): radioquest3d
// import radio3d (hashDay) nên import ngược sẽ thành vòng import.
export interface RadioHourlyHost {
  radio(): RadioState3D;
  escape(): EscapeState3D;
  setEscape(s: EscapeState3D): void;
  alertZombies(x: number, z: number, r: number): void;
  herdTargets(): Array<{ x: number; z: number } | null>;
  zombiesNear100(): number;
  raining(): boolean;
  zoneName(): string;
  siegeTomorrow(): boolean;
  stormTomorrow(): boolean;
  /** Dự báo 24h cho ngày hiện tại (main3d tính qua buildForecast). */
  forecast(): Forecast3D;
  /** Đợt 4 — chợ phiên: câu nhắc chợ cho bản tin 'forecast'
   *  (main3d tính qua marketForecastLine; null khi không có chợ). */
  marketLine?(day: number, hour: number): string | null;
  /** Cộng XP kỹ năng (main3d.addXp) — nghe dự báo lần đầu/ngày. */
  addXp(key: SkillKey, amt: number): void;
  /** Quest (radioquest3d, qua host để tránh vòng import). */
  ensureQuest(): { justExpired: boolean; giverName: string; spotLabel: string };
  pendingQuestBroadcast(): { mode: 'announce' | 'expired'; text: string } | null;
  markQuestBroadcast(mode: 'announce' | 'expired'): void;
}

export function registerRadioHourly(): void {
  onHour((ctx) => {
    const h = ctx.radio; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (ctx.nowAbsMin < h.radio().heliLingerUntilAbsMin) h.alertZombies(ctx.px, ctx.pz, RADIO3D.heliPullRadius);
    // loop6-radioquest: nhiệm vụ theo lịch ngày — quá hạn thì
    // hết (toast 1 lần), nhiệm vụ mới phát thì đài báo ở slot
    // tới (tin 'quest', sau cảnh báo trực thăng/cắt điện).
    const qEnsured = h.ensureQuest();
    if (qEnsured.justExpired) {
      ctx.toast(`📻 Nhiệm vụ cứu trợ của ${qEnsured.giverName} ở ${qEnsured.spotLabel} đã quá hạn — đài sẽ báo chi tiết ở bản tin tới.`);
    }
    const questBc = h.pendingQuestBroadcast();
    const escapeBc = pendingEscapeBroadcast(h.escape(), day);
    const herds = h.herdTargets();
    const r = tickRadio(h.radio(), ctx.nowAbsMin, ctx.nowAbsMin - ctx.prevAbsMin, {
      hasRadio: ctx.countItem('radio') > 0,
      batteryCount: ctx.countItem('battery'),
      day, hour: curHr,
      raining: h.raining(),
      rainToday: rainWillFall(day),
      rainTomorrow: rainWillFall(day + 1),
      herd: nearestHerd(ctx.px, ctx.pz, herds),
      // S3: đếm zombie sống trong 100m qua index (chỉ chứa zombie sống, query lọc `<= 100`) — cùng số với reduce cũ.
      zombiesNear100: h.zombiesNear100(),
      // loop5-supplydrop: đài cảnh báo thả hàng theo tên quận.
      supplyDropArea: h.zoneName(),
      // loop6-radioquest: tin nhiệm vụ cứu trợ đang chờ phát.
      questPending: questBc !== null,
      questText: questBc?.text,
      // loop9-escape: tin chiến dịch thoát đang chờ phát.
      escapePending: escapeBc !== null,
      escapeText: escapeBc?.text,
      // loop7-siege: đài cảnh báo công thành / bão ngày mai.
      siegeTomorrow: h.siegeTomorrow(),
      stormTomorrow: h.stormTomorrow(),
      // Dự báo thời tiết 24h: main3d tính qua host (buildForecast).
      forecast: h.forecast(),
      // Đợt 4 — chợ phiên: câu nhắc chợ cuối tuần cho bản tin
      // 'forecast' (null khi không phải tối thứ Sáu / cuối tuần).
      marketLine: h.marketLine?.(day, curHr) ?? null,
    });
    for (let i = 0; i < r.batteriesUsed; i++) ctx.removeItem('battery', 1);
    if (r.wentSilent) ctx.toast('📻 Radio đã hết pin và tự tắt! Tìm Pin AA để nghe tiếp.');
    for (const b of r.broadcasts) ctx.toast(b.text);
    // loop6-radioquest: tin nhiệm vụ vừa phát xong thì đánh dấu
    // đã báo (không phát lại) + lưu ngay để load lại không báo nữa.
    if (questBc && r.broadcasts.some((b) => b.kind === 'quest')) {
      h.markQuestBroadcast(questBc.mode);
      ctx.save();
    }
    // loop9-escape: tin chiến dịch vừa phát xong thì đánh dấu
    // đã báo (không phát lại) + lưu ngay. Nghe được BẤT KỲ bản
    // tin nào trong lúc đang ở bước contact cũng là đã liên lạc
    // được với đoàn cứu hộ (radio bật + còn pin + qua 1 slot) —
    // bước contact chuyển sang prep.
    if (escapeBc && r.broadcasts.some((b) => b.kind === 'escape')) {
      h.setEscape(markEscapeBroadcast(h.escape(), escapeBc.mode, day));
      ctx.save();
    }
    if (h.escape().status === 'contact' && r.broadcasts.length > 0) {
      h.setEscape(advanceContact(h.escape(), true));
      ctx.toast('📻 Đã liên lạc được với đoàn cứu hộ qua đài Knox! Gom hành trang (4 Can xăng · 6 Đồ hộp · 3 Băng gạc · 2 Kháng sinh) rồi tới Sân ga Hà Nội bàn giao.');
      ctx.save();
    }
    // Dự báo thời tiết: nghe bản tin dự báo lần đầu trong ngày thì
    // +10 XP Sinh tồn (kiểu Zomboid: nghe đài/tivi học được kinh
    // nghiệm) — chỉ 1 lần/ngày, nghe lại lúc 18:00 không cộng nữa.
    if (r.broadcasts.some((b) => b.kind === 'forecast') && h.radio().forecastHeardDay !== day) {
      h.radio().forecastHeardDay = day;
      h.addXp('survival', RADIO3D.forecastXp);
      ctx.toast(`📻 Đã nghe dự báo thời tiết — +${RADIO3D.forecastXp} XP Sinh tồn.`);
      ctx.save();
    }
  }, { id: 'radio' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `radio` (trạng thái radio + nhật ký phát sóng) sống ở
// đây, đăng ký ở boot trong main3d.ts (registerRadioSave) — thay cho
// payload inline trong saveGame + khối restore trong loadZone. Save
// cũ thiếu thì load mặc định.
export interface RadioSaveHost {
  state(): RadioState3D;
  setState(s: RadioState3D): void;
}
export function registerRadioSave(): void {
  registerSaveFragment({
    id: 'radio', keys: ['radio'], phase: 'main',
    save: (ctx: SaveCtx) => ({ radio: serializeRadio(ctx.radio!.state()) }),
    restore: (data, ctx) => { ctx.radio!.setState(deserializeRadio(data.radio)); },
  });
}
