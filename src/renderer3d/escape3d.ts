// Đợt 9 loop9-escape — CHIẾN DỊCH THOÁT KHỎI HÀ NỘI (3D).
// "CHUYẾN BAY CUỐI CÙNG": đoàn cứu hộ đón người sống sót bằng trực
// thăng ở Sân ga Hà Nội — có win condition thật (màn hình chiến
// thắng + thống kê), chơi được từ đầu tới cuối, thất bại được.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_escape3d.mjs — cùng mẫu radioquest3d.ts.
//
// Thiết kế (audit trước khi viết — xem báo cáo đợt 9):
// - KHÔNG trùng hệ đã có: không phải nhiệm vụ radio thường (1 món,
//   hạn 2–3 ngày, thưởng đồ), không dùng lại trực thăng thả hàng
//   (lịch hash 35%/ngày) hay hầm trú. Chiến dịch là hệ riêng, chỉ
//   DÙNG CHUNG: radio (nghe đài để liên lạc), trực thăng (hình ảnh
//   + tiếng ồn lúc đón — không đổi lịch thả hàng), điểm hẹn Ga Hà
//   Nội (cùng anchor với thương nhân, spotIdx 2).
// - Giai đoạn: idle (chưa tới ngày 5) -> contact (ngày 5, đài báo:
//   phải BẬT radio nghe qua 1 slot phát sóng 6 giờ mới liên lạc
//   được) -> prep (gom đủ hành trang trong túi) -> ready (đủ đồ,
//   tới điểm hẹn) -> wait (đã bàn giao đồ ở điểm hẹn, chờ chuyến
//   bay) -> won (lên trực thăng trong khung giờ bay).
// - Hành trang (toàn đồ loot/chế được thường ngày, không xin đồ
//   hiếm): 4 Can xăng + 6 Đồ hộp + 3 Băng gạc + 2 Kháng sinh.
//   4 xăng ≈ 1 can cho máy phát chạy 25 giờ — đoàn cứu hộ cần xăng
//   tiếp liệu cho trực thăng; đồ hộp/thuốc là phần của người sống
//   sót mang theo cho đoàn.
// - Lịch bay XÁC ĐỊNH, không random: chuyến đầu ngày 8, sau đó cứ
//   3 ngày 1 chuyến (8, 11, 14, 17, 20...) lúc 14:00 — cùng giờ
//   trực thăng thường bay nên người chơi đã quen nhịp 14:00. Khung
//   lên máy bay 14:00–15:00. Lỡ chuyến (không có mặt / không lên
//   kịp trước 15:00) thì chờ chuyến sau 3 ngày — đồ đã bàn giao
//   KHÔNG phải gom lại.
// - Đợt zombie cuối: 14:00 ngày bay, bầy tràn tới điểm hẹn (10 +
//   2×stage xói mòn, trần 30 — stage 0 tới ngày 30 nên chuyến đầu
//   ngày 8 chỉ 10 con, càng về sau càng đông). Chết trong lúc chờ
//   = thua như thường (game over). Lên trực thăng [E] trong khung
//   giờ = THẮNG.
// - Độ khó / nhịp: kích hoạt ngày 5 (2 ngày đầu ổn định + 2 ngày
//   nghe đài/loot radio), chuyến đầu ngày 8 — người chơi nhanh tay
//   vẫn cần ~3 ngày gom đồ (xăng là món hiếm nhất: loot/hút từ xe),
//   người chơi chậm thì chuyến sau cứ 3 ngày lại có. Không quá dễ
//   (không xong trong 2–3 ngày), không quá khó (không có deadline
//   tuyệt đối — chỉ lỡ từng chuyến).
// - Tiến độ lưu save field `escape` (optional — save cũ không có
//   thì idle, không bump version, mẫu radioQuest); chơi mới reset
//   về idle (startNewCharacterRun).
// - Điểm hẹn: Sân ga Hà Nội — TRADER_SPOTS[2], anchor thật trong
//   map (nhà 'Ga Hà Nội', điểm đường gần nhất với tâm nhà — cùng
//   resolveTraderAnchor với thương nhân / nhiệm vụ radio). LƯU Ý
//   đợt 9: anchor thương nhân đang bị điều tra (probe riêng 08:53
//   thấy traderAnchor null ngày 1 ở Ga Hà Nội) — resolveEscapeAnchor
//   trả null thì main3d hiện HUD "điểm hẹn chưa xác định" và [E]
//   không hiện, không crash; khi fix trader xong thì điểm hẹn tự
//   có lại vì dùng chung hàm.

