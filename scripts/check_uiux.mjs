import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// uiux-hud self-check (node, no browser): the unified screen-space UI
// layout (src/uilayout.ts) + its wiring in MapScene / MenuScene /
// CreationScene. Asserts, at 390x844 (portrait), 844x390, 1396x881 and
// 1920x1000 and at camera zoom 0.4/0.75/1.5/2.5:
//  - UI scale + fonts (floor 14px everywhere, scale 0.7..1.25)
//  - the world HUD cluster fits its 360x200 zone and never overlaps
//    the stats panel; the context strip / hint bar / notice never
//    overlap each other or the clusters
//  - every panel fits the screen at fit=1 (reflow, never text shrink)
//    and renders at exactly its intended screen rect at any zoom
//    (the zoom-0.75 bug: panels used to render 0.75x)
//  - stats severity colours, menu vertical budget, creation scroll,
//    craft pixel scroll, health wound scroll, skills 2-column reflow
//  - no fontSize < 14px in the three scenes
// It FAILS on the old code (src/uilayout.ts does not exist there —
// the bundle + the source wiring asserts both fail). Run: node scripts/check_uiux.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'uiux-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1.01) => Math.abs(a - b) < eps;
const rectsOverlap = (a, b) => M.rectsOverlap(a, b);

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menuSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const creationSrc = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');

const SIZES = [
  [390, 844],
  [844, 390],
  [1396, 881],
  [1920, 1000],
];
const ZOOMS = [0.4, 0.75, 1.5, 2.5];

// Worst-case world HUD data: driving + gun + radio + body warning all
// at once (10 lines — the most the cluster ever shows).
const worstWorld = {
  locationClock: 'Hồ Hoàng Cầu, Hà Nội · Ngày 365 | 23:59',
  street: 'Tập Thể Bộ Công An, Ngõ 31 Phố Hoàng Cầu',
  weather: 'Trời quang',
  tempC: -5,
  season: 'Mùa xuân',
  date: '31/12',
  wetness: 100,
  bodyTemp: 33,
  bodyLabel: 'Hạ thân nhiệt!',
  power: false,
  water: false,
  radioOn: true,
  broadcast: 'CẢNH BÁO: trực thăng sẽ bay qua khu vực vào ngày mai, hãy tránh xa cửa sổ và chuẩn bị sẵn sàng',
  gun: { name: 'Súng trường .308', mag: 5, magSize: 5, cond: 100, jammed: false, reserve: 99 },
  driving: { name: 'Xe tải', kmh: 120, started: true, fuel: 40, fuelCap: 40, engine: 100, body: 100, flatTires: 4, lights: true },
};
// Worst-case context strip: every prompt line at once (8 lines).
const worstCtx = {
  alarm: true,
  interactLabel: 'Lấy: Súng lục 9mm',
  dismantleLabel: 'Tháo dỡ: Tủ gỗ',
  barricade: { planks: 0, metal: 0 },
  placingLabel: 'máy phát điện',
  inside: true,
  sneaking: true,
  panic: 100,
};

// --- scale + fonts -----------------------------------------------------------
for (const [W, H] of SIZES) {
  const scale = M.uiScaleFor(W, H);
  const hudFont = M.uiFontPx(15, scale);
  const hintFont = M.uiFontPx(14, scale);
  check(`scale ${W}x${H}: uiScaleFor in [0.7, 1.25]`, scale >= 0.7 && scale <= 1.25, scale);
  check(`scale ${W}x${H}: HUD font >= 14px`, hudFont >= 14, hudFont);
  check(`scale ${W}x${H}: hint font >= 14px`, hintFont >= 14, hintFont);
}
check('scale: 1396x881 is the reference (1.0)', M.uiScaleFor(1396, 881) === 1, M.uiScaleFor(1396, 881));
check('scale: 844x390 and 390x844 hit the 0.7 floor',
  M.uiScaleFor(844, 390) === 0.7 && M.uiScaleFor(390, 844) === 0.7,
  `${M.uiScaleFor(844, 390)}/${M.uiScaleFor(390, 844)}`);
check('scale: 1920x1000 scales up (~1.135)', M.uiScaleFor(1920, 1000) > 1.1 && M.uiScaleFor(1920, 1000) <= 1.25, M.uiScaleFor(1920, 1000));
check('fonts: uiFontPx floors at 14px (a 10px base never renders below 14)',
  M.uiFontPx(10, 0.7) === 14 && M.uiFontPx(13, 1) === 14, `${M.uiFontPx(10, 0.7)}/${M.uiFontPx(13, 1)}`);
