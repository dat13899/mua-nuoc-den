// Đợt 3 loop3-survivor — Đài phát thanh người sống sót (3D).
// Ý TƯỞNG MỚI, theo đúng tinh thần Zomboid (đài radio là tai mắt
// duy nhất của người sống sót): ngoài đài Knox, radio bắt thêm
// được đài của "Nhóm Cầu Giấy" — một nhóm người sống sót khác đang
// cắm trại quanh Hà Nội. Họ phát tin vào 09:00 / 15:00 / 21:00:
// kể chuyện sinh tồn, báo bầy zombie + thời tiết ngày mai, rao đổi
// đồ và hẹn điểm gặp đổi đồ trong ngày.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_survivorradio3d.mjs.
//
// Thiết kế (theo mẫu radio3d / radioquest3d — mọi thứ xác định
// theo ngày bằng hash, không Math.random tại chỗ):
// - Sóng: mỗi ngày roll 1 lần (hash, muối 71) — 60% rõ, 25% yếu,
//   15% mất sóng. Khoảng cách tới điểm hẹn hôm nay chỉnh 1 nấc:
//   < 400m rõ hơn 1 nấc, > 1200m yếu hơn 1 nấc (đúng kiểu Zomboid:
//   đài càng xa càng rè). Ngày mất sóng thì chỉ nghe tiếng rè 1
//   lần/ngày, không có bản tin.
// - Bản tin: sóng yếu thì chỉ có chuyện + tin an toàn (không rao
//   đổi đồ); sóng rõ thì thêm rao đổi đồ + điểm hẹn (45% số ngày
//   rõ có điểm hẹn). Tin an toàn + thời tiết lấy từ trạng thái thật
//   của game (bầy gần nhất, mật độ zombie, mưa/bão/công thành ngày
//   mai) — không bịa.
// - Điểm hẹn: 1 trong 4 điểm của thương nhân (TRADER_SPOTS, cùng
//   mẫu radioquest) — tránh điểm thương nhân đứng hôm đó VÀ điểm
//   nhiệm vụ radio hôm đó để [E] không bị cướp. Chỉ có giá trị
//   TRONG NGÀY phát (hết ngày là hết hạn).
// - Đổi đồ: mang đúng món nhóm cần tới điểm hẹn bấm [E] — trừ đúng
//   số lượng, nhận đồ đổi. Đồ đổi luôn có giá trị cao hơn đồ cần
//   (hào phóng như thưởng nhiệm vụ radio, ~1.5–3× theo thang
//   traderValue). KHÔNG có huyết thanh Knox. 1 lần/ngày.
// - Danh tiếng: đổi đồ xong thì tiếng tốt lan xa — mọi NPC +5 tin
//   cậy (cùng hàm noteQuestCompleted của barter3d, main3d gọi).
// - Nghe đài lần đầu trong ngày: +5 XP Sinh tồn (như dự báo +10
//   XP, nghe đài/tivi học được kinh nghiệm kiểu Zomboid).
// - Save field `survivor` riêng (S8, optional — save cũ không có
//   thì chưa nghe đài nào, không bump version).

import { hashDay, type RadioLogEntry, type RadioState3D, RADIO3D } from './radio3d';
import { questIssuesOnDay, rollQuestSpec, questSpotLabel } from './radioquest3d';
import { resolveTraderAnchor, traderSpotIndexForDay, traderValue, TRADER_SPOTS, type TraderAnchor } from './trader3d';
import { mulberry32 } from '../iso';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';
import type { SkillKey } from './survival3d';

