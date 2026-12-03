// Chay: npx tsx scripts/check_audit5_combat.ts (tsx vi import types.ts enum;
// node ts-resolve strip-only khong xu ly duoc enum — nhu check_vo_tan/audit4/5).
// Self-check Audit 5 pass 2 — combat vo tan sau (A#1-A#19 + F#5/F#6/F#10).
// Ham vi: toc ham sau wave 10, lane Ke Huc, windup OVERLORD, tach Ke Chui /
// Ke Leo / Ke Nem / Lan Tinh, kenh chu noi, DPS Sung May, bac thang EXP,
// kingBonus qua decay, XP tho, An Lang, rung trauma, the ghi chu, xuyen Sung
// Truong, giam chop sang. Kiem hanh vi that (Zombie/Particles/Camera) +
// regex khoa tren source noi logic chi ton tai trong game.ts/ui.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nightSpeedMult } from '../src/rogue_night';
import { Zombie } from '../src/zombie';
import { ZombieType, WeaponType } from '../src/types';
import { ParticleSystem } from '../src/particles';
import { Character } from '../src/character';
import { WEAPON_DEFINITIONS, WeaponInstance } from '../src/weapons';
import { cashDropDecay } from '../src/cash_decay';
import { Camera } from '../src/camera';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const game = read('src/game.ts');
const ui = read('src/ui.ts');

const pp = { x: 500, y: 300 };
const flow = { x: 1, y: 0 };

// R-A#1: toc ham tu wave 5 (SPEED_BRAKE_START=5, tang sau do chi con 15%)
// — dem 1-5 giu nguyen; Ke Chay 202 base KHONG vuot toc nguoi choi 250
// toi dem 10 (dem 8: 247, dem 10: 250 vua duoi); dem 20 he so 1,3125 → 265
// (cu 1,525 → 308). Comment cu ghi sai ("khong vuot tu dem 8 nua") trong
// khi ham cu cho 273 o dem 8 — da sua ca comment lan assert.
assert.equal(nightSpeedMult(5), 1.2, 'R-A#1 dem 1-5 giu nguyen: dem 5 he so toc = 1,2');
assert.ok(Math.abs(nightSpeedMult(8) - 1.2225) < 0.001, `R-A#1 dem 8 he so toc ~1,2225, do ${nightSpeedMult(8)}`);
assert.ok(Math.abs(nightSpeedMult(10) - 1.2375) < 0.001, `R-A#1 dem 10 he so toc ~1,2375, do ${nightSpeedMult(10)}`);
assert.ok(Math.abs(nightSpeedMult(20) - 1.3125) < 0.001, `R-A#1 dem 20 he so toc ~1,3125, do ${nightSpeedMult(20)}`);
assert.ok(Math.abs(nightSpeedMult(30) - 1.3875) < 0.001, `R-A#1 dem 30 he so toc ~1,3875, do ${nightSpeedMult(30)}`);
assert.ok(202 * nightSpeedMult(8) < 250, `R-A#1 Ke Chay dem 8 (${(202 * nightSpeedMult(8)).toFixed(0)}) phai < toc nguoi choi 250`);
assert.ok(202 * nightSpeedMult(10) < 250, `R-A#1 Ke Chay dem 10 (${(202 * nightSpeedMult(10)).toFixed(1)}) phai < toc nguoi choi 250`);
assert.ok(202 * nightSpeedMult(20) < 270, `R-A#1 Ke Chay dem 20 (${(202 * nightSpeedMult(20)).toFixed(0)}) phai < 270 (cu 308)`);