check('fonts: 1920x1000 HUD font is 17px (15 x 1.135, rounded)',
  M.uiFontPx(15, M.uiScaleFor(1920, 1000)) === 17, M.uiFontPx(15, M.uiScaleFor(1920, 1000)));

// --- world cluster: fits the zone, never overlaps the stats panel ----------
for (const [W, H] of SIZES) {
  const scale = M.uiScaleFor(W, H);
  const margin = M.uiMargin(scale);
  const fontPx = M.uiFontPx(15, scale);
  const lines = M.worldClusterLines(worstWorld, fontPx, M.worldMaxTextW(W));
  const r = M.worldClusterRect(lines, fontPx, margin);
  const stats = M.statsPanelRect(W, margin, 360, W === 844 ? 3 : 9);
  check(`world ${W}x${H}: at most 10 lines in the worst state`, lines.length <= 10, lines.length);
  // rect width = text width (capped 340 narrow / 520 wide) + 20px padding
  check(`world ${W}x${H}: cluster width <= 360 (narrow) / 540 (wide)`,
    r.w <= (W < 1100 ? 360 : 540), r.w);
  check(`world ${W}x${H}: cluster rect inside the screen`, M.rectInside(r, W, H), JSON.stringify(r));
  // Portrait overlaps by design (both clusters are hidden by the
  // rotate prompt — see check_portrait); landscape must not overlap.
  if (W > H) {
    check(`world ${W}x${H}: cluster does not overlap the stats panel`,
      !rectsOverlap(r, stats), `world right ${r.x + r.w} vs stats left ${stats.x}`);
  }
  check(`world ${W}x${H}: stats panel inside the screen`, M.rectInside(stats, W, H), JSON.stringify(stats));
}
// The touch exclusion zone (src/touch.ts TOP_PANELS_BOTTOM = 210):
// on the sizes a phone actually plays at, the worst cluster stays in it.
for (const [W, H] of [[844, 390], [1396, 881]]) {
  const scale = M.uiScaleFor(W, H);
  const margin = M.uiMargin(scale);
  const fontPx = M.uiFontPx(15, scale);
  const r = M.worldClusterRect(M.worldClusterLines(worstWorld, fontPx, M.worldMaxTextW(W)), fontPx, margin);
  check(`world ${W}x${H}: worst cluster stays inside the 210px top zone`,
    r.y + r.h <= 210, r.y + r.h);
}

// --- context strip + hint bar + notice: no overlaps --------------------------
for (const [W, H] of SIZES) {
  const scale = M.uiScaleFor(W, H);
  const margin = M.uiMargin(scale);
  const fontPx = M.uiFontPx(15, scale);
  const hintFont = M.uiFontPx(14, scale);
  const hintText = M.hintBarText(false, false, W);
  const hintR = M.hintBarRect(hintText, hintFont, W, H);
  const ctxLines = M.contextStripLines(worstCtx);
  const ctxR = M.contextStripRect(ctxLines, fontPx, W, hintR.y, margin);
  const worldR = M.worldClusterRect(M.worldClusterLines(worstWorld, fontPx, M.worldMaxTextW(W)), fontPx, margin);
  check(`strip ${W}x${H}: worst strip has 8 lines`, ctxLines.length === 8, ctxLines.length);
  check(`strip ${W}x${H}: strip rect inside the screen`, M.rectInside(ctxR, W, H), JSON.stringify(ctxR));
  check(`strip ${W}x${H}: strip bottom is 6px above the hint bar`, approx(ctxR.y + ctxR.h, hintR.y - 6), `${ctxR.y + ctxR.h} vs ${hintR.y - 6}`);
  check(`strip ${W}x${H}: strip does not overlap the world cluster`,
    ctxR.y > worldR.y + worldR.h, `strip top ${ctxR.y} vs world bottom ${worldR.y + worldR.h}`);
  // Portrait hides the hint bar (rotate prompt), so the rect only
  // has to fit on landscape screens.
  if (W > H) {
    check(`strip ${W}x${H}: hint bar inside the screen`, M.rectInside(hintR, W, H), JSON.stringify(hintR));
    check(`strip ${W}x${H}: hint bar fits the width`, hintR.w <= W - 2 * margin, hintR.w);
  }
}
// Notice placement rule (mirrors updateHud): short notice in the gap
// between the clusters (y=8); a long one drops below the top zone
// (y=216) truncated to the full width — never overlapping either cluster.
for (const [W, H] of [[844, 390], [1396, 881], [1920, 1000]]) {
  const scale = M.uiScaleFor(W, H);
  const margin = M.uiMargin(scale);
  const fontPx = M.uiFontPx(15, scale);
  const worldR = M.worldClusterRect(M.worldClusterLines(worstWorld, fontPx, M.worldMaxTextW(W)), fontPx, margin);
  const statsR = M.statsPanelRect(W, margin, 360, W === 844 ? 3 : 9);
  const gapW = statsR.x - (10 + worldR.w) - 20;
  for (const notice of ['Túi đã đầy', 'Đã khâu: Vết rách sâu (chưa khử trùng — dễ nhiễm trùng!)']) {
    const fullW = M.estimateTextWidth(notice, fontPx);
    const below = fullW > gapW;
    const text = below ? M.truncateToWidth(notice, fontPx, W - 2 * margin) : notice;
    const textW = M.estimateTextWidth(text, fontPx);
    const ny = below ? M.TOP_ZONE_BOTTOM + 6 : 8;
    const nR = { x: (W - textW) / 2, y: ny, w: textW, h: M.uiLineH(fontPx) };
    check(`notice ${W}x${H} "${notice.slice(0, 12)}…": ${below ? 'below the top zone' : 'in the gap'} (gap ${Math.round(gapW)}px, text ${Math.round(fullW)}px)`,
      below ? (ny === 216 && textW <= W - 2 * margin) : (textW <= gapW),
      JSON.stringify(nR));
    check(`notice ${W}x${H} "${notice.slice(0, 12)}…": never overlaps the world cluster or stats`,
      !rectsOverlap(nR, worldR) && !rectsOverlap(nR, statsR), JSON.stringify(nR));
  }
}

