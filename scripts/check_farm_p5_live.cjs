// Probe live P5 farm — bep nau + quest N0-N9.
// Dev server + headless Chromium (theo pattern check_farm_p3_live.cjs).
//
// Luong: deploy -> dat san farm sach (bep + chuong ga + 1 o ruong trong)
// -> E o ruong trong gieo Lua -> N0 xong (done=true, mo N0) -> set dem 1
// + issueFarmQuest -> N1 duoc giao -> mo full unlock N0-N9 -> E o bep
// mo menu (du 6 mon) -> NAU AN Com ga (THIT_GA kho + GAO bep, +40 HP,
// buff +10% dmg) -> NAU DE BAN Canh rau (MON_CANH_RAU vao kho, dem 1/3)
// -> E o sap (dat xa o ruong) BAN HET Canh rau (+$15).
//
// Anh: ~/workspace/pilot-previews/farm/p5/
// Dung: node scripts/check_farm_p5_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'farm', 'p5');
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
  console.error('farm_p5_live: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function log(msg) { console.log(`  ${msg}`); }

async function startServer() {
  for (const port of [5260, 5261, 5262]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5260-5262).');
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

/** Snapshot trang thai farm P5. */
async function snap(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return { noGame: true };
    const farm = g.meta?.data?.village?.farm ?? null;
    const stored = g.meta?.data?.village?.stored ?? [];
    const storedOf = (id) => { const it = stored.find((s) => s.id === id); return it ? it.n : 0; };
    const activeFarm = g['activeFarmQuest'] ? g['activeFarmQuest']() : null;
    const quests = g['sideQuests'] ? g['sideQuests']().map((q) => ({ label: q.label, done: !!q.done })) : [];
    const rows = [...document.querySelectorAll('#farmRows .rogue-row')].map((r) => (r.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220));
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
      monCanhRau: storedOf('MON_CANH_RAU'),
      farmDay: farm ? farm.farmDay : null,
      cooked: farm ? [...(farm.cooked ?? [])] : [],
      dishSellCount: farm ? farm.dishSellCount : null,
      dishBuff: g.dishBuff ? JSON.stringify(g.dishBuff) : '',
      kitchen: farm && farm.kitchen ? { x: Math.round(farm.kitchen.x), y: Math.round(farm.kitchen.y), cell: farm.kitchen.cell } : null,
      plots: farm ? farm.plots.map((p) => ({ cell: p.cell, crop: p.crop, x: Math.round(p.x), y: Math.round(p.y) })) : [],
      coops: farm ? farm.coops.map((c) => ({ kind: c.kind, count: c.count })) : [],
      activeFarmId: activeFarm ? activeFarm.farmUnlockId : null,
      quests,
      farmDialogOpen: !!document.querySelector('#farmDialog')?.open,
      farmTitle: document.querySelector('#farmTitle')?.textContent ?? '',
      farmRows: rows,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      prompt: g.promptScreen ? g.promptScreen.label : '',
      px: Math.round(g.player.x),
      py: Math.round(g.player.y),
      stallPos: g['stallPos'] ? { x: Math.round(g['stallPos'].x), y: Math.round(g['stallPos'].y) } : null,
      stallDist: g['stallPos'] ? Math.round(Math.hypot(g['stallPos'].x - g.player.x, g['stallPos'].y - g.player.y)) : null,
      emptyPlotDist: (() => { const ps = (farm?.plots ?? []).filter((pp) => !pp.crop); if (!ps.length) return null; return Math.round(Math.min(...ps.map((pp) => Math.hypot(pp.x - g.player.x, pp.y - g.player.y)))); })(),
    };
  });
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

async function tp(page, x, y) {
  await page.evaluate(({ x, y }) => {
    const g = window.game;
    g.player.x = x; g.player.y = y;
  }, { x, y });
  await sleep(700);
}

/** Dung gan sap: diem +400 co the roi xuong nuoc (seed random) -> nguoi
 *  choi bi day khoi nuoc, xa > 56 thi E khong toi. Thu nhieu huong cho
 *  toi khi cach sap < 56 (tam E) thi thoi (nhu tpNearBoat cua P3). */
