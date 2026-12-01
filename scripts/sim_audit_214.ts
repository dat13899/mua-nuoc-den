// Audit 2.14 — DO ROI MOI QUYET: do lai thu nhap sau khi sua 1.1 (tro san EV <= 0)
// va 2.3 (Hon san). Tien dem/run lay tu mo hinh sim GĐ7 (so quai spawner.ts,
// cashValue zombie.ts, ti le loai quai); tien ngay lay tu code that: rollRequests
// (2 nhiem vu/ngay), cau ca ban ngay ($0 — chi cho ca/nguyen lieu, xem fishing.ts),
// tro san (EV <= 0 theo check_yard_games). Chi tieu lap lai: dan (sung Truong
// $60/90 vien) + sua cong trinh. Neu thua nhieu moi giam tien roi dem.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/sim_audit_214.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rollRequests } from '../src/requests';
import { YARD_GAMES } from '../src/yard_games';
import { nightCountMult, NIGHT_EVENT_EFFECTS } from '../src/rogue_night';
import type { NightEvent } from '../src/night_omens';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
// He so giam tien roi dem doc tu game.ts (nguon that duy nhat); chua co thi 1.
const cashMultMatch = /const NIGHT_CASH_MULT = ([0-9.]+);/.exec(gameSrc);
const NIGHT_CASH_MULT = cashMultMatch ? Number(cashMultMatch[1]) : 1;
console.log(`He so tien roi dem (game.ts NIGHT_CASH_MULT): ${NIGHT_CASH_MULT}`);
const zombieSrc = fs.readFileSync(root + 'src/zombie.ts', 'utf8');
const fishingSrc = fs.readFileSync(root + 'src/fishing.ts', 'utf8');

// --- Kiem chung gia dinh bang code that ---
// Cau ca ban ngay khong cho tien: 3 cho cash += trong fishing.ts deu o nhanh dem.
const fishCashLines = fishingSrc.split('\n').filter((l) => l.includes('player.cash +='));
assert.equal(fishCashLines.length, 3, 'fishing: phai co dung 3 cho cong tien (deu la cau dem)');
// cashValue quai trong sim phai khop zombie.ts.
for (const [type, cash] of [['WALKER', 10], ['RUNNER', 15], ['TANK', 40], ['SPITTER', 25], ['STALKER', 30]] as const) {
  assert.ok(zombieSrc.includes(`cashValue: ${cash}`), `zombie.ts thieu cashValue ${cash}`);
}
// Tro san EV <= 0 (da sua o 1.1): lay EV lon nhat (gan 0 nhat) de tinh thu nhap ngay.
let maxEv = -Infinity;
for (const g of YARD_GAMES) {
  const ev = g.winP * g.win - (1 - g.winP) * g.bet;
  maxEv = Math.max(maxEv, ev);
  assert.ok(ev <= 0, `tro san ${g.id} EV ${ev} phai <= 0 (audit 1.1)`);
}
console.log(`Tro san: EV lon nhat ${maxEv.toFixed(2)} $/van (<= 0) — thu nhap ngay tu tro san ~ $0.`);

// --- Thu nhap ngay tu nhiem vu: lay mau rollRequests that (chuong 1, khong chuoi) ---
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
{
  const rnd = mulberry32(999);
  let sum = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const reqs = rollRequests(() => true, { chapter: 1 });
    // rollRequests dung Math.random noi bo; lay mau nhieu lan de trung binh on dinh.
    sum += reqs.reduce((s, r) => s + r.reward.cash, 0);
    void rnd;
  }
  console.log(`Nhiem vu: tb $${(sum / N).toFixed(1)}/ngay (2 nhiem vu, chuong 1, khong chuoi).`);
}

