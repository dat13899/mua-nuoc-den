// Nhờ việc: every morning two villagers ask for a small favour that pulls you into one of the
// village's systems (the paddies, the fish traps, the tombs, the market, the ducks, the night fight).
// Finish one before the next dawn and they pay you back.
import type { BridgeQuestId, FarmUnlockId, MissingQuestId, UnlockQuestId } from './types';
import { BRIDGE_WOOD_GOAL } from './bridge';

export type RequestKind = 'HARVEST' | 'FISH' | 'TOMB' | 'MARKET' | 'CRATE' | 'KILLS' | 'DUCKS' | 'STRANGER'
  | 'TALK' | 'USE' | 'ASSIGN' | 'REPAIR' | 'VISIT' | 'PRAY' | 'PLACE'
  // Farm P5 (plan-nong-trai-day-du.md muc 5): 4 loai quest moi cho chuoi N0-N9.
  | 'SOW' | 'FEED' | 'COOK' | 'STOCK'
  // IDEA-BRIDGE: 2 loai quest moi cho chuoi C0-C4 (gom go + xay cau).
  | 'GATHER' | 'BUILD';

export interface VillageRequest {
  kind: RequestKind;
  who: string;
  text: string;
  goal: number;
  progress: number;
  reward: { cash: number; charm?: boolean; res?: 'TRE' | 'DAU' | 'SAT' | 'DUA'; resN?: number };
  done: boolean;
  /** Buoc 1..3 cua chuoi nho viec theo ngay (undefined = nhiem vu le thuong ngay). */
  chainStep?: number;
  /** Id buoc mo khoa U0..U10 (chi co o quest mo khoa NPC/POI — xong thi mo khoa, khong tra $/XP). */
  unlockId?: UnlockQuestId;
  /** Id buoc farm N0..N9 (chi co o quest farm — nhu unlockId cua U0..U10). */
  farmUnlockId?: FarmUnlockId;
  /** Id buoc cau C0..C4 (chi co o quest cau — nhu farmUnlockId cua N0..N9). */
  bridgeUnlockId?: BridgeQuestId;
  /** Id buoc mat tich M0..M3 (chi co o quest mat tich — nhu bridgeUnlockId). */
  missingUnlockId?: MissingQuestId;
}

/** Dinh nghia 1 buoc chuoi mo khoa NPC/POI (plan npc-poi-mo-dan muc 1). */
export interface UnlockQuestDef {
  id: UnlockQuestId;
  /** Ten buoc (hien trong chu noi luc giao quest). */
  title: string;
  who: string;
  text: string;
  kind: RequestKind;
  goal: number;
  /** Dem toi thieu moi giao (1 = ngay dau run). */
  minNight: number;
  /** Dieu kien rieng ngoai thu tu chuoi. */
  needs?: 'tower' | 'garden' | 'damaged' | 'cash';
  /** Neu co: quest VISIT moi NPC nay; neu da cuu truoc khi giao thi tu xong ngay. */
  survivor?: 'HEALER' | 'LAMPWRIGHT';
  /** U10: xong duoc 1 bua hiem thay vi chi mo khoa. */
  rewardCharm?: boolean;
}

/** Chuoi mo khoa NPC/POI U0..U10 — co dinh, khong random, khong lap; di het 1 lan la xong.
 *  Thu tu trong mang = thu tu mo; U10 lay progress ban dau = so thuc the da dat. */
