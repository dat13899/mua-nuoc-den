// Scratch: probe live bonus binh minh P4 (khong wire vao npm run check).
// Dung: node scripts/shot_npc_poi_bonus.cjs
// Anh ra: ~/workspace/pilot-previews/npc-poi-p4-*.png
// Setup: mo khoa U0-U8, cuu Ba Tu/Chu Sau, chen thap/vuon/kho (offset tuong doi
// + spawn runtime qua spawnPersistentStructure), giao vai tro, dat dan/POI vao
// o gan neo (thap/vuon/kho/ben/bep). Sau do: bang Dan (dong bonus live) ->
// dem 1 that -> binh minh (RAU/$/viec tot/max HP/snapshot/chu noi) ->
// chieu toi dem 2 (toc ban dan gac 7.7) -> tam den Chu Sau (231) -> sua rao.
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
if (!chromium) { console.error('shot_npc_poi_bonus: FAIL — khong tim thay playwright-core.'); process.exit(1); }

async function startServer() {
  for (const port of [5240, 5241, 5242]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(base, { signal: AbortSignal.timeout(2000) }); if (r.ok) return { proc, base }; } catch { /* chua len */ }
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
  await page.screenshot({ path: path.join(OUT, `npc-poi-p4-${name}.png`) });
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
  const stored = {};
  for (const it of g.meta.data.village.stored) stored[it.id] = it.n;
  return {
    night: g.nightNumber, time01: g.dayCycle.time01, state: g.state,
    cash: g.player.cash, deeds: g.deeds, maxHealth: g.player.maxHealth, health: g.player.health,
    stored, wood: g.meta.data.village.wood,
    charms: [...g.village.charms],
    bonusGuardIds: [...g.bonusGuardIds], bonusRepairIds: [...g.bonusRepairIds],
    lampBonusActive: g.lampBonusActive, healerBonusHp: g.healerBonusHp,
    postedGuards: [...g.postedGuards],
    blessingApplied: g.blessingApplied,
    folk: g.meta.data.village.folk.map((f) => ({ id: f.id, role: f.role, level: f.level, postId: f.postId })),
    unlocks: [...(g.meta.data.village.unlocks ?? [])],
  };
});

async function waitFor(page, fn, label, tries = 20, dismiss = true) {
  for (let i = 0; i < tries; i++) {
    if (dismiss) await dismissPerkIfOpen(page, label);
    if (await fn()) return true;
    await sleep(500);
  }
  console.log('  TIMEOUT cho:', label);
  return false;
}

// Nhu waitFor nhung TRA VE gia tri truthy (vd object thap) thay vi boolean.
async function waitValue(page, fn, label, tries = 20, dismiss = true) {
  for (let i = 0; i < tries; i++) {
    if (dismiss) await dismissPerkIfOpen(page, label);
    const v = await fn();
    if (v) return v;
    await sleep(500);
  }
  console.log('  TIMEOUT cho:', label);
  return null;
}

