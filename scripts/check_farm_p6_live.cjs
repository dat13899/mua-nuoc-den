// Probe live P6 farm — tab Nong trai + icon trang thai + vong farm day du.
// Dev server + headless Chromium (theo pattern check_farm_p5_live.cjs).
//
// Luong: deploy -> dat san farm day du (bep + 3 chuong + 4 o ruong + 3 ao,
// unlock N0-N9) -> (5a) chan doan prompt E o bep -> mo tab NONG TRAI o
// 1280x720 + 1366x650 -> nut DAT CHO mo placeMode -> gieo lua -> tuoi rau
// -> gat lua chin -> binh minh (ga de trung) -> thu/ban trung -> thu ca
// -> nau Com ga (an buff) -> nau de ban Canh rau -> ban o sap -> dem:
// vit bao dong + zombie giam ruong + dap chuong + ca hoang -> binh minh.
//
// Anh: ~/workspace/pilot-previews/farm/p6/
// Dung: node scripts/check_farm_p6_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'farm', 'p6');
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
  console.error('farm_p6_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

/** Cong nay co dang phuc vu dung code P6 khong (kiem chuoi runtime
 *  'renderFarmTab' trong module ui.ts da serve — tranh server ro ri cua
 *  agent khac chiem cong 5260-5262 nhu AGENTS.md da canh bao). */
async function servesP6(base) {
  try {
    const r = await fetch(base + 'src/ui.ts', { signal: AbortSignal.timeout(2000) });
    if (!r.ok) return false;
    const t = await r.text();
    return t.includes('renderFarmTab');
  } catch { return false; }
}

async function startServer() {
  for (const port of [5260, 5261, 5262]) {
    const base = `http://localhost:${port}/`;
    // Neu cong da co server P6 cua minh (chay truoc) thi dung lai.
    if (await servesP6(base)) return { proc: null, base };
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      if (await servesP6(base)) { ok = true; break; }
      if (proc.exitCode !== null) break;
    }
    if (ok) return { proc, base };
    try { process.kill(-proc.pid, 'SIGTERM'); } catch { /* da chet */ }
    try { proc.kill('SIGTERM'); } catch { /* da chet */ }
  }
  throw new Error('khong khoi dong duoc vite dev server P6 (cong 5260-5262).');
}

