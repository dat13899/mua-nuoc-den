// GĐ7: mô phỏng Monte Carlo cân bằng big update — KHÔNG nằm trong chuỗi check.
// Đo bằng SỐ THẬT từ src/: số quái đêm (spawner.ts), tỉ lệ loại quái + elite,
// Hồn/quái (bigupdate.ts + rogue_night.ts), tiền rơi/quái (zombie.ts), giá công
// trình + Hồn mở khóa (bigupdate.ts), gỗ/đá (chặt 3/ngày + ghe chợ 1 bó/ngày).
// Chạy: node --import ./scripts/ts-resolve.mjs scripts/sim_gd7_balance.ts
import {
  PERSISTENT_BUILD_COSTS,
  escalatedBuildCash,
  VILLAGE_LEVEL_VALUES,
  STRUCTURE_VALUE,
  ROGUE_GUN_COSTS,
  ROGUE_CHARM_DEFS,
  ROGUE_DOG_DEFS,
  rogueHonForKill,
  rogueKillKind,
  NIGHT_SURVIVAL_HON,
} from '../src/bigupdate';
import { nightCountMult, honForKill, NIGHT_EVENT_EFFECTS } from '../src/rogue_night';

// --- RNG có hạt giống (ổn định giữa các lần chạy) ---
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Số quái mỗi đêm (spawner.ts, độ khó STANDARD, map sông) ---
// base [18,30,42] x he so dem song [2.3,1.25,1.05] x nightCountMult x he so su kien.
// Audit 1.4: he so dem 2 lam muot 1,5 -> 1,25.
const BASE = [18, 30, 42];
const NIGHT_MULT = [2.3, 1.25, 0.85]; // H7 3.2: dem 3 1.05 -> 0.85 (dong bo voi spawner.ts)
const EVENTS = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'] as const;

// Tỉ lệ loại quái theo đêm (spawner.ts roll) + tiền rơi (zombie.ts cashValue).
// [loại, tỉ lệ, cash]
const MIX: [string, number, number][][] = [
  [['RUNNER', 0.32, 15], ['WALKER', 0.68, 10]],
  [['TANK', 0.06, 40], ['STALKER', 0.08, 30], ['RUNNER', 0.28, 15], ['WALKER', 0.58, 10]],
  [['TANK', 0.12, 40], ['SPITTER', 0.12, 25], ['STALKER', 0.12, 30], ['RUNNER', 0.2, 15], ['WALKER', 0.44, 10]],
];
const ELITE_CHANCE = [0, 0.05, 0.075]; // wave 1/2/3

function rollType(wave: number, rnd: () => number): { type: string; cash: number; elite: boolean } {
  const mix = MIX[wave - 1];
  let r = rnd();
  let pick = mix[mix.length - 1];
  for (const m of mix) { if (r < m[1]) { pick = m; break; } r -= m[1]; }
  const [type, , cash] = pick;
  const elite = ELITE_CHANCE[wave - 1] > 0 && rnd() < ELITE_CHANCE[wave - 1] &&
    (type === 'TANK' || type === 'WALKER' || type === 'RUNNER');
  return { type, cash, elite };
}

// Một đêm: trả { souls, cash } theo tỉ lệ giết killRate.
// Audit 2.3: đêm nào sống sót tới bình minh thì +NIGHT_SURVIVAL_HON Hồn sàn.
function simulateNight(wave: number, killRate: number, danger: number, rnd: () => number, survived: boolean = false) {
  const ev = EVENTS[Math.floor(rnd() * EVENTS.length)];
  const eff = NIGHT_EVENT_EFFECTS[ev];
  let n = Math.round(BASE[wave - 1]);
  n = Math.round(n * NIGHT_MULT[wave - 1]);
  n = Math.round(n * nightCountMult(wave));
  n = Math.max(1, Math.round(n * eff.countMult));
  // Audit 1.4: dem 1 co boss nho (~600 mau) roi nhu boss thuong (20 Hon, $240).
  const isBossNight = wave === 3 || wave === 1;
  let souls = survived ? NIGHT_SURVIVAL_HON : 0, cash = 0;
  for (let i = 0; i < n; i++) {
    if (rnd() > killRate) continue; // không giết được con này
    if (isBossNight && i === 0) { // trùm đêm 3 (thay 1 quái thường)
      souls += honForKill(rogueHonForKill('boss'), danger, ev === 'TRANG_MAU', 1);
      cash += 240 * (ev === 'TRANG_MAU' ? 2 : 1);
      continue;
    }
    const { type, cash: cv, elite } = rollType(wave, rnd);
    const kind = rogueKillKind(type, elite ? 'SHOCK' : 'NONE', false);
    souls += honForKill(rogueHonForKill(kind), danger, ev === 'TRANG_MAU', 1);
    cash += cv * (elite ? 2 : 1) * (ev === 'TRANG_MAU' ? 2 : 1);
  }
  return { souls, cash, ev };
}