async function tpNearPlot(page, plot) {
  for (const [dx, dy] of [[0, 60], [0, -60], [60, 0], [-60, 0], [0, 100], [100, 0], [-100, 0], [0, -100]]) {
    await tp(page, plot.x + dx, plot.y + dy);
    const s = await snap(page);
    if (s.emptyPlotDist !== null && s.emptyPlotDist < 80) return s;
  }
  return snap(page);
}

async function tpNearStall(page, stall) {
  for (const [dx, dy] of [[0, 40], [0, -40], [60, 0], [-60, 0], [0, 100], [100, 0], [-100, 0], [0, -100]]) {
    await tp(page, stall.x + dx, stall.y + dy);
    const s = await snap(page);
    if (s.stallDist !== null && s.stallDist < 56) return s;
  }
  return snap(page);
}

async function main() {
  const server = await startServer();
  log(`server len: ${server.base}`);
  const exe = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
  const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => log(`pageerror: ${String(e).slice(0, 300)}`));
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn'); await sleep(1500);
    if (!await waitChapterGone(page)) fail('chapter card khong mat sau 20s');
    let s = await snap(page);
    if (s.noGame) { fail('khong co window.game (DEV)'); return; }
    log(`vao run — state=${s.state} dem=${s.night}`);
    // Draft dau run (vu khi C) — chon 1 la de ve PLAYING.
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
    // Quest farm dau run phai la N0 (giao ngay dem 0).
    if (s.activeFarmId !== 'N0') fail(`quest farm dau run = ${s.activeFarmId}, mong N0`);
    else log('quest farm dau run = N0 — OK');

    // --- God mode + dat san farm SACH: bep (o 0), chuong ga (o 1), 1 o
    // ruong trong (o 2); sap dat CACH XA o ruong 400 (keo E bi o ruong/
    // bep lan — tryVillageInteract uu tien ruong/bep truoc sap).
    const cells = await page.evaluate(() => {
      const g = window.game;
      g.player.health = 60; g.player.maxHealth = 100;
      g.player.cash = 600;
      g.meta.data.village.wood = 50;
      g.pantry.GAO = 3; g.pantry.RAU = 4; g.pantry.TRUNG = 2; g.pantry.CA = 0;
      g.meta.data.village.stored = [{ id: 'THIT_GA', n: 2 }];
      const pcs = g['plazaCells']().slice(0, 4).map((c, i) => ({ x: c.x, y: c.y, cell: c.cell ?? i }));
      const farm = {
        unlocks: [],
        plots: [{ x: pcs[2].x, y: pcs[2].y, cell: pcs[2].cell, crop: null, plantedDay: -1, wateredDay: -1 }],
        coops: [{ kind: 'GA', x: pcs[1].x, y: pcs[1].y, cell: pcs[1].cell, count: 2, fedDay: -1, meals: 0, eggs: 0, hp: 30 }],
        ponds: [], kitchen: { x: pcs[0].x, y: pcs[0].y, cell: pcs[0].cell }, recipes: [], cooked: [], dishSellDay: -1, dishSellCount: 0, farmDay: 5,
      };
      g['saveFarmData'](farm);
      g['stallPos'] = { x: pcs[3].x + 400, y: pcs[3].y };
      return pcs;
    });
    s = await snap(page);
    if (!s.kitchen) fail('dat san: khong co bep');
    if (s.activeFarmId !== 'N0') fail(`sau khi dat san quest farm = ${s.activeFarmId}, mong N0`);
    log(`dat san xong — bep o ${s.kitchen.cell} THIT_GA=${s.thitGa} GAO=${s.gao} RAU=${s.rau} sap=(${s.stallPos.x},${s.stallPos.y})`);
    await tp(page, s.kitchen.x, s.kitchen.y + 60);
    await page.screenshot({ path: path.join(OUT, '01-bep-ngay.png') });

    // --- Quest N0 -> N1: gieo Lua vao o ruong trong.
    const emptyPlot = s.plots.find((p) => !p.crop);
    if (!emptyPlot) { fail('khong co o ruong trong de gieo'); }
    else {
      s = await tpNearPlot(page, emptyPlot);
      if (s.emptyPlotDist === null || s.emptyPlotDist >= 80) fail(`dung gan o ruong that bai: emptyPlotDist=${s.emptyPlotDist} (can < 80)`);
      await page.keyboard.press('KeyE'); await sleep(900);
      s = await snap(page);
      if (!s.framePickOpen || !/GIEO HẠT/.test(s.framePickTitle)) fail(`menu gieo hat khong mo (open=${s.framePickOpen} title="${s.framePickTitle}")`);
      await page.screenshot({ path: path.join(OUT, '02-menu-gieo-hat.png') });
      if (!await clickFrameCard(page, /Lúa/)) fail('menu gieo hat thieu la Lúa');
      await sleep(700);
      s = await snap(page);
      if (s.plots.find((p) => p.cell === emptyPlot.cell)?.crop !== 'LUA') fail(`gieo xong o van crop=${s.plots.find((p) => p.cell === emptyPlot.cell)?.crop}, mong LUA`);
      // Quest xong VAN nam trong nhat ky voi done=true (giong chuoi U);
      // N1 minNight=1 nen dem 0 chua giao — set dem 1 + issue (nhu
      // re-roll moi sang trong updateDeltaCycle) roi kiem tra.
      const n0 = s.quests.find((q) => /đặt 1 ô ruộng rồi gieo lúa/.test(q.label));
      if (!n0 || !n0.done) fail(`N0 phai done=true trong nhat ky: ${JSON.stringify(s.quests)}`);
      if (s.activeFarmId !== null) fail(`dem 0 sau N0: activeFarmId=${s.activeFarmId}, mong null (N1 can dem >= 1)`);
      await page.evaluate(() => { const g = window.game; g.nightNumber = 1; g['issueFarmQuest'](); });
      await sleep(500);
      s = await snap(page);
      if (s.activeFarmId !== 'N1') fail(`dem 1 issueFarmQuest xong activeFarmId=${s.activeFarmId}, mong N1`);
      const n1 = s.quests.find((q) => /thu hoạch 1 ô rau/.test(q.label));
      if (!n1 || n1.done) fail(`nhat ky phai co N1 chua xong: ${JSON.stringify(s.quests)}`);
      log(`gieo Lua xong — N0 done, dem 1 giao N1 ("Rau lên luống")`);
      await page.screenshot({ path: path.join(OUT, '03-sau-gieo-lua.png') });
    }

    // --- Phase bep: mo full unlock N0-N9 (ghi de save, giu plots/coops/
    // kitchen/farmDay) de test du 6 mon — Com ga chi mo o N9.
    await page.evaluate(() => {
      const g = window.game;
      const f = g['farmData']();
      g['saveFarmData']({ ...f, unlocks: ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'] });
    });
    await tp(page, s.kitchen.x, s.kitchen.y + 60);
    s = await snap(page);
    if (!/BẾP NẤU/.test(s.prompt)) log(`(luu y) prompt o bep = "${s.prompt}" — co the bi prompt POI khac lan, menu E van mo duoc`);
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.farmDialogOpen || s.farmTitle !== 'BẾP NẤU') fail(`menu bep khong mo (open=${s.farmDialogOpen} title="${s.farmTitle}")`);
    if (s.farmRows.length !== 12) fail(`menu bep full unlock phai co 12 hang (6 mon x 2), thay ${s.farmRows.length}`);
    if (s.farmRows.some((r) => /🔒/.test(r))) fail(`menu bep full unlock khong duoc co hang khoa: ${JSON.stringify(s.farmRows)}`);
    log(`menu bep mo — ${s.farmRows.length} hang, khong khoa`);
    await page.screenshot({ path: path.join(OUT, '04-menu-bep.png') });

    // --- NAU AN Com ga: THIT_GA 2->1, GAO 3->2, HP 60->100, buff +10% dmg.
    const hp0 = s.health;
    if (!await clickFarmRow(page, /Cơm gà/, /NẤU ĂN/)) fail('khong bam duoc nut NẤU ĂN Com ga');
    await sleep(700);
    s = await snap(page);
    if (s.thitGa !== 1) fail(`nau Com ga xong THIT_GA=${s.thitGa}, mong 1`);
    if (s.gao !== 2) fail(`nau Com ga xong GAO=${s.gao}, mong 2`);
    if (s.health !== 100) fail(`an Com ga xong HP=${s.health}, mong 100 (60 + 40)`);
    if (s.dishBuff !== '{"damageMult":1.1}') fail(`buff Com ga = ${s.dishBuff}, mong {"damageMult":1.1}`);
    if (!s.cooked.includes('Cơm gà')) fail(`cooked khong co Com ga: ${JSON.stringify(s.cooked)}`);
    log(`nau + an Com ga xong — HP ${hp0}->${s.health} buff=${s.dishBuff} THIT_GA=${s.thitGa}`);
    await page.screenshot({ path: path.join(OUT, '05-sau-nau-com-ga.png') });

    // --- NAU DE BAN Canh rau: MON_CANH_RAU 0->1, RAU 4->2, dem 1/3.
    if (!await clickFarmRow(page, /Canh rau/, /NẤU ĐỂ BÁN/)) fail('khong bam duoc nut NẤU ĐỂ BÁN Canh rau');
    await sleep(700);
    s = await snap(page);
    if (s.monCanhRau !== 1) fail(`nau de ban xong MON_CANH_RAU=${s.monCanhRau}, mong 1`);
    if (s.rau !== 2) fail(`nau Canh rau xong RAU=${s.rau}, mong 2`);
    if (s.dishSellCount !== 1) fail(`dem nau de ban = ${s.dishSellCount}, mong 1`);
    log(`nau de ban Canh rau xong — MON_CANH_RAU=${s.monCanhRau} dem=${s.dishSellCount}`);
    await closeFarmDialog(page);
    s = await snap(page);
    if (s.state !== 'PLAYING') fail(`dong menu bep xong state=${s.state}, mong PLAYING`);

    // --- E o sap: BAN HET Canh rau (+$15).
    s = await tpNearStall(page, s.stallPos);
    if (s.stallDist === null || s.stallDist >= 56) fail(`dung gan sap that bai: stallDist=${s.stallDist} (can < 56)`);
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.farmDialogOpen || s.farmTitle !== 'SẠP BUÔN BÁN') fail(`menu sap khong mo (open=${s.farmDialogOpen} title="${s.farmTitle}")`);
    if (!s.farmRows.some((r) => /Canh rau/.test(r) && /BÁN HẾT/.test(r))) fail(`menu sap thieu hang ban Canh rau: ${JSON.stringify(s.farmRows)}`);
    await page.screenshot({ path: path.join(OUT, '06-menu-sap.png') });
    const cash0 = s.cash;
    if (!await clickFarmRow(page, /Canh rau/, /BÁN HẾT/)) fail('khong bam duoc nut BÁN HẾT Canh rau');
    await sleep(700);
    s = await snap(page);
    if (s.monCanhRau !== 0) fail(`ban xong MON_CANH_RAU=${s.monCanhRau}, mong 0`);
    if (s.cash !== cash0 + 15) fail(`ban Canh rau xong cash=${s.cash}, mong ${cash0 + 15}`);
    log(`ban Canh rau o sap xong — cash ${cash0} -> ${s.cash}`);
    await closeFarmDialog(page);

    // --- Bang Dan: 5 hang farm (ruong + 3 chuong + bep).
    const folkRows = await page.evaluate(() => {
      const g = window.game;
      return g['folkFarmRows']().map((r) => ({ kind: r.kind, name: r.name, available: r.available, status: r.status.slice(0, 60) }));
    });
    if (folkRows.length !== 5) fail(`bang Dan phai co 5 hang farm, thay ${folkRows.length}: ${JSON.stringify(folkRows)}`);
    if (!folkRows.some((r) => r.kind === 'BEP_NAU' && r.available)) fail(`hang BEP_NAU phai available (da mo N4): ${JSON.stringify(folkRows)}`);
    if (!folkRows.some((r) => r.kind === 'RUONG' && r.available)) fail(`hang RUONG phai available: ${JSON.stringify(folkRows)}`);
    log(`bang Dan farm — ${folkRows.map((r) => `${r.kind}:${r.available ? 'mo' : 'khoa'}`).join(' ')}`);

    log('--- KET QUA ---');
    if (failures.length) { console.error(`farm_p5_live: FAIL (${failures.length} loi)`); process.exitCode = 1; }
    else console.log('farm_p5_live: PASS');
  } finally {
    await browser.close().catch(() => {});
    server.proc.kill('SIGTERM');
  }
}

main().catch((e) => { console.error('farm_p5_live: LOI', e); process.exit(1); });
