// Probe live Huong C phase 3 — shop thu hep + dan 1 loai + infusion/
// thich nghi (goi y draft) + roi sung/POI.
// Dev server + headless Chromium (pattern check_weapon_c_p2_live.cjs).
//
// Luong 1280x720 (day du): deploy -> shop (mua dan $40/100, doi ten) ->
// drop dan +100 / drop sung (tang khung, khong tu doi; lan 2 +50 XP) ->
// het dan chung: sung thuong khong ban duoc, Luc van ban duoc -> POI
// GAUGE (+300 dan +$150) / BOAT (+200 dan +20 Hon, khong tang sung) ->
// danh dem 1 chi bang Luc (dan chi) -> binh minh thich nghi LEAD ->
// draft dem 2 phai hien "khang DAN CHI x0,45" + la hop vien xanh.
// Luong 844x390 (gon): shop + draft dem 1 (chup dialog doi nhieu).
// Anh: ~/workspace/pilot-previews/weapon-c/phase3/
// Dung: node scripts/check_weapon_c_p3_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'weapon-c', 'phase3');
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
  console.error('weapon_c_p3_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

const IDX_TO_FRAME = ['LUC', 'HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO'];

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

/** Snapshot trang thai game cho probe. */
async function snap(page) {
  return page.evaluate((IDX_TO_FRAME) => {
    const g = window.game;
    if (!g) return { noGame: true };
    const p = g.player;
    const rf = p.runFrames;
    const activeFrameId = IDX_TO_FRAME[p.currentWeaponIndex];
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
      night: g.nightNumber,
      time01: +g.dayCycle.time01.toFixed(3),
      health: Math.round(p.health),
      cash: p.cash,
      hon: g.meta.data.meta.hon,
      commonAmmo: p.commonAmmo,
      activeAmmo: p.activeWeapon.currentAmmo,
      activeReserve: p.activeWeapon.reserveAmmo === Infinity ? 'INF' : p.activeWeapon.reserveAmmo,
      bullets: g.bullets.length,
      owned: rf.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level, xp: f.xpKills, kills: f.kills })),
      activeFrameId,
      zombiesAlive: zs.length,
      remaining: g.spawner.zombiesRemainingToSpawn,
      adapt: g.hordeAdaptation,
      ammoText: document.querySelector('#activeAmmoText')?.textContent ?? '',
      armoryOpen: !!document.querySelector('#armoryDialog')?.open,
      armoryTitle: document.querySelector('#armoryTitle')?.textContent ?? '',
      armoryTabs: [...document.querySelectorAll('#armoryItemsList .bag-tab')].map((b) => b.textContent.trim()),
      armoryBody: (document.querySelector('#armoryItemsList .bag-body')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 600),
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickSubtitle: document.querySelector('#framePickSubtitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => ({
        text: (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300),
        good: b.style.outline.includes('74') || b.style.outline.includes('green') || b.style.outline !== '',
      })),
      perkCards: [...document.querySelectorAll('#perkOptionsGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)),
      nearScr: scr,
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

async function godHealth(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (!g) return;
    g.player.health = 99999;
    g.player.maxHealth = 99999;
  });
}

async function jumpToDusk(page) {
  await page.evaluate(() => { const g = window.game; if (g) g.dayCycle.time01 = 0.51; });
}

/** Xa het dialog len cap / perk le dang mo (game tam dung khi dialog mo
 *  nen khong duoc nhay hoang hon khi con dialog ton). Chi xa dialog
 *  KHONG phai chuoi hoang hon (phuoc/khan/draft thi de yen). */
async function drainLevelUps(page) {
  for (let i = 0; i < 6; i++) {
    const s = await snap(page);
    if (s.framePickOpen && !(s.framePickTitle || '').startsWith('HOÀNG HÔN')) {
      await clickCard(page, '#framePickGrid', 0); await sleep(500);
      continue;
    }
    if (s.perkOpen && s.perkTitle !== 'PHƯỚC ĐÊM' && s.perkTitle !== 'LỜI KHẤN ĐẦU HÔM') {
      await clickCard(page, '#perkOptionsGrid', 0); await sleep(500);
      continue;
    }
    break;
  }
}

