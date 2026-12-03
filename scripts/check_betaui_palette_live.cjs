// Check live betaui-palette (3 loi phat hien tren Chrome Beta 2026-12-02 o
// viewport cao 390..800 — cac check cu chi khoa 1280x800 + 844x390):
//  1. Palette xay (phim C): hang o + mui ten truot phai vua trong viewport
//     o moi co (0px tran, mui ten khong de o nao, khe >= 4px).
//  2. Rogue tab AN / CHO MUC: dai fade mep duoi pane <= 16px; pill "Con nua"
//     khong de noi dung nhin thay (0px chong); cuon toi day thi hang cuoi
//     hien tron 100%, khong con mask, hint an.
//  3. Nut MO disabled: tuong phan hieu dung >= 4.5 (WCAG AA).
// Do that tren game chay that o 1280x720 + 1280x800 + 844x390.
// Tu spawn vite dev server tren cong scratch (5240-5242) roi tat khi xong.
// Dung: node scripts/check_betaui_palette_live.cjs
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-*-FAIL.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) {
  console.error('check_betaui_palette_live: FAIL — khong tim thay playwright-core (can /home/hatch/workspace/.pw/node_modules/playwright-core hoac /tmp/pw-shot).');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  // Betaui-palette: tren VM dung chung co the co vite cu (repo khac / code
  // cu) van giu cong 5240-5242 — fetch '/' tra 200 nhung do la code la.
  // Chi nhan server khi /src/style.css chua marker cua nhanh nay.
  for (const port of [5240, 5241, 5242]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base + 'src/style.css', { signal: AbortSignal.timeout(2000) });
        if (r.ok && (await r.text()).includes('Betaui-palette')) { ok = true; break; }
      } catch { /* chua len hoac code la */ }
    }
    if (ok) return { proc, base };
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server dung repo (cong 5240-5242 co the bi vite cu cua repo khac giu — kiem tra ps aux | grep vite).');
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

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-betaui-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

// --- 1. Palette: do pixel #textCanvas (hang tren o tranh icon, hang giua o) ---
async function probePalette(page, vp) {
  const m = await page.evaluate(() => {
    const cv = document.getElementById('textCanvas');
    const dpr = cv.width / innerWidth;
    const ctx = cv.getContext('2d');
    // Hoi lai hinh hoc that tu code game (unit = H / virtualHeight mac dinh 270).
    const unit = innerHeight / 270;
    const bu = Math.max(unit, 2.8);
    const sw = Math.round(bu * 38), sh = Math.round(bu * 38);
    const by = innerHeight - Math.round(bu * 66);
    const scanRow = (yCss, xMin) => {
      const y = Math.round(yCss * dpr);
      const img = ctx.getImageData(0, y, cv.width, 1).data;
      let firstDark = -1, lastDark = -1, firstGold = -1, lastGold = -1;
      for (let x = 0; x < cv.width; x++) {
        const r = img[x * 4], g = img[x * 4 + 1], b = img[x * 4 + 2], a = img[x * 4 + 3];
        const cssX = x / dpr;
        if (a > 100 && r < 45 && g < 45 && b < 45) { if (firstDark < 0) firstDark = cssX; lastDark = cssX; }
        if (cssX > xMin && a > 150 && r > 200 && g > 140 && g < 220 && b > 50 && b < 140) { if (firstGold < 0) firstGold = cssX; lastGold = cssX; }
      }
      return { firstDark: Math.round(firstDark), lastDark: Math.round(lastDark), firstGold: Math.round(firstGold), lastGold: Math.round(lastGold) };
    };
    // Uoc luong phai o truoc de gioi han vung quet mui ten (tranh vang game);
    // dung dung cong thuc moi cua game (cols tru 2*arrowW).
    const arrowW = Math.round(bu * 3) + 8;
    const colsEst = Math.max(3, Math.min(10, Math.floor((innerWidth - 32 - 2 * arrowW) / sw)));
    const bxEst = Math.round((innerWidth - colsEst * sw) / 2);
    const top = scanRow(by + 2, bxEst + colsEst * sw - 30);
    const mid = scanRow(by + sh / 2, bxEst + colsEst * sw - 30);
    return {
      W: innerWidth, H: innerHeight, bu: Math.round(bu * 100) / 100, sw, by,
      slotRight: Math.max(top.lastDark, mid.lastDark),
      arrowLeft: Math.min(top.firstGold < 0 ? Infinity : top.firstGold, mid.firstGold < 0 ? Infinity : mid.firstGold),
      arrowRight: Math.max(top.lastGold, mid.lastGold),
    };
  });
  return m;
}

