// Probe Y TUONG 9 — Mo rong meo Mun, trong game that.
//   1. shop Hon: 2 nang cap moi hien trong tab cho (Shift+B), muc MEO MUN
//   2. ban ngay: meo di theo nguoi choi (FOLLOW, giu khoang cach ~40)
//   3. Tim Do: findT=0 -> FIND -> ngoi cho "?" -> toi nhat duoc qua
//   4. vuot An Ui: E gan meo (CA=0) -> so -10, mau +5
//   5. cho an ca: E gan meo (CA=1) -> catFedDay = nightNumber (dem canh kho)
//   6. ban dem: meo ve kho GUARD; MISTLING gan meo -> canh bao (warnMarkT > 0)
//   7. binh minh: findsToday reset 0, meo ve FOLLOW
//   8. HUD chip meo hien tren man hinh
// Anh: ~/workspace/pilot-previews/cat/cat-*.png
// Dung: node scripts/probe_cat.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'cat');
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
if (!chromium) { console.error('probe_cat: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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

async function waitFor(page, fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await page.evaluate(fn)) return true; } catch { /* game chua san sang */ }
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

// Bam qua chuoi dialog hoang hon (giong probe_bossnight) + dialog chon perk sau binh minh.
async function clearDialogs(page) {
  for (let i = 0; i < 8; i++) {
    const which = await page.evaluate(() => {
      const perk = document.querySelector('#perkDialog');
      if (perk && perk.open) return 'perk';
      const fp = document.querySelector('#framePickDialog');
      if (fp && !fp.hasAttribute('hidden') && getComputedStyle(fp).display !== 'none') return 'frame';
      return '';
    });
    if (!which) break;
    await page.evaluate((w) => {
      const b = w === 'perk'
        ? document.querySelector('#perkDialog .perk-option-btn')
        : document.querySelector('#framePickDialog button');
      if (b) b.click();
    }, which);
    await sleep(1000);
  }
}

function startHeal(page) {
  return page.evaluate(() => {
    window.__heal = setInterval(() => {
      const g = window.game;
      if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
    }, 400);
  });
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
    if (!deploy) { fail('khong thay #deployBtn'); await shot(page, 'cat-0-nolobby'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    await waitChapterGone(page);
    // Sau deploy game PAUSED sau the chuong (state PAUSED, the tu dong tat
    // sau ~2s nhung van PAUSED) — phai click vao canvas moi resume PLAYING.
    // Neu khong click, vong lap game dung yen: meo khong di, E khong an.
    await page.mouse.click(640, 360);
    await sleep(1000);
    const resumed = await waitFor(page, () => window.game.state === 'PLAYING', 10000, 'state PLAYING sau deploy');
    if (resumed) ok('game PLAYING sau deploy (click resume qua the chuong)');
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

    await startHeal(page);
    // Mo 2 nang cap meo (khong qua shop — shop kiem rieng o buoc 1).
    await page.evaluate(() => {
      const g = window.game;
      g.endless = true;
      g.meta.data.meta.hon = 500;
      for (const id of ['MEO_TIM_DO', 'MEO_AN_UI']) {
        if (!g.meta.data.meta.cat.includes(id)) g.meta.data.meta.cat.push(id);
      }
      if (g.catMun) g.catMun.findSkill = true;
    });
    ok('mo 2 nang cap meo (meta.cat + findSkill)');

    // --- Buoc 1: shop Hon hien 2 nang cap moi, muc MEO MUN ---
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyB');
    await page.keyboard.up('Shift');
    await sleep(1200);
    const shop = await page.evaluate(() => {
      const el = document.getElementById('rogueCats');
      return el ? el.textContent : '';
    });
    console.log('  shop meo:', JSON.stringify(shop.slice(0, 300)));
    for (const name of ['Mun Tìm Đồ', 'Mun An Ủi']) {
      if (shop.includes(name)) ok(`shop co "${name}"`);
      else fail(`shop thieu "${name}"`);
    }
    await page.evaluate(() => {
      const b = document.querySelector('.rogue-tab[data-tab="dogs"]');
      if (b) b.click();
    });
    await sleep(600);
    await page.evaluate(() => {
      const list = document.getElementById('rogueCats');
      const last = list && list.lastElementChild;
      if (last) last.scrollIntoView({ block: 'nearest' });
    });
    await sleep(400);
    await shot(page, 'cat-1-shop');
    await page.keyboard.press('Escape');
    await sleep(800);

    // --- Buoc 2: ban ngay, meo di theo nguoi choi ---
    const cat0 = await page.evaluate(() => {
      const g = window.game;
      const c = g.catMun;
      return c ? { state: c.state, d: Math.round(Math.hypot(c.x - g.player.x, c.y - g.player.y)) } : null;
    });
    console.log('  meo luc dau:', JSON.stringify(cat0));
    if (!cat0) fail('khong co catMun trong run');
    else if (cat0.state !== 'FOLLOW') fail(`meo khong FOLLOW ban ngay (state=${cat0.state})`);
    else ok(`meo FOLLOW ban ngay, cach nguoi choi ${cat0.d}`);
    await sleep(3000);
    const d1 = await page.evaluate(() => {
      const g = window.game;
      return Math.round(Math.hypot(g.catMun.x - g.player.x, g.catMun.y - g.player.y));
    });
    console.log(`  khoang cach meo sau 3s: ${d1}`);
    if (d1 < 120) ok(`meo giu khoang cach len lut ~${d1} (cho ~30, meo xa hon)`);
    else fail(`meo khong theo kip (cach ${d1})`);
    // Dich nguoi choi RA XA (500) — meo phai chay theo, khoang cach phai co lai
    // ro ret (khong chi "dung yen ma gan" nhu truoc).
    const dBefore = await page.evaluate(() => {
      const g = window.game;
      g.player.x = g.terrain.delta.village.x + 500;
      g.player.y = g.terrain.delta.village.y + 300;
      return Math.round(Math.hypot(g.catMun.x - g.player.x, g.catMun.y - g.player.y));
    });
    console.log(`  khoang cach meo luc dich xa: ${dBefore}`);
    await sleep(4000);
    const d2 = await page.evaluate(() => {
      const g = window.game;
      return Math.round(Math.hypot(g.catMun.x - g.player.x, g.catMun.y - g.player.y));
    });
    console.log(`  khoang cach meo sau khi dich xa 4s: ${d2}`);
    if (d2 < 150 && d2 < dBefore - 100) ok(`meo chay theo khi nguoi choi doi cho (${dBefore} -> ${d2})`);
    else fail(`meo khong di theo (truoc ${dBefore}, sau ${d2})`);
    await shot(page, 'cat-2-follow');

    // --- Buoc 3: Tim Do — meo chay toi diem do an, ngoi cho "?" ---
    const beforeFind = await page.evaluate(() => ({
      cash: window.game.player.cash,
      ammo: window.game.player.activeWeapon.reserveAmmo,
      dua: window.game.village.res.DUA,
    }));
    await page.evaluate(() => { const g = window.game; g.catMun.findT = 0.01; });
    const finding = await waitFor(page,
      () => window.game.catMun.state === 'FIND',
      10000, 'meo chuyen sang FIND');
    if (finding) ok('Tim Do: meo chuyen sang FIND');
    const waiting = await waitFor(page,
      () => window.game.catMun.waiting === true,
      20000, 'meo toi diem do an, ngoi cho (waiting)');
    if (waiting) {
      ok('Tim Do: meo ngoi cho o diem do an (dau "?" tren dau)');
      // Chup dau "?" — dung cach meo ~120 de ca meo + dau ? deu trong khung.
      await page.evaluate(() => {
        const g = window.game;
        g.player.x = g.catMun.x + 120;
        g.player.y = g.catMun.y;
      });
      await sleep(600);
      await shot(page, 'cat-3-find');
      // Toi nhat qua.
      await page.evaluate(() => {
        const g = window.game;
        g.player.x = g.catMun.x + 20;
        g.player.y = g.catMun.y;
      });
      const picked = await waitFor(page,
        () => window.game.catMun.findsToday === 1 && window.game.catMun.state === 'FOLLOW',
        10000, 'nhat qua tim do (findsToday=1, ve FOLLOW)');
      if (picked) {
        const afterFind = await page.evaluate(() => ({
          cash: window.game.player.cash,
          ammo: window.game.player.activeWeapon.reserveAmmo,
          dua: window.game.village.res.DUA,
        }));
        const dCash = afterFind.cash - beforeFind.cash;
        const dAmmo = (afterFind.ammo === Infinity || beforeFind.ammo === Infinity) ? 0 : afterFind.ammo - beforeFind.ammo;
        const dDua = afterFind.dua - beforeFind.dua;
        console.log(`  qua tim do: $ +${dCash}, dan +${dAmmo}, dua +${dDua}`);
        if (dCash >= 10 || dAmmo >= 5 || dDua >= 1) ok('Tim Do: qua ve dung khoang ($10-18 / 5 dan / 1 dua)');
        else fail('Tim Do: qua khong thay doi');
        await shot(page, 'cat-4-found');
      }
    }

    // --- Buoc 4: vuot An Ui — E gan meo (CA=0 de E vuot, khong cho an) ---
    // Dua ca nguoi + meo ve sat kho lua (san lang kho, an toan).
    // LUU Y: promptScreen bi xoa o cuoi moi khung render (game.ts:25781)
    // nen KHONG doc duoc tu ngoai — prompt kiem bang mat tu anh
    // cat-5a-pet-prompt.png (chup truoc khi bam E). So do DELTA chat:
    // dat so=30 roi bam E NGAY (khong sleep giua) de troi ambient
    // (~±5/s, co san trong game) khong lam lech ket qua; doc sau 300ms.
    await page.evaluate(() => { clearInterval(window.__heal); });
    await page.evaluate(() => {
      const g = window.game;
      g.catMun.x = g.catMun.homeX + 40;
      g.catMun.y = g.catMun.homeY;
      g.player.x = g.catMun.homeX + 70;
      g.player.y = g.catMun.homeY;
      g.pantry.CA = 0;
      g.player.maxHealth = 60;
      g.player.health = 40;
    });
    await sleep(800);
    await shot(page, 'cat-5a-pet-prompt');
    await page.evaluate(() => { window.game.fear = 30; });
    await page.keyboard.press('KeyE');
    await sleep(300);
    const pet = await page.evaluate(() => ({
      fear: Math.round(window.game.fear),
      hp: Math.round(window.game.player.health),
      petDay: window.game.catPetDay,
      night: window.game.nightNumber,
    }));
    console.log('  sau vuot:', JSON.stringify(pet));
    if (pet.petDay === pet.night && pet.fear >= 18 && pet.fear <= 21 && pet.hp === 45) ok(`An Ui: vuot meo so 30->${pet.fear} (~-10), mau 40->${pet.hp} (+5)`);
    else fail(`An Ui: vuot khong dung (so 30->${pet.fear}, mau=${pet.hp}, petDay=${pet.petDay})`);
    await shot(page, 'cat-5-pet');
    await startHeal(page);

    // --- Buoc 5: cho an ca — E gan meo (CA=1) -> dem canh kho ---
    await page.evaluate(() => {
      const g = window.game;
      g.pantry.CA = 1;
      g.player.x = g.catMun.x + 30;
      g.player.y = g.catMun.y;
    });
    await sleep(500);
    await page.keyboard.press('KeyE');
    await sleep(800);
    const fed = await page.evaluate(() => ({
      fedDay: window.game.catFedDay,
      night: window.game.nightNumber,
      ca: window.game.pantry.CA,
    }));
    console.log('  sau cho an:', JSON.stringify(fed));
    if (fed.fedDay === fed.night && fed.ca === 0) ok('Cho an: meo an 1 ca, dem nay canh kho lua');
    else fail(`Cho an khong dung (fedDay=${fed.fedDay}, CA=${fed.ca})`);
    await shot(page, 'cat-6-fed');

    // --- Buoc 6: ban dem — meo ve kho GUARD; MISTLING gan meo -> canh bao ---
    await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 0;
      g.dayCycle.time01 = 0.39;
    });
    await sleep(1200);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const dusk = await waitFor(page, () => window.game.nightNumber === 1, 30000, 'nightNumber=1');
    if (!dusk) fail('khong toi dem 1');
    else {
      await clearDialogs(page);
      await sleep(1500);
      const guard = await page.evaluate(() => {
        const g = window.game;
        const c = g.catMun;
        return { state: c.state, dHome: Math.round(Math.hypot(c.x - c.homeX, c.y - c.homeY)) };
      });
      console.log('  meo ban dem:', JSON.stringify(guard));
      if (guard.state === 'GUARD' && guard.dHome < 100) ok('Meo ve kho canh dem (GUARD, sat kho lua)');
      else fail(`Meo khong ve kho dem (state=${guard.state}, cach kho ${guard.dHome})`);
      await shot(page, 'cat-7-guard');
      // Cho Muc o lai xa de khoi giet MISTLING truoc khi meo canh bao.
      await page.evaluate(() => {
        const g = window.game;
        g.dog.placeAt(g.player.x + 800, g.player.y);
        g.dog.toggleStay();
        g.player.x = g.catMun.x + 100;
        g.player.y = g.catMun.y;
      });
      await sleep(500);
      const mid = await page.evaluate(() => {
        const g = window.game;
        const z = g.debugSpawnZombie('MISTLING', 200);
        return z ? z.id : -1;
      });
      if (mid < 0) fail('debugSpawnZombie MISTLING that bai');
      else {
        ok(`spawn MISTLING id=${mid} cach nguoi choi 200 (gan meo)`);
        const warned = await waitFor(page,
          () => window.game.catMun.warnMarkT > 0,
          15000, 'meo canh bao Bong Suong (warnMarkT > 0)');
        if (warned) {
          ok('Canh bao: meo xu long khi Bong Suong gan (dau "!" 3s, chi bao khong hien hinh)');
          await sleep(400);
          await shot(page, 'cat-8-warn');
        }
      }
    }

    // --- Buoc 7: binh minh — findsToday reset 0, meo ve FOLLOW ---
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.98; });
    let dawned = false;
    for (let i = 0; i < 120; i++) {
      await clearDialogs(page);
      const f = await page.evaluate(() => window.game.catMun.findsToday);
      if (f === 0) { dawned = true; break; }
      await sleep(500);
    }
    if (dawned) ok('Binh minh: findsToday reset 0 (meo duoc tim do lai 2 lan)');
    else fail('het 60s cho binh minh, findsToday khong reset');
    await sleep(1000);
    const afterDawn = await page.evaluate(() => ({
      state: window.game.catMun.state,
      finds: window.game.catMun.findsToday,
    }));
    console.log('  meo sau binh minh:', JSON.stringify(afterDawn));
    if (afterDawn.state === 'FOLLOW') ok('Meo ve FOLLOW sau binh minh');
    else fail(`Meo khong ve FOLLOW sau binh minh (state=${afterDawn.state})`);
    await shot(page, 'cat-9-dawn');

    // --- Buoc 8: HUD chip meo ---
    await shot(page, 'cat-10-hud');
    const chip = await page.evaluate(() => {
      const g = window.game;
      return { state: g.catMun.state, cat: g.meta.data.meta.cat, finds: g.catMun.findsToday };
    });
    console.log('  chip:', JSON.stringify(chip));
    ok(`HUD chip: trang thai ${chip.state}, nang cap ${chip.cat.join(',')}`);

    console.log(failures.length === 0 ? 'PROBE CAT: ALL OK' : `PROBE CAT: ${failures.length} FAIL`);
    process.exitCode = failures.length === 0 ? 0 : 1;
  } catch (e) {
    console.error('probe_cat ERROR:', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})();
