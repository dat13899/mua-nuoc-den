// Debug 9: render co lap 1 SHELLBACK len canvas trang, quet pixel diem yeu.
// (Loai tru moi yeu to game/man test — chi test ham Zombie.render.)
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5279';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core']) {
  try { chromium = require(p).chromium; break; } catch {}
}
async function main() {
  const proc = spawn('node', ['node_modules/vite/bin/vite.js', '--port', PORT, '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(2000) }); if (r.ok) break; } catch {}
    }
    browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
    await page.goto(`http://localhost:${PORT}/?test=1&spawn=zom_shellback,zom_shielder`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await sleep(2000);
    const res = await page.evaluate(() => {
      const g = window.game;
      const ts = g.testScreen;
      const out = {};
      for (const p of ts.placed) {
        const z = p.zombie;
        if (!z) continue;
        // Canvas trang 200x200, zombie o (100,150), animClock=0 (alpha diem yeu 0,65).
        const c = document.createElement('canvas');
        c.width = 200; c.height = 200;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 200, 200);
        // Giong het man test: freezeTimer=1, animClock=0.6 (idle0).
        z.x = 100; z.y = 150; z.animClock = 0.6; z.freezeTimer = 1; z.walkCycle = 0; z.attackAnimTimer = 0; z.angle = 0; z.isDead = false;
        z.render(ctx, undefined, g.assets, false, {});
        const img = ctx.getImageData(0, 0, 200, 200).data;
        const countColor = (r0, g0, b0, tol) => {
          let n = 0; const pts = [];
          for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) {
            const i = (y * 200 + x) * 4;
            const d = Math.hypot(img[i] - r0, img[i + 1] - g0, img[i + 2] - b0);
            if (d <= tol) { n++; if (pts.length < 10) pts.push([x, y]); }
          }
          return { n, pts };
        };
        out[z.type] = {
          type: z.type, angle: z.angle, radius: z.radius,
          yellow_ffd27a_tol60: countColor(0xff, 0xd2, 0x7a, 60),
          red_ff5a3c_tol60: countColor(0xff, 0x5a, 0x3c, 60),
          shield_6a5a3a_tol40: countColor(0x6a, 0x5a, 0x3a, 40),
        };
      }
      return out;
    });
    console.log(JSON.stringify(res, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
