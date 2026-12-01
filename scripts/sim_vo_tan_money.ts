// Sim tien M6 — mo rong sim_audit_214 sang vo tan (dem 1..N).
// Cau hoi: sink 1 lan Ben Phu $300 (dem 5) + Mieu Hoang $500 (dem 20) co hut
// duoc thang du cua nguoi gioi (H7: +$875/run 3 dem) khong?
// So that, khong doan:
// - count dem: voTanCount(w, PROPOSED_PARAMS) — V1, khop spawner that (41..763 dem 1-15).
// - cash/kill: dem 1-3 dung MIX cua sim_audit_214 (tb $11,6/$17,9/$18,8),
//   dem >=4 dung MIX_END cua sim_vo_tan (tb $24,11); cashValue zombie.ts that;
//   elite x2 (eliteChance nhu sim pool); boss 240 dem %3 (luat game that).
// - V4-M6: tien roi nhan cashDropDecay(dem) = 1 (dem <= 5), (5/dem)^2.75 (sau do)
//   — dung ham cua game (src/cash_decay.ts); tui bac (hasPurse: 1/15 kill khong
//   phai boss, $20-39, tb $29,5) cung nhan decay, khong nhan NIGHT_CASH_MULT.
//   Sim cu chua mo hinh tui bac nen danh gia thap thu nhap that ~$24k o dem 20 —
//   baseline moi (co purse) la so trung thuc de so sanh truoc/sau.
// - NIGHT_CASH_MULT doc tu game.ts (0.5); su kien dem lay mau Monte Carlo nhu
//   sim_audit_214 (6 su kien, TRANG_MAU count x1.5 + cash x2, DEM_YEN count x0.7).
// - thu ngay $50/ngay (mo hinh H7); dan 2,5 vien/kill x $60/90; sua $60/dem.
// - sink 1 lan/run: Ben Phu $300 neu song toi dem 5, Mieu $500 neu song toi dem 20.
// - faucet mieu: cung 10 Hon -> $60, 1 lan/ngay tu dem 20 (Hon thua hang tram/dem
//   o wave cao nen cung duoc moi ngay — tinh rieng de thay no tra lai bao nhieu).
// - GIOI HAN MO HINH (noi thang): sim gia dinh NHAT 100% tien roi quai. That ra
//   tien roi tren dat, nguoi choi khong nhat het — nhat cang it o wave cao vi quai
//   dong. Nen so sim la CAN TREN cua thu nhap. Ket luan M6 chi vung neu no dung
//   o moi ti le nhat: bang duoi in them ti le nhat 50%/25% de kiem.
// Chay: npx tsx scripts/sim_vo_tan_money.ts
import fs from 'node:fs';
import { voTanCount, PROPOSED_PARAMS } from './sim_vo_tan';
import { NIGHT_EVENT_EFFECTS } from '../src/rogue_night';
import { cashDropDecay } from '../src/cash_decay';
import type { NightEvent } from '../src/night_omens';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const cashMultMatch = /const NIGHT_CASH_MULT = ([0-9.]+);/.exec(gameSrc);
export const NIGHT_CASH_MULT = cashMultMatch ? Number(cashMultMatch[1]) : 1;

// cashValue that (zombie.ts): SUMMONER 55, TANK 40, EXPLODER 22, SPITTER 25,
// STALKER 30, RUNNER 15, WALKER 10; BOSS 240.
const MIX_EARLY: [number, number][][] = [
  [[0.32, 15], [0.68, 10]], // dem 1: tb $11,60
  [[0.06, 40], [0.08, 30], [0.28, 15], [0.58, 10]], // dem 2: tb $17,90
  [[0.12, 40], [0.12, 25], [0.12, 30], [0.2, 15], [0.44, 10]], // dem 3: tb $18,80
];
const MIX_END: [number, number][] = [
  [0.08, 55], [0.12, 40], [0.13, 22], [0.13, 25], [0.12, 30], [0.2, 15], [0.22, 10],
]; // dem >=4: tb $24,11
function avgCashPerKill(w: number): number {
  const mix = w <= 3 ? MIX_EARLY[w - 1] : MIX_END;
  return mix.reduce((s, [p, c]) => s + p * c, 0);
}
const ELITE_SHARE = 0.12 + 0.2 + 0.22; // TANK/RUNNER/WALKER nhan affix (nhu sim pool)
const BOSS_CASH = 240;
const DAY_CASH = 50;
const AMMO_PER_KILL = 2.5;
const ROUND_COST = 60 / 90;
const REPAIR_PER_NIGHT = 60;
const BEN_PHU_SINK = 300;
const MIEU_SINK = 500;
const MIEU_OFFER_CASH = 60;

