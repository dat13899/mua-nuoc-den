// Probe anh truoc/sau fx-pixelfx — chup hieu ung trong game that (muzzle, hit spark,
// poof, dirt, ripples, meteor, torch, beam, collect) o 1280x720 + 844x390, ngay + dem.
// Dung: node scripts/shot_fx.cjs --tag before|after [--root <worktree>] [--only a,b]
//   --root mac dinh = thu muc repo chua script; --tag mac dinh = after.
// Anh: ~/workspace/pilot-previews/fx-pixelfx/<tag>/.
// (KHONG wire vao check:fast — probe live cham, chay rieng.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(k);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const ROOT = path.resolve(arg('--root', path.resolve(__dirname, '..')));
const TAG = arg('--tag', 'after');
const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'fx-pixelfx', TAG);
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
  console.error('shot_fx: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');

async function startServer() {
  // Chong nhiem cong (bai hoc AGENTS.md 2026-12-03): vite ro ri tu agent khac co the
  // dang giu 5260-5262. --strictPort de server minh fail nhanh neu cong bi chiem;
  // kiem tra noi dung src/particles.ts de chac server phuc vu dung nhanh:
  // after (fx) phai co spawnPoof, before (master) phai KHONG co.
  for (const port of [5260, 5261, 5262]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await (await fetch(`${base}src/particles.ts`, { signal: AbortSignal.timeout(5000) })).text();
        const hasPoof = src.includes('spawnPoof');
        if (hasPoof === (TAG === 'after')) { ok = true; break; }
        console.log(`  cong ${port}: server la (spawnPoof=${hasPoof}, can ${TAG === 'after'}) — bo qua`);
        break;
      } catch { /* chua len */ }
    }
    if (ok) return { proc, base };
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server dung nhanh (cong 5260-5262).');
}

