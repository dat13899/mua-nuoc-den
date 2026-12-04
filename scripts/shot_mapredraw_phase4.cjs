// P15 phase 4 — QA tong theo README 15.5 (chi chup + do, KHONG sua code game).
// Usage: node scripts/shot_mapredraw_phase4.cjs
// Anh + so do ra: ~/workspace/pilot-previews/mapredraw15/phase4/
//  - Norepeat: 6 diem xa nhau (lang, ruong, bun ven song, bai bun, rung, bo xa), crop 4x.
//  - Tide: cung diem bo, anh sang trua (time01 0.25) + ep delta.setTime(0.25/0.5/0.75)
//    LUC DA PAUSE (updateDeltaCycle dong bo lai trieu moi khung khi dang choi).
//  - Count: dem do tuong tac trong man 960x540 o lang (code) + anh doi chieu.
//  - Perf: g.render() x200 (3 lan). Memory: performance.memory + floorCache truoc/sau
//    sweep camera khap map (mo phong 5 phut choi). bakeCache: KHONG truy cap duoc
//    (module-private, khong export) — ghi N/A + ly do, do heap thay the.
//  - Win/vh: vh 216/270/324/405 (sceneCanvas) + 1080p/720p/4:3 (page.screenshot —
//    anh hien thi that sau upscale).
// Dev server: vite --port 5247..5249 --host 127.0.0.1 (tu khoi dong).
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
  return p;
};

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('phase4: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
        console.log(`  cong ${port} phuc vu code la — bo qua`);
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
    const bake = await page.evaluate(() => ({
      floorBakeMs: window.game.terrain.floorBakeMs,
      floorCacheMs: window.game.terrain.floorCacheMs,
      floorW: window.game.terrain.floorCache?.width ?? null,
      floorH: window.game.terrain.floorCache?.height ?? null,
      sceneW: window.game.glCompositor.sceneCanvas.width,
      sceneH: window.game.glCompositor.sceneCanvas.height,
    }));
    console.log('BAKE', JSON.stringify(bake));
    results.bake = bake;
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
    const sceneShot = async (name) => {
      await freeze();
      await pauseGame();
      const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
      savePng(name, dataUrl);
      await resumeGame();
    };
    // Crop 4x vung giua scene (240x135 -> 960x540), smoothing OFF.
    const crop4x = async (name) => {
      await freeze();
      await pauseGame();
      const dataUrl = await page.evaluate(() => {
        const sc = window.game.glCompositor.sceneCanvas;
        const cw = 240, ch = 135;
        const sx = Math.floor((sc.width - cw) / 2), sy = Math.floor((sc.height - ch) / 2);
        const c = document.createElement('canvas');
        c.width = cw * 4; c.height = ch * 4;
        const x = c.getContext('2d');
        x.imageSmoothingEnabled = false;
        x.drawImage(sc, sx, sy, cw, ch, 0, 0, cw * 4, ch * 4);
        return c.toDataURL('image/png');
      });
      savePng(name, dataUrl);
      await resumeGame();
    };

    // --- Tim diem chup ---
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const V = d.layout.village;
      const eAt = (x, y) => d.elevationAt(x, y);
      let mud = null, grass = null, bank = null, forest = null, far = null;
      for (let y = 300; y < 3400 && (!mud || !grass || !bank || !forest || !far); y += 60) {
        for (let x = 200; x < 4600 && (!mud || !grass || !bank || !forest || !far); x += 60) {
          const e = eAt(x, y);
          const dv = Math.hypot(x - V.x, y - V.y);
          if (!mud && e >= 0.16 && e <= 0.30 && dv > 600 && eAt(x + 90, y) < 0.11) mud = { x, y, e: +e.toFixed(2) };
          else if (!bank && e >= 0.34 && e <= 0.39 && dv > 400 && eAt(x + 60, y) < 0.30) bank = { x, y, e: +e.toFixed(2) };
          else if (!grass && e >= 0.52 && e <= 0.68 && dv > 700) grass = { x, y, e: +e.toFixed(2) };
          else if (!forest && e >= 0.60 && e <= 0.78 && dv > 1200) forest = { x, y, e: +e.toFixed(2) };
          else if (!far && e >= 0.30 && e <= 0.45 && dv > 1800 && (x > 3800 || y > 2900) && eAt(x + 90, y) < 0.20) far = { x, y, e: +e.toFixed(2) };
        }
      }
      return { village: { x: Math.round(V.x), y: Math.round(V.y) }, mud, grass, bank, forest, far, spawn: { x: Math.round(g.player.x), y: Math.round(g.player.y) } };
    });
    console.log('SPOTS', JSON.stringify(spots));
    results.spots = spots;

    // --- (2) NEN KHONG LAP: 6 diem, ngay 12:00, full + crop 4x ---
    await setTime(0.25);
    const norepeat = [
      ['village', spots.village], ['field', spots.grass], ['riverside', spots.mud],
      ['mudflat', spots.bank], ['forest', spots.forest], ['farshore', spots.far],
    ];
    for (const [name, s] of norepeat) {
      if (!s) { console.log('NOREPEAT skip', name, '(khong tim duoc diem)'); continue; }
      await teleport(s.x, s.y);
      await sceneShot(`norepeat-${name}-full.png`);
      await crop4x(`norepeat-${name}.png`);
    }

    // --- (4) MEP NUOC: cung diem bank, sang trua + ep trieu luc PAUSE ---
    if (spots.bank) {
      await teleport(spots.bank.x, spots.bank.y);
      await setTime(0.25); // anh sang trua
      for (const [tag, t01] of [['low', 0.25], ['mid', 0.5], ['high', 0.75]]) {
        await pauseGame();
        const tide = await page.evaluate((t01) => {
          const g = window.game;
          const d = g.terrain.delta;
          d.setTime(t01);
          d.rebuildWater(Infinity);
          return { tide: +d.tide.toFixed(3), stage: d.tideStage, waterLine: +d.waterLine.toFixed(3) };
        }, t01);
        await sleep(700);
        console.log('TIDE', tag, JSON.stringify(tide));
        results['tide_' + tag] = tide;
        const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
        savePng(`tide-${tag}.png`, dataUrl);
        await resumeGame();
      }
    }

    // --- (5) DAN SO VAT: dem do tuong tac trong man 960x540 o lang ---
    await teleport(spots.village.x, spots.village.y);
    await setTime(0.25);
    const count = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const cx = g.player.x, cy = g.player.y;
      const x0 = cx - 480, y0 = cy - 270, x1 = cx + 480, y1 = cy + 270;
      const inView = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      const out = { view: { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1) }, pois: [], traps: [], crops: [], villagers: [], other: {} };
      for (const p of (d.pois || [])) if (inView(p.x, p.y)) out.pois.push({ id: p.id, kind: p.kind, x: Math.round(p.x), y: Math.round(p.y) });
      // traps: thu nhieu truong co the
      const trapSrc = g.traps || g.terrain?.traps || d.traps || [];
      const tArr = Array.isArray(trapSrc) ? trapSrc : (trapSrc.list || trapSrc.items || []);
      for (const t of (tArr || [])) { const x = t.x ?? t.px, y = t.y ?? t.py; if (x !== undefined && inView(x, y)) out.traps.push({ kind: t.kind || t.type || '?', x: Math.round(x), y: Math.round(y) }); }
      out.other.trapSrcType = Array.isArray(trapSrc) ? 'array:' + trapSrc.length : typeof trapSrc;
      // crops: g.crops co the la CropManager
      try {
        const cm = g.crops;
        const plots = cm?.plots || cm?.list || cm?.spots || [];
        const arr = Array.isArray(plots) ? plots : [];
        for (const s of arr) { const x = s.x ?? s.px, y = s.y ?? s.py; if (x !== undefined && inView(x, y)) out.crops.push({ kind: s.kind || s.type || s.id || '?', x: Math.round(x), y: Math.round(y) }); }
        out.other.cropKeys = cm ? Object.keys(cm).slice(0, 20) : null;
      } catch (e) { out.other.cropErr = String(e).slice(0, 80); }
      // villagers / NPC co the tuong tac
      try {
        const vs = g.villagers || g.village?.villagers || [];
        const arr = Array.isArray(vs) ? vs : [];
        for (const v of arr) { const x = v.x ?? v.px, y = v.y ?? v.py; if (x !== undefined && inView(x, y)) out.villagers.push({ name: v.name || v.id || '?', x: Math.round(x), y: Math.round(y) }); }
        out.other.villagerSrc = Array.isArray(vs) ? 'array:' + vs.length : typeof vs;
      } catch (e) { out.other.villagerErr = String(e).slice(0, 80); }
      // khoang cach nho nhat giua cac do (pois+traps+crops)
      const pts = [...out.pois, ...out.traps, ...out.crops].map((o) => ({ x: o.x, y: o.y }));
      let minD = null, minPair = null;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const dd = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (minD === null || dd < minD) { minD = dd; minPair = [i, j]; }
      }
      out.minGap = minD === null ? null : +minD.toFixed(1);
      out.minPair = minPair;
      out.totalInteractives = out.pois.length + out.traps.length + out.crops.length;
      return out;
    });
    console.log('COUNT', JSON.stringify(count));
    results.count = count;
    await sceneShot('count-village.png');

    // --- (6) HIEU NANG: g.render() x200, 3 lan, luc dang choi (dong ho dong bang) ---
    const perf = await page.evaluate(async () => {
      const g = window.game;
      const trials = [];
      for (let k = 0; k < 3; k++) {
        const t0 = performance.now();
        for (let i = 0; i < 200; i++) g.render();
        trials.push(+((performance.now() - t0) / 200).toFixed(3));
        await new Promise((r) => setTimeout(r, 200));
      }
      return { trials, state: String(g.state) };
    });
    console.log('PERF', JSON.stringify(perf));
    results.perf = perf;

    // --- (7) BO NHO: truoc/sau sweep camera khap map ---
    const memNow = async (label) => {
      const m = await page.evaluate(() => {
        const g = window.game;
        const fc = g.terrain.floorCache;
        const pm = performance.memory ? {
          usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
          totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
          limitMB: +(performance.memory.jsHeapSizeLimit / 1048576).toFixed(0),
        } : null;
        return {
          perfMemory: pm,
          floorCanvas: fc ? { w: fc.width, h: fc.height, mb: +((fc.width * fc.height * 4) / 1048576).toFixed(1) } : null,
          domCanvases: document.querySelectorAll('canvas').length,
          floorBakeMs: g.terrain.floorBakeMs,
        };
      });
      console.log('MEM', label, JSON.stringify(m));
      return m;
    };
    results.memBefore = await memNow('before-sweep');
    // Sweep: di camera qua luoi toan map, game van chay (~40-60s).
    const grid = [];
    for (const gy of [500, 1400, 2300, 3200]) for (const gx of [600, 1800, 3000, 4200]) grid.push([gx, gy]);
    for (const [gx, gy] of grid) {
      await page.evaluate(({ gx, gy }) => {
        const g = window.game;
        g.player.x = gx; g.player.y = gy;
        if (g.camera && g.camera.snapTo) g.camera.snapTo(gx, gy);
      }, { gx, gy });
      await sleep(1500);
    }
    await page.evaluate(() => { // doi gio dem de bake them bien the dem
      const g = window.game;
      g.dayCycle.time01 = 0.70; g.dayCycle.update(0);
      g.terrain.delta.rebuildWater(Infinity);
    });
    await sleep(3000);
    results.memAfter = await memNow('after-sweep');

    // --- (8a) 4 MUC TAM NHIN: vh 216/270/324/405 ---
    await teleport(spots.village.x, spots.village.y);
    await setTime(0.25);
    for (const vh of [216, 270, 324, 405]) {
      const dims = await page.evaluate((vh) => {
        const g = window.game;
        g.meta.data.settings.viewHeight = vh;
        g.applySettings(g.meta.data.settings);
        return { sceneW: g.glCompositor.sceneCanvas.width, sceneH: g.glCompositor.sceneCanvas.height, baseVH: g.camera.baseVirtualHeight };
      }, vh);
      console.log('VH', vh, JSON.stringify(dims));
      results['vh_' + vh] = dims;
      await sleep(900);
      await sceneShot(`vh-${vh}.png`);
    }
    await page.evaluate(() => {
      const g = window.game;
      g.meta.data.settings.viewHeight = 270;
      g.applySettings(g.meta.data.settings);
    });
    await sleep(600);

    // --- (8b) 3 CO CUA SO: 1080p / 720p / 4:3 — page.screenshot (anh hien thi that) ---
    for (const [tag, w, h] of [['1080p', 1920, 1080], ['720p', 1280, 720], ['43', 1024, 768]]) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(1200);
      await page.evaluate(() => {
        const g = window.game;
        if (g.camera && g.camera.snapTo) g.camera.snapTo(g.player.x, g.player.y);
      });
      await sleep(700);
      await freeze();
      await pauseGame();
      const p = path.join(OUT, `win-${tag}.png`);
      await page.screenshot({ path: p });
      console.log('SHOT', `win-${tag}.png`, fs.statSync(p).size, 'bytes');
      await resumeGame();
    }
    await page.setViewportSize({ width: 960, height: 540 });
    await sleep(500);

    await browser.close();
    fs.writeFileSync(path.join(OUT, 'phase4-results.json'), JSON.stringify(results, null, 2));
    console.log('DONE phase4');
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
