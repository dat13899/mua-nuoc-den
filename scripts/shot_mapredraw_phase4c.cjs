// P15 phase 4c — sua tide-high (phase4b: rebuild dang chay do target cu nen
// drawnLine ket o 0.12) + chan doan count (camera vs player, crowd).
//  - Tide: lap setTime+rebuildWater(Infinity) toi khi waterDrawnLine==waterLine
//    (toi da 4 lan), moi lan render() ep khung.
//  - Diagnostic: camera.x/y vs player, people/doors/houses trong view camera,
//    toa do man hinh cua people, nguon ve dam dong (crowd) neu co.
// Usage: node scripts/shot_mapredraw_phase4c.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase4');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const savePng = (name, dataUrl) => {
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const p = path.join(OUT, name);
  fs.writeFileSync(p, buf);
  console.log('SHOT', name, buf.length, 'bytes');
};

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('phase4c: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
  const results = {};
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
    const freeze = async () => page.evaluate(() => {
      const g = window.game;
      g.dayCycle.dayLength = 1e9;
      g.weather.intensity = 0; g.weather.target = 0; g.weather.timer = 1e9; g.weather.flash = 0;
      try { g.weather.drops.length = 0; } catch (e) {}
      try { if (g.weather.splashes) g.weather.splashes.length = 0; } catch (e) {}
      try { g.narrator.reset(); } catch (e) {}
      try { g.particles.floatingTexts.length = 0; } catch (e) {}
    });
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
      }, { x, y });
      await sleep(900);
    };
    const pauseGame = async () => {
      await page.evaluate(() => {
        const g = window.game;
        try { if (String(g.state) === 'PLAYING') g.openPauseMenu(); } catch (e) {}
        if (!document.getElementById('phase4-hide-pause')) {
          const st = document.createElement('style');
          st.id = 'phase4-hide-pause';
          st.textContent = '#pauseDialog{display:none !important}';
          document.head.appendChild(st);
        }
      });
      await sleep(400);
    };
    const resumeGame = async () => {
      await page.evaluate(() => {
        const pd = document.getElementById('pauseDialog');
        if (pd && pd.open) { const r = document.getElementById('resumeBtn'); if (r) r.click(); else pd.close('resume'); }
      });
      await sleep(300);
      await ensurePlaying();
    };

    // --- TIDE lai (robust): lap toi khi drawnLine == waterLine ---
    const bank = { x: 2660, y: 1320 };
    await teleport(bank.x, bank.y);
    await setTime(0.25);
    for (const [tag, t01] of [['low', 0.25], ['mid', 0.5], ['high', 0.75]]) {
      await pauseGame();
      const tide = await page.evaluate((t01) => {
        const g = window.game;
        const d = g.terrain.delta;
        let tries = 0, drawn = -1;
        for (tries = 1; tries <= 4; tries++) {
          d.setTime(t01);
          d.rebuildWater(Infinity);
          drawn = +(d.waterDrawnLine ?? -1).toFixed(3);
          if (Math.abs(drawn - d.waterLine) < 0.001) break;
        }
        for (let i = 0; i < 3; i++) g.render();
        return { tide: +d.tide.toFixed(3), stage: d.tideStage, waterLine: +d.waterLine.toFixed(3), drawnLine: drawn, tries, state: String(g.state) };
      }, t01);
      await sleep(300);
      console.log('TIDE3', tag, JSON.stringify(tide));
      results['tide3_' + tag] = tide;
      const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
      savePng(`tide-${tag}.png`, dataUrl);
      await resumeGame();
    }

    // --- DIAGNOSTIC COUNT: camera vs player, ai dang trong anh lang ---
    await teleport(1534, 1486);
    await setTime(0.25);
    const diag = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const cam = g.camera;
      const vw = cam.virtualWidth, vh = cam.virtualHeight;
      const x0 = cam.x - vw / 2, y0 = cam.y - vh / 2, x1 = cam.x + vw / 2, y1 = cam.y + vh / 2;
      const inView = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      const scr = (x, y) => {
        try { const s = cam.worldToScreen(x, y); return { x: Math.round(s.x), y: Math.round(s.y) }; }
        catch (e) { return null; }
      };
      const out = {
        player: { x: Math.round(g.player.x), y: Math.round(g.player.y) },
        camera: { x: Math.round(cam.x), y: Math.round(cam.y), vw, vh, view: [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)] },
        scene: { w: g.glCompositor.sceneCanvas.width, h: g.glCompositor.sceneCanvas.height },
        peopleInView: (g.people || []).filter((v) => inView(v.x, v.y)).map((v) => ({ job: v.job, state: v.state, x: Math.round(v.x), y: Math.round(v.y), scr: scr(v.x, v.y) })),
        peopleTotal: (g.people || []).length,
        doorsInView: (g.doors || []).filter((dr) => inView(dr.x, dr.y)).length,
        doorsTotal: (g.doors || []).length,
        housesInView: (d.houses || []).filter((h) => inView(h.x + h.w / 2, h.y + h.h / 2)).map((h) => ({ x: Math.round(h.x), y: Math.round(h.y), w: h.w, h: h.h })),
        housesTotal: (d.houses || []).length,
        poisInView: (d.pois || []).filter((p) => inView(p.x, p.y)).map((p) => ({ id: p.id, kind: p.kind })),
        playerScreen: scr(g.player.x, g.player.y),
        // cac tap dem khac co the ve trong anh: cho Muc, ga/vit, trau... (thu ten truong)
        dog: g.dog ? { x: Math.round(g.dog.x), y: Math.round(g.dog.y), scr: scr(g.dog.x, g.dog.y) } : null,
        gameKeys: Object.keys(g).filter((k) => /chick|duck|pig|buffalo|crowd|critter|animal/i.test(k)),
      };
      return out;
    });
    console.log('DIAG', JSON.stringify(diag));
    results.diag = diag;
    await freeze();
    await pauseGame();
    const dv = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
    savePng('count-village.png', dv);
    await resumeGame();

    await browser.close();
    fs.writeFileSync(path.join(OUT, 'phase4c-results.json'), JSON.stringify(results, null, 2));
    console.log('DONE phase4c');
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
