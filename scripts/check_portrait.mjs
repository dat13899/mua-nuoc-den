import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// portrait-fix self-check (node, no browser): the portrait layout bugs
// found by the device-browser eye-check on the user's Android phone
// (00:25-00:30, live master 10d7055) — and the fix-touch-portrait
// rework (2026-12-07) that made portrait PLAYABLE instead of blocked.
//
// The bugs (portrait, e.g. 390x844):
// (1) The "Xoay ngang điện thoại để chơi" hint showed in the middle of
//     the screen, but the top HUD lines still rendered around it,
//     truncated at the screen edge ("Hồ Hoàng Cầu, H...", "Ngày 1 |
//     09:00 Ba...", "Đường: Ngõ 245 Đ...", "Ngày 9/7 (Mùa hè...",
//     "> E: Hái lượm (cò..."). The HUD's long un-wrapped lines are
//     ~600px wide and the 360px stats panel sits on top of them.
// (2) The character creation screen overlapped in portrait: 100px
//     columns, the 4x84px swatch row running off the right edge
//     (x=260..596 on a 390px screen), the BẮT ĐẦU button at x=450.
// The ORIGINAL fix: portrait is a clean "please rotate" state — ONE
// centred full-screen prompt (src/ui.ts rotateOverlayLayout + src/
// rotateOverlay.ts), everything else hidden (HUD / stats / hint /
// notice / panels / pause / sleep / death in MapScene; the whole ui
// container in CreationScene / MenuScene), the touch overlay hidden
// via the portrait gate in overlayVisible, and scene input gated on
// portrait. Landscape is untouched.
//
// The fix-touch-portrait REWORK (MapScene only): portrait is PLAYABLE
// — floating joystick + stacked touch layout, overlay visible, input
// un-gated, HUD visible, panels open, and the full-screen prompt is
// replaced by a small dismissible hint banner (RotateOverlay hint mode,
// "Xoay ngang để chơi tốt hơn"). The stats panel stays hidden in
// portrait (it still overlaps the HUD world cluster — see the bug-doc
// asserts below; health is one tap away via the Sức khỏe panel).
// Creation/Menu KEEP the blocking full-screen prompt (their layout
// genuinely does not fit portrait). The detailed new-behaviour asserts
// live in scripts/check_touch2.mjs; this file keeps the shared
// geometry + the block-mode prompt (Creation/Menu) + the new MapScene
// portrait wiring.
// Run: node scripts/check_portrait.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'portrait-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const creationSrc = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const menuSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const uiSrc = readFileSync('src/ui.ts', 'utf8');
// New file — absent on old code; read tolerantly so the check FAILs
// cleanly there instead of crashing with ENOENT.
const rotateSrc = existsSync('src/rotateOverlay.ts') ? readFileSync('src/rotateOverlay.ts', 'utf8') : '';

// --- the fix exists at all (fails on old code) ------------------------------
check('portrait-fix: isPortrait exported from src/ui.ts',
  typeof M.isPortrait === 'function', typeof M.isPortrait);
check('portrait-fix: rotateOverlayLayout exported from src/ui.ts',
  typeof M.rotateOverlayLayout === 'function', typeof M.rotateOverlayLayout);
check('portrait-fix: src/rotateOverlay.ts exists and builds the prompt',
  rotateSrc.includes('class RotateOverlay') && rotateSrc.includes('ROTATE_TITLE'),
  'no RotateOverlay');

const hasPure = typeof M.isPortrait === 'function' && typeof M.rotateOverlayLayout === 'function';
const {
  isPortrait, rotateOverlayLayout, ROTATE_TITLE, ROTATE_SUB,
  estimateTextWidth, HUD_FONT_PX, STATS_PANEL_W, UI_MIN_FONT_PX,
} = M;