// A6-C#1: tinh anh SHOCK khong duoc nhan toc cho RUNNER — SHOCK RUNNER cu
// dem 2 = 202 x 1,2 x nightSpeedMult(2) = 254,5 > 250 (toc nguoi choi),
// lach qua bao dam kite cua R-A#1 (chi khoa toc base). Sau fix: SHOCK
// RUNNER baseSpeed = 202 (nhu RUNNER thuong, chi them HP tinh anh x1,75 +
// aura cyan), toc hieu dung = 202 x nightSpeedMult — dem 2: 212,1; dem 8:
// 246,9; dem 20: 265,1 (bang RUNNER thuong, khong vuot them). Cac loai
// khac van giu x1,2 (CLIMBER SHOCK dem 8: 150 x 1,2 x 1,2225 = 220 < 250).
{
  const shockRunner = new Zombie(9001, 300, 300, ZombieType.RUNNER, 1, 'SHOCK');
  assert.equal(shockRunner.baseSpeed, 202, 'A6-C#1 SHOCK RUNNER baseSpeed phai = 202 (khong nhan x1,2)');
  assert.ok(shockRunner.baseSpeed * nightSpeedMult(2) < 250, `A6-C#1 SHOCK RUNNER dem 2 (${(shockRunner.baseSpeed * nightSpeedMult(2)).toFixed(1)}) phai < 250 (cu 254,5)`);
  assert.ok(shockRunner.baseSpeed * nightSpeedMult(8) < 250, `A6-C#1 SHOCK RUNNER dem 8 (${(shockRunner.baseSpeed * nightSpeedMult(8)).toFixed(1)}) phai < 250 (cu 296,4)`);
  assert.ok(shockRunner.baseSpeed * nightSpeedMult(20) < 270, `A6-C#1 SHOCK RUNNER dem 20 (${(shockRunner.baseSpeed * nightSpeedMult(20)).toFixed(1)}) phai < 270 (cu 318,1)`);
  assert.ok(shockRunner.maxHealth > new Zombie(9003, 300, 300, ZombieType.RUNNER, 1, 'NONE').maxHealth, 'A6-C#1 SHOCK RUNNER van giu HP tinh anh x1,75');
  const shockClimber = new Zombie(9002, 300, 300, ZombieType.CLIMBER, 1, 'SHOCK');
  assert.equal(shockClimber.baseSpeed, 180, 'A6-C#1 SHOCK CLIMBER van nhan x1,2 (150 -> 180)');
  assert.ok(shockClimber.baseSpeed * nightSpeedMult(8) < 250, `A6-C#1 SHOCK CLIMBER dem 8 (${(shockClimber.baseSpeed * nightSpeedMult(8)).toFixed(1)}) phai < 250`);
}

// A#1: lane Ke Huc = quang huc that (toc huc x 1,2s), khong phai 300 co dinh.
{
  const z = new Zombie(7, 300, 300, ZombieType.CHARGER, 1);
  z.speedMultiplier = 1.5;
  z.v3Cooldown = 0;
  z.update(0.016, flow, [], pp, 200, true);
  assert.equal(z.chargeState, 1, 'A#1 Ke Huc vao trang thai rong');
  z.speedMultiplier = 1.5;
  z.update(0.016, flow, [], pp, 200, true);
  const expect = Math.round(z.baseSpeed * 2.2 * 1.5 * 1.2);
  assert.equal(z.chargeLaneLen, expect, `A#1 lane dem cao = ${expect}, do ${z.chargeLaneLen}`);
  const z2 = new Zombie(8, 300, 300, ZombieType.CHARGER, 1);
  z2.v3Cooldown = 0;
  z2.update(0.016, flow, [], pp, 200, true);
  z2.update(0.016, flow, [], pp, 200, true);
  assert.equal(z2.chargeLaneLen, Math.round(z2.baseSpeed * 2.2 * 1.2), 'A#1 lane dem 1 = toc huc x 1,2s');
}

// A#4: OVERLORD windup 0,8s truoc volley 5 huong.
{
  const b = new Zombie(1, 300, 300, ZombieType.BOSS, 1, 'NONE', 'OVERLORD');
  b.bossStateTimer = 0;
  const r1 = b.update(0.016, flow, [], pp, 280, true);
  assert.equal(b.bossState, 'WINDUP', 'A#4 OVERLORD vao WINDUP');
  assert.ok(!r1.spitTargets, 'A#4 chua ban ngay khi vao windup');
  assert.equal(b.bossVolleyTargets.length, 5, 'A#4 chot 5 huong ban');
  assert.ok(!!r1.roar, 'A#4 windup co roar (am bao)');
  const r2 = b.update(0.85, flow, [], pp, 280, true);
  assert.equal(b.bossState, 'CHASE', 'A#4 het windup ve CHASE');
  assert.equal(r2.spitTargets?.length ?? 0, 5, 'A#4 het windup moi ban 5 vien');
  assert.equal(r2.summonCount, 2, 'A#4 trieu hoi 2 con cung volley');
}

