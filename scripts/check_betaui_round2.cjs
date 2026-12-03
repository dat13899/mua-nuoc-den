// BetaUI Round2 — hoi quy 4 loi con lai sau test lai tren Chrome Beta that
// (viewport 1396x881) ngay 2026-12-02.
//
// A: thanh EXP van cat nua duoi chu tren Beta that du headless do -0.5px.
//    Nguyen nhan: muc VT323 cao 20px trong thanh 22px chi con bien 0.5px
//    duoi — bat ky lech 1px nao cua font/render tren may that cung cat.
//    Fix: thanh 26px (bien muc 2.5px) + hotbar/skills nang theo giu khe.
//    Check assert bien muc >= 2px (khong chi overflow <= 0) voi font VT323
//    THAT (fixture scripts/fixtures/VT323.woff2) + deviceScaleFactor 1.25.
// B: dau tieng Viet cua tieu de lon tran len dong badge menu, lam trang moa
//    dau "/" dau tien. Fix: badge nen dac + z-index 2 + margin-bottom 8px.
//    Check assert nen badge alpha >= 0.9 va khong co muc tieu de nao nam
//    TREN chu badge (elementFromPoint tren chu badge tra ve badge).
// C: bang Dan (I) hang cuoi van mo + pill van hien du da cuon toi day —
//    updateScrollCue chi tinh scrollable 1 lan luc mo, khong theo scrollTop.
//    Fix: toggle theo moreBelow nhu rogue + listener scroll. Check assert
//    3 trang thai: top (mo+hien) / giua (mo+hien) / day (tat+an, hang cuoi du).
// D: "SUNG LUC CU" de len "PHU: 0/2 viec" o 1366x650. Fix: @media
//    max-height 700px an dong PHU + minimap 192 -> 152px. Check assert
//    muc sung khong de muc PHU + day panel cach muc sung >= 4px.
//
// Dung Chromium DAY DU (chrome-linux64/chrome) de giong Beta that nhat,
//    roi ve headless_shell neu khong co. Tu spawn vite dev server tren
//    cong scratch (5261-5263) roi tat khi xong.
// Dung: node scripts/check_betaui_round2.cjs
// (da wire vao `npm run check`, ngay sau check_betaui_panels_live.cjs).
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-round2-*-FAIL.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const FULL_EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium-1255', 'chrome-linux64', 'chrome');
const SHELL_EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const VT323_B64 = fs.readFileSync(path.join(ROOT, 'scripts', 'fixtures', 'VT323.woff2')).toString('base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) {
  console.error('check_betaui_round2: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  for (const port of [5261, 5262, 5263]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5261-5263).');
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

async function loadVT323(page) {
  await page.evaluate(async (b64) => {
    const f = new FontFace('VT323', `url(data:font/woff2;base64,${b64}) format('woff2')`);
    await f.load();
    document.fonts.add(f);
    await document.fonts.load('15px VT323', 'CẤP 1 · EXP 0/150');
  }, VT323_B64);
  await sleep(200);
}

async function enterVillage(page) {
  const deploy = await page.$('#deployBtn');
  if (deploy) {
    await page.click('#deployBtn');
    await sleep(1200);
    if (!await waitChapterGone(page)) return false;
    await sleep(1000);
    // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau
    // deploy, HUD an (body overlay-open) nen do HUD se doc sai. Chon 1
    // draft truoc khi do (nhu nguoi choi that).
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
    }
  }
  return true;
}

const inkJS = `(() => {
  const ink = (el) => {
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()];
    if (!rects.length) return null;
    return { left: +Math.min(...rects.map((q) => q.left)).toFixed(1), right: +Math.max(...rects.map((q) => q.right)).toFixed(1), top: +Math.min(...rects.map((q) => q.top)).toFixed(1), bottom: +Math.max(...rects.map((q) => q.bottom)).toFixed(1) };
  };
  return ink;
})()`;

// --- A: muc EXP + khe cum duoi ---
async function measureA(page) {
  return page.evaluate(() => {
    const ink = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      if (!rects.length) return null;
      return { top: +Math.min(...rects.map((q) => q.top)).toFixed(1), bottom: +Math.max(...rects.map((q) => q.bottom)).toFixed(1) };
    };
    const bar = document.querySelector('#expbar').getBoundingClientRect();
    const i = ink(document.querySelector('#expLabel'));
    const gap = (sel) => { const el = document.querySelector(sel); return el ? +(bar.top - el.getBoundingClientRect().bottom).toFixed(1) : null; };
    return {
      vh: innerHeight, barH: +bar.height.toFixed(1),
      inkTopMargin: +(i.top - bar.top).toFixed(1),
      inkBottomMargin: +(bar.bottom - i.bottom).toFixed(1),
      overflow: +(i.bottom - innerHeight).toFixed(1),
      hotGap: gap('#hotbar'), skGap: gap('#skills'),
    };
  });
}

