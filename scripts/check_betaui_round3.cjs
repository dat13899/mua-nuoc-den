// BetaUI Round3 — hoi quy 2 loi con lai sau test lai tren Chrome Beta that
// (viewport 1396x881) ngay 2026-12-02 13:22-13:27, master 934a0b7.
//
// B: vet trang van cat badge menu. Round2 (nen dac + z-index 2 + khe 8px)
//    chi che duoc phan dau nam TRONG hop badge; chop dau "Ù" cua tieu de
//    lon (VT323 88px, ban font xau nhat tran 37px len tren khoi h1) van lo
//    4.5px len tren mep plaque (do pixel: vet trang dung x271-291 y29-33
//    o 1396x881, dung cho "TẬN" + sat "//"). Check cu chi do alpha/
//    z-index/1 diem elementFromPoint — va Range/elementFromPoint MU ve
//    tran nay (font metrics cat hop muc ve 46px) — nen PASS gia. Fix:
//    khe badge->tieu de 40px (chop dau xuong 2.8px duoi day badge, hien
//    tron trong khe, khong bi plaque cat). Check moi DO PIXEL THAT: chup
//    vung badge, giai ma PNG trong trang (canvas), dem pixel trang
//    (R,G,B>200) trong vung [tren badge 12px .. day badge] — phai = 0 —
//    voi font VT323 fixture (ban xau nhat); + guard: dau van hien duoi
//    badge (khong bi cat mat).
// C: bang Dan — pill + mo van hien o day tren Beta du Round2 da toggle
//    theo scrollTop + listener scroll. Nguyen nhan kha di nhat: cue chi
//    cap nhat khi co su kien scroll; layout doi sau khi cue chay (font
//    load xong lam hang cao them -> scrollHeight tang) thi cue ket dinh o
//    trang thai cu. Fix: vong rAF hoi lai cue moi khung khi dialog mo +
//    ResizeObserver can lai maxHeight khi list doi co. Check moi: test
//    STALE-CUE — cuon day (cue tat) -> lam hang cuoi cao them KHONG cuon
//    -> doi 600ms -> cue phai BAT lai; cuon day moi -> tat lai. + giu 3
//    trang thai top/mid/bottom cua Round2.
// D: xac nhan lai khe "SUNG LUC CU" vs "PHU: 0/2 viec" o 1366x650 (Round2
//    do khe 28.1px) — khong sua code, chi assert lai.
//
// Dung Chromium DAY DU de giong Beta that nhat, roi ve headless_shell neu
// khong co. Tu spawn vite dev server tren cong scratch 5281-5283 (TRASH
// cong 5261-5263: cac server vite cu cua nhom round2 van song o do va
// vite tu nhay cong khi cong bi chiem — phai verify fingerprint
// /src/style.css + /src/ui.ts KHOP code local tren 2 marker cua fix de
// chac server dung checkout nay, khong do nham code cu; spawn vite truc
// tiep bang node de kill la chet that). Tat server khi xong.
// Dung: node scripts/check_betaui_round3.cjs
// (da wire vao `npm run check`, ngay sau check_betaui_round2.cjs).
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-round3-*-FAIL.png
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
  console.error('check_betaui_round3: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  // Bai hoc vong 3: (1) vite FALLBACK SILENTLY sang cong ke neu cong bi
  // chiem — check co the do nham server cu cua nhom khac; (2) spawn qua
  // `npm run dev` roi kill npm KHONG giet duoc tien trinh vite con (no
  // song mai o cong cu). Giai phap: spawn vite TRUC TIEP bang node (kill
  // la chet that), BO QUA cong nao da co server tra loi truoc khi spawn,
  // va verify code phuc vu == code local tren 2 marker cua fix (style.css
  // 'margin-bottom: 40px', ui.ts 'folkCueTick') — phan biet duoc nhom
  // chua fix voi nhom da fix.
  const localCss = fs.readFileSync(path.join(ROOT, 'src', 'style.css'), 'utf8');
  const localUi = fs.readFileSync(path.join(ROOT, 'src', 'ui.ts'), 'utf8');
  const localHasB = localCss.includes('margin-bottom: 40px');
  const localHasC = localUi.includes('folkCueTick');
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  for (const port of [5281, 5282, 5283]) {
    try {
      const r = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) { console.log(`  (cong ${port} da co server cu — bo qua)`); continue; }
    } catch { /* cong trong */ }
    const proc = spawn(process.execPath, [viteBin, '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const css = await (await fetch(`${base}src/style.css`, { signal: AbortSignal.timeout(5000) })).text();
        const ui = await (await fetch(`${base}src/ui.ts`, { signal: AbortSignal.timeout(5000) })).text();
        if (!css.includes('.lobby-brand .modal-badge')) continue;
        if (css.includes('margin-bottom: 40px') !== localHasB) continue;
        if (ui.includes('folkCueTick') !== localHasC) continue;
        ok = true; break;
      } catch { /* chua len */ }
    }
    if (ok) return { proc, base, port };
    proc.kill('SIGTERM');
    await sleep(500);
  }
  throw new Error('khong khoi dong duoc vite dev server dung code local (cong 5281-5283).');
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
    await document.fonts.load('88px VT323', 'MÙA NƯỚC ĐEN');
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