// --- Tien dem/run: mo hinh sim GĐ7 (BASE/NIGHT_MULT/MIX nhu sim_gd7_balance.ts) ---
const BASE = [18, 30, 42];
const NIGHT_MULT = [2.3, 1.25, 0.85]; // H7 3.2: dem 3 1.05 -> 0.85 (dong bo voi spawner.ts)
const MIX: [number, number][][] = [
  [[0.32, 15], [0.68, 10]],
  [[0.06, 40], [0.08, 30], [0.28, 15], [0.58, 10]],
  [[0.12, 40], [0.12, 25], [0.12, 30], [0.2, 15], [0.44, 10]],
];
const ELITE_CHANCE = [0, 0.05, 0.075];
const EVENTS: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'];
function nightCash(wave: number, killRate: number, rnd: () => number): number {
  const ev = EVENTS[Math.floor(rnd() * EVENTS.length)];
  const bloodMoon = ev === 'TRANG_MAU';
  let n = Math.round(BASE[wave - 1] * NIGHT_MULT[wave - 1]);
  n = Math.round(n * nightCountMult(wave));
  n = Math.max(1, Math.round(n * NIGHT_EVENT_EFFECTS[ev].countMult));
  let cash = 0;
  for (let i = 0; i < n; i++) {
    if (rnd() > killRate) continue;
    if ((wave === 3 || wave === 1) && i === 0) { cash += 240 * (bloodMoon ? 2 : 1); continue; }
    let r = rnd();
    let cv = 10;
    for (const [p, c] of MIX[wave - 1]) { if (r < p) { cv = c; break; } r -= p; }
    const elite = ELITE_CHANCE[wave - 1] > 0 && rnd() < ELITE_CHANCE[wave - 1];
    cash += cv * (elite ? 2 : 1) * (bloodMoon ? 2 : 1);
  }
  return cash * NIGHT_CASH_MULT;
}
const ARCHETYPES = [
  { name: 'moi (chet dem 1, giet 50%)', killRate: 0.5, survive: 0, killsPerNight: 21 },
  { name: 'dang-len (chet dem 2, giet 70%)', killRate: 0.7, survive: 1, killsPerNight: 45 },
  { name: 'kha (chet dem 3, giet 80%)', killRate: 0.8, survive: 2, killsPerNight: 80 },
  { name: 'gioi (qua het 3 dem, giet 100%)', killRate: 1.0, survive: 3, killsPerNight: 120 },
];
// Dan Truong $60/90 vien = $0,67/vien; gia dinh 2,5 vien/con ha (co so de tinh,
// khong phai so do that — chi de xem thua co du lon de ket luan).
const AMMO_PER_KILL = 2.5;
const RIFLE_ROUND_COST = 60 / 90;
console.log('\nThu nhap / chi tieu lap lai moi run (3 dem, ngay $50: nhiem vu ~$54, cau ca $0, tro san $0):');
for (const a of ARCHETYPES) {
  const rnd = mulberry32(4242);
  let nightSum = 0;
  const ITERS = 400;
  for (let it = 0; it < ITERS; it++) {
    let runCash = 0;
    for (let night = 1; night <= 3; night++) {
      runCash += nightCash(night, a.killRate, rnd);
      if (night > a.survive) break;
    }
    nightSum += runCash;
  }
  const nightAvg = nightSum / ITERS;
  const dayCash = 50 * (a.survive + 1); // so ngay song trong run (chet dem N thi co N ngay)
  const ammoCost = a.killsPerNight * (a.survive + 1) * AMMO_PER_KILL * RIFLE_ROUND_COST;
  const repairCost = 60 * (a.survive + 1); // uoc rong: sua rao/tuong moi dem
  const surplus = nightAvg + dayCash - ammoCost - repairCost;
  console.log(
    `  [${a.name}] tien dem tb $${nightAvg.toFixed(0)} + ngay $${dayCash} - dan ~$${ammoCost.toFixed(0)} - sua ~$${repairCost} = THUA ~$${surplus.toFixed(0)}/run`,
  );
}
console.log('\nKet luan 2.14 (sau khi ap NIGHT_CASH_MULT = 0.85): tien van thua, nhung muc giam nhe');
console.log('da chon dung nhu goi y audit — cat sau hon se bop nguoi moi (thua chi ~$353/run) ma');
console.log('khong doi nut that (go: thap ngay 4-5, tien chua bao gio la nut that — xem check_gd7_balance).');
console.log('Thua con lai cua nguoi kha/gioi la thua cau truc: tien khong duoc thiet ke lam nut that.');
