// Bo sung ma tran 14.3: cac POI chi co o chuong sau (stele/bottle/skiff/
// big_cache/ruined_shrine/wreck) khong co trong run chuong 1 — chen tam
// vao delta.pois / wrecks gan lang roi chup (nhu man test dat vat).
// Dung: node scripts/shot_poi_redraw_missing.cjs
// Anh ra: docs/art_tests/poi/matrix/10-*.png (+ pilot-previews copy).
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
if (!chromium) { console.error('shot_poi_redraw_missing: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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

async function waitChapterGone(page) {
  for (let i = 0; i < 40; i++) {
    const gone = await page.evaluate(() => {
      const c = document.querySelector('#chapterCard');
      return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
    });
    if (gone) return true;
    await sleep(500);
  }
  return false;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(OUT_PREVIEW, { recursive: true });
  let server, browser;
  try {
    server = await startServer();
    console.log('server:', server.base);
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('[page] PAGEERROR:', String(e).slice(0, 200)));
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn');
    await sleep(1500);
    await waitChapterGone(page);
    await sleep(800);
    for (let i = 0; i < 10; i++) {
      const st = await page.evaluate(() => window.game ? window.game.state : null);
      if (st === 'PLAYING') break;
      const d = await page.evaluate(() => { const el = document.querySelector('dialog[open]'); return el ? el.id : null; });
      if (d) await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
      else await page.keyboard.press('Escape');
      await sleep(600);
    }
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = 'none';
      for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = 'none';
      const tc = document.getElementById('textCanvas');
      if (tc) tc.style.display = 'none';
    });
    // Chen POI chuong sau thanh 1 hang gan san lang
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const v = d.village;
      const bx = Math.round(v.x - 300), by = Math.round(v.y + 160);
      const wl = d.waterLine;
      const row = [
        { id: 'note_stele', kind: 'NOTE', x: bx, y: by, done: false, elev: wl + 0.1 },
        { id: 'note_bottle', kind: 'NOTE', x: bx + 110, y: by, done: false, elev: wl + 0.1 },
        { id: 'inj_skiff', kind: 'SKIFF', x: bx + 220, y: by, done: false, elev: wl + 0.1 },
        { id: 'inj_bigcache', kind: 'BIG_CACHE', x: bx + 330, y: by, done: false, elev: wl + 0.1 },
        { id: 'inj_ruined', kind: 'RUINED_SHRINE', x: bx + 440, y: by, done: false, elev: wl + 0.1 },
      ];
      for (const p of row) d.pois.push(p);
      g.wrecks.push({ x: bx + 550, y: by, seed: 1, looted: false, e: wl + 0.1 });
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
      g.player.x = bx + 275; g.player.y = by + 90;
      g.camera.snapTo(g.player.x, g.player.y);
      return { bx, by, row: row.map((p) => ({ id: p.id, x: p.x, y: p.y })), wreck: { x: bx + 550, y: by } };
    });
    console.log('  injected:', JSON.stringify(spots));
    await sleep(600);
    const shoot = async (name, clipAt) => {
      const full = path.join(OUT, `${name}.png`);
      await page.screenshot({ path: full });
      fs.copyFileSync(full, path.join(OUT_PREVIEW, `${name}.png`));
      if (clipAt) {
        const clip = await page.evaluate(({ x, y }) => {
          const s = window.game.camera.worldToScreen(x, y);
          return { x: Math.max(0, Math.floor(s.x - 210)), y: Math.max(0, Math.floor(s.y - 180)), width: 420, height: 320 };
        }, clipAt);
        const crop = path.join(OUT, `${name}-crop.png`);
        await page.screenshot({ path: crop, clip });
        fs.copyFileSync(crop, path.join(OUT_PREVIEW, `${name}-crop.png`));
      }
      console.log('  shot', name);
    };
    await shoot('10-missing-row', { x: spots.bx + 275, y: spots.by });
    for (const p of spots.row) await shoot('10-' + p.id.replace('note_', '').replace('inj_', ''), p);
    await shoot('10-wreck', spots.wreck);
    // Doi trang thai: ruong lon da vot + xac ghe da vot + mieu do da thap
    await page.evaluate(() => {
      const d = window.game.terrain.delta;
      const bc = d.pois.find((q) => q.id === 'inj_bigcache'); if (bc) bc.done = true;
      const rs = d.pois.find((q) => q.id === 'inj_ruined'); if (rs) rs.done = true;
      const w = window.game.wrecks[window.game.wrecks.length - 1]; if (w) w.looted = true;
    });
    await sleep(500);
    await shoot('10-bigcache-looted', { x: spots.bx + 330, y: spots.by });
    await shoot('10-ruined-lit', { x: spots.bx + 440, y: spots.by });
    await shoot('10-wreck-looted', spots.wreck);
    console.log('MISSING OK');
  } catch (e) {
    console.error('shot_poi_redraw_missing: LOI', e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
})();