/** Hằng số đài người sống sót. */
export const SURVIVOR3D = {
  /** Đài phát vào 09:00 / 15:00 / 21:00 mỗi ngày (3 mốc/ngày). */
  hours: [9, 15, 21],
  /** Sóng rõ khi hash < 0.60, yếu khi < 0.85, còn lại mất sóng. */
  clearBelow: 0.60,
  weakBelow: 0.85,
  /** Muối hash: tín hiệu / điểm hẹn / roll nội dung / chuyện kể. */
  saltSignal: 71,
  saltMeetup: 73,
  saltRoll: 79,
  saltStory: 89,
  /** Ngày sóng rõ thì 45% có điểm hẹn đổi đồ. */
  meetupChance: 0.45,
  /** Khoảng cách tới điểm hẹn hôm nay chỉnh sóng 1 nấc: gần hơn
   *  400m thì rõ hơn, xa hơn 1200m thì yếu hơn. */
  nearDistM: 400,
  farDistM: 1200,
  /** XP Sinh tồn khi nghe đài lần đầu trong ngày. */
  xp: 5,
  /** Tầm bấm [E] đổi đồ ở điểm hẹn — như thương nhân / nhiệm vụ. */
  reach: 4.5,
} as const;

/** Tên nhóm + người liên lạc ở mỗi điểm hẹn (theo spotIdx, như
 *  QUEST_GIVERS của radioquest — khác tên thương nhân đứng đó). */
export const SURVIVOR_GROUP = 'Nhóm Cầu Giấy';
export const SURVIVOR_CONTACTS = [
  'Anh Dũng',
  'Chị Lan',
  'Bác Vinh',
  'Cô Hạnh',
] as const;

/** Tên người liên lạc ở điểm hẹn của nhóm. */
export function survivorContactName(spotIdx: number): string {
  return SURVIVOR_CONTACTS[((spotIdx % SURVIVOR_CONTACTS.length) + SURVIVOR_CONTACTS.length) % SURVIVOR_CONTACTS.length] ?? 'Người sống sót';
}

/** Sóng đài hôm nay: 'clear' rõ / 'weak' yếu / 'dead' mất sóng.
 *  `distM` là khoảng cách từ người chơi tới điểm hẹn hôm nay
 *  (null khi ở quận khác / chưa xác định — chỉ roll theo ngày). */
export type SurvivorSignal = 'clear' | 'weak' | 'dead';
const SIGNAL_ORDER: SurvivorSignal[] = ['clear', 'weak', 'dead'];
export function survivorSignal(day: number, distM?: number | null): SurvivorSignal {
  const h = hashDay(day, SURVIVOR3D.saltSignal);
  let idx = h < SURVIVOR3D.clearBelow ? 0 : h < SURVIVOR3D.weakBelow ? 1 : 2;
  if (typeof distM === 'number' && Number.isFinite(distM)) {
    if (distM < SURVIVOR3D.nearDistM) idx = Math.max(0, idx - 1);
    else if (distM > SURVIVOR3D.farDistM) idx = Math.min(2, idx + 1);
  }
  return SIGNAL_ORDER[idx];
}

/** Giờ `hour` có phải mốc phát sóng của đài người sống sót không. */
export function isSurvivorHour(hour: number): boolean {
  return SURVIVOR3D.hours.includes(hour as (typeof SURVIVOR3D.hours)[number]);
}

/** Chỉ số mốc trong ngày của giờ `hour` (0/1/2 cho 09/15/21). */
export function survivorSlotIndex(hour: number): number {
  return SURVIVOR3D.hours.indexOf(hour as (typeof SURVIVOR3D.hours)[number]);
}

/** Số phút game từ `gameMinutes` (phút trong ngày) tới mốc phát
 *  sóng người sống sót kế tiếp (09:00 / 15:00 / 21:00). Đang đúng
 *  trên mốc thì tính mốc sau. */
export function minutesToNextSurvivorSlot(gameMinutes: number): number {
  const m = ((Math.floor(gameMinutes) % 1440) + 1440) % 1440;
  for (const h of SURVIVOR3D.hours) {
    const t = h * 60;
    if (t > m) return t - m;
  }
  return 1440 - m + SURVIVOR3D.hours[0] * 60;
}

/** Ngày `day` sóng rõ thì có rao điểm hẹn đổi đồ không (hash ổn
 *  định cùng ngày — đài biết trước, người chơi chỉ biết khi nghe). */
export function survivorMeetupAnnouncesToday(day: number): boolean {
  return hashDay(day, SURVIVOR3D.saltMeetup) < SURVIVOR3D.meetupChance;
}

