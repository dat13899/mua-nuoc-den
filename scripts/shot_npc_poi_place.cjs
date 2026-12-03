// Scratch: chup anh che do dat cho P2 (bang Dan + grid + dat xuong) de xem mat.
// Khong wire vao npm run check. Dung: node scripts/shot_npc_poi_place.cjs
// Anh ra: ~/workspace/pilot-previews/npc-poi-p2-*.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) {
  console.error('shot_npc_poi_place: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

async function startServer() {
  for (const port of [5240, 5241, 5242]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (r.ok) return { proc, base };
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5240-5242).');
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

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `npc-poi-p2-${name}.png`) });
  console.log('  shot', name);
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto(page._base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  await sleep(1500);
  if (!await waitChapterGone(page)) console.log(`[${vp}] canh bao: chapter card chua mat`);
  await sleep(800);
  // 1. Bang Dan (phim I) — xem nut DAT CHO + nhan o.
  await page.keyboard.press('KeyI');
  await sleep(800);
  await shot(page, `folk-${vp}`);
  const placeInfo = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.folk-place-btn')];
    const labels = [...document.querySelectorAll('.folk-place-label')].map((e) => e.textContent);
    return { btns: btns.length, disabled: btns.filter((b) => b.disabled).length, labels };
  });
  console.log(`[${vp}] nut DAT CHO: ${placeInfo.btns} cai, disabled ${placeInfo.disabled}, nhan o:`, JSON.stringify(placeInfo.labels));
  // 2. Thu dat Anh Sau (hang dau) vao cac diem quanh tam man hinh cho toi
  // khi dat duoc (tam san la lo tron khong co o nen diem giua co the -1).
  const points = [[480, 280], [760, 280], [480, 440], [760, 440], [640, 180], [640, 540], [360, 360], [920, 360], [560, 220], [720, 500]];
  let placedLabel = null;
  for (const [mx, my] of points) {
    await page.keyboard.press('KeyI');
    await sleep(700);
    await page.evaluate(() => { const b = document.querySelector('.folk-place-btn:not(:disabled)'); if (b) b.click(); });
    await sleep(600);
    await page.mouse.move(mx, my, { steps: 5 });
    await sleep(400);
    await shot(page, `try-${vp}-${mx}-${my}`);
    await page.mouse.click(mx, my);
    await sleep(500);
    await page.keyboard.press('KeyI');
    await sleep(700);
    const labels = await page.evaluate(() => [...document.querySelectorAll('.folk-place-label')].map((e) => e.textContent));
    await shot(page, `panel-after-${vp}-${mx}-${my}`);
    console.log(`[${vp}] click (${mx},${my}) -> nhan o:`, JSON.stringify(labels));
    if (labels.length) {
      placedLabel = labels[0];
      await shot(page, `placed-ok-${vp}`);
      break;
    }
    await page.keyboard.press('Escape');
    await sleep(400);
  }
  console.log(`[${vp}] dat xong:`, placedLabel);
  // 3. Dem (chi 1280): mo lai che do dat, bam NGHI TOI CHIEU, doi toi dem —
  // che do dat phai tu thoat khi troi toi, khong con luoi.
  if (vp === '1280') {
    await page.keyboard.press('KeyI');
    await sleep(700);
    await page.evaluate(() => { const b = document.querySelector('.folk-place-btn:not(:disabled)'); if (b) b.click(); });
    await sleep(600);
    await page.mouse.move(480, 280, { steps: 5 });
    await sleep(400);
    await shot(page, `grid-before-dusk-${vp}`);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /NGHỈ TỚI CHIỀU/.test(x.textContent || ''));
      if (b) b.click();
    });
    await sleep(30000);
    await shot(page, `night-${vp}`);
    // Bam chon 1 loi khan (la dau tien — 3 la ngau nhien moi run) roi chup lai: che do dat phai da tu
    // thoat khi troi toi (khong con luoi o).
    await page.evaluate(() => {
      const b = document.querySelector('.perk-option-btn');
      if (b) b.click();
    });
    await sleep(5000);
    await shot(page, `night-after-prayer-${vp}`);
  }
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const [vp, W, H] of [['1280', 1280, 720], ['844', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page._base = server.base;
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await runViewport(page, vp, W, H);
      } catch (e) {
        console.log(`[${vp}] loi:`, String(e).slice(0, 300));
      } finally {
        await page.close();
      }
    }
  } catch (e) {
    console.error('shot_npc_poi_place: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  console.log('shot_npc_poi_place: OK');
})();
