// Debug 6: chup freeze SHIELDER (khien truoc mat) + SHELLBACK (diem yeu sau lung).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const OUT = path.join(__dirname, 'out');
const PREV = path.join(process.env.HOME ?? '/home/hatch', 'workspace', 'pilot-previews', 'zombie-mech');
const HOME = process.env.HOME ?? '/home/hatch';
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const PORT = '5276';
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
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 12; i++) {
      try { if (await page.evaluate(() => !!window.game)) break; } catch {}
      await sleep(5000);
    }
    await page.evaluate(() => { window.game.startNewRun('VANGUARD', 'NORMAL'); });
    await sleep(4000);
    await page.evaluate(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      document.querySelectorAll('#chapterCard,.dialog,#dialogBox,#introCard').forEach((el) => { el.style.display = 'none'; });
      g.state = 'PLAYING'; g.dayCycle.time01 = 0.15; g.dayCycle.prevDayTime = 0.15;
      g.dog.x = g.player.x + 1000; g.dog.y = g.player.y + 1000;
    });
    await sleep(2000);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const cropAt = async (name, wx, wy, size = 200) => {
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
      console.log('shot: ' + name);
    };
    const freeze = () => ev(() => { const g = window.game; g.state = 'PAUSED'; g.menuDirty = true; });
    const resume = () => ev(() => {
      const g = window.game;
      document.querySelectorAll('dialog[open]').forEach((d) => { d.returnValue = 'resume'; d.close(); });
      g.state = 'PLAYING';
    });

    // SHIELDER: dung truoc mat nguoi choi (quay ve phia nguoi choi), khien o truoc.
    let sh = await ev(() => { const g = window.game; const z = g.debugSpawnZombie('SHIELDER', 200); z.x = g.player.x + 150; z.y = g.player.y; z.angle = Math.atan2(g.player.y - z.y, g.player.x - z.x); return { id: z.id, x: z.x, y: z.y }; });
    await sleep(800);
    await freeze();
    await sleep(400);
    // Lay vi tri LIVE luc freeze (zombie di chuyen trong luc cho) roi moi crop.
    let shLive = await ev((id) => { const g = window.game; const z = g.zombies.find((zz) => zz.id === id); return z ? { x: z.x, y: z.y } : null; }, sh.id);
    await cropAt('shielder-front', shLive.x, shLive.y);
    await resume();
    await sleep(500);

    // SHELLBACK: quay lung ve nguoi choi (mat ve +x), diem yeu vang o sau lung.
    let sb = await ev(() => { const g = window.game; g.zombies.length = 0; const z = g.debugSpawnZombie('SHELLBACK', 200); z.x = g.player.x + 150; z.y = g.player.y; z.angle = 0; return { id: z.id, x: z.x, y: z.y }; });
    await sleep(800);
    await freeze();
    await sleep(400);
    let sbLive = await ev((id) => { const g = window.game; const z = g.zombies.find((zz) => zz.id === id); return z ? { x: z.x, y: z.y } : null; }, sb.id);
    await cropAt('shellback-back', sbLive.x, sbLive.y);
    console.log('done', JSON.stringify({ sh, sb, shLive, sbLive }));
  } finally {
    if (browser) await browser.close().catch(() => {});
    proc.kill();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
