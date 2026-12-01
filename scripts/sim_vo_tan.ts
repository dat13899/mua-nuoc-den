// V0: mo phong leo thang vo tan — mo rong sim_hud_h7.ts (3.3).
// Dung SO THAT tu src/: spawner.ts (so quai + hpScale), rogue_night.ts
// (nightCountMult/nightHpMult/dangerHpMult), bigupdate.ts (gia ren goc),
// character.ts (duong cong EXP H6).
// Chay: npx tsx scripts/sim_vo_tan.ts
//        [a] [b] [c] — thu nghiem nhanh 1 phuong an: a=countStep sau wave 10,
//        b=wave dong bang he so mau, c=forgeStep sau lan 8 (mac dinh = de xuat).
// Muc tieu (plan §2): M1 ti le DPS >= 1,0 toi wave 15 (gioi); M2 ti le >= 1,0
// toi wave 12 (kha); M3 pool tang <= +12%/wave sau wave 10.
import fs from 'node:fs';
import { Character } from '../src/character';
import { dangerHpMult, dangerHonMult } from '../src/rogue_night';

// Cong thuc GOC truoc V1 — giu nguyen trong sim de baseline on dinh, khong phu
// thuoc vao rogue_night.ts (V1 se giam toc do tang cua 2 ham nay sau wave 10).
// Game code moi phai cho ra cung so voi voTanCountMult/voTanHpMult o duoi.
function nightCountMult(w: number): number { return 1 + 0.25 * Math.max(0, w - 1); }
function nightHpMult(w: number): number { return 1 + 0.15 * Math.max(0, w - 1); }

const root = new URL('..', import.meta.url).pathname;
const bigSrc = fs.readFileSync(root + 'src/bigupdate.ts', 'utf8');
const FORGE_BASE = Number((/ENDLESS_DMG_BASE_COST = (\d+)/.exec(bigSrc) || [])[1] ?? 500);
const FORGE_STEP = Number((/ENDLESS_DMG_COST_STEP = (\d+)/.exec(bigSrc) || [])[1] ?? 100);
const FORGE_PER = Number((/ENDLESS_DMG_PER_STEP = ([0-9.]+)/.exec(bigSrc) || [])[1] ?? 0.08);

// --- Muc tieu (khoa trong check_vo_tan.ts) ---
export const WAVE_TARGET_GOOD = 15; // M1: gioi qua wave 15
export const WAVE_TARGET_GOOD_STRETCH = 20; // M1 mo rong: ti le >= 0,85 toi wave 20
export const WAVE_TARGET_FAIR = 12; // M2: kha qua wave 12
export const POOL_GROWTH_MAX = 0.12; // M3: pool +<=12%/wave sau wave 10
export const RATIO_MIN_GOOD = 1.0;
export const RATIO_MIN_GOOD_W20 = 0.85;
export const RATIO_MIN_FAIR = 1.0;

// --- Tham so phuong an (a)(b)(c) ---
export interface VoTanParams {
  /** (a) so quai tang them moi wave SAU wave 10 (hien 20) */
  countStepAfter10: number;
  /** (b) wave dong bang he so mau (1+0,1*(w-3)) — Infinity = khong dong bang (hien tai) */
  hpFreezeWave: number;
  /** (c) ren moi lan SAU lan 8 (hien 0,08 = giong truoc lan 8) */
  forgeStepAfter8: number;
  /** (c) gia ren tang them moi lan SAU lan 8 (hien 100) */
  forgeCostStepAfter8: number;
  /** (d) toc do tang cua nightCountMult/nightHpMult SAU wave 10 (1 = nhu cu; 0,5 = cham lai mot nua).
   *  BO SUNG sau V0: (a)+(b)+(c) toi da chi dua ti le wave 15 (gioi) len 0,91 va pool
   *  tang toi da +19,4%/wave — vi nightCountMult (+25%/wave) va nightHpMult (+15%/wave)
   *  mot minh da tao ~+12-13%/wave. Can (d) moi dat M1/M3. Xem bao cao V0. */
  nightGrowthAfter10: number;
}
export const BASELINE_PARAMS: VoTanParams = {
  countStepAfter10: 20, hpFreezeWave: Infinity, forgeStepAfter8: FORGE_PER, forgeCostStepAfter8: FORGE_STEP,
  nightGrowthAfter10: 1,
};
export const PROPOSED_PARAMS: VoTanParams = {
  // So chot V0 (sim la trong tai): (a)=5, (b)=10, (c)=+10%/+50, (d)=0,15.
  // Ket qua sim: gioi w15 1,21 / w20 1,32; kha w12 1,02; M3 max +11,2% (tb +6,0%).
  countStepAfter10: 5, hpFreezeWave: 10, forgeStepAfter8: 0.10, forgeCostStepAfter8: 50,
  nightGrowthAfter10: 0.15,
};

