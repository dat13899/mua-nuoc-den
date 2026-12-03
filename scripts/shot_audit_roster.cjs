// Scratch: ra 21 loai zombie + NPC o SCENE_MUL=2 (1:1) — ngay/dem, canh hero.
// Dung: node scripts/shot_audit_roster.cjs
// Anh ra: ~/workspace/pilot-previews/auditscene2x/roster/
// Khong wire vao npm run check. CHI DOC + CHUP, khong sua code game.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'auditscene2x', 'roster');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_audit_roster: FAIL — khong tim thay playwright-core.'); process.exit(1); }

const TYPES21 = ['WALKER', 'RUNNER', 'TANK', 'EXPLODER', 'SPITTER', 'STALKER', 'SUMMONER',
  'SWIMMER', 'GRABBER', 'DIVER', 'CLIMBER', 'BURROWER', 'WISP', 'CHARGER', 'THROWER',
  'LEECHER', 'SLAMMER', 'BLINDER', 'SCREAMER', 'MENDER'];
const SLUG = { WALKER: 'walker', RUNNER: 'runner', TANK: 'tank', EXPLODER: 'exploder', SPITTER: 'spitter', STALKER: 'stalker', SUMMONER: 'summoner', SWIMMER: 'swimmer', GRABBER: 'grabber', DIVER: 'diver', CLIMBER: 'climber', BURROWER: 'burrower', WISP: 'wisp', CHARGER: 'charger', THROWER: 'thrower', LEECHER: 'leecher', SLAMMER: 'slammer', BLINDER: 'blinder', SCREAMER: 'screamer', MENDER: 'mender' };

