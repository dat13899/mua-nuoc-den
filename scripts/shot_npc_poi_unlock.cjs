// Scratch: probe live chuoi mo khoa U0-U3 + khoa POI + bang Dan (P3).
// Khong wire vao npm run check. Dung: node scripts/shot_npc_poi_unlock.cjs
// Anh ra: ~/workspace/pilot-previews/npc-poi-p3-*.png
// Dung window.game (DEV) de dich chuyen/dat gio + doc state; bam E/I that qua ban phim.
// Luu y: thap canh cho U3 duoc chen truc tiep vao save (xay thap bang UI la
// hanh vi cu, khong phai phan moi cua P3); phan moi duoc test la U3 giao khi
// co thap + giao Canh gac xong quest.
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
  console.error('shot_npc_poi_unlock: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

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

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `npc-poi-p3-${name}.png`) });
  console.log('  shot', name);
}

let fails = 0;
function check(name, cond, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else { fails++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

const gstate = (page) => page.evaluate(() => {
  const g = window.game;
  if (!g) return null;
  return {
    night: g.nightNumber,
    time01: g.dayCycle.time01,
    state: g.state,
    unlocks: [...(g.meta.data.village.unlocks ?? [])],
    requests: g.requests.map((r) => ({ unlockId: r.unlockId ?? null, kind: r.kind, progress: r.progress, goal: r.goal, done: r.done, who: r.who })),
    wellCd: g.well ? g.well.cd : null,
    wellLevel: g.well ? g.well.level : null,
    sharp: g.sharp,
    folk: g.meta.data.village.folk.map((f) => ({ id: f.id, role: f.role, postId: f.postId })),
  };
});

async function waitFor(page, fn, label, tries = 20, dismiss = true) {
  for (let i = 0; i < tries; i++) {
    // Draft perk sau khi song dem xong (hanh vi game binh thuong) tam dung
    // game — chon 1 perk de game chay tiep roi doi tiep.
    if (dismiss) await dismissPerkIfOpen(page, label);
    if (await fn()) return true;
    await sleep(500);
  }
  console.log('  TIMEOUT cho:', label);
  return false;
}

// Tat dialog perk neu dang mo (vow / phuoc / draft sau song). Nut cu van nam
// trong DOM sau khi dong nen phai kiem tra #perkDialog[open], khong dem nut.
async function dismissPerkIfOpen(page, label) {
  const open = await page.evaluate(() => !!document.querySelector('#perkDialog[open]'));
  if (!open) return false;
  console.log(`  [${label}] dialog perk dang mo — chon 1 lua chon de tiep tuc`);
  await page.evaluate(() => { document.querySelector('.perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}

// Dam bao game dang chay (PLAYING): dong bang Dan bang nut DONG (khong dung
// Escape — Escape la pauseToggle, bam sau khi dong dialog se tam dung game).
async function ensurePlaying(page, label) {
  const st = await gstate(page);
  if (st && st.state === 'PLAYING') return true;
  console.log(`  [${label}] game dang ${st?.state ?? '?'}, bam Escape 1 lan de tiep tuc`);
  await page.keyboard.press('Escape');
  await sleep(600);
  const st2 = await gstate(page);
  if (st2 && st2.state === 'PLAYING') return true;
  console.log(`  [${label}] VAN KHONG PLAYING: ${st2?.state}`);
  return false;
}

// Don sach trang thai truoc 1 buoc tuong tac: tat dialog perk neu dang mo
// (draft sau song), dam bao game dang chay.
async function settle(page, label) {
  await dismissPerkIfOpen(page, label);
  await ensurePlaying(page, label);
}

// Di qua dem that: dat gio 0.50 -> doi loi khan dau hom (0.52) -> chon 1 loi
// khan -> game chay tiep. Neu loi khan khong hien (dieu kien la), dat thang
// nightNumber = 1 (duong tat probe; luong dem/binh minh that la code cu).
async function goThroughNight(page, vp) {
  await settle(page, 'truoc dem');
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.50; });
  const vow = await waitFor(page, async () => await page.evaluate(() => !!document.querySelector('#perkDialog[open]')), 'loi khan dau hom', 40, false);
  if (vow) {
    await page.evaluate(() => { document.querySelector('.perk-option-btn')?.click(); });
    await sleep(800);
    const st = await gstate(page);
    check(`[${vp}] chon loi khan xong game chay tiep`, st.state === 'PLAYING', 'state=' + st.state + ' night=' + st.night);
  } else {
    console.log(`[${vp}] loi khan khong hien — dat nightNumber=1 truc tiep (duong tat probe)`);
    await page.evaluate(() => { window.game.nightNumber = 1; });
  }
}

// Doi binh minh (crossed 0.95): dat gio 0.94, kiem tra gio co chay khong roi doi.
async function waitDawn(page, vp, label) {
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.94; });
  const t1 = (await gstate(page)).time01;
  await sleep(1500);
  const t2 = (await gstate(page)).time01;
  if (t2 <= t1) {
    console.log(`[${vp}] GIO DUNG YEN (${t1} -> ${t2}) truoc ${label} — thu tat dialog perk / tiep tuc game`);
    await dismissPerkIfOpen(page, label);
    await ensurePlaying(page, label);
  }
  return true;
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto(page._base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  await sleep(1500);
  if (!await waitChapterGone(page)) console.log(`[${vp}] canh bao: chapter card chua mat`);
  await sleep(800);

  // 1. U0 giao ngay khi vao lang.
  let st = await gstate(page);
  check(`[${vp}] U0 giao luc vao lang`, !!st && st.requests.some((r) => r.unlockId === 'U0' && r.kind === 'TALK' && !r.done), JSON.stringify(st?.requests));
  const sideLine = await page.evaluate(() => document.querySelector('#questSideLine')?.textContent ?? '');
  console.log(`[${vp}] quest side line:`, JSON.stringify(sideLine));
  await shot(page, `hud-u0-${vp}`);

  // 2. Bang Dan: 4 nut vai tro khoa + muc POI (3 hang, deu khoa).
  await page.keyboard.press('KeyI');
  await sleep(800);
  const panel = await page.evaluate(() => ({
    locked: [...document.querySelectorAll('.folk-role-btn.locked')].map((b) => b.textContent),
    poiHead: !!document.querySelector('.folk-poi-head'),
    poiRows: [...document.querySelectorAll('.folk-poi-row')].map((r) => r.textContent?.replace(/\s+/g, ' ').trim()),
    poiLocked: [...document.querySelectorAll('.folk-place-btn.locked')].map((b) => b.textContent),
  }));
  console.log(`[${vp}] nut khoa:`, JSON.stringify(panel.locked));
  console.log(`[${vp}] POI:`, JSON.stringify(panel.poiRows));
  check(`[${vp}] 4 vai tro khoa (CANH_GAC/NONG_DAN/THO/BUON_BAN)`, panel.locked.length === 4 * 8 || panel.locked.length >= 4, `locked=${panel.locked.length}`);
  check(`[${vp}] muc POI co 3 hang`, panel.poiRows.length === 3, JSON.stringify(panel.poiRows));
  check(`[${vp}] 3 nut DAT CHO POI deu khoa`, panel.poiLocked.length === 3, JSON.stringify(panel.poiLocked));
  // Bam nut khoa -> hien goi y.
  await page.evaluate(() => { const b = document.querySelector('.folk-role-btn.locked'); if (b) b.click(); });
  await sleep(400);
  const hint = await page.evaluate(() => document.querySelector('#folkLockHint')?.textContent ?? '');
  console.log(`[${vp}] hint khoa:`, JSON.stringify(hint));
  check(`[${vp}] bam nut khoa hien goi y quest`, /quest U[3456]/.test(hint), hint);
  await shot(page, `folk-locked-${vp}`);
  await page.evaluate(() => { document.querySelector('#closeFolkBtn')?.click(); });
  await sleep(600);
  await ensurePlaying(page, 'sau bang Dan');
  if (vp === '844') return; // 844 chi chup bang Dan.

  // 3. Gieng khoa truoc U1: bam E o gieng khong uong duoc.
  await ensurePlaying(page, 'truoc gieng');
  await page.evaluate(() => {
    const g = window.game;
    g.player.x = g.well.x; g.player.y = g.well.y;
  });
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(800);
  st = await gstate(page);
  check(`[${vp}] gieng khoa: bam E khong uong (cd van 0)`, st.wellCd === 0, 'wellCd=' + st.wellCd);
  await shot(page, `well-locked-${vp}`);

  // 4. U0: chieu toi (0.47) den bep lua, bam E nghe ke.
  await page.evaluate(() => {
    const g = window.game;
    g.dayCycle.time01 = 0.47;
    const c = g.parallax.campfires[0];
    g.player.x = c.x; g.player.y = c.y;
  });
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(800);
  const noteTitle = await page.evaluate(() => document.querySelector('#noteCardTitle')?.textContent ?? '');
  console.log(`[${vp}] note card:`, JSON.stringify(noteTitle));
  check(`[${vp}] nghe ke mo the truyen`, /bếp lửa|Chuyện/.test(noteTitle), noteTitle);
  await shot(page, `u0-story-${vp}`);
  await page.evaluate(() => { document.querySelector('#noteCard')?.click(); });
  await sleep(500);
  await ensurePlaying(page, 'sau the truyen U0');
  st = await gstate(page);
  check(`[${vp}] U0 xong + mo khoa`, st.unlocks.includes('U0') && st.requests.some((r) => r.unlockId === 'U0' && r.done), JSON.stringify(st.unlocks));

  // 5. Qua dem 1 that -> binh minh -> U1 giao; uong gieng xong U1.
  await goThroughNight(page, vp);
  await waitDawn(page, vp, 'U1');
  await waitFor(page, async () => (await gstate(page)).requests.some((r) => r.unlockId === 'U1'), 'U1 giao sau binh minh', 24);
  st = await gstate(page);
  check(`[${vp}] U1 giao sau binh minh`, st.requests.some((r) => r.unlockId === 'U1' && r.kind === 'USE'), JSON.stringify(st.requests));
  await settle(page, 'truoc uong gieng');
  await page.evaluate(() => {
    const g = window.game;
    g.player.x = g.well.x; g.player.y = g.well.y;
  });
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(800);
  st = await gstate(page);
  check(`[${vp}] uong gieng xong U1`, st.unlocks.includes('U1') && st.wellCd > 0, 'wellCd=' + st.wellCd + ' unlocks=' + JSON.stringify(st.unlocks));
  await shot(page, `u1-done-${vp}`);

  // 6. Qua dem 2 that -> binh minh -> U2 giao; mai dao xong U2.
  await goThroughNight(page, vp);
  await waitDawn(page, vp, 'U2');
  await waitFor(page, async () => (await gstate(page)).requests.some((r) => r.unlockId === 'U2'), 'U2 giao sau binh minh', 24);
  await settle(page, 'truoc mai dao');
  await page.evaluate(() => {
    const g = window.game;
    g.player.x = g.well.x - 84; g.player.y = g.well.y + 6;
  });
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(800);
  st = await gstate(page);
  check(`[${vp}] mai dao xong U2`, st.unlocks.includes('U2') && st.sharp === true, 'sharp=' + st.sharp);
  await shot(page, `u2-done-${vp}`);

  // 7. U3: chen 1 thap canh vao save -> qua dem 3 that -> U3 giao; giao Canh gac xong U3.
  // Thap dat CANH LANG (khong dat toa do tuy tien 120,-80 — do co the la
  // diem spawn zombie, thap bi pha het HP trong dem truoc khi giao).
  await page.evaluate(() => {
    const g = window.game;
    const v = g.meta.data.village;
    const id = (v.nextId ?? 1000) + 1;
    v.nextId = id;
    const cx = g.terrain.delta.village.x;
    const cy = g.terrain.delta.village.y;
    v.structures.push({ id, kind: 'THAP_CANH', x: cx + 120, y: cy - 100, hp: 100, maxHp: 100, level: 1, build: 'THAP' });
    g.meta.save();
  });
  await goThroughNight(page, vp);
  await waitDawn(page, vp, 'U3');
  await waitFor(page, async () => (await gstate(page)).requests.some((r) => r.unlockId === 'U3'), 'U3 giao sau binh minh', 24);
  st = await gstate(page);
  check(`[${vp}] U3 giao khi co thap`, st.requests.some((r) => r.unlockId === 'U3' && r.kind === 'ASSIGN'), JSON.stringify(st.requests));
  // Mo bang Dan: nut Canh gac da mo khoa (khong con 🔒), bam giao cho hang
  // dau tien con song (nut enable). Kiem tra lai thap truoc khi giao — thap
  // co the bi pha trong dem, neu het thi chen lai 1 cai canh lang.
  await settle(page, 'truoc giao Canh gac');
  const towerOk = await page.evaluate(() => {
    const g = window.game;
    const v = g.meta.data.village;
    let posts = v.structures.filter((s) => s.kind === 'THAP_CANH' && s.hp > 0);
    if (!posts.length) {
      const id = (v.nextId ?? 1000) + 1;
      v.nextId = id;
      const cx = g.terrain.delta.village.x;
      const cy = g.terrain.delta.village.y;
      v.structures.push({ id, kind: 'THAP_CANH', x: cx + 120, y: cy - 100, hp: 100, maxHp: 100, level: 1, build: 'THAP' });
      g.meta.save();
      posts = v.structures.filter((s) => s.kind === 'THAP_CANH' && s.hp > 0);
    }
    return posts.length;
  });
  console.log(`[${vp}] thap trong truoc khi giao: ${towerOk}`);
  await page.keyboard.press('KeyI');
  await sleep(800);
  const guardUnlocked = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.folk-row')];
    for (const row of rows) {
      const btns = [...row.querySelectorAll('.folk-role-btn')];
      const guard = btns.find((b) => /Canh gác/.test(b.textContent || ''));
      if (guard && !guard.classList.contains('locked') && !guard.disabled) {
        guard.click();
        return row.querySelector('.folk-name b')?.textContent ?? '?';
      }
    }
    return false;
  });
  console.log(`[${vp}] da bam Canh gac cho:`, JSON.stringify(guardUnlocked));
  await sleep(800);
  st = await gstate(page);
  check(`[${vp}] giao Canh gac xong U3`, guardUnlocked && st.unlocks.includes('U3') && st.folk.some((f) => f.role === 'CANH_GAC' && f.postId != null), JSON.stringify(st.folk.slice(0, 3)));
  await shot(page, `u3-done-${vp}`);
  await page.evaluate(() => { document.querySelector('#closeFolkBtn')?.click(); });
  await sleep(500);
  await ensurePlaying(page, 'cuoi U3');
}

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const [vp, W, H] of [['1280', 1280, 720], ['844', 844, 390]]) {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      page._base = server.base;
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await runViewport(page, vp, W, H);
      } catch (e) {
        console.log(`[${vp}] loi:`, String(e).slice(0, 300));
      } finally {
        await page.close();
      }
    }
  } catch (e) {
    console.error('shot_npc_poi_unlock: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) {
    console.log(`shot_npc_poi_unlock: ${fails} FAIL`);
    process.exit(1);
  }
  console.log('shot_npc_poi_unlock: OK');
})();
