// Ma tran bu hero v12: wade (nuoc that), die, nua dem, mua, sung truong, bua+non.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const LOG = path.join(__dirname, 'matrix2.log');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
async function main() {
  fs.writeFileSync(LOG, 'matrix2 start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5261', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5261/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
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
    const crop = async (name) => {
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const s = 200, x0 = Math.floor(sc.width / 2 - s / 2), y0 = Math.floor(sc.height / 2 - s / 2);
        const c = document.createElement('canvas');
        c.width = s * 4; c.height = s * 4;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, x0, y0, s, s, 0, 0, s * 4, s * 4);
        return c.toDataURL('image/png');
      });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      log('  shot: ' + name);
    };
    const setTime = (t) => page.evaluate((tt) => {
      const g = window.game;
      g.dayCycle.time01 = tt; g.dayCycle.prevDayTime = tt;
    }, t);
    const idleS = () => page.evaluate(() => {
      const p = window.game.player;
      p.aimAngle = Math.PI / 2; p.isMoving = false; p.shootAnimTimer = 0; p.meleeAnimT = 0;
      p.hurtFlashTimer = 0; p.wadeDepth = 0; p.isDead = false; p.throwAnimT = 0; p.interactAnimT = 0;
    });
    // 1. WADE: quet nuoc that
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
      await page.evaluate(() => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.isMoving = true; });
      await waitFresh();
      await crop('day-wade-natural2');
      log('wadeDepth now: ' + JSON.stringify(await page.evaluate(() => window.game.player.wadeDepth)));
    }
    // dua player ve san + idle
    await page.evaluate(() => { const p = window.game.player; p.x = 3452; p.y = 1534; p.wadeDepth = 0; });
    await sleep(2000);
    // 2. DIE: chup ngay khi vua dat isDead
    await setTime(0.3);
    await page.evaluate(() => {
      const p = window.game.player;
      p.aimAngle = Math.PI / 2;
      p.isDead = true; p.deathAtMs = performance.now() - 200;
    });
    await waitFresh();
    await crop('day-die2');
    await page.evaluate(() => { const p = window.game.player; p.isDead = false; });
    await sleep(1500);
    // 3. NUA DEM
    await idleS(); await setTime(0.0);
    await waitFresh(); await crop('midnight-idle-S');
    // 4. MUA (ban ngay)
    await idleS(); await setTime(0.3);
    await page.evaluate(() => window.game.weather.force(1));
    await sleep(2500); await waitFresh(); await crop('day-rain-idle-S');
    await page.evaluate(() => window.game.weather.force(0));
    // 5. SUNG TRUONG
    await idleS(); await setTime(0.3);
    await page.evaluate(() => {
      const p = window.game.player;
      if (p.weapons[2]) { p.weapons[2].isUnlocked = true; p.currentWeaponIndex = 2; }
      p.aimAngle = 0; p.shootAnimTimer = 0.5;
    });
    await waitFresh(); await crop('day-shoot-rifle-E');
    // 6. BUA + NON
    await page.evaluate(() => {
      const p = window.game.player;
      p.currentWeaponIndex = 0; p.shootAnimTimer = 0;
      p.gear.charms = ['#e84a5a', '#ffd24a']; p.gear.hat = true;
      p.aimAngle = Math.PI / 2;
    });
    await waitFresh(); await crop('day-idle-charm-hat-S');
    log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { log('FAIL: ' + e); process.exit(1); });
