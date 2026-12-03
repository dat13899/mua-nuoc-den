// Chup lai rieng anh lang 844x390 (lan truoc page2 khong vao duoc game do
// nut deploy o ngoai man hinh nho — bam bang evaluate + thu lai).
// Dung: node scripts/shot_poi_redraw_844.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(ROOT, 'docs', 'art_tests', 'poi', 'matrix');
const OUT_PREVIEW = path.join(HOME, 'workspace', 'pilot-previews', 'redraw-chars', 'poi-matrix');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5266, 5267, 5268]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/poi_sprites.ts', { signal: AbortSignal.timeout(5000) });
        if ((await src.text()).includes('drawPropSheet')) return { proc, base };
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5266-5268).');
}

(async () => {
  let server, browser;
  try {
    server = await startServer();
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    page.on('pageerror', (e) => console.log('[page] PAGEERROR:', String(e).slice(0, 200)));
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    let playing = false;
    for (let i = 0; i < 5 && !playing; i++) {
      await page.evaluate(() => { document.querySelector('#deployBtn')?.click(); });
      await sleep(1500);
      for (let j = 0; j < 8; j++) {
        const open = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.id : null; });
        if (!open) break;
        await page.evaluate(() => {
          const d = document.querySelector('dialog[open]');
          (d?.querySelector('.perk-option-btn') || d?.querySelector('button'))?.click();
        });
        await sleep(700);
      }
      playing = await page.evaluate(() => window.game && window.game.state === 'PLAYING');
    }
    console.log('  PLAYING 844x390:', playing);
    if (!playing) { console.log('  FAIL vao game'); process.exitCode = 1; }
    else {
      for (let i = 0; i < 40; i++) {
        const gone = await page.evaluate(() => {
          const c = document.querySelector('#chapterCard');
          return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
        });
        if (gone) break;
        await sleep(500);
      }
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = 'none';
        for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = 'none';
        const tc = document.getElementById('textCanvas');
        if (tc) tc.style.display = 'none';
        const g = window.game;
        if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
        g.zombies = [];
        g.player.x = g.terrain.delta.village.x; g.player.y = g.terrain.delta.village.y;
        g.camera.snapTo(g.player.x, g.player.y);
      });
      await sleep(600);
      const out = path.join(OUT, '09-village-844x390.png');
      await page.screenshot({ path: out });
      fs.copyFileSync(out, path.join(OUT_PREVIEW, '09-village-844x390.png'));
      console.log('  shot 09-village-844x390 OK');
    }
  } catch (e) {
    console.error('LOI', e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
})();
