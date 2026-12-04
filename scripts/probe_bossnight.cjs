// Probe IDEA-BOSS NIGHT (Dem Boss) trong game that.
// Chay vite dev server tren cong scratch, mo game headless, deploy run,
// nhay sang ngay 4 (nightNumber=4), roi di qua ca vong:
//   1. banner bao truoc luc xe chieu ngay 4 (crossed 0.4) — "DEM BOSS"
//   2. hoang hon dem 5: bossNightTotal=3, hang doi 3 trum, dot dem cat 75%
//   3. HUD pill "DEM BOSS · CON X BOSS"
//   4. trum 1 (Trum Bun) troi len: banner + thanh mau trum
//   5. ha trum 1: bossNightKilled=1, Hon +>=30
//   6. trum 2 + 3 troi len roi ha het: bossNightKilled=3
//   7. binh minh: banner "DEM BOSS DA QUA" + Hon +>=70 (20 qua dem + 50 thuong)
//   8. dem 6 (dem thuong): bossNightTotal=0, dot dem khong cat
// Anh: ~/workspace/pilot-previews/bossnight/bossnight-*.png
// Dung: node scripts/probe_bossnight.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'bossnight');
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
if (!chromium) { console.error('probe_bossnight: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function ok(msg) { console.log(`  OK: ${msg}`); }

const MINI = ['MUD_TYRANT', 'RIVER_WITCH', 'DROWNED_CROC', 'GIANT', 'WAILING_MAIDEN'];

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

// Bam qua chuoi dialog hoang hon: PHUOC DEM (#perkDialog) -> KHAN (vow,
// cung #perkDialog) -> draft sung (#framePickDialog). Toi da 8 luot.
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
  const state = await page.evaluate(() => window.game.state);
  console.log(`  state sau chuoi dialog: ${state}`);
  return state;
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
    if (!deploy) { fail('khong thay #deployBtn (lobby khong mo)'); await shot(page, 'bossnight-0-nolobby'); throw new Error('no lobby'); }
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

    // God-mode de player song qua dem Boss (lan probe truoc player chet
    // -> reviveAtDawn lam lech ca buoc binh minh).
    await page.evaluate(() => {
      window.__heal = setInterval(() => {
        const g = window.game;
        if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
      }, 400);
    });
    // Che do vo tan (de luat miniBoss/Dem Boss ap dung).
    await page.evaluate(() => { window.game.endless = true; });

    // --- Buoc 1: nhay sang chieu ngay 4 (nightNumber=4, time01 0.39) ---
    await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 4;
      g.dayCycle.time01 = 0.39;
    });
    const notice = await waitFor(page,
      () => document.body.innerText.includes('ĐÊM BOSS'),
      30000, 'banner bao truoc "DEM BOSS"');
    if (notice) ok('banner bao truoc Dem Boss hien luc xe chieu ngay 4');
    await shot(page, 'bossnight-1-notice');
    const journal = await page.evaluate(() => window.game.meta.data.journal.includes('bossnight'));
    if (journal) ok('trang nhat ky bossnight da mo (codex ghi lich)');
    else fail('trang nhat ky bossnight chua mo');

    // --- Buoc 2: hoang hon dem 5 (time01 0.515 -> crossed 0.52) ---
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const dusk = await waitFor(page,
      () => window.game.nightNumber === 5,
      30000, 'nightNumber=5');
    if (!dusk) throw new Error('khong toi dem 5');
    await sleep(600);
    // The chuong "DEM BOSS 5" qua DOM (dialog phuoc mo cung luc che mat
    // the chuong tren anh, nhung text van nam trong #chapterCard).
    const card = await page.evaluate(() => ({
      title: document.querySelector('#chapterCardTitle')?.textContent ?? '',
      sub: document.querySelector('#chapterCardSub')?.textContent ?? '',
    }));
    console.log('  chapter card:', JSON.stringify(card));
    if (card.title.includes('ĐÊM BOSS 5')) ok(`the chuong hoang hon: ${card.title}`);
    else fail(`the chuong hoang hon sai: ${card.title}`);
    await shot(page, 'bossnight-2-dusk');
    const duskInfo = await page.evaluate(() => {
      const g = window.game;
      return {
        bossNightTotal: g.bossNightTotal,
        queueLen: g.spawner.bossQueue.length,
        total: g.spawner.totalZombiesInWave,
        remaining: g.spawner.zombiesRemainingToSpawn,
        wavePill: g.ui.wavePill,
        dayPill: g.ui.dayPill,
      };
    });
    const bossNightTotalAtDusk = duskInfo.total;
    console.log('  dusk dem 5:', JSON.stringify(duskInfo));
    if (duskInfo.bossNightTotal === 3) ok('bossNightTotal=3');
    else fail(`bossNightTotal=${duskInfo.bossNightTotal}, muon 3`);
    if (duskInfo.queueLen === 3) ok('hang doi 3 trum');
    else fail(`hang doi con ${duskInfo.queueLen} trum, muon 3`);
    if (duskInfo.total < 100) ok(`dot dem cat 75%: total=${duskInfo.total} (dem thuong dem 5 ~180)`);
    else fail(`dot dem khong cat: total=${duskInfo.total}, muon <100`);
    const state = await clearDuskDialogs(page);
    if (state !== 'PLAYING') fail(`game khong ve PLAYING sau chuoi dialog hoang hon (state=${state})`);
    else ok('chon xong phuoc/khan/draft, game tro ve PLAYING');

    // --- Buoc 3: HUD pill Dem Boss ---
    await sleep(1500);
    const hud = await page.evaluate(() => ({ wavePill: window.game.ui.wavePill, dayPill: window.game.ui.dayPill }));
    console.log('  HUD:', JSON.stringify(hud));
    if (hud.wavePill.includes('ĐÊM BOSS') && hud.wavePill.includes('CÒN 3 BOSS')) ok(`wavePill Dem Boss: ${hud.wavePill}`);
    else fail(`wavePill sai: ${hud.wavePill}`);
    if (hud.dayPill.includes('ĐÊM BOSS')) ok(`dayPill Dem Boss: ${hud.dayPill}`);
    else fail(`dayPill sai: ${hud.dayPill}`);
    await shot(page, 'bossnight-3-hud');

    // --- Buoc 4-6: doi tung trum troi len, ha, lap lai het 3 trum ---
    const killBoss = async (tag) => {
      const before = await page.evaluate(() => ({
        hon: window.game.meta.data.meta.hon,
        killed: window.game.bossNightKilled,
      }));
      const got = await waitFor(page,
        () => {
          const g = window.game;
          return g.zombies.some((z) => !z.isDead && ['MUD_TYRANT', 'RIVER_WITCH', 'DROWNED_CROC', 'GIANT', 'WAILING_MAIDEN'].includes(z.type));
        },
        90000, `trum ${tag} troi len`);
      if (!got) { fail(`trum ${tag} khong troi len sau 90s`); return false; }
      const bossInfo = await page.evaluate(() => {
        const g = window.game;
        const b = g.zombies.find((z) => !z.isDead && ['MUD_TYRANT', 'RIVER_WITCH', 'DROWNED_CROC', 'GIANT', 'WAILING_MAIDEN'].includes(z.type));
        return { type: b.type, name: b.getDisplayName(), hp: Math.round(b.health), spawned: g.bossNightSpawned, total: g.bossNightTotal };
      });
      console.log(`  trum ${tag}:`, JSON.stringify(bossInfo));
      ok(`trum ${tag} troi len: ${bossInfo.name} (${bossInfo.type}), ${bossInfo.spawned}/${bossInfo.total}`);
      // Dich camera ve trum de chup (banner + thanh mau trum).
      await page.evaluate(() => {
        const g = window.game;
        const b = g.zombies.find((z) => !z.isDead && ['MUD_TYRANT', 'RIVER_WITCH', 'DROWNED_CROC', 'GIANT', 'WAILING_MAIDEN'].includes(z.type));
        if (b) { g.player.x = b.x + 120; g.player.y = b.y + 60; }
      });
      await sleep(900);
      await shot(page, `bossnight-4-boss${tag}`);
      // Ha trum bang debug (nhu probe3: takeDamage + onZombieKilled).
      await page.evaluate(() => {
        const g = window.game;
        const b = g.zombies.find((z) => !z.isDead && ['MUD_TYRANT', 'RIVER_WITCH', 'DROWNED_CROC', 'GIANT', 'WAILING_MAIDEN'].includes(z.type));
        if (b) { b.takeDamage(999999, 0); if (b.isDead) g.onZombieKilled(b); }
      });
      await sleep(1200);
      const after = await page.evaluate(() => ({
        hon: window.game.meta.data.meta.hon,
        killed: window.game.bossNightKilled,
      }));
      console.log(`  sau ha trum ${tag}: hon ${before.hon} -> ${after.hon} (delta ${after.hon - before.hon}), killed ${before.killed} -> ${after.killed}`);
      if (after.killed === before.killed + 1) ok(`bossNightKilled ${before.killed} -> ${after.killed}`);
      else fail(`bossNightKilled khong tang: ${before.killed} -> ${after.killed}`);
      if (after.hon - before.hon >= 30) ok(`Hon +${after.hon - before.hon} (>=30: 20 trum + 10 Dem Boss)`);
      else fail(`Hon chi +${after.hon - before.hon}, muon >=30`);
      return true;
    };
    if (!await killBoss(1)) throw new Error('khong ha duoc trum 1');
    await shot(page, 'bossnight-5-kill1');
    if (!await killBoss(2)) throw new Error('khong ha duoc trum 2');
    if (!await killBoss(3)) throw new Error('khong ha duoc trum 3');
    const killed3 = await page.evaluate(() => window.game.bossNightKilled);
    if (killed3 === 3) ok('ha het 3 trum Dem Boss');
    else fail(`bossNightKilled=${killed3}, muon 3`);

    // --- Buoc 7: binh minh — thuong hoan thanh Dem Boss ---
    // Banner ghi vao #chatLog (showEventBanner = chatLog); chat dong thi
    // innerText khong thay nen doc textContent cua #chatLog.
    const honBeforeDawn = await page.evaluate(() => window.game.meta.data.meta.hon);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.945; });
    const dawn = await waitFor(page,
      () => (document.querySelector('#chatLog')?.textContent ?? '').includes('ĐÊM BOSS ĐÃ QUA'),
      30000, 'banner "DEM BOSS DA QUA" trong chat log luc binh minh');
    if (dawn) ok('banner thuong hoan thanh Dem Boss ghi vao chat log luc binh minh');
    await sleep(1500);
    const honAfterDawn = await page.evaluate(() => window.game.meta.data.meta.hon);
    console.log(`  Hon binh minh: ${honBeforeDawn} -> ${honAfterDawn} (delta ${honAfterDawn - honBeforeDawn}, muon >=70: 20 qua dem + 50 Dem Boss)`);
    if (honAfterDawn - honBeforeDawn >= 70) ok(`Hon binh minh +${honAfterDawn - honBeforeDawn} (>=70)`);
    else fail(`Hon binh minh chi +${honAfterDawn - honBeforeDawn}, muon >=70`);
    await shot(page, 'bossnight-6-dawn');
    // Binh minh mo dialog HOI DONG LANG (pause game, 2s sau binh minh) —
    // doi no mo roi bam 1 lua chon de dong, game moi chay tiep sang dem 6.
    let council = false;
    for (let i = 0; i < 10; i++) {
      await sleep(500);
      council = await page.evaluate(() => {
        const perk = document.querySelector('#perkDialog');
        if (perk && perk.open) {
          const b = perk.querySelector('.perk-option-btn');
          if (b) { b.click(); return true; }
        }
        return false;
      });
      if (council) break;
    }
    if (council) ok('bam qua dialog Hoi Dong Lang binh minh');
    else console.log('  (khong thay dialog Hoi Dong Lang — co the chua mo hoac da dong)');
    await sleep(1000);
    const stateAfterDawn = await page.evaluate(() => window.game.state);
    if (stateAfterDawn === 'PLAYING') ok('game tro ve PLAYING sau hoi dong');
    else fail(`game khong ve PLAYING sau hoi dong (state=${stateAfterDawn})`);

    // --- Buoc 8: dem 6 (dem thuong) — khong co Dem Boss, dot dem khong cat ---
    await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 5;
      g.dayCycle.time01 = 0.39;
    });
    await sleep(1500);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const dusk6 = await waitFor(page,
      () => window.game.nightNumber === 6,
      30000, 'nightNumber=6');
    if (!dusk6) fail('khong toi dem 6');
    else {
      await clearDuskDialogs(page);
      const n6 = await page.evaluate(() => ({
        bossNightTotal: window.game.bossNightTotal,
        queueLen: window.game.spawner.bossQueue.length,
        total: window.game.spawner.totalZombiesInWave,
      }));
      console.log('  dusk dem 6:', JSON.stringify(n6));
      if (n6.bossNightTotal === 0 && n6.queueLen === 0) ok('dem 6 khong co Dem Boss');
      else fail(`dem 6 co Dem Boss? total=${n6.bossNightTotal} queue=${n6.queueLen}`);
      // So sanh trong cung run: dot dem 6 (khong cat) luon lon hon dot
      // Dem Boss da cat 75% (12-18) — omen/mua ngau nhien nen khong
      // dung nguong tuyet doi.
      if (n6.total > bossNightTotalAtDusk) ok(`dem 6 dot dem khong cat: total=${n6.total} > dot Dem Boss ${bossNightTotalAtDusk}`);
      else fail(`dem 6 dot dem bi cat? total=${n6.total} <= dot Dem Boss ${bossNightTotalAtDusk}`);
      await shot(page, 'bossnight-7-night6');
    }

    console.log(failures.length === 0 ? 'PROBE BOSS NIGHT: ALL OK' : `PROBE BOSS NIGHT: ${failures.length} FAIL`);
    process.exitCode = failures.length === 0 ? 0 : 1;
  } catch (e) {
    console.error('probe_bossnight ERROR:', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})();