const EVENTS: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MoneyOpts {
  killRate: number; // gioi 1.0, kha 0.8
  withSinks: boolean;
  withMieuOffer: boolean; // cung mieu moi ngay tu dem 20 (+$60/ngay)
  collectRate: number; // ti le nhat tien roi (1.0 = nhat het; <1 = that hon)
}
export interface MoneyResult {
  surviveNights: number;
  nightCash: number;
  dayCash: number;
  ammoCost: number;
  repairCost: number;
  sinks: number;
  faucet: number;
  surplus: number; // = night + day - ammo - repair - sinks + faucet
}

export function voTanMoney(surviveNights: number, opts: MoneyOpts, iters = 400, seed = 4242): MoneyResult {
  const rnd = mulberry32(seed);
  let nightSum = 0;
  for (let it = 0; it < iters; it++) {
    let runCash = 0;
    for (let night = 1; night <= surviveNights; night++) {
      const ev = EVENTS[Math.floor(rnd() * EVENTS.length)];
      const bloodMoon = ev === 'TRANG_MAU';
      const n = Math.max(1, Math.round(voTanCount(night, PROPOSED_PARAMS) * NIGHT_EVENT_EFFECTS[ev].countMult));
      const kills = n * opts.killRate;
      const eliteChance = Math.min(0.18, 0.05 + (night - 2) * 0.025);
      const eliteMult = 1 + eliteChance * ELITE_SHARE * 1.0;
      // V4-M6: dung cashDropDecay(dem) cua game cho ca thuong giet lan boss.
      let cash = kills * avgCashPerKill(night) * eliteMult * (bloodMoon ? 2 : 1) * cashDropDecay(night);
      if (night % 3 === 0) cash += BOSS_CASH * (bloodMoon ? 2 : 1) * cashDropDecay(night); // boss dem (TYRANT/OVERLORD)
      // Tui bac: ky vong (1/15) x $29,5 moi kill, cung suy giam theo dem.
      const purse = kills * (1 / 15) * 29.5 * cashDropDecay(night);
      runCash += (cash * NIGHT_CASH_MULT + purse) * opts.collectRate;
    }
    nightSum += runCash;
  }
  const nightCash = nightSum / iters;
  const dayCash = DAY_CASH * (surviveNights + 1);
  // Tong kill de tinh dan: dung count ky vong (khong event) cho on dinh.
  let totalKills = 0;
  for (let night = 1; night <= surviveNights; night++) totalKills += voTanCount(night, PROPOSED_PARAMS) * opts.killRate;
  const ammoCost = totalKills * AMMO_PER_KILL * ROUND_COST;
  const repairCost = REPAIR_PER_NIGHT * surviveNights;
  const sinks = opts.withSinks ? (surviveNights >= 5 ? BEN_PHU_SINK : 0) + (surviveNights >= 20 ? MIEU_SINK : 0) : 0;
  const faucet = opts.withMieuOffer && surviveNights >= 20 ? MIEU_OFFER_CASH * (surviveNights - 20 + 1) : 0;
  const surplus = nightCash + dayCash - ammoCost - repairCost - sinks + faucet;
  return { surviveNights, nightCash, dayCash, ammoCost, repairCost, sinks, faucet, surplus };
}