// --- B: badge menu (o lobby, truoc khi deploy) ---
async function measureB(page) {
  return page.evaluate(() => {
    const badge = document.querySelector('.lobby-brand .modal-badge');
    const cs = getComputedStyle(badge);
    const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
    const alpha = m ? parseFloat(m[1].split(',')[3] ?? '1') : 0;
    const bb = badge.getBoundingClientRect();
    // Lay diem giua cac ky tu "/" (ky tu 7-8 cua "VO TAN // BEN..."): lay
    // rects cua text node roi chon diem giua — vet nam TREN chu se tra ve
    // element khac badge o elementFromPoint.
    const range = document.createRange();
    range.selectNodeContents(badge);
    const rects = [...range.getClientRects()];
    let topElIsBadge = null;
    if (rects.length) {
      const r = rects[0];
      const x = r.left + r.width * 0.42;
      const y = r.top + r.height / 2;
      const el = document.elementFromPoint(x, y);
      topElIsBadge = !!el && (el === badge || badge.contains(el));
    }
    return { alpha, zIndex: cs.zIndex, display: cs.display, marginBottom: cs.marginBottom, topElIsBadge };
  });
}

// --- C: bang Dan 3 trang thai ---
async function measureC(page) {
  const state = () => page.evaluate(() => {
    const l = document.querySelector('#folkList');
    const rows = [...document.querySelectorAll('#folkList .folk-row')];
    const hint = document.querySelector('#folkScrollHint');
    const last = rows[rows.length - 1];
    const lr = last ? last.getBoundingClientRect() : null;
    const listR = l.getBoundingClientRect();
    return {
      rows: rows.length,
      canScroll: l.classList.contains('can-scroll'),
      hintHidden: hint ? hint.hidden : null,
      lastVisH: lr ? +(Math.min(lr.bottom, listR.bottom) - Math.max(lr.top, listR.top)).toFixed(1) : null,
      lastH: lr ? +lr.height.toFixed(1) : null,
    };
  });
  await page.keyboard.press('KeyI');
  await sleep(1000);
  const top = await state();
  await page.evaluate(() => { const l = document.querySelector('#folkList'); l.scrollTop = Math.floor((l.scrollHeight - l.clientHeight) / 2); });
  await sleep(400);
  const mid = await state();
  await page.evaluate(() => { const l = document.querySelector('#folkList'); l.scrollTop = l.scrollHeight; });
  await sleep(400);
  const bot = await state();
  await page.keyboard.press('KeyI');
  await sleep(500);
  return { top, mid, bot };
}

