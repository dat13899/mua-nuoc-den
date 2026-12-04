// P15 phase 4b — chup lai phan chua dat o phase4 (KHONG sua code game).
//  1. Norepeat: 6 diem cach nhau >=700 don vi (phase4: mud~bank, field~forest trung nhau).
//  2. Tide: ep trieu luc PAUSE + goi g.render() ep khung moi (phase4 anh bi stale
//     vi loop dung khi pause, sceneCanvas giu khung cu).
//  3. Count: dem dung truong (g.people/g.doors/delta.pois/g.traps/crops.states).
//  4. Perf cross-check: rAF frame time luc choi + render()x200 khi tat postfx.
// Usage: node scripts/shot_mapredraw_phase4b.cjs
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
if (!chromium) { console.error('phase4b: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
    const sceneShot = async (name) => {
      await freeze();
      await pauseGame();
      const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
      savePng(name, dataUrl);
      await resumeGame();
    };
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

    // --- Tim 6 diem cach nhau >=700 ---
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const V = d.layout.village;
      const eAt = (x, y) => d.elevationAt(x, y);
      const picked = [{ name: 'village', x: Math.round(V.x), y: Math.round(V.y) }];
      const farEnough = (x, y) => picked.every((p) => Math.hypot(x - p.x, y - p.y) >= 700);
      const want = [
        { name: 'mud', ok: (e, dv, x, y) => e >= 0.16 && e <= 0.30 && dv > 600 && eAt(x + 90, y) < 0.11 },
        { name: 'grass', ok: (e, dv) => e >= 0.52 && e <= 0.68 && dv > 700 },
        { name: 'bank', ok: (e, dv, x, y) => e >= 0.34 && e <= 0.39 && dv > 400 && eAt(x + 60, y) < 0.30 },
        { name: 'forest', ok: (e, dv) => e >= 0.60 && e <= 0.78 && dv > 900 },
        { name: 'far', ok: (e, dv, x, y) => e >= 0.30 && e <= 0.45 && dv > 1500 && (x > 3800 || y > 2900) && eAt(x + 90, y) < 0.20 },
      ];
      const found = {};
      for (const w of want) {
        outer:
        for (let y = 300; y < 3400; y += 60) {
          for (let x = 200; x < 4600; x += 60) {
            const e = eAt(x, y);
            const dv = Math.hypot(x - V.x, y - V.y);
            if (w.ok(e, dv, x, y) && farEnough(x, y)) { found[w.name] = { x, y, e: +e.toFixed(2) }; picked.push({ name: w.name, x, y }); break outer; }
          }
        }
      }
      const out = { village: picked[0], spawn: { x: Math.round(g.player.x), y: Math.round(g.player.y) } };
      for (const w of want) out[w.name] = found[w.name] || null;
      out.picked = picked;
      return out;
    });
    console.log('SPOTS2', JSON.stringify(spots));
    results.spots2 = spots;

    // --- (2) NOREPEAT lai ---
    await setTime(0.25);
    const nr = [
      ['village', spots.village], ['field', spots.grass], ['riverside', spots.mud],
      ['mudflat', spots.bank], ['forest', spots.forest], ['farshore', spots.far],
    ];
    for (const [name, s] of nr) {
      if (!s) { console.log('NOREPEAT skip', name); continue; }
      await teleport(s.x, s.y);
      await sceneShot(`norepeat-${name}-full.png`);
      await crop4x(`norepeat-${name}.png`);
    }

    // --- (4) TIDE lai: pause -> setTime+rebuild -> g.render() ep -> shot ---
    const bank = spots.bank;
    if (bank) {
      await teleport(bank.x, bank.y);
      await setTime(0.25);
      for (const [tag, t01] of [['low', 0.25], ['mid', 0.5], ['high', 0.75]]) {
        await pauseGame();
        const tide = await page.evaluate((t01) => {
          const g = window.game;
          const d = g.terrain.delta;
          d.setTime(t01);
          d.rebuildWater(Infinity);
          for (let i = 0; i < 3; i++) g.render(); // ep khung moi khi pause
          return { tide: +d.tide.toFixed(3), stage: d.tideStage, waterLine: +d.waterLine.toFixed(3), drawnLine: +(d.waterDrawnLine ?? -1).toFixed(3), state: String(g.state) };
        }, t01);
        await sleep(300);
        console.log('TIDE2', tag, JSON.stringify(tide));
        results['tide2_' + tag] = tide;
        const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
        savePng(`tide-${tag}.png`, dataUrl);
        await resumeGame();
      }
    }

    // --- (5) COUNT dung truong, o lang ---
    await teleport(spots.village.x, spots.village.y);
    await setTime(0.25);
    const count = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const cx = g.player.x, cy = g.player.y;
      const x0 = cx - 480, y0 = cy - 270, x1 = cx + 480, y1 = cy + 270;
      const inView = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      const out = { view: { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1) }, pois: [], doors: [], people: [], traps: [], crops: [], dog: null };
      for (const p of (d.pois || [])) if (inView(p.x, p.y)) out.pois.push({ id: p.id, kind: p.kind, x: Math.round(p.x), y: Math.round(p.y) });
      for (const dr of (g.doors || [])) if (inView(dr.x, dr.y)) out.doors.push({ x: Math.round(dr.x), y: Math.round(dr.y) });
      for (const v of (g.people || [])) if (inView(v.x, v.y)) out.people.push({ job: v.job, state: v.state, x: Math.round(v.x), y: Math.round(v.y) });
      const tArr = Array.isArray(g.traps) ? g.traps : [];
      for (const t of tArr) { const x = t.x, y = t.y; if (x !== undefined && inView(x, y)) out.traps.push({ kind: t.kind || t.type || '?', x: Math.round(x), y: Math.round(y) }); }
      try {
        const st = g.crops?.states;
        if (st && typeof st.values === 'function') {
          for (const s of st.values()) { const x = s.x ?? s.px, y = s.y ?? s.py; if (x !== undefined && inView(x, y)) out.crops.push({ id: s.id || s.cropId || '?', x: Math.round(x), y: Math.round(y) }); }
        }
        out.cropsTotal = st?.size ?? null;
      } catch (e) { out.cropsErr = String(e).slice(0, 100); }
      if (g.dog && inView(g.dog.x, g.dog.y)) out.dog = { x: Math.round(g.dog.x), y: Math.round(g.dog.y) };
      out.peopleTotal = (g.people || []).length;
      out.doorsTotal = (g.doors || []).length;
      out.poisTotal = (d.pois || []).length;
      const pts = [...out.pois, ...out.doors, ...out.crops].map((o) => ({ x: o.x, y: o.y }));
      let minD = null;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const dd = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (minD === null || dd < minD) minD = dd;
      }
      out.minGapObjects = minD === null ? null : +minD.toFixed(1);
      return out;
    });
    console.log('COUNT2', JSON.stringify(count));
    results.count2 = count;
    await sceneShot('count-village.png');

    // --- (6) PERF cross-check ---
    const perf2 = await page.evaluate(async () => {
      const g = window.game;
      // rAF that: khung thuc luc choi (update+render) trong ~4s
      const deltas = await new Promise((res) => {
        const ds = [];
        let last = 0, n = 0;
        const tick = (t) => {
          if (last) ds.push(t - last);
          last = t;
          if (++n < 240) requestAnimationFrame(tick);
          else res(ds);
        };
        requestAnimationFrame(tick);
      });
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const sorted = [...deltas].sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      // render() truc tiep x200, postfx BAT
      const t1 = performance.now();
      for (let i = 0; i < 200; i++) g.render();
      const on = (performance.now() - t1) / 200;
      // render() x200, postfx TAT (tach chi phi compositor)
      let off = null;
      try {
        const prev = g.glCompositor.enabled;
        g.glCompositor.setEnabled(false);
        const t2 = performance.now();
        for (let i = 0; i < 200; i++) g.render();
        off = (performance.now() - t2) / 200;
        g.glCompositor.setEnabled(prev);
        g.render();
      } catch (e) { off = 'ERR:' + String(e).slice(0, 100); }
      return { rafAvg: +avg.toFixed(2), rafMedian: +med.toFixed(2), rafN: deltas.length, renderOn: +on.toFixed(3), renderOff: typeof off === 'number' ? +off.toFixed(3) : off, state: String(g.state) };
    });
    console.log('PERF2', JSON.stringify(perf2));
    results.perf2 = perf2;

    await browser.close();
    fs.writeFileSync(path.join(OUT, 'phase4b-results.json'), JSON.stringify(results, null, 2));
    console.log('DONE phase4b');
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
