// Probe live Huong C phase 4 — CAN CHIEN DRAFT + MOD VINH VIEN + MA TROI.
// Dev server + headless Chromium (pattern check_weapon_c_p3_live.cjs).
//
// Luong 844x390 (chay TRUOC, save sach): deploy -> draft dao mo ngay dau
// run (3 la, co dmg/toc/tam/dac biet) -> chon 1 la -> chuot phai chem duoc.
// Luong 1280x720: deploy -> draft dao -> ma troi: spawn roi ban 1 phat
// (dan thuong) phai tan -> mua 2 mod vinh vien o lo ren (man Mo khoa, tab
// HIEN & REN) -> run moi: dan chung 300 (+200) + co them Sung Truong ->
// dem 1: chem chet/chem dau 1 con bang dao da chon (chuot phai that).
// Anh: ~/workspace/pilot-previews/weapon-c/phase4/
// Dung: node scripts/check_weapon_c_p4_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'weapon-c', 'phase4');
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
  console.error('weapon_c_p4_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

let server = null;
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

async function snap(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return { noGame: true };
    const p = g.player;
    const zs = g.zombies.filter((z) => !z.isDead);
    let near = null;
    for (const z of zs) {
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (!near || d < near.d) {
        const s = g.camera.worldToScreen(z.x, z.y);
        near = { d: Math.round(d), x: Math.round(z.x), y: Math.round(z.y), hp: Math.round(z.health), maxHp: Math.round(z.maxHealth), sx: Math.round(s.x), sy: Math.round(s.y), type: z.type };
      }
    }
    return {
      state: g.state,
      night: g.nightNumber,
      time01: +g.dayCycle.time01.toFixed(3),
      health: Math.round(p.health),
      cash: p.cash,
      hon: g.meta.data.meta.hon,
      permanentMods: [...(g.meta.data.meta.permanentMods ?? [])],
      commonAmmo: p.commonAmmo,
      meleeEquip: g.meleeEquip,
      macheteCd: +g.macheteCd.toFixed(2),
      macheteT: +g.macheteT.toFixed(2),
      damageMult: +p.modifiers.damageMult.toFixed(3),
      reloadSpeedMult: +p.modifiers.reloadSpeedMult.toFixed(3),
      owned: p.runFrames.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level })),
      zombiesAlive: zs.length,
      near,
      wisps: g.wisps.list.map((w) => ({ x: Math.round(w.x), y: Math.round(w.y), state: w.state, guide: !!w.guide })),
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickSubtitle: document.querySelector('#framePickSubtitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 320)),
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
      perkCards: [...document.querySelectorAll('#perkOptionsGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)),
      rogueOpen: !!document.querySelector('#rogueDialog')?.open,
      rogueMods: [...document.querySelectorAll('#rogueMods .rogue-row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      armoryOpen: !!document.querySelector('#armoryDialog')?.open,
      armoryTabs: [...document.querySelectorAll('#armoryItemsList .bag-tab')].map((b) => b.textContent.trim()),
    };
  });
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

async function clickCard(page, idx) {
  return page.evaluate((idx) => {
    const btns = [...document.querySelectorAll('#framePickGrid .perk-option-btn')];
    if (!btns[idx]) return false;
    btns[idx].click();
    return true;
  }, idx);
}

async function godHealth(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (!g) return;
    g.player.health = 99999;
    g.player.maxHealth = 99999;
  });
}

/** Deploy tu lobby; draft dao phai mo ngay sau khi vao run. */
async function deployAndDraft(page, vp) {
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  const s = await waitFor(page, (x) => x.framePickOpen, 20000);
  if (!s) { fail(`${vp}: deploy xong khong thay dialog draft dao`); return null; }
  if (!/CHỌN DAO/.test(s.framePickTitle)) {
    fail(`${vp}: dialog dau run phai la draft dao, thay "${s.framePickTitle}"`);
    return null;
  }
  log(`${vp}: draft dao mo — ${s.framePickCards.length} la`);
  if (s.framePickCards.length !== 3) fail(`${vp}: draft dao phai co 3 la, thay ${s.framePickCards.length}`);
  for (let i = 0; i < s.framePickCards.length; i++) {
    const c = s.framePickCards[i];
    if (!/dmg/.test(c) || !/nhát\/giây/.test(c) || !/tầm/.test(c) || !/Đặc biệt:/.test(c)) {
      fail(`${vp}: la dao ${i} thieu dmg/toc/tam/dac biet: "${c.slice(0, 160)}"`);
    }
  }
  return s;
}

