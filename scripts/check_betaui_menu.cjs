// Check live betaui-menu: 3 loi phat hien tren Chrome Beta o viewport CAO
// HON 390 NHUNG THAP HON 800 (check cu chi khoa 1280x800 + 844x390).
//  1. Lobby: nen phai du dac (::backdrop + pane alpha >= 0.7), badge/title
//     khong bi cat khoi man (y >= 0), pill hint khong de nut (0px).
//  2. Pause: cum "1–6" khong tach dong (1 rect), chip phim gian nhau
//     (1–6/Cuon >= 16px, J/K/L >= 6px).
//  3. Settings: pill khong de o chon Tam nhin / bat ky hang nao (0px) o
//     scrollTop=0, khi cuon toi day VA o diem snap cua hang Tam nhin; hang
//     Tam nhin hien tron o diem snap (snap keo hang ve dau scrollport).
// Tu spawn vite dev server tren cong scratch (5240-5242) roi tat khi xong.
// Dung: node scripts/check_betaui_menu.cjs
// (da wire vao `npm run check`, ngay sau check_hud_layout_live.cjs).
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-menu-*-FAIL.png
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
  console.error('check_betaui_menu: FAIL — khong tim thay playwright-core (can /home/hatch/workspace/.pw/node_modules/playwright-core hoac /tmp/pw-shot).');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  for (const port of [5240, 5241, 5242]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        // Cong co the da bi vite mo coi (worktree khac / repo chinh) chiem:
        // fetch van 200 nhung serve code cu. Chi nhan khi style.css serve
        // dung code co marker Betaui-menu cua nhanh nay.
        const css = await fetch(`${base}src/style.css`, { signal: AbortSignal.timeout(5000) });
        if ((await css.text()).includes('Betaui-menu (loi 1)')) { ok = true; break; }
      } catch { /* chua len / sai server */ }
    }
    if (ok) return { proc, base };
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

function alphaOf(color) {
  const m = /rgba?\(([^)]+)\)/.exec(color || '');
  if (!m) return 0;
  const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
  return parts.length >= 4 ? parts[3] : 1;
}

async function shoot(page, name) {
  try { await page.screenshot({ path: path.join(OUT, `check-betaui-menu-${name}-FAIL.png`) }); } catch { /* bo qua */ }
}

async function lobbyProbe(page) {
  return page.evaluate(() => {
    const dlg = document.querySelector('#startDialog');
    const cs = (el, pseudo) => getComputedStyle(el, pseudo || null);
    const pane = document.querySelector('.lobby-pane');
    const badge = document.querySelector('.lobby-brand .modal-badge');
    const title = document.querySelector('.lobby-title');
    const hint = document.querySelector('.lobby-scroll-hint');
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    const hr = hint.getBoundingClientRect();
    const hintVisible = cs(hint).display !== 'none' && hr.width > 0 && hr.height > 0;
    let maxOver = '0x0'; let maxBtn = '';
    if (hintVisible) {
      let best = 0;
      document.querySelectorAll('#startDialog button').forEach((b) => {
        const br = b.getBoundingClientRect();
        if (br.width === 0 || br.height === 0) return;
        const ox = Math.max(0, Math.round(Math.min(br.right, hr.right) - Math.max(br.left, hr.left)));
        const oy = Math.max(0, Math.round(Math.min(br.bottom, hr.bottom) - Math.max(br.top, hr.top)));
        if (ox * oy > best) { best = ox * oy; maxOver = `${ox}x${oy}`; maxBtn = (b.textContent || '').trim().slice(0, 30); }
      });
    }
    return {
      dialogOpen: !!dlg?.open,
      backdropBg: dlg ? cs(dlg, '::backdrop').backgroundColor : null,
      paneBg: pane ? cs(pane).backgroundColor : null,
      badgeRect: r(badge),
      titleRect: r(title),
      hintVisible,
      hintMaxOver: maxOver,
      hintMaxBtn: maxBtn,
      shellOverflow: (() => { const s = document.querySelector('.lobby-shell'); return s ? Math.round(s.scrollHeight - s.clientHeight) : -1; })(),
    };
  });
}

