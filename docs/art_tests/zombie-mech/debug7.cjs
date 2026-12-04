// Debug 7: quet pixel scene canvas quanh zombie — dem pixel mau khien (#6a5a3a)
// o phia truoc SHIELDER va pixel vang (#ffd27a) o sau lung SHELLBACK.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5277';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch {}
}
async function main() {
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING'; g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
    });
    await sleep(2000);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    // Dem pixel co mau gan voi mau cho truoc trong hinh chu nhat quanh zombie.
    const scan = (zx, zy, r, g, b, tol, x0, y0, x1, y1) => ev((a) => {
      const gm = window.game; const sc = gm.glCompositor.sceneCanvas;
      const ctx = sc.getContext('2d');
      // Zombie o giua scene; toa do scene = (sc.w/2 + (wx - px), sc.h/2 + (wy - py)).
      const cx = Math.floor(sc.width / 2 + (a.zx - gm.player.x));
      const cy = Math.floor(sc.height / 2 + (a.zy - gm.player.y));
      const img = ctx.getImageData(cx + a.x0, cy + a.y0, a.x1 - a.x0, a.y1 - a.y0).data;
      let n = 0; const pts = [];
      for (let y = 0; y < a.y1 - a.y0; y++) {
        for (let x = 0; x < a.x1 - a.x0; x++) {
          const i = (y * (a.x1 - a.x0) + x) * 4;
          const dr = img[i] - a.r, dg = img[i + 1] - a.g, db = img[i + 2] - a.b;
          if (dr * dr + dg * dg + db * db <= a.tol * a.tol) { n++; if (pts.length < 12) pts.push([x + a.x0, y + a.y0]); }
        }
      }
      return { count: n, samplePts: pts };
    }, { zx, zy, r, g, b, tol, x0, y0, x1, y1 });

    // SHIELDER quay ve nguoi choi (ben trai): khien #6a5a3a nam o phia truoc (x < 0).
    let sh = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('SHIELDER', 200); z.x = g.player.x + 150; z.y = g.player.y; z.angle = Math.PI; return { id: z.id, x: z.x, y: z.y }; });
    await sleep(600);
    await ev(() => { const g = window.game; g.state = 'PAUSED'; g.menuDirty = true; });
    await sleep(400);
    let shLive = await ev((id) => { const g = window.game; const z = g.zombies.find((zz) => zz.id === id); return z ? { x: z.x, y: z.y } : null; }, sh.id);
    // Quet nua trai (truoc mat) va nua phai (sau lung) quanh zombie, y -60..0.
    const shFront = await scan(shLive.x, shLive.y, 0x6a, 0x5a, 0x3a, 40, -40, -60, 0, 0);
    const shBack = await scan(shLive.x, shLive.y, 0x6a, 0x5a, 0x3a, 40, 0, -60, 40, 0);
    console.log('SHIELDER khien #6a5a3a — truoc (trai):', JSON.stringify(shFront), 'sau (phai):', JSON.stringify(shBack));
    await ev(() => { const g = window.game; g.state = 'PLAYING'; });

    // SHELLBACK quay lung ve nguoi choi (mat ve +x): diem yeu #ffd27a o sau lung (x < 0).
    let sb = await ev(() => { const g = window.game; g.zombies.length = 0; const z = g.debugSpawnZombie('SHELLBACK', 200); z.x = g.player.x + 150; z.y = g.player.y; z.angle = 0; return { id: z.id, x: z.x, y: z.y }; });
    await sleep(600);
    // Diem yeu nhap nhay theo animClock — quet 6 lan cach nhau 150ms, lay max.
    let best = { count: 0 };
    for (let k = 0; k < 6; k++) {
      await ev(() => { const g = window.game; g.state = 'PAUSED'; g.menuDirty = true; });
      await sleep(250);
      let sbLive = await ev((id) => { const g = window.game; const z = g.zombies.find((zz) => zz.id === id); return z ? { x: z.x, y: z.y } : null; }, sb.id);
      const r = await scan(sbLive.x, sbLive.y, 0xff, 0xd2, 0x7a, 60, -40, -60, 0, 0);
      if (r.count > best.count) best = r;
      await ev(() => { const g = window.game; g.state = 'PLAYING'; });
      await sleep(150);
    }
    console.log('SHELLBACK diem yeu #ffd27a — sau lung (trai), max 6 lan quet:', JSON.stringify(best));
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
