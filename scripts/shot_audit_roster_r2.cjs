// Scratch bu 2: chup BOSS (TYRANT) dong bang PAUSED, ngay + dem.
// Dung: node scripts/shot_audit_roster_r2.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'auditscene2x', 'roster');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch {}
}
if (!chromium) { console.error('r2: FAIL — khong tim thay playwright-core.'); process.exit(1); }
async function startServer() {
  for (const port of [5250, 5251, 5252]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/player.ts', { signal: AbortSignal.timeout(5000) });
        if ((await src.text()).includes('sheetFrameV11')) return { proc, base };
        break;
      } catch {}
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server.');
}
async function dismissDlg(page) {
  const open = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.id : null; });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}
async function ensurePlaying(page) {
  for (let i = 0; i < 12; i++) {
    if ((await page.evaluate(() => window.game && window.game.state)) === 'PLAYING') return true;
    if (await dismissDlg(page)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  return false;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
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
    for (let i = 0; i < 40; i++) {
      const gone = await page.evaluate(() => { const c = document.querySelector('#chapterCard'); return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none'; });
      if (gone) break;
      await sleep(500);
    }
    await sleep(800);
    console.log('PLAYING:', await ensurePlaying(page));
    const spot = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      const d = g.terrain.delta;
      for (let r = 500; r <= 1200; r += 50) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
          const x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r;
          const nearHouse = d.houses.some((h) => h.x < x + 500 && h.x + h.w > x - 200 && h.y < y + 200 && h.y + h.h > y - 260);
          if (!nearHouse && d.depthAt(x, y) === 0 && d.elevationAt(x, y) > 0.6 && d.depthAt(x + 300, y) === 0 && d.elevationAt(x + 300, y) > 0.6) return { x: Math.round(x), y: Math.round(y) };
        }
      }
      return { x: v.x + 700, y: v.y + 300 };
    });
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y; g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = g.player.x + 800; g.buffalo.y = g.player.y + 400; }
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
    }, spot);
    await sleep(900);
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = 'none';
      for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = 'none';
      const tc = document.getElementById('textCanvas');
      if (tc) tc.style.display = 'none';
    });
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; window.game.prevDayTime = 0.30; });
    await sleep(600);

    async function bossShot(tag) {
      const pos = await page.evaluate(() => {
        const g = window.game;
        g.zombies = [];
        if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
        const z = g.debugSpawnZombie('BOSS', 260);
        if (!z) return null;
        z.x = g.player.x + 190; z.y = g.player.y + 5;
        z.speed = 0; z.emergeTimer = 0;
        z.maxHealth = 99999; z.health = 99999;
        g.player.aimAngle = 0;
        g.player.health = g.player.maxHealth;
        g.state = 'PAUSED';
        return { x: Math.round(z.x), y: Math.round(z.y), folk: !!z.folk, type: z.type };
      });
      console.log('  boss spawn:', JSON.stringify(pos));
      if (!pos) return;
      await sleep(300);
      const clip = await page.evaluate((t) => {
        const g = window.game;
        const p = g.camera.worldToScreen(g.player.x, g.player.y);
        const z = g.camera.worldToScreen(t.x, t.y);
        const x0 = Math.min(p.x, z.x), x1 = Math.max(p.x, z.x);
        const y0 = Math.min(p.y, z.y);
        return { x: Math.max(0, Math.floor(x0 - 80)), y: Math.max(0, Math.floor(y0 - 230)), width: Math.min(1280, Math.ceil(x1 - x0 + 160)), height: Math.min(720, 300) };
      }, { x: pos.x, y: pos.y });
      await page.screenshot({ path: path.join(OUT, `zom-boss-${tag}-r2.png`), clip });
      console.log('  shot zom-boss-' + tag + '-r2', `(clip ${clip.width}x${clip.height})`);
      await page.evaluate(() => { window.game.state = 'PLAYING'; });
      await sleep(300);
    }
    await bossShot('day');
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y; g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      g.dayCycle.time01 = 0.65; g.prevDayTime = 0.65;
    }, spot);
    await sleep(1200);
    console.log('PLAYING sau hoang hon:', await ensurePlaying(page));
    await page.evaluate(() => {
      const g = window.game;
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
      g.player.health = g.player.maxHealth;
      g.dayCycle.time01 = 0.70; g.prevDayTime = 0.70;
    });
    await sleep(800);
    await bossShot('night');
  } catch (e) {
    console.error('r2: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  console.log('r2: OK');
})();