// --- B: do pixel that vung badge ---
// Chup clip [tren badge 12px .. day badge + 16px], giai ma trong trang
// bang canvas, dem pixel trang (R,G,B>200). Tra ve {above: so pixel
// trang trong [tren 12px .. day badge] (phai = 0), below: so pixel trang
// trong [day badge .. day badge+16px] (phai > 0 — dau van hien, khong bi cat)}.
async function measureBPixels(page) {
  const badge = await page.evaluate(() => {
    const b = document.querySelector('.lobby-brand .modal-badge');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
  });
  if (!badge) return { err: 'khong thay badge' };
  const clip = { x: Math.max(0, badge.left - 6), y: Math.max(0, badge.top - 14), width: badge.w + 12, height: badge.h + 14 + 16 };
  const buf = await page.screenshot({ clip });
  const b64 = buf.toString('base64');
  return page.evaluate(async ({ b64, badgeTop, badgeBottom, clipY }) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:image/png;base64,${b64}`; });
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    // Toa do anh (device px) -> y CSS: clipY la y CSS cua mep tren clip.
    // Anh co chieu cao = clip.height * DSF; ti le k = naturalHeight / hCss.
    const hCss = (badgeBottom + 16) - (badgeTop - 14);
    const k = img.naturalHeight / hCss; // device px / CSS px
    const yTopCss = clipY;
    let above = 0, below = 0;
    for (let y = 0; y < img.naturalHeight; y++) {
      const yCss = yTopCss + y / k;
      for (let x = 0; x < img.naturalWidth; x++) {
        const i = (y * img.naturalWidth + x) * 4;
        if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) {
          if (yCss < badgeBottom) above++;
          else below++;
        }
      }
    }
    return { above, below, badgeTop, badgeBottom, imgW: img.naturalWidth, imgH: img.naturalHeight, k: +k.toFixed(2) };
  }, { b64, badgeTop: badge.top, badgeBottom: badge.bottom, clipY: clip.y });
}

// --- C: bang Dan 3 trang thai (nhu Round2) ---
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

// --- C2: test STALE-CUE — layout doi KHONG co scroll event ---
// Mo dialog -> cuon day (cue tat) -> lam hang cuoi cao them (them chu dai,
// xuong nhieu dong) KHONG cuon -> doi 600ms -> cue phai BAT lai (con dan
// phia duoi). Code cu: cue ket o tat. Sau do cuon day moi -> tat lai.
async function measureCStale(page) {
  const state = () => page.evaluate(() => {
    const l = document.querySelector('#folkList');
    const hint = document.querySelector('#folkScrollHint');
    return { scrollTop: +l.scrollTop.toFixed(1), scrollH: +l.scrollHeight.toFixed(1), canScroll: l.classList.contains('can-scroll'), hintHidden: hint ? hint.hidden : null };
  });
  await page.keyboard.press('KeyI');
  await sleep(1000);
  await page.evaluate(() => { const l = document.querySelector('#folkList'); l.scrollTop = l.scrollHeight; });
  await sleep(400);
  const bot1 = await state();
  const inj = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#folkList .folk-row')];
    const last = rows[rows.length - 1];
    const small = last.querySelector('.folk-name small');
    const before = document.querySelector('#folkList').scrollHeight;
    small.textContent += ' · ' + 'Vườn rau sau nhà, ruộng bần thần, chòi canh ven sông. '.repeat(12);
    return new Promise((res) => requestAnimationFrame(() => res({ before, after: document.querySelector('#folkList').scrollHeight })));
  });
  await sleep(600);
  const stale = await state();
  await page.evaluate(() => { const l = document.querySelector('#folkList'); l.scrollTop = l.scrollHeight; });
  await sleep(400);
  const bot2 = await state();
  await page.keyboard.press('KeyI');
  await sleep(500);
  return { bot1, inj, stale, bot2 };
}

// --- D: ten sung vs dong PHU (nhu Round2) ---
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
    const phuVisible = !!(phu && getComputedStyle(phu).display !== 'none' && !phu.hidden);
    const nameVisible = !!(wname && getComputedStyle(wname).display !== 'none' && wname.getBoundingClientRect().width > 0);
    return {
      vh: innerHeight, phuVisible, nameVisible,
      inkOvNamePhu: phuVisible && nameVisible ? ov(ink(wname), ink(phu)) : 0,
      inkOvAmmoPhu: phuVisible && nameVisible ? ov(ink(wammo), ink(phu)) : 0,
      gapPanelToName: nameVisible ? +(wname.getBoundingClientRect().top - quest.getBoundingClientRect().bottom).toFixed(1) : null,
    };
  });
}

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-betaui-round3-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

async function killServer(server) {
  if (!server) return;
  try { server.proc.kill('SIGTERM'); } catch { /* bo qua */ }
  // Doi cong that su dong; neu SIGTERM khong du thi SIGKILL.
  for (let i = 0; i < 10; i++) {
    await sleep(200);
    try {
      const r = await fetch(`http://localhost:${server.port}/`, { signal: AbortSignal.timeout(500) });
      if (!r.ok) return;
    } catch { return; }
  }
  try { server.proc.kill('SIGKILL'); } catch { /* bo qua */ }
}