// --- Kinh tế làng: gỗ/ngày = chặt (2 đa + 1 đước = 3) + ghe chợ 1 bó.
// BUNDLE_WOOD: số gỗ trong 1 bó chợ ($10). Chặt mỗi cây 1 lần/ngày.
export const BUNDLE_WOOD = 8; // GĐ7: bó gỗ chợ +5 -> +8 (đọc từ game.ts, sửa ở đây nếu đổi lại)
const CHOP_WOOD_PER_DAY = 3;
const DAY_CASH = 50; // thu nhập ban ngày (câu cá/nhiệm vụ/trò chơi) — xem nhạy ở cuối

interface BuildState {
  cash: number; wood: number; stone: number;
  kinds: Record<string, number>; // VillageStructureKind -> số lượng
  value: number; level: number;
  wallNight: number; towerNight: number;
}
const KIND_OF: Record<string, string> = {
  RAO: 'TUONG_GO', TUONG: 'TUONG_GO', CHONG: 'BAY_CHONG', PHAO: 'BAY_NO',
  THAP: 'THAP_CANH', CHOI: 'THAP_CANH', DEN: 'DEN_LONG', AO_CA: 'VUON_LANG',
  TO_ONG: 'VUON_LANG', TUONG_DA: 'TUONG_DA', NHA_DAN: 'NHA_DAN', KHO: 'KHO', GIENG: 'GIENG',
};
const CAP_L1: Record<string, number> = { DEN_LONG: 6, NHA_DAN: 3, TUONG_GO: 6, BAY_CHONG: 8 };
function levelFor(v: number) { return v >= VILLAGE_LEVEL_VALUES[2] ? 3 : v >= VILLAGE_LEVEL_VALUES[1] ? 2 : 1; }

function tryBuild(st: BuildState, build: keyof typeof PERSISTENT_BUILD_COSTS): boolean {
  const c = PERSISTENT_BUILD_COSTS[build];
  const kind = KIND_OF[build];
  const cap = CAP_L1[kind] ?? 99;
  if ((st.kinds[kind] ?? 0) >= cap && st.level === 1) return false;
  // GĐ7 B3: giá $ leo +10% mỗi cái cùng loại đã xây (gỗ/đá giữ nguyên).
  const cash = escalatedBuildCash(c.cash, st.kinds[kind] ?? 0);
  if (st.cash < cash || st.wood < c.wood || st.stone < c.stone) return false;
  st.cash -= cash; st.wood -= c.wood; st.stone -= c.stone;
  st.kinds[kind] = (st.kinds[kind] ?? 0) + 1;
  st.value += STRUCTURE_VALUE[kind as keyof typeof STRUCTURE_VALUE];
  st.level = levelFor(st.value);
  return true;
}

// Một ngày: chặt + mua bó gỗ + thu nhập ngày + xây theo thứ tự ưu tiên.
// Trả về đêm (tính từ đầu, xuyên các run) mà tường/tháp đầu tiên được xây.
function simulateDay(st: BuildState, nightIndex: number, dayCash: number): void {
  st.wood += CHOP_WOOD_PER_DAY;
  if (st.cash >= 10) { st.cash -= 10; st.wood += BUNDLE_WOOD; } // ghe bó gỗ $10
  st.cash += dayCash;
  // Ưu tiên: tường gỗ đầu tiên -> lên cấp 2 với ÍT GỖ NHẤT (2 nhà dân = 20 gỗ,
  // $200, rẻ gỗ nhất; đèn $/gỗ cao nhưng tốn 12 gỗ cho 6 cái nên chậm hơn) ->
  // tháp canh ngay khi đủ cấp 2. Không xây đèn/tường làm "độn" — để dành gỗ.
  if (!st.wallNight && tryBuild(st, 'TUONG')) st.wallNight = nightIndex;
  while (st.level < 2) {
    if ((st.kinds['NHA_DAN'] ?? 0) < 2 && tryBuild(st, 'NHA_DAN')) continue;
    break; // chưa đủ gỗ/tiền cho nhà dân -> để dành, không phí gỗ
  }
  if (st.level >= 2 && !st.towerNight && tryBuild(st, 'THAP')) st.towerNight = nightIndex;
}

export interface Archetype { name: string; killRate: number; surviveNights: number; }
export const ARCHETYPES: Archetype[] = [
  { name: 'moi (chet dem 1, giet 50%)', killRate: 0.5, surviveNights: 0 },
  { name: 'dang-len (chet dem 2, giet 70%)', killRate: 0.7, surviveNights: 1 },
  { name: 'kha (chet dem 3, giet 80%)', killRate: 0.8, surviveNights: 2 },
  { name: 'gioi (qua het 3 dem, giet 100%)', killRate: 1.0, surviveNights: 3 },
];

