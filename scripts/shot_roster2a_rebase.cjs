// Scratch: chup lineup 5 zombie moi dot 2 (17-21) sau rebase len master 5577fcf.
// Dung: node scripts/shot_roster2a_rebase.cjs
// Anh ra: ~/workspace/pilot-previews/roster2a-rebase-*.png
// Khong wire vao npm run check.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'roster2a-rebase');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_roster2a_rebase: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
        const src = await fetch(base + 'src/zombie.ts', { signal: AbortSignal.timeout(5000) });
        const txt = await src.text();
        if (txt.includes('LEECHER') && txt.includes('MENDER')) return { proc, base };
        console.log(`  cong ${port} phuc vu code la (khong co LEECHER/MENDER) — bo qua`);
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
    // textCanvas ve FPS + chu noi — an luon cho anh sach (the gioi o gameCanvas).
    const tc = document.getElementById('textCanvas');
    if (tc) tc.style.display = 'none';
  });
}
async function showHud(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('body > *:not(#gameStage):not(dialog)')) el.style.display = '';
    for (const el of document.querySelectorAll('#gameStage > :not(canvas)')) el.style.display = '';
    const tc = document.getElementById('textCanvas');
    if (tc) tc.style.display = '';
  });
}

const TYPES5 = ['LEECHER', 'SLAMMER', 'BLINDER', 'SCREAMER', 'MENDER'];

async function lineup(page) {
  // Hang 5 loai phia TREN nguoi choi (doc nhu anh cu), dung yen.
  return page.evaluate((types) => {
    const g = window.game;
    const px = g.player.x, py = g.player.y;
    const offs = [-200, -100, 0, 100, 200];
    const out = [];
    for (let i = 0; i < types.length; i++) {
      const z = g.debugSpawnZombie(types[i], 260);
      if (!z) { out.push({ type: types[i], ok: false }); continue; }
      z.x = px + offs[i];
      z.y = py - 150;
      z.speed = 0;
      z.emergeTimer = 0;
      // Chong thap canh/cho Muc ban chet giua cac anh (BLINDER 70 HP da chet 1 lan).
      z.maxHealth = 99999;
      z.health = 99999;
      out.push({ type: types[i], ok: true, x: Math.round(z.x), y: Math.round(z.y) });
    }
    return out;
  }, TYPES5);
}

async function reposition(page) {
  // Dat lai hang truoc moi anh: game tinh lai speed tu config moi tick nen
  // speed=0 chi giu duoc ~1s — quai bo ve phia nguoi choi va cum lai.
  await page.evaluate((types) => {
    const g = window.game;
    const px = g.player.x, py = g.player.y;
    const offs = [-200, -100, 0, 100, 200];
    for (let i = 0; i < types.length; i++) {
      const z = g.zombies.find((zz) => zz.type === types[i]);
      if (!z) continue;
      z.x = px + offs[i];
      z.y = py - 150;
      z.speed = 0;
      z.emergeTimer = 0;
      z.maxHealth = 99999;
      z.health = 99999;
    }
  }, TYPES5);
  await sleep(400);
}

async function rowClip(page) {
  // Bbox man hinh cua hang 5 con (qua camera) de crop anh lineup.
  return page.evaluate((types) => {
    const g = window.game;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const t of types) {
      const z = g.zombies.find((zz) => zz.type === t);
      if (!z) continue;
      const s = g.camera.worldToScreen(z.x, z.y);
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    if (minX > maxX) return null;
    const pad = 70;
    return {
      x: Math.max(0, Math.floor(minX - pad)),
      y: Math.max(0, Math.floor(minY - pad - 40)),
      width: Math.min(1280, Math.ceil(maxX - minX + pad * 2)),
      height: Math.min(720, Math.ceil(maxY - minY + pad * 2 + 40)),
    };
  }, TYPES5);
}