/** Cặp đổi đồ: nhóm cần `want`, đổi lại `offer` (giá trị offer
 *  luôn cao hơn want theo thang traderValue — hào phóng như thưởng
 *  nhiệm vụ radio, ~1.5–3×. KHÔNG có huyết thanh Knox. */
export interface SurvivorTradePair {
  want: { id: string; qty: number };
  offer: { id: string; qty: number }[];
}
export const SURVIVOR_TRADE_PAIRS: SurvivorTradePair[] = [
  { want: { id: 'canned_food', qty: 2 }, offer: [{ id: 'antibiotic', qty: 1 }] },
  { want: { id: 'battery', qty: 2 }, offer: [{ id: 'shells', qty: 2 }] },
  { want: { id: 'rice', qty: 3 }, offer: [{ id: 'antibiotic', qty: 1 }] },
  { want: { id: 'coffee', qty: 2 }, offer: [{ id: 'ammo9', qty: 2 }, { id: 'bandage', qty: 1 }] },
  { want: { id: 'lighter', qty: 1 }, offer: [{ id: 'canned_food', qty: 3 }] },
  { want: { id: 'noodles', qty: 3 }, offer: [{ id: 'battery', qty: 2 }, { id: 'coffee', qty: 1 }] },
  { want: { id: 'cigarettes', qty: 2 }, offer: [{ id: 'shells', qty: 1 }, { id: 'battery', qty: 1 }] },
  { want: { id: 'scrap', qty: 4 }, offer: [{ id: 'antibiotic', qty: 2 }] },
  { want: { id: 'beer', qty: 2 }, offer: [{ id: 'ammo9', qty: 2 }] },
  { want: { id: 'bread', qty: 3 }, offer: [{ id: 'bandage', qty: 2 }, { id: 'coffee', qty: 1 }] },
];

/** Giá trị barter của 1 món × số lượng (thang traderValue). */
export function survivorTradeValue(id: string, qty: number): number {
  return traderValue(id) * Math.max(0, qty);
}

/** Nội dung điểm hẹn của ngày `day` — xác định, không Math.random:
 *  cùng ngày load lại vẫn cùng điểm/món. Điểm hẹn tránh điểm
 *  thương nhân đứng hôm đó VÀ điểm nhiệm vụ radio hôm đó (không
 *  thì [E] ở cùng chỗ bị cướp — cùng luật radioquest). */
export interface SurvivorMeetupSpec {
  spotIdx: number;
  wantId: string;
  wantQty: number;
  offer: { id: string; qty: number }[];
}
export function rollSurvivorMeetup(day: number): SurvivorMeetupSpec {
  const rng = mulberry32(((Math.floor(day) * 104729 + SURVIVOR3D.saltRoll * 7919 + 0x5e57) >>> 0));
  const pair = SURVIVOR_TRADE_PAIRS[Math.floor(rng() * SURVIVOR_TRADE_PAIRS.length)];
  let spotIdx = Math.floor(rng() * TRADER_SPOTS.length);
  const traderIdx = traderSpotIndexForDay(day);
  const questIdx = questIssuesOnDay(day) ? rollQuestSpec(day, 0).spotIdx : -1;
  if (spotIdx === traderIdx || spotIdx === questIdx) spotIdx = (spotIdx + 1) % TRADER_SPOTS.length;
  if (spotIdx === traderIdx || spotIdx === questIdx) spotIdx = (spotIdx + 1) % TRADER_SPOTS.length;
  return {
    spotIdx,
    wantId: pair.want.id,
    wantQty: pair.want.qty,
    offer: pair.offer.map((o) => ({ ...o })),
  };
}

/** Chuyện kể xoay theo ngày của nhóm (flavor — đài nói rõ đây là
 *  chuyện của nhóm, không hứa hẹn gameplay). */
