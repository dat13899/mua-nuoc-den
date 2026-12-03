// P15 phase 2b: chup truoc/sau ghe/thu qua harness (bake truc tiep, ke nguoi 52).
// Usage: node scripts/shot_mapredraw_phase2b_harness.cjs <tag>   tag: 'before' | 'after'
// Anh ra: ~/workspace/pilot-previews/mapredraw15/phase2b/<tag>-boat-<key>.png (phong 4x)
// Can shot2b-harness.html o goc repo (file TAM, xoa truoc khi commit).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TAG = process.argv[2] || 'before';
const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase2b');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot2b harness: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base + 'shot2b-harness.html', { signal: AbortSignal.timeout(2000) });
        if (r.ok) return { proc, base };
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5247-5249).');
}

(async () => {
  const { proc, base } = await startServer();
  console.log('server:', base);
  try {
    const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 500)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR:', m.text().slice(0, 300)); });
    await page.goto(base + 'shot2b-harness.html', { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => window.__done, null, { timeout: 60000 });
    const done = await page.evaluate(() => window.__done);
    console.log('ITEMS', JSON.stringify(done));
    for (const key of done) {
      const el = page.locator('#shot-' + key);
      const p = path.join(OUT, `${TAG}-boat-${key}.png`);
      await el.screenshot({ path: p });
      console.log('SHOT', p);
    }
    await browser.close();
    console.log('DONE', TAG);
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
