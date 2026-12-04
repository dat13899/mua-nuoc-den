// P15 phase 4e — kiem tra lai 4:3 (phase4 win-43.png toi/den, khong thay lang).
// Chup KHONG pause (game dang chay) ca page.screenshot (anh hien thi) lan
// sceneCanvas.toDataURL, o 1024x768 va 800x600; doi chieu voi 1280x720.
// Usage: node scripts/shot_mapredraw_phase4e.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase4');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('phase4e: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/delta_world.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('paintFloor')) return { proc, base };
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server.');
}

(async () => {
  const { proc, base } = await startServer();
  console.log('server:', base);
  try {
    const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.addInitScript(() => {
      let a = 20261201 >>> 0;
      Math.random = () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
    await page.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => window.game, null, { timeout: 60000 });
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun(g.selectedOperator);
      document.getElementById('startDialog')?.close();
    });
    await page.waitForTimeout(3000);
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.dayLength = 1e9;
      g.player.health = g.player.maxHealth;
      try { g.dog.petToday = true; } catch (e) {}
      g.weather.intensity = 0; g.weather.target = 0; g.weather.timer = 1e9; g.weather.flash = 0;
      try { g.narrator.reset(); } catch (e) {}
    });
    for (let i = 0; i < 50; i++) {
      await page.evaluate(() => {
        const d = document.querySelector('dialog[open]');
        if (d) { const btn = d.querySelector('.perk-option-btn'); if (btn) btn.click(); }
      });
      const gone = await page.evaluate(() => {
        const c = document.querySelector('#chapterCard');
        return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
      });
      if (gone) break;
      await sleep(500);
    }
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.time01 = 0.25; g.dayCycle.update(0);
      g.dayCycle.dayLength = 1e9;
      g.terrain.delta.rebuildWater(Infinity);
    });
    await sleep(1000);

    for (const [tag, w, h] of [['43-playing', 1024, 768], ['43small-playing', 800, 600], ['720p-playing', 1280, 720]]) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(1500);
      const info = await page.evaluate(() => {
        const g = window.game;
        if (g.camera && g.camera.snapTo) g.camera.snapTo(g.player.x, g.player.y);
        return {
          state: String(g.state),
          viewW: g.viewWidth, viewH: g.viewHeight,
          vw: g.camera.virtualWidth, vh: g.camera.virtualHeight,
          sceneW: g.glCompositor.sceneCanvas.width, sceneH: g.glCompositor.sceneCanvas.height,
          cam: [Math.round(g.camera.x), Math.round(g.camera.y)],
          player: [Math.round(g.player.x), Math.round(g.player.y)],
        };
      });
      await sleep(1500);
      console.log('WIN', tag, JSON.stringify(info));
      // page screenshot luc dang chay (khong pause)
      const p = path.join(OUT, `win-${tag}.png`);
      await page.screenshot({ path: p });
      console.log('SHOT', `win-${tag}.png`, fs.statSync(p).size, 'bytes');
      const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
      const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
      const sp = path.join(OUT, `win-${tag}-scene.png`);
      fs.writeFileSync(sp, buf);
      console.log('SHOT', `win-${tag}-scene.png`, buf.length, 'bytes');
    }
    await browser.close();
    console.log('DONE phase4e');
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
