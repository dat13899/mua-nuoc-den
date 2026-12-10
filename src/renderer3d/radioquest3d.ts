// Đợt 6 loop6-radioquest — Nhiệm vụ cứu trợ qua đài phát sóng (3D).
// Ý TƯỞNG MỚI, chưa có trong Zomboid vanilla lẫn game 2D/3D cũ:
// người sống sót khác (không phải NPC chiêu mộ, không phải thương
// nhân lang thang) phát yêu cầu cứu trợ qua đài Knox — bạn mang đồ
// tới điểm hẹn giao cho họ, nhận thưởng theo độ khó.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_radioquest3d.mjs.
//
// Thiết kế:
// - Lịch nhiệm vụ hash theo ngày (hashDay như lịch trực thăng/mưa
//   đợt 2, salt riêng 41): ~50% số ngày có 1 nhiệm vụ mới, cùng
//   ngày thì cùng nhiệm vụ — đài cảnh báo trước được, không dùng
//   Math.random() tại chỗ. Tối đa 1 nhiệm vụ mở tại một thời điểm.
// - Nhiệm vụ: 1 món + số lượng (bảng QUEST_REQUESTS — toàn đồ loot
//   được thường ngày) + điểm hẹn (1 trong 4 điểm của thương nhân,
//   TRADER_SPOTS — tránh trùng điểm thương nhân đứng trong ngày phát
//   để [E] không bị cướp) + hạn 2–3 ngày game.
// - Nghe tin trên đài (tin 'quest' phát ở slot 6 giờ, ưu tiên sau
//   cảnh báo trực thăng/thả hàng/cắt điện, trước tin xoay thời
//   tiết/bầy/tin đồn — xem pickBroadcastKind); nhật ký radio ghi
//   lại nên mở modal 📻 là đọc được nhiệm vụ đang mở.
// - Giao đồ: đến điểm hẹn bấm [E] — đủ đồ thì trừ ĐÚNG số lượng yêu
//   cầu rồi nhận thưởng, thiếu thì từ chối (không trừ gì), túi đầy
//   không nhận nổi thưởng thì cũng từ chối (không trừ đồ). Quá hạn
//   thì nhiệm vụ hết: đài phát tin "đã quá hạn", nhiệm vụ mới theo
//   lịch.
// - Thưởng KHÔNG BAO GIỜ có huyết thanh Knox (serum chỉ từ hầm trú
//   / thương nhân / thùng tiếp tế): đạn shotgun, đạn 9mm, kháng
//   sinh, sách kỹ năng, pin, bật lửa, đồ hộp... theo 3 bậc độ khó
//   (giá trị đồ yêu cầu qua traderValue — cùng thang barter).
// - KHÔNG dùng trust của barter (trust là của từng NPC chiêu mộ):
//   đếm số nhiệm vụ đã hoàn thành trong save; hoàn thành 3 nhiệm vụ
//   thì nhiệm vụ SAU (phát sau lần thứ 3) thưởng tốt hơn 1 bậc.
// - AN TOÀN như thương nhân/NPC: zombie 3D chỉ nhắm người chơi nên
//   người nhờ giúp không bị zombie cắn — không cần code bảo vệ riêng.
// - Save field `radioQuest` (optional — save cũ không có thì không
//   nhiệm vụ mở, không bump version).

import { hashDay } from './radio3d';
import { TRADER_SPOTS, resolveTraderAnchor, traderSpotIndexForDay, traderValue, type TraderAnchor } from './trader3d';
import { mulberry32 } from '../iso';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Hằng số nhiệm vụ qua đài. */
export const QUEST3D = {
  /** Tầm bấm [E] giao đồ ở điểm hẹn — như thương nhân / NPC. */
  reach: 4.5,
  /** ~50% số ngày có 1 nhiệm vụ mới (hash theo ngày, muối 41). */
  issueChance: 0.5,
  saltIssue: 41,
  /** Muối hash roll nội dung nhiệm vụ (món / điểm hẹn / hạn). */
  saltRoll: 43,
  /** Hạn nhiệm vụ: phát ngày D thì hết hạn cuối ngày D+2 hoặc D+3. */
  deadlineMinDays: 2,
  deadlineMaxDays: 3,
  /** Hoàn thành đủ 3 nhiệm vụ thì nhiệm vụ sau thưởng +1 bậc. */
  veteranAfter: 3,
  /** Bậc thưởng tối đa (thưởng bậc 3 là cao nhất). */
  maxTier: 3,
} as const;

