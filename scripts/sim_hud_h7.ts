// H7: mo phong can bang 3.1-3.3 — KHONG nam trong chuoi check.
// Dung SO THAT tu src/: spawner.ts (so quai + mix + boss), zombie.ts (HP/cash),
// rogue_night.ts (nightCountMult/nightHpMult/dangerHonMult), bigupdate.ts
// (gia cong trinh + leo gia + Hon), character.ts (duong cong EXP moi H6).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/sim_hud_h7.ts
//        [mult] — mult = NIGHT_CASH_MULT thu nghiem cho 3.1 (mac dinh doc tu game.ts).
import fs from 'node:fs';
import { Character } from '../src/character';
import {
  PERSISTENT_BUILD_COSTS, escalatedBuildCash, VILLAGE_LEVEL_VALUES,
  STRUCTURE_VALUE, rogueHonForKill, rogueKillKind,
} from '../src/bigupdate';
import { nightCountMult, nightHpMult, dangerHpMult, honForKill, NIGHT_EVENT_EFFECTS } from '../src/rogue_night';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const GAME_MULT = (/const NIGHT_CASH_MULT = ([0-9.]+);/.exec(gameSrc) || [])[1];
const ARG_MULT = Number(process.argv[2]);
const MULTS = Number.isFinite(ARG_MULT) && ARG_MULT > 0 ? [ARG_MULT] : [Number(GAME_MULT ?? 0.85)];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const med = (xs: number[]) => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const avg = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;

