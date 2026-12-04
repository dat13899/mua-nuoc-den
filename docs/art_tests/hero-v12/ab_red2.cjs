// A/B vet do: cho o canh vs cho STAY xa (doi dai + kiem hash canvas doi).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
async function main() {
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5260', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5260/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
    await page.goto('http://localhost:5260/', { waitUntil: 'load', timeout: 60000 });
    let ok = false;
    for (let i = 0; i < 12; i++) {
      try { ok = await page.evaluate(() => !!window.game); } catch {}
      if (ok) break;
      await sleep(5000);
    }
    if (!ok) { console.log('no game'); return; }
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
      console.log('  shot:', name);
    };
    const idleS = `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; p.shootAnimTimer = 0; p.meleeAnimT = 0; p.hurtFlashTimer = 0; p.wadeDepth = 0; }`;
    // baseline: doi canvas doi 2 lan lien tiep roi chup (dam bao khung moi)
    let h0 = await hash();
    await page.evaluate(eval(idleS));
    for (let i = 0; i < 15; i++) { await sleep(400); const h = await hash(); if (h !== h0) { h0 = h; break; } }
    await crop('ab2-v12-dog');
    // an cho + doi canvas doi that
    console.log('dog hide:', JSON.stringify(await page.evaluate(() => {
      const g = window.game;
      g.dog.state = 'STAY'; g.dog.stayX = -9999; g.dog.stayY = -9999; g.dog.x = -9999; g.dog.y = -9999;
      return { x: g.dog.x, y: g.dog.y, state: g.dog.state };
    })));
    await sleep(1000);
    console.log('dog after 1s:', JSON.stringify(await page.evaluate(() => ({ x: window.game.dog.x, y: window.game.dog.y, state: window.game.dog.state }))));
    await page.evaluate(eval(idleS));
    for (let i = 0; i < 15; i++) { await sleep(400); const h = await hash(); if (h !== h0) { h0 = h; break; } }
    await crop('ab2-v12-nodog');
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('AB2 FAIL:', e); process.exit(1); });