// --- 2+3. Rogue: fade band, hint overlap, cuon toi day, tuong phan nut MO ---
async function probeRogueTab(page, vp, tab, skipTabClick) {
  if (!skipTabClick) { await page.click(`.rogue-tab[data-tab="${tab}"]`); await sleep(600); }
  return page.evaluate((tab) => {
    const pane = document.querySelector(`#rogueDialog [data-pane="${tab}"]`);
    const hint = document.querySelector('#rogueScrollHint');
    const rows = [...pane.querySelectorAll('.rogue-row')];
    const last = rows[rows.length - 1];
    const pr = pane.getBoundingClientRect();
    const lr = last.getBoundingClientRect();
    const btn = last.querySelector('.rogue-buy');
    const br = btn ? btn.getBoundingClientRect() : null;
    const hr = hint.getBoundingClientRect();
    const hintVisible = !hint.hidden && getComputedStyle(hint).display !== 'none' && hr.height > 0;
    // Dai fade that tu computed mask-image: "calc(100% - Npx)" -> Npx;
    // dang "N%" cu -> (100-N)% chieu cao pane. Khong cuon thi khong co
    // mask (can-scroll tat) -> fade = 0, khong phai loi.
    const canScrollCls = pane.classList.contains('can-scroll');
    const mask = canScrollCls ? (getComputedStyle(pane).maskImage || getComputedStyle(pane).webkitMaskImage || '') : '';
    let fadePx = canScrollCls ? null : 0;
    const mCalc = mask.match(/calc\(100%\s*-\s*(\d+(?:\.\d+)?)px\)/);
    const mPct = mask.match(/(\d+(?:\.\d+)?)%/);
    if (mCalc) fadePx = parseFloat(mCalc[1]);
    else if (mPct) fadePx = Math.round(pr.height * (100 - parseFloat(mPct[1])) / 100);
    // Chong giua hint va phan hang cuoi NHIN THAY (cat theo pane) — chi
    // tinh khi ca 2 chieu >= 1px (nhu check_hud_layout_live), neu khong
    // la '0x0' (rong chong ma cao chong = 0 thi dien tich = 0).
    const visTop = Math.max(lr.top, pr.top, 0);
    const visBottom = Math.min(lr.bottom, pr.bottom, innerHeight);
    const ox = hintVisible ? Math.max(0, Math.min(lr.right, hr.right) - Math.max(lr.left, hr.left)) : 0;
    const oy = hintVisible ? Math.max(0, Math.min(visBottom, hr.bottom) - Math.max(visTop, hr.top)) : 0;
    const hintOverlap = (Math.round(ox) >= 1 && Math.round(oy) >= 1) ? `${Math.round(ox)}x${Math.round(oy)}` : '0x0';
    // Tuong phan hieu dung nut MO cuoi (composite bg + opacity).
    const parse = (s) => {
      const mm = s.match(/rgba?\(([^)]+)\)/);
      if (!mm) return null;
      const pp = mm[1].split(',').map(Number);
      return { r: pp[0], g: pp[1], b: pp[2], a: pp.length > 3 ? pp[3] : 1 };
    };
    const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) });
    const lum = (c) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    let ratio = null;
    if (btn) {
      const cs = getComputedStyle(btn);
      let op = parseFloat(cs.opacity);
      let anc = btn.parentElement;
      while (anc) { const o = parseFloat(getComputedStyle(anc).opacity); if (!isNaN(o)) op *= o; anc = anc.parentElement; }
      const fg0 = parse(cs.color) || { r: 255, g: 255, b: 255, a: 1 };
      const chain = [];
      let n = btn;
      while (n && n !== document.documentElement) { chain.unshift(n); n = n.parentElement; }
      let bg = { r: 8, g: 7, b: 6 };
      for (const node of chain) { const c = parse(getComputedStyle(node).backgroundColor); if (c && c.a > 0) bg = over(c, bg); }
      const fg = over({ r: fg0.r, g: fg0.g, b: fg0.b, a: fg0.a * op }, bg);
      const L1 = lum(fg), L2 = lum(bg);
      ratio = Math.round(((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)) * 100) / 100;
    }
    return {
      tab, paneH: Math.round(pr.height), scrollH: pane.scrollHeight, clientH: pane.clientHeight,
      lastRowH: Math.round(lr.height),
      lastRowVisibleH: Math.round(Math.max(0, visBottom - visTop)),
      btnLabel: btn ? btn.textContent.trim() : null,
      btnDisabled: btn ? btn.disabled : null,
      btnContrast: ratio,
      fadePx, mask: mask.slice(0, 90),
      hintVisible, hintOverlap,
      canScroll: pane.classList.contains('can-scroll'),
      // Trang thai khi cuon toi day (do o buoc 2, truyen qua dataset tam).
      atBottom: pane.dataset.betauiBottom === '1',
    };
  }, tab);
}