// A#5: Ke Chui troi len tai cho sau 2,2s + de lai ho bun (khac Ke Lan).
{
  const z = new Zombie(2, 300, 300, ZombieType.BURROWER, 1);
  z.submerged = true; z.untargetable = true; z.v3Timer = 2.2;
  const r = z.update(2.3, flow, [], { x: 900, y: 300 }, 600, true);
  assert.ok(!z.submerged, 'A#5 Ke Chui troi len sau 2,2s');
  assert.ok(Math.abs(z.x - 300) < 0.01 && Math.abs(z.y - 300) < 0.01, 'A#5 troi len TAI CHO');
  assert.ok(!!r.mudPit && Math.abs(r.mudPit.x - 300) < 0.01, 'A#5 de lai ho bun tai cho troi');
}

// R-A#3: cue am thanh Ke Lan/Chui lan/troi gan nguoi choi (<400 world) +
// dau hieu phong to (u bun 40x18, bong bong 6x6, gon 56x16 + vong canh bao).
{
  const near = { x: 400, y: 300 };
  const far = { x: 900, y: 300 };
  // Ke Lan lan xuong gan -> diveCue.
  const d1 = new Zombie(20, 300, 300, ZombieType.DIVER, 1);
  d1.v3Cooldown = 0;
  const r1 = d1.update(0.016, flow, [], { x: 600, y: 300 }, 300, true);
  assert.ok(d1.submerged, 'R-A#3 Ke Lan lan xuong khi cach 300');
  assert.ok(r1.diveCue, 'R-A#3 Ke Lan lan gan -> diveCue');
  // Ke Lan troi len gan -> diveCue; troi len xa -> khong cue.
  const d2 = new Zombie(21, 300, 300, ZombieType.DIVER, 1);
  d2.submerged = true; d2.untargetable = true; d2.v3Timer = 0.1;
  const r2 = d2.update(0.2, flow, [], near, 100, true);
  assert.ok(!d2.submerged && r2.diveCue, 'R-A#3 Ke Lan troi len gan (100) -> diveCue');
  const d3 = new Zombie(22, 300, 300, ZombieType.DIVER, 1);
  d3.submerged = true; d3.untargetable = true; d3.v3Timer = 0.1;
  const r3 = d3.update(0.2, flow, [], far, 600, true);
  assert.ok(!d3.submerged && !r3.diveCue, 'R-A#3 Ke Lan troi len xa (600) -> khong diveCue');
  // Ke Chui chui xuong gan -> diveCue; troi len gan -> ho bun + diveCue.
  const b1 = new Zombie(23, 300, 300, ZombieType.BURROWER, 1);
  b1.v3Cooldown = 0;
  const rb1 = b1.update(0.016, flow, [], { x: 600, y: 300 }, 300, true);
  assert.ok(b1.submerged && rb1.diveCue, 'R-A#3 Ke Chui chui xuong gan -> diveCue');
  const b2 = new Zombie(24, 300, 300, ZombieType.BURROWER, 1);
  b2.submerged = true; b2.untargetable = true; b2.v3Timer = 2.2;
  const rb2 = b2.update(2.3, flow, [], near, 100, true);
  assert.ok(!b2.submerged && !!rb2.mudPit && rb2.diveCue, 'R-A#3 Ke Chui troi len gan -> ho bun + diveCue');
  // Khoa text: dau hieu lon hon + game.ts moc cue bang playSplashBig co san.
  const zombieSrc = read('src/zombie.ts');
  must(zombieSrc, /diveCue\?: boolean/, 'R-A#3 ZombieActionResult thieu diveCue');
  must(zombieSrc, /this\.x - 20\)[^;]*40, 18/, 'R-A#3 u bun phai 40x18 world (cu 26x11)');
  must(zombieSrc, /Math\.round\(by\), 6, 6\)/, 'R-A#3 bong bong phai 6x6 world (cu 3x3)');
  must(zombieSrc, /this\.x - 28\)[^;]*56, 16/, 'R-A#3 gon nuoc phai 56x16 world (cu 28x8)');
  must(zombieSrc, /strokeStyle = '#ffd27a'/, 'R-A#3 vong canh bao / dau ! mau sang #ffd27a');
  must(game, /if \(action\.diveCue && this\.diveCueT <= 0\)/, 'R-A#3 game.ts chua moc cue diveCue');
  must(game, /this\.sound\.playSplashBig\(0\.5\)/, 'R-A#3 cue phai dung playSplashBig co san (khong method moi)');
  must(game, /private diveCueT: number = 0/, 'R-A#3 game.ts thieu bo dem gioi han diveCueT');
}