export const SURVIVOR_STORIES = [
  'Hôm qua nhóm mình chặn cửa nhà kho ở Cầu Giấy, bầy zombie đập cả đêm mà không vào được — ván gỗ vẫn là bạn tốt nhất của người sống sót.',
  'Có bạn mới gia nhập nhóm tuần trước, mang theo đúng 1 con dao găm và 1 gói mì tôm — giờ thì ai cũng gọi bạn ấy là Đầu Bếp.',
  'Nhóm mình vừa dọn sạch một hiệu thuốc ở Nguyễn Khánh Toàn, thuốc cảm còn nhiều hơn cả thuốc kháng sinh — mùa này ai cũng ho.',
  'Đêm qua mưa to, cả nhóm ngồi trong nhà nghe mưa rơi và đếm tiếng zombie ngoài ngõ — đếm tới 40 thì thôi không đếm nữa.',
  'Bác Vinh trong nhóm bảo: Hà Nội sau này rồi cũng sẽ có điện lại thôi, chỉ cần mình còn sống tới ngày đó.',
  'Nhóm mình trồng được mấy luống rau sau nhà kho — rau muống mọc nhanh hơn cả zombie chạy, thật đấy.',
] as const;

/** Chuyện kể của ngày `day` (hash ổn định cùng ngày). */
export function survivorStoryForDay(day: number): string {
  return SURVIVOR_STORIES[Math.floor(hashDay(day, SURVIVOR3D.saltStory) * SURVIVOR_STORIES.length) % SURVIVOR_STORIES.length];
}

/** Trạng thái đài người sống sót — lưu save ở field `survivor`. */
export interface SurvivorState3D {
  /** Mốc phát sóng cuối đã xử lý (day*10 + slotIdx, -1 = chưa có). */
  lastSlotKey: number;
  /** Ngày đã nghe đài lần đầu (để +XP 1 lần/ngày). -1 = chưa nghe. */
  heardDay: number;
  /** Ngày đã báo "mất sóng" (tiếng rè chỉ toast 1 lần/ngày). */
  staticWarnedDay: number;
  /** Ngày điểm hẹn đang mở (0 = chưa có; chỉ có giá trị trong
   *  đúng ngày đó — hết ngày là hết hạn). */
  meetupDay: number;
  meetupSpotIdx: number;
  wantId: string;
  wantQty: number;
  offer: { id: string; qty: number }[];
  /** Đã rao điểm hẹn hôm nay trên đài chưa. */
  meetupAnnounced: boolean;
  /** Ngày đã đổi đồ xong (0 = chưa đổi; 1 lần/ngày). */
  tradedDay: number;
}

export function freshSurvivor3d(): SurvivorState3D {
  return {
    lastSlotKey: -1,
    heardDay: -1,
    staticWarnedDay: -1,
    meetupDay: 0,
    meetupSpotIdx: 0,
    wantId: '',
    wantQty: 0,
    offer: [],
    meetupAnnounced: false,
    tradedDay: 0,
  };
}

/** Điểm hẹn đang mở hôm nay (null khi chưa rao / đã hết ngày). */
export function survivorMeetupToday(s: SurvivorState3D, day: number): SurvivorMeetupSpec | null {
  if (!s.meetupAnnounced || s.meetupDay !== day) return null;
  if (!s.wantId || s.wantQty <= 0) return null;
  return { spotIdx: s.meetupSpotIdx, wantId: s.wantId, wantQty: s.wantQty, offer: s.offer.map((o) => ({ ...o })) };
}

export function serializeSurvivor(s: SurvivorState3D): Record<string, unknown> {
  return {
    lastSlotKey: s.lastSlotKey,
    heardDay: s.heardDay,
    staticWarnedDay: s.staticWarnedDay,
    meetupDay: s.meetupDay,
    meetupSpotIdx: s.meetupSpotIdx,
    wantId: s.wantId,
    wantQty: s.wantQty,
    offer: s.offer.map((o) => ({ id: o.id, qty: o.qty })),
    meetupAnnounced: s.meetupAnnounced,
    tradedDay: s.tradedDay,
  };
}

/** Save cũ không có `survivor` (hoặc hỏng) thì về fresh — chưa
 *  nghe đài nào, không bump version save (mẫu radio/quest). */
