// P9 — bo anh chuan khoa hoi quy (chay tren spritecook-p9 sau rebase len master b66fb73).
// Usage: node scripts/p9_shots.cjs <tag>   e.g. node scripts/p9_shots.cjs p5
// Chup cung seed/map/trang thai, 2 co landscape (1280x800 + 844x390):
//   - 5 thoi diem: binh minh / trua / chieu / chap toi / dem (thoi tiet trong)
//   - mua to luc trua (g.weather.force(1)), desktop + landscape
// Log grade RGB + darkness + amb + meanRGB vung sach (khong HUD) moi anh de
// so sanh bang so voi anh tung phase (spritecook-p6-*, spritecook-p5-*).
// Dev server: ./node_modules/.bin/vite --port 5183 --host 127.0.0.1 (trong worktree nay).
// Anh luu vao ~/workspace/pilot-previews/p9prep-<tag>-*.png
let chromium;
try {
  ({ chromium } = require('playwright-core'));
} catch (e) {
  // playwright-core chi cai o /tmp/pw-shot (khong phai dep cua repo).
  ({ chromium } = require('/tmp/pw-shot/node_modules/playwright-core'));
}
const fs = require('fs');
const path = require('path');
const { PNG } = require('/home/hatch/workspace/mua-nuoc-den-p9/node_modules/pngjs');
const TAG = process.argv[2] || 'base';
const OUT = '/home/hatch/workspace/pilot-previews';
const URL = 'http://localhost:5183/';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';

const TIMES = [
  [0.0, 'binh-minh'],
  [0.25, 'trua'],
  [0.42, 'chieu'],
  [0.5, 'chap-toi'],
  [0.75, 'dem'],
];
// HUD-free rect (desktop 1280x800): tranh vitals TL, minimap TR, prompt +
// key hints bottom, FPS text BR.
const RECT = { x: 300, y: 150, w: 700, h: 350 };

function meanRGB(pngPath, rect) {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  let r = 0, g = 0, b = 0, n = 0;
  const sx = Math.round(rect.x * png.width / 1280);
  const sy = Math.round(rect.y * png.height / 800);
  const sw = Math.round(rect.w * png.width / 1280);
  const sh = Math.round(rect.h * png.height / 800);
  for (let y = sy; y < sy + sh; y += 2) {
    for (let x = sx; x < sx + sw; x += 2) {
      const i = (y * png.width + x) * 4;
      r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
    }
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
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
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.game, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.game;
    g.startNewRun(g.selectedOperator); // P9: mot-map bo tham so mapId, thu 2 la difficulty
    document.getElementById('startDialog')?.close();
  });
  await page.waitForTimeout(3000);
  const spot = await page.evaluate(() => {
    const g = window.game;
    g.dayCycle.dayLength = 1e9;
    g.player.health = g.player.maxHealth;
    try { g.dog.petToday = true; } catch (e) {}
    g.weather.intensity = 0;
    g.weather.target = 0;
    g.weather.timer = 1e9;
    g.weather.flash = 0;
    try { g.narrator.reset(); } catch (e) {}
    return { px: Math.round(g.player.x), py: Math.round(g.player.y) };
  });
  console.log('SPOT', JSON.stringify(spot));
  await page.evaluate(() => {
    const st = document.createElement('style');
    st.textContent = '#hudLayer,#chatBox,#questMenuPanel,#chapterCard,#noteCard,#rotateHint,#runLoading,.hud-layer{display:none !important}';
    document.head.appendChild(st);
  });
  const setTime = async (t) => {
    await page.evaluate((t) => {
      const g = window.game;
      g.dayCycle.time01 = t; g.dayCycle.update(0);
      g.dayCycle.dayLength = 1e9;
      // Thoi tiet trong cho moi anh TIMES: anh mua truoc do force(1) + timer
      // 1e9 nen mua se lan sang cac anh sau neu khong tat o day (loi gap o
      // lan chay base: ca bo landscape dinh mua). Xoa sach giot hien co.
      g.weather.intensity = 0;
      g.weather.target = 0;
      g.weather.timer = 1e9;
      g.weather.flash = 0;
      try { g.weather.drops.length = 0; } catch (e) {}
      try { if (g.weather.splashes) g.weather.splashes.length = 0; } catch (e) {}
    }, t);
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const d = document.getElementById('perkDialog');
      if (d && d.open) document.querySelector('#perkOptionsGrid .perk-option-btn')?.click();
    });
    await page.evaluate(() => { window.game.terrain.delta.rebuildWater(Infinity); });
    await page.waitForTimeout(500);
  };
  const grade = async (label) => {
    const s = await page.evaluate(() => {
      const st = window.game.dayCycle.state;
      return {
        grade: [st.gradeR, st.gradeG, st.gradeB],
        darkness: +st.darkness.toFixed(3),
        amb: [st.ambR, st.ambG, st.ambB],
      };
    });
    console.log(`GRADE ${label}:`, JSON.stringify(s));
    return s;
  };
  const shot = async (name) => {
    await page.evaluate(() => {
      try { window.game.narrator.reset(); } catch (e) {}
      try { window.game.particles.floatingTexts.length = 0; } catch (e) {}
    });
    await page.waitForTimeout(120);
    const p = path.join(OUT, `p9-${name}.png`);
    await page.screenshot({ path: p });
    const mean = meanRGB(p, RECT);
    console.log('SHOT', p, 'meanRGB', JSON.stringify(mean));
  };
  const measure = async (label) => {
    const m = await page.evaluate(() => ({ fps: window.game.currentFps, frameMs: window.game.perfFrameMs }));
    console.log(`MEASURE ${label}: fps=${m.fps} frameMs=${m.frameMs}`);
  };

  for (const [t, name] of TIMES) {
    await setTime(t);
    await grade(`desktop-${name}`);
    await shot(`desktop-${name}`);
  }
  // Mua to luc trua (P5 da merge — anh nay la mua 3 lop de doi chieu voi
  // baseline "mua cu" 2 lop p9prep-base-*-mua-trua.png).
  await page.evaluate(() => {
    const g = window.game;
    g.dayCycle.time01 = 0.25; g.dayCycle.update(0);
    g.weather.force(1);
    g.weather.timer = 1e9;
  });
  await page.waitForTimeout(1500);
  await grade('desktop-mua-trua');
  await shot('desktop-mua-trua');
  await measure('desktop-mua');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(1000);
  for (const [t, name] of TIMES) {
    await setTime(t);
    await grade(`landscape-${name}`);
    await shot(`landscape-${name}`);
  }
  await page.evaluate(() => {
    const g = window.game;
    g.dayCycle.time01 = 0.25; g.dayCycle.update(0);
    g.weather.force(1);
    g.weather.timer = 1e9;
  });
  await page.waitForTimeout(1500);
  await grade('landscape-mua-trua');
  await shot('landscape-mua-trua');
  await measure('landscape-mua');
  await browser.close();
  console.log('DONE', TAG);
})().catch((e) => { console.error(e); process.exit(1); });