// A#6: Ke Leo chi leo khi co tuong phia truoc.
{
  const z1 = new Zombie(3, 300, 300, ZombieType.CLIMBER, 1);
  z1.v3Cooldown = 0;
  z1.update(0.016, flow, [], pp, 300, true, { wallAhead: false });
  assert.ok(!z1.climbing, 'A#6 khong leo khi khong co tuong');
  const z2 = new Zombie(4, 300, 300, ZombieType.CLIMBER, 1);
  z2.v3Cooldown = 0;
  z2.update(0.016, flow, [], pp, 300, true, { wallAhead: true });
  assert.ok(z2.climbing, 'A#6 leo khi co tuong phia truoc');
}

// A#12: Ke Nem gio tay 0,3s truoc khi nem.
{
  const z = new Zombie(5, 300, 300, ZombieType.THROWER, 1);
  z.spitCooldown = 0;
  const r1 = z.update(0.016, flow, [], pp, 200, true);
  assert.ok(z.throwWindupT > 0 && !r1.throwTargets, 'A#12 gio tay 0,3s truoc khi nem');
  const r2 = z.update(0.35, flow, [], pp, 200, true);
  assert.equal(r2.throwTargets?.length ?? 0, 1, 'A#12 het windup moi nem');
}

// A#13/A#14: Ke Rinh chi tang hinh khi toi/suong; Lan Tinh chi yeu khi trong sang.
{
  const s = new Zombie(9, 300, 300, ZombieType.STALKER, 1);
  s.update(0.016, flow, [], pp, 500, true, { dark: false });
  assert.ok(s.stealthAlpha === 1 || s.stealthAlpha === undefined || s.stealthAlpha > 0.9, 'A#13 ban ngay Khong tang hinh');
  const w = new Zombie(6, 300, 300, ZombieType.WISP, 1);
  w.update(0.016, flow, [], pp, 500, true, { inLight: false });
  assert.equal(w.dmgTakenMult, 1, 'A#14 ngoai vung sang: dmg x1');
  w.update(0.016, flow, [], pp, 500, true, { inLight: true });
  assert.equal(w.dmgTakenMult, 1.5, 'A#14 trong vung sang: dmg x1,5');
}

// A#8: 2 kenh chu noi — so sat thuong hien ngay, khong day lui chu su kien.
{
  const ps = new ParticleSystem(2400, 1800);
  for (let i = 0; i < 10; i++) ps.spawnFloatingText('-23', 500, 300, '#fff', 12, 'dmg');
  const dmg = ps.floatingTexts.filter((t) => t.channel === 'dmg');
  assert.ok(dmg.length <= 8, `A#8 cum dmg toi da 8 so, do ${dmg.length}`);
  assert.ok(dmg.every((t) => t.delay === 0), 'A#8 so sat thuong khong xep hang (delay 0)');
  assert.ok(dmg.every((t) => t.decay > 1.5), 'A#8 so sat thuong song ~0,6s (decay 1,67)');
  const ps2 = new ParticleSystem(2400, 1800);
  for (let i = 0; i < 10; i++) ps2.spawnFloatingText('-23', 500, 300, '#fff', 12, 'dmg');
  ps2.spawnFloatingText('Su kien 1', 500, 300, '#fff', 12, 'event');
  ps2.spawnFloatingText('Su kien 2', 500, 300, '#fff', 12, 'event');
  ps2.spawnFloatingText('Su kien 3', 500, 300, '#fff', 12, 'event');
  const ev = ps2.floatingTexts.filter((t) => t.channel === 'event');
  assert.deepEqual(ev.map((t) => t.delay), [0, 0, 0.75], 'A#8 chu su kien chi xep hang voi nhau, so dmg khong day lui (delay (n-1)x0,75)');
}

// A#10: Sung May DPS ben ~344 (23 dmg, 21/s, bang 120, nap 2,3s).
{
  const mg = WEAPON_DEFINITIONS[WeaponType.MINIGUN];
  assert.equal(mg.damage, 23, 'A#10 Sung May dmg 23 (cu 29)');
  const dps = (mg.damage * mg.magazineSize) / (mg.magazineSize / mg.fireRate + mg.reloadTime);
  assert.ok(dps >= 330 && dps <= 350, `A#10 Sung May DPS ben ~344, do ${dps.toFixed(0)}`);
}

