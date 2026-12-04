// Chay: npx tsx scripts/check_assetsweep_g4.ts
// Self-check Asset Sweep G4 giai doan 2 — game-feel (A404/A405/A411-A415/
// A418-A420/A428/A434/A438). Kiem hanh vi that (Camera/Particles/Zombie/
// Weather voi ctx stub ghi alpha) + regex khoa tren source noi logic chi
// ton tai trong game.ts/ui.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Camera } from '../src/camera';
import { ParticleSystem } from '../src/particles';
import { Weather } from '../src/weather';
import { Zombie } from '../src/zombie';
import { ZombieType } from '../src/types';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const weatherSrc = read('src/weather.ts');

// A428: toggle giam chop sang phu flash set toan man hinh trong weather.
// Do that qua ctx stub ghi lai alpha tung lop fillRect (flash=1, intensity=0).
{
  const w = new Weather();
  const mkCtx = () => {
    const calls: { a: number; s: string }[] = [];
    return {
      calls,
      globalAlpha: 0,
      fillStyle: '',
      globalCompositeOperation: 'source-over',
      save() {},
      restore() {},
      fillRect(_x: number, _y: number, _w: number, _h: number) {
        calls.push({ a: this.globalAlpha, s: this.fillStyle });
      },
    };
  };
  const run = (reduce: boolean) => {
    w.reduceFlash = reduce;
    w.flash = 1;
    w.flashStrength = 1;
    w.intensity = 0;
    (w as unknown as { bolt: number[] }).bolt = [];
    const ctx = mkCtx();
    w.renderScreen(ctx as unknown as CanvasRenderingContext2D, 480, 270);
    const blue = ctx.calls.filter((c) => c.s === '#b8c8ff').map((c) => c.a);
    const white = ctx.calls.filter((c) => c.s === '#ffffff').map((c) => c.a);
    return { blueMax: Math.max(0, ...blue), whiteMax: Math.max(0, ...white), whiteCalls: white.length };
  };
  const off = run(false);
  const on = run(true);
  assert.ok(off.blueMax > 0.4, `A428 flash xanh khi tat toggle phai manh, do ${off.blueMax}`);
  assert.ok(on.blueMax <= 0.25 * off.blueMax, `A428 flash xanh khi bat toggle <= 0,25x khi tat (do ${on.blueMax} vs ${off.blueMax})`);
  assert.equal(on.whiteCalls, 0, 'A428 bat toggle thi bo han lop trang giua');
  must(weatherSrc, /reduceFlash \? 0\.2 : 1/, 'A428 weather co fScale 0,2 khi giam chop');
  must(weatherSrc, /setReduceFlash\(v: boolean\)/, 'A428 weather co setter setReduceFlash');
  must(game, /this\.weather\.setReduceFlash\(this\.reduceFlash\)/, 'A428 applySettings truyen toggle xuong weather');
}

// A404: giu co sung truong 9,8 phat/s 3s — trauma can bang < 1,0 va van doc duoc.
{
  const cam = new Camera(1280, 800);
  let t = 0;
  let nextShot = 0;
  const tail: number[] = [];
  for (let i = 0; i < 180; i++) {
    const dt = 1 / 60;
    t += dt;
    if (t >= nextShot) {
      cam.addShake(2.8);
      nextShot += 1 / 9.8;
    }
    cam.update(dt);
    if (t >= 2) tail.push(cam.trauma);
  }
  const eq = tail.reduce((a, b) => a + b, 0) / tail.length;
  assert.ok(eq < 1.0, `A404 trauma can bang giu co sung truong < 1,0, do ${eq.toFixed(2)}`);
  assert.ok(eq > 0.2, `A404 trauma can bang van doc duoc (> 0,2), do ${eq.toFixed(2)}`);
  // Don rung lon ve 0 han (snap) sau 2s.
  const cam2 = new Camera(1280, 800);
  cam2.addShake(16);
  for (let i = 0; i < 120; i++) cam2.update(1 / 60);
  assert.equal(cam2.trauma, 0, 'A404 don rung lon snap ve 0 sau 2s');
  must(read('src/camera.ts'), /this\.trauma \* \(2\.5 \+ 3 \* this\.trauma\)/, 'A404 decay ti le T*(2,5+3T)');
}

