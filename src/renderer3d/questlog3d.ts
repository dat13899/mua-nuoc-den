// Nhật ký nhiệm vụ kiểu Project Zomboid (UI đợt 4) — gom mọi nhiệm
// vụ có deadline trong game vào 1 bảng: nhiệm vụ cứu trợ qua đài
// (radioquest3d), điểm hẹn đổi đồ người sống sót trong ngày
// (survivor3d), nhiệm vụ chợ phiên của Bà Hai (market3d) và chiến
// dịch thoát "Chuyến bay cuối cùng" (escape3d).
//
// Module THUẦN (không THREE/DOM): mọi quyết định hiển thị sống ở
// đây để check node kiểm được; main3d.ts chỉ render HTML theo nó.
// Không đổi logic nhiệm vụ nào — chỉ đọc state đã có. Riêng "nhiệm
// vụ NPC" trong brief không có hệ thống riêng trong game (NPC chỉ
// đổi đồ + tăng/giảm trust theo nhiệm vụ radio — barter3d): nhật ký
// không bịa thêm nhiệm vụ NPC, mà hiện điểm hẹn người sống sót
// (Nhóm Cầu Giấy) là mục hẹn có deadline trong ngày gần nhất.
//
// Deadline:
//   - Radio: hạn ngày D (cuối ngày D). Còn 0 ngày = "Hết hạn hôm
//     nay", còn 1 ngày thì cảnh báo vàng.
//   - Chợ: nhiệm vụ theo tuần — hạn cuối Chủ nhật của tuần chợ đó,
//     17:00 (giờ đóng cửa). Nhiệm vụ tuần hiển thị là tuần của cuối
//     tuần SẮP TỚI (kể cả khi hôm nay là thứ 2–thứ 6, vì nhiệm vụ
//     tuần cũ đã hết hạn theo tuần mới).
//   - Người sống sót: chỉ hôm nay (meetupDay === day), hết ngày là
//     hết hẹn.
//   - Thoát: chuyến bay tiếp theo lúc 14:00 (nextFlightDay).

import { gameDateForDay, weekdayVi } from './seasonal3d';
import { questGiverName, questSpotLabel, type RadioQuestState3D } from './radioquest3d';
import { ESCAPE3D, ESCAPE_SPOT_LABEL, checklistStatus, nextFlightDay, type EscapeState3D } from './escape3d';
import { MARKET3D, MARKET_SPOT, isMarketDay, isMarketOpen, rollMarketQuest, weekKeyForDay, type MarketState3D } from './market3d';
import { survivorContactName, survivorMeetupToday, type SurvivorState3D } from './survivor3d';

/** Loại nhiệm vụ trong nhật ký. */
export type QuestLogKind = 'radio' | 'survivor' | 'market' | 'escape';

/** Trạng thái hiển thị — màu theo mức như moodles/HUD đợt 1. */
export type QuestStatus = 'active' | 'soon' | 'overdue' | 'done' | 'waiting' | 'info';

export const QUEST_STATUS_LABEL: Record<QuestStatus, string> = {
  active: 'Đang làm',
  soon: 'Sắp hết hạn',
  overdue: 'Quá hạn',
  done: 'Đã xong',
  waiting: 'Chờ mở',
  info: 'Thông tin',
};

/** Class CSS cho trạng thái (ghép sau `quest-status `). */
export const QUEST_STATUS_CLASS: Record<QuestStatus, string> = {
  active: 'quest-active',
  soon: 'quest-soon',
  overdue: 'quest-overdue',
  done: 'quest-done',
  waiting: 'quest-waiting',
  info: 'quest-info',
};

export interface QuestLogEntry {
  kind: QuestLogKind;
  /** Tiêu đề mục (vd "Nhiệm vụ cứu trợ qua đài"). */
  title: string;
  /** Người giao / nguồn (vd "Bác Hòa", "Bà Hai Hàng Đào"). */
  giver: string;
  /** Địa điểm (vd "Chợ Đồng Xuân, Phố Cổ"). */
  place: string;
  /** Yêu cầu phải làm. */
  task: string;
  /** Tiến độ hiện tại (vd "Đã có 1/2 Băng gạc"; '' khi không có). */
  progress: string;
  /** Hạn (vd "Hạn ngày 12 (Chủ nhật, 11/1)"). */
  deadlineText: string;
  status: QuestStatus;
  /** Nhãn trạng thái + chi tiết còn lại (vd "Còn 2 ngày"). */
  statusText: string;
}

/** Lọc nhật ký theo trạng thái (UI đợt 13): 'all' = tất cả. */
export type QuestLogFilter = 'all' | QuestStatus;