async function runViewport844(page) {
  const vp = '844';
  await page.setViewportSize({ width: 844, height: 390 });
  const s = await deployAndDraft(page, vp);
  if (!s) return;
  await page.screenshot({ path: path.join(OUT, `draft-melee-${vp}.png`) });
  log(`${vp}: la dao: ${JSON.stringify(s.framePickCards.map((c) => c.slice(0, 40)))}`);
  await clickCard(page, 0); await sleep(600);
  const after = await snap(page);
  if (after.framePickOpen) fail(`${vp}: chon dao xong dialog khong dong`);
  if (after.state !== 'PLAYING') fail(`${vp}: chon dao xong game phai PLAYING, thay ${after.state}`);
  const MELEE_IDS = ['DAO_RUA', 'MA_TAU', 'GIAO', 'BUA', 'LIEM', 'GAY'];
  if (!MELEE_IDS.includes(after.meleeEquip)) fail(`${vp}: meleeEquip la "${after.meleeEquip}"`);
  else log(`${vp}: da chon dao ${after.meleeEquip}, dan chung ${after.commonAmmo}`);
  // Chuot phai that: macheteCd phai duoc set (chem da no).
  await godHealth(page);
  await page.mouse.move(422, 195);
  await page.mouse.click(422, 195, { button: 'right' });
  await sleep(250);
  const sw = await snap(page);
  if (!(sw.macheteCd > 0 || sw.macheteT > 0)) fail(`${vp}: chuot phai khong chem (macheteCd=${sw.macheteCd} macheteT=${sw.macheteT})`);
  else log(`${vp}: chuot phai chem OK (macheteCd=${sw.macheteCd})`);
}

