// P15 phase 2c: chup truoc/sau 6 cay vong 28 (rambutan/jackfruit/pomelo/
// tamarind/longan + diendien) + oi/chum ruot (scale 1,5).
// Usage: node scripts/shot_mapredraw_phase2c.cjs <tag>
//   tag: 'before' | 'after'.
// Anh ra: ~/workspace/pilot-previews/mapredraw15/phase2c/<tag>-*.png
// Cat vung quanh vat tu sceneCanvas, phong 4x, smoothing OFF; nhan vat
// dung canh lam thuoc. Game PAUSED, dong ho dong bang, troi trong, 12:00.
// Dev server: vite --port 5247..5249 --host 127.0.0.1 (tu khoi dong).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TAG = process.argv[2] || 'before';
const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase2c');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_mapredraw_phase2c: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/plant_sprites.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('drawRambutan')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co drawRambutan) — bo qua`);
        break;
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
      g.weather.intensity = 0;
      g.weather.target = 0;
      g.weather.timer = 1e9;
      g.weather.flash = 0;
      try { g.narrator.reset(); } catch (e) {}
    });
    for (let i = 0; i < 50; i++) {
      await page.evaluate(() => {
        const d = document.querySelector('dialog[open]');
        if (d) {
          const btn = d.querySelector('.perk-option-btn');
          if (btn) btn.click();
        }
      });
      const gone = await page.evaluate(() => {
        const c = document.querySelector('#chapterCard');
        return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
      });
      if (gone) break;
      await sleep(500);
    }

    const freeze = async () => {
      await page.evaluate(() => {
        const g = window.game;
        g.dayCycle.dayLength = 1e9;
        g.weather.intensity = 0; g.weather.target = 0; g.weather.timer = 1e9; g.weather.flash = 0;
        try { g.weather.drops.length = 0; } catch (e) {}
        try { if (g.weather.splashes) g.weather.splashes.length = 0; } catch (e) {}
        try { g.narrator.reset(); } catch (e) {}
        try { g.particles.floatingTexts.length = 0; } catch (e) {}
      });
    };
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
      console.log('ensurePlaying TIMEOUT');
      return false;
    };
    const setTime = async (t) => {
      await page.evaluate((t) => {
        const g = window.game;
        g.dayCycle.time01 = t; g.dayCycle.update(0);
        g.dayCycle.dayLength = 1e9;
      }, t);
      await page.evaluate(() => { window.game.terrain.delta.rebuildWater(Infinity); });
      await ensurePlaying();
      await sleep(700);
    };
    const teleport = async (x, y) => {
      await ensurePlaying();
      await page.evaluate(({ x, y }) => {
        const g = window.game;
        g.player.x = x; g.player.y = y;
        if (g.camera && g.camera.snapTo) g.camera.snapTo(x, y);
        try { g.dog.x = x + 420; g.dog.y = y + 420; } catch (e) {}
      }, { x, y });
      await sleep(900);
    };
    const cropShot = async (name, wx0, wy0, ww, wh) => {
      await freeze();
      await page.evaluate(() => {
        const g = window.game;
        try { if (String(g.state) === 'PLAYING') g.openPauseMenu(); } catch (e) {}
        const st = document.createElement('style');
        st.textContent = '#pauseDialog{display:none !important}';
        document.head.appendChild(st);
      });
      await sleep(400);
      const dataUrl = await page.evaluate(({ wx0, wy0, ww, wh }) => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const camX = g.camera.x, camY = g.camera.y;
        let sx = Math.round(wx0 - (camX - 480));
        let sy = Math.round(wy0 - (camY - 270));
        sx = Math.max(0, Math.min(sc.width - 4, sx));
        sy = Math.max(0, Math.min(sc.height - 4, sy));
        const cw = Math.max(4, Math.min(ww, sc.width - sx));
        const ch = Math.max(4, Math.min(wh, sc.height - sy));
        const c = document.createElement('canvas');
        c.width = cw * 4; c.height = ch * 4;
        const ctx2 = c.getContext('2d');
        ctx2.imageSmoothingEnabled = false;
        ctx2.drawImage(sc, sx, sy, cw, ch, 0, 0, cw * 4, ch * 4);
        return { url: c.toDataURL('image/png'), sx, sy, cw, ch };
      }, { wx0, wy0, ww, wh });
      const buf = Buffer.from(dataUrl.url.split(',')[1], 'base64');
      const p = path.join(OUT, `${TAG}-${name}.png`);
      fs.writeFileSync(p, buf);
      console.log('SHOT', p, buf.length, 'bytes', `crop scene(${dataUrl.sx},${dataUrl.sy} ${dataUrl.cw}x${dataUrl.ch})`);
      await page.evaluate(() => {
        const pd = document.getElementById('pauseDialog');
        if (pd && pd.open) { const r = document.getElementById('resumeBtn'); if (r) r.click(); else pd.close('resume'); }
      });
      await sleep(300);
      await ensurePlaying();
    };

    // --- Cay: ep trong + co qua, lay vi tri. nightNumber=4 de me/oi/chum
    // ruot ready (plantedDay 0 < night) va dien dien no hoa (>=2).
    const trees = await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 4;
      const out = {};
      for (const id of ['jackfruit', 'rambutan', 'pomelo', 'tamarind', 'longan', 'guava', 'starGoose']) {
        let s = g.crops.get(id);
        if (!s) {
          g.crops.spawnOne(id, g.terrain.delta, []);
          s = g.crops.get(id);
        }
        if (!s) { out[id] = null; continue; }
        s.plantedDay = 0;
        s.fruits = 2;
        out[id] = { x: Math.round(s.x), y: Math.round(s.y) };
      }
      // dien dien dai: 5 bui, lay bui dau tien
      out.diendien = g.dienDien && g.dienDien.length
        ? { x: Math.round(g.dienDien[0].x), y: Math.round(g.dienDien[0].y), n: g.dienDien.length }
        : null;
      // Dat lai cay thanh 1 hang thoang ngoai lang (cach nhau >= 280) de
      // anh truoc/sau doc duoc tung cay, khong chong len nhau. Scan dinh
      // huong (Math.random da seed) nen vi tri giong nhau moi lan chay.
      const d = g.terrain.delta;
      const V = d.layout.village;
      const placed = [];
      for (const id of ['jackfruit', 'rambutan', 'pomelo', 'tamarind', 'longan', 'guava', 'starGoose']) {
        const s = g.crops.get(id);
        if (!s) continue;
        let spot = null;
        for (let r = 650; r <= 1500 && !spot; r += 60) {
          for (let a = 0; a < Math.PI * 2 && !spot; a += Math.PI / 12) {
            const x = Math.round(V.x + Math.cos(a) * r);
            const y = Math.round(V.y + Math.sin(a) * r * 0.8);
            if (d.elevationAt(x, y) < 0.55 || d.elevationAt(x + 120, y) < 0.55 || d.elevationAt(x, y + 60) < 0.55) continue;
            if (d.inHouse(x, y, 160) || d.onPath(x, y, 30)) continue;
            if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < 280)) continue;
            spot = { x, y };
          }
        }
        if (spot) { s.x = spot.x; s.y = spot.y; placed.push(spot); out[id] = spot; }
      }
      return out;
    });
    console.log('TREES', JSON.stringify(trees));

    // 0. U dat non (rambutan chua trong, plantedDay=-1) — kiem co u giu
    // dung co cu sau khi doi khung.
    await page.evaluate(() => {
      const s = window.game.crops.get('rambutan');
      if (s) s.plantedDay = -1;
    });
    {
      const t = trees.rambutan;
      await teleport(t.x + 130, t.y - 40);
      await setTime(0.25);
      await cropShot('tree-rambutan-mound', t.x - 60, t.y - 60, 230, 130);
    }
    await page.evaluate(() => {
      const s = window.game.crops.get('rambutan');
      if (s) { s.plantedDay = 0; s.fruits = 2; }
    });

    // 1-7. Cay truong thanh ngay 12:00, nguoi dung ben dong lam thuoc.
    const treeWorld = {
      jackfruit: [204, 264], rambutan: [204, 264], pomelo: [216, 276],
      tamarind: [210, 266], longan: [210, 266], guava: [108, 132], starGoose: [108, 132],
    };
    for (const id of ['jackfruit', 'rambutan', 'pomelo', 'tamarind', 'longan', 'guava', 'starGoose']) {
      const t = trees[id];
      if (!t) { console.log('SKIP tree', id); continue; }
      const [tw, th] = treeWorld[id];
      await teleport(t.x + 130, t.y - 40);
      await setTime(0.25);
      await cropShot(`tree-${id}`, t.x - tw / 2 - 16, t.y - th - 16, tw + 170, th + 80);
    }

    // 8. Dien dien can canh + anh xa thay bui dai tren map.
    if (trees.diendien) {
      const d = trees.diendien;
      await teleport(d.x + 130, d.y - 40);
      await setTime(0.25);
      await cropShot('diendien-close', d.x - 76, d.y - 136, 290, 200);
      await cropShot('diendien-wide', d.x - 350, d.y - 220, 700, 440);
    } else {
      console.log('SKIP diendien: khong co bui nao');
    }

    await browser.close();
    console.log('DONE', TAG);
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
