// Probe IDEA-MERCHANT (thuong nhan lang thang) trong game that.
// Chay vite dev server tren cong scratch, mo game headless, deploy run,
// nhay sang ngay 3 (nightNumber=2, time01~0.39), roi di qua ca vong:
//   1. banner bao truoc luc xe chieu (crossed 0.4)
//   2. ghe thuong nhan neo o ben luc hoang hon dem 3 (crossed 0.52)
//   3. bam E mo menu mua (dialog farm)
//   4. mua Hop dan dong $55, kiem tra $ tru
//   5. sang hom sau: ghe di, banner "nho neo", market khong con THUONG_NHAN
// Anh: ~/workspace/pilot-previews/merchant/merchant-*.png
// Dung: node scripts/probe_merchant.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'merchant');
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
if (!chromium) { console.error('probe_merchant: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
    await sleep(400);
  }
  fail(`het ${timeoutMs}ms cho: ${label}`);
  return false;
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: p });
  console.log(`  shot: ${p}`);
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

    // Vao run.
    const deploy = await page.$('#deployBtn');
    if (!deploy) { fail('khong thay #deployBtn (lobby khong mo)'); await shot(page, 'merchant-0-nolobby'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    if (!await waitChapterGone(page)) fail('chapter card khong mat sau 20s');
    await sleep(800);
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
    }
    const hasGame = await page.evaluate(() => !!window.game);
    if (!hasGame) { fail('window.game khong co (khong phai DEV?)'); throw new Error('no game'); }
    ok('vao run, window.game san sang');

    // Giu player song qua dem 3 (boss TYRANT): god-mode — maxHealth lon de
    // khong chet vi burst damage giua 2 tick hoi (lan probe truoc player
    // chet -> reviveAtDawn dat time01=0.945 lam lech ca buoc binh minh).
    await page.evaluate(() => {
      window.__heal = setInterval(() => {
        const g = window.game;
        if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
      }, 400);
    });

    // --- Buoc 1: nhay sang chieu ngay 3 (nightNumber=2, time01 0.39) ---
    await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 2;
      g.dayCycle.time01 = 0.39;
    });
    const notice = await waitFor(page,
      () => document.body.innerText.includes('thương hồ ghé bến'),
      30000, 'banner bao truoc "thuong ho ghe ben"');
    if (notice) ok('banner bao truoc hien luc xe chieu ngay 3');
    await shot(page, 'merchant-1-notice');
    const clockDay = await page.evaluate(() => document.querySelector('#clockLabel')?.textContent ?? window.game?.ui?.clockLabel ?? '');
    console.log(`  clock luc bao truoc: ${clockDay}`);

    // --- Buoc 2: hoang hon dem 3 (time01 0.515 -> crossed 0.52) ---
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const arrived = await waitFor(page,
      () => { const g = window.game; return g.nightNumber === 3 && g.market.some((b) => b.kind === 'THUONG_NHAN'); },
      30000, 'ghe THUONG_NHAN xuat hien, nightNumber=3');
    if (arrived) ok('ghe thuong nhan neo o ben dem 3');
    // Hoang hon mo chuoi dialog: PHUOC DEM (#perkDialog) -> KHAN (vow, cung
    // #perkDialog) -> draft sung (#framePickDialog). Game PAUSED cho den khi
    // chon het — phai bam qua het chuoi moi choi tiep duoc (nguoi choi that
    // cung vay). Bam the dau tien moi dialog, toi da 8 luot.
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
    const stateNight = await page.evaluate(() => window.game.state);
    console.log(`  state sau chuoi dialog hoang hon: ${stateNight}`);
    if (stateNight !== 'PLAYING') fail(`game khong ve PLAYING sau chuoi dialog hoang hon (state=${stateNight})`);
    else ok('chon xong phuoc/khan/draft, game tro ve PLAYING');
    const boatInfo = await page.evaluate(() => {
      const g = window.game;
      const b = g.market.find((x) => x.kind === 'THUONG_NHAN');
      return { boat: b ? { x: Math.round(b.x), y: Math.round(b.y) } : null, merchantNight: g.merchantNight,
        clockFull: g.ui.clockLabelFull ?? '', clockShort: g.ui.clockLabel ?? '', marketKinds: g.market.map((x) => x.kind) };
    });
    console.log('  boat:', JSON.stringify(boatInfo));
    if (boatInfo.clockFull.includes('THƯƠNG NHÂN')) ok('clock label day du co "THƯƠNG NHÂN"');
    else fail(`clock label day du thieu "THƯƠNG NHÂN": ${boatInfo.clockFull}`);
    console.log(`  clock HUD (rut gon): ${boatInfo.clockShort}`);
    // Dich camera ve ghe de chup (teleport tam, chua bam E).
    if (boatInfo.boat) {
      await page.evaluate((b) => {
        const g = window.game;
        g.player.x = b.x + 90; g.player.y = b.y + 40;
      }, boatInfo.boat);
      await sleep(1200);
    }
    await shot(page, 'merchant-2-arrival-night');

    // --- Buoc 3: bam E mo menu mua ---
    // Spy dem so lan tryContextInteract + openMerchantMenu duoc goi (de
    // phan biet phim E khong toi game vs E toi nhung bi khau khac nuot).
    await page.evaluate(() => {
      const g = window.game;
      window.__diag = { ctx: 0, menu: 0 };
      const _ctx = g.tryContextInteract.bind(g);
      g.tryContextInteract = (...a) => { window.__diag.ctx++; return _ctx(...a); };
      const _menu = g.openMerchantMenu.bind(g);
      g.openMerchantMenu = (...a) => { window.__diag.menu++; return _menu(...a); };
    });
    // Thu E o diem tu nhien truoc (canh ghe +60,+20), roi neu khong mo thi
    // tim diem khong POI nao chan (tryDeltaInteract uu tien POI trong 80,
    // E gan POI se khong bao gio toi duoc ghe — can biet POI nao chan).
    const tryE = async (x, y, tag) => {
      await page.evaluate(({ x, y }) => {
        const g = window.game;
        g.player.cash = 1000;
        for (const b of g.market) if (b.kind !== 'THUONG_NHAN') b.sold = true;
        g.player.x = x; g.player.y = y;
      }, { x, y });
      await sleep(700);
      const pre = await page.evaluate(() => {
        const g = window.game;
        const d = g.terrain.delta;
        const poi = d ? d.findInteractable(g.player.x, g.player.y, 80) : null;
        return { prompt: g.promptScreen ? g.promptScreen.label : null,
          poi: poi ? { kind: poi.kind, x: Math.round(poi.x), y: Math.round(poi.y) } : null,
          diag: window.__diag, activeEl: document.activeElement?.tagName ?? '',
          openDialog: [...document.querySelectorAll('dialog[open]')].map((e) => e.id),
          weddingDay: g.weddingDay, nightNumber: g.nightNumber };
      });
      console.log(`  E ${tag} @(${x},${y}): prompt=${JSON.stringify(pre.prompt)} poiChan=${JSON.stringify(pre.poi)} diag=${JSON.stringify(pre.diag)} active=${pre.activeEl} openDialog=${JSON.stringify(pre.openDialog)} weddingDay=${pre.weddingDay} night=${pre.nightNumber}`);
      await page.keyboard.press('KeyE');
      await sleep(900);
      return page.evaluate(() => {
        const d = document.querySelector('#farmDialog');
        const g = window.game;
        return { open: !!d && d.open, title: document.querySelector('#farmTitle')?.textContent ?? '',
          rows: [...document.querySelectorAll('#farmRows .rogue-buy')].map((b) => b.textContent),
          state: g.state, diag: window.__diag };
      });
    };
    let menuOpen = await tryE(boatInfo.boat.x + 60, boatInfo.boat.y + 20, 'diem-tu-nhien');
    console.log('  menu (diem tu nhien):', JSON.stringify(menuOpen));
    if (!menuOpen.open) {
      // Tim diem gan ghe (<190) ma khong POI nao trong 80 chan.
      const spot = await page.evaluate(() => {
        const g = window.game;
        const m = g.market.find((x) => x.kind === 'THUONG_NHAN');
        const d = g.terrain.delta;
        if (!m || !d) return null;
        for (let r = 40; r <= 170; r += 15) {
          for (let a = 0; a < 12; a++) {
            const x = Math.round(m.x + Math.cos((a / 12) * Math.PI * 2) * r);
            const y = Math.round(m.y + Math.sin((a / 12) * Math.PI * 2) * r);
            if (!d.findInteractable(x, y, 80)) return { x, y };
          }
        }
        return null;
      });
      console.log('  diem khong-POI gan ghe:', JSON.stringify(spot));
      if (spot) {
        menuOpen = await tryE(spot.x, spot.y, 'diem-khong-POI');
        console.log('  menu (diem khong-POI):', JSON.stringify(menuOpen));
      } else {
        fail('khong tim duoc diem nao gan ghe ma khong bi POI chan trong 80');
      }
    }
    if (menuOpen.open && menuOpen.title.includes('CHÚ TƯ')) ok('menu "GHE CHÚ TƯ THƯƠNG HỒ" mo bang phim E');
    else fail(`menu khong mo / sai tieu de: ${JSON.stringify(menuOpen)}`);
    await shot(page, 'merchant-3-menu');

    // --- Buoc 4: mua Hop dan dong $55 ---
    const cashBefore = await page.evaluate(() => window.game.player.cash);
    const bought = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#farmRows .rogue-buy')].find((x) => x.textContent.includes('MUA · $55'));
      if (!b || b.disabled) return { clicked: false, disabled: !!b?.disabled };
      b.click();
      return { clicked: true };
    });
    await sleep(800);
    const cashAfter = await page.evaluate(() => window.game.player.cash);
    console.log(`  mua dan: ${JSON.stringify(bought)}, $ ${cashBefore} -> ${cashAfter}`);
    if (bought.clicked && cashAfter === cashBefore - 55) ok('mua Hop dan dong $55: $ tru dung 55');
    else fail(`mua dan khong dung: clicked=${bought.clicked} $ ${cashBefore}->${cashAfter}`);
    await shot(page, 'merchant-4-bought');

    // Dong menu, tro ve game.
    await page.evaluate(() => { const b = document.querySelector('#closeFarmBtn'); if (b) b.click(); });
    await sleep(800);
    const stateAfter = await page.evaluate(() => window.game.state);
    console.log(`  state sau khi dong menu: ${stateAfter}`);

    // --- Buoc 5: sang hom sau — ghe di ---
    const stateBeforeDawn = await page.evaluate(() => window.game.state);
    console.log(`  state truoc binh minh: ${stateBeforeDawn}`);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.995; });
    const gone = await waitFor(page,
      () => { const g = window.game; return !g.market.some((b) => b.kind === 'THUONG_NHAN'); },
      30000, 'ghe THUONG_NHAN bien khoi market luc sang');
    if (gone) ok('ghe thuong nhan roi di luc sang');
    const dawnChat = await page.evaluate(() => {
      const c = document.querySelector('#chatLog');
      // textContent (khong phai innerText): #chatLog co the dang hidden,
      // innerText bo qua chu trong phan tu an.
      return (c ? c.textContent : '')?.includes('nhổ neo') ?? false;
    });
    if (dawnChat) ok('banner "nho neo" hien trong chat luc sang');
    else fail('khong thay banner "nho neo" trong chat');
    await sleep(800);
    await shot(page, 'merchant-5-dawn-gone');

    // Tom tat trang thai cuoi.
    const finalState = await page.evaluate(() => {
      const g = window.game;
      return { nightNumber: g.nightNumber, time01: +g.dayCycle.time01.toFixed(2), merchantNight: g.merchantNight, marketKinds: g.market.map((x) => x.kind), cash: g.player.cash };
    });
    console.log('  final:', JSON.stringify(finalState));
  } finally {
    await browser.close().catch(() => {});
    proc.kill('SIGTERM');
  }
  console.log(failures.length ? `PROBE MERCHANT: ${failures.length} FAIL` : 'PROBE MERCHANT: PASS');
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error('probe_merchant: ERROR', e); process.exit(2); });