// ================= 3.1: tien thua + ngay thap ve =================
// Mo hinh dem giong sim_gd7_balance.ts + sim_audit_214.ts (BASE/MIX/EVENTS).
const BASE = [18, 30, 42];
// H7 3.2: dai song dem 3 1.05 -> 0.85 (chi dem 3; vo tan giu 1.05 — xem spawner.ts:188).
const NIGHT_MULT = [2.3, 1.25, 0.85];
const EVENTS = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'] as const;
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
function simulateNightCash(wave: number, killRate: number, mult: number, rnd: () => number): number {
  const ev = EVENTS[Math.floor(rnd() * EVENTS.length)];
  const eff = NIGHT_EVENT_EFFECTS[ev];
  let n = Math.round(BASE[wave - 1]);
  n = Math.round(n * NIGHT_MULT[wave - 1]);
  n = Math.round(n * nightCountMult(wave));
  n = Math.max(1, Math.round(n * eff.countMult));
  const isBossNight = wave === 3 || wave === 1;
  let cash = 0;
  for (let i = 0; i < n; i++) {
    if (rnd() > killRate) continue;
    if (isBossNight && i === 0) { cash += 240 * (ev === 'TRANG_MAU' ? 2 : 1); continue; }
    const { cash: cv, elite } = rollType(wave, rnd);
    cash += cv * (elite ? 2 : 1) * (ev === 'TRANG_MAU' ? 2 : 1);
  }
  return cash * mult;
}
// Kinh te lang giong sim_gd7_balance.ts (go/ngay, xay theo thu tu uu tien).
const BUNDLE_WOOD = 8;
const CHOP_WOOD_PER_DAY = 3;
const DAY_CASH = 50;
const KIND_OF: Record<string, string> = {
  RAO: 'TUONG_GO', TUONG: 'TUONG_GO', CHONG: 'BAY_CHONG', PHAO: 'BAY_NO',
  THAP: 'THAP_CANH', CHOI: 'THAP_CANH', DEN: 'DEN_LONG', AO_CA: 'VUON_LANG',
  TO_ONG: 'VUON_LANG', TUONG_DA: 'TUONG_DA', NHA_DAN: 'NHA_DAN', KHO: 'KHO', GIENG: 'GIENG',
};
const CAP_L1: Record<string, number> = { DEN_LONG: 6, NHA_DAN: 3, TUONG_GO: 6, BAY_CHONG: 8 };
function levelFor(v: number) { return v >= VILLAGE_LEVEL_VALUES[2] ? 3 : v >= VILLAGE_LEVEL_VALUES[1] ? 2 : 1; }
interface BuildState { cash: number; wood: number; stone: number; kinds: Record<string, number>; value: number; level: number; wallNight: number; towerNight: number; }
function tryBuild(st: BuildState, build: keyof typeof PERSISTENT_BUILD_COSTS): boolean {
  const c = PERSISTENT_BUILD_COSTS[build];
  const kind = KIND_OF[build];
  const cap = CAP_L1[kind] ?? 99;
  if ((st.kinds[kind] ?? 0) >= cap && st.level === 1) return false;
  const cash = escalatedBuildCash(c.cash, st.kinds[kind] ?? 0);
  if (st.cash < cash || st.wood < c.wood || st.stone < c.stone) return false;
  st.cash -= cash; st.wood -= c.wood; st.stone -= c.stone;
  st.kinds[kind] = (st.kinds[kind] ?? 0) + 1;
  st.value += STRUCTURE_VALUE[kind as keyof typeof STRUCTURE_VALUE];
  st.level = levelFor(st.value);
  return true;
}
function simulateDay(st: BuildState, nightIndex: number): void {
  st.wood += CHOP_WOOD_PER_DAY;
  if (st.cash >= 10) { st.cash -= 10; st.wood += BUNDLE_WOOD; }
  st.cash += DAY_CASH;
  if (!st.wallNight && tryBuild(st, 'TUONG')) st.wallNight = nightIndex;
  while (st.level < 2) {
    if ((st.kinds['NHA_DAN'] ?? 0) < 2 && tryBuild(st, 'NHA_DAN')) continue;
    break;
  }
  if (st.level >= 2 && !st.towerNight && tryBuild(st, 'THAP')) st.towerNight = nightIndex;
}
const ARCHETYPES = [
  { name: 'moi (chet dem 1, giet 50%)', killRate: 0.5, surviveNights: 0, killsPerNight: 21 },
  { name: 'dang-len (chet dem 2, giet 70%)', killRate: 0.7, surviveNights: 1, killsPerNight: 45 },
  { name: 'kha (chet dem 3, giet 80%)', killRate: 0.8, surviveNights: 2, killsPerNight: 80 },
  { name: 'gioi (qua het 3 dem, giet 100%)', killRate: 1.0, surviveNights: 3, killsPerNight: 120 },
];
function sim31(mult: number) {
  console.log(`\n== 3.1 NIGHT_CASH_MULT=${mult} (game.ts hien ${GAME_MULT}) ==`);
  console.log('Muc tieu plan: thang du/run <= +$150, thap canh ve ngay 6-8 (baseline 0.85: thang du +$353..+$2.474, thap ngay 4).');
  for (const a of ARCHETYPES) {
    let nightSum = 0; const towerN: number[] = [];
    for (let it = 0; it < 400; it++) {
      const rnd = mulberry32(12345 * 100003 + it * 7919);
      const st: BuildState = { cash: 60, wood: 0, stone: 0, kinds: {}, value: 0, level: 1, wallNight: 0, towerNight: 0 };
      let keptCash = 0; let runCash = 0; let nights = 0;
      for (let run = 1; run <= 6; run++) {
        st.cash = Math.max(60, keptCash);
        runCash = 0;
        for (let night = 1; night <= 3; night++) {
          nights++;
          simulateDay(st, nights);
          const c = simulateNightCash(night, a.killRate, mult, rnd);
          runCash += c; st.cash += c;
          if (night > a.surviveNights) break;
        }
        keptCash = Math.floor(st.cash / 2);
        if (run === 1) nightSum += runCash;
        if (st.towerNight > 0) break;
      }
      towerN.push(st.towerNight);
    }
    const nightAvg = nightSum / 400;
    const dayCash = DAY_CASH * (a.surviveNights + 1);
    const ammoCost = a.killsPerNight * (a.surviveNights + 1) * 2.5 * (60 / 90);
    const repairCost = 60 * (a.surviveNights + 1);
    const surplus = nightAvg + dayCash - ammoCost - repairCost;
    const towerMed = med(towerN.filter((x) => x > 0));
    console.log(`  [${a.name}] tien dem tb $${nightAvg.toFixed(0)} | thang du/run ${surplus >= 0 ? '+' : ''}$${surplus.toFixed(0)} | thap canh: ${towerN.every((x) => x === 0) ? 'chua xay sau 6 run' : `ngay ${towerMed} (tb ${avg(towerN.filter((x) => x > 0)).toFixed(1)})`}`);
  }
}

