// Probe Y tuong 2 (mua): mua tuoi ruong, quai nuoc nhanh, nuoc dang, ca can nhanh, dem mua toi.
// Dung: node docs/art_tests/weather/probe-weather.cjs (chay tu worktree)
// Anh/log ra: docs/art_tests/weather/out/ + copy chinh ra ~/workspace/pilot-previews/weather/
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const LOG = path.join(__dirname, 'probe-weather.log');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'weather');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5273';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('probe-weather: FAIL — khong tim thay playwright-core.'); process.exit(1); }
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREV, { recursive: true });
const results = [];
const record = (name, pass, evidence) => {
  results.push({ name, pass, evidence });
  log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(evidence)}`);
};

async function main() {
  fs.writeFileSync(LOG, 'probe-weather start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    const marker = await fetch(`http://localhost:${PORT}/src/zombie.ts`, { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => '');
    if (!marker.includes('RAIN_SWIFT_TYPES')) {
      log('FAIL: server khong phuc vu code mua (nhiem cong?) — dung lai.');
      return;
    }
    log('server OK: phuc vu code mua (co RAIN_SWIFT_TYPES).');
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 300)));
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    let ok = false;
    for (let i = 0; i < 12; i++) {
      try { ok = await page.evaluate(() => !!window.game); } catch {}
      if (ok) break;
      await sleep(5000);
    }
    if (!ok) { log('no game'); return; }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);

    const ev = (fn, arg) => page.evaluate(fn, arg);
    const ensurePlaying = (time01 = 0.15) => ev((t) => {
      const g = window.game; if (!g) return;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
      g.dayCycle.time01 = t; g.dayCycle.prevDayTime = t;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
      if (g.player && !g.player.isDead) { g.player.health = 9999; g.player.fear = 0; }
    }, time01);
    const keepAlive = () => ev(() => {
      const g = window.game;
      // Chon 1 phuoc dem neu dialog phuoc dang mo (moi lan nhay toi dem
      // game doi chon phuoc — dong bang close() thi no mo lai).
      const perkBtn = document.querySelector('#perkDialog[open] .perk-option-btn');
      if (perkBtn) perkBtn.click();
      if (g.state !== 'PLAYING') {
        document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
        g.state = 'PLAYING';
      }
      if (g.player && !g.player.isDead) { g.player.health = 9999; g.player.fear = 0; }
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
    });
    const waitFor = async (fn, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        try { const r = await fn(); if (r) return r; } catch {}
        await keepAlive().catch(() => {});
        await sleep(200);
      }
      log('  timeout cho: ' + label);
      return null;
    };
    const shotPage = async (name) => {
      const p = path.join(OUT, name + '.png');
      await page.screenshot({ path: p });
      fs.copyFileSync(p, path.join(PREV, name + '.png'));
      log('  shot: ' + name);
    };
    const spawnOnLand = (type, dist = 220) => ev((a) => {
      const g = window.game;
      const z = g.debugSpawnZombie(a.type, a.dist);
      if (!z) return null;
      // Dat len dat kho gan nguoi choi (depth < 0.02) de wadeDepth = 0,
      // ti le speedMultiplier/envMult sach (khong bi max(..., 0.75)).
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const x = g.player.x + Math.cos(ang) * 150;
        const y = g.player.y + Math.sin(ang) * 150;
        if (g.terrain.delta.depthAt(x, y) < 0.02) { z.x = x; z.y = y; break; }
      }
      z.emergeTimer = 0;
      return z.id;
    }, { type, dist });
    // Do toc THAT qua currentSpeed (Zombie.update doc toc = baseSpeed *
    // speedMultiplier truoc khi reset speedMultiplier ve 1.0 o cuoi
    // update — doc speedMultiplier truc tiep sau khung hinh luon = 1.0).
    const zRatio = (id) => ev((zid) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === zid);
      if (!z) return null;
      const denom = z.baseSpeed * z.envMult;
      return {
        envMult: +z.envMult.toFixed(3), wade: +z.wadeDepth.toFixed(1),
        curSpeed: +z.currentSpeed.toFixed(1), baseSpeed: z.baseSpeed,
        ratio: denom > 0 ? +(z.currentSpeed / denom).toFixed(3) : null,
        freeze: +z.freezeTimer.toFixed(2), dead: z.isDead,
        intensity: +g.weather.intensity.toFixed(2),
      };
    }, id);
    const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

    await ensurePlaying(0.15);
    await sleep(1500);
    const wEnabled = await ev(() => window.game.lighting.weatherEnabled);
    log('weatherEnabled: ' + wEnabled);

    // ---- T1: mua xay len (force 1) + anh mua ban ngay ----
    await ev(() => window.game.weather.force(1));
    const t1 = await waitFor(async () => {
      const i = await ev(() => window.game.weather.intensity);
      return i > 0.9 ? { intensity: +i.toFixed(2) } : null;
    }, 30000, 'intensity > 0.9');
    record('T1 mua xay len intensity>0.9', !!t1, t1 ?? { intensity: await ev(() => +window.game.weather.intensity.toFixed(2)) });
    await sleep(1500);
    await shotPage('rain-day');

    // ---- T2: Kẻ Bùn nhanh hơn khi mưa (control trước: tắt mưa đo 1.0) ----
    // Control: tắt mưa, đợi intensity < 0.05 rồi đo tỉ lệ (phải ~1.0).
    await ev(() => window.game.weather.force(0));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) < 0.05, 30000, 'intensity < 0.05');
    const mudId = await spawnOnLand('MUDDY');
    await sleep(1200);
    const ratiosDry = [];
    for (let k = 0; k < 5; k++) { const r = await zRatio(mudId); if (r && !r.dead && r.wade === 0 && r.freeze === 0) ratiosDry.push(r.ratio); await sleep(300); }
    const dryMed = ratiosDry.length ? median(ratiosDry) : null;
    record('T2a Kẻ Bùn khô: mult/env ~1.0', dryMed !== null && Math.abs(dryMed - 1) < 0.06, { median: dryMed, samples: ratiosDry });
    await ev(() => window.game.weather.force(1));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) > 0.9, 30000, 'intensity > 0.9 (lan 2)');
    const ratiosWet = [];
    for (let k = 0; k < 5; k++) { const r = await zRatio(mudId); if (r && !r.dead && r.wade === 0 && r.freeze === 0) ratiosWet.push(r.ratio); await sleep(300); }
    const wetMed = ratiosWet.length ? median(ratiosWet) : null;
    record('T2b Kẻ Bùn mưa: mult/env ~1.12', wetMed !== null && Math.abs(wetMed - 1.12) < 0.06, { median: wetMed, samples: ratiosWet });

    // ---- T3: BLAZING chậm lại khi mưa (set danh xong moi lan spawn lai:
    // set danh ngau nhien 65% khi khong co cot thu loi, WALKER 65 HP co
    // the chet giua chung — spawn lai neu mat) ----
    let walkId = await spawnOnLand('WALKER');
    const setBlaze = (id) => ev((zid) => { const z = window.game.zombies.find((zz) => zz.id === zid); if (z) z.affix = 'BLAZING'; }, id);
    await setBlaze(walkId);
    await sleep(1200);
    const ratiosBlaze = [];
    let blazeRaw = null;
    for (let k = 0; k < 8; k++) {
      let r = await zRatio(walkId);
      if (!r || r.dead) {
        walkId = await spawnOnLand('WALKER');
        await setBlaze(walkId);
        await sleep(600);
        continue;
      }
      blazeRaw = r;
      if (r.wade === 0 && r.freeze === 0) ratiosBlaze.push(r.ratio);
      await sleep(300);
    }
    const blazeMed = ratiosBlaze.length ? median(ratiosBlaze) : null;
    record('T3 BLAZING mưa: mult/env ~0.85', blazeMed !== null && Math.abs(blazeMed - 0.85) < 0.06, { median: blazeMed, samples: ratiosBlaze, raw: blazeRaw });

    // ---- T4: nước dâng (rainSurge) — cho surge truot du len truoc khi do ----
    await waitFor(async () => (await ev(() => window.game.terrain.delta.rainSurge)) > 0.04, 25000, 'rainSurge > 0.04');
    const surgeOn = await ev(() => ({ surge: +window.game.terrain.delta.rainSurge.toFixed(4), waterLine: +window.game.terrain.delta.waterLine.toFixed(3), intensity: +window.game.weather.intensity.toFixed(2) }));
    record('T4a rainSurge ~0.05 khi mưa to', surgeOn.surge > 0.04 && surgeOn.surge <= 0.051, surgeOn);
    await ev(() => window.game.weather.force(0));
    await waitFor(async () => (await ev(() => window.game.terrain.delta.rainSurge)) < 0.004, 40000, 'rainSurge < 0.004');
    const surgeOff = await ev(() => ({ surge: +window.game.terrain.delta.rainSurge.toFixed(4), waterLine: +window.game.terrain.delta.waterLine.toFixed(3), intensity: +window.game.weather.intensity.toFixed(2) }));
    record('T4b rainSurge ~0 khi hết mưa', surgeOff.surge < 0.006, surgeOff);

    // ---- T5: mưa tưới ruộng ----
    const t5setup = await ev(() => {
      const g = window.game;
      const f = g.farmData();
      const day = f.farmDay ?? 0;
      const plots = [...(f.plots ?? [])];
      // Ô thử: RAU cần nước, chưa tưới hôm nay (wateredDay -1).
      plots.push({ x: g.player.x + 120, y: g.player.y + 40, cell: 900, crop: 'RAU', plantedDay: day, wateredDay: -1 });
      g.saveFarm({ ...f, plots });
      return { day, plots: plots.length };
    });
    await ev(() => window.game.weather.force(1));
    const t5 = await waitFor(async () => {
      const r = await ev(() => {
        const g = window.game;
        const f = g.farmData();
        const p = (f.plots ?? []).find((pp) => pp.cell === 900);
        return p ? { wateredDay: p.wateredDay, day: f.farmDay ?? 0, intensity: +g.weather.intensity.toFixed(2) } : null;
      });
      return r && r.wateredDay === r.day ? r : null;
    }, 30000, 'o 900 duoc tuoi (wateredDay == farmDay)');
    record('T5 mưa tưới ruộng (ô RAU wateredDay=farmDay)', !!t5, { setup: t5setup, result: t5 });
    await shotPage('rain-watered');

    // ---- T6: cá cắn nhanh hơn khi mưa ----
    const bites = await ev(() => {
      const g = window.game;
      const out = { dry: [], wet: [] };
      for (let k = 0; k < 10; k++) { g.fishing.startCast({ x: g.player.x + 100, y: g.player.y }, false, false, 0); out.dry.push(+g.fishing.cast.biteAt.toFixed(2)); }
      for (let k = 0; k < 10; k++) { g.fishing.startCast({ x: g.player.x + 100, y: g.player.y }, false, false, 1); out.wet.push(+g.fishing.cast.biteAt.toFixed(2)); }
      g.fishing.reset();
      return out;
    });
    const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    record('T6 cá cắn nhanh khi mưa (wet max<=4.2, mean wet<mean dry)', Math.max(...bites.wet) <= 4.21 && mean(bites.wet) < mean(bites.dry), { dryMean: +mean(bites.dry).toFixed(2), wetMean: +mean(bites.wet).toFixed(2), wetMax: Math.max(...bites.wet), dryMax: Math.max(...bites.dry) });

    // ---- T7: đêm mưa tối hơn + ảnh đêm ----
    await ensurePlaying(0.8);
    await ev(() => window.game.weather.force(1));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) > 0.9, 30000, 'intensity > 0.9 (dem)');
    await spawnOnLand('MUDDY');
    await spawnOnLand('DROWNED_CROC', 300);
    await sleep(1500);
    // Tat dialog phuoc dem truoc khi chup (nhay toi dem mo dialog cho
    // phuoc — neu khong tat thi anh chi thay dialog).
    await keepAlive();
    await sleep(800);
    await keepAlive();
    await sleep(500);
    await shotPage('rain-night');
    const sampleDark = async () => {
      const xs = [];
      for (let k = 0; k < 20; k++) {
        await keepAlive().catch(() => {});
        xs.push(await ev(() => window.game.lighting.ambientDarkness));
        await sleep(100);
      }
      return Math.max(...xs);
    };
    const darkWet = await sampleDark();
    await ev(() => window.game.weather.force(0));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) < 0.1, 30000, 'intensity < 0.1 (dem)');
    const darkDry = await sampleDark();
    record('T7 đêm mưa tối hơn đêm khô ~0.2', darkWet - darkDry > 0.15 && darkWet - darkDry < 0.3, { wet: +darkWet.toFixed(2), dry: +darkDry.toFixed(2), diff: +(darkWet - darkDry).toFixed(2) });

    // ---- T8: bão chiều trigger (stormDay -> crossed 0.4) ----
    await ensurePlaying(0.39);
    await ev(() => { const g = window.game; g.stormDay = g.nightNumber; g.stormActive = false; });
    const t8 = await waitFor(async () => {
      const r = await ev(() => ({ active: window.game.stormActive, intensity: +window.game.weather.intensity.toFixed(2), t: +window.game.dayCycle.time01.toFixed(2) }));
      return r.active && r.intensity > 0.5 ? r : null;
    }, 20000, 'stormActive + intensity>0.5');
    record('T8 bão chiều kích hoạt khi qua 0.4', !!t8, t8 ?? {});
    await sleep(1200);
    await shotPage('storm-banner');

    // ---- T9: hiệu năng tương đối (rAF fps khô vs mưa, cùng cảnh) ----
    const measureFps = async (seconds) => {
      const n = await ev((s) => new Promise((res) => {
        let c = 0; const t0 = performance.now();
        const tick = () => { c++; if (performance.now() - t0 < s * 1000) requestAnimationFrame(tick); else res(c / s); };
        requestAnimationFrame(tick);
      }), seconds);
      return +n.toFixed(1);
    };
    await ensurePlaying(0.15);
    await ev(() => window.game.weather.force(0));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) < 0.05, 30000, 'intensity < 0.05 (perf)');
    const fpsDry = await measureFps(5);
    await ev(() => window.game.weather.force(1));
    await waitFor(async () => (await ev(() => window.game.weather.intensity)) > 0.9, 30000, 'intensity > 0.9 (perf)');
    const fpsWet = await measureFps(5);
    record('T9 hiệu năng: fps mưa không tụt quá 25% so với khô (headless, tương đối)', fpsWet >= fpsDry * 0.75, { fpsDry, fpsWet });

    // ---- T10: codex ghi câu mưa (spawn moi — quai cu co the chet truoc do) ----
    await spawnOnLand('MUDDY');
    await sleep(500);
    const codexHasRain = await ev(() => {
      const g = window.game;
      const z = g.zombies.find((zz) => zz.type === 'MUDDY');
      return z ? String(z.config.description ?? '').includes('mưa') : false;
    });
    record('T10 codex Kẻ Bùn ghi câu mưa', codexHasRain === true, { codexHasRain });

    const passed = results.filter((r) => r.pass).length;
    log(`probe-weather: ${passed}/${results.length} PASS`);
  } catch (e) {
    log('probe-weather ERROR: ' + (e && e.stack ? e.stack : String(e)).slice(0, 2000));
  } finally {
    try { if (browser) await browser.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    process.exit(0);
  }
}
main();
