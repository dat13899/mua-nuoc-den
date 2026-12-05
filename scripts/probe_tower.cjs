// Probe Y TUONG 10 — Nang cap thap trong, trong game that.
//   1. xay thap that (THAP $150+15 go) -> cap 1, 430 tam / 24 dmg
//   2. prompt E gan thap: "NANG CAP THAP LEN CAP 2 ($120 + 8 GO)"
//   3. E nang len cap 2 (tru $/go dung) -> 490 tam / 30 dmg, co do
//   4. E nang len cap 3 (tru $/go dung) -> 550 tam / 36 dmg + xuyen + trong
//   5. E nua -> toi da, cap giu 3
//   6. ban ngay: dan thap cap 3 xuyen 1 con (WALKER sau TANK cung tia mat mau)
//   7. trong dong: vung trong (towerDrumSlows) + quai trong tam cham ~x0,85
//   8. ban dem: thap cap 3 ban + danh trong (drumPulse > 0, tieng trong)
//   9. man test: 3 cap canh nhau
// Anh: ~/workspace/pilot-previews/tower/tower-*.png
// Dung: node scripts/probe_tower.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'tower');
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
if (!chromium) { console.error('probe_tower: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
  return page.evaluate(() => window.game.state);
}

// Giet sach quai hien co (don san cho buoc do).
async function clearZombies(page) {
  await page.evaluate(() => {
    const g = window.game;
    for (const z of g.zombies) if (!z.isDead) { z.takeDamage(999999, 0); if (z.isDead) g.onZombieKilled(z); }
  });
  await sleep(500);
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
    if (!deploy) { fail('khong thay #deployBtn'); await shot(page, 'tower-0-nolobby'); throw new Error('no lobby'); }
    await page.click('#deployBtn');
    await sleep(1200);
    await waitChapterGone(page);
    await sleep(800);
    const draftOpen = await page.evaluate(() => {
      const d = document.querySelector('#framePickDialog');
      return !!d && !d.hasAttribute('hidden') && getComputedStyle(d).display !== 'none';
    });
    if (draftOpen) {
      await page.evaluate(() => { const d = document.querySelector('#framePickDialog'); const b = d && d.querySelector('button'); if (b) b.click(); });
      await sleep(1200);
    }
    if (!await page.evaluate(() => !!window.game)) { fail('window.game khong co'); throw new Error('no game'); }
    ok('vao run, window.game san sang');

    await page.evaluate(() => {
      window.__heal = setInterval(() => {
        const g = window.game;
        if (g && g.player) { g.player.maxHealth = 99999; g.player.health = 99999; g.fear = 0; }
      }, 400);
    });

    // --- Buoc 1: xay thap that (cap lang 3 -> duoc dung toi 5 thap) ---
    const built = await page.evaluate(() => {
      const g = window.game;
      g.meta.data.village.level = 3;
      g.player.cash = 2000;
      g.meta.data.village.wood = 200;
      g.village.selected = 'THAP';
      g.tryBuild();
      const t = g.terrain.turrets.find((tt) => tt.persistent);
      return t ? { x: Math.round(t.x), y: Math.round(t.y), range: t.range, damage: t.damage, lv: t.towerLevel ?? 1, cash: g.player.cash, wood: g.meta.data.village.wood } : null;
    });
    console.log('  thap vua xay:', JSON.stringify(built));
    if (!built) { fail('xay thap that bai (tryBuild khong dat thap)'); throw new Error('no tower'); }
    if (built.range === 430 && built.damage === 24 && built.lv === 1) ok('thap cap 1: 430 tam / 24 dmg (168 DPS, nhu cu)');
    else fail(`thap cap 1 sai so: ${JSON.stringify(built)}`);
    if (built.cash === 1850 && built.wood === 185) ok('xay thap tru dung $150 + 15 go');
    else fail(`xay thap tru sai: cash=${built.cash} wood=${built.wood} (muon 1850/185)`);
    await page.evaluate((b) => {
      const g = window.game;
      g.player.x = b.x + 40; g.player.y = b.y + 30;
    }, built);
    await sleep(600);
    await shot(page, 'tower-1-built');

    // --- Buoc 2-4: nang cap thap bang E (bam toi khi len cap).
    // Luu y E-priority cua game: thao duoc hoang / vuot cho (1 lan/ngay) /
    // POI gan thap an E truoc thap (thap o cuoi chuoi E theo thiet ke) —
    // prompt luon hien dung viec E sap lam, bam tiep thi toi luot thap.
    // Nhung co ca tuong tac LAP LAI (vd re da "chat roi hom nay", cau gay)
    // tra true mai neu dung sat no — nguoi choi that phai doi cho dung lech
    // sang ben kia thap; probe lam giong vay: thu 8 huong quanh thap.
    async function upgradeTo(target) {
      const offsets = [[40, 30], [-40, 30], [40, -30], [-40, -30], [0, 45], [0, -45], [45, 0], [-45, 0]];
      let presses = 0;
      for (const [dx, dy] of offsets) {
        await page.evaluate(({ b, o }) => {
          const g = window.game;
          g.player.x = b.x + o[0]; g.player.y = b.y + o[1];
        }, { b: built, o: [dx, dy] });
        await sleep(400);
        for (let i = 0; i < 3; i++) {
          const st = await page.evaluate(() => {
            const g = window.game;
            const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
            return { lv: rec ? rec.level : -1, cash: g.player.cash, wood: g.meta.data.village.wood };
          });
          if (st.lv >= target) { console.log(`  len cap ${target} sau ${presses} lan E (vi tri ${dx},${dy})`); return st; }
          await page.keyboard.press('KeyE');
          presses++;
          await sleep(500);
        }
      }
      return page.evaluate(() => {
        const g = window.game;
        const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
        return { lv: rec ? rec.level : -1, cash: g.player.cash, wood: g.meta.data.village.wood };
      });
    }
    // Dung cheo thap ra (~218 phai, ~68 len) de thap roi vao goc duoi-trai
    // man hinh (khoang 350,450) — tranh banner tren + panel phai + thanh duoi.
    async function shotTowerFromAfar(name) {
      await page.evaluate((b) => {
        const g = window.game;
        g.player.x = b.x + 218; g.player.y = b.y - 68;
      }, built);
      await sleep(700);
      await shot(page, name);
      await page.evaluate((b) => {
        const g = window.game;
        g.player.x = b.x + 40; g.player.y = b.y + 30;
      }, built);
      await sleep(400);
    }

    // Cap 2.
    const lv2 = await upgradeTo(2);
    console.log('  sau nang cap 2:', JSON.stringify(lv2));
    const t2 = await page.evaluate(() => {
      const g = window.game;
      const t = g.terrain.turrets.find((tt) => tt.persistent);
      return t ? { tlv: t.towerLevel, range: t.range, damage: t.damage } : null;
    });
    if (lv2.lv === 2 && t2 && t2.range === 490 && t2.damage === 30) ok('thap len cap 2: 490 tam / 30 dmg (210 DPS)');
    else fail(`len cap 2 sai: ${JSON.stringify({ ...lv2, ...t2 })}`);
    if (lv2.cash === 1730 && lv2.wood === 177) ok('nang cap 2 tru dung $120 + 8 go');
    else fail(`nang cap 2 tru sai: cash=${lv2.cash} wood=${lv2.wood} (muon 1730/177)`);
    await shotTowerFromAfar('tower-3-level2');

    // Cap 3.
    const lv3 = await upgradeTo(3);
    console.log('  sau nang cap 3:', JSON.stringify(lv3));
    const t3 = await page.evaluate(() => {
      const g = window.game;
      const t = g.terrain.turrets.find((tt) => tt.persistent);
      return t ? { tlv: t.towerLevel, range: t.range, damage: t.damage } : null;
    });
    if (lv3.lv === 3 && t3 && t3.range === 550 && t3.damage === 36) ok('thap len cap 3: 550 tam / 36 dmg (252 DPS) + xuyen + trong');
    else fail(`len cap 3 sai: ${JSON.stringify({ ...lv3, ...t3 })}`);
    if (lv3.cash === 1530 && lv3.wood === 165) ok('nang cap 3 tru dung $200 + 12 go');
    else fail(`nang cap 3 tru sai: cash=${lv3.cash} wood=${lv3.wood} (muon 1530/165)`);
    await shotTowerFromAfar('tower-4-level3');
    // Chup prompt toi da: nguoi choi dang dung o vi tri nang cap thanh cong
    // (cac chan 1 lan da het) — prompt hien dung "THAP SUNG CAP 3 (TOI DA)".
    await sleep(900);
    await shot(page, 'tower-5-prompt-max');

    // --- Buoc 5: E nua -> toi da ---
    const promptMax = await page.evaluate(() => window.game.towerUpgradePrompt());
    if (promptMax === 'THÁP SÚNG CẤP 3 (TỐI ĐA)') ok('prompt cap 3 hien "TỐI ĐA"');
    else fail(`prompt toi da sai: ${JSON.stringify(promptMax)}`);
    await page.keyboard.press('KeyE');
    await sleep(500);
    const still3 = await page.evaluate(() => {
      const g = window.game;
      const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
      return { lv: rec ? rec.level : -1, cash: g.player.cash, wood: g.meta.data.village.wood };
    });
    if (still3.lv === 3 && still3.cash === 1530 && still3.wood === 165) ok('E o cap toi da: khong tru them $/go, cap giu 3');
    else fail(`E toi da sai: ${JSON.stringify(still3)}`);

    // --- Buoc 6: dan thap cap 3 xuyen 1 con (ban ngay) ---
    // Giu TANK truoc + WALKER sau cung tia ban (x = thap.x + 200 / +350),
    // thap luon nham con gan nhat (TANK) nen WALKER chi mat mau nho xuyen.
    await clearZombies(page);
    const pierce = await page.evaluate((b) => {
      const g = window.game;
      const tank = g.debugSpawnZombie('TANK', 200);
      const walker = g.debugSpawnZombie('WALKER', 350);
      if (!tank || !walker) return null;
      tank.maxHealth = tank.health = 99999;
      walker.maxHealth = walker.health = 99999;
      // Giu 2 con dung yen tren cung tia ban (huong +x tu thap).
      window.__pin = setInterval(() => {
        tank.x = b.x + 200; tank.y = b.y;
        walker.x = b.x + 350; walker.y = b.y;
      }, 100);
      return { tankHp: tank.health, walkerHp: walker.health };
    }, built);
    if (!pierce) { fail('spawn TANK/WALKER that bai'); }
    else {
      console.log('  truoc khi ban:', JSON.stringify(pierce));
      const hit = await waitFor(page,
        () => {
          const g = window.game;
          const w = g.zombies.find((z) => !z.isDead && z.type === 'WALKER');
          return !!w && w.health < 99999;
        },
        10000, 'WALKER sau TANK mat mau (dan xuyen)');
      if (hit) {
        const after = await page.evaluate(() => {
          const g = window.game;
          const t = g.zombies.find((z) => !z.isDead && z.type === 'TANK');
          const w = g.zombies.find((z) => !z.isDead && z.type === 'WALKER');
          return { tankHp: t ? Math.round(t.health) : -1, walkerHp: w ? Math.round(w.health) : -1 };
        });
        console.log('  sau khi ban:', JSON.stringify(after));
        ok(`dan xuyen: TANK ${after.tankHp} HP, WALKER ${after.walkerHp} HP (ca 2 deu trung dan)`);
        await shot(page, 'tower-6-pierce');
      }
      await page.evaluate(() => { if (window.__pin) { clearInterval(window.__pin); window.__pin = null; } });
      await clearZombies(page);
    }

    // --- Buoc 7: trong dong cham quai ---
    const drumRange = await page.evaluate((b) => {
      const g = window.game;
      return {
        in300: g.towerDrumSlows(b.x + 300, b.y),
        in500: g.towerDrumSlows(b.x + 500, b.y),
        out700: g.towerDrumSlows(b.x + 700, b.y),
      };
    }, built);
    console.log('  vung trong:', JSON.stringify(drumRange));
    if (drumRange.in300 && drumRange.in500 && !drumRange.out700) ok('vung trong = tam thap cap 3 (550): trong 300/500 co, ngoai 700 khong');
    else fail(`vung trong sai: ${JSON.stringify(drumRange)}`);
    // Do toc do thuc bang spy: chan setter speedMultiplier cua quai, dem tan
    // suat gia tri envMult x 0,85. Moi truong cung cho 0,85 nhat thoi (thuy
    // trieu 0,9 - depth x 1,6 luot qua 0,85) nen doi chung phai la CUNG vi
    // tri quai, chi doi cap thap 3 (co trong) -> cap 1 (khong trong): tan
    // suat 0,85 phai sup manh khi tat trong.
    const spy = await page.evaluate(async (b) => {
      const g = window.game;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      async function freqAt(level) {
        const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
        const t = g.terrain.turrets.find((tt) => tt.persistent);
        rec.level = level; t.towerLevel = level; g.applyTowerLevelStats(t);
        const z = g.debugSpawnZombie('WALKER', 1);
        if (!z) return null;
        z.maxHealth = z.health = 99999;
        const vals = [];
        let cur = 1;
        Object.defineProperty(z, 'speedMultiplier', {
          configurable: true,
          get() { return cur; },
          set(v) { cur = v; if (vals.length < 3000) vals.push(+v.toFixed(3)); },
        });
        const pin = setInterval(() => { z.x = b.x + 300; z.y = b.y; }, 100);
        await sleep(2000);
        clearInterval(pin);
        const env = +z.envMult.toFixed(3);
        z.takeDamage(999999, 0); if (z.isDead) g.onZombieKilled(z);
        const expect = +(env * 0.85).toFixed(3);
        const hits = vals.filter((v) => Math.abs(v - expect) < 0.03).length;
        return { env, expect, frames: vals.length, hits, freq: vals.length ? +(hits / vals.length).toFixed(2) : 0 };
      }
      const lv3 = await freqAt(3);
      const lv1 = await freqAt(1);
      // Tra thap ve cap 3 cho cac buoc sau (dem).
      const rec = g.meta.data.village.structures.find((s) => s.kind === 'THAP_CANH');
      const t = g.terrain.turrets.find((tt) => tt.persistent);
      rec.level = 3; t.towerLevel = 3; g.applyTowerLevelStats(t);
      return { lv3, lv1 };
    }, built);
    console.log('  spy cap 3:', JSON.stringify(spy.lv3));
    console.log('  spy cap 1:', JSON.stringify(spy.lv1));
    if (spy.lv3 && spy.lv1 && spy.lv3.freq > 0.15 && spy.lv1.freq < 0.05 && spy.lv3.freq > spy.lv1.freq * 3) {
      ok(`trong dong: tan suat cham x0,85 trong tam: cap 3 = ${spy.lv3.freq}, cap 1 = ${spy.lv1.freq} (tat trong thi het cham)`);
    } else {
      fail(`tan suat cham khong phan biet duoc cap 3/cap 1: ${JSON.stringify(spy)}`);
    }

    // --- Buoc 8: ban dem, thap cap 3 ban + danh trong ---
    await page.evaluate(() => {
      const g = window.game;
      g.nightNumber = 0;
      g.dayCycle.time01 = 0.39;
    });
    await sleep(1200);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.515; });
    const dusk = await waitFor(page, () => window.game.nightNumber === 1, 30000, 'nightNumber=1');
    if (!dusk) fail('khong toi dem 1');
    else {
      await clearDuskDialogs(page);
      await sleep(1500);
      await clearZombies(page);
      // Dat 1 WALKER trong tam thap de thap co muc tieu + trong danh.
      await page.evaluate((b) => {
        const g = window.game;
        const z = g.debugSpawnZombie('WALKER', 300);
        if (z) { z.maxHealth = z.health = 99999; z.x = b.x + 300; z.y = b.y; }
        g.player.x = b.x + 120; g.player.y = b.y + 100;
      }, built);
      const drummed = await waitFor(page,
        () => {
          const g = window.game;
          const t = g.terrain.turrets.find((tt) => tt.persistent);
          return !!t && t.drumPulse > 0.5;
        },
        15000, 'thap cap 3 danh trong (drumPulse > 0,5)');
      if (drummed) {
        ok('ban dem: thap cap 3 danh trong khi co quai trong tam (drumPulse > 0,5)');
        await shot(page, 'tower-7-night-drum');
      }
      const firing = await page.evaluate(() => {
        const g = window.game;
        const t = g.terrain.turrets.find((tt) => tt.persistent);
        return t ? { fireCd: +t.fireCooldown.toFixed(2), range: t.range, damage: t.damage } : null;
      });
      console.log('  thap dem:', JSON.stringify(firing));
      if (firing && firing.range === 550 && firing.damage === 36) ok('ban dem thap cap 3 giu 550 tam / 36 dmg');
      else fail(`thap dem sai so: ${JSON.stringify(firing)}`);
      await clearZombies(page);
    }

    // --- Buoc 9: man test, 3 cap canh nhau (zoom 2x cho thay ro co/trong) ---
    await page.goto(base + '?test=1&spawn=obj_thap_trong_1,obj_thap_trong_2,obj_thap_trong_3', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const zb = btns.find((b) => b.textContent.startsWith('Zoom 1x'));
      if (zb) zb.click();
    });
    await sleep(800);
    await shot(page, 'tower-8-test-3-levels');
    const testCount = await page.evaluate(() => document.querySelectorAll('canvas').length);
    console.log('  man test canvas:', testCount);

    console.log(failures.length === 0 ? 'PROBE TOWER: ALL OK' : `PROBE TOWER: ${failures.length} FAIL`);
    process.exitCode = failures.length === 0 ? 0 : 1;
  } catch (e) {
    console.error('probe_tower ERROR:', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
})();
