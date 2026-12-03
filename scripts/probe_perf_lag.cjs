// Probe do frame-time worst-case (dem dong quai / ngay trong lang) — DO LUONG, KHONG PHAI GATE.
// Dung: node scripts/probe_perf_lag.cjs <root> <rev-label> <scene:night|day> <runs>
//   root: worktree phuc vu game (mac dinh: root cua script nay)
//   rev-label: nhan ban do (vd 5577fcf) chi de ghi vao bao cao
//   scene: 'night' (dem, ~60 quai quanh lang) hoac 'day' (trua, lang + dan)
//   runs: so lan lap (mac dinh 3)
// Anh ra: ~/workspace/perf-lag-<rev>-<scene>-run<N>.json (so lieu tho) + in tom tat ra stdout.
// QUY TAC DO: headless Chrome software rendering lam ve (raster) cham gap chuc lan
// may that — so 've'/'khung' headless KHONG phai hieu nang game that. Chi so sanh
// TUONG DOI giua 2 ban do tren cung may/cung canh (logic + so lenh ve JS), va
// tach rieng logic (perfUpdateMs, sach) khoi ve (perfRenderMs, nhiem software raster).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const REV = process.argv[3] || 'unknown';
const SCENE = process.argv[4] || 'night';
const RUNS = Number(process.argv[5] || 3);
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const SEED = 12345;
const TARGET_ZOMBIES = 60;
const WARMUP_FRAMES = Number(process.env.WARMUP_FRAMES || 60);
const SAMPLE_FRAMES = Number(process.env.SAMPLE_FRAMES || 300);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('probe_perf_lag: FAIL — khong tim thay playwright-core.'); process.exit(1); }

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, avg: +avg.toFixed(3), p50: +q(0.5).toFixed(3), p95: +q(0.95).toFixed(3), p99: +q(0.99).toFixed(3), max: +s[s.length - 1].toFixed(3) };
}