// --- So that (giong het game code, chi doi tham so (a)(b)) ---
const HP: Record<string, number> = { WALKER: 65, RUNNER: 42, TANK: 360, EXPLODER: 82, SPITTER: 72, STALKER: 58, SUMMONER: 155 };
const MIX_END: [string, number][] = [
  ['SUMMONER', 0.08], ['TANK', 0.12], ['EXPLODER', 0.13], ['SPITTER', 0.13],
  ['STALKER', 0.12], ['RUNNER', 0.2], ['WALKER', 0.22],
];
const NIGHT_SECONDS = 144;

export function voTanCount(w: number, p: VoTanParams): number {
  // spawner.ts: base (46+(w-3)*20) x 1,05 (nightMode w>=4) x nightCountMult(w).
  // (a): sau wave 10, base chi +countStepAfter10/wave thay vi +20.
  // (d): sau wave 10, nightCountMult chi tang nightGrowthAfter10 lan toc do cu.
  const base = w <= 10 ? 46 + (w - 3) * 20 : 46 + 7 * 20 + (w - 10) * p.countStepAfter10;
  let n = Math.round(base);
  n = Math.round(n * 1.05);
  n = Math.round(n * voTanCountMult(w, p));
  return n;
}
function voTanCountMult(w: number, p: VoTanParams): number {
  const full = nightCountMult(w);
  if (w <= 10 || p.nightGrowthAfter10 === 1) return full;
  return nightCountMult(10) + (full - nightCountMult(10)) * p.nightGrowthAfter10;
}
function voTanHpMult(w: number, p: VoTanParams): number {
  const full = nightHpMult(w);
  if (w <= 10 || p.nightGrowthAfter10 === 1) return full;
  return nightHpMult(10) + (full - nightHpMult(10)) * p.nightGrowthAfter10;
}
export function voTanHpScale(w: number, p: VoTanParams, danger = 0): number {
  // spawner.ts: (1+max(0,w-3)*0,1) x nightHpMult(w) x dangerHpMult.
  // (b): dong bang thua so dau o wave hpFreezeWave (10 -> 1,7).
  // (d): sau wave 10, nightHpMult chi tang nightGrowthAfter10 lan toc do cu.
  const wEff = Math.min(Math.max(0, w - 3), Math.max(0, p.hpFreezeWave - 3));
  return (1 + wEff * 0.1) * voTanHpMult(w, p) * dangerHpMult(danger, w); // A#9: ham bonus mau danger sau wave 10 nhu spawner
}
export function voTanPool(w: number, p: VoTanParams, danger = 0): number {
  const avgHp = MIX_END.reduce((s, [t, x]) => s + x * HP[t], 0);
  const eliteChance = Math.min(0.18, 0.05 + (w - 2) * 0.025);
  const eliteShare = 0.12 + 0.2 + 0.22;
  const eliteMult = 1 + eliteChance * eliteShare * 0.75;
  const hpScale = voTanHpScale(w, p, danger);
  let pool = voTanCount(w, p) * avgHp * hpScale * eliteMult;
  if (w % 3 === 0) {
    const bossIndex = Math.floor(w / 3);
    pool += 1850 * hpScale * (1 + (bossIndex - 1) * 0.45);
  }
  return Math.round(pool);
}
function forgeCost(forges: number, p: VoTanParams): number {
  return FORGE_BASE + FORGE_STEP * Math.min(forges, 8) + p.forgeCostStepAfter8 * Math.max(0, forges - 8);
}
function forgeMult(forges: number, p: VoTanParams): number {
  return 1 + FORGE_PER * Math.min(forges, 8) + p.forgeStepAfter8 * Math.max(0, forges - 8);
}
function attrMultForLevel(level: number): number {
  const pts = 3 * (level - 1);
  const manh = Math.min(20, pts);
  const lanh = Math.min(15, Math.max(0, pts - 20));
  const hiem = Math.min(15, Math.max(0, pts - 35));
  const crit = 1 + (hiem / 15) * 1.0;
  return (1 + 0.05 * manh) * (1 + 0.03 * lanh) * crit;
}