import { erosionStageForDay3D } from './forage3d';
import { TRADER_SPOTS, resolveTraderAnchor, type TraderAnchor, type TraderAnchorInput } from './trader3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';
import { RADIO3D } from './radio3d';

/** Hằng số chiến dịch thoát. */
export const ESCAPE3D = {
  /** Ngày đài Knox báo tin đoàn cứu hộ (kích hoạt chiến dịch). */
  activateDay: 5,
  /** Chuyến bay đầu tiên (ngày 8 — 3 ngày sau khi kích hoạt để gom đồ). */
  firstFlightDay: 8,
  /** Cứ 3 ngày 1 chuyến bay (8, 11, 14, 17, 20...). */
  flightEveryDays: 3,
  /** Trực thăng đón lúc 14:00 — cùng giờ trực thăng thường bay. */
  flightHour: 14,
  /** Khung lên máy bay: 14:00–15:00 (60 phút game ≈ 15 giây thật). */
  boardWindowMin: 60,
  /** Điểm hẹn là TRADER_SPOTS[2] — Ga Hà Nội. */
  rendezvousSpotIdx: 2,
  /** Tầm bấm [E] ở điểm hẹn — như thương nhân / nhiệm vụ radio. */
  reach: 4.5,
  /** Bầy cuối: 10 con + 2 mỗi stage xói mòn, trần 30. */
  hordeBase: 10,
  hordePerErosionStage: 2,
  hordeMax: 30,
  /** Bán kính tiếng kéo bầy cuối về phía người chơi lúc 14:00. */
  hordeAlertRadius: 200,
} as const;

/** Hành trang phải mang tới điểm hẹn — toàn đồ loot được thường
 *  ngày (không súng, không huyết thanh, không máy phát). */
export const ESCAPE_CHECKLIST: { id: string; qty: number; name: string }[] = [
  { id: 'fuel', qty: 4, name: 'Can xăng' },
  { id: 'canned_food', qty: 6, name: 'Đồ hộp' },
  { id: 'bandage', qty: 3, name: 'Băng gạc' },
  { id: 'antibiotic', qty: 2, name: 'Kháng sinh' },
];

/** Nhãn điểm hẹn hiển thị cho người chơi. */
export const ESCAPE_SPOT_LABEL = 'Sân ga Hà Nội — điểm hẹn trực thăng';

/** Tên giai đoạn hiển thị trên HUD / nhật ký. */
export const ESCAPE_STAGE_NAME: Record<string, string> = {
  idle: 'Chưa bắt đầu',
  contact: 'Liên lạc với đoàn cứu hộ',
  prep: 'Chuẩn bị hành trang',
  ready: 'Đủ hành trang — tới điểm hẹn',
  wait: 'Đã bàn giao — chờ chuyến bay',
  won: 'ĐÃ THOÁT KHỎI HÀ NỘI',
};

export type EscapeStatus = 'idle' | 'contact' | 'prep' | 'ready' | 'wait' | 'won';

/** Trạng thái chiến dịch — lưu save ở field `escape`. */
export interface EscapeState3D {
  status: EscapeStatus;
  /** Ngày kích hoạt (ngày 5) — 0 = chưa kích hoạt. */
  activatedDay: number;
  /** Ngày đã phát tin "đoàn cứu hộ" trên đài (-1 = chưa phát). */
  announcedDay: number;
  /** Ngày đã phát tin nhắc "ngày mai có chuyến bay" (-1 = chưa). */
  flightRemindedDay: number;
  /** Ngày đã bàn giao hành trang ở điểm hẹn (0 = chưa bàn giao). */
  handedDay: number;
  /** Số chuyến bay đã lỡ (chờ chuyến sau). */
  missedCount: number;
  /** Ngày lỡ chuyến gần nhất (0 = chưa lỡ chuyến nào). */
  lastMissedDay: number;
  /** Ngày đã spawn bầy cuối (-1 = chưa spawn chuyến này — chặn
   *  spawn 2 lần khi nhảy giờ debug gọi runHourlyTick dồn). */
  hordeSpawnedDay: number;
  /** Ngày thắng (0 = chưa thắng). */
  wonDay: number;
}

