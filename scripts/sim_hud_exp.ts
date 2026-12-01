// H6: mo phong Monte Carlo he EXP moi — KHONG nam trong chuoi check.
// Dung SO THAT tu src/: so quai dem (spawner.ts, giong sim_gd7_balance.ts),
// tien roi/quai (zombie.ts cashValue -> EXP = max(2, cash*0.6)), duong cong
// that cua class Character (src/character.ts: need = 150 + 75*(L-1)).
// Cac nguon khong co counter that trong game duoc mo hinh theo gia dinh GHI RO
// o duoi (nho viec/deed/nhat ky/manh ban do/thanh tich) — muc tieu la kiem
// chung trung vi cap cuoi run 5-7 + Hon tu cap 5 khong pha kinh te Hon.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/sim_hud_exp.ts
import { Character } from '../src/character';
import { nightCountMult, NIGHT_EVENT_EFFECTS } from '../src/rogue_night';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Mo hinh dem: giong het sim_gd7_balance.ts (BASE x NIGHT_MULT x nightCountMult x su kien) ---
const BASE = [18, 30, 42];
const NIGHT_MULT = [2.3, 1.25, 1.05];
const EVENTS = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'] as const;
// [loai, ti le, cashValue (zombie.ts)] — EXP = max(2, cash*0.6): Walker 6, Runner 9,
// Exploder 13, Spitter 15, Stalker 18, Tank 24, Summoner 33, Boss 144.
const MIX: [string, number, number][][] = [
  [['RUNNER', 0.32, 15], ['WALKER', 0.68, 10]],
  [['TANK', 0.06, 40], ['STALKER', 0.08, 30], ['RUNNER', 0.28, 15], ['WALKER', 0.58, 10]],
  [['TANK', 0.12, 40], ['SPITTER', 0.12, 25], ['STALKER', 0.12, 30], ['RUNNER', 0.2, 15], ['WALKER', 0.44, 10]],
];
const ELITE_CHANCE = [0, 0.05, 0.075];
function rollType(wave: number, rnd: () => number): { cash: number; elite: boolean } {
  const mix = MIX[wave - 1];
  let r = rnd();
  let pick = mix[mix.length - 1];
  for (const m of mix) { if (r < m[1]) { pick = m; break; } r -= m[1]; }
  return { cash: pick[2], elite: ELITE_CHANCE[wave - 1] > 0 && rnd() < ELITE_CHANCE[wave - 1] };
}

interface Archetype { name: string; killRate: number; surviveNights: number; dareWin: number; reqRate: number; }
const ARCHETYPES: Archetype[] = [
  { name: 'moi (chet dem 1, giet 50%)', killRate: 0.5, surviveNights: 0, dareWin: 0.4, reqRate: 0.5 },
  { name: 'dang-len (chet dem 2, giet 70%)', killRate: 0.7, surviveNights: 1, dareWin: 0.6, reqRate: 0.7 },
  { name: 'kha (chet dem 3, giet 80%)', killRate: 0.8, surviveNights: 2, dareWin: 0.75, reqRate: 0.8 },
  { name: 'gioi (qua het 3 dem, giet 100%)', killRate: 1.0, surviveNights: 3, dareWin: 0.9, reqRate: 1.0 },
];

interface RunResult {
  level: number; totalXp: number; honFromLevels: number;
  xpKill: number; xpDawn: number; xpDare: number; xpReq: number;
  xpDeed: number; xpJournal: number; xpMap: number; xpAch: number; xpChapter: number;
}