/** Nhãn chip lọc — 'all' là "Tất cả", còn lại tái dùng đúng nhãn
 *  trạng thái đã có (QUEST_STATUS_LABEL). */
export const QUEST_FILTER_LABEL: Record<QuestLogFilter, string> = {
  all: 'Tất cả',
  active: 'Đang làm',
  soon: 'Sắp hết hạn',
  overdue: 'Quá hạn',
  done: 'Đã xong',
  waiting: 'Chờ mở',
  info: 'Thông tin',
};

/** Thứ tự chip lọc trong modal [J] (Tất cả trước, rồi 6 trạng thái). */
export const QUEST_FILTER_ORDER: QuestLogFilter[] = ['all', 'active', 'soon', 'overdue', 'done', 'waiting', 'info'];

/** Lọc entries theo trạng thái — 'all' trả nguyên danh sách (cùng
 *  tham chiếu, không copy); lọc khác trả mảng mới, giữ nguyên thứ
 *  tự build (radio → survivor → market → escape), không đổi gốc. */
export function filterQuestLogEntries(entries: QuestLogEntry[], filter: QuestLogFilter): QuestLogEntry[] {
  return filter === 'all' ? entries : entries.filter((e) => e.status === filter);
}

export interface QuestLogInput {
  day: number;
  hour: number;
  radio: RadioQuestState3D;
  survivor: SurvivorState3D;
  market: MarketState3D;
  escape: EscapeState3D;
  itemName: (id: string) => string;
  countItem: (id: string) => number;
}

/** "17/2" cho ngày game `day` (ngày 1 = 1/1/2026). */
export function questDateText(day: number): string {
  const gd = gameDateForDay(day);
  return `${gd.dayOfMonth}/${gd.month}`;
}

/** Ngày chợ (thứ Bảy/Chủ nhật) gần nhất từ `day` trở đi. */
export function nextMarketDay(day: number): number {
  let d = Math.max(1, Math.floor(day));
  while (!isMarketDay(d)) d++;
  return d;
}

/** Ngày Chủ nhật (17:00 đóng cửa) của cuối tuần chợ SẮP TỚI kể
 *  từ ngày `day` (kể cả khi hôm nay là thứ 2–thứ 6, vì nhiệm vụ
 *  tuần cũ đã hết hạn theo tuần mới): thứ Bảy tuần w là ngày
 *  3+7w, Chủ nhật là 4+7w. */
export function marketSundayForDay(day: number): number {
  return 4 + 7 * weekKeyForDay(nextMarketDay(day));
}

/** Hạn chợ hiển thị: "Hết hạn Chủ nhật ngày 11 (11/1), 17:00". */
export function marketDeadlineText(day: number): string {
  const sunday = marketSundayForDay(day);
  return `Hết hạn Chủ nhật ngày ${sunday} (${questDateText(sunday)}), 17:00`;
}

function offerText(offer: { id: string; qty: number }[], itemName: (id: string) => string): string {
  return offer.map((o) => `${o.qty}× ${itemName(o.id)}`).join(' + ');
}

/** Gom mọi nhiệm vụ đang có thành danh sách hiển thị — thứ tự:
 *  radio → người sống sót → chợ → thoát. Nhiệm vụ radio 'none'
 *  và điểm hẹn chưa rao thì bỏ qua (không có gì để làm). */
