// Tham do trang thai game: state, dialog mo?, canvas co doi khong, aimAngle, meo?
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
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
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
    await page.goto('http://localhost:5260/', { waitUntil: 'load', timeout: 60000 });
    await sleep(3000);
    console.log(await page.evaluate(() => {
      const g = window.game;
      if (!g) return 'no game';
      g.startNewRun('VANGUARD', 'NORMAL');
      return 'started, state=' + g.state;
    }));
    await sleep(2000);
    const probe = () => page.evaluate(() => {
      const g = window.game;
      const vis = [];
      document.querySelectorAll('div,section').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.display !== 'none' && el.id && el.getBoundingClientRect().width > 200 && el.getBoundingClientRect().height > 100) {
          vis.push(el.id + ':' + el.className.toString().slice(0, 40));
        }
      });
      const sc = g.glCompositor.sceneCanvas;
      const c = document.createElement('canvas');
      c.width = 200; c.height = 200;
      c.getContext('2d').drawImage(sc, sc.width / 2 - 100, sc.height / 2 - 100, 200, 200, 0, 0, 200, 200);
      return {
        state: g.state, aim: g.player.aimAngle, px: Math.round(g.player.x), py: Math.round(g.player.y),
        time01: g.dayCycle.time01, paused: g.paused, dialogs: vis.slice(0, 12),
        hash: c.toDataURL('image/png').length + ':' + c.toDataURL('image/png').slice(100, 140),
        cat: typeof g.cat, hasCat: !!g.cat,
      };
    });
    for (let i = 0; i < 4; i++) {
      console.log('t+' + (i * 2) + 's:', JSON.stringify(await probe()));
      await sleep(2000);
    }
    // ep PLAYING + an overlay, roi do lai
    await page.evaluate(() => {
      const g = window.game;
      g.state = 'PLAYING';
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    await sleep(1000);
    console.log('after force:', JSON.stringify(await probe()));
    await sleep(2000);
    console.log('after force +2s:', JSON.stringify(await probe()));
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('PROBE FAIL:', e); process.exit(1); });
