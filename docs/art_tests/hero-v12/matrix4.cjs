// Ma tran 4: die tai cho (khong teleport, khong snapTo), chup 300ms sau khi chet.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const LOG = path.join(__dirname, 'matrix4.log');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
async function main() {
  fs.writeFileSync(LOG, 'matrix4 start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5262', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5262/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto('http://localhost:5262/', { waitUntil: 'load', timeout: 60000 });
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
    await sleep(20000);
    await page.evaluate(() => { const g = window.game; if (g) g.state = 'PLAYING'; });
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
    // baseline: hero dung yen o san
    await page.evaluate(() => {
      const g = window.game; const p = g.player;
      g.dayCycle.time01 = 0.3; g.dayCycle.prevDayTime = 0.3;
      p.aimAngle = Math.PI / 2; p.isMoving = false;
    });
    await sleep(4000);
    await crop('day-die4-alive');
    // chet tai cho, chup 300ms sau
    await page.evaluate(() => {
      const p = window.game.player;
      p.aimAngle = Math.PI / 2;
      p.isDead = true; p.deathAtMs = performance.now();
    });
    await sleep(300);
    await crop('day-die4');
    await sleep(400);
    await crop('day-die4-late');
    log('state: ' + JSON.stringify(await page.evaluate(() => ({ s: window.game.state, dead: window.game.player.isDead, px: Math.round(window.game.player.x), py: Math.round(window.game.player.y), cx: Math.round(window.game.camera.x), cy: Math.round(window.game.camera.y) }))));
    log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { log('FAIL: ' + e); process.exit(1); });