export function freshEscape3d(): EscapeState3D {
  return {
    status: 'idle',
    activatedDay: 0,
    announcedDay: -1,
    flightRemindedDay: -1,
    handedDay: 0,
    missedCount: 0,
    lastMissedDay: 0,
    hordeSpawnedDay: -1,
    wonDay: 0,
  };
}

/** Ngày `day` có chuyến bay đón không (ngày 8, rồi cứ 3 ngày). */
export function isFlightDay(day: number): boolean {
  return day >= ESCAPE3D.firstFlightDay
    && (day - ESCAPE3D.firstFlightDay) % ESCAPE3D.flightEveryDays === 0;
}

/** Chuyến bay tiếp theo từ (ngày, giờ) hiện tại: hôm nay nếu hôm
 *  nay là ngày bay mà khung 14:00–15:00 chưa qua, không thì chuyến
 *  sau. Dùng cho HUD + tin nhắc của đài. */
export function nextFlightDay(day: number, hour: number): number {
  if (isFlightDay(day) && hour < ESCAPE3D.flightHour + ESCAPE3D.boardWindowMin / 60) return day;
  let d = Math.max(day + 1, ESCAPE3D.firstFlightDay);
  while (!isFlightDay(d)) d++;
  return d;
}

/** Quân số bầy cuối ngày `day`: 10 + 2×stage xói mòn, trần 30
 *  (stage 0 tới ngày 30 nên chuyến đầu ngày 8 chỉ 10 con; ngày
 *  31+ là 12, ngày 61+ là 14... — khó dần theo ngày như siege). */
export function escapeHordeSize(day: number): number {
  return Math.min(
    ESCAPE3D.hordeMax,
    ESCAPE3D.hordeBase + ESCAPE3D.hordePerErosionStage * erosionStageForDay3D(day),
  );
}

export interface ChecklistLine {
  id: string;
  name: string;
  need: number;
  have: number;
  ok: boolean;
}

/** Tiến độ gom hành trang theo túi hiện tại. */
export function checklistStatus(invCount: (id: string) => number): ChecklistLine[] {
  return ESCAPE_CHECKLIST.map((c) => {
    const have = Math.max(0, invCount(c.id));
    return { id: c.id, name: c.name, need: c.qty, have, ok: have >= c.qty };
  });
}

/** Đủ hành trang chưa (cả 4 món đủ số lượng cùng lúc trong túi). */
export function checklistComplete(invCount: (id: string) => number): boolean {
  return checklistStatus(invCount).every((l) => l.ok);
}

/** Kết quả đảm bảo chiến dịch đúng ngày: state mới + cờ "vừa kích
 *  hoạt" (main3d toast 1 lần khi cờ này bật). Lười (lazy) nên nhảy
 *  ngày bằng debug / ngủ đều đúng. */
export function ensureEscapeForDay(s: EscapeState3D, day: number): { state: EscapeState3D; justActivated: boolean } {
  if (s.status === 'won') return { state: s, justActivated: false };
  if (s.status === 'idle' && day >= ESCAPE3D.activateDay) {
    return { state: { ...s, status: 'contact', activatedDay: day }, justActivated: true };
  }
  return { state: s, justActivated: false };
}

/** Liên lạc được: đang ở bước contact + vừa nghe được 1 bản tin
 *  trên đài (radio bật, còn pin, qua 1 slot phát sóng 6 giờ —
 *  main3d gọi khi tickRadio trả về ≥1 broadcast). Nghe đài là cơ
 *  chế thật, không phải nút bấm ma thuật. */
export function advanceContact(s: EscapeState3D, heardBroadcast: boolean): EscapeState3D {
  if (s.status !== 'contact' || !heardBroadcast) return s;
  return { ...s, status: 'prep' };
}

