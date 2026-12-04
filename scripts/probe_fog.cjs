// Probe Y TUONG 8 — Suong mu buoi sang, trong game that.
//   1. dem SUONG -> binh minh roll suong chac chan (fogDay, banner chat,
//      the chuong, dayPill 'SUONG MU')
//   2. suong day: veil cao, spawn 2 Bong Suong (dem 2), sight 300
//   3. cho Truy Dau hien hinh Bong Suong o 400 (trong suong), khong hien
//      o 400 khi het suong (tam 300)
//   4. cau buoi suong: biteAt <= 4,2 (x0,7); khong suong thi co mau > 4,2
//   5. suong tan (t>=0.14): Bong Suong tan theo, fogAmount ~0, het nhan
// Anh: ~/workspace/pilot-previews/fog/fog-*.png
// Dung: node scripts/probe_fog.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'fog');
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
if (!chromium) { console.error('probe_fog: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function ok(msg) { console.log(`  OK: ${msg}`); }

async function startServer() {
  for (const port of [5274, 5275, 5276]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let up = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (r.ok) { up = true; break; }
      } catch { /* chua len */ }
    }
    if (!up) { proc.kill('SIGTERM'); continue; }
    // Chong nhiem cong: server phai phuc vu code suong (co morningFogAmount).
    try {
      const marker = await fetch(base + 'src/game.ts', { signal: AbortSignal.timeout(5000) }).then((r) => r.text());
      if (!marker.includes('morningFogAmount')) {
        console.log(`  server ${port} khong phuc vu code suong (nhiem cong?) — doi port khac.`);
        proc.kill('SIGTERM');
        continue;
      }
    } catch { proc.kill('SIGTERM'); continue; }
    return { proc, base };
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

async function waitFor(page, fn, timeoutMs, label, ...args) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await page.evaluate(fn, ...args)) return true; } catch { /* game chua san sang */ }
    await sleep(200);
  }
  fail(`het ${timeoutMs}ms cho: ${label}`);
  return false;
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: p });
  console.log(`  shot: ${p}`);
}

// Bam qua dialog mo (phuoc/khan/draft) + cho game ve PLAYING. Sau binh
// minh nguoi choi hay len cap nen game mo dialog chon perk (openPerkDraft,
// chung #perkDialog) va tam dung — phai bam qua thi gio moi chay tiep.
async function clearAllDialogs(page) {
  for (let i = 0; i < 10; i++) {
    const st = await page.evaluate(() => window.game.state);
    if (st === 'PLAYING') return true;
    await clearDuskDialogs(page);
    await sleep(500);
  }
  return (await page.evaluate(() => window.game.state)) === 'PLAYING';
}