// A405: sung may 21 phat/s co rung da throttle (I=1,2 moi 0,15s).
must(game, /minigunShakeTick = 0\.15/, 'A405 rung sung may throttle 0,15s');
must(game, /if \(this\.minigunShakeTick <= 0\) \{\n\s*this\.minigunShakeTick = 0\.15;\n\s*this\.addShake\(1\.2\);/, 'A405 rung sung may I=1,2 da throttle');

// A411/A412: ket lieu + do don co guard nhu giet thuong.
must(game, /best\.takeDamage\(99999, killAngle, 580\);\n\s*\/\/ A411[\s\S]*?if \(this\.hitStopTimer <= 0\) this\.hitStopTimer = 0\.042;/, 'A411 ket lieu co guard hit-stop');
must(game, /if \(this\.hitStopTimer <= 0\) this\.hitStopTimer = 0\.045;/, 'A412 do don 0,045s + guard');

// A413: ha boss hit-stop 0,10s.
must(game, /this\.hitStopTimer = 0\.10;/, 'A413 ha boss hit-stop 0,10s');

// A414: no co hit-stop 0,06s (triggerExplosion + binh CRYO).
// R-C#6: triggerExplosion re nhanh toxic/thuong — hit-stop van dung truoc ca 2 tieng no.
must(game, /if \(this\.hitStopTimer <= 0\) this\.hitStopTimer = 0\.06;\n\s*\/\/ R-C#6[^\n]*\n\s*if \(isToxic\) this\.sound\.playExplosionToxic\(\);\n\s*else this\.sound\.playExplosion\(\);/, 'A414 triggerExplosion hit-stop 0,06s');
// (User 2026-12-03: xoa prop sci-fi — binh cryo da xoa han nen assert
// hit-stop vo binh cryo khong con ap dung; thay bang assert khong con
// nhanh CRYO trong detonateBarrel.)
mustNot(game, /variant === 'CRYO'/, 'A414 khong con nhanh binh CRYO sau khi xoa prop');

// A415: camera.update chay trong hit-stop (trauma decay bang real-time).
must(game, /if \(this\.hitStopTimer > 0\) \{\n\s*this\.hitStopTimer = Math\.max\(0, this\.hitStopTimer - dt\);\n[\s\S]*?this\.camera\.update\(dt\);/, 'A415 camera.update chay trong nhanh hit-stop');

// A418: diem giet va so sat thuong tach lane (y khac nhau >= 20 world).
{
  const ps = new ParticleSystem();
  ps.floatingTexts.length = 0;
  ps.spawnFloatingText('-32', 1000, 1000, '#e8e0c8', 10, 'dmg');
  ps.spawnFloatingText('+210 (x7)', 1000, 1000, '#fbbf24', 13, 'dmg');
  const dmg = ps.floatingTexts.find((t) => t.text === '-32');
  const score = ps.floatingTexts.find((t) => t.text === '+210 (x7)');
  assert.ok(dmg && score, 'A418 ca 2 chu deu spawn');
  assert.ok(Math.abs(dmg!.y - score!.y) >= 20, `A418 y diem giet != y so dmg (>= 20), do ${dmg!.y} vs ${score!.y}`);
  // 3 so dmg cung cum thi stagger thanh 3 lane khac nhau.
  ps.floatingTexts.length = 0;
  ps.spawnFloatingText('-10', 1000, 1000, '#e8e0c8', 10, 'dmg');
  ps.spawnFloatingText('-20', 1000, 1000, '#e8e0c8', 10, 'dmg');
  ps.spawnFloatingText('-30', 1000, 1000, '#e8e0c8', 10, 'dmg');
  const ys = new Set(ps.floatingTexts.map((t) => t.y));
  assert.equal(ys.size, 3, `A418 3 so dmg cung cum stagger 3 lane, do ${[...ys]}`);
  ps.floatingTexts.length = 0;
}

// A419: so noi co age + pop scale 1,3->1 trong 0,1s dau.
{
  const ps = new ParticleSystem();
  ps.spawnFloatingText('-32', 1000, 1000, '#e8e0c8', 10, 'dmg');
  const t0 = ps.floatingTexts[0];
  assert.equal(t0.age, 0, 'A419 age khoi tao 0');
  ps.update(0.05);
  assert.ok(t0.age > 0.04 && t0.age < 0.06, `A419 age tang theo thoi gian, do ${t0.age}`);
  must(game, /const pop = t\.age < 0\.1 \? 1\.3 - 0\.3 \* \(t\.age \/ 0\.1\) : 1;/, 'A419 pop scale 1,3->1 trong renderTextOverlay');
  ps.floatingTexts.length = 0;
}

// A420: squash quai 0,14s, scale luoi 1/16.
// Audit-scene2x 2a: 1,18/0,8 cu cho kich thuoc dich le; ve luoi 1/16
// 1,1875/0,8125 (sprite 64 -> 76x52) giu nguyen cam giac.
{
  const z = new Zombie(7, 300, 300, ZombieType.CHARGER, 1);
  z.takeDamage(5, 0, 200);
  assert.equal(z.hurtFlashTimer, 0.14, 'A420 cua so squash quai 0,14s');
  must(read('src/zombie.ts'), /ctx\.scale\(1\.1875, 0\.8125\)/, 'A420 squash scale 1,1875/0,8125 (luoi 1/16)');
}

// A434: chapter card 3,5s + cinema bars ease in/out.
must(ui, /durationMs: number = 3500/, 'A434 chapter card mac dinh 3,5s');
must(game, /const k = p < 0\.16 \? 1 - \(1 - p \/ 0\.16\) \* \(1 - p \/ 0\.16\) : 1 - \(\(p - 0\.16\) \/ 0\.84\) \* \(\(p - 0\.16\) \/ 0\.84\);/, 'A434 cinema bars ease-out vao + ease-in ra');

// A438: tham so duration chet cua addShake da xoa het.
must(read('src/camera.ts'), /addShake\(intensity: number\) \{/, 'A438 Camera.addShake chi con 1 tham so');
must(game, /private addShake\(intensity: number\) \{/, 'A438 Game.addShake chi con 1 tham so');
mustNot(game, /addShake\([^)]*,\s*[\d.]+\)/, 'A438 khong con call addShake 2 doi so kieu so');
mustNot(game, /addShake\(i, d\)/, 'A438 khong con adapter (i, d)');
mustNot(read('src/fishing.ts'), /duration: number\) => void/, 'A438 fishing ctx het param duration');
mustNot(read('src/sky_events.ts'), /duration: number\) => void/, 'A438 sky_events ctx het param duration');

// A430/A432/A426: CHI xac minh code (compositor WebGL2 inactive tren headless,
// telegraph <1s khong nhin kip) — ghi ro, khong khang dinh bang mat.
must(read('src/gl_compositor.ts'), /addShockwave\(screenX: number, screenY: number, maxRadiusPx: number = 220/, 'A430 addShockwave ton tai (code-only, chua xac minh bang mat)');
must(read('src/gl_compositor.ts'), /col = mix\(col, coldGrade, clamp\(u_bulletTime/, 'A432 grade lanh bullet-time ton tai (code-only, chua xac minh bang mat)');
must(read('src/zombie.ts'), /this\.bossStateTimer = 0\.85;/, 'A426 TYRANT telegraph 0,85s (code-only)');
must(read('src/zombie.ts'), /this\.bossStateTimer = 0\.8;/, 'A426 OVERLORD windup 0,8s (code-only)');
must(read('src/zombie.ts'), /rống 0\.7s/, 'A426 Ke Huc rong 0,7s (code-only)');

console.log('check_assetsweep_g4: OK (A404/A405/A411/A412/A413/A414/A415/A418/A419/A420/A428/A434/A438 + A430/A432/A426 code-only)');
