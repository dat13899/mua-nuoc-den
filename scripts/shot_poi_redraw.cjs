// Ma tran 14.3 cho POI ve lai (README muc 14): lang ngay/dem/mua, POI song
// tung loai + doi trang thai, 2 co man hinh.
// Dung: node scripts/shot_poi_redraw.cjs
// Anh ra: docs/art_tests/poi/matrix/ (+ ban copy vao
//   ~/workspace/pilot-previews/redraw-chars/poi-matrix/)
// Cong dev: 5266-5268 (nhom 3). Khong wire vao npm run check.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(ROOT, 'docs', 'art_tests', 'poi', 'matrix');
const OUT_PREVIEW = path.join(HOME, 'workspace', 'pilot-previews', 'redraw-chars', 'poi-matrix');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_poi_redraw: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const log = [];
function note(name, ok, detail = '') {
  log.push({ name, ok, detail });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
}

async function startServer() {
  for (const port of [5266, 5267, 5268]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/poi_sprites.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('drawPropSheet')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co drawPropSheet) — bo qua`);
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5266-5268).');
}

async function dismissBlockingDialog(page, label) {
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d ? d.id : null;
  });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  console.log(`  [${label}] dialog ${open} dang mo — chon 1 la de tiep tuc`);
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}

// Dong het dialog mo noi nhau (phuoc dem -> khan -> draft sung): bam nut
// dau tien cua dialog dang mo cho toi khi het dialog hoac ve PLAYING.
async function dismissAllDialogs(page, label) {
  for (let i = 0; i < 8; i++) {
    const open = await page.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      return d ? d.id : null;
    });
    if (!open) return true;
    console.log(`  [${label}] dialog ${open} dang mo — chon 1 la de tiep tuc`);
    await page.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      const btn = d?.querySelector('.perk-option-btn') || d?.querySelector('button');
      btn?.click();
    });
    await sleep(700);
  }
  return false;
}

async function ensurePlaying(page, label) {
  for (let i = 0; i < 10; i++) {
    const st = await page.evaluate(() => window.game ? window.game.state : null);
    if (st === 'PLAYING') return true;
    if (await dismissBlockingDialog(page, label)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  console.log(`  [${label}] VAN KHONG PLAYING`);
  return false;
}

async function waitChapterGone(page) {
  for (let i = 0; i < 40; i++) {
    const gone = await page.evaluate(() => {
      const c = document.querySelector('#chapterCard');
      return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none';
    });
    if (gone) return true;
    await sleep(500);
  }
  return false;
}

async function hideHud(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = 'none';
    for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = 'none';
    const tc = document.getElementById('textCanvas');
    if (tc) tc.style.display = 'none';
  });
}

async function snapCam(page) {
  await page.mouse.move(640, 360);
  await page.evaluate(() => { window.game.camera.snapTo(window.game.player.x, window.game.player.y); });
  await sleep(250);
}

async function clearFoes(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
    g.zombies = [];
  });
}

async function setTime(page, t01, pause = true) {
  await page.evaluate((t) => { window.game.dayCycle.time01 = t; }, t01);
  await sleep(800);
  await dismissAllDialogs(page, 'setTime ' + t01);
  if (pause) { await page.evaluate(() => { window.game.state = 'PAUSED'; }); await sleep(200); }
}

async function resumeDay(page) {
  await dismissAllDialogs(page, 'resumeDay');
  await page.evaluate(() => {
    const g = window.game;
    g.dayCycle.time01 = 0.25;
    if (g.weather) g.weather.force(0);
    g.state = 'PLAYING';
  });
  await sleep(400);
}

async function teleport(page, x, y) {
  await page.evaluate(({ x, y }) => {
    const g = window.game;
    g.player.x = x; g.player.y = y;
    g.camera.snapTo(x, y);
  }, { x, y });
  await sleep(450);
}

async function poiClip(page, x, y, w = 420, h = 320) {
  return page.evaluate(({ x, y, w, h }) => {
    const g = window.game;
    const s = g.camera.worldToScreen(x, y);
    const vw = window.innerWidth, vh = window.innerHeight;
    return {
      x: Math.max(0, Math.floor(s.x - w / 2)),
      y: Math.max(0, Math.floor(s.y - h / 2 - 20)),
      width: Math.min(vw, w), height: Math.min(vh, h),
    };
  }, { x, y, w, h });
}

async function takeShot(page, name, clipAt) {
  const full = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: full });
  fs.copyFileSync(full, path.join(OUT_PREVIEW, `${name}.png`));
  if (clipAt) {
    const clip = await poiClip(page, clipAt.x, clipAt.y);
    const crop = path.join(OUT, `${name}-crop.png`);
    await page.screenshot({ path: crop, clip });
    fs.copyFileSync(crop, path.join(OUT_PREVIEW, `${name}-crop.png`));
  }
  note('shot ' + name, true);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(OUT_PREVIEW, { recursive: true });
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
    if (!await waitChapterGone(page)) console.log('canh bao: chapter card chua mat');
    await sleep(800);
    note('vao game PLAYING', await ensurePlaying(page, 'sau deploy'));
    await hideHud(page);
    await clearFoes(page);

    // 0. Sheet PNG nao that (khong roi xuong bake cu)
    const probe = await page.evaluate(async () => {
      const names = ['prop_well', 'prop_rainjar', 'prop_whetstone', 'prop_stall', 'prop_fishtrap', 'prop_cache', 'prop_grave', 'prop_sluice', 'prop_lantern', 'prop_medcabinet', 'prop_liftnet', 'prop_notepost', 'prop_stele', 'prop_bottle', 'prop_sunkenboat', 'prop_skiff', 'prop_wreckboat', 'prop_shrine'];
      const out = {};
      for (const n of names) {
        const ok = await new Promise((res) => {
          const im = new Image();
          im.onload = () => res(im.naturalWidth > 0 && im.naturalHeight > 0);
          im.onerror = () => res(false);
          im.src = `/assets/pixel/${n}.png`;
        });
        out[n] = ok;
      }
      return out;
    });
    const missing = Object.entries(probe).filter(([, ok]) => !ok).map(([n]) => n);
    note('18 sheet prop_*.png load duoc', missing.length === 0, missing.length ? 'thieu: ' + missing.join(',') : '');

    // Vi tri lang + POI song
    const spots = await page.evaluate(() => {
      const g = window.game;
      const d = g.terrain.delta;
      const pois = d.pois.map((p) => ({ kind: p.kind, id: p.id, x: Math.round(p.x), y: Math.round(p.y), done: !!p.done }));
      return {
        village: { x: Math.round(d.village.x), y: Math.round(d.village.y) },
        well: g.well ? { x: Math.round(g.well.x), y: Math.round(g.well.y) } : null,
        sluice: g.sluices && g.sluices[0] ? { x: Math.round(g.sluices[0].x), y: Math.round(g.sluices[0].y) } : null,
        liftnet: g.liftNets && g.liftNets[0] ? { x: Math.round(g.liftNets[0].x), y: Math.round(g.liftNets[0].y), dir: g.liftNets[0].dir } : null,
        pois,
        kinds: [...new Set(pois.map((p) => p.kind))],
      };
    });
    console.log('  village:', JSON.stringify(spots.village), 'well:', JSON.stringify(spots.well), 'sluice:', JSON.stringify(spots.sluice), 'liftnet:', JSON.stringify(spots.liftnet));
    console.log('  poi kinds:', spots.kinds.join(','));

    // 1. Lang ngay
    await resumeDay(page);
    await teleport(page, spots.village.x, spots.village.y);
    await takeShot(page, '01-village-day', spots.well || spots.village);

    // 2. Lang dem (time01 0.78 = nua dem)
    await setTime(page, 0.78);
    await takeShot(page, '02-village-night', spots.well || spots.village);
    await resumeDay(page);

    // 3. Lang mua
    await page.evaluate(() => { window.game.weather.force(1); });
    await sleep(1500);
    await takeShot(page, '03-village-rain', spots.well || spots.village);
    await resumeDay(page);

    // 4. Gieng day nap
    await page.evaluate(() => { window.game.wellCovered = true; });
    await teleport(page, spots.village.x, spots.village.y);
    await takeShot(page, '04-well-covered', spots.well || spots.village);
    // 5. Gieng dang muc (cd > 57)
    await page.evaluate(() => { window.game.wellCovered = false; if (window.game.well) window.game.well.cd = 58; });
    await sleep(600);
    await takeShot(page, '05-well-dipping', spots.well || spots.village);
    await page.evaluate(() => { if (window.game.well) window.game.well.cd = 0; });

    // 6. Cong mo
    if (spots.sluice) {
      await page.evaluate(() => { window.game.sluices[0].open = true; });
      await teleport(page, spots.sluice.x, spots.sluice.y + 40);
      await takeShot(page, '06-sluice-open', spots.sluice);
      await page.evaluate(() => { window.game.sluices[0].open = false; });
    } else note('06-sluice-open', false, 'khong co cong trong run nay');

    // 7. POI song tung loai (ngay)
    const want = ['NOTE', 'STELE', 'BOTTLE', 'CACHE', 'BIG_CACHE', 'BOAT', 'SKIFF', 'SHRINE', 'WRECK', 'LANTERN', 'RUINED_SHRINE'];
    for (const kind of want) {
      const p = spots.pois.find((q) => q.kind === kind);
      if (!p) { note('07-poi-' + kind.toLowerCase(), false, 'khong co trong run nay'); continue; }
      await resumeDay(page);
      await teleport(page, p.x, p.y + 60);
      await takeShot(page, `07-poi-${kind.toLowerCase()}`, p);
    }

    // 8. Doi trang thai
    const notePoi = spots.pois.find((q) => q.kind === 'NOTE');
    if (notePoi) {
      await resumeDay(page);
      await teleport(page, notePoi.x, notePoi.y + 60);
      await page.evaluate((id) => {
        const p = window.game.terrain.delta.pois.find((q) => q.id === id);
        if (p) p.done = true;
      }, notePoi.id);
      await sleep(400);
      await takeShot(page, '08-note-read', notePoi);
    }
    const scare = spots.pois.find((q) => q.id === 'note_scarecrow');
    if (scare) {
      await resumeDay(page);
      await teleport(page, scare.x, scare.y + 60);
      await takeShot(page, '08-note-scarecrow', scare);
    }
    const cache = spots.pois.find((q) => q.kind === 'CACHE' || q.kind === 'BIG_CACHE');
    if (cache) {
      await resumeDay(page);
      await teleport(page, cache.x, cache.y + 60);
      await page.evaluate((id) => {
        const p = window.game.terrain.delta.pois.find((q) => q.id === id);
        if (p) p.done = true;
      }, cache.id);
      await sleep(400);
      await takeShot(page, '08-cache-looted', cache);
    }
    const shrine = spots.pois.find((q) => q.kind === 'SHRINE' || q.kind === 'RUINED_SHRINE');
    if (shrine) {
      await resumeDay(page);
      await teleport(page, shrine.x, shrine.y + 60);
      await setTime(page, 0.78); // dem: mieu thap (lit = night || !done)
      await takeShot(page, '08-shrine-night-lit', shrine);
      await resumeDay(page);
    }
    const lantern = spots.pois.find((q) => q.kind === 'LANTERN');
    if (lantern) {
      await resumeDay(page);
      await teleport(page, lantern.x, lantern.y + 60);
      await page.evaluate((id) => {
        const p = window.game.terrain.delta.pois.find((q) => q.id === id);
        if (p) p.done = true;
      }, lantern.id);
      await sleep(400);
      await takeShot(page, '08-lantern-lit', lantern);
    }
    if (spots.liftnet) {
      await resumeDay(page);
      await teleport(page, spots.liftnet.x + spots.liftnet.dir * 50, spots.liftnet.y + 40);
      await takeShot(page, '08-liftnet', { x: spots.liftnet.x + spots.liftnet.dir * 50, y: spots.liftnet.y });
    }

    // 9. Do phan giai khac: 844x390
    const page2 = await browser.newPage({ viewport: { width: 844, height: 390 } });
    page2.on('pageerror', (e) => console.log('[page2] PAGEERROR:', String(e).slice(0, 200)));
    await page2.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page2.click('#deployBtn');
    await sleep(1500);
    await waitChapterGone(page2);
    await sleep(800);
    note('vao game PLAYING (844x390)', await ensurePlaying(page2, 'sau deploy 844'));
    await hideHud(page2);
    await page2.evaluate(() => {
      const g = window.game;
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
      g.player.x = g.terrain.delta.village.x; g.player.y = g.terrain.delta.village.y;
      g.camera.snapTo(g.player.x, g.player.y);
    });
    await sleep(500);
    const full2 = path.join(OUT, '09-village-844x390.png');
    await page2.screenshot({ path: full2 });
    fs.copyFileSync(full2, path.join(OUT_PREVIEW, '09-village-844x390.png'));
    note('shot 09-village-844x390', true);

    fs.writeFileSync(path.join(OUT, 'matrix-log.json'), JSON.stringify({ at: new Date().toISOString(), spots, log }, null, 2));
    const fails = log.filter((l) => !l.ok).length;
    console.log(fails === 0 ? 'MATRIX OK' : `MATRIX: ${fails} muc FAIL (xem matrix-log.json)`);
  } catch (e) {
    console.error('shot_poi_redraw: LOI', e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
})();