const CHEAPEST_GUN = Math.min(...Object.values(ROGUE_GUN_COSTS));
const CHEAPEST_CHARM = Math.min(...Object.values(ROGUE_CHARM_DEFS).map((d) => d.cost));
const CHEAPEST_DOG = Math.min(...Object.values(ROGUE_DOG_DEFS).map((d) => d.cost));

function runSim(seed: number, iters: number, dayCash: number) {
  console.log(`\n== GĐ7 sim: ${iters} lan choi x ${ARCHETYPES.length} kieu nguoi choi, thu nhap ngay $${dayCash}, bo go ${BUNDLE_WOOD} go/$10 ==`);
  console.log(`Gia mo khoa hien tai: sung re nhat ${CHEAPEST_GUN} Hon, bua re nhat ${CHEAPEST_CHARM} Hon, cho re nhat ${CHEAPEST_DOG} Hon.`);
  console.log(`Cap lang 2 can gia tri $${VILLAGE_LEVEL_VALUES[1]}; tuong go $${PERSISTENT_BUILD_COSTS.TUONG.cash}+${PERSISTENT_BUILD_COSTS.TUONG.wood} go; thap $${PERSISTENT_BUILD_COSTS.THAP.cash}+${PERSISTENT_BUILD_COSTS.THAP.wood} go (can cap 2).`);
  for (const a of ARCHETYPES) {
    let soulsSum = 0, cashSum = 0, wallN: number[] = [], towerN: number[] = [];
    let runsToCharm: number[] = [], runsToGun: number[] = [];
    for (let it = 0; it < iters; it++) {
      const rnd = mulberry32(seed * 100003 + it * 7919);
      // Mô phỏng tối đa 6 run liên tiếp: làng + Hồn + 50% tiền giữ lại qua run.
      const st: BuildState = { cash: 60, wood: 0, stone: 0, kinds: {}, value: 0, level: 1, wallNight: 0, towerNight: 0 };
      let hon = 0, firstRunSouls = 0, firstRunCash = 0, nights = 0, keptCash = 0;
      let rCharm = -1, rGun = -1;
      for (let run = 1; run <= 6; run++) {
        st.cash = Math.max(60, keptCash); // giữ 50% tiền: run mới bắt đầu với max($60, 50% tiền cuối run trước)
        let runSouls = 0, runCash = 0;
        for (let night = 1; night <= 3; night++) {
          nights++;
          simulateDay(st, nights, dayCash);
          const { souls, cash } = simulateNight(night, a.killRate, run - 1, rnd, night <= a.surviveNights);
          runSouls += souls; runCash += cash; hon += souls;
          st.cash += cash; // tiền rơi từ quái đêm về túi sáng hôm sau
          if (night > a.surviveNights) break; // chết đêm này, run kết thúc
        }
        keptCash = Math.floor(st.cash / 2); // cuối run: ghi 50% tiền còn lại cho run sau
        if (run === 1) { firstRunSouls = runSouls; firstRunCash = runCash; }
        if (rCharm < 0 && hon >= CHEAPEST_CHARM) rCharm = run;
        if (rGun < 0 && hon >= CHEAPEST_GUN) rGun = run;
        if (st.towerNight > 0 && rGun > 0 && rCharm > 0) break;
        if (run === 6) break;
      }
      soulsSum += firstRunSouls; cashSum += firstRunCash;
      wallN.push(st.wallNight); towerN.push(st.towerNight);
      runsToCharm.push(rCharm); runsToGun.push(rGun);
    }
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
    const fmtN = (xs: number[]) => xs.every((x) => x === 0) ? 'chua xay sau 6 run' : `ngay ${med(xs)} (tb ${avg(xs).toFixed(1)})`;
    console.log(`\n[${a.name}]`);
    console.log(`  Hon/run dau: tb ${(soulsSum / iters).toFixed(0)} | tien dem/run dau: tb $${(cashSum / iters).toFixed(0)}`);
    console.log(`  Tuong go dau tien: ${fmtN(wallN)} | Thap canh dau tien: ${fmtN(towerN)}`);
    console.log(`  So run de mo bua re nhat (${CHEAPEST_CHARM} Hon): tb ${avg(runsToCharm.map((x) => (x < 0 ? 7 : x))).toFixed(1)} | sung re nhat (${CHEAPEST_GUN} Hon): tb ${avg(runsToGun.map((x) => (x < 0 ? 7 : x))).toFixed(1)} (7 = chua mo sau 6 run)`);
  }
}

runSim(12345, 400, DAY_CASH);
