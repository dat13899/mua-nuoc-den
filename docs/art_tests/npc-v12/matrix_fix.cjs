// Shoot bo sung NPC v12: tach rieng tung nguoi (khong chong nhau), kiem tra
// girl sheet + fetch ba_tu/chu_sau. Dung: node docs/art_tests/npc-v12/matrix_fix.cjs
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
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5262', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const base = 'http://localhost:5262/';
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
      g.dayCycle.time01 = 0.27; g.prevDayTime = 0.27;
      for (const sel of ['#chapterCard', '.dialog', '#dialogBox', '#introCard']) {
        document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; });
      }
    });
    await sleep(12000);
    await page.evaluate(() => { window.game.state = 'PLAYING'; });
    const fetchStatus = await page.evaluate(async () => {
      const urls = ['npc_ba_tu_v12.png', 'npc_chu_sau_v12.png', 'npc_ba_ngoai_v12.png', 'npc_chu_bay_v12.png', 'npc_co_ba_v12.png', 'npc_girl_v12.png', 'npc_roles_v12.png'];
      const out = {};
      for (const u of urls) {
        const r = await fetch('/assets/pixel/' + u);
        out[u] = r.status;
      }
      return out;
    });
    console.log('fetch:', JSON.stringify(fetchStatus));
    await page.evaluate(async () => {
      const keys = ['anh_sau', 'co_ba', 'bac_tam', 'chi_tu', 'ong_ba', 'ba_hai', 'chu_bay', 'di_ut'];
      const urls = keys.map((k) => `/assets/pixel/npc_${k}_v12.png`);
      urls.push('/assets/pixel/npc_roles_v12.png', '/assets/pixel/npc_girl_v12.png');
      await Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = u; })));
    });
    const canvasHash = () => page.evaluate(() => {
      const sc = window.game.glCompositor.sceneCanvas;
      const c = document.createElement('canvas');
      c.width = 100; c.height = 100;
      c.getContext('2d').drawImage(sc, sc.width / 2 - 50, sc.height / 2 - 50, 100, 100, 0, 0, 100, 100);
      return c.toDataURL('image/png').slice(200, 260);
    });
    const waitChange = async (prev, tries = 15) => {
      for (let i = 0; i < tries; i++) {
        await sleep(200);
        const h = await canvasHash();
        if (h !== prev) return h;
      }
      return prev;
    };
    const cropFolk = async (name, folkId) => {
      const data = await page.evaluate((folkId) => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const v = g.people.find((p) => p.folkId === folkId);
        if (!v) return null;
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
      }, folkId);
      if (!data) { console.log('  crop FAIL:', name); return; }
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      console.log('  shot:', name);
    };
    // Dat 1 nguoi ra cho co trong (cach san 150, tranh cay), an het nguoi khac + cho.
    const isolate = async (name, folkId, pose) => {
      const before = await canvasHash();
      await page.evaluate(({ folkId, pose }) => {
        const g = window.game;
        const vg = g.terrain.delta.village;
        const target = g.people.find((p) => p.folkId === folkId);
        for (const p of g.people) {
          if (p !== target) { p.x = -9999; p.y = -9999; p.jx = -9999; p.jy = -9999; p.wx = -9999; p.wy = -9999; }
        }
        g.dog.x = -9999; g.dog.y = -9999;
        target.x = vg.x + 150; target.y = vg.y - 120;
        target.state = 'OUT';
        target.act = pose.act; target.actT = 30;
        target.face = pose.face ?? 1; target.look = 0; target.moving = false;
        target.walkT = pose.walkT ?? 0;
        if (pose.wx === 'W') { target.wx = target.x - 300; target.wy = target.y; target.moving = true; }
        else { target.wx = target.x; target.wy = target.y; }
        const p = g.player;
        p.x = target.x + 95; p.y = target.y + 25;
        g.camera.snapTo(p.x, p.y);
      }, { folkId, pose });
      await sleep(400);
      let h = await waitChange(before);
      h = await waitChange(h);
      await page.evaluate(({ folkId, pose }) => {
        const g = window.game;
        const v = g.people.find((p) => p.folkId === folkId);
        if (!v) return;
        v.state = 'OUT'; v.act = pose.act; v.actT = 30;
        v.moving = pose.wx === 'W'; v.face = pose.face ?? 1;
      }, { folkId, pose });
      await sleep(150);
      await cropFolk(name, folkId);
    };
    await isolate('fix-idle-chu_bay', 7, { act: 'IDLE' });
    await isolate('fix-idle-co_ba', 2, { act: 'IDLE' });
    await isolate('fix-walk-W-co_ba', 2, { act: 'WALK', wx: 'W', face: -1, walkT: 2.2 });
    // Roles/girl: dung folkId khac nhau cho moi shot (tranh bug tim folkId 1 lan 2)
    const forced = async (name, folkId, role, woman) => {
      const before = await canvasHash();
      await page.evaluate(({ folkId, role, woman }) => {
        const g = window.game;
        const vg = g.terrain.delta.village;
        const target = g.people.find((p) => p.folkId === folkId);
        for (const p of g.people) {
          if (p !== target) { p.x = -9999; p.y = -9999; p.jx = -9999; p.jy = -9999; p.wx = -9999; p.wy = -9999; }
        }
        g.dog.x = -9999; g.dog.y = -9999;
        target.folkId = undefined;
        target.folkRole = role;
        target.look_.woman = woman;
        target.x = vg.x + 150; target.y = vg.y - 120;
        target.state = 'OUT'; target.act = 'IDLE'; target.actT = 30;
        target.moving = false; target.face = 1; target.look = 0;
        target.wx = target.x; target.wy = target.y;
        const p = g.player;
        p.x = target.x + 95; p.y = target.y + 25;
        g.camera.snapTo(p.x, p.y);
      }, { folkId, role, woman });
      await sleep(400);
      let h = await waitChange(before);
      h = await waitChange(h);
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        // target la dan duy nhat khong bi day ve -9999 (dan cu da set
        // undefined o shot truoc cung thoa folkId===undefined nen khong
        // duoc find theo folkId).
        const v = g.people.find((p) => p.folkRole && p.x > -100);
        if (!v) return null;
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
      if (!data) { console.log('  crop FAIL:', name); return; }
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      console.log('  shot:', name);
    };
    await forced('fix-roles-guard', 3, 'CANH_GAC', false);
    await forced('fix-girl-farmer', 4, 'NONG_DAN', true);
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('FIX FAIL:', e); process.exit(1); });
