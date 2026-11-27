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

export function rollRequests(available: (k: RequestKind) => boolean): VillageRequest[] {
  const pool = TEMPLATES.filter((t) => available(t.kind));
  const out: VillageRequest[] = [];
  while (out.length < 2 && pool.length) {
    const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    out.push({ ...t, progress: 0, done: false });
  }
  return out;
}