/** Người nhờ giúp ở mỗi điểm hẹn — khác tên thương nhân đứng cùng
 *  điểm (Bác Tư Thái Hà / Cô Sáu Đồng Xuân / Anh Ba Ga Hà Nội /
 *  Chú Bảy Bách Khoa) để không nhầm 2 người. */
export const QUEST_GIVERS = [
  'Bác Hòa',
  'Cô Mai',
  'Anh Tuấn',
  'Chị Thu',
] as const;

/** Đồ người sống sót nhờ mang tới — toàn đồ loot được thường ngày,
 *  giá trị (traderValue) quyết bậc thưởng: < 30 bậc 1, < 60 bậc 2,
 *  còn lại bậc 3. Không xin đồ hiếm (súng, huyết thanh, máy phát). */
export const QUEST_REQUESTS: { id: string; qty: number }[] = [
  { id: 'lighter', qty: 1 },      // 15
  { id: 'bandage', qty: 2 },      // 20
  { id: 'rice', qty: 2 },         // 20
  { id: 'coffee', qty: 2 },       // 20
  { id: 'beer', qty: 2 },         // 20
  { id: 'noodles', qty: 3 },      // 24
  { id: 'cigarettes', qty: 2 },   // 24
  { id: 'battery', qty: 2 },      // 30
  { id: 'canned_food', qty: 3 },  // 45
  { id: 'antibiotic', qty: 1 },   // 45
  { id: 'scrap', qty: 4 },        // 48
  { id: 'ammo9', qty: 5 },        // 150
];

/** Thưởng theo bậc — KHÔNG có knox_serum (serum chỉ từ hầm trú /
 *  thương nhân / thùng tiếp tế). Giá trị thưởng cố ý cao hơn giá
 *  trị đồ yêu cầu: người chơi bỏ công đi lại + mạo hiểm tới điểm
 *  hẹn, thưởng là công cứu trợ chứ không phải đổi ngang giá. */
export const QUEST_REWARDS: Record<number, { id: string; qty: number }[][]> = {
  1: [
    [{ id: 'ammo9', qty: 2 }, { id: 'canned_food', qty: 1 }],
    [{ id: 'battery', qty: 2 }, { id: 'coffee', qty: 1 }],
    [{ id: 'bandage', qty: 2 }, { id: 'noodles', qty: 2 }],
  ],
  2: [
    [{ id: 'shells', qty: 4 }, { id: 'antibiotic', qty: 1 }],
    [{ id: 'ammo9', qty: 8 }, { id: 'coffee', qty: 2 }],
    [{ id: 'skill_book', qty: 1 }, { id: 'canned_food', qty: 2 }],
  ],
  3: [
    [{ id: 'shells', qty: 6 }, { id: 'antibiotic', qty: 2 }],
    [{ id: 'skill_book', qty: 1 }, { id: 'ammo9', qty: 10 }],
    [{ id: 'antibiotic', qty: 2 }, { id: 'lighter', qty: 1 }, { id: 'battery', qty: 2 }],
  ],
};

/** Ngày `day` có phát nhiệm vụ mới không (hash ổn định cùng ngày). */
export function questIssuesOnDay(day: number): boolean {
  return hashDay(day, QUEST3D.saltIssue) < QUEST3D.issueChance;
}

/** Giá trị barter của yêu cầu (quyết bậc thưởng). */
export function questRequestValue(itemId: string, qty: number): number {
  return traderValue(itemId) * Math.max(0, qty);
}

/** Bậc thưởng cơ bản theo giá trị đồ yêu cầu. */
export function questBaseTier(value: number): number {
  if (value < 30) return 1;
  if (value < 60) return 2;
  return 3;
}

export interface QuestSpec {
  itemId: string;
  qty: number;
  spotIdx: number;
  deadlineDay: number;
  rewardTier: number;
  reward: { id: string; qty: number }[];
}

