// Debug: Khong Lo co ve trong game khong? Spawn, doc frame index, chup full-page.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5273';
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
      g.state = 'PLAYING';
    });
    await sleep(1000);
    const info = await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('GIANT', 200);
      if (!z) return null;
      // Dat ngay truoc mat nguoi choi, dung yen (toc 0 tam de chup).
      z.x = g.player.x + 150; z.y = g.player.y;
      z.config.speed = 0;
      return { id: z.id, x: Math.round(z.x), y: Math.round(z.y), px: Math.round(g.player.x), py: Math.round(g.player.y) };
    });
    console.log('spawned:', JSON.stringify(info));
    await sleep(1500);
    const st = await page.evaluate((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      if (!z) return null;
      return {
        x: Math.round(z.x), y: Math.round(z.y), frame: z.zombieFrameIndex(),
        animClock: +z.animClock.toFixed(2), dir: z.dir, attackAnimTimer: +z.attackAnimTimer.toFixed(2),
        v3Mode: z.v3Mode, alpha: z.alpha, visible: z.visible, isDead: z.isDead,
        sheet: g.assets.zombieSheets ? Object.keys(g.assets.zombieSheets).filter((k) => k.includes('giant')) : 'n/a',
      };
    }, info.id);
    console.log('state:', JSON.stringify(st));
    await page.screenshot({ path: path.join(OUT, 'debug-giant-ingame.png') });
    console.log('shot saved');
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