/** Gom đủ hành trang trong lúc prep -> ready (main3d gọi mỗi giờ
 *  game trong runHourlyTick; HUD đọc checklistStatus trực tiếp nên
 *  tiến độ luôn hiện đúng dù giai đoạn chỉ chuyển tối đa 1 giờ
 *  sau khi gom đủ món cuối). */
export function checkPrep(s: EscapeState3D, invCount: (id: string) => number): { state: EscapeState3D; justReady: boolean } {
  if (s.status !== 'prep' || !checklistComplete(invCount)) return { state: s, justReady: false };
  return { state: { ...s, status: 'ready' }, justReady: true };
}

export interface EscapeCheck {
  ok: boolean;
  reason: string;
}

/** Kiểm tra bàn giao ở điểm hẹn: phải đang 'ready' + đủ hành
 *  trang trong túi lúc bàn giao (đồ có thể đã dùng/bán bớt từ lúc
 *  chuyển ready — kiểm lại tại chỗ, thiếu thì từ chối, không trừ). */
export function checkHandIn(
  s: EscapeState3D,
  invCount: (id: string) => number,
): EscapeCheck {
  if (s.status !== 'ready') return { ok: false, reason: 'Chưa đủ hành trang để bàn giao — gom đủ 4 Can xăng, 6 Đồ hộp, 3 Băng gạc, 2 Kháng sinh rồi quay lại.' };
  const lines = checklistStatus(invCount);
  const missing = lines.filter((l) => !l.ok);
  if (missing.length > 0) {
    return { ok: false, reason: `Còn thiếu: ${missing.map((l) => `${l.name} ${l.have}/${l.need}`).join(', ')} — tìm đủ rồi quay lại bàn giao.` };
  }
  return { ok: true, reason: '' };
}

/** Bàn giao xong: trừ đồ do main3d lo (removeItem từng món), hàm
 *  này chỉ đổi trạng thái sang chờ chuyến bay. */
export function completeHandIn(s: EscapeState3D, day: number): EscapeState3D {
  if (s.status !== 'ready') return s;
  return { ...s, status: 'wait', handedDay: day };
}

/** Kiểm tra lên trực thăng: phải đang 'wait' + hôm nay là ngày bay
 *  + trong khung 14:00–15:00 + đứng trong tầm điểm hẹn. */
export function checkBoarding(
  s: EscapeState3D,
  day: number,
  hour: number,
  distM: number,
): EscapeCheck {
  if (s.status !== 'wait') return { ok: false, reason: 'Chưa bàn giao hành trang ở điểm hẹn — gom đủ đồ rồi tới Sân ga Hà Nội bàn giao trước.' };
  if (!isFlightDay(day)) {
    return { ok: false, reason: `Hôm nay không có chuyến bay — chuyến sau ngày ${nextFlightDay(day, hour)} lúc 14:00 ở Sân ga Hà Nội.` };
  }
  if (hour < ESCAPE3D.flightHour) {
    return { ok: false, reason: `Trực thăng đón lúc 14:00 hôm nay — quay lại Sân ga Hà Nội trước 14:00, bầy zombie sẽ tràn tới lúc trực thăng tới.` };
  }
  if (hour >= ESCAPE3D.flightHour + ESCAPE3D.boardWindowMin / 60) {
    return { ok: false, reason: `Chuyến bay hôm nay đã cất cánh lúc 15:00 — bạn đã lỡ chuyến, chờ chuyến sau ngày ${nextFlightDay(day, hour)} lúc 14:00.` };
  }
  if (distM > ESCAPE3D.reach) return { ok: false, reason: 'Đứng sát điểm hẹn trực thăng ở Sân ga Hà Nội rồi bấm [E] để lên máy bay.' };
  return { ok: true, reason: '' };
}

/** Lên trực thăng = THẮNG. */
export function completeBoarding(s: EscapeState3D, day: number): EscapeState3D {
  if (s.status !== 'wait') return s;
  return { ...s, status: 'won', wonDay: day };
}

/** Lỡ chuyến: hết khung 15:00 ngày bay mà vẫn 'wait' — đếm 1 lần
 *  lỡ, trạng thái giữ 'wait' để chờ chuyến sau 3 ngày (đồ đã bàn
 *  giao không phải gom lại). */