async function probeRogueTabBottom(page, vp, tab) {
  await page.evaluate((tab) => {
    const pane = document.querySelector(`#rogueDialog [data-pane="${tab}"]`);
    pane.scrollTop = pane.scrollHeight;
    pane.dataset.betauiBottom = '1';
  }, tab);
  await sleep(400);
  const m = await probeRogueTab(page, vp, tab, true); // khong click lai tab (click reset scrollTop=0)
  await page.evaluate((tab) => {
    const pane = document.querySelector(`#rogueDialog [data-pane="${tab}"]`);
    pane.scrollTop = 0;
    delete pane.dataset.betauiBottom;
  }, tab);
  await sleep(300);
  return m;
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });

  // --- Rogue truoc (tu lobby, khong can vao run) ---
  await page.click('#openRogueFromStartBtn'); await sleep(900);
  for (const tab of ['charms', 'dogs']) {
    const m = await probeRogueTab(page, vp, tab);
    if (m.fadePx === null) { fail(`${vp} rogue ${tab}: khong doc duoc dai fade tu mask (${m.mask})`); await shoot(page, `${vp}-rogue-${tab}-mask`); }
    else if (m.fadePx > 16) { fail(`${vp} rogue ${tab}: dai fade ${m.fadePx}px > 16px (hang cuoi bi mo)`); await shoot(page, `${vp}-rogue-${tab}-fade`); }
    if (m.hintVisible && m.hintOverlap !== '0x0') { fail(`${vp} rogue ${tab}: pill de hang cuoi ${m.hintOverlap}`); await shoot(page, `${vp}-rogue-${tab}-hint`); }
    if (m.btnDisabled && (m.btnContrast === null || m.btnContrast < 4.5)) { fail(`${vp} rogue ${tab}: nut "${m.btnLabel}" tuong phan ${m.btnContrast} < 4.5`); await shoot(page, `${vp}-rogue-${tab}-contrast`); }
    // Cuon toi day: hang cuoi phai hien tron, het mask, hint an.
    const b = await probeRogueTabBottom(page, vp, tab);
    if (b.lastRowVisibleH !== b.lastRowH) { fail(`${vp} rogue ${tab}: cuon toi day hang cuoi chi hien ${b.lastRowVisibleH}/${b.lastRowH}px`); await shoot(page, `${vp}-rogue-${tab}-bottom`); }
    if (b.canScroll) { fail(`${vp} rogue ${tab}: cuon toi day ma can-scroll van bat (mask chua tat)`); await shoot(page, `${vp}-rogue-${tab}-bottom`); }
    if (b.hintVisible) { fail(`${vp} rogue ${tab}: cuon toi day ma hint van hien`); await shoot(page, `${vp}-rogue-${tab}-bottom`); }
    console.log(`  [${vp}] rogue ${tab}: paneH=${m.paneH} fade=${m.fadePx}px hintOverlap=${m.hintOverlap} contrast=${m.btnContrast} | day: hien ${b.lastRowVisibleH}/${b.lastRowH}px canScroll=${b.canScroll} hint=${b.hintVisible}`);
  }
  await page.keyboard.press('Escape'); await sleep(400);

  // --- Palette (vao run, phim C) ---
  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) { fail(`${vp}: chapter card khong mat sau 20s`); await shoot(page, `${vp}-palette-chapter`); }
  await sleep(500);
  // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau deploy,
  // phim (C) bi chan khi modal mo nen palette khong mo duoc. Chon 1 draft
  // truoc (nhu nguoi choi that).
  const draftOpen = await page.evaluate(() => {
    const d = document.querySelector('#framePickDialog');
    return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
  });
  if (draftOpen) {
    await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
    await sleep(1200);
  }
  await page.keyboard.press('KeyC'); await sleep(800);
  const p = await probePalette(page, vp);
  if (p.slotRight >= p.W - 8) { fail(`${vp} palette: o phai het o x=${p.slotRight}, vuot gioi han ${p.W - 8}`); await shoot(page, `${vp}-palette-overflow`); }
  if (Number.isFinite(p.arrowLeft) && p.arrowLeft <= p.slotRight + 4) { fail(`${vp} palette: mui ten trai x=${p.arrowLeft} de/sat o cuoi (phai o ${p.slotRight})`); await shoot(page, `${vp}-palette-arrow`); }
  if (p.arrowRight >= p.W - 4) { fail(`${vp} palette: mui ten phai vuot mep (tip x=${p.arrowRight}, W=${p.W})`); await shoot(page, `${vp}-palette-arrow`); }
  console.log(`  [${vp}] palette: bu=${p.bu} sw=${p.sw} o-phai=${p.slotRight} mui-ten ${Number.isFinite(p.arrowLeft) ? p.arrowLeft : '-'}..${p.arrowRight} (W=${p.W})`);
  await page.keyboard.press('KeyC'); await sleep(300);
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const [vp, W, H] of [['1280x720', 1280, 720], ['1280x800', 1280, 800], ['844x390', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await sleep(2500);
        await runViewport(page, vp, W, H);
      } catch (e) {
        fail(`${vp}: loi chay probe — ${String(e).slice(0, 300)}`);
      } finally {
        await page.close();
      }
    }
  } catch (e) {
    fail(`khong chay duoc live check — ${String(e).slice(0, 300)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`check_betaui_palette_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('check_betaui_palette_live: OK (palette 0px tran + mui ten khong de o; rogue fade <=16px, hint 0px chong, hang cuoi tron khi cuon day, nut MO contrast >= 4.5 — 3 co x 2 tab)');
})();
