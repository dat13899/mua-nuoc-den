// V3: khoa roster dot 1 (8 loai zombie moi 9-16) + dot 2 (5 loai moi 17-21) — dem mo, chi so, sprite, mix spawn, affix.
// Chay: npx tsx scripts/check_vo_tan_roster.ts
// KHONG sua scripts/check_vo_tan.ts (agent V2 cung cham file do — parent gop luc merge).
import fs from 'node:fs';
import { ZombieType } from '../src/types';
import { ZOMBIE_DEFINITIONS } from '../src/zombie';
import { WaveSpawner } from '../src/spawner';

// Flaky fix (2026-12-02): ti le loai moi dung 0,30, Binomial(20000, 0,30) σ=0,324%,
// cap 0,31 o +3,09σ nen ~0,2% lan chay vuot cap du chi so game dung (da gap 1 lan
// o wave ra lai). Seed co dinh Math.random (mulberry32) de check xac dinh hoan
// toan; cap 30% giu nguyen, van bat duoc drift neu ai doi trong so. Chi anh
// huong tien trinh check nay (chay rieng bang tsx), khong cham game.
{
  let s = 0x9e3779b9;
  const next = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = next;
}

const fails: string[] = [];
function ok(cond: boolean, msg: string): void { if (!cond) fails.push(msg); }

// --- 1. Enum du 21 loai (8 cu + 8 moi dot 1 + 5 moi dot 2) ---
const NEW_TYPES = [
  ZombieType.SWIMMER, ZombieType.GRABBER, ZombieType.DIVER, ZombieType.CLIMBER,
  ZombieType.BURROWER, ZombieType.WISP, ZombieType.CHARGER, ZombieType.THROWER,
] as const;
const NEW_TYPES2 = [
  ZombieType.LEECHER, ZombieType.SLAMMER, ZombieType.BLINDER,
  ZombieType.SCREAMER, ZombieType.MENDER,
] as const;
const OLD_TYPES = [
  ZombieType.WALKER, ZombieType.RUNNER, ZombieType.TANK, ZombieType.EXPLODER,
  ZombieType.SPITTER, ZombieType.STALKER, ZombieType.SUMMONER, ZombieType.BOSS,
] as const;
const ALL_NEW = [...NEW_TYPES, ...NEW_TYPES2] as const;
for (const t of [...OLD_TYPES, ...ALL_NEW]) ok(t in ZOMBIE_DEFINITIONS, `thieu def ${t}`);
ok(Object.keys(ZOMBIE_DEFINITIONS).length === 21, `so def=${Object.keys(ZOMBIE_DEFINITIONS).length}, muon 21`);

// --- 2. Chi so chot theo plan (HP/toc/dmg/ban kinh/mau) ---
const EXPECTED: Record<string, { hp: number; speed: number; dmg: number; radius: number; color: string }> = {
  SWIMMER: { hp: 60, speed: 170, dmg: 13, radius: 15, color: '#2a6a72' },
  GRABBER: { hp: 90, speed: 105, dmg: 18, radius: 16, color: '#7a8a6a' },
  DIVER: { hp: 70, speed: 120, dmg: 16, radius: 15, color: '#1e3a5a' },
  CLIMBER: { hp: 66, speed: 150, dmg: 14, radius: 14, color: '#4a5a3a' },
  BURROWER: { hp: 78, speed: 130, dmg: 15, radius: 15, color: '#4a3826' },
  WISP: { hp: 45, speed: 155, dmg: 12, radius: 12, color: '#7ad8e8' },
  CHARGER: { hp: 200, speed: 130, dmg: 26, radius: 20, color: '#5a3a28' },
  THROWER: { hp: 68, speed: 100, dmg: 14, radius: 15, color: '#6a5a3a' },
  LEECHER: { hp: 75, speed: 110, dmg: 16, radius: 15, color: '#4a5c50' },
  SLAMMER: { hp: 220, speed: 95, dmg: 30, radius: 21, color: '#334155' },
  BLINDER: { hp: 70, speed: 100, dmg: 14, radius: 15, color: '#9a7550' },
  SCREAMER: { hp: 85, speed: 115, dmg: 12, radius: 16, color: '#1e3a5a' },
  MENDER: { hp: 95, speed: 90, dmg: 10, radius: 16, color: '#4a6b53' },
};
for (const [key, e] of Object.entries(EXPECTED)) {
  const d = ZOMBIE_DEFINITIONS[ZombieType[key as keyof typeof ZombieType]];
  ok(d.maxHealth === e.hp, `${key} HP=${d.maxHealth}, muon ${e.hp}`);
  ok(d.speed === e.speed, `${key} toc=${d.speed}, muon ${e.speed}`);
  ok(d.damage === e.dmg, `${key} dmg=${d.damage}, muon ${e.dmg}`);
  ok(d.radius === e.radius, `${key} radius=${d.radius}, muon ${e.radius}`);
  ok(d.color === e.color, `${key} color=${d.color}, muon ${e.color}`);
}

