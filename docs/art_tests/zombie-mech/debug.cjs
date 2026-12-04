// Debug nhanh: LEECHER co hut khong? BLINDER co phun khong?
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5271';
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
    await page.evaluate(() => {
      const g = window.game; g.state = 'PLAYING';
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    await sleep(8000);
    await page.evaluate(() => {
      const g = window.game; g.state = 'PLAYING';
      g.dayCycle.time01 = 0.75; g.dayCycle.prevDayTime = 0.75;
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    await sleep(1000);
    const ev = (fn, arg) => page.evaluate(fn, arg);

    // --- LEECHER ---
    const lid = await ev(() => { const g = window.game; g.player.armor = 0; const z = g.debugSpawnZombie('LEECHER', 30); return z.id; });
    console.log('LEECHER id', lid);
    for (let i = 0; i < 10; i++) {
      await sleep(500);
      const s = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        const p = g.player;
        return z ? { v3Mode: z.v3Mode, tickT: +z.leechTickT.toFixed(2), drained: z.leechDrained, hp: p.health, exec: p.isExecuting, ghost: +p.ghostT.toFixed(2), dash: p.isDashing, dead: p.isDead, state: g.state, zhp: Math.round(z.health) } : null;
      }, lid);
      console.log('LEECHER t+' + (i * 0.5 + 0.5) + 's', JSON.stringify(s));
      if (s && s.drained > 0) break;
    }

    // --- BLINDER ---
    await ev(() => { const g = window.game; g.zombies.length = 0; g.player.health = g.player.maxHealth; });
    const bid = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('BLINDER', 200); z.x = g.player.x + 200; z.y = g.player.y; return z.id; });
    console.log('BLINDER id', bid);
    for (let i = 0; i < 12; i++) {
      await sleep(500);
      const s = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return null;
        const d = Math.hypot(z.x - g.player.x, z.y - g.player.y);
        return { spitCd: +z.spitCooldown.toFixed(2), dist: Math.round(d), los: g.terrain.checkLineOfSight(z.x, z.y, g.player.x, g.player.y), globs: g.mudGlobs.length, blind: +g.blindTimer.toFixed(2), special: +z.specialTimer.toFixed(2) };
      }, bid);
      console.log('BLINDER t+' + (i * 0.5 + 0.5) + 's', JSON.stringify(s));
      if (s && s.globs > 0) break;
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