export function markMissed(s: EscapeState3D, day: number): EscapeState3D {
  if (s.status !== 'wait' || s.lastMissedDay === day) return s;
  return { ...s, missedCount: s.missedCount + 1, lastMissedDay: day };
}

/** Tin đài cần phát lúc này (main3d đưa vào tickRadio qua ctx,
 *  cùng mẫu questPending/questText): tin kích hoạt (chưa phát) hoặc
 *  tin nhắc "ngày mai có chuyến bay" (đang chờ + ngày mai là ngày
 *  bay + chưa nhắc hôm nay). Null khi không có gì cần phát. */
export function pendingEscapeBroadcast(s: EscapeState3D, day: number): { mode: 'announce' | 'reminder'; text: string } | null {
  if (s.status === 'contact' && s.announcedDay < 0) {
    return { mode: 'announce', text: buildEscapeAnnounceText(s) };
  }
  if (s.status === 'wait' && isFlightDay(day + 1) && s.flightRemindedDay !== day) {
    return { mode: 'reminder', text: buildEscapeFlightReminderText(s, day + 1) };
  }
  return null;
}

/** Đánh dấu tin đài vừa phát xong (main3d gọi khi tickRadio trả về
 *  1 bản tin kind 'escape'). */
export function markEscapeBroadcast(s: EscapeState3D, mode: 'announce' | 'reminder', day: number): EscapeState3D {
  if (mode === 'announce') return { ...s, announcedDay: day };
  return { ...s, flightRemindedDay: day };
}

/** Tin đài báo đoàn cứu hộ — nói rõ điểm hẹn + lịch bay + hành
 *  trang cần chuẩn bị (không nói chính xác số zombie bầy cuối, chỉ
 *  cảnh báo "bầy sẽ tràn tới lúc trực thăng tới"). */
export function buildEscapeAnnounceText(_s: EscapeState3D): string {
  const list = ESCAPE_CHECKLIST.map((c) => `${c.qty} ${c.name}`).join(', ');
  return `🚁 ĐOÀN CỨU HỘ: Đài vừa nhận tin — đoàn cứu hộ sẽ đón người sống sót bằng TRỰC THĂNG ở ${ESCAPE_SPOT_LABEL}, chuyến đầu NGÀY ${ESCAPE3D.firstFlightDay} lúc 14:00, sau đó cứ 3 ngày 1 chuyến (ngày ${ESCAPE3D.firstFlightDay}, ${ESCAPE3D.firstFlightDay + 3}, ${ESCAPE3D.firstFlightDay + 6}...). Muốn lên máy bay, mang tới điểm hẹn bàn giao trước giờ bay: ${list}. LƯU Ý: tiếng trực thăng sẽ kéo cả bầy zombie tràn tới điểm hẹn lúc 14:00 — tới sớm, chuẩn bị vũ khí, và lên máy bay trước 15:00!`;
}

/** Tin đài nhắc chuyến bay ngày mai (đang chờ bay). */
export function buildEscapeFlightReminderText(_s: EscapeState3D, flightDay: number): string {
  return `🚁 NHẮC CHUYẾN BAY: Đoàn cứu hộ nhắc lại — NGÀY MAI (ngày ${flightDay}) lúc 14:00 trực thăng sẽ đón ở ${ESCAPE_SPOT_LABEL}. Bạn đã bàn giao hành trang, chỉ cần có mặt ở điểm hẹn trước 14:00 và lên máy bay trước 15:00. Bầy zombie sẽ tràn tới lúc trực thăng tới — mang theo vũ khí!`;
}

/** Vị trí điểm hẹn trên map thật — cùng anchor Ga Hà Nội với
 *  thương nhân (resolveTraderAnchor, spotIdx 2). Null khi map
 *  thiếu landmark (xem ghi chú đầu file về probe trader đợt 9). */
export type EscapeAnchor = TraderAnchor & { spotLabel: string };
export function resolveEscapeAnchor(map: TraderAnchorInput): EscapeAnchor | null {
  const a = resolveTraderAnchor(map, ESCAPE3D.rendezvousSpotIdx);
  if (!a) return null;
  return { ...a, spotLabel: ESCAPE_SPOT_LABEL };
}

