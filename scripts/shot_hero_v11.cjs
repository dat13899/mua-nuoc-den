// Scratch: chup hero v11 in-game (ngay/dem, walk/shoot/melee/dash/wade/throw/interact/hurt/die + ti le).
// Dung: node scripts/shot_hero_v11.cjs
// Anh ra: ~/workspace/pilot-previews/hero-v11/*.png
// Khong wire vao npm run check.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'hero-v11');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_hero_v11: FAIL — khong tim thay playwright-core.'); process.exit(1); }

let fails = 0;
function check(name, cond, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else { fails++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function startServer() {
  for (const port of [5247, 5248, 5249]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) continue;
        const src = await fetch(base + 'src/player.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('sheetFrameV11')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co sheetFrameV11) — bo qua`);
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5247-5249).');
}

async function dismissBlockingDialog(page, label) {
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d ? d.id : null;
  });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  console.log(`  [${label}] dialog ${open} dang mo — chon 1 la de tiep tuc`);
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}

async function ensurePlaying(page, label) {
  for (let i = 0; i < 10; i++) {
    const st = await page.evaluate(() => window.game ? window.game.state : null);
    if (st === 'PLAYING') return true;
    if (await dismissBlockingDialog(page, label)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  const st2 = await page.evaluate(() => window.game ? window.game.state : null);
  console.log(`  [${label}] VAN KHONG PLAYING: ${st2}`);
  return false;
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

async function hideHud(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = 'none';
    for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = 'none';
    const tc = document.getElementById('textCanvas');
    if (tc) tc.style.display = 'none';
  });
}

// Dong bang game o PAUSED sau khi dat trang thai anim (loop chi ve 1 khung
// khi chuyen sang PAUSED, timer khong chay nua) roi chup.
async function freezeShot(page, name, setupFn) {
  await snapCam(page);
  await page.evaluate(setupFn);
  await sleep(150);
  const clip = await playerClip(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  if (clip) await page.screenshot({ path: path.join(OUT, `${name}-crop.png`), clip });
  console.log('  shot', name, clip ? `(crop ${clip.width}x${clip.height})` : '');
  // Tra ve PLAYING
  await page.evaluate(() => {
    const g = window.game;
    g.player.isDead = false;
    g.player.isDashing = false;
    g.player.meleeAnimT = 0; g.player.throwAnimT = 0; g.player.interactAnimT = 0;
    g.player.shootAnimTimer = 0; g.player.hurtFlashTimer = 0;
    g.state = 'PLAYING';
  });
  await sleep(300);
}

async function snapCam(page) {
  // Chuot ve tam man hinh (lookAhead ~ 0) + snap camera vao player, doi
  // camera on dinh roi moi chup — khong thi crop lech khoi player.
  await page.mouse.move(640, 360);
  await page.evaluate(() => {
    const g = window.game;
    g.camera.snapTo(g.player.x, g.player.y);
  });
  await sleep(250);
}

async function playerClip(page) {
  return page.evaluate(() => {
    const g = window.game;
    const s = g.camera.worldToScreen(g.player.x, g.player.y);
    const w = 420, h = 320;
    return {
      x: Math.max(0, Math.floor(s.x - w / 2)),
      y: Math.max(0, Math.floor(s.y - h / 2 - 20)),
      width: Math.min(1280, w),
      height: Math.min(720, h),
    };
  });
}

async function shot(page, name) {
  await snapCam(page);
  const clip = await playerClip(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  if (clip) await page.screenshot({ path: path.join(OUT, `${name}-crop.png`), clip });
  console.log('  shot', name);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let server, browser;
  try {
    server = await startServer();
    console.log('server:', server.base);
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('[page] PAGEERROR:', String(e).slice(0, 200)));

    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn');
    await sleep(1500);
    if (!await waitChapterGone(page)) console.log('canh bao: chapter card chua mat');
    await sleep(800);
    check('vao game PLAYING', await ensurePlaying(page, 'sau deploy'));

    // Kiem tra sheet v11 dang dung + resolver tra khung dung
    const probe = await page.evaluate(() => {
      const g = window.game;
      const sh = g.assets.pixelOperatorSheets.VANGUARD;
      const p = g.player;
      p.aimAngle = Math.PI / 2; // S
      p.meleeAnimT = 0.14; p.meleeAnimDur = 0.28;
      const meleeS = p.sheetFrameV11();
      p.meleeAnimT = 0;
      p.aimAngle = 0; // E
      p.isMoving = true;
      const walkE = p.sheetFrameV11();
      p.isMoving = false;
      return {
        heroV11: !!sh.heroV11, rows: sh.rows, cols: sh.cols,
        imgOk: sh.img.complete && sh.img.naturalWidth === 512 && sh.img.naturalHeight === 1920,
        handE: sh.handByDir ? sh.handByDir.E : null,
        meleeS, walkE,
      };
    });
    console.log('  probe:', JSON.stringify(probe));
    check('sheet VANGUARD la heroV11 8x30', probe.heroV11 && probe.rows === 30 && probe.cols === 8);
    check('anh sheet load du 512x1920', probe.imgOk);
    check('hand E = (44,40)', probe.handE && probe.handE.x === 44 && probe.handE.y === 40);
    check('melee S khung hitFrame 2 = 122', probe.meleeS === 122, `duoc ${probe.meleeS}`);
    check('walk E trong hang 6 (48..55)', probe.walkE >= 48 && probe.walkE <= 55, `duoc ${probe.walkE}`);
    // Tra trang thai sach sau probe
    await page.evaluate(() => { const p = window.game.player; p.meleeAnimT = 0; p.isMoving = false; });

    // Dat nguoi choi ra bai dat trong (tim luc chay) thay vi san lang dong NPC —
    // anh lang lon xon, kho nhan ra player. Zombie WALKER ben canh lam thuoc ti le.
    const spot = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      const d = g.terrain.delta;
      for (let r = 500; r <= 1200; r += 50) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
          const x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r;
          const nearHouse = d.houses.some((h) => h.x < x + 500 && h.x + h.w > x - 200 && h.y < y + 200 && h.y + h.h > y - 260);
          if (!nearHouse && d.depthAt(x, y) === 0 && d.elevationAt(x, y) > 0.6 && d.depthAt(x + 300, y) === 0 && d.elevationAt(x + 300, y) > 0.6) return { x: Math.round(x), y: Math.round(y) };
        }
      }
      return { x: v.x + 700, y: v.y + 300 };
    });
    console.log('  open spot:', JSON.stringify(spot));
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y;
      g.player.aimAngle = Math.PI / 2;
      g.camera.snapTo(g.player.x, g.player.y);
      if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = g.player.x + 800; g.buffalo.y = g.player.y + 400; }
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
    }, spot);
    await sleep(900);
    await hideHud(page);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; });
    await sleep(600);

    // 1. Idle ngay (toan canh + crop)
    await shot(page, 'v11-day-idle-1280');
    // 2. Walk ngay: giu D, chup giua buoc
    await page.keyboard.down('KeyD');
    await sleep(450);
    await shot(page, 'v11-day-walk-1280');
    await page.keyboard.up('KeyD');
    await sleep(300);

    // 3-8. Anim dong bang (PAUSED): shoot / melee hitFrame / dash / throw / interact / hurt
    await freezeShot(page, 'v11-day-shoot-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = 0; p.shootAnimTimer = 0.10; // khung shoot 1 (el 0.067)
      g.state = 'PAUSED';
    });
    // Zombie lam bia cho melee: dat sat ben (trong tam dao) ngay truoc khi chup.
    await page.evaluate(() => {
      const g = window.game;
      const z = g.debugSpawnZombie('WALKER', 260);
      if (z) { z.x = g.player.x + 60; z.y = g.player.y + 10; z.speed = 0; z.emergeTimer = 0; z.maxHealth = 99999; z.health = 99999; }
    });
    await freezeShot(page, 'v11-day-melee-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2; p.meleeAnimT = 0.14; p.meleeAnimDur = 0.28; // khung hitFrame 2
      g.state = 'PAUSED';
    });
    // Don zombie bia sau melee — khong thi no danh player giua cac shot sau
    // (hurtFlashTimer trang) va chong len player.
    await page.evaluate(() => { window.game.zombies = []; });
    await freezeShot(page, 'v11-day-dash-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = 0; p.isDashing = true; p.dashTimer = 0.10; p.dashDir = { x: 1, y: 0 };
      g.state = 'PAUSED';
    });
    await freezeShot(page, 'v11-day-throw-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2; p.throwAnimT = 0.16; // khung throw 1 (el 0.08)
      g.state = 'PAUSED';
    });
    await freezeShot(page, 'v11-day-interact-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2; p.interactAnimT = 0.20; // khung interact 1
      g.state = 'PAUSED';
    });
    await freezeShot(page, 'v11-day-hurt-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2; p.hurtFlashTimer = 10;
      g.state = 'PAUSED';
    });

    // 9. Wade: tim nuoc gan lang, dich toi do, doi wadeDepth > 0 roi dong bang
    const wade = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      for (let r = 100; r < 2200; r += 60) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
          const x = v.x + Math.cos(a) * r, y = v.y + Math.sin(a) * r;
          if (g.terrain.delta.depthAt(x, y) > 0.05) return { x: Math.round(x), y: Math.round(y) };
        }
      }
      return null;
    });
    check('tim duoc cho nuoc de wade', !!wade, JSON.stringify(wade));
    if (wade) {
      await page.evaluate((w) => {
        const g = window.game;
        g.player.x = w.x; g.player.y = w.y;
        g.player.aimAngle = Math.PI / 2;
        g.camera.snapTo(w.x, w.y);
      }, wade);
      await sleep(800);
      const wd = await page.evaluate(() => window.game.player.wadeDepth);
      check('wadeDepth > 0', wd > 0, `wadeDepth=${wd}`);
      await freezeShot(page, 'v11-day-wade-1280', () => {
        const g = window.game;
        g.state = 'PAUSED';
      });
      // Ve lai bai dat trong
      await page.evaluate((sp) => {
        const g = window.game;
        g.player.x = sp.x; g.player.y = sp.y;
        g.player.aimAngle = Math.PI / 2;
        g.camera.snapTo(g.player.x, g.player.y);
      }, spot);
      await sleep(500);
    }

    // 10. Die: dat chet cach day 350ms -> khung die ~2-3
    await freezeShot(page, 'v11-day-die-1280', () => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2;
      p.isDead = true;
      p.deathAtMs = performance.now() - 350;
      g.state = 'PAUSED';
    });

    // 11. Dem: qua chuoi hoang hon roi chup idle + walk dem
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.65; });
    await sleep(1200);
    check('qua chuoi hoang hon, ve PLAYING', await ensurePlaying(page, 'sang dem'));
    await page.evaluate(() => {
      const g = window.game;
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = g.zombies.filter((z) => z.type === 'WALKER');
      const z = g.zombies[0];
      if (z) { z.x = g.player.x + 90; z.y = g.player.y + 10; z.speed = 0; z.emergeTimer = 0; z.maxHealth = 99999; z.health = 99999; }
      g.player.health = g.player.maxHealth;
    });
    await sleep(800);
    await shot(page, 'v11-night-idle-1280');
    await page.keyboard.down('KeyD');
    await sleep(450);
    await shot(page, 'v11-night-walk-1280');
    await page.keyboard.up('KeyD');

    // Ti le o lang: ve lai san, danh dau player bang chu noi 'HERO' de khoi nham NPC.
    await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      g.player.x = v.x + 120; g.player.y = v.y + 40;
      g.player.aimAngle = Math.PI / 2;
      g.player.isDead = false;
      g.player.health = g.player.maxHealth;
      g.camera.snapTo(g.player.x, g.player.y);
      g.dayCycle.time01 = 0.30;
      g.particles.spawnFloatingText('HERO', g.player.x, g.player.y - 70, '#ffe0a0', 14);
    });
    await sleep(400);
    await shot(page, 'v11-day-village-scale-1280');
  } catch (e) {
    console.error('shot_hero_v11: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) { console.log(`shot_hero_v11: ${fails} FAIL`); process.exit(1); }
  console.log('shot_hero_v11: OK');
})();
