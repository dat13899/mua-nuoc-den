// Scratch: probe live dem + save cu P5 (khong wire vao npm run check).
// Dung: node scripts/shot_npc_poi_night.cjs
// Anh ra: ~/workspace/pilot-previews/npc-poi-p5-*.png
// Setup: nhu P4 (mo khoa U0-U8, cuu Ba Tu/Chu Sau, chen thap/vuon/kho,
// giao vai tro, dat dan/POI vao o). Sau do:
// A. Che do dat tu thoat luc chap toi (0.52).
// B. Ngay: Ba Tu da cuu dung o o (render), prompt null + E khong cuu lai
//    (POI done khong tuong tac duoc — findInteractable loc).
// C. Dem that: dan ve cua (7 dan, gac len thap), Ba Tu/Chu Sau an vao nha
//    (khong prompt, E khong cuu lai), bep lua dem (chuyen ma), gieng uong
//    duoc (+20), da mai/den khong dung duoc.
// D. Save cu: reload trang -> run moi, vai tro + dat cho + POI giu nguyen.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_npc_poi_night: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  // Nhiem cong: vite FX dang chiem 5240 (phuc vu code khong co bonusAnchors)
  // nen phai xac minh code phuc vu la cua nhanh npc-poi truoc khi nhan cong.
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/game.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('bonusAnchors')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co bonusAnchors) — bo qua`);
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5247-5249).');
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
  await page.screenshot({ path: path.join(OUT, `npc-poi-p5-${name}.png`) });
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
  const v = g.meta.data.village;
  const d = g.terrain.delta;
  return {
    night: g.nightNumber, time01: g.dayCycle.time01, isNight: g.dayCycle.isNight, state: g.state,
    cash: g.player.cash, deeds: g.deeds, maxHealth: g.player.maxHealth, health: g.player.health,
    sharp: g.sharp, firesideDay: g.firesideDay, calmNight: g.calmNight,
    wellCd: g.well ? g.well.cd : null, wellLevel: g.well ? g.well.level : null,
    placeMode: !!g.placeMode, promptLabel: g.promptScreen ? g.promptScreen.label : null,
    postedGuards: [...g.postedGuards],
    folk: v.folk.map((f) => ({ id: f.id, role: f.role, level: f.level, postId: f.postId })),
    unlocks: [...(v.unlocks ?? [])],
    placements: [...(v.placements ?? [])],
    poiPlots: [...(v.poiPlots ?? [])],
    bodies: g.people.filter((p) => p.folkId != null).map((p) => {
      const door = g.doors[p.house];
      return { folkId: p.folkId, state: p.state, x: Math.round(p.x), y: Math.round(p.y), doorDist: door ? Math.round(Math.hypot(p.x - door.x, p.y - door.y)) : -1 };
    }),
    survivors: d.pois.filter((p) => p.kind === 'SURVIVOR').map((p) => ({ role: p.role, name: p.name, done: p.done, x: Math.round(p.x), y: Math.round(p.y) })),
    stallPos: g.stallPos ? { x: Math.round(g.stallPos.x), y: Math.round(g.stallPos.y) } : null,
    texts: g.particles.floatingTexts.map((x) => x.text),
    noteTitle: document.querySelector('#noteCardTitle') ? document.querySelector('#noteCardTitle').textContent : null,
    noteHidden: document.querySelector('#noteCard') ? document.querySelector('#noteCard').hasAttribute('hidden') : true,
  };
});

async function waitFor(page, fn, label, tries = 20, dismiss = true) {
  for (let i = 0; i < tries; i++) {
    if (dismiss) await dismissBlockingDialog(page, label);
    if (await fn()) return true;
    await sleep(500);
  }
  console.log('  TIMEOUT cho:', label);
  return false;
}

async function dismissBlockingDialog(page, label) {
  // P5 (sau rebase vu khi C): chuoi hoang hon la phuoc -> khan -> draft sung,
  // moi buoc la 1 dialog closedby=none tam dung game; draft dao dau run cung
  // vay. Ca hai dialog dung chung .perk-option-btn — Escape khong dong duoc
  // (closedby=none) nen phai bam chon 1 la. Chi xu ly 2 dialog nay (khong
  // dong gameOver/pause de tranh bam nham).
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d ? d.id : null;
  });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  console.log(`  [${label}] dialog ${open} dang mo — chon 1 la de tiep tuc`);
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}

async function ensurePlaying(page, label) {
  // Bam qua dialog chan (draft/phuoc/khan/len cap) truoc, Escape chi la
  // phuong an cuoi — dialog closedby=none khong dong bang Escape.
  for (let i = 0; i < 6; i++) {
    const st = await gstate(page);
    if (st && st.state === 'PLAYING') return true;
    if (await dismissBlockingDialog(page, label)) continue;
    console.log(`  [${label}] game dang ${st?.state ?? '?'}, bam Escape 1 lan de tiep tuc`);
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  const st2 = await gstate(page);
  if (st2 && st2.state === 'PLAYING') return true;
  console.log(`  [${label}] VAN KHONG PLAYING: ${st2?.state}`);
  return false;
}

async function settle(page, label) {
  await dismissBlockingDialog(page, label);
  await ensurePlaying(page, label);
}

// Setup P5 = setup P4: mo khoa, cuu survivor, chen cong trinh, giao vai tro, dat o.
async function setupNight(page, vp) {
  const r = await page.evaluate(() => {
    const g = window.game;
    const v = g.meta.data.village;
    const d = g.terrain.delta;
    const log = {};
    v.unlocks = ['U0', 'U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8'];
    for (const p of d.pois) if (p.kind === 'SURVIVOR' && (p.role === 'HEALER' || p.role === 'LAMPWRIGHT')) p.done = true;
    v.wood = 20;
    const nextId = () => { const id = (v.nextId ?? 1000) + 1; v.nextId = id; return id; };
    const addStruct = (kind, rx, ry, build, maxHp) => {
      const id = nextId();
      const rec = { id, kind, x: rx, y: ry, hp: maxHp, maxHp, level: 1, build };
      v.structures.push(rec);
      const obj = g.spawnPersistentStructure(rec, d.village.x + rx, d.village.y + ry);
      if (obj) { obj.persistent = true; obj.structId = id; }
      return { id, obj: !!obj };
    };
    const tower = addStruct('THAP_CANH', 120, -100, 'THAP', 150);
    const garden = addStruct('VUON_LANG', 150, 80, 'AO_CA', 80);
    const shed = addStruct('KHO', -150, 60, 'KHO', 120);
    log.structs = { tower, garden, shed };
    const roles = ['CANH_GAC', 'NONG_DAN', 'THO', 'BUON_BAN', 'DAN_THUONG', 'DAN_THUONG', 'DAN_THUONG', 'DAN_THUONG'];
    v.folk.forEach((f, i) => { f.role = roles[i]; f.level = 1; f.postId = null; });
    v.folk[0].postId = tower.id;
    const anchors = g.bonusAnchors();
    const cells = g.plazaCells();
    const used = new Set();
    const nearestCellTo = (x, y) => {
      let best = null; let bd = 1e9;
      for (const c of cells) {
        if (used.has(c.index)) continue;
        const dd = Math.hypot(c.x - x, c.y - y);
        if (dd < bd) { bd = dd; best = c; }
      }
      if (best) used.add(best.index);
      return best ? { cell: best.index, x: best.x, y: best.y, dist: Math.round(bd) } : null;
    };
    const fire = anchors.fire;
    const pier = anchors.piers[0];
    const pick = {};
    pick.guard = nearestCellTo(anchors.towers[0]?.x ?? 0, anchors.towers[0]?.y ?? 0);
    pick.farmer = nearestCellTo(anchors.gardens[0]?.x ?? 0, anchors.gardens[0]?.y ?? 0);
    pick.repair = nearestCellTo(anchors.sheds[0]?.x ?? 0, anchors.sheds[0]?.y ?? 0);
    pick.vendor = pier ? nearestCellTo(pier.x, pier.y) : null;
    pick.dt1 = fire ? nearestCellTo(fire.x, fire.y) : null;
    pick.dt2 = fire ? nearestCellTo(fire.x, fire.y) : null;
    pick.healer = fire ? nearestCellTo(fire.x, fire.y) : null;
    pick.lamp = fire ? nearestCellTo(fire.x, fire.y) : null;
    pick.stall = pier ? nearestCellTo(pier.x, pier.y) : null;
    log.pick = pick;
    const put = (folkId, p) => { if (p) v.placements.push({ folkId, x: p.x, y: p.y, cell: p.cell }); };
    v.placements = [];
    put(v.folk[0].id, pick.guard);
    put(v.folk[1].id, pick.farmer);
    put(v.folk[2].id, pick.repair);
    put(v.folk[3].id, pick.vendor);
    put(v.folk[4].id, pick.dt1);
    put(v.folk[5].id, pick.dt2);
    const putPoi = (poi, p) => { if (p) v.poiPlots.push({ poi, x: p.x, y: p.y, cell: p.cell }); };
    v.poiPlots = [];
    putPoi('HEALER', pick.healer);
    putPoi('LAMPWRIGHT', pick.lamp);
    putPoi('STALL', pick.stall);
    g.applySavedPlacements();
    // P5: snapshot bonus binh minh (khong thi dan gac chi ban 7.0 — snapshot
    // chi tinh luc binh minh that, probe goi truc tiep de mo phong).
    g.computeDawnPlacementBonuses();
    g.meta.save();
    log.fire = fire;
    log.well = g.well ? { x: g.well.x, y: g.well.y } : null;
    log.temple = g.temple ? { x: g.temple.x, y: g.temple.y } : null;
    log.village = { x: d.village.x, y: d.village.y };
    return log;
  });
  console.log(`[${vp}] setup:`, JSON.stringify(r, null, 1).slice(0, 1500));
  return r;
}

async function teleport(page, x, y) {
  await page.evaluate(({ x, y }) => {
    const g = window.game;
    g.player.x = x; g.player.y = y;
    // Trau + 3 ganh dem (banh bo/che/keo, ban kinh E 70) hay nuot phim E —
    // duoi xa truoc moi lan test E de E toi dung tuong tac can test.
    if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = x + 400; g.buffalo.y = y + 400; }
    for (const k of ['cakeSeller', 'cheVendor', 'keoVendor']) {
      if (g[k]) { g[k].x = x + 500; g[k].y = y + 500; }
    }
  }, { x, y });
  await sleep(700);
}

async function runViewport(page, vp, W, H) {
  await page.setViewportSize({ width: W, height: H });
  await page.goto(page._base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  await sleep(1500);
  if (!await waitChapterGone(page)) console.log(`[${vp}] canh bao: chapter card chua mat`);
  await sleep(800);
  await ensurePlaying(page, 'sau deploy');

  const setup = await setupNight(page, vp);
  const guardId = (await gstate(page)).folk[0].id;
  const healerCell = setup.pick.healer;
  const lampCell = setup.pick.lamp;

  // A. Che do dat tu thoat luc chap toi (0.52).
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.45; });
  await sleep(500);
  const entered = await page.evaluate((fid) => {
    window.game.enterPlaceMode('folk', fid);
    return !!window.game.placeMode;
  }, (await gstate(page)).folk[4].id);
  check(`[${vp}] vao che do dat luc 0.45 duoc`, entered === true);
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.50; });
  // Chuoi hoang hon (vu khi C): phuoc -> khan -> draft sung, moi buoc la
  // 1 dialog closedby=none tam dung game. Bam qua het chuoi roi dong ho
  // moi chay tiep qua 0.52, che do dat moi tu thoat (kiem tra o 9377).
  let duskDone = false;
  for (let i = 0; i < 60; i++) {
    await dismissBlockingDialog(page, 'chuoi hoang hon');
    const st = await gstate(page);
    if (st && st.state === 'PLAYING' && st.time01 >= 0.53) { duskDone = true; break; }
    await sleep(500);
  }
  check(`[${vp}] chuoi hoang hon chay xong (phuoc/khan/draft)`, duskDone, '');
  await sleep(1500);
  await settle(page, 'sau chap toi');
  const stA = await gstate(page);
  check(`[${vp}] che do dat tu thoat khi qua 0.52`, stA.placeMode === false, 'placeMode=' + stA.placeMode + ' time01=' + stA.time01.toFixed(2));

  // B. Ngay: Ba Tu da cuu dung o o (render), prompt null + E khong cuu lai
  //    (POI done khong tuong tac duoc — findInteractable loc).
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; });
  await sleep(500);
  const healerDay = (await gstate(page)).survivors.find((s) => s.role === 'HEALER');
  await teleport(page, healerDay.x, healerDay.y);
  const promptDay = (await gstate(page)).promptLabel;
  console.log(`[${vp}] prompt ngay gan Ba Tu:`, JSON.stringify(promptDay));
  // POI da xong (done) khong con tuong tac duoc (findInteractable loc) nen
  // prompt phai null — Ba Tu van DUNG DO (render ngay), chi khong bam E duoc.
  check(`[${vp}] prompt ngay gan Ba Tu da cuu = null (POI done khong tuong tac)`, promptDay === null, JSON.stringify(promptDay));
  await shot(page, `healer-day-${vp}`);
  await page.keyboard.press('KeyE');
  await sleep(700);
  await settle(page, 'sau E ngay');
  const afterDayE = await gstate(page);
  const healerDay2 = afterDayE.survivors.find((s) => s.role === 'HEALER');
  check(`[${vp}] E ngay: Ba Tu khong bi keo ve cho cu (vi tri giu nguyen)`, healerDay2.x === healerDay.x && healerDay2.y === healerDay.y, `${healerDay.x},${healerDay.y} -> ${healerDay2.x},${healerDay2.y}`);
  check(`[${vp}] E ngay: khong co chu 've lang!' (khong cuu lai)`, !afterDayE.texts.some((t) => t.includes('về làng!')), JSON.stringify(afterDayE.texts));

  // C. Dem: nhay toi 0.65 (giua dem), xu ly dialog loi khan neu mo.
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.65; });
  await sleep(800);
  await settle(page, 'dau dem');

  // C1. Dan ve cua nha (poll toi 120s; boi hoi mau player moi vong de khoi chet).
  let homeOk = false; let homeDetail = '';
  for (let i = 0; i < 120; i++) {
    await dismissBlockingDialog(page, 'doi dan ve nha');
    await page.evaluate(() => { const g = window.game; g.player.health = g.player.maxHealth; });
    const st = await gstate(page);
    if (st.state !== 'PLAYING') { await ensurePlaying(page, 'doi dan ve nha'); continue; }
    const nonGuard = st.bodies.filter((b) => b.folkId !== guardId);
    const taken = st.bodies.filter((b) => b.state === 'TAKEN');
    homeDetail = JSON.stringify(st.bodies);
    if (taken.length) { homeDetail = 'TAKEN: ' + JSON.stringify(taken); break; }
    if (nonGuard.every((b) => b.state === 'HOME' || b.doorDist <= 30)) { homeOk = true; break; }
    await sleep(500);
  }
  console.log(`[${vp}] dan ve nha:`, homeDetail);
  check(`[${vp}] 7 dan (tru gac) ve cua nha ban dem`, homeOk, homeDetail);
  const guardBody = (await gstate(page)).bodies.find((b) => b.folkId === guardId);
  console.log(`[${vp}] than dan gac dem (thong tin):`, JSON.stringify(guardBody));

  // C7. Dan gac len thap (thap co dan + toc 7.7).
  const towerId = setup.structs.tower.id;
  const turret = await page.evaluate((tid) => {
    const g = window.game;
    const tu = g.terrain.turrets.find((x) => x.structId === tid);
    return tu ? { fireRate: tu.fireRate, villager: !!tu.villager, posted: [...g.postedGuards], alarmT: g.alarmT } : null;
  }, towerId);
  console.log(`[${vp}] thap dan gac dem:`, JSON.stringify(turret));
  check(`[${vp}] dan gac len thap dem (postedGuards)`, turret && turret.posted.includes(guardId), JSON.stringify(turret && turret.posted));
  // Toc goc 7.7 (= 7.0 x 1.1 bonus binh minh); loi khan TUAN/CANH_CHUNG hoac
  // bao dong (mo) nhan doi tai cho thanh 15.4 — ca hai deu chung minh bonus
  // co mat (khong bonus thi chi 7.0 / 14.0).
  check(`[${vp}] dan gac ban nhanh 7.7 (15.4 neu dang bao dong/khan x2)`, turret && (Math.abs(turret.fireRate - 7.7) < 0.01 || Math.abs(turret.fireRate - 15.4) < 0.01), 'fireRate=' + (turret && turret.fireRate) + ' alarmT=' + (turret && turret.alarmT));

  // C3. Bep lua dem: ngoi nghe chuyen ma 1 lan/dem.
  const fire = setup.fire;
  await teleport(page, fire.x, fire.y);
  await page.keyboard.press('KeyE');
  await sleep(900);
  const stC3 = await gstate(page);
  console.log(`[${vp}] bep lua dem: firesideDay=${stC3.firesideDay} night=${stC3.night} note=${JSON.stringify(stC3.noteTitle)} hidden=${stC3.noteHidden}`);
  check(`[${vp}] bep lua dem: nghe chuyen ma (firesideDay = dem hien tai)`, stC3.firesideDay === stC3.night, `firesideDay=${stC3.firesideDay} night=${stC3.night}`);
  check(`[${vp}] bep lua dem: the 'Chuyen ma ben bep lua' hien`, !stC3.noteHidden && stC3.noteTitle && stC3.noteTitle.includes('Chuyện ma bên bếp lửa'), JSON.stringify(stC3.noteTitle));
  await shot(page, `hearth-night-${vp}`);
  await settle(page, 'sau bep lua dem');

  // C2. Dem: E vao Ba Tu da cuu (an trong nha) -> khong cuu lai, vi tri giu nguyen.
  const healerNight = (await gstate(page)).survivors.find((s) => s.role === 'HEALER');
  await teleport(page, healerNight.x, healerNight.y);
  const promptNight = (await gstate(page)).promptLabel;
  console.log(`[${vp}] prompt dem gan Ba Tu:`, JSON.stringify(promptNight));
  check(`[${vp}] prompt dem KHONG hien Ba Tu (an vao nha)`, !promptNight || !promptNight.includes('Bà Tư'), JSON.stringify(promptNight));
  await shot(page, `healer-night-${vp}`);
  await page.keyboard.press('KeyE');
  await sleep(700);
  await settle(page, 'sau E dem');
  const afterNightE = await gstate(page);
  const healerNight2 = afterNightE.survivors.find((s) => s.role === 'HEALER');
  check(`[${vp}] E dem: Ba Tu khong bi keo ve cho cu`, healerNight2.x === healerNight.x && healerNight2.y === healerNight.y, `${healerNight.x},${healerNight.y} -> ${healerNight2.x},${healerNight2.y}`);
  check(`[${vp}] E dem: khong co chu 've lang!' (khong cuu lai)`, !afterNightE.texts.some((t) => t.includes('về làng!')), JSON.stringify(afterNightE.texts));

  // C4. Gieng dem: uong duoc +20.
  await page.evaluate(() => { const g = window.game; g.player.health = 50; });
  await settle(page, 'truoc gieng dem');
  await teleport(page, setup.well.x, setup.well.y);
  const wellDiag = await page.evaluate(() => {
    const g = window.game;
    return {
      prompt: g.promptScreen ? g.promptScreen.label : null,
      dialogOpen: !!document.querySelector('#perkDialog[open]'),
      state: g.state, houseFire: g.houseFire ? g.houseFire.size : -1, bucket: g.bucket,
      buffaloDist: g.buffalo ? Math.round(Math.hypot(g.buffalo.x - g.player.x, g.buffalo.y - g.player.y)) : -1,
    };
  });
  console.log(`[${vp}] gieng dem truoc E:`, JSON.stringify(wellDiag));
  await page.keyboard.press('KeyE');
  await sleep(700);
  let stC4 = await gstate(page);
  if ((stC4.wellCd ?? 0) === 0) {
    // E dau co the bi nuot (dialog mo giua chung / critter gan do) — bam lai 1 lan.
    console.log(`[${vp}] gieng dem: E dau khong uong (wellCd=0), bam E lai`);
    await settle(page, 'truoc gieng dem lan 2');
    await teleport(page, setup.well.x, setup.well.y);
    await page.keyboard.press('KeyE');
    await sleep(700);
    stC4 = await gstate(page);
  }
  console.log(`[${vp}] gieng dem: hp=${stC4.health} wellCd=${stC4.wellCd} texts=${JSON.stringify(stC4.texts.slice(-3))}`);
  check(`[${vp}] gieng dem: uong +20 mau (50 -> 70)`, stC4.health === 70, `hp=${stC4.health}`);
  check(`[${vp}] gieng dem: gau co thoi gian hoi (wellCd > 50)`, (stC4.wellCd ?? 0) > 50, `wellCd=${stC4.wellCd}`);

  // C5. Da mai dem: khong mai duoc.
  await teleport(page, setup.well.x - 84, setup.well.y + 6);
  const wsPrompt = await page.evaluate(() => window.game.promptScreen ? window.game.promptScreen.label : null);
  console.log(`[${vp}] da mai dem truoc E: prompt=${JSON.stringify(wsPrompt)}`);
  await page.keyboard.press('KeyE');
  await sleep(700);
  await settle(page, 'sau E da mai dem');
  const stC5 = await gstate(page);
  check(`[${vp}] da mai dem: khong mai (sharp van false)`, stC5.sharp === false, 'sharp=' + stC5.sharp);
  check(`[${vp}] da mai dem: khong co chu 'Mai dao'`, !stC5.texts.some((t) => t.includes('Mài dao')), JSON.stringify(stC5.texts));

  // C6. Den Me dem: khong khan duoc.
  const preC6 = await gstate(page);
  await teleport(page, setup.temple.x, setup.temple.y);
  const tpPrompt = await page.evaluate(() => window.game.promptScreen ? window.game.promptScreen.label : null);
  console.log(`[${vp}] den Me dem truoc E: prompt=${JSON.stringify(tpPrompt)}`);
  await page.keyboard.press('KeyE');
  await sleep(700);
  await settle(page, 'sau E den dem');
  const stC6 = await gstate(page);
  check(`[${vp}] den Me dem: khong khan (calmNight khong doi)`, stC6.calmNight === preC6.calmNight, `${preC6.calmNight} -> ${stC6.calmNight}`);
  check(`[${vp}] den Me dem: cong duc khong doi`, stC6.deeds === preC6.deeds, `${preC6.deeds} -> ${stC6.deeds}`);

  // Anh san dem (dan ve cua, gac tren thap, Ba Tu/Chu Sau an).
  await teleport(page, setup.village.x, setup.village.y - 40);
  await sleep(1000);
  await shot(page, `plaza-night-${vp}`);
  if (vp === '844') return; // 844 chi chup san dem + bang Dan dem.

  // D. Save cu: reload trang -> run moi, vai tro + dat cho + POI giu nguyen.
  const expected = await gstate(page);
  await page.evaluate(() => { window.game.meta.save(); });
  await page.goto(page._base, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2500);
  await page.click('#deployBtn');
  await sleep(1500);
  if (!await waitChapterGone(page)) console.log(`[${vp}] canh bao: chapter card chua mat sau reload`);
  await sleep(800);
  await ensurePlaying(page, 'sau reload');
  const after = await gstate(page);
  console.log(`[${vp}] sau reload: roles=${JSON.stringify(after.folk.map((f) => f.role))} placements=${after.placements.length} poiPlots=${after.poiPlots.length} unlocks=${JSON.stringify(after.unlocks)}`);
  check(`[${vp}] save cu: vai tro 8 dan giu nguyen`, JSON.stringify(after.folk.map((f) => f.role)) === JSON.stringify(expected.folk.map((f) => f.role)), JSON.stringify(after.folk.map((f) => f.role)));
  check(`[${vp}] save cu: unlocks giu nguyen`, JSON.stringify(after.unlocks) === JSON.stringify(expected.unlocks), JSON.stringify(after.unlocks));
  check(`[${vp}] save cu: placements du 6 o`, after.placements.length === 6 && expected.placements.length === 6, `sau=${after.placements.length} truoc=${expected.placements.length}`);
  check(`[${vp}] save cu: poiPlots du 3 (HEALER/LAMPWRIGHT/STALL)`, after.poiPlots.length === 3, `sau=${after.poiPlots.length}`);
  // Vi tri ap dung o run moi: nam tren o san hop le (co the snap lai theo seed moi).
  const applied = await page.evaluate(() => {
    const g = window.game;
    const cells = g.plazaCells();
    const nearCell = (x, y) => cells.some((c) => Math.hypot(c.x - x, c.y - y) <= 110);
    const placedIds = new Set(g.meta.data.village.placements.map((p) => p.folkId));
    const spots = g.meta.data.village.folk
      .filter((f) => placedIds.has(f.id))
      .map((f) => { const s = g.folkBonusSpot(f.id); return s ? { id: f.id, ok: nearCell(s.x, s.y) } : { id: f.id, ok: false }; });
    const surv = g.terrain.delta.pois.filter((p) => p.kind === 'SURVIVOR' && p.done)
      .map((p) => ({ role: p.role, ok: nearCell(p.x, p.y) }));
    return { spots, surv, stall: g.stallPos ? nearCell(g.stallPos.x, g.stallPos.y) : false, cells: cells.length };
  });
  console.log(`[${vp}] vi tri ap dung run moi:`, JSON.stringify(applied));
  check(`[${vp}] save cu: dan dat o nam tren o san run moi`, applied.spots.every((s) => s.ok), JSON.stringify(applied.spots));
  check(`[${vp}] save cu: Ba Tu/Chu Sau dung o o san run moi`, applied.surv.length === 2 && applied.surv.every((s) => s.ok), JSON.stringify(applied.surv));
  check(`[${vp}] save cu: sap dung o o san run moi`, applied.stall === true, 'stall=' + applied.stall);
  await shot(page, `save-reload-${vp}`);
  await page.keyboard.press('KeyI');
  await sleep(900);
  await shot(page, `save-reload-folk-${vp}`);
  await page.evaluate(() => { document.querySelector('#closeFolkBtn')?.click(); });
  await sleep(600);
  await ensurePlaying(page, 'cuoi P5');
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
    console.error('shot_npc_poi_night: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) {
    console.log(`shot_npc_poi_night: ${fails} FAIL`);
    process.exit(1);
  }
  console.log('shot_npc_poi_night: OK');
})();
