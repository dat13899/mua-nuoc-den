// Probe live P3 farm — chan nuoi (chuong ga/vit/trau).
// Dev server + headless Chromium (theo pattern check_weapon_c_p2_live.cjs).
//
// Luong: deploy -> dat san 3 chuong (inject qua saveFarmData) -> chup chuong
// -> menu E chuong ga (CHO AN) -> goi dawnRebuild -> trung de (3 trung)
// -> BAN TRUNG (+$12) -> mua ga con o ghe giong (-$15, +1 ga)
// -> nghe 4 bua + cho an + dawn -> trau cay (meals=5) + cay 1 o LUA
// -> dem: vit keu bao dong khi zombie toi gan (icon "!" + alarming)
// -> zombie dap chuong GA (HP giam) -> HP=0 mat 1 con/10s -> SUA CHUONG (2 go)
// -> LAM THIT (1 ga -> 2 THIT_GA trong kho lang).
//
// Anh: ~/workspace/pilot-previews/farm/p3/
// Dung: node scripts/check_farm_p3_live.cjs
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'farm', 'p3');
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
  console.error('farm_p3_live: FAIL — khong tim thay playwright-core.');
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

/** Snapshot trang thai farm (chi field nguyen thuy). */
async function snap(page) {
  return page.evaluate(() => {
    const g = window.game;
    if (!g) return { noGame: true };
    const farm = g.meta?.data?.village?.farm ?? null;
    const stored = g.meta?.data?.village?.stored ?? [];
    const thit = stored.find((s) => s.id === 'THIT_GA');
    return {
      state: g.state,
      night: g.nightNumber,
      time01: +g.dayCycle.time01.toFixed(3),
      isNight: !!g.dayCycle.isNight,
      health: Math.round(g.player.health),
      cash: g.player.cash,
      wood: g.meta.data.village.wood,
      rau: g.pantry.RAU,
      trung: g.pantry.TRUNG,
      thitGa: thit ? thit.n : 0,
      farmDay: farm ? farm.farmDay : null,
      coops: farm ? farm.coops.map((c) => ({ kind: c.kind, cell: c.cell, x: Math.round(c.x), y: Math.round(c.y), count: c.count, fedDay: c.fedDay, meals: c.meals, eggs: c.eggs, hp: c.hp })) : [],
      plots: farm ? farm.plots.map((p) => ({ cell: p.cell, crop: p.crop, plantedDay: p.plantedDay })) : [],
      boats: g.livestockBoats.map((b) => ({ animal: b.animal, sold: b.sold, x: Math.round(b.x), y: Math.round(b.y) })),
      alarming: !!g.farmDuckAlarming,
      zombiesAlive: g.zombies.filter((z) => !z.isDead).length,
      framePickOpen: !!document.querySelector('#framePickDialog')?.open,
      perkOpen: !!document.querySelector('#perkDialog')?.open,
      framePickTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      framePickCards: [...document.querySelectorAll('#framePickGrid .perk-option-btn')].map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      prompt: g.promptScreen ? g.promptScreen.label : '',
      px: Math.round(g.player.x),
      py: Math.round(g.player.y),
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
 *  bam la dau tien; tra ve true khi ve PLAYING. */
async function dismissDialogs(page, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await snap(page);
    if (s.state === 'PLAYING' && !s.framePickOpen && !s.perkOpen) return true;
    // CHI bam nut khi dialog cua no DANG MO — grid giu lai nut cu cua dialog
    // da dong, bam nham khong dong duoc dialog dang mo.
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

/** Bam la dialog chuong co tieu de chua regex (khong phan biet hoa/thuong). */
async function clickCoopCard(page, re) {
  return page.evaluate((reSrc) => {
    const rx = new RegExp(reSrc, 'i');
    const btns = [...document.querySelectorAll('#framePickGrid .perk-option-btn')];
    const b = btns.find((x) => rx.test(x.textContent || ''));
    if (!b) return false;
    b.click();
    return true;
  }, re.source);
}

/** Dump vat tuong tac gan nguoi choi khi E khong mo menu (chan doan). */
async function dumpNear(page, label) {
  const r = await page.evaluate(() => {
    const g = window.game;
    const p = g.player;
    const near = (arr) => (arr || []).filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < 100).map((o) => ({ x: Math.round(o.x), y: Math.round(o.y), d: Math.round(Math.hypot(o.x - p.x, o.y - p.y)) }));
    return {
      delta: g['tryDeltaInteract'](),
      nearCoop: !!g['nearFarmCoop'](),
      dlgOpen: !!g['farmCoopDialogOpen'],
      figs: near(g.figs),
      ban: g['nearBan'] ? g['nearBan']() : -1,
      lilies: near(g.lilies),
      ducks: near(g.ducks),
      nests: near(g.nests),
      buffalo: g.buffalo ? Math.round(Math.hypot(g.buffalo.x - p.x, g.buffalo.y - p.y)) : null,
      henCoop: g.henCoop ? Math.round(Math.hypot(g.henCoop.x - p.x, g.henCoop.y - p.y)) : null,
    };
  });
  log(`${label} — dump gan: ${JSON.stringify(r)}`);
}

/** Di chuyen nguoi choi toi (x, y) + doi camera theo. */
async function tp(page, x, y) {
  await page.evaluate(({ x, y }) => {
    const g = window.game;
    g.player.x = x; g.player.y = y;
  }, { x, y });
  await sleep(700);
}

/** Dung gan ghe (ghe o tren nuoc, nguoi choi bi day khoi nuoc sau) — thu
 *  nhieu huong cho toi khi cach ghe < 190 (tam E) thi thoi. */
async function tpNearBoat(page, boat) {
  for (const [dx, dy] of [[0, 120], [0, -120], [150, 0], [-150, 0], [0, 220], [220, 0], [-220, 0], [0, -220]]) {
    await tp(page, boat.x + dx, boat.y + dy);
    const s = await snap(page);
    if (Math.hypot(s.px - boat.x, s.py - boat.y) < 190) return s;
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
    // Run moi mo san dialog chon dao (vu khi C) — chon 1 la de ve PLAYING.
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

    // --- God mode + dat san farm: 3 chuong tren o plaza 1,2,3.
    const cells = await page.evaluate(() => {
      const g = window.game;
      g.player.health = 99999; g.player.maxHealth = 99999;
      g.player.cash = 600;
      g.meta.data.village.wood = 50;
      g.pantry.RAU = 10; g.pantry.TRUNG = 0;
      const pcs = g['plazaCells']().slice(0, 4).map((c, i) => ({ x: c.x, y: c.y, cell: c.cell ?? i }));
      const farm = {
        unlocks: [], plots: [],
        coops: [
          { kind: 'GA', x: pcs[0].x, y: pcs[0].y, cell: pcs[0].cell, count: 3, fedDay: -1, meals: 0, eggs: 0, hp: 30 },
          { kind: 'VIT', x: pcs[1].x, y: pcs[1].y, cell: pcs[1].cell, count: 2, fedDay: -1, meals: 0, eggs: 0, hp: 30 },
          { kind: 'TRAU', x: pcs[2].x, y: pcs[2].y, cell: pcs[2].cell, count: 1, fedDay: -1, meals: 4, eggs: 0, hp: 30 },
        ],
        ponds: [], kitchen: null, recipes: [], farmDay: 5,
      };
      g['saveFarmData'](farm);
      g['syncFarmDuckPen']();
      return pcs;
    });
    log(`plaza cells: ${JSON.stringify(cells)}`);
    s = await snap(page);
    if (s.coops.length !== 3) fail(`dat san phai co 3 chuong, thay ${s.coops.length}`);
    const ga = () => s.coops.find((c) => c.kind === 'GA');
    const vit = () => s.coops.find((c) => c.kind === 'VIT');
    const trau = () => s.coops.find((c) => c.kind === 'TRAU');
    await tp(page, ga().x, ga().y + 60);
    await page.screenshot({ path: path.join(OUT, '01-chuong-ngay.png') });
    log(`chuong ngay — GA(${ga().x},${ga().y}) ${ga().count} ga, VIT ${vit().count} vit, TRAU ${trau().count} nghe meals=${trau().meals}`);

    // --- Menu E chuong ga: CHO AN (1 RAU).
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.framePickOpen) { fail('bam E o chuong ga ma menu khong mo'); await dumpNear(page, 'E chuong ga ngay'); }
    else log(`menu chuong ga mo: ${JSON.stringify(s.framePickCards)}`);
    await page.screenshot({ path: path.join(OUT, '02-menu-chuong-ga.png') });
    if (!await clickCoopCard(page, /CHO ĂN/)) fail('menu chuong ga thieu la CHO ĂN');
    await sleep(700);
    s = await snap(page);
    if (s.state !== 'PLAYING') fail(`chon CHO AN xong state=${s.state}, mong PLAYING`);
    if (ga().fedDay !== s.farmDay) fail(`CHO AN xong fedDay=${ga().fedDay}, mong ${s.farmDay}`);
    if (s.rau !== 9) fail(`CHO AN xong RAU=${s.rau}, mong 9`);
    log(`CHO AN xong — fedDay=${ga().fedDay} RAU=${s.rau}`);

    // --- Binh minh: ga de trung (3 ga -> 3 trung), ghe giong toi.
    await page.evaluate(() => { window.game['dawnRebuild'](); });
    await sleep(1000);
    s = await snap(page);
    log(`sau binh minh — farmDay=${s.farmDay} trung GA=${ga().eggs} ghe=${JSON.stringify(s.boats.map((b) => b.animal))}`);
    if (ga().eggs !== 3) fail(`ga de trung: mong 3 trung, thay ${ga().eggs}`);
    if (vit().eggs !== 0) fail(`vit khong cho an ma co trung (${vit().eggs})`);
    if (s.boats.length !== 3) fail(`ghe giong: mong 3 ghe, thay ${s.boats.length}`);
    await tp(page, ga().x, ga().y + 60);
    await page.screenshot({ path: path.join(OUT, '03-trung-sau-binh-minh.png') });

    // --- BAN TRUNG tai chuong: 3 trung ga x $4 = +$12.
    const cash0 = s.cash;
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    if (!s.framePickOpen) { fail('bam E lan 2 ma menu khong mo'); await dumpNear(page, 'E chuong ga lan 2'); }
    if (!await clickCoopCard(page, /BÁN TRỨNG/)) fail('menu chuong ga thieu la BÁN TRỨNG');
    await sleep(700);
    s = await snap(page);
    if (ga().eggs !== 0) fail(`BAN TRUNG xong van con ${ga().eggs} trung`);
    if (s.cash !== cash0 + 12) fail(`BAN TRUNG xong cash=${s.cash}, mong ${cash0 + 12}`);
    log(`BAN TRUNG xong — cash ${cash0} -> ${s.cash}`);

    // --- Mua ga con o ghe giong: -$15, +1 ga.
    const boatGa = s.boats.find((b) => b.animal === 'GA');
    if (!boatGa) { fail('khong co ghe GA'); }
    else {
      s = await tpNearBoat(page, boatGa);

      log(`prompt o ghe GA: "${s.prompt}"`);
      const cash1 = s.cash;
      await page.keyboard.press('KeyE'); await sleep(900);
      s = await snap(page);
      if (ga().count !== 4) fail(`mua ga con xong count=${ga().count}, mong 4`);
      if (s.cash !== cash1 - 15) fail(`mua ga con xong cash=${s.cash}, mong ${cash1 - 15}`);
      if (!s.boats.find((b) => b.animal === 'GA')?.sold) fail('ghe GA phai danh dau sold sau khi mua');
      log(`mua ga con xong — count=${ga().count} cash=${s.cash}`);
      await page.screenshot({ path: path.join(OUT, '04-ghe-giong.png') });
    }

    // --- Trau: cho an nghe (bua 5) -> binh minh -> trau cay + cay 1 o LUA.
    await tp(page, trau().x, trau().y + 60);
    await page.keyboard.press('KeyE'); await sleep(900);
    if (!await clickCoopCard(page, /CHO ĂN/)) fail('menu chuong trau thieu la CHO ĂN');
    await sleep(700);
    // Dat 1 o LUA (o plaza 4) de trau cay.
    await page.evaluate((cell) => {
      const g = window.game;
      const farm = g['farmData']();
      const pcs = g['plazaCells']();
      const pc = pcs.find((c) => (c.cell ?? -1) === cell) ?? pcs[3];
      farm.plots.push({ x: pc.x, y: pc.y, cell: pc.cell ?? 3, crop: 'LUA', plantedDay: farm.farmDay, wateredDay: -1 });
      g['saveFarmData'](farm);
    }, cells[3].cell);
    await page.evaluate(() => { window.game['dawnRebuild'](); });
    await sleep(1000);
    s = await snap(page);
    log(`sau binh minh 2 — trau meals=${trau().meals} o LUA plantedDay=${s.plots[0]?.plantedDay}`);
    if (trau().meals !== 5) fail(`nghe du 5 bua: meals=${trau().meals}, mong 5`);
    if (s.plots[0] && s.plots[0].plantedDay !== s.farmDay - 2) fail(`trau cay xong plantedDay=${s.plots[0].plantedDay}, mong ${s.farmDay - 2} (da cay 1 giai doan)`);
    if (s.plots[0] && s.plots[0].plantedDay === s.farmDay - 2) log('trau tu cay 1 o LUA — OK');

    // --- Dem: vit keu bao dong khi zombie toi gan chuong vit.
    await page.evaluate(() => {
      const g = window.game;
      g.dayCycle.time01 = 0.6;
      const farm = g['farmData']();
      const vit2 = farm.coops.find((c) => c.kind === 'VIT');
      vit2.fedDay = farm.farmDay; // vit da an hom nay -> moi keu
      g['saveFarmData'](farm);
      const z = g.spawner.spawnMinionNear(vit2.x + 100, vit2.y);
      g.zombies.push(z);
    });
    // Nhay toi dem mo chuoi dialog hoang hon (phuoc/khan/draft) -> dong het
    // truoc khi cho bao dong, khong thi game PAUSED, hook dem khong chay.
    await dismissDialogs(page, 30000);
    await tp(page, vit().x, vit().y + 130);
    s = await waitFor(page, (x) => x.alarming, 20000);
    if (!s) { fail('vit khong keu bao dong sau 20s (zombie cach chuong 100)'); s = await snap(page); }
    else log(`vit keu bao dong — alarming=true, prompt="${s.prompt}"`);
    await page.screenshot({ path: path.join(OUT, '05-vit-bao-dong-dem.png') });

    // --- Zombie dap chuong GA (HP giam), roi HP=0 -> mat 1 con/10s.
    await page.evaluate(() => {
      const g = window.game;
      const farm = g['farmData']();
      const ga2 = farm.coops.find((c) => c.kind === 'GA');
      const z = g.zombies.find((zz) => !zz.isDead);
      if (z) { z.x = ga2.x + 10; z.y = ga2.y + 10; }
      g.player.x = ga2.x; g.player.y = ga2.y + 130;
    });
    s = await waitFor(page, (x) => (x.coops.find((c) => c.kind === 'GA')?.hp ?? 30) < 30, 20000);
    if (!s) { fail('zombie khong dap chuong GA sau 20s (HP van 30)'); s = await snap(page); }
    else log(`chuong GA bi dap — HP=${ga().hp}`);
    await page.screenshot({ path: path.join(OUT, '06-chuong-bi-dap.png') });
    const countBeforeLoss = ga().count;
    await page.evaluate(() => {
      const g = window.game;
      const farm = g['farmData']();
      farm.coops.find((c) => c.kind === 'GA').hp = 0;
      g['saveFarmData'](farm);
    });
    // Mat 1 con/10 giay GAME-TIME; headless chay ~0.6x nen poll toi 40s wall.
    s = await waitFor(page, (x) => (x.coops.find((c) => c.kind === 'GA')?.count ?? 99) < countBeforeLoss, 40000);
    if (!s) { fail(`chuong vo 10s: count=${ga().count}, mong ${countBeforeLoss - 1}`); s = await snap(page); }
    else log(`chuong vo mat 1 con/10s — count ${countBeforeLoss} -> ${ga().count}`);

    // --- SUA CHUONG (2 go) qua menu E.
    await dismissDialogs(page, 15000);
    await tp(page, ga().x, ga().y + 60);
    await page.keyboard.press('KeyE'); await sleep(900);
    s = await snap(page);
    const wood0 = s.wood;
    const hpBeforeRepair = ga().hp;
    if (!s.framePickOpen) { fail('bam E chuong hong ma menu khong mo'); await dumpNear(page, 'E chuong hong dem'); }
    if (!await clickCoopCard(page, /SỬA CHUỒNG/)) fail('menu chuong hong thieu la SỬA CHUỒNG');
    await sleep(700);
    s = await snap(page);
    // Sua ve 30 HP nhung zombie dem van dap chuong nen HP co the < 30 ngay
    // sau khi sua (1 don = -5): chi can HP tang + go -2.
    if (ga().hp <= hpBeforeRepair) fail(`SUA CHUONG xong HP=${ga().hp}, mong > ${hpBeforeRepair}`);
    if (s.wood !== wood0 - 2) fail(`SUA CHUONG xong go=${s.wood}, mong ${wood0 - 2}`);
    log(`SUA CHUONG xong — HP ${hpBeforeRepair} -> ${ga().hp} go ${wood0} -> ${s.wood}`);

    // --- LAM THIT: 1 ga -> 2 THIT_GA trong kho lang.
    await dismissDialogs(page, 15000);
    await page.keyboard.press('KeyE'); await sleep(900);
    if (!await clickCoopCard(page, /LÀM THỊT/)) fail('menu chuong ga thieu la LÀM THỊT');
    await sleep(700);
    s = await snap(page);
    if (s.thitGa !== 2) fail(`LAM THIT xong THIT_GA=${s.thitGa}, mong 2`);
    log(`LAM THIT xong — THIT_GA=${s.thitGa} ga con lai=${ga().count}`);
    await page.screenshot({ path: path.join(OUT, '07-sau-lam-thit.png') });

    log('--- KET QUA ---');
    if (failures.length) { console.error(`farm_p3_live: FAIL (${failures.length} loi)`); process.exitCode = 1; }
    else console.log('farm_p3_live: PASS');
  } finally {
    await browser.close().catch(() => {});
    server.proc.kill('SIGTERM');
  }
}

main().catch((e) => { console.error('farm_p3_live: LOI', e); process.exit(1); });
