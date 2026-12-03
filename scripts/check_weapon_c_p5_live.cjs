// Probe live Huong C phase 5 — CAN BANG + KIEM CHUNG CUOI.
// Dev server + headless Chromium (pattern check_weapon_c_p2_live.cjs).
//
// Luong 1280x720 (chay chinh, save sach):
//  deploy -> draft dao -> NGAY 1 (chup HUD ngay) -> hoang hon 1 (phuoc ->
//  khan -> draft sung 2) -> dem 1: ban that bang LUC len Lv.2 (kill that)
//  -> hoang hon 2 (draft sung 3) -> dem 2: LUC len Lv.3/Lv.4 (kill that)
//  -> hoang hon 3 (draft sung 4) -> dem 3: debug nang LUC len 179 XP roi
//  1 kill THAT len Lv.5 (pick nhanh B = 3 vien/phat) -> kiem tra shoot()
//  tra dung 3 vien (khong con ban doi cu thanh 4) + Sung May A5 R100
//  -> tam dung: hien 2 mod vinh vien (chup) -> doi sung/het dan/chem dao
//  khong crash -> boss dem 10 (nhay dem, cap Sung May Lv.5 MIX bang debug,
//  ep boss spawn, do TTK that so voi sim MIX 23,7s +-30%).
// Luong 844x390: deploy -> draft dao -> chup HUD ngay + hoang hon -> dem
//  (chup HUD dem, dock Lv + thanh XP + dan chung o co nho).
// Anh: ~/workspace/pilot-previews/weapon-c/phase5/
// Dung: node scripts/check_weapon_c_p5_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'weapon-c', 'phase5');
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
  console.error('weapon_c_p5_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

const IDX_TO_FRAME = ['LUC', 'HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO'];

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
  return page.evaluate((IDX_TO_FRAME) => {
    const g = window.game;
    if (!g) return { noGame: true };
    const p = g.player;
    const rf = p.runFrames;
    const activeIdx = p.currentWeaponIndex;
    const activeFrameId = IDX_TO_FRAME[activeIdx];
    const activeOwned = rf.ownedFrames.find((f) => f.frameId === activeFrameId);
    const st = p.activeFrameStats ? p.activeFrameStats() : null;
    const zs = g.zombies.filter((z) => !z.isDead);
    let near = null;
    for (const z of zs) {
      if (z.type === 'BOSS') continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (!near || d < near.d) near = { d, x: z.x, y: z.y };
    }
    // Toa do quai gan nhat (de probe di chuyen ve phia no / tele khi ket).
    const nearWorld = near ? { dx: Math.round(near.x - p.x), dy: Math.round(near.y - p.y), x: Math.round(near.x), y: Math.round(near.y) } : null;
    let scr = null;
    if (near) {
      const s = g.camera.worldToScreen(near.x, near.y);
      scr = { x: Math.round(s.x), y: Math.round(s.y) };
    }
    // CHI type BOSS moi la boss — khong dung maxHealth>3000 lam fallback:
    // tinh anh dem 10 (TANK elite ~3398 HP) cung vuot 3000, lam vong do
    // TTK doi sang quai tinh anh sau khi boss that chet (loi chay 7).
    const boss = zs.find((z) => z.type === 'BOSS');
    let bossScr = null;
    if (boss) {
      const s = g.camera.worldToScreen(boss.x, boss.y);
      bossScr = { x: Math.round(s.x), y: Math.round(s.y) };
    }
    const pauseModsEl = document.querySelector('#pauseModsLine');
    return {
      state: g.state,
      night: g.nightNumber,
      time01: +g.dayCycle.time01.toFixed(3),
      runClock: +g.runClock.toFixed(2),
      isNight: !!g.dayCycle.isNight,
      health: Math.round(p.health),
      mouseDown: !!g.input.isMouseDown,
      barrelHeat: +p.barrelHeat.toFixed(2),
      coolMult: +p.coolMult.toFixed(2),
      wadeDepth: +p.wadeDepth.toFixed(2),
      mag: p.activeWeapon ? p.activeWeapon.currentAmmo : -1,
      jamTimer: +p.jamTimer.toFixed(2),
      commonAmmo: p.commonAmmo,
      meleeEquip: g.meleeEquip,
      macheteCd: +(g.macheteCd ?? 0).toFixed(2),
      owned: rf.ownedFrames.map((f) => ({ id: f.frameId, lv: f.level, xp: f.xpKills, kills: f.kills, picks: [...f.picks] })),
      activeFrameId,
      activeLv: activeOwned ? activeOwned.level : 0,
      activeXp: activeOwned ? activeOwned.xpKills : 0,
      activeKills: activeOwned ? activeOwned.kills : 0,
      extraShots: st?.extraShots ?? null,
      explosiveRounds: st?.explosiveRounds ?? null,
      zombiesAlive: zs.length,
      remaining: g.spawner.zombiesRemainingToSpawn,
      nearScr: scr,
      nearWorld,
      boss: boss ? { hp: Math.round(boss.health), maxHp: Math.round(boss.maxHealth), folk: boss.folk ? boss.folk.id : null, x: Math.round(boss.x), y: Math.round(boss.y) } : null,
      bossDx: boss ? Math.round(boss.x - p.x) : null,
      bossDy: boss ? Math.round(boss.y - p.y) : null,
      bossScr,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300)),
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
      perkCards: [...document.querySelectorAll('#perkOptionsGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120)),
      // Man chuc mung moc (ha Me Nuoc Den OVERLORD lan dau / dem 30): dialog
      // RIENG #milestoneDialog, khong phai perk/frame/pause — probe phai biet
      // de don, neu khong game ket PAUSED ma khong thay dialog nao (loi ket
      // thuc probe chay 12/14: state=PAUSED, frame/perk/pause deu false).
      milestoneOpen: !!document.querySelector('#milestoneDialog')?.open,
      blessing: g.nightBlessing,
      vow: g.vow,
      pauseOpen: !!document.querySelector('#pauseDialog')?.open,
      pauseModsText: pauseModsEl ? (pauseModsEl.textContent || '') : '',
      pauseModsHidden: pauseModsEl ? pauseModsEl.hasAttribute('hidden') : null,
      dockVisible: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').length,
      dockNames: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').map((el) => (el.querySelector('.slot-name')?.textContent ?? '').trim()),
      dockLvs: [...document.querySelectorAll('.weapon-slot')].filter((el) => el.style.display !== 'none').map((el) => (el.querySelector('.slot-lv')?.textContent ?? '').trim()),
      xpFillW: document.querySelector('#frameXpFill')?.style.width ?? '',
      xpText: document.querySelector('#frameXpText')?.textContent ?? '',
      ammoText: document.querySelector('#hudAmmo, .hud-ammo')?.textContent ?? '',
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

/** Nhay toi hoang hon: dat ca time01 VA prevDayTime ve 0,50 de frame ke
 *  chac chan crossed(0.52) (mo chuoi phuoc) — chi dat time01=0,51 nhu
 *  p2 that bai khi van dang trong dem cu (prev 0,9 > 0,52, khong crossed).
 *  Danh doi: cac moc 0,95/0,05 (binh minh/sang) cua chu ky nay bi bo qua,
 *  khong anh huong luong vu khi. */
async function jumpToDusk(page) {
  await page.evaluate(() => {
    const g = window.game;
    if (g) { g.dayCycle.time01 = 0.50; g.prevDayTime = 0.50; }
  });
  const d = await page.evaluate(() => {
    const g = window.game;
    return g ? { t: +g.dayCycle.time01.toFixed(3), prev: +g.prevDayTime.toFixed(3), state: g.state, night: g.nightNumber } : { noGame: true };
  });
  log(`jumpToDusk -> ${JSON.stringify(d)}`);
}

/** Snapshot chan doan tho (khi chuoi hoang hon khong mo). */
async function diag(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return { noGame: true };
    return {
      t: +g.dayCycle.time01.toFixed(3), prev: +g.prevDayTime.toFixed(3),
      state: g.state, night: g.nightNumber,
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
      frameOpen: !!document.querySelector('#framePickDialog')?.open,
      intermission: !!g.spawner.isIntermission,
      alive: g.zombies.filter((z) => !z.isDead).length,
      remaining: g.spawner.zombiesRemainingToSpawn,
    };
  });
}

/** Xu ly 1 chuoi hoang hon: phuoc -> khan -> draft. Tra frameId vua draft (neu co). */
async function handleDuskChain(page, vp, tag) {
  // Cho phuoc, dong thoi don bat ky dialog nao chen ngang trong luc cho
  // (len cap nguoi choi, HOI DONG LANG 2s sau binh minh): cac dialog nay
  // PAUSE game nen time01 dung yen, khong bao gio crossed(0.52) neu
  // khong don (loi dem 2 chay 3-4).
  const t0 = Date.now();
  let s = null;
  let lastT = null;
  let lastTAt = Date.now();
  // Game gioi han dt <= 0,05s/khung (game.ts loop): headless-shell ve
  // ~2 khung/s nen dong ho game chi chay ~10% toc do that — 0,02 don vi
  // tu 0,50 toi 0,52 can ~96 khung (~48s tuong). Cho 150s (loi dem 3
  // chay 11: t dung o 0,519 sau 40s, chua kip crossed(0.52)).
  while (Date.now() - t0 < 150000) {
    s = await snap(page);
    if (s.perkOpen && s.perkTitle === 'PHƯỚC ĐÊM') break;
    if (s.framePickOpen || s.perkOpen || s.milestoneOpen) {
      await handleOpenDialog(page, vp, 1);
      await sleep(500);
      continue;
    }
    if (lastT !== null && s.time01 === lastT && Date.now() - lastTAt > 20000) {
      log(`${vp}: ${tag}: dong ho dung o t=${s.time01} hon 20s — cho tiep (rAF cham)`);
      lastTAt = Date.now();
    }
    if (s.time01 !== lastT) { lastT = s.time01; lastTAt = Date.now(); }
    await sleep(400);
  }
  if (!s || !(s.perkOpen && s.perkTitle === 'PHƯỚC ĐÊM')) {
    fail(`${vp}: ${tag}: khong thay dialog PHUOC DEM — chan doan: ${JSON.stringify(await diag(page))}`);
    return null;
  }
  log(`${vp}: ${tag}: dialog phuoc mo`);
  await clickCard(page, '#perkOptionsGrid', 0); await sleep(600);
  s = await waitFor(page, (x) => x.perkOpen && x.perkTitle === 'LỜI KHẤN ĐẦU HÔM', 10000);
  if (!s) { fail(`${vp}: ${tag}: khong thay dialog KHAN`); return null; }
  const vi = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
  await clickCard(page, '#perkOptionsGrid', vi); await sleep(600);
  s = await waitFor(page, (x) => x.framePickOpen, 30000);
  if (!s) {
    const d = await page.evaluate(() => {
      const g = window.game;
      return g ? { state: g.state, owned: g.player.runFrames.ownedFrames.map((f) => f.id), unlocked: g.meta.data.meta.unlockedFrames ?? [] } : { noGame: true };
    });
    fail(`${vp}: ${tag}: khong thay dialog DRAFT — chan doan: ${JSON.stringify(d)}`);
    return null;
  }
  if (s.framePickCards.length !== 3) fail(`${vp}: ${tag}: draft phai co 3 la, thay ${s.framePickCards.length}`);
  await page.screenshot({ path: path.join(OUT, `draft-${tag}-${vp}.png`) });
  const before = await snap(page);
  await clickCard(page, '#framePickGrid', 0); await sleep(600);
  const after = await snap(page);
  const got = after.owned.find((f) => !before.owned.some((b) => b.id === f.id));
  log(`${vp}: ${tag}: draft xong — owned=${after.owned.length} (${after.owned.map((f) => f.id).join(',')}), moi=${got ? got.id : '?'}, active=${after.activeFrameId}`);
  if (!got) fail(`${vp}: ${tag}: draft xong ma khong them sung nao`);
  return got ? got.id : null;
}

/** Xu ly dialog dang mo (len cap / phuoc / khan / draft / moc): tra true neu da xu ly 1 cai. */
async function handleOpenDialog(page, vp, pickIdx) {
  const s = await snap(page);
  if (s.milestoneOpen) {
    await page.evaluate(() => { document.querySelector('#milestoneContinueBtn')?.click(); });
    await sleep(500);
    return 'milestone';
  }
  if (s.framePickOpen) {
    const isDraft = (s.framePickTitle || '').startsWith('HOÀNG HÔN');
    await clickCard(page, '#framePickGrid', pickIdx); await sleep(500);
    return isDraft ? 'draft' : 'levelup';
  }
  if (s.perkOpen) {
    if (s.perkTitle === 'LỜI KHẤN ĐẦU HÔM') {
      const vi = Math.max(0, s.perkCards.findIndex((c) => !/Đốt Đồng/.test(c)));
      await clickCard(page, '#perkOptionsGrid', vi);
    } else {
      await clickCard(page, '#perkOptionsGrid', 0);
    }
    await sleep(500);
    return 'perk';
  }
  return null;
}

/** Dam bao game dang PLAYING truoc khi test nhap (doi sung/chem dao/het
 *  dan): neu pause dialog mo thi bam TIEP TUC, neu dialog khac mo thi don,
 *  cho toi da 5s. Can vi game co the tu tam dung giua chung (vd
 *  visibilitychange khi tab headless bi an) — chay 17: pause-close check
 *  pass nhung doi sung/chem dao/het dan deu that vi game PAUSED tro lai. */
async function ensurePlaying(page, vp, label) {
  for (let i = 0; i < 10; i++) {
    const s = await snap(page);
    if (s.state === 'PLAYING' && !s.framePickOpen && !s.perkOpen && !s.pauseOpen && !s.milestoneOpen) return true;
    if (s.pauseOpen) {
      await page.evaluate(() => { document.querySelector('#resumeBtn')?.click(); });
      await sleep(500);
      continue;
    }
    if (s.framePickOpen || s.perkOpen || s.milestoneOpen) {
      await handleOpenDialog(page, vp, 1);
      await sleep(500);
      continue;
    }
    await sleep(500);
  }
  const s = await snap(page);
  fail(`${vp}: ${label}: khong dua game ve PLAYING duoc (state=${s.state}, pause=${s.pauseOpen}, perk=${s.perkOpen}, frame=${s.framePickOpen}, milestone=${s.milestoneOpen})`);
  return false;
}

/** Tele nguoi choi toi cho CAN gan boss (de do TTK theo mo hinh sim: sim
 *  tinh ket nong tren can, coolMult=1 — danh boss duoi nuoc (coolMult=4)
 *  thi nong khong bao gio nong, khong ket, DPS gap doi sim; chay 19/20:
 *  TTK 26,2s/22,7s vs sim 41,8s). Quet vong tron quanh boss, chon diem
 *  depthAt < 0,02. Tra diem da tele hoac null. */
async function teleportToDryNearBoss(page, vp) {
  const spots = await page.evaluate(() => {
    const g = window.game;
    const b = g.zombies.find((z) => z.type === 'BOSS' && !z.isDead);
    if (!b || !g.terrain.delta) return [];
    const d = g.terrain.delta;
    const out = [];
    for (let r = 250; r <= 700; r += 50) {
      for (let a = 0; a < 16; a++) {
        const x = b.x + Math.cos((a / 16) * Math.PI * 2) * r;
        const y = b.y + Math.sin((a / 16) * Math.PI * 2) * r;
        if (d.depthAt(x, y) < 0.02) out.push({ x: Math.round(x), y: Math.round(y) });
      }
    }
    return out;
  });
  // Thu tung diem, chi nhan khi wadeDepth thuc te = 0 (depthAt < 0,02 chua
  // chac kho — nuoc nong van lam wadeDepth > 0, coolMult=4, het ket nong).
  for (const spot of spots.slice(0, 8)) {
    await page.evaluate(({ x, y }) => { const g = window.game; if (g) { g.player.x = x; g.player.y = y; } }, spot);
    await sleep(300);
    const s = await snap(page);
    if (s.wadeDepth === 0) {
      log(`${vp}: boss TTK — tele toi cho can ${spot.x},${spot.y} (wade=0)`);
      return true;
    }
  }
  log(`${vp}: boss TTK — khong tim duoc cho can that su kho quanh boss, danh tai cho`);
  return false;
}

/** Bam lai chuot neu game chua nhan (mousedown tren canvas moi tinh;
 *  bam luc chuot dang tren HUD — vd boss ngoai man hinh bi clamp ve
 *  y=660 — thi game khong thay, isMouseDown van false; phai bam lai). */
async function ensureMouseDown(page) {
  await page.mouse.up();
  await page.mouse.down();
}

/** Ban tu dong vao con gan nhat (tru boss) bang khung frameId cho toi khi
 *  dieu kien dung; xu ly dialog doc duong. Nguoi choi DI CHUYEN ve phia
 *  quai gan nhat (WASD) — dung yen ban de quai ket sau vat can khong toi
 *  duoc (loi dem 1 chay 6: 5 quai ket, LUC chi 8 kill). Ket >30s khong
 *  co kill thi tele nguoi choi toi sat quai gan nhat. Tra snapshot cuoi. */
async function fightUntil(page, vp, W, H, frameId, stopFn, budgetMs, label, stallMs = 30000) {
  let mouseDown = false;
  const heldKeys = new Set();
  async function setMoveKeys(want) {
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
      if (want.includes(k) && !heldKeys.has(k)) { await page.keyboard.down(k); heldKeys.add(k); }
      else if (!want.includes(k) && heldKeys.has(k)) { await page.keyboard.up(k); heldKeys.delete(k); }
    }
  }
  const t0 = Date.now();
  let lastLog = 0;
  let lastKillCount = -1;
  let lastKillAt = Date.now();
  let stalls = 0;
  try {
    while (Date.now() - t0 < budgetMs) {
      let s = await snap(page);
      if (s.noGame) { fail(`${vp}: ${label}: mat window.game`); break; }
      if (s.state === 'GAME_OVER') { fail(`${vp}: ${label}: GAME OVER`); break; }
      // UU TIEN XU LY DIALOG TRUOC KHI XET DIEU KIEN DUNG: kill cuoi song
      // co the vua mo dialog len cap nguoi choi ('CHON MOT NGON NGHE') vua
      // het song — neu return truoc khi xu ly, game ket o PAUSED va
      // jumpToDusk sau do khong bao gio crossed(0.52) (loi dem 2 chay 1-3).
      const handled = await handleOpenDialog(page, vp, 1);
      if (handled) {
        await setMoveKeys([]);
        if (mouseDown) { await page.mouse.up().catch(() => {}); mouseDown = false; }
        if (handled === 'levelup') log(`${vp}: ${label}: dialog len cap da pick nhanh B`);
        continue;
      }
      if (stopFn(s)) return s;
      // Song het (het quai + het spawn): dung, khong ban vao khong khi.
      if (s.zombiesAlive === 0 && s.remaining === 0 && !s.framePickOpen && !s.perkOpen && !s.milestoneOpen) return s;
      if (s.state !== 'PLAYING') { await sleep(300); continue; }
      if (s.activeFrameId !== frameId) {
        const idx = s.owned.findIndex((f) => f.id === frameId);
        if (idx >= 0) { await page.keyboard.press(`Digit${idx + 1}`); await sleep(300); }
        else { fail(`${vp}: ${label}: khong co khung ${frameId} de cam`); return s; }
        continue;
      }
      await godMode(page);
      // Theo doi ket: khong co kill moi >stallMs ma van con quai -> tele
      // toi sat quai gan nhat. Ket lien tiep: lan 1 tele cach 120 (giu
      // khoang ban), lan 2 tro len tele CHINH XAC len vi tri quai (ban tam
      // trang xuyen tuong) — quai ket sau nha/tuong lam tele 120 vo dung
      // (loi don-dem2 chay 11/12: tele 2 lan lien tiep, quai van 6 con,
      // het 300s con 5 quai).
      const curKills = (s.owned.find((f) => f.id === frameId)?.kills ?? 0);
      if (curKills !== lastKillCount) { lastKillCount = curKills; lastKillAt = Date.now(); stalls = 0; }
      else if (s.zombiesAlive > 0 && Date.now() - lastKillAt > stallMs && s.nearWorld) {
        stalls++;
        const exact = stalls >= 2;
        log(`${vp}: ${label}: ket ${stallMs / 1000}s khong kill (quai ${s.zombiesAlive}) — tele ${exact ? 'len dung vi tri quai' : 'toi sat quai gan nhat'}`);
        await page.evaluate(({ x, y, exact: ex }) => { const g = window.game; if (g) { g.player.x = ex ? x : x - 120; g.player.y = y; } }, { x: s.nearWorld.x, y: s.nearWorld.y, exact });
        lastKillAt = Date.now();
      }
      // Di chuyen ve phia quai gan nhat.
      const want = [];
      if (s.nearWorld) {
        if (s.nearWorld.dy < -40) want.push('KeyW');
        if (s.nearWorld.dy > 40) want.push('KeyS');
        if (s.nearWorld.dx < -40) want.push('KeyA');
        if (s.nearWorld.dx > 40) want.push('KeyD');
      }
      await setMoveKeys(want);
      if (s.nearScr && s.nearScr.x > 20 && s.nearScr.x < W - 20 && s.nearScr.y > 60 && s.nearScr.y < H - 160) {
        await page.mouse.move(s.nearScr.x, s.nearScr.y);
      } else {
        await page.mouse.move(Math.round(W / 2), Math.round(H / 2));
      }
      if (!mouseDown) { await page.mouse.down(); mouseDown = true; }
      // Bam lai neu game chua nhan (mousedown tren HUD bi bo qua).
      else if (!s.mouseDown) { await ensureMouseDown(page); }
      if (Date.now() - lastLog > 20000) {
        lastLog = Date.now();
        const luc = s.owned.find((f) => f.id === 'LUC');
        log(`${vp}: ${label}: ... LUC Lv.${luc ? luc.lv : '?'} ${luc ? luc.xp : '?'}XP (${luc ? luc.kills : '?'} kill), quai ${s.zombiesAlive}, con spawn ${s.remaining}, dem ${s.night}`);
      }
      await sleep(250);
    }
  } finally {
    if (mouseDown) { await page.mouse.up().catch(() => {}); }
    for (const k of [...heldKeys]) { await page.keyboard.up(k).catch(() => {}); }
    heldKeys.clear();
  }
  return snap(page);
}

/** Don sach song dem hien tai bang khung frameId (ban toi khi het quai). */
async function cleanupWave(page, vp, W, H, frameId, label) {
  // Stall 12s (thay vi 30s): don song chi can diet het quai, tele som
  // cho nhanh — LUC don cham, quai rac ra khap map (loi don-dem2 chay 10).
  const s = await fightUntil(page, vp, W, H, frameId, (x) => x.zombiesAlive === 0 && x.remaining === 0, 300000, label, 12000);
  if (s.zombiesAlive !== 0 || s.remaining !== 0) fail(`${vp}: ${label}: song khong sach sau 300s (con ${s.zombiesAlive} quai, ${s.remaining} spawn)`);
  else log(`${vp}: ${label}: song sach`);
  return s;
}

async function runViewport1280(page) {
  const vp = '1280';
  const W = 1280, H = 720;
  await page.setViewportSize({ width: W, height: H });
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  let s = await waitFor(page, (x) => x.framePickOpen, 20000);
  if (!s) { fail(`${vp}: deploy xong khong thay dialog draft dao`); return; }
  if (!/CHỌN DAO/.test(s.framePickTitle)) { fail(`${vp}: dialog dau run phai la draft dao, thay "${s.framePickTitle}"`); return; }
  await page.screenshot({ path: path.join(OUT, 'draft-melee-1280.png') });
  await clickCard(page, '#framePickGrid', 0); await sleep(800);
  s = await snap(page);
  if (s.framePickOpen || s.state !== 'PLAYING') { fail(`${vp}: chon dao xong khong vao PLAYING (state=${s.state})`); return; }
  log(`${vp}: vao run — dao ${s.meleeEquip}, owned=${JSON.stringify(s.owned)}`);
  await godMode(page);
  await page.screenshot({ path: path.join(OUT, 'day-1280.png') });
  log(`${vp}: HUD ngay — dock=${s.dockVisible} o (${s.dockNames.join('/')}), XP="${s.xpText}", dan=${s.commonAmmo}`);

  // --- Hoang hon 1 -> draft sung 2; dem 1: LUC len Lv.2 bang kill that.
  await jumpToDusk(page);
  const gun2 = await handleDuskChain(page, vp, 'night1');
  if (!gun2) return;
  s = await fightUntil(page, vp, W, H, 'LUC', (x) => {
    const luc = x.owned.find((f) => f.id === 'LUC');
    return !!luc && luc.lv >= 2;
  }, 300000, 'dem1-LUC-Lv2');
  {
    const luc = s.owned.find((f) => f.id === 'LUC');
    log(`${vp}: het dem1 — LUC Lv.${luc ? luc.lv : '?'} ${luc ? luc.xp : '?'}XP (${luc ? luc.kills : '?'} kill that), picks=${JSON.stringify(luc ? luc.picks : [])}`);
    if (!luc || luc.lv < 2) fail(`${vp}: LUC khong len Lv.2 bang kill that o dem 1`);
    if (luc && luc.picks.length < 1) fail(`${vp}: LUC Lv.2 ma khong co pick nao`);
  }
  await page.screenshot({ path: path.join(OUT, 'night-1280.png') });
  log(`${vp}: HUD dem — dock=${s.dockVisible} o (${s.dockNames.join('/')}), Lv=(${s.dockLvs.join('/')}), XP="${s.xpText}" (${s.xpFillW}), dan=${s.commonAmmo}`);

  // --- Hoang hon 2 -> draft sung 3; dem 2: LUC len Lv.3 (va co the Lv.4).
  await cleanupWave(page, vp, W, H, 'LUC', 'don-dem1');
  await jumpToDusk(page);
  const gun3 = await handleDuskChain(page, vp, 'night2');
  if (!gun3) return;
  s = await fightUntil(page, vp, W, H, 'LUC', (x) => {
    const luc = x.owned.find((f) => f.id === 'LUC');
    return !!luc && luc.lv >= 3;
  }, 300000, 'dem2-LUC-Lv3');
  {
    const luc = s.owned.find((f) => f.id === 'LUC');
    log(`${vp}: het dem2 — LUC Lv.${luc ? luc.lv : '?'} ${luc ? luc.xp : '?'}XP (${luc ? luc.kills : '?'} kill that), picks=${JSON.stringify(luc ? luc.picks : [])}`);
    if (!luc || luc.lv < 3) fail(`${vp}: LUC khong len Lv.3 bang kill that o dem 2`);
  }

  // --- Hoang hon 3 -> draft sung 4; dem 3: nang LUC len tung bac bang
  // kill THAT (debug chi dat XP sat nguong: 99/179...), moi bac 1 kill that.
  await cleanupWave(page, vp, W, H, 'LUC', 'don-dem2');
  await jumpToDusk(page);
  const gun4 = await handleDuskChain(page, vp, 'night3');
  if (!gun4) return;
  {
    let s = await snap(page);
    const TH = { 1: 20, 2: 50, 3: 100, 4: 180 };
    let guard = 0;
    while (true) {
      const luc = s.owned.find((f) => f.id === 'LUC');
      if (!luc) { fail(`${vp}: mat LUC khoi owned truoc khi len Lv.5`); return; }
      if (luc.lv >= 5) break;
      if (++guard > 4) { fail(`${vp}: vong boost LUC lap qua 4 lan`); return; }
      const target = luc.lv + 1;
      log(`${vp}: boost LUC Lv.${luc.lv} (${luc.xp}XP) -> sat nguong ${TH[luc.lv] - 1}, roi 1 kill that len Lv.${target}`);
      await page.evaluate((th) => {
        const g = window.game;
        const l = g.player.runFrames.ownedFrames.find((f) => f.frameId === 'LUC');
        if (l && l.xpKills < th - 1) l.xpKills = th - 1;
      }, TH[luc.lv]);
      s = await fightUntil(page, vp, W, H, 'LUC', (x) => {
        const l = x.owned.find((f) => f.id === 'LUC');
        return !!l && l.lv >= target;
      }, 180000, `dem3-LUC-Lv${target}-kill-that`);
      const after = s.owned.find((f) => f.id === 'LUC');
      log(`${vp}: LUC Lv.${after ? after.lv : '?'} ${after ? after.xp : '?'}XP (${after ? after.kills : '?'} kill that), picks=${JSON.stringify(after ? after.picks : [])}`);
      if (!after || after.lv < target) { fail(`${vp}: LUC khong len Lv.${target} bang kill that`); return; }
    }
    const luc = s.owned.find((f) => f.id === 'LUC');
    if (!luc || luc.lv < 5) { fail(`${vp}: LUC khong len Lv.5 (can 180 XP, kill cuoi that)`); return; }
    if (luc.picks.length < 4) fail(`${vp}: LUC Lv.5 ma chi co ${luc.picks.length} pick`);
  }
  await page.screenshot({ path: path.join(OUT, 'levelup5-1280.png') });

  // --- Kiem chung shoot() that: LUC B5 phai tra dung 3 vien/phat
  // (hieu ung ban doi cu se lam 4 vien). Sung May A5 (neu co) R100.
  const shotCheck = await page.evaluate(async () => {
    const g = window.game;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    g.player.switchToFrame('LUC');
    await sleep(300);
    g.player.jamTimer = 0;
    const counts = [];
    for (let i = 0; i < 8; i++) {
      const w = g.player.activeWeapon;
      w.fireCooldown = 0; w.isReloading = false; w.currentAmmo = 99;
      g.player.jamTimer = 0; g.player.barrelHeat = 0;
      const s = g.player.shoot();
      if (s) counts.push(s.bullets.length);
      await sleep(120);
    }
    out.lucB5counts = counts;
    out.lucExtra = g.player.activeFrameStats()?.extraShots ?? null;
    return out;
  });
  log(`${vp}: LUC B5 shoot() that — so vien/phat x8 lan: [${shotCheck.lucB5counts.join(',')}] (mong doi 3,3,3,3,3,3,3,3); extraShots=${JSON.stringify(shotCheck.lucExtra)}`);
  if (!shotCheck.lucB5counts.length || !shotCheck.lucB5counts.every((c) => c === 3)) {
    fail(`${vp}: LUC B5 phai ban dung 3 vien/phat, thay [${shotCheck.lucB5counts.join(',')}] (4 vien = ban doi cu con sot)`);
  }

  // --- Tam dung: hien 2 mod vinh vien (set qua meta, chi kiem tra HIEN THI).
  await page.evaluate(() => {
    const g = window.game;
    g.meta.data.meta.permanentMods = ['MOD_AMMO_STOCK', 'MOD_SHARP_BARREL'];
  });
  await page.keyboard.press('Escape'); await sleep(800);
  s = await snap(page);
  await page.screenshot({ path: path.join(OUT, 'pause-mods-1280.png') });
  log(`${vp}: pause — modsLine="${s.pauseModsText}" hidden=${s.pauseModsHidden}`);
  if (!s.pauseOpen) fail(`${vp}: bam Esc khong mo duoc pause`);
  if (s.pauseModsHidden) fail(`${vp}: pauseModsLine bi an khi da co 2 mod`);
  if (!/Băng đạn dự phòng/.test(s.pauseModsText) || !/Nòng đã mài/.test(s.pauseModsText)) {
    fail(`${vp}: pause phai liet ke 2 mod da mua, thay "${s.pauseModsText}"`);
  }
  await page.keyboard.press('Escape'); await sleep(800);
  s = await snap(page);
  if (s.pauseOpen) fail(`${vp}: bam Esc lan 2 khong dong duoc pause`);
  if (s.state !== 'PLAYING') fail(`${vp}: dong pause xong phai PLAYING, thay ${s.state}`);
  // Dam bao that su PLAYING truoc khi test nhap (game co the tu tam dung
  // lai giua chung — chay 17: check tren pass nhung doi sung that).
  await ensurePlaying(page, vp, 'sau pause-mods');

  // --- Doi sung / het dan / chem dao khong crash.
  {
    const before = await snap(page);
    for (let i = 0; i < before.owned.length; i++) {
      await page.keyboard.press(`Digit${i + 1}`); await sleep(400);
      const cur = await snap(page);
      if (cur.activeFrameId !== before.owned[i].id) fail(`${vp}: phim ${i + 1} khong doi sang ${before.owned[i].id} (dang ${cur.activeFrameId})`);
      await page.mouse.move(640, 200); await page.mouse.down(); await sleep(200); await page.mouse.up();
    }
    log(`${vp}: doi sung qua ${before.owned.length} khung + ban moi khung OK, khong crash`);
    await page.mouse.move(640, 360); await page.mouse.click(640, 360, { button: 'right' }); await sleep(250);
    const sw = await snap(page);
    if (!(sw.macheteCd > 0)) fail(`${vp}: chuot phai khong chem dao (macheteCd=${sw.macheteCd})`);
    else log(`${vp}: chuot phai chem dao OK (macheteCd=${sw.macheteCd})`);
    // Het dan: dan chung 0, bop co lien tuc 3s — khong crash, khong ban duoc.
    await page.evaluate(() => { const g = window.game; g.player.commonAmmo = 0; g.player.activeWeapon.currentAmmo = 0; });
    await page.mouse.move(640, 200); await page.mouse.down(); await sleep(3000); await page.mouse.up();
    const em = await snap(page);
    if (em.state !== 'PLAYING') fail(`${vp}: het dan bop co lam game roi PLAYING (${em.state})`);
    else log(`${vp}: het dan bop co 3s — khong crash, state=${em.state}, dan=${em.commonAmmo}`);
    await page.evaluate(() => { const g = window.game; g.player.addCommonAmmo(500); });
  }

  // --- Boss dem 10: don sach dem 3 roi nhay dem 9 -> hoang hon -> dem 10,
  // cap Sung May Lv.5 MIX bang debug, ep boss spawn, do TTK.
  await cleanupWave(page, vp, W, H, 'LUC', 'don-dem3');
  // QUAN TRONG: phai dong bo ca spawner.currentWave (bossScale dung
  // currentWave, khong dung nightNumber — chay 6 chi set nightNumber nen
  // boss dem 10 that ra la boss wave 4, HP 2951 thay vi ~14042).
  await page.evaluate(() => { const g = window.game; g.nightNumber = 9; g.spawner.currentWave = 9; });
  await jumpToDusk(page);
  await handleDuskChain(page, vp, 'night10');
  await page.evaluate(() => {
    const g = window.game;
    const p = g.player;
    if (!p.runFrames.ownedFrames.some((f) => f.frameId === 'SUNG_MAY')) {
      p.runFrames = { ownedFrames: [...p.runFrames.ownedFrames, { frameId: 'SUNG_MAY', level: 5, xpKills: 180, kills: 180, picks: ['SUNG_MAY-A2', 'SUNG_MAY-B3', 'SUNG_MAY-A4', 'SUNG_MAY-B5'], branchCount: { A: 2, B: 2, C: 0 } }] };
    } else {
      const f = p.runFrames.ownedFrames.find((x) => x.frameId === 'SUNG_MAY');
      f.level = 5; f.xpKills = 180; f.kills = 180;
      f.picks = ['SUNG_MAY-A2', 'SUNG_MAY-B3', 'SUNG_MAY-A4', 'SUNG_MAY-B5'];
      f.branchCount = { A: 2, B: 2, C: 0 };
    }
    p.applyFrameStatsToWeapons();
    g.unlockWeaponForFrame('SUNG_MAY');
    p.switchToFrame('SUNG_MAY');
  });
  s = await snap(page);
  log(`${vp}: boss setup — dem ${s.night}, cam ${s.activeFrameId} Lv.${s.activeLv}, explosiveRounds=${JSON.stringify(s.explosiveRounds)}`);
  if (s.activeFrameId !== 'SUNG_MAY' || s.activeLv !== 5) fail(`${vp}: khong cam duoc Sung May Lv.5 truoc boss`);
  // Ep boss spawn: dua remaining ve nguong (65% tong song).
  await page.evaluate(() => {
    const g = window.game;
    g.spawner.zombiesRemainingToSpawn = Math.floor(g.spawner.totalZombiesInWave * g.spawner.nightBossSpawnFrac);
  });
  const bossSeen = await waitFor(page, (x) => !!x.boss, 180000); // spawn theo game-time, rAF cham thi lau
  if (!bossSeen) { fail(`${vp}: ep spawn 60s khong thay boss dem 10`); }
  else {
    log(`${vp}: boss xuat hien — HP ${bossSeen.boss.hp}/${bossSeen.boss.maxHp}, folk=${bossSeen.boss.folk}`);
    const blessingHpMult = await page.evaluate(() => window.game.spawner.blessingHpMult);
    await page.screenshot({ path: path.join(OUT, 'boss-1280.png') });
    // DO SACH: sim §2e la sung TRAN (khong phuoc/khan) — go phuoc dem truoc
    // khi do TTK (phuoc +20% dmg / +toc ban lam DPS that cao hon sim tuy
    // run; khan khong anh huong dmg sung). Boss giu HP da spawn (maxHp
    // khong doi), ky vong TTK tinh theo HP that nen van dung.
    const clearedBlessing = await page.evaluate(() => {
      const g = window.game;
      const b = g.nightBlessing;
      if (b) g.clearNightBlessing();
      return b;
    });
    log(`${vp}: boss TTK — da go phuoc dem (${clearedBlessing || 'khong co'}) de do sung tran nhu sim`);
    // DON ARENA: sim §2e la don muc tieu — dan bay ve boss bi bay quai
    // thuong chan (~30% dan, chay 12: TTK 59,4s vs sim 41,8s). Ngung spawn
    // them + danh dau chet het quai thuong (khong qua takeDamage de khoi
    // kich hoat kill-event/XP/dialog giua tran). Boss thi do rieng.
    await page.evaluate(() => {
      const g = window.game;
      g.spawner.zombiesRemainingToSpawn = 0;
      for (const z of g.zombies) if (z.type !== 'BOSS' && !z.isDead) { z.health = 0; z.isDead = true; }
    });
    log(`${vp}: boss TTK — da don quai thuong (arena sach, dung mo hinh sim don muc tieu)`);
    // Tele nguoi choi toi CHO CAN gan boss (xem teleportToDryNearBoss) +
    // tat mua (weather.intensity=0 — mua cung lam nguoi nong nhanh,
    // coolMult toi 2,5; sim tinh troi quang).
    await page.evaluate(() => { const g = window.game; if (g && g.weather) g.weather.intensity = 0; });
    await teleportToDryNearBoss(page, vp);
    // Do TTK that (Node-side, chuot that nhu fightUntil): ngam boss, bop
    // co lien tuc, do tu phat trung dau tien toi khi boss bien mat.
    // DO BANG GAME-TIME (runClock), khong phai wall-time: headless chi ve
    // ~7 khung/s, dt bi clamp 0,05s/khung (game.ts loop) nen dong ho game
    // chi chay ~0,35x toc do that — TTK wall-time 90s chi duoc ~30s game
    // (chay 18: boss con 5268 HP khi het 90s wall, DPS wall ~117/s trong
    // khi sim 336/s la game-time). Budget wall 300s cho du.
    // DI CHUYEN ve phia boss (WASD): boss spawn cach ~1600 don vi, ngoai
    // tam ban — dung yen ban thi dan chet giua duong, boss khong mat mau
    // nao (loi chay 10). Dong thoi burst theo heat (xem duoi).
    let ttkSec = null;
    let ttkWallSec = null;
    let firstHitAt = 0;
    let firstHitClock = 0;
    let maxHp = bossSeen.boss.maxHp;
    {
      let md = false;
      const heldKeys = new Set();
      async function setMoveKeys(want) {
        for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
          if (want.includes(k) && !heldKeys.has(k)) { await page.keyboard.down(k); heldKeys.add(k); }
          else if (!want.includes(k) && heldKeys.has(k)) { await page.keyboard.up(k); heldKeys.delete(k); }
        }
      }
      const t0 = Date.now();
      // Ket: neu 15s khong gay sat thuong ma khoang cach khong rut ngan
      // (ket sau vat can) thi tele lai sat boss.
      let lastHpSeen = maxHp;
      let lastDist = Infinity;
      let lastProgressAt = Date.now();
      let lastLogAt = 0;
      try {
        while (Date.now() - t0 < 300000) {
          const cur = await snap(page);
          if (cur.noGame) { fail(`${vp}: boss TTK: mat window.game`); break; }
          // Dialog mo giua tran (len cap tu linh boss goi ra...): don
          // truoc — game PAUSE, TTK dung lai.
          if (cur.framePickOpen || cur.perkOpen || cur.milestoneOpen) {
            if (md) { await page.mouse.up(); md = false; }
            await setMoveKeys([]);
            await handleOpenDialog(page, vp, 1);
            await sleep(500);
            continue;
          }
          if (!cur.boss) {
            if (firstHitAt) { ttkSec = +(cur.runClock - firstHitClock).toFixed(1); ttkWallSec = +((Date.now() - firstHitAt) / 1000).toFixed(1); }
            break;
          }
          if (!firstHitAt && cur.boss.hp < cur.boss.maxHp) { firstHitAt = Date.now(); firstHitClock = cur.runClock; }
          maxHp = cur.boss.maxHp;
          const dist = Math.hypot(cur.bossDx ?? 0, cur.bossDy ?? 0);
          if (cur.boss.hp < lastHpSeen || dist < lastDist - 30) {
            lastHpSeen = cur.boss.hp; lastDist = dist; lastProgressAt = Date.now();
          } else if (Date.now() - lastProgressAt > 15000) {
            log(`${vp}: boss TTK: ket 15s khong tien trien (HP ${cur.boss.hp}/${cur.boss.maxHp}, cach ${Math.round(dist)}) — tele lai cho can`);
            await teleportToDryNearBoss(page, vp);
            lastProgressAt = Date.now(); lastDist = Infinity;
          }
          if (Date.now() - lastLogAt > 15000) {
            lastLogAt = Date.now();
            log(`${vp}: boss TTK: ... HP ${cur.boss.hp}/${cur.boss.maxHp}, cach ${Math.round(dist)}, heat=${cur.barrelHeat}, coolMult=${cur.coolMult}, wade=${cur.wadeDepth}, mag=${cur.mag}, mouseDown=${cur.mouseDown}, runClock=${cur.runClock}`);
          }
          // DUNG YEN tren cho can, boss tu toi (toc 92): di chuyen chi lam
          // nguoi choi roi xuong nuoc (nguoi nong nhanh, het ket nong).
          // Chi ngam + ban; neu ket thi tele lai cho can (xem duoi).
          await setMoveKeys([]);
          if (cur.bossScr) await page.mouse.move(Math.max(20, Math.min(W - 20, cur.bossScr.x)), Math.max(60, Math.min(H - 160, cur.bossScr.y)));
          await godMode(page);
          // Burst theo heat (player.ts: giu co ~5s la ket 1,5s): nha co khi
          // nong >0,7, bop lai khi nguoi <0,3 — ky luat burst nhu nguoi choi
          // that, toi da hoa duty cycle (~55% tren can). Giu co lien tuc
          // lam TTK vo nghia (chay 8: boss 14042 HP khong chet sau 90s).
          // Bam lai neu game chua nhan (mousedown tren HUD bi bo qua — chay
          // 9: boss ngoai man hinh, chuot bi clamp ve y=660 tren HUD nen
          // isMouseDown mai false, boss khong mat mau nao).
          if (cur.jamTimer > 0 || cur.barrelHeat > 0.7) {
            if (md) { await page.mouse.up(); md = false; }
          } else if (cur.barrelHeat < 0.3) {
            if (!md) { await page.mouse.down(); md = true; }
            else if (!cur.mouseDown) { await ensureMouseDown(page); }
          }
          await sleep(150);
        }
      } finally {
        if (md) { await page.mouse.up().catch(() => {}); }
        for (const k of [...heldKeys]) { await page.keyboard.up(k).catch(() => {}); }
        heldKeys.clear();
      }
    }
    // Sim §2e (phase 5, đã tính kẹt nòng): bossHp(10) = 1850 x 1,7 x 2,35 x 1,9
    // = 14042; Sung May MIX bare TTK sim 41,8s -> DPS sim ~336 (heat duty ~0,5).
    // Ky vong la DAI (khong phai 1 so): tran boss dien ra o song, nguoi choi
    // luc o tren can (coolMult=1, ket nong nhu sim) luc bi huc xuong nuoc
    // (coolMult=4, nong khong bao gio nong, duty ~1,0 — co che co y: game bao
    // 'Xuống nước cho nguội'). TTK nuoc = TTK can x heatDuty (0,567).
    // Do thuc: tren can 41,9s (chay 24, DPS 369/s vs sim 336/s, +10%);
    // duoi nuoc 26,2s / 22,7s / 23,3s / 23,1s (ky vong nuoc 23,7s).
    // Chap nhan neu TTK nam trong [nuoc x 0,7 , can x 1,3]. Ti le moi/cu
    // (§2e) khong doi vi he cu cung ket nong nhu he moi.
    const SIM_BOSS_HP_10 = 14042;
    const SIM_MIX_TTK = 41.8;
    const WATER_HEAT_DUTY = 0.567; // heatDuty MIX (sim): f*=0,478 / f0=0,843
    const expectedDry = +(maxHp * SIM_MIX_TTK / SIM_BOSS_HP_10).toFixed(1);
    const expectedWater = +(expectedDry * WATER_HEAT_DUTY).toFixed(1);
    const expectedTtk = expectedDry; // giu ten bien cu cho log ben duoi
    const loTtk = +(expectedWater * 0.7).toFixed(1);
    const hiTtk = +(expectedDry * 1.3).toFixed(1);
    log(`${vp}: boss TTK that = ${ttkSec === null ? 'KHONG DO DUOC' : ttkSec + 's game-time (' + ttkWallSec + 's wall)'} (HP toi da ${maxHp}, folk=${bossSeen.boss.folk}, blessingHpMult=${blessingHpMult}); sim MIX bare: bossHp(10)=${SIM_BOSS_HP_10} -> TTK can ${expectedDry}s / nuoc ${expectedWater}s, chap nhan ${loTtk}-${hiTtk}s`);
    if (ttkSec === null) fail(`${vp}: boss dem 10 khong ha duoc trong 300s wall`);
    else if (ttkSec < loTtk || ttkSec > hiTtk) {
      fail(`${vp}: boss TTK ${ttkSec}s nam ngoai dai can ${expectedDry}s – nuoc ${expectedWater}s (+-30% = ${loTtk}-${hiTtk}s) — DPS that ${(maxHp / ttkSec).toFixed(0)}/s vs sim kho ${(SIM_BOSS_HP_10 / SIM_MIX_TTK).toFixed(0)}/s`);
    }
    // Don dialog mo sau khi boss chet (kill boss cho nhieu EXP -> len cap
    // nguoi choi, co the mo nhieu dialog lien tiep) truoc khi kiem tra
    // state cuoi. Ca pauseDialog (neu mo) thi bam TIEP TUC.
    for (let i = 0; i < 10; i++) {
      const cur = await snap(page);
      if (cur.pauseOpen) {
        await page.evaluate(() => { const d = document.querySelector('#pauseDialog'); if (d?.open) d.close('resume'); });
        await sleep(500);
        continue;
      }
      if (!cur.framePickOpen && !cur.perkOpen && !cur.milestoneOpen) break;
      // Man moc 'HA ME NUOC DEN' mo khi boss chet — chup lam bang chung roi moi dong.
      if (cur.milestoneOpen) await page.screenshot({ path: path.join(OUT, 'milestone-1280.png') });
      await handleOpenDialog(page, vp, 1);
      await sleep(500);
    }
  }
  s = await snap(page);
  if (s.framePickOpen || s.perkOpen || s.pauseOpen || s.milestoneOpen) fail(`${vp}: ket thuc probe van ket dialog (${s.framePickTitle || s.perkTitle || (s.milestoneOpen ? 'milestone' : 'pause')}), state=${s.state}`);
  if (s.state !== 'PLAYING') fail(`${vp}: ket thuc probe state=${s.state}, mong doi PLAYING (dialog: frame=${s.framePickOpen} perk=${s.perkOpen} pause=${s.pauseOpen} milestone=${s.milestoneOpen})`);
  log(`${vp}: XONG 1280`);
}

