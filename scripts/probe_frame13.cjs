// Probe Y tuong 7 — Khung sung hiem thu 13: Sung Luoi (LUOI).
// Dev server + headless Chromium (pattern probe-gunframes.cjs).
// Kiem chung: man Mo khoa KHONG co Sung Luoi -> menu ghe Chu Tu CO mon
// khung hiem 700 Hon -> mua xong mo vinh vien -> RELOAD van giu LUOI
// trong unlockedFrames (loi that Y tuong 3) -> draft hoang hon moi
// LUOI -> ban luoi giu bay (stunTimer > 0) -> len cap Lv2..Lv5 (nhanh
// A Luoi Rong) + Thuc tinh.
// Anh: ~/workspace/pilot-previews/frame13/
// Dung: node scripts/probe_frame13.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'frame13');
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
  console.error('probe-frame13: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

// Fisher-Yates tren pool 8 la [HOA_CAI,TRUONG,M79,PHUN_DAU,SET,BAN_CA,
// SUNG_MAY,LUOI]: r=0.0 o i=7 dua LUOI ve vi tri 0, cac r=0.99 sau la
// no-op (j=i) — draft mo ra [LUOI, TRUONG, M79].
const DRAFT_SEQ = [0.0, 0.99, 0.99, 0.99, 0.99, 0.99, 0.99];
const IDX_TO_FRAME = ['LUC', 'HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI', 'LUOI'];

async function startServer() {
  for (const port of [5250, 5251, 5252]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5250-5252).');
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

async function snap(page) {
  return page.evaluate((IDX_TO_FRAME) => {
    const g = window.game;
    if (!g) return { noGame: true };
    const p = g.player;
    const rf = p.runFrames;
    const zs = g.zombies.filter((z) => !z.isDead);
    let near = null;
    for (const z of zs) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (!near || d < near.d) near = { d, x: z.x, y: z.y };
    }
    let scr = null;
    if (near) {
      const s = g.camera.worldToScreen(near.x, near.y);
      scr = { x: Math.round(s.x), y: Math.round(s.y) };
    }
    return {
      state: g.state,
      hon: g.meta.data.meta.hon,
      guns: [...(g.meta.data.meta.guns || [])],
      unlockedFrames: [...(g.meta.data.meta.unlockedFrames || [])],
      owned: rf.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level, xp: f.xpKills, kills: f.kills, picks: f.picks })),
      activeFrameId: IDX_TO_FRAME[p.currentWeaponIndex],
      activeAmmo: p.activeWeapon.currentAmmo,
      activeReserve: p.activeWeapon.reserveAmmo === Infinity ? 'INF' : p.activeWeapon.reserveAmmo,
      bullets: g.bullets.length,
      netBullets: g.bullets.filter((b) => b.isNet).length,
      zombiesAlive: zs.length,
      zombies: zs.slice(0, 6).map((z) => ({ t: z.type, hp: Math.round(z.health), stun: +z.stunTimer.toFixed(1), x: Math.round(z.x), y: Math.round(z.y) })),
      nearScr: scr,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300)),
      farmDialogOpen: !!document.querySelector('#farmDialog')?.open,
      farmTitle: document.querySelector('#farmTitle')?.textContent ?? '',
      farmRows: [...document.querySelectorAll('#farmRows .rogue-row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      rogueDialogOpen: !!document.querySelector('#rogueDialog')?.open,
      rogueGunRows: [...document.querySelectorAll('#rogueGuns .rogue-row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)),
    };
  }, IDX_TO_FRAME);
}

async function waitFor(page, pred, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await snap(page);
    if (pred(s)) return s;
    await sleep(400);
  }
  return null;
}

async function clickCard(page, gridSel, idx) {
  return page.evaluate(({ gridSel, idx }) => {
    const btns = [...document.querySelectorAll(`${gridSel} .perk-option-btn`)];
    if (!btns[idx]) return false;
    btns[idx].click();
    return true;
  }, { gridSel, idx });
}

async function clickCardByText(page, gridSel, re) {
  return page.evaluate(({ gridSel, src }) => {
    const rx = new RegExp(src);
    const btns = [...document.querySelectorAll(`${gridSel} .perk-option-btn`)];
    const i = btns.findIndex((b) => rx.test(b.textContent || ''));
    if (i < 0) return -1;
    btns[i].click();
    return i;
  }, { gridSel, src: re.source });
}