async function setAffixes(page, affixes) {
  return page.evaluate((affixes) => {
    const g = window.game;
    const types = ['LEECHER', 'SLAMMER', 'BLINDER', 'SCREAMER', 'MENDER'];
    const out = [];
    for (let i = 0; i < types.length; i++) {
      let z = g.zombies.find((zz) => zz.type === types[i]);
      if (!z) {
        // Neu con nao da chet truoc khi gan affix thi spawn lai dung vi tri hang.
        z = g.debugSpawnZombie(types[i], 260);
        if (!z) { out.push({ type: types[i], ok: false }); continue; }
        const offs = [-200, -100, 0, 100, 200];
        z.x = g.player.x + offs[i];
        z.y = g.player.y - 150;
        z.emergeTimer = 0;
      }
      z.affix = affixes[i];
      z.speed = 0;
      z.maxHealth = 99999;
      z.health = 99999;
      out.push({ type: types[i], affix: z.affix });
    }
    return out;
  }, affixes);
}

async function clearWave(page) {
  // Sau khi qua chuoi hoang hon: dung wave dem sinh them + don quai la khoi san.
  await page.evaluate((types) => {
    const g = window.game;
    if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
    g.zombies = g.zombies.filter((z) => types.includes(z.type));
    g.player.health = g.player.maxHealth;
  }, TYPES5);
}

async function shotRow(page, name) {
  const clip = await rowClip(page);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  if (clip) await page.screenshot({ path: path.join(OUT, `${name}-crop.png`), clip });
  console.log('  shot', name, clip ? `(crop ${clip.width}x${clip.height})` : '(khong crop duoc)');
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

    // Ra dat trong phia dong-bac san lang de hang zombie doc duoc.
    await page.evaluate(() => {
      const g = window.game;
      const v = g.terrain.delta.village;
      g.player.x = v.x + 420; g.player.y = v.y - 200;
      // Snap camera ngay — khong snap thi camera lerp ~1s sau teleport, anh
      // ngay chup som se lech crop khoi hang zombie.
      g.camera.snapTo(g.player.x, g.player.y);
      if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = v.x + 800; g.buffalo.y = v.y + 400; }
    });
    await sleep(900);
    await hideHud(page);

    // Ban ngay, hang 5 loai.
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; });
    await sleep(600);
    const spawned = await lineup(page);
    check('spawn du 5 loai moi', spawned.every((s) => s.ok), spawned.map((s) => `${s.type}:${s.ok ? 'ok' : 'FAIL'}`).join(' '));
    await reposition(page);
    await shotRow(page, 'roster2a-rebase-day-1280');

    // Sang dem: time01 nhay qua nguong chap toi -> mo chuoi dialog phuoc/khan/draft,
    // phai bam qua het moi thay duoc san dem.
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.65; });
    await sleep(1200);
    check('qua chuoi hoang hon, ve PLAYING', await ensurePlaying(page, 'sang dem'));
    await clearWave(page);
    await reposition(page);
    await shotRow(page, 'roster2a-rebase-night-1280');

    // Dem + affix moi con 1 loai.
    const aff = await setAffixes(page, ['SHOCK', 'BLAZING', 'ARMORED', 'VAMPIRIC', 'SHOCK']);
    check('gan affix du 5 con', aff.every((a) => a.affix && a.affix !== 'NONE'), aff.map((a) => `${a.type}:${a.affix}`).join(' '));
    await reposition(page);
    await shotRow(page, 'roster2a-rebase-night-affix-1280');

    // Codex tab quai: du 21 the (mo lai HUD truoc khi mo dialog).
    await showHud(page);
    await page.evaluate(() => { window.game.ui.openCodexDialog(window.game.meta); });
    await sleep(800);
    await page.evaluate(() => { document.querySelector('[data-codex="enemies"]')?.click(); });
    await sleep(800);
    const codexCount = await page.evaluate(() => document.querySelectorAll('#codexContent .armory-item').length);
    check('codex du 21 the', codexCount === 21, `dem duoc ${codexCount}`);
    await page.screenshot({ path: path.join(OUT, 'roster2a-rebase-codex-1280.png') });
    console.log('  shot codex-1280');
  } catch (e) {
    console.error('shot_roster2a_rebase: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  if (fails) { console.log(`shot_roster2a_rebase: ${fails} FAIL`); process.exit(1); }
  console.log('shot_roster2a_rebase: OK');
})();
