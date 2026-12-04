// Watcher: lay mau g.state + dialog hien thi moi 5s trong 150s, ghi ra log file.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const LOG = path.join(__dirname, 'watch_freeze.log');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
async function main() {
  fs.writeFileSync(LOG, 'watch start ' + new Date().toISOString() + '\n');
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
    log('game ready: ' + ok);
    if (!ok) return;
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game; if (!g) return;
      g.state = 'PLAYING';
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    const sample = () => page.evaluate(() => {
      const g = window.game;
      if (!g) return 'no game';
      const vis = [];
      document.querySelectorAll('[id]').forEach((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display !== 'none' && r.width > 300 && r.height > 120) vis.push(el.id);
      });
      const sc = g.glCompositor.sceneCanvas;
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      c.getContext('2d').drawImage(sc, sc.width / 2 - 32, sc.height / 2 - 32, 64, 64, 0, 0, 64, 64);
      return JSON.stringify({ t: Math.round(performance.now() / 1000), state: g.state, time01: +g.dayCycle.time01.toFixed(3),
        px: Math.round(g.player.x), py: Math.round(g.player.y), vis, hash: c.toDataURL('image/png').slice(200, 230) });
    });
    for (let i = 0; i < 30; i++) {
      try { log(await sample()); } catch (e) { log('sample err: ' + String(e).slice(0, 150)); }
      await sleep(5000);
    }
    log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { log('FAIL: ' + e); process.exit(1); });
