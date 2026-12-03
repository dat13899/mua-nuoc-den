// Probe live Huong C phase 2 — draft hoang hon + len cap sung + HUD moi.
// Dev server + headless Chromium (theo pattern check_hud_layout_live.cjs).
//
// Luong chay moi viewport (1280x800, 844x390): deploy -> nhay toi hoang hon
// -> chuoi phuoc -> khan -> draft (chup) -> ban that bang auto-aim, xu ly
// MOI dialog mo ra (len cap sung, phuoc/khan/draft hoang hon tu nhien,
// perk cuoi song) -> theo 1 khau sung draft toi Lv.3 (chup dialog len cap,
// kiem tra pick co tac dung that qua activeFrameStats) -> chup HUD.
//
// Bai hoc tu lan chay truoc (ghi lai de khoi lap lai):
// - Chuoi hoang hon la phuoc -> khan -> draft (3 dialog noi nhau), khong
//   phai phuoc -> draft.
// - Vow DOT_DONG ("Dot Dong Nua Dem") dot chay ca dong luc 0.75, giet het
//   quai con lai — probe tranh la nay khi khan (chon la dau tien khong
//   phai "Dot Dong").
// - Dem chi co 1 song (nightMode: intermission khong dem nguoc) nen Lv.3
//   (25 kill) co the can sang dem 2: khi song het (het quai + het spawn)
//   thi nhay toi hoang hon ke tiep thay vi doi sang tu nhien.
// - dayLength 240s: vong ban 240s di het 1 ngay — hoang hon tu nhien co
//   the mo giua vong ban, phai xu ly nhu dialog binh thuong.
// Anh: ~/workspace/pilot-previews/weapon-c/phase2/
// Dung: node scripts/check_weapon_c_p2_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'weapon-c', 'phase2');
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
  console.error('weapon_c_p2_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

// Thu tu khung theo WEAPON_ORDER (frame_effects.ts) — map weapon index -> frame.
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

/** Snapshot trang thai game cho probe (chi field nguyen thuy — Set trong
 *  FrameCombatStats khong serialize duoc nen rut gon thanh chuoi). */
async function snap(page) {
  return page.evaluate((IDX_TO_FRAME) => {
    const g = window.game;
    if (!g) return { noGame: true };
    const p = g.player;
    const rf = p.runFrames;
    const activeIdx = p.currentWeaponIndex;
    const activeFrameId = IDX_TO_FRAME[activeIdx];
    const activeOwned = rf.ownedFrames.find((f) => f.frameId === activeFrameId);
    const st = p.activeFrameStats ? p.activeFrameStats() : null;
    const sig = st ? JSON.stringify({
      dmg: st.dmgMult, rof: st.fireRateMult, magAdd: st.magAdd, magSet: st.magSet,
      pierce: st.pierce, noFalloff: st.pierceNoFalloff, extra: st.extraShots,
      dotF: st.dot?.fire?.dps ?? null, dotP: st.dot?.poison?.dps ?? null,
      wet: st.wetMult, critAdd: st.critChanceAdd, critMult: st.critMult,
      boss: st.bossDmgMult, exec: st.executeHpBelow, bonus: st.bonusDmgBelowHp,
      stun: st.stun, kb: st.knockbackMult, chain: st.chainTargets, nth: st.everyNthShot,
      charged: st.chargedShot, noAmmo: st.noAmmoChance, armor: st.armorPierce,
      silent: st.silentLevel, burst: st.burstCount, side: st.sideBeam,
      ground: st.groundFire, wall: st.wallFire, oil: st.oilPool, sec: st.secondaryExplosion,
      aoe: st.aoeRadiusMult, reload: st.reloadMult, range: st.rangeMult,
      move: st.moveSpeedWhileFiring, noJam: st.noJam, dual: st.dualBarrel,
      oneShot: st.oneShotWeak, stealth: st.stealthDmgMult, splash: st.critSplash,
    }) : null;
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
      owned: rf.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level, xp: f.xpKills, kills: f.kills, picks: [...f.picks] })),
      activeFrameId,
      activeLv: activeOwned ? activeOwned.level : 0,
      activeXp: activeOwned ? activeOwned.xpKills : 0,
      activeKills: activeOwned ? activeOwned.kills : 0,
      activePicks: activeOwned ? [...activeOwned.picks] : [],
      statsSig: sig,
      zombiesAlive: zs.length,
      remaining: g.spawner.zombiesRemainingToSpawn,
      intermission: g.spawner.isIntermission,
      nearScr: scr,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300)),
      perkCards: [...document.querySelectorAll('#perkOptionsGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)),
      blessing: g.nightBlessing,
      vow: g.vow,
      dockVisible: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').length,
      dockNames: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').map((el) => (el.querySelector('.slot-name')?.textContent ?? '').trim()),
      dockLvs: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').map((el) => (el.querySelector('.slot-lv')?.textContent ?? '').trim()),
      xpFillW: document.querySelector('#frameXpFill')?.style.width ?? '',
      xpText: document.querySelector('#frameXpText')?.textContent ?? '',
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

/** Bam nut thu idx (0-based) trong 1 grid dialog. */
async function clickCard(page, gridSel, idx) {
  return page.evaluate(({ gridSel, idx }) => {
    const btns = [...document.querySelectorAll(`${gridSel} .perk-option-btn`)];
    if (!btns[idx]) return false;
    btns[idx].click();
    return true;
  }, { gridSel, idx });
}

async function godMode(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (!g) return;
    g.player.health = 99999;
    g.player.maxHealth = 99999;
    const w = g.player.activeWeapon;
    if (w && w.reserveAmmo !== Infinity && w.reserveAmmo < 100) w.reserveAmmo = 9999;
  });
}