/** Nhãn điểm hẹn — tên điểm + tên quận từ TRADER_SPOTS[2]. */
export function escapeSpotLabel(): string {
  const spec = TRADER_SPOTS[ESCAPE3D.rendezvousSpotIdx];
  if (!spec) return ESCAPE_SPOT_LABEL;
  const zoneName: Record<string, string> = {
    hoang_cau: 'Hoàng Cầu', pho_co: 'Phố Cổ', ga_hanoi: 'Ga Hà Nội', bach_mai: 'Bạch Mai',
  };
  return `${spec.label}, ${zoneName[spec.zone] ?? spec.zone}`;
}

/** Dòng HUD / nhật ký chiến dịch — main3d ghi vào panel #escape-panel.
 *  Trả mảng dòng text (dòng đầu là tiêu đề giai đoạn). */
export function escapeHudLines(
  s: EscapeState3D,
  day: number,
  hour: number,
  invCount: (id: string) => number,
  anchorOk: boolean,
): string[] {
  if (s.status === 'idle') {
    return [`🚁 Chiến dịch thoát: đài Knox sẽ báo tin đoàn cứu hộ vào ngày ${ESCAPE3D.activateDay} — chuẩn bị radio + pin từ bây giờ.`];
  }
  if (s.status === 'won') {
    return [`🏆 ĐÃ THOÁT KHỎI HÀ NỘI ngày ${s.wonDay}!`];
  }
  const lines: string[] = [`🚁 Thoát khỏi Hà Nội: ${ESCAPE_STAGE_NAME[s.status] ?? s.status}`];
  if (s.status === 'contact') {
    lines.push('Bật radio trong túi [I] và nghe đài qua 1 bản tin để liên lạc với đoàn cứu hộ.');
  }
  if (s.status === 'prep' || s.status === 'ready') {
    for (const l of checklistStatus(invCount)) {
      lines.push(`${l.ok ? '✅' : '▫️'} ${l.name}: ${l.have}/${l.need}`);
    }
    if (s.status === 'ready') lines.push(`Tới ${ESCAPE_SPOT_LABEL} bàn giao [E].`);
  }
  if (s.status === 'wait') {
    const next = nextFlightDay(day, hour);
    lines.push(`Chuyến bay ngày ${next} lúc 14:00 — có mặt trước 14:00, lên máy bay trước 15:00.`);
    if (s.missedCount > 0) lines.push(`Đã lỡ ${s.missedCount} chuyến — đồ bàn giao vẫn còn, không cần gom lại.`);
  }
  if (!anchorOk && (s.status === 'ready' || s.status === 'wait')) {
    lines.push('⚠️ Điểm hẹn chưa xác định trên bản đồ này — thử sang quận Ga Hà Nội.');
  }
  return lines;
}

export function serializeEscape(s: EscapeState3D): Record<string, unknown> {
  return {
    status: s.status,
    activatedDay: s.activatedDay,
    announcedDay: s.announcedDay,
    flightRemindedDay: s.flightRemindedDay,
    handedDay: s.handedDay,
    missedCount: s.missedCount,
    lastMissedDay: s.lastMissedDay,
    hordeSpawnedDay: s.hordeSpawnedDay,
    wonDay: s.wonDay,
  };
}

/** Save cũ không có `escape` (hoặc hỏng) thì về fresh — chưa kích
 *  hoạt, không bump version save (mẫu radioQuest). */
export function deserializeEscape(raw: unknown): EscapeState3D {
  const s = freshEscape3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (r.status === 'idle' || r.status === 'contact' || r.status === 'prep'
    || r.status === 'ready' || r.status === 'wait' || r.status === 'won') s.status = r.status;
  const num = (v: unknown, min: number): number | null =>
    (typeof v === 'number' && Number.isFinite(v) && Math.floor(v) >= min) ? Math.floor(v) : null;
  const ad = num(r.activatedDay, 0); if (ad !== null) s.activatedDay = ad;
  const an = num(r.announcedDay, -1); if (an !== null) s.announcedDay = an;
  const fr = num(r.flightRemindedDay, -1); if (fr !== null) s.flightRemindedDay = fr;
  const hd = num(r.handedDay, 0); if (hd !== null) s.handedDay = hd;
  const mc = num(r.missedCount, 0); if (mc !== null) s.missedCount = mc;
  const lm = num(r.lastMissedDay, 0); if (lm !== null) s.lastMissedDay = lm;
  const hs = num(r.hordeSpawnedDay, -1); if (hs !== null) s.hordeSpawnedDay = hs;
  const wd = num(r.wonDay, 0); if (wd !== null) s.wonDay = wd;
  // Trạng thái dở dang mà thiếu ngày kích hoạt (save hỏng) thì về idle.
  if (s.status !== 'idle' && s.status !== 'won' && s.activatedDay <= 0) return freshEscape3d();
  if (s.status === 'won' && s.wonDay <= 0) return freshEscape3d();
  return s;
}