export const UNLOCK_QUEST_DEFS: UnlockQuestDef[] = [
  { id: 'U0', title: 'Nhóm bếp đầu hôm', who: 'Bà Ngoại', text: 'nghe kể chuyện bên bếp lửa 1 lần', kind: 'TALK', goal: 1, minNight: 0 },
  { id: 'U1', title: 'Gàu nước đầu tiên', who: 'Bà Ngoại', text: 'uống nước giếng làng 1 lần', kind: 'USE', goal: 1, minNight: 1 },
  { id: 'U2', title: 'Mài dao bén', who: 'Ông Ba', text: 'mài dao ở đá mài 1 lần', kind: 'USE', goal: 1, minNight: 1 },
  { id: 'U3', title: 'Dựng tháp canh', who: 'Anh Sáu', text: 'giao 1 dân làm Canh gác (cần có tháp canh)', kind: 'ASSIGN', goal: 1, minNight: 1, needs: 'tower' },
  { id: 'U4', title: 'Luống rau đầu tiên', who: 'Cô Ba', text: 'gặt 2 ô lúa', kind: 'HARVEST', goal: 2, minNight: 1, needs: 'garden' },
  { id: 'U5', title: 'Sửa mái nhà', who: 'Bác Tám', text: 'sửa 25 HP công trình (bấm E gần rào hỏng)', kind: 'REPAIR', goal: 25, minNight: 1, needs: 'damaged' },
  { id: 'U6', title: 'Mở sạp chợ', who: 'Chị Tư', text: 'mua 2 món ở chợ nổi', kind: 'MARKET', goal: 2, minNight: 2, needs: 'cash' },
  { id: 'U7', title: 'Thầy lang về làng', who: 'Bà Tư', text: 'đến chỗ Bà Tư ngoài đồng, bấm E mời về làng', kind: 'VISIT', goal: 1, minNight: 3, survivor: 'HEALER' },
  { id: 'U8', title: 'Thợ đèn về làng', who: 'Chú Sáu', text: 'đến chỗ Chú Sáu ngoài đồng, bấm E mời về làng', kind: 'VISIT', goal: 1, minNight: 3, survivor: 'LAMPWRIGHT' },
  { id: 'U9', title: 'Khấn đền Mẹ', who: 'Bà Ngoại', text: 'khấn ở đền Mẹ (tốn 3 công đức)', kind: 'PRAY', goal: 1, minNight: 5 },
  { id: 'U10', title: 'Sân làng đông vui', who: 'Bà Ngoại', text: 'đặt đủ 6 người/POI vào ô sân làng', kind: 'PLACE', goal: 6, minNight: 1, rewardCharm: true },
];

export interface UnlockQuestCtx {
  night: number;
  hasTower: boolean;
  hasGardenOrPaddy: boolean;
  hasDamagedStructure: boolean;
  cash: number;
}

/** Buoc tiep theo trong chuoi (null neu xong het). */
export function nextUnlockId(unlocks: readonly string[]): UnlockQuestId | null {
  for (const d of UNLOCK_QUEST_DEFS) if (!unlocks.includes(d.id)) return d.id;
  return null;
}

/** Dieu kien giao buoc mo khoa da du (thu tu chuoi do game.ts giu). */
export function unlockQuestReady(def: UnlockQuestDef, ctx: UnlockQuestCtx): boolean {
  if (ctx.night < def.minNight) return false;
  if (def.needs === 'tower' && !ctx.hasTower) return false;
  if (def.needs === 'garden' && !ctx.hasGardenOrPaddy) return false;
  if (def.needs === 'damaged' && !ctx.hasDamagedStructure) return false;
  if (def.needs === 'cash' && ctx.cash < 50) return false;
  return true;
}

// ------------------------------------------------------------------ Farm P5: chuoi quest N0-N9
// (plan-nong-trai-day-du.md muc 5.2, ban v2). Co dinh, khong random, khong
// lap — di het 1 lan la xong; thu tu trong mang = thu tu mo. NGUYEN TAC
// QUAN TRONG (muc 5.1): thu duoc "mo khoa" mo NGAY KHI NHAN quest (de nguoi
// choi lam duoc muc tieu — vd N2 giao thi da xay duoc chuong ga + mua duoc
// ga con; N3 giao thi da dao duoc ao + mua duoc ca ro giong). Game giu viec
// nay qua farmUnlockOpen() (game.ts), khong phai qua bang nay.

/** Dinh nghia 1 buoc chuoi farm N0..N9 (nhu UnlockQuestDef cua U0..U10). */
export interface FarmQuestDef {
  id: FarmUnlockId;
  /** Ten buoc (hien trong chu noi luc giao quest). */
  title: string;
  who: string;
  text: string;
  kind: RequestKind;
  goal: number;
  /** Dem toi thieu moi giao (0 = ngay dau run). */
  minNight: number;
  /** Dieu kien rieng ngoai thu tu chuoi. */
  needs?: 'cash80';
  /** N9: xong duoc 1 bua hiem thay vi chi mo khoa (nhu U10). */
  rewardCharm?: boolean;
}