/** Roll nội dung nhiệm vụ của ngày `day` — xác định, không
 *  Math.random: cùng ngày load lại vẫn cùng nhiệm vụ. Điểm hẹn
 *  tránh điểm thương nhân đứng trong ngày phát (không thì [E] ở
 *  cùng chỗ bị thương nhân cướp — xem thứ tự [E] trong main3d).
 *  Bậc thưởng +1 nếu đã hoàn thành đủ 3 nhiệm vụ (veteran). */
export function rollQuestSpec(day: number, completedCount: number): QuestSpec {
  const rng = mulberry32(((Math.floor(day) * 104729 + QUEST3D.saltRoll * 7919 + 0x51e57) >>> 0));
  const req = QUEST_REQUESTS[Math.floor(rng() * QUEST_REQUESTS.length)];
  let spotIdx = Math.floor(rng() * TRADER_SPOTS.length);
  if (spotIdx === traderSpotIndexForDay(day)) spotIdx = (spotIdx + 1) % TRADER_SPOTS.length;
  const deadlineDay = day + QUEST3D.deadlineMinDays + Math.floor(rng() * (QUEST3D.deadlineMaxDays - QUEST3D.deadlineMinDays + 1));
  const tier = Math.min(
    QUEST3D.maxTier,
    questBaseTier(questRequestValue(req.id, req.qty)) + (completedCount >= QUEST3D.veteranAfter ? 1 : 0),
  );
  const sets = QUEST_REWARDS[tier];
  const reward = sets[Math.floor(rng() * sets.length)].map((r) => ({ ...r }));
  return { itemId: req.id, qty: req.qty, spotIdx, deadlineDay, rewardTier: tier, reward };
}

/** Tên người nhờ giúp ở điểm hẹn của nhiệm vụ. */
export function questGiverName(spotIdx: number): string {
  return QUEST_GIVERS[((spotIdx % QUEST_GIVERS.length) + QUEST_GIVERS.length) % QUEST_GIVERS.length] ?? 'Người sống sót';
}

/** Trạng thái nhiệm vụ — lưu save ở field `radioQuest`. */
export interface RadioQuestState3D {
  /** 'none' = chưa có nhiệm vụ nào; 'open' đang mở; 'done' vừa xong
   *  (chờ ngày mới phát nhiệm vụ khác); 'expired' vừa quá hạn. */
  status: 'none' | 'open' | 'done' | 'expired';
  /** Ngày phát nhiệm vụ hiện tại (0 = chưa có). */
  dayIssued: number;
  /** Ngày phát nhiệm vụ gần nhất — VÀ ngày vừa hoàn thành xong
   *  (xem completeQuest): chặn phát lại cùng ngày sau khi vừa
   *  xong/quá hạn — nhiệm vụ mới chỉ phát ngày khác. */
  lastIssueDay: number;
  spotIdx: number;
  itemId: string;
  qty: number;
  deadlineDay: number;
  rewardTier: number;
  reward: { id: string; qty: number }[];
  /** Ngày đã phát tin nhiệm vụ này trên đài (-1 = chưa phát). */
  announcedDay: number;
  /** Đã phát tin "quá hạn" trên đài chưa. */
  expireAnnounced: boolean;
  /** Ngày nhiệm vụ chuyển sang quá hạn (0 = chưa quá hạn) — giữ
   *  trạng thái 'expired' hết ngày đó để đài kịp báo "quá hạn"
   *  (không để nhiệm vụ mới phát ngay cùng ngày nuốt mất tin báo),
   *  sang ngày sau mới phát nhiệm vụ mới theo lịch. */
  expiredDay: number;
  /** Tổng số nhiệm vụ đã hoàn thành (mở khóa thưởng +1 bậc sau 3). */
  completedCount: number;
}

export function freshRadioQuest3d(): RadioQuestState3D {
  return {
    status: 'none',
    dayIssued: 0,
    lastIssueDay: 0,
    spotIdx: 0,
    itemId: '',
    qty: 0,
    deadlineDay: 0,
    rewardTier: 1,
    reward: [],
    announcedDay: -1,
    expireAnnounced: false,
    expiredDay: 0,
    completedCount: 0,
  };
}

