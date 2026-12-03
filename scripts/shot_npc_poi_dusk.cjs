// Scratch focus: kiem tra che do dat tu thoat khi chieu toi (time01 >= 0.52).
// Dung: node scripts/shot_npc_poi_dusk.cjs — anh ra pilot-previews/npc-poi-p2-dusk-*.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5240, 5241, 5242]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(base, { signal: AbortSignal.timeout(2000) }); if (r.ok) return { proc, base }; } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server.');
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn');
    await sleep(1500);
    for (let i = 0; i < 40; i++) {
      const gone = await page.evaluate(() => { const c = document.querySelector('#chapterCard'); return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none'; });
      if (gone) break;
      await sleep(500);
    }
    await sleep(800);
    await page.keyboard.press('KeyI');
    await sleep(700);
    await page.evaluate(() => { const b = document.querySelector('.folk-place-btn:not(:disabled)'); if (b) b.click(); });
    await sleep(600);
    await page.mouse.move(480, 280, { steps: 5 });
    await sleep(400);
    await page.screenshot({ path: path.join(OUT, 'npc-poi-p2-dusk-grid.png') });
    console.log('shot dusk-grid (che do dat dang bat, ban ngay)');
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /NGHỈ TỚI CHIỀU/.test(x.textContent || ''));
      if (b) b.click();
    });
    await sleep(30000);
    // Loi khan dau hom co the dang mo: bam chon la dau tien (3 la ngau nhien
    // moi run) roi doi dem chay.
    await page.evaluate(() => {
      const b = document.querySelector('.perk-option-btn');
      if (b) b.click();
    });
    await sleep(6000);
    await page.screenshot({ path: path.join(OUT, 'npc-poi-p2-dusk-after.png') });
    console.log('shot dusk-after (da qua loi khan, dem 1 dang chay — luoi phai bien mat)');
  } catch (e) {
    console.error('FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  console.log('shot_npc_poi_dusk: OK');
})();