// --- 3. Sprite + placeholder asset (assert tren source, nhu check_vo_tan §4) ---
{
  const root = new URL('..', import.meta.url).pathname;
  const spriteSrc = fs.readFileSync(root + 'src/sprite_gen.ts', 'utf8');
  const assetsSrc = fs.readFileSync(root + 'src/assets.ts', 'utf8');
  const spawnerSrc = fs.readFileSync(root + 'src/spawner.ts', 'utf8');
  const zombieSrc = fs.readFileSync(root + 'src/zombie.ts', 'utf8');
  const terrainSrc = fs.readFileSync(root + 'src/terrain.ts', 'utf8');
  for (const t of NEW_TYPES) {
    ok(spriteSrc.includes(`[ZombieType.${t}]`), `sprite_gen.ts thieu sheet ${t}`);
    ok(assetsSrc.includes(`[ZombieType.${t}]`), `assets.ts thieu placeholder ${t}`);
  }
  // Dot 2: sheet PNG ve tay (khong qua sprite_gen.ts) — khoa assets.ts + file
  // PNG base + 4 sheet affix ton tai.
  for (const t of NEW_TYPES2) {
    ok(assetsSrc.includes(`[ZombieType.${t}]`), `assets.ts thieu placeholder ${t}`);
    const lower = t.toLowerCase();
    ok(fs.existsSync(root + `public/assets/pixel/zom_${lower}.png`), `thieu sheet zom_${lower}.png`);
    for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
      ok(fs.existsSync(root + `public/assets/pixel/affix_${lower}_${a}.png`), `thieu sheet affix_${lower}_${a}.png`);
    }
  }
  // Dem mo chot trong VO_TAN_UNLOCK
  const UNLOCK: Record<string, number> = {
    SWIMMER: 4, GRABBER: 5, DIVER: 5, CLIMBER: 6, BURROWER: 6, WISP: 7, CHARGER: 7, THROWER: 8,
    LEECHER: 8, SLAMMER: 9, BLINDER: 9, SCREAMER: 10, MENDER: 10,
  };
  for (const [key, night] of Object.entries(UNLOCK)) {
    ok(spawnerSrc.includes(`{ type: ZombieType.${key}, night: ${night} }`), `VO_TAN_UNLOCK thieu ${key} dem ${night}`);
  }
  // WISP + THROWER khong nhan affix (WISP: khong them tang hinh; THROWER: tam xa nhu SPITTER)
  const affixLine = spawnerSrc.split('\n').find((l) => l.includes('eliteChance') && l.includes('type ==='));
  ok(!!affixLine && !affixLine.includes('WISP') && !affixLine.includes('THROWER'), 'affix van ap len WISP/THROWER');
  // Dot 2: ca 5 loai moi DEU nhan affix (plan: chi WISP/Bong Suong/Ke Gia khong nhan)
  for (const t of NEW_TYPES2) ok(!!affixLine && affixLine.includes(t), `affix chua ap len ${t}`);
  // Co che dac biet dot 1 co trong code
  ok(terrainSrc.includes('opts?.climb') && terrainSrc.includes('opts?.ghostLow'), 'terrain.ts thieu opts climb/ghostLow');
  ok(zombieSrc.includes('chargeState === 2') && zombieSrc.includes('result.roar = true'), 'zombie.ts thieu chu ky huc/rong');
  ok(zombieSrc.includes('result.throwTargets'), 'zombie.ts thieu throwTargets');
  ok(zombieSrc.includes('result.grabPull'), 'zombie.ts thieu grabPull');
}

