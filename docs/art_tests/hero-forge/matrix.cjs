// Ma tran hero forge (agent-sprite-forge PixelSpec) — rut gon cho ban thu.
// Dung: node docs/art_tests/hero-forge/matrix.cjs (chay tu worktree hero-forge-integrate)
// Anh ra: docs/art_tests/hero-forge/matrix/*.png (crop sceneCanvas 200x200, phong 4x) + copy chinh ra ~/workspace/pilot-previews/hero-forge-integrate/
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const LOG = path.join(__dirname, 'matrix.log');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'hero-forge-integrate');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('matrix: FAIL — khong tim thay playwright-core.'); process.exit(1); }
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREV, { recursive: true });

async function main() {
  fs.writeFileSync(LOG, 'matrix start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5261', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5261/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    // Chong nhiem cong: xac minh server dang phuc vu code heroforge (assets.ts co pixelHeroForge).
    const marker = await fetch('http://localhost:5261/src/assets.ts', { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => '');
    if (!marker.includes('pixelHeroForge')) {
      log('FAIL: server 5261 khong phuc vu code heroforge (nhiem cong?) — dung lai, khong chup nham code cu.');
      return;
    }
    log('server OK: phuc vu code heroforge (co pixelHeroForge).');
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto('http://localhost:5261/', { waitUntil: 'load', timeout: 60000 });
    let ok = false;
    for (let i = 0; i < 12; i++) {
      try { ok = await page.evaluate(() => !!window.game); } catch {}
      if (ok) break;
      await sleep(5000);
    }
    if (!ok) { log('no game'); return; }
    // Kiem tra sheet forge dang dung
    const probe = await page.evaluate(() => {
      const g = window.game;
      const sh = g.assets.pixelOperatorSheets.VANGUARD;
      return { hasForge: !!g.assets.pixelHeroForge?.heroV11, hasV12: !!g.assets.pixelHeroV12?.heroV11, img: sh?.img?.src ?? '' };
    });
    log('probe: ' + JSON.stringify(probe));
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game; if (!g) return;
      g.state = 'PLAYING';
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    await sleep(15000);
    await page.evaluate(() => { const g = window.game; if (g) g.state = 'PLAYING'; });

    const hash = () => page.evaluate(() => {
      const sc = window.game.glCompositor.sceneCanvas;
      const c = document.createElement('canvas');
      c.width = 100; c.height = 100;
      c.getContext('2d').drawImage(sc, sc.width / 2 - 50, sc.height / 2 - 50, 100, 100, 0, 0, 100, 100);
      return c.toDataURL('image/png').slice(200, 260);
    });
    const waitFresh = async () => {
      const h0 = await hash();
      for (let i = 0; i < 15; i++) { await sleep(400); const h = await hash(); if (h !== h0) return true; }
      return false;
    };
    const crop = async (name, size = 200) => {
      const data = await page.evaluate((s) => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const x0 = Math.floor(sc.width / 2 - s / 2), y0 = Math.floor(sc.height / 2 - s / 2);
        const c = document.createElement('canvas');
        c.width = s * 4; c.height = s * 4;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, x0, y0, s, s, 0, 0, s * 4, s * 4);
        return c.toDataURL('image/png');
      }, size);
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      log('  shot: ' + name);
    };
    const setTime = (t) => page.evaluate((tt) => {
      const g = window.game;
      g.dayCycle.time01 = tt; g.dayCycle.prevDayTime = tt;
    }, t);
    const reset = () => page.evaluate(() => {
      const p = window.game.player;
      p.aimAngle = Math.PI / 2; p.isMoving = false; p.shootAnimTimer = 0; p.meleeAnimT = 0;
      p.hurtFlashTimer = 0; p.wadeDepth = 0; p.isDead = false; p.throwAnimT = 0; p.interactAnimT = 0;
      p.isDashing = false; p.dashTimer = 0; p.currentWeaponIndex = 0;
      window.game.state = 'PLAYING';
    });
    const setDir = (dir) => page.evaluate((d) => {
      const p = window.game.player;
      p.aimAngle = d === 'S' ? Math.PI / 2 : d === 'E' ? 0 : d === 'N' ? -Math.PI / 2 : Math.PI;
    }, dir);
    const freeze = (setupFn) => page.evaluate((fnStr) => {
      const fn = eval('(' + fnStr + ')');
      fn(window.game);
      window.game.state = 'PAUSED';
      // Ep render lai ngay ca khi da o PAUSED (loop chi render 1 khung khi vua
      // chuyen sang PAUSED; freeze lien tiep khong doi trang thai thi khong render).
      window.game.menuDirty = true;
    }, setupFn.toString());
    // Freeze xong phai doi 1-2 khung rAF de game render 1 khung PAUSED (menuDirty)
    // roi moi crop — khong thi crop doc nham khung cu (stale).
    const freezeShot = async (name, setupFn) => {
      await freeze(setupFn);
      await sleep(400);
      await crop(name);
    };

    // --- IDLE: ngay S/E/N/W, hoang hon S, dem S, nua dem S, mua ngay S ---
    await reset(); await setTime(0.3); await waitFresh(); await crop('day-idle-S');
    await setDir('E'); await waitFresh(); await crop('day-idle-E');
    await setDir('N'); await waitFresh(); await crop('day-idle-N');
    await setDir('W'); await waitFresh(); await crop('day-idle-W');
    await reset(); await setTime(0.7); await waitFresh(); await crop('dusk-idle-S');
    await reset(); await setTime(0.9); await waitFresh(); await crop('night-idle-S');
    await reset(); await setTime(0.0); await waitFresh(); await crop('midnight-idle-S');
    await reset(); await setTime(0.3);
    await page.evaluate(() => window.game.weather.force(1));
    await sleep(2500); await waitFresh(); await crop('day-rain-idle-S');
    await page.evaluate(() => window.game.weather.force(0));

    // --- WALK: ngay S/E, dem S ---
    await reset(); await setTime(0.3);
    await page.evaluate(() => { const p = window.game.player; p.isMoving = true; p.aimAngle = Math.PI / 2; });
    await waitFresh(); await crop('day-walk-S');
    await page.evaluate(() => { const p = window.game.player; p.aimAngle = 0; });
    await waitFresh(); await crop('day-walk-E');
    await reset(); await setTime(0.9);
    await page.evaluate(() => { const p = window.game.player; p.isMoving = true; p.aimAngle = Math.PI / 2; });
    await waitFresh(); await crop('night-walk-S');
    await reset();

    // --- SHOOT (sung truong): ngay S/E/N, dem E ---
    const rifle = () => page.evaluate(() => {
      const p = window.game.player;
      if (p.weapons[2]) { p.weapons[2].isUnlocked = true; p.currentWeaponIndex = 2; }
    });
    await rifle(); await setTime(0.3);
    await freezeShot('day-shoot-rifle-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.shootAnimTimer = 0.10; });
    await freezeShot('day-shoot-rifle-E', () => { const p = window.game.player; p.aimAngle = 0; p.shootAnimTimer = 0.10; });
    await freezeShot('day-shoot-rifle-N', () => { const p = window.game.player; p.aimAngle = -Math.PI / 2; p.shootAnimTimer = 0.10; });
    await reset(); await rifle(); await setTime(0.9);
    await freezeShot('night-shoot-rifle-E', () => { const p = window.game.player; p.aimAngle = 0; p.shootAnimTimer = 0.10; });
    await reset();

    // --- MELEE (hitFrame): ngay S/E ---
    await setTime(0.3);
    await freezeShot('day-melee-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.meleeAnimT = 0.14; p.meleeAnimDur = 0.28; });
    await freezeShot('day-melee-E', () => { const p = window.game.player; p.aimAngle = 0; p.meleeAnimT = 0.14; p.meleeAnimDur = 0.28; });
    await reset();

    // --- DASH: ngay S/E ---
    await setTime(0.3);
    await freezeShot('day-dash-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.isDashing = true; p.dashTimer = 0.10; p.dashDir = { x: 0, y: 1 }; });
    await freezeShot('day-dash-E', () => { const p = window.game.player; p.aimAngle = 0; p.isDashing = true; p.dashTimer = 0.10; p.dashDir = { x: 1, y: 0 }; });
    await reset();

    // --- HURT: ngay S ---
    await setTime(0.3);
    await freezeShot('day-hurt-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.hurtFlashTimer = 10; });
    await reset();

    // --- THROW: ngay S ---
    await setTime(0.3);
    await freezeShot('day-throw-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.throwAnimT = 0.16; });
    await reset();

    // --- INTERACT: ngay S ---
    await setTime(0.3);
    await freezeShot('day-interact-S', () => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.interactAnimT = 0.20; });
    await reset();

    // --- DIE: ngay S, dem S ---
    await setTime(0.3);
    await page.evaluate(() => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.isDead = true; p.deathAtMs = performance.now() - 200; });
    await waitFresh(); await crop('day-die-S');
    await page.evaluate(() => { const p = window.game.player; p.isDead = false; });
    await sleep(1500);
    await reset(); await setTime(0.9);
    await page.evaluate(() => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.isDead = true; p.deathAtMs = performance.now() - 200; });
    await waitFresh(); await crop('night-die-S');
    await page.evaluate(() => { const p = window.game.player; p.isDead = false; });
    await sleep(1500);
    await reset();

    // --- WADE: nuoc that ---
    const water = await page.evaluate(async () => {
      const g = window.game; const p = g.player;
      const ox = p.x, oy = p.y;
      for (let r = 150; r <= 1200; r += 150) {
        for (let a = 0; a < 8; a++) {
          p.x = ox + Math.cos(a * Math.PI / 4) * r;
          p.y = oy + Math.sin(a * Math.PI / 4) * r;
          await new Promise((res) => setTimeout(res, 300));
          if (p.wadeDepth > 0) return { x: Math.round(p.x), y: Math.round(p.y), wade: p.wadeDepth };
        }
      }
      p.x = ox; p.y = oy;
      return null;
    });
    log('water: ' + JSON.stringify(water));
    if (water) {
      await setTime(0.3);
      // Snap camera vao player sau teleport (khong thi crop lech, hero bi cay che).
      await page.evaluate(() => {
        const g = window.game; const p = g.player;
        g.camera.snapTo(p.x, p.y);
        p.aimAngle = Math.PI / 2; p.isMoving = true;
      });
      await sleep(600); await waitFresh(); await crop('day-wade');
      log('wadeDepth: ' + JSON.stringify(await page.evaluate(() => window.game.player.wadeDepth)));
    }
    await page.evaluate(() => { const p = window.game.player; p.x = 3452; p.y = 1534; p.wadeDepth = 0; });
    await sleep(2000);
    await reset();

    // --- CANH DAN LANG: ngay S (tim dan gan nhat, dung canh) ---
    const folk = await page.evaluate(() => {
      const g = window.game; const p = g.player;
      const list = (g.people ?? []).filter((v) => v && typeof v.x === 'number');
      if (!list.length) return null;
      let best = list[0], bd = 1e12;
      for (const v of list) { const d = (v.x - p.x) ** 2 + (v.y - p.y) ** 2; if (d < bd) { bd = d; best = v; } }
      p.x = best.x + 60; p.y = best.y + 10;
      g.camera.snapTo(p.x, p.y);
      return { x: Math.round(best.x), y: Math.round(best.y) };
    });
    log('folk: ' + JSON.stringify(folk));
    if (folk) {
      await setTime(0.3); await sleep(600); await waitFresh(); await crop('day-next-villager', 260);
    }
    await reset();

    // --- CANH ZOMBIE: ngay S + dem S (spawn WALKER canh player) ---
    await setTime(0.3);
    await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('WALKER', 260);
      if (z) { z.x = g.player.x + 70; z.y = g.player.y + 10; z.speed = 0; z.emergeTimer = 0; z.maxHealth = 99999; z.health = 99999; }
    });
    await waitFresh(); await crop('day-next-zombie', 260);
    await reset(); await setTime(0.9);
    await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('WALKER', 260);
      if (z) { z.x = g.player.x + 70; z.y = g.player.y + 10; z.speed = 0; z.emergeTimer = 0; z.maxHealth = 99999; z.health = 99999; }
    });
    await waitFresh(); await crop('night-next-zombie', 260);
    await reset();

    // --- CANH CUA NHA: ngay S (tim cua gan nhat, dung truoc cua) ---
    const door = await page.evaluate(() => {
      const g = window.game; const p = g.player;
      const doors = (g.doors ?? []).filter((d) => d && typeof d.x === 'number');
      if (!doors.length) return null;
      let best = doors[0], bd = 1e12;
      for (const d of doors) { const dd = (d.x - p.x) ** 2 + (d.y - p.y) ** 2; if (dd < bd) { bd = dd; best = d; } }
      p.x = best.x; p.y = best.y + 70;
      g.camera.snapTo(p.x, p.y);
      return { x: Math.round(best.x), y: Math.round(best.y) };
    });
    log('door: ' + JSON.stringify(door));
    if (door) {
      await setTime(0.3); await sleep(600); await waitFresh(); await crop('day-next-door', 260);
    }
    await reset();

    log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { log('FAIL: ' + e); process.exit(1); });
