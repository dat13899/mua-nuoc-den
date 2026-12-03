// Kiem tra live 3 loi BetaUI panels (Chrome Beta 2026-12-02, viewport
// CAO HON 390 NHUNG THAP HON 800 — cac check cu chi khoa 1280x800 va
// 844x390 nen bo sot):
//  1. Chat: tin nhan dau tien nhin thay o trang thai pin-day khong bi cat
//     o mep tren vung cuon (cutTop <= 1px), scrollbar mau vang co CSS.
//  2. Bang dan (phim I): moi hang nhin thay o scrollTop=0 deu du chieu
//     cao (khong hang nao bi cat nua) o 1280x720 + 1280x800; o 844x390
//     chi khoa hang 1 (cao 390 khong du cho 2 hang 72px — ngoai pham vi
//     loi, chi khong te hon truoc). Hang cuoi du o max scroll moi co.
//  3. So Tay tab Nguoi Chim: moi the nhin thay trong LUOI o scrollTop=0
//     deu du (khong the nao bi cat nua); o 720/800 modal-scroll khong
//     cuon nen cat theo luoi = cat theo man hinh. The cuoi du o max scroll.
//
// Tu spawn vite dev server tren cong scratch (5256-5258) roi tat khi xong
// nen chay doc lap duoc, khong can dev server chay san. Chu y: nhieu agent
// song song chay server tren 5240-5255, nen startServer chi nhan cong nao
// phuc vu dung CSS da patch (fingerprint `.chat-log::-webkit-scrollbar`
// 12px) — cong bi agent khac chiem se bi bo qua, khong do nham code la.
// Dung: node scripts/check_betaui_panels_live.cjs
// (da wire vao `npm run check`, ngay sau check_hud_layout_live.cjs).
// Anh khi FAIL: ~/workspace/pilot-previews/check-betaui-panels-*-FAIL.png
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
  console.error('check_betaui_panels_live: FAIL — khong tim thay playwright-core (can /home/hatch/workspace/.pw/node_modules/playwright-core hoac /tmp/pw-shot).');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }

async function startServer() {
  const MARKER = '.chat-log::-webkit-scrollbar { width: 12px';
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
          foreign = true; // cong da co server la (code khac) — bo qua.
          break;
        }
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
    if (foreign) console.log(`check_betaui_panels_live: bo cong ${port} (server la, khong co marker BetaUI)`);
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5256-5258, hoac cac cong da bi chiem boi server khac).');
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

async function waitNarratorGone(page) {
  for (let i = 0; i < 80; i++) {
    const gone = await page.evaluate(() => !document.body.classList.contains('narrator-showing'));
    if (gone) return true;
    await sleep(500);
  }
  return false;
}

// Do muc cat cua tung phan tu con trong 1 scroller: cat tren/duoi theo rect
// scroller. Neu ancSel duoc truyen, cat them theo rect cua to tien scroller
// do (vd modal-scroll cua dialog) de bat cat long nhau.
function clipMeasureJS() {
  return ({ sel, rowSel, ancSel }) => {
    const sc = document.querySelector(sel);
    if (!sc) return { error: 'khong thay ' + sel };
    const sr = sc.getBoundingClientRect();
    const cs = getComputedStyle(sc);
    const anc = ancSel ? document.querySelector(ancSel) : null;
    const ar = anc ? anc.getBoundingClientRect() : null;
    const out = {
      scroller: { h: Math.round(sr.height), scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, clientHeight: sc.clientHeight },
      ancScroll: anc ? Math.round(anc.scrollHeight - anc.clientHeight) : 0,
      rows: [],
    };
    sc.querySelectorAll(rowSel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) return;
      let top = Math.max(r.top, sr.top);
      let bot = Math.min(r.bottom, sr.bottom);
      if (ar) { top = Math.max(top, ar.top); bot = Math.min(bot, ar.bottom); }
      const visH = Math.max(0, bot - top);
      out.rows.push({
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30),
        h: Math.round(r.height), visH: Math.round(visH),
        cutTop: Math.round(Math.max(0, sr.top - r.top)),
        cutBottom: Math.round(Math.max(0, r.bottom - sr.bottom)),
        cutAnc: ar ? Math.round(Math.max(0, r.bottom - ar.bottom)) : 0,
      });
    });
    return out;
  };
}

