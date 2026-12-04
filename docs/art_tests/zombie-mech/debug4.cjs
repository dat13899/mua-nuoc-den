// Debug 4: BLINDER + SCREAMER — theo doi spitCooldown/v3Cooldown/dist/LOS/globs.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5274';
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
    page.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 300)));
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    const ensurePlaying = () => page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING'; g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
    });
    await ensurePlaying();
    await sleep(2000);
    const ev = (fn, arg) => page.evaluate(fn, arg);

    // --- BLINDER ---
    const bid = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('BLINDER', 200); z.x = g.player.x + 200; z.y = g.player.y; return z.id; });
    console.log('BLINDER id', bid, 'player at', JSON.stringify(await ev(() => ({ x: Math.round(window.game.player.x), y: Math.round(window.game.player.y) }))));
    for (let i = 0; i < 14; i++) {
      await sleep(500);
      const s = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return null;
        const d = Math.hypot(z.x - g.player.x, z.y - g.player.y);
        return { state: g.state, spitCd: +z.spitCooldown.toFixed(2), dist: Math.round(d), los: g.terrain.checkLineOfSight(z.x, z.y, g.player.x, g.player.y), globs: g.mudGlobs.length, blind: +g.blindTimer.toFixed(2), zx: Math.round(z.x), zy: Math.round(z.y) };
      }, bid);
      console.log('BLINDER t+' + (i * 0.5 + 0.5) + 's', JSON.stringify(s));
      if (s && s.globs > 0) break;
      await ensurePlaying();
    }
    // --- SCREAMER ---
    await ev(() => { const g = window.game; g.zombies.length = 0; });
    const scid = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('SCREAMER', 200); z.x = g.player.x + 200; z.y = g.player.y; return z.id; });
    console.log('SCREAMER id', scid);
    for (let i = 0; i < 14; i++) {
      await sleep(500);
      const s = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return null;
        const d = Math.hypot(z.x - g.player.x, z.y - g.player.y);
        return { state: g.state, v3Mode: z.v3Mode, v3Cd: +z.v3Cooldown.toFixed(2), v3T: +z.v3Timer.toFixed(2), dist: Math.round(d), los: g.terrain.checkLineOfSight(z.x, z.y, g.player.x, g.player.y), stun: +g.player.stunTimer.toFixed(2) };
      }, scid);
      console.log('SCREAMER t+' + (i * 0.5 + 0.5) + 's', JSON.stringify(s));
      if (s && s.stun > 0) break;
      await ensurePlaying();
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
