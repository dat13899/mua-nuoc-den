// Debug 3: theo doi state + dialog mo moi 300ms sau khi vao game + nhay sang dem.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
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
    page.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    // Resume dung cach: dong dialog tam dung bang returnValue 'resume'.
    await page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
    });
    await sleep(2000);
    // Nhay sang nua dem (nhu probe chinh).
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.time01 = 0.75; g.dayCycle.prevDayTime = 0.75;
    });
    let last = '';
    for (let i = 0; i < 33; i++) {
      const s = await page.evaluate(() => {
        const g = window.game;
        const open = [...document.querySelectorAll('dialog[open]')].map((d) => d.id || d.className || 'dialog');
        const vis = [...document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard')].filter((el) => el.style.display !== 'none' && el.offsetParent !== null).map((el) => el.id || el.className);
        return { state: g.state, night: g.nightNumber, t01: +g.dayCycle.time01.toFixed(2), dlg: open, vis };
      });
      const line = JSON.stringify(s);
      if (line !== last) { console.log('t+' + (i * 0.3).toFixed(1) + 's', line); last = line; }
      await sleep(300);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
