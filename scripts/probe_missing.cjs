// Probe Y TUONG 11 — Nhiem vu tim nguoi mat tich (chuoi M0-M3), trong game that.
//   1. debugStartMissing() kich hoat su kien -> M0 giao, banner + cham vang minimap
//   2. toi dau vet (150) -> M0 xong, M1 giao, prompt "XEM ..." + dau "?"
//   3. E xem dau vet (60) -> M1 xong, M2 giao, cham do minimap + mui ten do
//   4. toi gan nguoi (450) -> bay quai vay 4 con spawn; lai gan luc bay con song -> "so qua", chua theo
//   5. giet het bay quai -> M2 xong, M3 giao; lai gan (40) -> FOLLOW
//   6. dan ve lang (village*0.35) -> M3 xong, thuong $60 + 20 Hon + 25 EXP + 2 viec tot + dan +6 XP
//   7. su kien 2: dat quai len nguoi mat tich -> mat (TAKEN), so +25, cooldown +4
// Anh: ~/workspace/pilot-previews/missing/missing-*.png
// Dung: node scripts/probe_missing.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'missing');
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
if (!chromium) { console.error('probe_missing: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const failures = [];
function fail(msg) { failures.push(msg); console.error(`  FAIL: ${msg}`); }
function ok(msg) { console.log(`  OK: ${msg}`); }

async function startServer() {
  for (const port of [5256, 5257, 5258]) {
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
  throw new Error('khong khoi dong duoc vite dev server.');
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

async function waitFor(page, fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await page.evaluate(fn)) return true; } catch { /* game chua san sang */ }
    await sleep(200);
  }
  fail(`het ${timeoutMs}ms cho: ${label}`);
  return false;
}

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: p });
  console.log(`  shot: ${p}`);
}

async function clearDuskDialogs(page) {
  for (let i = 0; i < 8; i++) {
    const which = await page.evaluate(() => {
      const perk = document.querySelector('#perkDialog');
      if (perk && perk.open) return 'perk';
      const fp = document.querySelector('#framePickDialog');
      if (fp && !fp.hasAttribute('hidden') && getComputedStyle(fp).display !== 'none') return 'frame';
      return '';
    });
    if (!which) break;
    await page.evaluate((w) => {
      const b = w === 'perk'
        ? document.querySelector('#perkDialog .perk-option-btn')
        : document.querySelector('#framePickDialog button');
      if (b) b.click();
    }, which);
    await sleep(1000);
  }
}