/** Kết quả đảm bảo nhiệm vụ đúng ngày: state mới + cờ "vừa quá hạn"
 *  (main3d toast 1 lần khi cờ này bật). Lười (lazy) nên nhảy ngày
 *  bằng debug / ngủ đều đúng; gọi mỗi frame vẫn rẻ vì không đổi thì
 *  trả lại đúng tham chiếu cũ. */
export function ensureQuestForDay(s: RadioQuestState3D, day: number): { state: RadioQuestState3D; justExpired: boolean } {
  // Nhiệm vụ đang mở mà đã quá hạn: hết, chờ đài báo "quá hạn".
  if (s.status === 'open' && day > s.deadlineDay) {
    return { state: { ...s, status: 'expired', expireAnnounced: false, expiredDay: day }, justExpired: true };
  }
  if (s.status === 'open') return { state: s, justExpired: false };
  // Nhiệm vụ vừa quá hạn: giữ nguyên hết ngày quá hạn để đài kịp
  // báo "quá hạn" — nhiệm vụ mới chỉ phát từ ngày hôm sau.
  if (s.status === 'expired' && day <= s.expiredDay) return { state: s, justExpired: false };
  // Không có nhiệm vụ mở: ngày này có phát nhiệm vụ mới không?
  // (không phát lại cùng ngày vừa xong/quá hạn).
  if (s.lastIssueDay === day || !questIssuesOnDay(day)) return { state: s, justExpired: false };
  const spec = rollQuestSpec(day, s.completedCount);
  return {
    state: {
      ...s,
      status: 'open',
      dayIssued: day,
      lastIssueDay: day,
      spotIdx: spec.spotIdx,
      itemId: spec.itemId,
      qty: spec.qty,
      deadlineDay: spec.deadlineDay,
      rewardTier: spec.rewardTier,
      reward: spec.reward,
      announcedDay: -1,
      expireAnnounced: false,
      expiredDay: 0,
    },
    justExpired: false,
  };
}

/** Tin đài cần phát lúc này (main3d đưa vào tickRadio qua ctx):
 *  tin phát nhiệm vụ mới (chưa phát) hoặc tin "đã quá hạn" (quá hạn
 *  mà chưa báo). Null khi không có gì cần phát. `itemName` là tên
 *  hiển thị của món (ITEMS[id].name) để tin đài không in id thô. */
export function pendingQuestBroadcast(s: RadioQuestState3D, itemName?: string): { mode: 'announce' | 'expired'; text: string } | null {
  if (s.status === 'open' && s.announcedDay !== s.dayIssued) {
    return { mode: 'announce', text: buildQuestAnnounceText(s, itemName) };
  }
  if (s.status === 'expired' && !s.expireAnnounced) {
    return { mode: 'expired', text: buildQuestExpiredText(s, itemName) };
  }
  return null;
}

/** Đánh dấu tin đài vừa phát xong (main3d gọi khi tickRadio trả về
 *  1 bản tin kind 'quest'). */
export function markQuestBroadcast(s: RadioQuestState3D, mode: 'announce' | 'expired'): RadioQuestState3D {
  if (mode === 'announce') return { ...s, announcedDay: s.dayIssued };
  return { ...s, expireAnnounced: true };
}

/** Nhãn điểm hẹn ("Chợ Đồng Xuân, Phố Cổ") — tên điểm + tên quận
 *  từ TRADER_SPOTS (cùng 4 điểm với thương nhân). */
export function questSpotLabel(spotIdx: number): string {
  const spec = TRADER_SPOTS[spotIdx];
  if (!spec) return 'điểm hẹn';
  const zoneName: Record<string, string> = {
    hoang_cau: 'Hoàng Cầu', pho_co: 'Phố Cổ', ga_hanoi: 'Ga Hà Nội', bach_mai: 'Bạch Mai',
  };
  return `${spec.label}, ${zoneName[spec.zone] ?? spec.zone}`;
}

/** Tên hiển thị của món (main3d truyền ITEMS[id].name; check script
 *  truyền tên giả) — dùng chung cho tin đài + prompt + toast. */
