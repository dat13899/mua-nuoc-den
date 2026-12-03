// P15 phase 3: chup truoc/sau bang mau — 3 vung (lang, ven song/bun, ruong/co)
// x 2 gio (12:00 time01 0.25, 21:00 time01 0.70) = 6 anh (+ bank-day phu).
// Usage: node scripts/shot_mapredraw_phase3.cjs <tag> [marker]
//   tag: 'before' | 'after' (ten file anh), marker: chuoi phai co trong
//   src/delta_world.ts duoc vite phuc vu (mac dinh 'paintFloor').
// Anh ra: ~/workspace/pilot-previews/mapredraw15/phase3/<tag>-*.png
// Lay dung thu game hien thi: g.glCompositor.sceneCanvas.toDataURL(),
// game PAUSED (openPauseMenu + an dialog), dong ho dong bang (dayLength=1e9),
// thoi tiet trong, HUD la DOM nen khong lot vao sceneCanvas.
// Dev server: vite --port 5247..5249 --host 127.0.0.1 (tu khoi dong).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TAG = process.argv[2] || 'before';
const MARKER = process.argv[3] || 'paintFloor';
const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase3');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_mapredraw_phase3: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
        if (txt.includes(MARKER)) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co marker ${MARKER}) — bo qua`);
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
    page.on('console', (m) => { const t = m.text(); if (t.includes('[floor]')) console.log('CONSOLE:', t); });
    // Seed Math.random truoc khi load -> map giong het nhau giua cac lan chay.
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
      sceneW: window.game.glCompositor.sceneCanvas.width,
      sceneH: window.game.glCompositor.sceneCanvas.height,
    }));
    console.log('BAKE', JSON.stringify(bake));
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun(g.selectedOperator);
      document.getElementById('startDialog')?.close();
    });
    await page.waitForTimeout(3000);
    // Dong ho dong bang + thoi tiet trong + tat narrator (giong p9_shots).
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
    // Cho man chao tan (15-20s) + dong dialog draft neu co (bam lua chon dau).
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
    // Tim diem chup: lang (spawn), bun ven song, co/ruong, bo phu sa (chuoi mep nuoc).
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const V = d.layout.village;
      const eAt = (x, y) => d.elevationAt(x, y);
      let mud = null, grass = null, bank = null;
      for (let y = 300; y < 3400 && (!mud || !grass || !bank); y += 60) {
        for (let x = 200; x < 4600 && (!mud || !grass || !bank); x += 60) {
          const e = eAt(x, y);
          const dv = Math.hypot(x - V.x, y - V.y);
          if (!mud && e >= 0.16 && e <= 0.30 && dv > 600 && eAt(x + 90, y) < 0.11) mud = { x, y, e: +e.toFixed(2) };
          else if (!bank && e >= 0.34 && e <= 0.39 && dv > 400 && eAt(x + 60, y) < 0.30) bank = { x, y, e: +e.toFixed(2) };
          else if (!grass && e >= 0.52 && e <= 0.68 && dv > 700) grass = { x, y, e: +e.toFixed(2) };
        }
      }
      return { village: { x: Math.round(V.x), y: Math.round(V.y) }, mud, grass, bank, spawn: { x: Math.round(g.player.x), y: Math.round(g.player.y) } };
    });
    console.log('SPOTS', JSON.stringify(spots));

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
      // Sau khi nhay gio qua hoang hon, game tu pause + mo #perkDialog
      // (phuoc dau dem, draft sung) — phai bam chon xong moi choi tiep.
      // Lap xu ly chuoi dialog cho toi khi state PLAYING va het dialog mo.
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
    const shot = async (name) => {
      await freeze();
      // Pause that: khung tinh, an dialog tam dung (chi lay sceneCanvas nen DOM khong lot vao anh).
      await page.evaluate(() => {
        const g = window.game;
        try { if (String(g.state) === 'PLAYING') g.openPauseMenu(); } catch (e) {}
        const st = document.createElement('style');
        st.textContent = '#pauseDialog{display:none !important}';
        document.head.appendChild(st);
      });
      await sleep(400);
      const dataUrl = await page.evaluate(() => window.game.glCompositor.sceneCanvas.toDataURL('image/png'));
      const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
      const p = path.join(OUT, `${TAG}-${name}.png`);
      fs.writeFileSync(p, buf);
      console.log('SHOT', p, buf.length, 'bytes');
      // Tiep tuc choi cho anh sau (bam nut TIEP TUC that).
      await page.evaluate(() => {
        const pd = document.getElementById('pauseDialog');
        if (pd && pd.open) { const r = document.getElementById('resumeBtn'); if (r) r.click(); else pd.close('resume'); }
      });
      await sleep(300);
      await ensurePlaying();
    };

    // 1. Lang ngay 12:00 (time01 0.25), player o spawn (gan lang).
    await teleport(spots.spawn.x, spots.spawn.y);
    await setTime(0.25);
    await shot('village-day');
    // 2. Lang dem 21:00 (time01 0.70).
    await setTime(0.70);
    await shot('village-night');
    // 3. Ven song / bun: ngay + dem.
    if (spots.mud) {
      await teleport(spots.mud.x, spots.mud.y);
      await setTime(0.25);
      await shot('mud-day');
      await setTime(0.70);
      await shot('mud-night');
    }
    // 4. Ruong / co: ngay + dem.
    if (spots.grass) {
      await teleport(spots.grass.x, spots.grass.y);
      await setTime(0.25);
      await shot('grass-day');
      await setTime(0.70);
      await shot('grass-night');
    }
    // 5. Bo phu sa — chuoi 5 bac mep nuoc (ngay).
    if (spots.bank) { await teleport(spots.bank.x, spots.bank.y); await setTime(0.25); await shot('bank-day'); }

    await browser.close();
    console.log('DONE', TAG);
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