async function startServer() {
  // Cong rieng, tranh cong live-check 5256-5258 + cong agent khac (5240-5261).
  for (const port of [5270, 5271, 5272]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/game.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('renderNightGlow')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la — bo qua`);
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5270-5272).');
}

// Bam 1 la trong dialog dang mo (dao dau run / phuoc / khan / draft sung).
// Chi xu ly perkDialog/framePickDialog (nut .perk-option-btn). Dialog khac
// (vd startDialog neu startNewRun goi truc tiep) thi dong thang bang .close().
async function dismissOneDialog(page) {
  return page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    if (!d) return 'none';
    if (d.id === 'perkDialog' || d.id === 'framePickDialog') {
      const btns = [...d.querySelectorAll('.perk-option-btn')];
      if (!btns.length) return 'no-btn:' + d.id;
      btns[0].click();
      return 'picked:' + d.id;
    }
    d.close();
    return 'closed:' + d.id;
  });
}

async function waitNoDialog(page, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const open = await page.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      return d ? d.id : null;
    });
    if (!open) return true;
    const r = await dismissOneDialog(page);
    if (r.startsWith('no-btn')) {
      console.log(`  waitNoDialog: dialog ${open} khong co nut chon — ${r}`);
      return false;
    }
    await sleep(400);
  }
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d ? d.id : null;
  });
  console.log(`  waitNoDialog: van mo dialog ${open} sau ${tries} lan`);
  return false;
}

async function gameState(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return null;
    return {
      state: g.state, night: g.nightNumber, time01: +g.dayCycle.time01.toFixed(3),
      isNight: g.dayCycle.isNight, quality: g.graphicsQuality, glActive: g.glCompositor.isActive,
      zombies: g.zombies.filter((z) => !z.isDead).length,
      zombiesTotal: g.zombies.length,
      folkOut: g.people.filter((v) => v.state === 'OUT').length,
      folkTotal: g.people.length,
      particles: g.particles ? (g.particles.list ? g.particles.list.length : -1) : -1,
      upd: +g.perfUpdateMs.toFixed(3), rnd: +g.perfRenderMs.toFixed(3), frm: +g.perfFrameMs.toFixed(3), fps: g.currentFps,
      px: Math.round(g.player.x), py: Math.round(g.player.y),
      omen: g.nightOmens ? g.nightOmens.event : null,
      weather: g.weather ? g.weather.intensity : null,
    };
  });
}

async function setupScene(page, scene) {
  // 1. Vao run moi (seed co dinh) — mo dialog draft dao. Dong startDialog
  //    truoc (neu goi startNewRun truc tiep thi dialog menu van mo).
  await page.evaluate((seed) => {
    const g = window.game;
    const sd = document.getElementById('startDialog');
    if (sd && sd.open) sd.close();
    g.startNewRun('VANGUARD', 'STANDARD', seed);
  }, SEED);
  await sleep(1500);
  if (!(await waitNoDialog(page))) throw new Error('khong dong duoc dialog draft dao dau run');
  // 2. Bat tu (do ben trong luc do) + tat nhac am de bot nhieu.
  await page.evaluate(() => {
    const g = window.game;
    g.player.maxHealth = 99999; g.player.health = 99999;
    try { g.sound.setMusicIntensity('OFF'); } catch { /* khong sao */ }
  });
  if (scene === 'night') {
    // 3. Nhay toi dem: dat time01 = 0.70 (qua moc 0.52 -> mo chuoi hoang hon).
    await page.evaluate(() => { const g = window.game; g.dayCycle.time01 = 0.70; });
    await sleep(1500);
    if (!(await waitNoDialog(page, 90))) throw new Error('khong dong duoc chuoi hoang hon (phuoc/khan/draft)');
    // 4. Bom them quai cho du ~60 con song, dat thanh vong quanh nguoi choi
    //    (trong tam nhin camera) roi khoa spawner lai de so luong on dinh.
    const injected = await page.evaluate((target) => {
      const g = window.game;
      const p = { x: g.player.x, y: g.player.y };
      let added = 0;
      let guard = 0;
      while (g.zombies.filter((z) => !z.isDead).length < target && guard++ < target * 2) {
        const z = g.spawner.generateZombie(p);
        const a = (added * 2.39996) % (Math.PI * 2); // goc vang — rai deu vong tron
        const r = 120 + ((added * 37) % 200);
        z.x = p.x + Math.cos(a) * r;
        z.y = p.y + Math.sin(a) * r * 0.8;
        g.zombies.push(z);
        added++;
      }
      g.spawner.zombiesRemainingToSpawn = 0;
      g.dayCycle.time01 = 0.75; // nua dem — toi nhat (lighting + night glow max)
      return added;
    }, TARGET_ZOMBIES);
    console.log(`  injected ${injected} quai (muc ${TARGET_ZOMBIES})`);
    // 5. Cho quai on dinh + dialog sach roi moi do.
    for (let i = 0; i < 30; i++) {
      await waitNoDialog(page, 2);
      const s = await gameState(page);
      if (s && s.state === 'PLAYING' && s.zombies >= TARGET_ZOMBIES - 5) break;
      await sleep(1000);
    }
  } else {
    // Ngay: trua, lang + dan (khong quai).
    await page.evaluate(() => { const g = window.game; g.dayCycle.time01 = 0.25; g.zombies.length = 0; g.spawner.zombiesRemainingToSpawn = 0; });
    await sleep(1000);
    await waitNoDialog(page, 10);
  }
}

async function sampleRun(page, scene, runIdx) {
  // Sampler rAF rieng trong trang: ghi delta giua cac tick + EMA logic/ve/khung cua game.
  await page.evaluate(() => {
    window.__perfSamples = [];
    window.__perfStop = false;
    let last = 0;
    const tick = (t) => {
      if (window.__perfStop) return;
      const g = window.game;
      if (last > 0) {
        window.__perfSamples.push({
          dt: t - last,
          upd: g.perfUpdateMs, rnd: g.perfRenderMs, frm: g.perfFrameMs, fps: g.currentFps,
          zombies: g.zombies.filter((z) => !z.isDead).length,
        });
      }
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  // Doi du mau (warmup + sample). Headless cham (2-8 FPS) nen doi theo so mau, khong theo giay.
  const need = WARMUP_FRAMES + SAMPLE_FRAMES;
  let samples = [];
  for (let i = 0; i < 240; i++) {
    await sleep(2000);
    samples = await page.evaluate(() => window.__perfSamples.length);
    if (samples >= need) break;
  }
  await page.evaluate(() => { window.__perfStop = true; });
  const raw = await page.evaluate(() => window.__perfSamples);
  const use = raw.slice(WARMUP_FRAMES);
  const needSamples = Math.min(100, SAMPLE_FRAMES);
  if (use.length < needSamples) throw new Error(`chi thu duoc ${use.length} mau (can >=${needSamples})`);
  const frame = stats(use.map((s) => s.dt));
  const upd = stats(use.map((s) => s.upd));
  const rnd = stats(use.map((s) => s.rnd));
  const frm = stats(use.map((s) => s.frm));
  const zombies = Math.round(use.reduce((a, s) => a + s.zombies, 0) / use.length);
  const st = await gameState(page);
  const out = { rev: REV, scene, run: runIdx, seed: SEED, frame, logic: upd, draw: rnd, frameEma: frm, zombiesAvg: zombies, endState: st };
  const file = path.join(OUT, `perf-lag-${REV}-${scene}-run${runIdx}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(`  run ${runIdx} ${scene}: khung avg ${frame.avg}ms p95 ${frame.p95} | logic avg ${upd.avg} p95 ${upd.p95} | ve avg ${rnd.avg} p95 ${rnd.p95} | quai ~${zombies} | fps EMA ${st.fps}`);
  console.log(`    -> ${file}`);
  return out;
}

(async () => {
  const { proc, base } = await startServer();
  console.log(`server ${base} (root ${ROOT}, rev ${REV}, scene ${SCENE})`);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const results = [];
    for (let run = 1; run <= RUNS; run++) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 200)));
      await page.goto(base + '?debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => !!window.game, null, { timeout: 60000 });
      await sleep(2000);
      await setupScene(page, SCENE);
      const st = await gameState(page);
      console.log(`  run ${run} setup:`, JSON.stringify(st));
      if (process.env.SHOT_PATH) {
        await sleep(1500);
        await page.screenshot({ path: process.env.SHOT_PATH });
        console.log(`  screenshot -> ${process.env.SHOT_PATH}`);
        if (process.env.SHOT_ONLY === '1') { await ctx.close(); break; }
      }
      results.push(await sampleRun(page, SCENE, run));
      await ctx.close();
    }
    if (results.length) {
      const f = (k) => stats(results.map((r) => r[k].avg));
      console.log(`TOM TAT ${REV} ${SCENE} (${RUNS} run): khung avg ${f('frame').avg} p95 ${f('frame').p95} | logic avg ${f('logic').avg} p95 ${f('logic').p95} | ve avg ${f('draw').avg} p95 ${f('draw').p95}`);
    }
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
    // npm chi la wrapper — vite con song neu chi kill npm (ro ri cong
    // 527x nhu cac check live). Don vite con cua rieng probe (5270-5272).
    try { require('node:child_process').execSync("pkill -f 'vite --port 527[0-9]'"); } catch { /* khong con vite nao */ }
  }
})().catch((e) => { console.error('probe_perf_lag: FAIL —', e.message); process.exit(1); });