function fmt(n: number): string {
  return (n >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
}
function main(): void {
  console.log(`Sim tien M6 (NIGHT_CASH_MULT=${NIGHT_CASH_MULT}, dan $1,67/kill, sua $60/dem, ngay $50/ngay):`);
  console.log('Nguoi GIOI (giet 100%, song toi dem N) — thang du/run, nhat 100% tien roi:');
  for (const n of [3, 5, 10, 15, 20, 30]) {
    const a = voTanMoney(n, { killRate: 1, withSinks: false, withMieuOffer: false, collectRate: 1 });
    const b = voTanMoney(n, { killRate: 1, withSinks: true, withMieuOffer: false, collectRate: 1 });
    const c = voTanMoney(n, { killRate: 1, withSinks: true, withMieuOffer: true, collectRate: 1 });
    console.log(`  dem ${String(n).padStart(2)}: khong sink ${fmt(a.surplus)} | sink ${fmt(b.surplus)} (sink -$${b.sinks}) | sink+cung mieu ${fmt(c.surplus)} (faucet +$${c.faucet})`);
  }
  console.log('Do nhay ti le nhat (dem 20, co sink, khong cung mieu):');
  for (const cr of [1, 0.5, 0.25]) {
    const r = voTanMoney(20, { killRate: 1, withSinks: true, withMieuOffer: false, collectRate: cr });
    console.log(`  nhat ${Math.round(cr * 100)}%: thang du ${fmt(r.surplus)} (tien dem $${Math.round(r.nightCash)})`);
  }
  const k12 = voTanMoney(12, { killRate: 0.8, withSinks: true, withMieuOffer: false, collectRate: 1 });
  console.log(`Nguoi KHA (giet 80%, song toi dem 12, co sink): thang du ${fmt(k12.surplus)} (dem ${Math.round(k12.nightCash)}, dan ${Math.round(k12.ammoCost)})`);
  console.log('Bang thang du day du — gioi (giet 100%) + kha (giet 80%), co sink, khong cung mieu:');
  for (const [label, kr] of [['GIOI', 1], ['KHA', 0.8]] as const) {
    for (const n of [5, 10, 15, 20, 30]) {
      const cells = [1, 0.5, 0.25].map((cr) => `${Math.round(cr * 100)}% ${fmt(voTanMoney(n, { killRate: kr, withSinks: true, withMieuOffer: false, collectRate: cr }).surplus)}`).join(' | ');
      console.log(`  ${label} dem ${String(n).padStart(2)}: ${cells}`);
    }
  }
  // M6 danh gia o ho so chuan "nguoi gioi" (giet 100%, nhat 100%) — muc tieu
  // moi (user chot 2026-12-01): thang du dem 20 <= +$10.000. Muc cu <= +$300/run
  // bo vi khong dat duoc: rieng dem 1-5 da thang du +$6.234 nen muon $300 phai
  // dung kinh te dau run. Do thuc te V4-M6: dem 20 +$8.107, dinh dem 10 +$14.233,
  // dem 30 -$7.524. Cac ti le nhat thap hon in ke de thay do nhay.
  // (Truoc V4-M6, dong nay dung nhat 50% lam dai dien; doi sang 100% vi khi
  // thang du am o ti le thap, phep thu mot phia se tu "dat" vo nghia.)
  const s20a = voTanMoney(20, { killRate: 1, withSinks: true, withMieuOffer: false, collectRate: 1 });
  const s20b = voTanMoney(20, { killRate: 1, withSinks: true, withMieuOffer: false, collectRate: 0.5 });
  const s20c = voTanMoney(20, { killRate: 1, withSinks: true, withMieuOffer: false, collectRate: 0.25 });
  console.log(`\nM6 (muc tieu thang du nguoi gioi <= +$10.000, nhat 100%): dem 20 co sink: 100% = ${fmt(s20a.surplus)} | 50% = ${fmt(s20b.surplus)} | 25% = ${fmt(s20c.surplus)} -> ${s20a.surplus <= 10000 ? 'DAT' : 'CHUA DAT'}`);
}
main();
