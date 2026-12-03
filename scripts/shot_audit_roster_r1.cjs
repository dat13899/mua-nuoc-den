// Scratch bu: chup lai BURROWER/CLIMBER/WISP (dong bang PAUSED) + dan lang co ten (dong bang).
// Dung: node scripts/shot_audit_roster_r1.cjs
// Anh ra: ~/workspace/pilot-previews/auditscene2x/roster/ (ghi de file cu neu trung ten? khong — ten -r1)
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
if (!chromium) { console.error('r1: FAIL — khong tim thay playwright-core.'); process.exit(1); }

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
        if ((await src.text()).includes('sheetFrameV11')) return { proc, base };
        break;
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5250-5252).');
}
async function dismissBlockingDialog(page) {
  const open = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.id : null; });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(600);
  return true;
}
async function ensurePlaying(page) {
  for (let i = 0; i < 12; i++) {
    if ((await page.evaluate(() => window.game && window.game.state)) === 'PLAYING') return true;
    if (await dismissBlockingDialog(page)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  return false;
}
async function waitChapterGone(page) {
  for (let i = 0; i < 40; i++) {
    const gone = await page.evaluate(() => { const c = document.querySelector('#chapterCard'); return !c || c.hasAttribute('hidden') || getComputedStyle(c).display === 'none'; });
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
async function pairClip(page, tx, ty) {
  return page.evaluate((t) => {
    const g = window.game;
    const p = g.camera.worldToScreen(g.player.x, g.player.y);
    const z = g.camera.worldToScreen(t.x, t.y);
    const x0 = Math.min(p.x, z.x), x1 = Math.max(p.x, z.x);
    const y0 = Math.min(p.y, z.y);
    const clip = { x: Math.max(0, Math.floor(x0 - 75)), y: Math.max(0, Math.floor(y0 - 118)), width: Math.min(1280, Math.ceil(x1 - x0 + 150)), height: Math.min(720, 165) };
    clip.y = Math.min(clip.y, 720 - clip.height);
    return clip;
  }, { x: tx, y: ty });
}

// Dat zombie canh hero, dong bang PAUSED, chup, tra ve PLAYING.
async function frozenZombieShot(page, type, tag) {
  const pos = await page.evaluate((type) => {
    const g = window.game;
    g.zombies = [];
    if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
    const z = g.debugSpawnZombie(type, 260);
    if (!z) return null;
    z.x = g.player.x + 110; z.y = g.player.y + 5;
    z.speed = 0; z.emergeTimer = 0; z.affix = 'NONE';
    z.maxHealth = 99999; z.health = 99999;
    z.submerged = false; z.v3Cooldown = 999; z.climbing = false;
    g.player.aimAngle = 0;
    g.player.health = g.player.maxHealth;
    g.state = 'PAUSED';
    return { x: Math.round(z.x), y: Math.round(z.y), sub: z.submerged };
  }, type);
  if (!pos) { console.log('  FAIL spawn ' + type); return; }
  await sleep(250);
  const clip = await pairClip(page, pos.x, pos.y);
  const name = `zom-${type.toLowerCase()}-${tag}-r1`;
  await page.screenshot({ path: path.join(OUT, `${name}.png`), clip });
  console.log('  shot', name, 'submerged=' + pos.sub);
  await page.evaluate(() => { window.game.state = 'PLAYING'; });
  await sleep(300);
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
    await waitChapterGone(page);
    await sleep(800);
    console.log('PLAYING:', await ensurePlaying(page));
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
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y; g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      if (g.buffalo) { g.buffalo.riding = false; g.buffalo.x = g.player.x + 800; g.buffalo.y = g.player.y + 400; }
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
    }, spot);
    await sleep(900);
    await hideHud(page);
    await page.evaluate(() => { window.game.dayCycle.time01 = 0.30; window.game.prevDayTime = 0.30; });
    await sleep(600);

    // --- Ngay, dong bang: burrower / climber / wisp ---
    for (const t of ['BURROWER', 'CLIMBER', 'WISP']) await frozenZombieShot(page, t, 'day');

    // --- NPC ngay, dong bang: dich hero toi canh tung dan roi PAUSED ---
    const folk = await page.evaluate(() => {
      const g = window.game;
      const NAMES = ['Anh Sáu', 'Cô Ba', 'Bác Tám', 'Chị Tư', 'Ông Ba', 'Bà Hai', 'Chú Bảy', 'Dì Út', 'Anh Hai', 'Cô Năm', 'Bác Chín', 'Chị Sáu', 'Ông Bảy', 'Bà Tư', 'Chú Năm', 'Dì Ba', 'Anh Tư', 'Cô Tám', 'Bác Hai', 'Chị Bảy'];
      return (g.people || []).map((p) => ({ folkId: p.folkId ?? null, name: p.folkId ? NAMES[(p.folkId - 1) % 20] : null, x: Math.round(p.x), y: Math.round(p.y) }));
    });
    const named = folk.filter((f) => f.folkId).slice(0, 8);
    for (const f of named) {
      const slug = f.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-');
      const pos = await page.evaluate((o) => {
        const g = window.game;
        const p = (g.people || []).find((v) => v.folkId === o.folkId);
        if (!p) return null;
        g.player.x = p.x + 100; g.player.y = p.y + 5;
        g.player.aimAngle = Math.PI;
        g.camera.snapTo(g.player.x, g.player.y);
        g.state = 'PAUSED';
        return { x: Math.round(p.x), y: Math.round(p.y) };
      }, { folkId: f.folkId });
      if (!pos) { console.log('  SKIP npc ' + f.name + ' (khong tim thay)'); continue; }
      await sleep(250);
      const clip = await pairClip(page, pos.x, pos.y);
      await page.screenshot({ path: path.join(OUT, `npc-${slug}-day-r1.png`), clip });
      console.log('  shot npc-' + slug + '-day-r1');
      await page.evaluate(() => { window.game.state = 'PLAYING'; });
      await sleep(300);
    }
    // 2 dan dam dong, dong bang.
    const crowd = folk.filter((f) => !f.folkId).slice(0, 2);
    for (let i = 0; i < crowd.length; i++) {
      const f = crowd[i];
      const pos = await page.evaluate((o) => {
        const g = window.game;
        const p = (g.people || []).find((v) => Math.round(v.x) === o.x && Math.round(v.y) === o.y);
        if (!p) return null;
        g.player.x = p.x + 100; g.player.y = p.y + 5;
        g.player.aimAngle = Math.PI;
        g.camera.snapTo(g.player.x, g.player.y);
        g.state = 'PAUSED';
        return { x: Math.round(p.x), y: Math.round(p.y) };
      }, { x: f.x, y: f.y });
      if (!pos) { console.log('  SKIP crowd ' + i); continue; }
      await sleep(250);
      const clip = await pairClip(page, pos.x, pos.y);
      await page.screenshot({ path: path.join(OUT, `npc-crowd-${i + 1}-day-r1.png`), clip });
      console.log('  shot npc-crowd-' + (i + 1) + '-day-r1');
      await page.evaluate(() => { window.game.state = 'PLAYING'; });
      await sleep(300);
    }

    // --- Sang dem, dong bang: burrower / climber / wisp ---
    await page.evaluate((sp) => {
      const g = window.game;
      g.player.x = sp.x; g.player.y = sp.y; g.player.aimAngle = 0;
      g.camera.snapTo(g.player.x, g.player.y);
      g.dayCycle.time01 = 0.65; g.prevDayTime = 0.65;
    }, spot);
    await sleep(1200);
    console.log('PLAYING sau hoang hon:', await ensurePlaying(page));
    await page.evaluate(() => {
      const g = window.game;
      if (g.spawner) { g.spawner.zombiesRemainingToSpawn = 0; g.spawner.totalZombiesInWave = 0; }
      g.zombies = [];
      g.player.health = g.player.maxHealth;
      g.dayCycle.time01 = 0.70; g.prevDayTime = 0.70;
    });
    await sleep(800);
    for (const t of ['BURROWER', 'CLIMBER', 'WISP']) await frozenZombieShot(page, t, 'night');
  } catch (e) {
    console.error('r1: FAIL —', String(e).slice(0, 300));
    process.exit(1);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.proc.kill('SIGTERM');
  }
  console.log('r1: OK');
})();
