import type { BlessingEffects } from './rogue_night';

// Bếp làng: món ăn nấu từ nguyên liệu trong kho (cá, gạo, trứng, rau, dừa
// và rau củ quả hái quanh làng). Trước đây bestDish() là một chuỗi if dài
// (54 món), secondDish() lặp lại đúng chuỗi đó để lấy tên, closestDish()
// có thêm một bản sao thứ ba của danh sách món (thứ tự khác) — giờ tất cả
// cùng đọc một bảng DISHES duy nhất. Thêm một món mới chỉ cần thêm một dòng
// vào DISHES (đúng vị trí ưu tiên muốn nấu trước); secondDish/closestDish
// tự nhận món mới. Thứ tự trong DISHES = thứ tự ưu tiên khi chọn món ngon
// nhất; CLOSEST_ORDER giữ nguyên thứ tự hòa vốn cũ của closestDish để
// không đổi hành vi khi nhiều món thiếu cùng số nguyên liệu.
export interface DishDef {
  name: string;
  use: Partial<Record<string, number>>;
  belly: number;
  hp: number;
  cool: number;
  calm: number;
}

/** Toàn bộ món bếp, theo thứ tự ưu tiên (món đầu tiên đủ nguyên liệu sẽ được nấu). */
export const DISHES: DishDef[] = [
  { name: 'Chè hạt sen nước cốt dừa', use: { SEN: 1, DUA: 1 }, belly: 40, hp: 30, cool: 20, calm: 20 },
  { name: 'Canh chua cá lóc với cơm', use: { CA: 2, GAO: 1, DUA: 1 }, belly: 100, hp: 60, cool: 50, calm: 40 },
  { name: 'Bánh xèo nước cốt dừa, giòn rụm', use: { GAO: 2, TRUNG: 2, DUA: 1 }, belly: 90, hp: 45, cool: 0, calm: 35 },
  { name: 'Cá kho tộ với cơm trắng', use: { CA: 1, GAO: 1 }, belly: 75, hp: 25, cool: 0, calm: 25 },
  { name: 'Lẩu cá kèo rau đắng', use: { CA: 1, RD: 2 }, belly: 60, hp: 20, cool: 0, calm: 10 },
  { name: 'Cá kho ớt hiểm', use: { CA: 1, OT: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 },
  { name: 'Cá kho sả ớt', use: { CA: 1, SA: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 },
  { name: 'Cá nướng lá lốt', use: { CA: 1, LL: 2 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh măng chua', use: { CA: 1, MANG: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh bí đỏ nấu cá', use: { CA: 1, BI: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh mướp nấu cá', use: { CA: 1, MP: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh đậu bắp nấu cá', use: { CA: 1, DB: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh khổ qua nấu cá', use: { CA: 1, KQ: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 },
  { name: 'Cá kho nghệ', use: { CA: 1, NGH: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 },
  { name: 'Cá kho gừng', use: { CA: 1, GUN: 1 }, belly: 55, hp: 20, cool: 0, calm: 5 },
  { name: 'Gỏi rau càng cua', use: { CC: 2, TRUNG: 1 }, belly: 50, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh bồ ngót nấu tôm', use: { BN: 2, TOM: 1 }, belly: 55, hp: 20, cool: 0, calm: 10 },
  { name: 'Canh chua dọc mùng nấu cá', use: { CA: 1, DM: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh chua lá giang nấu cá', use: { CA: 1, LG: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Cá nướng húng quế', use: { CA: 1, HQ: 2 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Cá hấp tía tô', use: { CA: 1, TT: 2 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh chua cá rau ngổ', use: { CA: 1, NGO: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh chua cá rau răm', use: { CA: 1, RR: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Gỏi cá diếp cá', use: { CA: 1, DC: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh chua cá ngò gai', use: { CA: 1, NG: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh hẹ nấu cá', use: { CA: 1, HE: 2 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh bầu nấu cá', use: { CA: 1, BAU: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Canh chua cá cóc', use: { CA: 1, COC: 1 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh chua cá nấu me', use: { CA: 1, ME: 1 }, belly: 55, hp: 15, cool: 0, calm: 10 },
  { name: 'Canh chua bông so đũa', use: { CA: 1, SD: 2 }, belly: 50, hp: 20, cool: 0, calm: 10 },
  { name: 'Cá kho khế', use: { CA: 1, KHE: 2 }, belly: 50, hp: 15, cool: 0, calm: 5 },
  { name: 'Bánh ít lá gai', use: { GAI: 2, GAO: 1 }, belly: 50, hp: 10, cool: 0, calm: 5 },
  { name: 'Xôi gấc', use: { GAC: 1, GAO: 1 }, belly: 50, hp: 15, cool: 0, calm: 5 },
  { name: 'Chả cá thác lác chiên giòn', use: { CA: 2 }, belly: 45, hp: 20, cool: 0, calm: 15 },
  { name: 'Bánh tét lá chuối', use: { LA: 4, GAO: 1 }, belly: 55, hp: 15, cool: 0, calm: 5 },
  { name: 'Ốc len xào dừa', use: { LEN: 2, DUA: 1 }, belly: 40, hp: 15, cool: 0, calm: 10 },
  { name: 'Tôm càng nướng muối ớt', use: { TOM: 2 }, belly: 50, hp: 20, cool: 0, calm: 10 },
  { name: 'Ổi chấm muối ớt', use: { OI: 1, MUOI: 1 }, belly: 35, hp: 10, cool: 0, calm: 5 },
  { name: 'Chùm ruột chấm muối ớt', use: { CR: 1, MUOI: 1 }, belly: 35, hp: 10, cool: 0, calm: 5 },
  { name: 'Hạt điều rang muối', use: { HD: 2, MUOI: 1 }, belly: 40, hp: 10, cool: 0, calm: 5 },
  { name: 'Chè lá dứa', use: { DU: 2, GAO: 1 }, belly: 45, hp: 10, cool: 10, calm: 5 },
  { name: 'Nước mía đá', use: { MIA: 2 }, belly: 35, hp: 10, cool: 15, calm: 5 },
  { name: 'Nước tắc đá', use: { TAC: 2 }, belly: 35, hp: 10, cool: 10, calm: 5 },
  { name: 'Sinh tố mãng cầu', use: { MC: 1, DUA: 1 }, belly: 45, hp: 10, cool: 15, calm: 5 },
  { name: 'Sinh tố bơ', use: { BO: 1, DUA: 1 }, belly: 45, hp: 10, cool: 15, calm: 5 },
  { name: 'Nước rau má', use: { RM: 2 }, belly: 40, hp: 10, cool: 20, calm: 5 },
  { name: 'Nước chanh dây', use: { CD: 2 }, belly: 35, hp: 10, cool: 15, calm: 5 },
  { name: 'Rau muống xào tỏi với cơm', use: { RAU: 2, GAO: 1 }, belly: 60, hp: 20, cool: 30, calm: 10 },
  { name: 'Cháo trứng nóng', use: { TRUNG: 1, GAO: 1 }, belly: 55, hp: 40, cool: 40, calm: 0 },
  { name: 'Cơm nấu nước dừa', use: { GAO: 1, DUA: 1 }, belly: 50, hp: 10, cool: 70, calm: 0 },
  { name: 'Chè chuối chưng nước cốt dừa', use: { DUA: 2 }, belly: 30, hp: 10, cool: 20, calm: 45 },
  { name: 'Cá nướng trui', use: { CA: 1 }, belly: 35, hp: 10, cool: 0, calm: 0 },
  { name: 'Rau muống luộc chấm mắm', use: { RAU: 1 }, belly: 15, hp: 5, cool: 20, calm: 0 },
  { name: 'Trứng luộc', use: { TRUNG: 1 }, belly: 20, hp: 5, cool: 0, calm: 0 },
  // Farm P5 (plan-nong-trai-day-du.md muc 4.2): 4 mon farm moi — CHEN O CUOI
  // DISHES (sau 'Trung luoc') de bep lua tu dong khong uu tien mon re nay
  // hon mon ngon cu (P0.4). 2 mon cu (Ca kho ot hiem, Ca kho nghe) da co
  // san o tren, chi mo qua quest N8, khong them dong. belly/cool/calm chon
  // theo mon cu tuong duong (Chao trung nong belly 55/hp 40, Canh chua ca
  // loc belly 100/hp 60, Rau muong luoc cool 20).
  { name: 'Cơm gà', use: { GAO: 1, THIT_GA: 1 }, belly: 65, hp: 40, cool: 0, calm: 10 },
  { name: 'Canh rau', use: { RAU: 2 }, belly: 40, hp: 25, cool: 20, calm: 10 },
  { name: 'Canh chua cá đồng', use: { CA: 1, RAU: 1 }, belly: 80, hp: 50, cool: 10, calm: 15 },
  { name: 'Cơm trứng', use: { GAO: 1, TRUNG: 2 }, belly: 55, hp: 35, cool: 0, calm: 5 },
];

/** Tên gọi nguyên liệu cho câu "thiếu X là nấu được Y". */
export const INGREDIENT_LABELS: Record<string, string> = { CA: 'cá', GAO: 'gạo', TRUNG: 'trứng', RAU: 'rau', THIT_GA: 'thịt gà', DUA: 'dừa', SEN: 'gương sen', LEN: 'ốc len', TOM: 'tôm càng', LA: 'lá chuối', SD: 'bông so đũa', MIA: 'mía', DU: 'lá dứa', OT: 'ớt hiểm', KHE: 'khế chua', RD: 'rau đắng', GAI: 'lá gai', COC: 'cóc', ME: 'me', SA: 'sả', CC: 'rau càng cua', GAC: 'gấc', BAU: 'bầu', NGH: 'nghệ', MANG: 'măng tre', BI: 'bí đỏ', OI: 'ổi', MUOI: 'muối', LL: 'lá lốt', TAC: 'tắc', CD: 'chanh dây', MC: 'mãng cầu', MP: 'mướp', BN: 'bồ ngót', DM: 'dọc mùng', HD: 'hạt điều', DB: 'đậu bắp', KQ: 'khổ qua', CR: 'chùm ruột', BO: 'bơ', RM: 'rau má', LG: 'lá giang', GUN: 'gừng', HQ: 'húng quế', TT: 'tía tô', NGO: 'rau ngổ', RR: 'rau răm', DC: 'diếp cá', NG: 'ngò gai', HE: 'hẹ' };

/** Thứ tự xét món khi tìm món gần đủ nguyên liệu nhất (giữ nguyên thứ tự cũ của closestDish). */
export const CLOSEST_ORDER: string[] = [
  'Chè hạt sen nước cốt dừa',
  'Canh chua cá lóc với cơm',
  'Bánh xèo nước cốt dừa, giòn rụm',
  'Cá kho tộ với cơm trắng',
  'Canh chua bông so đũa',
  'Chả cá thác lác chiên giòn',
  'Bánh tét lá chuối',
  'Ốc len xào dừa',
  'Tôm càng nướng muối ớt',
  'Ổi chấm muối ớt',
  'Chùm ruột chấm muối ớt',
  'Nước mía đá',
  'Nước tắc đá',
  'Sinh tố mãng cầu',
  'Sinh tố bơ',
  'Nước rau má',
  'Nước chanh dây',
  'Chè lá dứa',
  'Cá kho ớt hiểm',
  'Cá kho sả ớt',
  'Cá nướng lá lốt',
  'Canh măng chua',
  'Canh bí đỏ nấu cá',
  'Canh mướp nấu cá',
  'Canh đậu bắp nấu cá',
  'Canh khổ qua nấu cá',
  'Gỏi rau càng cua',
  'Canh bồ ngót nấu tôm',
  'Canh chua dọc mùng nấu cá',
  'Canh chua lá giang nấu cá',
  'Cá nướng húng quế',
  'Cá hấp tía tô',
  'Canh chua cá rau ngổ',
  'Canh chua cá rau răm',
  'Gỏi cá diếp cá',
  'Canh chua cá ngò gai',
  'Canh hẹ nấu cá',
  'Cá kho gừng',
  'Hạt điều rang muối',
  'Canh chua cá cóc',
  'Canh chua cá nấu me',
  'Cá kho khế',
  'Bánh ít lá gai',
  'Xôi gấc',
  'Canh bầu nấu cá',
  'Cá kho nghệ',
  'Lẩu cá kèo rau đắng',
  'Rau muống xào tỏi với cơm',
  'Cháo trứng nóng',
  'Cơm nấu nước dừa',
  'Chè chuối chưng nước cốt dừa',
  'Cá nướng trui',
  'Rau muống luộc chấm mắm',
  'Trứng luộc',
];

const DISH_BY_NAME: Record<string, DishDef> = Object.fromEntries(DISHES.map((d) => [d.name, d]));

function canCook(have: Record<string, number>, dish: DishDef): boolean {
  return Object.entries(dish.use).every(([key, need]) => (have[key] ?? 0) >= (need ?? 0));
}

/**
 * Audit 2.6 (cach 1: buff theo nhom mon): moi nhom mon co 1 buff dem rieng co y
 * nghia — khong con ~30 mon chi khac nhau 2 con so belly/hp. Buff chi co tac
 * dung trong dem cua ngay nau (het dem la het, xem dishBuffNight o game.ts).
 * Nhom xet theo ten mon: Canh -> khang so, Ca kho -> +dmg, Ca nuong/Lau/Ca hap/
 * Cha ca -> +toc chay, Che/Nuoc/Sinh to -> chiu don tot hon, Goi -> Hon roi
 * nhieu hon. Banh/Xoi/Com/Chao/Trung/Rau luoc giu nguyen belly/hp/cool/calm
 * rieng (chung von da khac nhau ro, khong phai nhom ban sao).
 */
export interface DishBuff {
  /** Nhan ngan cho prompt bep. */
  tag: string;
  /** Mo ta day du cho thong bao khi nau xong. */
  label: string;
  /** Hieu qua gop vao nightBlessingEffects() (chi dung cac truong *Mult). */
  effects: Partial<BlessingEffects>;
}

export function dishBuffFor(dish: DishDef): DishBuff | null {
  const n = dish.name;
  if (n.startsWith('Canh')) return { tag: 'kháng sợ đêm nay', label: 'Canh nóng hổi: sợ tăng chậm 30% đêm nay', effects: { fearMult: 0.7 } };
  if (n.startsWith('Cá kho')) return { tag: '+10% sát thương đêm nay', label: 'Cá kho đậm đà: sát thương +10% đêm nay', effects: { damageMult: 1.1 } };
  if (n.startsWith('Cá nướng') || n.startsWith('Lẩu') || n.startsWith('Cá hấp') || n.startsWith('Chả cá')) return { tag: '+10% tốc chạy đêm nay', label: 'Ăn nóng hổi: chạy nhanh hơn 10% đêm nay', effects: { moveSpeedMult: 1.1 } };
  if (n.startsWith('Chè') || n.startsWith('Nước') || n.startsWith('Sinh tố')) return { tag: 'chịu đòn tốt hơn đêm nay', label: 'Ăn ngọt mát người: sát thương nhận -10% đêm nay', effects: { dmgTakenMult: 0.9 } };
  if (n.startsWith('Gỏi')) return { tag: '+20% Hồn rơi đêm nay', label: 'Gỏi tươi tỉnh táo: Hồn rơi +20% đêm nay', effects: { honMult: 1.2 } };
  // Farm P5 (plan muc 4.2): 'Com ga'/'Com trung' khong khop tien to nhom
  // cu nao -> them nhanh rieng (Com ga +10% dmg, Com trung +20% Hon, 1 dem).
  // Canh rau khong can nhanh rieng: 'Canh' -> khang so 30% (plan cu ghi
  // 20% la sai, P0.4 — moi mon Canh deu 0.7).
  if (n.startsWith('Cơm gà')) return { tag: '+10% sát thương đêm nay', label: 'Cơm gà chắc bụng: sát thương +10% đêm nay', effects: { damageMult: 1.1 } };
  if (n.startsWith('Cơm trứng')) return { tag: '+20% Hồn rơi đêm nay', label: 'Cơm trứng bùi béo: Hồn rơi +20% đêm nay', effects: { honMult: 1.2 } };
  return null;
}

/** Món ngon nhất nấu được với nguyên liệu đang có (món đầu tiên đủ trong DISHES). */
export function bestDishDef(have: Record<string, number>): DishDef | null {
  return DISHES.find((d) => canCook(have, d)) ?? null;
}

/** Món nấu được thứ hai (sau món ngon nhất), để prompt bếp hiện thêm. */
export function secondDishName(have: Record<string, number>): string | null {
  const cooked = DISHES.filter((d) => canCook(have, d));
  return cooked[1]?.name ?? null;
}

/** Món đang chọn nấu được tối đa mấy lần với nguyên liệu đang có. */
export function dishCountDef(have: Record<string, number>, dish: { use: Partial<Record<string, number>> }): number {
  let n = Infinity;
  for (const [key, need] of Object.entries(dish.use)) {
    n = Math.min(n, Math.floor((have[key] ?? 0) / (need ?? 1)));
  }
  return n === Infinity ? 0 : n;
}

/** Món gần đủ nguyên liệu nhất khi bếp trống: tên + món thiếu, để prompt chỉ đường. */
export function closestDishDef(have: Record<string, number>): { name: string; missing: string } | null {
  let best: { name: string; missing: string } | null = null;
  let bestMiss = Infinity;
  for (const name of CLOSEST_ORDER) {
    const r = DISH_BY_NAME[name];
    let miss = 0;
    const parts: string[] = [];
    for (const [key, n] of Object.entries(r.use)) {
      const short = Math.max(0, (n ?? 0) - (have[key] ?? 0));
      miss += short;
      if (short > 0) parts.push(`${short} ${INGREDIENT_LABELS[key]}`);
    }
    if (miss > 0 && miss < bestMiss) {
      bestMiss = miss;
      best = { name: r.name, missing: parts.join(', ') };
    }
  }
  return best;
}