/** Cho dialog PHUOC DEM, vua cho vua bam qua cac dialog khac mo chen
 *  (hoi dong lang sang som mo 2s sau binh minh — dung luc nhay hoang
 *  hon — hoac level-up ton). */
async function waitBlessing(page, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await snap(page);
    if (s.perkOpen && s.perkTitle === 'PHƯỚC ĐÊM') return s;
    if (s.framePickOpen && !(s.framePickTitle || '').startsWith('HOÀNG HÔN')) {
      await clickCard(page, '#framePickGrid', 0); await sleep(500); continue;
    }
    if (s.perkOpen && s.perkTitle !== 'LỜI KHẤN ĐẦU HÔM') {
      await clickCard(page, '#perkOptionsGrid', 0); await sleep(500); continue;
    }
    await sleep(250);
  }
  return null;
}

/** Chuoi hoang hon: phuoc (la 0) -> khan (tranh Dot Dong) -> draft mo.
 *  Xu ly theo trang thai hien tai (co the chuoi da bat dau san) thay vi
 *  gia dinh luc nao cung bat dau tu phuoc. */
async function openDraft(page, vp) {
  let s = await snap(page);
  if (s.framePickOpen && (s.framePickTitle || '').startsWith('HOÀNG HÔN')) return s;
  if (!(s.perkOpen && s.perkTitle === 'PHƯỚC ĐÊM')) {
    if (s.perkOpen && s.perkTitle === 'LỜI KHẤN ĐẦU HÔM') {
      // Da qua phuoc, dang o khan.
    } else {
      s = await waitBlessing(page);
      if (!s) { fail(`${vp}: khong thay dialog PHUOC DEM`); return null; }
      await clickCard(page, '#perkOptionsGrid', 0); await sleep(600);
    }
  } else {
    await clickCard(page, '#perkOptionsGrid', 0); await sleep(600);
  }
  s = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'LỜI KHẤN ĐẦU HÔM', 10000);
  if (!s) { fail(`${vp}: khong thay dialog KHAN`); return null; }
  const vi = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
  await clickCard(page, '#perkOptionsGrid', vi); await sleep(600);
  s = await waitFor(page, (x) => x.framePickOpen, 10000);
  if (!s) { fail(`${vp}: khong thay dialog DRAFT`); return null; }
  return s;
}

