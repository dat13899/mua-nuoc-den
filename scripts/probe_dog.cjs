// Probe Y TUONG 6 — Mo rong cho Muc, trong game that.
//   1. shop Hon: 3 nang cap moi hien trong tab cho (Shift+B)
//   2. ban ngay: Shift+Y sai cho tan cong WALKER (cho khong tu ruot ban ngay)
//   3. Can Giu: can dau giu quai 2,5s (stunTimer > 1,5), hoi 8s
//   4. Y o lai / Y ve day (STAY <-> FOLLOW)
//   5. Dao Boi: FETCH thanh dao (digsToday=1), qua dao tot hon
//   6. ban dem: Truy Dau hien hinh MISTLING (mistRevealedT > 0) + cho sua
//   7. HUD chip cho hien tren man hinh
// Anh: ~/workspace/pilot-previews/dog/dog-*.png
// Dung: node scripts/probe_dog.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'dog');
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
if (!chromium) { console.error('probe_dog: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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

// Bam qua chuoi dialog hoang hon (giong probe_bossnight).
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

    const deploy = await page.$('#deployBtn');
    if (!deploy) { fail('khong thay #deployBtn'); await shot(page, 'dog-0-nolobby'); throw new Error('no lobby'); }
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

    // God-mode + mo 3 ky nang moi (khong qua shop — shop kiem rieng o buoc 1).
    await page.evaluate(() => {
      window.__heal = setInterval(() => {
        const g = window.game;
        if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
      }, 400);
    });
    await page.evaluate(() => {
      const g = window.game;
      g.endless = true;
      g.meta.data.meta.hon = 500;
      for (const id of ['MUC_CAN_GIU', 'MUC_DAO_BOI', 'MUC_TRUY_DAU']) {
        if (!g.meta.data.meta.dog.includes(id)) g.meta.data.meta.dog.push(id);
      }
      g.dog.digSkill = true;
    });
    ok('mo 3 ky nang moi (meta.dog + digSkill)');

    // --- Buoc 1: shop Hon hien 3 nang cap moi ---
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyB');
    await page.keyboard.up('Shift');
    await sleep(1200);
    const shop = await page.evaluate(() => {
      const el = document.getElementById('rogueDogs');
      return el ? el.textContent : '';
    });
    console.log('  shop cho:', JSON.stringify(shop.slice(0, 400)));
    for (const name of ['Mực Cắn Giữ', 'Mực Đào Bới', 'Mực Truy Dấu']) {
      if (shop.includes(name)) ok(`shop co "${name}"`);
      else fail(`shop thieu "${name}"`);
    }
    // Mo tab CHO MUC de chup (mac dinh mo tab SUNG) + cuon xuong hang moi.
    await page.evaluate(() => {
      const b = document.querySelector('.rogue-tab[data-tab="dogs"]');
      if (b) b.click();
    });
    await sleep(600);
    await page.evaluate(() => {
      const list = document.getElementById('rogueDogs');
      const last = list && list.lastElementChild;
      if (last) last.scrollIntoView({ block: 'nearest' });
    });
    await sleep(400);
    await shot(page, 'dog-1-shop');
    await page.keyboard.press('Escape');
    await sleep(800);

    // --- Buoc 2: ban ngay, Shift+Y sai cho tan cong WALKER ---
    // (ban ngay cho khong tu ruot quai — lenh la cach duy nhat sai no can)
    const dayState = await page.evaluate(() => {
      const g = window.game;
      return { night: g.dayCycle.time01 > 0.5, dogState: g.dog.state };
    });
    console.log('  trang thai ban ngay:', JSON.stringify(dayState));
    const wid = await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('WALKER', 260);
      return z ? z.id : -1;
    });
    if (wid < 0) { fail('debugSpawnZombie WALKER that bai'); throw new Error('no walker'); }
    ok(`spawn WALKER id=${wid} cach nguoi choi 260`);
    await sleep(500);
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyY');
    await page.keyboard.up('Shift');
    const attacked = await waitFor(page,
      () => window.game.dog.state === 'ATTACK',
      5000, 'cho chuyen sang ATTACK sau Shift+Y');
    if (attacked) ok('Shift+Y: cho chuyen sang ATTACK');
    // Chup ngay luc cho vua lao di (dau "!" vang + chay nhanh) — cho chay
    // 380 toi muc tieu 260 nen chi co ~0,7s de thay no dang lao.
    await shot(page, 'dog-2-attack');

    // --- Buoc 3: Can Giu — can dau giu quai 2,5s ---
    const held = await waitFor(page,
      () => {
        const g = window.game;
        const z = g.zombies.find((zz) => !zz.isDead && zz.stunTimer > 1.5);
        return !!z;
      },
      20000, 'quai bi giu (stunTimer > 1,5)');
    if (held) {
      const h = await page.evaluate(() => {
        const g = window.game;
        const z = g.zombies.find((zz) => !zz.isDead && zz.stunTimer > 0);
        return { stun: z ? +z.stunTimer.toFixed(2) : 0, holdCd: +g.dogHoldCd.toFixed(1) };
      });
      console.log('  giu:', JSON.stringify(h));
      ok(`Can Giu: stunTimer=${h.stun}s, dogHoldCd=${h.holdCd}s`);
      await shot(page, 'dog-3-hold');
    }
    // Don sach WALKER de cho buoc dao boi khong bi quay.
    await page.evaluate(() => {
      const g = window.game;
      for (const z of g.zombies) if (!z.isDead) { z.takeDamage(999999, 0); if (z.isDead) g.onZombieKilled(z); }
    });
    await sleep(800);

    // --- Buoc 4: Y o lai / Y ve day ---
    await page.keyboard.press('KeyY');
    const stayed = await waitFor(page, () => window.game.dog.state === 'STAY', 5000, 'cho STAY sau Y');
    if (stayed) ok('Y: cho o lai (STAY)');
    await shot(page, 'dog-4-stay');
    await page.keyboard.press('KeyY');
    const back = await waitFor(page, () => window.game.dog.state === 'FOLLOW', 5000, 'cho FOLLOW sau Y lan 2');
    if (back) ok('Y lan 2: cho ve day (FOLLOW)');

    // --- Buoc 5: Dao Boi — FETCH thanh dao, qua tot hon ---
    const beforeDig = await page.evaluate(() => ({
      hon: window.game.meta.data.meta.hon,
      cash: window.game.player.cash,
      ammo: window.game.player.activeWeapon.reserveAmmo,
    }));
    await page.evaluate(() => {
      const g = window.game;
      g.dog.digsToday = 0;
      g.dog.fetchT = 0.01;
    });
    const digging = await waitFor(page,
      () => window.game.dog.state === 'FETCH' && window.game.dog.digsToday === 1,
      10000, 'cho bat dau FETCH dao (digsToday=1)');
    if (digging) {
      ok('Dao Boi: FETCH thanh dao (digsToday=1)');
      // Cho vua nhay toi diem dao (±260 quanh nguoi choi) — dua camera toi
      // cho de chup dat bung (hat dat song ~1s).
      await page.evaluate(() => {
        const g = window.game;
        g.player.x = g.dog.x; g.player.y = g.dog.y;
      });
      await sleep(150);
      await shot(page, 'dog-5-dig');
    }
    // Cho mang qua ve: doi no quay ve FOLLOW (ban ngay, ~3-5s tu 260 don vi).
    const gifted = await waitFor(page,
      () => window.game.dog.state === 'FOLLOW',
      30000, 'cho mang qua dao ve (FOLLOW)');
    if (!gifted) fail('cho khong mang qua ve sau 30s');
    await sleep(500);
    const afterDig = await page.evaluate(() => ({
      hon: window.game.meta.data.meta.hon,
      cash: window.game.player.cash,
      ammo: window.game.player.activeWeapon.reserveAmmo,
      digsToday: window.game.dog.digsToday,
    }));
    console.log('  truoc dao:', JSON.stringify(beforeDig), '-> sau dao:', JSON.stringify(afterDig));
    const dHon = afterDig.hon - beforeDig.hon;
    const dCash = afterDig.cash - beforeDig.cash;
    const dAmmo = (afterDig.ammo === Infinity || beforeDig.ammo === Infinity) ? 0 : afterDig.ammo - beforeDig.ammo;
    if (dHon >= 2 || dCash >= 15 || dAmmo >= 10) ok(`Dao Boi: qua dao ve (Hon +${dHon}, $ +${dCash}, dan +${dAmmo})`);
    else fail(`Dao Boi: qua dao khong thay doi (Hon +${dHon}, $ +${dCash}, dan +${dAmmo})`);
    await shot(page, 'dog-6-dig-gift');

    // --- Buoc 6: ban dem, Truy Dau hien hinh MISTLING ---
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
      await clearDuskDialogs(page);
      await sleep(1500);
      const mid = await page.evaluate(() => {
        const g = window.game;
        const z = g.debugSpawnZombie('MISTLING', 200);
        return z ? { id: z.id, mist: z.mistRevealedT } : null;
      });
      if (!mid) fail('debugSpawnZombie MISTLING that bai');
      else {
        console.log('  MISTLING spawn:', JSON.stringify(mid));
        const revealed = await waitFor(page,
          () => {
            const g = window.game;
            return g.zombies.some((z) => !z.isDead && z.type === 'MISTLING' && z.mistRevealedT > 0);
          },
          15000, 'MISTLING bi hien hinh (mistRevealedT > 0)');
        if (revealed) {
          ok('Truy Dau: MISTLING trong 300 quanh cho bi hien hinh');
          const rc = await page.evaluate(() => +window.game.dogRevealCd.toFixed(1));
          console.log(`  dogRevealCd=${rc}s`);
          if (rc > 0) ok(`hoi sua bao ${rc}s`);
          else fail('dogRevealCd khong chay');
          // Dich camera ve cho + MISTLING de chup.
          await page.evaluate(() => {
            const g = window.game;
            const m = g.zombies.find((z) => !z.isDead && z.type === 'MISTLING');
            if (m) { g.player.x = m.x + 150; g.player.y = m.y + 80; }
          });
          await sleep(600);
          await shot(page, 'dog-7-reveal');
        }
      }
    }

    // --- Buoc 7: HUD chip cho ---
    await shot(page, 'dog-8-hud');
    const chip = await page.evaluate(() => {
      const g = window.game;
      return { state: g.dog.state, bite: Math.round(g.dog.biteDamage), dog: g.meta.data.meta.dog };
    });
    console.log('  chip:', JSON.stringify(chip));
    ok(`HUD chip: trang thai ${chip.state}, can ${chip.bite}, ky nang ${chip.dog.join(',')}`);

    console.log(failures.length === 0 ? 'PROBE DOG: ALL OK' : `PROBE DOG: ${failures.length} FAIL`);
    process.exitCode = failures.length === 0 ? 0 : 1;
  } catch (e) {
    console.error('probe_dog ERROR:', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})();