// --- Kieu nguoi choi (giong sim H7: tich luy Hon/cap TU wave 1) ---
export interface Profile { name: string; baseDps: number; killRate: number; }
export const PROFILES: Profile[] = [
  // 'kha' = nguoi choi co sung Hon tam trung (260 DPS, giua khoang 150-300 cua sung Hon),
  // giet 85% — dinh nghia cho vo tan wave 10+ (da song toi wave 10 nghia la da co sung Hon
  // va cap cao; khong phai 'kha' dem 1-3 cua sim31). V0 ghi nhan: voi ho so kha than trong
  // hon (220 DPS / 80%) thi ti le wave 10 da < 1,0 truoc ca V1 — V1 chi sua sau wave 10
  // nen khong the cuu ho so do; M2 danh gia theo ho so nay.
  { name: 'kha', baseDps: 260, killRate: 0.85 },
  { name: 'gioi', baseDps: 300, killRate: 0.9 },
  { name: 'xuat-sac', baseDps: 380, killRate: 1.0 },
];
export interface SimRow { wave: number; pool: number; growth: number | null; need: number; have: number; ratio: number; level: number; forges: number; }
export function voTanSim(profile: Profile, p: VoTanParams, maxWave = 20, danger = 0): SimRow[] {
  const c = new Character();
  let hon = 0; let forges = 0;
  const rows: SimRow[] = [];
  let prevPool = 0;
  for (let w = 1; w <= maxWave; w++) {
    // Dem 1-3 dung cong thuc that (BASE 18/30/42 x river-mult x nightCountMult);
    // wave >= 4 dung voTanCount — ca 2 deu khong doi o V1 (chi doi sau wave 10).
    const count = w <= 3
      ? Math.round(Math.round([18, 30, 42][w - 1] * (w === 1 ? 2.3 : w === 2 ? 1.25 : 0.85)) * nightCountMult(w))
      : voTanCount(w, p);
    const kills = Math.round(count * profile.killRate);
    const xp = kills * 12 + (50 + w * 15) + 70 + 100;
    c.gain(xp);
    hon += Math.round((Math.round(kills * 1.8) + 20 + (w % 3 === 0 ? 20 : 0)) * dangerHonMult(danger)); // A#9: Hon that nhan dangerHonMult (honForKill)
    let cost = forgeCost(forges, p);
    while (hon >= cost) { hon -= cost; forges++; cost = forgeCost(forges, p); }
    if (w < 10) continue;
    const pool = voTanPool(w, p, danger);
    const need = pool / NIGHT_SECONDS;
    const have = profile.baseDps * attrMultForLevel(c.level) * forgeMult(forges, p);
    rows.push({ wave: w, pool, growth: prevPool ? pool / prevPool - 1 : null, need, have, ratio: have / need, level: c.level, forges });
    prevPool = pool;
  }
  return rows;
}
function wallWave(rows: SimRow[]): number {
  const bad = rows.find((r) => r.ratio < 1);
  return bad ? bad.wave : -1; // -1 = khong co tuong toi maxWave
}
function fmt(n: number): string { return n.toLocaleString('vi-VN'); }

function runSim(label: string, p: VoTanParams): void {
  runSimDanger(label, p, 0);
}