(async () => {
  let server;
  try { server = await startServer(); } catch (e) {
    console.error('check_betaui_panels_live: FAIL —', e.message);
    process.exit(1);
  }
  const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
  if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
  let browser;
  try {
    browser = await chromium.launch(launchOpts);
    for (const [W, H] of [[1280, 720], [1280, 800], [844, 390]]) {
      const vp = `${W}x${H}`;
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      try {
        await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await sleep(2500);

        // ---- 3. CODEX (tu lobby, truoc khi deploy) ----
        await page.click('#openCodexFromStartBtn'); await sleep(800);
        await page.click('[data-codex="enemies"]'); await sleep(800);
        const codex = await page.evaluate(clipMeasureJS(), { sel: '#codexContent', rowSel: '#codexContent > *' });
        if (codex.error) { fail(`${vp} codex: ${codex.error}`); }
        else {
          const bad = codex.rows.filter((r) => r.visH > 0 && (r.cutTop > 1 || r.cutBottom > 1));
          if (bad.length) fail(`${vp} codex: the bi cat nua trong luoi: ${bad.map((r) => `${r.text} cutTop=${r.cutTop} cutBottom=${r.cutBottom}`).join(' | ')}`);
          if (H > 390) {
            // O 720/800 day luoi phai nam tron trong viewport cua modal-scroll
            // thi cat theo luoi moi = cat theo man hinh (chi can modal-scroll
            // thua vai px o vung nut DONG thi khong anh huong the nao).
            const gridClip = await page.evaluate(() => {
              const d = document.querySelector('#codexDialog');
              const m = d ? d.querySelector('.modal-scroll') : null;
              const g = document.querySelector('#codexContent');
              if (!m || !g) return -1;
              return Math.round(g.getBoundingClientRect().bottom - m.getBoundingClientRect().bottom);
            });
            if (gridClip > 4) fail(`${vp} codex: day luoi bi modal-scroll cat ${gridClip}px — cat theo luoi khac cat theo man hinh`);
          }
          await page.evaluate(() => { const g = document.querySelector('#codexContent'); if (g) g.scrollTop = g.scrollHeight; });
          await sleep(400);
          const codexBot = await page.evaluate(clipMeasureJS(), { sel: '#codexContent', rowSel: '#codexContent > *' });
          const last = codexBot.rows[codexBot.rows.length - 1];
          if (last && (last.cutBottom > 1 || last.visH < last.h - 1)) fail(`${vp} codex: the cuoi (${last.text}) khong du o max scroll (visH=${last.visH}/${last.h})`);
          await page.evaluate(() => { const g = document.querySelector('#codexContent'); if (g) g.scrollTop = 0; });
          await page.evaluate(() => { const b = document.querySelector('#closeCodexBtn'); if (b) b.click(); });
          await sleep(500);
        }

        // ---- Deploy + doi phu de ----
        await page.click('#deployBtn'); await sleep(1500);
        if (!(await waitChapterGone(page))) fail(`${vp}: chapterCard khong bien mat sau 20s`);
        if (!(await waitNarratorGone(page))) fail(`${vp}: narrator-showing khong tat sau 40s`);
        await sleep(1500);

        // Weapon C (draft khi deploy, co chu y): dialog draft mo ngay sau
        // deploy, HUD an (body overlay-open) nen #chatToggle o 844 khong bam
        // duoc. Chon 1 draft truoc khi do panel (nhu nguoi choi that).
        const draftOpen = await page.evaluate(() => {
          const d = document.querySelector('#framePickDialog');
          return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
        });
        if (draftOpen) {
          await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
          await sleep(1200);
        }

        // ---- 1. CHAT (trang thai pin-day) ----
        // Chat mac dinh DONG khi rong < 900px (chatOpen = innerWidth >= 900)
        // nen o 844 phai bam #chatToggle mo ra truoc khi do.
        const chatWasOpen = await page.evaluate(() => document.querySelector('#chatBox')?.classList.contains('chat-open'));
        if (!chatWasOpen) { await page.click('#chatToggle'); await sleep(700); }
        // Tin nhan moi truong den theo timer ngau nhien nen doi toi da 20s
        // cho tin dau tien xuat hien trong vung cuon roi moi do (do 2 lan
        // cach nhau 400ms, ca 2 lan cutTop phai <= 1).
        let chatPin = null;
        for (let i = 0; i < 40; i++) {
          chatPin = await page.evaluate(() => {
            const log = document.querySelector('#chatLog');
            if (!log) return { error: 'khong thay #chatLog' };
            const sr = log.getBoundingClientRect();
            let first = null;
            for (const m of log.querySelectorAll('.chat-msg')) {
              const r = m.getBoundingClientRect();
              if (r.bottom > sr.top && r.top < sr.top + log.clientHeight) {
                first = { cutTop: Math.round(Math.max(0, sr.top - r.top)), text: (m.textContent || '').slice(0, 30) };
                break;
              }
            }
            return { first, scrollbarColor: getComputedStyle(log).scrollbarColor || '' };
          });
          if (chatPin.error || chatPin.first) break;
          await sleep(500);
        }
        await sleep(400);
        const chatPin2 = await page.evaluate(() => {
          const log = document.querySelector('#chatLog');
          if (!log) return { first: null };
          const sr = log.getBoundingClientRect();
          for (const m of log.querySelectorAll('.chat-msg')) {
            const r = m.getBoundingClientRect();
            if (r.bottom > sr.top && r.top < sr.top + log.clientHeight) {
              return { first: { cutTop: Math.round(Math.max(0, sr.top - r.top)), text: (m.textContent || '').slice(0, 30) } };
            }
          }
          return { first: null };
        });
        if (chatPin.error) fail(`${vp} chat: ${chatPin.error}`);
        else {
          const cuts = [chatPin.first, chatPin2.first].filter(Boolean).map((f) => f.cutTop);
          if (cuts.length === 0) fail(`${vp} chat: khong thay tin nhan nao trong vung cuon sau 20s`);
          else if (cuts.some((c) => c > 1)) {
            fail(`${vp} chat: tin dau (${(chatPin.first || chatPin2.first).text}) bi cat ${Math.max(...cuts)}px o mep tren khi pin-day`);
            await page.screenshot({ path: path.join(OUT, `check-betaui-panels-${vp}-chat-FAIL.png`) });
          }
          if (!chatPin.scrollbarColor.includes('232, 180, 90')) fail(`${vp} chat: scrollbar-color khong phai vang #e8b45a (got: ${chatPin.scrollbarColor})`);
        }

        // ---- 2. BANG DAN (phim I) ----
        await page.keyboard.press('KeyI'); await sleep(1000);
        const folk = await page.evaluate(clipMeasureJS(), { sel: '#folkList', rowSel: '.folk-row', ancSel: '#folkDialog .modal-scroll' });
        if (folk.error) { fail(`${vp} folk: ${folk.error}`); }
        else {
          const rows = folk.rows.filter((r) => r.visH > 0);
          if (H > 390) {
            const bad = rows.filter((r) => r.cutTop > 1 || r.cutBottom > 1 || r.cutAnc > 1);
            if (bad.length) {
              fail(`${vp} folk: hang bi cat nua o scrollTop=0: ${bad.map((r) => `${r.text} cutTop=${r.cutTop} cutBottom=${r.cutBottom} cutAnc=${r.cutAnc}`).join(' | ')}`);
              await page.screenshot({ path: path.join(OUT, `check-betaui-panels-${vp}-folk-FAIL.png`) });
            }
          } else {
            const first = rows[0];
            if (first && (first.cutTop > 1 || first.cutBottom > 1)) fail(`${vp} folk: hang 1 bi cat (${first.text} cutTop=${first.cutTop} cutBottom=${first.cutBottom}) — 390 chi khoa hang 1`);
          }
          await page.evaluate(() => { const l = document.querySelector('#folkList'); if (l) l.scrollTop = l.scrollHeight; });
          await sleep(400);
          const folkBot = await page.evaluate(clipMeasureJS(), { sel: '#folkList', rowSel: '.folk-row' });
          const lastF = folkBot.rows[folkBot.rows.length - 1];
          if (lastF && (lastF.cutBottom > 1 || lastF.visH < lastF.h - 1)) fail(`${vp} folk: hang cuoi (${lastF.text}) khong du o max scroll (visH=${lastF.visH}/${lastF.h})`);
        }
        await page.keyboard.press('KeyI'); await sleep(500);
      } catch (e) {
        fail(`${vp}: loi chay: ${String(e).slice(0, 200)}`);
        try { await page.screenshot({ path: path.join(OUT, `check-betaui-panels-${vp}-FAIL.png`) }); } catch { /* bo qua */ }
      } finally { await page.close(); }
    }
    await browser.close();
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`check_betaui_panels_live: FAIL (${failures.length})`);
    process.exit(1);
  }
  console.log('check_betaui_panels_live: OK (chat pin cutTop<=1, folk/codex khong cat nua, 3 co 1280x720/1280x800/844x390)');
})();