async function runViewport1280(page) {
  const vp = '1280';
  await page.setViewportSize({ width: 1280, height: 720 });
  const s = await deployAndDraft(page, vp);
  if (!s) return;
  await page.screenshot({ path: path.join(OUT, `draft-melee-${vp}.png`) });
  await clickCard(page, 0); await sleep(600);
  let cur = await snap(page);
  if (cur.noGame) { fail(`${vp}: khong co window.game (DEV)`); return; }
  if (cur.framePickOpen) { fail(`${vp}: chon dao xong dialog khong dong`); return; }
  log(`${vp}: vao run — dao ${cur.meleeEquip}, dan chung ${cur.commonAmmo}, owned=${JSON.stringify(cur.owned)}`);
  if (cur.commonAmmo !== 100) fail(`${vp}: run moi (chua mod) dan chung phai 100, thay ${cur.commonAmmo}`);
  await godHealth(page);

  // --- MA TROI: spawn roi ban dan thuong tu xa, phai tan (GONE).
  {
    const spawned = await page.evaluate(() => {
      const g = window.game;
      for (let i = 0; i < 3; i++) g.wisps.spawn(g.wispCtx());
      return g.wisps.list.map((w) => ({ x: w.x, y: w.y, state: w.state, guide: !!w.guide }));
    });
    const target0 = spawned.find((w) => !w.guide);
    if (!target0) { fail(`${vp}: spawn 3 lan khong co ma troi thuong (khong phai guide)`); }
    else {
      log(`${vp}: ma troi spawn tai (${target0.x}, ${target0.y}) state=${target0.state}`);
      // Ban tu xa (~350px): nguoi choi dung yen, ngam thang ma troi, bop co
      // lien tuc, moi phat ngam lai (ma troi troi di); giu khoang cach de
      // ma troi khong tu tan vi nguoi lai gan (SETTLE + <60px -> GONE).
      const gone = await page.evaluate(async () => {
        const g = window.game;
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        g.player.switchToFrame('LUC');
        for (let i = 0; i < 14; i++) {
          const w = g.wisps.list.find((q) => q.state !== 'GONE' && !q.guide);
          if (!w) return true; // da tan het (khong con ma troi thuong)
          const dx = w.x - g.player.x, dy = w.y - g.player.y;
          const d = Math.hypot(dx, dy);
          // Giu khoang cach 300-420: qua gan thi lai gan gay tan tu nhien.
          if (d < 300) {
            g.player.x -= (dx / d) * 60;
            g.player.y -= (dy / d) * 60;
          }
          g.player.aimAngle = Math.atan2(w.y - g.player.y, w.x - g.player.x);
          const ret = g.player.shoot();
          if (ret && ret.bullets) for (const b of ret.bullets) g.bullets.push(b);
          await sleep(350);
        }
        return g.wisps.list.every((q) => q.guide || q.state === 'GONE');
      });
      await sleep(400);
      cur = await snap(page);
      const left = cur.wisps.filter((w) => !w.guide && w.state !== 'GONE');
      if (!gone || left.length) fail(`${vp}: ban ma troi khong tan — con ${JSON.stringify(left)}`);
      else log(`${vp}: ma troi tan khi bi dan thuong ban OK`);
    }
  }

  // --- MOD VINH VIEN: cap Hon, mo man Mo khoa, mua 2 mod o lo ren.
  {
    await page.evaluate(() => {
      const g = window.game;
      g.meta.data.meta.hon = 500;
      g.meta.save();
    });
    await page.evaluate(() => { window.game.openRogueDialog(); });
    await sleep(800);
    cur = await snap(page);
    if (!cur.rogueOpen) { fail(`${vp}: openRogueDialog khong mo man Mo khoa`); }
    else {
      await page.evaluate(() => {
        document.querySelector('.rogue-tab[data-tab="offering"]')?.click();
        const pane = document.querySelector('[data-pane="offering"]');
        if (pane) pane.scrollTop = pane.scrollHeight;
      });
      await sleep(500);
      cur = await snap(page);
      if (cur.rogueMods.length !== 5) fail(`${vp}: muc mod phai co 5 hang, thay ${cur.rogueMods.length}`);
      else log(`${vp}: muc mod: ${JSON.stringify(cur.rogueMods.map((r) => r.slice(0, 60)))}`);
      await page.screenshot({ path: path.join(OUT, `mods-${vp}.png`) });
      const buy = async (labelRe) => page.evaluate((reSrc) => {
        const re = new RegExp(reSrc);
        const btns = [...document.querySelectorAll('#rogueMods .rogue-buy')];
        const b = btns.find((x) => re.test(x.textContent || ''));
        if (!b || b.disabled) return false;
        b.click();
        return true;
      }, labelRe.source);
      if (!await buy(/Băng đạn dự phòng/)) {
        // Nut nam o hang (ten o .rogue-name, nut chi co gia) — tim theo hang.
        const ok = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#rogueMods .rogue-row')];
          const row = rows.find((r) => /Băng đạn dự phòng/.test(r.textContent || ''));
          const b = row?.querySelector('.rogue-buy');
          if (!b || b.disabled) return false;
          b.click();
          return true;
        });
        if (!ok) fail(`${vp}: khong bam duoc nut mua Bang dan du phong`);
      }
      await sleep(500);
      cur = await snap(page);
      if (!cur.permanentMods.includes('MOD_AMMO_STOCK')) fail(`${vp}: mua xong khong co MOD_AMMO_STOCK: ${JSON.stringify(cur.permanentMods)}`);
      else if (cur.hon !== 400) fail(`${vp}: mua Bang dan du phong phai tru 100 Hon (500->400), thay ${cur.hon}`);
      else log(`${vp}: mua Bang dan du phong OK — Hon ${cur.hon}`);
      const ok2 = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#rogueMods .rogue-row')];
        const row = rows.find((r) => /Ghe chở sẵn/.test(r.textContent || ''));
        const b = row?.querySelector('.rogue-buy');
        if (!b || b.disabled) return false;
        b.click();
        return true;
      });
      await sleep(500);
      cur = await snap(page);
      if (!ok2) fail(`${vp}: khong bam duoc nut mua Ghe cho san`);
      else if (!cur.permanentMods.includes('MOD_READY_BOAT')) fail(`${vp}: mua xong khong co MOD_READY_BOAT`);
      else if (cur.hon !== 150) fail(`${vp}: mua Ghe cho san phai tru 250 Hon (400->150), thay ${cur.hon}`);
      else log(`${vp}: mua Ghe cho san OK — Hon ${cur.hon}, mods=${JSON.stringify(cur.permanentMods)}`);
      // Mod da mua phai hien ĐÃ MUA (khong mua trung duoc).
      cur = await snap(page);
      const boughtRow = cur.rogueMods.find((r) => /Băng đạn dự phòng/.test(r));
      if (boughtRow && !/ĐÃ MUA/.test(boughtRow)) fail(`${vp}: hang da mua phai hien ĐÃ MUA: "${boughtRow}"`);
      await page.click('#closeRogueBtn'); await sleep(500);
      cur = await snap(page);
      if (cur.rogueOpen) fail(`${vp}: dong man Mo khoa khong duoc`);
    }
  }

  // --- RUN MOI: mod ap ngay tu dau (dan 300 + them Sung Truong).
  {
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun(g.selectedOperator, g.difficulty);
    });
    const ds = await waitFor(page, (x) => x.framePickOpen, 20000);
    if (!ds) { fail(`${vp}: run moi khong mo draft dao`); return; }
    await page.screenshot({ path: path.join(OUT, `draft-melee-run2-${vp}.png`) });
    await clickCard(page, 1); await sleep(800);
    cur = await snap(page);
    if (cur.commonAmmo !== 300) fail(`${vp}: run moi co mod Bang dan phai 300 dan (100+200), thay ${cur.commonAmmo}`);
    else log(`${vp}: run moi dan chung 300 OK (mod +200)`);
    if (!cur.owned.some((f) => f.id === 'TRUONG')) fail(`${vp}: run moi co mod Ghe cho san phai co them TRUONG, owned=${JSON.stringify(cur.owned)}`);
    else log(`${vp}: run moi co them Sung Truong OK — owned=${JSON.stringify(cur.owned)}`);
    if (cur.damageMult !== 1) fail(`${vp}: khong mua Nong da mai thi dmg phai x1, thay ${cur.damageMult}`);
    await page.screenshot({ path: path.join(OUT, `hud-run2-${vp}.png`) });
  }

  // --- DEM 1: chem bang dao da chon (chuot phai that) phai lam quai mat mau.
  // Nhay ve 0,51 roi di qua chuoi hoang hon (phuoc -> khan -> draft) nhu
  // p3 — nhay thang sang 0,7 se mo dialog phuoc lam game tam dung, quai
  // khong spawn.
  {
    await godHealth(page);
    // Dua cho ve xa de khong can giup (can bang dao moi duoc tinh).
    await page.evaluate(() => {
      const g = window.game;
      if (g.dog) { g.dog.x = g.player.x + 3000; g.dog.y = g.player.y + 3000; }
      g.dayCycle.time01 = 0.51;
    });
    const clickPerkCard = (idx) => page.evaluate((idx) => {
      const btns = [...document.querySelectorAll('#perkOptionsGrid .perk-option-btn')];
      if (!btns[idx]) return false;
      btns[idx].click();
      return true;
    }, idx);
    let s2 = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'PHƯỚC ĐÊM', 30000);
    if (!s2) { fail(`${vp}: nhay hoang hon khong thay dialog PHUOC DEM`); return; }
    await clickPerkCard(0); await sleep(600);
    s2 = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'LỜI KHẤN ĐẦU HÔM', 10000);
    if (!s2) { fail(`${vp}: khong thay dialog KHAN`); return; }
    const vi = Math.max(0, s2.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
    await clickPerkCard(vi); await sleep(600);
    s2 = await waitFor(page, (x) => x.framePickOpen, 10000);
    if (!s2) { fail(`${vp}: khong thay dialog DRAFT hoang hon`); return; }
    await clickCard(page, 0); await sleep(800);
    log(`${vp}: qua chuoi hoang hon dem 1, doi quai spawn`);
    const withZombies = await waitFor(page, (x) => x.zombiesAlive > 0, 40000);
    if (!withZombies) { fail(`${vp}: doi den 40s khong thay quai dem 1`); return; }
    log(`${vp}: dem 1 co ${withZombies.zombiesAlive} quai`);
    let hit = false;
    for (let attempt = 0; attempt < 8 && !hit; attempt++) {
      const before = await snap(page);
      if (!before.near) { await sleep(1000); continue; }
      const z = before.near;
      // Dich den sat quai (40px), ngam thang no, chem 1 phat chuot phai.
      await page.evaluate(({ x, y }) => {
        const g = window.game;
        g.player.x = x; g.player.y = y;
      }, { x: z.x + 40, y: z.y });
      await sleep(200);
      const aimed = await snap(page);
      if (!aimed.near) continue;
      await page.mouse.move(aimed.near.sx, aimed.near.sy);
      await sleep(120);
      const hpBefore = aimed.near.hp;
      await page.mouse.click(aimed.near.sx, aimed.near.sy, { button: 'right' });
      await sleep(350);
      const after = await snap(page);
      const same = after.near;
      // Quai chet (bien mat) hoac mat mau so voi truoc khi chem.
      if (after.zombiesAlive < before.zombiesAlive) { hit = true; log(`${vp}: chem dao ha 1 con (${before.zombiesAlive} -> ${after.zombiesAlive} quai)`); }
      else if (same && same.hp < hpBefore) { hit = true; log(`${vp}: chem dao lam quai mat mau ${hpBefore} -> ${same.hp}`); }
      else await sleep(400);
    }
    if (!hit) fail(`${vp}: chem 8 phat chuot phai khong lam quai nao mat mau`);
  }
}

(async () => {
  server = await startServer();
  log(`server: ${server.base}`);
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'],
    executablePath: process.env.CHROME_BIN || path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
  });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('  pageerror:', String(e).slice(0, 300)));
  try {
    // 844 truoc (save sach, chua mua mod) roi moi 1280.
    await runViewport844(page);
    await runViewport1280(page);
  } catch (e) {
    fail(`exception: ${e && e.stack ? e.stack.slice(0, 600) : e}`);
  } finally {
    await browser.close();
    server.proc.kill('SIGTERM');
  }
  if (failures.length) {
    console.error(`weapon_c_p4_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('weapon_c_p4_live OK');
})().catch((e) => {
  console.error('weapon_c_p4_live: FAIL —', e);
  try { server?.proc?.kill('SIGTERM'); } catch { /* bo qua */ }
  process.exit(1);
});
