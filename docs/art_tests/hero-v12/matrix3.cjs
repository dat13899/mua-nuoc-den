// Ma tran 3: wade + die voi camera.snapTo (khong doi lerp).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const LOG = path.join(__dirname, 'matrix3.log');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
async function main() {
  fs.writeFileSync(LOG, 'matrix3 start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5260', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5260/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto('http://localhost:5260/', { waitUntil: 'load', timeout: 60000 });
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
    // WADE: teleport nuoc + snap camera
    await page.evaluate(() => {
      const g = window.game; const p = g.player;
      p.x = 3172; p.y = 1222;
      g.camera.snapTo(p.x, p.y);
      p.aimAngle = Math.PI / 2; p.isMoving = true;
    });
    log('wadeDepth: ' + JSON.stringify(await page.evaluate(() => window.game.player.wadeDepth)));
    await waitFresh();
    await crop('day-wade3');
    // DIE: ve san + snap + chet
    await page.evaluate(() => {
      const g = window.game; const p = g.player;
      p.x = 3452; p.y = 1534; p.wadeDepth = 0; p.isMoving = false;
      g.camera.snapTo(p.x, p.y);
      p.aimAngle = Math.PI / 2;
      p.isDead = true; p.deathAtMs = performance.now() - 250;
    });
    await waitFresh();
    await crop('day-die3');
    log('state: ' + JSON.stringify(await page.evaluate(() => ({ s: window.game.state, dead: window.game.player.isDead }))));
    log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { log('FAIL: ' + e); process.exit(1); });