async function waitFor(page, pred, timeoutMs = 20000) {
  const t0 = Date.now();
  for (;;) {
    const s = await page.evaluate(() => {
      const g = window.game;
      if (!g) return { noGame: true };
      return {
        state: g.state,
        night: g.nightNumber,
        t: +g.dayCycle.time01.toFixed(3),
        perkOpen: !!document.querySelector('#perkOptionsGrid')?.closest('dialog,div')?.checkVisibility?.(),
        // Huong C: draft dao dau run mo #framePickDialog (khong phai #perkDialog)
        // — waitFor cu chi nhin perkOptionsGrid nen timeout o day.
        frameOpen: !!document.querySelector('#framePickDialog')?.open,
        perkTitle: document.querySelector('#perkTitle')?.textContent ?? '',
        frameTitle: document.querySelector('#framePickTitle')?.textContent ?? '',
      };
    });
    if (pred(s)) return s;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout cho ${JSON.stringify(s)}`);
    await sleep(300);
  }
}

async function clickCard(page, gridSel, idx) {
  return page.evaluate(({ gridSel, idx }) => {
    const btns = [...document.querySelectorAll(`${gridSel} button, ${gridSel} .card, ${gridSel} [role="button"]`)];
    if (!btns[idx]) return false;
    btns[idx].click();
    return true;
  }, { gridSel, idx });
}

async function dismissModals(page) {
  // An het modal mo (khan/phuoc/draft dao/draft sung) bang cach bam the dau tien,
  // toi da 3 vong. Kiem tra RIENG tung grid: #perkOptionsGrid luon ton tai
  // trong DOM nen khong duoc dung || — grid nao co dialog dang mo thi bam grid do.
  for (let i = 0; i < 3; i++) {
    const openGrids = await page.evaluate(() => {
      const out = [];
      for (const sel of ['#perkOptionsGrid', '#framePickGrid']) {
        const grid = document.querySelector(sel);
        if (!grid) continue;
        const dlg = grid.closest('dialog');
        if (dlg && dlg.open && grid.querySelector('button')) out.push(sel);
      }
      return out;
    });
    if (!openGrids.length) return;
    for (const sel of openGrids) await clickCard(page, sel, 0);
    await sleep(700);
  }
}

// Cat anh quanh 1 diem man hinh, clamp trong viewport (844x390 nho hon clip 560x420).
// Viewport nho (cao < 500): clip nho hon de nhan vat khong bi ti hon trong anh.
function clampClip(scr, W, H) {
  const cw = Math.min(H < 500 ? 360 : 560, W);
  const ch = Math.min(H < 500 ? 260 : 420, H);
  return {
    x: Math.max(0, Math.min(scr.x - cw / 2, W - cw)),
    y: Math.max(0, Math.min(scr.y - ch / 2, H - ch)),
    width: cw,
    height: ch,
  };
}

// --- setup trong game (chay trong page.evaluate) ---
const SETUPS = {
  // Doi sung + giu tia lua dau nong hien (timer 5s) de chup.
  muzzle: (idx) => {
    const g = window.game;
    const p = g.player;
    p.weapons[idx].isUnlocked = true;
    p.switchWeapon(idx);
    p.aimAngle = 0;
    p.muzzleFlashTimer = 5;
    return { w: p.activeWeapon.config.type, x: Math.round(p.x), y: Math.round(p.y) };
  },
  night: () => {
    const g = window.game;
    g.dayCycle.time01 = 0.75;
    return { t: g.dayCycle.time01 };
  },
  // Tia lua trung dan tai diem truoc mat (truoc: spawnSparks tron; sau: spawnHitSpark).
  hitSpark: (crit) => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    if (g.particles.spawnHitSpark) g.particles.spawnHitSpark(x, y, 0, crit);
    else g.particles.spawnSparks(x, y, crit ? 16 : 6);
    return { x: Math.round(x), y: Math.round(y), crit };
  },
  // G3: poof = quai chet tan bien (truoc: chi khoi + tia lua cu nhu onZombieKilled).
  poof: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    if (g.particles.spawnPoof) g.particles.spawnPoof(x, y);
    else { g.particles.spawnSmokePuff(x, y, 3); g.particles.spawnSparks(x, y, 6); }
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G3: dirt = quai troi len khoi dat kho (truoc: khong co hieu ung gi).
  dirt: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    if (g.particles.spawnDirtBurst) g.particles.spawnDirtBurst(x, y);
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G4: no thuong / no doc / cryo — truoc: sheet + 42/38 hat vuong;
  // sau: chi sheet + khoi + shockwave + decal.
  explosion: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    g.particles.spawnExplosion(x, y, 150, false);
    return { x: Math.round(x), y: Math.round(y) };
  },
  toxic: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    g.particles.spawnExplosion(x, y, 150, true);
    return { x: Math.round(x), y: Math.round(y) };
  },
  cryo: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    g.particles.spawnCryoBurst(x, y, 190);
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G5: vong gon nuoc nho (r=44, quai troi len) — truoc: vong cham tay
  // (shockwave), sau: sheet water/ripples. Spawn phia TRAI nguoi choi
  // (x-120) vi song o ben do; ben phai la co.
  ripples: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x - 200;
    const y = p.y - 20;
    g.particles.spawnSplash(x, y, 44);
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G6: sao bang cham dat (truoc: khong co vung lua; sau: sheet impact).
  meteorImpact: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    if (g.particles.spawnMeteorImpact) g.particles.spawnMeteorImpact(x, y);
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G6: duoc cam (dat 1 duoc da cam truoc mat) — truoc: 3 o chu nhat;
  // sau: sheet fire/torch 8 khung.
  torch: () => {
    const g = window.game;
    const p = g.player;
    // Dat duoc tren bai cat ven song (x-80) — tren co kho duoc de dot co
    // gay lua dat che mat ngon lua.
    const x = p.x - 80;
    const y = p.y - 20;
    g.torches.torches.push({ x, y, sx: x, sy: y, tx: x, ty: y, t: 1, life: 30, landed: true });
    return { x: Math.round(x), y: Math.round(y) };
  },
  // G7: beam railgun tu nguoi choi sang phai (400 world) — truoc: pixel line;
  // sau: sheet arcane-beam (tim) / beamGold (vang, crit).
  beam: (gold) => {
    const g = window.game;
    const p = g.player;
    const x1 = p.x;
    const y1 = p.y - 24;
    const x2 = p.x + 400;
    const y2 = p.y - 24;
    if (g.particles.spawnSheetBeam) g.particles.spawnSheetBeam(x1, y1, x2, y2, gold ? 'beamGold' : 'beam', gold ? 11 : 8);
    else g.particles.spawnBeam(x1, y1, x2, y2, gold ? '#fde047' : '#e879f9', gold ? 11 : 8);
    return { x: Math.round(x1 + 200), y: Math.round(y1) };
  },
  // G8: nhat do — truoc: chi chu noi; sau: tia sang vang collect-burst.
  collect: () => {
    const g = window.game;
    const p = g.player;
    const x = p.x + 120;
    const y = p.y - 20;
    if (g.particles.spawnCollect) g.particles.spawnCollect(x, y);
    else g.particles.spawnFloatingText('+35 MÁU', x, y - 30, '#4ade80', 15);
    return { x: Math.round(x), y: Math.round(y) };
  },
};

// name, viewport, [setup...] (setup chay tuan tu truoc khi chup)
// Thu tu: ngay truoc, dem sau (set dem xong khong quay lai ngay duoc).
const SHOTS = [
  { name: 'muzzle-pistol-day-1280', vp: '1280', setups: [['muzzle', 0]] },
  { name: 'muzzle-shotgun-day-1280', vp: '1280', setups: [['muzzle', 1]] },
  { name: 'muzzle-rifle-day-1280', vp: '1280', setups: [['muzzle', 2]] },
  { name: 'muzzle-grenade-day-1280', vp: '1280', setups: [['muzzle', 3]] },
  { name: 'hitspark-day-1280', vp: '1280', setups: [['hitSpark', false]] },
  { name: 'crit-day-1280', vp: '1280', setups: [['hitSpark', true]] },
  // G3: poof + dirt NGAY (phai truoc shot dem — night khong quay lai ngay duoc)
  { name: 'poof-day-1280', vp: '1280', setups: [['poof']] },
  { name: 'dirt-day-1280', vp: '1280', setups: [['dirt']] },
  // G4: no thuong / no doc / cryo (ngay)
  { name: 'explosion-day-1280', vp: '1280', setups: [['explosion']] },
  { name: 'toxic-day-1280', vp: '1280', setups: [['toxic']] },
  { name: 'cryo-day-1280', vp: '1280', setups: [['cryo']] },
  { name: 'explosion-day-844', vp: '844', setups: [['explosion']] },
  // G5: vong gon nuoc
  { name: 'ripples-day-1280', vp: '1280', setups: [['ripples']] },
  // G6 NGAY (phai truoc moi shot dem — night khong quay lai ngay duoc)
  { name: 'meteor-fall-day-1280', vp: '1280', setups: [['meteorFall']] },
  { name: 'meteor-impact-day-1280', vp: '1280', setups: [['meteorImpact']] },
  { name: 'torch-day-1280', vp: '1280', setups: [['torch']] },
  // G7 NGAY (truoc moi shot dem)
  { name: 'beam-day-1280', vp: '1280', setups: [['beam', false]] },
  { name: 'beamgold-day-1280', vp: '1280', setups: [['beam', true]] },
  // G8 NGAY (truoc moi shot dem)
  { name: 'collect-day-1280', vp: '1280', setups: [['collect']] },
  { name: 'ripples-night-1280', vp: '1280', setups: [['night'], ['ripples']] },
  { name: 'ripples-day-844', vp: '844', setups: [['ripples']] },
  // G6 DEM
  { name: 'meteor-fall-night-1280', vp: '1280', setups: [['night'], ['meteorFall']] },
  { name: 'meteor-impact-night-1280', vp: '1280', setups: [['night'], ['meteorImpact']] },
  // G7 DEM + 844
  { name: 'beam-night-1280', vp: '1280', setups: [['night'], ['beam', false]] },
  { name: 'collect-night-1280', vp: '1280', setups: [['night'], ['collect']] },
  { name: 'beam-day-844', vp: '844', setups: [['beam', false]] },
  { name: 'meteor-impact-day-844', vp: '844', setups: [['meteorImpact']] },
  { name: 'torch-night-1280', vp: '1280', setups: [['night'], ['torch']] },
  { name: 'torch-day-844', vp: '844', setups: [['torch']] },
  { name: 'muzzle-tesla-night-1280', vp: '1280', setups: [['night'], ['muzzle', 5]] },
  { name: 'muzzle-railgun-night-1280', vp: '1280', setups: [['night'], ['muzzle', 6]] },
  { name: 'poof-night-1280', vp: '1280', setups: [['night'], ['poof']] },
  { name: 'dirt-night-1280', vp: '1280', setups: [['night'], ['dirt']] },
  { name: 'explosion-night-1280', vp: '1280', setups: [['night'], ['explosion']] },
  { name: 'muzzle-pistol-day-844', vp: '844', setups: [['muzzle', 0]] },
  { name: 'hitspark-day-844', vp: '844', setups: [['hitSpark', false]] },
  { name: 'poof-day-844', vp: '844', setups: [['poof']] },
  { name: 'dirt-day-844', vp: '844', setups: [['dirt']] },
];

async function main() {
  const server = await startServer();
  console.log(`shot_fx [${TAG}] root=${ROOT} base=${server.base}`);
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const shots = SHOTS.filter((s) => !ONLY.length || ONLY.includes(s.name));
  try {
    for (const vp of ['1280', '844']) {
      const list = shots.filter((s) => s.vp === vp);
      if (!list.length) continue;
      const [W, H] = vp === '1280' ? [1280, 720] : [844, 390];
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForSelector('#deployBtn', { timeout: 30000 });
      // Cung seed cho truoc/sau de map + vi tri bat dau giong nhau.
      await page.evaluate(() => {
        const s = document.querySelector('#seedInput');
        if (s) s.value = 'fx20261203';
      });
      await page.click('#deployBtn');
      // Khan dau hom (neu co) -> chon the dau.
      try {
        await waitFor(page, (x) => x.perkOpen || x.frameOpen || x.state === 'PLAYING', 15000);
        await dismissModals(page);
      } catch { /* khong co modal */ }
      await waitFor(page, (x) => x.state === 'PLAYING', 20000);
      await sleep(2500); // cho the Meo dau run tu mat + map on dinh
      // Tele ra cho trong (1500,1500 — giua map, camera khong bi kep mep tren)
      // de hieu ung khong bi dan lang che; cho camera theo kip.
      // Headless chi ~8 FPS, camera lerp cham: doi 8s cho chac.
      await page.evaluate(() => { const g = window.game; g.player.x = 1500; g.player.y = 1500; });
      await sleep(8000);
      // An banner tip dau ngay (o 844 no chiem 1/4 man hinh, che mat nguoi choi).
      await page.evaluate(() => {
        for (const d of document.querySelectorAll('div')) {
          if (d.textContent?.includes('Tranh thủ trời sáng')) { d.style.display = 'none'; break; }
        }
      });
      console.log(`  viewport ${vp}: vao game`);
      for (const shot of list) {
        let clip = null;
        for (const [fn, a] of shot.setups) {
          if (fn === 'night') {
            await page.evaluate(SETUPS.night);
            await sleep(3500); // cho banner DEM 1 tan + modal phuoc hien (neu co)
            await dismissModals(page);
            await sleep(500);
          } else if (fn === 'meteorFall') {
            // Bat dau mua sao bang, doi 1 vien xuat hien roi khoa t=0,55
            // (giua duong roi, k=0,5), clip tam vao diem cham dat.
            await page.evaluate(() => { window.game.meteors.startShower(26); });
            // Cho vien sao GAN nguoi choi (r < 350) de nam trong viewport;
            // vien xa qua thi clip bi clamp ve mep man hinh, khong thay sao.
            let m = null;
            for (let i = 0; i < 40; i++) {
              await sleep(300);
              m = await page.evaluate(() => {
                const g = window.game;
                const arr = g.meteors.meteors;
                if (!arr || !arr.length) return null;
                const p = g.player;
                const near = arr.find((mt) => Math.hypot(mt.x - p.x, mt.y - p.y) < 350);
                const pick = near || arr[0];
                pick.t = 0.55;
                return { x: pick.x, y: pick.y };
              });
              if (m) break;
            }
            if (!m) throw new Error('khong co sao bang nao roi');
            const scr = await page.evaluate((pt) => {
              const g = window.game;
              const s2 = g.camera.worldToScreen(pt.x, pt.y);
              return { x: Math.round(s2.x), y: Math.round(s2.y) };
            }, m);
            clip = clampClip(scr, W, H);
            await page.evaluate(() => { window.game.state = 'PAUSED'; });
            shot._frozen = true;
          } else if (fn === 'hitSpark' || fn === 'poof' || fn === 'dirt' || fn === 'explosion' || fn === 'toxic' || fn === 'cryo' || fn === 'ripples' || fn === 'meteorImpact' || fn === 'torch' || fn === 'beam' || fn === 'collect') {
            // Tinh clip TRUOC khi spawn (tia lua chi song ~0,5s, headless cham).
            // Ripples spawn trong nuoc ben trai (x-200) nen clip tam vao diem spawn.
            const scr = await page.evaluate((fn2) => {
              const g = window.game;
              const tx = fn2 === 'ripples' ? g.player.x - 200 : fn2 === 'torch' ? g.player.x - 80 : fn2 === 'beam' ? g.player.x + 200 : g.player.x + 60;
              const ty = g.player.y - 20;
              const s = g.camera.worldToScreen(tx, ty);
              return { x: Math.round(s.x), y: Math.round(s.y) };
            }, fn);
            clip = clampClip(scr, W, H);
            const r = await page.evaluate(SETUPS[fn], a);
            console.log(`    ${shot.name}: setup ${fn} -> ${JSON.stringify(r)}`);
            // Dong bang game (PAUSED khong mo menu khi set truc tiep) de hieu ung
            // dung o khung giua. Dat tuoi TRUC TIEP (khong sleep cho doi — headless
            // chi 3-8 FPS, tuoi game ~0,15-0,4x thoi gian thuc nen sleep khong on dinh):
            // hitSpark 0,25s (khung ~7/16), poof 0,42s (khung ~5/10, dam khoi lon nhat),
            // dirt 0,38s (khung ~4-5/9, cum dat + bui lon nhat).
            // collect 0,16s (khung ~2/10, vong sao sang nhat — khung 5+ da tan).
            // explosion 0,2s (khung 5/16, cau lua lon nhat — de so sanh hat vuong);
            // cryo 0,32s (giua 0,64s, khung ~8/16); toxic 0,8s (giua 1,6s).
            const targetAge = fn === 'poof' ? 0.42 : fn === 'dirt' ? 0.38
              : fn === 'explosion' ? 0.2 : fn === 'cryo' ? 0.32 : fn === 'toxic' ? 0.8
              : fn === 'ripples' ? 0.25 : fn === 'meteorImpact' ? 0.4 : fn === 'collect' ? 0.16 : 0.25;
            await page.evaluate((age) => {
              const g = window.game;
              for (const v of g.particles.spriteVfx) v.age = age;
              // Vong cham tay cu (truoc): dat ban kinh giua chung de so sanh.
              for (const w of g.particles.shockwaves) w.radius = w.maxRadius * 0.6;
              g.state = 'PAUSED';
            }, targetAge);
            shot._frozen = true;
          } else {
            const r = await page.evaluate(SETUPS[fn], a);
            console.log(`    ${shot.name}: setup ${fn} -> ${JSON.stringify(r)}`);
            if (fn === 'muzzle') {
              // Ngam theo chuot (game tinh aimAngle tu chuot moi khung).
              // Doc vi tri man hinh SAU CUNG, ngay truoc khi chup — camera van
              // truot sau tele, doc som thi clip lech khoi nguoi choi.
              const scr0 = await page.evaluate(() => {
                const g = window.game;
                const s = g.camera.worldToScreen(g.player.x, g.player.y);
                return { x: Math.round(s.x), y: Math.round(s.y) };
              });
              await page.mouse.move(scr0.x + 220, scr0.y);
              await sleep(400);
              await page.evaluate(() => { const g = window.game; if (g) g.player.muzzleFlashTimer = 5; });
              const scr = await page.evaluate(() => {
                const g = window.game;
                const s = g.camera.worldToScreen(g.player.x, g.player.y);
                return { x: Math.round(s.x), y: Math.round(s.y) };
              });
              clip = clampClip(scr, W, H);
            }
          }
        }
        // Hit spark chi song ~0,5s: chup ngay sau setup, khong sleep them.
        await page.screenshot({ path: path.join(OUT, `${shot.name}.png`), clip: clip ?? undefined });
        console.log(`    -> ${shot.name}.png`);
        if (shot._frozen) {
          await page.evaluate(() => { const g = window.game; g.state = 'PLAYING'; });
          shot._frozen = false;
        }
        // Reset timer de shot sau khong bi anh huong (muzzle giu 5s).
        await page.evaluate(() => { const g = window.game; if (g) g.player.muzzleFlashTimer = 0; });
        await sleep(300);
      }
      await page.close();
    }
    console.log(`shot_fx [${TAG}]: xong ${shots.length} anh -> ${OUT}`);
  } finally {
    await browser.close();
    server.proc.kill('SIGTERM');
  }
}

main().catch((e) => { console.error('shot_fx FAIL:', e.message); process.exit(1); });