// --- panels: fit the screen at fit=1, render true-size at any zoom ---------
// Heights come from the layout functions (reflowed to the screen),
// not the old fixed 440 — a fixed 440px panel fit-scales to 0.85
// on a 390px-tall screen and renders 14px text at 11.9px.
const panelH = (name, H) =>
  name === 'inventory' ? M.invPanelHeight(H)
  : name === 'health' ? M.healthPanelLayout(H, 3, 5).panelH
  : name === 'craft' ? M.craftPanelLayout(H, 14, 8).panelH
  : name === 'cook' ? M.cookPanelLayout(H, 8).panelH
  : 340;
const PANELS = [
  ['inventory', 720],
  ['health', 720],
  ['craft', 620],
  ['cook', 620],
  ['plot', 520],
];
for (const [name, pw] of PANELS) {
  for (const [W, H] of SIZES) {
    const ph = panelH(name, H);
    const f = M.fitPanelRect(W, H, pw, ph);
    const inLandscape = W > H;
    check(`panel ${name} ${W}x${H}: fit=1 in landscape (reflow, never shrink)`,
      !inLandscape || f.fit === 1, f.fit);
    check(`panel ${name} ${W}x${H}: fitted rect inside the screen`,
      f.x >= 0 && f.y >= 0 && f.x + f.w <= W && f.y + f.h <= H, JSON.stringify(f));
    for (const z of ZOOMS) {
      const rr = M.renderedRect({ x: f.x, y: f.y, w: f.w, h: f.h }, z, W, H);
      check(`panel ${name} ${W}x${H} zoom ${z}: renders at exactly its screen rect`,
        approx(rr.x, f.x) && approx(rr.y, f.y) && approx(rr.w, f.w) && approx(rr.h, f.h),
        JSON.stringify(rr));
    }
  }
}
// Skills panel: 1-col on desktop, 2-col on a short wide phone.
{
  const l1 = M.skillsPanelLayout(1396, 881, 17);
  check('skills 1396x881: 1 column, 780x606, effect column shown',
    l1.cols === 1 && l1.W === 780 && l1.H === 606 && l1.narrow === false, JSON.stringify(l1));
  const l2 = M.skillsPanelLayout(844, 390, 17);
  check('skills 844x390: 2 columns (9+8), 780x366, effect column dropped',
    l2.cols === 2 && l2.rowsPerCol === 9 && l2.W === 780 && l2.H === 366 && l2.narrow === true, JSON.stringify(l2));
  check('skills 844x390: panel rect inside the screen',
    l2.x0 >= 8 && l2.y0 >= 8 && l2.x0 + l2.W <= 844 && l2.y0 + l2.H <= 390, JSON.stringify(l2));
  const colW = (l2.W - 32 - 16) / 2;
  check('skills 844x390: XP bar ends inside its column (name 144 + level + bar 140)',
    204 + 140 <= colW, `bar ends ${204 + 140} vs colW ${colW}`);
  const l3 = M.skillsPanelLayout(1920, 1000, 17);
  check('skills 1920x1000: 1 column, 780x606', l3.cols === 1 && l3.H === 606, JSON.stringify(l3));
}
// Inventory: adaptive rows, button clears the footer.
for (const [H, wantRows] of [[881, 12], [390, 9]]) {
  const panelH = M.invPanelHeight(H);
  const rows = M.invVisibleRows(panelH);
  const btnY = 66 + rows * 26 + 8;
  check(`inventory H=${H}: height ${panelH}, ${rows} rows, button bottom clears the footer`,
    rows === wantRows && btnY + 20 < panelH - 26, `h=${panelH} rows=${rows} btnY=${btnY}`);
}
// Craft: pixel scroll covers all 22 recipes (14 craft + 8 build).
for (const [H, wantMax] of [[881, 394], [390, 460]]) {
  const L = M.craftPanelLayout(H, 14, 8);
  check(`craft H=${H}: content 714px, view ${L.viewH}px, max scroll ${wantMax}px covers every row`,
    L.contentH === 714 && L.maxScrollPx === wantMax && L.viewH + L.maxScrollPx === L.contentH,
    JSON.stringify(L));
}
// Cook: pixel scroll covers all 8 recipes (264px of content).
for (const [H, wantMax] of [[881, 0], [390, 10]]) {
  const L = M.cookPanelLayout(H, 8);
  check(`cook H=${H}: content 264px, view ${L.viewH}px, max scroll ${wantMax}px covers every recipe`,
    L.contentH === 264 && L.maxScrollPx === wantMax && L.viewH + L.maxScrollPx >= L.contentH,
    JSON.stringify(L));
}
// Health: wound rows scroll when there are more than fit.
// GĐ63: the panel grew 30px for the third medicine button row
// (beta / sleep / antidepressant), so fullH is 234 + statusH +
// wounds*26 — the 390px cases now show fewer wound rows (the panel
// still caps at 374 and the rows still scroll).
// fix-tutorial-rebind (A9): màn thấp (H < 500) dùng bản COMPACT —
// hàng trạng thái 22px, hàng vết thương 22px, footer gộp 1 dòng,
// chrome 176px — nên ở 390px thấy đủ 3 hàng vết thương khi có 3 dòng
// trạng thái (xem healthPanelLayout trong uilayout.ts). Desktop giữ
// nguyên số cũ.
{
  const L = M.healthPanelLayout(390, 3, 5);
  check('health 390px, 3 statuses + 5 wounds: compact 352px panel, all 5 visible, no scroll',
    L.panelH === 352 && L.visibleWounds === 5 && L.scrollable === false, JSON.stringify(L));
  const L2 = M.healthPanelLayout(881, 3, 5);
  check('health 881px, 3 statuses + 5 wounds: full 436px panel, all 5 visible, no scroll',
    L2.panelH === 436 && L2.visibleWounds === 5 && L2.scrollable === false, JSON.stringify(L2));
  const L3 = M.healthPanelLayout(390, 1, 5);
  check('health 390px, 1 status + 5 wounds: compact 308px panel, all 5 visible, no scroll',
    L3.panelH === 308 && L3.visibleWounds === 5 && L3.scrollable === false, JSON.stringify(L3));
  const L4 = M.healthPanelLayout(390, 5, 5);
  check('health 390px, 5 status rows + 5 wounds: panel capped at 374, 4 wounds visible, scrollable',
    L4.panelH === 374 && L4.visibleWounds === 4 && L4.scrollable === true, JSON.stringify(L4));
}