if (hasPure) {
  // --- isPortrait -----------------------------------------------------------
  check('isPortrait: 390x844 is portrait', isPortrait(390, 844) === true, isPortrait(390, 844));
  check('isPortrait: 360x740 is portrait', isPortrait(360, 740) === true, isPortrait(360, 740));
  check('isPortrait: 1920x1000 is landscape', isPortrait(1920, 1000) === false, isPortrait(1920, 1000));
  check('isPortrait: 1396x881 is landscape', isPortrait(1396, 881) === false, isPortrait(1396, 881));
  check('isPortrait: 844x390 (phone landscape) is landscape', isPortrait(844, 390) === false, isPortrait(844, 390));
  check('isPortrait: square 1000x1000 counts as landscape', isPortrait(1000, 1000) === false, isPortrait(1000, 1000));

  // --- rotate prompt layout, portrait ----------------------------------------
  for (const [W, H] of [[390, 844], [360, 740]]) {
    const L = rotateOverlayLayout(W, H);
    check(`rotate prompt ${W}x${H}: visible in portrait`, L.visible === true, L.visible);
    check(`rotate prompt ${W}x${H}: dim covers the full screen`,
      L.dim.x === 0 && L.dim.y === 0 && L.dim.w === W && L.dim.h === H, JSON.stringify(L.dim));
    const t = L.title;
    check(`rotate prompt ${W}x${H}: title inside screen with >=8px margin`,
      t.cx - t.w / 2 >= 8 && t.cx + t.w / 2 <= W - 8 && t.cy - t.h / 2 >= 8 && t.cy + t.h / 2 <= H - 8,
      JSON.stringify(t));
    check(`rotate prompt ${W}x${H}: title centred horizontally`,
      Math.abs(t.cx - W / 2) <= 1, t.cx);
    check(`rotate prompt ${W}x${H}: title font >= ${UI_MIN_FONT_PX}px (readable)`,
      t.fontPx >= UI_MIN_FONT_PX, t.fontPx);
    check(`rotate prompt ${W}x${H}: title rendered width fits with 16px margin each side`,
      estimateTextWidth(ROTATE_TITLE, t.fontPx) + 28 <= W - 32,
      `${estimateTextWidth(ROTATE_TITLE, t.fontPx) + 28} > ${W - 32}`);
    const s = L.sub;
    check(`rotate prompt ${W}x${H}: subtitle inside screen with >=8px margin`,
      s.cx - s.w / 2 >= 8 && s.cx + s.w / 2 <= W - 8 && s.cy - s.h / 2 >= 8 && s.cy + s.h / 2 <= H - 8,
      JSON.stringify(s));
    check(`rotate prompt ${W}x${H}: subtitle centred horizontally`,
      Math.abs(s.cx - W / 2) <= 1, s.cx);
    check(`rotate prompt ${W}x${H}: subtitle below the title, no overlap`,
      s.cy - s.h / 2 >= t.cy + t.h / 2 + 8, `${s.cy - s.h / 2} vs ${t.cy + t.h / 2}`);
    check(`rotate prompt ${W}x${H}: subtitle rendered width fits`,
      estimateTextWidth(ROTATE_SUB, s.fontPx) + 24 <= W - 32,
      `${estimateTextWidth(ROTATE_SUB, s.fontPx) + 24} > ${W - 32}`);
    const blockTop = t.cy - t.h / 2;
    const blockBottom = s.cy + s.h / 2;
    check(`rotate prompt ${W}x${H}: title+subtitle block vertically centred`,
      Math.abs((blockTop + blockBottom) / 2 - H / 2) <= 60, (blockTop + blockBottom) / 2);
  }

  // --- rotate prompt layout, landscape (prompt hidden, nothing else changes) --
  for (const [W, H] of [[1920, 1000], [1396, 881]]) {
    check(`rotate prompt ${W}x${H}: hidden in landscape`,
      rotateOverlayLayout(W, H).visible === false, rotateOverlayLayout(W, H).visible);
  }

  // --- touch overlay is VISIBLE in portrait now (fix-touch-portrait:
  // portrait is playable — the old portrait gate in overlayVisible is
  // gone; the detailed asserts live in check_touch2.mjs) ----------------
  const settings = { mode: 'on', size: 'M', leftHanded: false };
  const baseCtx = {
    driving: false, paused: false, gameOver: false, sleeping: false,
    panelOpen: false, placing: false, sneaking: false,
    interactKind: null, interactLabel: null, doorPlanks: null,
    canDigPlot: false, canDigWorms: false, canDismantle: false,
    nearCar: false, nearCarLockedNoKey: false, portrait: true,
  };
  check('overlayVisible: SHOWN in portrait with touch on (portrait is playable now)',
    M.overlayVisible(settings, true, baseCtx) === true,
    M.overlayVisible(settings, true, baseCtx));
  check('overlayVisible: shown in landscape with touch on (unchanged)',
    M.overlayVisible(settings, true, { ...baseCtx, portrait: false }) === true,
    M.overlayVisible(settings, true, { ...baseCtx, portrait: false }));
  check('overlayVisible: still hidden when paused in landscape (unchanged)',
    M.overlayVisible(settings, true, { ...baseCtx, portrait: false, paused: true }) === false,
    'shown while paused');
}

