// Chup man test (?test=1&spawn=...) voi ca 10 loai roster 3.
// Dung: node docs/art_tests/zombie-mech3/testscreen3.cjs (chay tu worktree)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'roster3');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5272';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('testscreen3: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
    const ids = 'zom_regrower,zom_mistling,zom_muddy,zom_trapper,zom_mud_tyrant,zom_river_witch,zom_drowned_croc,zom_giant,zom_wailing_maiden,zom_blackwater_king';
    await page.goto(`http://localhost:${PORT}/?test=1&spawn=${ids}`, { waitUntil: 'load', timeout: 60000 });
    await sleep(6000);
    const info = await page.evaluate(() => {
      const g = window.game;
      return g ? { testOpen: g.testScreen.isOpen, placed: g.testScreen.placed?.length ?? 0, types: (g.testScreen.placed ?? []).map((p) => p.item?.id ?? '?') } : null;
    });
    console.log('test screen:', JSON.stringify(info));
    const shot = path.join(OUT, 'roster3-testscreen.png');
    await page.screenshot({ path: shot });
    fs.copyFileSync(shot, path.join(PREV, 'roster3-testscreen.png'));
    console.log('shot:', shot);
    // Zoom 2x de xem chi tiet art tung loai.
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const zb = btns.find((b) => b.textContent.includes('Zoom'));
      if (zb) zb.click();
    });
    await sleep(1500);
    const shot2 = path.join(OUT, 'roster3-testscreen-2x.png');
    await page.screenshot({ path: shot2 });
    fs.copyFileSync(shot2, path.join(PREV, 'roster3-testscreen-2x.png'));
    console.log('shot2:', shot2);
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
