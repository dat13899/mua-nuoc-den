// Probe: folkId 1 ve bang gi trong game? An het nguoi khac, chi de folk1.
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
  try { chromium = require(p).chromium; break; } catch {}
}
async function main() {
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5261', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const base = 'http://localhost:5261/';
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try { const r = await fetch(base, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
  }
  let browser;
  try {
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.goto(base, { waitUntil: 'load', timeout: 60000 });
    let ok = false;
    for (let i = 0; i < 12; i++) {
      try { ok = await page.evaluate(() => !!window.game); } catch {}
      if (ok) break;
      await sleep(5000);
    }
    if (!ok) { console.log('no window.game'); process.exitCode = 1; return; }
    await sleep(2000);
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      g.state = 'PLAYING';
      for (const sel of ['#chapterCard', '.dialog', '#dialogBox', '#introCard']) {
        document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; });
      }
    });
    await sleep(12000);
    await page.evaluate(() => {
      const g = window.game;
      g.state = 'PLAYING';
      g.dayCycle.time01 = 0.27; g.prevDayTime = 0.27;
    });
    // Preload tat ca sheet NPC v12 (drawPerson load luoi — phai cho anh san
    // roi moi chup, khong thi khung dau rot ve bake path).
    await page.evaluate(async () => {
      const keys = ['anh_sau', 'co_ba', 'bac_tam', 'chi_tu', 'ong_ba', 'ba_hai', 'chu_bay', 'di_ut', 'ba_ngoai', 'ba_tu', 'chu_sau'];
      const urls = keys.map((k) => `/assets/pixel/npc_${k}_v12.png`);
      urls.push('/assets/pixel/npc_roles_v12.png', '/assets/pixel/npc_girl_v12.png', '/assets/pixel/npc_crowd_v12.png');
      await Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = u; })));
    });
    console.log('preload xong');
    const info = await page.evaluate(() => {
      const g = window.game;
      const f1 = g.people.find((p) => p.folkId === 1);
      return {
        f1: f1 ? { x: Math.round(f1.x), y: Math.round(f1.y), role: f1.folkRole, act: f1.act, look: f1.look_, folkId: f1.folkId } : null,
        // kiem tra anh named co load duoc khong (fetch truc tiep)
        peopleAtSameSpot: g.people.filter((p) => f1 && Math.abs(p.x - f1.x) < 5 && Math.abs(p.y - f1.y) < 5).map((p) => ({ folkId: p.folkId, job: p.job, role: p.folkRole, woman: p.look_.woman, shirt: p.look_.shirt })),
      };
    });
    console.log(JSON.stringify(info, null, 1));
    const imgOk = await page.evaluate(async () => {
      const res = await fetch('/assets/pixel/npc_anh_sau_v12.png');
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(28, 40, 8, 8).data;
      return { status: res.status, bytes: blob.size, px: [d[0], d[1], d[2], d[3]] };
    });
    console.log('anh_sau png fetch:', JSON.stringify(imgOk));
    // An het nguoi khac, giu folk1 dung yen giua san
    await page.evaluate(() => {
      const g = window.game;
      const f1 = g.people.find((p) => p.folkId === 1);
      for (const p of g.people) {
        if (p !== f1) { p.x = -9999; p.y = -9999; p.jx = -9999; p.jy = -9999; p.wx = -9999; p.wy = -9999; }
      }
      g.dog.x = -9999; g.dog.y = -9999;
      const p = g.player;
      p.x = f1.x + 95; p.y = f1.y + 25;
      g.camera.snapTo(p.x, p.y);
      f1.act = 'IDLE'; f1.actT = 30; f1.moving = false; f1.face = 1; f1.look = 0;
      f1.wx = f1.x; f1.wy = f1.y;
    });
    await sleep(1500);
    const data = await page.evaluate(() => {
      const g = window.game;
      const sc = g.glCompositor.sceneCanvas;
      const v = g.people.find((p) => p.folkId === 1);
      const cam = g.camera;
      const cx = sc.width / 2 + (v.x - cam.x);
      const cy = sc.height / 2 + (v.y - cam.y);
      const s = 220;
      const c = document.createElement('canvas');
      c.width = s * 3; c.height = s * 3;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sc, cx - s / 2, cy - s / 2 - 26, s, s, 0, 0, s * 3, s * 3);
      return c.toDataURL('image/png');
    });
    fs.writeFileSync(path.join(OUT, 'probe-folk1-alone.png'), Buffer.from(data.split(',')[1], 'base64'));
    console.log('shot: probe-folk1-alone');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('PROBE FAIL:', e); process.exit(1); });