// --- Escape [E] entry (S6c1) -------------------------------------------------
// S6c1: entry 'escape' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerEscapeInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryEscapeInteract() cũ ở main3d.ts.
// Logic giữ nguyên: đã bàn giao + trong khung 14:00–15:00 ngày bay
// thì [E] lên máy bay = THẮNG; đủ hành trang thì [E] bàn giao; còn
// lại chỉ báo trạng thái (không trừ gì). Mọi thứ main3d sở hữu
// (anchor điểm hẹn, state chiến dịch, lên máy bay / bàn giao) đi
// qua EscapeInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic điểm hẹn thoát cần từ thế giới game — main3d
 *  bind 1 lần ở boot (escapeHost) và gắn vào InteractCtx; check
 *  node dùng mock host để chạy tryEscapeInteract3D mà không cần
 *  browser. */
export interface EscapeInteractHost {
  /** Anchor điểm hẹn trực thăng (null khi đang ở quận khác). */
  anchor(): EscapeAnchor | null;
  /** State chiến dịch hiện tại (EscapeState3D ở main3d). */
  escape(): EscapeState3D;
  /** Lên trực thăng trong khung bay (boardEscapeHelicopter ở main3d). */
  board(): void;
  /** Bàn giao hành trang (handInEscapeAtSpot ở main3d). */
  handIn(): void;
}

/** Hành động [E] của điểm hẹn thoát — dùng chung cho entry
 *  registry và autotest (đường chạy thật). Trả true khi lên máy
 *  bay / bàn giao hành trang; false khi điểm hẹn không ở đây. */
export function tryEscapeInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.escape;
  if (!host) return false;
  const a = host.anchor();
  const s = host.escape();
  if (!a || (s.status !== 'ready' && s.status !== 'wait')) return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= ESCAPE3D.reach) return false;
  if (s.status === 'wait') host.board();
  else host.handIn();
  return true;
}

/** Đăng ký entry 'escape' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 6, radius ESCAPE3D.reach, group 'outdoor-spot' — NGAY
 *  SAU nhiệm vụ radio, giữ nguyên thứ tự thật. */