// --- the bug, documented from the real layout math ---------------------------
// These asserts describe why portrait STILL hides the stats panel
// after the fix-touch-portrait rework: the world cluster is capped at
// 360px now (it used to be ~600px of un-wrapped lines), but at 390px it
// still overlaps the 360px stats panel (both start at y=10), the
// compact hint bar (664px) and the context strip are far wider than
// the screen, and the creation swatches still run off the right edge.
// The fix-touch-portrait answer: HUD stays visible in portrait, the
// stats panel hides (health is one tap away via Sức khỏe), and
// Creation/Menu keep the blocking rotate prompt.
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
const margin390 = M.uiMargin(M.uiScaleFor(390, 844));
const worldLines = M.worldClusterLines(worstWorld, HUD_FONT_PX, M.worldMaxTextW(390));
const worldRect = M.worldClusterRect(worldLines, HUD_FONT_PX, margin390);
check('bug doc: world cluster is capped at 360px wide (was ~600px of un-wrapped lines)',
  worldRect.w <= 360, worldRect.w);
const statsLeft390 = 390 - margin390 - STATS_PANEL_W;
check('bug doc: world cluster and stats panel still overlap at 390px (both start at y=10)',
  worldRect.x + worldRect.w > statsLeft390, `world right ${worldRect.x + worldRect.w} vs stats left ${statsLeft390}`);
// Creation screen columns (CreationScene.buildUi: colW = (W-90)/3).
const { SHIRT_COLORS } = M;
for (const W of [390, 360]) {
  const colW = Math.floor((W - 90) / 3);
  const colX2 = 30 + 2 * (colW + 15);
  const swatchRight = colX2 + SHIRT_COLORS.length * 84;
  check(`bug doc: creation swatch row runs off the right edge at ${W}px`,
    swatchRight > W, swatchRight);
  check(`bug doc: creation BẮT ĐẦU button (x=${colX2 + 190}) is off-screen at ${W}px`,
    colX2 + 190 > W, colX2 + 190);
}
// Hint bar: the compact variant (under 1100px) is still far wider
// than a 390px portrait screen.
const hintLine = M.hintBarText(false, false, 390);
const hintW = M.estimateTextWidth(hintLine, 14) + 24;
check('bug doc: hint bar line is wider than a 390px portrait screen',
  hintW > 390, hintW);

// --- landscape is untouched --------------------------------------------------
const margin1396 = M.uiMargin(M.uiScaleFor(1396, 881));
const worldRect1396 = M.worldClusterRect(M.worldClusterLines(worstWorld, HUD_FONT_PX, M.worldMaxTextW(1396)), HUD_FONT_PX, margin1396);
check('landscape: HUD block fits 1396px with the stats panel clear of it',
  worldRect1396.w < 1396 && worldRect1396.x + worldRect1396.w < 1396 - margin1396 - STATS_PANEL_W, worldRect1396.w);