async function dismissPerkIfOpen(page, label) {
  const open = await page.evaluate(() => !!document.querySelector('#perkDialog[open]'));
  if (!open) return false;
  console.log(`  [${label}] dialog perk dang mo — chon 1 lua chon de tiep tuc`);
  await page.evaluate(() => { document.querySelector('.perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}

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

async function settle(page, label) {
  await dismissPerkIfOpen(page, label);
  await ensurePlaying(page, label);
}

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

// Doi binh minh that (crossed 0.95 -> time01 wrap ve <0.1), dong thoi gom
// chu noi (floatingTexts) de kiem tra dong 'Bonus vị trí:'.
async function waitDawnCapture(page, vp) {
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.94; });
  const seen = [];
  for (let i = 0; i < 120; i++) {
    const r = await page.evaluate(() => ({
      t: window.game.dayCycle.time01,
      texts: window.game.particles.floatingTexts.map((x) => x.text),
      night: window.game.nightNumber,
    }));
    for (const t of r.texts) if (!seen.includes(t)) seen.push(t);
    if (r.t < 0.1 && r.night >= 1) {
      console.log(`[${vp}] binh minh toi (time01=${r.t.toFixed(3)}, dem ${r.night}); chu noi gom duoc:`, JSON.stringify(seen));
      return seen;
    }
    await dismissPerkIfOpen(page, 'doi binh minh');
    await sleep(300);
  }
  console.log(`[${vp}] TIMEOUT doi binh minh; chu noi:`, JSON.stringify(seen));
  return seen;
}

// Setup P4: mo khoa, cuu survivor, chen cong trinh, giao vai tro, dat o.
async function setupBonus(page, vp) {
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
    // Vai tro: 8 dan — gac/nong dan/tho/buon ban/2 dan thuong gan bep/2 dan thuong tu do.
    const roles = ['CANH_GAC', 'NONG_DAN', 'THO', 'BUON_BAN', 'DAN_THUONG', 'DAN_THUONG', 'DAN_THUONG', 'DAN_THUONG'];
    v.folk.forEach((f, i) => { f.role = roles[i]; f.level = 1; f.postId = null; });
    v.folk[0].postId = tower.id;
    // Neo bonus + o gan nhat (moi thuc the 1 o rieng).
    const anchors = g.bonusAnchors();
    // Chi log neo don (khong dump gates — dai), pick moi thuc the + standing.
    log.anchors = {
      towers: anchors.towers, gardens: anchors.gardens, sheds: anchors.sheds,
      piers: anchors.piers, fire: anchors.fire,
    };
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
    g.meta.save();
    // Du doan tien binh minh: standing = traps + rao tre + thap khong dan.
    const standing = g.village.traps.length + g.terrain.barricades.filter((b) => b.bamboo).length + g.terrain.turrets.filter((t) => !t.villager).length;
    log.standing = standing;
    log.standingPay = standing * 6;
    log.stallPos = g.stallPos;
    log.cells = cells.length;
    return log;
  });
  console.log(`[${vp}] setup:`, JSON.stringify(r, null, 1).slice(0, 2000));
  return r;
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

  const setup = await setupBonus(page, vp);
  const guardId = (await gstate(page)).folk[0].id;
  const repairId = (await gstate(page)).folk[2].id;

  // 1. Bang Dan: dong bonus live tung hang.
  await page.keyboard.press('KeyI');
  await sleep(900);
  const labels = await page.evaluate(() => [...document.querySelectorAll('.folk-bonus-label')].map((e) => e.textContent));
  console.log(`[${vp}] dong bonus trong bang:`, JSON.stringify(labels));
  const expect = [
    'Gần tháp/cổng: bắn nhanh +10%',
    'Gần ruộng/vườn: +1 rau/ngày',
    'Gần kho/nhà: sửa nhanh +1 HP/s',
    'Gần bến/chợ: +$5/ngày',
    'Quây bếp (cần ≥2 dân thường gần bếp): +1 việc tốt/ngày',
    'Gần bếp: băng bó +10 máu tối đa',
    'Gần bếp: đèn sáng +10%',
  ];
  for (const e of expect) check(`[${vp}] bang hien "${e}"`, labels.includes(e), `co ${labels.length} dong`);
  check(`[${vp}] du 9 dong bonus (6 dan + 3 POI, 2 dan thuong cung dong quay bep)`, labels.length === 9, `co ${labels.length}`);
  await shot(page, `folk-bonus-${vp}`);
  await page.evaluate(() => { document.querySelector('#closeFolkBtn')?.click(); });
  await sleep(600);
  await ensurePlaying(page, 'sau bang bonus');
  if (vp === '844') return; // 844 chi chup bang Dan.

  // 2. Truoc dem: ghi so lieu goc.
  const pre = await gstate(page);
  const preRau = pre.stored.RAU ?? 0;
  const preCu = pre.stored.CU ?? 0;
  console.log(`[${vp}] truoc dem: cash=${pre.cash} deeds=${pre.deeds} maxHP=${pre.maxHealth} RAU=${preRau} CU=${preCu} standingPay=${setup.standingPay}`);

  // 3. Dem 1 that -> binh minh: kiem tra so lieu + snapshot + chu noi.
  await goThroughNight(page, vp);
  const seenTexts = await waitDawnCapture(page, vp);
  await shot(page, `dawn-${vp}`);
  await settle(page, 'sau binh minh');
  const post = await gstate(page);
  const postRau = post.stored.RAU ?? 0;
  const postCu = post.stored.CU ?? 0;
  console.log(`[${vp}] sau binh minh: cash=${post.cash} deeds=${post.deeds} maxHP=${post.maxHealth} hp=${post.health} RAU=${postRau} CU=${postCu} guardIds=${JSON.stringify(post.bonusGuardIds)} repairIds=${JSON.stringify(post.bonusRepairIds)} lamp=${post.lampBonusActive} healerHp=${post.healerBonusHp} blessing=${JSON.stringify(post.blessingApplied)}`);
  check(`[${vp}] RAU +4 (nong dan lv1 3 + bonus 1)`, postRau === preRau + 4, `${preRau} -> ${postRau}`);
  check(`[${vp}] CU +2 (nong dan lv1, khong bonus)`, postCu === preCu + 2, `${preCu} -> ${postCu}`);
  // $ binh minh co nhieu nguon ngau nhien (dare giu duoc +$65, mam xoi +$15,
  // bo cau +$25, gop cong trinh) nen khong assert tong chinh xac: bonus $5
  // cua buon ban chung minh bang chu noi 'Gần bến: +$5' o duoi + sanity $ tang
  // it nhat = thu nhap co ban cua buon ban ($10).
  check(`[${vp}] $ tang it nhat $10 (thu nhap co ban buon ban)`, post.cash >= pre.cash + 10, `${pre.cash} -> ${post.cash} (delta +${post.cash - pre.cash})`);
  check(`[${vp}] viec tot +1 (2 dan thuong quay bep)`, post.deeds === pre.deeds + 1, `${pre.deeds} -> ${post.deeds}`);
  // Cho Muc dao bua luc sang (nightNumber<3): neu trung HAT_SEN thi +30 mau
  // toi da (ngau nhien) — cong vao ky vong.
  const hatSen = post.charms.includes('HAT_SEN') && !pre.charms.includes('HAT_SEN');
  check(`[${vp}] max HP +${10 + (hatSen ? 30 : 0)} (Ba Tu gan bep +10${hatSen ? ' + bua HAT_SEN +30' : ''})`, post.maxHealth === pre.maxHealth + 10 + (hatSen ? 30 : 0), `${pre.maxHealth} -> ${post.maxHealth}`);
  check(`[${vp}] bang bo hoi day mau toi max moi`, post.health === post.maxHealth, `hp=${post.health}/${post.maxHealth}`);
  check(`[${vp}] snapshot dan gac co id ${guardId}`, post.bonusGuardIds.includes(guardId), JSON.stringify(post.bonusGuardIds));
  check(`[${vp}] snapshot tho co id ${repairId}`, post.bonusRepairIds.includes(repairId), JSON.stringify(post.bonusRepairIds));
  check(`[${vp}] snapshot den Chu Sau bat`, post.lampBonusActive === true);
  check(`[${vp}] snapshot Ba Tu +10 max HP`, post.healerBonusHp === 10);
  const bonusLine = seenTexts.find((t) => t.startsWith('Bonus vị trí:'));
  console.log(`[${vp}] chu noi bonus:`, JSON.stringify(bonusLine));
  check(`[${vp}] chu noi 'Bonus vị trí:' hien luc binh minh`, !!bonusLine, JSON.stringify(seenTexts.slice(0, 5)));
  if (bonusLine) {
    for (const frag of ['Gần tháp: 1 dân gác bắn nhanh +10%', 'Gần ruộng: +1 rau', 'Gần kho: 1 thợ sửa nhanh +1 HP/s', 'Gần bến: +$5', 'Quây bếp: +1 việc tốt', 'băng bó +10 máu tối đa', 'đèn sáng +10%']) {
      check(`[${vp}] chu noi co "${frag}"`, bonusLine.includes(frag), bonusLine);
    }
  }

  // 4. Chieu toi dem 2: dan gac len thap voi toc ban 7.7 (= 7.0 x 1.1).
  // Tim dung turret cua thap (theo structId) — khong lay turret dan cuu dau tien.
  const towerId = setup.structs.tower.id;
  await settle(page, 'truoc dem 2');
  await page.evaluate(() => { window.game.dayCycle.time01 = 0.50; });
  const vow2 = await waitFor(page, async () => await page.evaluate(() => !!document.querySelector('#perkDialog[open]')), 'loi khan dem 2', 40, false);
  if (vow2) {
    await page.evaluate(() => { document.querySelector('.perk-option-btn')?.click(); });
    await sleep(800);
  }
  const turret = await waitValue(page, async () => {
    const t = await page.evaluate((tid) => {
      const g = window.game;
      const tu = g.terrain.turrets.find((x) => x.structId === tid);
      return tu ? { fireRate: tu.fireRate, villager: !!tu.villager, posted: [...g.postedGuards] } : null;
    }, towerId);
    return t && t.villager && t.fireRate > 0 ? t : null;
  }, 'dan gac len thap dem 2', 20);
  console.log(`[${vp}] thap dan gac dem 2:`, JSON.stringify(turret));
  check(`[${vp}] dan gac ban nhanh 7.7 (7.0 x 1.1)`, turret && Math.abs(turret.fireRate - 7.7) < 0.01, 'fireRate=' + (turret && turret.fireRate));
  check(`[${vp}] dan gac co trong postedGuards`, turret && turret.posted.includes(guardId), JSON.stringify(turret && turret.posted));

  // 5. Tam den Chu Sau: 220 world tu den long -> sang khi bonus (231), toi khi tat bonus (210).
  const lamp = await page.evaluate(() => {
    const g = window.game;
    const d = g.terrain.delta;
    g.lanternLights.push({ x: d.village.x, y: d.village.y });
    const vx = d.village.x; const vy = d.village.y;
    const withBonus = g.isInLanternLight(vx + 220, vy);
    const far = g.isInLanternLight(vx + 235, vy);
    g.lampBonusActive = false;
    const withoutBonus = g.isInLanternLight(vx + 220, vy);
    g.lampBonusActive = true;
    return { withBonus, far, withoutBonus, lampBonusActive: g.lampBonusActive };
  });
  console.log(`[${vp}] tam den:`, JSON.stringify(lamp));
  check(`[${vp}] den +10%: 220 world van sang`, lamp.withBonus === true);
  check(`[${vp}] den +10%: 235 world toi (ngoai 231)`, lamp.far === false);
  check(`[${vp}] tat bonus: 220 world toi (chi 210)`, lamp.withoutBonus === false);

  // 6. Sua rao: chen rao tre hong 50%, do doc folkRepairProg trong 3.5s
  // (chua toi cum 25 HP) — toc do ky vong 6 HP/s (5 co ban + 1 bonus).
  const repair = await page.evaluate(() => {
    const g = window.game;
    const v = g.meta.data.village;
    const d = g.terrain.delta;
    const id = (v.nextId ?? 1000) + 1; v.nextId = id;
    const rec = { id, kind: 'TUONG_GO', x: -80, y: 140, hp: 100, maxHp: 100, level: 1, build: 'RAO' };
    v.structures.push(rec);
    const bar = g.spawnPersistentStructure(rec, d.village.x - 80, d.village.y + 140);
    if (bar) { bar.persistent = true; bar.structId = id; bar.health = Math.round(bar.maxHealth * 0.5); }
    // Cac barricade vinh vien khac ve day mau de rao moi la muc tieu thap nhat.
    for (const b of g.terrain.barricades) if (b.persistent && b !== bar) b.health = b.maxHealth;
    v.wood = 20;
    g.dayCycle.time01 = 0.20;
    const tho = v.folk.find((f) => f.role === 'THO');
    return { barMax: bar ? bar.maxHealth : null, barHealth: bar ? bar.health : null, thoId: tho ? tho.id : null, bonusRepair: [...g.bonusRepairIds] };
  });
  console.log(`[${vp}] setup sua rao:`, JSON.stringify(repair));
  const samples = [];
  for (let i = 0; i < 12; i++) {
    const s = await page.evaluate((thoId) => {
      const g = window.game;
      const bar = g.terrain.barricades.find((b) => b.persistent && b.bamboo && b.health < b.maxHealth);
      return { prog: g.folkRepairProg.get(thoId) ?? 0, health: bar ? bar.health : null, t: g.dayCycle.time01, dayLength: g.dayCycle.dayLength };
    }, repair.thoId);
    samples.push(s);
    await sleep(300);
  }
  console.log(`[${vp}] mau sua (prog/health):`, JSON.stringify(samples));
  const first = samples[0]; const last = samples[samples.length - 1];
  // Do theo GIO GAME (time01 x dayLength), khong phai giay thuc: headless chay
  // ~45% toc thuc nen do theo giay thuc chi ra ~2.7 thay vi 6.
  const gameSeconds = (last.t - first.t) * (first.dayLength ?? 240);
  const slope = gameSeconds > 0 ? (last.prog - first.prog) / gameSeconds : 0;
  console.log(`[${vp}] toc sua do duoc: ${slope.toFixed(2)} HP/s gio game (ky vong ~6 = 5 + 1 bonus)`);
  check(`[${vp}] tho sua nhanh ~6 HP/s (5 + 1 bonus), khong phai 5`, slope > 5.4 && slope < 6.6, `slope=${slope.toFixed(2)}`);
  await shot(page, `repair-${vp}`);
  await settle(page, 'cuoi P4');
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
    console.error('shot_npc_poi_bonus: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) {
    console.log(`shot_npc_poi_bonus: ${fails} FAIL`);
    process.exit(1);
  }
  console.log('shot_npc_poi_bonus: OK');
})();