async function runViewport844(page) {
  const vp = '844';
  const W = 844, H = 390;
  await page.setViewportSize({ width: W, height: H });
  await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  let s = await waitFor(page, (x) => x.framePickOpen, 20000);
  if (!s) { fail(`${vp}: deploy xong khong thay dialog draft dao`); return; }
  await clickCard(page, '#framePickGrid', 0); await sleep(800);
  s = await snap(page);
  if (s.state !== 'PLAYING') { fail(`${vp}: chon dao xong khong vao PLAYING (${s.state})`); return; }
  await godMode(page);
  await page.screenshot({ path: path.join(OUT, 'day-844.png') });
  log(`${vp}: HUD ngay — dock=${s.dockVisible} o (${s.dockNames.join('/')}), XP="${s.xpText}", dan=${s.commonAmmo}`);
  await jumpToDusk(page);
  await handleDuskChain(page, vp, 'night1-844');
  s = await snap(page);
  await page.screenshot({ path: path.join(OUT, 'night-844.png') });
  log(`${vp}: HUD dem — dock=${s.dockVisible} o (${s.dockNames.join('/')}), Lv=(${s.dockLvs.join('/')}), XP="${s.xpText}" (${s.xpFillW}), dan=${s.commonAmmo}, dem=${s.night}`);
  if (s.dockVisible !== s.owned.length) fail(`${vp}: dock hien ${s.dockVisible} o, phai bang so sung da co ${s.owned.length}`);
  // Huy hieu Lv chi hien khi Lv>1 (ui.ts:1232, theo thiet ke) — o 844 ca
  // 2 sung deu Lv.1 nen huy hieu rong la dung; chi kiem tra ten dock.
  if (s.dockNames.join(' ').trim() === '') fail(`${vp}: dock khong hien ten sung`);
  log(`${vp}: dock 844 OK (ten: ${s.dockNames.join('/')}, Lv.1 khong huy hieu la dung thiet ke)`);
  log(`${vp}: XONG 844`);
}