export function questItemText(itemId: string, qty: number, itemName: string): string {
  return `${qty}× ${itemName || itemId}`;
}

/** Tin đài phát nhiệm vụ mới — nói rõ món + số lượng + điểm hẹn +
 *  hạn ngày + bậc thưởng (không nói chính xác thưởng là gì, chỉ
 *  gợi ý "hậu hĩnh" theo bậc). */
export function buildQuestAnnounceText(s: RadioQuestState3D, itemName?: string): string {
  const giver = questGiverName(s.spotIdx);
  const spot = questSpotLabel(s.spotIdx);
  const rewardHint = s.rewardTier >= 3
    ? 'Thưởng RẤT hậu hĩnh: đạn shotgun, thuốc kháng sinh, sách kỹ năng.'
    : s.rewardTier === 2
      ? 'Thưởng hậu hĩnh: đạn, thuốc, đồ dùng hiếm.'
      : 'Thưởng: đạn, pin, đồ hộp.';
  return `📻 NHIỆM VỤ CỨU TRỢ: ${giver} vừa gọi về đài — đang kẹt ở ${spot}, cần ${questItemText(s.itemId, s.qty, itemName ?? s.itemId)} — HẠN CUỐI NGÀY ${s.deadlineDay} (giao trước khi hết ngày ${s.deadlineDay}). Ai mang đủ đồ tới điểm hẹn giao cho ${giver} sẽ được thưởng. ${rewardHint} Đài nhắc lại: chỉ giao đúng số lượng yêu cầu, hết ngày ${s.deadlineDay} mà chưa giao thì không còn nhận nữa!`;
}

/** Tin đài báo nhiệm vụ đã quá hạn. */
export function buildQuestExpiredText(s: RadioQuestState3D, itemName?: string): string {
  const giver = questGiverName(s.spotIdx);
  const spot = questSpotLabel(s.spotIdx);
  return `📻 NHIỆM VỤ ĐÃ QUÁ HẠN: Yêu cầu ${questItemText(s.itemId, s.qty, itemName ?? s.itemId)} của ${giver} ở ${spot} đã quá hạn ngày ${s.deadlineDay} — không còn nhận đồ nữa. Đài sẽ phát nhiệm vụ cứu trợ mới khi có người khác gọi tới.`;
}

export interface QuestDeliveryCheck {
  ok: boolean;
  reason: string;
}

/** Kiểm tra giao đồ: nhiệm vụ còn mở + chưa quá hạn + túi đủ số
 *  lượng yêu cầu. Pure — main3d dùng chung hàm này cho handler [E]
 *  lẫn check script, không copy-paste logic. */
export function checkQuestDelivery(
  s: RadioQuestState3D,
  day: number,
  invCount: (id: string) => number,
): QuestDeliveryCheck {
  if (s.status !== 'open') return { ok: false, reason: 'Không có nhiệm vụ cứu trợ nào đang mở.' };
  if (day > s.deadlineDay) return { ok: false, reason: `Nhiệm vụ này đã quá hạn ngày ${s.deadlineDay} — ${questGiverName(s.spotIdx)} không còn nhận đồ nữa.` };
  if (!s.itemId || s.qty <= 0) return { ok: false, reason: 'Nhiệm vụ này không rõ cần món gì.' };
  const have = invCount(s.itemId);
  if (have < s.qty) {
    return { ok: false, reason: `Thiếu đồ: cần ${s.qty}×, bạn chỉ có ${have}× — tìm đủ rồi quay lại giao.` };
  }
  return { ok: true, reason: '' };
}

/** Hoàn thành nhiệm vụ: đánh dấu xong + đếm tổng (mở khóa thưởng
 *  +1 bậc sau 3 lần) + ghi ngày giao xong vào lastIssueDay để
 *  ensureQuestForDay không phát nhiệm vụ mới ngay cùng ngày vừa
 *  xong. Đợt 19: trước đây completeQuest không ghi ngày nên giao
 *  muộn (nhiệm vụ phát ngày 1, giao ngày 3) thì frame sau phát
 *  ngay nhiệm vụ ngày 3 — sai thiết kế "nhiệm vụ mới chỉ phát
 *  ngày khác". Main3d tự trừ đồ yêu cầu khỏi túi + cộng thưởng
 *  (s.reward) rồi mới gọi hàm này — hàm này chỉ đổi trạng thái,
 *  không động vào túi. */