export const FARM_QUEST_DEFS: FarmQuestDef[] = [
  { id: 'N0', title: 'Ruộng lúa đầu tiên', who: 'Cô Ba', text: 'đặt 1 ô ruộng rồi gieo lúa vào đó', kind: 'SOW', goal: 1, minNight: 0 },
  { id: 'N1', title: 'Rau lên luống', who: 'Cô Ba', text: 'thu hoạch 1 ô rau', kind: 'HARVEST', goal: 1, minNight: 1 },
  { id: 'N2', title: 'Chuồng gà đầu tiên', who: 'Bà Hai', text: 'dựng chuồng gà, mua 1 gà con ở chợ rồi cho ăn 1 lần', kind: 'FEED', goal: 1, minNight: 2 },
  { id: 'N3', title: 'Ao cá đầu tiên', who: 'Ông Ba', text: 'đào ao, mua 1 lứa cá rô giống ở chợ rồi thả xuống ao', kind: 'STOCK', goal: 1, minNight: 2 },
  { id: 'N4', title: 'Bếp nấu', who: 'Bà Ngoại', text: 'dựng bếp nấu rồi nấu 1 món ăn', kind: 'COOK', goal: 1, minNight: 3 },
  { id: 'N5', title: 'Trâu cày', who: 'Chú Bảy', text: 'dựng chuồng trâu, mua 1 nghé rồi cho ăn đủ 5 bữa (cần $80 mua nghé — bán cá/trứng ở sạp trước)', kind: 'FEED', goal: 5, minNight: 4, needs: 'cash80' },
  { id: 'N6', title: 'Vịt báo động', who: 'Thằng Tèo', text: 'để vịt kêu báo động 1 lần khi Người Chìm tới gần (3 đêm yên thì tự xong)', kind: 'USE', goal: 1, minNight: 5 },
  { id: 'N7', title: 'Thêm loài cá', who: 'Ông Ba', text: 'đào ao 2, mua 1 lứa cá tra giống ở chợ rồi thả xuống ao', kind: 'STOCK', goal: 1, minNight: 5 },
  { id: 'N8', title: 'Cá lóc đồng', who: 'Ông Ba', text: 'thả 5 cá lóc xuống ao 3 rồi nấu 1 món Cá kho ớt hiểm', kind: 'STOCK', goal: 2, minNight: 7 },
  { id: 'N9', title: 'Trang trại đủ đầy', who: 'Bà Ngoại', text: 'có 4 ô ruộng + 2 chuồng + 2 ao + nấu đủ 5 món farm', kind: 'PLACE', goal: 4, minNight: 1, rewardCharm: true },
];

/** Buoc farm tiep theo trong chuoi (null neu xong het). */
export function nextFarmId(unlocks: readonly string[]): FarmUnlockId | null {
  for (const d of FARM_QUEST_DEFS) if (!unlocks.includes(d.id)) return d.id;
  return null;
}

/** Dieu kien giao buoc farm da du (dem + tien mua nghe $80 o N5). */
export function farmQuestReady(def: FarmQuestDef, night: number, cash: number): boolean {
  if (night < def.minNight) return false;
  if (def.needs === 'cash80' && cash < 80) return false;
  return true;
}

// ------------------------------------------------------------------ IDEA-BRIDGE: chuoi quest C0-C4
// Xay lai cau go ra ben (cau go bac tu lang ra ben song, gay tu dot nuoc den
// dang). Co dinh, khong random, khong lap — di het 1 lan la xong; thu tu
// trong mang = thu tu mo. Giong chuoi U0-U10 (P3) va N0-N9 (P5) nhung luu id
// da xong vao village.bridgeUnlocks + giai doan cau vao bridgeStage (giu qua
// run, nhu structures/folk). Khac cau khi (cau tre ra bai boi, gop 6 tre,
// tam, 2 mua lu thi gay — game.ts bridgeSite): cau go ra ben la cau chinh,
// vinh vien, ton $ + go, xong mo loi ich that (thuong nhan ghe thuong hon,
// cau dem o ben can nhanh hon).