export function deserializeSurvivor(raw: unknown): SurvivorState3D {
  const s = freshSurvivor3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.lastSlotKey === 'number' && Number.isFinite(r.lastSlotKey)) s.lastSlotKey = Math.floor(r.lastSlotKey);
  if (typeof r.heardDay === 'number' && Number.isFinite(r.heardDay)) s.heardDay = Math.floor(r.heardDay);
  if (typeof r.staticWarnedDay === 'number' && Number.isFinite(r.staticWarnedDay)) s.staticWarnedDay = Math.floor(r.staticWarnedDay);
  if (typeof r.meetupDay === 'number' && Number.isFinite(r.meetupDay)) s.meetupDay = Math.floor(r.meetupDay);
  if (typeof r.meetupSpotIdx === 'number' && Number.isFinite(r.meetupSpotIdx)) {
    const idx = Math.floor(r.meetupSpotIdx);
    if (idx >= 0 && idx < TRADER_SPOTS.length) s.meetupSpotIdx = idx;
  }
  if (typeof r.wantId === 'string') s.wantId = r.wantId;
  if (typeof r.wantQty === 'number' && Number.isFinite(r.wantQty) && r.wantQty > 0) s.wantQty = Math.floor(r.wantQty);
  if (Array.isArray(r.offer)) {
    s.offer = (r.offer as Partial<{ id: string; qty: number }>[])
      .filter((e): e is { id: string; qty: number } =>
        !!e && typeof e.id === 'string' && typeof e.qty === 'number' && Number.isFinite(e.qty) && e.qty > 0
        && e.id !== 'knox_serum')
      .map((e) => ({ id: e.id, qty: Math.floor(e.qty) }));
  }
  if (typeof r.meetupAnnounced === 'boolean') s.meetupAnnounced = r.meetupAnnounced;
  if (typeof r.tradedDay === 'number' && Number.isFinite(r.tradedDay)) s.tradedDay = Math.floor(r.tradedDay);
  // Điểm hẹn mở mà thiếu món (save hỏng) thì coi như chưa rao.
  if (s.meetupAnnounced && (!s.wantId || s.wantQty <= 0)) return freshSurvivor3d();
  return s;
}

// --- Soạn bản tin ------------------------------------------------------------

/** Ngữ cảnh 1 bản tin người sống sót — main3d gom từ trạng thái
 *  thật của game (bầy, mật độ, thời tiết ngày mai) rồi đưa vào
 *  hourly block; check node dùng mock. */
export interface SurvivorBroadcastCtx {
  day: number;
  hour: number;
  signal: SurvivorSignal;
  herd: { dir: string; dist: number } | null;
  zombiesNear100: number;
  rainTomorrow: boolean;
  stormTomorrow: boolean;
  siegeTonight: boolean;
  /** Điểm hẹn vừa rao (null khi sóng yếu / ngày không có hẹn). */
  meetup?: {
    spotLabel: string;
    contactName: string;
    wantText: string;
    offerText: string;
  } | null;
}

/** Soạn 1 bản tin đài người sống sót. Sóng yếu thì chỉ có chuyện
 *  + tin an toàn (không rao đổi đồ, không điểm hẹn). */