export function completeQuest(s: RadioQuestState3D, day: number): RadioQuestState3D {
  return { ...s, status: 'done', completedCount: s.completedCount + 1, lastIssueDay: day };
}

/** Vị trí đứng của người nhờ giúp trên map thật — cùng anchor với
 *  thương nhân (resolveTraderAnchor) nhưng tên là người nhờ giúp,
 *  không phải tên thương nhân. Null khi map thiếu landmark. */
export type QuestAnchor = TraderAnchor & { giverName: string };
export function resolveQuestAnchor(
  map: { pois: { kind: string; name?: string; x: number; y: number }[]; buildings: { name?: string; poly: [number, number][] }[]; roads: { pts: [number, number][] }[] },
  spotIdx: number,
): QuestAnchor | null {
  const a = resolveTraderAnchor(map, spotIdx);
  if (!a) return null;
  return { ...a, giverName: questGiverName(spotIdx) };
}

export function serializeQuest(s: RadioQuestState3D): Record<string, unknown> {
  return {
    status: s.status,
    dayIssued: s.dayIssued,
    lastIssueDay: s.lastIssueDay,
    spotIdx: s.spotIdx,
    itemId: s.itemId,
    qty: s.qty,
    deadlineDay: s.deadlineDay,
    rewardTier: s.rewardTier,
    reward: s.reward.map((r) => ({ id: r.id, qty: r.qty })),
    announcedDay: s.announcedDay,
    expireAnnounced: s.expireAnnounced,
    expiredDay: s.expiredDay,
    completedCount: s.completedCount,
  };
}

/** Save cũ không có `radioQuest` (hoặc hỏng) thì về fresh — không
 *  nhiệm vụ mở, không bump version save (mẫu radio/trader). */
export function deserializeQuest(raw: unknown): RadioQuestState3D {
  const s = freshRadioQuest3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (r.status === 'open' || r.status === 'done' || r.status === 'expired' || r.status === 'none') s.status = r.status;
  if (typeof r.dayIssued === 'number' && Number.isFinite(r.dayIssued)) s.dayIssued = Math.floor(r.dayIssued);
  if (typeof r.lastIssueDay === 'number' && Number.isFinite(r.lastIssueDay)) s.lastIssueDay = Math.floor(r.lastIssueDay);
  if (typeof r.spotIdx === 'number' && Number.isFinite(r.spotIdx)) {
    const idx = Math.floor(r.spotIdx);
    if (idx >= 0 && idx < TRADER_SPOTS.length) s.spotIdx = idx;
  }
  if (typeof r.itemId === 'string') s.itemId = r.itemId;
  if (typeof r.qty === 'number' && Number.isFinite(r.qty) && r.qty > 0) s.qty = Math.floor(r.qty);
  if (typeof r.deadlineDay === 'number' && Number.isFinite(r.deadlineDay)) s.deadlineDay = Math.floor(r.deadlineDay);
  if (typeof r.rewardTier === 'number' && Number.isFinite(r.rewardTier)) {
    s.rewardTier = Math.min(QUEST3D.maxTier, Math.max(1, Math.floor(r.rewardTier)));
  }
  if (Array.isArray(r.reward)) {
    s.reward = (r.reward as Partial<{ id: string; qty: number }>[])
      .filter((e): e is { id: string; qty: number } =>
        !!e && typeof e.id === 'string' && typeof e.qty === 'number' && Number.isFinite(e.qty) && e.qty > 0
        && e.id !== 'knox_serum')
      .map((e) => ({ id: e.id, qty: Math.floor(e.qty) }));
  }
  if (typeof r.announcedDay === 'number' && Number.isFinite(r.announcedDay)) s.announcedDay = Math.floor(r.announcedDay);
  if (typeof r.expireAnnounced === 'boolean') s.expireAnnounced = r.expireAnnounced;
  if (typeof r.expiredDay === 'number' && Number.isFinite(r.expiredDay) && r.expiredDay >= 0) s.expiredDay = Math.floor(r.expiredDay);
  if (typeof r.completedCount === 'number' && Number.isFinite(r.completedCount) && r.completedCount >= 0) {
    s.completedCount = Math.floor(r.completedCount);
  }
  // Nhiệm vụ mở mà thiếu món/hạn (save hỏng) thì coi như chưa có.
  if (s.status === 'open' && (!s.itemId || s.qty <= 0 || s.deadlineDay <= 0)) return freshRadioQuest3d();
  return s;
}

