// Do that overlap cua ho pill hint o trang thai mac dinh (scrollTop=0)
// bang getBoundingClientRect — Audit6-fix-ui (R-D#4 hoi quy).
//
// Assert tinh trong check_hud_layout.ts chi khoa CO CHE (hint la footer
// in-flow) nen khong bat duoc hoi quy nay: round 2 pass het assert tinh
// ma pill van de dong o mac dinh. Check nay do that tren game chay that:
// mo tung panel o 1280x800 + 844x390, do overlap giua hint va phan NOI
// DUNG NHIN THAY (rect da cat theo scrollport — hang bi cat boi pane
// khong tinh, chi phan hien thi that su bi hint de moi tinh).
//
// Tu spawn vite dev server tren cong scratch (5240-5242) roi tat khi xong
// nen chay doc lap duoc, khong can dev server chay san.
// Dung: node scripts/check_hud_layout_live.cjs
// (da wire vao `npm run check`, ngay sau check_hud_layout.ts).
// Anh khi FAIL: ~/workspace/pilot-previews/check-hud-layout-live-*-FAIL.png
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
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) {
  console.error('check_hud_layout_live: FAIL — khong tim thay playwright-core (can /home/hatch/workspace/.pw/node_modules/playwright-core hoac /tmp/pw-shot).');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  for (const port of [5240, 5241, 5242]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5240-5242).');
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

// Do overlap VISIBLE giua hint va cac la trong container: rect moi la cat
// theo tat ca scrollport to tien (overflow-y auto/scroll) + viewport truoc
// khi giao voi hint. Tra ve { overlap: "WxH" lon nhat, hintVisible, overflow }.
async function pillProbe(page, o) {
  return page.evaluate((o) => {
    const hint = document.querySelector(o.hintSel);
    if (!hint) return { error: 'khong thay hint ' + o.hintSel };
    const hr = hint.getBoundingClientRect();
    const cs = getComputedStyle(hint);
    const hintVisible = cs.display !== 'none' && cs.visibility !== 'hidden' && hr.width > 0 && hr.height > 0;
    const cont = o.containerSel ? document.querySelector(o.containerSel) : document;
    if (!cont) return { error: 'khong thay container ' + o.containerSel };
    const overflow = o.containerSel ? Math.round(cont.scrollHeight - cont.clientHeight) : 0;
    const out = { hintVisible, overflow, scrollTop: o.containerSel ? cont.scrollTop : 0, maxOver: '0x0', maxText: '' };
    if (!hintVisible) return out;
    // Hop cat: viewport + moi scrollport to tien cua hint (hint nam ngoai
    // vung cuon thi khong cat; hang nam trong vung cuon thi cat theo no).
    const clipBoxes = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
    let anc = cont.parentElement;
    while (anc) {
      const oy = getComputedStyle(anc).overflowY;
      if (oy === 'auto' || oy === 'scroll') {
        const r = anc.getBoundingClientRect();
        clipBoxes.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      anc = anc.parentElement;
    }
    const clip = (r) => {
      let b = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      for (const c of clipBoxes) {
        b = { left: Math.max(b.left, c.left), top: Math.max(b.top, c.top), right: Math.min(b.right, c.right), bottom: Math.min(b.bottom, c.bottom) };
      }
      // Cat theo chinh container neu no la scroller (hang bi cat boi pane).
      if (o.containerSel) {
        const cr = cont.getBoundingClientRect();
        b = { left: Math.max(b.left, cr.left), top: Math.max(b.top, cr.top), right: Math.min(b.right, cr.right), bottom: Math.min(b.bottom, cr.bottom) };
      }
      return b;
    };
    let best = 0;
    cont.querySelectorAll(o.rowSel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) return;
      const v = clip(r);
      const ox = Math.max(0, Math.min(v.right, hr.right) - Math.max(v.left, hr.left));
      const oy = Math.max(0, Math.min(v.bottom, hr.bottom) - Math.max(v.top, hr.top));
      const area = Math.round(ox) * Math.round(oy);
      if (Math.round(ox) >= 1 && Math.round(oy) >= 1 && area > best) {
        best = area;
        out.maxOver = `${Math.round(ox)}x${Math.round(oy)}`;
        out.maxText = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50);
      }
    });
    return out;
  }, o);
}

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-hud-layout-live-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  const tag = (panel, res) => `${vp} ${panel}: hintVisible=${res.hintVisible} overflow=${res.overflow} maxOver=${res.maxOver}${res.maxText ? ` (${res.maxText})` : ''}`;
  const expect = async (panel, res, shotName) => {
    if (res.error) { fail(`${vp} ${panel}: ${res.error}`); await shoot(page, `${vp}-${shotName}`); return; }
    // Co noi dung thua + chua cuon toi day => hint PHAI hien (neu khong la D#6).
    if (res.overflow > 4 && res.scrollTop === 0 && !res.hintVisible) {
      fail(`${vp} ${panel}: hint an du noi dung thua ${res.overflow}px (mat dau hieu cuon)`);
      await shoot(page, `${vp}-${shotName}`);
    }
    // Hint hien thi KHONG duoc de noi dung nhin thay (0px chong o mac dinh).
    if (res.hintVisible && res.maxOver !== '0x0') {
      fail(`${vp} ${panel}: hint de noi dung ${res.maxOver} o scrollTop=0 — ${tag(panel, res)}`);
      await shoot(page, `${vp}-${shotName}`);
    }
  };

  // LOBBY (truoc deploy): hint chi duoc hien khi thua hon 1 dong VA man
  // thap (<=520px, footer co dinh o day). Betaui-menu: o 521-800px footer
  // nam trong dong cuon nen pill fixed bottom:84px roi vao giua hang nut
  // (720: de GIA TRUYEN 138x29 + MO KHOA 4x29) — CSS an pill o do, hang
  // nut nua hien o mep duoi lam dau hieu cuon thay the.
  let r = await pillProbe(page, { hintSel: '.lobby-scroll-hint', containerSel: '#startDialog', rowSel: 'button' });
  if (r.error) { fail(`${vp} lobby: ${r.error}`); }
  else {
    const shell = await page.evaluate(() => { const e = document.querySelector('.lobby-shell'); return e ? e.scrollHeight - e.clientHeight : -1; });
    const hintExpected = shell > 28 && H <= 520;
    if (hintExpected && !r.hintVisible) fail(`${vp} lobby: thua ${shell}px ma hint an (mat dau hieu cuon)`);
    if (!hintExpected && r.hintVisible) fail(`${vp} lobby: hint hien khi khong duoc phep (thua ${shell}px, cao ${H}px)`);
    if (r.hintVisible && r.maxOver !== '0x0') fail(`${vp} lobby: hint de nut ${r.maxOver} — ${tag('lobby', r)}`);
  }
  // LAB + CODEX tu lobby.
  await page.click('#openLabFromStartBtn'); await sleep(800);
  await expect('lab', await pillProbe(page, { hintSel: '#labDialog .scroll-hint', containerSel: '#labDialog .modal-scroll', rowSel: '#labUpgradesList > *, .modal-actions button' }), 'lab');
  await page.evaluate(() => { const b = document.querySelector('#closeLabBtn'); if (b) b.click(); }); await sleep(500);
  await page.click('#openCodexFromStartBtn'); await sleep(800);
  await expect('codex', await pillProbe(page, { hintSel: '#codexDialog .scroll-hint', containerSel: '#codexDialog .modal-scroll', rowSel: '#codexContent > *, .codex-tabs button, .modal-actions button' }), 'codex');
  await page.evaluate(() => { const b = document.querySelector('#closeCodexBtn'); if (b) b.click(); }); await sleep(500);

  // Vao run.
  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s (game co the ket thuc som?)`);
  await sleep(500);

  // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau deploy,
  // HUD an (body overlay-open) nen #questMenuHeader rect 0x0 — click doi
  // mai cung timeout. Chon 1 draft truoc khi do panel (nhu nguoi choi that).
  const draftOpen = await page.evaluate(() => {
    const d = document.querySelector('#framePickDialog');
    return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
  });
  if (draftOpen) {
    await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
    await sleep(1200);
  }

  // QUEST mac dinh + cuon day (hint phai an).
  await page.click('#questMenuHeader'); await sleep(700);
  await expect('quest', await pillProbe(page, { hintSel: '#questScrollHint', containerSel: '#questMenuBody', rowSel: '.quest-item, .quest-group-header' }), 'quest');
  await page.evaluate(() => { const b = document.querySelector('#questMenuBody'); if (b) b.scrollTop = b.scrollHeight; }); await sleep(400);
  r = await pillProbe(page, { hintSel: '#questScrollHint', containerSel: '#questMenuBody', rowSel: '.quest-item' });
  if (r.hintVisible) fail(`${vp} quest: cuon toi day ma hint van hien`);
  await page.click('#questMenuHeader'); await sleep(400);

  // KEYHELP mac dinh + cuon day.
  await page.keyboard.press('KeyH'); await sleep(700);
  await expect('keyhelp', await pillProbe(page, { hintSel: '#controlsScrollHint', containerSel: '#controlsPanel .controls-list', rowSel: 'li' }), 'keyhelp');
  await page.evaluate(() => { const b = document.querySelector('#controlsPanel .controls-list'); if (b) b.scrollTop = b.scrollHeight; }); await sleep(400);
  r = await pillProbe(page, { hintSel: '#controlsScrollHint', containerSel: '#controlsPanel .controls-list', rowSel: 'li' });
  if (r.hintVisible) fail(`${vp} keyhelp: cuon toi day ma hint van hien`);
  await page.keyboard.press('KeyH'); await sleep(400);

  // PAUSE mac dinh + cuon day.
  await page.keyboard.press('Escape'); await sleep(700);
  await expect('pause', await pillProbe(page, { hintSel: '#pauseDialog .scroll-hint', containerSel: '#pauseDialog .modal-scroll', rowSel: 'li, button, .pause-events, .pause-seed' }), 'pause');
  await page.evaluate(() => { const b = document.querySelector('#pauseDialog .modal-scroll'); if (b) b.scrollTop = b.scrollHeight; }); await sleep(400);
  r = await pillProbe(page, { hintSel: '#pauseDialog .scroll-hint', containerSel: '#pauseDialog .modal-scroll', rowSel: 'button' });
  if (r.hintVisible) fail(`${vp} pause: cuon toi day ma hint van hien`);
  // SETTINGS tu pause.
  await page.evaluate(() => { const b = [...document.querySelectorAll('#pauseDialog button')].find((x) => /CÀI ĐẶT/i.test(x.textContent || '')); if (b) b.click(); }); await sleep(700);
  await expect('settings', await pillProbe(page, { hintSel: '#settingsDialog .scroll-hint', containerSel: '#settingsDialog .settings-scroll', rowSel: '.setting-row, .settings-save-row, .modal-subtitle' }), 'settings');
  await page.evaluate(() => { const b = [...document.querySelectorAll('#settingsDialog button')].find((x) => /LƯU/i.test(x.textContent || '')); if (b) b.click(); }); await sleep(500);
  // Ve game: TIEP TUC.
  await page.evaluate(() => { const b = [...document.querySelectorAll('#pauseDialog button')].find((x) => /TIẾP TỤC/i.test(x.textContent || '')); if (b) b.click(); }); await sleep(500);

  // ARMORY (B) khi dang choi.
  await page.keyboard.press('KeyB'); await sleep(800);
  await expect('armory', await pillProbe(page, { hintSel: '#armoryDialog .scroll-hint', containerSel: '#armoryDialog .modal-scroll', rowSel: '.bag-gunrow, .bag-card, .bag-stat, .modal-actions button' }), 'armory');
  await page.keyboard.press('KeyB'); await sleep(500);

  // ROGUE qua hotbar + kiem tra pane du 1 hang day o man thap.
  await page.evaluate(() => { const b = document.querySelector('#hotbarRogueBtn'); if (b) b.click(); }); await sleep(900);
  await expect('rogue', await pillProbe(page, { hintSel: '#rogueScrollHint', containerSel: '#rogueDialog [data-pane="guns"]', rowSel: '.rogue-row, .rogue-sec' }), 'rogue');
  const pane = await page.evaluate(() => {
    const pn = document.querySelector('#rogueDialog [data-pane="guns"]');
    const row = document.querySelector('#rogueDialog .rogue-row');
    const sec = document.querySelector('#rogueDialog .rogue-sec');
    if (!pn || !row) return null;
    return { paneH: Math.round(pn.clientHeight), need: Math.round((sec ? sec.getBoundingClientRect().height + 20 : 0) + row.getBoundingClientRect().height) };
  });
  if (pane && vp === '844' && pane.paneH < pane.need) fail(`844 rogue: pane chi ${pane.paneH}px, can >= ${pane.need}px de hien tron 1 hang dau (A6-D#2)`);
  await page.evaluate(() => { const pn = document.querySelector('#rogueDialog [data-pane="guns"]'); if (pn) pn.scrollTop = pn.scrollHeight; }); await sleep(400);
  r = await pillProbe(page, { hintSel: '#rogueScrollHint', containerSel: '#rogueDialog [data-pane="guns"]', rowSel: '.rogue-row' });
  if (r.hintVisible) fail(`${vp} rogue: cuon toi day ma hint van hien`);
  await page.keyboard.press('Escape'); await sleep(400);
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const [vp, W, H] of [['1280', 1280, 800], ['844', 844, 390]]) {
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
    console.error(`check_hud_layout_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('check_hud_layout_live: OK (9 panel x 2 co, 0px chong o scrollTop=0, hint an khi cuon day)');
})();
