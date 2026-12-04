// Debug 5: freeze dung luc SLAMMER giơ tay (v3Mode=1) roi chup vong do.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'zombie-mech');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5275';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch {}
}
async function main() {
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING'; g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
    });
    await sleep(2000);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const sid = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('SLAMMER', 100); z.x = g.player.x + 100; z.y = g.player.y; return z.id; });
    console.log('SLAMMER id', sid);
    let windup = null;
    for (let i = 0; i < 200; i++) {
      const s = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        return z ? { v3Mode: z.v3Mode, v3T: +z.v3Timer.toFixed(2), x: Math.round(z.x), y: Math.round(z.y) } : null;
      }, sid);
      if (s && s.v3Mode === 1) { windup = s; break; }
      await sleep(50);
    }
    console.log('windup detected:', JSON.stringify(windup));
    if (windup) {
      // Freeze ngay: PAUSED + menuDirty de render 1 khung dung.
      await ev(() => { const g = window.game; g.state = 'PAUSED'; g.menuDirty = true; });
      await sleep(400);
      const data = await page.evaluate((a) => {
        const g = window.game; const sc = g.glCompositor.sceneCanvas;
        const cx = Math.floor(sc.width / 2 + (a.x - g.player.x) - a.s / 2);
        const cy = Math.floor(sc.height / 2 + (a.y - g.player.y) - a.s / 2);
        const c = document.createElement('canvas');
        c.width = a.s * 3; c.height = a.s * 3;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, cx, cy, a.s, a.s, 0, 0, a.s * 3, a.s * 3);
        return c.toDataURL('image/png');
      }, { x: windup.x, y: windup.y, s: 240 });
      const p = path.join(OUT, 'slammer-windup-frozen.png');
      fs.writeFileSync(p, Buffer.from(data.split(',')[1], 'base64'));
      fs.copyFileSync(p, path.join(PREV, 'slammer-windup-frozen.png'));
      console.log('shot: slammer-windup-frozen');
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