// R-A#4: heatLevel KHONG chet — rescan noi "khong cho nao doc" la sai:
// Huong C phase 5: dan no Sung May gio chi tu frame.explosiveRounds
// (nhanh A), cong tac nhiet heatLevel >= 0,7 van mo dan no khi whenHot
// (A2), luon no tu A3. Hieu ung Thuc tinh cu (R58 khi nong) da go.
// Hanh vi that: chi Sung May tich nhiet (+0,055/phat, bao hoa 1,0 sau ~1,1s
// giu co), sung khac khong tich; nhiet giam 0,28/s khi khong ban.
{
  const mg = new WeaponInstance(WeaponType.MINIGUN);
  assert.equal(mg.heatLevel, 0, 'R-A#4 nhiet ban dau 0');
  for (let i = 0; i < 13; i++) mg.onShoot();
  assert.ok(mg.heatLevel >= 0.7, `R-A#4 13 phat Sung May -> nhiet ${mg.heatLevel.toFixed(2)} >= 0,7 (mo dan no thuc tinh)`);
  mg.update(1);
  assert.ok(mg.heatLevel < 0.7 && mg.heatLevel > 0, `R-A#4 nghi ban 1s -> nhiet giam con ${mg.heatLevel.toFixed(2)} (0,28/s)`);
  const rf = new WeaponInstance(WeaponType.RIFLE);
  for (let i = 0; i < 13; i++) rf.onShoot();
  assert.equal(rf.heatLevel, 0, 'R-A#4 sung khac khong tich nhiet');
  const playerSrc = read('src/player.ts');
  must(playerSrc, /frame\?\.explosiveRounds/, 'R-A#4 dan no Sung May gio chi tu frame.explosiveRounds (huong C phase 5, khong con Thuc tinh cu)');
  must(playerSrc, /weapon\.heatLevel >= 0\.7/, 'R-A#4 cong tac nhiet heatLevel >= 0,7 van mo dan no khi whenHot');
  must(playerSrc, /bullet\.isExplosive = true/, 'R-A#4 dan no thuc tinh chua bat isExplosive');
  must(read('src/weapons.ts'), /heatLevel >= 0,7.*dan no/, 'R-A#4 comment heatLevel phai ghi ro co che that (khong phai Overheat)');
}

// A#3: bac thang EXP sau cap 20 — cap <= 20 giu nguyen, sau do tang nhanh.
{
  const c = new Character();
  c.level = 1; assert.equal(c.need, 150, 'A#3 need(1)=150');
  c.level = 20; assert.equal(c.need, 1575, 'A#3 need(20)=1575');
  c.level = 21; assert.equal(c.need, 1680, 'A#3 need(21)=1680');
  c.level = 30; assert.equal(c.need, 3975, 'A#3 need(30)=3975');
  c.level = 55; assert.equal(c.need, 23100, 'A#3 need(55)=23100');
}

// F#5: kingBonus qua cashDropDecay — dem 30 nho hon dem 10, text khong noi "gap 5".
assert.ok(cashDropDecay(30) < cashDropDecay(10), 'F#5 decay dem 30 < dem 10');
assert.ok(cashDropDecay(10) < 0.2, `F#5 decay dem 10 ~10,5%, do ${cashDropDecay(10).toFixed(3)}`);
must(game, /kingBonus = Math\.max\(1, Math\.round\(3 \* z\.config\.cashValue \* cashDropDecay\(this\.nightNumber\)\)\)/, 'F#5 kingBonus qua cashDropDecay');
mustNot(game, /gấp 5 tiền|Gấp 5 tiền/, 'F#5 khong con text "gap 5 tien" sai so');
must(game, /giveCharm\('Vua hội ma'\)/, 'F#5 giveCharm co fallback khi het bua');

