// Do bounding box cac phan tu HUD thuong truc tren master moi (HUD moi —
// D1/D2/C/H8/mot-map da merge) o 1280x800 + 844x390, assert khong cham vung
// giua man (x 25%-75% rong, y 25%-75% cao — plan-hud-audit3.md muc 4).
// Chay tay, khong phai check tu dong (plan H9 buoc 2).
// Dung: node scripts/hud_layout_measure.cjs  (can dev server o cong 5184)
// Ket qua: ~/workspace/pilot-previews/hud-layout-check-h9.json
//   + anh h9-layout-{1280,844}.png (xem bang mat that).
// Doi chieu baseline HUD CU (H9prep, commit 5b8663a):
//   1280: 1 vi pham (chatBox mo lan vung giua 12px);
//   844: 4 vi pham (wave-panel 340x180 dung audit 1.6, pill NHIEM VU trong
//   vung giua, chat thu gon lan 121px, vitalsPanel lan mep 21x7.5px).
// Muc tieu H9: 0 vi pham o ca 2 co (tru FPS dev-only neu co — FPS ve tren
// canvas, khong phai DOM, nen khong nam trong bang do nay).
// GHI CHU: #minimapCanvas bay gio la canvas DOM that 184px (D1 H4, giu qua
// mot-map), khong con 0x0 nhu luc H9prep do.
let chromium;
try {
  chromium = require('/tmp/pw-shot/node_modules/playwright-core').chromium;
} catch (e) {
  chromium = require('playwright-core').chromium;
}
const fs = require('node:fs');
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = '/home/hatch/workspace/pilot-previews';
const URL = 'http://localhost:5184/';

// Cac phan tu HUD thuong truc tren master moi (DOM moi, sau H1–H5).
const TARGETS = [
  { key: 'vitals', sel: '#vitals' },
  { key: 'topcenter', sel: '#topcenter' },
  { key: 'daypill', sel: '#daypill' },
  { key: 'wavepill', sel: '#wavepill' },
  { key: 'rightcol', sel: '#rightcol' },
  { key: 'hudBottom', sel: '#hudBottom' },
  { key: 'expbar', sel: '#expbar' },
  { key: 'hotbar', sel: '#hotbar' },
  { key: 'skills', sel: '#skills' },
  { key: 'chatBox', sel: '#chatBox' },
  { key: 'minimapCanvas', sel: '#minimapCanvas' },
  { key: 'questMenuPanel', sel: '#questMenuPanel' },
  { key: 'questMenuHeader', sel: '#questMenuHeader' },
  { key: 'objectivePanel', sel: '#objectivePanel' },
  { key: 'bossPanel', sel: '#bossPanel' },
  { key: 'intermissionBar', sel: '#intermissionBar' },
  { key: 'weapon-dock', sel: '.weapon-dock' },
];

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const result = { base: 'b66fb73 (master, HUD moi — D1/D2/C/H8/mot-map da merge)', viewports: {} };
  for (const [w, h] of [[1280, 800], [844, 390]]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
    page.on('pageerror', (e) => console.log(`PAGEERROR ${w}x${h}:`, String(e).slice(0, 200)));
    await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => window.game, null, { timeout: 60000 });
    await page.evaluate(() => {
      const g = window.game;
      g.startNewRun(g.selectedOperator, 'BEN_DAU_NGUON');
      document.getElementById('startDialog')?.close();
    });
    await page.waitForTimeout(1500);
    // Giai hint nghi (nut skip): intermissionBar la phan tu NHAT THOI (chi
    // hien khi nghi/giua dot) — an no di de chi do HUD THUONG TRUC. Bam that
    // nhu nguoi choi (nghi toi chieu), khong set hidden truc tiep.
    await page.evaluate(() => {
      const b = document.getElementById('skipWaveBtn');
      if (b && !b.hidden) b.click();
    });
    await page.waitForTimeout(2500); // cho UI on dinh: questMenuPanel chi hien
    // sau ~3-6s (objective load xong) — do o 2.5s se bo sot pill NHIEM VU.
    await page.evaluate(() => { try { window.game.narrator.reset(); } catch (e) {} });
    const boxes = await page.evaluate((targets) => {
      const out = {};
      for (const { key, sel } of targets) {
        const el = document.querySelector(sel);
        if (!el) { out[key] = null; continue; }
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        out[key] = {
          x: Math.round(r.x), y: Math.round(r.y),
          w: Math.round(r.width), h: Math.round(r.height),
          display: cs.display, visibility: cs.visibility,
        };
      }
      out.viewport = { w: innerWidth, h: innerHeight };
      return out;
    }, TARGETS);
    // Kiem tra vung giua: giao nhau voi hinh chu nhat trung tam [25%-75%] ca 2 chieu.
    const cx0 = w * 0.25, cx1 = w * 0.75, cy0 = h * 0.25, cy1 = h * 0.75;
    const violations = [];
    for (const [key, b] of Object.entries(boxes)) {
      if (!b || key === 'viewport' || b.display === 'none' || b.w === 0 || b.h === 0) continue;
      const overlapX = Math.max(0, Math.min(b.x + b.w, cx1) - Math.max(b.x, cx0));
      const overlapY = Math.max(0, Math.min(b.y + b.h, cy1) - Math.max(b.y, cy0));
      if (overlapX > 0 && overlapY > 0) {
        violations.push({ key, overlap: `${overlapX}x${overlapY}`, box: b });
      }
    }
    result.viewports[`${w}x${h}`] = { boxes, centerZone: { x: [cx0, cx1], y: [cy0, cy1] }, violations };
    console.log(`=== ${w}x${h} ===`);
    console.log(JSON.stringify(boxes));
    console.log(`violations: ${violations.length}`, JSON.stringify(violations.map((v) => v.key)));
    await page.screenshot({ path: `${OUT}/h9-layout-${w}.png` });
    await page.close();
  }
  fs.writeFileSync(`${OUT}/hud-layout-check-h9.json`, JSON.stringify(result, null, 2));
  await browser.close();
  console.log('DONE -> hud-layout-check-h9.json + h9-layout-{1280,844}.png');
})().catch((e) => { console.error(e); process.exit(1); });