// --- stats severity colours --------------------------------------------------
check('stats: health critical (<25%) is bright red, normal is the old hue',
  M.statBarColor('health', 0.1) === 0xff2211 && M.statBarColor('health', 0.5) === 0xe04a3a,
  `${M.statBarColor('health', 0.1).toString(16)}/${M.statBarColor('health', 0.5).toString(16)}`);
check('stats: hunger/thirst critical (<20%) is red, normal keeps their hues',
  M.statBarColor('hunger', 0.1) === 0xe02a1a && M.statBarColor('hunger', 0.5) === 0xe08a2a &&
  M.statBarColor('thirst', 0.1) === 0xe02a1a && M.statBarColor('thirst', 0.9) === 0x3a8ad0, '');
check('stats: fatigue critical (>80% full) is red, normal is purple',
  M.statBarColor('fatigue', 0.9) === 0xe02a1a && M.statBarColor('fatigue', 0.5) === 0x8a7ad0, '');
check('stats: critical boundaries (health 0.25, hunger 0.2, fatigue 0.8)',
  M.isStatCritical('health', 0.24) && !M.isStatCritical('health', 0.25) &&
  M.isStatCritical('hunger', 0.19) && !M.isStatCritical('hunger', 0.2) &&
  M.isStatCritical('fatigue', 0.81) && !M.isStatCritical('fatigue', 0.8), '');

