// P15 phase 4d — dem "dan so vat" bang depthQueue (tap vat that su duoc ve
// trong khung hinh hien tai, theo kind) + khoang cach nho nhat giua cac do
// tuong tac E. KHONG sua code game.
// Usage: node scripts/shot_mapredraw_phase4d.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase4');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('phase4d: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/delta_world.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('paintFloor')) return { proc, base };
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server.');
}

(async () => {
  const { proc, base } = await startServer();
  console.log('server:', base);
  try {
    const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.addInitScript(() => {
      let a = 20261201 >>> 0;
      Math.random = () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
    await page.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => window.game, null, { timeout: 60000 });
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun(g.selectedOperator);
      document.getElementById('startDialog')?.close();
    });
    await page.waitForTimeout(3000);
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.dayLength = 1e9;
      g.player.health = g.player.maxHealth;
      try { g.dog.petToday = true; } catch (e) {}
      g.weather.intensity = 0; g.weather.target = 0; g.weather.timer = 1e9; g.weather.flash = 0;
      try { g.narrator.reset(); } catch (e) {}
    });
    for (let i = 0; i < 50; i++) {
      await page.evaluate(() => {
        const d = document.querySelector('dialog[open]');
        if (d) { const btn = d.querySelector('.perk-option-btn'); if (btn) btn.click(); }
      });
      const gone = await page.evaluate(() => {
        const c = document.querySelector('#chapterCard');
        return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
      });
      if (gone) break;
      await sleep(500);
    }
    const ensurePlaying = async () => {
      for (let i = 0; i < 20; i++) {
        const st = await page.evaluate(() => {
          const g = window.game;
          const dlg = document.querySelector('dialog[open]');
          if (dlg) {
            const btn = dlg.querySelector('.perk-option-btn');
            if (btn) { btn.click(); return 'clicked-perk'; }
            if (dlg.id === 'pauseDialog') { const r = dlg.querySelector('#resumeBtn'); if (r) { r.click(); return 'clicked-resume'; } }
            return 'dialog-no-btn:' + dlg.id;
          }
          return String(g.state);
        });
        if (st === 'PLAYING') return true;
        await sleep(500);
      }
      return false;
    };
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.time01 = 0.25; g.dayCycle.update(0);
      g.dayCycle.dayLength = 1e9;
      g.terrain.delta.rebuildWater(Infinity);
      g.player.x = 1534; g.player.y = 1486;
      if (g.camera && g.camera.snapTo) g.camera.snapTo(1534, 1486);
    });
    await ensurePlaying();
    await sleep(1500);

    const res = await page.evaluate(() => {
      const g = window.game;
      g.render(); // dam bao depthQueue cua khung moi nhat
      const dq = g.depthQueue;
      const n = dq.count;
      const tally = {};
      const items = [];
      for (let i = 0; i < n; i++) {
        const it = dq.items[i];
        tally[it.kind] = (tally[it.kind] || 0) + 1;
        const r = it.ref || {};
        items.push({ kind: it.kind, x: Math.round(r.x ?? NaN), y: Math.round(r.y ?? NaN), id: r.id ?? r.kind ?? null });
      }
      // Do tuong tac E: POI(15), node tai nguyen(16), bay(17), do roi(22),
      // nguoi la(23), mo(25), cong(26), sap thuyen(27), ghe(24 co vendor),
      // NPC co ten o quang truong (50-55,60,61,95), ga/trung khong tinh.
      const E_KINDS = new Set([15, 16, 17, 22, 23, 24, 25, 26, 27, 50, 51, 52, 53, 54, 55, 60, 61, 95]);
      const eItems = items.filter((it) => E_KINDS.has(it.kind) && Number.isFinite(it.x));
      let minD = null, minPair = null;
      for (let i = 0; i < eItems.length; i++) for (let j = i + 1; j < eItems.length; j++) {
        const dd = Math.hypot(eItems[i].x - eItems[j].x, eItems[i].y - eItems[j].y);
        if (minD === null || dd < minD) { minD = dd; minPair = [eItems[i], eItems[j]]; }
      }
      // Khoang cach nho nhat giua TAT CA vat (tru player/zombie)
      const all = items.filter((it) => Number.isFinite(it.x) && it.kind !== 11 && it.kind !== 10);
      let minAll = null;
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const dd = Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y);
        if (minAll === null || dd < minAll) minAll = dd;
      }
      return {
        view: { cam: [Math.round(g.camera.x), Math.round(g.camera.y)], vw: g.camera.virtualWidth, vh: g.camera.virtualHeight },
        depthQueueCount: n,
        tally,
        eInteractives: eItems.length,
        eItems,
        minGapE: minD === null ? null : +minD.toFixed(1),
        minPairE: minPair,
        minGapAll: minAll === null ? null : +minAll.toFixed(1),
      };
    });
    console.log('DEPTHQ', JSON.stringify(res));
    fs.writeFileSync(path.join(OUT, 'phase4d-results.json'), JSON.stringify(res, null, 2));
    await browser.close();
    console.log('DONE phase4d');
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
