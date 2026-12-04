// A/B vet do hong trai hero: an cho (STAY xa) + doi sheet v11/v12 trong cung phien.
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
  const proc = spawn('python3', ['-m', 'http.server', '5260', '--directory', path.join(ROOT, 'dist'), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5260/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto('http://localhost:5260/', { waitUntil: 'load', timeout: 60000 });
    await sleep(3000);
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      g.state = 'PLAYING';
      for (const sel of ['#chapterCard', '.dialog', '#dialogBox', '#introCard']) {
        document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; });
      }
    });
    await sleep(16000);
    await page.evaluate(() => { window.game.state = 'PLAYING'; });
    const info = await page.evaluate(() => {
      const g = window.game;
      return { state: g.state, px: g.player.x, py: g.player.y, dogX: g.dog.x, dogY: g.dog.y, dogState: g.dog.state,
        sheet: g.assets.pixelOperatorSheets['VANGUARD'].img.src.split('/').pop() };
    });
    console.log('info:', JSON.stringify(info));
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
    // 1. v12 + cho o canh (baseline)
    await page.evaluate(eval(idleS)); await sleep(300); await crop('ab-v12-dog');
    // 2. an cho: STAY xa + doc lai
    const dogInfo = await page.evaluate(() => {
      const g = window.game;
      g.dog.state = 'STAY'; g.dog.stayX = -9999; g.dog.stayY = -9999; g.dog.x = -9999; g.dog.y = -9999;
      return { x: g.dog.x, y: g.dog.y, state: g.dog.state };
    });
    console.log('dog after hide:', JSON.stringify(dogInfo));
    await page.evaluate(eval(idleS)); await sleep(300); await crop('ab-v12-nodog');
    // 3. doi sang v11 (cho van an)
    await page.evaluate(() => {
      const g = window.game;
      g.assets.pixelOperatorSheets['VANGUARD'] = g.assets.pixelHeroV11;
      g.assets.finishHeroV11Sheet();
    });
    await page.evaluate(eval(idleS)); await sleep(300); await crop('ab-v11-nodog');
    const sheet2 = await page.evaluate(() => window.game.assets.pixelOperatorSheets['VANGUARD'].img.src.split('/').pop());
    console.log('sheet now:', sheet2);
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('AB FAIL:', e); process.exit(1); });
