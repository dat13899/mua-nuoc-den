// Debug 2: vi sao game tu PAUSED? Do state/hidden/view moi giay.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5272';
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
      document.addEventListener('visibilitychange', () => console.log('VISCHANGE', document.visibilityState, document.hidden));
      window.addEventListener('blur', () => console.log('BLUR'));
    });
    console.log('boot:', JSON.stringify(await page.evaluate(() => ({ hidden: document.hidden, vis: document.visibilityState, iw: window.innerWidth, ih: window.innerHeight }))));
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    for (let i = 0; i < 15; i++) {
      const s = await page.evaluate(() => {
        const g = window.game;
        const dlg = document.querySelector('#pauseMenu, dialog[open], .pause-menu');
        return { state: g.state, hidden: document.hidden, vis: document.visibilityState, vw: g.viewWidth, vh: g.viewHeight, portraitPaused: g.portraitPaused, pauseDlgOpen: !!document.querySelector('dialog[open]'), testOpen: g.testScreen.isOpen };
      });
      console.log('t+' + (i + 1) + 's', JSON.stringify(s));
      if (i === 0) {
        await page.evaluate(() => {
          const g = window.game; g.state = 'PLAYING';
          document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
        });
      }
      await sleep(1000);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