// --- Radio-quest [E] entry (S6c1) --------------------------------------------
// S6c1: entry 'radioquest' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerQuestInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryQuestInteract() cũ ở main3d.ts.
// Logic giữ nguyên: nhiệm vụ đang mở + người nhờ giúp trong tầm
// QUEST3D.reach thì [E] giao đồ (deliverQuestAtSpot). Mọi thứ
// main3d sở hữu (anchor, state nhiệm vụ, giao đồ, tên món) đi qua
// QuestInteractHost gắn trên InteractCtx — module này vẫn thuần,
// không import main3d, không chạm DOM/THREE.

/** Những gì logic nhiệm vụ radio cần từ thế giới game — main3d
 *  bind 1 lần ở boot (questHost) và gắn vào InteractCtx; check
 *  node dùng mock host để chạy tryQuestInteract3D mà không cần
 *  browser. */
export interface QuestInteractHost {
  /** Anchor hôm nay của người nhờ giúp (null khi ở quận khác). */
  anchor(): QuestAnchor | null;
  /** State nhiệm vụ hiện tại (RadioQuestState3D ở main3d). */
  quest(): RadioQuestState3D;
  /** Giao đồ ở điểm hẹn (deliverQuestAtSpot ở main3d). */
  deliver(): void;
  /** Tên hiển thị của món (ITEMS[id]?.name). */
  itemName(id: string): string;
}

/** Hành động [E] của nhiệm vụ radio — dùng chung cho entry
 *  registry và autotest (đường chạy thật). Trả true khi giao đồ
 *  ở điểm hẹn; false khi không có nhiệm vụ mở ở đây. */
export function tryQuestInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.quest;
  if (!host) return false;
  const a = host.anchor();
  const q = host.quest();
  if (!a || q.status !== 'open') return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= QUEST3D.reach) return false;
  host.deliver();
  return true;
}

/** Đăng ký entry 'radioquest' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 5, radius QUEST3D.reach, group
 *  'outdoor-spot' — NGAY SAU thương nhân, giữ nguyên thứ tự thật. */
export function registerQuestInteracts(): void {
  registerInteract({
    id: 'radioquest', priority: 5, group: 'outdoor-spot', radius: QUEST3D.reach,
    find: (ctx) => {
      const host = ctx.quest;
      if (!host) return null;
      const a = host.anchor();
      const q = host.quest();
      if (!a || q.status !== 'open') return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < QUEST3D.reach ? { id: 'radioquest', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.quest;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      const q = host.quest();
      return `📻 [E] Giao ${q.qty}× ${host.itemName(q.itemId)} cho ${questGiverName(q.spotIdx)} (${questSpotLabel(q.spotIdx)}) — có ${ctx.countItem(q.itemId)}/${q.qty} · hạn ngày ${q.deadlineDay}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryQuestInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `radioQuest` (nhiệm vụ cứu trợ qua đài) sống ở đây, đăng
// ký ở boot trong main3d.ts (registerQuestSave) — thay cho payload
// inline trong saveGame + khối restore trong loadZone. Save cũ thiếu
// thì không nhiệm vụ mở; ngày lệch thì ensureQuestForDay roll lại /
// hết hạn ngay sau loadZone.
export interface QuestSaveHost {
  state(): RadioQuestState3D;
  setState(s: RadioQuestState3D): void;
}
export function registerQuestSave(): void {
  registerSaveFragment({
    id: 'radioQuest', keys: ['radioQuest'], phase: 'main',
    save: (ctx: SaveCtx) => ({ radioQuest: serializeQuest(ctx.quest!.state()) }),
    restore: (data, ctx) => { ctx.quest!.setState(deserializeQuest(data.radioQuest)); },
  });
}
