// Tim nuoc that cho wade + chan doan freeze + chup die ngay lap tuc.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'matrix');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu tiep */ }
}
async function main() {
  // Goi vite truc tiep bang node (argv khong chua 'vite --port 526' -> khong bi
  // pkill rong cua agent khac giet nham).
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', '5261', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://localhost:5261/', { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 300)));
    await page.goto('http://localhost:5261/', { waitUntil: 'load', timeout: 60000 });
    let ok = false;
    for (let i = 0; i < 12; i++) {
      try { ok = await page.evaluate(() => !!window.game); } catch {}
      if (ok) break;
      await sleep(5000);
    }
    if (!ok) { console.log('no game'); return; }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game; if (!g) return;
      g.state = 'PLAYING';
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
    });
    await sleep(12000);
    await page.evaluate(() => { const g = window.game; if (g) g.state = 'PLAYING'; });
    const crop = async (name) => {
      const data = await page.evaluate(() => {
        const g = window.game;
        const sc = g.glCompositor.sceneCanvas;
        const s = 200, x0 = Math.floor(sc.width / 2 - s / 2), y0 = Math.floor(sc.height / 2 - s / 2);
        const c = document.createElement('canvas');
        c.width = s * 4; c.height = s * 4;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, x0, y0, s, s, 0, 0, s * 4, s * 4);
        return c.toDataURL('image/png');
      });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      console.log('  shot:', name);
    };
    const state = () => page.evaluate(() => {
      const g = window.game;
      const vis = [];
      document.querySelectorAll('[id]').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.display !== 'none' && el.getBoundingClientRect().width > 300 && el.getBoundingClientRect().height > 150) vis.push(el.id);
      });
      return { state: g.state, wade: g.player.wadeDepth, px: Math.round(g.player.x), py: Math.round(g.player.y), vis };
    });
    console.log('state0:', JSON.stringify(await state()));
    // Tim nuoc: thu dich player theo vong tron quanh diem spawn, doc wadeDepth
    const found = await page.evaluate(async () => {
      const g = window.game; const p = g.player;
      const ox = p.x, oy = p.y;
      for (let r = 100; r <= 900; r += 100) {
        for (let a = 0; a < 8; a++) {
          const x = ox + Math.cos(a * Math.PI / 4) * r;
          const y = oy + Math.sin(a * Math.PI / 4) * r;
          p.x = x; p.y = y;
          await new Promise((res) => setTimeout(res, 350));
          if (p.wadeDepth > 0) return { x, y, wade: p.wadeDepth };
        }
      }
      p.x = ox; p.y = oy;
      return null;
    });
    console.log('water:', JSON.stringify(found));
    if (found) {
      await page.evaluate(() => { const p = window.game.player; p.aimAngle = Math.PI / 2; p.isMoving = true; });
      await sleep(600);
      await crop('day-wade-natural');
      console.log('state after wade:', JSON.stringify(await state()));
    }
    // die: chup ngay lap tuc, khong doi
    await page.evaluate(() => {
      const g = window.game; const p = g.player;
      p.aimAngle = Math.PI / 2;
      p.isDead = true; p.deathAtMs = performance.now() - 250;
    });
    await crop('day-die-fast');
    await sleep(100);
    await crop('day-die-fast2');
    console.log('state after die:', JSON.stringify(await state()));
    console.log('DONE');
  } finally {
    if (browser) await browser.close();
    proc.kill('SIGTERM');
  }
}
main().catch((e) => { console.error('FAIL:', e); process.exit(1); });
