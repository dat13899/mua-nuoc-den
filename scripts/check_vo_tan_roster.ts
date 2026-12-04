// V4: khoa roster dot 1 (8 loai zombie moi 9-16) + dot 2 (10 loai moi 17-26:
// nhom A 17-21 + nhom B 22-26) + dot 3 (10 loai moi 27-36: 4 loai thuong
// 27-30 + 6 trum mini 31-36, trum mini KHONG qua pool spawn) — dem mo,
// chi so, sprite, mix spawn, affix. Tong 36 loai
// (8 cu + 8 dot 1 + 5 nhom A + 5 nhom B + 4 dot 3 + 6 trum mini).
// Chay: npx tsx scripts/check_vo_tan_roster.ts
// KHONG sua scripts/check_vo_tan.ts (agent V2 cung cham file do — parent gop luc merge).
import fs from 'node:fs';
import { ZombieType } from '../src/types';
import { ZOMBIE_DEFINITIONS } from '../src/zombie';
import { WaveSpawner, miniBossForNight } from '../src/spawner';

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

// --- 1. Enum du 36 loai (8 cu + 8 moi dot 1 + 5 nhom A + 5 nhom B + 4 dot 3 + 6 trum mini) ---
const NEW_TYPES = [
  ZombieType.SWIMMER, ZombieType.GRABBER, ZombieType.DIVER, ZombieType.CLIMBER,
  ZombieType.BURROWER, ZombieType.WISP, ZombieType.CHARGER, ZombieType.THROWER,
] as const;
// Dot 2 nhom A (17-21)
const NEW_TYPES2 = [
  ZombieType.LEECHER, ZombieType.SLAMMER, ZombieType.BLINDER,
  ZombieType.SCREAMER, ZombieType.MENDER,
] as const;
// Dot 2 nhom B: key SHELLBACK = Kẻ Giáp (ARMORED trung key affix)
const NEW_TYPES_B = [
  ZombieType.BLOATER, ZombieType.SHIELDER, ZombieType.DRUMMER, ZombieType.SHELLBACK, ZombieType.MIMIC,
] as const;
// Dot 3 (27-30): loai thuong moi, qua pool spawn (mo dem 14-16).
// REGROWER + MISTLING mo truoc/at dem 15 (co trong mix wave 15);
// MUDDY + TRAPPER mo dem 16 (chi trong mix wave 16).
const NEW_TYPES3_POOL = [ZombieType.REGROWER, ZombieType.MISTLING] as const;
const NEW_TYPES3_LATE = [ZombieType.MUDDY, ZombieType.TRAPPER] as const;
// Dot 3 (31-36): trum mini — KHONG qua pool spawn (slot boss dem moc),
// khong affix, khong vao mix wave.
const MINI_BOSSES = [
  ZombieType.MUD_TYRANT, ZombieType.RIVER_WITCH, ZombieType.DROWNED_CROC,
  ZombieType.GIANT, ZombieType.WAILING_MAIDEN, ZombieType.BLACKWATER_KING,
] as const;
const OLD_TYPES = [
  ZombieType.WALKER, ZombieType.RUNNER, ZombieType.TANK, ZombieType.EXPLODER,
  ZombieType.SPITTER, ZombieType.STALKER, ZombieType.SUMMONER, ZombieType.BOSS,
] as const;
const ALL_NEW = [...NEW_TYPES, ...NEW_TYPES2, ...NEW_TYPES_B, ...NEW_TYPES3_POOL] as const;
const ALL_36 = [...OLD_TYPES, ...ALL_NEW, ...NEW_TYPES3_LATE, ...MINI_BOSSES] as const;
for (const t of ALL_36) ok(t in ZOMBIE_DEFINITIONS, `thieu def ${t}`);
ok(Object.keys(ZOMBIE_DEFINITIONS).length === 36, `so def=${Object.keys(ZOMBIE_DEFINITIONS).length}, muon 36`);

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
// Dot 2 nhom B: chi so chon-theo-tuong-tu loai gan nhat (xem bao cao tich hop),
// chi khoa lai de khong ai doi lang.
const EXPECTED_B: Record<string, { hp: number; speed: number; dmg: number; radius: number; color: string }> = {
  BLOATER: { hp: 170, speed: 70, dmg: 18, radius: 20, color: '#2a6a72' },
  SHIELDER: { hp: 220, speed: 85, dmg: 20, radius: 18, color: '#6a5a3a' },
  DRUMMER: { hp: 95, speed: 105, dmg: 14, radius: 16, color: '#6a4a2a' },
  SHELLBACK: { hp: 280, speed: 88, dmg: 24, radius: 19, color: '#8190ab' },
  MIMIC: { hp: 85, speed: 110, dmg: 18, radius: 15, color: '#6a4a2a' },
};
for (const [key, e] of Object.entries(EXPECTED_B)) {
  const d = ZOMBIE_DEFINITIONS[ZombieType[key as keyof typeof ZombieType]];
  ok(d.maxHealth === e.hp, `${key} HP=${d.maxHealth}, muon ${e.hp}`);
  ok(d.speed === e.speed, `${key} toc=${d.speed}, muon ${e.speed}`);
  ok(d.damage === e.dmg, `${key} dmg=${d.damage}, muon ${e.dmg}`);
  ok(d.radius === e.radius, `${key} radius=${d.radius}, muon ${e.radius}`);
  ok(d.color === e.color, `${key} color=${d.color}, muon ${e.color}`);
  ok(d.name.length > 0 && d.description.length > 0, `${key} thieu ten/mo ta codex`);
}
// Dot 3 (27-30): chi so theo plan §2.5 (mo dem 14-16).
const EXPECTED_3: Record<string, { hp: number; speed: number; dmg: number; radius: number; color: string }> = {
  REGROWER: { hp: 150, speed: 105, dmg: 18, radius: 16, color: '#4a6b53' },
  MISTLING: { hp: 70, speed: 150, dmg: 14, radius: 14, color: '#7ad8e8' },
  MUDDY: { hp: 240, speed: 85, dmg: 20, radius: 18, color: '#6a5a3a' },
  TRAPPER: { hp: 110, speed: 100, dmg: 16, radius: 15, color: '#6a4a2a' },
};
for (const [key, e] of Object.entries(EXPECTED_3)) {
  const d = ZOMBIE_DEFINITIONS[ZombieType[key as keyof typeof ZombieType]];
  ok(d.maxHealth === e.hp, `${key} HP=${d.maxHealth}, muon ${e.hp}`);
  ok(d.speed === e.speed, `${key} toc=${d.speed}, muon ${e.speed}`);
  ok(d.damage === e.dmg, `${key} dmg=${d.damage}, muon ${e.dmg}`);
  ok(d.radius === e.radius, `${key} radius=${d.radius}, muon ${e.radius}`);
  ok(d.color === e.color, `${key} color=${d.color}, muon ${e.color}`);
  ok(d.name.length > 0 && d.description.length > 0, `${key} thieu ten/mo ta codex`);
  const dl = d.description.toLowerCase();
  ok(dl.includes('khắc chế') || dl.includes('— dồn') || dl.includes('đèn pin') || dl.includes('lửa') || dl.includes('chó'), `${key} description thieu cach khac che`);
}
// Dot 3 trum mini (31-36): chi so theo plan §2.6 (slot boss dem moc).
const EXPECTED_MINI: Record<string, { hp: number; speed: number; dmg: number; radius: number; color: string }> = {
  MUD_TYRANT: { hp: 950, speed: 80, dmg: 38, radius: 34, color: '#6a4a2a' },
  RIVER_WITCH: { hp: 1100, speed: 95, dmg: 30, radius: 30, color: '#6b21a8' },
  DROWNED_CROC: { hp: 1300, speed: 120, dmg: 40, radius: 34, color: '#2a6a72' },
  GIANT: { hp: 1800, speed: 55, dmg: 45, radius: 40, color: '#5a3a28' },
  WAILING_MAIDEN: { hp: 1400, speed: 100, dmg: 32, radius: 30, color: '#8190ab' },
  BLACKWATER_KING: { hp: 2600, speed: 85, dmg: 48, radius: 38, color: '#1e293b' },
};
for (const [key, e] of Object.entries(EXPECTED_MINI)) {
  const d = ZOMBIE_DEFINITIONS[ZombieType[key as keyof typeof ZombieType]];
  ok(d.maxHealth === e.hp, `${key} HP=${d.maxHealth}, muon ${e.hp}`);
  ok(d.speed === e.speed, `${key} toc=${d.speed}, muon ${e.speed}`);
  ok(d.damage === e.dmg, `${key} dmg=${d.damage}, muon ${e.dmg}`);
  ok(d.radius === e.radius, `${key} radius=${d.radius}, muon ${e.radius}`);
  ok(d.color === e.color, `${key} color=${d.color}, muon ${e.color}`);
  ok(d.name.length > 0 && d.description.length > 0, `${key} thieu ten/mo ta codex`);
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
  // Nhom B: dem mo + sheet pixel trong assets.ts (KHONG vao sprite_gen.ts —
  // loai moi dung sheet pixel v2 + spriteMap fallback trong codex ui.ts).
  const UNLOCK_B: Record<string, number> = {
    BLOATER: 11, SHIELDER: 12, DRUMMER: 12, SHELLBACK: 13, MIMIC: 14,
  };
  for (const [key, night] of Object.entries(UNLOCK_B)) {
    ok(spawnerSrc.includes(`{ type: ZombieType.${key}, night: ${night} }`), `VO_TAN_UNLOCK thieu ${key} dem ${night}`);
    ok(assetsSrc.includes(`[ZombieType.${key}]`), `assets.ts thieu sheet ${key}`);
  }
  {
    const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
    for (const [key, png] of [['BLOATER', 'zom_bloater.png'], ['SHIELDER', 'zom_shielder.png'], ['DRUMMER', 'zom_drummer.png'], ['SHELLBACK', 'zom_shellback.png'], ['MIMIC', 'zom_mimic.png']] as const) {
      ok(uiSrc.includes(`${key}: '${png}'`), `codex spriteMap thieu ${key} -> ${png}`);
    }
    // Sheet game phai ton tai (5 base + 16 affix; MIMIC khong co affix sheet)
    for (const key of ['BLOATER', 'SHIELDER', 'DRUMMER', 'SHELLBACK', 'MIMIC']) {
      ok(fs.existsSync(root + `public/assets/pixel/zom_${key.toLowerCase()}.png`), `thieu sheet zom_${key.toLowerCase()}.png`);
    }
    for (const key of ['SHIELDER', 'DRUMMER', 'BLOATER', 'SHELLBACK']) {
      for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
        ok(fs.existsSync(root + `public/assets/pixel/affix_${key.toLowerCase()}_${a}.png`), `thieu affix affix_${key.toLowerCase()}_${a}.png`);
      }
    }
    for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
      ok(!fs.existsSync(root + `public/assets/pixel/affix_mimic_${a}.png`), `MIMIC khong duoc co affix sheet (plan §4)`);
    }
    // Mat dem: moi loai nhom B phai co trong NIGHT_EYE_COLOR + ZOMBIE_NIGHT_EYES
    for (const key of ['BLOATER', 'SHIELDER', 'DRUMMER', 'SHELLBACK', 'MIMIC']) {
      ok(zombieSrc.includes(`[ZombieType.${key}]: '#`), `NIGHT_EYE_COLOR thieu ${key}`);
      ok(zombieSrc.includes(`[ZombieType.${key}]: { eyes:`), `ZOMBIE_NIGHT_EYES thieu ${key}`);
    }
  }
  // Dot 3 (27-30): sheet PNG ve tay + affix (tru MISTLING) + dem mo + mat dem.
  const UNLOCK_3: Record<string, number> = {
    REGROWER: 14, MISTLING: 15, MUDDY: 16, TRAPPER: 16,
  };
  for (const [key, night] of Object.entries(UNLOCK_3)) {
    ok(spawnerSrc.includes(`{ type: ZombieType.${key}, night: ${night} }`), `VO_TAN_UNLOCK thieu ${key} dem ${night}`);
    ok(assetsSrc.includes(`[ZombieType.${key}]`), `assets.ts thieu sheet ${key}`);
    ok(fs.existsSync(root + `public/assets/pixel/zom_${key.toLowerCase()}.png`), `thieu sheet zom_${key.toLowerCase()}.png`);
    ok(zombieSrc.includes(`[ZombieType.${key}]: '#`), `NIGHT_EYE_COLOR thieu ${key}`);
    ok(zombieSrc.includes(`[ZombieType.${key}]: { eyes:`), `ZOMBIE_NIGHT_EYES thieu ${key}`);
  }
  for (const key of ['REGROWER', 'MUDDY', 'TRAPPER']) {
    for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
      ok(fs.existsSync(root + `public/assets/pixel/affix_${key.toLowerCase()}_${a}.png`), `thieu affix affix_${key.toLowerCase()}_${a}.png`);
    }
  }
  for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
    ok(!fs.existsSync(root + `public/assets/pixel/affix_mistling_${a}.png`), `MISTLING khong duoc co affix sheet (plan §4)`);
  }
  // Dot 3 trum mini (31-36): sheet bossV3 128x128 + JSON, KHONG affix sheet,
  // KHONG vao VO_TAN_UNLOCK (slot boss dem moc qua miniBossForNight).
  const MINI_PNG: Record<string, string> = {
    MUD_TYRANT: 'mudtyrant', RIVER_WITCH: 'riverwitch', DROWNED_CROC: 'drownedcroc',
    GIANT: 'giant', WAILING_MAIDEN: 'wailing_maiden', BLACKWATER_KING: 'blackwater_king',
  };
  for (const [key, png] of Object.entries(MINI_PNG)) {
    ok(assetsSrc.includes(`[ZombieType.${key}]`), `assets.ts thieu sheet ${key}`);
    ok(fs.existsSync(root + `public/assets/pixel/zom_${png}.png`), `thieu sheet zom_${png}.png`);
    ok(fs.existsSync(root + `public/assets/pixel/zom_${png}.json`), `thieu JSON zom_${png}.json`);
    ok(zombieSrc.includes(`[ZombieType.${key}]: '#`), `NIGHT_EYE_COLOR thieu ${key}`);
    ok(zombieSrc.includes(`[ZombieType.${key}]: { eyes:`), `ZOMBIE_NIGHT_EYES thieu ${key}`);
    ok(!spawnerSrc.includes(`{ type: ZombieType.${key}, night:`), `trum mini ${key} khong duoc vao VO_TAN_UNLOCK`);
    for (const a of ['shock', 'blazing', 'armored', 'vampiric']) {
      ok(!fs.existsSync(root + `public/assets/pixel/affix_${png}_${a}.png`), `trum mini ${key} khong duoc co affix sheet`);
    }
  }
  {
    const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
    for (const [key, png] of [['REGROWER', 'zom_regrower.png'], ['MISTLING', 'zom_mistling.png'], ['MUDDY', 'zom_muddy.png'], ['TRAPPER', 'zom_trapper.png'], ['MUD_TYRANT', 'zom_mudtyrant.png'], ['RIVER_WITCH', 'zom_riverwitch.png'], ['DROWNED_CROC', 'zom_drownedcroc.png'], ['GIANT', 'zom_giant.png'], ['WAILING_MAIDEN', 'zom_wailing_maiden.png'], ['BLACKWATER_KING', 'zom_blackwater_king.png']] as const) {
      ok(uiSrc.includes(`${key}: '${png}'`), `codex spriteMap thieu ${key} -> ${png}`);
    }
  }
  // Luat spawn trum mini: map dem moc (5/10/15/20/25), dem khac null.
  ok(miniBossForNight(5) === ZombieType.MUD_TYRANT, 'miniBossForNight(5) phai la MUD_TYRANT');
  ok(miniBossForNight(10) === ZombieType.RIVER_WITCH, 'miniBossForNight(10) phai la RIVER_WITCH');
  ok(miniBossForNight(15) === ZombieType.DROWNED_CROC, 'miniBossForNight(15) phai la DROWNED_CROC');
  ok(miniBossForNight(20) === ZombieType.GIANT, 'miniBossForNight(20) phai la GIANT');
  ok(miniBossForNight(25) === ZombieType.WAILING_MAIDEN, 'miniBossForNight(25) phai la WAILING_MAIDEN');
  ok(miniBossForNight(3) === null && miniBossForNight(30) === null, 'miniBossForNight dem thuong phai null');
  // Co che dac biet dot 3 co trong code (field/hanh vi/ket qua hanh dong).
  ok(zombieSrc.includes('regrowTimer') && zombieSrc.includes('regrowHeal'), 'zombie.ts thieu REGROWER hoi thit');
  ok(zombieSrc.includes('shouldDodgeBullet') && zombieSrc.includes('mistRevealedT'), 'zombie.ts thieu MISTLING ne dan');
  ok(zombieSrc.includes("element?: 'fire'"), 'zombie.ts thieu MUDDY phan biet sat thuong lua');
  ok(zombieSrc.includes('trapperPit'), 'zombie.ts thieu TRAPPER ho bay');
  ok(zombieSrc.includes('miniSlamWave'), 'thieu MUD TYRANT song xung kich lon');
  ok(zombieSrc.includes('summonMinions'), 'zombie.ts thieu goi bay (WITCH/MAIDEN/KING)');
  ok(zombieSrc.includes('maidenWail'), 'zombie.ts thieu WAILING MAIDEN khoc tang SO');
  ok(zombieSrc.includes('kingFlood') && zombieSrc.includes('kingLightsOut') && zombieSrc.includes('kingPower'), 'zombie.ts thieu BLACKWATER KING 3 pha');
  {
    const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
    ok(gameSrc.includes('trapperPits') && gameSrc.includes('updateTrapperPits'), 'game.ts thieu ho bay TRAPPER');
    ok(gameSrc.includes('miniSlamWave') && gameSrc.includes('maxRadius'), 'game.ts thieu song xung kich 340 cua MUD TYRANT');
    ok(gameSrc.includes('lightsOutT') && gameSrc.includes('witchFogOn'), 'game.ts thieu hut den/suong mu');
    ok(gameSrc.includes('blackwaterKingKills'), 'game.ts thieu dem so lan giet Vua Nuoc Den');
    ok(gameSrc.includes('miniBossForNight') || gameSrc.includes('miniBossType'), 'game.ts thieu luat spawn trum mini');
  }
  // WISP + THROWER + MIMIC khong nhan affix (WISP: khong them tang hinh; THROWER: tam xa nhu SPITTER; MIMIC: plan §4)
  const affixLine = spawnerSrc.split('\n').find((l) => l.includes('eliteChance') && l.includes('type ==='));
  ok(!!affixLine && !affixLine.includes('WISP') && !affixLine.includes('THROWER') && !affixLine.includes('MIMIC'), 'affix van ap len WISP/THROWER/MIMIC');
  ok(!!affixLine && !affixLine.includes('MISTLING'), 'affix van ap len MISTLING');
  for (const t of MINI_BOSSES) ok(!!affixLine && !affixLine.includes(t), `affix van ap len trum mini ${t}`);
  // Dot 2 nhom A: ca 5 loai DEU nhan affix; nhom B: 4 loai (tru MIMIC)
  for (const t of NEW_TYPES2) ok(!!affixLine && affixLine.includes(t), `affix chua ap len ${t}`);
  for (const t of ['SHIELDER', 'DRUMMER', 'BLOATER', 'SHELLBACK']) ok(!!affixLine && affixLine.includes(t), `affix chua ap len ${t}`);
  // Dot 3: 3 loai thuong nhan affix (tru MISTLING)
  for (const t of ['REGROWER', 'MUDDY', 'TRAPPER']) ok(!!affixLine && affixLine.includes(t), `affix chua ap len ${t}`);
  // Co che dac biet co trong code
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
  for (const t of ALL_NEW.filter((t) => t !== 'SWIMMER')) ok(share(w4, t) === 0, `wave 4 co ${t}, muon 0%`);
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
  // Nhom B + dot 3 chua mo o wave 8 (mo dem 11-16)
  for (const t of [...NEW_TYPES_B, ...NEW_TYPES3_POOL, ...NEW_TYPES3_LATE]) ok(share(w8, t) === 0, `wave 8 co ${t}, muon 0%`);
  const w15 = sampleWave(15, N);
  let totalNew15 = 0;
  for (const t of ALL_NEW) {
    const s = share(w15, t);
    totalNew15 += s;
    // Wave 15: 20 loai, tong trong so 144% (16 loai dat tran 8%, SHELLBACK
    // 6%, MIMIC/REGROWER 4%, MISTLING 2%) -> chia deu tong 30%: loai tran
    // ~1,67%, SHELLBACK ~1,25%, MIMIC/REGROWER ~0,83%, MISTLING ~0,42%.
    const lo = t === 'MIMIC' || t === 'REGROWER' || t === 'MISTLING' ? 0.003 : t === 'SHELLBACK' ? 0.006 : 0.010;
    const hi = t === 'MIMIC' || t === 'REGROWER' || t === 'MISTLING' ? 0.014 : t === 'SHELLBACK' ? 0.019 : 0.023;
    const want = t === 'MIMIC' ? '0,82' : t === 'REGROWER' ? '0,83' : t === 'MISTLING' ? '0,42' : t === 'SHELLBACK' ? '1,23' : '1,64';
    ok(s >= lo && s <= hi, `wave 15 ${t}=${(s * 100).toFixed(2)}%, muon ~${want}%`);
  }
  ok(totalNew15 <= 0.31, `wave 15 tong loai moi=${(totalNew15 * 100).toFixed(1)}% > 30% (+dung sai)`);
  // WISP + THROWER + MIMIC khong bao gio co affix (20000 mau dem 15)
  ok((w15.get('WISP')?.affix ?? 0) === 0, `WISP co affix (${w15.get('WISP')?.affix})`);
  ok((w15.get('THROWER')?.affix ?? 0) === 0, `THROWER co affix (${w15.get('THROWER')?.affix})`);
  ok((w15.get('MIMIC')?.affix ?? 0) === 0, `MIMIC co affix (${w15.get('MIMIC')?.affix})`);
  ok((w15.get('MISTLING')?.affix ?? 0) === 0, `MISTLING co affix (${w15.get('MISTLING')?.affix})`);
  // Dot 2: ca 5 loai nhom A + 4 loai nhom B CO affix o dem 15 (eliteChance dem 15 = 18%)
  for (const t of [...NEW_TYPES2, 'SHIELDER', 'DRUMMER', 'BLOATER', 'SHELLBACK']) {
    ok((w15.get(t)?.affix ?? 0) > 0, `${t} khong co affix nao o dem 15`);
  }
  ok((w15.get('REGROWER')?.affix ?? 0) > 0, 'REGROWER khong co affix nao o dem 15');
  const w16 = sampleWave(16, N);
  // Wave 16: MUDDY + TRAPPER vua mo (2% moi loai, tong trong so 156% ->
  // moi loai ~0,38% = 30% * 0,02/1,56); tong loai moi van cap 30%.
  ok(share(w16, 'MUDDY') >= 0.001 && share(w16, 'MUDDY') <= 0.008, `wave 16 MUDDY=${(share(w16, 'MUDDY') * 100).toFixed(2)}%, muon ~0,38%`);
  ok(share(w16, 'TRAPPER') >= 0.001 && share(w16, 'TRAPPER') <= 0.008, `wave 16 TRAPPER=${(share(w16, 'TRAPPER') * 100).toFixed(2)}%, muon ~0,38%`);
  let totalNew16 = 0;
  for (const t of [...ALL_NEW, ...NEW_TYPES3_LATE]) totalNew16 += share(w16, t);
  ok(totalNew16 <= 0.31, `wave 16 tong loai moi=${(totalNew16 * 100).toFixed(1)}% > 30% (+dung sai)`);
  ok((w16.get('MUDDY')?.affix ?? 0) > 0, 'MUDDY khong co affix nao o dem 16');
  ok((w16.get('TRAPPER')?.affix ?? 0) > 0, 'TRAPPER khong co affix nao o dem 16');
  console.log(`check_vo_tan_roster: mix wave8 tong moi ${(totalNew8 * 100).toFixed(1)}%, wave15 tong moi ${(totalNew15 * 100).toFixed(1)}%, wave16 tong moi ${(totalNew16 * 100).toFixed(1)}%`);
}

if (fails.length) { console.error('check_vo_tan_roster: FAIL\n- ' + fails.join('\n- ')); process.exit(1); }
console.log('check_vo_tan_roster: OK (36 loai, 28 loai moi dung chi so/dem mo/sprite, mix dung cap)');