function killServer(server) {
  if (!server.proc) return;
  try { process.kill(-server.proc.pid, 'SIGTERM'); } catch { /* da chet */ }
  try { server.proc.kill('SIGTERM'); } catch { /* da chet */ }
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

/** Snapshot trang thai farm P6. */
async function snap(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return { noGame: true };
    const farm = g.meta?.data?.village?.farm ?? null;
    const stored = g.meta?.data?.village?.stored ?? [];
    const storedOf = (id) => { const it = stored.find((s) => s.id === id); return it ? it.n : 0; };
    const folkList = document.querySelector('#folkList');
    return {
      state: g.state,
      night: g.nightNumber,
      health: Math.round(g.player.health),
      maxHealth: g.player.maxHealth,
      cash: g.player.cash,
      wood: g.meta.data.village.wood,
      gao: g.pantry.GAO,
      rau: g.pantry.RAU,
      trung: g.pantry.TRUNG,
      thitGa: storedOf('THIT_GA'),
      ca: storedOf('CA'),
      gaoStored: storedOf('GAO'),
      monCanhRau: storedOf('MON_CANH_RAU'),
      farmDay: farm ? farm.farmDay : null,
      cooked: farm ? [...(farm.cooked ?? [])] : [],
      dishSellCount: farm ? farm.dishSellCount : null,
      dishBuff: g.dishBuff ? JSON.stringify(g.dishBuff) : '',
      kitchen: farm && farm.kitchen ? { x: Math.round(farm.kitchen.x), y: Math.round(farm.kitchen.y), cell: farm.kitchen.cell } : null,
      plots: farm ? farm.plots.map((p) => ({ cell: p.cell, crop: p.crop, plantedDay: p.plantedDay, wateredDay: p.wateredDay, x: Math.round(p.x), y: Math.round(p.y) })) : [],
      coops: farm ? farm.coops.map((c) => ({ kind: c.kind, count: c.count, eggs: c.eggs, hp: c.hp, fedDay: c.fedDay, meals: c.meals, x: Math.round(c.x), y: Math.round(c.y), cell: c.cell })) : [],
      ponds: farm ? farm.ponds.map((p) => ({ cell: p.cell, fish: p.fish, count: p.count, stockedDay: p.stockedDay, fedDay: p.fedDay, scaredDay: p.scaredDay, x: Math.round(p.x), y: Math.round(p.y) })) : [],
      unlocks: farm ? [...(farm.unlocks ?? [])] : [],
      activeFarmId: g['activeFarmQuest'] ? (g['activeFarmQuest']() ? g['activeFarmQuest']().farmUnlockId : null) : null,
      farmDialogOpen: !!document.querySelector('#farmDialog')?.open,
      farmTitle: document.querySelector('#farmTitle')?.textContent ?? '',
      farmRows: [...document.querySelectorAll('#farmRows .rogue-row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220)),
      folkOpen: !!document.querySelector('#folkDialog')?.open,
      folkTabs: [...document.querySelectorAll('#folkTabs .folk-tab')].map((b) => b.textContent || ''),
      folkListText: folkList ? (folkList.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 3000) : '',
      folkListOverflowX: folkList ? folkList.scrollWidth - folkList.clientWidth : null,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      prompt: g.promptScreen ? g.promptScreen.label : '',
      px: Math.round(g.player.x),
      py: Math.round(g.player.y),
      time01: g.dayCycle ? g.dayCycle.time01 : null,
      isNight: g.dayCycle ? g.dayCycle.isNight : null,
      alarming: !!g.farmDuckAlarming,
      scaredCells: g['farmScaredCells'] ? [...g['farmScaredCells']] : [],
      trampledTonight: g['farmTrampledTonight'] ? [...g['farmTrampledTonight']] : [],
      placeMode: g['placeMode'] ? { kind: g['placeMode'].kind, farmKind: g['placeMode'].farmKind ?? null, fromCell: g['placeMode'].fromCell ?? null } : null,
      stallPos: g['stallPos'] ? { x: Math.round(g['stallPos'].x), y: Math.round(g['stallPos'].y) } : null,
      stallDist: g['stallPos'] ? Math.round(Math.hypot(g['stallPos'].x - g.player.x, g['stallPos'].y - g.player.y)) : null,
      zombiesAlive: g.zombies ? g.zombies.filter((z) => !z.isDead).length : 0,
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

/** Dong het dialog dang mo (phuoc/khan/draft hoang hon, len cap...) bang cach
 *  bam la dau tien; tra ve true khi ve PLAYING. (Copy tu P3 probe.) */
async function dismissDialogs(page, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await snap(page);
    if (s.state === 'PLAYING' && !s.framePickOpen && !s.perkOpen) return true;
    const clicked = await page.evaluate(() => {
      if (document.querySelector('#framePickDialog')?.open) {
        const f = document.querySelector('#framePickGrid .perk-option-btn');
        if (f) { f.click(); return true; }
      }
      if (document.querySelector('#perkDialog')?.open) {
        const p = document.querySelector('#perkOptionsGrid .perk-option-btn');
        if (p) { p.click(); return true; }
      }
      return false;
    });
    if (!clicked) await sleep(500);
    else await sleep(800);
  }
  return false;
}

/** Bam nut trong menu farm (dialog #farmDialog) theo ten hang + nhan nut. */
async function clickFarmRow(page, nameRe, labelRe) {
  return page.evaluate(({ nSrc, lSrc }) => {
    const nrx = new RegExp(nSrc, 'i');
    const lrx = new RegExp(lSrc, 'i');
    const rows = [...document.querySelectorAll('#farmRows .rogue-row')];
    const row = rows.find((r) => {
      if (!nrx.test(r.textContent || '')) return false;
      const b = r.querySelector('.rogue-buy');
      return !!b && lrx.test(b.textContent || '');
    });
    if (!row) return false;
    const btn = row.querySelector('.rogue-buy');
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  }, { nSrc: nameRe.source, lSrc: labelRe.source });
}

/** Bam la framePick co tieu de chua regex. */
async function clickFrameCard(page, re) {
  return page.evaluate((reSrc) => {
    const rx = new RegExp(reSrc, 'i');
    const btns = [...document.querySelectorAll('#framePickGrid .perk-option-btn')];
    const b = btns.find((x) => rx.test(x.textContent || ''));
    if (!b) return false;
    b.click();
    return true;
  }, re.source);
}

/** Dong dialog farm (nut X) neu dang mo. */
async function closeFarmDialog(page) {
  await page.evaluate(() => {
    const d = document.querySelector('#farmDialog');
    if (d?.open) document.querySelector('#closeFarmBtn')?.click();
  });
  await sleep(600);
}

/** Dong bang Dan neu dang mo. */
async function closeFolkDialog(page) {
  await page.evaluate(() => {
    const d = document.querySelector('#folkDialog');
    if (d?.open) document.querySelector('#closeFolkBtn')?.click();
  });
  await sleep(600);
}

async function tp(page, x, y) {
  await page.evaluate(({ x, y }) => {
    const g = window.game;
    g.player.x = x; g.player.y = y;
  }, { x, y });
  await sleep(700);
}

async function tpNear(page, x, y, maxDist, distFn) {
  // Offset 40 truoc: muc tieu ban kinh 56 (ao/sap) can dung < 56.
  for (const [dx, dy] of [[0, 40], [40, 0], [-40, 0], [0, -40], [0, 60], [0, -60], [60, 0], [-60, 0], [0, 100], [100, 0], [-100, 0], [0, -100]]) {
    await tp(page, x + dx, y + dy);
    const s = await snap(page);
    if (distFn(s) !== null && distFn(s) < maxDist) return s;
  }
  return snap(page);
}

/** Chan doan khi E that khong mo menu: ai nuot E? (placeMode? ao? DeltaPoi?
 *  goi truc tiep handler de phan biet "phim E khong toi game" vs "handler
 *  khong mo duoc".) Tra ve chuoi mo ta. */
async function diagnoseE(page) {
  return page.evaluate(() => {
    const g = window.game;
    const pond = g['nearestFarmPond']();
    const out = {
      placeMode: g['placeMode'] ? JSON.stringify(g['placeMode']) : null,
      px: Math.round(g.player.x), py: Math.round(g.player.y),
      boats: (g['livestockBoats'] ?? []).map((b) => ({ a: b.animal, sold: b.sold, dist: Math.round(Math.hypot(b.x - g.player.x, b.y - g.player.y)) })),
      codes: g['input'] && g['input']['codes'] ? [...g['input']['codes']] : null,
      nearPond: pond ? { cell: pond.cell, fish: pond.fish, dist: Math.round(Math.hypot(pond.x - g.player.x, pond.y - g.player.y)) } : null,
      nearPlot: g['nearFarmPlot']() ? g['nearFarmPlot']().cell : null,
      nearCoop: g['nearFarmCoop']() ? g['nearFarmCoop']().kind : null,
      nearKitchen: !!g['nearestFarmKitchen'](),
      atHearth: g['atHearth'](),
      tryDelta: g['tryDeltaInteract'](),
      state: g.state,
    };
    let direct = '';
    try {
      g['tryContextInteract']();
      direct = `farmDialog=${!!document.querySelector('#farmDialog')?.open} title="${document.querySelector('#farmTitle')?.textContent ?? ''}" framePick=${!!document.querySelector('#framePickDialog')?.open} title2="${document.querySelector('#framePickTitle')?.textContent ?? ''}"`;
    } catch (e) { direct = `ERR ${String(e).slice(0, 120)}`; }
    return JSON.stringify(out) + ' | truc tiep tryContextInteract -> ' + direct;
  });
}

async function main() {
  const server = await startServer();
  log(`server len: ${server.base}`);
  const exe = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
  const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => log(`pageerror: ${String(e).slice(0, 200)}${e.stack ? ' || ' + String(e.stack).split('\n').slice(1, 4).join(' | ') : ''}`));
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn'); await sleep(1500);
    if (!await waitChapterGone(page)) fail('chapter card khong mat sau 20s');
    let s = await snap(page);
    if (s.noGame) { fail('khong co window.game (DEV)'); return; }
    log(`vao run — state=${s.state} dem=${s.night}`);
    for (let i = 0; i < 10; i++) {
      s = await snap(page);
      if (s.state === 'PLAYING' && !s.framePickOpen) break;
      if (s.framePickOpen) {
        await page.evaluate(() => {
          const b = document.querySelector('#framePickGrid .perk-option-btn');
          if (b) b.click();
        });
      }
      await sleep(800);
    }
    s = await snap(page);
    if (s.state !== 'PLAYING') fail(`sau draft dau run state=${s.state}, mong PLAYING`);
    else log('draft dau run da dong — PLAYING');

    // --- Dat san farm DAY DU (unlock N0-N9, farmDay 5):
    // bep o0, ga o1, vit o2, trau o3, LUA chin o4, RAU non can tuoi o5,
    // OT non o6, RO lon o7, TRA non o8, LOC non o9, o trong o10; sap +400.
    const cells = await page.evaluate(() => {
      const g = window.game;
      g.player.health = 60; g.player.maxHealth = 100;
      g.player.cash = 600;
      g.meta.data.village.wood = 50;
      g.pantry.GAO = 3; g.pantry.RAU = 4; g.pantry.TRUNG = 2; g.pantry.CA = 0;
      g.meta.data.village.stored = [{ id: 'THIT_GA', n: 2 }];
      const pcs = g['plazaCells']().slice(0, 11).map((c, i) => ({ x: c.x, y: c.y, cell: c.cell ?? i }));
      const day = 5;
      const farm = {
        unlocks: ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'],
        plots: [
          { x: pcs[4].x, y: pcs[4].y, cell: pcs[4].cell, crop: 'LUA', plantedDay: day - 3, wateredDay: -1 },
          { x: pcs[5].x, y: pcs[5].y, cell: pcs[5].cell, crop: 'RAU', plantedDay: day - 1, wateredDay: day - 1 },
          { x: pcs[6].x, y: pcs[6].y, cell: pcs[6].cell, crop: 'OT', plantedDay: day, wateredDay: -1 },
          { x: pcs[10].x, y: pcs[10].y, cell: pcs[10].cell, crop: null, plantedDay: day, wateredDay: -1 },
        ],
        coops: [
          { kind: 'GA', x: pcs[1].x, y: pcs[1].y, cell: pcs[1].cell, count: 2, fedDay: day, meals: 0, eggs: 0, hp: 30 },
          { kind: 'VIT', x: pcs[2].x, y: pcs[2].y, cell: pcs[2].cell, count: 2, fedDay: day, meals: 0, eggs: 0, hp: 30 },
          { kind: 'TRAU', x: pcs[3].x, y: pcs[3].y, cell: pcs[3].cell, count: 1, fedDay: day, meals: 4, eggs: 0, hp: 30 },
        ],
        ponds: [
          { x: pcs[7].x, y: pcs[7].y, cell: pcs[7].cell, fish: 'RO', count: 5, stockedDay: day - 3, fedDay: day, scaredDay: -1 },
          { x: pcs[8].x, y: pcs[8].y, cell: pcs[8].cell, fish: 'TRA', count: 5, stockedDay: day - 1, fedDay: day - 1, scaredDay: -1 },
          { x: pcs[9].x, y: pcs[9].y, cell: pcs[9].cell, fish: 'LOC', count: 5, stockedDay: day, fedDay: day, scaredDay: -1 },
        ],
        kitchen: { x: pcs[0].x, y: pcs[0].y, cell: pcs[0].cell },
        recipes: [], cooked: [], dishSellDay: -1, dishSellCount: 0, farmDay: day,
      };
      g['saveFarmData'](farm);
      // Quest farm N0 da duoc giao luc deploy (requests) — danh dau xong
      // het de tab hien "Da xong chuoi N0-N9" (unlocks tho khong du).
      (g.requests ?? []).filter((r) => r.farmUnlockId).forEach((r) => { r.done = true; });
      // Sap: dat cach xa moi o farm (>150) de E o sap khong mo nham menu ao
      // (ao chi nhan E trong 56) — thu cac huong quanh o trau, lay huong dau
      // tien du xa; neu khong co thi giu +400 nhu P5.
      const farmPts = [...farm.plots.map((p) => ({ x: p.x, y: p.y })), ...farm.coops.map((c) => ({ x: c.x, y: c.y })), ...farm.ponds.map((p) => ({ x: p.x, y: p.y })), { x: farm.kitchen.x, y: farm.kitchen.y }];
      let stall = { x: pcs[3].x + 400, y: pcs[3].y };
      for (const [dx, dy] of [[400, 0], [400, 200], [400, -200], [-400, 0], [0, 400], [0, -400], [200, 200], [-200, -200]]) {
        const cand = { x: pcs[3].x + dx, y: pcs[3].y + dy };
        if (farmPts.every((q) => Math.hypot(q.x - cand.x, q.y - cand.y) > 150)) { stall = cand; break; }
      }
      g['stallPos'] = stall;
      return { pcs, stall };
    });
    s = await snap(page);
    if (!s.kitchen) fail('dat san: khong co bep');
    if (s.plots.length !== 4 || s.coops.length !== 3 || s.ponds.length !== 3) fail(`dat san: plots=${s.plots.length} coops=${s.coops.length} ponds=${s.ponds.length}, mong 4/3/3`);
    else log(`dat san xong — bep o${s.kitchen.cell} · 4 o ruong · 3 chuong · 3 ao · farmDay=${s.farmDay}`);

    // --- (5a) CHAN DOAN prompt E o bep: thu nhieu huong, doc ca ham rieng.
    const kDiag = await page.evaluate(() => {
      const g = window.game;
      const k = g['nearestFarmKitchen']();
      const plot = g['nearFarmPlot']();
      const coop = g['nearFarmCoop']();
      return {
        hasKitchen: !!k,
        kitchenDist: k ? Math.round(Math.hypot(k.x - g.player.x, k.y - g.player.y)) : null,
        nearPlot: plot ? plot.cell : null,
        nearCoop: coop ? coop.kind : null,
        promptLabel: g['farmKitchenPrompt'](),
        state: g.state,
        isNight: g.dayCycle.isNight,
        time01: g.dayCycle.time01,
      };
    });
    log(`chan doan bep truoc khi dung gan: ${JSON.stringify(kDiag)}`);
    let bepPromptOk = false;
    for (const [dx, dy] of [[0, 60], [60, 0], [-60, 0], [0, -60]]) {
      await tp(page, s.kitchen.x + dx, s.kitchen.y + dy);
      await sleep(1200);
      s = await snap(page);
      if (/BẾP NẤU/.test(s.prompt)) { bepPromptOk = true; break; }
    }
    if (!bepPromptOk) {
      const d2 = await page.evaluate(() => {
        const g = window.game;
        const k = g['nearestFarmKitchen']();
        return {
          hasKitchen: !!k,
          dist: k ? Math.round(Math.hypot(k.x - g.player.x, k.y - g.player.y)) : null,
          px: Math.round(g.player.x), py: Math.round(g.player.y),
          kx: k ? Math.round(k.x) : null, ky: k ? Math.round(k.y) : null,
          state: g.state, isNight: g.dayCycle.isNight,
          nearPlot: g['nearFarmPlot']() ? g['nearFarmPlot']().cell : null,
          nearCoop: g['nearFarmCoop']() ? g['nearFarmCoop']().kind : null,
          prompt: g.promptScreen ? g.promptScreen.label : '',
        };
      });
      // Prompt chi doc duoc giua khung hinh: promptScreen bi reset null
      // cuoi moi khung (game.ts ~24119) nen snap giua khung luon thay "".
      // KHONG fail o day — anh 01/05/08 chung minh prompt render dung
      // ("BEP NAU — E CHON MON", "LUA CHIN — bam E gat"...); kiem that la E
      // co mo duoc menu khong (chan duoi).
      log(`(luu y) prompt snap giua khung luon "" (artifact headless — anh 01 chung minh prompt render dung) — chan doan: ${JSON.stringify(d2)}`);
    } else log(`prompt o bep hien dung: "${s.prompt}"`);
    await page.screenshot({ path: path.join(OUT, '01-bep-prompt.png') });
    // E o bep mo menu (du menu mo duoc o P5 — kiem lai o P6). Bam kieu down
    // giu phim de doc codes/modal ngay luc nhan (phan biet guard chan phim).
    await page.keyboard.down('KeyE'); await sleep(120);
    const eMid = await page.evaluate(() => {
      const g = window.game; const inp = g['input'];
      return {
        codes: inp && inp['codes'] ? [...inp['codes']] : null,
        interactRequested: inp ? !!inp['interactRequested'] : null,
        modalOpen: inp && inp['isModalOpenCheck'] ? !!inp['isModalOpenCheck']() : null,
        state: g.state,
      };
    });
    await page.keyboard.up('KeyE'); await sleep(800);
    s = await snap(page);
    if (!s.farmDialogOpen || s.farmTitle !== 'BẾP NẤU') {
      const diag = await diagnoseE(page);
      fail(`menu bep khong mo (open=${s.farmDialogOpen} title="${s.farmTitle}" prompt="${s.prompt}") — luc nhan phim: ${JSON.stringify(eMid)} — chan doan: ${diag}`);
      s = await snap(page);
      if (!s.farmDialogOpen || s.farmTitle !== 'BẾP NẤU') { fail('goi truc tiep tryContextInteract cung khong mo duoc menu bep'); }
      else log('goi truc tiep handler mo duoc menu bep — phim E that khong toi game / bi nuot o input');
    } else log(`menu bep mo — ${s.farmRows.length} hang`);
    await page.screenshot({ path: path.join(OUT, '02-menu-bep.png') });
    await closeFarmDialog(page);

    // --- TAB NONG TRAI o 1280x720: mo bang Dan (I) -> bam tab NONG TRAI.
    await page.setViewportSize({ width: 1280, height: 720 });
    await sleep(800);
    await page.keyboard.press('KeyI'); await sleep(900);
    s = await snap(page);
    if (!s.folkOpen) fail('bam I ma bang Dan khong mo');
    if (JSON.stringify(s.folkTabs) !== JSON.stringify(['DÂN LÀNG', 'NÔNG TRẠI'])) fail(`thanh tab bang Dan = ${JSON.stringify(s.folkTabs)}, mong [DÂN LÀNG, NÔNG TRẠI]`);
    else log(`thanh tab bang Dan: ${s.folkTabs.join(' / ')}`);
    await page.evaluate(() => {
      const b = document.querySelector('#folkTabs .folk-tab[data-tab="farm"]');
      if (b) b.click();
    });
    await sleep(700);
    s = await snap(page);
    const tabNeed = ['CHÍN', 'CẦN TƯỚI', 'CÁ LỚN', 'Bếp nấu', 'Cơm gà', 'Đã xong chuỗi N0–N9', 'ĐẶT CHỖ'];
    const tabMissing = tabNeed.filter((t) => !s.folkListText.includes(t));
    if (tabMissing.length) fail(`tab Nong trai thieu: ${tabMissing.join(', ')}`);
    else log('tab Nong trai du noi dung (CHIN / CAN TUOI / CA LON / bep / mon / quest / DAT CHO)');
    if (s.folkListOverflowX !== null && s.folkListOverflowX > 1) fail(`tab Nong trai tran ngang ${s.folkListOverflowX}px o 1280x720`);
    else log(`tab Nong trai khong tran ngang o 1280x720 (overflowX=${s.folkListOverflowX})`);
    await page.screenshot({ path: path.join(OUT, '03-tab-nong-trai-1280x720.png') });
    // Nut DAT CHO trong tab (hang O ruong) -> placeMode farm/RUONG.
    const placeClicked = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#folkList .folk-poi-row')];
      const row = rows.find((r) => /Ô ruộng/.test(r.textContent || ''));
      const btn = row?.querySelector('.folk-place-btn');
      if (!btn || btn.disabled) return false;
      btn.click();
      return true;
    });
    await sleep(700);
    s = await snap(page);
    if (!placeClicked) fail('khong bam duoc nut DAT CHO hang O ruong trong tab Nong trai');
    else if (!s.placeMode || s.placeMode.kind !== 'farm' || s.placeMode.farmKind !== 'RUONG') fail(`bam DAT CHO xong placeMode=${JSON.stringify(s.placeMode)}, mong farm/RUONG`);
    else log('nut DAT CHO trong tab mo placeMode farm/RUONG — OK');
    if (s.folkOpen) fail('bam DAT CHO xong bang Dan phai dong');
    await page.evaluate(() => { window.game['exitPlaceMode'](); });
    await sleep(400);
    s = await snap(page);
    if (s.placeMode) fail(`exitPlaceMode xong placeMode van ${JSON.stringify(s.placeMode)}`);
    // Tab o 1366x650.
    await page.setViewportSize({ width: 1366, height: 650 });
    await sleep(800);
    await page.keyboard.press('KeyI'); await sleep(900);
    await page.evaluate(() => {
      const b = document.querySelector('#folkTabs .folk-tab[data-tab="farm"]');
      if (b) b.click();
    });
    await sleep(700);
    s = await snap(page);
    if (!s.folkOpen) fail('bam I lan 2 ma bang Dan khong mo');
    const tabMissing2 = tabNeed.filter((t) => !s.folkListText.includes(t));
    if (tabMissing2.length) fail(`tab Nong trai o 1366x650 thieu: ${tabMissing2.join(', ')}`);
    if (s.folkListOverflowX !== null && s.folkListOverflowX > 1) fail(`tab Nong trai tran ngang ${s.folkListOverflowX}px o 1366x650`);
    else log('tab Nong trai du noi dung + khong tran ngang o 1366x650');
    await page.screenshot({ path: path.join(OUT, '04-tab-nong-trai-1366x650.png') });
    await closeFolkDialog(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await sleep(600);

    // --- GIEO LUA vao o trong (o10) -> gia tuoi -> chin -> gat.
    const emptyPlot = s.plots.find((p) => !p.crop);
    if (!emptyPlot) fail('khong co o ruong trong de gieo');
    else {
      s = await tpNear(page, emptyPlot.x, emptyPlot.y, 80, (x) => {
        const ps = (x.plots ?? []).filter((pp) => !pp.crop);
        if (!ps.length) return null;
        return Math.round(Math.min(...ps.map((pp) => Math.hypot(pp.x - x.px, pp.y - x.py))));
      });
      await page.keyboard.press('KeyE'); await sleep(900);
      s = await snap(page);
      if (!s.framePickOpen || !/GIEO HẠT/.test(s.framePickTitle)) { const diag = await diagnoseE(page); fail(`menu gieo hat khong mo (open=${s.framePickOpen} title="${s.framePickTitle}") — chan doan: ${diag}`); s = await snap(page); }
      if (!await clickFrameCard(page, /Lúa/)) fail('menu gieo hat thieu la Lúa');
      await sleep(700);
      s = await snap(page);
      if (s.plots.find((p) => p.cell === emptyPlot.cell)?.crop !== 'LUA') fail('gieo Lua xong o van chua co LUA');
      else log(`gieo Lua vao o trong — OK (cash=${s.cash})`);
      // Gia tuoi: dat plantedDay = farmDay - 3 (chin ngay) roi gat bang E.
      await page.evaluate((cell) => {
        const g = window.game;
        const f = g['farmData']();
        f.plots.find((p) => p.cell === cell).plantedDay = f.farmDay - 3;
        g['saveFarmData'](f);
      }, emptyPlot.cell);
      await sleep(500);
      // Gat: dung tpNear de chac chan dung trong tam E (80) — tp thang co
      // the bi day ra khoi o (va cham) nhu 2 lan chay truoc.
      s = await tpNear(page, emptyPlot.x, emptyPlot.y, 80, (x) => {
        const pp = (x.plots ?? []).find((p) => p.cell === emptyPlot.cell);
        return pp ? Math.round(Math.hypot(pp.x - x.px, pp.y - x.py)) : null;
      });
      await page.screenshot({ path: path.join(OUT, '05-ruong-lua-chin.png') });
      s = await snap(page);
      if (!/LÚA CHÍN/.test(s.prompt)) log(`(luu y) prompt o lua chin = "${s.prompt}"`);
      const gao0 = s.gaoStored;
      await page.keyboard.press('KeyE'); await sleep(800);
      s = await snap(page);
      if (s.gaoStored !== gao0 + 4) fail(`gat lua xong GAO kho=${s.gaoStored}, mong ${gao0 + 4}`);
      if (s.plots.find((p) => p.cell === emptyPlot.cell)?.crop) fail('gat xong o phai tro ve trong');
      else log(`gat lua chin xong — GAO kho ${gao0} -> ${s.gaoStored} (cash=${s.cash})`);
    }

    // --- TUOI RAU (o5 can tuoi): E -> wateredDay = farmDay.
    const rauPlot = s.plots.find((p) => p.crop === 'RAU');
    if (!rauPlot) fail('khong co o RAU de tuoi');
    else {
      s = await tpNear(page, rauPlot.x, rauPlot.y, 80, (x) => {
        const pp = (x.plots ?? []).find((p) => p.cell === rauPlot.cell);
        return pp ? Math.round(Math.hypot(pp.x - x.px, pp.y - x.py)) : null;
      });
      await page.keyboard.press('KeyE'); await sleep(800);
      s = await snap(page);
      if (s.plots.find((p) => p.cell === rauPlot.cell)?.wateredDay !== s.farmDay) fail(`tuoi rau xong wateredDay=${s.plots.find((p) => p.cell === rauPlot.cell)?.wateredDay}, mong ${s.farmDay}`);
      else log(`tuoi rau xong — wateredDay = farmDay (cash=${s.cash})`);
    }

    // --- BINH MINH: ga de trung (2 ga, fedDay = farmDay) + trau du bua.
    await page.evaluate(() => { window.game['dawnRebuild'](); });
    await sleep(1000);
    s = await snap(page);
    const ga = s.coops.find((c) => c.kind === 'GA');
    if (!ga || ga.eggs !== 2) fail(`sau binh minh trung ga=${ga?.eggs}, mong 2`);
    else log(`sau binh minh — ga de 2 trung, trau meals=${s.coops.find((c) => c.kind === 'TRAU')?.meals}`);
    s = await tpNear(page, ga.x, ga.y, 70, (x) => {
      const cc = (x.coops ?? []).find((c) => c.kind === 'GA');
      return cc ? Math.round(Math.hypot(cc.x - x.px, cc.y - x.py)) : null;
    });
    await page.screenshot({ path: path.join(OUT, '06-chuong-ga-co-trung.png') });

    // --- THU TRUNG vao bep (menu chuong ga) -> TRUNG +2.
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.framePickOpen) { const diag = await diagnoseE(page); fail(`menu chuong ga khong mo — chan doan: ${diag}`); s = await snap(page); }
    await page.screenshot({ path: path.join(OUT, '07-menu-chuong-ga.png') });
    const trung0 = s.trung;
    if (!await clickFrameCard(page, /THU TRỨNG/)) fail('menu chuong ga thieu la THU TRỨNG');
    await sleep(700);
    s = await snap(page);
    if (s.trung !== trung0 + 2) fail(`thu trung xong TRUNG=${s.trung}, mong ${trung0 + 2}`);
    else log(`thu trung xong — TRUNG ${trung0} -> ${s.trung} (cash=${s.cash})`);

    // --- THU CA RO (o7 lon): E thang (khong menu) -> CA +10 vao kho.
    const roPond = s.ponds.find((p) => p.fish === 'RO');
    if (!roPond) fail('khong co ao RO de thu');
    else {
      // Ao chi nhan E trong 56 world — dung tpNear (offset 40) de chac tam.
      s = await tpNear(page, roPond.x, roPond.y, 56, (x) => {
        const pp = (x.ponds ?? []).find((p) => p.cell === roPond.cell);
        return pp ? Math.round(Math.hypot(pp.x - x.px, pp.y - x.py)) : null;
      });
      await page.screenshot({ path: path.join(OUT, '08-ao-ca-ro-lon.png') });
      s = await snap(page);
      if (!/CÁ LỚN/.test(s.prompt)) log(`(luu y) prompt o ao RO = "${s.prompt}"`);
      const ca0 = s.ca;
      await page.keyboard.press('KeyE'); await sleep(800);
      s = await snap(page);
      if (s.ca !== ca0 + 10) { const diag = await diagnoseE(page); fail(`thu ca RO xong CA kho=${s.ca}, mong ${ca0 + 10} — chan doan: ${diag}`); s = await snap(page); }
      if (s.ponds.find((p) => p.cell === roPond.cell)?.fish) fail('thu ca xong ao RO phai trong');
      else log(`thu ca RO xong — CA kho ${ca0} -> ${s.ca} (cash=${s.cash})`);
    }

    // --- NAU COM GA (an) + NAU DE BAN Canh rau o bep.
    s = await tpNear(page, s.kitchen.x, s.kitchen.y, 80, (x) => {
      const k = x.kitchen;
      return k ? Math.round(Math.hypot(k.x - x.px, k.y - x.py)) : null;
    });
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.farmDialogOpen || s.farmTitle !== 'BẾP NẤU') fail('menu bep lan 2 khong mo');
    const hp0 = s.health;
    if (!await clickFarmRow(page, /Cơm gà/, /NẤU ĂN/)) fail('khong bam duoc nut NẤU ĂN Com ga');
    await sleep(700);
    s = await snap(page);
    if (s.thitGa !== 1) fail(`nau Com ga xong THIT_GA=${s.thitGa}, mong 1`);
    if (s.health !== 100) fail(`an Com ga xong HP=${s.health}, mong 100 (60 + 40)`);
    if (s.dishBuff !== '{"damageMult":1.1}') fail(`buff Com ga = ${s.dishBuff}, mong {"damageMult":1.1}`);
    else log(`nau + an Com ga xong — HP ${hp0}->${s.health} buff=${s.dishBuff}`);
    if (!await clickFarmRow(page, /Canh rau/, /NẤU ĐỂ BÁN/)) fail('khong bam duoc nut NẤU ĐỂ BÁN Canh rau');
    await sleep(700);
    s = await snap(page);
    if (s.monCanhRau !== 1) fail(`nau de ban xong MON_CANH_RAU=${s.monCanhRau}, mong 1`);
    if (s.dishSellCount !== 1) fail(`dem nau de ban = ${s.dishSellCount}, mong 1`);
    else log('nau de ban Canh rau xong — MON_CANH_RAU=1 dem=1/3');
    await closeFarmDialog(page);

    // --- BAN O SAP: GAO + CA (tren du tru 6) + Canh rau.
    s = await tpNear(page, s.stallPos.x, s.stallPos.y, 56, (x) => x.stallDist);
    if (s.stallDist === null || s.stallDist >= 56) {
      // Sap goc xa bo qua — doi sang huong khac VANH CACH XA o farm (>150)
      // de E khong mo nham menu ao; khong doi ve gan san nhu ban cu.
      for (const off of [[400, 200], [400, -200], [-400, 0], [0, 400], [0, -400]]) {
        const moved = await page.evaluate(({ dx, dy }) => {
          const g = window.game; const pcs = g['plazaCells']();
          const c = pcs[3] ?? pcs[0];
          const f = g['farmData']();
          const pts = [...(f.plots ?? []), ...(f.coops ?? []), ...(f.ponds ?? []), f.kitchen].filter(Boolean);
          const cand = { x: c.x + dx, y: c.y + dy };
          if (!pts.every((q) => Math.hypot(q.x - cand.x, q.y - cand.y) > 150)) return null;
          g['stallPos'] = cand;
          return { sx: cand.x, sy: cand.y };
        }, { dx: off[0], dy: off[1] });
        if (!moved) continue;
        log(`doi sap ve (${off[0]},${off[1]}) roi dung gan lai`);
        s = await tpNear(page, moved.sx, moved.sy, 56, (x) => x.stallDist);
        if (s.stallDist !== null && s.stallDist < 56) break;
      }
    }
    if (s.stallDist === null || s.stallDist >= 56) fail(`dung gan sap that bai: stallDist=${s.stallDist} (can < 56)`);
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.farmDialogOpen || s.farmTitle !== 'SẠP BUÔN BÁN') fail(`menu sap khong mo (open=${s.farmDialogOpen} title="${s.farmTitle}")`);
    await page.screenshot({ path: path.join(OUT, '09-menu-sap.png') });
    const cash0 = s.cash;
    const gaoSell = s.gaoStored; // 4 lon x $4
    if (!await clickFarmRow(page, /Gạo/, /BÁN HẾT/)) fail('menu sap thieu nut BÁN HẾT Gạo');
    await sleep(700);
    s = await snap(page);
    if (s.cash !== cash0 + gaoSell * 4) fail(`ban gao xong cash=${s.cash}, mong ${cash0 + gaoSell * 4}`);
    else log(`ban ${gaoSell} gao o sap — cash ${cash0} -> ${s.cash}`);
    const cash1 = s.cash;
    // CA 10 -> chi ban 4 (du tru 6), +$40.
    if (!await clickFarmRow(page, /Thịt cá/, /BÁN HẾT/)) fail('menu sap thieu nut BÁN HẾT Thịt cá');
    await sleep(700);
    s = await snap(page);
    if (s.cash !== cash1 + 40) fail(`ban thit ca xong cash=${s.cash}, mong ${cash1 + 40} (chi ban 4/10, du tru 6)`);
    if (s.ca !== 6) fail(`ban thit ca xong CA kho=${s.ca}, mong 6 (du tru)`);
    else log(`ban thit ca o sap — cash ${cash1} -> ${s.cash}, CA con 6 (du tru)`);
    const cash2 = s.cash;
    if (!await clickFarmRow(page, /Canh rau/, /BÁN HẾT/)) fail('menu sap thieu nut BÁN HẾT Canh rau');
    await sleep(700);
    s = await snap(page);
    if (s.cash !== cash2 + 15) fail(`ban Canh rau xong cash=${s.cash}, mong ${cash2 + 15}`);
    else log(`ban Canh rau o sap — cash ${cash2} -> ${s.cash}`);
    await closeFarmDialog(page);

    // --- DEM: vit bao dong + zombie giam ruong OT + dap chuong GA + ca hoang.
    await page.evaluate(() => {
      const g = window.game;
      g.player.health = 500; g.player.maxHealth = 500;
      // Vit chi keu khi duoc cho an hom nay (fedDay === farmDay) — cho an
      // lai truoc khi sang dem (farmDay da tang sau binh minh o chan truoc).
      const f = g['farmData']();
      f.coops.find((c) => c.kind === 'VIT').fedDay = f.farmDay;
      g['saveFarmData'](f);
      g.dayCycle.time01 = 0.6;
    });
    await dismissDialogs(page, 30000);
    await sleep(1000);
    s = await snap(page);
    if (!s.isNight) log(`(luu y) sau khi set time01=0.6 isNight=${s.isNight} — van tiep tuc`);
    const vit = s.coops.find((c) => c.kind === 'VIT');
    const gaCoop = s.coops.find((c) => c.kind === 'GA');
    const otPlot = s.plots.find((p) => p.crop === 'OT');
    const traPond = s.ponds.find((p) => p.fish === 'TRA');
    await page.evaluate(({ vx, vy }) => {
      const g = window.game;
      const z = g.spawner.spawnMinionNear(vx, vy);
      g.zombies.push(z);
    }, { vx: vit.x + 100, vy: vit.y });
    s = await waitFor(page, (x) => x.alarming, 20000);
    if (!s) { fail('vit khong keu bao dong sau 20s (zombie cach chuong 100)'); s = await snap(page); }
    else log('vit keu bao dong — alarming=true');
    await page.evaluate(({ x, y }) => {
      const g = window.game;
      const z = g.zombies.find((zz) => !zz.isDead);
      if (z) { z.x = x; z.y = y; }
    }, { x: otPlot.x, y: otPlot.y });
    s = await waitFor(page, (x) => (x.plots.find((p) => p.cell === otPlot.cell)?.crop ?? null) === null, 20000);
    if (!s) { const s2 = await snap(page); fail(`zombie dung tren o OT 20s ma o van crop=${s2.plots.find((p) => p.cell === otPlot.cell)?.crop}`); s = s2; }
    else log('zombie giam nat o OT — crop ve null');
    await tp(page, vit.x, vit.y + 130);
    await page.screenshot({ path: path.join(OUT, '10-dem-vit-bao-dong.png') });
    await page.evaluate(({ x, y }) => {
      const g = window.game;
      const z = g.zombies.find((zz) => !zz.isDead);
      if (z) { z.x = x + 10; z.y = y + 10; }
      g.player.x = x; g.player.y = y + 130;
    }, { x: gaCoop.x, y: gaCoop.y });
    s = await waitFor(page, (x) => (x.coops.find((c) => c.kind === 'GA')?.hp ?? 30) < 30, 20000);
    if (!s) { fail('zombie khong dap chuong GA sau 20s (HP van 30)'); s = await snap(page); }
    else log(`chuong GA bi dap — HP=${s.coops.find((c) => c.kind === 'GA').hp}`);
    await page.screenshot({ path: path.join(OUT, '11-dem-chuong-bi-dap.png') });
    await page.evaluate(({ x, y }) => {
      const g = window.game;
      const z = g.zombies.find((zz) => !zz.isDead);
      if (z) { z.x = x + 50; z.y = y; }
    }, { x: traPond.x, y: traPond.y });
    s = await waitFor(page, (x) => x.scaredCells.includes(traPond.cell), 20000);
    if (!s) { const s2 = await snap(page); fail(`ca TRA khong hoang sau 20s (zombie cach ao 50, scaredCells=${JSON.stringify(s2.scaredCells)})`); s = s2; }
    else log(`ca TRA hoang — scaredCells=${JSON.stringify(s.scaredCells)}`);
    // Binh minh: ao hoang ghi scaredDay = farmDay moi; o OT van trong.
    await page.evaluate(() => { window.game['dawnRebuild'](); });
    await sleep(1000);
    s = await snap(page);
    const traAfter = s.ponds.find((p) => p.cell === traPond.cell);
    if (!traAfter || traAfter.scaredDay !== s.farmDay) fail(`sau binh minh ao TRA scaredDay=${traAfter?.scaredDay}, mong ${s.farmDay}`);
    else log(`sau binh minh — ao TRA scaredDay=${traAfter.scaredDay} (hom nay cho an khong tinh)`);
    if (s.plots.find((p) => p.cell === otPlot.cell)?.crop) fail('sau binh minh o OT phai van trong (da bi giam)');
    await tp(page, s.kitchen.x, s.kitchen.y + 60);
    await page.screenshot({ path: path.join(OUT, '12-sau-binh-minh.png') });

    log('--- KET QUA ---');
    if (failures.length) { console.error(`farm_p6_live: FAIL (${failures.length} loi)`); process.exitCode = 1; }
    else console.log('farm_p6_live: PASS');
  } finally {
    await browser.close().catch(() => {});
    killServer(server);
  }
}

main().catch((e) => { console.error('farm_p6_live: LOI', e); process.exit(1); });