export function buildSurvivorText(ctx: SurvivorBroadcastCtx): string {
  const { day, hour } = ctx;
  let text = `📻 ĐÀI NGƯỜI SỐNG SÓT — ${SURVIVOR_GROUP} (ngày ${day} ${hour}h): `;
  if (ctx.signal === 'weak') text += 'Sóng yếu, nghe câu được câu mất — ';
  text += survivorStoryForDay(day);
  // Tin an toàn: bầy gần nhất / mật độ zombie quanh người nghe.
  if (ctx.herd) {
    text += ` Bầy zombie đang di cư về hướng ${ctx.herd.dir}, hiện cách bạn khoảng ${ctx.herd.dist}m — tránh xa hướng đó, bầy đi chậm nhưng rất đông.`;
  } else if (ctx.zombiesNear100 > 15) {
    text += ` Mật độ zombie quanh bạn đang RẤT CAO (${ctx.zombiesNear100} con trong 100m) — nhóm khuyên đừng gây tiếng động lớn lúc này.`;
  } else if (ctx.zombiesNear100 > 5) {
    text += ` Quanh bạn có khoảng ${ctx.zombiesNear100} zombie trong 100m — mật độ trung bình, vẫn đi lại được nếu cẩn thận.`;
  } else {
    text += ` Khu vực quanh bạn hiện khá vắng zombie — thời điểm tốt để di chuyển, nhưng đừng chủ quan.`;
  }
  // Thời tiết ngày mai + công thành đêm nay (lịch thật của game).
  if (ctx.stormTomorrow) text += ` Ngày mai có SIÊU BÃO BẮC BỘ — mưa xối xả cả ngày, thùng mưa hứng nhanh gấp đôi.`;
  else if (ctx.rainTomorrow) text += ` Ngày mai có mưa — chuẩn bị chỗ trú và đồ khô từ bây giờ.`;
  if (ctx.siegeTonight) text += ` ĐÊM NAY (22:00–05:00) CÓ CÔNG THÀNH — bầy zombie lớn sẽ kéo về nhà bạn, gia cố cửa bằng ván ngay!`;
  // Rao đổi đồ + điểm hẹn (chỉ sóng rõ).
  if (ctx.signal === 'clear' && ctx.meetup) {
    const m = ctx.meetup;
    text += ` 📦 NHÓM CẦN ĐỒ: ${m.contactName} ở ${m.spotLabel} cần ${m.wantText} — ai mang đủ đồ tới TRONG NGÀY HÔM NAY sẽ đổi lấy ${m.offerText}. Hết ngày là nhóm dời trại, không đổi nữa!`;
  } else if (ctx.signal === 'weak') {
    text += ` Hôm nay sóng yếu quá, nhóm không rao đổi đồ được — mai sóng rõ thì nghe lại nhé.`;
  }
  return text;
}

/** Vị trí đứng của nhóm ở điểm hẹn trên map thật — cùng anchor
 *  với thương nhân (resolveTraderAnchor) nhưng tên là người liên
 *  lạc của nhóm. Null khi map thiếu landmark. */
export type SurvivorAnchor = TraderAnchor & { contactName: string };
export function resolveSurvivorAnchor(
  map: { pois: { kind: string; name?: string; x: number; y: number }[]; buildings: { name?: string; poly: [number, number][] }[]; roads: { pts: [number, number][] }[] },
  spotIdx: number,
): SurvivorAnchor | null {
  const a = resolveTraderAnchor(map, spotIdx);
  if (!a) return null;
  return { ...a, contactName: survivorContactName(spotIdx) };
}

// --- Kiểm tra đổi đồ ---------------------------------------------------------

export interface SurvivorTradeCheck {
  ok: boolean;
  reason: string;
}

/** Kiểm tra đổi đồ: điểm hẹn còn mở hôm nay + chưa đổi + túi đủ
 *  số lượng nhóm cần. Pure — main3d dùng chung cho handler [E]
 *  lẫn check script, không copy-paste logic. */
export function checkSurvivorTrade(
  s: SurvivorState3D,
  day: number,
  invCount: (id: string) => number,
): SurvivorTradeCheck {
  const m = survivorMeetupToday(s, day);
  if (!m) return { ok: false, reason: 'Hôm nay nhóm không có điểm hẹn đổi đồ nào đang mở.' };
  if (s.tradedDay === day) return { ok: false, reason: 'Hôm nay bạn đã đổi đồ với nhóm rồi — mai nghe đài lại nhé.' };
  const have = invCount(m.wantId);
  if (have < m.wantQty) {
    return { ok: false, reason: `Thiếu đồ: nhóm cần ${m.wantQty}×, bạn chỉ có ${have}× — tìm đủ rồi quay lại đổi.` };
  }
  return { ok: true, reason: '' };
}