/** Dinh nghia 1 buoc chuoi cau C0..C4 (nhu FarmQuestDef cua N0..N9). */
export interface BridgeQuestDef {
  id: BridgeQuestId;
  /** Ten buoc (hien trong chu noi luc giao quest). */
  title: string;
  who: string;
  text: string;
  kind: RequestKind;
  goal: number;
  /** Dem toi thieu moi giao (1 = dem thu 2 cua run). */
  minNight: number;
  /** Dieu kien rieng ngoai thu tu chuoi. */
  needs?: 'tho';
}

export const BRIDGE_QUEST_DEFS: BridgeQuestDef[] = [
  { id: 'C0', title: 'Cầu gãy ra bến', who: 'Ông Ba', text: 'nghe Ông Ba kể chuyện cầu gãy bên bếp lửa 1 lần', kind: 'TALK', goal: 1, minNight: 1 },
  { id: 'C1', title: 'Gom gỗ làm cầu', who: 'Ông Ba', text: 'gom đủ 20 gỗ trong kho làng (chặt đước, chặt rễ đa, mua bó gỗ ở chợ nổi)', kind: 'GATHER', goal: BRIDGE_WOOD_GOAL, minNight: 1 },
  { id: 'C2', title: 'Nhờ thợ sửa', who: 'Ông Ba', text: 'giao 1 dân làm Thợ sửa (cần mở vai trò Thợ sửa qua quest U5)', kind: 'ASSIGN', goal: 1, minNight: 2, needs: 'tho' },
  { id: 'C3', title: 'Dựng khung cầu', who: 'Ông Ba', text: 'ra đầu cầu gãy, bấm E dựng khung cầu ($60 + 12 gỗ)', kind: 'BUILD', goal: 1, minNight: 2 },
  { id: 'C4', title: 'Lợp mặt cầu', who: 'Ông Ba', text: 'ra đầu cầu gãy, bấm E lợp mặt cầu ($40 + 8 gỗ)', kind: 'BUILD', goal: 1, minNight: 2 },
];

/** Buoc cau tiep theo trong chuoi (null neu xong het). */
export function nextBridgeId(unlocks: readonly string[]): BridgeQuestId | null {
  for (const d of BRIDGE_QUEST_DEFS) if (!unlocks.includes(d.id)) return d.id;
  return null;
}

/** Dieu kien giao buoc cau da du (dem + vai tro Tho sua mo o C2). */
export function bridgeQuestReady(def: BridgeQuestDef, night: number, hasThoRole: boolean): boolean {
  if (night < def.minNight) return false;
  if (def.needs === 'tho' && !hasThoRole) return false;
  return true;
}

// ------------------------------------------------------------------ IDEA-MISSING: chuoi quest M0-M3
// Tim nguoi mat tich: thinh thoang 1 dan lang (uu tien Dan thuong — dang
// ranh) di lam xa khong ve. Nguoi choi lan theo dau vet (do roi) -> giai
// cuu khoi bay quai -> dan ve lang. LAP LAI duoc (khac C0-C4 mot lan):
// moi su kien chay lai M0-M3 tu dau, cach nhau it nhat 3 dem. Tai dung
// co che lostKid (LOST -> FOLLOW khi lai gan, ve lang trong ban kinh
// village*0.35, quai cham vao (30) thi mat) + co che stranded (E cuu).
// Text thuc te duoc build dong o game.ts (ten nguoi + huong + do roi).

/** Dinh nghia 1 buoc chuoi mat tich M0..M3 (nhu BridgeQuestDef). */
export interface MissingQuestDef {
  id: MissingQuestId;
  /** Ten buoc (hien trong chu noi luc giao quest). */
  title: string;
  kind: RequestKind;
  goal: number;
  /** Dem toi thieu moi giao (2 = binh minh sau dem 2, ngay 3 — giua game). */
  minNight: number;
}