async function jumpToDusk(page) {
  await page.evaluate(() => { const g = window.game; if (g) g.dayCycle.time01 = 0.51; });
}

/** Bam phim doi sung, cho ket qua dung: neu giua 2 snap owned tang len
 *  (nhat drop sung moi -> game tu doi sang sung moi) thi thu lai toi
 *  da 3 lan — tranh bao sai do drop chen ngang. */
async function pressKeyExpect(page, vp, key, expectId, label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const before = await snap(page);
    await page.keyboard.press(key); await sleep(500);
    const after = await snap(page);
    if (after.activeFrameId === expectId) {
      log(`${vp}: ${label} — ${before.activeFrameId} -> ${after.activeFrameId} (mong doi ${expectId})`);
      return true;
    }
    if (after.owned.length !== before.owned.length) {
      log(`${vp}: ${label} bi drop chen ngang (owned ${before.owned.length}->${after.owned.length}), thu lai`);
      continue;
    }
    break;
  }
  const s = await snap(page);
  fail(`${vp}: ${label} khong doi sang ${expectId}, dang cam ${s.activeFrameId}`);
  return false;
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);

  await page.click('#deployBtn'); await sleep(1500);
  if (!await waitChapterGone(page)) fail(`${vp}: chapter card khong mat sau 20s`);
  await godMode(page);
  let s = await snap(page);
  if (s.noGame) { fail(`${vp}: khong co window.game (DEV)`); return; }
  log(`${vp}: vao run — owned=${JSON.stringify(s.owned)} state=${s.state}`);
  if (s.owned.length !== 1 || s.owned[0].id !== 'LUC') fail(`${vp}: run moi phai chi co LUC, thay ${JSON.stringify(s.owned)}`);

  // --- Nhay toi hoang hon 1, cho chuoi phuoc -> khan -> draft mo.
  await jumpToDusk(page);
  s = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'PHƯỚC ĐÊM', 20000);
  if (!s) { fail(`${vp}: khong thay dialog PHUOC DEM 1`); await page.screenshot({ path: path.join(OUT, `draft-night1-${vp}-NODIALOG.png`) }); return; }
  log(`${vp}: dialog phuoc dem 1 mo`);
  await clickCard(page, '#perkOptionsGrid', 0); await sleep(600);
  s = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'LỜI KHẤN ĐẦU HÔM', 10000);
  if (!s) { fail(`${vp}: khong thay dialog KHAN dem 1`); return; }
  log(`${vp}: dialog khan dem 1 mo (phuoc da ap: ${s.blessing})`);
  if (!s.blessing) fail(`${vp}: chon phuoc dem 1 xong ma nightBlessing van null`);
  // Khan: tranh DOT_DONG (dot dong luc 0.75 giet het quai con lai).
  const vowIdx = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
  await clickCard(page, '#perkOptionsGrid', vowIdx); await sleep(600);
  s = await waitFor(page, (x) => x.framePickOpen, 10000);
  if (!s) { fail(`${vp}: khong thay dialog DRAFT dem 1`); return; }
  await page.screenshot({ path: path.join(OUT, `draft-night1-${vp}.png`) });
  log(`${vp}: DRAFT dem 1 — ${s.framePickCards.length} la`);
  if (s.framePickCards.length !== 3) fail(`${vp}: draft dem 1 phai co 3 la, thay ${s.framePickCards.length}`);
  if (!/A:.*B:.*C:/.test(s.framePickCards[0] || '')) fail(`${vp}: la draft thieu tom tat nhanh A/B/C: "${(s.framePickCards[0] || '').slice(0, 120)}"`);
  if (!s.vow) fail(`${vp}: khan dem 1 xong ma vow van null`);
  if (s.vow === 'DOT_DONG') fail(`${vp}: probe da chon nham vow DOT_DONG`);
  await clickCard(page, '#framePickGrid', 1); await sleep(600);
  s = await snap(page);
  const trackedId = s.owned.find((f) => f.id !== 'LUC')?.id;
  const trackedPos = s.owned.findIndex((f) => f.id === trackedId);
  log(`${vp}: da chon la giua — tracked=${trackedId} (o ${trackedPos + 1}), owned=${JSON.stringify(s.owned)} active=${s.activeFrameId}`);
  if (s.owned.length !== 2) fail(`${vp}: sau draft dem 1 phai co 2 sung, thay ${s.owned.length}`);
  if (s.activeFrameId !== trackedId) fail(`${vp}: sau draft phai doi sang sung moi (${trackedId}), dang cam ${s.activeFrameId}`);
  const statsLv1 = s.statsSig;
  let draftsSeen = 1;
  let levelUpsSeen = 0;
  let blessingsSeen = 1;

  // --- Vong ban chinh: theo tracked toi Lv.3, qua bao nhieu dem tuy y.
  // Xu ly moi dialog mo ra; het song thi nhay toi hoang hon ke.
  let mouseDown = false;
  let emptyTicks = 0;
  const t0 = Date.now();
  const BUDGET_MS = 420000;
  let shotLog = 0;
  const tracked = () => s.owned.find((f) => f.id === trackedId);
  while (Date.now() - t0 < BUDGET_MS) {
    s = await snap(page);
    if (s.noGame) { fail(`${vp}: mat window.game giua vong ban`); break; }
    if (s.state === 'GAME_OVER') { fail(`${vp}: GAME OVER giua vong ban (god-mode khong giu duoc?)`); break; }
    const tr = tracked();
    if (tr && tr.lv >= 3 && tr.picks.length >= 2) break;

    // 1) Dialog chon khung (len cap HOAC draft hoang hon tu nhien).
    if (s.framePickOpen) {
      const isDraft = (s.framePickTitle || '').startsWith('HOÀNG HÔN');
      const shot = isDraft
        ? `draft-night${++draftsSeen}-${vp}.png`
        : `levelup-${vp}${levelUpsSeen > 0 ? `-${levelUpsSeen + 1}` : ''}.png`;
      await page.screenshot({ path: path.join(OUT, shot) });
      if (isDraft) {
        log(`${vp}: DRAFT tu nhien dem ${s.night} — ${s.framePickCards.length} la`);
        if (s.framePickCards.length !== 3) fail(`${vp}: draft tu nhien phai co 3 la, thay ${s.framePickCards.length}`);
        await clickCard(page, '#framePickGrid', 0); await sleep(500);
        s = await snap(page);
        log(`${vp}: sau draft tu nhien — owned=${s.owned.length} sung, active=${s.activeFrameId} (tracked=${trackedId})`);
      } else {
        levelUpsSeen++;
        const before = s.statsSig;
        log(`${vp}: LEVEL-UP #${levelUpsSeen} "${s.framePickTitle}" — la: ${s.framePickCards.map((c) => c.slice(0, 45)).join(' | ')}`);
        if (s.framePickCards.length !== 3) fail(`${vp}: dialog len cap phai co 3 la nhanh, thay ${s.framePickCards.length}`);
        await clickCard(page, '#framePickGrid', 0); await sleep(500);
        const after = await snap(page);
        const afterTr = after.owned.find((f) => f.id === trackedId);
        log(`${vp}: pick xong — tracked picks=${JSON.stringify(afterTr ? afterTr.picks : [])} statsDoi=${before !== after.statsSig}`);
        if (before === after.statsSig && after.activeFrameId === trackedId) fail(`${vp}: pick nhanh #${levelUpsSeen} khong doi stat nao`);
      }
      if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
      continue;
    }
    // 2) Dialog perk: phuoc / khan / perk cuoi song.
    if (s.perkOpen) {
      if (s.perkTitle === 'PHƯỚC ĐÊM') {
        blessingsSeen++;
        log(`${vp}: dialog phuoc dem ${s.night} mo`);
        await clickCard(page, '#perkOptionsGrid', 0); await sleep(500);
      } else if (s.perkTitle === 'LỜI KHẤN ĐẦU HÔM') {
        const vi = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
        log(`${vp}: dialog khan dem ${s.night} mo (phuoc: ${s.blessing}, chon la ${vi})`);
        await clickCard(page, '#perkOptionsGrid', vi); await sleep(500);
      } else {
        await clickCard(page, '#perkOptionsGrid', 0); await sleep(500);
      }
      if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
      continue;
    }
    // 3) Het song, khong con quai de ban -> nhay toi hoang hon ke.
    if (s.zombiesAlive === 0 && s.remaining === 0) {
      if (++emptyTicks >= 20) {
        log(`${vp}: het song dem ${s.night} (tracked Lv.${tr ? tr.lv : '?'} ${tr ? tr.xp : '?'} XP) — nhay toi hoang hon ke`);
        emptyTicks = 0;
        await jumpToDusk(page);
        await sleep(500);
      }
    } else {
      emptyTicks = 0;
    }
    // 4) Cam tracked (neu draft vua doi sang sung khac) roi ban con gan nhat.
    if (s.activeFrameId !== trackedId) {
      await page.keyboard.press(`Digit${trackedPos + 1}`); await sleep(300);
      s = await snap(page);
    }
    await godMode(page);
    if (s.nearScr && s.nearScr.x > 20 && s.nearScr.x < W - 20 && s.nearScr.y > 60 && s.nearScr.y < H - 160) {
      await page.mouse.move(s.nearScr.x, s.nearScr.y);
    } else {
      await page.mouse.move(Math.round(W / 2), Math.round(H / 2));
    }
    if (!mouseDown) { await page.mouse.down(); mouseDown = true; }
    if (++shotLog % 120 === 0) log(`${vp}: dang ban... tracked Lv.${tr ? tr.lv : '?'} ${tr ? tr.xp : '?'} XP (${tr ? tr.kills : '?'} kill), quai ${s.zombiesAlive}, con spawn ${s.remaining}, dem ${s.night}`);
    await sleep(250);
  }
  if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
  s = await snap(page);
  const trF = tracked();
  log(`${vp}: het vong ban — tracked=${trackedId} Lv.${trF ? trF.lv : '?'} ${trF ? trF.xp : '?'} XP (${trF ? trF.kills : '?'} kill) picks=${JSON.stringify(trF ? trF.picks : [])} levelUps=${levelUpsSeen} drafts=${draftsSeen} blessings=${blessingsSeen}`);
  if (!trF || trF.lv < 3) fail(`${vp}: sung tracked chi len Lv.${trF ? trF.lv : '?'} (can Lv.3)`);
  if (levelUpsSeen < 2) fail(`${vp}: chi thay ${levelUpsSeen} dialog len cap (can 2: Lv.2 + Lv.3)`);
  if (!trF || trF.picks.length < 2) fail(`${vp}: sung tracked chi co ${trF ? trF.picks.length : '?'} pick (can 2)`);
  if (statsLv1 === s.statsSig && s.activeFrameId === trackedId) fail(`${vp}: stats sung tracked khong doi gi tu Lv.1 den Lv.3`);
  if (draftsSeen < 2) fail(`${vp}: chi thay ${draftsSeen} draft (can >= 2 dem)`);
  if (blessingsSeen < 1) fail(`${vp}: khong thay phuoc nao duoc ap`);

  // --- Top-up: ban them 3 kill voi tracked (Lv.3, 1 XP/kill) de thanh XP
  // hien ro (>0%) trong anh HUD cuoi.
  let md = false;
  const t1 = Date.now();
  const baseXp = trF ? trF.xp : 0;
  while (Date.now() - t1 < 90000) {
    s = await snap(page);
    const tr2 = tracked();
    if (tr2 && tr2.xp >= baseXp + 3) break;
    if (s.framePickOpen) { await clickCard(page, '#framePickGrid', 0); await sleep(500); if (md) { await page.mouse.up().catch(() => {}); md = false; } continue; }
    if (s.perkOpen) {
      if (s.perkTitle === 'LỜI KHẤN ĐẦU HÔM') { const vi = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c))); await clickCard(page, '#perkOptionsGrid', vi); }
      else await clickCard(page, '#perkOptionsGrid', 0);
      await sleep(500); if (md) { await page.mouse.up().catch(() => {}); md = false; } continue;
    }
    if (s.zombiesAlive === 0 && s.remaining === 0) { await jumpToDusk(page); await sleep(500); continue; }
    if (s.activeFrameId !== trackedId) { await page.keyboard.press(`Digit${trackedPos + 1}`); await sleep(300); s = await snap(page); }
    await godMode(page);
    if (s.nearScr && s.nearScr.x > 20 && s.nearScr.x < W - 20 && s.nearScr.y > 60 && s.nearScr.y < H - 160) {
      await page.mouse.move(s.nearScr.x, s.nearScr.y);
    } else {
      await page.mouse.move(Math.round(W / 2), Math.round(H / 2));
    }
    if (!md) { await page.mouse.down(); md = true; }
    await sleep(250);
  }
  if (md) { await page.mouse.up().catch(() => {}); }
  s = await snap(page);
  const trG = tracked();
  log(`${vp}: sau top-up — tracked Lv.${trG ? trG.lv : '?'} ${trG ? trG.xp : '?'} XP, thanh XP=${s.xpFillW} "${s.xpText}"`);
  await page.screenshot({ path: path.join(OUT, `hud-${vp}.png`) });
  // HUD: dock chi hien sung da co; huy hieu Lv o dock + ten o; thanh XP.
  if (s.dockVisible !== s.owned.length) fail(`${vp}: dock hien ${s.dockVisible} o, phai bang so sung da co ${s.owned.length}`);
  if (!/Lv3/.test(s.dockNames.join(' '))) fail(`${vp}: ten o dock thieu huy hieu Lv3: ${JSON.stringify(s.dockNames)}`);
  if (!/Lv3/.test(s.dockLvs.join(' '))) fail(`${vp}: huy hieu Lv o dock thieu Lv3: ${JSON.stringify(s.dockLvs)}`);
  if (vp === '1280' && (!s.xpFillW || !/%$/.test(s.xpFillW))) fail(`${vp}: thanh XP khung dang cam khong co do rong hop le (frameXpFill=${s.xpFillW})`);
  if (vp === '1280' && !/Lv\.3/.test(s.xpText)) fail(`${vp}: chu XP khong hien Lv.3: "${s.xpText}"`);

  // --- Phim doi sung: 1 -> Luc Cu, roi 2 -> sung tracked (o 2). Ca hai
  // deu la doi that (khac sung dang cam luc bam).
  await pressKeyExpect(page, vp, 'Digit1', 'LUC', 'phim 1');
  await pressKeyExpect(page, vp, 'Digit2', trackedId, 'phim 2');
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
    for (const [vp, W, H] of [['1280', 1280, 800], ['844', 844, 390]]) {
      // Context moi moi viewport: localStorage sach (run moi, khong ke thua save).
      const ctx = await browser.newContext({ viewport: { width: W, height: H } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`[${vp}] PAGEERROR:`, String(e).slice(0, 200)));
      try {
        await runViewport(page, vp, W, H);
      } catch (e) {
        fail(`${vp}: loi chay probe — ${String(e).slice(0, 300)}`);
        try { await page.screenshot({ path: path.join(OUT, `error-${vp}.png`) }); } catch { /* bo qua */ }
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
    console.error(`weapon_c_p2_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('weapon_c_p2_live: OK (draft >=2 dem + len cap Lv.2-3 bang kill that + HUD moi, 2 co man hinh)');
})();