// ================= 3.2: pool HP dem 1-3 =================
// HP that: Walker 65, Runner 42, Tank 360, Exploder 82, Spitter 72, Stalker 58, Summoner 155, Boss 1850.
// Elite: affix !== NONE -> HP x1.75 (zombie.ts:226); ti le elite 5%/7.5% dem 2/3 (chi TANK/WALKER/RUNNER).
const HP: Record<string, number> = { WALKER: 65, RUNNER: 42, TANK: 360, EXPLODER: 82, SPITTER: 72, STALKER: 58, SUMMONER: 155 };
const MIX_HP: [string, number][][] = [
  [['RUNNER', 0.32], ['WALKER', 0.68]],
  [['TANK', 0.06], ['STALKER', 0.08], ['RUNNER', 0.28], ['WALKER', 0.58]],
  [['TANK', 0.12], ['SPITTER', 0.12], ['STALKER', 0.12], ['RUNNER', 0.2], ['WALKER', 0.44]],
];
function nightCount(wave: number): number {
  // Dung cong thuc that spawner.ts (lam tron tung buoc): base x river-mult x nightCountMult.
  let n = Math.round(BASE[wave - 1]);
  const mult = wave === 1 ? 2.3 : wave === 2 ? 1.25 : 1.05;
  n = Math.round(n * mult);
  n = Math.round(n * nightCountMult(wave));
  return n;
}
function bossHp(wave: number, bossMult3 = 1): number {
  // spawner.ts:311: bossScale = hpScale x (1+(bossIndex-1)*0.45) x nightBossHpMult;
  // bossIndex = floor(wave/3); story n1/n2 nightBossHpMult=0.6, n3=1 (mac dinh).
  const hpScale = nightHpMult(wave); // danger 0, STANDARD, khong phuoc
  const bossIndex = Math.floor(wave / 3);
  const mult = wave <= 2 ? 0.6 : bossMult3;
  return Math.round(1850 * hpScale * (1 + (bossIndex - 1) * 0.45) * mult);
}
function poolNight(wave: number, tankShare12 = true, bossMult3 = 1, river3 = 1.05): { count: number; pool: number; boss: number } {
  const count = wave === 3 ? Math.round(Math.round(42 * river3) * nightCountMult(3)) : nightCount(wave);
  // Ghi chu: count dem 3 mac dinh dung river-mult 1.05 (66 con); bien the 0.85 cho 54 con — xem sim32.
  const mix = MIX_HP[wave - 1].map(([t, p]) => (wave === 3 && !tankShare12 && t === 'TANK' ? [t, 0.08] : [t, p]) as [string, number]);
  const totalP = mix.reduce((s, [, p]) => s + p, 0);
  let avgHp = 0;
  for (const [t, p] of mix) avgHp += (p / totalP) * HP[t];
  const eliteChance = wave >= 2 ? Math.min(0.18, 0.05 + (wave - 2) * 0.025) : 0;
  const eliteShare = wave === 1 ? 0 : wave === 2 ? 0.06 + 0.28 + 0.58 : 0.12 + 0.2 + 0.44;
  const eliteMult = 1 + eliteChance * eliteShare * 0.75;
  const hpScale = nightHpMult(wave);
  const pool = Math.round(count * avgHp * hpScale * eliteMult) + bossHp(wave, bossMult3);
  return { count, pool, boss: bossHp(wave, bossMult3) };
}
function sim32() {
  console.log('\n== 3.2 Pool HP dem 1-3 (danger 0, STANDARD, tinh ca elite x1.75) ==');
  const p1 = poolNight(1), p2 = poolNight(2), p3 = poolNight(3);
  console.log(`  Hien tai: dem1 ${p1.pool} (n=${p1.count}, boss ${p1.boss}) | dem2 ${p2.pool} (n=${p2.count}, boss ${p2.boss}) | dem3 ${p3.pool} (n=${p3.count}, boss ${p3.boss})`);
  console.log(`  Nhay: dem1->2 +${(((p2.pool / p1.pool) - 1) * 100).toFixed(0)}% | dem2->3 +${(((p3.pool / p2.pool) - 1) * 100).toFixed(0)}% (muc tieu dem3 <= +60% so voi dem2, tuc <= ${Math.round(p2.pool * 1.6)})`);
  const variants: [string, () => { count: number; pool: number; boss: number }][] = [
    ['chi boss 2405->1900 (mult 0.79)', () => poolNight(3, true, 0.79)],
    ['chi dem 66->54 (river-mult 1.05->0.85)', () => poolNight(3, true, 1, 0.85)],
    ['chi Tank 12%->8%', () => poolNight(3, false, 1)],
    ['boss 0.79 + dem 54', () => poolNight(3, true, 0.79, 0.85)],
    ['boss 0.79 + dem 54 + Tank 8%', () => poolNight(3, false, 0.79, 0.85)],
    ['boss 0.75 + dem 54 + Tank 8% (CHON)', () => poolNight(3, false, 0.75, 0.85)],
  ];
  for (const [label, fn] of variants) {
    const v = fn();
    console.log(`  [${label}] dem3 ${v.pool} (n=${v.count}, boss ${v.boss}) -> +${(((v.pool / p2.pool) - 1) * 100).toFixed(1)}% so voi dem2`);
  }
}