// --- menu vertical budget ------------------------------------------------------
for (const [H, save] of [[390, true], [390, false], [881, true], [881, false], [1000, true]]) {
  const ml = M.menuLayout(H, save);
  check(`menu H=${H} save=${save}: last button ends (${ml.endY}) before the footer top (${ml.footerTop})`,
    ml.endY < ml.footerTop, `endY=${ml.endY} footerTop=${ml.footerTop}`);
}
{
  const ml = M.menuLayout(390, false);
  check('menu 390px: even with the bad-save notice (+24px) the column ends before the footer',
    ml.endY + 24 < ml.footerTop, `endY+24=${ml.endY + 24} footerTop=${ml.footerTop}`);
}
check('menu: compact mode is H<500 with 46px steps, 12px padding (buttons stay >=44px tall), 8px difficulty gap',
  M.menuLayout(390, true).compact === true && M.menuLayout(390, true).btnStep === 46 &&
  M.menuLayout(390, true).btnPadY === 12 && M.menuLayout(390, true).diffGap === 8 &&
  M.menuLayout(881, true).btnStep === 52 && M.menuLayout(881, true).diffGap === 10, '');

// --- creation scroll -----------------------------------------------------------
{
  // GĐ59: 14 bad traits (was 11) → the trait column runs 3 rows
  // taller: content bottom 856 → 1042 (traitBottom = 96+56+22 +
  // 14×62). The columns scroll, so taller content is fine as long as
  // maxScroll covers it — at 1000px scrolling is now needed too.
  const L = M.creationScrollLayout(390);
  check('creation 390px: content bottom 1042 (traits), max scroll 722 covers it exactly',
    L.contentBottom === 1042 && L.maxScroll === 722 && L.contentBottom - L.maxScroll === L.viewBottom,
    JSON.stringify(L));
  const L2 = M.creationScrollLayout(881);
  check('creation 881px: max scroll 231 (traits need 1042, view ends at 811)',
    L2.maxScroll === 231, JSON.stringify(L2));
  const L3 = M.creationScrollLayout(1000);
  check('creation 1000px: max scroll 112 (traits need 1042, view ends at 930)',
    L3.maxScroll === 112, JSON.stringify(L3));
}

