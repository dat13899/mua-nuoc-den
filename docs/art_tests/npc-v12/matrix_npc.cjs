// Ma tran kiem NPC v12 trong game that (README 14.3) — headless.
// Dung: node docs/art_tests/npc-v12/matrix_npc.cjs
// Anh ra: docs/art_tests/npc-v12/matrix/<ten>.png (crop sceneCanvas quanh NPC, x3)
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
  // Spawn vite TRUC TIEP (khong npm run dev — tranh pkill rong cua agent khac).
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5260', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const base = 'http://localhost:5260/';
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try {
      const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
      if (r.ok) return { proc, base };
    } catch { /* chua len */ }
  }
  proc.kill('SIGTERM');
  throw new Error('khong khoi dong duoc vite 5260');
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
    let gameReady = false;
    for (let i = 0; i < 12; i++) {
      try { gameReady = await page.evaluate(() => !!window.game); } catch { gameReady = false; }
      if (gameReady) break;
      await sleep(5000);
    }
    if (!gameReady) { console.log('start: no window.game sau 60s'); process.exitCode = 1; return; }
    await sleep(2000);
    const ready = await page.evaluate(() => {
      const g = window.game;
      if (!g) return 'no window.game';
      try { g.startNewRun('VANGUARD', 'NORMAL'); } catch (e) { return 'startNewRun loi: ' + e; }
      return 'ok';
    });
    console.log('start:', ready);
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      if (!g) return;
      g.state = 'PLAYING';
      for (const sel of ['#chapterCard', '.dialog', '#dialogBox', '#introCard']) {
        document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; });
      }
    });
    await sleep(16000);
    await page.evaluate(() => { const g = window.game; g.state = 'PLAYING'; });

    const info = await page.evaluate(() => {
      const g = window.game;
      const folks = g.people.filter((p) => p.folkId !== undefined).map((p) => ({ folkId: p.folkId, role: p.folkRole, x: Math.round(p.x), y: Math.round(p.y), woman: p.look_.woman }));
      return { people: g.people.length, folks, village: g.terrain?.delta?.village ?? null, zombies: g.zombies.length };
    });
    console.log('people:', info.people, 'folks:', JSON.stringify(info.folks), 'zombies:', info.zombies, 'village:', JSON.stringify(info.village));

    // Preload tat ca sheet NPC v12 (drawPerson load luoi — phai cho anh san
    // roi moi chup, khong thi khung dau rot ve bake path).
    await page.evaluate(async () => {
      const keys = ['anh_sau', 'co_ba', 'bac_tam', 'chi_tu', 'ong_ba', 'ba_hai', 'chu_bay', 'di_ut', 'ba_ngoai', 'ba_tu', 'chu_sau'];
      const urls = keys.map((k) => `/assets/pixel/npc_${k}_v12.png`);
      urls.push('/assets/pixel/npc_roles_v12.png', '/assets/pixel/npc_girl_v12.png', '/assets/pixel/npc_crowd_v12.png');
      await Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = res; im.src = u; })));
    });
    console.log('preload xong');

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
    const setTime = (t01) => page.evaluate((t) => {
      const g = window.game;
      g.dayCycle.time01 = t; g.prevDayTime = t;
    }, t01);
    const setWeather = (v) => page.evaluate((x) => { window.game.weather.intensity = x; }, v);

    // Dat player cach NPC ~90 don vi, snap camera ve player, dat pose cho NPC,
    // roi crop quanh vi tri THAT cua NPC (doc live trong page).
    const shotFolk = async (name, folkId, pose) => {
      const before = await canvasHash();
      await page.evaluate(({ folkId, pose }) => {
        const g = window.game;
        const v = g.people.find((p) => p.folkId === folkId);
        if (!v) return;
        // moveTo plaza: dem dan khong lam viec se ve nha — keo ra san lang
        // cho xa cua de giu duoc vai khung hinh.
        if (pose.moveTo === 'plaza') {
          const vg = g.terrain.delta.village;
          v.x = vg.x; v.y = vg.y + 40;
        }
        const p = g.player;
        p.x = v.x + 95; p.y = v.y + 25;
        g.camera.snapTo(p.x, p.y);
        v.state = 'OUT';
        v.moving = false;
        v.act = pose.act; v.actT = pose.actT ?? 8;
        v.face = pose.face ?? 1;
        v.look = pose.look ?? 0;
        v.walkT = pose.walkT ?? 0;
        if (pose.wx === 'E') { v.wx = v.x + 300; v.wy = v.y; v.moving = true; }
        else if (pose.wx === 'W') { v.wx = v.x - 300; v.wy = v.y; v.moving = true; }
        else { v.wx = v.x; v.wy = v.y; }
      }, { folkId, pose });
      await sleep(350);
      // Doi 2 khung hinh: khung 1 co the la fallback (anh named vua bat dau
      // load trong drawPerson), khung 2 moi chac anh named da complete.
      let h = await waitCanvasChange(before);
      h = await waitCanvasChange(h);
      // dat lai pose (update co the doi act) roi crop ngay
      await page.evaluate(({ folkId, pose }) => {
        const g = window.game;
        const v = g.people.find((p) => p.folkId === folkId);
        if (!v) return;
        v.state = 'OUT';
        v.act = pose.act; v.actT = pose.actT ?? 8;
        v.moving = (pose.wx === 'E' || pose.wx === 'W');
        v.face = pose.face ?? 1;
        v.look = pose.look ?? 0;
      }, { folkId, pose });
      await sleep(120);
      const data = await page.evaluate((folkId) => {
        const g = window.game;
        const sc = g.glCompositor ? g.glCompositor.sceneCanvas : null;
        if (!sc) return null;
        const v = g.people.find((p) => p.folkId === folkId);
        if (!v) return null;
        const cam = g.camera;
        const zoom = cam.zoom || 1;
        const cx = sc.width / 2 + (v.x - cam.x) * zoom;
        const cy = sc.height / 2 + (v.y - cam.y) * zoom;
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

    const NAMES = { 1: 'anh_sau', 2: 'co_ba', 3: 'bac_tam', 4: 'chi_tu', 5: 'ong_ba', 6: 'ba_hai', 7: 'chu_bay', 8: 'di_ut' };
    // 1. Idle ngay, S, ca 8 dan ten (phai biet nhau ngay)
    await setTime(0.27); await setWeather(0);
    for (let id = 1; id <= 8; id++) {
      await shotFolk(`day-idle-${NAMES[id]}`, id, { act: 'IDLE' });
    }
    // 2. Walk E (Anh Sau) + walk W (Co Ba, kiem lat guong)
    await shotFolk('day-walk-E-anh_sau', 1, { act: 'WALK', wx: 'E', walkT: 1.2 });
    await shotFolk('day-walk-W-co_ba', 2, { act: 'WALK', wx: 'W', face: -1 });
    // 3. Talk S (Chi Tu), Wave S (Di Ut), Work E (Bac Tam), Idle N (Ong Ba, look=-1)
    await shotFolk('day-talk-S-chi_tu', 4, { act: 'TALK' });
    await shotFolk('day-wave-S-di_ut', 8, { act: 'WAVE' });
    await shotFolk('day-work-E-bac_tam', 3, { act: 'WORK' });
    await shotFolk('day-idle-N-ong_ba', 5, { act: 'IDLE', look: -1 });
    // 4. Hoang hon + dem (Chu Sau — den long; keo ra san lang vi dem dan ve nha)
    await setTime(0.52);
    await shotFolk('dusk-idle-ba_hai', 6, { act: 'IDLE' });
    await setTime(0.75);
    await shotFolk('night-idle-chu_sau', 7, { act: 'IDLE', moveTo: 'plaza' });
    await shotFolk('night-idle-anh_sau', 1, { act: 'IDLE', moveTo: 'plaza' });
    // 5. Mua (Co Ba)
    await setTime(0.27); await setWeather(0.9);
    await shotFolk('day-rain-idle-co_ba', 2, { act: 'IDLE' });
    await setWeather(0);

    // 6. Roles/girl v12 (chi ve khi folkId bi go — test-only, doi trong page):
    //    Canh gac nam -> roles; Nong dan nu -> girl.
    const shotForced = async (name, setup) => {
      const before = await canvasHash();
      await page.evaluate((setup) => {
        const g = window.game;
        const v = g.people.find((p) => p.folkId === 1);
        if (!v) return;
        const p = g.player;
        p.x = v.x + 95; p.y = v.y + 25;
        g.camera.snapTo(p.x, p.y);
        v.folkId = undefined;
        v.folkRole = setup.role;
        v.look_.woman = setup.woman;
        v.act = 'IDLE'; v.actT = 8; v.moving = false; v.face = 1; v.look = 0;
      }, setup);
      await sleep(350);
      let h2 = await waitCanvasChange(before);
      h2 = await waitCanvasChange(h2);
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const v = g.people.find((p) => p.folkRole && p.folkId === undefined);
        if (!v) return null;
        const cam = g.camera;
        const zoom = cam.zoom || 1;
        const cx = sc.width / 2 + (v.x - cam.x) * zoom;
        const cy = sc.height / 2 + (v.y - cam.y) * zoom;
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
    await shotForced('day-roles-guard', { role: 'CANH_GAC', woman: false });
    await shotForced('day-girl-farmer', { role: 'NONG_DAN', woman: true });

    // 7. Dam dong (mat crowd) — crop rong quanh san lang
    const wideShot = async (name, t01) => {
      await setTime(t01);
      const before = await canvasHash();
      await page.evaluate(() => {
        const g = window.game;
        const v = g.terrain.delta.village;
        const p = g.player;
        p.x = v.x; p.y = v.y + 40;
        g.camera.snapTo(p.x, p.y);
      });
      await sleep(400);
      await waitCanvasChange(before);
      await sleep(600);
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const s = 480;
        const c = document.createElement('canvas');
        c.width = s * 2; c.height = Math.floor(s * 0.6) * 2;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, sc.width / 2 - s / 2, sc.height / 2 - s * 0.3, s, s * 0.6, 0, 0, s * 2, s * 0.6 * 2);
        return c.toDataURL('image/png');
      });
      if (!data) { console.log('  wide FAIL:', name); return; }
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      console.log('  shot:', name);
    };
    await wideShot('day-plaza-wide', 0.27);
    await wideShot('night-plaza-wide', 0.75);
    // anh toan canh
    await setTime(0.27);
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, 'full-day.png') });
    await setTime(0.75);
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, 'full-night.png') });
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('MATRIX FAIL:', e); process.exit(1); });