export function buildQuestLogEntries(input: QuestLogInput): QuestLogEntry[] {
  const { day, hour, radio, survivor, market, escape, itemName, countItem } = input;
  const entries: QuestLogEntry[] = [];

  // 1) Nhiệm vụ cứu trợ qua đài — tối đa 1 nhiệm vụ mở.
  // Hạn là cuối ngày deadlineDay: tới ngày deadlineDay+1 mà status
  // vẫn 'open' (hệ thống chỉ lật sang 'expired' khi qua ngày) thì
  // nhật ký vẫn phải báo quá hạn, không được hiện "Hết hạn hôm nay".
  if (radio.status === 'open' && radio.deadlineDay < day) {
    entries.push({
      kind: 'radio',
      title: 'Nhiệm vụ cứu trợ qua đài',
      giver: questGiverName(radio.spotIdx),
      place: questSpotLabel(radio.spotIdx),
      task: `Mang ${radio.qty}× ${itemName(radio.itemId)} tới ${questGiverName(radio.spotIdx)}`,
      progress: `Đã có ${Math.max(0, countItem(radio.itemId))}/${radio.qty} ${itemName(radio.itemId)}`,
      deadlineText: `Hạn ngày ${radio.deadlineDay} (${weekdayVi(radio.deadlineDay)}, ${questDateText(radio.deadlineDay)})`,
      status: 'overdue',
      statusText: 'Quá hạn — không còn nhận đồ nữa',
    });
  } else if (radio.status === 'open') {
    const daysLeft = radio.deadlineDay - day;
    const soon = daysLeft <= 1;
    entries.push({
      kind: 'radio',
      title: 'Nhiệm vụ cứu trợ qua đài',
      giver: questGiverName(radio.spotIdx),
      place: questSpotLabel(radio.spotIdx),
      task: `Mang ${radio.qty}× ${itemName(radio.itemId)} tới ${questGiverName(radio.spotIdx)}`,
      progress: `Đã có ${Math.max(0, countItem(radio.itemId))}/${radio.qty} ${itemName(radio.itemId)}`,
      deadlineText: `Hạn ngày ${radio.deadlineDay} (${weekdayVi(radio.deadlineDay)}, ${questDateText(radio.deadlineDay)})`,
      status: soon ? 'soon' : 'active',
      statusText: daysLeft === 0 ? 'Hết hạn hôm nay' : daysLeft === 1 ? 'Còn 1 ngày' : `Còn ${daysLeft} ngày`,
    });
  } else if (radio.status === 'expired') {
    entries.push({
      kind: 'radio',
      title: 'Nhiệm vụ cứu trợ qua đài',
      giver: questGiverName(radio.spotIdx),
      place: questSpotLabel(radio.spotIdx),
      task: `Mang ${radio.qty}× ${itemName(radio.itemId)} tới ${questGiverName(radio.spotIdx)}`,
      progress: `Đã có ${Math.max(0, countItem(radio.itemId))}/${radio.qty} ${itemName(radio.itemId)}`,
      deadlineText: `Hạn ngày ${radio.deadlineDay} (${weekdayVi(radio.deadlineDay)}, ${questDateText(radio.deadlineDay)})`,
      status: 'overdue',
      statusText: 'Quá hạn — không còn nhận đồ nữa',
    });
  } else if (radio.status === 'done') {
    entries.push({
      kind: 'radio',
      title: 'Nhiệm vụ cứu trợ qua đài',
      giver: questGiverName(radio.spotIdx),
      place: questSpotLabel(radio.spotIdx),
      task: `Đã giao ${radio.qty}× ${itemName(radio.itemId)} cho ${questGiverName(radio.spotIdx)}`,
      progress: `Đã hoàn thành ${radio.completedCount} nhiệm vụ`,
      deadlineText: `Xong ngày ${radio.dayIssued} (${questDateText(radio.dayIssued)})`,
      status: 'done',
      statusText: 'Đã hoàn thành — chờ nhiệm vụ mới',
    });
  }

  // 2) Điểm hẹn đổi đồ người sống sót — chỉ hôm nay.
  const meetup = survivorMeetupToday(survivor, day);
  if (meetup) {
    const traded = survivor.tradedDay === day;
    entries.push({
      kind: 'survivor',
      title: 'Điểm hẹn người sống sót',
      giver: survivorContactName(meetup.spotIdx),
      place: questSpotLabel(meetup.spotIdx),
      task: `Đổi ${meetup.wantQty}× ${itemName(meetup.wantId)} lấy ${offerText(meetup.offer, itemName)}`,
      progress: traded
        ? 'Đã đổi xong hôm nay'
        : `Đã có ${Math.max(0, countItem(meetup.wantId))}/${meetup.wantQty} ${itemName(meetup.wantId)}`,
      deadlineText: 'Chỉ hôm nay — hết ngày là hết hẹn',
      status: traded ? 'done' : 'active',
      statusText: traded ? 'Đã đổi xong — hẹn lại ngày khác' : 'Chỉ hôm nay',
    });
  }

  // 3) Nhiệm vụ chợ phiên của Bà Hai — 1 lần/tuần, hạn cuối Chủ nhật.
  {
    const wk = weekKeyForDay(nextMarketDay(day));
    const q = rollMarketQuest(wk);
    const done = market.questDoneWeek === wk;
    const openNow = isMarketDay(day) && isMarketOpen(day, hour);
    const todayMarket = isMarketDay(day);
    entries.push({
      kind: 'market',
      title: 'Nhiệm vụ chợ phiên',
      giver: MARKET_SPOT.vendorName,
      place: `${MARKET_SPOT.label}, Phố Cổ`,
      task: `Mang ${q.want.qty}× ${itemName(q.want.id)} tới ${MARKET_SPOT.vendorName} đổi lấy ${offerText(q.offer, itemName)}`,
      progress: done
        ? 'Đã giao xong tuần này'
        : `Đã có ${Math.max(0, countItem(q.want.id))}/${q.want.qty} ${itemName(q.want.id)}`,
      deadlineText: marketDeadlineText(day),
      status: done ? 'done' : openNow ? 'active' : todayMarket && hour < MARKET3D.openHour ? 'soon' : 'waiting',
      statusText: done
        ? 'Đã giao xong — cuối tuần sau quay lại'
        : openNow
          ? 'Chợ đang mở'
          : todayMarket && hour < MARKET3D.openHour
            ? 'Chợ mở 07:00 hôm nay'
            : todayMarket
              ? 'Chợ đã đóng hôm nay'
              : `Chợ mở Thứ Bảy ngày ${nextMarketDay(day)} (${questDateText(nextMarketDay(day))})`,
    });
  }

  // 4) Chiến dịch thoát "Chuyến bay cuối cùng".
  {
    const next = nextFlightDay(day, hour);
    const flightText = `Chuyến bay ngày ${next} (${weekdayVi(next)}, ${questDateText(next)}) lúc 14:00`;
    if (escape.status === 'idle') {
      entries.push({
        kind: 'escape',
        title: 'Chiến dịch thoát: Chuyến bay cuối cùng',
        giver: 'Đài Knox',
        place: ESCAPE_SPOT_LABEL,
        task: 'Đài Knox sẽ báo tin đoàn cứu hộ — chuẩn bị radio + pin từ bây giờ',
        progress: '',
        deadlineText: `Kích hoạt ngày ${ESCAPE3D.activateDay} (${questDateText(ESCAPE3D.activateDay)})`,
        status: 'info',
        statusText: 'Chưa bắt đầu',
      });
    } else if (escape.status === 'won') {
      entries.push({
        kind: 'escape',
        title: 'Chiến dịch thoát: Chuyến bay cuối cùng',
        giver: 'Đài Knox',
        place: ESCAPE_SPOT_LABEL,
        task: 'Đã lên trực thăng rời Hà Nội',
        progress: '',
        deadlineText: `Thoát ngày ${escape.wonDay} (${questDateText(escape.wonDay)})`,
        status: 'done',
        statusText: 'Đã thoát khỏi Hà Nội',
      });
    } else if (escape.status === 'contact') {
      entries.push({
        kind: 'escape',
        title: 'Chiến dịch thoát: Chuyến bay cuối cùng',
        giver: 'Đài Knox',
        place: ESCAPE_SPOT_LABEL,
        task: 'Bật radio trong túi [I], nghe qua 1 bản tin để liên lạc với đoàn cứu hộ',
        progress: '',
        deadlineText: `Chuyến bay đầu ngày ${ESCAPE3D.firstFlightDay}, 14:00`,
        status: 'active',
        statusText: 'Đang liên lạc',
      });
    } else if (escape.status === 'prep' || escape.status === 'ready') {
      const lines = checklistStatus(countItem);
      const doneCount = lines.filter((l) => l.ok).length;
      entries.push({
        kind: 'escape',
        title: 'Chiến dịch thoát: Chuyến bay cuối cùng',
        giver: 'Đài Knox',
        place: ESCAPE_SPOT_LABEL,
        task: escape.status === 'ready'
          ? 'Đủ hành trang — tới điểm hẹn bàn giao [E]'
          : 'Chuẩn bị hành trang mang tới điểm hẹn',
        progress: lines.map((l) => `${l.name} ${l.have}/${l.need}`).join(' · '),
        deadlineText: flightText,
        status: escape.status === 'ready' ? 'soon' : 'active',
        statusText: escape.status === 'ready'
          ? 'Đủ hành trang — bàn giao ngay'
          : `Hành trang ${doneCount}/4 món đủ`,
      });
    } else {
      // wait — đã bàn giao, chờ chuyến bay.
      entries.push({
        kind: 'escape',
        title: 'Chiến dịch thoát: Chuyến bay cuối cùng',
        giver: 'Đài Knox',
        place: ESCAPE_SPOT_LABEL,
        task: 'Đã bàn giao hành trang — có mặt trước 14:00, lên máy bay trước 15:00',
        progress: escape.missedCount > 0 ? `Đã lỡ ${escape.missedCount} chuyến — đồ bàn giao vẫn còn` : '',
        deadlineText: flightText,
        status: 'soon',
        statusText: 'Chờ chuyến bay',
      });
    }
  }

  return entries;
}
