// Ma tran kiem hero v12 trong game that (README 14.3) — headless.
// Dung: node docs/art_tests/hero-v12/matrix_shot.cjs
// Anh ra: docs/art_tests/hero-v12/matrix/<ten>.png (crop sceneCanvas quanh hero, x4)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
fs.mkdirSync(OUT, { recursive: true });
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('FAIL: khong co playwright-core'); process.exit(1); }

async function startServer() {
  // static: phuc vu dist/ (khong HMR — tranh reload khi agent khac luu file)
  if (process.argv[2] === 'static') {
    const proc = spawn('python3', ['-m', 'http.server', '5260', '--directory', path.join(ROOT, 'dist'), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = 'http://localhost:5260/';
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (r.ok) return { proc, base };
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
    throw new Error('khong khoi dong duoc static server (5260)');
  }
  for (const port of [5260, 5261, 5262]) {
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
  throw new Error('khong khoi dong duoc vite (5260-5262)');
}

async function main() {
  const { proc, base } = await startServer();
  console.log('server:', base);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.goto(base, { waitUntil: 'load', timeout: 60000 });
    // Doi game boot xong (window.game chi co o DEV); HMR co the reload trang giua chung
    // nen doi lai neu can, toi da ~60s.
    let gameReady = false;
    for (let i = 0; i < 12; i++) {
      try {
        gameReady = await page.evaluate(() => !!window.game);
      } catch { gameReady = false; }
      if (gameReady) break;
      await sleep(5000);
    }
    if (!gameReady) { console.log('start: no window.game sau 60s'); process.exitCode = 1; return; }
    await sleep(2000);
    const ready = await page.evaluate(() => {
      const g = window.game;
      if (!g) return 'no window.game';
      try {
        g.startNewRun('VANGUARD', 'NORMAL');
      } catch (e) { return 'startNewRun loi: ' + e; }
      return 'ok';
    });
    console.log('start:', ready);
    await sleep(4000);
    // Dong dialog / man chao: ep PLAYING + an overlay
    await page.evaluate(() => {
      const g = window.game;
      if (!g) return;
      g.state = 'PLAYING';
      for (const sel of ['#chapterCard', '.dialog', '#dialogBox', '#introCard']) {
        document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; });
      }
    });
    await sleep(16000); // cho man chao tan het
    await page.evaluate(() => { const g = window.game; g.state = 'PLAYING'; });

    const crop = async (name) => {
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor ? g.glCompositor.sceneCanvas : null;
        if (!sc) return null;
        // hero o giua man hinh (camera theo player)
        const cw = sc.width, ch = sc.height;
        const s = 200; // crop 200x200 quanh tam
        const x0 = Math.max(0, Math.floor(cw / 2 - s / 2));
        const y0 = Math.max(0, Math.floor(ch / 2 - s / 2));
        const c = document.createElement('canvas');
        c.width = s * 4; c.height = s * 4;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, x0, y0, s, s, 0, 0, s * 4, s * 4);
        return c.toDataURL('image/png');
      });
      if (!data) { console.log('  crop FAIL (khong co sceneCanvas):', name); return; }
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      console.log('  shot:', name);
    };

    const setTime = (t01) => page.evaluate((t) => {
      const g = window.game;
      g.dayCycle.time01 = t; g.prevDayTime = t;
    }, t01);
    const setPose = (fn) => page.evaluate(fn);
    const canvasHash = () => page.evaluate(() => {
      const sc = window.game.glCompositor.sceneCanvas;
      const c = document.createElement('canvas');
      c.width = 100; c.height = 100;
      c.getContext('2d').drawImage(sc, sc.width / 2 - 50, sc.height / 2 - 50, 100, 100, 0, 0, 100, 100);
      return c.toDataURL('image/png').slice(200, 260);
    });
    const waitCanvasChange = async (prev, tries = 15) => {
      for (let i = 0; i < tries; i++) {
        await sleep(200);
        const h = await canvasHash();
        if (h !== prev) return h;
      }
      return prev;
    };

    // --- Ma tran ---
    const shots = [
      ['day-idle-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; p.shootAnimTimer = 0; p.meleeAnimT = 0; p.hurtFlashTimer = 0; p.wadeDepth = 0; }`],
      ['day-idle-E', 0.27, `() => { const p = window.game.player; p.aimAngle = 0; p.isMoving = false; }`],
      ['day-idle-W', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI; p.isMoving = false; }`],
      ['day-idle-N', 0.27, `() => { const p = window.game.player; p.aimAngle = -Math.PI/2; p.isMoving = false; }`],
      ['day-walk-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = true; }`],
      ['day-shoot-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.shootAnimTimer = 0.11; }`],
      ['day-shoot-E', 0.27, `() => { const p = window.game.player; p.aimAngle = 0; p.shootAnimTimer = 0.11; }`],
      ['day-shoot-N', 0.27, `() => { const p = window.game.player; p.aimAngle = -Math.PI/2; p.shootAnimTimer = 0.11; }`],
      ['day-melee-S-hit', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.meleeAnimDur = 0.28; p.meleeAnimT = 0.14; }`],
      ['day-hurt-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.hurtFlashTimer = 0.1; }`],
      ['day-dash-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isDashing = true; p.dashDuration = 0.18; p.dashTimer = 0.06; }`],
      ['day-throw-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.throwAnimT = 0.16; }`],
      ['day-interact-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.interactAnimT = 0.3; }`],
      ['dusk-idle-S', 0.52, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; p.shootAnimTimer = 0; p.meleeAnimT = 0; p.hurtFlashTimer = 0; p.isDashing = false; p.throwAnimT = 0; p.interactAnimT = 0; }`],
      ['night-idle-S', 0.7, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; }`],
      ['night-idle-E', 0.7, `() => { const p = window.game.player; p.aimAngle = 0; p.isMoving = false; }`],
      ['midnight-idle-S', 0.9, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; }`],
      ['night-shoot-S', 0.7, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.shootAnimTimer = 0.11; }`],
      ['day-wade-S', 0.27, `() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.wadeDepth = 1; p.isMoving = true; }`],
    ];
    for (const [name, t01, poseFn] of shots) {
      await setTime(t01);
      const before = await canvasHash();
      await setPose(eval(poseFn));
      await sleep(250);
      // giu pose: dat lai ngay truoc khi chup (game co the reset timer moi khung)
      await setPose(eval(poseFn));
      await waitCanvasChange(before);
      await crop(name);
      await page.evaluate(() => {
        const p = window.game.player;
        p.shootAnimTimer = 0; p.meleeAnimT = 0; p.hurtFlashTimer = 0;
        p.isDashing = false; p.throwAnimT = 0; p.interactAnimT = 0; p.wadeDepth = 0; p.isMoving = false;
      });
    }
    // doi chung vet do hong trai: an cho Muc di xa roi chup lai idle-S
    await setTime(0.27);
    await page.evaluate(() => { const g = window.game; g.dog.x = -9999; g.dog.y = -9999; });
    await setPose(eval(`() => { const p = window.game.player; p.aimAngle = Math.PI/2; p.isMoving = false; }`));
    await sleep(250);
    await crop('day-idle-S-nodog');
    await page.evaluate(() => { const g = window.game; const p = g.player; g.dog.x = p.x + 40; g.dog.y = p.y + 30; });
    // die: can than — dat chet + chup nhanh trong 0.6s
    await setTime(0.27);
    await page.evaluate(() => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2;
      p.isDead = true; p.deathAtMs = performance.now() - 250;
    });
    await sleep(120);
    await crop('day-die-S-mid');
    await page.evaluate(() => { const p = window.game.player; p.isDead = false; });
    // anh toan canh ngay + dem (khong crop)
    await setTime(0.27);
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, 'full-day.png') });
    await setTime(0.7);
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, 'full-night.png') });
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('MATRIX FAIL:', e); process.exit(1); });
