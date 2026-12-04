// Probe Y tuong 3 — 2 khung sung moi COI (Sung Coi Dong) + VOI (Voi Rong).
// Dev server + headless Chromium (pattern check_weapon_c_p3_live.cjs).
// Kiem chung: draft hoang hon hien 2 la moi -> ban coi (dan vong cung,
// no lon) -> ban voi (tia nuoc xanh, lam uot) -> len cap chon nhanh ->
// Thuc tinh Lv.5.
// Anh: ~/workspace/pilot-previews/gunframes/
// Dung: node scripts/probe-gunframes.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'gunframes');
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
  console.error('probe-gunframes: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

// Chuoi rng tinh truoc (node): Fisher-Yates tren pool 9 la
// [HOA_CAI,TRUONG,M79,PHUN_DAU,SET,BAN_CA,SUNG_MAY,COI,VOI] cho ra
// [M79,VOI,COI] — draft mo ra ca 2 la moi. Goi maybeOpenDuskDraft dong bo
// nen chi co draw moi dung Math.random trong luc stub.
const DRAFT_SEQ = [0.4764, 0.856, 0.7722, 0.056, 0.728, 0.2624, 0.1577, 0.7687];
const IDX_TO_FRAME = ['LUC', 'HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI'];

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
      owned: rf.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level, xp: f.xpKills, kills: f.kills, picks: f.picks })),
      activeFrameId: IDX_TO_FRAME[p.currentWeaponIndex],
      activeAmmo: p.activeWeapon.currentAmmo,
      activeReserve: p.activeWeapon.reserveAmmo === Infinity ? 'INF' : p.activeWeapon.reserveAmmo,
      bullets: g.bullets.length,
      zombiesAlive: zs.length,
      zombies: zs.slice(0, 6).map((z) => ({ t: z.type, hp: Math.round(z.health), max: Math.round(z.maxHealth), wet: +z.wetTimer.toFixed(1) })),
      nearScr: scr,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300)),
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
    await page.click('#deployBtn'); await sleep(1500);
    if (!await waitChapterGone(page)) fail('chapter card khong mat sau 20s');
    await godHealth(page);
    // Dau run co dialog chon dao (game PAUSED khi dialog mo) — chon 1 dao
    // truoc roi moi lam gi khac.
    s = await snap(page);
    if (s.framePickOpen && s.framePickTitle.startsWith('CHỌN DAO')) {
      await clickCard(page, '#framePickGrid', 0);
      await sleep(600);
      log('da chon dao dau run');
    }
    s = await snap(page);
    if (s.noGame) { fail('khong co window.game (DEV)'); return; }
    log(`vao run — owned=${JSON.stringify(s.owned.map((o) => o.id))}`);

    // --- 0) Mo 2 khung Hon moi trong meta (nhu da mua bang Hon).
    await page.evaluate(() => {
      const g = window.game;
      const m = g.meta.data.meta;
      m.hon = 5000;
      m.guns = [...new Set([...(m.guns || []), 'SUNG_COI', 'VOI_RONG'])];
      m.unlockedFrames = [...new Set([...(m.unlockedFrames || []), 'COI', 'VOI'])];
      g.meta.save();
    });
    s = await snap(page);
    log(`meta: da mo SUNG_COI + VOI_RONG (unlockedFrames co COI/VOI)`);

    // --- 1) Draft hoang hon (ep draw ra ca 2 la moi).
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
    else log(`draft mo: ${JSON.stringify(s.framePickCards.map((c) => c.slice(0, 60)))}`);
    const hasCoi = s.framePickCards.some((c) => /Súng Cối Đồng/.test(c));
    const hasVoi = s.framePickCards.some((c) => /Vòi Rồng/.test(c));
    if (!hasCoi) fail('draft khong co la Sung Coi Dong');
    if (!hasVoi) fail('draft khong co la Voi Rong');
    await page.screenshot({ path: path.join(OUT, '01-draft-coi-voi.png') });
    log('anh 01-draft-coi-voi.png');

    // --- 2) Chon la Coi trong draft -> duoc cap khung + doi sang Coi.
    const coiIdx = await clickCardByText(page, '#framePickGrid', /Súng Cối Đồng/);
    if (coiIdx < 0) fail('khong bam duoc la Coi trong draft');
    await sleep(600);
    s = await snap(page);
    if (!s.owned.some((o) => o.id === 'COI')) fail('chon la Coi nhung khong duoc cap khung COI');
    if (s.activeFrameId !== 'COI') fail(`sau draft phai cam Coi, thay ${s.activeFrameId}`);
    else log(`da cam Coi — dan ${s.activeAmmo}/${s.activeReserve}`);

    // --- 3) Ban Coi: dan vong cung + no lon. Dong bang quai de dan
    // trung chac (quai di chuyen lam aim cu + dan lech).
    const coiBefore = await page.evaluate(() => {
      const g = window.game;
      const zs = [];
      for (const t of ['WALKER', 'WALKER', 'WALKER']) {
        const z = g.debugSpawnZombie(t, 200 + zs.length * 30);
        z.speedMultiplier = 0;
        zs.push(z);
      }
      return { alive: g.zombies.filter((z) => !z.isDead).length, totalHp: Math.round(g.zombies.filter((z) => !z.isDead).reduce((a, z) => a + z.health, 0)) };
    });
    await aimNearest(page);
    await page.mouse.down();
    await sleep(350);
    await page.screenshot({ path: path.join(OUT, '02-coi-shell-in-air.png') });
    await sleep(650);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '03-coi-explosion.png') });
    await page.mouse.up();
    const coiAfter = { alive: s.zombiesAlive, totalHp: Math.round(s.zombies.reduce((a, z) => a + z.hp, 0)) };
    log(`coi: truoc ban alive=${coiBefore.alive} hp=${coiBefore.totalHp} — sau ban alive=${coiAfter.alive} hp=${coiAfter.totalHp} (dan bay=${s.bullets})`);
    if (coiAfter.totalHp >= coiBefore.totalHp && coiAfter.alive >= coiBefore.alive) fail('ban Coi khong gay sat thuong len quai (hp tong khong giam)');
    else log('coi: quai da an sat thuong no');

    // --- 4) Cap Voi, doi sang, ban tia nuoc -> quai uot.
    await page.evaluate(() => {
      const g = window.game;
      g.grantWeaponFrame('VOI');
      g.unlockWeaponForFrame('VOI');
      g.player.switchToFrame('VOI');
    });
    await sleep(400);
    s = await snap(page);
    if (s.activeFrameId !== 'VOI') fail(`khong doi duoc sang Voi, thay ${s.activeFrameId}`);
    if (s.activeReserve !== 'INF') fail(`Voi phai dan vo han, thay reserve=${s.activeReserve}`);
    else log(`da cam Voi — dan ${s.activeAmmo}/${s.activeReserve} (vo han)`);
    await page.evaluate(() => {
      const g = window.game;
      // Tank 360 HP: song het 1,1s tia nuoc (15 dmg x 10/s) ma van con
      // song de do wetTimer; dong bang de tia trung chac.
      const z = g.debugSpawnZombie('TANK', 180);
      z.speedMultiplier = 0;
    });
    await aimNearest(page);
    await page.mouse.down();
    await sleep(1100);
    s = await snap(page);
    await page.screenshot({ path: path.join(OUT, '04-voi-water-stream.png') });
    await page.mouse.up();
    log(`voi: quai uot=${JSON.stringify(s.zombies.map((z) => z.wet))} hp=${JSON.stringify(s.zombies.map((z) => `${z.hp}/${z.max}`))}`);
    if (!s.zombies.some((z) => z.wet > 0)) fail('ban Voi khong lam uot quai nao (wetTimer = 0)');
    else log('voi: quai da uot (wetTimer > 0) — mo combo Set');

    // --- 5) Len cap Coi: xpKills 180 -> dialog Lv2..Lv5 (chon nhanh A).
    for (let lv = 2; lv <= 5; lv++) {
      // Dat xpKills + day thang vao hang doi len cap + goi xu ly hang doi
      // (hang doi binh thuong chi duoc xu ly sau kill/pick — probe goi
      // tay de mo dialog; dialog + pick la code that).
      await page.evaluate(() => {
        const g = window.game;
        const f = g.player.runFrames.ownedFrames.find((x) => x.frameId === 'COI');
        if (f) f.xpKills = 180;
        if (!g.frameLevelQueue.includes('COI')) g.frameLevelQueue.push('COI');
        g.processFrameLevelQueue();
      });
      const d = await waitFor(page, (x) => x.framePickOpen && !x.framePickTitle.startsWith('HOÀNG HÔN') && !x.framePickTitle.startsWith('CHỌN DAO'), 8000);
      if (!d) { fail(`khong thay dialog len cap Coi Lv${lv}`); break; }
      log(`dialog len cap: "${d.framePickTitle}" — ${JSON.stringify(d.framePickCards.map((c) => c.slice(0, 50)))}`);
      if (lv === 2) await page.screenshot({ path: path.join(OUT, '05-coi-levelup-lv2.png') });
      if (lv === 5) {
        await page.screenshot({ path: path.join(OUT, '06-coi-awaken-lv5.png') });
        if (!/THỨC TỈNH/.test(d.framePickTitle + d.framePickCards.join(' '))) fail('dialog Lv5 khong ghi THUC TINH');
      }
      await clickCard(page, '#framePickGrid', 0); // nhanh A
      await sleep(600);
    }
    s = await snap(page);
    const coi = s.owned.find((o) => o.id === 'COI');
    if (!coi || coi.lv !== 5) fail(`Coi phai Lv.5 sau 4 lan len cap, thay ${JSON.stringify(coi)}`);
    else log(`Coi Lv.5 — picks=${JSON.stringify(coi.picks)} (Thuc tinh nhanh A: No Lon)`);

    // --- 6) Ban Coi Thuc tinh (AoE rong hon).
    await page.evaluate(() => {
      const g = window.game;
      g.player.switchToFrame('COI');
      for (const t of ['WALKER', 'WALKER', 'TANK']) {
        const z = g.debugSpawnZombie(t, 200);
        z.speedMultiplier = 0;
      }
    });
    await aimNearest(page);
    await page.mouse.down();
    await sleep(1000);
    await page.screenshot({ path: path.join(OUT, '07-coi-awakened-fire.png') });
    await page.mouse.up();
    s = await snap(page);
    log(`coi thuc tinh: quai con=${s.zombiesAlive} hp=${JSON.stringify(s.zombies.map((z) => z.hp))}`);
  } finally {
    await browser.close();
    server.proc.kill('SIGTERM');
  }
  console.log(failures.length ? `\nprobe-gunframes: ${failures.length} FAIL` : '\nprobe-gunframes: OK (0 FAIL)');
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => { console.error('probe-gunframes: ERROR', e); process.exit(1); });