/** A#9: M1-M3 o danger 0/5/10 — in gon ti le wave 12/15/20 + wave tuong dau tien. */
function runSimDanger(label: string, p: VoTanParams, danger: number): void {
  console.log(`\n== ${label} (danger ${danger}) ==`);
  console.log(`   (a) countStep sau w10=${p.countStepAfter10} | (b) dong bang mau o wave ${p.hpFreezeWave} | (c) ren sau lan 8 +${Math.round(p.forgeStepAfter8 * 100)}%/lan, gia +${p.forgeCostStepAfter8}/lan | (d) tang nightMult sau w10 x${p.nightGrowthAfter10}`);
  for (const prof of PROFILES) {
    const rows = voTanSim(prof, p, 20, danger);
    console.log(`  -- ${prof.name} (base ${prof.baseDps} DPS, kill ${Math.round(prof.killRate * 100)}%) — tuong dau tien: wave ${wallWave(rows) === -1 ? 'khong co (toi 20)' : wallWave(rows)} --`);
    for (const r of rows) {
      const g = r.growth === null ? '—' : `+${(r.growth * 100).toFixed(0)}%`;
      console.log(`    wave ${r.wave}: pool ${fmt(r.pool)} (${g}) | can ${r.need.toFixed(0)} DPS | co ${r.have.toFixed(0)} DPS (cap ${r.level}, ren x${r.forges}) | ti le ${r.ratio.toFixed(2)}${r.ratio >= 1 ? '' : '  <-- THIEU'}`);
    }
    const r15 = rows.find((r) => r.wave === 15)!;
    const r20 = rows.find((r) => r.wave === 20)!;
    const r12 = rows.find((r) => r.wave === 12)!;
    const maxGrowth = Math.max(...rows.filter((r) => r.wave > 10).map((r) => r.growth ?? 0));
    const maxGrowthNoBoss = Math.max(...rows.filter((r) => r.wave > 10 && r.wave % 3 !== 0).map((r) => r.growth ?? 0));
    const avgGrowth = Math.pow(r15.pool / rows[0].pool, 1 / 5) - 1; // trung binh hinh hoc wave 10->15
    console.log(`    [${prof.name}] M1 wave15 ti le ${r15.ratio.toFixed(2)} (can >= ${RATIO_MIN_GOOD}) | wave20 ti le ${r20.ratio.toFixed(2)} (can >= ${RATIO_MIN_GOOD_W20}) | M2 wave12 ti le ${r12.ratio.toFixed(2)} (can >= ${RATIO_MIN_FAIR}) | M3 pool tang lon nhat sau w10 +${(maxGrowth * 100).toFixed(1)}% (khong tinh wave boss: +${(maxGrowthNoBoss * 100).toFixed(1)}%; tb wave10->15 +${(avgGrowth * 100).toFixed(1)}%, can <= +${POOL_GROWTH_MAX * 100}%)`);
  }
}

const argv = process.argv.slice(2);
const trial: VoTanParams = argv.length >= 3 ? {
  countStepAfter10: Number(argv[0]),
  hpFreezeWave: Number(argv[1]),
  forgeStepAfter8: Number(argv[2]),
  forgeCostStepAfter8: 50,
  nightGrowthAfter10: argv.length >= 4 ? Number(argv[3]) : 0.15,
} : PROPOSED_PARAMS;
if (process.argv[1]?.endsWith('sim_vo_tan.ts')) {
  console.log(`Ren goc trong code: base ${FORGE_BASE} Hon, +${FORGE_STEP}/lan, +${Math.round(FORGE_PER * 100)}%/lan.`);
  runSim('BASELINE (so hien tai — tai hien bang plan §1.1)', BASELINE_PARAMS);
  runSim('CHI (a) count sau w10 20 -> 5', { ...BASELINE_PARAMS, countStepAfter10: 5 });
  runSim('CHI (b) dong bang mau o wave 10', { ...BASELINE_PARAMS, hpFreezeWave: 10 });
  runSim('CHI (c) ren sau lan 8 +10%, gia +50', { ...BASELINE_PARAMS, forgeStepAfter8: 0.10, forgeCostStepAfter8: 50 });
  runSim('CHI (d) tang nightMult sau w10 x0,15', { ...BASELINE_PARAMS, nightGrowthAfter10: 0.15 });
  runSim('DE XUAT (a)+(b)+(c)+(d)', PROPOSED_PARAMS);
  if (argv.length >= 3) runSim('THU NGHIEM argv', trial);
  // A#9: cong bo 3 moc danger cho phuong an DE XUAT (danger = floor(endlessBest/5), cap 10).
  for (const d of [5, 10]) runSimDanger('DE XUAT (a)+(b)+(c)+(d)', PROPOSED_PARAMS, d);
}