function simulateRun(a: Archetype, rnd: () => number): RunResult {
  const c = new Character();
  const r: RunResult = {
    level: 1, totalXp: 0, honFromLevels: 0,
    xpKill: 0, xpDawn: 0, xpDare: 0, xpReq: 0,
    xpDeed: 0, xpJournal: 0, xpMap: 0, xpAch: 0, xpChapter: 0,
  };
  // gain() that — giong Game.gainXp: theo doi cap truoc/sau de tinh Hon cap 5.
  const gain = (n: number, bucket: keyof RunResult) => {
    const before = c.level;
    c.gain(Math.round(n));
    (r as Record<string, number>)[bucket] += Math.round(n);
    r.totalXp += Math.round(n);
    for (let lv = before + 1; lv <= c.level; lv++) if (lv % 5 === 0) r.honFromLevels += 10;
  };
  let mapPieces = 0;
  for (let night = 1; night <= 3; night++) {
    // --- Dem: giet quai (chi tinh quai giet duoc theo killRate) ---
    const ev = EVENTS[Math.floor(rnd() * EVENTS.length)];
    const eff = NIGHT_EVENT_EFFECTS[ev];
    let n = Math.round(BASE[night - 1]);
    n = Math.round(n * NIGHT_MULT[night - 1]);
    n = Math.round(n * nightCountMult(night));
    n = Math.max(1, Math.round(n * eff.countMult));
    const isBossNight = night === 3 || night === 1;
    for (let i = 0; i < n; i++) {
      if (rnd() > a.killRate) continue;
      if (isBossNight && i === 0) { gain(144, 'xpKill'); continue; } // boss: cash 240 -> EXP 144
      const { cash } = rollType(night, rnd);
      gain(Math.max(2, cash * 0.6), 'xpKill');
      // Manh ban do: 3%/quai dem (game.ts), toi da 3/run.
      if (mapPieces < 3 && rnd() < 0.03) { mapPieces++; gain(30, 'xpMap'); }
    }
    const survived = night <= a.surviveNights;
    // --- Binh minh + dare (chi khi song sot toi sang) ---
    if (survived) {
      gain(50 + night * 15, 'xpDawn');
      if (rnd() < a.dareWin) gain(60 + night * 10, 'xpDare');
    }
    // --- Nho viec: gia dinh 2-3 viec/ngay, hoan thanh theo reqRate (khong co counter that) ---
    const reqs = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < reqs; i++) if (rnd() < a.reqRate) gain(25, 'xpReq');
    // --- Deed: gia dinh 0-1 viec tot/ngay (cuu nguoi, day hoc, chua benh...) ---
    if (rnd() < 0.7) gain(20, 'xpDeed');
    if (night > a.surviveNights) break; // chet dem nay, run ket thuc
  }
  // --- Cuoi run: chuong (+150 neu qua het 3 dem), nhat ky, thanh tich ---
  if (a.surviveNights >= 3) gain(150, 'xpChapter');
  const pages = 1 + Math.floor(rnd() * 3); // gia dinh 1-3 trang nhat ky moi/run
  gain(pages * 15, 'xpJournal');
  const achs = Math.floor(rnd() * 3); // gia dinh 0-2 thanh tich moi/run
  gain(achs * 50, 'xpAch');
  r.level = c.level;
  return r;
}

function runSim(seed: number, iters: number) {
  console.log(`\n== H6 sim EXP: ${iters} run x ${ARCHETYPES.length} kieu nguoi choi, xpRank 0 (khong nang cap meta) ==`);
  console.log('Duong cong that: need(L)=150+75*(L-1) — tich luy toi cap 6: 1500 EXP, cap 7: 2025 EXP.');
  const med = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const avg = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
  for (const a of ARCHETYPES) {
    const runs: RunResult[] = [];
    for (let it = 0; it < iters; it++) runs.push(simulateRun(a, mulberry32(seed * 100003 + it * 7919)));
    const levels = runs.map((x) => x.level);
    const xps = runs.map((x) => x.totalXp);
    const hons = runs.map((x) => x.honFromLevels);
    console.log(`\n[${a.name}]`);
    console.log(`  Cap cuoi run: trung vi ${med(levels)} (tb ${avg(levels).toFixed(1)}, min ${Math.min(...levels)}, max ${Math.max(...levels)})`);
    console.log(`  Tong EXP/run: trung vi ${med(xps)} (tb ${avg(xps).toFixed(0)})`);
    console.log(`  Hon tu cap 5: tb ${avg(hons).toFixed(1)}/run (so voi Hon/run 38-377 o sim GĐ7)`);
    console.log(`  Phan bo EXP tb: giet ${avg(runs.map((x) => x.xpKill)).toFixed(0)} | binh minh ${avg(runs.map((x) => x.xpDawn)).toFixed(0)} | dare ${avg(runs.map((x) => x.xpDare)).toFixed(0)} | nho viec ${avg(runs.map((x) => x.xpReq)).toFixed(0)} | deed ${avg(runs.map((x) => x.xpDeed)).toFixed(0)} | nhat ky ${avg(runs.map((x) => x.xpJournal)).toFixed(0)} | ban do ${avg(runs.map((x) => x.xpMap)).toFixed(0)} | thanh tich ${avg(runs.map((x) => x.xpAch)).toFixed(0)} | chuong ${avg(runs.map((x) => x.xpChapter)).toFixed(0)}`);
  }
}

runSim(12345, 400);