export function registerEscapeInteracts(): void {
  registerInteract({
    id: 'escape', priority: 6, group: 'outdoor-spot', radius: ESCAPE3D.reach,
    find: (ctx) => {
      const host = ctx.escape;
      if (!host) return null;
      const a = host.anchor();
      const s = host.escape();
      if (!a || (s.status !== 'ready' && s.status !== 'wait')) return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < ESCAPE3D.reach ? { id: 'escape', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.escape;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      const s = host.escape();
      if (s.status === 'wait') {
        return (isFlightDay(ctx.day) && Math.floor(ctx.gameMinutes / 60) >= ESCAPE3D.flightHour && Math.floor(ctx.gameMinutes / 60) < ESCAPE3D.flightHour + 1
          ? '🚁 [E] LÊN TRỰC THĂNG — THOÁT KHỎI HÀ NỘI!'
          : `🚁 Điểm hẹn trực thăng — chuyến sau ngày ${nextFlightDay(ctx.day, Math.floor(ctx.gameMinutes / 60))} lúc 14:00 (lên máy bay trước 15:00)`);
      }
      return `🚁 [E] Bàn giao hành trang cho đoàn cứu hộ (${checklistStatus((id) => ctx.countItem(id)).filter((l) => l.ok).length}/${ESCAPE_CHECKLIST.length} món đủ)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryEscapeInteract3D(ctx); },
  });
}

// --- Hourly (S7): chiến dịch thoát — block 5 của runHourlyTick --------
// Kích hoạt ngày 5 (đài báo), gom đủ hành trang -> ready (toast
// 1 lần); 14:00 ngày bay mà đang chờ ở điểm hẹn thì trực thăng
// đón tới + bầy cuối tràn tới; 15:00 cùng ngày mà vẫn chưa lên
// máy bay thì lỡ chuyến (chờ chuyến sau 3 ngày, đồ bàn giao không
// phải gom lại). Trực thăng đón DÙNG CHUNG hình ảnh + tiếng ồn với
// trực thăng thường nhưng KHÔNG đụng lịch thả hàng.
export interface EscapeHourlyHost {
  escape(): EscapeState3D;
  setEscape(s: EscapeState3D): void;
  spawnHorde(): number;
  triggerHeli(x: number, z: number, durationSec: number, noiseRadius: number): void;
  heliActive(): boolean;
}

export function registerEscapeHourly(): void {
  onHour((ctx) => {
    const h = ctx.escape; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    const escEnsured = ensureEscapeForDay(h.escape(), day);
    h.setEscape(escEnsured.state);
    if (escEnsured.justActivated) {
      ctx.toast('🚁 ĐÀI KNOX: Đoàn cứu hộ sẽ đón người sống sót bằng trực thăng ở Sân ga Hà Nội — bật radio trong túi [I] và nghe đài để liên lạc, chuẩn bị hành trang!');
    }
    const prep = checkPrep(h.escape(), (id) => ctx.countItem(id));
    h.setEscape(prep.state);
    if (prep.justReady) {
      ctx.toast('✅ Đủ hành trang thoát khỏi Hà Nội! Tới Sân ga Hà Nội bàn giao [E] — chuyến bay ngày ' + nextFlightDay(day, curHr) + ' lúc 14:00!');
      ctx.save();
    }
    if (curHr === ESCAPE3D.flightHour && isFlightDay(day) && h.escape().status === 'wait' && h.escape().hordeSpawnedDay !== day) {
      h.setEscape({ ...h.escape(), hordeSpawnedDay: day });
      if (!h.heliActive()) h.triggerHeli(ctx.px, ctx.pz, RADIO3D.heliDurationSec, RADIO3D.heliNoiseRadius);
      const n = h.spawnHorde();
      ctx.toast(n > 0
        ? `🚁 TRỰC THĂNG ĐÓN ĐANG TỚI SÂN GA HÀ NỘI! ${n} zombie đang tràn tới điểm hẹn — lên máy bay [E] trước 15:00!`
        : '🚁 TRỰC THĂNG ĐÓN ĐANG TỚI SÂN GA HÀ NỘI! Lên máy bay [E] trước 15:00!');
      ctx.save();
    }
    if (curHr === ESCAPE3D.flightHour + 1 && isFlightDay(day) && h.escape().status === 'wait') {
      const before = h.escape().missedCount;
      const next = markMissed(h.escape(), day);
      h.setEscape(next);
      if (next.missedCount !== before) {
        ctx.toast(`🚁 LỠ CHUYẾN BAY ngày ${day} — trực thăng đã cất cánh lúc 15:00. Chuyến sau ngày ${nextFlightDay(day, curHr)} lúc 14:00, đồ bàn giao vẫn còn, không cần gom lại.`);
        ctx.save();
      }
    }
  }, { id: 'escape' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `escape` (chiến dịch thoát khỏi Hà Nội) sống ở đây, đăng
// ký ở boot trong main3d.ts (registerEscapeSave) — thay cho payload
// inline trong saveGame + khối restore trong loadZone. Save cũ thiếu
// thì idle; ngày lệch thì ensureEscapeForDay kích hoạt / checkPrep
// lại ngay sau loadZone.
export interface EscapeSaveHost {
  state(): EscapeState3D;
  setState(s: EscapeState3D): void;
}
export function registerEscapeSave(): void {
  registerSaveFragment({
    id: 'escape', keys: ['escape'], phase: 'main',
    save: (ctx: SaveCtx) => ({ escape: serializeEscape(ctx.escape!.state()) }),
    restore: (data, ctx) => { ctx.escape!.setState(deserializeEscape(data.escape)); },
  });
}
