// P15 phase 2a: chup truoc/sau nha san (Village.renderHouse, nha NHA_DAN
// nguoi choi xay) + cay an trai (mango/papaya/durian/starapple).
// Usage: node scripts/shot_mapredraw_phase2a.cjs <tag>
//   tag: 'before' | 'after'.
// Anh ra: ~/workspace/pilot-previews/mapredraw15/phase2a/<tag>-*.png
// Cat vung quanh vat tu sceneCanvas, phong 4x, smoothing OFF; nhan vat 52
// don vi dung canh lam thuoc. Game PAUSED, dong ho dong bang, troi trong.
// Dev server: vite --port 5247..5249 --host 127.0.0.1 (tu khoi dong).
// Chu y: nha lang (delta) ve bang drawStiltHouse (da 1:1) — o day chi chup
// nha NHA_DAN (renderHouse) vi do moi la pham vi Pha 2a.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TAG = process.argv[2] || 'before';
const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'mapredraw15', 'phase2a');
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_mapredraw_phase2a: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/village.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('renderHouse')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co renderHouse) — bo qua`);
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
    // Cat vung world (wx0, wy0, ww, wh) tu sceneCanvas, phong 4x, luu PNG.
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
        // scene 960x540, 1 px = 1 don vi, camera o giua.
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

    // --- Cay an trai: ep chin + co qua, lay vi tri. (Lam TRUOC khi chon
    // vi tri nha: cay spawn xong moi kiem mai thoang duoc — vu sua moc sat
    // nha se che mai neu chon nha truoc.)
    // id that: xoai la 'mangoTree' (khong phai 'mango'); neu chua spawn thi spawn tay.
    const trees = await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 4; // de xoai ready (plantedDay 0 + night > 1)
      const out = {};
      for (const [id, key] of [['durian', 'durian'], ['mangoTree', 'mango'], ['papaya', 'papaya'], ['starApple', 'starApple']]) {
        let s = g.crops.get(id);
        if (!s) {
          g.crops.spawnOne(id, g.terrain.delta, []);
          s = g.crops.get(id);
        }
        if (!s) { out[key] = null; continue; }
        s.plantedDay = 0;
        s.fruits = 2;
        out[key] = { x: Math.round(s.x), y: Math.round(s.y) };
      }
      return out;
    });
    console.log('TREES', JSON.stringify(trees));

    // --- Nha NHA_DAN: dung 1 can ben canh lang (dat kho, trong).
    // Thu thap toi 4 vi tri ung vien; chon cai co mai thoang (khong bi tan
    // cay che) bang cach dem pixel thatch/xanh tren dai mai (xem roofClear).
    const house = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const V = d.layout.village;
      const cands = [];
      // tim cho dat kho gan lang, cach nha lang >= 120.
      for (let r = 160; r < 700 && cands.length < 4; r += 40) {
        for (let a = 0; a < Math.PI * 2 && cands.length < 4; a += Math.PI / 8) {
          const x = Math.round(V.x + Math.cos(a) * r);
          const y = Math.round(V.y + Math.sin(a) * r * 0.8);
          if (d.elevationAt(x, y) < 0.52 || d.elevationAt(x + 100, y) < 0.52 || d.elevationAt(x, y + 64) < 0.52) continue;
          if (d.inHouse(x, y, 130) || d.inHouse(x + 100, y + 64, 60)) continue;
          if (d.onPath(x + 50, y + 32, 20)) continue;
          if (cands.some((c) => Math.hypot(c.x - x, c.y - y) < 200)) continue;
          cands.push({ x, y });
        }
      }
      if (!cands.length) return null;
      const bar = g.terrain.addBarricade(cands[0].x, cands[0].y, 100, 64, 240);
      bar.house = true;
      window.__houseBar = bar;
      window.__houseCands = cands;
      return { x: cands[0].x, y: cands[0].y, w: 100, h: 64, cands };
    });
    console.log('HOUSE', JSON.stringify(house));
    if (!house) throw new Error('khong dat duoc nha NHA_DAN');

    // Ti le pixel thatch (nau) tren dai mai: > 0.4 la mai thoang, thap hon
    // la bi tan cay xanh che. Ve dai mai sang canvas 2D tam roi dem pixel
    // (khong getImageData truc tiep tren WebGL canvas).
    const roofClear = async (hx, hy, hw) => {
      await ensurePlaying();
      await sleep(400);
      return page.evaluate(({ hx, hy, hw }) => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const sx = Math.round(hx - (g.camera.x - 480));
        const sy = Math.round(hy - (g.camera.y - 270));
        const x0 = Math.max(0, sx), x1 = Math.min(sc.width, sx + hw);
        const y0 = Math.max(0, sy - 120), y1 = Math.min(sc.height, sy - 86);
        if (x1 - x0 < 20 || y1 - y0 < 10) return 0;
        const c = document.createElement('canvas');
        c.width = x1 - x0; c.height = y1 - y0;
        const c2 = c.getContext('2d');
        c2.drawImage(sc, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
        const img = c2.getImageData(0, 0, c.width, c.height).data;
        let thatch = 0, green = 0;
        for (let i = 0; i < img.length; i += 4) {
          const r = img[i], gg = img[i + 1];
          if (r > gg + 12 && r > 70) thatch++;
          else if (gg > r + 12 && gg > 60) green++;
        }
        const tot = thatch + green;
        return tot === 0 ? 0 : thatch / tot;
      }, { hx, hy, hw });
    };
    // Chon vi tri co mai thoang nhat (giu nguyen barricade, chi doi x/y).
    let bestHouse = { x: house.x, y: house.y, w: 100, h: 64 };
    let bestRatio = -1;
    for (const c of house.cands) {
      await page.evaluate((c) => {
        const bar = window.__houseBar;
        bar.x = c.x; bar.y = c.y;
      }, c);
      await teleport(c.x + 148, c.y + 58);
      await setTime(0.25);
      const ratio = await roofClear(c.x, c.y, 100);
      console.log('ROOF', JSON.stringify(c), 'thatchRatio', ratio.toFixed(2));
      if (ratio > bestRatio) { bestRatio = ratio; bestHouse = { x: c.x, y: c.y, w: 100, h: 64 }; }
      if (ratio > 0.4) break;
    }
    console.log('HOUSE-KEEP', JSON.stringify(bestHouse), 'thatchRatio', bestRatio.toFixed(2));
    Object.assign(house, bestHouse);

    // 1. Nha ngay 12:00 — nguoi dung ben dong, truoc cua.
    await teleport(house.x + house.w + 48, house.y + house.h - 6);
    await setTime(0.25);
    await cropShot('house-day', house.x - 16, house.y - 136, house.w + 130, house.h + 200);
    // 2. Nha dem 21:00 — cung khung.
    await setTime(0.70);
    await cropShot('house-night', house.x - 16, house.y - 136, house.w + 130, house.h + 200);
    // 3. Nguoi di sau nha trong DAI MAI (y = hy-100, mai y 1366..1400 voi
    // hy=1486) 12:00 — kiem Y-sort: phai thay nguoi TREN dai mai.
    await setTime(0.25);
    await teleport(house.x + house.w / 2, house.y - 100);
    await cropShot('house-behind', house.x - 16, house.y - 136, house.w + 130, house.h + 200);
    // 3b. Nguoi di sau nha trong DAI VACH (y = hy-60) — phai BI vach che.
    await setTime(0.25);
    await teleport(house.x + house.w / 2, house.y - 60);
    await cropShot('house-behind-wall', house.x - 16, house.y - 136, house.w + 130, house.h + 200);
    // 4-7. Cay ngay 12:00 — nguoi dung ben dong, hoi chech bac de thay ngon.
    const treeWorld = { durian: [210, 280], mango: [168, 210], papaya: [104, 144], starApple: [210, 266] };
    for (const id of ['durian', 'mango', 'papaya', 'starApple']) {
      const t = trees[id];
      if (!t) { console.log('SKIP tree', id); continue; }
      const [tw, th] = treeWorld[id];
      await teleport(t.x + 130, t.y - 40);
      await setTime(0.25);
      await cropShot(`tree-${id.toLowerCase()}`, t.x - tw / 2 - 16, t.y - th - 16, tw + 170, th + 80);
    }

    await browser.close();
    console.log('DONE', TAG);
  } finally {
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error(e); process.exit(1); });
