// Do bounding box cac phan tu HUD thuong truc tren master hien tai (baseline
// giua chung cho H9) o 1280x800 + 844x390, assert khong cham vung giua man
// (x 25%-75% rong, y 25%-75% cao — plan-hud-audit3.md muc 4, luat bo cuc).
// Chay tay, khong phai check tu dong (plan H9 buoc 2).
// Dung: node scripts/hud_layout_measure.cjs  (can dev server o cong 5181)
// Ket qua: ~/workspace/pilot-previews/hud-layout-check-baseline.json
//   + anh hud-h9prep-baseline-{1280,844}.png (xem bang mat that).
// GHI CHU: master hien tai van la HUD CU (H1–H5 chua merge) nen baseline nay
// DU KIEN co vi pham (vd wave panel 340x180 che 46% man 844x390 — audit 1.6).
// Cac vi pham duoc ghi lai trung thuc, khong sua gi o day.
// 2 han che do DOM (ghi lai de H9 that xu ly):
//  - #minimapCanvas do 0x0: minimap hien tren man hinh duoc ve tren game canvas
//    (renderMiniMap, game.ts:8020), khong phai element DOM nay.
//  - .score-panel display:none la CHU Y (style.css:2239: map song an score-panel
//    DIEM/KY LUC chi co o arena); pill $/Hon/Cap lang nam trong #vitalsPanel.
let chromium;
try {
  chromium = require('/tmp/pw-shot/node_modules/playwright-core').chromium;
} catch (e) {
  chromium = require('playwright-core').chromium;
}
const fs = require('node:fs');
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = '/home/hatch/workspace/pilot-previews';
const URL = 'http://localhost:5181/';

// Cac phan tu HUD thuong truc tren master (DOM cu, truoc H1–H5).
const TARGETS = [
  { key: 'vitalsPanel', sel: '#vitalsPanel' },
  { key: 'wave-panel', sel: '.wave-panel' },
  { key: 'score-panel', sel: '.score-panel' },
  { key: 'weapon-dock', sel: '.weapon-dock' },
  { key: 'gear-panel', sel: '.gear-panel' },
  { key: 'chatBox', sel: '#chatBox' },
  { key: 'minimapCanvas', sel: '#minimapCanvas' },
  { key: 'questMenuPanel', sel: '#questMenuPanel' },
  { key: 'questMenuHeader', sel: '#questMenuHeader' },
  { key: 'objectivePanel', sel: '#objectivePanel' },
  { key: 'bossPanel', sel: '#bossPanel' },
  { key: 'rotateHint', sel: '#rotateHint' },
];

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const result = { base: '5be587e (master, HUD cu — H1-H5 chua merge)', viewports: {} };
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
    await page.waitForTimeout(6000); // cho UI on dinh: questMenuPanel chi hien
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
    await page.screenshot({ path: `${OUT}/hud-h9prep-baseline-${w}.png` });
    await page.close();
  }
  fs.writeFileSync(`${OUT}/hud-layout-check-baseline.json`, JSON.stringify(result, null, 2));
  await browser.close();
  console.log('DONE -> hud-layout-check-baseline.json + hud-h9prep-baseline-{1280,844}.png');
})().catch((e) => { console.error(e); process.exit(1); });
