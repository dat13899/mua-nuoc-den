// Post-UI-polish anchor fix self-check (node, no browser): the top-left
// HUD, top-right stats panel and bottom hint bar are scrollFactor(0)
// objects, but the camera zoom still scales them about the viewport
// centre — so naive screen coords drift (HUD at ~(247,132) instead of
// (10,10) at zoom 0.75 on 1920x1000). The fix anchors them through
// MapScene.screenToUiPoint (P = centre + (S - centre)/zoom), which
// round-trips exactly. NOTE: camera.getWorldPoint() is the WRONG tool
// here — it adds the camera scroll (correct for world objects, wrong
// for sf=0 UI: it would render at S + zoom*scroll). This check asserts
// both the math and that MapScene uses the right formula for all three
// elements. Run: node scripts/check_anchor.mjs
import { readFileSync } from 'node:fs';

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');

// --- the transform (mirrors Camera.preRender + the sf=0 render path) -------
// screen = zoom*(P - centre) + centre ;  P = centre + (S - centre)/zoom
const render = (P, z, size) => z * (P - size / 2) + size / 2;
const screenToUi = (S, z, size) => (S - size / 2) / z + size / 2;
// getWorldPoint (for reference): P + scroll — right for world objects.
const getWorldPoint = (S, z, size, scroll) => screenToUi(S, z, size) + scroll;

const HUD_X = 10;
const HUD_Y = 10;
const STATS_PANEL_W = 360;
const STATS_MARGIN = 10;
const HINT_BOTTOM_GAP = 8;

let mathOk = true;
let mathBad = '';
for (const z of [0.65, 0.75, 1.0, 2.5]) {
  for (const [W, H] of [[1920, 1000], [1396, 881], [844, 390]]) {
    for (const scroll of [0, 700, -1234]) {
      // HUD: container origin lands exactly on the screen corner.
      const hudPx = screenToUi(HUD_X, z, W);
      const hudPy = screenToUi(HUD_Y, z, H);
      if (!approx(render(hudPx, z, W), HUD_X) || !approx(render(hudPy, z, H), HUD_Y)) {
        mathOk = false; mathBad = `HUD z=${z} ${W}x${H}`;
      }
      // Stats: right edge (anchor.x) lands at W-10, top edge at 10.
      const anchorX = screenToUi(W - STATS_MARGIN, z, W);
      const anchorY = screenToUi(10, z, H);
      const px = anchorX - STATS_PANEL_W;
      if (!approx(render(px + STATS_PANEL_W, z, W), W - STATS_MARGIN) || !approx(render(anchorY, z, H), 10)) {
        mathOk = false; mathBad = `stats z=${z} ${W}x${H}`;
      }
      // Hint bar: centred text position lands at (W/2, H-8).
      const hintPx = screenToUi(W / 2, z, W);
      const hintPy = screenToUi(H - HINT_BOTTOM_GAP, z, H);
      if (!approx(render(hintPx, z, W), W / 2) || !approx(render(hintPy, z, H), H - HINT_BOTTOM_GAP)) {
        mathOk = false; mathBad = `hint z=${z} ${W}x${H}`;
      }
      // getWorldPoint alone does NOT round-trip for sf=0 UI when scrolled.
      if (scroll !== 0) {
        const wrong = getWorldPoint(HUD_X, z, W, scroll);
        if (approx(render(wrong, z, W), HUD_X)) {
          mathOk = false; mathBad = `getWorldPoint round-trips?! z=${z} scroll=${scroll}`;
        }
      }
    }
  }
}
check('HUD/stats/hint anchors round-trip to the exact screen corners at zoom 0.65/0.75/1.0/2.5 (any scroll)',
  mathOk, mathBad);
check('at zoom 0.75 on 1920x1000 the naive HUD (10,10) really rendered at ~(247,132) — the reported drift',
  approx(render(10, 0.75, 1920), 247.5) && approx(render(10, 0.75, 1000), 132.5),
  `${render(10, 0.75, 1920)}, ${render(10, 0.75, 1000)}`);
check('at zoom 0.65 the naive HUD rendered at ~(342,181) — matches the earlier ~(350,155) report',
  approx(render(10, 0.65, 1920), 342.5) && approx(render(10, 0.65, 1000), 181.5),
  `${render(10, 0.65, 1920)}, ${render(10, 0.65, 1000)}`);

// --- source wiring ------------------------------------------------------------
check('MapScene anchors the HUD container through screenToUiPoint(HUD_X, HUD_Y)',
  mapSceneSrc.includes('screenToUiPoint(HUD_X, HUD_Y)') &&
  /const hudPt = this\.screenToUiPoint\(HUD_X, HUD_Y\);\s*\n\s*this\.hud\.setPosition\(hudPt\.x, hudPt\.y\);/.test(mapSceneSrc),
  'HUD anchor missing');
check('MapScene anchors the stats panel by its TOP-RIGHT corner (screen W-10)',
  mapSceneSrc.includes('screenToUiPoint(this.scale.width - 10, 10)') &&
  mapSceneSrc.includes('const px = statsAnchor.x - panelW;'),
  'stats anchor missing');
check('MapScene anchors the hint bar at screen (W/2, H-8)',
  mapSceneSrc.includes('screenToUiPoint(this.scale.width / 2, this.scale.height - 8)') &&
  /const hintPt = this\.screenToUiPoint\(this\.scale\.width \/ 2, this\.scale\.height - 8\);\s*\n\s*this\.hintText\.setPosition\(hintPt\.x, hintPt\.y\);/.test(mapSceneSrc),
  'hint anchor missing');
check('MapScene never CALLS getWorldPoint for UI (wrong: it adds camera scroll; the word only appears in comments explaining why)',
  !/\.getWorldPoint\(/.test(mapSceneSrc),
  'getWorldPoint call present');
check('no naive corner positions left (hud setPosition(HUD_X, HUD_Y), stats px = W-panelW-10, hint setPosition(W/2, H-8))',
  !mapSceneSrc.includes('this.hud.setPosition(HUD_X, HUD_Y)') &&
  !mapSceneSrc.includes('const px = this.scale.width - panelW - 10;') &&
  !mapSceneSrc.includes('this.hintText.setPosition(this.scale.width / 2, this.scale.height - 8);'),
  'naive position remains');
check('anchors recompute on the 150ms HUD refresh (camera moves/zooms/resizes are picked up)',
  mapSceneSrc.includes('if (this.hudTimer > 150)') && mapSceneSrc.includes('this.updateHud();'),
  'no 150ms refresh');
check('screenToUiPoint helper exists with the scroll-free formula',
  /private screenToUiPoint\(sx: number, sy: number\)/.test(mapSceneSrc) &&
  mapSceneSrc.includes('(sx - cam.width / 2) / z + cam.width / 2'),
  'helper missing');

console.log(fail === 0 ? '\nALL ANCHOR CHECKS PASSED' : `\n${fail} ANCHOR CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