/** Thu tu trong mang = thu tu mo; M2 goal duoc set dong theo so quai vay. */
export const MISSING_QUEST_DEFS: MissingQuestDef[] = [
  { id: 'M0', title: 'Người mất tích', kind: 'USE', goal: 1, minNight: 2 },
  { id: 'M1', title: 'Lần theo dấu', kind: 'USE', goal: 1, minNight: 2 },
  { id: 'M2', title: 'Giải cứu', kind: 'KILLS', goal: 4, minNight: 2 },
  { id: 'M3', title: 'Đưa về làng', kind: 'USE', goal: 1, minNight: 2 },
];

/** Xac suat su kien mat tich moi binh minh (35%, nhu lostKid 40% luc chieu). */
export const MISSING_CHANCE = 0.35;
/** Dem toi thieu giua 2 su kien mat tich (tinh tu dem su kien truoc ket thuc). */
export const MISSING_COOLDOWN_NIGHTS = 3;
/** So dan toi thieu con song moi co su kien (lang qua it nguoi thi khong mat them). */
export const MISSING_MIN_FOLK_ALIVE = 3;
/** Khoang cach tu lang toi cho nguoi mat tich (600-1100, nhu lostKid/strandFamily). */
export const MISSING_DIST_MIN = 600;
export const MISSING_DIST_MAX = 1100;
/** M0 xong khi nguoi choi toi trong 150 cua dau vet. */
export const MISSING_CLUE_RADIUS = 150;
/** M1: E xem dau vet trong 60. */
export const MISSING_CLUE_USE_RADIUS = 60;
/** Nguoi mat tich theo ve khi nguoi choi toi trong 40 (nhu lostKid). */
export const MISSING_FOLLOW_RADIUS = 40;
/** Quai cham vao nguoi mat tich trong 30 thi mat (nhu lostKid). */
export const MISSING_DEATH_RADIUS = 30;
/** Bay quai vay: 4 con co ban, +1 tu dem 5, +1 tu dem 10 (toi da 6). */
export function missingAmbushCount(night: number): number {
  return 4 + (night >= 5 ? 1 : 0) + (night >= 10 ? 1 : 0);
}
/** Thuong hoan thanh chuoi: $60 + 20 Hon + 25 EXP + 2 viec tot + dan +6 XP. */
export const MISSING_REWARD_CASH = 60;
export const MISSING_REWARD_HON = 20;
export const MISSING_REWARD_XP = 25;
export const MISSING_REWARD_DEEDS = 2;
export const MISSING_REWARD_FOLK_XP = 6;

/** Dieu kien giao buoc mat tich da du (chi dem — tan suat do game.ts roll). */
export function missingQuestReady(def: MissingQuestDef, night: number): boolean {
  return night >= def.minNight;
}

const TEMPLATES: Omit<VillageRequest, 'progress' | 'done'>[] = [
  { kind: 'HARVEST', who: 'Bà Tư', text: 'gặt giùm 2 ô lúa', goal: 2, reward: { cash: 30, res: 'DUA', resN: 2 } },
  { kind: 'FISH', who: 'Ông Ba', text: 'thèm cá, dỡ lờ hay giật cần 2 lần', goal: 2, reward: { cash: 25, res: 'TRE', resN: 3 } },
  { kind: 'TOMB', who: 'Út Hoa', text: 'thắp nhang mộ ông bà giùm', goal: 1, reward: { cash: 20, charm: true } },
  { kind: 'MARKET', who: 'Cô Ba Bông', text: 'ra chợ nổi mua giùm 2 món', goal: 2, reward: { cash: 35 } },
  { kind: 'CRATE', who: 'Chú Bảy Đờn', text: 'vớt 1 thùng hàng trôi sông', goal: 1, reward: { cash: 20, res: 'SAT', resN: 2 } },
  { kind: 'KILLS', who: 'Chú Sáu', text: 'đêm nay hạ 15 Người Chìm', goal: 15, reward: { cash: 40, res: 'DAU', resN: 2 } },
  { kind: 'DUCKS', who: 'Thằng Tèo', text: 'lùa đủ vịt vô chuồng trước tối', goal: 1, reward: { cash: 25, charm: true } },
  { kind: 'STRANGER', who: 'Má Hai', text: 'đêm nay xử đúng người lạ', goal: 1, reward: { cash: 30, charm: true } },
];