(async () => {
  let server = null;
  let browser = null;
  let exitCode = 0;
  try {
    server = await startServer();
    const exe = fs.existsSync(FULL_EXE) ? FULL_EXE : (fs.existsSync(SHELL_EXE) ? SHELL_EXE : undefined);
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (exe) launchOpts.executablePath = exe;
    browser = await chromium.launch(launchOpts);

    // Trang 1: 1396x881 dsf 1.25 — B pixel + C 3 trang thai + C stale + D.
    {
      const vp = '1396x881-dsf125';
      const ctx = await browser.newContext({ viewport: { width: 1396, height: 881 }, deviceScaleFactor: 1.25 });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await loadVT323(page);
      await sleep(3000);
      const b = await measureBPixels(page);
      if (b.err) { fail(`${vp} B: ${b.err}`); }
      else {
        if (b.above > 0) { fail(`${vp} B: con ${b.above} pixel trang trong/tren vung badge (vet dau "Ù" van lo qua plaque)`); await shoot(page, `${vp}-badge`); }
        if (b.below <= 0) { fail(`${vp} B: khong thay dau "Ù" hien duoi badge (co the bi cat mat)`); await shoot(page, `${vp}-badge`); }
      }
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      const c = await measureC(page);
      if (!(c.top.rows >= 2 && c.top.canScroll && !c.top.hintHidden)) { fail(`${vp} C: o dinh bang Dan phai mo+hien (canScroll=${c.top.canScroll} hintHidden=${c.top.hintHidden})`); await shoot(page, `${vp}-folk-top`); }
      if (!(c.mid.canScroll && !c.mid.hintHidden)) { fail(`${vp} C: o giua bang Dan phai mo+hien (canScroll=${c.mid.canScroll} hintHidden=${c.mid.hintHidden})`); await shoot(page, `${vp}-folk-mid`); }
      if (!(c.bot.canScroll === false && c.bot.hintHidden === true)) { fail(`${vp} C: o day bang Dan phai tat mo + an pill (canScroll=${c.bot.canScroll} hintHidden=${c.bot.hintHidden})`); await shoot(page, `${vp}-folk-bot`); }
      if (!(c.bot.lastVisH >= c.bot.lastH - 1)) { fail(`${vp} C: hang cuoi bang Dan khong hien tron o day (visH=${c.bot.lastVisH}/${c.bot.lastH})`); await shoot(page, `${vp}-folk-bot`); }
      const cs = await measureCStale(page);
      if (cs.inj.after - cs.inj.before < 10) { fail(`${vp} C-stale: inject khong lam hang cao them (before=${cs.inj.before} after=${cs.inj.after}) — test vo hieu`); }
      else {
        if (!(cs.bot1.canScroll === false && cs.bot1.hintHidden === true)) { fail(`${vp} C-stale: o day lan 1 cue phai tat (canScroll=${cs.bot1.canScroll} hintHidden=${cs.bot1.hintHidden})`); }
        if (!(cs.stale.canScroll === true && cs.stale.hintHidden === false)) { fail(`${vp} C-stale: hang cao them KHONG cuon ma cue van tat — cue ket dinh (canScroll=${cs.stale.canScroll} hintHidden=${cs.stale.hintHidden})`); await shoot(page, `${vp}-folk-stale`); }
        if (!(cs.bot2.canScroll === false && cs.bot2.hintHidden === true)) { fail(`${vp} C-stale: o day lan 2 cue phai tat lai (canScroll=${cs.bot2.canScroll} hintHidden=${cs.bot2.hintHidden})`); }
      }
      const d = await measureD(page);
      if (d.inkOvNamePhu > 0 || d.inkOvAmmoPhu > 0) { fail(`${vp} D: muc sung de muc PHU ${d.inkOvNamePhu}/${d.inkOvAmmoPhu}px²`); await shoot(page, `${vp}-overlap`); }
      console.log(`  [${vp}] B: pixelTrangTrenBadge=${b.above} duoiBadge=${b.below} | C: top=${c.top.canScroll}/${!c.top.hintHidden} mid=${c.mid.canScroll}/${!c.mid.hintHidden} bot=${c.bot.canScroll}/${!c.bot.hintHidden} lastVis=${c.bot.lastVisH}/${c.bot.lastH} | C-stale: ${cs.stale.canScroll}/${!cs.stale.hintHidden} (sau inject +${cs.inj.after - cs.inj.before}px) | D: gap=${d.gapPanelToName}`);
      await ctx.close();
    }

    // Trang 2: 1366x650 — B pixel + D (co chinh).
    {
      const vp = '1366x650';
      const page = await browser.newPage({ viewport: { width: 1366, height: 650 } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await loadVT323(page);
      await sleep(2500);
      const b = await measureBPixels(page);
      if (b.err) { fail(`${vp} B: ${b.err}`); }
      else {
        if (b.above > 0) { fail(`${vp} B: con ${b.above} pixel trang trong/tren vung badge`); await shoot(page, `${vp}-badge`); }
        if (b.below <= 0) { fail(`${vp} B: khong thay dau "Ù" hien duoi badge`); await shoot(page, `${vp}-badge`); }
      }
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      const d = await measureD(page);
      if (d.phuVisible) { fail(`${vp} D: dong PHU van hien o man <=770px (phai an)`); await shoot(page, `${vp}-overlap`); }
      if (d.inkOvNamePhu > 0 || d.inkOvAmmoPhu > 0) { fail(`${vp} D: muc sung de muc PHU ${d.inkOvNamePhu}/${d.inkOvAmmoPhu}px²`); await shoot(page, `${vp}-overlap`); }
      if (d.gapPanelToName !== null && d.gapPanelToName < 4) { fail(`${vp} D: day panel cach muc sung chi ${d.gapPanelToName}px (< 4px)`); await shoot(page, `${vp}-overlap`); }
      console.log(`  [${vp}] B: pixelTrangTrenBadge=${b.above} duoiBadge=${b.below} | D: phuVisible=${d.phuVisible} gap=${d.gapPanelToName}`);
      await page.close();
    }

    // Trang 3: 1280x720 — B pixel + C nhanh.
    {
      const vp = '1280x720';
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await loadVT323(page);
      await sleep(2500);
      const b = await measureBPixels(page);
      if (b.err) { fail(`${vp} B: ${b.err}`); }
      else {
        if (b.above > 0) { fail(`${vp} B: con ${b.above} pixel trang trong/tren vung badge`); await shoot(page, `${vp}-badge`); }
        if (b.below <= 0) { fail(`${vp} B: khong thay dau "Ù" hien duoi badge`); await shoot(page, `${vp}-badge`); }
      }
      if (!await enterVillage(page)) fail(`${vp}: chapter card khong mat sau 20s`);
      const c = await measureC(page);
      if (!(c.bot.canScroll === false && c.bot.hintHidden === true)) { fail(`${vp} C: o day bang Dan phai tat mo + an pill`); await shoot(page, `${vp}-folk-bot`); }
      if (!(c.bot.lastVisH >= c.bot.lastH - 1)) { fail(`${vp} C: hang cuoi bang Dan khong hien tron o day`); await shoot(page, `${vp}-folk-bot`); }
      console.log(`  [${vp}] B: pixelTrangTrenBadge=${b.above} duoiBadge=${b.below} | C: bot=${c.bot.canScroll}/${!c.bot.hintHidden} lastVis=${c.bot.lastVisH}/${c.bot.lastH}`);
      await page.close();
    }

    // Trang 4: 844x390 — B pixel (lobby cuon, badge van o dau).
    {
      const vp = '844x390';
      const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await loadVT323(page);
      await sleep(2500);
      const b = await measureBPixels(page);
      if (b.err) { fail(`${vp} B: ${b.err}`); }
      else {
        if (b.above > 0) { fail(`${vp} B: con ${b.above} pixel trang trong/tren vung badge`); await shoot(page, `${vp}-badge`); }
        if (b.below <= 0) { fail(`${vp} B: khong thay dau "Ù" hien duoi badge`); await shoot(page, `${vp}-badge`); }
      }
      console.log(`  [${vp}] B: pixelTrangTrenBadge=${b.above} duoiBadge=${b.below}`);
      await page.close();
    }

    console.log(failures.length === 0 ? 'check_betaui_round3: OK (B/C/D — 1396x881 dsf1.25 + 1366x650 + 1280x720 + 844x390)' : `check_betaui_round3: FAIL (${failures.length} loi)`);
    exitCode = failures.length === 0 ? 0 : 1;
  } catch (e) {
    console.error('check_betaui_round3: FAIL —', e && e.message ? e.message : e);
    exitCode = 1;
  } finally {
    // GHI CHU: process.exit() trong try SE BO QUA finally — nen exitCode
    // chi duoc dung SAU khi finally da tat browser + server.
    try { if (browser) await browser.close(); } catch { /* bo qua */ }
    await killServer(server);
  }
  process.exit(exitCode);
})();
