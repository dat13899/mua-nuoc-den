// Nhờ việc: every morning two villagers ask for a small favour that pulls you into one of the
// village's systems (the paddies, the fish traps, the tombs, the market, the ducks, the night fight).
// Finish one before the next dawn and they pay you back.

export type RequestKind = 'HARVEST' | 'FISH' | 'TOMB' | 'MARKET' | 'CRATE' | 'KILLS' | 'DUCKS' | 'STRANGER';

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
}

const TEMPLATES: Omit<VillageRequest, 'progress' | 'done'>[] = [
  { kind: 'HARVEST', who: 'Bà Tư', text: 'gặt giùm 2 ô lúa', goal: 2, reward: { cash: 30, res: 'DUA', resN: 2 } },
  { kind: 'FISH', who: 'Ông Năm', text: 'thèm cá, dỡ lờ hay giật cần 2 lần', goal: 2, reward: { cash: 25, res: 'TRE', resN: 3 } },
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
  { kind: 'FISH', who: 'Ông Năm', text: 'câu hay dỡ lờ 3 lần — chuỗi 2/3: cá khô để dành đi xa', goal: 3, reward: { cash: 80, res: 'TRE', resN: 3 } },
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