async function clickFarmRowByText(page, re) {
  return page.evaluate((src) => {
    const rx = new RegExp(src);
    const rows = [...document.querySelectorAll('#farmRows .rogue-row')];
    const i = rows.findIndex((r) => rx.test(r.textContent || ''));
    if (i < 0) return -1;
    const btn = rows[i].querySelector('.rogue-buy');
    if (!btn || btn.disabled) return -2;
    btn.click();
    return i;
  }, re.source);
}

async function godHealth(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (!g) return;
    g.player.health = 99999;
    g.player.maxHealth = 99999;
  });
}

async function aimNearest(page) {
  const s = await snap(page);
  if (s.nearScr) await page.mouse.move(s.nearScr.x, s.nearScr.y);
  return s;
}

async function enterRun(page) {
  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) fail('chapter card khong mat sau 20s');
  await godHealth(page);
  let s = await snap(page);
  if (s.framePickOpen && s.framePickTitle.startsWith('CHỌN DAO')) {
    await clickCard(page, '#framePickGrid', 0);
    await sleep(600);
    log('da chon dao dau run');
  }
  return snap(page);
}

async function main() {
  const server = await startServer();
  log(`server len: ${server.base}`);
  const launchOpts = { args: ['--no-sandbox'] };
  if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('  pageerror:', String(e).slice(0, 300)));
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    let s = await enterRun(page);
    if (s.noGame) { fail('khong co window.game (DEV)'); return; }
    log(`vao run — owned=${JSON.stringify(s.owned.map((o) => o.id))}`);

    // --- 0) Dat Hon 800 (du mua Luoi 700) + mo man Mo khoa: SUNG LUOI
    // phai VANG MAT (chi ban o ghe Chu Tu).
    await page.evaluate(() => {
      const g = window.game;
      g.meta.data.meta.hon = 800;
      g.meta.save();
    });
    await page.evaluate(() => { window.game.openRogueDialog(); });
    await sleep(800);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '01-unlock-shop.png') });
    log(`man Mo khoa mo: ${s.rogueGunRows.length} hang sung`);
    if (!s.rogueDialogOpen) fail('man Mo khoa khong mo');
    if (s.rogueGunRows.some((r) => /Súng Lưới/.test(r))) fail('man Mo khoa CO Sung Luoi — phai vang mat (chi ban o ghe)');
    else log('man Mo khoa KHONG co Sung Luoi (dung — chi ban o ghe)');
    await page.evaluate(() => { document.querySelector('#closeRogueBtn')?.click(); });
    await sleep(600);

    // --- 1) Mo menu ghe Chu Tu (goi truc tiep nhu E o ghe): phai CO mon
    // khung hiem 700 Hon o dau danh sach.
    await page.evaluate(() => {
      const g = window.game;
      g.openMerchantMenu({ x: g.player.x, y: g.player.y });
    });
    await sleep(800);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '02-merchant-menu.png') });
    log(`menu ghe mo: "${s.farmTitle}" — ${s.farmRows.length} hang`);
    if (!s.farmDialogOpen) fail('menu ghe Chu Tu khong mo');
    const luoiRow = s.farmRows.find((r) => /KHUNG HIẾM · Súng Lưới/.test(r));
    if (!luoiRow) fail('menu ghe khong co mon KHUNG HIEM Sung Luoi');
    else log(`mon khung hiem: "${luoiRow.slice(0, 120)}"`);
    // Label nut nam cuoi hang (snap cat hang o 200 ky tu) — doc rieng.
    const luoiLabel = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#farmRows .rogue-row')];
      const r = rows.find((x) => /KHUNG HIẾM · Súng Lưới/.test(x.textContent || ''));
      return r?.querySelector('.rogue-buy')?.textContent ?? '';
    });
    if (!/MUA · 700 HỒN/.test(luoiLabel)) fail(`nut mua Luoi phai ghi MUA · 700 HON, thay "${luoiLabel}"`);
    else log(`nut mua Luoi: "${luoiLabel}"`);
    if (s.farmRows[0] && !/KHUNG HIẾM/.test(s.farmRows[0])) fail('mon khung hiem phai o DAU danh sach ghe');

    // --- 2) Mua Luoi: Hon 800 -> 100, mo vinh vien.
    const bought = await clickFarmRowByText(page, /KHUNG HIẾM · Súng Lưới/);
    if (bought < 0) fail(`khong bam duoc nut mua Luoi (code=${bought})`);
    await sleep(600);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '03-bought.png') });
    log(`sau mua: Hon=${s.hon} guns=${JSON.stringify(s.guns)} unlocked=${JSON.stringify(s.unlockedFrames)}`);
    if (s.hon !== 100) fail(`mua Luoi 700 Hon: 800 phai con 100, thay ${s.hon}`);
    if (!s.guns.includes('SUNG_LUOI')) fail('mua xong guns phai co SUNG_LUOI');
    if (!s.unlockedFrames.includes('LUOI')) fail('mua xong unlockedFrames phai co LUOI');
    if (!s.farmRows.some((r) => /KHUNG HIẾM · Súng Lưới/.test(r) && /ĐÃ MUA/.test(r))) fail('sau mua mon khung hiem phai ghi DA MUA');
    else log('mon khung hiem da ghi DA MUA');
    await page.evaluate(() => { document.querySelector('#closeFarmBtn')?.click(); });
    await sleep(600);

    // --- 3) RELOAD trang: LUOI phai VAN CON trong unlockedFrames sau khi
    // load save (loi that Y tuong 3: normalize rot COI/VOI).
    await page.evaluate(() => { window.game.meta.save(); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await sleep(2500);
    s = await enterRun(page);
    log(`sau reload: Hon=${s.hon} guns=${JSON.stringify(s.guns)} unlocked=${JSON.stringify(s.unlockedFrames)}`);
    if (!s.unlockedFrames.includes('LUOI')) fail('RELOAD rot LUOI khoi unlockedFrames (loi normalize)');
    else log('reload van giu LUOI trong unlockedFrames (loi normalize da sua)');

    // --- 4) Draft hoang hon (ep draw ra LUOI): chon la Luoi.
    await page.evaluate((SEQ) => {
      const g = window.game;
      let i = 0;
      const orig = Math.random;
      Math.random = () => SEQ[i++ % SEQ.length];
      try { g.maybeOpenDuskDraft(); } finally { Math.random = orig; }
    }, DRAFT_SEQ);
    await sleep(800);
    s = await snap(page);
    if (!s.framePickOpen || !s.framePickTitle.startsWith('HOÀNG HÔN')) fail(`draft khong mo (open=${s.framePickOpen} title="${s.framePickTitle}")`);
    else log(`draft mo: ${JSON.stringify(s.framePickCards.map((c) => c.slice(0, 50)))}`);
    if (!s.framePickCards.some((c) => /Súng Lưới/.test(c))) fail('draft khong co la Sung Luoi');
    await page.screenshot({ path: path.join(OUT, '04-draft-luoi.png') });
    log('anh 04-draft-luoi.png');
    const luoiIdx = await clickCardByText(page, '#framePickGrid', /Súng Lưới/);
    if (luoiIdx < 0) fail('khong bam duoc la Luoi trong draft');
    await sleep(600);
    s = await snap(page);
    if (!s.owned.some((o) => o.id === 'LUOI')) fail('chon la Luoi nhung khong duoc cap khung LUOI');
    if (s.activeFrameId !== 'LUOI') fail(`sau draft phai cam Luoi, thay ${s.activeFrameId}`);
    else log(`da cam Luoi — dan ${s.activeAmmo}/${s.activeReserve}`);

    // --- 5) Ban luoi: 3 Walker DUA VE 1 CUM (debugSpawnZombie dat goc
    // ngau nhien — 3 con cach nhau co the > R150 luoi; dua ve cum cach
    // nhau 25 de kiem dung AoE giu bay). Cum cach nguoi choi 300 (dan
    // luoi 520 u/s bay 0,58s — chup anh giua duong bay o 250ms).
    await page.evaluate(() => {
      const g = window.game;
      const zs = [];
      for (let i = 0; i < 3; i++) zs.push(g.debugSpawnZombie('WALKER', 300));
      const cx = zs[0].x, cy = zs[0].y;
      zs[1].x = cx + 25; zs[1].y = cy;
      zs[2].x = cx - 25; zs[2].y = cy + 20;
      for (const z of zs) z.speedMultiplier = 0;
    });
    await aimNearest(page);
    await page.mouse.down();
    await sleep(250);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '05-net-fire.png') });
    log(`dan luoi dang bay: bullets=${s.bullets} net=${s.netBullets}`);
    if (s.netBullets < 1) fail('khong thay dan luoi (isNet) bay ra');
    await sleep(500);
    await page.mouse.up();
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '06-net-caught.png') });
    log(`sau ban luoi: quai=${JSON.stringify(s.zombies.map((z) => `${z.t}/${z.hp} stun=${z.stun}`))}`);
    const held = s.zombies.filter((z) => z.stun > 0);
    if (held.length < 2) fail(`luoi phai giu it nhat 2/3 quai (stun>0), chi giu ${held.length}`);
    else log(`luoi giu ${held.length}/3 quai (stun ${held.map((z) => z.stun).join(',')}s)`);
    // Quai bi giu phai DUNG YEN (stun chan di chuyen — zombie.ts).
    const heldPos = s.zombies.filter((z) => z.stun > 0).map((z) => `${z.x},${z.y}`);
    await sleep(800);
    s = await snap(page);
    const heldPos2 = s.zombies.filter((z) => z.stun > 0).map((z) => `${z.x},${z.y}`);
    const movedHeld = heldPos.filter((p, i) => p !== heldPos2[i]).length;
    if (movedHeld > 0) fail(`${movedHeld} quai bi giu van di chuyen (stun phai chan di chuyen)`);
    else log('quai bi giu dung yen tai cho');

    // --- 6) Len cap Luoi Lv2..Lv5 (chon nhanh A — Luoi Rong).
    for (let lv = 2; lv <= 5; lv++) {
      await page.evaluate(() => {
        const g = window.game;
        const f = g.player.runFrames.ownedFrames.find((x) => x.frameId === 'LUOI');
        if (f) f.xpKills = 180;
        if (!g.frameLevelQueue.includes('LUOI')) g.frameLevelQueue.push('LUOI');
        g.processFrameLevelQueue();
      });
      const d = await waitFor(page, (x) => x.framePickOpen && !x.framePickTitle.startsWith('HOÀNG HÔN') && !x.framePickTitle.startsWith('CHỌN DAO'), 8000);
      if (!d) { fail(`khong thay dialog len cap Luoi Lv${lv}`); break; }
      log(`dialog len cap: "${d.framePickTitle}" — ${JSON.stringify(d.framePickCards.map((c) => c.slice(0, 50)))}`);
      if (lv === 2) await page.screenshot({ path: path.join(OUT, '07-luoi-levelup-lv2.png') });
      if (lv === 5) {
        await page.screenshot({ path: path.join(OUT, '08-luoi-awaken-lv5.png') });
        if (!/THỨC TỈNH/.test(d.framePickTitle + d.framePickCards.join(' '))) fail('dialog Lv5 khong ghi THUC TINH');
      }
      await clickCard(page, '#framePickGrid', 0); // nhanh A
      await sleep(600);
    }
    s = await snap(page);
    const luoi = s.owned.find((o) => o.id === 'LUOI');
    if (!luoi || luoi.lv !== 5) fail(`Luoi phai Lv.5 sau 4 lan len cap, thay ${JSON.stringify(luoi)}`);
    else log(`Luoi Lv.5 — picks=${JSON.stringify(luoi.picks)} (Thuc tinh nhanh A: Luoi Rong)`);

    // --- 7) Ban Luoi Thuc tinh (luoi rong x2,03 ~ R305): 3 Walker xep
    // hang ngang cach nhau 120 (nam ngoai R150 goc) van bi giu.
    await page.evaluate(() => {
      const g = window.game;
      g.player.switchToFrame('LUOI');
      const zs = [];
      for (let i = 0; i < 3; i++) zs.push(g.debugSpawnZombie('WALKER', 250));
      const cx = zs[0].x, cy = zs[0].y;
      zs[0].x = cx - 120; zs[0].y = cy;
      zs[1].x = cx; zs[1].y = cy;
      zs[2].x = cx + 120; zs[2].y = cy;
      for (const z of zs) z.speedMultiplier = 0;
    });
    await aimNearest(page);
    await page.mouse.down();
    await sleep(1000);
    await page.screenshot({ path: path.join(OUT, '09-luoi-awakened-fire.png') });
    await page.mouse.up();
    s = await snap(page);
    const held2 = s.zombies.filter((z) => z.stun > 0);
    log(`luoi thuc tinh: giu ${held2.length}/${s.zombies.length} quai (stun ${held2.map((z) => z.stun).join(',')}s)`);
    if (held2.length < 2) fail('luoi Thuc tinh (R305) phai giu it nhat 2/3 quai cach nhau 120');
    else log('luoi Thuc tinh giu bay rong (R305) — nhanh A Luoi Rong co tac dung that');
  } finally {
    await browser.close();
    server.proc.kill('SIGTERM');
  }
  console.log(failures.length ? `\nprobe-frame13: ${failures.length} FAIL` : '\nprobe-frame13: OK (0 FAIL)');
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => { console.error('probe-frame13: ERROR', e); process.exit(1); });
