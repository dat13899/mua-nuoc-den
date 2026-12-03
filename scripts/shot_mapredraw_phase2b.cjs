// P15 phase 2b: chup truoc/sau cong trinh lang + cay lon trong game (sceneCanvas, phong 4x).
// Usage: node scripts/shot_mapredraw_phase2b.cjs <tag>   tag: 'before' | 'after'
// Anh ra: ~/workspace/pilot-previews/mapredraw15/phase2b/<tag>-*.png
// Nguoi 52 dung ben dong moi vat lam thuoc. Game PAUSED, 12:00 (cafe 0.12), troi trong.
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
if (!chromium) { console.error('shot2b: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/village_props.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('drawWaterTemple')) return { proc, base };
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

    // Lay vi tri cac vat tu game state; ep trang thai de thay ro chi tiet.
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const out = {};
      const take = (k, o) => { if (o) out[k] = { x: Math.round(o.x), y: Math.round(o.y) }; };
      take('temple', g.temple); take('altar', g.altar); take('ongdia', g.ongDia);
      take('kiln', g.kiln); take('brickkiln', g.brickKiln); take('granary', g.granary);
      take('lotuspond', g.lotusPond); take('buffaloroof', g.buffaloRoof); take('sty', g.sty);
      take('hencoop', g.henCoop); take('coconut', g.coconutPalm); take('mangrove', g.mangrove);
      take('fishrack', g.fishRack); take('cafe', g.cafe); take('raft', g.raft);
      if (g.lotus && g.lotus.length) take('lotus', g.lotus[0]);
      if (g.rauMuong && g.rauMuong.length) take('raumuong', g.rauMuong[0]);
      if (g.liftNets && g.liftNets.length) take('vo', g.liftNets[0]);
      if (g.sluices && g.sluices.length) take('sluice', g.sluices[0]);
      if (g.wildlife && g.wildlife.hyacinths && g.wildlife.hyacinths.length) take('hyacinth', g.wildlife.hyacinths[0]);
      if (g.pen) take('pen', { x: g.pen.x + 100, y: g.pen.y + 130 });
      const boatPoi = d.pois.find((q) => q.kind === 'BOAT');
      if (boatPoi) take('sunken', boatPoi);
      // tre: lay tu crops (spawnOne o setup); spawn tay neu chua co
      let b = null;
      try {
        b = g.crops.get('bambooGrove');
        if (!b) { g.crops.spawnOne('bambooGrove', d, []); b = g.crops.get('bambooGrove'); }
      } catch (e) { /* bo qua */ }
      if (b) take('bamboo', b);
      // kho/cafe/be: setup dat ngau nhien co the truot — dat tay o cho kho gan lang neu chua co
      // (tranh cac vat da co + cac diem dat tay truoc do).
      const drySpot = () => {
        const V = d.layout.village;
        const used = Object.values(out);
        for (let r = 200; r < 800; r += 40) {
          for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
            const x = Math.round(V.x + Math.cos(a) * r);
            const y = Math.round(V.y + Math.sin(a) * r * 0.8);
            if (d.elevationAt(x, y) < 0.52 || d.elevationAt(x + 130, y + 70) < 0.52) continue;
            if (d.inHouse(x, y, 130) || d.onPath(x + 65, y + 35, 20)) continue;
            if (used.some((o) => Math.hypot(o.x - x, o.y - y) < 220)) continue;
            return { x, y };
          }
        }
        return null;
      };
      if (!out.granary) { const s = drySpot(); if (s) { g.granary = { x: s.x, y: s.y, rice: 20 }; out.granary = s; } }
      if (!out.cafe) { const s = drySpot(); if (s) { g.cafe = { x: s.x, y: s.y, day: -1 }; out.cafe = s; } }
      if (!out.raft) {
        const V = d.layout.village;
        for (let k = 0; k < 4000 && !out.raft; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 200 + Math.random() * 400;
          const rx = V.x + Math.cos(a) * r;
          const ry = V.y + Math.sin(a) * r * 0.8;
          const dep = d.depthAt(rx, ry);
          if (dep < 0.04 || dep > 0.12) continue;
          g.raft = { x: Math.round(rx), y: Math.round(ry), day: -1 };
          out.raft = { x: Math.round(rx), y: Math.round(ry) };
        }
      }
      // ep trang thai hien ro: lo co lua, chuong co heo beo, kho co bao, chuong ga co trung
      try { if (g.kiln) g.kiln.loaded = true; } catch (e) {}
      try { if (g.brickKiln) g.brickKiln.firing = true; } catch (e) {}
      try { if (g.sty) g.sty.fed = 3; } catch (e) {}
      try { if (g.henCoop) g.henCoop.eggs = 2; } catch (e) {}
      try { if (g.granary) g.granary.rice = 20; } catch (e) {}
      // mai trau + chuong vit: dat tay neu chua co, o cho dat kho gan lang
      if (!out.buffaloroof || !out.pen) {
        const V = d.layout.village;
        const used = Object.values(out);
        for (let r = 200; r < 700 && (!out.buffaloroof || !out.pen); r += 40) {
          for (let a = 0; a < Math.PI * 2 && (!out.buffaloroof || !out.pen); a += Math.PI / 8) {
            const x = Math.round(V.x + Math.cos(a) * r);
            const y = Math.round(V.y + Math.sin(a) * r * 0.8);
            if (d.elevationAt(x, y) < 0.52 || d.elevationAt(x + 200, y + 130) < 0.52) continue;
            if (d.inHouse(x, y, 130) || d.inHouse(x + 200, y + 130, 60)) continue;
            if (used.some((o) => Math.hypot(o.x - x, o.y - y) < 220)) continue;
            if (!out.buffaloroof && !g.buffaloRoof) { g.buffaloRoof = { x, y }; out.buffaloroof = { x, y }; continue; }
            if (!out.pen && !g.pen) { g.pen = { x, y, w: 200, h: 130, gateOpen: true, bash: 0 }; out.pen = { x: x + 100, y: y + 130 }; continue; }
          }
        }
      }
      return out;
    });
    console.log('SPOTS', JSON.stringify(spots));

    // [key, worldW, worldH, time01] — nguoi dung ben dong, crop bao ca nguoi.
    const shots = [
      ['temple', 32, 42, 0.25], ['altar', 52, 44, 0.25], ['ongdia', 29, 39, 0.25],
      ['kiln', 68, 60, 0.25], ['brickkiln', 76, 68, 0.25], ['granary', 68, 68, 0.25],
      ['lotuspond', 80, 52, 0.25], ['buffaloroof', 124, 104, 0.25], ['sty', 84, 52, 0.25],
      ['hencoop', 64, 64, 0.25], ['coconut', 68, 96, 0.25], ['mangrove', 72, 68, 0.25],
      ['fishrack', 68, 52, 0.25], ['cafe', 96, 86, 0.12], ['vo', 120, 80, 0.25],
      ['lotus', 96, 60, 0.25], ['raumuong', 80, 36, 0.25], ['hyacinth', 80, 48, 0.25],
      ['bamboo', 218, 283, 0.25], ['raft', 128, 52, 0.25], ['sluice', 56, 72, 0.25],
      ['sunken', 92, 24, 0.25], ['pen', 200, 156, 0.25],
    ];
    for (const [key, w, h, t] of shots) {
      const s = spots[key];
      if (!s) { console.log('SKIP', key, '(khong co vi tri)'); continue; }
      // tre cao 283: dung chech bac de ngon khong bi cat khoi man hinh
      const py = key === 'bamboo' ? s.y - 60 : s.y - 6;
      await teleport(s.x + w / 2 + 70, py);
      await setTime(t);
      await cropShot(key, s.x - w / 2 - 24, s.y - h - 24, w + 230, h + 90);
    }

    await browser.close();
    console.log('DONE', TAG);
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