const hintLine1396 = M.hintBarText(false, false, 1396);
check('landscape: hint bar line fits 1396px', M.estimateTextWidth(hintLine1396, 14) + 24 < 1396, M.estimateTextWidth(hintLine1396, 14) + 24);
{
  const W = 1396;
  const colW = Math.floor((W - 90) / 3);
  const colX2 = 30 + 2 * (colW + 15);
  const swatchRight = colX2 + SHIRT_COLORS.length * 84;
  check('landscape: creation swatch row fits at 1396px', swatchRight <= W, swatchRight);
  const btnW = M.estimateTextWidth('BẮT ĐẦU [Enter]', 16) + 12;
  check('landscape: creation BẮT ĐẦU button fits at 1396px',
    colX2 + 190 + btnW <= W, colX2 + 190 + btnW);
}

// --- wiring in source (fails on old code) -------------------------------------
// fix-touch-portrait: MapScene uses the RotateOverlay HINT mode (small
// dismissible banner, portrait playable); Creation/Menu keep BLOCK mode.
check('wiring: MapScene drives the rotate hint banner (hint mode)',
  mapSceneSrc.includes("new RotateOverlay(this, 5000, 'hint')") &&
  mapSceneSrc.includes('private updateRotateOverlay(): void') &&
  mapSceneSrc.includes('this.rotateOverlay?.updateHint('),
  'no hint-mode RotateOverlay wiring in MapScene');
check('wiring: MapScene HUD stays visible in portrait, stats hidden (overlap — see bug doc)',
  mapSceneSrc.includes('this.hud.setVisible(true)') &&
  mapSceneSrc.includes('this.statsGfx.setVisible(!portrait)'),
  'HUD/stats visibility wrong in portrait');
check('wiring: MapScene does NOT gate scene input on portrait any more',
  !mapSceneSrc.includes('if (this.portraitMode) return;') &&
  !mapSceneSrc.includes('if (this.portraitMode) return false;'),
  'input still gated on portrait');
check('wiring: MapScene passes portrait to the touch context',
  mapSceneSrc.includes('portrait: isPortrait(this.scale.width, this.scale.height)'),
  'no portrait in getTouchContext');
check('wiring: touch overlay no longer hides in portrait (overlayVisible gate removed)',
  !touchSrc.includes('&& !ctx.portrait') && touchSrc.includes('portrait: boolean;'),
  'portrait gate still in overlayVisible');
check('wiring: rotate dim is interactive in BLOCK mode only (hint mode disables it)',
  rotateSrc.includes('.setInteractive(') && rotateSrc.includes('disableInteractive'),
  'dim interactivity wrong');
check('wiring: rotate hint banner exists (small, dismissible, top edge)',
  rotateSrc.includes('ROTATE_HINT') && rotateSrc.includes('updateHint') &&
  rotateSrc.includes('hintDismissed'),
  'no hint banner in rotateOverlay.ts');
check('wiring: CreationScene hides its UI in portrait + shows the prompt',
  creationSrc.includes('this.ui?.setVisible(!portrait)') &&
  creationSrc.includes('private applyRotateState(): void') &&
  creationSrc.includes('new RotateOverlay(this, 100)'),
  'no rotate state in CreationScene');
check('wiring: MenuScene hides its UI in portrait + shows the prompt',
  menuSrc.includes('this.ui?.setVisible(!portrait)') &&
  menuSrc.includes('private applyRotateState(): void') &&
  menuSrc.includes('new RotateOverlay(this, 100)'),
  'no rotate state in MenuScene');
check('wiring: old touch rotate hint is superseded by the RotateOverlay hint banner',
  touchSrc.includes('RotateOverlay') && touchSrc.includes('hint mode'),
  'overlay hint not marked superseded');

unlinkSync(out);
console.log(fail === 0 ? `\nPORTRAIT CHECKS PASSED` : `\nPORTRAIT CHECKS FAILED (${fail} failures)`);
process.exit(fail === 0 ? 0 : 1);