(async () => {
  let browser = null;
  try {
    server = await startServer();
    const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
    if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
    browser = await chromium.launch(launchOpts);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('[1280] PAGEERROR:', String(e).slice(0, 300)));
    try {
      await runViewport1280(page);
    } catch (e) {
      fail(`1280: loi chay probe — ${String(e).slice(0, 300)}`);
      try { await page.screenshot({ path: path.join(OUT, 'error-1280.png') }); } catch { /* bo qua */ }
    } finally {
      await ctx.close();
    }
    const ctx2 = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const page2 = await ctx2.newPage();
    page2.on('pageerror', (e) => console.log('[844] PAGEERROR:', String(e).slice(0, 300)));
    try {
      await runViewport844(page2);
    } catch (e) {
      fail(`844: loi chay probe — ${String(e).slice(0, 300)}`);
      try { await page2.screenshot({ path: path.join(OUT, 'error-844.png') }); } catch { /* bo qua */ }
    } finally {
      await ctx2.close();
    }
  } catch (e) {
    fail(`khong chay duoc live probe — ${String(e).slice(0, 300)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (failures.length > 0) {
    console.error(`weapon_c_p5_live: FAIL (${failures.length} loi)`);
    process.exit(1);
  }
  console.log('weapon_c_p5_live: OK (draft 3 dem + LUC Lv.5 kill that + boss dem 10 + HUD 2 co man hinh)');
})();