// ================= 3.3: vo tan wave 10-15 =================
// Pool(w) = count x avgHP x hpScale x elite; DPS can = 300 (sung Hon ben, theo audit 291-303)
// x attrMult (tu EXP voi duong cong H6 moi) x forgeMult. Dem dai ~144s (dayLength 300, dem ~48%).
const NIGHT_SECONDS = 144;
const BASE_DPS = 300;
const MIX_END: [string, number][] = [
  ['SUMMONER', 0.08], ['TANK', 0.12], ['EXPLODER', 0.13], ['SPITTER', 0.13],
  ['STALKER', 0.12], ['RUNNER', 0.2], ['WALKER', 0.22],
];
function endlessCount(w: number): number {
  let n = Math.round(46 + (w - 3) * 20);
  n = Math.round(n * 1.05); // nightMode mult wave>3
  n = Math.round(n * nightCountMult(w));
  return n;
}
function endlessPool(w: number, danger = 0): number {
  const avgHp = MIX_END.reduce((s, [t, p]) => s + p * HP[t], 0);
  const eliteChance = Math.min(0.18, 0.05 + (w - 2) * 0.025);
  const eliteShare = 0.12 + 0.2 + 0.22;
  const eliteMult = 1 + eliteChance * eliteShare * 0.75;
  const hpScale = (1 + Math.max(0, w - 3) * 0.1) * nightHpMult(w) * dangerHpMult(danger);
  let pool = endlessCount(w) * avgHp * hpScale * eliteMult;
  if (w % 3 === 0) {
    const bossIndex = Math.floor(w / 3);
    pool += 1850 * hpScale * (1 + (bossIndex - 1) * 0.45);
  }
  return Math.round(pool);
}
function attrMultForLevel(level: number): number {
  // Diem thuoc tinh: 3 x (level-1); don MANH toi da 20 (+5%/rank), roi LANH 15 (+3% toc ban),
  // roi HIEM 15 (chi mang ~x1.35 o cap 15 theo audit ~x5.65 tong khi max ca 3).
  const pts = 3 * (level - 1);
  const manh = Math.min(20, pts);
  const lanh = Math.min(15, Math.max(0, pts - 20));
  const hiem = Math.min(15, Math.max(0, pts - 35));
  const crit = 1 + (hiem / 15) * 1.0; // HIEM 15 ~ x2 DPS tu chi mang (audit: tong x5.65 khi max)
  return (1 + 0.05 * manh) * (1 + 0.03 * lanh) * crit;
}
function sim33() {
  console.log('\n== 3.3 Vo tan wave 10-15: DPS can vs DPS can thiet (pool/144s) ==');
  console.log('Gia dinh: sung Hon ben 300 DPS, killRate 90%, Hon/dem ~1.8/quai + 20 song sot + 20 boss,');
  console.log('XP/dem = quai x12 + binh minh + dare + nho viec (theo sim H6). Tich luy Hon/cap TU wave 1.');
  for (const forgeStep of [0.05, 0.08]) {
    console.log(`  -- Ren +${Math.round(forgeStep * 100)}%/lan (gia 500+100xlan) --`);
    const c = new Character();
    let hon = 0; let forges = 0;
    for (let w = 1; w <= 15; w++) {
      const count = w <= 3 ? nightCount(w) : endlessCount(w);
      const kills = Math.round(count * 0.9);
      const xp = kills * 12 + (50 + w * 15) + 70 + 100;
      c.gain(xp);
      hon += Math.round(kills * 1.8) + 20 + (w % 3 === 0 ? 20 : 0);
      let cost = 500 + 100 * forges;
      while (hon >= cost) { hon -= cost; forges++; cost = 500 + 100 * forges; }
      if (w < 10) continue;
      const pool = endlessPool(w);
      const need = pool / NIGHT_SECONDS;
      const have = BASE_DPS * attrMultForLevel(c.level) * (1 + forgeStep * forges);
      console.log(`    wave ${w}: pool ${pool.toLocaleString('vi-VN')} HP | can ${need.toFixed(0)} DPS | co ${have.toFixed(0)} DPS (cap ${c.level}, ren x${forges}, attr x${attrMultForLevel(c.level).toFixed(2)}) | ti le ${(have / need).toFixed(2)}${have >= need ? '' : '  <-- THIEU'}`);
    }
  }
}

for (const m of MULTS) sim31(m);
sim32();
sim33();