// Bam qua chuoi dialog hoang hon (giong probe_bossnight / probe_dog).
async function clearDuskDialogs(page) {
  for (let i = 0; i < 8; i++) {
    const which = await page.evaluate(() => {
      const perk = document.querySelector('#perkDialog');
      if (perk && perk.open) return 'perk';
      const fp = document.querySelector('#framePickDialog');
      if (fp && !fp.hasAttribute('hidden') && getComputedStyle(fp).display !== 'none') return 'frame';
      return '';
    });
    if (!which) break;
    console.log(`  dusk dialog: ${which} (luot ${i + 1})`);
    await page.evaluate((w) => {
      const b = w === 'perk'
        ? document.querySelector('#perkDialog .perk-option-btn')
        : document.querySelector('#framePickDialog button');
      if (b) b.click();
    }, which);
    await sleep(1000);
  }
  return page.evaluate(() => window.game.state);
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

    if (!await waitFor(page, () => !!window.game, 30000, 'window.game')) throw new Error('no game');
    const deploy = await page.$('#deployBtn');
    if (!deploy) { fail('khong thay #deployBtn'); await shot(page, 'fog-0-nolobby'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    await waitChapterGone(page);
    await sleep(800);
    // Draft dau run (neu co) — bam qua nhu probe_dog, keo game dung sau dialog.
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
      await waitChapterGone(page);
    }

    // --- 1. Di toi hoang hon, CHO hoang hon tu chay (crossed 0.52) roi moi
    // qua dialog — dung sleep co dinh se lam nhay gio kich crossed(0.52)
    // muon (nhu lan probe truoc: hoang hon chay sau khi da dat SUONG, ghi
    // de thanh KHONG_TRANG + mo dialog phuoc lam game dung).
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const dusk = await waitFor(page, () => window.game.nightNumber >= 1, 30000, 'hoang hon (nightNumber>=1)');
    if (!dusk) throw new Error('khong toi hoang hon');
    await sleep(600);
    await clearDuskDialogs(page);
    await waitChapterGone(page);
    const nightN = await page.evaluate(() => {
      window.game.nightNumber = 2;
      window.game.nightOmens.event = 'SUONG';
      return window.game.nightNumber;
    });
    ok(`hoang hon xong, dat dem ${nightN} + diem SUONG`);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.94; });
    const dawned = await waitFor(page, () => window.game.fogDay === window.game.nightNumber, 20000, 'fogDay roll o binh minh');
    if (dawned) ok(`binh minh roll suong: fogDay=${await page.evaluate(() => window.game.fogDay)}`);
    await shot(page, 'fog-1-dawn-card');
    await waitChapterGone(page);
    // Len cap luc binh minh mo dialog chon perk -> bam qua de game chay tiep.
    if (!await clearAllDialogs(page)) fail('game khong ve PLAYING sau binh minh (dialog ket?)');
    await waitFor(page, () => window.game.dayCycle.time01 < 0.05, 20000, 'qua binh minh (t<0.05)');
    await sleep(500);

    const chatHasFog = await page.evaluate(() => {
      const el = document.querySelector('#chatLog');
      return el ? el.textContent.includes('sương mù dày đặc') : false;
    });
    if (chatHasFog) ok('chat log co banner suong buoi sang'); else fail('chat log khong thay banner suong');
    const pill = await page.evaluate(() => window.game.ui.dayPill);
    if (pill.includes('SƯƠNG MÙ')) ok(`dayPill: ${pill}`); else fail(`dayPill khong co SƯƠNG MÙ: ${pill}`);
    const clockHasFog = await page.evaluate(() => (window.game.ui.clockLabelFull || window.game.ui.clockLabel || '').includes('SƯƠNG MÙ'));
    if (clockHasFog) ok('clockLabel co SƯƠNG MÙ'); else fail('clockLabel khong co SƯƠNG MÙ');

    // --- 2. Suong day luc 5h: do day, Bong Suong, sight 300.
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.02; });
    const fogThick = await waitFor(page, () => window.game.morningFogAmount() > 0.9, 5000, 'suong day luc 5h');
    if (fogThick) ok(`fogAmount luc 5h = ${(await page.evaluate(() => window.game.morningFogAmount())).toFixed(2)}`);
    else fail(`fogAmount luc 5h thap: ${await page.evaluate(() => window.game.morningFogAmount())}`);
    const mistsSpawned = await waitFor(page, () => window.game.zombies.filter((z) => !z.isDead && z.type === 'MISTLING').length >= 2, 10000, 'Bong Suong phuc kich');
    const mists = await page.evaluate(() => window.game.zombies.filter((z) => !z.isDead && z.type === 'MISTLING').length);
    if (mistsSpawned) ok(`Bong Suong phuc kich: ${mists} con`); else fail(`Bong Suong it hon 2: ${mists}`);
    const sight = await page.evaluate(() => window.game.zombieSightRange());
    if (sight === 300) ok('tam quai trong suong = 300'); else fail(`tam quai trong suong = ${sight}, muon 300`);
    await shot(page, 'fog-2-thick');
    // Dich nguoi choi lai gan 1 Bong Suong de chup.
    const moved = await page.evaluate(() => {
      const m = window.game.zombies.find((z) => !z.isDead && z.type === 'MISTLING');
      if (!m) return false;
      window.game.player.x = m.x + 120;
      window.game.player.y = m.y + 60;
      window.game.camera.snapTo(window.game.player.x, window.game.player.y);
      return true;
    });
    await sleep(800);
    if (moved) await shot(page, 'fog-3-mistlings'); else fail('khong tim duoc Bong Suong de chup');

    // --- 3. Cho Truy Dau: hien hinh o 400 trong suong (tam 450), khong
    // hien o 400 khi het suong (tam 300). Tin hieu RIENG cua cho la
    // dogRevealCd nhay len 10 khi sua bao — den pin/tan cong cung hien
    // hinh Bong Suong (mistRevealedT) nen khong dung no de chung minh.
    await clearAllDialogs(page);
    await page.evaluate(() => {
      // Don sach Bong Suong suong de khoi nhieu phep thu.
      for (const z of window.game.zombies) if (z.type === 'MISTLING') z.isDead = true;
      window.game.fogMistlings = [];
      if (!window.game.meta.data.meta.dog.includes('MUC_TRUY_DAU')) window.game.meta.data.meta.dog.push('MUC_TRUY_DAU');
      window.game.dogRevealCd = 0;
    });
    const testId = await page.evaluate(() => {
      const z = window.game.debugSpawnZombie('MISTLING', 400);
      if (!z) return -1;
      const d = window.game.dog;
      const dx = z.x - d.x, dy = z.y - d.y, dist = Math.hypot(dx, dy) || 1;
      z.x = d.x + (dx / dist) * 400;
      z.y = d.y + (dy / dist) * 400;
      return z.id;
    });
    // Cho doi cho sua bao: tra ve {barked, dist} luc sua (dist = khoang
    // cach cho-Bong Suong luc do), hoac {barked:false} khi het gio.
    async function waitDogBark(timeoutMs) {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const s = await page.evaluate((id) => {
          const g = window.game;
          const z = g.zombies.find((q) => q.id === id);
          return {
            barked: g.dogRevealCd > 8,
            dist: z && !z.isDead ? Math.round(Math.hypot(z.x - g.dog.x, z.y - g.dog.y)) : -1,
            gone: !z || z.isDead,
          };
        }, testId);
        if (s.barked) return s;
        if (s.gone) return { barked: false, gone: true };
        await sleep(200);
      }
      return { barked: false, timeout: true };
    }
    if (testId < 0) fail('khong spawn duoc Bong Suong thu');
    else {
      const bark = await waitDogBark(10000);
      if (bark.barked) {
        ok(`cho Truy Dau sua bao Bong Suong o ${bark.dist} trong suong (tam 450)`);
        await shot(page, 'fog-6-dog-reveal');
      } else fail('cho khong sua bao Bong Suong o 400 trong suong');
      // Doi chung: het suong thi 400 nam ngoai tam 300. Bong Suong tu di
      // bo lai gan nen chi FAIL neu cho sua khi no con ngoai 300.
      await page.evaluate((id) => {
        const z = window.game.zombies.find((q) => q.id === id);
        if (z) { z.mistRevealedT = 0; }
        window.game.fogDay = -1;
        window.game.dogRevealCd = 0;
      }, testId);
      const bark2 = await waitDogBark(4000);
      if (!bark2.barked) ok('het suong: cho khong sua bao Bong Suong ngoai 300 sau 4s');
      else if (bark2.dist <= 300) ok(`het suong: cho sua khi Bong Suong da di vao ${bark2.dist} (trong tam 300) — dung`);
      else fail(`het suong: cho sua bao o ${bark2.dist} (> 300) — sai`);
      // Bat lai suong cho cac buoc sau.
      await page.evaluate(() => { window.game.debugForceFog(); window.game.dayCycle.time01 = 0.02; });
      await sleep(1500);
    }

    // --- 4. Cau buoi suong: biteAt <= 4,2 (x0,7); khong suong thi co mau > 4,2.
    const biteFog = await page.evaluate(() => {
      const f = window.game.fishing;
      let mx = 0;
      for (let k = 0; k < 20; k++) { f.startCast({ x: 100, y: 100 }, false, false, 0, false, true); mx = Math.max(mx, f.cast.biteAt); }
      return mx;
    });
    if (biteFog <= 4.2) ok(`cau buoi suong: max biteAt 20 mau = ${biteFog.toFixed(2)} (<= 4,2)`); else fail(`cau buoi suong: max biteAt = ${biteFog.toFixed(2)} > 4,2`);
    const biteClear = await page.evaluate(() => {
      const f = window.game.fishing;
      let mx = 0;
      for (let k = 0; k < 30; k++) { f.startCast({ x: 100, y: 100 }, false, false, 0, false, false); mx = Math.max(mx, f.cast.biteAt); }
      return mx;
    });
    if (biteClear > 4.2) ok(`khong suong: max biteAt 30 mau = ${biteClear.toFixed(2)} (> 4,2, dung)`); else fail(`khong suong ma max biteAt chi ${biteClear.toFixed(2)} — mau chua du lon de phan biet`);

    // --- 5. Suong tan: t=0.10 mo dan, t>=0.14 Bong Suong tan, het nhan.
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.10; });
    await sleep(1000);
    const amtMid = await page.evaluate(() => window.game.morningFogAmount());
    if (amtMid > 0.05 && amtMid < 0.4) ok(`suong dang tan luc 7h30: ${amtMid.toFixed(2)}`); else fail(`suong luc 7h30 bat thuong: ${amtMid}`);
    await shot(page, 'fog-4-lifting');
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.15; });
    const dissolved = await waitFor(page, () => window.game.fogMistlings.length === 0, 10000, 'Bong Suong tan theo nang');
    const amtEnd = await page.evaluate(() => window.game.morningFogAmount());
    if (dissolved) ok('Bong Suong suong da tan theo nang'); else fail('Bong Suong suong chua tan');
    if (amtEnd === 0) ok('fogAmount = 0 sau 8:30'); else fail(`fogAmount sau 8:30 = ${amtEnd}`);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.20; });
    await sleep(800);
    await shot(page, 'fog-5-clear');
    const pillClear = await page.evaluate(() => window.game.ui.dayPill);
    if (!pillClear.includes('SƯƠNG MÙ')) ok(`het suong, dayPill: ${pillClear}`); else fail(`het suong ma dayPill van SƯƠNG MÙ: ${pillClear}`);

    console.log(failures.length === 0 ? 'probe_fog: ALL OK' : `probe_fog: ${failures.length} FAIL`);
    process.exitCode = failures.length === 0 ? 0 : 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error('probe_fog: ERROR', e); process.exit(1); });