// F#6: tho +1 XP/10 HP sua + +2 XP/sang; dan thuong +1 XP/sang.
must(game, /awardFolkXp\(f\.id, chunk \/ 10\)/, 'F#6 tho +1 XP/10 HP sua');
must(game, /f\.role === 'THO'\) \{\s*\n\s*\/\/ F#6: tho sua \+2 XP\/sang/, 'F#6 tho +2 XP/sang');
must(game, /f\.role === 'DAN_THUONG'\) \{\s*\n\s*\/\/ F#6: dan thuong \+1 XP\/sang/, 'F#6 dan thuong +1 XP/sang');

// A#17: An Lang 30% + mien ao giac; so So hien tren HUD khi cao.
must(game, /BUA_LANG'\)\) rate \*= 0\.7/, 'A#17 An Lang giam so 30% (x0,7)');
must(game, /!isRogueCharmEquipped\(this\.meta\.data\.meta, 'BUA_LANG'\) && this\.ghosts\.length/, 'A#17 An Lang mien ao giac so cao');
must(read('src/bigupdate.ts'), /BUA_LANG: \{ name: 'Ấn Lặng', desc: 'Sợ tăng chậm hơn 30% \+ miễn ảo giác lúc sợ cao'/, 'A#17 mo ta An Lang moi');
must(ui, /SỢ \$\{Math\.round\(survival\.fear\)\}/, 'A#17 so So hien tren HUD khi so > 65');
must(read('src/hud_style.css'), /\.meter-label \{[^}]*white-space: nowrap;/, 'A#17 nhan So 1 dong (khong rot so xuong dong 2)');

// A#15: rung trauma summed-sines — cong don, cap 1, decay ve 0 dung yen.
{
  const cam = new Camera(1280, 800);
  cam.addShake(9);
  cam.addShake(9);
  assert.equal(cam.trauma, 1, 'A#15 trauma cong don, cap 1');
  let maxOff = 0;
  for (let i = 0; i < 30; i++) {
    cam.update(1 / 60);
    maxOff = Math.max(maxOff, Math.hypot((cam as any).currentShakeX, (cam as any).currentShakeY));
  }
  assert.ok(maxOff > 0 && maxOff <= 12.5, `A#15 bien do rung toi da ~12 world, do ${maxOff.toFixed(1)}`);
  for (let i = 0; i < 60; i++) cam.update(1 / 60);
  assert.equal(cam.trauma, 0, 'A#15 trauma decay ve 0');
  assert.equal((cam as any).currentShakeX, 0, 'A#15 offset snap ve 0 khi nghi');
  assert.equal((cam as any).currentShakeY, 0, 'A#15 offset snap ve 0 khi nghi');
  must(read('src/camera.ts'), /Math\.sin\(t \* 47\)/, 'A#15 rung bang summed sines, khong random tung khung');
  mustNot(read('src/camera.ts'), /Math\.random\(\) - 0\.5\) \* currentIntensity/, 'A#15 khong con random tung khung');
}

// A#15: toggle giam chop sang — setting di het chuoi types/meta/HTML/UI/lighting/game.
must(read('src/types.ts'), /reduceFlash: boolean/, 'A#15 GameSettings co reduceFlash');
must(read('src/meta.ts'), /reduceFlash: parsed\.settings\?\.reduceFlash/, 'A#15 meta load reduceFlash');
must(read('index.html'), /id="setReduceFlash"/, 'A#15 checkbox Giam chop sang trong Cai dat');
must(ui, /setReduceFlash/, 'A#15 ui wire checkbox reduceFlash');
must(read('src/lighting.ts'), /reduceFlash \? 0\.25 : 1\.0/, 'A#15 burst flash thanh tint khi giam chop');
must(game, /this\.reduceFlash \? 0\.15 : 0\.75/, 'A#15 set chi lam toi bot khi giam chop');

// A#16: the ghi chu 4,5s + bam de tat.
must(ui, /isNew \? 4500 : 3500/, 'A#16 the ghi chu 4,5s (moi) / 3,5s (cu), cu 9s/5s');
must(ui, /card\.onclick = \(\) =>/, 'A#16 bam the de tat');
must(read('src/style.css'), /\.note-card \{\s*\n\s*\/\* A4-HUD[\s\S]*?pointer-events: auto;/, 'A#16 the nhan click (pointer-events auto)');

// A#19: Sung Truong xuyen 1 muc tieu (niche rieng vs Sung Ban Tia).
must(read('src/player.ts'), /RIFLE.*\+ 1|piercingCount \+ overchargePierce \+ \(.*RIFLE.*1/, 'A#19 Sung Truong xuyen 1 muc tieu');

// F#10: dead code nightBossHpMult dem <=2 da xoa (boss dau tien dem 3).
mustNot(game, /nightBossHpMult = this\.nightNumber <= 2 \? 0\.6/, 'F#10 xoa nhanh boss HP 0,6 dem <=2');

console.log('check_audit5_combat: OK (A#1 toc ham + lane, A#4 windup, A#5/A#6/A#12/A#13/A#14, A#8 2 kenh, A#10 MG ~344 DPS, A#3 bac thang EXP, F#5 king decay, F#6 tho XP, A#17 An Lang, A#15 trauma + giam chop, A#16 the 4,5s, A#19 xuyen, F#10)');