(async () => {
  const { proc, base } = await startServer();
  console.log(`server: ${base}`);
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 200)));
    await page.goto(base + '?debug=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2000);

    const deploy = await page.$('#deployBtn');
    if (!deploy) { fail('khong thay #deployBtn'); await shot(page, 'missing-0-nolobby'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    await waitChapterGone(page);
    await sleep(800);
    await clearDuskDialogs(page);
    if (!await page.evaluate(() => !!window.game)) { fail('window.game khong co'); throw new Error('no game'); }
    ok('vao run, window.game san sang');

    await page.evaluate(() => {
      window.__heal = setInterval(() => {
        const g = window.game;
        if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
      }, 400);
    });

    // --- Buoc 1: kich hoat su kien mat tich (DEV-only) ---
    const ev = await page.evaluate(() => {
      const g = window.game;
      const started = g.debugStartMissing();
      const m = g.missing;
      if (!m) return { started };
      return {
        started, folkId: m.folkId, step: m.step,
        clueX: m.clueX, clueY: m.clueY, x: m.x, y: m.y,
        place: m.place, errand: m.errand, lostItem: m.lostItem,
        quest: (g.requests.find((r) => r.missingUnlockId && !r.done) || {}).text || '',
      };
    });
    console.log('  su kien:', JSON.stringify(ev));
    if (!ev.started || !ev.quest) { fail('debugStartMissing khong kich hoat duoc su kien'); throw new Error('no event'); }
    ok(`M0 giao: ${ev.quest}`);
    if (ev.step === 0) ok('buoc hien tai M0');
    else fail(`buoc hien tai sai: step=${ev.step} (muon 0)`);
    // Tin bao phai THAY DUOC: chat mo ra 1 lan (openChat) de thay tin bao
    // (chat mac dinh thu gon + chu noi bi panel binh minh che).
    const chatShown = await page.evaluate(() => window.game.ui.chatOpen);
    if (chatShown) ok('tin bao mo chat 1 lan (thay duoc ngay)');
    else fail('tin bao khong mo chat — nguoi choi co the khong biet co nguoi mat tich');
    // H9: phu de narrator (~5-7s/cau) an tam hop chat — cho toi khi panel
    // chat that su hien tren man hinh roi moi chup (khong thi anh 1 khong
    // thay gi).
    const chatVisible = await waitFor(page, () => {
      const b = document.querySelector('#chatBox');
      if (!b) return false;
      const r = b.getBoundingClientRect();
      return getComputedStyle(b).display !== 'none' && r.height > 50 && r.width > 100;
    }, 15000, 'panel chat hien tren man hinh sau phu de');
    if (chatVisible) ok('panel chat hien tren man hinh (sau phu de narrator)');
    await sleep(500);
    await shot(page, 'missing-1-report');

    // --- Buoc 2: toi dau vet (trong 150) -> M0 xong, M1 giao ---
    await page.evaluate((e) => {
      const g = window.game;
      g.player.x = e.clueX + 40; g.player.y = e.clueY + 30;
    }, ev);
    const m0done = await waitFor(page, () => {
      const g = window.game;
      return g.missing && g.missing.step === 1;
    }, 5000, 'M0 xong khi toi dau vet');
    if (m0done) ok('M0 xong khi toi trong 150 cua dau vet, M1 giao');
    const prompt = await page.evaluate(() => {
      const g = window.game;
      return { cluePrompt: g.missingCluePrompt(), tryClue: g.tryMissingClue.toString().includes('step !== 1') };
    });
    if (prompt.cluePrompt && prompt.cluePrompt.includes('XEM')) ok(`prompt xem dau vet hien: "${prompt.cluePrompt}"`);
    else fail(`prompt xem dau vet sai: ${JSON.stringify(prompt)}`);
    await sleep(400);
    await shot(page, 'missing-2-clue');

    // --- Buoc 3: E xem dau vet -> M1 xong, M2 giao (cham do + mui ten do) ---
    await page.keyboard.press('KeyE');
    await sleep(600);
    const m1 = await page.evaluate(() => {
      const g = window.game;
      const m = g.missing;
      const q = g.requests.find((r) => r.missingUnlockId && !r.done);
      return m ? { step: m.step, clueFound: m.clueFound, quest: q ? q.text : '' } : null;
    });
    console.log('  sau E xem dau vet:', JSON.stringify(m1));
    if (m1 && m1.step === 2 && m1.clueFound) ok('M1 xong sau E xem dau vet, M2 giao');
    else fail(`M1 khong xong: ${JSON.stringify(m1)}`);
    if (m1 && /Giết hết/.test(m1.quest)) ok('M2: giet het quai vay');
    else fail(`text M2 sai: ${m1 ? m1.quest : 'null'}`);

    // --- Buoc 4: toi gan nguoi (trong 450) -> bay quai vay spawn ---
    await page.evaluate((e) => {
      const g = window.game;
      g.player.x = e.x + 300; g.player.y = e.y + 100;
    }, ev);
    const ambush = await waitFor(page, () => {
      const g = window.game;
      return g.missing && g.missing.ambushSpawned && g.missing.ambush.length >= 4;
    }, 5000, 'bay quai vay spawn');
    if (ambush) {
      const n = await page.evaluate(() => window.game.missing.ambush.length);
      ok(`bay quai vay spawn: ${n} con`);
    }
    // Lai gan luc bay con song -> chua theo, chi hien "so qua".
    await page.evaluate((e) => {
      const g = window.game;
      g.player.x = e.x + 80; g.player.y = e.y + 40;
    }, ev);
    await sleep(1500);
    const scared = await page.evaluate(() => {
      const g = window.game;
      return g.missing ? { state: g.missing.state, step: g.missing.step } : null;
    });
    if (scared && scared.state === 'LOST' && scared.step === 2) ok('lai gan luc bay con song: chua theo (LOST, M2)');
    else fail(`nguoi mat tich theo som hoac da mat: ${JSON.stringify(scared)}`);
    if (!scared) throw new Error('su kien mat giua chung (nguoi mat tich bien mat)');
    await shot(page, 'missing-3-ambush');

    // --- Buoc 5: giet het bay quai -> M2 xong, M3 giao ---
    await page.evaluate(() => {
      const g = window.game;
      for (const z of [...g.missing.ambush]) {
        if (!z.isDead) { z.takeDamage(999999, 0); if (z.isDead) g.onZombieKilled(z); }
      }
    });
    const m2done = await waitFor(page, () => {
      const g = window.game;
      return g.missing && g.missing.step === 3;
    }, 5000, 'M2 xong sau khi giet het bay');
    if (m2done) ok('M2 xong sau khi giet het bay quai, M3 giao');
    else fail('M2 khong xong sau khi giet het bay');
    // Snapshot thuong SAU khi giet bay (loot 4 con walker +$20/+4 Hon se
    // khong lan vao thuong cuu — probe cu chup truoc khi giet nen do sai).
    const before = await page.evaluate(() => {
      const g = window.game;
      return { cash: g.player.cash, hon: g.meta.data.meta.hon, deeds: g.deeds };
    });

    // --- Buoc 6: lai gan (40) -> FOLLOW; dan ve lang ---
    await page.evaluate((e) => {
      const g = window.game;
      g.player.x = e.x + 30; g.player.y = e.y + 10;
    }, ev);
    const follow = await waitFor(page, () => {
      const g = window.game;
      return g.missing && g.missing.state === 'FOLLOW';
    }, 5000, 'nguoi mat tich theo ve');
    if (follow) ok('nguoi mat tich theo ve (FOLLOW)');
    else fail('nguoi mat tich khong theo');
    await sleep(400);
    await shot(page, 'missing-4-follow');
    // Dan ve lang bang cach nhay tung doan ve phia lang (tranh ket nuoc).
    const village = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      return { x: v.x, y: v.y, r: v.r };
    });
    let rescued = false;
    // Chup cash khi nguoi mat tich da gan lang (<300) — loot tien roi cua
    // bay quai o ngoai dong khong lan vao thuong cuu (probe cu chup som
    // nen do +$95 thay vi +$60).
    let cashBefore = null;
    for (let hop = 0; hop < 12 && !rescued; hop++) {
      const st = await page.evaluate((v) => {
        const g = window.game;
        const m = g.missing;
        if (!m) return { done: true };
        // Nhay nguoi choi ve phia lang, cach nguoi mat tich ~120 (de ho di theo).
        const dx = v.x - m.x; const dy = v.y - m.y;
        const d = Math.hypot(dx, dy);
        const step = Math.min(d, 150);
        g.player.x = m.x + (dx / d) * step;
        g.player.y = m.y + (dy / d) * step;
        return { done: false, dist: Math.round(d), state: m.state, cash: g.player.cash };
      }, village);
      if (st.done) { rescued = true; break; }
      if (cashBefore === null && st.dist < 300) cashBefore = st.cash;
      await sleep(1200);
      rescued = await page.evaluate(() => !window.game.missing);
    }
    if (rescued) ok('M3 xong: dan ve toi san lang');
    else fail('dan ve lang khong xong sau 12 nhay');
    const after = await page.evaluate(() => {
      const g = window.game;
      return { cash: g.player.cash, hon: g.meta.data.meta.hon, deeds: g.deeds };
    });
    console.log('  truoc/sau cuu:', JSON.stringify(before), '->', JSON.stringify(after));
    const cashDelta = cashBefore !== null ? after.cash - cashBefore : after.cash - before.cash;
    // Thuong $ chinh xac 60 da khoa bang hang MISSING_REWARD_CASH trong
    // check_missing; o day chi khang dinh thuong da trao (>= 60) vi cho
    // Muc tha do / loot roi tren duong dan ve co the cong them vai $.
    if (cashDelta >= 60) ok(`thuong +$60 (do duoc +$${cashDelta}, gom loot tren duong)`);
    else fail(`thuong $ sai: +${cashDelta} (muon >= 60)`);
    if (after.hon - before.hon === 20) ok('thuong +20 Hon');
    else fail(`thuong Hon sai: +${after.hon - before.hon} (muon +20)`);
    if (after.deeds - before.deeds === 2) ok('thuong +2 viec tot');
    else fail(`thuong viec tot sai: +${after.deeds - before.deeds} (muon +2)`);
    await sleep(500);
    await shot(page, 'missing-5-rescued');

    // --- Buoc 7: su kien 2 — quai cham vao nguoi mat tich -> mat (TAKEN) ---
    const ev2 = await page.evaluate(() => {
      const g = window.game;
      const started = g.debugStartMissing();
      const m = g.missing;
      return started && m ? { folkId: m.folkId, x: m.x, y: m.y, step: m.step } : null;
    });
    if (!ev2) { fail('su kien 2 khong kich hoat duoc'); throw new Error('no event 2'); }
    ok('su kien 2 kich hoat duoc (lap lai sau khi cuu xong)');
    // Tat vong heal (no set fear = 0 moi 400ms — se xoa +25 so truoc khi doc).
    await page.evaluate(() => { clearInterval(window.__heal); });
    const fearBefore = await page.evaluate(() => window.game.fear);
    await page.evaluate((e) => {
      const g = window.game;
      // Dat 1 con quai len dung nguoi mat tich (bay quai chua spawn — nguoi choi o xa).
      const z = g.debugSpawnZombie('WALKER', 260);
      if (z) { z.x = e.x + 10; z.y = e.y + 10; z.emergeTimer = 0; }
      g.player.x = e.x + 500; g.player.y = e.y + 500;
    }, ev2);
    const taken = await waitFor(page, () => {
      const g = window.game;
      return !g.missing;
    }, 5000, 'nguoi mat tich mat sau khi quai cham vao');
    if (taken) ok('quai cham vao (30) -> su kien ket thuc');
    const death = await page.evaluate((e) => {
      const g = window.game;
      const body = g.folkVillager(e.folkId);
      return { bodyState: body ? body.state : 'none', fear: Math.round(g.fear) };
    }, ev2);
    if (death.bodyState === 'TAKEN') ok('body dan chuyen sang TAKEN (mat that, chi theo run)');
    else fail(`body khong TAKEN: ${death.bodyState}`);
    if (death.fear >= fearBefore + 20) ok(`so +25 (truoc ${Math.round(fearBefore)} -> sau ${death.fear})`);
    else fail(`so khong tang du: truoc ${Math.round(fearBefore)} sau ${death.fear}`);
    await shot(page, 'missing-6-death');

    console.log(failures.length === 0 ? 'probe_missing: ALL OK' : `probe_missing: ${failures.length} FAIL`);
    if (failures.length) process.exitCode = 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})().catch((e) => { console.error('probe_missing: LOI', e); process.exit(1); });