async function pauseProbe(page) {
  return page.evaluate(() => {
    const out = { dialogOpen: !!document.querySelector('#pauseDialog')?.open };
    const items = [...document.querySelectorAll('#pauseDialog .controls-list li')];
    // Cum "1–6" o dong Doi sung (ke tiep cum "1–5" cu): phase 5 bo
    // "nang cap sung bac 1–5" o dong Ghe (shop khong con nang cap bac)
    // nen cum cu khong con ton tai; doi sang cum o doi sung (6 khung sung).
    const bRow = items.find((li) => /Đổi súng/.test(li.textContent || ''));
    if (!bRow) { out.bRow = { error: 'khong thay dong doi sung (cum 1–6)' }; }
    else {
      const walker = document.createTreeWalker(bRow, NodeFilter.SHOW_TEXT);
      let node = null;
      while ((node = walker.nextNode())) { if (node.textContent.includes('1–6')) break; else node = null; }
      let rects = -1;
      if (node) {
        const range = document.createRange();
        const start = node.textContent.indexOf('1–6');
        range.setStart(node, start);
        range.setEnd(node, start + 3);
        rects = range.getClientRects().length;
      }
      out.bRow = { rects16: rects };
    }
    const wRow = items.find((li) => /Đổi súng/.test(li.textContent || ''));
    if (!wRow) { out.swapRow = { error: 'khong thay dong doi sung' }; }
    else {
      const kbds = [...wRow.querySelectorAll('kbd')].map((k) => { const b = k.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; });
      out.swapRow = { gapPx: kbds.length >= 2 ? Math.round(kbds[1].l - kbds[0].r) : -1 };
    }
    const jRow = items.find((li) => /Kỹ năng/.test(li.textContent || ''));
    if (!jRow) { out.jklRow = { error: 'khong thay dong J/K/L' }; }
    else {
      const kbds = [...jRow.querySelectorAll('kbd')].map((k) => { const b = k.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; });
      let minGap = -1;
      for (let i = 1; i < kbds.length; i++) {
        const g = Math.round(kbds[i].l - kbds[i - 1].r);
        if (minGap < 0 || g < minGap) minGap = g;
      }
      out.jklRow = { minGapPx: minGap };
    }
    return out;
  });
}