// --- Hourly (S7): đài người sống sót ----------------------------------------
// Block giờ riêng (id 'survivor', sau 'radio'): phát sóng vào
// 09:00 / 15:00 / 21:00 khi radio đang bật + còn pin trong túi
// (nghe đài phải bật radio — cùng luật đài Knox). Sóng mất thì
// chỉ báo tiếng rè 1 lần/ngày. Bản tin ghi vào cùng nhật ký radio
// (radio.log, kind 'survivor') nên mở modal 📻 là đọc lại được.
export interface SurvivorHourlyHost {
  radio(): RadioState3D;
  survivor(): SurvivorState3D;
  /** Bầy gần nhất (nearestHerd) — null thì đài đọc theo mật độ. */
  herd(): { dir: string; dist: number } | null;
  zombiesNear100(): number;
  rainTomorrow(): boolean;
  stormTomorrow(): boolean;
  siegeTonight(): boolean;
  /** Khoảng cách từ người chơi tới điểm hẹn hôm nay (null khi ở
   *  quận khác / chưa xác định — chỉ roll sóng theo ngày). */
  meetupDist(): number | null;
  /** Cộng XP kỹ năng (main3d.addXp) — nghe đài lần đầu/ngày. */
  addXp(key: SkillKey, amt: number): void;
  /** Tên hiển thị của món (ITEMS[id]?.name). */
  itemName(id: string): string;
}

export function registerSurvivorHourly(): void {
  onHour((ctx) => {
    const h = ctx.survivor; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (!isSurvivorHour(curHr)) return;
    const s = h.survivor();
    const slotKey = day * 10 + survivorSlotIndex(curHr);
    if (s.lastSlotKey === slotKey) return;
    s.lastSlotKey = slotKey;
    // Radio tắt / không có radio trong túi: không nghe được gì,
    // mốc phát sóng trôi qua luôn (như đài Knox bỏ lỡ slot).
    if (ctx.countItem('radio') <= 0 || !h.radio().listening) return;
    const signal = survivorSignal(day, h.meetupDist());
    if (signal === 'dead') {
      if (s.staticWarnedDay !== day) {
        s.staticWarnedDay = day;
        ctx.toast('📻 ...chỉ có tiếng rè rè... Đài người sống sót hôm nay sóng quá yếu, không nghe được gì — thử lại ngày mai.');
        ctx.save();
      }
      return;
    }
    // Sóng rõ + ngày có hẹn: rao điểm hẹn (chỉ 1 lần/ngày).
    let meetup: SurvivorBroadcastCtx['meetup'] = null;
    if (signal === 'clear' && survivorMeetupAnnouncesToday(day) && s.meetupDay !== day) {
      const spec = rollSurvivorMeetup(day);
      s.meetupDay = day;
      s.meetupSpotIdx = spec.spotIdx;
      s.wantId = spec.wantId;
      s.wantQty = spec.wantQty;
      s.offer = spec.offer.map((o) => ({ ...o }));
      s.meetupAnnounced = true;
      const wantName = h.itemName(spec.wantId) ?? spec.wantId;
      const offerText = spec.offer.map((o) => `${o.qty}× ${h.itemName(o.id) ?? o.id}`).join(' + ');
      meetup = {
        spotLabel: questSpotLabel(spec.spotIdx),
        contactName: survivorContactName(spec.spotIdx),
        wantText: `${spec.wantQty}× ${wantName}`,
        offerText,
      };
    } else if (signal === 'clear' && s.meetupDay === day && s.meetupAnnounced) {
      // Mốc sau trong ngày: nhắc lại điểm hẹn đã rao (không roll lại).
      const m = survivorMeetupToday(s, day);
      if (m) {
        const wantName = h.itemName(m.wantId) ?? m.wantId;
        const offerText = m.offer.map((o) => `${o.qty}× ${h.itemName(o.id) ?? o.id}`).join(' + ');
        meetup = {
          spotLabel: questSpotLabel(m.spotIdx),
          contactName: survivorContactName(m.spotIdx),
          wantText: `${m.wantQty}× ${wantName}`,
          offerText,
        };
      }
    }
    const text = buildSurvivorText({
      day, hour: curHr, signal,
      herd: h.herd(),
      zombiesNear100: h.zombiesNear100(),
      rainTomorrow: h.rainTomorrow(),
      stormTomorrow: h.stormTomorrow(),
      siegeTonight: h.siegeTonight(),
      meetup,
    });
    const entry: RadioLogEntry = { day, hour: curHr, kind: 'survivor', text };
    const log = h.radio().log;
    log.push(entry);
    if (log.length > RADIO3D.maxLog) log.splice(0, log.length - RADIO3D.maxLog);
    ctx.toast(text);
    // Nghe đài lần đầu trong ngày: +5 XP Sinh tồn (như dự báo).
    if (s.heardDay !== day) {
      s.heardDay = day;
      h.addXp('survival', SURVIVOR3D.xp);
      ctx.toast(`📻 Đã nghe đài người sống sót — +${SURVIVOR3D.xp} XP Sinh tồn.`);
    }
    ctx.save();
  }, { id: 'survivor' });
}