// --- D: ten sung vs dong PHU ---
async function measureD(page) {
  return page.evaluate(() => {
    const ink = (el) => {
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      if (!rects.length) return null;
      return { left: +Math.min(...rects.map((q) => q.left)).toFixed(1), right: +Math.max(...rects.map((q) => q.right)).toFixed(1), top: +Math.min(...rects.map((q) => q.top)).toFixed(1), bottom: +Math.max(...rects.map((q) => q.bottom)).toFixed(1) };
    };
    const ov = (a, b) => {
      if (!a || !b) return 0;
      const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return +(ox * oy).toFixed(1);
    };
    const wname = document.querySelector('.active-weapon-name');
    const wammo = document.querySelector('.active-ammo-text');
    const phu = document.querySelector('#questSideLine');
    const quest = document.querySelector('#rightcol');
    const frame = document.querySelector('#rightcol .minimap-frame');
    const phuVisible = !!(phu && getComputedStyle(phu).display !== 'none' && !phu.hidden);
    const nameVisible = !!(wname && getComputedStyle(wname).display !== 'none' && wname.getBoundingClientRect().width > 0);
    return {
      vh: innerHeight, phuVisible, nameVisible,
      inkOvNamePhu: phuVisible && nameVisible ? ov(ink(wname), ink(phu)) : 0,
      inkOvAmmoPhu: phuVisible && nameVisible ? ov(ink(wammo), ink(phu)) : 0,
      gapPanelToName: nameVisible ? +(wname.getBoundingClientRect().top - quest.getBoundingClientRect().bottom).toFixed(1) : null,
      frameW: frame ? +frame.getBoundingClientRect().width.toFixed(0) : null,
    };
  });
}

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-betaui-round2-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const exe = fs.existsSync(FULL_EXE) ? FULL_EXE : (fs.existsSync(SHELL_EXE) ? SHELL_EXE : undefined);
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (exe) launchOpts.executablePath = exe;
    browser = await chromium.launch(launchOpts);

    // Trang 1: 1396x881 dsf 1.25 — A + B + C (co chinh cua user).
    {
      const vp = '1396x881-dsf125';
      const ctx = await browser.newContext({ viewport: { width: 1396, height: 881 }, deviceScaleFactor: 1.25 });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await sleep(3500);
      const b = await measureB(page);
      if (b.alpha < 0.9) { fail(`${vp} B: nen badge alpha=${b.alpha} (< 0.9, dau tieu de van xuyen qua)`); await shoot(page, `${vp}-badge`); }
      if (b.zIndex === 'auto' || parseInt(b.zIndex, 10) < 1) { fail(`${vp} B: badge z-index=${b.zIndex} (phai >= 1 de che dau)`); await shoot(page, `${vp}-badge`); }
      if (b.topElIsBadge !== true) { fail(`${vp} B: co element khac nam tren chu badge`); await shoot(page, `${vp}-badge`); }
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      await loadVT323(page);
      const a = await measureA(page);
      if (a.barH < 24) { fail(`${vp} A: thanh EXP chi cao ${a.barH}px (< 24px)`); await shoot(page, `${vp}-exp`); }
      if (a.inkBottomMargin < 2) { fail(`${vp} A: bien duoi muc EXP chi ${a.inkBottomMargin}px (< 2px, de cat tren may that)`); await shoot(page, `${vp}-exp`); }
      if (a.inkTopMargin < 2) { fail(`${vp} A: bien tren muc EXP chi ${a.inkTopMargin}px (< 2px)`); await shoot(page, `${vp}-exp`); }
      if (a.overflow > 0) { fail(`${vp} A: muc EXP tran ${a.overflow}px duoi viewport`); await shoot(page, `${vp}-exp`); }
      if (a.hotGap < 2) { fail(`${vp} A: hotbar cach thanh EXP chi ${a.hotGap}px (< 2px)`); await shoot(page, `${vp}-exp`); }
      if (a.skGap < 2) { fail(`${vp} A: banh skill cach thanh EXP chi ${a.skGap}px (< 2px)`); await shoot(page, `${vp}-exp`); }
      const c = await measureC(page);
      if (!(c.top.rows >= 2 && c.top.canScroll && !c.top.hintHidden)) { fail(`${vp} C: o dinh bang Dan phai mo+hien (canScroll=${c.top.canScroll} hintHidden=${c.top.hintHidden})`); await shoot(page, `${vp}-folk-top`); }
      if (!(c.mid.canScroll && !c.mid.hintHidden)) { fail(`${vp} C: o giua bang Dan phai mo+hien (canScroll=${c.mid.canScroll} hintHidden=${c.mid.hintHidden})`); await shoot(page, `${vp}-folk-mid`); }
      if (!(c.bot.canScroll === false && c.bot.hintHidden === true)) { fail(`${vp} C: o day bang Dan phai tat mo + an pill (canScroll=${c.bot.canScroll} hintHidden=${c.bot.hintHidden})`); await shoot(page, `${vp}-folk-bot`); }
      if (!(c.bot.lastVisH >= c.bot.lastH - 1)) { fail(`${vp} C: hang cuoi bang Dan khong hien tron o day (visH=${c.bot.lastVisH}/${c.bot.lastH})`); await shoot(page, `${vp}-folk-bot`); }
      const d = await measureD(page);
      if (d.inkOvNamePhu > 0 || d.inkOvAmmoPhu > 0) { fail(`${vp} D: muc sung de muc PHU ${d.inkOvNamePhu}/${d.inkOvAmmoPhu}px²`); await shoot(page, `${vp}-overlap`); }
      console.log(`  [${vp}] A: barH=${a.barH} inkTop=${a.inkTopMargin} inkBottom=${a.inkBottomMargin} overflow=${a.overflow} hotGap=${a.hotGap} skGap=${a.skGap} | B: badgeAlpha=${b.alpha} z=${b.zIndex} | C: top=${c.top.canScroll}/${!c.top.hintHidden} mid=${c.mid.canScroll}/${!c.mid.hintHidden} bot=${c.bot.canScroll}/${!c.bot.hintHidden} lastVis=${c.bot.lastVisH}/${c.bot.lastH} | D: gap=${d.gapPanelToName}`);
      await ctx.close();
    }

    // Trang 2: 1366x650 — D (co chinh) + A nhanh.
    {
      const vp = '1366x650';
      const page = await browser.newPage({ viewport: { width: 1366, height: 650 } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await sleep(2500);
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      await loadVT323(page);
      const a = await measureA(page);
      if (a.inkBottomMargin < 2 || a.overflow > 0) { fail(`${vp} A: bien duoi muc EXP ${a.inkBottomMargin}px / tran ${a.overflow}px`); await shoot(page, `${vp}-exp`); }
      const d = await measureD(page);
      if (d.phuVisible) { fail(`${vp} D: dong PHU van hien o man <=700px (phai an)`); await shoot(page, `${vp}-overlap`); }
      if (d.inkOvNamePhu > 0 || d.inkOvAmmoPhu > 0) { fail(`${vp} D: muc sung de muc PHU ${d.inkOvNamePhu}/${d.inkOvAmmoPhu}px²`); await shoot(page, `${vp}-overlap`); }
      if (d.gapPanelToName !== null && d.gapPanelToName < 4) { fail(`${vp} D: day panel phai cach muc sung chi ${d.gapPanelToName}px (< 4px)`); await shoot(page, `${vp}-overlap`); }
      if (d.frameW !== 152) { fail(`${vp} D: minimap rong ${d.frameW}px (cho 152px o man <=700px)`); await shoot(page, `${vp}-overlap`); }
      console.log(`  [${vp}] A: barH=${a.barH} inkBottom=${a.inkBottomMargin} | D: phuVisible=${d.phuVisible} gap=${d.gapPanelToName} frameW=${d.frameW}`);
      await page.close();
    }

    // Trang 3: 1280x720 — A + D (PHU phai hien lai + khong de).
    {
      const vp = '1280x720';
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await sleep(2500);
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      await loadVT323(page);
      const a = await measureA(page);
      if (a.inkBottomMargin < 2 || a.overflow > 0) { fail(`${vp} A: bien duoi muc EXP ${a.inkBottomMargin}px / tran ${a.overflow}px`); await shoot(page, `${vp}-exp`); }
      const d = await measureD(page);
      if (d.phuVisible) { fail(`${vp} D: dong PHU van hien o man <=770px (phai an)`); await shoot(page, `${vp}-overlap`); }
      if (d.inkOvNamePhu > 0 || d.inkOvAmmoPhu > 0) { fail(`${vp} D: muc sung de muc PHU ${d.inkOvNamePhu}/${d.inkOvAmmoPhu}px²`); await shoot(page, `${vp}-overlap`); }
      if (d.gapPanelToName !== null && d.gapPanelToName < 4) { fail(`${vp} D: day panel phai cach muc sung chi ${d.gapPanelToName}px (< 4px)`); await shoot(page, `${vp}-overlap`); }
      if (d.frameW !== 152) { fail(`${vp} D: minimap rong ${d.frameW}px (cho 152px o man <=770px)`); await shoot(page, `${vp}-overlap`); }
      console.log(`  [${vp}] A: barH=${a.barH} inkBottom=${a.inkBottomMargin} | D: phuVisible=${d.phuVisible} gap=${d.gapPanelToName} frameW=${d.frameW}`);
      await page.close();
    }

    // Trang 4: 844x390 — A o man thap.
    {
      const vp = '844x390';
      const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await sleep(2500);
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      await loadVT323(page);
      const a = await measureA(page);
      if (a.inkBottomMargin < 2 || a.overflow > 0) { fail(`${vp} A: bien duoi muc EXP ${a.inkBottomMargin}px / tran ${a.overflow}px`); await shoot(page, `${vp}-exp`); }
      if (a.hotGap < 2 || a.skGap < 2) { fail(`${vp} A: khe cum duoi ${a.hotGap}/${a.skGap}px (< 2px)`); await shoot(page, `${vp}-exp`); }
      console.log(`  [${vp}] A: barH=${a.barH} inkBottom=${a.inkBottomMargin} hotGap=${a.hotGap} skGap=${a.skGap}`);
      await page.close();
    }
  } catch (e) {
    fail(`khong chay duoc live check — ${String(e).slice(0, 300)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`check_betaui_round2: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('check_betaui_round2: OK (A/B/C/D — 1396x881 dsf1.25 + 1366x650 + 1280x720 + 844x390)');
})();
