// Chup sprite ghe thuong nhan + bi do tren man test (?test=1&spawn=...).
// Dung: node scripts/probe_merchant_testscreen.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'merchant');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('probe testscreen: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5256, 5257, 5258]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (r.ok) return { proc, base };
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server.');
}

(async () => {
  const { proc, base } = await startServer();
  console.log(`server: ${base}`);
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    // Ghe thuong nhan + bi do (3 giai doan) tren man test, ban ngay.
    await page.goto(base + '?test=1&spawn=obj_ghe_thuong_nhan,farm_bi', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.screenshot({ path: path.join(OUT, 'merchant-0-testscreen-day.png') });
    console.log('  shot: merchant-0-testscreen-day.png');
    // Chuyen dem (phim N) de xem ghe + bi ban dem.
    await page.keyboard.press('KeyN');
    await sleep(1200);
    await page.screenshot({ path: path.join(OUT, 'merchant-0-testscreen-night.png') });
    console.log('  shot: merchant-0-testscreen-night.png');
  } finally {
    await browser.close().catch(() => {});
    proc.kill('SIGTERM');
  }
  console.log('PROBE TESTSCREEN: DONE');
  process.exit(0);
})().catch((e) => { console.error('probe testscreen: ERROR', e); process.exit(2); });