// --- Survivor [E] entry (S6) -------------------------------------------------
// Entry 'survivor' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerSurvivorInteracts) — theo mẫu radioquest (entry
// 'radioquest' priority 5). Priority 7, radius SURVIVOR3D.reach,
// group 'outdoor-spot' — NGAY SAU điểm hẹn thoát (6), trước NPC
// (10). Mọi thứ main3d sở hữu (anchor, state, đổi đồ, tên món) đi
// qua SurvivorInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic đổi đồ với nhóm cần từ thế giới game — main3d
 *  bind 1 lần ở boot (survivorHost) và gắn vào InteractCtx; check
 *  node dùng mock host để chạy trySurvivorInteract3D mà không cần
 *  browser. */
export interface SurvivorInteractHost {
  /** Anchor hôm nay của nhóm (null khi ở quận khác / hết hạn). */
  anchor(): SurvivorAnchor | null;
  /** State đài người sống sót hiện tại (SurvivorState3D ở main3d). */
  survivor(): SurvivorState3D;
  /** Đổi đồ ở điểm hẹn (deliverSurvivorTrade ở main3d). */
  deliver(): void;
  /** Tên hiển thị của món (ITEMS[id]?.name). */
  itemName(id: string): string;
}

/** Hành động [E] đổi đồ với nhóm — dùng chung cho entry registry
 *  và autotest (đường chạy thật). Trả true khi đổi đồ ở điểm hẹn;
 *  false khi không có điểm hẹn mở ở đây. */
export function trySurvivorInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.survivor;
  if (!host) return false;
  const a = host.anchor();
  const s = host.survivor();
  if (!a || !survivorMeetupToday(s, ctx.day ?? 0)) return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= SURVIVOR3D.reach) return false;
  host.deliver();
  return true;
}

/** Đăng ký entry 'survivor' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline). Priority 7, radius
 *  SURVIVOR3D.reach, group 'outdoor-spot'. */
export function registerSurvivorInteracts(): void {
  registerInteract({
    id: 'survivor', priority: 7, group: 'outdoor-spot', radius: SURVIVOR3D.reach,
    find: (ctx) => {
      const host = ctx.survivor;
      if (!host) return null;
      const a = host.anchor();
      const s = host.survivor();
      if (!a || !survivorMeetupToday(s, ctx.day ?? 0)) return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < SURVIVOR3D.reach ? { id: 'survivor', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.survivor;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      const s = host.survivor();
      const m = survivorMeetupToday(s, ctx.day ?? 0);
      if (!m) return null;
      const offerText = m.offer.map((o) => `${o.qty}× ${host.itemName(o.id)}`).join(' + ');
      return `📻 [E] Đổi ${m.wantQty}× ${host.itemName(m.wantId)} cho ${a.contactName} (${questSpotLabel(m.spotIdx)}) lấy ${offerText} — có ${ctx.countItem(m.wantId)}/${m.wantQty} · chỉ hôm nay`;
    },
    canAct: () => true,
    act: (_t, ctx) => { trySurvivorInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `survivor` (trạng thái đài người sống sót) sống ở đây,
// đăng ký ở boot trong main3d.ts (registerSurvivorSave). Save cũ
// thiếu thì chưa nghe đài nào.
export interface SurvivorSaveHost {
  state(): SurvivorState3D;
  setState(s: SurvivorState3D): void;
}
export function registerSurvivorSave(): void {
  registerSaveFragment({
    id: 'survivor', keys: ['survivor'], phase: 'main',
    save: (ctx: SaveCtx) => ({ survivor: serializeSurvivor(ctx.survivor!.state()) }),
    restore: (data, ctx) => { ctx.survivor!.setState(deserializeSurvivor(data.survivor)); },
  });
}
