// Probe co che dac biet 10 loai zombie 17-26 (nhanh zombie-mechanics-17-26).
// Dung: node docs/art_tests/zombie-mech/probe.cjs (chay tu worktree)
// Anh/log ra: docs/art_tests/zombie-mech/out/ + copy chinh ra ~/workspace/pilot-previews/zombie-mech/
// Moi test: spawn bang window.game.debugSpawnZombie, doc trang thai truc tiep tu window.game.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const LOG = path.join(__dirname, 'probe.log');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'zombie-mech');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5270';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('probe: FAIL — khong tim thay playwright-core.'); process.exit(1); }
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREV, { recursive: true });
const results = [];
const record = (name, pass, evidence) => {
  results.push({ name, pass, evidence });
  log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(evidence)}`);
};

async function main() {
  fs.writeFileSync(LOG, 'probe start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    const marker = await fetch(`http://localhost:${PORT}/src/audio.ts`, { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => '');
    if (!marker.includes('playScream')) {
      log('FAIL: server khong phuc vu code zombie-mech (nhiem cong?) — dung lai.');
      return;
    }
    log('server OK: phuc vu code zombie-mech (co playScream).');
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
    // Resume dung cach (dong dialog tam dung bang returnValue 'resume') roi
    // moi set PLAYING. KHONG nhay sang dem: nhay time01 sang 0,75 mo dialog
    // perk dau dem -> game PAUSED, moi co che dung yen (debug3). Probe chay
    // ban ngay (co che khong phu thuoc dem); reset ve sang (0,15) moi test.
    const ensurePlaying = () => page.evaluate(() => {
      const g = window.game; if (!g) return;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
      g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000; // tach cho Muc ra khoi vung test
    });
    await ensurePlaying();
    await sleep(2000);
    await ensurePlaying();
    await sleep(1000);

    // ---- helpers (chay trong page) ----
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const clearAll = async () => {
      await ensurePlaying();
      await ev(() => {
        const g = window.game;
        g.zombies.length = 0; g.shockwaves.length = 0; g.mudGlobs.length = 0;
        // Reset chet: neu nguoi choi chet o test truoc (isDead=true, GAME_OVER)
        // thi zombie khong update nua, test sau chet theo — phai hoi sinh.
        g.player.isDead = false; g.player.health = g.player.maxHealth; g.player.armor = 0; g.player.stunTimer = 0;
        g.blindTimer = 0;
      });
    };
    const playerPos = () => ev(() => ({ x: window.game.player.x, y: window.game.player.y, hp: window.game.player.health }));
    // Dat zombie o goc co LOS ve nguoi choi (thu 8 huong, lay huong dau tien co LOS).
    const placeWithLOS = (id, dist) => ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (!z) return null;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const x = g.player.x + Math.cos(ang) * a.dist;
        const y = g.player.y + Math.sin(ang) * a.dist;
        if (g.terrain.checkLineOfSight(g.player.x, g.player.y, x, y)) {
          z.x = x; z.y = y; return { x, y, ang };
        }
      }
      z.x = g.player.x + a.dist; z.y = g.player.y; return { x: z.x, y: z.y, ang: 0 };
    }, { id, dist });
    const zState = (id) => ev((zid) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === zid);
      if (!z) return null;
      return { id: z.id, type: z.type, x: Math.round(z.x), y: Math.round(z.y), hp: Math.round(z.health), maxHp: z.maxHealth, angle: +z.angle.toFixed(2), v3Mode: z.v3Mode, v3Cooldown: +z.v3Cooldown.toFixed(1), leechDrained: z.leechDrained, disguised: z.disguised, shieldHp: z.shieldHp, rageTimer: +z.rageTimer.toFixed(1), baseSpeed: z.baseSpeed, curSpeed: +z.currentSpeed.toFixed(1), isDead: z.isDead };
    }, id);
    const spawn = (type, dist) => ev((a) => {
      const g = window.game;
      const z = g.debugSpawnZombie(a.type, a.dist);
      return z ? z.id : null;
    }, { type, dist });
    const waitFor = async (fn, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        try { const r = await fn(); if (r) return r; } catch {}
        // Giua chung game co the tu pause (dialog) — resume lai + tach cho ra.
        await ev(() => {
          const g = window.game;
          if (g.state !== 'PLAYING') {
            document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
            g.state = 'PLAYING';
          }
          g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
        }).catch(() => {});
        await sleep(150);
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
    // Crop scene canvas quanh 1 diem the gioi (nguoi choi o giua scene, 1 scene px = 1 don vi).
    const cropAt = async (name, wx, wy, size = 240) => {
      const data = await page.evaluate((a) => {
        const g = window.game; const sc = g.glCompositor.sceneCanvas;
        const cx = Math.floor(sc.width / 2 + (a.wx - g.player.x) - a.s / 2);
        const cy = Math.floor(sc.height / 2 + (a.wy - g.player.y) - a.s / 2);
        const c = document.createElement('canvas');
        c.width = a.s * 3; c.height = a.s * 3;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, cx, cy, a.s, a.s, 0, 0, a.s * 3, a.s * 3);
        return c.toDataURL('image/png');
      }, { wx, wy, s: size });
      const p = path.join(OUT, name + '.png');
      fs.writeFileSync(p, Buffer.from(data.split(',')[1], 'base64'));
      fs.copyFileSync(p, path.join(PREV, name + '.png'));
      log('  shot: ' + name);
    };
    const damageZombie = (id, dmg, hitAngle) => ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (!z) return null;
      const before = z.health;
      z.takeDamage(a.dmg, a.hitAngle);
      return { before: Math.round(before), after: Math.round(z.health), shieldHp: z.shieldHp };
    }, { id, dmg, hitAngle });
    const countType = (type) => ev((t) => window.game.zombies.filter((z) => z.type === t && !z.isDead).length, type);

    // ZombieType la string enum (WALKER = 'WALKER', LEECHER = 'LEECHER', ...).
    const TYPE = { WALKER: 'WALKER', LEECHER: 'LEECHER', SLAMMER: 'SLAMMER', BLINDER: 'BLINDER', SCREAMER: 'SCREAMER', MENDER: 'MENDER', BLOATER: 'BLOATER', SHIELDER: 'SHIELDER', DRUMMER: 'DRUMMER', SHELLBACK: 'SHELLBACK', MIMIC: 'MIMIC' };
    log('TYPE map: ' + JSON.stringify(TYPE));

    // ============ 1. LEECHER — bam + hut mau ============
    await clearAll();
    let lid = await spawn(TYPE.LEECHER, 30);
    let attached = await waitFor(async () => { const s = await zState(lid); return s && s.v3Mode === 1 ? s : null; }, 6000, 'leecher bam');
    let hp0 = (await playerPos()).hp;
    await sleep(2300);
    let hp1 = (await playerPos()).hp;
    let ls = await zState(lid);
    let detached = false;
    if (attached) {
      const p = await playerPos();
      const ang = Math.atan2(ls.y - p.y, ls.x - p.x);
      await damageZombie(lid, 10, ang);
      await sleep(300);
      const s2 = await zState(lid);
      detached = !!s2 && s2.v3Mode === 0;
    }
    record('LEECHER bam + hut mau', !!attached && hp0 - hp1 >= 6 && (ls ? ls.leechDrained >= 6 : false) && detached,
      { attached: !!attached, hp0, hp1, drained: hp0 - hp1, leechDrained: ls?.leechDrained, detached });

    // ============ 2. SLAMMER — song xung kich ============
    await clearAll();
    let sid = await spawn(TYPE.SLAMMER, 100);
    await placeWithLOS(sid, 100);
    let windup = await waitFor(async () => { const s = await zState(sid); return s && s.v3Mode === 1 ? s : null; }, 8000, 'slammer giơ tay');
    if (windup) await cropAt('slammer-windup', windup.x, windup.y);
    let wave = await waitFor(async () => ev(() => window.game.shockwaves.length > 0 ? { n: window.game.shockwaves.length, r: Math.round(window.game.shockwaves[0].radius), dmg: window.game.shockwaves[0].damage } : null), 6000, 'song xung kich xuat hien');
    let waveGrew = null;
    if (wave) {
      await sleep(400);
      waveGrew = await ev(() => window.game.shockwaves.length > 0 ? Math.round(window.game.shockwaves[0].radius) : 260);
      const w = await zState(sid);
      if (w) await cropAt('slammer-wave', w.x, w.y);
    }
    record('SLAMMER song xung kich', !!windup && !!wave && waveGrew !== null && waveGrew > wave.r,
      { windup: !!windup, wave, radiusAfter400ms: waveGrew });

    // ============ 3. BLINDER — bun mo mat ============
    await clearAll();
    let bid = await spawn(TYPE.BLINDER, 200);
    await placeWithLOS(bid, 200);
    let glob = await waitFor(async () => ev(() => window.game.mudGlobs.length > 0), 8000, 'cuc bun bay');
    let blind = await waitFor(async () => ev(() => window.game.blindTimer > 0 ? +window.game.blindTimer.toFixed(2) : 0), 6000, 'mo mat');
    if (blind) await shotPage('blinder-blind');
    record('BLINDER bun mo mat', !!glob && !!blind, { glob: !!glob, blindTimer: blind });

    // ============ 4. SCREAMER — gao choang + tang toc bay ============
    await clearAll();
    let scid = await spawn(TYPE.SCREAMER, 200);
    await placeWithLOS(scid, 200);
    let wid = await spawn(TYPE.WALKER, 260);
    await ev((a) => {
      const g = window.game; const s = g.zombies.find((z) => z.id === a.sc);
      const w = g.zombies.find((z) => z.id === a.w);
      if (s && w) { w.x = s.x + 60; w.y = s.y; }
    }, { sc: scid, w: wid });
    let swindup = await waitFor(async () => { const s = await zState(scid); return s && s.v3Mode === 1 ? s : null; }, 8000, 'screamer hit hoi');
    let stunned = await waitFor(async () => ev(() => window.game.player.stunTimer > 0 ? +window.game.player.stunTimer.toFixed(2) : 0), 6000, 'choang nguoi choi');
    let raged = await zState(wid);
    record('SCREAMER gao choang + tang toc bay', !!swindup && !!stunned && (raged ? raged.rageTimer > 0 : false),
      { windup: !!swindup, stunTimer: stunned, walkerRageTimer: raged?.rageTimer });

    // ============ 5. MENDER — hoi mau bay ============
    // Do xa nguoi choi (500) de cho Muc khong can chet walker giua chung va
    // walker khong toi sat nguoi choi roi dung lai danh.
    await clearAll();
    let mwid = await spawn(TYPE.WALKER, 500);
    await ev((a) => {
      const g = window.game; const w = g.zombies.find((z) => z.id === a.id);
      if (w) { w.x = g.player.x + 500; w.y = g.player.y; }
    }, { id: mwid });
    await damageZombie(mwid, 30, 0);
    let mBefore = await zState(mwid);
    let mid = await spawn(TYPE.MENDER, 500);
    await ev((a) => {
      const g = window.game; const w = g.zombies.find((z) => z.id === a.w);
      const m = g.zombies.find((z) => z.id === a.m);
      if (w && m) { m.x = w.x + 80; m.y = w.y; }
    }, { w: mwid, m: mid });
    await sleep(3000);
    let mAfter = await zState(mwid);
    let mHealer = await zState(mid);
    record('MENDER hoi mau bay', !!mBefore && !!mAfter && mAfter.hp > mBefore.hp + 4 && !!mHealer && mHealer.hp > 0,
      { walkerHpBefore: mBefore?.hp, walkerHpAfter: mAfter?.hp, menderHealerFlag: 'xem code (healer=true)', menderHp: mHealer?.hp });

    // ============ 6. SHIELDER — chan dan truoc ============
    await clearAll();
    let shid = await spawn(TYPE.SHIELDER, 200);
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) { z.x = g.player.x + 200; z.y = g.player.y; z.angle = Math.atan2(g.player.y - z.y, g.player.x - z.x); }
    }, { id: shid });
    const frontAngle = Math.atan2(0, 200); // dan bay tu nguoi choi -> zombie (huong +x)
    const front1 = await damageZombie(shid, 50, frontAngle);
    const front2 = await damageZombie(shid, 50, frontAngle);
    const front3 = await damageZombie(shid, 50, frontAngle); // khien 120-50-50=20, thua 30 xuyen vao
    // Danh tu sau lung: zombie quay lung ve nguoi choi (angle = huong dan bay).
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) z.angle = 0; // quay mat ve +x (cung huong dan bay) = lung huong ve nguoi choi
    }, { id: shid });
    const backHpBefore = (await zState(shid)).hp;
    const back = await damageZombie(shid, 50, frontAngle);
    const sh = await zState(shid);
    record('SHIELDER chan dan truoc', !!front1 && front1.after === front1.before && front1.shieldHp === 70
      && !!front2 && front2.shieldHp === 20 && !!front3 && front3.after < front3.before
      && !!back && back.after === backHpBefore - 50,
      { front1, front2, front3, backShot: back, shieldHpEnd: sh?.shieldHp });

    // ============ 7. DRUMMER — tang toc bay ============
    // Do xa nguoi choi (800): walker di ve phia nguoi choi lien tuc trong ca
    // 2 cua so 2s, khong toi sat roi dung lai danh nhu khi dat gan.
    await clearAll();
    let dwid = await spawn(TYPE.WALKER, 800);
    await ev((a) => {
      const g = window.game; const w = g.zombies.find((z) => z.id === a.id);
      if (w) { w.x = g.player.x + 800; w.y = g.player.y; }
    }, { id: dwid });
    const dPos0 = await zState(dwid);
    await sleep(2000);
    const dPos1 = await zState(dwid);
    const speedNoDrum = dPos0 && dPos1 ? Math.hypot(dPos1.x - dPos0.x, dPos1.y - dPos0.y) / 2 : 0;
    let did = await spawn(TYPE.DRUMMER, 200);
    await ev((a) => {
      const g = window.game; const w = g.zombies.find((z) => z.id === a.w);
      const d = g.zombies.find((z) => z.id === a.d);
      if (w && d) { d.x = w.x + 80; d.y = w.y; }
    }, { w: dwid, d: did });
    const dPos2 = await zState(dwid);
    await sleep(2000);
    const dPos3 = await zState(dwid);
    const speedDrum = dPos2 && dPos3 ? Math.hypot(dPos3.x - dPos2.x, dPos3.y - dPos2.y) / 2 : 0;
    record('DRUMMER tang toc bay', speedNoDrum > 0 && speedDrum > speedNoDrum * 1.2,
      { speedKhongTrong: +speedNoDrum.toFixed(1), speedCoTrong: +speedDrum.toFixed(1), tiLe: +(speedDrum / Math.max(0.01, speedNoDrum)).toFixed(2) });

    // ============ 8. MIMIC — gia thung roi hien hinh ============
    await clearAll();
    let miid = await spawn(TYPE.MIMIC, 200);
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) { z.x = g.player.x + 180; z.y = g.player.y; }
    }, { id: miid });
    await sleep(500);
    let miBefore = await zState(miid);
    if (miBefore) await cropAt('mimic-barrel', miBefore.x, miBefore.y);
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) { g.player.x = z.x - 100; g.player.y = z.y; }
    }, { id: miid });
    let revealed = await waitFor(async () => { const s = await zState(miid); return s && !s.disguised ? s : null; }, 5000, 'mimic lo hinh khi lai gan');
    // Thu 2: ban trung thung thi lo hinh.
    let miid2 = await spawn(TYPE.MIMIC, 200);
    await damageZombie(miid2, 10, 0);
    await sleep(300);
    let mi2 = await zState(miid2);
    record('MIMIC gia thung roi hien hinh', !!miBefore && miBefore.disguised === true && !!revealed && !!mi2 && mi2.disguised === false,
      { disguisedLucDau: miBefore?.disguised, loHinhKhiLaiGan: !!revealed, loHinhKhiBiBan: mi2?.disguised === false });

    // ============ 9. BLOATER — chet vo ra Ke Let con ============
    await clearAll();
    let blid = await spawn(TYPE.BLOATER, 200);
    const walkersBefore = await countType(TYPE.WALKER);
    await damageZombie(blid, 9999, 0);
    // takeDamage truc tiep khong goi onZombieKilled (game chi goi tu duong
    // dan/no) — goi giong updateBullets: chet thi onZombieKilled.
    await ev((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      if (z && z.isDead) g.onZombieKilled(z);
    }, blid);
    await sleep(1200);
    const walkersAfter = await countType(TYPE.WALKER);
    const bl = await zState(blid);
    record('BLOATER chet vo ra Ke Let con', walkersAfter - walkersBefore >= 2 && walkersAfter - walkersBefore <= 3,
      { walkersBefore, walkersAfter, sinhThem: walkersAfter - walkersBefore, bloaterDead: bl?.isDead });

    // ============ 10. SHELLBACK — yeu sau lung x2 ============
    await clearAll();
    let sbid = await spawn(TYPE.SHELLBACK, 200);
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) { z.x = g.player.x + 200; z.y = g.player.y; z.angle = Math.atan2(g.player.y - z.y, g.player.x - z.x); }
    }, { id: sbid });
    // Dan bay +x (tu nguoi choi sang zombie); zombie quay mat ve -x (ve nguoi choi) = danh truc dien.
    const sbFront = await damageZombie(sbid, 100, 0);
    // Zombie quay lung ve nguoi choi (mat ve +x, cung huong dan bay) = danh sau lung.
    await ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (z) z.angle = 0;
    }, { id: sbid });
    const sbBack = await damageZombie(sbid, 100, 0);
    const sb = await zState(sbid);
    const frontDmg = sbFront ? sbFront.before - sbFront.after : -1;
    const backDmg = sbBack ? sbBack.before - sbBack.after : -1;
    record('SHELLBACK yeu sau lung x2', frontDmg >= 30 && frontDmg <= 40 && backDmg >= 190 && backDmg <= 210,
      { frontDmg, backDmg, tiLe: +(backDmg / Math.max(1, frontDmg)).toFixed(2), weakPointShown: sb?.hp !== undefined });

    const passed = results.filter((r) => r.pass).length;
    log(`\nTONG: ${passed}/${results.length} PASS`);
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
