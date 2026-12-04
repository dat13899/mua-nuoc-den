// Scratch: chup tooltip HUD (P1-tooltip) o 1280x720 — hover tung icon,
// kiem tra tooltip hien dung, doc duoc, khong tran viewport.
// Dung: node scripts/shot_polish_tooltip.cjs
// Anh ra: ~/workspace/pilot-previews/polish/tooltip/
// Khong wire vao npm run check. CHI DOC + CHUP, khong sua code game.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME ?? '/home/hatch';
const OUT = path.join(HOME, 'workspace', 'pilot-previews', 'polish', 'tooltip');
const EXE = path.join(HOME, '.cache', 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chromium;
for (const p of ['/home/hatch/workspace/.pw/node_modules/playwright-core', 'playwright-core', '/tmp/pw-shot/node_modules/playwright-core']) {
  try { chromium = require(p).chromium; break; } catch { /* thu cho tiep */ }
}
if (!chromium) { console.error('shot_polish_tooltip: FAIL — khong tim thay playwright-core.'); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });

let fails = 0;
function check(name, cond, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else { fails++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function startServer() {
  const MARKER = '.tooltip {';
  for (const port of [5256, 5257, 5258]) {
    const proc = spawn('npm', ['run', 'dev', '--', '--port', String(port), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    const base = `http://localhost:${port}/`;
    let foreign = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const r = await fetch(base + 'src/hud_style.css', { signal: AbortSignal.timeout(2000) });
        if (r.ok) {
          const css = await r.text();
          if (css.includes(MARKER)) return { proc, base };
          foreign = true;
          break;
        }
      } catch { /* chua len */ }
    }
    proc.kill('SIGTERM');
    if (foreign) console.log(`  bo cong ${port} (server la, khong co marker .tooltip)`);
  }
  throw new Error('khong khoi dong duoc vite dev server (cong 5256-5258 bi chiem boi server khac).');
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

async function waitNarratorGone(page) {
  for (let i = 0; i < 80; i++) {
    const gone = await page.evaluate(() => !document.body.classList.contains('narrator-showing'));
    if (gone) return true;
    await sleep(500);
  }
  return false;
}

async function dismissBlockingDialog(page) {
  const open = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d ? d.id : null;
  });
  if (!open || (open !== 'perkDialog' && open !== 'framePickDialog')) return false;
  await page.evaluate(() => { document.querySelector('dialog[open] .perk-option-btn')?.click(); });
  await sleep(700);
  return true;
}

async function ensurePlaying(page) {
  for (let i = 0; i < 12; i++) {
    const st = await page.evaluate(() => window.game ? window.game.state : null);
    if (st === 'PLAYING') return true;
    if (await dismissBlockingDialog(page)) continue;
    await page.keyboard.press('Escape');
    await sleep(600);
  }
  return false;
}

// Hover 1 muc, doi tooltip hien, kiem tra + chup.
async function shotTip(page, name, selector, setup) {
  if (setup) { await page.evaluate(setup); await sleep(400); }
  const el = await page.$(selector);
  if (!el) { check(name, false, 'khong thay ' + selector); return; }
  const vis = await el.isVisible();
  if (!vis) { check(name, false, selector + ' dang an (hidden)'); return; }
  await page.hover(selector);
  await sleep(1500);
  const info = await page.evaluate(() => {
    const t = document.querySelector('#hudTooltip');
    if (!t) return { error: 'khong thay #hudTooltip' };
    const r = t.getBoundingClientRect();
    const cs = getComputedStyle(t);
    return {
      shown: t.classList.contains('show'),
      opacity: cs.opacity,
      text: (t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      overflow: r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1 || r.left < -1 || r.top < -1,
    };
  });
  if (info.error) { check(name, false, info.error); return; }
  check(name + ' hien', info.shown && info.opacity === '1', `${info.text} (opacity=${info.opacity})`);
  check(name + ' khong tran', !info.overflow, JSON.stringify(info.rect));
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  // Dua chuot ra xa de tooltip an truoc shot sau.
  await page.mouse.move(640, 360);
  await sleep(300);
}

(async () => {
  let server;
  try { server = await startServer(); } catch (e) {
    console.error('shot_polish_tooltip: FAIL —', e.message);
    process.exit(1);
  }
  const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'] };
  if (fs.existsSync(EXE)) launchOpts.executablePath = EXE;
  let browser;
  try {
    browser = await chromium.launch(launchOpts);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(server.base, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(2500);
    await page.click('#deployBtn'); await sleep(1500);
    if (!(await waitChapterGone(page))) console.log('  (canh bao) chapterCard khong bien mat sau 20s');
    if (!(await waitNarratorGone(page))) console.log('  (canh bao) narrator-showing khong tat sau 40s');
    await sleep(1000);
    if (!(await ensurePlaying(page))) { console.log('  FAIL khong vao duoc PLAYING'); process.exitCode = 1; }

    await shotTip(page, '01-tim-mau', '.hearts-row');
    await shotTip(page, '02-ao-toi', '.armor-ico');
    // SỢ: dat fear cao (ban ngay fear tut dan nen dat ngay truoc khi hover).
    await shotTip(page, '03-so', '#fearRow', () => { const g = window.game; g.fear = 80; });
    // NẮNG: fear phai <= 1 thi heatRow moi hien; dat heat cao.
    await shotTip(page, '04-nang', '#heatRow', () => { const g = window.game; g.fear = 0; g.heat = 90; });
    await shotTip(page, '05-bung', '#hungerRow', () => { const g = window.game; g.hunger = 20; });
    // Bua: gan 2 bua vao lang, doi sync HUD ve lai icon.
    await shotTip(page, '06-bua', '.skill-charm', () => { const g = window.game; g.village.charms = ['DOM_DOM', 'RANG_CA_SAU']; });
    // O sung + o kim cuong (duoi man hinh — tooltip phai lat len tren).
    await shotTip(page, '07-o-sung', '.weapon-slot[data-slot="0"]');
    await shotTip(page, '08-o-kim-cuong', '.dia[data-slot="0"]');

    // Kho (ghe hang): mo dialog, hover hang sung dau tien o tab Dan.
    await page.click('#hotbarShopBtn'); await sleep(1000);
    const armoryOpen = await page.evaluate(() => {
      const d = document.querySelector('#armoryDialog');
      return !!d && d.open;
    });
    check('kho mo', armoryOpen);
    if (armoryOpen) await shotTip(page, '09-kho-hang-sung', '.bag-gunrow');

    console.log(fails === 0 ? 'shot_polish_tooltip: TAT CA OK' : `shot_polish_tooltip: ${fails} FAIL`);
    process.exitCode = fails === 0 ? 0 : 1;
  } finally {
    if (browser) await browser.close();
    if (server) server.proc.kill('SIGTERM');
  }
})().catch((e) => { console.error('shot_polish_tooltip: FAIL —', e.message); process.exit(1); });
