// Debug 10: SHELLBACK trong game that (khong dong bang) — doi luc alpha
// diem yeu cao (wp > 0,9) roi chup anh + quet pixel vang/do quanh zombie.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5280';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'zombie-mech');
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
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun('VANGUARD', 'NORMAL');
      // Dong dialog mo dau run (chon dao) + an overlay, nhu probe.cjs.
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
      g.time01 = 0.15; g.prevDayTime = 0.15;
    });
    await sleep(3000);
    // Dam bao khong con dialog nao mo.
    await page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
    });
    // Spawn SHELLBACK gan nguoi choi, doi wp cao.
    const info = await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('SHELLBACK', 220);
      return { id: z.id };
    });
    console.log('spawned', JSON.stringify(info));
    let shot = null;
    for (let i = 0; i < 120; i++) {
      await sleep(100);
      const st = await page.evaluate((id) => {
        const g = window.game;
        const z = g.zombies.find((zz) => zz.id === id);
        if (!z || z.isDead) return null;
        const wp = 0.65 + 0.35 * Math.sin(z.animClock * 6);
        return { x: z.x, y: z.y, angle: z.angle, animClock: z.animClock, wp, freezeTimer: z.freezeTimer };
      }, info.id);
      if (!st) { console.log('zombie gone'); break; }
      if (st.wp > 0.92) { shot = st; break; }
    }
    console.log('shot state:', JSON.stringify(shot));
    if (shot) {
      // Chup ngay, KHONG pause (pause co the mo dialog che man hinh).
      // Zombie chi dich chuyen chut it trong luc chup.
      const buf = await page.screenshot({ path: path.join(OUT, 'shellback-ingame.png') });
      const scr = await page.evaluate((st) => {
        const g = window.game;
        const cam = g.camera || g.cam;
        return { camX: cam?.x, camY: cam?.y, zoom: cam?.zoom, sceneW: g.scene?.width, sceneH: g.scene?.height };
      }, shot);
      console.log('camera:', JSON.stringify(scr));
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