async function runViewport1280(page) {
  const vp = '1280';
  const W = 1280, H = 720;
  await page.setViewportSize({ width: W, height: H });
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s`);
  await godHealth(page);
  let s = await snap(page);
  if (s.noGame) { fail(`${vp}: khong co window.game (DEV)`); return; }
  log(`${vp}: vao run — cash=$${s.cash} dan chung=${s.commonAmmo} owned=${JSON.stringify(s.owned)}`);
  if (s.commonAmmo !== 100) fail(`${vp}: run moi dan chung phai 100, thay ${s.commonAmmo}`);

  // --- 1) SHOP: B mo kho, mua dan $40/100.
  await page.keyboard.press('KeyB'); await sleep(800);
  s = await snap(page);
  if (!s.armoryOpen) { fail(`${vp}: bam B khong mo kho`); }
  else {
    log(`${vp}: kho mo — title="${s.armoryTitle}" tabs=${JSON.stringify(s.armoryTabs)}`);
    if (s.armoryTitle !== 'KHO ĐẠN & ĐỒ NGHỀ') fail(`${vp}: ten kho phai "KHO ĐẠN & ĐỒ NGHỀ", thay "${s.armoryTitle}"`);
    if (!s.armoryTabs.includes('Đạn')) fail(`${vp}: kho thieu tab Dan: ${JSON.stringify(s.armoryTabs)}`);
    if (s.armoryTabs.includes('Súng')) fail(`${vp}: kho van con tab Sung (phai bo)`);
    if (!/Đạn Thường — kho chung 100 viên/.test(s.armoryBody)) fail(`${vp}: tab Dan khong hien kho chung 100 vien: "${s.armoryBody.slice(0, 200)}"`);
    if (!/Mua 100 đạn thường · \$40/.test(s.armoryBody)) fail(`${vp}: tab Dan khong co nut mua 100 dan $40: "${s.armoryBody.slice(0, 300)}"`);
    if (/Mua súng|nâng cấp|Nâng cấp/.test(s.armoryBody)) fail(`${vp}: tab Dan van con mua sung/nang cap chi so`);
    await page.screenshot({ path: path.join(OUT, `shop-${vp}.png`) });
    const cashBefore = s.cash, ammoBefore = s.commonAmmo;
    const bought = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('#armoryItemsList .bag-foot .bag-btn')];
      const b = btns.find((x) => /Mua 100 đạn thường/.test(x.textContent || ''));
      if (!b || b.disabled) return false;
      b.click();
      return true;
    });
    await sleep(500);
    s = await snap(page);
    if (!bought) fail(`${vp}: khong bam duoc nut mua dan`);
    else if (s.cash !== cashBefore - 40 || s.commonAmmo !== ammoBefore + 100) {
      fail(`${vp}: mua dan sai so — cash ${cashBefore}->${s.cash} (can -40), dan ${ammoBefore}->${s.commonAmmo} (can +100)`);
    } else log(`${vp}: mua dan OK — cash $${s.cash}, dan chung ${s.commonAmmo}`);
    await page.click('#closeArmoryBtn'); await sleep(500);
    s = await snap(page);
    if (s.armoryOpen) fail(`${vp}: dong kho khong duoc`);
  }

  // --- 2) ROI DAN +100 va ROI SUNG (qua dung code path collectDrop that).
  {
    const before = (await snap(page)).commonAmmo;
    const after = await page.evaluate(() => {
      const g = window.game;
      g.collectDrop({ id: 999001, type: 'AMMO', x: g.player.x, y: g.player.y, radius: 15, lifeTime: 32, bobTimer: 0 });
      return g.player.commonAmmo;
    });
    if (after !== before + 100) fail(`${vp}: roi dan phai +100 (tu ${before} len ${after})`);
    else log(`${vp}: roi dan OK — ${before} -> ${after}`);
  }
  {
    let st = await page.evaluate(() => {
      const g = window.game;
      const before = { owned: g.player.runFrames.ownedFrames.map((f) => f.frameId), active: g.player.activeWeapon.config.type };
      g.collectDrop({ id: 999002, type: 'WEAPON_SHOTGUN', x: g.player.x, y: g.player.y, radius: 15, lifeTime: 32, bobTimer: 0 });
      const owned = g.player.runFrames.ownedFrames.map((f) => ({ id: f.frameId, xp: f.xpKills }));
      return { before, owned, active: g.player.activeWeapon.config.type };
    });
    if (!st.owned.some((f) => f.id === 'HOA_CAI')) fail(`${vp}: nhat sung roi lan 1 phai tang khung HOA_CAI, thay ${JSON.stringify(st.owned)}`);
    else if (st.active !== st.before.active) fail(`${vp}: nhat khung KHONG duoc tu doi sung (dang cam doi)`);
    else log(`${vp}: nhat sung lan 1 OK — tang khung HOA_CAI, khong tu doi sung`);
    st = await page.evaluate(() => {
      const g = window.game;
      g.collectDrop({ id: 999003, type: 'WEAPON_SHOTGUN', x: g.player.x, y: g.player.y, radius: 15, lifeTime: 32, bobTimer: 0 });
      return g.player.runFrames.ownedFrames.map((f) => ({ id: f.frameId, xp: f.xpKills }));
    });
    const hoa = st.find((f) => f.id === 'HOA_CAI');
    if (!hoa || hoa.xp !== 50) fail(`${vp}: nhat sung roi lan 2 (da co khung) phai +50 XP HOA_CAI, thay ${JSON.stringify(st)}`);
    else log(`${vp}: nhat sung lan 2 OK — HOA_CAI +50 XP`);
    // +50 XP du nguong len cap -> dialog len cap co the mo: dong bang cach chon la 0.
    for (let i = 0; i < 3; i++) {
      const q = await snap(page);
      if (!q.framePickOpen) break;
      await clickCard(page, '#framePickGrid', 0); await sleep(500);
    }
  }

  // --- 3) HET DAN CHUNG: sung thuong khong ban duoc, Luc van ban duoc.
  {
    await page.keyboard.press('Digit2'); await sleep(400); // HOA_CAI (o 2)
    s = await snap(page);
    if (s.activeFrameId !== 'HOA_CAI') fail(`${vp}: phim 2 khong doi sang HOA_CAI, dang cam ${s.activeFrameId}`);
    const r = await page.evaluate(async () => {
      const g = window.game;
      g.player.ammoPool.value = 0;
      g.player.activeWeapon.currentAmmo = 0;
      const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
      // Dem truc tiep tu gia tri tra ve cua shoot(): vien dan duoc tao
      // ra luc bop co (khong dem g.bullets — dan bay het tam la mat khoi
      // mang, dem sau se thieu). Cach nhau 300ms de qua fireCooldown.
      let hoaBullets = 0;
      for (let i = 0; i < 5; i++) {
        const ret = g.player.shoot();
        if (ret) hoaBullets += (ret.bullets?.length ?? 0) + (ret.isRailgunShot ? 1 : 0);
        await sleep(300);
      }
      g.player.switchToFrame('LUC');
      let lucBullets = 0;
      for (let i = 0; i < 5; i++) {
        const ret = g.player.shoot();
        if (ret) lucBullets += (ret.bullets?.length ?? 0) + (ret.isRailgunShot ? 1 : 0);
        await sleep(300);
      }
      return { hoaBullets, lucBullets, pool: g.player.commonAmmo };
    });
    if (r.hoaBullets !== 0) fail(`${vp}: het dan chung ma HOA_CAI van ban duoc (${r.hoaBullets} vien)`);
    else if (r.lucBullets === 0) fail(`${vp}: het dan chung ma LUC khong ban duoc (0 vien)`);
    else log(`${vp}: het dan OK — HOA_CAI 0 vien, LUC ${r.lucBullets} vien`);
    await page.evaluate(() => { const g = window.game; g.player.ammoPool.value = 200; });
  }

  // --- 4) POI GAUGE / BOAT: dung o CHO KHO gan POI roi bam E that qua
  // tryDeltaInteract. (Bai hoc: dung DUNG len POI — POI thuong nam o
  // nuoc nong, tryDeltaInteract re sang nhanh "quang chai" tra true
  // truoc khi toi switch POI. Cho kho = depthAt <= 0,02, trong vong 80.)
  for (const [kind, check] of [
    ['GAUGE', { ammo: 300, cash: 150, hon: 0, notFrame: 'BAN_CA' }],
    ['BOAT', { ammo: 200, cash: 0, hon: 20, notFrame: 'SET' }],
  ]) {
    const before = await snap(page);
    const res = await page.evaluate((kind) => {
      const g = window.game;
      const d = g.terrain.delta;
      if (!d) return { ok: false, why: 'khong co delta' };
      const poi = d.pois.find((p) => p.kind === kind && !p.done);
      if (!poi) return { ok: false, why: `khong tim thay POI ${kind} chua xong` };
      // BOAT/GAUGE chi lo luc nuoc rong (isExposed: elev > waterLine).
      // Dua gio ve buoi trua (time01 0.25 = trieu thap nhat) roi goi
      // setTime de ha waterLine ngay; GAUGE giu them tide 0.73 cho vach.
      g.dayCycle.time01 = 0.25;
      d.setTime(0.25);
      if (kind === 'GAUGE') d.tide = 0.73;
      // Bai hoc: NHANH DAT BAY THOI LOI chay o buoi trua (time 0.15-0.35)
      // tren bai bun — lan bam E dau tien DAT BAY (tieu 1 tre) thay vi toi
      // POI, bay do sau do chan moi lan bam trong vong 60. Lap san 3 bay
      // o goc xa ban do de nhanh dat bay tat (du 3/3) va khong bay nao gan POI.
      g.mudTraps = [{ x: 80, y: 80 }, { x: 100, y: 80 }, { x: 80, y: 100 }];
      const offs = [];
      for (const r of [50, 65, 75]) for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2;
        offs.push([Math.round(Math.cos(th) * r), Math.round(Math.sin(th) * r)]);
      }
      const depths = offs.map(([dx, dy]) => Math.round(d.depthAt(poi.x + dx, poi.y + dy) * 100) / 100);
      const t01 = g.dayCycle.time01;
      for (let oi = 0; oi < offs.length; oi++) {
        const [dx, dy] = offs[oi];
        const dep = depths[oi];
        // Nhanh quang chai chan khi nuoc nong 0,02-0,12 (ban ngay); nhanh
        // tam song chan khi 0,05-0,4 vao buoi trua (time 0,2-0,35). Ngoai
        // hai vung do (cho kho <=0,02 hoac nuoc sau >0,4) thi toi duoc POI.
        if (dep > 0.02 && dep <= 0.12) continue;
        if (dep > 0.05 && dep <= 0.4 && t01 >= 0.2 && t01 < 0.35) continue;
        const x = poi.x + dx, y = poi.y + dy;
        g.player.x = x;
        g.player.y = y;
        // promptCycle le + to/mo gan do -> tryDeltaInteract tra false
        // (nhuong cho do lang). Dat chan de test nhanh POI.
        g.promptCycle = 0;
        // Bam E toi 4 lan moi cho: lan 1 co the bi nhanh chen tieu hao
        // duoc (NOTE, sung chua hai, quang chai lan dau...) — bam tiep
        // thi toi POI. Nhanh khong tieu hao (da hai roi) thi doi cho khac.
        for (let k = 0; k < 4 && !poi.done; k++) g.tryDeltaInteract();
        if (poi.done) return { ok: true, used: true, off: [dx, dy] };
      }
      return { ok: false, why: `khong dung duoc cho nao quanh POI ${kind} (da thu ${offs.length} huong; depth tai POI=${Math.round(d.depthAt(poi.x, poi.y) * 100) / 100}, time=${Math.round(t01 * 100) / 100}, depths=${JSON.stringify(depths)}, lastTexts=${JSON.stringify(g.particles.floatingTexts.slice(-8).map((t) => t.text))})` };
    }, kind);
    await sleep(400);
    const after = await snap(page);
    if (!res.ok) fail(`${vp}: POI ${kind} — ${res.why}`);
    else if (!res.used) fail(`${vp}: POI ${kind} — tryDeltaInteract tra false (khong kich hoat)`);
    else {
      const dAmmo = after.commonAmmo - before.commonAmmo;
      const dCash = after.cash - before.cash;
      const dHon = after.hon - before.hon;
      const gotFrame = after.owned.some((f) => f.id === check.notFrame) && !before.owned.some((f) => f.id === check.notFrame);
      if (dAmmo !== check.ammo || dCash !== check.cash || dHon !== check.hon) {
        fail(`${vp}: POI ${kind} sai thuong — dan +${dAmmo} (can +${check.ammo}), $ +${dCash} (can +${check.cash}), Hon +${dHon} (can +${check.hon})`);
      } else if (gotFrame) fail(`${vp}: POI ${kind} van tang khung ${check.notFrame}`);
      else log(`${vp}: POI ${kind} OK — +${dAmmo} dan, +$${dCash}, +${dHon} Hon, khong tang khung ${check.notFrame}`);
    }
  }

  // --- 5) Draft dem 1 (khong goi y khang — chua co dem nao truoc do).
  await jumpToDusk(page);
  s = await openDraft(page, vp);
  if (s) {
    await page.screenshot({ path: path.join(OUT, `draft-night1-${vp}.png`) });
    log(`${vp}: DRAFT dem 1 — subtitle="${s.framePickSubtitle}"`);
    if (s.framePickCards.length !== 3) fail(`${vp}: draft dem 1 phai co 3 la, thay ${s.framePickCards.length}`);
    if (/kháng/.test(s.framePickSubtitle)) fail(`${vp}: draft dem 1 chua co dem truoc nen khong duoc hien goi y khang`);
    await clickCard(page, '#framePickGrid', 0); await sleep(500);
  }

  // --- 6) Danh dem 1 CHI BANG LUC (dan chi) -> binh minh thich nghi LEAD.
  {
    let mouseDown = false;
    const t0 = Date.now();
    const BUDGET_MS = 300000;
    let shotLog = 0;
    while (Date.now() - t0 < BUDGET_MS) {
      s = await snap(page);
      if (s.noGame) { fail(`${vp}: mat window.game giua dem 1`); break; }
      if (s.state === 'GAME_OVER') { fail(`${vp}: GAME OVER dem 1`); break; }
      if (s.framePickOpen) {
        // Len cap sung (chi Luc duoc ban) — chon la 0.
        await clickCard(page, '#framePickGrid', 0); await sleep(500);
        if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
        continue;
      }
      if (s.perkOpen) { await clickCard(page, '#perkOptionsGrid', 0); await sleep(500); continue; }
      if (s.zombiesAlive === 0 && s.remaining === 0) {
        // Het song dem 1 — cho binh minh chay adaptHorde (toi da ~100s).
        // Bai hoc: KIEM TRA adapt TRUOC khi bam dialog — dialog phuoc/
        // khan/draft mo SAU binh minh, bam mu se tu an het chuoi hoang hon
        // dem 2. Chi bam dialog len cap (mo giua dem, adapt chua chay).
        let adapted = null;
        for (let i = 0; i < 250; i++) {
          await sleep(400);
          const q = await snap(page);
          if (q.adapt !== 'NONE') { adapted = q; break; }
          if (q.framePickOpen) { await clickCard(page, '#framePickGrid', 0); await sleep(400); continue; }
          if (q.perkOpen) {
            // Perk cuoi song mo ngay khi het song (TRUOC binh minh) nen
            // phai bam cho qua thi thoi gian moi troi toi binh minh.
            // Phuoc/khan chi mo o hoang hon (SAU binh minh) — khong bam,
            // de handleDuskChain xu ly (adapt luc do chac chan da chay).
            if (q.perkTitle === 'PHƯỚC ĐÊM' || q.perkTitle === 'LỜI KHẤN ĐẦU HÔM') break;
            await clickCard(page, '#perkOptionsGrid', 0); await sleep(400); continue;
          }
        }
        if (!adapted) {
          await jumpToDusk(page);
          adapted = await waitFor(page, (x) => x.adapt !== 'NONE', 20000);
        }
        if (adapted) log(`${vp}: het dem 1 — thich nghi = ${adapted.adapt} (can LEAD)`);
        else log(`${vp}: het dem 1 — KHONG thay thich nghi sau khi cho + nhay hoang hon`);
        break;
      }
      if (s.activeFrameId !== 'LUC') { await page.keyboard.press('Digit1'); await sleep(300); s = await snap(page); }
      await godHealth(page);
      if (s.nearScr && s.nearScr.x > 20 && s.nearScr.x < W - 20 && s.nearScr.y > 60 && s.nearScr.y < H - 160) {
        await page.mouse.move(s.nearScr.x, s.nearScr.y);
      } else {
        await page.mouse.move(Math.round(W / 2), Math.round(H / 2));
      }
      if (!mouseDown) { await page.mouse.down(); mouseDown = true; }
      if (++shotLog % 120 === 0) log(`${vp}: dem 1 dang ban Luc... quai ${s.zombiesAlive}, con spawn ${s.remaining}`);
      await sleep(250);
    }
    if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
    s = await snap(page);
    log(`${vp}: sau dem 1 — adapt=${s.adapt}, dem=${s.night}, time=${s.time01}`);
    if (s.adapt !== 'LEAD') fail(`${vp}: danh dem 1 chi bang Luc thi bay phai khang LEAD, thay ${s.adapt}`);
  }

  // --- 7) Draft dem 2: phai hien goi y khang DAN CHI + la hop vien xanh.
  // Xa het dialog len cap ton tu dem 1 TRUOC khi nhay hoang hon (game
  // tam dung khi dialog mo nen crossed(0.52) khong bao gio chay).
  await drainLevelUps(page);
  await jumpToDusk(page);
  // Hoi dong lang mo 2s sau binh minh — co the no dung luc nay; cho no
  // mo roi bam qua truoc khi doi phuoc.
  await sleep(3000);
  await drainLevelUps(page);
  s = await openDraft(page, vp);
  if (!s) log(`${vp}: CHAN DOAN draft dem 2 loi — ${JSON.stringify(await snap(page))}`);
  if (s) {
    await page.screenshot({ path: path.join(OUT, `draft-night2-${vp}.png`) });
    log(`${vp}: DRAFT dem 2 — subtitle="${s.framePickSubtitle}"`);
    const sub = s.framePickSubtitle;
    if (!/kháng ĐẠN CHÌ ×0,45/.test(sub)) fail(`${vp}: draft dem 2 phai hien "kháng ĐẠN CHÌ ×0,45", thay "${sub}"`);
    // La bi khang co dong warn bat dau bang ⚠; la hop co dong ✓.
    // (Khong dung /kháng/ vi la hop cung chua chu "khong kháng".)
    const warns = s.framePickCards.filter((c) => /⚠/.test(c.text)).length;
    const goods = s.framePickCards.filter((c) => c.good).length;
    log(`${vp}: draft dem 2 — ${warns} la bi khang, ${goods} la hop (vien xanh)`);
    if (warns === 0 && goods === 0) fail(`${vp}: draft dem 2 khong co la nao hien khang/hop`);
    if (warns > 0 && goods > 0 && warns + goods !== 3) fail(`${vp}: draft dem 2: la khang + la hop phai = 3, thay ${warns}+${goods}`);
    await clickCard(page, '#framePickGrid', 0); await sleep(500);
  }
  s = await snap(page);
  await page.screenshot({ path: path.join(OUT, `hud-${vp}.png`) });
  log(`${vp}: HUD cuoi — ammoText="${s.ammoText}" dan chung=${s.commonAmmo} owned=${JSON.stringify(s.owned)}`);
  if (!/^\d+ \/ (\d+|∞)$/.test(s.ammoText)) fail(`${vp}: HUD dan phai 1 so duy nhat (cur / kho chung), thay "${s.ammoText}"`);
  log(`${vp}: XONG`);
}

async function runViewport844(page) {
  const vp = '844';
  const W = 844, H = 390;
  await page.setViewportSize({ width: W, height: H });
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s`);
  await godHealth(page);
  let s = await snap(page);
  if (s.noGame) { fail(`${vp}: khong co window.game (DEV)`); return; }
  await page.keyboard.press('KeyB'); await sleep(800);
  s = await snap(page);
  if (!s.armoryOpen) fail(`${vp}: bam B khong mo kho`);
  else {
    if (s.armoryTitle !== 'KHO ĐẠN & ĐỒ NGHỀ') fail(`${vp}: ten kho sai "${s.armoryTitle}"`);
    await page.screenshot({ path: path.join(OUT, `shop-${vp}.png`) });
    await page.click('#closeArmoryBtn'); await sleep(500);
  }
  await jumpToDusk(page);
  s = await openDraft(page, vp);
  if (s) {
    await page.screenshot({ path: path.join(OUT, `draft-night1-${vp}.png`) });
    if (s.framePickCards.length !== 3) fail(`${vp}: draft dem 1 phai co 3 la`);
    await clickCard(page, '#framePickGrid', 0); await sleep(500);
  }
  log(`${vp}: XONG`);
}

let server = null;
(async () => {
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    for (const run of [runViewport1280, runViewport844]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`[p3] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await run(page);
      } catch (e) {
        fail(`loi chay probe — ${String(e).slice(0, 300)}`);
        try { await page.screenshot({ path: path.join(OUT, 'error.png') }); } catch { /* bo qua */ }
      } finally {
        await ctx.close();
      }
    }
  } catch (e) {
    fail(`khong chay duoc live probe — ${String(e).slice(0, 300)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`weapon_c_p3_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('weapon_c_p3_live: OK (shop $40/100 + roi dan/sung + het dan + POI + draft khang, 2 co man hinh)');
})();