// --- 4. Mix spawn that (n=20000/wave): 0% truoc dem mo, 2% o dem mo, cap 8%/loai, tong moi <= 30% ---
function sampleWave(wave: number, n: number): Map<string, { count: number; affix: number }> {
  const sp = new WaveSpawner(3600, 2700, 'STANDARD');
  sp.currentWave = wave;
  const counts = new Map<string, { count: number; affix: number }>();
  for (let i = 0; i < n; i++) {
    const z = (sp as unknown as { generateZombie: (p: { x: number; y: number }) => { type: string; affix: string } }).generateZombie({ x: 1800, y: 1350 });
    const e = counts.get(z.type) ?? { count: 0, affix: 0 };
    e.count++;
    if (z.affix !== 'NONE') e.affix++;
    counts.set(z.type, e);
  }
  return counts;
}
const N = 20000;
const share = (counts: Map<string, { count: number; affix: number }>, t: string) => (counts.get(t)?.count ?? 0) / N;
{
  const w3 = sampleWave(3, N);
  for (const t of ALL_NEW) ok(share(w3, t) === 0, `wave 3 co ${t} (${(share(w3, t) * 100).toFixed(2)}%), muon 0%`);
  const w4 = sampleWave(4, N);
  ok(share(w4, 'SWIMMER') >= 0.012 && share(w4, 'SWIMMER') <= 0.032, `wave 4 SWIMMER=${(share(w4, 'SWIMMER') * 100).toFixed(2)}%, muon ~2%`);
  for (const t of ['GRABBER', 'DIVER', 'CLIMBER', 'BURROWER', 'WISP', 'CHARGER', 'THROWER', ...NEW_TYPES2]) ok(share(w4, t) === 0, `wave 4 co ${t}, muon 0%`);
  const w5 = sampleWave(5, N);
  ok(share(w5, 'SWIMMER') >= 0.03 && share(w5, 'SWIMMER') <= 0.05, `wave 5 SWIMMER=${(share(w5, 'SWIMMER') * 100).toFixed(2)}%, muon ~4%`);
  ok(share(w5, 'GRABBER') >= 0.012 && share(w5, 'GRABBER') <= 0.032, `wave 5 GRABBER=${(share(w5, 'GRABBER') * 100).toFixed(2)}%, muon ~2%`);
  ok(share(w5, 'DIVER') >= 0.012 && share(w5, 'DIVER') <= 0.032, `wave 5 DIVER=${(share(w5, 'DIVER') * 100).toFixed(2)}%, muon ~2%`);
  const w8 = sampleWave(8, N);
  let totalNew8 = 0;
  for (const t of ALL_NEW) {
    const s = share(w8, t);
    totalNew8 += s;
    ok(s <= 0.09, `wave 8 ${t}=${(s * 100).toFixed(2)}% > cap 8% (+dung sai)`);
  }
  ok(totalNew8 <= 0.31, `wave 8 tong loai moi=${(totalNew8 * 100).toFixed(1)}% > 30% (+dung sai)`);
  // Wave 8: 9 loai da mo, trong so 8+8+8+6+6+4+4+2+2=48 -> SWIMMER thuc ~5,0% (= 30% * 8/48), LEECHER ~1,25% (= 30% * 2/48).
  ok(share(w8, 'SWIMMER') >= 0.045 && share(w8, 'SWIMMER') <= 0.06, `wave 8 SWIMMER=${(share(w8, 'SWIMMER') * 100).toFixed(2)}%, muon ~5,0%`);
  ok(share(w8, 'LEECHER') >= 0.008 && share(w8, 'LEECHER') <= 0.018, `wave 8 LEECHER=${(share(w8, 'LEECHER') * 100).toFixed(2)}%, muon ~1,25%`);
  const w15 = sampleWave(15, N);
  let totalNew15 = 0;
  for (const t of ALL_NEW) {
    const s = share(w15, t);
    totalNew15 += s;
    // Wave 15: ca 13 loai deu dat tran trong so 8% -> chia deu tong 30% -> moi loai ~2,3%.
    ok(s >= 0.018 && s <= 0.028, `wave 15 ${t}=${(s * 100).toFixed(2)}%, muon ~2,3%`);
  }
  ok(totalNew15 <= 0.31, `wave 15 tong loai moi=${(totalNew15 * 100).toFixed(1)}% > 30% (+dung sai)`);
  // WISP + THROWER khong bao gio co affix (20000 mau dem 15)
  ok((w15.get('WISP')?.affix ?? 0) === 0, `WISP co affix (${w15.get('WISP')?.affix})`);
  ok((w15.get('THROWER')?.affix ?? 0) === 0, `THROWER co affix (${w15.get('THROWER')?.affix})`);
  // Dot 2: ca 5 loai moi CO affix o dem 15 (eliteChance dem 15 = 18%)
  for (const t of NEW_TYPES2) ok((w15.get(t)?.affix ?? 0) > 0, `${t} khong co affix nao o dem 15`);
  console.log(`check_vo_tan_roster: mix wave8 tong moi ${(totalNew8 * 100).toFixed(1)}%, wave15 tong moi ${(totalNew15 * 100).toFixed(1)}%`);
}

if (fails.length) { console.error('check_vo_tan_roster: FAIL\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('check_vo_tan_roster: OK (21 loai, 13 loai moi dung chi so/dem mo/sprite, mix dung cap)');