async function settingsProbe(page, label) {
  return page.evaluate((label) => {
    const scroll = document.querySelector('#settingsDialog .settings-scroll');
    const hint = document.querySelector('#settingsDialog .scroll-hint');
    const zoomSel = document.querySelector('#setZoom');
    const rows = [...document.querySelectorAll('#settingsDialog .setting-row')];
    const zoomRow = rows.find((el) => /Tầm nhìn/.test(el.textContent || ''));
    const sr = scroll.getBoundingClientRect();
    const hr = hint.getBoundingClientRect();
    const hintVisible = getComputedStyle(hint).display !== 'none' && hr.width > 0 && hr.height > 0;
    const rr = zoomRow.getBoundingClientRect();
    const zr = zoomSel.getBoundingClientRect();
    const visH = Math.max(0, Math.round(Math.min(rr.bottom, sr.bottom) - Math.max(rr.top, sr.top)));
    let overSel = '0x0';
    let maxRow = '0x0';
    if (hintVisible) {
      const ox = Math.max(0, Math.round(Math.min(zr.right, hr.right) - Math.max(zr.left, hr.left)));
      const oy = Math.max(0, Math.round(Math.min(zr.bottom, hr.bottom) - Math.max(zr.top, hr.top)));
      overSel = `${ox}x${oy}`;
      let best = 0;
      for (const el of rows) {
        const r = el.getBoundingClientRect();
        const vT = Math.max(r.top, sr.top); const vB = Math.min(r.bottom, sr.bottom);
        if (vB <= vT) continue;
        const ox2 = Math.max(0, Math.round(Math.min(r.right, hr.right) - Math.max(r.left, hr.left)));
        const oy2 = Math.max(0, Math.round(Math.min(vB, hr.bottom) - Math.max(vT, hr.top)));
        if (ox2 * oy2 > best) { best = ox2 * oy2; maxRow = `${ox2}x${oy2}`; }
      }
    }
    return { label, dialogOpen: !!document.querySelector('#settingsDialog')?.open, scrollTop: scroll.scrollTop, hintVisible, zoomRowH: Math.round(rr.height), zoomVisH: visH, pillOverlapSel: overSel, maxPillOverlapRow: maxRow };
  }, label);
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
    for (const [vp, W, H] of [['1280x720', 1280, 720], ['1366x650', 1366, 650], ['1280x800', 1280, 800], ['844x390', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await sleep(2500);

        // --- LOBBY luc mo dau (loi 1). ---
        const lb = await lobbyProbe(page);
        if (!lb.dialogOpen) { fail(`${vp} lobby: startDialog khong mo`); await shoot(page, `${vp}-lobby`); }
        else {
          if (alphaOf(lb.backdropBg) < 0.7) { fail(`${vp} lobby: ::backdrop alpha ${alphaOf(lb.backdropBg)} (< 0.7) — ${lb.backdropBg}`); await shoot(page, `${vp}-lobby`); }
          if (alphaOf(lb.paneBg) < 0.7) { fail(`${vp} lobby: pane alpha ${alphaOf(lb.paneBg)} (< 0.7) — ${lb.paneBg}`); await shoot(page, `${vp}-lobby`); }
          if (lb.badgeRect && lb.badgeRect.y < 0) { fail(`${vp} lobby: badge bi cat khoi man tren (y=${lb.badgeRect.y})`); await shoot(page, `${vp}-lobby`); }
          if (lb.titleRect && lb.titleRect.y < 0) { fail(`${vp} lobby: title bi cat khoi man tren (y=${lb.titleRect.y})`); await shoot(page, `${vp}-lobby`); }
          if (H > 520 && lb.hintVisible) { fail(`${vp} lobby: pill hint hien o cao ${H}px (>520) — se roi vao hang nut`); await shoot(page, `${vp}-lobby`); }
          if (lb.hintVisible && lb.hintMaxOver !== '0x0') { fail(`${vp} lobby: pill de nut ${lb.hintMaxOver} (${lb.hintMaxBtn})`); await shoot(page, `${vp}-lobby`); }
        }

        // --- Vao run -> PAUSE (loi 2). ---
        await page.click('#deployBtn'); await sleep(1500);
        if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s`);
        await sleep(500);
        // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau
        // deploy, phim (Esc) bi chan khi modal mo nen pause khong mo duoc.
        // Chon 1 draft truoc (nhu nguoi choi that).
        const draftOpen = await page.evaluate(() => {
          const d = document.querySelector('#framePickDialog');
          return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
        });
        if (draftOpen) {
          await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
          await sleep(1200);
        }
        await page.keyboard.press('Escape'); await sleep(800);
        const pp = await pauseProbe(page);
        if (!pp.dialogOpen) { fail(`${vp} pause: pauseDialog khong mo`); await shoot(page, `${vp}-pause`); }
        else {
          if (pp.bRow.error) { fail(`${vp} pause: ${pp.bRow.error}`); await shoot(page, `${vp}-pause`); }
          else if (pp.bRow.rects16 !== 1) { fail(`${vp} pause: cum "1–6" tach thanh ${pp.bRow.rects16} dong`); await shoot(page, `${vp}-pause`); }
          if (pp.swapRow.error) { fail(`${vp} pause: ${pp.swapRow.error}`); await shoot(page, `${vp}-pause`); }
          else if (pp.swapRow.gapPx < 16) { fail(`${vp} pause: chip 1–6/Cuon cach nhau chi ${pp.swapRow.gapPx}px (< 16)`); await shoot(page, `${vp}-pause`); }
          if (pp.jklRow.error) { fail(`${vp} pause: ${pp.jklRow.error}`); await shoot(page, `${vp}-pause`); }
          else if (pp.jklRow.minGapPx < 6) { fail(`${vp} pause: chip J/K/L cach nhau chi ${pp.jklRow.minGapPx}px (< 6)`); await shoot(page, `${vp}-pause`); }
        }

        // --- SETTINGS tu pause (loi 3): top0 + cuon toi day. ---
        await page.evaluate(() => { const b = [...document.querySelectorAll('#pauseDialog button')].find((x) => /CÀI ĐẶT/i.test(x.textContent || '')); if (b) b.click(); });
        await sleep(800);
        const checkSettings = async (label, shotName) => {
          const sp = await settingsProbe(page, label);
          if (!sp.dialogOpen) { fail(`${vp} settings (${label}): settingsDialog khong mo`); await shoot(page, `${vp}-${shotName}`); return; }
          if (sp.pillOverlapSel !== '0x0') { fail(`${vp} settings (${label}): pill de o chon Tam nhin ${sp.pillOverlapSel}`); await shoot(page, `${vp}-${shotName}`); }
          if (sp.maxPillOverlapRow !== '0x0') { fail(`${vp} settings (${label}): pill de hang ${sp.maxPillOverlapRow}`); await shoot(page, `${vp}-${shotName}`); }
          return sp;
        };
        await checkSettings('top0', 'settings-top');
        await page.evaluate(() => { const s = document.querySelector('#settingsDialog .settings-scroll'); s.scrollTop = s.scrollHeight; });
        await sleep(500);
        await checkSettings('bottom', 'settings-bottom');
        // Cuon ve diem snap cua hang Tam nhin (hang dinh sat mep tren,
        // tru 12px scroll-padding): hang phai hien TRON, pill khong de.
        // (O max-scroll hang khong hien tron la dung — no khong phai hang
        // cuoi; chi can no dua ve duoc diem snap.)
        await page.evaluate(() => {
          const s = document.querySelector('#settingsDialog .settings-scroll');
          const rows = [...document.querySelectorAll('#settingsDialog .setting-row')];
          const z = rows.find((el) => /Tầm nhìn/.test(el.textContent || ''));
          const sr = s.getBoundingClientRect();
          const zr = z.getBoundingClientRect();
          s.scrollTop = s.scrollTop + (zr.top - sr.top) - 12;
        });
        await sleep(700);
        const spZoom = await checkSettings('zoom', 'settings-zoom');
        if (spZoom && spZoom.zoomVisH !== spZoom.zoomRowH) {
          fail(`${vp} settings (zoom): hang Tam nhin chi hien ${spZoom.zoomVisH}/${spZoom.zoomRowH}px o diem snap`);
          await shoot(page, `${vp}-settings-zoom`);
        }
        // Ve lobby (VỀ BẾN) — lobby sau khi quay lai tu lang (loi 1).
        await page.evaluate(() => { const b = [...document.querySelectorAll('#settingsDialog button')].find((x) => /LƯU/i.test(x.textContent || '')); if (b) b.click(); });
        await sleep(600);
        await page.evaluate(() => { const b = [...document.querySelectorAll('#pauseDialog button')].find((x) => /VỀ BẾN/i.test(x.textContent || '')); if (b) b.click(); });
        await sleep(1200);
        const lb2 = await lobbyProbe(page);
        if (!lb2.dialogOpen) { fail(`${vp} lobby-return: startDialog khong mo`); await shoot(page, `${vp}-return`); }
        else {
          if (alphaOf(lb2.backdropBg) < 0.7) { fail(`${vp} lobby-return: ::backdrop alpha ${alphaOf(lb2.backdropBg)} (< 0.7)`); await shoot(page, `${vp}-return`); }
          if (alphaOf(lb2.paneBg) < 0.7) { fail(`${vp} lobby-return: pane alpha ${alphaOf(lb2.paneBg)} (< 0.7)`); await shoot(page, `${vp}-return`); }
          if (lb2.badgeRect && lb2.badgeRect.y < 0) { fail(`${vp} lobby-return: badge bi cat khoi man tren (y=${lb2.badgeRect.y})`); await shoot(page, `${vp}-return`); }
          if (lb2.hintVisible && lb2.hintMaxOver !== '0x0') { fail(`${vp} lobby-return: pill de nut ${lb2.hintMaxOver} (${lb2.hintMaxBtn})`); await shoot(page, `${vp}-return`); }
        }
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
    console.error(`check_betaui_menu: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('check_betaui_menu: OK (lobby + pause + settings x 4 co: 1280x720, 1366x650, 1280x800, 844x390; 0px de/che)');
})();