let fails = 0;
function check(name, cond, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else { fails++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function startServer() {
  for (const port of [5250, 5251, 5252]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5250-5252).');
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
  for (let i = 0; i < 12; i++) {
    const st = await page.evaluate(() => window.game ? window.game.state : null);
    if (st === 'PLAYING') return true;
    if (await dismissBlockingDialog(page, label)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  console.log(`  [${label}] VAN KHONG PLAYING:`, await page.evaluate(() => window.game && window.game.state));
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

// Crop quanh player + 1 muc tieu (world coords) — tra clip CSS px.
async function pairClip(page, tx, ty) {
  return page.evaluate((t) => {
    const g = window.game;
    const p = g.camera.worldToScreen(g.player.x, g.player.y);
    const z = g.camera.worldToScreen(t.x, t.y);
    const x0 = Math.min(p.x, z.x), x1 = Math.max(p.x, z.x);
    const y0 = Math.min(p.y, z.y);
    const clip = {
      x: Math.max(0, Math.floor(x0 - 75)),
      y: Math.max(0, Math.floor(y0 - 118)),
      width: Math.min(1280, Math.ceil(x1 - x0 + 150)),
      height: Math.min(720, Math.ceil(165)),
    };
    clip.y = Math.min(clip.y, 720 - clip.height);
    return clip;
  }, { x: tx, y: ty });
}

async function spawnBesideHero(page, type) {
  return page.evaluate((type) => {
    const g = window.game;
    g.zombies = [];
    if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
    const z = g.debugSpawnZombie(type, 260);
    if (!z) return null;
    z.x = g.player.x + 110; z.y = g.player.y + 5;
    z.speed = 0; z.emergeTimer = 0; z.affix = 'NONE';
    z.maxHealth = 99999; z.health = 99999;
    g.player.aimAngle = 0; // hero nhin sang phai, ve phia zombie
    g.player.health = g.player.maxHealth;
    return { x: Math.round(z.x), y: Math.round(z.y) };
  }, type);
}

async function reposition(page, type) {
  await page.evaluate((type) => {
    const g = window.game;
    const z = g.zombies.find((zz) => zz.type === type);
    if (!z) return;
    z.x = g.player.x + 110; z.y = g.player.y + 5;
    z.speed = 0; z.emergeTimer = 0; z.affix = 'NONE';
    z.maxHealth = 99999; z.health = 99999;
    g.player.aimAngle = 0;
    g.player.health = g.player.maxHealth;
  }, type);
  await sleep(350);
}

async function shotType(page, type, tag) {
  const pos = await spawnBesideHero(page, type);
  if (!pos) { console.log(`  FAIL spawn ${type}`); fails++; return; }
  await sleep(450);
  await reposition(page, type);
  const clip = await pairClip(page, pos.x, pos.y);
  const name = `zom-${SLUG[type]}-${tag}`;
  await page.screenshot({ path: path.join(OUT, `${name}.png`), clip });
  console.log('  shot', name, `(clip ${clip.width}x${clip.height})`);
}

async function lineup(page, tag) {
  // 3 hang x 7 con quanh player (player o giua hang 2), chup toan canh.
  await page.evaluate((types) => {
    const g = window.game;
    g.zombies = [];
    if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
    const px = g.player.x, py = g.player.y;
    types.forEach((t, i) => {
      const z = g.debugSpawnZombie(t, 260);
      if (!z) return;
      const col = i % 7, row = Math.floor(i / 7);
      z.x = px - 390 + col * 130;
      z.y = py - 200 + row * 160;
      z.speed = 0; z.emergeTimer = 0; z.affix = 'NONE';
      z.maxHealth = 99999; z.health = 99999;
    });
    g.player.health = g.player.maxHealth;
  }, TYPES21);
  await sleep(600);
  await page.evaluate((types) => {
    const g = window.game;
    const px = g.player.x, py = g.player.y;
    types.forEach((t, i) => {
      const z = g.zombies.find((zz) => zz.type === t);
      if (!z) return;
      const col = i % 7, row = Math.floor(i / 7);
      z.x = px - 390 + col * 130;
      z.y = py - 200 + row * 160;
      z.speed = 0; z.emergeTimer = 0;
      z.maxHealth = 99999; z.health = 99999;
    });
  }, TYPES21);
  await sleep(400);
  await page.screenshot({ path: path.join(OUT, `lineup-21-${tag}.png`) });
  console.log('  shot lineup-21-' + tag);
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

    // Bai dat trong gan lang (copy hero v11).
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
      g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = g.player.x + 800; g.buffalo.y = g.player.y + 400; }
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
    }, spot);
    await sleep(900);
    await hideHud(page);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; window.game.prevDayTime = 0.30; });
    await sleep(600);

    // --- BAN NGAY: tung loai canh hero ---
    for (const t of TYPES21) await shotType(page, t, 'day');
    // --- Lineup ngay ---
    await lineup(page, 'day');

    // --- NPC BAN NGAY: san lang ---
    const folk = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      g.player.x = v.x + 60; g.player.y = v.y + 30;
      g.player.aimAngle = Math.PI / 2;
      g.camera.snapTo(g.player.x, g.player.y);
      g.zombies = [];
      const NAMES = ['Anh Sáu', 'Cô Ba', 'Bác Tám', 'Chị Tư', 'Ông Ba', 'Bà Hai', 'Chú Bảy', 'Dì Út', 'Anh Hai', 'Cô Năm', 'Bác Chín', 'Chị Sáu', 'Ông Bảy', 'Bà Tư', 'Chú Năm', 'Dì Ba', 'Anh Tư', 'Cô Tám', 'Bác Hai', 'Chị Bảy'];
      return (g.people || []).map((p) => ({
        folkId: p.folkId ?? null, name: p.folkId ? NAMES[(p.folkId - 1) % 20] : null,
        x: Math.round(p.x), y: Math.round(p.y), state: p.state, role: p.role || p.folkRole || null,
      }));
    });
    console.log('  people:', JSON.stringify(folk));
    await sleep(800);
    await page.screenshot({ path: path.join(OUT, 'npc-plaza-day.png') });
    console.log('  shot npc-plaza-day');
    // Tung dan co ten: dich hero toi canh ho, chup cap doi.
    const named = folk.filter((f) => f.folkId);
    for (const f of named.slice(0, 12)) {
      const slug = f.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-');
      const pos = await page.evaluate(({ fx, fy }) => {
        const g = window.game;
        g.player.x = fx + 100; g.player.y = fy + 5;
        g.player.aimAngle = Math.PI; // nhin sang trai, ve phia dan
        g.camera.snapTo(g.player.x, g.player.y);
        return { x: fx, y: fy };
      }, { fx: f.x, fy: f.y });
      await sleep(600);
      const clip = await pairClip(page, pos.x, pos.y);
      await page.screenshot({ path: path.join(OUT, `npc-${slug}-day.png`), clip });
      console.log('  shot npc-' + slug + '-day');
    }
    // 2 dan dam dong (khong ten).
    const crowd = folk.filter((f) => !f.folkId).slice(0, 2);
    for (let i = 0; i < crowd.length; i++) {
      const f = crowd[i];
      const pos = await page.evaluate(({ fx, fy }) => {
        const g = window.game;
        g.player.x = fx + 100; g.player.y = fy + 5;
        g.player.aimAngle = Math.PI;
        g.camera.snapTo(g.player.x, g.player.y);
        return { x: fx, y: fy };
      }, { fx: f.x, fy: f.y });
      await sleep(600);
      const clip = await pairClip(page, pos.x, pos.y);
      await page.screenshot({ path: path.join(OUT, `npc-crowd-${i + 1}-day.png`), clip });
      console.log('  shot npc-crowd-' + (i + 1) + '-day');
    }

    // --- SANG DEM ---
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y;
      g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      g.dayCycle.time01 = 0.65; g.prevDayTime = 0.65;
    }, spot);
    await sleep(1200);
    check('qua chuoi hoang hon, ve PLAYING', await ensurePlaying(page, 'sang dem'));
    await page.evaluate(() => {
      const g = window.game;
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
      g.player.health = g.player.maxHealth;
      g.dayCycle.time01 = 0.70; g.prevDayTime = 0.70;
    });
    await sleep(800);

    // --- BAN DEM: tung loai canh hero ---
    for (const t of TYPES21) await shotType(page, t, 'night');
    // --- Lineup dem ---
    await lineup(page, 'night');

    // --- NPC BAN DEM: san lang + bep lua (Ba Ngoai) ---
    const camp = await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      const cf = (g.parallax && g.parallax.campfires && g.parallax.campfires[0]) || { x: v.x, y: v.y - 70 };
      g.player.x = cf.x + 130; g.player.y = cf.y + 20;
      g.player.aimAngle = Math.PI;
      g.camera.snapTo(g.player.x, g.player.y);
      g.zombies = [];
      return { x: Math.round(cf.x), y: Math.round(cf.y) };
    });
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, 'npc-plaza-night.png') });
    console.log('  shot npc-plaza-night');
    const clipC = await pairClip(page, camp.x, camp.y);
    await page.screenshot({ path: path.join(OUT, 'npc-campfire-night.png'), clip: clipC });
    console.log('  shot npc-campfire-night (khu bep lua — Ba Ngoai ngoi dem o day neu co)');
  } catch (e) {
    console.error('shot_audit_roster: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) { console.log(`shot_audit_roster: ${fails} FAIL`); process.exit(1); }
  console.log('shot_audit_roster: OK');
})();