/** Chuoi nho viec 3 buoc theo ngay: thuong tang dan, buoc cuoi cho bua hiem.
 *  Xong ca chuoi thi chuoi lap lai o vong sau voi thuong +50%/vong. */
const CHAIN_STEPS: Omit<VillageRequest, 'progress' | 'done' | 'chainStep'>[] = [
  { kind: 'HARVEST', who: 'Bà Tư', text: 'gặt giùm 3 ô lúa — chuỗi 1/3: chuẩn bị gạo cho chuyến ngược dòng', goal: 3, reward: { cash: 50, res: 'DUA', resN: 2 } },
  { kind: 'FISH', who: 'Ông Ba', text: 'câu hay dỡ lờ 3 lần — chuỗi 2/3: cá khô để dành đi xa', goal: 3, reward: { cash: 80, res: 'TRE', resN: 3 } },
  { kind: 'KILLS', who: 'Chú Sáu', text: 'đêm nay hạ 25 Người Chìm — chuỗi 3/3: giữ làng yên cho chuyến đi', goal: 25, reward: { cash: 150, charm: true } },
];

/** M8: nhiem vu kho chi co khi dem du sau (vo tan): vot thung mo dem >=5, ha 40 mo dem >=10. */
const HARD_REQUESTS: { minNight: number; template: Omit<VillageRequest, 'progress' | 'done'> }[] = [
  { minNight: 5, template: { kind: 'CRATE', who: 'Chú Bảy Đờn', text: 'vớt 3 thùng hàng trôi sông', goal: 3, reward: { cash: 70, res: 'SAT', resN: 3 } } },
  { minNight: 10, template: { kind: 'KILLS', who: 'Má Hai', text: 'đêm nay hạ 40 Người Chìm', goal: 40, reward: { cash: 120, charm: true } } },
];

export interface RollRequestsOpts {
  /** Dem vua qua (so dem da tru): mo nhiem vu kho khi dem du lon. */
  night?: number;
  /** Buoc chuoi tiep theo can giao (1..3); undefined = khong giao buoc chuoi sang nay. */
  chainStep?: number;
  /** Vong chuoi hien tai: thuong chuoi nhan 1 + 0,5*(vong-1). */
  chainRound?: number;
}

export function rollRequests(available: (k: RequestKind) => boolean, opts: RollRequestsOpts = {}): VillageRequest[] {
  const pool = TEMPLATES.filter((t) => available(t.kind));
  // M8: nhiem vu kho theo dem (vo tan): vot thung mo dem >=5, ha 40 mo dem >=10.
  for (const h of HARD_REQUESTS) {
    if ((opts.night ?? 0) >= h.minNight && available(h.template.kind)) pool.push(h.template);
  }
  const out: VillageRequest[] = [];
  // Buoc chuoi luon duoc giao truoc (neu chua xong buoc hom truoc thi giao lai buoc do).
  if (opts.chainStep && opts.chainStep >= 1 && opts.chainStep <= CHAIN_STEPS.length) {
    const step = CHAIN_STEPS[opts.chainStep - 1];
    if (available(step.kind)) {
      const round = Math.max(1, opts.chainRound ?? 1);
      const cash = Math.round(step.reward.cash * (1 + 0.5 * (round - 1)));
      out.push({ ...step, reward: { ...step.reward, cash }, progress: 0, done: false, chainStep: opts.chainStep });
      // Khong giao them nhiem vu le cung kind voi buoc chuoi (tien do dem chung se gay nham).
      const ci = pool.findIndex((t) => t.kind === step.kind);
      if (ci >= 0) pool.splice(ci, 1);
    }
  }
  while (out.length < 2 && pool.length) {
    const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    out.push({ ...t, progress: 0, done: false });
  }
  return out;
}
