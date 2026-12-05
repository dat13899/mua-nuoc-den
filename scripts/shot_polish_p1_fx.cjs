// Probe anh bang chung P1 polish (FX len cap / mo khoa / toast quest / fade).
// Tu spawn vite dev server tren cong scratch (5256-5258) roi tat khi xong,
// chi nhan cong phuc vu dung CSS cua nhanh nay (marker 'quest-toast').
// Dung: node scripts/shot_polish_p1_fx.cjs
// Anh: ~/workspace/pilot-previews/polish/fx/polish-p1-*.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'polish', 'fx');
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
if (!chromium) {
  console.error('shot_polish_p1_fx: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function ok(msg) { console.log(`  OK: ${msg}`); }

async function startServer() {
  const MARKER = 'quest-toast';
  for (const port of [5256, 5257, 5258]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let foreign = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base + 'src/style.css', { signal: AbortSignal.timeout(2000) });
        if (r.ok) {
          const css = await r.text();
          if (css.includes(MARKER)) return { proc, base };
          foreign = true;
        }
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
    if (foreign) console.log(`  (cong ${port} phuc vu code la — bo qua)`);
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5256-5258).');
}

async function shoot(page, name) {
  const p = path.join(OUT, `polish-p1-${name}.png`);
  await page.screenshot({ path: p });
  console.log(`  shot: ${p}`);
  return p;
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const base = server.base;
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log(`[page] PAGEERROR:`, String(e).slice(0, 200)));
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);

    const dlgOpen = await page.evaluate(() => !!document.querySelector('#startDialog')?.open);
    if (!dlgOpen) fail('startDialog khong mo luc boot');
    else ok('menu mo, startDialog open');

    // --- FADE: bam deploy, bat lop den dang mo + luc dang mo ra. ---
    await page.click('#deployBtn');
    // Lop den len ngay lap tuc (cung luc loading): poll toi da 3s.
    let fadeOn = null;
    for (let i = 0; i < 30; i++) {
      fadeOn = await page.evaluate(() => {
        const el = document.querySelector('#stateFade');
        if (!el || el.hasAttribute('hidden')) return null;
        return { on: el.classList.contains('on'), op: parseFloat(getComputedStyle(el).opacity) };
      });
      if (fadeOn && fadeOn.on && fadeOn.op >= 0.99) break;
      await sleep(100);
    }
    if (!fadeOn || !fadeOn.on || fadeOn.op < 0.99) fail(`fade khong len den dac sau deploy (got ${JSON.stringify(fadeOn)})`);
    else ok(`fade len den dac (opacity ${fadeOn.op}) sau deploy`);
    await shoot(page, 'fade-opaque-loading');
    // Cho fade bat dau mo ra (mat class on, chua hidden) roi chup giua chung.
    // Cua so chi 0,4s + anh screenshot truoc do co the cham hon cua so nen
    // poll co the lo — khong phai loi game (fade van bien han o buoc sau).
    // Neu lo, kich lai fade bang dung method that (show/hideStateFade) de
    // bat giua chung mot cach xac dinh.
    let midFade = null;
    for (let i = 0; i < 100; i++) {
      midFade = await page.evaluate(() => {
        const el = document.querySelector('#stateFade');
        if (!el || el.hasAttribute('hidden')) return null;
        return { on: el.classList.contains('on'), op: parseFloat(getComputedStyle(el).opacity) };
      });
      if (midFade && !midFade.on) break;
      await sleep(50);
    }
    if (!midFade) {
      console.log('  (lo cua so fade tu nhien — kich lai bang method that)');
      await page.evaluate(() => { window.game.ui.showStateFade(); });
      await sleep(60);
      await page.evaluate(() => { window.game.ui.hideStateFade(); });
      for (let i = 0; i < 20; i++) {
        midFade = await page.evaluate(() => {
          const el = document.querySelector('#stateFade');
          if (!el || el.hasAttribute('hidden')) return null;
          return { on: el.classList.contains('on'), op: parseFloat(getComputedStyle(el).opacity) };
        });
        if (midFade && !midFade.on && midFade.op > 0.05 && midFade.op < 0.95) break;
        await sleep(50);
      }
    } else {
      // Cho them ~180ms de bat giua chung that (opacity ~0,5) thay vi
      // 0,999 o frame dau tien cua transition 0,4s.
      await sleep(180);
      midFade = await page.evaluate(() => {
        const el = document.querySelector('#stateFade');
        if (!el || el.hasAttribute('hidden')) return null;
        return { on: el.classList.contains('on'), op: parseFloat(getComputedStyle(el).opacity) };
      });
    }
    if (!midFade) fail('fade khong mo ra (van hidden hoac timeout)');
    else {
      ok(`fade dang mo ra, opacity giua chung = ${midFade.op}`);
      if (midFade.op <= 0.05 || midFade.op >= 0.95) fail(`fade opacity giua chung ngoai (0.05,0.95): ${midFade.op}`);
      await shoot(page, 'fade-mid');
    }
    // Cho fade bien han + the chuong mat.
    for (let i = 0; i < 40; i++) {
      const gone = await page.evaluate(() => {
        const f = document.querySelector('#stateFade');
        const c = document.querySelector('#chapterCard');
        return (!f || f.hasAttribute('hidden')) && (!c || c.hasAttribute('hidden'));
      });
      if (gone) break;
      await sleep(500);
    }
    const fadeGone = await page.evaluate(() => {
      const el = document.querySelector('#stateFade');
      return !el || el.hasAttribute('hidden');
    });
    if (!fadeGone) fail('stateFade khong hidden sau khi vao game');
    else ok('fade bien han, khong chan man hinh sau khi vao game');

    // Draft khung sung (Weapon C) mo ngay sau deploy — chon 1 de vao game.
    await sleep(500);
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
      ok('da chon draft khung sung');
    }

    const st = await page.evaluate(() => window.game ? window.game.state : null);
    if (st !== 'PLAYING') fail(`state khong PLAYING sau deploy (got ${st})`);
    else ok('state PLAYING');

    // --- QUEST: U0 da duoc giao ngay khi vao lang (hook that) + toast hien. ---
    const quest = await page.evaluate(() => {
      const g = window.game;
      const u0 = (g.requests || []).find((r) => r.unlockId === 'U0');
      return { hasU0: !!u0, u0text: u0 ? `${u0.who}: ${u0.text}` : null };
    });
    if (!quest.hasU0) fail('quest U0 khong duoc giao khi vao lang');
    else ok(`quest U0 da giao: ${quest.u0text}`);
    // Toast U0 that da chay trong luc loading/fade nen co the het han —
    // goi lai toast qua UI (cung ham hook goi) de chup bang chung hien thi.
    await page.evaluate(() => {
      window.game.ui.showQuestToast('Nhóm bếp đầu hôm', 'Bà Tư nhờ: Nhóm bếp lửa chung đầu hôm');
    });
    await sleep(400);
    const toastVis = await page.evaluate(() => {
      const el = document.querySelector('#questToast');
      if (!el || el.hasAttribute('hidden')) return null;
      const r = el.getBoundingClientRect();
      return { title: document.querySelector('#questToastTitle')?.textContent, w: Math.round(r.width), h: Math.round(r.height), op: parseFloat(getComputedStyle(el).opacity) };
    });
    if (!toastVis) fail('questToast khong hien sau showQuestToast');
    else ok(`questToast hien: "${toastVis.title}" ${toastVis.w}x${toastVis.h} opacity ${toastVis.op}`);
    await shoot(page, 'quest-toast');
    // Cho toast tu tat (4,5s) de khoi che anh sau.
    await sleep(4500);

    // --- LEN CAP: gainXp that -> vong bless + tia lua + chu noi. ---
    const lvBefore = await page.evaluate(() => {
      const g = window.game;
      g.gainXp(10000);
      return { level: g.character.level, bless: g.particles.spriteVfx.filter((v) => v.kind === 'bless').length, sparks: g.particles.particles.length, texts: g.particles.floatingTexts.map((t) => t.text) };
    });
    console.log(`  len cap: level=${lvBefore.level} bless=${lvBefore.bless} sparks~${lvBefore.sparks} texts=${JSON.stringify(lvBefore.texts)}`);
    if (lvBefore.bless < 1) fail('len cap: khong co vong bless');
    else ok('len cap: vong bless xuat hien');
    if (!lvBefore.texts.some((t) => t.includes('LÊN CẤP'))) fail('len cap: khong co chu LÊN CẤP');
    else ok('len cap: chu LÊN CẤP hien');
    await sleep(400); // vong bless 1,7s — chup luc vong dang no (tia lua ~0,5s van con mo)
    await shoot(page, 'levelup-burst');

    // --- MO KHOA: tryUnlockAchievement that -> bundle FX + huy hieu. ---
    await sleep(1500); // de vong len cap tan truoc khi chup mo khoa
    const ach = await page.evaluate(() => {
      const g = window.game;
      g.tryUnlockAchievement('WAVE_5');
      return { unlocked: g.meta.data.unlockedAchievements.includes('WAVE_5'), bless: g.particles.spriteVfx.filter((v) => v.kind === 'bless').length };
    });
    console.log(`  mo khoa: unlocked=${ach.unlocked} bless=${ach.bless}`);
    if (!ach.unlocked) fail('mo khoa: WAVE_5 khong unlock');
    else ok('mo khoa: WAVE_5 unlocked');
    if (ach.bless < 1) fail('mo khoa: khong co vong bless');
    else ok('mo khoa: vong bless xuat hien');
    await sleep(400);
    await shoot(page, 'achievement-fx');

    console.log(failures.length ? `\nKET QUA: ${failures.length} FAIL` : '\nKET QUA: ALL OK');
    process.exit(failures.length ? 1 : 0);
  } catch (e) {
    console.error('shot_polish_p1_fx ERROR:', e);
    process.exit(2);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
})();
