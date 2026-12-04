// Chup anh man test de xem mat (KHONG vao chuoi check).
// Dung: node scripts/shot_test_screen.cjs
// Anh ra: ~/workspace/pilot-previews/testscreen-*.png
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of [
  '/home/hatch/workspace/.pw/node_modules/playwright-core',
  'playwright-core',
  '/tmp/pw-shot/node_modules/playwright-core',
]) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) {
  console.error('shot_test_screen: FAIL — khong tim thay playwright-core.');
  process.exit(1);
}

async function startServer() {
  for (const port of [5260, 5261, 5262]) {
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
  throw new Error('khong khoi dong duoc vite dev server (cong 5260-5262).');
}

async function main() {
  const { proc, base } = await startServer();
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  try {
    const shots = [
      { name: 'testscreen-empty-1280', url: '?test=1', w: 1280, h: 720, setup: null },
      { name: 'testscreen-spawn-1280', url: '?test=1&spawn=npc_anh_sau_canh_gac,poi_bep_lua,obj_tre,obj_dua,zom_tank_shock', w: 1280, h: 720, setup: null },
      { name: 'testscreen-spawn-844', url: '?test=1&spawn=npc_anh_sau_canh_gac,poi_bep_lua,obj_tre,obj_dua,zom_tank_shock', w: 844, h: 390, setup: null },
      { name: 'testscreen-night-zoom2-1280', url: '?test=1&spawn=npc_co_ba_nong_dan,poi_gieng,zom_walker,zom_boss', w: 1280, h: 720, setup: 'night-zoom2' },
      { name: 'testscreen-night-affix-1280', url: '?test=1&spawn=zom_walker_shock,zom_walker_blazing,zom_walker_armored,zom_walker_vampiric', w: 1280, h: 720, setup: 'night-zoom2' },
      { name: 'testscreen-zom-1280', url: '?test=1&spawn=zom_walker,zom_runner,zom_tank,zom_spitter,zom_wisp,zom_boss,zom_boss_overlord', w: 1280, h: 720, setup: null },
      { name: 'testscreen-poi-vat-1280', url: '?test=1&spawn=poi_gieng,poi_den_me,poi_ban_tho,obj_nha_san,obj_ghe_cho,obj_thap_trong', w: 1280, h: 720, setup: null },
    ];
    for (const s of shots) {
      const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
      page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_TUNNEL/.test(m.text())) errors.push(`${s.name}: ${m.text()}`); });
      await page.goto(base + s.url, { waitUntil: 'domcontentloaded' });
      // Cho game boot + man test mo + sheet load xong.
      let open = false;
      for (let i = 0; i < 40; i++) {
        open = await page.evaluate(() => Boolean(window.game?.testScreen?.isOpen));
        if (open) break;
        await sleep(500);
      }
      if (!open) { console.error(`  FAIL ${s.name}: man test khong mo`); await page.close(); continue; }
      await sleep(2500);
      if (s.setup === 'night-zoom2') {
        await page.evaluate(() => {
          const g = window.game;
          g.testScreen.isNight = true;
          g.testScreen.zoom = 2;
          g.testScreen.collapsePanel();
        });
        await sleep(800);
      }
      await page.screenshot({ path: path.join(OUT, `${s.name}.png`) });
      console.log(`  OK ${s.name}.png`);
      await page.close();
    }
    // --- Tuong tac that: chon muc -> bam san de dat -> doi khung -> copy link -> F9 ---
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      page.on('pageerror', (e) => errors.push(`interact: ${e.message}`));
      await page.goto(base + '?test=1', { waitUntil: 'domcontentloaded' });
      for (let i = 0; i < 40; i++) {
        if (await page.evaluate(() => Boolean(window.game?.testScreen?.isOpen))) break;
        await sleep(500);
      }
      await sleep(2000);
      // Chon muc NPC dau tien trong danh sach.
      await page.click('#testScreenPanel button >> text=Anh Sáu — Canh gác');
      await sleep(300);
      // Bam vao san (phai cua panel) de dat.
      await page.mouse.click(900, 400);
      await sleep(500);
      const placed1 = await page.evaluate(() => window.game.testScreen.placed.length);
      console.log(`  interact: placed sau khi bam san = ${placed1}`);
      if (placed1 !== 1) errors.push(`interact: dat bang chuot that bai (placed=${placed1})`);
      // Doi khung bang phim . (Period).
      await page.keyboard.press('Period');
      await sleep(300);
      const frame = await page.evaluate(() => window.game.testScreen.frame);
      console.log(`  interact: frame sau khi bam . = ${frame}`);
      if (frame !== 1) errors.push(`interact: doi khung that bai (frame=${frame})`);
      // Copy link: bam nut, doc feedback.
      await page.click('#testScreenPanel button >> text=Sao chép link');
      await sleep(500);
      const fb = await page.evaluate(() => [...document.querySelectorAll('#testScreenPanel span')].map((e) => e.textContent).join(' | '));
      console.log(`  interact: feedback copy = ${JSON.stringify(fb)}`);
      const link = await page.evaluate(() => window.game.testScreen.spawnLink('npc_anh_sau_canh_gac'));
      console.log(`  interact: link mau = ${link}`);
      if (!link.includes('?test=1&spawn=npc_anh_sau_canh_gac')) errors.push('interact: link sai dinh dang');
      await page.screenshot({ path: path.join(OUT, 'testscreen-interact-1280.png') });
      console.log('  OK testscreen-interact-1280.png');
      // F9 dong -> mo lai.
      await page.keyboard.press('F9');
      await sleep(300);
      const closed = await page.evaluate(() => !window.game.testScreen.isOpen);
      await page.keyboard.press('F9');
      await sleep(300);
      const reopened = await page.evaluate(() => window.game.testScreen.isOpen);
      console.log(`  interact: F9 dong=${closed} mo-lai=${reopened}`);
      if (!closed || !reopened) errors.push('interact: F9 dong/mo that bai');
      // Xoa bang cach bam vao vat da dat.
      await page.mouse.click(900, 400);
      await sleep(400);
      const placed2 = await page.evaluate(() => window.game.testScreen.placed.length);
      console.log(`  interact: placed sau khi bam vao vat de xoa = ${placed2}`);
      if (placed2 !== 0) errors.push(`interact: xoa bang chuot that bai (placed=${placed2})`);
      await page.close();
    }
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
  }
  if (errors.length > 0) {
    console.error('Console/page errors:');
    for (const e of errors.slice(0, 10)) console.error('  ' + e);
    process.exit(1);
  }
  console.log('shot_test_screen OK');
}

main().catch((e) => { console.error('shot_test_screen: FAIL —', e.message); process.exit(1); });
