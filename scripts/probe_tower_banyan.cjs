// Probe Y TUONG 10 (fix E-priority) — re da chat roi hom nay khong duoc
// chan E nang cap thap dung sat cay da.
//   1. xay thap that (cap 1)
//   2. keo cay da gan nhat toi sat thap, dat cutDay = dem hien tai (da chat)
//   3. dung sat ca cay da + thap, bam E 1 lan -> thap phai len cap 2
//      (code cu: E chi hien "Re moi chat hom nay" va thap giu cap 1)
//   4. bam E lan nua -> len cap 3 (chung minh khong bi chan lap lai)
// Dung: node scripts/probe_tower_banyan.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'tower');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('probe_tower_banyan: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function ok(msg) { console.log(`  OK: ${msg}`); }

async function startServer() {
  for (const port of [5256, 5257, 5258]) {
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
  throw new Error('khong khoi dong duoc vite dev server.');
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

(async () => {
  const { proc, base } = await startServer();
  console.log(`server: ${base}`);
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 200)));
    await page.goto(base + '?debug=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2000);

    const deploy = await page.$('#deployBtn');
    if (!deploy) { fail('khong thay #deployBtn'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    await waitChapterGone(page);
    await sleep(800);
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
    }
    if (!await page.evaluate(() => !!window.game)) { fail('window.game khong co'); throw new Error('no game'); }
    ok('vao run, window.game san sang');

    // --- Xay thap that ---
    const built = await page.evaluate(() => {
      const g = window.game;
      g.meta.data.village.level = 3;
      g.player.cash = 2000;
      g.meta.data.village.wood = 200;
      g.village.selected = 'THAP';
      g.tryBuild();
      const t = g.terrain.turrets.find((tt) => tt.persistent);
      return t ? { x: Math.round(t.x), y: Math.round(t.y) } : null;
    });
    if (!built) { fail('xay thap that bai'); throw new Error('no tower'); }
    ok(`thap cap 1 tai (${built.x}, ${built.y})`);

    // --- Keo cay da gan nhat toi sat thap + danh dau da chat hom nay ---
    const banyan = await page.evaluate((b) => {
      const g = window.game;
      if (!g.banyans.length) return null;
      const tree = g.banyans[0];
      tree.x = b.x + 40; tree.y = b.y;
      tree.cutDay = g.nightNumber;
      return { x: Math.round(tree.x), y: Math.round(tree.y), cutDay: tree.cutDay, night: g.nightNumber };
    }, built);
    if (!banyan) { fail('khong co cay da nao de keo'); throw new Error('no banyan'); }
    ok(`cay da keo toi (${banyan.x}, ${banyan.y}), cutDay=${banyan.cutDay} = dem ${banyan.night} (da chat hom nay)`);

    // --- Dung sat ca cay da + thap (cach thap 30 < 56, cach cay da ~10 < 112) ---
    await page.evaluate((b) => {
      const g = window.game;
      g.player.x = b.x + 30; g.player.y = b.y;
    }, built);
    await sleep(600);

    const lvBefore = await page.evaluate(() => {
      const g = window.game;
      const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
      return rec ? rec.level : -1;
    });
    console.log(`  cap thap truoc E: ${lvBefore}`);

    // --- Bam E 1 lan: phai len cap 2 (code cu giu cap 1, chi hien "Re moi chat hom nay") ---
    await page.keyboard.press('KeyE');
    await sleep(600);
    const lvAfter1 = await page.evaluate(() => {
      const g = window.game;
      const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
      return rec ? rec.level : -1;
    });
    console.log(`  cap thap sau E lan 1: ${lvAfter1}`);
    if (lvAfter1 === 2) ok('E sat cay da (da chat) van nang thap len cap 2 — re da khong chan E nua');
    else fail(`E sat cay da (da chat) KHONG nang thap: cap giu ${lvAfter1} (muon 2)`);

    // --- Bam E lan nua: phai len cap 3 (cho phep E bi tuong tac 1 lan/ngay
    // nhu vuot cho/meo an 1 lan — probe_tower cung bam toi 3 lan/vi tri).
    // Khoa: E lan 1 da len cap 2 (re da khong chan); E tiep theo phai toi
    // luot thap sau khi cac tuong tac 1 lan het viec.
    let lvAfter2 = 0;
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('KeyE');
      await sleep(600);
      lvAfter2 = await page.evaluate(() => {
        const g = window.game;
        const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
        return rec ? rec.level : -1;
      });
      console.log(`  cap thap sau E lan ${i + 2}: ${lvAfter2}`);
      if (lvAfter2 === 3) break;
    }
    if (lvAfter2 === 3) ok('E tiep theo len cap 3 — khong bi chan lap lai');
    else fail(`E tiep theo KHONG len cap 3: cap giu ${lvAfter2} (muon 3)`);

    await page.screenshot({ path: path.join(OUT, 'tower-9-banyan-fix.png') });
    console.log('  shot: tower-9-banyan-fix.png');
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
  if (failures.length) { console.log(`\nprobe_tower_banyan: ${failures.length} FAIL`); process.exit(1); }
  console.log('\nprobe_tower_banyan: ALL OK');
  process.exit(0);
})().catch((e) => { console.error('probe_tower_banyan: LOI', e); process.exit(1); });
