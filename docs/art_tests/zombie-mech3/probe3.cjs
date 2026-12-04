// Probe co che dac biet 10 loai zombie 27-36 (nhanh zombie-mechanics-27-36).
// Dung: node docs/art_tests/zombie-mech3/probe3.cjs (chay tu worktree)
// Anh/log ra: docs/art_tests/zombie-mech3/out/ + copy chinh ra ~/workspace/pilot-previews/roster3/
// Moi test: spawn bang window.game.debugSpawnZombie, doc trang thai truc tiep tu window.game.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const LOG = path.join(__dirname, 'probe3.log');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'roster3');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5271';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
if (!chromium) { console.error('probe3: FAIL — khong tim thay playwright-core.'); process.exit(1); }
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREV, { recursive: true });
const results = [];
const record = (name, pass, evidence) => {
  results.push({ name, pass, evidence });
  log(`${pass ? 'PASS' : 'FAIL'} ${name} — ${JSON.stringify(evidence)}`);
};

async function main() {
  fs.writeFileSync(LOG, 'probe3 start ' + new Date().toISOString() + '\n');
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    const marker = await fetch(`http://localhost:${PORT}/src/zombie.ts`, { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => '');
    if (!marker.includes('BLACKWATER_KING')) {
      log('FAIL: server khong phuc vu code roster3 (nhiem cong?) — dung lai.');
      return;
    }
    log('server OK: phuc vu code roster3 (co BLACKWATER_KING).');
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
    // Probe chay ban ngay (co che khong phu thuoc dem);
    // reset ve sang (0,15) moi test — tru khi probeNight (test den pin dem).
    let probeNight = false;
    const ensurePlaying = () => page.evaluate((night) => {
      const g = window.game; if (!g) return;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING';
      if (!night) { g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15; }
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000; // tach cho Muc ra khoi vung test
    }, probeNight);
    await ensurePlaying();
    await sleep(2000);
    await ensurePlaying();
    await sleep(1000);

    const ev = (fn, arg) => page.evaluate(fn, arg);
    const clearAll = async () => {
      probeNight = false;
      await ensurePlaying();
      await ev(() => {
        const g = window.game;
        g.zombies.length = 0; g.shockwaves.length = 0; g.mudGlobs.length = 0;
        g.trapperPits.length = 0;
        g.player.isDead = false; g.player.health = g.player.maxHealth; g.player.armor = 0; g.player.stunTimer = 0;
        g.blindTimer = 0; g.fear = 0; g.lightsOutT = 0;
      });
    };
    const playerPos = () => ev(() => ({ x: window.game.player.x, y: window.game.player.y, hp: window.game.player.health }));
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
      return { id: z.id, type: z.type, x: Math.round(z.x), y: Math.round(z.y), hp: Math.round(z.health), maxHp: z.maxHealth, angle: +z.angle.toFixed(2), v3Mode: z.v3Mode, v3Cooldown: +z.v3Cooldown.toFixed(1), regrowTimer: +z.regrowTimer.toFixed(1), mistRevealedT: +z.mistRevealedT.toFixed(1), kingPower: z.kingPower, isDead: z.isDead };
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
        await ev(() => {
          const g = window.game;
          if (g.state !== 'PLAYING') {
            document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
            g.state = 'PLAYING';
          }
          // Giu nguoi choi song trong luc doi (trum danh 40-48/hit).
          if (g.player && !g.player.isDead) g.player.health = 9999;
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
    const damageZombie = (id, dmg, hitAngle, element) => ev((a) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
      if (!z) return null;
      const before = z.health;
      z.takeDamage(a.dmg, a.hitAngle, 0, false, a.element ? { element: a.element } : undefined);
      return { before: Math.round(before), after: Math.round(z.health) };
    }, { id, dmg, hitAngle, element });
    const countType = (type) => ev((t) => window.game.zombies.filter((z) => z.type === t && !z.isDead).length, type);

    const TYPE = { WALKER: 'WALKER', SPITTER: 'SPITTER', REGROWER: 'REGROWER', MISTLING: 'MISTLING', MUDDY: 'MUDDY', TRAPPER: 'TRAPPER', MUD_TYRANT: 'MUD_TYRANT', RIVER_WITCH: 'RIVER_WITCH', DROWNED_CROC: 'DROWNED_CROC', GIANT: 'GIANT', WAILING_MAIDEN: 'WAILING_MAIDEN', BLACKWATER_KING: 'BLACKWATER_KING' };
    log('TYPE map: ' + JSON.stringify(TYPE));

    // ============ 0. Luat spawn trum mini (miniBossForNight) ============
    const law = await ev(async () => {
      const m = await import('/src/spawner.ts');
      const out = {};
      for (const n of [3, 5, 6, 9, 10, 12, 15, 20, 25, 30, 40]) out[n] = m.miniBossForNight(n);
      return { mapping: out, kingNights: [10, 20, 30, 40].map((n) => n % 10 === 0) };
    });
    record('Luat spawn trum mini', law.mapping[5] === 'MUD_TYRANT' && law.mapping[10] === 'RIVER_WITCH' && law.mapping[15] === 'DROWNED_CROC' && law.mapping[20] === 'GIANT' && law.mapping[25] === 'WAILING_MAIDEN' && law.mapping[3] === null && law.mapping[30] === null && law.mapping[40] === null,
      { mapping: law.mapping, kingExtraNights: '10/20/30/40 (them, khong thay boss dem do)' });

    // ============ 1. REGROWER — hoi thit sau khi bi danh ============
    await clearAll();
    let rgid = await spawn(TYPE.REGROWER, 200);
    await damageZombie(rgid, 50, 0);
    let rg0 = await zState(rgid);
    await sleep(2500);
    let rg1 = await zState(rgid);
    if (rg1) await cropAt('regrower-regrow', rg1.x, rg1.y);
    // 150 maxHP: 6%/tick = 9 HP/tick; 2,5s ~ 2 tick = +18 (tru hao frame).
    record('REGROWER hoi thit 6%/s trong 4s', !!rg0 && !!rg1 && rg1.hp - rg0.hp >= 14 && rg1.regrowTimer > 0,
      { hpSauKhiBiDanh: rg0?.hp, hpSau2_5s: rg1?.hp, tang: rg1 && rg0 ? rg1.hp - rg0.hp : null, regrowTimer: rg1?.regrowTimer });

    // ============ 2. MISTLING — ne dan 50%, hien ro thi het ne ============
    // Chu y: probe chay ban ngay — ban ngay isZombieLit luon dung nen
    // update() set mistRevealedT = 3 moi khung. Vi vay phan "chua hien" phai
    // dat mistRevealedT = 0 trong cung tick lay mau (update khong chen vao
    // duoc giua cac lan goi shouldDodgeBullet trong 1 evaluate).
    await clearAll();
    let miid = await spawn(TYPE.MISTLING, 200);
    const dodgeRate = await ev((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      if (!z) return null;
      z.mistRevealedT = 0;
      let dodged = 0; const N = 40;
      for (let i = 0; i < N; i++) if (z.shouldDodgeBullet()) dodged++;
      return { dodged, N };
    }, miid);
    // Hien ro (den pin): dat mistRevealedT = 3 roi do lai — phai 0 lan ne.
    const dodgeRevealed = await ev((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      if (!z) return null;
      z.mistRevealedT = 3;
      let dodged = 0; const N = 20;
      for (let i = 0; i < N; i++) if (z.shouldDodgeBullet()) dodged++;
      return { dodged, N };
    }, miid);
    record('MISTLING ne dan 50%, hien ro het ne', !!dodgeRate && dodgeRate.dodged >= 10 && dodgeRate.dodged <= 30 && !!dodgeRevealed && dodgeRevealed.dodged === 0,
      { chuaHien: dodgeRate, hienRo: dodgeRevealed });

    // ============ 3. MUDDY — dan thuong x0,5, lua x2 ============
    await clearAll();
    // Dung 40 dmg (khong 100): MUDDY con 240 HP, lua x2 = 80 — 100 lua thi
    // chet luon (190 HP con lai), so do bi kep ve 0.
    let muid = await spawn(TYPE.MUDDY, 200);
    const muPhys = await damageZombie(muid, 40, 0, 'physical');
    const muFire = await damageZombie(muid, 40, 0, 'fire');
    record('MUDDY dan thuong x0,5 / lua x2', !!muPhys && muPhys.before - muPhys.after === 20 && !!muFire && muFire.before - muFire.after === 80,
      { satThuongVatLy: muPhys ? muPhys.before - muPhys.after : null, satThuongLua: muFire ? muFire.before - muFire.after : null });

    // ============ 4. TRAPPER — dao ho, nguoi buoc vao ket 2s ============
    await clearAll();
    let trid = await spawn(TYPE.TRAPPER, 200);
    let pit = await waitFor(async () => ev(() => window.game.trapperPits.length > 0 ? { n: window.game.trapperPits.length, x: Math.round(window.game.trapperPits[0].x), y: Math.round(window.game.trapperPits[0].y) } : null), 10000, 'trapper dao ho');
    // Cho Muc danh hoi: dat cho gan ho, cho trapperBarkT len (>0 la da sua).
    // KHONG dung waitFor chung o day — no keo cho ve xa nguoi choi moi vong lap.
    let barked = null;
    if (pit) {
      await ev((a) => {
        const g = window.game;
        g.dog.x = a.x; g.dog.y = a.y;
        g.player.x = a.x + 300; g.player.y = a.y;
      }, { x: pit.x, y: pit.y });
      const barkT0 = Date.now();
      while (Date.now() - barkT0 < 5000) {
        barked = await ev(() => window.game.trapperBarkT > 0 ? +window.game.trapperBarkT.toFixed(1) : 0);
        if (barked) break;
        await sleep(200);
      }
      // Cho camera bat kip nguoi choi vua dich chuyen (cropAt tinh theo
      // player hien tai) roi moi chup ho.
      await sleep(1500);
      await cropAt('trapper-pit', pit.x, pit.y, 200);
    }
    // Nguoi choi buoc vao ho -> ket 2s.
    let trapped = null;
    if (pit) {
      await ev((a) => {
        const g = window.game;
        g.player.x = a.x; g.player.y = a.y; g.player.stunTimer = 0;
      }, { x: pit.x, y: pit.y });
      trapped = await waitFor(async () => ev(() => window.game.player.stunTimer > 0 ? +window.game.player.stunTimer.toFixed(2) : 0), 5000, 'nguoi choi ket ho');
    }
    record('TRAPPER dao ho + ket 2s + cho sua bao', !!pit && pit.n >= 1 && !!trapped && trapped >= 1.5 && trapped <= 2.1 && !!barked,
      { pit, choSuaBao_trapperBarkT: barked, stunTimerKhiKet: trapped });

    // ============ 5. MUD TYRANT — song xung kich 340/40 ============
    await clearAll();
    let mtid = await spawn(TYPE.MUD_TYRANT, 150);
    await placeWithLOS(mtid, 150);
    let mtWindup = await waitFor(async () => { const s = await zState(mtid); return s && s.v3Mode === 1 ? s : null; }, 10000, 'trum bun giơ tay');
    if (mtWindup) await cropAt('mudtyrant-windup', mtWindup.x, mtWindup.y);
    let mtWave = await waitFor(async () => ev(() => {
      const w = window.game.shockwaves.find((sw) => sw.maxRadius === 340);
      return w ? { maxRadius: w.maxRadius, dmg: w.damage, r: Math.round(w.radius) } : null;
    }), 8000, 'song xung kich 340 xuat hien');
    let mtGrew = null;
    if (mtWave) {
      await sleep(400);
      mtGrew = await ev(() => {
        const w = window.game.shockwaves.find((sw) => sw.maxRadius === 340);
        return w ? Math.round(w.radius) : 340;
      });
    }
    record('MUD TYRANT song xung kich 340/40', !!mtWindup && !!mtWave && mtWave.maxRadius === 340 && mtWave.dmg === 40 && mtGrew !== null && mtGrew > mtWave.r,
      { windup: !!mtWindup, wave: mtWave, radiusAfter400ms: mtGrew });

    // ============ 6. RIVER WITCH — suong mu + goi bay + yeu di ============
    await clearAll();
    // Do tuong doi (SUONG/phuoc co the da nhan san): Ba Dong lam giam them x0,55.
    const lightBefore = await ev(() => +window.game.lighting.playerLightMult.toFixed(3));
    let rwid = await spawn(TYPE.RIVER_WITCH, 300);
    await sleep(1500);
    const lightMult = await ev(() => +window.game.lighting.playerLightMult.toFixed(3));
    const lightRatio = lightBefore > 0 ? +(lightMult / lightBefore).toFixed(2) : 0;
    const witchSummoned = await waitFor(async () => ev((id) => {
      const n = window.game.zombies.filter((z) => !z.isDead && z.summonedBy && z.summonedBy.id === id).length;
      return n >= 2 ? n : 0;
    }, rwid), 12000, 'ba dong goi bay');
    // Giet 1 con bay nho -> Ba Dong yeu 5% mau (1100*0,05 = 55).
    let witchWeak = null;
    if (witchSummoned) {
      const wBefore = await zState(rwid);
      await ev((id) => {
        const g = window.game;
        const m = g.zombies.find((z) => !z.isDead && z.summonedBy && z.summonedBy.id === id);
        if (m) { m.takeDamage(99999, 0); if (m.isDead) g.onZombieKilled(m); }
      }, rwid);
      await sleep(300);
      const wAfter = await zState(rwid);
      witchWeak = wBefore && wAfter ? wBefore.hp - wAfter.hp : null;
    }
    record('RIVER WITCH suong mu + goi bay + yeu di', lightRatio <= 0.56 && lightRatio >= 0.54 && !!witchSummoned && witchWeak !== null && witchWeak >= 50 && witchWeak <= 60,
      { playerLightMultTruoc: lightBefore, playerLightMultSau: lightMult, tiLe: lightRatio, bayNhoDuocGoi: witchSummoned, mauBaDongGiamKhiBayChet: witchWeak });

    // ============ 7. DROWNED CROC — bung x2 luc ha mieng, da day x0,6 ============
    await clearAll();
    let dcid = await spawn(TYPE.DROWNED_CROC, 200);
    await placeWithLOS(dcid, 200);
    let dcWindup = await waitFor(async () => { const s = await zState(dcid); return s && s.v3Mode === 1 ? s : null; }, 10000, 'ca sau ha mieng');
    let dcBelly = null;
    if (dcWindup) {
      await cropAt('drownedcroc-windup', dcWindup.x, dcWindup.y);
      dcBelly = await damageZombie(dcid, 100, 0);
    }
    // Doi het lao dop (v3Mode 0) roi danh thuong.
    let dcHide = null;
    if (dcWindup) {
      await waitFor(async () => { const s = await zState(dcid); return s && s.v3Mode === 0 ? s : null; }, 5000, 'ca sau het lao');
      dcHide = await damageZombie(dcid, 100, 0);
    }
    record('DROWNED CROC bung x2 luc ha mieng / da x0,6', !!dcWindup && !!dcBelly && dcBelly.before - dcBelly.after === 200 && !!dcHide && dcHide.before - dcHide.after === 60,
      { windup: !!dcWindup, satThuongBung: dcBelly ? dcBelly.before - dcBelly.after : null, satThuongDaDay: dcHide ? dcHide.before - dcHide.after : null });

    // ============ 8. GIANT — buoc rung man hinh ============
    await clearAll();
    let giid = await spawn(TYPE.GIANT, 400);
    const gSteps0 = await ev(() => window.game.giantSteps);
    await sleep(3000);
    const gSteps1 = await ev(() => window.game.giantSteps);
    // Keo Khong Lo ve sat nguoi choi truoc khi chup (spawn 400 co the o
    // ria map — crop truoc bi lech, chi thay nen den tren dinh map).
    // Chup full-page thay vi cropAt: lang dong, de bi nha che khuat 1 phan
    // trong crop hep; full-page van thay ro Khong Lo (debug-giant.cjs).
    await placeWithLOS(giid, 200);
    await sleep(500);
    await shotPage('giant-walk');
    record('GIANT buoc rung man hinh', gSteps1 - gSteps0 >= 2,
      { buocTruoc: gSteps0, buocSau3s: gSteps1, buocThem: gSteps1 - gSteps0, giantSpeed: 'toc co so 55' });

    // ============ 9. WAILING MAIDEN — khoc tang SO + goi Bong Suong ============
    await clearAll();
    let wmid = await spawn(TYPE.WAILING_MAIDEN, 300);
    await placeWithLOS(wmid, 300);
    let wmWail = await waitFor(async () => { const s = await zState(wmid); return s && s.v3Mode === 1 ? s : null; }, 10000, 'ma nu khoc');
    let fearDelta = null;
    let mistSummoned = 0;
    if (wmWail) {
      // Doc f0 NGAY khi phat hien khoc (truoc cropAt ~1s): ban ngay SO giam
      // -8/s, khoc +14/s -> rong +6/s, 2s ~ +12. Nguong 10 la dung so nay.
      const f0 = await ev(() => window.game.fear);
      await cropAt('maiden-wail', wmWail.x, wmWail.y);
      await sleep(2000);
      const f1 = await ev(() => window.game.fear);
      fearDelta = +(f1 - f0).toFixed(1);
      mistSummoned = await countType(TYPE.MISTLING);
    }
    record('WAILING MAIDEN khoc tang SO + goi Bong Suong', !!wmWail && fearDelta !== null && fearDelta >= 10 && mistSummoned >= 1,
      { khoc: !!wmWail, soTangTrong2s: fearDelta, bongSuongDuocGoi: mistSummoned });

    // ============ 10. BLACKWATER KING — chu ky 3 pha + giet dem so lan ============
    await clearAll();
    let kingId = await spawn(TYPE.BLACKWATER_KING, 300);
    const king0 = await zState(kingId);
    // Pha 0 (dang nuoc, 8s): floodBoost phai +0,12 so voi nen 0.
    await sleep(2000);
    const floodDuring = await ev(() => +(window.game.terrain.delta.floodBoost).toFixed(2));
    // Pha 1 (goi bay): doi het 8s pha 0 -> bay xuat hien.
    const kingSummoned = await waitFor(async () => ev((id) => {
      const n = window.game.zombies.filter((z) => !z.isDead && z.summonedBy && z.summonedBy.id === id).length;
      return n >= 3 ? n : 0;
    }, kingId), 12000, 'vua goi bay');
    // Pha 2 (hut den): doi them 8s -> lightsOutT > 0.
    const lightsOut = await waitFor(async () => ev(() => window.game.lightsOutT > 0 ? +window.game.lightsOutT.toFixed(1) : 0), 12000, 'vua hut den');
    // Giet Vua -> dem so lan tang.
    const kingAlive = await ev((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      return z ? { conSong: !z.isDead, state: g.state, nguoiChet: g.player.isDead } : null;
    }, kingId);
    const killsBefore = await ev(() => window.game.meta.data.blackwaterKingKills ?? 0);
    await ev((id) => {
      const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
      if (z) { z.takeDamage(99999, 0); if (z.isDead) g.onZombieKilled(z); }
    }, kingId);
    await sleep(300);
    const killsAfter = await ev(() => window.game.meta.data.blackwaterKingKills ?? 0);
    record('BLACKWATER KING chu ky 3 pha + dem so lan giet', !!king0 && king0.kingPower === 1 && floodDuring >= 0.11 && floodDuring <= 0.13 && !!kingSummoned && !!lightsOut && killsAfter === killsBefore + 1,
      { kingPowerLucDau: king0?.kingPower, floodBoostKhiDangNuoc: floodDuring, bayDuocGoi: kingSummoned, lightsOutT: lightsOut, vuaTruocKhiGiet: kingAlive, killsTruoc: killsBefore, killsSau: killsAfter });

    // ============ 11. Anh bang chung: lineup 10 loai trong game ============
    await clearAll();
    const lineup = [];
    for (const [i, t] of [TYPE.REGROWER, TYPE.MISTLING, TYPE.MUDDY, TYPE.TRAPPER, TYPE.MUD_TYRANT, TYPE.RIVER_WITCH, TYPE.DROWNED_CROC, TYPE.GIANT, TYPE.WAILING_MAIDEN, TYPE.BLACKWATER_KING].entries()) {
      const id = await spawn(t, 260);
      await ev((a) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === a.id);
        if (z) { z.x = g.player.x - 400 + a.i * 90; z.y = g.player.y - 60; z.angle = Math.PI / 2; }
      }, { id, i });
      lineup.push(id);
    }
    await sleep(1200);
    await shotPage('roster3-lineup-ingame');
    await ev(() => {
      const g = window.game;
      g.player.x += 0; // giu camera
    });
    // Dem theo id da spawn (Ma Nu trong hang co the goi them 2 Bong Suong
    // trong 1,2s cho anh — khong dem bay no goi).
    const aliveNew = await ev((ids) => window.game.zombies.filter((z) => ids.includes(z.id) && !z.isDead).length, lineup);
    record('Lineup 10 loai trong game', aliveNew === 10, { songConSong10LoaiMoi: aliveNew });

    // ============ 12. MISTLING dem — den pin roi vao thi hien ro ============
    // Dat CUOI probe: chuyen sang dem kich hoat chon phuoc dem (the PHUOC
    // DEM) — khong chup anh sau buoc nay nen khong anh huong anh bang chung.
    await clearAll();
    let mi2 = await spawn(TYPE.MISTLING, 200);
    probeNight = true;
    await ev(() => { window.game.dayCycle.time01 = 0.8; });
    await ensurePlaying();
    const mistLight = await (async () => {
      for (let i = 0; i < 8; i++) {
        await ev((id) => {
          const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
          if (!z) return;
          const px = g.player.x, py = g.player.y;
          z.x = px + 400; z.y = py; g.player.health = 9999;
        }, mi2);
        await sleep(500);
      }
      const far = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return null;
        return { lit: g.isZombieLit(z), rev: +z.mistRevealedT.toFixed(2) };
      }, mi2);
      await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return;
        g.player.x = z.x - 100; g.player.y = z.y; g.player.health = 9999;
      }, mi2);
      await sleep(1000);
      const near = await ev((id) => {
        const g = window.game; const z = g.zombies.find((zz) => zz.id === id);
        if (!z) return null;
        return { lit: g.isZombieLit(z), rev: +z.mistRevealedT.toFixed(2) };
      }, mi2);
      return { far, near };
    })();
    probeNight = false;
    record('MISTLING dem: den pin roi vao thi hien ro', !!mistLight.far && mistLight.far.lit === false && mistLight.far.rev <= 0.1 && !!mistLight.near && mistLight.near.lit === true && mistLight.near.rev > 0,
      { dem400xa: mistLight.far, dem100gan: mistLight.near });

    const passed = results.filter((r) => r.pass).length;
    log(`\nTONG: ${passed}/${results.length} PASS`);
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