// --- no font below 14px in the three scenes -------------------------------------
for (const [name, src] of [['MapScene', mapSceneSrc], ['MenuScene', menuSrc], ['CreationScene', creationSrc]]) {
  const lits = [...src.matchAll(/fontSize:\s*['"](\d+)px['"]/g)].map((m) => Number(m[1]));
  const setSizes = [...src.matchAll(/\.setFontSize\((\d+)\)/g)].map((m) => Number(m[1]));
  const all = [...lits, ...setSizes];
  check(`${name}: no fontSize literal below 14px (${all.length} literals)`,
    all.length > 0 && all.every((n) => n >= 14), `min=${Math.min(...all)}`);
}

// --- wiring in source -----------------------------------------------------------
check('wiring: MapScene builds the HUD through uilayout (world + context + hint + stats)',
  mapSceneSrc.includes('worldClusterLines(') && mapSceneSrc.includes('contextStripLines(') &&
  mapSceneSrc.includes('hintBarText(') && mapSceneSrc.includes('statsPanelRect(') &&
  mapSceneSrc.includes('statBarColor('), 'builders missing');
check('wiring: MapScene places every UI object through placeUi/placeUiPanel in layoutDimOverlays',
  mapSceneSrc.includes('private placeUi(') && mapSceneSrc.includes('private placeUiPanel(') &&
  mapSceneSrc.includes('this.placeUi(this.hud, HUD_X, HUD_Y)') &&
  mapSceneSrc.includes('this.placeUiPanel(this.panel, this.panelRect, INV_PANEL_W)') &&
  mapSceneSrc.includes('this.placeUiPanel(this.craftPanel, this.craftPanelRect, 620)'), 'placeUi missing');
check('wiring: death panel is placed in layoutDimOverlays (zoom-drift fix)',
  mapSceneSrc.includes('if (this.deathPanel) this.deathPanel.setPosition(tl.x, tl.y).setScale(inv);'), '');
check('wiring: stats are drawn in screen coords (px = W - margin - panelW)',
  mapSceneSrc.includes('const px = this.scale.width - margin - panelW;'), '');
check('wiring: old gun HUD line is gone (now gunLine in uilayout)',
  !mapSceneSrc.includes('Súng: ${gd.name}') && mapSceneSrc.includes('gunAmmo(gun)'), '');
check('wiring: old driving-keys HUD line is gone (it duplicated the hint bar)',
  !mapSceneSrc.includes('W: ga  |  S: phanh/lùi'), '');
check('wiring: craft panel scrolls by pixels, health panel by wound rows',
  mapSceneSrc.includes('craftScrollPx') && mapSceneSrc.includes('craftPanelLayout(') &&
  mapSceneSrc.includes('healthScroll') && mapSceneSrc.includes('healthPanelLayout(') &&
  mapSceneSrc.includes('y + ROW_H > viewTop && y < viewBottom'), '');
check('wiring: cook panel height adapts + scrolls by pixels (same pattern as craft)',
  mapSceneSrc.includes('cookScrollPx') && mapSceneSrc.includes('cookPanelLayout('), '');
check('wiring: skills panel reflows to two columns via skillsPanelLayout',
  mapSceneSrc.includes('skillsPanelLayout(this.scale.width, this.scale.height, skillIds.length)') &&
  mapSceneSrc.includes('drawSkillRow') && mapSceneSrc.includes('if (cols === 1)'), '');
check('wiring: inventory panel height + rows adapt via invPanelHeight/invVisibleRows',
  mapSceneSrc.includes('invPanelHeight(this.scale.height)') && mapSceneSrc.includes('invVisibleRows(H)'), '');
check('wiring: MenuScene uses menuLayout (startY / steps / difficulty gap)',
  menuSrc.includes('menuLayout(H, !!save)') && menuSrc.includes('ml.startY') &&
  menuSrc.includes('ml.btnStep') && menuSrc.includes('ml.diffGap') &&
  menuSrc.includes('b.setPadding(16, 12)'), '');
check('wiring: MenuScene settings panel height is content-derived (288, not 284)',
  menuSrc.includes('panelW, 288') && !menuSrc.includes('panelW, 284'), '');
check('wiring: CreationScene columns scroll (wheel + drag, hitTestPointer)',
  creationSrc.includes('creationScrollLayout(H).maxScroll') &&
  creationSrc.includes('cols.setY(-this.creationScroll)') &&
  creationSrc.includes('hitTestPointer'), '');
// eye-fix7 (1): the opaque full-screen background MUST be added to the
// container BEFORE the columns sub-container — uiux-hud added `cols`
// first, so the background (added later, on top) hid all three columns
// and the creation screen went black in the middle (title/buttons stayed
// visible because they are added after the background). Pure geometry
// asserts cannot catch a z-order bug, so pin the add order in source.
check('wiring: CreationScene background is added BEFORE the columns container (else the opaque rect hides them)',
  (() => {
    const bg = creationSrc.indexOf('c.add(this.add.rectangle(0, 0, W, H, 0x1a1d18, 1)');
    const cols = creationSrc.indexOf('c.add(cols);');
    return bg > 0 && cols > 0 && bg < cols;
  })(), '');
// eye-fix7 (4): the creation screen must have a way back to the menu
// (Esc + a Quay lại button) — before this fix Esc did nothing there.
check('wiring: CreationScene has a way back to the menu (Esc + Quay lại button)',
  creationSrc.includes("kb.on('keydown-ESC'") && creationSrc.includes('← Quay lại [Esc]') &&
  creationSrc.includes("this.scene.start('MenuScene')"), '');
check('wiring: context strip text object exists and hides in portrait',
  mapSceneSrc.includes('private ctxText!') && mapSceneSrc.includes('this.ctxText.setVisible(!portrait'), '');

console.log(fail ? `\n${fail}/${total} UIUX CHECKS FAILED` : `\nALL UIUX CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
